// The Carnival of Chaos: its rides, the dynamic terrain of the map (owned by the RIDES agent).
//
// Every ride kind the map places (scn.carnival.zones[].rides, see src/data/carnival.js) is registered here with
// carnival.js through registerRides(register). Each ride works on the battle as it runs:
//   spinners that shove (teacups, merryGoMaggot, scrambler, tiltAWhirl, yeastCentrifuge), a gate that opens and
//   shuts its lane (turnstile), bumper cars on the skirmishers' wide tracks (bumperTrack), grease that speeds the
//   quick and bogs the heavy (tiltAWhirl, gravyFlume, through unitBuff), river lanes that carry men downstream and
//   pull medics off their squads (barrelRapids, yeastCentrifuge), a hall of mirrors that hides shooters' targets and
//   sends out illusions of the skirmishers who pass through (mirrorHall), a grinder in the mud pit (boneGrinder),
//   transports (rollercoaster, tunnelOfLumps, galleryGondolas, centipedeExpress, dropTower, cannonball), vantage
//   for shooters on the coaster rim, pollen from the fly gondola, the weather wheel (ferrisWheel), the pendulum that
//   sweeps the pier (drown, or swim out), and the trapeze wheel's fire from above.
// Pathing round the hazards: a small extra cost on hazard tiles in the flow fields (b.pathCost, read in battle.js
// bfs), a per-role nudge in each step (b.rideSteer, read in battle.js walk): frontline squads anchor the choke
// points (doors in the hoardings) while the enemy comes on, skirmishers keep to the wide bumper tracks (and their
// flanking swings are routed along them), everyone else steps round the hazard tiles.
// Errands to the transports: b.rideDuty(u) (battle.js unitTick) walks a unit with u.rideTask to its boarding place.
//
// State the view reads (src/render/rideView.js; documented for the model phase in the RIDES report):
//   item.angle, item.spin (radians, and per tick), item.open (turnstile), item.phase (0..1 of its cycle),
//   item.cars [{ x, y, px, py, h, a, under }] in tile coordinates (tile centre = integer), h in levels,
//   item.fired (cannonball: tick of the last shot), item.aim, item.weather (ferrisWheel: { key, until }).
//   u.ride { kind, item, mode: 'arc'|'cable'|'tunnel'|'tower'|'swim', x0, y0, x1, y1, l0, l1, h, t0, t1 } while a
//   unit is carried (u.aboard = CARN_RIDE): the view puts it on its way between t0 and t1.
// Events: rideHit { kind, ids, x, y, zone, what }, launched { kind, ids, side, x, y, tx, ty, mode },
//   weather { key, ticks, spared }, illusion { ids, side, pop }, anchor { squad, side, x, y }.
import { near, occupy, canStand, freeTileNear, damage, walkable, field, walk, nearestEnemyDist, spawnUnit, addSquad, damageStructure } from './battle.js';
import { unitBuff, armyBuff, zonePoint } from './carnival.js';
import { isWater } from './terrain.js';
import { STRUCTURES } from '../data/structures.js';

/** u.aboard while a ride carries a unit (below RIDE = 9000 of transit.js, above airship LIFTED = 1000 + ids) */
export const CARN_RIDE = 8500;
export const RIDE_EVENTS = new Set(['rideHit', 'launched', 'weather', 'illusion', 'anchor']);

// tile flags for the one pass over the units each tick
const GREASE = 1, RIVER = 2, SWIRL = 4, TRACK = 8, RIM = 16, PIER = 32;
const TAU = Math.PI * 2;
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const cx = (u) => u.x + ((u.def.size || 1) - 1) / 2, cy = (u) => u.y + ((u.def.size || 1) - 1) / 2;
// who the rides act on: the two armies' men on the ground (the carnival's own know their rides)
const onGround = (u) => u.alive && u.aboard < 0 && u.side < 2 && !u.def.fly && u.x >= 0 && !u.def.leader;
const quick = (u) => u.def.role === 'skirmisher' || (u.def.move || 1) >= 2;
const heavyFoot = (u) => !quick(u) && (u.def.role === 'frontline' || u.heavy);
const raider = (u) => u.def.role === 'skirmisher' || u.spec === 'vanguard' || u.spec === 'scout';
const shooter = (u) => u.def.style !== 'melee';

// ---------- the shared state: b.carnival.rides ----------
function R_(b) {
  const C = b.carnival;
  if (C.rides) return C.rides;
  const N = b.W * b.H;
  const R = (C.rides = {
    tile: new Uint8Array(N), cost: new Uint8Array(N), biasSk: new Float32Array(N), biasOt: new Float32Array(N),
    riders: [], illusions: [], unwarded: [], doors: [], anchors: new Map(), tickAt: -1, stats: {}, hits: new Map(),
  });
  b.pathCost = R.cost;           // battle.js bfs: extra steps to cross a hazard tile
  b.rideSteer = (u) => steer(b, u);
  b.rideDuty = (u) => rideDuty(b, u);
  findDoors(b, R);
  return R;
}
const stat = (R, k, n = 1) => { R.stats[k] = (R.stats[k] || 0) + n; };

// mark a hazard: costly in the flow fields, and shied from in each step by all but the frontline
function hazard(R, b, i, cost) {
  if (cost > R.cost[i]) R.cost[i] = cost;
  R.biasSk[i] = Math.max(R.biasSk[i], 0.45); R.biasOt[i] = Math.max(R.biasOt[i], 0.45);
}
function eachDisc(b, x, y, r, fn) {
  for (let yy = Math.floor(y - r); yy <= Math.ceil(y + r); yy++) for (let xx = Math.floor(x - r); xx <= Math.ceil(x + r); xx++) {
    if (xx < 0 || yy < 0 || xx >= b.W || yy >= b.H || Math.hypot(xx - x, yy - y) > r) continue;
    fn(yy * b.W + xx, xx, yy);
  }
}
function eachRect(b, r, fn) {
  for (let yy = Math.max(0, r.y); yy < Math.min(b.H, r.y + r.h); yy++) for (let xx = Math.max(0, r.x); xx < Math.min(b.W, r.x + r.w); xx++) fn(yy * b.W + xx, xx, yy);
}
// the item's centre: its first prop's middle, else its own x, y
function centre(b, it) {
  const s = it.sis && it.sis.length ? b.structures[it.sis[0]] : null;
  return s ? [s.x + (s.w - 1) / 2, s.y + (s.h - 1) / 2] : [it.x, it.y];
}

// the doors in the zone hoardings: the choke points the frontline anchors
function findDoors(b, R) {
  const Z = b.carnival.zoneMap, W = b.W, seen = new Uint8Array(W * b.H);
  for (let i = 0; i < W * b.H; i++) {
    if (seen[i] || Z[i] || !walkable(b, i % W, (i / W) | 0)) continue;
    const q = [i]; seen[i] = 1;
    for (let h = 0; h < q.length; h++) {
      const x = q[h] % W, y = (q[h] / W) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy, n = ny * W + nx;
        if (nx < 0 || ny < 0 || nx >= W || ny >= b.H || seen[n] || Z[n] || !walkable(b, nx, ny)) continue;
        seen[n] = 1; q.push(n);
      }
    }
    if (q.length < 2 || q.length > 12) continue;
    let sx = 0, sy = 0;
    for (const t of q) { sx += t % W; sy += (t / W) | 0; }
    R.doors.push({ id: R.doors.length, x: sx / q.length, y: sy / q.length, n: q.length });
  }
}

// ---------- moving men about ----------
/** shove u up to n tiles along (dx, dy); it stops at anything it cannot stand on or climb. Returns tiles moved */
function push(b, u, dx, dy, n) {
  const len = Math.hypot(dx, dy);
  if (!len || !onGround(u)) return 0;
  const sx = dx / len, sy = dy / len, size = u.def.size || 1;
  let fx = u.x, fy = u.y, moved = 0;
  const from = u.y * b.W + u.x, l0 = b.level[from];
  for (let k = 0; k < n; k++) {
    fx += sx; fy += sy;
    const nx = Math.round(fx), ny = Math.round(fy);
    if (nx === u.x && ny === u.y) continue;
    if (Math.abs(nx - u.x) > 1 || Math.abs(ny - u.y) > 1) break;
    const a = u.y * b.W + u.x, c = ny * b.W + nx;
    if (nx < 0 || ny < 0 || nx >= b.W || ny >= b.H || !canStand(b, nx, ny, size, u.id, u.side)) break;
    if (b.level[c] > b.level[a] + 1 && !b.ladder[a] && !b.ladder[c]) break; // nobody is shoved up a wall
    occupy(b, u, 0); u.x = nx; u.y = ny; occupy(b, u, 1); u.under = false;
    moved++;
  }
  const drop = l0 - b.level[u.y * b.W + u.x];
  if (drop >= 2 && u.alive) damage(b, u, b.rng.int(drop * 2, drop * 4), null, 'ride'); // off the rim
  return moved;
}
// a ride's blow (no killer: the carnival's machinery)
function hurt(b, u, lo, hi) { if (hi > 0 && u.alive) damage(b, u, b.rng.int(lo, hi), null, 'ride'); }
// the ride's hits are gathered and told every few ticks, one event per ride
function hit(b, it, u, what) {
  const R = b.carnival.rides;
  let h = R.hits.get(it.id);
  if (!h) R.hits.set(it.id, (h = { it, ids: [], what, x: 0, y: 0 }));
  if (!h.ids.includes(u.id)) { h.ids.push(u.id); h.x = u.x; h.y = u.y; if (what) h.what = what; }
  stat(R, `${it.kind}:${what || 'hit'}`);
}
function flushHits(b, R, force) {
  if (!force && b.tick % 4) return;
  for (const h of R.hits.values()) b.events.push({ type: 'rideHit', kind: h.it.kind, item: h.it.id, zone: h.it.zone, ids: h.ids, what: h.what, x: h.x, y: h.y });
  R.hits.clear();
}
// a flanking squad caught by a spinner loses its swing
function unflank(b, u) {
  const sq = b.squads[u.squad];
  if (sq && sq.state === 'flank') { sq.state = 'advance'; stat(b.carnival.rides, 'flankBroken'); }
}

/** carry u on a ride: off the grid (u.aboard = CARN_RIDE) until t1, then set down at (x1, y1) */
function carry(b, it, u, mode, x1, y1, ticks, h = 0) {
  const R = b.carnival.rides;
  if (!onGround(u)) return false;
  occupy(b, u, 0);
  const i1 = Math.round(y1) * b.W + Math.round(x1);
  u.ride = { kind: it.kind, item: it.id, mode, x0: u.x, y0: u.y, x1, y1, l0: b.level[u.y * b.W + u.x], l1: b.level[i1] || 0, h, t0: b.tick, t1: b.tick + Math.max(1, ticks) };
  u.aboard = CARN_RIDE; u.rideTask = null;
  R.riders.push(u.id);
  return true;
}
function ridersTick(b, R) {
  if (!R.riders.length) return;
  const keep = [];
  for (const id of R.riders) {
    const u = b.units[id], r = u && u.ride;
    if (!u || !r) continue;
    if (!u.alive) { u.ride = null; u.aboard = -1; continue; }
    if (b.tick < r.t1) {
      // the passengers go with the car (shooters fire from it); in a tunnel, a barrel or the cannon they cannot
      const k = (b.tick - r.t0) / (r.t1 - r.t0);
      u.x = Math.max(0, Math.min(b.W - 1, Math.round(r.x0 + (r.x1 - r.x0) * k))); u.y = Math.max(0, Math.min(b.H - 1, Math.round(r.y0 + (r.y1 - r.y0) * k)));
      if (r.mode !== 'cable' && r.mode !== 'tower') u.cd = Math.max(u.cd, 2);
      keep.push(id); continue;
    }
    land(b, u, r);
  }
  R.riders = keep;
}
function land(b, u, r) {
  const size = u.def.size || 1;
  let spot = freeTileNear(b, Math.max(1, Math.min(b.W - 2, Math.round(r.x1))), Math.max(1, Math.min(b.H - 2, Math.round(r.y1))), size, u.side);
  if (!spot) spot = freeTileNear(b, r.x0, r.y0, size, u.side);
  u.aboard = -1; u.ride = null;
  if (!spot) { u.alive = false; u.hp = 0; b.events.push({ type: 'death', id: u.id, drowned: true }); return; }
  u.x = u.px = spot[0]; u.y = u.py = spot[1]; u.under = false;
  occupy(b, u, 1);
  u.landedFrom = r.kind;
  if (r.mode === 'arc') {
    // the human cannonball comes down hard, on whoever is there
    u.pinUntil = b.tick + 4;
    hurt(b, u, 1, 4);
    near(b, u.x, u.y, 3, (v) => { if (v !== u && v.alive && v.aboard < 0 && v.side !== u.side && (v.side < 2 || (v.foes && v.foes[u.side])) && cheb(v.x, v.y, u.x, u.y) <= 1) damage(b, v, b.rng.int(3, 8), u, 'ride'); });
  }
}

// ---------- errands: walk to a ride's boarding place (battle.js unitTick, for units with u.rideTask) ----------
function rideDuty(b, u) {
  const t = u.rideTask, C = b.carnival;
  if (!t || !C || t.until < b.tick || u.aboard >= 0) { u.rideTask = null; return false; }
  if (nearestEnemyDist(b, u, 4).d <= 3) return false; // a foe at hand comes first
  const it = C.items.get(t.item), st = it && it.state;
  const tiles = st && (t.end !== undefined ? st.ends[t.end].board : st.board);
  if (!tiles || !tiles.length) { u.rideTask = null; return false; }
  const f = field(b, `ride:${it.id}:${t.end ?? 0}`, 600, () => tiles);
  const here = f ? f[u.y * b.W + u.x] : 32767;
  if (here >= 32767) { u.rideTask = null; return false; }
  if (here > 0) walk(b, u, f, 1, 0);
  return true; // there: he waits for the car
}
// send up to `n` of a side's units (that pass `ok`) within `r` of (x, y) on an errand to the item
function recruit(b, it, side, x, y, r, n, ok, end) {
  let have = 0;
  const cand = [];
  near(b, x, y, r, (u) => {
    if (!onGround(u) || u.side !== side) return;
    if (u.rideTask) { if (u.rideTask.item === it.id) have++; return; }
    if (!ok(u) || u.squad < 0 || Math.hypot(cx(u) - x, cy(u) - y) > r) return;
    cand.push(u);
  });
  let sent = 0;
  for (const u of cand) {
    if (have + sent >= n) break;
    if (nearestEnemyDist(b, u, 7).d <= 6) continue;
    u.rideTask = { item: it.id, end, until: b.tick + 90 };
    sent++;
  }
  if (sent) stat(b.carnival.rides, `${it.kind}:errand`, sent);
  return sent;
}
// walkable tiles near a spot, to board from (on the ground, or any level when `anyLevel`)
function boardTiles(b, x, y, r, anyLevel) {
  const out = [];
  for (let yy = Math.round(y) - r; yy <= Math.round(y) + r; yy++) for (let xx = Math.round(x) - r; xx <= Math.round(x) + r; xx++) {
    if (!walkable(b, xx, yy)) continue;
    const i = yy * b.W + xx;
    if (b.door[i] >= 0 || (!anyLevel && b.level[i] > 1)) continue;
    out.push(i);
  }
  return out;
}
const onTiles = (b, u, set) => set.has(u.y * b.W + u.x);

// ---------- the step nudge (battle.js walk) ----------
// false: hold here (a squad anchored at a choke); a bias array: added to each next tile's distance; null: none
function steer(b, u) {
  const R = b.carnival && b.carnival.rides;
  if (!R || u.side > 1 || u.def.fly) return null;
  const sq = b.squads[u.squad];
  if (sq && sq.anchor && sq.anchor.until > b.tick && sq.state !== 'fallback' && cheb(u.x, u.y, sq.anchor.x, sq.anchor.y) <= 4) return false;
  if (u.rideTask) return null;
  const role = u.def.role;
  if (role === 'frontline' || role === 'siege') return null; // the frontline goes through, and anchors the chokes
  return quick(u) ? R.biasSk : R.biasOt;
}

// ---------- once a tick, before the rides' own ticks ----------
function manager(b) {
  const R = R_(b);
  if (R.tickAt === b.tick) return R;
  R.tickAt = b.tick;
  ridersTick(b, R);
  unitPass(b, R);
  if (b.tick % 10 === 0) anchorTick(b, R);
  trackRoutes(b, R);
  if (R.unwarded.length && b.tick % 5 === 0) R.unwarded = R.unwarded.filter((w) => { if (w.until > b.tick) return true; const u = b.units[w.id]; if (u && u.alive && (u.ward === -1 || u.ward === undefined)) u.ward = w.ward; return false; });
  if (R.illusions.length) illusionTick(b, R);
  return R;
}
// grease, the river lanes, the bumper tracks, the coaster rim: one look at the tile each man stands on
function unitPass(b, R) {
  const T = R.tile, W = b.W;
  for (const u of b.units) {
    if (!onGround(u)) continue;
    const i = u.y * W + u.x, f = T[i];
    if (!f) continue;
    if (f & GREASE) {
      if (quick(u)) unitBuff(b, u, 'grease', 2, { speed: 2 });
      else if (heavyFoot(u)) unitBuff(b, u, 'grease', 2, { speed: 0.6 });
      if (b.tick % 20 === 0) stat(R, 'greased');
    }
    if (f & TRACK && quick(u)) unitBuff(b, u, 'bumper', 2, { speed: 1.5 });
    if (f & RIM && shooter(u) && b.level[i] >= 2) { unitBuff(b, u, 'vantage', 2, { acc: 1.15, dmg: 1.1 }); if (b.tick % 20 === 0) stat(R, 'vantage'); }
    if (f & RIVER && R.river) {
      const it = R.river, medic = u.spec === 'medic';
      if (medic || b.rng.next() < 0.55) {
        const n = push(b, u, it.dx, it.dy, medic ? 2 : 1);
        if (n) { hit(b, it, u, medic ? 'medicSwept' : 'swept'); if (medic) unward(b, R, u); }
      }
    }
    if (f & SWIRL && R.swirl) {
      const it = R.swirl, [x, y] = it.c, dx = cx(u) - x, dy = cy(u) - y;
      if (b.rng.next() < 0.5 && push(b, u, -dy, dx, 1)) hit(b, it, u, 'spun');
      if ((b.tick + u.id) % 8 === 0 && push(b, u, dx, dy, 2)) { hit(b, it, u, 'flung'); hurt(b, u, 1, 3); if (u.spec === 'medic') unward(b, R, u); }
    }
  }
}
function unward(b, R, u) {
  if (u.ward === -1 || u.ward === undefined) return;
  R.unwarded.push({ id: u.id, ward: u.ward, until: b.tick + 40 });
  u.ward = -1; stat(R, 'medicsPulled');
}

// frontline squads anchor a door while the enemy comes on (released when he is close, or after 30 ticks)
function anchorTick(b, R) {
  for (const [sid, a] of R.anchors) {
    const sq = b.squads[sid];
    let close = false;
    if (sq && sq.alive > 0 && a.until > b.tick && sq.state !== 'fallback') near(b, a.x, a.y, 7, (v) => { if (!close && v.alive && v.aboard < 0 && v.side === 1 - a.side && cheb(v.x, v.y, a.x, a.y) <= 6) close = true; });
    if (!sq || sq.alive <= 0 || a.until <= b.tick || sq.state === 'fallback' || close) { if (sq) sq.anchor = null; R.anchors.delete(sid); }
  }
  if (!R.doors.length) return;
  const taken = new Set([...R.anchors.values()].map((a) => `${a.side}:${a.door}`));
  for (const sq of b.squads) {
    if (sq.side > 1 || sq.role !== 'frontline' || sq.alive < 3 || sq.anchor || (sq.anchorNext || 0) > b.tick || (sq.state !== 'advance' && sq.state !== 'hold')) continue;
    let door = null, dd = 5;
    for (const d of R.doors) { const k = Math.hypot(d.x - sq.cx, d.y - sq.cy); if (k < dd) { dd = k; door = d; } }
    if (!door || taken.has(`${sq.side}:${door.id}`)) continue;
    // the enemy on his way: some within 26 tiles of the door, none yet within 7 of the squad
    let coming = 0, close = false;
    near(b, door.x, door.y, 26, (v) => {
      if (!v.alive || v.aboard >= 0 || v.side !== 1 - sq.side) return;
      const d = Math.hypot(v.x - door.x, v.y - door.y);
      if (d <= 26) coming++;
      if (Math.hypot(v.x - sq.cx, v.y - sq.cy) < 7) close = true;
    });
    if (coming < 3 || close) continue;
    const a = { side: sq.side, door: door.id, x: Math.round(door.x), y: Math.round(door.y), until: b.tick + 30 };
    sq.anchor = a; sq.anchorNext = b.tick + 150;
    R.anchors.set(sq.id, a); taken.add(`${sq.side}:${door.id}`);
    stat(R, 'anchor');
    b.events.push({ type: 'anchor', squad: sq.id, side: sq.side, x: a.x, y: a.y });
  }
}
// a skirmisher squad that swings round the enemy's screen takes the nearest wide bumper track
function trackRoutes(b, R) {
  if (!R.tracks || !R.tracks.length) return;
  for (const sq of b.squads) {
    if (sq.state !== 'flank' || sq.trackRouted || sq.side > 1 || !sq.waypoint) continue;
    sq.trackRouted = true;
    let best = null, bd = 45;
    for (const t of R.tracks) { const d = Math.hypot(t.cx - sq.cx, t.cy - sq.cy); if (d < bd) { bd = d; best = t; } }
    if (!best) continue;
    const east = sq.waypoint.x > sq.cx, r = best.rect;
    const wx = east ? r.x + r.w - 2 : r.x + 1, wy = r.y + 1;
    if (!walkable(b, wx, wy)) continue;
    sq.waypoint = { x: wx, y: wy };
    sq.flankUntil = Math.max(sq.flankUntil, b.tick + 60);
    b.fields.delete(`w${sq.id}|${sq.side}`);
    stat(R, 'trackRoute');
  }
}

// ---------- the rides ----------
const IMPL = {};

// Teacup Trough: two great cups spin in the centre lane; whoever presses past them is shoved round
IMPL.teacups = {
  init(b, it) {
    const R = R_(b);
    it.angle = 0; it.spin = 0.25 * (it.side ? -1 : 1);
    it.state.cups = (it.cups || []).map((c) => ({ ...c, x0: c.x + (c.w - 1) / 2, y0: c.y + (c.h - 1) / 2 }));
    for (const c of it.state.cups) eachRect(b, { x: c.x - 2, y: c.y - 2, w: c.w + 4, h: c.h + 4 }, (i) => hazard(R, b, i, 2));
  },
  tick(b, it) {
    manager(b);
    it.angle += it.spin;
    if (b.tick % 2) return;
    for (const c of it.state.cups) near(b, c.x0, c.y0, c.w / 2 + 3, (u) => {
      if (!onGround(u)) return;
      const gx = Math.max(c.x - u.x, u.x - (c.x + c.w - 1), 0), gy = Math.max(c.y - u.y, u.y - (c.y + c.h - 1), 0);
      if (Math.max(gx, gy) < 1 || Math.max(gx, gy) > 2 || b.rng.next() > 0.4) return;
      const dx = u.x - c.x0, dy = u.y - c.y0, s = Math.sign(it.spin);
      if (push(b, u, -dy * s, dx * s, 1)) { hit(b, it, u, 'shoved'); unflank(b, u); if (b.rng.next() < 0.25) hurt(b, u, 1, 2); }
    });
  },
};

// Turnstile Turnpike: a revolving gate in the lane's door; it locks shut for a while each turn
const TURN = { cycle: 50, open: 32 };
IMPL.turnstile = {
  init(b, it) {
    R_(b);
    it.angle = 0; it.spin = 0; it.open = true; it.phase = 0;
    it.state.tiles = []; eachRect(b, it.door || { x: it.x, y: it.y, w: it.w || 1, h: it.h || 6 }, (i) => it.state.tiles.push(i));
    it.state.off = it.side ? 25 : 0;
  },
  tick(b, it) {
    manager(b);
    const k = (b.tick + it.state.off) % TURN.cycle, open = k < TURN.open;
    it.phase = k / TURN.cycle;
    if (open !== it.open) {
      it.open = open;
      b.passCache = null; // the flow fields see the lane open or shut from now on (battle.js bfs)
      if (!open) {
        // it slams shut: anyone in the gap is thrown clear, the way he was going
        for (const i of it.state.tiles) {
          const o = b.occ[i] - 1, u = o >= 0 ? b.units[o] : null;
          if (u && onGround(u)) { const dir = u.side === 0 ? 1 : -1; if (!push(b, u, dir, 0, 1)) push(b, u, -dir, 0, 1); hit(b, it, u, 'slammed'); hurt(b, u, 1, 3); }
        }
        stat(R_(b), 'turnstile:shut');
      }
    }
    // shut, the gap is a door nobody but the carnival may pass (re-laid each tick: rebuildGrid clears it)
    for (const i of it.state.tiles) { if (!open) b.door[i] = 2; else if (b.door[i] === 2) b.door[i] = -1; }
    it.spin = open ? 0.35 : 0; it.angle = open ? it.angle + it.spin : Math.round(it.angle / Math.PI) * Math.PI; // shut: back across the gap, as built
  },
};

// Bumper-tub tracks: the skirmishers' wide road (they run faster on it); the tubs bump everyone else off
IMPL.bumperTrack = {
  init(b, it) {
    const R = R_(b), r = it.rect;
    if (!r) return;
    (R.tracks ||= []).push({ rect: r, cx: r.x + r.w / 2, cy: r.y + r.h / 2, item: it.id });
    eachRect(b, r, (i) => { R.tile[i] |= TRACK; R.biasSk[i] = 0; });
    // in the lane round the track the quick keep to the track
    const z = b.carnival.zones[0], lane = (z.rects || []).find((q) => r.x >= q.x && r.y >= q.y && r.x + r.w <= q.x + q.w && r.y + r.h <= q.y + q.h);
    if (lane) eachRect(b, lane, (i) => { if (!(R.tile[i] & TRACK) && !R.cost[i]) R.biasSk[i] = Math.max(R.biasSk[i], 0.25); });
    it.cars = [0, 1].map((k) => { const x = r.x + (k ? r.w * 0.7 : r.w * 0.2); return { x, y: r.y + 1, px: x, py: r.y + 1, h: 0, a: 0, v: k ? -1.2 : 1.2 }; });
  },
  tick(b, it) {
    manager(b);
    const r = it.rect;
    if (!r) return;
    for (const c of it.cars) {
      c.px = c.x; c.py = c.y;
      c.x += c.v;
      if (c.x < r.x || c.x > r.x + r.w - 1) { c.v = -c.v; c.x = Math.max(r.x, Math.min(r.x + r.w - 1, c.x)); }
      c.a = c.v > 0 ? 0 : Math.PI;
      near(b, c.x, c.y, 2, (u) => {
        if (!onGround(u) || quick(u) || Math.abs(u.x - c.x) > 1 || Math.abs(u.y - c.y) > 1) return;
        const dy = u.y >= r.y + 1 ? 1 : -1;
        if (push(b, u, Math.sign(c.v) * 0.5, dy, 2)) { hit(b, it, u, 'bumped'); hurt(b, u, 1, 3); }
      });
    }
  },
};

// a spinner with arms: whoever the arm sweeps is knocked out, and a flanking swing is broken up
function armSpinner(arms, spin, kb, dmg) {
  return {
    init(b, it) {
      const R = R_(b), [x, y] = centre(b, it);
      it.state.c = [x, y]; it.angle = 0; it.spin = spin;
      eachDisc(b, x, y, (it.r || 4) + 1, (i) => hazard(R, b, i, 3));
      it.cars = Array.from({ length: arms }, () => ({ x, y, px: x, py: y, h: 0, a: 0 }));
    },
    tick(b, it) {
      manager(b);
      const [x, y] = it.state.c, r = it.r || 4;
      it.angle = (it.angle + it.spin) % TAU;
      it.cars.forEach((c, k) => {
        const a = it.angle + (k * TAU) / arms;
        // the scrambler's cars wheel on their own hubs as well
        const ex = arms === 3 ? Math.cos(-2.4 * it.angle + k) * 1.2 : 0, ey = arms === 3 ? Math.sin(-2.4 * it.angle + k) * 1.2 : 0;
        c.px = c.x; c.py = c.y; c.x = x + Math.cos(a) * r * (arms === 3 ? 0.7 : 1) + ex; c.y = y + Math.sin(a) * r * (arms === 3 ? 0.7 : 1) + ey; c.a = a;
      });
      near(b, x, y, r + 2, (u) => {
        if (!onGround(u)) return;
        const dx = cx(u) - x, dy = cy(u) - y, d = Math.hypot(dx, dy);
        if (d > r + 1.5 || d < 1.4) return;
        let struck = false;
        if (arms === 3) struck = it.cars.some((c) => Math.hypot(cx(u) - c.x, cy(u) - c.y) <= 1.3);
        else { const a = Math.atan2(dy, dx); for (let k = 0; k < arms && !struck; k++) { let da = a - (it.angle + (k * TAU) / arms); da = Math.atan2(Math.sin(da), Math.cos(da)); struck = Math.abs(da) < 0.45; } }
        if (!struck) return;
        const ang = arms === 3 ? b.rng.next() * TAU : 0; // the scrambler throws them every which way
        const moved = arms === 3 ? push(b, u, Math.cos(ang), Math.sin(ang), kb) : push(b, u, dx, dy, kb + (u.def.role === 'frontline' ? 1 : 0));
        if (moved) { hit(b, it, u, 'knocked'); hurt(b, u, dmg[0], dmg[1]); unflank(b, u); }
      });
    },
  };
}
IMPL.merryGoMaggot = armSpinner(4, 0.18, 2, [1, 4]);
IMPL.scrambler = armSpinner(3, 0.15, 2, [1, 3]);

// Stomach-Churner Tilt-a-Whirl: a grease disc, and its whirling cars send men sliding
IMPL.tiltAWhirl = {
  init(b, it) {
    const R = R_(b), [x, y] = centre(b, it), g = it.grease || { x, y, r: it.r || 5 };
    it.state.c = [x, y]; it.angle = 0; it.spin = 0.22;
    eachDisc(b, g.x, g.y, g.r, (i) => { R.tile[i] |= GREASE; });
    eachDisc(b, x, y, 4, (i) => { if (Math.hypot(i % b.W - x, ((i / b.W) | 0) - y) >= 2) hazard(R, b, i, 2); });
    it.cars = [0, 1, 2].map(() => ({ x, y, px: x, py: y, h: 0, a: 0 }));
  },
  tick(b, it) {
    manager(b);
    const [x, y] = it.state.c;
    it.angle = (it.angle + it.spin) % TAU;
    it.cars.forEach((c, k) => { const a = it.angle + (k * TAU) / 3; c.px = c.x; c.py = c.y; c.x = x + Math.cos(a) * 3; c.y = y + Math.sin(a) * 3; c.a = a + Math.sin(it.angle * 3 + k) * 0.8; });
    near(b, x, y, 5, (u) => {
      if (!onGround(u)) return;
      for (const c of it.cars) {
        if (Math.hypot(cx(u) - c.x, cy(u) - c.y) > 1.2) continue;
        const dx = cx(u) - x, dy = cy(u) - y;
        if (push(b, u, -dy + dx * 0.5, dx + dy * 0.5, 2)) { hit(b, it, u, 'slid'); hurt(b, u, 0, 2); }
        break;
      }
    });
  },
};

// Gravy-Boat Flume: a greased strip; the boats sweep whoever stands in their way downstream
const DIR = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
IMPL.gravyFlume = {
  init(b, it) {
    const R = R_(b), r = it.rect;
    if (!r) return;
    eachRect(b, r, (i) => { R.tile[i] |= GREASE; });
    const [dx, dy] = DIR[it.dir] || DIR.s;
    it.state.d = [dx, dy];
    it.cars = [0, 1, 2].map((k) => { const t = k / 3, x = r.x + (r.w - 1) / 2 + dx * t * r.w, y = (dy ? (dy > 0 ? r.y : r.y + r.h - 1) + dy * t * r.h : r.y + (r.h - 1) / 2); return { x, y, px: x, py: y, h: 0, a: Math.atan2(dy, dx) }; });
  },
  tick(b, it) {
    manager(b);
    const r = it.rect;
    if (!r) return;
    const [dx, dy] = it.state.d;
    for (const c of it.cars) {
      c.px = c.x; c.py = c.y;
      c.x += dx * 1.5; c.y += dy * 1.5;
      if (c.y > r.y + r.h - 1 || c.y < r.y || c.x > r.x + r.w - 1 || c.x < r.x) { c.x = dx > 0 ? r.x : dx < 0 ? r.x + r.w - 1 : c.x; c.y = dy > 0 ? r.y : dy < 0 ? r.y + r.h - 1 : c.y; c.px = c.x; c.py = c.y; }
      near(b, c.x, c.y, 2, (u) => { if (onGround(u) && Math.abs(u.x - c.x) <= 1 && Math.abs(u.y - c.y) <= 1.5 && push(b, u, dx, dy, 2)) { hit(b, it, u, 'swept'); hurt(b, u, 0, 2); } });
    }
  },
};

// Hall of Distorted Mirrors: walk-through, but no shot passes it (structures.js blocksLos); a skirmisher squad
// that passes through sends out illusions of itself, which draw fire and strike for nothing, then fade
const ILLUSION = { ttl: 40, per: 2, cap: 8, again: 80 };
IMPL.mirrorHall = {
  init(b, it) { R_(b); it.state.r = it.rect || { x: it.x - 4, y: it.y - 2, w: 9, h: 5 }; it.state.seen = new Map(); },
  tick(b, it) {
    const R = manager(b);
    if (b.tick % 3) return;
    const r = it.state.r, mx = r.x + r.w / 2, my = r.y + r.h / 2;
    near(b, mx, my, Math.max(r.w, r.h) / 2 + 2, (u) => {
      if (!onGround(u) || u.illusion || u.def.role !== 'skirmisher' || u.x < r.x || u.y < r.y || u.x >= r.x + r.w || u.y >= r.y + r.h) return;
      const sq = b.squads[u.squad];
      if (!sq || (it.state.seen.get(sq.id) || -1e9) + ILLUSION.again > b.tick) return;
      it.state.seen.set(sq.id, b.tick);
      if (R.illusions.filter((x) => x.side === u.side).length >= ILLUSION.cap) return;
      const made = [];
      for (let k = 0; k < ILLUSION.per; k++) {
        const spot = freeTileNear(b, u.x + (k ? 2 : -2), u.y + (u.side === 0 ? 1 : -1), u.def.size || 1, u.side);
        if (!spot) break;
        const v = spawnUnit(b, u.baseDef || u.def, u.side, spot[0], spot[1]);
        b.sides[u.side].initial--; // a phantom is no soldier: it is not counted in the army
        v.illusion = b.tick + ILLUSION.ttl; v.rank = 0; v.spec = 'line'; v.ammo = undefined; v.kills = 0;
        unitBuff(b, v, 'illusion', ILLUSION.ttl + 5, { dmg: 0, def: 0 });
        made.push(v);
      }
      if (!made.length) return;
      const nsq = addSquad(b, made, 'advance');
      if (nsq && sq.front) nsq.front = { ...sq.front };
      for (const v of made) R.illusions.push({ id: v.id, side: u.side, until: v.illusion });
      stat(R, 'illusions', made.length);
      b.events.push({ type: 'illusion', ids: made.map((v) => v.id), side: u.side, of: u.id, x: u.x, y: u.y });
    });
  },
  // an illusion struck by anything at all shatters
  onEvent(b, e) {
    if (e.type !== 'hit' || !e.hit) return;
    const u = b.units[e.id];
    if (u && u.illusion && u.alive) popIllusion(b, u);
  },
};
function popIllusion(b, u) {
  u.alive = false; u.hp = 0; occupy(b, u, 0);
  b.events.push({ type: 'illusion', ids: [u.id], side: u.side, pop: true, x: u.x, y: u.y });
}
function illusionTick(b, R) {
  R.illusions = R.illusions.filter((x) => {
    const u = b.units[x.id];
    if (!u || !u.alive) return false;
    if (b.tick < x.until) return true;
    popIllusion(b, u); return false;
  });
}

// Barrel-Roll Rapids: the river lane carries men downstream, the medics furthest (they lose their squads)
IMPL.barrelRapids = {
  init(b, it) {
    const R = R_(b), r = it.rect;
    if (!r) return;
    const [dx, dy] = DIR[it.dir] || DIR.s;
    it.dx = dx; it.dy = dy; R.river = it;
    eachRect(b, r, (i) => { R.tile[i] |= RIVER; hazard(R, b, i, 1); });
    it.cars = [0, 1, 2, 3].map((k) => { const x = r.x + 1 + ((k % 2) - 0.5) * 0.8, y = r.y + (k / 4) * r.h; return { x, y, px: x, py: y, h: 0, a: k }; });
  },
  tick(b, it) {
    manager(b);
    const r = it.rect;
    if (!r) return;
    for (const c of it.cars) { c.px = c.x; c.py = c.y; c.y += it.dy * 1.2; c.a += 0.5; if (c.y > r.y + r.h - 1) { c.y = r.y; c.py = c.y; } }
  },
};

// Yeast-Vat Centrifuge: a whirling ford round the vat spins men about and flings them out
IMPL.yeastCentrifuge = {
  init(b, it) {
    const R = R_(b), [x, y] = centre(b, it);
    it.c = [x, y]; it.angle = 0; it.spin = 0.3; R.swirl = it;
    eachDisc(b, x, y, (it.r || 3) + 1, (i) => { R.tile[i] |= SWIRL; hazard(R, b, i, 2); });
  },
  tick(b, it) { manager(b); it.angle = (it.angle + it.spin) % TAU; },
};

// Whip-Worm Rollercoaster: a car round the amphitheatre's high rim; shooters ride it up to the rim (a vantage:
// +range from the height, and a steadier aim), and whoever stands on the track in its way is knocked aside
IMPL.rollercoaster = {
  init(b, it) {
    const R = R_(b), L = it.loop;
    if (!L) return;
    // the track: the middle of the rim, all the way round
    const path = [], x0 = L.x + 1, y0 = L.y + 1, x1 = L.x + L.w - 2, y1 = L.y + L.h - 2;
    for (let x = x0; x <= x1; x++) path.push([x, y0]);
    for (let y = y0 + 1; y <= y1; y++) path.push([x1, y]);
    for (let x = x1 - 1; x >= x0; x--) path.push([x, y1]);
    for (let y = y1 - 1; y > y0; y--) path.push([x0, y]);
    it.state.path = path;
    eachRect(b, { x: L.x - 1, y: L.y - 1, w: L.w + 2, h: L.h + 2 }, (i, x, y) => { if (b.level[i] >= 2) R.tile[i] |= RIM; void x; void y; });
    const st = it.station || { x: it.x, y: it.y };
    it.state.board = boardTiles(b, st.x, st.y - 2, 2, false).filter((i) => b.level[i] === 0);
    if (!it.state.board.length) it.state.board = boardTiles(b, st.x, st.y, 3, false);
    it.state.boardSet = new Set(it.state.board);
    it.state.si = path.reduce((bi, p, k) => (Math.hypot(p[0] - st.x, p[1] - st.y) < Math.hypot(path[bi][0] - st.x, path[bi][1] - st.y) ? k : bi), 0);
    it.state.pos = it.state.si;
    const p = path[it.state.si];
    it.cars = [{ x: p[0], y: p[1], px: p[0], py: p[1], h: it.level || 2, a: 0 }];
  },
  tick(b, it) {
    manager(b);
    const st = it.state, path = st.path;
    if (!path) return;
    const n = path.length, c = it.cars[0];
    st.pos = (st.pos + 2) % n;
    const p = path[Math.floor(st.pos)], q = path[(Math.floor(st.pos) + 1) % n];
    c.px = c.x; c.py = c.y; c.x = p[0]; c.y = p[1]; c.a = Math.atan2(q[1] - p[1], q[0] - p[0]);
    it.phase = st.pos / n;
    // the car on the track: whoever is in its way is knocked aside (perhaps off the rim)
    near(b, c.x, c.y, 2, (u) => {
      if (!onGround(u) || cheb(u.x, u.y, c.x, c.y) > 0 || b.level[u.y * b.W + u.x] < 2) return;
      if (push(b, u, -Math.sin(c.a), Math.cos(c.a), 1)) { hit(b, it, u, 'runDown'); hurt(b, u, 2, 5); }
    });
    // at the station it takes on shooters waiting below, and sets them on the rim a third of the way round
    const at = (st.pos - st.si + n) % n;
    if (at < 2) {
      const drop = path[(st.si + Math.floor(n / 3)) % n];
      let k = 0;
      for (const i of st.board) {
        const o = b.occ[i] - 1, u = o >= 0 ? b.units[o] : null;
        if (!u || !onGround(u) || k >= 4) continue;
        if (!shooter(u) && !u.rideTask) continue;
        if (carry(b, it, u, 'cable', drop[0], drop[1], Math.floor(n / 3 / 2), 2)) k++;
      }
      if (k) { stat(R_(b), 'rollercoaster:carried', k); b.events.push({ type: 'launched', kind: it.kind, item: it.id, mode: 'cable', ids: b.carnival.rides.riders.slice(-k), side: -1, x: c.x, y: c.y, tx: drop[0], ty: drop[1] }); }
    }
    if (b.tick % 40 === 7) for (const side of [0, 1]) recruit(b, it, side, it.station?.x ?? it.x, it.station?.y ?? it.y, 26, 6, (u) => shooter(u) && b.level[u.y * b.W + u.x] === 0);
  },
};

// Bone-Grinder Rotor: the centre of the mud pit churns whoever stands in it
IMPL.boneGrinder = {
  init(b, it) {
    const R = R_(b), [x, y] = centre(b, it);
    it.state.c = [x, y]; it.angle = 0; it.spin = 0.4;
    eachDisc(b, x, y, it.r || 3, (i) => hazard(R, b, i, 4));
  },
  tick(b, it) {
    manager(b);
    it.angle = (it.angle + it.spin) % TAU;
    if (b.tick % 3) return;
    const [x, y] = it.state.c, r = it.r || 3;
    near(b, x, y, r + 1, (u) => {
      if (!onGround(u) || Math.hypot(cx(u) - x, cy(u) - y) > r) return;
      hit(b, it, u, 'ground'); hurt(b, u, 2, 6);
      if (u.alive && b.rng.next() < 0.3) push(b, u, x - cx(u), y - cy(u), 1);
    });
  },
};

// Tunnel of Lumps: raiders and skirmishers who reach its mouth come out at the enemy's backline
IMPL.tunnelOfLumps = {
  init(b, it) {
    R_(b);
    const [x, y] = centre(b, it);
    it.state.c = [x, y]; it.state.board = boardTiles(b, x, y, 3, false); it.state.boardSet = new Set(it.state.board);
    it.phase = 0;
  },
  tick(b, it) {
    manager(b);
    it.phase = (b.tick % 20) / 20;
    if (b.tick % 2 === 0) {
      const byExit = new Map();
      for (const i of it.state.board) {
        const o = b.occ[i] - 1, u = o >= 0 ? b.units[o] : null;
        if (!u || !onGround(u) || !(raider(u) || u.rideTask)) continue;
        const ex = (it.exits || []).find((e) => e.side === 1 - u.side);
        if (!ex) continue;
        if (carry(b, it, u, 'tunnel', ex.x, ex.y, 10)) { if (!byExit.has(ex)) byExit.set(ex, []); byExit.get(ex).push(u); }
      }
      for (const [ex, us] of byExit) { stat(R_(b), 'tunnelOfLumps:carried', us.length); b.events.push({ type: 'launched', kind: it.kind, item: it.id, mode: 'tunnel', ids: us.map((u) => u.id), side: us[0].side, x: it.state.c[0], y: it.state.c[1], tx: ex.x, ty: ex.y }); }
    }
    if (b.tick % 40 === 13) for (const side of [0, 1]) recruit(b, it, side, it.state.c[0], it.state.c[1], 34, 6, raider);
  },
};

// a car that shuttles between two ends: it waits at each end, then crosses in `cross` ticks
function shuttle(it, b, cross, dwell) {
  const per = 2 * (cross + dwell), k = b.tick % per;
  // 0..dwell: at a; then crossing a->b; then at b; then crossing b->a
  if (k < dwell) return { at: 0, t: 0 };
  if (k < dwell + cross) return { at: -1, t: (k - dwell) / cross, dir: 1 };
  if (k < 2 * dwell + cross) return { at: 1, t: 1 };
  return { at: -1, t: 1 - (k - 2 * dwell - cross) / cross, dir: -1 };
}

// Gallery Gondolas: a cable car over the lines; raiders and skirmishers board at either end and are set down at
// the other (shooters fire from the car on the way)
const GONDOLA = { cross: 28, dwell: 8 };
IMPL.galleryGondolas = {
  init(b, it) {
    R_(b);
    const ends = [it.a, it.b].filter(Boolean);
    it.state.ends = ends.map((e) => { const board = boardTiles(b, e.x + 0.5, e.y + 0.5, 3, false); return { x: e.x + 0.5, y: e.y + 0.5, board, set: new Set(board) }; });
    const e = it.state.ends[0] || { x: it.x, y: it.y };
    it.cars = [{ x: e.x, y: e.y, px: e.x, py: e.y, h: 4, a: 0 }];
  },
  tick(b, it) {
    manager(b);
    const E = it.state.ends;
    if (E.length < 2) return;
    const s = shuttle(it, b, GONDOLA.cross, GONDOLA.dwell), c = it.cars[0];
    c.px = c.x; c.py = c.y; c.x = E[0].x + (E[1].x - E[0].x) * s.t; c.y = E[0].y + (E[1].y - E[0].y) * s.t; c.a = Math.atan2(E[1].y - E[0].y, E[1].x - E[0].x);
    it.phase = s.t;
    // the last tick at an end: those waiting there step aboard and ride to the other end
    const per = 2 * (GONDOLA.cross + GONDOLA.dwell), k = b.tick % per;
    if (k === GONDOLA.dwell - 1 || k === 2 * GONDOLA.dwell + GONDOLA.cross - 1) {
      const from = k === GONDOLA.dwell - 1 ? 0 : 1, to = E[1 - from], got = [];
      for (const i of E[from].board) {
        const o = b.occ[i] - 1, u = o >= 0 ? b.units[o] : null;
        if (!u || !onGround(u) || got.length >= 6 || !(raider(u) || u.rideTask)) continue;
        if (carry(b, it, u, 'cable', to.x, to.y, GONDOLA.cross + 1, 0)) got.push(u.id);
      }
      if (got.length) { stat(R_(b), 'galleryGondolas:carried', got.length); b.events.push({ type: 'launched', kind: it.kind, item: it.id, mode: 'cable', ids: got, side: b.units[got[0]].side, x: E[from].x, y: E[from].y, tx: to.x, ty: to.y }); }
    }
    if (b.tick % 40 === 21) for (const side of [0, 1]) {
      // each side boards at the end nearer its own gate, to be carried toward the enemy's
      const gate = b.carnival.gates.find((g) => g.side === side), end = gate && Math.hypot(E[0].x - gate.x, E[0].y - gate.y) < Math.hypot(E[1].x - gate.x, E[1].y - gate.y) ? 0 : 1;
      recruit(b, it, side, E[end].x, E[end].y, 30, 5, raider, end);
    }
  },
};

// Rot-Fly Aerial Gondola: crosses the beast pens dropping corrosive pollen on engineers at their work below
IMPL.flyGondola = {
  init(b, it) {
    R_(b);
    const a = it.a || { x: it.x, y: it.y }, c = it.b || a;
    it.state.ends = [[a.x + 0.5, a.y + 0.5], [c.x + 0.5, c.y + 0.5]];
    it.cars = [{ x: a.x, y: a.y, px: a.x, py: a.y, h: 4, a: 0 }];
  },
  tick(b, it) {
    manager(b);
    const [A, B] = it.state.ends, s = shuttle(it, b, 40, 4), c = it.cars[0];
    c.px = c.x; c.py = c.y; c.x = A[0] + (B[0] - A[0]) * s.t; c.y = A[1] + (B[1] - A[1]) * s.t; c.a = Math.atan2(B[1] - A[1], B[0] - A[0]);
    it.phase = s.t;
    if (b.tick % 4) return;
    near(b, c.x, c.y, 4, (u) => {
      if (!onGround(u)) return;
      const d = Math.hypot(cx(u) - c.x, cy(u) - c.y), still = u.x === u.px && u.y === u.py;
      if (!(u.spec === 'engineer' && d <= 3 && still) && !(still && d <= 2 && b.rng.next() < 0.3)) return;
      if (!u.poison) u.poison = { dmg: 2, left: 4, next: b.tick + 5 };
      hit(b, it, u, 'pollen'); hurt(b, u, 1, 2);
    });
  },
};

// Centipede Express: tunnels from burrow to burrow under the pens; it bursts up through any barricade at the far
// end, and carries whoever waits at a burrow to the other
const CENTI = { cross: 12, dwell: 6 };
IMPL.centipedeExpress = {
  init(b, it) {
    R_(b);
    it.state.ends = (it.burrows || []).map((e) => { const board = boardTiles(b, e.x + 0.5, e.y + 0.5, 2, false); return { x: e.x + 0.5, y: e.y + 0.5, board }; });
    const e = it.state.ends[0] || { x: it.x, y: it.y };
    it.cars = Array.from({ length: 6 }, () => ({ x: e.x, y: e.y, px: e.x, py: e.y, h: 0, a: 0, under: true }));
  },
  tick(b, it) {
    manager(b);
    const E = it.state.ends;
    if (E.length < 2) return;
    const s = shuttle(it, b, CENTI.cross, CENTI.dwell);
    const a = Math.atan2(E[1].y - E[0].y, E[1].x - E[0].x);
    it.cars.forEach((c, k) => {
      const t = Math.max(0, Math.min(1, s.t - (s.dir || 0) * k * 0.04));
      c.px = c.x; c.py = c.y; c.x = E[0].x + (E[1].x - E[0].x) * t; c.y = E[0].y + (E[1].y - E[0].y) * t; c.a = s.dir === -1 ? a + Math.PI : a; c.under = s.at < 0;
    });
    it.phase = s.t;
    const per = 2 * (CENTI.cross + CENTI.dwell), k = b.tick % per;
    // it surfaces: barricades over the burrow are burst, and anyone on it is thrown
    if (k === 0 || k === CENTI.dwell + CENTI.cross) {
      const e = E[k === 0 ? 0 : 1];
      b.structures.forEach((st, idx) => {
        if (st.destroyed || !st.hp || st.side === undefined || st.side === null || STRUCTURES[st.type].weapon) return;
        if (Math.hypot(st.x + (st.w - 1) / 2 - e.x, st.y + (st.h - 1) / 2 - e.y) <= 4) { damageStructure(b, idx, 80, null); stat(R_(b), 'centipede:burst'); }
      });
      near(b, e.x, e.y, 2, (u) => { if (onGround(u) && Math.hypot(cx(u) - e.x, cy(u) - e.y) <= 1.6 && push(b, u, cx(u) - e.x, cy(u) - e.y, 2)) { hit(b, it, u, 'burst'); hurt(b, u, 2, 5); } });
    }
    // the last tick at a burrow: those waiting ride it to the other
    if (k === CENTI.dwell - 1 || k === 2 * CENTI.dwell + CENTI.cross - 1) {
      const from = k === CENTI.dwell - 1 ? 0 : 1, to = E[1 - from], got = [];
      for (const i of E[from].board) {
        const o = b.occ[i] - 1, u = o >= 0 ? b.units[o] : null;
        if (!u || !onGround(u) || got.length >= 8 || (u.def.size || 1) > 1 || u.def.role === 'siege') continue;
        if (carry(b, it, u, 'tunnel', to.x, to.y, CENTI.cross + 1)) got.push(u.id);
      }
      if (got.length) { stat(R_(b), 'centipedeExpress:carried', got.length); b.events.push({ type: 'launched', kind: it.kind, item: it.id, mode: 'tunnel', ids: got, side: b.units[got[0]].side, x: E[from].x, y: E[from].y, tx: to.x, ty: to.y }); }
    }
    if (b.tick % 40 === 29) for (const side of [0, 1]) for (let end = 0; end < 2; end++) recruit(b, it, side, E[end].x, E[end].y, 22, 3, raider, end);
  },
};

// Ferris Wheel of Fortune: every 50 ticks it rolls the weather for the whole map: acid rain (1 hp, by chance, to men
// in the open, twice in the turn), a healing mist (+1 hp per 10 ticks for half the turn), a blinding fog (aim x0.85).
// The side holding the wagon-slum is spared the acid and the fog, and its men mend twice as fast in the mist.
const WEATHER = {
  acidRain: { name: 'acid rain' },
  healingMist: { name: 'a healing mist' },
  blindFog: { name: 'a blinding fog' },
};
IMPL.ferrisWheel = {
  init(b, it) { R_(b); it.angle = 0; it.spin = TAU / 50 / 4; it.weather = null; it.state.last = null; },
  tick(b, it, z) {
    const R = manager(b), every = it.every || 50, C = b.carnival;
    it.angle = (it.angle + it.spin) % TAU; it.phase = (b.tick % every) / every;
    const p = zonePoint(b, z), holder = p && (p.side === 0 || p.side === 1) ? p.side : -1;
    if (b.tick % every === 0) {
      const keys = Object.keys(WEATHER).filter((k) => k !== it.state.last);
      const key = keys[b.rng.int(0, keys.length - 1)];
      it.state.last = key; it.weather = { key, until: b.tick + every, spared: holder };
      C.flags.weather = it.weather;
      for (const side of [0, 1]) {
        if (key === 'healingMist') armyBuff(b, side, 'healingMist', Math.round(every / 2), { regen: side === holder ? 2 : 1 });
        if (key === 'blindFog' && side !== holder) armyBuff(b, side, 'blindFog', every, { acc: 0.85 });
      }
      stat(R, `weather:${key}`);
      b.events.push({ type: 'weather', key, name: WEATHER[key].name, ticks: every, spared: holder, x: it.x, y: it.y });
    }
    // acid rain eats at everyone in the open, twice in its turn
    const w = it.weather;
    if (w && w.key === 'acidRain' && w.until > b.tick && b.tick % 25 === 5) {
      let n = 0;
      for (const u of b.units) {
        if (!onGround(u) || u.side === holder || u.illusion || b.cover[u.y * b.W + u.x] || b.rng.next() > 0.5) continue;
        damage(b, u, 1, null, 'acid'); n++;
      }
      stat(R, 'acid', n);
    }
  },
};

// the piers: single file comes from their own width (1 tile); they are marked so the pendulum knows its pier
IMPL.piers = {
  init(b, it) { const R = R_(b); let n = 0; for (const r of it.list || []) eachRect(b, r, (i) => { R.tile[i] |= PIER; n++; }); it.tiles = n; },
  tick(b) { manager(b); },
};

// Pendulum of Phlegm: swings across the pier; whoever it catches goes into the deep water: some drown, the rest
// swim back to the boards battered and slowed
const PEND = { period: 24, rows: 3 };
IMPL.pendulum = {
  init(b, it) {
    const R = R_(b), p = it.pier || { x: Math.floor(it.x), y: it.y - 10, w: 2, h: 22 };
    it.state.p = p; it.state.last = -99; it.angle = 0; it.phase = 0;
    const y0 = Math.round(it.y);
    eachRect(b, { x: p.x, y: y0 - PEND.rows, w: p.w, h: PEND.rows * 2 + 1 }, (i) => hazard(R, b, i, 2));
    it.cars = [{ x: it.x, y: it.y, px: it.x, py: it.y, h: 2, a: 0 }];
  },
  tick(b, it) {
    manager(b);
    const p = it.state.p, span = it.span || 7, ph = ((b.tick % PEND.period) / PEND.period) * TAU;
    const off = Math.sin(ph) * span, c = it.cars[0];
    it.phase = ph / TAU; it.angle = Math.sin(ph) * 0.9;
    c.px = c.x; c.py = c.y;
    if (it.axis === 'y') { c.y = it.y + off; c.x = it.x; } else { c.x = it.x + off; c.y = it.y; }
    const mid = p.x + (p.w - 1) / 2;
    if (Math.abs(c.x - mid) > 1.3 || b.tick - it.state.last < 4) return;
    it.state.last = b.tick;
    const dir = Math.cos(ph) >= 0 ? 1 : -1, y0 = Math.round(it.y), drowned = [], swam = [];
    for (let y = y0 - PEND.rows; y <= y0 + PEND.rows; y++) for (let x = p.x; x < p.x + p.w; x++) {
      const o = b.occ[y * b.W + x] - 1, u = o >= 0 ? b.units[o] : null;
      if (!u || !onGround(u)) continue;
      // over the side: into the water beside the pier
      const sx = dir > 0 ? p.x + p.w : p.x - 1;
      let risk = 0.35 + (heavyFoot(u) ? 0.25 : 0) - (quick(u) ? 0.15 : 0) + ((u.def.size || 1) > 1 ? 0.2 : 0);
      if (u.def.amphibious || u.cbs?.amphibious) risk = 0;
      if (b.rng.next() < risk) {
        // through damage(), so commanders, the wounded and the tallies all hear of it; the body is lost in the mere
        const n = b.events.length;
        damage(b, u, u.hp, null, 'drown');
        for (let q = n; q < b.events.length; q++) if (b.events[q].type === 'death' && b.events[q].id === u.id) b.events[q].drowned = true;
        drowned.push(u.id);
      } else {
        hurt(b, u, 1, 4);
        if (!u.alive) continue;
        u.pinUntil = b.tick + 10;
        if (carry(b, it, u, 'swim', sx, y, 6)) { u.ride.x0 = sx; u.ride.y0 = y; u.ride.l0 = 0; swam.push(u.id); }
      }
    }
    if (drowned.length || swam.length) {
      const R = R_(b);
      stat(R, 'pendulum:drowned', drowned.length); stat(R, 'pendulum:swam', swam.length);
      b.events.push({ type: 'rideHit', kind: it.kind, item: it.id, zone: it.zone, ids: drowned.concat(swam), drowned, swam, what: 'swept', x: c.x, y: c.y });
    }
  },
};

// Drop-Tower of Despair: shuttles raiders and skirmishers from the plaza up to the tower's top tier
const DROP = { up: 8, top: 6, down: 8, base: 8 };
IMPL.dropTower = {
  init(b, it) {
    R_(b);
    const base = it.base || { x: it.x, y: it.y }, top = it.top || base;
    it.state.base = base; it.state.top = top;
    it.state.board = boardTiles(b, base.x, base.y, 3, false).filter((i) => b.level[i] === 0);
    const [x, y] = centre(b, it);
    it.cars = [{ x, y, px: x, py: y, h: 0, a: 0 }];
  },
  tick(b, it, z) {
    manager(b);
    const per = DROP.base + DROP.up + DROP.top + DROP.down, k = b.tick % per, c = it.cars[0];
    const lv = (it.top && it.top.level) || 3;
    c.py = c.y; c.px = c.x;
    c.h = k < DROP.base ? 0 : k < DROP.base + DROP.up ? ((k - DROP.base) / DROP.up) * lv : k < DROP.base + DROP.up + DROP.top ? lv : lv * (1 - (k - DROP.base - DROP.up - DROP.top) / DROP.down);
    it.phase = k / per;
    if (k === DROP.base - 1) {
      const got = [], t = it.state.top;
      for (const i of it.state.board) {
        const o = b.occ[i] - 1, u = o >= 0 ? b.units[o] : null;
        if (!u || !onGround(u) || got.length >= 6 || !(raider(u) || u.rideTask)) continue;
        if (carry(b, it, u, 'tower', t.x, t.y, DROP.up + 1)) got.push(u.id);
      }
      if (got.length) { stat(R_(b), 'dropTower:carried', got.length); b.events.push({ type: 'launched', kind: it.kind, item: it.id, mode: 'tower', ids: got, side: b.units[got[0]].side, x: it.state.base.x, y: it.state.base.y, tx: t.x, ty: t.y }); }
    }
    if (b.tick % 40 === 3) {
      const p = zonePoint(b, z);
      for (const side of [0, 1]) if (!p || p.side !== side) recruit(b, it, side, it.state.base.x, it.state.base.y, 30, 6, raider);
    }
  },
};

// Human Cannonball Mortar: a squad that steps up to it is shot across the arena into the enemy's half
const CANNON = { reload: 30, flight: 6, reach: 8 };
IMPL.cannonball = {
  init(b, it) {
    R_(b);
    const m = it.mortar || { x: Math.floor(it.x), y: Math.floor(it.y), w: 2, h: 2 };
    it.state.m = m; it.fired = -99; it.aim = 0;
    it.state.board = [];
    for (let y = m.y - 1; y <= m.y + m.h; y++) for (let x = m.x - 1; x <= m.x + m.w; x++) if ((x < m.x || y < m.y || x >= m.x + m.w || y >= m.y + m.h) && walkable(b, x, y)) it.state.board.push(y * b.W + x);
  },
  tick(b, it) {
    manager(b);
    const m = it.state.m, mx = m.x + (m.w - 1) / 2, my = m.y + (m.h - 1) / 2;
    if (b.tick - it.fired >= CANNON.reload) {
      let who = null;
      for (const i of it.state.board) { const o = b.occ[i] - 1, u = o >= 0 ? b.units[o] : null; if (u && onGround(u) && u.squad >= 0) { who = u; break; } }
      if (who) {
        const land = (it.land || []).find((l) => l.side === who.side) || { x: mx + (who.side === 0 ? 12 : -12), y: my };
        const sq = b.squads[who.squad], ids = [];
        for (const id of sq.members) {
          const u = b.units[id];
          if (!u || !onGround(u) || cheb(u.x, u.y, mx, my) > CANNON.reach || ids.length >= 8) continue;
          const k = ids.length, tx = land.x + ((k % 3) - 1) * 1.5, ty = land.y + (Math.floor(k / 3) - 1) * 1.5;
          if (carry(b, it, u, 'arc', tx, ty, CANNON.flight + (k % 3), 8)) ids.push(id);
        }
        if (ids.length) {
          it.fired = b.tick; it.aim = Math.atan2(land.y - my, land.x - mx);
          stat(R_(b), 'cannonball:launched', ids.length);
          b.events.push({ type: 'launched', kind: it.kind, item: it.id, mode: 'arc', ids, side: who.side, squad: sq.id, x: mx, y: my, tx: land.x, ty: land.y });
        }
      }
    }
    // a squad close by now and then makes for the cannon
    if (b.tick % 90 === 17) for (const side of [0, 1]) {
      if (b.units.some((u) => u.rideTask && u.rideTask.item === it.id && u.side === side && u.alive)) continue;
      const sq = b.squads.find((s) => s.side === side && s.alive >= 3 && (s.role === 'frontline' || s.role === 'skirmisher') && Math.hypot(s.cx - mx, s.cy - my) < 18 && s.state !== 'fallback');
      if (!sq) continue;
      let n = 0;
      for (const id of sq.members) { const u = b.units[id]; if (u && onGround(u) && !u.rideTask) { u.rideTask = { item: it.id, until: b.tick + 60 }; n++; } }
      if (n) stat(R_(b), 'cannonball:errand', n);
    }
  },
};

// Trapeze-Wheel of Death: rotating bars overhead; fliers and acrobats over the centre fight from them with a
// bonus, and rain fire onto the ring below
IMPL.trapezeWheel = {
  init(b, it) {
    R_(b);
    it.angle = 0; it.spin = 0.06;
    const x = it.x, y = it.y;
    it.cars = [0, 1, 2, 3].map(() => ({ x, y, px: x, py: y, h: 4, a: 0 }));
  },
  tick(b, it) {
    manager(b);
    const x = it.x, y = it.y, r = it.r || 10;
    it.angle = (it.angle + it.spin) % TAU;
    it.cars.forEach((c, k) => { const a = it.angle + (k * TAU) / 4; c.px = c.x; c.py = c.y; c.x = x + Math.cos(a) * r; c.y = y + Math.sin(a) * r; c.a = a + Math.PI / 2; });
    const aloft = [[], [], []];
    near(b, x, y, r + 3, (u) => {
      if (!u.alive || u.aboard >= 0 || !(u.def.fly || /acrobat/i.test(u.def.id || '')) || Math.hypot(cx(u) - x, cy(u) - y) > r + 2) return;
      unitBuff(b, u, 'trapeze', 3, { dmg: 1.25, acc: 1.15, rate: 1.15 });
      aloft[Math.min(2, u.side)].push(u);
    });
    if (b.tick % 6) return;
    for (let s = 0; s < 3; s++) {
      if (!aloft[s].length) continue;
      const from = aloft[s][b.rng.int(0, aloft[s].length - 1)], foes = [];
      near(b, x, y, 7, (v) => { if (v.alive && v.aboard < 0 && !v.def.fly && (s < 2 ? v.side !== s && (v.side < 2 || (v.foes && v.foes[s])) : v.side < 2 && from.foes && from.foes[v.side]) && Math.hypot(cx(v) - x, cy(v) - y) <= 6) foes.push(v); });
      if (!foes.length) continue;
      const v = foes[b.rng.int(0, foes.length - 1)];
      damage(b, v, b.rng.int(3, 8), from, 'ride');
      hit(b, it, v, 'fireFromAbove');
      stat(R_(b), 'trapezeWheel:aloft', aloft[s].length);
    }
  },
};

// the hits gathered over the tick are told after the blows have landed (carnivalLate calls onEvent; the first
// ride that hears the tick's events flushes them)
for (const k of Object.keys(IMPL)) {
  const impl = IMPL[k], own = impl.onEvent;
  impl.onEvent = (b, e, it, z) => {
    const R = b.carnival.rides;
    if (R && R.flushAt !== b.tick) { R.flushAt = b.tick; flushHits(b, R); }
    if (own) own(b, e, it, z);
  };
}

/** carnival.js calls this once its modules load: every ride kind the map places */
export function registerRides(register) { for (const k of Object.keys(IMPL)) register(k, IMPL[k]); }
export const RIDE_KINDS = Object.keys(IMPL);

// ---------- ticker lines (src/render/landView.js, through rideView.js) ----------
const RIDE_NAMES = {
  teacups: 'the Teacup Trough', turnstile: 'the Turnstile Turnpike', bumperTrack: 'the bumper-tubs', merryGoMaggot: 'the Merry-Go-Maggot',
  scrambler: 'the Scrambler of Scabs', tiltAWhirl: 'the Stomach-Churner Tilt-a-Whirl', gravyFlume: 'the Gravy-Boat Flume', mirrorHall: 'the Hall of Distorted Mirrors',
  barrelRapids: 'the Barrel-Roll Rapids', yeastCentrifuge: 'the Yeast-Vat Centrifuge', rollercoaster: 'the Whip-Worm Rollercoaster', boneGrinder: 'the Bone-Grinder Rotor',
  tunnelOfLumps: 'the Tunnel of Lumps', galleryGondolas: 'the Gallery Gondolas', flyGondola: 'the Rot-Fly Gondola', centipedeExpress: 'the Centipede Express',
  ferrisWheel: 'the Ferris Wheel of Fortune', piers: 'the piers', pendulum: 'the Pendulum of Phlegm', dropTower: 'the Drop-Tower of Despair',
  cannonball: 'the Human Cannonball Mortar', trapezeWheel: 'the Trapeze-Wheel of Death',
};
export function rideName(kind) { return RIDE_NAMES[kind] || kind; }
const WHAT = {
  shoved: 'shoves {n} aside', slammed: 'slams shut on {n}', bumped: 'bump {n} off the track', knocked: 'knocks {n} flying', slid: 'sends {n} sliding across the grease',
  swept: 'sweeps {n} away', medicSwept: 'carries {n} medics away from their squads', spun: 'spins {n} round', flung: 'flings {n} out of the swirl', runDown: 'runs down {n} on the rim',
  ground: 'grinds {n} in the mud pit', pollen: 'drops pollen on {n} below', burst: 'bursts up under {n}', fireFromAbove: 'rains fire on the ring from the trapeze',
};
const said = new WeakMap();
/** the ticker line for a ride event, or null: { side, text } (side 2 is the carnival's colour) */
export function rideLine(b, e) {
  const S = said.get(b) || (said.set(b, {}), said.get(b));
  const once = (key, gap) => { if ((S[key] ?? -1e9) + gap > b.tick) return false; S[key] = b.tick; return true; };
  const who = (s) => (b.sides[s] ? b.sides[s].name : 'the carnival');
  switch (e.type) {
    case 'rideHit': {
      if (e.kind === 'pendulum') {
        if (!once('pend', 15)) return null;
        const d = (e.drowned || []).length, s = (e.swam || []).length;
        return { side: 2, text: `The Pendulum of Phlegm sweeps the pier: ${d ? `${d} drown in the black mere` : 'nobody drowns'}${s ? `, ${s} swim back to the boards` : ''}` };
      }
      if (!once(`rh:${e.kind}`, 60)) return null;
      const w = WHAT[e.what] || 'catches {n}';
      return { side: 2, text: `${cap(rideName(e.kind))} ${w.replace('{n}', e.ids.length)}` };
    }
    case 'launched': {
      if (e.kind === 'cannonball') return { side: e.side, text: `The Human Cannonball Mortar fires ${e.ids.length} of the ${who(e.side)} across the Big Top into the enemy's half` };
      if (!once(`ln:${e.kind}:${e.side}`, 50)) return null;
      const how = { tunnelOfLumps: 'come out of the Tunnel of Lumps behind the enemy lines', galleryGondolas: 'ride the Gallery Gondolas over the lines', centipedeExpress: 'ride the Centipede Express under the pens', dropTower: 'ride the Drop-Tower up to the top tier', rollercoaster: 'ride the Whip-Worm Rollercoaster up to the rim' }[e.kind] || `ride ${rideName(e.kind)}`;
      return { side: e.side >= 0 ? e.side : b.units[e.ids[0]]?.side ?? 2, text: `${e.ids.length} of the ${who(e.side >= 0 ? e.side : b.units[e.ids[0]]?.side)} ${how}` };
    }
    case 'weather': return { side: 2, text: `The Ferris Wheel of Fortune turns: ${e.name} over the carnival${e.spared >= 0 ? ` (the ${who(e.spared)}, holding the wagon-slum, ${e.key === 'healingMist' ? 'mend twice as fast' : 'are spared'})` : ''}` };
    case 'illusion': return e.pop || !once(`il${e.side}`, 60) ? null : { side: e.side, text: `The Hall of Distorted Mirrors sends out ${e.ids.length} illusions of the ${who(e.side)}'s skirmishers` };
    case 'anchor': return once(`an${e.side}`, 120) ? { side: e.side, text: `The ${who(e.side)} frontline anchors a choke point and waits for the enemy` } : null;
    default: return null;
  }
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
