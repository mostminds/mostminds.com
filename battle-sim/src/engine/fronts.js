// Fixed rally points, the teams that fight over them, generals, and the wounded.
//
// Every land battle has rally points at fixed places (scn.points, or a default pair a side).
// An attacking army's are fortified camps with siege weapons and stores; a defender's are lightly
// fortified posts where engineers raise what the fight calls for: guns against ships, against
// infantry, against fliers. A point changes hands when only the other side's soldiers have stood on
// it for a while. Part of each army is told off to hold its own points, the rest to take the
// enemy's, a named point each.
//
// Each side may have a general (or king, warboss, ...): one soldier of ordinary size and great
// strength who keeps to his headquarters. To win, a side must hold every rally point and the enemy
// general must be dead. (A side with nobody left has lost in any case.)
//
// The wounded: a soldier struck down may be left alive on the field. A medic goes to him, takes
// him up on a stretcher and carries him to an aid tent (raising one at the nearest rally point if
// there is none); after a while there he returns to the fight. Left too long, he dies.
import { field, walk, nearestEnemyDist, squadUnits, addSquad, freeTileNear, reviveUnit, walkable } from './battle.js';
import { addPoint, startBuild, finishBuild } from './command.js';
import { STRUCTURES } from '../data/structures.js';
import { isWater } from './terrain.js';
import { infraAt, postSpot, rebuildDuty } from './supply.js';

const HOLD_R = 4;       // tiles round a point that count as standing on it
const TAKE = 24;        // ticks of sole possession that turn a point
const BLEED = 260;      // ticks a wounded man lasts where he fell
const MEND = 50;        // ticks in the tent before he is fit again
// BALANCE: the defenders' sally. A defending army used to send well over half its squads out to assault
// the attackers' camps from the first minute, into a host half again to twice its size, and was beaten in
// the open in front of its own walls. Now a defender that is outmatched in the field (its hit points under
// SALLY_AT times the enemy's) keeps DEF_HOLD of its squads on its points, less DEF_QUIET for each round the
// battle has gone quiet; one that is not outmatched behaves as before (DEF_SHARE, less its garrison).
const ROUT_RATIO = 0.25, ROUT_TICKS = 150; // BALANCE: see frontsWinner (the rout)
// BALANCE (battle length): late in the day (LATE_DAY of the time limit, at least LATE_MIN ticks; it was a
// flat 2000) every garrison goes out and points turn at the plain rate; a quiet battle sends its garrison out
// from the GARRISON_QUIET-th quiet round, half of it a round (was a third); a commander's tent makes a point
// CMD_TAKE times slower to turn and each tier adds TIER_TAKE ticks (both kept as they were: making the
// camps easier to take shortened nothing and handed the attackers five more wins in 32)
const LATE_DAY = 0.22, LATE_MIN = 1200, GARRISON_QUIET = 2, CMD_TAKE = 1.4, TIER_TAKE = 4;
const lateDay = (b) => Math.max(LATE_MIN, (b.maxTicks || 3000) * LATE_DAY);
const STALL_MIN = 800, STALL_TICKS = 450, STALL_LOSS = 0.04; // BALANCE: see frontsWinner (the lull); STALL_MIN is at least a quarter of the time limit, STALL_TICKS scales with maps over 128 tiles
const SCORE_POINTS = 0.5, SCORE_GENERAL = 0.1; // BALANCE: the score at the time limit or a lull: weight of ground held (the rest is strength left) and of a living general
const SALLY_AT = 1.1, DEF_HOLD = 0.75, DEF_QUIET = 0.08, DEF_SHARE = 0.42;

/** the default points for a map that names none: two a side, each in its own ground */
function defaultPoints(b, scn) {
  const { W, H } = b, out = [];
  if (b.mode === 'amphibious') {
    // the landing force's are where it comes ashore; the defenders' are inland
    for (const fy of [0.34, 0.66]) {
      const y = Math.round(H * fy);
      let x = 2; while (x < W - 3 && isWater(b.terrain[y * W + x])) x++;
      out.push({ x: Math.min(W - 3, x + 3), y, side: 0, role: 'camp' });
    }
    let sx = 0, sy = 0, n = 0;
    for (let i = 0; i < W * H; i += 3) if (!isWater(b.terrain[i])) { sx += i % W; sy += (i / W) | 0; n++; }
    const cx = n ? sx / n : W * 0.7, cy = n ? sy / n : H / 2;
    out.push({ x: Math.round(cx + W * 0.06), y: Math.round(cy - H * 0.14), side: 1, role: 'post' }, { x: Math.round(cx + W * 0.06), y: Math.round(cy + H * 0.14), side: 1, role: 'hq' });
  } else {
    for (const [fx, side] of [[0.15, 0], [0.85, 1]]) for (const fy of [0.3, 0.7]) out.push({ x: Math.round(W * fx), y: Math.round(H * fy), side, role: fy < 0.5 ? 'hq' : (b.sides[side].posture === 'defend' ? 'post' : 'camp') });
  }
  void scn;
  return out;
}

/** the rally points this battle will be fought over, as the scenario names them or as the map suggests */
export function plannedPoints(b, scn) { return scn.points && scn.points.length ? scn.points : defaultPoints(b, scn); }

export function initFronts(b, scn) {
  if (scn.ctf || scn.fronts === false || !b.cmd || !b.units.length) return;
  const list = plannedPoints(b, scn);
  const F = (b.fronts = { points: [], hq: [-1, -1], leader: [-1, -1], down: [], teamsAt: 0, lost: [false, false] });
  for (const [src, sp] of list.entries()) {
    const p = addPoint(b, sp.side, sp.role === 'camp' ? 'camp' : sp.role === 'hq' ? 'hq' : 'post', sp.x, sp.y);
    if (!p) continue;
    Object.assign(p, { src, hub: !!sp.hub, main: !!sp.main, site: sp.site || null, beach: sp.beach ?? (b.mode === 'amphibious' && sp.side === 0), fixed: true, home: sp.side, role: sp.role || 'post', cap: 0, stock: sp.stock ?? (sp.role === 'camp' ? 7 : 5), name: sp.name || null });
    F.points.push(p.id);
    if (sp.role === 'hq' || F.hq[sp.side] < 0) F.hq[sp.side] = p.id;
  }
  if (!F.points.length) { b.fronts = null; return; }
  for (const u of b.units) if (u.def.leader && F.leader[u.side] < 0) F.leader[u.side] = u.id;
  // the defenders' squads start as the guard of the post they were placed at
  const bySrc = new Map(F.points.map((id) => [b.cmd.points[id].src, id]));
  for (const sq of b.squads) { const u = b.units[sq.members[0]]; if (u && u.home !== undefined && bySrc.has(u.home)) sq.front = { kind: 'guard', point: bySrc.get(u.home) }; }
  // the squads have not been walked yet, so their centres are still 0,0: work them out before telling anyone where to go
  if (!globalThis.__noCentreFix) for (const sq of b.squads) {
    const us = squadUnits(b, sq).filter((u) => u.alive && u.x >= 0);
    if (us.length) { sq.cx = us.reduce((a, u) => a + u.x, 0) / us.length; sq.cy = us.reduce((a, u) => a + u.y, 0) / us.length; }
  }
  assignTeams(b);
}

const pt = (b, id) => b.cmd.points[id];
const fixedPoints = (b) => b.fronts.points.map((id) => pt(b, id));
const distTo = (u, p) => Math.max(Math.abs(u.x - p.x), Math.abs(u.y - p.y));

// The garrison: a side's vanguards and marksmen are posted (u.post) to the points it holds, the
// headquarters and the landings first, and stay there: they man the towers and hold the fallback lines.
const POSTED = new Set(['vanguard', 'marksman']);
function postGarrison(b, side, own, quiet, hold = false) {
  if (globalThis.__supplyOff) return 0;
  const F = b.fronts, load = new Map(own.map((p) => [p.id, 0])), free = [];
  const wt = (q) => (q.id === F.hq[side] ? 2 : q.hub ? 1.6 : q.main ? 1.3 : 1) * (1 + (q.tier || 0) * 0.25);
  let n = 0;
  for (const u of b.units) {
    if (!u.alive || u.side !== side || !POSTED.has(u.spec) || u.def.fly || u.def.leader || u.x < 0) continue;
    n++;
    if (u.post !== undefined && load.has(u.post)) load.set(u.post, load.get(u.post) + 1); else free.push(u);
  }
  // a quiet battle sends its garrison out, a third more each time nothing has fallen; and late in the day
  // everyone goes
  // (BALANCE: not a defender outmatched in the field, whose garrison is all that holds its walls; the lull in
  // frontsWinner ends that battle if nothing more happens)
  const release = hold ? 0 : b.tick > lateDay(b) ? n : quiet >= GARRISON_QUIET ? Math.ceil(n * Math.min(1, (quiet - 1) * 0.5)) : 0;
  if (release) {
    let k = 0;
    for (const u of b.units) if (k < release && u.alive && u.side === side && u.post !== undefined) { if (load.has(u.post)) load.set(u.post, load.get(u.post) - 1); u.post = undefined; u.postOut = b.tick + 150; k++; }
    for (const u of free) u.postOut = b.tick + 150;
  }
  for (const u of free) {
    if (!own.length || u.postOut > b.tick) { u.post = undefined; continue; }
    const p = own.slice().sort((a, c) => load.get(a.id) / wt(a) + Math.hypot(a.x - u.x, a.y - u.y) / 200 - load.get(c.id) / wt(c) - Math.hypot(c.x - u.x, c.y - u.y) / 200)[0];
    u.post = p.id; load.set(p.id, load.get(p.id) + 1);
  }
  return n;
}

/** who holds and who goes: the garrisons hold, each other fighting squad gets an enemy point to take */
function assignTeams(b) {
  const F = b.fronts, pts = fixedPoints(b);
  F.teamsAt = b.tick;
  // a battle that has gone quiet is pressed harder: fewer hold back each time nothing has fallen
  const alive = b.units.reduce((n, u) => n + (u.alive ? 1 : 0), 0);
  F.stall = alive === F.aliveWas ? (F.stall || 0) + 1 : 0;
  F.aliveWas = alive;
  const hp = [0, 0];
  for (const u of b.units) if (u.alive && u.side < 2 && u.x >= 0) hp[u.side] += u.hp;
  for (const side of [0, 1]) {
    const own = pts.filter((p) => p.side === side), foe = pts.filter((p) => p.side !== side);
    const sqs = b.squads.filter((s) => s.side === side && s.alive > 0 && s.role !== 'air' && s.role !== 'siege');
    const fighting = sqs.filter((s) => s.role !== 'support');
    const quiet = Math.max(0, (F.stall || 0) - 2);
    const outmatched = hp[side] < hp[1 - side] * SALLY_AT, hold = b.sides[side].posture === 'defend' && outmatched;
    const posted = postGarrison(b, side, own, quiet, hold);
    // squads made up mostly of the garrison hold its post; the rest of the army goes out to assault, and only
    // a small reserve (a larger one for an army that came to defend) stands by its points as well
    const gfrac = posted / Math.max(1, fighting.reduce((n, s) => n + s.alive, 0));
    for (const s of fighting) {
      const us = s.members.map((id) => b.units[id]).filter((u) => u.alive);
      const ps = us.filter((u) => u.post !== undefined && own.some((p) => p.id === u.post));
      if (quiet >= 2 && !hold) { if (s.garrison) s.front = null; s.garrison = false; continue; }
      if (us.length && ps.length * 2 >= us.length) s.front = { kind: 'guard', point: ps[0].post };
      else if (s.front && s.front.kind === 'guard' && s.garrison) s.front = null;
      s.garrison = us.length > 0 && ps.length * 2 >= us.length;
    }
    const share = !foe.length ? 1 : !own.length ? 0 : b.sides[side].posture === 'defend'
      ? (outmatched ? Math.max(0.12, DEF_HOLD - quiet * DEF_QUIET) : Math.max(0.12, DEF_SHARE - gfrac - quiet * 0.04))
      : Math.max(0.04, 0.16 - gfrac - quiet * 0.05);
    // keep the guard up to strength first, on the headquarters before the outposts
    const total = fighting.reduce((n, s) => n + s.alive, 0);
    let held = fighting.filter((s) => s.front && s.front.kind === 'guard' && own.some((p) => p.id === s.front.point)).reduce((n, s) => n + s.alive, 0);
    const load = new Map();
    for (const s of fighting) if (s.front) load.set(s.front.point, (load.get(s.front.point) || 0) + s.alive);
    const order = own.slice().sort((a, c) => (c.id === F.hq[side]) - (a.id === F.hq[side]));
    // when the guard is over strength (the battle has gone quiet), its foot go out first and its shooters last
    if (held > total * share + 2) for (const s of fighting.filter((x) => x.front && x.front.kind === 'guard').sort((a, c) => (a.role === 'artillery') - (c.role === 'artillery') || c.id - a.id)) {
      if (held <= total * share + 2) break;
      held -= s.alive; load.set(s.front.point, (load.get(s.front.point) || 0) - s.alive); s.front = null;
    }
    // shooters are the first choice to hold a post
    for (const s of fighting.slice().sort((a, c) => (c.role === 'artillery') - (a.role === 'artillery') || a.id - c.id)) {
      const f = s.front;
      if (s.garrison && own.length) continue;                                               // the garrison keeps its post
      if (f && f.kind === 'guard' && own.some((p) => p.id === f.point)) continue;          // still holding its post
      if (f && f.kind === 'assault' && foe.some((p) => p.id === f.point)) continue;          // still going for its mark
      if (f && f.point >= 0) load.set(f.point, (load.get(f.point) || 0) - s.alive);
      // artillery and a share of the foot hold; the rest go out
      const wantGuard = own.length && (held < total * share || !foe.length);
      if (wantGuard) {
        const wt = (q) => (q.id === F.hq[side] ? 2 : q.hub ? 1.6 : q.main ? 1.3 : 1); // the headquarters and the landings are held hardest
        const p = order.slice().sort((a, c) => (load.get(a.id) || 0) / wt(a) - (load.get(c.id) || 0) / wt(c) || (c.id === F.hq[side]) - (a.id === F.hq[side]))[0];
        s.front = { kind: 'guard', point: p.id }; held += s.alive; load.set(p.id, (load.get(p.id) || 0) + s.alive);
      } else if (foe.length) {
        // the enemy's landings and depots come first: take them and his boats are yours
        // (the Carnival of Chaos weighs its own banners: minigames.js assaultScore, set as b.carnival.assault)
        const score = b.carnival && b.carnival.assault ? (q) => b.carnival.assault(b, s, q, load.get(q.id) || 0) : (q) => Math.hypot(q.x - s.cx, q.y - s.cy) + (load.get(q.id) || 0) * 0.6 - (q.hub ? 30 : 0);
        const p = foe.slice().sort((a, c) => score(a) - score(c))[0];
        s.front = { kind: 'assault', point: p.id }; load.set(p.id, (load.get(p.id) || 0) + s.alive);
      } else s.front = { kind: 'hunt', point: -1 }; // every point is ours: find their general
    }
  }
}

/** once a tick: points change hands, teams are re-told, the wounded bleed or mend */
export function frontsTick(b) {
  const F = b.fronts;
  if (!F) return;
  if (b.tick % 4 === 0) {
    let turned = false;
    // a landing force's beaches are nobody's to take until it has men ashore on that island
    let ashore = null;
    for (const p of fixedPoints(b)) {
      if (p.beach && !p.open) {
        if (!ashore) { ashore = new Set(); for (const u of b.units) if (u.alive && u.side === 0 && u.x >= 0 && u.aboard < 0 && !u.def.fly) ashore.add(b.isle ? b.isle[u.y * b.W + u.x] : 0); }
        if (!ashore.has(b.isle ? b.isle[p.y * b.W + p.x] : 0)) continue;
        p.open = true;
      }
      let mine = 0, theirs = 0;
      const by = [0, 0]; // (only the two armies take points; side 2, the neutrals and the carnival, never does)
      for (const u of b.units) {
        if (!u.alive || u.x < 0 || u.aboard >= 0 || u.def.fly || distTo(u, p) > HOLD_R) continue;
        if (u.manor && !u.manor.demon) continue; // the manor's residents and its animals hold nothing
        if (u.side === p.side) mine++; else if (u.side < 2) { theirs++; by[u.side]++; }
      }
      if (!mine && theirs >= 2 && !p.lock && !(p.side > 1 && by[0] && by[1])) { // p.lock: a carnival banner whose boss stands (carnival.js); a neutral banner both armies stand on is contested
        p.cap += 4;
        if (p.cap >= (b.tick > lateDay(b) ? TAKE : TAKE * (infraAt(b, p, 'campCommand') ? CMD_TAKE : 1) + (p.tier || 0) * TIER_TAKE)) {
          const from = p.side;
          p.side = from > 1 ? (by[0] >= by[1] ? 0 : 1) : 1 - from; p.cap = 0; p.stock = Math.floor(p.stock / 2); p.since = b.tick;
          turned = true; F.turnAt = b.tick;
          b.events.push({ type: 'pointTaken', point: p.id, side: p.side, from, x: p.x, y: p.y, hq: p.id === F.hq[from] });
        }
      } else if (p.cap > 0) p.cap = Math.max(0, p.cap - 4);
    }
    if (turned || b.tick - F.teamsAt >= 24) assignTeams(b);
  }
  // the wounded
  for (let i = F.down.length - 1; i >= 0; i--) {
    const c = F.down[i], u = b.units[c.id];
    if (c.mendAt) {
      if (b.tick < c.mendAt) continue;
      const spot = freeTileNear(b, c.x, c.y, u.def.size || 1, u.side);
      if (!spot) { c.mendAt = b.tick + 5; continue; }
      reviveUnit(b, u, spot[0], spot[1], 0.5);
      u.down = null;
      const home = fixedPoints(b).filter((p) => p.side === u.side).sort((a, q) => distTo(u, a) - distTo(u, q))[0];
      const sq = addSquad(b, [u]);
      if (sq && home) sq.front = { kind: 'guard', point: home.id };
      F.down.splice(i, 1);
      b.events.push({ type: 'reinforce', side: u.side, ids: [u.id], recovered: true });
      continue;
    }
    if (c.bearer >= 0) {
      const m = b.units[c.bearer];
      if (m && m.alive && m.bearing === c.id) { c.x = m.x; c.y = m.y; continue; }
      // the bearer fell: the stretcher is set down where he stood
      c.bearer = -1; c.since = b.tick; u.x = c.x; u.y = c.y;
      b.events.push({ type: 'stretcherDown', id: c.id, dropped: true, x: c.x, y: c.y });
    }
    if (b.tick - c.since > BLEED) { F.down.splice(i, 1); u.down = null; b.events.push({ type: 'bledOut', id: c.id }); }
  }
}

const CARRIED = new Set(['humanoid', 'rider', 'skeleton', undefined]);
/** called when a soldier is struck down: true if he lies wounded rather than dead */
// Medics no longer carry the fallen: a soldier struck down is dead. Set to true to bring the stretchers back.
const STRETCHERS = false;
export function maybeDown(b, t, style) {
  if (!STRETCHERS) return false;
  const F = b.fronts;
  if (!F || t.def.fly || (t.def.size || 1) > 1 || t.def.leader || style === 'fall' || t.flag || !CARRIED.has(t.def.model?.body)) return false;
  if (F.down.length >= 40 || !b.units.some((m) => m.alive && m.side === t.side && m.spec === 'medic')) return false;
  if (!b.rng.chance(0.45)) return false;
  t.down = b.tick;
  F.down.push({ id: t.id, side: t.side, x: t.x, y: t.y, since: b.tick, bearer: -1, claim: -1, mendAt: 0 });
  return true;
}

const tentsOf = (b, side) => b.structures.map((s, i) => ({ s, i })).filter(({ s }) => !s.destroyed && s.side === side && (s.type === 'tent' || STRUCTURES[s.type].heals));
function around(b, s) {
  const out = [];
  for (let y = s.y - 1; y <= s.y + s.h; y++) for (let x = s.x - 1; x <= s.x + s.w; x++) if (x >= 0 && y >= 0 && x < b.W && y < b.H && walkable(b, x, y)) out.push(y * b.W + x);
  return out;
}
const gapTo = (u, s) => Math.max(s.x - u.x, u.x - (s.x + s.w - 1), s.y - u.y, u.y - (s.y + s.h - 1), 0);

/** a medic's work with the stretcher; true when it has used his turn */
export function stretcherDuty(b, u) {
  const F = b.fronts;
  if (!F || u.spec !== 'medic' || u.def.fly) return false;
  if (u.bearing !== undefined && u.bearing !== null) {
    const c = F.down.find((x) => x.id === u.bearing);
    if (!c || c.bearer !== u.id) { u.bearing = null; return false; }
    // to the nearest aid tent of our own
    const tents = tentsOf(b, u.side);
    if (tents.length) {
      const { s, i } = tents.sort((a, q) => gapTo(u, a.s) - gapTo(u, q.s))[0];
      if (gapTo(u, s) <= 1) {
        c.bearer = -1; c.mendAt = b.tick + Math.round(MEND * (s.type === 'campMedical' ? 0.6 : 1) * (s.point !== undefined && infraAt(b, b.cmd.points[s.point], 'campMess') ? 0.8 : 1)); c.x = u.x; c.y = u.y; u.bearing = null;
        b.events.push({ type: 'stretcherDown', id: c.id, medic: u.id, tent: i });
        return true;
      }
      const f = field(b, `tent${i}`, 200, () => around(b, s));
      if (f) walk(b, u, f, 1, 0);
      return true;
    }
    // none standing: carry him to the nearest rally point and raise one there
    const p = fixedPoints(b).filter((q) => q.side === u.side).sort((a, q) => distTo(u, a) - distTo(u, q))[0];
    if (!p) return false;
    if (distTo(u, p) > 3) { const f = field(b, `fp${p.id}`, 400, () => [p.y * b.W + p.x]); if (f) walk(b, u, f, 1, 2); return true; }
    let site = b.cmd.builds.find((x) => !x.done && x.type === 'tent' && x.side === u.side && x.point === p.id);
    if (!site) site = startBuild(b, u.side, p, 'tent', true);
    if (site) { site.progress++; if (site.progress >= site.work) finishBuild(b, site, u); }
    return true;
  }
  // find a wounded man nobody has gone for
  let best = null, bd = 34;
  for (const c of F.down) {
    if (c.side !== u.side || c.bearer >= 0 || c.mendAt) continue;
    if (c.claim >= 0 && c.claim !== u.id && b.units[c.claim] && b.units[c.claim].alive && b.tick - c.claimAt < 80) continue;
    const d = Math.max(Math.abs(c.x - u.x), Math.abs(c.y - u.y));
    if (d < bd) { bd = d; best = c; }
  }
  if (!best) return false;
  best.claim = u.id; best.claimAt = best.claimAt && best.claim === u.id ? best.claimAt : b.tick;
  if (bd <= 1) {
    best.bearer = u.id; u.bearing = best.id;
    b.events.push({ type: 'stretcherUp', id: best.id, medic: u.id });
    return true;
  }
  const f = field(b, `cas${best.id}:${best.x},${best.y}`, 60, () => [best.y * b.W + best.x], 90);
  if (!f || f[u.y * b.W + u.x] >= 32767) return false;
  walk(b, u, f, 1, 1);
  return true;
}

const toward = (b, p) => field(b, `fp${p.id}`, 400, () => [p.y * b.W + p.x]);

/** what his team's task asks of this soldier this tick; true when it has used his turn */
export function frontDuty(b, u) {
  const F = b.fronts;
  if (!F || u.x < 0 || u.aboard >= 0 || u.def.fly) return false;
  if (STRETCHERS && u.spec === 'medic' && stretcherDuty(b, u)) return true;
  if (u.spec === 'medic' && (b.tick + u.id) % 4 === 0 && rebuildDuty(b, u)) return true; // a burnt medical tent is put back
  const sq = b.squads[u.squad];
  // the garrison: posted to a point of ours, he keeps to it whatever his squad is doing
  const post = u.post !== undefined ? pt(b, u.post) : null;
  if (post && post.side === u.side && !u.def.leader) {
    const threat = nearestEnemyDist(b, u, 9).d, reach = u.def.style === 'melee' ? 5 : Math.max(3, (u.def.range || 2) + (u.rangeBonus || 0));
    if (threat <= reach) return false;            // something to fight
    const s = postSpot(b, u);
    if (!s) return false;
    if (s.tower >= 0 && u.x >= b.structures[s.tower].x && u.y >= b.structures[s.tower].y && u.x < b.structures[s.tower].x + 2 && u.y < b.structures[s.tower].y + 2) return true;
    // one walk per point and line (shared by the whole garrison), or per tower
    const c = s.tower >= 0 ? s : s.line;
    if (Math.max(Math.abs(u.x - c.x), Math.abs(u.y - c.y)) <= (s.tower >= 0 ? 0 : 3)) return true; // on post
    const f = field(b, s.tower >= 0 ? `ptw${s.tower}` : `post${post.id}:${c.x},${c.y}`, 60, () => (walkable(b, c.x, c.y) ? [c.y * b.W + c.x] : [post.y * b.W + post.x]));
    if (f && f[u.y * b.W + u.x] < 32767) { walk(b, u, f, 1, s.tower >= 0 ? 0 : 3); return true; }
    return false;
  }
  if (sq && (sq.state === 'fallback' || sq.state === 'regroup')) return false;
  // the general keeps his headquarters, and moves to another point of his own if it falls
  if (u.def.leader) {
    let home = pt(b, F.hq[u.side]);
    if (!home || home.side !== u.side) home = fixedPoints(b).filter((p) => p.side === u.side).sort((a, q) => distTo(u, a) - distTo(u, q))[0];
    if (!home) return false;
    if (nearestEnemyDist(b, u, 6).d <= 6) return false;
    if (distTo(u, home) > 2) { const f = toward(b, home); if (f) walk(b, u, f, 1, 1); }
    return true;
  }
  const fr = sq && sq.front;
  if (!fr || fr.kind === 'hunt') return false;
  const p = pt(b, fr.point);
  if (!p) return false;
  const threat = nearestEnemyDist(b, u, 9).d, d = distTo(u, p);
  if (fr.kind === 'guard') {
    // shooters man the walls near their post, if it has any
    if (u.def.style !== 'melee' && !u.def.fly && (u.def.size || 1) === 1) {
      const wf = wallField(b, p);
      if (wf) {
        const here = u.y * b.W + u.x;
        if (b.level[here] >= 2 && distTo(u, p) <= WALL_R + 2) return threat > (u.def.range || 6) ? true : false; // on the wall: shoot from there
        if (threat > 4 && wf[here] < 32767) { walk(b, u, wf, 1, 1); return true; }
      }
    }
    if (threat <= 9) return false;             // something to fight
    if (d > 5) { const f = toward(b, p); if (f) walk(b, u, f, 1, 3); }
    return true;                                // hold the post
  }
  // assault: fight what bars the way, otherwise make for the point and stand on it
  if (threat <= (u.def.style === 'melee' ? 2 : Math.max(2, (u.def.range || 2) - 1))) return false;
  if (d <= HOLD_R - 1) return threat > 9;       // on it: stay until it turns, unless there is someone to fight
  const f = toward(b, p);
  if (!f) return false;
  walk(b, u, f, 1, 2);
  return true;
}

/** a walk to the wall-walks round a point, or null when it has none near */
const WALL_R = 14;
function wallField(b, p) {
  b.wallTiles ||= new Map();
  if (!b.wallTiles.has(p.id)) {
    const list = [];
    for (let y = Math.max(0, p.y - WALL_R); y < Math.min(b.H, p.y + WALL_R + 1); y++) for (let x = Math.max(0, p.x - WALL_R); x < Math.min(b.W, p.x + WALL_R + 1); x++) {
      const i = y * b.W + x;
      if (b.level[i] >= 2 && !b.blockMove[i] && !b.span[i]) list.push(i);
    }
    b.wallTiles.set(p.id, list.length >= 4 ? list : null);
  }
  const list = b.wallTiles.get(p.id);
  return list ? field(b, `wall${p.id}`, 300, () => list) : null;
}

/** the winner under these rules, or null while the battle goes on */
export function frontsWinner(b, alive0, alive1) {
  const F = b.fronts;
  if (alive0 === 0 && alive1 === 0) return -1;
  if (alive0 === 0) return 1;
  if (alive1 === 0) return 0;
  const pts = fixedPoints(b), held = [pts.filter((p) => p.side === 0).length, pts.filter((p) => p.side === 1).length];
  // every point held, and held for a while, with the enemy general dead
  F.sole ||= [0, 0];
  for (const side of [0, 1]) {
    const lead = b.units[F.leader[1 - side]];
    if (held[side] === pts.length && !(lead && lead.alive)) { if (!F.sole[side]) F.sole[side] = b.tick; if (b.tick - F.sole[side] >= 60) return side; } else F.sole[side] = 0;
  }
  // BALANCE: the rout. A side worn down to under ROUT_RATIO of the other's strength (soldiers in the field
  // and waves still to come, by hit points; hired swords and airships not counted) for ROUT_TICKS has lost:
  // the last few no longer hold out at their headquarters until the time runs out.
  // And the lull: once STALL_MIN ticks are past, a field where no point has turned and the two armies
  // together have lost less than STALL_LOSS of their strength in STALL_TICKS is decided on the score, as
  // it would be at the time limit.
  if (b.tick % 10 === 0 || b.tick >= b.maxTicks) {
    const str = [0, 1].map((s) => { let n = 0; for (const w of b.reserve?.[s] || []) for (const d of w.defs) n += d.hp || 0; return n; });
    for (const u of b.units) if (u.alive && u.side < 2 && !u.hired) str[u.side] += u.hp;
    F.rout ||= [0, 0];
    for (const side of [0, 1]) {
      if (str[side] < str[1 - side] * ROUT_RATIO) { if (!F.rout[side]) F.rout[side] = b.tick; } else F.rout[side] = 0;
      if (F.rout[side] && b.tick - F.rout[side] >= ROUT_TICKS && !F.rout[1 - side]) { b.events.push({ type: 'rout', side }); return 1 - side; }
    }
    const total = str[0] + str[1];
    F.strLog ||= [];
    if (b.tick % 100 === 0) { F.strLog.push([b.tick, total]); if (F.strLog.length > 40) F.strLog.shift(); }
    const win = STALL_TICKS * Math.max(1, b.W / 128); // longer on the big maps, where the marches are long
    const then = F.strLog.find(([t]) => t >= b.tick - win);
    const lull = b.tick >= Math.max(STALL_MIN, b.maxTicks * 0.25) && then && b.tick - then[0] >= win - 100 && total >= then[1] * (1 - STALL_LOSS) && b.tick - (F.turnAt || 0) >= win;
    if (b.tick >= b.maxTicks || lull) {
      // time (or a lull): the score is half the ground held and half the strength left, with a little for a
      // general still standing; a dead heat is a draw
      const lead = [0, 1].map((s) => { const l = b.units[F.leader[s]]; return l && l.alive ? 1 : 0; });
      const score = [0, 1].map((s) => SCORE_POINTS * (held[s] / Math.max(1, pts.length)) + (1 - SCORE_POINTS) * (str[s] / Math.max(1, total)) + SCORE_GENERAL * lead[s]);
      const w = Math.abs(score[0] - score[1]) < 0.02 ? -1 : score[0] > score[1] ? 0 : 1;
      b.events.push({ type: lull ? 'lull' : 'timeUp', score: score.map((x) => +x.toFixed(3)), winner: w });
      return w;
    }
  }
  return null;
}
void squadUnits;
