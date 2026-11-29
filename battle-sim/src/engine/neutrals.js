// Neutrals: mercenary camps and beast lairs, a third side (side 2) on land maps.
//
// Mercenary camps (scn.neutrals.camps, laid out by src/data/mercs.js placeNeutrals):
//  - a hoard of Supply in a ring of wagons or stockade, which the camp never spends, and guards round it
//    who come back over time;
//  - a tribute spot (the carnival's ticket booth, a pay table elsewhere). Scouts carry Supply there;
//    each side's total is kept, the camp works for whichever has paid more (once it has paid `hire`)
//    and changes sides only when the other side's total is greater. Tribute joins the hoard;
//  - working for a side, the camp sends out a company (u.side = that side, u.merc), and a fresh man now
//    and then while the company is under strength. When the camp changes sides its company does too;
//  - a side short of Supply may raid the hoard. Its raiders are marked as the camp's enemies for the
//    rest of the battle (both sides, if both raid): the guards fight them and its companies never
//    take that side's pay again.
// Beast lairs (scn.neutrals.lairs): monsters of the map's biome, hostile to both armies. A pack goes out
// for big unguarded Supply (point stock, crates, a loaded train or caravan), carries it home and hoards
// it. Hunters go after them when the front does not need them, kill them and take the hoard home.
//
// Side 2 units never count toward a win (battle.js sideAlive) and hired companies do not either: a side
// that has nothing left but hired swords has lost. Truce: hostile(u, v) in battle.js lets a neutral fight
// only a side its u.foes marks.
import { CAMP_TYPES, LAIR_HOARD } from '../data/mercs.js';
import { STRUCTURES } from '../data/structures.js';
import { spawnUnit, addSquad, freeTileNear, field, walk, walkable, near, attack, unitDist, nearestEnemyDist, hostile, canStand } from './battle.js';
import { addCrate } from './command.js';

import { drawSupply, addSupply, takeSupply, AMMO_RESERVE } from './supply.js';
import { bossUnit } from './bosses.js';

const INF = 32767;
const LOAD = 2;            // Supply one soldier or beast carries (a big beast carries twice as much)
const TRIBUTE = 3;         // Supply a scout takes to a camp in one run
const SPARE = 5;           // a side with this much in all may send tribute
const LOW = 3;             // a side with less than this in all may raid a hoard
const RAID_EVERY = 600;    // ticks between one side's raids on one camp
const GUARD_EVERY = 240;   // a fallen guard comes back after this long (one at a time)
const COMPANY_EVERY = 450; // BALANCE (was 300): a hired camp sends one more man this often, while its company is short and paid up
// BALANCE: wages. A hired company costs its paymaster WAGE of his tribute every WAGE_EVERY ticks; when his
// credit at the camp runs out the camp sends no more men and one of the company deserts home each time
// (back to the camp as a guard). Hired swords are kept, not bought once.
const WAGE = 1, WAGE_EVERY = 400;
// BALANCE: a lair's hoard. It never holds more than HOARD_CAP (beasts bring the rest home only to drop it
// by the lair as spoils anyone may carry off); each Supply in it puts the pack's next raid HOARD_SLOW ticks
// later; and a big hoard draws more hunters: HUNT_BASE on one lair, one more for every HUNT_PER_HOARD in it.
const HOARD_CAP = 10, HOARD_SLOW = 60, HUNT_BASE = 3, HUNT_PER_HOARD = 4, HUNT_MAX = 6;
const huntCap = (L) => Math.min(HUNT_MAX, HUNT_BASE + Math.floor((L.hoard || 0) / HUNT_PER_HOARD));
const BEAST_EVERY = 360;   // a slain beast is replaced this often while its lair stands
const HUNT_WEAPONS = new Set(['spear', 'pike', 'halberd', 'harpoon', 'javelin', 'lance', 'trident', 'glaive']);
const cheb = (u, x, y) => Math.max(Math.abs(u.x - x), Math.abs(u.y - y));
const gapTo = (u, s) => Math.max(s.x - u.x, u.x - (s.x + s.w - 1), s.y - u.y, u.y - (s.y + s.h - 1), 0);
const stockOf = (b, side) => { let n = 0; for (const p of b.cmd.points) if (p.side === side) n += p.stock || 0; return n; };

// ---------- setting up ----------
export function initNeutrals(b, scn) {
  const N = (b.neutrals = { camps: [], lairs: [], workers: new Set(), stats: { tribute: 0, hired: 0, hostile: 0, raids: 0, taken: 0, hauled: 0, home: 0 } });
  const spec = scn.neutrals;
  if (!spec || scn.ctf || b.mode === 'naval' || !b.cmd) return;
  (spec.camps || []).forEach((c, k) => {
    const T = CAMP_TYPES[c.type];
    if (!T) return;
    const parts = [];
    b.structures.forEach((s, i) => { if (s.camp === k) parts.push(i); });
    const si = parts.find((i) => b.structures[i].part === 'hoard');
    if (si === undefined) return;
    const booth = parts.find((i) => STRUCTURES[b.structures[i].type].tribute) ?? si;
    const hs = b.structures[si];
    const camp = { id: N.camps.length, type: c.type, name: T.name, x: c.x, y: c.y, w: c.w, h: c.h, cx: hs.x + 1, cy: hs.y + 1, si, booth, parts,
      hoard: T.hoard, paid: [0, 0], credit: [0, 0], wageAt: 0, owner: -1, foes: [false, false], guards: [], company: [], nextGuard: 0, nextCompany: 0, raidAt: [-RAID_EVERY, -RAID_EVERY], reinforced: 0 };
    N.camps.push(camp);
    for (const [id, n] of T.guards) for (let j = 0; j < n; j++) addGuard(b, camp, id);
  });
  (spec.lairs || []).forEach((l, k) => {
    const si = b.structures.findIndex((s) => s.lair === k && s.type === 'beastLair');
    if (si < 0) return;
    const s = b.structures[si];
    const lair = { id: N.lairs.length, biome: l.biome, x: l.x, y: l.y, w: l.w, h: l.h, cx: s.x + 1, cy: s.y + 1, si, hoard: LAIR_HOARD, beasts: [], kinds: l.beasts,
      foes: [true, true], target: null, nextRaid: 300 + k * 120, nextBeast: 0, seq: 0 };
    N.lairs.push(lair);
    for (const [id, n] of l.beasts) for (let j = 0; j < n; j++) addBeast(b, lair, id);
  });
}

function placeNear(b, def, x, y, side) {
  const spot = freeTileNear(b, Math.max(1, Math.min(b.W - 2, x)), Math.max(1, Math.min(b.H - 2, y)), def.size || 1, side);
  return spot;
}
function addGuard(b, camp, id) {
  const def = b.getDef(id);
  if (!def) return null;
  const spot = placeNear(b, def, camp.cx + b.rng.int(-3, 3), camp.cy + b.rng.int(-3, 3), 2);
  if (!spot) return null;
  const u = spawnUnit(b, def, 2, spot[0], spot[1]);
  u.campId = camp.id; u.foes = camp.foes; u.rank = 0; u.spec = 'merc'; u.merc = true;
  u.face = Math.atan2(camp.cy - u.y, camp.cx - u.x);
  camp.guards.push(u.id);
  return u;
}
function addBeast(b, lair, id) {
  const def = b.getDef(id);
  if (!def) return null;
  const spot = placeNear(b, def, lair.cx + b.rng.int(-3, 3), lair.cy + b.rng.int(-3, 3), 2);
  if (!spot) return null;
  const u = spawnUnit(b, def, 2, spot[0], spot[1]);
  u.lairId = lair.id; u.foes = lair.foes; u.rank = 0; u.spec = 'beast'; u.haul = 0;
  lair.beasts.push(u.id);
  return u;
}
/** a hired man: he fights for `side` like any of its own soldiers */
function addHireling(b, camp, id, side) {
  const def = b.getDef(id);
  if (!def) return null;
  const gate = b.structures[camp.booth];
  const spot = placeNear(b, def, gate.x + 1, gate.y + 2, side);
  if (!spot) return null;
  const u = spawnUnit(b, def, side, spot[0], spot[1]);
  u.campId = camp.id; u.merc = true; u.hired = true; u.rank = 0; u.spec = 'line';
  if (def.style === 'ranged' && !def.fly) u.ammo = 40;
  camp.company.push(u.id);
  return u;
}

// ---------- the tick ----------
export function neutralTick(b) {
  const N = b.neutrals;
  if (!N || (!N.camps.length && !N.lairs.length)) return;
  // the fallen drop what they carried; tasks of the dead end
  for (const id of N.workers) {
    const u = b.units[id];
    if (u.alive) continue;
    if (u.haul > 0) { addCrate(b, u.side, u.x, u.y, u.haul); u.haul = 0; }
    u.ntask = null; N.workers.delete(id);
  }
  if (b.tick % 10 === 0) {
    for (const c of N.camps) campUpkeep(b, c);
    for (const L of N.lairs) lairUpkeep(b, L);
  }
  // orders the armies' own duties would give, given here too so they happen whatever calls neutralDuty
  const OFF = globalThis.__neutOff || {}; // (test switches)
  if (b.tick % 40 === 0 && b.tick > 60) for (const side of [0, 1]) { if (!OFF.tribute) orderTribute(b, side); if (!OFF.hunt) orderHunt(b, side); if (!OFF.raid) orderRaid(b, side); }
}

function campUpkeep(b, c) {
  const T = CAMP_TYPES[c.type];
  c.guards = c.guards.filter((id) => b.units[id].alive);
  c.company = c.company.filter((id) => b.units[id].alive);
  const hoardUp = !b.structures[c.si].destroyed;
  // the fallen guards come back, one at a time
  const want = T.guards.reduce((a, [, n]) => a + n, 0);
  if (c.guards.length < want && b.tick >= c.nextGuard && hoardUp) {
    const have = new Map();
    for (const id of c.guards) { const k = b.units[id].def.id; have.set(k, (have.get(k) || 0) + 1); }
    const short = T.guards.find(([id, n]) => (have.get(id) || 0) < n);
    if (short && addGuard(b, c, short[0])) c.nextGuard = b.tick + GUARD_EVERY;
  }
  // a hired camp keeps its company up to strength
  if (c.owner >= 0 && b.tick >= c.wageAt + WAGE_EVERY) {
    c.wageAt = b.tick;
    if (c.company.length && c.credit[c.owner] >= WAGE) c.credit[c.owner] -= WAGE;
    else if (c.company.length) desert(b, c);
  }
  if (c.owner >= 0 && c.credit[c.owner] > 0 && c.company.length < T.cap && b.tick >= c.nextCompany) {
    const id = T.reinforce[c.reinforced++ % T.reinforce.length];
    const u = addHireling(b, c, id, c.owner);
    if (u) { joinSquad(b, [u], c.owner); b.events.push({ type: 'reinforce', side: c.owner, ids: [u.id], merc: c.id }); }
    c.nextCompany = b.tick + COMPANY_EVERY;
  }
  // anyone of a side the camp holds a grudge against, inside the camp, is fought
  if (!c.foes[0] && !c.foes[1]) return;
  c.intruders = [];
  near(b, c.cx, c.cy, 14, (v) => { if (v.alive && v.side < 2 && c.foes[v.side] && v.aboard < 0 && Math.hypot(v.x - c.cx, v.y - c.cy) <= 13) c.intruders.push(v.id); });
}

function lairUpkeep(b, L) {
  L.beasts = L.beasts.filter((id) => b.units[id].alive);
  const up = !b.structures[L.si].destroyed;
  const want = L.kinds.reduce((a, [, n]) => a + n, 0);
  if (up && L.beasts.length < want && b.tick >= L.nextBeast) {
    const have = new Map();
    for (const id of L.beasts) { const k = b.units[id].def.id; have.set(k, (have.get(k) || 0) + 1); }
    const short = L.kinds.find(([id, n]) => (have.get(id) || 0) < n);
    if (short && addBeast(b, L, short[0])) L.nextBeast = b.tick + BEAST_EVERY;
  }
  // a raid that has gone on too long, or whose prize is gone, is given up
  if (L.target && (b.tick > L.target.until || !prizeLeft(b, L.target))) L.target = null;
  if (L.target || b.tick < L.nextRaid || L.beasts.length < 1 || L.hoard >= HOARD_CAP || (globalThis.__neutOff || {}).beasts) return;
  // the pack goes out for the biggest unguarded heap of Supply within reach
  let best = null, bs = 0;
  const reach = Math.max(b.W, b.H) * 0.55;
  const guarded = (x, y, side) => { let g = false; near(b, x, y, 6, (v) => { if (!g && v.alive && v.side === side && v.aboard < 0 && Math.hypot(v.x - x, v.y - y) <= 6) g = true; }); return g; };
  for (const p of b.cmd.points) {
    if (!(p.stock >= 6) || p.side < 0) continue; // only a big heap is worth the trip
    const d = Math.hypot(p.x - L.cx, p.y - L.cy);
    if (d > reach || guarded(p.x, p.y, p.side)) continue;
    const s = p.stock / (10 + d);
    if (s > bs) { bs = s; best = { point: p.id, x: p.x, y: p.y }; }
  }
  for (const c of b.cmd.crates) {
    if (!(c.n >= 3)) continue;
    const d = Math.hypot(c.x - L.cx, c.y - L.cy);
    if (d > reach || guarded(c.x, c.y, c.side)) continue;
    const s = c.n / (10 + d);
    if (s > bs) { bs = s; best = { crate: c.id, x: c.x, y: c.y }; }
  }
  if (b.transit) for (const T of b.transit.lines) {
    if ((T.kind !== 'rail' && !T.beasts) || !T.live || !(T.cargo >= 3)) continue;
    const x = Math.round(T.x), y = Math.round(T.y), d = Math.hypot(x - L.cx, y - L.cy);
    if (d > reach * 0.7 || guarded(x, y, T.side)) continue;
    const s = T.cargo / (14 + d);
    if (s > bs) { bs = s; best = { line: T.id, x, y }; }
  }
  L.nextRaid = b.tick + 600 + b.rng.int(0, 300) + Math.round(L.hoard * HOARD_SLOW); // a full larder makes a lazy pack
  if (!best) return;
  L.target = { ...best, seq: ++L.seq, until: b.tick + 700 };
}
function prizeLeft(b, t) {
  if (t.point !== undefined) return (b.cmd.points[t.point].stock || 0) >= 1;
  if (t.crate !== undefined) return b.cmd.crates.some((c) => c.id === t.crate && c.n >= 1);
  if (t.line !== undefined) { const T = b.transit.lines[t.line]; return T.live && T.cargo >= 1; }
  return false;
}

// ---------- the camps' business ----------
/** pay tribute to camp `campId` for `side` (what a scout does at the tribute spot; also for tools and tests) */
export function payTribute(b, campId, side, n) { const c = b.neutrals && b.neutrals.camps[campId]; if (c && !c.foes[side] && n > 0) pay(b, c, side, n); }
function pay(b, c, side, n) {
  c.paid[side] += n; c.hoard += n; // tribute is never spent: it goes on the hoard
  c.credit[side] += n; // and is what the wages are paid from
  b.neutrals.stats.tribute += n;
  b.events.push({ type: 'tribute', camp: c.id, side, n, total: c.paid[side], x: c.cx, y: c.cy });
  const T = CAMP_TYPES[c.type], other = 1 - side;
  if (c.owner === side || c.foes[side] || c.paid[side] < T.hire) return;
  if (c.owner < 0 || c.paid[side] > c.paid[other] || c.foes[other]) setOwner(b, c, side);
}
function setOwner(b, c, side) {
  const prev = c.owner, T = CAMP_TYPES[c.type];
  c.owner = side;
  b.neutrals.stats.hired++;
  b.events.push({ type: 'mercsHired', camp: c.id, side, prev, name: c.name, x: c.cx, y: c.cy });
  // the company in the field turns its coat with the camp; a fresh company marches out on first hiring
  const turn = c.company.map((id) => b.units[id]).filter((u) => u.alive);
  for (const u of turn) { leaveSquad(b, u); u.side = side; u.ntask = null; }
  const fresh = [];
  if (prev < 0 || turn.length < 3) for (const [id, n] of T.company) for (let j = 0; j < n; j++) { const u = addHireling(b, c, id, side); if (u) fresh.push(u); }
  if (turn.length) joinSquad(b, turn, side);
  if (fresh.length) { joinSquad(b, fresh, side); b.events.push({ type: 'reinforce', side, ids: fresh.map((u) => u.id), merc: c.id }); }
  c.nextCompany = b.tick + COMPANY_EVERY; c.wageAt = b.tick;
  c.credit[side] = Math.max(0, c.credit[side] - T.hire); // the hire itself is paid out of the credit
}
/** unpaid: one of the company goes home to the camp and stands guard there again */
function desert(b, c) {
  const u = c.company.map((id) => b.units[id]).find((v) => v.alive);
  if (!u) return;
  leaveSquad(b, u); u.side = 2; u.foes = c.foes; u.hired = false; u.ntask = null; u.spec = 'merc';
  c.company = c.company.filter((id) => id !== u.id); c.guards.push(u.id);
  b.events.push({ type: 'mercDesert', camp: c.id, id: u.id, side: c.owner });
}
function markHostile(b, c, side) {
  if (c.foes[side]) return;
  c.foes[side] = true;
  b.neutrals.stats.hostile++;
  b.events.push({ type: 'campHostile', camp: c.id, side, name: c.name, x: c.cx, y: c.cy });
  if (c.owner !== side) return;
  // robbed by its own paymaster: the camp goes over to the other side if it will have them, else home
  const other = 1 - side;
  if (!c.foes[other] && c.paid[other] > 0) { setOwner(b, c, other); return; }
  c.owner = -1;
  for (const id of c.company) {
    const u = b.units[id];
    if (!u.alive) continue;
    leaveSquad(b, u); u.side = 2; u.foes = c.foes; u.hired = false; u.ntask = null; c.guards.push(u.id);
  }
  c.company = [];
}
function leaveSquad(b, u) {
  const sq = b.squads[u.squad];
  if (sq) { sq.members = sq.members.filter((id) => id !== u.id); sq.alive = Math.max(0, sq.alive - 1); }
  u.squad = -1;
}
function joinSquad(b, list, side) {
  for (let k = 0; k < list.length; k += 8) {
    const sq = addSquad(b, list.slice(k, k + 8), b.sides[side].posture === 'defend' ? 'advance' : 'advance');
    if (sq) sq.merc = true;
  }
}

// ---------- orders for the armies ----------
const busy = (b, u, r = 9) => nearestEnemyDist(b, u, r).d <= r - 1;
const free = (u) => u.alive && u.aboard < 0 && !u.ntask && u.post === undefined && !u.def.fly && !u.def.leader && !u.down && !u.flag && !u.hired;
function scoutsOf(b, side) {
  const own = b.units.filter((u) => u.side === side && u.spec === 'scout' && u.alive);
  if (own.length) return own;
  // an army that has no scouts left sends a light runner
  return b.units.filter((u) => u.side === side && u.alive && (u.spec === 'line' || u.spec === undefined) && u.def.role === 'skirmisher' && (u.def.size || 1) === 1);
}
function huntersOf(b, side) {
  const own = b.units.filter((u) => u.side === side && u.alive && (u.spec === 'hunter' || u.antiLarge));
  if (own.length) return own;
  // no big-game hunters left: spearmen and harpooners will do
  return b.units.filter((u) => u.side === side && u.alive && (u.spec === 'line' || u.spec === undefined) && (u.def.size || 1) === 1 && HUNT_WEAPONS.has(u.def.model?.weapon));
}
const huntersOn = (b, side, lair) => { let n = 0; for (const id of b.neutrals.workers) { const u = b.units[id]; if (u.alive && u.side === side && u.ntask && u.ntask.kind === 'hunt' && u.ntask.lair === lair) n++; } return n; };
const working = (b, side, kind) => { let n = 0; for (const id of b.neutrals.workers) { const u = b.units[id]; if (u.alive && u.side === side && u.ntask && u.ntask.kind === kind) n++; } return n; };
function setTask(b, u, task) { u.ntask = { since: b.tick, until: b.tick + 1500, ...task }; b.neutrals.workers.add(u.id); }

/** the camp a side's tribute should go to now, or null */
function tributeCamp(b, side, x, y) {
  let best = null, bs = Infinity;
  for (const c of b.neutrals.camps) {
    if (c.foes[side] || b.structures[c.booth].destroyed) continue;
    const other = 1 - side, T = CAMP_TYPES[c.type];
    const need = c.owner === side ? (c.paid[side] - c.paid[other] < 3 || c.credit[side] < 2 * WAGE ? 1 : 0) : 1;
    if (!need) continue;
    // nearer camps first, and the one the side can win over soonest
    const d = Math.hypot(c.cx - x, c.cy - y) + Math.max(0, c.paid[other] - c.paid[side] + T.hire) * 6;
    if (d < bs) { bs = d; best = c; }
  }
  return best;
}
function orderTribute(b, side) {
  if (!b.neutrals.camps.length || working(b, side, 'tribute') >= 2 || stockOf(b, side) < SPARE) return;
  const src = b.cmd.points.filter((p) => p.side === side && p.stock >= AMMO_RESERVE + 2); // BALANCE: tribute never comes out of the ammunition reserve
  if (!src.length) return;
  const runners = scoutsOf(b, side).filter(free);
  let pick = null, pd = Infinity, pp = null;
  for (const u of runners) for (const p of src) { const d = Math.hypot(p.x - u.x, p.y - u.y); if (d < pd && !busy(b, u)) { pd = d; pick = u; pp = p; } }
  if (!pick) return;
  const c = tributeCamp(b, side, pp.x, pp.y);
  if (c) setTask(b, pick, { kind: 'tribute', camp: c.id, point: pp.id, phase: 'fetch' });
}
function orderHunt(b, side) {
  const N = b.neutrals;
  if (!N.lairs.length || working(b, side, 'hunt') >= 6) return;
  const hunters = huntersOf(b, side).filter(free);
  if (!hunters.length) return;
  // a beast out hauling is the first quarry; then the lairs with beasts or a hoard
  const quarry = [];
  for (const L of N.lairs) {
    for (const id of L.beasts) { const v = b.units[id]; if (v.alive && (v.haul > 0 || (L.target && Math.hypot(v.x - L.cx, v.y - L.cy) > 10))) quarry.push({ lair: L.id, beast: id, x: v.x, y: v.y }); }
    if (L.hoard >= 1) quarry.push({ lair: L.id, x: L.cx, y: L.cy, hoard: L.hoard });
  }
  let n = 0;
  for (const u of hunters) {
    if (n >= 3 || working(b, side, 'hunt') >= 6) break;
    if (busy(b, u, 11)) continue;
    let best = null, bd = Math.max(b.W, b.H) * 0.5;
    for (const q of quarry) { const d = Math.hypot(q.x - u.x, q.y - u.y) - (q.beast !== undefined ? 15 : 0) - (q.hoard || 0) * 2; if (d < bd) { bd = d; best = q; } } // a fat hoard is worth a longer walk
    if (!best || huntersOn(b, side, best.lair) >= huntCap(N.lairs[best.lair])) continue;
    setTask(b, u, { kind: 'hunt', lair: best.lair, beast: best.beast, phase: 'go' });
    n++;
  }
}
function orderRaid(b, side) {
  const N = b.neutrals;
  if (!N.camps.length || b.tick < 400 || stockOf(b, side) >= LOW || !b.cmd.points.some((p) => p.side === side)) return;
  for (const c of N.camps) {
    if (c.owner === side || c.hoard < 3 || b.tick - c.raidAt[side] < RAID_EVERY || b.structures[c.si].destroyed) continue;
    const reach = Math.max(b.W, b.H) * 0.45;
    const cand = b.units.filter((u) => u.side === side && free(u) && (u.def.size || 1) <= 2 && u.def.role !== 'siege' && u.def.role !== 'artillery' && u.def.role !== 'support'
      && !['commander', 'medic', 'engineer', 'marksman', 'vanguard'].includes(u.spec) && Math.hypot(u.x - c.cx, u.y - c.cy) < reach);
    cand.sort((p, q) => Math.hypot(p.x - c.cx, p.y - c.cy) - Math.hypot(q.x - c.cx, q.y - c.cy));
    const party = [];
    for (const u of cand) { if (party.length >= 8) break; if (!busy(b, u)) party.push(u); }
    if (party.length < 4) continue;
    c.raidAt[side] = b.tick;
    for (const u of party) setTask(b, u, { kind: 'raid', camp: c.id, phase: 'go' });
    b.neutrals.stats.raids++;
    b.events.push({ type: 'mercRaid', camp: c.id, side, n: party.length });
    return; // one raid at a time
  }
}

/**
 * A soldier's neutral errand: scouts run tribute to the camps, hunters hunt the lairs' beasts and take their
 * hoards, raiders go for a camp's hoard. Called from unitTick for anyone with an errand, and by the roles'
 * duties for an idle scout or hunter (it may then hand him one). True when it has used his turn.
 */
export function neutralDuty(b, u) {
  const N = b.neutrals;
  if (!N || u.side > 1 || (!N.camps.length && !N.lairs.length)) return false;
  if (!u.ntask) {
    if ((b.tick + u.id) % 20 || !free(u)) return false;
    if (u.spec === 'scout' && N.camps.length && stockOf(b, u.side) >= SPARE && working(b, u.side, 'tribute') < 2) {
      const src = b.cmd.points.filter((p) => p.side === u.side && p.stock >= AMMO_RESERVE + 2).sort((p, q) => Math.hypot(p.x - u.x, p.y - u.y) - Math.hypot(q.x - u.x, q.y - u.y))[0];
      const c = src && tributeCamp(b, u.side, src.x, src.y);
      if (c && !busy(b, u)) setTask(b, u, { kind: 'tribute', camp: c.id, point: src.id, phase: 'fetch' });
    } else if ((u.spec === 'hunter' || u.antiLarge) && N.lairs.length && !busy(b, u, 11) && working(b, u.side, 'hunt') < 6) {
      let best = null, bd = Math.max(b.W, b.H) * 0.5;
      for (const L of N.lairs) { if (!(L.hoard >= 1) || huntersOn(b, u.side, L.id) >= huntCap(L)) continue; const d = Math.hypot(L.cx - u.x, L.cy - u.y) - L.hoard * 2; if (d < bd) { bd = d; best = L; } }
      if (best) setTask(b, u, { kind: 'hunt', lair: best.id, phase: 'go' });
    }
    if (!u.ntask) return false;
  }
  return runTask(b, u);
}

/** arrived: within `near` of the goal, or within `far` once a crowd round it has kept him from getting closer for a while */
function there(b, t, goal, d, near, far) {
  if (d <= near) return true;
  if (!t) return false;
  if (t.goal !== goal || d < t.bestD) { t.goal = goal; t.bestD = d; t.bestAt = b.tick; return false; }
  return d <= far && b.tick - t.bestAt > 50;
}
function endTask(b, u) { u.ntask = null; if (!(u.haul > 0)) b.neutrals.workers.delete(u.id); }

function runTask(b, u) {
  const t = u.ntask, N = b.neutrals;
  if (b.tick > t.until && !(u.haul > 0)) { endTask(b, u); return false; }
  // anything hostile at arm's length is dealt with first (the army's own way for a runner)
  const foe = closeFoe(b, u, t.kind === 'tribute' ? 3 : 4);
  if (foe) {
    if (t.kind === 'tribute' || (t.kind === 'raid' && foe.side < 2 && !u.haul)) return false;
    return strike(b, u, foe);
  }
  // stuck in a crowd that is not moving (a garrison standing to): sidestep, and in the end give it up
  if (u.x === t.px && u.y === t.py) t.still = (t.still || 0) + 1; else { t.px = u.x; t.py = u.y; t.still = 0; }
  if (t.still > 160) { if (u.haul > 0) { addCrate(b, u.side, u.x, u.y, u.haul); u.haul = 0; } endTask(b, u); return false; }
  if (t.still > 12 && t.still % 4 === 0 && sidestep(b, u)) return true;
  if (u.haul > 0 && t.phase !== 'deliver') return carryHome(b, u);
  if (t.kind === 'tribute') {
    const c = N.camps[t.camp];
    if (!c || c.foes[u.side] || b.structures[c.booth].destroyed) { endTask(b, u); return false; }
    if (t.phase === 'fetch') {
      const p = b.cmd.points[t.point];
      if (!p || p.side !== u.side || !(p.stock >= AMMO_RESERVE + 1)) { endTask(b, u); return false; }
      if (there(b, t, 'fetch', cheb(u, p.x, p.y), 2, 12)) {
        const n = takeStock(b, u, p, TRIBUTE);
        if (n <= 0) { endTask(b, u); return false; }
        u.haul = n; t.phase = 'deliver';
        return true;
      }
      return goToPoint(b, u, p) || (endTask(b, u), false);
    }
    const booth = b.structures[c.booth];
    if (there(b, t, 'booth', gapTo(u, booth), 1, 4)) {
      const n = u.haul; u.haul = 0;
      pay(b, c, u.side, n);
      endTask(b, u);
      return true;
    }
    return goToStruct(b, u, c.booth) || (endTask(b, u), false);
  }
  if (t.kind === 'raid') {
    const c = N.camps[t.camp];
    if (!c || c.hoard <= 0) { endTask(b, u); return false; }
    if (Math.abs(u.x - c.cx) <= 10 && Math.abs(u.y - c.cy) <= 9) markHostile(b, c, u.side); // inside the camp: there is no mistaking it now
    const hs = b.structures[c.si];
    if (there(b, t, 'hoard', gapTo(u, hs), 1, 2)) {
      if (u.cd > 0) return true;
      const n = Math.min(LOAD, Math.floor(c.hoard));
      c.hoard -= n; u.haul = n; u.cd = u.def.speed;
      N.stats.taken += n;
      b.events.push({ type: 'hoardTaken', by: u.id, side: u.side, n, camp: c.id, x: hs.x + 1, y: hs.y + 1 });
      return true;
    }
    return goToStruct(b, u, c.si) || (endTask(b, u), false);
  }
  if (t.kind === 'hunt') {
    const L = N.lairs[t.lair];
    if (!L) { endTask(b, u); return false; }
    // the quarry: the beast named, else whichever of the lair's beasts is nearest
    let prey = t.beast !== undefined ? b.units[t.beast] : null;
    if (!prey || !prey.alive) {
      prey = null; t.beast = undefined;
      let bd = 16;
      for (const id of L.beasts) { const v = b.units[id]; if (!v.alive) continue; const d = Math.hypot(v.x - u.x, v.y - u.y); if (d < bd) { bd = d; prey = v; } }
    }
    if (prey) return chase(b, u, prey);
    // a fallen beast's spoils lie about: pick them up
    for (const cr of b.cmd.crates) if (cr.side === 2 && cr.n > 0 && cheb(u, cr.x, cr.y) <= 1) { const n = Math.min(LOAD, Math.floor(cr.n)) || cr.n; cr.n -= n; u.haul = n; if (cr.n <= 0) { b.cmd.crates.splice(b.cmd.crates.indexOf(cr), 1); b.events.push({ type: 'crateGone', crate: cr.id }); } return true; }
    const ls = b.structures[L.si];
    if (Math.hypot(u.x - L.cx, u.y - L.cy) < 9 && !t.said) { t.said = true; b.events.push({ type: 'lairRaid', lair: L.id, by: u.id, side: u.side, x: L.cx, y: L.cy }); }
    if (there(b, t, 'lair', gapTo(u, ls), 1, 2)) {
      if (!(L.hoard >= 1)) { endTask(b, u); return false; }
      if (u.cd > 0) return true;
      const n = Math.min(LOAD, Math.floor(L.hoard));
      L.hoard -= n; u.haul = n; u.cd = u.def.speed;
      N.stats.taken += n;
      b.events.push({ type: 'hoardTaken', by: u.id, side: u.side, n, lair: L.id, x: L.cx, y: L.cy });
      return true;
    }
    if (!(L.hoard >= 1)) { endTask(b, u); return false; } // nothing left to take, and no beast at hand
    return goToStruct(b, u, L.si) || (endTask(b, u), false);
  }
  endTask(b, u);
  return false;
}

/** carry the haul to the nearest point the side holds and put it in the stores */
function carryHome(b, u) {
  let p = null, bd = Infinity;
  for (const q of b.cmd.points) { if (q.side !== u.side) continue; const d = Math.hypot(q.x - u.x, q.y - u.y); if (d < bd) { bd = d; p = q; } }
  if (!p) { addCrate(b, u.side, u.x, u.y, u.haul); u.haul = 0; endTask(b, u); return false; }
  if (there(b, u.ntask, `home${p.id}`, cheb(u, p.x, p.y), 2, 12)) {
    const n = u.haul; u.haul = 0;
    addSupply(b, p, u.side, p.x, p.y, n, u.id);
    b.neutrals.stats.home += n;
    b.events.push({ type: 'hoardHome', by: u.id, side: u.side, n, point: p.id });
    endTask(b, u);
    return true;
  }
  if (goToPoint(b, u, p)) return true;
  addCrate(b, u.side, u.x, u.y, u.haul); u.haul = 0; endTask(b, u);
  return false;
}
function takeStock(b, u, p, want) {
  const n = Math.min(want, Math.floor((p.stock || 0) - AMMO_RESERVE)); // BALANCE: the point keeps its ammunition reserve
  if (n <= 0) return 0;
  return (p.side === u.side && drawSupply(b, u, n, 'tribute', 2)) || takeSupply(b, p, n); // the stores are handed out over the crowd
}

// ---------- moving and fighting ----------
function goToPoint(b, u, p) {
  const f = field(b, `nP${p.id}`, 9999, () => { const out = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (walkable(b, p.x + dx, p.y + dy)) out.push((p.y + dy) * b.W + p.x + dx); return out; });
  if (!f || f[u.y * b.W + u.x] >= INF) return false;
  walk(b, u, f, 1, 0);
  return true;
}
function aroundTiles(b, s) {
  const out = [];
  for (let y = s.y - 1; y <= s.y + s.h; y++) for (let x = s.x - 1; x <= s.x + s.w; x++) if ((x < s.x || y < s.y || x >= s.x + s.w || y >= s.y + s.h) && walkable(b, x, y)) out.push(y * b.W + x);
  return out;
}
function goToStruct(b, u, si) {
  const s = b.structures[si];
  const f = field(b, `nS${si}`, 9999, () => aroundTiles(b, s));
  if (!f || f[u.y * b.W + u.x] >= INF) return false;
  walk(b, u, f, 1, 0);
  return true;
}
function closeFoe(b, u, r) {
  let best = null, bd = Infinity;
  near(b, u.x, u.y, r + (u.def.size || 1), (v) => {
    if (!v.alive || v.aboard >= 0 || !hostile(u, v)) return;
    const d = unitDist(u, v);
    if (d <= r && d < bd) { bd = d; best = v; }
  });
  return best;
}
function strike(b, u, t) {
  const range = u.def.range || 1;
  if (unitDist(u, t) <= range) {
    if (u.cd <= 0) attack(b, u, t);
    else u.face = Math.atan2(t.y - u.y, t.x - u.x);
    return true;
  }
  return stepToward(b, u, t.x, t.y) || true;
}
/** close on a quarry some way off: by the map when it is far, straight at it when it is close */
function chase(b, u, t) {
  if (unitDist(u, t) <= (u.def.range || 1)) return strike(b, u, t);
  if (unitDist(u, t) <= 3) return strike(b, u, t);
  const f = field(b, `nU${t.id}:${t.x >> 2},${t.y >> 2}`, 6, () => { const out = []; const s = t.def.size || 1; for (let y = t.y - 1; y <= t.y + s; y++) for (let x = t.x - 1; x <= t.x + s; x++) if (walkable(b, x, y)) out.push(y * b.W + x); return out; }, 90);
  if (!f || f[u.y * b.W + u.x] >= INF) return stepToward(b, u, t.x, t.y) || false;
  walk(b, u, f, u.def.range || 1, 0);
  return true;
}
function stepToward(b, u, tx, ty) {
  if (u.def.fly) return false;
  for (let s = 0; s < (u.def.move || 1); s++) {
    let best = null, bd = Math.hypot(tx - u.x, ty - u.y);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nx = u.x + dx, ny = u.y + dy, d = Math.hypot(tx - nx, ty - ny);
      if (d < bd - 0.01 && canStand(b, nx, ny, u.def.size || 1, u.id, u.side)) { bd = d; best = [nx, ny]; }
    }
    if (!best) return s > 0;
    moveTo(b, u, best[0], best[1]);
  }
  return true;
}
function sidestep(b, u) {
  const opts = [];
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) if (canStand(b, u.x + dx, u.y + dy, u.def.size || 1, u.id, u.side)) opts.push([u.x + dx, u.y + dy]);
  if (!opts.length) return false;
  const [x, y] = opts[b.rng.int(0, opts.length - 1)];
  moveTo(b, u, x, y);
  return true;
}
function moveTo(b, u, x, y) {
  const s = u.def.size || 1;
  for (let yy = u.y; yy < u.y + s; yy++) for (let xx = u.x; xx < u.x + s; xx++) { const i = yy * b.W + xx; if (b.occ[i] === u.id + 1) b.occ[i] = 0; }
  u.face = Math.atan2(y - u.y, x - u.x); u.x = x; u.y = y; u.moved = (u.moved || 0) + 1;
  for (let yy = u.y; yy < u.y + s; yy++) for (let xx = u.x; xx < u.x + s; xx++) b.occ[yy * b.W + xx] = u.id + 1;
}

// ---------- the neutrals themselves ----------
/** a side-2 unit's turn: guards keep the camp, beasts keep the lair or go thieving. Always uses the turn. */
export function neutralUnit(b, u) {
  if (u.bossOf !== undefined && u.bossOf !== null) return bossUnit(b, u); // the carnival's bosses, their kin and puppets (bosses.js)
  const N = b.neutrals;
  if (!N) return true;
  if (u.lairId !== undefined) return beastTurn(b, u, N.lairs[u.lairId]);
  if (u.campId !== undefined) return guardTurn(b, u, N.camps[u.campId]);
  return true;
}
function guardTurn(b, u, c) {
  // a foe within reach is fought where he stands
  const foe = closeFoe(b, u, (u.def.range || 1) + 1);
  if (foe) return strike(b, u, foe);
  // intruders inside the camp are hunted down, but never far from the hoard
  if (c.intruders && c.intruders.length && Math.hypot(u.x - c.cx, u.y - c.cy) < 13) {
    let t = null, bd = Infinity;
    for (const id of c.intruders) { const v = b.units[id]; if (!v.alive) continue; const d = Math.hypot(v.x - u.x, v.y - u.y); if (d < bd) { bd = d; t = v; } }
    if (t) return chase(b, u, t);
  }
  // otherwise back inside the ring, and stand there
  if (Math.abs(u.x - c.cx) <= 4 && Math.abs(u.y - c.cy) <= 4) return true;
  const f = field(b, `nH${c.id}`, 9999, () => { const out = []; for (let y = c.cy - 3; y <= c.cy + 3; y++) for (let x = c.cx - 3; x <= c.cx + 3; x++) if (walkable(b, x, y)) out.push(y * b.W + x); return out; });
  if (f && f[u.y * b.W + u.x] < INF) walk(b, u, f, 1, 0);
  else stepToward(b, u, c.cx, c.cy);
  return true;
}
function beastTurn(b, u, L) {
  const atHome = Math.hypot(u.x - L.cx, u.y - L.cy) < 9;
  // at home the pack fights anyone who comes near; out thieving, only what stands in its way
  const foe = closeFoe(b, u, atHome ? 7 : (u.def.range || 1) + 1);
  if (foe) return atHome && unitDist(u, foe) > 2 ? chase(b, u, foe) : strike(b, u, foe);
  if (u.haul > 0) {
    const s = b.structures[L.si];
    if (gapTo(u, s) <= 1) { const room = Math.max(0, HOARD_CAP - L.hoard), n = Math.min(room, u.haul); L.hoard += n; if (u.haul > n) addCrate(b, 2, L.cx + 3, L.cy + 3, u.haul - n); u.haul = 0; b.neutrals.workers.delete(u.id); return true; } // what will not fit is dropped by the lair
    if (!goToStruct(b, u, L.si)) stepToward(b, u, L.cx, L.cy);
    return true;
  }
  const t = L.target;
  if (t) {
    if (cheb(u, t.x, t.y) <= 1 + ((u.def.size || 1) >> 1)) { grab(b, u, L, t); return true; }
    const f = field(b, `nT${L.id}:${t.seq}`, 9999, () => { const out = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (walkable(b, t.x + dx, t.y + dy)) out.push((t.y + dy) * b.W + t.x + dx); return out; });
    if (f && f[u.y * b.W + u.x] < INF) { walk(b, u, f, 1, 0); return true; }
    if (stepToward(b, u, t.x, t.y)) return true;
  }
  if (!atHome) { if (!goToStruct(b, u, L.si)) stepToward(b, u, L.cx, L.cy); }
  return true;
}
function grab(b, u, L, t) {
  const load = LOAD * Math.min(2, u.def.size || 1);
  let n = 0, from = '';
  if (t.point !== undefined) {
    const p = b.cmd.points[t.point];
    n = takeSupply(b, p, Math.min(load, Math.floor(p.stock || 0)));
    if (n > 0) from = 'point';
  } else if (t.crate !== undefined) {
    const c = b.cmd.crates.find((x) => x.id === t.crate);
    if (c) { n = Math.min(load, Math.ceil(c.n)); c.n -= n; from = 'crate'; if (c.n <= 0) { b.cmd.crates.splice(b.cmd.crates.indexOf(c), 1); b.events.push({ type: 'crateGone', crate: c.id }); } }
  } else if (t.line !== undefined) {
    const T = b.transit.lines[t.line];
    n = Math.min(load, Math.floor(T.cargo || 0));
    if (n > 0) { T.cargo -= n; from = T.beasts ? 'caravan' : 'train'; }
  }
  if (n <= 0) { L.target = null; return; }
  u.haul = n; b.neutrals.workers.add(u.id);
  b.neutrals.stats.hauled += n;
  b.events.push({ type: 'beastHaul', id: u.id, n, lair: L.id, from, x: t.x, y: t.y, point: t.point });
  if (!prizeLeft(b, t)) L.target = null;
}
