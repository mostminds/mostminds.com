// Signature bodies of three of the hidden thrones and last leagues (our own designs).
//
//   Stonehide Tribes of the Shattered Passes
//     bodies.screeRam(def, o)         a bull-sized mountain ram, roped fleece, full-curl banded horns, red hand-prints   'htb.ram'
//          o: { fleece, horn, hide, paint }
//     bodies.boulderHurler(def, o)    a long-armed troll crusted with slate, a boulder on its shoulder, a net of more    'htb.hurler'
//          o: { skin, lichen, rock, cloth, trim }
//     bodies.avalancheElder(def, o)   a troll that is half a hillside: a rock slope, a snowfield, pines on one shoulder   'htb.elder'
//          o: { skin, rock, snow, pine, moss, glow }
//   Saltmere League of the Four Houses
//     bodies.walkingOrrery(def, o)    three nested brass rings round a point of light, on a surveyor's tripod of legs     'htb.orrery'
//          o: { brass, steel, enamel, glow }
//     bodies.craneWalker(def, o)      a timber tread-wheel crane on two baulk legs, an anchor on its hawser, two wrights  'htb.crane'
//          o: { wood, iron, rope, cloth, trim }
//   Umbral Remnant of Vhal-Orrun
//     bodies.legionShade(def, o)      a legionary of smoke: a bronze mask, a wine cloak, sword and shield drawn in light  'htb.shade'
//          o: { shade, mask, cloth, glow }
//     bodies.relicEngine(def, o)      a bronze sarcophagus on six legs carrying an eclipse projector in a gimbal          'htb.relic'
//          o: { bronze, dark, gilt, glow }
//     bodies.hollowImperator(def, o)  empty parade armour twice a man's height, a transverse crest, a broken standard     'htb.imperator'
//          o: { armor, dark, cloth, gilt, glow }
//
// Authoring convention: one rest-pose space (Y up, facing +Z, feet on y = 0, a man stands 1.0 tall before the unit's
// own scale). Every node records the point it pivots about (`o`); finish() moves its pieces into the node's own space.
// The crane's wrights are small figures built by crewman(): the first takes the stock upper-body keys (torso, head,
// arms, forearms) and the second keeps its own lists, which the animator hands to base.upperBody as a sub-rig.
// Rig keys beyond the stock ones:
//   screeRam         body, head, legs[4], shins[4], tail[], ears[2], ropes[]
//   boulderHurler    stock biped keys, rock (the boulder in hand), net (the load on its back), kilt[2]
//   avalancheElder   stock biped keys, pines[], scree[] (loose stones and snow that fall when it strikes), eyes
//   walkingOrrery    body (the cradle), rings[3] (nested), core (the light), legs[3], shins[3], bob (the plumb line), tube
//   craneWalker      body (the wheel-house), legs[2], shins[2], jib, hawser, anchor, wheel, weight, lamp, crew[2], c2torso, c2head, c2arms, c2fore
//   legionShade      stock upper-body keys, cloak[], wisps[], drips[], weapon, shield, mask
//   relicEngine      body, legs[6], shins[6], feet[6], gimbal, disc, corona, hatch, wires
//   hollowImperator  stock biped keys, weapon (the standard), cloak[], crest, motes[]
// Budget (LOD0, 'high'): the ram, orrery and shade stay under 35k triangles, the rest under 60k. Fine detail (rivets,
// ticks, links, twigs) is hard geometry flagged .lod(0) / .lod(1); the hard-surface bodies (orrery, crane, engine)
// go through steepen(), which swaps every sizeable piece for a plain stand-in at distance.
import * as THREE from 'three';
import { S, H } from '../sculpt.js';

const DEG = Math.PI / 180;
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const len3 = (a) => Math.hypot(a[0], a[1], a[2]);
const norm3 = (a) => mul3(a, 1 / (len3(a) || 1e-9));
const flat = (x) => [x].flat(Infinity).filter(Boolean);
const col = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const sideX = (sx) => (p) => [p[0] * sx, p[1], p[2]];

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------- colour ----------
const _c = new THREE.Color(), _c2 = new THREE.Color(), _hsl = { h: 0, s: 0, l: 0 };
function tone(hex, dh = 0, ds = 0, dl = 0) {
  _c.set(hex).getHSL(_hsl, THREE.SRGBColorSpace);
  _c.setHSL(((_hsl.h + dh) % 1 + 1) % 1, clamp(_hsl.s + ds), clamp(_hsl.l + dl), THREE.SRGBColorSpace);
  return _c.getHex();
}
function mix(a, b, t) { return _c.set(a).lerp(_c2.set(b), t).getHex(); }
const mixRgb = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

// ---------- placement ----------
const _m4 = new THREE.Matrix4(), _eu = new THREE.Euler(), _vx = new THREE.Vector3(), _vy = new THREE.Vector3(), _vz = new THREE.Vector3();
function frameEuler(yDir, zHint = [0, 0, 1]) {
  _vy.set(yDir[0], yDir[1], yDir[2]).normalize();
  _vz.set(zHint[0], zHint[1], zHint[2]);
  _vx.crossVectors(_vy, _vz);
  if (_vx.lengthSq() < 1e-8) _vx.crossVectors(_vy, _vz.set(1, 0, 0));
  if (_vx.lengthSq() < 1e-8) _vx.crossVectors(_vy, _vz.set(0, 0, 1));
  _vx.normalize();
  _vz.crossVectors(_vx, _vy);
  _eu.setFromRotationMatrix(_m4.makeBasis(_vx, _vy, _vz), 'XYZ');
  return [_eu.x / DEG, _eu.y / DEG, _eu.z / DEG];
}
/** turn a piece built along +Y so +Y points along yDir (and +Z toward zHint), then move it to origin */
function orient(piece, origin, yDir, zHint) {
  const e = frameEuler(yDir, zHint);
  return piece.rot(e[0], e[1], e[2]).at(origin[0], origin[1], origin[2]);
}
function curve(pts, n) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  const out = [];
  for (let i = 0; i <= n; i++) { const v = c.getPoint(i / n); out.push([v.x, v.y, v.z]); }
  return out;
}

// ---------- nodes ----------
function finish(nodes) {
  const by = new Map(nodes.map((n) => [n.name, n]));
  return nodes.map((n) => {
    const par = n.parent ? by.get(n.parent) : null;
    const pos = n.pos ?? (par ? sub3(n.o, par.o) : n.o);
    const prims = flat(n.prims), hard = flat(n.hard);
    if (n.o[0] || n.o[1] || n.o[2]) { for (const p of prims) p.at(-n.o[0], -n.o[1], -n.o[2]); for (const h of hard) h.at(-n.o[0], -n.o[1], -n.o[2]); }
    const out = { name: n.name, pos, prims, hard };
    for (const k of ['parent', 'rig', 'rot', 'detail', 'minRes']) if (n[k] !== undefined && n[k] !== null) out[k] = n[k];
    return out;
  });
}
/**
 * Steep detail levels for hard-surface bodies: un-flagged hard pieces are sorted by size. Tiny ones stay on the
 * closest level, small ones on the two closest, and the rest hand over to a plain box, drum or ball of the same
 * bounds from level `at` on (those of middling size drop out altogether at the last level).
 */
function steepen(nodes, opt = {}) {
  const tiny = opt.tiny ?? 0.018, small = opt.small ?? 0.04, mid = opt.mid ?? 0.08, at = opt.at ?? 2;
  for (const n of nodes) {
    const hard = flat(n.hard), extra = [];
    for (const h of hard) {
      if (h.maxLod !== 99 || h.minLod || h.span || h.keep) continue;
      const g = h.geo;
      if (!g.boundingSphere) g.computeBoundingSphere();
      const r = g.boundingSphere.radius * h.m.getMaxScaleOnAxis(), tris = (g.index ? g.index.count : g.attributes.position.count) / 3;
      if (r < tiny) { h.lod(0); continue; }
      if (r < small) { h.lod(1); continue; }
      if (tris <= 28) { if (r < mid) h.lod(2); continue; }
      if (!g.boundingBox) g.computeBoundingBox();
      const bb = g.boundingBox, sx = bb.max.x - bb.min.x, sy = bb.max.y - bb.min.y, sz = bb.max.z - bb.min.z, ty = g.type;
      let sg;
      if (ty === 'CylinderGeometry' && g.parameters) sg = new THREE.CylinderGeometry(g.parameters.radiusTop, g.parameters.radiusBottom, sy, 7, 1, !!g.parameters.openEnded);
      else if (ty === 'LatheGeometry' && g.parameters && g.parameters.points && g.parameters.points.length > 2) {
        // the same profile through its widest point, on fewer sides
        const pp = g.parameters.points, wide = pp.reduce((b, p, i) => (p.x > pp[b].x ? i : b), 0);
        sg = new THREE.LatheGeometry([pp[0], ...(wide > 0 && wide < pp.length - 1 ? [pp[wide]] : [pp[Math.floor(pp.length / 2)]]), pp[pp.length - 1]], Math.min(7, g.parameters.segments || 7));
        const f = h.clone();
        f.geo = sg; f.fn = null; f.minLod = at; f.maxLod = r < mid ? Math.max(at, 2) : 99;
        h.maxLod = at - 1;
        extra.push(f);
        continue;
      } else if (ty === 'LatheGeometry' || ty === 'ConeGeometry' || ty === 'CapsuleGeometry') sg = new THREE.CylinderGeometry(ty === 'ConeGeometry' ? 0.001 : sx * 0.4, sx * 0.5, sy, 7);
      else if (ty === 'TorusGeometry') sg = new THREE.CylinderGeometry(sx / 2, sx / 2, sz, 9).rotateX(Math.PI / 2);
      else if (ty === 'SphereGeometry') sg = new THREE.SphereGeometry(sx / 2, 6, 4);
      else if (ty === 'BoxGeometry' || ty === 'RoundedBoxGeometry') sg = new THREE.BoxGeometry(sx, sy, sz);
      else continue;
      sg.translate((bb.max.x + bb.min.x) / 2, (bb.max.y + bb.min.y) / 2, (bb.max.z + bb.min.z) / 2);
      // bevelled boxes hand over a level sooner: a plain box is the same shape without the bevel
      const lv = ty === 'BoxGeometry' || ty === 'RoundedBoxGeometry' ? Math.min(at, opt.boxAt ?? 1) : at;
      const f = h.clone();
      f.geo = sg; f.fn = null; f.minLod = lv; f.maxLod = r < mid ? Math.max(lv, 2) : 99;
      h.maxLod = lv - 1;
      extra.push(f);
    }
    n.hard = [...hard, ...extra];
  }
  return nodes;
}
/** a hard piece steepen() leaves alone (lights, and whatever must read at any distance) */
const keep = (h) => { h.keep = true; return h; };
/** a collector: N(name, parent, pivot, extra) adds and returns a node */
function rigOf() {
  const nodes = [];
  const N = (name, parent, o, extra = {}) => { const n = { name, parent, o, prims: [], hard: [], ...extra }; nodes.push(n); return n; };
  N.nodes = nodes;
  return N;
}

// ---------- crisp pieces ----------
/** a plain twelve-triangle box (H.box is bevelled and costs three hundred) */
const bx = (w, h, d) => H.geo(new THREE.BoxGeometry(w, h, d));
/** a straight spike from base along dir */
const spike = (base, dir, len, r, color, seg = 6) => orient(H.cone(r, len, seg).at(0, len / 2, 0), base, dir).color(color).pbr(0.35, 0);
/** a rod from a to b */
const rod = (a, b, r, color, seg = 7, r2 = r) => orient(H.cyl(r2, r, len3(sub3(b, a)), seg).at(0, len3(sub3(b, a)) / 2, 0), a, sub3(b, a)).color(color);
const rope = (pts, r, color, radial = 5, k = 5) => H.tube(pts, r, Math.max(4, pts.length * k), radial).color(color).pbr(0.9, 0);
/** a chain through pts: links up close, a thin cord from the level after `lodLinks` */
function chain(pts, r, color, lodLinks = 1) {
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += len3(sub3(pts[i], pts[i - 1]));
  const n = Math.max(2, Math.round(L / (r * 2.5))), c = curve(pts, n), out = [];
  for (let i = 0; i < n; i++) {
    const a = c[i], b = c[i + 1], d = sub3(b, a);
    const zh = i % 2 ? (Math.abs(d[1]) > 0.8 * len3(d) ? [1, 0, 0] : [0, 1, 0]) : (Math.abs(d[1]) > 0.8 * len3(d) ? [0, 0, 1] : [1, 0, 0.3]);
    out.push(orient(H.torus(r, r * 0.32, 8, 4).scale(1, 1.5, 1), lerp3(a, b, 0.5), d, zh).color(color).pbr(0.45, 0.85).lod(lodLinks));
  }
  out.push(H.tube(pts, r * 0.55, Math.max(3, pts.length * 3), 4).color(color).pbr(0.5, 0.8).from(lodLinks + 1));
  return out;
}
/** a row of rivets along points */
const rivets = (pts, r, color, lod = 0) => pts.map((p) => H.sphere(r, 6).at(p[0], p[1], p[2]).color(color).pbr(0.4, 0.9).lod(lod));
/** a hanging ward-lamp: a caged light with its hook at `top`, the cage hanging below it. Returns hard pieces. */
function wardLamp(top, s, metal, glow) {
  const [x, y, z] = top, out = [];
  out.push(H.torus(0.012 * s, 0.004 * s, 8, 4).at(x, y - 0.012 * s, z).color(metal).pbr(0.45, 0.9).lod(1));
  out.push(H.cone(0.034 * s, 0.03 * s, 6).at(x, y - 0.035 * s, z).color(metal).pbr(0.45, 0.9));
  out.push(keep(H.sphere(0.024 * s, 8).scale(1, 1.25, 1).at(x, y - 0.078 * s, z).color(glow).glow(1.5).pbr(0.3)));
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.78; out.push(H.cyl(0.0035 * s, 0.0035 * s, 0.06 * s, 4).at(x + Math.cos(a) * 0.028 * s, y - 0.078 * s, z + Math.sin(a) * 0.028 * s).color(metal).pbr(0.45, 0.9).lod(1)); }
  out.push(H.cyl(0.032 * s, 0.022 * s, 0.014 * s, 6).at(x, y - 0.113 * s, z).color(metal).pbr(0.45, 0.9));
  return out;
}
/** a skin between two edge curves A(u), B(u), coloured by colFn(u, v) -> [r,g,b] */
function skin(A, B, nu, nv, colFn, opt = {}) {
  const pos = [], idx = [], cols = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu, v = j / nv, a = A(u), b = B(u), w = opt.warp ? opt.warp(u, v) : null;
    pos.push(lerp(a[0], b[0], v) + (w ? w[0] : 0), lerp(a[1], b[1], v) + (w ? w[1] : 0), lerp(a[2], b[2], v) + (w ? w[2] : 0));
    cols.push(colFn(u, v));
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, b, d, a, d, c); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return H.geo(g).pbr(opt.rough ?? 0.7, 0).shade((x, y, z, nx, ny, nz, i) => cols[i] ?? null);
}
const pathFn = (pts) => { const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]))); return (u) => { const v = c.getPoint(clamp(u)); return [v.x, v.y, v.z]; }; };

// ---------- shared anatomy ----------
/**
 * A two-bone limb as two nodes. pts = [joint, mid, end] already on its side. sk(prim) skins a prim.
 * Returns { up, lo }.
 */
function limb2(N, names, parent, pts, radii, sk, extra = {}) {
  const [J, K, A] = pts;
  const up = N(names[0], parent, J, { rig: extra.rigU, detail: extra.detail ?? 0.8, minRes: extra.minRes });
  const lo = N(names[1], names[0], K, { rig: extra.rigL, detail: extra.detail ?? 0.8, minRes: extra.minRes });
  up.prims.push(sk(S.capsule(J, K, radii[0], radii[1])), sk(S.sphere(radii[1] * 1.05).at(...K).blend(0.02)));
  if (extra.muscle) up.prims.push(sk(S.ellipsoid(radii[0] * extra.muscle, radii[0] * extra.muscle * 1.2, radii[0] * extra.muscle * 1.15).at(...lerp3(J, K, 0.32)).blend(0.04)));
  lo.prims.push(sk(S.sphere(radii[1] * 1.03).at(...K)), sk(S.capsule(K, A, radii[1], radii[2]).blend(0.02)));
  return { up, lo };
}

/**
 * A small figure for crews and courts, about 0.9 * s tall, authored about its own feet and seated on `parent` at `at`
 * turned `yaw` degrees. C: { skin, coat, trim, hat, boot }. opt: { s, seated, hat: 'brim' | 'cap' | 'hood', keys, beard,
 * tool(hand point, side) -> hard pieces for a forearm }. keys: { root, torso, head, arms, fore } rig keys.
 */
function crewman(N, id, parent, at, yaw, C, opt = {}) {
  const s = opt.s ?? 1, K = opt.keys || {}, seated = !!opt.seated, d = opt.detail ?? 0.62;
  const hipY = (seated ? 0.3 : 0.44) * s, shY = hipY + 0.31 * s, headY = shY + 0.125 * s;
  const coat = (q) => q.color(C.coat).pbr(0.75).tint(0.08, 30);
  const par = N.nodes.find((n) => n.name === parent), mr = opt.minRes ?? 18;
  const root = N(id, parent, [0, 0, 0], { pos: par ? sub3(at, par.o) : at, rot: [0, yaw, 0], rig: K.root, detail: d, minRes: mr });
  if (seated) {
    // a lap and the robe falling from the knees
    root.prims.push(coat(S.ellipsoid(0.13 * s, 0.075 * s, 0.14 * s).at(0, hipY, 0.05 * s)), coat(S.box(0.24 * s, 0.3 * s, 0.1 * s, 0.03 * s).at(0, 0.15 * s, 0.17 * s).blend(0.03).bump(0.006 * s, 26 / s, 'fur')));
    root.prims.push(S.ellipsoid(0.1 * s, 0.03 * s, 0.07 * s).at(0, 0.02 * s, 0.22 * s).color(C.boot).pbr(0.6).blend(0.01));
  } else {
    for (const sx of [1, -1]) {
      root.prims.push(S.capsule([0.055 * s * sx, hipY, 0], [0.06 * s * sx, 0.06 * s, 0], 0.05 * s, 0.04 * s).color(C.boot).pbr(0.6));
      root.prims.push(S.ellipsoid(0.042 * s, 0.03 * s, 0.075 * s).at(0.06 * s * sx, 0.028 * s, 0.03 * s).color(C.boot).pbr(0.6).blend(0.015));
    }
    // the coat's skirt, to the knee
    root.prims.push(coat(S.cone(0.13 * s, 0.105 * s, 0.24 * s, 0.03 * s).at(0, hipY - 0.07 * s, 0).blend(0.01).bump(0.005 * s, 24 / s, 'fur')));
  }
  const T = N(`${id}T`, id, [0, hipY, 0], { rig: K.torso, detail: d, minRes: mr });
  T.prims.push(coat(S.ellipsoid(0.115 * s, 0.13 * s, 0.085 * s).at(0, shY - 0.1 * s, 0)), coat(S.ellipsoid(0.105 * s, 0.11 * s, 0.085 * s).at(0, hipY + 0.07 * s, 0).blend(0.05)));
  T.prims.push(...S.mirrorX([coat(S.sphere(0.05 * s).at(0.115 * s, shY - 0.015 * s, 0).blend(0.03))]));
  T.prims.push(S.capsule([0, shY, 0], [0, shY + 0.06 * s, 0.005 * s], 0.04 * s, 0.036 * s).color(C.skin).blend(0.02));
  T.prims.push(S.torus(0.1 * s, 0.014 * s).at(0, hipY + 0.05 * s, 0).color(C.trim).pbr(0.6).paint(0.005, 0.005));
  if (opt.cape) T.prims.push(S.ellipsoid(0.165 * s, 0.05 * s, 0.12 * s).at(0, shY - 0.03 * s, -0.005 * s).color(opt.cape).pbr(0.5).blend(0.012), S.torus(0.05 * s, 0.02 * s).at(0, shY + 0.022 * s, 0).color(opt.cape).pbr(0.5).blend(0.01));
  if (opt.collar) T.prims.push(S.torus(0.05 * s, 0.022 * s).at(0, shY + 0.012 * s, 0).color(C.trim).pbr(0.7).blend(0.008));
  if (opt.stole) T.prims.push(...S.mirrorX([S.box(0.04 * s, 0.26 * s, 0.03 * s, 0.01 * s).at(0.05 * s, shY - 0.13 * s, 0.078 * s).color(C.trim).pbr(0.6).paint(0.005, 0.004)]));
  const Hd = N(`${id}H`, `${id}T`, [0, headY - 0.05 * s, 0], { rig: K.head, detail: d * 1.5, minRes: mr * 1.4 });
  const R = 0.066 * s, hy = headY;
  Hd.prims.push(S.ellipsoid(R * 0.92, R * 1.08, R).at(0, hy, 0).color(C.skin).tint(0.06, 60));
  Hd.prims.push(S.ellipsoid(R * 0.66, R * 0.5, R * 0.6).at(0, hy - R * 0.62, R * 0.26).color(C.skin).blend(0.03));
  Hd.prims.push(S.capsule([0, hy + R * 0.1, R * 0.92], [0, hy - R * 0.22, R * 1.08], R * 0.1, R * 0.15).color(C.skin).blend(0.02));
  Hd.prims.push(...S.mirrorX([S.sphere(R * 0.17).at(R * 0.38, hy + R * 0.12, R * 0.84).color(0x1a1412).cut(0.008)]));
  Hd.prims.push(S.ellipsoid(R * 0.28, R * 0.04, R * 0.08).at(0, hy - R * 0.52, R * 0.82).color(tone(C.skin, 0, 0, -0.2)).paint(0.004));
  if (opt.beard) Hd.prims.push(S.ellipsoid(R * 0.6, R * 0.7, R * 0.45).at(0, hy - R * 0.95, R * 0.42).color(opt.beard).bump(0.004 * s, 60 / s, 'fur').blend(0.015));
  if (opt.hat === 'brim') {
    // an oilskin hat: a low crown and a brim that runs long behind
    Hd.prims.push(S.ellipsoid(R * 1.02, R * 0.72, R * 1.06).at(0, hy + R * 0.52, -R * 0.06).color(C.hat).pbr(0.45).blend(0.008));
    Hd.prims.push(S.ellipsoid(R * 1.45, R * 0.2, R * 1.75).rot(-14, 0, 0).at(0, hy + R * 0.3, -R * 0.3).color(C.hat).pbr(0.45).blend(0.02));
  } else if (opt.hat === 'cap') {
    // a flat-topped judicial cap with a band
    Hd.prims.push(S.cyl(R * 0.98, R * 0.7, R * 0.2).at(0, hy + R * 0.72, -R * 0.04).color(C.hat).pbr(0.7).blend(0.008));
    Hd.prims.push(S.box(R * 2.5, R * 0.14, R * 2.5, R * 0.05).rot(0, 45, 0).at(0, hy + R * 1.12, -R * 0.04).color(C.hat).pbr(0.7).blend(0.004));
    Hd.prims.push(S.torus(R * 0.98, R * 0.09).at(0, hy + R * 0.48, -R * 0.04).color(C.trim).pbr(0.4, 0.8).paint(0.004, 0.004));
  } else {
    Hd.prims.push(S.ellipsoid(R * 1.08, R * 1.12, R * 1.12).at(0, hy + R * 0.16, -R * 0.2).color(C.hat).pbr(0.8).blend(0.01));
  }
  const arms = [];
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', Sh = [0.125 * s * sx, shY - 0.02 * s, 0], El = [0.14 * s * sx, shY - 0.18 * s, 0], Wr = [0.14 * s * sx, shY - 0.33 * s, 0.01 * s];
    const A = N(`${id}A${nm}`, `${id}T`, Sh, { rig: K.arms, detail: d, minRes: mr });
    const F = N(`${id}F${nm}`, `${id}A${nm}`, El, { rig: K.fore, detail: d, minRes: mr });
    A.prims.push(coat(S.capsule(Sh, El, 0.043 * s, 0.037 * s)), coat(S.sphere(0.045 * s).at(...Sh).blend(0.02)));
    F.prims.push(coat(S.capsule(El, Wr, 0.038 * s, 0.034 * s)), coat(S.sphere(0.038 * s).at(...El).blend(0.01)));
    F.prims.push(S.torus(0.034 * s, 0.01 * s).at(...Wr).color(C.trim).pbr(0.6).blend(0.004));
    F.prims.push(S.ellipsoid(0.024 * s, 0.036 * s, 0.03 * s).at(Wr[0], Wr[1] - 0.035 * s, Wr[2]).color(C.skin).blend(0.008));
    if (opt.tool) F.hard.push(opt.tool([Wr[0], Wr[1] - 0.04 * s, Wr[2]], sx));
    arms.push(A, F);
  }
  return { root, torso: T, head: Hd, hipY, shY, headY };
}

// ---------- animation helpers ----------
const sgn = (o, i) => ((o.userData.rest?.[3] ?? (i % 2 ? -1 : 1)) >= 0 ? 1 : -1);
const _ax = new THREE.Vector3(), _q = new THREE.Quaternion();
function settle(inner) { inner.position.set(0, 0, 0); inner.rotation.set(0, 0, 0); }
const _cu = {};
/** the crew's shared upper body: sub-rigs first (each `delay` behind the last), the stock rig last */
function subRigs(rig, n, attack) {
  if (rig._subs) return rig._subs;
  const out = [];
  for (let i = 2; i <= n; i++) {
    const T = rig[`c${i}torso`], Hh = rig[`c${i}head`];
    if (T && T[0]) out.push({ torso: T[0], head: Hh && Hh[0], arms: rig[`c${i}arms`] || [], forearms: rig[`c${i}fore`] || [], attack, cp: rig.cp });
  }
  return (rig._subs = out);
}
function poseCrew(rig, c, base, n, attack, dead) {
  const subs = subRigs(rig, n, attack);
  _cu.t = c.t; _cu.dead = c.dead; _cu.flying = false; _cu.moving = false;
  subs.forEach((sr, i) => {
    _cu.phase = (c.phase || 0) + 1.7 * (i + 1);
    _cu.atk = dead || c.atk < 0 ? -1 : clamp(c.atk * 1.15 - 0.07 * (i + 1));
    base.upperBody(sr, _cu, attack);
    if (base.cur) { base.cur.vr = null; base.cur.v = null; }
  });
  _cu.phase = c.phase || 0; _cu.atk = dead ? -1 : c.atk;
  if (rig.torso && rig.arms) base.upperBody(rig, _cu);
  // a carriage does not sidestep, leap or stagger: the fighting layer's footwork and reactions stay off it
  if (base.cur) base.cur.ub = null;
}

// =====================================================================================
//  COLLARED RIFT-SKITTERER

/** the shared lumbering walk of the two-legged giants: legs, then the stock upper body */
function lumber(rig, inner, c, base, rate, amp, lift) {
  const { R } = base, ph = c.t * rate + (c.phase || 0), k = c.moving && !(c.dead > 0) ? 1 : 0;
  const L = rig.legs || [], Sn = rig.shins || [];
  for (let i = 0; i < 2 && i < L.length; i++) { const sg = i ? -1 : 1; R(L[i], -Math.sin(ph) * sg * amp * k); R(Sn[i], k * (0.1 + Math.max(0, Math.cos(ph) * sg) * amp * 1.5)); }
  _cu.t = c.t * rate / 9.5; _cu.phase = c.phase || 0; _cu.dead = c.dead; _cu.flying = false; _cu.moving = !!k; _cu.atk = c.dead > 0 ? -1 : c.atk;
  base.upperBody(rig, _cu);
  if (base.cur) base.cur.bp = rig;
  inner.position.y = k * Math.abs(Math.sin(ph)) * lift * (inner.scale.y || 1);
  return ph;
}
/** a lump of stone: a faceted ball, squashed, for scree and rubble (hard) */
const stone = (r, color, seed = 1) => { const q = rng(seed * 7919 + 13); return H.geo(new THREE.DodecahedronGeometry(r, 0)).scale(0.8 + q() * 0.5, 0.6 + q() * 0.4, 0.8 + q() * 0.5).rot(q() * 90, q() * 90, q() * 90).color(color).pbr(0.92, 0); };

// =====================================================================================
//  SCREE-RAM
// =====================================================================================
function screeRam(def, o = {}) {
  const FLEECE = col(o.fleece, 0x8a8478), HORN = col(o.horn, 0xd8ccb0), HIDE = col(o.hide, 0x4a4640), PAINT = col(o.paint, 0x8a3a22);
  const DIRT = mix(FLEECE, 0x4a3e30, 0.45), PALE = mix(FLEECE, 0xd8d0c0, 0.4), HOOF = 0x1e1a18, HORN2 = mix(HORN, 0x6a5a40, 0.45);
  const N = rigOf();
  const wool = (q, a = 0.024) => q.color(FLEECE).pbr(1).tint(0.3, 11).bump(a, 13, 'noise');
  const cord = (a, b, r, k) => { const m = [lerp(a[0], b[0], 0.55) * 1.04, lerp(a[1], b[1], 0.55), lerp(a[2], b[2], 0.55) + (k % 2 ? 0.014 : -0.014)]; return S.limb([a, m, b], [r, r * 0.72, r * 0.22]).map((x) => x.color(k % 3 === 0 ? PALE : k % 3 === 1 ? DIRT : FLEECE).pbr(1).tint(0.25, 30).bump(0.006, 70, 'ridges').blend(0.014)); };
  const hide = (q) => q.color(HIDE).pbr(0.7).tint(0.12, 30);
  N('root', null, [0, 0, 0]);
  const B = N('body', 'root', [0, 0.5, 0], { rig: 'body', detail: 0.5 });
  B.prims.push(wool(S.ellipsoid(0.2, 0.2, 0.33).at(0, 0.54, -0.04)));
  B.prims.push(wool(S.ellipsoid(0.215, 0.23, 0.2).at(0, 0.57, 0.16).blend(0.06)));
  B.prims.push(wool(S.ellipsoid(0.2, 0.2, 0.19).at(0, 0.53, -0.25).blend(0.06)));
  // the hump of the withers and the thick short neck
  B.prims.push(wool(S.ellipsoid(0.15, 0.12, 0.16).at(0, 0.72, 0.16).blend(0.07), 0.02));
  B.prims.push(wool(S.capsule([0, 0.62, 0.26], [0, 0.67, 0.42], 0.15, 0.1).blend(0.05)));
  // the fleece hangs in dirty ropes from the flanks, the brisket and the rump
  const q = rng(77);
  for (const sx of [1, -1]) for (let i = 0; i < 11; i++) {
    const z = -0.4 + i * 0.074 + (q() - 0.5) * 0.02, top = 0.45 + q() * 0.07, len = 0.12 + q() * 0.14, x = sx * (0.175 + 0.025 * Math.sin(i * 0.9 + 1));
    B.prims.push(cord([x, top, z], [x * 1.05, top - len, z + (q() - 0.5) * 0.04], 0.024, i));
  }
  for (let i = 0; i < 6; i++) { const x = (i - 2.5) * 0.06; B.prims.push(cord([x, 0.45, 0.3], [x * 1.1, 0.26 + q() * 0.08, 0.315], 0.024, i)); }
  for (let i = 0; i < 5; i++) { const x = (i - 2) * 0.07; B.prims.push(cord([x, 0.46, -0.41], [x * 1.1, 0.27 + q() * 0.08, -0.43], 0.024, i)); }
  B.prims.push(S.ellipsoid(0.13, 0.05, 0.26).at(0, 0.36, -0.04).color(DIRT).pbr(1).bump(0.01, 30, 'fur').blend(0.03));
  // the lower fleece is matted with dirt
  for (const sx of [1, -1]) B.prims.push(S.ellipsoid(0.08, 0.1, 0.4).at(sx * 0.2, 0.42, -0.05).color(DIRT).tint(0.3, 16).paint(0.03), S.ellipsoid(0.1, 0.06, 0.2).at(sx * 0.1, 0.76, 0.05).color(PALE).paint(0.04));
  // a rust-red hand-print daubed on each flank
  for (const sx of [1, -1]) {
    const hx = sx * 0.2, hy = 0.585, hz = -0.12;
    B.prims.push(S.ellipsoid(0.07, 0.04, 0.036).at(hx, hy, hz).color(PAINT).paint(0.004));
    [[-62, 0.05, -0.012], [-24, 0.085, 0.02], [-4, 0.095, 0.03], [15, 0.09, 0.03], [36, 0.07, 0.022]].forEach(([d, L, up]) => {
      const an = d * DEG, cy = hy + up + Math.cos(an) * (0.02 + L / 2), cz = hz + Math.sin(an) * (0.03 + L / 2);
      B.prims.push(S.box(0.16, L, 0.024, 0.01).rot(d, 0, 0).at(hx, cy, cz).color(PAINT).paint(0.003));
    });
  }
  // hanging rope tassels that swing
  [[0.16, 0.44, 0.2], [-0.16, 0.44, 0.2], [0.17, 0.44, -0.3], [-0.17, 0.44, -0.3]].forEach((p, i) => {
    const r = N(`rope${i}`, 'body', p, { rig: 'ropes', detail: 0.7, minRes: 17 });
    r.prims.push(cord(p, [p[0] * 1.08, p[1] - 0.22, p[2]], 0.026, 0));
    r.hard.push(H.sphere(0.014, 6).at(p[0] * 1.08, p[1] - 0.21, p[2]).color(PAINT).pbr(0.8).lod(1));
  });

  // the head: a dark roman-nosed face under the horn bosses
  const Hd = N('head', 'body', [0, 0.66, 0.36], { rig: 'head', detail: 0.85 });
  Hd.prims.push(hide(S.ellipsoid(0.085, 0.09, 0.1).at(0, 0.66, 0.44)));
  Hd.prims.push(hide(S.capsule([0, 0.655, 0.48], [0, 0.545, 0.6], 0.07, 0.048).blend(0.03)));
  Hd.prims.push(hide(S.capsule([0, 0.69, 0.5], [0, 0.6, 0.6], 0.04, 0.03).blend(0.04)));
  Hd.prims.push(hide(S.ellipsoid(0.045, 0.036, 0.04).at(0, 0.525, 0.615).blend(0.02)));
  Hd.prims.push(S.ellipsoid(0.085, 0.06, 0.08).at(0, 0.725, 0.4).color(DIRT).pbr(1).bump(0.008, 30, 'noise').blend(0.03));
  Hd.prims.push(S.ellipsoid(0.04, 0.07, 0.035).at(0, 0.5, 0.52).color(PALE).pbr(1).bump(0.008, 40, 'fur').blend(0.02));
  for (const sx of [1, -1]) {
    Hd.prims.push(S.sphere(0.011).at(sx * 0.022, 0.535, 0.648).color(0x140e0c).cut(0.004));
    Hd.prims.push(S.ellipsoid(0.03, 0.012, 0.03).rot(0, 0, sx * -20).at(sx * 0.066, 0.69, 0.5).color(HIDE).blend(0.012));
    Hd.hard.push(H.sphere(0.017, 10).at(sx * 0.068, 0.668, 0.505).color(0xc89a3a).pbr(0.25).lod(1), H.sphere(0.009, 6).scale(1.9, 0.6, 1).at(sx * 0.079, 0.668, 0.515).color(0x0c0a08).pbr(0.3).lod(1));
    // the horn: a boss on the crown, then a full curl back, down and round past the cheek
    const pts = [], rad = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14, th = (-8 + t * 345) * DEG, rho = 0.14 - 0.04 * t;
      pts.push([sx * (0.06 + 0.25 * Math.pow(t, 0.75)), 0.6 + rho * Math.cos(th), 0.385 - rho * Math.sin(th)]);
      rad.push(lerp(0.058, 0.01, Math.pow(t, 0.9)));
    }
    const Hn = N(`horn${sx > 0 ? 'L' : 'R'}`, 'head', [sx * 0.06, 0.7, 0.38], { detail: 0.9, minRes: 22 });
    Hn.prims.push(S.limb(pts, rad).map((x) => x.color(HORN).pbr(0.55).tint(0.16, 40).blend(0.004)));
    // growth ridges, bands of red paint and old chips
    for (let i = 1; i < 14; i++) for (const f of [0.25, 0.75]) { const c = lerp3(pts[i], pts[i + 1] || pts[i], f), d = sub3(pts[Math.min(14, i + 1)], pts[i - 1]), r = lerp(rad[i], rad[Math.min(14, i + 1)], f); Hn.prims.push(orient(S.torus(r * 1.0, r * 0.2), c, d).color(HORN2).blend(0.006)); }
    for (const k of [4, 7, 10]) Hn.prims.push(S.sphere(rad[k] * 1.5).at(...pts[k]).color(PAINT).paint(0.004));
    for (const k of [2, 5, 8, 11]) Hn.prims.push(S.sphere(rad[k] * 0.55).at(pts[k][0] + sx * rad[k] * 0.9, pts[k][1] + rad[k] * 0.5, pts[k][2]).color(HORN2).cut(0.004));
    const e = N(`ear${sx > 0 ? 'L' : 'R'}`, 'head', [sx * 0.08, 0.64, 0.4], { rig: 'ears', detail: 1.1, minRes: 20 });
    e.prims.push(hide(S.ellipsoid(0.05, 0.014, 0.026).rot(0, sx * 20, sx * -18).at(sx * 0.125, 0.625, 0.39)));
  }
  // a mouth line
  Hd.prims.push(S.box(0.07, 0.006, 0.06, 0.002).rot(40, 0, 0).at(0, 0.513, 0.6).color(0x18100e).paint(0.003, -0.002));

  // the head is carried forward of the fleece so the horns clear the neck
  for (const n of N.nodes) if (n === Hd || n.parent === 'head') { n.o = add3(n.o, [0, 0.025, 0.085]); for (const x of flat([n.prims, n.hard])) x.at(0, 0.025, 0.085); }

  // legs: fleeced to the knee and hock, dark and bare below, cloven hooves
  const legs = [['FL', 1, 0.22, 0], ['FR', -1, 0.22, 0], ['BL', 1, -0.28, 1], ['BR', -1, -0.28, 1]];
  for (const [nm, sx, z, back] of legs) {
    const J = [sx * 0.125, back ? 0.5 : 0.48, z], K = [sx * 0.13, 0.25, z + (back ? -0.07 : 0.025)], A = [sx * 0.13, 0.055, z + (back ? -0.02 : 0)];
    const up = N(`leg${nm}`, 'body', J, { rig: 'legs', detail: 0.52, minRes: 17 }), lo = N(`shin${nm}`, `leg${nm}`, K, { rig: 'shins', detail: 0.52, minRes: 17 });
    up.prims.push(wool(S.capsule(J, lerp3(J, K, 0.75), back ? 0.085 : 0.07, 0.05), 0.01), hide(S.capsule(lerp3(J, K, 0.7), K, 0.04, 0.034).blend(0.02)), hide(S.sphere(0.038).at(...K).blend(0.01)));
    up.prims.push(cord(lerp3(J, K, 0.45), [K[0] * 1.08, K[1] + 0.02, K[2] - 0.03], 0.026, 1));
    lo.prims.push(hide(S.sphere(0.036).at(...K)), hide(S.capsule(K, A, 0.032, 0.026).blend(0.01)), hide(S.ellipsoid(0.034, 0.03, 0.04).at(A[0], A[1], A[2] + 0.008).blend(0.015)));
    for (const dx of [0.017, -0.017]) lo.hard.push(H.cone(0.022, 0.05, 6).scale(0.85, 1, 1.5).rot(0, 0, 180).at(A[0] + dx, 0.025, A[2] + 0.014).color(HOOF).pbr(0.4).lod(1));
    lo.hard.push(H.cyl(0.03, 0.036, 0.05, 6).scale(1, 1, 1.35).at(A[0], 0.025, A[2] + 0.014).color(HOOF).pbr(0.4).from(2));
  }
  const Tl = N('tail', 'body', [0, 0.6, -0.43], { rig: 'tail', detail: 0.7, minRes: 17 });
  Tl.prims.push(wool(S.capsule([0, 0.6, -0.42], [0, 0.5, -0.48], 0.04, 0.022), 0.008));
  return { kind: 'htb.ram', attack: 'bite', nodes: finish(N.nodes) };
}

/**
 * The ram trots on diagonal pairs with its head carried high. Attack: three stiff steps back, the head goes down, and
 * it slams forward with the whole body behind the horns. Death: it drops onto its side.
 */
function ramAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, dead = c.dead > 0;
  const mv = c.moving && !dead ? 1 : 0, a = dead ? -1 : c.atk, de = dead ? smooth(c.dead * 2) : 0;
  settle(inner);
  const g = t * 9 + ph, idle = Math.sin(t * 1.4 + ph);
  const back = a >= 0 ? keys(a, [[0, 0], [0.42, 1], [0.5, 1], [0.62, -0.9], [0.8, -0.3], [1, 0]]) : 0;
  const down = a >= 0 ? keys(a, [[0, 0], [0.3, 0.2], [0.5, 1], [0.66, 0.85], [0.8, -0.3], [1, 0]]) : 0;
  const steps = a >= 0 && a < 0.45 ? Math.sin(a / 0.45 * Math.PI * 3) : 0;
  (rig.legs || []).forEach((l, i) => {
    const diag = i === 0 || i === 3 ? 0 : Math.PI, sw = Math.sin(g + diag), rear = i >= 2;
    const st = steps * (i === 0 || i === 3 ? 1 : -1) * 0.35;
    const push = a >= 0.5 && a < 0.8 ? (rear ? 0.55 : -0.5) * Math.sin((a - 0.5) / 0.3 * Math.PI) : 0;
    R(l, sw * 0.55 * mv + st + push + (rear ? 0.5 : -0.5) * de, 0, sgn(l, i) * 0.25 * de);
    R(rig.shins[i], (rear ? -1 : 1) * Math.max(0, -Math.cos(g + diag)) * 0.7 * mv + Math.max(0, -st) * 0.6 + (rear ? -0.8 : 0.9) * de);
  });
  R(rig.body, 0.03 * Math.sin(g * 2) * mv + 0.13 * down - 0.06 * Math.max(0, -back) + 0.01 * idle, 0, 0.03 * Math.sin(g) * mv);
  R(rig.head, 0.06 * Math.sin(g * 2 + 1) * mv + 0.85 * down + 0.04 * idle + 0.3 * de, dead || a >= 0 || mv ? 0 : Math.sin(t * 0.6 + ph * 2) * 0.2, 0);
  (rig.ears || []).forEach((e, i) => R(e, 0, 0, sgn(e, i) * (0.2 * down + (Math.sin(t * 5 + i * 2 + ph) > 0.93 ? 0.3 : 0))));
  (rig.ropes || []).forEach((r, i) => R(r, (0.3 * Math.sin(g + i) * mv + 0.03 * idle + 0.6 * back * (a > 0.5 ? 1 : 0.2)) * (dead ? 0 : 1), 0, 0.1 * Math.cos(g + i * 2) * mv));
  (rig.tail || []).forEach((tl) => R(tl, 0.2 * mv + (Math.sin(t * 6 + ph) > 0.8 ? 0.3 : 0), Math.sin(t * 7 + ph) * 0.2 * (dead ? 0 : 1)));
  inner.position.y = (0.025 * Math.abs(Math.sin(g)) * mv - 0.03 * down + 0.02 * Math.abs(steps)) * s;
  inner.position.z = -0.3 * back * s;
  base.die(inner, c, true);
  if (dead) inner.position.y += 0.16 * de * s;
}

// =====================================================================================
const ALL = { screeRam };
export const bodies = ALL;
export const animators = { 'htb.ram': ramAnim };
