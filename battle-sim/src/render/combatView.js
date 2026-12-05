// What the land view tells the animators about each unit's fight (see combat.js for the motion itself):
// which blow it is on, when it flinches or turns a blow, when it cheers, taunts, cowers or works.
// Everything here is for show: nothing reads back into the engine.
import { combatProfile, specialFor, specialAtk, swingTiming } from './combat.js';
import { P } from './fleetFx.js';

const HAUL = { name: 'haul', k: 0.5 };
const WORK = [{ name: 'hammer', k: 0.5 }, { name: 'saw', k: 0.5 }];
const CAST_GLOW = { holy: [0xfff2b0, 0xffd060], fire: [0xffc060, 0xff5020], frost: [0xd8f4ff, 0x80c8ff], poison: [0xc8ff90, 0x60c040], shadow: [0xd0a0ff, 0x7040c0], lightning: [0xf0f8ff, 0x90b0ff] };

function slot(m) {
  const ud = m.userData;
  return ud.cv || (ud.cv = { react: { kind: '', k: 0, s: 1, t0: 0, dur: 1, on: false }, emote: { name: '', k: 0, t0: 0, dur: 1, on: false }, atkAt: -99, la: -99, n: 0, special: null, tv: null, cp: null, fx: null });
}
function setEmote(view, m, name, dur, delay = 0) {
  if (!m) return;
  const e = slot(m).emote;
  if (e.on && e.name === 'fear' && name !== 'fear') return;
  e.name = name; e.t0 = view.time + delay / view.speed; e.dur = dur; e.on = true; e.k = 0;
}
function nearSide(view, side, x, y, r, fn) {
  const us = view.b.units, r2 = r * r;
  for (let i = 0; i < us.length; i++) { const u = us[i]; if (u.alive && u.side === side && u.aboard < 0 && (u.x - x) * (u.x - x) + (u.y - y) * (u.y - y) <= r2) fn(u, view.models[i]); }
}

/** one engine event, heard before the view's own handling of it */
export function combatCue(view, e) {
  const b = view.b, M = view.models;
  switch (e.type) {
    case 'attack': {
      const u = b.units[e.from], m = M[e.from];
      if (!u || !m) return;
      const cv = slot(m);
      cv.atkAt = u.lastAttack;
      if (e.style === 'magic' && view.fx) {
        // the spell gathers in the caster's hands as the cast peaks
        const top = m.userData.top || 1, col = CAST_GLOW[u.def.projectile] || [0xe8e0ff, 0xa890ff];
        const p = m.position, n = Math.round(5 * view.fx.near(p));
        if (n > 0) view.later(0.45, () => { if (u.alive) view.fx.emit(P.MOTE, p.x, p.y + top * 0.78, p.z, n, 0, 1, 0, 0.5, 0.7, col[0], col[1]); });
      }
      return;
    }
    case 'hit': {
      const u = b.units[e.id], m = M[e.id];
      if (!u || !m || !u.alive || m.userData.duel || e.style === 'poison' || e.style === 'fall') return;
      const cv = slot(m), r = cv.react, rig = m.userData.rig, h = (u.id * 7 + b.tick * 13) >>> 0;
      if (r.on && r.kind === 'stagger' && e.dmg <= 0) return;
      if (e.dmg > 0) { r.kind = e.dmg >= u.def.hp * 0.3 ? 'stagger' : 'flinch'; r.dur = r.kind === 'stagger' ? 0.6 : 0.36; }
      else {
        const shield = !!(rig && rig.shield && rig.shield[0]), armed = !!(rig && rig.weapon && rig.weapon[0]);
        r.kind = shield && h % 4 ? 'block' : armed && e.style === 'melee' && h % 3 ? 'parry' : 'dodge';
        r.dur = 0.5;
      }
      // a melee blow is dealt as the swing begins and lands a third of a second into it
      r.t0 = view.time + (e.style === 'melee' ? 0.3 / view.speed : 0); r.s = h & 1 ? 1 : -1; r.k = 0; r.on = true;
      return;
    }
    case 'heal': {
      const u = b.units[e.from], t = b.units[e.to], m = M[e.from];
      if (!u || !m || !t) return;
      const close = Math.abs(u.x - t.x) <= 1 && Math.abs(u.y - t.y) <= 1 && u !== t;
      setEmote(view, m, close && u.def.style !== 'magic' ? 'bandage' : 'heal', 1.3);
      if (view.fx) { const p = M[e.to] && M[e.to].position, n = p ? Math.round(4 * view.fx.near(p)) : 0; if (n > 0) view.fx.emit(P.MOTE, p.x, p.y + 0.3, p.z, n, 0, 1, 0, 0.6, 0.6, 0xc8ffd0, 0x70e090); }
      return;
    }
    case 'repair': setEmote(view, M[e.from], ((e.from + (b.tick >> 3)) & 1) ? 'saw' : 'hammer', 1.4); return;
    case 'fallback': {
      const sq = b.squads[e.squad];
      if (sq) for (const id of sq.members) if (b.units[id] && b.units[id].alive) setEmote(view, M[id], 'fear', e.panic ? 2.4 : 1.5, (id % 5) * 0.06);
      return;
    }
    case 'commanderDown': { const u = b.units[e.id]; if (u) nearSide(view, e.side, u.x, u.y, 6, (v, m) => setEmote(view, m, 'fear', 1.2, (v.id % 7) * 0.05)); return; }
    case 'rallied': {
      const sq = b.squads[e.squad];
      if (sq) for (const id of sq.members) if (b.units[id] && b.units[id].alive) setEmote(view, M[id], 'cheer', 1.2, (id % 5) * 0.08);
      return;
    }
    case 'promoted': setEmote(view, M[e.id], 'cheer', 1.4); return;
    case 'pointTaken': nearSide(view, e.side, e.x, e.y, 9, (v, m) => setEmote(view, m, 'cheer', 2.2, (v.id % 9) * 0.07)); return;
    case 'flagCaptured': { const u = b.units[e.by]; if (u) nearSide(view, e.side, u.x, u.y, 12, (v, m) => setEmote(view, m, 'cheer', 2.6, (v.id % 9) * 0.07)); return; }
    case 'end': {
      if (e.winner !== 0 && e.winner !== 1) return;
      const us = b.units;
      for (let i = 0; i < us.length; i++) if (us[i].alive && us[i].side === e.winner && us[i].aboard < 0) setEmote(view, M[i], 'cheer', 7, (i % 13) * 0.09);
      return;
    }
    default:
  }
}

/** how many ticks after its attack event a shooter's missile actually leaves the hand or the string */
export function releaseDelay(view, u, delay) {
  const m = view.models[u.id], rig = m && m.userData.rig;
  if (!rig || rig.hold === undefined || rig.hold === 'none') return 0;
  const tv = slot(m).tv || (slot(m).tv = swingTiming(u.id));
  return Math.max(0, Math.min((0.5 / tv.rate + tv.off) / 0.96, delay - 0.3));
}

/**
 * Once a frame per unit, before it is animated: fills the unit's fx record (returned) and sets fx.atk, the progress
 * of its swing (-1 when it is not swinging). lv is the detail level the model is drawn at.
 */
export function unitMotion(view, u, m, tickNow, t, speed, moving, lv) {
  const cv = slot(m), b = view.b;
  let fx = cv.fx;
  if (!fx) {
    fx = cv.fx = { id: u.id, n: 0, atk: -1, re: -1, death: null, duel: null, react: null, emote: null, special: null, far: false };
    cv.tv = cv.tv || swingTiming(u.id);
    cv.cp = (m.userData.rig && m.userData.rig.cp) || combatProfile(u.def);
    cv.la = u.lastAttack;
  }
  const cp = cv.cp, tv = cv.tv;
  if (u.lastAttack !== cv.la) {
    // a new blow: count it, and see whether this one earns a leader's flourish
    cv.la = u.lastAttack; fx.n++;
    fx.special = u.def.style === 'melee' && cp && cp.cls && (cp.elite || u.hero || u.rank >= 3) ? specialFor(cp, u.id, fx.n) : null;
    // a caster's spell names its own pose (spellFx.js)
    const ca = m.userData.castAs;
    fx.force = ca && ca.la === u.lastAttack ? ca.v : null;
    if (fx.force && ca.leap) fx.special = 'leap';
    if (fx.special && lv < 3 && view.stage.ring) view.stage.ring(m.position, 0.8 * u.def.size, 0xffd24a, 0.5);
  }
  let since = ((tickNow - u.lastAttack) * 0.96 - tv.off) * tv.rate;
  if (fx.special) since *= 0.74;
  let atk = since >= 0 && since < 1 ? since : -1;
  fx.re = -1;
  if (atk < 0 && cp && (cp.gun || cp.xbow) && since >= 1 && !moving) {
    const len = Math.min(2.2, (u.def.speed - 1.3) * 0.96 * tv.rate - 0.15);
    if (len > 0.5 && since < 1 + len) fx.re = (since - 1) / len;
  }
  if (fx.special === 'flurry') atk = specialAtk('flurry', atk);
  // a spell cast outside the ordinary attack (the manor's wizards, a healing prayer) is posed the same way
  const sc = m.userData.spellCast;
  if (sc) { const k = ((t - sc.t0) * speed) / sc.dur; if (k >= 1 || !u.alive) m.userData.spellCast = null; else if (k >= 0 && atk < 0) { atk = k; fx.force = sc.v; fx.special = sc.leap ? 'leap' : null; fx.re = -1; } }
  fx.far = lv >= 3;
  // work and loads come before fighting poses
  let em = null;
  if (since >= 0 && since < 1.25 && cv.atkAt !== u.lastAttack && u.alive && (u.site >= 0 || u.spec === 'engineer' || (cp && cp.engineer))) {
    em = WORK[(u.id + (b.tick >> 4)) & 1]; atk = -1; fx.re = -1;
  } else if (u.carry && u.alive) em = HAUL;
  else {
    const e = cv.emote;
    if (e.on) { const k = ((t - e.t0) * speed) / e.dur; if (k >= 1) e.on = false; else if (k >= 0) { e.k = k; em = e; } }
    else if (!moving && atk < 0 && u.alive && u.def.style === 'melee' && ((view.frameNo + u.id * 7) & 127) === 0) taunt(view, u, m, cv);
  }
  fx.emote = em;
  const r = cv.react;
  fx.react = null;
  if (r.on) { const k = ((t - r.t0) * speed) / r.dur; if (k >= 1) r.on = false; else if (k >= 0) { r.k = k; fx.react = r; } }
  fx.atk = atk;
  return fx;
}

/** a fighter who has not struck yet, with the enemy squad drawing near, shouts his defiance now and then */
function taunt(view, u, m, cv) {
  const b = view.b, sq = b.squads && b.squads[u.squad];
  if (!sq || sq.target < 0 || b.tick - u.lastAttack < 25) return;
  const ts = b.squads[sq.target];
  if (!ts || !(ts.alive > 0)) return;
  const d = Math.hypot(ts.cx - u.x, ts.cy - u.y);
  if (d < 4 || d > 15 || ((u.id * 31 + (b.tick >> 5)) % 3) !== 0) return;
  setEmote(view, m, 'taunt', 1.8);
}
