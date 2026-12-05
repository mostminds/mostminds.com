// Armies that come in waves, defenders spread over the places they hold, and landing craft that find
// their own way round the islands.
//
//   scn.sides[i].waves   > 1: the side's army comes in waves under a cap on its units in the field (see WAVE below)
//   scn.waveEvery        ticks between waves
// Each later wave marches in from the side's own edge of the map with stores, or (a landing force) comes
// ashore in landing craft at the island it is to take next.
import { isWater, FORD } from './terrain.js';
import { spawnUnit, addSquad, freeTileNear, canStand, canStandAir, newCraft, near, CRAFT_CAPACITY, SQUAD_SIZE } from './battle.js';
import { addCrate, AMMO } from './command.js';
import { assignSpecs } from './roles.js';
import { STRUCTURES } from '../data/structures.js';

/** a tile mask from run lengths (see encodeMask in data/worldgen.js) */
export function decodeMask(str, N) {
  const m = new Uint8Array(N);
  if (!str) return m;
  let i = 0, v = 0;
  for (const part of str.split(',')) { const n = parseInt(part, 36) || 0; if (v) m.fill(1, i, Math.min(N, i + n)); i += n; v ^= 1; }
  return m;
}

/** which island (or stretch of mainland) each dry tile belongs to; fords do not join them */
export function islands(b) {
  const { W, H } = b, N = W * H, id = new Int16Array(N).fill(-1), q = new Int32Array(N);
  let n = 0;
  for (let s = 0; s < N; s++) {
    if (id[s] >= 0 || isWater(b.terrain[s]) || b.terrain[s] === FORD) continue;
    let h = 0, t = 0; q[t++] = s; id[s] = n;
    while (h < t) {
      const i = q[h++], x = i % W;
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) {
        if (j < 0 || j >= N || id[j] >= 0 || isWater(b.terrain[j]) || b.terrain[j] === FORD) continue;
        id[j] = n; q[t++] = j;
      }
    }
    n++;
  }
  return id;
}

/** the army split into waves: each kind of soldier is spread over all of them, two fifths in the first */
export function splitWaves(pool, n) {
  const out = Array.from({ length: n }, () => []);
  const per = new Map();
  for (const d of pool) per.set(d.id, (per.get(d.id) || 0) + 1);
  const seen = new Map();
  for (const d of pool) {
    const m = per.get(d.id), k = seen.get(d.id) || 0, first = Math.ceil(m * 0.4);
    seen.set(d.id, k + 1);
    out[k < first || n === 1 ? 0 : 1 + ((k - first) % (n - 1))].push(d);
  }
  return out;
}

/** up to n free tiles round (x, y), nearest first, over ground a soldier can walk (decks and wall-walks too) */
export function tilesAround(b, x, y, n) {
  const { W, H } = b, start = Math.max(0, Math.min(H - 1, y)) * W + Math.max(0, Math.min(W - 1, x)), seen = new Uint8Array(W * H), q = [start], out = [];
  seen[start] = 1;
  for (let h = 0; h < q.length && out.length < n && h < 20000; h++) {
    const i = q[h], cx = i % W, cy = (i / W) | 0;
    if (!b.blockMove[i] && (!isWater(b.terrain[i]) || b.level[i]) && !b.occ[i]) out.push(i);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy, j = ny * W + nx;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || seen[j]) continue;
      seen[j] = 1;
      if (b.blockMove[j] && b.door[j] < 0) continue;
      if (isWater(b.terrain[j]) && !b.level[j]) continue;
      if (Math.abs(b.level[j] - b.level[i]) > 1 && !b.ladder[i] && !b.ladder[j]) continue;
      q.push(j);
    }
  }
  return out;
}

/** The defenders start spread over the places they hold, more at the headquarters and the landings.
 * Each kind of soldier is shared out over the points; returns true when it placed them. */
export function spreadDefenders(b, scn, si, pool, fits, addUnit) {
  const pts = (scn.points || []).map((p, i) => ({ ...p, i })).filter((p) => p.side === si);
  if (pts.length < 2) return false;
  const weight = (p) => (p.role === 'hq' ? 3 : p.hub ? 1.5 : p.main ? 2 : 1);
  const total = pts.reduce((a, p) => a + weight(p), 0);
  const want = pts.map(() => []);
  const byDef = new Map();
  for (const d of pool) { if (!byDef.has(d.id)) byDef.set(d.id, []); byDef.get(d.id).push(d); }
  for (const list of byDef.values()) {
    // largest remainder: each point its share of this kind
    const exact = pts.map((p) => (list.length * weight(p)) / total), got = exact.map(Math.floor);
    let left = list.length - got.reduce((a, c) => a + c, 0);
    const order = exact.map((e, k) => [e - got[k], k]).sort((a, c) => c[0] - a[0]);
    for (let k = 0; left > 0; k = (k + 1) % order.length, left--) got[order[k][1]]++;
    let at = 0;
    got.forEach((n, k) => { for (let j = 0; j < n; j++) want[k].push(list[at++]); });
  }
  pts.forEach((p, k) => {
    const defs = want[k];
    if (!defs.length) return;
    const tiles = tilesAround(b, p.x, p.y, defs.length * 3 + 12);
    let t = 0;
    for (const def of defs) {
      let placed = false;
      for (let tt = t; tt < tiles.length; tt++) {
        const x = tiles[tt] % b.W, y = (tiles[tt] / b.W) | 0;
        if (!fits(def, x, y, si)) continue;
        const u = addUnit(def, si, x, y); u.home = p.i; placed = true;
        if (tt === t) t++;
        break;
      }
      if (!placed) { const s = freeTileNear(b, p.x, p.y, def.size || 1, si); if (s && fits(def, s[0], s[1], si)) { const u = addUnit(def, si, s[0], s[1]); u.home = p.i; } }
    }
  });
  return true;
}

// ---------- landing craft that find their own way ----------
/** distance over open water to the shore at (gx, gy), for steering boats; fords count as land */
export function waterField(b, gx, gy) {
  const key = `wf${gx},${gy}`;
  b.waterFields ||= new Map();
  if (b.waterFields.has(key)) return b.waterFields.get(key);
  const { W, H } = b, N = W * H, f = new Uint16Array(N).fill(65535), q = new Int32Array(N);
  let h = 0, t = 0;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = gx + dx, y = gy + dy, i = y * W + x; if (x >= 0 && y >= 0 && x < W && y < H && isWater(b.terrain[i]) && f[i] === 65535) { f[i] = 1; q[t++] = i; } }
  while (h < t) {
    const i = q[h++], x = i % W;
    for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W, x > 0 ? i - W - 1 : -1, x < W - 1 ? i - W + 1 : -1, x > 0 ? i + W - 1 : -1, x < W - 1 ? i + W + 1 : -1]) {
      if (j < 0 || j >= N || f[j] !== 65535 || !isWater(b.terrain[j])) continue;
      f[j] = f[i] + 1; q[t++] = j;
    }
  }
  b.waterFields.set(key, f);
  return f;
}

/** a stretch of beach on an island's seaward side, near (x, y) */
function beachNear(b, x, y, isle) {
  const { W, H } = b;
  let best = null, bd = Infinity;
  for (let yy = Math.max(1, y - 30); yy < Math.min(H - 1, y + 30); yy++) for (let xx = Math.max(1, x - 40); xx < Math.min(W - 1, x + 30); xx++) {
    const i = yy * W + xx;
    if (isWater(b.terrain[i]) || b.terrain[i] === FORD || b.blockMove[i] || (isle >= 0 && b.isle[i] !== isle)) continue;
    if (!isWater(b.terrain[i - 1]) && !isWater(b.terrain[i - W]) && !isWater(b.terrain[i + W])) continue;
    const d = Math.hypot(xx - x, yy - y) + Math.max(0, xx - x) * 0.6; // the side facing the open sea is best
    if (d < bd) { bd = d; best = [xx, yy]; }
  }
  return best;
}

/** where this wave of boats should go ashore: the islands the enemy still holds, nearest first */
function landingGoals(b, side) {
  const F = b.fronts;
  if (!F || !b.isle) return [];
  const pts = F.points.map((id) => b.cmd.points[id]);
  const theirs = pts.filter((p) => p.side !== side);
  const isleOf = (p) => b.isle[p.y * b.W + p.x];
  const byIsle = new Map();
  for (const p of theirs) { const k = isleOf(p); if (k < 0) continue; if (!byIsle.has(k)) byIsle.set(k, []); byIsle.get(k).push(p); }
  // the westernmost first: the islands before the mainland
  const order = [...byIsle.entries()].map(([k, ps]) => ({ k, x: Math.min(...ps.map((p) => p.x)), ps })).sort((a, c) => a.x - c.x);
  const goals = [];
  for (const o of order.slice(0, 2)) {
    const beach = pts.find((p) => p.home === side && isleOf(p) === o.k) || o.ps.sort((a, c) => a.x - c.x)[0];
    const g = beachNear(b, beach.x, beach.y, o.k);
    if (g) goals.push(g);
  }
  return goals;
}

/** boats for this many soldiers, from the western edge to the goals; the soldiers go aboard */
export function craftWave(b, side, defs, onUnit) {
  const goals = landingGoals(b, side);
  if (!goals.length) return false;
  const { W, H } = b, walkers = defs.filter((d) => !d.fly && (d.size || 1) <= 2), fliers = defs.filter((d) => d.fly || (d.size || 1) > 2);
  const n = Math.ceil(walkers.length / CRAFT_CAPACITY);
  let p = 0;
  for (let c = 0; c < n; c++) {
    const g = goals[c % goals.length], lane = Math.floor(c / goals.length), spread = 3 * (lane % 7) * (lane % 2 ? 1 : -1);
    let sy = Math.max(3, Math.min(H - 4, g[1] + spread)), sx = 1;
    while (sx < 6 && !isWater(b.terrain[sy * W + sx])) sx++;
    const craft = newCraft(b, side, sx - Math.floor(lane / 7) * 3, sy, g[0], g[1]);
    craft.wf = waterField(b, g[0], g[1]); craft.supplies = 3;
    for (let k = 0; k < CRAFT_CAPACITY && p < walkers.length; k++, p++) {
      const u = spawnUnit(b, walkers[p], side, -1, -1);
      u.aboard = craft.id; u.x = u.px = craft.x | 0; u.y = u.py = craft.y; craft.passengers.push(u.id);
      onUnit(u);
    }
  }
  // the beasts and fliers make their own way over the water
  for (const def of fliers) {
    const g = goals[0];
    const spot = def.fly ? [2, Math.max(2, Math.min(H - 3, g[1]))] : freeTileNear(b, g[0], g[1], def.size || 1, side);
    if (!spot || !(def.fly ? canStandAir(b, spot[0], spot[1], def.size, -1) : canStand(b, spot[0], spot[1], def.size, -1, side))) continue;
    onUnit(spawnUnit(b, def, side, spot[0], spot[1]));
  }
  return true;
}


// ---------- the wave flow ----------
// A side whose army comes in waves (scn.sides[i].waves > 1) keeps a strict cap on its units in the field. What is
// not in the field waits in the reserve and comes on as room opens, every `every` ticks: a few squads, each one
// mixed from across the roster. The squads' tier and rank rise as the battle goes on, so the strongest kinds come
// late; a steady trickle of engineers and medics goes to the side's rally points; and now and then a hero or
// champion (a boosted, named soldier) comes with a squad.
//
//   b.reserve[side] = [{ at, defs }]  the next wave's tick and the soldiers still to come (read by app.js and
//                                     reserveCount; the side stays in the fight while any are left)
//   b.waves[side]                     the flow's state: cap, every, start, kinds (tier order), support left, heroes
// Events: reinforce { side, ids, wave, landing }, hero { id, name, side, champion, squad }
export const WAVE = {
  capShare: 0.3,      // the cap on a side's units in the field: this share of its whole army...
  capMin: 30,         // ...but never fewer than this (or the whole army, if smaller)
  capMax: 320,        // ...nor more than this
  firstShare: 0.55,   // the first deployment fills this much of the cap: the rest comes in waves
  every: 45,          // ticks between waves (27 s): many small waves rather than a few great ones
  squads: [2, 5],     // squads in a wave, early → late...
  refill: 0.25,       // ...or this share of the cap, if more (never beyond the room under it)
  ramp: 2400,         // ticks for the tier window to open to the top of the roster
  tier0: 0.45,        // the share of the roster (by level, lowest first) open at the start
  vet: [0.08, 0.45],  // chance a wave soldier comes as a veteran, early → late
  sgt: 0.35,          // progress after which each mixed squad is led by a sergeant
  supportEvery: 45,   // ticks between support arrivals at a rally point
  supportBatch: 2,    // engineers and medics in each arrival
  supportShare: 0.08, // extra engineers and medics a side may raise beyond its reserve, as a share of its army
  hero: [0.15, 0.5],  // chance a wave brings a hero, early → late; late heroes may be champions
  champion: 0.55,     // progress after which a hero is a champion half the time
};
const ORDER = { siege: 0, frontline: 1, skirmisher: 2, air: 3, support: 4, artillery: 5 };
const hasAb = (d, type) => (d.abilities || []).some((a) => a.type === type);

/** active units of a side: alive, in the field or aboard something */
export function activeCount(b, side) {
  let n = 0;
  for (const u of b.units) if (u.alive && u.side === side) n++;
  return n;
}

/** room under the side's cap for anything that brings fresh troops onto the field (pods, drops, hangars): Infinity
 * when the side has no cap */
export function fieldRoom(b, side) {
  const W = b.waves && b.waves[side];
  return W ? Math.max(0, W.cap - activeCount(b, side)) : Infinity;
}

/** set up the wave flow for one side at the start: `pool` (the whole army) is cut down to the first deployment */
export function planWaves(b, scn, si, pool) {
  const total = pool.length, every = scn.waveEvery || WAVE.every;
  const cap = Math.min(total, Math.max(WAVE.capMin, Math.min(WAVE.capMax, Math.round(total * WAVE.capShare))));
  // every kind in the army, lowest level first: its place in that order is its tier
  const kinds = [...new Map(pool.map((d) => [d.id, d])).values()].sort((a, c) => (a.level || 0) - (c.level || 0) || (a.id < c.id ? -1 : 1));
  const tierOf = new Map(kinds.map((d, i) => [d.id, kinds.length > 1 ? i / (kinds.length - 1) : 0]));
  const medic = kinds.find((d) => !d.fly && hasAb(d, 'heal')) || null, engineer = kinds.find((d) => !d.fly && hasAb(d, 'repair')) || null;
  const line = kinds.find((d) => !d.fly && d.style === 'melee' && (d.size || 1) === 1 && d.role !== 'siege') || null;
  const W = { cap, every, start: 0, n: 1, tierOf, medic, engineer, line, supportLeft: Math.round(total * WAVE.supportShare), nextSupport: every >> 1, heroes: [], total, chest: 0, paidAt: 0, value: 0, posture: scn.sides[si].posture };
  (b.waves ||= [null, null])[si] = W;
  const rest = pool.slice();
  const first = drawDefs(b, W, rest, Math.round(cap * WAVE.firstShare), WAVE.tier0);
  first.sort((a, c) => (ORDER[a.role] ?? 3) - (ORDER[c.role] ?? 3) || (a.id < c.id ? -1 : 1));
  pool.length = 0; pool.push(...first);
  b.reserve[si] = rest.length ? [{ at: every, defs: rest }] : [];
  for (const d of rest) W.value += price(d);
  W.chest = W.value * QM.start;
  b.sides[si].initial += rest.length;
  return W;
}

/** how far the battle has come, 0 → 1 */
const progress = (b, W) => Math.min(1, Math.max(0, (b.tick - W.start) / WAVE.ramp));

/** take k soldiers out of `rest`, spread across the kinds, from the tiers open so far (top: 0 → 1) */
function drawDefs(b, W, rest, k, top) {
  const out = [];
  if (k <= 0 || !rest.length) return out;
  const byId = new Map();
  rest.forEach((d, i) => { let e = byId.get(d.id); if (!e) byId.set(d.id, (e = { d, q: W.tierOf.get(d.id) ?? 0, idx: [] })); e.idx.push(i); });
  const kinds = [...byId.values()];
  const taken = new Set();
  for (let n = 0; n < k; n++) {
    // open tiers are weighted toward their top; the many cheap kinds do not crowd out the few strong ones
    let sum = 0;
    const w = kinds.map((e) => { const left = e.idx.length; if (!left) return 0; const open = e.q <= top + 1e-9; const x = Math.sqrt(left) * (open ? 0.5 + e.q : 0.04); sum += x; return x; });
    if (sum <= 0) break;
    let r = b.rng.next() * sum, j = 0;
    for (; j < kinds.length - 1; j++) { r -= w[j]; if (r <= 0) break; }
    const e = kinds[j];
    if (!e.idx.length) continue;
    const i = e.idx.pop();
    taken.add(i); out.push(e.d);
  }
  let t = 0;
  for (let i = 0; i < rest.length; i++) if (!taken.has(i)) rest[t++] = rest[i];
  rest.length = t;
  return out;
}

// ranks for wave soldiers, made as command.js promote makes them (and kept in the same cache)
const RANK_NAME = ['Recruit', 'Veteran', 'Sergeant', 'Captain'];
const RANK_BOOST = [null, { hp: 1.1, max: 1.1, roll: 1.05 }, { hp: 1.2, max: 1.15, roll: 1.1 }, { hp: 1.5, max: 1.25, roll: 1.2 }];
function rankUp(b, u, rank) {
  if (!b.cmd || !(rank > (u.rank || 0))) return;
  const base = u.baseDef || u.def, k = RANK_BOOST[rank], key = `${base.id}:${rank}:`;
  u.baseDef = base;
  if (!b.cmd.defs[key]) b.cmd.defs[key] = { ...base, hp: Math.round(base.hp * k.hp), max: Math.max(base.max + 1, Math.round(base.max * k.max)), aRoll: Math.round(base.aRoll * k.roll), name: `${base.name} ${RANK_NAME[rank]}`, rankOf: rank, tradeName: '' };
  const d = b.cmd.defs[key];
  u.hp += Math.max(0, d.hp - u.def.hp); u.def = d; u.rank = rank;
}

/** soldiers who arrive mid-battle take up a rank, a spec (roles.js) and their ammunition, as those at the start did;
 * `forced` keeps the specs they were sent for (engineers and medics told off from the line) */
export function enlist(b, side, units, forced = null) {
  if (!units.length) return;
  for (const u of units) {
    if (u.rank === undefined) u.rank = 0;
    if (!u.spec) u.spec = hasAb(u.def, 'heal') ? 'medic' : hasAb(u.def, 'repair') ? 'engineer' : u.def.role === 'artillery' ? 'marksman' : 'line';
    if (u.def.style === 'ranged' && !u.def.fly && u.ammo === undefined) u.ammo = AMMO;
  }
  if (b.cmd && typeof assignSpecs === 'function') { try { assignSpecs(b, side, units); } catch (err) { if (globalThis.__wavesStrict) throw err; } }
  if (forced) units.forEach((u, k) => { if (forced[k]) u.spec = forced[k]; });
}

// ---------- heroes and champions ----------
const HERO_A = ['Aldra', 'Bren', 'Cador', 'Dagna', 'Edric', 'Fenna', 'Garran', 'Hesk', 'Iselt', 'Jorund', 'Kesra', 'Loth', 'Maelis', 'Norrin', 'Orsa', 'Perrin', 'Quill', 'Rhosk', 'Sabeth', 'Tamsin', 'Ulmar', 'Varra', 'Wendel', 'Yorra'];
const HERO_B = ['the Unbowed', 'Ironhand', 'the Grey', 'Stormcaller', 'of the Long Watch', 'Ashborn', 'the Twice-Fallen', 'Brightblade', 'the Stubborn', 'Wolfsbane', 'the Last Banner', 'Thornheart', 'the Patient', 'Oathkeeper', 'Redmantle', 'the Quiet'];
export const HERO = { hero: { hp: 2.6, max: 1.6, roll: 1.35, regen: 0.01 }, champion: { hp: 3.6, max: 1.9, roll: 1.5, regen: 0.02 } };
/** turn a soldier into a hero (or champion) with a name of his own; he leads `sq` and steadies it */
function makeHero(b, u, champion, sq) {
  const base = u.baseDef || u.def, k = HERO[champion ? 'champion' : 'hero'];
  const name = `${HERO_A[b.rng.int(0, HERO_A.length - 1)]} ${HERO_B[b.rng.int(0, HERO_B.length - 1)]}`;
  u.baseDef = base;
  u.def = { ...base, hp: Math.round(base.hp * k.hp), max: Math.max(base.max + 2, Math.round(base.max * k.max)), aRoll: Math.round(base.aRoll * k.roll), speed: Math.max(2, (base.speed || 4) - 1),
    name: `${name}, ${champion ? 'Champion' : 'Hero'} (${base.name})`, heroName: name, hero: champion ? 'champion' : 'hero', rankOf: 3 };
  u.hp = u.def.hp; u.rank = 3; u.hero = champion ? 'champion' : 'hero';
  const W = b.waves[u.side];
  W.heroes.push({ id: u.id, sq: sq ? sq.id : -1, regen: k.regen });
  b.events.push({ type: 'hero', id: u.id, name, side: u.side, champion: !!champion, squad: sq ? sq.id : -1 });
}
function heroesTick(b, W) {
  if (!W.heroes.length || b.tick % 5) return;
  W.heroes = W.heroes.filter((h) => {
    const u = b.units[h.id];
    if (!u || !u.alive) return false;
    if (u.hp < u.def.hp) u.hp = Math.min(u.def.hp, u.hp + Math.max(1, Math.round(u.def.hp * h.regen)));
    const sq = b.squads[u.squad];
    if (sq && sq.alive > 0) sq.steadyUntil = Math.max(sq.steadyUntil || 0, b.tick + 12); // his squad does not break while he stands
    return true;
  });
}

// ---------- where they come on ----------
/** the side's own edge of the map, level with its headquarters */
function homeAnchor(b, side) {
  const F = b.fronts, { W, H } = b;
  const hq = F && b.cmd.points[F.hq[side]];
  const y = Math.max(2, Math.min(H - 3, hq ? hq.y : H >> 1));
  if (side === 0) { for (let x = 1; x < W / 2; x++) if (canStand(b, x, y, 1, -1, side)) return [x, y]; }
  else for (let x = W - 2; x > W / 2; x--) if (canStand(b, x, y, 1, -1, side)) return [x, y];
  return hq ? [hq.x, hq.y] : [side === 0 ? 2 : W - 3, y];
}
/** put these soldiers on the field round (ax, ay); returns those placed */
function placeAround(b, side, defs, ax, ay) {
  const fresh = [];
  if (!defs.length) return fresh;
  const tiles = tilesAround(b, ax, ay, defs.length * 3 + 20);
  let t = 0;
  fresh.from = [];
  for (const [k, def] of defs.entries()) {
    for (let tt = t; tt < tiles.length; tt++) {
      const x = tiles[tt] % b.W, y = (tiles[tt] / b.W) | 0;
      if (!(def.fly ? canStandAir(b, x, y, def.size, -1) : canStand(b, x, y, def.size, -1, side))) continue;
      fresh.push(spawnUnit(b, def, side, x, y)); fresh.from.push(k);
      if (tt === t) t++;
      break;
    }
  }
  return fresh;
}
/** a held rally point where engineers and medics are wanted: safe, least fortified, shortest of stores */
function supportPoint(b, side) {
  if (!b.cmd) return null;
  let best = null, bs = Infinity;
  for (const p of b.cmd.points) {
    if (p.side !== side) continue;
    let foes = 0;
    near(b, p.x, p.y, 8, (v) => { if (v.alive && v.side !== side && v.aboard < 0) foes++; });
    if (foes > 2) continue;
    const sc = (p.tier || 0) * 10 + Math.min(6, p.stock || 0) + foes * 4;
    if (sc < bs) { bs = sc; best = p; }
  }
  return best;
}

// ---------- the quartermaster ----------
// Every wave is bought. A side's war chest fills at a steady rate (its whole reserve over QM.spend ticks), and the
// rate rises with the rally points it holds and the Supply stocked at them, and falls when it has lost them.
// Each wave the quartermaster reads the field (what the enemy fields, what its own side lacks) and makes up small
// squads of a few kinds from templates, as many as the chest can pay for and the field has room for. A full chest
// buys the stronger kinds; a thin one buys what it can.
export const QM = {
  start: 0.12,          // the chest holds this share of the reserve's worth at the start
  spend: 1600,          // ticks over which a side at ordinary strength could buy its whole reserve
  income: [0.35, 2.0],  // the rate's bounds: a side with nothing held, a side holding everything and stocked
  squads: [1, 6],       // squads in a wave, at most (early, late)
  shut: 0.25,           // a side whose income is below this share of the ordinary sends nobody (no money, no men)
};
export const price = (d) => Math.pow(Math.max(1, d.level || 1), 1.45) * (d.fly ? 1.15 : 1);
export function classOf(d) {
  if (d.fly) return 'air';
  if (d.role === 'siege') return 'siege';
  if (hasAb(d, 'heal') || hasAb(d, 'repair')) return 'support';
  if ((d.size || 1) >= 2) return 'heavy';
  if (d.style === 'magic') return 'magic';
  if (d.style === 'ranged') return 'ranged';
  if ((d.move || 1) >= 2 || (d.model && (d.model.mountType || d.model.body === 'rider'))) return 'cavalry';
  return 'line';
}
// a squad's slots; each takes its own class, or the next in FALLBACK the reserve still has
export const TEMPLATES = {
  line: ['line', 'line', 'line', 'line', 'ranged'],
  shieldwall: ['line', 'line', 'line', 'line', 'line', 'support'],
  archers: ['ranged', 'ranged', 'ranged', 'ranged', 'line'],
  shock: ['cavalry', 'cavalry', 'cavalry', 'cavalry'],
  battlemages: ['magic', 'magic', 'magic', 'line', 'line'],
  antiair: ['ranged', 'ranged', 'magic', 'ranged', 'air'],
  siege: ['siege', 'line', 'line', 'line', 'ranged'],
  medics: ['support', 'support', 'line', 'line', 'ranged'],
  heavy: ['heavy', 'line', 'line', 'magic'],
  wing: ['air', 'air', 'air', 'air'],
  skirmish: ['cavalry', 'cavalry', 'ranged', 'ranged'],
};
const FALLBACK = { line: ['cavalry', 'heavy', 'ranged', 'magic'], ranged: ['magic', 'line'], magic: ['ranged', 'line'], cavalry: ['line', 'heavy'], air: ['ranged', 'magic'], siege: ['heavy', 'line'], support: ['line'], heavy: ['line', 'magic', 'cavalry'] };
const NEED_TEXT = { line: 'the line is thin', shieldwall: 'the line is giving', archers: 'too few bows', shock: 'their archers stand unguarded', battlemages: 'heavy foes to break', antiair: 'fliers overhead', siege: 'walls to breach', medics: 'many wounded', heavy: 'great beasts in the field', wing: 'the sky is open', skirmish: 'room to raid', levy: 'the last of the reserve' };

/** what this side's state of things earns per tick */
function incomeRate(b, side, W) {
  let held = 0, all = 0, stock = 0;
  for (const p of (b.cmd && b.cmd.points) || []) { if (p.side > 1 && p.side !== undefined && p.side !== -1) continue; all++; if (p.side === side) { held++; stock += p.stock || 0; } }
  const share = all ? held / all : 0.5;
  const m = Math.min(QM.income[1], Math.max(QM.income[0], 0.4 + 1.1 * share + Math.min(0.5, stock / 40)));
  return { rate: (W.value / QM.spend) * m, m, held, all, stock };
}
/** the chest fills for the time since it last did */
function pay(b, side, W) {
  const dt = b.tick - (W.paidAt || 0);
  W.paidAt = b.tick;
  const inc = incomeRate(b, side, W);
  W.income = inc;
  W.chest += inc.rate * dt;
}
/** what the field asks of this side: a weight for each template */
export function assess(b, side) {
  const own = { n: 0, line: 0, ranged: 0, wounded: 0, support: 0, air: 0 }, foe = { n: 0, air: 0, heavy: 0, ranged: 0, melee: 0 };
  for (const u of b.units) {
    if (!u.alive || u.side > 1) continue;
    const d = u.def, c = classOf(d);
    if (u.side === side) {
      own.n++;
      if (c === 'line' || c === 'cavalry' || c === 'heavy') own.line++;
      if (c === 'ranged' || c === 'magic') own.ranged++;
      if (c === 'support') own.support++;
      if (c === 'air') own.air++;
      if (u.hp < d.hp * 0.6) own.wounded++;
    } else {
      foe.n++;
      if (d.fly) foe.air++;
      if ((d.size || 1) >= 2 || d.def >= 80) foe.heavy++;
      if (d.style !== 'melee') foe.ranged++; else foe.melee++;
    }
  }
  let walls = 0;
  for (const st of b.structures) { if (st.destroyed || st.side === side) continue; const def = STRUCTURES[st.type]; if (def && (def.blocksMove || def.door) && def.hp) walls++; }
  const on = Math.max(1, own.n), fn = Math.max(1, foe.n), attacking = b.sides[side].posture !== 'defend';
  return {
    line: 1 + Math.max(0, 0.55 - own.line / on) * 4 + (foe.melee / fn) * 0.6,
    shieldwall: (foe.melee / fn) * 1.2 + (attacking ? 0 : 0.6),
    archers: 0.7 + Math.max(0, 0.35 - own.ranged / on) * 4,
    shock: 0.3 + (foe.ranged / fn) * 1.6 + (attacking ? 0.3 : 0),
    battlemages: 0.4 + (foe.heavy / fn) * 4,
    antiair: (foe.air / fn) * 7,
    siege: attacking && walls ? 1 + Math.min(2, walls / 6) : 0,
    medics: Math.max(0, (own.wounded / on) * 3 - (own.support / on) * 5),
    heavy: 0.3 + (foe.heavy / fn) * 2,
    wing: 0.3 + (foe.ranged / fn) * 0.6 - (foe.air / fn) * 0.5,
    skirmish: 0.4 + (attacking ? 0.3 : 0),
  };
}
/**
 * The wave: squads [{ kind, defs }] bought from `rest` (taken out of it) with the side's chest.
 * room: the space under the field cap; t: how far the battle has come.
 */
export function quartermaster(b, side, W, rest, room, t) {
  const out = [];
  out.need = '';
  if (!rest.length || room < 3 || (W.income && W.income.m < QM.shut)) return out;
  // what the reserve still holds, by class: indices into rest
  const pools = {};
  rest.forEach((d, i) => { (pools[classOf(d)] ||= []).push(i); });
  const avail = (c) => (pools[c] ? pools[c].length : 0);
  const slotClass = (c) => { if (avail(c)) return c; for (const f of FALLBACK[c] || []) if (avail(f)) return f; for (const k in pools) if (avail(k)) return k; return null; };
  // the strength it can afford: the tier window opens with time and with a full chest
  const avg = W.value / Math.max(1, rest.length);
  const rich = W.chest / Math.max(1, avg * 12);
  const top = Math.min(1, WAVE.tier0 + (1 - WAVE.tier0) * Math.max(t, Math.min(1, rich * 0.6)));
  const need = assess(b, side);
  const maxSquads = Math.round(QM.squads[0] + (QM.squads[1] - QM.squads[0]) * Math.min(1, t + rich * 0.3));
  const used = new Set();
  let spaceLeft = room;
  for (let n = 0; n < maxSquads && spaceLeft >= 3; n++) {
    // a template by need, among those the reserve can fill at least half of
    const opts = [];
    let sum = 0;
    for (const [kind, slots] of Object.entries(TEMPLATES)) {
      const w = need[kind] || 0;
      if (w <= 0) continue;
      let ok = 0; for (const c of slots) if (avail(c)) ok++;
      if (ok * 2 < slots.length) continue;
      const x = w * (out.some((q) => q.kind === kind) ? 0.45 : 1); // some variety within a wave
      opts.push([kind, x]); sum += x;
    }
    if (!opts.length) {
      // nothing on the list can be filled: whatever is left goes as a levy
      const left = Object.keys(pools).filter((c) => avail(c));
      if (!left.length) break;
      opts.push(['levy', 1]); sum = 1;
      TEMPLATES.levy = Array.from({ length: 4 }, (_, j) => left[j % left.length]);
    }
    let r = b.rng.next() * sum, kind = opts[opts.length - 1][0];
    for (const [k, x] of opts) { r -= x; if (r <= 0) { kind = k; break; } }
    // fill its slots: the strongest affordable kind within the window, or the cheapest when money is short
    const defs = [], took = [];
    let cost = 0;
    for (const want of TEMPLATES[kind]) {
      if (defs.length >= spaceLeft) break;
      const c = slotClass(want);
      if (!c) break;
      const list = pools[c];
      let pick = -1, best = -Infinity;
      for (let j = 0; j < list.length; j++) {
        const d = rest[list[j]], q = W.tierOf.get(d.id) ?? 0, pr = price(d);
        if (cost + pr > W.chest) continue;
        const sc = (q <= top + 1e-9 ? q : q - 2) * (W.chest > avg * 8 ? 1 : -1) + b.rng.next() * 0.25;
        if (sc > best) { best = sc; pick = j; }
      }
      if (pick < 0) continue;
      const i = list[pick];
      list.splice(pick, 1);
      defs.push(rest[i]); took.push([c, i]); used.add(i); cost += price(rest[i]);
    }
    if (defs.length < 2) { for (const [c, i] of took) { used.delete(i); pools[c].push(i); } break; } // could not pay for a squad: the wave stops here
    W.chest -= cost;
    spaceLeft -= defs.length;
    out.push({ kind, defs });
    if (!out.need) out.need = NEED_TEXT[kind] || '';
  }
  // take what was bought out of the reserve
  let k = 0;
  for (let i = 0; i < rest.length; i++) if (!used.has(i)) rest[k++] = rest[i];
  rest.length = k;
  return out;
}

// ---------- the tick ----------
/** mixed squads: fliers and siege engines by kind; the rest dealt round so each squad has a share of every kind */
function formSquads(b, side, fresh, posture) {
  const out = [];
  const byKey = new Map(), ground = [];
  for (const u of fresh) {
    if (u.def.fly || u.def.role === 'siege' || u.aboard >= 0) { const k = `${u.def.id}:${u.aboard >= 0 ? Math.floor(u.aboard / 2) : 'l'}`; if (!byKey.has(k)) byKey.set(k, []); byKey.get(k).push(u); }
    else ground.push(u);
  }
  for (const list of byKey.values()) for (let k = 0; k < list.length; k += SQUAD_SIZE) out.push(addSquad(b, list.slice(k, k + SQUAD_SIZE), posture));
  ground.sort((a, c) => (ORDER[a.def.role] ?? 3) - (ORDER[c.def.role] ?? 3) || (c.def.hp - a.def.hp));
  const n = Math.ceil(ground.length / SQUAD_SIZE), lists = Array.from({ length: n }, () => []);
  ground.forEach((u, i) => lists[i % n].push(u));
  for (const list of lists) out.push(addSquad(b, list, posture));
  return out.filter(Boolean);
}

/** once a tick: the next wave comes on when it is due and there is room under the cap; engineers and medics arrive */
export function wavesTick(b) {
  if (!b.reserve) return;
  for (const side of [0, 1]) {
    const W = b.waves && b.waves[side];
    if (!W) continue;
    heroesTick(b, W);
    const R = b.reserve[side], due = R && R.length && R[0].at <= b.tick, sup = b.tick >= W.nextSupport;
    if (!due && !sup) continue;
    const room = W.cap - activeCount(b, side);
    if (sup) supportTick(b, side, W, room);
    if (!due) continue;
    R[0].at = b.tick + W.every;
    if (room < Math.min(4, R[0].defs.length)) continue; // the field is full: they wait
    const t = progress(b, W);
    pay(b, side, W);
    let fresh = [], squads = [], plan = null;
    if (b.mode === 'amphibious' && side === 0) {
      // a landing goes in the boats as before, bought the same way
      plan = quartermaster(b, side, W, R[0].defs, room, t);
      const defs = plan.flatMap((q) => q.defs);
      if (!R[0].defs.length) R.length = 0;
      if (!defs.length) continue;
      b.sides[side].initial -= defs.length;
      if (!craftWave(b, side, defs, (u) => fresh.push(u))) { const [ax, ay] = homeAnchor(b, side); fresh = placeAround(b, side, defs, ax, ay); }
      enlist(b, side, fresh);
      squads = formSquads(b, side, fresh, 'advance');
    } else {
      plan = quartermaster(b, side, W, R[0].defs, room, t);
      if (!R[0].defs.length) R.length = 0;
      const defs = plan.flatMap((q) => q.defs);
      if (!defs.length) continue;
      b.sides[side].initial -= defs.length; // they were counted from the start; spawning counts them again
      const [ax, ay] = homeAnchor(b, side);
      fresh = placeAround(b, side, defs, ax, ay);
      addCrate(b, side, ax + (side === 0 ? 4 : -4), ay, Math.max(1, Math.ceil(fresh.length / 12))); // they bring their stores
      enlist(b, side, fresh);
      // each squad as the quartermaster made it up: a small band of its own kinds
      const posture = b.sides[side].posture === 'defend' ? 'hold' : 'advance';
      let at = 0;
      const byIdx = new Map(fresh.map((u, k) => [fresh.from[k], u]));
      for (const q of plan) {
        const members = [];
        for (let k = 0; k < q.defs.length; k++) { const u = byIdx.get(at + k); if (u) members.push(u); }
        at += q.defs.length;
        if (!members.length) continue;
        const sq = addSquad(b, members, posture);
        if (sq) { sq.kind = q.kind; squads.push(sq); }
      }
    }
    // ranks: more veterans as the battle goes on, and more when the chest is full
    const vet = WAVE.vet[0] + (WAVE.vet[1] - WAVE.vet[0]) * t;
    for (const u of fresh) if (!u.def.fly && b.rng.chance(vet)) rankUp(b, u, 1);
    if (b.fronts) b.fronts.teamsAt = -99; // tell them where to go at once
    b.events.push({ type: 'reinforce', side, ids: fresh.map((u) => u.id), wave: (W.n = (W.n || 1) + 1), landing: b.mode === 'amphibious' && side === 0, squads: plan.map((q) => q.kind), need: plan.need || '' });
    b.sides[side].wave = W.n;
  }
}

/** a few engineers and medics, from the reserve while it has them, to a rally point that needs them */
function supportTick(b, side, W, room) {
  W.nextSupport = b.tick + WAVE.supportEvery;
  if (room < 1) return;
  const p = supportPoint(b, side);
  if (!p) return;
  const R = b.reserve[side], rest = R && R[0] ? R[0].defs : [];
  const defs = [], specs = [];
  for (let k = 0; k < Math.min(room, WAVE.supportBatch); k++) {
    const wantMedic = k % 2 === 1;
    // first from the reserve
    const i = rest.findIndex((d) => (wantMedic ? hasAb(d, 'heal') : hasAb(d, 'repair')) && !d.fly);
    if (i >= 0) { defs.push(rest[i]); specs.push(null); rest.splice(i, 1); b.sides[side].initial--; continue; }
    // then fresh hands: the army's own medics or engineers, or line soldiers told off to the work
    if (W.supportLeft <= 0) continue;
    const d = wantMedic ? W.medic : W.engineer || W.line;
    if (!d) continue;
    W.supportLeft--;
    defs.push(d); specs.push(wantMedic ? 'medic' : 'engineer');
  }
  if (R && R[0] && !R[0].defs.length) R.length = 0;
  if (!defs.length) return;
  const fresh = placeAround(b, side, defs, p.x, p.y);
  enlist(b, side, fresh, fresh.from.map((k) => specs[k]));
  // they join the nearest squad of their own side, or hold the point together
  let host = null, hd = 14;
  for (const sq of b.squads) { if (sq.side !== side || sq.alive <= 0 || sq.role === 'air') continue; const d = Math.hypot(sq.cx - p.x, sq.cy - p.y); if (d < hd) { hd = d; host = sq; } }
  if (host) { for (const u of fresh) { u.squad = host.id; host.members.push(u.id); u.ward = host.id; } host.initial += fresh.length; host.alive += fresh.length; }
  else addSquad(b, fresh, 'hold');
  b.events.push({ type: 'support', side, point: p.id, ids: fresh.map((u) => u.id) });
}

/** soldiers still to come for this side */
export const reserveCount = (b, side) => (b.reserve && b.reserve[side] ? b.reserve[side].reduce((n, w) => n + w.defs.length, 0) : 0);
