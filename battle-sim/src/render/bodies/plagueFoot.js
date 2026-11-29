// The foot of Morbus: the plague-daemon rank and file and the rotting mortal warbands that march with them.
//
//   bodies.rotTallyman(def, o)     stick-limbed lesser daemon with a hanging pot gut split by a weeping wound, one milky
//                                  rheumy eye, one long crooked horn, boils and sores on mottled green-khaki hide, a
//                                  rusted, notched plaguesword; marches in a slow droning lurch, chanting its counts 'plague.tally'
//   bodies.miteSwarm(def, o)       a giggling heap of 6-9 tiny round horned imps (toothy grins, lolling tongues, boils;
//                                  one unit = the whole heap). The top imp wears a plumed hat; about one heap in three
//                                  stacks its upper imps into a swaying tower on the rearmost one                     'plague.mites'
//   bodies.bloatKing(def, o)       massive mutated armoured champion: extra arm, chest-mouth, back tentacles, antlers,
//                                  cracked barnacled plate, a two-handed scythe | flail | maul                     'plague.bloat'
//   bodies.feverThrall(def, o)     ragged fever-wracked tribesman: weeping sores, rusted scrap armour, crude axe and a
//                                  notched shield                                                                 'plague.thrall'
//   bodies.festerGuard(def, o)     heavy infantry in moss-grown rusted plate behind a towering slime-coated shield   'plague.guard'
//   bodies.warpedForsaken(def, o)  a warped mortal: crab-claw hand, tentacle whip arm, back tentacles, mandibles     'plague.forsaken'
//
// Option keys (all optional; colours are hex numbers):
//   every body   skin, armor (plate / scrap metal), cloth, variant (see each body), scale (applied by rigkit)
//   rotTallyman  belly (paler gut), boil (boil rim colour), pus, eye (iris), blade; variant 'a' | 'b' | 'c' picks the
//                horn's crook, the boil scatter and whether the gut-wound is open ('c': guts spill)
//   miteSwarm    count (6-9; default from the unit id), belly; variant reshuffles the heap
//   bloatKing    variant 'scythe' | 'flail' | 'maul' (default 'scythe'), moss, eye (helm-slit glow), trim (bronze rims), wood
//   feverThrall  variant 'hood' | 'bare' | 'helm' (head covering; default by unit id), wood (axe haft / shield)
//   festerGuard  moss, slime, trim (bronze rims); variant 'sword' | 'axe' (default 'sword')
//   warpedForsaken  shell (chitin), variant 'claw' (crab claw right, tentacle whip left) | 'twin' (a claw on each arm)
//
// Authoring convention (that of chaosbeasts.js / titans.js): a model is laid out in ONE space, its rest pose (Y up,
// facing +Z, feet on y = 0, an adult man stands 1.0 tall). Every node records the point it pivots about (`o`);
// finish() moves each node's pieces into the node's own space. Left = +X; the right arm (index 1, -X) carries the weapon.
//
// Rig keys: the stock biped ones animate.js knows (legs[2], shins[2], torso, head, jaw, arms[2], forearms[2]) plus
//   weapon     (list) the weapon node, child of the right forearm at the grip
//   shield     (list) thrall / guard: the shield, child of the left forearm
//   belly      (list) tallyman: the pot belly, swells as it breathes and wobbles on the march
//   flies      (list) tallyman: a few flies circling its head (they drop out past the second detail level)
//   mites      (list) mite-swarm: one node per imp, pivoting at its base (squash, hop, lunge). The description's
//              `stack` (a JSON string, carried onto the rig) lists [imp index, dx, dy, dz] for each tower climber: its
//              offset from its heap seat. The rest pose (and so the merged far mesh) is the heap.
//   maw        (list) bloat-king: the lower lip of the chest-mouth;   extra (list): the third arm [upper, lower]
//   tentacles  (list) bloat-king / forsaken: back tentacle segments, chained (three per tentacle)
//   flail      (list) bloat-king variant 'flail': the chain and ball, child of the weapon
//   mandibles  (list) forsaken: [left, right];   pincer (list): the moving lower jaw of each crab claw
//   whip       (list) forsaken: segments of the tentacle arm, chained from the left forearm
//
// Level of detail: these are line troops seen by the hundred. Budgets at LOD0: tallyman (the core line) under 25k
// triangles, the rest under 35k. Sculpt resolution is held well under a man's on the trunk (node detail 0.46-0.78;
// the bulky bloat-king and guard lowest) and kept up on faces with a modest minRes; crisp pieces are tiered:
//   .lod(1)   fine trim (teeth, rivets, barnacle caps, suckers, flies) on the two closest levels only
//   .near()   mid-weight pieces with a .far() twin (weapon shells, shield rims)
// Per-instance variety is cheap: the animators read c.phase so no two in a rank sway, chant or giggle in step,
// and o.variant / the unit id pick between sculpts at template level.
import * as THREE from 'three';
import { S, H, rgb, noise3, distanceField } from '../sculpt.js';

const DEG = Math.PI / 180;
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const len3 = (a) => Math.hypot(a[0], a[1], a[2]);
const norm3 = (a) => mul3(a, 1 / (len3(a) || 1e-9));
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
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

// the Morbus palette
const PUS = 0xe0cc5a, BOIL = 0x9a5a3a, BONE = 0xd8cdb0, BONE_D = 0x9a8c6c, RUST = 0x6e4428, RUST_L = 0x8a5630, IRON = 0x3a3430,
  MOSS = 0x4e6a24, SLIME = 0x9ab83a, GUT = 0xb8606a, LEATHER = 0x3e2c1a, WOOD = 0x5a4228, VERD = 0x5a7a5a, BRONZE = 0x6a5a3a, MAWD = 0x2a0a08;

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
/** a collector: N(name, parent, pivot, extra) adds and returns a node */
function rigOf() {
  const nodes = [];
  const N = (name, parent, o, extra = {}) => { const n = { name, parent, o, prims: [], hard: [], ...extra }; nodes.push(n); return n; };
  N.nodes = nodes;
  return N;
}

// ---------- crisp pieces ----------
const geoCache = new Map();
function cached(key, make) { if (!geoCache.has(key)) geoCache.set(key, make()); return geoCache.get(key); }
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

/** a horn: tapering ringed tube shaded root to tip, plus a plain core that survives at distance */
function horn(pts, r0, cols, opt = {}) {
  const n = opt.rings ?? 14, radii = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, taper = Math.pow(1 - t, opt.pow ?? 0.8) * 0.94 + 0.06;
    radii.push(r0 * taper * (1 + (opt.ripple ?? 0.12) * (i % 2 ? -1 : 0.6) * (1 - t * 0.75)));
  }
  const a = rgb(cols[0]), b = rgb(cols[1] ?? cols[0]), c = rgb(cols[2] ?? cols[1] ?? cols[0]);
  const base = pts[0], end = pts[pts.length - 1], L = len3(sub3(end, base)) || 1;
  const shade = (x, y, z) => { const t = clamp(len3(sub3([x, y, z], base)) / L); return t < 0.5 ? mixRgb(a, b, t * 2) : mixRgb(b, c, (t - 0.5) * 2); };
  const fine = H.tube(pts, radii, n * 2, 7).shade(shade).color(cols[1] ?? cols[0]).pbr(opt.rough ?? 0.45, 0).lod(1);
  const core = H.tube(pts, [r0 * 0.9, r0 * 0.62, r0 * 0.32, r0 * 0.08], 6, 5).shade(shade).color(cols[1] ?? cols[0]).pbr(opt.rough ?? 0.45, 0).from(2);
  return [fine, core];
}
/** an eye looking along +Z. look: { iris, rim, pupil, white, glow, veins, pupilR } */
function eyeball(r, look = {}, seg = 16) {
  const iris = rgb(look.iris ?? 0xc8b450), rim = rgb(look.rim ?? 0x5a4a1a), pupil = rgb(look.pupil ?? 0x0a0806), white = rgb(look.white ?? 0xd8d0a8);
  const vein = rgb(look.veins ?? 0xa83a2a), pr = look.pupilR ?? 0.2;
  const h = H.sphere(1, seg).shade((x, y, z) => {
    if (z < 0.2) return white;
    const d = Math.hypot(x, y);
    if (d < pr) return pupil;
    if (d < 0.56) return mixRgb(mixRgb(iris, white, 0.25 * noise3(x * 9, y * 9, 3)), rim, clamp((d - pr) / (0.56 - pr)) ** 2);
    return noise3(x * 7 + 4, y * 7, z * 7) > 0.62 ? mixRgb(white, vein, 0.7) : white;
  }).color(look.white ?? 0xd8d0a8).pbr(0.08, 0).scale(r);
  if (look.glow) h.glow(look.glow);
  return h;
}
/** a plain six-faced block (12 triangles): bands, rims and planks that need no bevel */
const slab = (w, h, d) => H.geo(cached('slab', () => new THREE.BoxGeometry(1, 1, 1))).scale(w, h, d);
/** a bevelled block up close, a plain one on the last level: make(box) gets the box maker and finishes the piece */
const twoBox = (w, h, d, bevel, make) => [make(H.box(w, h, d, bevel)).near(), make(slab(w, h, d)).far()];
const glowEye = (p, r, color, g = 1.6) => H.sphere(r, 10).at(p[0], p[1], p[2]).color(color).glow(g).pbr(0.3);
/** chain of links from a to b */
function chain(a, b, r = 0.014, color = IRON, lod = 1) {
  const L = len3(sub3(b, a)), n = Math.max(2, Math.round(L / (r * 2.4))), out = [];
  for (let i = 0; i < n; i++) {
    const c = lerp3(a, b, (i + 0.5) / n);
    out.push(orient(H.torus(r, r * 0.32, 8, 5).scale(0.75, 1.25, 1).rot(0, i % 2 ? 90 : 0, 0), c, sub3(b, a)).color(color).pbr(0.6, 0.6).lod(lod));
  }
  return out;
}
/** split a geometry's triangles until no edge is longer than maxLen, so per-vertex rust and grime read on big flat blades */
function finer(geo, maxLen) {
  const src = geo.index ? geo.toNonIndexed() : geo, A = src.attributes.position.array, out = [], st = [];
  for (let i = 0; i < A.length; i += 9) st.push([[A[i], A[i + 1], A[i + 2]], [A[i + 3], A[i + 4], A[i + 5]], [A[i + 6], A[i + 7], A[i + 8]]]);
  while (st.length) {
    const [a, b, c] = st.pop(), ab = len3(sub3(a, b)), bc = len3(sub3(b, c)), ca = len3(sub3(c, a)), m = Math.max(ab, bc, ca);
    if (m <= maxLen || out.length > 60000) { out.push(...a, ...b, ...c); continue; }
    if (m === ab) { const d = lerp3(a, b, 0.5); st.push([a, d, c], [d, b, c]); }
    else if (m === bc) { const d = lerp3(b, c, 0.5); st.push([a, b, d], [a, d, c]); }
    else { const d = lerp3(c, a, 0.5); st.push([a, b, d], [d, b, c]); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  g.computeVertexNormals();
  return g;
}
/** a flat hard piece in two tiers: finely split (so the rust reads) on the two closest levels, the plain outline beyond */
function tiered(h, maxLen = 0.035) { const fine = h.clone(); fine.geo = finer(h.geo, maxLen); return [fine.lod(1), h.from(2)]; }
/** a rust shader for hard pieces: pitted brown and orange over the base metal */
function rusty(base, amt = 0.6, f = 60, seed = 0) {
  const B = rgb(base), R1 = rgb(RUST), R2 = rgb(RUST_L), G = rgb(0x5a6a3a);
  return (x, y, z) => {
    const n = noise3(x * f + seed, y * f, z * f), m = noise3(x * f * 3.1, y * f * 3.1 + seed, z * f * 3.1);
    let c = B;
    if (n > 1 - amt) c = mixRgb(B, m > 0.5 ? R2 : R1, clamp((n - (1 - amt)) * 4));
    if (m > 0.83) c = mixRgb(c, G, 0.5);
    return c;
  };
}

// ---------- surface helpers ----------
/** march from `from` toward `to` onto the surface of a sculpt field: { p, n } */
function surfAt(field, from, to) {
  const u = norm3(sub3(to, from));
  let p = from.slice();
  for (let i = 0; i < 40; i++) { const d = field(p[0], p[1], p[2]); if (d < 0.0006) break; p = add3(p, mul3(u, Math.max(d, 0.0008))); }
  const e = 0.003;
  const n = norm3([field(p[0] + e, p[1], p[2]) - field(p[0] - e, p[1], p[2]), field(p[0], p[1] + e, p[2]) - field(p[0], p[1] - e, p[2]), field(p[0], p[1], p[2] + e) - field(p[0], p[1], p[2] - e)]);
  return { p, n };
}
/** a weeping boil at a surface point: a swollen angry dome with a pus-yellow head */
function boil(s, r, rim = BOIL, pus = PUS) {
  const { p, n } = s;
  return [
    S.sphere(r).at(...add3(p, mul3(n, -r * 0.3))).color(rim).tint(0.15, 60).pbr(0.35).blend(r * 0.6),
    S.sphere(r * 0.55).at(...add3(p, mul3(n, r * 0.62))).color(pus).pbr(0.12).paint(r * 0.2, r * 0.12),
  ];
}
/** an open sore: an engraved red ring with a yellow weeping centre */
function sore(s, r) {
  const { p, n } = s;
  return [
    S.sphere(r).at(...p).color(0x8a2e22).paint(r * 0.3, r * 0.15),
    S.sphere(r * 0.55).at(...add3(p, mul3(n, r * 0.3))).color(0xd8c070).pbr(0.12).paint(r * 0.2, -r * 0.1),
  ];
}
/** a fevered blotch: a soft discoloured patch (bruise, jaundice, rot) painted over the skin */
const blotch = (s, r, c) => S.ellipsoid(r, r * 1.3, r).at(...s.p).color(c).paint(r * 0.6);
/** scatter `n` features over the sculpt `prims` between y0 and y1 by casting in from a ring around `axis` */
function scatter(prims, n, rnd, opt, make) {
  const field = distanceField(prims), out = [];
  const [cx, cz] = opt.axis ?? [0, 0];
  for (let i = 0; i < n; i++) {
    const a = (opt.a0 ?? 0) + rnd() * (opt.arc ?? Math.PI * 2), y = lerp(opt.y0, opt.y1, rnd());
    let s;
    if (opt.top) { const rr = Math.sqrt(rnd()) * opt.top, x = cx + Math.sin(a) * rr * (opt.sx ?? 1), z = cz + Math.cos(a) * rr; s = surfAt(field, [x, 1.8, z], [x, 0, z]); if (s.p[1] < opt.y0 || s.p[1] > opt.y1) continue; }
    else s = surfAt(field, [cx + Math.sin(a) * 0.6, y, cz + Math.cos(a) * 0.6], [cx, y, cz]);
    if (field(...s.p) > 0.01) continue;
    out.push(make(s, i));
  }
  return out;
}

// ---------- limbs ----------
/**
 * A two-bone leg on the +X side (sx mirrors): pts = [hip, knee, ankle, ground]; radii = [hip, knee, ankle].
 * foot.kind: 'claw' (three hooked toes) | 'boot' (a wrapped or plated foot) | 'bare' (a man's bare foot)
 */
function addLeg(N, nm, parent, sx, pts, radii, sk, opt = {}) {
  const X = sideX(sx), [J, K, A, F] = pts.map(X);
  const up = N(`leg${nm}`, parent, J, { rig: 'legs', detail: opt.detail ?? 0.85, minRes: opt.minRes ?? 24 });
  const lo = N(`shin${nm}`, `leg${nm}`, K, { rig: 'shins', detail: opt.detail ?? 0.85, minRes: opt.minRes ?? 24 });
  const m = opt.muscle ?? 0.95;
  up.prims.push(sk(S.capsule(J, K, radii[0], radii[1])));
  up.prims.push(sk(S.ellipsoid(radii[0] * m, radii[0] * m * 1.25, radii[0] * m * 1.15).at(...lerp3(J, K, 0.32)).blend(0.03)));
  up.prims.push(sk(S.sphere(radii[1] * 1.05).at(...K).blend(0.02)));
  lo.prims.push(sk(S.sphere(radii[1] * 1.02).at(...K)));
  lo.prims.push(sk(S.capsule(K, A, radii[1], radii[2]).blend(0.02)));
  lo.prims.push(sk(S.ellipsoid(radii[1] * 0.9, radii[1] * 1.4, radii[1] * 1.0).at(...add3(lerp3(K, A, 0.3), [0, 0, -radii[1] * 0.3])).blend(0.025)));
  const ft = opt.foot ?? {}, fw = ft.w ?? radii[2] * 1.3, fl = ft.len ?? radii[2] * 3.4, fc = ft.col;
  const fk = (q) => (fc != null ? sk(q).color(fc) : sk(q));
  if (ft.kind === 'boot') {
    lo.prims.push(fk(S.capsule(A, [F[0], fw * 0.7, F[2] + fl * 0.05], radii[2] * 1.05, fw * 0.8).blend(0.02)));
    lo.prims.push(fk(S.ellipsoid(fw, fw * 0.62, fl * 0.55).at(F[0], fw * 0.55, F[2] + fl * 0.25).blend(0.02)));
    lo.prims.push(fk(S.box(fw * 2, fw * 0.3, fl * 1.08, fw * 0.12).at(F[0], fw * 0.14, F[2] + fl * 0.23).blend(0.012)));
  } else {
    lo.prims.push(fk(S.capsule(A, [F[0], fw * 0.6, F[2]], radii[2], fw * 0.72).blend(0.02)));
    lo.prims.push(fk(S.ellipsoid(fw, fw * 0.5, fl * 0.45).at(F[0], fw * 0.48, F[2] + fl * 0.25).blend(0.022)));
    const nt = ft.toes ?? 3, cl = ft.clawLen ?? fl * 0.3;
    for (let i = 0; i < nt; i++) {
      const a = (i - (nt - 1) / 2) * (ft.spread ?? 0.4) * sx, d = [Math.sin(a), 0, Math.cos(a)];
      const tb = [F[0] + d[0] * fl * 0.5, fw * 0.32, F[2] + fl * 0.3 + d[2] * fl * 0.45];
      lo.prims.push(fk(S.capsule([F[0] + d[0] * fl * 0.1, fw * 0.4, F[2] + fl * 0.22], tb, fw * 0.34, fw * 0.26).blend(0.01)));
      if (ft.kind === 'claw') lo.hard.push(spike(add3(tb, [0, fw * 0.04, fw * 0.1]), [d[0], -0.3, d[2]], cl, cl * 0.26, ft.claw ?? 0x2a2216, [0, -1, 0], 0.35).lod(1));
    }
  }
  return { up, lo, J, K, A, F };
}

/**
 * An arm: pts = [shoulder, elbow, wrist] in place (already sided); radii = [shoulder, elbow, wrist].
 * hand: 'claw' (three long taloned fingers) | 'fist' | 'gauntlet' | 'none'. Returns { up, fo, Sp, El, Wr, dir, grip }.
 */
function addArm(N, nm, parent, pts, radii, sk, opt = {}) {
  const [Sp, El, Wr] = pts, sx = Sp[0] >= 0 ? 1 : -1;
  const up = N(`arm${nm}`, parent, Sp, { rig: 'arms', detail: opt.detail ?? 0.95, minRes: opt.minRes ?? 24 });
  up.prims.push(sk(S.capsule(Sp, El, radii[0], radii[1])), sk(S.sphere(radii[0] * 1.12).at(...Sp).blend(0.025)));
  up.prims.push(sk(S.ellipsoid(radii[0] * 0.95, len3(sub3(El, Sp)) * 0.3, radii[0] * 1.0).at(...lerp3(Sp, El, 0.42)).blend(0.03)));
  const fo = N(`fore${nm}`, `arm${nm}`, El, { rig: 'forearms', detail: opt.foreDetail ?? opt.detail ?? 1.0, minRes: opt.minRes ?? 24 });
  fo.prims.push(sk(S.sphere(radii[1] * 1.02).at(...El)), sk(S.capsule(El, Wr, radii[1], radii[2]).blend(0.015)));
  fo.prims.push(sk(S.ellipsoid(radii[1] * 1.05, len3(sub3(Wr, El)) * 0.28, radii[1] * 1.0).at(...lerp3(El, Wr, 0.3)).blend(0.025)));
  const dir = norm3(sub3(Wr, El)), side = norm3(cross3(dir, [0, 0, 1])), fwd = norm3(cross3(side, dir));
  const hr = radii[2] * 1.25, grip = add3(Wr, mul3(dir, hr * 1.1));
  const hk = opt.hand ?? 'fist', hc = opt.handCol;
  const hs = (q) => (hc != null ? q.color(hc).pbr(opt.handPbr?.[0] ?? 0.5, opt.handPbr?.[1] ?? 0) : sk(q));
  if (hk === 'claw') {
    fo.prims.push(hs(S.ellipsoid(hr * 0.95, hr * 1.15, hr * 0.7).at(...add3(Wr, mul3(dir, hr * 0.8))).blend(0.012)));
    for (let i = 0; i < 3; i++) {
      const a = (i - 1) * 0.32, d = norm3(add3(add3(mul3(dir, Math.cos(a)), mul3(side, Math.sin(a) * sx)), mul3(fwd, 0.45)));
      const b = add3(Wr, mul3(dir, hr * 1.4)), e = add3(b, mul3(d, hr * 1.7));
      fo.prims.push(hs(S.capsule(b, e, hr * 0.32, hr * 0.22).blend(0.008)));
      fo.hard.push(spike(e, add3(d, mul3(fwd, 0.6)), hr * 1.0, hr * 0.22, 0x2a2216, mul3(fwd, -1), 0.4).lod(1));
    }
  } else if (hk !== 'none') {
    fo.prims.push(hs(S.ellipsoid(hr * 1.0, hr * 1.2, hr * 0.95).at(...add3(Wr, mul3(dir, hr * 0.95))).blend(0.012)));
    fo.prims.push(hs(S.capsule(add3(add3(Wr, mul3(dir, hr * 1.5)), mul3(side, hr * 0.7)), add3(add3(Wr, mul3(dir, hr * 1.5)), mul3(side, -hr * 0.7)), hr * 0.45).blend(0.01)));
    if (hk === 'gauntlet') fo.prims.push(hs(S.capsule(lerp3(El, Wr, 0.6), add3(Wr, mul3(dir, hr * 0.2)), radii[1] * 1.02, radii[2] * 1.4).blend(0.004)));
  }
  return { up, fo, Sp, El, Wr, dir, side, fwd, grip };
}

// =====================================================================================
//  weapons: built along +Y from the grip at the origin, cutting edge toward +Z
// =====================================================================================
/** the rusted plaguesword: a heavy single-edged iron blade, notched and pitted, a crooked guard, a rag-wrapped grip */
function plagueSword(C, len = 0.52) {
  const out = [], w = 0.052, y0 = 0.075, y1 = y0 + len;
  const edge = [];
  // a heavy single edge, swelling toward the tip, bitten by three deep notches
  for (let i = 0; i <= 12; i++) { const t = i / 12; let x = w * (0.6 + 0.4 * Math.sin(t * Math.PI * 0.85)); if (i === 3 || i === 7 || i === 10) x -= 0.017; edge.push([x, y0 + t * len * 0.92]); }
  const outline = [[-0.016, y0], ...edge, [w * 0.5, y1 - 0.012], [0.004, y1], [-0.012, y1 - 0.05], [-0.018, y0 + len * 0.62], [-0.013, y0 + len * 0.58], [-0.019, y0 + len * 0.5]];
  // pitted iron eaten through with orange-brown rust, darkest along the spine
  const B = rgb(C.blade), R1 = rgb(RUST), R2 = rgb(0xa8642e), G = rgb(0x5a6a3a);
  const rust = (x, y, z) => {
    const n = noise3(x * 30 + 3, y * 30, z * 30), m = noise3(x * 95, y * 95 + 3, z * 95);
    let c = B;
    if (n > 0.38) c = mixRgb(B, m > 0.5 ? R2 : R1, clamp((n - 0.38) * 3.5));
    if (x > w * 0.45 && m < 0.55) c = mixRgb(c, rgb(0x9a968a), 0.45);          // the honed edge still bright in places
    if (m > 0.85) c = mixRgb(c, G, 0.55);
    return c;
  };
  const blade = H.extrude(outline, 0.012, 0.003).rot(0, -90, 0).shade(rust).color(C.blade).pbr(0.55, 0.6);
  const fine = blade.clone(); fine.geo = finer(blade.geo, 0.03);
  out.push(fine.lod(1), blade.from(2));
  out.push(...twoBox(0.13, 0.022, 0.034, 0.006, (q) => q.rot(0, 0, 7).at(0.004, 0.062, 0.006).shade(rusty(IRON, 0.6, 70)).color(IRON).pbr(0.6, 0.6)));
  out.push(H.cyl(0.014, 0.016, 0.11, 6).at(0, 0.0, 0).color(0x4a3a22).shade((x, y) => (Math.sin(y * 170) > 0.2 ? rgb(0x5a4a2e) : rgb(0x3a2a18))).pbr(0.9));
  out.push(H.sphere(0.022, 7).scale(1, 0.8, 1).at(0, -0.065, 0).shade(rusty(IRON, 0.5, 70)).color(IRON).pbr(0.6, 0.6));
  // a drip of filth along the back of the blade
  out.push(H.tube([[-0.004, y0 + len * 0.55, -0.016], [-0.003, y0 + len * 0.45, -0.02], [-0.004, y0 + len * 0.37, -0.018]], [0.004, 0.0035, 0.006], 8, 5).color(SLIME).pbr(0.08).lod(1));
  return out;
}

// =====================================================================================
//  ROT-TALLYMAN: gaunt, pot-bellied, one rheumy eye, one crooked horn; the core infantry, kept cheap
// =====================================================================================
function rotTallyman(def, o = {}) {
  const v = typeof o.variant === 'string' ? o.variant : 'abc'[hashStr(def.id || 'tally') % 3];
  const rnd = rng(hashStr(`${def.id || 'tally'}:${v}`));
  const skin = col(o.skin, 0x7a8a4a), belly = col(o.belly, mix(skin, 0xd8cc8a, 0.5)), boilC = col(o.boil, BOIL), pus = col(o.pus, PUS);
  const skinD = tone(skin, 0.02, -0.06, -0.13), bruise = mix(skin, 0x5a3a4a, 0.5), raw = 0x8a3226, khaki = mix(skin, 0x8a7a4a, 0.45);
  const C = { blade: col(o.blade, 0x5e5a52) };
  // mottled green-khaki hide: olive blotches over the green
  const sk = (q) => q.color(skin).bump(0.0026, 26, 'noise').tint(0.34, 15).pbr(0.62, 0.02);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  // legs: stick-thin and knock-kneed, bony knees, three-toed clawed feet
  for (const sx of [1, -1]) {
    const lg = addLeg(N, sx > 0 ? 'L' : 'R', 'root', sx, [[0.068, 0.46, -0.015], [0.078, 0.265, 0.035], [0.08, 0.06, -0.02], [0.084, 0, 0.0]], [0.036, 0.024, 0.019], sk,
      { detail: 0.78, minRes: 22, muscle: 0.7, foot: { kind: 'claw', len: 0.09, w: 0.026, toes: 3, clawLen: 0.028, spread: 0.45 } });
    lg.up.prims.push(sk(S.sphere(0.03).at(...add3(lg.K, [0, 0.004, 0.012])).blend(0.012)));                         // the knobbed knee
    lg.lo.prims.push(S.ellipsoid(0.024, 0.045, 0.024).at(...add3(lg.K, [0, -0.07, -0.012])).color(skinD).paint(0.016));
    lg.lo.prims.push(...sore({ p: add3(lerp3(lg.K, lg.A, 0.4), [sx * 0.016, 0, 0.012]), n: norm3([sx, 0, 0.6]) }, 0.01));
  }
  // torso: a starved rib cage and bony yoke above, a swollen hanging gut below
  const torso = N('torso', 'root', [0, 0.46, -0.01], { rig: 'torso', detail: 0.78, minRes: 22 });
  const BC = [0, 0.585, 0.08], WZ = 0.212;           // the gut's centre; the front of the gut at the wound
  {
    const p = torso.prims;
    p.push(sk(S.ellipsoid(0.085, 0.065, 0.07).at(0, 0.49, -0.015)));                                    // narrow pelvis
    p.push(sk(S.ellipsoid(0.065, 0.09, 0.055).at(0, 0.62, -0.04).blend(0.05)));                         // pinched waist behind the gut
    p.push(sk(S.ellipsoid(0.1, 0.095, 0.072).rot(18, 0, 0).at(0, 0.755, -0.025).blend(0.045)));         // rib cage
    p.push(sk(S.ellipsoid(0.15, 0.04, 0.062).rot(14, 0, 0).at(0, 0.83, -0.04).blend(0.035)));           // narrow bony yoke
    p.push(sk(S.ellipsoid(0.09, 0.06, 0.06).at(0, 0.845, -0.075).blend(0.05)));                          // the hunch
    for (const sx of [1, -1]) {
      for (let i = 0; i < 4; i++) p.push(S.capsule([sx * 0.025, 0.8 - i * 0.03, 0.06 - i * 0.004], [sx * 0.095, 0.775 - i * 0.034, 0.025 - i * 0.004], 0.007).color(tone(skin, 0, -0.04, 0.05)).paint(0.004, 0.003));   // ribs pressing through
      p.push(sk(S.sphere(0.024).at(sx * 0.07, 0.835, 0.02).blend(0.02)));                                // collar-bone knobs
    }
    for (let i = 0; i < 6; i++) p.push(S.sphere(0.014).at(0, 0.85 - i * 0.055, -0.105 + i * 0.012).color(skinD).blend(0.01));   // spine knobs
    p.push(S.ellipsoid(0.06, 0.05, 0.04).at(-0.03, 0.77, 0.055).color(bruise).paint(0.03));
    for (const sx of [1, -1]) {
      p.push(sk(S.ellipsoid(0.045, 0.055, 0.02).rot(0, sx * 20, sx * 15).at(sx * 0.06, 0.79, -0.085).blend(0.02)));      // shoulder blades
      p.push(S.ellipsoid(0.05, 0.06, 0.05).at(sx * 0.07 + 0.01, 0.72 + sx * 0.05, -0.07).color(khaki).paint(0.03));     // khaki blotches
    }
    // a rag loin-wrap under the gut
    p.push(S.torus(0.085, 0.014).scale(1).at(0, 0.49, -0.015).color(0x4a3e22).pbr(0.9).tint(0.2, 30).blend(0.006));
    torso.hard.push(H.sheet(0.085, 0.16, 3, 4, (u, vv) => [Math.sin(vv * 8 + u * 3) * 0.006, 0, (1 - vv) * 0.02 + Math.sin(u * 9) * 0.003]).at(0, 0.42, 0.075).color(0x4a3e22).pbr(0.9)
      .shade((x, y) => (y < -0.05 && Math.sin(x * 140) > 0.4 ? rgb(0x2e2614) : null)));
    torso.hard.push(H.sheet(0.1, 0.13, 3, 4, (u, vv) => [Math.sin(vv * 7 + u * 2) * 0.006, 0, -(1 - vv) * 0.02]).at(0, 0.43, -0.09).color(0x4a3e22).pbr(0.9));
  }
  // the pot gut: tight, pale and veined, sagging over the loin-wrap, split by a weeping wound
  {
    const p = torso.prims;
    p.push(sk(S.ellipsoid(0.135, 0.13, 0.132).at(...BC).blend(0.05)));
    p.push(sk(S.ellipsoid(0.11, 0.07, 0.1).at(0, 0.515, 0.09).blend(0.04)));                                // the sag
    p.push(S.ellipsoid(0.115, 0.11, 0.09).at(0, 0.585, 0.15).color(belly).tint(0.18, 10).paint(0.09));           // stretched pale skin
    p.push(S.ellipsoid(0.04, 0.045, 0.03).at(0.075, 0.64, 0.17).color(bruise).paint(0.025));
    for (let i = 0; i < 6; i++) { const a = -1.1 + i * 0.44; p.push(S.capsule([Math.sin(a) * 0.08, 0.66 + (i % 2) * 0.02, 0.17 + Math.cos(a) * 0.03], [Math.sin(a) * 0.11, 0.56 - (i % 3) * 0.02, 0.15 + Math.cos(a) * 0.04], 0.0025).color(0x5a6a5a).paint(0.002, 0.0012)); }   // veins
    p.push(S.sphere(0.012).at(-0.005, 0.54, WZ - 0.018).color(0x2a1a10).cut(0.004));                            // a sunken navel
    // the wound: a long ragged split, raw red lips, dark wet depths
    p.push(S.ellipsoid(0.024, 0.06, 0.04).rot(0, 0, -22).at(0.035, 0.605, WZ + 0.004).color(0x2a0806).cut(0.008));
    p.push(S.ellipsoid(0.036, 0.074, 0.03).rot(0, 0, -22).at(0.035, 0.605, WZ - 0.004).color(raw).paint(0.012, 0.004));
    for (let i = 0; i < 6; i++) { const t = (i / 5 - 0.5) * 2, sd = i % 2 ? 1 : -1; p.push(S.sphere(0.006).at(0.035 + t * -0.022 + sd * 0.022, 0.605 + t * 0.055, WZ - 0.002).color(0x5a1a12).blend(0.004)); }   // the torn lip
  }
  // the gut-wound's guts are their own node so they throb and wobble
  const bellyN = N('belly', 'torso', [0.035, 0.6, WZ], { rig: 'belly', detail: 1, minRes: 29 });
  bellyN.prims.push(...[[0.042, 0.63, 0], [0.032, 0.6, 1], [0.024, 0.572, 2]].map(([x, y, i]) => S.torus(0.013, 0.008).rot(70, 0, 25 - i * 20).at(x, y, WZ - 0.006).color(tone(GUT, 0.0, -0.05, (i - 1) * 0.05)).pbr(0.16)));
  bellyN.hard.push(H.tube([[0.022, 0.56, WZ + 0.006], [0.02, 0.53, WZ + 0.002], [0.018, 0.5, WZ - 0.01]], [0.005, 0.004, 0.006], 8, 5).color(0xd8c86a).pbr(0.05).lod(1));    // weeping pus
  bellyN.hard.push(H.tube([[0.05, 0.57, WZ - 0.002], [0.054, 0.54, WZ - 0.008], [0.052, 0.52, WZ - 0.02]], [0.004, 0.003, 0.005], 8, 5).color(0xb8c060).pbr(0.05).lod(1));
  if (v === 'c') bellyN.hard.push(H.tube([[0.03, 0.58, WZ], [0.04, 0.55, WZ + 0.02], [0.02, 0.51, WZ + 0.025], [-0.01, 0.48, WZ + 0.01], [0.0, 0.45, WZ - 0.01]], [0.012, 0.012, 0.011, 0.01], 16, 7).shade((x, y) => (Math.sin(y * 300) > 0.6 ? rgb(tone(GUT, 0, 0, -0.1)) : null)).color(GUT).pbr(0.14));
  // boils and open sores over the gut (clear of the wound), the chest, back and shoulders
  const nearWound = (s) => Math.abs(s.p[0] - 0.035) < 0.06 && Math.abs(s.p[1] - 0.6) < 0.08 && s.p[2] > 0.12;
  torso.prims.push(...scatter(torso.prims, v === 'b' ? 9 : 6, rnd, { y0: 0.5, y1: 0.7, axis: [0, 0.08], a0: -1.4, arc: 2.8 }, (s, i) => (nearWound(s) ? [] : i % 3 === 2 ? sore(s, 0.011) : boil(s, 0.009 + rnd() * 0.01, boilC, pus))));
  torso.prims.push(...scatter(torso.prims, v === 'b' ? 11 : 8, rnd, { y0: 0.68, y1: 0.86, axis: [0, -0.04] }, (s, i) => (i % 4 === 3 ? sore(s, 0.009) : boil(s, 0.007 + rnd() * 0.008, boilC, pus))));
  // head: thrust forward on a scrawny neck, a long drooping skull, one great rheumy eye, a drooling grin, one crooked horn
  const HY = 0.93, HZ = 0.075;
  const head = N('head', 'torso', [0, 0.86, -0.01], { rig: 'head', detail: 1.15, minRes: 30 });
  {
    const p = head.prims;
    p.push(sk(S.capsule([0, 0.83, -0.04], [0, 0.895, 0.04], 0.03, 0.028)));                              // scrawny neck
    p.push(sk(S.ellipsoid(0.058, 0.066, 0.064).rot(-14, 0, 0).at(0, HY + 0.012, HZ - 0.01).blend(0.03)));
    p.push(sk(S.ellipsoid(0.054, 0.04, 0.048).at(0, HY - 0.034, HZ + 0.026).blend(0.03)));                // drooping jowls
    p.push(sk(S.ellipsoid(0.05, 0.022, 0.03).at(0, HY + 0.038, HZ + 0.04).blend(0.02)).color(skinD));      // heavy brow
    // the single eye socket in the middle of the face, swollen lids, a raw red rim
    p.push(S.sphere(0.031).at(0, HY + 0.012, HZ + 0.058).color(0x2a1a10).cut(0.006));
    p.push(S.torus(0.03, 0.006).rot(90, 0, 0).at(0, HY + 0.012, HZ + 0.062).color(0x9a4a3a).pbr(0.3).blend(0.006));
    p.push(sk(S.ellipsoid(0.038, 0.016, 0.022).rot(-25, 0, 0).at(0, HY + 0.036, HZ + 0.062).blend(0.008)).color(mix(skin, 0x8a5a4a, 0.35)));   // the drooping upper lid
    p.push(sk(S.ellipsoid(0.033, 0.011, 0.02).rot(20, 0, 0).at(0, HY - 0.013, HZ + 0.068).blend(0.008)).color(mix(skin, 0x9a5a4a, 0.45)));      // the raw lower lid
    // nose slits and a wide lipless mouth
    for (const sx of [1, -1]) p.push(S.ellipsoid(0.004, 0.009, 0.006).rot(0, 0, sx * 20).at(sx * 0.007, HY - 0.024, HZ + 0.08).color(0x1a0a06).cut(0.002));
    p.push(S.ellipsoid(0.044, 0.01, 0.03).at(0, HY - 0.047, HZ + 0.063).color(MAWD).cut(0.004));
    // a milky, rheumy eye: a clouded pupil, a yellowed bloodshot white
    head.hard.push(eyeball(0.026, { iris: col(o.eye, 0xd8a838), rim: 0x6a4a1a, pupil: 0x4a5448, white: 0xd8d098, veins: 0xb83a2a, pupilR: 0.2 }).at(0, HY + 0.012, HZ + 0.05));
    head.hard.push(H.tube([[0.014, HY - 0.012, HZ + 0.076], [0.018, HY - 0.035, HZ + 0.08], [0.016, HY - 0.058, HZ + 0.078]], [0.0035, 0.003, 0.0045], 8, 5).color(0xd8d0a0).pbr(0.05).lod(1));   // the weeping eye
    // the horn: one, long and crooked, off-centre (the variant picks its crook), ringed bone darkening to the root
    const hx = v === 'a' ? 0.014 : -0.016, k = v === 'b' ? -1 : 1;
    head.hard.push(...horn([[hx, HY + 0.052, HZ + 0.012], [hx + 0.004 * k, HY + 0.1, HZ + 0.026], [hx + 0.026 * k, HY + 0.14, HZ + 0.008], [hx + 0.02 * k, HY + 0.18, HZ - 0.03], [hx + 0.044 * k, HY + 0.205, HZ - 0.05]], 0.02, [0x3a3020, 0x9a8a62, 0xd8ccA8], { rings: 10 }));
    p.push(sk(S.sphere(0.024).at(hx, HY + 0.05, HZ + 0.012).blend(0.015)).color(skinD));
    // long ragged ears and boils on the scalp
    for (const sx of [1, -1]) p.push(sk(S.ellipsoid(0.008, 0.03, 0.016).rot(10, 0, sx * -62).at(sx * 0.066, HY + 0.008, HZ - 0.018).blend(0.01)));
    p.push(...scatter(p, 3, rnd, { y0: HY - 0.01, y1: HY + 0.05, axis: [0, HZ - 0.01], a0: Math.PI * 0.5, arc: Math.PI }, (s) => boil(s, 0.006 + rnd() * 0.004, boilC, pus)));
  }
  const jaw = N('jaw', 'head', [0, HY - 0.03, HZ + 0.01], { rig: 'jaw', detail: 1.15, minRes: 30 });
  jaw.prims.push(sk(S.ellipsoid(0.042, 0.02, 0.042).at(0, HY - 0.06, HZ + 0.038)));
  jaw.prims.push(S.ellipsoid(0.03, 0.006, 0.02).at(0, HY - 0.05, HZ + 0.064).color(0x5a1a14).paint(0.004));
  for (let i = 0; i < 5; i++) { const x = (i - 2) * 0.012; jaw.hard.push(spike([x, HY - 0.052, HZ + 0.066 - Math.abs(x) * 0.4], [0, 1, 0.1], 0.011 + (i % 2) * 0.005, 0.0032, 0xc8bc8a, [0, 0, 1], 0.1).lod(1)); }
  jaw.hard.push(H.tube([[-0.012, HY - 0.06, HZ + 0.07], [-0.014, HY - 0.085, HZ + 0.075], [-0.012, HY - 0.11, HZ + 0.07]], [0.004, 0.003, 0.0055], 8, 5).color(0xc8d090).pbr(0.04).lod(1));   // drool
  // arms: long, bone-thin, knobbed elbows, three-taloned hands; the sword in the right
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', X = sideX(sx);
    const A = addArm(N, nm, 'torso', [X([0.135, 0.81, -0.04]), X([0.165, 0.625, -0.02]), X([0.16, 0.44, 0.05])], [0.026, 0.019, 0.016], sk,
      { hand: 'claw', detail: 0.82, minRes: 26 });
    A.up.prims.push(S.sphere(0.028).at(...add3(A.Sp, [sx * 0.012, 0.012, 0])).color(skinD).blend(0.018));    // bony shoulder knob
    A.fo.prims.push(sk(S.sphere(0.023).at(...add3(A.El, [0, 0, -0.008])).blend(0.01)));                      // the knobbed elbow
    A.fo.prims.push(...boil({ p: add3(lerp3(A.El, A.Wr, 0.42), [sx * 0.017, 0, 0.0]), n: [sx, 0, 0] }, 0.009, boilC, pus));
    A.up.prims.push(S.ellipsoid(0.022, 0.05, 0.02).at(...add3(lerp3(A.Sp, A.El, 0.5), [sx * 0.012, 0, 0.01])).color(khaki).paint(0.012));
    if (sx < 0) {
      const wn = N('weapon', `fore${nm}`, A.grip, { rig: 'weapon', detail: 1 });
      wn.hard = plagueSword(C).map((q) => q.rot(62, 0, 0).at(...A.grip));
    }
  }
  // flies: a few circling the head, close up only
  const fl = N('flies', 'head', [0, HY + 0.05, HZ], { rig: 'flies', detail: 1 });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2, q = [Math.cos(a) * 0.12, HY + 0.05 + (i - 1) * 0.03, HZ + Math.sin(a) * 0.12];
    fl.hard.push(H.sphere(0.006, 5).scale(1, 0.8, 1.4).at(...q).color(0x101410).pbr(0.3).lod(1));
    for (const s of [1, -1]) fl.hard.push(H.sphere(0.006, 4).scale(1.4, 0.15, 0.8).at(q[0] + s * 0.006, q[1] + 0.003, q[2]).color(0xc8d0c0).pbr(0.1).lod(1));
  }
  return { kind: 'plague.tally', attack: 'swing', hold: 'one', variant: v, nodes: finish(N.nodes) };
}

// =====================================================================================
//  MITE-SWARM: a heap of 6-9 tiny round imps, each its own node
// =====================================================================================
function mite(rnd, r, C, k) {
  const prims = [], hard = [];
  const sk = (q) => q.color(C.skin).bump(0.0015, 50, 'noise').tint(0.24, 22).pbr(0.5, 0.02);
  const squat = 0.86 + rnd() * 0.12;
  prims.push(sk(S.ellipsoid(r, r * squat, r * 0.96)));
  prims.push(sk(S.ellipsoid(r * 0.8, r * 0.5, r * 0.75).at(0, -r * 0.42, r * 0.12).blend(r * 0.3)));                     // the sagging paunch
  prims.push(S.ellipsoid(r * 0.75, r * 0.62 * squat, r * 0.5).at(0, -r * 0.28, r * 0.55).color(C.belly).paint(r * 0.25));   // pale belly
  prims.push(S.sphere(r * 0.07).at(0, -r * 0.38, r * 0.86).color(0x3a2a1a).cut(r * 0.03));                                 // navel
  for (let i = 0; i < 2; i++) prims.push(S.torus(r * 0.55, r * 0.035).rot(90, 0, 0).scale(1).at(0, r * (0.0 - i * 0.12), r * 0.25).color(tone(C.skin, 0, 0, -0.12)).paint(r * 0.04, -r * 0.01));   // fat folds
  // the grin: a wide carved mouth from cheek to cheek, gums, crooked teeth above and below, a lolling tongue on most
  const grin = 0.72 + rnd() * 0.22, my = r * (0.0 + rnd() * 0.1);
  prims.push(S.ellipsoid(r * grin, r * 0.22, r * 0.42).rot(-6, 0, 0).at(0, my, r * 0.76).color(MAWD).cut(r * 0.08));
  prims.push(S.ellipsoid(r * grin * 1.05, r * 0.28, r * 0.36).rot(-6, 0, 0).at(0, my, r * 0.78).color(0x7a2a24).paint(r * 0.06));
  for (const sx of [1, -1]) prims.push(sk(S.sphere(r * 0.2).at(sx * r * grin * 0.85, my + r * 0.12, r * 0.62).blend(r * 0.1)));   // grinning cheeks
  if (rnd() < 0.7) {
    const tx = (rnd() - 0.5) * r * 0.4, tl = r * (0.35 + rnd() * 0.3);
    prims.push(S.capsule([tx, my - r * 0.05, r * 0.75], [tx * 1.3, my - r * 0.1 - tl * 0.6, r * 0.9 + tl * 0.45], r * 0.13, r * 0.1).color(0xc85a62).pbr(0.2).blend(r * 0.04));
    prims.push(S.sphere(r * 0.11).at(tx * 1.3, my - r * 0.1 - tl * 0.6, r * 0.9 + tl * 0.45).color(0xd8707a).pbr(0.2).blend(r * 0.04));
  }
  for (let i = 0; i < 7; i++) { const x = (i / 6 - 0.5) * grin * 1.5 * r; if (rnd() < 0.18) continue; hard.push(spike([x, my + r * 0.16, r * 0.86 - Math.abs(x) * 0.5], [(rnd() - 0.5) * 0.4, -1, 0.25], r * (0.16 + rnd() * 0.1), r * 0.06, 0xe8dcb0, [0, 0, 1], 0.1).lod(1)); }
  for (let i = 0; i < 4; i++) { const x = (i / 3 - 0.5) * grin * 1.1 * r; hard.push(spike([x, my - r * 0.16, r * 0.86 - Math.abs(x) * 0.5], [0, 1, 0.25], r * 0.15, r * 0.055, 0xd8cca0, [0, 0, 1], 0.1).lod(1)); }
  // eyes: one, two or three, bulging and yellow; a pair of curling horns, or one
  const ne = rnd() < 0.35 ? 1 : rnd() < 0.8 ? 2 : 3;
  for (let i = 0; i < ne; i++) {
    const ex = ne === 1 ? 0 : (i / (ne - 1) - 0.5) * r * 0.75, ey = r * (0.42 + (ne === 3 && i === 1 ? 0.15 : 0)), ez = Math.sqrt(Math.max(0, r * r - ex * ex - ey * ey)) * 0.92;
    const er = r * (ne === 1 ? 0.3 : 0.2);
    prims.push(sk(S.sphere(er * 1.25).at(ex, ey, ez - er * 0.25).blend(r * 0.08)));
    prims.push(sk(S.ellipsoid(er * 1.3, er * 0.5, er * 0.8).rot(-20, 0, (i - (ne - 1) / 2) * -25).at(ex, ey + er * 0.9, ez).blend(r * 0.05)).color(tone(C.skin, 0, 0, -0.1)));   // a mischievous brow
    hard.push(eyeball(er, { iris: C.eye, white: 0xe8e0a8, pupilR: 0.3 }, 10).at(ex, ey, ez + er * 0.12));
  }
  const nh = rnd() < 0.7 ? 2 : 1, hc = [0x4a3a26, 0x9a8460, 0xd8c8a0];
  for (let i = 0; i < nh; i++) {
    const sx = nh === 1 ? (rnd() < 0.5 ? 1 : -1) : i ? -1 : 1, X = sideX(sx), L = r * (0.38 + rnd() * 0.3);
    const b0 = X([r * 0.5, r * 0.68, r * 0.05]);
    hard.push(...horn([b0, add3(b0, X([L * 0.45, L * 0.45, -L * 0.1])), add3(b0, X([L * 0.75, L * 0.95, -L * 0.15])), add3(b0, X([L * 0.6, L * 1.35, -L * 0.05]))], r * 0.12, hc, { rings: 5 }));
  }
  // stubby arms, some waving, some clutching forward; stubby feet under
  for (const sx of [1, -1]) {
    const wave = rnd() < 0.35;
    const sh = [sx * r * 0.78, -r * 0.05, r * 0.2], hd = wave ? [sx * r * (1.15 + rnd() * 0.2), r * (0.45 + rnd() * 0.3), r * 0.3] : [sx * r * (1.0 + rnd() * 0.3), -r * (0.25 + rnd() * 0.3), r * (0.75 + rnd() * 0.3)];
    prims.push(sk(S.capsule(sh, hd, r * 0.18, r * 0.14).blend(r * 0.1)), sk(S.sphere(r * 0.18).at(...hd).blend(r * 0.05)));
    const fd = wave ? [sx * 0.3, 1, 0.3] : [0, -0.4, 1];
    for (let f = 0; f < 3; f++) hard.push(spike(add3(hd, [sx * r * 0.07 * (f - 1), 0, r * 0.1]), add3(fd, [sx * 0.25 * (f - 1), 0, 0]), r * 0.16, r * 0.045, 0x2a2216, [0, -1, 0], 0.3).lod(1));
    prims.push(sk(S.ellipsoid(r * 0.22, r * 0.14, r * 0.3).at(sx * r * 0.42, -r * squat * 0.92, r * 0.3).blend(r * 0.12)));
  }
  // a few boils and a weeping sore
  for (let i = 0; i < 2 + Math.floor(rnd() * 3); i++) {
    const a = rnd() * Math.PI * 2, b = rnd() * 1.2 - 0.3, n = [Math.cos(b) * Math.sin(a), Math.sin(b), Math.cos(b) * Math.cos(a) * 0.7 - 0.3];
    const nn = norm3(n); prims.push(...(i === 2 ? sore({ p: mul3(nn, r * 0.97), n: nn }, r * 0.14) : boil({ p: mul3(nn, r * 0.95), n: nn }, r * (0.1 + rnd() * 0.07), 0xb8604a)));
  }
  return { prims, hard };
}
/** a broad-brimmed hat with a tall red-and-white plume (the leader of the heap wears it) */
function plumedHat(r) {
  const hard = [], top = r * 0.95;
  hard.push(H.cyl(r * 0.95, r * 1.0, r * 0.1, 18).at(0, top, 0).color(0x3a2a1c).pbr(0.85));
  hard.push(H.cyl(r * 0.5, r * 0.6, r * 0.38, 14).at(0, top + r * 0.22, 0).color(0x3a2a1c).pbr(0.85));
  hard.push(H.torus(r * 0.56, r * 0.06, 14, 5).rot(90, 0, 0).at(0, top + r * 0.1, 0).color(0x8a2a2a).pbr(0.7));
  const stripe = (x, y) => (Math.sin(y * 260) > 0.1 ? rgb(0xa82a32) : rgb(0xe8e0d0));
  for (const [ry, h, bend] of [[-25, 2.2, 1.0], [10, 1.9, 0.8], [35, 1.5, 1.2]]) {
    // a tapering plume curling back over the brim
    hard.push(H.sheet(r * 0.36, r * h, 2, 8, (u, vv) => [(u - 0.5) * r * 0.36 * (Math.sin(vv * Math.PI) * 0.5 - 0.5), 0, -Math.sin(vv * 1.7) * r * h * 0.55 * bend + Math.abs(u - 0.5) * r * 0.12]).shade(stripe).color(0xe8e0d0).pbr(0.8)
      .rot(-25, ry, 0).at(r * 0.15, top + r * 0.25 + r * h * 0.45, -r * 0.35));
  }
  return hard;
}
function miteSwarm(def, o = {}) {
  const v = typeof o.variant === 'string' ? o.variant : '';
  const rnd = rng(hashStr(`${def.id || 'mites'}:mites:${v}`));
  const n = Math.round(clamp(Number.isFinite(o.count) ? o.count : 7 + Math.floor(rnd() * 3), 6, 9));
  const skin = col(o.skin, 0x8aa04a);
  const tints = [skin, mix(skin, 0xb8b88a, 0.4), mix(skin, 0xb08a90, 0.4), tone(skin, 0.03, -0.05, 0.05)];
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  // the heap: a ground ring, a second tier sat in the gaps, one on top (the hat-wearer)
  const spots = [];
  const ground = Math.min(5, n - 2), tier2 = Math.min(3, n - ground - 1);
  for (let i = 0; i < ground; i++) { const a = (i / ground) * Math.PI * 2 + rnd() * 0.5, rr = 0.16 + rnd() * 0.04, r = 0.078 + rnd() * 0.022; spots.push({ x: Math.sin(a) * rr, z: Math.cos(a) * rr * 0.85 + 0.02, y: r * 0.92, r, tier: 0 }); }
  for (let i = 0; i < tier2; i++) { const a = (i / tier2) * Math.PI * 2 + 0.7 + rnd() * 0.4, rr = 0.075 + rnd() * 0.03, r = 0.07 + rnd() * 0.016; spots.push({ x: Math.sin(a) * rr, z: Math.cos(a) * rr * 0.85 + 0.02, y: 0.2 + r * 0.6, r, tier: 1 }); }
  const t2 = spots.filter((q) => q.tier === 1), cx = t2.reduce((a, q) => a + q.x, 0) / (t2.length || 1), cz = t2.reduce((a, q) => a + q.z, 0) / (t2.length || 1);
  while (spots.length < n) { const r = 0.068 + rnd() * 0.012; spots.push({ x: cx + (rnd() - 0.5) * 0.03, z: cz + (rnd() - 0.5) * 0.03, y: 0.29 + r * 0.6, r, tier: 2 }); }
  // the tower some heaps build (the animator picks which): the rearmost ground mite is the base and the upper mites
  // climb onto it one atop another, the hat-wearer last. Each climber's offset from its heap seat is filed on the rig.
  const base = spots.filter((q) => q.tier === 0).reduce((a, q) => (q.z < a.z ? q : a));
  const climbers = spots.map((q, i) => [q, i]).filter(([q]) => q.tier > 0).sort((a, b) => a[0].tier - b[0].tier).slice(-3);
  const stack = [];
  let ty = base.y + base.r * 0.95;
  for (const [q, i] of climbers) {
    const y = ty + q.r * 0.82;
    stack.push([i, +(base.x - q.x).toFixed(4), +(y - q.y).toFixed(4), +(base.z - q.z).toFixed(4)]);
    ty = y + q.r * 0.8;
  }
  spots.forEach((s, i) => {
    const C = { skin: tone(tints[i % tints.length], (rnd() - 0.5) * 0.04, (rnd() - 0.5) * 0.1, (rnd() - 0.5) * 0.1), belly: col(o.belly, mix(skin, 0xe0d8b0, 0.55)), eye: [0xd8c040, 0xe8a030, 0xc8d050][i % 3] };
    const m = mite(rnd, s.r, C, i);
    if (s.tier === 2) m.hard.push(...plumedHat(s.r));
    // face outward and forward, mostly toward the front; climbers sit upright
    const yaw = Math.atan2(s.x, Math.max(0.05, s.z + 0.08)) / DEG * 0.7 + (rnd() - 0.5) * 30, tilt = s.tier ? (rnd() - 0.5) * 10 : (rnd() - 0.5) * 12;
    const piv = [s.x, s.y - s.r * 0.9, s.z];
    const nd = N(`mite${i}`, 'root', piv, { rig: 'mites', detail: 0.85, minRes: 26 });
    nd.prims = flat(m.prims).map((q) => q.rot(0, yaw, tilt).at(s.x, s.y, s.z));
    nd.hard = flat(m.hard).map((q) => q.rot(0, yaw, tilt).at(s.x, s.y, s.z));
  });
  return { kind: 'plague.mites', attack: 'bite', count: n, stack: JSON.stringify(stack), nodes: finish(N.nodes) };
}

// =====================================================================================
//  animation
// =====================================================================================
const bellK = (k) => Math.sin(clamp(k) * Math.PI);
/** a rig key outside animate's single set is filed as a list: its first node */
const one = (x) => (Array.isArray(x) ? x[0] : x);
/** legs of a two-legged walker: rate (rad/s), stride, knee lift; returns the gait phase */
function legsWalk(rig, c, base, rate, stride, lift, bend0 = 0.08) {
  const { R } = base, L = rig.legs || [], Sh = rig.shins || [], k = c.moving ? 1 : 0, gait = c.t * rate + (c.phase || 0);
  for (let i = 0; i < 2; i++) {
    const sg = i ? -1 : 1;
    R(L[i], -Math.sin(gait) * sg * stride * k);
    R(Sh[i], k * (bend0 + Math.max(0, Math.cos(gait) * sg) * lift));
  }
  return gait;
}
/** a slower fall: knees fold, then the body pitches forward onto its face (dir 1) or back (dir -1) */
function slump(rig, inner, c, base, dir = 1, lie = 0.06) {
  if (c.dead <= 0) { inner.rotation.x = 0; inner.rotation.z = 0; return false; }
  const s = inner.scale.y || 1, k1 = clamp(c.dead * 4), k2 = clamp((c.dead * 2 - 0.3) / 0.7), e2 = k2 * k2 * (3 - 2 * k2);
  const kneel = k1 * (1 - e2) ;
  (rig.legs || []).forEach((l) => { l.rotation.x -= 0.5 * kneel; });
  (rig.shins || []).forEach((l) => { l.rotation.x += 1.3 * kneel; });
  inner.rotation.x = dir * e2 * Math.PI / 2 * 0.96;
  inner.position.y = (-0.18 * kneel + lie * e2 - Math.max(0, c.dead - 0.6) * 0.6) * s;
  if (rig.head) rig.head.rotation.x += 0.4 * k1;
  return true;
}

/** tallyman: a sluggish droning march, swaying on every step, nodding the count, gut wobbling */
function tallyAnim(rig, inner, c, base) {
  const { R, P } = base, t = c.t, ph = c.phase || 0, k = c.moving ? 1 : 0, s = inner.scale.y || 1;
  const gait = legsWalk(rig, c, base, 5.4, 0.4, 0.55, 0.1);
  const step = Math.sin(gait), idle = Math.sin(t * 1.3 + ph), lilt = 0.5 + 0.5 * Math.sin(ph * 3.1);   // each one sways its own way
  const A = rig.arms || [], F = rig.forearms || [];
  let tx = 0.1 + k * 0.08, ty = -step * 0.06 * k, tz = step * 0.1 * k + idle * 0.02;
  if (c.atk >= 0) {
    base.upperBody(rig, c, 'swing');
    if (rig.torso) { rig.torso.rotation.x += 0.08; rig.torso.rotation.z += idle * 0.02; }
  } else {
    // the sword arm drags low and forward; the free arm swings limply against the march
    R(A[1], -0.15 - k * 0.12 + step * 0.06 * k, 0, -0.05); R(F[1], -0.55 - k * 0.1);
    R(A[0], step * 0.32 * k + idle * 0.03, 0, 0.06 + 0.03 * lilt); R(F[0], -0.25 - 0.12 * Math.max(0, step) * k);
    R(rig.torso, tx, ty, tz);
  }
  // the count: the head nods on each footfall and the jaw drones out numbers
  const chant = Math.max(0, Math.sin(t * (6.5 + lilt) + ph)) * (0.5 + 0.5 * Math.max(0, Math.sin(t * 0.9 + ph * 2)));
  R(rig.head, -0.12 + (k ? Math.abs(step) * 0.16 : idle * 0.05), Math.sin(t * 0.5 + ph) * 0.15 * (1 - k), -step * 0.08 * k + (lilt - 0.5) * 0.15);
  R(rig.jaw, c.atk >= 0 ? 0.35 * bellK(c.atk) : 0.04 + chant * 0.16);
  // the belly breathes and jiggles a beat behind the step
  const b = one(rig.belly);
  if (b) { const j = Math.sin(gait * 2 - 0.8) * 0.15 * k, br = Math.sin(t * 2.4 + ph) * 0.12; b.scale.set(1 + br, 1 + j + br * 0.5, 1 + br); }
  // flies wheel about the head
  const f = one(rig.flies);
  if (f) R(f, Math.sin(t * 3 + ph) * 0.3, t * 4.2 + ph, Math.cos(t * 2.3 + ph) * 0.25);
  inner.position.y = k * Math.abs(Math.cos(gait)) * 0.018 * s;
  if (c.dead > 0) {
    if (b) b.scale.setScalar(1 - 0.12 * clamp(c.dead * 2));     // the gut sags out as it dies
    slump(rig, inner, c, base, 1, 0.1);
  } else { inner.rotation.x = 0; inner.rotation.z = 0; }
}
/** the heap: each mite squashes, wobbles and giggles on its own beat; they bounce along together and pile in to bite.
 *  About one heap in three has built a tower: the upper mites stand one atop another on the rearmost (rig.stack lists
 *  each climber's offset from its heap seat); the tower sways, its top lunges on the bite and it topples when it dies. */
function mitesAnim(rig, inner, c, base) {
  const { R, P } = base, t = c.t, ph = c.phase || 0, k = c.moving ? 1 : 0;
  inner.rotation.x = 0; inner.rotation.z = 0; inner.position.y = 0;
  if (!rig._stack) { try { rig._stack = new Map(JSON.parse(rig.stack || '[]').map(([i, x, y, z], h) => [i, [x, y, z, h + 1]])); } catch { rig._stack = new Map(); } }
  const tower = Math.floor((ph * 7.31) % 3) === 0;
  const sway = Math.sin(t * 1.7 + ph) * 0.05 + (k ? Math.sin(t * 8.5 + ph) * 0.03 : 0);
  (rig.mites || []).forEach((m, i) => {
    const r = m.userData.rest, q = ph + i * 1.93, front = r[5] > 0.05, top = r[4] > 0.12;
    const giggle = Math.max(0, Math.sin(t * 1.1 + q * 1.7)) ** 3;                          // fits of giggling now and then
    let sq = 1 + Math.sin(t * 4.5 + q) * 0.05 + Math.sin(t * 21 + q) * 0.05 * giggle;
    let dx = 0, dy = 0, dz = 0, rx = Math.sin(t * 17 + q) * 0.12 * giggle, ry = Math.sin(t * 0.8 + q) * 0.35, rz = Math.sin(t * 2.6 + q) * 0.14;
    const st = tower ? rig._stack.get(i) : null;
    if (st) {
      // up on the tower: the whole column leans together, more the higher it goes
      const h = st[3], lean = sway * h;
      dx = st[0] + lean * st[1] * 0.9; dy = st[1]; dz = st[2];
      rz = -lean * 0.8 + Math.sin(t * 2.6 + q) * 0.05; ry *= 0.4; rx *= 0.5; sq = 1 + (sq - 1) * 0.5;
    }
    if (k) {
      const hop = Math.abs(Math.sin(t * 8.5 + q));
      if (st) dy += hop * 0.012; else { dy += hop * (top ? 0.03 : 0.05); sq *= 1 - (1 - hop) * 0.12; rx += Math.sin(t * 8.5 + q) * 0.25; dz += Math.cos(t * 8.5 + q) * 0.015; }
    }
    if (c.atk >= 0) {
      const a = clamp((c.atk - (i % 3) * 0.08) / 0.8), lunge = bellK(a);
      if (st) { dz += lunge * 0.05 * st[3]; rx += lunge * 0.25 * st[3]; }
      else if (front || top) { dz += lunge * (top ? 0.18 : 0.12); dy += lunge * (top ? 0.08 : 0.02); rx += lunge * 0.6; sq *= 1 + Math.sin(a * Math.PI * 4) * 0.12; }
      else { sq *= 1 + Math.sin(a * Math.PI * 3) * 0.1; rz += Math.sin(a * 10) * 0.2; }
    }
    if (c.dead > 0) {
      // the tower topples first; then they burst and spill: each flattens into a puddle and slides away from the heap
      if (st) { const f = clamp(c.dead * 2.5), e = f * f; dx += e * 0.12 * st[3]; dy -= e * st[1]; dz += e * 0.04 * st[3]; rz -= e * 1.4; }
      const d = clamp(c.dead * 1.6 - (i % 4) * 0.08), e = d * d * (3 - 2 * d);
      sq = lerp(sq, 0.28, e); dx += r[3] * 0.6 * e; dz += r[5] * 0.6 * e; dy -= (st ? 0 : r[4] * e); rx *= 1 - e; rz += (i % 2 ? 1 : -1) * 0.4 * e;
      dy -= Math.max(0, c.dead - 0.8) * 0.1;
    }
    m.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
    P(m, dx, dy, dz); R(m, rx, ry, rz);
  });
}

// =====================================================================================
//  the mortals: shared dressing
// =====================================================================================
/** plate armour: pitted, mottled, faintly metallic */
const plateOf = (armor) => { const a = tone(armor, 0, 0.02, 0.05); return (q) => q.color(a).pbr(0.34, 0.66).tint(0.14, 12).bump(0.0012, 46, 'noise'); };
/** rust blooms and streaks painted over whatever plate is in `prims` */
function rustOver(prims, rnd, n, opt) {
  return scatter(prims, n, rnd, opt, (s) => { const r = 0.012 + rnd() * 0.02; return S.ellipsoid(r, r * (1.3 + rnd() * 1.6), r).at(...s.p).color(rnd() < 0.5 ? RUST : RUST_L).pbr(0.85, 0.15).tint(0.3, 60).paint(r * 0.3, 0.0015); });
}
/** moss on the upper surfaces: soft raised tufts */
function mossOver(prims, rnd, n, opt, moss = MOSS) {
  return scatter(prims, n, rnd, { top: 0.25, ...opt }, (s) => { const r = 0.016 + rnd() * 0.02; return S.ellipsoid(r * 1.3, r * 0.7, r * 1.3).at(...s.p).color(tone(moss, (rnd() - 0.5) * 0.04, 0, (rnd() - 0.5) * 0.1)).pbr(0.95).bump(0.003, 80, 'fur').paint(r * 0.4, 0.004); });
}
/** barnacles: a crusted cluster of little volcanoes (crisp near, sculpted knobs far) */
function barnacles(s, rnd, n, size = 0.012) {
  const prims = [], hard = [];
  const t1 = norm3(cross3(s.n, Math.abs(s.n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), t2 = cross3(s.n, t1);
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2, d = i ? size * (0.9 + rnd() * 1.4) : 0, r = size * (0.5 + rnd() * 0.6);
    const p = add3(s.p, add3(mul3(t1, Math.cos(a) * d), mul3(t2, Math.sin(a) * d)));
    prims.push(S.sphere(r * 0.9).at(...p).color(0xb8b09a).pbr(0.8).tint(0.2, 90).blend(r * 0.5));
    hard.push(orient(H.cyl(r * 0.45, r, r * 1.2, 7).at(0, r * 0.4, 0).shade((x, y) => (y > r * 0.95 ? rgb(0x2a2418) : null)).color(0xc8c0a8).pbr(0.75), p, s.n).lod(1));
  }
  return { prims, hard };
}

// ---------- mortal weapons (grip at the origin, along +Y, edge toward +Z) ----------
function crudeAxe(C, len = 0.56) {
  const out = [];
  const grain = (x, y, z) => mixRgb(rgb(C.wood), rgb(tone(C.wood, 0, 0, -0.1)), noise3(x * 300, y * 14, z * 300));
  out.push(H.cyl(0.0125, 0.015, len, 8).at(0, len / 2 - 0.1, 0).shade(grain).color(C.wood).pbr(0.85));
  const hy = len - 0.17;
  const outline = [[-0.02, -0.035], [0.05, -0.045], [0.1, -0.08], [0.122, -0.04], [0.111, -0.012], [0.124, 0.012], [0.118, 0.05], [0.1, 0.07], [0.06, 0.04], [0.03, 0.035], [-0.02, 0.032]];
  out.push(...tiered(H.extrude(outline, 0.016, 0.004).rot(0, -90, 0).at(0, hy, 0).shade(rusty(0x5a5650, 0.6, 40, 7)).color(0x5a5650).pbr(0.55, 0.55)));
  out.push(H.extrude([[-0.02, -0.02], [-0.07, -0.01], [-0.075, 0.005], [-0.02, 0.02]], 0.014, 0.003).rot(0, -90, 0).at(0, hy, 0).shade(rusty(0x5a5650, 0.6, 40, 2)).color(0x5a5650).pbr(0.55, 0.55));   // a back spur
  for (const dy of [-0.05, 0.045]) out.push(H.torus(0.0165, 0.005, 10, 5).rot(90, 0, 0).at(0, hy + dy, 0).color(LEATHER).pbr(0.8).lod(1));
  out.push(H.torus(0.017, 0.006, 10, 5).rot(90, 0, 0).at(0, -0.07, 0).color(LEATHER).pbr(0.8).lod(1));
  return out;
}
/** a straight rusted broadsword for the guard */
function broadSword(C, len = 0.56) {
  const out = [], y0 = 0.075;
  const outline = [[-0.026, y0], [-0.024, y0 + len * 0.8], [0, y0 + len], [0.024, y0 + len * 0.8], [0.026, y0 + len * 0.3], [0.019, y0 + len * 0.27], [0.026, y0 + len * 0.24], [0.026, y0]];
  out.push(...tiered(H.extrude(outline, 0.01, 0.003).rot(0, -90, 0).shade(rusty(0x6a6862, 0.5, 30, 5)).color(0x6a6862).pbr(0.45, 0.7)));
  out.push(...twoBox(0.14, 0.02, 0.03, 0.006, (q) => q.at(0, 0.064, 0).shade(rusty(IRON, 0.5, 60)).color(IRON).pbr(0.55, 0.6)));
  out.push(H.cyl(0.014, 0.015, 0.11, 8).color(LEATHER).pbr(0.85));
  out.push(H.sphere(0.022, 7).at(0, -0.068, 0).shade(rusty(IRON, 0.5, 60)).color(IRON).pbr(0.55, 0.6));
  return out;
}
/** a round wooden shield, hacked and notched, a rusted boss, the three-ring mark of the fly daubed on */
function notchedShield(C, rnd, r = 0.17) {
  const out = [], notches = [0, 1, 2].map((i) => [i * 2.1 + rnd() * 1.2, 0.014 + rnd() * 0.016, 0.07 + rnd() * 0.05]);
  const g = new THREE.CylinderGeometry(r, r, 0.02, 44, 1);
  g.rotateX(Math.PI / 2);
  const P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), d = Math.hypot(x, y);
    if (d < r * 0.5) continue;
    const a = Math.atan2(y, x); let k = 1 - 0.025 * noise3(a * 3, 1, 2);
    for (const [na, depth, w] of notches) { const e = Math.abs(((a - na + Math.PI * 3) % (Math.PI * 2)) - Math.PI); if (e < w) k -= (depth / r) * (1 - e / w); }
    P.setXY(i, x * k, y * k);
  }
  g.computeVertexNormals();
  const wood = rgb(C.wood), woodD = rgb(tone(C.wood, 0, 0, -0.12)), mark = rgb(C.mark), grime = rgb(0x3a3a1e);
  const marks = [0, 1, 2].map((i) => [Math.cos(i * 2.094 + 1.57) * 0.06, Math.sin(i * 2.094 + 1.57) * 0.06]);
  out.push(H.geo(g).shade((x, y, z, nx, ny, nz) => {
    let c = Math.abs(((x + 0.2) % 0.058) - 0.029) < 0.0025 ? woodD : mixRgb(wood, woodD, noise3(x * 30, y * 260, 1));
    if (nz > 0.5) { for (const [mx, my] of marks) { const d = Math.hypot(x - mx, y - my); if (d > 0.026 && d < 0.036) c = mark; } if (noise3(x * 25, y * 25, 5) > 0.66) c = mixRgb(c, grime, 0.6); }
    if (Math.abs(nz) < 0.5) c = mixRgb(c, rgb(0xb89a6a), 0.35);   // raw wood where it was hacked
    return c;
  }).color(C.wood).pbr(0.85));
  out.push(H.sphere(0.042, 14).scale(1, 1, 0.55).at(0, 0, 0.011).shade(rusty(0x5a5650, 0.7, 50, 9)).color(0x5a5650).pbr(0.55, 0.55));
  for (let i = 0; i < 5; i++) { const a = rnd() * Math.PI * 2; out.push(slab(0.03, 0.012, 0.028).rot(0, 0, a / DEG + 90).at(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9, 0).shade(rusty(IRON, 0.7, 80)).color(IRON).pbr(0.6, 0.5).lod(1)); }   // rim clamps
  out.push(slab(0.03, 0.12, 0.02).at(0, 0, -0.018).color(LEATHER).pbr(0.85));
  return out;
}

// =====================================================================================
//  BLOAT-KING: a hulking mutated champion in cracked, barnacled plate
// =====================================================================================
function bloatWeapon(kind, C) {
  const out = [];
  const iron = 0x4a4640, ironRust = rusty(iron, 0.62, 30, 11), grain = (x, y, z) => mixRgb(rgb(C.wood), rgb(tone(C.wood, 0, 0, -0.12)), noise3(x * 260, y * 10, z * 260));
  if (kind === 'scythe') {
    out.push(H.cyl(0.018, 0.021, 1.15, 9).at(0, 0.275, 0).shade(grain).color(C.wood).pbr(0.85));
    out.push(H.cyl(0.024, 0.024, 0.08, 9).at(0, 0.82, 0).shade(ironRust).color(iron).pbr(0.55, 0.55));
    const bl = [[0, 0.03], [0.14, 0.05], [0.28, 0.035], [0.4, -0.01], [0.5, -0.09], [0.55, -0.17], [0.47, -0.1], [0.38, -0.06], [0.33, -0.065], [0.3, -0.045], [0.2, -0.04], [0.08, -0.05], [0, -0.06]];
    out.push(...tiered(H.extrude(bl, 0.012, 0.003).rot(0, -90, 0).at(0, 0.83, 0).shade(ironRust).color(iron).pbr(0.5, 0.6), 0.04));
    out.push(H.cyl(0.02, 0.02, 0.06, 8).at(0, -0.3, 0).shade(ironRust).color(iron).pbr(0.55, 0.55));
    for (const y of [0.0, 0.3]) out.push(H.torus(0.022, 0.006, 10, 5).rot(90, 0, 0).at(0, y, 0).color(LEATHER).pbr(0.8).lod(1));
  } else if (kind === 'maul') {
    out.push(H.cyl(0.019, 0.022, 0.98, 9).at(0, 0.18, 0).shade(grain).color(C.wood).pbr(0.85));
    out.push(...twoBox(0.13, 0.15, 0.27, 0.02, (q) => q.at(0, 0.68, 0.0).shade(ironRust).color(iron).pbr(0.55, 0.55)));
    for (const z of [-0.14, 0.14]) out.push(...twoBox(0.145, 0.165, 0.025, 0.006, (q) => q.at(0, 0.68, z * 0.93).shade(rusty(0x3a3630, 0.4, 50, 3)).color(0x3a3630).pbr(0.6, 0.5)));
    out.push(H.cyl(0.03, 0.03, 0.06, 9).at(0, 0.58, 0).shade(ironRust).color(iron).pbr(0.55, 0.55));
    for (const z of [-0.07, 0.07]) for (const y of [0.63, 0.73]) out.push(H.sphere(0.013, 6).at(0.068, y, z).color(0xb8b09a).pbr(0.8).lod(1), H.sphere(0.013, 6).at(-0.068, y, z).color(0xb8b09a).pbr(0.8).lod(1));
  } else { // flail: the haft; the chain and ball hang on their own node
    out.push(H.cyl(0.018, 0.021, 0.72, 9).at(0, 0.11, 0).shade(grain).color(C.wood).pbr(0.85));
    out.push(H.cyl(0.026, 0.024, 0.09, 9).at(0, 0.46, 0).shade(ironRust).color(iron).pbr(0.55, 0.55));
    out.push(H.torus(0.018, 0.006, 10, 6).at(0, 0.52, 0).shade(ironRust).color(iron).pbr(0.55, 0.55));
  }
  return out;
}
function bloatKing(def, o = {}) {
  const v = ['scythe', 'flail', 'maul'].includes(o.variant) ? o.variant : 'scythe';
  const rnd = rng(hashStr(`${def.id || 'bloat'}:${v}`));
  const skin = col(o.skin, 0x9aa66a), armor = col(o.armor, 0x5a4a34), cloth = col(o.cloth, 0x4a4228), moss = col(o.moss, MOSS);
  const skinD = tone(skin, 0.02, -0.06, -0.14), lip = mix(skin, 0x9a3036, 0.75), armorD = tone(armor, 0, 0, -0.1), armorL = tone(armor, 0, -0.05, 0.1), trim = col(o.trim, 0x8a7240);
  const gutC = mix(skin, 0xd8cc9a, 0.45), verd = mix(armor, 0x5a8a6a, 0.55), tentC = mix(skin, 0x7a3a7a, 0.5);
  const C = { wood: col(o.wood, WOOD) };
  const sk = (q) => q.color(skin).bump(0.003, 22, 'noise').tint(0.16, 14).pbr(0.55, 0.02);
  const pl = (q) => q.color(armor).pbr(0.4, 0.6).tint(0.14, 16).bump(0.0016, 40, 'noise');
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  for (const sx of [1, -1]) {
    const lg = addLeg(N, sx > 0 ? 'L' : 'R', 'root', sx, [[0.12, 0.48, 0], [0.135, 0.27, 0.04], [0.13, 0.07, -0.02], [0.13, 0, 0.0]], [0.085, 0.066, 0.055], sk,
      { detail: 0.52, minRes: 20, muscle: 1.15, foot: { kind: 'boot', w: 0.06, len: 0.17, col: armorD } });
    const { K, A, J } = lg;
    lg.lo.prims.push(pl(S.capsule(lerp3(K, A, 0.12), lerp3(K, A, 0.92), 0.07, 0.06).blend(0.004)));
    lg.lo.prims.push(S.box(0.02, 0.17, 0.02, 0.008).at(...add3(lerp3(K, A, 0.5), [0, 0, 0.065])).color(armorL).pbr(0.45, 0.6).blend(0.004));
    lg.lo.prims.push(...rustOver(lg.lo.prims, rnd, 3, { y0: 0.1, y1: 0.25, axis: [K[0], 0.02] }));
    lg.up.prims.push(pl(S.ellipsoid(0.07, 0.065, 0.065).at(K[0], K[1] + 0.005, K[2] + 0.03).blend(0.004)));
    lg.up.prims.push(S.ellipsoid(0.07, 0.11, 0.08).at(...lerp3(J, K, 0.5)).color(skinD).paint(0.03));                   // grimy bare thigh
    lg.up.hard.push(spike([K[0], K[1] + 0.005, K[2] + 0.095], [sx * 0.2, 0.15, 1], 0.05, 0.016, armorL, [0, 1, 0], 0.15).lod(1));
  }
  const torso = N('torso', 'root', [0, 0.48, 0], { rig: 'torso', detail: 0.46, minRes: 20 });
  const MC = [0, 0.655, 0.292];        // the chest-mouth, gaping across the bare gut where the plate has burst
  {
    const p = torso.prims;
    p.push(sk(S.ellipsoid(0.17, 0.09, 0.12).at(0, 0.52, 0)));
    p.push(sk(S.ellipsoid(0.245, 0.215, 0.225).at(0, 0.655, 0.07).blend(0.06)));                            // the gut, bare where the plate burst
    p.push(S.ellipsoid(0.2, 0.18, 0.12).at(0, 0.64, 0.2).color(gutC).tint(0.2, 12).paint(0.08));              // pale stretched skin
    p.push(pl(S.ellipsoid(0.255, 0.14, 0.17).rot(12, 0, 0).at(0, 0.86, -0.01).blend(0.03)));               // breastplate
    p.push(pl(S.ellipsoid(0.3, 0.085, 0.16).at(0, 0.93, -0.03).blend(0.03)));                               // yoke
    p.push(pl(S.ellipsoid(0.2, 0.13, 0.12).at(0, 0.9, -0.11).blend(0.04)));                                 // back plate over the hunch
    for (const sx of [1, -1]) p.push(pl(S.ellipsoid(0.1, 0.15, 0.14).rot(0, sx * 38, sx * -8).at(sx * 0.19, 0.64, 0.06).blend(0.004)));   // burst fauld plates hugging the gut's flanks
    p.push(S.cyl(0.32, 0.035, 0.01).at(0, 0.515, 0).color(LEATHER).pbr(0.75).paint(0.004, 0.006));          // the belt, under the gut's overhang
    p.push(S.box(0.07, 0.05, 0.04, 0.01).at(0, 0.5, 0.17).color(BRONZE).pbr(0.4, 0.7).blend(0.004));        // the buckle
    p.push(S.box(0.42, 0.02, 0.24, 0.006).rot(12, 0, 0).at(0, 0.745, 0.06).color(trim).pbr(0.35, 0.75).paint(0.006, 0.005));   // the breastplate's rim
    p.push(S.ellipsoid(0.2, 0.06, 0.12).at(0, 0.48, 0.17).color(skinD).paint(0.03));                       // the gut's sagging underside, grimy
    // verdigris and cracks in the breastplate where the flesh pushes through
    for (let i = 0; i < 6; i++) { const x = (rnd() - 0.5) * 0.36, y = 0.8 + rnd() * 0.12; p.push(S.ellipsoid(0.03, 0.04, 0.2).at(x, y, 0.0).color(verd).paint(0.015, 0.001)); }
    for (let i = 0; i < 5; i++) { const x = (rnd() - 0.5) * 0.3, y = 0.8 + rnd() * 0.1; p.push(S.box(0.005, 0.05 + rnd() * 0.06, 0.08, 0.002).rot(0, 0, (rnd() - 0.5) * 70).at(x, y, 0.16).color(0x1a1a10).paint(0.002, -0.005)); }
    p.push(sk(S.ellipsoid(0.05, 0.032, 0.03).at(0.1, 0.84, 0.165).blend(0.01)), S.sphere(0.013).at(0.1, 0.845, 0.194).color(PUS).paint(0.005, 0.003));   // flesh bulging out of a crack
    // the chest-mouth: a wide maw across the gut, fat raw lips, a row of peg teeth, a lolling tongue
    p.push(S.ellipsoid(0.13, 0.065, 0.1).at(MC[0], MC[1], MC[2] - 0.02).color(MAWD).cut(0.012));
    p.push(S.ellipsoid(0.15, 0.085, 0.05).at(MC[0], MC[1], MC[2] - 0.02).color(0x7a2a2a).paint(0.015, 0.004));
    p.push(sk(S.ellipsoid(0.135, 0.032, 0.045).at(MC[0], MC[1] + 0.05, MC[2] - 0.012).blend(0.025)).color(lip));            // upper lip
    for (const sx of [1, -1]) p.push(sk(S.sphere(0.03).at(sx * 0.13, MC[1] - 0.005, MC[2] - 0.04).blend(0.02)).color(lip));  // corners of the mouth
    for (let i = 0; i < 8; i++) { const x = (i - 3.5) * 0.03; torso.hard.push(spike([x, MC[1] + 0.04, MC[2] - 0.004 - x * x * 2.2], [0, -1, 0.15], 0.03 + (i % 2) * 0.014, 0.009, 0xd8cca0, [0, 0, 1], 0.1).lod(1)); }
    torso.hard.push(H.tube([[0.07, MC[1] - 0.03, MC[2] + 0.02], [0.075, MC[1] - 0.08, MC[2] + 0.03], [0.07, MC[1] - 0.13, MC[2] + 0.015]], [0.006, 0.005, 0.008], 8, 5).color(0xb8c070).pbr(0.06).lod(1));   // drool
    // gorget and a mossy hide over the shoulders
    p.push(pl(S.torus(0.1, 0.03).rot(-15, 0, 0).at(0, 0.96, 0.02).blend(0.006)));
    p.push(S.ellipsoid(0.24, 0.06, 0.15).at(0, 0.96, -0.06).color(moss).bump(0.004, 50, 'fur').tint(0.2, 20).pbr(0.95).blend(0.01));
    // a ragged loin-cloth beneath the gut, and a tattered mossy cloak down the back
    torso.hard.push(H.sheet(0.18, 0.22, 4, 5, (u, vv) => [Math.sin(vv * 8 + u * 4) * 0.008, 0, (1 - vv) * 0.03]).at(0, 0.38, 0.15).color(cloth).pbr(0.9)
      .shade((x, y) => (y < -0.07 && Math.sin(x * 120) > 0.2 ? rgb(tone(cloth, 0, 0, -0.12)) : null)));
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * 0.13, h = 0.5 + (i === 1 ? 0.08 : rnd() * 0.06);
      torso.hard.push(H.sheet(0.15, h, 3, 6, (u, vv) => [Math.sin(vv * 6 + u * 3 + i) * 0.01, 0, -(1 - vv) * (0.06 + Math.abs(x) * 0.3) - Math.sin(u * Math.PI) * 0.015]).rot(0, 180 + x * 60, 0).at(x, 0.94 - h / 2, -0.19 - Math.abs(x) * 0.05)
        .shade((xx, y) => (y < -h * 0.3 && noise3(xx * 40, y * 40, i) > 0.55 ? rgb(mix(cloth, moss, 0.6)) : y < -h * 0.42 ? rgb(tone(cloth, 0, 0, -0.1)) : null)).color(cloth).pbr(0.92));
    }
  }
  torso.prims.push(...rustOver(torso.prims, rnd, 12, { y0: 0.76, y1: 0.98, axis: [0, -0.02] }));
  torso.prims.push(...mossOver(torso.prims, rnd, 5, { y0: 0.9, y1: 1.1, top: 0.26 }, moss));
  const offMaw = (s) => Math.abs(s.p[1] - MC[1]) < 0.1 && Math.abs(s.p[0]) < 0.17;
  torso.prims.push(...scatter(torso.prims, 9, rnd, { y0: 0.52, y1: 0.76, axis: [0, 0.07], a0: -1.5, arc: 3.0 }, (s, i) => (offMaw(s) ? [] : i % 3 === 2 ? sore(s, 0.016) : boil(s, 0.013 + rnd() * 0.013))));
  for (const s of scatter(torso.prims, 3, rnd, { y0: 0.8, y1: 0.96, axis: [0, -0.02], a0: -1.8, arc: 3.6 }, (s) => s)) { const b = barnacles(s, rnd, 4 + Math.floor(rnd() * 3), 0.014); torso.prims.push(...b.prims); torso.hard.push(...b.hard); }
  // the lower lip of the chest-mouth, which drops open; the tongue lolls out over it
  const maw = N('maw', 'torso', [0, MC[1] - 0.01, MC[2] - 0.07], { rig: 'maw', detail: 0.8, minRes: 24 });
  maw.prims.push(sk(S.ellipsoid(0.13, 0.034, 0.05).at(MC[0], MC[1] - 0.055, MC[2] - 0.008).blend(0.02)).color(lip));
  maw.prims.push(S.capsule([0.01, MC[1] - 0.025, MC[2] - 0.05], [0.03, MC[1] - 0.07, MC[2] + 0.04], 0.04, 0.03).color(0x9a3a46).pbr(0.2).blend(0.02));
  maw.prims.push(S.capsule([0.03, MC[1] - 0.07, MC[2] + 0.04], [0.035, MC[1] - 0.12, MC[2] + 0.05], 0.03, 0.022).color(0xa84452).pbr(0.2).blend(0.015));
  for (let i = 0; i < 7; i++) { const x = (i - 3) * 0.03; maw.hard.push(spike([x, MC[1] - 0.04, MC[2] + 0.002 - x * x * 2.2], [0, 1, 0.1], 0.026 + (i % 2) * 0.01, 0.008, 0xd0c498, [0, 0, 1], 0.1).lod(1)); }
  // head: a great helm with one eye-slit, cracked; antlers branching from its brow
  const HY = 1.03;
  const head = N('head', 'torso', [0, 0.96, 0.0], { rig: 'head', detail: 0.85, minRes: 26 });
  {
    const p = head.prims;
    p.push(pl(S.ellipsoid(0.085, 0.095, 0.09).at(0, HY, 0.04)));
    p.push(pl(S.box(0.13, 0.1, 0.06, 0.03).at(0, HY - 0.03, 0.09).blend(0.02)));                           // face plate
    p.push(S.box(0.012, 0.13, 0.02, 0.005).at(0, HY + 0.02, 0.13).color(armorL).pbr(0.45, 0.6).blend(0.004));   // nasal ridge
    p.push(S.torus(0.088, 0.012).rot(-6, 0, 0).at(0, HY + 0.02, 0.045).color(trim).pbr(0.35, 0.75).blend(0.004));
    p.push(S.box(0.09, 0.016, 0.06, 0.004).at(0, HY + 0.01, 0.12).color(0x0a0806).cut(0.003));           // the slit
    for (let i = 0; i < 6; i++) p.push(S.sphere(0.006).at(0.03 + (i % 3) * 0.013, HY - 0.05 - Math.floor(i / 3) * 0.015, 0.12).color(0x0a0806).cut(0.002));   // breath holes
    p.push(S.box(0.005, 0.07, 0.06, 0.002).rot(0, 0, 25).at(-0.04, HY - 0.03, 0.12).color(0x1a1a10).paint(0.002, -0.005));                                   // a crack
    head.hard.push(H.tube([[-0.035, HY - 0.07, 0.115], [-0.037, HY - 0.1, 0.118], [-0.035, HY - 0.13, 0.112]], [0.005, 0.004, 0.007], 8, 5).color(SLIME).pbr(0.06).lod(1));   // slime from the visor
    head.hard.push(glowEye([0.022, HY + 0.01, 0.105], 0.012, col(o.eye, 0xd8e040), 1.8));
    p.push(...rustOver(p, rnd, 4, { y0: HY - 0.04, y1: HY + 0.08, axis: [0, 0.04] }));
    p.push(...mossOver(p, rnd, 3, { y0: HY + 0.04, y1: HY + 0.12, top: 0.07, axis: [0, 0.04] }, moss));
    for (const sx of [1, -1]) {
      const X = sideX(sx), b0 = X([0.075, HY + 0.05, 0.03]), b1 = X([0.14, HY + 0.1, 0.0]), b2 = X([0.2, HY + 0.18, -0.03]), b3 = X([0.23, HY + 0.29, -0.0]), b4 = X([0.22, HY + 0.36, 0.04]);
      const cols = [0x4a4030, 0x8a7a5a, 0xd0c4a0];
      head.hard.push(...horn([b0, b1, b2, b3, b4], 0.024, cols, { rings: 10, ripple: 0.08 }));
      head.hard.push(...horn([b1, add3(b1, X([0.01, 0.07, 0.05])), add3(b1, X([0.0, 0.12, 0.09]))], 0.012, cols, { rings: 5 }));
      head.hard.push(...horn([b2, add3(b2, X([0.07, 0.03, -0.04])), add3(b2, X([0.12, 0.08, -0.06]))], 0.012, cols, { rings: 5 }));
      head.hard.push(...horn([b3, add3(b3, X([0.05, 0.03, 0.03])), add3(b3, X([0.08, 0.07, 0.03]))], 0.009, cols, { rings: 4 }));
      p.push(pl(S.sphere(0.026).at(...b0).blend(0.01)));
    }
  }
  // arms: authored so both elbows pivot on one line across the body, so a turn about X keeps both hands on the haft.
  // The haft is held up the right side, clear of the chest-mouth.
  const SPy = 0.87, SPz = -0.02, ELy = 0.67, ELz = 0.06;
  const arm = {};
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R';
    const Wr = sx > 0 ? [-0.02, 0.8, 0.31] : [-0.25, 0.5, 0.24];
    const a = addArm(N, nm, 'torso', [[sx * 0.28, SPy, SPz], [sx * 0.33, ELy, ELz], Wr], [0.075, 0.056, 0.046], sk, { hand: 'fist', handCol: tone(armor, 0, 0, 0.02), handPbr: [0.36, 0.6], detail: 0.47, minRes: 20 });
    arm[nm] = a;
    const Sp = a.Sp, X = sideX(sx);
    // one great domed pauldron with a rolled bronze rim and a lame beneath, crusted with barnacles and spiked
    a.up.prims.push(pl(S.ellipsoid(0.15, 0.11, 0.14).rot(0, 0, sx * -26).at(...add3(Sp, X([0.03, 0.04, 0]))).blend(0.004)));
    a.up.prims.push(pl(S.ellipsoid(0.125, 0.055, 0.12).rot(0, 0, sx * -48).at(...add3(Sp, X([0.09, -0.06, 0]))).blend(0.004)));
    a.up.prims.push(S.torus(0.135, 0.012).rot(0, 0, sx * -26).at(...add3(Sp, X([0.04, -0.0, 0]))).color(trim).pbr(0.35, 0.75).paint(0.008, 0.006));
    a.up.prims.push(...rustOver(a.up.prims, rnd, 4, { y0: SPy - 0.04, y1: SPy + 0.12, axis: [Sp[0], SPz] }));
    a.up.prims.push(...mossOver(a.up.prims, rnd, 2, { y0: SPy + 0.04, y1: SPy + 0.2, top: 0.1, axis: [Sp[0], SPz] }, moss));
    for (let i = 0; i < 2; i++) a.up.hard.push(spike(add3(Sp, X([0.03 + i * 0.07, 0.13 - i * 0.03, -0.02 + i * 0.02])), X([0.35 + i * 0.4, 1, -0.1]), 0.075 - i * 0.015, 0.02, armorL, [0, 0, 1], 0.2));
    for (const s of scatter(a.up.prims, 1, rnd, { y0: SPy, y1: SPy + 0.08, axis: [Sp[0], SPz], a0: sx > 0 ? 0.6 : -2.2, arc: 1.6 }, (s) => s)) { const b = barnacles(s, rnd, 5, 0.014); a.up.prims.push(...b.prims); a.up.hard.push(...b.hard); }
    a.fo.prims.push(pl(S.capsule(lerp3(a.El, a.Wr, 0.45), lerp3(a.El, a.Wr, 0.92), 0.064, 0.056).blend(0.004)));   // a vambrace over the bare forearm
    a.fo.prims.push(S.torus(0.064, 0.008).at(...lerp3(a.El, a.Wr, 0.47)).rot(0, 0, 0).color(trim).pbr(0.35, 0.75).blend(0.003));
    a.fo.prims.push(pl(S.sphere(0.064).at(...a.El).blend(0.004)));
  }
  // the weapon in the right hand; its haft runs through the left fist
  const gR = arm.R.grip, gL = arm.L.grip, hdir = norm3(sub3(gL, gR));
  const place = (q) => orient(q, gR, hdir, [0, 0, 1]);
  const wn = N('weapon', 'foreR', gR, { rig: 'weapon', detail: 1 });
  wn.hard = bloatWeapon(v, C).map(place);
  if (v === 'flail') {
    const top = add3(gR, mul3(hdir, 0.53)), ball = add3(top, [0, -0.26, 0.02]);
    const fl = N('flail', 'weapon', top, { rig: 'flail', detail: 0.8, minRes: 22 });
    fl.hard.push(...chain(top, add3(ball, [0, 0.07, 0]), 0.014, 0x3a3630, 9));
    fl.prims.push(S.sphere(0.07).at(...ball).color(0x4a4640).pbr(0.55, 0.5).tint(0.3, 30).bump(0.004, 30, 'rock'));
    fl.prims.push(...scatter(fl.prims, 6, rnd, { y0: ball[1] - 0.06, y1: ball[1] + 0.06, axis: [ball[0], ball[2]] }, (s) => S.sphere(0.02 + rnd() * 0.012).at(...s.p).color(RUST).pbr(0.8).paint(0.01, 0.002)));
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, b = ((i * 7) % 5) / 5 * 2.4 - 1.2, d = [Math.cos(b) * Math.cos(a), Math.sin(b), Math.cos(b) * Math.sin(a)]; fl.hard.push(spike(add3(ball, mul3(d, 0.06)), d, 0.05, 0.016, 0x3a3630, [0, 1, 0], 0, 1)); }
  }
  // the extra arm: a wasted limb budding from under the left pauldron, reaching forward and clawing at nothing
  {
    const S3 = [0.22, 0.75, 0.08], E3 = [0.33, 0.64, 0.2], W3 = [0.25, 0.6, 0.35];
    const up = N('extraU', 'torso', S3, { rig: 'extra', detail: 0.7, minRes: 22 });
    up.prims.push(sk(S.sphere(0.05).at(...S3)), sk(S.capsule(S3, E3, 0.044, 0.034).blend(0.02)));
    up.prims.push(...boil({ p: add3(lerp3(S3, E3, 0.5), [0.02, 0.028, 0]), n: [0.5, 0.8, 0] }, 0.013));
    const lo = N('extraL', 'extraU', E3, { rig: 'extra', detail: 0.8, minRes: 22 });
    lo.prims.push(sk(S.sphere(0.034).at(...E3)), sk(S.capsule(E3, W3, 0.034, 0.024).blend(0.012)));
    lo.prims.push(sk(S.ellipsoid(0.03, 0.022, 0.035).at(...add3(W3, [0, 0, 0.02])).blend(0.01)));
    const d = norm3(sub3(W3, E3));
    for (let i = 0; i < 4; i++) { const f = add3(W3, [(i - 1.5) * 0.017, -0.004, 0.025]), e = add3(f, add3(mul3(d, 0.05), [(i - 1.5) * 0.012, -0.015, 0])); lo.prims.push(sk(S.capsule(f, e, 0.01, 0.007).blend(0.006))); lo.hard.push(spike(e, add3(d, [0, -0.6, 0]), 0.032, 0.007, 0x2a2216, [0, -1, 0], 0.4).lod(1)); }
  }
  // tentacles: two from the back, one heavy and coiling up over the shoulder, one drooping
  for (const sx of [1, -1]) {
    const X = sideX(sx), big = sx < 0;
    const pts = big ? [[0.1, 0.9, -0.15], [0.17, 0.99, -0.26], [0.26, 1.07, -0.28], [0.33, 1.06, -0.22], [0.36, 0.99, -0.15]].map(X)
      : [[0.12, 0.82, -0.15], [0.2, 0.76, -0.24], [0.27, 0.66, -0.27], [0.3, 0.56, -0.24]].map(X);
    const radii = big ? [0.046, 0.037, 0.027, 0.017, 0.006] : [0.034, 0.026, 0.017, 0.006];
    let parent = 'torso';
    for (let i = 0; i < pts.length - 1; i++) {
      const n = N(`tent${big ? 'A' : 'B'}${i}`, parent, pts[i], { rig: 'tentacles', detail: 0.7, minRes: 22 });
      n.prims.push(sk(S.sphere(radii[i]).at(...pts[i])).color(tentC), sk(bone(pts[i], pts[i + 1], radii[i], radii[i + 1]).blend(0.01)).color(tentC));
      if (i === pts.length - 2) n.prims.push(sk(S.sphere(radii[i + 1]).at(...pts[i + 1]).blend(0.006)).color(tentC));
      for (let j = 0; j < 3; j++) { const q = lerp3(pts[i], pts[i + 1], (j + 0.5) / 3), r = lerp(radii[i], radii[i + 1], (j + 0.5) / 3); n.prims.push(S.sphere(r * 0.45).at(...add3(q, [0, -r * 0.9, 0])).color(mix(skin, 0xd8b0a0, 0.55)).paint(r * 0.1, r * 0.15)); }
      parent = n.name;
    }
  }
  return { kind: 'plague.bloat', attack: v === 'scythe' ? 'swing' : 'slam', hold: 'two', variant: v, nodes: finish(N.nodes) };
}

// =====================================================================================
//  FEVER-THRALL: a ragged, fever-wracked tribesman in scrap armour; crude axe, notched shield
// =====================================================================================
function feverThrall(def, o = {}) {
  const v = ['hood', 'bare', 'helm'].includes(o.variant) ? o.variant : ['hood', 'bare', 'helm'][hashStr(def.id || 'thrall') % 3];
  const rnd = rng(hashStr(`${def.id || 'thrall'}:${v}`));
  const skin = col(o.skin, 0xa8a070), cloth = col(o.cloth, 0x5a4a2a), scrap = col(o.armor, 0x5a5248), wood = col(o.wood, WOOD);
  const skinD = tone(skin, 0.0, -0.05, -0.14), flush = mix(skin, 0x9a4a3a, 0.35), sallow = mix(skin, 0x8a9a5a, 0.3);
  const sk = (q) => q.color(skin).bump(0.0022, 30, 'noise').tint(0.3, 14).pbr(0.6, 0.02);
  const pl = plateOf(scrap), rag = (q) => q.color(cloth).bump(0.002, 60, 'weave').tint(0.25, 20).pbr(0.92);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  for (const sx of [1, -1]) {
    const lg = addLeg(N, sx > 0 ? 'L' : 'R', 'root', sx, [[0.08, 0.5, 0], [0.092, 0.28, 0.03], [0.086, 0.065, -0.02], [0.088, 0, 0.0]], [0.056, 0.04, 0.031], sk,
      { detail: 0.72, minRes: 22, foot: { kind: 'boot', w: 0.034, len: 0.11, col: tone(cloth, 0, -0.05, -0.08) } });
    const { K, A } = lg;
    for (let i = 0; i < 4; i++) lg.lo.prims.push(rag(S.torus(0.04 - i * 0.002, 0.008).rot(8 * (i % 2 ? 1 : -1), 0, 0).at(...lerp3(add3(K, [0, -0.05, 0]), A, i / 3.5)).blend(0.004)));   // rag puttees
    lg.up.prims.push(...scatter(lg.up.prims, 2, rnd, { y0: 0.32, y1: 0.45, axis: [sx * 0.085, 0.0], a0: sx > 0 ? 0.2 : -1.7, arc: 1.5 }, (s) => sore(s, 0.009 + rnd() * 0.006)));
  }
  const torso = N('torso', 'root', [0, 0.5, 0], { rig: 'torso', detail: 0.72, minRes: 20 });
  {
    const p = torso.prims;
    p.push(sk(S.ellipsoid(0.092, 0.065, 0.07).at(0, 0.53, 0)));
    p.push(sk(S.ellipsoid(0.08, 0.09, 0.062).at(0, 0.64, 0.0).blend(0.05)));
    p.push(sk(S.ellipsoid(0.15, 0.1, 0.085).rot(10, 0, 0).at(0, 0.765, 0.0).blend(0.05)));
    p.push(sk(S.ellipsoid(0.19, 0.048, 0.075).rot(6, 0, 0).at(0, 0.84, -0.02).blend(0.04)));
    for (const sx of [1, -1]) { p.push(sk(S.ellipsoid(0.065, 0.045, 0.035).rot(-8, sx * 12, 0).at(sx * 0.06, 0.785, 0.06).blend(0.03))); for (let i = 0; i < 4; i++) p.push(S.box(0.05, 0.005, 0.05, 0.002).rot(0, sx * 28, sx * (10 + i * 5)).at(sx * 0.085, 0.75 - i * 0.03, 0.045).color(skinD).paint(0.004, -0.004)); }
    p.push(S.ellipsoid(0.08, 0.06, 0.05).at(0, 0.8, 0.07).color(flush).paint(0.04));                  // fever flush
    p.push(S.ellipsoid(0.1, 0.12, 0.06).at(0, 0.66, 0.05).color(sallow).paint(0.05));
    // scrap armour: a rusted plate over the left breast, a buckled iron strip on the right, crossed belts
    p.push(pl(S.box(0.1, 0.085, 0.02, 0.008).rot(12, 16, 5).at(0.05, 0.775, 0.083).blend(0.003)));
    p.push(pl(S.box(0.06, 0.05, 0.018, 0.006).rot(4, -8, -9).at(-0.015, 0.66, 0.068).blend(0.003)));
    p.push(pl(S.box(0.05, 0.1, 0.02, 0.008).rot(10, -25, -12).at(-0.07, 0.72, 0.08).blend(0.004)));
    for (const sx of [1, -1]) p.push(S.capsule([sx * 0.15, 0.86, -0.01], [-sx * 0.1, 0.57, 0.06], 0.009, 0.009).color(LEATHER).pbr(0.75).blend(0.004));
    p.push(S.torus(0.105, 0.014).scale(1).at(0, 0.56, 0.0).color(LEATHER).pbr(0.75).blend(0.004));
    p.push(S.box(0.035, 0.03, 0.015, 0.004).at(0, 0.56, 0.1).color(0x5a5248).pbr(0.5, 0.6).blend(0.004));
    for (const sx of [1, -1]) p.push(S.ellipsoid(0.03, 0.035, 0.025).at(sx * 0.09, 0.53, 0.07).color(LEATHER).pbr(0.8).blend(0.006));   // pouches
    // a tattered kilt of rags, hanging in strips
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.2, w = 0.06 + rnd() * 0.02, h = 0.14 + rnd() * 0.08;
      torso.hard.push(H.sheet(w, h, 2, 4, (u, vv) => [0, 0, (1 - vv) * 0.025 + Math.sin(u * 7 + i) * 0.004]).rot(-6, a / DEG, 0).at(Math.sin(a) * 0.1, 0.55 - h / 2, Math.cos(a) * 0.085).color(tone(cloth, 0, 0, (rnd() - 0.5) * 0.08)).pbr(0.92)
        .shade((x, y) => (y < -h * 0.3 && Math.sin(x * 200 + i) > 0.5 ? rgb(tone(cloth, 0, 0, -0.15)) : null)));
    }
  }
  // fever-blotched hide: jaundiced and bruised patches, a crop of weeping sores
  const blot = [mix(skin, 0x4e6a2a, 0.65), mix(skin, 0x5a2e40, 0.6), mix(skin, 0xb08a1a, 0.55)];
  torso.prims.push(...scatter(torso.prims, 8, rnd, { y0: 0.58, y1: 0.88, axis: [0, 0] }, (s, i) => blotch(s, 0.04 + rnd() * 0.03, blot[i % 3])));
  torso.prims.push(...scatter(torso.prims, 13, rnd, { y0: 0.6, y1: 0.86, axis: [0, 0] }, (s) => sore(s, 0.009 + rnd() * 0.01)));
  // a necklace of teeth and finger-bones on a cord
  torso.prims.push(S.torus(0.078, 0.005).rot(-14, 0, 0).at(0, 0.85, 0.012).color(LEATHER).pbr(0.8).blend(0.003));
  for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 2.2, p = [Math.sin(a) * 0.08, 0.842 - Math.cos(a) * 0.012, 0.012 + Math.cos(a) * 0.078]; torso.hard.push(spike(p, [Math.sin(a) * 0.3, -1, 0.35], 0.022 + (i % 2) * 0.01, 0.006, i % 3 ? BONE : 0xe8dcc0, [0, 0, 1], 0.2).lod(1)); }
  torso.hard.push(H.sphere(0.016, 8).at(0, 0.815, 0.094).color(BONE).pbr(0.6).lod(1));
  torso.prims.push(...rustOver(torso.prims, rnd, 4, { y0: 0.7, y1: 0.84, axis: [0, 0], a0: -0.8, arc: 1.6 }));
  // head: gaunt and hollow-cheeked, feverish eyes, mouth agape
  const HY = 0.95, HZ = 0.025;
  const head = N('head', 'torso', [0, 0.87, 0.0], { rig: 'head', detail: 1.1, minRes: 30 });
  {
    const p = head.prims;
    p.push(sk(S.capsule([0, 0.85, -0.015], [0, 0.91, 0.01], 0.034, 0.032)));
    p.push(sk(S.ellipsoid(0.056, 0.068, 0.064).at(0, HY + 0.005, HZ).blend(0.03)));
    p.push(sk(S.ellipsoid(0.045, 0.03, 0.04).at(0, HY - 0.045, HZ + 0.025).blend(0.03)));                  // the jaw line
    p.push(sk(S.ellipsoid(0.044, 0.014, 0.025).at(0, HY + 0.025, HZ + 0.048).blend(0.015)));               // brow
    p.push(sk(S.ellipsoid(0.008, 0.024, 0.016).rot(-20, 0, 0).at(0, HY - 0.003, HZ + 0.062).blend(0.01)));   // nose
    for (const sx of [1, -1]) {
      p.push(S.sphere(0.014).at(sx * 0.021, HY + 0.008, HZ + 0.05).color(0x3a2018).cut(0.004));
      p.push(S.ellipsoid(0.016, 0.02, 0.012).at(sx * 0.036, HY - 0.025, HZ + 0.045).color(skinD).cut(0.008));        // hollow cheeks
      p.push(S.ellipsoid(0.02, 0.012, 0.015).at(sx * 0.022, HY - 0.004, HZ + 0.052).color(0x5a3a30).paint(0.008));     // dark rings
      head.hard.push(eyeball(0.0105, { iris: 0x8a7a2a, white: 0xd8c890, veins: 0xc03020, pupilR: 0.3 }).at(sx * 0.021, HY + 0.008, HZ + 0.039));
      p.push(sk(S.ellipsoid(0.01, 0.018, 0.012).rot(0, 0, sx * -20).at(sx * 0.057, HY, HZ - 0.005).blend(0.01)));
    }
    p.push(S.ellipsoid(0.022, 0.01, 0.02).at(0, HY - 0.035, HZ + 0.055).color(MAWD).cut(0.004));
    p.push(...scatter(p, 3, rnd, { y0: HY - 0.04, y1: HY + 0.03, axis: [0, HZ], a0: -1.2, arc: 2.4 }, (s) => sore(s, 0.006 + rnd() * 0.004)));
    if (v === 'hood') {
      p.push(rag(S.ellipsoid(0.07, 0.08, 0.075).at(0, HY + 0.012, HZ - 0.008).blend(0.004)));
      p.push(S.ellipsoid(0.05, 0.07, 0.06).at(0, HY - 0.01, HZ + 0.06).color(skin).cut(0.01));              // the face opening
      p.push(rag(S.ellipsoid(0.085, 0.04, 0.08).at(0, 0.875, -0.005).blend(0.02)));                         // the cowl about the neck
      head.hard.push(H.sheet(0.07, 0.14, 2, 4, (u, vv) => [0, 0, -(1 - vv) * 0.03]).rot(10, 180, 0).at(0, 0.86, -0.07).color(cloth).pbr(0.92));
    } else if (v === 'helm') {
      p.push(pl(S.ellipsoid(0.066, 0.05, 0.07).at(0, HY + 0.035, HZ - 0.005).blend(0.004)));
      p.push(pl(S.torus(0.066, 0.008).at(0, HY + 0.022, HZ - 0.005).blend(0.004)));
      p.push(S.box(0.008, 0.06, 0.02, 0.003).at(0, HY + 0.005, HZ + 0.065).color(scrap).pbr(0.5, 0.5).blend(0.004));   // nasal
      p.push(...rustOver(p, rnd, 3, { y0: HY + 0.03, y1: HY + 0.08, axis: [0, HZ] }));
      head.hard.push(spike([0.0, HY + 0.08, HZ - 0.01], [0.1, 1, -0.2], 0.05, 0.01, 0x4a4238, [0, 0, -1], 0.3));
    } else {
      // shaved, scarred, a hank of matted hair tied off at the crown
      p.push(S.ellipsoid(0.058, 0.04, 0.062).at(0, HY + 0.035, HZ - 0.008).color(0x2a2418).bump(0.002, 80, 'fur').paint(0.006, 0.002));
      head.hard.push(H.tube([[0, HY + 0.06, HZ - 0.03], [0.005, HY + 0.09, HZ - 0.06], [0.01, HY + 0.07, HZ - 0.1], [0.01, HY + 0.0, HZ - 0.11]], [0.012, 0.01, 0.008, 0.004], 14, 6).color(0x2a2418).pbr(0.9));
      for (const sx of [1, -1]) p.push(S.box(0.004, 0.04, 0.02, 0.002).rot(0, 0, sx * 15).at(sx * 0.03, HY - 0.015, HZ + 0.055).color(0x6a8a3a).paint(0.003, 0.0));   // daubed green streaks
    }
  }
  const jaw = N('jaw', 'head', [0, HY - 0.02, HZ - 0.01], { rig: 'jaw', detail: 1.1, minRes: 30 });
  jaw.prims.push(sk(S.ellipsoid(0.036, 0.016, 0.034).at(0, HY - 0.058, HZ + 0.035)));
  for (let i = 0; i < 4; i++) jaw.hard.push(spike([(i - 1.5) * 0.009, HY - 0.048, HZ + 0.056], [0, 1, 0], 0.007, 0.003, 0xc8b890, [0, 0, 1], 0).lod(1));
  // arms: sinewy, rag-wrapped forearms; the axe in the right hand, the shield on the left forearm
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', X = sideX(sx);
    const a = addArm(N, nm, 'torso', [X([0.16, 0.83, -0.02]), X([0.19, 0.63, 0.0]), X([0.19, 0.45, 0.05])], [0.042, 0.034, 0.026], sk, { hand: 'fist', detail: 0.75, minRes: 24 });
    for (let i = 0; i < 4; i++) a.fo.prims.push(rag(S.torus(0.033 - i * 0.002, 0.007).at(...lerp3(a.El, a.Wr, 0.35 + i * 0.16)).rot(0, 0, 0).blend(0.004)));
    a.up.prims.push(...scatter(a.up.prims, 2, rnd, { y0: 0.67, y1: 0.8, axis: [a.Sp[0], -0.01] }, (s, i) => blotch(s, 0.025, blot[(i + 1) % 3])));
    a.up.prims.push(...scatter(a.up.prims, 3, rnd, { y0: 0.65, y1: 0.8, axis: [a.Sp[0], -0.01] }, (s) => sore(s, 0.009 + rnd() * 0.005)));
    if (sx > 0) {   // a rusted pauldron strapped over the shield shoulder
      a.up.prims.push(pl(S.ellipsoid(0.07, 0.04, 0.07).rot(0, 0, -25).at(...add3(a.Sp, [0.02, 0.03, 0])).blend(0.004)));
      a.up.prims.push(pl(S.ellipsoid(0.065, 0.03, 0.065).rot(0, 0, -40).at(...add3(a.Sp, [0.05, -0.01, 0])).blend(0.004)));
      a.up.prims.push(...rustOver(a.up.prims, rnd, 3, { y0: 0.8, y1: 0.9, axis: [a.Sp[0], -0.02] }));
      const c = add3(lerp3(a.El, a.Wr, 0.55), [0.04, 0, 0.03]);
      const sh = N('shieldL', `fore${nm}`, c, { rig: 'shield', detail: 1 });
      sh.hard = notchedShield({ wood, mark: 0x8aa03a }, rnd).map((q) => q.rot(0, 14, 0).at(...add3(c, [0.02, 0.01, 0.035])));
    } else {
      const wn = N('weapon', `fore${nm}`, a.grip, { rig: 'weapon', detail: 1 });
      wn.hard = crudeAxe({ wood }).map((q) => q.rot(62, 0, 0).at(...a.grip));
    }
  }
  return { kind: 'plague.thrall', attack: 'swing', hold: 'one', shieldSide: 1, variant: v, nodes: finish(N.nodes) };
}

// =====================================================================================
//  FESTERING GUARD: heavy plate gone to rust and moss, behind a towering slime-coated shield
// =====================================================================================
function towerShield(C, rnd) {
  // three tall iron-faced boards, the outer two angled back so the wall curves about its bearer
  const prims = [], hard = [], w = 0.36, h = 0.78, pw = w / 3, yaw = 16, cy = Math.cos(yaw * DEG), syw = Math.sin(yaw * DEG);
  const cols = [[-1, pw / 2 + (pw / 2) * cy, -(pw / 2) * syw], [0, 0, 0], [1, pw / 2 + (pw / 2) * cy, -(pw / 2) * syw]];
  const zAt = (x) => (Math.abs(x) <= pw / 2 ? 0 : -(Math.abs(x) - pw / 2) * Math.tan(yaw * DEG));
  const face = rusty(C.face, 0.45, 18, 6), rim = rusty(C.iron, 0.6, 40, 4);
  for (const [sd, x, z] of cols) {
    const ry = -sd * yaw;
    hard.push(...twoBox(pw + 0.003, h, 0.022, 0.004, (q) => q.rot(0, ry, 0).at(sd * x, 0, z).shade(face).color(C.face).pbr(0.45, 0.55)));
    for (const y of [h / 2 - 0.02, -h / 2 + 0.02, 0.13, -0.19]) hard.push(slab(pw + 0.004, 0.032, 0.008).rot(0, ry, 0).at(sd * x, y, z + 0.014 * cy).shade(rim).color(C.iron).pbr(0.55, 0.55));
  }
  for (const sx of [1, -1]) hard.push(slab(0.026, h + 0.01, 0.034).rot(0, -sx * yaw, 0).at(sx * (w / 2 + 0.004), 0, zAt(w / 2)).shade(rim).color(C.iron).pbr(0.55, 0.55));
  // the boss: a dome hammered with the three rings of the fly
  for (const [seg, tier] of [[16, 'near'], [7, 'far']]) hard.push(H.sphere(0.06, seg).scale(1, 1, 0.5).at(0, 0.02, 0.012).shade(rusty(C.bronze, 0.4, 40, 1)).color(C.bronze).pbr(0.4, 0.75)[tier]());
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + 1.57; hard.push(H.torus(0.028, 0.006, 16, 5).at(Math.cos(a) * 0.095, 0.02 + Math.sin(a) * 0.095, 0.014).color(C.bronze).pbr(0.4, 0.75).lod(1)); }
  for (let i = 0; i < 10; i++) { const x = (i % 2 ? 1 : -1) * w * 0.44; hard.push(H.sphere(0.008, 6).at(x, -h / 2 + 0.05 + Math.floor(i / 2) * 0.17, zAt(x) + 0.016).color(C.iron).pbr(0.5, 0.6).lod(0)); }
  hard.push(slab(0.03, 0.14, 0.03).at(0, 0, -0.035).color(LEATHER).pbr(0.85));
  // slime: runs and gobbets down the face, pooling on the bands; moss along the top edge and in the lower corner
  const sl = (q) => q.color(C.slime).pbr(0.05).tint(0.12, 30);
  for (let i = 0; i < 7; i++) {
    const x = (rnd() - 0.5) * w * 0.85, y0 = h / 2 - rnd() * 0.12, L = 0.12 + rnd() * 0.3, z = zAt(x) + 0.013, r = 0.007 + rnd() * 0.006;
    prims.push(sl(S.capsule([x, y0, z], [x + (rnd() - 0.5) * 0.02, y0 - L, z], r, r * 0.7).blend(0.008)));
    prims.push(sl(S.sphere(r * 1.5).at(x, y0 - L, z + 0.002).blend(0.01)));
  }
  for (let i = 0; i < 4; i++) { const x = (rnd() - 0.5) * w * 0.8, y = (rnd() < 0.5 ? 0.13 : -0.19) + 0.018; prims.push(sl(S.ellipsoid(0.03 + rnd() * 0.02, 0.011, 0.012).at(x, y, zAt(x) + 0.02).blend(0.01))); }
  for (let i = 0; i < 6; i++) { const x = (i / 5 - 0.5) * w * 0.95; prims.push(S.ellipsoid(0.045, 0.024, 0.03).at(x, h / 2 + 0.008, zAt(x)).color(tone(C.moss, 0, 0, (rnd() - 0.5) * 0.1)).bump(0.004, 70, 'fur').pbr(0.95).blend(0.02)); }
  prims.push(S.ellipsoid(0.06, 0.04, 0.03).at(-w * 0.36, -h / 2 + 0.03, zAt(-w * 0.36) + 0.005).color(C.moss).bump(0.004, 70, 'fur').pbr(0.95));
  return { prims, hard };
}
function festerGuard(def, o = {}) {
  const v = o.variant === 'axe' ? 'axe' : 'sword';
  const rnd = rng(hashStr(`${def.id || 'guard'}:${v}`));
  const armor = col(o.armor, 0x5a5a3a), moss = col(o.moss, MOSS), slime = col(o.slime, 0x8aa040), cloth = col(o.cloth, 0x3e3a22);
  const armorD = tone(armor, 0, 0, -0.1), armorL = tone(armor, 0, -0.05, 0.08), mail = 0x4a4840, trim = col(o.trim, 0x7a6438);
  const pl = plateOf(armor), sk = (q) => q.color(0x7a8a5a).pbr(0.6);
  const ml = (q) => q.color(mail).bump(0.0025, 70, 'weave').tint(0.25, 30).pbr(0.6, 0.5);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  for (const sx of [1, -1]) {
    const lg = addLeg(N, sx > 0 ? 'L' : 'R', 'root', sx, [[0.095, 0.49, 0], [0.108, 0.28, 0.035], [0.102, 0.07, -0.02], [0.104, 0, 0.0]], [0.07, 0.054, 0.045], pl,
      { detail: 0.6, minRes: 20, muscle: 1.1, foot: { kind: 'boot', w: 0.048, len: 0.14, col: armorD } });
    const { K, A, J } = lg;
    lg.lo.prims.push(pl(S.capsule(lerp3(K, A, 0.12), lerp3(K, A, 0.92), 0.06, 0.05).blend(0.004)));
    lg.up.prims.push(pl(S.ellipsoid(0.06, 0.055, 0.06).at(K[0], K[1] + 0.005, K[2] + 0.03).blend(0.004)));
    lg.up.prims.push(pl(S.sphere(0.03).at(K[0], K[1] + 0.005, K[2] + 0.07).blend(0.004)));
    lg.lo.prims.push(...mossOver(lg.lo.prims, rnd, 2, { y0: 0.05, y1: 0.3, top: 0.05, axis: [sx * 0.104, 0.06] }, moss));
    lg.up.prims.push(...rustOver(lg.up.prims, rnd, 3, { y0: 0.3, y1: 0.48, axis: [J[0], 0] }));
  }
  const torso = N('torso', 'root', [0, 0.49, 0], { rig: 'torso', detail: 0.6, minRes: 20 });
  {
    const p = torso.prims;
    p.push(ml(S.cone(0.15, 0.125, 0.16, 0.02).at(0, 0.46, 0.0)));                                          // mail skirt
    p.push(pl(S.ellipsoid(0.145, 0.08, 0.105).at(0, 0.54, 0)));
    p.push(pl(S.ellipsoid(0.15, 0.12, 0.125).at(0, 0.65, 0.025).blend(0.04)));
    p.push(pl(S.ellipsoid(0.2, 0.14, 0.14).rot(6, 0, 0).at(0, 0.8, 0.0).blend(0.04)));
    p.push(pl(S.ellipsoid(0.245, 0.065, 0.13).at(0, 0.88, -0.02).blend(0.03)));
    p.push(S.box(0.016, 0.24, 0.02, 0.008).rot(8, 0, 0).at(0, 0.76, 0.135).color(armorL).pbr(0.45, 0.6).blend(0.004));     // keel ridge
    for (let i = 0; i < 3; i++) p.push(pl(S.torus(0.148 - i * 0.004, 0.012).rot(-6, 0, 0).at(0, 0.6 - i * 0.04, 0.02).blend(0.004)));   // fauld lames
    for (const sx of [1, -1]) p.push(pl(S.box(0.1, 0.12, 0.016, 0.01).rot(-8, sx * 22, sx * 8).at(sx * 0.085, 0.45, 0.1).blend(0.004)));   // tassets
    p.push(S.torus(0.15, 0.014).scale(1).at(0, 0.53, 0.0).color(LEATHER).pbr(0.8).blend(0.004));
    for (let i = 0; i < 8; i++) { const a = (i / 7 - 0.5) * 2.2; torso.hard.push(H.sphere(0.007, 6).at(Math.sin(a) * 0.15, 0.53, Math.cos(a) * 0.11 + 0.01).color(armorL).pbr(0.4, 0.7).lod(0)); }
    // rust running in streaks from every rivet line
    for (let i = 0; i < 8; i++) { const x = (rnd() - 0.5) * 0.3; p.push(S.ellipsoid(0.012, 0.06 + rnd() * 0.05, 0.2).at(x, 0.72 + rnd() * 0.1, 0.0).color(RUST).pbr(0.85, 0.1).paint(0.006, 0.001)); }
    // a rotten tabard hanging from the belt, front and back
    for (const sz of [1, -1]) torso.hard.push(H.sheet(0.13, 0.3, 3, 6, (u, vv) => [Math.sin(vv * 7 + u * 3) * 0.006, 0, (1 - vv) * 0.035 * sz]).rot(0, sz > 0 ? 0 : 180, 0).at(0, 0.38, sz > 0 ? 0.13 : -0.12).color(cloth).pbr(0.92)
      .shade((x, y) => (y < -0.1 && Math.sin(x * 140) > 0.3 ? rgb(tone(cloth, 0, 0, -0.12)) : noise3(x * 30, y * 30, 4) > 0.65 ? rgb(mix(cloth, moss, 0.6)) : null)));
    // a rotten moss-eaten cloak hanging in strips from the shoulders
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * 0.11, h = 0.46 + (i === 1 ? 0.06 : rnd() * 0.05);
      torso.hard.push(H.sheet(0.13, h, 3, 6, (u, vv) => [Math.sin(vv * 6 + u * 3 + i) * 0.01, 0, -(1 - vv) * (0.05 + Math.abs(x) * 0.3)]).rot(0, 180 + x * 60, 0).at(x, 0.89 - h / 2, -0.15 - Math.abs(x) * 0.05)
        .shade((xx, y) => (y < -h * 0.3 && noise3(xx * 40, y * 40, i) > 0.5 ? rgb(mix(cloth, moss, 0.65)) : y < -h * 0.42 ? rgb(tone(cloth, 0, 0, -0.1)) : null)).color(cloth).pbr(0.92));
    }
  }
  torso.prims.push(...rustOver(torso.prims, rnd, 12, { y0: 0.6, y1: 0.9, axis: [0, 0] }));
  torso.prims.push(...mossOver(torso.prims, rnd, 8, { y0: 0.75, y1: 1.0, top: 0.25 }, moss));
  // head: a rusted great helm, a cross of slits, moss on its crown and slime weeping from the visor
  const HY = 0.985;
  const head = N('head', 'torso', [0, 0.9, 0.0], { rig: 'head', detail: 0.9, minRes: 26 });
  {
    const p = head.prims;
    p.push(pl(S.cyl(0.072, 0.13, 0.02).at(0, HY, 0.018)));
    p.push(pl(S.ellipsoid(0.074, 0.05, 0.074).at(0, HY + 0.06, 0.018).blend(0.02)));
    p.push(pl(S.ellipsoid(0.06, 0.06, 0.03).at(0, HY - 0.005, 0.07).blend(0.03)));                        // the brow of the visor
    p.push(S.box(0.1, 0.012, 0.06, 0.004).at(0, HY + 0.012, 0.09).color(0x0a0806).cut(0.003));
    p.push(S.box(0.012, 0.07, 0.06, 0.004).at(0, HY - 0.02, 0.09).color(0x0a0806).cut(0.003));
    p.push(pl(S.torus(0.075, 0.009).at(0, HY - 0.055, 0.018).blend(0.004)));
    p.push(S.torus(0.074, 0.011).at(0, HY + 0.035, 0.018).color(trim).pbr(0.38, 0.72).paint(0.006, 0.006));                 // a bronze brow band
    p.push(pl(S.torus(0.105, 0.022).at(0, 0.9, 0.0).blend(0.01)));                                        // gorget
    p.push(...rustOver(p, rnd, 6, { y0: HY - 0.05, y1: HY + 0.08, axis: [0, 0.018] }));
    p.push(...mossOver(p, rnd, 5, { y0: HY + 0.05, y1: HY + 0.13, top: 0.07, axis: [0, 0.018] }, moss));
    head.hard.push(glowEye([0.022, HY + 0.012, 0.075], 0.007, 0xb8c840, 1.2), glowEye([-0.022, HY + 0.012, 0.075], 0.007, 0xb8c840, 1.2));
    head.hard.push(H.tube([[0.006, HY - 0.05, 0.094], [0.008, HY - 0.08, 0.096], [0.006, HY - 0.1, 0.092]], [0.005, 0.004, 0.007], 8, 5).color(slime).pbr(0.06).lod(1));
    head.hard.push(spike([0, HY + 0.1, 0.02], [0, 1, 0.15], 0.06, 0.016, armorD, [0, 0, 1], 0.2));       // a single short spike on the crown
  }
  // arms: the shield arm braced forward, the weapon arm low
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R';
    const pts = sx > 0 ? [[0.22, 0.85, -0.02], [0.25, 0.66, 0.06], [0.16, 0.57, 0.22]] : [[-0.22, 0.85, -0.02], [-0.25, 0.65, 0.02], [-0.23, 0.47, 0.09]];
    const a = addArm(N, nm, 'torso', pts, [0.06, 0.05, 0.04], pl, { hand: 'gauntlet', handCol: tone(armor, 0, 0, 0.02), handPbr: [0.36, 0.6], detail: 0.62, minRes: 20 });
    const Sp = a.Sp, X = sideX(sx);
    a.up.prims.push(pl(S.ellipsoid(0.11, 0.075, 0.1).rot(0, 0, sx * -24).at(...add3(Sp, X([0.02, 0.035, 0]))).blend(0.004)));
    a.up.prims.push(pl(S.ellipsoid(0.1, 0.05, 0.095).rot(0, 0, sx * -40).at(...add3(Sp, X([0.055, -0.025, 0]))).blend(0.004)));
    a.up.prims.push(S.torus(0.108, 0.01).rot(0, 0, sx * -24).at(...add3(Sp, X([0.022, 0.005, 0]))).color(trim).pbr(0.38, 0.72).paint(0.007, 0.006));   // the pauldron's rolled rim
    a.up.prims.push(...mossOver(a.up.prims, rnd, 3, { y0: 0.85, y1: 1.0, top: 0.08, axis: [Sp[0], -0.02] }, moss));
    a.up.prims.push(...rustOver(a.up.prims, rnd, 3, { y0: 0.78, y1: 0.92, axis: [Sp[0], -0.02] }));
    a.fo.prims.push(pl(S.capsule(lerp3(a.El, a.Wr, 0.2), lerp3(a.El, a.Wr, 0.9), 0.055, 0.048).blend(0.004)));
    a.fo.prims.push(pl(S.sphere(0.055).at(...a.El).blend(0.004)));
    if (sx > 0) {
      const c = add3(lerp3(a.El, a.Wr, 0.6), [-0.04, 0.0, 0.07]);
      const sh = N('shieldL', `fore${nm}`, c, { rig: 'shield', detail: 0.7, minRes: 18 });
      const ts = towerShield({ face: mix(armor, 0x4a4440, 0.5), iron: 0x3a3632, bronze: BRONZE, slime, moss }, rnd);
      const pos = add3(c, [-0.02, -0.04, 0.03]);
      sh.prims = ts.prims.map((q) => q.at(...pos)); sh.hard = ts.hard.map((q) => q.at(...pos));
    } else {
      const wn = N('weapon', `fore${nm}`, a.grip, { rig: 'weapon', detail: 1 });
      wn.hard = (v === 'axe' ? crudeAxe({ wood: 0x4a3a26 }, 0.6) : broadSword({})).map((q) => q.rot(62, 0, 0).at(...a.grip));
    }
  }
  return { kind: 'plague.guard', attack: 'thrust', hold: 'one', shieldSide: 1, variant: v, nodes: finish(N.nodes) };
}

// =====================================================================================
//  WARPED FORSAKEN: a mortal warped past humanity: crab claw, tentacle whip, mandibles
// =====================================================================================
function crabClaw(N, parent, a, C, nm) {
  // a great swollen pincer grown from the wrist: the fixed finger on the forearm node, the moving one on its own node
  const { Wr, dir, fwd } = a, sh = (q) => q.color(C.shell).pbr(0.3, 0.05).tint(0.2, 18).bump(0.0015, 40, 'noise');
  const dark = tone(C.shell, 0, 0, -0.14);
  const palm = add3(Wr, mul3(dir, 0.075));
  a.fo.prims.push(sh(S.capsule(lerp3(a.El, Wr, 0.25), palm, 0.046, 0.068).blend(0.02)));
  a.fo.prims.push(sh(S.ellipsoid(0.075, 0.1, 0.066).at(...palm).blend(0.02)));
  for (let i = 0; i < 3; i++) a.fo.prims.push(S.torus(0.05 + i * 0.004, 0.004).at(...lerp3(a.El, Wr, 0.35 + i * 0.22)).color(dark).paint(0.003, -0.002));
  a.fo.prims.push(S.ellipsoid(0.03, 0.06, 0.07).at(...add3(palm, mul3(fwd, 0.0))).color(dark).paint(0.02));
  const f0 = add3(palm, add3(mul3(dir, 0.07), mul3(fwd, 0.035))), f1 = add3(f0, add3(mul3(dir, 0.085), mul3(fwd, 0.03))), f2 = add3(f1, add3(mul3(dir, 0.06), mul3(fwd, -0.045)));
  a.fo.prims.push(sh(S.capsule(f0, f1, 0.042, 0.03).blend(0.015)), sh(S.capsule(f1, f2, 0.03, 0.01).blend(0.01)));
  a.fo.prims.push(S.sphere(0.02).at(...f2).color(C.tip).paint(0.012));
  for (let i = 0; i < 4; i++) a.fo.hard.push(spike(add3(lerp3(f0, f2, 0.15 + i * 0.22), mul3(fwd, -0.02)), mul3(fwd, -1), 0.016, 0.006, C.tip, dir, 0.1).lod(1));
  for (let i = 0; i < 3; i++) a.fo.hard.push(spike(add3(lerp3(a.El, palm, 0.4 + i * 0.25), mul3(a.side, 0.045 * (Wr[0] > 0 ? 1 : -1))), add3(a.side, mul3(dir, -0.3)), 0.025, 0.008, C.tip, dir, 0.2).lod(1));
  const piv = add3(palm, add3(mul3(dir, 0.05), mul3(fwd, -0.04)));
  const pn = N(`pincer${nm}`, parent, piv, { rig: 'pincer', detail: 0.85, minRes: 20 });
  const g1 = add3(piv, add3(mul3(dir, 0.08), mul3(fwd, -0.015))), g2 = add3(g1, add3(mul3(dir, 0.06), mul3(fwd, 0.045)));
  pn.prims.push(sh(S.sphere(0.034).at(...piv)), sh(S.capsule(piv, g1, 0.033, 0.023).blend(0.01)), sh(S.capsule(g1, g2, 0.023, 0.008).blend(0.008)));
  pn.prims.push(S.sphere(0.014).at(...g2).color(C.tip).paint(0.01));
  for (let i = 0; i < 3; i++) pn.hard.push(spike(add3(lerp3(piv, g2, 0.3 + i * 0.22), mul3(fwd, 0.015)), fwd, 0.014, 0.005, C.tip, dir, 0.1).lod(1));
  return pn;
}
function warpedForsaken(def, o = {}) {
  const v = o.variant === 'twin' ? 'twin' : 'claw';
  const rnd = rng(hashStr(`${def.id || 'forsaken'}:${v}`));
  const skin = col(o.skin, 0x8a9a5a), shell = col(o.shell, 0x7a4a34), cloth = col(o.cloth, 0x4a3a22), scrap = col(o.armor, 0x4a4640);
  const skinD = tone(skin, 0.02, -0.06, -0.14), raw = mix(skin, 0xb86a5a, 0.45), tent = mix(skin, 0x6a2058, 0.72), tentU = mix(tent, 0xe0b8b0, 0.55);
  const C = { shell, tip: tone(shell, 0.02, -0.1, 0.25) };
  const sk = (q) => q.color(skin).bump(0.003, 24, 'noise').tint(0.3, 14).pbr(0.55, 0.02);
  const tk = (q) => q.color(tent).bump(0.002, 40, 'noise').tint(0.2, 20).pbr(0.3, 0.02);
  const shl = (q) => q.color(shell).pbr(0.3, 0.05).tint(0.18, 20).bump(0.0015, 40, 'noise');
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  for (const sx of [1, -1]) {
    const lg = addLeg(N, sx > 0 ? 'L' : 'R', 'root', sx, [[0.085, 0.48, -0.01], [0.1, 0.27, 0.06], [0.09, 0.065, -0.03], [0.09, 0, 0.0]], [0.058, 0.044, 0.034], sk,
      { detail: 0.68, minRes: 22, foot: { kind: 'claw', len: 0.1, w: 0.036, toes: 3, clawLen: 0.03, spread: 0.5 } });
    lg.lo.prims.push(shl(S.ellipsoid(0.03, 0.075, 0.02).rot(-8, 0, 0).at(...add3(lerp3(lg.K, lg.A, 0.45), [0, 0, 0.032])).blend(0.004)).color(tone(shell, 0, -0.05, -0.08)));   // chitin shin-plate
  }
  const torso = N('torso', 'root', [0, 0.48, -0.01], { rig: 'torso', detail: 0.68, minRes: 20 });
  {
    const p = torso.prims;
    p.push(sk(S.ellipsoid(0.105, 0.07, 0.08).at(0, 0.51, -0.01)));
    p.push(sk(S.ellipsoid(0.09, 0.1, 0.075).rot(15, 0, 0).at(0, 0.63, 0.0).blend(0.05)));
    p.push(sk(S.ellipsoid(0.15, 0.11, 0.1).rot(25, 0, 0).at(0, 0.75, 0.025).blend(0.05)));
    p.push(sk(S.ellipsoid(0.19, 0.05, 0.085).rot(20, 0, 0).at(0, 0.82, 0.0).blend(0.04)));
    p.push(sk(S.ellipsoid(0.13, 0.08, 0.08).at(0, 0.82, -0.06).blend(0.05)));                                  // hunch
    // chitin: plates erupting over the right shoulder and down the spine, ribbed belly-plates
    p.push(shl(S.ellipsoid(0.11, 0.07, 0.1).rot(0, 0, 30).at(-0.13, 0.84, -0.02).blend(0.01)));
    for (let i = 0; i < 5; i++) p.push(shl(S.ellipsoid(0.06 - i * 0.006, 0.025, 0.035).rot(30, 0, 0).at(0, 0.84 - i * 0.06, -0.09 + i * 0.012).blend(0.008)));
    for (let i = 0; i < 4; i++) p.push(S.ellipsoid(0.07, 0.012, 0.03).at(0, 0.58 + i * 0.035, 0.07 - i * 0.003).color(tone(skin, 0, -0.1, -0.06)).paint(0.004, 0.003));
    p.push(S.ellipsoid(0.07, 0.06, 0.05).at(0.05, 0.72, 0.09).color(raw).paint(0.04));
    for (let i = 0; i < 3; i++) torso.hard.push(spike([0, 0.86 - i * 0.07, -0.11 + i * 0.012], [0, 0.4, -1], 0.04, 0.012, C.tip, [0, 1, 0], 0.3).lod(1));
    // scraps of a former life: a rusted chain across the chest, a torn loin-cloth
    torso.hard.push(...chain([-0.14, 0.84, 0.06], [0.04, 0.68, 0.11], 0.012, scrap, 1), ...chain([0.04, 0.68, 0.11], [0.12, 0.56, 0.06], 0.012, scrap, 1));
    p.push(S.torus(0.1, 0.012).scale(1).at(0, 0.52, -0.01).color(LEATHER).pbr(0.8).blend(0.004));
    for (const sz of [1, -1]) torso.hard.push(H.sheet(0.1, 0.18, 3, 5, (u, vv) => [Math.sin(vv * 8 + u * 3) * 0.006, 0, (1 - vv) * 0.025 * sz]).rot(0, sz > 0 ? 0 : 180, 0).at(0, 0.43, sz > 0 ? 0.085 : -0.09).color(cloth).pbr(0.92)
      .shade((x, y) => (y < -0.05 && Math.sin(x * 160) > 0.3 ? rgb(tone(cloth, 0, 0, -0.14)) : null)));
  }
  torso.prims.push(...scatter(torso.prims, 7, rnd, { y0: 0.55, y1: 0.86, axis: [0, 0] }, (s, i) => blotch(s, 0.03 + rnd() * 0.02, [skinD, raw, mix(skin, 0x6a4a5a, 0.5)][i % 3])));
  torso.prims.push(...scatter(torso.prims, 9, rnd, { y0: 0.58, y1: 0.84, axis: [0, 0] }, (s, i) => (i % 3 ? boil(s, 0.009 + rnd() * 0.008) : sore(s, 0.011))));
  // back tentacles
  for (const sx of [1, -1]) {
    const X = sideX(sx), pts = [[0.07, 0.8, -0.09], [0.13, 0.86, -0.18], [0.18, 0.86, -0.26], [0.2, 0.8, -0.32]].map(X), radii = [0.026, 0.02, 0.013, 0.005];
    let parent = 'torso';
    for (let i = 0; i < 3; i++) {
      const n = N(`tent${sx > 0 ? 'L' : 'R'}${i}`, parent, pts[i], { rig: 'tentacles', detail: 0.8, minRes: 24 });
      n.prims.push(tk(S.sphere(radii[i]).at(...pts[i])), tk(bone(pts[i], pts[i + 1], radii[i], radii[i + 1]).blend(0.008)));
      for (let j = 0; j < 2; j++) { const q = lerp3(pts[i], pts[i + 1], (j + 0.5) / 2), r = radii[i] * 0.8; n.prims.push(S.sphere(r * 0.5).at(...add3(q, [0, -r, 0])).color(tentU).paint(r * 0.1, r * 0.15)); }
      parent = n.name;
    }
  }
  // head: thrust forward, crowned in chitin, a cluster of glossy eyes, mandibles either side of a lamprey mouth
  const HY = 0.915, HZ = 0.1;
  const head = N('head', 'torso', [0, 0.84, 0.04], { rig: 'head', detail: 1.05, minRes: 28 });
  {
    const p = head.prims;
    p.push(sk(S.capsule([0, 0.82, 0.0], [0, 0.88, 0.07], 0.04, 0.036)));
    p.push(sk(S.ellipsoid(0.058, 0.062, 0.072).rot(-15, 0, 0).at(0, HY, HZ).blend(0.03)));
    p.push(sk(S.ellipsoid(0.046, 0.04, 0.045).at(0, HY - 0.04, HZ + 0.035).blend(0.03)));
    p.push(shl(S.ellipsoid(0.07, 0.024, 0.09).rot(-12, 0, 0).at(0, HY + 0.046, HZ - 0.015).blend(0.006)));          // carapace
    for (let i = 0; i < 3; i++) head.hard.push(spike([0, HY + 0.06 - i * 0.012, HZ - 0.04 - i * 0.03], [0, 0.6, -1], 0.04 - i * 0.008, 0.012, C.tip, [0, 1, 0], 0.25));
    for (const sx of [1, -1]) p.push(S.box(0.004, 0.006, 0.08, 0.002).rot(-12, sx * 20, 0).at(sx * 0.03, HY + 0.068, HZ - 0.02).color(tone(shell, 0, 0, -0.15)).paint(0.003, -0.002));
    p.push(shl(S.ellipsoid(0.04, 0.02, 0.05).rot(-30, 0, 0).at(0, HY + 0.04, HZ + 0.045).blend(0.006)));
    p.push(S.ellipsoid(0.028, 0.026, 0.03).at(0, HY - 0.045, HZ + 0.075).color(MAWD).cut(0.004));                 // round mouth
    p.push(S.torus(0.025, 0.006).rot(90, 0, 0).at(0, HY - 0.045, HZ + 0.073).color(raw).pbr(0.4).blend(0.006));
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; head.hard.push(spike([Math.cos(a) * 0.022, HY - 0.045 + Math.sin(a) * 0.022, HZ + 0.072], [-Math.cos(a), -Math.sin(a), -0.6], 0.012, 0.003, 0xd8cca0, [0, 0, 1], 0).lod(1)); }
    const eyes = [[0.022, 0.012, 0.012], [-0.022, 0.012, 0.012], [0.04, 0.0, 0.008], [-0.038, -0.002, 0.009], [0.0, 0.028, 0.008]];
    for (const [x, y, r] of eyes) {
      const q = surfAt(distanceField(p), [x, HY + y, HZ + 0.3], [x, HY + y, HZ]).p;
      p.push(S.sphere(r * 1.25).at(...q).color(0x1a0a08).cut(0.003));
      head.hard.push(H.sphere(r, 10).at(q[0], q[1], q[2] - r * 0.3).color(0x120c10).pbr(0.05, 0.2));
      head.hard.push(H.sphere(r * 0.3, 6).at(q[0] + r * 0.3, q[1] + r * 0.35, q[2] + r * 0.55).color(0xc8c060).glow(0.6).lod(1));
    }
  }
  for (const sx of [1, -1]) {
    const X = sideX(sx), piv = X([0.04, HY - 0.035, HZ + 0.05]);
    const m = N(`mand${sx > 0 ? 'L' : 'R'}`, 'head', piv, { rig: 'mandibles', detail: 1.0, minRes: 26 });
    m.prims.push(shl(S.sphere(0.016).at(...piv)));
    m.hard.push(...horn([piv, X([0.06, HY - 0.05, HZ + 0.08]), X([0.055, HY - 0.065, HZ + 0.115]), X([0.025, HY - 0.07, HZ + 0.13])], 0.012, [shell, C.tip, 0xe8dcc0], { rings: 6, ripple: 0.05 }));
  }
  // arms: the right a crab claw; the left a tentacle whip (or a second claw)
  const twin = v === 'twin';
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', X = sideX(sx), clawSide = sx < 0 || twin;
    const pts = clawSide ? [X([0.17, 0.81, 0.0]), X([0.22, 0.61, 0.05]), X([0.2, 0.45, 0.12])] : [X([0.16, 0.81, 0.0]), X([0.2, 0.63, 0.02]), X([0.2, 0.54, 0.05])];
    const a = addArm(N, nm, 'torso', pts, clawSide ? [0.05, 0.044, 0.04] : [0.042, 0.034, 0.03], sk, { hand: 'none', detail: 0.72, minRes: 22 });
    if (clawSide) {
      a.up.prims.push(shl(S.ellipsoid(0.07, 0.06, 0.07).rot(0, 0, sx * -30).at(...add3(a.Sp, X([0.02, 0.02, 0]))).blend(0.008)));
      for (let i = 0; i < 3; i++) { a.up.prims.push(S.torus(0.066 - i * 0.012, 0.004).rot(0, 0, sx * -30).at(...add3(a.Sp, X([0.02 + i * 0.008, 0.035 + i * 0.012, 0]))).color(tone(shell, 0, 0, -0.15)).paint(0.003, -0.002)); a.up.hard.push(spike(add3(a.Sp, X([0.04 + i * 0.012, 0.06, -0.03 + i * 0.03])), X([0.4, 1, -0.2]), 0.045 - i * 0.008, 0.012, C.tip, [0, 0, 1], 0.25)); }
      crabClaw(N, `fore${nm}`, a, C, nm);
    } else {
      a.fo.prims.push(S.ellipsoid(0.04, 0.07, 0.04).at(...lerp3(a.El, a.Wr, 0.8)).color(tent).paint(0.03));
      a.fo.prims.push(S.ellipsoid(0.035, 0.03, 0.035).at(...lerp3(a.El, a.Wr, 0.5)).color(raw).paint(0.02));
      const wp = [a.Wr, [0.235, 0.45, 0.09], [0.265, 0.36, 0.15], [0.275, 0.28, 0.24], [0.245, 0.24, 0.33], [0.19, 0.26, 0.38], [0.155, 0.31, 0.37], [0.15, 0.36, 0.32]], wr = [0.036, 0.032, 0.027, 0.022, 0.016, 0.011, 0.007, 0.002];
      let parent = `fore${nm}`;
      for (let i = 0; i < wp.length - 1; i++) {
        const n = N(`whip${i}`, parent, wp[i], { rig: 'whip', detail: 0.8, minRes: 24 });
        n.prims.push(tk(S.sphere(wr[i]).at(...wp[i])), tk(bone(wp[i], wp[i + 1], wr[i], wr[i + 1]).blend(0.008)));
        n.prims.push(S.ellipsoid(wr[i] * 0.6, len3(sub3(wp[i + 1], wp[i])) * 0.5, wr[i] * 0.6).at(...add3(lerp3(wp[i], wp[i + 1], 0.5), [0, -wr[i] * 0.7, 0])).color(tentU).paint(wr[i] * 0.3, wr[i] * 0.1));
        for (let j = 0; j < 2; j++) { const q = lerp3(wp[i], wp[i + 1], (j + 0.5) / 2); n.prims.push(S.sphere(wr[i] * 0.32).at(...add3(q, [0, -wr[i] * 0.85, 0])).color(0xe8c8c0).paint(wr[i] * 0.08, wr[i] * 0.12)); }   // suckers
        if (i >= 3) n.hard.push(spike(wp[i + 1], sub3(wp[i + 1], wp[i]), 0.02, 0.004, C.tip, [0, 1, 0], 0.2).lod(1));
        parent = n.name;
      }
      n0Drip(N, a, skin);
    }
  }
  return { kind: 'plague.forsaken', attack: 'claw', hold: 'none', variant: v, nodes: finish(N.nodes) };
}
function n0Drip(N, a, skin) { a.fo.hard.push(H.tube([add3(a.Wr, [0, -0.01, 0.02]), add3(a.Wr, [0.003, -0.04, 0.025]), add3(a.Wr, [0, -0.07, 0.02])], [0.004, 0.003, 0.006], 8, 5).color(mix(skin, 0xd8e0a0, 0.5)).pbr(0.06).lod(1)); }

// =====================================================================================
//  mortal animators
// =====================================================================================
/** both arms turned together about X (so a two-handed grip holds) */
function bothArms(rig, base, ax, fx) { const { R } = base; (rig.arms || []).forEach((a) => R(a, ax)); (rig.forearms || []).forEach((f) => R(f, fx)); }

/** bloat-king: a heavy rolling gait; a two-handed overhead blow or a reaping sweep; maw, tentacles and the third arm never still */
function bloatAnim(rig, inner, c, base) {
  const { R, keys } = base, t = c.t, ph = c.phase || 0, k = c.moving ? 1 : 0, s = inner.scale.y || 1;
  const gait = legsWalk(rig, c, base, 6.2, 0.38, 0.5, 0.08), step = Math.sin(gait), idle = Math.sin(t * 1.1 + ph);
  let ax = -0.04 + idle * 0.03 + step * 0.04 * k, fx = 0, tx = 0.03 + k * 0.05, ty = -step * 0.07 * k, tz = step * 0.06 * k + idle * 0.015;
  if (c.atk >= 0) {
    const a = c.atk;
    if (rig.variant === 'scythe') {
      ax = keys(a, [[0, 0], [0.38, -1.15], [0.62, -0.25], [1, 0]]); fx = keys(a, [[0, 0], [0.38, -0.3], [0.62, 0.1], [1, 0]]);
      ty = keys(a, [[0, 0], [0.38, 0.75], [0.62, -0.7], [1, 0]]); tx = keys(a, [[0, 0.03], [0.38, -0.1], [0.62, 0.25], [1, 0.03]]);
    } else {
      ax = keys(a, [[0, 0], [0.4, -2.0], [0.6, 0.35], [1, 0]]); fx = keys(a, [[0, 0], [0.4, -0.45], [0.6, 0.12], [1, 0]]);
      tx = keys(a, [[0, 0.03], [0.4, -0.22], [0.6, 0.38], [1, 0.03]]); ty = keys(a, [[0, 0], [0.4, 0.15], [0.6, -0.1], [1, 0]]);
    }
  }
  bothArms(rig, base, ax, fx);
  R(rig.torso, tx, ty, tz);
  R(rig.head, -tx * 0.4 + idle * 0.03, -ty * 0.3, 0);
  // the chest-mouth gapes, slobbers, and roars on the blow
  (rig.maw || []).forEach((m) => R(m, c.atk >= 0 ? 0.55 * bellK(c.atk) : 0.08 + 0.1 * Math.max(0, Math.sin(t * 1.7 + ph))));
  // the tentacles coil and lash; the third arm paws at the air
  (rig.tentacles || []).forEach((n, i) => { const j = i % 4, w = c.atk >= 0 ? 1.8 : 1; R(n, Math.sin(t * 1.6 + ph - j * 0.8 + i) * 0.22 * w, Math.sin(t * 1.1 + ph - j * 0.6) * 0.25 * w, Math.cos(t * 1.3 + ph - j * 0.7) * 0.2 * w); });
  const E = rig.extra || [];
  R(E[0], Math.sin(t * 2.3 + ph) * 0.25 - (c.atk >= 0 ? 0.6 * bellK(c.atk) : 0), 0, Math.sin(t * 1.7 + ph) * 0.15);
  R(E[1], -0.3 + Math.sin(t * 3.1 + ph + 1) * 0.35);
  // the flail head swings behind the haft
  const fl = one(rig.flail);
  if (fl) R(fl, (c.atk >= 0 ? keys(c.atk, [[0, 0], [0.4, 1.4], [0.6, -1.6], [0.8, 0.5], [1, 0]]) : Math.sin(t * 2.2 + ph) * 0.18 + step * 0.25 * k), 0, Math.sin(t * 1.7 + ph) * 0.15);
  inner.position.y = k * Math.abs(Math.cos(gait)) * 0.015 * s;
  if (c.dead > 0) slump(rig, inner, c, base, -1, 0.16); else { inner.rotation.x = 0; inner.rotation.z = 0; }
}

/** carry a shield on the left forearm: raised across the body to guard, punched forward on the blow */
function shieldArm(rig, c, base, brace = 0) {
  const { R } = base, A = rig.arms || [], F = rig.forearms || [];
  const guard = c.atk >= 0 ? bellK(c.atk) : 0;
  R(A[0], -0.25 - brace - guard * 0.25 + Math.sin(c.t * 1.5 + (c.phase || 0)) * 0.02, 0, 0.05 + guard * -0.12);
  R(F[0], -0.75 + brace * 0.4 - guard * 0.2);
}
/** fever-thrall: a lurching, twitching, pain-numbed jog; the axe hacks wildly */
function thrallAnim(rig, inner, c, base) {
  const { R } = base, t = c.t, ph = c.phase || 0, k = c.moving ? 1 : 0, s = inner.scale.y || 1;
  const gait = legsWalk(rig, c, base, 9.6, 0.6, 1.0, 0.12), step = Math.sin(gait);
  const twitch = Math.max(0, Math.sin(t * 0.9 + ph * 1.7)) ** 6;                          // a fever-spasm every few seconds
  const A = rig.arms || [], F = rig.forearms || [];
  if (c.atk >= 0) base.upperBody(rig, c, 'swing');
  else {
    R(A[1], -0.15 - step * 0.35 * k, 0, -0.08); R(F[1], -0.5 - 0.3 * k);
    R(rig.torso, 0.1 + k * 0.12, -step * 0.12 * k + Math.sin(t * 13 + ph) * 0.05 * twitch, step * 0.05 * k + Math.sin(t * 0.7 + ph) * 0.03);
  }
  shieldArm(rig, c, base, 0);
  R(rig.head, 0.05 + Math.sin(t * 17 + ph) * 0.12 * twitch, Math.sin(t * 0.8 + ph) * 0.3 * (1 - k) + Math.sin(t * 11 + ph) * 0.1 * twitch, Math.sin(t * 0.6 + ph * 2) * 0.12);
  R(rig.jaw, 0.12 + 0.08 * Math.max(0, Math.sin(t * 3 + ph)) + (c.atk >= 0 ? 0.25 * bellK(c.atk) : 0));
  inner.position.y = k * Math.abs(Math.sin(gait)) * 0.03 * s;
  if (c.dead > 0) base.die(inner, c); else { inner.rotation.x = 0; inner.rotation.z = 0; }
}
/** festering guard: a slow, unyielding advance, the shield braced before it; it stabs out from behind the wall */
function guardAnim(rig, inner, c, base) {
  const { R } = base, t = c.t, ph = c.phase || 0, k = c.moving ? 1 : 0, s = inner.scale.y || 1;
  const gait = legsWalk(rig, c, base, 6.6, 0.36, 0.55, 0.1), step = Math.sin(gait), idle = Math.sin(t * 1.2 + ph);
  const A = rig.arms || [], F = rig.forearms || [];
  if (c.atk >= 0) base.upperBody(rig, c, 'thrust');
  else { R(A[1], -0.1 - step * 0.08 * k, 0, -0.06); R(F[1], -0.45); R(rig.torso, 0.06 + 0.04 * k, -step * 0.04 * k, step * 0.04 * k + idle * 0.01); }
  // the shield is held up and still while the rest of him works: only the step shows in it
  const A0 = A[0], F0 = F[0];
  R(A0, -0.06 + step * 0.03 * k + (c.atk >= 0 ? 0.08 * bellK(c.atk) : 0), 0, 0.02); R(F0, -0.08);
  R(rig.head, idle * 0.03, Math.sin(t * 0.5 + ph) * 0.1 * (1 - k), 0);
  inner.position.y = k * Math.abs(Math.cos(gait)) * 0.012 * s;
  if (c.dead > 0) slump(rig, inner, c, base, 1, 0.08); else { inner.rotation.x = 0; inner.rotation.z = 0; }
}
/** forsaken: a jerky, crab-like scuttle; mandibles clicking, the whip writhing; claw snaps and the whip lashes */
function forsakenAnim(rig, inner, c, base) {
  const { R, keys } = base, t = c.t, ph = c.phase || 0, k = c.moving ? 1 : 0, s = inner.scale.y || 1;
  const gait = legsWalk(rig, c, base, 8.4, 0.5, 0.8, 0.15), step = Math.sin(gait);
  const jerk = Math.max(0, Math.sin(t * 1.3 + ph * 2.3)) ** 8;
  const A = rig.arms || [], F = rig.forearms || [];
  if (c.atk >= 0) base.upperBody(rig, c, 'claw');
  else {
    R(A[1], -0.2 + step * 0.25 * k + Math.sin(t * 1.4 + ph) * 0.05, 0, -0.12); R(F[1], -0.5);
    R(A[0], -0.15 - step * 0.25 * k, 0, 0.1); R(F[0], -0.35);
    R(rig.torso, 0.18 + 0.06 * k, -step * 0.1 * k + Math.sin(t * 9 + ph) * 0.15 * jerk, step * 0.07 * k);
  }
  R(rig.head, -0.1 + Math.sin(t * 15 + ph) * 0.2 * jerk, Math.sin(t * 0.9 + ph) * 0.35 * (1 - k * 0.5) + Math.sin(t * 7 + ph) * 0.25 * jerk, Math.sin(t * 0.7 + ph) * 0.2);
  const click = c.atk >= 0 ? bellK(c.atk * 2 % 1) : Math.max(0, Math.sin(t * 9 + ph)) * (0.5 + 0.5 * Math.sin(t * 0.8 + ph));
  (rig.mandibles || []).forEach((m, i) => R(m, 0, (i ? -1 : 1) * (0.35 * click - 0.05), 0));
  (rig.pincer || []).forEach((p, i) => R(p, c.atk >= 0 ? keys(c.atk, [[0, 0], [0.3, 0.7], [0.5, -0.05], [1, 0]]) : 0.15 + 0.15 * Math.max(0, Math.sin(t * 2.1 + ph + i * 2))));
  const lash = c.atk >= 0 ? bellK(clamp((c.atk - 0.25) / 0.6)) : 0;
  (rig.whip || []).forEach((n, i) => R(n, Math.sin(t * 3.2 + ph - i * 0.9) * (0.14 + 0.03 * i) - lash * (0.5 - i * 0.2), Math.sin(t * 2.4 + ph - i * 0.7) * 0.2 + lash * 0.3, Math.cos(t * 2.8 + ph - i * 0.8) * 0.15));
  (rig.tentacles || []).forEach((n, i) => { const j = i % 3; R(n, Math.sin(t * 2.0 + ph - j * 0.9 + i) * 0.25, Math.sin(t * 1.5 + ph - j * 0.7 + i * 2) * 0.3, 0); });
  inner.position.y = k * Math.abs(Math.sin(gait)) * 0.02 * s;
  if (c.dead > 0) base.die(inner, c); else { inner.rotation.x = 0; inner.rotation.z = 0; }
}

const guard = (fn) => (def, o) => fn(def || {}, o && typeof o === 'object' ? o : {});
const ALL = { rotTallyman, miteSwarm, bloatKing, feverThrall, festerGuard, warpedForsaken };
export const bodies = Object.fromEntries(Object.entries(ALL).map(([k, f]) => [k, guard(f)]));
export const animators = { 'plague.tally': tallyAnim, 'plague.mites': mitesAnim, 'plague.bloat': bloatAnim, 'plague.thrall': thrallAnim, 'plague.guard': guardAnim, 'plague.forsaken': forsakenAnim };
