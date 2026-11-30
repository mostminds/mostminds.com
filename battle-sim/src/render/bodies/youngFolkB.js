// Signature bodies of four of the younger peoples and cults (our own designs).
//
//   Wardens of the Brine Vigil
//     bodies.riftSkitter(def, o)      hound-sized hopping vermin, eyeless wedge head, lamprey mouth, warded collar   'yfb.skitter'
//          o: { hide, belly, collar, glow }
//     bodies.burrowMaw(def, o)        ox-cart-sized burrower on eight legs, four mandible-petals, a lamp yoke        'yfb.maw'
//          o: { hide, plate, maw, yoke, glow }
//     bodies.sealEngine(def, o)       tarred carriage with a torsion bolt-thrower, bell, brazier, crew of two        'yfb.engine'
//          o: { wood, iron, cloth, glow }
//   Concordat of the Unbroken Law
//     bodies.lampwing(def, o)         a hovering brass censer-lantern on four vellum wings (flier)                   'yfb.lampwing'
//          o: { brass, glass, wing, glow }
//     bodies.marbleArbiter(def, o)    a walking marble statue of a judge with a gilt seal-hammer and a tablet        'yfb.arbiter'
//          o: { stone, vein, gilt, cloth, glow }
//     bodies.rollingTribunal(def, o)  a six-wheeled court: dais, three judges, lectern, bell, canopy, beam lens      'yfb.tribunal'
//          o: { stone, wood, gilt, cloth, glow }
//   Sundering Rite of the Ember Vein
//     bodies.riteborn(def, o)         a flayed-red brute, one arm a club of bone and blades, an ember cage-mask      'yfb.riteborn'
//          o: { skin, scar, iron, bone, glow }
//     bodies.burningEffigy(def, o)    a wicker giant burning from the inside, a spear-shaft crown, a chest cage      'yfb.effigy'
//          o: { wicker, char, bone, glow }
//   Equinox Circle of the Even Scale
//     bodies.gloamMoth(def, o)        a great moth, cream forewings, dusk hindwings, shedding violet motes (flier)   'yfb.moth'
//          o: { dawn, dusk, fur, glow }
//     bodies.scaleGuardian(def, o)    half living oak, half standing stone, a yoke-beam with two stone pans          'yfb.guardian'
//          o: { bark, leaf, stone, moss, glow }
//
// Authoring convention: one rest-pose space (Y up, facing +Z, feet on y = 0, a man stands 1.0 tall before the unit's
// own scale). Every node records the point it pivots about (`o`); finish() moves its pieces into the node's own space.
// Crews and judges are small figures built by crewman(): the first one of a body takes the stock upper-body keys
// (torso, head, arms, forearms) and the others keep their own lists, which the animator hands to base.upperBody as
// sub-rigs, so every figure throws the blows of combat.js.
// Rig keys beyond the stock ones:
//   riftSkitter      body, head, maw (the tooth ring: flares), legs[2], shins[2], feet[2], paws[2], tail[], chain
//   burrowMaw        body, head, petals[4], legs[8], tail[] (the rear segments), lamps[2]
//   sealEngine       body (the carriage), wheels[4], bowarms[2], strings[2], bolt, bell, crank, crew[2], c2torso, c2head, c2arms, c2fore
//   lampwing         body, core (the light: swells), wings[4] (upper L R, lower L R), clapper, scroll[]
//   marbleArbiter    base (the robe), torso, head, arms[2], forearms[2], weapon (the hammer), shield (the tablet), eyes, stole[2]
//   rollingTribunal  body, wheels[6], lens, beam, bell, banners[4], book, crew[3], c2*, c3* (as the engine)
//   riteborn         stock biped keys, weapon (the club growth), chains[], cloth[2]
//   burningEffigy    stock biped keys, weapon (the brand hand), hands[1], flames[], sparks[]
//   gloamMoth        body, abdomen, wings[4] (fore L R, hind L R), antennae[2], motes[]
//   scaleGuardian    stock biped keys, yoke, pans[2], bough
// Budget (LOD0, 'high'): the skitterer, lampwing and moth stay under 35k triangles, the rest under 60k. Fine detail
// (teeth, rivets, links, veins, twigs) is hard geometry flagged .lod(0) / .lod(1); the hard-surface bodies (engine,
// tribunal, lampwing) go through steepen(), which swaps every sizeable piece for a plain stand-in at distance.
import * as THREE from 'three';
import { S, H, rgb, noise3 } from '../sculpt.js';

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
// =====================================================================================
function riftSkitter(def, o = {}) {
  const HIDE = col(o.hide, 0x6a4a6a), BELLY = col(o.belly, 0xc8a8b8), COLLAR = col(o.collar, 0xc89a2a), GLOW = col(o.glow, 0x4ae0a0);
  const DARK = tone(HIDE, 0, -0.05, -0.12), SAC = mix(BELLY, 0xfff0f4, 0.5), GUM = 0xd8788a, TOOTH = 0xefe6cf, CLAW = 0x2a2026;
  const N = rigOf();
  const hide = (q) => q.color(HIDE).pbr(0.42).tint(0.14, 22);
  N('root', null, [0, 0, 0]);
  const B = N('body', 'root', [0, 0.34, -0.08], { rig: 'body', detail: 0.82 });
  B.prims.push(hide(S.ellipsoid(0.125, 0.12, 0.23).rot(-8, 0, 0).at(0, 0.36, 0)));
  B.prims.push(hide(S.ellipsoid(0.15, 0.135, 0.15).at(0, 0.335, -0.13).blend(0.06)));
  B.prims.push(hide(S.ellipsoid(0.112, 0.105, 0.13).at(0, 0.33, 0.14).blend(0.05)));
  // the spine ridge the sacs sit on
  B.prims.push(S.capsule([0, 0.465, -0.2], [0, 0.44, 0.16], 0.03, 0.022).color(DARK).pbr(0.45).blend(0.03));
  // the pale ribbed underside
  B.prims.push(S.ellipsoid(0.098, 0.25, 0.075).rot(84, 0, 0).at(0, 0.272, 0).color(BELLY).pbr(0.5).bump(0.007, 20, 'ridges').blend(0.02));
  // a row of translucent sacs down the spine
  [[-0.21, 0.455, 0.03], [-0.13, 0.482, 0.04], [-0.04, 0.492, 0.042], [0.05, 0.484, 0.036], [0.125, 0.466, 0.028]].forEach(([z, y, r], i) => {
    B.prims.push(S.sphere(r).at(i % 2 ? 0.008 : -0.008, y, z).color(SAC).pbr(0.12).glow(0.22).blend(0.006));
    B.hard.push(H.sphere(r * 0.42, 8).at(i % 2 ? 0.01 : -0.006, y + r * 0.2, z).color(mix(GLOW, 0xffffff, 0.3)).glow(0.9).lod(1));
  });
  // old scars on the flanks
  for (const [x, y, z, a] of [[0.118, 0.39, -0.02, 30], [-0.125, 0.36, -0.1, -40], [0.1, 0.4, 0.1, -20]]) B.prims.push(S.capsule([0, -0.035, 0], [0, 0.035, 0], 0.007).rot(a, 0, a).at(x, y, z).color(mix(HIDE, BELLY, 0.6)).paint(0.004, -0.003));
  // the ochre iron collar, its ward-lamp and a staple for the chain
  B.hard.push(H.torus(0.113, 0.02, 16, 6).scale(1, 0.94, 1).at(0, 0.332, 0.2).color(COLLAR).pbr(0.5, 0.75));
  B.hard.push(H.torus(0.113, 0.006, 22, 5).scale(1, 0.94, 1).at(0, 0.332, 0.178).color(tone(COLLAR, 0, 0, -0.12)).pbr(0.5, 0.8).lod(1), H.torus(0.113, 0.006, 22, 5).scale(1, 0.94, 1).at(0, 0.332, 0.222).color(tone(COLLAR, 0, 0, -0.12)).pbr(0.5, 0.8).lod(1));
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + 0.3; B.hard.push(H.sphere(0.008, 6).at(Math.cos(a) * 0.132, 0.332 + Math.sin(a) * 0.124, 0.2).color(0x3a3230).pbr(0.4, 0.9).lod(0)); }
  B.hard.push(bx(0.05, 0.022, 0.05).at(0, 0.463, 0.2).color(0x4a443e).pbr(0.5, 0.9), H.cyl(0.006, 0.006, 0.05, 5).at(0, 0.49, 0.2).color(0x4a443e).pbr(0.5, 0.9).lod(1));
  B.hard.push(H.sphere(0.026, 10).at(0, 0.522, 0.2).color(GLOW).glow(1.6).pbr(0.3), H.cone(0.03, 0.022, 6).at(0, 0.556, 0.2).color(0x4a443e).pbr(0.5, 0.9));
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.78; B.hard.push(H.cyl(0.003, 0.003, 0.06, 4).at(Math.cos(a) * 0.027, 0.52, 0.2 + Math.sin(a) * 0.027).color(0x4a443e).pbr(0.5, 0.9).lod(1)); }

  // the head: a blunt eyeless wedge and a round mouth ringed with teeth
  const Hd = N('head', 'body', [0, 0.33, 0.2], { rig: 'head', detail: 1.15 });
  const MC = [0, 0.312, 0.425];
  Hd.prims.push(hide(S.ellipsoid(0.1, 0.094, 0.12).at(0, 0.332, 0.27)));
  Hd.prims.push(hide(S.box(0.165, 0.12, 0.13, 0.05).rot(8, 0, 0).at(0, 0.322, 0.35).blend(0.04)));
  Hd.prims.push(S.ellipsoid(0.07, 0.03, 0.1).at(0, 0.385, 0.33).color(DARK).pbr(0.4).blend(0.03));
  Hd.prims.push(S.ellipsoid(0.08, 0.04, 0.09).at(0, 0.268, 0.32).color(BELLY).pbr(0.5).blend(0.03));
  // sensing pits where eyes would be
  for (const sx of [1, -1]) for (let i = 0; i < 3; i++) Hd.prims.push(S.sphere(0.011 - i * 0.002).at(sx * (0.05 + i * 0.012), 0.372 - i * 0.012, 0.385 - i * 0.04).color(0x241820).cut(0.005));
  Hd.prims.push(S.torus(0.058, 0.02).rot(90, 0, 0).at(MC[0], MC[1], MC[2] - 0.012).color(mix(HIDE, GUM, 0.45)).pbr(0.35).blend(0.012));
  Hd.prims.push(S.sphere(0.054).at(MC[0], MC[1], MC[2] - 0.004).color(GUM).cut(0.008));
  Hd.prims.push(S.sphere(0.03).at(MC[0], MC[1], MC[2] - 0.05).color(0x5a1826).cut(0.008));
  const Mw = N('maw', 'head', MC, { rig: 'maw' });
  for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, r = 0.05; Mw.hard.push(spike([MC[0] + Math.cos(a) * r, MC[1] + Math.sin(a) * r, MC[2] - 0.004], [-Math.cos(a) * 0.75, -Math.sin(a) * 0.75, 0.6], 0.036, 0.008, TOOTH, 5).lod(1)); }
  for (let i = 0; i < 9; i++) { const a = (i + 0.5) / 9 * Math.PI * 2, r = 0.036; Mw.hard.push(spike([MC[0] + Math.cos(a) * r, MC[1] + Math.sin(a) * r, MC[2] - 0.026], [-Math.cos(a), -Math.sin(a), 0.3], 0.024, 0.006, TOOTH, 4).lod(0)); }
  Mw.hard.push(H.torus(0.047, 0.007, 12, 4).at(...MC).color(TOOTH).pbr(0.4).from(2));

  // long folding hind legs
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', X = sideX(sx);
    const J = X([0.118, 0.35, -0.14]), K = X([0.168, 0.2, 0.07]), A = X([0.16, 0.075, -0.2]), F = X([0.16, 0.022, 0.0]);
    const { lo } = limb2(N, [`leg${nm}`, `shin${nm}`], 'root', [J, K, A], [0.062, 0.04, 0.024], hide, { rigU: 'legs', rigL: 'shins', muscle: 1.25, detail: 0.72, minRes: 17 });
    lo.prims.push(S.capsule(lerp3(K, A, 0.1), lerp3(K, A, 0.8), 0.012, 0.01).at(0, 0.03, -0.012).color(DARK).pbr(0.4).blend(0.02));
    const ft = N(`foot${nm}`, `shin${nm}`, A, { rig: 'feet', detail: 0.72, minRes: 17 });
    ft.prims.push(hide(S.sphere(0.027).at(...A)), hide(S.capsule(A, F, 0.024, 0.022).blend(0.01)));
    for (let i = -1; i <= 1; i++) {
      const tb = [F[0] + i * 0.022, 0.018, F[2] + 0.045 - Math.abs(i) * 0.012];
      ft.prims.push(hide(S.capsule(F, tb, 0.018, 0.012).blend(0.01)));
      ft.hard.push(spike(tb, [i * 0.25, -0.2, 1], 0.036, 0.008, CLAW, 5).lod(1));
    }
    // short clawed forelimbs
    const Sh = X([0.088, 0.3, 0.13]), El = X([0.118, 0.215, 0.19]), Pw = X([0.1, 0.125, 0.255]);
    const paw = N(`paw${nm}`, 'body', Sh, { rig: 'paws', detail: 0.72, minRes: 17 });
    paw.prims.push(hide(S.capsule(Sh, El, 0.036, 0.024)), hide(S.capsule(El, Pw, 0.024, 0.017).blend(0.015)), hide(S.sphere(0.021).at(...Pw).blend(0.01)));
    for (let i = -1; i <= 1; i++) paw.hard.push(spike([Pw[0] + i * 0.012, Pw[1] - 0.008, Pw[2] + 0.008], [i * 0.3, -0.75, 0.6], 0.03, 0.007, CLAW, 5).lod(1));
  }
  // a short thick tail
  const tp = [[0, 0.35, -0.25], [0, 0.31, -0.36], [0, 0.25, -0.46], [0, 0.22, -0.56]], tr = [0.05, 0.036, 0.022, 0.008];
  for (let i = 0; i < 3; i++) {
    const t = N(`tail${i}`, i ? `tail${i - 1}` : 'body', tp[i], { rig: 'tail', detail: 0.7, minRes: 17 });
    t.prims.push(hide(S.sphere(tr[i]).at(...tp[i])), hide(S.capsule(tp[i], tp[i + 1], tr[i], tr[i + 1]).blend(0.01)));
  }
  // the broken chain trailing from the collar
  const Ch = N('chain', 'body', [0.06, 0.225, 0.2], { rig: 'chain' });
  Ch.hard.push(H.torus(0.014, 0.005, 8, 4).rot(90, 0, 0).at(0.06, 0.228, 0.2).color(0x4a443e).pbr(0.5, 0.9).lod(1));
  Ch.hard.push(chain([[0.06, 0.215, 0.2], [0.075, 0.12, 0.17], [0.09, 0.03, 0.1], [0.1, 0.012, -0.02], [0.085, 0.012, -0.14]], 0.011, 0x5a544c, 1));
  return { kind: 'yfb.skitter', attack: 'bite', nodes: finish(N.nodes) };
}

/**
 * The skitterer moves in hops: it folds, kicks off both hind legs, sails with its forelimbs tucked and lands on them.
 * Idle: it breathes, sways its blunt head as if scenting and twitches. Attack: it rears, the tooth ring flares and it
 * lunges to latch on. Death: it rolls onto its flank and its legs curl.
 */
function skitterAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, dead = c.dead > 0;
  const mv = c.moving && !dead ? 1 : 0, a = dead ? -1 : c.atk;
  settle(inner);
  const cyc = ((t * 2.1 + ph * 0.159) % 1 + 1) % 1;
  const air = mv * keys(cyc, [[0, 0], [0.24, 0], [0.52, 1], [0.84, 0], [1, 0]]);
  const fold = mv ? keys(cyc, [[0, 0.3], [0.2, 1], [0.34, -0.9], [0.55, 0.5], [0.84, 0.1], [0.93, 0.8], [1, 0.3]]) : 0.12 * Math.sin(t * 1.7 + ph);
  const idle = Math.sin(t * 1.5 + ph), rear = a >= 0 ? keys(a, [[0, 0], [0.34, 1], [0.52, -0.5], [1, 0]]) : 0;
  const lunge = a >= 0 ? keys(a, [[0, 0], [0.34, -0.3], [0.52, 1], [0.75, 0.6], [1, 0]]) : 0;
  const de = dead ? smooth(c.dead * 2) : 0;
  (rig.legs || []).forEach((l, i) => {
    R(l, -0.42 * fold - 0.25 * rear + 0.5 * de, 0, sgn(l, i) * 0.5 * de);
    R(rig.shins[i], 0.62 * fold + 0.3 * rear + 0.7 * de);
    R(rig.feet[i], -0.35 * fold - 0.1 * rear - 0.9 * air * (1 - cyc) - 0.6 * de);
  });
  (rig.paws || []).forEach((p, i) => R(p, -0.5 * air + 0.25 * mv * (1 - air) - 0.9 * Math.max(0, rear) - 0.7 * Math.max(0, lunge) + 0.04 * idle + 0.8 * de + (Math.sin(t * 7 + i * 2 + ph) > 0.96 ? 0.1 : 0), 0, sgn(p, i) * (0.3 * Math.max(0, rear) + 0.3 * de)));
  R(rig.body, -0.2 * air * Math.cos(cyc * Math.PI * 1.2) - 0.32 * Math.max(0, rear) + 0.14 * Math.max(0, lunge) + 0.015 * idle);
  R(rig.head, -0.3 * Math.max(0, rear) + 0.2 * Math.max(0, lunge) + 0.05 * idle + 0.2 * de, dead ? 0.3 * de : Math.sin(t * 0.9 + ph * 2) * 0.22 * (1 - mv) * (a >= 0 ? 0 : 1));
  if (rig.maw) rig.maw[0].scale.setScalar(1 + (a >= 0 ? 0.3 * keys(a, [[0, 0], [0.34, 1], [0.5, 1], [0.58, -0.4], [1, 0]]) : 0.04 * Math.sin(t * 3.1 + ph)));
  (rig.tail || []).forEach((sg, i) => R(sg, -0.25 * air + 0.3 * Math.max(0, rear) + 0.06 * idle + 0.3 * de, Math.sin(t * (mv ? 6 : 2.1) + ph - i * 0.8) * 0.18 * (dead ? 0 : 1)));
  if (rig.chain) R(rig.chain[0], 0.5 * air + 0.3 * Math.max(0, lunge) + 0.04 * idle, 0, Math.sin(t * 4 + ph) * 0.1 * (mv + 0.2) * (dead ? 0 : 1));
  inner.position.y = (0.2 * Math.sin(air * Math.PI / 2) - 0.02 * Math.max(0, fold) * mv + 0.05 * Math.max(0, rear) + 0.004 * idle) * s;
  inner.position.z = 0.24 * lunge * s;
  base.die(inner, c, true);
  if (dead) inner.position.y += 0.1 * de * s;
}

// =====================================================================================
//  YOKED BURROW-MAW
// =====================================================================================
function burrowMaw(def, o = {}) {
  const HIDE = col(o.hide, 0x5a3a5a), PLATE = col(o.plate, 0x3a2a3a), MAW = col(o.maw, 0xd87a8a), YOKE = col(o.yoke, 0x8a9298), GLOW = col(o.glow, 0x4ae0a0);
  const SCAR = mix(HIDE, 0xe0b8c0, 0.55), TOOTH = 0xe8dfc6, CLAW = 0x1e181c, IRON = 0x4a4844, RIM = tone(PLATE, 0, 0.02, 0.1);
  const N = rigOf();
  const hide = (q) => q.color(HIDE).pbr(0.5).tint(0.16, 16).bump(0.006, 34, 'noise');
  const plate = (q) => q.color(PLATE).pbr(0.38).tint(0.1, 12).bump(0.007, 26, 'rock');
  N('root', null, [0, 0, 0]);
  const B = N('body', 'root', [0, 0.27, 0.05], { rig: 'body', detail: 0.56 });
  const Rr = N('rear', 'body', [0, 0.26, -0.15], { rig: 'tail', detail: 0.56 });
  const Tl = N('rump', 'rear', [0, 0.23, -0.4], { rig: 'tail', detail: 0.56 });
  // four body segments, each with a band of plate above that overlaps the one behind
  const segs = [[0.2, 0.275, 0.27, 0.2, 0.17, B], [-0.03, 0.285, 0.3, 0.22, 0.18, B], [-0.27, 0.265, 0.275, 0.2, 0.17, Rr], [-0.48, 0.225, 0.2, 0.15, 0.15, Tl]];
  segs.forEach(([z, y, rx, ry, rz, n], i) => {
    n.prims.push(hide(S.ellipsoid(rx, ry, rz).at(0, y, z).blend(0.03)));
    n.prims.push(S.ellipsoid(rx * 0.8, ry * 0.5, rz * 0.9).at(0, y - ry * 0.62, z).color(mix(HIDE, MAW, 0.35)).pbr(0.55).bump(0.006, 18, 'ridges').blend(0.03));
    n.prims.push(plate(S.ellipsoid(rx * 1.05, ry * 0.86, rz * 1.22).at(0, y + ry * 0.3, z - 0.025).blend(0.004)));
    n.prims.push(S.ellipsoid(rx * 1.07, ry * 0.2, rz * 1.24).at(0, y + ry * 0.02, z - 0.025).color(RIM).pbr(0.4).paint(0.006, 0.003));
    // a keel of knobs down the plates
    for (const dz of [-0.07, 0.03]) n.prims.push(plate(S.ellipsoid(0.04, 0.03, 0.05).at(0, y + ry * 1.14, z + dz).blend(0.015)));
    // iron rings driven through the plates
    if (i === 0 || i === 2) for (const sx of [1, -1]) n.hard.push(H.torus(0.03, 0.008, 10, 5).rot(0, 90, 20 * sx).at(sx * rx * 0.86, y + ry * 0.66, z).color(IRON).pbr(0.5, 0.9));
  });
  Tl.prims.push(plate(S.capsule([0, 0.26, -0.56], [0, 0.2, -0.7], 0.07, 0.02).blend(0.03)));
  // scars and a brand burnt into the plates
  for (const [x, y, z, ax, az, l, n] of [[0.25, 0.3, 0.02, 60, 20, 0.07, B], [0.26, 0.26, 0.08, 70, 10, 0.05, B], [-0.2, 0.34, 0.24, 50, -30, 0.06, B], [-0.26, 0.24, -0.3, 80, -10, 0.07, Rr], [0.17, 0.42, -0.3, 20, 60, 0.06, Rr]]) n.prims.push(S.capsule([0, -l, 0], [0, l, 0], 0.011).rot(ax, 0, az).at(x, y, z).color(SCAR).paint(0.004, -0.004));
  B.prims.push(S.torus(0.045, 0.01).rot(0, 0, 62).at(-0.25, 0.4, -0.03).color(0x1a1014).paint(0.003, -0.004), S.capsule([0, -0.05, 0], [0, 0.05, 0], 0.009).rot(0, 0, 62).rot(30, 0, 0).at(-0.25, 0.4, -0.03).color(0x1a1014).paint(0.003, -0.004));

  // the pewter yoke: a beam bolted across the back, two posts with crooks, ward-lamps hanging from them
  const YZ = -0.02, YY = 0.535;
  B.hard.push(H.box(0.84, 0.055, 0.1, 0.012).at(0, YY, YZ).color(YOKE).pbr(0.42, 0.85));
  B.hard.push(H.box(0.3, 0.035, 0.13, 0.01).at(0, YY - 0.04, YZ).color(tone(YOKE, 0, 0, -0.1)).pbr(0.45, 0.85));
  for (const sx of [1, -1]) {
    B.hard.push(H.box(0.05, 0.13, 0.12, 0.01).rot(0, 0, -sx * 24).at(sx * 0.3, YY - 0.07, YZ).color(tone(YOKE, 0, 0, -0.08)).pbr(0.45, 0.85));
    B.hard.push(rivets([[sx * 0.1, YY + 0.03, YZ + 0.03], [sx * 0.1, YY + 0.03, YZ - 0.03], [sx * 0.2, YY + 0.03, YZ + 0.03], [sx * 0.2, YY + 0.03, YZ - 0.03], [sx * 0.36, YY + 0.03, YZ]], 0.011, IRON, 1));
    const px = sx * 0.33;
    B.hard.push(H.cyl(0.014, 0.02, 0.3, 7).at(px, YY + 0.17, YZ).color(YOKE).pbr(0.42, 0.85), H.cyl(0.03, 0.034, 0.03, 8).at(px, YY + 0.035, YZ).color(tone(YOKE, 0, 0, -0.1)).pbr(0.45, 0.85).lod(1));
    B.hard.push(H.tube([[px, YY + 0.31, YZ], [px + sx * 0.012, YY + 0.36, YZ], [px + sx * 0.06, YY + 0.385, YZ], [px + sx * 0.1, YY + 0.36, YZ]], 0.011, 10, 6).color(YOKE).pbr(0.42, 0.85));
    const L = N(`lamp${sx > 0 ? 'L' : 'R'}`, 'body', [px + sx * 0.1, YY + 0.355, YZ], { rig: 'lamps' });
    L.hard.push(wardLamp([px + sx * 0.1, YY + 0.355, YZ], 1.5, IRON, GLOW));
    // chains from the yoke to the rings through the plates
    B.hard.push(chain([[sx * 0.4, YY - 0.01, YZ + 0.03], [sx * 0.37, 0.47, 0.1], [sx * 0.245, 0.41, 0.2]], 0.014, IRON, 1));
    B.hard.push(chain([[sx * 0.4, YY - 0.01, YZ - 0.03], [sx * 0.38, 0.45, -0.14], [sx * 0.25, 0.4, -0.24]], 0.014, IRON, 1));
  }

  // the head: a collar of muscle round a pink throat, and four hooked petals that open like a flower
  const HC = [0, 0.27, 0.36];
  const Hd = N('head', 'body', HC, { rig: 'head', detail: 0.66 });
  Hd.prims.push(hide(S.ellipsoid(0.25, 0.205, 0.15).at(0, 0.27, 0.4)));
  Hd.prims.push(S.torus(0.155, 0.055).rot(90, 0, 0).at(0, 0.27, 0.5).color(mix(HIDE, MAW, 0.5)).pbr(0.4).bump(0.006, 30, 'noise').blend(0.03));
  Hd.prims.push(S.sphere(0.15).at(0, 0.27, 0.55).color(MAW).pbr(0.3).cut(0.012));
  Hd.prims.push(S.sphere(0.085).at(0, 0.27, 0.44).color(tone(MAW, 0, 0, -0.25)).cut(0.012));
  Hd.prims.push(S.sphere(0.05).at(0, 0.27, 0.38).color(0x30101c).cut(0.01));
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, r = 0.118; Hd.hard.push(spike([Math.cos(a) * r, 0.27 + Math.sin(a) * r, 0.5], [-Math.cos(a) * 0.8, -Math.sin(a) * 0.8, 0.5], 0.05, 0.012, TOOTH, 5).lod(1)); }
  for (let i = 0; i < 10; i++) { const a = (i + 0.5) / 10 * Math.PI * 2, r = 0.078; Hd.hard.push(spike([Math.cos(a) * r, 0.27 + Math.sin(a) * r, 0.455], [-Math.cos(a), -Math.sin(a), 0.4], 0.035, 0.009, TOOTH, 4).lod(0)); }
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + k * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a);
    const rad = (r, z) => [ca * r, 0.27 + sa * r * 0.92, z];
    const P0 = rad(0.2, 0.47), Pt = N(`petal${k}`, 'head', P0, { rig: 'petals', detail: 0.62 });
    const pts = [rad(0.2, 0.46), rad(0.25, 0.58), rad(0.235, 0.71), rad(0.16, 0.81)], rr = [0.085, 0.08, 0.06, 0.03];
    for (let i = 0; i < 3; i++) Pt.prims.push(plate(S.capsule(pts[i], pts[i + 1], rr[i], rr[i + 1]).blend(0.02)));
    // the soft inner face
    Pt.prims.push(S.capsule(rad(0.14, 0.5), rad(0.17, 0.7), 0.07, 0.045).color(MAW).pbr(0.35).paint(0.012));
    Pt.prims.push(S.capsule(rad(0.26, 0.5), rad(0.275, 0.7), 0.02, 0.012).color(RIM).paint(0.006, 0.004));
    Pt.hard.push(spike(rad(0.165, 0.8), [-ca * 0.9, -sa * 0.9, 0.45], 0.13, 0.03, TOOTH, 7));
    for (let i = 0; i < 4; i++) { const z = 0.54 + i * 0.055, r = 0.172 + Math.sin(i * 0.9) * 0.02; for (const w of [-1, 1]) Pt.hard.push(spike([ca * r - sa * w * 0.03, 0.27 + (sa * r + ca * w * 0.03) * 0.92, z], [-ca, -sa, 0.25], 0.04, 0.01, TOOTH, 4).lod(1)); }
  }

  // eight short thick legs
  [0.22, 0.03, -0.2, -0.42].forEach((z, r) => {
    for (const sx of [1, -1]) {
      const X = sideX(sx), J = X([0.2, 0.2, z]), K = X([0.365 - r * 0.012, 0.235, z + 0.02]), F = X([0.39 - r * 0.012, 0.03, z + 0.04]);
      const L = N(`leg${r}${sx > 0 ? 'L' : 'R'}`, r < 2 ? 'body' : 'rear', J, { rig: 'legs', detail: 0.52, minRes: 14 });
      L.prims.push(hide(S.capsule(J, K, 0.075, 0.062)), plate(S.ellipsoid(0.07, 0.05, 0.075).at(K[0], K[1] + 0.02, K[2]).blend(0.012)), hide(S.capsule(K, F, 0.058, 0.05).blend(0.02)));
      L.prims.push(S.ellipsoid(0.06, 0.035, 0.07).at(F[0], 0.03, F[2] + 0.01).color(tone(HIDE, 0, 0, -0.08)).blend(0.02));
      for (let i = -1; i <= 1; i++) L.hard.push(spike([F[0] + sx * 0.02 + i * 0.012, 0.03, F[2] + 0.02 + i * 0.03], [sx * 0.7, -0.25, 0.6 + i * 0.5], 0.07, 0.016, CLAW, 5).lod(1));
    }
  });
  return { kind: 'yfb.maw', attack: 'bite', nodes: finish(N.nodes) };
}

/**
 * The burrow-maw trundles on a rippling gait, its rear segments swaying and the ward-lamps swinging on their crooks.
 * Idle: the petals breathe open and shut. Attack: it hauls back, strains forward against the yoke, the petals gape
 * wide and clap shut. Death: it sags onto its belly, lists, and the petals fall open.
 */
function mawAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, dead = c.dead > 0;
  const mv = c.moving && !dead ? 1 : 0, a = dead ? -1 : c.atk, idle = Math.sin(t * 1.3 + ph), de = dead ? smooth(c.dead * 1.6) : 0;
  settle(inner);
  const gait = t * 7.5 + ph;
  (rig.legs || []).forEach((l, i) => {
    const sd = sgn(l, i), row = Math.floor(i / 2), g = gait + row * 1.25 + (i % 2) * Math.PI;
    R(l, 0, sd * (mv * Math.sin(g) * 0.3), sd * (mv * Math.max(0, Math.cos(g)) * 0.3 - 0.5 * de) + (a >= 0 && row === 0 ? sd * 0.2 * Math.sin(a * Math.PI) : 0));
  });
  const haul = a >= 0 ? keys(a, [[0, 0], [0.36, -1], [0.54, 1], [0.76, 0.7], [1, 0]]) : 0;
  const gape = a >= 0 ? keys(a, [[0, 0.1], [0.36, 1], [0.5, 1], [0.58, -0.25], [0.7, 0.3], [1, 0.1]]) : dead ? 0.8 * de : 0.1 + 0.08 * idle + 0.06 * mv * Math.sin(gait * 0.5);
  (rig.petals || []).forEach((p, k) => {
    const an = Math.PI / 4 + k * Math.PI / 2;
    _ax.set(-Math.sin(an), Math.cos(an), 0);
    p.quaternion.setFromAxisAngle(_ax, gape * 0.75 + (dead && k >= 2 ? 0.3 * de : 0));
  });
  R(rig.head, -0.14 * Math.max(0, -haul) + 0.1 * Math.max(0, haul) + 0.02 * idle + 0.12 * de, Math.sin(t * 0.8 + ph) * 0.1 * (1 - mv) * (a >= 0 || dead ? 0 : 1));
  R(rig.body, 0.06 * Math.max(0, haul) - 0.05 * Math.max(0, -haul), mv * Math.sin(gait) * 0.03, mv * Math.sin(gait * 0.5) * 0.02);
  (rig.tail || []).forEach((sg, i) => R(sg, 0.05 * Math.max(0, haul) + 0.08 * de, (mv * Math.sin(gait - 1.2 - i) * 0.1 + idle * 0.02) * (dead ? 0 : 1) + 0.2 * de * (i ? -1 : 1)));
  (rig.lamps || []).forEach((l, i) => R(l, (mv * Math.sin(gait * 0.5 + i) * 0.22 + 0.5 * haul + 0.05 * idle) * (dead ? 0 : 1), 0, sgn(l, i) * 0.4 * de + mv * Math.cos(gait * 0.5 + i * 2) * 0.1));
  inner.position.y = (mv * Math.abs(Math.sin(gait)) * 0.012 + 0.006 * idle + 0.03 * Math.max(0, -haul) - 0.1 * de - Math.max(0, c.dead - 0.7) * 0.5) * s;
  inner.position.z = (haul > 0 ? 0.26 * haul : 0.1 * haul) * s;
  inner.rotation.z = 0.22 * de * (Math.sin(ph * 7) > 0 ? 1 : -1);
  inner.rotation.x = 0.06 * de;
}

// =====================================================================================
//  wagon kit (the seal-engine and the rolling tribunal)
// =====================================================================================
/** a spoked wheel about the origin, its axle along X. Returns hard pieces. */
function wheelParts(r, w, wood, iron, spokes = 8) {
  const out = [];
  out.push(H.torus(r * 0.9, r * 0.1, 22, 6).scale(1, 1, w / (r * 0.2)).rot(0, 90, 0).color(wood).pbr(0.8));
  out.push(H.cyl(r, r, w * 0.8, 22, true).rot(0, 0, 90).color(iron).pbr(0.45, 0.85));
  out.push(H.cyl(r * 0.2, r * 0.24, w * 1.7, 10).rot(0, 0, 90).color(wood).pbr(0.75), H.cyl(r * 0.1, r * 0.1, w * 2.1, 8).rot(0, 0, 90).color(iron).pbr(0.45, 0.85));
  for (let i = 0; i < spokes; i++) { const a = i / spokes * Math.PI * 2; out.push(bx(w * 0.42, r * 0.72, r * 0.11).at(0, r * 0.5, 0).rot(a / DEG, 0, 0).color(wood).pbr(0.8).lod(2)); }
  for (let i = 0; i < spokes; i++) { const a = (i + 0.5) / spokes * Math.PI * 2; out.push(H.sphere(r * 0.045, 6).at(w * 0.42, Math.cos(a) * r * 0.93, Math.sin(a) * r * 0.93).color(iron).pbr(0.4, 0.9).lod(0)); }
  out.push(H.cyl(r * 0.84, r * 0.84, w * 0.2, 10).rot(0, 0, 90).color(tone(wood, 0, 0, -0.04)).pbr(0.85).from(3));
  return out;
}
/** a planked deck in the XZ plane, top at y, planks running along Z. Returns hard pieces. */
function planks(w, len, y, th, n, wood, z0 = 0, seed = 1) {
  const out = [], r = rng(seed), pw = w / n;
  for (let i = 0; i < n; i++) out.push(bx(pw - 0.008, th, len - r() * 0.03).at(-w / 2 + pw * (i + 0.5), y - th / 2 - r() * 0.004, z0 + (r() - 0.5) * 0.012).color(tone(wood, 0, 0, (r() - 0.5) * 0.06)).pbr(0.82));
  return out;
}
/** a bell about its hanging point: mouth down, clapper inside. Returns hard pieces. */
function bellParts(r, h, metal) {
  const out = [];
  out.push(H.lathe([[r * 0.12, 0], [r * 0.45, -h * 0.06], [r * 0.6, -h * 0.3], [r * 0.68, -h * 0.62], [r * 0.9, -h * 0.9], [r, -h], [r * 0.9, -h * 0.98], [r * 0.6, -h * 0.6]], 16).color(metal).pbr(0.32, 0.9));
  out.push(H.torus(r * 0.16, r * 0.05, 8, 5).at(0, r * 0.1, 0).color(metal).pbr(0.35, 0.9).lod(1), H.torus(r * 0.71, r * 0.035, 16, 4).rot(90, 0, 0).at(0, -h * 0.66, 0).color(tone(metal, 0, 0, 0.08)).pbr(0.3, 0.9).lod(1));
  out.push(H.cyl(r * 0.05, r * 0.05, h * 0.7, 5).at(0, -h * 0.55, 0).color(0x3a3430).pbr(0.5, 0.8).lod(1), H.sphere(r * 0.16, 8).at(0, -h * 0.95, 0).color(0x3a3430).pbr(0.5, 0.8));
  return out;
}

// =====================================================================================
//  SEAL-ENGINE
// =====================================================================================
const ENG = { ax: 0.19, az: 0.4, la: 0.34, slack: 14 * DEG, drawn: 50 * DEG, nock: -0.1, y: 0.6 };
function sealEngine(def, o = {}) {
  const WOOD = col(o.wood, 0x3a3a3c), IRON = col(o.iron, 0x8a9298), CLOTH = col(o.cloth, 0xc89a2a), GLOW = col(o.glow, 0x4ae0a0);
  const DARK = 0x3c3a3a, BRONZE = 0xb07a34, ROPE = 0xb8a070, TAR = tone(WOOD, 0, 0, -0.05);
  const N = rigOf();
  const fe = (h) => h.color(IRON).pbr(0.42, 0.85);
  N('root', null, [0, 0, 0]);
  const B = N('body', 'root', [0, 0.25, 0], { rig: 'body' });
  // the tarred bed: planks on two long sills, rails, iron straps
  B.hard.push(planks(0.74, 1.3, 0.32, 0.05, 6, WOOD, 0, 7));
  for (const sx of [1, -1]) {
    B.hard.push(H.box(0.07, 0.09, 1.38, 0.01).at(sx * 0.28, 0.23, 0).color(TAR).pbr(0.85), H.box(0.045, 0.06, 1.34, 0.008).at(sx * 0.37, 0.35, 0).color(TAR).pbr(0.85));
    for (const z of [-0.55, -0.18, 0.18, 0.55]) B.hard.push(fe(bx(0.03, 0.1, 0.05).at(sx * 0.385, 0.32, z)).lod(1));
  }
  for (const z of [-0.62, 0.62]) B.hard.push(H.box(0.78, 0.07, 0.05, 0.008).at(0, 0.335, z).color(TAR).pbr(0.85), fe(bx(0.8, 0.02, 0.06).at(0, 0.375, z)).lod(1));
  for (const z of [-0.42, 0.42]) B.hard.push(H.box(0.86, 0.06, 0.07, 0.01).at(0, 0.2, z).color(TAR).pbr(0.85));
  // a tow-pole and ring at the front
  B.hard.push(H.box(0.05, 0.05, 0.3, 0.008).rot(8, 0, 0).at(0, 0.21, 0.78).color(TAR).pbr(0.85), fe(H.torus(0.03, 0.008, 10, 5).at(0, 0.19, 0.94)));
  // four iron-shod wheels
  [[0.44, 0.42], [-0.44, 0.42], [0.44, -0.42], [-0.44, -0.42]].forEach(([x, z], i) => {
    const W = N(`wheel${i}`, 'root', [x, 0.2, z], { rig: 'wheels' });
    W.hard.push(wheelParts(0.2, 0.05, tone(WOOD, 0, 0, 0.03), IRON, 8).map((h) => h.at(x, 0.2, z)));
  });

  // the torsion bolt-thrower, laid a little nose-up
  const { ax, az, la, y: GY } = ENG, G = N('gun', 'body', [0, 0.36, 0.3], { rot: [-7, 0, 0] });
  // a trestle under the frame
  for (const sx of [1, -1]) B.hard.push(H.box(0.05, 0.2, 0.06, 0.008).rot(0, 0, sx * 14).at(sx * 0.2, 0.42, 0.36).color(TAR).pbr(0.85), H.box(0.05, 0.2, 0.06, 0.008).rot(0, 0, sx * 10).at(sx * 0.1, 0.42, -0.1).color(TAR).pbr(0.85));
  // the frame: two beams clamping two skeins of rope
  for (const dy of [-0.115, 0.115]) G.hard.push(H.box(0.6, 0.045, 0.13, 0.01).at(0, GY + dy, az).color(TAR).pbr(0.85), fe(bx(0.62, 0.012, 0.14).at(0, GY + dy * 1.22, az)).lod(1));
  for (const sx of [1, -1]) {
    G.hard.push(H.cyl(0.042, 0.042, 0.2, 10).at(sx * ax, GY, az).color(ROPE).pbr(0.95).shade((x, y, z) => (Math.sin(Math.atan2(z, x) * 7 + y * 30) > 0.3 ? rgb(tone(ROPE, 0, 0, -0.12)) : null)));
    for (const dy of [-0.15, 0.15]) G.hard.push(fe(H.cyl(0.05, 0.05, 0.02, 10).at(sx * ax, GY + dy, az)), fe(bx(0.13, 0.016, 0.022).rot(0, 35 * sx, 0).at(sx * ax, GY + dy * 1.13, az)).lod(1));
    G.hard.push(H.box(0.05, 0.22, 0.11, 0.008).at(sx * 0.3, GY, az).color(TAR).pbr(0.85), H.box(0.04, 0.22, 0.09, 0.008).at(sx * 0.07, GY, az).color(TAR).pbr(0.85));
    // the throwing arm, authored drawn
    const th = ENG.drawn, tip = [sx * (ax + la * Math.cos(th)), GY, az - la * Math.sin(th)];
    const A = N(`bow${sx > 0 ? 'L' : 'R'}`, 'gun', [sx * ax, GY, az], { rig: 'bowarms' });
    A.hard.push(rod([sx * ax, GY, az], tip, 0.022, tone(WOOD, 0.02, 0.1, 0.1), 7, 0.014).pbr(0.75), fe(H.sphere(0.02, 7).at(...tip)), fe(H.cyl(0.03, 0.03, 0.05, 8).at(sx * ax, GY, az)).lod(1));
    const nk = [0, GY, ENG.nock], d = sub3(nk, tip), L = len3(d);
    const St = N(`string${sx > 0 ? 'L' : 'R'}`, 'gun', tip, { rig: 'strings', rot: [0, Math.atan2(d[0], d[2]) / DEG, 0] });
    St.hard.push(H.cyl(0.006, 0.006, L, 5).rot(90, 0, 0).at(0, 0, L / 2).at(...tip).color(ROPE).pbr(0.9));
  }
  // the slider and trough, the windlass behind it
  G.hard.push(H.box(0.1, 0.05, 0.95, 0.008).at(0, GY - 0.045, 0.2).color(TAR).pbr(0.85), bx(0.03, 0.03, 0.9).at(0.04, GY - 0.012, 0.2).color(tone(WOOD, 0, 0, 0.05)).pbr(0.8).lod(1), bx(0.03, 0.03, 0.9).at(-0.04, GY - 0.012, 0.2).color(tone(WOOD, 0, 0, 0.05)).pbr(0.8).lod(1));
  G.hard.push(fe(bx(0.12, 0.02, 0.05).at(0, GY - 0.012, 0.62)), fe(bx(0.06, 0.04, 0.05).at(0, GY + 0.005, ENG.nock - 0.02)));
  for (const sx of [1, -1]) G.hard.push(bx(0.03, 0.12, 0.06).at(sx * 0.09, GY - 0.03, -0.24).color(TAR).pbr(0.85));
  const Cr = N('crank', 'gun', [0, GY - 0.01, -0.24], { rig: 'crank' });
  Cr.hard.push(H.cyl(0.035, 0.035, 0.15, 10).rot(0, 0, 90).at(0, GY - 0.01, -0.24).color(ROPE).pbr(0.95), fe(H.cyl(0.012, 0.012, 0.36, 6).rot(0, 0, 90).at(0, GY - 0.01, -0.24)));
  for (const sx of [1, -1]) Cr.hard.push(fe(bx(0.014, 0.16, 0.022).at(sx * 0.17, GY - 0.01, -0.24)), H.cyl(0.012, 0.012, 0.07, 6).rot(0, 0, 90).at(sx * 0.2, GY - 0.01 + sx * 0.07, -0.24).color(tone(WOOD, 0.02, 0.1, 0.1)).pbr(0.8));
  // the bolt: a barbed iron stake with a ward-lamp head
  const stake = (len, s = 1) => {
    const out = [fe(H.cyl(0.011 * s, 0.014 * s, len, 6).at(0, len / 2, 0)), keep(H.sphere(0.03 * s, 8).scale(1, 1.3, 1).at(0, len + 0.01, 0).color(GLOW).glow(1.6).pbr(0.3))];
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; out.push(fe(H.tube([[Math.cos(a) * 0.012 * s, len - 0.04, Math.sin(a) * 0.012 * s], [Math.cos(a) * 0.04 * s, len + 0.01, Math.sin(a) * 0.04 * s], [0, len + 0.07 * s, 0]], 0.005 * s, 6, 4)).lod(1)); }
    out.push(fe(H.cone(0.016 * s, 0.07 * s, 6).at(0, len + 0.085 * s, 0)));
    for (const [yy, sg] of [[len - 0.1, 1], [len - 0.16, -1], [len - 0.22, 1]]) out.push(fe(H.cone(0.01 * s, 0.05 * s, 4).rot(0, 0, sg * 140).at(sg * 0.02 * s, yy, 0)).lod(1));
    return out;
  };
  const Bo = N('bolt', 'gun', [0, GY + 0.012, ENG.nock], { rig: 'bolt' });
  Bo.hard.push(stake(0.74, 1.25).map((h) => h.rot(90, 0, 0).at(0, GY + 0.012, ENG.nock)));

  // a bronze bell in an A-frame at the rear
  const BX = -0.24, BZ = -0.5;
  for (const dz of [-0.1, 0.1]) B.hard.push(bx(0.035, 0.5, 0.035).rot(dz * 130, 0, 0).at(BX, 0.56, BZ + dz).color(TAR).pbr(0.85));
  B.hard.push(bx(0.2, 0.035, 0.035).at(BX, 0.8, BZ).color(TAR).pbr(0.85));
  const Bl = N('bell', 'body', [BX, 0.78, BZ], { rig: 'bell' });
  Bl.hard.push(bellParts(0.085, 0.16, BRONZE).map((h) => h.at(BX, 0.775, BZ)));
  // a brazier of ward-ash
  const ZX = -0.25, ZZ = -0.02, Bz = N('brazier', 'body', [ZX, 0.32, ZZ], { detail: 0.9 });
  Bz.hard.push(H.lathe([[0.02, 0.5], [0.085, 0.52], [0.1, 0.57], [0.105, 0.6], [0.09, 0.6], [0.08, 0.545], [0.001, 0.535]], 12).at(ZX, 0, ZZ).color(DARK).pbr(0.55, 0.8));
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.5; Bz.hard.push(rod([ZX + Math.cos(a) * 0.09, 0.32, ZZ + Math.sin(a) * 0.09], [ZX + Math.cos(a) * 0.035, 0.52, ZZ + Math.sin(a) * 0.035], 0.008, DARK, 5).pbr(0.55, 0.8)); }
  Bz.prims.push(S.ellipsoid(0.08, 0.035, 0.08).at(ZX, 0.59, ZZ).color(mix(GLOW, 0x2a3a30, 0.45)).glow(0.8).bump(0.012, 60, 'rock').tint(0.5, 70));
  Bz.hard.push(keep(H.cone(0.03, 0.1, 5).at(ZX - 0.01, 0.66, ZZ).color(GLOW).glow(1.5)), H.cone(0.02, 0.07, 5).at(ZX + 0.03, 0.645, ZZ + 0.02).color(mix(GLOW, 0xffffff, 0.3)).glow(1.5).lod(1));
  // a rack of spare stakes along the right rail
  B.hard.push(bx(0.05, 0.03, 0.36).at(0.33, 0.56, -0.02).color(TAR).pbr(0.85));
  for (const z of [-0.18, 0.14]) B.hard.push(bx(0.035, 0.26, 0.035).at(0.33, 0.45, z).color(TAR).pbr(0.85));
  for (let i = 0; i < 4; i++) B.hard.push(stake(0.42, 0.9).map((h) => h.rot(0, i * 50, -4).at(0.3, 0.33, -0.14 + i * 0.08)).map((h, j) => (j > 1 ? h.lod(1) : h)));
  // coiled rope and a pail on the bed
  B.hard.push(H.torus(0.06, 0.016, 12, 5).rot(90, 0, 0).at(0.2, 0.335, 0.5).color(ROPE).pbr(0.95).lod(1), H.torus(0.045, 0.016, 12, 5).rot(90, 0, 0).at(0.2, 0.36, 0.5).color(ROPE).pbr(0.95).lod(1));
  B.hard.push(H.cyl(0.05, 0.04, 0.08, 10).at(-0.26, 0.36, 0.5).color(tone(WOOD, 0.02, 0.08, 0.12)).pbr(0.8).lod(1));

  // the crew of two in ochre oilskins: the windlass hand (stock keys) and the stake-bearer
  const CC = { skin: 0xd8a888, coat: CLOTH, trim: tone(CLOTH, 0, -0.1, -0.2), hat: tone(CLOTH, 0, -0.05, -0.08), boot: 0x2a2624 };
  crewman(N, 'crew1', 'body', [0.02, 0.32, -0.42], 0, CC, { s: 0.84, detail: 0.9, hat: 'brim', cape: tone(CLOTH, 0, -0.08, -0.14), beard: 0x5a4a3a, keys: { root: 'crew', torso: 'torso', head: 'head', arms: 'arms', fore: 'forearms' } });
  crewman(N, 'crew2', 'body', [0.25, 0.32, -0.47], -24, { ...CC, skin: 0xc89878, coat: tone(CLOTH, 0.01, 0, -0.05) }, { s: 0.8, detail: 0.9, hat: 'brim', cape: tone(CLOTH, 0, -0.08, -0.14), keys: { root: 'crew', torso: 'c2torso', head: 'c2head', arms: 'c2arms', fore: 'c2fore' },
    tool: (p, sx) => (sx < 0 ? stake(0.5, 0.8).map((h, j) => (j > 1 ? h.lod(1) : h).at(p[0], p[1] - 0.14, p[2] + 0.02)) : null) });
  return { kind: 'yfb.engine', attack: 'shoot', seated: true, nodes: finish(steepen(N.nodes, { tiny: 0.02, small: 0.045, mid: 0.09 })) };
}

/**
 * The seal-engine rolls with its bell swinging. It stands cocked: on the attack the windlass hand trips it, the arms
 * snap forward, the stake flies, the carriage kicks back, and the crew wind it down again and set a new stake.
 * Death: a wheel goes, the bed lists, the skeins go slack and the crew drop.
 */
function engineAnim(rig, inner, c, base) {
  const { R, P, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, dead = c.dead > 0;
  const mv = c.moving && !dead ? 1 : 0, a = dead ? -1 : c.atk, de = dead ? smooth(c.dead * 1.5) : 0;
  settle(inner);
  (rig.wheels || []).forEach((w, i) => { R(w, mv ? t * 5 : 0, 0, dead && i === 0 ? 1.2 * de : 0); P(w, dead && i === 0 ? 0.12 * de : 0, dead && i === 0 ? -0.12 * de : 0, 0); });
  const D = dead ? 1 - de : a >= 0 ? keys(a, [[0, 1], [0.42, 1], [0.47, 0], [0.62, 0], [0.95, 1], [1, 1]]) : 1;
  const th = lerp(ENG.slack, ENG.drawn, D), zSlack = ENG.az - ENG.la * Math.sin(ENG.slack), zn = lerp(zSlack, ENG.nock, D);
  (rig.bowarms || []).forEach((arm, i) => {
    const sx = sgn(arm, i);
    R(arm, 0, -sx * (ENG.drawn - th));
    const st = rig.strings && rig.strings[i];
    if (!st) return;
    const tx = sx * (ENG.ax + ENG.la * Math.cos(th)), tz = ENG.az - ENG.la * Math.sin(th), tx0 = sx * (ENG.ax + ENG.la * Math.cos(ENG.drawn)), tz0 = ENG.az - ENG.la * Math.sin(ENG.drawn);
    P(st, tx - tx0, 0, tz - tz0);
    st.rotation.y = Math.atan2(-tx, zn - tz);
    st.scale.z = Math.hypot(tx, zn - tz) / Math.hypot(tx0, ENG.nock - tz0);
  });
  const bolt = rig.bolt && rig.bolt[0];
  if (bolt) {
    const fly = a >= 0.45 && a < 0.62 ? (a - 0.45) / 0.17 : 0, gone = a >= 0.62 && a < 0.86;
    P(bolt, 0, 0, fly * 2.2);
    bolt.scale.setScalar(gone || fly > 0.9 ? 0.001 : 1);
  }
  if (rig.crank) R(rig.crank[0], (1 - D) * 9 + (dead ? 0 : 0));
  const kick = a >= 0 ? keys(a, [[0, 0], [0.45, 0], [0.5, 1], [0.8, 0], [1, 0]]) : 0;
  P(rig.body, 0, 0, -0.06 * kick);
  R(rig.body, -0.03 * kick, 0, mv * Math.sin(t * 5.3 + ph) * 0.012);
  if (rig.bell) R(rig.bell[0], (mv * Math.sin(t * 5 + ph) * 0.35 + kick * 0.7 * Math.sin(t * 16) + Math.sin(t * 1.4 + ph) * 0.03) * (dead ? 0 : 1) + 0.4 * de);
  poseCrew(rig, c, base, 2, 'cast', dead);
  // the windlass hand winds it down again
  if (a >= 0.62 && a < 0.95 && rig.arms) { const w = (1 - D) * 9; rig.arms.forEach((ar, i) => { ar.rotation.x = -1.0 + 0.3 * Math.sin(w + i * Math.PI); }); (rig.forearms || []).forEach((f, i) => { f.rotation.x = -0.8 - 0.3 * Math.cos(w + i * Math.PI); }); if (rig.torso) rig.torso.rotation.x = 0.25; }
  (rig.crew || []).forEach((cr, i) => {
    R(cr, dead ? (i ? 1 : -1) * 1.45 * de : 0, 0, dead ? (i ? 0.3 : -0.4) * de : 0);
    P(cr, dead ? (i ? 0.12 : -0.1) * de : 0, dead ? -0.02 * de : mv * Math.abs(Math.sin(t * 5.3 + ph + i)) * 0.006, 0);
  });
  inner.position.y = (mv * Math.abs(Math.sin(t * 5.3 + ph)) * 0.006 - 0.05 * de - Math.max(0, c.dead - 0.8) * 0.5) * s;
  inner.rotation.z = 0.2 * de;
  inner.rotation.x = -0.05 * de;
}

// =====================================================================================
//  LAMPWING HERALD
// =====================================================================================
/** one long narrow wing in the XY plane: root at the origin, spar toward +X raised by `rise` degrees. Returns hard pieces. */
function vellumWing(L, chord, rise, gilt, vellum, seed) {
  const ca = Math.cos(rise * DEG), sa = Math.sin(rise * DEG), out = [];
  const spar = (u) => [L * u * ca - sa * 0.07 * L * Math.sin(u * Math.PI), L * u * sa + ca * 0.07 * L * Math.sin(u * Math.PI), 0];
  const ch = (u) => chord * Math.pow(Math.sin(Math.PI * (0.1 + 0.9 * u)), 0.55) * (1 - 0.35 * u) * (1 + 0.1 * Math.cos(u * 12 * Math.PI));
  const trail = (u) => { const p = spar(u), c = ch(u); return [p[0] + sa * c - 0.12 * c, p[1] - ca * c, -0.012 * Math.sin(u * 9)]; };
  const cg = rgb(gilt), cv = rgb(vellum), ink = rgb(0x6a5a48);
  const paint = (u, v) => {
    if (v < 0.1) return cg;
    const rib = Math.abs(((u * 6) % 1) - 0.5) < 0.04 ? 0.5 : 0, row = Math.round(v * 16), line = row % 3 === 1 && v > 0.2 && v < 0.9 && u > 0.06 && noise3(u * 46, row * 1.7, seed) > 0.36 ? 0.5 : 0;
    return mixRgb(mixRgb(cv, cg, Math.max(rib, v > 0.94 ? 0.7 : 0)), ink, line);
  };
  out.push(skin(spar, trail, 48, 16, paint, { rough: 0.6 }).glow(0.32).lod(0), skin(spar, trail, 24, 8, paint, { rough: 0.6 }).glow(0.32).lod(1).from(1), skin(spar, trail, 12, 4, paint, { rough: 0.6 }).glow(0.32).from(2));
  out.push(H.tube([0, 0.2, 0.45, 0.72, 1].map(spar), [0.017, 0.015, 0.012, 0.008, 0.003], 10, 5).color(gilt).pbr(0.3, 0.95));
  for (let i = 1; i <= 5; i++) { const u = i / 6; out.push(H.tube([spar(u), lerp3(spar(u), trail(u), 0.5), trail(u)], 0.004, 4, 4).color(gilt).pbr(0.3, 0.95).lod(1)); }
  out.push(H.sphere(0.024, 8).at(0, 0, 0).color(gilt).pbr(0.3, 0.95));
  return out;
}
function lampwing(def, o = {}) {
  const BRASS = col(o.brass, 0xe8c040), GLASS = col(o.glass, 0xfff2b0), WING = col(o.wing, 0xf0ead8), GLOW = col(o.glow, 0xffe08a);
  const DEEP = tone(BRASS, -0.02, -0.1, -0.2), WAX = 0xa8262a, PARCH = 0xe8dcb8, LIGHT = mix(GLOW, 0xffb050, 0.35);
  const N = rigOf();
  const br = (h, d = 0) => h.color(d ? DEEP : BRASS).pbr(0.3, 0.95);
  N('root', null, [0, 0, 0]);
  const B = N('body', 'root', [0, 0.8, 0], { rig: 'body' });
  // the carrying ring, finial and hexagonal cap
  B.hard.push(br(H.torus(0.045, 0.011, 14, 6).at(0, 1.3, 0)), br(H.sphere(0.03, 10).at(0, 1.235, 0)), br(H.cyl(0.012, 0.02, 0.05, 6).at(0, 1.2, 0)).lod(1));
  B.hard.push(br(H.lathe([[0.02, 1.19], [0.05, 1.16], [0.075, 1.1], [0.15, 1.04], [0.215, 1.005], [0.215, 0.985], [0.18, 0.975]], 6)));
  B.hard.push(br(H.lathe([[0.06, 1.14], [0.085, 1.125], [0.085, 1.105], [0.06, 1.09]], 6), 1).lod(1));
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + Math.PI / 6; B.hard.push(br(H.sphere(0.016, 6).at(Math.cos(a) * 0.205, 0.975, Math.sin(a) * 0.205), 1).lod(1), H.sphere(0.012, 6).at(Math.cos(a) * 0.115, 1.075, Math.sin(a) * 0.115).color(LIGHT).glow(1.4).lod(1)); }
  // the cage: six posts, two bands, six glowing panes with tracery
  B.hard.push(br(H.lathe([[0.17, 0.985], [0.185, 0.97], [0.185, 0.945], [0.17, 0.935]], 6), 1), br(H.lathe([[0.17, 0.665], [0.19, 0.655], [0.19, 0.62], [0.17, 0.61]], 6), 1));
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2 + Math.PI / 6, am = a + Math.PI / 6, ca = Math.cos(am), sa = Math.sin(am), yaw = (Math.PI / 2 - am) / DEG;
    B.hard.push(br(bx(0.022, 0.3, 0.022).rot(0, -a / DEG, 0).at(Math.cos(a) * 0.178, 0.8, Math.sin(a) * 0.178)));
    B.hard.push(keep(bx(0.165, 0.29, 0.004).rot(0, yaw, 0).at(ca * 0.148, 0.8, sa * 0.148).color(GLASS).glow(1.15).pbr(0.15)));
    B.hard.push(br(H.torus(0.055, 0.006, 10, 4, Math.PI).rot(0, yaw, 0).at(ca * 0.153, 0.86, sa * 0.153)).lod(1), br(bx(0.008, 0.2, 0.008).rot(0, yaw, 0).at(ca * 0.153, 0.76, sa * 0.153)).lod(1));
    B.hard.push(br(bx(0.12, 0.008, 0.008).rot(0, yaw, 0).at(ca * 0.153, 0.73, sa * 0.153)).lod(0));
  }
  // the censer bowl with its pierced band, and the drip below
  B.hard.push(br(H.lathe([[0.17, 0.615], [0.195, 0.59], [0.185, 0.53], [0.14, 0.47], [0.075, 0.43], [0.035, 0.42], [0.03, 0.39], [0.001, 0.385]], 12)));
  B.hard.push(br(H.torus(0.193, 0.009, 18, 5).rot(90, 0, 0).at(0, 0.588, 0), 1).lod(1), br(H.torus(0.115, 0.007, 14, 4).rot(90, 0, 0).at(0, 0.452, 0), 1).lod(1));
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; B.hard.push(H.sphere(0.013, 6).scale(1, 1.5, 1).at(Math.cos(a) * 0.184, 0.548, Math.sin(a) * 0.184).color(LIGHT).glow(1.4).lod(1)); }
  // little bells on chains from the corners of the cap, and scrollwork on the bowl
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2 + Math.PI / 6, x = Math.cos(a) * 0.213, z = Math.sin(a) * 0.213, am = a + Math.PI / 6;
    B.hard.push(chain([[x, 0.985, z], [x * 1.04, 0.93, z * 1.04]], 0.006, DEEP, 0), br(H.cone(0.014, 0.03, 6).at(x * 1.04, 0.905, z * 1.04)).lod(1));
    B.hard.push(br(H.torus(0.026, 0.005, 10, 4, Math.PI * 1.5).rot(0, (Math.PI / 2 - am) / DEG, 0).at(Math.cos(am) * 0.176, 0.505, Math.sin(am) * 0.176), 1).lod(1));
    B.hard.push(br(H.sphere(0.011, 6).at(Math.cos(a) * 0.192, 0.64, Math.sin(a) * 0.192)).lod(1), br(H.cone(0.01, 0.03, 5).at(Math.cos(a) * 0.178, 1.0, Math.sin(a) * 0.178)).lod(1));
  }
  // a thin gilt halo standing behind the lantern
  B.hard.push(br(H.torus(0.3, 0.007, 30, 4).at(0, 0.8, -0.03)).lod(2));
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2 + 0.26; B.hard.push(br(H.cone(0.012, 0.07, 4).rot(0, 0, a / DEG - 90).at(Math.cos(a) * 0.335, 0.8 + Math.sin(a) * 0.335, -0.03)).lod(1)); }
  // the light itself
  const Co = N('core', 'body', [0, 0.8, 0], { rig: 'core' });
  Co.hard.push(keep(H.sphere(0.1, 12).scale(1, 1.25, 1).at(0, 0.8, 0).color(LIGHT).glow(1.7).pbr(0.3)));
  // the clapper
  const Cl = N('clapper', 'body', [0, 0.39, 0], { rig: 'clapper' });
  Cl.hard.push(chain([[0, 0.39, 0], [0, 0.29, 0]], 0.009, DEEP, 0), br(H.cyl(0.006, 0.01, 0.1, 6).at(0, 0.25, 0)));
  Cl.hard.push(br(H.lathe([[0.001, 0.21], [0.03, 0.19], [0.04, 0.155], [0.025, 0.125], [0.001, 0.115]], 10)), H.cone(0.012, 0.07, 6).rot(180, 0, 0).at(0, 0.085, 0).color(WAX).pbr(0.8).lod(1));
  // the seal and its strip of written parchment
  B.hard.push(H.cyl(0.04, 0.04, 0.014, 12).rot(0, 0, 90).rot(0, -60, 0).at(0.1, 0.55, 0.165).color(WAX).pbr(0.5), br(H.cyl(0.018, 0.018, 0.02, 8).rot(0, 0, 90).rot(0, -60, 0).at(0.103, 0.55, 0.17)).lod(1));
  const pc = rgb(PARCH), ink = rgb(0x4a3a2a);
  let prev = 'body';
  for (let i = 0; i < 3; i++) {
    const y0 = 0.53 - i * 0.14, Sc = N(`scroll${i}`, prev, [0.105, y0, 0.175], { rig: 'scroll' });
    Sc.hard.push(H.sheet(0.075, 0.145, 2, 4, (u, v) => [0, 0, 0.012 * Math.sin(v * 3 + i)]).shade((x, y) => (Math.abs(x) < 0.028 && Math.sin((y + i * 0.145) * 150) > 0.35 ? ink : pc)).color(PARCH).pbr(0.85).rot(0, 30, 0).at(0.105, y0 - 0.07, 0.175));
    prev = `scroll${i}`;
  }
  // four wings: the upper pair longer and raised, the lower pair shorter and drooping
  [[0.185, 0.97, 1.0, 0.24, 24, 'U'], [0.185, 0.64, 0.78, 0.2, -14, 'D']].forEach(([x, y, L, ch, rise, tag], k) => {
    for (const sx of [1, -1]) {
      const W = N(`wing${tag}${sx > 0 ? 'L' : 'R'}`, 'body', [sx * x, y, -0.04], { rig: 'wings' });
      W.hard.push(vellumWing(L, ch, rise, BRASS, WING, 3 + k * 7 + (sx > 0 ? 0 : 3)).map((h) => (sx > 0 ? h : h.mirrorX()).at(sx * x, y, -0.04)));
    }
  });
  return { kind: 'yfb.lampwing', attack: 'cast', nodes: finish(steepen(N.nodes, { tiny: 0.02, small: 0.04, mid: 0.07 })) };
}

/**
 * The lampwing hangs in the air on four slow wings beating in opposed pairs, swaying like a censer, its clapper and
 * parchment trailing. Attack: the wings throw wide and the light swells out through the panes in a pulse.
 * Death: the light gutters, the wings fold and it drops on its side.
 */
function lampwingAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, dead = c.dead > 0;
  const mv = c.moving && !dead ? 1 : 0, a = dead ? -1 : c.atk, de = dead ? smooth(c.dead * 1.5) : 0;
  settle(inner);
  const beat = t * (3.4 + 1.6 * mv) + ph, f = Math.sin(beat);
  const pulse = a >= 0 ? keys(a, [[0, 0], [0.36, -0.25], [0.5, 1], [0.72, 0.5], [1, 0]]) : 0;
  (rig.wings || []).forEach((w, i) => {
    const sg = sgn(w, i), low = i >= 2;
    const z = dead ? -1.25 * de : (low ? -1 : 1) * f * 0.3 + (low ? -0.05 : 0.08) + 0.35 * pulse * (low ? -1 : 1);
    R(w, 0, sg * (0.16 * Math.cos(beat) * (low ? -1 : 1) - 0.2 * mv - 0.5 * de), sg * z);
  });
  if (rig.core) rig.core.scale.setScalar(dead ? Math.max(0.2, 1 - de) : 1 + 1.35 * Math.max(0, pulse) - 0.25 * Math.max(0, -pulse) + 0.05 * Math.sin(t * 6 + ph));
  R(rig.body, 0.05 * Math.sin(t * 1.7 + ph) + 0.16 * mv - 0.1 * pulse, a >= 0 ? pulse * 0.5 : Math.sin(t * 0.5 + ph) * 0.25, 0.04 * Math.sin(t * 1.3 + ph * 2));
  if (rig.clapper) R(rig.clapper[0], 0.25 * Math.sin(t * 2.6 + ph) + 0.3 * mv + 0.5 * pulse * Math.sin(t * 20), 0, 0.15 * Math.cos(t * 2.1 + ph));
  (rig.scroll || []).forEach((sc, i) => R(sc, (0.22 * mv + 0.12 * Math.sin(t * 3 + ph - i * 0.9) * (0.5 + mv) + 0.3 * Math.max(0, pulse)) * (dead ? 0 : 1) + 0.4 * de, 0, 0.08 * Math.sin(t * 2.3 + ph - i)));
  inner.position.y = (dead ? 0.2 * de - Math.max(0, c.dead - 0.7) * 0.5 : 0.05 * Math.cos(beat) + 0.08 * Math.max(0, pulse)) * s;
  inner.rotation.z = (Math.sin(ph * 5) > 0 ? 1 : -1) * 1.45 * de;
  inner.rotation.x = -0.15 * de;
}

// =====================================================================================
//  MARBLE ARBITER
// =====================================================================================
/** marble veins: thin slabs that paint a line wherever they cross the surface */
function veins(n, c, size, seed, color) {
  const r = rng(seed), out = [];
  for (let i = 0; i < n; i++) out.push(S.box(size * (0.5 + r() * 0.7), 0.006 + r() * 0.006, size * (0.5 + r() * 0.7), 0).rot(r() * 180, r() * 180, r() * 180).at(c[0] + (r() - 0.5) * size * 0.7, c[1] + (r() - 0.5) * size, c[2] + (r() - 0.5) * size * 0.7).color(color).paint(0.004));
  return out;
}
function marbleArbiter(def, o = {}) {
  const STONE = col(o.stone, 0xe8e0d0), VEIN = col(o.vein, 0xb8b0a8), GILT = col(o.gilt, 0xe8c040), CLOTH = col(o.cloth, 0x26262e), GLOW = col(o.glow, 0xffe08a);
  const SHADE = mix(STONE, VEIN, 0.45), DEEP = tone(GILT, -0.02, -0.1, -0.2);
  const N = rigOf();
  const st = (q) => q.color(STONE).pbr(0.34).tint(0.05, 7);
  const gd = (h) => h.color(GILT).pbr(0.3, 0.95);
  N('root', null, [0, 0, 0]);
  // the robe from the waist down: deep carved folds on a hem like a plinth
  const Bs = N('base', 'root', [0, 0, 0], { rig: 'base', detail: 0.66, minRes: 17 });
  Bs.prims.push(st(S.cone(0.3, 0.19, 0.56, 0.02).at(0, 0.38, 0)));
  for (let i = 0; i < 11; i++) {
    const a = i / 11 * Math.PI * 2 + 0.2, w = 0.035 + (i % 3) * 0.012, sw = Math.sin(i * 2.3) * 0.05;
    Bs.prims.push(st(S.capsule([Math.cos(a) * 0.185, 0.64, Math.sin(a) * 0.17], [Math.cos(a + sw) * 0.3, 0.13, Math.sin(a + sw) * 0.29], w * 0.7, w * 1.25).blend(0.022)));
  }
  Bs.prims.push(st(S.cyl(0.345, 0.1, 0.012).at(0, 0.055, 0).blend(0.012)), st(S.cyl(0.36, 0.03, 0.008).at(0, 0.018, 0).blend(0.004)));
  Bs.prims.push(S.torus(0.345, 0.012).at(0, 0.098, 0).color(GILT).pbr(0.3, 0.9).paint(0.004, 0.002), S.torus(0.345, 0.008).at(0, 0.035, 0).color(GILT).pbr(0.3, 0.9).paint(0.004, 0.002));
  // stone shoes under the hem
  for (const sx of [1, -1]) Bs.prims.push(st(S.ellipsoid(0.06, 0.035, 0.09).at(sx * 0.09, 0.03, 0.31).blend(0.01)));
  Bs.prims.push(...veins(9, [0, 0.35, 0], 0.7, 11, VEIN));
  // chipped edges
  for (const [a, y, r] of [[0.4, 0.1, 0.035], [2.2, 0.02, 0.04], [3.9, 0.1, 0.03], [5.2, 0.05, 0.035], [1.3, 0.3, 0.03]]) Bs.prims.push(S.sphere(r).at(Math.cos(a) * 0.365, y, Math.sin(a) * 0.365).color(SHADE).bump(0.008, 50, 'rock').cut(0.004));
  // gilt lettering round the hem
  { const r = rng(5); for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; if (i % 8 === 7) continue; Bs.hard.push(gd(bx(0.012 + r() * 0.014, 0.034, 0.006).rot(0, 90 - a / DEG, 0).at(Math.cos(a) * 0.347, 0.066, Math.sin(a) * 0.347)).lod(1)); if (r() > 0.4) Bs.hard.push(gd(bx(0.03, 0.008, 0.006).rot(0, 90 - a / DEG, 0).at(Math.cos(a) * 0.347, 0.052 + r() * 0.028, Math.sin(a) * 0.347)).lod(0)); } }

  // the trunk
  const WY = 0.62, T = N('torso', 'root', [0, WY, 0], { rig: 'torso', detail: 0.7, minRes: 17 });
  T.prims.push(st(S.ellipsoid(0.21, 0.2, 0.145).at(0, 0.84, 0).bump(0.01, 11, 'fur')));
  T.prims.push(st(S.cone(0.2, 0.18, 0.2, 0.03).at(0, 0.66, 0).blend(0.04).bump(0.01, 11, 'fur')));
  T.prims.push(...S.mirrorX([st(S.ellipsoid(0.1, 0.085, 0.11).at(0.215, 0.955, 0).blend(0.04))]));
  T.prims.push(st(S.capsule([0, 0.98, 0], [0, 1.06, 0.005], 0.07, 0.06).blend(0.03)));
  // a carved girdle and collar
  T.prims.push(S.torus(0.19, 0.02).at(0, 0.66, 0).color(STONE).pbr(0.34).blend(0.012), S.torus(0.085, 0.025).rot(8, 0, 0).at(0, 1.0, 0.005).color(STONE).pbr(0.34).blend(0.012));
  T.prims.push(...veins(7, [0, 0.85, 0], 0.5, 23, VEIN));
  T.prims.push(S.sphere(0.035).at(0.26, 1.02, 0.05).color(SHADE).bump(0.008, 50, 'rock').cut(0.004), S.sphere(0.03).at(-0.1, 0.78, 0.145).color(SHADE).bump(0.008, 50, 'rock').cut(0.004));
  // a chain of office with the plumb device
  T.hard.push(gd(H.torus(0.13, 0.008, 22, 5).scale(1, 1.25, 1).rot(-62, 0, 0).at(0, 0.93, 0.07)).lod(1));
  T.hard.push(gd(H.cyl(0.035, 0.035, 0.012, 12).rot(90, 0, 0).at(0, 0.79, 0.152)), H.cone(0.014, 0.036, 4).rot(180, 0, 0).at(0, 0.785, 0.162).color(CLOTH).pbr(0.5).lod(1));
  // the black stole: real cloth over the shoulders, its ends swinging free
  const cl = (h) => h.color(CLOTH).pbr(0.85);
  for (const sx of [1, -1]) {
    T.hard.push(cl(H.tube([[sx * 0.1, 0.93, -0.15], [sx * 0.125, 1.03, -0.05], [sx * 0.12, 1.02, 0.06], [sx * 0.105, 0.9, 0.15], [sx * 0.1, 0.74, 0.155]], 0.042, 12, 6)).scale(1, 1, 0.9));
    const Sl = N(`stole${sx > 0 ? 'L' : 'R'}`, 'torso', [sx * 0.1, 0.75, 0.15], { rig: 'stole' });
    Sl.hard.push(cl(bx(0.085, 0.36, 0.014).at(sx * 0.1, 0.58, 0.16)), gd(bx(0.087, 0.012, 0.016).at(sx * 0.1, 0.44, 0.16)).lod(1), gd(bx(0.087, 0.006, 0.016).at(sx * 0.1, 0.46, 0.16)).lod(1));
    for (let i = 0; i < 5; i++) Sl.hard.push(gd(H.cyl(0.0035, 0.0035, 0.04, 4).at(sx * 0.1 + (i - 2) * 0.018, 0.385, 0.16)).lod(0));
    Sl.hard.push(gd(H.cone(0.016, 0.03, 4).rot(180, 0, 0).at(sx * 0.1, 0.5, 0.169)).lod(1));
  }

  // the head: a stern smooth face under a flat-topped cap, the hair in carved rolls
  const R = 0.086, hy = 1.125, Hd = N('head', 'torso', [0, 1.04, 0], { rig: 'head', detail: 1.25, minRes: 30 });
  Hd.prims.push(st(S.ellipsoid(R * 0.9, R * 1.12, R * 0.98).at(0, hy, 0)));
  Hd.prims.push(st(S.ellipsoid(R * 0.7, R * 0.55, R * 0.62).at(0, hy - R * 0.66, R * 0.26).blend(0.04)));
  Hd.prims.push(st(S.box(R * 1.5, R * 0.2, R * 0.3, R * 0.08).at(0, hy + R * 0.3, R * 0.84).blend(0.03)));
  Hd.prims.push(st(S.capsule([0, hy + R * 0.26, R * 0.94], [0, hy - R * 0.26, R * 1.12], R * 0.1, R * 0.15).blend(0.02)));
  Hd.prims.push(...S.mirrorX([S.ellipsoid(R * 0.24, R * 0.16, R * 0.16).at(R * 0.4, hy + R * 0.1, R * 0.86).color(SHADE).cut(0.012), st(S.ellipsoid(R * 0.19, R * 0.1, R * 0.1).at(R * 0.4, hy + R * 0.1, R * 0.8).blend(0.004))]));
  Hd.prims.push(S.box(R * 0.62, R * 0.035, R * 0.2, 0.002).at(0, hy - R * 0.58, R * 0.84).color(SHADE).cut(0.006));
  Hd.prims.push(...S.mirrorX([S.capsule([R * 0.3, hy - R * 0.3, R * 0.95], [R * 0.45, hy - R * 0.75, R * 0.8], R * 0.035).color(SHADE).paint(0.004, -0.004)]));
  for (const sx of [1, -1]) for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) Hd.prims.push(st(S.capsule([sx * R * (0.86 + j * 0.2), hy + R * (0.3 - i * 0.38), -R * 0.5 + j * R * 0.5], [sx * R * (0.86 + j * 0.2), hy + R * (0.3 - i * 0.38), R * 0.1 + j * R * 0.25], R * 0.2).blend(0.012)));
  Hd.prims.push(st(S.ellipsoid(R * 0.95, R * 1.0, R * 0.7).at(0, hy - R * 0.1, -R * 0.55).blend(0.03).bump(0.008, 26, 'ridges')));
  Hd.prims.push(st(S.cone(R * 0.96, R * 1.22, R * 0.8, R * 0.06).at(0, hy + R * 1.0, -R * 0.05).blend(0.008)));
  Hd.prims.push(S.torus(R * 0.98, R * 0.07).at(0, hy + R * 0.66, -R * 0.05).color(GILT).pbr(0.3, 0.9).paint(0.004, 0.004));
  Hd.prims.push(...veins(4, [0, hy, 0], 0.22, 31, VEIN));
  Hd.hard.push(gd(H.sphere(R * 0.14, 8).at(0, hy + R * 1.42, -R * 0.05)).lod(1));
  const Ey = N('eyes', 'head', [0, hy + R * 0.1, R * 0.8], { rig: 'eyes' });
  for (const sx of [1, -1]) Ey.hard.push(keep(H.sphere(R * 0.2, 8).scale(1, 0.6, 0.6).at(sx * R * 0.4, hy + R * 0.1, R * 0.84).color(GLOW).glow(1.8)));

  // the arms in wide carved sleeves
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', Sh = [sx * 0.265, 0.95, 0], El = [sx * 0.285, 0.7, 0], Wr = [sx * 0.285, 0.47, 0.01];
    const A = N(`arm${nm}`, 'torso', Sh, { rig: 'arms', detail: 0.66, minRes: 17 }), F = N(`fore${nm}`, `arm${nm}`, El, { rig: 'forearms', detail: 0.68, minRes: 17 });
    A.prims.push(st(S.capsule(Sh, El, 0.085, 0.075).bump(0.008, 12, 'fur')), st(S.sphere(0.09).at(...Sh).blend(0.02)), ...veins(3, lerp3(Sh, El, 0.5), 0.25, 41 + sx, VEIN));
    F.prims.push(st(S.sphere(0.076).at(...El)), st(S.capsule(El, [Wr[0], Wr[1] + 0.05, Wr[2]], 0.075, 0.1).blend(0.02).bump(0.008, 12, 'fur')));
    F.prims.push(S.cyl(0.085, 0.07, 0.01).at(Wr[0], Wr[1] + 0.03, Wr[2]).color(SHADE).cut(0.008));
    F.prims.push(st(S.capsule([Wr[0], Wr[1] + 0.07, Wr[2]], Wr, 0.045, 0.04)), st(S.ellipsoid(0.05, 0.06, 0.055).at(Wr[0], Wr[1] - 0.05, Wr[2] + 0.01).blend(0.015)));
    for (let i = 0; i < 4; i++) F.prims.push(st(S.capsule([Wr[0] - sx * 0.03 + sx * i * 0.021, Wr[1] - 0.06, Wr[2] + 0.05], [Wr[0] - sx * 0.03 + sx * i * 0.021, Wr[1] - 0.09, Wr[2] + 0.03], 0.012).blend(0.006)));
    F.prims.push(...veins(3, lerp3(El, Wr, 0.5), 0.25, 51 + sx, VEIN));
    const G = [Wr[0], Wr[1] - 0.06, Wr[2] + 0.02];
    if (sx < 0) {
      // the long-hafted gilt seal-hammer, carried head-up and forward
      const W = N('weaponR', 'foreR', G, { rig: 'weapon' }), d = norm3([0, 0.78, 0.63]), at = (k) => add3(G, mul3(d, k));
      W.hard.push(rod(at(-0.3), at(0.62), 0.017, 0x4a3524, 8).pbr(0.7), gd(H.cyl(0.024, 0.024, 0.05, 8)).rot(...frameEuler(d)).at(...at(-0.3)), gd(H.cyl(0.022, 0.022, 0.03, 8)).rot(...frameEuler(d)).at(...at(0.2)).lod(1));
      const hd = [gd(H.cyl(0.062, 0.062, 0.2, 12).rot(90, 0, 0)), gd(H.cyl(0.074, 0.074, 0.03, 12).rot(90, 0, 0).at(0, 0, 0.1)), gd(H.cyl(0.074, 0.074, 0.03, 12).rot(90, 0, 0).at(0, 0, -0.1)),
        H.cyl(0.06, 0.06, 0.012, 12).rot(90, 0, 0).at(0, 0, 0.12).color(DEEP).pbr(0.4, 0.9), gd(H.torus(0.035, 0.007, 12, 4).at(0, 0, 0.127)).lod(1), gd(bx(0.008, 0.07, 0.006).at(0, 0, 0.127)).lod(1),
        gd(H.cone(0.03, 0.09, 6).at(0, 0.11, 0)), gd(bx(0.05, 0.05, 0.05))];
      const e = frameEuler(d, [0, -0.63, 0.78]);
      W.hard.push(hd.map((h) => h.rot(e[0], e[1], e[2]).at(...at(0.66))));
    } else {
      // the tablet of the law, borne as a shield
      const Sd = N('shieldL', 'foreL', G, { rig: 'shield', detail: 0.7, minRes: 17 }), C = [G[0] + 0.02, G[1] + 0.1, G[2] + 0.085];
      Sd.prims.push(st(S.box(0.3, 0.42, 0.045, 0.012).at(...C)), st(S.cyl(0.15, 0.045, 0.01).rot(90, 0, 0).at(C[0], C[1] + 0.21, C[2]).blend(0.004)));
      for (let i = 0; i < 9; i++) Sd.prims.push(S.box(0.2 - (i % 3) * 0.03, 0.012, 0.03, 0.002).at(C[0] - (i % 3) * 0.015, C[1] + 0.18 - i * 0.042, C[2] + 0.022).color(GILT).pbr(0.3, 0.9).paint(0.003, -0.004));
      Sd.prims.push(S.sphere(0.04).at(C[0] + 0.15, C[1] - 0.2, C[2]).color(SHADE).bump(0.008, 50, 'rock').cut(0.004), S.sphere(0.03).at(C[0] - 0.15, C[1] + 0.12, C[2] + 0.02).color(SHADE).bump(0.008, 50, 'rock').cut(0.004), ...veins(3, C, 0.4, 61, VEIN));
    }
  }
  return { kind: 'yfb.arbiter', attack: 'swing', hold: 'one', nodes: finish(N.nodes) };
}

/**
 * The arbiter does not stride: it walks itself forward corner to corner like a statue being shifted, rocking and
 * turning on its hem. Its arms move slowly and its blank eyes light as it strikes. Death: it topples whole.
 */
function arbiterAnim(rig, inner, c, base) {
  const { R, P } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, dead = c.dead > 0;
  const mv = c.moving && !dead ? 1 : 0, a = dead ? -1 : c.atk;
  settle(inner);
  const g = t * 4.2 + ph, rock = Math.sin(g);
  _cu.t = t * 0.45; _cu.phase = ph; _cu.dead = c.dead; _cu.flying = false; _cu.moving = false; _cu.atk = a;
  base.upperBody(rig, _cu);
  if (rig.torso) { rig.torso.rotation.y += -0.16 * Math.cos(g) * mv; rig.torso.rotation.z += -0.05 * rock * mv; }
  if (rig.base) R(rig.base[0], 0, 0, 0);
  const lit = a >= 0.12 && a <= 0.85 ? Math.min(1, (a - 0.12) * 8, (0.85 - a) * 6) : 0;
  if (rig.eyes) rig.eyes[0].scale.setScalar(Math.max(0.001, lit));
  (rig.stole || []).forEach((st, i) => R(st, (0.1 * Math.sin(g * 0.5 + i) * mv + 0.02 * Math.sin(t * 1.3 + i + ph) + (a >= 0 ? 0.35 * Math.sin(a * Math.PI) : 0)) * (dead ? 0 : 1), 0, 0.03 * rock * mv));
  inner.rotation.z = 0.075 * rock * mv;
  inner.rotation.y = 0.14 * Math.cos(g) * mv;
  inner.position.y = 0.02 * Math.abs(rock) * mv * s;
  inner.position.x = 0.02 * rock * mv * s;
  if (base.die(inner, c)) { if (rig.head) P(rig.head, 0, 0, 0); }
}

// =====================================================================================
//  ROLLING TRIBUNAL
// =====================================================================================
function rollingTribunal(def, o = {}) {
  const STONE = col(o.stone, 0xe8e0d0), WOOD = col(o.wood, 0x4a3a2a), GILT = col(o.gilt, 0xe8c040), CLOTH = col(o.cloth, 0x26262e), GLOW = col(o.glow, 0xffe08a);
  const VEIN = rgb(mix(STONE, 0x8a8480, 0.6)), IRON = 0x5a5650, DEEP = tone(GILT, -0.02, -0.1, -0.2), OAK = tone(WOOD, 0, 0.02, 0.03), LIGHT = mix(GLOW, 0xffffff, 0.35);
  const N = rigOf();
  const gd = (h) => h.color(GILT).pbr(0.3, 0.95);
  const wd = (h) => h.color(OAK).pbr(0.8);
  const marble = (w, h, d, bev = 0.01, k = 1) => H.box(w, h, d, bev).shade((x, y, z) => (Math.abs(noise3(x * 5 + k * 3.1, y * 5 + z * 2.2, z * 5 - k) - 0.5 + 0.12 * noise3(x * 19, y * 19, z * 19 + k)) < 0.028 ? VEIN : null)).color(STONE).pbr(0.34);
  N('root', null, [0, 0, 0]);
  const B = N('body', 'root', [0, 0.25, 0], { rig: 'body' });
  // the oak carriage: two sills, cross-beams, a planked bed, iron straps and a push-bar behind
  for (const sx of [1, -1]) B.hard.push(H.box(0.09, 0.11, 1.66, 0.012).at(sx * 0.33, 0.215, 0).color(WOOD).pbr(0.82), bx(0.03, 0.06, 1.7).at(sx * 0.455, 0.29, 0).color(WOOD).pbr(0.82));
  for (const z of [-0.55, 0, 0.55]) B.hard.push(H.box(0.98, 0.07, 0.09, 0.012).at(0, 0.17, z).color(WOOD).pbr(0.82));
  B.hard.push(planks(0.9, 1.66, 0.32, 0.05, 7, OAK, 0, 21));
  for (const z of [-0.8, -0.27, 0.27, 0.8]) for (const sx of [1, -1]) B.hard.push(bx(0.025, 0.1, 0.05).at(sx * 0.47, 0.285, z).color(IRON).pbr(0.5, 0.85).lod(1));
  for (const sx of [1, -1]) B.hard.push(wd(rod([sx * 0.3, 0.3, -0.83], [sx * 0.3, 0.62, -1.0], 0.018, OAK, 6)));
  B.hard.push(wd(H.cyl(0.02, 0.02, 0.74, 7).rot(0, 0, 90).at(0, 0.62, -1.0)));
  // six wheels
  let wi = 0;
  for (const z of [0.55, 0, -0.55]) for (const sx of [1, -1]) { const W = N(`wheel${wi++}`, 'root', [sx * 0.54, 0.17, z], { rig: 'wheels' }); W.hard.push(wheelParts(0.17, 0.05, OAK, IRON, 8).map((h) => h.at(sx * 0.54, 0.17, z))); }

  // the marble dais in two steps, gilt mouldings
  B.hard.push(marble(0.86, 0.08, 1.56, 0.012, 1).at(0, 0.36, -0.02), marble(0.8, 0.09, 0.82, 0.012, 2).at(0, 0.445, -0.38));
  B.hard.push(gd(bx(0.87, 0.012, 1.57).at(0, 0.324, -0.02)).lod(1), gd(bx(0.81, 0.012, 0.83).at(0, 0.404, -0.38)).lod(1));
  for (let i = 0; i < 9; i++) B.hard.push(gd(bx(0.03 + (i % 3) * 0.012, 0.03, 0.004).at(-0.3 + i * 0.075, 0.445, 0.032)).lod(1));
  // three high-backed seats, the middle one taller
  const DY = 0.49;
  [[-0.26, 0.5], [0, 0.66], [0.26, 0.5]].forEach(([x, bh], i) => {
    const z = -0.52;
    B.hard.push(marble(0.21, 0.17, 0.2, 0.01, 3 + i).at(x, DY + 0.085, z), marble(0.21, bh, 0.045, 0.01, 6 + i).at(x, DY + 0.17 + bh / 2, z - 0.1));
    B.hard.push(gd(H.cone(0.075, 0.1, 4).rot(0, 45, 0).scale(1.4, 1, 0.42).at(x, DY + 0.22 + bh, z - 0.1)), gd(H.sphere(0.018, 8).at(x, DY + 0.285 + bh, z - 0.1)).lod(1));
    for (const sx of [1, -1]) B.hard.push(marble(0.035, 0.09, 0.19, 0.008, 9).at(x + sx * 0.095, DY + 0.215, z), gd(H.sphere(0.02, 8).at(x + sx * 0.095, DY + 0.265, z + 0.09)).lod(1));
    B.hard.push(bx(0.15, 0.3, 0.008).at(x, DY + 0.36, z - 0.073).color(tone(CLOTH, 0.98, 0.3, 0.12)).pbr(0.9).lod(1));
  });
  // the gilt canopy on four slim columns, a black valance with gilt points
  const CY = 1.56;
  for (const [x, z] of [[0.36, -0.74], [-0.36, -0.74], [0.36, 0.0], [-0.36, 0.0]]) {
    B.hard.push(marble(0.07, 0.06, 0.07, 0.006, 4).at(x, DY + 0.03, z).lod(1), H.cyl(0.018, 0.022, CY - DY, 8).at(x, (CY + DY) / 2, z).color(STONE).pbr(0.34));
    B.hard.push(gd(H.cyl(0.03, 0.02, 0.035, 8).at(x, CY - 0.03, z)).lod(1), gd(H.torus(0.022, 0.006, 8, 4).rot(90, 0, 0).at(x, DY + 0.5, z)).lod(1));
  }
  B.hard.push(gd(H.box(0.86, 0.045, 0.88, 0.008).at(0, CY + 0.012, -0.37)));
  B.hard.push(gd(H.lathe([[0.6, 0], [0.56, 0.05], [0.3, 0.2], [0.07, 0.31], [0.03, 0.36], [0.001, 0.37]], 4).rot(0, 45, 0).scale(1, 1, 1.03).at(0, CY + 0.03, -0.37)));
  B.hard.push(gd(H.sphere(0.035, 10).at(0, CY + 0.42, -0.37)), H.cone(0.022, 0.07, 6).rot(180, 0, 0).at(0, CY + 0.35, -0.37).color(DEEP).pbr(0.35, 0.9).lod(1));
  for (let k = 0; k < 4; k++) {
    const ang = k * 90, len = k % 2 ? 0.88 : 0.86, off = k % 2 ? 0.43 : 0.44, cx = [0, off, 0, -off][k], cz = -0.37 + [off, 0, -off, 0][k];
    B.hard.push(bx(len, 0.09, 0.008).rot(0, ang, 0).at(cx, CY - 0.05, cz).color(CLOTH).pbr(0.9));
    for (let i = 0; i < 6; i++) { const u = (i + 0.5) / 6 - 0.5, dx = k % 2 ? 0 : u * len, dz = k % 2 ? u * len : 0; B.hard.push(gd(H.cone(0.03, 0.05, 3).rot(180, 0, 0).scale(1, 1, 0.3).rot(0, ang, 0).at(cx + dx, CY - 0.115, cz + dz)).lod(1)); }
  }
  // the hanging bell under the canopy's front beam
  const Bl = N('bell', 'body', [0, CY - 0.02, 0.02], { rig: 'bell' });
  Bl.hard.push(rope([[0, CY - 0.02, 0.02], [0, CY - 0.14, 0.02]], 0.006, DEEP, 4), bellParts(0.08, 0.15, GILT).map((h) => h.at(0, CY - 0.14, 0.02)));
  // the lectern and the great chained book
  const LX = -0.24, LZ = 0.3;
  B.hard.push(marble(0.14, 0.04, 0.14, 0.008, 5).at(LX, 0.42, LZ), H.cyl(0.03, 0.04, 0.34, 8).at(LX, 0.6, LZ).color(STONE).pbr(0.34), gd(H.torus(0.036, 0.008, 8, 4).rot(90, 0, 0).at(LX, 0.68, LZ)).lod(1));
  B.hard.push(wd(bx(0.26, 0.025, 0.2).rot(-28, 0, 0).at(LX, 0.79, LZ)));
  const Bk = N('book', 'body', [LX, 0.81, LZ], { rig: 'book' });
  const pg = rgb(0xf0e8d0), ink = rgb(0x3a3028);
  Bk.hard.push(bx(0.25, 0.022, 0.18).rot(-28, 0, 0).at(LX, 0.812, LZ).color(tone(CLOTH, 0.98, 0.35, 0.1)).pbr(0.7));
  for (const sx of [1, -1]) Bk.hard.push(H.box(0.112, 0.03, 0.165, 0.008).shade((x, y, z) => (y > 0.01 && Math.abs(x) < 0.04 && Math.sin(z * 130) > 0.2 ? ink : pg)).color(0xf0e8d0).pbr(0.85).rot(-28, 0, sx * 5).at(LX + sx * 0.058, 0.832, LZ + 0.002));
  Bk.hard.push(gd(bx(0.018, 0.012, 0.19).rot(-28, 0, 0).at(LX, 0.848, LZ)).lod(1), bx(0.012, 0.002, 0.2).rot(-28, 0, 0).at(LX + 0.03, 0.85, LZ + 0.03).color(0xa8262a).pbr(0.8).lod(1));
  B.hard.push(chain([[LX + 0.12, 0.76, LZ - 0.05], [LX + 0.17, 0.52, LZ - 0.02], [LX + 0.1, 0.41, LZ + 0.06]], 0.011, IRON, 1));
  // a brazier-lamp on the right of the lower step, for symmetry of light
  B.hard.push(H.cyl(0.02, 0.03, 0.3, 7).at(0.27, 0.55, 0.3).color(STONE).pbr(0.34), gd(H.lathe([[0.02, 0.7], [0.06, 0.72], [0.07, 0.77], [0.055, 0.775], [0.001, 0.74]], 10).at(0.27, 0, 0.3)), keep(H.cone(0.035, 0.11, 6).at(0.27, 0.82, 0.3).color(mix(GLOW, 0xff9a40, 0.4)).glow(1.6)));

  // the lens on its swivel arm at the front, and the beam it throws
  const PZ = 0.64, PY = 0.98;
  B.hard.push(gd(H.cyl(0.05, 0.065, 0.05, 10).at(0, 0.425, PZ)), H.cyl(0.022, 0.03, 0.34, 8).at(0, 0.6, PZ).color(IRON).pbr(0.5, 0.85), gd(H.sphere(0.03, 8).at(0, 0.77, PZ)).lod(1));
  const Ln = N('lens', 'body', [0, 0.77, PZ], { rig: 'lens' });
  Ln.hard.push(gd(H.torus(0.21, 0.012, 22, 5, Math.PI).rot(0, 0, 180).at(0, PY, PZ)), gd(H.cyl(0.012, 0.012, 0.06, 6).at(0, 0.755 + 0.015, PZ)).lod(1));
  for (const sx of [1, -1]) Ln.hard.push(gd(H.sphere(0.02, 8).at(sx * 0.21, PY, PZ)).lod(1));
  Ln.hard.push(gd(H.torus(0.185, 0.02, 24, 6).at(0, PY, PZ)), gd(H.torus(0.185, 0.007, 24, 4).at(0, PY, PZ + 0.02)).lod(1));
  Ln.hard.push(keep(H.sphere(0.175, 16).scale(1, 1, 0.2).at(0, PY, PZ).color(mix(GLOW, 0xd8f0ff, 0.5)).glow(0.75).pbr(0.05, 0.2)));
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; Ln.hard.push(gd(H.sphere(0.012, 6).at(Math.cos(a) * 0.185, PY + Math.sin(a) * 0.185, PZ + 0.022)).lod(0)); }
  const Bm = N('beam', 'lens', [0, PY, PZ], { rig: 'beam' });
  Bm.hard.push(keep(H.cyl(0.03, 0.13, 1.5, 8, true).rot(90, 0, 0).at(0, PY, PZ + 0.78).color(LIGHT).glow(1.8)), keep(H.sphere(0.1, 8).at(0, PY, PZ + 0.06).color(LIGHT).glow(1.8)));
  // black banners with the plumb device at the four corners
  [[0.43, 0.72], [-0.43, 0.72], [0.43, -0.8], [-0.43, -0.8]].forEach(([x, z], i) => {
    const top = i < 2 ? 1.18 : 1.34, sx = x > 0 ? 1 : -1;
    B.hard.push(wd(H.cyl(0.012, 0.015, top - 0.32, 6).at(x, (top + 0.32) / 2, z)), gd(H.cone(0.018, 0.06, 6).at(x, top + 0.03, z)).lod(1), wd(H.cyl(0.007, 0.007, 0.2, 5).rot(0, 0, 90).at(x + sx * 0.09, top - 0.03, z)).lod(1));
    const Bn = N(`banner${i}`, 'body', [x + sx * 0.1, top - 0.03, z], { rig: 'banners' });
    Bn.hard.push(H.sheet(0.17, 0.4, 3, 6, (u, v) => [0, v < 0.12 ? (0.12 - v) * Math.abs(u - 0.5) * -1.6 : 0, 0.015 * Math.sin(u * 5 + v * 4 + i)]).at(x + sx * 0.1, top - 0.235, z).color(CLOTH).pbr(0.9));
    Bn.hard.push(gd(bx(0.006, 0.13, 0.004).at(x + sx * 0.1, top - 0.14, z + 0.012)).lod(1), gd(H.cone(0.026, 0.07, 4).rot(180, 0, 0).scale(1, 1, 0.3).at(x + sx * 0.1, top - 0.24, z + 0.012)), gd(bx(0.17, 0.012, 0.006).at(x + sx * 0.1, top - 0.045, z + 0.004)).lod(1));
  });

  // three robed judges: the presiding one (stock keys) in the middle
  const JC = { skin: 0xd8b090, coat: CLOTH, trim: GILT, hat: tone(CLOTH, 0, 0, 0.04), boot: 0x1a1816 };
  const gavel = (p, sx) => (sx < 0 ? [wd(rod([p[0], p[1], p[2] - 0.03], [p[0], p[1], p[2] + 0.13], 0.008, WOOD, 5)), gd(H.cyl(0.022, 0.022, 0.06, 8).rot(0, 0, 90).at(p[0], p[1], p[2] + 0.13))] : null);
  const scrollTool = (p, sx) => (sx > 0 ? [H.cyl(0.016, 0.016, 0.15, 7).rot(90, 0, 0).at(p[0], p[1], p[2] + 0.03).color(0xf0e8d0).pbr(0.85), gd(H.sphere(0.012, 6).at(p[0], p[1], p[2] + 0.11)).lod(1)] : null);
  crewman(N, 'judge1', 'body', [0, 0.66 - 0.3 * 0.84, -0.5], 0, JC, { s: 0.84, seated: true, hat: 'cap', stole: true, collar: true, beard: 0xe8e4dc, tool: gavel, detail: 0.8, keys: { root: 'crew', torso: 'torso', head: 'head', arms: 'arms', fore: 'forearms' } });
  crewman(N, 'judge2', 'body', [0.26, 0.66 - 0.3 * 0.8, -0.5], -8, { ...JC, skin: 0xc89a78 }, { s: 0.8, seated: true, hat: 'cap', collar: true, tool: scrollTool, detail: 0.72, keys: { root: 'crew', torso: 'c2torso', head: 'c2head', arms: 'c2arms', fore: 'c2fore' } });
  crewman(N, 'judge3', 'body', [-0.26, 0.66 - 0.3 * 0.8, -0.5], 8, { ...JC, skin: 0xe0b8a0 }, { s: 0.8, seated: true, hat: 'cap', collar: true, beard: 0x8a8480, detail: 0.72, keys: { root: 'crew', torso: 'c3torso', head: 'c3head', arms: 'c3arms', fore: 'c3fore' } });
  return { kind: 'yfb.tribunal', attack: 'cast', seated: true, nodes: finish(steepen(N.nodes, { tiny: 0.02, small: 0.045, mid: 0.1 })) };
}

/**
 * The tribunal rolls with its banners and bell swinging while the lens idly hunts. Attack: the presiding judge
 * passes sentence, the others gesture after him, the lens swings true and throws its beam. Death: it founders,
 * a wheel gone, the judges slumped.
 */
function tribunalAnim(rig, inner, c, base) {
  const { R, P, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, dead = c.dead > 0;
  const mv = c.moving && !dead ? 1 : 0, a = dead ? -1 : c.atk, de = dead ? smooth(c.dead * 1.4) : 0;
  settle(inner);
  (rig.wheels || []).forEach((w, i) => { R(w, mv ? t * 4.6 : 0, 0, dead && i === 1 ? -1.25 * de : 0); P(w, dead && i === 1 ? -0.1 * de : 0, dead && i === 1 ? -0.1 * de : 0, 0); });
  const fire = a >= 0 ? keys(a, [[0, 0], [0.4, 0], [0.48, 1], [0.72, 1], [0.84, 0], [1, 0]]) : 0;
  if (rig.lens) R(rig.lens[0], dead ? 0.5 * de : a >= 0 ? -0.04 * Math.sin(a * Math.PI) : 0.05 * Math.sin(t * 0.9 + ph), dead || a >= 0 ? 0 : 0.35 * Math.sin(t * 0.6 + ph));
  if (rig.beam) { const bm = rig.beam[0]; bm.scale.set(Math.max(0.001, fire * (0.85 + 0.15 * Math.sin(t * 40))), Math.max(0.001, fire * (0.85 + 0.15 * Math.cos(t * 37))), Math.max(0.001, fire)); }
  if (rig.bell) R(rig.bell[0], (mv * Math.sin(t * 4.6 + ph) * 0.3 + (a >= 0 ? Math.sin(a * 26) * 0.5 * Math.sin(a * Math.PI) : 0) + 0.03 * Math.sin(t * 1.3 + ph)) * (dead ? 0 : 1) + 0.3 * de);
  (rig.banners || []).forEach((b, i) => R(b, (0.12 * mv + 0.07 * Math.sin(t * 2.2 + ph + i * 1.3) * (0.6 + mv)) * (dead ? 0 : 1), 0.12 * Math.sin(t * 1.4 + i + ph) * (dead ? 0 : 1), 0.3 * de));
  if (rig.book) R(rig.book[0], 0, 0, 0);
  poseCrew(rig, c, base, 3, 'cast', dead);
  (rig.crew || []).forEach((cr, i) => R(cr, dead ? (0.9 + i * 0.15) * de : 0, 0, dead ? (i - 1) * 0.5 * de : 0));
  // the side judges look to the one who speaks
  if (!dead && a >= 0) { const k = Math.sin(a * Math.PI) * 0.5; if (rig.c2head && rig.c2head[0]) rig.c2head[0].rotation.y += k; if (rig.c3head && rig.c3head[0]) rig.c3head[0].rotation.y -= k; }
  R(rig.body, 0, 0, mv * Math.sin(t * 4.6 + ph) * 0.01);
  inner.position.y = (mv * Math.abs(Math.sin(t * 4.6 + ph)) * 0.006 - 0.05 * de - Math.max(0, c.dead - 0.8) * 0.5) * s;
  inner.rotation.z = -0.17 * de;
  inner.rotation.x = 0.05 * de;
}

// =====================================================================================
//  RITEBORN HULK
// =====================================================================================
/** a shackle round a limb at p (axis along the limb, `dir`), with a few links of broken chain hanging from it */
function shackle(p, dir, r, iron, links = 0, seed = 1) {
  const out = [orient(H.cyl(r, r, r * 0.7, 10, true), p, dir).color(iron).pbr(0.55, 0.85), orient(H.torus(r, r * 0.12, 10, 4).rot(90, 0, 0), add3(p, mul3(norm3(dir), r * 0.35)), dir).color(iron).pbr(0.55, 0.85).lod(1), orient(H.torus(r, r * 0.12, 10, 4).rot(90, 0, 0), add3(p, mul3(norm3(dir), -r * 0.35)), dir).color(iron).pbr(0.55, 0.85).lod(1)];
  out.push(bx(r * 0.5, r * 0.6, r * 0.5).at(p[0], p[1], p[2] + r).color(iron).pbr(0.55, 0.85).lod(1));
  return out;
}
function riteborn(def, o = {}) {
  const SKIN = col(o.skin, 0x9a2a22), SCAR = col(o.scar, 0x5a1414), IRON = col(o.iron, 0x5a3a2a), BONE = col(o.bone, 0xd8cfb4), GLOW = col(o.glow, 0xff5a2a);
  const DEEPSCAR = tone(SCAR, 0, 0, -0.07), RAW = tone(SKIN, 0.01, 0.05, 0.07), PALE = mix(SKIN, 0xe8b0a0, 0.45), CLOTH = tone(SKIN, -0.01, 0.1, -0.06), STEEL = mix(IRON, 0x9a9690, 0.5), EMBER = mix(GLOW, 0xff2a10, 0.3);
  const N = rigOf();
  const sk = (q) => q.color(SKIN).pbr(0.36).tint(0.24, 22).bump(0.004, 46, 'fur');
  const bn = (q) => q.color(BONE).pbr(0.5).tint(0.14, 30).bump(0.007, 40, 'rock');
  const fe = (h) => h.color(IRON).pbr(0.55, 0.8);
  const cuts = (n, c, size, seed) => { const r = rng(seed), out = []; for (let i = 0; i < n; i++) out.push(S.box(size * (0.4 + r() * 0.5), 0.02, size * (0.4 + r() * 0.5), 0).rot(r() * 50 - 25 + (i % 2 ? 62 : -62), r() * 180, r() * 40 - 20).at(c[0] + (r() - 0.5) * size, c[1] + (r() - 0.5) * size, c[2] + (r() - 0.5) * size * 0.6).color(i % 3 === 2 ? PALE : DEEPSCAR).pbr(0.6).paint(0.005, i % 3 === 2 ? 0.004 : -0.005)); return out; };
  N('root', null, [0, 0, 0]);
  const HY = 0.42, HX = 0.105;
  // the hips, a rope belt and the torn red loincloth
  const Hp = N('hips', 'root', [0, HY, 0], { detail: 0.7 });
  Hp.prims.push(sk(S.ellipsoid(0.16, 0.1, 0.12).at(0, HY + 0.01, 0)));
  Hp.hard.push(H.torus(0.158, 0.016, 16, 5).scale(1, 1, 0.78).rot(90, 0, 0).at(0, HY + 0.06, 0).color(0x8a7450).pbr(0.95));
  for (const [z, w, len, sd] of [[0.118, 0.17, 0.3, 1], [-0.115, 0.2, 0.26, 2]]) {
    const Cl = N(`cloth${sd}`, 'hips', [0, HY + 0.05, z], { rig: 'cloth' });
    Cl.hard.push(H.sheet(w, len, 5, 6, (u, v) => [0, v < 0.25 ? -0.07 * noise3(u * 7, sd, 0.5) * (0.25 - v) * 4 : 0, 0.02 * Math.sin(u * 6 + sd) * (1 - v) + (z > 0 ? 0.03 : -0.03) * (1 - v)]).at(0, HY + 0.05 - len / 2, z).color(CLOTH).pbr(0.9).shade((x, y) => (noise3(x * 30, y * 30, sd) > 0.62 ? rgb(tone(CLOTH, 0, 0, -0.1)) : null)));
  }
  // short thick legs, shackled at the ankle
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', X = sideX(sx), J = X([HX, HY, 0]), K = X([HX + 0.025, 0.225, 0.035]), A = X([HX + 0.02, 0.055, -0.01]);
    const { up, lo } = limb2(N, [`leg${nm}`, `shin${nm}`], 'root', [J, K, A], [0.095, 0.07, 0.055], sk, { rigU: 'legs', rigL: 'shins', muscle: 1.15, detail: 0.7 });
    up.prims.push(...cuts(4, lerp3(J, K, 0.5), 0.16, 70 + sx));
    lo.prims.push(sk(S.ellipsoid(0.066, 0.085, 0.07).at(K[0], K[1] - 0.075, K[2] - 0.035).blend(0.03)));
    lo.prims.push(sk(S.ellipsoid(0.072, 0.045, 0.11).at(A[0], 0.04, A[2] + 0.06).blend(0.03)));
    for (let i = -1; i <= 1; i++) { lo.prims.push(sk(S.sphere(0.03).at(A[0] + i * 0.042, 0.03, A[2] + 0.155 - Math.abs(i) * 0.015).blend(0.012))); lo.hard.push(spike([A[0] + i * 0.042, 0.03, A[2] + 0.175 - Math.abs(i) * 0.015], [i * 0.2, -0.15, 1], 0.04, 0.014, 0x2a1a16, 5).lod(1)); }
    lo.hard.push(shackle([A[0], 0.115, A[2]], [0, 1, 0], 0.066, IRON));
    const Ch = N(`chainA${nm}`, `shin${nm}`, [A[0] + sx * 0.06, 0.11, A[2]], { rig: 'chains' });
    Ch.hard.push(chain([[A[0] + sx * 0.06, 0.11, A[2]], [A[0] + sx * 0.09, 0.03, A[2] - 0.02], [A[0] + sx * 0.12, 0.012, A[2] - 0.1], [A[0] + sx * 0.1, 0.012, A[2] - 0.18]], 0.013, IRON, 1));
  }

  // the hunched trunk
  const T = N('torso', 'root', [0, HY, 0], { rig: 'torso', detail: 0.76 });
  T.prims.push(sk(S.ellipsoid(0.2, 0.16, 0.165).rot(22, 0, 0).at(0, 0.7, 0.05)));
  T.prims.push(sk(S.ellipsoid(0.165, 0.12, 0.13).at(0, 0.53, 0.02).blend(0.06)));
  T.prims.push(sk(S.ellipsoid(0.17, 0.11, 0.13).rot(30, 0, 0).at(0, 0.78, -0.05).blend(0.05)));
  // slabs of raw muscle: chest, belly, the yoke of the shoulders
  T.prims.push(...S.mirrorX([S.ellipsoid(0.085, 0.07, 0.05).rot(10, 0, 12).at(0.085, 0.71, 0.185).color(RAW).pbr(0.2).bump(0.004, 46, 'fur').blend(0.025)]));
  for (let i = 0; i < 3; i++) T.prims.push(...S.mirrorX([S.ellipsoid(0.045, 0.03, 0.03).at(0.05, 0.6 - i * 0.055, 0.145 - i * 0.012).color(RAW).pbr(0.2).blend(0.018)]));
  T.prims.push(sk(S.ellipsoid(0.13, 0.1, 0.12).at(-0.2, 0.8, 0.0).blend(0.05)), sk(S.ellipsoid(0.08, 0.07, 0.08).at(0.18, 0.775, 0.02).blend(0.04)));
  T.prims.push(sk(S.capsule([0, 0.8, 0.06], [0, 0.84, 0.13], 0.075, 0.065).blend(0.04)));
  // ritual scars cross-hatched over back and chest, and a stitched seam down the breast
  T.prims.push(...cuts(12, [0, 0.72, -0.1], 0.3, 3), ...cuts(8, [0, 0.62, 0.13], 0.26, 9));
  T.prims.push(S.capsule([0.015, 0.76, 0.2], [-0.01, 0.5, 0.15], 0.012).color(SCAR).paint(0.004, -0.004), S.capsule([-0.14, 0.86, -0.08], [-0.3, 0.74, 0.02], 0.012).color(SCAR).paint(0.004, -0.004));
  for (let i = 0; i < 9; i++) { const k = i / 8; T.hard.push(H.cyl(0.004, 0.004, 0.04, 4).rot(78, 0, 90).at(lerp(0.014, -0.008, k), lerp(0.75, 0.52, k), lerp(0.212, 0.172, k) - Math.sin(k * 3) * 0.006).color(0x2a2220).pbr(0.6, 0.6).lod(0)); }
  // bone spurs breaking through along the spine
  [[0, 0.9, -0.1, 0.07], [0, 0.85, -0.17, 0.08], [0, 0.75, -0.19, 0.07], [0, 0.64, -0.16, 0.05], [-0.17, 0.9, -0.05, 0.07], [-0.26, 0.88, 0.0, 0.06], [0.13, 0.86, -0.06, 0.04]].forEach(([x, y, z, l], i) => {
    T.prims.push(S.sphere(l * 0.42).at(x, y - l * 0.2, z + l * 0.2).color(PALE).pbr(0.3).blend(0.02));
    T.hard.push(spike([x, y - l * 0.1, z + l * 0.1], [x * 1.5, 0.8, -0.6 + i * 0.03], l * 1.5, l * 0.3, BONE, 6));
  });

  // the head: an iron cage-mask riveted shut, one open grille, embers inside
  const HC = [0, 0.87, 0.17], HR = 0.088, Hd = N('head', 'torso', [0, 0.82, 0.1], { rig: 'head', detail: 1.3, minRes: 32 });
  Hd.prims.push(S.sphere(HR * 0.8).at(...HC).color(EMBER).glow(1.5).bump(0.01, 70, 'rock').tint(0.5, 60));
  Hd.prims.push(S.ellipsoid(HR, HR * 1.12, HR * 1.05).at(...HC).color(IRON).pbr(0.55, 0.8).tint(0.18, 40).bump(0.003, 60, 'noise').blend(0));
  Hd.prims.push(S.cone(HR * 0.85, HR * 0.95, HR * 0.9, 0.01).at(HC[0], HC[1] - HR * 0.85, HC[2] + 0.004).color(IRON).pbr(0.55, 0.8).tint(0.18, 40).blend(0.012));
  Hd.prims.push(S.box(HR * 1.0, HR * 0.78, HR * 0.9, 0.012).at(HC[0], HC[1] + HR * 0.02, HC[2] + HR * 0.75).color(EMBER).glow(1.4).cut(0.004));
  // bands and a crest strap
  Hd.prims.push(S.torus(HR * 1.0, HR * 0.09).at(HC[0], HC[1] + HR * 0.62, HC[2]).color(tone(IRON, 0, 0, -0.07)).pbr(0.5, 0.85).blend(0.004), S.torus(HR * 1.0, HR * 0.09).at(HC[0], HC[1] - HR * 0.52, HC[2]).color(tone(IRON, 0, 0, -0.07)).pbr(0.5, 0.85).blend(0.004));
  Hd.prims.push(S.torus(HR * 1.06, HR * 0.08).rot(0, 0, 90).at(...HC).color(tone(IRON, 0, 0, -0.07)).pbr(0.5, 0.85).blend(0.004));
  for (let i = -1; i <= 1; i++) Hd.hard.push(fe(H.cyl(0.006, 0.006, HR * 0.86, 5).at(HC[0] + i * HR * 0.3, HC[1] + HR * 0.02, HC[2] + HR * 1.0)));
  Hd.hard.push(fe(H.cyl(0.005, 0.005, HR * 1.0, 5).rot(0, 0, 90).at(HC[0], HC[1] + HR * 0.02, HC[2] + HR * 1.01)).lod(1));
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; for (const dy of [0.62, -0.52]) Hd.hard.push(H.sphere(0.008, 5).at(HC[0] + Math.cos(a) * HR * 1.05, HC[1] + HR * dy, HC[2] + Math.sin(a) * HR * 1.05).color(0x2a1c16).pbr(0.5, 0.9).lod(0)); }
  Hd.hard.push(fe(H.torus(0.02, 0.006, 8, 4).at(HC[0], HC[1] + HR * 1.2, HC[2])).lod(1), keep(H.sphere(HR * 0.34, 8).at(HC[0], HC[1] + HR * 0.02, HC[2] + HR * 0.55).color(GLOW).glow(1.9)));

  // the left arm: a man's arm, too small for the rest of him
  {
    const Sh = [0.225, 0.775, 0.03], El = [0.25, 0.6, 0.02], Wr = [0.25, 0.44, 0.05];
    const { up, lo } = limb2(N, ['armL', 'foreL'], 'torso', [Sh, El, Wr], [0.05, 0.038, 0.03], sk, { rigU: 'arms', rigL: 'forearms', muscle: 1.1, detail: 0.85, minRes: 40 });
    up.prims.push(...cuts(2, lerp3(Sh, El, 0.5), 0.1, 17));
    lo.prims.push(sk(S.ellipsoid(0.03, 0.04, 0.022).at(Wr[0], Wr[1] - 0.04, Wr[2]).blend(0.012)));
    for (let i = 0; i < 4; i++) lo.prims.push(sk(S.capsule([Wr[0] - 0.02 + i * 0.013, Wr[1] - 0.065, Wr[2]], [Wr[0] - 0.022 + i * 0.015, Wr[1] - 0.105, Wr[2] + 0.012], 0.0075).blend(0.006)));
    lo.hard.push(shackle([Wr[0], Wr[1] + 0.03, Wr[2]], sub3(El, Wr), 0.04, IRON));
    const Ch = N('chainWL', 'foreL', [Wr[0] + 0.035, Wr[1] + 0.03, Wr[2]], { rig: 'chains' });
    Ch.hard.push(chain([[Wr[0] + 0.035, Wr[1] + 0.03, Wr[2]], [Wr[0] + 0.05, Wr[1] - 0.08, Wr[2]], [Wr[0] + 0.045, Wr[1] - 0.2, Wr[2] + 0.01]], 0.011, IRON, 1));
  }
  // the right arm: overgrown into a club of fused bone and blade-ends
  {
    const Sh = [-0.27, 0.8, 0.02], El = [-0.33, 0.56, 0.03], Wr = [-0.33, 0.24, 0.1];
    const { up, lo } = limb2(N, ['armR', 'foreR'], 'torso', [Sh, El, Wr], [0.105, 0.085, 0.1], sk, { rigU: 'arms', rigL: 'forearms', muscle: 1.15, detail: 0.74 });
    up.prims.push(...cuts(3, lerp3(Sh, El, 0.5), 0.18, 27), S.capsule(lerp3(Sh, El, 0.2), lerp3(Sh, El, 0.9), 0.016).at(-0.07, 0, 0.05).color(SCAR).pbr(0.3).paint(0.005, 0.005));
    lo.prims.push(sk(S.ellipsoid(0.1, 0.13, 0.1).at(...lerp3(El, Wr, 0.4)).blend(0.04)));
    lo.hard.push(shackle(lerp3(El, Wr, 0.12), sub3(El, Wr), 0.097, IRON));
    const W = N('clubR', 'foreR', lerp3(El, Wr, 0.5), { rig: 'weapon', detail: 0.76 });
    W.prims.push(bn(S.ellipsoid(0.12, 0.15, 0.125).at(Wr[0], Wr[1] + 0.02, Wr[2])), bn(S.ellipsoid(0.085, 0.09, 0.09).at(Wr[0] - 0.06, Wr[1] + 0.13, Wr[2] + 0.03).blend(0.03)), bn(S.ellipsoid(0.08, 0.08, 0.08).at(Wr[0] + 0.05, Wr[1] - 0.09, Wr[2] + 0.04).blend(0.03)), bn(S.ellipsoid(0.075, 0.07, 0.075).at(Wr[0] + 0.03, Wr[1] + 0.1, Wr[2] - 0.07).blend(0.03)));
    // skin still clinging in strips
    W.prims.push(S.capsule([Wr[0] + 0.02, Wr[1] + 0.2, Wr[2] + 0.08], [Wr[0] - 0.03, Wr[1] - 0.02, Wr[2] + 0.13], 0.03).color(SKIN).pbr(0.24).paint(0.008, 0.004), S.capsule([Wr[0] - 0.09, Wr[1] + 0.22, Wr[2] - 0.03], [Wr[0] - 0.12, Wr[1] + 0.03, Wr[2] - 0.02], 0.028).color(SKIN).pbr(0.24).paint(0.008, 0.004));
    for (const [dx, dy, dz, r] of [[0.07, 0.06, 0.07, 0.03], [-0.09, -0.05, 0.05, 0.035], [0, -0.13, -0.02, 0.03]]) W.prims.push(S.sphere(r).at(Wr[0] + dx, Wr[1] + dy, Wr[2] + dz).color(0x3a2a22).cut(0.01));
    // blade-ends and bone spikes grown through
    const blade = (len, w) => H.extrude([[-w / 2, 0], [w / 2, 0], [w * 0.42, len * 0.7], [0, len], [-w * 0.5, len * 0.62]], 0.008, 0.002).color(STEEL).pbr(0.35, 0.9);
    [[[-0.08, 0.0, 0.06], [-0.9, -0.3, 0.5], 0.2, 0.07], [[0.03, -0.1, 0.05], [0.2, -1, 0.35], 0.2, 0.065], [[-0.03, 0.08, 0.1], [-0.2, 0.2, 1], 0.17, 0.06], [[-0.07, 0.14, -0.04], [-0.8, 0.5, -0.5], 0.16, 0.055], [[0.07, 0.0, -0.06], [0.7, -0.4, -0.7], 0.15, 0.05]].forEach(([p, d, len, w], i) => W.hard.push(orient(blade(len, w), add3(Wr, p), d, [0.3, 0.2 + i * 0.3, 1])));
    [[[-0.05, -0.12, 0.0], [-0.5, -1, 0.1], 0.13], [[0.08, 0.1, 0.03], [1, 0.4, 0.3], 0.1], [[-0.11, 0.1, 0.06], [-1, 0.5, 0.4], 0.11], [[0.0, -0.06, 0.12], [0.1, -0.5, 1], 0.1]].forEach(([p, d, len]) => W.hard.push(spike(add3(Wr, p), d, len, len * 0.2, BONE, 6)));
    const Ch = N('chainWR', 'foreR', add3(lerp3(El, Wr, 0.12), [-0.1, 0, 0]), { rig: 'chains' });
    Ch.hard.push(chain([add3(lerp3(El, Wr, 0.12), [-0.1, 0, 0]), add3(lerp3(El, Wr, 0.3), [-0.15, -0.06, 0]), add3(lerp3(El, Wr, 0.5), [-0.17, -0.2, 0.01])], 0.014, IRON, 1));
  }
  return { kind: 'yfb.riteborn', attack: 'swing', hold: 'one', nodes: finish(N.nodes) };
}

/** a heavy two-legged gait at `rate` with the stock upper body kept in step; returns the gait phase */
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
/**
 * The riteborn lumbers with the club arm hanging and dragging its weight to that side; broken chains swing from its
 * shackles. It leads every blow with the heavy arm. Death: it pitches over.
 */
function ritebornAnim(rig, inner, c, base) {
  const { R } = base, t = c.t, ph0 = c.phase || 0, dead = c.dead > 0, mv = c.moving && !dead ? 1 : 0;
  settle(inner);
  const ph = lumber(rig, inner, c, base, 6.4, 0.5, 0.03);
  if (rig.torso && !dead) { rig.torso.rotation.z += -0.05 - 0.04 * Math.sin(ph) * mv; rig.torso.rotation.x += 0.05 * mv + 0.02 * Math.sin(t * 1.7 + ph0); }
  // the club arm hangs heavy unless it is striking
  if (c.atk < 0 && !dead && rig.arms && rig.arms[1]) { rig.arms[1].rotation.x *= 0.45; rig.arms[1].rotation.z += -0.08; if (rig.forearms[1]) rig.forearms[1].rotation.x = -0.12 - 0.05 * mv; }
  (rig.chains || []).forEach((ch, i) => R(ch, (0.25 * Math.sin(ph + i * 1.3) * mv + 0.04 * Math.sin(t * 2 + i + ph0) + (c.atk >= 0 ? 0.6 * Math.sin(c.atk * Math.PI * 2) : 0)) * (dead ? 0 : 1), 0, 0.12 * Math.cos(ph + i) * mv));
  (rig.cloth || []).forEach((cl, i) => R(cl, (i ? 1 : -1) * (0.18 * Math.abs(Math.sin(ph)) * mv + 0.03 * Math.sin(t * 2.1 + i + ph0))));
  base.die(inner, c);
}

// =====================================================================================
//  BURNING EFFIGY
// =====================================================================================
/**
 * One woven member of the effigy from a to b: a burning core (sculpt) inside a lattice of withies (hard). Up close
 * the lattice is staves, hoops and a winding binder; from the third level a few thick staves and two hoops stand in.
 * C: { wicker, char, glow }. opt: { staves, hoops, twist, bulge, seed, core (radius factor), sr (withy radius) }.
 */
function wickerCage(a, b, ra, rb, C, opt = {}) {
  const n = opt.staves ?? 8, m = opt.hoops ?? 3, tw = opt.twist ?? 0.5, bulge = opt.bulge ?? 0.12, sr = opt.sr ?? 0.009, r = rng(opt.seed ?? 1);
  const d = sub3(b, a), dn = norm3(d);
  _vy.set(dn[0], dn[1], dn[2]); _vx.set(1, 0, 0); if (Math.abs(dn[0]) > 0.9) _vx.set(0, 0, 1);
  _vz.crossVectors(_vx, _vy).normalize(); _vx.crossVectors(_vy, _vz).normalize();
  const U = [_vx.x, _vx.y, _vx.z], V = [_vz.x, _vz.y, _vz.z];
  const rad = (t) => lerp(ra, rb, t) * (1 + bulge * Math.sin(Math.PI * t));
  const ring = (t, ang, k = 1) => { const rr = rad(t) * k; return [a[0] + d[0] * t + (U[0] * Math.cos(ang) + V[0] * Math.sin(ang)) * rr, a[1] + d[1] * t + (U[1] * Math.cos(ang) + V[1] * Math.sin(ang)) * rr, a[2] + d[2] * t + (U[2] * Math.cos(ang) + V[2] * Math.sin(ang)) * rr]; };
  const prims = [], hard = [];
  const wk = () => tone(C.wicker, (r() - 0.5) * 0.03, (r() - 0.5) * 0.1, (r() - 0.5) * 0.14);
  for (let i = 0; i < n; i++) {
    const a0 = i / n * Math.PI * 2 + r() * 0.2, over = 0.06 + r() * 0.1;
    hard.push(H.tube([-over, 0.3, 0.7, 1 + over * r()].map((t) => ring(t, a0 + tw * t, 1 + (r() - 0.5) * 0.08)), sr * (0.8 + r() * 0.6), 6, 4).color(wk()).pbr(0.9).lod(1));
  }
  for (let j = 0; j < m; j++) { const t = (j + 0.5) / m; hard.push(orient(H.torus(rad(t) * 1.03, sr * 0.9, 12, 4).rot(90, 0, 0), add3(a, mul3(d, t)), d).color(wk()).pbr(0.9).lod(1)); }
  for (let h = 0; h < 2; h++) { const pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(ring(t, h * Math.PI + (h ? -1 : 1) * t * Math.PI * 1.6, 1.05)); } hard.push(H.tube(pts, sr * 0.7, 18, 3).color(wk()).pbr(0.9).lod(0)); }
  for (let i = 0; i < 5; i++) { const a0 = i / 5 * Math.PI * 2 + 0.3; hard.push(rod(ring(0, a0), ring(1, a0 + tw), sr * 2.3, C.wicker, 4, sr * 2.3).pbr(0.9).from(2)); }
  for (const t of [0.22, 0.78]) hard.push(orient(H.torus(rad(t) * 1.03, sr * 1.9, 8, 3).rot(90, 0, 0), add3(a, mul3(d, t)), d).color(tone(C.wicker, 0, 0, -0.05)).pbr(0.9).from(2));
  const k = opt.core ?? 0.6;
  prims.push(S.capsule(add3(a, mul3(d, 0.06)), add3(a, mul3(d, 0.94)), ra * k, rb * k).color(C.glow).glow(1.0).bump(0.016, 30, 'rock').tint(0.7, 22));
  return { prims, hard };
}
/** a tongue of flame rising from the origin: an orange skin round a brighter heart */
function flame(len, r, glow, bend = 0) {
  const prof = (k) => [[0.001, 0], [0.55 * r * k, len * 0.12 * k], [0.62 * r * k, len * 0.3 * k], [0.4 * r * k, len * 0.58 * k], [0.14 * r * k, len * 0.85 * k], [0.001, len * k]];
  return [keep(H.lathe(prof(1), 6).rot(bend, 0, bend * 0.6).color(mix(glow, 0xff2206, 0.6)).glow(1.1).pbr(0.6)), keep(H.lathe(prof(0.6), 5).rot(bend * 0.6, 40, 0).at(0, len * 0.04, 0).color(mix(glow, 0xffa030, 0.4)).glow(1.5).pbr(0.6)).lod(1)];
}
function skullParts(s, bone) {
  return [H.sphere(0.042 * s, 9).scale(0.92, 1, 1.08).color(bone).pbr(0.6), bx(0.05 * s, 0.03 * s, 0.045 * s).at(0, -0.04 * s, 0.018 * s).color(bone).pbr(0.6),
    H.sphere(0.012 * s, 6).at(0.017 * s, -0.004 * s, 0.038 * s).color(0x1a1210).lod(1), H.sphere(0.012 * s, 6).at(-0.017 * s, -0.004 * s, 0.038 * s).color(0x1a1210).lod(1), H.cone(0.006 * s, 0.014 * s, 4).at(0, -0.022 * s, 0.045 * s).color(0x1a1210).lod(1)];
}
const thighBone = (len, bone) => [H.cyl(0.011, 0.011, len, 6).color(bone).pbr(0.6), H.sphere(0.02, 6).at(0.008, len / 2, 0).color(bone).pbr(0.6).lod(1), H.sphere(0.02, 6).at(-0.008, len / 2, 0).color(bone).pbr(0.6).lod(1), H.sphere(0.02, 6).at(0, -len / 2, 0).color(bone).pbr(0.6).lod(1)];
function burningEffigy(def, o = {}) {
  const WICKER = col(o.wicker, 0x6a4a2a), CHAR = col(o.char, 0x2a2226), BONE = col(o.bone, 0xd8cfb4), GLOW = col(o.glow, 0xff6a2a);
  const ROPE = 0xa89060, IRON = 0x3a3432, TIMBER = tone(WICKER, 0, -0.08, -0.08), C = { wicker: WICKER, char: CHAR, glow: mix(GLOW, 0xf02808, 0.5) };
  const N = rigOf();
  const char = (q) => q.color(CHAR).pbr(0.95).bump(0.014, 44, 'rock').tint(0.25, 30);
  const lash = (p, dir, r) => orient(H.torus(r, 0.012, 10, 4).rot(90, 0, 0), p, dir).color(ROPE).pbr(0.95).lod(2);
  const put = (n, part) => { n.prims.push(part.prims); n.hard.push(part.hard); };
  N('root', null, [0, 0, 0]);
  const HY = 0.64;
  // the hips: a basket of withies with a ragged skirt of loose ends
  const Hp = N('hips', 'root', [0, HY, 0], { detail: 0.6 });
  put(Hp, wickerCage([0, HY - 0.1, 0], [0, HY + 0.1, 0], 0.2, 0.19, C, { staves: 12, hoops: 2, seed: 2, bulge: 0.2 }));
  Hp.prims.push(char(S.torus(0.17, 0.05).at(0, HY - 0.04, 0).blend(0.02)));
  { const r = rng(12); for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2, l = 0.08 + r() * 0.12; Hp.hard.push(rod([Math.cos(a) * 0.2, HY - 0.08, Math.sin(a) * 0.2], [Math.cos(a) * (0.22 + r() * 0.04), HY - 0.08 - l, Math.sin(a) * (0.22 + r() * 0.04)], 0.007, tone(WICKER, 0, 0, (r() - 0.5) * 0.14), 4, 0.003).pbr(0.9).lod(1)); } }
  Hp.hard.push(skullParts(1.1, BONE).map((h) => h.rot(0, 70, 0).at(0.215, HY + 0.02, 0.04)), lash([0, HY + 0.1, 0], [0, 1, 0], 0.2));
  // legs: thigh and shin baskets on old timbers
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', J = [sx * 0.13, HY - 0.04, 0], K = [sx * 0.15, 0.34, 0.03], A = [sx * 0.15, 0.07, 0];
    const up = N(`leg${nm}`, 'root', J, { rig: 'legs', detail: 0.6 }), lo = N(`shin${nm}`, `leg${nm}`, K, { rig: 'shins', detail: 0.6 });
    put(up, wickerCage(J, K, 0.1, 0.075, C, { staves: 8, hoops: 2, seed: 20 + sx }));
    up.prims.push(char(S.sphere(0.07).at(...K).blend(0.02)));
    up.hard.push(lash(lerp3(J, K, 0.95), sub3(K, J), 0.08));
    put(lo, wickerCage(K, A, 0.075, 0.06, C, { staves: 7, hoops: 2, seed: 30 + sx }));
    lo.prims.push(char(S.sphere(0.068).at(...K)), char(S.ellipsoid(0.07, 0.04, 0.09).at(A[0], 0.05, A[2] + 0.03).blend(0.02)));
    for (let i = -1; i <= 1; i++) lo.hard.push(H.cyl(0.026, 0.03, 0.2, 6).rot(90, i * 16, 0).at(A[0] + i * 0.05, 0.03, A[2] + 0.07).color(tone(TIMBER, 0, 0, i * 0.04)).pbr(0.9));
    lo.hard.push(H.cyl(0.02, 0.024, 0.34, 6).at(K[0], lerp(K[1], A[1], 0.5), K[2] + 0.075).color(TIMBER).pbr(0.9), lash(lerp3(K, A, 0.9), [0, 1, 0], 0.066));
    if (sx > 0) lo.hard.push(thighBone(0.16, BONE).map((h) => h.rot(0, 0, 70).at(K[0] + 0.07, 0.22, K[2] + 0.02)));
  }

  // the trunk: a great barrel of weave, charred round the chest, a cage set in its breast
  const T = N('torso', 'root', [0, HY + 0.05, 0], { rig: 'torso', detail: 0.6 });
  put(T, wickerCage([0, HY + 0.08, 0], [0, 1.12, 0.01], 0.19, 0.245, C, { staves: 16, hoops: 4, seed: 4, twist: 0.7, bulge: 0.1, core: 0.68 }));
  T.prims.push(char(S.torus(0.2, 0.06).scale(1).at(0, 0.98, 0).blend(0.02)), char(S.ellipsoid(0.13, 0.1, 0.08).at(-0.12, 0.86, 0.17).blend(0.02)), char(S.ellipsoid(0.16, 0.08, 0.14).at(0, 1.12, 0).blend(0.02)));
  T.prims.push(...S.mirrorX([char(S.sphere(0.1).at(0.27, 1.07, 0).blend(0.02))]));
  T.hard.push(lash([0, 1.1, 0.005], [0, 1, 0], 0.255), lash([0, HY + 0.12, 0], [0, 1, 0], 0.2));
  // the offering cage
  { const cz = 0.235, cy = 0.9; T.hard.push(bx(0.2, 0.014, 0.07).at(0, cy + 0.11, cz).color(IRON).pbr(0.6, 0.7), bx(0.2, 0.014, 0.07).at(0, cy - 0.11, cz).color(IRON).pbr(0.6, 0.7));
    for (let i = -2; i <= 2; i++) T.hard.push(H.cyl(0.006, 0.006, 0.22, 4).at(i * 0.046, cy, cz + 0.03).color(IRON).pbr(0.6, 0.7).lod(1));
    T.hard.push(H.sphere(0.06, 8).scale(1, 1.2, 0.6).at(0, cy - 0.02, cz - 0.01).color(0x4a3a2a).pbr(0.95), skullParts(0.85, BONE).map((h) => h.at(0.02, cy + 0.045, cz).lod(1))); }
  // skulls and bones tied into the weave
  T.hard.push(skullParts(1.15, BONE).map((h) => h.rot(0, -50, 10).at(-0.2, 0.78, 0.14)), skullParts(1, BONE).map((h) => h.rot(10, 160, 0).at(0.08, 0.88, -0.24)));
  T.hard.push(thighBone(0.2, BONE).map((h) => h.rot(0, 0, 50).at(0.14, 0.78, 0.2)), thighBone(0.2, BONE).map((h) => h.rot(0, 0, -50).at(0.14, 0.78, 0.2)), thighBone(0.18, BONE).map((h) => h.rot(20, 0, 80).at(-0.1, 1.0, -0.24)));

  // the head: a faceless ball of weave under a crown of broken spear-shafts
  const HC = [0, 1.28, 0.02], Hd = N('head', 'torso', [0, 1.15, 0], { rig: 'head', detail: 0.7 });
  put(Hd, wickerCage([HC[0], HC[1] - 0.12, HC[2]], [HC[0], HC[1] + 0.12, HC[2]], 0.075, 0.08, C, { staves: 10, hoops: 3, seed: 6, bulge: 0.75, twist: 0.9, core: 1.05 }));
  Hd.prims.push(char(S.ellipsoid(0.07, 0.03, 0.07).at(HC[0], HC[1] + 0.13, HC[2]).blend(0.01)));
  { const r = rng(44); for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2 + 0.2, l = 0.1 + r() * 0.15, p0 = [HC[0] + Math.cos(a) * 0.085, HC[1] + 0.06, HC[2] + Math.sin(a) * 0.085], p1 = [HC[0] + Math.cos(a) * (0.13 + l * 0.35), HC[1] + 0.06 + l, HC[2] + Math.sin(a) * (0.13 + l * 0.35)];
    Hd.hard.push(rod(p0, p1, 0.011, tone(TIMBER, 0, 0, (r() - 0.5) * 0.1), 5).pbr(0.9));
    if (i % 3 === 0) Hd.hard.push(spike(p1, sub3(p1, p0), 0.09, 0.022, 0x6a6660, 4).pbr(0.4, 0.9));
    else Hd.hard.push(spike(p1, add3(sub3(p1, p0), [0.05, 0, 0.03]), 0.03, 0.011, CHAR, 3).lod(1));
  } }
  Hd.hard.push(lash([HC[0], HC[1] + 0.055, HC[2]], [0, 1, 0], 0.1));

  // the arms; the right one is the burning brand it sweeps with
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', Sh = [sx * 0.31, 1.06, 0], El = [sx * 0.37, 0.76, 0], Wr = [sx * 0.37, 0.46, 0.04];
    const A = N(`arm${nm}`, 'torso', Sh, { rig: 'arms', detail: 0.6 }), F = N(`fore${nm}`, `arm${nm}`, El, { rig: 'forearms', detail: 0.6 });
    put(A, wickerCage(Sh, El, 0.085, 0.07, C, { staves: 8, hoops: 2, seed: 50 + sx }));
    A.prims.push(char(S.sphere(0.085).at(...Sh).blend(0.02)));
    A.hard.push(lash(lerp3(Sh, El, 0.94), sub3(El, Sh), 0.075));
    put(F, wickerCage(El, Wr, 0.07, 0.06, C, { staves: 7, hoops: 2, seed: 60 + sx, core: sx < 0 ? 0.8 : 0.6 }));
    F.prims.push(char(S.sphere(0.066).at(...El)));
    const Hn = N(`hand${nm}`, `fore${nm}`, Wr, { rig: sx < 0 ? 'weapon' : 'hands', detail: 0.6 });
    Hn.prims.push(char(S.ellipsoid(0.06, 0.07, 0.06).at(Wr[0], Wr[1] - 0.04, Wr[2])));
    for (let i = 0; i < 4; i++) { const fx = Wr[0] + (i - 1.5) * 0.03; Hn.hard.push(H.tube([[fx, Wr[1] - 0.06, Wr[2] + 0.02], [fx + (i - 1.5) * 0.012, Wr[1] - 0.15, Wr[2] + 0.05], [fx + (i - 1.5) * 0.016, Wr[1] - 0.21, Wr[2] + 0.02]], [0.014, 0.011, 0.005], 6, 4).color(tone(WICKER, 0, 0, -0.08)).pbr(0.9)); }
    Hn.hard.push(lash(Wr, [0, 1, 0], 0.062));
    if (sx > 0) F.hard.push(skullParts(0.9, BONE).map((h) => h.rot(0, 90, 0).at(El[0] + 0.07, El[1] - 0.1, El[2])));
  }
  // flames: crown, shoulders, back, and the brand arm
  const fl = (name, parent, p, len, r, bend) => { const n = N(name, parent, p, { rig: 'flames' }); n.hard.push(flame(len, r, GLOW, bend).map((h) => h.at(...p))); };
  fl('flameH', 'head', [0, 1.4, 0.02], 0.26, 0.085, 6);
  fl('flameSL', 'torso', [0.25, 1.14, -0.03], 0.22, 0.07, -10); fl('flameSR', 'torso', [-0.25, 1.14, -0.03], 0.26, 0.075, 10);
  fl('flameB', 'torso', [0.02, 1.08, -0.2], 0.3, 0.08, -24); fl('flameC', 'torso', [0.05, 1.0, 0.2], 0.16, 0.05, 16);
  fl('flameE', 'armR', [-0.4, 0.8, -0.02], 0.2, 0.06, 0); fl('flameF', 'foreR', [-0.41, 0.6, 0.0], 0.22, 0.06, 8); fl('flameW', 'handR', [-0.37, 0.44, 0.04], 0.3, 0.085, 0);
  fl('flameK', 'legL', [0.19, 0.4, -0.04], 0.14, 0.045, -12);
  // sparks and burning twigs it sheds
  for (let i = 0; i < 6; i++) {
    const Sp = N(`spark${i}`, 'root', [0, 0.9, 0], { rig: 'sparks' });
    if (i % 2) Sp.hard.push(keep(bx(0.022, 0.022, 0.022).rot(30, 20, 40).at(0, 0.9, 0).color(mix(GLOW, 0xffc060, 0.4)).glow(2)));
    else Sp.hard.push(H.cyl(0.006, 0.006, 0.07, 4).rot(40, 0, 60).at(0, 0.9, 0).color(CHAR).pbr(0.9), keep(H.sphere(0.012, 5).at(0.03, 0.918, 0).color(GLOW).glow(2)));
  }
  return { kind: 'yfb.effigy', attack: 'swing', hold: 'one', nodes: finish(N.nodes) };
}

/**
 * The effigy walks slow and stiff, every flame on it guttering and its sparks rising. Attack: the brand arm flares
 * as it sweeps. Death: it folds and the fire sinks to embers.
 */
function effigyAnim(rig, inner, c, base) {
  const { R, P } = base, t = c.t, ph0 = c.phase || 0, dead = c.dead > 0, mv = c.moving && !dead ? 1 : 0, s = inner.scale.y || 1;
  settle(inner);
  const ph = lumber(rig, inner, c, base, 4.4, 0.4, 0.03);
  if (rig.torso && !dead) { rig.torso.rotation.z += 0.04 * Math.sin(ph) * mv; rig.torso.rotation.x += 0.04 + 0.015 * Math.sin(t * 1.2 + ph0); }
  const flare = c.atk >= 0 && !dead ? Math.sin(c.atk * Math.PI) : 0, de = dead ? smooth(c.dead * 1.2) : 0;
  (rig.flames || []).forEach((f, i) => {
    const fk = 0.5 + 0.5 * Math.sin(t * (9 + i * 1.3) + i * 2.1 + ph0), brand = i >= 5 && i <= 7 ? flare : 0;
    f.scale.set((1 + 0.12 * Math.sin(t * 7 + i)) * (1 - 0.7 * de) * (1 + 0.5 * brand), (0.8 + 0.4 * fk + 0.9 * brand + 0.25 * mv) * (1 - 0.85 * de), (1 + 0.12 * Math.cos(t * 6 + i * 2)) * (1 - 0.7 * de) * (1 + 0.5 * brand));
    R(f, 0.12 * Math.sin(t * 5.3 + i * 1.7) + 0.3 * mv, 0, 0.14 * Math.sin(t * 4.1 + i * 2.9));
  });
  (rig.sparks || []).forEach((sp, i) => {
    const u = ((t * (0.35 + i * 0.05) + i * 0.37 + ph0) % 1 + 1) % 1, a = i * 2.4 + ph0;
    P(sp, Math.cos(a) * (0.15 + 0.25 * u) + 0.05 * Math.sin(t * 3 + i), (dead ? -0.5 : -0.2) + u * (0.75 + 0.2 * mv), Math.sin(a) * (0.15 + 0.25 * u) - 0.3 * u * mv);
    sp.scale.setScalar(Math.max(0.001, Math.sin(u * Math.PI) * (dead ? 1 - de : 1) * (1 + flare)));
    R(sp, t * 3 + i, t * 2, 0);
  });
  if (rig.hands) R(rig.hands[0], 0.1 * Math.sin(t * 1.3 + ph0));
  if (base.die(inner, c)) { inner.position.y += 0.06 * de * s; if (rig.head) rig.head.rotation.x += 0.4 * de; }
}

// =====================================================================================
//  GLOAMING MOTH
// =====================================================================================
function gloamMoth(def, o = {}) {
  const DAWN = col(o.dawn, 0xe8dcc0), DUSK = col(o.dusk, 0x4a3a5a), FUR = col(o.fur, 0xb8b0a0), GLOW = col(o.glow, 0xc8a8ff);
  const GOLD = 0xd8a840, DARK = tone(FUR, 0, 0, -0.3), cDawn = rgb(DAWN), cDusk = rgb(DUSK), cGold = rgb(GOLD), cFur = rgb(FUR), cPale = rgb(mix(DAWN, 0xffffff, 0.4)), cDeep = rgb(tone(DUSK, 0, 0.05, -0.12)), cUmber = rgb(0x6a5238), cGlow = rgb(mix(GLOW, 0xffffff, 0.25));
  const N = rigOf();
  const fur = (q, k = 1) => q.color(FUR).pbr(0.95).tint(0.14, 30).bump(0.009 * k, 60, 'fur');
  N('root', null, [0, 0, 0]);
  const BY = 0.56, B = N('body', 'root', [0, BY, 0], { rig: 'body', detail: 1.3 });
  // thorax, a pale ruff, the head with its great dark eyes
  B.prims.push(fur(S.ellipsoid(0.09, 0.085, 0.115).at(0, BY, 0.03)));
  B.prims.push(fur(S.ellipsoid(0.07, 0.075, 0.07).at(0, BY + 0.02, -0.04).blend(0.03)));
  B.prims.push(S.torus(0.062, 0.034).rot(82, 0, 0).at(0, BY + 0.012, 0.125).color(mix(FUR, DAWN, 0.6)).pbr(0.95).bump(0.012, 70, 'fur').blend(0.015));
  B.prims.push(fur(S.sphere(0.056).at(0, BY + 0.012, 0.18).blend(0.012), 0.6));
  B.prims.push(S.ellipsoid(0.03, 0.025, 0.03).at(0, BY - 0.012, 0.225).color(DARK).pbr(0.6).blend(0.012));
  for (const sx of [1, -1]) B.hard.push(H.sphere(0.03, 12).at(sx * 0.04, BY + 0.022, 0.2).color(0x120e16).pbr(0.08, 0.2), H.sphere(0.008, 6).at(sx * 0.05, BY + 0.036, 0.222).color(mix(GLOW, 0xffffff, 0.5)).glow(1.2).lod(1));
  // a curled tongue
  B.hard.push(H.torus(0.016, 0.004, 10, 4, Math.PI * 1.6).rot(0, 90, 0).at(0, BY - 0.035, 0.235).color(DARK).pbr(0.6).lod(1));
  // six thin legs tucked up under the thorax
  for (const sx of [1, -1]) for (let i = 0; i < 3; i++) {
    const z = 0.09 - i * 0.055, p0 = [sx * 0.045, BY - 0.065, z], p1 = [sx * (0.1 + i * 0.01), BY - 0.12, z + 0.04 - i * 0.03], p2 = [sx * 0.06, BY - 0.2, z + 0.07 - i * 0.05], p3 = [sx * 0.07, BY - 0.25, z + 0.04 - i * 0.05];
    B.hard.push(H.tube([p0, p1, p2, p3], [0.009, 0.007, 0.005, 0.003], 8, 4).color(DARK).pbr(0.7).lod(1));
  }
  // the abdomen: banded, drooping, a tuft at the tip
  const Ab = N('abdomen', 'body', [0, BY - 0.01, -0.07], { rig: 'abdomen', detail: 1.2 });
  Ab.prims.push(fur(S.ellipsoid(0.074, 0.19, 0.07).rot(78, 0, 0).at(0, BY - 0.04, -0.2), 0.7));
  for (let i = 0; i < 5; i++) Ab.prims.push(S.torus(0.07 - i * 0.008, 0.012).rot(78, 0, 0).at(0, BY - 0.022 - i * 0.012, -0.1 - i * 0.055).color(tone(FUR, 0, 0, -0.14)).pbr(0.95).paint(0.006, 0.003));
  Ab.prims.push(S.ellipsoid(0.035, 0.03, 0.05).at(0, BY - 0.085, -0.385).color(mix(FUR, DAWN, 0.7)).pbr(0.95).bump(0.012, 70, 'fur').blend(0.02));
  // feathery antennae
  for (const sx of [1, -1]) {
    const p = [sx * 0.026, BY + 0.058, 0.19], An = N(`antenna${sx > 0 ? 'L' : 'R'}`, 'body', p, { rig: 'antennae' });
    const spine = pathFn([p, [sx * 0.07, BY + 0.14, 0.25], [sx * 0.13, BY + 0.19, 0.3], [sx * 0.2, BY + 0.2, 0.33]]);
    An.hard.push(H.tube([0, 0.33, 0.66, 1].map(spine), [0.006, 0.005, 0.004, 0.002], 10, 4).color(DARK).pbr(0.7));
    for (const w of [1, -1]) An.hard.push(skin(spine, (u) => { const q = spine(u), k = 0.045 * Math.sin(Math.PI * (0.08 + 0.9 * u)); return [q[0] + w * k * 0.5 * sx, q[1] + k * 0.3 * w, q[2] - w * k * 0.9]; }, 14, 1, (u, v) => (Math.sin(u * 90) > 0 ? cFur : rgb(DARK)), { rough: 0.9 }));
  }
  // wings: a skin from the leading edge to the inner edge, painted per vertex
  const wing = (lead, inner, colFn, glow, bulge) => [[34, 18, 0], [20, 10, 1], [12, 6, 2]].map(([nu, nv, far]) => { const h = skin(pathFn(lead), pathFn(inner), nu, nv, colFn, { rough: 0.85, warp: (u, v) => { const k = Math.sin(Math.PI * v) * u * u; return [bulge[0] * k, 0.035 * Math.sin(Math.PI * u) * (1 - v) + 0.012 * Math.sin(v * 9 + u * 5) * u, bulge[1] * k]; } }).glow(glow); return far === 2 ? h.from(2) : far ? h.lod(1).from(1) : h.lod(0); });
  const veinK = (v, n) => { const f = Math.abs(((v * n) % 1) - 0.5); return f < 0.07 ? 1 : 0; };
  const foreCol = (u, v) => {
    let c = mixRgb(cDawn, cPale, noise3(u * 9, v * 9, 1.3));
    if (u < 0.22) c = mixRgb(cFur, c, u / 0.22);
    c = mixRgb(c, cUmber, 0.22 * veinK(v, 7) * (u > 0.15 ? 1 : 0));
    const band = Math.abs(u - 0.8 - 0.035 * Math.sin(v * 22)); if (band < 0.022) c = mixRgb(c, cUmber, 0.55);
    const band2 = Math.abs(u - 0.4 - 0.03 * Math.sin(v * 17 + 1)); if (band2 < 0.014) c = mixRgb(c, cGold, 0.5);
    const d = Math.hypot((u - 0.61) / 0.115, (v - 0.42) / 0.2);
    if (d < 1) c = d < 0.28 ? rgb(0x2a2030) : d < 0.5 ? cGlow : d < 0.8 ? cGold : mixRgb(cGold, cUmber, 0.6);
    if (u > 0.955) c = mixRgb(cGold, cUmber, 0.4);
    if (v < 0.035) c = mixRgb(c, cUmber, 0.5);
    return c;
  };
  const hindCol = (u, v) => {
    let c = mixRgb(cDusk, cDeep, noise3(u * 8, v * 8, 4.1));
    if (u < 0.2) c = mixRgb(cFur, c, u / 0.2);
    c = mixRgb(c, cDeep, 0.5 * veinK(v, 6) * (u > 0.15 ? 1 : 0));
    // a row of pale crescents inside the margin
    const cv = ((v * 6) % 1) - 0.5, cu = (u - 0.8) / 0.09, dd = Math.hypot(cu, cv / 0.42), d2 = Math.hypot(cu + 0.45, cv / 0.42);
    if (v > 0.06 && v < 0.96 && dd < 1 && d2 > 0.92) c = cPale;
    const d = Math.hypot((u - 0.5) / 0.1, (v - 0.5) / 0.17);
    if (d < 1) c = d < 0.35 ? rgb(0x1a1422) : d < 0.7 ? cGlow : cPale;
    if (u > 0.96) c = cGlow;
    return c;
  };
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', X = sideX(sx);
    const fr = [0.055, BY + 0.045, 0.085], Wf = N(`wingF${nm}`, 'body', X(fr), { rig: 'wings' });
    const fw = wing([fr, [0.3, BY + 0.045, 0.24], [0.56, BY + 0.045, 0.27], [0.74, BY + 0.045, 0.2]], [[0.05, BY + 0.045, 0.0], [0.2, BY + 0.045, -0.06], [0.4, BY + 0.045, -0.12], [0.57, BY + 0.045, -0.15]], foreCol, 0.12, [0.09, -0.02]);
    Wf.hard.push(fw.map((h) => (sx > 0 ? h : h.mirrorX())));
    const hr = [0.05, BY + 0.03, -0.02], Wh = N(`wingH${nm}`, 'body', X(hr), { rig: 'wings' });
    const hw = wing([hr, [0.22, BY + 0.03, -0.03], [0.4, BY + 0.03, -0.1], [0.52, BY + 0.03, -0.17]], [[0.045, BY + 0.03, -0.1], [0.08, BY + 0.03, -0.25], [0.13, BY + 0.03, -0.4], [0.2, BY + 0.03, -0.52]], hindCol, 0.4, [0.1, -0.11]);
    Wh.hard.push(hw.map((h) => (sx > 0 ? h : h.mirrorX())));
  }
  // wing dust: slow falling motes
  for (let i = 0; i < 7; i++) { const M = N(`mote${i}`, 'root', [0, BY, 0], { rig: 'motes' }); M.hard.push(keep(H.sphere(0.012 + (i % 3) * 0.004, 5).at(0, BY, 0).color(mix(GLOW, 0xffffff, 0.2)).glow(1.8))); }
  return { kind: 'yfb.moth', attack: 'bite', nodes: finish(N.nodes) };
}

/**
 * The moth flies in a loose bobbing flutter: the forewings clap high and the hindwings follow a beat behind, the body
 * rising as they fall. Dust drifts down from the wings. Landed, it fans slowly. Attack: it stoops, beats hard and
 * shakes a burst of dust loose. Death: the wings fold above its back and it drops on its side.
 */
function mothAnim(rig, inner, c, base) {
  const { R, P, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, dead = c.dead > 0;
  const mv = c.moving && !dead ? 1 : 0, air = (c.flying || c.moving) && !dead ? 1 : 0, a = dead ? -1 : c.atk, de = dead ? smooth(c.dead * 1.6) : 0;
  settle(inner);
  const stoop = a >= 0 ? keys(a, [[0, 0], [0.32, -0.5], [0.52, 1], [0.78, 0.5], [1, 0]]) : 0;
  const beat = t * (air ? 12.5 + 2 * mv + 3 * Math.abs(stoop) : 2.4) + ph, amp = air ? 1 : 0.22;
  (rig.wings || []).forEach((w, i) => {
    const sg = sgn(w, i), hind = i >= 2;
    const ang = dead ? 1.35 * de + (1 - de) * 0.4 : (air ? 0.28 : 0.85) + amp * (hind ? 0.62 : 0.78) * Math.sin(beat - (hind ? 0.55 : 0));
    R(w, (hind ? -0.1 : 0.12) * Math.cos(beat) * amp, sg * (hind ? -0.12 : 0.1) * (air ? Math.cos(beat) : 0), sg * ang);
  });
  R(rig.body, -0.32 * air + 0.06 * Math.sin(beat + 0.6) * amp + 0.55 * Math.max(0, stoop) - 0.3 * Math.max(0, -stoop), 0.06 * Math.sin(t * 1.3 + ph), 0.05 * Math.sin(t * 1.9 + ph));
  if (rig.abdomen) R(rig.abdomen[0], 0.22 * air + 0.1 * Math.sin(beat + 1.4) * amp + 0.3 * de - 0.3 * Math.max(0, stoop), 0.05 * Math.sin(t * 2.3 + ph));
  (rig.antennae || []).forEach((an, i) => R(an, 0.12 * Math.sin(t * 2.7 + i * 1.3 + ph) - 0.3 * mv + 0.4 * de, 0.1 * Math.sin(t * 1.9 + i * 2 + ph), 0));
  (rig.motes || []).forEach((m, i) => {
    const u = ((t * (0.22 + i * 0.03) + i * 0.31 + ph) % 1 + 1) % 1, side = i % 2 ? 1 : -1, r0 = 0.15 + (i * 0.37 % 1) * 0.4;
    P(m, side * r0 + 0.05 * Math.sin(t * 1.7 + i * 2), -0.02 - u * 0.5, -0.1 + ((i * 0.53) % 1) * 0.2 - 0.25 * u * mv + 0.04 * Math.cos(t * 1.3 + i));
    m.scale.setScalar(Math.max(0.001, Math.sin(u * Math.PI) * (dead ? 1 - de : 1) * (1 + 1.6 * Math.max(0, stoop))));
  });
  inner.position.x = air * 0.04 * Math.sin(t * 1.7 + ph) * s;
  inner.position.z = 0.22 * Math.max(0, stoop) * s;
  inner.position.y = (dead ? -0.3 * de - Math.max(0, c.dead - 0.8) * 0.5 : air * (-0.055 * Math.sin(beat) + 0.05 * Math.sin(t * 2.1 + ph)) - (air ? 0 : 0.25) - 0.1 * Math.max(0, stoop)) * s;
  inner.rotation.z = (Math.sin(ph * 5) > 0 ? 1 : -1) * 1.3 * de;
}

// =====================================================================================
//  SCALE-GUARDIAN
// =====================================================================================
/** a glowing spiral lying on a flat face: c = centre, ax/ay = the face's two axes. Fine up close, coarse beyond. */
function spiral(c, ax, ay, r0, turns, color, w = 0.007) {
  const nrm = [ax[1] * ay[2] - ax[2] * ay[1], ax[2] * ay[0] - ax[0] * ay[2], ax[0] * ay[1] - ax[1] * ay[0]];
  const pts = (n) => { const out = []; for (let i = 0; i <= n; i++) { const k = i / n, a = k * turns * Math.PI * 2, r = r0 * (1 - 0.85 * k); out.push([c[0] + (ax[0] * Math.cos(a) + ay[0] * Math.sin(a)) * r + nrm[0] * 0.006, c[1] + (ax[1] * Math.cos(a) + ay[1] * Math.sin(a)) * r + nrm[1] * 0.006, c[2] + (ax[2] * Math.cos(a) + ay[2] * Math.sin(a)) * r + nrm[2] * 0.006]); } return out; };
  const n = Math.round(turns * 10);
  return [keep(H.tube(pts(n), w, n * 2, 4).color(color).glow(1.25)).lod(1), keep(H.tube(pts(Math.round(turns * 5)), w * 1.5, Math.round(turns * 5), 3).color(color).glow(1.25)).from(2)];
}
function scaleGuardian(def, o = {}) {
  const BARK = col(o.bark, 0x5a4a2a), LEAF = col(o.leaf, 0x6a9a4a), STONE = col(o.stone, 0x8a8a80), MOSS = col(o.moss, 0x5a7a52), GLOW = col(o.glow, 0xc8a8ff);
  const HEART = mix(BARK, 0xd8b070, 0.6), LICHEN = mix(STONE, 0xc8c880, 0.5), SHOOT = tone(LEAF, 0.02, 0.1, 0.12), ROPE = 0xa89060, DARK = 0x1c1810;
  const N = rigOf();
  const bark = (q) => q.color(BARK).pbr(0.95).tint(0.2, 14).bump(0.02, 15, 'fur');
  const stone = (q) => q.color(STONE).pbr(0.85).tint(0.12, 9).bump(0.007, 30, 'rock');
  const moss = (q) => q.color(MOSS).pbr(1).bump(0.008, 60, 'noise').paint(0.01, 0.005);
  const leaves = (p, r, sd = 0) => S.ellipsoid(r, r * 0.72, r * 0.9).at(...p).color(tone(LEAF, 0, 0, (sd % 3 - 1) * 0.05)).pbr(0.8).bump(r * 0.2, 2.6 / r, 'scales').tint(0.2, 30).blend(0.012);
  const shoot = (p, d, len) => [H.tube([p, add3(p, mul3(d, len * 0.6)), add3(p, add3(mul3(d, len), [0, len * 0.25, 0]))], [len * 0.07, len * 0.05, len * 0.02], 6, 4).color(SHOOT).pbr(0.7).lod(1), orient(H.sphere(len * 0.2, 6).scale(0.6, 1, 0.14), add3(p, add3(mul3(d, len), [0, len * 0.25, 0])), add3(d, [0, 0.6, 0])).color(SHOOT).pbr(0.7).lod(1), orient(H.sphere(len * 0.17, 6).scale(0.6, 1, 0.14), add3(p, mul3(d, len * 0.6)), add3(d, [0.5, 0.2, 0.3])).color(LEAF).pbr(0.7).lod(1)];
  const VIO = mix(GLOW, 0x8a52e8, 0.45);
  const seam = (y, h, d, z = 0) => S.box(0.018, h, d, 0.004).at(0, y, z).color(VIO).glow(0.9).cut(0.003);
  N('root', null, [0, 0, 0]);
  const HY = 0.56;
  // the hips: half root-bole, half block
  const Hp = N('hips', 'root', [0, HY, 0], { detail: 0.6, minRes: 17 });
  Hp.prims.push(stone(S.box(0.2, 0.2, 0.25, 0.02).at(-0.1, HY, 0)), bark(S.ellipsoid(0.15, 0.13, 0.15).at(0.09, HY, 0).blend(0.006)), seam(HY, 0.3, 0.4));
  Hp.prims.push(moss(S.ellipsoid(0.1, 0.03, 0.12).at(-0.11, HY + 0.1, 0.02)));
  // legs
  {
    const J = [0.13, HY - 0.03, 0], K = [0.15, 0.31, 0.03], A = [0.15, 0.08, 0];
    const { up, lo } = limb2(N, ['legL', 'shinL'], 'root', [J, K, A], [0.105, 0.085, 0.075], bark, { rigU: 'legs', rigL: 'shins', muscle: 1.1, detail: 0.53, minRes: 17 });
    up.prims.push(bark(S.ellipsoid(0.05, 0.04, 0.04).at(0.2, 0.42, 0.07).blend(0.02)), S.sphere(0.03).at(0.215, 0.42, 0.1).color(DARK).cut(0.008));
    lo.prims.push(bark(S.cone(0.115, 0.075, 0.1, 0.02).at(A[0], 0.06, A[2]).blend(0.03)));
    // roots for toes
    for (let i = 0; i < 5; i++) { const a = -0.9 + i * 0.5 + (i > 2 ? 0.9 : 0), l = 0.15 + (i % 2) * 0.05, d = [Math.sin(a), 0, Math.cos(a)]; lo.prims.push(...S.limb([[A[0] + d[0] * 0.07, 0.05, A[2] + d[2] * 0.07], [A[0] + d[0] * l * 0.6, 0.035, A[2] + d[2] * l * 0.6], [A[0] + d[0] * l + d[2] * 0.03, 0.012, A[2] + d[2] * l - d[0] * 0.03]], [0.04, 0.027, 0.01]).map((q) => bark(q).blend(0.015))); }
    lo.hard.push(shoot([A[0] + 0.07, 0.16, A[2] + 0.04], norm3([0.7, 0.5, 0.4]), 0.09));
  }
  {
    const J = [-0.13, HY - 0.03, 0], K = [-0.15, 0.31, 0.02], A = [-0.15, 0.07, 0];
    const up = N('legR', 'root', J, { rig: 'legs', detail: 0.53, minRes: 17 }), lo = N('shinR', 'legR', K, { rig: 'shins', detail: 0.53, minRes: 17 });
    up.prims.push(stone(S.box(0.17, 0.27, 0.19, 0.02).rot(-3, 0, -3).at(-0.14, 0.43, 0.01)));
    up.hard.push(spiral([-0.14, 0.44, 0.108], [1, 0, 0], [0, 1, 0], 0.055, 2.2, VIO));
    up.prims.push(S.sphere(0.035).at(-0.225, 0.52, 0.09).color(tone(STONE, 0, 0, -0.1)).bump(0.01, 40, 'rock').cut(0.004));
    lo.prims.push(stone(S.box(0.185, 0.25, 0.2, 0.02).at(-0.15, 0.2, 0.01)), stone(S.box(0.21, 0.08, 0.3, 0.02).at(-0.15, 0.04, 0.05).blend(0.006)));
    lo.prims.push(moss(S.ellipsoid(0.08, 0.03, 0.09).at(-0.15, 0.085, 0.14)), moss(S.ellipsoid(0.04, 0.07, 0.07).at(-0.245, 0.15, -0.02)));
    lo.prims.push(S.box(0.2, 0.012, 0.25, 0).rot(0, 0, 14).at(-0.15, 0.23, 0).color(tone(STONE, 0, 0, -0.14)).paint(0.004, -0.004));
  }

  // the trunk: oak on its left, standing stone on its right, the join a straight glowing seam
  const T = N('torso', 'root', [0, HY + 0.06, 0], { rig: 'torso', detail: 0.6, minRes: 17 });
  T.prims.push(stone(S.box(0.24, 0.52, 0.27, 0.025).rot(0, 0, -2).at(-0.125, 0.9, 0)), stone(S.box(0.2, 0.14, 0.24, 0.02).at(-0.21, 1.07, 0).blend(0.005)));
  T.prims.push(bark(S.ellipsoid(0.19, 0.27, 0.155).at(0.1, 0.9, 0).blend(0.004)), bark(S.ellipsoid(0.15, 0.1, 0.13).at(0.19, 1.06, 0).blend(0.04)), bark(S.ellipsoid(0.13, 0.12, 0.13).at(0.08, 0.68, 0).blend(0.04)));
  // burls, a hollow, an old wound showing pale heartwood with shoots at its lip
  T.prims.push(bark(S.sphere(0.055).at(0.2, 0.86, 0.12).blend(0.02)), bark(S.sphere(0.04).at(0.1, 1.0, 0.14).blend(0.02)), S.ellipsoid(0.035, 0.05, 0.04).at(0.21, 0.86, 0.16).color(DARK).cut(0.01));
  T.prims.push(S.ellipsoid(0.05, 0.09, 0.05).rot(0, 0, 20).at(0.13, 0.76, 0.15).color(HEART).pbr(0.7).cut(0.012));
  T.hard.push(shoot([0.12, 0.83, 0.15], norm3([0.2, 0.7, 0.7]), 0.1), shoot([0.16, 0.74, 0.14], norm3([0.7, 0.4, 0.6]), 0.08), shoot([0.27, 0.95, 0.03], norm3([1, 0.5, 0.2]), 0.09));
  // spirals, lichen, moss and a healed crack on the stone
  T.prims.push();
  T.hard.push(spiral([-0.13, 0.94, 0.137], [1, 0, 0], [0, 1, 0], 0.095, 2.3, VIO, 0.0075));
  T.hard.push(spiral([-0.14, 0.72, 0.137], [1, 0, 0], [0, 1, 0], 0.045, 1.7, VIO, 0.007));
  T.hard.push(spiral([-0.13, 0.92, -0.137], [-1, 0, 0], [0, 1, 0], 0.1, 2.3, VIO, 0.0075));
  T.prims.push(moss(S.ellipsoid(0.11, 0.035, 0.12).at(-0.2, 1.14, 0)), moss(S.ellipsoid(0.04, 0.1, 0.08).at(-0.25, 0.8, -0.06)), S.ellipsoid(0.05, 0.04, 0.02).at(-0.2, 1.02, 0.125).color(LICHEN).paint(0.008), S.ellipsoid(0.04, 0.05, 0.02).at(-0.07, 0.7, 0.135).color(LICHEN).paint(0.008));
  T.prims.push(S.box(0.3, 0.014, 0.3, 0).rot(0, 0, -24).at(-0.13, 0.84, 0).color(tone(STONE, 0, 0, -0.16)).paint(0.004, -0.005));
  T.hard.push(shoot([-0.2, 0.86, 0.137], norm3([-0.3, 0.7, 0.6]), 0.07));
  T.prims.push(seam(0.9, 0.62, 0.42));
  // a neck: root-collar and plinth
  T.prims.push(bark(S.capsule([0.05, 1.1, 0], [0.04, 1.2, 0.01], 0.075, 0.065).blend(0.03)), stone(S.box(0.1, 0.12, 0.15, 0.015).at(-0.055, 1.16, 0.005).blend(0.004)));

  // the branching shoulder in full leaf
  const Bo = N('bough', 'torso', [0.24, 1.1, 0], { rig: 'bough', detail: 0.48, minRes: 17 });
  const twigs = [[[0.24, 1.1, 0], [0.3, 1.24, -0.02], [0.3, 1.4, 0.0]], [[0.3, 1.24, -0.02], [0.42, 1.33, 0.03], [0.5, 1.45, 0.02]], [[0.26, 1.16, 0], [0.38, 1.18, -0.08], [0.5, 1.26, -0.12]], [[0.3, 1.32, 0], [0.22, 1.42, 0.06], [0.2, 1.52, 0.08]]];
  twigs.forEach((pts, i) => Bo.prims.push(...S.limb(pts, i ? [0.036, 0.026, 0.014] : [0.06, 0.042, 0.022]).map((q) => bark(q).blend(0.02))));
  [[[0.3, 1.46, 0.0], 0.1], [[0.5, 1.5, 0.02], 0.09], [[0.52, 1.31, -0.13], 0.085], [[0.2, 1.57, 0.08], 0.08], [[0.4, 1.42, -0.06], 0.085], [[0.38, 1.55, 0.05], 0.075]].forEach(([p, r], i) => Bo.prims.push(leaves(p, r, i)));
  { const r = rng(9); for (let i = 0; i < 14; i++) { const p = [0.2 + r() * 0.36, 1.3 + r() * 0.32, -0.16 + r() * 0.26]; Bo.hard.push(orient(H.sphere(0.03, 6).scale(0.55, 1, 0.12), p, [r() - 0.5, r() * 0.6 + 0.1, r() - 0.5]).color(tone(LEAF, 0, 0, (r() - 0.5) * 0.14)).pbr(0.7).lod(1)); } }
  // a stone pauldron on the other
  T.prims.push(stone(S.box(0.17, 0.11, 0.22, 0.02).rot(0, 0, 8).at(-0.3, 1.1, 0).blend(0.004)));

  // the head: a hollow knot and a blank carved mask
  const HC = [0, 1.3, 0.02], Hd = N('head', 'torso', [0, 1.2, 0], { rig: 'head', detail: 0.95, minRes: 26 });
  Hd.prims.push(stone(S.box(0.115, 0.26, 0.2, 0.015).at(-0.058, HC[1], HC[2])), stone(S.box(0.105, 0.2, 0.03, 0.01).at(-0.056, HC[1] - 0.005, HC[2] + 0.108).blend(0.004)));
  Hd.prims.push(bark(S.ellipsoid(0.105, 0.135, 0.11).at(0.05, HC[1], HC[2]).blend(0.004)), bark(S.torus(0.045, 0.024).rot(90, 0, 0).at(0.062, HC[1] + 0.015, HC[2] + 0.095).blend(0.015)));
  Hd.prims.push(S.sphere(0.042).at(0.062, HC[1] + 0.015, HC[2] + 0.1).color(DARK).cut(0.008));
  Hd.prims.push(S.box(0.07, 0.016, 0.04, 0.003).at(-0.056, HC[1] + 0.035, HC[2] + 0.125).color(VIO).glow(1.0).cut(0.003));
  Hd.hard.push(spiral([-0.056, HC[1] - 0.045, HC[2] + 0.124], [1, 0, 0], [0, 1, 0], 0.034, 1.6, VIO, 0.006));
  Hd.prims.push(moss(S.ellipsoid(0.06, 0.025, 0.09).at(-0.06, HC[1] + 0.13, HC[2])), seam(HC[1], 0.32, 0.3, HC[2]));
  Hd.prims.push(...S.limb([[0.08, HC[1] + 0.1, HC[2]], [0.13, HC[1] + 0.2, HC[2] - 0.02], [0.12, HC[1] + 0.28, HC[2]]], [0.03, 0.02, 0.008]).map((q) => bark(q).blend(0.015)), leaves([0.12, HC[1] + 0.3, HC[2]], 0.05, 1));
  Hd.hard.push(keep(H.sphere(0.016, 6).at(0.062, HC[1] + 0.015, HC[2] + 0.07).color(SHOOT).glow(1.3)), shoot([0.1, HC[1] + 0.12, HC[2] + 0.05], norm3([0.3, 0.8, 0.5]), 0.06));

  // the arms
  {
    const Sh = [0.31, 1.04, 0], El = [0.37, 0.76, 0], Wr = [0.37, 0.5, 0.03];
    const { up, lo } = limb2(N, ['armL', 'foreL'], 'torso', [Sh, El, Wr], [0.085, 0.068, 0.058], bark, { rigU: 'arms', rigL: 'forearms', muscle: 1.1, detail: 0.6, minRes: 17 });
    up.prims.push(bark(S.sphere(0.04).at(0.4, 0.9, 0.04).blend(0.02)));
    lo.prims.push(bark(S.ellipsoid(0.065, 0.07, 0.06).at(Wr[0], Wr[1] - 0.04, Wr[2]).blend(0.02)));
    for (let i = 0; i < 4; i++) lo.prims.push(...S.limb([[Wr[0] - 0.04 + i * 0.027, Wr[1] - 0.07, Wr[2] + 0.01], [Wr[0] - 0.055 + i * 0.037, Wr[1] - 0.17, Wr[2] + 0.04], [Wr[0] - 0.05 + i * 0.034, Wr[1] - 0.25, Wr[2] + 0.02]], [0.024, 0.017, 0.007]).map((q) => bark(q).blend(0.012)));
    lo.hard.push(shoot([Wr[0] + 0.05, Wr[1] + 0.12, Wr[2]], norm3([0.9, 0.4, 0.2]), 0.08));
  }
  {
    const Sh = [-0.32, 1.04, 0], El = [-0.37, 0.76, 0], Wr = [-0.37, 0.5, 0.02];
    const A = N('armR', 'torso', Sh, { rig: 'arms', detail: 0.6, minRes: 17 }), F = N('foreR', 'armR', El, { rig: 'forearms', detail: 0.6, minRes: 17 });
    A.prims.push(stone(S.box(0.14, 0.27, 0.15, 0.02).rot(0, 0, -9).at(-0.345, 0.9, 0)), moss(S.ellipsoid(0.04, 0.08, 0.07).at(-0.42, 0.93, -0.02)));
    F.prims.push(stone(S.box(0.16, 0.25, 0.17, 0.02).at(-0.37, 0.62, 0.01)), stone(S.box(0.185, 0.17, 0.2, 0.025).at(-0.37, 0.43, 0.02).blend(0.004)));
    F.hard.push(spiral([-0.37, 0.62, 0.097], [1, 0, 0], [0, 1, 0], 0.055, 2.2, VIO));
    F.prims.push(S.box(0.2, 0.012, 0.22, 0).at(-0.37, 0.4, 0.02).color(tone(STONE, 0, 0, -0.16)).paint(0.004, -0.005), S.box(0.012, 0.1, 0.22, 0).at(-0.37, 0.39, 0.02).color(tone(STONE, 0, 0, -0.16)).paint(0.004, -0.005));
    F.prims.push(S.sphere(0.04).at(-0.46, 0.36, 0.11).color(tone(STONE, 0, 0, -0.1)).bump(0.01, 40, 'rock').cut(0.004), S.ellipsoid(0.04, 0.03, 0.02).at(-0.4, 0.68, 0.09).color(LICHEN).paint(0.008));
  }

  // the yoke-beam across its shoulders and the two stone pans
  const YY = 1.175, YZ = -0.115, YL = 0.78, Yk = N('yoke', 'torso', [0, YY, YZ], { rig: 'yoke' });
  Yk.hard.push(H.cyl(0.034, 0.034, YL * 2, 8).rot(0, 0, 90).at(0, YY, YZ).color(tone(BARK, 0, -0.05, 0.08)).pbr(0.9).shade((x, y, z) => (noise3(x * 40, y * 6, z * 40) > 0.6 ? rgb(tone(BARK, 0, 0, -0.04)) : null)));
  Yk.hard.push(H.cyl(0.05, 0.05, 0.3, 8).rot(0, 0, 90).scale(1, 0.75, 1).at(0, YY - 0.01, YZ).color(tone(BARK, 0, -0.05, 0.02)).pbr(0.9));
  for (const x of [-0.12, 0.12, -YL + 0.05, YL - 0.05]) Yk.hard.push(H.torus(0.04, 0.011, 8, 4).rot(0, 90, 0).at(x, YY, YZ).color(ROPE).pbr(0.95).lod(2));
  for (const sx of [1, -1]) {
    const px = sx * (YL - 0.05), top = [px, YY - 0.03, YZ], py = 0.72, Pn = N(`pan${sx > 0 ? 'L' : 'R'}`, 'yoke', top, { rig: 'pans', detail: 0.7, minRes: 17 });
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.5; Pn.hard.push(rope([top, [px + Math.cos(a) * 0.08, YY - 0.2, YZ + Math.sin(a) * 0.08], [px + Math.cos(a) * 0.16, py + 0.03, YZ + Math.sin(a) * 0.16]], 0.007, ROPE, 4, 3)); }
    Pn.hard.push(H.lathe([[0.001, py - 0.045], [0.1, py - 0.04], [0.165, py], [0.185, py + 0.035], [0.17, py + 0.035], [0.15, py + 0.005], [0.001, py - 0.012]], 14).at(px, 0, YZ).color(STONE).pbr(0.85).shade((x, y, z) => (noise3(x * 14, y * 14, z * 14) > 0.6 ? rgb(tone(STONE, 0, 0, -0.07)) : null)));
    if (sx > 0) { Pn.prims.push(S.ellipsoid(0.13, 0.04, 0.13).at(px, py + 0.01, YZ).color(0x4a3a26).pbr(1).bump(0.01, 50, 'rock'), leaves([px, py + 0.07, YZ], 0.06, 2)); Pn.hard.push(shoot([px + 0.03, py + 0.05, YZ + 0.03], [0.2, 0.95, 0.2], 0.14)); }
    else { Pn.prims.push(stone(S.ellipsoid(0.07, 0.055, 0.065).at(px - 0.03, py + 0.03, YZ)), stone(S.ellipsoid(0.055, 0.045, 0.06).at(px + 0.06, py + 0.025, YZ + 0.02).blend(0.004)), stone(S.ellipsoid(0.045, 0.04, 0.045).at(px + 0.01, py + 0.08, YZ - 0.02).blend(0.004))); }
    Pn.hard.push(spiral([px - 0.03, py + 0.03, YZ + 0.066], [1, 0, 0], [0, 1, 0], 0.03, 1.5, VIO, 0.006));
  }
  return { kind: 'yfb.guardian', attack: 'slam', nodes: finish(N.nodes) };
}

/**
 * The guardian walks with a slow even tread, the pans swinging in counterpoise and the bough stirring. Attack: it
 * heaves both arms up and brings the yoke-beam round on its shoulders so the pans fly out and down. Death: it falls
 * like a felled tree.
 */
function guardianAnim(rig, inner, c, base) {
  const { R, keys } = base, t = c.t, ph0 = c.phase || 0, dead = c.dead > 0, mv = c.moving && !dead ? 1 : 0, a = dead ? -1 : c.atk;
  settle(inner);
  const ph = lumber(rig, inner, c, base, 3.9, 0.36, 0.028);
  const sweep = a >= 0 ? keys(a, [[0, 0], [0.38, -0.9], [0.58, 1.0], [0.8, 0.4], [1, 0]]) : 0, fling = a >= 0 ? keys(a, [[0, 0], [0.38, 0.3], [0.56, 1], [0.8, 0.2], [1, 0]]) : 0;
  if (rig.torso && !dead) rig.torso.rotation.z += 0.03 * Math.sin(ph) * mv;
  if (rig.yoke) R(rig.yoke[0], 0, sweep * 0.9, 0.05 * Math.sin(ph) * mv + 0.02 * Math.sin(t * 0.9 + ph0));
  (rig.pans || []).forEach((p, i) => { const sg = sgn(p, i); R(p, (0.16 * Math.sin(ph * 1 + i * Math.PI) * mv + 0.03 * Math.sin(t * 1.3 + i * 2 + ph0)) * (dead ? 0 : 1) - sweep * 0.5 * sg, 0, sg * (0.85 * fling + 0.06 * Math.cos(ph) * mv)); });
  if (rig.bough) R(rig.bough[0], 0.03 * Math.sin(t * 1.1 + ph0) + 0.04 * Math.sin(ph) * mv, 0, 0.035 * Math.sin(t * 1.6 + ph0) + 0.1 * fling);
  base.die(inner, c);
}

// =====================================================================================
const ALL = { riftSkitter, burrowMaw, sealEngine, lampwing, marbleArbiter, rollingTribunal, riteborn, burningEffigy, gloamMoth, scaleGuardian };
export const bodies = ALL;
export const animators = { 'yfb.skitter': skitterAnim, 'yfb.maw': mawAnim, 'yfb.engine': engineAnim, 'yfb.lampwing': lampwingAnim, 'yfb.arbiter': arbiterAnim, 'yfb.tribunal': tribunalAnim, 'yfb.riteborn': ritebornAnim, 'yfb.effigy': effigyAnim, 'yfb.moth': mothAnim, 'yfb.guardian': guardianAnim };
