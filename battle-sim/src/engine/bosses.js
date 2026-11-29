// The Carnival of Chaos: its bosses (the units are in src/data/carnivalUnits.js; the mode is carnival.js).
//
// Each boss guards a zone of the carnival for side 2, hostile to both armies. A boss and its entourage
// are a "record" (b.bosses.list[k]): who, where its home is, what it is doing. Every boss:
//  - stands on its home ground (the zone's banner) and fights whoever comes within its aggro radius,
//    chasing no further than its leash, so it gates its zone without wandering off across the map;
//  - has one trick of its own, run on a timer or in its turn, that the armies can read and answer
//    (kill the bearers, brace behind barricades, cut the strings with air or artillery, break the vats...);
//  - when it dies, emits `bossDown` { zone, kind, by: the killer's side or -1, x, y, final } and its zone
//    can be taken (carnival.js reads zoneBossAlive).
// The finale: Giggles and Bobo (the opening act), then Ringmaster Morbidus (phase 1) once both are down,
// then Festerglut the Leechlord (phase 2) rising from the central cauldron when Morbidus falls.
//
// Engine hooks (each a single line in a shared file):
//  - neutrals.js neutralUnit: a side-2 unit with `bossOf` takes its turn here (bossUnit);
//  - battle.js unitTick: an army unit with `bossDuty` (lured by Giggles, sent to break a vat) does that first;
//  - battle.js damage: a dying unit with `bossOf` or a `burst` def reports here (bossDeath);
//  - battle.js and roles.js heals: a heal on a unit the Choir has hexed wounds instead (hexedHeal).
// Registration: carnival.js dispatches { init(b, item, zone), tick(b, item, zone) } per boss kind
// (registerBosses(registerBoss)); every impl.tick runs the whole boss system once per battle tick.
import { STRUCTURES } from '../data/structures.js';
import { spawnUnit, freeTileNear, field, walk, walkable, near, attack, unitDist, hostile, canStand, canStandAir, occupy, damage, queueHit,
  rebuildGrid, damageStructure, stepAir, squadUnits, reviveUnit, nearestEnemyDist } from './battle.js';
import { burnSupply } from './supply.js';
import { isCav } from './roles.js';

const INF = 32767;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
export const BOSS_TICKETS = 4, FINAL_TICKETS = 8; // Rancid Tickets for the side that kills a boss / the final boss
const airborne = (b, u) => u.def.fly && !(u.landedUntil > b.tick);
const sz = (u) => u.def.size || 1;
const cx = (u) => u.x + (sz(u) - 1) / 2, cy = (u) => u.y + (sz(u) - 1) / 2;
const rectGap = (u, s) => Math.max(s.x - (u.x + sz(u) - 1), u.x - (s.x + s.w - 1), s.y - (u.y + sz(u) - 1), u.y - (s.y + s.h - 1), 0);
const clampX = (b, x) => Math.max(1, Math.min(b.W - 2, Math.round(x))), clampY = (b, y) => Math.max(1, Math.min(b.H - 2, Math.round(y)));

// ---------- the carnival runtime's helpers (carnival.js), when it is there ----------
let CV = null;
/** carnival.js hands over its helpers (giveTickets, armyBuff, ...) so bosses never import it (no import cycle) */
export function useCarnival(api) { CV = api || null; }
function tickets(b, side, n, why) {
  if (side < 0 || side > 1 || !n) return;
  if (CV && CV.giveTickets) CV.giveTickets(b, side, n, why);
  else if (b.carnival && b.carnival.tickets) { b.carnival.tickets[side] += n; b.events.push({ type: 'ticket', side, n, why }); }
}
function buff(b, side, key, ticks, mods) {
  if (CV && CV.armyBuff) CV.armyBuff(b, side, key, ticks, mods);
  else b.events.push({ type: 'armyBuff', side, key, ticks });
  (state(b).buffs[side] ||= {})[key] = { until: b.tick + ticks, mods };
}

// ---------- state ----------
function state(b) {
  return (b.bosses ||= { list: [], patches: [], shred: new Set(), shredDefs: new Map(), poles: [0, 0], tick: -1, kills: [0, 0], buffs: [{}, {}], said: {} });
}
/** whether any boss of zone `n` still lives (or is yet to enter: the finale's later acts) */
export function zoneBossAlive(b, n) {
  const S = b.bosses;
  return !!S && S.list.some((r) => r.zone === n && r.state !== 'dead');
}
/** the live boss records, for tools and tests */
export function bossRecords(b) { return b.bosses ? b.bosses.list : []; }

// ---------- the kinds ----------
// unit: the boss; entourage: [unit, count, brole]; aggro: how far from home it picks fights; leash: how far
// it will chase. every / tick: its timed trick. act: its own turn (true when it used the turn).
const KINDS = {
  gutrot: { unit: 'carn_gutrot', entourage: [['carn_mite', 6, 'horde'], ['carn_rotHound', 2, 'guard']], aggro: 9, leash: 14, tick: gutrotTick, death: gutrotDeath },
  mucus: { unit: 'carn_mucus', entourage: [['carn_rotHound', 2, 'guard'], ['carn_acrobat', 2, 'guard']], aggro: 14, leash: 26, act: mucusAct },
  chef: { unit: 'carn_chef', entourage: [['carn_cauldronBearer', 4, 'bearer'], ['carn_gutBurster', 2, 'guard']], aggro: 8, leash: 12, minion: { bearer: bearerAct }, minionDeath: chefMinionDeath },
  choir: { unit: 'carn_choir', entourage: [['carn_choirWarden', 4, 'warden']], aggro: 10, leash: 6, act: choirAct, minion: { warden: wardenAct } },
  sloshbelly: { unit: 'carn_sloshbelly', entourage: [['carn_mite', 3, 'guard'], ['carn_gutBurster', 1, 'guard']], aggro: 9, leash: 10, tick: sloshTick },
  pussknuckle: { unit: 'carn_pussknuckle', entourage: [['carn_mite', 3, 'guard']], aggro: 8, leash: 12, act: pussAct },
  stitchwright: { unit: 'carn_stitchwright', entourage: [['carn_dummy', 4, 'guard']], aggro: 10, leash: 8, act: stitchAct, tick: stitchTick, death: stitchDeath },
  mamamange: { unit: 'carn_mamamange', entourage: [['carn_rotHound', 2, 'guard']], aggro: 9, leash: 14, act: mangeAct },
  sawbones: { unit: 'carn_sawbones', entourage: [['carn_rotPatient', 2, 'guard']], aggro: 8, leash: 12, act: sawAct, death: sawDeath },
  gangrene: { unit: 'carn_gangrene', entourage: [['carn_rotPatient', 2, 'guard']], aggro: 8, leash: 10, act: gangreneAct, tick: gangreneTick },
  barnacle: { unit: 'carn_barnacle', entourage: [['carn_bogCrab', 3, 'guard']], aggro: 12, leash: 0, act: barnacleAct, tick: barnacleTick },
  campanologist: { unit: 'carn_campanologist', entourage: [['carn_acrobat', 3, 'guard']], aggro: 8, leash: 12, tick: bellTick },
  giggles: { unit: 'carn_giggles', entourage: [['carn_mite', 5, 'horde']], aggro: 10, leash: 14, act: gigglesAct, tick: gigglesTick },
  bobo: { unit: 'carn_bobo', entourage: [['carn_gutBurster', 4, 'guard']], aggro: 8, leash: 12, tick: boboTick, death: boboDeath },
  morbidus: { unit: 'carn_morbidus', entourage: [['carn_ringhand', 3, 'guard'], ['carn_dummy', 3, 'guard']], aggro: 12, leash: 18, waitFor: morbidusReady, onSpawn: morbidusEnters, tick: morbidusTick, death: morbidusDeath },
  festerglut: { unit: 'carn_festerglut', entourage: [['carn_bogBeast', 1, 'spawn'], ['carn_mite', 6, 'spawn']], aggro: 12, leash: 18, waitFor: festerReady, onSpawn: festerRises, tick: festerTick, death: festerDeath },
};
export const BOSS_KINDS = Object.keys(KINDS);

// ---------- registration and set-up ----------
function impl(kind) {
  return {
    init(b, item, zone) { return addBoss(b, kind, item, zone); },
    tick(b) { bossesTick(b); },
  };
}
/** register every boss kind with carnival.js's dispatch table: registerBosses(registerBoss) (a no-op without it) */
export function registerBosses(registerBoss) {
  if (typeof registerBoss !== 'function') return;
  for (const kind of BOSS_KINDS) registerBoss(kind, impl(kind));
}
/** a boss record for this item (scn.carnival.zones[].bosses[] { kind, x, y }) */
export function addBoss(b, kind, item, zone = null) {
  const K = KINDS[kind];
  if (!K || !b.getDef(K.unit)) return null;
  const S = state(b);
  const rec = { id: S.list.length, kind, zone: zone ? zone.n : item.zone ?? -1, item, home: { x: clampX(b, item.x), y: clampY(b, item.y) }, rect: zone ? zone.rect : null,
    unit: -1, minions: [], state: 'pending', foes: [true, true], t: {}, since: b.tick, name: b.getDef(K.unit).name };
  S.list.push(rec);
  item.rec = rec.id;
  if (!K.waitFor) spawnRec(b, rec);
  return rec;
}
/** for tests and tools: a boss of this kind at (x, y), outside any carnival */
export function spawnBossAt(b, kind, x, y, zoneN = -1) { return addBoss(b, kind, { kind, x, y, zone: zoneN }, null); }
/** for tests: every boss item of scn.carnival (what carnival.js does through the dispatch) */
export function initBossesFromScn(b, scn) {
  for (const z of (scn.carnival && scn.carnival.zones) || []) for (const it of z.bosses || []) addBoss(b, it.kind, it, z);
}

function enlist(b, rec, id, x, y, brole) {
  const def = b.getDef(id);
  if (!def) return null;
  const z = def.size || 1, ux = rec.unit >= 0 ? b.units[rec.unit] : null;
  const spot = def.fly ? airSpot(b, clampX(b, x), clampY(b, y), z) : freeTileNear(b, clampX(b, x), clampY(b, y), z, 2) || freeTileNear(b, rec.home.x, rec.home.y, z, 2) || (ux && ux.x >= 0 ? freeTileNear(b, ux.x, ux.y, z, 2) : null);
  if (!spot) return null;
  const u = spawnUnit(b, def, 2, spot[0], spot[1]);
  u.foes = rec.foes; u.bossOf = rec.id; u.brole = brole; u.rank = brole === 'boss' ? 3 : 2; u.spec = 'boss'; // (ranked: no promotions in the field)
  u.face = Math.atan2(b.H / 2 - u.y, b.W / 2 - u.x);
  if (brole !== 'boss') rec.minions.push(u.id);
  return u;
}
function airSpot(b, x0, y0, z) {
  for (let r = 0; r <= 8; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const x = x0 + dx, y = y0 + dy;
    if (x >= 1 && y >= 1 && x < b.W - z && y < b.H - z && canStandAir(b, x, y, z, -1)) return [x, y];
  }
  return null;
}
function spawnRec(b, rec) {
  const K = KINDS[rec.kind];
  const u = enlist(b, rec, K.unit, rec.home.x, rec.home.y, 'boss');
  if (!u) { rec.state = 'dead'; return; }
  rec.unit = u.id; rec.state = 'active'; rec.since = b.tick; rec.t.lastHp = u.hp;
  for (const [id, n, brole] of K.entourage) for (let k = 0; k < n; k++) enlist(b, rec, id, rec.home.x + b.rng.int(-4, 4), rec.home.y + b.rng.int(-4, 4), brole);
  if (K.onSpawn) K.onSpawn(b, rec, u);
}
const bossOf = (b, rec) => { const u = b.units[rec.unit]; return u && u.alive ? u : null; };
const recsOf = (b, kind) => state(b).list.filter((r) => r.kind === kind);
const sameZone = (r, rec) => r.zone === rec.zone || (r.zone < 0 && rec.zone < 0 && Math.hypot(r.home.x - rec.home.x, r.home.y - rec.home.y) < 30);
const minionsAlive = (b, rec, brole) => rec.minions.map((id) => b.units[id]).filter((v) => v.alive && v.bossOf === rec.id && (!brole || v.brole === brole));

// ---------- the tick (once per battle tick, whichever impl.tick calls it) ----------
export function bossesTick(b) {
  const S = b.bosses;
  if (!S || S.tick === b.tick) return;
  S.tick = b.tick;
  for (const rec of S.list) {
    const K = KINDS[rec.kind];
    if (rec.state === 'pending') { if (K.waitFor(b, rec)) spawnRec(b, rec); continue; }
    if (rec.state === 'reviving') { reviveTick(b, rec); continue; }
    if (rec.state !== 'active') continue;
    const u = bossOf(b, rec);
    if (!u) continue;
    if (K.tick) K.tick(b, rec, u);
    if (b.tick % 10 === rec.id % 10) callToArms(b, rec, u);
    // left alone for a while, a boss slowly mends (it never chases far, so an army that pulls back finds it a little healed)
    if (b.tick % 10 === rec.id % 10) {
      const ne = nearestEnemyDist(b, u, KINDS[rec.kind].aggro);
      rec.t.quiet = ne.t ? 0 : (rec.t.quiet || 0) + 10;
      if (rec.t.quiet >= 40 && u.hp < u.def.hp) u.hp = Math.min(u.def.hp, u.hp + Math.ceil(u.def.hp * 0.01));
    }
  }
  // burning warp-ale on the ground
  if (S.patches.length) {
    S.patches = S.patches.filter((p) => p.until > b.tick);
    if (b.tick % 3 === 0) for (const p of S.patches) near(b, p.x, p.y, p.r + 1, (v) => {
      if (!v.alive || v.side > 1 || v.aboard >= 0 || airborne(b, v) || Math.hypot(v.x - p.x, v.y - p.y) > p.r) return;
      damage(b, v, b.rng.int(1, 3), null, 'magic');
    });
  }
  // armour that Sawbones shredded knits again
  for (const id of S.shred) {
    const v = b.units[id];
    if (v.alive && v.shredUntil > b.tick) continue;
    if (v.def === v.shredDef) v.def = v.shredOrig;
    v.shredDef = v.shredOrig = null; S.shred.delete(id);
  }
  // mites routed by Gutrot's fall scatter and are gone
  if (b.tick % 5 === 0) for (const rec of S.list) for (const id of rec.minions) {
    const v = b.units[id];
    if (v.alive && v.routUntil && v.routUntil <= b.tick) { v.alive = false; v.hp = 0; occupy(b, v, 0); b.events.push({ type: 'death', id: v.id, by: -1, fled: true }); }
  }
  if (b.tick % 10 === 0) poleWalls(b);
}

// ---------- the armies take the fight to a boss on their road ----------
// Troops near a boss's ground with no enemy soldiers about go at it (the shooters from range, fliers too),
// so a zone's boss is fought by whoever comes to take the zone, not just by those it happens to touch.
const FIGHTERS = 45; // at most this many sent at one boss at a time
function callToArms(b, rec, u) {
  const R = KINDS[rec.kind].aggro + 3;
  let busy = 0;
  const cand = [];
  near(b, rec.home.x, rec.home.y, R + 2, (v) => {
    if (!v.alive || v.side > 1 || v.aboard >= 0 || v.puppet || v.def.leader || v.flag || v.captive) return;
    if (v.bossDuty) { if (v.bossDuty.kind === 'fight' && v.bossDuty.rec === rec.id) busy++; return; }
    if (v.spec === 'medic' || v.spec === 'engineer' || v.def.role === 'support' || Math.hypot(v.x - rec.home.x, v.y - rec.home.y) > R) return;
    cand.push(v);
  });
  if (!busy && cand.length < 6) return; // they go in together, not one by one
  for (const v of cand) {
    if (busy >= FIGHTERS) break;
    if (armyFoeNear(b, v, 7)) continue;
    v.bossDuty = { kind: 'fight', rec: rec.id, until: b.tick + 40 }; busy++;
  }
}
// what a boss's weak point is, for the shooters and the light troops sent at it: the Chef's cauldron-bearers,
// Nurse Gangrene behind the Doctor, the Choir's wardens never (they are the guard to get past)
const LIGHT = (u) => u.def.style !== 'melee' || (u.def.move || 1) >= 2 || u.spec === 'vanguard' || u.spec === 'scout';
function priority(b, rec, u) {
  if (!LIGHT(u)) return null;
  let list = null;
  if (rec.kind === 'chef') list = minionsAlive(b, rec, 'bearer');
  else if (rec.kind === 'sawbones') { const n = nurseFor(b, rec); const g = n && bossOf(b, n); list = g ? [g] : null; }
  if (!list || !list.length) return null;
  let best = null, bd = Infinity;
  for (const v of list) { const d = Math.hypot(v.x - u.x, v.y - u.y); if (d < bd) { bd = d; best = v; } }
  return best;
}
function armyFoeNear(b, v, r) {
  let f = false;
  near(b, v.x, v.y, r, (t) => { if (!f && t.alive && t.aboard < 0 && t.side < 2 && t.side !== v.side && Math.hypot(t.x - v.x, t.y - v.y) <= r) f = true; });
  return f;
}

// ---------- a boss-side unit's turn (from neutrals.js neutralUnit) ----------
export function bossUnit(b, u) {
  const S = b.bosses, rec = S && S.list[u.bossOf];
  if (!rec || u.x < 0) return true;
  if (u.routUntil > b.tick) return flee(b, u);
  if (u.brole === 'puppet') return puppetAI(b, u);
  const K = KINDS[rec.kind];
  const fn = u.brole === 'boss' ? K.act : K.minion && K.minion[u.brole];
  if (fn && rec.state === 'active' && fn(b, u, rec)) return true;
  const spawn = u.brole === 'spawn';
  return guard(b, u, rec, K.aggro + (spawn ? 4 : 0), K.leash + (spawn ? 4 : 0));
}
function guard(b, u, rec, aggro, leash) {
  const reach = u.def.range || 1;
  const foe = closeFoe(b, u, reach);
  if (foe) return strike(b, u, foe);
  if (leash <= 0) return true; // fixed in place
  const dh = Math.hypot(u.x - rec.home.x, u.y - rec.home.y);
  if (dh < leash) { const q = quarry(b, u, rec.home, aggro); if (q) return chase(b, u, q); }
  if (dh > 2.5) goHome(b, u, rec);
  return true;
}
function canHit(b, u, v) { return u.def.style !== 'melee' || !airborne(b, v) || airborne(b, u); }
function closeFoe(b, u, r) {
  let best = null, bd = Infinity;
  near(b, u.x, u.y, r + sz(u) + 1, (v) => {
    if (!v.alive || v.aboard >= 0 || !hostile(u, v) || !canHit(b, u, v)) return;
    const d = unitDist(u, v);
    if (d <= r && d < bd) { bd = d; best = v; }
  });
  return best;
}
function quarry(b, u, home, aggro) {
  let best = null, bd = Infinity;
  near(b, home.x, home.y, aggro + 2, (v) => {
    if (!v.alive || v.aboard >= 0 || !hostile(u, v) || !canHit(b, u, v) || Math.hypot(v.x - home.x, v.y - home.y) > aggro) return;
    const d = unitDist(u, v);
    if (d < bd) { bd = d; best = v; }
  });
  return best;
}
function strike(b, u, t) {
  if (unitDist(u, t) <= (u.def.range || 1)) {
    if (u.cd <= 0) attack(b, u, t);
    else u.face = Math.atan2(t.y - u.y, t.x - u.x);
    return true;
  }
  return chase(b, u, t);
}
function chase(b, u, t) {
  if (u.def.fly) { stepAir(b, u, t); return true; }
  if (unitDist(u, t) <= 3) return stepToward(b, u, t.x, t.y) || true;
  const f = field(b, `bU${t.id}:${t.x >> 2},${t.y >> 2}`, 6, () => around(b, t.x, t.y, sz(t)), 60);
  if (!f || f[u.y * b.W + u.x] >= INF) return stepToward(b, u, t.x, t.y) || true;
  walk(b, u, f, u.def.range || 1, 0);
  return true;
}
function goHome(b, u, rec) {
  if (u.def.fly) { stepAir(b, u, { x: rec.home.x, y: rec.home.y, def: { size: 1 } }); return; }
  const f = field(b, `bH${rec.id}`, 9999, () => around(b, rec.home.x - 1, rec.home.y - 1, 3));
  if (f && f[u.y * b.W + u.x] < INF) walk(b, u, f, 1, 0);
  else stepToward(b, u, rec.home.x, rec.home.y);
}
function around(b, x, y, s) {
  const out = [];
  for (let yy = y - 1; yy <= y + s; yy++) for (let xx = x - 1; xx <= x + s; xx++) if (walkable(b, xx, yy)) out.push(yy * b.W + xx);
  return out;
}
function stepToward(b, u, tx, ty) {
  if (u.def.fly) { stepAir(b, u, { x: tx, y: ty, def: { size: 1 } }); return true; }
  let moved = false;
  for (let s = 0; s < (u.def.move || 1); s++) {
    let best = null, bd = Math.hypot(tx - u.x, ty - u.y);
    for (const [dx, dy] of DIRS) {
      const nx = u.x + dx, ny = u.y + dy, d = Math.hypot(tx - nx, ty - ny);
      if (d < bd - 0.01 && canStand(b, nx, ny, sz(u), u.id, u.side)) { bd = d; best = [nx, ny]; }
    }
    if (!best) break;
    place(b, u, best[0], best[1], false); moved = true;
  }
  return moved;
}
function stepAway(b, u, fx, fy, steps) {
  for (let s = 0; s < steps; s++) {
    let best = null, bd = Math.hypot(fx - u.x, fy - u.y);
    for (const [dx, dy] of DIRS) {
      const nx = u.x + dx, ny = u.y + dy, d = Math.hypot(fx - nx, fy - ny);
      if (d > bd + 0.01 && (u.def.fly ? canStandAir(b, nx, ny, sz(u), u.id) : canStand(b, nx, ny, sz(u), u.id, u.side))) { bd = d; best = [nx, ny]; }
    }
    if (!best) return s > 0;
    place(b, u, best[0], best[1], false);
  }
  return true;
}
/** move a unit to (x, y); jump: no slide in the view (a teleport) */
function place(b, u, x, y, jump) {
  occupy(b, u, 0);
  if (x !== u.x || y !== u.y) u.face = Math.atan2(y - u.y, x - u.x);
  u.x = x; u.y = y; u.under = false; u.moved = (u.moved || 0) + 1;
  if (jump) { u.px = x; u.py = y; }
  occupy(b, u, 1);
}
function flee(b, u) {
  const ne = nearestEnemyDist(b, u, 10);
  if (ne.t) stepAway(b, u, ne.t.x, ne.t.y, u.def.move || 1);
  return true;
}
/** the unit and its kind's foes near (x, y) within r: fn(v) */
function foesNear(b, u, x, y, r, fn) {
  near(b, Math.round(x), Math.round(y), r + 2, (v) => {
    if (!v.alive || v.aboard >= 0 || !hostile(u, v) || Math.hypot(cx(v) - x, cy(v) - y) > r) return;
    fn(v);
  });
}
function say(b, key, gap) { const S = state(b); if ((S.said[key] ?? -1e9) + gap > b.tick) return false; S.said[key] = b.tick; return true; }

// ---------- deaths (from battle.js damage) ----------
export function bossDeath(b, t, from) {
  if (t.def.burst) burst(b, t);
  const S = b.bosses;
  if (!S || t.bossOf === undefined || t.bossOf === null) return;
  const rec = S.list[t.bossOf];
  if (!rec) return;
  if (t.brole === 'puppet') { unpuppet(t); return; }
  const K = KINDS[rec.kind];
  if (t.id === rec.unit && rec.state === 'active') {
    let side = from && from.side < 2 ? from.side : -1;
    if (side < 0) {
      // poison, a burst, a fall: the credit goes to whichever army has the most men about him
      const n = [0, 0];
      near(b, t.x, t.y, 10, (v) => { if (v.alive && v.side < 2 && v.aboard < 0) n[v.side]++; });
      side = n[0] > n[1] ? 0 : n[1] > n[0] ? 1 : -1;
    }
    rec.t.killer = side;
    if (K.death && K.death(b, rec, t, from) === 'defer') return;
    finishBoss(b, rec, t, side);
  } else if (K.minionDeath) K.minionDeath(b, rec, t, from);
}
function finishBoss(b, rec, u, side) {
  const S = state(b), final = rec.kind === 'festerglut';
  rec.state = 'dead'; rec.item.dead = true; rec.diedAt = b.tick;
  if (side >= 0) S.kills[side]++;
  b.events.push({ type: 'bossDown', zone: rec.zone, kind: rec.kind, name: rec.name, by: side, x: u.x, y: u.y, final });
  tickets(b, side, final ? FINAL_TICKETS : BOSS_TICKETS, final ? 'the Leechlord slain' : `${rec.name} slain`);
}
function burst(b, t) {
  const B = t.def.burst, x = cx(t), y = cy(t);
  b.events.push({ type: 'explode', x: x + 0.5, y: y + 0.5, r: B.radius });
  near(b, t.x, t.y, Math.ceil(B.radius) + 2, (v) => {
    if (!v.alive || v === t || v.aboard >= 0 || !hostile(t, v) || Math.hypot(cx(v) - x, cy(v) - y) > B.radius + 0.5) return;
    queueHit(b, { id: -1 }, v, b.rng.int(2, B.maxHit), 1, 'ranged', true, { x, y, blast: true });
  });
}

// ---------- army units' boss errands (from battle.js unitTick): lured by Giggles, sent at a vat ----------
export function bossDuty(b, u) {
  const d = u.bossDuty;
  if (!d) return false;
  if (b.tick > d.until || u.aboard >= 0 || (u.def.fly && d.kind !== 'fight')) { u.bossDuty = null; return false; }
  if (d.kind === 'lure') {
    // the piping draws them on, out past their commander, until they reach the music or something bites
    if (nearestEnemyDist(b, u, 2).d <= 1) return false;
    if (Math.hypot(u.x - d.x, u.y - d.y) <= 2) { u.bossDuty = null; return false; }
    const f = field(b, `bL${d.x},${d.y}`, 9999, () => around(b, d.x, d.y, 1), 80);
    if (f && f[u.y * b.W + u.x] < INF) walk(b, u, f, 1, 0); else stepToward(b, u, d.x, d.y);
    return true;
  }
  if (d.kind === 'fight') {
    const rec = b.bosses && b.bosses.list[d.rec], t = rec && rec.state === 'active' && bossOf(b, rec);
    if (!t || armyFoeNear(b, u, 6)) { u.bossDuty = null; return false; }
    const reach = u.def.style === 'melee' ? 1 : u.def.range || 1;
    const pri = priority(b, rec, u);
    const goal = pri || t;
    const hit = pri && unitDist(u, pri) <= reach ? pri : unitDist(u, t) <= reach && canHit(b, u, t) ? t : closeFoe(b, u, reach); // his weak point, else the boss, else whatever of his is in reach
    if (hit) { if (u.cd <= 0) attack(b, u, hit); else u.face = Math.atan2(hit.y - u.y, hit.x - u.x); return true; }
    if (u.def.fly) { stepAir(b, u, goal); return true; }
    const f = field(b, `bU${goal.id}:${goal.x >> 2},${goal.y >> 2}`, 6, () => around(b, goal.x, goal.y, sz(goal)), 60);
    if (f && f[u.y * b.W + u.x] < INF) walk(b, u, f, reach, 0); else stepToward(b, u, goal.x, goal.y);
    return true;
  }
  if (d.kind === 'vat') {
    const s = b.structures[d.si];
    if (!s || s.destroyed) { u.bossDuty = null; return false; }
    if (nearestEnemyDist(b, u, 2).d <= 1) return false;
    const reach = u.def.style === 'melee' ? 1 : Math.min(u.def.range || 1, 8);
    if (rectGap(u, s) <= reach) { if (u.cd <= 0) hitStruct(b, u, d.si); return true; }
    const f = field(b, `bV${d.si}`, 9999, () => around(b, s.x, s.y, Math.max(s.w, s.h)));
    if (f && f[u.y * b.W + u.x] < INF) walk(b, u, f, reach, 0); else stepToward(b, u, s.x, s.y);
    return true;
  }
  u.bossDuty = null;
  return false;
}
function hitStruct(b, u, idx) {
  const s = b.structures[idx], siege = u.def.abilities.find((a) => a.type === 'siege');
  const mult = siege ? siege.mult : u.def.style === 'melee' ? 0.6 : 0.3;
  const dmg = Math.max(1, Math.round(b.rng.int(Math.ceil(u.def.max / 3), Math.max(1, u.def.max)) * mult));
  u.face = Math.atan2(s.y + s.h / 2 - u.y, s.x + s.w / 2 - u.x);
  u.cd = u.def.speed; u.lastAttack = b.tick;
  b.events.push({ type: 'attack', from: u.id, struct: idx, style: u.def.style, delay: 0, proj: u.def.projectile || u.def.style });
  damageStructure(b, idx, dmg, u);
}

// ---------- the Conjoined Choir's hex (from the heal code in battle.js and roles.js) ----------
/** true when the heal was turned to harm (the target is hexed): it then wounds by `amt` instead */
export function hexedHeal(b, healer, t, amt) {
  if (!(t.hexUntil > b.tick)) return false;
  damage(b, t, amt, null, 'magic');
  b.events.push({ type: 'hexHeal', from: healer.id, to: t.id, amount: amt, side: t.side });
  return true;
}

// =====================================================================================
//  the bosses
// =====================================================================================
// ---- 1. Barker-Brute Gutrot: a commander with a 20-tile aura (in his def); barks up mites; his fall routs them ----
const GUTROT_MITES = 20; // the most mites he barks up in all
function gutrotTick(b, rec, u) {
  if (b.tick % 30 !== rec.id % 30) return;
  const horde = minionsAlive(b, rec, 'horde').length;
  if (horde >= 8 || (rec.t.barked || 0) >= GUTROT_MITES || !nearestEnemyDist(b, u, 20).t) return;
  let n = 0;
  for (let k = 0; k < 2; k++) if (enlist(b, rec, 'carn_mite', u.x + b.rng.int(-3, 3), u.y + b.rng.int(-3, 3), 'horde')) n++;
  rec.t.barked = (rec.t.barked || 0) + n;
  if (n) b.events.push({ type: 'bossBark', zone: rec.zone, kind: rec.kind, id: u.id, n, name: rec.name });
}
function gutrotDeath(b, rec, u) {
  let n = 0;
  for (const r of state(b).list) for (const id of r.minions) {
    const v = b.units[id];
    if (!v.alive || !/mite/i.test(v.def.id) || Math.hypot(v.x - u.x, v.y - u.y) > 24) continue;
    v.routUntil = b.tick + 40; n++;
  }
  if (n) b.events.push({ type: 'miteRout', zone: rec.zone, n, x: u.x, y: u.y, by: rec.t.killer });
}

// ---- 2. Madame Mucus: slips past the line to murder medics and engineers ----
const isSupport = (v) => v.spec === 'medic' || v.spec === 'engineer' || v.def.role === 'support';
function mucusAct(b, u, rec) {
  const T = rec.t;
  if (u.hp < u.def.hp * 0.3) T.retreat = true;
  if (u.hp >= u.def.hp * 0.8) T.retreat = false;
  if (T.retreat) {
    const adj = closeFoe(b, u, 1);
    if (Math.hypot(u.x - rec.home.x, u.y - rec.home.y) > 3) { if (adj && adj.def.style === 'melee') stepAway(b, u, adj.x, adj.y, 1); goHome(b, u, rec); return true; }
    return false;
  }
  let t = T.prey >= 0 ? b.units[T.prey] : null;
  if (t && !t.alive && T.prey >= 0 && Math.hypot(t.x - u.x, t.y - u.y) <= 3 && !T.claimed) {
    T.claimed = true;
    b.events.push({ type: 'assassinate', zone: rec.zone, id: t.id, side: t.side, spec: t.spec || t.def.role, by: u.id, name: rec.name });
  }
  if (!t || !t.alive || t.aboard >= 0 || b.tick % 10 === 0) {
    t = null;
    let bd = Infinity;
    near(b, rec.home.x, rec.home.y, 30, (v) => {
      if (!v.alive || v.aboard >= 0 || !hostile(u, v) || !isSupport(v) || airborne(b, v) || Math.hypot(v.x - rec.home.x, v.y - rec.home.y) > 28) return;
      const d = Math.hypot(v.x - u.x, v.y - u.y);
      if (d < bd) { bd = d; t = v; }
    });
    if (!t || t.id !== T.prey) T.claimed = false;
    T.prey = t ? t.id : -1;
  }
  if (!t) return false;
  const d = unitDist(u, t);
  if (d <= 1) { if (u.cd <= 0) attack(b, u, t); return true; }
  // a slither through the press: she leaps the last few tiles over the line
  if (d <= 8 && d > 2 && (T.leapAt || 0) <= b.tick) {
    let best = null, bd = Infinity;
    for (const [dx, dy] of DIRS) { const x = t.x + dx, y = t.y + dy; if (canStand(b, x, y, 1, u.id, 2)) { const dd = Math.hypot(x - u.x, y - u.y); if (dd < bd) { bd = dd; best = [x, y]; } } }
    if (best) { place(b, u, best[0], best[1], false); T.leapAt = b.tick + 15; b.events.push({ type: 'mucusLeap', zone: rec.zone, id: u.id, to: t.id, x: best[0], y: best[1] }); return true; }
  }
  // anyone in her way gets cut on the way past
  const adj = closeFoe(b, u, 1);
  if (adj && u.cd <= 0 && b.rng.chance(0.5)) { attack(b, u, adj); return true; }
  return chase(b, u, t);
}

// ---- 3. Chef Boils-in-the-Bag: his cauldron-bearers stand behind him and ladle him whole ----
const BEARER_HEAL = 6;
function bearerAct(b, u, rec) {
  const chef = bossOf(b, rec);
  if (!chef) return false;
  const adj = closeFoe(b, u, 1);
  if (adj) return strike(b, u, adj);
  const ne = nearestEnemyDist(b, chef, 14), ccx = cx(chef), ccy = cy(chef);
  let tx = ccx, ty = ccy;
  const k = rec.minions.indexOf(u.id) % 4;
  if (ne.t) {
    let dx = ccx - ne.t.x, dy = ccy - ne.t.y; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
    const spread = (k - 1.5) * 1.6;
    tx = ccx + dx * 3.5 - dy * spread; ty = ccy + dy * 3.5 + dx * spread;
  } else { tx = ccx + [-3, 3, 0, 0][k]; ty = ccy + [0, 0, -3, 3][k]; }
  if (Math.hypot(u.x - tx, u.y - ty) > 1.5) stepToward(b, u, Math.round(tx), Math.round(ty));
  if (b.tick % 5 === u.id % 5 && chef.hp < chef.def.hp && unitDist(u, chef) <= 5) {
    chef.hp = Math.min(chef.def.hp, chef.hp + BEARER_HEAL);
    b.events.push({ type: 'heal', from: u.id, to: chef.id, amount: BEARER_HEAL });
    if (say(b, `chefHeal${rec.id}`, 80)) b.events.push({ type: 'bossHeal', zone: rec.zone, kind: rec.kind, name: rec.name, n: minionsAlive(b, rec, 'bearer').length });
  }
  return true;
}
function chefMinionDeath(b, rec, t) {
  if (t.brole !== 'bearer') return;
  b.events.push({ type: 'bearerDown', zone: rec.zone, kind: rec.kind, left: minionsAlive(b, rec, 'bearer').length, x: t.x, y: t.y });
}

// ---- 4. The Conjoined Choir: its song hexes the foe (their heals wound) until someone is at its throat ----
function choirAct(b, u, rec) {
  const T = rec.t;
  const silenced = !!closeFoe(b, u, 1);
  if (silenced !== !!T.silenced) { T.silenced = silenced; if (silenced && say(b, `silence${rec.id}`, 60)) b.events.push({ type: 'silenced', zone: rec.zone, kind: rec.kind, name: rec.name }); }
  if (!silenced && b.tick >= (T.hexAt || 0)) {
    T.hexAt = b.tick + 10;
    let n = 0;
    foesNear(b, u, cx(u), cy(u), 12, (v) => { v.hexUntil = b.tick + 12; n++; });
    if (n) b.events.push({ type: 'hex', zone: rec.zone, kind: rec.kind, n, id: u.id, radius: 12 });
  }
  return false;
}
function wardenAct(b, u, rec) {
  const c = bossOf(b, rec);
  if (!c) return false;
  const adj = closeFoe(b, u, 1);
  if (adj) return strike(b, u, adj);
  const threat = closeFoe(b, c, 3);
  if (threat) return chase(b, u, threat);
  if (unitDist(u, c) > 2) stepToward(b, u, c.x, c.y);
  return true;
}

// ---- 5. Brewmaster Slosh-Belly: sprays burning warp-ale over barricades and the men behind them ----
function sloshTick(b, rec, u) {
  if (b.tick < (rec.t.sprayAt || 0)) return;
  let best = -1, bd = 10;
  b.structures.forEach((s, i) => {
    if (s.destroyed || !s.hp || s.side === undefined || s.side === null || s.side > 1) return;
    const d = rectGap(u, s);
    if (d < bd) { bd = d; best = i; }
  });
  let x, y, to;
  if (best >= 0) { const s = b.structures[best]; x = s.x + s.w / 2 - 0.5; y = s.y + s.h / 2 - 0.5; }
  else { const ne = nearestEnemyDist(b, u, 9); if (!ne.t) return; x = ne.t.x; y = ne.t.y; to = ne.t.id; }
  rec.t.sprayAt = b.tick + 15;
  b.events.push(to !== undefined ? { type: 'attack', from: u.id, to, style: 'magic', delay: 1, proj: 'fire' } : { type: 'attack', from: u.id, struct: best, style: 'magic', delay: 1, proj: 'fire' });
  let ns = 0, nu = 0;
  b.structures.forEach((s, i) => {
    if (s.destroyed || !s.hp || s.side === undefined || s.side === null || s.side > 1) return;
    if (Math.max(s.x - x, x - (s.x + s.w - 1), s.y - y, y - (s.y + s.h - 1), 0) > 2) return;
    damageStructure(b, i, 140, u); ns++;
  });
  foesNear(b, u, x, y, 2, (v) => { queueHit(b, u, v, b.rng.int(3, 10), 1, 'magic', true); nu++; });
  burnSupply(b, x, y, 2, 20);
  state(b).patches.push({ x: Math.round(x), y: Math.round(y), r: 2, until: b.tick + 12, by: u.id });
  b.events.push({ type: 'aleSpray', zone: rec.zone, kind: rec.kind, id: u.id, x, y, works: ns, n: nu, name: rec.name });
}

// ---- 6. Champ Puss-Knuckle: throws the front rank back into its own lines ----
function pussAct(b, u, rec) {
  if (u.cd > 0 || b.tick < (rec.t.throwAt || 0)) return false;
  let v = null, bv = -Infinity;
  near(b, u.x, u.y, 4, (t) => {
    if (!t.alive || t.aboard >= 0 || !hostile(u, t) || t.def.fly || sz(t) > 1 || unitDist(u, t) > 1) return;
    const s = (t.def.role === 'frontline' ? 2 : 0) + (t.spec === 'line' ? 1 : 0) + b.rng.next();
    if (s > bv) { bv = s; v = t; }
  });
  if (!v) return false;
  rec.t.throwAt = b.tick + 6; u.cd = u.def.speed; u.lastAttack = b.tick;
  throwUnit(b, u, v, 6, rec);
  return true;
}
function throwUnit(b, u, v, dist, rec) {
  let dx = v.x - cx(u), dy = v.y - cy(u);
  const d = Math.hypot(dx, dy);
  if (d < 0.1) { const a = b.rng.next() * Math.PI * 2; dx = Math.cos(a); dy = Math.sin(a); } else { dx /= d; dy /= d; }
  const spot = freeTileNear(b, clampX(b, v.x + dx * dist), clampY(b, v.y + dy * dist), 1, v.side);
  if (!spot || Math.hypot(spot[0] - v.x, spot[1] - v.y) > dist + 4) return;
  place(b, v, spot[0], spot[1], false);
  v.cd = Math.max(v.cd, 3); // winded
  damage(b, v, b.rng.int(6, 14), u, 'melee');
  let n = 0; // he lands among his own: they are bowled over
  near(b, spot[0], spot[1], 2, (w) => { if (w !== v && w.alive && w.aboard < 0 && w.side === v.side && !w.def.fly && unitDist(v, w) <= 1) { damage(b, w, b.rng.int(2, 8), null, 'melee'); w.cd = Math.max(w.cd, 2); n++; } });
  b.events.push({ type: 'thrown', zone: rec.zone, kind: rec.kind, id: v.id, by: u.id, side: v.side, x: spot[0], y: spot[1], n });
}

// ---- 7. Master Stitchwright: in the rafters (a flier: only air and shot reach him); his strings turn a squad on its friends ----
const STRING_HP = 60, STRING_TICKS = 50;
function stitchAct(b, u, rec) {
  // keeps to the rafters over his stage
  if (Math.hypot(u.x - rec.home.x, u.y - rec.home.y) > 7) { stepAir(b, u, { x: rec.home.x, y: rec.home.y, def: { size: 1 } }); return true; }
  return false;
}
function stitchTick(b, rec, u) {
  const T = rec.t;
  const took = Math.max(0, (T.lastHp ?? u.hp) - u.hp); T.lastHp = u.hp;
  if (T.str) {
    T.str.hp -= took; // every blow that reaches him in the rafters (air or shot) frays the strings
    const live = T.str.ids.filter((id) => b.units[id].alive && b.units[id].puppet);
    if (T.str.hp <= 0) release(b, rec, 'cut');
    else if (b.tick >= T.str.until) release(b, rec, 'snapped');
    else if (!live.length) release(b, rec, 'dead');
    return;
  }
  if (b.tick < (T.nextAt ?? rec.since + 30)) return;
  T.nextAt = b.tick + 10;
  // the highest-ranked captain or sergeant within reach (never a commander or the general)
  let pick = null, ps = -Infinity;
  near(b, u.x, u.y, 15, (v) => {
    if (!v.alive || v.side > 1 || v.aboard >= 0 || v.def.fly || !(v.rank >= 2) || v.spec === 'commander' || v.def.leader || v.flag || Math.hypot(v.x - u.x, v.y - u.y) > 14) return;
    const sq = b.squads[v.squad];
    if (!sq || sq.alive < 3) return;
    const s = v.rank * 100 - Math.hypot(v.x - u.x, v.y - u.y);
    if (s > ps) { ps = s; pick = v; }
  });
  if (!pick) return;
  const sq = b.squads[pick.squad], side = pick.side;
  const ids = [];
  for (const v of squadUnits(b, sq)) {
    if (ids.length >= 12 || v.aboard >= 0 || v.def.fly || v.spec === 'commander' || v.def.leader || v.flag || v.puppet || v.x < 0) continue;
    v.puppet = { side, rec: rec.id }; v.side = 2; v.foes = [side === 0, side === 1]; v.bossOf = rec.id; v.brole = 'puppet'; v.bossDuty = null;
    ids.push(v.id);
  }
  if (!ids.length) return;
  T.str = { ids, hp: STRING_HP, until: b.tick + STRING_TICKS, side, squad: sq.id };
  b.events.push({ type: 'strings', zone: rec.zone, kind: rec.kind, side, n: ids.length, squad: sq.id, name: (pick.baseDef || pick.def).name, by: u.id });
}
function unpuppet(v) {
  if (!v.puppet) return;
  v.side = v.puppet.side; v.foes = undefined; v.bossOf = undefined; v.brole = undefined; v.puppet = null;
}
function release(b, rec, why) {
  const T = rec.t;
  if (!T.str) return;
  for (const id of T.str.ids) unpuppet(b.units[id]);
  b.events.push({ type: 'stringsCut', zone: rec.zone, kind: rec.kind, side: T.str.side, n: T.str.ids.length, squad: T.str.squad, why });
  T.str = null; T.nextAt = b.tick + 50;
}
function stitchDeath(b, rec) { release(b, rec, 'master'); }
function puppetAI(b, u) {
  const foe = closeFoe(b, u, u.def.range || 1);
  if (foe) return strike(b, u, foe);
  let best = null, bd = 10;
  near(b, u.x, u.y, 11, (v) => { if (v.alive && v.aboard < 0 && hostile(u, v) && canHit(b, u, v)) { const d = unitDist(u, v); if (d < bd) { bd = d; best = v; } } });
  if (best) return chase(b, u, best);
  return true;
}

// ---- 8. Matriarch Mama-Mange: makes for the armies' walls and barricades and smashes them ----
function mangeAct(b, u, rec) {
  const T = rec.t;
  if (T.wall === undefined || T.wall === null || b.tick % 5 === 0) {
    let best = null, bd = 14;
    b.structures.forEach((s, i) => {
      if (s.destroyed || !s.hp || s.side === undefined || s.side === null || s.side > 1) return;
      if (Math.hypot(s.x - rec.home.x, s.y - rec.home.y) > 20) return;
      const d = rectGap(u, s);
      if (d < bd) { bd = d; best = i; }
    });
    T.wall = best;
  }
  if (T.wall === null) return false;
  const s = b.structures[T.wall];
  if (!s || s.destroyed) { T.wall = null; return false; }
  if (rectGap(u, s) <= 1) {
    if (u.cd > 0) return true;
    u.cd = u.def.speed; u.lastAttack = b.tick;
    u.face = Math.atan2(s.y + s.h / 2 - u.y, s.x + s.w / 2 - u.x);
    b.events.push({ type: 'attack', from: u.id, struct: T.wall, style: 'melee', delay: 0, proj: 'melee' });
    damageStructure(b, T.wall, b.rng.int(120, 220), u);
    if (s.destroyed || say(b, `mange${rec.id}`, 40)) b.events.push({ type: 'wallSmash', zone: rec.zone, kind: rec.kind, s: T.wall, side: s.side, destroyed: s.destroyed, name: rec.name });
    return true;
  }
  const adj = closeFoe(b, u, 1);
  if (adj && u.cd <= 0) { attack(b, u, adj); return true; }
  const f = field(b, `bW${T.wall}`, 9999, () => around(b, s.x - sz(u) + 1, s.y - sz(u) + 1, Math.max(s.w, s.h) + sz(u) - 1), 60);
  if (f && f[u.y * b.W + u.x] < INF) walk(b, u, f, 1, 0); else stepToward(b, u, s.x, s.y);
  return true;
}

// ---- 9. Doctor Sawbones and Nurse Gangrene ----
function sawAct(b, u, rec) {
  const foe = closeFoe(b, u, 1);
  if (!foe || u.cd > 0) return false;
  attack(b, u, foe);
  shred(b, foe, rec);
  return true;
}
function shred(b, v, rec) {
  const S = state(b);
  if (v.shredUntil > b.tick && v.def === v.shredDef) { v.shredUntil = b.tick + 30; return; }
  let d = S.shredDefs.get(v.def);
  if (!d) {
    const o = v.def;
    d = { ...o, def: Math.max(1, Math.round(o.def * 0.6)), bonus: { ...o.bonus, defMelee: Math.round((o.bonus.defMelee || 0) * 0.5), defRanged: Math.round((o.bonus.defRanged || 0) * 0.5) }, shredded: true };
    S.shredDefs.set(o, d);
  }
  if (!v.baseDef) v.baseDef = v.def; // a promotion while shredded starts from the whole armour
  v.shredOrig = v.def; v.shredDef = d; v.def = d; v.shredUntil = b.tick + 30; S.shred.add(v.id);
  if (say(b, `shred${rec.id}`, 60)) b.events.push({ type: 'shred', zone: rec.zone, kind: rec.kind, id: v.id, side: v.side, name: rec.name });
}
const nurseFor = (b, rec) => recsOf(b, 'gangrene').find((r) => r.state === 'active' && bossOf(b, r) && sameZone(r, rec));
function sawDeath(b, rec, u) {
  const nurse = nurseFor(b, rec);
  if (!nurse || rec.t.revived) return;
  // she stitches him back together, if she lives ten ticks more
  rec.state = 'reviving'; rec.t.reviveAt = b.tick + 10; rec.t.nurse = nurse.id; rec.t.at = [u.x, u.y];
  b.events.push({ type: 'raised', zone: rec.zone, kind: 'sawbones', by: nurse.unit, x: u.x, y: u.y, pending: true });
  return 'defer';
}
function reviveTick(b, rec) {
  if (b.tick < rec.t.reviveAt) return;
  const u = b.units[rec.unit], nurse = state(b).list[rec.t.nurse], n = nurse && bossOf(b, nurse);
  if (!n) { rec.state = 'active'; finishBoss(b, rec, u, rec.t.killer); return; }
  const spot = freeTileNear(b, rec.t.at[0], rec.t.at[1], sz(u), 2);
  if (!spot) { rec.state = 'active'; finishBoss(b, rec, u, rec.t.killer); return; }
  reviveUnit(b, u, spot[0], spot[1], 0.5);
  u.squad = -1;
  rec.state = 'active'; rec.t.revived = true;
  b.events.push({ type: 'reinforce', side: 2, ids: [u.id], merc: -1 });
  b.events.push({ type: 'raised', zone: rec.zone, kind: 'sawbones', by: n.id, id: u.id, x: u.x, y: u.y });
}
function gangreneAct(b, u, rec) {
  // she keeps behind the doctor and away from the blades
  const saw = recsOf(b, 'sawbones').map((r) => bossOf(b, r)).find((s) => s && Math.hypot(s.x - u.x, s.y - u.y) < 16);
  const adj = closeFoe(b, u, 1);
  if (adj && adj.def.style === 'melee' && b.rng.chance(0.5) && stepAway(b, u, adj.x, adj.y, 1)) return true;
  if (saw && unitDist(u, saw) > 4 && !closeFoe(b, u, u.def.range || 1)) { stepToward(b, u, saw.x, saw.y); return true; }
  return false;
}
function gangreneTick(b, rec, u) {
  if (b.tick % 15 !== rec.id % 15) return;
  if (minionsAlive(b, rec, 'patient').length >= 6) return;
  // a fallen soldier of either army, near her, is stitched up as one of hers
  let body = null, bd = 9;
  for (const v of b.units) {
    if (v.alive || v.side > 1 || v.x < 0 || v.raised || v.down !== undefined && v.down !== null || v.def.leader || (v.def.size || 1) > 1 || v.def.fly) continue;
    const d = Math.hypot(v.x - u.x, v.y - u.y);
    if (d < bd) { bd = d; body = v; }
  }
  if (!body) return;
  body.raised = true;
  const p = enlist(b, rec, 'carn_rotPatient', body.x, body.y, 'patient');
  if (p) b.events.push({ type: 'raised', zone: rec.zone, kind: 'patient', by: u.id, id: p.id, from: body.id, side: body.side, x: p.x, y: p.y });
}

// ---- 10. Captain Barnacle-Bile: fused to his wreck's cannon; blasts the walkways out from under squads ----
const SPANS = /pier|dock|walkway|bridge|boardwalk|deck|viaduct/i;
function barnacleAct(b, u) {
  const foe = closeFoe(b, u, u.def.range || 1);
  if (foe) return strike(b, u, foe);
  return true; // he cannot leave his wreck
}
function barnacleTick(b, rec, u) {
  if (b.tick < (rec.t.blastAt || 0)) return;
  rec.t.blastAt = b.tick + 5;
  let best = -1, bn = 0;
  b.structures.forEach((s, i) => {
    if (s.destroyed || !s.hp) return;
    const def = STRUCTURES[s.type];
    if (!(def.span || def.overWater || SPANS.test(s.type) || (def.level && !def.blocksMove && !def.ladder))) return;
    if (rectGap(u, s) > 16) return;
    let n = 0;
    near(b, s.x + (s.w >> 1), s.y + (s.h >> 1), Math.max(s.w, s.h) + 1, (v) => { if (v.alive && v.aboard < 0 && hostile(u, v) && !v.def.fly && v.x >= s.x && v.y >= s.y && v.x < s.x + s.w && v.y < s.y + s.h) n++; });
    if (n > bn) { bn = n; best = i; }
  });
  if (best < 0) return;
  rec.t.blastAt = b.tick + 15;
  const s = b.structures[best];
  b.events.push({ type: 'attack', from: u.id, struct: best, style: 'ranged', delay: 1, proj: 'cannon' });
  near(b, s.x + (s.w >> 1), s.y + (s.h >> 1), Math.max(s.w, s.h) + 1, (v) => { if (v.alive && v.aboard < 0 && hostile(u, v) && !v.def.fly && v.x >= s.x && v.y >= s.y && v.x < s.x + s.w && v.y < s.y + s.h) queueHit(b, u, v, b.rng.int(3, 10), 1, 'ranged', true); });
  damageStructure(b, best, 260, u);
  b.events.push({ type: 'walkwayBlast', zone: rec.zone, kind: rec.kind, s: best, n: bn, destroyed: s.destroyed, x: s.x, y: s.y, name: rec.name });
}

// ---- 11. The Campanologist of Decay: the clapper knocks squads down the tiers, unless they are braced ----
function braced(b, v) {
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const x = v.x + dx, y = v.y + dy;
    if (x < 0 || y < 0 || x >= b.W || y >= b.H) continue;
    const id = b.sid[y * b.W + x] - 1;
    if (id < 0) continue;
    const s = b.structures[id], def = STRUCTURES[s.type];
    if (!s.destroyed && s.side === v.side && (def.cover || def.door || def.blocksMove)) return true;
  }
  return false;
}
function bellTick(b, rec, u) {
  if (b.tick < (rec.t.tollAt || 0)) return;
  if (!closeFoe(b, u, 3)) return;
  rec.t.tollAt = b.tick + 10;
  let n = 0, nb = 0, down = 0;
  const hit = [];
  near(b, u.x, u.y, 3 + sz(u) + 1, (v) => { if (v.alive && v.aboard < 0 && hostile(u, v) && !airborne(b, v) && sz(v) <= 2 && unitDist(u, v) <= 3) hit.push(v); });
  for (const v of hit) {
    if (braced(b, v)) { nb++; damage(b, v, b.rng.int(2, 6), u, 'melee'); continue; }
    const lv = b.level[v.y * b.W + v.x];
    let spot = null;
    if (lv > 0) {
      // down a tier: the nearest ground below
      let bd = Infinity;
      for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
        const x = v.x + dx, y = v.y + dy;
        if (x < 1 || y < 1 || x >= b.W - 1 || y >= b.H - 1 || b.level[y * b.W + x] >= lv || !canStand(b, x, y, sz(v), v.id, v.side)) continue;
        const d = Math.hypot(dx, dy) + b.level[y * b.W + x] * 3;
        if (d < bd) { bd = d; spot = [x, y]; }
      }
    }
    if (spot) down++;
    else {
      let dx = v.x - cx(u), dy = v.y - cy(u); const d = Math.hypot(dx, dy) || 1;
      spot = freeTileNear(b, clampX(b, v.x + dx / d * 3), clampY(b, v.y + dy / d * 3), sz(v), v.side);
    }
    if (spot) place(b, v, spot[0], spot[1], false);
    v.cd = Math.max(v.cd, 4);
    damage(b, v, (lv > 0 && spot ? 4 * lv : 0) + b.rng.int(3, 8), u, 'melee');
    n++;
  }
  b.events.push({ type: 'bellToll', zone: rec.zone, kind: rec.kind, id: u.id, n, braced: nb, down, x: u.x, y: u.y, radius: 3 });
}

// ---- 12. the Grand Moldering Big Top ----
// Giggles the Bile-Piper: pipes squads out of their commander's reach, dancing back as they follow
function gigglesAct(b, u, rec) {
  const adj = closeFoe(b, u, 2);
  if (adj && adj.def.style === 'melee' && b.tick >= (rec.t.danceAt || 0) && Math.hypot(u.x - rec.home.x, u.y - rec.home.y) < 14) {
    rec.t.danceAt = b.tick + 4;
    if (stepAway(b, u, adj.x, adj.y, 2)) return true;
  }
  return false;
}
function gigglesTick(b, rec, u) {
  if (b.tick < (rec.t.lureAt || rec.since + 10)) return;
  rec.t.lureAt = b.tick + 20;
  let pick = null, bd = 12;
  for (const sq of b.squads) {
    if (sq.side > 1 || sq.alive < 3 || sq.luredUntil > b.tick) continue;
    const d = Math.hypot(sq.cx - u.x, sq.cy - u.y);
    if (d < bd) { bd = d; pick = sq; }
  }
  if (!pick) return;
  // out the far side of Giggles, away from the squad's commander (or the way it came)
  let ox = pick.cx, oy = pick.cy, cd = Infinity;
  for (const id of b.cmd ? b.cmd.commanders[pick.side] : []) { const c = b.units[id]; if (c && c.alive && c.aboard < 0) { const d = Math.hypot(c.x - u.x, c.y - u.y); if (d < cd) { cd = d; ox = c.x; oy = c.y; } } }
  let dx = u.x - ox, dy = u.y - oy; const d = Math.hypot(dx, dy) || 1;
  const spot = freeTileNear(b, clampX(b, u.x + dx / d * 7), clampY(b, u.y + dy / d * 7), 1, pick.side);
  if (!spot) return;
  let n = 0;
  for (const v of squadUnits(b, pick)) { if (v.aboard >= 0 || v.def.fly || v.spec === 'commander' || v.def.leader || v.side > 1) continue; v.bossDuty = { kind: 'lure', x: spot[0], y: spot[1], until: b.tick + 30 }; n++; }
  if (!n) return;
  pick.luredUntil = b.tick + 60; pick.leaderless = true;
  b.events.push({ type: 'lured', zone: rec.zone, kind: rec.kind, side: pick.side, squad: pick.id, n, name: (squadUnits(b, pick)[0].baseDef || squadUnits(b, pick)[0].def).name, x: spot[0], y: spot[1] });
}
// Bobo the Bloat-Clown: swells when wounded, and bursts when he dies
function boboTick(b, rec, u) {
  if (!rec.t.swell && u.hp < u.def.hp * 0.3) { rec.t.swell = true; b.events.push({ type: 'bloatSwell', zone: rec.zone, kind: rec.kind, id: u.id, x: u.x, y: u.y }); }
}
function boboDeath(b, rec, u) {
  const x = cx(u), y = cy(u), R = 4;
  let n = 0;
  b.events.push({ type: 'explode', x: x + 0.5, y: y + 0.5, r: R });
  near(b, u.x, u.y, R + 3, (v) => {
    if (!v.alive || v.aboard >= 0 || !hostile(u, v) || Math.hypot(cx(v) - x, cy(v) - y) > R + 0.5) return;
    queueHit(b, { id: -1 }, v, b.rng.int(15, 45), 1, 'ranged', true, { x, y, blast: true }); n++;
  });
  b.structures.forEach((s, i) => { if (!s.destroyed && s.hp && s.side !== undefined && s.side !== null && s.side < 2 && Math.hypot(s.x + s.w / 2 - x, s.y + s.h / 2 - y) <= R + 1) damageStructure(b, i, 150, null); });
  burnSupply(b, x, y, R, 40);
  let m = 0;
  for (let k = 0; k < 6; k++) if (enlist(b, rec, 'carn_mite', u.x + b.rng.int(-2, 3), u.y + b.rng.int(-2, 3), 'guard')) m++;
  b.events.push({ type: 'bloatBurst', zone: rec.zone, kind: rec.kind, n, mites: m, x: u.x, y: u.y });
}
// Ringmaster Morbidus (phase 1): enters once the opening act is down; swaps squads between the rings, spins the Wheel
function morbidusReady(b, rec) {
  return !state(b).list.some((r) => (r.kind === 'giggles' || r.kind === 'bobo') && sameZone(r, rec) && r.state !== 'dead');
}
function morbidusEnters(b, rec, u) {
  b.events.push({ type: 'bossPhase', zone: rec.zone, kind: 'morbidus', phase: 1, id: u.id, x: u.x, y: u.y, name: rec.name });
}
const RING = (d) => (d < 8 ? 0 : d < 16 ? 1 : 2);
function morbidusTick(b, rec, u) {
  const T = rec.t;
  if (b.tick >= (T.swapAt ?? rec.since + 20)) { T.swapAt = b.tick + 30; ringSwap(b, rec, u); }
  if (b.tick >= (T.wheelAt ?? rec.since + 35)) { T.wheelAt = b.tick + 50; wheelSpin(b, rec, u); }
}
function ringSwap(b, rec, u) {
  const c = rec.home;
  const sqs = b.squads.filter((s) => s.side < 2 && s.alive >= 2 && Math.hypot(s.cx - c.x, s.cy - c.y) < 24 && squadUnits(b, s).some((v) => v.aboard < 0 && !v.def.fly));
  if (sqs.length < 2) return;
  let A = null, Bq = null, bs = -1;
  for (let i = 0; i < sqs.length; i++) for (let j = i + 1; j < sqs.length; j++) {
    const a = sqs[i], q = sqs[j], ra = RING(Math.hypot(a.cx - c.x, a.cy - c.y)), rq = RING(Math.hypot(q.cx - c.x, q.cy - c.y));
    if (ra === rq || Math.hypot(a.cx - q.cx, a.cy - q.cy) < 6) continue;
    const s = (a.side !== q.side ? 10 : 0) + Math.abs(ra - rq) + b.rng.next();
    if (s > bs) { bs = s; A = a; Bq = q; }
  }
  if (!A) return;
  const ua = squadUnits(b, A).filter((v) => v.aboard < 0 && !v.def.fly && v.side < 2), ub = squadUnits(b, Bq).filter((v) => v.aboard < 0 && !v.def.fly && v.side < 2);
  const ax = A.cx, ay = A.cy, bx = Bq.cx, by = Bq.cy;
  for (const v of [...ua, ...ub]) occupy(b, v, 0);
  const put = (v, ox, oy) => {
    const spot = freeTileNear(b, clampX(b, v.x + ox), clampY(b, v.y + oy), sz(v), v.side) || [v.x, v.y];
    v.x = spot[0]; v.y = spot[1]; v.px = v.x; v.py = v.y; v.under = false;
    occupy(b, v, 1);
  };
  for (const v of ua) put(v, bx - ax, by - ay);
  for (const v of ub) put(v, ax - bx, ay - by);
  b.events.push({ type: 'ringSwap', zone: rec.zone, kind: rec.kind, a: A.id, b: Bq.id, sides: [A.side, Bq.side], n: ua.length + ub.length, x: c.x, y: c.y });
}
function wheelSpin(b, rec, u) {
  const roll = b.rng.int(0, 99);
  let outcome, n = 0;
  if (roll < 30) {
    outcome = 'mites';
    for (let k = 0; k < 4; k++) if (enlist(b, rec, 'carn_mite', rec.home.x + b.rng.int(-5, 5), rec.home.y + b.rng.int(-5, 5), 'guard')) n++;
  } else if (roll < 55) {
    outcome = 'frenzy';
    near(b, u.x, u.y, 25, (v) => { if (v.alive && v.side === 2 && v.bossOf !== undefined && v.bossOf !== null) { v.frenzyUntil = b.tick + 40; v.inspiredUntil = b.tick + 40; n++; } });
  } else if (roll < 85) {
    outcome = 'maggotBrain'; // their aim and their orders go to worms for 24 s
    foesNear(b, u, cx(u), cy(u), 25, (v) => { v.blindUntil = Math.max(v.blindUntil || 0, b.tick + 40); n++; });
    for (const sq of b.squads) if (sq.side < 2 && Math.hypot(sq.cx - u.x, sq.cy - u.y) < 25) sq.focus = -1;
  } else {
    outcome = 'backfire'; // the wheel flies off its spindle into the ringmaster
    damage(b, u, 200, null, 'magic'); n = 200;
  }
  b.events.push({ type: 'wheelSpin', zone: rec.zone, kind: rec.kind, outcome, n, x: u.x, y: u.y });
}
function morbidusDeath(b, rec, u) {
  // phase 2: Festerglut rises from the central cauldron
  if (!recsOf(b, 'festerglut').some((r) => r.state === 'pending' && sameZone(r, rec))) {
    const zone = { n: rec.zone, rect: rec.rect };
    addBoss(b, 'festerglut', { kind: 'festerglut', x: rec.item.cauldronX ?? rec.home.x, y: rec.item.cauldronY ?? rec.home.y, zone: rec.zone }, rec.zone >= 0 ? zone : null);
  }
}
// Festerglut the Leechlord (phase 2): rises after Morbidus; brews plague while his vats stand; spawns waves
function festerReady(b, rec) {
  const T = rec.t;
  if (state(b).list.some((r) => r.kind === 'morbidus' && sameZone(r, rec) && r.state !== 'dead')) return false;
  if (T.riseAt === undefined) T.riseAt = b.tick + 5;
  return b.tick >= T.riseAt;
}
function festerRises(b, rec, u) {
  const T = rec.t, home = rec.home;
  // the perimeter vats: those the map laid down, or four raised round the cauldron
  T.vats = [];
  const tag = rec.item && rec.item.id;
  b.structures.forEach((s, i) => { if (!s.destroyed && s.hp && (s.type === 'festerVat' || s.vat) && ((tag && s.item === tag) || Math.hypot(s.x - home.x, s.y - home.y) < 30)) T.vats.push(i); });
  let made = 0;
  if (!T.vats.length) {
    for (const [ox, oy] of [[9, 0], [-9, 0], [0, 8], [0, -8]]) {
      const spot = vatSpot(b, home.x + ox, home.y + oy);
      if (!spot) continue;
      const def = STRUCTURES.festerVat;
      T.vats.push(b.structures.length);
      b.structures.push({ type: 'festerVat', x: spot[0], y: spot[1], rot: 0, w: def.w, h: def.h, hp: def.hp, maxHp: def.hp, destroyed: false, built: true, side: 2, vat: true, zone: rec.zone });
      made++;
    }
    if (made) { rebuildGrid(b); b.gridStale = b.tick; }
  }
  T.vatsLeft = T.vats.length;
  b.events.push({ type: 'bossPhase', zone: rec.zone, kind: 'festerglut', phase: 2, id: u.id, x: u.x, y: u.y, vats: T.vats.length, made, name: rec.name });
}
function vatSpot(b, x0, y0) {
  for (let r = 0; r <= 5; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const x = Math.round(x0 + dx), y = Math.round(y0 + dy);
    let ok = x > 1 && y > 1 && x < b.W - 3 && y < b.H - 3;
    for (let yy = y; ok && yy < y + 2; yy++) for (let xx = x; ok && xx < x + 2; xx++) { const i = yy * b.W + xx; if (!walkable(b, xx, yy) || b.sid[i] || b.occ[i] || b.level[i]) ok = false; }
    if (ok) return [x, y];
  }
  return null;
}
const WAVE_CAP = 16; // living spawn at most
function festerTick(b, rec, u) {
  const T = rec.t;
  const standing = T.vats.filter((i) => !b.structures[i].destroyed);
  if (standing.length < T.vatsLeft) {
    T.vatsLeft = standing.length;
    b.events.push({ type: 'vatDown', zone: rec.zone, kind: rec.kind, left: standing.length });
    if (!standing.length) b.events.push({ type: 'brewSpoiled', zone: rec.zone, kind: rec.kind, name: rec.name });
  }
  // the vats feed him while they stand
  if (standing.length && b.tick % 5 === 0 && u.hp < u.def.hp) u.hp = Math.min(u.def.hp, u.hp + 10 * standing.length);
  // brewing: a map-wide plague boon for the carnival, a sickness on the armies near him
  if (standing.length && b.tick >= (T.brewAt ?? rec.since + 25)) {
    T.brewAt = b.tick + 50;
    let n = 0, sick = 0;
    for (const v of b.units) {
      if (!v.alive || v.aboard >= 0) continue;
      if (v.side === 2 && v.bossOf !== undefined && v.bossOf !== null && !v.puppet) { v.frenzyUntil = b.tick + 40; v.hp = Math.min(v.def.hp, v.hp + Math.ceil(v.def.hp * 0.1)); n++; }
      else if (v.side < 2 && Math.hypot(v.x - u.x, v.y - u.y) < 30 && !v.poison && b.rng.chance(0.3)) { v.poison = { dmg: 3, left: 5, next: b.tick + 5 }; sick++; }
    }
    b.events.push({ type: 'brew', zone: rec.zone, kind: rec.kind, vats: standing.length, n, sick, name: rec.name });
  }
  // waves of mites and bog-beasts from the cauldron and the vats; slower once the vats are broken
  const spawns = minionsAlive(b, rec, 'spawn').length;
  const slow = standing.length ? 1 : 2.5;
  if (spawns < WAVE_CAP && b.tick >= (T.waveAt ?? rec.since + 40)) {
    T.waveAt = b.tick + Math.round(50 * slow);
    let m = 0, bb = 0;
    const from = () => { if (standing.length) { const s = b.structures[standing[b.rng.int(0, standing.length - 1)]]; return [s.x + 1, s.y + 1]; } return [u.x, u.y]; };
    for (let k = 0; k < 4; k++) { const [x, y] = from(); if (enlist(b, rec, 'carn_mite', x + b.rng.int(-2, 2), y + b.rng.int(-2, 2), 'spawn')) m++; }
    if (b.tick >= (T.beastAt ?? rec.since + 120)) { T.beastAt = b.tick + Math.round(150 * slow); const [x, y] = from(); if (enlist(b, rec, 'carn_bogBeast', x, y, 'spawn')) bb++; }
    b.events.push({ type: 'spawnWave', zone: rec.zone, kind: rec.kind, mites: m, beasts: bb });
  }
  // send the nearest idle troops at the vats (raiders and siege first)
  if (standing.length && b.tick % 10 === 0) for (const i of standing) {
    const s = b.structures[i], cand = [];
    near(b, s.x + 1, s.y + 1, 14, (v) => {
      if (!v.alive || v.side > 1 || v.aboard >= 0 || v.def.fly || v.puppet || v.bossDuty || v.def.leader || v.flag) return;
      if (v.spec === 'medic' || v.spec === 'engineer' && !(v.def.role === 'siege')) return;
      const k = (v.spec === 'vanguard' ? -6 : 0) + (v.def.role === 'siege' || (v.def.size || 1) >= 2 ? -8 : 0) + Math.hypot(v.x - s.x, v.y - s.y);
      cand.push([k, v]);
    });
    const busy = b.units.filter((v) => v.bossDuty && v.bossDuty.kind === 'vat' && v.bossDuty.si === i && v.alive).length;
    cand.sort((p, q) => p[0] - q[0]);
    for (const [, v] of cand.slice(0, Math.max(0, 8 - busy))) v.bossDuty = { kind: 'vat', si: i, until: b.tick + 40 };
  }
}
function festerDeath(b, rec, u) {
  // the spawn break and scatter; the killer's army takes heart
  let n = 0;
  for (const id of rec.minions) { const v = b.units[id]; if (v.alive && v.brole === 'spawn') { v.routUntil = b.tick + 30; n++; } }
  for (const v of b.units) if (v.bossDuty && v.bossDuty.kind === 'vat') v.bossDuty = null;
  const side = rec.t.killer;
  if (side >= 0 && !b.carnival) buff(b, side, 'leechlordSlain', 300, { dmg: 1.25, speed: 1.15, regen: 1 }); // (in the mode, carnival.js gives the decisive buff on bossDown)
  b.events.push({ type: 'bossPhase', zone: rec.zone, kind: 'festerglut', phase: 3, routed: n, by: side, x: u.x, y: u.y });
}

// =====================================================================================
//  Tent-Pole Pikemen: braced against flankers, they plant sharpened poles (their own side walks through)
// =====================================================================================
const POLES_EACH = 2, POLES_SIDE = 40;
function poleWalls(b) {
  const S = state(b), add = [];
  for (const u of b.units) {
    if (!u.alive || !u.def.poleWall || u.side > 1 || u.aboard >= 0 || (u.poles || 0) >= POLES_EACH || S.poles[u.side] >= POLES_SIDE) continue;
    let threat = null, bd = 8;
    near(b, u.x, u.y, 9, (v) => {
      if (!v.alive || v.aboard >= 0 || !hostile(u, v) || v.def.fly || !(v.def.role === 'skirmisher' || isCav(v.def))) return;
      const d = Math.hypot(v.x - u.x, v.y - u.y);
      if (d < bd) { bd = d; threat = v; }
    });
    if (!threat && !(u.braceUntil > b.tick)) continue;
    const tx = threat ? threat.x : u.x + Math.cos(u.face), ty = threat ? threat.y : u.y + Math.sin(u.face);
    let spot = null, sd = Infinity;
    for (const [dx, dy] of DIRS) {
      const x = u.x + dx, y = u.y + dy, i = y * b.W + x;
      if (x < 1 || y < 1 || x >= b.W - 1 || y >= b.H - 1 || !walkable(b, x, y) || b.sid[i] || b.occ[i] || b.level[i] || add.some((p) => p.x === x && p.y === y)) continue;
      const d = Math.hypot(tx - x, ty - y);
      if (d < sd) { sd = d; spot = [x, y]; }
    }
    if (!spot) continue;
    u.poles = (u.poles || 0) + 1; S.poles[u.side]++;
    add.push({ x: spot[0], y: spot[1], side: u.side, by: u.id });
  }
  if (!add.length) return;
  const def = STRUCTURES.poleWall;
  for (const p of add) b.structures.push({ type: 'poleWall', x: p.x, y: p.y, rot: 0, w: 1, h: 1, side: p.side, hp: def.hp, maxHp: def.hp, destroyed: false, built: true });
  rebuildGrid(b); b.gridStale = b.tick;
  b.events.push({ type: 'poleWall', side: add[0].side, n: add.length, x: add[0].x, y: add[0].y, by: add[0].by });
}

// =====================================================================================
//  ticker lines (landView.js onEvents)
// =====================================================================================
export const BOSS_EVENTS = new Set(['bossDown', 'bossPhase', 'bossBark', 'miteRout', 'assassinate', 'mucusLeap', 'bossHeal', 'bearerDown', 'hex', 'hexHeal', 'silenced',
  'aleSpray', 'thrown', 'strings', 'stringsCut', 'wallSmash', 'shred', 'raised', 'walkwayBlast', 'bellToll', 'lured', 'bloatSwell', 'bloatBurst', 'ringSwap', 'wheelSpin',
  'vatDown', 'brewSpoiled', 'brew', 'spawnWave', 'poleWall']);
/** the ticker line for a boss event, or null: { side, text } (side colours the line; 2 is the carnival) */
export function bossLine(b, e) {
  const who = (s) => (b.sides[s] && b.sides[s].name) || 'Someone';
  const once = (key, gap) => say(b, `tk:${key}`, gap);
  const an = (w) => (/^[aeiou]/i.test(w || '') ? `an ${w}` : `a ${w}`);
  const nm = e.name || (e.kind && b.getDef && b.getDef(`carn_${e.kind}`)?.name) || 'The carnival';
  switch (e.type) {
    case 'bossDown': return { side: e.by >= 0 ? e.by : 2, text: e.final ? `Festerglut the Leechlord is slain${e.by >= 0 ? ` by the ${who(e.by)}` : ''}! The carnival's heart stops` : `${nm} is slain${e.by >= 0 ? ` by the ${who(e.by)}` : ''}: the zone's banner can be taken` };
    case 'bossPhase':
      if (e.phase === 1) return { side: 2, text: 'The opening act is done: Ringmaster Morbidus takes the ring!' };
      if (e.phase === 2) return { side: 2, text: `Festerglut the Leechlord rises from the soup cauldron: break his ${e.vats || 'perimeter'} vats!` };
      if (e.phase === 3) return e.by >= 0 ? { side: e.by, text: `The ${who(e.by)} are emboldened: the Leechlord's spawn scatter` } : null;
      return null;
    case 'bossBark': return once(`bark${e.id}`, 75) ? { side: 2, text: `${nm} bellows: more mites pour in` } : null;
    case 'miteRout': return { side: e.by >= 0 ? e.by : 2, text: `With Gutrot gone, ${e.n} mites break and scatter` };
    case 'assassinate': return { side: 2, text: `Madame Mucus slips through the line and murders a ${e.spec === 'engineer' ? 'sapper' : 'medic'} of the ${who(e.side)}` };
    case 'mucusLeap': return once('mucusLeap', 60) ? { side: 2, text: 'Madame Mucus leaps over the front rank' } : null;
    case 'bossHeal': return { side: 2, text: `${e.n} cauldron-bearers ladle ${nm} whole: get round behind him!` };
    case 'bearerDown': return { side: 2, text: e.left ? `A cauldron-bearer falls (${e.left} left)` : 'The last cauldron-bearer falls: the Chef can be worn down' };
    case 'hex': return once('hex', 120) ? { side: 2, text: 'The Conjoined Choir sings: the healers\' touch now wounds. Silence it!' } : null;
    case 'hexHeal': return once(`hexHeal${e.side}`, 60) ? { side: e.side, text: 'A hexed heal festers into a wound' } : null;
    case 'silenced': return { side: 2, text: 'Blades at its throats: the Choir falls silent' };
    case 'aleSpray': return once(`ale${e.zone}`, 50) ? { side: 2, text: e.works ? `${nm} hoses burning warp-ale over the barricades` : `${nm} sprays burning warp-ale` } : null;
    case 'thrown': return once('thrown', 40) ? { side: e.side, text: `Champ Puss-Knuckle hurls a soldier of the ${who(e.side)} back into his own lines` } : null;
    case 'strings': return { side: e.side, text: `Master Stitchwright's strings seize ${an(e.name)} squad of the ${who(e.side)}: it turns on its friends! Air or artillery can cut them` };
    case 'stringsCut': return { side: e.side, text: e.why === 'cut' ? 'The strings are shot through: the puppets come to their senses' : e.why === 'master' ? 'The puppeteer falls: his strings go slack' : 'The strings snap' };
    case 'wallSmash': return { side: 2, text: e.destroyed ? `Mama-Mange smashes down a ${STRUCTURES[b.structures[e.s].type].name.toLowerCase()}` : 'Mama-Mange batters the barricades' };
    case 'shred': return { side: e.side, text: 'Doctor Sawbones saws through armour' };
    case 'raised':
      if (e.kind === 'sawbones') return { side: 2, text: e.pending ? 'Nurse Gangrene bends over the fallen Doctor: kill her before she stitches him up!' : 'Doctor Sawbones rises again, stitched and furious' };
      return once('raisedP', 60) ? { side: 2, text: 'Nurse Gangrene raises a fallen soldier as her patient' } : null;
    case 'walkwayBlast': return { side: 2, text: e.destroyed ? `Barnacle-Bile's cannon blows the walkway out from under ${e.n}` : 'Barnacle-Bile\'s cannon pounds the walkway' };
    case 'bellToll': return e.n || e.braced ? (once('bell', 40) ? { side: 2, text: e.down ? `The great bell tolls: ${e.down} knocked down the tiers` : e.braced && !e.n ? 'The great bell tolls, but the braced line holds' : `The great bell tolls: ${e.n} sent reeling` } : null) : null;
    case 'lured': return { side: e.side, text: `Giggles pipes ${an(e.name)} squad of the ${who(e.side)} away from its commander` };
    case 'bloatSwell': return { side: 2, text: 'Bobo swells and gurgles: stand clear!' };
    case 'bloatBurst': return { side: 2, text: `Bobo the Bloat-Clown bursts, catching ${e.n} in the spray` };
    case 'ringSwap': return { side: 2, text: 'Morbidus cracks his whip: two squads swap rings!' };
    case 'wheelSpin': return { side: 2, text: { mites: 'Morbidus spins the Wheel: a flood of mites!', frenzy: 'Morbidus spins the Wheel: the carnival goes into a frenzy!', maggotBrain: 'Morbidus spins the Wheel: Maggot-Brain! Aim goes wild for 24 s', backfire: 'Morbidus spins the Wheel: it flies off and strikes him!' }[e.outcome] };
    case 'vatDown': return { side: 2, text: e.left ? `A perimeter vat is broken (${e.left} left)` : 'The last vat is broken' };
    case 'brewSpoiled': return { side: 2, text: 'The brew is spoiled: Festerglut can no longer feed on his vats' };
    case 'brew': return once('brew', 90) ? { side: 2, text: `Festerglut stirs his brew: plague-boons for the carnival (${e.vats} vats left)` } : null;
    case 'spawnWave': return once('wave', 120) && (e.mites || e.beasts) ? { side: 2, text: `The cauldron spews ${e.mites} mites${e.beasts ? ' and a bog-beast' : ''}` } : null;
    case 'poleWall': return once(`pole${e.side}`, 120) ? { side: e.side, text: 'Tent-Pole Pikemen plant sharpened poles against the flankers' } : null;
  }
  return null;
}
