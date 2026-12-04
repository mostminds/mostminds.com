// The floor below the water. Submarines and sea beasts fight under the surface of a land battle's deep water
// while the ships fight on top of it (support.js) and the soldiers on the banks and the piers above.
//
// A scenario lists them in `scn.deep.ents`: { unit (a ship id or a creature id), side (0, 1, or 2 for a wild
// beast), x, y, home: { x, y, r } (a wild beast keeps to its home water), name }.
//
// Rules:
//  - they swim only through deep water, and only reach what lies on the same body of water (the manor's
//    aquarium tanks are joined to its lake by the sluice, so they are one body);
//  - under water they fight one another: torpedoes for the boats, jaws and arms for the beasts;
//  - a boat or beast with no enemy left below comes up to attack: ships from beneath, and soldiers on the banks,
//    the piers and the decks within its reach. While it is up (`surfaced`), ships' guns and soldiers' shot can
//    hit it; under water only depth charges (a ship with `depth`) and its own kind can;
//  - a wild beast attacks whatever enters its home water, from either army, and anything standing over it.
import { DEEP } from './terrain.js';
import { SHIPS, CREATURES } from '../data/naval.js';
import { near, queueHit } from './battle.js';
import { hitChance } from './combat.js';

const NOBODY = { id: -1 };
const ucx = (u) => u.x + u.def.size / 2, ucy = (u) => u.y + u.def.size / 2;

function stats(def, isShip) {
  if (isShip) {
    const t = def.torpedo || { dmg: def.cannons?.dmg || [8, 16], range: def.cannons?.range || 6, reload: def.cannons?.reload || 8, acc: 0.6 };
    return { hp: def.hull, armour: def.armour || 0, speed: def.speed, radius: def.len / 2, atk: { range: t.range, dmg: t.dmg, reload: t.reload, acc: t.acc }, shot: 'torpedo' };
  }
  const a = def.attack || { range: 2, maxHit: 12, speed: 4, acc: 0.6 };
  return { hp: def.hp, armour: def.armour || 0, speed: Math.min(0.8, def.speed), radius: (def.size || 2) / 2, atk: { range: a.range + 1, dmg: [Math.floor(a.maxHit * 0.3), a.maxHit], reload: a.speed + 1, acc: a.acc }, shot: 'bite' };
}

export function initDeep(b, scn, shipDefs = {}) {
  const W = b.W, H = b.H;
  b.deep = { ents: [], body: null };
  const list = scn.deep?.ents || [];
  if (!list.length) return;
  // the bodies of deep water
  const body = new Int16Array(W * H);
  let n = 0;
  const stack = [];
  for (let i = 0; i < W * H; i++) {
    if (b.terrain[i] !== DEEP || body[i]) continue;
    body[i] = ++n; stack.push(i);
    while (stack.length) {
      const k = stack.pop(), x = k % W;
      for (const q of [k - 1, k + 1, k - W, k + W]) {
        if (q < 0 || q >= W * H || body[q] || b.terrain[q] !== DEEP) continue;
        if ((q === k - 1 && x === 0) || (q === k + 1 && x === W - 1)) continue;
        body[q] = n; stack.push(q);
      }
    }
  }
  b.deep.body = body;
  for (const e of list) {
    const isShip = !!(shipDefs[e.unit] || SHIPS[e.unit]);
    const def = shipDefs[e.unit] || SHIPS[e.unit] || CREATURES[e.unit];
    const i = Math.floor(e.y) * W + Math.floor(e.x);
    if (!def || !body[i]) continue;
    const st = stats(def, isShip);
    b.deep.ents.push({
      id: b.deep.ents.length, side: e.side, def, unit: e.unit, kind: isShip ? 'sub' : 'beast', name: e.name || def.name,
      x: e.x + 0.5, y: e.y + 0.5, px: e.x + 0.5, py: e.y + 0.5, heading: e.side === 0 ? -Math.PI / 2 : Math.PI / 2, ph: 0,
      hp: st.hp, maxHp: st.hp, armour: st.armour, speed: st.speed, radius: st.radius, atk: st.atk, shot: st.shot,
      alive: true, cd: b.rng.int(0, 6), home: e.home || null, body: body[i], surfaced: 0, depth: 1,
      field: null, goal: -1, goalAt: -99, target: null, lastFire: -99, tag: e.tag || null, dormant: !!e.dormant,
    });
  }
}

const hostile = (a, side) => a !== side && !(a === 2 && side === 2);
const awake = (e) => e.alive && !e.dormant; // a boat in its pen with no crew is nobody's target
const inHome = (e, x, y) => !e.home || Math.hypot(x - e.home.x, y - e.home.y) <= e.home.r;
const bodyAt = (b, x, y) => (x >= 0 && y >= 0 && x < b.W && y < b.H ? b.deep.body[Math.floor(y) * b.W + Math.floor(x)] : 0);

/** flood the distances to a goal tile through this entity's deep water */
function flood(b, e, goal) {
  const W = b.W, n = W * b.H;
  if (!e.field) e.field = new Int32Array(n);
  const f = e.field; f.fill(-1);
  const q = new Int32Array(n);
  let head = 0, tail = 0;
  f[goal] = 0; q[tail++] = goal;
  while (head < tail) {
    const k = q[head++], x = k % W, d = f[k] + 1;
    if (x > 0 && f[k - 1] < 0 && b.terrain[k - 1] === DEEP) { f[k - 1] = d; q[tail++] = k - 1; }
    if (x < W - 1 && f[k + 1] < 0 && b.terrain[k + 1] === DEEP) { f[k + 1] = d; q[tail++] = k + 1; }
    if (k >= W && f[k - W] < 0 && b.terrain[k - W] === DEEP) { f[k - W] = d; q[tail++] = k - W; }
    if (k + W < n && f[k + W] < 0 && b.terrain[k + W] === DEEP) { f[k + W] = d; q[tail++] = k + W; }
  }
  e.goal = goal; e.goalAt = b.tick;
}

/** swim one tick toward a goal tile */
function swim(b, e, goal) {
  const W = b.W;
  if (e.goal !== goal || b.tick - e.goalAt > 60) flood(b, e, goal);
  const f = e.field, cx = Math.floor(e.x), cy = Math.floor(e.y), here = f[cy * W + cx];
  if (here <= 0) return;
  let best = -1, bd = here;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    if (!i && !j) continue;
    const x = cx + i, y = cy + j;
    if (x < 0 || y < 0 || x >= W || y >= b.H) continue;
    const d = f[y * W + x];
    if (d < 0 || d >= bd) continue;
    if (i && j && (f[cy * W + x] < 0 || f[y * W + cx] < 0)) continue; // no cutting a corner of the bank
    bd = d; best = y * W + x;
  }
  if (best < 0) return;
  const tx = (best % W) + 0.5, ty = Math.floor(best / W) + 0.5, dx = tx - e.x, dy = ty - e.y, len = Math.hypot(dx, dy) || 1;
  const step = Math.min(e.speed, len);
  for (const o of b.deep.ents) if (o !== e && o.alive && Math.hypot(o.x - (e.x + (dx / len) * step), o.y - (e.y + (dy / len) * step)) < (o.radius + e.radius) * 0.5 && Math.hypot(o.x - e.x, o.y - e.y) >= (o.radius + e.radius) * 0.5) return;
  e.x += (dx / len) * step; e.y += (dy / len) * step;
  e.heading = Math.atan2(dy, dx);
}

/** the deep tile nearest a point, within `reach`, on this entity's water */
function waterNear(b, e, x, y, reach) {
  let best = -1, bd = Infinity;
  const R = Math.ceil(reach);
  for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
    const tx = Math.floor(x) + i, ty = Math.floor(y) + j;
    if (bodyAt(b, tx, ty) !== e.body) continue;
    const d = Math.hypot(tx + 0.5 - x, ty + 0.5 - y);
    if (d <= reach && d < bd) { bd = d; best = ty * b.W + tx; }
  }
  return best;
}

function pickTarget(b, e) {
  let best = null, bs = Infinity;
  const take = (obj, kind, x, y, rad, bias) => {
    if (e.home && !inHome(e, x, y)) return;
    const d = Math.hypot(x - e.x, y - e.y) - rad + bias;
    if (d < bs) { bs = d; best = { obj, kind, x, y, rad }; }
  };
  // below first
  for (const o of b.deep.ents) if (awake(o) && o !== e && o.body === e.body && hostile(o.side, e.side)) take(o, 'deep', o.x, o.y, o.radius, 0);
  if (best && (e.side === 2 || bs < 40)) return best;
  // then the hulls above
  for (const s of b.ships) if (s.alive && !s.moored && hostile(s.side, e.side) && bodyAt(b, s.x, s.y) === e.body) take(s, 'ship', s.x, s.y, s.radius, 6);
  // then whoever stands within reach of the water
  near(b, e.x, e.y, e.home ? e.home.r + e.atk.range : 36, (u) => {
    if (!u.alive || !hostile(u.side, e.side) || u.aboard >= 0 || u.def.fly) return;
    const x = ucx(u), y = ucy(u);
    if (waterNear(b, e, x, y, e.atk.range * 0.8) < 0) return;
    take(u, 'unit', x, y, 0, 12);
  });
  return best;
}

function attack(b, e, t, d) {
  const a = e.atk, o = t.obj;
  e.cd = a.reload; e.lastFire = b.tick; e.angry = true;
  e.heading = Math.atan2(t.y - e.y, t.x - e.x);
  const delay = 1 + Math.floor(d / 5);
  const hit = b.rng.next() < a.acc * (1 - 0.3 * Math.max(0, d) / a.range);
  const roll = b.rng.int(a.dmg[0], a.dmg[1]);
  if (t.kind !== 'deep') e.surfaced = b.tick + 14; // it has to come up to strike at the air
  b.events.push({ type: 'deepFire', ent: e.id, x1: t.x, y1: t.y, delay, shot: e.shot, at: t.kind });
  if (t.kind === 'deep') {
    b.pending.push({ tick: b.tick + delay, deep: o.id, dmg: hit ? Math.round(roll * (100 / (100 + o.armour))) : 0, hit });
  } else if (t.kind === 'ship') {
    b.pending.push({ tick: b.tick + delay, ship: o.id, dmg: hit ? Math.round(roll * (100 / (100 + (o.def.armour || 0)))) : 0, hit });
  } else {
    // against soldiers a torpedo is a poor weapon and jaws take one at a time
    const dmg = e.kind === 'sub' ? Math.round(roll * 0.4) : roll;
    queueHit(b, NOBODY, o, hit ? dmg : 0, delay, 'ranged', hit, { x: e.x, y: e.y });
    if (e.kind === 'sub' && hit) near(b, t.x, t.y, 2, (v) => { if (v !== o && v.alive && hostile(v.side, e.side) && v.aboard < 0 && b.rng.chance(0.3)) queueHit(b, NOBODY, v, Math.round(roll * 0.2), delay, 'ranged', true, { x: t.x, y: t.y, blast: true }); });
  }
}

function entTick(b, e) {
  if (e.cd > 0) e.cd--;
  if (!e.target || (b.tick + e.id) % 8 === 0 || e.target.obj.alive === false) e.target = pickTarget(b, e);
  const t = e.target;
  if (!t) {
    // nothing to fight: a wild beast drifts about its home water
    if (e.home && (b.tick + e.id * 17) % 90 === 0) {
      const a = b.rng.next() * Math.PI * 2, rr = b.rng.next() * e.home.r;
      const g = waterNear(b, e, e.home.x + Math.cos(a) * rr, e.home.y + Math.sin(a) * rr, 4);
      if (g >= 0) e.drift = g;
    }
    if (e.drift >= 0 && e.drift !== undefined) swim(b, e, e.drift);
    return;
  }
  if (t.kind === 'deep') { t.x = t.obj.x; t.y = t.obj.y; } else if (t.kind === 'ship') { t.x = t.obj.x; t.y = t.obj.y; } else { t.x = ucx(t.obj); t.y = ucy(t.obj); }
  const d = Math.hypot(t.x - e.x, t.y - e.y) - t.rad;
  if (d > e.atk.range * 0.75) {
    const g = waterNear(b, e, t.x, t.y, Math.max(3, e.atk.range * 0.8 + t.rad));
    if (g >= 0 && (!e.home || inHome(e, (g % b.W) + 0.5, Math.floor(g / b.W) + 0.5))) swim(b, e, g);
  }
  if (d <= e.atk.range && e.cd <= 0) attack(b, e, t, d);
}

/** ships against what is under them: depth charges on the submerged, guns on what has come up */
function shipVsDeep(b, s) {
  const dc = s.def.depth;
  if (dc) {
    if (s.dcd > 0) s.dcd--;
    else for (const e of b.deep.ents) {
      if (!awake(e) || !hostile(e.side, s.side) || (e.side === 2 && !e.angry)) continue;
      const d = Math.hypot(e.x - s.x, e.y - s.y) - e.radius;
      if (d > dc.range) continue;
      s.dcd = dc.reload;
      const hit = b.rng.chance(0.6);
      b.events.push({ type: 'depthCharge', ship: s.id, x: e.x, y: e.y, delay: 3 });
      b.pending.push({ tick: b.tick + 3, deep: e.id, dmg: hit ? Math.round(b.rng.int(dc.dmg[0], dc.dmg[1]) * (100 / (100 + e.armour))) : 0, hit, from: -1 });
      break;
    }
  }
  if (s.cd > 0 || !s.def.cannons?.perSide) return;
  const c = s.def.cannons;
  for (const e of b.deep.ents) {
    if (!awake(e) || e.surfaced < b.tick || !hostile(e.side, s.side)) continue;
    const d = Math.hypot(e.x - s.x, e.y - s.y) - e.radius;
    if (d > c.range) continue;
    s.cd = c.reload; s.lastFire = b.tick;
    const delay = 1 + Math.floor(d / 7);
    b.events.push({ type: 'shipFire', ship: s.id, x1: e.x, y1: e.y, delay, guns: c.perSide });
    let dmg = 0;
    for (let k = 0; k < c.perSide; k++) if (b.rng.next() < c.acc * (1 - 0.4 * (d / c.range))) dmg += Math.round(b.rng.int(c.dmg[0], c.dmg[1]) * (100 / (100 + e.armour)));
    b.pending.push({ tick: b.tick + delay, deep: e.id, dmg, hit: dmg > 0 });
    return;
  }
}

export function deepTick(b) {
  const D = b.deep;
  if (!D || !D.ents.length) return;
  for (const e of D.ents) { e.px = e.x; e.py = e.y; e.ph = e.heading; }
  for (const e of D.ents) if (awake(e)) {
    entTick(b, e);
    const want = e.surfaced >= b.tick ? 0 : 1;
    e.depth += Math.max(-0.2, Math.min(0.2, want - e.depth));
  }
  for (const s of b.ships) if (s.alive && !s.moored) shipVsDeep(b, s);
}

/** a shooter on the bank or a pier fires on a boat or beast that has come up within range */
export function unitVsDeep(b, u, range) {
  let best = null, bd = Infinity;
  for (const e of b.deep.ents) {
    if (!e.alive || e.surfaced < b.tick || !hostile(e.side, u.side)) continue;
    const d = Math.hypot(e.x - ucx(u), e.y - ucy(u)) - e.radius;
    if (d <= range && d < bd) { bd = d; best = e; }
  }
  if (!best) return false;
  const hit = b.rng.next() < hitChance(u.def.aRoll, (30 + 9) * (best.armour * 2 + 64));
  const dmg = hit ? Math.round(b.rng.int(0, u.def.max) * (100 / (100 + best.armour))) : 0;
  const delay = 1 + Math.floor(bd / 6);
  b.pending.push({ tick: b.tick + delay, deep: best.id, dmg, hit, from: u.id });
  b.events.push({ type: 'attack', from: u.id, x1: best.x, y1: best.y, deep: best.id, style: u.def.style, delay, proj: u.def.projectile || u.def.style });
  u.cd = u.def.speed; u.lastAttack = b.tick;
  u.face = Math.atan2(best.y - ucy(u), best.x - ucx(u));
  return true;
}

export function resolveDeepHit(b, p) {
  const e = b.deep.ents[p.deep];
  if (!e || !e.alive) return;
  e.hp -= p.dmg;
  if (p.dmg > 0) e.angry = true; // a wild beast that has been hurt is fair game for the depth charges
  b.events.push({ type: 'deepHit', ent: e.id, dmg: p.dmg, x: e.x, y: e.y });
  if (e.hp <= 0) { e.alive = false; e.hp = 0; b.events.push({ type: 'deepSunk', ent: e.id, x: e.x, y: e.y }); }
}
