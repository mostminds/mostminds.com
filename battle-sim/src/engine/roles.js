// Specialised roles: who in an army is a marksman or a sniper, a pikeman braced for horse, a scout and
// saboteur, a big-game hunter, a squad medic, a horse archer; which units are heavy enough to shove
// lesser troops aside and which stand their ground against the big ones. And what each of them does
// with his turn when his trade calls for it (everything else is the ordinary fight in battle.js).
//
// Called from command.js (assignSpecs from initCommand and for late arrivals; combatDuty and roleDuty
// from specDuty) and from small hooks in battle.js (roleMult in attack, targetBias in pickTarget,
// shove in walk; the marksman's reach is u.rangeBonus in unitRange).
//
// Supply goes through supply.js (drawSupply, addSupply) and idle scouts and hunters go to
// neutrals.js (neutralDuty) when those are present; without them the roles fall back on the
// stock at the rally points and on the fight.
import * as B from './battle.js';
import { STRUCTURES } from '../data/structures.js';
import { attackRoll, maxHit, combatLevel } from './combat.js';
import { startBuild, finishBuild } from './command.js';
import * as SUP from './supply.js';
import * as NEU from './neutrals.js';
import { hexedHeal } from './bosses.js';

const INF = 32767;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const has = (d, type) => (d.abilities || []).some((a) => a.type === type);
const weapon = (d) => (d.model && d.model.weapon) || '';
const bodyOf = (d) => (d.model && d.model.body) || '';
const mounted = (d) => !!(d.model && (d.model.body === 'rider' || d.model.mountType));
const POLE = new Set(['pike', 'halberd', 'glaive', 'naginata']);
const HUNT = new Set(['javelin', 'harpoon', 'trident']);
const SHOT = new Set(['longbow', 'crossbow', 'handgun', 'repeater', 'axeGun', 'bow']);
const FOOT = new Set(['humanoid', 'skeleton', 'naga']);
const MISSILE = new Set(['bow', 'longbow', 'crossbow', 'handgun', 'repeater', 'blunderbuss', 'javelin']);

// ---------------------------------------------------------------------------------------------
// Who gets which trade
// ---------------------------------------------------------------------------------------------
/** what a unit's def makes of it: a fixed trade, a candidate for one, and the two flags */
export function classify(d) {
  if (d._roles) return d._roles;
  const w = weapon(d), body = bodyOf(d), size = d.size || 1, move = d.move || 1, name = d.name || '';
  const ground = !d.fly, foot = ground && !mounted(d) && FOOT.has(body);
  let kind = 'line';
  if (d.leader) kind = 'line';
  else if (has(d, 'heal')) kind = 'medic';
  else if (has(d, 'repair')) kind = 'engineer';
  else if (!ground || d.role === 'siege') kind = 'line';
  else if (mounted(d) && (d.style !== 'melee' || (MISSILE.has(w) && size === 1))) kind = 'horseArcher'; // (riders sculpted with a bow or a gun shoot from the saddle)
  else if (d.carnTrade) kind = d.carnTrade; // carnival troops say their trade outright (src/data/carnivalUnits.js)
  else if (/scout|outrider|shinobi|ranger|pathfinder|saboteur|infiltrat/i.test(name) && size === 1) kind = 'scout!';
  else if (/sniper|marksm|sharpshoot|rifle|deadeye/i.test(name) && d.style === 'ranged' && size === 1) kind = 'marksman!';
  else if (foot && size === 1 && d.style === 'melee' && (POLE.has(w) || ((w === 'spear' || w === 'trident') && has(d, 'protect')) || /pike|halberd/i.test(name))) kind = 'antiCav';
  else if (foot && size === 1 && (HUNT.has(w) || w === 'lance' || /hunt|slayer|harpoon|trapper|tusk/i.test(name))) kind = 'hunter?';
  else if (d.style === 'ranged' && foot && size === 1 && SHOT.has(w) && (d.range || 1) >= 7 && !has(d, 'splash')) kind = 'marksman?';
  else if (size === 1 && d.style === 'melee' && move >= 2 && ((foot && d.role === 'skirmisher') || (mounted(d) && w !== 'lance' && !(d.model && d.model.barding) && d.hp <= 60))) kind = 'scout?';
  const heavy = ground && size >= 2;
  const r = { kind, heavy, saddleShot: kind === 'horseArcher' && d.style === 'melee', antiLarge: kind === 'antiCav' || kind === 'hunter?' || (ground && w === 'lance'), sniper: kind === 'marksman!' || (kind === 'marksman?' && (d.range || 1) >= 9) };
  Object.defineProperty(d, '_roles', { value: r, enumerable: false });
  return r;
}
/** mounted, or a beast or chariot that charges at the gallop: what pikes are braced against */
export function isCav(d) {
  if (d._cav !== undefined) return d._cav;
  const v = !d.fly && (mounted(d) || (has(d, 'charge') && (d.move || 1) >= 2));
  Object.defineProperty(d, '_cav', { value: v, enumerable: false });
  return v;
}

function roleState(b) {
  return (b.roles ||= { icpt: new Map(), tally: [{}, {}, {}], said: new Map(), defs: {} });
}
const liveSpec = (b, side, spec) => { let n = 0; for (const u of b.units) if (u.alive && u.side === side && u.spec === spec) n++; return n; };

/** give each of these units of one side its trade (called at the start, and for each unit that arrives later) */
export function assignSpecs(b, side, units) {
  if (globalThis.__rolesOff) { for (const u of units) if (u.spec !== 'commander') u.spec = has(u.def, 'heal') ? 'medic' : has(u.def, 'repair') ? 'engineer' : u.def.role === 'artillery' ? 'marksman' : 'line'; return; } // A/B testing only
  const R = roleState(b), tally = R.tally[side] || (R.tally[side] = {});
  const total = b.units.reduce((n, u) => n + (u.side === side ? 1 : 0), 0);
  const capScout = Math.max(2, Math.min(10, Math.round(total * 0.05)));
  const capHunter = Math.max(2, Math.min(14, Math.round(total * 0.08)));
  let scouts = liveSpec(b, side, 'scout'), hunters = liveSpec(b, side, 'hunter');
  const spare = { hunter: [], scout: [] };
  for (const u of units) {
    if (u.spec === 'commander') continue;
    const r = classify(u.baseDef || u.def);
    u.heavy = r.heavy; u.antiLarge = r.antiLarge;
    let spec = r.kind;
    if (spec === 'scout!') spec = 'scout';
    else if (spec === 'marksman!') spec = 'marksman';
    else if (spec === 'marksman?') {
      // a third of the bows and guns are picked shots; the rest shoot with the line (and dig in round the points)
      const k = (tally[u.def.id || u.def.name] = (tally[u.def.id || u.def.name] || 0) + 1);
      spec = k % 3 === 1 ? 'marksman' : 'line';
      if (spec === 'line') spare.hunter.push(u);
    } else if (spec === 'hunter?') spec = hunters < capHunter ? 'hunter' : 'line';
    else if (spec === 'scout?') { spec = scouts < capScout && (u.id * 7 + scouts) % 3 === 0 ? 'scout' : 'line'; if (spec === 'line') spare.scout.push(u); }
    else if (spec === 'line' && !u.def.fly && (u.def.size || 1) === 1 && u.def.style === 'melee' && FOOT.has(bodyOf(u.def)) && !u.def.leader) spare.scout.push(u);
    if (spec === 'scout') scouts++;
    if (spec === 'hunter') hunters++;
    u.spec = spec;
    if (spec === 'marksman') { u.sniper = r.sniper; u.rangeBonus = r.sniper ? 3 : 2; }
    if (spec === 'horseArcher') { u.circle = u.id % 2 ? 1 : -1; if (r.saddleShot) { u.def = saddleShot(b, u.def); if (u.ammo === undefined && b.tick > 0) u.ammo = 40; } }
  }
  // an army of any size sends out a few scouts and keeps a couple of hunters, from whoever is lightest
  if (units.length >= 20) {
    const light = spare.scout.filter((u) => u.spec === 'line').sort((p, q) => (q.def.move || 1) - (p.def.move || 1) || p.def.hp - q.def.hp);
    for (const u of light) { if (scouts >= Math.min(capScout, 3)) break; u.spec = 'scout'; scouts++; }
    const shots = spare.hunter.filter((u) => u.spec === 'line');
    for (const u of shots) { if (hunters >= 2) break; u.spec = 'hunter'; u.antiLarge = true; hunters++; }
  }
  if (units.length >= FALLBACK_MIN) fallbackTrades(b, side, units);
}

// Every army has the core trades. One whose roster has no healer, picked shot, pike or hunter of its own details a few
// of its ordinary soldiers to the work (as armies without engineers already do). They are a little worse at it than
// troops bred to the trade.
const FALLBACK_MIN = 8;           // armies smaller than this fight as they are
const FIELD_MEDIC_SHARE = 0.04;   // of the army, at least 2 and at most 8
const FIELD_HEAL = { type: 'heal', amount: 7, range: 3, charges: 8 }; // weaker than a true healer's 10-16
function fallbackTrades(b, side, units) {
  const R = roleState(b);
  const mine = b.units.filter((u) => u.alive && u.side === side);
  const count = (spec) => mine.reduce((n, u) => n + (u.spec === spec ? 1 : 0), 0);
  const total = mine.length, lo = total < 24 ? 1 : 2; // a small host spares one soldier for each trade, not two
  const free = (u) => u.spec === 'line' && !u.def.leader && !u.def.fly && u.def.role !== 'siege' && !u.hero;
  const small = (u) => (u.def.size || 1) === 1;
  const take = (list, n, fn) => { let k = 0; for (const u of list) { if (k >= n) break; if (u.spec !== 'line') continue; fn(u); k++; } return k; };
  // field medics: the least of the foot (casters first: they have the hands for it), given dressings and a weaker heal
  if (!count('medic')) {
    const n = Math.max(lo, Math.min(8, Math.round(total * FIELD_MEDIC_SHARE)));
    const pool = units.filter((u) => free(u) && (u.def.size || 1) <= 2).sort((p, q) => (q.def.style === 'magic') - (p.def.style === 'magic') || small(q) - small(p) || p.def.level - q.def.level);
    take(pool, n, (u) => { u.spec = 'medic'; u.fieldMedic = true; u.def = fieldMedicDef(R, u.def); });
  }
  // picked shots: a third of whatever shoots, with a smaller edge than born marksmen
  if (!count('marksman')) {
    const pool = units.filter((u) => free(u) && u.def.style !== 'melee' && (u.def.range || 1) >= 4 && (u.def.size || 1) <= 2).sort((p, q) => (q.def.range || 1) - (p.def.range || 1));
    take(pool, Math.max(lo, Math.min(10, Math.ceil(pool.length / 3))), (u) => { u.spec = 'marksman'; u.sniper = false; u.rangeBonus = 1; });
  }
  // a wall against riders: the sturdiest foot brace like pikes
  if (!count('antiCav')) {
    const pool = units.filter((u) => free(u) && u.def.style === 'melee' && (u.def.size || 1) <= 2 && (u.def.move || 1) < 2).sort((p, q) => small(q) - small(p) || q.def.hp - p.def.hp);
    take(pool, Math.max(lo, Math.min(16, Math.round(total * 0.1))), (u) => { u.spec = 'antiCav'; u.antiLarge = true; });
  }
  // hunters of great beasts: the hardest hitters
  if (!count('hunter')) {
    const pool = units.filter((u) => free(u) && (u.def.size || 1) <= 2).sort((p, q) => (q.def.max || 0) - (p.def.max || 0));
    take(pool, Math.max(lo, Math.min(6, Math.round(total * 0.04))), (u) => { u.spec = 'hunter'; u.antiLarge = true; });
  }
  // engineers, for hosts with no plain foot to detail (command.js details them where there are)
  if (!count('engineer') && mine.filter((u) => u.spec === 'line' && !u.def.fly && small(u) && u.def.style === 'melee' && u.def.role !== 'siege').length < 8) {
    const pool = units.filter((u) => free(u) && (u.def.size || 1) <= 2).sort((p, q) => p.def.level - q.def.level);
    take(pool, Math.max(lo, Math.min(6, Math.round(total * 0.05))), (u) => { u.spec = 'engineer'; });
  }
}
/** the same soldier with a satchel of dressings: his def plus a modest heal */
function fieldMedicDef(R, d) {
  const key = `medic:${d.id || d.name}:${d.rankOf || 0}:${d.tradeName || ''}`;
  if (R.defs[key]) return R.defs[key];
  const n = { ...d, abilities: [...(d.abilities || []), { ...FIELD_HEAL }] };
  Object.defineProperty(n, '_roles', { value: classify(d), enumerable: false });
  R.defs[key] = n;
  return n;
}

/** a rider sculpted with a bow, gun or javelins but statted for the lance: he shoots from the saddle instead */
function saddleShot(b, d) {
  const R = roleState(b), key = d.id || d.name;
  if (R.defs[key]) return R.defs[key];
  const w = weapon(d), top = Math.max(d.bonus?.att || 0, d.bonus?.rngAtt || 0, 30);
  const n = { ...d, style: 'ranged', rng: Math.max(d.rng || 1, Math.round(((d.att || 1) + (d.str || 1)) / 2)),
    range: w === 'javelin' ? 4 : w === 'handgun' || w === 'blunderbuss' ? 6 : 7, projectile: w === 'handgun' || w === 'blunderbuss' || w === 'crossbow' || w === 'repeater' ? 'bolt' : 'arrow',
    bonus: { ...d.bonus, rngAtt: top, rngStr: Math.round(top * 0.6) }, abilities: (d.abilities || []).filter((a) => a.type !== 'charge'), role: 'skirmisher' };
  delete n.maxHit;
  n.aRoll = attackRoll(n); n.max = maxHit(n); n.level = combatLevel(n);
  Object.defineProperty(n, '_roles', { value: classify(d), enumerable: false });
  R.defs[key] = n;
  return n;
}

// ---------------------------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------------------------
const foe = (u, t) => t.alive && t.side !== u.side && (typeof B.hostile !== 'function' || B.hostile(u, t));
function nearestFoe(b, u, r, pred = null) {
  let best = null, bd = Infinity;
  B.near(b, u.x, u.y, r, (t) => {
    if (!foe(u, t) || t.aboard >= 0 || (pred && !pred(t))) return;
    const d = B.unitDist(u, t);
    if (d <= r && d < bd) { bd = d; best = t; }
  });
  return { t: best, d: bd };
}
function face(u, tx, ty) { if (tx !== u.x || ty !== u.y) u.face = Math.atan2(ty - u.y, tx - u.x); }
const cheb = (u, x, y) => Math.max(Math.abs(u.x - x), Math.abs(u.y - y));
const gapTo = (u, x, y, w = 1, h = 1) => Math.max(Math.max(x - u.x, u.x - (x + w - 1), 0), Math.max(y - u.y, u.y - (y + h - 1), 0));
function say(b, key, every, ev) {
  const R = roleState(b), at = R.said.get(key);
  if (at !== undefined && b.tick - at < every) return;
  R.said.set(key, b.tick);
  b.events.push(ev);
}
// one tile's step that a soldier may take from where he stands (heights, ladders, corners)
function stepFits(b, u, nx, ny) {
  if (!B.canStand(b, nx, ny, u.def.size, u.id, u.side)) return false;
  const a = u.y * b.W + u.x, c = ny * b.W + nx;
  if (Math.abs(b.level[a] - b.level[c]) > 1 && !b.ladder[a] && !b.ladder[c]) return false;
  if (nx !== u.x && ny !== u.y && (!B.walkable(b, nx, u.y) || !B.walkable(b, u.x, ny))) return false;
  return true;
}
function moveTo(b, u, nx, ny) {
  B.occupy(b, u, 0);
  face(u, nx, ny);
  u.x = nx; u.y = ny; u.moved++;
  B.occupy(b, u, 1);
}
/** a few greedy steps by the scoring function (lower is better); false when nothing beats standing still */
function stepBy(b, u, score, steps = u.def.move || 1) {
  let moved = false;
  for (let s = 0; s < steps; s++) {
    let best = null, bv = score(u.x, u.y) - 0.01;
    for (const [dx, dy] of DIRS) {
      const nx = u.x + dx, ny = u.y + dy;
      if (nx < 1 || ny < 1 || nx >= b.W - 1 || ny >= b.H - 1) continue;
      const v = score(nx, ny);
      if (v < bv && stepFits(b, u, nx, ny)) { bv = v; best = [nx, ny]; }
    }
    if (!best) break;
    moveTo(b, u, best[0], best[1]); moved = true;
  }
  return moved;
}
/** walk a path field toward tiles; false when there is no way */
function goField(b, u, key, ttl, tiles, stop = 1, maxD = INF) {
  const f = B.field(b, key, ttl, tiles, maxD);
  if (!f || f[u.y * b.W + u.x] >= INF) return false;
  B.walk(b, u, f, 1, stop);
  return true;
}
const around = (b, x, y, w = 1, h = 1) => () => {
  const out = [];
  for (let yy = y - 1; yy <= y + h; yy++) for (let xx = x - 1; xx <= x + w; xx++) if (B.walkable(b, xx, yy) && (xx < x || yy < y || xx >= x + w || yy >= y + h)) out.push(yy * b.W + xx);
  return out;
};
const pointsOf = (b, side) => b.cmd.points.filter((p) => p.side === side);
function nearestOwnPoint(b, u, r = Infinity) {
  let best = null, bd = r;
  for (const p of b.cmd.points) { if (p.side !== u.side) continue; const d = cheb(u, p.x, p.y); if (d < bd) { bd = d; best = p; } }
  return best;
}

// ---- supply: through supply.js when it is there, else straight from a point's stock ----
function draw(b, u, amount, why) {
  if (typeof SUP.drawSupply === 'function') return SUP.drawSupply(b, u, amount, why) || 0; // (the fallback below is for a build without supply.js)
  const p = nearestOwnPoint(b, u, why === 'heal' ? 10 : 6);
  if (!p || !(p.stock >= amount)) return 0;
  p.stock -= amount;
  return amount;
}
function deliver(b, p, side, x, y, n, by) {
  if (typeof SUP.addSupply === 'function') return SUP.addSupply(b, p, side, x, y, n, by);
  if (p) { p.stock = (p.stock || 0) + n; b.events.push({ type: 'supplyIn', point: p.id, stock: Math.floor(p.stock), by }); }
  return p;
}
function stockAt(p) { return p ? p.stock || 0 : 0; }
const neutral = (b, u) => (typeof NEU.neutralDuty === 'function' ? !!NEU.neutralDuty(b, u) : false);

// ---------------------------------------------------------------------------------------------
// Hooks from battle.js
// ---------------------------------------------------------------------------------------------
/** damage multiplier for u's blow at t (called from attack, before the run-up is reset) */
export function roleMult(b, u, t) {
  if (globalThis.__rolesOff) return 1;
  let m = 1;
  const us = u.spec, ts = t.spec;
  if (us === 'marksman') m *= u.sniper ? 1.4 : 1.25;
  if ((t.def.size || 1) >= 2 && !t.def.fly) { if (us === 'hunter') m *= 1.6; else if (u.antiLarge) m *= 1.25; }
  if (us === 'antiCav' && isCav(t.def)) m *= u.braceUntil > b.tick ? 1.8 : 1.4;
  if (us === 'scout' && ts === 'scout') m *= 1.3;
  // a charge that runs onto levelled pikes is broken, and the pikes strike back at once
  if (ts === 'antiCav' && t.braceUntil > b.tick && u.moved >= 2 && isCav(u.def) && B.unitDist(u, t) <= 1) {
    m *= 0.5; t.cd = 0;
    say(b, `cb${t.id}`, 6, { type: 'chargeBroken', id: t.id, by: u.id, side: t.side });
  }
  return m;
}
/** a lower score makes t a likelier target for u (called from pickTarget) */
export function targetBias(u, t) {
  const s = u.spec;
  if (s === 'hunter') return (t.def.size || 1) >= 2 ? -15 : 0;
  if (s === 'antiCav') return isCav(t.def) ? -10 : 0;
  if (s === 'scout') return t.spec === 'scout' ? -10 : 0;
  if (u.antiLarge && (t.def.size || 1) >= 2) return -6;
  return 0;
}
/**
 * A heavy unit blocked by lesser troops shoves them aside (called from walk when no step is free).
 * Returns the tile it can now step to, or null. Heavy and anti-large troops hold their ground.
 */
export function shove(b, u, f, here) {
  if (!u.heavy || u.def.fly || globalThis.__rolesOff) return null;
  const S = u.def.size || 1;
  let best = null, bv = here;
  for (const [dx, dy] of DIRS) {
    if (dx && dy) continue;
    const nx = u.x + dx, ny = u.y + dy;
    if (nx < 0 || ny < 0 || nx + S > b.W || ny + S > b.H) continue;
    const v = f[ny * b.W + nx];
    if (v >= bv) continue;
    // every tile of the new footprint walkable, and everyone on it someone who can be moved
    const who = new Set();
    let ok = true;
    for (let yy = ny; yy < ny + S && ok; yy++) for (let xx = nx; xx < nx + S; xx++) {
      if (!B.walkable(b, xx, yy)) { ok = false; break; }
      const i = yy * b.W + xx;
      if (b.door[i] >= 0 && b.door[i] !== u.side) { ok = false; break; }
      const o = b.occ[i];
      if (o && o - 1 !== u.id) {
        const v2 = b.units[o - 1];
        if (!v2 || v2.heavy || v2.antiLarge || (v2.def.size || 1) > 1 || v2.def.fly || v2.def.leader) { ok = false; break; }
        who.add(v2);
      }
    }
    if (ok && who.size) { bv = v; best = { nx, ny, dx, dy, who }; }
  }
  if (!best) return null;
  // find each of them a free tile beside him, off the new footprint, pushed the way the big one goes
  const inFoot = (x, y) => x >= best.nx && y >= best.ny && x < best.nx + S && y < best.ny + S;
  const plan = [], taken = new Set();
  for (const v of best.who) {
    let spot = null, sv = Infinity;
    for (const [ex, ey] of DIRS) {
      const x = v.x + ex, y = v.y + ey, k = y * b.W + x;
      if (inFoot(x, y) || taken.has(k) || !B.canStand(b, x, y, 1, v.id, v.side)) continue;
      if (Math.abs(b.level[v.y * b.W + v.x] - b.level[k]) > 1) continue;
      const sc = -(ex * best.dx + ey * best.dy) + (ex && ey ? 0.3 : 0);
      if (sc < sv) { sv = sc; spot = [x, y]; }
    }
    if (!spot) return null;
    taken.add(spot[1] * b.W + spot[0]);
    plan.push([v, spot]);
  }
  for (const [v, [x, y]] of plan) {
    B.occupy(b, v, 0); v.x = x; v.y = y; B.occupy(b, v, 1);
    v.pinUntil = Math.max(v.pinUntil || 0, b.tick + 2);
    if (foe(u, v) && b.rng.chance(0.5)) B.queueHit(b, u, v, b.rng.int(0, 3), 1, 'stomp', true, { x: u.x, y: u.y });
  }
  say(b, `sh${u.id}`, 12, { type: 'shove', id: u.id, n: plan.length, side: u.side });
  return [best.nx, best.ny];
}

// ---------------------------------------------------------------------------------------------
// Duties (from specDuty in command.js); true when the unit has spent its turn
// ---------------------------------------------------------------------------------------------
/** the parts of a trade that are fighting: these go on at any hour of the battle */
export function combatDuty(b, u) {
  if (u.side > 1 || globalThis.__rolesOff) return false;
  if (u.spec === 'antiCav') return antiCavDuty(b, u);
  if (u.spec === 'horseArcher') return horseArcherDuty(b, u);
  if (u.spec === 'medic') return squadMedic(b, u);
  return false;
}
/** the rest of a trade: posts and towers, cover, scouting and sabotage, the hunt */
export function roleDuty(b, u) {
  if (u.side > 1 || globalThis.__rolesOff) return false;
  if (u.spec === 'marksman') return marksmanDuty(b, u);
  if (u.spec === 'scout') return scoutDuty(b, u);
  if (u.spec === 'hunter') return hunterDuty(b, u);
  if (u.spec === 'line' && u.ammo !== undefined) return coverDuty(b, u);
  return false;
}

// ---- anti-cavalry: brace against a charge, and intercept riders going for the soft troops ----
const soft = (a) => a.def.style !== 'melee' || a.spec === 'medic' || a.spec === 'engineer' || a.def.role === 'support';
function antiCavDuty(b, u) {
  const braced = u.braceUntil > b.tick;
  let cav = null, cd = 7, adj = false;
  B.near(b, u.x, u.y, 7, (t) => {
    if (!foe(u, t) || t.aboard >= 0 || t.def.fly) return;
    const d = B.unitDist(u, t);
    if (d <= 1) adj = true;
    if (d < cd && isCav(t.def)) { cd = d; cav = t; }
  });
  if (adj) return false; // something in reach: strike (the levelled pike goes for the rider first)
  if (cav && cd <= 5) {
    const closing = Math.hypot(cav.x - u.x, cav.y - u.y) < Math.hypot(cav.px - u.x, cav.py - u.y) || cav.moved >= 2;
    if (closing || braced) {
      if (!braced) b.events.push({ type: 'brace', id: u.id, side: u.side, against: cav.id });
      u.braceUntil = b.tick + 4;
      face(u, cav.x, cav.y);
      return true; // stand and take the charge
    }
  }
  if (braced) return true;
  // intercept: a rider making for our shooters, healers or engineers
  const R = roleState(b);
  let t = u.icpt >= 0 ? b.units[u.icpt] : null;
  if (t && (!t.alive || u.icptUntil < b.tick || cheb(u, t.x, t.y) > 16)) { R.icpt.set(t.id, Math.max(0, (R.icpt.get(t.id) || 1) - 1)); t = null; u.icpt = -1; }
  if (!t && (b.tick + u.id) % 4 === 0) {
    let best = null, bd = 13;
    B.near(b, u.x, u.y, 12, (c) => {
      if (!foe(u, c) || c.aboard >= 0 || c.def.fly || !isCav(c.def) || (R.icpt.get(c.id) || 0) >= 2) return;
      const d = cheb(u, c.x, c.y);
      if (d >= bd) return;
      let prey = false;
      B.near(b, c.x, c.y, 6, (a) => { if (!prey && a.alive && a.side === u.side && a.aboard < 0 && soft(a) && cheb(a, c.x, c.y) <= 6) prey = true; });
      if (prey) { bd = d; best = c; }
    });
    if (best) {
      t = best; u.icpt = best.id; u.icptUntil = b.tick + 20;
      R.icpt.set(best.id, (R.icpt.get(best.id) || 0) + 1);
      b.events.push({ type: 'intercept', id: u.id, to: best.id, side: u.side });
    }
  }
  if (!t) return false;
  // cut across its path: make for the ground between the rider and the nearest of ours it is after
  const tx = t.x + Math.sign(t.x - t.px) * 2, ty = t.y + Math.sign(t.y - t.py) * 2;
  return stepBy(b, u, (x, y) => Math.max(Math.abs(x - tx), Math.abs(y - ty)) + 0.3 * Math.hypot(x - tx, y - ty));
}

// ---- horse archers: loose, then wheel round at bow range; gallop off from the foot that closes in ----
function horseArcherDuty(b, u) {
  const R = (u.def.range || 1) + (u.rangeBonus || 0);
  const { t, d } = nearestFoe(b, u, R + 3, (x) => !x.def.fly);
  if (!t) { u.feintUntil = 0; return false; }
  // the feigned retreat: off at the gallop for a few ticks, then turn and shoot
  if (u.feintUntil > b.tick) { flee(b, u, t); return true; }
  if (t.def.style === 'melee' && d <= 2 && !(u.feintCd > b.tick)) {
    if (flee(b, u, t)) {
      u.feintUntil = b.tick + 3; u.feintCd = b.tick + 14;
      say(b, `fe${u.id}`, 20, { type: 'feint', id: u.id, side: u.side, from: t.id });
      return true;
    }
  }
  if (u.cd <= 0 || d > R) return false; // a shot ready, or out of reach: the ordinary fight
  // circle the enemy at a little inside bow range between shots
  const want = Math.max(2, R - 1), cx = t.x, cy = t.y, dir = u.circle || 1;
  const moved = stepBy(b, u, (x, y) => {
    const dd = Math.max(Math.abs(x - cx), Math.abs(y - cy));
    const tang = ((u.y - cy) * (x - u.x) - (u.x - cx) * (y - u.y)) * dir; // positive when going round the chosen way
    return Math.abs(dd - want) * 1.5 - tang * 0.6;
  }, 1);
  if (moved) face(u, cx, cy);
  else u.circle = -dir; // blocked: wheel the other way next time
  return moved;
}
function flee(b, u, t) {
  return stepBy(b, u, (x, y) => -Math.hypot(x - t.x, y - t.y) + (b.level[y * b.W + x] ? 0 : 0));
}

// ---- the squad medic: keeps to his squad and heals the worst hurt, paying in Supply ----
function squadMedic(b, u) {
  const heal = u.def.abilities.find((a) => a.type === 'heal');
  if (!heal || (u.bearing !== undefined && u.bearing !== null)) return false;
  const charges = heal.charges || 20;
  // dressings run out: draw fresh from the nearest stores, or the medical tent of anyone at all
  if ((u.heals || 0) >= charges && draw(b, u, 0.34, 'heal') > 0) { u.heals = 0; u.outSaid = false; b.events.push({ type: 'resupplied', id: u.id, medic: true }); }
  const ward = b.squads[u.ward] || b.squads[u.squad];
  if (u.cd <= 0) {
    let best = null, bs = 0.9;
    const consider = (a, bias) => {
      if (!a.alive || a.side !== u.side || a.aboard >= 0 || a.def.fly || a.hp >= a.def.hp || B.unitDist(u, a) > heal.range) return;
      const r = a.hp / a.def.hp + bias;
      if (r < bs) { bs = r; best = a; }
    };
    if (ward) for (const id of ward.members) consider(b.units[id], -0.1);
    if (!best) B.near(b, u.x, u.y, heal.range + 1, (a) => consider(a, 0));
    if (best) {
      const paid = draw(b, u, 0.05, 'heal') > 0;
      if (!paid && (u.heals || 0) >= charges) return false;
      if (!paid) u.heals = (u.heals || 0) + 1;
      const amt = b.rng.int(Math.ceil(heal.amount * 0.75), heal.amount);
      if (!hexedHeal(b, u, best, amt)) best.hp = Math.min(best.def.hp, best.hp + amt); // hexed by the Conjoined Choir: it wounds (bosses.js)
      u.cd = u.def.speed;
      face(u, best.x, best.y);
      b.events.push({ type: 'heal', from: u.id, to: best.id, amount: amt, active: true, paid });
      return true;
    }
  }
  // keep up with the squad: a few tiles behind its middle, out of the press
  if (ward && ward.alive > 0 && ward.side === u.side && (b.tick + u.id) % 2 === 0) {
    const d = Math.hypot(ward.cx - u.x, ward.cy - u.y);
    if (d > 6 && nearestFoe(b, u, 4).d > 3) {
      const tx = ward.cx, ty = ward.cy;
      if (d < 20) return stepBy(b, u, (x, y) => Math.hypot(x - tx, y - ty));
      return goField(b, u, `ms${ward.id}:${Math.round(tx) >> 2},${Math.round(ty) >> 2}`, 20, () => { const x = Math.round(tx), y = Math.round(ty); return B.walkable(b, x, y) ? [y * b.W + x] : []; }, 3);
    }
  }
  return false;
}

// ---- posts: vanguards and marksmen garrison the point they are posted to (u.post); fronts.js and supply.js
// stand them on the towers and the fallback lines, so a posted soldier's turn is left to those ----
/** the held point this soldier is posted to, or null */
export function posted(b, u) {
  if (u.post === undefined || u.post === null || u.post < 0 || !b.cmd) return null;
  const p = b.cmd.points[u.post];
  return p && p.side === u.side ? p : null;
}

// ---- marksmen: with the engineers they raise a watchtower at their post, then shoot from it ----
const isTower = (s) => !s.destroyed && (s.type === 'tower' || s.type === 'ringTower' || STRUCTURES[s.type]?.as === 'tower'); // (the carnival's rickety watchtower)
function towerNear(b, side, p) {
  if (typeof SUP.towersAt === 'function') return SUP.towersAt(b, p).some((i) => b.structures[i].side === side);
  return b.structures.some((s) => isTower(s) && s.side === side && Math.hypot(s.x - p.x, s.y - p.y) < 12);
}
function marksmanDuty(b, u) {
  const p = posted(b, u);
  if (!p) return false;
  const R = (u.def.range || 1) + (u.rangeBonus || 0);
  if (nearestFoe(b, u, R + 2).d <= R + 1) return false; // shoot
  const C = b.cmd;
  let site = C.builds.find((s) => !s.done && s.point === p.id && s.side === u.side && s.type === 'tower');
  if (!site && cheb(u, p.x, p.y) <= 6 && (b.tick + u.id) % 10 === 0 && stockAt(p) >= (SUP.AMMO_RESERVE ?? 1.5) + 4 && !towerNear(b, u.side, p)) {
    let eng = false;
    B.near(b, p.x, p.y, 14, (a) => { if (!eng && a.alive && a.side === u.side && a.spec === 'engineer') eng = true; });
    if (eng) {
      site = typeof SUP.orderBuild === 'function' ? SUP.orderBuild(b, u.side, p, 'tower') : startBuild(b, u.side, p, 'tower', false, angleToFoe(b, p));
      if (site) b.events.push({ type: 'watchtower', by: u.id, point: p.id, site: site.id, side: u.side });
    }
  }
  if (site && !site.done && gapTo(u, site.x, site.y, site.w, site.h) <= 8) return workOn(b, u, site);
  return false; // on to his post (fronts.js)
}
function angleToFoe(b, p) {
  let best = null, bd = Infinity;
  for (const q of b.cmd.points) { if (q.side === p.side || q.side > 1) continue; const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < bd) { bd = d; best = q; } }
  if (best) return Math.atan2(best.y - p.y, best.x - p.x);
  return p.side === 0 ? 0 : Math.PI;
}
function workOn(b, u, s) {
  if (typeof SUP.workBuild === 'function') return SUP.workBuild(b, u, s);
  if (gapTo(u, s.x, s.y, s.w, s.h) <= 1) {
    if (u.cd > 0) return true;
    s.progress++; u.cd = Math.max(1, u.def.speed >> 1); u.lastAttack = b.tick;
    face(u, s.x + (s.w >> 1), s.y + (s.h >> 1));
    if (s.progress >= s.work) finishBuild(b, s, u);
    return true;
  }
  return goField(b, u, `site${s.id}`, 40, around(b, s.x, s.y, s.w, s.h), 0);
}

// ---- ranged line troops: dig in round a held point (sandbags, barricades, palisades), paid from its stock ----
const COVER = ['sandbags', 'barricade', 'palisade'];
// BALANCE: a ranged troop digs in only while the point has its ammunition reserve and a load over it
// (the reserve is supply.js AMMO_RESERVE), and a point gets at most COVER_MAX works, COVER_PER_TIER more a tier
const COVER_FLOOR = () => (SUP.AMMO_RESERVE ?? 2.5) + 1;
const COVER_MAX = 3, COVER_PER_TIER = 1;
function coverDuty(b, u) {
  const C = b.cmd;
  if (u.coverSite !== undefined && u.coverSite >= 0) {
    const s = C.builds[u.coverSite];
    if (!s || s.done || nearestFoe(b, u, 9).d <= 8) { u.coverSite = -1; return false; }
    return workOn(b, u, s);
  }
  if ((b.tick + u.id) % 15 !== 0 || u.ammo <= 5) return false;
  const p = nearestOwnPoint(b, u, 6);
  if (!p || stockAt(p) < COVER_FLOOR()) return false; // BALANCE: cover is never dug out of the ammunition reserve
  const works = C.builds.filter((s) => s.point === p.id && COVER.includes(s.type));
  const open = works.find((s) => !s.done);
  if (!open && works.length >= COVER_MAX + COVER_PER_TIER * (p.tier || 0)) return false;
  if (nearestFoe(b, u, 13).d <= 12) return false;
  let s = open;
  if (!s) {
    const kind = COVER[works.length % 3];
    const order = (k) => (typeof SUP.orderBuild === 'function' ? SUP.orderBuild(b, u.side, p, k) : startBuild(b, u.side, p, k, false, angleToFoe(b, p)));
    s = order(kind) || (kind === 'palisade' ? order('barricade') : null);
    if (!s) return false;
    b.events.push({ type: 'cover', by: u.id, point: p.id, kind: s.type, site: s.id, side: u.side });
  }
  u.coverSite = s.id;
  return workOn(b, u, s);
}

// ---- scouts and saboteurs: steal stores, wreck the enemy's works, hunt his scouts ----
const enemyWork = (b, u, s) => !s.destroyed && s.hp > 0 && s.side !== undefined && s.side !== null && s.side !== u.side && s.side < 2
  && (s.built || /^camp/.test(s.type) || STRUCTURES[s.type]?.kind || STRUCTURES[s.type]?.weapon || s.type === 'tower' || s.type === 'tent');
function guarded(b, x, y, side, r = 5) {
  let n = 0;
  B.near(b, x, y, r, (t) => { if (t.alive && t.side !== side && t.side < 2 && t.aboard < 0 && cheb(t, x, y) <= r) n++; });
  return n;
}
function scoutDuty(b, u) {
  const C = b.cmd;
  if (nearestFoe(b, u, 3, (t) => !t.def.fly).d <= 2) return false; // caught: fight
  // home with what was taken
  if (u.carry && u.lootN) {
    const p = nearestOwnPoint(b, u);
    if (!p) { u.carry = 0; u.lootN = 0; return false; }
    if (cheb(u, p.x, p.y) <= 1) {
      deliver(b, p, u.side, u.x, u.y, u.lootN, u.id);
      u.carry = 0; u.lootN = 0;
      return true;
    }
    if (goField(b, u, `pt${p.id}`, 40, () => [p.y * b.W + p.x], 1)) return true;
    u.carry = 0; u.lootN = 0; return false;
  }
  // the enemy's scouts are fair game for ours
  const prey = nearestFoe(b, u, 14, (t) => t.spec === 'scout' && !t.def.fly);
  if (prey.t) {
    if (u.huntId !== prey.t.id) { u.huntId = prey.t.id; b.events.push({ type: 'scoutHunt', by: u.id, to: prey.t.id, side: u.side }); }
    if (prey.d <= 1) return false;
    return stepBy(b, u, (x, y) => Math.max(Math.abs(x - prey.t.x), Math.abs(y - prey.t.y)));
  }
  if (nearestFoe(b, u, 5, (t) => !t.def.fly).d <= 4) return false;
  // pick a mark now and then: a work of theirs close by, else their stores, else any work of theirs
  if (!u.mark || (b.tick + u.id) % 30 === 0 || markGone(b, u, u.mark)) u.mark = pickMark(b, u);
  const m = u.mark;
  if (m && m.si !== undefined) {
    const s = b.structures[m.si];
    if (gapTo(u, s.x, s.y, s.w, s.h) <= 1) {
      if (u.cd > 0) return true;
      const dmg = Math.max(40, (u.def.max || 8) * 5);
      B.damageStructure(b, m.si, dmg, u);
      u.cd = u.def.speed; u.lastAttack = b.tick;
      face(u, s.x + (s.w >> 1), s.y + (s.h >> 1));
      if (s.destroyed) b.events.push({ type: 'sabotage', by: u.id, si: m.si, side: u.side, kind: s.type, wrecked: true });
      else say(b, `sb${u.id}:${m.si}`, 12, { type: 'sabotage', by: u.id, si: m.si, side: u.side, kind: s.type });
      return true;
    }
    if (goField(b, u, `sab${m.si}`, 60, around(b, s.x, s.y, s.w, s.h), 0)) return true;
    u.mark = null;
  } else if (m && m.point !== undefined) {
    const p = C.points[m.point];
    if (cheb(u, p.x, p.y) <= 1) {
      if (u.cd > 0) return true;
      const n = Math.min(1, stockAt(p));
      if (n > 0) {
        const got = typeof SUP.takeSupply === 'function' ? SUP.takeSupply(b, p, n) : (p.stock -= n, n);
        u.carry = 1; u.lootN = got; u.cd = u.def.speed;
        b.events.push({ type: 'stolen', by: u.id, point: p.id, n: got, side: u.side });
      }
      u.mark = null;
      return true;
    }
    if (goField(b, u, `pt${p.id}`, 40, () => [p.y * b.W + p.x], 1)) return true;
    u.mark = null;
  }
  // nothing to steal or wreck: a tribute run to a mercenary camp, if there is one
  return neutral(b, u);
}
function markGone(b, u, m) {
  if (m.si !== undefined) return !enemyWork(b, u, b.structures[m.si]);
  if (m.point !== undefined) { const p = b.cmd.points[m.point]; return !p || p.side === u.side || p.side > 1 || stockAt(p) < 1; }
  return true;
}
function pickMark(b, u) {
  let best = null, bd = 70;
  b.structures.forEach((s, i) => {
    if (!enemyWork(b, u, s)) return;
    const d = Math.hypot(s.x - u.x, s.y - u.y) - (/^camp/.test(s.type) ? 8 : 0);
    if (d < bd && guarded(b, s.x, s.y, u.side, 4) < 4) { bd = d; best = { si: i }; }
  });
  for (const p of b.cmd.points) {
    if (p.side === u.side || p.side > 1 || stockAt(p) < 1) continue;
    const d = Math.hypot(p.x - u.x, p.y - u.y) - 6;
    if (d < bd && guarded(b, p.x, p.y, u.side) < 4) { bd = d; best = { point: p.id }; }
  }
  return best;
}

// ---- big-game hunters: go for the big beasts in the fight; when not needed, for the monsters on the fringes ----
function hunterDuty(b, u) {
  const big = nearestFoe(b, u, 16, (t) => (t.def.size || 1) >= 2 && !t.def.fly);
  if (big.t) {
    if (u.huntId !== big.t.id) { u.huntId = big.t.id; b.events.push({ type: 'hunt', by: u.id, to: big.t.id, side: u.side }); }
    const R = Math.max(1, (u.def.range || 1));
    if (big.d <= R) return false; // in reach: the ordinary blow, aimed at the beast
    if (nearestFoe(b, u, 2, (t) => !t.def.fly).d <= 1) return false;
    const t = big.t;
    return stepBy(b, u, (x, y) => Math.abs(Math.max(Math.abs(x - t.x), Math.abs(y - t.y)) - R));
  }
  if (nearestFoe(b, u, 18).d <= 17) return false; // the front needs him
  return neutral(b, u);
}

// a summary for the report and the views: how many of each trade a side has
export function specCounts(b, side) {
  const out = {};
  for (const u of b.units) if (u.alive && u.side === side) out[u.spec || 'none'] = (out[u.spec || 'none'] || 0) + 1;
  return out;
}
void pointsOf;
