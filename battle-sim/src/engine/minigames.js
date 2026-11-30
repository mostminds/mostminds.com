// The Carnival of Chaos: its mini-games (the GAMES agent's module; the mode's core is carnival.js).
//
// Every game is a node of the map (scn.carnival.zones[].games[], placed by src/data/carnival.js) that the armies
// work for a prize. A node is set off when the right kind of soldier gets there and does the work:
//   - engineers and commanders: the Wheel of Misfortune, the Sausage-Link Lasso, the Pox-Schnapps still;
//   - vanguard raiders (and scouts): the Mystery-Meat stalls, the loose mites, cutting the kidnapped loose;
//   - marksmen and line shooters: the Gallery of the Damned, the dunk tank, the harpoon guns, the acrobats'
//     ropes, the popcorn stand; siege and shooters smash the deep fishbowl open;
//   - medics: Milk the Plague-Toad, Leech-Craft;
//   - big frontline units and rams: Test Your Strength; frontline foot: the keg-stand, the candied grubs;
//   - fliers: the High-Wire Silk-Walk; anyone at hand: Zoltan's tent, the puppet stage, the goldfish bowls, the
//     bog-beast's trough; a raider and an engineer together: the Grand Finale Cannon-Catch.
// The hook: each game's tick sends a few free soldiers on an errand (u.cgame); battle.js unitTick calls
// carnivalDuty(b, u) for anyone on one, before his ordinary orders. Two games are wagers made before the battle
// (toadWeight, spotTheSpy).
// Kidnapping: the gallery's conveyor, the freakshow's pavilions and the deep fishbowl shut a squad away
// (carnival.js captureSquad); raiders go to cut the booth captives loose, shooters and siege to smash the bowl.
// The pacing: in this mode fronts.js asks assaultScore (b.carnival.assault) which banner a squad should go for,
// so the armies clear their own side of the carnival, are drawn on by the games, and close on the Big Top.
//
// Registration: carnival.js imports this module and calls registerGames(registerGame) and useCarnival(api).
// This module imports carnival.js and battle.js in a cycle, so nothing imported is used at the top level.
//
// What the view can animate (item.state, the impl's own; every game also keeps prog [p0, p1], cool [c0, c1],
// last { outcome, side, at }):
//   wheel: spin { at, until, side, result } and angle (radians, turning while it spins)
//   shootingGallery: targets [{ x, y, id, up }] (the pop-up daemons), crew (side or -1), fireAt (tick of the
//     booth's last shot), conveyor { n (captives on the belt), phase (0..1, the belt's run) }
//   dunk: hits [n0, n1] (towards the drop), dunkedAt (tick the witch-finder's seat dropped)
//   schnapps: work (ticks to hold), floodUntil, floodSide (the ale flood while it lasts)
//   kegStand / candiedGrub / popcorn: served (count), lastAt
//   acrobats: troupe [ids] (swinging), ropes [{ si, cut }], cutAt
//   goldfishToss: bowl { kind, at } (the last throw), glass { hp, max } (the deep bowl while it holds a squad)
//   strengthTest: rungAt (the bell), puck (0..1: how high the striker rose on the last blow)
//   silkWalk: aerialists [ids], clearedAt, by
//   groomBeast: beast (unit id), mood ('penned' | 'groomed' | 'rampage' | 'gone'), hungryAt
//   harpoonWhale: whale (unit id or -1), surfacedAt
//   dummyDuel: dummy (unit id or -1), target (side)
//   pullStrings / fortuneTent / mysteryMeat / lasso / milkToad / leechCraft / cannonCatch / toadWeight /
//     spotTheSpy / miteCatch: last (and per-node lists where the game has several)
// b.carnival.flags (read by others): aleFlood { side, until }, bottomlessAmmo [until0, until1],
//   hijack [until0, until1] (a dummy holds that side's rally banner), maggotBrain [until0, until1].
// On units: u.cgame (the errand), u.hover (until: candied grubs, the RIDES agent's grease and mud may read it),
//   u.turned { side, until } (Allegiance Scramble), u.berserk (until: keg-stand).
import { field, walk, near, nearestEnemyDist, freeTileNear, spawnUnit, addSquad, reviveUnit, walkable, attack, queueHit, damage,
  damageStructure, unitDist, hostile, stepAir, squadUnits, occupy, rebuildGrid } from './battle.js';
import { giveTickets, armyBuff, unitBuff, captureSquad, freeCaptives, zoneAt, zonePoint, spawnDenizen } from './carnival.js';
import { addSupply } from './supply.js';
import { addCrate, fallbackFor } from './command.js';
import { addGun } from './support.js';
import { STRUCTURES } from '../data/structures.js';

const INF = 32767;
const cheb = (u, x, y) => Math.max(Math.abs(u.x - x), Math.abs(u.y - y));
const sz = (u) => u.def.size || 1;
const gapRect = (u, r) => Math.max(r.x - (u.x + sz(u) - 1), u.x - (r.x + r.w - 1), r.y - (u.y + sz(u) - 1), u.y - (r.y + r.h - 1), 0);
const rectOf = (s) => ({ x: s.x, y: s.y, w: s.w || 1, h: s.h || 1 });
const pt1 = (p) => ({ x: Math.round(p.x), y: Math.round(p.y), w: p.w || 1, h: p.h || 1 });

// ---------- the module's own state on the battle ----------
function M(b) {
  const C = b.carnival;
  if (!C.mg) {
    C.mg = { tick: -1, duty: new Set(), pool: null, stats: {}, revived: [0, 0], said: {} };
    C.flags.bottomlessAmmo = [0, 0]; C.flags.hijack = [0, 0]; C.flags.maggotBrain = [0, 0]; C.flags.aleFlood = null;
    C.assault = assaultScore;
    // the fronts were told off before this module was in (a browser that built the battle before it loaded):
    // the assault teams are re-told on the next round with this mode's sense of where to go
    if (b.fronts && b.tick > 0) for (const s of b.squads) if (s.front && s.front.kind === 'assault') s.front = null;
  }
  return C.mg;
}
function stat(b, key) { const S = M(b).stats; S[key] = (S[key] || 0) + 1; }

/** a game's outcome: an event { type: 'game', kind, side, outcome, zone, x, y, ... } and the node's last result */
function ev(b, it, side, outcome, extra = {}) {
  it.state.last = { outcome, side, at: b.tick };
  stat(b, `${it.kind}:${outcome}`);
  const e = { type: 'game', kind: it.kind, side, outcome, zone: it.zone, x: Math.round(it.x), y: Math.round(it.y), ...extra };
  b.events.push(e);
  return e;
}

// ---------- who is free for an errand ----------
const onErrand = (u) => (u.cgame || u.ntask || u.bossDuty || u.rideTask || u.flag || u.down || u.captive || u.puppet || u.turned
  || (u.bearing !== undefined && u.bearing !== null) || u.carry > 0 || u.haul > 0 || (u.gunId !== undefined && u.gunId >= 0));
function freeFor(b, u) {
  return u.alive && u.x >= 0 && u.aboard < 0 && u.side < 2 && !u.def.leader && !u.hired && !onErrand(u);
}
// the free soldiers of each side this tick (worked out once a tick, when a game first asks)
function pool(b) {
  const m = M(b);
  if (m.pool && m.pool.tick === b.tick) return m.pool.list;
  const list = [[], []];
  for (const u of b.units) if (u.side < 2 && freeFor(b, u)) list[u.side].push(u);
  m.pool = { tick: b.tick, list };
  return list;
}
function onDuty(b, it, side, role) {
  const out = [];
  for (const id of M(b).duty) { const u = b.units[id]; if (u.alive && u.side === side && u.cgame && u.cgame.it === it.id && (role ? u.cgame.role === role : !/^rescue/.test(u.cgame.role))) out.push(u); }
  return out;
}
// how many a side may have on errands at once: a few, and never much of its strength
function dutyRoom(b, side) {
  let n = 0, alive = 0;
  for (const id of M(b).duty) { const u = b.units[id]; if (u.alive && u.side === side) n++; }
  for (const u of b.units) if (u.alive && u.side === side) alive++;
  return Math.max(6, Math.round(alive * 0.14)) - n;
}
/** a node is safe enough to send men to: no carnival fighters (a boss, his guards) close round it */
function danger(b, x, y, r, side) {
  let n = 0;
  near(b, x, y, r, (v) => { if (v.alive && v.side === 2 && v.aboard < 0 && v.foes && v.foes[side] && cheb(v, x, y) <= r && v.def.id !== 'carn_mite') n += v.def.boss ? 4 : 1; });
  return n;
}
/**
 * Send up to n free soldiers of `side` who pass `who` to the node: the nearest first, none in a fight, none
 * further than maxD. job: { role, rect (where to stand: within r of it), r, kind ('go' | 'shoot' | 'crew' |
 * 'air' | 'catch'), si, tgt, until (ticks), maxD }
 */
function recruit(b, it, side, n, who, job) {
  if (n <= 0) return [];
  let room = Math.min(n, dutyRoom(b, side));
  if (room <= 0) return [];
  const rx = job.rect.x + (job.rect.w - 1) / 2, ry = job.rect.y + (job.rect.h - 1) / 2, maxD = job.maxD ?? 80;
  const cand = [];
  for (const u of pool(b)[side]) {
    if (u.cgame || !who(u)) continue;
    const d = Math.hypot(u.x - rx, u.y - ry);
    if (d <= maxD) cand.push([d, u]);
  }
  cand.sort((a, c) => a[0] - c[0]);
  const out = [];
  for (const [, u] of cand) {
    if (room <= 0) break;
    if (nearestEnemyDist(b, u, 7).d <= 6) continue;
    u.cgame = { it: it.id, role: job.role || 'op', kind: job.kind || 'go', rect: job.rect, r: job.r ?? 1, si: job.si, tgt: job.tgt, grp: job.grp,
      until: b.tick + (job.until || 400), since: b.tick, at: null, bestD: INF, bestAt: b.tick };
    M(b).duty.add(u.id);
    out.push(u); room--;
  }
  return out;
}
function endDuty(b, u) { u.cgame = null; M(b).duty.delete(u.id); }
// (the rescuers hang their errands on a game too, but are not its operators: they stay on theirs)
function release(b, it, side) { for (const u of onDuty(b, it, side)) if (!/^rescue/.test(u.cgame.role)) endDuty(b, u); }

// ---------- the kinds of soldier each game wants ----------
const isEng = (u) => u.spec === 'engineer' || (u.spec === 'commander' && !u.def.leader);
const isRaider = (u) => u.spec === 'scout' || (u.spec === 'vanguard' && (u.duty === 'raid' || u.post === undefined));
const isShot = (u) => !u.def.fly && sz(u) === 1 && u.def.style !== 'melee' && (u.spec === 'marksman' || u.spec === 'line' || u.def.role === 'artillery');
const isGunner = (u) => !u.def.fly && sz(u) === 1 && (u.spec === 'marksman' || u.def.role === 'artillery' || u.spec === 'engineer');
const isSmasher = (u) => !u.def.fly && u.spec !== 'medic' && u.spec !== 'engineer' && (u.def.role === 'siege' || u.def.role === 'artillery' || u.spec === 'marksman' || (u.def.style !== 'melee' && sz(u) === 1));
const isMedic = (u) => u.spec === 'medic';
const isFront = (u) => !u.def.fly && u.def.style === 'melee' && (u.spec === 'line' || u.spec === 'antiCav' || u.spec === 'hunter') && u.def.role !== 'siege';
const isStrong = (u) => !u.def.fly && (u.def.role === 'siege' || (u.def.style === 'melee' && (sz(u) >= 2 || u.heavy || u.def.hp >= 90)));
const isFlier = (u) => u.def.fly && !u.def.airRole;
const isAny = (u) => !u.def.fly && sz(u) <= 2 && (u.spec === 'line' || u.spec === 'antiCav' || u.spec === 'hunter' || u.spec === 'commander');

// ---------- the errand itself (battle.js unitTick) ----------
/** a soldier on a carnival errand (u.cgame): true when it has used his turn */
export function carnivalDuty(b, u) {
  const d = u.cgame, C = b.carnival;
  if (!d) return false;
  if (!C || !C.mg || !u.alive || u.x < 0 || u.aboard >= 0 || b.tick > d.until || u.side > 1) { if (C && C.mg) endDuty(b, u); else u.cgame = null; return false; }
  const it = C.items.get(d.it), impl = it && IMPL[it.kind];
  if (!it || !impl) { endDuty(b, u); return false; }
  if (d.kind === 'puppet') return puppetStep(b, u, d);
  const rescue = /^rescue/.test(d.role);
  if (rescue && !captivesOf(b, d)) { endDuty(b, u); return false; }
  const range = u.def.style === 'melee' ? 1 : Math.min(u.def.range || 1, 9);
  // whatever bars the way is fought the army's own way first
  const close = nearestEnemyDist(b, u, d.kind === 'shoot' ? 3 : 4);
  if (close.t && close.d <= (u.def.style === 'melee' ? 1 : 2)) return false;
  if (d.kind === 'air') {
    if (!u.def.fly) { endDuty(b, u); return false; }
    const t = d.tgt !== undefined ? b.units[d.tgt] : null;
    if (t && t.alive && unitDist(u, t) <= Math.max(1, u.def.range || 1)) return false; // in reach: the ordinary AI strikes
    const goal = t && t.alive ? t : { x: d.rect.x, y: d.rect.y };
    stepAir(b, u, goal);
    if (impl.work && cheb(u, goal.x, goal.y) <= 2) impl.work(b, u, it, d);
    return true;
  }
  if (d.kind === 'catch') return catchStep(b, u, it, d, impl);
  const reach = d.kind === 'shoot' ? range : d.r;
  const gap = gapRect(u, d.rect);
  if (gap <= reach && (d.kind !== 'crew' || onRing(b, u, d))) {
    if (d.at === null) d.at = b.tick;
    if (d.kind === 'shoot') {
      if (u.cd > 0) return true;
      const s = b.structures[d.si];
      if (!s || s.destroyed) { endDuty(b, u); return false; }
      u.face = Math.atan2(s.y + s.h / 2 - u.y, s.x + s.w / 2 - u.x); u.cd = u.def.speed; u.lastAttack = b.tick;
      b.events.push({ type: 'attack', from: u.id, struct: d.si, style: u.def.style, delay: 0, proj: u.def.projectile || u.def.style });
      if (impl.shot) impl.shot(b, u, it, d);
      return true;
    }
    if (d.kind === 'crew' && close.t && close.d <= range) return false; // a gunner on the ring still fights what is in reach
    if (rescue) { cutLoose(b, u, d); return true; }
    if (impl.work) impl.work(b, u, it, d);
    return true;
  }
  // the walk: towards a tile within reach of the node
  if (gap < d.bestD) { d.bestD = gap; d.bestAt = b.tick; } else if (b.tick - d.bestAt > 120) { endDuty(b, u); return false; }
  // (one walk per node, whatever the reach: a shooter stops as soon as he is within his range of it)
  const f = d.kind === 'crew' ? ringField(b, d) : nodeField(b, d.rect, 1);
  if (!f || f[u.y * b.W + u.x] >= INF) { endDuty(b, u); return false; }
  walk(b, u, f, 1, Math.max(0, reach - 1));
  return true;
}
function nodeField(b, r, reach) {
  return field(b, `cg:${r.x},${r.y},${r.w},${r.h}:${reach}`, 600, () => {
    const out = [];
    for (let y = r.y - reach; y < r.y + r.h + reach; y++) for (let x = r.x - reach; x < r.x + r.w + reach; x++) {
      if (x < 0 || y < 0 || x >= b.W || y >= b.H) continue;
      if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h && !walkable(b, x, y)) continue;
      if (walkable(b, x, y)) out.push(y * b.W + x);
    }
    return out;
  });
}
// a gun's crew stands on the ring round it (support.js counts who is there)
function gunOf(b, si) { return b.guns.find((g) => g.si === si) || null; }
function onRing(b, u, d) { const g = gunOf(b, d.si); return !g || g.ring.includes(u.y * b.W + u.x); }
function ringField(b, d) {
  const g = gunOf(b, d.si);
  if (!g) return nodeField(b, d.rect, 1);
  return field(b, `cgR:${g.id}`, 400, () => g.ring.filter((i) => walkable(b, i % b.W, (i / b.W) | 0)));
}
// a puppet on the strings marches on the enemy's banner, and only strikes what stands in its way
function puppetStep(b, u, d) {
  if (nearestEnemyDist(b, u, 1).d <= 1) return false;
  const f = nodeField(b, d.rect, 2);
  if (!f || f[u.y * b.W + u.x] >= INF || gapRect(u, d.rect) <= 2) { endDuty(b, u); return false; }
  walk(b, u, f, 1, 0);
  return true;
}
// chasing a loose mite round the pen
function catchStep(b, u, it, d, impl) {
  let t = d.tgt !== undefined ? b.units[d.tgt] : null;
  if (!t || !t.alive) {
    t = impl.quarry ? impl.quarry(b, it, u) : null;
    if (!t) { endDuty(b, u); return false; }
    d.tgt = t.id;
  }
  if (unitDist(u, t) <= 1) { impl.work(b, u, it, d, t); return true; }
  // the long way to the pen on one walk; only in the pen after the mite itself
  const f = gapRect(u, d.rect) > 2 ? nodeField(b, d.rect, 1) : field(b, `cgC:${t.id}:${t.x},${t.y}`, 2, () => [t.y * b.W + t.x], 14);
  if (!f || f[u.y * b.W + u.x] >= INF) { endDuty(b, u); return false; }
  walk(b, u, f, 1, 1);
  return true;
}

// ---------- helpers for the games ----------
const structs = (b, it, type) => (it.sis || []).filter((i) => b.structures[i] && (!type || b.structures[i].type === type));
const standing = (b, si) => b.structures[si] && !b.structures[si].destroyed;
function heldPoints(b, side) { return b.fronts ? b.fronts.points.map((id) => b.cmd.points[id]).filter((p) => p.side === side) : []; }
function nearestHeld(b, side, x, y) { let best = null, bd = Infinity; for (const p of heldPoints(b, side)) { const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = p; } } return best; }
function hqOf(b, side) { const g = (b.carnival.gates || []).find((q) => q.side === side), p = g && b.cmd.points[g.pid]; return p && p.side === side ? p : nearestHeld(b, side, side ? b.W - 10 : 10, b.H / 2); }
// soldiers of the side round (x, y)
function sideNear(b, side, x, y, r) { let n = 0; near(b, x, y, r, (v) => { if (v.alive && v.side === side && v.aboard < 0 && cheb(v, x, y) <= r) n++; }); return n; }
// raise men for a side: def, count, at (x, y), spec; formed into a squad that guards the nearest banner
function raise(b, side, def, n, x, y, spec = 'line', why = 'carnival') {
  if (!def) return [];
  const fresh = [];
  for (let k = 0; k < n; k++) {
    const spot = freeTileNear(b, Math.round(x) + (k % 3) - 1, Math.round(y) + ((k / 3) | 0), sz({ def }), side);
    if (!spot) break;
    const u = spawnUnit(b, def, side, spot[0], spot[1]);
    u.rank = 0; u.spec = spec;
    if (def.style === 'ranged' && !def.fly) u.ammo = 40;
    fresh.push(u);
  }
  if (!fresh.length) return fresh;
  const sq = addSquad(b, fresh), home = nearestHeld(b, side, x, y);
  if (sq && home) sq.front = { kind: 'guard', point: home.id };
  b.events.push({ type: 'reinforce', side, ids: fresh.map((u) => u.id), carnival: why });
  return fresh;
}
// what the side sends as engineers: its own engineers' kind, else its plainest foot soldier
function engineerDef(b, side) {
  let eng = null; const lc = new Map();
  for (const u of b.units) {
    if (u.side !== side) continue;
    const d = u.baseDef || u.def;
    if (u.spec === 'engineer' && !eng) eng = d;
    if (!d.fly && (d.size || 1) === 1 && d.style === 'melee' && !d.leader && d.role !== 'siege' && !d.boss) lc.set(d, (lc.get(d) || 0) + 1);
  }
  let line = null;
  for (const [d, n] of lc) if (!line || n > lc.get(line)) line = d;
  return eng || line;
}
function medicDef(b, side) {
  for (const u of b.units) if (u.side === side && u.spec === 'medic' && !u.def.fly) return u.baseDef || u.def;
  return b.getDef('warPriest') || b.getDef('cleric');
}
// the hostile spawns a game lets loose on one side (gut-bursters, rot-spawn, bog-crabs): they hunt that side's
// men round where they came up (carnival.js roamTurn), and slink off again after FOE_LIFE ticks
const FOE_LIFE = 240;
function spawnFoes(b, it, id, n, x, y, side) {
  const m = M(b), ids = [];
  m.temp ||= [];
  for (let k = 0; k < n; k++) {
    const v = spawnDenizen(b, id, x + (k % 2), y + k - 1, { zone: zoneAt(b, x, y)?.n ?? 0, item: it.id, foes: [side === 0, side === 1], roam: true });
    if (v) { ids.push(v.id); m.temp.push([v.id, b.tick + FOE_LIFE]); }
  }
  return ids;
}
// a carnival unit gone from the field without a death (ducked, vanished): the view hides it
function vanish(b, u) { if (!u || !u.alive) return; occupy(b, u, 0); u.alive = false; u.hp = 0; }
// an army squad breaks: it runs for its banner for `ticks` (as a fallen commander's squads do)
function breakSquad(b, sq, ticks) {
  if (!sq || sq.alive <= 0 || sq.state === 'fallback') return false;
  const pt = fallbackFor(b, sq);
  if (!pt) return false;
  sq.prev = sq.state === 'hold' ? 'hold' : 'advance'; sq.state = 'fallback'; sq.rallyPt = pt; sq.rallyUntil = b.tick + ticks; sq.panicUntil = b.tick + ticks;
  return true;
}
// the live unit of a boss item (bosses.js record, or the core's stand-in), or null
function bossUnit(b, it) {
  if (!it || it.down) return null;
  if (it.rec !== undefined && b.bosses) { const r = b.bosses.list[it.rec]; if (!r || r.state !== 'active') return null; const u = b.units[r.unit]; return u && u.alive ? u : null; }
  const u = it.ids && b.units[it.ids[0]];
  return u && u.alive && !it.pending ? u : null;
}
// a side-2 unit that fights only `side` for a while: the guard AI of the carnival with no post to keep
function turnedFight(b, u) {
  let foe = null, fd = Infinity;
  near(b, u.x, u.y, 10, (v) => { if (v.alive && v.aboard < 0 && hostile(u, v)) { const d = unitDist(u, v); if (d < fd) { fd = d; foe = v; } } });
  if (!foe) return true;
  const range = u.def.style === 'melee' ? 1 : u.def.range || 1;
  if (fd <= range) { u.face = Math.atan2(foe.y - u.y, foe.x - u.x); if (u.cd <= 0) attack(b, u, foe); return true; }
  const f = field(b, `cgT:${foe.id}:${foe.x >> 1},${foe.y >> 1}`, 4, () => [foe.y * b.W + foe.x], 40);
  if (f && f[u.y * b.W + u.x] < INF) walk(b, u, f, range);
  return true;
}

// ---------- the operated games: get there, do the work, collect the prize ----------
// cfg: { who, need, work (ticks), cool (ticks per side), nodes(b, it) -> [{ rect, r, si?, key }], ready?(b, it, z, side),
//        done(b, it, z, side, ops, node), instant (each arrival is served at once: done per soldier), maxD, until, radius }
function opGame(cfg) {
  return {
    init(b, it, z) {
      const S = it.state;
      S.prog = [0, 0]; S.cool = [0, 0]; S.uses = [0, 0]; S.nodeCool = {}; S.served = 0;
      if (cfg.init) cfg.init(b, it, z, S);
    },
    tick(b, it, z) {
      pre(b);
      const S = it.state;
      if (cfg.tick) cfg.tick(b, it, z, S);
      if ((b.tick + (it.seq || 0)) % 10) return;
      const nodes = cfg.nodes(b, it).filter((nd) => nd.si === undefined || standing(b, nd.si));
      if (!nodes.length) return;
      for (const side of [0, 1]) {
        const ops = onDuty(b, it, side);
        const ready = S.cool[side] <= b.tick && (!cfg.max || S.uses[side] < cfg.max) && (!cfg.ready || cfg.ready(b, it, z, side));
        if (!ready) { if (ops.length && !cfg.instant) release(b, it, side); S.prog[side] = Math.max(0, S.prog[side] - 10); continue; }
        if (cfg.instant) {
          const want = cfg.need - ops.length;
          if (want > 0) { const nd = pick(b, nodes, S, side, cfg); if (nd) recruit(b, it, side, want, cfg.who, { rect: nd.rect, r: nd.r ?? 1, si: nd.si, until: cfg.until, maxD: cfg.maxD, grp: nd.key }); }
          continue;
        }
        // the work goes on while one of them stands at a node that is not cooling off
        const here = ops.filter((u) => u.cgame.at !== null && gapRect(u, u.cgame.rect) <= (u.cgame.r ?? 1) + 1);
        if (here.length) {
          S.prog[side] += 10 * Math.min(1, here.length / cfg.need) * (cfg.rate ? cfg.rate(b, it, here) : 1);
          if (S.prog[side] >= cfg.work) {
            const key = here[0].cgame.grp, nd = nodes.find((q) => q.key === key) || nodes[0];
            S.prog = [0, 0]; S.cool[side] = b.tick + cfg.cool; S.uses[side]++; if (nd.key !== undefined) S.nodeCool[nd.key] = b.tick + (cfg.nodeCool || 0);
            cfg.done(b, it, z, side, here, nd);
            release(b, it, side);
          }
          continue;
        }
        S.prog[side] = Math.max(0, S.prog[side] - (cfg.decay ?? 0));
        if (ops.length >= cfg.need) continue;
        const nd = pick(b, nodes, S, side, cfg);
        if (nd) recruit(b, it, side, cfg.need - ops.length, cfg.who, { rect: nd.rect, r: nd.r ?? 1, si: nd.si, until: cfg.until, maxD: cfg.maxD, grp: nd.key });
      }
    },
    unit: cfg.unit,
    onEvent: cfg.onEvent,
    work(b, u, it, d) {
      if (!cfg.instant) return;
      const S = it.state, z = b.carnival.zones[it.zone - 1];
      endDuty(b, u);
      S.served++; S.lastAt = b.tick;
      cfg.done(b, it, z, u.side, [u], { key: d.grp, rect: d.rect });
      if (onDuty(b, it, u.side).length === 0) S.cool[u.side] = b.tick + cfg.cool;
    },
  };
}
// a node of the game that is open to the side: not cooling off, and no carnival fighters round it
function pick(b, nodes, S, side, cfg) {
  let best = null, bd = Infinity;
  const own = hqOf(b, side) || { x: b.W / 2, y: b.H / 2 };
  for (const nd of nodes) {
    if (nd.key !== undefined && (S.nodeCool[nd.key] || 0) > b.tick) continue;
    const cx = nd.rect.x + nd.rect.w / 2, cy = nd.rect.y + nd.rect.h / 2;
    if (danger(b, cx, cy, cfg.radius ?? 7, side) > (cfg.brave ?? 1)) continue;
    const d = Math.hypot(cx - own.x, cy - own.y);
    if (d < bd) { bd = d; best = nd; }
  }
  return best;
}

// ---------- once a tick, for the whole module (from the first game's tick) ----------
function pre(b) {
  const m = M(b), C = b.carnival, F = C.flags;
  if (m.tick === b.tick) return;
  m.tick = b.tick;
  for (const id of m.duty) { const u = b.units[id]; if (!u.alive || !u.cgame) { u.cgame = null; m.duty.delete(id); } }
  // the Wheel's bottomless ammunition
  if (b.tick % 5 === 0) for (const side of [0, 1]) if (F.bottomlessAmmo[side] > b.tick) for (const u of b.units) if (u.alive && u.side === side && u.ammo !== undefined && u.ammo < 40) u.ammo = 40;
  // Maggot-Brain: the side's squads lose their marks
  if (b.tick % 6 === 0) for (const side of [0, 1]) if (F.maggotBrain[side] > b.tick) for (const s of b.squads) if (s.side === side && s.alive > 0) { s.focus = -1; if (b.rng.chance(0.5)) s.target = -1; }
  // a dummy holds the side's rally banner: its broken squads run the wrong way
  for (const side of [0, 1]) if (F.hijack[side] > b.tick && b.tick % 3 === 0) {
    const foe = hqOf(b, 1 - side);
    if (foe) for (const s of b.squads) if (s.side === side && s.state === 'fallback' && s.rallyPt && !s.rallyPt.hijacked) s.rallyPt = { x: foe.x, y: foe.y, kind: 'the enemy lines', hijacked: true };
  }
  // the popcorn stand's price: a brief stun once the rush is over
  if (m.popped && m.popped.length) for (let i = m.popped.length - 1; i >= 0; i--) {
    const [id, at] = m.popped[i];
    if (b.tick < at) continue;
    const u = b.units[id];
    if (u.alive) { u.cd = Math.max(u.cd, 8); unitBuff(b, u, 'popcornStun', 8, { acc: 0.5, speed: 0.3 }); }
    m.popped.splice(i, 1);
  }
  // the turned (Allegiance Scramble) come back to their own side
  if (m.turned && m.turned.length && b.tick % 5 === 0) for (let i = m.turned.length - 1; i >= 0; i--) {
    const u = b.units[m.turned[i]];
    if (u.turned && b.tick < u.turned.until && u.alive) continue;
    if (u.turned) { u.side = u.turned.side; u.foes = undefined; u.carn = null; u.turned = null; }
    m.turned.splice(i, 1);
  }
  if (F.aleFlood && F.aleFlood.until <= b.tick) F.aleFlood = null;
  if (m.temp && m.temp.length && b.tick % 10 === 0) {
    const gone = [];
    m.temp = m.temp.filter(([id, until]) => { const u = b.units[id]; if (!u.alive) return false; if (b.tick < until) return true; vanish(b, u); gone.push(id); return false; });
    if (gone.length) b.events.push({ type: 'game', kind: 'carnival', side: -1, outcome: 'slinkOff', gone, x: 0, y: 0 });
  }
  if (b.tick % 10 === 0) rescueTick(b);
}

// ---------- the kidnapped: raiders go to cut them loose; shooters and siege smash the fishbowl ----------
function anyGame(b, zn) {
  let first = null;
  for (const it of b.carnival.items.values()) if (it.list === 'games' && IMPL[it.kind]) { if (it.zone === zn) return it; first ||= it; }
  return first;
}
function rescueTick(b) {
  const C = b.carnival;
  for (const g of C.captives) {
    if (g.side < 0 || g.side > 1) continue;
    const deep = /:deep$/.test(g.key);
    let it = C.items.get(g.key.split(':').slice(0, 3).join(':'));
    if (!it || !IMPL[it.kind]) it = anyGame(b, g.zone); // a captive taken by a ride or a boss: the errand hangs on a game of his zone
    if (!it) continue;
    const role = `rescue:${g.id}`;
    const have = onDuty(b, it, g.side, role).length;
    if (deep) {
      const bowl = it.state.deepSi;
      if (bowl === undefined || !standing(b, bowl)) continue;
      if (have < 4) recruit(b, it, g.side, 4 - have, isSmasher, { role, kind: 'shoot', rect: rectOf(b.structures[bowl]), si: bowl, until: g.until - b.tick + 10, maxD: 150, grp: g.id });
    } else if (have < 2) {
      const job = { role, kind: 'go', rect: { x: g.x, y: g.y, w: 1, h: 1 }, r: 1, until: g.until - b.tick + 10, maxD: 150, grp: g.id };
      // raiders first; with none at hand, the nearest light foot
      if (!recruit(b, it, g.side, 2 - have, isRaider, job).length && !have) recruit(b, it, g.side, 1, (u) => isFront(u) && sz(u) === 1, { ...job, maxD: 50 });
    }
  }
}
// a rescuer whose captives are gone (freed, drowned) goes back to the fight
function captivesOf(b, d) { return b.carnival.captives.find((g) => g.id === d.grp) || null; }
// at the cage with no foe at hand: he cuts them loose (whoever he is; the core frees them too for its own raiders)
function cutLoose(b, u, d) {
  const g = captivesOf(b, d);
  if (!g || /:deep$/.test(g.key)) return;
  if (nearestEnemyDist(b, u, 3).d <= 3) return;
  freeCaptives(b, g.key, u.side);
  stat(b, 'rescue:cut');
  endDuty(b, u);
}

// ---------- the pacing: which banner a squad of the armies should go for in this mode (fronts.js) ----------
/**
 * The score of point q as the mark for squad s (lower is better); load: men already sent there. The armies
 * clear the carnival round them before they go for each other's gates, spread over the zones, are drawn to
 * zones with games and kidnapped friends, and close on the Big Top as the carnival's bosses fall.
 */
const OPEN_AT = 1100; // ticks: by then the middle of the carnival is open whatever is left on the army's own side
// whether the carnival's banners on the side's own half have all fallen (to anyone)
function ownCleared(b, side) {
  const C = b.carnival, mid = b.W / 2;
  if (C.mg && C.mg.cleared && C.mg.cleared[side] === b.tick) return C.mg.clearedV[side];
  let v = true;
  for (const z of C.zones) { const zx = z.rect.x + z.rect.w / 2; if ((side === 0 ? zx < mid - 18 : zx > mid + 18) && z.n !== 1 && z.side === 2) { v = false; break; } }
  if (C.mg) { (C.mg.cleared ||= [-1, -1])[side] = b.tick; (C.mg.clearedV ||= [false, false])[side] = v; }
  return v;
}
export function assaultScore(b, s, q, load) {
  const C = b.carnival;
  let cx = 0, cy = 0, n = 0;
  for (const id of s.members) { const u = b.units[id]; if (u && u.alive && u.x >= 0) { cx += u.x; cy += u.y; n++; } }
  if (n) { cx /= n; cy /= n; } else { cx = s.cx; cy = s.cy; }
  const z = q.zone ? C.zones[q.zone - 1] : zoneAt(b, q.x, q.y); // (before the first tick the banners are not yet named for their zones)
  let sc = Math.hypot(q.x - cx, q.y - cy) * 0.8;
  const kills = C.kills[0] + C.kills[1];
  if (q.side === 2 && z) {
    // a zone's bosses are beaten by a crowd, not by squads trickling in one at a time: the men already sent
    // draw more until there are enough for its bosses (and the Big Top's acts), and only then the next zone
    let bosses = 0, hp = 0;
    for (const it of z.bosses) if (!it.down) { bosses++; const u = bossUnit(b, it); hp += u ? u.hp : it.pending ? 0 : 1500; }
    if (z.n !== 12) sc += hp / 120; // the easier bosses first: the army grows into the hard ones (tickets, games, the men it saves)
    const mass = z.n === 12 ? 80 : bosses ? (globalThis.__massA ?? 30) + bosses * (globalThis.__massB ?? 25) : 8;
    sc += load < mass ? -load * 0.35 : (load - mass) * 0.9 - mass * 0.35;
    sc -= 4; // the carnival's banners: bosses to kill (score, tickets) and a perk to hold (a small pull: the armies are mostly each other's business)
    let games = 0;
    for (const it of z.games) if (IMPL[it.kind] && !(it.state.cool && it.state.cool[s.side] > b.tick)) games++;
    sc -= Math.min(12, games * 4);
    // the order of the day: first the carnival on the army's own side of the map, then the contested middle
    // (the Wheel, the bell tower, the boardwalk), with the Big Top last; the enemy's side is left to the enemy
    const zx = z.rect.x + z.rect.w / 2, mid = b.W / 2, own = s.side === 0 ? zx < mid - 18 : zx > mid + 18, far = s.side === 0 ? zx > mid + 18 : zx < mid - 18;
    const open = b.tick > OPEN_AT || ownCleared(b, s.side);
    if (z.n === 12) {
      // the finale is the exception: the Big Top, in the middle, pulls from the start (its opening act is soft),
      // and the more of the carnival lies dead, and the later the day, the harder it pulls
      sc -= 10 + Math.min(70, kills * 6 + Math.max(0, b.tick - 900) / 25);
    } else if (own) sc -= 4;
    else if (far) sc += open ? 10 : 30;
    else if (!open) sc += 25;
  } else {
    sc += load * 0.9;
    if (q.side === 1 - s.side) {
    // the enemy's own banners: his gate is left alone until the carnival round it has been broken
      if (q.gate !== undefined || q.role === 'hq') sc += Math.max(0, 40 - kills * 4);
    }
  }
  if (z) for (const g of C.captives) if (g.side === s.side && g.zone === z.n) sc -= 15;
  return sc;
}

// =====================================================================================================
//  the games
// =====================================================================================================
const IMPL = {};

// ---- 1. the Wheel of Misfortune (an engineer or commander spins it for the whole army) ----
IMPL.wheel = opGame({
  who: isEng, need: 1, work: 20, cool: 170, maxD: 110, radius: 6,
  init(b, it, z, S) { S.angle = 0; S.spin = null; },
  tick(b, it, z, S) { if (S.spin && b.tick < S.spin.until) S.angle = (S.angle + 0.9 * (S.spin.until - b.tick) / 12) % (Math.PI * 2); },
  nodes(b, it) { const s = structs(b, it, 'misfortuneWheel')[0]; return [{ rect: s !== undefined ? rectOf(b.structures[s]) : pt1(it), r: 1, key: 0 }]; },
  done(b, it, z, side) {
    const F = b.carnival.flags, r = b.rng.next();
    const result = r < 0.4 ? 'bottomlessAmmo' : r < 0.75 ? 'bileKegDrop' : 'maggotBrain';
    it.state.spin = { at: b.tick, until: b.tick + 12, side, result };
    if (result === 'bottomlessAmmo') { F.bottomlessAmmo[side] = b.tick + 100; armyBuff(b, side, 'bottomlessAmmo', 100, {}); }
    else if (result === 'bileKegDrop') {
      const p = nearestHeld(b, side, it.x, it.y);
      if (p) addSupply(b, p, side, p.x, p.y, 4, -1);
      addCrate(b, side, Math.round(it.x), Math.round(it.y) + 3, 2);
    } else { F.maggotBrain[side] = b.tick + 40; armyBuff(b, side, 'maggotBrain', 40, { acc: 0.85 }); }
    ev(b, it, side, result);
  },
});

// ---- 1. Guess the Weight of the Bloated Toad (a wager of the side's crates before the battle) ----
IMPL.toadWeight = {
  init(b, it) { it.state.result = null; },
  tick(b, it) {
    pre(b);
    const S = it.state, side = it.side ?? (it.x < b.W / 2 ? 0 : 1);
    if (S.result || b.tick < 3 || !b.cmd) return;
    const hq = hqOf(b, side);
    if (hq && hq.stock >= 3) hq.stock -= 2; // the wager: two crates of the side's starting stores
    const right = b.rng.chance(0.5);
    S.result = right ? 'right' : 'wrong'; S.at = b.tick;
    if (right) {
      const ids = raise(b, side, engineerDef(b, side), 4, it.x + (side ? -3 : 3), it.y, 'engineer', 'toadWeight').map((u) => u.id);
      ev(b, it, side, 'right', { ids });
    } else {
      // the toad bursts: the front ranks next to its pen are splashed
      const hit = [];
      near(b, it.x, it.y, 5, (v) => { if (hit.length < 12 && v.alive && v.side === side && v.aboard < 0 && cheb(v, it.x, it.y) <= 4) { queueHit(b, { id: -1 }, v, Math.min(Math.ceil(v.hp * 0.6), b.rng.int(3, 10)), 1, 'ranged', true, { x: it.x, y: it.y, blast: true }); hit.push(v.id); } });
      b.events.push({ type: 'explode', x: it.x, y: it.y, r: 4 });
      for (const si of structs(b, it, 'bloatedToadPen')) damageStructure(b, si, 9999, null);
      ev(b, it, side, 'wrong', { n: hit.length });
    }
  },
};

// ---- 2. the Gallery of the Damned (a crewed booth; daemons pop up; the conveyor carries off the kidnapped) ----
IMPL.shootingGallery = {
  init(b, it) {
    const S = it.state;
    S.targets = []; S.crew = -1; S.fireAt = -99; S.conveyor = { n: 0, phase: 0 }; S.popped = [0, 0]; S.nextPop = 120; S.nextGrab = 420;
    S.turret = structs(b, it, 'galleryTurret')[0];
    // the pop-up spots: open ground in front of the booth, three to six tiles from the turret
    const t = it.turret || { x: it.x, y: it.y + 4 }, spots = [];
    for (let dy = -6; dy <= -2; dy++) for (let dx = -6; dx <= 6; dx++) {
      const x = t.x + dx, y = t.y + dy, d = Math.max(Math.abs(dx), Math.abs(dy));
      if (d >= 3 && d <= 6 && walkable(b, x, y) && zoneAt(b, x, y) && zoneAt(b, x, y).n === it.zone) spots.push({ x, y });
    }
    for (let k = 0; k < 4 && spots.length; k++) { const s = spots.splice(b.rng.int(0, spots.length - 1), 1)[0]; S.targets.push({ x: s.x, y: s.y, id: -1, up: false }); }
  },
  tick(b, it) {
    pre(b);
    const S = it.state, g = S.turret !== undefined ? gunOf(b, S.turret) : null;
    S.crew = g && !g.destroyed && g.owner !== null && g.crew[g.owner] ? g.owner : -1;
    const fired = g && g.lastFire === b.tick;
    if (fired) S.fireAt = b.tick;
    const grp = b.carnival.captives.find((q) => q.key === `${it.id}:conveyor`);
    S.conveyor.n = grp ? grp.ids.length : 0; S.conveyor.phase = (b.tick % 40) / 40;
    // a stray volley finds a captive on the belt
    if (fired && grp && b.rng.chance(0.15)) {
      const id = grp.ids[b.rng.int(0, grp.ids.length - 1)], u = b.units[id];
      u.hp -= b.rng.int(4, 12);
      if (u.hp <= 0) { grp.ids.splice(grp.ids.indexOf(id), 1); u.captive = null; u.hp = 0; ev(b, it, grp.side, 'strayShot', { ids: [id] }); if (!grp.ids.length) b.carnival.captives.splice(b.carnival.captives.indexOf(grp), 1); }
    }
    for (const t of S.targets) if (t.id >= 0) { const u = b.units[t.id]; if (!u.alive) { t.id = -1; t.up = false; } else if (b.tick >= t.down) { vanish(b, u); ev(b, it, -1, 'duck', { gone: [u.id] }); t.id = -1; t.up = false; } }
    if ((b.tick + (it.seq || 0)) % 10) return;
    const busy = sideNear(b, 0, it.x, it.y, 16) + sideNear(b, 1, it.x, it.y, 16);
    // the daemons pop up while someone is about
    if (b.tick >= S.nextPop && (S.crew >= 0 || busy)) {
      S.nextPop = b.tick + 30;
      let n = 0;
      for (const t of S.targets) {
        if (t.id >= 0 || n >= 2) continue;
        const u = spawnDenizen(b, 'carn_popDaemon', t.x, t.y, { zone: it.zone, item: it.id, leash: 1 });
        if (!u) continue;
        t.id = u.id; t.up = true; t.down = b.tick + 24; n++;
      }
      if (n) ev(b, it, -1, 'popUp', { n });
    }
    // the conveyor: a squad near the booth is dragged onto the belt
    if (b.tick >= S.nextGrab && !grp && busy >= 3) {
      S.nextGrab = b.tick + 320;
      let best = null, bn = 0;
      for (const sq of b.squads) {
        if (sq.side > 1 || sq.alive < 3) continue;
        let k = 0;
        for (const u of squadUnits(b, sq)) if (!u.def.leader && sz(u) === 1 && cheb(u, it.x, it.y) <= 14) k++;
        if (k > bn) { bn = k; best = sq; }
      }
      if (best) {
        const ids = squadUnits(b, best).filter((u) => !u.def.leader && sz(u) === 1 && u.spec !== 'commander' && cheb(u, it.x, it.y) <= 14).slice(0, 6).map((u) => u.id);
        const back = it.back || { x: it.x, y: it.y - 5 };
        const gr = captureSquad(b, ids, { id: `${it.id}:conveyor`, x: back.x, y: back.y }, b.tick + 320);
        if (gr) ev(b, it, gr.side, 'conveyor', { ids: gr.ids });
      }
    }
    // the crew: marksmen and line shooters for the turret
    if (S.turret === undefined || !standing(b, S.turret)) return;
    const tr = rectOf(b.structures[S.turret]);
    for (const side of [0, 1]) {
      const have = onDuty(b, it, side, 'crew').length;
      if (have >= 2 || danger(b, tr.x, tr.y, 6, side) > 2) continue;
      if (!busy && b.tick < 600) continue;
      recruit(b, it, side, 2 - have, isShot, { role: 'crew', kind: 'crew', rect: tr, si: S.turret, until: 300, maxD: 90 });
    }
  },
  onEvent(b, e, it) {
    if (e.type !== 'death') return;
    const u = b.units[e.id];
    if (!u || !u.carn || u.carn.item !== it.id || u.def.id !== 'carn_popDaemon') return;
    const S = it.state, side = S.crew >= 0 ? S.crew : e.by >= 0 && b.units[e.by] ? b.units[e.by].side : -1;
    if (side !== 0 && side !== 1) return;
    S.popped[side]++;
    if (S.popped[side] % 2 === 0) giveTickets(b, side, 1, 'the Gallery of the Damned');
    ev(b, it, side, 'pop', { total: S.popped[side] });
  },
};

// ---- 2. Dunk the Witch-Finder (shoot the target: a captive war-priest drops in as a free medic) ----
IMPL.dunk = {
  init(b, it) { const S = it.state; S.hits = [0, 0]; S.cool = [0, 0]; S.uses = [0, 0]; S.dunkedAt = -99; S.tank = structs(b, it, 'dunkTank')[0]; },
  tick(b, it) {
    pre(b);
    const S = it.state;
    if ((b.tick + (it.seq || 0)) % 10 || S.tank === undefined || !standing(b, S.tank)) return;
    const r = rectOf(b.structures[S.tank]);
    for (const side of [0, 1]) {
      if (S.cool[side] > b.tick || S.uses[side] >= 3) { release(b, it, side); continue; }
      const have = onDuty(b, it, side).length;
      if (have < 2 && danger(b, r.x, r.y, 7, side) <= 1) recruit(b, it, side, 2 - have, (u) => isShot(u) || u.def.role === 'siege', { kind: 'shoot', rect: r, si: S.tank, until: 250, maxD: 90 });
    }
  },
  // a shot at the target (the tank itself is not harmed)
  shot(b, u, it) {
    const S = it.state, side = u.side;
    if (S.cool[side] > b.tick || !b.rng.chance(0.4)) return;
    if (++S.hits[side] < 3) return;
    S.hits[side] = 0; S.cool[side] = b.tick + 300; S.uses[side]++; S.dunkedAt = b.tick;
    const t = b.structures[S.tank];
    const ids = raise(b, side, medicDef(b, side), 1, t.x + 1, t.y + t.h + 1, 'medic', 'dunk').map((v) => v.id);
    ev(b, it, side, 'dunked', { ids });
    release(b, it, side);
  },
};

// ---- 3. Mystery-Meat Roulette (raiders loot the food stalls) ----
IMPL.mysteryMeat = opGame({
  who: isRaider, need: 1, work: 10, cool: 120, nodeCool: 260, maxD: 100, radius: 6,
  nodes(b, it) { return (it.stalls || []).map((s, k) => ({ rect: { x: s.x, y: s.y, w: 2, h: 1 }, r: 1, key: k })); },
  done(b, it, z, side) {
    const r = b.rng.next();
    if (r < 0.4) { armyBuff(b, side, 'trollTripe', 120, { regen: 2 }); ev(b, it, side, 'trollTripe'); return; }
    if (r < 0.75) { armyBuff(b, side, 'fireGizzard', 120, { dmg: 1.12 }); ev(b, it, side, 'fireGizzard'); return; }
    // Gut-Burster Spawns, on top of the side's own supply train
    const wag = b.structures.find((s) => !s.destroyed && s.type === 'carnSupplyWagon' && s.side === side), at = wag || hqOf(b, side) || it;
    const ids = [];
    ids.push(...spawnFoes(b, it, 'carn_gutBurster', 2, at.x, at.y + 2, side));
    ev(b, it, side, 'gutBursters', { ids, at: { x: at.x, y: at.y } });
  },
});

// ---- 3. the Sausage-Link Lasso (engineers hook rum barrels out of the vats: shot for the shooters) ----
IMPL.lasso = opGame({
  who: isEng, need: 1, work: 20, cool: 140, nodeCool: 200, maxD: 100, radius: 6,
  nodes(b, it) { return (it.vats || []).map((v, k) => ({ rect: { x: v.x, y: v.y, w: v.w || 2, h: v.h || 2 }, r: 1, key: k })); },
  done(b, it, z, side) {
    let n = 0;
    for (const u of b.units) if (u.alive && u.side === side && u.ammo !== undefined && u.ammo < 40) { u.ammo = Math.min(40, u.ammo + 20); n++; }
    const p = nearestHeld(b, side, it.x, it.y);
    if (p) addSupply(b, p, side, p.x, p.y, 2, -1);
    ev(b, it, side, 'rumBarrels', { n });
  },
});

// ---- 4. Zoltan's Moldering Tent (take the tent: a fortune for the side) ----
IMPL.fortuneTent = opGame({
  who: isAny, need: 3, work: 20, cool: 320, maxD: 90, radius: 6,
  nodes(b, it) { return [{ rect: it.tent || pt1(it), r: 2, key: 0 }]; },
  done(b, it, z, side, ops) {
    const r = b.rng.next();
    if (r < 0.4) {
      // Fated Blessing: a squad of the side fights as veterans for the rest of the day
      const sqs = b.squads.filter((s) => s.side === side && s.alive >= 3 && s.role !== 'air');
      const sq = sqs.length ? sqs[b.rng.int(0, sqs.length - 1)] : null;
      const ids = sq ? squadUnits(b, sq).map((u) => { unitBuff(b, u, 'fatedBlessing', 900, { dmg: 1.2, acc: 1.1, def: 0.88 }); return u.id; }) : [];
      ev(b, it, side, 'fatedBlessing', { ids });
    } else if (r < 0.72) {
      // Tarot Ambush: elite rot-spawn behind the side's artillery
      const gun = b.units.find((u) => u.alive && u.side === side && (u.def.role === 'artillery' || u.spec === 'marksman') && u.x >= 0) || hqOf(b, side) || it;
      const ids = [];
      ids.push(...spawnFoes(b, it, 'carn_rotSpawn', 2, gun.x + (side ? 3 : -3), gun.y, side));
      ev(b, it, side, 'tarotAmbush', { ids });
    } else {
      // Allegiance Scramble: a squad or two of each army fight for the other for 30 s
      const m = M(b); m.turned ||= [];
      const ids = [];
      for (const s of [0, 1]) {
        const sqs = b.squads.filter((q) => q.side === s && q.alive >= 2 && q.alive <= 8 && q.role !== 'air' && q.role !== 'siege').sort((a, c) => Math.hypot(a.cx - it.x, a.cy - it.y) - Math.hypot(c.cx - it.x, c.cy - it.y));
        for (const q of sqs.slice(0, 1 + b.rng.int(0, 1))) for (const u of squadUnits(b, q)) {
          if (u.def.leader || u.spec === 'commander' || u.aboard >= 0 || u.def.fly || onErrand(u)) continue;
          u.turned = { side: s, until: b.tick + 50 }; u.side = 2; u.foes = [s === 0, s === 1];
          u.carn = { zone: it.zone, item: it.id, post: { x: u.x, y: u.y }, leash: 10, roam: false, boss: false };
          m.turned.push(u.id); ids.push(u.id);
        }
      }
      ev(b, it, side, 'allegiance', { ids });
    }
    void ops;
  },
  unit(b, u) { return u.turned ? turnedFight(b, u) : false; },
});

// ---- 4. Spot the Human (before the battle: the hidden spy is found, an enemy line squad changes sides) ----
//      and the freakshow's pavilions, where a squad lost in the maze is shut in a booth for the raiders to free
IMPL.spotTheSpy = {
  init(b, it) { const S = it.state; S.done = false; S.nextGrab = 500; },
  tick(b, it) {
    pre(b);
    const S = it.state;
    if (!S.done && b.tick >= 4 && b.cmd) {
      S.done = true;
      for (const side of [0, 1]) {
        const scouts = b.units.filter((u) => u.alive && u.side === side && u.spec === 'scout').length;
        if (!b.rng.chance(Math.min(0.7, 0.45 + 0.05 * scouts))) { ev(b, it, side, 'noSpy'); continue; }
        const foe = 1 - side;
        // a squad of the enemy's line foot (its specialists stay where they are)
        const lineFoot = (u) => u.spec === 'line' && !u.def.fly && sz(u) === 1 && u.def.style === 'melee' && !u.def.leader;
        const sqs = b.squads.filter((q) => q.side === foe && squadUnits(b, q).filter(lineFoot).length >= 3);
        if (!sqs.length) { ev(b, it, side, 'noSpy'); continue; }
        const sq = sqs[b.rng.int(0, sqs.length - 1)], gone = squadUnits(b, sq).filter(lineFoot).slice(0, 8);
        for (const u of gone) { vanish(b, u); u.defected = true; }
        const hq = hqOf(b, side) || { x: side ? b.W - 12 : 12, y: b.H / 2 };
        const ids = raise(b, side, b.getDef('militia') || engineerDef(b, side), gone.length, hq.x + (side ? -4 : 4), hq.y + 4, 'line', 'spotTheSpy').map((u) => u.id);
        ev(b, it, side, 'spyFound', { gone: gone.map((u) => u.id), ids, from: foe });
      }
    }
    if ((b.tick + (it.seq || 0)) % 10 || b.tick < S.nextGrab || !(it.pavilions || []).length) return;
    // a pavilion takes a squad wandering in the maze
    if (b.carnival.captives.some((g) => g.key.startsWith(`${it.id}:p`))) return;
    S.nextGrab = b.tick + 240;
    let best = null, bn = 0;
    for (const sq of b.squads) {
      if (sq.side > 1 || sq.alive < 3) continue;
      let k = 0;
      for (const u of squadUnits(b, sq)) { const z = zoneAt(b, u.x, u.y); if (z && z.n === it.zone && !u.def.leader && sz(u) === 1) k++; }
      if (k > bn) { bn = k; best = sq; }
    }
    if (!best || bn < 3) return;
    const k = b.rng.int(0, it.pavilions.length - 1), pv = it.pavilions[k];
    const ids = squadUnits(b, best).filter((u) => { const z = zoneAt(b, u.x, u.y); return z && z.n === it.zone && !u.def.leader && u.spec !== 'commander' && sz(u) === 1; }).slice(0, 5).map((u) => u.id);
    const front = freeTileNear(b, pv.x + 1, pv.y + pv.h, 1, -1) || [pv.x + 1, pv.y + pv.h];
    const gr = captureSquad(b, ids, { id: `${it.id}:p${k}`, x: front[0], y: front[1] }, b.tick + 320);
    if (gr) ev(b, it, gr.side, 'pavilion', { ids: gr.ids, at: { x: front[0], y: front[1] } });
  },
};

// ---- 5. Distill the Pox-Schnapps (hold the still with an engineer: the map floods with ale that burns) ----
IMPL.schnapps = opGame({
  who: isEng, need: 1, work: 75, cool: 700, decay: 5, maxD: 110, radius: 6, until: 600,
  init(b, it, z, S) { S.work = 75; S.floodUntil = -1; S.floodSide = -1; S.lit = {}; },
  ready(b) { return !b.carnival.flags.aleFlood; },
  nodes(b, it) { const s = it.still || pt1(it); return [{ rect: { x: s.x, y: s.y, w: s.w || 3, h: s.h || 3 }, r: 1, key: 0 }]; },
  done(b, it, z, side) {
    const S = it.state;
    S.floodUntil = b.tick + 300; S.floodSide = side;
    b.carnival.flags.aleFlood = { side, until: b.tick + 300 };
    armyBuff(b, side, 'poxSchnapps', 300, {});
    ev(b, it, side, 'flood', { until: S.floodUntil });
  },
});
// while the ale lies on the ground, the flooding side's fire, artillery and guns set whole enemy squads alight
const FIRE = new Set(['fire', 'flame', 'bomb', 'firebomb', 'napalm', 'magma', 'ember', 'burn']);
IMPL.schnapps.onEvent = function (b, e, it) {
  const fl = b.carnival.flags.aleFlood;
  if (!fl || (e.type !== 'attack' && e.type !== 'gunFire')) return;
  let tx, ty;
  if (e.type === 'gunFire') { const g = b.guns[e.gun]; if (!g || g.owner !== fl.side) return; tx = Math.round(e.x1); ty = Math.round(e.y1); }
  else {
    const u = b.units[e.from], t = b.units[e.to];
    if (!u || !t || u.side !== fl.side || u.def.style === 'melee' || !(FIRE.has(u.def.projectile) || u.def.role === 'artillery' || u.def.role === 'siege')) return;
    tx = t.x; ty = t.y;
  }
  const S = it.state, foe = 1 - fl.side;
  let tgt = null;
  near(b, tx, ty, 2, (v) => { if (!tgt && v.alive && v.side === foe && v.aboard < 0 && cheb(v, tx, ty) <= 1) tgt = v; });
  if (!tgt) return;
  const sq = b.squads[tgt.squad];
  if (!sq || (S.lit[sq.id] || -99) + 25 > b.tick) return;
  S.lit[sq.id] = b.tick;
  let n = 0;
  for (const v of squadUnits(b, sq)) if (v.aboard < 0 && cheb(v, tx, ty) <= 4) { queueHit(b, { id: -1 }, v, b.rng.int(2, 7), 1, 'ranged', true, { x: tx, y: ty, blast: true }); n++; }
  if (n) ev(b, it, fl.side, 'ignite', { n, x: tx, y: ty });
};

// ---- 5. Keg-Stand Endurance (frontline foot at the taps: berserk, deaf to the commander's rally) ----
IMPL.kegStand = opGame({
  who: isFront, need: 4, instant: true, cool: 220, maxD: 70, radius: 6, until: 200,
  nodes(b, it) { return (it.taps || [{ x: it.x, y: it.y }]).map((t, k) => ({ rect: { x: t.x, y: t.y, w: 2, h: 1 }, r: 1, key: k })); },
  done(b, it, z, side, ops) {
    for (const u of ops) {
      unitBuff(b, u, 'kegStand', 150, { dmg: 1.5, def: 1.15 });
      u.berserk = b.tick + 150;
      const sq = b.squads[u.squad];
      if (sq) sq.steadyUntil = Math.max(sq.steadyUntil || 0, b.tick + 150); // no cohesion, no rally: they will not break
    }
    const S = it.state;
    if ((S.saidAt || -99) + 60 < b.tick) { S.saidAt = b.tick; ev(b, it, side, 'berserk', { ids: ops.map((u) => u.id) }); } else stat(b, 'kegStand:berserk+');
  },
});

// ---- 6. Cirque du Contagion (acrobats on spider-silk ropes: shoot the anchors, or they dive on the support) ----
IMPL.acrobats = {
  init(b, it) { const S = it.state; S.ropes = structs(b, it, 'riggingAnchor').map((si) => ({ si, cut: false })); S.troupe = []; S.next = 300; S.cutAt = -99; },
  tick(b, it) {
    pre(b);
    const S = it.state;
    S.troupe = S.troupe.filter((id) => b.units[id].alive);
    // a rope shot through: those on it crash into the mud
    for (const r of S.ropes) if (!r.cut && !standing(b, r.si)) {
      r.cut = true; S.cutAt = b.tick;
      const by = lastBreaker(b, it, r.si);
      let n = 0;
      for (const id of S.troupe) { const u = b.units[id]; if (u.acro === r.si || S.ropes.every((q) => q.cut)) { damage(b, u, Math.ceil(u.hp * 0.6), null, 'fall'); u.landedUntil = b.tick + 40; n++; } }
      if (by === 0 || by === 1) giveTickets(b, by, 1, 'cut the acrobats\' rope');
      ev(b, it, by, 'ropeCut', { n });
    }
    if ((b.tick + (it.seq || 0)) % 10) return;
    const live = S.ropes.filter((r) => !r.cut);
    if (!live.length) { for (const s of [0, 1]) release(b, it, s); return; }
    const busy = sideNear(b, 0, it.x, it.y, 24) + sideNear(b, 1, it.x, it.y, 24);
    if (b.tick >= S.next && S.troupe.length < 2 && busy) {
      S.next = b.tick + 260;
      const r = live[b.rng.int(0, live.length - 1)], s = b.structures[r.si];
      for (let k = 0; k < 3; k++) { const u = spawnDenizen(b, 'carn_acrobat', s.x, s.y, { zone: it.zone, item: it.id, roam: true }); if (u) { u.acro = r.si; S.troupe.push(u.id); } }
      ev(b, it, -1, 'swingOut', { ids: S.troupe.slice() });
    }
    // shooters for the ropes, while the troupe is out or anyone is near
    for (const side of [0, 1]) {
      const have = onDuty(b, it, side).length;
      if (have >= 2 || (!S.troupe.length && sideNear(b, side, it.x, it.y, 30) < 4)) continue;
      const r = live.slice().sort((a, c) => Math.hypot(b.structures[a.si].x - it.x, b.structures[a.si].y - it.y) - Math.hypot(b.structures[c.si].x - it.x, b.structures[c.si].y - it.y))[0];
      recruit(b, it, side, 2 - have, isShot, { kind: 'shoot', rect: rectOf(b.structures[r.si]), si: r.si, until: 250, maxD: 80 });
    }
  },
  shot(b, u, it, d) {
    if (!b.rng.chance(0.55)) return;
    it.state.hitBy = it.state.hitBy || {};
    it.state.hitBy[d.si] = u.side;
    damageStructure(b, d.si, b.rng.int(20, 40), u);
  },
  // the acrobats swing down on the medics, engineers and shooters behind the line
  unit(b, u, it) {
    if (u.acro === undefined) return false;
    if (u.landedUntil > b.tick) return true;
    let prey = null, pd = Infinity;
    near(b, u.x, u.y, 30, (v) => {
      if (!v.alive || v.aboard >= 0 || !hostile(u, v) || v.def.fly) return;
      const soft = v.spec === 'medic' || v.spec === 'engineer' || v.def.role === 'artillery' || v.def.role === 'support';
      const d = Math.hypot(v.x - u.x, v.y - u.y) + (soft ? 0 : 14);
      if (d < pd) { pd = d; prey = v; }
    });
    if (!prey) { const s = b.structures[u.acro]; if (s && cheb(u, s.x, s.y) > 4) stepAir(b, u, s); return true; }
    if (unitDist(u, prey) <= 1) { u.face = Math.atan2(prey.y - u.y, prey.x - u.x); if (u.cd <= 0) attack(b, u, prey); return true; }
    stepAir(b, u, prey);
    return true;
  },
};
function lastBreaker(b, it, si) { const h = it.state.hitBy; return h && h[si] !== undefined ? h[si] : -1; }

// ---- 6. the Greased Mite Catch (raiders chase loose mites in the pens: Rancid Tickets) ----
IMPL.miteCatch = {
  init(b, it) { const S = it.state; S.mites = []; S.caught = [0, 0]; S.next = 0; },
  tick(b, it) {
    pre(b);
    const S = it.state, pens = it.pens || [];
    S.mites = S.mites.filter((id) => b.units[id].alive);
    if ((b.tick + (it.seq || 0)) % 10) return;
    if (b.tick >= S.next) {
      S.next = b.tick + 60;
      pens.forEach((p, k) => {
        const n = S.mites.filter((id) => b.units[id].pen === k).length;
        if (n >= 4) return;
        const u = spawnDenizen(b, 'carn_mite', p.x + b.rng.int(0, p.w - 1), p.y + b.rng.int(0, p.h - 1), { zone: zoneAt(b, p.x, p.y)?.n ?? it.zone, item: it.id, foes: [false, false], leash: 3 });
        if (u) { u.pen = k; S.mites.push(u.id); }
      });
    }
    for (const side of [0, 1]) {
      if (S.caught[side] >= 24) { release(b, it, side); continue; }
      const have = onDuty(b, it, side).length;
      if (have >= 2 || !S.mites.length) continue;
      const p = pens[0] ? pens.slice().sort((a, c) => Math.hypot(a.x - (side ? b.W : 0), a.y - b.H / 2) - Math.hypot(c.x - (side ? b.W : 0), c.y - b.H / 2))[0] : pt1(it);
      if (danger(b, p.x + p.w / 2, p.y + p.h / 2, 6, side) > 1) continue;
      recruit(b, it, side, 2 - have, isRaider, { kind: 'catch', rect: { x: p.x, y: p.y, w: p.w, h: p.h }, until: 300, maxD: 110 });
    }
  },
  quarry(b, it, u) {
    let best = null, bd = Infinity;
    for (const id of it.state.mites) { const v = b.units[id]; if (!v.alive) continue; const d = Math.hypot(v.x - u.x, v.y - u.y); if (d < bd) { bd = d; best = v; } }
    return best;
  },
  // caught: the mite is bagged, a Rancid Ticket paid
  work(b, u, it, d, t) {
    if (!t || !t.alive) return;
    const S = it.state;
    vanish(b, t);
    b.events.push({ type: 'death', id: t.id, by: u.id, style: 'melee', caught: true });
    S.caught[u.side]++;
    giveTickets(b, u.side, 1, 'caught a greased mite');
    ev(b, it, u.side, 'caught', { total: S.caught[u.side] });
    d.tgt = undefined;
    if (S.caught[u.side] >= 24) endDuty(b, u);
  },
  // the mites skitter about their pen, away from whoever is after them
  unit(b, u, it) {
    const p = (it.pens || [])[u.pen];
    if (!p || (b.tick + u.id) % 3) return true;
    let fx = 0, fy = 0;
    near(b, u.x, u.y, 3, (v) => { if (v.alive && v.side < 2) { fx += u.x - v.x; fy += u.y - v.y; } });
    const opts = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];
    let best = null, bs = -Infinity;
    for (const [dx, dy] of opts) {
      const x = u.x + dx, y = u.y + dy;
      if (x < p.x - 1 || y < p.y - 1 || x > p.x + p.w || y > p.y + p.h || !walkable(b, x, y) || b.occ[y * b.W + x]) continue;
      const s = dx * fx + dy * fy + b.rng.next() * 2;
      if (s > bs) { bs = s; best = [x, y]; }
    }
    if (best) { occupy(b, u, 0); u.face = Math.atan2(best[1] - u.y, best[0] - u.x); u.x = best[0]; u.y = best[1]; u.moved++; occupy(b, u, 1); }
    return true;
  },
};

// ---- 7. Pull the Strings (take the stage controls: enemy line squads march into their own traps) ----
IMPL.pullStrings = opGame({
  who: isAny, need: 3, work: 25, cool: 320, maxD: 90, radius: 6,
  nodes(b, it) { const s = structs(b, it, 'stageControls')[0]; return [{ rect: s !== undefined ? rectOf(b.structures[s]) : pt1(it), r: 2, key: 0 }]; },
  done(b, it, z, side) {
    const foe = 1 - side, mark = nearestHeld(b, side, it.x, it.y) || hqOf(b, side);
    if (!mark) return;
    const sqs = b.squads.filter((q) => q.side === foe && q.alive >= 3 && q.role !== 'air' && q.role !== 'siege' && q.role !== 'support').sort((a, c) => Math.hypot(a.cx - mark.x, a.cy - mark.y) - Math.hypot(c.cx - mark.x, c.cy - mark.y)).slice(0, 3);
    const ids = [];
    for (const q of sqs) for (const u of squadUnits(b, q)) {
      if (u.def.leader || u.aboard >= 0 || u.def.fly || (onErrand(u) && !u.cgame)) continue;
      if (u.cgame) endDuty(b, u);
      u.cgame = { it: it.id, role: 'puppet', kind: 'puppet', rect: { x: mark.x - 1, y: mark.y - 1, w: 3, h: 3 }, r: 2, until: b.tick + 50, since: b.tick, at: null };
      M(b).duty.add(u.id); ids.push(u.id);
    }
    ev(b, it, side, 'puppets', { ids, foe, to: { x: mark.x, y: mark.y } });
  },
});

// ---- 7. the Ventriloquist's Dummy Duel (a dummy makes for a commander: if it reaches him, his banner is hijacked) ----
IMPL.dummyDuel = {
  init(b, it) { const S = it.state; S.dummy = -1; S.target = -1; S.next = 360; S.turn = 0; },
  tick(b, it) {
    pre(b);
    const S = it.state;
    if (S.dummy >= 0 && !b.units[S.dummy].alive) S.dummy = -1;
    if ((b.tick + (it.seq || 0)) % 10 || S.dummy >= 0 || b.tick < S.next) return;
    S.next = b.tick + 240;
    const side = S.turn++ % 2;
    const cmd = commanderOf(b, side, it.x, it.y);
    if (!cmd || Math.hypot(cmd.x - it.x, cmd.y - it.y) > 110) return;
    const box = (it.boxes || [])[b.rng.int(0, Math.max(0, (it.boxes || []).length - 1))] || it;
    const u = spawnDenizen(b, 'carn_dummy', box.x, box.y + 2, { zone: it.zone, item: it.id, foes: [side === 0, side === 1], leash: 200 });
    if (!u) return;
    u.dummyFor = side; S.dummy = u.id; S.target = side;
    ev(b, it, side, 'dummyOut', { id: u.id });
  },
  unit(b, u, it) {
    if (u.dummyFor === undefined) return false;
    const side = u.dummyFor, cmd = commanderOf(b, side, u.x, u.y);
    if (!cmd) { vanish(b, u); ev(b, it, side, 'dummyGone', { gone: [u.id] }); return true; }
    if (unitDist(u, cmd) <= 1) {
      // the banner is his: the side's broken squads will run the wrong way for a while
      b.carnival.flags.hijack[side] = b.tick + 60;
      vanish(b, u);
      ev(b, it, side, 'hijack', { gone: [u.id], commander: cmd.id });
      return true;
    }
    const foe = nearestEnemyDist(b, u, 1);
    if (foe.t && foe.d <= 1 && foe.t !== cmd) { if (u.cd <= 0) attack(b, u, foe.t); return true; }
    const f = field(b, `cgD:${cmd.id}:${cmd.x >> 2},${cmd.y >> 2}`, 8, () => [cmd.y * b.W + cmd.x]);
    if (f && f[u.y * b.W + u.x] < INF) walk(b, u, f, 1, 1);
    return true;
  },
  onEvent(b, e, it) {
    if (e.type !== 'death' || e.id !== it.state.dummy) return;
    const by = e.by >= 0 && b.units[e.by] ? b.units[e.by].side : -1;
    ev(b, it, it.state.target, 'dummyDown', { by });
    it.state.dummy = -1;
  },
};
function commanderOf(b, side, x, y) {
  let best = null, bd = Infinity;
  for (const id of b.cmd ? b.cmd.commanders[side] : []) { const u = b.units[id]; if (!u || !u.alive || u.aboard >= 0 || u.x < 0) continue; const d = Math.hypot(u.x - x, u.y - y) + (u.def.leader ? 30 : 0); if (d < bd) { bd = d; best = u; } }
  return best;
}

// ---- 8. Groom the Bog-Beast (fed a crate it fights for you; starved, it rampages through both armies) ----
IMPL.groomBeast = opGame({
  who: (u) => isEng(u) || isAny(u), need: 1, work: 15, cool: 200, max: 3, maxD: 100, radius: 5, brave: 3,
  init(b, it, z, S) { S.beast = -1; S.mood = 'gone'; S.next = 0; S.raised = 0; },
  tick(b, it, z, S) {
    const u = S.beast >= 0 ? b.units[S.beast] : null;
    if (u && !u.alive && S.mood !== 'gone') { S.mood = 'gone'; S.next = b.tick + 500; }
    if (S.mood === 'gone' && b.tick >= S.next && S.raised < 3) {
      const p = it.pen || pt1(it);
      const v = spawnDenizen(b, 'carn_bogBeast', p.x + (p.w >> 1), p.y + (p.h >> 1), { zone: it.zone, item: it.id, foes: [false, false], leash: 4 });
      if (v) { S.beast = v.id; S.mood = 'penned'; S.hungryAt = b.tick + 1300; S.raised++; }
      else S.next = b.tick + 200;
    }
    if (S.mood === 'penned' && b.tick >= S.hungryAt && u && u.alive) {
      // starved: it breaks out and goes for anyone
      S.mood = 'rampage'; u.foes = [true, true]; u.carn.roam = true;
      ev(b, it, -1, 'rampage', { id: u.id });
    }
  },
  ready(b, it, z, side) {
    if (it.state.mood !== 'penned') return false;
    const p = nearestHeld(b, side, it.x, it.y);
    return (p && p.stock >= 3) || b.carnival.tickets[side] >= 3;
  },
  nodes(b, it) { const t = it.trough || pt1(it); return [{ rect: { x: t.x, y: t.y, w: 2, h: 1 }, r: 1, key: 0 }]; },
  done(b, it, z, side) {
    const S = it.state, u = b.units[S.beast];
    if (!u || !u.alive || S.mood !== 'penned') return;
    // the feed: a crate of the side's stores, or the tickets for one
    const p = nearestHeld(b, side, it.x, it.y);
    if (p && p.stock >= 3) p.stock -= 1; else giveTickets(b, side, -3, 'a crate for the bog-beast');
    u.side = side; u.foes = undefined; u.carn = null; u.spec = 'line'; u.rank = 0;
    if (b.sides[side]) b.sides[side].initial++;
    const sq = addSquad(b, [u]), home = nearestHeld(b, side, u.x, u.y);
    if (sq) { sq.role = 'frontline'; if (home) sq.front = { kind: 'guard', point: home.id }; }
    S.mood = 'groomed';
    ev(b, it, side, 'groomed', { id: u.id });
  },
  unit(b, u, it) {
    // penned: it shambles round its pen, harming nobody
    if (it.state.mood !== 'penned') return false;
    const p = it.pen;
    if (p && (b.tick + u.id) % 6 === 0) {
      const x = u.x + b.rng.int(-1, 1), y = u.y + b.rng.int(-1, 1);
      if (x >= p.x && y >= p.y && x + sz(u) <= p.x + p.w && y + sz(u) <= p.y + p.h && b.rng.chance(0.5)) {
        let ok = true;
        for (let yy = y; yy < y + sz(u) && ok; yy++) for (let xx = x; xx < x + sz(u); xx++) { const o = b.occ[yy * b.W + xx]; if (!walkable(b, xx, yy) || (o && o - 1 !== u.id)) { ok = false; break; } }
        if (ok) { occupy(b, u, 0); u.x = x; u.y = y; u.moved++; occupy(b, u, 1); }
      }
    }
    return true;
  },
});

// ---- 8. Milk the Plague-Toad (medics at the pens: poison-coated weapons for their squads) ----
IMPL.milkToad = opGame({
  who: isMedic, need: 1, work: 15, cool: 120, nodeCool: 180, maxD: 100, radius: 5,
  nodes(b, it) { return (it.pens || []).map((p, k) => ({ rect: { x: p.x, y: p.y, w: p.w || 3, h: p.h || 2 }, r: 1, key: k })); },
  done(b, it, z, side, ops) {
    const ids = [];
    for (const m of ops) {
      const sq = b.squads[m.ward] || b.squads[m.squad];
      const list = sq ? squadUnits(b, sq) : [];
      list.push(m);
      for (const u of list) if (!ids.includes(u.id)) { unitBuff(b, u, 'toadVenom', 220, { dmg: 1.25 }); ids.push(u.id); }
    }
    ev(b, it, side, 'venom', { ids });
  },
});

// ---- 9. Leech-Craft (medics stationed at the wagons: heal charges come back twice as fast; fallen sergeants rise) ----
IMPL.leechCraft = {
  init(b, it) { const S = it.state; S.revived = [0, 0]; S.next = [0, 0]; S.wagons = it.wagons || [pt1(it)]; },
  tick(b, it) {
    pre(b);
    const S = it.state;
    if ((b.tick + (it.seq || 0)) % 10) return;
    for (const side of [0, 1]) {
      const here = onDuty(b, it, side).filter((u) => u.cgame.at !== null);
      for (const m of here) m.heals = Math.max(0, (m.heals || 0) - 2);
      // a fallen sergeant or captain of the side is brought back at the wagons
      if (here.length && b.tick >= S.next[side] && S.revived[side] < 8) {
        S.next[side] = b.tick + 100;
        const dead = b.units.filter((u) => !u.alive && u.side === side && u.rank >= 2 && !u.def.leader && !u.captive && !u.down && !u.def.fly && sz(u) === 1 && u.x >= 0 && u.hp <= 0 && !u.def.boss && !u.defected && (u.lives || 0) < 2);
        if (dead.length) {
          const u = dead[dead.length - 1], w = S.wagons[b.rng.int(0, S.wagons.length - 1)];
          const spot = freeTileNear(b, w.x + 1, w.y + 2, 1, side);
          if (spot) {
            reviveUnit(b, u, spot[0], spot[1], 0.6);
            const sq = addSquad(b, [u]), home = nearestHeld(b, side, u.x, u.y);
            if (sq && home) sq.front = { kind: 'guard', point: home.id };
            S.revived[side]++;
            ev(b, it, side, 'revived', { ids: [u.id] });
          }
        }
      }
      const have = onDuty(b, it, side).length;
      if (have >= 2) continue;
      const w = S.wagons[side ? S.wagons.length - 1 : 0] || pt1(it);
      if (danger(b, w.x, w.y, 6, side) > 1) continue;
      recruit(b, it, side, 2 - have, isMedic, { kind: 'go', rect: { x: w.x, y: w.y, w: w.w || 3, h: w.h || 1 }, r: 2, until: 400, maxD: 100 });
    }
  },
  work() {},
};

// ---- 9. Candied Grub Tasting (frontline troops float over mud and barricades for a while) ----
IMPL.candiedGrub = opGame({
  who: isFront, need: 4, instant: true, cool: 220, maxD: 80, radius: 5, until: 200,
  nodes(b, it) { const s = structs(b, it, 'candiedGrubStall')[0]; return [{ rect: s !== undefined ? rectOf(b.structures[s]) : pt1(it), r: 1, key: 0 }]; },
  done(b, it, z, side, ops) {
    for (const u of ops) { unitBuff(b, u, 'candiedGrub', 250, { speed: 1.3 }); u.hover = b.tick + 250; }
    const S = it.state;
    if ((S.saidAt || -99) + 60 < b.tick) { S.saidAt = b.tick; ev(b, it, side, 'hover', { ids: ops.map((u) => u.id) }); } else stat(b, 'candiedGrub:hover+');
  },
});

// ---- 10. the Goldfish Toss of the Abyss (rings at the bowls: familiars, crabs, or the deep bowl takes a squad) ----
IMPL.goldfishToss = opGame({
  who: isAny, need: 2, work: 10, cool: 220, maxD: 100, radius: 6,
  init(b, it, z, S) {
    S.bowl = null; S.glass = null;
    const deep = (it.bowls || []).find((q) => q.kind === 'deep');
    S.deepSi = structs(b, it, 'goldfishBowl').find((si) => b.structures[si].bowl === 'deep' || (deep && b.structures[si].x === deep.x && b.structures[si].y === deep.y));
  },
  tick(b, it, z, S) {
    const grp = b.carnival.captives.find((g) => g.key === `${it.id}:deep`);
    if (!grp) S.glass = null;
  },
  ready(b, it) { return !b.carnival.captives.some((g) => g.key === `${it.id}:deep`); },
  nodes(b, it) {
    const bw = (it.bowls || []).filter((q) => q.kind !== 'deep');
    if (!bw.length) return [{ rect: pt1(it), r: 2, key: 0 }];
    const x0 = Math.min(...bw.map((q) => q.x)), x1 = Math.max(...bw.map((q) => q.x + q.w)), y0 = Math.min(...bw.map((q) => q.y)), y1 = Math.max(...bw.map((q) => q.y + q.h));
    return [{ rect: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, r: 2, key: 0 }];
  },
  done(b, it, z, side, ops) {
    const S = it.state, r = b.rng.next();
    if (r < 0.45) {
      S.bowl = { kind: 'small', at: b.tick };
      armyBuff(b, side, 'poxFins', 300, { speed: 1.08 });
      ev(b, it, side, 'small');
    } else if (r < 0.75) {
      S.bowl = { kind: 'cracked', at: b.tick };
      // Bog-Crabs, behind the side's own guards
      const home = nearestHeld(b, side, it.x, it.y) || hqOf(b, side) || it, ids = [];
      ids.push(...spawnFoes(b, it, 'carn_bogCrab', 3, home.x + (side ? 3 : -3), home.y, side));
      ev(b, it, side, 'cracked', { ids });
    } else {
      S.bowl = { kind: 'deep', at: b.tick };
      // the Abyssal Maw-Fish: the thrower's squad is dragged into the giant fishbowl; smash the glass before they drown
      const sq = b.squads[ops[0].squad];
      const ids = sq ? squadUnits(b, sq).filter((u) => !u.def.leader && u.spec !== 'commander' && cheb(u, it.x, it.y) <= 20).slice(0, 8).map((u) => u.id) : ops.map((u) => u.id);
      for (const id of ids) if (b.units[id].cgame) endDuty(b, b.units[id]);
      const bowl = S.deepSi !== undefined ? b.structures[S.deepSi] : null;
      const g = captureSquad(b, ids, { id: `${it.id}:deep`, x: bowl ? bowl.x + 1 : it.x, y: bowl ? bowl.y + 1 : it.y }, b.tick + 170);
      if (g) { S.glass = { hp: 240, max: 240 }; ev(b, it, side, 'deep', { ids: g.ids }); }
    }
  },
});
// the deep bowl's glass, under fire from the captives' friends
IMPL.goldfishToss.shot = function (b, u, it) {
  const S = it.state, g = b.carnival.captives.find((q) => q.key === `${it.id}:deep`);
  if (!g || !S.glass || g.side !== u.side) { endDuty(b, u); return; }
  if (!b.rng.chance(0.6)) return;
  S.glass.hp -= Math.round(b.rng.int(8, 20) * (u.def.role === 'siege' ? 3 : u.def.role === 'artillery' ? 1.5 : 1));
  if (S.glass.hp > 0) return;
  S.glass = null;
  const ids = freeCaptives(b, `${it.id}:deep`, u.side);
  ev(b, it, u.side, 'glassSmashed', { ids });
  for (const v of onDuty(b, it, u.side)) if (/^rescue/.test(v.cgame.role)) endDuty(b, v);
};

// ---- 10. Harpoon the Bloated Whale (crewed harpoon guns snipe the leviathans before they crush the piers) ----
IMPL.harpoonWhale = {
  init(b, it) { const S = it.state; S.whale = -1; S.next = 450; S.guns = structs(b, it, 'harpoonGun'); S.surfacedAt = -99; S.harpooned = [0, 0]; },
  tick(b, it) {
    pre(b);
    const S = it.state;
    if ((b.tick + (it.seq || 0)) % 10) return;
    const whale = S.whale >= 0 ? b.units[S.whale] : null;
    if (whale && !whale.alive) S.whale = -1;
    const busy = sideNear(b, 0, it.x, it.y, 26) + sideNear(b, 1, it.x, it.y, 26);
    if (S.whale < 0 && b.tick >= S.next && busy) {
      S.next = b.tick + 350;
      const ends = piersOf(b).map((si) => b.structures[si]).filter((s) => !s.destroyed);
      for (let tries = 0; tries < 4 && ends.length && S.whale < 0; tries++) {
        const s = ends[b.rng.int(0, ends.length - 1)];
        const u = spawnDenizen(b, 'carn_leviathan', s.x + (s.w >> 1), s.y + (s.h >> 1), { zone: it.zone, item: it.id, leash: 14 });
        if (u) { u.whale = true; S.whale = u.id; S.surfacedAt = b.tick; ev(b, it, -1, 'surface', { id: u.id }); }
      }
    }
    // crews for the guns while there is anyone about
    for (const side of [0, 1]) for (const si of S.guns) {
      if (!standing(b, si)) continue;
      const g = gunOf(b, si);
      if (!g || g.destroyed) continue;
      const have = onDuty(b, it, side).filter((u) => u.cgame.si === si).length;
      if (have >= 1 || (S.whale < 0 && sideNear(b, side, it.x, it.y, 30) < 3) || (g.crew[1 - side] && g.owner === 1 - side)) continue;
      recruit(b, it, side, 1, isGunner, { role: `crew${si}`, kind: 'crew', rect: rectOf(b.structures[si]), si, until: 400, maxD: 90 });
    }
  },
  // the leviathan makes for the piers and crushes them
  unit(b, u, it) {
    if (!u.whale) return false;
    const foe = nearestEnemyDist(b, u, 2);
    if (foe.t && foe.d <= 1) { if (u.cd <= 0) attack(b, u, foe.t); return true; }
    let best = -1, bd = Infinity;
    for (const si of piersOf(b)) { const s = b.structures[si]; if (s.destroyed) continue; const d = gapRect(u, s); if (d < bd) { bd = d; best = si; } }
    if (best < 0) return false;
    if (bd <= 1) {
      if (u.cd <= 0) {
        u.cd = u.def.speed * 2; u.lastAttack = b.tick;
        b.events.push({ type: 'attack', from: u.id, struct: best, style: 'melee', delay: 0, proj: 'melee' });
        damageStructure(b, best, b.rng.int(60, 110), u);
        if (b.structures[best].destroyed) ev(b, it, -1, 'pierCrushed', { s: best });
      }
      return true;
    }
    const s = b.structures[best];
    const f = field(b, `cgP:${best}`, 200, () => { const out = []; for (let y = s.y - 1; y <= s.y + s.h; y++) for (let x = s.x - 1; x <= s.x + s.w; x++) if (walkable(b, x, y)) out.push(y * b.W + x); return out; });
    if (f && f[u.y * b.W + u.x] < INF) walk(b, u, f, 1, 1);
    return true;
  },
  onEvent(b, e, it) {
    if (e.type !== 'death' || e.id !== it.state.whale) return;
    const S = it.state;
    let side = -1;
    for (const si of S.guns) { const g = gunOf(b, si); if (g && g.owner !== null && g.crew[g.owner]) side = g.owner; }
    if (side < 0 && e.by >= 0 && b.units[e.by] && b.units[e.by].side < 2) side = b.units[e.by].side;
    S.whale = -1;
    if (side !== 0 && side !== 1) return;
    S.harpooned[side]++;
    giveTickets(b, side, 3, 'harpooned a swamp leviathan');
    armyBuff(b, side, 'whaleOil', 200, { acc: 1.06 });
    ev(b, it, side, 'harpooned');
  },
};
function piersOf(b) {
  const C = b.carnival;
  if (!C.mg.piers) C.mg.piers = b.structures.map((s, i) => (s.type === 'carnPier' ? i : -1)).filter((i) => i >= 0);
  return C.mg.piers;
}

// ---- 11. Test Your Strength (a strong unit or a ram rings the bell: enemies on the tower break) ----
IMPL.strengthTest = opGame({
  who: isStrong, need: 1, work: 6, cool: 200, maxD: 110, radius: 6,
  init(b, it, z, S) { S.rungAt = -99; S.puck = 0; },
  nodes(b, it) { const s = structs(b, it, 'poxStriker')[0]; return [{ rect: s !== undefined ? rectOf(b.structures[s]) : pt1(it), r: 1, key: 0 }]; },
  done(b, it, z, side, ops) {
    const S = it.state, u = ops[0];
    S.puck = Math.min(1, 0.5 + (u.def.max || u.def.maxHit || 10) / 60 + (sz(u) - 1) * 0.15);
    if (S.puck < 0.8 && !b.rng.chance(S.puck)) { ev(b, it, side, 'weak', { puck: +S.puck.toFixed(2) }); return; }
    S.rungAt = b.tick;
    // the great bell: every enemy squad with men on the tower breaks for 15 s
    const tower = z, foe = 1 - side;
    let n = 0;
    for (const sq of b.squads) {
      if (sq.side !== foe || sq.alive <= 0) continue;
      const on = squadUnits(b, sq).some((v) => { const zz = zoneAt(b, v.x, v.y); return zz && zz.n === tower.n; });
      if (on && breakSquad(b, sq, 25)) n++;
    }
    giveTickets(b, side, 1, 'rang the great bell');
    ev(b, it, side, 'bell', { n, puck: 1 });
  },
});

// ---- 11. the High-Wire Silk-Walk (aerialists in the rafters: fliers fight them for the landings) ----
IMPL.silkWalk = {
  init(b, it) { const S = it.state; S.aerialists = []; S.kills = [0, 0]; S.clearedAt = -1; S.by = -1; S.next = 1; S.built = [0, 0]; },
  tick(b, it) {
    pre(b);
    const S = it.state, lands = it.landings || [];
    S.aerialists = S.aerialists.filter((id) => b.units[id].alive);
    if ((b.tick + (it.seq || 0)) % 10) return;
    if (!S.aerialists.length && S.next && b.tick >= S.next) {
      S.next = 0;
      for (const l of lands) { const u = spawnDenizen(b, 'carn_acrobat', l.x, l.y, { zone: it.zone, item: it.id, roam: true, post: { x: l.x, y: l.y } }); if (u) { u.aerial = { x: l.x, y: l.y }; S.aerialists.push(u.id); } }
    }
    if (!S.aerialists.length && S.clearedAt < 0 && b.tick > 20) {
      // the rafters are clear: the side that did most of it raises works on the landings
      S.clearedAt = b.tick; S.next = b.tick + 700;
      const by = S.kills[0] === S.kills[1] ? -1 : S.kills[0] > S.kills[1] ? 0 : 1;
      S.by = by; S.kills = [0, 0];
      if (by >= 0) {
        giveTickets(b, by, 3, 'cleared the high wire');
        armyBuff(b, by, 'silkWalk', 300, { acc: 1.06 });
        const made = landingWorks(b, it, by);
        ev(b, it, by, 'cleared', { built: made });
      } else ev(b, it, -1, 'cleared', { built: 0 });
    }
    if (S.aerialists.length) S.clearedAt = -1;
    if (!S.aerialists.length) { for (const s of [0, 1]) release(b, it, s); return; }
    for (const side of [0, 1]) {
      const have = onDuty(b, it, side).length;
      if (have >= 3) continue;
      const t = b.units[S.aerialists[0]];
      const fl = recruit(b, it, side, 3 - have, isFlier, { kind: 'air', rect: { x: t.x, y: t.y, w: 1, h: 1 }, tgt: t.id, until: 250, maxD: 140 });
      if (!fl.length && have < 2 && sideNear(b, side, it.x, it.y, 40) >= 3) {
        const l = lands[b.rng.int(0, lands.length - 1)];
        recruit(b, it, side, 1, (u) => isShot(u) && u.spec === 'marksman', { kind: 'go', rect: { x: l.x, y: l.y, w: 1, h: 1 }, r: 3, until: 300, maxD: 90 });
      }
    }
  },
  work() {},
  // the aerialists keep to their landings in the rafters and fight what comes up to them
  unit(b, u) {
    if (!u.aerial) return false;
    let foe = null, fd = Infinity;
    near(b, u.x, u.y, 8, (v) => { if (v.alive && v.aboard < 0 && hostile(u, v)) { const d = unitDist(u, v); if (d < fd) { fd = d; foe = v; } } });
    if (foe && fd <= 1) { u.face = Math.atan2(foe.y - u.y, foe.x - u.x); if (u.cd <= 0) attack(b, u, foe); return true; }
    if (foe && Math.hypot(foe.x - u.aerial.x, foe.y - u.aerial.y) <= 8) { stepAir(b, u, foe); return true; }
    if (cheb(u, u.aerial.x, u.aerial.y) > 2) stepAir(b, u, u.aerial);
    return true;
  },
  onEvent(b, e, it) {
    if (e.type !== 'death' || !it.state.aerialists.includes(e.id)) return;
    const k = e.by >= 0 && b.units[e.by] ? b.units[e.by].side : -1;
    if (k === 0 || k === 1) it.state.kills[k]++;
  },
};
// a pus-mortar and a rickety watchtower go up on two landings for the side that cleared the rafters
function landingWorks(b, it, side) {
  const S = it.state;
  if (S.built[side] >= 2) return 0;
  let made = 0;
  for (const l of (it.landings || []).slice(side ? 2 : 0, side ? 4 : 2)) {
    const type = made === 0 ? 'pusMortar' : 'ricketyTower', def = STRUCTURES[type];
    if (!def) continue;
    let spot = null;
    for (let r = 0; r <= 3 && !spot; r++) for (let dy = -r; dy <= r && !spot; dy++) for (let dx = -r; dx <= r && !spot; dx++) {
      const x = l.x + dx, y = l.y + dy;
      let ok = true;
      for (let yy = y; yy < y + def.h && ok; yy++) for (let xx = x; xx < x + def.w; xx++) if (!walkable(b, xx, yy) || b.occ[yy * b.W + xx] || b.sid[yy * b.W + xx]) { ok = false; break; }
      if (ok) spot = [x, y];
    }
    if (!spot) continue;
    const si = b.structures.length;
    b.structures.push({ type, x: spot[0], y: spot[1], rot: 0, w: def.w, h: def.h, hp: def.hp, maxHp: def.hp, destroyed: false, built: true, side });
    if (def.weapon) addGun(b, si);
    made++;
  }
  if (made) { rebuildGrid(b); b.gridStale = b.tick; S.built[side] += made; }
  return made;
}

// ---- 12. the Grand Finale Cannon-Catch (a raider in the cannon, engineers on the net: a strike team on the boss's flank) ----
IMPL.cannonCatch = {
  init(b, it) { const S = it.state; S.cool = [0, 0]; S.strikes = [0, 0]; },
  tick(b, it) {
    pre(b);
    const S = it.state;
    if ((b.tick + (it.seq || 0)) % 5) return;
    const z = b.carnival.zones[it.zone - 1], boss = finaleBoss(b, z);
    for (const side of [0, 1]) {
      if (!boss || S.cool[side] > b.tick) { release(b, it, side); continue; }
      const gunner = onDuty(b, it, side, 'cannon'), net = onDuty(b, it, side, 'net');
      const g = gunner.find((u) => u.cgame.at !== null), n = net.find((u) => u.cgame.at !== null);
      if (g && n) { strike(b, it, side, g, boss); continue; }
      if ((b.tick + (it.seq || 0)) % 10) continue;
      if (sideNear(b, side, it.x, it.y, 30) < 4) continue;
      const mortar = cannonRect(b, z);
      if (!gunner.length && mortar && danger(b, mortar.x, mortar.y, 4, side) <= 2) recruit(b, it, side, 1, isRaider, { role: 'cannon', kind: 'go', rect: mortar, r: 1, until: 300, maxD: 120 });
      if (!net.length) {
        const nets = (it.nets || []).map((q) => ({ x: q.x, y: q.y, w: q.w || 3, h: q.h || 2 }));
        const nt = nets.sort((a, c) => danger(b, a.x, a.y, 4, side) - danger(b, c.x, c.y, 4, side))[0];
        if (nt) recruit(b, it, side, 1, isEng, { role: 'net', kind: 'go', rect: nt, r: 1, until: 300, maxD: 120 });
      }
    }
  },
  work() {},
};
function cannonRect(b, z) {
  const c = z.rides.find((r) => r.kind === 'cannonball');
  return c ? (c.mortar ? { x: c.mortar.x, y: c.mortar.y, w: c.mortar.w || 2, h: c.mortar.h || 2 } : pt1(c)) : null;
}
// the act the Big Top is on: the Leechlord once he has risen, else the Ringmaster, else the opening act
function finaleBoss(b, z) {
  for (const k of ['festerglut', 'morbidus', 'bobo', 'giggles']) { const it = z.bosses.find((q) => q.kind === k); const u = bossUnit(b, it); if (u) return u; }
  return null;
}
function strike(b, it, side, gunner, boss) {
  const S = it.state;
  S.cool[side] = b.tick + 260; S.strikes[side]++;
  // the raider and the men round the cannon are shot over the ring and come down on the boss's far flank
  const team = [gunner];
  near(b, gunner.x, gunner.y, 8, (v) => { if (team.length < 6 && v.alive && v.side === side && v !== gunner && v.aboard < 0 && !v.def.leader && !v.def.fly && sz(v) === 1 && !onErrand(v) && cheb(v, gunner.x, gunner.y) <= 8) team.push(v); });
  const fx = Math.round(boss.x + Math.sign(boss.x - gunner.x || 1) * 3), fy = Math.round(boss.y + Math.sign(boss.y - gunner.y || 1) * 2);
  const ids = [];
  for (const u of team) {
    const spot = freeTileNear(b, Math.max(1, Math.min(b.W - 2, fx)), Math.max(1, Math.min(b.H - 2, fy)), 1, side);
    if (!spot) break;
    occupy(b, u, 0); u.x = spot[0]; u.y = spot[1]; occupy(b, u, 1);
    unitBuff(b, u, 'strikeTeam', 150, { dmg: 1.3, def: 0.8 });
    if (u.cgame) endDuty(b, u);
    ids.push(u.id);
  }
  release(b, it, side);
  ev(b, it, side, 'strike', { ids, boss: boss.id, to: { x: fx, y: fy }, from: { x: gunner.x, y: gunner.y } });
}

// ---- 12. the Popcorn-Lung Popcorn Stand (line archers shoot half again as fast, then are stunned a moment) ----
IMPL.popcorn = opGame({
  who: (u) => isShot(u) && u.post === undefined, need: 3, instant: true, cool: 160, maxD: 70, radius: 5, until: 200,
  nodes(b, it) { return (it.stands || [pt1(it)]).map((s, k) => ({ rect: { x: s.x, y: s.y, w: 2, h: 1 }, r: 1, key: k })); },
  done(b, it, z, side, ops) {
    const m = M(b); m.popped ||= [];
    for (const u of ops) { unitBuff(b, u, 'popcorn', 60, { rate: 1.5 }); m.popped.push([u.id, b.tick + 60]); }
    const S = it.state;
    if ((S.saidAt || -99) + 60 < b.tick) { S.saidAt = b.tick; ev(b, it, side, 'popcorn', { ids: ops.map((u) => u.id) }); } else stat(b, 'popcorn:popcorn+');
  },
});

// =====================================================================================================
//  registration, and the ticker lines (src/render/landView.js)
// =====================================================================================================
let SEQ = 0;
/** carnival.js calls this with registerGame */
export function registerGames(register) {
  if (typeof register !== 'function' || globalThis.__noGames) return; // (test switch: the carnival without its games)
  for (const kind of Object.keys(IMPL)) {
    const impl = IMPL[kind];
    register(kind, {
      init(b, it, z) { M(b); it.seq = SEQ++ % 10; it.state ||= {}; if (impl.init) impl.init(b, it, z); },
      tick(b, it, z) { if (impl.tick) impl.tick(b, it, z); },
      unit: impl.unit ? (b, u, it, z) => impl.unit(b, u, it, z) : undefined,
      onEvent: impl.onEvent ? (b, e, it, z) => impl.onEvent(b, e, it, z) : undefined,
    });
  }
}
export const GAME_KINDS = Object.keys(IMPL);
/** what the games have done so far in this battle (for tools and tests) */
export function gameStats(b) { return b.carnival && b.carnival.mg ? { ...b.carnival.mg.stats } : {}; }

export const GAME_EVENTS = new Set(['game']);
const BUFF_NAMES = {
  bottomlessAmmo: 'bottomless ammunition from the Wheel', maggotBrain: 'Maggot-Brain: their squads forget their marks', trollTripe: 'Troll-Tripe: wounds knit',
  fireGizzard: 'Fire-Gizzard: their blows burn', poxSchnapps: 'the Pox-Schnapps flood', poxFins: 'Pox-Fin Familiars', whaleOil: 'whale-oil for the harpoons',
  silkWalk: 'the high landings',
};
const said = new WeakMap();
/** the ticker line for a game event (and the game-made armyBuff and small ticket events), or null: { side, text } */
export function gameLine(b, e) {
  const C = b.carnival;
  if (!C) return null;
  const who = (s) => (b.sides[s] ? b.sides[s].name : 'the carnival');
  const S = said.get(b) || (said.set(b, {}), said.get(b));
  const once = (key, gap) => { if ((S[key] ?? -1e9) + gap > b.tick) return false; S[key] = b.tick; return true; };
  const side = e.side === 0 || e.side === 1 ? e.side : 2;
  if (e.type === 'armyBuff') return BUFF_NAMES[e.key] && once(`ab${e.key}${e.side}`, 60) ? { side, text: `The ${who(e.side)} gain ${BUFF_NAMES[e.key]}` } : null;
  if (e.type === 'ticket') return e.n > 0 && e.n < 3 && once(`tk${e.side}`, 80) ? { side, text: `The ${who(e.side)} earn a Rancid Ticket${e.why ? ` (${e.why})` : ''}: ${e.total} in hand` } : null;
  if (e.type !== 'game') return null;
  const n = (e.ids || []).length;
  const L = {
    wheel: { bottomlessAmmo: `The ${who(e.side)} spin the Wheel of Misfortune: bottomless ammunition for a minute`, bileKegDrop: `The ${who(e.side)} spin the Wheel of Misfortune: a free drop of Bile-Kegs`, maggotBrain: `The ${who(e.side)} spin the Wheel of Misfortune: Maggot-Brain! Their squads forget their marks` },
    toadWeight: { right: `The ${who(e.side)} guess the Bloated Toad's weight: an extra engineer squad`, wrong: `The ${who(e.side)} guess the Bloated Toad's weight wrong: it bursts over their front ranks` },
    shootingGallery: { conveyor: `${n} of the ${who(e.side)} are dragged onto the Gallery's conveyor: raiders must cut them loose`, pop: once(`pop${e.side}`, 90) ? `The ${who(e.side)} crew the Gallery of the Damned: daemons pop and fall (${e.total})` : null, popUp: once('popUp', 200) ? 'Plague-daemons pop up in the Gallery of the Damned' : null, strayShot: 'A stray volley finds a captive on the conveyor', duck: null },
    dunk: { dunked: `The ${who(e.side)} dunk the witch-finder: a war-priest joins them as a medic` },
    mysteryMeat: { trollTripe: `Raiders of the ${who(e.side)} loot a food stall: Troll-Tripe! Their wounds knit`, fireGizzard: `Raiders of the ${who(e.side)} loot a food stall: Fire-Gizzard! Their line troops burn`, gutBursters: `Raiders of the ${who(e.side)} loot a food stall: Gut-Burster Spawns hatch on their own supply train` },
    lasso: { rumBarrels: `Engineers of the ${who(e.side)} lasso rum barrels out of the vats: shot for ${e.n} shooters` },
    fortuneTent: { fatedBlessing: `The ${who(e.side)} take Zoltan's tent: a Fated Blessing makes veterans of a squad`, tarotAmbush: `The ${who(e.side)} take Zoltan's tent: a Tarot Ambush! Rot-spawn rise behind their artillery`, allegiance: `Zoltan's tent: an Allegiance Scramble! ${n} soldiers change sides for 30 s` },
    spotTheSpy: { spyFound: `The ${who(e.side)} spot the Aurelian spy: a squad of the ${who(e.from)} defects to them as militia`, noSpy: null, pavilion: `${n} of the ${who(e.side)} are shut in a freakshow pavilion: raiders must cut them loose` },
    schnapps: { flood: `The ${who(e.side)} distil the Pox-Schnapps: the carnival floods with ale, and their fire will set it alight`, ignite: once(`ign${e.side}`, 60) ? `The ale-soaked ${who(1 - e.side)} go up in flames (${e.n})` : null },
    kegStand: { berserk: `Soldiers of the ${who(e.side)} take the keg-stand: berserk, and deaf to their commander` },
    acrobats: { swingOut: once('swing', 200) ? 'The Cirque du Contagion swings out over the pit' : null, ropeCut: e.side >= 0 ? `The ${who(e.side)} shoot through an acrobats' rope: ${e.n} crash into the mud` : 'An acrobats\' rope parts' },
    miteCatch: { caught: once(`mite${e.side}`, 120) ? `Raiders of the ${who(e.side)} catch greased mites: ${e.total} Rancid Tickets so far` : null },
    pullStrings: { puppets: `The ${who(e.side)} pull the strings: ${n} of the ${who(e.foe)} march into their traps` },
    dummyDuel: { dummyOut: once('dummy', 200) ? `A ventriloquist's dummy hunts the ${who(e.side)}'s commander` : null, hijack: `The dummy reaches the commander of the ${who(e.side)}: their rally banner is hijacked!`, dummyDown: e.by >= 0 ? `The ${who(e.by)} smash the ventriloquist's dummy` : null, dummyGone: null },
    groomBeast: { groomed: `The ${who(e.side)} feed the bog-beast a crate: it fights for them`, rampage: 'The starved bog-beast breaks out of its pen and rampages' },
    milkToad: { venom: `Medics of the ${who(e.side)} milk the plague-toad: poison on ${n} blades` },
    leechCraft: { revived: `The apothecary's leeches raise a fallen sergeant of the ${who(e.side)}` },
    candiedGrub: { hover: `Soldiers of the ${who(e.side)} taste the candied grubs: they float over mud and barricades` },
    goldfishToss: { small: `The ${who(e.side)} land a ring in the small bowl: Pox-Fin Familiars`, cracked: `The ${who(e.side)} hit the cracked bowl: Bog-Crabs scuttle out behind their guards`, deep: `The deep bowl! The Abyssal Maw-Fish drags ${n} of the ${who(e.side)} into the giant fishbowl: smash the glass before they drown`, glassSmashed: `The ${who(e.side)} smash the fishbowl: ${n} soldiers spill out alive` },
    harpoonWhale: { surface: 'A swamp leviathan surfaces by the piers', harpooned: `The ${who(e.side)}'s harpooners bring down the swamp leviathan`, pierCrushed: 'The leviathan crushes a pier' },
    strengthTest: { bell: `A champion of the ${who(e.side)} rings the great bell: ${e.n} enemy squads on the tower break`, weak: once(`weak${e.side}`, 200) ? `A soldier of the ${who(e.side)} swings at the Pox-Striker: not even close` : null },
    silkWalk: { cleared: e.side >= 0 ? `The ${who(e.side)} clear the high wire: works go up on the landings` : 'The aerialists of the high wire are gone' },
    cannonCatch: { strike: `The ${who(e.side)} fire a raider from the Human Cannonball: a strike team lands on the boss's flank` },
    popcorn: { popcorn: `Archers of the ${who(e.side)} gorge at the popcorn stand: shooting half again as fast` },
  };
  const t = L[e.kind] && L[e.kind][e.outcome];
  return t ? { side, text: t } : null;
}
