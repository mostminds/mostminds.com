// Plague beasts of Morbus: its fliers, cavalry and monsters.
//
//   bodies.rotFly(def, o)         corpse-bloated horsefly, ridden                                  'plague.fly'   (flies)
//        o: { body2 (chitin), flesh (bloated belly), wing, armor (heavy plate), eye, heavy, rider, riderHorn, riderAntlers }
//        o.heavy = the armoured bloat-wing: larger, plated in rusted bronze, a horned chanfron; the rider gets antlers.
//   bodies.rotSteedRider(def, o)  swollen mutated warhorse in rusted barding, bog-mud on its hooves  'plague.steed'
//        o: { hide, flesh, armor (rusted barding), cloth (rotten caparison), mud, rider }
//   bodies.bogHound(def, o)       huge affectionate slug-amphibian: frilled collar, grinning maw     'plague.hound'
//        o: { skin, belly, spots, frill }
//   bodies.poxToad(def, o)        house-sized warty toad with a cavernous mouth, ridden             'plague.toad'
//        o: { skin, belly, armor (rusted howdah fittings), rider, riderHorn }
//   bodies.rotSpawn(def, o)       shambling mound of weeping flesh, antler-bone, insect legs, maws  'plague.spawn'
//        o: { skin, flesh, bone, chitin }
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
//   rotFly         body, mhead, mjaw (proboscis), abdomen, wings[2], legs[6], shins[6], vomit (bile stream), halteres
//   rotSteedRider  body, mneck[2], mhead, mjaw, legs[4] (FL FR BL BR), shins[4], hooves[4], tail[]
//   bogHound       torso, head, jaw, legs[2], shins[2], tail[] (the slug body), tentacles[], frill, tongue, stalks[]
//   poxToad        body, mhead, mjaw, throat, tongue, legs[4], shins[4], bells[]
//   rotSpawn       torso, head, jaw, maws[] (snapping side-mouths), legs[6], shins[6], tentacles[]
// Helpers below are copied from chaosbeasts.js (which exports none).
import * as THREE from 'three';
import { S, H, rgb, noise3 } from '../sculpt.js';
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
