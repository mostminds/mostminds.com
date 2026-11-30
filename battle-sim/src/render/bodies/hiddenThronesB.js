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
  const B = N('body', 'root', [0, 0.5, 0], { rig: 'body', detail: 0.48 });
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
//  BOULDER-HURLER
// =====================================================================================
/** shared troll pieces. C: { skin, plate, lichen, moss } */
function trollKit(C) {
  const sk = (q) => q.color(C.skin).pbr(0.82).tint(0.16, 12).bump(0.004, 30, 'noise');
  const slab = (w, h, d, rot, at, c = C.plate, k = 0.006) => S.box(w, h, d, Math.min(w, h, d) * 0.28).rot(...rot).at(...at).color(c).pbr(0.92).tint(0.16, 13).bump(Math.min(0.012, Math.min(w, h, d) * 0.14), 22, 'rock').blend(k);
  const crack = (len, rot, at, w = 0.007) => S.box(w, len, 0.09, 0.002).rot(...rot).at(...at).color(C.moss).cut(0.003);
  const lichen = (r, at, c = C.lichen) => [0, 1, 2].map((i) => { const h = Math.sin(at[0] * 91 + at[1] * 57 + at[2] * 33 + i * 2.1); return S.ellipsoid(r * (0.75 - i * 0.14), r * 0.6, r * (0.6 + i * 0.1)).rot(h * 60, h * 90, i * 50).at(at[0] + Math.cos(i * 2.2 + h) * r * 0.6 * (i ? 1 : 0), at[1] + Math.sin(i * 2.9 + h) * r * 0.5 * (i ? 1 : 0), at[2] + h * r * 0.4 * (i ? 1 : 0)).color(mix(c, C.plate, 0.22 + 0.12 * i)).tint(0.35, 70).paint(r * 0.22, 0.002); });
  return { sk, slab, crack, lichen };
}
function boulder(r, at, ROCK, LICHEN, seed = 1) {
  const q = rng(seed * 131 + 7), out = [];
  out.push(S.ellipsoid(r, r * 0.86, r * 0.94).at(...at).color(ROCK).pbr(0.95).tint(0.2, 9).bump(r * 0.1, 1.6 / r, 'rock'));
  for (let i = 0; i < 4; i++) { const d = norm3([q() - 0.5, q() - 0.5, q() - 0.5]); out.push(S.box(r * 1.1, r * 0.9, r * 1.0, r * 0.2).rot(q() * 90, q() * 90, q() * 90).at(at[0] + d[0] * r * 0.38, at[1] + d[1] * r * 0.3, at[2] + d[2] * r * 0.38).color(tone(ROCK, 0, 0, (q() - 0.5) * 0.08)).pbr(0.95).tint(0.2, 9).bump(r * 0.08, 1.6 / r, 'rock').blend(r * 0.08)); }
  for (let i = 0; i < 3; i++) { const d = norm3([q() - 0.5, q() * 0.6 + 0.2, q() - 0.5]); out.push(S.sphere(r * (0.3 + q() * 0.2)).at(at[0] + d[0] * r * 0.85, at[1] + d[1] * r * 0.8, at[2] + d[2] * r * 0.85).color(LICHEN).tint(0.3, 50).paint(r * 0.1, 0.002)); }
  return out;
}
function boulderHurler(def, o = {}) {
  const SKIN = col(o.skin, 0x7a8288), LICHEN = col(o.lichen, 0xb8a03a), ROCK = col(o.rock, 0x6a6a66), CLOTH = col(o.cloth, 0x8a3a22), TRIM = col(o.trim, 0xd8ccb0);
  const PLATE = mix(SKIN, 0x3e4248, 0.62), MOSS = 0x4a5a34, DARK = tone(SKIN, 0, 0, -0.16), ROPE = 0x9a8660, NAIL = 0x2c2a28;
  const { sk, slab, crack, lichen } = trollKit({ skin: SKIN, plate: PLATE, lichen: LICHEN, moss: MOSS });
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const HY = 0.5;
  // legs: bowed, short for the body, slate over the shins and knees
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', J = [sx * 0.125, HY, 0], K = [sx * 0.15, 0.27, 0.035], A = [sx * 0.14, 0.07, 0];
    const { up, lo } = limb2(N, [`leg${nm}`, `shin${nm}`], 'root', [J, K, A], [0.105, 0.075, 0.06], sk, { rigU: 'legs', rigL: 'shins', muscle: 1.1, detail: 0.54, minRes: 11 });
    up.prims.push(slab(0.11, 0.14, 0.05, [8, sx * 12, 0], [K[0] + sx * 0.01, K[1] + 0.13, K[2] + 0.075]));
    lo.prims.push(slab(0.12, 0.09, 0.07, [-10, 0, 0], [K[0], K[1] + 0.01, K[2] + 0.06]), slab(0.1, 0.16, 0.05, [4, sx * 8, 0], [A[0] + sx * 0.004, 0.17, 0.065]), crack(0.12, [0, 0, 24], [A[0], 0.17, 0.09]));
    lo.prims.push(lichen(0.03, [A[0] + sx * 0.03, 0.21, 0.08]));
    // a broad flat foot with three blunt toes
    lo.prims.push(sk(S.ellipsoid(0.085, 0.045, 0.12).at(A[0], 0.04, 0.05).blend(0.03)));
    for (let i = -1; i <= 1; i++) { lo.prims.push(sk(S.ellipsoid(0.03, 0.03, 0.045).at(A[0] + i * 0.05, 0.03, 0.16 - Math.abs(i) * 0.015).blend(0.015))); lo.hard.push(H.sphere(0.02, 6).scale(1, 0.6, 1.2).at(A[0] + i * 0.05, 0.035, 0.197 - Math.abs(i) * 0.015).color(NAIL).pbr(0.5).lod(1)); }
  }
  // the trunk: a barrel belly under a slab of chest and shoulder
  const T = N('torso', 'root', [0, HY, 0], { rig: 'torso', detail: 0.54, minRes: 11 });
  T.prims.push(sk(S.ellipsoid(0.2, 0.13, 0.15).at(0, 0.54, 0)));
  T.prims.push(sk(S.ellipsoid(0.215, 0.19, 0.175).at(0, 0.67, 0.03).blend(0.05)));
  T.prims.push(sk(S.ellipsoid(0.27, 0.19, 0.17).at(0, 0.85, 0.01).blend(0.06)));
  T.prims.push(...S.mirrorX([sk(S.ellipsoid(0.13, 0.11, 0.12).at(0.27, 0.92, 0).blend(0.05)), sk(S.ellipsoid(0.12, 0.09, 0.07).at(0.12, 0.86, 0.13).blend(0.04))]));
  T.prims.push(sk(S.ellipsoid(0.17, 0.12, 0.14).at(0, 0.97, -0.05).blend(0.06)));
  T.prims.push(sk(S.capsule([0, 0.95, 0.02], [0, 1.0, 0.1], 0.085, 0.075).blend(0.04)));
  // the stone rind: slabs over the shoulders and down the spine, cracked, with moss in the cracks
  for (const sx of [1, -1]) {
    T.prims.push(slab(0.2, 0.07, 0.22, [0, sx * 10, sx * -22], [sx * 0.29, 1.005, -0.01]), slab(0.15, 0.06, 0.17, [10, sx * -14, sx * -42], [sx * 0.37, 0.93, 0.01]), slab(0.13, 0.05, 0.14, [-24, sx * 20, sx * -12], [sx * 0.2, 1.03, -0.1]));
    T.prims.push(crack(0.16, [90, sx * 30, 0], [sx * 0.3, 1.04, 0]), lichen(0.035, [sx * 0.33, 1.03, 0.07]), lichen(0.025, [sx * 0.22, 1.06, -0.1], MOSS));
    T.prims.push(slab(0.1, 0.12, 0.05, [-6, sx * 20, sx * 6], [sx * 0.14, 0.72, -0.15]));
  }
  [[1.0, 0.16], [0.86, 0.15], [0.72, 0.13], [0.6, 0.11]].forEach(([y, w], i) => T.prims.push(slab(w, 0.11, 0.07, [-8 + i * 6, 0, i % 2 ? 4 : -4], [0, y, -0.165 + i * 0.012])));
  T.prims.push(lichen(0.04, [0.05, 0.9, -0.2]), lichen(0.03, [-0.06, 0.7, -0.19]), lichen(0.035, [-0.2, 0.8, 0.12]), lichen(0.028, [0.14, 0.62, 0.17], MOSS));
  // a rope belt and a necklace of horn tips
  T.hard.push(H.torus(0.2, 0.016, 20, 6).scale(1, 1, 0.82).rot(90, 0, 0).at(0, 0.565, 0.005).color(ROPE).pbr(0.95), H.torus(0.2, 0.016, 20, 6).scale(1, 1, 0.82).rot(96, 0, 0).at(0, 0.585, 0.005).color(tone(ROPE, 0, 0, -0.08)).pbr(0.95).lod(1));
  T.hard.push(H.sphere(0.03, 8).scale(1, 0.8, 0.7).at(0.05, 0.57, 0.165).color(TRIM).pbr(0.6).lod(1), spike([0.05, 0.56, 0.17], [0.3, -1, 0.2], 0.09, 0.014, ROPE, 5).lod(1));
  for (let i = 0; i < 9; i++) {
    const an = (i - 4) * 0.27, p = [Math.sin(an) * 0.15, 0.93 - Math.cos(an) * 0.045, 0.12 + Math.cos(an) * 0.06];
    T.hard.push(spike(p, [Math.sin(an) * 0.3, -1, 0.25], 0.06 + (i % 2) * 0.02, 0.013, TRIM, 5).lod(1));
  }
  T.hard.push(H.tube([[-0.16, 0.95, 0.06], [-0.1, 0.9, 0.16], [0, 0.885, 0.185], [0.1, 0.9, 0.16], [0.16, 0.95, 0.06]], 0.006, 12, 4).color(ROPE).pbr(0.9).lod(1));
  // the kilt of rust-red hide, in two flaps that swing
  for (const [nm, z, w] of [['F', 0.12, 0.3], ['B', -0.11, 0.34]]) {
    const k = N(`kilt${nm}`, 'root', [0, 0.54, z * 0.8], { rig: 'kilt', detail: 0.6, minRes: 11 });
    k.prims.push(S.box(w, 0.26, 0.035, 0.014).rot(z > 0 ? -8 : 8, 0, 0).at(0, 0.42, z + (z > 0 ? 0.02 : -0.02)).color(CLOTH).pbr(0.9).tint(0.18, 18).bump(0.005, 30, 'fur'));
    k.prims.push(S.box(w * 0.7, 0.2, 0.03, 0.012).rot(z > 0 ? -8 : 8, 0, 0).at(z > 0 ? 0.04 : -0.03, 0.44, z * 1.22).color(tone(CLOTH, 0, -0.05, -0.07)).pbr(0.9).bump(0.005, 30, 'fur').blend(0.004));
    for (let i = 0; i < 5; i++) k.prims.push(S.box(0.05, 0.09, 0.08, 0.004).rot(0, 0, 45).at((i - 2) * w * 0.25, 0.285, z * 1.2).cut(0.004).color(tone(CLOTH, 0, 0, -0.1)));
    k.prims.push(S.box(w * 0.8, 0.012, 0.05, 0.004).at(0, 0.345, z * 1.24).color(tone(CLOTH, 0.02, 0, 0.14)).paint(0.004, 0.002));
  }
  // the head: small, low between the shoulders, with a jaw like a shovel
  const Hd = N('head', 'torso', [0, 0.98, 0.07], { rig: 'head', detail: 1.0, minRes: 16 });
  Hd.prims.push(sk(S.ellipsoid(0.085, 0.085, 0.095).at(0, 1.05, 0.13)));
  Hd.prims.push(sk(S.box(0.19, 0.065, 0.16, 0.028).rot(6, 0, 0).at(0, 0.975, 0.19).blend(0.02)));
  Hd.prims.push(sk(S.ellipsoid(0.07, 0.05, 0.06).at(0, 1.03, 0.2).blend(0.03)));
  Hd.prims.push(sk(S.ellipsoid(0.04, 0.03, 0.035).at(0, 1.035, 0.245).blend(0.02)));
  Hd.prims.push(S.box(0.16, 0.012, 0.12, 0.003).rot(4, 0, 0).at(0, 1.004, 0.22).color(0x1a1614).cut(0.003));
  Hd.prims.push(slab(0.17, 0.05, 0.11, [14, 0, 0], [0, 1.095, 0.17]), slab(0.14, 0.06, 0.13, [-18, 0, 5], [0, 1.115, 0.09]), crack(0.1, [70, 0, 12], [0.02, 1.13, 0.12]), lichen(0.024, [-0.05, 1.12, 0.14]));
  for (const sx of [1, -1]) {
    Hd.prims.push(S.sphere(0.008).at(sx * 0.014, 1.03, 0.275).color(0x141010).cut(0.003));
    Hd.prims.push(sk(S.ellipsoid(0.03, 0.035, 0.014).rot(0, sx * 40, sx * -20).at(sx * 0.095, 1.045, 0.1).blend(0.012)));
    Hd.hard.push(H.sphere(0.013, 8).scale(1.5, 0.55, 1).at(sx * 0.042, 1.06, 0.212).color(0xd8c070).pbr(0.3).glow(0.25).lod(1), H.sphere(0.006, 6).at(sx * 0.044, 1.06, 0.224).color(0x0c0a08).lod(0));
    Hd.hard.push(spike([sx * 0.075, 1.0, 0.25], [sx * 0.1, 1, 0.1], 0.05, 0.014, TRIM, 6).lod(1));
  }
  for (let i = -2; i <= 2; i++) if (i) Hd.hard.push(bx(0.018, 0.02, 0.014).at(i * 0.024, 1.008, 0.262).color(TRIM).pbr(0.5).lod(0));
  // arms: long, heavy in the forearm, three thick fingers
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', Sh = [sx * 0.31, 0.92, 0], El = [sx * 0.37, 0.62, 0.0], Wr = [sx * 0.37, 0.3, 0.03];
    const { up, lo } = limb2(N, [`arm${nm}`, `fore${nm}`], 'torso', [Sh, El, Wr], [0.1, 0.075, 0.07], sk, { rigU: 'arms', rigL: 'forearms', muscle: 1.15, detail: 0.54, minRes: 11 });
    up.prims.push(slab(0.07, 0.15, 0.1, [0, 0, sx * -8], [Sh[0] + sx * 0.085, 0.78, 0]));
    lo.prims.push(sk(S.ellipsoid(0.085, 0.13, 0.085).at(El[0], 0.47, 0.015).blend(0.04)));
    lo.prims.push(slab(0.07, 0.2, 0.11, [0, 0, sx * -4], [El[0] + sx * 0.07, 0.46, 0.015]), slab(0.1, 0.17, 0.06, [-4, 0, 0], [El[0], 0.45, -0.065]), crack(0.14, [0, 90, 20], [El[0] + sx * 0.1, 0.46, 0.01]), lichen(0.03, [El[0] + sx * 0.09, 0.52, 0.04]));
    const hand = N(`hand${nm}`, `fore${nm}`, Wr, { rig: 'hands', detail: 0.8, minRes: 13 });
    hand.prims.push(sk(S.sphere(0.068).at(...Wr)), sk(S.ellipsoid(0.075, 0.07, 0.06).at(Wr[0], 0.235, 0.04).blend(0.03)));
    for (let i = -1; i <= 1; i++) { const b = [Wr[0] + i * 0.045, 0.19, 0.06], e = [Wr[0] + i * 0.048, 0.125, 0.05]; hand.prims.push(sk(S.capsule(b, e, 0.03, 0.026).blend(0.012))); hand.hard.push(H.sphere(0.018, 6).scale(1, 1.1, 0.7).at(e[0], e[1] - 0.012, e[2] + 0.016).color(NAIL).pbr(0.5).lod(1)); }
    hand.prims.push(sk(S.capsule([Wr[0] - sx * 0.06, 0.25, 0.07], [Wr[0] - sx * 0.075, 0.18, 0.1], 0.03, 0.026).blend(0.012)));
  }
  // the boulder it is about to throw, on the right shoulder
  const BC = [-0.33, 1.19, -0.01];
  const Rk = N('rock', 'torso', BC, { rig: 'rock', detail: 0.55, minRes: 11 });
  Rk.prims.push(boulder(0.17, BC, ROCK, LICHEN, 3));
  // a rope net of three more on its back
  const Nt = N('net', 'torso', [0, 0.95, -0.17], { rig: 'net', detail: 0.5, minRes: 11 });
  const load = [[[0.0, 0.66, -0.27], 0.115], [[-0.11, 0.84, -0.275], 0.105], [[0.115, 0.83, -0.27], 0.1]];
  load.forEach(([c, r], i) => {
    Nt.prims.push(boulder(r, c, tone(ROCK, 0, 0, (i - 1) * 0.04), LICHEN, 11 + i));
    for (const [rx, rz] of [[90, 0], [0, 90], [45, 45]]) Nt.hard.push(H.torus(r * 1.0, 0.007, 14, 4).rot(rx, 0, rz).at(...c).color(ROPE).pbr(0.95).lod(rx === 45 ? 1 : 2));
  });
  for (const sx of [1, -1]) Nt.hard.push(H.tube([[sx * 0.1, 0.9, -0.22], [sx * 0.16, 1.02, -0.12], [sx * 0.17, 1.02, 0.06], [sx * 0.13, 0.88, 0.16], [sx * 0.08, 0.6, 0.17]], 0.011, 16, 5).color(ROPE).pbr(0.95));
  Nt.hard.push(H.tube([[-0.16, 0.6, -0.2], [0, 0.56, -0.33], [0.16, 0.6, -0.2]], 0.009, 8, 4).color(ROPE).pbr(0.95).lod(1));
  return { kind: 'htb.hurler', attack: 'slam', nodes: finish(N.nodes) };
}

/**
 * The hurler lumbers with one hand steadying the boulder on its shoulder. Attack: both hands heave the boulder
 * overhead, it steps into the throw and the boulder leaves its hands (the projectile takes over); it then drags the
 * next one out of the net. Death: it pitches forward.
 */
function hurlerAnim(rig, inner, c, base) {
  const { R, P, keys } = base, t = c.t, ph0 = c.phase || 0, dead = c.dead > 0, mv = c.moving && !dead ? 1 : 0, a = dead ? -1 : c.atk;
  settle(inner);
  const ph = lumber(rig, inner, c, base, 5.4, 0.42, 0.03), idle = Math.sin(t * 1.3 + ph0);
  const A = rig.arms || [], F = rig.forearms || [], rock = rig.rock && rig.rock[0];
  if (a >= 0) {
    const up = keys(a, [[0, 0], [0.36, 1], [0.48, 1], [0.6, 0.25], [0.8, 0], [1, 0]]), fw = keys(a, [[0, 0], [0.44, 0], [0.58, 1], [0.8, 0.5], [1, 0]]);
    R(A[1], lerp(-1.75, -3.0, up) * (1 - fw) + fw * -1.15, 0, 0.3 * up); R(F[1], lerp(-1.9, -0.45, Math.max(up, fw)));
    R(A[0], lerp(0, -3.0, up) * (1 - fw) + fw * -1.15, 0, -0.3 * up); R(F[0], lerp(-0.25, -0.45, Math.max(up, fw)));
    if (rig.torso) R(rig.torso, -0.3 * up + 0.5 * fw, 0, 0);
    if (rig.head) R(rig.head, -0.25 * up + 0.1 * fw);
    if (rock) {
      const gone = a > 0.57 && a < 0.86, back = a >= 0.86 ? (a - 0.86) / 0.14 : 1;
      P(rock, 0.33 * Math.max(up, fw), 0.3 * up + 0.05 * fw, 0.05 * up + 0.42 * fw);
      rock.scale.setScalar(gone ? 0.001 : back);
      rock.rotation.x = fw * 1.2;
    }
    inner.position.z = 0.12 * fw * (inner.scale.y || 1);
  } else if (!dead) {
    R(A[1], -1.75 + 0.03 * idle, 0, 0); R(F[1], -1.9);
    if (A[0]) A[0].rotation.x *= 0.7;
    if (rock) { P(rock, 0, 0.012 * Math.abs(Math.sin(ph)) * mv, 0); rock.scale.setScalar(1); rock.rotation.x = 0; }
    if (rig.torso) rig.torso.rotation.z += -0.04 + 0.03 * Math.sin(ph) * mv;
  } else if (rock) { P(rock, -0.1 * smooth(c.dead * 2), -0.5 * smooth(c.dead * 2), 0.35 * smooth(c.dead * 2)); }
  if (rig.net) R(rig.net[0], (0.06 * Math.sin(ph * 2) * mv + 0.015 * idle + (a >= 0 ? 0.2 * Math.sin(a * Math.PI) : 0)) * (dead ? 0 : 1), 0, 0.05 * Math.sin(ph) * mv);
  (rig.kilt || []).forEach((k, i) => R(k, (i ? 1 : -1) * (0.22 * Math.max(0, Math.sin(ph + i * Math.PI)) * mv + 0.02 * idle + (a >= 0 ? 0.15 * Math.sin(a * Math.PI) : 0))));
  base.die(inner, c);
}

// =====================================================================================
//  AVALANCHE ELDER
// =====================================================================================
/** a stunted pine: trunk and tiers of boughs, snow on the top. Returns hard pieces standing at p. */
function pine(p, h, PINE, seed = 1) {
  const q = rng(seed * 53 + 5), out = [], lean = [(q() - 0.5) * 0.25, 1, (q() - 0.5) * 0.25], tiers = 4;
  out.push(orient(H.cyl(h * 0.03, h * 0.06, h, 5).at(0, h / 2, 0), p, lean).color(0x3a2c20).pbr(0.95));
  for (let i = 0; i < tiers; i++) {
    const f = i / tiers, y = h * (0.22 + f * 0.62), r = h * (0.3 - f * 0.2), hh = h * 0.36;
    out.push(orient(H.cone(r, hh, 7).at(0, y + hh / 2, 0), p, lean).color(tone(PINE, 0, 0, (i % 2 ? 0.03 : -0.02))).pbr(0.9).lod(i % 2 ? 2 : 99));
  }
  out.push(orient(H.cone(h * 0.09, h * 0.12, 6).at(0, h * 1.12, 0), p, lean).color(0xf0f0f4).pbr(0.6).lod(1));
  return out;
}
function avalancheElder(def, o = {}) {
  const SKIN = col(o.skin, 0x6a7278), ROCK = col(o.rock, 0x5a5a58), SNOW = col(o.snow, 0xf0f0f4), PINE = col(o.pine, 0x2a4a34), MOSS = col(o.moss, 0xb8a03a), GLOW = col(o.glow, 0x9ad8ff);
  const PLATE = mix(SKIN, ROCK, 0.7), DEEP = tone(ROCK, 0, 0, -0.1), GREEN = 0x4a5a34, PALE = tone(ROCK, 0, -0.02, 0.1);
  const { sk, slab, crack, lichen } = trollKit({ skin: SKIN, plate: PLATE, lichen: MOSS, moss: GREEN });
  const crag = (w, h, d, rot, at, c = ROCK, k = 0.02) => S.box(w, h, d, Math.min(w, h, d) * 0.2).rot(...rot).at(...at).color(c).pbr(0.95).tint(0.2, 7).bump(0.02, 11, 'rock').blend(k);
  const snow = (rx, ry, rz, at, k = 0.012) => S.ellipsoid(rx, ry, rz).at(...at).color(SNOW).pbr(0.55).blend(k);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const HY = 0.5;
  // legs like the piers of a bridge
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', J = [sx * 0.2, HY, 0], K = [sx * 0.23, 0.27, 0.03], A = [sx * 0.23, 0.08, 0];
    const { up, lo } = limb2(N, [`leg${nm}`, `shin${nm}`], 'root', [J, K, A], [0.15, 0.12, 0.115], sk, { rigU: 'legs', rigL: 'shins', detail: 0.43, minRes: 8 });
    up.prims.push(slab(0.16, 0.16, 0.07, [6, sx * 10, 0], [K[0] + sx * 0.01, 0.4, 0.12]));
    lo.prims.push(slab(0.2, 0.1, 0.1, [-8, 0, 0], [K[0], 0.275, 0.1], ROCK), slab(0.17, 0.15, 0.07, [3, 0, 0], [A[0], 0.16, 0.1]), slab(0.1, 0.16, 0.16, [0, 0, 0], [A[0] + sx * 0.1, 0.16, 0]), crack(0.14, [0, 0, 20], [A[0], 0.16, 0.14]));
    lo.prims.push(sk(S.box(0.26, 0.09, 0.3, 0.04).at(A[0], 0.05, 0.05).blend(0.03)));
    for (let i = -1; i <= 1; i++) lo.prims.push(slab(0.07, 0.07, 0.09, [0, i * 10, 0], [A[0] + i * 0.085, 0.04, 0.22 - Math.abs(i) * 0.02], PLATE, 0.012));
    lo.prims.push(lichen(0.04, [A[0] + sx * 0.06, 0.2, 0.1]), lichen(0.03, [A[0] - sx * 0.05, 0.1, 0.13], GREEN));
  }
  // the trunk, bent forward under the slope it carries
  const T = N('torso', 'root', [0, HY, 0], { rig: 'torso', detail: 0.42, minRes: 8 });
  T.prims.push(sk(S.ellipsoid(0.31, 0.17, 0.22).at(0, 0.56, 0)));
  T.prims.push(sk(S.ellipsoid(0.33, 0.24, 0.26).at(0, 0.76, 0.08).blend(0.06)));
  T.prims.push(sk(S.ellipsoid(0.4, 0.22, 0.26).at(0, 0.98, 0.1).blend(0.07)));
  T.prims.push(...S.mirrorX([sk(S.ellipsoid(0.16, 0.14, 0.15).at(0.42, 1.05, 0.06).blend(0.06))]));
  // belly plates like dry-stone walling
  for (let r = 0; r < 3; r++) for (let i = -1; i <= 1; i++) T.prims.push(slab(0.17, 0.085, 0.06, [-4 + r * 6, i * 18, (r + i) % 2 ? 3 : -3], [i * 0.17 + (r % 2 ? 0.05 : -0.03), 0.66 + r * 0.095, 0.3 - Math.abs(i) * 0.05 - r * 0.012], r % 2 ? PLATE : tone(PLATE, 0, 0, -0.04), 0.008));
  // the slope: a ridge of bedded rock from the shoulders up to a peak behind the head
  T.prims.push(crag(0.92, 0.3, 0.5, [-22, 0, 4], [0, 1.1, -0.1]));
  T.prims.push(crag(0.74, 0.3, 0.46, [-28, 8, -5], [0.02, 1.26, -0.17], DEEP));
  T.prims.push(crag(0.5, 0.28, 0.4, [-20, -12, 8], [0.06, 1.4, -0.22]));
  T.prims.push(crag(0.3, 0.26, 0.3, [-14, 24, -10], [0.08, 1.52, -0.25], PALE));
  T.prims.push(crag(0.24, 0.34, 0.22, [12, 30, 16], [-0.3, 1.3, -0.1], DEEP, 0.012), crag(0.18, 0.3, 0.18, [-8, 50, -20], [-0.44, 1.2, -0.04], ROCK, 0.012));
  T.prims.push(crag(0.34, 0.14, 0.34, [-6, 14, 8], [0.4, 1.19, -0.02], PALE, 0.014), crag(0.46, 0.34, 0.2, [14, 0, 5], [-0.04, 0.98, -0.28], ROCK, 0.05), crag(0.36, 0.3, 0.16, [24, 6, -6], [0.05, 0.74, -0.25], PALE, 0.05));
  // bedding planes across the rock
  for (let i = 0; i < 7; i++) T.prims.push(S.box(1.2, 0.012, 0.5, 0.002).rot(-22 + (i % 3) * 3, 0, 4 - (i % 2) * 5).at(0, 1.02 + i * 0.075, -0.2 - i * 0.012).color(tone(ROCK, 0, 0, -0.16)).paint(0.004, -0.004));
  // the snowfield on the crown and drifts on the ledges
  T.prims.push(snow(0.2, 0.07, 0.18, [0.08, 1.64, -0.26]), snow(0.28, 0.07, 0.2, [0.05, 1.54, -0.2], 0.03), snow(0.2, 0.05, 0.15, [-0.1, 1.44, -0.1], 0.03), snow(0.13, 0.04, 0.13, [-0.3, 1.47, -0.1], 0.02), snow(0.12, 0.035, 0.12, [0.42, 1.265, -0.04], 0.02), snow(0.1, 0.03, 0.1, [-0.44, 1.35, -0.05], 0.02));
  T.prims.push(S.ellipsoid(0.34, 0.12, 0.26).at(0.06, 1.56, -0.22).color(SNOW).paint(0.03, 0.006));
  // lichen, moss and scree in the hollows
  [[0.3, 1.12, 0.14, 0.06], [-0.2, 1.16, 0.12, 0.05], [0.2, 1.33, -0.02, 0.05], [-0.36, 1.12, 0.1, 0.045], [0.1, 0.9, -0.4, 0.07], [-0.14, 1.2, -0.36, 0.06], [0.3, 0.8, -0.2, 0.05]].forEach(([x, y, z, r], i) => T.prims.push(lichen(r, [x, y, z], i % 3 === 2 ? GREEN : MOSS)));
  const q = rng(909);
  for (let i = 0; i < 16; i++) { const x = (q() - 0.5) * 0.8, z = -0.02 + q() * 0.14 - Math.abs(x) * 0.1, y = 1.2 + (0.4 - Math.abs(x)) * 0.22 + q() * 0.03; T.hard.push(stone(0.018 + q() * 0.02, tone(ROCK, 0, 0, (q() - 0.5) * 0.14), i).at(x, y, z).lod(1)); }
  // pines rooted on the left shoulder
  [[0.4, 1.25, -0.03, 0.3], [0.5, 1.2, 0.06, 0.2], [0.3, 1.3, -0.14, 0.24], [0.47, 1.21, -0.14, 0.17]].forEach(([x, y, z, h], i) => {
    const pn = N(`pine${i}`, 'torso', [x, y, z], { rig: 'pines' });
    pn.hard.push(pine([x, y, z], h, PINE, i + 1));
  });
  // loose stones and snow that come away when it strikes
  [[-0.25, 1.48, -0.06, 0], [0.2, 1.6, -0.12, 1], [-0.05, 1.35, 0.1, 0], [0.34, 1.3, 0.1, 0], [-0.4, 1.3, 0.06, 1], [0.0, 1.66, -0.2, 1], [-0.16, 1.24, 0.14, 0]].forEach(([x, y, z, sn], i) => {
    const sc = N(`scree${i}`, 'torso', [x, y, z], { rig: 'scree' });
    sc.hard.push(sn ? H.sphere(0.035, 6).scale(1.2, 0.7, 1).at(x, y, z).color(SNOW).pbr(0.6).lod(2) : stone(0.035, tone(ROCK, 0, 0, 0.05), 40 + i).at(x, y, z).lod(2));
  });
  // the head: nearly lost under a brow of stone
  const Hd = N('head', 'torso', [0, 1.0, 0.28], { rig: 'head', detail: 0.8, minRes: 11 });
  Hd.prims.push(sk(S.ellipsoid(0.14, 0.13, 0.14).at(0, 1.03, 0.36)));
  Hd.prims.push(sk(S.box(0.27, 0.085, 0.2, 0.035).rot(8, 0, 0).at(0, 0.925, 0.43).blend(0.03)));
  Hd.prims.push(sk(S.ellipsoid(0.05, 0.05, 0.05).at(0, 0.995, 0.5).blend(0.02)));
  Hd.prims.push(S.box(0.24, 0.014, 0.16, 0.003).rot(6, 0, 0).at(0, 0.965, 0.47).color(0x141210).cut(0.004));
  Hd.prims.push(S.box(0.24, 0.05, 0.06, 0.01).at(0, 1.05, 0.5).color(0x0e0e10).cut(0.012));
  Hd.prims.push(crag(0.36, 0.11, 0.24, [16, 0, 0], [0, 1.125, 0.4], ROCK, 0.008), crag(0.3, 0.1, 0.22, [-8, 6, 4], [0.01, 1.2, 0.3], DEEP, 0.01), snow(0.13, 0.03, 0.09, [0, 1.255, 0.3], 0.015));
  Hd.prims.push(lichen(0.04, [0.12, 1.15, 0.5]), lichen(0.03, [-0.1, 1.12, 0.52], GREEN));
  for (const sx of [1, -1]) Hd.hard.push(keep(H.sphere(0.021, 8).at(sx * 0.062, 1.05, 0.478).color(GLOW).glow(1.8).pbr(0.3)));
  for (let i = -3; i <= 3; i++) Hd.hard.push(bx(0.028, 0.035, 0.03).rot(0, 0, i * 3).at(i * 0.036, 0.985, 0.515 - Math.abs(i) * 0.008).color(tone(ROCK, 0, 0, 0.16)).pbr(0.8).lod(1));
  // a beard of hanging moss
  for (let i = -2; i <= 2; i++) Hd.prims.push(S.capsule([i * 0.05, 0.9, 0.48 - Math.abs(i) * 0.02], [i * 0.055, 0.76 + Math.abs(i) * 0.04, 0.5 - Math.abs(i) * 0.02], 0.03, 0.012).color(i % 2 ? GREEN : mix(MOSS, GREEN, 0.5)).pbr(1).bump(0.008, 40, 'fur').blend(0.015));
  // arms: forearms like buttresses, hands that drag
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', Sh = [sx * 0.45, 1.04, 0.06], El = [sx * 0.57, 0.67, 0.08], Wr = [sx * 0.56, 0.27, 0.2];
    const { up, lo } = limb2(N, [`arm${nm}`, `fore${nm}`], 'torso', [Sh, El, Wr], [0.14, 0.115, 0.13], sk, { rigU: 'arms', rigL: 'forearms', detail: 0.43, minRes: 8 });
    up.prims.push(slab(0.1, 0.2, 0.17, [0, 0, sx * -16], [Sh[0] + sx * 0.14, 0.86, 0.06], ROCK));
    // courses of stone, stepping wider toward the wrist
    for (let i = 0; i < 4; i++) { const f = (i + 0.5) / 4, c = lerp3(El, Wr, f * 0.95 + 0.05), w = 0.25 + i * 0.035; lo.prims.push(slab(w, 0.105, w * 0.95, [-16 + (i % 2) * 5, (i % 2 ? 10 : -8), 0], c, i % 2 ? PLATE : ROCK, 0.01)); }
    lo.prims.push(crack(0.3, [-16, 90, 14], [Wr[0] + sx * 0.14, 0.42, 0.16]), lichen(0.05, [Wr[0] + sx * 0.14, 0.5, 0.14]), lichen(0.04, [Wr[0], 0.38, 0.33], GREEN));
    const hand = N(`hand${nm}`, `fore${nm}`, Wr, { rig: 'hands', detail: 0.45, minRes: 8 });
    hand.prims.push(sk(S.sphere(0.12).at(...Wr)), sk(S.box(0.26, 0.2, 0.24, 0.06).at(Wr[0], 0.14, 0.25).blend(0.03)));
    for (let i = -1; i <= 1; i++) hand.prims.push(slab(0.075, 0.1, 0.12, [0, 0, 0], [Wr[0] + i * 0.085, 0.07, 0.35], PLATE, 0.01));
    hand.prims.push(slab(0.07, 0.09, 0.12, [0, sx * -30, 0], [Wr[0] - sx * 0.15, 0.13, 0.28], PLATE, 0.01));
  }
  return { kind: 'htb.elder', attack: 'slam', nodes: finish(N.nodes) };
}

/**
 * The elder moves like a landslip: a slow tread, the arms hanging so the knuckles trail, the pines stirring. Attack:
 * both arms come up and down together, and snow and scree shake loose from its back and fall. Death: it goes over
 * forward and lies like a hill.
 */
function elderAnim(rig, inner, c, base) {
  const { R, P, keys } = base, t = c.t, ph0 = c.phase || 0, dead = c.dead > 0, mv = c.moving && !dead ? 1 : 0, a = dead ? -1 : c.atk;
  settle(inner);
  const ph = lumber(rig, inner, c, base, 3.4, 0.3, 0.02), idle = Math.sin(t * 0.8 + ph0);
  const A = rig.arms || [], F = rig.forearms || [];
  if (a < 0 && !dead) {
    for (let i = 0; i < 2; i++) { if (A[i]) { A[i].rotation.x *= 0.35; A[i].rotation.x += 0.05 * mv; } if (F[i]) F[i].rotation.x = (F[i].userData.rest ? F[i].userData.rest[0] : 0) - 0.06 - 0.05 * mv; }
    if (rig.torso) { rig.torso.rotation.x += 0.03 * mv + 0.012 * idle; rig.torso.rotation.z += 0.03 * Math.sin(ph) * mv; }
  }
  const hit = a >= 0 ? keys(a, [[0, 0], [0.5, 0], [0.6, 1], [1, 1]]) : 0, fall = a >= 0.56 ? (a - 0.56) / 0.44 : 0;
  const shake = a >= 0.56 && a < 0.8 ? Math.sin(a * 90) * (0.8 - a) * 4 : 0;
  (rig.pines || []).forEach((p, i) => R(p, 0.03 * Math.sin(t * 1.3 + i * 1.7 + ph0) + 0.05 * Math.sin(ph + i) * mv + 0.12 * shake, 0, 0.03 * Math.cos(t * 1.1 + i + ph0) + 0.1 * shake * (i % 2 ? 1 : -1)));
  (rig.scree || []).forEach((s, i) => {
    const f = clamp(fall * (1.25 - i * 0.05)), sg = i % 2 ? 1 : -1;
    P(s, sg * 0.25 * f * (0.5 + (i % 3) * 0.3), -1.25 * f * f + 0.12 * f, (0.2 + 0.1 * (i % 3)) * f);
    s.rotation.set(f * 5 * sg, f * 3, 0);
    s.scale.setScalar(a >= 0 && fall > 0 ? (f > 0.85 ? Math.max(0.001, (1 - f) / 0.15) : 1) : hit > 0 ? 1 : 1);
  });
  if (a >= 0) inner.position.y += 0.012 * shake * (inner.scale.y || 1);
  base.die(inner, c);
}

// =====================================================================================
//  WALKING ORRERY
// =====================================================================================
/** a flat graduated ring in the XY plane about the origin (hard pieces): band, beaded edges, ticks */
function ringBand(Rr, w, th, brass, dark, ticks) {
  const out = [], prof = [[Rr - w / 2, -th / 2], [Rr + w / 2, -th / 2], [Rr + w / 2, th / 2], [Rr - w / 2, th / 2], [Rr - w / 2, -th / 2]];
  out.push(keep(H.lathe(prof, 40).rot(90, 0, 0).color(brass).pbr(0.32, 0.9).lod(1)), keep(H.lathe(prof, 14).rot(90, 0, 0).color(brass).pbr(0.32, 0.9).from(2)));
  for (const sg of [1, -1]) out.push(H.torus(Rr + sg * w / 2, th * 0.38, 40, 5).color(tone(brass, 0, 0, 0.06)).pbr(0.28, 0.9).lod(1));
  for (let i = 0; i < ticks; i++) {
    const an = i / ticks * Math.PI * 2, big = i % 4 === 0;
    for (const sg of [1, -1]) out.push(bx(big ? w * 0.7 : w * 0.4, 0.004, 0.002).rot(0, 0, an / DEG + 90).at(Math.cos(an) * Rr, Math.sin(an) * Rr, sg * (th / 2 + 0.001)).color(dark).pbr(0.5, 0.6).lod(0));
  }
  return out;
}
function walkingOrrery(def, o = {}) {
  const BRASS = col(o.brass, 0xd8b04a), STEEL = col(o.steel, 0xa8b0b8), ENAMEL = col(o.enamel, 0x26264a), GLOW = col(o.glow, 0xb8d0ff);
  const DARK = tone(BRASS, 0, -0.1, -0.3), BRASS2 = tone(BRASS, -0.01, 0.02, -0.1), SILVER = 0xd8dce8;
  const N = rigOf();
  const br = (h, c = BRASS) => h.color(c).pbr(0.32, 0.9), stl = (h) => h.color(STEEL).pbr(0.3, 0.95);
  N('root', null, [0, 0, 0]);
  const C = [0, 0.95, 0], HY = 0.46;
  // the tripod head, the column and the cradle the outer ring turns in
  const B = N('body', 'root', [0, HY, 0], { rig: 'body' });
  B.hard.push(br(H.cyl(0.075, 0.085, 0.035, 14).at(0, HY, 0)), br(H.cyl(0.05, 0.07, 0.03, 12).at(0, HY + 0.03, 0), BRASS2), br(H.lathe([[0.022, 0], [0.03, 0.01], [0.018, 0.03], [0.026, 0.045], [0.02, 0.06]], 10).at(0, HY + 0.04, 0)));
  B.hard.push(keep(br(H.torus(0.455, 0.013, 26, 6, Math.PI).rot(0, 0, 180).at(...C))), br(H.torus(0.455, 0.02, 10, 6, Math.PI * 0.22).rot(0, 0, 250.2).at(...C), BRASS2).lod(1));
  for (const sx of [1, -1]) {
    B.hard.push(stl(H.cyl(0.014, 0.014, 0.075, 8).rot(0, 0, 90).at(sx * 0.432, C[1], 0)), br(H.sphere(0.026, 10).at(sx * 0.462, C[1], 0)), br(H.cyl(0.02, 0.02, 0.012, 8).rot(0, 0, 90).at(sx * 0.492, C[1], 0), DARK).lod(1));
    B.hard.push(br(H.torus(0.455, 0.004, 26, 4, Math.PI * 0.9).rot(0, 0, 189).at(C[0], C[1], sx * 0.014), DARK).lod(0));
  }
  // a level and its thumb-screws on the head
  for (let i = 0; i < 3; i++) { const an = (i / 3 + 0.25) * Math.PI * 2; B.hard.push(br(H.cyl(0.008, 0.008, 0.03, 6).at(Math.cos(an) * 0.062, HY + 0.025, Math.sin(an) * 0.062), DARK).lod(1), br(H.cyl(0.014, 0.014, 0.006, 6).at(Math.cos(an) * 0.062, HY + 0.043, Math.sin(an) * 0.062)).lod(1)); }
  // the light at the centre
  const Co = N('core', 'body', C, { rig: 'core' });
  Co.hard.push(keep(H.sphere(0.05, 14).at(...C).color(mix(GLOW, 0xffffff, 0.35)).glow(1.9).pbr(0.3)));
  for (let i = 0; i < 10; i++) { const d = norm3([Math.sin(i * 2.4) , Math.cos(i * 1.7), Math.sin(i * 3.1 + 1)]); Co.hard.push(spike(add3(C, mul3(d, 0.035)), d, 0.05 + (i % 3) * 0.02, 0.008, GLOW, 4).glow(1.4).lod(1)); }
  // three nested rings, each pivoted in the one outside it
  const rings = [[0.4, 0.034, 0.014, 24, [28, 0, 0]], [0.325, 0.03, 0.012, 20, [0, 58, 0]], [0.255, 0.026, 0.011, 16, [64, 0, 0]]];
  rings.forEach(([Rr, w, th, ticks, rot], i) => {
    const r = N(`ring${i}`, i ? `ring${i - 1}` : 'body', C, { rig: 'rings', rot, pos: i ? [0, 0, 0] : undefined });
    r.hard.push(ringBand(Rr, w, th, i === 1 ? BRASS2 : BRASS, DARK, ticks).map((h) => h.at(...C)));
    // steel pivots to the next ring in
    if (i < 2) { const inner = rings[i + 1][0], ax = i === 0 ? [0, 1, 0] : [1, 0, 0]; for (const sg of [1, -1]) r.hard.push(orient(stl(H.cyl(0.008, 0.008, Rr - inner, 6)).at(0, (Rr + inner) / 2, 0), C, mul3(ax, sg), [0, 0, 1]).lod(1), br(H.sphere(0.016, 8).at(C[0] + ax[0] * sg * Rr, C[1] + ax[1] * sg * Rr, C[2]))); }
    else for (const sg of [1, -1]) r.hard.push(stl(H.cyl(0.004, 0.004, Rr - 0.05, 5)).rot(0, 0, 90).at(C[0] + sg * (Rr + 0.05) / 2, C[1], C[2]).lod(1));
    // enamelled planets riding the ring
    const pl = [[[40, 0.04], [215, 0.026]], [[130, 0.034], [300, 0.02]], [[75, 0.026]]][i];
    for (const [deg, pr] of pl) {
      const an = deg * DEG, pp = [C[0] + Math.cos(an) * Rr, C[1] + Math.sin(an) * Rr, C[2]];
      r.hard.push(keep(H.sphere(pr, 12).at(...pp).color(ENAMEL).pbr(0.18, 0.3)), H.torus(pr * 1.02, pr * 0.1, 14, 4).rot(90, 0, deg).at(...pp).color(SILVER).pbr(0.3, 0.9).lod(1));
      r.hard.push(H.sphere(pr * 0.22, 6).at(pp[0] + pr * 0.5, pp[1] + pr * 0.55, pp[2] + pr * 0.62).color(SILVER).glow(0.5).lod(0), br(H.cyl(pr * 0.5, pr * 0.5, w * 1.2, 8).rot(0, 0, deg + 90).at(...pp), DARK).lod(1));
    }
  });
  // the star-reader's sighting tube on the outer ring
  const r0 = N.nodes.find((n) => n.name === 'ring0'), ty = C[1] + 0.4 + 0.045;
  r0.hard.push(keep(br(H.cyl(0.022, 0.022, 0.3, 10).rot(90, 0, 0).at(0, ty, 0.02))), br(H.cyl(0.03, 0.024, 0.05, 10).rot(90, 0, 0).at(0, ty, 0.19), BRASS2), br(H.cyl(0.014, 0.018, 0.05, 8).rot(90, 0, 0).at(0, ty, -0.15), BRASS2));
  r0.hard.push(H.cyl(0.026, 0.026, 0.004, 10).rot(90, 0, 0).at(0, ty, 0.214).color(GLOW).glow(0.8).pbr(0.1).lod(1));
  for (const z of [-0.07, 0.09]) r0.hard.push(br(H.torus(0.024, 0.006, 10, 4).at(0, ty, z), DARK).lod(1), br(bx(0.012, 0.04, 0.012).at(0, ty - 0.03, z), DARK).lod(1));
  r0.hard.push(br(H.torus(0.03, 0.004, 10, 4, Math.PI).rot(0, 90, 0).at(0, ty + 0.03, 0.06), DARK).lod(0));
  // three jointed legs: the knee stands above the hip, the shin is a split staff with a clamp and a steel shoe
  for (let i = 0; i < 3; i++) {
    const an = (90 + i * 120) * DEG, d = [Math.cos(an), 0, Math.sin(an)], tg = [-d[2], 0, d[0]];
    const J = [d[0] * 0.062, HY - 0.005, d[2] * 0.062], K = [d[0] * 0.23, 0.64, d[2] * 0.23], A = [d[0] * 0.4, 0.05, d[2] * 0.4];
    const up = N(`leg${i}`, 'body', J, { rig: 'legs' }), lo = N(`shin${i}`, `leg${i}`, K, { rig: 'shins' });
    up.hard.push(keep(rod(J, K, 0.013, BRASS, 7, 0.011)), orient(br(H.cyl(0.02, 0.02, 0.03, 8)), J, tg).lod(1), orient(br(H.cyl(0.026, 0.026, 0.024, 10), BRASS2), K, tg), orient(stl(H.cyl(0.008, 0.008, 0.05, 6)), K, tg).lod(1));
    up.hard.push(orient(br(H.cyl(0.017, 0.017, 0.03, 8), DARK).at(0, 0.5 * len3(sub3(K, J)), 0), J, sub3(K, J)).lod(1));
    for (const sg of [1, -1]) lo.hard.push(keep(rod(add3(K, mul3(tg, sg * 0.016)), add3(A, mul3(tg, sg * 0.004)), 0.0075, BRASS, 5).pbr(0.32, 0.9)));
    const M = lerp3(K, A, 0.45);
    lo.hard.push(orient(br(bx(0.05, 0.02, 0.026), DARK), M, sub3(A, K), tg).lod(1), orient(br(H.cyl(0.006, 0.006, 0.04, 5)), add3(M, mul3(d, 0.016)), d).lod(0), orient(br(bx(0.018, 0.02, 0.006)), add3(M, mul3(d, 0.04)), d).lod(0));
    lo.hard.push(keep(orient(stl(H.cone(0.016, 0.07, 6)).rot(180, 0, 0).at(0, -0.02, 0), A, [0, 1, 0])), stl(H.cyl(0.03, 0.036, 0.008, 8).at(A[0], 0.022, A[2])).lod(1), br(H.sphere(0.014, 8).at(...A), BRASS2).lod(1));
    for (const k of [-1, 1]) lo.hard.push(spike(add3(A, [0, -0.02, 0]), [d[0] * 0.6 + tg[0] * k * 0.8, -0.35, d[2] * 0.6 + tg[2] * k * 0.8], 0.04, 0.005, STEEL, 4).lod(1));
  }
  // the plumb line under the head
  const Pb = N('bob', 'body', [0, HY - 0.018, 0], { rig: 'bob' });
  Pb.hard.push(H.cyl(0.0025, 0.0025, 0.24, 4).at(0, HY - 0.14, 0).color(0xe8e0c8).lod(1), br(H.lathe([[0, -0.05], [0.016, -0.01], [0.018, 0], [0.008, 0.012], [0.004, 0.02]], 8).at(0, HY - 0.26, 0)).lod(2));
  return { kind: 'htb.orrery', attack: 'cast', nodes: finish(steepen(N.nodes, { tiny: 0.014, small: 0.03, mid: 0.06, at: 2 })) };
}

/**
 * The orrery picks its way one leg at a time with a precise, bird-like step, the rings turning slowly inside one
 * another. Attack: the rings swing into one plane, the light at the centre swells and discharges. Death: the legs
 * give, it goes over sideways and the light goes out.
 */
function orreryAnim(rig, inner, c, base) {
  const { R, P, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, dead = c.dead > 0;
  const mv = c.moving && !dead ? 1 : 0, a = dead ? -1 : c.atk, de = dead ? smooth(c.dead * 1.6) : 0;
  settle(inner);
  const g = t * 5.2 + ph;
  let lift = 0;
  (rig.legs || []).forEach((l, i) => {
    const an = (90 + i * 120) * DEG, tx = -Math.sin(an), tz = Math.cos(an), p = g + i * Math.PI * 2 / 3;
    const sw = Math.sin(p) * mv, up = Math.max(0, Math.cos(p)) * mv;
    const u = -0.2 * up * up - 0.5 * de + (a >= 0 ? 0.05 * Math.sin(a * Math.PI) : 0);
    R(l, sw * 0.16 + u * tx, 0, u * tz);
    R(rig.shins[i], 0.3 * up * up * tx + 0.5 * de * tx, 0, 0.3 * up * up * tz + 0.5 * de * tz);
    lift += up * up;
  });
  const al = a >= 0 ? keys(a, [[0, 0], [0.34, 1], [0.66, 1], [1, 0]]) : 0, zap = a >= 0 ? keys(a, [[0, 0], [0.3, 0.4], [0.46, 1.6], [0.56, -0.3], [0.7, 0.2], [1, 0]]) : 0;
  const speed = [0.5, -0.8, 1.3];
  (rig.rings || []).forEach((r, i) => {
    const rest = r.userData.rest || [0, 0, 0], ax = i === 1 ? 1 : 0, ang = rest[ax] + (dead ? de * 0.4 * (i + 1) : t * speed[i] + ph * (i + 1));
    const tgt = Math.round(ang / Math.PI) * Math.PI, v = lerp(ang, tgt, smooth(al));
    r.rotation.set(ax === 0 ? v : 0, ax === 1 ? v : 0, 0);
  });
  if (rig.core) rig.core.scale.setScalar(dead ? Math.max(0.05, 1 - de) : 1 + zap + 0.07 * Math.sin(t * 5 + ph));
  if (rig.bob) R(rig.bob[0], (0.2 * Math.sin(g * 0.5) * mv + 0.03 * Math.sin(t * 1.3 + ph)) * (1 - de), 0, 0.14 * Math.cos(g * 0.5) * mv);
  R(rig.body, 0.02 * Math.sin(g * 1.5) * mv - 0.06 * Math.max(0, zap) * 0.4, a >= 0 ? 0 : Math.sin(t * 0.4 + ph) * 0.2 * (1 - mv), 0.015 * Math.cos(g * 1.5) * mv);
  inner.position.y = (0.012 * lift + 0.01 * Math.sin(t * 2 + ph) * (1 - mv) - 0.22 * de - Math.max(0, c.dead - 0.8) * 0.5) * s;
  inner.rotation.z = (Math.sin(ph * 7) > 0 ? 1 : -1) * 1.1 * de;
  inner.rotation.x = -0.25 * de;
}

// =====================================================================================
//  QUAY-CRANE WALKER
// =====================================================================================
function craneWalker(def, o = {}) {
  const WOOD = col(o.wood, 0x5a4632), IRON = col(o.iron, 0x5a6068), ROPE = col(o.rope, 0xc8b88a), CLOTH = col(o.cloth, 0x1e4a4a), TRIM = col(o.trim, 0xd8b04a);
  const WOOD2 = tone(WOOD, 0.01, 0.02, 0.07), WOOD3 = tone(WOOD, 0, -0.03, -0.07), TAR = mix(WOOD, 0x141210, 0.6), STONE = 0x8a8a84, LAMP = 0xffb050;
  const N = rigOf();
  const q = rng(4411);
  const wd = (h, k = 0) => h.color(k === 1 ? WOOD2 : k === 2 ? WOOD3 : WOOD).pbr(0.88, 0), ir = (h) => h.color(IRON).pbr(0.5, 0.85);
  /** a squared timber from a to b */
  const beam = (a, b, w, d = w, k = 0, zh) => orient(wd(bx(w, len3(sub3(b, a)), d), k).at(0, len3(sub3(b, a)) / 2, 0), a, sub3(b, a), zh);
  const baulk = (a, b, w) => orient(S.box(w, len3(sub3(b, a)) + w * 0.3, w, w * 0.12).at(0, len3(sub3(b, a)) / 2, 0), a, sub3(b, a)).color(WOOD).pbr(0.9).tint(0.2, 16).bump(0.006, 34, 'fur');
  const strap = (a, b, f, w) => orient(ir(bx(w * 1.14, 0.03, w * 1.14)).at(0, len3(sub3(b, a)) * f, 0), a, sub3(b, a));
  N('root', null, [0, 0, 0]);
  const HY = 0.66;
  // two splayed legs of baulk timber, iron at the knee, iron-shod
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', J = [sx * 0.33, HY, 0], K = [sx * 0.46, 0.36, 0.06], A = [sx * 0.47, 0.06, 0];
    const up = N(`leg${nm}`, 'root', J, { rig: 'legs', detail: 0.6, minRes: 12 }), lo = N(`shin${nm}`, `leg${nm}`, K, { rig: 'shins', detail: 0.6, minRes: 12 });
    up.prims.push(baulk(J, K, 0.12), S.sphere(0.075).at(...J).color(IRON).pbr(0.5, 0.8));
    up.hard.push(strap(J, K, 0.3, 0.12), strap(J, K, 0.75, 0.12), ir(H.cyl(0.085, 0.085, 0.15, 12).rot(0, 0, 90).at(...K)), ir(H.cyl(0.03, 0.03, 0.19, 8).rot(0, 0, 90).at(...K)).color(tone(IRON, 0, 0, 0.12)).lod(1));
    up.hard.push(rivets([0.25, 0.35, 0.7, 0.8].map((f) => add3(lerp3(J, K, f), [0, 0, 0.066])), 0.011, tone(IRON, 0, 0, 0.14), 0));
    lo.prims.push(baulk(K, A, 0.105));
    lo.hard.push(strap(K, A, 0.35, 0.105), strap(K, A, 0.8, 0.105));
    // the shoe: an iron-bound block with a toe plate and studs
    lo.hard.push(wd(bx(0.2, 0.07, 0.3), 2).at(A[0], 0.05, 0.03), ir(bx(0.215, 0.03, 0.315)).at(A[0], 0.016, 0.03), ir(bx(0.21, 0.075, 0.03)).at(A[0], 0.05, 0.185), ir(bx(0.21, 0.075, 0.03)).at(A[0], 0.05, -0.115).lod(1));
    lo.hard.push(rivets([[-0.07, 0.19], [0.07, 0.19], [-0.07, -0.1], [0.07, -0.1]].map(([x, z]) => [A[0] + x, 0.09, z]), 0.013, tone(IRON, 0, 0, 0.14), 0));
    // a strut from the shin back to the heel
    lo.hard.push(beam(lerp3(K, A, 0.4), [A[0], 0.08, -0.1], 0.04, 0.04, 2).lod(1));
  }
  // the wheel-house: a floor, four posts, top plates and braces, open at the sides so the wheel shows
  const B = N('body', 'root', [0, HY, 0], { rig: 'body', detail: 0.55, minRes: 10 });
  B.hard.push(wd(bx(0.78, 0.07, 0.66), 2).at(0, HY + 0.035, 0), beam([-0.42, HY + 0.02, 0.3], [0.42, HY + 0.02, 0.3], 0.08, 0.08, 0), beam([-0.42, HY + 0.02, -0.3], [0.42, HY + 0.02, -0.3], 0.08, 0.08, 0), ir(bx(0.8, 0.02, 0.04)).at(0, HY + 0.08, 0.315).lod(1));
  for (let i = 0; i < 7; i++) B.hard.push(bx(0.003, 0.004, 0.64).at(-0.33 + i * 0.11, HY + 0.071, 0).color(TAR).lod(0));
  const TOP = 1.27;
  for (const sx of [1, -1]) for (const sz of [1, -1]) {
    B.hard.push(beam([sx * 0.33, HY + 0.07, sz * 0.27], [sx * 0.33, TOP, sz * 0.27], 0.065, 0.065, sz > 0 ? 1 : 0));
    B.hard.push(beam([sx * 0.33, HY + 0.1, sz * 0.27], [sx * 0.33, HY + 0.3, sz * 0.09], 0.04, 0.04, 2).lod(1));
  }
  for (const sx of [1, -1]) B.hard.push(beam([sx * 0.33, TOP, -0.33], [sx * 0.33, TOP, 0.33], 0.07, 0.07, 1), beam([sx * 0.33, 0.98, -0.27], [sx * 0.33, 0.98, 0.27], 0.07, 0.05, 2), ir(H.cyl(0.05, 0.05, 0.03, 10).rot(0, 0, 90).at(sx * 0.37, 0.98, 0)).lod(1));
  for (const sz of [1, -1]) {
    B.hard.push(beam([-0.36, TOP, sz * 0.27], [0.36, TOP, sz * 0.27], 0.07, 0.07, 0));
    // a saltire brace across the front and the back
    B.hard.push(beam([-0.3, HY + 0.09, sz * 0.275], [0.3, TOP - 0.03, sz * 0.275], 0.045, 0.03, 2), beam([0.3, HY + 0.09, sz * 0.285], [-0.3, TOP - 0.03, sz * 0.285], 0.045, 0.03, 1));
    B.hard.push(ir(H.cyl(0.03, 0.03, 0.02, 8).rot(90, 0, 0).at(0, (HY + 0.09 + TOP - 0.03) / 2, sz * 0.3)).lod(1));
  }
  // the brass badge of the house on the front: a ring, a tide-bar and a hook
  B.hard.push(keep(H.cyl(0.07, 0.07, 0.014, 16).rot(90, 0, 0).at(0, TOP, 0.31).color(TRIM).pbr(0.3, 0.9)), H.torus(0.058, 0.008, 16, 5).at(0, TOP, 0.32).color(tone(TRIM, 0, 0, -0.14)).pbr(0.3, 0.9).lod(1), bx(0.09, 0.012, 0.006).at(0, TOP - 0.012, 0.32).color(tone(TRIM, 0, 0, -0.14)).lod(1), H.torus(0.022, 0.006, 8, 4, Math.PI * 1.3).rot(0, 0, 200).at(0, TOP + 0.016, 0.321).color(tone(TRIM, 0, 0, -0.14)).lod(1));
  // the tar-teal tilt over the roof, lashed down
  const RY = 1.47;
  for (const sx of [1, -1]) {
    B.prims.push(S.box(0.47, 0.022, 0.8, 0.008).rot(0, 0, sx * -27).at(sx * 0.2, (RY + TOP) / 2 + 0.03, 0).color(CLOTH).pbr(0.85).tint(0.16, 14).bump(0.006, 16, 'noise').blend(0.01));
    B.prims.push(S.box(0.03, 0.09, 0.8, 0.008).at(sx * 0.405, TOP + 0.0, 0).color(tone(CLOTH, 0, 0, -0.05)).pbr(0.85).bump(0.005, 30, 'ridges').blend(0.012));
    for (const z of [-0.3, 0, 0.3]) B.hard.push(rope([[sx * 0.4, TOP - 0.04, z], [sx * 0.37, TOP - 0.1, z], [sx * 0.34, TOP - 0.13, z]], 0.006, ROPE, 4, 3).lod(1));
    B.prims.push(S.box(0.2, 0.03, 0.1, 0.004).rot(0, 20, sx * -27).at(sx * 0.17, RY - 0.05, 0.12).color(tone(CLOTH, 0.02, -0.05, 0.08)).paint(0.004, 0.002));
  }
  B.hard.push(beam([0, RY + 0.012, -0.42], [0, RY + 0.012, 0.42], 0.035, 0.035, 2));
  // the tread-wheel on its axle, and the drum the hawser winds on
  const WC = [0, 0.98, 0], WR = 0.235;
  B.hard.push(ir(H.cyl(0.028, 0.028, 0.84, 8).rot(0, 0, 90).at(...WC)), H.cyl(0.07, 0.07, 0.09, 12).rot(0, 0, 90).at(0.42, WC[1], 0).color(ROPE).pbr(0.95), ir(H.cyl(0.085, 0.085, 0.012, 12).rot(0, 0, 90).at(0.37, WC[1], 0)), ir(H.cyl(0.085, 0.085, 0.012, 12).rot(0, 0, 90).at(0.47, WC[1], 0)));
  for (let i = 0; i < 4; i++) B.hard.push(H.torus(0.071, 0.008, 12, 4).rot(0, 90, 0).at(0.385 + i * 0.023, WC[1], 0).color(tone(ROPE, 0, 0, -0.08)).pbr(0.95).lod(1));
  const W = N('wheel', 'body', WC, { rig: 'wheel' });
  for (const sx of [1, -1]) {
    W.hard.push(keep(H.torus(WR, 0.016, 28, 5).rot(0, 90, 0).at(sx * 0.15, WC[1], 0).color(WOOD2).pbr(0.88)), H.torus(WR + 0.012, 0.006, 28, 4).rot(0, 90, 0).at(sx * 0.165, WC[1], 0).color(IRON).pbr(0.5, 0.85).lod(1));
    for (let i = 0; i < 6; i++) { const an = i / 6 * Math.PI * 2; W.hard.push(beam([sx * 0.15, WC[1], 0], [sx * 0.15, WC[1] + Math.cos(an) * WR, Math.sin(an) * WR], 0.022, 0.026, i % 2 ? 0 : 2).lod(i % 2 ? 2 : 1)); }
    W.hard.push(wd(H.cyl(0.05, 0.05, 0.03, 10), 2).rot(0, 0, 90).at(sx * 0.15, WC[1], 0));
  }
  for (let i = 0; i < 18; i++) { const an = i / 18 * Math.PI * 2; W.hard.push(wd(bx(0.3, 0.012, 0.045), i % 3).rot(an / DEG, 0, 0).at(0, WC[1] - Math.cos(an) * (WR - 0.004), Math.sin(an) * (WR - 0.004)).lod(i % 2 ? 1 : 2)); }
  // two wrights walk the wheel
  const coat = { skin: 0xd9a77c, coat: 0xd8cfb0, trim: TRIM, hat: tone(CLOTH, 0, 0.05, 0.06), boot: 0x2a2018 };
  crewman(N, 'cw1', 'body', [0.07, WC[1] - WR + 0.012, 0.0], 0, coat, { s: 0.4, hat: 'brim', keys: { root: 'crew', torso: 'torso', head: 'head', arms: 'arms', fore: 'forearms' }, detail: 0.5, minRes: 34 });
  crewman(N, 'cw2', 'body', [-0.075, WC[1] - WR + 0.012, 0.02], 0, { ...coat, coat: 0x9a5a34, hat: 0x2a2622 }, { s: 0.38, beard: 0x5a4030, keys: { root: 'crew', torso: 'c2torso', head: 'c2head', arms: 'c2arms', fore: 'c2fore' }, detail: 0.5, minRes: 34 });
  // the lantern at the front eave
  const Lp = N('lamp', 'body', [0.36, TOP - 0.02, 0.4], { rig: 'lamp' });
  B.hard.push(beam([0.33, TOP, 0.3], [0.36, TOP, 0.41], 0.025, 0.025, 2).lod(1));
  Lp.hard.push(wardLamp([0.36, TOP - 0.02, 0.4], 1.5, IRON, LAMP));
  // the jib: two timbers meeting at the sheave, rungs between, and the short counter-jib with its stays
  const JP = [0, TOP + 0.02, 0.2], TIP = [0, 1.8, 0.86], CJ = [0, 1.43, -0.56];
  const Jb = N('jib', 'body', JP, { rig: 'jib' });
  for (const sx of [1, -1]) {
    Jb.hard.push(keep(beam([sx * 0.13, TOP + 0.02, 0.2], [sx * 0.035, TIP[1], TIP[2]], 0.05, 0.06, sx > 0 ? 1 : 0)));
    Jb.hard.push(rod([sx * 0.035, TIP[1] + 0.03, TIP[2] - 0.02], [sx * 0.025, 1.75, 0.2], 0.007, ROPE, 4).pbr(0.95, 0), rod([sx * 0.025, 1.75, 0.2], [sx * 0.03, CJ[1] + 0.03, CJ[2] + 0.03], 0.007, ROPE, 4).pbr(0.95, 0));
  }
  for (let i = 1; i <= 5; i++) { const f = i / 6, w = lerp(0.13, 0.035, f), c = lerp3([0, TOP + 0.02, 0.2], TIP, f); Jb.hard.push(beam([-w, c[1], c[2]], [w, c[1], c[2]], 0.026, 0.026, 2).lod(i % 2 ? 1 : 2)); }
  Jb.hard.push(keep(beam([0, TOP + 0.03, 0.2], CJ, 0.065, 0.075, 2)), beam([0, TOP + 0.02, 0.2], [0, 1.74, 0.2], 0.05, 0.05, 0), ir(bx(0.3, 0.035, 0.09)).at(0, TOP + 0.03, 0.2), ir(H.cyl(0.055, 0.055, 0.035, 10).rot(0, 0, 90).at(...TIP)), ir(bx(0.09, 0.12, 0.02)).rot(-38, 0, 0).at(0.03, TIP[1], TIP[2]).lod(1), ir(bx(0.09, 0.12, 0.02)).rot(-38, 0, 0).at(-0.03, TIP[1], TIP[2]).lod(1));
  Jb.hard.push(ir(bx(0.08, 0.03, 0.08)).at(...CJ).lod(1), rope([[0.42, WC[1] + 0.07, 0.0], [0.47, 1.3, 0.1], [0.3, 1.56, 0.5], [0.03, TIP[1] + 0.055, TIP[2] - 0.02]], 0.011, ROPE, 5, 4));
  // the stone counterweight on its chain
  const Wt = N('weight', 'jib', CJ, { rig: 'weight', detail: 0.55, minRes: 12 });
  Wt.hard.push(chain([CJ, [CJ[0], CJ[1] - 0.14, CJ[2]]], 0.014, IRON, 1));
  Wt.prims.push(S.box(0.2, 0.2, 0.18, 0.035).at(CJ[0], CJ[1] - 0.25, CJ[2]).color(STONE).pbr(0.95).tint(0.18, 10).bump(0.01, 22, 'rock'));
  Wt.hard.push(ir(bx(0.215, 0.03, 0.195)).at(CJ[0], CJ[1] - 0.25, CJ[2]), ir(bx(0.03, 0.215, 0.195)).at(CJ[0], CJ[1] - 0.25, CJ[2]).lod(1), ir(H.torus(0.02, 0.006, 8, 4).rot(0, 90, 0).at(CJ[0], CJ[1] - 0.14, CJ[2])).lod(1));
  // the hawser, its block, and a ship's anchor for a fist
  const Hw = N('hawser', 'jib', TIP, { rig: 'hawser' });
  const BY = 1.34;
  Hw.hard.push(keep(H.cyl(0.011, 0.011, TIP[1] - BY, 5).at(TIP[0], (TIP[1] + BY) / 2, TIP[2]).color(ROPE).pbr(0.95)));
  Hw.hard.push(wd(bx(0.06, 0.09, 0.05), 2).at(TIP[0], BY - 0.03, TIP[2]), ir(bx(0.066, 0.02, 0.056)).at(TIP[0], BY - 0.03, TIP[2]).lod(1), ir(H.torus(0.022, 0.007, 8, 4).at(TIP[0], BY - 0.095, TIP[2])).lod(1));
  const AY = BY - 0.13, An = N('anchor', 'hawser', [TIP[0], AY, TIP[2]], { rig: 'anchor' });
  const ax = TIP[0], az = TIP[2], CR = AY - 0.5;
  An.hard.push(ir(H.torus(0.035, 0.009, 12, 5).at(ax, AY - 0.03, az)), keep(ir(H.cyl(0.02, 0.026, 0.46, 8).at(ax, AY - 0.28, az))), wd(bx(0.045, 0.045, 0.36), 2).at(ax, AY - 0.1, az), ir(bx(0.052, 0.052, 0.03)).at(ax, AY - 0.1, az + 0.12).lod(1), ir(bx(0.052, 0.052, 0.03)).at(ax, AY - 0.1, az - 0.12).lod(1));
  for (const sx of [1, -1]) {
    const pts = [[ax, CR, az], [ax + sx * 0.09, CR + 0.01, az], [ax + sx * 0.17, CR + 0.07, az], [ax + sx * 0.215, CR + 0.17, az]];
    An.hard.push(keep(ir(H.tube(pts, [0.027, 0.025, 0.022, 0.016], 10, 6))));
    An.hard.push(ir(H.cone(0.06, 0.11, 3)).scale(1, 1, 0.3).rot(0, 0, sx * -18).at(ax + sx * 0.205, CR + 0.19, az));
  }
  An.hard.push(ir(H.sphere(0.034, 8)).at(ax, CR, az), H.torus(0.021, 0.004, 8, 4).rot(90, 0, 0).at(ax, AY - 0.4, az).color(tone(IRON, 0.02, 0.2, 0.05)).lod(0));
  // weed and old tar on the crown
  for (let i = 0; i < 4; i++) An.hard.push(rope([[ax + (i - 1.5) * 0.05, CR + 0.01, az], [ax + (i - 1.5) * 0.06, CR - 0.05 - q() * 0.04, az + 0.01], [ax + (i - 1.5) * 0.065, CR - 0.1 - q() * 0.05, az]], 0.005, 0x3a5a3a, 4, 3).lod(1));
  return { kind: 'htb.crane', attack: 'swing', seated: true, nodes: finish(steepen(N.nodes, { tiny: 0.016, small: 0.035, mid: 0.07, at: 2 })) };
}

/**
 * The crane lurches from leg to leg, the wheel turning under the wrights and the anchor swinging on its hawser.
 * Attack: the whole house slews back, then round, and the anchor flies out on the end of the hawser. Death: a leg
 * gives, the house goes over and the jib comes down.
 */
function craneAnim(rig, inner, c, base) {
  const { R, P, keys } = base, s = inner.scale.y || 1, t = c.t, ph0 = c.phase || 0, dead = c.dead > 0;
  const mv = c.moving && !dead ? 1 : 0, a = dead ? -1 : c.atk, de = dead ? smooth(c.dead * 1.4) : 0;
  settle(inner);
  const ph = t * 4.4 + ph0, sn = Math.sin(ph), idle = Math.sin(t * 1.1 + ph0);
  (rig.legs || []).forEach((l, i) => {
    const sg = i ? -1 : 1;
    R(l, -sn * sg * 0.3 * mv + (i ? 0.5 : -0.2) * de, 0, (i ? -0.5 : 0.1) * de);
    R(rig.shins[i], mv * (0.06 + Math.max(0, Math.cos(ph) * sg) * 0.5) + (i ? -0.9 : 0.3) * de);
  });
  const slew = a >= 0 ? keys(a, [[0, 0], [0.36, -0.85], [0.6, 0.95], [0.82, 0.3], [1, 0]]) : 0;
  const fling = a >= 0 ? keys(a, [[0, 0], [0.36, -0.5], [0.5, 0.6], [0.62, 1], [0.82, 0.2], [1, 0]]) : 0;
  R(rig.body, 0.04 * Math.abs(sn) * mv - 0.05 * Math.max(0, fling), slew, 0.05 * sn * mv);
  if (rig.jib) R(rig.jib[0], 0.03 * Math.cos(ph * 2) * mv + 0.012 * idle - 0.12 * Math.max(0, fling) + 0.75 * de, 0, 0);
  if (rig.hawser) R(rig.hawser[0], (0.16 * Math.cos(ph) * mv + 0.035 * idle - 0.75 * Math.max(0, fling) + 0.25 * Math.max(0, -fling)) * (1 - de) - 0.75 * de, 0, (-0.1 * sn * mv - 0.9 * fling) * (1 - de));
  if (rig.anchor) R(rig.anchor[0], (0.1 * Math.cos(ph + 0.9) * mv - 0.5 * Math.max(0, fling)) * (1 - de), a >= 0 ? fling * 1.2 : 0.25 * Math.sin(t * 0.7 + ph0), -0.3 * fling * (1 - de));
  if (rig.weight) R(rig.weight[0], (0.12 * Math.cos(ph) * mv + 0.03 * idle + 0.1 * fling) * (1 - de) - 0.75 * de, 0, (0.08 * sn * mv + 0.5 * fling) * (1 - de));
  if (rig.lamp) R(rig.lamp[0], (0.2 * Math.cos(ph) * mv + 0.04 * idle) * (1 - de), 0, (0.2 * sn * mv + 0.6 * fling) * (1 - de));
  const turn = dead ? 0 : mv * t * 2.6 + (a >= 0 ? slew * 2.5 : 0);
  if (rig.wheel) R(rig.wheel[0], turn);
  poseCrew(rig, c, base, 2, 'slam', dead);
  // the wrights tread: their arms swing and they bob with the wheel
  const walking = !dead && (mv || a >= 0);
  if (walking && a < 0) {
    const w = t * 7 + ph0;
    [[rig.arms, rig.forearms, 0], [rig.c2arms, rig.c2fore, 2.2]].forEach(([Ar, Fr, off]) => { (Ar || []).forEach((ar, i) => { ar.rotation.x = 0.5 * Math.sin(w + off + i * Math.PI); }); (Fr || []).forEach((f, i) => { f.rotation.x = -0.4 - 0.2 * Math.cos(w + off + i * Math.PI); }); });
  }
  (rig.crew || []).forEach((cr, i) => {
    R(cr, walking ? 0.12 : 0, 0, dead ? (i ? 0.5 : -0.5) * de : 0);
    P(cr, 0, walking ? Math.abs(Math.sin(t * 7 + ph0 + i * 2.2)) * 0.008 : 0, 0);
  });
  inner.position.y = (0.035 * Math.abs(sn) * mv - 0.2 * de - Math.max(0, c.dead - 0.8) * 0.5) * s;
  inner.rotation.z = 0.07 * sn * mv - 1.2 * de;
  inner.rotation.x = -0.12 * de;
}

// =====================================================================================
//  SHADE OF THE LOST LEGION
// =====================================================================================
/**
 * The mask of the Remnant: a smooth full face with no mouth and two narrow eye-slits. Hard pieces about `c`, facing
 * +Z, for a head of radius about `r`. The slits are lit from behind when `glow` is given.
 */
function legionMask(c, r, color, glow, rim) {
  const out = [], verd = mix(color, 0x5aa890, 0.45), dark = tone(color, 0, 0, -0.16);
  out.push(keep(H.sphere(1, 18).scale(r * 0.86, r * 1.16, r * 0.62).at(c[0], c[1], c[2]).color(color).pbr(0.38, 0.85).shade((x, y, z) => { const n = Math.sin(x * 9.1 + y * 5.3) * Math.sin(y * 7.7 + z * 4.1 + x * 3.3); return n > 0.45 ? verd : n < -0.5 ? dark : null; })));
  // the brow line, the ridge of the nose and the edge of the mask
  out.push(H.torus(r * 0.86, r * 0.055, 22, 5).scale(1, 1.16 / 0.86, 1).at(c[0], c[1], c[2] + r * 0.02).color(rim ?? dark).pbr(0.35, 0.9).lod(1));
  out.push(bx(r * 0.09, r * 0.7, r * 0.1).rot(-8, 0, 0).at(c[0], c[1] - r * 0.12, c[2] + r * 0.6).color(color).pbr(0.38, 0.85).lod(1));
  for (const sx of [1, -1]) {
    out.push(H.capsule(r * 0.045, r * 0.6, 6).rot(0, 0, 90 - sx * 5).rot(0, sx * 24, 0).at(c[0] + sx * r * 0.36, c[1] + r * 0.36, c[2] + r * 0.5).color(rim ?? dark).pbr(0.35, 0.9).lod(1));
    out.push(keep(bx(r * 0.42, r * 0.07, r * 0.06).rot(0, sx * 26, sx * -5).at(c[0] + sx * r * 0.37, c[1] + r * 0.2, c[2] + r * 0.535).color(0x06050a).pbr(0.9, 0)));
    if (glow != null) out.push(keep(bx(r * 0.2, r * 0.035, r * 0.06).rot(0, sx * 26, sx * -5).at(c[0] + sx * r * 0.37, c[1] + r * 0.2, c[2] + r * 0.545).color(glow).glow(1.5)));
  }
  return out;
}
/** a line drawn in light through pts */
const lightLine = (pts, r, glow, closed = false) => keep(H.tube(pts, r, Math.max(6, pts.length * 3), 4, closed).color(glow).glow(1.7).pbr(0.3));
function legionShade(def, o = {}) {
  const SHADE = col(o.shade, 0x14101e), MASK = col(o.mask, 0x9ab0a4), CLOTH = col(o.cloth, 0x6a2a4a), GLOW = col(o.glow, 0xffe0a0);
  const DEEP = tone(SHADE, 0, 0, -0.03), HAZE = mix(SHADE, 0x4a3a6a, 0.35), CLOTH1 = tone(CLOTH, 0, 0, -0.05), CLOTH2 = tone(CLOTH, 0, -0.06, -0.13), SEA = 0x9ad8e0;
  const N = rigOf();
  const smoke = (q, k = 0) => q.color(k ? HAZE : SHADE).pbr(1).tint(0.5, 9).bump(0.014, 19, 'noise');
  const wisp = (pts, rad, k = 0) => S.limb(pts, rad).map((x) => smoke(x, k).blend(0.02));
  N('root', null, [0, 0, 0]);
  // the trunk of smoke, thinning to nothing below the knee
  const T = N('torso', 'root', [0, 0.56, 0], { rig: 'torso', detail: 0.58, minRes: 12 });
  T.prims.push(smoke(S.ellipsoid(0.165, 0.15, 0.115).at(0, 0.82, 0)));
  T.prims.push(smoke(S.ellipsoid(0.13, 0.15, 0.1).at(0, 0.64, 0).blend(0.06)));
  T.prims.push(...S.mirrorX([smoke(S.sphere(0.075).at(0.165, 0.9, 0).blend(0.04))]));
  T.prims.push(smoke(S.capsule([0, 0.56, 0], [0, 0.4, -0.03], 0.125, 0.085).blend(0.05)));
  T.prims.push(smoke(S.capsule([0, 0.93, 0], [0, 0.98, 0.005], 0.05, 0.045).blend(0.03), 1));
  // curls of it coming away from the shoulders and the back
  T.prims.push(wisp([[0.17, 0.95, -0.03], [0.24, 1.03, -0.09], [0.22, 1.12, -0.13]], [0.04, 0.024, 0.006], 1), wisp([[-0.15, 0.96, -0.04], [-0.2, 1.06, -0.1], [-0.25, 1.1, -0.08]], [0.04, 0.022, 0.006], 1), wisp([[0.0, 0.9, -0.1], [0.04, 1.0, -0.19], [-0.02, 1.1, -0.22]], [0.045, 0.026, 0.006]));
  [[0.07, 0.03, 0.3, 0], [-0.08, -0.02, -0.25, 1], [0.0, -0.09, 0.1, 0], [0.11, -0.07, -0.4, 1], [-0.1, 0.05, 0.45, 0]].forEach(([x, z, curl, k], i) => {
    const w = N(`wisp${i}`, 'torso', [x, 0.44, z], { rig: 'wisps', detail: 0.56, minRes: 12 });
    w.prims.push(wisp([[x, 0.46, z], [x * 1.3 + curl * 0.05, 0.32, z - 0.03], [x * 1.5 + curl * 0.14, 0.2, z - 0.07], [x * 1.4 + curl * 0.22, 0.1 + i * 0.012, z - 0.13]], [0.07, 0.045, 0.024, 0.005], k));
  });
  // the head: smoke behind a floating mask of verdigris bronze
  const Hd = N('head', 'torso', [0, 0.95, 0], { rig: 'head', detail: 0.75, minRes: 14 });
  const HC = [0, 1.05, 0];
  Hd.prims.push(smoke(S.ellipsoid(0.08, 0.095, 0.085).at(HC[0], HC[1], HC[2] - 0.015)));
  Hd.prims.push(wisp([[0.0, 1.12, -0.04], [0.02, 1.2, -0.1], [-0.03, 1.27, -0.12]], [0.05, 0.026, 0.006], 1), wisp([[-0.05, 1.08, -0.07], [-0.1, 1.14, -0.15], [-0.08, 1.2, -0.2]], [0.04, 0.02, 0.005]));
  const Mk = N('mask', 'head', [0, 1.05, 0.05], { rig: 'mask' });
  Mk.hard.push(legionMask([0, 1.045, 0.045], 0.085, MASK, GLOW));
  // arms of smoke
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', Sh = [sx * 0.185, 0.9, 0], El = [sx * 0.215, 0.68, 0.01], Wr = [sx * 0.215, 0.48, 0.05];
    const A = N(`arm${nm}`, 'torso', Sh, { rig: 'arms', detail: 0.58, minRes: 12 }), F = N(`fore${nm}`, `arm${nm}`, El, { rig: 'forearms', detail: 0.58, minRes: 12 });
    A.prims.push(smoke(S.capsule(Sh, El, 0.058, 0.046)), smoke(S.sphere(0.06).at(...Sh).blend(0.02)));
    F.prims.push(smoke(S.capsule(El, Wr, 0.046, 0.034)), smoke(S.sphere(0.046).at(...El).blend(0.01)), smoke(S.ellipsoid(0.034, 0.045, 0.036).at(Wr[0], Wr[1] - 0.03, Wr[2]).blend(0.02), 1));
    F.prims.push(wisp([lerp3(El, Wr, 0.3), [El[0] + sx * 0.04, El[1] - 0.03, El[2] - 0.08], [El[0] + sx * 0.05, El[1] + 0.03, El[2] - 0.14]], [0.035, 0.02, 0.005], 1));
    const G = [Wr[0], Wr[1] - 0.03, Wr[2] + 0.01];
    if (sx < 0) {
      // the short sword, drawn in light: edges, point, guard, grip and pommel
      const Wp = N('weapon', `fore${nm}`, G, { rig: 'weapon' });
      const d = norm3([0, -0.5, 0.86]), e = [0, 0.86, 0.5], at = (u, v) => [G[0], G[1] + d[1] * u + e[1] * v, G[2] + d[2] * u + e[2] * v];
      Wp.hard.push(lightLine([at(0.05, -0.024), at(0.3, -0.028), at(0.41, 0), at(0.3, 0.028), at(0.05, 0.024)], 0.0055, GLOW));
      Wp.hard.push(lightLine([at(0.05, -0.062), at(0.05, 0.062)], 0.0065, GLOW), lightLine([at(0.05, 0), at(0.36, 0)], 0.003, GLOW).lod(1), lightLine([at(0.045, 0), at(-0.055, 0)], 0.0075, GLOW));
      Wp.hard.push(keep(orient(H.torus(0.016, 0.0055, 10, 4), at(-0.072, 0), [1, 0, 0]).color(GLOW).glow(1.7)));
    } else {
      // the shield, drawn in light: a tall curved board, its boss an eclipse
      const Sd = N('shield', `fore${nm}`, G, { rig: 'shield' });
      const sc = [G[0] + 0.03, G[1] + 0.12, G[2] + 0.11], w = 0.15, h = 0.24, cz = (x) => -x * x * 3.2;
      const loop = [];
      for (let i = 0; i < 20; i++) { const an = i / 20 * Math.PI * 2, cx = Math.cos(an), sy = Math.sin(an), k = Math.pow(Math.abs(cx), 0.4) * Math.sign(cx), m = Math.pow(Math.abs(sy), 0.4) * Math.sign(sy); loop.push([sc[0] + k * w, sc[1] + m * h, sc[2] + cz(k * w)]); }
      Sd.hard.push(lightLine(loop, 0.0055, GLOW, true));
      Sd.hard.push(keep(H.torus(0.05, 0.005, 16, 4).at(sc[0], sc[1], sc[2] + 0.004).color(GLOW).glow(1.7)), H.cyl(0.046, 0.046, 0.004, 14).rot(90, 0, 0).at(sc[0], sc[1], sc[2]).color(DEEP).pbr(1).lod(1));
      for (let i = 0; i < 8; i++) { const an = i / 8 * Math.PI * 2; Sd.hard.push(lightLine([[sc[0] + Math.cos(an) * 0.062, sc[1] + Math.sin(an) * 0.062, sc[2] + cz(Math.cos(an) * 0.062)], [sc[0] + Math.cos(an) * 0.095, sc[1] + Math.sin(an) * 0.095, sc[2] + cz(Math.cos(an) * 0.095)]], 0.0035, GLOW).lod(1)); }
      Sd.hard.push(lightLine([[sc[0] - w * 0.92, sc[1] + h * 0.72, sc[2] + cz(w * 0.92)], [sc[0], sc[1] + h * 0.72, sc[2]], [sc[0] + w * 0.92, sc[1] + h * 0.72, sc[2] + cz(w * 0.92)]], 0.003, GLOW).lod(1), lightLine([[sc[0] - w * 0.92, sc[1] - h * 0.72, sc[2] + cz(w * 0.92)], [sc[0], sc[1] - h * 0.72, sc[2]], [sc[0] + w * 0.92, sc[1] - h * 0.72, sc[2] + cz(w * 0.92)]], 0.003, GLOW).lod(1));
    }
  }
  // the cloak: wine wool gone to tatters, clasped at one shoulder
  const cl = (q, k = 0) => q.color(k ? CLOTH2 : CLOTH1).pbr(0.92).tint(0.2, 16).bump(0.004, 40, 'weave');
  const C0 = N('cloak0', 'torso', [0, 0.95, -0.07], { rig: 'cloak', detail: 0.58, minRes: 12 }), C1 = N('cloak1', 'cloak0', [0, 0.62, -0.15], { rig: 'cloak', detail: 0.58, minRes: 12 });
  C0.prims.push(cl(S.ellipsoid(0.19, 0.028, 0.115).at(0, 0.962, -0.03)), cl(S.ellipsoid(0.08, 0.03, 0.085).rot(0, 0, -20).at(0.185, 0.945, -0.01).blend(0.02)), cl(S.ellipsoid(0.08, 0.03, 0.085).rot(0, 0, 20).at(-0.185, 0.945, -0.01).blend(0.02)));
  C0.prims.push(cl(S.box(0.38, 0.36, 0.028, 0.012).rot(10, 0, 0).at(0, 0.79, -0.125).blend(0.02)));
  for (let i = -2; i <= 2; i++) C0.prims.push(cl(S.capsule([i * 0.075, 0.93, -0.1], [i * 0.085, 0.63, -0.16], 0.028, 0.03).blend(0.022), i % 2 ? 1 : 0));
  C0.prims.push(cl(S.capsule([0.15, 0.95, 0.075], [-0.14, 0.955, 0.06], 0.017, 0.015).blend(0.012), 1));
  C0.hard.push(H.cyl(0.03, 0.03, 0.012, 12).rot(90, 0, 0).at(0.15, 0.945, 0.105).color(MASK).pbr(0.35, 0.85), H.cyl(0.018, 0.018, 0.014, 10).rot(90, 0, 0).at(0.15, 0.945, 0.107).color(0x0a080e).lod(1));
  C1.prims.push(cl(S.box(0.42, 0.4, 0.026, 0.012).rot(8, 0, 0).at(0, 0.44, -0.185)));
  for (let i = -2; i <= 2; i++) C1.prims.push(cl(S.capsule([i * 0.085, 0.63, -0.16], [i * 0.1, 0.3, -0.21], 0.03, 0.024).blend(0.022), i % 2 ? 1 : 0));
  // the hem is torn into points and holed
  for (let i = 0; i < 6; i++) C1.prims.push(S.box(0.085, 0.14, 0.12, 0.003).rot(0, 0, 45 + (i % 2) * 8).at(-0.21 + i * 0.086 + (i % 3) * 0.008, 0.235 + (i % 2) * 0.03, -0.2).cut(0.004).color(CLOTH2));
  C1.prims.push(S.sphere(0.035).at(0.11, 0.42, -0.2).cut(0.004).color(CLOTH2), S.ellipsoid(0.025, 0.05, 0.05).at(-0.13, 0.5, -0.19).cut(0.004).color(CLOTH2), S.box(0.05, 0.2, 0.1, 0.002).rot(0, 0, 12).at(-0.215, 0.36, -0.2).cut(0.004).color(CLOTH2));
  // sea-water drips from the hem and is gone before it lands
  [[-0.15, -0.2], [-0.04, -0.215], [0.08, -0.21], [0.17, -0.2]].forEach(([x, z], i) => {
    const d = N(`drip${i}`, 'cloak1', [x, 0.3, z], { rig: 'drips' });
    d.hard.push(H.sphere(0.011, 6).scale(1, 1.8, 1).at(x, 0.29, z).color(SEA).glow(0.5).pbr(0.1).lod(1));
  });
  return { kind: 'htb.shade', attack: 'thrust', nodes: finish(N.nodes) };
}

/**
 * The shade drifts, its smoke curling and the cloak hanging heavy with water. Attack: the stock thrust, with the
 * outlined sword. Death: the smoke pours down and spreads, and the mask falls through it.
 */
function shadeAnim(rig, inner, c, base) {
  const { R, P } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, dead = c.dead > 0;
  const mv = c.moving && !dead ? 1 : 0, de = dead ? smooth(c.dead * 1.5) : 0;
  settle(inner);
  _cu.t = t * 0.5; _cu.phase = ph; _cu.dead = c.dead; _cu.flying = false; _cu.moving = false; _cu.atk = dead ? -1 : c.atk;
  base.upperBody(rig, _cu);
  if (rig.torso) { rig.torso.rotation.x += 0.16 * mv; rig.torso.scale.set(1 + 0.5 * de, 1 - 0.8 * de, 1 + 0.5 * de); }
  const A = rig.arms || [], F = rig.forearms || [];
  if (c.atk < 0 && !dead) {
    // shield forward, sword low and ready
    if (A[0]) { A[0].rotation.x = -0.45 + 0.04 * Math.sin(t * 1.3 + ph); A[0].rotation.z = (A[0].userData.rest ? A[0].userData.rest[2] : 0) - 0.1; } if (F[0]) F[0].rotation.x = -0.9;
    if (A[1]) A[1].rotation.x = 0.15 + 0.05 * Math.sin(t * 1.1 + ph); if (F[1]) F[1].rotation.x = -0.35;
  }
  // the shield is carried upright whatever the arm does
  if (rig.shield && rig.shield[0]) rig.shield[0].rotation.x = dead ? 0 : -0.9 * ((A[0] ? A[0].rotation.x : 0) + (F[0] ? F[0].rotation.x : 0) + (rig.torso ? rig.torso.rotation.x : 0));
  (rig.wisps || []).forEach((w, i) => R(w, 0.3 * mv + 0.12 * Math.sin(t * 1.7 + i * 1.9 + ph), 0.3 * Math.sin(t * 0.9 + i * 2.3 + ph), 0.14 * Math.cos(t * 1.3 + i * 1.3 + ph)));
  (rig.cloak || []).forEach((cl, i) => R(cl, (0.14 + 0.1 * i) * mv + 0.04 * Math.sin(t * 1.5 + ph - i * 0.9) + (c.atk >= 0 ? 0.15 * Math.sin(c.atk * Math.PI) : 0), 0, 0.03 * Math.sin(t * 1.1 + ph + i)));
  (rig.drips || []).forEach((d, i) => { const f = ((t * 0.55 + i * 0.37 + ph * 0.1) % 1 + 1) % 1; P(d, 0, -0.26 * f * f, 0); d.scale.setScalar(dead ? 0.001 : f < 0.12 ? f / 0.12 : Math.max(0.001, 1 - f * f)); });
  if (rig.mask) { P(rig.mask[0], 0, 0.004 * Math.sin(t * 2.3 + ph) - 0.2 * de, 0.004 * Math.cos(t * 1.7 + ph) + 0.1 * de); R(rig.mask[0], 0.5 * de, 0, 0.6 * de); }
  inner.position.y = (0.03 * Math.sin(t * 1.6 + ph) - 0.3 * de - Math.max(0, c.dead - 0.8) * 0.5) * s;
  inner.rotation.x = -0.1 * de;
}

// =====================================================================================
//  RELIC-ENGINE
// =====================================================================================
function relicEngine(def, o = {}) {
  const BRONZE = col(o.bronze, 0x4a6a62), DARK = col(o.dark, 0x1e1a2e), GILT = col(o.gilt, 0xe8c86a), GLOW = col(o.glow, 0xffe0a0);
  const VERD = mix(BRONZE, 0x6ab89a, 0.5), DEEP = tone(BRONZE, 0, 0, -0.1), BARN = 0xc8c4b0, WEED = 0x3a3a22, GILT2 = tone(GILT, 0, -0.05, -0.16);
  const N = rigOf();
  const q = rng(2203);
  const bz = (x, c = BRONZE) => x.color(c).pbr(0.45, 0.75).tint(0.24, 7), hb = (h, c = BRONZE) => h.color(c).pbr(0.45, 0.8), gl = (h) => h.color(GILT).pbr(0.3, 0.9);
  N('root', null, [0, 0, 0]);
  const BY = 0.57;
  const B = N('body', 'root', [0, BY, 0], { rig: 'body', detail: 0.58, minRes: 9 });
  // the hull: broad at the shoulder, narrowing to the foot, a lid with a keel
  const plan = [[0.44, 0.44, 0.26], [0.17, 0.6, 0.36], [-0.15, 0.52, 0.36], [-0.42, 0.42, 0.26]];
  plan.forEach(([z, w, d], i) => B.prims.push(bz(S.box(w, 0.25, d, 0.05).at(0, BY, z).blend(i ? 0.05 : 0.02))));
  plan.forEach(([z, w, d]) => B.prims.push(bz(S.box(w - 0.09, 0.07, d - 0.02, 0.025).at(0, BY + 0.14, z).blend(0.03), DEEP)));
  B.prims.push(bz(S.capsule([0, BY + 0.175, 0.5], [0, BY + 0.17, -0.5], 0.03, 0.022).blend(0.02)));
  B.prims.push(S.box(0.4, 0.05, 0.9, 0.02).at(0, BY - 0.13, 0).color(0x16141a).pbr(0.9).blend(0.02));
  // bands of graven script round the hull and along the lid
  B.prims.push(S.box(0.7, 0.034, 1.2, 0.004).at(0, BY + 0.085, 0).color(GILT).pbr(0.3, 0.9).paint(0.003, 0.002), S.box(0.7, 0.02, 1.2, 0.004).at(0, BY - 0.07, 0).color(GILT2).pbr(0.3, 0.9).paint(0.003, 0.001));
  for (let i = 0; i < 26; i++) { const z = -0.52 + i * 0.042; for (const sx of [1, -1]) B.prims.push(S.box(0.2, 0.012 + (i * 7 % 3) * 0.006, 0.012, 0.001).rot(0, 0, (i * 5 % 3 - 1) * 14).at(sx * 0.3, BY + 0.085 + ((i * 3) % 2 ? 0.004 : -0.003), z).color(0x241c12).paint(0.002, -0.002)); }
  for (const sx of [1, -1]) B.prims.push(S.box(0.02, 0.2, 0.94, 0.003).at(sx * 0.12, BY + 0.17, 0).color(GILT2).pbr(0.3, 0.9).paint(0.003, 0.0015));
  // verdigris in the hollows
  for (let i = 0; i < 9; i++) B.prims.push(S.sphere(0.05 + q() * 0.05).at((q() - 0.5) * 0.6, BY + (q() - 0.5) * 0.25, (q() - 0.5) * 1.1).color(VERD).tint(0.3, 30).paint(0.03));
  // the mask of the legions on the head end, and an eclipse on the lid
  B.hard.push(legionMask([0, BY + 0.005, 0.552], 0.115, mix(BRONZE, GILT, 0.3), GLOW, GILT));
  B.hard.push(H.cyl(0.085, 0.085, 0.012, 20).at(0, BY + 0.181, 0.33).color(DARK).pbr(0.1, 0.3), gl(H.torus(0.09, 0.012, 20, 5).rot(90, 0, 0).at(0, BY + 0.184, 0.33)));
  for (let i = 0; i < 12; i++) { const an = i / 12 * Math.PI * 2; B.hard.push(spike([Math.cos(an) * 0.105, BY + 0.182, 0.33 + Math.sin(an) * 0.105], [Math.cos(an), 0, Math.sin(an)], i % 2 ? 0.03 : 0.05, 0.008, GILT, 4).pbr(0.3, 0.9).lod(1)); }
  // lifting rings and rivets
  for (const sx of [1, -1]) for (const z of [0.3, -0.34]) B.hard.push(gl(H.torus(0.028, 0.007, 10, 4).rot(0, 90, 0).at(sx * (z > 0 ? 0.305 : 0.255), BY + 0.03, z)).lod(1));
  for (let i = 0; i < 12; i++) for (const sx of [1, -1]) B.hard.push(H.sphere(0.008, 6).at(sx * 0.08, BY + 0.178, -0.5 + i * 0.07).color(GILT2).pbr(0.35, 0.9).lod(0));
  // one maintenance hatch hangs open on old wiring of gold wire
  const HZ = -0.19, HX = 0.262;
  B.prims.push(S.box(0.12, 0.13, 0.2, 0.01).at(HX, BY - 0.005, HZ).color(0x0c0a10).cut(0.006));
  B.hard.push(H.sphere(0.03, 8).at(HX - 0.06, BY - 0.01, HZ).color(GLOW).glow(0.7).lod(1));
  const Ht = N('hatch', 'body', [HX + 0.005, BY - 0.07, HZ], { rig: 'hatch' });
  Ht.hard.push(hb(bx(0.014, 0.13, 0.2), DEEP).rot(0, 0, -118).at(HX + 0.062, BY - 0.1, HZ), gl(bx(0.004, 0.1, 0.17)).rot(0, 0, -118).at(HX + 0.064, BY - 0.107, HZ).lod(1));
  const Wr = N('wires', 'body', [HX - 0.02, BY, HZ], { rig: 'wires' });
  for (let i = 0; i < 5; i++) { const z = HZ - 0.07 + i * 0.035; Wr.hard.push(H.tube([[HX - 0.03, BY + 0.03 - i * 0.012, z], [HX + 0.03, BY - 0.02, z + 0.01], [HX + 0.06 + (i % 2) * 0.03, BY - 0.12 - (i % 3) * 0.04, z + (i - 2) * 0.012], [HX + 0.05 + (i % 3) * 0.02, BY - 0.2 - (i % 2) * 0.06, z + (i - 2) * 0.02]], 0.004, 10, 4).color(GILT).pbr(0.3, 0.9).glow(0.25).lod(i % 2 ? 1 : 2)); }
  // six jointed legs
  const hips = [0.34, 0.02, -0.3];
  hips.forEach((hz, r) => {
    for (const sx of [1, -1]) {
      const nm = `${r}${sx > 0 ? 'L' : 'R'}`, hw = [0.27, 0.3, 0.255][r];
      const J = [sx * hw, BY - 0.04, hz], K = [sx * (hw + 0.24), BY + 0.2, hz * 1.3 + 0.01], A = [sx * (hw + 0.35), 0.0, hz * 1.5 + 0.02];
      const up = N(`leg${nm}`, 'body', J, { rig: 'legs', detail: 0.55, minRes: 20 }), lo = N(`shin${nm}`, `leg${nm}`, K, { rig: 'shins', detail: 0.55, minRes: 28 });
      up.prims.push(bz(S.capsule(J, K, 0.05, 0.04)), bz(S.sphere(0.062).at(...J).blend(0.01), DEEP), bz(orient(S.box(0.075, len3(sub3(K, J)) * 0.62, 0.11, 0.02).at(0, len3(sub3(K, J)) * 0.5, 0), J, sub3(K, J)).blend(0.006), DEEP));
      up.hard.push(gl(H.cyl(0.05, 0.05, 0.1, 10).rot(90, 0, 0).at(...K)), hb(H.cyl(0.062, 0.062, 0.07, 10).rot(90, 0, 0).at(...K), DEEP), gl(H.torus(0.064, 0.008, 12, 4).rot(0, 90, 0).rot(0, 0, sx * 40).at(...lerp3(J, K, 0.18))).lod(1));
      const M = lerp3(K, A, 0.55);
      lo.prims.push(bz(S.capsule(K, M, 0.042, 0.036)), bz(S.capsule(M, [A[0], 0.05, A[2]], 0.034, 0.014).blend(0.01)), bz(orient(S.box(0.06, len3(sub3(A, K)) * 0.5, 0.1, 0.02).at(0, len3(sub3(A, K)) * 0.36, 0), K, sub3(A, K)).blend(0.006), DEEP));
      lo.hard.push(keep(spike([A[0], 0.07, A[2]], [sx * 0.2, -1, 0], 0.075, 0.018, GILT2, 6).pbr(0.35, 0.9)));
      for (const k of [-1, 1]) lo.hard.push(spike([A[0], 0.06, A[2]], [sx * 0.5, -0.5, k * 0.8], 0.06, 0.01, DEEP, 4).lod(1));
      // barnacles and dried weed in the joints
      for (let b = 0; b < 4; b++) { const p = add3(K, [(q() - 0.5) * 0.09, 0.045 + q() * 0.03, (q() - 0.5) * 0.12]); up.hard.push(H.cone(0.012 + q() * 0.008, 0.02, 6).at(...p).color(BARN).pbr(0.9).lod(1)); }
      up.hard.push(rope([[J[0] + sx * 0.04, J[1] - 0.03, J[2]], [J[0] + sx * 0.05, J[1] - 0.12, J[2] + 0.02], [J[0] + sx * 0.04, J[1] - 0.2 - q() * 0.06, J[2] - 0.01]], 0.006, WEED, 4, 3).lod(1));
    }
  });
  for (let b = 0; b < 14; b++) { const sx = b % 2 ? 1 : -1, z = (q() - 0.5) * 1.0; B.hard.push(H.cone(0.012 + q() * 0.01, 0.022, 6).rot(0, 0, sx * -90).at(sx * (0.215 + (Math.abs(z - 0.17) < 0.18 ? 0.085 : Math.abs(z + 0.15) < 0.18 ? 0.045 : 0)), BY - 0.06 - q() * 0.05, z).color(BARN).pbr(0.9).lod(1)); }
  // the eclipse projector in its gimbal
  const GP = [0, BY + 0.165, -0.06], DC = [0, BY + 0.5, -0.06], DR = 0.2;
  const G = N('gimbal', 'body', GP, { rig: 'gimbal' });
  G.hard.push(hb(H.cyl(0.13, 0.15, 0.04, 16).at(GP[0], GP[1] + 0.02, GP[2]), DEEP), gl(H.torus(0.135, 0.012, 18, 5).rot(90, 0, 0).at(GP[0], GP[1] + 0.045, GP[2])), hb(H.cyl(0.04, 0.055, 0.06, 10).at(GP[0], GP[1] + 0.07, GP[2])));
  G.hard.push(keep(hb(H.torus(DR + 0.065, 0.02, 22, 6, Math.PI).rot(0, 0, 180).at(...DC))));
  for (const sx of [1, -1]) G.hard.push(gl(H.sphere(0.034, 10).at(DC[0] + sx * (DR + 0.065), DC[1], DC[2])), hb(H.cyl(0.012, 0.012, 0.05, 6).rot(0, 0, 90).at(DC[0] + sx * (DR + 0.04), DC[1], DC[2]), DEEP).lod(1));
  const D = N('disc', 'gimbal', DC, { rig: 'disc' });
  D.hard.push(keep(H.cyl(DR - 0.012, DR - 0.012, 0.022, 28).rot(90, 0, 0).at(...DC).color(tone(DARK, 0, 0, -0.05)).pbr(0.06, 0.25)));
  const prof = [[DR - 0.018, -0.02], [DR + 0.024, -0.02], [DR + 0.024, 0.02], [DR - 0.018, 0.02], [DR - 0.018, -0.02]];
  D.hard.push(keep(gl(H.lathe(prof, 32)).rot(90, 0, 0).at(...DC)));
  for (let i = 0; i < 32; i++) { const an = i / 32 * Math.PI * 2; for (const sz of [1, -1]) D.hard.push(bx(0.02 + (i * 7 % 3) * 0.006, 0.005, 0.002).rot(0, 0, an / DEG + 90 + (i * 5 % 3 - 1) * 20).at(DC[0] + Math.cos(an) * (DR + 0.004), DC[1] + Math.sin(an) * (DR + 0.004), DC[2] + sz * 0.021).color(0x2a2014).lod(0)); }
  const Cn = N('corona', 'disc', DC, { rig: 'corona' });
  for (const sz of [1, -1]) Cn.hard.push(keep(H.torus(DR - 0.014, 0.007, 30, 4).at(DC[0], DC[1], DC[2] + sz * 0.013).color(GLOW).glow(1.9).pbr(0.3)));
  for (let i = 0; i < 16; i++) { const an = (i + 0.5) / 16 * Math.PI * 2, L = i % 2 ? 0.035 : 0.065; Cn.hard.push(spike([DC[0] + Math.cos(an) * (DR + 0.03), DC[1] + Math.sin(an) * (DR + 0.03), DC[2]], [Math.cos(an), Math.sin(an), 0], L, 0.008, GLOW, 4).glow(1.5).lod(i % 2 ? 1 : 2)); }
  return { kind: 'htb.relic', attack: 'cast', nodes: finish(steepen(N.nodes, { tiny: 0.016, small: 0.035, mid: 0.07, at: 2 })) };
}

/**
 * The engine walks three legs at a time with a slow, even, insect precision, the hull level. Idle: the projector
 * hunts from side to side. Attack: the disc tips to its mark, the corona swells and the dark goes out. Death: the
 * legs fold and the hull settles on the ground.
 */
function relicAnim(rig, inner, c, base) {
  const { R, P, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, dead = c.dead > 0;
  const mv = c.moving && !dead ? 1 : 0, a = dead ? -1 : c.atk, de = dead ? smooth(c.dead * 1.3) : 0;
  settle(inner);
  const g = t * 4.2 + ph;
  (rig.legs || []).forEach((l, i) => {
    const sx = sgn(l, i), row = i >> 1, set = (row + (sx > 0 ? 0 : 1)) % 2, p = g + set * Math.PI;
    const sw = Math.sin(p) * mv, up = Math.max(0, Math.cos(p)) * mv;
    R(l, 0, -sx * sw * 0.2, sx * (0.16 * up + 0.5 * de + 0.012 * Math.sin(t * 1.3 + i + ph)));
    R(rig.shins[i], 0, 0, sx * (0.12 * up + 0.75 * de));
  });
  const fire = a >= 0 ? keys(a, [[0, 0], [0.3, 0.3], [0.46, 1], [0.6, 1.5], [0.72, 0.2], [1, 0]]) : 0, aim = a >= 0 ? keys(a, [[0, 0], [0.3, 1], [0.75, 1], [1, 0]]) : 0;
  if (rig.gimbal) R(rig.gimbal[0], 0, (1 - aim) * (dead ? 0.5 * de : Math.sin(t * 0.45 + ph) * 0.55), 0);
  if (rig.disc) R(rig.disc[0], (1 - aim) * 0.12 * Math.sin(t * 0.7 + ph * 2) - 0.1 * aim + 0.7 * de, 0, 0);
  if (rig.corona) rig.corona[0].scale.setScalar(dead ? Math.max(0.3, 1 - 0.7 * de) : 1 + 0.16 * fire + 0.012 * Math.sin(t * 4 + ph));
  if (rig.hatch) R(rig.hatch[0], 0, 0, (0.12 * Math.sin(g * 2) * mv + 0.03 * Math.sin(t * 1.4 + ph) - 0.15 * Math.max(0, fire)) * (1 - de));
  if (rig.wires) R(rig.wires[0], 0, 0, (0.06 * Math.sin(g * 2 + 0.8) * mv + 0.02 * Math.sin(t * 1.9 + ph)) * (1 - de));
  R(rig.body, -0.03 * Math.max(0, fire - 1) * 2, 0, 0);
  P(rig.body, 0, 0, -0.03 * Math.max(0, fire - 1) * 2);
  inner.position.y = (0.006 * Math.sin(g * 2) * mv - 0.4 * de - Math.max(0, c.dead - 0.9) * 0.4) * s;
  inner.rotation.z = 0.06 * de;
}

// =====================================================================================
//  HOLLOW IMPERATOR
// =====================================================================================
function hollowImperator(def, o = {}) {
  const ARMOR = col(o.armor, 0x4a6a62), DARK = col(o.dark, 0x14101e), CLOTH = col(o.cloth, 0x6a2a4a), GILT = col(o.gilt, 0xe8c86a), GLOW = col(o.glow, 0xffe0a0);
  const VERD = mix(ARMOR, 0x6ab89a, 0.45), DEEP = tone(ARMOR, 0, 0, -0.09), FACE = mix(ARMOR, GILT, 0.6), CLOTH2 = tone(CLOTH, 0, -0.05, -0.08), GILT2 = tone(GILT, 0, -0.05, -0.15), WOODC = 0x2a2220;
  const N = rigOf();
  const bz = (x, c = ARMOR) => x.color(c).pbr(0.4, 0.8).tint(0.2, 8), gt = (x) => x.color(GILT).pbr(0.3, 0.9), dk = (x) => x.color(DARK).pbr(1).tint(0.5, 12).bump(0.008, 26, 'noise');
  const trim = (R, r, at, rot = [90, 0, 0], sc = [1, 1, 1]) => S.torus(R, r).scale(1).rot(...rot).at(...at).color(GILT).pbr(0.3, 0.9).blend(0.004);
  const mote = (p, r = 0.008) => keep(H.sphere(r, 6).at(...p).color(GLOW).glow(1.8));
  const strip = (w, h, at, yaw, tilt, c, tip) => { const out = [S.box(w, h, 0.016, 0.006).rot(tilt, 0, 0).rot(0, yaw, 0).at(...at).color(c).pbr(c === ARMOR || c === DEEP ? 0.4 : 0.9, c === ARMOR || c === DEEP ? 0.8 : 0).blend(0.003)]; if (tip) out.push(S.sphere(w * 0.55).at(at[0], at[1] - h * 0.46, at[2]).color(GILT).pbr(0.3, 0.9).paint(0.003, 0.002)); return out; };
  N('root', null, [0, 0, 0]);
  const HY = 0.52;
  // legs: nothing in the thigh but the dark; greaves and shod feet below
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', J = [sx * 0.095, HY, 0], K = [sx * 0.105, 0.285, 0.02], A = [sx * 0.105, 0.07, 0];
    const up = N(`leg${nm}`, 'root', J, { rig: 'legs', detail: 0.66, minRes: 17 }), lo = N(`shin${nm}`, `leg${nm}`, K, { rig: 'shins', detail: 0.66, minRes: 17 });
    up.prims.push(dk(S.capsule(J, K, 0.062, 0.05)), dk(S.sphere(0.05).at(...K).blend(0.01)));
    up.hard.push(mote([J[0] + sx * 0.02, 0.37, 0.05]), mote([J[0] - sx * 0.02, 0.33, -0.03], 0.006).lod(1));
    lo.prims.push(bz(S.capsule([K[0], K[1] - 0.02, K[2]], A, 0.063, 0.05)), bz(S.ellipsoid(0.05, 0.085, 0.04).at(K[0], 0.19, 0.035).blend(0.02)), bz(S.ellipsoid(0.058, 0.06, 0.05).at(K[0], K[1] + 0.005, K[2] + 0.03).blend(0.012), DEEP));
    lo.prims.push(trim(0.058, 0.01, [K[0], K[1] - 0.045, K[2] + 0.005]), trim(0.051, 0.009, [A[0], 0.085, 0.002]), S.capsule([K[0], 0.25, 0.07], [K[0], 0.1, 0.055], 0.008, 0.008).color(GILT).pbr(0.3, 0.9).paint(0.004, 0.002));
    lo.prims.push(S.sphere(0.024).at(K[0], K[1] + 0.01, K[2] + 0.078).color(GILT).pbr(0.3, 0.9).blend(0.004));
    lo.prims.push(bz(S.ellipsoid(0.056, 0.04, 0.105).at(A[0], 0.04, 0.045).blend(0.02), DEEP), S.box(0.12, 0.014, 0.2, 0.004).at(A[0], 0.012, 0.045).color(GILT2).pbr(0.4, 0.8).blend(0.003));
    lo.prims.push(S.box(0.13, 0.012, 0.03, 0.003).at(A[0], 0.06, 0.09).color(GILT).pbr(0.3, 0.9).paint(0.003, 0.002));
  }
  // the cuirass: a muscled chest and belly in green bronze, edged in gilt, an eclipse over the heart of it
  const T = N('torso', 'root', [0, HY, 0], { rig: 'torso', detail: 0.66, minRes: 17 });
  T.prims.push(dk(S.ellipsoid(0.145, 0.09, 0.105).at(0, 0.53, 0)));
  T.prims.push(bz(S.ellipsoid(0.165, 0.14, 0.115).at(0, 0.685, 0.005)));
  T.prims.push(bz(S.ellipsoid(0.205, 0.15, 0.13).at(0, 0.83, 0.005).blend(0.05)));
  T.prims.push(...S.mirrorX([bz(S.ellipsoid(0.095, 0.075, 0.055).rot(0, 0, -10).at(0.09, 0.86, 0.095).blend(0.025)), bz(S.ellipsoid(0.07, 0.08, 0.05).at(0.1, 0.8, -0.1).blend(0.03))]));
  for (const [y, w] of [[0.745, 0.055], [0.69, 0.052], [0.636, 0.046]]) T.prims.push(...S.mirrorX([bz(S.ellipsoid(w, 0.03, 0.03).at(0.052, y, 0.105 - (0.745 - y) * 0.06).blend(0.012))]));
  T.prims.push(S.box(0.008, 0.2, 0.06, 0.002).at(0, 0.7, 0.12).color(DEEP).paint(0.004, -0.003), S.capsule([-0.15, 0.775, 0.1], [0, 0.765, 0.135], 0.006, 0.006).color(DEEP).paint(0.004, -0.002), S.capsule([0.15, 0.775, 0.1], [0, 0.765, 0.135], 0.006, 0.006).color(DEEP).paint(0.004, -0.002));
  T.prims.push(S.torus(0.155, 0.014).scale(1).at(0, 0.585, 0.003).color(GILT).pbr(0.3, 0.9).blend(0.004), S.torus(0.085, 0.014).at(0, 0.955, 0).color(GILT).pbr(0.3, 0.9).blend(0.004));
  for (let i = 0; i < 7; i++) T.prims.push(S.sphere(0.06 + (i % 3) * 0.02).at(Math.sin(i * 2.4) * 0.16, 0.62 + (i * 0.37 % 1) * 0.3, Math.cos(i * 2.4) * 0.1).color(VERD).tint(0.3, 30).paint(0.03));
  T.hard.push(H.cyl(0.04, 0.04, 0.012, 16).rot(90, 0, 0).at(0, 0.875, 0.137).color(DARK).pbr(0.15, 0.3), H.torus(0.043, 0.007, 16, 5).at(0, 0.875, 0.141).color(GILT).pbr(0.3, 0.9).lod(2));
  for (let i = 0; i < 10; i++) { const an = i / 10 * Math.PI * 2; T.hard.push(spike([Math.cos(an) * 0.05, 0.875 + Math.sin(an) * 0.05, 0.136], [Math.cos(an), Math.sin(an), 0.1], i % 2 ? 0.02 : 0.034, 0.006, GILT, 4).pbr(0.3, 0.9).lod(1)); }
  // the dark where a neck should be
  T.prims.push(dk(S.capsule([0, 0.94, 0], [0, 1.0, 0.005], 0.052, 0.045).blend(0.004)));
  T.hard.push(mote([0.03, 0.985, 0.04]), mote([-0.035, 0.975, 0.02], 0.006).lod(1), mote([0.0, 0.5, 0.09], 0.007), mote([-0.08, 0.47, 0.03], 0.006).lod(1), mote([0.09, 0.48, -0.02], 0.006).lod(1));
  // pauldrons and the strips that hang from them
  for (const sx of [1, -1]) {
    T.prims.push(bz(S.ellipsoid(0.1, 0.07, 0.1).rot(0, 0, sx * -16).at(sx * 0.225, 0.925, 0).blend(0.008)), bz(S.ellipsoid(0.085, 0.045, 0.09).rot(0, 0, sx * -30).at(sx * 0.26, 0.89, 0).blend(0.006), DEEP));
    T.prims.push(S.torus(0.088, 0.009).rot(0, 0, sx * -30).at(sx * 0.262, 0.872, 0).color(GILT).pbr(0.3, 0.9).blend(0.003));
    T.prims.push(bz(S.capsule([sx * 0.07, 0.96, 0.07], [sx * 0.13, 0.9, 0.115], 0.024, 0.022).blend(0.008), DEEP), S.sphere(0.02).at(sx * 0.125, 0.905, 0.132).color(GILT).pbr(0.3, 0.9).blend(0.003));
  }
  // the skirt: a tier of bronze lappets over a tier of long wine straps, the dark showing between them
  for (let i = 0; i < 12; i++) {
    const an = i / 12 * Math.PI * 2 + 0.26, x = Math.sin(an), z = Math.cos(an), yaw = an / DEG;
    T.prims.push(strip(0.07, 0.12, [x * 0.158, 0.515, z * 0.115], yaw, -8, i % 2 ? ARMOR : DEEP, true));
    T.prims.push(strip(0.062, 0.2, [Math.sin(an + 0.26) * 0.15, 0.44, Math.cos(an + 0.26) * 0.108], (an + 0.26) / DEG, -5, i % 2 ? CLOTH : CLOTH2, true));
  }
  // the helm: a full dome, a neck-guard, and the emperor's own face for a visor
  const Hd = N('head', 'torso', [0, 0.985, 0], { rig: 'head', detail: 1.25, minRes: 22 });
  const hc = [0, 1.065, 0];
  Hd.prims.push(bz(S.ellipsoid(0.094, 0.108, 0.106).at(hc[0], hc[1], hc[2] - 0.006)));
  Hd.prims.push(bz(S.ellipsoid(0.105, 0.03, 0.075).rot(-22, 0, 0).at(0, 0.995, -0.075).blend(0.015), DEEP));
  Hd.prims.push(...S.mirrorX([bz(S.ellipsoid(0.03, 0.07, 0.06).at(0.078, 1.02, 0.02).blend(0.012), DEEP)]));
  Hd.prims.push(S.ellipsoid(0.071, 0.094, 0.05).at(0, 1.04, 0.064).color(FACE).pbr(0.3, 0.9).tint(0.1, 20).blend(0.006));
  Hd.prims.push(S.ellipsoid(0.052, 0.04, 0.04).at(0, 0.975, 0.066).color(FACE).pbr(0.3, 0.9).blend(0.02));
  Hd.prims.push(S.capsule([0, 1.066, 0.112], [0, 1.02, 0.126], 0.011, 0.016).color(FACE).pbr(0.3, 0.9).blend(0.012), S.ellipsoid(0.02, 0.011, 0.012).at(0, 1.014, 0.124).color(FACE).pbr(0.3, 0.9).blend(0.008));
  Hd.prims.push(...S.mirrorX([S.capsule([0.012, 1.074, 0.108], [0.052, 1.078, 0.092], 0.009, 0.007).color(FACE).pbr(0.3, 0.9).blend(0.01), S.ellipsoid(0.024, 0.016, 0.014).at(0.036, 1.03, 0.1).color(FACE).pbr(0.3, 0.9).blend(0.014)]));
  Hd.prims.push(S.ellipsoid(0.018, 0.006, 0.01).at(0, 0.992, 0.112).color(FACE).pbr(0.3, 0.9).blend(0.006), S.ellipsoid(0.015, 0.0055, 0.01).at(0, 0.981, 0.11).color(FACE).pbr(0.3, 0.9).blend(0.006), S.box(0.03, 0.003, 0.03, 0.001).at(0, 0.9865, 0.115).color(GILT2).paint(0.002, -0.0015));
  Hd.prims.push(...S.mirrorX([S.ellipsoid(0.02, 0.0075, 0.02).at(0.033, 1.057, 0.104).color(0x08060c).cut(0.003)]));
  Hd.prims.push(S.torus(0.097, 0.009).rot(-8, 0, 0).at(0, 1.098, -0.006).color(GILT).pbr(0.3, 0.9).blend(0.004), S.capsule([-0.085, 1.14, -0.005], [0.085, 1.14, -0.005], 0.016, 0.016).color(GILT).pbr(0.3, 0.9).blend(0.006), S.sphere(0.014).at(0, 1.105, 0.097).color(GILT).pbr(0.3, 0.9).blend(0.004));
  for (const sx of [1, -1]) Hd.hard.push(mote([sx * 0.033, 1.057, 0.1], 0.0065));
  // the transverse crest: a stiff fan of wine horsehair from ear to ear
  const Cr = N('crest', 'head', [0, 1.15, -0.005], { rig: 'crest', detail: 0.95, minRes: 20 });
  for (let i = -8; i <= 8; i++) { const an = i * 10.5 * DEG, r0 = 0.1, L = 0.115 - Math.abs(i) * 0.0035; Cr.prims.push(S.capsule([Math.sin(an) * r0, 1.055 + Math.cos(an) * r0 * 1.06, -0.005], [Math.sin(an) * (r0 + L), 1.055 + Math.cos(an) * (r0 * 1.06 + L), -0.005 + (i % 2 ? 0.006 : -0.006)], 0.019, 0.013).color(i % 3 ? CLOTH : CLOTH2).pbr(0.9).bump(0.004, 60, 'fur').blend(0.01)); }
  // arms: the dark at shoulder and elbow, bronze between, bronze fists
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', Sh = [sx * 0.24, 0.905, 0], El = [sx * 0.265, 0.68, 0], Wr = [sx * 0.265, 0.475, 0.03];
    const A = N(`arm${nm}`, 'torso', Sh, { rig: 'arms', detail: 0.68, minRes: 17 }), F = N(`fore${nm}`, `arm${nm}`, El, { rig: 'forearms', detail: 0.68, minRes: 17 });
    A.prims.push(dk(S.capsule(Sh, El, 0.05, 0.044)), dk(S.sphere(0.046).at(...El).blend(0.01)), bz(S.capsule(lerp3(Sh, El, 0.32), lerp3(Sh, El, 0.78), 0.06, 0.054).blend(0.004)), trim(0.057, 0.008, lerp3(Sh, El, 0.8)));
    for (let k = -1; k <= 1; k++) A.prims.push(strip(0.045, 0.1, [Sh[0] + sx * 0.035, 0.835, k * 0.05], sx * 90 + k * 28, 0, k ? CLOTH2 : CLOTH, true));
    A.hard.push(mote([El[0] + sx * 0.01, El[1] + 0.005, 0.045], 0.007));
    F.prims.push(bz(S.capsule(lerp3(El, Wr, 0.16), Wr, 0.056, 0.046)), bz(S.ellipsoid(0.03, 0.08, 0.05).at(El[0] + sx * 0.03, 0.59, 0.01).blend(0.012), DEEP), trim(0.055, 0.008, lerp3(El, Wr, 0.2)), trim(0.047, 0.008, lerp3(El, Wr, 0.95)));
    F.prims.push(bz(S.ellipsoid(0.05, 0.058, 0.052).at(Wr[0], Wr[1] - 0.05, Wr[2] + 0.012).blend(0.012), DEEP));
    for (let k = -1; k <= 1; k++) F.prims.push(bz(S.capsule([Wr[0] + k * 0.027, Wr[1] - 0.045, Wr[2] + 0.055], [Wr[0] + k * 0.027, Wr[1] - 0.095, Wr[2] + 0.04], 0.015, 0.013).blend(0.006)));
  }
  // the standard: a pole shod and banded in gilt, a bar with torn pennons, and the eclipse disc, broken
  const G = [-0.265, 0.425, 0.075], TOPY = 1.36, DCY = 1.49, DR = 0.115;
  const W = N('weapon', 'foreR', G, { rig: 'weapon', detail: 0.7, minRes: 16 });
  W.hard.push(keep(H.cyl(0.015, 0.017, TOPY - 0.04, 8).at(G[0], (TOPY + 0.04) / 2, G[2]).color(WOODC).pbr(0.7)), spike([G[0], 0.05, G[2]], [0, -1, 0], 0.05, 0.017, GILT2, 6).pbr(0.3, 0.9));
  for (const y of [0.2, 0.62, 0.95, 1.2]) W.hard.push(H.cyl(0.02, 0.02, 0.03, 8).at(G[0], y, G[2]).color(GILT).pbr(0.3, 0.9).lod(y === 0.62 ? 2 : 1));
  W.hard.push(H.cyl(0.011, 0.011, 0.26, 6).rot(0, 0, 90).at(G[0], 1.26, G[2]).color(GILT).pbr(0.3, 0.9), H.sphere(0.017, 8).at(G[0] - 0.13, 1.26, G[2]).color(GILT).pbr(0.3, 0.9).lod(1), H.sphere(0.017, 8).at(G[0] + 0.13, 1.26, G[2]).color(GILT).pbr(0.3, 0.9).lod(1));
  for (const [dx, L] of [[-0.09, 0.2], [0.08, 0.13]]) { W.prims.push(S.box(0.07, L, 0.012, 0.004).at(G[0] + dx, 1.255 - L / 2, G[2]).color(CLOTH).pbr(0.9).bump(0.003, 40, 'weave')); W.prims.push(S.box(0.05, 0.06, 0.05, 0.002).rot(0, 0, 45).at(G[0] + dx + 0.012, 1.255 - L, G[2]).cut(0.003).color(CLOTH2)); }
  W.hard.push(H.lathe([[0.016, 0], [0.03, 0.012], [0.02, 0.03], [0.012, 0.045]], 8).at(G[0], TOPY - 0.03, G[2]).color(GILT).pbr(0.3, 0.9));
  const dc = [G[0], DCY, G[2]], gap0 = 20 * DEG, arc = 285 * DEG;
  W.hard.push(keep(H.geo(new THREE.CylinderGeometry(DR - 0.012, DR - 0.012, 0.016, 26, 1, false, 0, arc)).rot(90, 0, 0).rot(0, 0, 55).at(...dc).color(tone(DARK, 0, 0, -0.03)).pbr(0.08, 0.3)));
  W.hard.push(keep(H.torus(DR, 0.014, 26, 6, arc).rot(0, 0, 145 - 285 + 90 + 20).at(...dc).color(GILT).pbr(0.3, 0.9)));
  W.hard.push(keep(H.torus(DR - 0.016, 0.005, 26, 4, arc).rot(0, 0, 145 - 285 + 90 + 20).at(dc[0], dc[1], dc[2] + 0.011).color(GLOW).glow(1.7)));
  for (let i = 0; i < 12; i++) { const an = (i / 12) * Math.PI * 2 + 0.2, inGap = Math.cos(an - 55 * DEG - Math.PI * 0.5 + arc / 2 + Math.PI) > Math.cos((2 * Math.PI - arc) / 2 + 0.2); if (inGap) continue; W.hard.push(spike([dc[0] + Math.cos(an) * (DR + 0.008), dc[1] + Math.sin(an) * (DR + 0.008), dc[2]], [Math.cos(an), Math.sin(an), 0], i % 2 ? 0.035 : 0.06, 0.01, GILT, 4).pbr(0.3, 0.9).lod(i % 2 ? 1 : 2)); }
  // the cloak: floor-length wine, a gilt border at the hem
  const cl = (x, k = 0) => x.color(k ? CLOTH2 : CLOTH).pbr(0.9).tint(0.16, 14).bump(0.004, 40, 'weave');
  const C0 = N('cloak0', 'torso', [0, 0.96, -0.09], { rig: 'cloak', detail: 0.62, minRes: 22 }), C1 = N('cloak1', 'cloak0', [0, 0.55, -0.165], { rig: 'cloak', detail: 0.62, minRes: 22 });
  C0.prims.push(cl(S.ellipsoid(0.18, 0.04, 0.09).at(0, 0.965, -0.06)), cl(S.box(0.44, 0.44, 0.03, 0.012).rot(7, 0, 0).at(0, 0.76, -0.145).blend(0.02)));
  for (let i = -2; i <= 2; i++) C0.prims.push(cl(S.capsule([i * 0.085, 0.95, -0.11], [i * 0.1, 0.55, -0.165], 0.03, 0.034).blend(0.024), i % 2 ? 1 : 0));
  for (const sx of [1, -1]) { C0.prims.push(cl(S.capsule([sx * 0.15, 0.975, -0.05], [sx * 0.1, 0.945, 0.1], 0.03, 0.024).blend(0.012))); C0.hard.push(H.cyl(0.026, 0.026, 0.012, 12).rot(90, 0, 0).at(sx * 0.1, 0.94, 0.128).color(GILT).pbr(0.3, 0.9).lod(2)); }
  C0.hard.push(chain([[-0.1, 0.935, 0.13], [0, 0.905, 0.15], [0.1, 0.935, 0.13]], 0.008, GILT, 0));
  C1.prims.push(cl(S.box(0.54, 0.54, 0.03, 0.012).rot(5, 0, 0).at(0, 0.29, -0.19)));
  for (let i = -3; i <= 3; i++) C1.prims.push(cl(S.capsule([i * 0.068, 0.56, -0.165], [i * 0.085, 0.04, -0.215], 0.03, 0.036).blend(0.024), i % 2 ? 1 : 0));
  C1.prims.push(S.box(0.7, 0.03, 0.2, 0.004).rot(5, 0, 0).at(0, 0.07, -0.21).color(GILT).pbr(0.3, 0.9).paint(0.004, 0.001), S.box(0.7, 0.01, 0.2, 0.004).rot(5, 0, 0).at(0, 0.115, -0.205).color(GILT2).pbr(0.3, 0.9).paint(0.003, 0.001));
  return { kind: 'htb.imperator', attack: 'slam', nodes: finish(N.nodes) };
}

/**
 * The Imperator walks slow and level with the standard carried upright. Attack: the standard goes back over the
 * shoulder and comes down like a mace. Death: the armour falls in on itself.
 */
function imperatorAnim(rig, inner, c, base) {
  const { R, keys } = base, t = c.t, ph0 = c.phase || 0, dead = c.dead > 0, mv = c.moving && !dead ? 1 : 0, a = dead ? -1 : c.atk;
  settle(inner);
  const ph = lumber(rig, inner, c, base, 4.0, 0.3, 0.008), idle = Math.sin(t * 1.0 + ph0);
  const A = rig.arms || [], F = rig.forearms || [], W = rig.weapon && rig.weapon[0];
  if (a < 0 && !dead) {
    if (A[1]) { A[1].rotation.x = -0.32 + 0.02 * idle; } if (F[1]) F[1].rotation.x = -0.5;
    if (A[0]) A[0].rotation.x *= 0.5;
    if (rig.torso) rig.torso.rotation.y *= 0.4;
  }
  if (W) {
    const chainX = (A[1] ? A[1].rotation.x : 0) + (F[1] ? F[1].rotation.x : 0) + (rig.torso ? rig.torso.rotation.x : 0);
    const want = a >= 0 ? keys(a, [[0, 0], [0.38, -0.7], [0.58, 1.75], [0.8, 1.3], [1, 0]]) : dead ? 0.9 * smooth(c.dead * 2) : 0.03 * idle;
    W.rotation.set(want - chainX, 0, a < 0 && !dead && A[1] ? -A[1].rotation.z : 0);
  }
  (rig.cloak || []).forEach((cl, i) => R(cl, (0.1 + 0.08 * i) * mv + 0.05 * Math.max(0, Math.sin(ph + i)) * mv + 0.02 * Math.sin(t * 1.2 + ph0 - i) + (a >= 0 ? 0.2 * Math.sin(a * Math.PI) : 0), 0, 0.02 * Math.sin(ph) * mv));
  if (rig.crest) R(rig.crest[0], 0.03 * Math.sin(ph * 2) * mv, 0, 0.012 * Math.sin(t * 1.6 + ph0));
  base.die(inner, c);
}

// =====================================================================================
const ALL = { screeRam, boulderHurler, avalancheElder, walkingOrrery, craneWalker, legionShade, relicEngine, hollowImperator };
export const bodies = ALL;
export const animators = { 'htb.ram': ramAnim, 'htb.hurler': hurlerAnim, 'htb.elder': elderAnim, 'htb.orrery': orreryAnim, 'htb.crane': craneAnim, 'htb.shade': shadeAnim, 'htb.relic': relicAnim, 'htb.imperator': imperatorAnim };
