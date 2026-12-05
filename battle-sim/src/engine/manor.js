// Morgrain Manor: deployment (battle.js createBattle). The host forms up on the drive inside the south edge,
// the nearest ground to the estate gate first; the garrison, when it is not spread over its posts, fills the
// house's rooms from the Banquet Hall outwards. Layout: src/data/manor.js.
import { DEPLOY, ROOMS, HOUSE } from '../data/manor.js';

export function manorSpawnTiles(b, scn, side, open) {
  const W = b.W, tiles = [];
  if (side === 0) {
    const d = scn.manor?.deploy || DEPLOY, gx = d.x + d.w / 2;
    for (let y = d.y; y < Math.min(b.H - 1, d.y + d.h); y++) for (let x = d.x; x < d.x + d.w; x++) {
      if (!open(x, y) || b.level[y * W + x] > 0) continue;
      tiles.push({ i: y * W + x, k: Math.hypot(x - gx, (y - d.y) * 1.3) });
    }
  } else {
    const own = scn.manor?.rooms; // a map other than the estate names its own rooms
    const hx = own ? scn.manor.muster.x : HOUSE.x + 30, hy = own ? scn.manor.muster.y : HOUSE.y + 60;
    for (const r of own || ROOMS) for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
      if (!open(x, y) || b.level[y * W + x] > 0) continue;
      tiles.push({ i: y * W + x, k: Math.hypot(x - hx, y - hy) });
    }
  }
  tiles.sort((a, c) => a.k - c.k);
  return tiles.map((t) => t.i);
}

// =====================================================================================================
// What a rally point is worth, the manor's residents, its wizards and the demon gates.
//
// The generator (data/manor.js) lists, in `scn.manor`:
//   perks      { point (its name), supply, units [[id, n]], mage, residents (a tag), assets 'yacht' | 'subs' | 'beasts',
//                tameLairs, text }  what the first side to take that point gains
//   residents  { unit, x, y, tag, becomes }  neutral folk who stand about until their point is taken, then join
//              the captor as `becomes` (the concubines as succubi, the keepers as werewolves, the hounds as war hounds)
//   gate       { x, y }  the demon gate that stands open in the forbidden library from the start
// Ships and under-water entities carry `tag` ('yacht', 'subs', 'beasts') and follow whoever holds their point.
// =====================================================================================================
import { spawnUnit, addSquad, freeTileNear, field, walk, walkable, near, attack, unitDist, hostile, canStand, queueHit, damageStructure, rebuildGrid } from './battle.js';
import { addSupply } from './supply.js';
import { STRUCTURES } from '../data/structures.js';
import { MANOR_DEMONS, MANOR_FOOD, LORE_ELEMENTAL } from '../data/manorUnits.js';

const NOBODY = { id: -1 };
const INF = 1e9;
const MAX_GATES = 5, MAX_DEMONS = 26, GATE_EVERY = 130, GATE_HP = 900;
export const LORE_COLOR = { death: 0x8a5aff, nature: 0x6ad84a, fire: 0xff6a1a, water: 0x3a9aff, frost: 0xbfe6ff, earth: 0xa8884a, storm: 0xc8d0ff, feast: 0xffd890, demon: 0xff2a4a };

export function initManor(b, scn) {
  const spec = scn.manor;
  if (!spec || !spec.perks || !b.cmd) return;
  const M = (b.manor = { perks: [], gates: [], claimed: new Set(), mages: [], demons: 0, stats: { perks: 0, raised: 0, tamed: 0, demons: 0, gatesOpened: 0, gatesClosed: 0, summoned: 0, cooked: 0 } });
  for (const k of spec.perks) {
    const p = b.cmd.points.find((q) => q.name === k.point);
    if (p) M.perks.push({ ...k, pid: p.id });
  }
  // the residents: neutral, harmless, waiting on whoever takes their point
  for (const rz of spec.residents || []) {
    const def = b.getDef(rz.unit);
    if (!def) continue;
    const spot = freeTileNear(b, rz.x, rz.y, def.size || 1, 2);
    if (!spot) continue;
    const u = spawnUnit(b, def, 2, spot[0], spot[1]);
    u.foes = [false, false]; u.rank = 0; u.spec = 'line';
    u.manor = { tag: rz.tag, becomes: rz.becomes || rz.unit, resident: true };
  }
  // the animals of the house: harmless, wandering near where they were put
  for (const pz of spec.pets || []) {
    const def = b.getDef(pz.unit);
    const spot = def && freeTileNear(b, pz.x, pz.y, def.size || 1, 2);
    if (!spot) continue;
    const u = spawnUnit(b, def, 2, spot[0], spot[1]);
    u.foes = [false, false]; u.rank = 0; u.spec = 'line';
    u.manor = { pet: true, hx: spot[0], hy: spot[1], r: pz.r || 7, tx: spot[0], ty: spot[1], wait: (u.id * 7) % 40 };
  }
  b.structures.forEach((s, i) => { if (s.type === 'demonGate' && !s.destroyed) M.gates.push({ si: i, x: s.x + 1, y: s.y + 1, next: 40 + M.gates.length * 30 }); });
}

// ---------- small movement kit for side-2 units (the same shape as the neutrals') ----------
function moveTo(b, u, x, y) {
  const s = u.def.size || 1;
  for (let yy = u.y; yy < u.y + s; yy++) for (let xx = u.x; xx < u.x + s; xx++) { const i = yy * b.W + xx; if (b.occ[i] === u.id + 1) b.occ[i] = 0; }
  u.face = Math.atan2(y - u.y, x - u.x); u.x = x; u.y = y; u.moved = (u.moved || 0) + 1;
  for (let yy = u.y; yy < u.y + s; yy++) for (let xx = u.x; xx < u.x + s; xx++) b.occ[yy * b.W + xx] = u.id + 1;
}
function stepToward(b, u, tx, ty) {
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
function closeFoe(b, u, r) {
  let best = null, bd = Infinity;
  near(b, u.x, u.y, r + (u.def.size || 1), (v) => {
    if (!v.alive || v.aboard >= 0 || !hostile(u, v) || v.def.fly) return;
    const d = unitDist(u, v);
    if (d <= r && d < bd) { bd = d; best = v; }
  });
  return best;
}
function strike(b, u, t) {
  if (unitDist(u, t) <= (u.def.range || 1)) { if (u.cd <= 0) attack(b, u, t); else u.face = Math.atan2(t.y - u.y, t.x - u.x); return true; }
  stepToward(b, u, t.x, t.y);
  return true;
}
function goTo(b, u, key, x, y) {
  const f = field(b, key, 9999, () => { const out = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (walkable(b, x + dx, y + dy)) out.push((y + dy) * b.W + x + dx); return out; });
  if (!f || f[u.y * b.W + u.x] >= INF) return stepToward(b, u, x, y);
  walk(b, u, f, 1, 0);
  return true;
}
/** take a unit off the field without a death (it has changed into something else) */
function vanish(b, u) {
  const s = u.def.size || 1;
  for (let yy = u.y; yy < u.y + s; yy++) for (let xx = u.x; xx < u.x + s; xx++) { const i = yy * b.W + xx; if (b.occ[i] === u.id + 1) b.occ[i] = 0; }
  u.alive = false; u.hp = 0; u.vanished = true;
}
function raise(b, unitId, side, x, y, opts = {}) {
  const def = b.getDef(unitId);
  if (!def) return null;
  const spot = freeTileNear(b, Math.max(1, Math.min(b.W - 2, Math.round(x))), Math.max(1, Math.min(b.H - 2, Math.round(y))), def.size || 1, side);
  if (!spot) return null;
  const u = spawnUnit(b, def, side, spot[0], spot[1]);
  u.rank = 0; u.spec = 'line';
  if (side === 2) { u.foes = [true, true]; }
  Object.assign(u, opts);
  return u;
}
const spawnMany = (b, list, side, x, y) => {
  const fresh = [];
  for (const [id, n] of list) for (let k = 0; k < n; k++) { const u = raise(b, id, side, x + (k % 3) - 1, y + ((k / 3) | 0)); if (u) fresh.push(u); }
  // squads by kind
  const kinds = new Map();
  for (const u of fresh) { if (!kinds.has(u.def)) kinds.set(u.def, []); kinds.get(u.def).push(u); }
  for (const us of kinds.values()) addSquad(b, us);
  return fresh;
};

// ---------- taking a point ----------
function applyPerk(b, k, p, side) {
  const M = b.manor, first = !M.claimed.has(k.pid);
  const got = [];
  // what follows the point's holder every time it changes hands
  if (k.assets === 'yacht') for (const s of b.ships) if (s.tag === 'yacht' && s.alive) { if (s.side < 2) b.sides[s.side].ships = Math.max(0, (b.sides[s.side].ships || 1) - 1); s.side = side; s.moored = false; b.sides[side].ships = (b.sides[side].ships || 0) + 1; got.push(s.def.name); b.events.push({ type: 'shipSide', ship: s.id, side }); }
  if (k.assets && k.assets !== 'yacht') for (const e of b.deep?.ents || []) if (e.tag === k.assets && e.alive) { e.side = side; e.home = null; e.target = null; e.dormant = false; got.push(e.name); b.events.push({ type: 'deepSide', ent: e.id, side }); }
  if (first) {
    M.claimed.add(k.pid); M.stats.perks++;
    if (k.supply) addSupply(b, p, side, p.x, p.y, k.supply);
    if (k.units) for (const u of spawnMany(b, k.units, side, p.x, p.y)) got.push(u.def.name);
    if (k.mage) { const u = raise(b, k.mage, side, p.x, p.y); if (u) { addSquad(b, [u]); u.mage = { lore: u.def.lore, cast: b.tick + 20, summon: b.tick + 60, act: b.tick + 40, home: p.id }; M.mages.push(u.id); got.push(u.def.name); } }
    if (k.residents) {
      const fresh = [];
      for (const u of b.units) {
        if (!u.alive || !u.manor || !u.manor.resident || u.manor.tag !== k.residents) continue;
        const x = u.x, y = u.y, to = u.manor.becomes;
        vanish(b, u);
        const v = raise(b, to, side, x, y);
        if (v) { fresh.push(v); b.events.push({ type: 'manorSpell', lore: k.lore || 'demon', x: x + 0.5, y: y + 0.5, r: 1, quiet: true }); }
      }
      const kinds = new Map();
      for (const u of fresh) { if (!kinds.has(u.def)) kinds.set(u.def, []); kinds.get(u.def).push(u); }
      for (const us of kinds.values()) { addSquad(b, us); got.push(`${us.length} ${us[0].def.name}`); }
    }
  }
  if (first || got.length) b.events.push({ type: 'manorPerk', point: p.id, side, name: p.name, text: k.text || '', got: [...new Set(got)].slice(0, 5) });
}

// ---------- the wizards ----------
function densest(b, u, R, friends = false) {
  let best = null, bn = 0;
  near(b, u.x, u.y, R, (v) => {
    if (!v.alive || v.aboard >= 0 || (friends ? v.side !== u.side : !hostile(u, v)) || unitDist(u, v) > R) return;
    let n = 0;
    near(b, v.x, v.y, 2, (w) => { if (w.alive && (friends ? w.side === u.side && w.hp < w.def.hp : hostile(u, w))) n++; });
    if (n > bn) { bn = n; best = v; }
  });
  return best;
}
function blast(b, u, x, y, r, lo, hi, fx) {
  near(b, x, y, r + 1, (v) => {
    if (!v.alive || v.aboard >= 0 || !hostile(u, v) || Math.hypot(v.x - x, v.y - y) > r + 0.5) return;
    queueHit(b, u, v, b.rng.int(lo, hi), 2, 'magic', true, { x, y, blast: true });
    if (fx) fx(v);
  });
}
function mageTick(b, u) {
  const M = b.manor, m = u.mage, lore = m.lore;
  const cast = (x, y, r, extra = {}) => b.events.push({ type: 'manorSpell', lore, from: u.id, x: x + 0.5, y: y + 0.5, r, ...extra });
  if (b.tick >= m.cast) {
    const t = densest(b, u, 9);
    if (t) {
      m.cast = b.tick + 34;
      if (lore === 'fire') { cast(t.x, t.y, 2.5, { kind: 'burst' }); blast(b, u, t.x, t.y, 2.5, 10, 26, (v) => { if (!v.poison) v.poison = { dmg: 3, left: 4, next: b.tick + 5 }; }); }
      else if (lore === 'frost') { cast(t.x, t.y, 3, { kind: 'frost' }); blast(b, u, t.x, t.y, 3, 6, 16, (v) => { v.cd += 4; }); }
      else if (lore === 'earth') { cast(t.x, t.y, 2, { kind: 'quake' }); blast(b, u, t.x, t.y, 2, 12, 30, (v) => { v.cd += 2; }); }
      else if (lore === 'storm') {
        // chain lightning: it leaps from one to the next
        const hit = [t]; let cur = t;
        for (let k = 0; k < 4; k++) { let nx = null, nd = 5; near(b, cur.x, cur.y, 5, (v) => { if (v.alive && hostile(u, v) && !hit.includes(v)) { const d = unitDist(cur, v); if (d < nd) { nd = d; nx = v; } } }); if (!nx) break; hit.push(nx); cur = nx; }
        cast(t.x, t.y, 1, { kind: 'chain', chain: hit.map((v) => [v.x + 0.5, v.y + 0.5]) });
        hit.forEach((v, k) => queueHit(b, u, v, Math.round(b.rng.int(14, 30) * (1 - k * 0.15)), 1 + k, 'magic', true));
      } else if (lore === 'water') { cast(t.x, t.y, 2.5, { kind: 'wave' }); blast(b, u, t.x, t.y, 2.5, 6, 16, (v) => { v.cd += 2; }); }
      else if (lore === 'death') { cast(t.x, t.y, 2, { kind: 'shadow' }); blast(b, u, t.x, t.y, 2, 10, 24); u.hp = Math.min(u.def.hp, u.hp + 6); }
      else if (lore === 'nature') { cast(t.x, t.y, 2, { kind: 'thorns' }); blast(b, u, t.x, t.y, 2, 6, 14, (v) => { v.cd += 3; if (!v.poison) v.poison = { dmg: 2, left: 5, next: b.tick + 5 }; }); }
      else if (lore === 'feast') { cast(t.x, t.y, 2, { kind: 'burst' }); blast(b, u, t.x, t.y, 2, 8, 18); }
      else if (lore === 'demon') { cast(t.x, t.y, 2, { kind: 'shadow' }); blast(b, u, t.x, t.y, 2, 12, 26); }
    } else m.cast = b.tick + 8;
  }
  if (b.tick < m.act) return;
  m.act = b.tick + 12;
  const mine = (pred) => { let n = 0; for (const v of b.units) if (v.alive && v.side === u.side && v.by === u.id && pred(v)) n++; return n; };
  if (lore === 'water' || lore === 'nature') {
    // mending: the worst hurt friends near by
    let healed = 0;
    near(b, u.x, u.y, 7, (v) => { if (healed < 4 && v.alive && v.side === u.side && v.hp < v.def.hp * 0.8) { v.hp = Math.min(v.def.hp, v.hp + 10); healed++; } });
    if (healed) cast(u.x, u.y, 3, { kind: 'heal', quiet: true });
  }
  if (lore === 'nature' && b.tick >= m.summon) {
    // taming: the nearest wild beast comes over
    let best = null, bd = 14;
    near(b, u.x, u.y, 14, (v) => { if (v.alive && v.side === 2 && v.lairId !== undefined) { const d = unitDist(u, v); if (d < bd) { bd = d; best = v; } } });
    if (best) { const d = best.def.id, x = best.x, y = best.y; vanish(b, best); const v = raise(b, d, u.side, x, y, { by: u.id }); if (v) { addSquad(b, [v]); M.stats.tamed++; cast(x, y, 1.5, { kind: 'heal' }); b.events.push({ type: 'manorTamed', side: u.side, name: v.def.name, by: u.def.name }); } m.summon = b.tick + 90; }
  }
  if (lore === 'demon' && b.tick >= m.summon) {
    let best = null, bd = 12;
    near(b, u.x, u.y, 12, (v) => { if (v.alive && v.side === 2 && v.manor && v.manor.demon) { const d = unitDist(u, v); if (d < bd) { bd = d; best = v; } } });
    if (best) { const d = best.def.id, x = best.x, y = best.y; vanish(b, best); M.demons--; const v = raise(b, d, u.side, x, y, { by: u.id }); if (v) { addSquad(b, [v]); M.stats.tamed++; cast(x, y, 1.5, { kind: 'shadow' }); b.events.push({ type: 'manorTamed', side: u.side, name: v.def.name, by: u.def.name }); } m.summon = b.tick + 70; }
  }
  const el = LORE_ELEMENTAL[lore];
  if (el && b.tick >= m.summon) {
    m.summon = b.tick + 170;
    if (mine((v) => v.def.id === el) < 3) { const v = raise(b, el, u.side, u.x + 1, u.y + 1, { by: u.id }); if (v) { addSquad(b, [v]); M.stats.summoned++; cast(v.x, v.y, 1.5, { kind: 'summon' }); } }
  }
  if (lore === 'feast' && b.tick >= m.summon) {
    m.summon = b.tick + 110;
    const p = b.cmd.points[m.home];
    if (p && p.side === u.side) addSupply(b, p, u.side, p.x, p.y, 3);
    if (mine((v) => MANOR_FOOD.includes(v.def.id)) < 9) {
      const id = MANOR_FOOD[b.rng.int(0, MANOR_FOOD.length - 1)];
      const fresh = [];
      for (let k = 0; k < (id === 'manor_breadGolem' ? 1 : 2); k++) { const v = raise(b, id, u.side, u.x + 1, u.y + 1, { by: u.id }); if (v) fresh.push(v); }
      if (fresh.length) { addSquad(b, fresh); M.stats.cooked += fresh.length; cast(u.x, u.y, 1.5, { kind: 'summon' }); }
    }
  }
}
function necromancy(b) {
  // the dead rise for a necromancer who is near enough to call them
  const M = b.manor;
  const necros = M.mages.map((id) => b.units[id]).filter((u) => u.alive && u.mage.lore === 'death');
  if (!necros.length) return;
  for (const e of b.events) {
    if (e.type !== 'death') continue;
    const t = b.units[e.id];
    if (!t || t.def.fly || t.raised || t.def.size > 1 || t.side === 2 && !t.manor) continue;
    for (const u of necros) {
      if (Math.hypot(t.x - u.x, t.y - u.y) > 10 || !b.rng.chance(0.6)) continue;
      let n = 0; for (const v of b.units) if (v.alive && v.raised === u.id) n++;
      if (n >= 14) continue;
      const v = raise(b, 'manor_raised', u.side, t.x, t.y, { raised: u.id, by: u.id });
      if (v) { addSquad(b, [v]); M.stats.raised++; b.events.push({ type: 'manorSpell', lore: 'death', from: u.id, x: t.x + 0.5, y: t.y + 0.5, r: 1, kind: 'raise', quiet: true }); }
      break;
    }
  }
}

// ---------- the demon gates ----------
function openGate(b, x, y) {
  const M = b.manor, def = STRUCTURES.demonGate;
  if (!def || M.gates.length >= MAX_GATES) return false;
  for (const g of M.gates) if (Math.hypot(g.x - x, g.y - y) < 12) return false;
  const spot = freeTileNear(b, x, y, 2, 2);
  if (!spot || b.sid[spot[1] * b.W + spot[0]]) return false;
  const idx = b.structures.length;
  b.structures.push({ type: 'demonGate', x: spot[0], y: spot[1], rot: 0, w: def.w, h: def.h, hp: GATE_HP, maxHp: GATE_HP, destroyed: false, built: true });
  rebuildGrid(b); b.gridStale = b.tick;
  M.gates.push({ si: idx, x: spot[0] + 1, y: spot[1] + 1, next: b.tick + 30 });
  M.stats.gatesOpened++;
  b.events.push({ type: 'manorGate', open: true, s: idx, x: spot[0] + 1, y: spot[1] + 1 });
  return true;
}
function gateTick(b) {
  const M = b.manor;
  for (const g of M.gates) {
    const s = b.structures[g.si];
    if (s.destroyed) continue;
    // soldiers standing at a gate with no demon on them break it down
    if (b.tick % 5 === 0) {
      let n = 0, str = 0;
      near(b, g.x, g.y, 4, (v) => { if (v.alive && v.side < 2 && v.aboard < 0 && Math.hypot(v.x - g.x, v.y - g.y) <= 3.5) { n++; str += 4 + (v.def.str || v.def.mag || 10) * 0.12; } });
      if (n) damageStructure(b, g.si, Math.round(str), null);
      if (s.destroyed) { M.stats.gatesClosed++; b.events.push({ type: 'manorGate', open: false, s: g.si, x: g.x, y: g.y }); continue; }
    }
    if (b.tick < g.next) continue;
    g.next = b.tick + GATE_EVERY + b.rng.int(0, 60);
    if (M.demons >= MAX_DEMONS) continue;
    // what comes through varies: mostly the small, now and then something terrible
    const r = b.rng.next(), tier = r < 0.5 ? 0 : r < 0.84 ? 1 : r < 0.97 ? 2 : 3;
    const n = tier === 0 ? b.rng.int(2, 3) : tier === 1 ? b.rng.int(1, 2) : 1;
    for (let k = 0; k < n; k++) {
      const u = raise(b, MANOR_DEMONS[tier], 2, g.x + 1, g.y + 2);
      if (!u) continue;
      u.manor = { demon: true, goal: -1, wait: 0 };
      M.demons++; M.stats.demons++;
    }
    b.events.push({ type: 'manorGate', spawn: true, s: g.si, x: g.x, y: g.y, tier });
  }
  if (M.gates.some((g) => b.structures[g.si].destroyed)) M.gates = M.gates.filter((g) => !b.structures[g.si].destroyed);
}
/** a demon's turn: kill what is near, else make for a rally point and tear a new gate open there */
function demonTurn(b, u) {
  const d = u.manor;
  const foe = closeFoe(b, u, 8);
  if (foe) return strike(b, u, foe);
  const pts = b.cmd.points;
  if (d.goal < 0 || !pts[d.goal] || b.tick > d.until) { d.goal = pts[b.rng.int(0, pts.length - 1)].id; d.until = b.tick + 700; d.wait = 0; }
  const p = pts[d.goal];
  if (Math.max(Math.abs(u.x - p.x), Math.abs(u.y - p.y)) <= 3) {
    if (++d.wait > 45) { openGate(b, p.x + 2, p.y + 2); d.goal = -1; }
    return true;
  }
  goTo(b, u, `mD${p.id}`, p.x, p.y);
  return true;
}

/** a side-2 manor unit's turn (battle.js): residents stand about; demons hunt. Always uses the turn. */
export function manorUnit(b, u) {
  if (u.manor.demon) return demonTurn(b, u);
  if (u.manor.pet) {
    // stroll to a spot near home, stand a while, pick another; bolt from a fight that comes close
    const m = u.manor;
    if (m.wait > 0) { m.wait--; return true; }
    if (Math.abs(u.x - m.tx) + Math.abs(u.y - m.ty) <= 1 || !stepToward(b, u, m.tx, m.ty)) {
      const a = b.rng.next() * Math.PI * 2, d = 2 + b.rng.next() * m.r;
      m.tx = Math.max(2, Math.min(b.W - 3, Math.round(m.hx + Math.cos(a) * d))); m.ty = Math.max(2, Math.min(b.H - 3, Math.round(m.hy + Math.sin(a) * d)));
      m.wait = 6 + ((b.rng.next() * 50) | 0);
    }
    return true;
  }
  return true;
}

export function manorTick(b) {
  const M = b.manor;
  if (!M) return;
  for (const e of b.events) {
    if (e.type !== 'pointTaken' || e.side > 1) continue;
    for (const k of M.perks) if (k.pid === e.point) applyPerk(b, k, b.cmd.points[e.point], e.side);
  }
  // a point with a prize is not taken in passing: it needs a real party on it, and nothing is taken in the first minute
  if (b.tick % 4 === 0) for (const k of M.perks) {
    const p = b.cmd.points[k.pid];
    if (M.claimed.has(k.pid)) { if (p.lockManor) { p.lock = false; p.lockManor = false; } continue; }
    const n = [0, 0];
    near(b, p.x, p.y, 5, (u) => { if (u.alive && u.side < 2 && u.aboard < 0 && Math.max(Math.abs(u.x - p.x), Math.abs(u.y - p.y)) <= 4) n[u.side]++; });
    p.lock = b.tick < 100 || Math.max(n[0], n[1]) < 5; p.lockManor = true;
  }
  necromancy(b);
  for (const id of M.mages) { const u = b.units[id]; if (u.alive && (b.tick + id) % 2 === 0) mageTick(b, u); }
  gateTick(b);
  if (b.tick % 50 === 0) { let n = 0; for (const u of b.units) if (u.alive && u.side === 2 && u.manor && u.manor.demon) n++; M.demons = n; }
}
