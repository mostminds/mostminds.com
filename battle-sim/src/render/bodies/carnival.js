// The Festering Carnival: the travelling plague-fair's own people, hired out as mercenaries (src/data/mercs.js).
//
//   bodies.plagueJester(def, o)   pot-bellied one-eyed jester daemon: a single horn through a two-coloured jester hood
//                                 with two bell-tipped flops, harlequin doublet and ruff, guts slipping from a split under
//                                 the hem, a rusted notched blade in the right fist, a fistful of bells in the left 'carnival.jester'
//   bodies.carnivalImp(def, o)    a gang of 4-5 round grinning imps in party hats and jester caps: one holds a balloon,
//                                 one blows a party horn, one beats a little drum, one shakes a bell-stick  'carnival.imps'
//   bodies.ringmaster(def, o)     bloated bearded ringmaster: a battered top hat with a horn through it, a long stringy
//                                 beard, a tailcoat hanging open over a bare gut, striped trousers and boots, a bone-knobbed
//                                 cane in the left hand, a plaited whip in the right, an imp riding his shoulder 'carnival.ringmaster'
//   bodies.sideshowBrute(def, o)  the strongman: a hulking daemon in a striped singlet and motley breeches, bald and
//                                 one-horned with a waxed handlebar moustache, a great iron dumbbell for a club, a broken
//                                 manacle and chain on the other wrist                                       'carnival.brute'
//   bodies.stiltWalker(def, o)    a gaunt daemon on tall stilts hidden in long striped trousers, braces over a bare
//                                 pot belly, a cone hood with a bell and a horn, long arms, a hooked glaive   'carnival.stilts'
//   bodies.jesterCannon(def, o)   a spiral-striped circus cannon on a painted two-wheeled carriage, a helmeted imp
//                                 sitting in the muzzle, balloons tied to the cheeks, crewed by two imps (a fuse-lighter
//                                 with a torch, a flag-waver). Its shot is the imp: the attack fires him out   'carnival.cannon'
//
// Options (all optional; colours are hex numbers):
//   all            skin, scale (handled by models.js)
//   plagueJester   cloth, cloth2, cloth3 (the motley), blade, bells (false: no bells)
//   carnivalImp    hat (first hat colour), count (4-5), belly
//   ringmaster     coat, hat, trim (gold piping), beard, cloth / cloth2 (trouser stripes), whip (false: a second cane hand)
//   sideshowBrute  cloth (breeches), cloth2 (the other leg), stripe (singlet stripes), chain (false: no manacle chain)
//   stiltWalker    cloth (trouser stripes), cloth2 (hood and braces), wood (stilt pegs, glaive haft)
//   jesterCannon   barrel (stripe colour), wood (carriage paint), trim (gold), skin (the imps)
//
// Authoring convention (chaosbeasts.js / titans.js / plague*.js): one rest-pose space, Y up, facing +Z, feet on y = 0,
// an adult man stands 1.0 tall; every node records the point it pivots about (`o`) and finish() moves its pieces into
// node space. The jester and the ringmaster stand about 1.2 - 1.3 to hood tip / hat; the brute is built at man height
// and broad (the roster scales him up as an ogre); the stilt-walker stands 1.85 to the hood bell; the imps are about a
// fifth of a man; the cannon is 1.0 to the muzzle and 1.3 long.
// Triangle budget (high preset, LOD0): every body <= 30k, falling steeply (level 1 about a third, the far mesh tiny).
// Fine detail (teeth, claws, bells' clappers, flies, rivets) sits on .lod(0) / .lod(1).
//
// Rig keys: the stock ones (torso, head, jaw, legs[2], shins[2], arms[2], forearms[2], weapon) where they exist, plus
//   flops      jester: the two bell-tipped points of the hood (wobble)
//   bells      jester: the bell bunch in the left fist (jingles)
//   flies      jester, ringmaster: a cloud of flies
//   imps       imp gang: one node per imp, pivoting at its base (hop, giggle, lunge, burst)
//   balloons   imp gang / cannon: a balloon on its string, pivoting at the string's foot (bob; float away on death)
//   whip       ringmaster: five lash segments, handle to tip;   tails: the tailcoat's tails;   imp: the shoulder imp
//   chain      brute: the broken chain and its iron ball hanging from the left manacle
//   body       cannon: the carriage;  gun: the barrel (recoil);  shot: the imp in the muzzle (fired on the attack);
//              puff: smoke and confetti at the muzzle (hidden unless firing);  wheels[2];  crew[2] (the gunner imps)
import * as THREE from 'three';
import { S, H, rgb, noise3, distanceField } from '../sculpt.js';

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
const sideX = (sx) => (p) => [p[0] * sx, p[1], p[2]];
const col = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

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
const mixRgb = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

// the carnival palette: sickly skin, red / white / yellow / purple motley, brass bells, rust
const BRASS = 0x7e6a32, GOLD = 0xa8862e, CREAM = 0xc8bb94, RED = 0x9a3426, YEL = 0xc8a032, PURP = 0x5e2864, RUST = 0x6e4428, IRON = 0x3a3430,
  BONE = 0xd8cdb0, MAWD = 0x2a0a08, GUT = 0xb05a5e, LEATHER = 0x3a2616, CLAWC = 0x2a2014;
const BOILS = { boilR: 0x8a3a28, pus: 0xd0c048, raw: 0x8a3a30, pit: 0x2a100c };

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
const orientAll = (list, origin, yDir, zHint) => list.map((q) => orient(q, origin, yDir, zHint));
const geoCache = new Map();
function cached(key, make) { if (!geoCache.has(key)) geoCache.set(key, make()); return geoCache.get(key); }
/** a plain box (12 triangles) */
const slab = (w, h, d) => H.geo(cached('slab', () => new THREE.BoxGeometry(1, 1, 1))).scale(w, h, d);
/** a hard cylinder from a to b: radius ra at a, rb at b */
const rod = (a, b, ra, rb = ra, seg = 8) => { const L = len3(sub3(b, a)); return orient(H.cyl(rb, ra, L, seg).at(0, L / 2, 0), a, sub3(b, a)); };
/** a point on an ellipsoid (centre c, radii r): u = round from the front (+ toward +X), v = -1 (bottom) .. 1 (top) */
function onEll(c, r, u, v, lift = 0) {
  const cv = Math.cos(v * Math.PI / 2), sv = Math.sin(v * Math.PI / 2), d = [Math.sin(u) * cv, sv, Math.cos(u) * cv];
  return { p: [c[0] + r[0] * d[0] * (1 + lift), c[1] + r[1] * d[1] * (1 + lift), c[2] + r[2] * d[2] * (1 + lift)], n: norm3([d[0] / r[0], d[1] / r[1], d[2] / r[2]]) };
}

// ---------- nodes ----------
function finish(nodes) {
  const by = new Map(nodes.map((n) => [n.name, n]));
  return nodes.map((n) => {
    const par = n.parent ? by.get(n.parent) : null;
    const pos = par ? sub3(n.o, par.o) : n.o;
    const prims = flat(n.prims), hard = flat(n.hard);
    if (n.o[0] || n.o[1] || n.o[2]) { for (const p of prims) p.at(-n.o[0], -n.o[1], -n.o[2]); for (const h of hard) h.at(-n.o[0], -n.o[1], -n.o[2]); }
    const out = { name: n.name, pos, prims, hard };
    if (n.parent) out.parent = n.parent;
    if (n.rig) out.rig = n.rig;
    if (n.detail) out.detail = n.detail;
    if (n.minRes) out.minRes = n.minRes;
    return out;
  });
}
function rigOf() {
  const nodes = [];
  const N = (name, parent, o, extra = {}) => { const n = { name, parent, o, prims: [], hard: [], ...extra }; nodes.push(n); return n; };
  N.nodes = nodes;
  return N;
}

// ---------- crisp pieces ----------
function clawGeo(hook, aspect) {
  return cached(`claw${hook}:${aspect}`, () => {
    const g = new THREE.ConeGeometry(aspect, 1, 6, 3);
    g.translate(0, 0.5, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setXYZ(i, p.getX(i), y, p.getZ(i) + hook * y * y); }
    g.computeVertexNormals();
    return g;
  });
}
function claw(len, r, color, hook = 0.3) { return H.geo(clawGeo(hook, Math.max(0.05, Math.round((r / len) * 20) / 20))).scale(len).color(color).pbr(0.32, 0); }
/** claw / tooth / spike from base pointing along dir, hooking toward `toward` */
const spike = (base, dir, len, r, color, toward = [0, 0, 1], hook = 0.3) => orient(claw(len, r, color, hook), base, dir, toward);

/** a horn: a ringed tapering tube up close, a plain core beyond */
function horn(pts, r0, cols, opt = {}) {
  const n = opt.rings ?? 12, radii = [];
  for (let i = 0; i <= n; i++) { const t = i / n, taper = Math.pow(1 - t, 0.8) * 0.94 + 0.06; radii.push(r0 * taper * (1 + 0.12 * (i % 2 ? -1 : 0.6) * (1 - t * 0.75))); }
  const a = rgb(cols[0]), b = rgb(cols[1] ?? cols[0]), c = rgb(cols[2] ?? cols[1] ?? cols[0]);
  const base = pts[0], end = pts[pts.length - 1], L = len3(sub3(end, base)) || 1;
  const shade = (x, y, z) => { const t = clamp(len3(sub3([x, y, z], base)) / L); return t < 0.5 ? mixRgb(a, b, t * 2) : mixRgb(b, c, (t - 0.5) * 2); };
  return [
    H.tube(pts, radii, n * 2, 7).shade(shade).color(cols[1] ?? cols[0]).pbr(0.45, 0).lod(1),
    H.tube(pts, [r0 * 0.88, r0 * 0.6, r0 * 0.3, r0 * 0.06], 5, 5).shade(shade).color(cols[1] ?? cols[0]).pbr(0.45, 0).from(2),
  ];
}
const HORN = [0x3a2a18, 0x8a7450, 0xd0c098];
/** an eyeball looking along +Z */
function eyeball(r, look = {}, seg = 14) {
  const iris = rgb(look.iris ?? 0xd8c040), rim = rgb(look.rim ?? 0x6a4a10), pupil = rgb(look.pupil ?? 0x080606), white = rgb(look.white ?? 0xd8d0a8), vein = rgb(0xa83a2a);
  const pr = look.pupilR ?? 0.24;
  return H.sphere(1, seg).shade((x, y, z) => {
    if (z < 0.2) return white;
    const d = Math.hypot(x, y);
    if (d < pr) return pupil;
    if (d < 0.58) return mixRgb(iris, rim, clamp((d - pr) / (0.58 - pr)) ** 2);
    return noise3(x * 7 + 4, y * 7, z * 7) > 0.64 ? mixRgb(white, vein, 0.7) : white;
  }).color(look.white ?? 0xd8d0a8).pbr(0.1, 0).scale(r);
}
const eyeAt = (p, dir, r, look, seg) => orient(eyeball(r, look, seg).rot(-90, 0, 0), p, dir);
const glowEye = (p, r, color, g = 1.4) => H.sphere(r, 8).at(p[0], p[1], p[2]).color(color).glow(g).pbr(0.3);
/** a hanging bell (open end down) whose top is at p */
function bell(p, r, color = BRASS, clapper = true) {
  const out = [H.lathe([[0.001, r * 1.25], [r * 0.35, r * 1.2], [r * 0.6, r * 0.9], [r * 0.7, r * 0.3], [r, -r * 0.05], [r * 0.92, -r * 0.1], [r * 0.6, r * 0.25], [r * 0.5, r * 0.85], [0.001, r * 1.05]], 9)
    .at(p[0], p[1] - r * 1.25, p[2]).color(color).pbr(0.4, 0.75).shade((x, y, z) => (noise3(x * 3 / r, y * 3 / r, z * 3 / r) > 0.66 ? 0x5a3a1c : null))];
  if (clapper) out.push(H.sphere(r * 0.24, 5).at(p[0], p[1] - r * 1.3, p[2]).color(0x3a2a1a).pbr(0.6, 0.5).lod(0));
  return out;
}
/** chain of links from a to b, a plain rod beyond the close levels */
function chain(a, b, r = 0.014, color = IRON) {
  const L = len3(sub3(b, a)), n = Math.max(2, Math.round(L / (r * 2.4))), out = [];
  for (let i = 0; i < n; i++) out.push(orient(H.torus(r, r * 0.32, 7, 4).scale(0.75, 1.25, 1).rot(0, i % 2 ? 90 : 0, 0), lerp3(a, b, (i + 0.5) / n), sub3(b, a)).color(color).pbr(0.6, 0.6).lod(1));
  out.push(rod(a, b, r * 0.4, r * 0.4, 5).color(color).pbr(0.6, 0.6).from(2));
  return out;
}
/** a drip of fluid hanging from p */
function drip(p, len, color, w = 0.005) {
  return [H.tube([p, add3(p, [0.002, -len * 0.55, 0.002]), add3(p, [0, -len, 0])], [w, w * 0.55, w * 0.9], 6, 5).color(color).pbr(0.08).lod(1),
    H.sphere(w * 1.5, 6).scale(1, 1.3, 1).at(p[0], p[1] - len - w * 0.6, p[2]).color(color).pbr(0.06).lod(1)];
}
/** a weeping boil on a part at p (surface normal n) */
function boil(part, p, n, r, C = BOILS) {
  part.prims.push(S.sphere(r * 1.7).at(...p).color(C.boilR).paint(r * 0.6));
  part.prims.push(S.sphere(r).at(...add3(p, mul3(n, r * 0.3))).color(C.pus).pbr(0.14).blend(r * 0.6));
}
function sore(part, p, r, C = BOILS) {
  part.prims.push(S.sphere(r * 1.5).at(...p).color(C.raw).paint(r * 0.5));
  part.prims.push(S.sphere(r * 0.75).at(...p).color(C.pit).pbr(0.2).cut(r * 0.3));
}
/** a length of gut: a glossy sausage-chain tube */
function gut(pts, r, color) {
  const nseg = Math.max(6, pts.length * 4), radii = [];
  for (let i = 0; i <= nseg; i++) radii.push(r * (i % 2 ? 0.78 : 1.0) * (0.92 + 0.16 * Math.sin(i * 1.7)));
  const c = rgb(color), d = rgb(tone(color, -0.02, 0.05, -0.16));
  const sh = (x, y, z) => mixRgb(c, d, noise3(x * 60, y * 60, z * 60));
  return [H.tube(pts, radii, nseg * 3, 7).shade(sh).color(color).pbr(0.16).lod(1), H.tube(pts, r * 0.9, pts.length * 2, 5).color(color).pbr(0.16).from(2)];
}
/** flies circling a point (close views only) */
function flyCloud(N, parent, center, R, n, rnd, size = 0.008, H0 = 0.3) {
  const f = N('flies', parent, center, { rig: 'flies', detail: 1 });
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2, rr = R * (0.55 + rnd() * 0.5), y = (rnd() - 0.5) * H0;
    const p = [center[0] + Math.cos(a) * rr, center[1] + y, center[2] + Math.sin(a) * rr];
    f.hard.push(H.sphere(size, 4).scale(1, 0.8, 1.5).rot(0, -a / DEG, 0).at(...p).color(0x14160c).pbr(0.3, 0.2).lod(0));
    f.hard.push(H.sheet(size * 3, size * 0.9, 1, 1).rot(-90, 0, 0).rot(0, -a / DEG, 0).at(p[0], p[1] + size * 0.5, p[2]).color(0xb8c0b0).pbr(0.15).lod(0));
  }
  return f;
}
/** stripes round a hard piece's own Y axis: n pairs, a twist per unit height (0 = straight) */
const stripes = (a, b, n, twist = 0) => { const A = rgb(a), B = rgb(b); return (x, y, z) => (Math.sin(Math.atan2(z, x) * n + y * twist) > 0 ? A : B); };

// ---------- limbs ----------
/**
 * A two-bone leg. pts = [hip, knee, ankle, ground] on the +X side; sx mirrors. radii = [hip, knee, ankle].
 * foot: { kind: 'claw' | 'boot', len, w, toes, clawLen, claw, col, spread }
 */
function addLeg(N, nm, parent, sx, pts, radii, sk, opt = {}) {
  const X = sideX(sx), [J, K, A, F] = pts.map(X);
  const up = N(`leg${nm}`, parent, J, { rig: 'legs', detail: opt.detail ?? 0.7, minRes: opt.minRes ?? 24 });
  const lo = N(`shin${nm}`, `leg${nm}`, K, { rig: 'shins', detail: opt.detail ?? 0.7, minRes: opt.minRes ?? 24 });
  const m = opt.muscle ?? 1.1;
  lo.ankle = A; lo.footPt = F;
  up.prims.push(sk(S.capsule(J, K, radii[0], radii[1])));
  up.prims.push(sk(S.ellipsoid(radii[0] * m, radii[0] * m * 1.2, radii[0] * m * 1.15).at(...lerp3(J, K, 0.3)).blend(0.04)));
  up.prims.push(sk(S.sphere(radii[1] * 1.08).at(...K).blend(0.02)));
  lo.prims.push(sk(S.sphere(radii[1] * 1.02).at(...K)));
  lo.prims.push(sk(S.capsule(K, A, radii[1], radii[2]).blend(0.02)));
  lo.prims.push(sk(S.ellipsoid(radii[1] * 0.95, radii[1] * 1.3, radii[1] * 1.05).at(...add3(lerp3(K, A, 0.28), [0, 0, -radii[1] * 0.25])).blend(0.03)));
  const ft = opt.foot ?? {}, fl = ft.len ?? radii[2] * 2.6, fw = ft.w ?? radii[2] * 1.5, fc = ft.col ?? null;
  const skf = (q) => (fc != null ? sk(q).color(fc) : sk(q));
  if (ft.kind === 'boot') {
    lo.prims.push(skf(S.capsule(A, [F[0], fw * 0.7, F[2] + fl * 0.05], radii[2] * 1.1, fw * 0.8).blend(0.02)));
    lo.prims.push(skf(S.ellipsoid(fw, fw * 0.62, fl * 0.55).at(F[0], fw * 0.55, F[2] + fl * 0.25).blend(0.02)));
    lo.prims.push(skf(S.box(fw * 2, fw * 0.3, fl * 1.08, fw * 0.12).at(F[0], fw * 0.14, F[2] + fl * 0.23).blend(0.012)).color(0x1a120c));
  } else {
    lo.prims.push(skf(S.capsule(A, add3(F, [0, fw * 0.55, 0]), radii[2], fw * 0.75).blend(0.02)));
    lo.prims.push(skf(S.ellipsoid(fw, fw * 0.55, fl * 0.5).at(F[0], fw * 0.5, F[2] + fl * 0.3).blend(0.025)));
    const nt = ft.toes ?? 3, cl = ft.clawLen ?? fl * 0.4;
    for (let i = 0; i < nt; i++) {
      const a = (i - (nt - 1) / 2) * (ft.spread ?? 0.42), d = [Math.sin(a), 0, Math.cos(a)];
      const tb = [F[0] + d[0] * fl * 0.5, fw * 0.36, F[2] + fl * 0.3 + d[2] * fl * 0.5];
      lo.prims.push(skf(S.capsule([F[0] + d[0] * fl * 0.1, fw * 0.4, F[2] + fl * 0.25], tb, fw * 0.36, fw * 0.3).blend(0.012)));
      if (cl > 0.002) lo.hard.push(spike(add3(tb, [0, fw * 0.05, fw * 0.1]), [d[0], -0.25, d[2]], cl, cl * 0.26, ft.claw ?? CLAWC, [0, -1, 0], 0.35).lod(1));
    }
  }
  return { up, lo, J, K, A, F };
}
/** upper arm and forearm nodes from shoulder Sp, elbow El, wrist Wr (already sided); radii [shoulder, elbow, wrist] */
function addArm(N, nm, parent, Sp, El, Wr, radii, sk, opt = {}) {
  const up = N(`arm${nm}`, parent, Sp, { rig: 'arms', detail: opt.detail ?? 0.75, minRes: opt.minRes ?? 26 });
  up.prims.push(sk(S.capsule(Sp, El, radii[0], radii[1])), sk(S.sphere(radii[0] * 1.12).at(...Sp).blend(0.03)), sk(S.ellipsoid(radii[0] * 0.95, radii[0] * 1.3, radii[0] * 1.0).at(...lerp3(Sp, El, 0.42)).blend(0.03)));
  const fo = N(`fore${nm}`, `arm${nm}`, El, { rig: 'forearms', detail: opt.detail ?? 0.75, minRes: opt.minRes ?? 26 });
  fo.prims.push(sk(S.sphere(radii[1] * 1.02).at(...El)), sk(S.capsule(El, Wr, radii[1], radii[2]).blend(0.015)), sk(S.ellipsoid(radii[1] * 1.05, radii[1] * 1.25, radii[1] * 1.0).at(...lerp3(El, Wr, 0.3)).blend(0.03)));
  return { up, fo };
}
/** a hand at the wrist Wr closing round a grip at g (fist), or splayed (open) */
function hand(part, Wr, g, r, sk, opt = {}) {
  const d = norm3(sub3(g, Wr)), palm = add3(Wr, mul3(d, r * 0.9));
  part.prims.push(sk(S.ellipsoid(r * 0.95, r * 0.8, r * 1.05).at(...palm).blend(r * 0.4)));
  const side = norm3([d[2] || 0.001, 0, -d[0]]), nf = opt.fingers ?? 4;
  if (opt.open) {
    for (let i = 0; i < nf; i++) {
      const s = (i - (nf - 1) / 2) * 0.55, fd = norm3(add3(d, mul3(side, s)));
      const a = add3(palm, mul3(fd, r * 0.7)), b = add3(a, mul3(norm3(add3(fd, [0, opt.curl ?? 0.25, 0])), r * (opt.long ?? 1.3)));
      part.prims.push(sk(S.capsule(a, b, r * 0.3, r * 0.2).blend(r * 0.2)));
      if (opt.nail) part.hard.push(spike(b, norm3(sub3(b, a)), r * 0.6, r * 0.14, opt.nail, [0, -1, 0], 0.4).lod(1));
    }
  } else {
    for (let i = 0; i < nf; i++) {
      const s = (i - (nf - 1) / 2) * r * 0.52, q = add3(add3(g, mul3(opt.axis ?? [0, 1, 0], s)), mul3(d, r * 0.15));
      part.prims.push(sk(S.sphere(r * 0.36).at(...q).blend(r * 0.22)));
      if (opt.nail) part.hard.push(spike(add3(q, mul3(d, r * 0.25)), add3(mul3(d, -0.3), [0, -0.6, 0]), r * 0.45, r * 0.12, opt.nail, [0, -1, 0], 0.3).lod(1));
    }
    part.prims.push(sk(S.ellipsoid(r * 0.32, r * 0.32, r * 0.55).at(...add3(palm, mul3(side, r * 0.7))).blend(r * 0.25)));
  }
}

// =====================================================================================
//  ROT: every merc is filthy. A pass over the finished rest-pose nodes (before finish()) lays grime, bile and rust-red
//  stains and dark moth-holes onto each body part's own surface (paint only: no geometry, no triangles).
// =====================================================================================
const GRIME = [0x4a3c22, 0x5a5a28, 0x3a2a1a, 0x6a3a26];
function surfaceOf(prims) {
  const df = distanceField(flat(prims)), at = (c, d, t) => df(c[0] + d[0] * t, c[1] + d[1] * t, c[2] + d[2] * t);
  return (c, d) => {
    d = norm3(d);
    let lo = 0, hi = 0.02;
    while (at(c, d, hi) < 0 && hi < 4) { lo = hi; hi *= 1.4; }
    for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (at(c, d, m) < 0) lo = m; else hi = m; }
    return add3(c, mul3(d, hi));
  };
}
const RIGS_DIRTY = { torso: 12, legs: 4, shins: 4, arms: 3, forearms: 2, imps: 3 };
function rotPass(nodes, rnd, k = 1.5, r = 0.026) {
  for (const n of nodes) {
    const cnt = Math.round((RIGS_DIRTY[n.rig] ?? 0) * k), solid = flat(n.prims).filter((q) => q.op === 0);
    if (!cnt || !solid.length) continue;
    const c = [0, 0, 0];
    for (const q of solid) { c[0] += q.m.elements[12] / solid.length; c[1] += q.m.elements[13] / solid.length; c[2] += q.m.elements[14] / solid.length; }
    const surf = surfaceOf(solid);
    for (let i = 0; i < cnt; i++) {
      const q = surf(c, [rnd() * 2 - 1, rnd() * 2 - 1.2, rnd() * 2 - 1]), rr = r * (0.5 + rnd());
      n.prims.push(S.ellipsoid(rr, rr * (1.2 + rnd() * 0.8), rr).at(q[0], q[1] - rr * 0.4, q[2]).color(GRIME[i % GRIME.length]).paint(rr * 0.5));
      if (i % 2 === 0) { const h = surf(c, [rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1]), hr = r * (0.16 + rnd() * 0.12); n.prims.push(S.sphere(hr).at(...h).color(0x1a120c).paint(hr * 0.3, -hr * 0.4)); }
    }
  }
}

// =====================================================================================
//  PLAGUE FORM (the second correction): mercs stoop, their hides go lumpy and tumorous. mPlague(nodes, cfg, rnd) runs on
//  the rest-pose nodes before finish(): skin relief is coarsened, tumours are blended onto the body parts, then the stoop
//  (spine forward from the hips, head back toward level, arms back toward plumb, knees bent, feet put back on the ground).
// =====================================================================================
const _Mt = new THREE.Matrix4(), _Mr = new THREE.Matrix4(), _V = new THREE.Vector3();
function rotX(p, deg) { return new THREE.Matrix4().makeTranslation(p[0], p[1], p[2]).multiply(_Mr.makeRotationX(deg * DEG)).multiply(_Mt.makeTranslation(-p[0], -p[1], -p[2])); }
const xf = (M, p) => { _V.set(p[0], p[1], p[2]).applyMatrix4(M); return [_V.x, _V.y, _V.z]; };
function pieceCentre(q) {
  if (q.geo) { if (!q.geo.boundingSphere) q.geo.computeBoundingSphere(); return xf(q.m, q.geo.boundingSphere.center.toArray()); }
  return xf(q.m, q.type === 2 ? lerp3(q.p.a, q.p.b, 0.5) : [0, 0, 0]);
}
function moveNode(n, M) {
  n.o = xf(M, n.o);
  for (const q of flat(n.prims)) q.m.premultiply(M);
  for (const q of flat(n.hard)) q.m.premultiply(M);
  if (n.ankle) n.ankle = xf(M, n.ankle);
  if (n.footPt) n.footPt = xf(M, n.footPt);
}
function hunch(nodes, P) {
  const by = new Map(nodes.map((n) => [n.name, n])), kids = new Map();
  for (const n of nodes) if (n.parent) { if (!kids.has(n.parent)) kids.set(n.parent, []); kids.get(n.parent).push(n); }
  const sub = (n, out = []) => { out.push(n); for (const k of kids.get(n.name) ?? []) sub(k, out); return out; };
  const moveSub = (n, M) => { for (const m of sub(n)) moveNode(m, M); };
  const torso = by.get('torso'), footRef = nodes.filter((n) => n.footPt).map((n) => n.footPt.slice());
  const kn = P.knee ?? 0;
  if (kn) for (const lg of nodes.filter((n) => n.rig === 'legs' && n.parent === 'root')) {
    moveSub(lg, rotX(lg.o, -kn));
    for (const sh of kids.get(lg.name) ?? []) {
      if (sh.rig !== 'shins') continue;
      const A0 = sh.ankle, pre = flat(sh.prims).concat(flat(sh.hard)).map((q) => [q, pieceCentre(q)[1]]);
      moveSub(sh, rotX(sh.o, 2 * kn));
      if (A0) { const Mf = rotX(sh.ankle, -kn); for (const [q, y] of pre) if (y < A0[1] + 0.03) q.m.premultiply(Mf); sh.footPt = xf(Mf, sh.footPt); }
    }
  }
  if (torso && P.spine) {
    const piv = [0, torso.o[1] - 0.02, torso.o[2]], a = P.spine;
    for (const q of flat(torso.prims).concat(flat(torso.hard))) {
      q.m.premultiply(rotX(piv, a));
      if (q.hang && q.geo) { if (!q.geo.boundingBox) q.geo.computeBoundingBox(); const top = xf(q.m, [0, q.geo.boundingBox.max.y, 0]); q.m.premultiply(rotX(top, -a)); }
    }
    const ups = kids.get('torso') ?? [];
    for (const ch of ups) {
      moveSub(ch, rotX(piv, a));
      const back = ch.rig === 'head' ? (P.headUp ?? 0.7) : ch.rig === 'arms' ? (P.arms ?? 0.85) : (P.keep?.[ch.name] ?? 0);
      if (back) moveSub(ch, rotX(ch.o, -a * back));
    }
    if (P.back) { const M = new THREE.Matrix4().makeTranslation(0, 0, -P.back); for (const n of [torso, ...ups]) moveSub(n, M); }
  }
  const feet = nodes.filter((n) => n.footPt);
  if (feet.length && footRef.length) {
    let dy = 0, dz = 0;
    feet.forEach((n, i) => { dy += n.footPt[1] - footRef[i][1]; dz += n.footPt[2] - footRef[i][2]; });
    const M = new THREE.Matrix4().makeTranslation(0, -dy / feet.length, -dz / feet.length);
    for (const n of nodes) if (n.name !== 'root') moveNode(n, M);
  }
}
/** tumours on a node: blended lumps coloured like the solid prim nearest each one */
function lumpsOn(n, k, r, rnd, opt = {}) {
  const solid = flat(n.prims).filter((q) => q.op === 0 && !q.noLump);
  if (!solid.length || !k) return;
  const c = [0, 0, 0];
  for (const q of solid) { const p = pieceCentre(q); c[0] += p[0] / solid.length; c[1] += p[1] / solid.length; c[2] += p[2] / solid.length; }
  const surf = surfaceOf(solid), cents = solid.map((q) => [q, pieceCentre(q)]);
  for (let i = 0; i < k; i++) {
    const d = norm3([rnd() * 2 - 1, (rnd() * 2 - 1) * (opt.wy ?? 1) + (opt.by ?? 0), (rnd() * 2 - 1) + (opt.bz ?? 0)]), q = surf(c, d);
    if (opt.keep && !opt.keep(q)) continue;
    let best = cents[0], bd = 9; for (const e of cents) { const dd = len3(sub3(e[1], q)); if (dd < bd) { bd = dd; best = e; } }
    const src = best[0], rr = r * (0.55 + rnd() * 0.8), nn = norm3(sub3(q, c));
    const mk = (rad, at) => S.ellipsoid(rad, rad * (0.75 + rnd() * 0.5), rad).at(...at).color(src.col).bump(src.bAmp, src.bFreq, ['noise', 'scales', 'ridges', 'fur', 'rock', 'weave'][src.bKind] ?? 'noise').tint(src.tAmp, src.tFreq).pbr(src.rough, src.metal).blend(rad * 0.55);
    n.prims.push(mk(rr, add3(q, mul3(nn, -rr * 0.3))));
    if (rnd() < 0.5) n.prims.push(mk(rr * 0.45, add3(q, [(rnd() - 0.5) * rr * 2, (rnd() - 0.5) * rr * 2, (rnd() - 0.5) * rr * 2])));
  }
}
const LUMPS = { torso: 7, legs: 2, shins: 1, arms: 2, forearms: 1, head: 3 };
function mPlague(nodes, P, rnd) {
  const skinRgb = P.skin != null ? rgb(P.skin) : null, near = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 0.06;
  for (const n of nodes) {
    if (!LUMPS[n.rig] && !(P.lumpNodes ?? []).includes(n.name)) continue;
    // coarser relief on the hide: rolling lumps instead of fine pores (cloth keeps its weave)
    for (const q of flat(n.prims)) if (q.op === 0 && q.bKind === 0 && q.bAmp > 0 && (!skinRgb || near(q.col, skinRgb))) { q.bAmp = Math.max(q.bAmp * 2.6, 0.0075 * (P.lumpAmp ?? 1)); q.bFreq = Math.min(q.bFreq, 11); }
    lumpsOn(n, Math.round((LUMPS[n.rig] ?? 3) * (P.lumps ?? 1)), (P.lumpR ?? 0.026) * (n.rig === 'torso' ? 1.2 : n.rig === 'head' ? 0.6 : 0.8), rnd, n.rig === 'head' ? { keep: (q) => q[2] < n.o[2] + 0.06 } : {});
  }
  if (P.spine || P.knee) hunch(nodes, P);
}

// =====================================================================================
//  IMPS: small round grinning daemons in party hats, the carnival's rabble (the gang, the shoulder imp, the cannon crew)
// =====================================================================================
/**
 * One imp about its own centre (facing +Z, up +Y), radius r. C: { skin, belly, eye, hat, hat2 }.
 * opt.arms: [left, right] poses 'up' | 'fwd' | 'out' | 'down' | 'mouth'; opt.hat: 'jester' | 'cone' | 'pot' | 'top' | none;
 * opt.tongue, opt.eyes (1 | 2), opt.horns (0 | 1 | 2). Returns { prims, hard, hands: [left, right], foot (the y of the soles) }.
 */
function imp(rnd, r, C, opt = {}) {
  const prims = [], hard = [];
  const sk = (q) => q.color(C.skin).bump(r * 0.05, 3.2 / r, 'noise').tint(0.3, 1.8 / r).pbr(0.5, 0.02);
  const squat = 0.88 + rnd() * 0.1;
  prims.push(sk(S.ellipsoid(r, r * squat, r * 0.96)));
  prims.push(sk(S.ellipsoid(r * 0.8, r * 0.5, r * 0.75).at(0, -r * 0.42, r * 0.12).blend(r * 0.3)));                       // sagging paunch
  prims.push(S.ellipsoid(r * 0.75, r * 0.62 * squat, r * 0.5).at(0, -r * 0.28, r * 0.55).color(C.belly).paint(r * 0.25));     // pale belly
  prims.push(S.sphere(r * 0.08).at(0, -r * 0.38, r * 0.86).color(0x3a2a1a).cut(r * 0.03));
  prims.push(S.torus(r * 0.55, r * 0.035).rot(90, 0, 0).at(0, -r * 0.05, r * 0.25).color(tone(C.skin, 0, 0, -0.12)).paint(r * 0.04, -r * 0.01));
  // the grin, cheek to cheek, a lolling tongue on some
  const grin = 0.68 + rnd() * 0.2, my = r * (0.02 + rnd() * 0.08);
  prims.push(S.ellipsoid(r * grin, r * 0.2, r * 0.42).rot(-6, 0, 0).at(0, my, r * 0.76).color(MAWD).cut(r * 0.08));
  prims.push(S.ellipsoid(r * grin * 1.05, r * 0.27, r * 0.36).rot(-6, 0, 0).at(0, my, r * 0.78).color(0x7a2a24).paint(r * 0.06));
  for (const sx of [1, -1]) prims.push(sk(S.sphere(r * 0.2).at(sx * r * grin * 0.85, my + r * 0.12, r * 0.62).blend(r * 0.1)));
  if (opt.tongue ?? rnd() < 0.6) {
    const tx = (rnd() - 0.5) * r * 0.4, tl = r * (0.35 + rnd() * 0.25);
    prims.push(S.capsule([tx, my - r * 0.05, r * 0.75], [tx * 1.3, my - r * 0.1 - tl * 0.6, r * 0.9 + tl * 0.45], r * 0.13, r * 0.1).color(0xc85a62).pbr(0.2).blend(r * 0.04));
  }
  for (let i = 0; i < 5; i++) { const x = (i / 4 - 0.5) * grin * 1.4 * r; hard.push(spike([x, my + r * 0.16, r * 0.86 - Math.abs(x) * 0.5], [(rnd() - 0.5) * 0.4, -1, 0.25], r * (0.16 + rnd() * 0.08), r * 0.06, 0xe8dcb0, [0, 0, 1], 0.1).lod(1)); }
  for (let i = 0; i < 3; i++) { const x = (i / 2 - 0.5) * grin * 1.0 * r; hard.push(spike([x, my - r * 0.16, r * 0.86 - Math.abs(x) * 0.5], [0, 1, 0.25], r * 0.15, r * 0.055, 0xd8cca0, [0, 0, 1], 0.1).lod(1)); }
  // eyes: one or two, bulging and yellow, under a mischievous brow
  const ne = opt.eyes ?? (rnd() < 0.4 ? 1 : 2);
  for (let i = 0; i < ne; i++) {
    const ex = ne === 1 ? 0 : (i ? -1 : 1) * r * 0.36, ey = r * 0.42, ez = Math.sqrt(Math.max(0, r * r - ex * ex - ey * ey)) * 0.92, er = r * (ne === 1 ? 0.3 : 0.2);
    prims.push(sk(S.sphere(er * 1.25).at(ex, ey, ez - er * 0.25).blend(r * 0.08)));
    prims.push(sk(S.ellipsoid(er * 1.3, er * 0.5, er * 0.8).rot(-20, 0, (ne === 1 ? 0 : i ? 25 : -25)).at(ex, ey + er * 0.9, ez).blend(r * 0.05)).color(tone(C.skin, 0, 0, -0.1)));
    hard.push(eyeball(er, { iris: C.eye ?? 0xd8c040, white: 0xe8e0a8, pupilR: 0.3 }, 10).at(ex, ey, ez + er * 0.12));
  }
  // horns: stubby and curling (a hat may sit between them)
  const nh = opt.horns ?? (rnd() < 0.6 ? 2 : 1);
  for (let i = 0; i < nh; i++) {
    const sx = nh === 1 ? (rnd() < 0.5 ? 1 : -1) : i ? -1 : 1, X = sideX(sx), L = r * (0.38 + rnd() * 0.22), b0 = X([r * 0.55, r * 0.62, r * 0.05]);
    hard.push(...horn([b0, add3(b0, X([L * 0.45, L * 0.45, -L * 0.1])), add3(b0, X([L * 0.75, L * 0.95, -L * 0.15])), add3(b0, X([L * 0.6, L * 1.3, -L * 0.05]))], r * 0.12, HORN, { rings: 5 }));
  }
  // stubby arms in the asked poses, three claws each; stubby feet
  const poses = opt.arms ?? ['down', 'down'], hands = [];
  [1, -1].forEach((sx, k) => {
    const pose = poses[k] ?? 'down', sh = [sx * r * 0.78, -r * 0.05, r * 0.2];
    const hd = { up: [sx * r * 0.95, r * 1.05, r * 0.25], fwd: [sx * r * 0.55, -r * 0.05, r * 1.1], out: [sx * r * 1.4, r * 0.3, r * 0.3], mouth: [sx * r * 0.32, my - r * 0.05, r * 1.08], down: [sx * r * 1.05, -r * 0.45, r * 0.6] }[pose] ?? [sx * r * 1.05, -r * 0.45, r * 0.6];
    prims.push(sk(S.capsule(sh, hd, r * 0.18, r * 0.14).blend(r * 0.1)), sk(S.sphere(r * 0.18).at(...hd).blend(r * 0.05)));
    const fd = norm3(sub3(hd, sh));
    for (let f = 0; f < 3; f++) hard.push(spike(add3(hd, mul3(fd, r * 0.12)), add3(fd, [sx * 0.25 * (f - 1), 0.1 * (f - 1), 0]), r * 0.15, r * 0.045, CLAWC, [0, -1, 0], 0.3).lod(0));
    hands.push(hd);
    prims.push(sk(S.ellipsoid(r * 0.22, r * 0.14, r * 0.3).at(sx * r * 0.42, -r * squat * 0.92, r * 0.3).blend(r * 0.12)));
  });
  // a boil or two
  for (let i = 0; i < 2; i++) {
    const a = rnd() * Math.PI * 2, b = rnd() * 1.0 - 0.3, nn = norm3([Math.cos(b) * Math.sin(a), Math.sin(b), Math.cos(b) * Math.cos(a) * 0.7 - 0.3]);
    prims.push(S.sphere(r * 0.2).at(...mul3(nn, r * 0.95)).color(0x9a4a3a).paint(r * 0.06), S.sphere(r * 0.11).at(...mul3(nn, r * 1.0)).color(0xd0c048).pbr(0.14).blend(r * 0.06));
  }
  // the hat
  const top = r * squat * 0.9, hat = opt.hat, hc = C.hat ?? RED, hc2 = C.hat2 ?? YEL;
  if (hat === 'jester') {
    prims.push(S.ellipsoid(r * 0.72, r * 0.36, r * 0.72).at(0, top * 0.82, -r * 0.05).color(hc).bump(r * 0.01, 3 / r, 'weave').pbr(0.9).blend(r * 0.08));
    for (const sx of [1, -1]) {
      const pts = [[sx * r * 0.35, top * 1.05, -r * 0.05], [sx * r * 0.8, top * 1.45, -r * 0.1], [sx * r * 1.15, top * 1.35, 0], [sx * r * 1.2, top * 1.0, r * 0.08]];
      prims.push(...S.limb(pts, [r * 0.28, r * 0.2, r * 0.13, r * 0.07]).map((q) => q.color(sx > 0 ? hc : hc2).bump(r * 0.01, 3 / r, 'weave').pbr(0.9).blend(r * 0.08)));
      hard.push(...bell(add3(pts[3], [0, -r * 0.05, 0]), r * 0.13, BRASS, false));
    }
  } else if (hat === 'cone') {
    const h = r * (1.2 + rnd() * 0.4);
    hard.push(H.cone(r * 0.42, h, 12).at(0, h / 2, 0).shade(stripes(hc, hc2, 0, 40 / h)).color(hc).pbr(0.85).rot(-10 + rnd() * 20, 0, -12 + rnd() * 24).at(0, top * 0.92, -r * 0.05));
    hard.push(H.sphere(r * 0.15, 7).at(0, h + r * 0.05, 0).rot(-10, 0, 0).at(0, top * 0.92, -r * 0.05).color(CREAM).pbr(0.95).lod(1));
  } else if (hat === 'pot') {
    hard.push(H.lathe([[0.001, r * 0.62], [r * 0.4, r * 0.6], [r * 0.7, r * 0.4], [r * 0.82, r * 0.05], [r * 0.9, 0], [r * 0.9, -r * 0.04], [r * 0.7, 0.0]], 12).at(0, top * 0.55, -r * 0.04)
      .color(0x6a6458).pbr(0.45, 0.7).shade((x, y, z) => (noise3(x * 4 / r, y * 4 / r, z * 4 / r) > 0.58 ? rgb(RUST) : null)));
    hard.push(H.cyl(r * 0.06, r * 0.08, r * 0.3, 6).at(r * 0.75, top * 0.55 + r * 0.05, -r * 0.04).rot(0, 0, -80).color(LEATHER).pbr(0.8).lod(1));
  } else if (hat === 'top') {
    hard.push(H.lathe([[0.001, 0], [r * 0.85, 0], [r * 0.85, r * 0.06], [r * 0.48, r * 0.07], [r * 0.46, r * 0.75], [r * 0.52, r * 0.8], [0.001, r * 0.8]], 12).rot(-8, 0, 14).at(0, top * 0.82, -r * 0.05).color(0x2a2420).pbr(0.85));
    hard.push(H.cyl(r * 0.475, r * 0.47, r * 0.14, 12, true).at(0, r * 0.15, 0).rot(-8, 0, 14).at(0, top * 0.82, -r * 0.05).color(hc).pbr(0.8));
  }
  return { prims, hard, hands, foot: -r * squat * 0.92 - r * 0.14 };
}
/** place an imp's pieces: turn by yaw (deg) / tilt, centre at c */
function placeImp(m, c, yaw = 0, tilt = 0, pitch = 0) {
  const pl = (q) => q.rot(pitch, yaw, tilt).at(c[0], c[1], c[2]);
  return { prims: m.prims.map(pl), hard: m.hard.map(pl) };
}
const turnPt = (p, c, yaw = 0, tilt = 0, pitch = 0) => {
  const v = new THREE.Vector3(...p).applyEuler(new THREE.Euler(pitch * DEG, yaw * DEG, tilt * DEG, 'XYZ'));
  return [v.x + c[0], v.y + c[1], v.z + c[2]];
};
/** a balloon on a string from the hand at h: the balloon floats `len` above */
function balloon(h, len, color, r = 0.075, lean = [0, 0, 0]) {
  const top = add3(h, [lean[0], len, lean[2]]), out = [];
  out.push(H.tube([h, add3(lerp3(h, top, 0.4), [0.01, 0, -0.005]), add3(lerp3(h, top, 0.75), [-0.008, 0, 0.004]), add3(top, [0, -r * 1.1, 0])], 0.0022, 10, 3).color(CREAM).pbr(0.8).lod(1));
  const sh = (x, y, z) => { const lit = clamp(0.5 + 0.5 * (x * 0.4 + y * 0.8 + z * 0.4) / r); return mixRgb(rgb(tone(color, 0, 0, -0.12)), rgb(tone(color, 0, -0.05, 0.12)), lit); };
  out.push(H.sphere(r, 14).scale(0.92, 1.1, 0.92).at(top[0], top[1], top[2]).color(color).pbr(0.25).shade(sh).lod(0));
  out.push(H.sphere(r, 7).scale(0.92, 1.1, 0.92).at(top[0], top[1], top[2]).color(color).pbr(0.25).shade(sh).from(1));
  out.push(H.cone(r * 0.18, r * 0.22, 6).rot(180, 0, 0).at(top[0], top[1] - r * 1.12, top[2]).color(color).pbr(0.3).lod(1));
  return out;
}

// =====================================================================================
//  PLAGUE JESTER: a capering one-eyed jester daemon, one horn through his hood, a notched blade
// =====================================================================================
// rig: torso, head, jaw, legs[2], shins[2], arms[2], forearms[2], weapon, bells, flops[2], flies
function notchedBlade(metal, len = 0.5) {
  const out = [], w = 0.05, y0 = 0.075, y1 = y0 + len, edge = [];
  for (let i = 0; i <= 10; i++) { const t = i / 10; let x = w * (0.6 + 0.4 * Math.sin(t * Math.PI * 0.85)); if (i === 3 || i === 6 || i === 8) x -= 0.017; edge.push([x, y0 + t * len * 0.92]); }
  const outline = [[-0.016, y0], ...edge, [w * 0.5, y1 - 0.012], [0.004, y1], [-0.012, y1 - 0.05], [-0.018, y0 + len * 0.6], [-0.013, y0 + len * 0.56], [-0.019, y0 + len * 0.48]];
  const B = rgb(metal), R1 = rgb(RUST), R2 = rgb(0xa8642e);
  const rust = (x, y, z) => {
    const n = noise3(x * 30 + 3, y * 30, z * 30), m = noise3(x * 95, y * 95 + 3, z * 95);
    let c = B;
    if (n > 0.4) c = mixRgb(B, m > 0.5 ? R2 : R1, clamp((n - 0.4) * 3.5));
    if (x > w * 0.45 && m < 0.55) c = mixRgb(c, rgb(0x9a968a), 0.45);
    return c;
  };
  out.push(H.extrude(outline, 0.012, 0.003).rot(0, -90, 0).shade(rust).color(metal).pbr(0.55, 0.6));
  out.push(H.box(0.12, 0.022, 0.032, 0.006).rot(0, 0, 7).at(0.004, 0.062, 0.006).color(BRASS).pbr(0.5, 0.7));
  out.push(H.cyl(0.014, 0.016, 0.11, 6).color(0x4a3a22).shade((x, y) => (Math.sin(y * 170) > 0.2 ? rgb(RED) : rgb(CREAM))).pbr(0.9));   // a striped grip
  out.push(...bell([0, -0.06, 0], 0.016, BRASS, false));
  return out;
}
function plagueJester(def, o = {}) {
  const skin = col(o.skin, 0x9aa86a), mA = col(o.cloth, 0xb8742a), mB = col(o.cloth2, 0x4a7a3a), mC = col(o.cloth3, PURP), metal = col(o.blade, 0x5e5a52);
  const skinD = tone(skin, 0.03, -0.08, -0.14), bells = o.bells !== false, ruffL = CREAM;
  const rnd = rng(hashStr((def.id || 'jester') + ':jester'));
  const sk = (q) => q.color(skin).bump(0.003, 30, 'noise').tint(0.28, 10).pbr(0.55, 0);
  const cl = (c0) => (q) => q.color(c0).bump(0.002, 60, 'weave').tint(0.16, 14).pbr(0.9);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  // thin legs in harlequin hose (each leg two colours), bare clawed feet, garters with bells
  for (const sx of [1, -1]) {
    const lg = addLeg(N, sx > 0 ? 'L' : 'R', 'root', sx, [[0.085, 0.47, -0.01], [0.115, 0.27, 0.06], [0.1, 0.07, -0.02], [0.1, 0, 0.01]], [0.05, 0.034, 0.026], cl(sx > 0 ? mA : mC),
      { detail: 0.62, minRes: 24, muscle: 1.05, foot: { kind: 'claw', len: 0.1, w: 0.036, toes: 3, clawLen: 0.03, spread: 0.5, col: skin } });
    lg.lo.prims.slice(0, 3).forEach((q) => cl(sx > 0 ? mB : mA)(q));
    lg.lo.prims.push(S.torus(0.036, 0.009).at(sx * 0.11, 0.25, 0.055).color(mC).paint(0.004, 0.006));
    if (bells) lg.lo.hard.push(...bell([sx * 0.14, 0.25, 0.07], 0.012, BRASS, false));
    lg.lo.prims.push(S.box(0.1, 0.06, 0.1).at(sx * 0.1, 0.085, 0).color(skin).paint(0.01));                       // bare ankles
  }
  const torso = N('torso', 'root', [0, 0.47, 0], { rig: 'torso', detail: 0.6 });
  const BC = [0, 0.6, 0.07], BR = [0.15, 0.15, 0.15];
  {
    const p = torso.prims;
    p.push(sk(S.ellipsoid(0.1, 0.07, 0.08).at(0, 0.5, 0)));
    p.push(sk(S.ellipsoid(...BR).at(...BC).blend(0.05)));                                            // pot belly
    p.push(cl(mA)(S.ellipsoid(0.12, 0.12, 0.09).rot(12, 0, 0).at(0, 0.79, 0.0).blend(0.05)));        // doublet
    p.push(cl(mA)(S.ellipsoid(0.1, 0.1, 0.08).at(0, 0.84, -0.06).blend(0.05)));                       // the hunch
    p.push(...S.mirrorX([cl(mA)(S.ellipsoid(0.06, 0.06, 0.06).at(0.125, 0.85, 0.0).blend(0.04))]));
    for (let i = -3; i <= 3; i++) for (let j = 0; j < 4; j++) {                                        // harlequin diamonds
      if ((i + j) % 2) continue;
      p.push(S.box(0.05, 0.05, 0.4).rot(0, 0, 45).at(i * 0.045, 0.72 + j * 0.055, 0).color(j % 2 ? mC : mB).paint(0.004));
    }
    p.push(S.ellipsoid(0.13, 0.11, 0.12).at(0, 0.57, 0.1).color(tone(skin, -0.02, -0.06, 0.08)).paint(0.03));   // the pale gut under the hem
    p.push(S.sphere(0.013).at(0.02, 0.6, 0.215).color(0x3a2a14).cut(0.006));
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; p.push(S.ellipsoid(0.032, 0.022, 0.016).rot(0, -a / DEG, 0).at(Math.sin(a) * 0.12, 0.69, Math.cos(a) * 0.1 + 0.03).color([mA, mB, mC][i % 3]).pbr(0.9).blend(0.008)); }   // hem points
    p.push(S.torus(0.1, 0.011).at(0, 0.51, 0.02).color(LEATHER).pbr(0.85).paint(0.004, 0.009));
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; p.push(S.ellipsoid(0.05, 0.02, 0.04).rot(0, -a / DEG, 0).at(Math.sin(a) * 0.105, 0.895 + (i % 2) * 0.008, Math.cos(a) * 0.09).color(i % 2 ? mA : ruffL).pbr(0.85).blend(0.01)); }   // ruff
    for (let i = 0; i < 7; i++) { const sp = onEll(BC, BR, (rnd() * 2 - 1) * 2.4, rnd() * 0.8 - 0.65); if (Math.abs(sp.p[0] + 0.03) < 0.05 && sp.p[1] < 0.56) continue; if (i % 3) boil(torso, sp.p, sp.n, 0.01 + rnd() * 0.009); else sore(torso, sp.p, 0.012); }
    // the gut split: a raw slit low on the belly, loops of gut slipping out over the hose
    p.push(S.ellipsoid(0.035, 0.065, 0.05).rot(0, 0, -25).at(-0.085, 0.57, 0.17).color(0x8a3a30).paint(0.01, 0.006), S.ellipsoid(0.022, 0.05, 0.05).rot(0, 0, -25).at(-0.085, 0.57, 0.185).color(0x3a1410).cut(0.008));
    for (const [y, i] of [[0.6, 0], [0.565, 1], [0.53, 2]]) p.push(S.torus(0.014, 0.009).rot(70, 0, 25 - i * 25).at(-0.088 + i * 0.006, y, 0.19).color(tone(GUT, 0, -0.05, (i - 1) * 0.05)).pbr(0.16));
  }
  if (bells) for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.55; torso.hard.push(...bell([Math.sin(a) * 0.13, 0.875, Math.cos(a) * 0.11], 0.011, BRASS, false)); }
  torso.hard.push(gut([[-0.1, 0.55, 0.19], [-0.14, 0.51, 0.18], [-0.165, 0.46, 0.13], [-0.15, 0.44, 0.09], [-0.12, 0.47, 0.1]], 0.016, GUT));
  torso.hard.push(...drip([-0.16, 0.45, 0.12], 0.04, 0x8a3a3a, 0.005));
  // the head: a one-eyed daemon face in the round opening of the hood, one horn up through the hood's brow
  const head = N('head', 'torso', [0, 0.9, 0.03], { rig: 'head', detail: 0.9, minRes: 30 });
  {
    const p = head.prims, hd = (c0) => (q) => q.color(c0).bump(0.002, 60, 'weave').tint(0.14, 16).pbr(0.9);
    p.push(sk(S.capsule([0, 0.88, 0.0], [0, 0.94, 0.05], 0.042, 0.04)));
    p.push(sk(S.ellipsoid(0.078, 0.08, 0.08).at(0, 0.995, 0.085)));
    p.push(sk(S.ellipsoid(0.06, 0.045, 0.055).at(0, 0.955, 0.135).blend(0.03)));                               // muzzle and jowls
    p.push(sk(S.ellipsoid(0.062, 0.02, 0.03).at(0, 1.032, 0.15).blend(0.02)).color(skinD));                   // heavy brow
    p.push(S.sphere(0.031).at(0, 1.0, 0.17).color(0x2a1410).cut(0.008));
    p.push(S.torus(0.03, 0.008).rot(90, 0, 0).at(0, 1.0, 0.172).color(0x9a4a3a).paint(0.004, 0.005));
    head.hard.push(eyeAt([0, 1.0, 0.163], [0, 0.05, 1], 0.027, { iris: 0xe0c850, rim: 0x8a3a10, white: 0xd8d0a8, pupilR: 0.2 }, 14));
    p.push(S.ellipsoid(0.008, 0.011, 0.008).at(0, 0.975, 0.19).color(0x1a0a08).cut(0.003));
    p.push(S.ellipsoid(0.05, 0.012, 0.04).at(0, 0.946, 0.168).color(MAWD).cut(0.006));                       // the grin
    for (const sx of [1, -1]) p.push(S.ellipsoid(0.018, 0.009, 0.02).rot(0, 0, sx * -30).at(sx * 0.05, 0.952, 0.152).color(MAWD).cut(0.004));
    for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.3; head.hard.push(spike([Math.sin(a) * 0.044, 0.953, 0.125 + Math.cos(a) * 0.046], [0, -1, 0.1], 0.014, 0.004, 0xd8d0a8, [0, 0, 1], 0.1).lod(1)); }
    // the hood: over the crown and down the back, halved in two colours, a rolled rim round the face
    p.push(hd(mB)(S.ellipsoid(0.095, 0.1, 0.095).at(0, 1.025, 0.03)));
    p.push(hd(mB)(S.ellipsoid(0.1, 0.07, 0.085).at(0, 0.93, -0.01).blend(0.03)));
    p.push(S.box(0.2, 0.32, 0.23).at(-0.1, 1.0, -0.045).color(mA).paint(0.004));
    p.push(S.torus(0.077, 0.013).rot(72, 0, 0).at(0, 0.995, 0.11).color(mC).bump(0.002, 60, 'weave').pbr(0.9).blend(0.006));
    // lappets hanging down to the ruff, bells at their points
    for (const sx of [1, -1]) {
      const lp = [[sx * 0.085, 0.96, 0.08], [sx * 0.1, 0.9, 0.1], [sx * 0.09, 0.85, 0.12]];
      p.push(...S.limb(lp, [0.03, 0.022, 0.012]).map((q) => hd(sx > 0 ? mB : mA)(q).blend(0.01)));
      if (bells) head.hard.push(...bell(add3(lp[2], [0, -0.008, 0]), 0.012, BRASS, false));
    }
    // the horn: one, from the middle of the brow up through the hood, curling back
    head.hard.push(...horn([[0, 1.045, 0.12], [0.004, 1.1, 0.13], [0.01, 1.15, 0.11], [0.02, 1.19, 0.07], [0.035, 1.21, 0.02]], 0.024, HORN, { rings: 12 }));
    p.push(S.torus(0.026, 0.007).rot(70, 0, 0).at(0.002, 1.065, 0.125).color(tone(mB, 0, -0.1, -0.15)).pbr(0.9).blend(0.006));   // the torn cloth round it
    for (let i = 0; i < 3; i++) { const s2 = onEll([0, 0.995, 0.085], [0.078, 0.08, 0.08], (i - 1) * 0.6, -0.4 - rnd() * 0.2); boil(head, s2.p, s2.n, 0.007 + rnd() * 0.004); }
  }
  const jaw = N('jaw', 'head', [0, 0.95, 0.1], { rig: 'jaw', detail: 0.9, minRes: 30 });
  jaw.prims.push(sk(S.ellipsoid(0.05, 0.022, 0.055).at(0, 0.928, 0.13)));
  jaw.prims.push(S.ellipsoid(0.04, 0.008, 0.04).at(0, 0.944, 0.135).color(0x5a1a18).pbr(0.3).blend(0.004));
  for (let i = 0; i < 6; i++) { const a = (i - 2.5) * 0.32; jaw.hard.push(spike([Math.sin(a) * 0.04, 0.938, 0.12 + Math.cos(a) * 0.04], [0, 1, 0.1], 0.012, 0.004, 0xd8d0a8, [0, 0, 1], 0.1).lod(1)); }
  jaw.hard.push(...drip([0.02, 0.92, 0.17], 0.05, 0xc8d090, 0.004));
  // the two bell-tipped points of the hood, flopping out to the sides
  const flops = [[[0.05, 1.09, 0.0], [0.13, 1.16, -0.03], [0.2, 1.13, 0.0], [0.22, 1.05, 0.03]], [[-0.05, 1.09, 0.0], [-0.12, 1.18, -0.05], [-0.19, 1.16, -0.03], [-0.22, 1.08, 0.0]]];
  flops.forEach((pts, i) => {
    const f = N(`flop${i}`, 'head', pts[0], { rig: 'flops', detail: 0.8, minRes: 24 });
    f.prims.push(...S.limb(pts, [0.034, 0.026, 0.017, 0.01]).map((q) => cl(i ? mC : mA)(q).blend(0.01)));
    f.hard.push(...bell(add3(pts[3], [0, -0.008, 0]), 0.017, BRASS));
  });
  // arms in motley sleeves: the blade in the right fist, a bunch of bells shaken in the left
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', X = sideX(sx);
    const Sp = X([0.15, 0.86, 0.02]), El = X([0.205, 0.67, 0.06]), Wr = sx > 0 ? X([0.23, 0.57, 0.2]) : X([0.19, 0.5, 0.15]);
    const { up, fo } = addArm(N, nm, 'torso', Sp, El, Wr, [0.042, 0.032, 0.026], sk, { detail: 0.68, minRes: 24 });
    up.prims.forEach((q) => cl(sx > 0 ? mC : mB)(q));
    fo.prims.slice(0, 2).forEach((q) => cl(sx > 0 ? mA : mC)(q));
    fo.prims.push(S.torus(0.032, 0.012).rot(0, 0, sx * 50).at(...lerp3(El, Wr, 0.62)).color(ruffL).pbr(0.85).blend(0.006));     // frilled cuff
    const g = add3(Wr, [0, -0.035, 0.035]);
    hand(fo, Wr, g, 0.028, sk, { axis: sx > 0 ? [0, 1, 0] : [1, 0, 0], nail: CLAWC });
    if (sx < 0) {
      const wn = N('weapon', `fore${nm}`, g, { rig: 'weapon', detail: 1 });
      wn.hard = notchedBlade(metal).map((q) => orient(q, g, [0, 0.62, 1]));
    } else {
      // a ring of bells on a ribbon, hung from the fist
      const bn = N('bells', `fore${nm}`, g, { rig: 'bells', detail: 1 });
      bn.hard.push(H.torus(0.03, 0.005, 12, 4).rot(90, 0, 0).at(g[0], g[1] - 0.02, g[2]).color(GOLD).pbr(0.4, 0.8));
      for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4; bn.hard.push(...bell([g[0] + Math.cos(a) * 0.03, g[1] - 0.025, g[2] + Math.sin(a) * 0.03], 0.017, i % 2 ? BRASS : GOLD, i < 2)); }
      bn.hard.push(H.sheet(0.02, 0.12, 1, 4, (u, v) => [Math.sin(v * 6) * 0.01, 0, (1 - v) * 0.02]).at(g[0] + 0.01, g[1] - 0.08, g[2] - 0.01).color(mC).pbr(0.9).lod(1));
    }
  }
  flyCloud(N, 'torso', [0, 0.75, 0.05], 0.28, 8, rnd, 0.008, 0.35);
  rotPass(N.nodes, rng(hashStr((def.id || 'jester') + ':grime')));
  mPlague(N.nodes, { skin, spine: 30, knee: 18, headUp: 0.65, back: 0.04 }, rng(hashStr((def.id || 'jester') + ':plague')));
  return { kind: 'carnival.jester', attack: 'swing', nodes: finish(N.nodes) };
}

// =====================================================================================
//  CARNIVAL IMPS: a gang of round imps, each with a toy: a balloon, a party horn, a drum, a bell-stick
// =====================================================================================
// rig: imps (one node per imp), balloons
function carnivalImp(def, o = {}) {
  const rnd = rng(hashStr(`${def.id || 'imps'}:imps:${o.variant || ''}`));
  const n = Math.round(clamp(Number.isFinite(o.count) ? o.count : 4 + Math.floor(rnd() * 2), 3, 5));
  const skin = col(o.skin, 0x8aa04a), hatA = col(o.hat, RED);
  const tints = [skin, mix(skin, 0xb8b88a, 0.35), mix(skin, 0xb08a90, 0.4), tone(skin, 0.03, -0.05, 0.05), mix(skin, 0x8a9ab8, 0.25)];
  const hats = [[hatA, CREAM], [YEL, PURP], [PURP, YEL], [0x3a7a4a, RED], [CREAM, RED]];
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  // the gang: the balloon-holder at the back, the others in a loose ring before him
  const seats = [[0.0, -0.16], [-0.17, 0.02], [0.16, 0.04], [-0.04, 0.17], [0.2, -0.13]];
  const toys = ['balloon', 'horn', 'drum', 'bells', 'balloon2'];
  const hatKind = ['cone', 'jester', 'top', 'jester', 'cone'];
  for (let i = 0; i < n; i++) {
    const toy = toys[i], r = (toy === 'balloon' ? 0.1 : 0.085) + rnd() * 0.02;
    const C = { skin: tone(tints[i % tints.length], (rnd() - 0.5) * 0.04, (rnd() - 0.5) * 0.1, (rnd() - 0.5) * 0.08), belly: col(o.belly, mix(skin, 0xe0d8b0, 0.55)), eye: [0xd8c040, 0xe8a030, 0xc8d050][i % 3], hat: hats[i][0], hat2: hats[i][1] };
    const arms = { balloon: ['up', 'out'], horn: ['mouth', 'mouth'], drum: ['fwd', 'fwd'], bells: ['up', 'down'], balloon2: ['down', 'up'] }[toy];
    const m = imp(rnd, r, C, { arms, hat: hatKind[i], tongue: toy === 'horn' ? false : undefined });
    const H0 = -m.foot, [sx0, sz0] = seats[i], c = [sx0 + (rnd() - 0.5) * 0.03, H0, sz0 + (rnd() - 0.5) * 0.03];
    const yaw = Math.atan2(c[0], Math.max(0.05, c[2] + 0.3)) / DEG * 0.6 + (rnd() - 0.5) * 20, tilt = (rnd() - 0.5) * 10;
    // the toys, built about the imp's centre before it is placed
    if (toy === 'horn') {
      // a party horn: a striped flaring tube from the lips, a curled paper tongue out of the bell
      const L = r * 1.5;
      m.hard.push(H.lathe([[r * 0.06, 0], [r * 0.07, L * 0.6], [r * 0.12, L * 0.85], [r * 0.24, L], [r * 0.22, L * 1.01], [r * 0.1, L * 0.86]], 10).shade(stripes(YEL, RED, 0, 30 / L)).color(YEL).pbr(0.6, 0.2).rot(80, 0, 0).at(0, r * 0.02, r * 0.85));
      m.hard.push(H.tube([[0, r * 0.05, r * 0.9 + L], [0, r * 0.25, r * 1.0 + L], [0, r * 0.3, r * 0.75 + L], [0, r * 0.12, r * 0.7 + L]], r * 0.05, 12, 4).color(CREAM).pbr(0.8).lod(1));
    } else if (toy === 'drum') {
      const dc = [0, -r * 0.4, r * 1.05];
      m.hard.push(H.cyl(r * 0.45, r * 0.45, r * 0.4, 12).rot(90, 0, 0).at(...dc).shade((x, y, z) => (Math.abs(y) > r * 0.15 ? rgb(GOLD) : Math.sin(Math.atan2(z, x) * 6) > 0 ? rgb(RED) : rgb(CREAM))).color(RED).pbr(0.7));
      m.hard.push(H.cyl(r * 0.43, r * 0.43, 0.002, 12).rot(90, 0, 0).at(dc[0], dc[1], dc[2] + r * 0.205).color(0xd8cca8).pbr(0.8));
      for (const sx of [1, -1]) m.hard.push(rod(m.hands[sx > 0 ? 0 : 1], add3(dc, [sx * r * 0.15, r * 0.1, r * 0.3]), r * 0.04, r * 0.035, 5).color(BONE).pbr(0.6), H.sphere(r * 0.07, 6).at(...add3(dc, [sx * r * 0.15, r * 0.1, r * 0.3])).color(CREAM).pbr(0.7).lod(1));
      m.hard.push(H.tube([[r * 0.7, 0, r * 0.4], [0, r * 0.15, r * 0.95], [-r * 0.7, 0, r * 0.4]], r * 0.025, 8, 4).color(LEATHER).pbr(0.8).lod(1));
    } else if (toy === 'bells') {
      const h = m.hands[0], tp = add3(h, [0.0, r * 1.1, r * 0.1]);
      m.hard.push(rod(add3(h, [0, -r * 0.3, 0]), tp, r * 0.05, r * 0.04, 5).color(BONE).pbr(0.6));
      m.hard.push(H.sphere(r * 0.13, 7).at(...tp).color(GOLD).pbr(0.4, 0.8));
      for (let k = 0; k < 3; k++) m.hard.push(...bell(add3(tp, [(k - 1) * r * 0.2, -r * 0.1, 0]), r * 0.13, BRASS, false));
    }
    const pl = placeImp(m, c, yaw, tilt);
    const nd = N(`imp${i}`, 'root', [c[0], 0, c[2]], { rig: 'imps', detail: 0.85, minRes: 24 });
    nd.prims = pl.prims; nd.hard = pl.hard;
    if (toy === 'balloon' || toy === 'balloon2') {
      const h = turnPt(m.hands[toy === 'balloon' ? 0 : 1], c, yaw, tilt);
      const bn = N(`balloon${i}`, 'root', h, { rig: 'balloons', detail: 1 });
      bn.hard.push(...balloon(h, toy === 'balloon' ? 0.36 : 0.28, toy === 'balloon' ? RED : YEL, toy === 'balloon' ? 0.08 : 0.065, [(rnd() - 0.5) * 0.06, 0, -0.03]));
    }
  }
  rotPass(N.nodes, rng(hashStr((def.id || 'imps') + ':grime')));
  return { kind: 'carnival.imps', attack: 'bite', count: n, nodes: finish(N.nodes) };
}

// =====================================================================================
//  RINGMASTER OF ROT: top hat and horn, long beard, tailcoat open on a bare gut, cane and whip, an imp on his shoulder
// =====================================================================================
// rig: torso, head, jaw, legs[2], shins[2], arms[2], forearms[2], weapon (whip handle), whip[5], tails, imp, flies
function ringmaster(def, o = {}) {
  const skin = col(o.skin, 0x8a9a5a), coat = col(o.coat, 0x7a1a24), hatC = col(o.hat, 0x1a1a1a), trim = col(o.trim, GOLD), beardC = col(o.beard, 0x9a9a7a);
  const trA = col(o.cloth, 0x2a2420), trB = col(o.cloth2, 0x8a8274), coatD = tone(coat, 0, -0.05, -0.08), whipOn = o.whip !== false;
  const skinD = tone(skin, 0.03, -0.08, -0.14), skinL = tone(skin, -0.02, -0.04, 0.08);
  const rnd = rng(hashStr((def.id || 'ringmaster') + ':ringmaster'));
  const sk = (q) => q.color(skin).bump(0.003, 28, 'noise').tint(0.28, 10).pbr(0.55, 0);
  const cl = (c0, r = 0.85) => (q) => q.color(c0).bump(0.0015, 60, 'weave').tint(0.12, 14).pbr(r);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  // legs in pin-striped trousers, scuffed boots
  for (const sx of [1, -1]) {
    const lg = addLeg(N, sx > 0 ? 'L' : 'R', 'root', sx, [[0.1, 0.46, -0.01], [0.12, 0.26, 0.04], [0.11, 0.08, -0.02], [0.11, 0, 0.0]], [0.062, 0.045, 0.034], cl(trA),
      { detail: 0.6, minRes: 24, muscle: 1.1, foot: { kind: 'boot', len: 0.13, w: 0.045, col: 0x2a1a12 } });
    for (const part of [lg.up, lg.lo]) for (let k = -2; k <= 2; k++) part.prims.push(S.box(0.006, part === lg.up ? 0.24 : 0.17, 0.3).at(sx * 0.11 + k * 0.024, part === lg.up ? 0.36 : 0.2, 0).color(trB).paint(0.002));
  }
  const torso = N('torso', 'root', [0, 0.46, 0], { rig: 'torso', detail: 0.56 });
  const BC = [0, 0.6, 0.08], BR = [0.185, 0.175, 0.175];
  {
    const p = torso.prims;
    p.push(cl(trA)(S.ellipsoid(0.13, 0.08, 0.1).at(0, 0.49, 0)));
    p.push(sk(S.ellipsoid(...BR).at(...BC).blend(0.05)));                                              // the great bare gut
    p.push(sk(S.ellipsoid(0.15, 0.08, 0.12).at(0, 0.5, 0.11).blend(0.04)));                            // its sag over the belt
    p.push(cl(coat)(S.ellipsoid(0.155, 0.13, 0.115).rot(10, 0, 0).at(0, 0.79, -0.01).blend(0.05)));     // the coat over the chest
    p.push(cl(coat)(S.ellipsoid(0.12, 0.11, 0.1).at(0, 0.83, -0.08).blend(0.05)));
    p.push(...S.mirrorX([cl(coat)(S.ellipsoid(0.075, 0.07, 0.075).at(0.155, 0.86, -0.01).blend(0.04))]));
    p.push(cl(coat)(S.ellipsoid(0.17, 0.09, 0.1).at(0, 0.6, -0.08).blend(0.04)));                      // the coat's waist behind
    // the coat hangs open: bare chest and gut down the front, lapels piped in gold, three buttons a side
    p.push(S.ellipsoid(0.075, 0.18, 0.1).at(0, 0.74, 0.12).color(skin).paint(0.012));
    p.push(S.ellipsoid(0.1, 0.06, 0.06).at(0, 0.75, 0.115).color(skinL).paint(0.02));
    for (const sx of [1, -1]) {
      p.push(S.capsule([sx * 0.06, 0.9, 0.08], [sx * 0.13, 0.66, 0.15], 0.018, 0.014).color(coatD).pbr(0.75).blend(0.01));
      p.push(S.capsule([sx * 0.043, 0.9, 0.095], [sx * 0.112, 0.66, 0.166], 0.005).color(trim).pbr(0.45, 0.6).blend(0.003));
      for (let i = 0; i < 3; i++) torso.hard.push(H.sphere(0.011, 7).at(sx * (0.15 + i * 0.01), 0.82 - i * 0.07, 0.115 - i * 0.004).color(trim).pbr(0.35, 0.85).lod(1));
      p.push(S.capsule([sx * 0.15, 0.62, 0.11], [sx * 0.17, 0.62, -0.06], 0.012).color(coatD).blend(0.01));   // the coat's hem round the hip
    }
    p.push(S.torus(0.115, 0.014).at(0, 0.465, 0.0).color(LEATHER).pbr(0.8).paint(0.004, 0.012));      // belt
    p.push(S.sphere(0.014).at(0.015, 0.6, 0.255).color(0x3a2a14).cut(0.006));
    for (let i = 0; i < 9; i++) { const sp = onEll(BC, BR, (rnd() * 2 - 1) * 1.3, rnd() * 1.0 - 0.6); if (sp.p[1] > 0.68) continue; if (i % 3) boil(torso, sp.p, sp.n, 0.011 + rnd() * 0.01); else sore(torso, sp.p, 0.013); }
    for (let i = 0; i < 5; i++) { const a = -0.9 + i * 0.45; p.push(S.capsule(onEll(BC, BR, a, 0.35).p, onEll(BC, BR, a + 0.1, -0.2).p, 0.003).color(0x5a6a5a).paint(0.003, 0.0015)); }   // veins
  }
  torso.hard.push(H.box(0.05, 0.034, 0.012, 0.004).at(0, 0.465, 0.125).color(trim).pbr(0.4, 0.8));   // buckle
  // a watch chain slung across the gut, a fob watch in a pocket of fat
  {
    const a = onEll(BC, BR, 0.75, 0.15, 0.03).p, m = onEll(BC, BR, 0.05, -0.08, 0.04).p, b = onEll(BC, BR, -0.7, 0.18, 0.03).p;
    torso.hard.push(H.tube([a, m, b], 0.0035, 16, 4).color(trim).pbr(0.35, 0.85).lod(1));
    torso.hard.push(orient(H.cyl(0.022, 0.022, 0.008, 12), b, onEll(BC, BR, -0.7, 0.18).n).color(trim).pbr(0.35, 0.85));
  }
  // the tails of the coat, hanging behind (they swing as he struts)
  const tails = N('tails', 'torso', [0, 0.6, -0.15], { rig: 'tails', detail: 1 });
  for (const sx of [1, -1]) {
    tails.hard.push(H.sheet(0.11, 0.34, 3, 6, (u, v) => [(0.5 - u) * 0.11 * (1 - v) * 0.55 + sx * (1 - v) * 0.012, 0, -(1 - v) * 0.06 - Math.sin(u * Math.PI) * 0.01]).at(sx * 0.06, 0.44, -0.16).color(coat).pbr(0.8)
      .shade((x) => (x * sx > 0.042 ? rgb(trim) : null)));
  }
  // the head: bulbous, a great red nose, small piggy eyes, a long stringy beard, a battered top hat with a horn through it
  const head = N('head', 'torso', [0, 0.9, 0.04], { rig: 'head', detail: 0.9, minRes: 30 });
  {
    const p = head.prims;
    p.push(sk(S.capsule([0, 0.86, 0.0], [0, 0.93, 0.05], 0.06, 0.055)));
    p.push(sk(S.ellipsoid(0.085, 0.085, 0.085).at(0, 0.99, 0.08)));
    p.push(...S.mirrorX([sk(S.ellipsoid(0.045, 0.045, 0.045).at(0.05, 0.945, 0.12).blend(0.03))]));      // jowls
    p.push(sk(S.ellipsoid(0.07, 0.02, 0.035).at(0, 1.03, 0.14).blend(0.02)).color(skinD));
    p.push(S.ellipsoid(0.027, 0.03, 0.03).at(0, 0.985, 0.168).color(0xa85a4a).tint(0.2, 30).pbr(0.35).blend(0.012));   // the nose
    for (const sx of [1, -1]) {
      p.push(S.sphere(0.017).at(sx * 0.033, 1.012, 0.148).color(0x2a1410).cut(0.005));
      head.hard.push(eyeAt([sx * 0.033, 1.012, 0.143], [sx * 0.15, 0, 1], 0.014, { iris: 0xd8b040, white: 0xd8d098, pupilR: 0.26 }, 10));
      p.push(sk(S.ellipsoid(0.012, 0.022, 0.014).rot(0, 0, sx * -50).at(sx * 0.085, 1.0, 0.06).blend(0.012)));     // ears
    }
    p.push(S.ellipsoid(0.045, 0.01, 0.03).at(0, 0.955, 0.15).color(MAWD).cut(0.005));
    // the moustache, waxed into curls, and the long beard down over the gut
    const bd = (q) => q.color(beardC).bump(0.004, 50, 'fur').tint(0.25, 20).pbr(0.95);
    p.push(...S.mirrorX([bd(S.capsule([0.008, 0.967, 0.165], [0.045, 0.962, 0.15], 0.012, 0.008).blend(0.01))]));
    p.push(bd(S.ellipsoid(0.06, 0.035, 0.04).at(0, 0.935, 0.125).blend(0.02)));
    p.push(...S.limb([[0, 0.93, 0.13], [0, 0.87, 0.165], [0.005, 0.79, 0.2], [0.012, 0.7, 0.24], [0.02, 0.64, 0.26]], [0.05, 0.05, 0.04, 0.026, 0.01]).map((q) => bd(q).blend(0.02)));
    for (let i = 0; i < 7; i++) { const x = (i - 3) * 0.012; head.hard.push(H.tube([[x, 0.9, 0.16], [x * 1.3 + 0.004, 0.8, 0.205 + Math.abs(x) * 0.2], [x * 1.1 + 0.01, 0.7 + Math.abs(x) * 1.5, 0.245], [x * 0.8 + 0.02, 0.63 + Math.abs(x) * 2, 0.26]], [0.006, 0.005, 0.003], 10, 4).color(tone(beardC, 0, 0, (i % 3 - 1) * 0.06)).pbr(0.95).lod(1)); }
    for (const sx of [1, -1]) head.hard.push(H.tube([[sx * 0.03, 0.965, 0.165], [sx * 0.065, 0.958, 0.155], [sx * 0.085, 0.975, 0.14], [sx * 0.078, 0.99, 0.135]], [0.007, 0.005, 0.003, 0.002], 10, 5).color(tone(beardC, 0, 0, -0.08)).pbr(0.6));
    for (let i = 0; i < 2; i++) { const sp = onEll([0, 0.99, 0.08], [0.085, 0.085, 0.085], (i ? -1 : 1) * 0.9, 0.1); boil(head, sp.p, sp.n, 0.008); }
    // the top hat: tall, dented, the band in his coat colour with a ticket tucked in; a horn breaks out through the crown
    const hatP = [[0.001, 0], [0.12, 0], [0.125, 0.008], [0.08, 0.014], [0.074, 0.04], [0.078, 0.14], [0.086, 0.21], [0.08, 0.218], [0.001, 0.214]];
    const hatAt = (q) => q.scale(1, 1, 0.9).rot(-6, 0, -8).at(0, 1.045, 0.075);
    head.hard.push(hatAt(H.lathe(hatP, 16)).color(hatC).pbr(0.85).shade((x, y, z) => (noise3(x * 40, y * 40, z * 40) > 0.68 ? rgb(0x3a3430) : null)));
    head.hard.push(hatAt(H.cyl(0.077, 0.075, 0.035, 16, true).at(0, 0.035, 0)).color(coat).pbr(0.8));
    head.hard.push(hatAt(slab(0.035, 0.05, 0.003).rot(0, 0, 12).at(0.03, 0.06, 0.07)).color(CREAM).pbr(0.85).lod(1));
    head.hard.push(...horn([[0.035, 1.17, 0.06], [0.05, 1.27, 0.06], [0.075, 1.32, 0.04], [0.11, 1.35, 0.0], [0.14, 1.34, -0.04]], 0.024, HORN, { rings: 12 }));
    head.hard.push(H.torus(0.026, 0.008, 10, 5).rot(90, 0, 0).at(0.04, 1.255, 0.06).color(0x2a2420).pbr(0.9).lod(1));   // the torn crown round it
  }
  const jaw = N('jaw', 'head', [0, 0.95, 0.1], { rig: 'jaw', detail: 0.9, minRes: 30 });
  jaw.prims.push(sk(S.ellipsoid(0.055, 0.02, 0.05).at(0, 0.932, 0.13)));
  for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.3; jaw.hard.push(spike([Math.sin(a) * 0.038, 0.944, 0.12 + Math.cos(a) * 0.035], [0, 1, 0.1], 0.011, 0.0035, 0xd8d0a8, [0, 0, 1], 0.1).lod(1)); }
  // arms in coat sleeves with gold-piped cuffs: the cane in the left, the whip in the right
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', X = sideX(sx);
    const Sp = X([0.17, 0.86, 0.0]), El = X([0.245, 0.67, 0.04]), Wr = X([0.25, 0.5, 0.15]);
    const { up, fo } = addArm(N, nm, 'torso', Sp, El, Wr, [0.05, 0.038, 0.03], sk, { detail: 0.66, minRes: 24 });
    up.prims.forEach((q) => cl(coat, 0.8)(q));
    fo.prims.slice(0, 2).forEach((q) => cl(coat, 0.8)(q));
    fo.prims.push(S.torus(0.036, 0.012).rot(0, 0, sx * 40).at(...lerp3(El, Wr, 0.7)).color(trim).pbr(0.45, 0.6).blend(0.005));
    fo.prims.push(S.torus(0.03, 0.012).rot(0, 0, sx * 40).at(...lerp3(El, Wr, 0.86)).color(CREAM).pbr(0.85).blend(0.006));   // a filthy lace cuff
    const g = add3(Wr, [0, -0.035, 0.035]);
    hand(fo, Wr, g, 0.03, sk, { axis: sx > 0 ? [0, 1, 0] : [1, 0, 0], nail: CLAWC });
    if (sx > 0 || !whipOn) {
      // the cane: black lacquer, a brass ferrule, a little skull for a knob
      const ft = [g[0] + 0.02, 0.0, g[2] + 0.07];
      fo.hard.push(rod(ft, add3(g, [0, 0.07, 0]), 0.008, 0.01, 7).color(0x1a1412).pbr(0.3, 0.1));
      fo.hard.push(H.cyl(0.01, 0.009, 0.03, 7).at(ft[0], 0.015, ft[2]).color(trim).pbr(0.4, 0.8));
      fo.hard.push(H.sphere(0.024, 9).scale(1, 0.9, 1.1).at(...add3(g, [0, 0.085, 0.004])).color(BONE).pbr(0.5));
      for (const ex of [1, -1]) fo.hard.push(H.sphere(0.007, 5).at(...add3(g, [ex * 0.009, 0.085, 0.028])).color(0x1a0a08).pbr(0.4).lod(1));
    } else {
      const d = norm3([0, -0.25, 1]), H0 = add3(g, mul3(d, 0.16));
      const wn = N('weapon', `fore${nm}`, g, { rig: 'weapon', detail: 1.1 });
      wn.hard.push(orient(H.cyl(0.013, 0.012, 0.2, 8).at(0, 0.06, 0), g, d).color(0x1a1412).pbr(0.4, 0.2));
      wn.hard.push(orient(H.sphere(0.018, 8).at(0, -0.05, 0), g, d).color(trim).pbr(0.4, 0.8));
      for (const y of [0.0, 0.08]) wn.hard.push(orient(H.torus(0.013, 0.004, 9, 4).rot(90, 0, 0).at(0, y, 0), g, d).color(trim).pbr(0.4, 0.7).lod(1));
      const pts = [H0, add3(H0, [-0.01, -0.06, 0.12]), add3(H0, [-0.03, -0.2, 0.17]), add3(H0, [-0.02, -0.33, 0.12]), [H0[0] + 0.03, 0.02, H0[2] + 0.18], [H0[0] + 0.12, 0.01, H0[2] + 0.26]];
      let parent = 'weapon';
      for (let i = 0; i < 5; i++) {
        const ln = N(`lash${i}`, parent, pts[i], { rig: 'whip', detail: 1 });
        const r0 = 0.009 - i * 0.0013, r1 = 0.009 - (i + 1) * 0.0013;
        ln.hard.push(H.tube([pts[i], lerp3(pts[i], pts[i + 1], 0.5), pts[i + 1]], [r0, (r0 + r1) / 2, r1], 8, 5).color(i % 2 ? LEATHER : 0x4a3220).pbr(0.75));
        if (i === 4) ln.hard.push(H.tube([pts[5], add3(pts[5], [0.03, 0.005, 0.02])], 0.002, 3, 3).color(RED).pbr(0.6).lod(1));
        parent = `lash${i}`;
      }
    }
  }
  // the imp on his left shoulder: party hat, one paw on the hat brim, one waving
  {
    const r = 0.068, c = [0.175, 0.945 + r * 0.8, -0.015];
    const m = imp(rnd, r, { skin: mix(skin, 0x8aa04a, 0.5), belly: 0xd8d0a8, eye: 0xe8a030, hat: RED, hat2: CREAM }, { arms: ['out', 'up'], hat: 'cone', horns: 1 });
    const pl = placeImp(m, c, 20, -6);
    const nd = N('imp', 'torso', [c[0], 0.945, c[2]], { rig: 'imp', detail: 0.9, minRes: 24 });
    nd.prims = pl.prims; nd.hard = pl.hard;
  }
  flyCloud(N, 'torso', [0, 0.78, 0.06], 0.3, 8, rnd, 0.008, 0.35);
  rotPass(N.nodes, rng(hashStr((def.id || 'ring') + ':grime')));
  mPlague(N.nodes, { skin, spine: 26, knee: 14, headUp: 0.7, back: 0.035, keep: { tails: 1 } }, rng(hashStr((def.id || 'ring') + ':plague')));
  return { kind: 'carnival.ringmaster', attack: 'swing', nodes: finish(N.nodes) };
}

// =====================================================================================
//  SIDESHOW BRUTE: the strongman in a striped singlet with a great iron dumbbell and a broken manacle
// =====================================================================================
// rig: torso, head, jaw, legs[2], shins[2], arms[2], forearms[2], weapon (the dumbbell), chain
function sideshowBrute(def, o = {}) {
  const skin = col(o.skin, 0x9aa66a), brA = col(o.cloth, PURP), brB = col(o.cloth2, YEL), stripe = col(o.stripe, RED), chainOn = o.chain !== false;
  const skinD = tone(skin, 0.03, -0.08, -0.14), skinL = tone(skin, -0.02, -0.04, 0.08), iron = 0x46423c;
  const rnd = rng(hashStr((def.id || 'brute') + ':brute'));
  const sk = (q) => q.color(skin).bump(0.003, 24, 'noise').tint(0.3, 9).pbr(0.55, 0);
  const cl = (c0) => (q) => q.color(c0).bump(0.002, 50, 'weave').tint(0.14, 14).pbr(0.9);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  // short thick legs in motley breeches (one leg each colour), bare clawed feet
  for (const sx of [1, -1]) {
    const lg = addLeg(N, sx > 0 ? 'L' : 'R', 'root', sx, [[0.11, 0.42, -0.01], [0.14, 0.24, 0.05], [0.13, 0.07, -0.01], [0.13, 0, 0.02]], [0.078, 0.058, 0.044], sk,
      { detail: 0.55, minRes: 22, muscle: 1.15, foot: { kind: 'claw', len: 0.13, w: 0.055, toes: 3, clawLen: 0.035, spread: 0.45 } });
    lg.up.prims.slice(0, 3).forEach((q) => cl(sx > 0 ? brA : brB)(q));
    lg.lo.prims.push(S.box(0.2, 0.06, 0.2).at(sx * 0.14, 0.245, 0.04).color(sx > 0 ? brA : brB).paint(0.008));   // the breeches end at the knee
    lg.lo.prims.push(S.torus(0.058, 0.01).at(sx * 0.14, 0.2, 0.04).color(sx > 0 ? brB : brA).paint(0.004, 0.008));
    const b = onEll([sx * 0.135, 0.15, 0.02], [0.05, 0.07, 0.05], sx * 0.8, 0.1); boil(lg.lo, b.p, b.n, 0.012);
  }
  const torso = N('torso', 'root', [0, 0.42, 0], { rig: 'torso', detail: 0.52 });
  const BC = [0, 0.57, 0.07], BR = [0.2, 0.17, 0.19];
  {
    const p = torso.prims;
    p.push(cl(brA)(S.ellipsoid(0.16, 0.09, 0.12).at(0, 0.46, 0)));
    p.push(S.box(0.4, 0.2, 0.4).at(-0.2, 0.43, 0).color(brB).paint(0.004));                             // motley breeches
    p.push(sk(S.ellipsoid(...BR).at(...BC).blend(0.05)));                                                // the gut
    p.push(cl(CREAM)(S.ellipsoid(0.225, 0.18, 0.16).rot(8, 0, 0).at(0, 0.78, -0.005).blend(0.06)));     // the singlet-clad chest
    p.push(sk(S.ellipsoid(0.15, 0.1, 0.1).at(0, 0.9, -0.07).blend(0.05)));                             // the great traps
    p.push(...S.mirrorX([sk(S.ellipsoid(0.1, 0.095, 0.1).at(0.2, 0.86, -0.01).blend(0.05))]));          // bare shoulders
    for (const sx of [1, -1]) p.push(cl(CREAM)(S.capsule([sx * 0.09, 0.8, 0.13], [sx * 0.11, 0.95, -0.02], 0.028).blend(0.01)));   // singlet straps
    for (const sx of [1, -1]) p.push(cl(CREAM)(S.capsule([sx * 0.11, 0.95, -0.02], [sx * 0.09, 0.8, -0.14], 0.028).blend(0.01)));
    // red stripes round the singlet; it rides up over the gut
    for (let i = 0; i < 6; i++) p.push(S.box(0.36, 0.032, 0.5).at(0, 0.665 + i * 0.058, 0).color(stripe).paint(0.003));
    p.push(S.ellipsoid(0.09, 0.05, 0.1).at(0, 0.93, 0.1).color(skin).paint(0.008));                        // the singlet's scoop neck
    p.push(S.ellipsoid(0.18, 0.1, 0.12).at(0, 0.53, 0.12).color(skinL).paint(0.03));
    p.push(S.sphere(0.016).at(0, 0.55, 0.255).color(0x3a2a14).cut(0.007));
    p.push(S.torus(0.155, 0.018).at(0, 0.46, 0.01).color(LEATHER).pbr(0.8).paint(0.004, 0.016));       // the belt
    for (let i = 0; i < 9; i++) { const sp = onEll(BC, BR, (rnd() * 2 - 1) * 2.2, rnd() * 0.7 - 0.6); if (i % 3) boil(torso, sp.p, sp.n, 0.012 + rnd() * 0.01); else sore(torso, sp.p, 0.014); }
    for (let i = 0; i < 4; i++) { const sp = onEll([0, 0.9, -0.07], [0.15, 0.1, 0.1], (rnd() - 0.5) * 3 + Math.PI, 0.3); boil(torso, sp.p, sp.n, 0.012); }
    // a stitched scar across the gut
    p.push(S.capsule([-0.12, 0.6, 0.2], [0.05, 0.53, 0.25], 0.006).color(0x6a2a24).paint(0.004, -0.002));
  }
  torso.hard.push(H.box(0.07, 0.05, 0.016, 0.006).at(0, 0.46, 0.18).color(BRASS).pbr(0.4, 0.8));
  for (let i = 0; i < 6; i++) torso.hard.push(slab(0.004, 0.022, 0.006).rot(0, 0, 80).at(-0.11 + i * 0.03, 0.6 - i * 0.012, 0.2 + i * 0.008).color(0x1a1008).lod(0));
  // the head: small on that neck, bald, one horn, tiny eyes under a ledge of brow, a waxed handlebar moustache, tusks
  const head = N('head', 'torso', [0, 0.95, 0.05], { rig: 'head', detail: 0.85, minRes: 28 });
  {
    const p = head.prims;
    p.push(sk(S.capsule([0, 0.92, 0.0], [0, 0.97, 0.05], 0.075, 0.065)));
    p.push(sk(S.ellipsoid(0.072, 0.078, 0.075).at(0, 1.02, 0.08)));
    p.push(sk(S.ellipsoid(0.07, 0.045, 0.06).at(0, 0.975, 0.12).blend(0.03)));
    p.push(sk(S.ellipsoid(0.07, 0.022, 0.035).at(0, 1.04, 0.14).blend(0.02)).color(skinD));
    for (const sx of [1, -1]) {
      p.push(S.sphere(0.014).at(sx * 0.028, 1.022, 0.15).color(0x1a0a06).cut(0.005));
      head.hard.push(glowEye([sx * 0.028, 1.022, 0.146], 0.009, 0xd8c040, 0.5));
      p.push(sk(S.ellipsoid(0.012, 0.02, 0.012).rot(0, 0, sx * -40).at(sx * 0.072, 1.01, 0.07).blend(0.012)));
    }
    p.push(sk(S.ellipsoid(0.02, 0.016, 0.018).at(0, 1.0, 0.17).blend(0.01)));
    for (const sx of [1, -1]) p.push(S.sphere(0.005).at(sx * 0.008, 0.993, 0.184).color(0x1a0a06).cut(0.002));
    p.push(S.ellipsoid(0.04, 0.008, 0.02).at(0, 0.968, 0.165).color(MAWD).cut(0.004));
    for (const sx of [1, -1]) head.hard.push(H.tube([[sx * 0.005, 0.984, 0.178], [sx * 0.04, 0.975, 0.17], [sx * 0.075, 0.985, 0.15], [sx * 0.085, 1.005, 0.14], [sx * 0.074, 1.015, 0.142]], [0.009, 0.008, 0.005, 0.003, 0.002], 12, 6).color(0x1a1410).pbr(0.4));
    head.hard.push(...horn([[0.01, 1.08, 0.08], [0.015, 1.13, 0.085], [0.025, 1.17, 0.07], [0.04, 1.19, 0.04]], 0.022, HORN, { rings: 10 }));
    for (let i = 0; i < 3; i++) { const sp = onEll([0, 1.02, 0.08], [0.072, 0.078, 0.075], (rnd() * 2 - 1) * 2.4, rnd() * 0.7); boil(head, sp.p, sp.n, 0.007 + rnd() * 0.004); }
  }
  const jaw = N('jaw', 'head', [0, 0.97, 0.1], { rig: 'jaw', detail: 0.85, minRes: 28 });
  jaw.prims.push(sk(S.ellipsoid(0.062, 0.028, 0.055).at(0, 0.95, 0.12)));
  for (const sx of [1, -1]) jaw.hard.push(spike([sx * 0.04, 0.958, 0.15], [sx * 0.15, 1, 0.1], 0.03, 0.009, BONE, [0, 0, 1], -0.2));
  // huge arms: a dumbbell in the right fist, a manacle and a broken chain on the left wrist
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', X = sideX(sx);
    const Sp = X([0.23, 0.86, 0.0]), El = X([0.31, 0.64, 0.04]), Wr = sx > 0 ? X([0.31, 0.45, 0.12]) : X([0.3, 0.47, 0.15]);
    const { up, fo } = addArm(N, nm, 'torso', Sp, El, Wr, [0.078, 0.062, 0.05], sk, { detail: 0.58, minRes: 22 });
    up.prims.push(sk(S.ellipsoid(0.075, 0.09, 0.08).at(...add3(lerp3(Sp, El, 0.45), [0, 0, 0.03])).blend(0.04)));      // the bicep
    fo.prims.push(sk(S.ellipsoid(0.065, 0.08, 0.065).at(...lerp3(El, Wr, 0.32)).blend(0.04)));
    if (sx > 0) { const b = onEll(lerp3(Sp, El, 0.5), [0.08, 0.1, 0.08], 1.2, 0.1); boil(up, b.p, b.n, 0.013); }
    // a heart tattoo on the right arm
    else up.prims.push(S.ellipsoid(0.03, 0.03, 0.06).at(...add3(lerp3(Sp, El, 0.45), [-0.06, 0, 0.035])).color(0x7a2a30).paint(0.004));
    const g = add3(Wr, [0, -0.05, 0.04]);
    hand(fo, Wr, g, 0.05, sk, { axis: [1, 0, 0], nail: CLAWC });
    fo.prims.push(S.torus(0.055, 0.016).rot(0, 0, sx * 30).at(...lerp3(El, Wr, 0.82)).color(sx > 0 ? iron : LEATHER).pbr(sx > 0 ? 0.5 : 0.8, sx > 0 ? 0.6 : 0).blend(0.006));
    if (sx < 0) {
      // the dumbbell: a black iron bar with a great iron ball each end, a rusty painted weight-number band
      const wn = N('weapon', `fore${nm}`, g, { rig: 'weapon', detail: 1 });
      const ax = [1, 0, 0.1];
      wn.hard.push(rod(add3(g, mul3(ax, -0.16)), add3(g, mul3(ax, 0.16)), 0.018, 0.018, 9).color(iron).pbr(0.45, 0.6));
      for (const e of [-1, 1]) {
        const c = add3(g, mul3(ax, e * 0.2));
        wn.hard.push(H.sphere(0.1, 16).at(...c).color(iron).pbr(0.75, 0.45).shade((x, y, z) => { const n = noise3(x * 30, y * 30, z * 30), m = noise3(x * 90, y * 90, z * 90); return Math.abs(x) < 0.02 && Math.abs(y) < 0.1 ? rgb(stripe) : n > 0.45 ? rgb(m > 0.5 ? 0x7a4426 : 0x4a2a1a) : m > 0.8 ? rgb(0x5a6a3a) : null; }));
        wn.hard.push(rod(add3(g, mul3(ax, e * 0.1)), add3(g, mul3(ax, e * 0.12)), 0.03, 0.03, 9).color(BRASS).pbr(0.4, 0.75).lod(1));
      }
    } else if (chainOn) {
      const c0 = lerp3(El, Wr, 0.82);
      const ch = N('chain', `fore${nm}`, add3(c0, [0, -0.04, 0]), { rig: 'chain', detail: 1 });
      const end = add3(c0, [0.02, -0.3, 0.05]);
      ch.hard.push(...chain(add3(c0, [0, -0.04, 0]), end, 0.013, iron));
      ch.hard.push(H.sphere(0.05, 12).at(end[0], end[1] - 0.05, end[2]).color(iron).pbr(0.55, 0.5).shade((x, y, z) => (noise3(x * 40, y * 40, z * 40) > 0.6 ? rgb(RUST) : null)));
      for (let i = 0; i < 6; i++) { const a = i * 1.05; ch.hard.push(spike([end[0] + Math.cos(a) * 0.045, end[1] - 0.05 + (i % 2 ? 0.02 : -0.02), end[2] + Math.sin(a) * 0.045], [Math.cos(a), i % 2 ? 0.3 : -0.3, Math.sin(a)], 0.03, 0.01, iron, [0, 1, 0], 0).lod(1)); }
    }
  }
  rotPass(N.nodes, rng(hashStr((def.id || 'brute') + ':grime')));
  mPlague(N.nodes, { skin, spine: 28, knee: 16, headUp: 0.6, back: 0.04, lumps: 1.4, lumpR: 0.034 }, rng(hashStr((def.id || 'brute') + ':plague')));
  return { kind: 'carnival.brute', attack: 'slam', nodes: finish(N.nodes) };
}

// =====================================================================================
//  STILT-WALKER: a gaunt daemon on tall stilts in long striped trousers, a cone hood, long arms, a hooked glaive
// =====================================================================================
// rig: torso, head, jaw, legs[2], shins[2] (thigh and stilt), arms[2], forearms[2], weapon
function stiltWalker(def, o = {}) {
  const skin = col(o.skin, 0x8a9a5a), trA = col(o.cloth, 0x3a6a8a), hoodC = col(o.cloth2, YEL), wood = col(o.wood, 0x5a4228), metal = 0x6a6660;
  const skinD = tone(skin, 0.03, -0.08, -0.14), trB = CREAM;
  const rnd = rng(hashStr((def.id || 'stilts') + ':stilts'));
  const sk = (q) => q.color(skin).bump(0.0026, 30, 'noise').tint(0.3, 10).pbr(0.55, 0);
  const cl = (c0) => (q) => q.color(c0).bump(0.002, 60, 'weave').tint(0.14, 14).pbr(0.9);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const HIP = 1.1;
  // the stilts: thigh and long shin in baggy striped trousers, patched; a wooden peg with an iron shoe below the cuff
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', X = sideX(sx);
    const J = X([0.075, HIP, -0.005]), K = X([0.085, 0.62, 0.035]), A = X([0.085, 0.2, 0.0]), F = X([0.085, 0.0, 0.0]);
    const up = N(`leg${nm}`, 'root', J, { rig: 'legs', detail: 0.8, minRes: 20 });
    const lo = N(`shin${nm}`, `leg${nm}`, K, { rig: 'shins', detail: 0.8, minRes: 20 });
    const st = stripes(trA, trB, 4, 0);
    up.hard.push(rod(J, K, 0.068, 0.05, 16).shade(st).color(trA).pbr(0.9));
    up.hard.push(H.sphere(0.068, 12).at(...J).shade(st).color(trA).pbr(0.9));
    up.hard.push(H.sphere(0.056, 12).at(...K).shade(st).color(trA).pbr(0.9));
    lo.hard.push(rod(K, A, 0.05, 0.058, 16).shade(st).color(trA).pbr(0.9));
    lo.hard.push(orient(H.lathe([[0.058, 0], [0.068, 0.012], [0.07, 0.03], [0.03, 0.03]], 16), A, [0, -1, 0]).color(trA).pbr(0.9));                // the flared cuff
    lo.hard.push(rod(add3(A, [0, 0.03, 0]), F, 0.026, 0.02, 8).color(wood).pbr(0.85).shade((x, y, z) => (noise3(x * 90, y * 20, z * 90) > 0.6 ? rgb(tone(wood, 0, 0, -0.1)) : null)));
    lo.hard.push(H.cyl(0.026, 0.03, 0.03, 8).at(F[0], 0.015, F[2]).color(metal).pbr(0.5, 0.6));
    lo.hard.push(H.box(0.06, 0.07, 0.003, 0.002).rot(0, sx * 12, sx * 8).at(...add3(lerp3(K, A, 0.4), [sx * 0.02, 0, 0.055])).color(sx > 0 ? hoodC : PURP).pbr(0.9).lod(1));   // a patch
    for (const y of [0.08, 0.14]) lo.hard.push(H.torus(0.026, 0.004, 8, 4).rot(90, 0, 0).at(F[0], y, F[2]).color(LEATHER).pbr(0.8).lod(1));
  }
  // the gaunt daemon: trouser waist, a bare pot belly held up with braces, a rack of ribs, a high bony hunch
  const torso = N('torso', 'root', [0, HIP, 0], { rig: 'torso', detail: 0.68 });
  const BC = [0, 1.22, 0.05], BR = [0.1, 0.1, 0.1];
  {
    const p = torso.prims;
    p.push(cl(trA)(S.ellipsoid(0.15, 0.085, 0.105).at(0, 1.11, 0)));
    for (let k = -3; k <= 3; k++) p.push(S.box(0.016, 0.2, 0.3).at(k * 0.035, 1.1, 0).color(trB).paint(0.002));
    p.push(sk(S.ellipsoid(...BR).at(...BC).blend(0.04)));
    p.push(sk(S.ellipsoid(0.1, 0.09, 0.075).rot(15, 0, 0).at(0, 1.36, -0.015).blend(0.045)));
    p.push(sk(S.ellipsoid(0.14, 0.04, 0.06).rot(14, 0, 0).at(0, 1.43, -0.035).blend(0.035)));
    p.push(sk(S.ellipsoid(0.085, 0.06, 0.06).at(0, 1.44, -0.075).blend(0.05)));
    for (const sx of [1, -1]) {
      for (let i = 0; i < 4; i++) p.push(S.capsule([sx * 0.025, 1.4 - i * 0.03, 0.065 - i * 0.004], [sx * 0.095, 1.375 - i * 0.034, 0.03 - i * 0.004], 0.007).color(tone(skin, 0, -0.04, 0.05)).paint(0.004, 0.003));
      p.push(cl(hoodC)(S.capsule([sx * 0.06, 1.15, 0.1], [sx * 0.08, 1.44, 0.03], 0.012).blend(0.006)));          // braces
      p.push(cl(hoodC)(S.capsule([sx * 0.08, 1.44, 0.03], [sx * 0.04, 1.15, -0.09], 0.012).blend(0.006)));
    }
    p.push(S.ellipsoid(0.09, 0.08, 0.06).at(0, 1.2, 0.1).color(tone(skin, -0.02, -0.06, 0.08)).paint(0.03));
    for (let i = 0; i < 6; i++) { const sp = onEll(BC, BR, (rnd() * 2 - 1) * 2.4, rnd() * 0.9 - 0.3); if (i % 3) boil(torso, sp.p, sp.n, 0.008 + rnd() * 0.007); else sore(torso, sp.p, 0.01); }
  }
  for (const sx of [1, -1]) torso.hard.push(H.sphere(0.009, 6).at(sx * 0.06, 1.15, 0.105).color(BRASS).pbr(0.4, 0.8).lod(1));
  // the head: long and leering, a hooked nose, a wide grin, a tall cone hood with a bell, one horn through the hood
  const head = N('head', 'torso', [0, 1.46, 0.02], { rig: 'head', detail: 0.95, minRes: 30 });
  {
    const p = head.prims;
    p.push(sk(S.capsule([0, 1.43, -0.02], [0, 1.5, 0.04], 0.028, 0.028)));
    p.push(sk(S.ellipsoid(0.058, 0.07, 0.065).rot(-10, 0, 0).at(0, 1.55, 0.07)));
    p.push(sk(S.ellipsoid(0.048, 0.04, 0.05).at(0, 1.51, 0.1).blend(0.03)));
    p.push(sk(S.capsule([0, 1.56, 0.13], [0, 1.52, 0.17], 0.014, 0.008).blend(0.012)));                     // the hooked nose
    for (const sx of [1, -1]) {
      p.push(S.sphere(0.013).at(sx * 0.024, 1.575, 0.12).color(0x1a0a06).cut(0.004));
      head.hard.push(eyeAt([sx * 0.024, 1.575, 0.116], [sx * 0.15, 0, 1], 0.011, { iris: 0xe8c040, white: 0xd8d098, pupilR: 0.3 }, 10));
    }
    p.push(sk(S.ellipsoid(0.05, 0.016, 0.026).at(0, 1.59, 0.115).blend(0.015)).color(skinD));
    p.push(S.ellipsoid(0.046, 0.012, 0.03).rot(0, 0, 0).at(0, 1.5, 0.13).color(MAWD).cut(0.005));
    for (let i = 0; i < 6; i++) { const a = (i - 2.5) * 0.3; head.hard.push(spike([Math.sin(a) * 0.04, 1.507, 0.105 + Math.cos(a) * 0.035], [0, -1, 0.1], 0.011, 0.0035, 0xd8d0a8, [0, 0, 1], 0.1).lod(1)); }
    // the cone hood, flopping back, a bell at its point; one horn through its brow
    const hd = (c0) => (q) => q.color(c0).bump(0.002, 60, 'weave').tint(0.14, 16).pbr(0.9);
    p.push(hd(hoodC)(S.ellipsoid(0.07, 0.075, 0.072).at(0, 1.58, 0.04)));
    p.push(hd(hoodC)(S.ellipsoid(0.075, 0.06, 0.07).at(0, 1.5, -0.0).blend(0.03)));
    const cone = [[0, 1.62, 0.03], [0, 1.72, 0.0], [0.01, 1.8, -0.05], [0.025, 1.84, -0.12], [0.03, 1.82, -0.18]];
    p.push(...S.limb(cone, [0.06, 0.042, 0.026, 0.015, 0.008]).map((q, i) => hd(i % 2 ? PURP : hoodC)(q).blend(0.012)));
    p.push(S.torus(0.058, 0.011).rot(65, 0, 0).at(0, 1.55, 0.1).color(PURP).pbr(0.9).blend(0.006));
    head.hard.push(...bell(add3(cone[4], [0, -0.008, 0]), 0.016, BRASS));
    head.hard.push(...horn([[-0.025, 1.6, 0.1], [-0.035, 1.65, 0.11], [-0.05, 1.69, 0.09], [-0.07, 1.71, 0.05]], 0.016, HORN, { rings: 8 }));
  }
  const jaw = N('jaw', 'head', [0, 1.505, 0.09], { rig: 'jaw', detail: 0.95, minRes: 30 });
  jaw.prims.push(sk(S.ellipsoid(0.04, 0.02, 0.045).at(0, 1.48, 0.115)));
  for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.32; jaw.hard.push(spike([Math.sin(a) * 0.034, 1.49, 0.11 + Math.cos(a) * 0.03], [0, 1, 0.1], 0.01, 0.0032, 0xd8d0a8, [0, 0, 1], 0.1).lod(1)); }
  // long, thin arms reaching to the knees; the glaive in the right
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', X = sideX(sx);
    const Sp = X([0.13, 1.42, -0.01]), El = X([0.2, 1.18, 0.0]), Wr = sx > 0 ? X([0.25, 0.97, 0.06]) : X([0.19, 1.0, 0.15]);
    const { up, fo } = addArm(N, nm, 'torso', Sp, El, Wr, [0.03, 0.024, 0.02], sk, { detail: 0.8, minRes: 24 });
    up.prims.push(S.sphere(0.03).at(...add3(Sp, [sx * 0.01, 0.01, 0])).color(skinD).blend(0.015));
    up.prims.push(S.torus(0.032, 0.008).rot(0, 0, sx * 40).at(...lerp3(Sp, El, 0.15)).color(hoodC).paint(0.004, 0.006));
    const g = add3(Wr, [0, -0.025, 0.025]);
    if (sx < 0) {
      hand(fo, Wr, g, 0.022, sk, { axis: [0, 1, 0.3], nail: CLAWC });
      const wn = N('weapon', `fore${nm}`, g, { rig: 'weapon', detail: 1 });
      const d = norm3([0, 1, 0.3]), lo = add3(g, mul3(d, -0.32)), tp = add3(g, mul3(d, 0.72));
      wn.hard.push(rod(lo, tp, 0.012, 0.011, 7).color(wood).pbr(0.85));
      for (const f of [0.0, 0.62]) wn.hard.push(rod(lerp3(lo, tp, f), lerp3(lo, tp, f + 0.03), 0.015, 0.015, 7).shade(stripes(RED, CREAM, 3, 0)).color(RED).pbr(0.7).lod(1));
      // the hooked blade: a long crescent with a back-hook
      const out = [[0, 0], [0.03, 0.04], [0.06, 0.12], [0.07, 0.2], [0.05, 0.27], [0.01, 0.3], [0.025, 0.24], [0.03, 0.16], [0.012, 0.09], [-0.015, 0.06], [-0.07, 0.07], [-0.05, 0.03], [-0.02, 0.0]];
      wn.hard.push(orient(H.extrude(out, 0.008, 0.002).rot(0, -90, 0), add3(tp, mul3(d, -0.04)), d).color(metal).pbr(0.5, 0.65)
        .shade((x, y, z) => { const n = noise3(x * 40, y * 40, z * 40); return n > 0.58 ? rgb(RUST) : null; }));
      wn.hard.push(H.cone(0.012, 0.05, 6).at(0, 0.025, 0).rot(180, 0, 0).at(...lo).color(metal).pbr(0.5, 0.6).lod(1));
      wn.hard.push(H.sheet(0.04, 0.1, 1, 4, (u, v) => [Math.sin(v * 5) * 0.01, 0, (1 - v) * 0.02]).at(...add3(lerp3(lo, tp, 0.7), [0.02, -0.05, 0])).color(PURP).pbr(0.9).lod(1));   // a streamer
    } else hand(fo, Wr, g, 0.022, sk, { open: true, curl: -0.3, long: 1.6, nail: CLAWC });
  }
  rotPass(N.nodes, rng(hashStr((def.id || 'stilts') + ':grime')));
  mPlague(N.nodes, { skin, spine: 34, knee: 0, headUp: 0.7, arms: 0.9, lumpR: 0.02 }, rng(hashStr((def.id || 'stilts') + ':plague')));
  return { kind: 'carnival.stilts', attack: 'swing', nodes: finish(N.nodes) };
}

// =====================================================================================
//  JESTER CANNON: a striped circus cannon on a painted carriage, an imp in the muzzle, two imp gunners
// =====================================================================================
// rig: body (carriage), wheels[2], gun (barrel), shot (the imp in the muzzle), puff, balloons, crew[2]
function jesterCannon(def, o = {}) {
  const stripe = col(o.barrel, RED), wood = col(o.wood, PURP), trim = col(o.trim, GOLD), skin = col(o.skin, 0x8aa04a);
  const woodD = tone(wood, 0, -0.05, -0.08), iron = 0x3a3430;
  const rnd = rng(hashStr((def.id || 'cannon') + ':cannon'));
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const AX = 0.24, TR = [0, 0.4, 0.02], ELEV = 32, D = [0, Math.sin(ELEV * DEG), Math.cos(ELEV * DEG)];
  const paint = (c) => (x, y, z) => (noise3(x * 30, y * 30, z * 30) > 0.68 ? rgb(tone(c, 0, -0.1, -0.12)) : null);
  // ---------- the carriage ----------
  const fr = N('carriage', 'root', [0, 0, 0], { rig: 'body', detail: 1 });
  {
    const h = fr.hard;
    for (const sx of [1, -1]) {
      // a cheek: a cut-out side plate from the axle up to the trunnion, gold-edged
      const out = [[-0.22, -0.02], [0.18, -0.02], [0.2, 0.12], [0.1, 0.2], [0.05, 0.27], [-0.04, 0.24], [-0.12, 0.12], [-0.22, 0.06]];
      h.push(H.extrude(out, 0.035, 0.006).rot(0, 90, 0).at(sx * 0.13, AX - 0.04, 0).color(wood).pbr(0.7).shade(paint(wood)).lod(0));
      h.push(H.extrude(out, 0.035, 0).rot(0, 90, 0).at(sx * 0.13, AX - 0.04, 0).color(wood).pbr(0.7).from(1));
      h.push(H.tube([[sx * 0.15, AX - 0.04, 0.2], [sx * 0.15, AX + 0.08, 0.2], [sx * 0.15, AX + 0.16, 0.1], [sx * 0.15, AX + 0.22, 0.05]], 0.006, 12, 4).color(trim).pbr(0.4, 0.8).lod(1));
      h.push(H.cyl(0.04, 0.04, 0.02, 10).rot(0, 0, 90).at(sx * 0.155, TR[1], TR[2]).color(iron).pbr(0.5, 0.6));       // trunnion cap
      for (let i = 0; i < 3; i++) h.push(H.sphere(0.008, 5).at(sx * 0.152, AX + 0.02 + i * 0.05, -0.12 + i * 0.07).color(trim).pbr(0.4, 0.8).lod(1));
      // a star painted on the cheek
      h.push(H.extrude(Array.from({ length: 10 }, (_, k) => { const a = (k / 10) * Math.PI * 2, rr = k % 2 ? 0.018 : 0.04; return [Math.sin(a) * rr, Math.cos(a) * rr]; }), 0.002, 0).rot(0, sx * 90, 0).at(sx * 0.15, AX + 0.06, -0.08).color(YEL).pbr(0.6).lod(1));
    }
    h.push(H.cyl(0.03, 0.03, 0.62, 10).rot(0, 0, 90).at(0, AX, 0).color(iron).pbr(0.5, 0.6));                        // the axle
    // the trail: a beam from between the cheeks back to the ground, an iron spade and a ring
    h.push(rod([0, AX - 0.02, -0.15], [0, 0.04, -0.72], 0.045, 0.04, 8).color(woodD).pbr(0.7).shade(paint(woodD)));
    h.push(H.box(0.16, 0.06, 0.08, 0.008).at(0, AX - 0.02, -0.12).color(wood).pbr(0.7));
    h.push(H.box(0.12, 0.08, 0.03, 0.006).rot(30, 0, 0).at(0, 0.03, -0.75).color(iron).pbr(0.5, 0.6));
    h.push(H.torus(0.03, 0.007, 10, 4).rot(0, 90, 0).at(0, 0.08, -0.68).color(iron).pbr(0.5, 0.6).lod(1));
    for (const z of [-0.3, -0.5]) h.push(H.torus(0.047, 0.008, 12, 4).rot(-75, 0, 0).at(0, lerp(AX - 0.02, 0.04, (z + 0.15) / -0.57), z).color(trim).pbr(0.4, 0.8).lod(1));
    // a tasselled bell and a sign-board on the trail
    h.push(...bell([0.0, 0.17, -0.42], 0.022, BRASS).map((q) => q.lod(1)));
    h.push(H.box(0.2, 0.08, 0.012, 0.004).rot(-50, 0, 0).at(0, 0.18, -0.5).color(CREAM).pbr(0.8).shade((x, y) => (Math.abs(y) > 0.028 || Math.abs(x) > 0.09 ? rgb(RED) : Math.sin(x * 160) > 0.6 && Math.abs(y) < 0.015 ? rgb(0x2a1a14) : null)));
    // the elevating wedge under the breech
    h.push(H.box(0.1, 0.05, 0.14, 0.006).at(0, AX + 0.07, -0.28).color(woodD).pbr(0.75));
  }
  // ---------- wheels ----------
  for (const sx of [1, -1]) {
    const c = [sx * 0.3, AX, 0];
    const w = N(`wheel${sx > 0 ? 'L' : 'R'}`, 'root', c, { rig: 'wheels', detail: 1 });
    const R0 = AX - 0.01;
    w.hard.push(H.torus(R0, 0.02, 24, 6).rot(0, 90, 0).at(...c).color(wood).pbr(0.7).lod(0));
    w.hard.push(H.torus(R0 + 0.012, 0.012, 24, 4).rot(0, 90, 0).at(...c).color(iron).pbr(0.5, 0.6).lod(0));
    w.hard.push(H.torus(R0 + 0.005, 0.026, 14, 3).rot(0, 90, 0).at(...c).color(wood).pbr(0.7).from(1));
    w.hard.push(H.cyl(0.045, 0.045, 0.07, 10).rot(0, 0, 90).at(...c).color(trim).pbr(0.4, 0.8));
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2, e = [c[0], c[1] + Math.cos(a) * (R0 - 0.015), c[2] + Math.sin(a) * (R0 - 0.015)];
      w.hard.push(rod(add3(c, [0, Math.cos(a) * 0.04, Math.sin(a) * 0.04]), e, 0.012, 0.009, 6).color(k % 2 ? CREAM : stripe).pbr(0.7).lod(k % 2 ? 0 : 99));
    }
  }
  // ---------- the barrel: spiral-striped, gold-banded, a bell mouth with a ruff of cloth points ----------
  const gun = N('gun', 'root', TR, { rig: 'gun', detail: 1 });
  {
    const prof = [[0.001, -0.44], [0.03, -0.43], [0.035, -0.4], [0.02, -0.38], [0.09, -0.37], [0.125, -0.34], [0.135, -0.25], [0.13, 0.0], [0.122, 0.3], [0.13, 0.44], [0.16, 0.55], [0.2, 0.6], [0.205, 0.625], [0.175, 0.63], [0.13, 0.6], [0.11, 0.5], [0.105, 0.3], [0.001, 0.3]];
    const S0 = rgb(stripe), S1 = rgb(CREAM), G = rgb(trim);
    const R1 = rgb(0x6a3a22), R2 = rgb(0x3a2418), V = rgb(0x5a6a3a);
    const sh0 = (x, y, z) => {
      if (y > 0.52 && y < 0.64 && Math.hypot(x, z) > 0.14) return G;
      if (y < -0.36) return G;
      return Math.sin(Math.atan2(z, x) * 3 + y * 14) > 0 ? S0 : S1;
    };
    const sh = (x, y, z) => { const c = sh0(x, y, z), n = noise3(x * 16 + 5, y * 16, z * 16), m = noise3(x * 60, y * 60, z * 60); let o = n > 0.4 ? mixRgb(c, m > 0.5 ? R1 : R2, clamp((n - 0.4) * 2.6)) : c; if (m > 0.8) o = mixRgb(o, V, 0.5); return o; };
    const place = (q) => orient(q, TR, D, [0, 1, 0]);
    gun.hard.push(place(H.lathe(prof, 28).shade(sh)).color(stripe).pbr(0.45, 0.25).lod(0));
    gun.hard.push(place(H.lathe(prof, 12).shade(sh)).color(stripe).pbr(0.45, 0.25).from(1));
    for (const y of [-0.3, 0.06, 0.42]) gun.hard.push(place(H.torus(y > 0.3 ? 0.135 : 0.137, 0.012, 24, 5).rot(90, 0, 0).at(0, y, 0)).color(trim).pbr(0.35, 0.85).lod(1));
    gun.hard.push(place(H.cyl(0.035, 0.035, 0.34, 10).rot(0, 0, 90)).color(iron).pbr(0.5, 0.6));                  // trunnions
    gun.hard.push(place(H.sphere(0.04, 10).at(0, -0.45, 0)).color(trim).pbr(0.35, 0.85));                          // the cascabel knob
    // a ruff of cloth points round the mouth, alternating purple and yellow, bells at the tips
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2, p = [Math.cos(a) * 0.2, 0.585, Math.sin(a) * 0.2];
      gun.hard.push(place(H.cone(0.04, 0.09, 6).rot(0, 0, -90).rot(0, -a / DEG, 0).scale(1, 0.4, 1).at(...add3(p, [Math.cos(a) * 0.03, 0, Math.sin(a) * 0.03]))).color(k % 2 ? PURP : YEL).pbr(0.9));
      if (k % 2 === 0) gun.hard.push(...bell(add3(p, [Math.cos(a) * 0.075, -0.0, Math.sin(a) * 0.075]), 0.012, BRASS, false).map((q) => place(q).lod(1)));
    }
    // the fuse at the touch-hole, a spark at its end
    const th = place(H.sphere(0.001, 3)).m;
    const tp = new THREE.Vector3(0, -0.3, 0.13).applyMatrix4(th);
    gun.hard.push(H.tube([[tp.x, tp.y, tp.z], [tp.x + 0.02, tp.y + 0.05, tp.z - 0.02], [tp.x + 0.04, tp.y + 0.07, tp.z - 0.05]], 0.004, 8, 4).color(0x2a1a10).pbr(0.9).lod(1));
    gun.hard.push(H.sphere(0.012, 6).at(tp.x + 0.04, tp.y + 0.075, tp.z - 0.05).color(0xffc040).glow(1.5).pbr(0.4).lod(1));
  }
  const M = add3(TR, mul3(D, 0.6));
  // the imp in the muzzle: a cooking-pot helmet, arms gripping the rim, grinning out at the target
  const shot = N('shot', 'gun', M, { rig: 'shot', detail: 0.75, minRes: 22 });
  {
    const r = 0.085, m = imp(rnd, r, { skin: mix(skin, 0xb0a070, 0.25), belly: 0xd8d0a8, eye: 0xe8a030 }, { arms: ['out', 'out'], hat: 'pot', horns: 2, tongue: true });
    const pl = placeImp(m, add3(M, mul3(D, -0.02)), 0, 0, ELEV - 90 + 40);
    shot.prims = pl.prims; shot.hard = pl.hard;
  }
  // smoke and confetti at the muzzle, hidden until the cannon fires
  const puff = N('puff', 'gun', add3(M, mul3(D, 0.1)), { rig: 'puff', detail: 1 });
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, rr = 0.05 + (i % 3) * 0.04, q = add3(add3(M, mul3(D, 0.12 + (i % 4) * 0.05)), [Math.cos(a) * rr, Math.sin(a) * rr * 0.6, Math.sin(a) * rr * 0.3]);
    puff.hard.push(H.sphere(0.06 + (i % 3) * 0.02, 6).at(...q).color([0xd8d0c0, 0xb8b0a0, 0xe8e0d0][i % 3]).pbr(1).glow(0.15).lod(1));
  }
  for (let i = 0; i < 14; i++) { const q = add3(add3(M, mul3(D, 0.2 + rnd() * 0.3)), [(rnd() - 0.5) * 0.35, (rnd() - 0.5) * 0.25, (rnd() - 0.5) * 0.2]); puff.hard.push(slab(0.025, 0.003, 0.018).rot(rnd() * 180, rnd() * 180, rnd() * 180).at(...q).color([RED, YEL, PURP, 0x3a8a5a, CREAM][i % 5]).pbr(0.8).lod(1)); }
  // balloons tied to the cheeks
  for (const [sx, cc, len] of [[1, YEL, 0.42], [-1, PURP, 0.5]]) {
    const h = [sx * 0.16, AX + 0.2, -0.04];
    const bn = N(`balloon${sx > 0 ? 'L' : 'R'}`, 'root', h, { rig: 'balloons', detail: 1 });
    bn.hard.push(...balloon(h, len, cc, 0.08, [sx * 0.08, 0, -0.06]));
  }
  // ---------- the crew: a fuse-lighter with a torch behind the breech, a flag-waver beside the wheel ----------
  const crew = [
    { c: [0.27, 0, -0.42], yaw: -35, arms: ['out', 'up'], hat: 'jester', toy: 'torch', C: { hat: RED, hat2: YEL } },
    { c: [-0.36, 0, -0.18], yaw: 25, arms: ['up', 'down'], hat: 'cone', toy: 'flag', C: { hat: PURP, hat2: YEL } },
  ];
  crew.forEach((cw, i) => {
    const r = 0.095, m = imp(rnd, r, { skin: tone(skin, (rnd() - 0.5) * 0.04, 0, (i - 0.5) * 0.08), belly: 0xd8d0a8, eye: 0xd8c040, ...cw.C }, { arms: cw.arms, hat: cw.hat });
    const H0 = -m.foot;
    if (cw.toy === 'torch') {
      const h = m.hands[1], tp = add3(h, [-0.02, 0.16, 0.06]);
      m.hard.push(rod(add3(h, [0, -0.04, 0]), tp, 0.009, 0.012, 6).color(WOODC).pbr(0.85));
      m.hard.push(H.cyl(0.02, 0.016, 0.035, 7).at(...tp).color(0x3a2a1a).pbr(0.9));
      for (let k = 0; k < 3; k++) m.hard.push(H.cone(0.022 - k * 0.005, 0.06 - k * 0.012, 7).at(tp[0] + (k - 1) * 0.008, tp[1] + 0.04 + k * 0.012, tp[2]).color([0xff9020, 0xffc040, 0xfff0a0][k]).glow(1.6 - k * 0.3).pbr(0.6));
    } else {
      const h = m.hands[0], tp = add3(h, [0.0, 0.3, 0.0]);
      m.hard.push(rod(add3(h, [0, -0.05, 0]), tp, 0.007, 0.006, 6).color(WOODC).pbr(0.85));
      m.hard.push(H.sheet(0.16, 0.1, 6, 2, (u, v) => [0, Math.sin(u * 4) * 0.008, Math.sin(u * 6) * 0.015]).at(tp[0] + 0.08, tp[1] - 0.05, tp[2]).color(RED).pbr(0.9)
        .shade((x, y) => (Math.abs(y) < 0.018 ? rgb(CREAM) : x > 0.05 ? rgb(YEL) : null)));
      m.hard.push(H.sphere(0.012, 6).at(...tp).color(trim).pbr(0.4, 0.8).lod(1));
    }
    const c = [cw.c[0], H0, cw.c[2]], pl = placeImp(m, c, cw.yaw, 0);
    const nd = N(`crew${i}`, 'root', [c[0], 0, c[2]], { rig: 'crew', detail: 0.72, minRes: 20 });
    nd.prims = pl.prims; nd.hard = pl.hard;
  });
  return { kind: 'carnival.cannon', attack: 'shoot', nodes: finish(N.nodes) };
}
const WOODC = 0x5a4228;

// =====================================================================================
//  animation
// =====================================================================================
const one = (x) => (Array.isArray(x) ? x[0] : x);
const bellK = (k) => Math.sin(clamp(k) * Math.PI);
function walk2(rig, c, base, rate, amp, bend, sway = 0) {
  const { R } = base, L = rig.legs || [], Sh = rig.shins || [], k = c.moving ? 1 : 0, gait = c.t * rate + (c.phase || 0);
  for (let i = 0; i < 2; i++) {
    const sg = i ? -1 : 1;
    R(L[i], -Math.sin(gait) * sg * amp * k, 0, sg * sway * k);
    R(Sh[i], k * (0.08 + Math.max(0, Math.cos(gait) * sg) * bend));
  }
  return gait;
}
function fliesAnim(rig, c, base, rate = 1) {
  const f = one(rig.flies);
  if (!f) return;
  f.visible = !(c.dead > 1.1);
  base.R(f, Math.sin(c.t * 2.3) * 0.08, c.t * rate * 1.6 + (c.phase || 0), Math.cos(c.t * 1.7) * 0.08);
}
/** topple backwards and rest `lift` above the ground; sink once long dead */
function dieHeavy(inner, c, s, lift = 0.1, rate = 1.6, dir = -1) {
  if (c.dead <= 0) { inner.rotation.x = 0; inner.rotation.z = 0; return false; }
  const e = smooth(c.dead * rate);
  inner.rotation.x = dir * e * Math.PI / 2; inner.rotation.z = 0;
  inner.position.y = (e * lift - Math.max(0, c.dead - 0.95) * 0.7) * s;
  inner.position.z = 0;
  return true;
}
function show(n, on, sc = 1) { n = one(n); if (!n) return; n.visible = on && sc > 0.01; n.scale.setScalar(Math.max(0.01, sc)); }
/** a node knocked loose: thrown by (x, y, z) along an arc and turned by (rx, ry, rz), e = 0..1 */
function shed(n, e, x, y, z, rx, ry, rz) {
  const r = n && n.userData.rest;
  if (!r) return;
  n.position.set(r[3] + x * e, r[4] + y * e * e + Math.sin(e * Math.PI) * Math.abs(y) * 0.25, r[5] + z * e);
  n.rotation.set(r[0] + rx * e, r[1] + ry * e, r[2] + rz * e);
}

/** the jester: a capering skip, the bells shaken, the hood's points flopping; a cackling slash with the blade */
function jesterAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk, k = c.moving ? 1 : 0;
  const L = rig.legs || [], Sh = rig.shins || [], A = rig.arms || [], F = rig.forearms || [];
  const beat = t * (k ? 7.5 : 3.4) + ph, hop = Math.sin(beat);
  for (let i = 0; i < 2; i++) {
    const sg = i ? -1 : 1, lift = Math.max(0, hop * sg);
    R(L[i], -(k ? 0.6 : 0.16) * lift - (k ? Math.sin(beat) * sg * 0.25 : 0), 0, sg * 0.04);
    R(Sh[i], (k ? 1.05 : 0.4) * lift + 0.06);
  }
  base.upperBody(rig, c, 'swing');
  let shake = 0.3 + k * 0.4;
  if (a < 0) {
    R(A[0], -0.55 + Math.sin(t * 2 + ph) * 0.15 + Math.sin(beat) * 0.2 * k, 0, 0.12 + Math.max(0, Math.sin(t * 0.9 + ph)) * 0.25); R(F[0], -0.65 + Math.sin(t * 9 + ph) * 0.12);
    R(A[1], -0.2 - Math.sin(beat) * 0.25 * k, 0, -0.06); R(F[1], -0.45);
    R(rig.torso, 0.05 + Math.sin(beat * 2) * 0.03, Math.sin(beat) * 0.12 * (k ? 1 : 0.6), hop * 0.07);
    R(rig.head, Math.sin(beat * 2) * 0.06, Math.sin(t * 0.8 + ph) * 0.3 * (1 - k), -hop * 0.12);
  } else shake = 1;
  const cackle = a >= 0 ? 0.35 * bellK(a) : 0.05 + 0.1 * Math.max(0, Math.sin(t * 11 + ph)) * Math.max(0, Math.sin(t * 0.7 + ph));
  R(rig.jaw, cackle);
  const bn = one(rig.bells);
  if (bn) R(bn, Math.sin(t * 17 + ph) * 0.3 * shake, 0, Math.sin(t * 13 + ph) * 0.25 * shake);
  (rig.flops || []).forEach((f, i) => R(f, Math.sin(beat * 2 + i * 1.7) * 0.2, 0, (i ? -1 : 1) * (Math.sin(beat + i) * 0.18 - (a >= 0 ? bellK(a) * 0.3 : 0))));
  fliesAnim(rig, c, base, 1.3);
  if (dieHeavy(inner, c, s, 0.08)) return;
  inner.position.y = (Math.max(0, hop) * (k ? 0.055 : 0.018)) * s;
  inner.position.z = (a >= 0 ? keys(a, [[0, 0], [0.38, -0.03], [0.56, 0.1], [1, 0]]) : 0) * s;
}

/** the imp gang: they jostle, giggle and bounce; they swarm forward to bite and toot; they burst, and the balloons float off */
function impsAnim(rig, inner, c, base) {
  const { R, P } = base, t = c.t, ph = c.phase || 0, k = c.moving ? 1 : 0, a = c.atk, dead = c.dead;
  inner.rotation.set(0, 0, 0); inner.position.set(0, 0, 0);
  (rig.imps || []).forEach((m, i) => {
    const r = m.userData.rest, q = ph + i * 1.93, back = r[5] < -0.1;
    const giggle = Math.max(0, Math.sin(t * 1.1 + q * 1.7)) ** 3;
    let sq = 1 + Math.sin(t * 4.5 + q) * 0.05 + Math.sin(t * 21 + q) * 0.06 * giggle;
    let dx = 0, dy = 0, dz = 0, rx = Math.sin(t * 17 + q) * 0.1 * giggle, ry = Math.sin(t * 0.8 + q) * 0.4, rz = Math.sin(t * 2.6 + q) * 0.12;
    if (k) { const hop = Math.abs(Math.sin(t * 8 + q)); dy += hop * 0.06; sq *= 1 - (1 - hop) * 0.12; rx += Math.sin(t * 8 + q) * 0.2; ry *= 0.4; }
    if (a >= 0) {
      const f = clamp((a - (i % 3) * 0.08) / 0.8), lunge = bellK(f);
      if (!back) { dz += lunge * 0.16; dy += lunge * 0.06; rx += lunge * 0.6; sq *= 1 + Math.sin(f * Math.PI * 4) * 0.12; ry *= 1 - lunge; }
      else { dy += Math.abs(Math.sin(f * Math.PI * 3)) * 0.06; sq *= 1 + Math.sin(f * Math.PI * 6) * 0.1; }
    }
    if (dead > 0) {
      const d = clamp(dead * 1.6 - (i % 4) * 0.1), e = d * d * (3 - 2 * d);
      sq = lerp(sq, 0.25, e); dx += r[3] * 0.7 * e; dz += r[5] * 0.7 * e; rx *= 1 - e; ry *= 1 - e; rz += (i % 2 ? 1 : -1) * 0.5 * e;
      dy -= Math.max(0, dead - 0.85) * 0.12;
    }
    m.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
    P(m, dx, dy, dz); R(m, rx, ry, rz);
  });
  (rig.balloons || []).forEach((b, i) => {
    let bx = Math.sin(t * 1.3 + ph + i * 2) * 0.12, bz = Math.cos(t * 1.05 + ph + i) * 0.1 - k * 0.25, y = k ? Math.abs(Math.sin(t * 8 + ph + i * 1.93)) * 0.05 : 0, sc = 1;
    if (a >= 0) bx += Math.sin(a * Math.PI * 4) * 0.15;
    if (dead > 0) { const e = clamp(dead * 0.9); y = e * 1.4; bx = Math.sin(t * 2 + i) * 0.2; sc = 1 - clamp((dead - 0.7) * 2); }
    P(b, 0, y, 0); R(b, bz, 0, bx);
    b.visible = sc > 0.02; b.scale.setScalar(Math.max(0.02, sc));
  });
}

/** the ringmaster: a pompous strut, the cane planted on the step, the whip cracked; the imp on his shoulder bounces and jeers */
function ringmasterAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk, k = c.moving ? 1 : 0;
  const A = rig.arms || [], F = rig.forearms || [], W = rig.whip || [];
  const gait = walk2(rig, c, base, 5.6, 0.4, 0.7);
  const idle = Math.sin(t * 1.2 + ph);
  // the cane arm: planted ahead with each left step; at rest he leans on it
  R(A[0], -0.12 - Math.max(0, Math.sin(gait)) * 0.35 * k + idle * 0.02, 0, 0.04); R(F[0], -0.1 - Math.max(0, Math.sin(gait)) * 0.2 * k);
  let tx = -0.06 + k * 0.03, ty = Math.sin(gait) * 0.08 * k, tz = Math.sin(gait) * 0.05 * k + idle * 0.015;   // chest out, gut first
  let a1 = [Math.sin(gait) * 0.22 * k - 0.05, 0, -0.05], f1 = -0.2, lag = (i) => Math.sin(t * 1.7 + ph - i * 0.7) * 0.08 + Math.sin(gait - i) * 0.15 * k;
  if (a >= 0) {
    a1 = [keys(a, [[0, 0], [0.3, -2.5], [0.5, -0.5], [0.62, -0.1], [1, 0]]), 0, keys(a, [[0, 0], [0.3, -0.4], [0.5, 0.15], [1, 0]])];
    f1 = keys(a, [[0, -0.2], [0.3, -1.3], [0.5, -0.1], [1, -0.2]]);
    tx += keys(a, [[0, 0], [0.3, -0.12], [0.52, 0.18], [1, 0]]); ty += keys(a, [[0, 0], [0.3, 0.3], [0.52, -0.25], [1, 0]]);
    lag = (i) => keys(clamp(a - i * 0.035), [[0, 0], [0.3, 0.9], [0.5, -0.9], [0.6, 0.5], [0.75, -0.2], [1, 0]]) * (0.8 + i * 0.15);
  }
  R(A[1], ...a1); R(F[1], f1);
  W.forEach((w, i) => R(w, lag(i), 0, a >= 0 ? Math.sin(a * 9 - i) * 0.1 : 0));
  R(rig.torso, tx, ty, tz);
  R(rig.head, -0.05 + (a >= 0 ? -0.15 * bellK(a) : Math.sin(t * 0.6 + ph) * 0.04), Math.sin(t * 0.5 + ph) * 0.25 * (1 - k), Math.sin(gait) * 0.05 * k);
  R(rig.jaw, a >= 0 ? 0.3 * bellK(a) : 0.03 + 0.1 * Math.max(0, Math.sin(t * 5 + ph)) * Math.max(0, Math.sin(t * 0.6 + ph)));
  const tl = one(rig.tails);
  if (tl) R(tl, 0.06 + Math.abs(Math.sin(gait)) * 0.25 * k + (a >= 0 ? bellK(a) * 0.2 : 0), 0, Math.sin(gait) * 0.12 * k + Math.sin(t * 1.4 + ph) * 0.03);
  const im = one(rig.imp);
  if (im) {
    const jeer = a >= 0 ? bellK(a) : Math.max(0, Math.sin(t * 1.3 + ph * 2)) ** 4;
    im.position.y = im.userData.rest[4] + (Math.abs(Math.sin(gait * 2)) * 0.02 * k + jeer * 0.03);
    R(im, Math.sin(t * 13 + ph) * 0.15 * jeer, Math.sin(t * 0.9 + ph) * 0.4, -0.1 * jeer + Math.sin(t * 2.2 + ph) * 0.08);
    const sq = 1 + Math.sin(t * 19 + ph) * 0.06 * jeer; im.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
  }
  fliesAnim(rig, c, base, 1.1);
  if (dieHeavy(inner, c, s, 0.1)) { if (im) shed(im, smooth(c.dead * 2), 0.25, -0.8, 0.1, 0.5, 1, 1.4); return; }
  inner.position.y = k * Math.abs(Math.sin(gait)) * 0.018 * s;
  inner.position.z = 0;
}

/** the brute: a heavy rolling swagger, a flex of the arms at rest, the dumbbell brought down overhead with both fists */
function bruteAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk, k = c.moving ? 1 : 0;
  const A = rig.arms || [], F = rig.forearms || [];
  const gait = walk2(rig, c, base, 5, 0.38, 0.6, 0.04);
  base.upperBody(rig, c, 'slam');
  if (a < 0) {
    // every so often he flexes: both arms up, fists clenched, chest out
    const flex = Math.max(0, Math.sin(t * 0.45 + ph)) ** 8 * (1 - k);
    for (const i of [0, 1]) { R(A[i], -Math.sin(gait) * (i ? -1 : 1) * 0.3 * k - flex * 1.2 + 0.05, 0, (i ? -1 : 1) * (0.12 + flex * 0.9)); R(F[i], -0.35 - flex * 1.8); }
    R(rig.torso, 0.04 + k * 0.06 - flex * 0.12, Math.sin(gait) * 0.1 * k, Math.sin(gait) * 0.06 * k + Math.sin(t * 1.1 + ph) * 0.015);
    R(rig.head, -flex * 0.25 + Math.sin(t * 1.3 + ph) * 0.03, Math.sin(t * 0.5 + ph) * 0.2 * (1 - k), 0);
  }
  R(rig.jaw, a >= 0 ? 0.3 * bellK(a) : 0.05 + 0.04 * Math.sin(t * 2 + ph));
  const ch = one(rig.chain);
  if (ch) R(ch, Math.sin(gait) * 0.35 * k + Math.sin(t * 1.4 + ph) * 0.08 + (a >= 0 ? keys(a, [[0, 0], [0.4, 1.2], [0.6, -0.8], [1, 0]]) : 0), 0, Math.cos(t * 1.1 + ph) * 0.08);
  if (dieHeavy(inner, c, s, 0.14, 1.4)) return;
  inner.position.y = k * Math.abs(Math.sin(gait)) * 0.02 * s;
  inner.position.z = (a >= 0 ? keys(a, [[0, 0], [0.4, -0.04], [0.58, 0.08], [1, 0]]) : 0) * s;
}

/** the stilt-walker: long slow strides, swaying for balance, free arm out; the glaive chopped down from high; a long fall forward */
function stiltAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk, k = c.moving ? 1 : 0;
  const L = rig.legs || [], Sh = rig.shins || [], A = rig.arms || [], F = rig.forearms || [];
  const gait = t * 3.4 + ph, idle = Math.sin(t * 0.9 + ph), shift = Math.sin(t * 0.6 + ph * 1.7);
  for (let i = 0; i < 2; i++) {
    const sg = i ? -1 : 1;
    // walking: long scissoring strides; idle: tiny balancing steps, weight shifting foot to foot
    R(L[i], -Math.sin(gait) * sg * 0.32 * k + (1 - k) * sg * shift * 0.03, 0, sg * (0.03 + (1 - k) * 0.01 * idle));
    R(Sh[i], k * (0.04 + Math.max(0, Math.cos(gait) * sg) * 0.3) + (1 - k) * Math.max(0, shift * sg) * 0.05);
  }
  base.upperBody(rig, c, 'swing');
  const bal = Math.sin(t * 1.3 + ph) * (1 - k * 0.5);
  if (a < 0) {
    R(A[0], -0.25 + bal * 0.15 + Math.sin(gait) * 0.25 * k, 0, 0.45 + bal * 0.15); R(F[0], -0.35 + bal * 0.1);
    R(A[1], -0.15 - Math.sin(gait) * 0.15 * k, 0, -0.05); R(F[1], -0.5);
    R(rig.torso, 0.1 + k * 0.05, Math.sin(gait) * 0.1 * k, bal * 0.06 + Math.sin(gait) * 0.05 * k);
    R(rig.head, -0.1 + Math.sin(t * 1.7 + ph) * 0.05, Math.sin(t * 0.5 + ph) * 0.35 * (1 - k), -bal * 0.08);
  }
  R(rig.jaw, a >= 0 ? 0.35 * bellK(a) : 0.04 + 0.08 * Math.max(0, Math.sin(t * 4 + ph)));
  if (c.dead > 0) {
    // the stilts give: legs scissor apart and he falls full length on his face
    const e = smooth(c.dead * 1.1), w = smooth(c.dead * 3);
    R(L[0], -0.12 * w, 0, 0.22 * w); R(L[1], 0.1 * w, 0, -0.18 * w); R(Sh[0], 0); R(Sh[1], 0);
    for (const i of [0, 1]) { R(A[i], -2.4 * e, 0, (i ? -1 : 1) * 0.4 * e); R(F[i], -0.2); }
    inner.rotation.x = e * Math.PI / 2 * 0.94; inner.rotation.z = Math.sin(e * Math.PI) * 0.12;
    inner.position.y = (0.06 * e - Math.max(0, c.dead - 0.95) * 0.6) * s; inner.position.z = 0;
    return;
  }
  inner.rotation.x = 0; inner.rotation.z = k * Math.sin(gait) * 0.03;
  inner.position.y = k * Math.abs(Math.cos(gait)) * 0.025 * s;
  inner.position.z = (a >= 0 ? keys(a, [[0, 0], [0.38, -0.05], [0.56, 0.12], [1, 0]]) : 0) * s;
}

/** the cannon: it trundles on, the crew bobbing; on the attack the torch goes to the fuse, BANG, the imp flies out of the muzzle
 *  tumbling (a fresh one pops up into the mouth); wrecked, the barrel slumps, a wheel rolls off and the crew go flat */
function cannonAnim(rig, inner, c, base) {
  const { R, P, keys } = base, t = c.t, ph = c.phase || 0, a = c.atk, dead = c.dead > 0, s = inner.scale.y || 1;
  const k = c.moving && !dead ? 1 : 0;
  inner.rotation.set(0, 0, 0); inner.position.set(0, 0, 0);
  const W = rig.wheels || [];
  W.forEach((w) => { R(w, k * t * 3.2); w.position.set(w.userData.rest[3], w.userData.rest[4], w.userData.rest[5]); });
  const gun = one(rig.gun), shot = one(rig.shot), puff = one(rig.puff), CR = rig.crew || [];
  let kick = 0, fire = -1;
  if (a >= 0 && !dead) { fire = a; kick = keys(a, [[0, 0], [0.3, 0], [0.34, -0.16], [0.6, 0.0], [1, 0]]); }
  R(gun, kick + Math.sin(t * 1.2 + ph) * 0.005 * (1 - k));
  // the shot: the imp in the mouth peers about; fired, he flies off along the bore and tumbles; then a fresh one climbs in
  if (shot) {
    const rs = shot.userData.rest, d = [0, Math.sin(32 * DEG), Math.cos(32 * DEG)];
    let dist = 0, drop = 0, spin = 0, sc = 1, peek = Math.sin(t * 0.8 + ph) * 0.5;
    if (fire >= 0) {
      if (fire < 0.32) { dist = -0.06 * smooth(fire / 0.3); sc = 1; peek *= 0.3; }                                // ducks down for the bang
      else if (fire < 0.78) { const f = (fire - 0.32) / 0.46; dist = f * 3.2; drop = f * f * 1.3; spin = f * 14; sc = 1 - smooth((f - 0.75) * 4); }
      else { const f = (fire - 0.78) / 0.22; dist = -0.25 * (1 - smooth(f)); sc = smooth(f * 1.5); }
    }
    if (dead) { const e = smooth(c.dead * 1.6); dist = 0.3 * e; drop = 0.55 * e; spin = 2.5 * e; peek = 0; }
    shot.position.set(rs[3], rs[4] + d[1] * dist - drop, rs[5] + d[2] * dist);
    R(shot, spin, peek, Math.sin(t * 3 + ph) * 0.1);
    shot.visible = sc > 0.02; shot.scale.setScalar(Math.max(0.02, sc));
  }
  if (puff) { const f = fire >= 0.32 && fire < 0.75 ? (fire - 0.32) / 0.43 : -1; show(puff, f >= 0 && !dead, 0.3 + f * 1.4); if (f >= 0) puff.position.y = puff.userData.rest[4] + f * 0.1; }
  (rig.balloons || []).forEach((b, i) => {
    let y = 0, sc = 1;
    if (dead) { const e = clamp(c.dead * 0.8); y = e * 1.6; sc = 1 - clamp((c.dead - 0.8) * 2); }
    P(b, 0, y, 0); R(b, Math.cos(t * 1.1 + ph + i) * 0.1 - k * 0.2 + (fire >= 0.32 ? bellK((fire - 0.32) / 0.4) * 0.3 : 0), 0, Math.sin(t * 1.4 + ph + i * 2) * 0.12);
    b.visible = sc > 0.02; b.scale.setScalar(Math.max(0.02, sc));
  });
  CR.forEach((m, i) => {
    const q = ph + i * 2.3;
    let dx = 0, dy = 0, dz = 0, rx = 0, ry = Math.sin(t * 0.7 + q) * 0.3, rz = Math.sin(t * 2.2 + q) * 0.08, sq = 1 + Math.sin(t * 4 + q) * 0.04;
    if (k) { const hop = Math.abs(Math.sin(t * 8 + q)); dy += hop * 0.05; rx += 0.2; ry *= 0.3; dz += 0.03; }
    if (fire >= 0) {
      if (i === 0) {
        // the fuse-lighter leans in with the torch, then cowers from the bang
        const lean = keys(fire, [[0, 0], [0.2, 1], [0.3, 1], [0.36, 0], [1, 0]]), cower = keys(fire, [[0, 0], [0.32, 0], [0.36, 1], [0.7, 0.8], [1, 0]]);
        rx += lean * 0.35; dz += lean * 0.05; dx -= lean * 0.04; sq *= 1 - cower * 0.25; dz -= cower * 0.06;
      } else {
        // the flag-waver leaps and cheers as the shot flies
        const cheer = keys(fire, [[0, 0], [0.34, 0], [0.45, 1], [0.6, 0.3], [0.7, 1], [0.85, 0], [1, 0]]);
        dy += cheer * 0.08; sq *= 1 + cheer * 0.12; rz += Math.sin(fire * 40) * 0.2 * cheer;
      }
    }
    if (dead) { const e = smooth(c.dead * 1.5 - i * 0.15); sq = lerp(sq, 0.3, e); dx += (i ? -0.1 : 0.1) * e; rx *= 1 - e; dy -= Math.max(0, c.dead - 0.9) * 0.1; }
    m.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
    P(m, dx, dy, dz); R(m, rx, ry, rz);
  });
  if (!dead) {
    inner.position.z = (fire >= 0 ? keys(fire, [[0, 0], [0.32, 0], [0.36, -0.08], [0.7, 0], [1, 0]]) : 0) * s;
    inner.rotation.x = fire >= 0 ? keys(fire, [[0, 0], [0.32, 0], [0.35, -0.04], [0.5, 0.01], [0.6, 0], [1, 0]]) : 0;
    inner.position.y = k * Math.abs(Math.sin(t * 6)) * 0.006 * s;
    return;
  }
  // wrecked: the barrel slumps on its trunnions, a wheel comes off and rolls away, the carriage lurches over
  const e = smooth(c.dead * 1.5);
  R(gun, 0.45 * e, 0, 0.15 * e);
  if (W[1]) shed(W[1], e, -0.3, -0.12, 0.08, 1.2 * e, 0, 1.45);
  inner.rotation.z = -0.16 * e; inner.rotation.x = 0.05 * e;
  inner.position.y = (-0.05 * e - Math.max(0, c.dead - 0.9) * 0.3) * s;
}

// =====================================================================================
//  exports
// =====================================================================================
const guard = (fn) => (def, o) => fn(def || {}, o && typeof o === 'object' ? o : {});
const ALL = { plagueJester, carnivalImp, ringmaster, sideshowBrute, stiltWalker, jesterCannon };
export const bodies = Object.fromEntries(Object.entries(ALL).map(([k, f]) => [k, guard(f)]));
export const animators = { 'carnival.jester': jesterAnim, 'carnival.imps': impsAnim, 'carnival.ringmaster': ringmasterAnim, 'carnival.brute': bruteAnim, 'carnival.stilts': stiltAnim, 'carnival.cannon': cannonAnim };
