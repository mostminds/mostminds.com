// Plague beasts of Morbus: its fliers, cavalry and monsters.
//
//   bodies.rotFly(def, o)         giant plague fly hovering nose-up on four huge rotted wings, ridden  'plague.fly'  (flies)
//        o: { body2 (khaki-olive chitin), flesh (bloated abdomen), wing (umber membranes), armor (heavy plate), eye,
//             heavy, rider, riderHorn, riderAntlers }
//        Always hovers (authored in its hover pose; no leg reaches the ground). A belly maw ringed with teeth spits bile.
//        o.heavy = the armoured bloat-wing lord: 25% larger, rusted bronze plate on thorax and head (a horned chanfron),
//        a three-bladed bone-and-skin rotor spinning on the end of its abdomen; the rider gets antlers.
//   bodies.rotSteedRider(def, o)  swollen mutated warhorse in rusted barding, bog-mud on its hooves  'plague.steed'
//        o: { hide (or mount), flesh, armor (rusted barding), cloth (rotten caparison), mud, rider }
//   bodies.bogHound(def, o)       huge affectionate slug-beast that bounds like a hound              'plague.hound'
//        o: { skin (yellow-green), belly, spots (the pits of its pocks), frill, pod (orange honeycomb spore-pods) }
//        Two big yellow cross-pupilled eyes, a wide grin of ragged fangs, a lolling mauve tongue, ropes of bile;
//        pods on its back and slug body, a frilled collar, facial tentacles, stubby forelegs with long pale claws.
//   bodies.poxToad(def, o)        house-sized warty toad with a cavernous mouth, ridden             'plague.toad'
//        o: { skin, belly, armor (rusted howdah fittings), rider, riderHorn }
//        Its warts are crisp hard domes over a coarse sculpt; the maw has gum ridges, ragged teeth top and bottom.
//   bodies.rotSpawn(def, o)       shambling sack-bodied slug-daemon                                  'plague.spawn'
//        o: { skin, flesh (lips, guts), bone (antlers, claws), chitin (insect legs), crown (tube-tentacles) }
//        A crown of purple tube-tentacles on a grinning head, a toothed belly mouth that splits open, a mantis pair
//        of hooked arms and two walking pairs of insect legs, a curling slug tail, antler-bone through its back.
//   o.rider is a humanoid descriptor (the roster's m.h(...)); it is seated with the stock humanoid upper-body keys
//   (torso, head, arms, forearms, hands, weapon) and posed by poseRider. o.riderHorn (default on for the fly and the toad,
//   off for the heavy fly) grows one crooked horn from the rider's brow; o.riderAntlers (default on for the heavy fly)
//   crowns the rider with branching antlers.
//
// Authoring convention (the same one chaosbeasts.js / titans.js use): one rest-pose space (Y up, facing +Z, feet on
// y = 0, an adult man stands 1.0 tall). Every node records the point it pivots about (`o`); finish() moves each node's
// pieces into the node's own space. Ridden beasts keep their trunk, neck, head and jaw on the mount keys
// (body, mneck, mhead, mjaw); the rider keeps the stock keys.
// Rig keys:
//   rotFly         body (pivots at the thorax), mhead, mjaw (snout), abdomen, maw (belly maw: gapes), vomit (bile stream,
//                  child of maw), wings[4] (FL FR HL HR), blur[4] (wing-blur fans, one per wing), legs[6], shins[6]
//                  (front, middle, hind; L before R), halteres[2], rotor[1] (heavy only: spins about the abdomen axis)
//   rotSteedRider  body, mneck[2], mhead, mjaw, legs[4] (FL FR BL BR), shins[4], tail[]
//   bogHound       torso, head, jaw, legs[2], shins[2], tail[] (the slug body), tentacles[], frill, tongue, stalks[] (feelers)
//   poxToad        body, mhead, mjaw, throat, tongue, legs[4], shins[4]
//   rotSpawn       torso, head, jaw, maws[2] (the belly mouth's lips: L, R; open about Y), legs[6], shins[6] (front pair:
//                  the hooked arms), tentacles[8] (the crown), tail[] (the slug tail)
// Budget (LOD0, 'high'): the steed, toad, hound and spawn stay under 60k triangles with their riders. Riders are sculpted coarser
// (coarseRider); fine detail (warts, pocks, teeth, pods) is hard geometry dropped on .lod(1) / .lod(2).
// Helpers below are copied from chaosbeasts.js (which exports none).
import * as THREE from 'three';
import { S, H, rgb, noise3, cells3, distanceField } from '../sculpt.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { humanoid, poseCarried } from './humanoid.js';
import { proportions } from './anatomy.js';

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
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const flat = (x) => [x].flat(Infinity).filter(Boolean);
const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const sideX = (sx) => (p) => [p[0] * sx, p[1], p[2]];

function hashStr(s) { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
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
function hueOf(hex) { _c.set(hex).getHSL(_hsl, THREE.SRGBColorSpace); return _hsl.h; }
function lumOf(hex) { _c.set(hex).getHSL(_hsl, THREE.SRGBColorSpace); return _hsl.l; }
const mixRgb = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const col = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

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
/** tapered capsule from a to b whose local Y follows the bone */
function bone(a, b, ra, rb = ra, zHint) { return orient(S.capsule([0, 0, 0], [0, len3(sub3(b, a)), 0], ra, rb), a, sub3(b, a), zHint); }
function curve(pts, n) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  const out = [];
  for (let i = 0; i <= n; i++) { const v = c.getPoint(i / n); out.push([v.x, v.y, v.z]); }
  return out;
}
const geoCache = new Map();
function cached(key, make) { if (!geoCache.has(key)) geoCache.set(key, make()); return geoCache.get(key); }

// ---------- nodes ----------
function node(name, parent, o, extra = {}) { return { name, parent, o, prims: [], hard: [], ...extra }; }
function finish(nodes) {
  const by = new Map(nodes.map((n) => [n.name, n]));
  return nodes.map((n) => {
    const par = n.parent ? by.get(n.parent) : null;
    const pos = n.pos ?? (par ? sub3(n.o, par.o) : n.o);
    const prims = flat(n.prims), hard = flat(n.hard);
    if (n.o[0] || n.o[1] || n.o[2]) { for (const p of prims) p.at(-n.o[0], -n.o[1], -n.o[2]); for (const h of hard) h.at(-n.o[0], -n.o[1], -n.o[2]); }
    const out = { name: n.name, pos, prims, hard };
    if (n.parent) out.parent = n.parent;
    if (n.rig) out.rig = n.rig;
    if (n.rot) out.rot = n.rot;
    if (n.detail) out.detail = n.detail;
    if (n.minRes) out.minRes = n.minRes;
    return out;
  });
}
/** a collector: N(name, parent, pivot, extra) adds and returns a node */
function rigOf() {
  const nodes = [];
  const N = (name, parent, o, extra) => { const n = node(name, parent, o, extra); nodes.push(n); return n; };
  N.nodes = nodes;
  return N;
}

/** scale a finished-in-world-space node list about the origin */
function scaleNodes(nodes, u) {
  for (const n of nodes) {
    n.o = mul3(n.o, u); if (n.pos) n.pos = mul3(n.pos, u);
    for (const p of flat(n.prims)) p.scale(u);
    for (const h of flat(n.hard)) h.scale(u);
    n.detail = (n.detail ?? 1) / u; if (n.minRes) n.minRes /= u;
  }
}


// ---------- crisp pieces ----------
function clawGeo(hook, aspect, flatX = 1) {
  return cached(`claw${hook}:${aspect}:${flatX}`, () => {
    const g = new THREE.ConeGeometry(aspect, 1, 7, 4);
    g.translate(0, 0.5, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setXYZ(i, p.getX(i) * flatX, y, p.getZ(i) + hook * y * y); }
    g.computeVertexNormals();
    return g;
  });
}
function claw(len, r, color, hook = 0.3, flatX = 1) { return H.geo(clawGeo(hook, Math.max(0.05, Math.round((r / len) * 20) / 20), flatX)).scale(len).color(color).pbr(0.32, 0); }
/** claw from base pointing along dir, hooking toward `toward` */
const spike = (base, dir, len, r, color, toward = [0, 0, 1], hook = 0.3, flatX = 1) => orient(claw(len, r, color, hook, flatX), base, dir, toward);

/** a horn: tapering tube with growth rings, plus a plain core that survives at distance */
function horn(pts, r0, cols, opt = {}) {
  const n = opt.rings ?? 18, radii = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, taper = Math.pow(1 - t, opt.pow ?? 0.8) * 0.96 + 0.04;
    radii.push(r0 * taper * (1 + (opt.ripple ?? 0.12) * (i % 2 ? -1 : 0.6) * (1 - t * 0.75)));
  }
  const a = rgb(cols[0]), b = rgb(cols[1] ?? cols[0]), c = rgb(cols[2] ?? cols[1] ?? cols[0]);
  const base = pts[0], end = pts[pts.length - 1], L = len3(sub3(end, base)) || 1;
  const shade = (x, y, z) => { const t = clamp(len3(sub3([x, y, z], base)) / L); return t < 0.5 ? mixRgb(a, b, t * 2) : mixRgb(b, c, (t - 0.5) * 2); };
  const fine = H.tube(pts, radii, n * 2, 7).shade(shade).color(cols[1] ?? cols[0]).pbr(opt.rough ?? 0.42, 0).lod(1);
  const core = H.tube(pts, [r0 * 0.85, r0 * 0.6, r0 * 0.3, r0 * 0.06], 5, 5).shade(shade).color(cols[1] ?? cols[0]).pbr(opt.rough ?? 0.42, 0).from(2);
  return [fine, core];
}

/** eyeball looking along +Z. look: { iris, rim, pupil, white, glow, slit } */
function eyeball(r, look = {}) {
  const iris = rgb(look.iris ?? 0xffc21a), rim = rgb(look.rim ?? 0x5a2a08), pupil = rgb(look.pupil ?? 0x080606), white = rgb(look.white ?? 0x2a1a10);
  const slit = look.slit !== false;
  const h = H.sphere(1, 16).shade((x, y, z) => {
    if (z < 0.2) return white;
    const d = Math.hypot(x, y);
    if (slit ? (Math.abs(x) < 0.1 * (1.15 - Math.abs(y) * 0.9) && Math.abs(y) < 0.56) : d < 0.3) return pupil;
    if (d < 0.68) return mixRgb(iris, rim, clamp((d - 0.3) / 0.38));
    return white;
  }).color(look.white ?? 0x2a1a10).pbr(0.12, 0).scale(r);
  if (look.glow) h.glow(look.glow);
  return h;
}
/** an eye set in the head at p, looking along dir */
const eyeAt = (p, dir, r, look) => orient(eyeball(r, look).rot(-90, 0, 0), p, dir);   // sphere's +Z pole -> local +Y -> dir
const glowEye = (p, r, color, g = 1.6) => H.sphere(r, 10).at(p[0], p[1], p[2]).color(color).glow(g).pbr(0.3);

/** a skin stretched between two edge curves A(u), B(u); scalloped far edge, billowing middle */
function membrane(A, B, opt = {}) {
  const nu = opt.nu ?? 8, nv = opt.nv ?? 6, sc = opt.scallop ?? 0.2, bil = opt.billow ?? 0.03, up = opt.up ?? [0, 1, 0];
  const pos = [], idx = [], cols = [];
  const surf = (u0, v) => {
    const arch = Math.pow(4 * v * (1 - v), opt.archPow ?? 0.8);
    const u = u0 * (1 - sc * arch - (opt.edge ? opt.edge(v) : 0));
    const a = A(u), b = B(u);
    const lift = bil * arch * Math.sin(Math.PI * (0.12 + 0.8 * u0));
    return [lerp(a[0], b[0], v) + up[0] * lift, lerp(a[1], b[1], v) + up[1] * lift, lerp(a[2], b[2], v) + up[2] * lift];
  };
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const v = j / nv, u0 = i / nu, p = surf(u0, v);
    pos.push(p[0], p[1], p[2]);
    if (opt.col) cols.push(opt.col(u0, v, p));
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    if (opt.hole && opt.hole((i + 0.5) / nu, (j + 0.5) / nv)) continue;
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    idx.push(a, b, d, a, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const h = H.geo(g).pbr(opt.rough ?? 0.62, 0);
  if (opt.col) h.shade((x, y, z, nx, ny, nz, i) => cols[i] ?? null);
  h.surf = surf;
  return h;
}
const lineFn = (a, b, bow) => (u) => { const p = lerp3(a, b, u); if (bow) { const k = 4 * u * (1 - u); p[0] += bow[0] * k; p[1] += bow[1] * k; p[2] += bow[2] * k; } return p; };
const pathFn = (pts) => { const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]))); return (u) => { const v = c.getPoint(clamp(u)); return [v.x, v.y, v.z]; }; };

/** leathery wing (left, +X): arm Sh -> E -> W, fingers from W to tips, skin back to `hip`. Returns { arm, tip } parts. */
function batWing(G, C, opt = {}) {
  const { Sh, E, W, tips, hip } = G, k = opt.k ?? 1;
  const cA = rgb(C.wingA), cB = rgb(C.wingB);
  const arm = { prims: [], hard: [] }, tip = { prims: [], hard: [] };
  const bk = (q) => q.color(C.bone).pbr(0.5).tint(0.12, 14);
  arm.prims.push(bk(S.capsule(Sh, E, 0.055 * k, 0.038 * k)));
  arm.prims.push(bk(S.ellipsoid(0.055 * k, 0.05 * k, 0.08 * k).at(...lerp3(Sh, E, 0.3)).blend(0.03)));
  arm.prims.push(bk(S.sphere(0.042 * k).at(...E).blend(0.02)));
  arm.prims.push(bk(S.capsule(E, W, 0.038 * k, 0.027 * k).blend(0.02)));
  arm.prims.push(bk(S.sphere(0.033 * k).at(...W).blend(0.015)));
  tip.prims.push(bk(S.sphere(0.033 * k).at(...W)));
  const bows = tips.map((t, i) => mul3([0.02, 0.03, i === 0 ? 0.04 : 0.01], k));
  const finger = tips.map((t, i) => lineFn(W, t, bows[i]));
  finger.forEach((f, fi) => {
    if (opt.ghost && opt.ghost.includes(fi)) return;        // an edge of skin with no bone in it
    const pts = [0, 0.25, 0.55, 1].map((u) => f(u));
    tip.hard.push(H.tube(pts, [0.02, 0.015, 0.011, 0.003].map((r) => r * k), 9, 5).color(C.bone).pbr(0.5));
    tip.hard.push(spike(f(1), norm3(sub3(f(1), f(0.9))), 0.045 * k, 0.007, C.claw, [0, -1, 0], 0.3).lod(1));
  });
  const colFn = (panel) => (u, v) => {
    const between = 1 - Math.pow(Math.abs(v - 0.5) * 2, 1.7);
    let c3 = mixRgb(cA, cB, clamp(0.1 + 0.9 * between * (0.3 + 0.7 * smooth(u * 1.25))));
    const n = noise3(u * 4.2 + panel * 5.3, v * 3.3 + panel, 0.7);
    c3 = mixRgb(c3, cA, clamp((n - 0.52) * 2.4) * 0.5);
    if (u > 0.84) c3 = mixRgb(c3, cA, ((u - 0.84) / 0.16) * 0.8);
    return c3;
  };
  for (let i = 0; i < finger.length - 1; i++) {
    const torn = opt.torn && i === 1;
    tip.hard.push(membrane(finger[i], finger[i + 1], { nu: 8, nv: 6, scallop: 0.2 + (torn ? 0.1 : 0), billow: 0.04 * k, col: colFn(i),
      edge: torn ? (v) => 0.3 * Math.exp(-Math.pow((v - 0.55) / 0.13, 2)) : null }));
  }
  const body = lineFn(add3(Sh, [-0.01, -0.03, 0.02]), hip);
  arm.hard.push(membrane(finger[finger.length - 1], body, { nu: 8, nv: 7, scallop: 0.16, billow: 0.035 * k, col: (u, v) => colFn(3)(0.2 + u * 0.8, v * 0.62 + 0.3) }));
  arm.hard.push(membrane(lineFn(Sh, E), lineFn(Sh, W, [0, 0, 0.05]), { nu: 4, nv: 2, scallop: 0, billow: 0.006, col: () => mixRgb(cA, rgb(C.bone), 0.4) }));
  arm.hard.push(spike(add3(W, [0, 0.012, 0.018]), [0.25, 0.5, 1], 0.09 * k, 0.016 * k, C.claw, [0, -1, 0], 0.5).lod(1));
  return { arm, tip };
}

// ---------- feathers ----------

/** copy a part for one side: sx = 1 clones, -1 mirrors */
const sidePart = (list, sx) => flat(list).map((q) => (sx > 0 ? q.clone() : q.mirrorX()));

/** hang a two-part wing pair on `parent`: build(sx) -> { arm, tip } authored for the left */
function addWings(N, parent, G, build, detail = 0.8) {
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', X = sideX(sx), src = build(sx);
    const w = N(`wing${nm}`, parent, X(G.Sh), { rig: 'wings', detail });
    const t = N(`wingtip${nm}`, `wing${nm}`, X(G.W), { rig: 'wingtips', detail });
    w.prims = sidePart(src.arm.prims, sx); w.hard = sidePart(src.arm.hard, sx);
    t.prims = sidePart(src.tip.prims, sx); t.hard = sidePart(src.tip.hard, sx);
  }
}

/**
 * A two-bone leg. pts = [hip, knee, ankle, ground] on the +X side; sx mirrors. radii = [hip, knee, ankle].
 * foot: { kind: 'claw' | 'paw' | 'pillar' | 'talon' | 'root', len, w, toes, claw, clawLen, col }.
 */
function addLeg(N, nm, parent, sx, pts, radii, sk, opt = {}) {
  const X = sideX(sx), [J, K, A, F] = pts.map(X);
  const up = N(`leg${nm}`, parent, J, { rig: opt.rigU ?? 'legs', detail: opt.detail ?? 0.8, minRes: opt.minRes });
  const lo = N(`shin${nm}`, `leg${nm}`, K, { rig: opt.rigL ?? 'shins', detail: opt.detail ?? 0.8, minRes: opt.minRes });
  const m = opt.muscle ?? 1.25;
  up.prims.push(sk(S.capsule(J, K, radii[0], radii[1])));
  up.prims.push(sk(S.ellipsoid(radii[0] * m, radii[0] * m * 1.25, radii[0] * m * 1.2).at(...lerp3(J, K, 0.3)).blend(0.04)));
  up.prims.push(sk(S.sphere(radii[1] * 1.05).at(...K).blend(0.02)));
  lo.prims.push(sk(S.sphere(radii[1] * 1.02).at(...K)));
  lo.prims.push(sk(S.capsule(K, A, radii[1], radii[2]).blend(0.02)));
  lo.prims.push(sk(S.ellipsoid(radii[1] * 0.95, radii[1] * 1.3, radii[1] * 1.05).at(...add3(lerp3(K, A, 0.28), [0, 0, -radii[1] * 0.25])).blend(0.03)));
  const ft = opt.foot ?? {}, fl = ft.len ?? radii[2] * 2.6, fw = ft.w ?? radii[2] * 1.5, fc = ft.col ?? null;
  const skf = (q) => (fc != null ? sk(q).color(fc) : sk(q));
  if (ft.kind === 'pillar') {
    lo.prims.push(skf(S.capsule(A, F, radii[2], fw).blend(0.02)));
    lo.prims.push(skf(S.cyl(fw * 1.02, fw * 0.9, fw * 0.3).at(F[0], fw * 0.45, F[2]).blend(0.03)));
    const nt = ft.toes ?? 3;
    for (let i = 0; i < nt; i++) { const a = (i - (nt - 1) / 2) * 0.62; lo.prims.push(S.ellipsoid(fw * 0.3, fw * 0.34, fw * 0.3).at(F[0] + Math.sin(a) * fw * 0.86, fw * 0.3, F[2] + Math.cos(a) * fw * 0.86).color(ft.claw ?? 0x2a2620).pbr(0.4).blend(0.006)); }
  } else if (ft.kind === 'root') {
    lo.prims.push(skf(S.capsule(A, F, radii[2], fw).blend(0.03)));
  } else {
    lo.prims.push(skf(S.capsule(A, add3(F, [0, fw * 0.55, 0]), radii[2], fw * 0.75).blend(0.02)));
    lo.prims.push(skf(S.ellipsoid(fw, fw * 0.55, fl * 0.5).at(F[0], fw * 0.5, F[2] + fl * 0.3).blend(0.025)));
    const nt = ft.toes ?? 3, cl = ft.clawLen ?? fl * 0.5;
    for (let i = 0; i < nt; i++) {
      const a = (i - (nt - 1) / 2) * (ft.spread ?? 0.42), d = [Math.sin(a), 0, Math.cos(a)];
      const tb = [F[0] + d[0] * fl * 0.5, fw * 0.36, F[2] + fl * 0.3 + d[2] * fl * 0.5];
      lo.prims.push(skf(S.capsule([F[0] + d[0] * fl * 0.1, fw * 0.4, F[2] + fl * 0.25], tb, fw * 0.36, fw * 0.3).blend(0.012)));
      if (ft.kind !== 'paw' || cl > 0) lo.hard.push(spike(add3(tb, [0, fw * 0.05, fw * 0.1]), [d[0], -0.25, d[2]], cl, cl * 0.24, ft.claw ?? 0x1c1814, [0, -1, 0], 0.35).lod(opt.clawLod ?? 2));
    }
    if (ft.kind === 'talon') lo.hard.push(spike([F[0], fw * 0.45, F[2] - fl * 0.05], [0, -0.3, -1], cl, cl * 0.24, ft.claw ?? 0x1c1814, [0, -1, 0], 0.35).lod(2));
  }
  return { up, lo, J, K, A, F };
}

/**
 * A chain of segment nodes through pts (necks, tails, coils). radii per point. rig(i) names the rig key.
 * deco(n, a, b, ra, rb, i, frame) adds extras. Returns the nodes.
 */
function addChain(N, name, parent, pts, radii, sk, opt = {}) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const n = N(`${name}${i}`, i === 0 ? parent : `${name}${i - 1}`, pts[i], { rig: typeof opt.rig === 'function' ? opt.rig(i) : opt.rig, detail: opt.detail ?? 0.8, minRes: opt.minRes });
    const a = pts[i], b = pts[i + 1], ra = radii[i], rb = radii[i + 1];
    n.prims.push(sk(S.sphere(ra * 1.0).at(...a)));
    n.prims.push(sk(bone(a, b, ra, rb, opt.zHint).blend(0.01)));
    if (i === pts.length - 2 && opt.cap !== false) n.prims.push(sk(S.sphere(rb).at(...b).blend(0.01)));
    if (opt.deco) {
      const t = norm3(sub3(b, a));
      let side = cross3(t, opt.up ?? [0, 1, 0]); if (len3(side) < 1e-4) side = [1, 0, 0]; side = norm3(side);
      const dor = norm3(cross3(side, t));
      opt.deco(n, a, b, ra, rb, i, { t, side, dor });
    }
    out.push(n);
  }
  return out;
}


/** chain of links from a to b */
function chain(a, b, r = 0.02, color = 0x3a3c40, lod = 3) {
  const L = len3(sub3(b, a)), n = Math.max(2, Math.round(L / (r * 2.4))), out = [];
  for (let i = 0; i < n; i++) {
    const c = lerp3(a, b, (i + 0.5) / n);
    out.push(orient(H.torus(r, r * 0.32, 8, 5).scale(0.75, 1.25, 1).rot(0, i % 2 ? 90 : 0, 0), c, sub3(b, a)).color(color).pbr(0.5, 0.8).lod(lod));
  }
  return out;
}


// ---------- animation helpers ----------
const sgn = (w, i) => ((w.userData.rest?.[3] ?? (i ? -1 : 1)) >= 0 ? 1 : -1);
const bellK = (k) => Math.sin(clamp(k) * Math.PI);
/** a rig key outside animate's single set is filed as a list: its first node */
const one = (x) => (Array.isArray(x) ? x[0] : x);
/** four-legged walk; returns the gait phase. amp = stride, bend = knee lift */
function walk4(rig, c, base, rate = 7.5, amp = 0.42, bend = 0.6, front = -0.5) {
  const { R } = base, L = rig.legs || [], Sh = rig.shins || [], k = c.moving && !c.flying ? 1 : 0, gait = c.t * rate + (c.phase || 0);
  for (let i = 0; i < L.length; i++) {
    const fr = i < 2, sg = i === 0 || i === 3 ? 1 : -1;
    const sw = Math.sin(gait) * sg, lift = Math.max(0, Math.cos(gait) * sg);
    R(L[i], -sw * amp * k);
    R(Sh[i], k * lift * (fr ? front : bend) + k * sw * 0.1);
  }
  return gait;
}
/** fold or beat a wing pair authored spread. fold = [wingYaw, wingRoll, tipYaw, tipRoll, wingPitch] */
function wingsPose(rig, c, base, s, opt = {}) {
  const { R } = base, W = rig.wings || [], WT = rig.wingtips || [], t = c.t, ph = c.phase || 0;
  const rate = (opt.rate ?? 8.4) / Math.sqrt(Math.max(0.3, s)), beat = t * rate + ph, amp = opt.amp ?? 0.58;
  const fold = opt.fold ?? [0.62, 0.62, 1.15, -0.5, 0.12], open = opt.open ?? 0, br = Math.sin(t * 1.4 + ph) * 0.03;
  W.forEach((w, i) => {
    const sg = sgn(w, i);
    if (c.flying && !(c.dead > 0)) {
      const f = Math.sin(beat);
      R(w, 0, sg * (0.06 + 0.1 * Math.cos(beat)), sg * (0.1 + f * amp));
      R(WT[i], 0, sg * (0.12 - 0.16 * Math.cos(beat - 0.5)), sg * (Math.sin(beat - 1.0) * amp * 0.85 - 0.05));
    } else {
      const k = 1 - open * 0.65;
      R(w, fold[4] * k, sg * fold[0] * k, sg * (fold[1] * k + br + 0.12 * open));
      R(WT[i], 0, sg * fold[2] * k, sg * (fold[3] * k - br));
    }
  });
  return beat;
}
function tailWave(rig, c, base, amp = 0.12, rate = 1.7, lift = 0) {
  (rig.tail || []).forEach((seg, i) => base.R(seg, lift + Math.sin(c.t * 1.3 + (c.phase || 0) - i * 0.6) * 0.03, Math.sin(c.t * (c.moving ? rate * 2.4 : rate) + (c.phase || 0) - i * 0.75) * amp, 0));
}
/** topple onto a flank and rest a little above the ground so the bulk does not sink through it */
function dieSide(inner, c, base, lift = 0.2) {
  const dead = base.die(inner, c, true);
  if (dead) inner.position.y += Math.min(1, c.dead * 2) * lift * (inner.scale.y || 1);
  return dead;
}

// =====================================================================================
//  shared pieces
// =====================================================================================
const IRON = 0x2a2624, IRON_L = 0x4a4440, BONE = 0xd8cdb0, BONE_D = 0x9a8c6c, LEATHER = 0x3a2418, EMBER = 0xff6a1a, EMBER_HOT = 0xffc050;

/** prims for a small skull facing `dir` at p (radius r): cranium, face, sockets, nose, teeth line */
function skull(p, r, dir = [0, 0, 1], up = [0, 1, 0], color = BONE) {
  const e = frameEuler(up, dir), place = (q) => q.rot(e[0], e[1], e[2]).at(p[0], p[1], p[2]);
  const b = (q) => place(q.color(color).pbr(0.55).tint(0.12, 40));
  const out = [
    b(S.sphere(r).at(0, r * 0.15, -r * 0.1).blend(0.004)),
    b(S.ellipsoid(r * 0.72, r * 0.6, r * 0.62).at(0, -r * 0.35, r * 0.3).blend(r * 0.4)),
    b(S.ellipsoid(r * 0.55, r * 0.22, r * 0.4).at(0, -r * 0.85, r * 0.35).blend(r * 0.2)).color(tone(color, 0, 0, -0.06)),
  ];
  for (const sx of [1, -1]) out.push(place(S.sphere(r * 0.27).at(sx * r * 0.36, -r * 0.08, r * 0.78).color(0x120a08).cut(r * 0.1)));
  out.push(place(S.ellipsoid(r * 0.1, r * 0.16, r * 0.1).at(0, -r * 0.42, r * 0.92).color(0x120a08).cut(r * 0.06)));
  out.push(place(S.box(r * 0.75, r * 0.07, r * 0.4, r * 0.02).at(0, -r * 0.7, r * 0.72).color(0x2a1c14).paint(r * 0.04, -r * 0.03)));
  return out;
}
/** a ring of jagged brass teeth: spikes along a path of points, each pointing along `dir(i)` */
function spikeRow(pts, dirs, len, r, color, lod = 2) {
  return pts.map((p, i) => spike(p, dirs[i] ?? dirs[0], len * (0.8 + 0.4 * ((i * 7) % 3) / 2), r, color, [0, 0, 1], 0.15, 0.55).lod(i % 2 ? lod : lod - 1));
}
/** a round furnace vent: iron collar, glowing throat, grate bars. Facing `dir` at p. */
function vent(p, dir, r, glow = EMBER, rim = IRON) {
  const e = frameEuler(dir), place = (q) => q.rot(e[0], e[1], e[2]).at(p[0], p[1], p[2]);
  const out = [
    place(H.lathe([[r * 0.7, -r * 0.6], [r * 1.05, -r * 0.3], [r * 1.1, r * 0.2], [r * 0.95, r * 0.35], [r * 0.72, r * 0.3], [r * 0.7, -r * 0.4]], 14).color(rim).pbr(0.45, 0.8)),
    place(H.cyl(r * 0.72, r * 0.72, r * 0.1, 12).at(0, r * 0.05, 0).color(glow).glow(1.8).pbr(0.4)),
  ];
  for (let i = -1; i <= 1; i++) out.push(place(H.box(r * 0.12, r * 0.12, r * 1.4, r * 0.02).at(i * r * 0.4, r * 0.26, 0).color(IRON).pbr(0.5, 0.7)).lod(1));
  return out;
}
/** an open shell band (a lame of barding) curving over a back: axis along local Y, crown toward local +Z */
function lame(r, w, span, color, rim) {
  const g = new THREE.CylinderGeometry(r, r * 0.97, w, 22, 4, true, -span / 2, span);
  const c = rgb(color), e = rgb(rim);
  return H.geo(g).shade((x, y, z) => (Math.abs(y) > w * 0.3 || Math.abs(Math.atan2(x, z)) > span / 2 - 0.12 ? e : c)).color(color).pbr(0.34, 0.85);
}
/** a flat plate w x h, its hem toothed (teeth > 0), as an iron backing and a brass face: local Y up, face +Z */
function jagPlate(w, h, teeth, sx, brass) {
  const o = [];
  o.push([-w / 2, h / 2], [w / 2, h / 2]);
  if (teeth > 0) {
    const n = teeth * 2;
    for (let i = 0; i <= n; i++) { const x = w / 2 - (i / n) * w; o.push([x, i % 2 ? -h / 2 - 0.06 : -h / 2 + 0.005]); }
  } else o.push([w / 2 - 0.02, -h / 2], [-w / 2 + 0.02, -h / 2]);
  const inner = o.map(([x, y]) => [x * 0.86, y * 0.84 + 0.004]);
  return {
    iron: H.extrude(o, 0.014, 0.004).color(IRON).pbr(0.5, 0.7),
    brass: H.extrude(inner, 0.01, 0.004).color(brass).pbr(0.3, 0.9).shade((x, y) => (Math.abs(x) < 0.012 ? rgb(tone(brass, 0, 0, -0.15)) : null)),
  };
}
/** a hanging bell (open end down) at p */
function bell(p, r, color) {
  return [
    H.lathe([[0.001, r * 1.25], [r * 0.35, r * 1.2], [r * 0.6, r * 0.9], [r * 0.7, r * 0.3], [r, -r * 0.05], [r * 0.92, -r * 0.1], [r * 0.6, r * 0.25], [r * 0.5, r * 0.85], [0.001, r * 1.05]], 12)
      .at(p[0], p[1] - r * 1.25, p[2]).color(color).pbr(0.75, 0.55).shade((x, y, z) => (noise3(x * 90, y * 90, z * 90) > 0.6 ? 0x5a3a1c : null)),
    H.torus(r * 0.2, r * 0.06, 8, 5).at(p[0], p[1], p[2]).color(IRON_L).pbr(0.5, 0.7).lod(1),
    H.sphere(r * 0.22, 8).at(p[0], p[1] - r * 1.25, p[2]).color(0x3a2a1a).pbr(0.6, 0.5).lod(1),
  ];
}

// ---------- riders ----------
/** build a humanoid rider in its riding pose. f scales it inside the model. */
function makeRider(def, ro, f = 1) {
  const rdesc = { ...ro, body: 'humanoid', pose: 'riding', alt: undefined, scale: undefined };
  const desc = humanoid({ ...(def || {}), id: `${(def && def.id) || 'chaos'}:rider` }, rdesc);
  return { desc, P: proportions(rdesc), f };
}
/**
 * Seat the rider: its root becomes `rider` under bodyName (pivot bodyO), hip joint at seatA (authoring space).
 * legRot optionally overrides the rest rotation (degrees) of legL / legR / shinL / shinR to straddle a broad back.
 */
function seatRider(out, R, bodyName, bodyO, seatA, legRot = null) {
  const f = R.f, P = R.P;
  for (const n of R.desc.nodes) {
    const m = { ...n, name: n.name === 'root' ? 'rider' : `r_${n.name}` };
    if (n.name === 'root') { m.parent = bodyName; m.pos = [seatA[0] - bodyO[0], seatA[1] - bodyO[1] - P.hipY * f, seatA[2] - bodyO[2]]; }
    else { m.parent = n.parent === 'root' ? 'rider' : `r_${n.parent}`; m.pos = mul3(n.pos || [0, 0, 0], f); }
    if (legRot && legRot[n.name]) m.rot = legRot[n.name];
    if (f !== 1) { m.prims = flat(n.prims).map((q) => q.clone().scale(f)); m.hard = flat(n.hard).map((q) => q.clone().scale(f)); }
    out.push(m);
  }
  const extra = {};
  for (const [k, v] of Object.entries(R.desc)) if (k !== 'nodes' && k !== 'kind' && (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean')) extra[k] = v;
  extra.hold = R.desc.hold || 'none';
  extra.attack = R.desc.attack || 'swing';
  return extra;
}
const _cu = {};
/** the rider: stock upper body, weapon carried one-handed, the other hand on the rein */
function poseRider(rig, c, base, dead, lean = 0.12) {
  if (!rig.torso || !rig.arms) return;
  const { R } = base, A = rig.arms || [], F = rig.forearms || [];
  _cu.t = c.t; _cu.phase = c.phase || 0; _cu.dead = c.dead; _cu.flying = false; _cu.moving = false; _cu.atk = dead ? -1 : c.atk;
  base.upperBody(rig, _cu);
  const k = c.moving || c.flying ? 1 : 0, bounce = Math.sin(c.t * 5 + (c.phase || 0)) * k;
  if (!dead) rig.torso.rotation.x += lean * k + 0.03 + bounce * 0.03;
  poseCarried(rig, _cu, base, rig.hold || 'none', true);
  if (dead) return;
  if (!(rig.shield && rig.shield[0])) { R(A[0], -0.6 + bounce * 0.05, 0, 0.18); R(F[0], -0.95 - bounce * 0.05); }
}

// =====================================================================================
//  Morbus pieces
// =====================================================================================
const RUST = 0x7a4a24, RUST_D = 0x4a2e1a, VERDI = 0x5a8a6a, BRONZE = 0x8a6a3a, PUS = 0xd8c048, BOIL_R = 0x9a3a2a, BILE = 0x7a9a22, MOSS = 0x4a5a22, GUT = 0x7a2a26;
const P2 = (x) => x * x;
/** the point on an axis-aligned ellipsoid (centre c, radii r) in direction d, and its outward normal */
function ellSurf(c, r, d) {
  const k = 1 / Math.sqrt(P2(d[0] / r[0]) + P2(d[1] / r[1]) + P2(d[2] / r[2]));
  const p = [c[0] + d[0] * k, c[1] + d[1] * k, c[2] + d[2] * k];
  return [p, norm3([(d[0] * k) / P2(r[0]), (d[1] * k) / P2(r[1]), (d[2] * k) / P2(r[2])])];
}
/** a random direction, its components scaled by w (bias the spread) and offset by b */
const rdir = (rnd, w = [1, 1, 1], b = [0, 0, 0]) => norm3([(rnd() * 2 - 1) * w[0] + b[0], (rnd() * 2 - 1) * w[1] + b[1], (rnd() * 2 - 1) * w[2] + b[2]]);
/** a weeping boil at q (surface normal n): angry rim, glossy pus dome, a wet highlight */
function boil(node, q, n, r, pus = PUS, rim = BOIL_R) {
  node.prims.push(S.sphere(r * 1.6).at(...q).color(rim).tint(0.2, 80).paint(r * 0.5));
  node.prims.push(S.sphere(r).at(...add3(q, mul3(n, r * 0.3))).color(pus).pbr(0.12).blend(r * 0.45));
  node.hard.push(H.sphere(r * 0.3, 6).at(...add3(q, mul3(n, r * 1.18))).color(0xf6eec0).pbr(0.06).lod(0));
}
/** a hanging drip of slime or pus from p */
function drip(p, len, r, color = 0xb8c870, lodN = 1) {
  return [H.tube([p, add3(p, [0.003, -len * 0.45, 0.002]), add3(p, [0, -len, 0])], [r, r * 0.55, r * 0.8], 6, 5).color(color).pbr(0.06, 0.1).lod(lodN),
    H.sphere(r * 1.25, 6).at(p[0], p[1] - len - r * 0.4, p[2]).color(color).pbr(0.06, 0.1).lod(lodN)];
}
/** thin raised veins painted over a surface between points */
const vein = (a, b, r, color) => S.capsule(a, b, r, r * 0.6).color(color).paint(r * 0.6, r * 0.5);
/** a branching antler of bone from base along dir (local frame: up = +Y), mossed at the root */
function antler(base, dir, len, r, color, sx = 1, tines = 3) {
  const out = [], d = norm3(dir);
  const pts = [base, add3(base, mul3(d, len * 0.35)), add3(add3(base, mul3(d, len * 0.7)), [sx * len * 0.08, len * 0.08, -len * 0.06]), add3(add3(base, mul3(d, len)), [sx * len * 0.18, len * 0.05, -len * 0.14])];
  out.push(...horn(pts, r, [mix(color, MOSS, 0.4), color, tone(color, 0, -0.05, 0.08)], { rings: 10, ripple: 0.06, rough: 0.7 }));
  for (let i = 0; i < tines; i++) {
    const root = i === 0 ? pts[1] : i === 1 ? lerp3(pts[1], pts[2], 0.6) : lerp3(pts[2], pts[3], 0.5);
    const td = norm3([sx * (0.15 + 0.2 * (i % 2)), 1, i % 2 ? -0.5 : 0.45]);
    out.push(H.tube([root, add3(root, mul3(td, len * 0.18)), add3(root, add3(mul3(td, len * 0.34), [sx * len * 0.04, 0, 0]))], [r * 0.6, r * 0.38, r * 0.06], 8, 6).color(color).pbr(0.7).lod(1));
  }
  return out;
}
/** grow the Morbus marks on a seated rider: one crooked horn from the brow, or a crown of antlers */
function riderMarks(nodes, R, o, defHorn, defAntler) {
  const head = nodes.find((n) => n.name === 'r_head');
  if (!head) return;
  const hr = R.P.headR * R.f, hl = R.P.headLen;
  if (o.riderHorn ?? defHorn) {
    const b = [hr * 0.28, hr * hl * 0.62, hr * 0.42];
    head.hard.push(...horn([b, add3(b, [hr * 0.3, hr * 0.7, hr * 0.12]), add3(b, [hr * 0.26, hr * 1.4, hr * 0.5]), add3(b, [-hr * 0.05, hr * 1.7, hr * 1.05])], hr * 0.27,
      [0x5a4a30, 0x9a8a60, 0xd8cca0], { rings: 12, ripple: 0.14, rough: 0.6 }));
  }
  if (o.riderAntlers ?? defAntler) {
    for (const sx of [1, -1]) head.hard.push(...antler([sx * hr * 0.6, hr * hl * 0.55, -hr * 0.1], [sx * 0.9, 1, -0.25], hr * 2.6, hr * 0.17, 0xcabb90, sx, 3));
  }
}

/** the true sculpted surface of a prim list: (c, d) => [point, outward normal] where a ray from c (inside) along d leaves it */
function surfaceOf(prims) {
  const df = distanceField(flat(prims)), at = (c, d, t) => df(c[0] + d[0] * t, c[1] + d[1] * t, c[2] + d[2] * t);
  return (c, d) => {
    d = norm3(d);
    let lo = 0, hi = 0.04;
    while (at(c, d, hi) < 0 && hi < 4) { lo = hi; hi *= 1.4; }
    for (let i = 0; i < 16; i++) { const m = (lo + hi) / 2; if (at(c, d, m) < 0) lo = m; else hi = m; }
    const q = add3(c, mul3(d, hi)), e = 0.004;
    const n = norm3([df(q[0] + e, q[1], q[2]) - df(q[0] - e, q[1], q[2]), df(q[0], q[1] + e, q[2]) - df(q[0], q[1] - e, q[2]), df(q[0], q[1], q[2] + e) - df(q[0], q[1], q[2] - e)]);
    return [q, n];
  };
}
/** a crisp hard wart (a low dome along +Y, lighter at its crown) set on a surface point q with normal n: it stays sharp
 *  however coarse the sculpt underneath is meshed */
function wartGeo() { return cached('wart', () => new THREE.LatheGeometry([[0.001, 0.95], [0.42, 0.88], [0.78, 0.6], [0.98, 0.22], [1.02, -0.3]].map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 8)); }
function wart(q, n, r, c, tip, lodN = 0) {
  const a = rgb(c), b = rgb(tip);
  return orient(H.geo(wartGeo()).shade((x, y) => mixRgb(a, b, clamp((y - 0.45) * 2))).scale(r, r * 0.9, r).color(c).pbr(0.5, 0), q, n).lod(lodN);
}
/** a pock: a raised lighter rim around a dark weeping pit, as two cheap hard pieces on q (normal n) */
function pock(q, n, r, rim, pit, lodN = 0) {
  return [orient(H.torus(r, r * 0.32, 9, 4).rot(90, 0, 0).color(rim).pbr(0.4), add3(q, mul3(n, r * 0.05)), n).lod(lodN),
    orient(H.geo(cached('pit', () => new THREE.CircleGeometry(1, 9).rotateX(-Math.PI / 2))).scale(r * 0.9).color(pit).pbr(0.12), add3(q, mul3(n, r * 0.12)), n).lod(lodN)];
}

/** a rider is a fraction of a big mount on screen: sculpt it coarser than a man on foot (phones carry whole armies) */
const RIDER_DET = { rider: 0.4, r_legL: 0.36, r_legR: 0.36, r_shinL: 0.36, r_shinR: 0.36, r_head: 0.56, r_handL: 0.36, r_handR: 0.36 };
function coarseRider(nodes, k = 1) {
  for (const n of nodes) if (n.name === 'rider' || n.name.startsWith('r_')) n.detail = (n.detail ?? 1) * (RIDER_DET[n.name] ?? 0.48) * k;
}

// =====================================================================================
//  ROT-FLY: a gigantic plague fly hovering nose-up on two pairs of huge rotted wings, ridden
// =====================================================================================
// Authored in its hover pose, because the far level of detail is the rest pose merged: the thorax pitched FLY_PITCH
// nose-up about FLY_TC, the head thrust forward, the abdomen hanging down and back beneath it like a sack, the legs
// dangling and reaching forward, the wings spread mid-beat. The lowest claw clears the ground, so even a fly that has
// "landed" (flying false) still hovers; the game lifts airborne units on top of that (landView.unitPos).
const FLY_PITCH = -30;                       // degrees about X (negative = nose up)
const FLY_TC = [0, 0.98, 0.02];              // thorax centre: the body pivot, so a death roll turns about it
const AB_DEG = 128.5;                        // the abdomen frame: local +Z hangs down and back, local +Y is the belly
const ROTOR_DEG = -141.5;                    // a frame whose local +Y runs out along the abdomen (the rotor's spin axis)
const WING_UMBER = 0x7a5a36;
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** an offset a, b in the plane square to the unit normal n */
function orientVec(n, a, b) { const e1 = norm3(cross3(n, Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), e2 = cross3(n, e1); return add3(mul3(e1, a), mul3(e2, b)); }
/** rotate v about X by deg */
const rxv = (deg, v) => { const a = deg * DEG, c = Math.cos(a), s = Math.sin(a); return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c]; };
/** a frame turned deg about X at origin o: (x, y, z) -> world */
const frameX = (o, deg) => (x, y, z) => add3(o, rxv(deg, [x, y, z]));
/** a point on an ellipsoid of radii r centred in frame F (turned deg) toward local direction d, and its world normal */
function surfAt(F, deg, r, d) { const [q, n] = ellSurf([0, 0, 0], r, norm3(d)); return [F(...q), rxv(deg, n)]; }

/**
 * One rotted fly wing in its own frame: root at the origin, span along +X (sx mirrors), chord back along -Z, faint camber
 * up +Y. A dense membrane with ragged holes rotted through it and a notched trailing edge, umber with smoky patches and a
 * rot-red rim round every hole; a thick leading-edge vein and branching dark veins laid over it. Returns hard pieces.
 */
function rotWing(L, C, sx, rnd, colA, opt = {}) {
  const nu = opt.nu ?? 30, nv = opt.nv ?? 12;
  const notch = Array.from({ length: opt.notches ?? 6 }, () => [0.22 + rnd() * 0.74, 0.06 + rnd() * 0.16, 0.02 + rnd() * 0.035]);
  const holes = Array.from({ length: opt.holes ?? 4 }, (_, i) => [0.3 + rnd() * 0.6, 0.25 + rnd() * 0.5, L * (i === 0 ? 0.055 : 0.02 + rnd() * 0.03), rnd() * 6]);
  const cfull = (u) => C * (0.28 + 0.72 * Math.pow(Math.sin(Math.min(1, u * 1.12) * Math.PI * 0.5), 0.75));
  const tipR = (u) => (u > 0.7 ? Math.sqrt(Math.max(0.03, 1 - P2((u - 0.7) / 0.3))) : 1);
  const nch = (u) => notch.reduce((m, [p, d, w]) => Math.max(m, d * Math.max(0, 1 - Math.abs(u - p) / w)), 0);
  const lead = (u) => -(cfull(u) * (1 - tipR(u))) * 0.4 - 0.05 * C * u;
  const chord = (u) => cfull(u) * tipR(u) * (1 - nch(u));
  const P = (u, v) => [sx * u * L, 0.05 * C * Math.sin(Math.PI * v) * (1 - 0.5 * u) + 0.035 * L * u * u, lead(u) - v * chord(u)];
  // physical distance (in units of hole radius) from a hole's centre, with a ragged rim
  const holeD = (u, v, h) => { const [hu, hv, r, s] = h, dx = (u - hu) * L, dz = (v - hv) * chord(hu), a = Math.atan2(dz, dx); return Math.hypot(dx, dz) / (r * (1 + 0.28 * Math.sin(a * 3 + s) + 0.15 * Math.sin(a * 7 + s * 2))); };
  const inHole = (u, v) => holes.some((h) => holeD(u, v, h) < 1);
  const cA = rgb(colA), cD = rgb(tone(colA, -0.01, 0.05, -0.2)), cS = rgb(mix(colA, 0x3a2a18, 0.5)), cL = rgb(tone(colA, 0.02, -0.05, 0.1)), cRot = rgb(0x5a2414);
  const sheet = (nu, nv) => {
    const pos = [], cols = [], idx = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, p = P(u, v);
      pos.push(p[0], p[1], p[2]);
      let c = mixRgb(cA, cL, 0.5 * noise3(u * 6 + sx, v * 4, 2.3));
      c = mixRgb(c, cS, clamp((noise3(u * 3.1 + 7, v * 2.4, 0.6) - 0.46) * 3) * 0.75);
      if (u < 0.16) c = mixRgb(c, cD, (0.16 - u) / 0.16 * 0.85);
      if (v > 0.86) c = mixRgb(c, cD, (v - 0.86) / 0.14 * 0.5);
      const hd = Math.min(...holes.map((h) => holeD(u, v, h)));
      if (hd < 1.6) c = mixRgb(c, cRot, clamp((1.6 - hd) / 0.6) * 0.8);
      if (nch(u) > 0.02 && v > 0.7) c = mixRgb(c, cRot, 0.5);
      cols.push(c);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
      if (!inHole((i + 0.33) / nu, (j + 0.67) / nv)) idx.push(a, d, c);
      if (!inHole((i + 0.67) / nu, (j + 0.33) / nv)) idx.push(a, b, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return H.geo(g).pbr(0.52, 0).glow(0.1).shade((x, y, z, nx, ny, nz, i) => cols[i] ?? null);
  };
  // the full membrane up close, a coarser one (blockier holes) from the next level on
  const out = [sheet(nu, nv).lod(0), sheet(Math.round(nu * 0.55), Math.round(nv * 0.6)).from(1)];
  // the leading-edge vein, thick at the root
  const costa = []; for (let i = 0; i <= 8; i++) costa.push(add3(P(i / 8 * 0.995, 0), [0, 0.003, 0]));
  out.push(H.tube(costa, [0.018, 0.013, 0.009, 0.005].map((r) => r * L / 1.3), 16, 6).color(0x2a1a0e).pbr(0.4));
  // radiating veins that fork toward the hem
  const vr = [0.008, 0.006, 0.0035].map((r) => r * L / 1.3), vc = 0x2e1c0e;
  const veinPath = (v0, v1, u0, u1) => { const pts = []; for (let i = 0; i <= 5; i++) { const u = lerp(u0, u1, i / 5); pts.push(add3(P(u, lerp(v0, v1, (u - u0) / (u1 - u0 || 1))), [0, 0.003, 0])); } return pts; };
  [[0.12, 0.08, 0.96], [0.25, 0.3, 0.92], [0.4, 0.55, 0.88], [0.6, 0.82, 0.84]].forEach(([v0, v1, u1], k) => {
    out.push(H.tube(veinPath(v0, v1, 0.02, u1), vr, 10, 4).color(vc).pbr(0.45).lod(1));
    if (k > 0) { const u0 = 0.4 + rnd() * 0.2, vm = lerp(v0, v1, u0); out.push(H.tube(veinPath(vm, Math.min(0.97, vm + 0.14 + rnd() * 0.08), u0, Math.min(0.92, u1 - 0.02)), vr.slice(1), 8, 4).color(vc).pbr(0.45).lod(1)); }
  });
  // two cross-veins closing the discal cell
  for (const u of [0.38, 0.58]) out.push(H.tube([P(u, 0.25), P(u + 0.03, 0.42), P(u + 0.02, 0.58)].map((p) => add3(p, [0, 0.003, 0])), vr[2], 6, 4).color(vc).pbr(0.45).lod(1));
  return out;
}
/** the blur of a beating wing: a translucent fan in the stroke plane (XY) about the root, sweeping a0..a1 from +X up */
function wingFan(L, a0, a1, sx, colA) {
  const ns = 12, pos = [], idx = [];
  for (let i = 0; i <= ns; i++) {
    const a = lerp(a0, a1, i / ns);
    for (const r of [L * 0.3, L * 0.66, L * 0.98]) pos.push(sx * Math.cos(a) * r, Math.sin(a) * r, -0.04 * r);
  }
  for (let i = 0; i < ns; i++) for (let k = 0; k < 2; k++) { const a = i * 3 + k, b = a + 3; idx.push(a, b, b + 1, a, b + 1, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const cIn = rgb(tone(colA, 0, 0, -0.12)), cOut = rgb(tone(colA, 0.02, -0.05, 0.12));
  return H.geo(g).pbr(0.5).glow(0.15).shade((x, y, z, nx, ny, nz, i) => (i % 3 === 0 ? cIn : cOut));
}
/** a serrated blade along a shin: spine on local Y (0..len), saw teeth along local +X (sx mirrors), thin along Z */
function sawBlade(len, w, teeth, sx) {
  const o = [[0, 0]];
  for (let i = 0; i <= teeth * 2; i++) {
    const y = len * (0.08 + 0.88 * i / (teeth * 2)), wd = w * (1 - 0.55 * (y / len));
    o.push([sx * (i % 2 ? wd * 1.45 : wd * 0.75), y]);
  }
  o.push([0, len]);
  return H.extrude(o, 0.008, 0);
}
/** hand a part's mesh to a material (the wing membranes see-through, the blur fans their own fading copy) */
const _flyMats = new WeakMap();
const partMesh = (g) => g && g.children.find((q) => q.isMesh && q.name === 'part');
function flyMaterials(rig) {
  if (rig._flyMats) return;
  rig._flyMats = true;
  for (const w of rig.wings || []) {
    const m = partMesh(w);
    if (!m) continue;
    let tm = _flyMats.get(m.material);
    if (!tm) { tm = m.material.clone(); tm.transparent = true; tm.opacity = 0.86; tm.depthWrite = false; _flyMats.set(m.material, tm); }
    m.material = tm;
  }
  const fans = (rig.blur || []).map(partMesh).filter(Boolean);
  if (fans.length) {
    const bm = fans[0].material.clone();
    bm.transparent = true; bm.depthWrite = false; bm.opacity = 0.2;
    rig._blurMat = bm;
    for (const m of fans) { m.material = bm; m.castShadow = false; }
  }
}

function rotFly(def, o = {}) {
  const heavy = !!o.heavy, U = heavy ? 1.25 : 1;
  const shell = col(o.body2, heavy ? 0x4a4a2a : 0x5e6034), flesh = col(o.flesh, 0xb4aa6c), wingC = col(o.wing, WING_UMBER), armor = col(o.armor, BRONZE), eyeC = col(o.eye, 0x7a1a12);
  const rnd = rng(hashStr((def.id || 'rotfly') + ':rotfly'));
  const shellD = tone(shell, 0, 0, -0.12), shellL = tone(shell, 0.03, 0.05, 0.1), khaki = mix(shell, 0xb0a070, 0.45), fleshD = tone(flesh, 0.02, 0.05, -0.2), veinC = mix(flesh, 0x6a2a3a, 0.5);
  const armD = tone(armor, 0, 0, -0.14), armL = mix(armor, VERDI, 0.5), rust = mix(armor, RUST, 0.55);
  const ch = (q, c = shell) => q.color(c).tint(0.22, 22).pbr(0.34, 0.2);
  const hairy = (q, c = shellD) => q.color(c).bump(0.006, 60, 'fur').tint(0.2, 30).pbr(0.85);
  const fl = (q, c = flesh) => q.color(c).bump(0.004, 20, 'noise').tint(0.3, 7).pbr(0.55, 0);
  const plate = (q, c = armor) => q.color(c).tint(0.4, 26).bump(0.003, 40, 'rock').pbr(0.5, 0.65);
  const ridden = !!(o.rider && typeof o.rider === 'object');
  const T = frameX(FLY_TC, FLY_PITCH);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const body = N('body', 'root', FLY_TC, { rig: 'body', detail: 0.46 });
  const thx = [0.21, 0.19, 0.26];
  {
    const p = body.prims, rP = (q) => q.rot(FLY_PITCH, 0, 0);
    p.push(ch(rP(S.ellipsoid(...thx)).at(...FLY_TC)));
    p.push(ch(rP(S.ellipsoid(0.18, 0.12, 0.19)).at(...T(0, 0.08, 0.02)).blend(0.05), khaki));                       // the humped scutum
    p.push(hairy(rP(S.ellipsoid(0.17, 0.12, 0.2)).at(...T(0, -0.08, 0)).blend(0.05)));                                // bristled underside
    p.push(ch(S.capsule(T(0, -0.01, 0.2), T(0, -0.02, 0.27), 0.09, 0.075).blend(0.03), shellD));                   // neck
    for (const sx of [-1, 1]) p.push(rP(S.ellipsoid(0.03, 0.2, 0.26)).at(...T(sx * 0.085, 0.03, 0)).color(shellD).paint(0.02));
    p.push(rP(S.ellipsoid(0.13, 0.05, 0.13)).at(...T(0, 0.17, 0.05)).color(shellL).paint(0.03));                      // sheen on the hump
    for (let i = 0; i < 26; i++) {
      const [q, n] = surfAt(T, FLY_PITCH, thx, rdir(rnd, [1, 0.9, 1], [0, 0.1, 0]));
      if (ridden && Math.abs(q[0]) < 0.16 && n[1] > 0.6) continue;
      body.hard.push(spike(q, add3(n, [0, 0.1, -0.5]), 0.045 + rnd() * 0.035, 0.005, 0x1a160e, [0, 1, 0], 0.4).lod(0));
    }
    for (let i = 0; i < 6; i++) {                                                                                     // pustules and weeping boils
      const [q, n] = surfAt(T, FLY_PITCH, thx, rdir(rnd, [1, 0.5, 0.7], [i % 2 ? 0.8 : -0.8, -0.1, 0]));
      p.push(S.sphere(0.03 + rnd() * 0.015).at(...q).color(fleshD).tint(0.3, 60).paint(0.01, 0.004));
      boil(body, add3(q, mul3(n, -0.004)), n, 0.016 + rnd() * 0.01);
    }
    // halteres: the drumstick balancers behind the wings
    for (const sx of [1, -1]) {
      const hp = T(sx * 0.13, 0.0, -0.17), h = N(`haltere${sx > 0 ? 'L' : 'R'}`, 'body', hp, { rig: 'halteres', detail: 1 });
      const tip = add3(hp, [sx * 0.08, 0.0, -0.06]);
      h.hard.push(H.tube([hp, add3(hp, [sx * 0.04, 0.012, -0.03]), tip], [0.008, 0.006, 0.005], 6, 4).color(shellD).pbr(0.4));
      h.hard.push(H.sphere(0.022, 8).at(...tip).color(PUS).pbr(0.3));
    }
    if (ridden) {
      // a crude saddle: a cracked leather pad on a frame of rusted iron hoops and bone, a bone horn to grip in front
      p.push(rP(S.ellipsoid(0.14, 0.035, 0.16)).at(...T(0, 0.19, -0.03)).color(0x4a3420).pbr(0.8).tint(0.25, 20).blend(0.012));
      for (const f of [0.08, -0.11]) p.push(S.torus(0.212, 0.013).rot(90, 0, 0).rot(FLY_PITCH, 0, 0).at(...T(0, 0, f)).color(RUST_D).pbr(0.6, 0.6).paint(0.004, 0.012));
      for (const sx of [1, -1]) body.hard.push(H.tube([T(sx * 0.14, 0.15, 0.1), T(sx * 0.16, 0.18, -0.04), T(sx * 0.14, 0.16, -0.16)], 0.011, 8, 5).color(RUST).pbr(0.6, 0.55).lod(1));
      body.hard.push(H.tube([T(-0.14, 0.16, -0.14), T(-0.08, 0.28, -0.17), T(0, 0.31, -0.18), T(0.08, 0.28, -0.17), T(0.14, 0.16, -0.14)], [0.02, 0.016, 0.015, 0.016, 0.02], 14, 6).color(BONE).pbr(0.6));   // the bone cantle
      body.hard.push(...horn([T(0, 0.19, 0.1), T(0, 0.27, 0.13), T(0, 0.33, 0.17), T(0, 0.34, 0.22)], 0.022, [RUST_D, BONE_D, BONE], { rings: 8, ripple: 0.1 }));   // the saddle horn
      body.prims.push(...skull(T(0, 0.31, -0.2), 0.03, rxv(FLY_PITCH, [0, 0, -1]), [0, 1, 0], 0xc8b890));
      for (const sx of [1, -1]) body.hard.push(H.tube([T(0, 0.32, 0.19), T(sx * 0.05, 0.28, 0.3), T(sx * 0.055, 0.24, 0.4)], 0.006, 8, 4).color(LEATHER).pbr(0.8).lod(1));   // reins to the head
      if (!heavy) {
        body.hard.push(H.tube([T(0.08, 0.28, -0.17), T(0.12, 0.3, -0.24)], 0.006, 4, 4).color(0x5a3a22).pbr(0.8).lod(1));
        body.hard.push(...bell(T(0.12, 0.3, -0.24), 0.03, RUST));
      }
    }
    if (heavy) {
      // rusted bronze plate: pauldrons over the wing roots, a collar round the neck, a spined ridge behind the saddle
      for (const sx of [1, -1]) {
        const c0 = T(sx * 0.16, 0.04, 0.03);
        p.push(plate(rP(S.ellipsoid(0.08, 0.15, 0.2)).at(...c0).blend(0.006)));
        p.push(rP(S.ellipsoid(0.084, 0.154, 0.035)).at(...T(sx * 0.16, 0.04, 0.12)).color(armL).tint(0.4, 30).paint(0.01, 0.003));
        for (let k = 0; k < 3; k++) body.hard.push(H.sphere(0.011, 6).at(...T(sx * 0.235, -0.04 + k * 0.06, 0.06)).color(armL).pbr(0.4, 0.8).lod(0));
      }
      p.push(plate(S.torus(0.105, 0.03).rot(90, 0, 0).rot(FLY_PITCH, 0, 0).at(...T(0, -0.01, 0.22)), armD).blend(0.01));
      for (let i = 0; i < 3; i++) body.hard.push(spike(T(0, 0.17, -0.2 - i * 0.05), rxv(FLY_PITCH, [0, 1, -0.7]), 0.08 - i * 0.012, 0.022, BONE_D, [0, 0, -1], 0.25, 0.6).lod(2));
    }
  }
  // head: huge faceted compound eyes, a short fleshy snout, small horns and antennae
  const HC = T(0, -0.03, 0.36), HD = 12, Hd = frameX(HC, HD);
  const head = N('mhead', 'body', T(0, -0.01, 0.24), { rig: 'mhead', detail: 0.72 });
  {
    const p = head.prims, rH = (q) => q.rot(HD, 0, 0);
    p.push(ch(rH(S.ellipsoid(0.115, 0.105, 0.1)).at(...HC)));
    for (const sx of [1, -1]) {
      const ec = Hd(sx * 0.088, 0.025, 0.025);
      p.push(rH(S.ellipsoid(0.098, 0.122, 0.104).rot(0, sx * 24, sx * -6)).at(...ec).color(eyeC).bump(0.004, 150, 'scales').tint(0.32, 70).pbr(0.14, 0.2).blend(0.01));
      p.push(rH(S.ellipsoid(0.05, 0.06, 0.05)).at(...Hd(sx * 0.13, 0.06, 0.07)).color(tone(eyeC, 0.06, 0.1, 0.2)).paint(0.03));        // wet amber sheen
      for (let k = 0; k < 5; k++) p.push(S.sphere(0.012).at(...Hd(sx * (0.11 + rnd() * 0.07), -0.04 + rnd() * 0.12, 0.04 + rnd() * 0.07)).color(0x2a0806).paint(0.006));   // speckles
      head.hard.push(...horn([Hd(sx * 0.04, 0.085, -0.01), Hd(sx * 0.06, 0.13, 0.0), Hd(sx * 0.08, 0.16, 0.04), Hd(sx * 0.075, 0.17, 0.09)], 0.016, [shellD, BONE_D, BONE], { rings: 8, ripple: 0.12 }));
      head.hard.push(H.tube([Hd(sx * 0.018, 0.02, 0.095), Hd(sx * 0.03, 0.06, 0.14), Hd(sx * 0.05, 0.07, 0.18)], [0.008, 0.006, 0.004], 6, 4).color(0x1a1610).pbr(0.5).lod(1));
      head.hard.push(H.sphere(0.011, 6).at(...Hd(sx * 0.05, 0.07, 0.18)).color(0x2a2016).pbr(0.5).lod(1));
    }
    p.push(rH(S.ellipsoid(0.045, 0.075, 0.05)).at(...Hd(0, -0.03, 0.085)).color(khaki).pbr(0.45).blend(0.02));               // the face between the eyes
    p.push(fl(S.capsule(Hd(0, -0.06, 0.085), Hd(0, -0.11, 0.12), 0.048, 0.044).blend(0.025), mix(flesh, 0x9a6a5a, 0.4)));          // root of the snout
    for (let i = 0; i < 8; i++) head.hard.push(spike(Hd((rnd() - 0.5) * 0.16, 0.08 + rnd() * 0.02, -0.04 + rnd() * 0.06), [rnd() - 0.5, 1, -0.4], 0.035, 0.004, 0x161210, [0, 1, 0], 0.3).lod(0));
    if (heavy) {
      // a rusted bronze chanfron down the face with a hooked horn, and cheek plates
      head.hard.push(orient(H.extrude([[-0.06, 0.07], [0.06, 0.07], [0.07, -0.01], [0.03, -0.08], [0, -0.1], [-0.03, -0.08], [-0.07, -0.01]], 0.014, 0.004).color(armor).pbr(0.5, 0.65)
        .shade((x, y, z) => (noise3(x * 60, y * 60, 3) > 0.6 ? rgb(armL) : Math.abs(x) < 0.01 ? rgb(armD) : null)), Hd(0, 0.06, 0.07), rxv(HD, [0, 0.3, -1]), rxv(HD, [0, 1, 0.3])));
      head.hard.push(...horn([Hd(0, 0.1, 0.06), Hd(0, 0.17, 0.1), Hd(0, 0.21, 0.17), Hd(0, 0.19, 0.24)], 0.026, [RUST_D, BONE_D, BONE], { rings: 10, ripple: 0.1 }));
      for (const sx of [1, -1]) head.prims.push(plate(rH(S.ellipsoid(0.03, 0.06, 0.07)).at(...Hd(sx * 0.1, -0.07, 0.0)).blend(0.004), armD));
    }
  }
  // the snout (mjaw): a fleshy trunk ending in a round lipped maw ringed with little teeth, drooling
  const JO = Hd(0, -0.1, 0.115), JT = Hd(0, -0.21, 0.15), jd = norm3(sub3(JT, JO));
  const jaw = N('mjaw', 'mhead', JO, { rig: 'mjaw', detail: 0.7 });
  {
    const fleshP = mix(flesh, 0xa06a5a, 0.45);
    jaw.prims.push(fl(S.capsule(JO, JT, 0.04, 0.046), fleshP));
    jaw.prims.push(fl(orient(S.torus(0.04, 0.017), JT, jd), mix(fleshP, BOIL_R, 0.4)).blend(0.015));
    jaw.prims.push(orient(S.sphere(0.034), add3(JT, mul3(jd, 0.012)), jd).color(0x2a0806).cut(0.008));
    for (let i = 0; i < 3; i++) jaw.prims.push(orient(S.torus(0.043, 0.006), lerp3(JO, JT, 0.25 + i * 0.22), jd).color(tone(fleshP, 0, 0, -0.12)).paint(0.004, -0.002));
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2, rim = add3(JT, orientVec(jd, Math.cos(a) * 0.036, Math.sin(a) * 0.036));
      jaw.hard.push(spike(rim, add3(mul3(sub3(JT, rim), 8), jd), 0.018, 0.005, 0xe0d4b0, jd, 0.2).lod(0));
    }
    jaw.hard.push(...drip(add3(JT, [0.01, -0.03, 0.01]), 0.1, 0.007, 0xb8c870, 1), ...drip(add3(JT, [-0.02, -0.028, -0.005]), 0.06, 0.005, PUS, 1));
  }
  // abdomen: a bloated pale sack hanging down and back beneath the thorax, segmented, boiled, torn
  const WA = T(0, -0.05, -0.2), A = frameX(WA, AB_DEG), abR = [0.27, 0.25, 0.37], AC = A(0, 0, 0.42);
  const AF = frameX(AC, AB_DEG), rA = (q) => q.rot(AB_DEG, 0, 0);
  const ab = N('abdomen', 'body', WA, { rig: 'abdomen', detail: 0.42 });
  const MAW = A(0, 0.235, 0.44), mawN = rxv(AB_DEG, [0, 1, 0]);
  {
    const p = ab.prims;
    p.push(ch(S.capsule(WA, A(0, 0, 0.14), 0.1, 0.17).blend(0.05), shellD));
    p.push(fl(rA(S.ellipsoid(...abR)).at(...AC)).blend(0.06));
    p.push(ch(rA(S.ellipsoid(0.24, 0.14, 0.33)).at(...A(0, -0.1, 0.41)), khaki).pbr(0.45, 0.08).blend(0.05));        // chitin tergites over the back
    for (let i = 0; i < 5; i++) p.push(rA(S.ellipsoid(0.3, 0.28, 0.016)).at(...A(0, 0, 0.17 + i * 0.105)).color(mix(shellD, flesh, 0.3)).paint(0.012, -0.004));
    p.push(rA(S.ellipsoid(0.2, 0.08, 0.28)).at(...A(0, 0.18, 0.42)).color(mix(flesh, 0xe0d8a8, 0.5)).tint(0.3, 14).paint(0.05));   // drum-tight pale belly
    for (let i = 0; i < 7; i++) { const [q] = surfAt(AF, AB_DEG, abR, rdir(rnd)); p.push(S.sphere(0.04 + rnd() * 0.04).at(...q).color([0x6a5a6a, 0xb8a860, 0x8a7a4a, 0x7a3a2a][i % 4]).tint(0.3, 40).paint(0.03)); }   // bruises and lesions
    // the tear on the left flank: skin stretched thin and translucent around a raw red split, maggots in it
    const [tq, tn] = surfAt(AF, AB_DEG, abR, [1, -0.15, 0.1]);
    const along = rxv(AB_DEG, [0, 0, 1]);
    p.push(orient(S.ellipsoid(0.1, 0.19, 0.06), tq, along, tn).color(0xe8e0a0).pbr(0.15).glow(0.22).paint(0.02));
    p.push(orient(S.ellipsoid(0.035, 0.13, 0.03), tq, along, tn).color(GUT).cut(0.015));
    for (let i = 0; i < 5; i++) ab.hard.push(H.capsule(0.009, 0.032, 6).rot(rnd() * 90, 0, 60 + rnd() * 50).at(...add3(tq, add3(mul3(along, (i - 2) * 0.035), mul3(tn, -0.012)))).color(0xe8e0c0).pbr(0.3).lod(0));
    for (let i = 0; i < 9; i++) {
      const [q, n] = surfAt(AF, AB_DEG, abR, rdir(rnd, [1, 1, 0.8]));
      if (len3(sub3(q, tq)) < 0.14 || len3(sub3(q, MAW)) < 0.13) continue;
      boil(ab, add3(q, mul3(n, -0.006)), n, 0.018 + rnd() * 0.018);
    }
    for (let i = 0; i < 10; i++) {
      const [q, n] = surfAt(AF, AB_DEG, abR, rdir(rnd)), t = norm3(cross3(n, [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]));
      p.push(vein(add3(q, mul3(n, -0.004)), add3(add3(q, mul3(t, 0.09)), mul3(n, -0.012)), 0.006, veinC));
    }
    for (let i = 0; i < 12; i++) {
      const [q, n] = surfAt(AF, AB_DEG, abR, rdir(rnd, [1, 0.6, 1], [0, -0.6, 0]));
      ab.hard.push(spike(q, add3(n, mul3(along, 0.6)), 0.03 + rnd() * 0.025, 0.004, 0x1a160e, [0, 1, 0], 0.3).lod(0));
    }
    // the belly maw: a puckered ring of lip round a dark throat
    p.push(fl(orient(S.torus(0.075, 0.026), MAW, mawN), mix(flesh, BOIL_R, 0.45)).blend(0.03));
    p.push(orient(S.ellipsoid(0.065, 0.06, 0.065), add3(MAW, mul3(mawN, 0.02)), mawN).color(0x2a0806).cut(0.012));
    p.push(orient(S.ellipsoid(0.13, 0.03, 0.13), add3(MAW, mul3(mawN, -0.01)), mawN).color(mix(flesh, BOIL_R, 0.3)).paint(0.03));
    // the tip: a fleshy collar, and on the light fly a small barbed stinger
    const TIPP = A(0, 0, 0.77);
    p.push(fl(S.capsule(A(0, 0, 0.66), TIPP, 0.1, 0.055), fleshD).blend(0.04));
    if (!heavy) {
      const sd = norm3(add3(along, rxv(AB_DEG, [0, -0.35, 0])));
      ab.hard.push(spike(A(0, -0.01, 0.76), sd, 0.13, 0.024, 0x2a1e12, rxv(AB_DEG, [0, 1, 0]), 0.25));
      for (const k of [0.35, 0.6]) ab.hard.push(spike(add3(A(0, -0.01, 0.76), mul3(sd, 0.13 * k)), add3(mul3(sd, -0.6), rxv(AB_DEG, [0, 1, 0])), 0.035, 0.007, 0x2a1e12, sd, 0.3).lod(1));
    }
    for (let i = 0; i < 3; i++) { const [q] = surfAt(AF, AB_DEG, abR, rdir(rnd, [0.6, 0.2, 0.6], [0, 0.6, 0.4])); ab.hard.push(...drip(q, 0.05 + rnd() * 0.07, 0.006 + rnd() * 0.004, i % 2 ? 0xb8c870 : PUS, 1)); }
    if (heavy) for (const z of [0.16, 0.27]) p.push(plate(rA(S.ellipsoid(0.24, 0.235, 0.04)).at(...A(0, -0.02, z)).blend(0.006), z > 0.2 ? armD : armor));
  }
  // the maw's teeth (rig 'maw': it gapes) and the bile it spits (rig 'vomit')
  const maw = N('maw', 'abdomen', MAW, { rig: 'maw', detail: 1 });
  {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, rim = add3(MAW, orientVec(mawN, Math.cos(a) * 0.07, Math.sin(a) * 0.07));
      maw.hard.push(spike(rim, add3(mul3(sub3(MAW, rim), 9), mul3(mawN, 0.5)), 0.045, 0.011, 0xe0d4b0, mawN, 0.25).lod(i % 2 ? 0 : 1));
    }
    maw.hard.push(...drip(add3(MAW, [0, -0.05, 0.03]), 0.09, 0.008, 0xb8c870, 1));
    const v = N('vomit', 'maw', MAW, { rig: 'vomit', detail: 1 });
    const s0 = add3(MAW, mul3(mawN, 0.03)), dn = [0, -1, 0];
    const pt = (f, g) => add3(s0, add3(mul3(mawN, f), mul3(dn, g)));
    v.hard.push(H.tube([s0, pt(0.14, 0.02), pt(0.34, 0.1), pt(0.52, 0.26), pt(0.64, 0.46)], [0.03, 0.05, 0.08, 0.1, 0.13], 12, 7).color(BILE).pbr(0.1, 0.1).glow(0.3)
      .shade((x, y, z) => (noise3(x * 50, y * 50, z * 50) > 0.55 ? rgb(0xd8e05a) : null)).lod(1));
    for (let i = 0; i < 6; i++) v.hard.push(H.sphere(0.025 + rnd() * 0.03, 6).at(...add3(pt(0.15 + rnd() * 0.45, 0.05 + rnd() * 0.3), [(rnd() - 0.5) * 0.2, 0, 0])).color(i % 2 ? 0xc8d04a : BILE).glow(0.3).pbr(0.1).lod(1));
  }
  // the heavy fly's rotor: three blades of bone spar and stretched skin turning on the end of the abdomen (rig 'rotor')
  if (heavy) {
    const tip = A(0, 0, 0.79), r = N('rotor', 'abdomen', [0, 0, 0], { rig: 'rotor', detail: 1, pos: sub3(tip, WA), rot: [ROTOR_DEG, 0, 0] });
    r.hard.push(H.sphere(0.05, 12).scale(1, 0.8, 1).color(BONE_D).pbr(0.5));
    r.hard.push(H.cone(0.035, 0.09, 10).at(0, 0.07, 0).color(BONE).pbr(0.5));
    r.hard.push(H.torus(0.05, 0.012, 14, 6).rot(90, 0, 0).at(0, -0.01, 0).color(RUST).pbr(0.5, 0.6).lod(1));
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2, d = [Math.cos(a), 0, Math.sin(a)], tg = [-Math.sin(a), 0, Math.cos(a)];
      const sp = (t) => add3(mul3(d, 0.04 + 0.3 * t), [0, 0.03 * t, 0]);
      r.hard.push(H.tube([sp(0), sp(0.5), sp(1)], [0.02, 0.014, 0.006], 8, 5).color(BONE).pbr(0.55));
      // a pitched paddle of skin behind each spar, its hem ragged
      const wd = (u) => Math.sin(Math.PI * (0.12 + u * 0.8)) * (0.16 - 0.03 * Math.sin(u * 23 + k));
      r.hard.push(membrane(lineFn(sp(0.04), sp(0.98)), (u) => add3(sp(u * 0.94), add3(mul3(tg, -wd(u) * 0.8), [0, -wd(u) * 0.6, 0])),
        { nu: 8, nv: 3, scallop: 0.1, billow: 0.012, col: (u, v) => mixRgb(rgb(mix(flesh, 0xb07a5a, 0.5)), rgb(GUT), v * 0.6 + 0.2 * noise3(u * 9, v * 5, k)) }).pbr(0.4).glow(0.08));
      r.hard.push(H.tube([sp(0.3), add3(sp(0.4), add3(mul3(tg, -0.09), [0, -0.07, 0]))], [0.008, 0.004], 4, 4).color(BONE_D).pbr(0.55).lod(1));
    }
  }
  // six dangling legs: femur, a shin carrying a serrated blade, a hooked claw; the middle and hind pairs bristled
  const LEGS = [[0.12, [0.12, -0.08, 0.2], [0.05, -0.28, 0.15], [0.02, -0.09, 0.06]],
    [0.01, [0.2, -0.06, 0.04], [0.06, -0.33, 0.02], [0.02, -0.1, 0.03]],
    [-0.1, [0.19, -0.06, -0.08], [0.08, -0.3, -0.12], [0.02, -0.1, -0.05]]];
  LEGS.forEach(([f, dk, da, dt], li) => {
    for (const sx of [1, -1]) {
      const X = sideX(sx), nm = `${li}${sx > 0 ? 'L' : 'R'}`;
      const J = T(sx * 0.1, -0.16, f), K = add3(J, X(dk)), Ak = add3(K, X(da)), Tt = add3(Ak, X(dt));
      const up = N(`leg${nm}`, 'body', J, { rig: 'legs', detail: 1 });
      const lo = N(`shin${nm}`, `leg${nm}`, K, { rig: 'shins', detail: 1 });
      up.hard.push(H.tube([J, add3(lerp3(J, K, 0.5), [0, 0.02, 0]), K], [0.034, 0.036, 0.024], 8, 7).color(shellD).pbr(0.4, 0.15));
      up.hard.push(H.sphere(0.024, 8).at(...K).color(shellD).pbr(0.4));
      if (li) for (let i = 0; i < 3; i++) up.hard.push(spike(lerp3(J, K, 0.25 + i * 0.25), X([0.1, 1, -0.4]), 0.035, 0.004, 0x0e0c0a, [0, 1, 0], 0.2).lod(0));
      lo.hard.push(H.tube([K, lerp3(K, Ak, 0.5), Ak], [0.021, 0.018, 0.013], 8, 6).color(0x26221a).pbr(0.45, 0.15));
      // the saw-blade along the front of the shin
      const bl = len3(sub3(Ak, K)) * 0.9, fwd = norm3(sub3(X([0, 0, 1]), mul3(norm3(sub3(Ak, K)), dot3(norm3(sub3(Ak, K)), [0, 0, 1]))));
      lo.hard.push(orient(sawBlade(bl, 0.045, 6, 1), lerp3(K, Ak, 0.05), sub3(Ak, K), cross3(fwd, norm3(sub3(Ak, K)))).color(BONE_D).pbr(0.35, 0.2)
        .shade((x, y, z) => (Math.abs(x) > 0.04 ? rgb(BONE) : null)));
      lo.hard.push(H.tube([Ak, lerp3(Ak, Tt, 0.5), Tt], [0.011, 0.009, 0.007], 6, 5).color(0x1a1610).pbr(0.5));
      lo.hard.push(H.sphere(0.013, 6).at(...Ak).color(0x1a1610).pbr(0.5).lod(1));
      if (li) for (let i = 0; i < 3; i++) lo.hard.push(spike(lerp3(K, Ak, 0.2 + i * 0.25), X([0.5, 0.2, -1]), 0.03, 0.004, 0x0e0c0a, [0, 1, 0], 0.2).lod(0));
      const cd = norm3(sub3(Tt, Ak));
      lo.hard.push(spike(Tt, add3(cd, [0, 0, 0.4]), 0.05, 0.009, 0x0e0c0a, [0, 0, -1], 0.6), spike(Tt, add3(cd, X([0.5, 0, -0.2])), 0.04, 0.008, 0x0e0c0a, [0, 0, -1], 0.6).lod(1));
      if (heavy && li === 0) up.hard.push(H.tube([lerp3(J, K, 0.2), lerp3(J, K, 0.75)], [0.04, 0.034], 6, 8).color(armor).pbr(0.5, 0.65).lod(2));
    }
  });
  // two pairs of huge rotted wings, spread mid-beat; each with a blur fan for the fastest part of the stroke
  const WINGS = [
    { nm: 'F', root: [0.17, 0.07, 0.05], L: 1.32, C: 0.46, dih: 24, sweep: -6, inc: -32, holes: 5 },
    { nm: 'H', root: [0.16, 0.03, -0.1], L: 1.02, C: 0.36, dih: 6, sweep: 24, inc: -26, holes: 3 },
  ];
  for (const W of WINGS) {
    for (const sx of [1, -1]) {
      const root = T(sx * W.root[0], W.root[1], W.root[2]), side = sx > 0 ? 'L' : 'R';
      const place = (q) => q.rot(W.inc, sx * W.sweep, sx * W.dih).at(...root);
      const w = N(`wing${W.nm}${side}`, 'body', root, { rig: 'wings', detail: 1 });
      w.hard.push(...rotWing(W.L, W.C, sx, rnd, wingC, { holes: W.holes, notches: W.nm === 'F' ? 7 : 5 }).map(place));
      if (heavy) w.hard.push(place(H.tube([[0, 0, 0], [sx * 0.08, 0.004, -0.01], [sx * 0.16, 0.01, -0.02]], [0.026, 0.022, 0.014], 6, 6).color(rust).pbr(0.5, 0.6)));
      body.prims.push(S.sphere(0.035).at(...root).color(heavy ? armD : shellD).pbr(0.4).blend(0.02));
      const fan = N(`blur${W.nm}${side}`, 'body', root, { rig: 'blur', detail: 1 });
      fan.hard.push(wingFan(W.L, (W.dih - 40) * DEG, (W.dih + 40) * DEG, sx, wingC).rot(0, sx * W.sweep, 0).at(...root).lod(2));
    }
  }
  if (U !== 1) scaleNodes(N.nodes, U);
  const nodes = finish(N.nodes);
  let extra = { attack: 'bite' };
  if (ridden) {
    const R = makeRider(def, o.rider, 0.9 * (heavy ? 1.04 : 1));
    extra = seatRider(nodes, R, 'body', mul3(FLY_TC, U), mul3(T(0, 0.21, -0.04), U), { legL: [-50, 0, 42], legR: [-50, 0, -42], shinL: [64, 0, -10], shinR: [64, 0, 10] });
    riderMarks(nodes, R, o, !heavy, heavy);
    // the rider is a fraction of the model on screen: sculpt it coarser than a man on foot (phones carry whole armies)
    // (its legs and seat are mostly hidden by the wings and the thorax; its head stays the finest)
    const RDET = { rider: 0.4, r_legL: 0.4, r_legR: 0.4, r_shinL: 0.4, r_shinR: 0.4, r_head: 0.56 };
    for (const n of nodes) if (n.name === 'rider' || n.name.startsWith('r_')) n.detail = (n.detail ?? 1) * (RDET[n.name] ?? 0.5);
    // a rusted, pitted blade
    const wn = nodes.find((n) => n.name === 'r_weaponR');
    if (wn && !heavy) wn.hard = wn.hard.map((q) => {
      const c0 = q.col, bright = c0[0] + c0[1] + c0[2] > 0.6;
      return bright ? q.clone().shade((x, y, z) => { const n = noise3(x * 70, y * 70, z * 70); return n > 0.62 ? rgb(RUST_D) : n > 0.4 ? rgb(RUST) : rgb(0x6a6458); }).pbr(0.7, 0.4) : q;
    });
  }
  return { ...extra, kind: 'plague.fly', mounted: ridden, heavy, nodes };
}

/**
 * The plague fly. It always hovers: wings beat in a figure-eight (front and hind pairs alternating, blurred at speed),
 * halteres buzz, legs twitch, the abdomen pulses and sways. Moving: pitched forward, beating faster. Attack: it lunges,
 * the bladed legs scythe forward, the abdomen swings under to point its belly maw ahead, gapes and spits bile while the
 * rider slashes. Death: the wings crumple, it spirals down and rolls onto its side with its legs curled.
 */
function rotFlyAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, dead = c.dead > 0;
  const U = rig.heavy ? 1.25 : 1, mv = c.moving && !dead ? 1 : 0;
  flyMaterials(rig);
  const atk = c.atk >= 0 && !dead ? c.atk : -1;
  const lunge = atk >= 0 ? keys(atk, [[0, 0], [0.3, -0.35], [0.5, 1], [0.75, 0.75], [1, 0]]) : 0;
  const spew = atk >= 0 ? keys(atk, [[0, 0], [0.4, 0], [0.5, 1], [0.8, 1], [0.93, 0], [1, 0]]) : 0;
  const curl = atk >= 0 ? keys(atk, [[0, 0], [0.3, 0.15], [0.48, 1], [0.82, 1], [1, 0]]) : 0;
  const df = dead ? Math.min(1, c.dead * 1.6) : 0, de = smooth(df);
  // wings: a fast figure-eight, front and hind pairs out of step
  const rate = (rig.heavy ? 34 : 40) * (1 + 0.25 * mv + 0.2 * clamp(lunge)), W = rig.wings || [], B = rig.blur || [];
  W.forEach((w, i) => {
    const sg = sgn(w, i), hind = i >= 2, beat = t * rate + ph + (hind ? 2.6 : 0);
    if (dead) {
      R(w, 0.35 * de, sg * 1.1 * de, sg * (-0.7 * de + (1 - de) * Math.sin(t * 50) * 0.4));
      w.scale.set(1 - 0.35 * de, 1, 1 - 0.25 * de);
      return;
    }
    w.scale.set(1, 1, 1);
    const amp = hind ? 0.5 : 0.6;
    R(w, 0.3 * Math.cos(beat), sg * (0.22 * Math.sin(2 * beat) - 0.1 * lunge), sg * (amp * Math.sin(beat) + 0.05));
  });
  const blurK = dead ? 0 : 0.6 + 0.25 * mv;
  if (rig._blurMat) rig._blurMat.opacity = blurK * (0.08 + 0.12 * Math.abs(Math.cos(t * rate + ph)));
  B.forEach((f, i) => { f.visible = !dead; R(f, 0, sgn(f, i) * 0.22 * Math.sin(2 * (t * rate + ph + (i >= 2 ? 2.6 : 0))), 0); });
  (rig.halteres || []).forEach((h, i) => R(h, Math.sin(t * 70 + ph + i * Math.PI) * (dead ? 0 : 0.7)));
  // legs: dangling, twitching; trailing back in flight; scything forward in the attack; curled in death
  (rig.legs || []).forEach((l, i) => {
    const sg = i % 2 ? -1 : 1, row = Math.floor(i / 2), sh = rig.shins[i];
    if (dead) { R(l, -0.5 * de, 0, -sg * 0.35 * de); R(sh, 1.3 * de, 0, -sg * 0.5 * de); return; }
    const tw = Math.sin(t * (2.3 + i * 0.37) + ph + i * 1.7), jerk = Math.sin(t * 9 + i * 2.1 + ph) > 0.93 ? 0.12 : 0;
    const scythe = row < 2 ? clamp(lunge) : 0, wind = atk >= 0 && row < 2 ? Math.max(0, -lunge) : 0;
    R(l, 0.06 * tw + jerk + mv * (0.18 + row * 0.08) - scythe * (row ? 0.7 : 1.1) + wind * 0.8, 0.04 * tw, sg * (0.04 * tw - 0.15 * scythe));
    R(sh, 0.08 * Math.sin(t * 3.1 + i) + jerk * 0.8 + mv * 0.15 + scythe * (row ? 0.4 : 0.9) - wind * 0.5 - 0.6 * scythe * (atk > 0.6 ? 1 : 0), 0, 0);
  });
  // the body: nose-up hover, forward when moving, lunging into the attack
  R(rig.body, (dead ? 0.3 * de : 0.14 * mv + 0.35 * lunge + Math.sin(t * 1.9 + ph) * 0.03), dead ? 0 : Math.sin(t * 0.7 + ph) * 0.06, dead ? de * Math.PI / 2 : Math.sin(t * 1.1 + ph) * 0.05);
  R(one(rig.mhead), Math.sin(t * 1.7 + ph) * 0.05 - 0.2 * lunge + 0.3 * de, Math.sin(t * 0.9 + ph) * 0.15 * (1 - clamp(lunge)) * (1 - de));
  R(one(rig.mjaw), Math.sin(t * 2.3 + ph) * 0.08 - 0.2 * spew);
  const breathe = Math.sin(t * 2.4 + ph), ab = one(rig.abdomen);
  R(ab, Math.sin(t * 1.6 + ph) * 0.06 - 0.75 * curl + 0.25 * mv * (1 - curl) + 0.3 * de, Math.sin(t * 1.1 + ph) * 0.06 * (1 - de), 0);
  if (ab) { const pump = 1 + breathe * 0.035 * (1 - de) + 0.05 * curl; ab.scale.set(pump, pump, pump); }
  const mw = one(rig.maw);
  if (mw) mw.scale.setScalar(1 + 0.55 * spew + 0.06 * Math.max(0, Math.sin(t * 3.3 + ph)) * (1 - de));
  const v = one(rig.vomit);
  if (v) { const f = spew > 0.01 ? spew : 0.001; v.scale.set(f * (1 + 0.15 * Math.sin(t * 30)), f, f); v.visible = spew > 0.01; }
  const rot = one(rig.rotor);
  if (rot) R(rot, 0, dead ? (1 - de) * t * 6 : t * (14 + 6 * mv), 0);
  poseRider(rig, c, base, dead, 0.08);
  if (dead) {
    // crumples, spirals and drops, and comes to rest on its side
    inner.rotation.set(0, de * Math.PI * 1.3, 0);
    inner.position.x = 0; inner.position.z = 0;
    inner.position.y = -(FLY_TC[1] - 0.3) * U * s * df * df;
    return;
  }
  inner.rotation.set(0, 0, 0);
  inner.position.x = Math.sin(t * 0.8 + ph) * 0.03 * s;
  inner.position.z = (lunge * 0.32 * U + Math.sin(t * 0.6 + ph * 1.3) * 0.02) * s;
  inner.position.y = (Math.sin(t * 3 + ph) * 0.035 + 0.015 * Math.sin(t * 7.1 + ph)) * s;
}

// =====================================================================================
//  ROT-STEED: a swollen, mutated warhorse in rusted barding, bog-mud caked to the hocks, ridden by a mire-knight
// =====================================================================================
/** a ragged hanging cloth (caparison) w x h, hung from its top edge at the origin, facing +Z */
function rag(w, h, color, seed) {
  const r = rng(seed), cuts = Array.from({ length: 11 }, () => r());
  return H.sheet(w, h, 10, 6, (u, v) => { const tear = cuts[Math.min(10, Math.round(u * 10))] * 0.45 * h; return [0, tear * (1 - v), 0.015 * Math.sin(u * 13 + v * 5) + 0.02 * (1 - v)]; })
    .at(0, -h / 2, 0).color(color).pbr(0.92).shade((x, y, z) => (noise3(x * 30, y * 30, z * 30 + (seed % 7)) > 0.6 ? rgb(tone(color, 0.03, -0.05, -0.08)) : null));
}
function rotSteedRider(def, o = {}) {
  const hide = col(o.hide ?? o.mount, 0x5e624a), flesh = col(o.flesh, 0x9a8a6a), armor = col(o.armor, RUST), cloth = col(o.cloth, 0x4a4a2a), mud = col(o.mud, 0x3a2c1a);
  const rnd = rng(hashStr((def.id || 'steed') + ':steed'));
  const hideD = tone(hide, 0, -0.03, -0.1), hideL = tone(hide, 0.01, -0.04, 0.08), armD = tone(armor, 0, 0, -0.12), armL = mix(armor, VERDI, 0.5), mudW = tone(mud, 0.02, 0.1, 0.06);
  const ridden = !!(o.rider && typeof o.rider === 'object');
  const sk = (q, c = hide) => q.color(c).bump(0.006, 16, 'rock').tint(0.4, 7).pbr(0.72, 0);
  const pl = (q, c = armor) => q.color(c).tint(0.45, 26).bump(0.003, 44, 'rock').pbr(0.66, 0.5);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const BO = [0, 0.8, 0];
  const body = N('body', 'root', BO, { rig: 'body', detail: 0.34 });
  const BC = [0, 0.74, -0.02], BR = [0.27, 0.27, 0.52];
  {
    const p = body.prims;
    p.push(sk(S.ellipsoid(0.23, 0.24, 0.5).at(0, 0.82, -0.02)));
    p.push(sk(S.ellipsoid(0.28, 0.25, 0.4).at(0, 0.68, -0.02).blend(0.1)));                              // the swollen, sagging belly
    p.push(sk(S.ellipsoid(0.22, 0.24, 0.2).at(0, 0.84, 0.36).blend(0.08)));                              // chest
    p.push(sk(S.ellipsoid(0.24, 0.25, 0.24).at(0, 0.86, -0.4).blend(0.08)));                             // haunches
    p.push(sk(S.ellipsoid(0.12, 0.1, 0.14).at(0, 1.0, 0.3).blend(0.06)));                                // withers
    p.push(...S.mirrorX([sk(S.ellipsoid(0.1, 0.18, 0.16).at(0.17, 0.78, 0.36).blend(0.06)), sk(S.ellipsoid(0.12, 0.2, 0.18).at(0.17, 0.8, -0.42).blend(0.06))]));
    p.push(sk(S.capsule([0, 0.9, 0.38], [0, 1.08, 0.58], 0.17, 0.13).blend(0.08)));                      // neck root
    p.push(S.ellipsoid(0.26, 0.12, 0.36).at(0, 0.48, -0.02).color(mix(hide, flesh, 0.6)).tint(0.3, 12).paint(0.06));
    for (let i = 0; i < 9; i++) { const [q] = ellSurf(BC, BR, rdir(rnd, [1, 0.8, 1])); p.push(S.sphere(0.06 + rnd() * 0.06).at(...q).color([hideD, mix(hide, 0x5a4a5a, 0.4), hideL, mix(hide, MOSS, 0.5)][i % 4]).tint(0.3, 30).paint(0.05)); }   // the mottle of rot
    // tumours bulging through the hide, a split flank showing the ribs, sores and weeping boils
    for (const [q, r] of [[[0.24, 0.66, -0.16], 0.09], [[-0.25, 0.7, 0.1], 0.07], [[0.18, 0.56, 0.14], 0.06], [[-0.2, 0.92, -0.3], 0.07]]) {
      p.push(S.sphere(r).at(...q).color(flesh).tint(0.35, 30).bump(0.004, 30).pbr(0.45).blend(0.04));
      p.push(S.sphere(r * 0.6).at(...add3(q, [Math.sign(q[0]) * r * 0.5, 0, 0])).color(mix(flesh, 0x8a5a6a, 0.5)).paint(r * 0.3));
    }
    p.push(orient(S.ellipsoid(0.05, 0.16, 0.04), [-0.27, 0.66, -0.12], [0, 0.2, -1], [-1, 0, 0]).color(GUT).cut(0.02));
    for (let i = 0; i < 3; i++) body.hard.push(H.tube([[-0.25, 0.74, -0.04 - i * 0.07], [-0.27, 0.66, -0.06 - i * 0.07], [-0.24, 0.57, -0.08 - i * 0.07]], [0.012, 0.014, 0.01], 8, 6).color(0xd8cca8).pbr(0.6).lod(1));
    for (let i = 0; i < 12; i++) {
      const [q, n] = ellSurf(BC, BR, rdir(rnd, [1, 0.7, 1], [0, 0, 0]));
      boil(body, add3(q, mul3(n, -0.004)), n, 0.016 + rnd() * 0.014);
    }
    // weeping pocks eaten into the bare hide below and behind the barding: crisp hard rims that survive the coarse sculpt
    const hideSurf = surfaceOf(p.slice(0, 8));
    for (let i = 0, k = 0; i < 40 && k < 11; i++) {
      const [q, n] = hideSurf(BC, rdir(rnd, [1, 0.8, 1], [0, -0.25, 0]));
      if (q[1] > 0.62 && q[2] > -0.5 && q[2] < 0.45) continue;
      body.hard.push(...pock(q, n, 0.016 + rnd() * 0.016, mix(hide, 0xc8b070, 0.45), k % 3 ? 0x3a1a1a : 0x6a6a1a, 0)); k++;
    }
    for (let i = 0; i < 10; i++) { const [q, n] = ellSurf(BC, BR, rdir(rnd, [1, 0.6, 1])), t = norm3(cross3(n, [0, 1, 0])); p.push(vein(add3(q, mul3(n, -0.005)), add3(q, add3(mul3(t, 0.1), [0, -0.05, 0])), 0.007, mix(hide, 0x4a2a4a, 0.5))); }
    for (let i = 0; i < 4; i++) { const [q] = ellSurf(BC, BR, rdir(rnd, [0.8, 0.2, 0.8], [0, -1, 0])); body.hard.push(...drip(q, 0.05 + rnd() * 0.07, 0.007, i % 2 ? 0xb8c870 : PUS, 1)); }
    // barding: rusted plate embossed over chest (peytral), flanks (flanchards) and rump (crupper), all mossed and pitted
    p.push(pl(S.ellipsoid(0.25, 0.22, 0.12).rot(-12, 0, 0).at(0, 0.8, 0.5).blend(0.004)));
    p.push(S.ellipsoid(0.255, 0.225, 0.124).rot(-12, 0, 0).at(0, 0.8, 0.5).color(armL).tint(0.5, 30).paint(0.03, 0.002));
    p.push(...skull([0, 0.84, 0.62], 0.05, [0, 0.1, 1], [0, 1, 0], 0xc8b890));
    for (const sx of [1, -1]) {
      const X = sideX(sx);
      p.push(pl(S.ellipsoid(0.09, 0.2, 0.46).at(...X([0.21, 0.82, -0.04])), armor).paint(0.01, 0.014));
      p.push(S.ellipsoid(0.095, 0.205, 0.012).at(...X([0.21, 0.82, 0.15])).color(armL).paint(0.004, 0.016));
      p.push(S.ellipsoid(0.095, 0.205, 0.012).at(...X([0.21, 0.82, -0.22])).color(armL).paint(0.004, 0.016));
      for (let k = 0; k < 5; k++) body.hard.push(H.sphere(0.011, 6).at(...X([0.268, 0.98, 0.24 - k * 0.12])).color(BRONZE).pbr(0.4, 0.8).lod(0));
      const jp = jagPlate(0.5, 0.14, 6, sx, armL);
      body.hard.push(orient(jp.iron.color(armD).pbr(0.6, 0.5), X([0.285, 0.62, -0.04]), X([-0.15, 1, 0]), X([1, 0.15, 0])).lod(2), orient(jp.brass.pbr(0.65, 0.45), X([0.296, 0.622, -0.04]), X([-0.15, 1, 0]), X([1, 0.15, 0])).lod(2));
      body.hard.push(orient(rag(0.46, 0.22, cloth, hashStr((def.id || 's') + sx)), X([0.3, 0.56, -0.04]), [0, 1, 0], X([1, 0, 0])).lod(2));
      p.push(...skull(X([0.31, 0.6, 0.18]), 0.032, [sx, -0.1, 0.3], [0, 1, 0], 0xc8b890));
      // moss and barnacles on the plates
      p.push(S.ellipsoid(0.06, 0.04, 0.12).at(...X([0.29, 0.9, -0.3])).color(MOSS).bump(0.008, 50, 'fur').pbr(0.95).paint(0.02, 0.008));
    }
    p.push(pl(S.ellipsoid(0.24, 0.12, 0.2).at(0, 0.98, -0.44)).paint(0.01, 0.016));
    p.push(S.ellipsoid(0.16, 0.07, 0.12).at(0, 1.04, -0.5).color(MOSS).bump(0.008, 50, 'fur').pbr(0.95).paint(0.02, 0.01));
    for (let i = 0; i < 3; i++) body.hard.push(spike([0, 1.06 - i * 0.03, -0.38 - i * 0.08], [0, 1, -0.6], 0.08, 0.022, armL, [0, 0, -1], 0.25, 0.6).lod(2));
    if (ridden) {
      p.push(S.ellipsoid(0.17, 0.05, 0.22).at(0, 1.05, 0.0).color(LEATHER).pbr(0.75).tint(0.2, 20).blend(0.01));
      p.push(S.ellipsoid(0.2, 0.035, 0.28).at(0, 1.03, 0.0).color(cloth).pbr(0.9).blend(0.006));
      body.hard.push(H.lathe([[0.001, 0], [0.11, 0], [0.13, 0.05], [0.11, 0.12], [0.001, 0.13]], 12).scale(1.1, 1, 0.35).at(0, 1.04, -0.2).color(armD).pbr(0.6, 0.5));
      body.hard.push(H.lathe([[0.001, 0], [0.06, 0], [0.07, 0.04], [0.045, 0.1], [0.001, 0.11]], 10).scale(1, 1, 0.6).at(0, 1.05, 0.2).color(armD).pbr(0.6, 0.5));
      body.hard.push(...bell([0.15, 0.98, -0.24], 0.028, RUST), ...bell([-0.15, 0.98, -0.24], 0.024, RUST));
    }
  }
  // neck (two links) under rusted crinet plates, a lank rotten mane
  const NK = [[0, 1.0, 0.5], [0, 1.15, 0.64], [0, 1.28, 0.76]];
  const necks = addChain(N, 'mneck', 'body', NK, [0.16, 0.135, 0.115], sk, { rig: 'mneck', detail: 0.36, cap: false,
    deco: (n, a, b, ra, rb, i, fr) => {
      for (let k = 0; k < 2; k++) { const c = lerp3(a, b, 0.3 + k * 0.45), r = lerp(ra, rb, 0.3 + k * 0.45); n.prims.push(pl(orient(S.ellipsoid(r * 1.05, 0.045, r * 0.75), add3(c, mul3(fr.dor, r * 0.45)), fr.t, fr.dor)).paint(0.006, 0.014)); }
      for (let k = 0; k < 8; k++) { const c = add3(lerp3(a, b, k / 8), mul3(fr.dor, ra * 0.95)), sd = k % 2 ? 1 : -1; n.hard.push(H.tube([c, add3(c, [sd * 0.04, -0.05, -0.03]), add3(c, [sd * 0.08, -0.16, -0.05]), add3(c, [sd * 0.09, -0.24, -0.04])], [0.018, 0.012, 0.007, 0.002], 8, 5).color(k % 3 ? 0x2a2418 : 0x4a3a22).pbr(0.9).lod(1)); }
      if (i === 0) boil(n, add3(lerp3(a, b, 0.5), mul3(fr.side, -ra * 0.98)), mul3(fr.side, -1), 0.02);
    } });
  // the head: long, gaunt, its lip peeled back from the teeth, a rusted chanfron with a single spiral horn
  const HO = [0, 1.28, 0.76];
  const head = N('mhead', necks[necks.length - 1].name, HO, { rig: 'mhead', detail: 0.46 });
  {
    const p = head.prims, hs = (q) => sk(q).pbr(0.65);
    p.push(hs(S.ellipsoid(0.09, 0.1, 0.12).at(0, 1.33, 0.81)));                                       // cranium
    p.push(...S.mirrorX([hs(S.ellipsoid(0.055, 0.085, 0.095).at(0.05, 1.24, 0.83).blend(0.04))]));     // the great round jowls
    p.push(hs(S.capsule([0, 1.31, 0.9], [0, 1.16, 1.07], 0.068, 0.048).blend(0.04)));                  // the long nasal bone
    p.push(hs(S.ellipsoid(0.058, 0.055, 0.055).at(0, 1.12, 1.09).blend(0.035)));                       // the soft muzzle
    p.push(S.ellipsoid(0.05, 0.04, 0.05).at(0, 1.1, 1.11).color(mix(hide, 0x3a2a2a, 0.5)).paint(0.02));
    p.push(...S.mirrorX([
      hs(S.capsule([0.035, 1.39, 0.86], [0.075, 1.36, 0.92], 0.022, 0.016).blend(0.02)),             // brow ridge
      hs(S.capsule([0.05, 1.4, 0.79], [0.08, 1.51, 0.75], 0.03, 0.01).blend(0.02)),                   // ear
      S.ellipsoid(0.012, 0.018, 0.008).at(0.03, 1.12, 1.13).color(0x1a0c08).cut(0.005),               // nostril
      S.sphere(0.024).at(0.083, 1.33, 0.9).color(0x0a0806).cut(0.01),
      S.ellipsoid(0.015, 0.035, 0.05).at(0.098, 1.27, 0.88).color(hideD).paint(0.008, 0.004),         // a sunken cheek
    ]));
    for (const sx of [1, -1]) head.hard.push(glowEye([sx * 0.079, 1.33, 0.905], 0.013, 0xc8e05a, 1.4));
    p.push(S.box(0.09, 0.012, 0.14, 0.006).at(0, 1.075, 1.02).color(0x2a1410).paint(0.006, -0.004));
    for (let i = 0; i < 5; i++) head.hard.push(H.box(0.013, 0.02, 0.011).rot(0, (i - 2) * 18, 0).at((i - 2) * 0.015, 1.083, 1.085 - Math.abs(i - 2) * 0.012).color(0xc8b890).pbr(0.5).lod(0));
    // the chanfron: rusted plate fitted down the face, verdigris in its pits, rivets along its rim, the horn through it
    p.push(S.capsule([0, 1.4, 0.84], [0, 1.22, 1.06], 0.07, 0.05).color(armor).tint(0.45, 40).bump(0.003, 50, 'rock').pbr(0.62, 0.5).paint(0.006, 0.01));
    p.push(S.capsule([0, 1.4, 0.84], [0, 1.22, 1.06], 0.045, 0.03).color(armL).tint(0.5, 50).paint(0.02, 0.011));
    for (let i = 0; i < 5; i++) for (const sx of [1, -1]) head.hard.push(H.sphere(0.008, 6).at(sx * 0.058, 1.37 - i * 0.04, 0.88 + i * 0.045).color(BRONZE).pbr(0.4, 0.8).lod(0));
    head.hard.push(...horn([[0, 1.41, 0.88], [0, 1.48, 0.94], [0, 1.54, 1.02], [0, 1.57, 1.1]], 0.026, [RUST_D, 0x9a8a60, BONE], { rings: 12, ripple: 0.16 }));
    for (const sx of [1, -1]) head.hard.push(spike([sx * 0.07, 1.4, 0.82], [sx * 0.5, 1, -0.5], 0.08, 0.016, armL, [0, 0, -1], 0.3).lod(1));
  }
  const JO = [0, 1.18, 0.86];
  const jaw = N('mjaw', 'mhead', JO, { rig: 'mjaw', detail: 0.52 });
  jaw.prims.push(sk(S.capsule([0, 1.17, 0.87], [0, 1.065, 1.04], 0.055, 0.042)).pbr(0.65));
  jaw.prims.push(S.ellipsoid(0.04, 0.012, 0.08).at(0, 1.095, 1.0).color(0x5a2a24).pbr(0.4).blend(0.008));
  jaw.hard.push(...drip([0.02, 1.04, 1.05], 0.07, 0.006, 0xb8c870, 1));
  // the head and jaw were drawn at a gaunt nag's size: swell them to a warhorse's
  for (const n of [head, jaw]) { for (const q of [...n.prims, ...n.hard]) q.at(-HO[0], -HO[1], -HO[2]).scale(1.25).at(...HO); }
  jaw.o = add3(HO, mul3(sub3(JO, HO), 1.25));
  // legs: thick, knobbed, the fetlocks feathered and caked in bubbling bog-mud, cracked hooves
  const legs = [
    ['FL', 1, [[0.14, 0.72, 0.38], [0.16, 0.36, 0.42], [0.16, 0.11, 0.4], [0.16, 0, 0.43]], [0.1, 0.055, 0.045]],
    ['FR', -1, [[0.14, 0.72, 0.38], [0.16, 0.36, 0.42], [0.16, 0.11, 0.4], [0.16, 0, 0.43]], [0.1, 0.055, 0.045]],
    ['BL', 1, [[0.15, 0.8, -0.42], [0.17, 0.38, -0.54], [0.16, 0.11, -0.46], [0.16, 0, -0.44]], [0.13, 0.055, 0.045]],
    ['BR', -1, [[0.15, 0.8, -0.42], [0.17, 0.38, -0.54], [0.16, 0.11, -0.46], [0.16, 0, -0.44]], [0.13, 0.055, 0.045]],
  ];
  for (const [nm, sx, pts, radii] of legs) {
    const lg = addLeg(N, nm, 'body', sx, pts, radii, sk, { detail: 0.36, foot: { kind: 'root', w: 0.05 }, muscle: 1.3, minRes: 12 });
    const { J, K, A, F } = lg;
    if (nm[0] === 'B') lg.up.prims.push(sk(S.ellipsoid(0.1, 0.16, 0.12).at(...add3(lerp3(J, K, 0.35), [0, 0, 0.02])).blend(0.05)));
    lg.lo.prims.push(sk(S.sphere(0.058).at(...A).blend(0.02)));
    // the hoof, and the mud: a lumpy glossy sleeve over the pastern and fetlock, dripping
    lg.lo.prims.push(S.cone(0.06, 0.048, 0.07, 0.008).at(F[0], 0.035, F[2] + 0.01).color(0x2a2218).pbr(0.5).blend(0.006));
    lg.lo.prims.push(S.capsule(add3(A, [0, -0.02, 0]), [F[0], 0.05, F[2]], 0.066, 0.07).color(mud).bump(0.012, 28, 'rock').tint(0.3, 30).pbr(0.22, 0.1).blend(0.02));
    lg.lo.prims.push(S.ellipsoid(0.07, 0.06, 0.07).at(...add3(A, [0, 0.04, -0.01])).color(mud).bump(0.01, 34, 'fur').pbr(0.3).blend(0.02));
    lg.lo.prims.push(S.ellipsoid(0.075, 0.08, 0.075).at(...add3(A, [0, 0.14, 0])).color(mudW).tint(0.4, 30).paint(0.05));
    for (let k = 0; k < 3; k++) lg.lo.hard.push(H.sphere(0.012 + rnd() * 0.01, 7).at(...add3(A, [sx * 0.04 * (k - 1), -0.02 + rnd() * 0.06, 0.05 + rnd() * 0.02])).color(tone(mud, 0.05, 0.1, 0.1)).pbr(0.1, 0.1).lod(0));   // bubbles
    lg.lo.hard.push(...drip(add3(A, [sx * 0.05, -0.04, 0]), 0.03, 0.009, mud, 1));
    // greaves of rusted plate on the forearms and gaskins
    lg.lo.prims.push(pl(S.capsule(lerp3(K, A, 0.15), lerp3(K, A, 0.6), radii[1] * 1.12, radii[2] * 1.12)).paint(0.004, 0.012));
    lg.up.hard.push(spike(add3(K, [sx * 0.02, 0.03, nm[0] === 'F' ? 0.06 : -0.06]), [sx * 0.2, 0, nm[0] === 'F' ? 1 : -1], 0.06, 0.02, armL, [0, 1, 0], 0.2).lod(2));
  }
  // a thin, ratty tail
  addChain(N, 'tail', 'body', [[0, 0.98, -0.6], [0, 0.88, -0.7], [0, 0.7, -0.75], [0, 0.5, -0.74]], [0.05, 0.035, 0.025, 0.015], sk, { rig: 'tail', detail: 0.45,
    deco: (n, a, b, ra, rb, i) => { for (let k = 0; k < 4; k++) n.hard.push(H.tube([a, add3(lerp3(a, b, 0.5), [(k - 1.5) * 0.02, 0, -0.02]), add3(b, [(k - 1.5) * 0.03, -0.03, -0.02])], [0.01, 0.007, 0.003], 6, 4).color(0x2a2418).pbr(0.9).lod(1)); } });
  const nodes = finish(N.nodes);
  let extra = { attack: 'bite' };
  if (ridden) {
    const R = makeRider(def, o.rider, 0.95);
    extra = seatRider(nodes, R, 'body', BO, [0, 1.1, 0.06], { legL: [-40, 0, 50], legR: [-40, 0, -50], shinL: [58, 0, -26], shinR: [58, 0, 26] });
    coarseRider(nodes, 0.7);
  }
  return { ...extra, kind: 'plague.steed', mounted: ridden, nodes };
}

function steedAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk;
  const k = c.moving ? 1 : 0, idle = Math.sin(t * 1.2 + ph), idle2 = Math.sin(t * 0.5 + ph * 1.3);
  const gait = walk4(rig, c, base, 6.4, 0.42, 0.75, -0.9);
  let hx = idle * 0.04 + k * Math.sin(gait * 2) * 0.06, hy = idle2 * 0.18 * (1 - k), jaw = 0.03 + 0.04 * Math.max(0, idle2), pz = 0, bx = 0, nx = 0;
  if (a >= 0) {
    if (rig.mounted) {                                   // the rider strikes; the steed rears a little into the blow and snaps
      bx = keys(a, [[0, 0], [0.35, -0.12], [0.55, 0.06], [1, 0]]);
      nx = keys(a, [[0, 0], [0.35, -0.2], [0.55, 0.25], [1, 0]]);
      jaw = keys(a, [[0, 0.03], [0.45, 0.35], [0.6, 0.05], [1, 0.03]]);
      pz = keys(a, [[0, 0], [0.35, -0.04], [0.55, 0.12], [1, 0]]);
    } else {
      nx = keys(a, [[0, 0], [0.32, -0.3], [0.52, 0.45], [1, 0]]);
      hx = keys(a, [[0, 0], [0.32, -0.2], [0.52, 0.3], [1, 0]]);
      jaw = keys(a, [[0, 0.03], [0.35, 0.5], [0.55, 0.04], [1, 0.03]]);
      pz = keys(a, [[0, 0], [0.32, -0.05], [0.52, 0.16], [1, 0]]);
    }
    hy = 0;
  }
  R(rig.body, bx + idle * 0.005 + k * Math.sin(gait * 2) * 0.025, 0, Math.sin(gait) * 0.025 * k);
  (rig.mneck || []).forEach((n, i) => R(n, nx * 0.5 + hx * 0.4 + (i ? -bx * 0.5 : 0), hy * 0.5));
  R(one(rig.mhead), hx, hy * 0.5); R(one(rig.mjaw), jaw);
  tailWave(rig, c, base, 0.3, 2.4, 0.1);
  const dead = dieSide(inner, c, base, 0.26);
  poseRider(rig, c, base, dead, 0.12);
  inner.position.z = pz * s;
  if (dead) { const f = Math.min(1, c.dead * 2); (rig.mneck || []).forEach((n) => R(n, 0.35 * f)); R(one(rig.mjaw), 0.4 * f); (rig.legs || []).forEach((l, i) => R(l, (i < 2 ? -0.5 : 0.4) * f)); return; }
  inner.position.y = k * Math.abs(Math.sin(gait)) * 0.035 * s;
}

// =====================================================================================
//  POX-TOAD: a house-sized warty toad with a cavernous mouth, a tallyman on its back with a rusted lance
// =====================================================================================
function poxToad(def, o = {}) {
  const skin = col(o.skin, 0x5e6e34), belly = col(o.belly, 0xc0b070), armor = col(o.armor, RUST);
  const rnd = rng(hashStr((def.id || 'poxtoad') + ':poxtoad'));
  const skinD = tone(skin, 0.02, -0.05, -0.12), skinL = tone(skin, -0.02, 0.05, 0.1), wartC = mix(tone(skin, -0.04, 0.08, -0.02), 0x8a7a4a, 0.3), wartT = mix(wartC, 0xd8c890, 0.4), mud = 0x4a3a22;
  const armD = tone(armor, 0, 0, -0.12), armL = mix(armor, VERDI, 0.5), mouth = 0x5a1a1e, mouthD = 0x2a0a0c;
  const ridden = !!(o.rider && typeof o.rider === 'object');
  const sk = (q, c = skin) => q.color(c).bump(0.008, 14, 'scales').tint(0.38, 6).pbr(0.62, 0);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const BO = [0, 0.55, -0.05];
  const body = N('body', 'root', BO, { rig: 'body', detail: 0.23 });
  const BC = [0, 0.62, -0.12], BR = [0.6, 0.42, 0.66];
  {
    const p = body.prims;
    p.push(sk(S.ellipsoid(...BR).at(...BC)));
    p.push(sk(S.ellipsoid(0.58, 0.3, 0.6).at(0, 0.42, 0.0).blend(0.12)));                                  // the sagging belly
    p.push(...S.mirrorX([sk(S.ellipsoid(0.26, 0.3, 0.32).at(0.4, 0.56, -0.48).blend(0.1))]));             // haunches
    p.push(sk(S.ellipsoid(0.5, 0.3, 0.3).at(0, 0.66, 0.34).blend(0.12)));                                  // shoulders into the head
    p.push(S.ellipsoid(0.52, 0.2, 0.52).at(0, 0.22, 0.02).color(belly).tint(0.2, 10).paint(0.08));
    p.push(S.ellipsoid(0.5, 0.18, 0.6).at(0, 1.02, -0.14).color(skinD).tint(0.3, 8).paint(0.1));            // darker back
    for (const sx of [1, -1]) {
      p.push(S.ellipsoid(0.12, 0.12, 0.5).at(sx * 0.6, 0.36, -0.1).color(mud).tint(0.3, 20).paint(0.08));
      p.push(sk(S.capsule([sx * 0.3, 0.98, 0.3], [sx * 0.38, 0.9, -0.5], 0.07, 0.05).blend(0.06), skinD));     // the dorsolateral ridges
    }
    // the warts: a few big lumps in the sculpt for the silhouette, and a hide of crisp hard warts over it that stay sharp
    const surf = surfaceOf(p.slice(0, 4));
    for (let i = 0; i < 16; i++) {
      const [q, n] = surf(BC, rdir(rnd, [1, 0.8, 1], [0, 0.2, 0])), r = 0.045 + rnd() * 0.035;
      p.push(S.sphere(r).at(...add3(q, mul3(n, -r * 0.3))).color(i % 3 ? wartC : skinD).tint(0.25, 60).pbr(0.55).blend(0.03));
      p.push(S.sphere(r * 0.5).at(...add3(q, mul3(n, r * 0.62))).color(wartT).paint(0.02));
    }
    for (let i = 0; i < 74; i++) {
      const [q, n] = surf(BC, rdir(rnd, [1, 0.85, 1], [0, 0.25, 0])), r = 0.022 + rnd() * rnd() * 0.045;
      if (ridden && Math.abs(q[0]) < 0.3 && q[2] > -0.4 && q[2] < 0.2 && q[1] > 0.9) continue;
      body.hard.push(wart(add3(q, mul3(n, -0.006)), n, r, i % 4 ? wartC : skinD, i % 3 ? wartT : PUS, r > 0.034 ? 2 : r > 0.026 ? 1 : 0));
    }
    for (let i = 0; i < 12; i++) { const [q, n] = ellSurf(BC, BR, rdir(rnd, [1, 0.8, 1], [0, 0.1, 0])); boil(body, add3(q, mul3(n, -0.006)), n, 0.025 + rnd() * 0.025); }
    for (let i = 0; i < 6; i++) { const [q] = ellSurf(BC, BR, rdir(rnd, [0.8, 0.2, 0.8], [0, -1, 0])); body.hard.push(...drip(q, 0.06 + rnd() * 0.1, 0.009, i % 2 ? 0xb8c870 : PUS, 1)); }
    // moss beds over the back with clusters of toadstools, rusted bells on a harness
    p.push(S.ellipsoid(0.34, 0.12, 0.3).at(0.12, 1.0, -0.42).color(MOSS).bump(0.012, 40, 'fur').tint(0.35, 18).pbr(0.95).paint(0.05, 0.012));
    p.push(S.ellipsoid(0.2, 0.1, 0.2).at(-0.3, 0.92, 0.1).color(tone(MOSS, 0.04, 0.05, 0.06)).bump(0.012, 46, 'fur').pbr(0.95).paint(0.04, 0.01));
    for (let i = 0; i < 9; i++) {
      const [q, n] = ellSurf(BC, BR, rdir(rnd, [0.7, 0.2, 0.8], [0, 1, -0.3])), h = 0.05 + rnd() * 0.1, cr = 0.03 + rnd() * 0.05;
      if (ridden && Math.abs(q[0]) < 0.25 && q[2] > -0.35 && q[2] < 0.15) continue;
      const capC = [0xb85a2a, 0xc8b8a0, 0x8a5a9a, 0xd8a040][i % 4], dirn = norm3(add3(n, [(rnd() - 0.5) * 0.4, 0.4, (rnd() - 0.5) * 0.4]));
      body.hard.push(orient(H.cyl(cr * 0.28, cr * 0.36, h, 7).at(0, h / 2, 0).color(0xe0d8c0).pbr(0.8), q, dirn).lod(1));
      body.hard.push(orient(H.lathe([[0.001, h + cr * 0.55], [cr * 0.5, h + cr * 0.5], [cr * 0.9, h + cr * 0.2], [cr, h - cr * 0.05], [cr * 0.3, h], [0.001, h]], 10).color(capC).pbr(0.6)
        .shade(i % 4 === 0 ? (x, y, z) => (noise3(x * 120, y * 120, z * 120) > 0.68 ? 0xf0e8d0 : null) : null), q, dirn).lod(i % 3 ? 1 : 2));
    }
    p.push(S.torus(0.6, 0.026).rot(90, 0, 0).scale(1).at(0, 0.62, -0.05).color(LEATHER).pbr(0.8).paint(0.005, 0.014));
    p.push(S.torus(0.56, 0.024).rot(90, 0, 0).at(0, 0.62, 0.2).color(LEATHER).pbr(0.8).paint(0.005, 0.014));
    if (ridden) {
      // a rusted iron howdah-saddle: a seat over a frame of iron bands, a skull-crowned cantle and a tally-banner pole
      p.push(S.ellipsoid(0.24, 0.07, 0.26).at(0, 1.05, -0.08).color(0x4a3a22).pbr(0.8).tint(0.2, 20).blend(0.012));
      p.push(S.ellipsoid(0.32, 0.04, 0.34).at(0, 1.02, -0.08).color(0x5a4a2a).pbr(0.85).blend(0.006));
      for (const z of [-0.26, 0.1]) body.hard.push(orient(lame(0.3, 0.05, 2.2, armor, armD), [0, 0.8, z], [0, 0, 1], [0, 1, 0]));
      body.hard.push(H.lathe([[0.001, 0], [0.14, 0], [0.16, 0.05], [0.14, 0.15], [0.001, 0.15]], 12).scale(1.1, 1, 0.3).at(0, 1.05, -0.32).color(armD).pbr(0.6, 0.5));
      p.push(...skull([0, 1.24, -0.31], 0.045, [0, 0.2, -1], [0, 1, 0], 0xc8b890));
      body.hard.push(H.tube([[0.14, 1.05, -0.34], [0.15, 1.4, -0.38], [0.16, 1.62, -0.36]], 0.014, 8, 6).color(0x4a3a22).pbr(0.85));
      body.hard.push(orient(rag(0.18, 0.34, 0x6a6a3a, hashStr((def.id || 't') + 'flag')), [0.16, 1.6, -0.36], [0, 1, 0], [1, 0, 0.3]).lod(2));
      body.hard.push(...bell([0.16, 1.62, -0.36], 0.03, RUST));
    }
    for (const [x, z] of [[0.6, -0.05], [-0.6, -0.05], [0.55, 0.2], [-0.55, 0.2]]) body.hard.push(...bell([x, 0.5, z], 0.04, RUST));
  }
  // the head (mhead): broad, flat, low, eyes up on warty turrets; the upper lip, the roof of the mouth, peg teeth
  const HO = [0, 0.62, 0.32];
  const lipArc = (y, rx, rz, z0, n) => Array.from({ length: n }, (_, i) => { const a = (i / (n - 1) - 0.5) * 2.5; return [Math.sin(a) * rx, y, z0 + Math.cos(a) * rz]; });
  const head = N('mhead', 'body', HO, { rig: 'mhead', detail: 0.3 });
  {
    const p = head.prims;
    p.push(sk(S.ellipsoid(0.56, 0.2, 0.42).at(0, 0.72, 0.6)));
    p.push(sk(S.ellipsoid(0.48, 0.12, 0.3).at(0, 0.66, 0.8).blend(0.08)));
    p.push(S.ellipsoid(0.5, 0.07, 0.4).at(0, 0.56, 0.64).color(mouth).pbr(0.35).cut(0.02));                         // the roof of the cavern
    p.push(S.ellipsoid(0.55, 0.03, 0.44).at(0, 0.585, 0.62).color(mouthD).paint(0.01));
    for (const sx of [1, -1]) {
      p.push(sk(S.ellipsoid(0.13, 0.12, 0.13).at(sx * 0.34, 0.84, 0.56).blend(0.06)));
      head.hard.push(orient(eyeball(0.085, { iris: 0xd8b020, rim: 0x6a4a08, white: 0x2a2a0a, pupil: 0x060604 }).rot(-90, 0, 0).rot(0, 90, 0), [sx * 0.35, 0.89, 0.6], [sx * 0.6, 0.35, 0.75]));
      p.push(sk(S.torus(0.085, 0.02).rot(70, sx * 30, 0).at(sx * 0.35, 0.89, 0.6).blend(0.02)));
      p.push(S.ellipsoid(0.1, 0.09, 0.04).at(sx * 0.48, 0.74, 0.4).color(skinD).paint(0.015, 0.006));           // eardrum
      p.push(S.sphere(0.018).at(sx * 0.08, 0.76, 0.98).color(0x1a1408).cut(0.006));
    }
    for (let i = 0; i < 26; i++) { const [q, n] = ellSurf([0, 0.72, 0.6], [0.56, 0.2, 0.42], rdir(rnd, [1, 0.3, 0.8], [0, 0.8, 0])), r = 0.012 + rnd() * 0.022; head.hard.push(wart(add3(q, mul3(n, -0.003)), n, r, i % 3 ? wartC : skinD, wartT, r > 0.025 ? 1 : 0)); }
    // the maw: a wet gum ridge along the upper lip, ragged yellowed peg-teeth (some snapped), strings of slime
    head.hard.push(H.tube(lipArc(0.6, 0.47, 0.37, 0.62, 9), 0.026, 30, 7).color(0x7a2a34).pbr(0.25));
    head.hard.push(H.tube(lipArc(0.618, 0.5, 0.4, 0.62, 9), 0.022, 30, 6).color(skinD).pbr(0.5).lod(1));
    for (let i = 0; i < 20; i++) {
      const a = (i / 19 - 0.5) * 2.4, q = [Math.sin(a) * 0.455, 0.59, 0.62 + Math.cos(a) * 0.355], broken = i % 7 === 3;
      head.hard.push(spike(q, [0, -1, 0.12], broken ? 0.025 : 0.04 + ((i * 5) % 3) * 0.014, 0.013, i % 4 ? 0xd8c8a0 : 0x9a8a5a, [Math.sin(a), 0, Math.cos(a)], 0.12).lod(i % 2 ? 1 : 2));
    }
    for (let i = 0; i < 5; i++) { const a = (i / 4 - 0.5) * 1.8; head.hard.push(...drip([Math.sin(a) * 0.4, 0.57, 0.62 + Math.cos(a) * 0.32], 0.05 + (i % 2) * 0.04, 0.006, 0xb8c870, 0)); }
  }
  const JO = [0, 0.56, 0.3];
  const jaw = N('mjaw', 'mhead', JO, { rig: 'mjaw', detail: 0.3 });
  {
    const p = jaw.prims;
    p.push(sk(S.ellipsoid(0.54, 0.14, 0.42).at(0, 0.48, 0.6)));
    p.push(S.ellipsoid(0.47, 0.1, 0.36).at(0, 0.58, 0.6).color(mouth).pbr(0.3).cut(0.03));                         // the bowl of the mouth
    p.push(S.ellipsoid(0.38, 0.05, 0.28).at(0, 0.5, 0.6).color(mouthD).paint(0.06));
    p.push(S.ellipsoid(0.46, 0.1, 0.36).at(0, 0.4, 0.6).color(belly).tint(0.2, 14).paint(0.04));
    jaw.hard.push(H.tube(lipArc(0.575, 0.45, 0.35, 0.6, 9), 0.028, 30, 7).color(0x7a2a34).pbr(0.25));
    for (let i = 0; i < 18; i++) {
      const a = (i / 17 - 0.5) * 2.3, q = [Math.sin(a) * 0.44, 0.585, 0.6 + Math.cos(a) * 0.34];
      jaw.hard.push(spike(q, [0, 1, 0.08], i % 5 === 2 ? 0.022 : 0.034 + ((i * 3) % 3) * 0.01, 0.012, i % 3 ? 0xd8c8a0 : 0x9a8a5a, [Math.sin(a), 0, Math.cos(a)], 0.1).lod(i % 2 ? 1 : 2));
    }
    for (let i = 0; i < 6; i++) { const x = (rnd() - 0.5) * 0.7, z = 0.9 - Math.abs(x) * 0.4; jaw.hard.push(H.tube([[x, 0.56, z], [x + 0.006, 0.5, z + 0.01], [x, 0.44 - rnd() * 0.06, z + 0.006]], [0.008, 0.005, 0.01], 6, 5).color(0xa8c070).pbr(0.08).lod(1)); }
    // a half-swallowed trophy on the tongue's root: a rusted helm
    jaw.hard.push(H.sphere(0.07, 12, 8).scale(1, 0.8, 1).at(0.12, 0.55, 0.45).color(armD).pbr(0.6, 0.6).lod(1));
  }
  const throat = N('throat', 'mjaw', [0, 0.36, 0.5], { rig: 'throat', detail: 0.34 });
  throat.prims.push(S.ellipsoid(0.3, 0.12, 0.26).at(0, 0.36, 0.52).color(belly).tint(0.15, 20).pbr(0.35));
  const tongue = N('tongue', 'mjaw', [0, 0.53, 0.42], { rig: 'tongue', detail: 1 });
  tongue.hard.push(H.capsule(0.07, 0.36, 12).rot(90, 0, 0).scale(1.3, 0.5, 1).at(0, 0.53, 0.58).color(0xb85a6a).pbr(0.25));
  tongue.hard.push(H.sphere(0.1, 12).scale(1.2, 0.55, 1).at(0, 0.54, 0.76).color(0xc86a7a).pbr(0.2));
  // legs: splayed arms, huge folded hind legs with webbed feet
  const fFoot = { kind: 'paw', len: 0.22, w: 0.08, toes: 4, clawLen: 0, claw: skinL, spread: 0.55 };
  const bFoot = { kind: 'paw', len: 0.4, w: 0.1, toes: 5, clawLen: 0, claw: skinL, spread: 0.36 };
  const legs = [
    ['FL', 1, [[0.42, 0.46, 0.34], [0.62, 0.26, 0.46], [0.6, 0.1, 0.6], [0.62, 0, 0.64]], [0.14, 0.09, 0.065], fFoot],
    ['FR', -1, [[0.42, 0.46, 0.34], [0.62, 0.26, 0.46], [0.6, 0.1, 0.6], [0.62, 0, 0.64]], [0.14, 0.09, 0.065], fFoot],
    ['BL', 1, [[0.48, 0.56, -0.48], [0.82, 0.44, -0.1], [0.72, 0.13, -0.52], [0.74, 0, -0.34]], [0.24, 0.13, 0.08], bFoot],
    ['BR', -1, [[0.48, 0.56, -0.48], [0.82, 0.44, -0.1], [0.72, 0.13, -0.52], [0.74, 0, -0.34]], [0.24, 0.13, 0.08], bFoot],
  ];
  for (const [nm, sx, pts, radii, foot] of legs) {
    const lg = addLeg(N, nm, 'body', sx, pts, radii, sk, { detail: 0.23, foot, muscle: 1.25 });
    lg.up.prims.push(S.ellipsoid(radii[0], radii[0] * 0.5, radii[0] * 1.4).at(...lerp3(lg.J, lg.K, 0.5)).color(skinD).paint(0.03));
    for (let i = 0; i < 6; i++) lg.up.prims.push(S.sphere(0.018 + rnd() * 0.02).at(...add3(lerp3(lg.J, lg.K, 0.2 + rnd() * 0.6), [sx * radii[0] * 0.9, radii[0] * 0.3, 0])).color(wart).blend(0.012));
  }
  const nodes = finish(N.nodes);
  let extra = { attack: 'bite' };
  if (ridden) {
    const R = makeRider(def, o.rider, 1.0);
    extra = seatRider(nodes, R, 'body', BO, [0, 1.11, -0.08], { legL: [-35, 0, 62], legR: [-35, 0, -62], shinL: [55, 0, -34], shinR: [55, 0, 34] });
    riderMarks(nodes, R, o, true, false);
    coarseRider(nodes, 0.65);
  }
  return { ...extra, kind: 'plague.toad', mounted: ridden, nodes };
}

function poxToadAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk, dead = c.dead > 0;
  const k = c.moving && !dead ? 1 : 0, breathe = Math.sin(t * 1.8 + ph);
  // the hop: crouch (0-0.3), leap (0.3-0.72), land and settle (0.72-1)
  const hp = ((t * 1.1 + ph * 0.3) % 1 + 1) % 1;
  const air = k * (hp > 0.3 && hp < 0.72 ? Math.sin(((hp - 0.3) / 0.42) * Math.PI) : 0);
  const crouch = k * (hp < 0.3 ? Math.sin((hp / 0.3) * Math.PI * 0.5) : hp > 0.72 ? Math.sin(((1 - hp) / 0.28) * Math.PI * 0.5) * 0.6 : 0);
  const L = rig.legs || [], Sh = rig.shins || [];
  for (let i = 0; i < L.length; i++) {
    const fr = i < 2, sg = i % 2 ? -1 : 1;
    if (fr) { R(L[i], -0.5 * air + 0.25 * crouch, 0, 0); R(Sh[i], -0.3 * air + 0.2 * crouch); }
    else { R(L[i], 0.9 * air - 0.15 * crouch, 0, -sg * 0.15 * air); R(Sh[i], -0.9 * air + 0.35 * crouch); }
  }
  // the gulp: gape enormous, lunge, tongue, snap shut, a swallowing bulge down the throat
  let jaw = 0.02 + 0.015 * Math.max(0, breathe), hx = 0, pz = 0, bx = 0, lash = 0, gulp = 0;
  if (a >= 0 && !dead) {
    jaw = keys(a, [[0, 0.02], [0.3, 0.85], [0.5, 0.85], [0.62, 0.0], [1, 0.02]]);
    hx = keys(a, [[0, 0], [0.3, -0.25], [0.5, -0.1], [0.62, 0.05], [1, 0]]);
    bx = keys(a, [[0, 0], [0.3, -0.12], [0.5, 0.1], [0.65, 0.0], [1, 0]]);
    pz = keys(a, [[0, 0], [0.3, -0.05], [0.5, 0.22], [0.7, 0.1], [1, 0]]);
    lash = keys(a, [[0, 0], [0.3, 0.2], [0.42, 1], [0.55, 0.2], [0.6, 0]]);
    gulp = keys(a, [[0, 0], [0.6, 0], [0.75, 1], [0.9, 0.6], [1, 0]]);
  }
  R(rig.body, bx + breathe * 0.008 - 0.18 * air + 0.06 * crouch, 0, Math.sin(t * 2 + ph) * 0.02 * k);
  R(one(rig.mhead), hx + 0.1 * air); R(one(rig.mjaw), jaw);
  const th = one(rig.throat);
  if (th) { const f = 1 + (a >= 0 ? gulp * 0.9 : 0.4 * Math.max(0, Math.sin(t * 2.6 + ph))); th.scale.set(f, f * 1.2, f); }
  const tg = one(rig.tongue);
  if (tg) { R(tg, -0.3 * lash); tg.scale.set(1 + lash * 0.2, 1 + lash * 0.3, 1 + lash * 1.9); }

  poseRider(rig, c, base, dead, 0.05);
  if (rig.torso && !dead) rig.torso.rotation.x += 0.15 * air - 0.1 * crouch;
  if (dead) {                                      // rolls onto its back, legs in the air, mouth agape
    const f = Math.min(1, c.dead * 1.4), e = f * f * (3 - 2 * f);
    inner.rotation.z = e * Math.PI * 0.92; inner.rotation.x = 0; inner.position.z = 0;
    inner.position.y = (e * 0.9 - Math.max(0, c.dead - 0.9) * 0.5) * s;
    L.forEach((l, i) => R(l, 0, 0, (i % 2 ? -1 : 1) * 0.5 * e)); Sh.forEach((l) => R(l, -0.4 * e));
    R(one(rig.mjaw), 0.45 * e);
    return;
  }
  inner.rotation.z = 0; inner.rotation.x = 0;
  inner.position.z = pz * s;
  inner.position.y = (0.32 * air - 0.04 * crouch + Math.max(0, breathe) * 0.004) * s;
}

// =====================================================================================
//  BOG-HOUND: a gigantic, devoted slug-beast: two big yellow eyes, a wide grinning maw with a lolling tongue and
//  drooling bile, orange honeycomb spore-pods on its pocked back, a frilled collar, facial tentacles, stubby clawed
//  forelegs and a slug body behind
// =====================================================================================
/** a honeycomb spore-pod: a ball pitted with hexagonal cells (true geometry, so the pits catch light), unit radius */
function podGeo(det) {
  return cached(`pod${det}`, () => {
    let g = new THREE.IcosahedronGeometry(1, det);
    g.deleteAttribute('normal'); g.deleteAttribute('uv');
    g = mergeVertices(g);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = 1 - 0.16 * podPit(x, y, z);
      p.setXYZ(i, x * r, y * r * 0.9, z * r);
    }
    g.computeVertexNormals();
    return g;
  });
}
function podPit(x, y, z) { const l = Math.hypot(x, y, z) || 1; return 1 - smooth((cells3(x / l * 2.7 + 11, y / l * 2.7, z / l * 2.7) - 0.2) / 0.28); }
/** a pod of colour c on the surface point q (normal n), radius r: cells near and far, a plain ball at distance */
function sporePod(q, n, r, c, det = 9) {
  const rim = rgb(tone(c, 0.025, 0.05, 0.06)), mid = rgb(tone(c, -0.01, 0.05, -0.04)), pit = rgb(tone(c, -0.04, 0.05, -0.3)), base = rgb(tone(c, -0.02, -0.05, -0.1));
  const shade = (x, y, z) => { const k = podPit(x, y / 0.9, z), b = clamp((-y / 0.9 - 0.2) * 1.2); return mixRgb(mixRgb(rim, mid, clamp(k * 1.6)), pit, clamp((k - 0.55) * 2.4)).map((v, i) => lerp(v, base[i], b * 0.6)); };
  const at = add3(q, mul3(n, r * 0.72));
  return [orient(H.geo(podGeo(det)).shade(shade).scale(r).color(c).pbr(0.42, 0), at, n).lod(0),
    orient(H.geo(podGeo(3)).shade(shade).scale(r).color(c).pbr(0.42, 0), at, n).from(1).lod(1),
    orient(H.sphere(r * 0.95, 8).color(c).pbr(0.5, 0), at, n).from(2)];
}
/** a big round eye looking along +Z: yellow bulb, a black cross for a pupil */
function crossEye(r, iris = 0xf0d020) {
  const Y = rgb(iris), Yd = rgb(tone(iris, -0.03, 0, -0.22));
  const bulb = H.sphere(1, 14).shade((x, y, z) => mixRgb(Y, Yd, clamp((0.75 - z) * 0.9))).color(iris).pbr(0.08, 0).scale(r);
  const bar = (rz) => H.geo(cached('bar', () => new THREE.BoxGeometry(0.78, 0.17, 0.3))).scale(r).rot(0, 0, rz).at(0, 0, r * 0.86).color(0x0a0806).pbr(0.1, 0);
  return [bulb, bar(0), bar(90)];
}
function bogHound(def, o = {}) {
  const skin = col(o.skin, 0xb8c060), belly = col(o.belly, 0xd8d498), spots = col(o.spots, 0x5a3a2a), frillC = col(o.frill, 0xc89a50), podC = col(o.pod, 0xe8761c);
  const rnd = rng(hashStr((def.id || 'boghound') + ':hound'));
  const skinD = tone(skin, 0.02, -0.02, -0.14), skinL = tone(skin, -0.02, 0.02, 0.1), rimC = mix(skinL, 0xf0e8b0, 0.35), bile = 0xc8d038, mouth = 0x4a1838, mouthD = 0x26080e, tongueC = 0x8a4a86;
  const toothC = 0xf0c8a0, clawC = 0xe8dcb0, hornC = 0xe0cc90;
  const sk = (q, c = skin) => q.color(c).bump(0.006, 16, 'noise').tint(0.28, 6).pbr(0.3, 0.04);     // wet, glistening
  const pocks = (node, surf, c, dirs, n, r0, r1, bias = [0, 0, 0]) => {
    for (let i = 0; i < n; i++) {
      const [q, nn] = surf(c, rdir(rnd, dirs, bias)), r = r0 + rnd() * (r1 - r0);
      node.hard.push(...pock(q, nn, r, rimC, i % 3 ? spots : mix(spots, 0x6a2a4a, 0.5), r > (r0 + r1) * 0.62 ? 1 : 0));
    }
  };
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  // ---- the body (torso): a great round pocked hump on two stubby forelegs, honeycomb pods along its back ----
  const TO = [0, 0.5, 0.05];
  const torso = N('torso', 'root', TO, { rig: 'torso', detail: 0.27 });
  const TC = [0, 0.55, 0.05];
  {
    const p = torso.prims;
    p.push(sk(S.ellipsoid(0.5, 0.42, 0.52).at(0, 0.58, 0.05)));
    p.push(sk(S.ellipsoid(0.46, 0.3, 0.46).at(0, 0.36, 0.12).blend(0.12)));
    p.push(...S.mirrorX([sk(S.ellipsoid(0.2, 0.22, 0.22).at(0.32, 0.44, 0.32).blend(0.1))]));               // shoulders
    p.push(sk(S.ellipsoid(0.36, 0.26, 0.24).at(0, 0.62, 0.38).blend(0.12)));                                // the neck, thick as the head
    const surf = surfaceOf(p.slice());
    p.push(S.ellipsoid(0.4, 0.16, 0.44).at(0, 0.18, 0.12).color(belly).tint(0.15, 10).paint(0.08));
    p.push(S.ellipsoid(0.36, 0.2, 0.4).at(0, 0.98, -0.02).color(skinD).tint(0.3, 8).paint(0.12));
    for (let i = 0; i < 12; i++) { const [q] = surf(TC, rdir(rnd, [1, 0.8, 1], [0, 0.3, 0])); p.push(S.sphere(0.05 + rnd() * 0.07).at(...q).color(i % 3 ? skinL : mix(skin, 0x8a9a3a, 0.5)).tint(0.25, 30).paint(0.04)); }   // a mottle
    // fleshy stalks for the pods to grow from, then the pods
    const PODS = [[[0.02, 1, -0.12], 0.2], [[0.55, 0.8, -0.2], 0.16], [[-0.55, 0.78, -0.1], 0.15], [[0.25, 0.85, 0.35], 0.12], [[-0.3, 0.85, 0.3], 0.11]];
    PODS.forEach(([d, r], i) => {
      const [q, n] = surf(TC, d);
      p.push(sk(S.capsule(add3(q, mul3(n, -0.04)), add3(q, mul3(n, r * 0.5)), r * 0.5, r * 0.42).blend(0.05), skinD));
      torso.hard.push(...sporePod(q, n, r, podC, i < 2 ? 8 : 5));
    });
    pocks(torso, surf, TC, [1, 0.8, 1], 24, 0.018, 0.042, [0, 0.1, 0]);
    // short ridged bone horns between the pods and on the shoulders
    for (const [d, L] of [[[0.36, 0.7, 0.4], 0.12], [[-0.38, 0.66, 0.38], 0.1], [[0.62, 0.5, -0.2], 0.1], [[-0.6, 0.55, -0.3], 0.11], [[0.3, 0.9, -0.5], 0.09], [[-0.2, 0.95, -0.45], 0.08], [[0.7, 0.2, 0.3], 0.08], [[-0.7, 0.25, 0.25], 0.08]]) {
      const [q, n] = surf(TC, d);
      torso.hard.push(spike(add3(q, mul3(n, -0.01)), add3(n, [0, 0.3, 0]), L, L * 0.38, hornC, [0, 1, 0], 0.18).lod(1));
      p.push(S.sphere(L * 0.4).at(...q).color(skinD).blend(0.03));
    }
    for (let i = 0; i < 5; i++) { const [q, n] = surf(TC, rdir(rnd, [1, 0.6, 1], [0, 0.2, 0])); boil(torso, add3(q, mul3(n, -0.004)), n, 0.024 + rnd() * 0.016); }
    for (let i = 0; i < 6; i++) { const [q] = surf(TC, rdir(rnd, [0.8, 0.2, 0.8], [0, -1, 0.3])); torso.hard.push(...drip(q, 0.05 + rnd() * 0.08, 0.009, i % 2 ? bile : skinL, 1)); }
  }
  // ---- the frilled collar (rig 'frill'): a fan of webbed spines flaring behind the head ----
  const FO = [0, 0.82, 0.36];
  const frill = N('frill', 'torso', FO, { rig: 'frill', detail: 1 });
  {
    const n = 9, spines = [];
    for (let i = 0; i < n; i++) {
      const a = (i / (n - 1) - 0.5) * 3.0, d = norm3([Math.sin(a), Math.cos(a) * 0.8 + 0.25, -0.45]);
      const b = add3(FO, [Math.sin(a) * 0.3, Math.cos(a) * 0.16 - 0.08, -0.02]);
      spines.push([b, add3(b, mul3(d, 0.22 + 0.05 * Math.cos(a * 2)))]);
    }
    for (const [b, e] of spines) frill.hard.push(H.tube([b, lerp3(b, e, 0.5), e], [0.02, 0.013, 0.004], 6, 5).color(hornC).pbr(0.4));
    const cF = rgb(frillC), cE = rgb(tone(frillC, -0.02, 0.1, 0.12)), cV = rgb(mix(frillC, 0x6a2a4a, 0.55));
    for (let i = 0; i < spines.length - 1; i++) {
      const [b0, e0] = spines[i], [b1, e1] = spines[i + 1];
      frill.hard.push(membrane(lineFn(b0, e0), lineFn(b1, e1), { nu: 5, nv: 4, scallop: 0.18, billow: 0.02, up: [0, 0.3, -1],
        col: (u, v) => { let c3 = mixRgb(cF, cE, u); if (Math.abs(v - 0.5) < 0.1) c3 = mixRgb(c3, cV, 0.55); if (noise3(u * 6 + i, v * 4, 2) > 0.66) c3 = mixRgb(c3, rgb(spots), 0.6); return c3; } }).pbr(0.35, 0));
    }
  }
  // ---- the head: one with the body, a heavy brow over two big yellow eyes, the grin splitting it ear to ear ----
  const HO = [0, 0.64, 0.5];
  const head = N('head', 'torso', HO, { rig: 'head', detail: 0.4 });
  const HC = [0, 0.68, 0.64];
  {
    const p = head.prims;
    p.push(sk(S.ellipsoid(0.38, 0.28, 0.27).at(...HC)));
    p.push(sk(S.ellipsoid(0.36, 0.13, 0.2).at(0, 0.6, 0.78).blend(0.07)));                                   // the upper lip, wide
    p.push(sk(S.capsule([-0.2, 0.84, 0.8], [0.2, 0.84, 0.8], 0.06, 0.06).blend(0.06)));                       // the brow
    p.push(sk(S.ellipsoid(0.08, 0.09, 0.08).at(0, 0.9, 0.78).blend(0.05)));
    for (const sx of [1, -1]) {
      p.push(sk(S.ellipsoid(0.1, 0.09, 0.08).at(sx * 0.17, 0.77, 0.84).blend(0.05)));                         // the bulging eye-mounds
      p.push(sk(S.ellipsoid(0.11, 0.1, 0.1).at(sx * 0.3, 0.62, 0.74).blend(0.06)));                           // cheeks bunched in a grin
      p.push(S.capsule([sx * 0.31, 0.53, 0.76], [sx * 0.36, 0.6, 0.62], 0.03, 0.018).color(mouthD).cut(0.012));   // the grin's corners
    }
    const surf = surfaceOf(p.slice());
    p.push(S.ellipsoid(0.3, 0.12, 0.26).at(0, 0.48, 0.78).color(mouth).pbr(0.3).cut(0.02));                  // the roof of the cavern
    p.push(S.ellipsoid(0.24, 0.08, 0.16).at(0, 0.5, 0.7).color(mouthD).paint(0.03));
    for (const sx of [1, -1]) {
      head.hard.push(...crossEye(0.072).map((q) => orient(q.rot(-90, 0, 0), [sx * 0.165, 0.78, 0.88], [sx * 0.3, 0.12, 1])));
      p.push(sk(S.torus(0.072, 0.022).rot(90, 0, 0).rot(-8, sx * 16, 0).at(sx * 0.165, 0.78, 0.875)).blend(0.015));   // the lids
      head.hard.push(H.sphere(0.012, 6).at(sx * 0.15, 0.81, 0.955).color(0xffffff).pbr(0.04).lod(0));
      head.hard.push(...crossEye(0.03).map((q) => orient(q.rot(-90, 0, 0), [sx * 0.3, 0.72, 0.8], [sx * 0.8, 0.2, 0.7]).lod(1)));   // small eyes on the cheeks
      p.push(sk(S.torus(0.03, 0.011).rot(90, 0, 0).rot(0, sx * 48, 0).at(sx * 0.3, 0.72, 0.8)).blend(0.01));
      p.push(S.ellipsoid(0.018, 0.012, 0.01).at(sx * 0.05, 0.66, 0.97).color(0x1a1408).cut(0.006));          // nostrils
    }
    head.hard.push(spike([0, 0.94, 0.72], [0, 1, 0.25], 0.11, 0.04, hornC, [0, 0, 1], 0.15).lod(1));           // a nub of horn on the crown
    pocks(head, surf, HC, [1, 0.9, 0.5], 14, 0.014, 0.03, [0, 0.4, -0.3]);
    // the upper fangs: ragged, uneven, flushed orange at the gum
    const TA = (y, rx, rz, z0, a) => [Math.sin(a) * rx, y, z0 + Math.cos(a) * rz];
    head.hard.push(H.tube(Array.from({ length: 9 }, (_, i) => TA(0.535, 0.3, 0.22, 0.72, (i / 8 - 0.5) * 2.4)), 0.022, 26, 6).color(0x8a3a4a).pbr(0.25));
    for (let i = 0; i < 13; i++) {
      const a = (i / 12 - 0.5) * 2.3, q = TA(0.53, 0.29, 0.21, 0.72, a), L = [0.07, 0.1, 0.06, 0.12, 0.08][i % 5];
      head.hard.push(spike(q, [0, -1, 0.1], L, 0.016, i % 3 ? toothC : 0xe8a880, [Math.sin(a), 0, Math.cos(a)], 0.1).lod(i % 2 ? 1 : 2));
    }
  }
  // feelers (rig 'stalks'): two slug horns above the brow
  for (const sx of [1, -1]) {
    const b = [sx * 0.08, 0.9, 0.74], st = N(`stalk${sx > 0 ? 'L' : 'R'}`, 'head', b, { rig: 'stalks', detail: 1 });
    const e = add3(b, [sx * 0.1, 0.16, -0.02]);
    st.hard.push(H.tube([b, add3(lerp3(b, e, 0.5), [sx * 0.02, 0.01, 0.02]), e], [0.026, 0.017, 0.012], 8, 6).color(skinL).pbr(0.25), H.sphere(0.02, 8).at(...e).color(mix(skinL, PUS, 0.5)).pbr(0.15));
  }
  // ---- the jaw: a deep lower lip lined with pegs, the mouth's purple floor ----
  const JO = [0, 0.5, 0.58];
  const jaw = N('jaw', 'head', JO, { rig: 'jaw', detail: 0.45 });
  {
    const p = jaw.prims;
    p.push(sk(S.ellipsoid(0.33, 0.13, 0.24).at(0, 0.37, 0.76)));
    p.push(sk(S.ellipsoid(0.24, 0.1, 0.14).at(0, 0.32, 0.7).blend(0.06)));                                   // the wattled chin
    p.push(S.ellipsoid(0.27, 0.07, 0.21).at(0, 0.46, 0.77).color(mouth).pbr(0.3).cut(0.015));
    p.push(S.ellipsoid(0.26, 0.08, 0.2).at(0, 0.28, 0.76).color(belly).paint(0.04));
    const TA = (y, rx, rz, z0, a) => [Math.sin(a) * rx, y, z0 + Math.cos(a) * rz];
    jaw.hard.push(H.tube(Array.from({ length: 9 }, (_, i) => TA(0.445, 0.29, 0.21, 0.76, (i / 8 - 0.5) * 2.4)), 0.022, 26, 6).color(0x8a3a4a).pbr(0.25));
    for (let i = 0; i < 11; i++) {
      const a = (i / 10 - 0.5) * 2.1, q = TA(0.45, 0.28, 0.2, 0.76, a);
      jaw.hard.push(spike(q, [0, 1, 0.12], [0.06, 0.045, 0.075][i % 3], 0.015, i % 4 ? toothC : 0xe8a880, [Math.sin(a), 0, Math.cos(a)], 0.1).lod(i % 2 ? 1 : 2));
    }
    // bile: ropes of yellow drool off the lip, long enough to reach the ground
    for (const [x, z, L] of [[0.2, 0.9, 0.3], [-0.16, 0.93, 0.22], [0.27, 0.84, 0.16], [-0.25, 0.86, 0.34], [0.05, 0.96, 0.12]]) jaw.hard.push(...drip([x, 0.43, z], L, 0.011, bile, L > 0.2 ? 1 : 0));
  }
  // ---- the lolling tongue (rig 'tongue'): broad, mauve, hanging over the lip and down to the ground ----
  const tongue = N('tongue', 'jaw', [0, 0.44, 0.7], { rig: 'tongue', detail: 1 });
  {
    const pts = [[0, 0.44, 0.66], [0.02, 0.46, 0.84], [0.05, 0.4, 0.98], [0.07, 0.24, 1.04], [0.08, 0.1, 1.04]];
    const cT = rgb(tongueC), cG = rgb(tone(tongueC, 0, 0, -0.18)), cB = rgb(mix(tongueC, bile, 0.4));
    tongue.hard.push(H.tube(pts, [0.05, 0.052, 0.048, 0.042, 0.032], 18, 9).scale(1.4, 1, 1).color(tongueC).pbr(0.18)
      .shade((x, y, z) => (y < 0.2 ? mixRgb(cT, cB, clamp((0.2 - y) * 6)) : Math.abs(x - lerp(0, 0.07, clamp((0.46 - y) / 0.36))) < 0.012 && z > 0.8 ? cG : cT)));
    tongue.hard.push(...drip([0.08, 0.075, 1.05], 0.04, 0.014, bile, 1));
  }
  // ---- writhing facial tentacles from the jowls and chin (rig 'tentacles') ----
  const TENT = [[0.3, 0.5, 0.72], [-0.3, 0.5, 0.72], [0.18, 0.3, 0.78], [-0.18, 0.3, 0.78], [0.36, 0.58, 0.6], [-0.36, 0.58, 0.6]];
  TENT.forEach((b, i) => {
    const sx = b[0] >= 0 ? 1 : -1, len = 0.26 + rnd() * 0.12, curl = (rnd() - 0.5) * 0.14;
    const tn = N(`tent${i}`, i === 2 || i === 3 ? 'jaw' : 'head', b, { rig: 'tentacles', detail: 1.1 });
    const pts = [b, add3(b, [sx * 0.06, -len * 0.4, 0.05]), add3(b, [sx * (0.09 + curl), -len * 0.75, 0.03]), add3(b, [sx * (0.06 + curl * 2), -len, -0.03 + curl])];
    const c0 = rgb(skin), c1 = rgb(mix(skin, 0x8a4a7a, 0.6)), bands = rgb(skinD);
    tn.hard.push(H.tube(pts, [0.034, 0.026, 0.015, 0.004], 12, 7).color(skin).pbr(0.22)
      .shade((x, y, z) => { const t = clamp((b[1] - y) / len); return Math.sin((y - b[1]) * 110) > 0.7 ? bands : mixRgb(c0, c1, t); }));
  });
  // ---- two stubby forelegs with long pale claws ----
  const foot = { kind: 'claw', len: 0.16, w: 0.075, toes: 4, clawLen: 0.1, claw: clawC, spread: 0.5 };
  for (const sx of [1, -1]) {
    const lg = addLeg(N, sx > 0 ? 'L' : 'R', 'torso', sx, [[0.3, 0.44, 0.36], [0.42, 0.24, 0.48], [0.42, 0.08, 0.54], [0.43, 0, 0.56]], [0.14, 0.1, 0.075], sk, { detail: 0.4, foot, muscle: 1.25, clawLod: 1 });
    const ls = surfaceOf(lg.up.prims);
    for (let i = 0; i < 3; i++) { const [q, n] = ls(lerp3(lg.J, lg.K, 0.4 + i * 0.15), [sx, (rnd() - 0.5) * 0.6, rnd() - 0.3]); lg.up.hard.push(...pock(q, n, 0.016 + rnd() * 0.012, rimC, spots, 0)); }
  }
  // ---- the slug body behind (rig 'tail'): a muscular foot that ripples as it bounds ----
  const TP = [[0, 0.5, -0.24], [0, 0.42, -0.6], [0, 0.31, -0.92], [0, 0.21, -1.2], [0, 0.13, -1.42], [0, 0.08, -1.57]];
  const TRd = [0.42, 0.37, 0.29, 0.2, 0.12, 0.05];
  addChain(N, 'tail', 'torso', TP, TRd, sk, { rig: 'tail', detail: 0.21,
    deco: (n, a, b, ra, rb, i, fr) => {
      const m = lerp3(a, b, 0.5), L = len3(sub3(b, a));
      n.prims.push(S.ellipsoid(ra * 1.02, ra * 0.32, L * 0.62).at(...add3(m, [0, -ra * 0.72, 0])).color(belly).paint(0.03));   // the pale sole
      n.prims.push(sk(S.ellipsoid(ra * 1.06, ra * 0.22, L * 0.55).at(...add3(m, [0, -ra * 0.78, 0])).blend(0.04), tone(belly, 0, 0, -0.08)));   // the skirt it slides on
      n.prims.push(S.ellipsoid(ra * 0.7, ra * 0.4, L * 0.6).at(...add3(m, [0, ra * 0.8, 0])).color(skinD).paint(0.06));
      n.prims.push(S.sphere(ra * 0.25).at(...add3(m, mul3(fr.dor, ra * 0.92))).color(skinD).blend(0.04));
      const ts = surfaceOf(n.prims.slice(0, 3));
      for (let k = 0; k < [5, 5, 3, 1, 0][i]; k++) { const ang = (rnd() - 0.5) * 2.6, [q, nn] = ts(m, [Math.sin(ang), Math.cos(ang), (rnd() - 0.5) * 0.8]); n.hard.push(...pock(q, nn, 0.015 + rnd() * 0.022, rimC, spots, 0)); }
      if (i === 0) { const [q, nn] = ts(m, [0.2, 1, 0.1]); n.prims.push(sk(S.capsule(add3(q, mul3(nn, -0.04)), add3(q, mul3(nn, 0.08)), 0.08, 0.07).blend(0.05), skinD)); n.hard.push(...sporePod(q, nn, 0.17, podC, 8)); }
      if (i === 1) { const [q, nn] = ts(m, [-0.4, 1, 0]); n.hard.push(...sporePod(q, nn, 0.12, podC, 5)); }
      if (i < 3) { const ang = (rnd() - 0.5) * 2; boil(n, add3(m, [Math.sin(ang) * ra, Math.cos(ang) * ra * 0.95, 0]), norm3([Math.sin(ang), Math.cos(ang), 0]), 0.02 + rnd() * 0.012); }
      if (i % 2) n.hard.push(...drip(add3(m, [ra * 0.7, -ra * 0.5, 0]), 0.04, 0.008, bile, 1));
    } });
  return { kind: 'plague.hound', attack: 'bite', nodes: finish(N.nodes) };
}

function houndAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk, dead = c.dead > 0;
  const k = c.moving && !dead ? 1 : 0;
  // the bound: the forebody rears and lands like a playful hound, the slug body rippling after it
  const g = t * 7.5 + ph, hop = k * Math.max(0, Math.sin(g)), pitch = k * Math.cos(g) * 0.22;
  const pant = Math.sin(t * 9 + ph), wagRate = k ? 7 : 4.5;
  let tx = -pitch + Math.sin(t * 1.3 + ph) * 0.02 * (1 - k), hx = pitch * 0.6, jaw = 0.03 + 0.05 * pant * (1 - k) + 0.08 * k, pz = 0, open = 0, hug = 0, lick = 0;
  if (a >= 0 && !dead) {                                   // the slime-hug: rear up, arms wide, crash forward and squeeze, a slobbering lick
    tx = keys(a, [[0, 0], [0.3, -0.55], [0.52, 0.25], [0.8, 0.15], [1, 0]]);
    open = keys(a, [[0, 0], [0.3, 1], [0.5, 0.2], [1, 0]]);
    hug = keys(a, [[0, 0], [0.4, 0], [0.55, 1], [0.85, 1], [1, 0]]);
    hx = keys(a, [[0, 0], [0.3, -0.2], [0.55, 0.35], [0.85, 0.2], [1, 0]]);
    jaw = keys(a, [[0, 0.03], [0.3, 0.42], [0.55, 0.0], [0.8, 0.2], [1, 0.03]]);
    lick = keys(a, [[0, 0], [0.5, 0], [0.65, 1], [0.85, 0.5], [1, 0]]);
    pz = keys(a, [[0, 0], [0.3, -0.06], [0.52, 0.3], [0.85, 0.2], [1, 0]]);
  }
  R(rig.torso, tx, 0, Math.sin(t * 1.1 + ph) * 0.03);
  R(rig.head, hx + Math.sin(t * 1.7 + ph) * 0.04, Math.sin(t * 0.8 + ph) * 0.2 * (1 - k) * (a >= 0 ? 0 : 1), Math.sin(t * 1.1 + ph) * 0.12 * (1 - k));   // a happy head-tilt
  R(rig.jaw, jaw);
  const tg = one(rig.tongue);
  if (tg) { R(tg, -0.2 * lick + Math.sin(t * 9 + ph) * 0.12 * (1 - lick), Math.sin(t * 5 + ph) * 0.15); tg.scale.set(1, 1, 1 + 0.4 * lick + 0.08 * pant); }
  (rig.tentacles || []).forEach((tn, i) => R(tn, Math.sin(t * 3.1 + i * 1.7 + ph) * 0.35 - hug * 0.4, Math.sin(t * 2.3 + i * 2.3 + ph) * 0.3, Math.sin(t * 2.7 + i + ph) * 0.3));
  (rig.stalks || []).forEach((st, i) => R(st, Math.sin(t * 2 + i + ph) * 0.15 - 0.2 * hug, 0, (i ? -1 : 1) * (0.1 + 0.1 * Math.sin(t * 1.5 + i))));
  const fr = one(rig.frill);
  if (fr) { const f = 1 + 0.08 * Math.sin(t * 2 + ph) + 0.3 * open; fr.scale.set(f, f, 1); }
  const L = rig.legs || [], Sh = rig.shins || [];
  L.forEach((l, i) => {
    const sg = i ? -1 : 1;
    if (open || hug) { R(l, -1.2 * open - 1.0 * hug, 0, sg * (0.9 * open - 0.35 * hug)); R(Sh[i], -0.6 * hug - 0.3 * open); return; }
    R(l, -k * Math.sin(g + 0.6) * 0.65, 0, 0); R(Sh[i], k * Math.max(0, Math.cos(g + 0.6)) * 0.9);   // both front legs together: a bound
  });
  (rig.tail || []).forEach((seg, i) => {
    const wave = Math.sin(g - 1.2 - i * 0.9) * 0.16 * k, wag = Math.sin(t * wagRate + ph - i * 0.7) * (0.05 + i * 0.04) * (a >= 0 ? 0.3 : 1);
    R(seg, (i === 0 ? -tx * 0.9 : 0) + wave + (i === 0 ? hop * 0.1 : 0), wag, 0);
  });
  if (dead) {                                              // flops onto its side, the frill drooping, and sags
    const f = Math.min(1, c.dead * 1.8), e = f * f * (3 - 2 * f);
    inner.rotation.z = e * 1.45; inner.rotation.x = 0; inner.position.z = 0;
    inner.position.y = (e * 0.18 - Math.max(0, c.dead - 0.6) * 0.35) * s;
    if (rig.torso) rig.torso.scale.set(1, 1 - 0.12 * e, 1);
    R(rig.jaw, 0.4 * e); if (fr) fr.scale.set(1 - 0.3 * e, 1 - 0.3 * e, 1);
    return;
  }
  if (rig.torso) rig.torso.scale.set(1, 1, 1);
  inner.rotation.z = 0; inner.rotation.x = 0;
  inner.position.z = pz * s;
  inner.position.y = (hop * 0.16 + Math.max(0, pant) * 0.004) * s;
}

// =====================================================================================
//  ROT-SPAWN: a shambling sack of weeping flesh: a crown of purple tube-tentacles on a grinning head, a gaping
//  toothed belly mouth, chitin insect legs (the front pair hooked like a mantis'), a curling slug tail, antler-bone
// =====================================================================================
function rotSpawn(def, o = {}) {
  const skin = col(o.skin, 0x9aa25a), flesh = col(o.flesh, 0xa86a72), boneC = col(o.bone, 0xd8c8a0), chitin = col(o.chitin, 0x4a4430), crown = col(o.crown, 0x8a4a7a);
  const rnd = rng(hashStr((def.id || 'rotspawn') + ':spawn'));
  const skinD = tone(skin, 0.02, -0.05, -0.15), skinL = tone(skin, -0.02, 0.0, 0.1), fleshD = tone(flesh, 0, 0.05, -0.18), mouth = 0x4a1430, mouthD = 0x1e060e, tooth = 0xe8dcb0;
  const spotC = mix(skinL, 0xf0e0a0, 0.5), pitC = mix(fleshD, 0x3a1a1a, 0.4);
  const sk = (q, c = skin) => q.color(c).bump(0.005, 11, 'noise').tint(0.22, 4).pbr(0.42, 0);
  const fl = (q, c = flesh) => q.color(c).bump(0.005, 22, 'noise').tint(0.3, 10).pbr(0.25, 0);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  // ---- the sack (torso): a pear of sagging flesh in rolls, a belly split by a great toothed mouth ----
  const TO = [0, 0.45, 0];
  const torso = N('torso', 'root', TO, { rig: 'torso', detail: 0.4 });
  const MC = [0, 0.5, 0];
  {
    const p = torso.prims;
    p.push(sk(S.ellipsoid(0.5, 0.42, 0.46).at(0, 0.42, 0)));
    p.push(sk(S.ellipsoid(0.36, 0.34, 0.33).at(0, 0.82, 0.02).blend(0.18)));
    p.push(sk(S.ellipsoid(0.2, 0.18, 0.2).at(0.2, 0.3, -0.22).blend(0.1), skinD));                          // lopsided
    p.push(sk(S.torus(0.44, 0.05).at(0, 0.24, 0).blend(0.06)));                                              // the sagging rolls
    p.push(sk(S.torus(0.37, 0.04).at(0, 0.66, 0.01).blend(0.05)));
    p.push(fl(S.ellipsoid(0.17, 0.27, 0.1).at(0, 0.44, 0.4).blend(0.06)));                                   // the lips' swelling
    const surf = surfaceOf(p.slice());
    p.push(S.ellipsoid(0.12, 0.23, 0.2).at(0, 0.45, 0.46).color(mouth).pbr(0.3).cut(0.025));                // the belly mouth
    p.push(S.ellipsoid(0.08, 0.17, 0.1).at(0, 0.45, 0.34).color(mouthD).paint(0.05));
    p.push(S.ellipsoid(0.46, 0.14, 0.42).at(0, 0.05, 0).color(mix(skin, 0xd8c890, 0.45)).paint(0.08));
    p.push(S.ellipsoid(0.3, 0.2, 0.3).at(0, 1.05, -0.05).color(skinD).paint(0.12));
    for (let i = 0; i < 10; i++) { const [q] = surf(MC, rdir(rnd)); p.push(S.sphere(0.06 + rnd() * 0.08).at(...q).color([fleshD, skinD, mix(flesh, 0x6a4a6a, 0.5), skinL][i % 4]).tint(0.3, 30).paint(0.05)); }
    for (let i = 0; i < 9; i++) { const [q, n] = surf(MC, rdir(rnd)), t = norm3(cross3(n, rdir(rnd))); p.push(vein(add3(q, mul3(n, -0.008)), add3(add3(q, mul3(t, 0.13)), mul3(n, -0.016)), 0.008, mix(flesh, 0x4a2a4a, 0.6))); }
    // inside the belly mouth: rows of fangs down both lips' roots, a fat tongue in the dark
    for (let i = 0; i < 6; i++) for (const sx of [1, -1]) { const y = 0.3 + i * 0.055; torso.hard.push(spike([sx * 0.07, y, 0.4], [-sx, 0.1 * (i - 2.5), 0.6], 0.06 + (i % 2) * 0.02, 0.012, tooth, [0, 1, 0], 0.15).lod(1)); }
    torso.hard.push(H.capsule(0.05, 0.22, 10).rot(-70, 0, 0).at(0, 0.33, 0.42).color(0x9a4a6a).pbr(0.2).lod(1));
    // pale weeping pocks, boils, drips
    for (let i = 0; i < 26; i++) {
      const [q, n] = surf(MC, rdir(rnd, [1, 1, 1], [0, 0.15, 0])), r = 0.016 + rnd() * 0.034;
      if (Math.abs(q[0]) < 0.2 && q[2] > 0.25 && q[1] > 0.15 && q[1] < 0.75) continue;
      torso.hard.push(...pock(q, n, r, spotC, i % 3 ? pitC : 0x8a7a2a, r > 0.036 ? 1 : 0));
    }
    for (let i = 0; i < 8; i++) { const [q, n] = surf(MC, rdir(rnd, [1, 1, 1], [0, 0.2, 0])); boil(torso, add3(q, mul3(n, -0.006)), n, 0.022 + rnd() * 0.022); }
    for (let i = 0; i < 7; i++) { const [q] = surf(MC, rdir(rnd, [1, 0.3, 1], [0, -0.5, 0])); torso.hard.push(...drip(q, 0.05 + rnd() * 0.08, 0.009, i % 3 ? 0xb8c870 : PUS, 1)); }
    // antler-bone bursting out of the shoulders and back, a rib-cage through one flank
    torso.hard.push(...antler(surf(MC, [0.55, 0.9, -0.5])[0], [0.6, 1, -0.4], 0.5, 0.04, boneC, 1, 3));
    torso.hard.push(...antler(surf(MC, [-0.6, 0.8, -0.35])[0], [-0.7, 0.9, -0.2], 0.4, 0.035, boneC, -1, 2));
    for (let i = 0; i < 3; i++) {
      const [q] = surf(MC, [-1, -0.05 + i * 0.08, -0.25 - i * 0.18]);
      torso.hard.push(H.tube([add3(q, [0.02, 0.07, 0]), add3(q, [-0.04, 0, -0.02]), add3(q, [0.02, -0.08, -0.03])], [0.018, 0.016, 0.01], 8, 5).color(boneC).pbr(0.6));
    }
    { const [q] = surf(MC, [-1, -0.05, -0.45]); p.push(S.ellipsoid(0.06, 0.14, 0.14).at(...q).color(GUT).cut(0.02)); }
    for (let i = 0; i < 5; i++) { const [q, n] = surf(MC, rdir(rnd, [1, 0.5, 1], [0, 0.4, -0.6])); torso.hard.push(spike(q, n, 0.06 + rnd() * 0.06, 0.02, boneC, [0, 1, 0], 0.4).lod(2)); }
    p.push(S.ellipsoid(0.16, 0.06, 0.16).at(0.12, 1.08, -0.2).color(MOSS).bump(0.012, 46, 'fur').pbr(0.95).paint(0.04, 0.01));
  }
  // ---- the belly mouth's lips (rig 'maws'): each half snaps shut on the vertical seam ----
  for (const sx of [1, -1]) {
    const m = N(`maw${sx > 0 ? 'L' : 'R'}`, 'torso', [sx * 0.16, 0.45, 0.4], { rig: 'maws', detail: 1 });
    const arc = [0, 0.25, 0.5, 0.75, 1].map((u) => [sx * (0.035 + Math.sin(u * Math.PI) * 0.11), 0.2 + u * 0.5, 0.46 + Math.sin(u * Math.PI) * 0.035]);
    m.hard.push(H.tube(arc, [0.02, 0.04, 0.046, 0.04, 0.02], 16, 7).color(mix(flesh, crown, 0.3)).pbr(0.22));
    for (let i = 0; i < 7; i++) {
      const u = 0.12 + i * 0.12, q = [sx * (0.03 + Math.sin(u * Math.PI) * 0.1), 0.2 + u * 0.5, 0.47 + Math.sin(u * Math.PI) * 0.02];
      m.hard.push(spike(q, [-sx, (0.5 - u) * 0.6, 0.25], i % 2 ? 0.065 : 0.05, 0.014, tooth, [0, 1, 0], 0.18).lod(i % 3 === 1 ? 1 : 0));
    }
    m.hard.push(...drip([sx * 0.05, 0.2, 0.47], 0.1, 0.01, 0xb8c870, 1));
  }
  // ---- the head: a hooded lump grown from the top of the sack, a wide grin, beady eyes ----
  const HO = [0, 0.98, 0.12];
  const head = N('head', 'torso', HO, { rig: 'head', detail: 0.5 });
  const HC = [0, 1.07, 0.15];
  {
    const p = head.prims;
    p.push(sk(S.ellipsoid(0.27, 0.19, 0.22).at(...HC)));
    p.push(sk(S.ellipsoid(0.24, 0.08, 0.13).at(0, 1.0, 0.25).blend(0.05)));                                    // the upper lip
    p.push(sk(S.capsule([-0.12, 1.16, 0.3], [0.12, 1.16, 0.3], 0.04, 0.04).blend(0.04)));                     // the brow
    for (const sx of [1, -1]) p.push(sk(S.ellipsoid(0.08, 0.07, 0.07).at(sx * 0.19, 1.02, 0.26).blend(0.04)));   // cheeks bunched up in the grin
    const hs = surfaceOf(p.slice());
    p.push(S.ellipsoid(0.2, 0.075, 0.16).at(0, 0.955, 0.3).color(mouth).pbr(0.3).cut(0.014));                  // the grin
    p.push(S.ellipsoid(0.15, 0.04, 0.08).at(0, 0.965, 0.24).color(mouthD).paint(0.02));
    for (const sx of [1, -1]) {
      head.hard.push(eyeAt([sx * 0.085, 1.13, 0.335], [sx * 0.3, 0.1, 1], 0.03, { iris: 0xe8c020, rim: 0x6a4a08, white: 0xd8d0a0, slit: true }));
      p.push(sk(S.torus(0.03, 0.011).rot(90, 0, 0).at(sx * 0.085, 1.13, 0.325)).blend(0.01));
    }
    head.hard.push(eyeAt([0.0, 1.21, 0.3], [0, 0.5, 1], 0.02, { iris: 0xc85a1a, rim: 0x4a2a08, white: 0xd8d0a0, slit: false }));      // a third, smaller
    head.hard.push(H.tube(Array.from({ length: 7 }, (_, i) => { const a = (i / 6 - 0.5) * 2.3; return [Math.sin(a) * 0.19, 0.985, 0.25 + Math.cos(a) * 0.13]; }), 0.016, 20, 6).color(0x8a3a4a).pbr(0.25));
    for (let i = 0; i < 13; i++) { const a = (i / 12 - 0.5) * 2.2; head.hard.push(spike([Math.sin(a) * 0.185, 0.98, 0.25 + Math.cos(a) * 0.125], [0, -1, 0.15], [0.05, 0.035, 0.06, 0.04][i % 4], 0.011, tooth, [Math.sin(a), 0, Math.cos(a)], 0.15).lod(i % 2 ? 1 : 2)); }
    for (let i = 0; i < 7; i++) { const [q, n] = hs(HC, rdir(rnd, [1, 0.6, 0.6], [0, 0.25, -0.2])); head.hard.push(...pock(q, n, 0.012 + rnd() * 0.014, spotC, pitC, 0)); }
  }
  const jaw = N('jaw', 'head', [0, 0.97, 0.14], { rig: 'jaw', detail: 0.5 });
  {
    jaw.prims.push(sk(S.ellipsoid(0.21, 0.07, 0.14).at(0, 0.9, 0.26)));
    jaw.prims.push(S.ellipsoid(0.17, 0.035, 0.11).at(0, 0.94, 0.28).color(mouth).cut(0.01));
    jaw.hard.push(H.tube(Array.from({ length: 7 }, (_, i) => { const a = (i / 6 - 0.5) * 2.2; return [Math.sin(a) * 0.17, 0.93, 0.26 + Math.cos(a) * 0.12]; }), 0.015, 20, 6).color(0x8a3a4a).pbr(0.25));
    for (let i = 0; i < 11; i++) { const a = (i / 10 - 0.5) * 2.0; jaw.hard.push(spike([Math.sin(a) * 0.16, 0.935, 0.26 + Math.cos(a) * 0.115], [0, 1, 0.15], [0.035, 0.05, 0.04][i % 3], 0.01, tooth, [Math.sin(a), 0, Math.cos(a)], 0.15).lod(i % 2 ? 1 : 2)); }
    jaw.hard.push(...drip([0.07, 0.86, 0.36], 0.14, 0.008, 0xb8c870, 1), ...drip([-0.1, 0.87, 0.34], 0.08, 0.007, 0xb8c870, 1));
  }
  // ---- the crown (rig 'tentacles'): purple tube-tentacles, ringed, each ending in an open sucking mouth ----
  const cB = rgb(crown), cT = rgb(tone(crown, 0.02, -0.05, 0.16)), cR = rgb(tone(crown, 0, 0, -0.12));
  for (let i = 0; i < 8; i++) {
    const a0 = (i / 8) * Math.PI * 2 + 0.3, tn = N(`tent${i}`, 'head', [Math.sin(a0) * 0.1, 1.18, 0.08 + Math.cos(a0) * 0.08], { rig: 'tentacles', detail: 1 });
    for (let k = 0; k < 2; k++) {
      const a = a0 + (k ? 0.38 : -0.1), L = 0.3 + rnd() * 0.22, b = [Math.sin(a) * (0.1 + k * 0.04), 1.17 - k * 0.02, 0.08 + Math.cos(a) * (0.08 + k * 0.03)];
      const out = norm3([Math.sin(a), 1.3 - k * 0.35, Math.cos(a) * 0.8 - 0.25]), side = norm3(cross3(out, [0, 1, 0]));
      const pts = [b, add3(b, mul3(out, L * 0.35)), add3(add3(b, mul3(out, L * 0.7)), mul3(side, 0.06 * (rnd() - 0.5))), add3(add3(b, mul3(out, L)), [Math.sin(a) * 0.08, -0.06 - k * 0.04, Math.cos(a) * 0.06])];
      const tip = pts[3], tdir = norm3(sub3(pts[3], pts[2])), r = 0.03 - k * 0.006;
      tn.hard.push(H.tube(pts, [r * 1.15, r, r * 0.95, r * 1.05], 12, 7).color(crown).pbr(0.3)
        .shade((x, y, z) => { const t = clamp(len3(sub3([x, y, z], b)) / L); return Math.sin(t * 40) > 0.6 ? cR : mixRgb(cB, cT, t); }));
      tn.hard.push(orient(H.torus(r * 1.05, r * 0.4, 9, 4).rot(90, 0, 0).color(tone(crown, 0.02, -0.05, 0.2)).pbr(0.3), tip, tdir).lod(1));
      tn.hard.push(orient(H.geo(cached('pit', () => new THREE.CircleGeometry(1, 9).rotateX(-Math.PI / 2))).scale(r * 0.95).color(mouthD).pbr(0.3), add3(tip, mul3(tdir, r * 0.1)), tdir).lod(1));
    }
  }
  // ---- insect legs (legs / shins): a hooked mantis pair raised at the front, two walking pairs under the sack ----
  const LEGS = [
    { J: [0.3, 0.78, 0.16], K: [0.56, 0.64, 0.36], F: [0.5, 0.98, 0.52], hook: true, r: 0.055 },
    { J: [0.4, 0.26, 0.12], K: [0.66, 0.38, 0.26], F: [0.76, 0.0, 0.38], r: 0.05 },
    { J: [0.38, 0.24, -0.18], K: [0.62, 0.36, -0.36], F: [0.72, 0.0, -0.52], r: 0.05 },
  ];
  const chD = tone(chitin, 0, 0, 0.1), claw = 0x14120c;
  LEGS.forEach((L, li) => {
    for (const sx of [1, -1]) {
      const X = sideX(sx), nm = `${li}${sx > 0 ? 'L' : 'R'}`, w = sx > 0 ? 1 : 0.9 + rnd() * 0.15;
      const J = X(L.J), K = X(lerp3(L.J, L.K, w)), F = X(lerp3(L.J, L.F, w));
      const up = N(`leg${nm}`, 'torso', J, { rig: 'legs', detail: 1 });
      const lo = N(`shin${nm}`, `leg${nm}`, K, { rig: 'shins', detail: 1 });
      up.hard.push(H.tube([J, add3(lerp3(J, K, 0.5), [0, 0.04, 0]), K], [L.r * 1.25, L.r * 1.1, L.r * 0.8], 8, 7).color(chitin).pbr(0.28, 0.2));
      up.hard.push(H.sphere(L.r * 0.85, 8).at(...K).color(chD).pbr(0.3, 0.2));
      for (let i = 0; i < 2; i++) up.hard.push(spike(lerp3(J, K, 0.35 + i * 0.3), X([0.2, 1, -0.3]), 0.04, 0.008, claw, [0, 1, 0], 0.2).lod(1));
      const M = add3(lerp3(K, F, 0.5), X([0.05, 0.04, 0]));
      lo.hard.push(H.tube([K, M, F], [L.r * 0.85, L.r * 0.7, L.hook ? L.r * 0.7 : L.r * 0.35], 10, 6).color(chitin).pbr(0.28, 0.2));
      for (let i = 0; i < 3; i++) lo.hard.push(spike(lerp3(K, M, 0.2 + i * 0.3), X([0.3, 0.5, -1]), 0.045, 0.007, claw, [0, 1, 0], 0.2).lod(i ? 1 : 0));
      if (L.hook) {   // a mantis' hooked foreclaw folded back down, toothed on its inner edge
        lo.hard.push(H.sphere(L.r * 0.9, 8).at(...F).color(chD).pbr(0.3, 0.2));
        for (const [d, ln] of [[[-0.3, 0.5, 1], 0.17], [[0.4, 0.7, 0.8], 0.14], [[0, 1, 0.3], 0.12]]) lo.hard.push(spike(F, X(d), ln, 0.022, boneC, [0, -1, 0], 0.55));   // a three-hooked claw raised to grab
        for (let i = 0; i < 3; i++) lo.hard.push(spike(lerp3(K, F, 0.25 + i * 0.22), X([-0.6, 0, 0.8]), 0.04, 0.008, boneC, [0, 1, 0], 0.1).lod(1));
      } else lo.hard.push(spike(F, [0, -1, 0.1], 0.06, 0.012, claw, [0, 0, 1], 0.2).lod(1));
    }
  });
  // ---- the slug tail (rig 'tail'): it drags behind and curls up at the tip ----
  const TP = [[0.12, 0.2, -0.34], [0.3, 0.15, -0.66], [0.52, 0.12, -0.84], [0.74, 0.14, -0.84], [0.86, 0.24, -0.7], [0.84, 0.34, -0.56]];
  const TRd = [0.21, 0.17, 0.13, 0.1, 0.07, 0.03];
  addChain(N, 'tail', 'torso', TP, TRd, sk, { rig: 'tail', detail: 0.3,
    deco: (n, a, b, ra, rb, i, fr) => {
      const m = lerp3(a, b, 0.5);
      n.prims.push(S.ellipsoid(ra * 0.95, ra * 0.4, len3(sub3(b, a)) * 0.6).at(...add3(m, [0, -ra * 0.6, 0])).color(mix(skin, 0xd8c890, 0.5)).paint(0.03));
      if (i < 3) n.hard.push(...pock(add3(m, mul3(fr.dor, ra * 0.98)), fr.dor, 0.02 + rnd() * 0.012, spotC, pitC, 0));
      if (i === 1) n.hard.push(...drip(add3(m, [0, -ra * 0.4, ra * 0.5]), 0.03, 0.008, 0xb8c870, 1));
    } });
  return { kind: 'plague.spawn', attack: 'bite', nodes: finish(N.nodes) };
}

function spawnAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk, dead = c.dead > 0;
  const k = c.moving && !dead ? 1 : 0, g = t * 5.5 + ph;
  // the shamble: a heavy lurch from side to side, the legs scrabbling out of step, the sack sloshing
  const lurch = Math.sin(g * 0.5) * (0.05 + 0.06 * k), heave = Math.sin(t * 1.6 + ph);
  let tx = heave * 0.02 + k * Math.abs(Math.sin(g * 0.5)) * 0.06, ty = Math.sin(t * 0.7 + ph) * 0.08, jaw = 0.06 + 0.06 * Math.max(0, heave), pz = 0, thrash = 0, gape = 0;
  if (a >= 0 && !dead) {                                   // the lunge: the belly mouth gapes, it throws itself forward and snaps, the crown lashing
    thrash = keys(a, [[0, 0], [0.15, 1], [0.85, 1], [1, 0]]);
    gape = keys(a, [[0, 0], [0.3, 1], [0.48, 1], [0.56, 0], [0.7, 0.6], [0.8, 0], [1, 0]]);
    ty = keys(a, [[0, 0], [0.2, 0.3], [0.5, -0.35], [0.75, 0.2], [1, 0]]);
    tx = keys(a, [[0, 0], [0.3, -0.18], [0.52, 0.25], [0.75, 0.05], [1, 0]]);
    jaw = keys(a, [[0, 0.06], [0.3, 0.5], [0.52, 0], [0.7, 0.4], [0.8, 0], [1, 0.06]]);
    pz = keys(a, [[0, 0], [0.3, -0.04], [0.52, 0.16], [0.8, 0.05], [1, 0]]);
  }
  R(rig.torso, tx, ty, lurch);
  R(rig.head, Math.sin(t * 1.3 + ph) * 0.06 - tx * 0.4, Math.sin(t * 0.9 + ph) * 0.12); R(rig.jaw, jaw);
  (rig.maws || []).forEach((m, i) => { const sg = sgn(m, i), sn = gape || Math.max(0, Math.sin(t * 1.7 + ph)) * 0.25; R(m, 0, sg * sn * 0.55, 0); });
  (rig.tentacles || []).forEach((tn, i) => R(tn, Math.sin(t * (1.3 + thrash * 6) + i * 1.7 + ph) * (0.12 + 0.35 * thrash), Math.sin(t * 0.9 + i * 2.3 + ph) * 0.15, Math.sin(t * (1.1 + thrash * 5) + i * 1.3) * (0.14 + 0.3 * thrash)));
  (rig.tail || []).forEach((seg, i) => R(seg, 0, Math.sin(t * (k ? 3.2 : 1.2) + ph - i * 0.7) * (0.08 + 0.05 * i) * (1 + thrash), Math.sin(t * 0.8 + ph - i) * 0.03));
  (rig.legs || []).forEach((l, i) => {
    const sg = i % 2 ? -1 : 1, front = i < 2;
    if (dead) { const f = Math.min(1, c.dead * 2); R(l, 0, 0, sg * 0.7 * f); R(rig.shins[i], 0, 0, sg * 1.3 * f); return; }
    if (front) { R(l, -0.25 * gape + Math.sin(t * 1.4 + i + ph) * 0.06, 0, -sg * (0.1 * gape)); R(rig.shins[i], -0.9 * (gape > 0.5 ? 1 - gape : gape) + thrash * Math.sin(t * 14 + i) * 0.2); return; }
    const gg = g + i * 1.9 + (i * i) * 0.7, sw = Math.sin(gg), lift = Math.max(0, Math.cos(gg));
    R(l, k * sw * 0.3 + thrash * Math.sin(t * 16 + i) * 0.12, 0, -sg * (lift * 0.28 * k + thrash * 0.1)); R(rig.shins[i], 0, 0, sg * lift * 0.25 * k);
  });
  if (rig.torso) { const sq = 1 + heave * 0.025 + thrash * 0.04 * Math.sin(t * 20); rig.torso.scale.set(sq, 2 - sq, sq); }
  if (dead) {                                              // collapses into a spreading heap of meat, legs curled, the crown wilting
    const f = Math.min(1, c.dead * 1.4), e = f * f * (3 - 2 * f);
    if (rig.torso) rig.torso.scale.set(1 + 0.2 * e, 1 - 0.45 * e, 1 + 0.2 * e);
    R(rig.jaw, 0.6 * e); R(rig.head, 0.5 * e);
    (rig.tentacles || []).forEach((tn, i) => R(tn, 0.9 * e * (i % 2 ? 1 : 0.7), 0, (i % 2 ? 1 : -1) * 0.5 * e));
    (rig.maws || []).forEach((m, i) => R(m, 0, sgn(m, i) * 0.5 * e, 0));
    inner.rotation.set(0, 0, 0); inner.position.z = 0;
    inner.position.y = (-0.08 * e - Math.max(0, c.dead - 0.9) * 0.4) * s;
    return;
  }
  inner.rotation.z = 0; inner.rotation.x = 0;
  inner.position.z = pz * s;
  inner.position.y = k * Math.abs(Math.sin(g)) * 0.025 * s;
}

// =====================================================================================
const guard = (fn) => (def, o) => fn(def || {}, o && typeof o === 'object' ? o : {});
const ALL = { rotFly, rotSteedRider, bogHound, poxToad, rotSpawn };
export const bodies = Object.fromEntries(Object.entries(ALL).map(([k, f]) => [k, guard(f)]));
export const animators = { 'plague.fly': rotFlyAnim, 'plague.steed': steedAnim, 'plague.hound': houndAnim, 'plague.toad': poxToadAnim, 'plague.spawn': spawnAnim };
