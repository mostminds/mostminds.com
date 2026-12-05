// Spell and prayer effects: what a caster's magic looks like. Everything here is for show; nothing reads back
// into the engine. A caster does not throw the same spell every time: each cast draws one from the school its
// missile belongs to (fire, water and ice, wind and storm, holy, shadow, nature), by how strong the caster is.
//
//   elemental   strike, bolt, blast, wave, surge of wind, water, earth and fire
//   binding     bind, snare, entangle: vines out of the ground
//   curses      confuse, weaken, curse, vulnerability, enfeeble, stun: a dark bolt, a cloud round the head
//   divine      sky strike (lightning), spectral claws, hell pillar: no missile, they fall on the target
//   special     crumble undead, skull blast, magic dart, the lock
//   ancient     smoke, shadow, blood and ice, each as rush, burst, blitz and barrage
//   necromantic grasps, demonbane, corruption, the mark of darkness, the dark lure
//   staves      solar orb, revenant bolt, warped bolt, purging surge, blood bat, siphon dart
//   healing     cure, heal other, heal group, dream; summoning and reanimation circles
//
// Far from the camera a spell falls back to the plain missile (attack() returns false).
// Built on the particle systems of fleetFx.js (view.fx) with a few meshes of its own for the shapes particles
// cannot make: vines, claws, hands, ice, cages, sigils, skulls.
import * as THREE from 'three';
import { P, G } from './fleetFx.js';
import { TICK_MS } from '../engine/combat.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const hash = (a, b) => (Math.imul((a | 0) + 1, 73856093) ^ Math.imul((b | 0) + 7, 19349663)) >>> 0;
const R = Math.random, rnd = (s) => (R() - 0.5) * 2 * s;
const clamp = (k) => Math.min(1, Math.max(0, k));
const bell = (k) => Math.sin(clamp(k) * Math.PI);
const ease = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
const MAX_ITEMS = 260;

let GEO = null;
function geos() {
  if (GEO) return GEO;
  const helix = new THREE.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI * 3, r = 0.34 * (1 - i / 30); return V(Math.cos(a) * r, i / 12, Math.sin(a) * r); }));
  const wing = new THREE.BufferGeometry();
  wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.3, 1, 0.1, 0.1, 0.9, 0, -0.5, 0, 0, 0.3, 0.9, 0, -0.5, 0, 0, -0.3], 3));
  const star = [];
  for (let k = 0; k < 5; k++) { const a = (k * 4 * Math.PI) / 5, c = ((k + 1) * 4 * Math.PI) / 5; star.push(Math.cos(a), 0, Math.sin(a), Math.cos(c), 0, Math.sin(c)); }
  const starG = new THREE.BufferGeometry(); starG.setAttribute('position', new THREE.Float32BufferAttribute(star, 3));
  GEO = {
    orb: new THREE.IcosahedronGeometry(1, 1),
    rock: new THREE.DodecahedronGeometry(1, 0),
    shard: new THREE.ConeGeometry(0.35, 1, 4).translate(0, 0.5, 0),
    dart: new THREE.ConeGeometry(0.3, 1, 5).rotateX(Math.PI / 2),
    ring: new THREE.TorusGeometry(1, 0.06, 5, 28).rotateX(Math.PI / 2),
    disc: new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2),
    band: new THREE.RingGeometry(0.78, 1, 32).rotateX(-Math.PI / 2),
    pillar: new THREE.CylinderGeometry(1, 1, 1, 12, 1, true).translate(0, 0.5, 0),
    funnel: new THREE.CylinderGeometry(1, 0.2, 1, 12, 1, true).translate(0, 0.5, 0),
    block: new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
    box: new THREE.BoxGeometry(1, 1, 1),
    vine: new THREE.TubeGeometry(helix, 24, 0.045, 5),
    claw: new THREE.TorusGeometry(1, 0.07, 5, 12, Math.PI * 0.55),
    cage: new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)),
    dome: new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    wing, star: starG,
  };
  return GEO;
}
let zTex = null;
function zzzTex() {
  if (zTex) return zTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.font = 'bold 54px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('Z', 32, 34);
  return (zTex = new THREE.CanvasTexture(c));
}

// ------------------------------------------------------------------------------------------------ colours
const EL = {
  wind: { c: 0xe8f0f4, d: 0xb8c4cc, glyph: G.gust },
  water: { c: 0x3a9aff, d: 0x9ad0ff, glyph: G.drop },
  earth: { c: 0x8a6238, d: 0x5a4028, glyph: -1 },
  fire: { c: 0xff8a1a, d: 0xffd860, glyph: -1 },
};
const TIER = ['strike', 'bolt', 'blast', 'wave', 'surge'];

export class SpellFx {
  constructor(view) {
    this.v = view; this.items = []; this.count = new Map(); this.q = 1;
    this.root = new THREE.Group(); this.root.name = 'spellFx';
    view.stage.scene.add(this.root);
    geos();
  }
  get fx() { return this.v.fx; }
  clear() { for (const it of this.items) this.free(it.obj); this.items = []; this.count.clear(); }
  dispose() { this.clear(); this.root.removeFromParent(); }
  free(obj) { obj.removeFromParent(); obj.traverse((o) => { if (o.material) o.material.dispose(); }); }

  // ---------------------------------------------------------------- building blocks
  /** a mesh of a shared shape; add: it glows (additive), else it is solid colour that can fade */
  m(geo, color, { add = true, op = 1, s = 1, line = false } = {}) {
    const mat = line ? new THREE.LineBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: false })
      : new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: false });
    const o = line ? new THREE.LineSegments(GEO[geo], mat) : new THREE.Mesh(GEO[geo], mat);
    o.userData.op = op; o.renderOrder = 6;
    if (typeof s === 'number') o.scale.setScalar(s); else o.scale.set(s[0], s[1], s[2]);
    return o;
  }
  g(...kids) { const o = new THREE.Group(); for (const k of kids) o.add(k); return o; }
  fade(obj, a) { obj.traverse((o) => { if (o.material) o.material.opacity = (o.userData.op ?? 1) * a; }); }
  /** keep obj for life seconds; fn(k 0..1, obj, dt) every frame, the last call with k = 1 */
  put(obj, life, fn, at) {
    if (this.items.length >= MAX_ITEMS) { const old = this.items.shift(); this.free(old.obj); }
    if (at) obj.position.copy(at);
    this.root.add(obj);
    const it = { obj, t: 0, life: Math.max(0.05, life), fn };
    this.items.push(it);
    return it;
  }
  update(dt) {
    if (!this.items.length) return;
    let done = 0;
    for (const it of this.items) { it.t += dt; const k = Math.min(1, it.t / it.life); if (it.fn) it.fn(k, it.obj, dt); if (k >= 1) { it.dead = true; done++; } }
    if (done) { for (const it of this.items) if (it.dead) this.free(it.obj); this.items = this.items.filter((it) => !it.dead); }
  }
  n(x) { return Math.max(1, Math.round(x * this.q)); }
  e(Pk, p, n, sp = 0, sz = 1, c0, c1, dy = 1) { this.fx.emit(Pk, p.x, p.y, p.z, this.n(n), 0, dy, 0, sp, sz, c0 ?? Pk.c0, c1 ?? Pk.c1); }
  glyph(cell, p, n, color, sz = 1, add = false) { if (cell >= 0) this.fx.glyph(cell, p, this.n(n), color, sz, 0.7, add); }
  ringOut(p, r, color, life = 0.6) { this.fx.ring(V(p.x, p.y + 0.05, p.z), null, r * 0.15, r, color, life); }
  later(sec, fn) { this.fx.after(Math.max(0, sec), fn); }

  // ---------------------------------------------------------------- missiles
  orb(c, core, s) { return this.g(this.m('orb', core, { s: s * 0.55 }), this.m('orb', c, { op: 0.5, s })); }
  ringed(c, ringC, s) { const o = this.orb(c, 0xffffff, s); for (let k = 0; k < 2; k++) { const r = this.m('ring', ringC, { s: s * (1.5 + k * 0.4), add: false, op: 0.9 }); r.rotation.set(k ? 0.9 : -0.6, 0, k ? 0.4 : 1.2); r.userData.spin = k ? 9 : -7; o.add(r); } return o; }
  rocks(s, n, c = 0x8a6238, c2 = 0x5a4028) { const o = new THREE.Group(); for (let k = 0; k < n; k++) { const r = this.m('rock', k % 2 ? c : c2, { add: false, s: s * (n > 1 ? 0.45 + R() * 0.35 : 1) }); if (n > 1) r.position.set(rnd(s * 0.6), rnd(s * 0.6), rnd(s * 0.6)); r.rotation.set(R() * 3, R() * 3, 0); o.add(r); } o.userData.tumble = 7; return o; }
  shardP(c, s, len = 3) { const o = this.m('shard', c, { op: 0.9, s: [s, s * len, s] }); o.rotation.x = Math.PI / 2; o.position.z = -s * len * 0.5; return this.g(o, this.m('orb', 0xffffff, { op: 0.6, s: s * 0.5 })); }
  dartP(c, s) { return this.g(this.m('dart', c, { s: [s, s, s * 4] }), this.m('dart', 0xffffff, { s: [s * 0.5, s * 0.5, s * 4.4] })); }
  skullP(c, eye, s) {
    const o = this.g(this.m('orb', c, { add: false, s: [s, s * 1.1, s] }));
    const jaw = this.m('box', c, { add: false, s: [s * 1.1, s * 0.5, s * 0.9] }); jaw.position.set(0, -s * 0.85, s * 0.25); o.add(jaw);
    for (const sx of [-1, 1]) { const e = this.m('orb', eye, { s: s * 0.28 }); e.position.set(sx * s * 0.4, s * 0.1, s * 0.85); o.add(e); }
    return o;
  }
  tornado(c, s) { const o = this.g(this.m('funnel', c, { op: 0.35, s: [s, s * 2.2, s] })); for (let k = 0; k < 3; k++) { const r = this.m('ring', c, { op: 0.8, s: s * (0.4 + k * 0.32) }); r.position.y = s * (0.4 + k * 0.7); o.add(r); } o.userData.whirl = 14; o.userData.upright = true; return o; }
  bat(c, s) { const o = this.g(this.m('orb', c, { add: false, s: [s * 0.4, s * 0.4, s * 0.7] })); for (const sx of [-1, 1]) { const w = this.m('wing', 0x2a0a10, { add: false, s }); w.scale.x = sx * s; w.userData.flap = sx; o.add(w); } o.add(this.m('orb', 0xff2030, { op: 0.5, s: s * 0.6 })); return o; }

  /** send obj from a to b in dur seconds; trail(p, dt) every frame; land(p) once */
  fly(obj, a, b, dur, { arc = 0.15, trail = null, wobble = 0 } = {}, land = null) {
    const from = a.clone(), to = b.clone(), prev = V(), dist = from.distanceTo(to);
    this.put(obj, dur, (k, o, dt) => {
      prev.copy(o.position);
      o.position.lerpVectors(from, to, k); o.position.y += Math.sin(k * Math.PI) * arc * dist * 0.15;
      if (wobble) { o.position.x += Math.sin(k * 31) * wobble * bell(k); o.position.y += Math.cos(k * 23) * wobble * bell(k); }
      const ud = o.userData;
      if (ud.upright) o.rotation.y += (ud.whirl || 0) * dt;
      else if (ud.tumble) { o.rotation.x += ud.tumble * dt; o.rotation.z += ud.tumble * 0.6 * dt; }
      else if (k > 0.02) o.lookAt(prev.lerp(o.position, 2)); else o.lookAt(to);
      for (const c of o.children) { if (c.userData.spin) c.rotation.y += c.userData.spin * dt; if (c.userData.flap) c.rotation.z = Math.sin(k * 60) * 0.7 * c.userData.flap; }
      if (trail) trail(o.position, dt);
      if (k >= 1 && land) land(to);
    }, from);
  }
  /** particles left behind a missile: per second */
  trailOf(Pk, per, sz, c0, c1) { const acc = { a: 0 }; return (p, dt) => { const n = this.fx.rate(acc, 'a', per * this.q, dt); if (n) this.fx.emit(Pk, p.x, p.y, p.z, n, 0, 0.2, 0, 0.3, sz, c0 ?? Pk.c0, c1 ?? Pk.c1); }; }

  // ---------------------------------------------------------------- what the caster shows
  /** kind: orb | wave | surge | ancient | god | low | chest | book | veil; hand: where the spell gathers; dur: the wind-up */
  aura(kind, hand, feet, c0, c1, dur, dir) {
    dur = Math.max(0.2, dur);
    const grow = (o, s0, s1) => this.put(o, dur, (k, ob) => { ob.scale.setScalar(s0 + (s1 - s0) * ease(k)); ob.rotation.y += 0.2; this.fade(ob, k > 0.85 ? (1 - k) / 0.15 : 1); }, hand);
    if (kind === 'orb') { grow(this.orb(c0, 0xffffff, 0.12), 0.3, 1.2); this.e(P.MOTE, hand, 3, 0.3, 0.6, c0, c1); }
    else if (kind === 'wave') {
      const side = V(-dir.z, 0, dir.x).multiplyScalar(0.3);
      for (const s of [-1, 1]) this.put(this.orb(c0, 0xffffff, 0.13), dur, (k, ob) => { ob.position.copy(hand).addScaledVector(side, s * (1.6 - ease(k) * 1.2)).addScaledVector(dir, ease(k) * 0.15); ob.scale.setScalar(0.5 + k); this.fade(ob, k > 0.85 ? (1 - k) / 0.15 : 1); }, hand);
      this.ringOut(V(hand.x, feet.y, hand.z), 1.1, c0, dur); this.e(P.MOTE, hand, 6, 0.5, 0.7, c0, c1);
    } else if (kind === 'surge') {
      grow(this.orb(c0, 0xffffff, 0.2), 0.3, 1.5);
      this.ringOut(feet, 1.6, c0, dur * 0.8); this.ringOut(feet, 1.0, c1, dur);
      this.e(P.MOTE, hand, 10, 1.2, 0.9, c0, c1); this.e(P.GLOW, hand, 1, 0, 1.2, c0, c1);
    } else if (kind === 'ancient') {
      this.put(this.m('orb', 0x120818, { add: false, op: 0.4, s: 0.5 }), dur, (k, ob) => { ob.scale.setScalar(0.45 + 0.4 * bell(k)); this.fade(ob, bell(k)); }, V(hand.x, (hand.y + feet.y) / 2 + 0.1, hand.z));
      this.e(P.MOTE, hand, 6, 0.6, 0.7, c0, c1); this.ringOut(feet, 0.9, c0, dur * 0.7);
    } else if (kind === 'god') {
      const top = V(hand.x, hand.y + 0.7, hand.z);
      this.e(P.FLASH, top, 1, 0, 1.2, 0xffffff, c0); this.fx.beam(top, V(top.x, top.y + 2.2, top.z), c0, 0.05, 0.3);
      this.glyph(G.star, top, 3, c0, 0.8, true);
    } else if (kind === 'low') {
      this.put(this.m('disc', c0, { op: 0.5, s: 0.5 }), dur, (k, ob) => { ob.scale.setScalar(0.3 + 0.7 * k); this.fade(ob, bell(k)); }, V(feet.x + dir.x * 0.3, feet.y + 0.06, feet.z + dir.z * 0.3));
      this.e(P.MOTE, V(feet.x, feet.y + 0.2, feet.z), 5, 0.4, 0.6, c0, c1);
    } else if (kind === 'chest') { this.e(P.GLOW, hand, 1, 0, 0.9, c0, c1); this.e(P.MOTE, hand, 5, 0.5, 0.6, c0, c1); this.glyph(G.thorn, hand, 2, c0, 0.6); }
    else if (kind === 'book') {
      const top = V(hand.x, hand.y + 0.5, hand.z);
      this.e(P.GLOW, top, 1, 0, 0.7, c0, c1); this.glyph(G.rune, top, 3, c1, 0.7, true);
    } else if (kind === 'veil') {
      this.e(P.BLACK, V(hand.x, hand.y - 0.2, hand.z), 5, 0.3, 0.5, 0x100818, 0x3a1a5a);
      this.put(this.m('orb', c0, { op: 0.25, s: 0.55 }), dur + 0.4, (k, ob) => this.fade(ob, bell(k)), V(hand.x, hand.y - 0.15, hand.z));
    }
  }

  // ---------------------------------------------------------------- what lands
  windBurst(p, s) { for (let k = 0; k < 3; k++) { const r = this.m('ring', 0xe8f0f4, { op: 0.7, s: 0.2 }); this.put(r, 0.5 + k * 0.12, (u, ob) => { ob.scale.setScalar(0.2 + u * s * (1.4 + k * 0.5)); this.fade(ob, 1 - u); }, V(p.x, p.y + k * 0.3 * s, p.z)); } this.glyph(G.gust, p, 3 * s, 0xe8f0f4, 0.9 * s); this.e(P.MIST, p, 3 * s, 0.6, 0.6 * s); }
  splash(p, g, s) { this.e(P.SPRAY, p, 10 * s, 3 * Math.sqrt(s), 0.9, 0x9ad0ff, 0x3a8aff); this.glyph(G.drop, p, 3 * s, 0x6ab8ff, 0.8); this.ringOut(g, s * 1.1, 0x6ab8ff, 0.6); }
  geyser(g, s) {
    this.put(this.m('pillar', 0x4aa0ff, { op: 0.45, s: [0.3 * s, 0.1, 0.3 * s] }), 0.8, (k, ob) => { ob.scale.y = 2.6 * s * ease(Math.min(1, k * 3)) * (1 - ease((k - 0.5) * 2)); this.fade(ob, 1 - ease((k - 0.6) / 0.4)); }, g);
    this.fx.emitter(0.45, () => this.fx.emit(P.SPRAY, g.x, g.y + 0.2, g.z, this.n(4), 0, 1, 0, 6 * Math.sqrt(s), 1.1, 0xc8e8ff, 0x3a8aff));
    this.splash(V(g.x, g.y + 0.5, g.z), g, s * 1.3); this.e(P.MIST, V(g.x, g.y + 1, g.z), 4, 0.8, s, 0xd8ecff, 0xa8d0f0);
  }
  /** small stones thrown up and falling back */
  debris(p, n, s, c0 = 0x7a5a38, c1 = 0x8a8274) {
    for (let k = 0; k < this.n(n); k++) {
      const v = V(rnd(1.6), 2 + R() * 2.2, rnd(1.6)).multiplyScalar(Math.sqrt(s)), o = this.m('rock', k % 2 ? c0 : c1, { add: false, s: (0.04 + R() * 0.06) * s });
      this.put(o, 0.7 + R() * 0.3, (u, ob, dt) => { v.y -= 9 * dt; ob.position.addScaledVector(v, dt); if (ob.position.y < p.y - 0.4) ob.position.y = p.y - 0.4; ob.rotation.x += 9 * dt; this.fade(ob, 1 - ease((u - 0.7) / 0.3)); }, p);
    }
  }
  shatter(p, g, s) { this.debris(p, 7 * s, s); this.e(P.CHIP, p, 6 * s, 2.5, 1.2, 0x6a5238, 0x6a5238); this.e(P.DUST, p, 4 * s, 1, 0.8 * s); this.ringOut(g, s, 0xa8884a, 0.5); }
  fireBurst(p, s, c0 = 0xffd27a, c1 = 0xb02808) { this.e(P.FLASH, p, 1, 0, 1.3 * s, 0xfff0c0, c0); this.e(P.FIRE, p, 7 * s, 1.6 * s, s, c0, c1); this.e(P.EMBER, p, 5 * s, 1.6, 1, c0, c1); }
  boom(p, g, s, c0 = 0xfff0b0, c1 = 0xc83a0a, smoke = true) { this.e(P.FLASH, p, 2, 0, 2 * s, 0xffffff, c0); this.e(P.FIREBALL, p, 8 * s, 1.4 * s, s, c0, c1, 0.4); this.e(P.SPARK, p, 10 * s, 4 * s, 1, c0, c1); this.e(P.EMBER, p, 6 * s, 1.8, 1, c0, c1); if (smoke) this.e(P.BLACK, V(p.x, p.y + 0.3, p.z), 3 * s, 1, s); this.ringOut(g, 1.3 * s, c0, 0.5); }
  /** a standing column of flame (or of anything that colour) */
  pillar(g, s, c0, c1, { h = 3, life = 1.1, smoke = 0, dark = false } = {}) {
    const col = this.g(this.m('pillar', c0, { op: 0.5, s: [0.42 * s, 1, 0.42 * s], add: !dark }), this.m('pillar', c1, { op: 0.6, s: [0.24 * s, 1, 0.24 * s] }));
    this.put(col, life, (k, ob) => { const up = ease(Math.min(1, k * 5)); ob.scale.y = h * s * up * (0.92 + 0.08 * Math.sin(k * 60)); ob.rotation.y += 0.25; this.fade(ob, 1 - ease((k - 0.65) / 0.35)); }, g);
    this.fx.emitter(life * 0.75, () => { this.fx.emit(P.FIRE, g.x, g.y + 0.2, g.z, this.n(3), 0, 1, 0, 4.5 * s, 1.1 * s, c0, c1); if (R() < 0.4) this.fx.emit(P.EMBER, g.x, g.y + R() * h * s, g.z, 1, 0, 1, 0, 1.5, 1, c0, c1); });
    if (smoke) this.e(P.BLACK, V(g.x, g.y + h * s * 0.6, g.z), smoke, 1, s, dark ? 0x140a1e : P.BLACK.c0, dark ? 0x3a2050 : P.BLACK.c1);
    this.ringOut(g, 1.4 * s, c0, 0.7); this.e(P.FLASH, V(g.x, g.y + 0.4, g.z), 1, 0, 1.8 * s, 0xffffff, c0);
  }
  vines(g, s, life = 2.2, c = 0x2e8a2e) {
    const n = s > 1.4 ? 7 : s > 0.9 ? 4 : 3;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + R(), rr = n > 4 ? R() * s * 0.9 : 0.12;
      const v = this.m('vine', k % 2 ? c : 0x1e6a22, { add: false, s: [0.6, 0.01, 0.6] }); v.rotation.y = a;
      this.put(v, life + k * 0.05, (u, ob) => { ob.scale.y = (0.7 + (k % 3) * 0.15) * Math.min(s, 1.3) * ease(Math.min(1, u * 6)) * (1 - ease((u - 0.85) / 0.15)); ob.rotation.y += 0.004; }, V(g.x + Math.cos(a) * rr, g.y, g.z + Math.sin(a) * rr));
    }
    this.glyph(G.thorn, V(g.x, g.y + 0.5, g.z), 4 * s, 0x4ac040, 0.8); this.e(P.CHIP, V(g.x, g.y + 0.1, g.z), 4, 2, 1, 0x3a6a24, 0x3a6a24); this.ringOut(g, 0.9 * s, 0x4ac040, 0.5);
  }
  curseCloud(p, s, c0, c1) {
    this.put(this.m('orb', c1, { add: false, op: 0.3, s: 0.3 }), 0.9, (k, ob) => { ob.scale.setScalar((0.18 + 0.22 * ease(k * 2)) * s); ob.rotation.y += 0.2; this.fade(ob, bell(k)); }, p);
    this.fx.emitter(0.5, (k) => { const a = k * 14; this.fx.emit(P.HAZE, p.x + Math.cos(a) * 0.3 * s, p.y + rnd(0.2), p.z + Math.sin(a) * 0.3 * s, this.n(1), 0, 1, 0, 0.3, 0.5 * s, c1, c0); });
    this.glyph(G.star, p, 3, c0, 0.5, true); this.e(P.MOTE, p, 4, 0.5, 0.5, c0, c1);
  }
  skyBolt(g, s, c0 = 0xffffff, c1 = 0x8ab4ff) {
    const top = V(g.x + rnd(1.2), g.y + 11, g.z + rnd(1.2));
    this.fx.beam(top, g, c0, 0.09 * s, 0.32, 0.9); this.fx.beam(top, g, c1, 0.2 * s, 0.24, 0.6);
    this.e(P.FLASH, V(g.x, g.y + 0.3, g.z), 2, 0, 2.2 * s, 0xffffff, c1); this.e(P.SPARK, V(g.x, g.y + 0.3, g.z), 10 * s, 4, 1, 0xffffff, c1);
    this.ringOut(g, 1.3 * s, c1, 0.5); this.ringOut(g, 0.7 * s, c0, 0.35);
  }
  claws(g, s, dir, c = 0x3ae07a) {
    const side = V(-dir.z, 0, dir.x);
    for (const sx of [-1, 1]) {
      const grp = new THREE.Group();
      for (let k = 0; k < 3; k++) { const cl = this.m('claw', c, { op: 0.85, s: 0.8 * s }); cl.position.set(0, 0, (k - 1) * 0.28 * s); cl.rotation.z = Math.PI * 0.2; grp.add(cl); }
      grp.rotation.y = Math.atan2(-side.z * sx, side.x * sx);
      const base = V(g.x + side.x * sx * 1.1 * s, g.y + 0.35, g.z + side.z * sx * 1.1 * s);
      this.put(grp, 0.55, (k, ob) => { const u = ease(clamp((k - 0.15) / 0.5)); ob.position.copy(base).addScaledVector(side, -sx * u * 1.5 * s); ob.rotation.z = -0.6 + u * 1.4; this.fade(ob, k < 0.15 ? k / 0.15 : 1 - ease((k - 0.6) / 0.4)); }, base);
    }
    this.later(0.25, () => { this.e(P.SPARK, V(g.x, g.y + 0.6, g.z), 8, 3, 1, 0xc8ffd8, c); this.glyph(G.thorn, V(g.x, g.y + 0.6, g.z), 2, c, 0.8, true); });
    this.ringOut(g, s, c, 0.5);
  }
  purge(p, g, s) { this.e(P.FLASH, p, 2, 0, 1.8 * s, 0xffffff, 0xffe9a0); this.e(P.MOTE, p, 10 * s, 1.4, 0.9, 0xfff6c8, 0xffd060); this.glyph(G.sun, p, 2, 0xffe9a0, 0.9, true); this.ringOut(g, s, 0xffe9a0, 0.5); }
  spark(p, s, c0 = 0xffffff, c1 = 0x9fe8ff) { this.e(P.GLINT, p, 2, 0, 1.4 * s, c0, c1); this.e(P.SPARK, p, 6 * s, 3, 0.9, c0, c1); }
  cage(g, s, c = 0x3ae0e0) {
    const box = this.g(this.m('cage', c, { line: true, s: [0.9 * s, 1.5 * s, 0.9 * s] }), this.m('block', c, { op: 0.12, s: [0.9 * s, 1.5 * s, 0.9 * s] }));
    this.put(box, 0.9, (k, ob) => { ob.scale.setScalar(k < 0.15 ? 1.5 - (k / 0.15) * 0.5 : 1); this.fade(ob, (k < 0.5 ? 1 : 1 - (k - 0.5) * 2) * (0.6 + 0.4 * Math.sin(k * 50))); }, g);
    for (let k = 0; k < 2; k++) { const r = this.m('ring', 0x1a3a8a, { add: false, op: 0.9, s: 0.75 * s }); this.put(r, 0.7, (u, ob) => { ob.position.y = g.y + (k ? 1.4 - u * 1.2 : 0.1 + u * 1.2) * s; this.fade(ob, 1 - u); }, g); }
    this.glyph(G.rune, V(g.x, g.y + 1, g.z), 2, c, 0.8, true);
  }
  smoke(g, s, skulls = 0) {
    this.fx.emitter(0.5 + s * 0.2, () => this.fx.emit(P.POISON, g.x + rnd(0.5 * s), g.y + 0.3 + R() * 0.5, g.z + rnd(0.5 * s), this.n(2), 0, 1, 0, 0.5, 0.9 * s, R() < 0.5 ? 0x5a6a52 : 0x6a8a3a, 0x9aa890));
    if (skulls) this.glyph(G.skull, V(g.x, g.y + 0.6, g.z), skulls, 0xa8c890, 0.9);
    this.ringOut(g, s, 0x7a9a5a, 0.6);
  }
  shadowBurst(g, s, vortex = false) {
    const n = vortex ? 7 : 4;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2, rr = (0.3 + R() * 0.6) * s;
      const t = this.m('shard', k % 2 ? 0x1a0a2a : 0x4a1a8a, { add: false, op: 0.85, s: [0.16, 0.01, 0.16] });
      this.put(t, 0.8, (u, ob) => { ob.scale.y = (1 + (k % 3) * 0.5) * s * bell(u); ob.rotation.z = Math.sin(u * 9 + k) * 0.3; }, V(g.x + Math.cos(a) * rr, g.y, g.z + Math.sin(a) * rr));
    }
    for (let k = 0; k < (vortex ? 3 : 1); k++) { const r = this.m('band', 0x8a3aff, { op: 0.7, s: s * 1.3 }); this.put(r, 0.9, (u, ob) => { ob.rotation.y += 0.35; ob.scale.setScalar(s * 1.4 * (1 - u * 0.7)); ob.position.y = g.y + 0.1 + k * 0.5 * u * s; this.fade(ob, bell(u)); }, g); }
    if (vortex) {
      this.put(this.m('disc', 0x08040c, { add: false, op: 0.6, s: s * 0.85 }), 1, (u, ob) => this.fade(ob, bell(u)), V(g.x, g.y + 0.04, g.z));
      for (let k = 0; k < 3; k++) this.later(k * 0.18, () => { const a = R() * 6.28; this.fx.beam(V(g.x + Math.cos(a) * s, g.y + 2.2, g.z + Math.sin(a) * s), V(g.x - Math.cos(a) * s * 0.5, g.y + 0.1, g.z - Math.sin(a) * s * 0.5), 0xb070ff, 0.05, 0.2, 0.5); });
    }
    this.e(P.HAZE, V(g.x, g.y + 0.5, g.z), 4 * s, 0.5, s, 0x3a1a5a, 0x1a0a2a); this.e(P.SPARK, V(g.x, g.y + 0.5, g.z), 5, 2.5, 1, 0xc090ff, 0x6a2ad0);
  }
  /** red motes drawn back from where the blood was spilt to whoever cast it */
  siphon(p, home, n = 3, c = 0xff2030) {
    if (!home) return;
    for (let k = 0; k < this.n(n); k++) this.later(0.1 + k * 0.09, () => this.fly(this.m('orb', c, { s: 0.07 }), V(p.x + rnd(0.3), p.y + rnd(0.3), p.z + rnd(0.3)), home, 0.5, { arc: 1.2, trail: this.trailOf(P.MOTE, 30, 0.5, 0xff6a70, 0xa01018) }, (q) => this.e(P.GLOW, q, 1, 0, 0.5, 0xff5060, 0xa01018)));
  }
  blood(p, g, s, home, big = false) {
    this.e(P.SPRAY, p, 8 * s, 2.5 * Math.sqrt(s), 0.9, 0xff3040, 0x8a0a14); this.glyph(G.drop, p, 3 * s, 0xd01828, 0.8);
    this.put(this.m('disc', 0x7a0a12, { add: false, op: 0.75, s: 0.2 }), 1.6, (k, ob) => { ob.scale.setScalar(s * 0.5 * (0.3 + 0.7 * ease(k * 3))); this.fade(ob, 1 - ease((k - 0.6) / 0.4)); }, V(g.x, g.y + 0.04, g.z));
    if (big) { this.pillar(g, s * 0.8, 0xd01020, 0xff5a50, { h: 2.6, life: 1 }); for (let k = 0; k < 2; k++) { const r = this.m('band', 0xc01020, { op: 0.7, s }); this.put(r, 1, (u, ob) => { ob.rotation.y -= 0.3; ob.position.y = g.y + 0.2 + u * (1 + k); ob.scale.setScalar(s * (1.2 - u * 0.6)); this.fade(ob, bell(u)); }, g); } }
    this.siphon(p, home, big ? 6 : s > 0.8 ? 3 : 2);
  }
  ice(g, s, { block = 1, shards = 4, fall = false } = {}) {
    const col = [0x9fdcff, 0xcdf0ff, 0x6ab8f0];
    if (block) {
      const b = this.g(this.m('block', col[0], { add: false, op: 0.5, s: [0.52 * s, block * s * 0.8, 0.52 * s] }), this.m('block', 0xffffff, { op: 0.18, s: [0.36 * s, block * s * 0.72, 0.36 * s] }));
      b.rotation.y = R();
      this.put(b, 1.5, (k, ob) => { const up = ease(Math.min(1, k * 8)); ob.scale.set(1, fall ? 1 : up, 1); if (fall) ob.position.y = g.y + (1 - up) * 5; this.fade(ob, 1 - ease((k - 0.85) / 0.15)); if (k >= 1) { this.e(P.CHIP, V(g.x, g.y + block * s * 0.5, g.z), 8, 3, 1.2, 0xcdf0ff, 0x9fdcff); this.glyph(G.snow, V(g.x, g.y + 0.6, g.z), 3, 0xdff4ff, 0.8); } }, g);
    }
    for (let k = 0; k < shards; k++) {
      const a = (k / shards) * Math.PI * 2 + R(), rr = (0.45 + R() * 0.5) * s;
      const sh = this.m('shard', col[k % 3], { add: false, op: 0.8, s: [0.22 * s, 0.01, 0.22 * s] }); sh.rotation.set(rnd(0.35), R() * 3, rnd(0.35));
      this.put(sh, 1.2 + R() * 0.3, (u, ob) => { ob.scale.y = (0.6 + (k % 3) * 0.35) * s * ease(Math.min(1, u * 9)); this.fade(ob, 1 - ease((u - 0.8) / 0.2)); }, V(g.x + Math.cos(a) * rr, g.y, g.z + Math.sin(a) * rr));
    }
    this.e(P.GLINT, V(g.x, g.y + 0.5, g.z), 2, 0, 1.6 * s, 0xffffff, 0xbfe6ff); this.e(P.MIST, V(g.x, g.y + 0.3, g.z), 3 * s, 0.5, 0.7 * s, 0xe8f6ff, 0xbfe0f8); this.glyph(G.snow, V(g.x, g.y + 0.8, g.z), 3 * s, 0xffffff, 0.8); this.ringOut(g, s, 0xbfe6ff, 0.5);
  }
  /** hands out of the ground: ghost (pale cyan, glowing), bone (white), dead (grey-purple) */
  hands(g, s, kind) {
    const C = { ghost: [0x9ff0ff, true, 0.55], bone: [0xe8e2d0, false, 1], dead: [0x5a4a6a, false, 1] }[kind], n = kind === 'dead' ? 4 : 3;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + 0.5, rr = 0.42 * s;
      const h = this.g(this.m('block', C[0], { add: C[1], op: C[2], s: [0.07, 0.42, 0.07] }));
      const palm = this.m('box', C[0], { add: C[1], op: C[2], s: [0.14, 0.12, 0.06] }); palm.position.y = 0.46; h.add(palm);
      for (let f = 0; f < 3; f++) { const fg = this.m('block', C[0], { add: C[1], op: C[2], s: [0.03, 0.14, 0.03] }); fg.position.set((f - 1) * 0.05, 0.5, 0); fg.userData.finger = 1; h.add(fg); }
      h.rotation.y = -a + Math.PI / 2; h.scale.setScalar(s * (0.9 + (k % 2) * 0.25));
      const base = V(g.x + Math.cos(a) * rr, g.y, g.z + Math.sin(a) * rr);
      this.put(h, 1.5, (u, ob) => { const up = ease(Math.min(1, u * 5)) * (1 - ease((u - 0.8) / 0.2)); ob.position.y = base.y - 0.6 * s * (1 - up); ob.rotation.x = 0.5 * ease(clamp((u - 0.2) / 0.3)); for (const c of ob.children) if (c.userData.finger) c.rotation.x = 1.1 * ease(clamp((u - 0.25) / 0.25)); }, base);
    }
    this.e(P.DUST, V(g.x, g.y + 0.1, g.z), 3, 0.6, 0.6); this.ringOut(g, 0.8 * s, kind === 'ghost' ? 0x6ae0f0 : 0x6a3a9a, 0.6);
    if (kind === 'ghost') this.e(P.MOTE, V(g.x, g.y + 0.3, g.z), 5, 0.6, 0.6, 0xc8f8ff, 0x6ae0f0);
  }
  corrupt(p, s) { this.put(this.m('orb', 0x6a1ab0, { op: 0.3, s: 0.4 * s }), 2.4, (k, ob) => { ob.scale.setScalar((0.38 + 0.07 * Math.sin(k * 26)) * s); this.fade(ob, (1 - k) * (0.5 + 0.5 * Math.abs(Math.sin(k * 13)))); }, p); this.e(P.HAZE, p, 3, 0.3, 0.6 * s, 0x4a1a7a, 0x1a0a2a); }
  sigil(g, s, c0 = 0x8a3aff, rise = true) {
    const sg = this.g(this.m('band', c0, { op: 0.8, s }), this.m('band', 0x1a0a2a, { add: false, op: 0.7, s: s * 0.7 }), this.m('star', c0, { line: true, s: s * 0.75 }));
    this.put(sg, 1.3, (k, ob) => { ob.rotation.y += 0.06; if (rise) ob.position.y = g.y + 0.06 + ease(clamp((k - 0.4) / 0.6)) * 1.3; this.fade(ob, 1 - ease((k - 0.6) / 0.4)); }, V(g.x, g.y + 0.06, g.z));
    this.glyph(G.rune, V(g.x, g.y + 0.4, g.z), 3, c0, 0.7, true);
  }
  healColumn(g, s, c0 = 0xff9ac8, c1 = 0xffe9a0) {
    this.put(this.m('pillar', c0, { op: 0.28, s: [0.45 * s, 2.2, 0.45 * s] }), 1.1, (k, ob) => { ob.rotation.y += 0.1; this.fade(ob, bell(k)); }, g);
    this.fx.emitter(0.7, () => this.fx.emit(P.MOTE, g.x + rnd(0.3 * s), g.y + R() * 0.5, g.z + rnd(0.3 * s), this.n(2), 0, 1, 0, 1.2, 0.8, R() < 0.5 ? c0 : 0xffffff, c1));
    this.glyph(G.star, V(g.x, g.y + 1, g.z), 3, c1, 0.7, true); this.ringOut(g, 0.7 * s, c0, 0.6);
  }
  healDome(g, r, c0 = 0xff9ac8, c1 = 0xffe9a0) {
    this.put(this.m('dome', c0, { op: 0.2, s: 0.3 }), 1.3, (k, ob) => { ob.scale.setScalar(r * ease(Math.min(1, k * 2.5))); this.fade(ob, 1 - ease((k - 0.4) / 0.6)); }, g);
    this.fx.emitter(0.8, () => { const a = R() * 6.28, d = Math.sqrt(R()) * r; this.fx.emit(P.MOTE, g.x + Math.cos(a) * d, g.y + R() * 1.2, g.z + Math.sin(a) * d, this.n(3), 0, 1, 0, 0.8, 0.8, R() < 0.4 ? 0xffffff : c0, c1); });
    this.ringOut(g, r, c0, 0.9); this.ringOut(g, r * 0.6, c1, 0.7); this.glyph(G.star, V(g.x, g.y + 1.4, g.z), 5, c1, 0.8, true);
  }
  cure(g, r = 0.5, top = 1.1) {
    this.fx.emitter(0.9, (k) => { for (let j = 0; j < 2; j++) { const a = k * 16 + j * Math.PI; this.fx.emit(P.MOTE, g.x + Math.cos(a) * 0.38, g.y + k * top, g.z + Math.sin(a) * 0.38, this.n(1), 0, 1, 0, 0.3, 0.8, j ? 0xffffff : 0x4af08a, 0x2ac060); } });
    this.ringOut(g, Math.max(0.8, r), 0x4af08a, 0.8); if (r > 1) this.ringOut(g, r * 0.6, 0xffffff, 0.6);
  }
  dream(p) {
    for (let k = 0; k < 3; k++) this.later(k * 0.4, () => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: zzzTex(), color: 0x6ad8ff, transparent: true, depthWrite: false })); sp.userData.op = 1;
      const x0 = p.x + rnd(0.1);
      this.put(sp, 1.6, (u, ob) => { ob.position.set(x0 + Math.sin(u * 6) * 0.12, p.y + u * 0.9, p.z); ob.scale.setScalar(0.14 + u * 0.16); ob.material.opacity = bell(u); }, p);
    });
    this.e(P.MOTE, p, 3, 0.3, 0.5, 0x9ae8ff, 0x3aa8e0);
  }
  /** the vortex something is called out of */
  vortex(g, s, c0 = 0x7a3ad0, c1 = 0x2ac0b0, life = 1.1) {
    for (let k = 0; k < 3; k++) { const r = this.m('band', k % 2 ? c1 : c0, { op: 0.75, s }); this.put(r, life, (u, ob) => { ob.rotation.y += (k % 2 ? -1 : 1) * 0.3; ob.scale.setScalar(s * (1.3 - 0.9 * u) * (1 - k * 0.2)); ob.position.y = g.y + 0.08 + k * 0.25 * u; this.fade(ob, bell(u)); }, g); }
    this.fx.emitter(life * 0.8, (k) => { const a = k * 20; this.fx.emit(P.BLACK, g.x + Math.cos(a) * 0.4 * s, g.y + 0.2, g.z + Math.sin(a) * 0.4 * s, this.n(1), 0, 1, 0, 0.9, 0.6 * s, 0x1a0a2a, 0x4a2a6a); });
    this.later(life * 0.75, () => { this.e(P.FLASH, V(g.x, g.y + 0.6, g.z), 1, 0, 1.8 * s, c1, c0); this.e(P.MOTE, V(g.x, g.y + 0.5, g.z), 8, 1.2, 0.8, c1, c0); });
    this.glyph(G.rune, V(g.x, g.y + 0.5, g.z), 3, c1, 0.7, true);
  }
  reanimate(g, s, from) {
    this.put(this.m('disc', 0x5a1a9a, { op: 0.5, s }), 1.4, (k, ob) => { ob.scale.setScalar(s * (0.8 + 0.2 * Math.sin(k * 30))); this.fade(ob, bell(k)); }, V(g.x, g.y + 0.05, g.z));
    this.sigil(g, s * 0.9, 0x8a3aff, false);
    if (from) for (const c of [0x9a50ff, 0x3ae0e0]) this.fx.beam(from, V(g.x + rnd(0.2), g.y + 0.1, g.z + rnd(0.2)), c, 0.04, 0.5, 0.25);
    this.later(0.35, () => this.pillar(g, s * 0.7, 0x2a1040, 0x7a3ad0, { h: 2.2, life: 0.9, smoke: 4, dark: true }));
  }
  lure(p, s) { this.fx.emitter(0.6, (k) => { const a = k * 18; this.fx.emit(P.MOTE, p.x + Math.cos(a) * 0.28 * s, p.y, p.z + Math.sin(a) * 0.28 * s, this.n(1), 0, 1, 0, 0.2, 0.7, 0xe060ff, 0x7a2ad0); }); this.e(P.HAZE, p, 2, 0.2, 0.5, 0x7a2ad0, 0x2a0a4a); }
  solar(p, g, s) { this.boom(p, g, s, 0xfff0a0, 0xffb020, false); for (let k = 0; k < 2; k++) { const r = this.m('ring', 0x0a0806, { add: false, op: 0.9, s: 0.2 }); r.rotation.set(k ? 1 : 0.3, 0, k ? 0.2 : 0.9); this.put(r, 0.6, (u, ob) => { ob.scale.setScalar(0.2 + u * 1.6 * s); this.fade(ob, 1 - u); }, p); } this.e(P.SPARK, p, 8, 3.5, 1, 0x2a2010, 0x0a0806); this.glyph(G.sun, p, 2, 0xffe060, 1, true); }

  // ------------------------------------------------------------------------------------------------
  //  the spellbook: name -> { t: tier 0..4, cast: the caster's pose, leap, aura, col, fire(S, c) }
  //  c = { hand, feet, to, g (the ground under the target), dir, s (scale), rel, fly (seconds), home }
  // ------------------------------------------------------------------------------------------------
  book() {
    if (this._book) return this._book;
    const B = {}, S = this;
    const add = (name, t, cast, aura, col, fire, leap = false) => { B[name] = { name, t, cast, aura, col, fire, leap }; };
    /** a spell with a missile: build it, fly it, land it */
    const shot = (make, opts, land, speed = 1) => (c) => S.later(c.rel, () => S.fly(make(c), c.hand, c.to, Math.max(0.12, c.fly * speed), typeof opts === 'function' ? opts(c) : opts, (p) => land(c, p)));
    /** a spell that falls straight on the target */
    const drop = (land) => (c) => S.later(c.rel + c.fly * 0.6, () => land(c, c.to));

    // ---- elemental: strike, bolt, blast, wave, surge
    for (let t = 0; t < 5; t++) {
      const cast = t < 3 ? (t === 1 ? 'castThrust' : 'cast') : t === 3 ? 'castWave' : 'castSurge', aura = t < 3 ? 'orb' : t === 3 ? 'wave' : 'surge', sz = [0.09, 0.12, 0.17, 0.21, 0.3][t], k = [0.5, 0.65, 0.85, 1, 1.4][t];
      add(`wind${t}`, t, cast, aura, [EL.wind.c, EL.wind.d], shot(() => (t < 2 ? S.orb(0xe8f0f4, 0xffffff, sz * 0.9) : S.tornado(0xe8f0f4, sz * 1.5)), () => ({ arc: 0.05, wobble: t >= 2 ? 0.06 : 0, trail: S.trailOf(P.MIST, t < 2 ? 8 : 16, 0.35 * k, 0xffffff, 0xd0dce4) }), (c, p) => S.windBurst(p, k)), t === 4);
      add(`water${t}`, t, cast, aura, [EL.water.c, EL.water.d], shot(() => S.orb(0x3a9aff, 0xc8e8ff, sz), () => ({ arc: 0.3, trail: t < 2 ? null : S.trailOf(P.SPRAY, 26, 0.6 * k, 0x9ad0ff, 0x3a8aff) }), (c, p) => (t === 4 ? S.geyser(c.g, 1) : S.splash(p, c.g, k))), t === 4);
      add(`earth${t}`, t, cast, aura, [0xb08a50, 0x6a4a28], shot(() => S.rocks(sz * (t === 4 ? 1.1 : 0.9), t === 4 ? 6 : 1), () => ({ arc: 0.9, trail: t < 2 ? null : S.trailOf(P.DUST, 10, 0.4 * k) }), (c, p) => S.shatter(p, c.g, k)), t === 4);
      add(`fire${t}`, t, cast, aura, [EL.fire.c, EL.fire.d], shot(() => S.orb(0xff7a1a, 0xffe890, sz), () => ({ arc: 0.25, trail: S.trailOf(t < 2 ? P.EMBER : P.FIRE, t < 2 ? 14 : 30, 0.6 * k) }), (c, p) => (t === 4 ? (S.pillar(c.g, 0.9, 0xff8a1a, 0xffe060, { smoke: 3 }), S.boom(p, c.g, 0.8)) : t >= 2 ? S.boom(p, c.g, k * 0.7) : S.fireBurst(p, k))), t === 4);
    }
    // ---- binding
    for (const [name, t, s] of [['bind', 0, 0.7], ['snare', 2, 1], ['entangle', 4, 1.5]])
      add(name, t, 'castChannel', 'chest', [0x4af06a, 0x2a9a3a], shot(() => S.orb(0x2ae060, 0xd8ffd0, 0.1 + t * 0.02), () => ({ arc: 0.4, trail: S.trailOf(P.MOTE, 22, 0.6, 0x9aff9a, 0x2a9a3a) }), (c) => S.vines(c.g, s, 1.6 + t * 0.3)));
    // ---- curses
    for (const [name, t, c0, c1] of [['confuse', 0, 0xff70d0, 0x7a2a8a], ['weaken', 0, 0xd0406a, 0x6a1a4a], ['curse', 1, 0xc020a0, 0x4a0a4a], ['vulnerability', 2, 0xff70d0, 0x7a2a8a], ['enfeeble', 3, 0xd0406a, 0x6a1a4a], ['stun', 4, 0xc020a0, 0x4a0a4a]])
      add(name, t, 'castThrust', 'orb', [c0, c1], shot(() => S.g(S.m('dart', c1, { add: false, s: [0.07, 0.07, 0.4] }), S.m('orb', c0, { op: 0.6, s: 0.08 })), () => ({ arc: 0.05, wobble: 0.04, trail: S.trailOf(P.HAZE, 26, 0.3, c1, 0x1a0a1a) }), (c) => S.curseCloud(V(c.to.x, c.to.y + 0.35, c.to.z), 0.8 + t * 0.08, c0, c1), 0.8));
    // ---- divine: nothing flies, it falls on them
    add('skyStrike', 3, 'castGod', 'god', [0xdfeaff, 0x8ab4ff], drop((c) => S.skyBolt(c.g, 1)));
    add('spectralClaws', 3, 'castGod', 'god', [0x4af08a, 0x1a9a4a], drop((c) => S.claws(c.g, 1, c.dir)));
    add('hellPillar', 3, 'castGod', 'god', [0xff5a1a, 0xa01008], drop((c) => S.pillar(c.g, 0.9, 0xc01808, 0xff8a1a, { h: 3.4, smoke: 4 })));
    // ---- special
    add('crumble', 1, 'castThrust', 'orb', [0xfff6c8, 0xffe060], shot(() => S.skullP(0xf4f0d8, 0xffe060, 0.11), () => ({ trail: S.trailOf(P.MOTE, 20, 0.6, 0xffffff, 0xffe060) }), (c, p) => S.purge(p, c.g, 0.9)));
    add('skullBlast', 2, 'castGod', 'orb', [0xd01808, 0x2a0a08], shot(() => S.skullP(0x7a0a08, 0xff5a1a, 0.15), () => ({ arc: 0.2, trail: S.trailOf(P.BLACK, 20, 0.45) }), (c, p) => S.boom(p, c.g, 0.85, 0xff5a3a, 0x8a0a08)));
    add('magicDart', 1, 'castThrust', 'orb', [0xffffff, 0x6ae8ff], shot(() => S.dartP(0x6ae8ff, 0.035), () => ({ arc: 0, trail: S.trailOf(P.TRACE, 40, 0.6, 0xffffff, 0x6ae8ff) }), (c, p) => S.spark(p, 0.9), 0.6));
    add('lock', 2, 'castSurge', 'orb', [0x3ae0e0, 0x1a3a8a], shot(() => S.ringed(0x3ae0e0, 0x1a3a8a, 0.1), () => ({ trail: S.trailOf(P.MOTE, 14, 0.5, 0x9af8f8, 0x1a6ab0) }), (c) => S.cage(c.g, 1)));

    // ---- ancient: smoke, shadow, blood, ice; rush and blitz fly, burst and barrage rise where they strike
    const anc = (name, t, col, fire) => add(name, t, 'castAncient', 'ancient', col, fire);
    anc('smokeRush', 1, [0x8aa870, 0x4a5a44], shot(() => S.skullP(0x6a7a62, 0x9ad060, 0.08), () => ({ trail: S.trailOf(P.POISON, 12, 0.3, 0x6a7a62, 0x9aa890) }), (c) => S.smoke(c.g, 0.6)));
    anc('smokeBurst', 2, [0x8aa870, 0x4a5a44], drop((c) => S.smoke(c.g, 1.1)));
    anc('smokeBlitz', 3, [0x8aa870, 0x4a5a44], shot(() => S.skullP(0x3a4a34, 0xb0f060, 0.13), () => ({ trail: S.trailOf(P.POISON, 26, 0.5, 0x4a5a44, 0x8a9a70) }), (c) => S.smoke(c.g, 1.2, 1), 0.7));
    anc('smokeBarrage', 4, [0x8aa870, 0x4a5a44], drop((c) => { S.smoke(c.g, 1.9, 4); S.e(P.BLACK, V(c.g.x, c.g.y + 0.8, c.g.z), 5, 0.8, 1.2, 0x2a3424, 0x6a7a5a); }));
    anc('shadowRush', 1, [0x8a3aff, 0x1a0a2a], shot(() => S.g(S.m('orb', 0x120818, { add: false, s: 0.1 }), S.m('orb', 0x8a3aff, { op: 0.5, s: 0.14 })), () => ({ trail: S.trailOf(P.HAZE, 16, 0.3, 0x3a1a5a, 0x0a0410) }), (c, p) => { S.e(P.GLOW, p, 1, 0, 1, 0x8a3aff, 0x2a0a5a); S.e(P.SPARK, p, 4, 2, 1, 0xc090ff, 0x6a2ad0); }));
    anc('shadowBurst', 2, [0x8a3aff, 0x1a0a2a], drop((c) => S.shadowBurst(c.g, 0.9)));
    anc('shadowBlitz', 3, [0x8a3aff, 0x1a0a2a], shot(() => S.g(S.m('dart', 0x08040c, { add: false, s: [0.09, 0.09, 0.55] }), S.m('dart', 0x9a50ff, { op: 0.7, s: [0.05, 0.05, 0.65] })), () => ({ arc: 0, wobble: 0.07, trail: S.trailOf(P.SPARK, 30, 0.8, 0xc090ff, 0x4a1a8a) }), (c, p) => { S.e(P.SPARK, p, 12, 3.5, 1, 0xc090ff, 0x1a0a2a); S.e(P.HAZE, p, 3, 0.4, 0.7, 0x2a0a4a, 0x0a0410); S.ringOut(c.g, 0.8, 0x8a3aff, 0.4); }, 0.6));
    anc('shadowBarrage', 4, [0x8a3aff, 0x1a0a2a], drop((c) => S.shadowBurst(c.g, 1.5, true)));
    anc('bloodRush', 1, [0xff2030, 0x6a0a10], shot(() => S.orb(0xc01020, 0xff7070, 0.08), () => ({ arc: 0.2, trail: S.trailOf(P.MOTE, 16, 0.5, 0xff5060, 0x8a0a14) }), (c, p) => S.blood(p, c.g, 0.6, c.home)));
    anc('bloodBurst', 2, [0xff2030, 0x6a0a10], drop((c) => { S.blood(c.to, c.g, 1, c.home); S.shadowBurst(c.g, 0.6); }));
    anc('bloodBlitz', 3, [0xff2030, 0x6a0a10], shot(() => S.shardP(0xff2030, 0.07, 5), () => ({ arc: 0, trail: S.trailOf(P.HAZE, 26, 0.3, 0xd02030, 0x5a0a10) }), (c, p) => { S.blood(p, c.g, 1, c.home); S.e(P.FLASH, p, 1, 0, 1.3, 0xff8080, 0xd01020); }, 0.7));
    anc('bloodBarrage', 4, [0xff2030, 0x6a0a10], drop((c) => S.blood(c.to, c.g, 1.5, c.home, true)));
    anc('iceRush', 1, [0x9fdcff, 0xffffff], shot(() => S.shardP(0x9fdcff, 0.05, 4), () => ({ arc: 0, trail: S.trailOf(P.MOTE, 12, 0.4, 0xffffff, 0x9fdcff) }), (c) => S.ice(c.g, 0.6, { block: 0.35, shards: 2 }), 0.8));
    anc('iceBurst', 2, [0x9fdcff, 0xffffff], drop((c) => S.ice(c.g, 0.9, { block: 0, shards: 6 })));
    anc('iceBlitz', 3, [0x9fdcff, 0xffffff], shot(() => S.shardP(0x6ae8ff, 0.09, 6), () => ({ arc: 0, trail: S.trailOf(P.GLINT, 16, 0.4, 0xffffff, 0x9fdcff) }), (c) => S.ice(c.g, 0.9, { block: 1.5, shards: 3 }), 0.7));
    anc('iceBarrage', 4, [0x9fdcff, 0xffffff], drop((c) => { S.ice(c.g, 1.2, { block: 1.6, shards: 7, fall: true }); for (let k = 0; k < 3; k++) { const a = k * 2.1 + R(); S.later(0.08 * k, () => S.ice(V(c.g.x + Math.cos(a) * 1.1, c.g.y, c.g.z + Math.sin(a) * 1.1), 0.8, { block: 1.1, shards: 2, fall: true })); } }));

    // ---- necromantic
    for (const [name, t, kind] of [['ghostlyGrasp', 1, 'ghost'], ['skeletalGrasp', 2, 'bone'], ['undeadGrasp', 3, 'dead']])
      add(name, t, 'castLow', 'low', [0x8a3aff, 0x3ae0e0], drop((c) => S.hands(c.g, 0.9 + t * 0.1, kind)));
    add('demonbane1', 1, 'castSurge', 'orb', [0x9a3aff, 0xd01840], shot(() => S.g(S.m('dart', 0x1a0a2a, { add: false, s: [0.07, 0.07, 0.4] }), S.m('orb', 0x9a3aff, { op: 0.6, s: 0.09 })), () => ({ wobble: 0.05, trail: S.trailOf(P.FIRE, 20, 0.4, 0xc070ff, 0x2a0a4a) }), (c, p) => S.e(P.SPARK, p, 10, 3, 1, 0xd0a0ff, 0x6a1ad0)));
    add('demonbane2', 2, 'castSurge', 'orb', [0xc020a0, 0x1a0a2a], shot(() => S.ringed(0xa01a8a, 0x1a0a1a, 0.13), () => ({ trail: S.trailOf(P.FIRE, 26, 0.5, 0xe060d0, 0x2a0a2a) }), (c, p) => { S.e(P.FLASH, p, 2, 0, 1.8, 0xf0c0ff, 0x8a3aff); S.e(P.SPARK, p, 12, 3.5, 1, 0xd0a0ff, 0x6a1ad0); S.ringOut(c.g, 1, 0x9a3aff, 0.4); }));
    add('demonbane3', 4, 'castSurge', 'surge', [0x9a3aff, 0x1a0a2a], shot(() => S.skullP(0x0c0612, 0xb060ff, 0.2), () => ({ trail: S.trailOf(P.FIRE, 34, 0.7, 0xb060ff, 0x1a0a2a) }), (c) => S.pillar(c.g, 1, 0x2a0a4a, 0x9a3aff, { h: 3.6, smoke: 5, dark: true })), true);
    add('purgingSurge', 4, 'castGod', 'surge', [0xffffff, 0xb080ff], shot(() => S.orb(0xb080ff, 0xffffff, 0.2), () => ({ trail: S.trailOf(P.MOTE, 34, 0.8, 0xffffff, 0xb080ff) }), (c, p) => { S.pillar(c.g, 0.9, 0x7a3ad0, 0xffffff, { h: 3.2 }); S.purge(p, c.g, 1.1); }));
    for (const [name, t] of [['corruption1', 1], ['corruption2', 3]])
      add(name, t, 'castThrust', 'orb', [0x6a1ab0, 0x0a0410], shot(() => S.g(S.m('dart', 0x4a1a8a, { add: false, s: [0.06, 0.06, 0.45] })), () => ({ arc: 0, wobble: 0.05, trail: S.trailOf(P.HAZE, 24, 0.3, 0x4a1a7a, 0x0a0410) }), (c) => S.corrupt(V(c.to.x, c.to.y, c.to.z), 0.9 + t * 0.12), 0.7));
    add('darkMark', 2, 'castGod', 'god', [0x8a3aff, 0x1a0a2a], drop((c) => { S.sigil(c.g, 0.8); S.corrupt(c.to, 0.7); }));
    add('darkLure', 0, 'castThrust', 'orb', [0xe060ff, 0x7a2ad0], shot(() => S.orb(0xc040e0, 0xffc0ff, 0.08), () => ({ wobble: 0.05, trail: S.trailOf(P.HAZE, 18, 0.25, 0x7a2ad0, 0x1a0a2a) }), (c) => S.lure(V(c.to.x, c.to.y + 0.4, c.to.z), 0.9)));

    // ---- staves with spells of their own
    add('solarOrb', 4, 'castSurge', 'surge', [0xffe060, 0x1a1408], shot(() => S.ringed(0xffc020, 0x0a0806, 0.24), () => ({ trail: S.trailOf(P.FIRE, 30, 0.7, 0xfff0a0, 0xffa010) }), (c, p) => S.solar(p, c.g, 1.1)), true);
    add('revenantBolt', 2, 'castThrust', 'orb', [0xd020a0, 0x1a0a1a], shot(() => S.g(S.m('dart', 0x1a0a1a, { add: false, s: [0.08, 0.08, 0.5] }), S.m('dart', 0xe030b0, { op: 0.7, s: [0.045, 0.045, 0.6] })), () => ({ arc: 0, wobble: 0.08, trail: S.trailOf(P.SPARK, 24, 0.7, 0xff70d0, 0x4a0a3a) }), (c, p) => { S.e(P.SPARK, p, 10, 3, 1, 0xff70d0, 0x4a0a3a); S.e(P.HAZE, p, 2, 0.3, 0.6, 0x5a0a4a, 0x0a0410); }, 0.6));
    add('condemn', 3, 'castGod', 'god', [0x8a2ab0, 0xd01840], shot(() => S.skullP(0x3a1a5a, 0xff3050, 0.14), () => ({ arc: 0.3, wobble: 0.12, trail: S.trailOf(P.HAZE, 26, 0.4, 0x5a1a7a, 0x1a0a1a) }), (c, p) => { S.boom(p, c.g, 0.7, 0xb060ff, 0xd01840, false); S.curseCloud(V(p.x, p.y + 0.3, p.z), 1, 0xd01840, 0x3a1a5a); }, 1.2));
    add('warpedBolt', 2, 'cast', 'orb', [0xb8f040, 0xe8e040], shot(() => S.orb(0x9ae020, 0xf0f080, 0.09), () => ({ arc: 0.1, wobble: 0.16, trail: S.trailOf(P.MOTE, 24, 0.5, 0xd8f060, 0x6a9a10) }), (c, p) => S.spark(p, 1, 0xe8ff90, 0x7ac020), 0.7));
    add('bloodBat', 3, 'castThrust', 'orb', [0xd01020, 0x1a0408], shot(() => S.bat(0x1a0408, 0.2), () => ({ arc: 0.2, wobble: 0.08, trail: S.trailOf(P.MOTE, 12, 0.4, 0xff4050, 0x5a0a10) }), (c, p) => S.blood(p, c.g, 0.7, c.home)));
    add('siphonDart', 1, 'castThrust', 'orb', [0x8af060, 0xffffff], shot(() => S.dartP(0x6ad040, 0.03), () => ({ arc: 0, trail: S.trailOf(P.TRACE, 30, 0.5, 0xffffff, 0x6ad040) }), (c, p) => { S.spark(p, 0.7, 0xd8ffc0, 0x4ab030); S.siphon(p, c.home, 2, 0x8ae050); }, 0.6));
    return (this._book = B);
  }

  // ---------------------------------------------------------------- which spell a caster throws
  schools() {
    if (this._sch) return this._sch;
    const el = (e) => [0, 1, 2, 3, 4].map((t) => `${e}${t}`);
    const S = {
      fire: [...el('fire'), 'skullBlast', 'hellPillar', 'solarOrb'],
      ice: [...el('water'), 'iceRush', 'iceBurst', 'iceBlitz', 'iceBarrage', 'magicDart', 'lock'],
      lightning: [...el('wind'), 'skyStrike', 'magicDart', 'lock'],
      holy: ['magicDart', 'crumble', 'wind1', 'wind2', 'spectralClaws', 'skyStrike', 'purgingSurge', 'solarOrb'],
      shadow: ['confuse', 'weaken', 'curse', 'vulnerability', 'enfeeble', 'stun', 'shadowRush', 'shadowBurst', 'shadowBlitz', 'shadowBarrage', 'smokeRush', 'smokeBlitz', 'bloodRush', 'bloodBurst', 'bloodBlitz', 'bloodBarrage',
        'ghostlyGrasp', 'skeletalGrasp', 'undeadGrasp', 'demonbane1', 'demonbane2', 'demonbane3', 'corruption1', 'corruption2', 'darkMark', 'darkLure', 'revenantBolt', 'condemn', 'skullBlast', 'bloodBat'],
      poison: ['bind', 'snare', 'entangle', 'smokeRush', 'smokeBurst', 'smokeBlitz', 'smokeBarrage', 'warpedBolt', 'spectralClaws', 'siphonDart', 'earth0', 'earth1'],
      rock: el('earth'),
      magic: [...el('wind'), ...el('earth'), 'magicDart', 'lock', 'crumble', 'warpedBolt', 'water1', 'fire1'],
    };
    return (this._sch = S);
  }
  pick(u, school) {
    const B = this.book(), list = this.schools()[school] || this.schools().magic;
    const n = (this.count.get(u.id) || 0) + 1; this.count.set(u.id, n);
    const mh = u.def.maxHit || 8, tier = mh < 8 ? 0.6 : mh < 12 ? 1.4 : mh < 17 ? 2.2 : mh < 24 ? 3 : 3.6;
    const fit = list.filter((k) => Math.abs(B[k].t - tier) <= 1.3);
    const from = fit.length ? fit : list;
    return B[from[hash(u.id, n) % from.length]];
  }
  /** the pose a unit's model is asked to take for its next cast (read by combatView.unitMotion) */
  pose(m, sp, u) { if (m) m.userData.castAs = { v: sp.cast, leap: sp.leap, la: u.lastAttack }; }

  /**
   * A magic attack. from: the caster's chest; to: the target; rel: ticks until the spell leaves the hand;
   * delay: ticks until it lands. Returns false if the plain missile should be drawn instead.
   */
  attack(e, u, t, from, to, rel, delay) {
    const fx = this.fx, v = this.v;
    if (!fx) return false;
    const q = fx.near(to);
    if (q < 0.2) return false;
    this.q = q;
    const sp = this.pick(u, e.proj);
    const sec = (n) => (n * TICK_MS) / 1000 / v.speed;
    const m = v.models[u.id];
    this.pose(m, sp, u);
    const dir = V(to.x - from.x, 0, to.z - from.z); if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1); dir.normalize();
    const sc = (u.def.model && u.def.model.scale) || 1;
    const hand = V(from.x + dir.x * 0.3 * sc, from.y + 0.15 * sc, from.z + dir.z * 0.3 * sc), feet = V(from.x, from.y - 0.6 * sc, from.z);
    const relS = sec(Math.max(rel, 2)), total = sec(Math.max(delay, rel + 1));
    const c = { hand, feet, to: to.clone(), g: V(to.x, to.y - 0.5, to.z), dir, rel: relS, fly: Math.max(0.15, total - relS), home: V(from.x, from.y + 0.1, from.z) };
    this.aura(sp.aura, hand, feet, sp.col[0], sp.col[1], relS, dir);
    sp.fire(c);
    return true;
  }

  // ---------------------------------------------------------------- the manor's wizards (engine/manor.js)
  /** e: a manorSpell event; from: the caster's chest, or null. Returns false to leave it to the plain rings. */
  manor(e, u, from) {
    const fx = this.fx;
    if (!fx) return false;
    const fl = (x, z) => (fx.floor ? fx.floor(x, z) : 0) + 0.02, at = V(e.x, fl(e.x, e.y), e.y), q = fx.near(at);
    if (q < 0.15) return false;
    this.q = q;
    const r = e.r || 1, h = hash((e.x * 31) | 0, (e.y * 17 + (u ? u.id : 0)) | 0), mid = V(e.x, at.y + 0.7, e.y);
    const m = u && this.v.models[u.id];
    const cast = (v, leap = false) => { if (m && !e.quiet) m.userData.spellCast = { t0: this.v.time, dur: 0.9, v, leap }; };
    const spots = (n, fn) => { for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2 + (h % 7), d = k ? r * 0.6 : 0; this.later(0.25 + k * 0.07, () => fn(V(at.x + Math.cos(a) * d, at.y, at.z + Math.sin(a) * d), k)); } };
    const hand = from ? V(from.x, from.y, from.z) : null, feet = from ? V(from.x, from.y - 0.6, from.z) : null, dir = from ? V(at.x - from.x, 0, at.z - from.z).normalize() : V(0, 0, 1);
    const aura = (kind, c0, c1) => { if (hand && !e.quiet) this.aura(kind, hand, feet, c0, c1, 0.5, dir); };
    switch (e.kind) {
      case 'burst':
        if (e.lore === 'fire') { cast('castSurge', true); aura('surge', 0xff8a1a, 0xffd860); if (h % 3 === 0) spots(3, (p) => this.pillar(p, 0.9, 0xc01808, 0xff8a1a, { h: 3.2, smoke: 2 })); else if (h % 3 === 1) this.later(0.3, () => { this.pillar(at, 1.2, 0xff8a1a, 0xffe060, { smoke: 4 }); this.boom(mid, at, 1.2); }); else this.later(0.3, () => this.solar(mid, at, 1.3)); }
        else { cast('castWave'); aura('wave', 0xffd890, 0xffffff); spots(3, (p) => this.windBurst(V(p.x, p.y + 0.3, p.z), 1)); }
        return true;
      case 'frost': cast('castAncient'); aura('ancient', 0x9fdcff, 0xffffff); spots(Math.min(5, 2 + Math.round(r)), (p, k) => this.ice(p, k ? 0.8 : 1.1, { block: k ? 1 : 1.6, shards: k ? 2 : 5, fall: true })); return true;
      case 'quake': cast('castSurge', true); aura('surge', 0xb08a50, 0x6a4a28); spots(4, (p) => { this.shatter(V(p.x, p.y + 0.3, p.z), p, 1.2); const sh = this.m('shard', 0x6a5238, { add: false, s: [0.4, 0.01, 0.4] }); sh.rotation.set(rnd(0.3), R() * 3, rnd(0.3)); this.put(sh, 1.3, (k, ob) => { ob.scale.y = 1.2 * bell(Math.min(1, k * 1.2)); }, p); }); return true;
      case 'wave': cast('castWave'); aura('wave', 0x3a9aff, 0x9ad0ff); spots(3, (p, k) => (k ? this.splash(V(p.x, p.y + 0.4, p.z), p, 1.2) : this.geyser(p, 1.2))); return true;
      case 'thorns': cast('castChannel'); aura('chest', 0x4af06a, 0x2a9a3a); this.later(0.3, () => this.vines(at, Math.max(1.5, r), 2.6)); if (h % 2) this.later(0.5, () => this.claws(at, 1.2, dir)); return true;
      case 'chain':
        cast('castGod'); aura('god', 0xdfeaff, 0x8ab4ff);
        if (e.chain) e.chain.forEach((p, k) => this.later(0.2 + k * 0.1, () => { const g = V(p[0], fl(p[0], p[1]), p[1]); this.skyBolt(g, 1 - k * 0.12); if (k) this.fx.beam(V(e.chain[k - 1][0], g.y + 0.8, e.chain[k - 1][1]), V(p[0], g.y + 0.8, p[1]), 0xc8d8ff, 0.04, 0.2, 0.3); }));
        return true;
      case 'shadow':
        if (e.lore === 'death') { cast('castAncient'); aura('ancient', 0xff2030, 0x6a0a10); if (h % 3 === 0) spots(3, (p, k) => this.hands(p, 1, ['dead', 'bone', 'ghost'][k])); else this.later(0.3, () => this.blood(mid, at, Math.max(1.2, r * 0.7), from ? V(from.x, from.y, from.z) : null, true)); }
        else if (h % 2) { cast('castAncient'); aura('ancient', 0x8a3aff, 0x1a0a2a); this.later(0.3, () => this.shadowBurst(at, Math.max(1.3, r * 0.75), true)); }
        else { cast('castSurge', true); aura('surge', 0x9a3aff, 0x1a0a2a); this.later(0.3, () => this.pillar(at, 1.1, 0x2a0a4a, 0x9a3aff, { h: 3.6, smoke: 5, dark: true })); }
        return true;
      case 'heal':
        if (m) m.userData.spellCast = { t0: this.v.time, dur: 1.1, v: 'castSummon', leap: false };
        if (e.lore === 'nature') this.cure(at, r); else this.healDome(at, r);
        return true;
      case 'summon': cast('castBook'); aura('book', 0x7a3ad0, 0x2ac0b0); this.vortex(at, Math.max(0.9, r * 0.7)); return true;
      case 'raise': if (m) m.userData.spellCast = { t0: this.v.time, dur: 1.1, v: 'castBook', leap: false }; this.reanimate(at, 0.8, hand); return true;
      default: return false;
    }
  }

  // ---------------------------------------------------------------- healing prayers
  /** one unit mends another (or itself) */
  heal(u, t, pu, pt, top) {
    const fx = this.fx;
    if (!fx || !u || !t) return;
    const q = fx.near(pt);
    if (q < 0.25) return;
    this.q = q;
    const n = (this.count.get(-1 - u.id) || 0) + 1; this.count.set(-1 - u.id, n);
    const h = hash(u.id, n), g = V(pt.x, pt.y, pt.z), m = this.v.models[u.id];
    if (u === t) { if (h % 3 === 0) this.dream(V(pt.x, pt.y + top, pt.z)); else this.cure(g, 0.5, top); return; }
    if (u.def.style !== 'magic' && u.def.style !== 'ranged' && Math.abs(u.x - t.x) <= 1 && Math.abs(u.y - t.y) <= 1) return; // a bandage, not a prayer
    const k = h % 4;
    if (k === 0) { this.healColumn(g, 1); this.e(P.GLOW, V(pu.x, pu.y + top * 0.7, pu.z), 1, 0, 0.6, 0xff9ac8, 0xffffff); }
    else if (k === 1) this.cure(g, 0.6, top);
    else if (k === 2) { if (m) m.userData.spellCast = { t0: this.v.time, dur: 1, v: 'castSummon', leap: false }; this.healDome(V(pu.x, pu.y, pu.z), Math.max(1.6, Math.hypot(pu.x - pt.x, pu.z - pt.z) + 0.6)); }
    else { this.healColumn(g, 0.8, 0x8ff0a0, 0xffffff); this.fly(this.m('orb', 0xffc8e0, { s: 0.07 }), V(pu.x, pu.y + top * 0.7, pu.z), V(pt.x, pt.y + top * 0.6, pt.z), 0.35, { arc: 0.6, trail: this.trailOf(P.MOTE, 30, 0.5, 0xffffff, 0xff9ac8) }); }
  }
}
