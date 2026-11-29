// One Supply: every rally point keeps a single stock of it (p.stock, fractions allowed, shown rounded
// down), and it pays for everything: ammunition, dressings, works and repairs, and the guns' shot.
//
// Supply comes in by every road there is (crates hauled in by engineers, trains, caravans, cable cars,
// balloons, boats, ships, zeppelins, aircraft, behemoths and the waves' own stores). p.stock is an
// accessor: whatever raises it counts toward the point's growth (p.fed), whoever it was.
//
// A point that is held and fed raises its camp by itself, one tent at a time, each paid from the stock:
// commander's tent, barracks, mess, medical tent, carpenter's shop, stables. Each tent is a real
// structure with hit points, and each does one clear thing (see EFFECTS below). A point that keeps being
// fed and stays unbroken rises in tier (outpost, camp, fort, stronghold); each tier throws a ring of
// works round it, with a fallback line inside, and the garrison gives ground ring by ring.
//
// Fire, bombs, breath and shells burn stockpiles and crates (burnSupply).
import { STRUCTURES } from '../data/structures.js';
import { near, walkable, rebuildGrid, field, walk, nearestEnemyDist, spawnUnit, addSquad, freeTileNear } from './battle.js';
import { addCrate, startBuild, finishBuild, promoteCommander } from './command.js';
import { addGun } from './support.js';

export const CAMP = ['campCommand', 'campBarracks', 'campMess', 'campMedical', 'campCarpenter', 'campStables'];
export const TIER_NAMES = ['outpost', 'camp', 'fort', 'stronghold'];
const CAMP_COST = { campCommand: 1, campBarracks: 1, campMess: 1, campMedical: 1, campCarpenter: 1, campStables: 1 };
// BALANCE (ammunition first): tents, rings, works, repairs and tribute all come out of the same stock as
// the shooters' arrows, so a busy point used to build itself dry and leave its archers empty-handed.
// Every one of those now stops at AMMO_RESERVE; only ammunition, dressings and the guns' shot may take the
// stock below it (a refill costs 0.2, so the reserve is some fifteen refills).
export const AMMO_RESERVE = 3;
const KEEP = AMMO_RESERVE;              // Supply a point always keeps back for ammunition and dressings
const CAMP_EVERY = 80;                  // BALANCE: ticks between two camp tents at one point (the camp goes up slower, leaving stock for the fight)
const RESERVED = new Set(['build', 'repair', 'tribute']); // draws that must leave the reserve alone
const TIER_FED = [0, 7, 16, 30];        // Supply received (the first stores count) to reach each tier
const TIER_CAMP = [0, 3, 5, 6];         // camp tents standing that each tier needs
const TIER_CALM = [0, 60, 80, 100];     // ticks undisturbed before a point can rise
const TIER_GAP = [0, 150, 400, 700];    // and ticks held since it last rose (or was taken)
const TIER_COST = [0, 2, 3, 4];         // Supply each ring of works takes
const RING_R = [0, 6, 9, 12];           // ring radius for each tier
const MED_GEN = 0.06, MED_CAP = 4;      // a medical tent's Supply per 10 ticks, and what it can hold
/** what one draw is for; the reach is how far from the stock the drawer may stand */
export const SUPPLY_COST = { ammo: 0.2, heal: 0.1, build: 1, repair: 0.1, artillery: 0.04 };
const REACH = { ammo: 4, heal: 4, build: 3, repair: 20, artillery: 16 };

const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const boxGap = (x, y, s) => Math.max(s.x - x, x - (s.x + s.w - 1), s.y - y, y - (s.y + s.h - 1), 0);
const live = (b, si) => si !== undefined && si >= 0 && b.structures[si] && !b.structures[si].destroyed;
export const isMounted = (u) => !!(u.def.model && (u.def.model.mountType || u.def.model.body === 'rider'));

/** make p.stock the Supply accessor: every rise is counted in p.fed */
export function installStock(p, v = 0) {
  let s = 0;
  p.fed = 0;
  Object.defineProperty(p, 'stock', {
    enumerable: true, configurable: true,
    get: () => s,
    set: (n) => { n = n > 1e-6 ? n : 0; if (n > s) p.fed += n - s; s = n; },
  });
  p.stock = v;
  Object.assign(p, { tier: 0, rings: [], fallbacks: [], line: 0, fallback: 0, infra: {}, calm: 0, fedBase: 0, shown: Math.floor(v), queue: [] });
}

export function initSupply(b) {
  b.supply = { med: [], siege: [0, 0], raised: [0, 0], lost: [0, 0], cmdAt: [-999, -999] };
}

// ---------- the API ----------
/** the Supply this side has within r of (x, y): point stocks and crates on the ground */
export function supplyNear(b, side, x, y, r) {
  if (!b.cmd) return 0;
  let n = 0;
  for (const p of b.cmd.points) if (p.side === side && cheb(p.x, p.y, x, y) <= r) n += p.stock;
  for (const c of b.cmd.crates) if (c.side === side && cheb(c.x, c.y, x, y) <= r) n += c.n;
  return n;
}

/** take up to `amount` from the nearest stock in reach of u (its side's points; any side's medical tent
 *  for a medic's dressings). Returns what was drawn. u may be any { side, x, y }. */
export function drawSupply(b, u, amount, why = 'ammo', reach = REACH[why] ?? 4) {
  if (!b.cmd || !(amount > 0)) return 0;
  let best = null, bd = reach + 0.01, tent = null;
  const floor = RESERVED.has(why) ? AMMO_RESERVE : 0; // works and errands leave the ammunition reserve alone
  for (const p of b.cmd.points) {
    if (p.side !== u.side || !(p.stock > floor)) continue;
    const d = cheb(p.x, p.y, u.x, u.y);
    if (d < bd) { bd = d; best = p; }
  }
  if (why === 'heal' && b.supply) for (const si of b.supply.med) {
    const st = b.structures[si];
    if (st.destroyed || !(st.stock > 0.05)) continue;
    const d = boxGap(u.x, u.y, st);
    if (d < bd || (d <= 3 && !tent)) { bd = d; tent = st; best = null; } // medics of any faction use the tents
  }
  if (tent) { const n = Math.min(amount, tent.stock); tent.stock -= n; return n; }
  if (!best) return 0;
  const n = Math.min(amount, best.stock - floor);
  best.stock -= n;
  if (why === 'build' || why === 'repair') best.spent = (best.spent || 0) + n;
  return n;
}

/** take Supply straight out of one point's stock (raids, theft, beasts). Returns what was taken. */
export function takeSupply(b, p, amount) {
  if (!p || !(amount > 0)) return 0;
  const n = Math.min(amount, p.stock || 0);
  p.stock -= n;
  return n;
}

/** deliver Supply to a point (or to the nearest of the side's within 3 tiles of x, y); with none there
 *  it is set down as a crate to be hauled. Returns the point, the crate, or null. */
export function addSupply(b, p, side, x, y, amount, by = -1) {
  if (!b.cmd || !(amount > 0)) return null;
  if (!p) {
    let bd = 3.01;
    for (const q of b.cmd.points) { if (q.side !== side) continue; const d = cheb(q.x, q.y, x, y); if (d < bd) { bd = d; p = q; } }
  }
  if (p && p.side === side) {
    p.stock += amount;
    p.shown = Math.floor(p.stock);
    b.events.push({ type: 'supplyIn', point: p.id, stock: p.shown, by });
    return p;
  }
  return addCrate(b, side, x, y, Math.max(1, Math.round(amount)));
}

/** area damage at (x, y): stockpiles, crates and tent stores in the blast burn */
export function burnSupply(b, x, y, radius, dmg) {
  if (!b.cmd || !(dmg > 0)) return;
  const R = (radius || 0) + 1.2, loss = Math.min(1.5, Math.max(0.15, dmg / 80));
  for (const p of b.cmd.points) {
    if (!(p.stock > 0) || Math.hypot(p.x + 0.5 - x, p.y + 0.5 - y) > R + 0.5) continue;
    const n = Math.min(p.stock, loss);
    p.stock -= n;
    if (b.supply && p.side >= 0 && p.side < 2) b.supply.lost[p.side] += n;
    b.events.push({ type: 'supplyLost', point: p.id, x: p.x, y: p.y, n: +n.toFixed(2), stock: Math.floor(p.stock) });
  }
  const C = b.cmd.crates;
  for (let i = C.length - 1; i >= 0; i--) {
    const c = C[i];
    if (Math.hypot(c.x + 0.5 - x, c.y + 0.5 - y) > R) continue;
    if (!b.rng.chance(Math.min(1, dmg / 40))) continue;
    c.n--;
    b.events.push({ type: 'supplyLost', point: -1, crate: c.id, x: c.x, y: c.y, n: 1 });
    if (c.n <= 0) { C.splice(i, 1); b.events.push({ type: 'crateGone', crate: c.id }); }
  }
  if (b.supply) for (const si of b.supply.med) {
    const st = b.structures[si];
    if (!(st.stock > 0) || Math.hypot(st.x + st.w / 2 - x, st.y + st.h / 2 - y) > R + 1) continue;
    st.stock = Math.max(0, st.stock - loss);
  }
}

/** a crewed gun about to fire: it draws its shot from a point in reach. Returns a reload multiplier
 *  (1, or 2 when the point beside it has run dry; guns far from any point use their own magazine). */
export function gunShot(b, g, side) {
  if (!b.cmd) return 1;
  let has = false;
  for (const p of b.cmd.points) if (p.side === side && cheb(p.x, p.y, g.cx, g.cy) <= REACH.artillery) { has = true; break; }
  if (!has) return 1;
  return drawSupply(b, { side, x: g.cx, y: g.cy }, SUPPLY_COST.artillery, 'artillery') > 0 ? 1 : 2;
}

// ---------- works and building (also the API the roles use) ----------
const pointOf = (b, id) => (b.cmd && id !== undefined && id !== null ? b.cmd.points[id] : null);
export function nearestOwnPoint(b, side, x, y, maxD = Infinity) {
  let best = null, bd = maxD;
  for (const p of b.cmd?.points || []) { if (p.side !== side) continue; const d = cheb(p.x, p.y, x, y); if (d < bd) { bd = d; best = p; } }
  return best;
}
/** a standing camp tent of this kind at the point, or null */
export function infraAt(b, p, kind) { const si = p && p.infra ? p.infra[kind] : undefined; return live(b, si) && b.structures[si].side === p.side ? b.structures[si] : null; }
/** is there a carpenter's shop at a point of this side near (x, y)? */
export function carpenterNear(b, side, x, y) {
  for (const p of b.cmd?.points || []) if (p.side === side && cheb(p.x, p.y, x, y) <= 14 && infraAt(b, p, 'campCarpenter')) return true;
  return false;
}
/** an unfinished work of this type at a point (any type when type is omitted) */
export function openSite(b, side, p, type) { return b.cmd.builds.find((s) => !s.done && s.side === side && s.point === p.id && (!type || s.type === type)) || null; }

/** mark out a work at a held point, paid from its Supply. Types: sandbags, barricade, palisade, tower,
 *  cannon, ballista, mortar, harpoon, battery, tent, ram (a siege engine) and the camp tents. */
export function orderBuild(b, side, p, type, ang) {
  if (!b.cmd || !p || p.side !== side) return null;
  const cost = buildCost(type);
  if (cost === null || p.stock < cost + AMMO_RESERVE) return null; // never into the ammunition reserve
  if (ang === undefined) ang = enemyAngle(b, p);
  return startBuild(b, side, p, type, false, ang);
}

/** the name the roles look for */
export const startWork = (b, side, p, type) => orderBuild(b, side, p, type);

/** u works on a site: walks to it, then adds his labour (faster with a carpenter near). True when his
 *  turn was used. */
export function workBuild(b, u, s) {
  if (!s || s.done) return false;
  if (boxGap(u.x, u.y, s) <= 1) {
    s.progress += carpenterNear(b, u.side, s.x, s.y) ? 1.5 : 1;
    u.lastAttack = b.tick; u.face = Math.atan2(s.y + s.h / 2 - u.y - 0.5, s.x + s.w / 2 - u.x - 0.5);
    if (s.progress >= s.work) finishBuild(b, s, u);
    return true;
  }
  const f = field(b, `site${s.id}`, 40, () => { const out = []; for (let y = s.y - 1; y <= s.y + s.h; y++) for (let x = s.x - 1; x <= s.x + s.w; x++) if (walkable(b, x, y)) out.push(y * b.W + x); return out; });
  if (!f || f[u.y * b.W + u.x] >= 32767) return false;
  walk(b, u, f, 1, 0);
  return true;
}

/** the towers standing at a point (watchtowers and ring towers), as structure indices */
export function towersAt(b, p) {
  const out = [];
  b.structures.forEach((s, i) => { if (!s.destroyed && (s.type === 'tower' || s.type === 'ringTower' || STRUCTURES[s.type]?.as === 'tower') && cheb(s.x, s.y, p.x, p.y) <= RING_R[3] + 2) out.push(i); });
  return out;
}

/** where a posted soldier stands: on a tower for a marksman if there is room, else on the fallback line
 *  his point is holding now, spread round it */
export function postSpot(b, u) {
  const p = pointOf(b, u.post);
  if (!p) return null;
  if (u.spec === 'marksman') {
    for (const si of towersAt(b, p)) {
      const s = b.structures[si];
      const lineR = p.fallbacks.length ? RING_R[Math.max(0, p.tier - Math.min(p.line, p.tier))] + 1 : 99;
      if (cheb(s.x, s.y, p.x, p.y) > lineR) continue;
      for (let y = s.y; y < s.y + s.h; y++) for (let x = s.x; x < s.x + s.w; x++) { const o = b.occ[y * b.W + x]; if (!o || o - 1 === u.id) return { x, y, tower: si }; }
    }
  }
  const f = p.fallbacks.length ? p.fallbacks[Math.min(p.line, p.fallbacks.length - 1)] : p;
  const a = u.id * 2.39996, r = f === p ? 1.5 + (u.id % 3) : 1 + (u.id % 3) * 0.8;
  // x, y: his own place on the line; line: the line's centre (walk there, stop within 3)
  return { x: Math.round(f.x + Math.cos(a) * r), y: Math.round(f.y + Math.sin(a) * r), tower: -1, line: { x: f.x, y: f.y } };
}

/** an engineer or a medic puts back a point's destroyed medical tent. True when his turn was used. */
export function rebuildDuty(b, u) {
  if (!b.cmd || !b.supply || u.aboard >= 0 || u.def.fly || (u.spec !== 'engineer' && u.spec !== 'medic')) return false;
  let best = null, bd = 30;
  for (const p of b.cmd.points) {
    if (p.side !== u.side || !p.fixed || p.infra.campMedical === undefined || infraAt(b, p, 'campMedical')) continue;
    const d = cheb(p.x, p.y, u.x, u.y);
    if (d < bd) { bd = d; best = p; }
  }
  if (!best || nearestEnemyDist(b, u, 4).d <= 3) return false;
  let s = openSite(b, u.side, best, 'campMedical');
  if (!s) {
    const cost = Math.min(CAMP_COST.campMedical, Math.max(0, best.stock - AMMO_RESERVE)); // above the reserve, or put up unpaid
    s = startBuild(b, u.side, best, 'campMedical', true, enemyAngle(b, best) + Math.PI);
    if (!s) return false;
    best.stock -= cost;
    s.rebuild = true;
  }
  return workBuild(b, u, s);
}

/** called by finishBuild for every work that goes up: camp tents and towers are the point's */
export function onBuilt(b, si, s) {
  const st = b.structures[si], p = pointOf(b, s.point);
  if (!p || !st) return;
  st.point = p.id;
  if (CAMP.includes(st.type)) {
    p.infra[st.type] = si;
    if (st.type === 'campMedical') { st.stock = 0; if (!b.supply.med.includes(si)) b.supply.med.push(si); }
    b.events.push({ type: 'infraBuilt', point: p.id, kind: st.type, si, side: p.side, rebuilt: !!s.rebuild });
  }
}

export function buildCost(type) {
  if (CAMP_COST[type] !== undefined) return CAMP_COST[type];
  return BUILD_COST[type] ?? null;
}
const BUILD_COST = { sandbags: 1, barricade: 1, palisade: 2, tower: 4, tent: 2, ballista: 3, cannon: 3, mortar: 3, harpoon: 3, battery: 4, ram: 4 };

/** the direction from a point toward the nearest enemy point (or the enemy's mass) */
export function enemyAngle(b, p) {
  let best = null, bd = Infinity;
  for (const q of b.cmd.points) { if (q.side === p.side || q.side < 0 || q.side > 1) continue; const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < bd) { bd = d; best = q; } }
  if (best) return Math.atan2(best.y - p.y, best.x - p.x);
  return p.side === 0 ? 0 : Math.PI;
}

// ---------- automatic camps, tiers and rings ----------
// tiles a work of w by h may go on: open, level ground, clear of other works, units (for solid ones), the
// point itself, and with a tile of room left round anything solid
function spotFree(b, x, y, w, h, solid, p) {
  if (x < 1 || y < 1 || x + w > b.W - 1 || y + h > b.H - 1) return false;
  for (let yy = y - 1; yy <= y + h; yy++) for (let xx = x - 1; xx <= x + w; xx++) {
    const inside = xx >= x && yy >= y && xx < x + w && yy < y + h;
    if (xx < 0 || yy < 0 || xx >= b.W || yy >= b.H) { if (inside) return false; continue; }
    const i = yy * b.W + xx;
    if (inside) {
      if (b.sid[i] || !walkable(b, xx, yy) || b.level[i] > 0 || b.door[i] >= 0 || (b.road && b.road[i] && solid)) return false;
      if (solid && b.occ[i]) return false;
      if (cheb(xx, yy, p.x, p.y) <= 1) return false;
    } else if (solid && (b.blockMove[i] || b.sid[i])) return false;
  }
  for (const s of b.cmd.builds) if (!s.done && x < s.x + s.w + 1 && s.x < x + w + 1 && y < s.y + s.h + 1 && s.y < y + h + 1) return false;
  return true;
}
function findSpot(b, p, def, rot, ang, r, search = 3) {
  const w = rot ? def.h : def.w, h = rot ? def.w : def.h;
  const wx = Math.round(p.x + Math.cos(ang) * r - w / 2 + 0.5), wy = Math.round(p.y + Math.sin(ang) * r - h / 2 + 0.5);
  let spot = null, bd = Infinity;
  for (let dy = -search; dy <= search; dy++) for (let dx = -search; dx <= search; dx++) {
    const d = Math.hypot(dx, dy);
    if (d < bd && spotFree(b, wx + dx, wy + dy, w, h, !!(def.blocksMove || def.level), p)) { bd = d; spot = [wx + dx, wy + dy, w, h]; }
  }
  return spot;
}
// put a work straight onto the map (no worker); the grid is rebuilt once the whole batch is down
function raise(b, p, type, ang, r, rot = 0, search = 3) {
  const def = STRUCTURES[type];
  const spot = findSpot(b, p, def, rot, ang, r, search);
  if (!spot) return -1;
  const [x, y, w, h] = spot, si = b.structures.length;
  b.structures.push({ type, x, y, rot, side: p.side, w, h, hp: def.hp || 0, maxHp: def.hp || 0, destroyed: false, built: true, auto: true, point: p.id });
  // claim the tiles at once so the rest of the batch does not land on them
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) b.sid[yy * b.W + xx] = si + 1;
  return si;
}

const RING_PIECES = [[], ['ringPalisade', 'ringSandbags', 'ringPalisade', 'ringSandbags', 'ringPalisade', 'ringSandbags'],
  ['ringTower', 'ringPalisade', 'ringSandbags', 'ringPalisade', 'ringTower', 'ringPalisade', 'ringSandbags', 'ringPalisade'],
  ['ringGate', 'ringPalisade', 'ringTower', 'ringPalisade', 'ringSandbags', 'ringPalisade', 'ringTower', 'ringPalisade', 'ringSandbags', 'ringPalisade']];

function riseTier(b, p) {
  const t = p.tier + 1, R = RING_R[t], pieces = RING_PIECES[t], a0 = enemyAngle(b, p);
  p.stock -= TIER_COST[t];
  p.tier = t; p.tierAt = b.tick;
  const ring = { r: R, structs: [], tier: t };
  p.rings.push(ring);
  for (let i = 0; i < pieces.length; i++) {
    const a = a0 + (i / pieces.length) * Math.PI * 2, tang = a + Math.PI / 2;
    const rot = Math.abs(Math.cos(tang)) < 0.7 ? 1 : 0; // lay the piece along the ring
    p.queue.push({ type: pieces[i], ang: a, r: R, rot, ring: p.rings.length - 1 });
  }
  // fallback lines, outermost first: a step inside each ring toward the enemy, and last the point itself
  p.fallbacks = p.rings.slice().sort((q, c) => c.r - q.r).map((q) => ({ x: Math.round(p.x + Math.cos(a0) * (q.r - 2)), y: Math.round(p.y + Math.sin(a0) * (q.r - 2)), r: q.r }));
  p.fallbacks.push({ x: p.x, y: p.y, r: 0 });
  p.line = p.fallback = 0;
  if (b.wallTiles) b.wallTiles.delete(p.id);
  b.events.push({ type: 'pointTier', point: p.id, tier: t, name: TIER_NAMES[t], side: p.side, x: p.x, y: p.y });
}

/** every tick from commandTick; the work is done every tenth */
export function supplyTick(b) {
  const C = b.cmd, S = b.supply;
  if (!C || !S || b.tick % 10 !== 5 || globalThis.__supplyOff) return;
  let placed = false, budget = 3; // camp tents raised per round, over the whole field
  for (const p of C.points) {
    if (p.side < 0 || p.side > 1) continue;
    // a point that changed hands: the camp and its works pass to the new holder, a tier is lost
    if (p.heldBy !== p.side) {
      if (p.heldBy !== undefined) {
        p.tier = Math.max(0, p.tier - 1); p.line = p.fallback = 0; p.calm = b.tick; p.tierAt = b.tick; p.queue.length = 0;
        p.rings.length = Math.min(p.rings.length, p.tier);
        p.fallbacks = p.fallbacks.length ? [...p.fallbacks.slice(-(p.tier + 1))] : [];
        p.fedBase = p.fed - TIER_FED[p.tier];
        for (const st of b.structures) if (st.point === p.id && !STRUCTURES[st.type].weapon) st.side = p.side;
        for (const k in p.infra) { const st = b.structures[p.infra[k]]; if (st) st.side = p.side; }
        placed = true; // doors and works change owner on the grid
      }
      p.heldBy = p.side;
    }
    // is the enemy about?
    let foes = 0, inside = null;
    const outer = p.tier ? RING_R[p.tier] + 3 : 8;
    near(b, p.x, p.y, outer, (u) => {
      if (!u.alive || u.aboard >= 0 || u.side === p.side || u.side > 1 || u.def.fly) return;
      const d = cheb(u.x, u.y, p.x, p.y);
      if (d > outer) return;
      foes++;
      if (p.tier) { inside ||= []; inside.push(d); }
    });
    if (foes) p.calm = b.tick;
    const calm = b.tick - p.calm;
    // the stores shown at the point
    if (Math.floor(p.stock) !== p.shown) { p.shown = Math.floor(p.stock); b.events.push({ type: 'supplyIn', point: p.id, stock: p.shown, by: -1 }); }
    if (!p.fixed) continue;
    // the camp goes up by itself, a tent at a time, while the point is quiet and has stores to spare
    if (budget > 0 && calm >= 20 && p.stock >= KEEP + 1 && b.tick - (p.campAt ?? -CAMP_EVERY) >= CAMP_EVERY) {
      const kind = CAMP.find((k) => p.infra[k] === undefined || (p.infra[k] >= 0 && k !== 'campMedical' && !infraAt(b, p, k)));
      if (kind && p.stock >= KEEP + CAMP_COST[kind]) {
        const k = CAMP.indexOf(kind), back = enemyAngle(b, p) + Math.PI;
        const off = [0, 0.9, -0.9, 1.8, -1.8, 2.6][k];
        let si = raise(b, p, kind, back + off, 4);
        if (si < 0) si = raise(b, p, kind, back + off, 6, 0, 4);
        if (si < 0) si = raise(b, p, kind, back + off + 0.5, 8, 0, 4);
        if (si >= 0) {
          p.stock -= CAMP_COST[kind]; p.infra[kind] = si; placed = true; budget--; S.raised[p.side]++; p.campAt = b.tick;
          if (kind === 'campMedical') { b.structures[si].stock = 0; S.med.push(si); }
          b.events.push({ type: 'infraBuilt', point: p.id, kind, si, side: p.side });
        } else if (p.infra[kind] === undefined) { p.infra[kind] = -1; p.noRoom = b.tick; } // no room for it here (for now)
      }
    }
    if (p.noRoom && b.tick - p.noRoom > 300) { p.noRoom = 0; for (const k in p.infra) if (p.infra[k] === -1) delete p.infra[k]; } // try again
    // the medical tent makes Supply into its own store, and spills the overflow into the point's
    const med = infraAt(b, p, 'campMedical');
    if (med) { if (med.stock < MED_CAP) med.stock = Math.min(MED_CAP, med.stock + MED_GEN); else p.stock += MED_GEN * 0.5; }
    // rise a tier: fed enough, quiet long enough, the camp up, and the stores to pay for the ring
    const t = p.tier + 1;
    if (t <= 3 && p.fed - p.fedBase >= TIER_FED[t] && calm >= TIER_CALM[t] && b.tick - (p.tierAt ?? p.since ?? 0) >= TIER_GAP[t] && CAMP.filter((k) => infraAt(b, p, k)).length >= Math.min(TIER_CAMP[t], CAMP.filter((k) => p.infra[k] !== -1).length) && p.stock >= TIER_COST[t] + KEEP) riseTier(b, p);
    // the works of a new ring go down a few at a time
    if (p.queue.length) {
      for (let n = 0; n < 4 && p.queue.length; n++) {
        const q = p.queue.shift();
        const si = raise(b, p, q.type, q.ang, q.r, q.rot, 2);
        if (si >= 0) { p.rings[q.ring]?.structs.push(si); placed = true; (p.ringNew ||= []).push(si); }
      }
      if (p.ringNew) { b.events.push({ type: 'ringBuilt', point: p.id, side: p.side, tier: p.tier, si: p.ringNew }); p.ringNew = null; }
    }
    // the fallback lines: when the enemy is through a ring, the garrison gives ground to the next
    if (p.tier && p.fallbacks.length > 1) {
      const rings = p.fallbacks; // outermost first, the point itself last
      let line = 0;
      if (inside) for (let k = 0; k < rings.length - 1; k++) { const r = rings[k].r; if (inside.filter((d) => d < r - 1).length >= 2) line = k + 1; }
      if (line > p.line) { p.line = p.fallback = line; p.lineAt = b.tick; b.events.push({ type: 'fallbackLine', point: p.id, ring: line - 1, side: p.side }); }
      else if (line < p.line && b.tick - (p.lineAt || 0) > 60 && !inside) { p.line = p.fallback = 0; b.events.push({ type: 'lineRetaken', point: p.id, side: p.side }); }
    }
  }
  if (placed) { rebuildGrid(b); b.gridStale = b.tick; b.hasRamparts = b.level.some((l) => l > 0); }
  // what the tents do
  campEffects(b);
}

// EFFECTS: barracks: those resting near the point mend; mess: squads near it hold steady and recover;
// stables: mounted troops mend fast and fliers' mounts are rested; commander's tent: the point takes
// longer to turn (fronts.js) and a fallen commander is replaced; carpenter: engineers build and mend
// faster (workBuild, engineerDuty); medical tent: Supply for any faction's medics, and an aid tent.
function campEffects(b) {
  for (const p of b.cmd.points) {
    if (!p.fixed || p.side < 0 || p.side > 1) continue;
    const bar = infraAt(b, p, 'campBarracks'), mess = infraAt(b, p, 'campMess'), stab = infraAt(b, p, 'campStables');
    if (!bar && !mess && !stab) continue;
    const quiet = b.tick - p.calm >= 10, R = 7 + p.tier;
    near(b, p.x, p.y, R, (u) => {
      if (!u.alive || u.side !== p.side || u.aboard >= 0 || cheb(u.x, u.y, p.x, p.y) > R) return;
      const max = u.def.hp;
      if (bar && quiet && u.hp < max) u.hp = Math.min(max, u.hp + Math.max(1, Math.round(max * 0.03)));
      if (mess) { const sq = b.squads[u.squad]; if (sq) sq.steadyUntil = Math.max(sq.steadyUntil || 0, b.tick + 25); if (quiet && u.hp < max) u.hp = Math.min(max, u.hp + 1); }
      if (stab && isMounted(u)) { if (u.hp < max) u.hp = Math.min(max, u.hp + Math.max(2, Math.round(max * 0.05))); u.airTime = 0; }
    });
  }
}

/** a commander has fallen: a commander's tent of his side sees another raised in his place */
export function replaceCommander(b, t) {
  const S = b.supply;
  if (!S || t.side > 1 || b.tick - S.cmdAt[t.side] < 100) return;
  let tent = null;
  for (const p of b.cmd.points) { const st = p.side === t.side && infraAt(b, p, 'campCommand'); if (st) { tent = st; break; } }
  if (!tent) return;
  let best = null, bd = Infinity;
  for (const u of b.units) {
    if (!u.alive || u.side !== t.side || u.spec !== 'line' || u.def.fly || u.aboard >= 0 || (u.def.size || 1) > 2) continue;
    const d = Math.hypot(u.x - tent.x, u.y - tent.y) - (u.rank || 0) * 6;
    if (d < bd) { bd = d; best = u; }
  }
  if (!best) return;
  S.cmdAt[t.side] = b.tick;
  promoteCommander(b, best);
  b.events.push({ type: 'commanderRaised', id: best.id, side: t.side, was: t.id });
}

/** a siege engine finished in a yard: a battering ram rolls out for the side */
export function launchEngine(b, s) {
  const def = b.getDef && b.getDef('ram');
  if (!def) return null;
  const spot = freeTileNear(b, s.x, s.y, def.size || 1, s.side);
  if (!spot) return null;
  const u = spawnUnit(b, def, s.side, spot[0], spot[1]);
  u.rank = 0; u.spec = 'line';
  addSquad(b, [u], 'advance');
  b.supply.siege[s.side]++;
  b.events.push({ type: 'siegeBuilt', id: u.id, site: s.id, side: s.side, kind: s.type, x: spot[0], y: spot[1] });
  b.events.push({ type: 'reinforce', side: s.side, ids: [u.id] });
  return u;
}
void addGun;
