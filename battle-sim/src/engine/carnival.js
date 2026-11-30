// The Carnival of Chaos: the mode's runtime core.
//
// The map (src/data/carnival.js) gives scn.carnival: twelve zones, each with a Carnival Banner (a fixed rally
// point in scn.points), its rides, mini-games and bosses. Here:
//   - the zones come alive: b.carnival, the dispatch tables the rides, games and bosses register into
//     (src/engine/rides.js, minigames.js, bosses.js), and a stand-in for any boss nobody has registered yet;
//   - a zone's banner cannot be taken while its boss lives (the point is locked: fronts.js reads p.lock);
//   - Rancid Tickets: earned from bosses, zones and the games, spent by themselves on engineers and supply wagons;
//   - kidnapping: a squad shut in a booth or a fishbowl is off the field until rescued, or it drowns;
//   - lasting perks for the zones a side holds, and army-wide buffs, read in battle.js through buffMult;
//   - the mode's flavour of the old systems: Bile-Kegs and Rancid Ration Crates, Carnival Banners, bone barricades
//     and pus-mortars, the carnival trades a veteran learns, a 24-second flight when a commander falls;
//   - the win: the usual fronts rules, or at the time limit the most points (banners held, +2 a boss, +6 the last).
//
// The modules that register rides, games and bosses import this one (a cycle): at their top level they may only
// call functions from here (registerRide/Game/Boss), never read its constants. They are loaded with a guarded
// dynamic import, so the mode runs before they exist; `carnivalReady` resolves once they have been tried.
// A headless harness should `await carnivalReady` before its first createBattle.
import { STRUCTURES } from '../data/structures.js';
import { spawnUnit, near, field, walk, attack, unitDist, hostile, walkable, freeTileNear, addSquad, reviveUnit, occupy, losCheck, stepAir } from './battle.js';
import { frontsWinner } from './fronts.js';
import { addSupply } from './supply.js';

// ---------- the registry ----------
// `var`, not `let`: a registering module evaluated before this one's body (it imports us in a cycle) must find it
var REG;
function reg() { return REG || (REG = { ride: new Map(), game: new Map(), boss: new Map(), loaded: false, mods: {} }); }
/** impl: { init?(b, item, zone), tick?(b, item, zone), unit?(b, u, item, zone) -> bool, onEvent?(b, e, item, zone), alive?(b, item) -> bool } */
export function registerRide(kind, impl) { reg().ride.set(kind, impl); }
export function registerGame(kind, impl) { reg().game.set(kind, impl); }
export function registerBoss(kind, impl) { reg().boss.set(kind, impl); }
export function carnivalImpl(list, kind) { const r = reg(); if (globalThis.__carnStandIn && list === 'bosses') return null; /* test switch: the stand-in bosses */ return (list === 'rides' ? r.ride : list === 'games' ? r.game : r.boss).get(kind) || null; }
export function carnivalModules() { return { loaded: reg().loaded, mods: { ...reg().mods }, rides: [...reg().ride.keys()], games: [...reg().game.keys()], bosses: [...reg().boss.keys()] }; }
const MISSING = /ERR_MODULE_NOT_FOUND|Cannot find module|Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed/;
// a module may register itself (calling registerRide/Game/Boss at its top level), or export registerRides /
// registerGames / registerBosses(register) for us to call; useCarnival(api) hands it the helpers below
export const carnivalReady = Promise.all(['./rides.js', './minigames.js', './bosses.js'].map((m) => import(m).then(
  (mod) => {
    reg().mods[m] = 'ok';
    if (typeof mod.registerRides === 'function') mod.registerRides(registerRide);
    if (typeof mod.registerGames === 'function') mod.registerGames(registerGame);
    if (typeof mod.registerBosses === 'function') mod.registerBosses(registerBoss);
    if (typeof mod.useCarnival === 'function') mod.useCarnival(carnivalApi());
  },
  (e) => { const msg = String((e && (e.code || '') + ' ' + e.message) || e); reg().mods[m] = msg; if (!MISSING.test(msg)) console.warn(`carnival: ${m} failed to load`, e); },
))).then(() => { reg().loaded = true; });

// ---------- numbers ----------
export const BREAK_TICKS = 40;        // a fallen commander's squads flee for 24 s
export const BREAK_R = 14;            // ...within this many tiles of him
const TICKETS = { boss: 4, final: 8, zone: 2 };
const PRICE = { engineers: 6, wagon: 3 };
const SPEND_EVERY = 40, ENGINEER_CAP = 16;
const SCORE = { boss: 2, final: 6 };
const FINAL = 'festerglut';

// the lasting perk of each zone, while its banner is held (GAMES may add more with perk())
//   mods: multipliers read by buffMult (dmg, acc, rate = attack speed, speed = move, def = damage taken)
//   regen: hp per 10 ticks to the side's units; tickets / supply: [n, every ticks]
export const PERKS = {
  wheelPlaza:  { name: 'the Wheel of Misfortune plaza', tickets: [1, 100] },
  barkers:     { name: "the Midway's barkers", mods: { acc: 1.05 }, tickets: [1, 200] },
  troughs:     { name: 'the food troughs', regen: 1 },
  mirrors:     { name: 'the distorting mirrors', mods: { def: 0.95 } },
  aleCasks:    { name: 'the ale casks', mods: { dmg: 1.06 } },
  pitFighters: { name: 'the pit-fighters', mods: { dmg: 1.04, def: 0.97 } },
  strings:     { name: "the puppeteer's strings", mods: { rate: 1.05 } },
  beastPens:   { name: 'the beast pens', supply: [1, 120] },
  apothecary:  { name: "the apothecary's wagons", regen: 1, supply: [1, 200] },
  harpooners:  { name: 'the harpooners', mods: { acc: 1.06 } },
  bellTower:   { name: 'the bell tower', mods: { acc: 1.05 }, tickets: [1, 150] },
  ringmaster:  { name: "the ringmaster's whip", mods: { dmg: 1.08, def: 0.95 } },
};
// the decisive buff for killing the last boss
const LEECHLORD = { key: 'leechlordSlain', mods: { dmg: 1.3, def: 0.75, rate: 1.15, speed: 1.15 }, regen: 2 };

// ---------- the carnival trades a veteran learns in this mode ----------
const TRADES = [
  { name: 'Greased Boots', move: 1 },
  { name: 'Bile-Glands', gain: { type: 'splash', radius: 1, mult: 0.4 } },
  { name: 'Tent-Pole Reach', reach: 1, range: 1, roll: 1.06 },
];
/** the trades a soldier may take in the carnival (command.js promote) */
export function carnivalTrades() { return TRADES; }

// ---------- the engineers' works, in carnival dress (command.js finishBuild) ----------
const WORKS = { sandbags: 'boneHeap', barricade: 'boneBarricade', palisade: 'bonePalisade', tower: 'ricketyTower', tent: 'greaseTent',
  mortar: 'pusMortar', harpoon: 'harpoonGun', ballista: 'harpoonBolter', cannon: 'barkerCannon' };
export function carnivalWork(type) { return WORKS[type] && STRUCTURES[WORKS[type]] ? WORKS[type] : null; }
export const CARNIVAL_WORKS = WORKS;
export const CRATE_KINDS = { bileKeg: 'Bile-Keg', rationCrate: 'Rancid Ration Crate' };

// ---------- setup ----------
const clone = (o) => JSON.parse(JSON.stringify(o));
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

/** from createBattle, after the armies are deployed and squadded, before command and fronts */
export function initCarnival(b, scn) {
  const spec = scn.carnival;
  if (!spec || !spec.zones) return;
  const N = b.W * b.H;
  const C = (b.carnival = {
    zones: clone(spec.zones), gates: clone(spec.gates || []), tickets: [0, 0], earned: [0, 0], spent: [0, 0],
    captives: [], perks: [[], []], buffs: [[], []], flags: {}, kills: [0, 0], finalBy: -1, score: [0, 0],
    zoneMap: new Uint8Array(N), items: new Map(), bossOf: new Map(), stats: {}, wired: false, inited: false, seq: 0, mult: [null, null],
  });
  // which zone each tile is in (0 = none); the centre column and inner slots overwrite nothing
  for (const z of C.zones) for (const r of z.rects && z.rects.length ? z.rects : [z.rect]) {
    for (let y = Math.max(0, r.y); y < Math.min(b.H, r.y + r.h); y++) for (let x = Math.max(0, r.x); x < Math.min(b.W, r.x + r.w); x++) C.zoneMap[y * b.W + x] = z.n;
  }
  // runtime fields on each zone and item; the structures that belong to an item
  const sis = new Map();
  b.structures.forEach((s, i) => { if (s.item) { if (!sis.has(s.item)) sis.set(s.item, []); sis.get(s.item).push(i); } });
  for (const z of C.zones) {
    z.side = 2; z.pid = -1; z.takenAt = -1;
    for (const list of ['rides', 'games', 'bosses']) for (const it of z[list]) {
      it.zone = z.n; it.list = list; it.sis = sis.get(it.id) || []; it.state = {};
      if (list === 'bosses') { it.ids = []; it.down = null; it.by = -1; }
      C.items.set(it.id, it);
    }
  }
  // the bosses and games set up now if their modules are in, else on the first tick (the browser has them by then)
  if (reg().loaded) initItems(b);
}

function initItems(b) {
  const C = b.carnival;
  if (C.inited) return;
  C.inited = true;
  for (const z of C.zones) for (const list of ['rides', 'games', 'bosses']) for (const it of z[list]) {
    const impl = carnivalImpl(list, it.kind) || (list === 'bosses' ? STAND_IN : null);
    it.impl = impl ? (impl === STAND_IN ? 'standIn' : 'registered') : 'none';
    if (impl && impl.init) impl.init(b, it, z);
  }
  // the troupe's garrisons (src/data/carnivalTroupe.js, posted by the map generator): guards of their zone
  // (a flier among them keeps to its post too: side 2 has no army for the ordinary AI to march it with)
  for (const z of C.zones) for (const g of z.troupe || []) { const u = spawnDenizen(b, g.unit, g.x, g.y, { zone: z.n, leash: g.leash ?? 9 }); if (u) { u.carn.roam = false; u.spec = 'carnival'; (z.troupeIds ||= []).push(u.id); } }
}
const implOf = (it) => carnivalImpl(it.list, it.kind) || (it.list === 'bosses' && it.impl === 'standIn' ? STAND_IN : null);

/** link the zones to the rally points fronts.js made of scn.points (they exist from the first tick) */
function wire(b) {
  const C = b.carnival, F = b.fronts;
  C.wired = true;
  if (!F) return;
  const bySrc = new Map(F.points.map((id) => [b.cmd.points[id].src, id]));
  for (const z of C.zones) {
    z.pid = bySrc.has(z.point) ? bySrc.get(z.point) : -1;
    const p = b.cmd.points[z.pid];
    if (p) { p.banner = 'Carnival Banner'; p.zone = z.n; p.name = z.name; z.side = p.side; }
  }
  for (const g of C.gates) { g.pid = bySrc.has(g.point) ? bySrc.get(g.point) : -1; const p = b.cmd.points[g.pid]; if (p) { p.banner = 'Carnival Banner'; p.zone = 1; p.gate = g.side; } }
  // the carnival's own shooters keep their own shot: they never queue for stores
  for (const u of b.units) if (u.side === 2 && (u.carn || (u.bossOf !== undefined && u.bossOf !== null))) u.ammo = undefined;
}

// ---------- helpers for the rides, games and bosses ----------
/** the zone a tile lies in, or null */
export function zoneAt(b, x, y) {
  const C = b.carnival;
  if (!C || x < 0 || y < 0 || x >= b.W || y >= b.H) return null;
  const n = C.zoneMap[Math.round(y) * b.W + Math.round(x)];
  return n ? C.zones[n - 1] : null;
}
export function zoneByKey(b, key) { return b.carnival ? b.carnival.zones.find((z) => z.key === key || z.n === key) || null : null; }
/** the zone's Carnival Banner (a b.cmd.points entry), or null */
export function zonePoint(b, zone) { return zone && zone.pid >= 0 && b.cmd ? b.cmd.points[zone.pid] : null; }
export function carnivalItem(b, id) { return b.carnival ? b.carnival.items.get(id) || null : null; }
/** the zone's items of a kind */
export function itemsOf(b, kind) { const out = []; if (b.carnival) for (const it of b.carnival.items.values()) if (it.kind === kind) out.push(it); return out; }

/** a carnival denizen (side 2) at or near (x, y). opts: { zone, item, foes = [true, true], leash = 12, roam, boss, post } */
export function spawnDenizen(b, unitId, x, y, opts = {}) {
  const def = b.getDef(unitId) || b.getDef('merc_carnivalImp');
  if (!def) return null;
  const spot = freeTileNear(b, Math.max(1, Math.min(b.W - 2, Math.round(x))), Math.max(1, Math.min(b.H - 2, Math.round(y))), def.size || 1, 2);
  if (!spot) return null;
  const u = spawnUnit(b, def, 2, spot[0], spot[1]);
  u.foes = opts.foes || [true, true]; u.rank = 0; u.spec = opts.roam || def.fly ? 'line' : 'carnival';
  u.carn = { zone: opts.zone ?? (zoneAt(b, spot[0], spot[1])?.n ?? 0), item: opts.item ?? null, post: opts.post || { x: spot[0], y: spot[1] }, leash: opts.leash ?? 12, roam: !!(opts.roam || def.fly), boss: !!opts.boss };
  if (b.carnival && b.carnival.wired) u.ammo = undefined;
  return u;
}

/** whether the zone still has a boss standing (or one yet to rise) */
export function bossAlive(b, zone) {
  for (const it of zone.bosses) if (!it.down) return true;
  return false;
}
// a boss stands until its impl says otherwise: alive(b, item) if it has one, else item.dead (set by the impl when
// the boss falls); a stand-in, or an impl that keeps item.ids, while item.ids[0] lives; item.pending: yet to rise
function itemAlive(b, it) {
  const impl = implOf(it);
  if (impl && impl.alive) return !!impl.alive(b, it);
  if (it.dead) return false;
  if (it.ids && it.ids.length) return !!(b.units[it.ids[0]] && b.units[it.ids[0]].alive);
  if (it.impl === 'registered') return it.rec !== undefined || !!it.pending; // bosses.js keeps a record (item.rec) per boss
  return !!it.pending;
}

export function giveTickets(b, side, n, why = '') {
  const C = b.carnival;
  if (!C || side < 0 || side > 1 || !n) return 0;
  C.tickets[side] = Math.max(0, C.tickets[side] + n);
  if (n > 0) C.earned[side] += n;
  b.events.push({ type: 'ticket', side, n, why, total: C.tickets[side] });
  return C.tickets[side];
}

/** a perk for a side: lasting (no ticks) or for `ticks`; mods as for armyBuff. Returns the perk entry */
export function perk(b, side, key, ticks, mods) {
  const C = b.carnival;
  if (!C || side < 0 || side > 1) return null;
  const list = C.perks[side];
  let p = list.find((q) => q.key === key);
  const until = ticks ? b.tick + ticks : Infinity;
  if (p) p.until = Math.max(p.until, until); else { p = { key, until, mods: mods || PERKS[key]?.mods || null, def: PERKS[key] || null, since: b.tick }; list.push(p); }
  if (mods) p.mods = mods;
  C.mult[side] = null;
  return p;
}
export function hasPerk(b, side, key) {
  const C = b.carnival;
  if (!C || side < 0 || side > 1) return false;
  return C.perks[side].some((p) => p.key === key && p.until > b.tick);
}
export function dropPerk(b, side, key) {
  const C = b.carnival;
  if (!C || side < 0 || side > 1) return;
  C.perks[side] = C.perks[side].filter((p) => p.key !== key); C.mult[side] = null;
}

/** an army-wide buff: mods { dmg, acc, rate, speed, def } multiply, regen adds hp per 10 ticks */
export function armyBuff(b, side, key, ticks, mods = {}) {
  const C = b.carnival;
  if (!C || side < 0 || side > 1) return null;
  const list = C.buffs[side], until = b.tick + (ticks ?? 100);
  let e = list.find((q) => q.key === key);
  if (e) { e.until = Math.max(e.until, until); e.mods = mods; } else list.push((e = { key, until, mods, since: b.tick }));
  C.mult[side] = null;
  b.events.push({ type: 'armyBuff', side, key, ticks: ticks ?? 100 });
  return e;
}
/** a buff on one unit (a grease tile, a fortune, a keg-stand): same mods as armyBuff */
export function unitBuff(b, u, key, ticks, mods = {}) {
  (u.cbs ||= {})[key] = { until: b.tick + (ticks ?? 20), mods };
}
function sideMods(b, side) {
  const C = b.carnival;
  let m = C.mult[side];
  if (m && m.tick === b.tick) return m.mods;
  const mods = {};
  const fold = (src) => { if (src) for (const k in src) mods[k] = (k === 'regen' ? (mods[k] || 0) + src[k] : (mods[k] ?? 1) * src[k]); };
  for (const e of C.buffs[side]) if (e.until > b.tick) fold(e.mods);
  for (const p of C.perks[side]) if (p.until > b.tick) { fold(p.mods); if (p.def && p.def.regen) fold({ regen: p.def.regen }); }
  C.mult[side] = { tick: b.tick, mods };
  return mods;
}
/** the multiplier on u's `key` (dmg | acc | rate | speed | def) from army buffs, perks and its own buffs */
export function buffMult(b, u, key) {
  const C = b.carnival;
  if (!C) return 1;
  let m = 1;
  if (u.side === 0 || u.side === 1) { const v = sideMods(b, u.side)[key]; if (v !== undefined) m *= v; }
  if (u.cbs) for (const k in u.cbs) { const e = u.cbs[k]; if (e.until <= b.tick) { delete u.cbs[k]; continue; } const v = e.mods[key]; if (v !== undefined) m *= v; }
  return m;
}
/** additive buffs (regen: hp per 10 ticks) */
export function buffSum(b, u, key) {
  const C = b.carnival;
  if (!C) return 0;
  let s = 0;
  if (u.side === 0 || u.side === 1) s += sideMods(b, u.side)[key] || 0;
  if (u.cbs) for (const k in u.cbs) { const e = u.cbs[k]; if (e.until > b.tick && e.mods[key]) s += e.mods[key]; }
  return s;
}
/** steps a unit may take this tick (battle.js walk): its move, times any speed buff, the fraction by chance */
export function carnivalSteps(b, u) {
  const m = buffMult(b, u, 'speed');
  if (m === 1) return u.def.move;
  const s = u.def.move * m, n = Math.floor(s);
  return n + (b.rng.next() < s - n ? 1 : 0);
}

// ---------- kidnapping ----------
const whereKey = (w) => (w && typeof w === 'object' ? w.id ?? `${w.x},${w.y}` : String(w));
/** shut a squad (a squad object or id, or a list of unit ids) in a booth or bowl until `until`; returns the group */
export function captureSquad(b, sq, where, until) {
  const C = b.carnival;
  if (!C) return null;
  const ids = Array.isArray(sq) ? sq : typeof sq === 'number' ? (b.squads[sq] ? b.squads[sq].members : []) : sq ? sq.members : [];
  const taken = [];
  let side = -1, sx = 0, sy = 0;
  for (const id of ids) {
    const u = b.units[id];
    if (!u || !u.alive || u.side > 1 || u.def.leader || u.captive || u.aboard >= 0 || u.x < 0) continue;
    if (side < 0) side = u.side; else if (u.side !== side) continue;
    occupy(b, u, 0);
    u.alive = false; u.captive = { at: whereKey(where), until, x: u.x, y: u.y, since: b.tick };
    taken.push(id); sx += u.x; sy += u.y;
  }
  if (!taken.length) return null;
  const x = where && where.x !== undefined ? Math.round(where.x) : Math.round(sx / taken.length), y = where && where.y !== undefined ? Math.round(where.y) : Math.round(sy / taken.length);
  const z = zoneAt(b, x, y);
  const g = { id: C.seq++, key: whereKey(where), ids: taken, side, x, y, zone: z ? z.n : 0, at: b.tick, until };
  C.captives.push(g);
  b.events.push({ type: 'captured', zone: g.zone, ids: taken, where: g.key, side, x, y, until });
  return g;
}
/** let out the captives held at `where` (all of them for null) of side bySide (any for undefined); returns their ids */
export function freeCaptives(b, where, bySide) {
  const C = b.carnival;
  if (!C) return [];
  const key = where === null || where === undefined ? null : whereKey(where), freed = [];
  for (let i = C.captives.length - 1; i >= 0; i--) {
    const g = C.captives[i];
    if ((key !== null && g.key !== key) || (bySide !== undefined && bySide !== null && g.side !== bySide)) continue;
    C.captives.splice(i, 1);
    const back = [];
    for (const id of g.ids) {
      const u = b.units[id];
      if (!u || !u.captive) continue;
      const spot = freeTileNear(b, g.x, g.y, u.def.size || 1, u.side);
      u.captive = null;
      if (!spot) continue;
      reviveUnit(b, u, spot[0], spot[1], Math.max(0.05, u.hp / u.def.hp));
      back.push(u);
    }
    if (!back.length) continue;
    const sq = addSquad(b, back);
    const home = nearestHeld(b, g.side, g.x, g.y);
    if (sq && home) sq.front = { kind: 'guard', point: home.id };
    for (const u of back) freed.push(u.id);
    b.events.push({ type: 'rescued', ids: back.map((u) => u.id), by: bySide ?? g.side, where: g.key, zone: g.zone, side: g.side, x: g.x, y: g.y });
  }
  return freed;
}
function nearestHeld(b, side, x, y) {
  let best = null, bd = Infinity;
  if (b.fronts) for (const id of b.fronts.points) { const p = b.cmd.points[id]; if (p.side !== side) continue; const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = p; } }
  return best;
}

// ---------- the stand-in boss (until src/engine/bosses.js registers the real one) ----------
const STAND_GUARDS = { gutrot: ['carn_mite', 4], morbidus: ['carn_ringhand', 3], festerglut: ['carn_mite', 6], giggles: ['carn_mite', 3], bobo: ['carn_mite', 2], chef: ['carn_cauldronBearer', 2], choir: ['carn_choirWarden', 3] };
const STAND_IN = {
  init(b, it, z) {
    if (it.after) { it.pending = true; return; } // phase 2: rises when the boss it follows is down
    raise(b, it, z);
  },
  tick(b, it, z) {
    if (!it.pending || !it.after) return;
    const first = z.bosses.find((q) => q.kind === it.after);
    if (first && !first.down) return;
    it.pending = false; raise(b, it, z);
    b.events.push({ type: 'bossPhase', kind: it.kind, phase: it.phase || 2, zone: z.n });
  },
};
function raise(b, it, z) {
  const boss = spawnDenizen(b, b.getDef(`carn_${it.kind}`) ? `carn_${it.kind}` : 'merc_sideshowBrute', it.x, it.y, { zone: z.n, item: it.id, leash: 14, boss: true });
  if (!boss) return;
  it.ids.push(boss.id);
  const [gid, n] = STAND_GUARDS[it.kind] || ['carn_mite', 3];
  for (let k = 0; k < n; k++) { const g = spawnDenizen(b, b.getDef(gid) ? gid : 'merc_carnivalImp', it.x + ((k % 3) - 1) * 2, it.y + (k < 3 ? -2 : 2), { zone: z.n, item: it.id, leash: 10 }); if (g) it.ids.push(g.id); }
}

// ---------- a denizen's turn (battle.js unitTick, side 2 with u.carn) ----------
/** true when the turn is used (always: a denizen never falls through into the armies' squad AI) */
export function carnivalUnit(b, u) {
  const C = b.carnival, c = u.carn;
  if (!C || !c) return false;
  const it = c.item ? C.items.get(c.item) : null, impl = it ? implOf(it) : null;
  if (impl && impl.unit && impl.unit(b, u, it, C.zones[it.zone - 1])) return true;
  if (c.roam) return roamTurn(b, u);
  const range = u.def.range || 1, sz = u.def.size || 1;
  // a foe in reach is fought where he stands
  let foe = null, fd = Infinity;
  near(b, u.x, u.y, range + sz + 1, (v) => {
    if (!v.alive || v.aboard >= 0 || !hostile(u, v)) return;
    const d = unitDist(u, v);
    if (d <= range && d < fd && (range <= 1 || d <= 1 || losCheck(b, u.x, u.y, v.x, v.y) > 0)) { fd = d; foe = v; }
  });
  if (foe) { u.face = Math.atan2(foe.y - u.y, foe.x - u.x); if (u.cd <= 0) attack(b, u, foe); return true; }
  // intruders near the post are hunted down, but never far from it
  const post = c.post, key = c.item || `z${c.zone}`;
  if (cheb(u.x, u.y, post.x, post.y) <= c.leash) {
    let tgt = false;
    near(b, post.x, post.y, c.leash, (v) => { if (!tgt && v.alive && v.aboard < 0 && hostile(u, v) && !v.def.fly && cheb(v.x, v.y, post.x, post.y) <= c.leash) tgt = true; });
    if (tgt) {
      const f = field(b, `cz:${key}`, 4, () => { const out = []; near(b, post.x, post.y, c.leash, (v) => { if (v.alive && v.aboard < 0 && hostile(u, v) && !v.def.fly && cheb(v.x, v.y, post.x, post.y) <= c.leash) out.push(v.y * b.W + v.x); }); return out; }, c.leash * 2 + 10);
      if (f && f[u.y * b.W + u.x] < 32767) { walk(b, u, f, range); return true; }
    }
  }
  // otherwise back to the post
  if (cheb(u.x, u.y, post.x, post.y) > 2) {
    const f = field(b, `cp:${key}:${post.x},${post.y}`, 600, () => { const out = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (walkable(b, post.x + dx, post.y + dy)) out.push((post.y + dy) * b.W + post.x + dx); return out.length ? out : [post.y * b.W + post.x]; });
    if (f && f[u.y * b.W + u.x] < 32767) walk(b, u, f, 1, 1);
  }
  return true;
}

// a roaming denizen (a flier, a spawn let loose, a rampaging beast): the carnival's own hunting turn, with no
// squad and no posture. It fights what is in reach, hunts the nearest foe within `roam` tiles (24), and
// otherwise drifts back to its post. (GAMES: added so roamers never enter the armies' squad code.)
const ROAM_R = 24;
export function roamTurn(b, u) {
  const c = u.carn, range = u.def.range || 1, fly = !!u.def.fly;
  if (u.landedUntil > b.tick && fly) return true;
  let foe = null, fd = Infinity, prey = null, pd = Infinity;
  near(b, u.x, u.y, ROAM_R, (v) => {
    if (!v.alive || v.aboard >= 0 || !hostile(u, v)) return;
    const d = unitDist(u, v);
    if (d <= range && d < fd && (range <= 1 || d <= 1 || losCheck(b, u.x, u.y, v.x, v.y) > 0)) { fd = d; foe = v; }
    if (d < pd && d <= ROAM_R && (fly || !v.def.fly)) { pd = d; prey = v; }
  });
  if (foe) { u.face = Math.atan2(foe.y - u.y, foe.x - u.x); if (u.cd <= 0) attack(b, u, foe); return true; }
  if (prey) {
    if (fly) { stepAir(b, u, prey); return true; }
    const f = field(b, `cr:${prey.id}:${prey.x >> 2},${prey.y >> 2}`, 6, () => [prey.y * b.W + prey.x], ROAM_R * 2);
    if (f && f[u.y * b.W + u.x] < 32767) { walk(b, u, f, range); return true; }
  }
  const post = c.post;
  if (cheb(u.x, u.y, post.x, post.y) > 3) {
    if (fly) { stepAir(b, u, post); return true; }
    const f = field(b, `cp:${post.x},${post.y}`, 600, () => [post.y * b.W + post.x]);
    if (f && f[u.y * b.W + u.x] < 32767) walk(b, u, f, 1, 2);
  }
  return true;
}

// ---------- deployment (battle.js createBattle): each army forms up in its own gate, the front ranks first ----------
export function carnivalSpawnTiles(b, scn, side, open) {
  const g = (scn.carnival.gates || []).find((q) => q.side === side);
  if (!g) return [];
  const r = g.rect, tiles = [];
  for (let y = r.y + 1; y < r.y + r.h - 1; y++) for (let x = r.x + 1; x < r.x + r.w - 1; x++) {
    if (!open(x, y)) continue;
    const depth = side === 0 ? r.x + r.w - x : x - r.x;
    tiles.push({ i: y * b.W + x, k: depth * 1000 + Math.abs(y - g.y) });
  }
  tiles.sort((a, c) => a.k - c.k);
  return tiles.map((t) => t.i);
}

// ---------- the commander's fall (battle.js updateSquad) ----------
/** a squad near a fallen commander breaks: in this mode it is a fixed flight to the banner */
export function breakTicks(b) { return b.carnival ? BREAK_TICKS : 150; }

// ---------- how hard the carnival bites (battle.js damage: a blow from side 2 on a soldier of the armies) ----------
// GAMES (pacing): with its bosses, troupe, rides and games the carnival killed 50-90% of both armies, and battles
// ended with them in single figures; at this rate the armies mostly fight each other and the carnival takes a
// quarter or so of the dead. (globalThis.__carnBite overrides it, for tuning.)
export const CARNIVAL_BITE = 0.25;
export function carnivalBite(b, dmg) {
  const k = globalThis.__carnBite ?? CARNIVAL_BITE;
  return dmg <= 1 ? dmg : Math.max(1, Math.round(dmg * k));
}

// ---------- once a tick (battle.js stepBattle): carnivalTick after frontsTick, carnivalLate after the blows land ----------
export function carnivalTick(b) {
  const C = b.carnival;
  if (!C) return;
  if (!C.wired) wire(b);
  if (!C.inited) initItems(b);
  // the banners are locked while a boss stands
  for (const z of C.zones) { const p = zonePoint(b, z); if (p) p.lock = bossAlive(b, z); }
  // the rides, games and bosses
  for (const z of C.zones) for (const list of ['rides', 'games', 'bosses']) for (const it of z[list]) {
    const impl = implOf(it);
    if (impl && impl.tick) impl.tick(b, it, z);
  }
  // the perks that pay out over time, the regeneration buffs
  if (b.tick % 10 === 0) {
    for (const side of [0, 1]) for (const p of C.perks[side]) {
      const d = p.def;
      if (!d || p.until <= b.tick) continue;
      if (d.tickets && b.tick % d.tickets[1] === 0) giveTickets(b, side, d.tickets[0], d.name);
      if (d.supply && b.tick % d.supply[1] === 0) { const z = C.zones.find((q) => q.perk === p.key), pt = zonePoint(b, z); if (pt && pt.side === side) addSupply(b, pt, side, pt.x, pt.y, d.supply[0], -1); }
    }
    for (const u of b.units) {
      if (!u.alive || u.hp >= u.def.hp || u.aboard >= 0) continue;
      const n = buffSum(b, u, 'regen');
      if (n > 0) u.hp = Math.min(u.def.hp, u.hp + n);
    }
    for (const side of [0, 1]) { const before = C.buffs[side].length + C.perks[side].length; C.buffs[side] = C.buffs[side].filter((e) => e.until > b.tick); C.perks[side] = C.perks[side].filter((p) => p.until > b.tick); if (C.buffs[side].length + C.perks[side].length !== before) C.mult[side] = null; }
    // the stores in carnival dress: crates are Bile-Kegs and Rancid Ration Crates
    if (b.cmd) for (const c of b.cmd.crates) if (!c.kind) { c.kind = c.id % 2 ? 'bileKeg' : 'rationCrate'; c.name = CRATE_KINDS[c.kind]; }
  }
  // the kidnapped: rescued by their own raiders at the booth, or drowned when time runs out
  if (C.captives.length && b.tick % 5 === 0) {
    for (const g of C.captives.slice()) {
      if (b.tick >= g.until) {
        C.captives.splice(C.captives.indexOf(g), 1);
        for (const id of g.ids) { const u = b.units[id]; if (u) { u.captive = null; u.hp = 0; } }
        b.events.push({ type: 'drowned', ids: g.ids, where: g.key, zone: g.zone, side: g.side, x: g.x, y: g.y });
        continue;
      }
      let rescuer = null, threat = false;
      near(b, g.x, g.y, 4, (v) => {
        if (!v.alive || v.aboard >= 0) return;
        const d = cheb(v.x, v.y, g.x, g.y);
        if (v.side === g.side && d <= 2 && (v.spec === 'vanguard' || v.spec === 'scout' || v.spec === 'commander')) rescuer = v;
        else if (v.side !== g.side && d <= 3 && (v.side < 2 || (v.foes && v.foes[g.side]))) threat = true;
      });
      if (rescuer && !threat) freeCaptives(b, g.key, g.side);
    }
  }
  // spend the tickets: engineers first while short of them, else a supply wagon
  if (b.tick % SPEND_EVERY === 0) for (const side of [0, 1]) for (let k = 0; k < 3 && spendTickets(b, side); k++); // up to three purchases a round
}

/** after the tick's blows have landed (battle.js stepBattle, before checkWinner): the fallen bosses, the banners
 * that changed hands, the events handed to the impls that listen, the score */
export function carnivalLate(b) {
  const C = b.carnival;
  if (!C || !C.inited) return;
  let deaths = null, downs = null;
  for (const z of C.zones) for (const it of z.bosses) {
    if (it.down || itemAlive(b, it)) continue;
    if (!downs) { downs = b.events.filter((e) => e.type === 'bossDown'); deaths = new Map(); for (const e of b.events) if (e.type === 'death') deaths.set(e.id, e.by); }
    const told = downs.find((e) => e.kind === it.kind && (e.zone === z.n || e.zone === undefined || e.zone < 0));
    let by = -1;
    if (told) by = told.by ?? -1;
    else if (it.ids.length && deaths.has(it.ids[0]) && b.units[deaths.get(it.ids[0])]) by = b.units[deaths.get(it.ids[0])].side;
    else by = lastBlow(b, it);
    bossDown(b, z, it, by > 1 ? -1 : by, !!told);
  }
  for (const z of C.zones) {
    const p = zonePoint(b, z);
    if (!p) continue;
    p.lock = bossAlive(b, z);
    if (p.side === z.side) continue;
    const from = z.side;
    z.side = p.side; z.takenAt = b.tick;
    if (from === 0 || from === 1) dropPerk(b, from, z.perk);
    if (p.side === 0 || p.side === 1) {
      perk(b, p.side, z.perk);
      if (!z.everTaken) { z.everTaken = true; giveTickets(b, p.side, TICKETS.zone, `took ${z.name}`); }
    }
    b.events.push({ type: 'zoneTaken', zone: z.n, side: p.side, from, name: z.name, perk: z.perk, x: p.x, y: p.y });
  }
  if (b.events.length) for (const z of C.zones) for (const list of ['rides', 'games', 'bosses']) for (const it of z[list]) {
    const impl = implOf(it);
    if (impl && impl.onEvent) for (const e of b.events) impl.onEvent(b, e, it, z);
  }
  scoreNow(b);
}
function scoreNow(b) {
  const C = b.carnival;
  if (!b.fronts) return;
  const held = [0, 0];
  for (const id of b.fronts.points) { const s = b.cmd.points[id].side; if (s === 0 || s === 1) held[s]++; }
  C.held = held;
  for (const s of [0, 1]) C.score[s] = held[s] + SCORE.boss * C.kills[s] + (C.finalBy === s ? SCORE.final : 0);
}
// who struck the boss last, when the death event has passed (a stand-in's guess: the side with most near)
function lastBlow(b, it) {
  const u = b.units[it.ids[0]];
  if (!u) return -1;
  const n = [0, 0];
  near(b, u.x, u.y, 6, (v) => { if (v.alive && v.side < 2) n[v.side]++; });
  return n[0] === n[1] ? -1 : n[0] > n[1] ? 0 : 1;
}
// told: the boss's own module already announced it (and paid the tickets): the core only keeps the tally
function bossDown(b, z, it, by, told = false) {
  const C = b.carnival;
  it.down = b.tick; it.by = by;
  const final = it.kind === FINAL;
  if (by === 0 || by === 1) {
    C.kills[by]++;
    if (!told) giveTickets(b, by, final ? TICKETS.final : TICKETS.boss, `slew ${it.kind}`);
    if (final) { C.finalBy = by; armyBuff(b, by, LEECHLORD.key, 1e6, { ...LEECHLORD.mods, regen: LEECHLORD.regen }); } // decisive: to the end of the battle
  }
  if (!told) b.events.push({ type: 'bossDown', zone: z.n, kind: it.kind, by, id: it.ids[0] ?? -1, final });
  if (!bossAlive(b, z)) b.events.push({ type: 'zoneUnlocked', zone: z.n, name: z.name, by });
}

// one purchase, if the side can afford one: true when it bought something
function spendTickets(b, side) {
  const C = b.carnival;
  if (!b.fronts || !b.cmd) return false;
  const own = b.fronts.points.map((id) => b.cmd.points[id]).filter((p) => p.side === side);
  if (!own.length) return false;
  const engineers = b.units.reduce((n, u) => n + (u.alive && u.side === side && u.spec === 'engineer' ? 1 : 0), 0);
  if (C.tickets[side] >= PRICE.engineers && engineers < ENGINEER_CAP) {
    // a squad of engineers marches out of the gate (or the nearest banner the side holds)
    const gate = C.gates.find((g) => g.side === side), home = (gate && b.cmd.points[gate.pid] && b.cmd.points[gate.pid].side === side) ? b.cmd.points[gate.pid] : own[0];
    const def = engineerDef(b, side);
    if (!def) return false;
    const fresh = [];
    for (let k = 0; k < 3; k++) {
      const spot = freeTileNear(b, home.x + (k - 1) * 2, home.y + 2, def.size || 1, side);
      if (!spot) break;
      const u = spawnUnit(b, def, side, spot[0], spot[1]);
      u.rank = 0; u.spec = 'engineer';
      if (def.style === 'ranged' && !def.fly) u.ammo = 40;
      fresh.push(u);
    }
    if (!fresh.length) return false;
    const sq = addSquad(b, fresh);
    if (sq) sq.front = { kind: 'guard', point: home.id };
    C.tickets[side] -= PRICE.engineers; C.spent[side] += PRICE.engineers;
    b.events.push({ type: 'ticketSpent', side, on: 'engineers', n: PRICE.engineers, total: C.tickets[side], ids: fresh.map((u) => u.id), point: home.id });
    b.events.push({ type: 'reinforce', side, ids: fresh.map((u) => u.id), carnival: 'engineers' });
    return true;
  }
  if (C.tickets[side] >= PRICE.wagon) {
    // a supply wagon rolls in to the banner that is shortest of stores
    const p = own.slice().sort((a, c) => a.stock - c.stock)[0];
    addSupply(b, p, side, p.x, p.y, 3, -1);
    C.tickets[side] -= PRICE.wagon; C.spent[side] += PRICE.wagon;
    b.events.push({ type: 'ticketSpent', side, on: 'wagon', n: PRICE.wagon, total: C.tickets[side], point: p.id, x: p.x, y: p.y });
    return true;
  }
  return false;
}
// what the side sends as engineers: one of its own engineers' kind, else its plainest foot soldier
function engineerDef(b, side) {
  let eng = null, line = null, lc = new Map();
  for (const u of b.units) {
    if (u.side !== side) continue;
    const d = u.baseDef || u.def;
    if (u.spec === 'engineer' && !eng) eng = d;
    if (!d.fly && (d.size || 1) === 1 && d.style === 'melee' && !d.leader && d.role !== 'siege') lc.set(d, (lc.get(d) || 0) + 1);
  }
  for (const [d, n] of lc) if (!line || n > lc.get(line)) line = d;
  return eng || line;
}

// the helpers, for a module that would rather not import this one (bosses.js takes them through useCarnival)
export function carnivalApi() {
  return { giveTickets, armyBuff, unitBuff, perk, hasPerk, dropPerk, buffMult, buffSum, captureSquad, freeCaptives, zoneAt, zoneByKey, zonePoint, bossAlive, spawnDenizen, itemsOf, carnivalItem, BREAK_TICKS };
}

// ---------- the win (battle.js checkWinner) ----------
// the fronts rules (all banners held and the enemy general dead, a wipe-out, a rout); but at the time limit, or
// when fronts.js calls a lull, the carnival's own score decides: banners held, +2 a boss slain, +6 the Leechlord
export function carnivalWinner(b, a0, a1) {
  const C = b.carnival;
  if (b.tick >= b.maxTicks && a0 > 0 && a1 > 0 && b.fronts) {
    scoreNow(b);
    const s = C.score;
    if (s[0] !== s[1]) { const w = s[0] > s[1] ? 0 : 1; b.events.push({ type: 'timeUp', carnival: true, score: s.slice(), winner: w }); return w; }
  }
  const n = b.events.length, w = frontsWinner(b, a0, a1);
  if (w === null || !b.fronts) return w;
  const ev = b.events.slice(n).find((e) => e.type === 'lull' || e.type === 'timeUp');
  if (!ev) return w;
  scoreNow(b);
  const s = C.score;
  ev.carnival = true; ev.fronts = ev.score; ev.score = s.slice();
  if (s[0] === s[1]) return w; // level on the carnival's score: the fronts score breaks the tie
  ev.winner = s[0] > s[1] ? 0 : 1;
  return ev.winner;
}

// ---------- ticker lines (src/render/landView.js) ----------
export const CARNIVAL_EVENTS = new Set(['zoneTaken', 'zoneUnlocked', 'ticket', 'ticketSpent', 'captured', 'rescued', 'drowned', 'armyBuff']);
const said = new WeakMap();
/** the ticker line for one of the core's events, or null: { side, text } (side 2 colours it as the carnival) */
export function carnivalLine(b, e) {
  const C = b.carnival;
  if (!C) return null;
  const who = (s) => (b.sides[s] ? b.sides[s].name : 'the carnival');
  const z = e.zone ? C.zones[e.zone - 1] : null;
  const S = said.get(b) || (said.set(b, {}), said.get(b));
  const once = (key, gap) => { if ((S[key] ?? -1e9) + gap > b.tick) return false; S[key] = b.tick; return true; };
  switch (e.type) {
    case 'zoneTaken': return e.side > 1 ? null : { side: e.side, text: `The ${who(e.side)} plant their Carnival Banner in ${e.name}${PERKS[e.perk] ? ` and gain ${PERKS[e.perk].name}` : ''}` };
    case 'zoneUnlocked': return z ? { side: 2, text: `${z.name}: its last boss is down, the banner can be taken` } : null;
    case 'ticket': return e.n >= 3 && once(`t${e.side}`, 20) ? { side: e.side, text: `+${e.n} Rancid Tickets for the ${who(e.side)}${e.why ? ` (${e.why})` : ''}: ${e.total} in hand` } : null;
    case 'ticketSpent': return { side: e.side, text: e.on === 'engineers' ? `The ${who(e.side)} spend ${e.n} Rancid Tickets: an engineer squad marches out` : `The ${who(e.side)} spend ${e.n} Rancid Tickets: a supply wagon of Bile-Kegs and Rancid Ration Crates rolls in` };
    case 'captured': return { side: 2, text: `${e.ids.length} of the ${who(e.side)} are shut in a carnival booth${z ? ` in ${z.name}` : ''}: raiders must cut them loose` };
    case 'rescued': return { side: e.side, text: `Raiders cut ${e.ids.length} kidnapped soldiers loose` };
    case 'drowned': return { side: 2, text: `${e.ids.length} kidnapped soldiers of the ${who(e.side)} drown in the carnival` };
    case 'armyBuff': return e.key === 'leechlordSlain' && once(`lb${e.side}`, 200) ? { side: e.side, text: `The Leechlord is slain: the ${who(e.side)} fight on in a fury to the end of the day` } : null;
    default: return null;
  }
}
