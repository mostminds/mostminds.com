// The Carnival of Chaos troupe, part A: the first fifteen acts of the troupe roster (src/data/carnivalTroupe.js).
//
// Units covered here (part B covers the rest of the roster, so the two never overlap):
//   troupe_fireEater, troupe_swordSwallower, troupe_knifeThrower, troupe_poxJuggler, troupe_tightrope,
//   troupe_unicyclist, troupe_ironLifter, troupe_twoHeaded, troupe_contortionist, troupe_seltzerClown,
//   troupe_roustabout, troupe_lionTamer, troupe_rotLion, troupe_mangeBear, troupe_carouselArcher
//
//   bodies.fireEater(def, o)        bare-chested fire-eater: a flaming torch in each hand, one at his lips; spits fire  'troupeA.fire'
//   bodies.swordSwallower(def, o)   gaunt showman, head tipped back, a rapier held hilt-up over his mouth, a sabre     'troupeA.sword'
//   bodies.knifeThrower(def, o)     spangled bolero, crossed knife bandoliers, a target board on his back             'troupeA.knife'
//   bodies.poxJuggler(def, o)       plump harlequin keeping five grinning pox-heads in the air                        'troupeA.juggle'
//   bodies.tightropeWalker(def, o)  slight acrobat on the toes of one foot, a weighted balancing pole                  'troupeA.rope'
//   bodies.unicyclist(def, o)       clown on a tall unicycle with a spiked jousting stick and a bugle                  'troupeA.uni'
//   bodies.ironLifter(def, o)       moustached strongman in a leopard singlet hoisting a globe barbell                'troupeA.iron'
//   bodies.twoHeadedMarvel(def, o)  the two-headed, six-armed tattooed woman, a weapon in every hand                   'troupeA.marvel'
//   bodies.contortionist(def, o)    harlequin bent backwards into a bridge, scuttling on hands and feet               'troupeA.contort'
//   bodies.seltzerClown(def, o)     round clown-doctor with a seltzer siphon, a carpet-bag and a giant syringe        'troupeA.seltzer'
//   bodies.roustabout(def, o)       tent-hand with a sledgehammer on his shoulder, rope and stakes on his back        'troupeA.roust'
//   bodies.lionTamer(def, o)        hussar-jacketed tamer, a whip mid-crack and a chair held legs-out                 'troupeA.tamer'
//   bodies.rotLion(def, o)          gaunt mangy circus lion with sores, a studded collar and a saddle-cloth           'troupeA.lion'
//   bodies.mangeBear(def, o)        huge dancing bear upright in a fez and ruff, a ball-and-chain on one leg          'troupeA.bear'
//   bodies.carouselArcher(def, o)   a painted carousel horse come to life, pole and all, ridden by a bowman           'troupeA.carousel'
//
// Options (all optional, colours are hex numbers): skin, cloth, cloth2 for every performer, plus
//   fireEater torch (false: no flames); ironLifter singlet, spots, moustache; twoHeadedMarvel ink, ink2, cloth, cloth2;
//   seltzerClown nose; unicyclist wheel; lionTamer coat, trim; rotLion fur, mane, sores, collar; mangeBear fur, fez, ruff;
//   carouselArcher mount, saddle, pole, cloth (the rider's jacket), rider (a humanoid descriptor to seat instead).
//
// Authoring convention (carnival.js / plague*.js): one rest-pose space, Y up, facing +Z, feet on y = 0, a man stands
// 1.0 tall; every node records the point it pivots about (`o`) and finish() moves its pieces into node space. The
// performers are people, not daemons: human proportions (head about an eighth of the height), faces sculpted at a high
// head detail. The mange-bear is size 2 and stands about 1.9 tall; the lion is about 0.65 at the shoulder; the
// carousel horse about 0.8 at the withers with the rider seated on it.
// Budget (high preset, LOD0): every body <= 40k triangles, level 1 about a quarter, level 2 under a tenth, the far mesh
// a few thousand. Fine detail (spangles, rivets, teeth, flies, tattoo linework) sits on .lod(0) / .lod(1).
//
// Rig keys: the stock ones (torso, head, jaw, legs[2], shins[2], arms[2], forearms[2], weapon) where they exist, plus
//   flames    fire-eater: the two torch flames (flicker);  gout: the spat cone of fire (shown while attacking)
//   blades    sword-swallower: the sabre in the left hand (the rapier is `weapon`)
//   knives    knife-thrower: the fan of knives in the throwing hand (hidden as one flies)
//   balls     juggler: the five pox-heads, each pivoting at the juggling loop's centre (placed every frame)
//   pole      tightrope walker: the balancing pole
//   wheels    unicyclist: the wheel;  cranks: the pedal crank;  horn: the bugle on its cord
//   heads     the Marvel: her two heads [left (bearded), right];  arms/forearms[6]: [upper L, upper R, middle L,
//             middle R, lower L, lower R];  whip: the bullwhip's lash segments
//   spray     seltzer clown: the tonic mist (shown while healing)
//   whip      lion-tamer: five lash segments;  chair: the bentwood chair
//   tail      lion: tail segments;  mane;  legs/shins[4] FL FR BL BR, body (the trunk), head, jaw
//   chain     bear: the ball and chain on the right hind leg;  tassel: the fez's tassel
//   carousel  mount keys body, mneck, mhead, legs[4], shins[4], tail[] (rotSteedRider's convention); the rider keeps the
//             stock humanoid keys (torso, head, arms, forearms, hands, weapon)
import * as THREE from 'three';
import { S, H, rgb, noise3, distanceField } from '../sculpt.js';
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
const BRASS = 0x9a7430, GOLD = 0xc8a040, CREAM = 0xe4dcc0, RED = 0xb02a26, YEL = 0xd8b030, PURP = 0x6a2a6a, RUST = 0x6e4428, IRON = 0x3a3430,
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
  if (PLG.on && (PLG.spine || PLG.knee)) hunch(nodes, PLG);
  if (PLG.on && ((PLG.det && PLG.det !== 1) || PLG.detRig)) for (const n of nodes) { const k = PLG.detRig?.[n.rig] ?? PLG.det ?? 1; n.detail = (n.detail ?? 1) * k; if (n.minRes) n.minRes = Math.round(n.minRes * Math.min(1, k + 0.1)); }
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
    if (n.rot) out.rot = n.rot;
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
  part.prims.push(S.sphere(r * 1.8).at(...p).color(C.boilR).paint(r * 0.35, r * 0.25));
  part.prims.push(S.sphere(r).at(...add3(p, mul3(n, r * 0.45))).color(C.pus).pbr(0.12).blend(r * 0.45));
  part.prims.push(S.sphere(r * 0.35).at(...add3(p, mul3(n, r * 1.35))).color(0xe8e09a).pbr(0.08).paint(r * 0.15));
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
  if (PLG.on && opt.plague !== false) radii = [radii[0] * PLG.leg, radii[1] * PLG.leg, radii[2] * Math.max(0.85, PLG.leg)];
  up.prims.push(sk(S.capsule(J, K, radii[0], radii[1])));
  up.prims.push(sk(S.ellipsoid(radii[0] * m, radii[0] * m * 1.2, radii[0] * m * 1.15).at(...lerp3(J, K, 0.3)).blend(0.04)));
  up.prims.push(sk(S.sphere(radii[1] * 1.08).at(...K).blend(0.02)));
  lo.prims.push(sk(S.sphere(radii[1] * (PLG.on && opt.plague !== false ? PLG.knob : 1.02)).at(...K)));
  lo.prims.push(sk(S.capsule(K, A, radii[1], radii[2]).blend(0.02)));
  lo.prims.push(sk(S.ellipsoid(radii[1] * 0.95, radii[1] * 1.3, radii[1] * 1.05).at(...add3(lerp3(K, A, 0.28), [0, 0, -radii[1] * 0.25])).blend(0.03)));
  const ft = opt.foot ?? {}, fl = ft.len ?? radii[2] * 2.6, fw = ft.w ?? radii[2] * 1.5, fc = ft.col ?? null;
  const skf = (q) => (fc != null ? sk(q).color(fc) : sk(q));
  if (ft.kind === 'boot') {
    const fy = F[1], tilt = ft.tilt ?? 0;
    lo.prims.push(skf(S.capsule(A, [F[0], fy + fw * 0.7, F[2] + fl * 0.05], radii[2] * 1.1, fw * 0.8).blend(0.02)));
    lo.prims.push(skf(S.ellipsoid(fw, fw * 0.62, fl * 0.55).rot(tilt, 0, 0).at(F[0], fy + fw * 0.55, F[2] + fl * 0.25).blend(0.02)));
    lo.prims.push(skf(S.box(fw * 2, fw * 0.3, fl * 1.08, fw * 0.12).rot(tilt, 0, 0).at(F[0], fy + fw * 0.14, F[2] + fl * 0.23).blend(0.012)).color(ft.sole ?? 0x1a120c));
  } else {
    const fy = F[1];
    lo.prims.push(skf(S.capsule(A, add3(F, [0, fw * 0.55, 0]), radii[2], fw * 0.75).blend(0.02)));
    lo.prims.push(skf(S.ellipsoid(fw, fw * 0.55, fl * 0.5).at(F[0], fy + fw * 0.5, F[2] + fl * 0.3).blend(0.025)));
    const nt = ft.toes ?? 3, cl = ft.clawLen ?? fl * 0.4;
    for (let i = 0; i < nt; i++) {
      const a = (i - (nt - 1) / 2) * (ft.spread ?? 0.42), d = [Math.sin(a), 0, Math.cos(a)];
      const tb = [F[0] + d[0] * fl * 0.5, fy + fw * 0.36, F[2] + fl * 0.3 + d[2] * fl * 0.5];
      lo.prims.push(skf(S.capsule([F[0] + d[0] * fl * 0.1, fy + fw * 0.4, F[2] + fl * 0.25], tb, fw * 0.36, fw * 0.3).blend(0.012)));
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
//  the human kit: faces, bodies and limbs for the troupe's performers
// =====================================================================================
const PALE = 0xcdb8a4, HAIR = 0x2a1c14, BLACKC = 0x1a1716, WHITE = 0xece6da, TEAL = 0x1f4a4a, BLUE = 0x2e5a86;
/** skin: fine pores, a little mottling */
const skinF = (skin) => (q) => (PLG.on ? q.color(skin).bump(0.0085 * PLG.lumpAmp, 10, 'noise').tint(0.34, 9).pbr(0.4, 0) : q.color(skin).bump(0.0007, 55, 'noise').tint(0.22, 16).pbr(0.42, 0));
/** cloth: a weave and a soft mottle */
const clothF = (c0, rough = 0.85, amp = 0.0011) => (q) => q.color(c0).bump(amp, 70, 'weave').tint(0.1, 16).pbr(rough);
/** leather */
const leatherF = (c0 = LEATHER) => (q) => q.color(c0).bump(0.0012, 30, 'noise').tint(0.18, 10).pbr(0.6, 0);
/** a band of paint (trim, stripes, tattoos) along a segment a->b, radius r, raised by `raise` */
const band = (a, b, r, color, raise = 0, soft = 0.003) => S.capsule(a, b, r).color(color).paint(soft, raise);
/** a ring of paint round a limb (cuffs, garters, stocking stripes): centre c, axis dir, radius R, half-width w */
const cuff = (c, dir, R, w, color, raise = 0.002) => orient(S.cyl(R, w * 2), c, dir).color(color).paint(0.003, raise);

/**
 * A human head on its neck: node `name` under parent, pivoting at the neck base nb. F:
 *   c        head centre;  s  size (1 = a man's);  wide  breadth factor
 *   sk       skin prim fn;  skin  hex (for the darker creases)
 *   nose     'straight' | 'bulb' | 'hook' | 'long' | 'snub';  noseC  bulb colour
 *   mouth    'flat' | 'grin' | 'frown' | 'open' | 'smile';  lips  colour
 *   eye      { iris, white };  kohl  (black liner);  brow  colour (bushy brows)
 *   hair     { style: 'slick' | 'part' | 'bun' | 'bald' | 'cap' | 'curly' | 'pinned', col }
 *   moustache 'handlebar' | 'waxed' | 'pencil';  beard  'full' | 'stubble';  chops  (mutton-chop whiskers);  facial colour
 *   paint    { base (white face), grin | frown (painted red mouth), col }
 *   earrings colour;  scar  (a raked cheek)
 * Returns { hd, L (head-space point helper), c, s, top (crown point) }.
 */
function humanHead(N, parent, nb, F, name = 'head', rig = 'head') {
  // plague faces (PLG.face): an oversized lumpy skull, sunken mismatched eyes, the nose rotted to a hole (or a bulbous
  // growth), a wide rotten grin or a drooling maw, sagging jowls. F.face === false keeps the old human face.
  const pf = PLG.on && PLG.face !== false && F.face !== false;
  const kH = pf ? (F.big ?? PLG.head) : 1, s0 = F.s ?? 1, s = s0 * kH, wd = (F.wide ?? 1) * (pf ? 1.05 : 1);
  const c = pf ? [F.c[0], F.c[1] + 0.028 * s0 * (kH - 1), F.c[2] + 0.02 * (kH - 1)] : F.c, sk = F.sk;
  const L = (x, y, z) => [c[0] + x * s * wd, c[1] + y * s, c[2] + z * s];
  const hd = N(name, parent, nb, { rig, detail: (F.detail ?? 1.65) * (pf ? PLG.headDet : 1), minRes: 24 });
  const p = hd.prims, hard = hd.hard, rnd = rng(hashStr(name + ':' + c.join(',') + ':' + (F.skin ?? 0)));
  const skinD = tone(F.skin ?? PALE, 0.0, 0.05, -0.12), skinR = mix(F.skin ?? PALE, 0xc0604a, 0.3), skinDD = mix(tone(F.skin ?? PALE, 0, 0, -0.22), PX.grime, 0.35);
  const lumpy = (q) => (pf ? q.bump(0.0032 * s, 9 / s, 'noise') : q);
  // neck, skull, the face's mass, jaw and chin
  p.push(sk(S.capsule(nb, L(0, -0.05, -0.008), 0.033 * s * (F.neck ?? 1), 0.03 * s)));
  p.push(lumpy(sk(S.ellipsoid(0.053 * s * wd, 0.062 * s, 0.06 * s).at(...L(0, 0.006, -0.008)))));
  p.push(lumpy(sk(S.ellipsoid(0.043 * s * wd, 0.04 * s, 0.042 * s).at(...L(0, -0.03, 0.016)).blend(0.02 * s))));
  p.push(sk(S.ellipsoid(0.018 * s, 0.015 * s, 0.016 * s).at(...L(0, -0.058, 0.042)).blend(0.014 * s)));
  if (pf) {
    // a lopsided cranium: a swollen lobe to one side, tumours on the crown, heavy sagging jowls and an underslung jaw
    const lob = rnd() < 0.5 ? 1 : -1;
    p.push(lumpy(sk(S.ellipsoid(0.034 * s, 0.04 * s, 0.042 * s).at(...L(lob * 0.026, 0.03, -0.018)).blend(0.016 * s))));
    for (let i = 0; i < (F.tumours ?? 4); i++) {
      const a = rnd() * Math.PI * 2, b = 0.25 + rnd() * 0.9, rr = (0.008 + rnd() * 0.011) * s;
      const d = [Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b) * 0.6 - 0.45];
      p.push(sk(S.sphere(rr).at(...L(d[0] * 0.052, 0.006 + d[1] * 0.06, -0.008 + d[2] * 0.06)).blend(rr * 0.7)));
    }
    for (const sx of [1, -1]) p.push(sk(S.ellipsoid(0.017 * s, 0.022 * s, 0.017 * s).at(...L(sx * 0.033, -0.054, 0.024)).blend(0.012 * s)));
    p.push(sk(S.ellipsoid(0.03 * s, 0.014 * s, 0.022 * s).at(...L(0, -0.066, 0.038)).blend(0.012 * s)));
    p.push(S.ellipsoid(0.05 * s, 0.012 * s, 0.04 * s).at(...L(0, -0.068, 0.012)).color(skinDD).paint(0.006 * s));
  }
  const eyeOf = (sx) => (sx < 0 && F.eye2 ? F.eye2 : F.eye) ?? {};
  for (const sx of [1, -1]) {
    const ey = eyeOf(sx);
    // mismatched eyes: one bulging, one shrunken and lower, both sunk in bruised sockets
    const ek = ey.big ?? (pf ? (sx > 0 ? 1.42 : 0.68) : 1), edy = pf && sx < 0 ? -0.006 : 0, ez = pf ? 0.044 : 0.0485;
    p.push(sk(S.ellipsoid(0.014 * s, 0.016 * s, 0.018 * s).at(...L(sx * 0.033, -0.04, 0.0)).blend(0.02 * s)));                 // the jaw's angle
    p.push(sk(S.ellipsoid(0.012 * s, 0.008 * s, 0.01 * s).at(...L(sx * 0.034, -0.01, 0.036)).blend(0.018 * s)));               // cheekbone
    if (!F.cyclops) {
      p.push(S.sphere((pf ? 0.0135 * Math.max(0.85, ek) : 0.0115) * s).at(...L(sx * 0.0205, edy, 0.056)).color(mix(F.skin ?? PALE, skinD, 0.5)).cut(0.009 * s));   // eye socket
      if (pf) p.push(S.sphere(0.019 * s * Math.max(0.85, ek)).at(...L(sx * 0.0205, edy - 0.002, 0.05)).color(mix(PX.bruise, skinDD, 0.4)).paint(0.004 * s));
    }
    p.push(sk(S.ellipsoid(0.008 * s, 0.017 * s, 0.011 * s).rot(0, sx * 20, sx * 8).at(...L(sx * 0.054, -0.006, -0.002)).blend(0.006 * s)));   // ears
    p.push(S.sphere(0.005 * s).at(...L(sx * 0.058, -0.004, 0.0)).color(skinD).cut(0.002 * s));
    if (!F.cyclops) {
      hard.push(eyeAt(L(sx * 0.0205, edy - 0.0005, ez), [sx * 0.12, 0, 1], 0.0094 * s * ek, { iris: ey.iris ?? 0x4a3a22, white: ey.white ?? (pf ? 0xc8bc80 : 0xd8cca0), pupilR: ey.pupilR ?? 0.22 }, 12));
      // the upper lid, a crease over each eye (drooping and red-rimmed on a plague face)
      hard.push(H.sphere(0.0104 * s * ek, 12).scale(1, 0.55, 1).rot(pf ? -12 : -25, 0, 0).at(...L(sx * 0.0205, edy + 0.0035, ez + 0.0003)).color(pf ? mix(F.skin ?? PALE, PX.raw, 0.35) : tone(F.skin ?? PALE, 0, 0, -0.04)).pbr(0.6).lod(1));
    } else p.push(S.capsule(L(sx * 0.012, -0.002, 0.058), L(sx * 0.03, 0.001, 0.052), 0.0018 * s).color(skinD).paint(0.002 * s, -0.001 * s));   // the sealed lids of a cyclops
    if (F.kohl) p.push(S.ellipsoid(0.014 * s, 0.009 * s, 0.01 * s).rot(0, 0, sx * -8).at(...L(sx * 0.022, 0.001 + edy, 0.058)).color(F.kohl).paint(0.0025 * s));
    if (F.brow) p.push(S.capsule(L(sx * 0.008, 0.017, 0.06), L(sx * 0.034, 0.019, 0.05), 0.0045 * s, 0.003 * s).color(F.brow).bump(0.001, 200, 'fur').pbr(0.95).blend(0.003 * s));
  }
  // brow ridge
  if (F.cyclops) {
    const ec = L(0, 0.016, 0.05), er = 0.0165 * s * (pf ? 1.3 : 1);
    p.push(sk(S.ellipsoid(0.03 * s * wd, 0.011 * s, 0.014 * s).at(...L(0, 0.036 + (pf ? 0.004 : 0), 0.05)).blend(0.02 * s)));
    p.push(S.sphere(er * 1.22).at(...add3(ec, [0, 0, 0.006 * s])).color(skinR).cut(0.01 * s));
    p.push(S.torus(er * 1.15, 0.0035 * s).rot(90, 0, 0).at(...add3(ec, [0, 0, 0.005 * s])).color(mix(skinR, 0x8a2a3a, 0.5)).paint(0.003 * s, 0.002 * s));
    hard.push(eyeAt(ec, [0, 0.05, 1], er, { iris: F.eye?.iris ?? 0xd8c040, white: 0xd8cc98, pupilR: 0.2 }, 16));
    hard.push(H.sphere(er * 1.06, 14).scale(1, 0.5, 1).rot(-28, 0, 0).at(...add3(ec, [0, er * 0.42, 0.001])).color(tone(F.skin ?? PALE, 0, 0, -0.06)).pbr(0.6).lod(1));
  } else if (pf) {
    // a heavy, knotted, overhanging brow
    p.push(lumpy(sk(S.ellipsoid(0.04 * s * wd, 0.011 * s, 0.013 * s).at(...L(0, 0.02, 0.05)).blend(0.016 * s))));
    for (const sx of [1, -1]) p.push(sk(S.sphere(0.009 * s).at(...L(sx * 0.028, 0.025 + (sx < 0 ? -0.004 : 0.003), 0.05)).blend(0.008 * s)));
  } else p.push(sk(S.ellipsoid(0.038 * s * wd, 0.009 * s, 0.012 * s).at(...L(0, 0.014, 0.05)).blend(0.02 * s)));
  // the nose
  const nose = F.nose ?? 'straight';
  if (nose === 'bulb') {
    const bk = pf ? 1.45 : 1;
    p.push(sk(S.capsule(L(0, 0.006, 0.058), L(0, -0.012, 0.068), 0.006 * s, 0.008 * s).blend(0.006 * s)));
    p.push(S.sphere(0.017 * s * bk).at(...L(0, -0.016 - (bk - 1) * 0.01, 0.077 + (bk - 1) * 0.008)).color(F.noseC ?? RED).bump(pf ? 0.0022 * s : 0, 14 / s, 'scales').tint(pf ? 0.3 : 0, 40).pbr(0.25).blend(0.004 * s));
    if (pf) { p.push(S.sphere(0.008 * s).at(...L(0.012, -0.004, 0.084)).color(mix(F.noseC ?? RED, PX.pus, 0.4)).blend(0.004 * s)); p.push(S.sphere(0.006 * s).at(...L(-0.014, -0.03, 0.08)).color(F.noseC ?? RED).blend(0.003 * s)); }
  } else if (pf) {
    // rotted away: a stub of gristle over a raw, dark hole
    p.push(sk(S.ellipsoid(0.013 * s, 0.012 * s, 0.009 * s).at(...L(0, -0.012, 0.058)).blend(0.007 * s)));
    p.push(S.torus(0.0085 * s, 0.0026 * s).rot(80, 0, 0).at(...L(0, -0.017, 0.066)).color(PX.raw).paint(0.0025 * s, 0.0015 * s));
    p.push(S.ellipsoid(0.007 * s, 0.0105 * s, 0.01 * s).rot(10, 0, 0).at(...L(0, -0.017, 0.07)).color(0x2a0806).cut(0.003 * s));
    p.push(S.capsule(L(0, -0.008, 0.07), L(0, -0.026, 0.07), 0.0014 * s).color(0x6a4a3a).pbr(0.5).blend(0.001 * s));
  } else {
    const tip = nose === 'long' ? L(0, -0.024, 0.08) : nose === 'hook' ? L(0, -0.024, 0.078) : nose === 'snub' ? L(0, -0.018, 0.07) : L(0, -0.021, 0.073);
    p.push(sk(S.capsule(L(0, 0.006, 0.058), tip, 0.0055 * s, 0.0085 * s).blend(0.006 * s)));
    if (nose === 'hook') p.push(sk(S.sphere(0.0075 * s).at(...L(0, -0.004, 0.071)).blend(0.004 * s)));
    for (const sx of [1, -1]) p.push(sk(S.sphere(0.0062 * s).at(...add3(tip, [sx * 0.0085 * s, -0.002 * s, -0.008 * s])).blend(0.004 * s)));
    p.push(S.sphere(0.0035 * s).at(...add3(tip, [0.004 * s, -0.007 * s, -0.004 * s])).color(skinD).cut(0.0015 * s));
    p.push(S.sphere(0.0035 * s).at(...add3(tip, [-0.004 * s, -0.007 * s, -0.004 * s])).color(skinD).cut(0.0015 * s));
  }
  // hair
  const hs = F.hair?.style ?? 'slick', hc = F.hair?.col ?? HAIR;
  const hairQ = (q, amp = 0.0014) => q.color(hc).bump(amp, 160, 'fur').tint(0.12, 30).pbr(0.7);
  if (hs === 'slick' || hs === 'part' || hs === 'bun' || hs === 'pinned') {
    // on a plague skull the hair is thin and patchy: islands of greasy strands on the lumpy scalp
    if (pf) {
      for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2 + rnd(), b = 0.35 + rnd() * 0.7; p.push(hairQ(S.ellipsoid(0.022 * s, 0.012 * s, 0.024 * s).at(...L(Math.sin(a) * 0.05 * Math.cos(b), 0.012 + Math.sin(b) * 0.058, -0.012 + Math.cos(a) * 0.05 * Math.cos(b) - 0.018))).paint(0.004 * s, 0.0025 * s)); }
      for (let i = 0; i < 5; i++) { const x = (rnd() - 0.5) * 0.09; hard.push(H.tube([L(x, 0.03, -0.05), L(x * 1.2, -0.01, -0.062), L(x * 1.3, -0.05, -0.058)], 0.0016 * s, 6, 3).color(hc).pbr(0.6).lod(1)); }
    } else {
      p.push(hairQ(S.ellipsoid(0.058 * s * wd, 0.05 * s, 0.064 * s).at(...L(0, 0.03, -0.014))).paint(0.004 * s, 0.003 * s));
      p.push(hairQ(S.ellipsoid(0.056 * s * wd, 0.05 * s, 0.04 * s).at(...L(0, 0.0, -0.045))).paint(0.004 * s, 0.003 * s));
      if (hs === 'part') p.push(S.capsule(L(0, 0.066, 0.04), L(0, 0.06, -0.05), 0.0018 * s).color(skinD).cut(0.0012 * s));
      else if (hs === 'slick') for (let i = -3; i <= 3; i++) p.push(S.capsule(L(i * 0.011, 0.063 - Math.abs(i) * 0.004, 0.035), L(i * 0.013, 0.05 - Math.abs(i) * 0.004, -0.055), 0.0012 * s).color(tone(hc, 0, 0, -0.06)).cut(0.0008 * s));
    }
    if (hs === 'bun') p.push(hairQ(S.sphere(0.024 * s).at(...L(0, 0.05, -0.05)), 0.002).blend(0.008 * s));
    if (hs === 'pinned') {
      if (!pf) p.push(hairQ(S.ellipsoid(0.058 * s * wd, 0.05 * s, 0.064 * s).at(...L(0, 0.03, -0.014))).paint(0.004 * s, 0.003 * s));
      p.push(hairQ(S.ellipsoid(0.036 * s, 0.026 * s, 0.03 * s).rot(30, 0, 0).at(...L(0, 0.065, -0.04)), 0.002).blend(0.01 * s));
      p.push(hairQ(S.torus(0.022 * s, 0.009 * s).rot(70, 0, 0).at(...L(0, 0.072, -0.03)), 0.002).blend(0.006 * s));
    }
  } else if (hs === 'curly') {
    for (let i = 0; i < (pf ? 9 : 14); i++) { const a = (i / (pf ? 9 : 14)) * Math.PI * 2 + (pf ? rnd() * 0.5 : 0), b = (i % 2 ? 0.55 : 0.2); p.push(hairQ(S.sphere(0.016 * s).at(...L(Math.sin(a) * 0.05 * Math.cos(b), 0.03 + Math.sin(b) * 0.04, -0.012 + Math.cos(a) * 0.055 * Math.cos(b))), 0.003).blend(0.006 * s)); }
  } else if (hs === 'cap') {
    p.push(hairQ(S.ellipsoid(0.056 * s, 0.03 * s, 0.04 * s).at(...L(0, -0.005, -0.045))).paint(0.004 * s, 0.002 * s));
  }
  // facial hair
  const fc = F.facial ?? hc, fur = (q, amp = 0.0016) => q.color(fc).bump(amp, 150, 'fur').tint(0.14, 30).pbr(0.9);
  const my = -0.039 - (pf ? 0.002 : 0);
  if (F.beard === 'full') {
    p.push(fur(S.ellipsoid(0.046 * s * wd, 0.036 * s, 0.036 * s).at(...L(0, -0.05, 0.03)), 0.003).blend(0.012 * s));
    p.push(fur(S.ellipsoid(0.03 * s, 0.03 * s, 0.024 * s).at(...L(0, -0.078, 0.048)), 0.003).blend(0.012 * s));
    for (const sx of [1, -1]) p.push(fur(S.ellipsoid(0.014 * s, 0.03 * s, 0.026 * s).at(...L(sx * 0.044, -0.026, 0.012)), 0.002).blend(0.01 * s));
    if (pf) for (let i = 0; i < 6; i++) { const x = (i / 5 - 0.5) * 0.07; hard.push(H.tube([L(x, -0.07, 0.05), L(x * 1.1, -0.1, 0.05), L(x * 0.9, -0.13 - rnd() * 0.03, 0.04)], [0.006 * s, 0.004 * s, 0.0012 * s], 6, 4).color(fc).pbr(0.85).lod(1)); }
  } else if (F.beard === 'stubble') {
    p.push(S.ellipsoid(0.047 * s, 0.03 * s, 0.045 * s).at(...L(0, -0.045, 0.02)).color(mix(F.skin ?? PALE, hc, 0.35)).paint(0.004 * s));
  }
  if (F.chops) for (const sx of [1, -1]) p.push(fur(S.ellipsoid(0.012 * s, 0.032 * s, 0.022 * s).at(...L(sx * 0.047, -0.026, 0.014)), 0.0022).blend(0.008 * s));
  // the mouth (after the beard, so a bearded plague face still shows its grin)
  const mouth = F.mouth ?? 'flat', lips = F.lips ?? skinR, zf = F.beard === 'full' ? 0.008 : 0;
  if (pf && mouth === 'open') {
    // a gaping, drooling maw: ragged fangs top and bottom, a lolling tongue
    const mc = L(0, my - 0.008, 0.06 + zf);
    p.push(S.ellipsoid(0.028 * s, 0.021 * s, 0.022 * s).at(...mc).color(MAWD).cut(0.004 * s));
    p.push(S.torus(0.026 * s, 0.004 * s).rot(90, 0, 0).scale(1).at(...add3(mc, [0, 0, 0.004 * s])).color(mix(PX.raw, 0x5a1a1a, 0.3)).paint(0.003 * s, 0.003 * s));
    for (let i = 0; i < 7; i++) { const t = i / 6 - 0.5, q = add3(mc, [t * 0.046 * s, 0.017 * s - Math.abs(t) * 0.01 * s, 0.009 * s - Math.abs(t) * 0.012 * s]); if (rnd() < 0.2) continue; hard.push(spike(q, [t * 0.3, -1, 0.15], (0.009 + rnd() * 0.008) * s, 0.0028 * s, [0xc8b070, 0x9a8a48, 0xd8c890][i % 3], [0, 0, 1], 0.15).lod(0)); }
    for (let i = 0; i < 5; i++) { const t = i / 4 - 0.5, q = add3(mc, [t * 0.04 * s, -0.016 * s + Math.abs(t) * 0.008 * s, 0.008 * s - Math.abs(t) * 0.01 * s]); hard.push(spike(q, [t * 0.3, 1, 0.15], (0.007 + rnd() * 0.006) * s, 0.0025 * s, [0xb8a060, 0x7a6a38][i % 2], [0, 0, 1], 0.15).lod(0)); }
    if (F.tongue !== false) { const a = add3(mc, [0.003 * s, -0.01 * s, 0.004 * s]), b = add3(mc, [0.008 * s, -0.03 * s, 0.022 * s]); p.push(S.capsule(a, b, 0.0085 * s, 0.007 * s).color(0xb04a66).pbr(0.2).blend(0.003 * s)); hard.push(...drip(add3(b, [0, -0.006 * s, 0]), 0.03 * s, PX.slime, 0.0024 * s)); }
  } else if (pf) {
    // a wide rotten grin cut cheek to cheek, corners hooked up; raw gums, a broken picket of brown teeth
    const mw = 0.043, arc = (t) => L(t * mw, my + 0.017 * t * t - 0.002, 0.063 + zf - 0.03 * t * t);
    for (let i = -4; i < 4; i++) p.push(S.capsule(arc(i / 4), arc((i + 1) / 4), 0.0095 * s).color(mix(PX.raw, 0x5a1a1a, 0.25)).pbr(0.35).paint(0.0025 * s, 0.0025 * s));
    for (let i = -4; i < 4; i++) p.push(S.capsule(arc(i / 4), arc((i + 1) / 4), 0.0058 * s * (1 - Math.abs(i + 0.5) / 6)).color(MAWD).cut(0.0018 * s));
    const tcols = [0xc8b070, 0x8a7a40, 0xd8c890, 0x6a5228, 0xb09a58];
    for (const row of [1, -1]) for (let i = -5; i <= 5; i++) {
      if (rnd() < 0.18) continue;
      const t = i / 6, q = arc(t), th = (0.0035 + rnd() * 0.0035) * s;
      hard.push(slab(0.0042 * s, th, 0.0022 * s).rot((rnd() - 0.5) * 20, -t * 40, (rnd() - 0.5) * 30).at(q[0], q[1] + row * (0.0022 * s + th * 0.1), q[2] + 0.0008 * s).color(tcols[(i + 7 + row) % 5]).pbr(0.3).lod(0));
    }
  } else if (mouth === 'open') {
    p.push(sk(S.ellipsoid(0.022 * s, 0.01 * s, 0.01 * s).at(...L(0, my + 0.006, 0.058)).blend(0.008 * s)));
    p.push(S.ellipsoid(0.014 * s, 0.009 * s, 0.014 * s).at(...L(0, my, 0.06)).color(MAWD).cut(0.003 * s));
    p.push(S.torus(0.013 * s, 0.0035 * s).rot(90, 0, 0).scale(1).at(...L(0, my, 0.064)).color(lips).paint(0.002 * s, 0.002 * s));
  } else {
    p.push(sk(S.ellipsoid(0.022 * s, 0.01 * s, 0.01 * s).at(...L(0, my + 0.006, 0.058)).blend(0.008 * s)));
    const curve = mouth === 'grin' || mouth === 'smile' ? 1 : mouth === 'frown' ? -1 : 0;
    const w = mouth === 'grin' ? 0.022 : 0.017;
    p.push(S.ellipsoid(w * s, 0.0024 * s, 0.008 * s).at(...L(0, my, 0.061)).color(MAWD).cut(0.002 * s));
    if (curve) for (const sx of [1, -1]) p.push(S.sphere(0.0028 * s).at(...L(sx * w * 0.95, my + curve * 0.003, 0.055)).color(MAWD).cut(0.0015 * s));
    p.push(S.ellipsoid(0.019 * s, 0.0065 * s, 0.01 * s).at(...L(0, my + 0.002 * curve, 0.06)).color(lips).paint(0.0025 * s));
    if (mouth === 'grin') for (let i = -3; i <= 3; i++) {
      if (F.rotTeeth && (i === -1 || i === 2)) continue;
      const tc = F.rotTeeth ? [0xc8b070, 0x8a7a40, 0xd8c890, 0x6a5228][(i + 7) % 4] : 0xe8e0c8, th = F.rotTeeth ? 0.004 + ((i + 5) % 3) * 0.0015 : 0.004;
      hard.push(slab(0.0045 * s, th * s, 0.002 * s).rot(0, 0, F.rotTeeth ? (i % 2 ? 9 : -6) : 0).at(...L(i * 0.0047, my + 0.0005 + Math.abs(i) * 0.0009 - (th - 0.004) * 0.5, 0.0615 - Math.abs(i) * 0.0015)).color(tc).pbr(0.3).lod(0));
    }
  }
  const ms = F.moustache;
  if (ms) {
    const thick = ms === 'pencil' ? 0.0022 : 0.005, mz = pf ? 0.006 : 0;
    for (const sx of [1, -1]) {
      p.push(fur(S.capsule(L(sx * 0.003, my + 0.014, 0.067 + mz), L(sx * 0.018, my + 0.01, 0.062 + mz), thick * s, thick * 0.8 * s)).blend(0.004 * s));
      if (ms === 'handlebar') hard.push(H.tube([L(sx * 0.012, my + 0.012, 0.065 + mz), L(sx * 0.03, my + 0.006, 0.058 + mz), L(sx * 0.044, my + 0.014, 0.05 + mz), L(sx * 0.046, my + 0.026, 0.048 + mz), L(sx * 0.038, my + 0.03, 0.05 + mz)], [0.0055 * s, 0.0045 * s, 0.003 * s, 0.002 * s, 0.0012 * s], 14, 6).color(fc).pbr(0.45));
      if (ms === 'waxed') hard.push(H.tube([L(sx * 0.012, my + 0.012, 0.065 + mz), L(sx * 0.03, my + 0.01, 0.06 + mz), L(sx * 0.05, my + 0.018, 0.052 + mz)], [0.004 * s, 0.0025 * s, 0.0008 * s], 10, 5).color(fc).pbr(0.4));
    }
  }
  // face paint
  if (F.paint) {
    const pc = F.paint.col ?? RED;
    if (F.paint.base) p.push(S.ellipsoid(0.05 * s, 0.056 * s, 0.035 * s).at(...L(0, -0.012, 0.04)).color(F.paint.base).pbr(0.4).paint(0.006 * s));
    if (F.paint.grin) {
      for (const sx of [1, -1]) p.push(S.capsule(L(0, my - 0.002, 0.064), L(sx * 0.03, my + 0.014, 0.048), 0.0065 * s, 0.004 * s).color(pc).pbr(0.35).paint(0.003 * s));
      p.push(S.ellipsoid(0.022 * s, 0.01 * s, 0.01 * s).at(...L(0, my - 0.002, 0.062)).color(pc).pbr(0.35).paint(0.003 * s));
    }
    if (F.paint.frown) {
      for (const sx of [1, -1]) p.push(S.capsule(L(0, my + 0.002, 0.064), L(sx * 0.026, my - 0.014, 0.05), 0.0055 * s, 0.0035 * s).color(pc).pbr(0.35).paint(0.003 * s));
    }
    if (F.paint.eyes) for (const sx of [1, -1]) p.push(S.ellipsoid(0.004 * s, 0.016 * s, 0.006 * s).at(...L(sx * 0.021, 0.022, 0.056)).color(F.paint.eyes).paint(0.002 * s));
  }
  if (F.scar) p.push(...[0, 1, 2].map((i) => S.capsule(L(0.018 + i * 0.006, -0.002, 0.05), L(0.03 + i * 0.006, -0.04, 0.036), 0.0016 * s).color(0x8a4a40).paint(0.0015 * s, -0.0008 * s)));
  if (F.earrings != null) for (const sx of [1, -1]) hard.push(H.torus(0.0055 * s, 0.0012 * s, 10, 4).rot(0, 90, 0).at(...L(sx * 0.057, -0.026, 0.002)).color(F.earrings).pbr(0.25, 0.9).lod(1));
  if (pf) {
    // warts and weeping pocks over the whole face; grime gathered under the jowls and in the eye-hollows
    pox(hd, p.slice(1, 3), c, rnd, { boils: F.warts ?? 3, blotch: 3, r: 0.005 * s, b: [0, 0.1, 0.3], keep: (q) => !(Math.abs(q[1] - c[1]) < 0.02 * s && q[2] - c[2] > 0.035 * s && Math.abs(q[0] - c[0]) < 0.04 * s) && !(q[1] - c[1] < -0.025 * s && q[2] - c[2] > 0.04 * s) });
    hard.push(...drip(L(0.024, my - 0.004, 0.056), 0.022 * s, PX.slime, 0.0018 * s));
  }
  return { hd, L, c, s, top: L(0, 0.068, -0.008) };
}

/**
 * The body below the head: root, legs, the torso and its two shoulder arms. P:
 *   s height, w breadth, belly 0..1 (a paunch), chest (1 = a man's; 1.4 = a barrel chest)
 *   sk skin fn;  legC(sx, part) -> prim fn for the legs (trousers / tights), part 'up' | 'lo';  foot { kind, col, len, w }
 *   torsoC(region) -> prim fn: region 'pelvis' | 'belly' | 'chest' | 'back' | 'shoulder' | 'neck'
 *   legs(sx) -> [hip, knee, ankle, ground] override;  detail { leg, torso }
 * Returns { torso, legs: [{up, lo, J, K, A, F}], Sp: shoulder points by side, neck (neck base), X (scaler) }.
 */
function humanBody(N, P) {
  const s = P.s ?? 1, w = P.w ?? 1, belly = P.belly ?? 0, ch = P.chest ?? 1, hw = P.hip ?? Math.min(w, 1.05);
  const X = (p) => [p[0] * w, p[1] * s, p[2] * Math.sqrt(w)], XH = (p) => [p[0] * hw, p[1] * s, p[2] * Math.sqrt(hw)];
  const sk = P.sk, Tc = P.torsoC ?? (() => sk);
  N('root', null, [0, 0, 0]);
  const legs = [];
  for (const sx of [1, -1]) {
    const pts = P.legs ? P.legs(sx) : [[0.082, 0.5, 0], [0.086, 0.275, 0.02], [0.08, 0.058, -0.012], [0.08, 0, 0.012]].map(XH).map((q) => [q[0] * sx, q[1], q[2]]);
    const lg = addLeg(N, sx > 0 ? 'L' : 'R', 'root', 1, pts, [0.056 * hw * (P.thigh ?? 1), 0.038 * hw * (P.calf ?? 1), 0.027 * hw], (q) => q, { detail: P.detail?.leg ?? 0.8, minRes: 20, muscle: P.muscle ?? 1.05, foot: P.foot ?? { kind: 'boot', len: 0.11, w: 0.036 } });
    for (const q of lg.up.prims) (P.legC ? P.legC(sx, 'up') : sk)(q);
    lg.lo.prims.forEach((q, i) => (i < 3 ? (P.legC ? P.legC(sx, 'lo') : sk) : (P.footC ? P.footC(sx) : leatherF(P.foot?.col ?? 0x2a1a12)))(q));
    if (PLG.on && P.plague !== false) {
      const rl = rng(hashStr('leg:' + sx + ':' + s + ':' + w));
      lumps(lg.up, lg.up.prims.slice(0, 3), lerp3(lg.J, lg.K, 0.5), rl, P.legC ? P.legC(sx, 'up') : sk, { n: 3, r: 0.03 * hw, cluster: true });
      lumps(lg.lo, lg.lo.prims.slice(0, 2), lerp3(lg.K, lg.A, 0.35), rl, P.legC ? P.legC(sx, 'lo') : sk, { n: 1, r: 0.024 * hw });
    }
    legs.push(lg);
  }
  const torso = N('torso', 'root', X([0, 0.52, 0]), { rig: 'torso', detail: P.detail?.torso ?? 0.92, minRes: 18 });
  const p = torso.prims, T = (r) => Tc(r) ?? sk;
  p.push(T('pelvis')(S.ellipsoid(0.12 * hw, 0.075 * s, 0.085 * Math.sqrt(hw)).at(...XH([0, 0.53, -0.004]))));
  p.push(...S.mirrorX([T('pelvis')(S.ellipsoid(0.055 * hw, 0.058 * s, 0.048).at(...XH([0.046, 0.52, -0.05])).blend(0.03))]));
  p.push(T('belly')(S.ellipsoid(0.105 * (w + hw) / 2, 0.1 * s, 0.078 * Math.sqrt(w)).at(...X([0, 0.625, 0.008])).blend(0.04)));
  if (belly > 0) p.push(T('belly')(S.ellipsoid((0.11 + 0.05 * belly) * w, (0.09 + 0.03 * belly) * s, 0.07 + 0.08 * belly).at(...X([0, 0.6 + 0.01 * belly, 0.03 + 0.045 * belly])).blend(0.04)));
  p.push(T('chest')(S.ellipsoid(0.124 * w * ch ** 0.5, 0.12 * s, 0.084 * ch).at(...X([0, 0.74, 0.0])).blend(0.04)));
  p.push(T('back')(S.ellipsoid(0.128 * w * ch ** 0.5, 0.1 * s, 0.068).at(...X([0, 0.745, -0.03])).blend(0.04)));
  p.push(...S.mirrorX([T('chest')(S.ellipsoid(0.058 * w * ch ** 0.5, 0.042 * s, 0.03 * ch).at(...X([0.05 * ch ** 0.3, 0.775, 0.06 * ch ** 0.9])).blend(0.025))]));
  p.push(...S.mirrorX([T('shoulder')(S.sphere(0.042 * w * ch ** 0.35).at(...X([0.15, 0.815, -0.004])).blend(0.03))]));
  p.push(T('back')(S.ellipsoid(0.085 * w * ch ** 0.4, 0.035 * s, 0.05).at(...X([0, 0.85, -0.02])).blend(0.03)));
  if (!P.neckless) p.push(T('neck')(S.capsule(X([0, 0.84, -0.004]), X([0, 0.885, 0.004]), 0.036 * w ** 0.5 * (P.neck ?? 1)).blend(0.02)));
  if (PLG.on && P.plague !== false) {
    // the plague form: a gut that sags into an apron of fat, a hunched back and bunched shoulders, tumours, fat rolls,
    // grime in the creases (the colours come from each region's own fn, so cloth bulges as cloth and skin as skin)
    const g = P.gut ?? PLG.gut, hump = P.hump ?? PLG.hump, rnd = rng(hashStr('body:' + s + ':' + w + ':' + belly));
    if (g > 0) {
      p.push(T('belly')(S.ellipsoid((0.12 + 0.05 * g) * w, (0.085 + 0.035 * g) * s, (0.08 + 0.05 * g) * Math.sqrt(w)).at(...X([0, 0.55 + 0.01 * g, 0.045 + 0.06 * g])).blend(0.05)));
      p.push(T('belly')(S.ellipsoid((0.085 + 0.035 * g) * w, (0.05 + 0.02 * g) * s, 0.06 + 0.035 * g).at(...X([0, 0.49, 0.06 + 0.06 * g])).blend(0.04)));
    }
    if (hump > 0) {
      p.push(T('back')(S.ellipsoid(0.11 * w * (0.7 + 0.4 * hump), 0.09 * s * (0.8 + 0.3 * hump), 0.07 * (0.7 + 0.5 * hump)).at(...X([0, 0.79, -0.055 - 0.025 * hump])).blend(0.05)));
      p.push(...S.mirrorX([T('shoulder')(S.ellipsoid(0.05 * w, 0.04 * s, 0.05).at(...X([0.1, 0.835, -0.03])).blend(0.04))]));
    }
    if (P.ribs ?? PLG.ribs) for (let i = 0; i < 4; i++) for (const sx of [1, -1]) p.push(T('chest')(S.capsule(X([sx * 0.03, 0.79 - i * 0.034, 0.075]), X([sx * 0.115, 0.77 - i * 0.04, 0.03]), 0.006)).paint(0.004, 0.0035));
    const base = p.slice();
    const regionAt = (q) => T(q.m.elements[13] < 0.6 * s ? 'belly' : q.m.elements[13] < 0.7 * s ? 'chest' : q.m.elements[14] < 0 ? 'back' : 'chest');
    lumps(torso, base, X([0, 0.68, 0]), rnd, (q) => regionAt(q)(q), { n: P.lumps ?? PLG.lumps, r: 0.024 * Math.sqrt(w), cluster: true, keep: (q) => q[1] > 0.5 * s && q[1] < 0.84 * s });
    const fat = T('belly')(S.sphere(1)).col, nr = P.rolls ?? PLG.rolls;
    if (nr > 0 && g > 0.2) rolls(torso, base, X([0, 0.6, 0.02]), [0.505, 0.6, 0.69].slice(0, nr).map((y) => y * s), rnd, { fat, depth: 0.007, w: 0.007 });
    grimeAt(torso, X([0, 0.47, 0.07]), 0.035);
    for (const sx of [1, -1]) grimeAt(torso, X([sx * 0.125, 0.765, 0.015]), 0.03);
  }
  const Sp = (sx) => [sx * 0.155 * w * ch ** 0.25, 0.812 * s, -0.004];
  return { torso, legs, Sp, neck: X([0, 0.875, 0.004]), X, s, w };
}

/**
 * One arm from shoulder Sp through elbow El to wrist Wr (absolute, already sided), with a hand gripping at g (or open).
 * opt: r [shoulder, elbow, wrist] radii, upC / foC prim fns (sleeves), sk (bare skin fn for the hand), axis (grip axis),
 * open, parent, nm (node suffix), detail, handR, bicep (1 = a man's).
 */
function humanArm(N, nm, parent, Sp, El, Wr, opt) {
  const pl = PLG.on && opt.plague !== false, sk = opt.sk;
  const r = (opt.r ?? [0.034, 0.027, 0.021]).map((v, i) => v * (pl ? (i === 2 ? Math.max(PLG.limb, 0.9) : PLG.limb) : 1));
  const { up, fo } = addArm(N, nm, parent, Sp, El, Wr, r, (q) => q, { detail: opt.detail ?? 0.85, minRes: 20 });
  if (pl) {
    // knotted: a swollen elbow, a tumour on the upper arm, grime in the elbow-pit
    fo.prims.push(S.sphere(r[1] * PLG.knob).at(...add3(El, mul3(norm3(sub3(El, lerp3(Sp, Wr, 0.5))), r[1] * 0.25))).blend(0.012));
    const rr = rng(hashStr(nm + Sp.join(',')));
    lumps(up, up.prims.slice(0, 3), lerp3(Sp, El, 0.45), rr, (q) => q, { n: 3, r: r[0] * 0.6, cluster: true });
    lumps(fo, fo.prims.slice(0, 3), lerp3(El, Wr, 0.4), rr, (q) => q, { n: 2, r: r[1] * 0.55 });
  }
  if (opt.bicep) up.prims.push(S.ellipsoid(r[0] * 0.95 * opt.bicep, r[0] * 1.4, r[0] * 0.95 * opt.bicep).at(...add3(lerp3(Sp, El, 0.5), mul3(norm3(sub3(Wr, El)), r[0] * 0.25))).blend(0.02));
  fo.prims.push(S.ellipsoid(r[1] * 1.05, r[1] * 1.5, r[1] * 0.95).at(...lerp3(El, Wr, 0.28)).blend(0.02));
  for (const q of up.prims) (opt.upC ?? sk)(q);
  for (const q of fo.prims) (opt.foC ?? sk)(q);
  const hr = (opt.handR ?? 0.022) * (pl ? PLG.hand : 1);
  const g = opt.g ?? add3(Wr, mul3(norm3(sub3(Wr, El)), hr * 1.6));
  hand(fo, Wr, g, hr, opt.handC ?? sk, { axis: opt.axis ?? [1, 0, 0], open: opt.open, curl: opt.curl, long: opt.long, nail: opt.nail ?? (pl ? PLG.claws : undefined) });
  return { up, fo, g, Sp, El, Wr };
}

/** the true sculpted surface of a prim list: (c, d) => [point, outward normal] where a ray from c (inside) along d leaves it */
function surfaceOf(prims) {
  const df = distanceField(flat(prims)), at = (c, d, t) => df(c[0] + d[0] * t, c[1] + d[1] * t, c[2] + d[2] * t);
  return (c, d) => {
    d = norm3(d);
    let lo = 0, hi = 0.02;
    while (at(c, d, hi) < 0 && hi < 4) { lo = hi; hi *= 1.4; }
    for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (at(c, d, m) < 0) lo = m; else hi = m; }
    const q = add3(c, mul3(d, hi)), e = 0.002;
    const n = norm3([df(q[0] + e, q[1], q[2]) - df(q[0] - e, q[1], q[2]), df(q[0], q[1] + e, q[2]) - df(q[0], q[1] - e, q[2]), df(q[0], q[1], q[2] + e) - df(q[0], q[1], q[2] - e)]);
    return [q, n];
  };
}
/** a random direction, its components scaled by w and offset by b */
const rdir = (rnd, w = [1, 1, 1], b = [0, 0, 0]) => norm3([(rnd() * 2 - 1) * w[0] + b[0], (rnd() * 2 - 1) * w[1] + b[1], (rnd() * 2 - 1) * w[2] + b[2]]);

/** raise a set of nodes (all but those named in skip) by dy: their pivots and every piece */
function liftNodes(nodes, dy, skip = []) {
  for (const n of nodes) {
    if (skip.includes(n.name)) continue;
    n.o = [n.o[0], n.o[1] + dy, n.o[2]];
    for (const q of flat(n.prims)) q.at(0, dy, 0);
    for (const q of flat(n.hard)) q.at(0, dy, 0);
  }
}

// ---------- props ----------
/** a straight blade (knife, sabre when curve > 0, rapier) built along +Y from the grip at the origin: length L */
function bladeGeo(L, wd, curve = 0, guard = 'cross', metal = 0xb8bcc0, grip = LEATHER, gold = GOLD) {
  const out = [], n = 10, ed = [], back = [];
  for (let i = 0; i <= n; i++) { const t = i / n, y = 0.04 + t * L, bend = curve * t * t * L * 0.25, wv = wd * (1 - Math.pow(t, 3) * 0.85); ed.push([wv * 0.5 + bend, y]); back.push([-wv * 0.5 + bend, y]); }
  const outline = [...back.slice(0, n), [ed[n][0] - wd * 0.2, 0.04 + L + wd * 0.6], ...ed.reverse()];
  const B = rgb(metal), sheen = rgb(0xe8ecf0);
  out.push(H.extrude(outline, Math.min(0.006, wd * 0.18), 0.0015).shade((x, y, z) => (Math.abs(x) < wd * 0.12 ? mixRgb(B, sheen, 0.3) : null)).color(metal).pbr(0.25, 0.85));
  if (guard === 'cross') out.push(H.box(wd * 3.2, 0.008, 0.012, 0.003).at(0, 0.035, 0).color(gold).pbr(0.35, 0.85));
  else if (guard === 'cup') out.push(H.lathe([[0.001, 0.05], [0.022, 0.045], [0.03, 0.032], [0.032, 0.026], [0.001, 0.028]], 12).color(gold).pbr(0.3, 0.9));
  else if (guard === 'knuckle') { out.push(H.box(wd * 2.4, 0.007, 0.012, 0.003).at(0, 0.035, 0).color(gold).pbr(0.35, 0.85)); out.push(H.tube([[wd * 1.1, 0.035, 0], [0.026, 0.0, 0], [0.02, -0.06, 0], [0, -0.075, 0]], 0.0028, 10, 4).color(gold).pbr(0.35, 0.85).lod(1)); }
  out.push(H.cyl(0.0085, 0.009, 0.075, 7).at(0, -0.008, 0).color(grip).pbr(0.75).shade((x, y) => (Math.sin(y * 260) > 0.3 ? rgb(tone(grip, 0, 0, -0.08)) : null)));
  out.push(H.sphere(0.011, 8).at(0, -0.05, 0).color(gold).pbr(0.35, 0.85));
  return out;
}
/** a flame: teardrop glowing layers from base p up along dir, height h */
function flame(p, h, dir = [0, 1, 0], lodN = 99) {
  const out = [], cols = [0xff5a14, 0xffa028, 0xffe27a];
  for (let i = 0; i < 3; i++) {
    const k = 1 - i * 0.28;
    out.push(orient(H.lathe([[0.001, 0], [h * 0.16 * k, h * 0.12], [h * 0.2 * k, h * 0.3], [h * 0.13 * k, h * 0.62], [h * 0.04 * k, h * 0.88 * k + h * 0.1], [0.001, h * (0.95 * k + 0.05)]], 9), p, dir).color(cols[i]).glow(1.6 + i * 0.3).pbr(1));
  }
  for (const out1 of out) if (lodN < 99) out1.lod(lodN);
  return out;
}
/** coiled rope: a loop of n turns about centre c in the plane normal to axis */
function ropeCoil(c, R, turns, r, color, axis = [0, 0, 1]) {
  const pts = [];
  for (let i = 0; i <= turns * 12; i++) { const a = (i / 12) * Math.PI * 2, rr = R * (1 + (i / (turns * 12) - 0.5) * 0.12); pts.push([Math.cos(a) * rr, Math.sin(a) * rr, (i / (turns * 12) - 0.5) * r * turns * 1.6]); }
  return orient(H.tube(pts, r, turns * 24, 6).rot(90, 0, 0), c, axis).color(color).pbr(0.9).shade((x, y, z) => (Math.sin((x + y + z) * 900) > 0.4 ? rgb(tone(color, 0, 0, -0.1)) : null));
}

// =====================================================================================
//  the plague kit: every performer is a plague-touched mutant (diseased skin, pox, wounds, horns, rotten motley, rust)
// =====================================================================================
/** the plague palette: diseased skins, the stained motley, grime and bile */
const PX = {
  mauve: 0xa8868a, mauveD: 0x8a6474, mustard: 0xc4aa58, olive: 0x9ea064, corpse: 0xd6ccb8, jaund: 0xcab870, sallow: 0xb8b07a,
  purp: 0x58285e, magenta: 0x86285e, ochre: 0xc0902a, mustardC: 0xc8a032, lime: 0x86a43a, teal: 0x2a6466, ivory: 0xcabd96, rustRed: 0x8e3a26,
  grime: 0x4a3c22, bile: 0x7e9a2a, bruise: 0x6e3c6a, blotch: 0xb45a5e, raw: 0xa8484a, slime: 0x9ab83a, maggot: 0xe0d8b0,
};
/** a rotten-cloth prim fn: the weave, a grimy mottle and a duller sheen */
const rotClothF = (c0, rough = 0.9, amp = 0.0013) => (q) => (PLG.on ? q.color(c0).bump(amp * 2.6, 24, 'noise').tint(0.28, 11).pbr(rough) : q.color(c0).bump(amp, 66, 'weave').tint(0.2, 13).pbr(rough));
/** a rust shade for hard metal: corroded iron or bronze with orange rust blooms and a little verdigris */
function rusty(base = IRON, f = 60, k = 0.5) {
  const B = rgb(base), R1 = rgb(0x5a3420), R2 = rgb(0x8a4a26), V = rgb(0x4a6a4a);
  return (x, y, z) => {
    const n = noise3(x * f + 3, y * f, z * f), m = noise3(x * f * 3, y * f * 3 + 5, z * f * 3);
    let c = B;
    if (n > 1 - k) c = mixRgb(B, m > 0.55 ? R2 : R1, clamp((n - (1 - k)) * 3) * 0.85);
    if (m > 0.82) c = mixRgb(c, V, 0.5);
    return c;
  };
}
/** scatter rot over a node's surface: boils, sores, bruise blotches (from centre c along random dirs weighted by w, offset by b) */
function pox(node, surfPrims, c, rnd, opt = {}) {
  const surf = surfaceOf(surfPrims), w = opt.w ?? [1, 1, 1], b = opt.b ?? [0, 0, 0], keep = opt.keep ?? (() => true), r = opt.r ?? 0.008;
  const at = () => { for (let k = 0; k < 6; k++) { const [q, n] = surf(c, rdir(rnd, w, b)); if (keep(q, n)) return [q, n]; } return null; };
  for (let i = 0; i < (opt.blotch ?? 0); i++) { const h = at(); if (!h) continue; const rr = r * (1.3 + rnd() * 1.6); node.prims.push(S.ellipsoid(rr, rr * (0.7 + rnd() * 0.6), rr).at(...h[0]).color(i % 3 === 2 ? PX.blotch : i % 3 ? PX.bruise : 0x8a8448).paint(rr * 0.3)); }
  for (let i = 0; i < (opt.sores ?? 0); i++) { const h = at(); if (h) sore(node, h[0], r * (0.9 + rnd() * 0.7)); }
  for (let i = 0; i < (opt.boils ?? 0); i++) { const h = at(); if (h) boil(node, h[0], h[1], r * (0.8 + rnd() * 0.9)); }
}
/** stain cloth: grime, bile, rust-red blotches and dark moth-holes (paint only: no geometry) */
function stains(node, surfPrims, c, rnd, opt = {}) {
  const surf = surfaceOf(surfPrims), w = opt.w ?? [1, 1, 1], b = opt.b ?? [0, 0, 0], r = opt.r ?? 0.018, bs = opt.base;
  const cols = opt.cols ?? (bs != null ? [mix(bs, PX.grime, 0.55), mix(bs, PX.bile, 0.42), mix(bs, 0x2a1a10, 0.5), mix(bs, PX.rustRed, 0.3)] : [PX.grime, mix(PX.grime, PX.bile, 0.5), 0x5a3a26]);
  for (let i = 0; i < (opt.n ?? 10); i++) {
    const [q] = surf(c, rdir(rnd, w, b)), rr = r * (0.5 + rnd());
    node.prims.push(S.ellipsoid(rr, rr * (1.2 + rnd() * 0.8), rr).at(...add3(q, [0, -rr * 0.4, 0])).color(cols[i % cols.length]).paint(rr * 0.8));
  }
  for (let i = 0; i < (opt.holes ?? 0); i++) { const [q] = surf(c, rdir(rnd, w, b)), rr = r * (0.18 + rnd() * 0.14); node.prims.push(S.sphere(rr).at(...q).color(0x1a120c).paint(rr * 0.3, -rr * 0.4)); }
}
/** a split belly: torn raw lips round a dark gash with coils of gut slipping out and down; at the surface point p, normal n */
function bellyWound(node, p, n, s, rnd, opt = {}) {
  const side = norm3([n[2], 0, -n[0]]), down = [0, -1, 0], P = node.prims;
  P.push(S.ellipsoid(s * 1.25, s * 0.75, s * 0.8).at(...p).color(PX.raw).paint(s * 0.35, s * 0.05));
  P.push(S.ellipsoid(s * 0.95, s * 0.34, s * 0.7).at(...add3(p, mul3(n, s * 0.12))).color(0x3a0c0c).cut(s * 0.18));
  for (const k of [1, -1]) P.push(S.ellipsoid(s * 0.85, s * 0.16, s * 0.2).at(...add3(add3(p, [0, k * s * 0.33, 0]), mul3(n, s * 0.05))).color(mix(PX.raw, 0xd88a7a, 0.4)).pbr(0.25).blend(s * 0.12));
  const gc = opt.gut ?? GUT, nG = opt.coils ?? 3;
  for (let i = 0; i < nG; i++) {
    const o0 = add3(p, add3(mul3(side, (i - (nG - 1) / 2) * s * 0.55), mul3(n, s * 0.1)));
    const sag = s * (1.0 + rnd() * 1.4), sw = (rnd() - 0.5) * s * 0.8;
    const pts = [o0, add3(o0, add3(mul3(n, s * 0.45), [0, -s * 0.15, 0])), add3(o0, add3(add3(mul3(n, s * 0.55), mul3(side, sw)), mul3(down, sag * 0.55))), add3(o0, add3(add3(mul3(n, s * 0.3), mul3(side, sw * 1.4)), mul3(down, sag)))];
    node.hard.push(...gut(pts, s * (0.2 + rnd() * 0.06), i % 2 ? gc : mix(gc, 0xd88a8a, 0.35)));
  }
  node.hard.push(...drip(add3(add3(p, mul3(n, s * 0.2)), [0, -s * 0.4, 0]), s * 0.9, PX.slime, s * 0.07));
}
/** a crooked horn from base along dir, curling toward `curl`; length L, base radius r0 */
function crookedHorn(node, base, dir, L, r0, curl = [0, 0, -1], cols = HORN, wob = 0.15) {
  const d = norm3(dir), cu = norm3(curl), pts = [base];
  for (let i = 1; i <= 4; i++) { const t = i / 4; pts.push(add3(base, add3(mul3(d, L * t * (1 - t * 0.25)), add3(mul3(cu, L * t * t * 0.55), [Math.sin(i * 2.3) * wob * L * 0.2, 0, Math.cos(i * 1.7) * wob * L * 0.2])))); }
  node.hard.push(...horn(pts, r0, cols, { rings: 10 }));
}
/** plague marks on a humanHead result Hh (rnd seeded): horns, tusks, a lolling tongue, drool, pox, bruised eye-bags, flies */
function rotHead(Hh, P, rnd) {
  const L = Hh.L, s = Hh.s, hd = Hh.hd;
  for (const h of P.horns ?? []) {
    const sx = h.side ?? 0, base = L(sx * (h.x ?? 0.03), h.y ?? 0.05, h.z ?? 0.03);
    crookedHorn(hd, base, norm3([sx * (h.out ?? 0.5), 1, h.fwd ?? 0.15]), (h.len ?? 0.07) * s, (h.r ?? 0.011) * s, h.curl ?? [sx * 0.6, -0.2, -0.8], h.cols ?? HORN);
    hd.prims.push(S.torus((h.r ?? 0.011) * s * 1.1, 0.003 * s).rot(0, 0, 0).at(...base).color(PX.raw).paint(0.003 * s, 0.002 * s));
  }
  if (P.tusks) for (const sx of [1, -1]) hd.hard.push(spike(L(sx * 0.019, -0.046, 0.054), [sx * 0.35, 1, 0.35], P.tusks * s, P.tusks * 0.26 * s, 0xd0c090, [sx, 0, 0], 0.35).lod(1));
  if (P.tongue) {
    const a = L(0.003, -0.041, 0.062), b = L(0.006, -0.058, 0.08), c = L(0.012, -0.08 * P.tongue, 0.076);
    hd.prims.push(S.capsule(a, b, 0.008 * s, 0.0075 * s).color(0xb04a66).pbr(0.2).blend(0.003 * s), S.capsule(b, c, 0.0075 * s, 0.006 * s).color(0xb85a70).pbr(0.2).blend(0.003 * s));
    hd.prims.push(S.capsule(a, c, 0.0015 * s).color(0x6a1a2a).paint(0.0015 * s, -0.0008 * s));
    hd.hard.push(...drip(add3(c, [0, -0.004 * s, 0]), 0.025 * s, PX.slime, 0.0022 * s));
  }
  if (P.drool) hd.hard.push(...drip(L(-0.014, -0.046, 0.06), P.drool * s, PX.slime, 0.002 * s));
  if (P.bags) for (const sx of [1, -1]) hd.prims.push(S.ellipsoid(0.013 * s, 0.007 * s, 0.008 * s).at(...L(sx * 0.021, -0.012, 0.054)).color(P.bags === true ? PX.bruise : P.bags).paint(0.004 * s));
  if (P.pox || P.sores || P.blotch) {
    const c = Hh.c, skull = hd.prims.slice(1, 3);
    pox(hd, skull, c, rnd, { boils: P.pox ?? 0, sores: P.sores ?? 0, blotch: P.blotch ?? 0, r: 0.0055 * s, b: [0, 0.2, 0], keep: (q) => !(q[2] - c[2] > 0.035 * s && Math.abs(q[1] - c[1]) < 0.022 * s && Math.abs(q[0] - c[0]) < 0.04 * s) });
  }
  if (P.scab) hd.prims.push(S.ellipsoid(0.014 * s, 0.01 * s, 0.006 * s).at(...L(P.scab, 0.03, 0.045)).color(0x5a1a14).paint(0.004 * s, 0.001 * s));
}
/** a ruff of grimy pleats round the neck at c (radius R): hard, cheap */
function ruff(node, c, R, cols, n = 16, lv = 1) {
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; node.hard.push(H.sphere(R * 0.48, 8).scale(0.45, 0.8, 1).rot(0, a / DEG, 0).at(c[0] + Math.sin(a) * R, c[1] + (i % 2) * R * 0.06, c[2] + Math.cos(a) * R * 0.92).color(cols[i % cols.length]).pbr(0.85).lod(lv)); }
  node.hard.push(H.torus(R, R * 0.36, 16, 5).rot(90, 0, 0).scale(1, 1, 0.5).at(...c).color(cols[0]).pbr(0.85).from(lv + 1));
}
/** tattered rag strips hanging from p (a ragged hem): n strips across `span` along `side` */
function rags(node, p, side, span, len, col, rnd, n = 5, w = 0.03) {
  for (let i = 0; i < n; i++) {
    const q = add3(p, mul3(side, (i / Math.max(1, n - 1) - 0.5) * span)), l = len * (0.5 + rnd() * 0.7);
    node.hard.push(Object.assign(H.sheet(w * (0.6 + rnd() * 0.6), l, 1, 3, (u, v) => [Math.sin(v * 4 + i) * 0.006, 0, (1 - v) * 0.01]).rot(0, Math.atan2(side[0], side[2]) / DEG - 90, 0).at(q[0], q[1] - l / 2, q[2])
      .color(tone(col, 0, -0.05, (rnd() - 0.5) * 0.1)).pbr(0.95).lod(1), { hang: true }));
  }
}
/** a jester's bell-tipped hood point: from base p curling along pts offsets, colour c; a bell at the tip */
function hoodPoint(node, base, offs, radii, c, lv = 99) {
  const pts = [base]; for (const o of offs) pts.push(add3(pts[pts.length - 1], o));
  node.prims.push(...S.limb(pts, radii).map((q) => rotClothF(c)(q).blend(radii[0] * 0.4)));
  node.hard.push(...bell(add3(pts[pts.length - 1], [0, -radii[radii.length - 1] * 0.6, 0]), radii[0] * 0.32, BRASS, false).map((h) => (lv < 99 ? h.lod(lv) : h)));
}
/** an imp clinging somewhere: a node `name` under parent at c; C colours, opt for imp(); scale r; yaw/tilt degrees */
function rideImp(N, name, parent, c, r, rnd, C, opt = {}, yaw = 0, tilt = 0, pitch = 0) {
  const m = imp(rnd, r, { skin: C.skin ?? PX.olive, belly: C.belly ?? 0xd8d0a0, eye: C.eye, hat: C.hat ?? PX.purp, hat2: C.hat2 ?? PX.mustardC }, opt);
  const pl = placeImp(m, c, yaw, tilt, pitch), node = N(name, parent, c, { detail: opt.detail ?? 0.85, minRes: 12 });
  node.prims.push(...pl.prims); node.hard.push(...pl.hard);
  return { node, hands: m.hands.map((h) => turnPt(h, c, yaw, tilt, pitch)) };
}
/** a jester's cowl on a humanHead Hh: the skull's back and crown cloaked in cloth (painted and raised over it, the face left
 *  bare), split into two colours down the middle, with two bell-tipped points flopping from the crown */
function jesterHood(Hh, cA, cB, opt = {}) {
  const L = Hh.L, s = Hh.s, hd = Hh.hd, rr = opt.raise ?? 0.006;
  for (const sx of [1, -1]) hd.prims.push(S.ellipsoid(0.04 * s, 0.075 * s, 0.085 * s).at(...L(sx * 0.032, 0.012, -0.02)).color(sx > 0 ? cA : cB).bump(0.0012, 60, 'weave').tint(0.2, 13).pbr(0.9).paint(0.006 * s, rr * s));
  hd.prims.push(S.torus(0.058 * s, 0.006 * s).rot(80, 0, 0).at(...L(0, -0.004, 0.022)).color(opt.trim ?? PX.ivory).paint(0.004 * s, 0.004 * s));
  if (opt.points !== false) for (const sx of [1, -1]) {
    const k = opt.len ?? 1;
    hoodPoint(hd, L(sx * 0.03, 0.055, -0.02), [[sx * 0.03 * s * k, 0.05 * s * k, -0.02 * s * k], [sx * 0.04 * s * k, 0.01 * s * k, -0.02 * s * k], [sx * 0.015 * s * k, -0.045 * s * k, 0.0]], [0.026 * s, 0.018 * s, 0.011 * s, 0.006 * s], sx > 0 ? cA : cB, 1);
  }
}

// =====================================================================================
//  PLAGUE FORM: the second correction. Every performer is hunched, re-proportioned and lumpy, with a plague face.
//  PLG is the per-body configuration: tail.js's guard resets it before each body and a body may call plague({...}).
// =====================================================================================
const PLG_DEF = {
  on: true, face: true, head: 1.3, headDet: 0.92,           // plague faces; head scale; head detail factor (budget)
  limb: 0.82, leg: 0.86, knob: 1.45, hand: 1.25, claws: 0x3a3018, // gaunt knotted limbs, swollen joints, big clawed hands
  gut: 0.8, hump: 0.8, rolls: 2, lumps: 6, lumpAmp: 1,       // a sagging gut, a hunched back, fat rolls, tumours, skin relief
  spine: 40, headUp: 0.7, arms: 0.85, knee: 24, back: 0.05, // the stoop: degrees at the shoulders, how far the head / arms
  extra: [], skip: [], det: 1,                                        // turn back toward level / plumb, knee bend, hips pushed back
};
let PLG = { ...PLG_DEF };
function plague(cfg = {}) { PLG = { ...PLG_DEF, ...cfg }; return PLG; }

// ---------- lumps, rolls, rot holes, grime ----------
/** tumours and warty lumps blended onto a node's surface; f is the prim fn that colours them (skin or cloth) */
function lumps(node, surfPrims, c, rnd, f, opt = {}) {
  const surf = surfaceOf(surfPrims), w = opt.w ?? [1, 1, 1], b = opt.b ?? [0, 0, 0], keep = opt.keep ?? (() => true), r = opt.r ?? 0.02;
  for (let i = 0; i < (opt.n ?? 4); i++) {
    let h = null;
    for (let k = 0; k < 6 && !h; k++) { const t = surf(c, rdir(rnd, w, b)); if (keep(t[0], t[1])) h = t; }
    if (!h) continue;
    const rr = r * (0.55 + rnd() * 0.8);
    node.prims.push(f(S.ellipsoid(rr, rr * (0.75 + rnd() * 0.5), rr).at(...add3(h[0], mul3(h[1], -rr * 0.3))).blend(rr * 0.55)));
    if (opt.cluster && rnd() < 0.6) for (let j = 0; j < 2; j++) { const q = add3(h[0], [(rnd() - 0.5) * rr * 2.2, (rnd() - 0.5) * rr * 2.2, (rnd() - 0.5) * rr * 2.2]); node.prims.push(f(S.sphere(rr * 0.45).at(...q).blend(rr * 0.3))); }
  }
}
/** fat rolls: horizontal creases round a body at heights ys (engraved, grimy) with the fat bulging over each; front arc only */
function rolls(node, surfPrims, c, ys, rnd, opt = {}) {
  const surf = surfaceOf(surfPrims), dark = opt.dark ?? mix(PX.grime, 0x1a100a, 0.4), depth = opt.depth ?? 0.006, wd = opt.w ?? 0.006, arc = opt.arc ?? 2.2;
  for (const y of ys) {
    const pts = [];
    for (let i = 0; i <= 10; i++) { const a = (i / 10 - 0.5) * arc, wob = (rnd() - 0.5) * 0.012; const [q] = surf([c[0], y, c[2]], [Math.sin(a), -0.15 + wob * 4, Math.cos(a)]); pts.push(q); }
    for (let i = 0; i < pts.length - 1; i++) {
      node.prims.push(S.capsule(add3(pts[i], [0, wd * 1.6, 0]), add3(pts[i + 1], [0, wd * 1.6, 0]), wd * 1.5).color(opt.fat ?? PX.mauve).tint(0.2, 30).paint(wd, depth * 0.7));
      node.prims.push(S.capsule(pts[i], pts[i + 1], wd).color(dark).paint(wd * 0.6, -depth));
    }
  }
}
/** rot holes eaten through cloth with skin showing through, each rimmed with frayed dark edges (paint only) */
function tatter(node, surfPrims, c, rnd, skin, opt = {}) {
  const surf = surfaceOf(surfPrims), w = opt.w ?? [1, 1, 1], b = opt.b ?? [0, 0, 0], r = opt.r ?? 0.02, keep = opt.keep ?? (() => true);
  for (let i = 0; i < (opt.n ?? 5); i++) {
    const [q, n] = surf(c, rdir(rnd, w, b));
    if (!keep(q, n)) continue;
    const rr = r * (0.6 + rnd() * 0.8);
    node.prims.push(S.ellipsoid(rr * 1.25, rr * (1.3 + rnd() * 0.6), rr * 1.25).at(...q).color(0x2a1c10).paint(rr * 0.25, -rr * 0.12));
    node.prims.push(S.ellipsoid(rr, rr * (1.1 + rnd() * 0.5), rr).at(...q).color(mix(skin, PX.grime, 0.15)).pbr(0.5).paint(rr * 0.15, -rr * 0.2));
    if (rnd() < 0.15) node.prims.push(S.sphere(rr * 0.4).at(...add3(q, mul3(n, -rr * 0.1))).color(PX.pus).pbr(0.15).paint(rr * 0.1, rr * 0.3));
  }
}
/** hanging tatters: strips of rotten cloth from a ring of surface points round a hem at height y (cheap sheets) */
function hemRags(node, surfPrims, c, y, len, col, rnd, opt = {}) {
  const surf = surfaceOf(surfPrims), n = opt.n ?? 9, arc = opt.arc ?? Math.PI * 2, a0 = opt.a0 ?? 0;
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n - (arc < 6 ? 0.5 : 0)) * arc + (rnd() - 0.5) * 0.3, [q, nn] = surf([c[0], y, c[2]], [Math.sin(a), -0.05, Math.cos(a)]);
    const l = len * (0.5 + rnd() * 0.8), w0 = (opt.w ?? 0.03) * (0.6 + rnd() * 0.6), yaw = Math.atan2(nn[0], nn[2]) / DEG;
    const sh = H.sheet(w0, l, 1, 4, (u, v) => [Math.sin(v * 5 + i) * 0.006 * (1 - v), 0, (1 - v) * 0.012 + Math.sin(u * 3) * 0.002]).rot(0, yaw, (rnd() - 0.5) * 14)
      .at(q[0] + nn[0] * 0.004, q[1] - l / 2 + 0.004, q[2] + nn[2] * 0.004).color(tone(col, 0, -0.06, (rnd() - 0.6) * 0.12)).pbr(0.95).lod(opt.lv ?? 1);
    sh.hang = true; node.hard.push(sh);
  }
}
/** grime dabbed into a crease at p (armpit, crotch, elbow-pit, under the gut) */
const grimeAt = (node, p, r, col = mix(PX.grime, 0x14100a, 0.45)) => node.prims.push(S.ellipsoid(r, r * 0.8, r).at(...p).color(col).paint(r * 0.6));

// ---------- the stoop ----------
const _Mt = new THREE.Matrix4(), _Mr = new THREE.Matrix4(), _Mb = new THREE.Matrix4(), _V = new THREE.Vector3();
/** rotation by deg about X through point p */
function rotX(p, deg) { return new THREE.Matrix4().makeTranslation(p[0], p[1], p[2]).multiply(_Mr.makeRotationX(deg * DEG)).multiply(_Mt.makeTranslation(-p[0], -p[1], -p[2])); }
const xf = (M, p) => { _V.set(p[0], p[1], p[2]).applyMatrix4(M); return [_V.x, _V.y, _V.z]; };
/** the centre of a prim or hard piece in rest space */
function pieceCentre(q) {
  if (q.geo) { if (!q.geo.boundingSphere) q.geo.computeBoundingSphere(); return xf(q.m, q.geo.boundingSphere.center.toArray()); }
  const lc = q.type === 2 ? lerp3(q.p.a, q.p.b, 0.5) : [0, 0, 0];
  return xf(q.m, lc);
}
function moveNode(n, M) {
  n.o = xf(M, n.o);
  for (const q of flat(n.prims)) q.m.premultiply(M);
  for (const q of flat(n.hard)) q.m.premultiply(M);
  if (n.ankle) n.ankle = xf(M, n.ankle);
  if (n.footPt) n.footPt = xf(M, n.footPt);
}
/**
 * Re-pose a built humanoid (absolute rest space, before finish()) into the plague stoop: the spine curls forward from the
 * hips (the lean grows smoothly to `spine` degrees at the shoulders), the head turns back toward level so it juts forward
 * and low, the arms turn back toward plumb so they dangle (and every held pose keeps its angle), the knees bend and the
 * hips settle back over the feet. Rig keys and pivots are kept: the animators' rotations are about the moved pivots.
 */
function hunch(nodes, P = PLG) {
  const by = new Map(nodes.map((n) => [n.name, n])), kids = new Map();
  for (const n of nodes) if (n.parent) { if (!kids.has(n.parent)) kids.set(n.parent, []); kids.get(n.parent).push(n); }
  const sub = (n, out = []) => { out.push(n); for (const k of kids.get(n.name) ?? []) sub(k, out); return out; };
  const moveSub = (n, M) => { for (const m of sub(n)) moveNode(m, M); };
  const torso = by.get(P.torso ?? 'torso'), skip = new Set(P.skip ?? []);
  const footRef = nodes.filter((n) => n.footPt).map((n) => n.footPt.slice());
  // knees: thighs forward, shins back, feet flat
  const kn = P.knee ?? 0;
  if (kn) for (const lg of nodes.filter((n) => n.rig === 'legs' && n.parent === (P.root ?? 'root') && !skip.has(n.name))) {
    moveSub(lg, rotX(lg.o, -kn));
    for (const sh of kids.get(lg.name) ?? []) {
      if (sh.rig !== 'shins') continue;
      const A0 = sh.ankle;
      const pre = flat(sh.prims).concat(flat(sh.hard)).map((q) => [q, pieceCentre(q)[1]]);
      moveSub(sh, rotX(sh.o, 2 * kn));
      if (A0) { const A = sh.ankle, Mf = rotX(A, -kn); for (const [q, y] of pre) if (y < A0[1] + (P.footH ?? 0.03)) q.m.premultiply(Mf); if (sh.footPt) sh.footPt = xf(Mf, sh.footPt); }
    }
  }
  // the spine
  if (torso && (P.spine ?? 0)) {
    const y0 = P.y0 ?? torso.o[1], arms = (kids.get(torso.name) ?? []).filter((n) => n.rig === 'arms');
    const y1 = P.y1 ?? (arms.length ? Math.min(...arms.map((a) => a.o[1])) : y0 + 0.3);
    const piv = [0, y0 - 0.02, torso.o[2] + (P.pivZ ?? 0)], th = (y) => (P.curve ? P.spine * smooth((y - y0) / Math.max(0.05, y1 - y0)) : P.spine);
    for (const q of flat(torso.prims).concat(flat(torso.hard))) {
      const a = th(pieceCentre(q)[1]);
      q.m.premultiply(rotX(piv, a));
      // hanging cloth (rags, sash tails) swings back to plumb about its top edge
      if (q.hang && q.geo) { if (!q.geo.boundingBox) q.geo.computeBoundingBox(); const top = xf(q.m, [0, q.geo.boundingBox.max.y, 0]); q.m.premultiply(rotX(top, -a)); }
    }
    const ups = [...(kids.get(torso.name) ?? []), ...(P.extra ?? []).map((nm) => by.get(nm)).filter(Boolean)];
    for (const ch of ups) {
      if (skip.has(ch.name)) continue;
      const a = th(ch.o[1]);
      moveSub(ch, rotX(piv, a));
      const back = ch.rig === 'head' || ch.rig === 'heads' ? (P.headUp ?? 0.7) : ch.rig === 'arms' ? (P.arms ?? 0.85) : (P.keep?.[ch.name] ?? 0);
      if (back) moveSub(ch, rotX(ch.o, -a * back));
    }
    // the hips go back so the stoop balances over the feet
    if (P.back) for (const n of [torso, ...ups]) if (!skip.has(n.name)) moveSub(n, _Mb.makeTranslation(0, 0, -P.back).clone());
  }
  // feet back on the ground, under where they stood
  const feet = nodes.filter((n) => n.footPt);
  if (feet.length && footRef.length) {
    let dy = 0, dz = 0;
    feet.forEach((n, i) => { dy += n.footPt[1] - footRef[i][1]; dz += n.footPt[2] - footRef[i][2]; });
    dy /= feet.length; dz /= feet.length;
    const M = new THREE.Matrix4().makeTranslation(0, -dy, -dz * (P.zfix ?? 1));
    for (const n of nodes) if (n.name !== 'root' && !(P.fixed ?? []).includes(n.name)) moveNode(n, M);
  }
  return nodes;
}
/** rot a humanBody's costume: holes eaten through to the skin, a hem hanging in strips, ragged trouser cuffs */
function rotCostume(B, rnd, skin, opt = {}) {
  const s = B.s, tp = B.torso.prims.slice(0, 14);
  if (opt.holes) tatter(B.torso, tp, [0, 0.68 * s, 0], rnd, skin, { n: opt.holes, r: 0.018, keep: opt.keep ?? ((q) => q[1] > 0.5 * s && q[1] < 0.86 * s) });
  if (opt.hem != null) hemRags(B.torso, tp, [0, 0, 0.02], (opt.hemY ?? 0.56) * s, opt.hemLen ?? 0.09, opt.hem, rnd, { n: opt.hemN ?? 11, w: 0.032 });
  for (const lg of B.legs) {
    if (opt.legs != null) hemRags(lg.lo, lg.lo.prims.slice(0, 3), lerp3(lg.K, lg.A, 0.5), lerp(lg.K[1], lg.A[1], opt.cuff ?? 0.55), opt.legLen ?? 0.07, opt.legs, rnd, { n: 6, w: 0.024 });
    if (opt.legHoles) tatter(lg.up, lg.up.prims.slice(0, 3), lerp3(lg.J, lg.K, 0.5), rnd, skin, { n: opt.legHoles, r: 0.014 });
  }
}

// =====================================================================================
//  FIRE-EATER: lean and bare-chested, baggy pantaloons and a red-and-gold sash, a torch in each hand
// =====================================================================================
// rig: torso, head, legs[2], shins[2], arms[2], forearms[2], flames[2], gout
function torch(node, g, dir, flameNode, reach = 0.12) {
  const d = norm3(dir), top = add3(g, mul3(d, reach)), butt = add3(g, mul3(d, -0.09));
  node.hard.push(rod(butt, top, 0.008, 0.0095, 7).color(0x5a3a22).pbr(0.8).shade((x, y, z) => (noise3(x * 300, y * 300, z * 300) > 0.6 ? rgb(0x3a2414) : null)));
  node.hard.push(orient(H.cyl(0.017, 0.015, 0.045, 9).at(0, 0.022, 0), top, d).color(0x2a1e16).pbr(0.95).shade((x, y, z) => (Math.sin(y * 600 + x * 200) > 0.2 ? rgb(0x4a3826) : rgb(0x1c140e))));
  node.hard.push(orient(H.torus(0.0165, 0.003, 10, 4).rot(90, 0, 0).at(0, 0.004, 0), top, d).color(IRON).pbr(0.5, 0.6).lod(1));
  if (flameNode) flameNode.hard.push(...flame(add3(top, mul3(d, 0.04)), 0.11, [d[0] * 0.3, 1, d[2] * 0.3]));
  return add3(top, mul3(d, 0.04));
}
function fireEater(def, o = {}) {
  plague({});
  const skin = col(o.skin, PX.jaund), red = col(o.cloth, PX.purp), gold = col(o.cloth2, PX.mustardC), flamesOn = o.torch !== false, band2 = PX.lime;
  const pant = tone(red, 0.0, -0.05, -0.1), skinD = tone(skin, 0, 0.05, -0.12);
  const rnd = rng(hashStr((def.id || 'fire') + ':fire'));
  const sk = skinF(skin), cl = rotClothF(pant, 0.9, 0.0016);
  const N = rigOf();
  const B = humanBody(N, {
    s: 1.0, w: 0.88, chest: 0.95, sk, legC: () => cl, footC: () => sk,
    foot: { kind: 'claw', len: 0.1, w: 0.033, toes: 5, clawLen: 0, spread: 0.19 },
    torsoC: (r) => (r === 'pelvis' ? cl : sk), thigh: 1.05,
  });
  // the pantaloons billow at the thigh and the calf and are gathered at the ankle in gold cuffs
  for (const [i, sx] of [[0, 1], [1, -1]]) {
    const lg = B.legs[i];
    lg.up.prims.push(cl(S.ellipsoid(0.075, 0.12, 0.075).at(...lerp3(lg.J, lg.K, 0.45)).blend(0.03)));
    lg.lo.prims.splice(3, 0, cl(S.ellipsoid(0.062, 0.1, 0.064).at(...add3(lerp3(lg.K, lg.A, 0.5), [sx * 0.004, 0, 0.004])).blend(0.03)));
    lg.lo.prims.push(cuff(lerp3(lg.K, lg.A, 0.92), sub3(lg.K, lg.A), 0.034, 0.008, gold, 0.004));
    for (let k = 0; k < 4; k++) lg.up.prims.push(S.capsule(add3(lerp3(lg.J, lg.K, 0.2), [sx * 0.03 * Math.cos(k), 0, 0.05 * Math.sin(k * 1.6)]), add3(lerp3(lg.J, lg.K, 0.8), [sx * 0.04 * Math.cos(k + 0.6), 0, 0.05 * Math.sin(k * 1.6 + 0.6)]), 0.004).color(tone(pant, 0, 0, -0.08)).paint(0.004, -0.002));
  }
  for (const lg of B.legs) { stains(lg.up, lg.up.prims.slice(0, 4), lerp3(lg.J, lg.K, 0.5), rnd, { n: 6, holes: 4, r: 0.02, base: pant }); stains(lg.lo, lg.lo.prims.slice(0, 4), lerp3(lg.K, lg.A, 0.5), rnd, { n: 4, holes: 2, r: 0.016, base: pant }); }
  const tp = B.torso.prims;
  // lean muscle: a breastbone groove, the abdominals, ribs at the flank
  tp.push(S.capsule([0, 0.82, 0.075], [0, 0.66, 0.085], 0.004).color(skinD).paint(0.005, -0.0025));
  for (let i = 0; i < 3; i++) for (const sx of [1, -1]) tp.push(S.ellipsoid(0.022, 0.018, 0.02).at(sx * 0.024, 0.68 - i * 0.04, 0.085).color(skin).paint(0.006, 0.0025));
  for (let i = 0; i < 3; i++) for (const sx of [1, -1]) tp.push(S.capsule([sx * 0.1, 0.72 - i * 0.03, 0.05], [sx * 0.125, 0.7 - i * 0.03, -0.01], 0.004).color(skinD).paint(0.004, -0.0015));
  for (let i = 0; i < 4; i++) for (const sx of [1, -1]) tp.push(S.capsule([sx * 0.035, 0.775 - i * 0.03, 0.08], [sx * 0.1, 0.76 - i * 0.032, 0.05], 0.005).color(tone(skin, 0, 0, -0.16)).paint(0.004, -0.003));
  pox(B.torso, tp.slice(2, 9), [0, 0.72, 0], rnd, { boils: 9, sores: 4, blotch: 10, r: 0.009, w: [1, 0.7, 1], keep: (q) => q[1] > 0.6 });
  // the sash: mustard with lime bands, knotted at the left hip, its tails hanging
  tp.push(S.cyl(0.124, 0.05).at(0, 0.575, 0.002).scale(1).color(gold).pbr(0.6).paint(0.004, 0.009));
  for (let i = 0; i < 2; i++) tp.push(S.cyl(0.13, 0.008).at(0, 0.562 + i * 0.026, 0.002).color(band2).paint(0.002, 0.012));
  B.torso.hard.push(H.sphere(0.024, 10).scale(1.2, 0.9, 0.8).at(0.1, 0.57, 0.06).color(gold).pbr(0.6));
  for (const k of [0, 1]) B.torso.hard.push(Object.assign(H.sheet(0.04, 0.2, 2, 6, (u, v) => [Math.sin(v * 3 + k) * 0.01, 0, (1 - v) * 0.02 + Math.sin(u * Math.PI) * 0.004]).at(0.105 + k * 0.03, 0.47, 0.06 - k * 0.012).rot(0, 20 + k * 15, 0)
    .color(gold).pbr(0.6).shade((x, y) => (Math.sin(y * 90) > 0.6 ? rgb(band2) : noise3(x * 90, y * 90, 3) > 0.7 ? rgb(PX.grime) : null)), { hang: true }));
  // the oil flask on its cord
  B.torso.hard.push(H.tube([[0.03, 0.87, 0.04], [0.06, 0.84, 0.07], [0.05, 0.78, 0.095], [0.035, 0.75, 0.1]], 0.0022, 12, 4).color(0x6a5a3a).pbr(0.9).lod(1));
  B.torso.hard.push(H.tube([[-0.03, 0.87, 0.04], [-0.02, 0.8, 0.09], [0.025, 0.755, 0.1]], 0.0022, 10, 4).color(0x6a5a3a).pbr(0.9).lod(1));
  B.torso.hard.push(H.lathe([[0.001, 0], [0.018, 0.002], [0.022, 0.02], [0.02, 0.045], [0.008, 0.052], [0.007, 0.062], [0.001, 0.063]], 12).rot(0, 0, 6).at(0.032, 0.69, 0.1).color(0x8a8a84).pbr(0.35, 0.8)
    .shade((x, y, z) => (noise3(x * 120, y * 120, z * 120) > 0.65 ? rgb(RUST) : null)));
  // the head: curly black hair, sooty lips, singed brows, the left cheek bulging with lamp-oil
  const H0 = humanHead(N, 'torso', B.neck, { c: [0, 0.945, 0.008], sk, skin, nose: 'hook', mouth: 'grin', rotTeeth: true, lips: 0x3a2622, hair: { style: 'curly', col: 0x1a1210 }, beard: 'stubble', eye: { iris: 0xc8b030 }, eye2: { iris: 0xb8bca8, pupilR: 0.06 } });
  rotHead(H0, { horns: [{ side: 1, len: 0.085, r: 0.012, out: 0.35 }], tusks: 0.016, pox: 4, sores: 1, blotch: 3, bags: true }, rnd);
  H0.hd.prims.push(sk(S.sphere(0.017).at(...H0.L(0.026, -0.03, 0.045)).blend(0.012)));
  H0.hd.prims.push(S.ellipsoid(0.03, 0.014, 0.012).at(...H0.L(0, -0.04, 0.062)).color(0x2a2220).paint(0.004));
  H0.hd.prims.push(S.ellipsoid(0.04, 0.008, 0.01).at(...H0.L(0, 0.018, 0.058)).color(0x6a4a3a).paint(0.003));
  // arms: the right raises its torch to his lips, the left holds the other out low
  const fl = [];
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', Sp = B.Sp(sx);
    const El = sx > 0 ? [0.205, 0.665, 0.02] : [-0.19, 0.66, 0.09], Wr = sx > 0 ? [0.225, 0.525, 0.1] : [-0.1, 0.75, 0.165];
    const ax = sx > 0 ? [0, 1, 0.05] : [0.38, 0.72, 0.42];
    const A = humanArm(N, nm, 'torso', Sp, El, Wr, { sk, r: [0.034, 0.027, 0.021], axis: norm3(ax), g: add3(Wr, sx > 0 ? [0.002, -0.025, 0.018] : [0.012, 0.012, 0.022]) });
    // burn scars: glossy pink patches on the forearm
    for (let k = 0; k < 3; k++) A.fo.prims.push(S.sphere(0.012 + rnd() * 0.006).at(...add3(lerp3(El, Wr, 0.3 + k * 0.2), [(rnd() - 0.5) * 0.02, (rnd() - 0.5) * 0.02, 0.018])).color(0xc87a70).pbr(0.25).paint(0.005, 0.001));
    pox(A.up, A.up.prims.slice(0, 3), lerp3(Sp, El, 0.5), rnd, { boils: 3, sores: 1, blotch: 3, r: 0.007 });
    pox(A.fo, A.fo.prims.slice(0, 3), lerp3(El, Wr, 0.5), rnd, { boils: 2, blotch: 2, r: 0.006 });
    const fn = flamesOn ? N(`flame${nm}`, `fore${nm}`, Wr, { rig: 'flames', detail: 1 }) : null;
    const tip = torch(A.fo, A.g, ax, fn, sx > 0 ? 0.12 : 0.06);
    fl.push(tip);
  }
  // the spat gout of fire, a cone from the lips (only drawn up close: it is hidden unless he is attacking)
  if (flamesOn) {
    const m = H0.L(0, -0.04, 0.07), gout = N('gout', 'head', m, { rig: 'gout', detail: 1 });
    const cols = [0xff4a10, 0xff9a24, 0xffe080];
    for (let i = 0; i < 3; i++) {
      const k = 1 - i * 0.25;
      gout.hard.push(H.lathe([[0.001, 0], [0.02 * k, 0.03], [0.09 * k, 0.25], [0.15 * k, 0.48], [0.16 * k, 0.56], [0.08 * k, 0.62], [0.001, 0.64 * k]], 12).rot(84, 0, 0).at(...m).color(cols[i]).glow(1.5 + i * 0.3).pbr(1).near()
        .shade((x, y, z) => (noise3(x * 30, y * 30, z * 30 + i) > 0.62 ? rgb(0xffd060) : null)));
    }
  }
  rotCostume(B, rnd, skin, { legs: pant, legHoles: 3, cuff: 0.75 });
  return { kind: 'troupeA.fire', attack: 'cast', nodes: finish(N.nodes) };
}

// =====================================================================================
//  IRON-LIFTER STRONGMAN: barrel-chested, waxed handlebar moustache, a one-shouldered leopard singlet, a globe barbell
// =====================================================================================
// rig: torso, head, legs[2], shins[2], arms[2], forearms[2], weapon (the barbell, carried by the right fist)
/** a painted number on a sphere's front face: seven-segment strokes of slabs, digit by digit */
const SEG = { 0: 'abcdef', 1: 'bc' };
function numeral(text, c, R, h, color) {
  const out = [], n = text.length, wdt = h * 0.55, gap = h * 0.22;
  const seg = { a: [0, 0.5, 1, 0], b: [0.5, 0.25, 0, 1], c: [0.5, -0.25, 0, 1], d: [0, -0.5, 1, 0], e: [-0.5, -0.25, 0, 1], f: [-0.5, 0.25, 0, 1] };
  for (let i = 0; i < n; i++) {
    const cx = (i - (n - 1) / 2) * (wdt + gap);
    for (const s of SEG[text[i]] ?? '') {
      const [sx0, sy0, hz, vt] = seg[s];
      const x = cx + sx0 * wdt, y = sy0 * h, z = Math.sqrt(Math.max(0, R * R - x * x - y * y)) + 0.0015;
      out.push(slab(hz ? wdt * 0.9 : h * 0.09, vt ? h * 0.45 : h * 0.09, 0.003).rot(-Math.asin(y / R) / DEG, Math.asin(x / R) / DEG, 0).at(c[0] + x, c[1] + y, c[2] + z).color(color).pbr(0.6).lod(1));
    }
  }
  return out;
}
function ironLifter(def, o = {}) {
  plague({ spine: 30, limb: 1.18, leg: 1.1, gut: 1.2, hump: 1.1, head: 1.18, knob: 1.25, hand: 1.15, arms: 1, det: 0.88 });
  const skin = col(o.skin, PX.mauve), tan = col(o.singlet, 0xb8963e), spot = col(o.spots, 0x3a2a1a), mous = col(o.moustache, 0x2a1a12);
  const tights = 0x2a2026, skinD = tone(skin, 0, 0.05, -0.12);
  const rnd = rng(hashStr((def.id || 'iron') + ':iron'));
  const sk = skinF(skin), leo = (q) => q.color(tan).bump(0.0012, 80, 'fur').tint(0.2, 14).pbr(0.88), cl = rotClothF(tights, 0.8, 0.0008);
  const N = rigOf();
  const B = humanBody(N, {
    s: 1.04, w: 1.32, hip: 1.1, chest: 1.45, belly: 1.0, neck: 1.45, thigh: 1.12, calf: 1.2, muscle: 1.1, sk,
    legC: () => cl, foot: { kind: 'boot', len: 0.12, w: 0.042 }, footC: () => leatherF(0x2a1a10),
    torsoC: (r) => (r === 'neck' ? sk : r === 'shoulder' ? sk : leo), detail: { torso: 0.66, leg: 0.6 },
  });
  // laced boots to mid-calf
  for (const lg of B.legs) {
    lg.lo.prims.push(orient(S.cone(0.044, 0.04, 0.12, 0.004), lerp3(lg.A, lg.K, 0.25), sub3(lg.K, lg.A)).color(0x2a1a10).bump(0.001, 30).pbr(0.55).blend(0.006));
    for (let k = 0; k < 4; k++) lg.lo.hard.push(H.box(0.03, 0.003, 0.004, 0.001).rot(0, 0, k % 2 ? 25 : -25).at(lg.A[0], lg.A[1] + 0.03 + k * 0.022, lg.A[2] + 0.044).color(CREAM).pbr(0.8).lod(0));
  }
  const tp = B.torso.prims, T = B.torso;
  // the singlet leaves the right shoulder and the right side of the chest bare
  tp.push(S.ellipsoid(0.12, 0.09, 0.2).rot(0, 0, -35).at(-0.15, 0.86, 0.0).color(skin).paint(0.006));
  tp.push(S.ellipsoid(0.08, 0.06, 0.2).at(0.0, 0.905, 0.04).color(skin).paint(0.006));
  tp.push(leo(S.ellipsoid(0.17, 0.11, 0.13).at(0, 0.56, 0.1).blend(0.05)));
  // rosettes over the leopard print: a broken dark ring round a tawny-orange centre
  const surf = surfaceOf(tp.slice());
  for (let i = 0; i < 120; i++) {
    const [q, n] = surf([0, 0.7, 0], rdir(rnd, [1, 0.75, 1], [0, -0.1, 0]));
    if ((q[0] < -0.06 && q[1] > 0.8) || q[1] < 0.5 || q[1] > 0.92) continue;
    const r0 = 0.014 + rnd() * 0.007;
    tp.push(S.sphere(r0).at(...q).color(spot).paint(0.0015));
    tp.push(S.sphere(r0 * 0.58).at(...add3(q, mul3(n, 0.001))).color(tone(tan, -0.02, 0.12, -0.1)).paint(0.0012));
    if (i % 3 === 0) tp.push(S.sphere(r0 * 0.45).at(...add3(q, [r0 * 1.7, -r0, 0])).color(spot).paint(0.0012));
  }
  // the bloated gut sags out under the singlet's ragged, rucked-up hem: bare, bruised, boil-crusted, a weeping navel
  const surfB = surfaceOf(tp.slice()), [qb] = surfB([0, 0.6, 0], [0, -0.2, 1]), hemY = qb[1] + 0.06;
  tp.push(S.ellipsoid(0.34, hemY - 0.47, 0.3).at(0, (hemY + 0.47) / 2, 0.16).color(skin).paint(0.012));
  tp.push(S.cyl(0.42, 0.016).at(0, hemY, 0).color(tone(tan, 0, -0.1, -0.2)).paint(0.004, 0.004));
  tp.push(S.sphere(0.018).at(...qb).color(PX.raw).paint(0.007), S.sphere(0.009).at(...qb).color(0x2a0c08).cut(0.004));
  {
    const bare = (q) => (q[1] < 0.6 && q[2] > 0.0) || (q[0] < -0.07 && q[1] > 0.78);
    pox(B.torso, tp.slice(0, 12), [0, 0.64, 0.02], rnd, { boils: 22, sores: 7, blotch: 12, r: 0.012, w: [1, 0.9, 1], keep: bare });
    stains(B.torso, tp.slice(0, 12), [0, 0.74, 0], rnd, { n: 10, holes: 7, r: 0.02, w: [1, 0.4, 1], b: [0, 0.15, 0], base: tan });
  }
  // the strap over the left shoulder; the singlet's hem round the thighs
  tp.push(leo(S.capsule([0.07, 0.86, 0.1], [0.14, 0.9, -0.01], 0.03).blend(0.008)));
  tp.push(leo(S.capsule([0.14, 0.9, -0.01], [0.09, 0.83, -0.11], 0.03).blend(0.008)));
  // the lifting belt: a wide leather band, a great brass buckle
  const beltY = 0.5;
  tp.push(S.cyl(0.4, 0.06).at(0, beltY, 0.02).scale(1).color(0x3e2616).bump(0.001, 30).pbr(0.6).paint(0.004, 0.01));
  const [qk] = surfaceOf(tp.slice())([0, beltY, 0], [0, 0, 1]);
  T.hard.push(H.box(0.075, 0.055, 0.012, 0.005).at(0, beltY, qk[2] + 0.004).color(0x6a5a2a).pbr(0.6, 0.6).shade(rusty(0x7a6a32, 80, 0.55)));
  T.hard.push(H.box(0.05, 0.032, 0.014, 0.004).at(0, beltY, qk[2] + 0.006).color(0x2a1a10).pbr(0.5));
  // great pectoral and shoulder mass where the skin is bare; chest hair at the singlet's edge
  tp.push(S.capsule([-0.03, 0.86, 0.12], [-0.1, 0.84, 0.1], 0.012).color(0x3a2a1e).bump(0.002, 160, 'fur').paint(0.004, 0.002));
  // the head: thick-necked, slicked centre-parted hair, a magnificent waxed handlebar moustache
  const H0 = humanHead(N, 'torso', B.neck, { c: [0, 0.99, 0.012], s: 1.06, wide: 1.1, neck: 1.5, sk, skin, nose: 'bulb', noseC: PX.blotch, mouth: 'grin', rotTeeth: true, hair: { style: 'part', col: 0x1a120e }, moustache: 'handlebar', facial: mous, brow: 0x1a120e, eye: { iris: 0xc8a830 }, eye2: { iris: 0xc8a830, big: 1.25 } });
  rotHead(H0, { horns: [{ side: 1, len: 0.04, r: 0.009, x: 0.036, y: 0.052 }, { side: -1, len: 0.03, r: 0.008, x: 0.036, y: 0.052 }], pox: 6, sores: 2, blotch: 4, bags: true, drool: 0.02 }, rnd);
  flyCloud(N, 'torso', [0, 0.62, 0.16], 0.2, 9, rnd, 0.007, 0.25);
  for (const lg of B.legs) stains(lg.up, lg.up.prims.slice(0, 3), lerp3(lg.J, lg.K, 0.5), rnd, { n: 4, holes: 3, r: 0.02, base: tights });
  // arms raised overhead, fists on the bar; the barbell rides the right fist
  const grips = [];
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', Sp = B.Sp(sx);
    const El = [sx * 0.36, 1.0, 0.0], Wr = [sx * 0.31, 1.17, 0.025];
    const A = humanArm(N, nm, 'torso', Sp, El, Wr, { sk, r: [0.06, 0.047, 0.034], bicep: 1.45, detail: 0.7, handR: 0.03, axis: [1, 0, 0], g: [sx * 0.3, 1.205, 0.032] });
    A.up.prims.push(sk(S.ellipsoid(0.05, 0.06, 0.05).at(...lerp3(Sp, El, 0.15)).blend(0.03)));
    grips.push(A.g);
    if (sx > 0) A.up.prims.push(S.ellipsoid(0.03, 0.03, 0.012).at(...add3(lerp3(Sp, El, 0.5), [0.0, 0, 0.055])).color(0x2a4a6a).paint(0.003));   // an anchor tattoo
    pox(A.up, A.up.prims.slice(0, 4), lerp3(Sp, El, 0.5), rnd, { boils: 5, sores: 2, blotch: 4, r: 0.009 });
    pox(A.fo, A.fo.prims.slice(0, 3), lerp3(El, Wr, 0.5), rnd, { boils: 3, sores: 1, blotch: 2, r: 0.008 });
  }
  const g = grips[1], bar = N('weapon', 'foreR', g, { rig: 'weapon', detail: 1 });
  const rustB = rusty(0x2a2420, 55, 0.6);
  bar.hard.push(rod([-0.5, g[1], g[2]], [0.5, g[1], g[2]], 0.016, 0.016, 10).color(0x3a2a20).pbr(0.75, 0.45).shade((x, y, z) => (Math.abs(Math.abs(x) - 0.3) < 0.06 && Math.sin(x * 400) > 0 ? rgb(0x4a3a2a) : rustB(x, y, z))));
  for (const e of [-1, 1]) {
    const c = [e * 0.56, g[1], g[2]];
    for (const [sg, lv] of [[24, 0], [10, 1]]) bar.hard.push(H.sphere(0.135, sg).at(...c).color(0x2a2420).pbr(0.8, 0.4).shade(rustB)[lv ? 'from' : 'lod'](lv));
    bar.hard.push(H.cyl(0.03, 0.03, 0.04, 12).rot(0, 0, 90).at(e * 0.41, g[1], g[2]).color(0x6a5a2a).pbr(0.6, 0.6).shade(rusty(0x7a6a32, 80, 0.5)));
    bar.hard.push(H.torus(0.07, 0.006, 20, 5).rot(0, 90, 0).at(e * 0.43, g[1], g[2]).color(0x3a2a20).pbr(0.6, 0.5).lod(1));
    bar.hard.push(...numeral('1000', c, 0.135, 0.045, PX.ivory));
    bar.hard.push(...drip(add3(c, [e * 0.03, -0.13, 0.03]), 0.05, PX.slime, 0.005));
  }
  // a grinning imp squats on the bar beside his left fist, clinging on for the ride
  rideImp(N, 'barImp', 'weapon', [0.2, g[1] + 0.06, g[2] + 0.01], 0.05, rnd, { skin: PX.olive, hat: PX.purp, hat2: PX.mustardC }, { hat: 'jester', arms: ['down', 'up'], horns: 2, eyes: 1, tongue: true }, 15, -8);
  rotCostume(B, rnd, skin, { holes: 4, hem: tan, hemY: 0.64, hemLen: 0.07, legHoles: 2 });
  return { kind: 'troupeA.iron', attack: 'slam', nodes: finish(N.nodes) };
}

// =====================================================================================
//  SWORD-SWALLOWER: tall and gaunt, black waistcoat with gold frogging, a high collar; a rapier held hilt-up over his
//  open mouth, a sabre in the left hand, six thin blades in a bandolier
// =====================================================================================
// rig: torso, head, legs[2], shins[2], arms[2], forearms[2], weapon (the rapier), blades (the sabre)
function swordSwallower(def, o = {}) {
  plague({ headUp: 1.0, gut: 0.35, ribs: true, limb: 0.74, det: 0.93 });
  const skin = col(o.skin, PX.corpse), coat = col(o.cloth, 0x3e1c48), gold = col(o.cloth2, PX.ochre), shirt = PX.ivory;
  const rnd = rng(hashStr((def.id || 'sword') + ':sword'));
  const sk = skinF(skin), clC = rotClothF(coat, 0.75), clS = rotClothF(shirt, 0.9), clT = rotClothF(0x2a1a22, 0.8);
  const rustBl = (list) => { list[0].shade(rusty(0x8a8478, 70, 0.5)).pbr(0.6, 0.55); return list; };
  const N = rigOf();
  const B = humanBody(N, {
    s: 1.08, w: 0.86, chest: 0.9, neck: 0.85, sk, legC: () => clT, foot: { kind: 'boot', len: 0.115, w: 0.034 }, footC: () => leatherF(0x141010),
    torsoC: (r) => (r === 'neck' ? sk : r === 'shoulder' ? clS : clC), thigh: 0.9, calf: 0.9,
  });
  const tp = B.torso.prims, T = B.torso, Y = 1.08;
  // the waistcoat: points below the belt, gold frogging across the chest, a watch pocket
  tp.push(S.capsule([0, 0.9 * Y, 0.06], [0, 0.6 * Y, 0.085], 0.0025).color(0x0a0a0e).paint(0.002, -0.001));
  for (let i = 0; i < 5; i++) {
    const y = (0.82 - i * 0.045) * Y, z = 0.08 + (i > 2 ? 0.004 : 0);
    tp.push(band([-0.055, y, z], [0.055, y, z], 0.0045, gold, 0.0025));
    for (const sx of [1, -1]) T.hard.push(H.torus(0.008, 0.0022, 10, 4).at(sx * 0.06, y, z + 0.004).color(gold).pbr(0.35, 0.85).lod(1));
  }
  // the waistcoat in faded mustard stripes, torn open over a split, weeping belly; rot and bruises at the bare collar
  for (let i = -3; i <= 3; i++) tp.push(S.box(0.012, 0.36 * Y, 0.6, 0.002).at(i * 0.038, 0.72 * Y, 0).color(mix(gold, coat, 0.35)).paint(0.002));
  {
    const sf = surfaceOf(tp.slice(0, 9)), [qw, nw] = sf([0, 0.63 * Y, 0], [0.15, -0.1, 1]);
    bellyWound(T, qw, nw, 0.04, rnd, { coils: 3 });
    stains(T, tp.slice(0, 9), [0, 0.72 * Y, 0], rnd, { n: 9, holes: 6, r: 0.018, w: [1, 0.6, 1], base: coat });
    flyCloud(N, 'torso', add3(qw, [0, 0, 0.06]), 0.13, 8, rnd, 0.006, 0.2);
  }
  // shirt cuffs show at the wrists; the shirt is white at the collar
  // the bandolier of six thin blades, from the left shoulder to the right hip
  const s0 = [0.12, 0.87 * Y, 0.05], s1 = [-0.11, 0.6 * Y, 0.08];
  tp.push(S.capsule(s0, s1, 0.016).color(0x3a2418).paint(0.003, 0.006));
  tp.push(S.capsule(add3(s0, [0.02, 0, -0.12]), add3(s1, [-0.02, 0, -0.15]), 0.016).color(0x3a2418).paint(0.003, 0.006));
  for (let i = 0; i < 6; i++) {
    const q = add3(lerp3(s0, s1, 0.12 + i * 0.15), [0, 0, 0.018 + i * 0.002]);
    T.hard.push(...orientAll(rustBl(bladeGeo(0.14, 0.009, 0, 'cross', 0xc8ccd0, 0x2a1a14, gold)).map((h) => h.scale(0.8)), q, [0.38, 1, 0.05]).map((h) => h.lod(1)));
  }
  T.hard.push(...orientAll([H.cyl(0.006, 0.006, 0.1, 5).color(gold), H.box(0.03, 0.005, 0.008).at(0, 0.03, 0).color(gold)], lerp3(s0, s1, 0.45), [0.38, 1, 0.05]).map((h) => h.pbr(0.35, 0.85).from(2)));
  // the high collar
  T.hard.push(H.lathe([[0.04, 0], [0.042, 0.03], [0.046, 0.055], [0.044, 0.056], [0.038, 0.03], [0.036, 0.0]], 16).rot(-6, 0, 0).at(0, 0.89 * Y, 0.004).color(shirt).pbr(0.6));
  T.hard.push(H.box(0.03, 0.03, 0.008, 0.003).rot(0, 0, 45).at(0, 0.925 * Y, 0.05).color(0x101014).pbr(0.6).lod(1));
  // the head on its long neck: slicked hair, a waxed pointed moustache, a long nose
  const H0 = humanHead(N, 'torso', B.neck, { c: [0, 1.04 * Y / 1.04 * 1.0 + 0.0, 0.01], s: 0.98, wide: 0.92, neck: 0.8, sk, skin, nose: 'long', mouth: 'open', hair: { style: 'slick', col: 0x14100e }, moustache: 'waxed', facial: 0x14100e, brow: 0x14100e, eye: { iris: 0xc8b040 }, eye2: { iris: 0xc8ccc0, pupilR: 0.05 } });
  rotHead(H0, { horns: [{ side: 1, len: 0.075, r: 0.01, out: 0.7, curl: [0.3, -0.5, -1] }, { side: -1, len: 0.075, r: 0.01, out: 0.7, curl: [-0.3, -0.5, -1] }], pox: 3, sores: 2, blotch: 5, bags: true }, rnd);
  pox(B.torso, tp.slice(0, 9), [0, 0.86 * Y, 0], rnd, { boils: 3, blotch: 4, r: 0.007, b: [0, 0.6, 0], keep: (q) => q[1] > 0.84 * Y });
  // arms: the right raised high, the rapier hilt-up over his mouth; the left low with the sabre
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', Sp = B.Sp(sx);
    const El = sx > 0 ? [0.2, 0.69 * Y, 0.04] : [-0.21, 0.98 * Y, 0.08], Wr = sx > 0 ? [0.225, 0.54 * Y, 0.13] : [-0.08, 1.2 * Y, 0.12];
    const g = sx > 0 ? add3(Wr, [0.004, -0.02, 0.025]) : add3(Wr, [0.03, 0.01, 0.015]);
    const A = humanArm(N, nm, 'torso', Sp, El, Wr, { sk, upC: clS, foC: clS, r: [0.027, 0.022, 0.017], axis: sx > 0 ? [0, 0.2, 1] : [0, 1, 0], g });
    A.fo.prims.push(cuff(lerp3(El, Wr, 0.9), sub3(Wr, El), 0.024, 0.012, shirt, 0.006));
    stains(A.up, A.up.prims.slice(0, 3), lerp3(Sp, El, 0.5), rnd, { n: 3, holes: 2, r: 0.014, base: shirt });
    if (sx < 0) {
      // the rapier: hilt up, the thin blade running straight down to his lips
      const w0 = N('weapon', 'foreR', g, { rig: 'weapon', detail: 1 });
      const lips = [0, 1.035 * Y - 0.04, 0.072], d = norm3(sub3(lips, g));
      w0.hard.push(...orientAll(rustBl(bladeGeo(len3(sub3(lips, g)) - 0.02, 0.011, 0, 'cup', 0xd0d4d8, 0x2a1a14, gold)), g, d));
    } else {
      const w1 = N('sabre', 'foreL', g, { rig: 'blades', detail: 1 });
      w1.hard.push(...orientAll(rustBl(bladeGeo(0.42, 0.026, 0.55, 'knuckle', 0xb8bcc0, 0x2a1a14, gold)), g, norm3([0.05, -0.35, 1]), [0, 1, 0]));
    }
  }
  rotCostume(B, rnd, skin, { holes: 5, hem: coat, hemY: 0.57, legs: 0x2a1a22, cuff: 0.6 });
  return { kind: 'troupeA.sword', attack: 'swing', nodes: finish(N.nodes) };
}

// =====================================================================================
//  KNIFE-THROWER: spangled blue bolero over a red shirt, crossed bandoliers of knives, high boots, a blindfold pushed
//  up on his brow, a fan of knives in the throwing hand and a painted target board on his back
// =====================================================================================
// rig: torso, head, legs[2], shins[2], arms[2], forearms[2], knives (the fan in the right hand)
function throwKnife(L = 0.12, metal = 0x8a8478, grip = 0x4a2a20) {
  return [H.extrude([[-0.006, 0], [0.008, 0], [0.007, L * 0.7], [0, L], [-0.007, L * 0.65]], 0.003, 0.001).color(metal).pbr(0.55, 0.6).shade(rusty(metal, 120, 0.5)),
    H.box(0.014, 0.05, 0.006, 0.002).at(0, -0.028, 0).color(grip).pbr(0.7)];
}
function knifeThrower(def, o = {}) {
  plague({ det: 0.95 });
  const skin = col(o.skin, PX.olive), jacket = col(o.cloth, PX.purp), shirtC = col(o.cloth2, PX.ochre);
  const rnd = rng(hashStr((def.id || 'knife') + ':knife'));
  const sk = skinF(skin), clJ = rotClothF(jacket, 0.6), clR = rotClothF(shirtC, 0.9), clB = rotClothF(0x2a1e24, 0.8), boot = leatherF(0x1e1410);
  const N = rigOf();
  const B = humanBody(N, {
    s: 1.0, w: 0.9, chest: 0.95, sk, legC: (sx, part) => (part === 'lo' ? boot : clB), foot: { kind: 'boot', len: 0.11, w: 0.034 }, footC: () => boot,
    torsoC: (r) => (r === 'neck' ? sk : r === 'pelvis' ? clB : r === 'belly' ? clR : clJ), thigh: 0.95,
  });
  // high boots: a turned-down top just below the knee
  for (const lg of B.legs) { lg.lo.prims.push(cuff(lerp3(lg.K, lg.A, 0.12), sub3(lg.K, lg.A), 0.045, 0.016, 0x2a1c14, 0.008)); stains(lg.up, lg.up.prims.slice(0, 3), lerp3(lg.J, lg.K, 0.5), rnd, { n: 3, holes: 2, r: 0.016, base: 0x2a1e24 }); }
  const tp = B.torso.prims, T = B.torso;
  // the bolero stops above the waist and hangs open over the red shirt
  tp.push(S.ellipsoid(0.07, 0.11, 0.06).at(0, 0.73, 0.09).color(shirtC).paint(0.005));
  for (const sx of [1, -1]) tp.push(band([sx * 0.035, 0.84, 0.075], [sx * 0.075, 0.665, 0.09], 0.006, GOLD, 0.003));
  tp.push(S.cyl(0.12, 0.03).at(0, 0.565, 0.0).color(0x2a1a12).paint(0.003, 0.008));
  T.hard.push(H.box(0.03, 0.026, 0.008, 0.003).at(0, 0.565, 0.088).color(BRASS).pbr(0.35, 0.85));
  // spangles: little sequins all over the bolero
  const surf = surfaceOf(tp.slice());
  for (let i = 0; i < 90; i++) {
    const [q, n] = surf([0, 0.74, 0], rdir(rnd, [1, 0.7, 1], [0, 0.15, 0]));
    if (q[1] < 0.66 || (Math.abs(q[0]) < 0.06 && q[2] > 0.04)) continue;
    T.hard.push(orient(H.cyl(0.0045, 0.0045, 0.001, 6), add3(q, mul3(n, 0.004)), n).color(i % 3 ? 0xa89a62 : PX.lime).pbr(0.35, 0.7).lod(0));
  }
  // the shirt split over a bloated, boil-crusted belly; grime over everything
  tp.push(sk(S.ellipsoid(0.1, 0.075, 0.07).at(0, 0.62, 0.06).blend(0.04)));
  {
    const sf = surfaceOf(tp.slice()), [qw, nw] = sf([0, 0.63, 0], [0, -0.1, 1]);
    tp.push(S.ellipsoid(0.05, 0.06, 0.06).at(...qw).color(skin).paint(0.008));
    pox(T, tp.slice(0, 9), qw, rnd, { boils: 4, sores: 2, blotch: 3, r: 0.008, w: [0.4, 0.4, 0.2], b: [0, 0, 1], keep: (q) => Math.abs(q[0]) < 0.06 && q[1] < 0.7 && q[1] > 0.57 });
    stains(T, tp.slice(0, 9), [0, 0.74, 0], rnd, { n: 9, holes: 5, r: 0.018, w: [1, 0.6, 1], base: jacket });
  }
  // two crossed bandoliers of throwing knives
  for (const sx of [1, -1]) {
    const a0 = [sx * 0.13, 0.86, 0.02], a1 = [-sx * 0.1, 0.6, 0.08];
    tp.push(S.capsule(a0, a1, 0.013).color(0x4a2a18).paint(0.003, 0.006));
    tp.push(S.capsule(add3(a0, [0, 0, -0.1]), add3(a1, [0, 0, -0.17]), 0.013).color(0x4a2a18).paint(0.003, 0.006));
    for (let i = 0; i < 4; i++) {
      const q = add3(lerp3(a0, a1, 0.2 + i * 0.18), [0, 0, 0.022]);
      T.hard.push(...orientAll(throwKnife(0.08), q, [sx * -0.15, -1, 0.1]).map((h) => h.lod(1)));
    }
  }
  // the target board slung on his back: red and white rings, a woman's outline in knife-holes, knives still stuck in it
  const bc = [0, 0.74, -0.135], board = N('board', 'torso', bc, { detail: 1 });
  const IV = rgb(PX.ivory), RR = rgb(PX.rustRed), MO = rgb(PX.bile), GR = rgb(PX.grime);
  board.hard.push(H.cyl(0.15, 0.15, 0.018, 28).rot(90, 0, 0).at(...bc).color(PX.ivory).pbr(0.8).shade((x, y, z) => {
    if (z < 0.008 && z > -0.0085) return rgb(0x4a3020);
    const r = Math.hypot(x, y), n = noise3(x * 30, y * 30, 2);
    const fig = Math.abs(x) < 0.03 * (1 - y * 2) + (y > 0.06 ? 0.012 : 0) && y < 0.1 && y > -0.11;
    let c = fig ? rgb(0xb8a888) : r > 0.135 ? rgb(PX.purp) : Math.floor(r / 0.028) % 2 ? RR : IV;
    if (n > 0.62) c = mixRgb(c, n > 0.75 ? MO : GR, 0.55);
    return c;
  }));
  for (let i = 0; i < 12; i++) { const a = (i / 11) * Math.PI * 1.6 - 0.8 * Math.PI, rr = 0.06; board.hard.push(H.sphere(0.0035, 5).at(bc[0] + Math.sin(a) * rr * 0.6, bc[1] + Math.cos(a) * rr * 1.2, bc[2] - 0.009).color(0x1a1010).lod(0)); }
  for (const [x, y] of [[0.08, 0.06], [-0.07, -0.04], [0.02, 0.11]]) board.hard.push(...orientAll(throwKnife(0.07), [bc[0] + x, bc[1] + y, bc[2] - 0.03], [0, 0.2, -1]).map((h) => h.lod(1)));
  tp.push(S.capsule([0.13, 0.86, 0.0], [-0.12, 0.62, -0.1], 0.01).color(0x4a2a18).paint(0.003, 0.004));
  // an imp lashed to the target board, grinning over his shoulder
  rideImp(N, 'boardImp', 'board', add3(bc, [0.0, 0.03, -0.05]), 0.045, rnd, { skin: PX.mauve, hat: PX.lime, hat2: PX.purp }, { hat: 'cone', arms: ['out', 'out'], horns: 2, eyes: 2, tongue: true }, 180);
  board.hard.push(...[0.06, -0.02].map((y) => H.torus(0.05, 0.004, 14, 4).rot(90, 0, 0).at(bc[0], bc[1] + y, bc[2] - 0.05).color(0x8a7a52).pbr(0.9).lod(1)));
  // the head: one great eye under the blindfold pushed up on the brow, a crooked horn, a neat moustache, a rotten grin
  const H0 = humanHead(N, 'torso', B.neck, { c: [0, 0.945, 0.008], sk, skin, cyclops: true, nose: 'straight', mouth: 'grin', rotTeeth: true, hair: { style: 'slick', col: 0x1a1210 }, moustache: 'pencil', facial: 0x1a1210, brow: 0x1a1210, eye: { iris: 0xd8c030 } });
  rotHead(H0, { horns: [{ side: -1, len: 0.08, r: 0.012, x: 0.034, y: 0.058, out: 0.4 }], tusks: 0.014, pox: 4, sores: 1, blotch: 4, drool: 0.025 }, rnd);
  H0.hd.prims.push(S.ellipsoid(0.07, 0.011, 0.075).rot(-12, 0, 0).at(...H0.L(0, 0.056, -0.012)).color(0x5a1a2a).bump(0.0006, 80, 'weave').pbr(0.85).paint(0.003, 0.005));
  for (const k of [0, 1]) H0.hd.hard.push(H.sheet(0.016, 0.07, 1, 4, (u, v) => [0, 0, (1 - v) * 0.01 + Math.sin(v * 3) * 0.005]).rot(0, 0, k ? 18 : -14).at(...H0.L(k ? 0.008 : -0.008, 0.0, -0.068)).color(0x5a1a2a).pbr(0.85).lod(1));
  // arms: the right cocked by the ear with the fan of knives, the left held out for balance
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', Sp = B.Sp(sx);
    const El = sx > 0 ? [0.22, 0.68, 0.06] : [-0.24, 0.86, -0.04], Wr = sx > 0 ? [0.26, 0.58, 0.18] : [-0.2, 1.0, 0.03];
    const g = add3(Wr, sx > 0 ? [0, -0.01, 0.03] : [0.006, 0.03, 0.006]);
    const A = humanArm(N, nm, 'torso', Sp, El, Wr, { sk, upC: clJ, foC: clJ, r: [0.032, 0.026, 0.02], axis: sx > 0 ? [1, 0, 0] : [0, 0, 1], g, open: sx > 0 });
    A.fo.prims.push(cuff(lerp3(El, Wr, 0.88), sub3(Wr, El), 0.024, 0.01, shirtC, 0.005));
    stains(A.up, A.up.prims.slice(0, 3), lerp3(Sp, El, 0.5), rnd, { n: 3, holes: 2, r: 0.014, base: jacket });
    pox(A.fo, A.fo.prims.slice(-3), Wr, rnd, { boils: 2, blotch: 2, r: 0.006 });
    if (sx < 0) {
      const kn = N('knives', 'foreR', g, { rig: 'knives', detail: 1 });
      for (let i = 0; i < 3; i++) kn.hard.push(...orientAll(throwKnife(0.12), g, norm3([0.25 * (i - 1), 1, -0.2 + 0.15 * (i - 1)])));
    }
  }
  rotCostume(B, rnd, skin, { holes: 5, hem: jacket, hemY: 0.62, legs: 0x2a1e24, cuff: 0.45 });
  return { kind: 'troupeA.knife', attack: 'shoot', nodes: finish(N.nodes) };
}

// =====================================================================================
//  POX-HEAD JUGGLER: a plump harlequin in yellow and purple diamonds with a ruff and a bald pustuled head, juggling
//  five swollen grinning pox-heads; a sack of more at his hip; bells on his pointed shoes
// =====================================================================================
// rig: torso, head, legs[2], shins[2], arms[2], forearms[2], balls[5] (each placed on the juggling loop every frame)
/** one pox-head: a bloated green head with boils, a grin and bulging eyes, about its own centre, radius r */
function poxHead(rnd, c, r, skin) {
  const prims = [], hard = [], sk = (q) => q.color(skin).bump(r * 0.03, 3.5 / r, 'noise').tint(0.3, 1.5 / r).pbr(0.4);
  prims.push(sk(S.ellipsoid(r, r * 0.95, r * 0.92).at(...c)));
  prims.push(sk(S.ellipsoid(r * 0.6, r * 0.4, r * 0.5).at(...add3(c, [0, -r * 0.45, r * 0.35])).blend(r * 0.3)));
  prims.push(S.ellipsoid(r * 0.55, r * 0.16, r * 0.3).at(...add3(c, [0, -r * 0.35, r * 0.8])).color(MAWD).cut(r * 0.06));
  for (const sx of [1, -1]) { prims.push(S.sphere(r * 0.2).at(...add3(c, [sx * r * 0.33, r * 0.2, r * 0.8])).color(0x2a1a10).cut(r * 0.06)); hard.push(glowEye(add3(c, [sx * r * 0.33, r * 0.2, r * 0.74]), r * 0.14, 0xd8d080, 0.25)); }
  for (let i = 0; i < 4; i++) { const n = rdir(rnd, [1, 1, 1], [0, 0.2, -0.2]); prims.push(S.sphere(r * 0.2).at(...add3(c, mul3(n, r * 0.95))).color(0xd0c048).pbr(0.15).blend(r * 0.1)); }
  for (let i = -2; i <= 2; i++) hard.push(H.box(r * 0.12, r * 0.12, r * 0.06, 0.001).at(...add3(c, [i * r * 0.14, -r * 0.27, r * 0.84 - Math.abs(i) * r * 0.05])).color(0xd8d0a0).lod(0));
  return { prims, hard };
}
function poxJuggler(def, o = {}) {
  plague({ det: 0.94 });
  const skin = col(o.skin, 0x8a9a5a), yel = col(o.cloth, GOLD), purp = col(o.cloth2, PURP);
  const rnd = rng(hashStr((def.id || 'juggle') + ':juggle'));
  const sk = (q) => q.color(skin).bump(0.0018, 40, 'noise').tint(0.25, 10).pbr(0.5);
  const clY = rotClothF(yel, 0.85), clP = rotClothF(purp, 0.85);
  const N = rigOf();
  const B = humanBody(N, {
    s: 0.97, w: 1.1, hip: 1.18, chest: 1.0, belly: 1.0, sk, legC: (sx) => (sx > 0 ? clY : clP), foot: { kind: 'boot', len: 0.14, w: 0.034 }, footC: (sx) => (sx > 0 ? clP : clY),
    torsoC: (r) => (r === 'neck' ? sk : clY), thigh: 1.15, calf: 1.05, detail: { torso: 0.64, leg: 0.66 },
  });
  const tp = B.torso.prims, T = B.torso;
  // purple diamonds across the yellow, front and back
  for (let i = -3; i <= 3; i++) for (let j = 0; j < 6; j++) {
    if ((i + j) % 2) continue;
    tp.push(S.box(0.05, 0.05, 0.6, 0.002).rot(0, 0, 45).at(i * 0.05, 0.52 + j * 0.065, 0).color(purp).paint(0.002));
  }
  for (const [k, lg] of B.legs.entries()) for (const part of [lg.up, lg.lo]) {
    const top = part === lg.up ? lg.J : lg.K, bot = part === lg.up ? lg.K : lg.A;
    for (let j = 0; j < 3; j++) part.prims.push(S.box(0.045, 0.045, 0.4, 0.002).rot(0, 0, 45).at(...lerp3(top, bot, 0.2 + j * 0.3)).color(k ? yel : purp).paint(0.002));
  }
  // pointed shoes curled up at the toes, a bell on each tip
  for (const [k, lg] of B.legs.entries()) {
    const toe = [lg.F[0], 0.02, lg.F[2] + 0.1];
    lg.lo.hard.push(H.tube([add3(toe, [0, 0, -0.03]), toe, add3(toe, [0, 0.025, 0.03]), add3(toe, [0, 0.05, 0.02])], [0.016, 0.012, 0.007, 0.003], 12, 7).color(k ? yel : purp).pbr(0.8));
    lg.lo.hard.push(...bell(add3(toe, [0, 0.05, 0.02]), 0.011, BRASS, false));
  }
  // the ruff, a ring of starched pleats
  const nk = [0, 0.86, 0.0];
  ruff(T, nk, 0.065, [PX.ivory, mix(PX.ivory, PX.grime, 0.35), PX.lime, PX.ivory]);
  // the split gut: a gash under the diamonds, coils of gut sliding out; grime and moth-holes all over the motley
  {
    const sf = surfaceOf(tp.slice(0, 9)), [qw, nw] = sf([0, 0.6, 0.02], [0.1, -0.15, 1]);
    bellyWound(T, qw, nw, 0.05, rnd, { coils: 3 });
    stains(T, tp.slice(0, 9), [0, 0.68, 0], rnd, { n: 12, holes: 8, r: 0.02, base: yel });
    flyCloud(N, 'torso', add3(qw, [0, 0.05, 0.08]), 0.16, 8, rnd, 0.007, 0.3);
  }
  // the sack at his right hip, pox-heads bulging in it
  tp.push(S.ellipsoid(0.065, 0.08, 0.06).rot(0, 0, 10).at(-0.16, 0.5, 0.02).color(0x8a7a52).bump(0.002, 50, 'weave').pbr(0.95).blend(0.01));
  T.hard.push(...poxHead(rnd, [-0.16, 0.6, 0.03], 0.038, 0x8aa04a).hard);
  tp.push(...poxHead(rnd, [-0.16, 0.6, 0.03], 0.038, 0x8aa04a).prims.map((q) => q.blend(0.008)));
  tp.push(S.capsule([-0.1, 0.62, 0.08], [-0.16, 0.56, 0.06], 0.006).color(0x5a4a30).blend(0.004));
  // the head: bald and pustuled, a broad grin
  const H0 = humanHead(N, 'torso', B.neck, { c: [0, 0.92, 0.012], s: 1.02, wide: 1.08, detail: 1.1, sk, skin, nose: 'bulb', noseC: 0x9a4a3a, mouth: 'grin', rotTeeth: true, hair: { style: 'bald' }, eye: { iris: 0xd8c030 }, eye2: { iris: 0xd8c030, big: 1.3 } });
  for (let i = 0; i < 5; i++) { const n = rdir(rnd, [1, 0.6, 1], [0, 0.6, -0.1]); boil(H0.hd, add3([0, 0.935, 0.004], mul3(n, 0.058)), n, 0.006 + rnd() * 0.004); }
  jesterHood(H0, purp, yel, { trim: PX.lime });
  rotHead(H0, { horns: [{ side: 1, len: 0.05, r: 0.01, x: 0.024, y: 0.06, z: 0.03, out: 0.3 }], tongue: 1, sores: 2, blotch: 4, bags: true }, rnd);
  // arms forward, palms up, ready to catch
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', Sp = B.Sp(sx);
    const El = [sx * 0.2, 0.66, 0.08], Wr = [sx * 0.17, 0.66, 0.24];
    const A = humanArm(N, nm, 'torso', Sp, El, Wr, { sk, upC: sx > 0 ? clP : clY, foC: sx > 0 ? clY : clP, r: [0.036, 0.029, 0.022], open: true, curl: 0.6, g: add3(Wr, [0, 0.0, 0.03]) });
    stains(A.up, A.up.prims.slice(0, 3), lerp3(Sp, El, 0.5), rnd, { n: 3, holes: 2, r: 0.014, base: sx > 0 ? purp : yel });
    pox(A.fo, A.fo.prims.slice(-3), Wr, rnd, { boils: 2, r: 0.006 });
  }
  // five pox-heads on the juggling loop (the animator places them)
  for (let i = 0; i < 5; i++) {
    const c = [0, 0.98, 0.26], b = N(`ball${i}`, 'torso', c, { rig: 'balls', detail: 0.55, minRes: 14 });
    const ph = poxHead(rnd, c, 0.036 + rnd() * 0.008, mix(0x8aa04a, 0xa0a050, rnd()));
    b.prims.push(...ph.prims); b.hard.push(...ph.hard);
  }
  rotCostume(B, rnd, skin, { holes: 6, hem: yel, hemY: 0.52, legs: purp, cuff: 0.6 });
  return { kind: 'troupeA.juggle', attack: 'shoot', nodes: finish(N.nodes) };
}

// =====================================================================================
//  TIGHTROPE WALKER: slight and long-limbed, white leotard piped in red, a frilled skirt over tights, soft slippers,
//  hair in a bun with a red feather; a long pole across the shoulders, brass-weighted and sharpened at the ends
// =====================================================================================
// rig: torso, head, legs[2], shins[2], arms[2], forearms[2], pole
function tightropeWalker(def, o = {}) {
  plague({ knee: 0, spine: 30, gut: 0.3, ribs: true, limb: 0.72, det: 0.95 });
  const skin = col(o.skin, PX.mauve), suit = col(o.cloth, PX.ivory), pipe = col(o.cloth2, PX.rustRed);
  const rnd = rng(hashStr((def.id || 'rope') + ':rope'));
  const sk = skinF(skin), clW = rotClothF(suit, 0.75, 0.0007), tights = rotClothF(mix(suit, skin, 0.45), 0.6, 0.0005);
  const N = rigOf();
  const B = humanBody(N, {
    s: 1.04, w: 0.82, chest: 0.85, sk, legC: () => tights, foot: { kind: 'boot', len: 0.105, w: 0.028 }, footC: () => clothF(pipe, 0.7),
    torsoC: (r) => (r === 'neck' ? sk : clW), thigh: 0.88, calf: 0.9,
  });
  const tp = B.torso.prims, T = B.torso, Y = 1.04;
  // red piping down the sides and round the neckline; a scooped back
  for (const sx of [1, -1]) tp.push(band([sx * 0.105, 0.82 * Y, 0], [sx * 0.11, 0.55 * Y, 0.0], 0.004, pipe, 0.002));
  tp.push(S.torus(0.06, 0.005).rot(80, 0, 0).at(0, 0.86 * Y, 0.012).color(pipe).paint(0.003, 0.002));
  tp.push(S.ellipsoid(0.07, 0.07, 0.05).at(0, 0.8 * Y, -0.07).color(skin).paint(0.004));
  // faded rust stripes on the stained leotard, the starved ribs showing at the bare back, sores and grime
  for (let i = -2; i <= 2; i++) tp.push(S.box(0.016, 0.3 * Y, 0.6, 0.002).rot(0, 0, 18).at(i * 0.05, 0.7 * Y, 0).color(mix(pipe, suit, 0.3)).paint(0.002));
  for (let i = 0; i < 4; i++) tp.push(S.capsule([-0.06, (0.83 - i * 0.025) * Y, -0.085], [0.06, (0.83 - i * 0.025) * Y, -0.085], 0.004).color(tone(skin, 0, 0, -0.14)).paint(0.004, -0.002));
  stains(B.torso, tp.slice(0, 9), [0, 0.7 * Y, 0], rnd, { n: 10, holes: 6, r: 0.016, base: suit });
  pox(B.torso, tp.slice(0, 9), [0, 0.86 * Y, 0], rnd, { boils: 3, sores: 2, blotch: 4, r: 0.007, b: [0, 0.4, 0], keep: (q) => q[1] > 0.83 * Y });
  for (const lg of B.legs) { pox(lg.up, lg.up.prims.slice(0, 3), lerp3(lg.J, lg.K, 0.5), rnd, { sores: 2, blotch: 3, boils: 1, r: 0.008 }); pox(lg.lo, lg.lo.prims.slice(0, 3), lerp3(lg.K, lg.A, 0.4), rnd, { sores: 1, blotch: 2, boils: 1, r: 0.007 }); }
  // the frilled skirt: two tiers of ruffles round the hips
  for (const [k, y, R] of [[0, 0.52, 0.15], [1, 0.48, 0.17]]) {
    const prof = [[0.11, 0.06], [R * 0.85, 0.02], [R, -0.03], [R * 1.02, -0.034], [R * 0.85, 0.0]];
    const G = rgb(PX.grime), M = rgb(PX.bile);
    T.hard.push(H.lathe(prof, 40).at(0, y * Y, -0.004).color(suit).pbr(0.85).shade((x, yy, z) => { const n = noise3(x * 40, yy * 40 + k * 7, z * 40); const c = yy < -0.025 ? rgb(pipe) : rgb(suit); return n > 0.6 ? mixRgb(c, n > 0.72 ? M : G, 0.5) : c; })
      .scale(1, 1, 0.85));
    void k;
  }
  // slippers tied with ribbons
  for (const lg of B.legs) lg.lo.prims.push(cuff(lerp3(lg.K, lg.A, 0.9), sub3(lg.K, lg.A), 0.03, 0.005, pipe, 0.003));
  // the head: a tight bun with a red feather, a narrow face
  const H0 = humanHead(N, 'torso', B.neck, { c: [0, 0.94 * Y + 0.002, 0.008], s: 0.96, wide: 0.92, sk, skin, nose: 'long', mouth: 'grin', rotTeeth: true, hair: { style: 'bun', col: 0x3a2a1a }, eye: { iris: 0xc8b030 }, eye2: { iris: 0x8a3a3a }, brow: 0x3a2014 });
  rotHead(H0, { horns: [{ side: 1, len: 0.06, r: 0.009, out: 0.5 }, { side: -1, len: 0.055, r: 0.009, out: 0.5 }], pox: 3, sores: 2, blotch: 4, bags: true, tongue: 0.8 }, rnd);
  const fb = H0.L(0.0, 0.05, -0.05);
  H0.hd.hard.push(H.tube([fb, add3(fb, [0.02, 0.05, -0.02]), add3(fb, [0.04, 0.11, -0.05]), add3(fb, [0.03, 0.15, -0.09])], [0.003, 0.012, 0.01, 0.002], 14, 6).scale(1, 1, 1).color(pipe).pbr(0.9));
  // arms out wide, hands on the pole across the shoulders
  const grips = [];
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', Sp = B.Sp(sx);
    const El = [sx * 0.28, 0.82 * Y, -0.02], Wr = [sx * 0.4, 0.86 * Y, -0.03];
    const A = humanArm(N, nm, 'torso', Sp, El, Wr, { sk, r: [0.024, 0.02, 0.016], handR: 0.019, axis: [1, 0, 0], g: [sx * 0.43, 0.87 * Y, -0.03] });
    pox(A.up, A.up.prims.slice(0, 3), lerp3(Sp, El, 0.5), rnd, { boils: 2, sores: 1, blotch: 2, r: 0.007 });
    pox(A.fo, A.fo.prims.slice(0, 3), lerp3(El, Wr, 0.5), rnd, { boils: 1, sores: 1, blotch: 2, r: 0.006 });
    grips.push(A.g);
  }
  const pc = [0, 0.885 * Y, -0.035], pole = N('pole', 'torso', pc, { rig: 'pole', detail: 1 });
  pole.hard.push(rod([-0.78, pc[1], pc[2]], [0.78, pc[1], pc[2]], 0.011, 0.011, 8).color(0x6a5034).pbr(0.85).shade((x, y, z) => (Math.abs(x) % 0.2 < 0.012 ? rgb(pipe) : noise3(x * 40, y * 40, z * 40) > 0.62 ? rgb(0x4a5a2a) : null)));
  const rb = rusty(0x7a6a32, 60, 0.6);
  for (const e of [-1, 1]) {
    pole.hard.push(H.sphere(0.04, 14).at(e * 0.72, pc[1], pc[2]).color(0x7a6a32).pbr(0.6, 0.6).shade(rb).lod(1), H.sphere(0.04, 7).at(e * 0.72, pc[1], pc[2]).color(0x6a4a2a).pbr(0.6, 0.6).from(2));
    pole.hard.push(H.cone(0.012, 0.09, 8).rot(0, 0, -e * 90).at(e * 0.8, pc[1], pc[2]).color(0x8a8478).pbr(0.55, 0.6).shade(rusty(0x8a8478, 90, 0.5)));
    pole.hard.push(...drip([e * 0.72, pc[1] - 0.04, pc[2]], 0.04, PX.slime, 0.004));
  }
  rotCostume(B, rnd, skin, { holes: 4, legHoles: 2 });
  return { kind: 'troupeA.rope', attack: 'thrust', nodes: finish(N.nodes) };
}

// =====================================================================================
//  UNICYCLE HARRIER: a clown pedalling a tall unicycle, striped stockings, a short tailcoat, a tiny feathered bowler,
//  white face paint with a red grin; a long jousting stick tipped with a spiked iron ball, a bugle on a cord
// =====================================================================================
// rig: torso (tilted forward into the charge), head, legs[2], shins[2], arms[2], forearms[2], weapon (the stick),
//      wheels[1], cranks[1], horn
function unicyclist(def, o = {}) {
  plague({ knee: 0, spine: 32 });
  const skin = col(o.skin, PX.mauve), coat = col(o.cloth, 0x6a2a6e), gold = col(o.cloth2, PX.mustardC), wheelC = col(o.wheel, 0x5a3a2a);
  const rnd = rng(hashStr((def.id || 'uni') + ':uni'));
  const sk = skinF(skin), clC = rotClothF(coat, 0.8), clK = rotClothF(0x2a2026, 0.85);
  const N = rigOf();
  const WR = 0.27, hub = [0, WR, 0], seatY = 0.74;
  const crank = 0.075, LIFT = 0.24;   // the body is authored standing, then lifted onto the saddle
  const B = humanBody(N, {
    s: 1.0, w: 0.95, chest: 0.95, belly: 0.9, sk, foot: { kind: 'boot', len: 0.15, w: 0.038 }, footC: () => leatherF(0x2a1410),
    legs: (sx) => [[sx * 0.08, seatY + 0.02, -0.01], [sx * 0.11, seatY - 0.16, 0.15], [sx * 0.1, hub[1] + (sx > 0 ? crank : -crank) + 0.06, sx > 0 ? 0.02 : -0.02], [sx * 0.1, hub[1] + (sx > 0 ? crank : -crank) - 0.0, sx > 0 ? 0.0 : -0.04]].map((q) => [q[0], q[1] - LIFT, q[2]]),
    legC: (sx, part) => (part === 'up' ? clK : (q) => q.color(gold).bump(0.0006, 70, 'weave').pbr(0.7)),
    torsoC: (r) => (r === 'neck' ? sk : r === 'pelvis' ? clK : clC),
  });
  const tp = B.torso.prims, T = B.torso;
  // the striped stockings: red rings on gold
  for (const lg of B.legs) for (let k = 0; k < 6; k++) lg.lo.prims.push(cuff(lerp3(lg.K, lg.A, 0.08 + k * 0.16), sub3(lg.K, lg.A), 0.04, 0.012, coat, 0.001));
  // the tailcoat: lapels, brass buttons, two tails behind
  for (const sx of [1, -1]) tp.push(band([sx * 0.03, 0.85, 0.08], [sx * 0.08, 0.66, 0.1], 0.01, gold, 0.003));
  for (let i = 0; i < 3; i++) T.hard.push(H.sphere(0.009, 7).at(0.0, 0.78 - i * 0.05, 0.1).color(BRASS).pbr(0.3, 0.85).lod(1));
  for (const sx of [1, -1]) T.hard.push(H.sheet(0.07, 0.24, 2, 5, (u, v) => [0, 0, -(1 - v) * 0.06]).at(sx * 0.045, 0.5, -0.1).color(coat).pbr(0.85).shade((x, y, z) => (y < -0.1 ? rgb(gold) : noise3(x * 50, y * 50, z * 50) > 0.64 ? rgb(PX.grime) : null)));
  // the coat strains open over a bloated, split belly
  {
    const sf = surfaceOf(tp.slice(0, 9)), [qw, nw] = sf([0, 0.62, 0.02], [0, -0.15, 1]);
    tp.push(S.ellipsoid(0.07, 0.09, 0.08).at(...qw).color(skin).paint(0.01));
    bellyWound(T, add3(qw, [0, 0.01, 0]), nw, 0.038, rnd, { coils: 2 });
    pox(T, tp.slice(0, 9), qw, rnd, { boils: 4, blotch: 3, r: 0.008, w: [0.5, 0.5, 0.2], b: [0, 0, 1], keep: (q) => Math.abs(q[0]) < 0.07 });
    stains(T, tp.slice(0, 9), [0, 0.74, 0], rnd, { n: 9, holes: 5, r: 0.018, base: coat });
  }
  // the bugle on its cord
  const hn = N('horn', 'torso', [0.1, 0.62, 0.06], { rig: 'horn', detail: 1 });
  hn.hard.push(H.tube([[0.09, 0.84, 0.07], [0.13, 0.72, 0.08], [0.12, 0.62, 0.08]], 0.002, 10, 3).color(0x3a2a1a).lod(1));
  hn.hard.push(H.tube([[0.1, 0.6, 0.09], [0.15, 0.56, 0.08], [0.16, 0.5, 0.06], [0.12, 0.47, 0.07]], 0.006, 12, 6).color(BRASS).pbr(0.3, 0.85));
  hn.hard.push(H.lathe([[0.004, 0], [0.008, 0.02], [0.022, 0.05], [0.026, 0.056]], 12).rot(0, 0, 120).at(0.12, 0.47, 0.07).color(BRASS).pbr(0.3, 0.85));
  // the head: white face, red painted grin, a tiny bowler with a feather
  const H0 = humanHead(N, 'torso', B.neck, { c: [0, 0.945, 0.008], sk, skin, nose: 'bulb', noseC: 0xa83a3a, mouth: 'grin', rotTeeth: true, hair: { style: 'curly', col: 0x7a9a32 }, paint: { base: 0xd8ccb0, grin: true, col: PX.rustRed, eyes: 0x3a1a4a }, eye: { iris: 0xd8c030 }, eye2: { iris: 0xc8ccc0, pupilR: 0.06 } });
  rotHead(H0, { horns: [{ side: -1, len: 0.11, r: 0.012, x: 0.03, y: 0.055, out: 0.35, curl: [-0.5, -0.1, -0.6] }], pox: 3, sores: 1, blotch: 3, tongue: 0.9 }, rnd);
  flyCloud(N, 'torso', [0, 0.66, 0.15], 0.17, 8, rnd, 0.007, 0.25);
  const bt = H0.L(0.01, 0.06, -0.004);
  H0.hd.hard.push(H.lathe([[0.001, 0.05], [0.026, 0.048], [0.034, 0.03], [0.036, 0.008], [0.05, 0.004], [0.052, 0.0], [0.034, 0.0], [0.001, 0.0]], 16).rot(-8, 0, 10).at(...bt).color(0x1a1a1a).pbr(0.6));
  H0.hd.hard.push(H.cyl(0.0362, 0.0365, 0.01, 16, true).rot(-8, 0, 10).at(...add3(bt, [0, 0.008, 0])).color(coat).pbr(0.6));
  H0.hd.hard.push(H.tube([add3(bt, [-0.03, 0.01, -0.01]), add3(bt, [-0.045, 0.05, -0.03]), add3(bt, [-0.04, 0.09, -0.06])], [0.004, 0.008, 0.002], 10, 5).color(0x2a8a4a).pbr(0.9));
  // arms: the right couches the jousting stick under the arm, the left grips the saddle's front handle
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', Sp = B.Sp(sx);
    const El = sx > 0 ? [0.19, 0.67, 0.07] : [-0.2, 0.66, 0.02], Wr = sx > 0 ? [0.08, seatY - 0.02 - LIFT, 0.17] : [-0.17, 0.62, 0.16];
    const g = sx > 0 ? add3(Wr, [-0.01, -0.01, 0.025]) : add3(Wr, [0, 0, 0.03]);
    const A = humanArm(N, nm, 'torso', Sp, El, Wr, { sk, upC: clC, foC: clC, r: [0.032, 0.026, 0.02], axis: sx > 0 ? [1, 0, 0] : [0, 0.05, 1], g });
    A.fo.prims.push(cuff(lerp3(El, Wr, 0.88), sub3(Wr, El), 0.024, 0.01, gold, 0.005));
    if (sx < 0) {
      const w0 = N('weapon', 'foreR', g, { rig: 'weapon', detail: 1 }), d = [0.05, 0.2, 1], tip = add3(g, mul3(norm3(d), 0.95)), butt = add3(g, mul3(norm3(d), -0.3));
      w0.hard.push(rod(butt, tip, 0.012, 0.01, 8).color(0xd8c8a0).pbr(0.6).shade((x, y, z) => (Math.sin((z + y) * 70) > 0 ? rgb(coat) : null)));
      w0.hard.push(H.sphere(0.04, 14).at(...tip).color(0x5a3a26).pbr(0.75, 0.45).shade(rusty(0x3a3430, 50, 0.65)).lod(1), H.sphere(0.04, 7).at(...tip).color(0x5a3a26).pbr(0.75, 0.45).from(2));
      for (let i = 0; i < 10; i++) { const n = rdir(rng(i + 7)); w0.hard.push(spike(add3(tip, mul3(n, 0.035)), n, 0.03, 0.009, 0x6a4428, [0, 1, 0], 0).lod(1)); }
      w0.hard.push(orient(H.cone(0.05, 0.06, 12, true), add3(g, mul3(norm3(d), 0.04)), norm3(d)).color(gold).pbr(0.35, 0.8));
    }
  }
  B.torso.rot = [12, 0, 0];
  liftNodes(N.nodes, LIFT, ['root']);
  // the unicycle: a spoked wheel with a brass hub on the root, the fork and the saddle under him
  const R0 = N('cycle', 'root', [0, seatY, 0], { detail: 1 });
  R0.hard.push(H.box(0.07, 0.025, 0.14, 0.012).at(0, seatY - 0.01, -0.005).color(0x2a1a12).pbr(0.6));
  for (const sx of [1, -1]) R0.hard.push(rod([sx * 0.03, hub[1], 0], [sx * 0.02, seatY - 0.03, 0], 0.008, 0.008, 7).color(coat).pbr(0.4, 0.5));
  R0.hard.push(H.box(0.06, 0.02, 0.02, 0.004).at(0, seatY - 0.03, 0).color(coat).pbr(0.4, 0.5));
  const wh = N('wheel', 'root', hub, { rig: 'wheels', detail: 1 });
  wh.hard.push(H.torus(WR - 0.015, 0.016, 36, 8).rot(0, 90, 0).at(...hub).color(0x1a1614).pbr(0.85));
  wh.hard.push(H.torus(WR - 0.032, 0.007, 36, 5).rot(0, 90, 0).at(...hub).color(wheelC).pbr(0.7, 0.4).shade(rusty(wheelC, 40, 0.6)).lod(1));
  for (let i = 0; i < 12; i++) { if (i === 4 || i === 9) continue; const a = (i / 12) * Math.PI * 2; wh.hard.push(rod(add3(hub, [0, Math.cos(a) * 0.03, Math.sin(a) * 0.03]), add3(hub, [0, Math.cos(a) * (WR - 0.03), Math.sin(a) * (WR - 0.03)]), 0.0025, 0.0025, 4).color(0x6a4a30).pbr(0.6, 0.5).lod(1)); }
  wh.hard.push(H.cyl(0.03, 0.03, 0.07, 12).rot(0, 0, 90).at(...hub).color(0x6a5a2a).pbr(0.6, 0.6).shade(rusty(0x7a6a32, 80, 0.55)));
  const ck = N('crank', 'root', hub, { rig: 'cranks', detail: 1 });
  for (const sx of [1, -1]) {
    const pe = add3(hub, [sx * 0.09, sx * crank, 0]);
    ck.hard.push(rod(add3(hub, [sx * 0.045, 0, 0]), add3(pe, [-sx * 0.012, 0, 0]), 0.007, 0.007, 6).color(0x3a3634).pbr(0.4, 0.7));
    ck.hard.push(H.box(0.03, 0.01, 0.05, 0.003).at(...pe).color(0x2a2624).pbr(0.5, 0.5));
  }
  rotCostume(B, rnd, skin, { holes: 4, hem: coat, hemY: 0.55 });
  return { kind: 'troupeA.uni', attack: 'thrust', nodes: finish(N.nodes) };
}

// =====================================================================================
//  THE TWO-HEADED TATTOOED MARVEL: the troupe's star and its one woman, tall, strong and composed. Two heads on broad
//  shoulders (the left with a full, groomed dark beard and a calm stare; the right clean-shaven, kohl-eyed, her dark
//  hair pinned up with a tortoiseshell comb), six arms, and skin inked from neck to wrist with carnival and plague
//  tattoos. A teal-and-gold brocade bodice, a full high-waisted skirt split for movement, a belt of knife sheaths,
//  laced boots. A weapon in every hand: two throwing knives, a steel-ribbed parasol, a bullwhip, a cutlass, a bladed fan.
// =====================================================================================
// rig: torso, heads[2] (left, right), legs[2], shins[2], arms[6], forearms[6] (upper L, upper R, middle L, middle R,
//      lower L, lower R), weapon (the cutlass), whip[5] (the bullwhip's lash), parasol, fan
/** ink a limb or torso with tattoo motifs: wheels, dice, roses, serpents, skulls, flies and pox-blossoms */
function tattoo(node, surfPrims, rnd, axisA, axisB, n, ink, ink2, opt = {}) {
  const surf = surfaceOf(surfPrims), ax = norm3(sub3(axisB, axisA));
  let side = norm3([ax[1] * 0 - ax[2] * 1, ax[2] * 0 - ax[0] * 0, ax[0] * 1 - ax[1] * 0]);
  if (len3(side) < 0.1) side = [1, 0, 0];
  const up = norm3([ax[1] * side[2] - ax[2] * side[1], ax[2] * side[0] - ax[0] * side[2], ax[0] * side[1] - ax[1] * side[0]]);
  const at = (t, a) => surf(lerp3(axisA, axisB, t), add3(mul3(side, Math.cos(a)), mul3(up, Math.sin(a))));
  const P = node.prims, dot = (q, r, c) => P.push(S.sphere(r).at(...q).color(c).paint(r * 0.25));
  const kinds = opt.kinds ?? ['wheel', 'dice', 'rose', 'skull', 'fly', 'pox', 'pox', 'fly', 'skull'];
  for (let i = 0; i < n; i++) {
    const t = (opt.t0 ?? 0.1) + ((opt.t1 ?? 0.9) - (opt.t0 ?? 0.1)) * ((i + rnd() * 0.6) / n), a = rnd() * Math.PI * 2;
    const [q, nn] = at(t, a), kind = kinds[Math.floor(rnd() * kinds.length)], r = (opt.size ?? 0.012) * (0.8 + rnd() * 0.4);
    if (kind === 'wheel') {
      P.push(orient(S.torus(r, r * 0.16), q, nn).color(ink).paint(r * 0.08));
      for (let k = 0; k < 3; k++) { const d = norm3(add3(mul3(ax, Math.cos(k * 1.05)), mul3(norm3([nn[1] * ax[2] - nn[2] * ax[1], nn[2] * ax[0] - nn[0] * ax[2], nn[0] * ax[1] - nn[1] * ax[0]]), Math.sin(k * 1.05)))); P.push(S.capsule(add3(q, mul3(d, -r)), add3(q, mul3(d, r)), r * 0.1).color(ink).paint(r * 0.06)); }
      dot(q, r * 0.25, ink2);
    } else if (kind === 'dice') {
      P.push(orient(S.box(r * 1.5, r * 0.6, r * 1.5, r * 0.15), q, nn).color(ink).paint(r * 0.1));
      P.push(orient(S.box(r * 1.15, r * 0.7, r * 1.15, r * 0.1), q, nn).color(0xd8c8b0).paint(r * 0.06));
      for (const [u, v] of [[-0.35, -0.35], [0.35, 0.35], [0, 0]]) dot(add3(q, add3(mul3(ax, u * r), mul3(side, v * r))), r * 0.14, ink2);
    } else if (kind === 'rose') {
      dot(q, r * 0.7, ink2); dot(add3(q, mul3(ax, r * 0.3)), r * 0.32, tone(ink2, 0, 0, -0.12));
      for (const s of [1, -1]) P.push(S.ellipsoid(r * 0.5, r * 0.2, r * 0.25).at(...add3(q, mul3(ax, -r * 0.9 * s))).color(0x2a5a3a).paint(r * 0.08));
    } else if (kind === 'skull') {
      dot(q, r * 0.75, ink); dot(q, r * 0.6, 0xd8c8b0);
      for (const s of [1, -1]) dot(add3(add3(q, mul3(side, s * r * 0.25)), mul3(ax, r * 0.1)), r * 0.18, ink);
      dot(add3(q, mul3(ax, -r * 0.35)), r * 0.12, ink);
    } else if (kind === 'fly') {
      dot(q, r * 0.25, ink);
      for (const s of [1, -1]) P.push(S.ellipsoid(r * 0.45, r * 0.2, r * 0.2).at(...add3(q, mul3(side, s * r * 0.35))).color(ink).paint(r * 0.06));
    } else {
      for (let k = 0; k < 5; k++) { const ang = (k / 5) * Math.PI * 2; dot(add3(q, add3(mul3(ax, Math.cos(ang) * r * 0.5), mul3(side, Math.sin(ang) * r * 0.5))), r * 0.28, ink2); }
      dot(q, r * 0.22, 0xb8a840);
    }
  }
  // a serpent winding round the limb
  if (opt.serpent) {
    let prev = null;
    for (let k = 0; k <= 14; k++) {
      const t = 0.12 + 0.76 * (k / 14), [q] = at(t, k * 0.75 + (opt.serpentA ?? 0));
      if (prev) P.push(S.capsule(prev, q, 0.0042 * (1 - k / 22)).color(k % 2 ? ink : tone(ink, 0, 0.1, 0.08)).paint(0.0022));
      prev = q;
    }
    dot(prev, 0.0065, ink2);
  }
}
/** a steel-ribbed parasol, half open: built along +Y from the grip at the origin */
function parasolGeo(cloth, trim) {
  const out = [], L = 0.5, top = L, R = 0.2, h = 0.13, n = 8;
  out.push(H.cyl(0.006, 0.006, L + 0.08, 7).at(0, L / 2, 0).color(0x2a2420).pbr(0.4, 0.6));
  out.push(H.tube([[0, -0.02, 0], [0, -0.06, 0], [0.02, -0.08, 0], [0.035, -0.06, 0]], 0.007, 10, 5).color(0x3a2418).pbr(0.6));
  const g = new THREE.ConeGeometry(R, h, n * 2, 2, true);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), r = Math.hypot(x, z), dip = Math.abs(Math.sin(a * n / 2 * 2)) * 0.012 * (r / R); p.setY(i, p.getY(i) - dip); }
  g.computeVertexNormals();
  out.push(H.geo(g).at(0, top - h / 2, 0).color(cloth).pbr(0.85).shade((x, y, z) => { const a = Math.atan2(z, x), r = Math.hypot(x, z), nn = noise3(x * 30, y * 30, z * 30); if (nn > 0.66) return rgb(nn > 0.76 ? 0x1a120c : PX.grime); return r > R * 0.88 ? rgb(trim) : Math.sin(a * n) > 0.6 ? rgb(tone(cloth, 0, 0, 0.1)) : null; }));
  for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2; out.push(H.tube([[0, top, 0], [Math.cos(a) * R * 0.55, top - h * 0.52, Math.sin(a) * R * 0.55], [Math.cos(a) * R * 1.02, top - h * 1.02, Math.sin(a) * R * 1.02]], 0.0028, 6, 4).color(0x9a9ea2).pbr(0.3, 0.85).lod(1)); }
  out.push(H.cone(0.008, 0.05, 6).at(0, top + 0.03, 0).color(0xb8bcc0).pbr(0.25, 0.9));
  return out;
}
/** a folding fan with bladed ribs, open: built in the XY plane, pivot at the origin, opening upward */
function fanGeo(cloth, trim) {
  const out = [], n = 9, R = 0.15, a0 = -70, a1 = 70;
  const g = new THREE.RingGeometry(0.012, R, 18, 5, (90 + a0) * DEG, (a1 - a0) * DEG);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getY(i), p.getX(i)), r = Math.hypot(p.getX(i), p.getY(i)); p.setZ(i, Math.sin(a * 18) * 0.004 * (r / R)); }
  g.computeVertexNormals();
  out.push(H.geo(g).color(cloth).pbr(0.7).shade((x, y) => { const r = Math.hypot(x, y); return r > R * 0.92 ? rgb(0xc8ccd0) : r < R * 0.35 ? rgb(0x2a1a12) : Math.sin(Math.atan2(y, x) * 9) > 0.7 ? rgb(trim) : null; }));
  for (let k = 0; k < n; k++) { const a = (90 + a0 + (k / (n - 1)) * (a1 - a0)) * DEG; out.push(H.box(0.004, R * 1.05, 0.003, 0.001).at(0, R * 0.52, 0).rot(0, 0, a / DEG - 90).color(0xb8bcc0).pbr(0.25, 0.9).lod(0)); }
  out.push(H.cyl(0.007, 0.007, 0.01, 8).rot(90, 0, 0).color(trim).pbr(0.3, 0.9));
  return out;
}
function twoHeadedMarvel(def, o = {}) {
  plague({ spine: 24, curve: true, y0: 0.62 * 1.12, y1: 0.84 * 1.12, headUp: 0.62, gut: 0.5, hump: 0.9, head: 1.2, knee: 10, back: 0.02, limb: 0.9, det: 0.85, detRig: { heads: 0.72, torso: 0.8, arms: 1.15, forearms: 1.1 } });
  const skin = col(o.skin, PX.corpse), ink = col(o.ink, 0x2a4a6a), ink2 = col(o.ink2, 0x8a2a2a), teal = col(o.cloth, 0x1f4a4a), gold = col(o.cloth2, PX.ochre);
  const rnd = rng(hashStr((def.id || 'marvel') + ':marvel'));
  const sk = skinF(skin), clT = (q) => q.color(teal).bump(0.0012, 60, 'weave').tint(0.24, 16).pbr(0.7), boot = leatherF(0x2a1a12);
  const rustBl = (list) => { list[0].shade(rusty(0x8a8478, 70, 0.45)).pbr(0.6, 0.55); return list; };
  const N = rigOf(), Y = 1.12;
  const B = humanBody(N, {
    s: Y, w: 1.08, hip: 1.05, chest: 1.08, neckless: true, sk, legC: (sx, part) => (part === 'lo' ? boot : clothF(0x2a2420, 0.7)), foot: { kind: 'boot', len: 0.11, w: 0.033 }, footC: () => boot,
    torsoC: (r) => (r === 'neck' || r === 'shoulder' ? sk : clT), detail: { torso: 0.76, leg: 0.56 }, thigh: 0.95,
  });
  const tp = B.torso.prims, T = B.torso;
  // a woman's figure under the bodice: the bust, a drawn-in waist
  for (const sx of [1, -1]) tp.push(clT(S.ellipsoid(0.058, 0.05, 0.05).at(sx * 0.055, 0.795 * Y, 0.065).blend(0.03)));
  // the bodice stops under the collarbones: the upper chest and the shoulders are bare and inked
  tp.push(S.ellipsoid(0.2, 0.06, 0.2).at(0, 0.875 * Y, 0.0).color(skin).paint(0.006));
  for (const sx of [1, -1]) tp.push(S.ellipsoid(0.07, 0.1, 0.1).at(sx * 0.17, 0.8 * Y, 0.0).color(skin).paint(0.006));
  // gold piping, a laced front, brocade sprigs over the teal
  tp.push(S.cyl(0.2, 0.006).at(0, 0.835 * Y, 0.0).color(gold).paint(0.002, 0.003));
  for (let i = 0; i < 6; i++) { const y = (0.82 - i * 0.03) * Y; tp.push(band([-0.018, y, 0.1], [0.018, y - 0.018, 0.1], 0.0025, gold, 0.003), band([0.018, y, 0.1], [-0.018, y - 0.018, 0.1], 0.0025, gold, 0.003)); }
  const surfT = surfaceOf(tp.slice());
  for (let i = 0; i < 46; i++) {
    const [q, nn] = surfT([0, 0.74 * Y, 0], rdir(rnd, [1, 0.55, 1], [0, 0, 0]));
    if (q[1] > 0.83 * Y || q[1] < 0.64 * Y || (Math.abs(q[0]) < 0.03 && q[2] > 0)) continue;
    tp.push(S.sphere(0.006).at(...q).color(gold).pbr(0.35, 0.6).paint(0.002, 0.0015));
    for (const s2 of [1, -1]) tp.push(S.ellipsoid(0.007, 0.0025, 0.004).rot(0, 0, s2 * 40).at(...add3(q, [s2 * 0.007, 0.004, 0])).color(gold).pbr(0.35, 0.6).paint(0.0015, 0.001));
    void nn;
  }
  // the bodice is rotting: mould and grime in the brocade, moth-holes, a weeping sore or two at the bare collarbone
  stains(T, tp.slice(0, 9), [0, 0.72 * Y, 0], rnd, { n: 10, holes: 8, r: 0.016, w: [1, 0.5, 1], base: teal });
  pox(T, tp.slice(0, 9), [0, 0.88 * Y, 0], rnd, { sores: 2, boils: 3, blotch: 6, r: 0.007, b: [0, 0.5, 0], keep: (q) => q[1] > 0.84 * Y });
  // the inked chest, shoulders and neck
  tattoo(B.torso, tp.slice(0, 12), rnd, [0, 0.83 * Y, 0], [0, 0.9 * Y, 0], 9, ink, ink2, { size: 0.011, t0: 0.05, t1: 0.95 });
  // the belt of knife sheaths and the high-waisted skirt
  const wy = 0.62 * Y;
  tp.push(S.cyl(0.13, 0.03).at(0, wy, 0.005).color(0x3a2214).bump(0.001, 30).pbr(0.55).paint(0.003, 0.012));
  T.hard.push(H.box(0.04, 0.034, 0.01, 0.004).at(0, wy, 0.105).color(gold).pbr(0.3, 0.9));
  for (let i = 0; i < 6; i++) {
    const a = (-0.85 + i * 0.34) * Math.PI * (i < 3 ? 1 : 1) + (i < 3 ? -0.15 : 0.15), q = [Math.sin(a) * 0.125, wy - 0.035, Math.cos(a) * 0.1];
    T.hard.push(orient(H.box(0.022, 0.08, 0.012, 0.004), q, [0, 1, 0], [Math.sin(a), 0, Math.cos(a)]).color(0x2a1a10).pbr(0.6));
    T.hard.push(orient(H.box(0.012, 0.045, 0.012, 0.003), add3(q, [0, 0.055, 0]), [0, 1, 0], [Math.sin(a), 0, Math.cos(a)]).color(0x5a3a22).pbr(0.6).lod(1));
  }
  {
    const prof = (y0, y1, r0, r1, n = 10) => { const pts = []; for (let i = 0; i <= n; i++) { const t = i / n; pts.push(new THREE.Vector2(lerp(r0, r1, Math.pow(t, 0.8)), lerp(y0, y1, t))); } return pts.reverse(); };
    const folds = (g, y0, y1, amp) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = p.getY(i), a = Math.atan2(z, x), t = clamp((y0 - y) / (y0 - y1)); const f = 1 + Math.sin(a * 13) * amp * t; p.setX(i, x * f); p.setZ(i, z * f * 0.92); } g.computeVertexNormals(); return g; };
    const G1 = rgb(mix(teal, gold, 0.7)), G2 = rgb(tone(teal, 0, 0, 0.05));
    const MO = rgb(PX.bile), GR = rgb(PX.grime), TL = rgb(teal);
    const rot = (c, x, y, z) => { const n = noise3(x * 22, y * 22, z * 22), d = clamp((0.3 - y) * 3); return n > 0.58 - d * 0.2 ? mixRgb(c, n > 0.7 ? MO : GR, 0.45 + d * 0.2) : c; };
    const brocade = (x, y, z) => { const a = Math.atan2(z, x); if (y < 0.15) return rot(rgb(gold), x, y, z); if (y < 0.165) return rgb(0x0e2222); const g = ((a / (Math.PI * 2)) * 14 + 14) % 1; return rot(g < 0.08 ? G1 : g < 0.5 ? G2 : TL, x, y, z); };
    for (const [seg, n, lv] of [[56, 10, 0], [18, 4, 1]]) {
      const upper = folds(new THREE.LatheGeometry(prof(wy, 0.42, 0.125, 0.22, n), seg), wy, 0.42, 0.04);
      const lower = folds(new THREE.LatheGeometry(prof(0.425, 0.1, 0.22, 0.31, n), seg, 0.3, Math.PI * 2 - 0.6), 0.45, 0.1, 0.07);
      for (const g of [upper, lower]) { const h = H.geo(g).color(teal).pbr(0.75).shade(lv ? (x, y) => (y < 0.15 ? rgb(mix(gold, PX.grime, 0.3)) : null) : brocade); T.hard.push(lv ? h.from(2) : h.lod(1)); }
    }
    // the hem hangs in tatters
    for (let k = 0; k < 14; k++) { const a = 0.35 + (k / 13) * (Math.PI * 2 - 0.7), r0 = 0.3, q = [Math.sin(a) * r0, 0.105, Math.cos(a) * r0], l = 0.03 + rnd() * 0.05;
      T.hard.push(H.sheet(0.035, l, 1, 2, (u, v) => [0, 0, (1 - v) * 0.006]).rot(0, a / DEG, 0).at(q[0], q[1] - l / 2, q[2]).color(mix(teal, PX.grime, 0.35)).pbr(0.9).lod(1)); }
  }
  // laced knee boots
  for (const lg of B.legs) {
    lg.lo.prims.push(cuff(lerp3(lg.K, lg.A, 0.1), sub3(lg.K, lg.A), 0.042, 0.012, 0x1e140c, 0.006));
    for (let k = 0; k < 6; k++) lg.lo.hard.push(H.box(0.026, 0.0025, 0.0035, 0.001).rot(0, 0, k % 2 ? 25 : -25).at(lg.A[0], lg.A[1] + 0.03 + k * 0.035, lg.A[2] + 0.036 - k * 0.003).color(gold).pbr(0.4, 0.6).lod(0));
  }
  // two heads on broad shoulders: the left bearded, the right clean-shaven with kohl and pinned hair
  for (const sx of [1, -1]) {
    const nb = [sx * 0.058, 0.875 * Y, 0.0];
    const Hh = humanHead(N, 'torso', nb, {
      c: [sx * 0.078, 0.95 * Y + 0.012, 0.01], s: 0.98, wide: 0.95, neck: 0.95, sk, skin, detail: 1.12,
      nose: sx > 0 ? 'bulb' : 'straight', noseC: 0x9a5a62, mouth: 'grin', tumours: sx > 0 ? 5 : 3, lips: sx > 0 ? 0x8a5a5e : 0x6a2a3a, eye: { iris: sx > 0 ? 0x8a8a30 : 0x6a7a3a, white: 0xd8cc9a },
      hair: { style: sx > 0 ? 'bun' : 'pinned', col: 0x1a1210 }, brow: 0x1a1210, kohl: sx < 0 ? 0x0a0808 : null,
      beard: sx > 0 ? 'full' : null, moustache: sx > 0 ? 'waxed' : null, facial: 0x1e1612, earrings: gold,
    }, sx > 0 ? 'headL' : 'headR', 'heads');
    // plague-touched, not broken: one small curling horn at the outer temple, rheumy eyes, a few pox marks
    rotHead(Hh, { horns: [{ side: sx, len: 0.042, r: 0.008, x: 0.04, y: 0.048, z: 0.02, out: 0.9, curl: [sx * 0.2, -0.6, -1] }], pox: 2, sores: 1, blotch: 3, bags: 0x8a6a7a }, rnd);
    Hh.hd.rot = [0, sx * 12, sx * -7];
    tattoo(Hh.hd, [S.capsule(nb, Hh.L(0, -0.05, -0.008), 0.032)], rnd, nb, Hh.L(0, -0.05, -0.008), 3, ink, ink2, { size: 0.008, kinds: ['rose', 'fly', 'wheel'] });
    if (sx < 0) Hh.hd.hard.push(H.extrude([[-0.03, 0], [0.03, 0], [0.026, 0.02], [0.012, 0.03], [-0.012, 0.03], [-0.026, 0.02]], 0.004, 0.001).rot(-60, 0, 0).at(...Hh.L(0, 0.072, -0.045)).color(0x7a4a1a).pbr(0.3)
      .shade((x, y, z) => (noise3(x * 300, y * 300, z * 300) > 0.55 ? rgb(0x2a1608) : rgb(0xa86a2a))));
  }
  // six arms: (upper, middle, lower) x (left, right), each inked, each armed
  const ARMS = [
    { sx: 1, Sp: [0.15, 0.815 * Y, -0.004], El: [0.27, 0.8 * Y, 0.06], Wr: [0.3, 0.9 * Y, 0.17], hold: 'parasol' },
    { sx: -1, Sp: [-0.15, 0.815 * Y, -0.004], El: [-0.27, 0.83 * Y, 0.0], Wr: [-0.32, 0.99 * Y, 0.08], hold: 'cutlass' },
    { sx: 1, Sp: [0.135, 0.745 * Y, -0.03], El: [0.25, 0.655 * Y, 0.0], Wr: [0.29, 0.56 * Y, 0.13], hold: 'knife' },
    { sx: -1, Sp: [-0.135, 0.745 * Y, -0.03], El: [-0.25, 0.655 * Y, -0.02], Wr: [-0.3, 0.55 * Y, 0.09], hold: 'whip' },
    { sx: 1, Sp: [0.12, 0.69 * Y, 0.0], El: [0.2, 0.6 * Y, 0.08], Wr: [0.18, 0.52 * Y, 0.2], hold: 'fan' },
    { sx: -1, Sp: [-0.12, 0.69 * Y, 0.0], El: [-0.2, 0.6 * Y, 0.08], Wr: [-0.17, 0.52 * Y, 0.21], hold: 'knife' },
  ];
  ARMS.forEach((m, i) => {
    const nm = ['L', 'R', 'L2', 'R2', 'L3', 'R3'][i];
    if (i >= 2) tp.push(sk(S.sphere(0.034).at(...m.Sp).blend(0.025)));
    const axis = m.hold === 'fan' ? [0, 0, 1] : m.hold === 'parasol' ? [0.2, 1, 0.3] : m.hold === 'cutlass' ? [0, 1, -0.2] : [0, 0.3, 1];
    const A = humanArm(N, nm, 'torso', m.Sp, m.El, m.Wr, { sk, r: [0.03, 0.025, 0.019], handR: 0.019, detail: 0.66, axis: norm3(axis) });
    tattoo(A.up, A.up.prims, rnd, m.Sp, m.El, 5, ink, ink2, { serpent: i % 2 === 0, serpentA: i, size: 0.015 });
    tattoo(A.fo, A.fo.prims.slice(0, 4), rnd, m.El, m.Wr, 4, ink, ink2, { serpent: i % 2 === 1, serpentA: i * 2, size: 0.013 });
    A.fo.prims.push(cuff(lerp3(m.El, m.Wr, 0.92), sub3(m.Wr, m.El), 0.022, 0.006, gold, 0.003));
    pox(A.up, A.up.prims.slice(0, 3), lerp3(m.Sp, m.El, 0.5), rnd, { sores: i % 3 === 0 ? 1 : 0, boils: 1, blotch: 2, r: 0.006 });
    const g = A.g, fo = `fore${nm}`;
    if (m.hold === 'cutlass') {
      const w = N('weapon', fo, g, { rig: 'weapon', detail: 1 });
      w.hard.push(...orientAll(rustBl(bladeGeo(0.36, 0.034, 0.5, 'knuckle', 0xb8bcc0, 0x3a2418, gold)), g, norm3([-0.15, 1, -0.35]), [-1, 0, 0]));
    } else if (m.hold === 'parasol') {
      const w = N('parasol', fo, g, { rig: 'parasol', detail: 1 });
      w.hard.push(...orientAll(parasolGeo(PX.purp, gold), g, norm3([0.35, 1, 0.55])));
    } else if (m.hold === 'knife') {
      A.fo.hard.push(...orientAll(throwKnife(0.13, 0x8a8478, 0x2a1a10), g, norm3([0, 0.25, 1]), [0, 1, 0]));
    } else if (m.hold === 'fan') {
      const w = N('fan', fo, g, { rig: 'fan', detail: 1 });
      w.hard.push(...orientAll(fanGeo(PX.magenta, PX.mustardC), g, [0.0, 1, 0.25], [0, 0, 1]));
    } else if (m.hold === 'whip') {
      A.fo.hard.push(orient(H.cyl(0.011, 0.01, 0.16, 8).at(0, 0.03, 0), g, norm3([-0.1, -0.2, 1])).color(0x3a2418).pbr(0.6));
      const pts = [add3(g, [0, -0.03, 0.13]), add3(g, [-0.04, -0.15, 0.2]), add3(g, [-0.04, -0.3, 0.17]), add3(g, [0.02, -0.42, 0.1]), [g[0] + 0.1, 0.03, g[2] + 0.12], [g[0] + 0.22, 0.01, g[2] + 0.2]];
      let parent = fo;
      for (let k = 0; k < 5; k++) {
        const ln = N(`lash${k}`, parent, pts[k], { rig: 'whip', detail: 1 });
        const r0 = 0.008 - k * 0.0012, r1 = 0.008 - (k + 1) * 0.0012;
        ln.hard.push(H.tube([pts[k], lerp3(pts[k], pts[k + 1], 0.5), pts[k + 1]], [r0, (r0 + r1) / 2, r1], 8, 5).color(k % 2 ? 0x3a2418 : 0x4a3020).pbr(0.7));
        parent = `lash${k}`;
      }
    }
  });
  rotCostume(B, rnd, skin, { holes: 4, keep: (q) => q[1] > 0.68 * 1.12 && q[1] < 0.84 * 1.12 });
  return { kind: 'troupeA.marvel', attack: 'swing', nodes: finish(N.nodes) };
}

// =====================================================================================
//  RUBBER-BONE CONTORTIONIST: a thin pale contortionist in a purple-and-gold harlequin bodysuit, bent backwards into a
//  bridge and walking on hands and feet, the head hanging upside-down between the shoulders, grinning; a poisoned
//  bodkin in the right hand, a ring of lock-picks at the waist
// =====================================================================================
// rig: torso (pivots at the pelvis), head, legs[2], shins[2], arms[2], forearms[2], weapon (the bodkin)
function contortionist(def, o = {}) {
  plague({ spine: 0, knee: 0, det: 0.95 });
  const skin = col(o.skin, 0xc8c0ae), purp = col(o.cloth, PX.purp), gold = col(o.cloth2, PX.mustardC);
  const rnd = rng(hashStr((def.id || 'contort') + ':contort'));
  const sk = skinF(skin), suit = rotClothF(purp, 0.7, 0.0007);
  const diamonds = (node, a, b, n, w = 0.04) => { for (let j = 0; j < n; j++) node.prims.push(orient(S.box(w, w, 0.5, 0.002).rot(0, 0, 45), lerp3(a, b, (j + 0.5) / n), norm3(sub3(b, a))).color(gold).paint(0.002)); };
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  // legs: from the high pelvis back and down to the feet, toes pointing away
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', J = [sx * 0.075, 0.47, -0.08], K = [sx * 0.1, 0.38, -0.32], A = [sx * 0.1, 0.06, -0.34], F = [sx * 0.1, 0.0, -0.42];
    const up = N(`leg${nm}`, 'root', J, { rig: 'legs', detail: 0.8, minRes: 20 }), lo = N(`shin${nm}`, `leg${nm}`, K, { rig: 'shins', detail: 0.8, minRes: 20 });
    up.prims.push(suit(S.capsule(J, K, 0.05, 0.036)), suit(S.ellipsoid(0.05, 0.1, 0.05).at(...lerp3(J, K, 0.35)).blend(0.03)), suit(S.sphere(0.038).at(...K).blend(0.01)));
    lo.prims.push(suit(S.sphere(0.036).at(...K)), suit(S.capsule(K, A, 0.034, 0.024).blend(0.01)), suit(S.ellipsoid(0.034, 0.08, 0.036).at(...lerp3(K, A, 0.3)).blend(0.02)));
    lo.prims.push(clothF(gold, 0.5)(S.capsule(A, add3(F, [0, 0.02, 0.02]), 0.026, 0.022).blend(0.012)), clothF(gold, 0.5)(S.ellipsoid(0.03, 0.022, 0.06).at(...add3(F, [0, 0.02, 0])).blend(0.01)));
    diamonds(up, J, K, 3); diamonds(lo, K, A, 3, 0.034);
    stains(up, up.prims.slice(0, 3), lerp3(J, K, 0.5), rnd, { n: 3, holes: 2, r: 0.014, base: purp });
  }
  // the torso, belly to the sky, arched from the pelvis down to the shoulders
  const torso = N('torso', 'root', [0, 0.48, -0.06], { rig: 'torso', detail: 0.85, minRes: 18 }), tp = torso.prims;
  tp.push(suit(S.ellipsoid(0.11, 0.075, 0.09).at(0, 0.49, -0.06)));
  tp.push(suit(S.ellipsoid(0.095, 0.08, 0.1).rot(-20, 0, 0).at(0, 0.48, 0.05).blend(0.04)));
  tp.push(suit(S.ellipsoid(0.115, 0.085, 0.11).rot(-50, 0, 0).at(0, 0.42, 0.16).blend(0.04)));
  for (const sx of [1, -1]) tp.push(suit(S.sphere(0.04).at(sx * 0.13, 0.36, 0.22).blend(0.03)));
  for (const sx of [1, -1]) tp.push(suit(S.ellipsoid(0.04, 0.03, 0.035).at(sx * 0.045, 0.49, 0.18).blend(0.02)));      // the ribs show through
  // a bloated gut sags up out of the arch, a hunched lump over the shoulder blades, tumours through the suit
  tp.push(suit(S.ellipsoid(0.1, 0.075, 0.1).at(0, 0.53, 0.02).blend(0.05)));
  tp.push(suit(S.ellipsoid(0.1, 0.07, 0.08).rot(-50, 0, 0).at(0, 0.35, 0.12).blend(0.05)));
  lumps(torso, tp.slice(0, 7), [0, 0.45, 0.04], rnd, suit, { n: 7, r: 0.026, cluster: true });
  for (let i = -2; i <= 2; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2 === 0) tp.push(S.box(0.05, 0.5, 0.05, 0.002).rot(0, 45, 0).at(i * 0.05, 0.45, -0.06 + j * 0.07).color(gold).paint(0.002));
  // the suit is rotted through over the belly: bare grey skin, ribs, sores and boils; grime and moth-holes elsewhere
  {
    const sf = surfaceOf(tp.slice(0, 5)), [qb] = sf([0, 0.45, 0.06], [0, 1, 0.1]);
    tp.push(S.ellipsoid(0.075, 0.06, 0.09).at(...qb).color(skin).paint(0.01));
    for (let i = 0; i < 4; i++) tp.push(S.capsule(add3(qb, [-0.06, 0, -0.04 + i * 0.025]), add3(qb, [0.06, 0, -0.04 + i * 0.025]), 0.004).color(tone(skin, 0, 0, -0.16)).paint(0.004, -0.002));
    pox(torso, tp.slice(0, 5), qb, rnd, { boils: 5, sores: 3, blotch: 3, r: 0.008, w: [0.5, 0.2, 0.6], b: [0, 1, 0], keep: (q) => len3(sub3(q, qb)) < 0.08 });
    stains(torso, tp.slice(0, 5), [0, 0.45, 0.04], rnd, { n: 8, holes: 6, r: 0.018, base: purp });
    flyCloud(N, 'torso', add3(qb, [0, 0.08, 0]), 0.14, 7, rnd, 0.006, 0.18);
  }
  // the ring of lock-picks at the waist
  torso.hard.push(H.torus(0.025, 0.003, 14, 4).rot(0, 90, 0).at(0.11, 0.48, -0.06).color(0x8a8a84).pbr(0.3, 0.85));
  for (let k = 0; k < 5; k++) torso.hard.push(H.box(0.003, 0.045, 0.002, 0.0005).rot(0, 0, -20 + k * 10).at(0.112, 0.45 - (k % 2) * 0.004, -0.06 + (k - 2) * 0.006).color(0xa8a8a0).pbr(0.3, 0.85).lod(0));
  // the head hangs below the shoulders, upside-down, grinning out between the hands
  const nb = [0, 0.33, 0.25];
  const Hh = humanHead(N, 'torso', nb, { c: [0, 0.33 + 0.072, 0.262], s: 0.95, wide: 0.92, sk, skin, nose: 'long', mouth: 'grin', rotTeeth: true, hair: { style: 'bald' }, paint: { eyes: 0x4a1a4a }, eye: { iris: 0xd8c030 }, eye2: { iris: 0xd8c030, big: 1.35 } });
  jesterHood(Hh, purp, gold, { trim: PX.lime, len: 0.9 });
  rotHead(Hh, { horns: [{ side: 1, len: 0.045, r: 0.009, x: 0.025, y: 0.06, z: 0.035, out: 0.2 }, { side: -1, len: 0.04, r: 0.008, x: 0.025, y: 0.06, z: 0.035, out: 0.2 }], tusks: 0.014, pox: 3, blotch: 3, bags: true }, rnd);
  Hh.hd.rot = [0, 0, 180];
  Hh.hd.prims.push(S.cyl(0.04, 0.03).at(0, 0.335, 0.252).color(purp).paint(0.003, 0.002));
  // arms down to the ground, hands spread flat ahead; the right one clutches the bodkin
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', Sp = [sx * 0.13, 0.36, 0.22], El = [sx * 0.17, 0.2, 0.3], Wr = [sx * 0.16, 0.05, 0.34];
    const A = humanArm(N, nm, 'torso', Sp, El, Wr, { sk, upC: suit, foC: suit, r: [0.03, 0.025, 0.019], open: sx > 0, long: 1.6, curl: -0.1, handR: 0.02, axis: [0, 0, 1], g: [sx * 0.16, 0.025, 0.37] });
    diamonds(A.up, Sp, El, 3, 0.032); diamonds(A.fo, El, Wr, 3, 0.03);
    stains(A.up, A.up.prims.slice(0, 3), lerp3(Sp, El, 0.5), rnd, { n: 2, holes: 2, r: 0.012, base: purp });
    pox(A.fo, A.fo.prims.slice(-3), Wr, rnd, { boils: 2, blotch: 1, r: 0.006 });
    if (sx < 0) { const w = N('weapon', 'foreR', A.g, { rig: 'weapon', detail: 1 }); w.hard.push(orient(H.cone(0.006, 0.18, 7).at(0, 0.09, 0), A.g, norm3([0.1, 0.05, 1])).color(0x6a5a48).pbr(0.6, 0.6).shade(rusty(0x7a7468, 120, 0.55)), H.sphere(0.012, 7).at(...A.g).color(gold).pbr(0.3, 0.85), orient(H.cone(0.0045, 0.04, 6).at(0, 0.16, 0), A.g, norm3([0.1, 0.05, 1])).color(0x6a9a2a).glow(0.4).lod(1)); }
  }
  return { kind: 'troupeA.contort', attack: 'thrust', nodes: finish(N.nodes) };
}

// =====================================================================================
//  SELTZER-CLOWN MEDIC: a round clown-doctor in a baggy green-and-cream polka-dot suit, an oversized collar, a red bulb
//  nose and a head mirror, white face paint with a painted frown; a brass seltzer siphon, a carpet-bag of bandages and
//  corks, an enormous fake syringe slung on his back
// =====================================================================================
// rig: torso, head, legs[2], shins[2], arms[2], forearms[2], weapon (the siphon), spray (the tonic mist)
function seltzerClown(def, o = {}) {
  plague({ det: 0.92 });
  const skin = col(o.skin, PX.olive), green = col(o.cloth, 0x5e7a36), cream = col(o.cloth2, PX.mustardC), nose = col(o.nose, 0xa83a3a), facePaint = 0xd8ccb0;
  const rnd = rng(hashStr((def.id || 'seltzer') + ':seltzer'));
  const sk = skinF(skin), cl = rotClothF(green, 0.9, 0.0014);
  const rb = rusty(0x7a6a32, 70, 0.6);
  const N = rigOf();
  const B = humanBody(N, {
    s: 0.95, w: 1.12, hip: 1.2, belly: 1.0, chest: 1.05, sk, legC: () => cl, foot: { kind: 'boot', len: 0.17, w: 0.05 }, footC: () => leatherF(PX.purp),
    torsoC: (r) => (r === 'neck' ? sk : cl), thigh: 1.25, calf: 1.3, detail: { torso: 0.68, leg: 0.7 },
  });
  const tp = B.torso.prims, T = B.torso;
  // baggy: the trousers balloon; cream polka dots everywhere
  for (const lg of B.legs) { lg.up.prims.push(cl(S.ellipsoid(0.08, 0.12, 0.08).at(...lerp3(lg.J, lg.K, 0.5)).blend(0.03))); lg.lo.prims.splice(3, 0, cl(S.ellipsoid(0.065, 0.1, 0.066).at(...lerp3(lg.K, lg.A, 0.45)).blend(0.03))); }
  const spots = (node, prims, c0, R0, n) => { const sf = surfaceOf(prims); for (let i = 0; i < n; i++) { const [q] = sf(c0, rdir(rnd)); node.prims.push(S.sphere(R0 * (0.8 + rnd() * 0.4)).at(...q).color(cream).paint(0.002)); } };
  spots(B.torso, tp.slice(), [0, 0.66, 0.02], 0.016, 46);
  for (const lg of B.legs) { spots(lg.up, lg.up.prims.slice(), lerp3(lg.J, lg.K, 0.5), 0.014, 12); spots(lg.lo, lg.lo.prims.slice(0, 4), lerp3(lg.K, lg.A, 0.45), 0.013, 10); }
  // the great collar: a starched scalloped disc
  const nk = [0, 0.84, 0.0];
  {
    const g = new THREE.RingGeometry(0.05, 0.14, 24, 1); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), r = Math.hypot(x, y), a = Math.atan2(y, x); const k = r > 0.1 ? 1 + Math.sin(a * 12) * 0.08 : 1; p.setXYZ(i, x * k, y * k, -(r - 0.05) * 0.25); }
    g.computeVertexNormals();
    T.hard.push(H.geo(g).rot(90, 0, 0).at(...nk).color(PX.ivory).pbr(0.85).shade((x, y, z) => (noise3(x * 40, y * 40, z * 40) > 0.6 ? rgb(mix(PX.ivory, PX.grime, 0.5)) : null)));
  }
  // the suit splits over the bloated gut: a gash, coils of gut and a slick of bile; grime and moth-holes everywhere
  {
    const sf = surfaceOf(tp.slice(0, 9)), [qw, nw] = sf([0, 0.6, 0.02], [-0.15, -0.15, 1]);
    bellyWound(T, qw, nw, 0.05, rnd, { coils: 3 });
    stains(T, tp.slice(0, 9), [0, 0.66, 0], rnd, { n: 10, holes: 7, r: 0.02, base: green });
    flyCloud(N, 'torso', add3(qw, [0, 0.06, 0.07]), 0.16, 8, rnd, 0.007, 0.28);
  }
  // the head: white face, a painted frown, a red bulb nose, a head mirror on a band
  const H0 = humanHead(N, 'torso', B.neck, { c: [0, 0.905, 0.012], s: 1.04, wide: 1.1, sk, skin, nose: 'bulb', noseC: nose, mouth: 'flat', hair: { style: 'curly', col: PX.purp }, paint: { base: facePaint, frown: true, col: PX.rustRed, eyes: 0x3a1a4a }, eye: { iris: 0xd8c030 }, eye2: { iris: 0xc8ccc0, pupilR: 0.05 } });
  rotHead(H0, { horns: [{ side: 1, len: 0.06, r: 0.011, x: 0.04, y: 0.05, out: 0.8 }, { side: -1, len: 0.05, r: 0.01, x: 0.04, y: 0.05, out: 0.8 }], tusks: 0.02, pox: 3, sores: 1, drool: 0.03 }, rnd);
  H0.hd.hard.push(H.torus(0.058, 0.005, 22, 4).rot(-80, 0, 0).at(...H0.L(0, 0.03, -0.006)).color(0x2a2a2a).pbr(0.6));
  H0.hd.hard.push(H.cyl(0.03, 0.03, 0.004, 18).rot(70, 0, 0).at(...H0.L(0, 0.05, 0.058)).color(0x8a8a6a).pbr(0.3, 0.8).shade((x, y, z) => (Math.hypot(x, z) < 0.006 ? rgb(0x101010) : noise3(x * 300, y * 300, z * 300) > 0.55 ? rgb(0x5a6a3a) : null)));
  // arms: the siphon raised in the right, the carpet-bag in the left
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', Sp = B.Sp(sx);
    const El = sx > 0 ? [0.22, 0.6, 0.0] : [-0.22, 0.62, 0.09], Wr = sx > 0 ? [0.24, 0.45, 0.05] : [-0.16, 0.66, 0.24];
    const A = humanArm(N, nm, 'torso', Sp, El, Wr, { sk, upC: cl, foC: cl, r: [0.04, 0.034, 0.026], handR: 0.024, axis: sx > 0 ? [0, 0, 1] : [0, 1, 0.1] });
    A.up.prims.push(cl(S.ellipsoid(0.05, 0.08, 0.05).at(...lerp3(Sp, El, 0.5)).blend(0.02)));
    A.fo.prims.push(cuff(lerp3(El, Wr, 0.85), sub3(Wr, El), 0.034, 0.01, cream, 0.008));
    spots(A.up, A.up.prims.slice(), lerp3(Sp, El, 0.5), 0.013, 6);
    const g = A.g;
    if (sx > 0) {
      // the carpet-bag: a squat bag of red-and-gold carpet, corks and a bandage spilling from its mouth
      const bc = add3(g, [0, -0.11, 0]);
      A.fo.prims.push(S.box(0.16, 0.12, 0.08, 0.025).at(...bc).color(PX.purp).bump(0.002, 40, 'weave').tint(0.3, 30).pbr(0.9));
      for (let k = 0; k < 3; k++) A.fo.prims.push(S.box(0.17, 0.012, 0.09, 0.004).at(...add3(bc, [0, -0.04 + k * 0.04, 0])).color(PX.mustardC).paint(0.002, 0.002));
      A.fo.prims.push(S.sphere(0.03).at(...add3(bc, [0.05, -0.03, 0.04])).color(PX.grime).paint(0.02));
      A.fo.hard.push(H.box(0.16, 0.01, 0.012, 0.003).at(...add3(bc, [0, 0.062, 0])).color(0x6a5a2a).pbr(0.6, 0.6).shade(rb));
      // an imp peeks out of the bag's mouth
      rideImp(N, 'bagImp', 'foreL', add3(bc, [-0.02, 0.1, 0.0]), 0.04, rnd, { skin: PX.mauve, hat: PX.lime, hat2: PX.purp }, { hat: 'cone', arms: ['up', 'out'], horns: 2, eyes: 1, tongue: true, detail: 0.75 }, 20);
      A.fo.hard.push(H.torus(0.035, 0.005, 12, 4, Math.PI).at(...add3(bc, [0, 0.065, 0])).color(0x3a2418).pbr(0.6));
      A.fo.hard.push(H.tube([add3(bc, [0.05, 0.06, 0]), add3(bc, [0.07, 0.04, 0.05]), add3(bc, [0.06, -0.06, 0.06])], 0.008, 8, 4).color(WHITE).pbr(0.9).lod(1));
      for (let k = 0; k < 3; k++) A.fo.hard.push(H.cyl(0.008, 0.007, 0.016, 7).at(...add3(bc, [-0.04 + k * 0.025, 0.066, 0.01])).color(0xa87a4a).pbr(0.8).lod(1));
    } else {
      const w = N('weapon', 'foreR', g, { rig: 'weapon', detail: 1 });
      w.hard.push(H.lathe([[0.001, -0.09], [0.03, -0.09], [0.034, -0.08], [0.034, 0.0], [0.03, 0.02], [0.018, 0.035], [0.001, 0.036]], 14).at(...g).color(0x8ab83a).pbr(0.08, 0.1).glow(0.25).shade((x, y) => (y < -0.04 ? rgb(0x5a7a1a) : null)));
      w.hard.push(H.cyl(0.035, 0.035, 0.016, 14).at(...add3(g, [0, -0.085, 0])).color(0x6a5a2a).pbr(0.6, 0.6).shade(rb));
      w.hard.push(H.lathe([[0.019, 0], [0.02, 0.03], [0.016, 0.055], [0.001, 0.058]], 12).at(...add3(g, [0, 0.034, 0])).color(0x6a5a2a).pbr(0.6, 0.6).shade(rb));
      w.hard.push(rod(add3(g, [0, 0.07, 0]), add3(g, [0, 0.08, 0.07]), 0.006, 0.004, 6).color(0x6a5a2a).pbr(0.6, 0.6));
      w.hard.push(rod(add3(g, [0, 0.085, -0.01]), add3(g, [0, 0.1, -0.06]), 0.004, 0.004, 5).color(0x6a5a2a).pbr(0.6, 0.6).lod(1));
      const sp = N('spray', 'weapon', add3(g, [0, 0.08, 0.08]), { rig: 'spray', detail: 1 });
      for (let k = 0; k < 14; k++) { const r = 0.01 + k * 0.004, d = 0.02 + k * 0.022; sp.hard.push(H.sphere(r, 6).at(...add3(g, [(rnd() - 0.5) * k * 0.012, 0.08 + (rnd() - 0.4) * k * 0.01, 0.08 + d])).color(0xb8d870).glow(0.5).pbr(0.2).near()); }
    }
  }
  // the enormous fake syringe slung on his back
  const sy = [0, 0.72, -0.13], d = norm3([0.6, 1, -0.1]);
  T.hard.push(orient(H.cyl(0.04, 0.04, 0.4, 14, true), sy, d).color(0xc8e0d8).pbr(0.05, 0.1));
  T.hard.push(orient(H.cyl(0.03, 0.03, 0.3, 10), add3(sy, mul3(d, -0.02)), d).color(0x8ad04a).glow(0.2).pbr(0.2));
  T.hard.push(orient(H.cyl(0.043, 0.043, 0.02, 14), add3(sy, mul3(d, 0.2)), d).color(0x6a5a2a).pbr(0.6, 0.6).shade(rb));
  T.hard.push(orient(H.cyl(0.043, 0.043, 0.02, 14), add3(sy, mul3(d, -0.2)), d).color(0x6a5a2a).pbr(0.6, 0.6).shade(rb));
  T.hard.push(rod(add3(sy, mul3(d, 0.2)), add3(sy, mul3(d, 0.3)), 0.008, 0.008, 6).color(0xb8bcc0).pbr(0.3, 0.85));
  T.hard.push(orient(H.box(0.09, 0.012, 0.03, 0.004), add3(sy, mul3(d, 0.3)), d).color(0x6a5a2a).pbr(0.6, 0.6).shade(rb));
  T.hard.push(rod(add3(sy, mul3(d, -0.21)), add3(sy, mul3(d, -0.36)), 0.004, 0.001, 5).color(0xd0d4d8).pbr(0.2, 0.9));
  tp.push(S.capsule([0.13, 0.84, 0.03], [-0.12, 0.58, 0.12], 0.012).color(0x5a3a22).paint(0.003, 0.006));
  rotCostume(B, rnd, skin, { holes: 6, hem: green, hemY: 0.52, legs: green, cuff: 0.7 });
  return { kind: 'troupeA.seltzer', attack: 'cast', nodes: finish(N.nodes) };
}

// =====================================================================================
//  ROUSTABOUT: a brawny tent-hand: a sweat-stained collarless shirt with rolled sleeves, braces, canvas trousers, a red
//  neckerchief and a flat cap; a stake-driving sledgehammer over his shoulder, a coil of guy-rope and a bundle of iron
//  stakes on his back, a mallet on his belt
// =====================================================================================
// rig: torso, head, legs[2], shins[2], arms[2], forearms[2], weapon (the sledgehammer)
function roustabout(def, o = {}) {
  plague({ limb: 1.0, det: 0.91 });
  const skin = col(o.skin, PX.jaund), canvas = col(o.cloth, 0x5a4a30), kerch = col(o.cloth2, PX.lime), shirt = 0xb0a47e;
  const rnd = rng(hashStr((def.id || 'roust') + ':roust'));
  const sk = skinF(skin), clS = (q) => q.color(shirt).bump(0.0012, 60, 'weave').tint(0.3, 9).pbr(0.92), clT = rotClothF(canvas, 0.92, 0.0016);
  const N = rigOf();
  const B = humanBody(N, {
    s: 1.02, w: 1.12, hip: 1.05, chest: 1.2, belly: 0.6, sk, legC: () => clT, foot: { kind: 'boot', len: 0.12, w: 0.04 }, footC: () => leatherF(0x3a2414),
    torsoC: (r) => (r === 'neck' ? sk : r === 'pelvis' ? clT : clS), thigh: 1.1, calf: 1.1,
  });
  const tp = B.torso.prims, T = B.torso;
  // sweat stains under the arms and down the chest, an open neck, braces, the belt and mallet
  for (const sx of [1, -1]) tp.push(S.ellipsoid(0.05, 0.06, 0.06).at(sx * 0.12, 0.76, 0.0).color(0x8a8450).paint(0.012));
  tp.push(S.ellipsoid(0.05, 0.08, 0.05).at(0, 0.76, 0.08).color(0x9a9058).paint(0.015));
  {
    const sf = surfaceOf(tp.slice(0, 9)), [qb] = sf([0, 0.62, 0], [0, -0.3, 1]);
    tp.push(S.ellipsoid(0.12, 0.05, 0.1).at(...add3(qb, [0, -0.01, 0])).color(skin).paint(0.008));
    pox(B.torso, tp.slice(0, 9), qb, rnd, { boils: 5, sores: 2, blotch: 3, r: 0.009, w: [0.8, 0.3, 0.2], b: [0, -0.2, 1], keep: (q) => Math.abs(q[1] - qb[1]) < 0.05 });
    stains(B.torso, tp.slice(0, 9), [0, 0.74, 0], rnd, { n: 10, holes: 7, r: 0.02, base: shirt });
  }
  tp.push(S.ellipsoid(0.03, 0.05, 0.04).at(0, 0.86, 0.075).color(tone(skin, 0, 0.05, -0.04)).paint(0.004));
  for (const sx of [1, -1]) { tp.push(band([sx * 0.06, 0.6, 0.1], [sx * 0.08, 0.87, 0.06], 0.008, 0x3a2418, 0.004)); tp.push(band([sx * 0.08, 0.87, 0.06], [sx * 0.05, 0.6, -0.1], 0.008, 0x3a2418, 0.004)); }
  tp.push(S.cyl(0.125, 0.02).at(0, 0.565, 0.005).color(0x2a1a10).paint(0.003, 0.008));
  T.hard.push(H.box(0.026, 0.024, 0.008, 0.003).at(0, 0.565, 0.1).color(IRON).pbr(0.45, 0.7));
  T.hard.push(rod([0.13, 0.57, 0.04], [0.14, 0.4, 0.06], 0.009, 0.008, 7).color(0x7a5a3a).pbr(0.75));
  T.hard.push(H.cyl(0.026, 0.026, 0.07, 10).rot(0, 0, 90).at(0.14, 0.39, 0.06).color(0x8a6a42).pbr(0.75));
  // the neckerchief
  tp.push(S.torus(0.042, 0.012).rot(84, 0, 0).at(0, 0.875, 0.005).color(kerch).pbr(0.85).blend(0.004));
  T.hard.push(H.sheet(0.05, 0.05, 2, 2, (u, v) => [0, 0, (1 - v) * 0.01]).rot(0, 0, 45).at(0.0, 0.84, 0.06).color(kerch).pbr(0.85));
  // the coil of guy-rope and the bundle of stakes on his back
  T.hard.push(ropeCoil([0, 0.72, -0.13], 0.09, 4, 0.011, 0xb8a070, [0, 0.1, -1]));
  for (let k = 0; k < 5; k++) T.hard.push(rod([-0.08 + k * 0.012, 0.52, -0.16 - (k % 2) * 0.012], [0.07 + k * 0.012, 0.98, -0.12 - (k % 2) * 0.012], 0.008, 0.005, 6).color(0x5a3a26).pbr(0.75, 0.45).shade(rusty(0x4a4440, 60, 0.6)));
  T.hard.push(H.torus(0.04, 0.006, 12, 4).rot(80, 0, -18).at(0.0, 0.62, -0.15).color(0x3a2418).pbr(0.7).lod(1), H.torus(0.04, 0.006, 12, 4).rot(80, 0, -18).at(0.06, 0.84, -0.135).color(0x3a2418).pbr(0.7).lod(1));
  // the head: a flat cap, a broken nose, stubble
  const H0 = humanHead(N, 'torso', B.neck, { c: [0, 0.96, 0.01], s: 1.02, wide: 1.06, neck: 1.25, sk, skin, cyclops: true, nose: 'snub', mouth: 'grin', rotTeeth: true, hair: { style: 'cap', col: 0x3a2a18 }, beard: 'stubble', brow: 0x3a2414, eye: { iris: 0xc8b030 } });
  rotHead(H0, { horns: [{ side: 1, len: 0.075, r: 0.013, x: 0.045, y: 0.04, z: 0.0, out: 1.0, curl: [0.4, -0.3, -0.8] }], tusks: 0.024, pox: 4, sores: 2, blotch: 3 }, rnd);
  // an imp rides his free shoulder
  rideImp(N, 'shoulderImp', 'torso', [0.19, 0.93, -0.03], 0.05, rnd, { skin: PX.olive, hat: PX.purp, hat2: PX.mustardC }, { hat: 'jester', arms: ['out', 'up'], horns: 1, eyes: 1, tongue: true }, -15, 8);
  H0.hd.hard.push(H.lathe([[0.001, 0.034], [0.04, 0.032], [0.06, 0.016], [0.062, 0.0], [0.001, 0.0]], 18).scale(1, 1, 1.06).rot(-6, 0, 0).at(...H0.L(0, 0.03, -0.006)).color(0x4a4438).pbr(0.95).shade((x, y, z) => (noise3(x * 200, y * 200, z * 200) > 0.55 ? rgb(0x3a342a) : null)));
  H0.hd.hard.push(H.cyl(0.05, 0.05, 0.006, 16, false).scale(1, 1, 0.6).rot(-14, 0, 0).at(...H0.L(0, 0.034, 0.05)).color(0x3a342a).pbr(0.95));
  // arms: the right shoulders the hammer, the left swings free; sleeves rolled to the elbow
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', Sp = B.Sp(sx);
    const El = sx > 0 ? [0.23, 0.64, 0.0] : [-0.24, 0.72, 0.12], Wr = sx > 0 ? [0.25, 0.5, 0.08] : [-0.16, 0.86, 0.15];
    const A = humanArm(N, nm, 'torso', Sp, El, Wr, { sk, upC: clS, r: [0.042, 0.034, 0.025], handR: 0.025, bicep: 1.2, axis: sx > 0 ? [0, 0, 1] : norm3([0.15, 0.5, -1]) });
    A.up.prims.push(S.torus(0.045, 0.016).rot(0, 0, sx * 20).at(...lerp3(Sp, El, 0.9)).color(shirt).bump(0.002, 40).pbr(0.9).blend(0.005));
    pox(A.fo, A.fo.prims.slice(0, 3), lerp3(El, Wr, 0.5), rnd, { boils: 4, sores: 2, blotch: 3, r: 0.008 });
    if (sx < 0) {
      const w = N('weapon', 'foreR', A.g, { rig: 'weapon', detail: 1 }), d = norm3([0.15, 0.55, -1]), hd = add3(A.g, mul3(d, 0.42));
      w.hard.push(rod(add3(A.g, mul3(d, -0.12)), hd, 0.013, 0.011, 8).color(0x6a5034).pbr(0.85).shade((x, y, z) => (noise3(x * 90, y * 90, z * 90) > 0.6 ? rgb(0x4a5a2a) : null)));
      w.hard.push(orient(H.box(0.06, 0.15, 0.06, 0.01), hd, [1, 0, 0.1]).color(0x3a3632).pbr(0.75, 0.45).shade(rusty(0x3a3632, 50, 0.7)));
    }
  }
  rotCostume(B, rnd, skin, { holes: 6, hem: shirt, hemY: 0.58, legs: canvas, cuff: 0.6 });
  return { kind: 'troupeA.roust', attack: 'slam', nodes: finish(N.nodes) };
}

// =====================================================================================
//  LION-TAMER: a swaggering tamer in a red hussar jacket with gold braid and epaulettes, white jodhpurs, tall black
//  boots and a shako; a long bullwhip mid-crack in the right hand, a bentwood chair held legs-out in the left; a
//  scar-raked cheek and mutton-chop whiskers
// =====================================================================================
// rig: torso, head, legs[2], shins[2], arms[2], forearms[2], weapon (the whip handle), whip[6] (the lash), chair
function lionTamer(def, o = {}) {
  plague({ det: 0.97 });
  const skin = col(o.skin, PX.sallow), coat = col(o.coat ?? o.cloth, PX.purp), trim = col(o.trim, PX.ochre);
  const rnd = rng(hashStr((def.id || 'tamer') + ':tamer'));
  const sk = skinF(skin), clC = rotClothF(coat, 0.75), jod = rotClothF(PX.ivory, 0.9), boot = (q) => q.color(0x1a1612).bump(0.0006, 30).pbr(0.45, 0.05);
  const N = rigOf();
  const B = humanBody(N, {
    s: 1.03, w: 1.0, chest: 1.1, sk, legC: (sx, part) => (part === 'lo' ? boot : jod), foot: { kind: 'boot', len: 0.115, w: 0.035 }, footC: () => boot,
    torsoC: (r) => (r === 'neck' ? sk : r === 'pelvis' ? jod : clC),
  });
  // jodhpurs flare at the thigh; the boots come up over the knee
  for (const lg of B.legs) { lg.up.prims.push(jod(S.ellipsoid(0.07, 0.08, 0.065).at(...add3(lerp3(lg.J, lg.K, 0.45), [Math.sign(lg.J[0]) * 0.018, 0, 0])).blend(0.03))); lg.lo.prims.push(orient(S.cone(0.046, 0.05, 0.05, 0.004), lerp3(lg.K, lg.A, 0.03), sub3(lg.K, lg.A)).color(0x121010).pbr(0.25).blend(0.005)); }
  const tp = B.torso.prims, T = B.torso, Y = 1.03;
  for (const lg of B.legs) { stains(lg.up, lg.up.prims.slice(0, 4), lerp3(lg.J, lg.K, 0.5), rnd, { n: 6, holes: 3, r: 0.018, base: PX.ivory }); for (let k = 0; k < 3; k++) lg.up.prims.push(S.box(0.012, 0.4, 0.4, 0.002).at(lg.J[0] + (k - 1) * 0.03, lerp(lg.J[1], lg.K[1], 0.5), 0).color(mix(PX.rustRed, PX.ivory, 0.3)).paint(0.002)); }
  // the hussar jacket: rows of gold braid across the chest, buttons, a gold belt, a high collar
  for (let i = 0; i < 6; i++) { const y = (0.82 - i * 0.04) * Y; tp.push(band([-0.07, y, 0.08], [0.07, y, 0.08], 0.004, trim, 0.0025)); for (const sx of [-1, 0, 1]) T.hard.push(H.sphere(0.006, 6).at(sx * 0.072, y, 0.088 + (sx ? -0.004 : 0.004)).color(trim).pbr(0.3, 0.9).lod(1)); }
  tp.push(S.cyl(0.12, 0.02).at(0, 0.6 * Y, 0.004).color(trim).pbr(0.35, 0.8).paint(0.003, 0.006));
  T.hard.push(H.cyl(0.042, 0.04, 0.04, 14, true).at(0, 0.9 * Y, 0.004).color(coat).pbr(0.6), H.torus(0.042, 0.003, 14, 4).rot(90, 0, 0).at(0, 0.92 * Y, 0.004).color(trim).pbr(0.3, 0.9).lod(1));
  // the jacket hangs open at the bottom over a sagging, sore-crusted paunch; grime, mould and moth-holes
  tp.push(sk(S.ellipsoid(0.1, 0.07, 0.08).at(0, 0.59 * Y, 0.06).blend(0.04)));
  {
    const sf = surfaceOf(tp.slice()), [qb, nb] = sf([0, 0.6 * Y, 0], [0, -0.3, 1]);
    tp.push(S.ellipsoid(0.07, 0.05, 0.07).at(...qb).color(skin).paint(0.008));
    bellyWound(T, add3(qb, [0.01, 0.0, 0]), nb, 0.03, rnd, { coils: 2 });
    stains(T, tp.slice(0, 9), [0, 0.74 * Y, 0], rnd, { n: 10, holes: 6, r: 0.018, base: coat });
  }
  // epaulettes: a gold board with a bullion fringe on each shoulder
  for (const sx of [1, -1]) {
    T.hard.push(H.cyl(0.04, 0.042, 0.012, 14).scale(1, 1, 0.8).rot(0, 0, sx * -18).at(sx * 0.15, 0.85 * Y, 0.0).color(trim).pbr(0.3, 0.9));
    for (let k = 0; k < 10; k++) { const a = (k / 9 - 0.5) * 2.6; T.hard.push(H.cyl(0.004, 0.004, 0.035, 5).at(sx * (0.15 + Math.sin(a) * 0.0) + sx * 0.035 * Math.cos(a * 0.3), 0.83 * Y, Math.sin(a) * 0.032).color(trim).pbr(0.35, 0.85).lod(1)); }
  }
  // the head: mutton-chops, a scar raked down the cheek, a shako with a plume
  const H0 = humanHead(N, 'torso', B.neck, { c: [0, 0.94 * Y + 0.002, 0.01], sk, skin, nose: 'hook', mouth: 'grin', rotTeeth: true, hair: { style: 'slick', col: 0x3a2414 }, chops: true, moustache: 'pencil', facial: 0x4a2a16, brow: 0x3a2414, scar: true, eye: { iris: 0xc8a830 }, eye2: { iris: 0xc8ccc0, pupilR: 0.05 } });
  rotHead(H0, { tusks: 0.015, pox: 4, sores: 2, blotch: 4, bags: true }, rnd);
  const st = H0.L(0, 0.05, -0.004);
  // a crooked horn has grown up through the front of the shako
  crookedHorn(H0.hd, H0.L(0.02, 0.1, 0.03), [0.25, 1, 0.25], 0.12, 0.014, [0.5, -0.1, -0.6]);
  flyCloud(N, 'torso', [0, 0.6 * Y, 0.12], 0.17, 7, rnd, 0.006, 0.22);
  H0.hd.hard.push(H.cyl(0.058, 0.052, 0.1, 18).rot(-8, 0, 0).at(...add3(st, [0, 0.045, 0])).color(0x2a1a2e).pbr(0.8).shade((x, y, z) => (noise3(x * 60, y * 60, z * 60) > 0.62 ? rgb(PX.grime) : null)));
  H0.hd.hard.push(H.cyl(0.059, 0.059, 0.012, 18, true).rot(-8, 0, 0).at(...add3(st, [0, 0.085, 0.005])).color(trim).pbr(0.3, 0.9));
  H0.hd.hard.push(H.cyl(0.05, 0.05, 0.004, 16).scale(1, 1, 0.55).rot(-20, 0, 0).at(...add3(st, [0, 0.0, 0.055])).color(0x101010).pbr(0.2));
  H0.hd.hard.push(H.sphere(0.018, 9).at(...add3(st, [0, 0.03, 0.058])).color(trim).pbr(0.3, 0.9));
  H0.hd.hard.push(H.tube([add3(st, [-0.02, 0.1, 0.03]), add3(st, [-0.02, 0.14, 0.035]), add3(st, [-0.016, 0.18, 0.02]), add3(st, [-0.03, 0.19, -0.01])], [0.012, 0.02, 0.016, 0.004], 12, 7).color(PX.lime).pbr(0.95).shade((x, y, z) => (noise3(x * 80, y * 80, z * 80) > 0.55 ? rgb(PX.grime) : null)));
  // arms: the whip hand high mid-crack, the chair thrust out in the left
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', Sp = B.Sp(sx);
    const El = sx > 0 ? [0.2, 0.68, 0.11] : [-0.25, 0.92, 0.0], Wr = sx > 0 ? [0.16, 0.7, 0.28] : [-0.24, 1.08, 0.08];
    const A = humanArm(N, nm, 'torso', Sp, El, Wr, { sk, upC: clC, foC: clC, r: [0.034, 0.028, 0.021], axis: sx > 0 ? [0, 1, 0] : norm3([0, 1, 0.6]) });
    A.fo.prims.push(cuff(lerp3(El, Wr, 0.82), sub3(Wr, El), 0.027, 0.012, trim, 0.006));
    A.up.prims.push(...[0, 1, 2].map((k) => S.torus(0.033, 0.003).rot(0, 0, 0).at(...lerp3(Sp, El, 0.6 + k * 0.05)).color(trim).paint(0.002, 0.002)));
    const g = A.g;
    if (sx > 0) {
      // the bentwood chair: seat, a hooped back, four legs pointed at the lion
      const ch = N('chair', 'foreL', g, { rig: 'chair', detail: 1 }), c = add3(g, [0.0, 0.0, 0.02]), wood = 0x5a4028;
      const S0 = add3(c, [0, -0.03, 0.06]);
      ch.hard.push(H.cyl(0.11, 0.11, 0.016, 20).rot(80, 0, 0).at(...S0).color(wood).pbr(0.85).shade((x, y, z) => { const n = noise3(x * 40, y * 40, z * 40); return n > 0.6 ? rgb(n > 0.7 ? 0x6a7a3a : 0x3a2a1a) : null; }));
      ch.hard.push(H.torus(0.1, 0.009, 20, 5).rot(80, 0, 0).at(...add3(S0, [0, 0.0, -0.01])).color(tone(wood, 0, 0, -0.06)).pbr(0.55).lod(1));
      for (const [x, y] of [[0.07, 0.07], [-0.07, 0.07], [0.07, -0.07], [-0.07, -0.07]]) ch.hard.push(rod(add3(S0, [x, y, 0.01]), add3(S0, [x * 1.5, y * 1.5, 0.3]), 0.01, 0.008, 7).color(wood).pbr(0.55));
      ch.hard.push(H.torus(0.13, 0.008, 22, 5, Math.PI).rot(0, 0, 0).rot(-10, 0, 0).at(...add3(S0, [0, 0.02, -0.06])).color(wood).pbr(0.55));
      ch.hard.push(H.torus(0.1, 0.007, 22, 5).rot(80, 0, 0).at(...add3(S0, [0, 0, 0.17])).color(wood).pbr(0.55).lod(1));
    } else {
      pox(A.fo, A.fo.prims.slice(-3), Wr, rnd, { boils: 2, r: 0.006 });
      const w = N('weapon', 'foreR', g, { rig: 'weapon', detail: 1 }), d = norm3([0.05, 1, 0.3]);
      w.hard.push(orient(H.cyl(0.011, 0.01, 0.17, 8).at(0, 0.03, 0), g, d).color(0x2a1a10).pbr(0.5));
      w.hard.push(orient(H.sphere(0.014, 8).at(0, -0.06, 0), g, d).color(trim).pbr(0.3, 0.9));
      const b0 = add3(g, mul3(d, 0.12));
      const pts = [b0, add3(b0, [0.02, 0.12, -0.08]), add3(b0, [0.06, 0.16, -0.24]), add3(b0, [0.1, 0.06, -0.36]), add3(b0, [0.14, -0.1, -0.34]), add3(b0, [0.2, -0.18, -0.2]), add3(b0, [0.28, -0.15, -0.08])];
      let parent = 'weapon';
      for (let k = 0; k < 6; k++) {
        const ln = N(`lash${k}`, parent, pts[k], { rig: 'whip', detail: 1 });
        const r0 = 0.008 - k * 0.001, r1 = 0.008 - (k + 1) * 0.001;
        ln.hard.push(H.tube([pts[k], lerp3(pts[k], pts[k + 1], 0.5), pts[k + 1]], [r0, (r0 + r1) / 2, r1], 8, 5).color(k % 2 ? 0x3a2418 : 0x4a3020).pbr(0.7));
        if (k === 5) ln.hard.push(H.tube([pts[6], add3(pts[6], [0.03, 0.01, 0.02])], 0.002, 3, 3).color(CREAM).pbr(0.6).lod(1));
        parent = `lash${k}`;
      }
    }
  }
  rotCostume(B, rnd, skin, { holes: 5, hem: coat, hemY: 0.6, legs: PX.ivory, cuff: 0.3 });
  return { kind: 'troupeA.tamer', attack: 'swing', nodes: finish(N.nodes) };
}

// =====================================================================================
//  beast kit
// =====================================================================================
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function bone(a, b, ra, rb = ra, zHint) { return orient(S.capsule([0, 0, 0], [0, len3(sub3(b, a)), 0], ra, rb), a, sub3(b, a), zHint); }
/** a chain of segment nodes through pts (necks, tails); radii per point; returns the nodes */
function addChain(N, name, parent, pts, radii, sk, opt = {}) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const n = N(`${name}${i}`, i === 0 ? parent : `${name}${i - 1}`, pts[i], { rig: opt.rig, detail: opt.detail ?? 0.8, minRes: opt.minRes });
    const a = pts[i], b = pts[i + 1];
    n.prims.push(sk(S.sphere(radii[i]).at(...a)), sk(bone(a, b, radii[i], radii[i + 1], opt.zHint).blend(0.01)));
    if (i === pts.length - 2 && opt.cap !== false) n.prims.push(sk(S.sphere(radii[i + 1]).at(...b).blend(0.01)));
    if (opt.deco) opt.deco(n, a, b, radii[i], radii[i + 1], i);
    out.push(n);
  }
  return out;
}

// =====================================================================================
//  ROT-LION: a gaunt, mangy circus lion: ribs through patchy tawny hide, a matted dark mane with flies in it, weeping
//  sores and a raw pink flank; a studded red collar with a broken chain-end, a tasselled saddle-cloth; yellowed broken
//  fangs and one milky eye
// =====================================================================================
// rig: body, head, jaw, legs[4] (FL FR BL BR), shins[4], tail[4], flies
function rotLion(def, o = {}) {
  plague({ spine: 0, knee: 0, det: 0.95 });
  const fur = col(o.fur, 0x9a8a4c), mane = col(o.mane, 0x3a2a14), soreC = col(o.sores, 0xa85a5e), collar = col(o.collar, PX.purp);
  const rnd = rng(hashStr((def.id || 'lion') + ':lion'));
  const furD = tone(fur, 0, -0.05, -0.12), raw = 0xc08478;
  const sk = (q) => q.color(fur).bump(0.0025, 60, 'fur').tint(0.22, 9).pbr(0.85);
  const mn = (q) => q.color(mane).bump(0.006, 34, 'fur').tint(0.3, 12).pbr(0.95);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const body = N('body', 'root', [0, 0.52, 0], { rig: 'body', detail: 0.62, minRes: 18 }), bp = body.prims;
  // a deep ribcage, a waist pinched to nothing, bony hips
  bp.push(sk(S.ellipsoid(0.15, 0.17, 0.2).at(0, 0.5, 0.22)));
  bp.push(sk(S.ellipsoid(0.085, 0.085, 0.18).at(0, 0.54, -0.05).blend(0.05)));
  bp.push(sk(S.ellipsoid(0.13, 0.13, 0.15).at(0, 0.53, -0.3).blend(0.06)));
  bp.push(sk(S.capsule([0, 0.6, 0.3], [0, 0.6, -0.4], 0.04).blend(0.04)));                          // the spine ridge
  for (const sx of [1, -1]) {
    bp.push(sk(S.ellipsoid(0.06, 0.13, 0.1).at(sx * 0.1, 0.5, 0.3).blend(0.04)));                      // shoulder blades
    bp.push(sk(S.sphere(0.05).at(sx * 0.1, 0.6, -0.34).blend(0.03)));                                  // hip points
    for (let i = 0; i < 6; i++) bp.push(S.capsule([sx * 0.13, 0.6 - i * 0.012, 0.28 - i * 0.045], [sx * 0.14, 0.38, 0.24 - i * 0.04], 0.009).color(furD).paint(0.006, -0.007));   // the ribs
  }
  bp.push(S.ellipsoid(0.08, 0.06, 0.12).at(-0.13, 0.48, -0.15).color(raw).pbr(0.4).paint(0.01));          // the raw flank
  for (let i = 0; i < 40; i++) { const [q] = surfaceOf(bp.slice(0, 6))([0, 0.5, 0], rdir(rnd, [1, 0.6, 1.4])); const rr = 0.02 + rnd() * 0.035; bp.push(S.sphere(rr).at(...q).color(i % 3 === 0 ? mix(fur, 0x4a3a2a, 0.6) : i % 3 === 1 ? mix(raw, 0x9a6a7a, 0.3) : 0x8a7a6e).bump(0.0008, 90).pbr(0.55).paint(rr * 0.25, -0.003)); }
  for (let i = 0; i < 18; i++) { const [q, n] = surfaceOf(bp.slice(0, 6))([0, 0.5, 0], rdir(rnd, [1, 0.5, 1.4])); boil(body, q, n, 0.012 + rnd() * 0.007, { boilR: soreC, pus: 0xd0c048, raw: 0x8a3a30, pit: 0x2a100c }); }
  pox(body, bp.slice(0, 6), [0, 0.5, 0], rnd, { sores: 6, blotch: 6, r: 0.014, w: [1, 0.5, 1.4] });
  // maggots squirm in the raw flank; the belly has burst and its guts hang down between the legs
  for (let i = 0; i < 9; i++) body.hard.push(H.capsule(0.004, 0.016, 5).rot(rnd() * 180, 0, rnd() * 180).at(-0.2 - rnd() * 0.01, 0.46 + (rnd() - 0.5) * 0.08, -0.15 + (rnd() - 0.5) * 0.14).color(PX.maggot).pbr(0.4).lod(0));
  {
    const [qw, nw] = surfaceOf(bp.slice(0, 3))([0, 0.5, 0.0], [0.15, -1, 0.1]);
    bellyWound(body, qw, nw, 0.05, rnd, { coils: 3 });
  }
  // tumours bulge through the mangy hide; the belly sags in a pendulous, lumpy dewlap
  bp.push(sk(S.ellipsoid(0.12, 0.1, 0.22).at(0, 0.34, 0.02).blend(0.06)));
  lumps(body, bp.slice(0, 6), [0, 0.5, 0], rnd, sk, { n: 14, r: 0.045, cluster: true, w: [1, 0.7, 1.4] });
  rolls(body, bp.slice(0, 6), [0, 0.42, 0.05], [0.33, 0.38], rnd, { fat: fur, arc: 1.6, depth: 0.008, w: 0.008 });
  // the tasselled saddle-cloth, red and gold, draped over the back
  {
    const g = new THREE.PlaneGeometry(0.3, 0.42, 10, 10), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), a = x / 0.15; p.setXYZ(i, Math.sin(a * 1.15) * 0.2, 0.47 + Math.cos(a * 1.15) * 0.2 + 0.006 * Math.sin(y * 30), y - 0.06); }
    g.computeVertexNormals();
    body.hard.push(H.geo(g).color(collar).pbr(0.85).shade((x, y, z) => { const nn = noise3(x * 25, y * 25, z * 25); if (nn > 0.64) return rgb(nn > 0.74 ? 0x1a120c : PX.grime); return y < 0.5 || Math.abs(z + 0.05) > 0.18 ? rgb(PX.mustardC) : Math.sin(z * 40) * Math.sin(x * 40) > 0.6 ? rgb(PX.lime) : null; }));
    for (const sx of [1, -1]) for (let k = 0; k < 4; k++) if (k !== 2) body.hard.push(H.cone(0.012, 0.04, 6).rot(180, 0, 0).at(sx * 0.183, 0.52, -0.25 + k * 0.12).color(PX.mustardC).pbr(0.6).lod(1));
  }
  // legs: long and bony, big paws
  const LEGS = [
    ['FL', 1, [[0.1, 0.5, 0.3], [0.11, 0.27, 0.24], [0.1, 0.07, 0.29], [0.1, 0, 0.33]], [0.065, 0.045, 0.035]],
    ['FR', -1, [[0.1, 0.5, 0.3], [0.11, 0.27, 0.24], [0.1, 0.07, 0.29], [0.1, 0, 0.33]], [0.065, 0.045, 0.035]],
    ['BL', 1, [[0.1, 0.52, -0.34], [0.12, 0.34, -0.2], [0.11, 0.13, -0.38], [0.11, 0, -0.33]], [0.075, 0.045, 0.03]],
    ['BR', -1, [[0.1, 0.52, -0.34], [0.12, 0.34, -0.2], [0.11, 0.13, -0.38], [0.11, 0, -0.33]], [0.075, 0.045, 0.03]],
  ];
  for (const [nm, sx, pts, rr] of LEGS) {
    const lg = addLeg(N, nm, 'root', sx, pts, rr, sk, { detail: 0.55, minRes: 16, muscle: 1.05, foot: { kind: 'claw', len: 0.1, w: 0.05, toes: 4, clawLen: 0.022, spread: 0.32, claw: 0xc8b890 } });
    if (sx < 0 && nm[0] === 'F') { const b = lerp3(lg.K, lg.A, 0.5); boil(lg.lo, [b[0] - 0.035, b[1], b[2]], [-1, 0, 0], 0.01); }
    pox(lg.up, lg.up.prims.slice(0, 2), lerp3(lg.J, lg.K, 0.5), rnd, { sores: 2, blotch: 4, boils: 2, r: 0.013 });
    pox(lg.lo, lg.lo.prims.slice(0, 2), lerp3(lg.K, lg.A, 0.5), rnd, { sores: 1, blotch: 2, boils: 1, r: 0.01 });
    lg.lo.prims.push(S.capsule(lg.A, lg.F, 0.05).color(mix(fur, 0x3a3020, 0.5)).paint(0.03));
  }
  // the neck and the matted mane
  bp.push(sk(S.capsule([0, 0.58, 0.32], [0, 0.66, 0.44], 0.1, 0.085).blend(0.05)));
  bp.push(mn(S.ellipsoid(0.17, 0.19, 0.16).at(0, 0.64, 0.38).blend(0.04)));
  for (let i = 0; i < 26; i++) { const a = rnd() * Math.PI * 2, r0 = 0.15 + rnd() * 0.03; body.hard.push(H.tube([[Math.cos(a) * r0 * 0.8, 0.64 + Math.sin(a) * r0 * 0.9, 0.38], [Math.cos(a) * r0 * 1.05, 0.64 + Math.sin(a) * r0 * 1.0 - 0.04, 0.33], [Math.cos(a) * r0 * 1.05, 0.64 + Math.sin(a) * r0 * 0.9 - 0.12, 0.3]], [0.022, 0.014, 0.004], 8, 5).color(tone(mane, 0, 0, (rnd() - 0.5) * 0.1)).pbr(0.95).lod(1)); }
  // the studded collar and its broken chain
  bp.push(S.torus(0.1, 0.018).rot(70, 0, 0).at(0, 0.6, 0.36).color(collar).pbr(0.6).blend(0.004));
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; body.hard.push(H.cone(0.008, 0.016, 5).rot(0, 0, 0).at(0, 0.008, 0).rot(90, 0, 0).rot(0, 0, a / DEG).rot(70, 0, 0).at(0, 0.6, 0.36).color(0xa8a8a0).pbr(0.3, 0.85).lod(1)); }
  body.hard.push(...chain([0, 0.5, 0.4], [0.02, 0.32, 0.44], 0.012, RUST));
  // the head: heavy brow, broad muzzle, one milky eye, round ears
  const head = N('head', 'body', [0, 0.66, 0.46], { rig: 'head', detail: 0.95, minRes: 22 }), hp = head.prims;
  hp.push(sk(S.ellipsoid(0.095, 0.09, 0.1).at(0, 0.7, 0.52)));
  hp.push(sk(S.ellipsoid(0.07, 0.06, 0.08).at(0, 0.66, 0.62).blend(0.04)));
  hp.push(sk(S.ellipsoid(0.08, 0.02, 0.05).at(0, 0.735, 0.58).blend(0.025)));
  hp.push(S.ellipsoid(0.03, 0.022, 0.02).at(0, 0.695, 0.685).color(0x3a2420).pbr(0.4).blend(0.01));       // the nose pad
  hp.push(S.capsule([0, 0.68, 0.69], [0, 0.65, 0.69], 0.004).color(0x2a1810).cut(0.002));
  for (const sx of [1, -1]) {
    hp.push(sk(S.ellipsoid(0.045, 0.035, 0.03).at(sx * 0.04, 0.655, 0.64).blend(0.02)).color(mix(fur, 0xe8dcc0, 0.4)));   // the whisker pads
    hp.push(S.sphere(0.018).at(sx * 0.045, 0.725, 0.6).color(0x2a1a10).cut(0.006));
    head.hard.push(eyeAt([sx * 0.045, 0.724, 0.594], [sx * 0.3, 0, 1], 0.015, sx > 0 ? { iris: 0xc89a20, white: 0xc8b070, pupilR: 0.2 } : { iris: 0xc8ccc0, white: 0xd8dcd0, pupilR: 0.05 }, 12));
    hp.push(mn(S.ellipsoid(0.03, 0.035, 0.018).rot(0, sx * 30, 0).at(sx * 0.075, 0.79, 0.5).blend(0.012)));
    for (let k = 0; k < 4; k++) head.hard.push(H.tube([[sx * 0.06, 0.66 - k * 0.008, 0.66], [sx * 0.11, 0.66 - k * 0.012, 0.67], [sx * 0.15, 0.65 - k * 0.018, 0.65]], 0.0012, 5, 3).color(0xd8d0c0).pbr(0.6).lod(0));
  }
  // the mane over the brow; two crooked daemon horns pushing up through it; boils on the muzzle
  hp.push(mn(S.ellipsoid(0.12, 0.08, 0.08).at(0, 0.76, 0.46).blend(0.03)));
  // a third eye has split open in the brow, bloodshot and yellow; tumours swell the skull; the lips have rotted back
  hp.push(sk(S.ellipsoid(0.03, 0.026, 0.02).at(0, 0.755, 0.585).blend(0.015)), S.sphere(0.022).at(0, 0.758, 0.6).color(PX.raw).cut(0.006));
  head.hard.push(eyeAt([0, 0.758, 0.592], [0, 0.15, 1], 0.019, { iris: 0xd8c030, white: 0xc8b878, pupilR: 0.12 }, 14));
  lumps(head, hp.slice(0, 3), [0, 0.7, 0.54], rnd, sk, { n: 4, r: 0.022, cluster: true, b: [0, 0.3, 0.2] });
  hp.push(S.ellipsoid(0.055, 0.014, 0.03).at(0, 0.64, 0.64).color(MAWD).cut(0.005));
  for (let i = -3; i <= 3; i++) if (i) head.hard.push(spike([i * 0.012, 0.648, 0.665 - Math.abs(i) * 0.008], [i * 0.1, -1, 0.15], 0.012 + rnd() * 0.012, 0.005, [0xc8b070, 0x8a7a40, 0xd8c890][(i + 3) % 3], [0, 0, 1], 0.15).lod(1));
  head.hard.push(...drip([0.02, 0.63, 0.66], 0.06, PX.slime, 0.004));
  for (const sx of [1, -1]) crookedHorn(head, [sx * 0.05, 0.79, 0.52], [sx * 0.6, 1, 0.3], 0.1, 0.016, [sx * 0.4, -0.3, -1]);
  pox(head, hp.slice(0, 3), [0, 0.68, 0.56], rnd, { boils: 4, sores: 2, r: 0.008, b: [0, 0, 0.6] });
  flyCloud(N, 'head', [0, 0.78, 0.44], 0.16, 7, rnd, 0.007, 0.22);
  // the jaw and its yellow broken fangs
  const jaw = N('jaw', 'head', [0, 0.64, 0.54], { rig: 'jaw', detail: 0.95, minRes: 22 });
  jaw.prims.push(sk(S.ellipsoid(0.055, 0.025, 0.07).at(0, 0.615, 0.6)));
  jaw.prims.push(S.ellipsoid(0.04, 0.012, 0.05).at(0, 0.632, 0.61).color(0x6a2a28).pbr(0.3).blend(0.005));
  for (const sx of [1, -1]) {
    head.hard.push(spike([sx * 0.032, 0.645, 0.665], [0, -1, 0.1], sx > 0 ? 0.04 : 0.018, 0.009, 0xd8c890, [0, 0, 1], 0.1));
    jaw.hard.push(spike([sx * 0.03, 0.625, 0.65], [0, 1, 0.1], 0.03, 0.008, 0xc8b880, [0, 0, 1], 0.1));
  }
  // the tail: thin, a ratty dark tuft
  const TP = [[0, 0.58, -0.4], [0, 0.52, -0.55], [0, 0.42, -0.66], [0, 0.34, -0.72], [0, 0.3, -0.76]];
  const tail = addChain(N, 'tail', 'body', TP, [0.028, 0.022, 0.018, 0.015, 0.012], sk, { rig: 'tail', detail: 0.55 });
  tail[3].prims.push(mn(S.ellipsoid(0.03, 0.05, 0.03).at(0, 0.28, -0.77).blend(0.01)));
  return { kind: 'troupeA.lion', attack: 'bite', nodes: finish(N.nodes) };
}

// =====================================================================================
//  MANGE-BEAR IN A FEZ: a huge dancing bear walking upright, moth-eaten fur in bald patches, a tiny red fez strapped
//  under the chin, a frilled clown ruff, a broken muzzle-cage hanging from one ear, a ball-and-chain on one hind leg
// =====================================================================================
// rig: torso, head, jaw, legs[2], shins[2], arms[2], forearms[2], chain (the ball and chain), tassel
function mangeBear(def, o = {}) {
  plague({ spine: 30, knee: 10, det: 0.95 });
  const fur = col(o.fur, 0x5a4a3a), fezC = col(o.fez, 0x6a2a6e), ruffC = col(o.ruff, PX.ivory);
  const rnd = rng(hashStr((def.id || 'bear') + ':bear'));
  const furL = tone(fur, 0, -0.05, 0.08), bald = 0x8a6a62;
  const sk = (q) => q.color(fur).bump(0.006, 26, 'fur').tint(0.25, 5).pbr(0.92);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const legs = [];
  for (const sx of [1, -1]) legs.push(addLeg(N, sx > 0 ? 'L' : 'R', 'root', sx, [[0.17, 0.8, -0.02], [0.2, 0.46, 0.08], [0.19, 0.12, -0.04], [0.19, 0, 0.06]], [0.15, 0.11, 0.08], sk,
    { detail: 0.37, minRes: 14, muscle: 1.15, foot: { kind: 'claw', len: 0.24, w: 0.1, toes: 5, clawLen: 0.05, spread: 0.22, claw: 0x2a241c } }));
  const torso = N('torso', 'root', [0, 0.82, 0], { rig: 'torso', detail: 0.4, minRes: 14 }), tp = torso.prims;
  tp.push(sk(S.ellipsoid(0.3, 0.22, 0.26).at(0, 0.88, -0.02)));
  tp.push(sk(S.ellipsoid(0.33, 0.3, 0.3).at(0, 1.08, 0.04).blend(0.08)));
  tp.push(sk(S.ellipsoid(0.32, 0.26, 0.26).at(0, 1.34, 0.0).blend(0.08)));
  tp.push(sk(S.ellipsoid(0.2, 0.12, 0.18).at(0, 1.52, -0.08).blend(0.08)));                 // the hump
  tp.push(S.ellipsoid(0.22, 0.26, 0.12).at(0, 1.1, 0.22).color(furL).paint(0.05));
  // moth-eaten: bald patches of grey-pink skin, scabs
  for (let i = 0; i < 20; i++) { const [q, n] = surfaceOf(tp.slice(0, 4))([0, 1.1, 0], rdir(rnd, [1, 1.3, 1])); tp.push(S.sphere(0.035 + rnd() * 0.04).at(...add3(q, mul3(n, -0.004))).color(bald).bump(0.001, 80).pbr(0.6).paint(0.012, -0.004)); boil(torso, q, n, 0.012 + rnd() * 0.01); if (i % 3 === 0) sore(torso, add3(q, mul3(n, 0.0)), 0.016); }
  {
    const [qw, nw] = surfaceOf(tp.slice(0, 4))([0, 1.05, 0], [0.1, -0.15, 1]);
    bellyWound(torso, qw, nw, 0.09, rnd, { coils: 4 });
    flyCloud(N, 'torso', add3(qw, [0, 0.1, 0.12]), 0.3, 10, rnd, 0.012, 0.4);
  }
  // a pendulous gut and tumours bulging through the mange
  tp.push(sk(S.ellipsoid(0.26, 0.2, 0.2).at(0, 0.86, 0.16).blend(0.1)));
  lumps(torso, tp.slice(0, 4), [0, 1.1, 0], rnd, sk, { n: 9, r: 0.06, cluster: true });
  // the frilled clown ruff
  const nk = [0, 1.55, 0.04];
  for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; torso.hard.push(H.sphere(0.06, 8).scale(0.45, 0.85, 1).rot(0, a / DEG, 0).at(nk[0] + Math.sin(a) * 0.17, nk[1] + (i % 2) * 0.01, nk[2] + Math.cos(a) * 0.15).color(i % 3 === 2 ? PX.lime : i % 2 ? ruffC : mix(ruffC, PX.grime, 0.35)).pbr(0.9).lod(1)); }
  torso.hard.push(H.torus(0.17, 0.05, 18, 6).rot(90, 0, 0).scale(1, 1, 0.5).at(...nk).color(ruffC).pbr(0.85).from(2));
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.3; torso.hard.push(...bell([nk[0] + Math.sin(a) * 0.22, nk[1] - 0.01, nk[2] + Math.cos(a) * 0.2], 0.018, 0x6a5a2a, false).map((h) => h.shade(rusty(0x7a6a32, 60, 0.6)).lod(1))); }
  // an imp rides the bear's hump, hauling on the fez strap
  rideImp(N, 'humpImp', 'torso', [-0.2, 1.62, -0.12], 0.07, rnd, { skin: PX.mauve, hat: PX.mustardC, hat2: PX.purp }, { hat: 'jester', arms: ['up', 'fwd'], horns: 2, eyes: 1, tongue: true, detail: 0.7 }, 30, -10);
  // the head: broad skull, small eyes, a long snout, round ears; the fez; the broken muzzle-cage
  const head = N('head', 'torso', [0, 1.6, 0.04], { rig: 'head', detail: 0.66, minRes: 20 }), hp = head.prims;
  hp.push(sk(S.ellipsoid(0.15, 0.14, 0.15).at(0, 1.72, 0.06)));
  hp.push(sk(S.ellipsoid(0.08, 0.07, 0.1).at(0, 1.68, 0.2).blend(0.05)).color(mix(fur, 0xa88a6a, 0.5)));
  hp.push(S.ellipsoid(0.04, 0.03, 0.03).at(0, 1.7, 0.29).color(0x1a1412).pbr(0.3).blend(0.01));
  for (const sx of [1, -1]) {
    hp.push(sk(S.sphere(0.05).at(sx * 0.11, 1.84, 0.02).blend(0.03)));
    hp.push(S.sphere(0.03).at(sx * 0.11, 1.845, 0.05).color(bald).cut(0.01));
    hp.push(S.sphere(0.016).at(sx * 0.06, 1.76, 0.17).color(0x1a100c).cut(0.006));
    head.hard.push(glowEye([sx * 0.06, 1.76, 0.163], 0.011, 0x2a1a0e, 0.05));
  }
  hp.push(S.sphere(0.05).at(0.08, 1.8, 0.13).color(bald).paint(0.01));
  // one great bulging eye has swallowed the left side of the face; tumours crowd the skull; the lips have rotted to a grin
  hp.push(sk(S.ellipsoid(0.055, 0.05, 0.04).at(0.05, 1.77, 0.15).blend(0.03)), S.sphere(0.04).at(0.055, 1.775, 0.18).color(PX.raw).cut(0.01));
  head.hard.push(eyeAt([0.055, 1.775, 0.17], [0.2, 0.1, 1], 0.034, { iris: 0xd8c030, white: 0xc8b878, pupilR: 0.16 }, 16));
  lumps(head, hp.slice(0, 2), [0, 1.74, 0.06], rnd, sk, { n: 5, r: 0.035, cluster: true, b: [0, 0.4, 0] });
  hp.push(S.ellipsoid(0.07, 0.016, 0.03).at(0, 1.665, 0.25).color(MAWD).cut(0.006));
  for (let i = -3; i <= 3; i++) head.hard.push(spike([i * 0.016, 1.678, 0.27 - Math.abs(i) * 0.012], [i * 0.08, -1, 0.15], 0.018 + rnd() * 0.012, 0.007, [0xc8b070, 0x8a7a40, 0xd8c890][(i + 3) % 3], [0, 0, 1], 0.15).lod(1));
  head.hard.push(...drip([0.03, 1.64, 0.27], 0.08, PX.slime, 0.006));
  pox(head, hp.slice(0, 2), [0, 1.72, 0.08], rnd, { boils: 4, sores: 2, r: 0.012, b: [0, 0, 0.5] });
  crookedHorn(head, [-0.08, 1.83, 0.1], [-0.5, 1, 0.2], 0.14, 0.022, [-0.5, -0.3, -0.8]);
  const fz = [0.02, 1.86, 0.06];
  head.hard.push(H.lathe([[0.001, 0.07], [0.04, 0.07], [0.048, 0.0], [0.001, 0.0]], 14).rot(-8, 0, 10).at(...fz).color(fezC).pbr(0.9).shade((x, y, z) => (noise3(x * 70, y * 70, z * 70) > 0.6 ? rgb(PX.grime) : null)));
  head.hard.push(H.torus(0.14, 0.004, 22, 4).rot(0, 90, 0).scale(1, 1.2, 0.9).at(0, 1.72, 0.09).color(0x2a1a10).pbr(0.6).lod(1));
  const ts = N('tassel', 'head', add3(fz, [0.0, 0.07, 0]), { rig: 'tassel', detail: 1 });
  ts.hard.push(H.tube([add3(fz, [0, 0.07, 0]), add3(fz, [0.03, 0.065, -0.02]), add3(fz, [0.05, 0.03, -0.03])], 0.003, 6, 3).color(0x1a1a1a).lod(1), H.cone(0.012, 0.04, 6).rot(180, 0, 0).at(...add3(fz, [0.05, 0.01, -0.03])).color(0x1a1a1a).pbr(0.9));
  // the muzzle-cage: iron hoops and bars hanging broken from the left ear
  for (let k = 0; k < 3; k++) head.hard.push(H.torus(0.06, 0.004, 14, 4).rot(0, 0, 70 - k * 10).at(0.17 + k * 0.01, 1.66 - k * 0.04, 0.1 + k * 0.01).color(RUST).pbr(0.7, 0.45));
  for (let k = 0; k < 4; k++) head.hard.push(rod([0.15, 1.72, 0.06 + k * 0.03], [0.2, 1.58, 0.06 + k * 0.035], 0.004, 0.004, 4).color(IRON).pbr(0.5, 0.7).lod(1));
  const jaw = N('jaw', 'head', [0, 1.66, 0.15], { rig: 'jaw', detail: 0.8, minRes: 20 });
  jaw.prims.push(sk(S.ellipsoid(0.06, 0.03, 0.08).at(0, 1.64, 0.2)));
  jaw.prims.push(S.ellipsoid(0.045, 0.012, 0.06).at(0, 1.656, 0.21).color(0x7a3a38).blend(0.005));
  for (const sx of [1, -1]) jaw.hard.push(spike([sx * 0.03, 1.66, 0.25], [0, 1, 0.1], 0.025, 0.008, 0xd8c8a0, [0, 0, 1], 0.1).lod(1));
  // arms up in a dance, great clawed paws
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', Sp = [sx * 0.28, 1.42, 0.0], El = [sx * 0.42, 1.24, 0.14], Wr = [sx * 0.38, 1.4, 0.32];
    const { up, fo } = addArm(N, nm, 'torso', Sp, El, Wr, [0.11, 0.085, 0.07], sk, { detail: 0.4, minRes: 14 });
    up.prims.push(sk(S.ellipsoid(0.1, 0.13, 0.1).at(...lerp3(Sp, El, 0.4)).blend(0.04)));
    fo.prims.push(sk(S.ellipsoid(0.08, 0.08, 0.06).at(...add3(Wr, [0, 0.02, 0.04])).blend(0.04)));
    for (let k = 0; k < 5; k++) fo.hard.push(spike(add3(Wr, [(k - 2) * 0.026 * sx, 0.06, 0.08]), [0, 0.5, 1], 0.06, 0.012, 0x2a241c, [0, -1, 0], 0.4));
    if (sx > 0) { const [q, n] = surfaceOf(up.prims)(lerp3(Sp, El, 0.5), [1, 0.2, 0.3]); up.prims.push(S.sphere(0.05).at(...q).color(bald).paint(0.012)); void n; }
  }
  // the ball and chain on the right hind leg
  const lgR = legs[1], ank = lerp3(lgR.K, lgR.A, 0.88);
  lgR.lo.prims.push(S.torus(0.09, 0.018).at(...ank).color(RUST).pbr(0.7, 0.45).blend(0.004));
  const ch = N('chain', 'shinR', ank, { rig: 'chain', detail: 1 }), ball = [-0.34, 0.11, -0.22];
  ch.hard.push(...chain(add3(ank, [-0.05, -0.04, -0.03]), add3(ball, [0.06, 0.04, 0.04]), 0.02, RUST));
  ch.hard.push(H.sphere(0.11, 16).at(...ball).color(0x2a2624).pbr(0.75, 0.45).shade(rusty(0x2a2624, 30, 0.6)).lod(1), H.sphere(0.11, 8).at(...ball).color(0x4a3020).pbr(0.75, 0.45).from(2));
  for (let k = 0; k < 7; k++) { const n = rdir(rng(k + 31)); ch.hard.push(spike(add3(ball, mul3(n, 0.1)), n, 0.05, 0.016, 0x5a3a24, [0, 1, 0], 0).lod(1)); }
  return { kind: 'troupeA.bear', attack: 'claw', nodes: finish(N.nodes) };
}

// =====================================================================================
//  CAROUSEL HORSE-ARCHER: a painted carousel horse come to life, white with a gilt carved mane and a flowing carved
//  tail, a red-and-gold saddle and garlands, glass eyes, carved hooves; the brass barley-sugar pole still runs up through
//  it, snapped off above the rider's head; the rider is a slim showman in a blue spangled jacket with a short bow
// =====================================================================================
// rig: body, mneck[2], mhead, legs[4] (FL FR BL BR), shins[4], tail[3]; the rider: torso, head, arms, forearms, hands, weapon
function makeRider(def, ro, f = 1) {
  const rdesc = { ...ro, body: 'humanoid', pose: 'riding', alt: undefined, scale: undefined };
  const desc = humanoid({ ...(def || {}), id: `${(def && def.id) || 'troupe'}:rider` }, rdesc);
  return { desc, P: proportions(rdesc), f };
}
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
const RIDER_DET = { rider: 0.45, r_legL: 0.4, r_legR: 0.4, r_shinL: 0.4, r_shinR: 0.4, r_head: 0.4, r_handL: 0.4, r_handR: 0.4 };
function coarseRider(nodes, k = 1) { for (const n of nodes) if (n.name === 'rider' || n.name.startsWith('r_')) n.detail = (n.detail ?? 1) * (RIDER_DET[n.name] ?? 0.55) * k; }
function carouselArcher(def, o = {}) {
  plague({ spine: 0, knee: 0 });
  const paint = col(o.mount, PX.ivory), saddle = col(o.saddle, 0x6a2a6e), pole = col(o.pole, 0x8a6a2a);
  const rnd = rng(hashStr((def.id || 'carousel') + ':carousel'));
  const grain = 0x6a5034, gilt = 0x9a7a3a;
  const wood = (q, c0 = paint) => q.color(c0).bump(0.0012, 40, 'noise').tint(0.2, 8).pbr(0.6, 0.02);
  const rotWood = (node, prims, c, n, r = 0.02) => { const sf = surfaceOf(prims); for (let i = 0; i < n; i++) { const [q] = sf(c, rdir(rnd, [1, 1, 1.5])); const rr = r * (0.6 + rnd()); node.prims.push(S.sphere(rr).at(...q).color(i % 3 === 0 ? 0x5a7a2a : i % 3 === 1 ? grain : 0x3a2a1a).pbr(0.85).paint(rr * 0.4, -rr * 0.15)); } };
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const BO = [0, 0.74, 0], body = N('body', 'root', BO, { rig: 'body', detail: 0.38, minRes: 16 }), bp = body.prims;
  // the barrel and haunches, carved smooth and painted; chipped to bare grain here and there
  bp.push(wood(S.ellipsoid(0.15, 0.16, 0.36).at(0, 0.74, 0.0)));
  bp.push(wood(S.ellipsoid(0.15, 0.17, 0.16).at(0, 0.78, 0.24).blend(0.06)));
  bp.push(wood(S.ellipsoid(0.16, 0.17, 0.18).at(0, 0.78, -0.24).blend(0.06)));
  for (let i = 0; i < 10; i++) { const [q] = surfaceOf(bp.slice(0, 3))([0, 0.76, 0], rdir(rnd, [1, 1, 1.6])); bp.push(S.sphere(0.012 + rnd() * 0.018).at(...q).color(grain).pbr(0.8).paint(0.004, -0.002)); }
  rotWood(body, bp.slice(0, 3), [0, 0.76, 0], 48, 0.032);
  for (let i = 0; i < 8; i++) { const [q] = surfaceOf(bp.slice(0, 3))([0, 0.76, 0], rdir(rnd, [1, 0.3, 1.5], [0, -0.8, 0])); bp.push(S.ellipsoid(0.05, 0.03, 0.05).at(...q).color(0x6a7a32).pbr(0.9).paint(0.02)); }
  // the painted wood has split along the flank: something wet lives inside it now
  {
    const [qw, nw] = surfaceOf(bp.slice(0, 3))([0, 0.74, -0.05], [1, -0.4, 0.1]);
    bellyWound(body, qw, nw, 0.05, rnd, { coils: 2 });
    for (let i = 0; i < 6; i++) body.hard.push(H.capsule(0.004, 0.016, 5).rot(rnd() * 180, 0, rnd() * 180).at(qw[0] + 0.01, qw[1] + (rnd() - 0.5) * 0.06, qw[2] + (rnd() - 0.5) * 0.08).color(PX.maggot).pbr(0.4).lod(0));
  }
  // the saddle and its saddle-cloth, red and gold; a garland of flowers across the chest
  bp.push(S.ellipsoid(0.18, 0.1, 0.16).at(0, 0.88, -0.03).color(saddle).pbr(0.5).paint(0.004, 0.012));
  bp.push(S.ellipsoid(0.185, 0.03, 0.17).at(0, 0.83, -0.03).color(GOLD).pbr(0.35, 0.7).paint(0.003, 0.012));
  body.hard.push(H.lathe([[0.001, 0.0], [0.11, 0.0], [0.12, 0.02], [0.1, 0.035], [0.001, 0.03]], 18).scale(0.85, 1, 1.15).at(0, 0.9, -0.04).color(saddle).pbr(0.45));
  body.hard.push(H.torus(0.04, 0.012, 10, 5, Math.PI).rot(90, 0, 0).at(0, 0.93, 0.08).color(GOLD).pbr(0.3, 0.85));
  for (let i = 0; i < 12; i++) { const a = -1.2 + i * 0.2, q = [Math.sin(a) * 0.15, 0.73 - Math.cos(a * 0.9) * 0.02, 0.3 + Math.cos(a) * 0.08]; body.hard.push(H.sphere(0.018, 7).at(...q).color([0x6a4a3a, 0xb8a040, 0x8a5a6a, 0x5a6a2a][i % 4]).pbr(0.9).lod(1)); }
  body.hard.push(H.tube([[0.15, 0.75, 0.3], [0, 0.71, 0.38], [-0.15, 0.75, 0.3]], 0.012, 12, 5).color(0x3a7a3a).pbr(0.8).from(2));
  // the barley-sugar pole through the body, snapped below the belly and above the rider's head
  const pc = [0, 0.0, 0.02], rp = rusty(pole, 50, 0.55), twist = (x, y, z) => (Math.sin(Math.atan2(z - pc[2], x) * 2 + y * 55) > 0 ? rp(x, y, z) : rgb(tone(pole, 0, 0, -0.18)));
  body.hard.push(H.cyl(0.022, 0.022, 1.32, 12).at(0, 1.07, 0.02).color(pole).pbr(0.6, 0.6).shade(twist));
  body.hard.push(H.cone(0.022, 0.06, 7).rot(0, 0, 8).at(0, 1.76, 0.02).color(pole).pbr(0.25, 0.9).lod(1));
  body.hard.push(H.sphere(0.04, 12).scale(1, 0.8, 1).at(0, 1.6, 0.02).color(gilt).pbr(0.3, 0.9));
  body.hard.push(H.torus(0.035, 0.01, 12, 5).rot(90, 0, 0).at(0, 1.55, 0.02).color(gilt).pbr(0.3, 0.9).lod(1));
  body.hard.push(H.cone(0.022, 0.05, 7).rot(180, 0, 0).at(0, 0.39, 0.02).color(pole).pbr(0.25, 0.9));
  // the neck, arched high, and the carved gilt mane
  const NK = [[0, 0.82, 0.3], [0, 1.0, 0.4], [0, 1.15, 0.46]];
  const necks = addChain(N, 'mneck', 'body', NK, [0.1, 0.075, 0.06], (q) => wood(q), { rig: 'mneck', detail: 0.6, cap: false });
  for (let i = 0; i < 9; i++) { const t = i / 8, q = add3(lerp3(add3(NK[0], [0, 0.08, -0.05]), add3(NK[2], [0, 0.07, -0.04]), t), [0, 0, 0]); necks[t < 0.5 ? 0 : 1].hard.push(H.tube([q, add3(q, [0.05 * (i % 2 ? 1 : -1), 0.01, -0.05]), add3(q, [0.06 * (i % 2 ? 1 : -1), -0.06, -0.06]), add3(q, [0.03 * (i % 2 ? 1 : -1), -0.08, -0.03])], [0.022, 0.016, 0.01, 0.003], 10, 6).color(gilt).pbr(0.3, 0.85)); }
  // the head: long, flaring nostrils, glass eyes, pricked ears, a red bridle studded with gold
  const head = N('mhead', 'mneck1', NK[2], { rig: 'mhead', detail: 0.72, minRes: 20 }), hp = head.prims;
  hp.push(wood(S.ellipsoid(0.06, 0.07, 0.08).at(0, 1.18, 0.5)));
  hp.push(wood(bone([0, 1.16, 0.52], [0, 1.03, 0.68], 0.05, 0.04).blend(0.03)));
  hp.push(wood(S.ellipsoid(0.042, 0.04, 0.045).at(0, 1.02, 0.69).blend(0.02)));
  rotWood(head, hp.slice(0, 3), [0, 1.12, 0.58], 6, 0.015);
  for (const sx of [1, -1]) {
    hp.push(S.sphere(0.014).at(sx * 0.026, 1.03, 0.725).color(0x5a1a1a).cut(0.005));
    hp.push(wood(S.sphere(0.017).at(sx * 0.03, 1.035, 0.715).blend(0.008)));
    head.hard.push(eyeAt([sx * 0.048, 1.15, 0.55], [sx * 1, 0.1, 0.4], 0.014, { iris: 0xa8c030, white: 0xc8c090, pupilR: 0.18 }, 12));
    head.hard.push(H.cone(0.02, 0.07, 8).rot(-15, 0, sx * -12).at(sx * 0.03, 1.27, 0.47).color(paint).pbr(0.35));
  }
  hp.push(S.ellipsoid(0.025, 0.008, 0.03).at(0, 0.995, 0.71).color(0x6a1a1a).cut(0.004));
  hp.push(S.torus(0.05, 0.007).rot(0, 90, 0).rot(0, 0, 0).at(0, 1.07, 0.62).color(saddle).paint(0.002, 0.004));
  hp.push(S.cyl(0.058, 0.012).rot(65, 0, 0).at(0, 1.13, 0.55).color(saddle).paint(0.002, 0.004));
  for (const sx of [1, -1]) head.hard.push(H.sphere(0.01, 7).at(sx * 0.055, 1.09, 0.6).color(gilt).pbr(0.3, 0.9).lod(1));
  head.hard.push(H.tube([[0, 1.26, 0.47], [0, 1.24, 0.53], [0.02, 1.2, 0.56]], [0.02, 0.016, 0.006], 8, 5).color(gilt).pbr(0.3, 0.85));
  // legs: the carousel's prance, front legs tucked high, hind legs reaching; carved gilt hooves
  const LEGS = [
    ['FL', 1, [[0.08, 0.68, 0.28], [0.09, 0.52, 0.42], [0.09, 0.36, 0.34], [0.09, 0.3, 0.4]]],
    ['FR', -1, [[0.08, 0.68, 0.28], [0.09, 0.48, 0.38], [0.09, 0.3, 0.38], [0.09, 0.22, 0.44]]],
    ['BL', 1, [[0.09, 0.72, -0.28], [0.1, 0.5, -0.24], [0.09, 0.3, -0.42], [0.09, 0.12, -0.5]]],
    ['BR', -1, [[0.09, 0.72, -0.28], [0.1, 0.48, -0.22], [0.09, 0.28, -0.38], [0.09, 0.08, -0.44]]],
  ];
  head.hard.push(...drip([0.0, 0.99, 0.71], 0.05, PX.slime, 0.004));
  for (const sx of [1, -1]) crookedHorn(head, [sx * 0.03, 1.24, 0.53], [sx * 0.3, 1, 0.5], 0.07, 0.012, [sx * 0.2, -0.2, 1]);
  for (const [nm, sx, pts] of LEGS) {
    const X = sideX(sx), [J, K, A, F] = pts.map(X);
    const up = N(`leg${nm}`, 'body', J, { rig: 'legs', detail: 0.55, minRes: 16 }), lo = N(`shin${nm}`, `leg${nm}`, K, { rig: 'shins', detail: 0.55, minRes: 16 });
    up.prims.push(wood(S.capsule(J, K, 0.06, 0.035)), wood(S.ellipsoid(0.06, 0.1, 0.07).at(...lerp3(J, K, 0.3)).blend(0.03)), wood(S.sphere(0.036).at(...K).blend(0.01)));
    lo.prims.push(wood(S.sphere(0.034).at(...K)), wood(S.capsule(K, A, 0.03, 0.022).blend(0.01)), wood(S.sphere(0.027).at(...A).blend(0.008)), wood(S.capsule(A, F, 0.022, 0.02).blend(0.008)));
    lo.hard.push(orient(H.cyl(0.026, 0.032, 0.04, 10), F, norm3(sub3(F, A))).color(gilt).pbr(0.6, 0.6).shade(rusty(gilt, 90, 0.6)));
    rotWood(up, up.prims.slice(0, 2), lerp3(J, K, 0.4), 5, 0.02); rotWood(lo, lo.prims.slice(1, 3), lerp3(K, A, 0.5), 4, 0.016);
    lo.prims.push(S.capsule(A, F, 0.03).color(0x5a6a2a).pbr(0.9).paint(0.012));
    up.hard.push(rod(J, K, 0.05, 0.034, 6).color(paint).pbr(0.35).far());
    lo.hard.push(rod(K, A, 0.03, 0.022, 5).color(paint).pbr(0.35).far(), rod(A, F, 0.022, 0.02, 5).color(paint).pbr(0.35).far());
    lo.hard.push(orient(H.torus(0.028, 0.006, 10, 4).rot(90, 0, 0), lerp3(A, F, 0.6), norm3(sub3(F, A))).color(gilt).pbr(0.3, 0.9).lod(1));
  }
  // the carved tail, flowing in gilt and white
  const TP = [[0, 0.82, -0.36], [0, 0.78, -0.46], [0, 0.62, -0.52], [0, 0.44, -0.5]];
  const tail = addChain(N, 'tail', 'body', TP, [0.04, 0.05, 0.045, 0.02], (q) => wood(q, gilt).pbr(0.3, 0.8), { rig: 'tail', detail: 0.5 });
  for (let k = 0; k < 4; k++) tail[1].hard.push(H.tube([add3(TP[1], [(k - 1.5) * 0.02, 0, 0]), add3(TP[2], [(k - 1.5) * 0.035, 0.02, -0.03]), add3(TP[3], [(k - 1.5) * 0.04, -0.02, -0.02])], [0.012, 0.01, 0.003], 10, 5).color(paint).pbr(0.35).lod(1));
  // the rider: a slim showman in a blue spangled jacket with a short bow
  const nodes = finish(N.nodes);
  const ro = o.rider && typeof o.rider === 'object' ? o.rider : { species: 'human', skin: PX.mauve, cloth: col(o.cloth, PX.ochre), cloth2: PX.purp, trim: PX.lime, outfit: 'doublet', hat: 'plumed', gut: 0.8, weapon: o.weapon || 'bow' };
  const R = makeRider(def, ro, 0.92);
  const extra = seatRider(nodes, R, 'body', BO, [0, 0.9, -0.03], { legL: [-35, 0, 40], legR: [-35, 0, -40], shinL: [55, 0, -18], shinR: [55, 0, 18] });
  // the rider is a plague cultist: horns through the hat brim, boils on the face and the bare paunch
  {
    const rh = nodes.find((n) => n.name === 'r_head'), rt = nodes.find((n) => n.name === 'r_torso');
    if (rh) {
      // the stock face goes: a plague head (lumpy skull, sunken odd eyes, a bulb nose, a rotten grin) under the hat
      const hair = nodes.find((n) => n.name === 'r_hair');
      if (hair) hair.prims = [];
      rh.prims = []; rh.hard = flat(rh.hard).filter((q) => pieceCentre(q)[1] > 0.045);
      const T = rigOf(); T('rtmp', null, [0, 0, 0]);
      const Hh = humanHead(T, 'rtmp', [0, -0.075, -0.004], { c: [0, -0.012, 0.014], s: 1.12, big: 1, sk: skinF(PX.mauve), skin: PX.mauve, nose: 'bulb', noseC: PX.blotch, mouth: 'grin', hair: { style: 'bald' }, eye: { iris: 0xd8c030 }, detail: 1 }, 'rface', 'head');
      rotHead(Hh, { tusks: 0.014, pox: 2, sores: 1, bags: true, drool: 0.02 }, rnd);
      rh.prims.push(...Hh.hd.prims); rh.hard.push(...Hh.hd.hard);
      for (const sx of [1, -1]) crookedHorn(rh, [sx * 0.03, 0.045, 0.01], [sx * 0.7, 1, 0.1], 0.06, 0.009, [sx * 0.3, -0.3, -1]);
      rh.rot = [-16, 0, 0];
    }
    if (rt) rt.rot = [24, 0, 0];
    if (rt) for (let i = 0; i < 6; i++) { const n = rdir(rnd, [1, 0.6, 0.4], [0, 0, 1]); boil(rt, add3([0, 0.12, 0.02], mul3(n, 0.11)), n, 0.008); }
  }
  coarseRider(nodes, 0.5);
  return { ...extra, kind: 'troupeA.carousel', mounted: true, nodes };
}

// =====================================================================================
//  animation
// =====================================================================================
const one = (x) => (Array.isArray(x) ? x[0] : x);
const bellK = (k) => Math.sin(clamp(k) * Math.PI);
/** two-legged walk; returns the gait phase */
function walk2(rig, c, base, rate, amp, bend, sway = 0) {
  const { R } = base, L = rig.legs || [], Sh = rig.shins || [], k = c.moving ? 1 : 0, gait = c.t * rate + (c.phase || 0);
  for (let i = 0; i < 2; i++) {
    const sg = i ? -1 : 1;
    R(L[i], -Math.sin(gait) * sg * amp * k, 0, sg * sway * k);
    R(Sh[i], k * (0.08 + Math.max(0, Math.cos(gait) * sg) * bend));
  }
  return gait;
}
/** topple backwards (dir -1) or forwards (dir 1) and rest `lift` above the ground; sink once long dead */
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
/** the flames flicker: a jitter of height and lean */
function flicker(list, t, ph, on = true) {
  (list || []).forEach((f, i) => {
    f.visible = on;
    const q = t * 13 + ph + i * 2.1, sy = 1 + Math.sin(q) * 0.12 + Math.sin(q * 2.7) * 0.08;
    f.scale.set(1 - (sy - 1) * 0.5, sy, 1 - (sy - 1) * 0.5);
  });
}
/** the stock walk and breathing for a performer, with the arms left to the caller; returns { gait, k, idle } */
function perfBase(rig, c, base, rate = 6, amp = 0.42, bend = 0.7) {
  const gait = walk2(rig, c, base, rate, amp, bend), k = c.moving ? 1 : 0, idle = Math.sin(c.t * 1.5 + (c.phase || 0));
  base.R(rig.torso, 0.03 * k + idle * 0.012, Math.sin(gait) * 0.08 * k, Math.sin(gait) * 0.03 * k);
  base.R(rig.head, idle * 0.02, Math.sin(c.t * 0.6 + (c.phase || 0) * 2) * 0.2 * (1 - k), 0);
  return { gait, k, idle };
}
/** the usual arm swing of a walk on arm i (0 left, 1 right) */
function armSwing(base, rig, i, gait, k, amp = 0.35, fore = -0.25) {
  const sg = i ? -1 : 1;
  base.R((rig.arms || [])[i], Math.sin(gait) * sg * amp * k, 0, 0); base.R((rig.forearms || [])[i], fore - Math.max(0, Math.sin(gait) * sg) * 0.2 * k);
}

/** the fire-eater: a loose swagger, torches waved; on the attack he rears back, puts the torch to his lips and spits a gout of fire */
function fireAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk;
  const A = rig.arms || [], F = rig.forearms || [];
  const { gait, k, idle } = perfBase(rig, c, base, 6.2, 0.42, 0.7);
  R(A[0], Math.sin(gait) * 0.3 * k + Math.sin(t * 1.1 + ph) * 0.1, 0, 0.1 + Math.sin(t * 0.8 + ph) * 0.08); R(F[0], -0.1 + Math.sin(t * 1.3 + ph) * 0.1);
  let ra = Math.sin(t * 0.9 + ph) * 0.05, rf = 0, hx = 0, tx = 0.03 * k + idle * 0.012, g = -1;
  if (a >= 0) {
    hx = keys(a, [[0, 0], [0.3, -0.4], [0.5, 0.2], [0.8, 0.15], [1, 0]]);
    tx = keys(a, [[0, 0], [0.3, -0.18], [0.5, 0.22], [0.8, 0.18], [1, 0]]);
    ra = keys(a, [[0, 0], [0.3, 0.1], [0.5, -0.15], [1, 0]]); rf = keys(a, [[0, 0], [0.3, -0.2], [0.5, 0.1], [1, 0]]);
    g = a > 0.42 && a < 0.92 ? (a - 0.42) / 0.5 : -1;
  }
  R(A[1], ra, 0, 0); R(F[1], rf);
  R(rig.torso, tx, Math.sin(gait) * 0.08 * k, 0);
  R(rig.head, hx + idle * 0.02, a >= 0 ? 0 : Math.sin(t * 0.6 + ph * 2) * 0.15 * (1 - k), 0);
  const dead = c.dead > 0;
  flicker(rig.flames, t, ph, !(c.dead > 0.6));
  const gt = one(rig.gout);
  if (gt) { show(gt, g >= 0 && !dead, g >= 0 ? (g < 0.25 ? g / 0.25 : 1 - smooth((g - 0.7) / 0.3) * 0.7) : 0); if (g >= 0) gt.scale.z = gt.scale.x * (1 + Math.sin(t * 30) * 0.08); }
  if (dieHeavy(inner, c, s, 0.08)) return;
  inner.position.y = k * Math.abs(Math.sin(gait)) * 0.018 * s;
  inner.position.z = (a >= 0 ? keys(a, [[0, 0], [0.3, -0.03], [0.5, 0.05], [1, 0]]) : 0) * s;
}

/** the iron-lifter: walks with the barbell held high, pumps it at rest; the attack brings it crashing down two-handed */
function ironAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk;
  const A = rig.arms || [], F = rig.forearms || [];
  const gait = walk2(rig, c, base, 4.6, 0.32, 0.55, 0.05), k = c.moving ? 1 : 0;
  const press = (1 - k) * Math.max(0, Math.sin(t * 0.7 + ph)) ** 3;     // now and then a slow press: elbows bend, then lock out
  let ax = 0, fx = 0, tx = 0.02, hz = 0;
  if (a >= 0) {
    ax = keys(a, [[0, 0], [0.32, -0.3], [0.52, 2.3], [0.7, 2.2], [1, 0]]);
    fx = keys(a, [[0, 0], [0.32, 0.45], [0.52, -0.1], [1, 0]]);
    tx = keys(a, [[0, 0.02], [0.32, -0.18], [0.52, 0.45], [0.7, 0.4], [1, 0.02]]);
  } else { fx = press * 1.1; ax = press * -0.25 + Math.sin(gait) * 0.04 * k; hz = Math.sin(gait) * 0.04 * k; }
  for (const i of [0, 1]) { R(A[i], ax, 0, (i ? -1 : 1) * press * 0.1); R(F[i], fx); }
  R(rig.torso, tx, Math.sin(gait) * 0.06 * k, hz);
  R(rig.head, -0.05 * press - (a >= 0 ? bellK(a) * 0.15 : 0), Math.sin(t * 0.5 + ph) * 0.15 * (1 - k), 0);
  const W = one(rig.weapon);
  if (c.dead > 0) {
    const e = smooth(c.dead * 1.4);
    for (const i of [0, 1]) { R(A[i], 0.4 * e, 0, (i ? -1 : 1) * 0.6 * e); R(F[i], 0.4 * e); }
    if (W) shed(W, e, 0.1, -0.8, 0.5, 0.6, 0, 0.3);
    dieHeavy(inner, c, s, 0.12, 1.3);
    return;
  }
  if (W) { R(W); base.P(W); }
  inner.rotation.x = 0; inner.rotation.z = 0;
  inner.position.y = k * Math.abs(Math.sin(gait)) * 0.015 * s;
  inner.position.z = (a >= 0 ? keys(a, [[0, 0], [0.32, -0.04], [0.52, 0.08], [1, 0]]) : 0) * s;
}

/** the sword-swallower: head tipped back under the raised rapier, lowering it towards his lips; a whirling two-blade cut */
function swordAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk;
  const A = rig.arms || [], F = rig.forearms || [];
  const { gait, k } = perfBase(rig, c, base, 5.4, 0.36, 0.6);
  const sw = (1 - k) * (0.5 + 0.5 * Math.sin(t * 0.8 + ph));            // the slow swallow: the blade sinks, then rises
  let rA = [-0.08 * sw, 0, 0], rF = 0.12 * sw, lA = [Math.sin(gait) * 0.25 * k, 0, 0.05], lF = -0.15, tw = 0, hx = -0.32 - 0.1 * sw;
  if (a >= 0) {
    rA = [keys(a, [[0, 0], [0.28, -0.35], [0.52, 2.3], [0.7, 2.0], [1, 0]]), 0, keys(a, [[0, 0], [0.52, 0.4], [1, 0]])];
    rF = keys(a, [[0, 0], [0.28, -0.3], [0.52, 0.4], [1, 0]]);
    lA = [keys(a, [[0, 0], [0.35, -0.6], [0.6, -1.3], [0.8, -0.2], [1, 0]]), keys(a, [[0, 0], [0.35, 0.8], [0.7, -0.9], [1, 0]]), keys(a, [[0, 0.05], [0.45, 0.9], [0.75, 0.3], [1, 0.05]])];
    lF = keys(a, [[0, -0.15], [0.4, -0.9], [0.7, -0.1], [1, -0.15]]);
    tw = keys(a, [[0, 0], [0.3, 0.5], [0.6, -0.6], [1, 0]]);
    hx = keys(a, [[0, -0.32], [0.3, -0.05], [1, -0.32]]);
  }
  R(A[1], ...rA); R(F[1], rF); R(A[0], ...lA); R(F[0], lF);
  R(rig.torso, 0.02 * k + (a >= 0 ? keys(a, [[0, 0], [0.52, 0.25], [1, 0]]) : 0), tw + Math.sin(gait) * 0.06 * k, 0);
  R(rig.head, hx, a >= 0 ? -tw * 0.5 : Math.sin(t * 0.4 + ph) * 0.08, 0);
  if (dieHeavy(inner, c, s, 0.08)) return;
  inner.position.y = k * Math.abs(Math.sin(gait)) * 0.016 * s;
  inner.position.z = (a >= 0 ? keys(a, [[0, 0], [0.3, -0.03], [0.55, 0.08], [1, 0]]) : 0) * s;
}

/** the knife-thrower: weight on the back foot, the fan of knives cocked by his ear; a snapping overhand throw */
function knifeAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk;
  const A = rig.arms || [], F = rig.forearms || [];
  const { gait, k, idle } = perfBase(rig, c, base, 6.4, 0.42, 0.7);
  R(A[0], Math.sin(gait) * 0.3 * k + idle * 0.05, 0, Math.sin(t * 0.9 + ph) * 0.06); R(F[0], -0.1 + idle * 0.05);
  let ra = Math.sin(t * 1.3 + ph) * 0.04, rf = Math.sin(t * 2.1 + ph) * 0.05, tw = 0, kn = 1;
  if (a >= 0) {
    ra = keys(a, [[0, 0], [0.3, -0.45], [0.46, 0.9], [0.62, 0.6], [1, 0]]);
    rf = keys(a, [[0, 0], [0.3, -0.35], [0.46, 1.5], [0.62, 1.1], [1, 0]]);
    tw = keys(a, [[0, 0], [0.3, 0.45], [0.48, -0.35], [1, 0]]);
    kn = a > 0.47 && a < 0.8 ? 0.66 : 1;
  }
  R(A[1], ra, 0, 0); R(F[1], rf);
  R(rig.torso, 0.03 * k + (a >= 0 ? keys(a, [[0, 0], [0.3, -0.1], [0.48, 0.18], [1, 0]]) : 0), tw + Math.sin(gait) * 0.07 * k, 0);
  const kv = one(rig.knives); if (kv) kv.scale.set(1, kn, 1);
  if (dieHeavy(inner, c, s, 0.08)) return;
  inner.position.y = k * Math.abs(Math.sin(gait)) * 0.018 * s;
  inner.position.z = (a >= 0 ? keys(a, [[0, 0], [0.3, -0.04], [0.5, 0.06], [1, 0]]) : 0) * s;
}

/** the juggler: five pox-heads on an endless cascade, hands bobbing to catch; one is hurled underarm on the attack */
function juggleAnim(rig, inner, c, base) {
  const { R, P, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk;
  const A = rig.arms || [], F = rig.forearms || [];
  const { gait, k } = perfBase(rig, c, base, 5.2, 0.32, 0.55);
  const rate = 3.1, dead = c.dead > 0;
  for (const i of [0, 1]) { const bob = Math.sin(t * rate * 2 + ph + i * Math.PI); R(A[i], bob * 0.12, 0, 0); R(F[i], bob * 0.2); }
  let throwI = -1;
  if (a >= 0) {
    throwI = 0;
    R(A[1], keys(a, [[0, 0], [0.3, 0.7], [0.5, -1.1], [0.7, -0.8], [1, 0]]), 0, 0); R(F[1], keys(a, [[0, 0], [0.3, 0.3], [0.5, -0.4], [1, 0]]));
    R(rig.torso, keys(a, [[0, 0], [0.3, 0.12], [0.5, -0.06], [1, 0]]), keys(a, [[0, 0], [0.3, -0.3], [0.5, 0.2], [1, 0]]), 0);
  }
  (rig.balls || []).forEach((b, i) => {
    const th = t * rate + ph + (i / 5) * Math.PI * 2, x = Math.cos(th) * 0.16, y = -0.12 + Math.abs(Math.sin(th)) * 0.3, z = Math.sin(th * 2) * 0.02;
    let px = x, py = y, pz = z, spin = th * 2, sc = 1;
    if (i === throwI) {
      // the hurled head: from the right hand out along a lob, gone, then caught back in from the sack
      if (a < 0.3) { px = -0.12; py = -0.3 + a * 0.2; pz = -0.05; }
      else if (a < 0.8) { const f = (a - 0.3) / 0.5; px = -0.12 + f * 0.1; pz = f * 2.4; py = -0.25 + Math.sin(f * Math.PI) * 0.5 - f * 0.4; spin = f * 12; sc = 1 - smooth((f - 0.8) * 5); }
      else sc = smooth((a - 0.8) / 0.2);
    }
    if (dead) { const e = smooth(c.dead * 1.4); px = lerp(px, (i - 2) * 0.18, e); pz = lerp(pz, 0.15 + (i % 2) * 0.2, e); py = lerp(py, -0.93, e) + Math.sin(e * Math.PI) * 0.15; spin = th + e * 6; }
    P(b, px, py, pz); R(b, spin * 0.3, spin, 0);
    b.visible = sc > 0.02; b.scale.setScalar(Math.max(0.02, sc));
  });
  if (dieHeavy(inner, c, s, 0.12, 1.4)) return;
  inner.position.y = k * Math.abs(Math.sin(gait)) * 0.02 * s;
  inner.position.z = 0;
}

/** the tightrope walker: poised on one foot at rest, the pole teetering; neat quick steps; a spinning sweep and a lunge */
function ropeAnim(rig, inner, c, base) {
  const { R, P, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk, k = c.moving ? 1 : 0;
  const L = rig.legs || [], Sh = rig.shins || [], A = rig.arms || [], F = rig.forearms || [];
  const gait = t * 7 + ph, wob = Math.sin(t * 1.7 + ph) * 0.6 + Math.sin(t * 3.1 + ph) * 0.4, poise = (1 - k) * (a >= 0 ? 0 : 1);
  for (let i = 0; i < 2; i++) {
    const sg = i ? -1 : 1;
    R(L[i], -Math.sin(gait) * sg * 0.38 * k + (i ? poise * 0.75 : 0), 0, i ? -poise * 0.12 : 0);
    R(Sh[i], k * (0.08 + Math.max(0, Math.cos(gait) * sg) * 0.8) + (i ? poise * 0.9 : 0));
  }
  const pole = one(rig.pole);
  let py = 0, pz = 0, tz = 0, ty = 0;
  if (a >= 0) {
    py = keys(a, [[0, 0], [0.3, 1.0], [0.5, 1.57], [0.8, 1.57], [1, 0]]);
    pz = keys(a, [[0, 0], [0.45, 0.05], [0.62, 0.3], [0.8, 0.25], [1, 0]]);
    ty = keys(a, [[0, 0], [0.3, 0.6], [0.5, 0.2], [1, 0]]);
    R(A[0], keys(a, [[0, 0], [0.5, -0.9], [1, 0]]), keys(a, [[0, 0], [0.5, 0.6], [1, 0]]), 0); R(A[1], keys(a, [[0, 0], [0.5, -0.4], [1, 0]]), keys(a, [[0, 0], [0.5, 0.9], [1, 0]]), 0);
  } else {
    tz = wob * 0.06 * (0.5 + poise);
    R(A[0], 0, 0, tz * 0.5); R(A[1], 0, 0, tz * 0.5); R(F[0], 0); R(F[1], 0);
  }
  if (pole) { R(pole, 0, py, wob * 0.04 * (1 - (a >= 0 ? 1 : 0))); P(pole, 0, 0, pz); }
  R(rig.torso, 0.02 * k - poise * 0.12, ty, tz);
  R(rig.head, poise * 0.1, Math.sin(t * 0.5 + ph) * 0.2 * (1 - k), -tz * 0.5);
  if (c.dead > 0) { if (pole) shed(pole, smooth(c.dead * 1.6), 0.1, -0.85, 0.3, 0, 0.4, 0.2); dieHeavy(inner, c, s, 0.06); return; }
  inner.rotation.x = 0; inner.rotation.z = 0;
  inner.position.y = (poise * 0.035 + k * Math.abs(Math.sin(gait)) * 0.02) * s;
  inner.position.z = (a >= 0 ? keys(a, [[0, 0], [0.45, 0], [0.62, 0.12], [1, 0]]) : 0) * s;
}

/** the unicyclist: pedalling furiously when he moves (wheel, crank and legs together), rocking to keep his balance at
 *  rest; the charge is a lunge with the jousting stick; killed, he topples over sideways and the wheel rolls on */
function uniAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk, k = c.moving ? 1 : 0, dead = c.dead > 0;
  const L = rig.legs || [], Sh = rig.shins || [], A = rig.arms || [], F = rig.forearms || [];
  const rock = Math.sin(t * 1.9 + ph) * 0.35 + Math.sin(t * 3.3 + ph) * 0.15;
  const th = dead ? 0 : k ? t * 9 + ph : rock * 0.5;          // the wheel's turn
  R(one(rig.wheels), th); R(one(rig.cranks), th);
  for (let i = 0; i < 2; i++) { const q = th + i * Math.PI; R(L[i], -Math.sin(q) * 0.32 - 0.05, 0, 0); R(Sh[i], Math.cos(q) * 0.3 + 0.1); }
  let ra = 0, rf = 0, tx = 0.05 * k;
  if (a >= 0) { ra = keys(a, [[0, 0], [0.3, 0.3], [0.55, -0.35], [1, 0]]); rf = keys(a, [[0, 0], [0.3, 0.3], [0.55, -0.2], [1, 0]]); tx += keys(a, [[0, 0], [0.3, -0.08], [0.55, 0.22], [1, 0]]); }
  R(A[1], ra + Math.sin(t * 2 + ph) * 0.03, 0, 0); R(F[1], rf);
  R(A[0], rock * 0.05, 0, 0); R(F[0], 0);
  R(rig.torso, tx + rock * 0.06 * (1 - k), 0, rock * 0.05 * (1 - k));
  R(rig.head, -tx * 0.6, Math.sin(t * 0.6 + ph) * 0.2 * (1 - k), 0);
  const hn = one(rig.horn); if (hn) R(hn, Math.sin(t * 9 + ph) * 0.15 * k + rock * 0.1, 0, 0);
  if (dead) {
    const e = smooth(c.dead * 1.5);
    inner.rotation.z = e * 1.45; inner.rotation.x = 0;
    inner.position.y = (0.05 * e - Math.max(0, c.dead - 0.95) * 0.6) * s;
    inner.position.x = -e * 0.15 * s;
    const w = one(rig.wheels); if (w) { w.rotation.x = c.dead * 6; }
    return;
  }
  inner.rotation.z = rock * 0.025 * (1 - k); inner.rotation.x = rock * 0.04 * (1 - k) + (a >= 0 ? keys(a, [[0, 0], [0.55, 0.1], [1, 0]]) : 0);
  inner.position.x = 0;
  inner.position.y = k * Math.abs(Math.sin(t * 18)) * 0.006 * s;
  inner.position.z = ((1 - k) * rock * 0.03 + (a >= 0 ? keys(a, [[0, 0], [0.3, -0.05], [0.55, 0.2], [1, 0]]) : 0)) * s;
}

/** the Marvel: a stately walk, six arms rippling slowly at rest, two heads each keeping their own watch; her attack is
 *  a dance of blows, arm after arm, the cutlass first and the whip cracking last */
function marvelAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk;
  const A = rig.arms || [], F = rig.forearms || [], W = rig.whip || [];
  const gait = walk2(rig, c, base, 5.0, 0.34, 0.6), k = c.moving ? 1 : 0, idle = Math.sin(t * 1.2 + ph);
  // upper arms strike down and forward (+x), the middle and lower pairs thrust (-x)
  const ORDER = [1, 0, 2, 5, 4, 3], SIGN = [1, 1, -1, -1, -1, -1];
  let tw = 0, tx = 0.02 * k + idle * 0.01;
  for (let i = 0; i < A.length; i++) {
    const wave = Math.sin(t * 1.1 + ph + i * 1.05) * 0.06 + Math.sin(gait + (i % 2) * Math.PI) * 0.08 * k;
    let ax = wave, az = 0, fx = Math.sin(t * 0.9 + ph + i * 0.8) * 0.05;
    if (a >= 0) {
      const slot = ORDER.indexOf(i), f = clamp((a - 0.06 - slot * 0.1) / 0.32), hit = bellK(f), wind = f < 0.35 ? smooth(f / 0.35) : 1 - smooth((f - 0.35) / 0.65);
      ax = SIGN[i] * (hit * (i < 2 ? 1.5 : 1.0)) - SIGN[i] * wind * 0.25;
      az = (i % 2 ? -1 : 1) * hit * (i < 2 ? -0.25 : 0.2);
      fx = (i < 2 ? 0.3 : -0.5) * hit;
    }
    R(A[i], ax, 0, az); R(F[i], fx);
  }
  if (a >= 0) { tw = keys(a, [[0, 0], [0.2, -0.3], [0.45, 0.3], [0.7, -0.25], [1, 0]]); tx += keys(a, [[0, 0], [0.3, 0.12], [0.7, 0.08], [1, 0]]); }
  R(rig.torso, tx, tw + Math.sin(gait) * 0.06 * k, Math.sin(gait) * 0.02 * k);
  (rig.heads || []).forEach((h, i) => R(h, Math.sin(t * 0.7 + ph + i * 2.1) * 0.05, (a >= 0 ? -tw * 0.6 : Math.sin(t * 0.45 + ph + i * 2.6) * 0.32 * (1 - k)) + (i ? -0.08 : 0.08), Math.sin(t * 0.8 + i * 1.3 + ph) * 0.05));
  // the whip: a slow sway at rest; it cracks on the middle-right arm's blow
  const wf = a >= 0 ? clamp((a - 0.06 - 5 * 0.1) / 0.36) : -1;
  W.forEach((w, i) => R(w, wf >= 0 ? keys(clamp(wf - i * 0.04), [[0, 0], [0.3, -0.7], [0.5, 0.9], [0.62, -0.5], [0.8, 0.2], [1, 0]]) : Math.sin(t * 1.3 + ph - i * 0.6) * 0.06 + Math.sin(gait - i) * 0.1 * k, 0, 0));
  const fan = one(rig.fan); if (fan) R(fan, 0, Math.sin(t * 2.3 + ph) * 0.1 * (1 - k), 0);
  if (c.dead > 0) {
    const e = smooth(c.dead * 1.4);
    for (let i = 2; i < A.length; i++) { R(A[i], 0.2 * e, 0, (i % 2 ? -1 : 1) * 0.7 * e); R(F[i], -0.3 * e); }
    (rig.heads || []).forEach((h, i) => R(h, 0.3 * e, (i ? -0.4 : 0.4) * e, 0));
    dieHeavy(inner, c, s, 0.1, 1.3);
    return;
  }
  inner.rotation.x = 0; inner.rotation.z = 0;
  inner.position.y = k * Math.abs(Math.sin(gait)) * 0.016 * s;
  inner.position.z = (a >= 0 ? keys(a, [[0, 0], [0.25, 0.05], [0.6, 0.08], [1, 0]]) : 0) * s;
}

/** the contortionist: scuttles on hands and feet (diagonal pairs together), the hanging head swivelling; to stab it
 *  unfolds, chest and head rearing up, and lunges with the bodkin; killed, it collapses flat and rolls */
function contortAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk, k = c.moving ? 1 : 0;
  const L = rig.legs || [], Sh = rig.shins || [], A = rig.arms || [], F = rig.forearms || [];
  const g = t * 8.5 + ph, breathe = Math.sin(t * 1.4 + ph);
  for (let i = 0; i < 2; i++) {
    const sg = i ? -1 : 1, lift = Math.max(0, Math.sin(g) * sg) * k, lift2 = Math.max(0, -Math.sin(g) * sg) * k;
    R(L[i], -Math.sin(g) * sg * 0.25 * k - lift * 0.15, 0, 0); R(Sh[i], -lift * 0.35);
    R(A[i], Math.sin(g) * sg * 0.3 * k - lift2 * 0.2, 0, 0); R(F[i], lift2 * 0.4);
  }
  let tx = breathe * 0.03, ty = Math.sin(g) * 0.06 * k, hx = 0, hy = Math.sin(t * 0.7 + ph) * 0.5 * (1 - k), hz = Math.sin(t * 0.5 + ph * 2) * 0.25;
  if (a >= 0) {
    tx = keys(a, [[0, 0], [0.3, -0.55], [0.5, -0.6], [0.8, -0.3], [1, 0]]);
    R(A[1], keys(a, [[0, 0], [0.3, 0.3], [0.5, -0.55], [0.75, -0.45], [1, 0]]), 0, 0); R(F[1], keys(a, [[0, 0], [0.3, 0.6], [0.5, -0.2], [1, 0]]));
    R(A[0], keys(a, [[0, 0], [0.3, 0.4], [0.8, 0.3], [1, 0]]), 0, 0);
    hx = keys(a, [[0, 0], [0.3, -0.4], [1, 0]]); hy = 0; hz = 0;
  }
  R(rig.torso, tx, ty, Math.sin(g) * 0.04 * k);
  R(rig.head, hx, hy, hz);
  if (c.dead > 0) {
    const e = smooth(c.dead * 1.6);
    R(rig.torso, 0.25 * e); for (const i of [0, 1]) { R(A[i], 0.5 * e, 0, (i ? -1 : 1) * 0.6 * e); R(L[i], -0.3 * e, 0, (i ? -1 : 1) * 0.4 * e); R(Sh[i], -0.6 * e); }
    inner.rotation.set(0, 0, e * 0.4);
    inner.position.y = (-0.16 * e - Math.max(0, c.dead - 0.95) * 0.4) * s;
    return;
  }
  inner.rotation.set(0, 0, 0);
  inner.position.y = (k * Math.abs(Math.sin(g)) * 0.02 + breathe * 0.006) * s;
  inner.position.z = (a >= 0 ? keys(a, [[0, 0], [0.3, -0.03], [0.5, 0.1], [1, 0]]) : 0) * s;
}

/** the seltzer clown: a waddle; the siphon raised to spray a mist of tonic over the wounded */
function seltzerAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk;
  const A = rig.arms || [], F = rig.forearms || [];
  const gait = walk2(rig, c, base, 6.4, 0.34, 0.5, 0.06), k = c.moving ? 1 : 0, idle = Math.sin(t * 1.3 + ph);
  R(A[0], Math.sin(gait) * 0.25 * k, 0, 0.04 + Math.abs(Math.sin(gait)) * 0.08 * k); R(F[0], -0.05);
  let ra = idle * 0.04, rf = 0, sp = -1;
  if (a >= 0) { ra = keys(a, [[0, 0], [0.3, -0.7], [0.8, -0.7], [1, 0]]); rf = keys(a, [[0, 0], [0.3, 0.3], [0.8, 0.3], [1, 0]]); sp = a > 0.3 && a < 0.9 ? (a - 0.3) / 0.6 : -1; }
  R(A[1], ra, 0, 0); R(F[1], rf);
  R(rig.torso, 0.02 * k + idle * 0.01, Math.sin(gait) * 0.1 * k, Math.sin(gait) * 0.06 * k);
  R(rig.head, idle * 0.04 - (a >= 0 ? 0.1 : 0), Math.sin(t * 0.6 + ph * 2) * 0.25 * (1 - k), Math.sin(gait) * 0.05 * k);
  const spray = one(rig.spray);
  if (spray) { show(spray, sp >= 0 && !(c.dead > 0), sp >= 0 ? 0.3 + 0.7 * smooth(sp * 3) : 0); if (sp >= 0) spray.rotation.z = Math.sin(t * 20) * 0.08; }
  if (dieHeavy(inner, c, s, 0.14, 1.4)) return;
  inner.position.y = k * Math.abs(Math.sin(gait)) * 0.02 * s;
  inner.position.z = 0;
}

/** the roustabout: a heavy plod, the hammer bobbing on his shoulder; he swings it up overhead and drives it down */
function roustAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk;
  const A = rig.arms || [], F = rig.forearms || [];
  const { gait, k, idle } = perfBase(rig, c, base, 5.4, 0.36, 0.6);
  armSwing(base, rig, 0, gait, k, 0.35, -0.2);
  let ra = Math.sin(gait) * 0.04 * k, rf = 0, tx = 0.04 * k + idle * 0.01;
  if (a >= 0) {
    ra = keys(a, [[0, 0], [0.32, -1.6], [0.55, 0.5], [0.7, 0.45], [1, 0]]);
    rf = keys(a, [[0, 0], [0.32, -0.4], [0.55, 0.9], [0.7, 0.9], [1, 0]]);
    tx = keys(a, [[0, 0], [0.32, -0.18], [0.55, 0.45], [0.7, 0.4], [1, 0]]);
    R(A[0], keys(a, [[0, 0], [0.32, -1.3], [0.55, -0.6], [1, 0]]), 0, 0); R(F[0], keys(a, [[0, -0.2], [0.32, -0.9], [0.55, -0.3], [1, -0.2]]));
  }
  R(A[1], ra, 0, 0); R(F[1], rf);
  R(rig.torso, tx, Math.sin(gait) * 0.07 * k, 0);
  if (dieHeavy(inner, c, s, 0.1, 1.5)) return;
  inner.position.y = k * Math.abs(Math.sin(gait)) * 0.018 * s;
  inner.position.z = (a >= 0 ? keys(a, [[0, 0], [0.32, -0.04], [0.55, 0.08], [1, 0]]) : 0) * s;
}

/** the lion-tamer: a swagger with the chair held out; the whip snakes at rest and cracks on the attack */
function tamerAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk;
  const A = rig.arms || [], F = rig.forearms || [], W = rig.whip || [];
  const { gait, k, idle } = perfBase(rig, c, base, 5.8, 0.4, 0.65);
  R(A[0], Math.sin(gait) * 0.12 * k + idle * 0.04 + (a >= 0 ? keys(a, [[0, 0], [0.4, -0.35], [0.7, 0], [1, 0]]) : 0), 0, 0); R(F[0], idle * 0.05);
  let ra = Math.sin(t * 1.1 + ph) * 0.06, rf = 0, lag = (i) => Math.sin(t * 2.2 + ph - i * 0.8) * 0.12 + Math.sin(gait - i) * 0.1 * k;
  if (a >= 0) {
    ra = keys(a, [[0, 0], [0.3, -0.6], [0.5, 0.9], [0.65, 0.6], [1, 0]]); rf = keys(a, [[0, 0], [0.3, -0.5], [0.5, 0.6], [1, 0]]);
    lag = (i) => keys(clamp(a - i * 0.035), [[0, 0], [0.3, -0.8], [0.5, 1.0], [0.62, -0.6], [0.78, 0.25], [1, 0]]) * (0.8 + i * 0.12);
  }
  R(A[1], ra, 0, 0); R(F[1], rf);
  W.forEach((w, i) => R(w, lag(i), 0, a >= 0 ? Math.sin(a * 9 - i) * 0.12 : Math.sin(t * 1.7 + ph - i) * 0.05));
  const ch = one(rig.chair); if (ch) R(ch, Math.sin(t * 1.6 + ph) * 0.05, Math.sin(t * 0.9 + ph) * 0.08, 0);
  if (dieHeavy(inner, c, s, 0.08)) return;
  inner.position.y = k * Math.abs(Math.sin(gait)) * 0.018 * s;
  inner.position.z = (a >= 0 ? keys(a, [[0, 0], [0.3, -0.03], [0.5, 0.05], [1, 0]]) : 0) * s;
}

/** four-legged walk (legs FL FR BL BR); returns the gait phase */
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
function tailWave(rig, c, base, amp = 0.12, rate = 1.7, lift = 0) {
  (rig.tail || []).forEach((seg, i) => base.R(seg, lift + Math.sin(c.t * 1.3 + (c.phase || 0) - i * 0.6) * 0.03, Math.sin(c.t * (c.moving ? rate * 2.4 : rate) + (c.phase || 0) - i * 0.75) * amp, 0));
}
/** topple onto a flank and rest a little above the ground */
function dieSide(inner, c, base, lift = 0.2) {
  if (c.dead <= 0) { inner.rotation.x = 0; inner.rotation.z = 0; return false; }
  const e = smooth(c.dead * 1.8), s = inner.scale.y || 1;
  inner.rotation.x = 0; inner.rotation.z = e * Math.PI / 2;
  inner.position.y = (e * lift - Math.max(0, c.dead - 1.0) * 0.6) * s;
  return true;
}
const _cu = {};
/** the rider: stock upper body, the bow drawn on the attack, the other hand on the reins */
function poseRider(rig, c, base, dead, lean = 0.1) {
  if (!rig.torso || !rig.arms) return;
  const { R } = base, A = rig.arms || [], F = rig.forearms || [];
  _cu.t = c.t; _cu.phase = c.phase || 0; _cu.dead = c.dead; _cu.flying = false; _cu.moving = false; _cu.atk = dead ? -1 : c.atk;
  base.upperBody(rig, _cu);
  const k = c.moving ? 1 : 0, bounce = Math.sin(c.t * 5 + (c.phase || 0)) * k;
  if (!dead) rig.torso.rotation.x += lean * k + 0.03 + bounce * 0.03;
  poseCarried(rig, _cu, base, rig.hold || 'none', !!(rig.shield && rig.shield[0]));
  if (dead) return;
  if (rig.hold !== 'bow' && !(rig.shield && rig.shield[0])) { R(A[0], -0.6 + bounce * 0.05, 0, 0.18); R(F[0], -0.95 - bounce * 0.05); }
}

/** the rot-lion: a loping, hollow-flanked walk, the tail lashing; it pounces jaws-wide; it rolls onto its side to die */
function lionAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk, k = c.moving ? 1 : 0;
  const gait = walk4(rig, c, base, 7.2, 0.45, 0.7, -0.55), breathe = Math.sin(t * 2.2 + ph);
  let bx = breathe * 0.01 + Math.sin(gait * 2) * 0.03 * k, hx = Math.sin(t * 0.8 + ph) * 0.05, hy = Math.sin(t * 0.4 + ph) * 0.35 * (1 - k), jaw = 0.04 + 0.05 * Math.max(0, Math.sin(t * 0.7 + ph)) ** 6, pz = 0;
  if (a >= 0) {
    bx = keys(a, [[0, 0], [0.35, 0.12], [0.55, -0.15], [1, 0]]);
    hx = keys(a, [[0, 0], [0.35, -0.3], [0.55, 0.25], [1, 0]]); hy = 0;
    jaw = keys(a, [[0, 0.04], [0.35, 0.55], [0.55, 0.05], [1, 0.04]]);
    pz = keys(a, [[0, 0], [0.35, -0.05], [0.55, 0.22], [1, 0]]);
    const L = rig.legs || [];
    for (const i of [0, 1]) R(L[i], keys(a, [[0, 0], [0.35, 0.2], [0.5, -0.9], [0.75, -0.4], [1, 0]]));
  }
  R(rig.body, bx, Math.sin(gait) * 0.03 * k, Math.sin(gait) * 0.03 * k);
  R(rig.head, hx + Math.sin(gait * 2) * 0.04 * k, hy, 0); R(rig.jaw, jaw);
  tailWave(rig, c, base, 0.25 + k * 0.15, 2.2, -0.1);
  const fl = one(rig.flies); if (fl) { fl.visible = !(c.dead > 1.1); R(fl, Math.sin(t * 2.3) * 0.08, t * 1.8 + ph, Math.cos(t * 1.7) * 0.08); }
  const dead = dieSide(inner, c, base, 0.12);
  if (dead) { const f = Math.min(1, c.dead * 2); (rig.legs || []).forEach((l, i) => R(l, (i < 2 ? -0.5 : 0.5) * f)); R(rig.jaw, 0.35 * f); R(rig.head, 0.3 * f); return; }
  inner.position.y = k * Math.abs(Math.sin(gait)) * 0.03 * s;
  inner.position.z = pz * s;
}

/** the mange-bear: a lumbering dance-shuffle, swaying, paws up; it rears and swats; it goes over backwards */
function bearAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk;
  const A = rig.arms || [], F = rig.forearms || [];
  const gait = walk2(rig, c, base, 3.6, 0.3, 0.45, 0.06), k = c.moving ? 1 : 0;
  const dance = Math.sin(t * 1.6 + ph), sway = dance * (1 - k) * 0.12 + Math.sin(gait) * 0.1 * k;
  let tx = 0.02, ax = [dance * 0.15 * (1 - k), -dance * 0.15 * (1 - k)], fx = [0.1 * dance, -0.1 * dance], az = [0, 0];
  if (a >= 0) {
    tx = keys(a, [[0, 0], [0.3, -0.25], [0.55, 0.35], [1, 0]]);
    ax = [keys(a, [[0, 0], [0.3, -0.6], [0.55, 0.9], [1, 0]]), keys(a, [[0, 0], [0.42, -0.9], [0.65, 1.0], [1, 0]])];
    az = [keys(a, [[0, 0], [0.55, -0.4], [1, 0]]), keys(a, [[0, 0], [0.65, 0.4], [1, 0]])];
    fx = [keys(a, [[0, 0], [0.55, 0.4], [1, 0]]), keys(a, [[0, 0], [0.65, 0.4], [1, 0]])];
  }
  for (const i of [0, 1]) { R(A[i], ax[i], 0, az[i] + (i ? -1 : 1) * Math.abs(dance) * 0.08 * (1 - k)); R(F[i], fx[i]); }
  R(rig.torso, tx, dance * 0.15 * (1 - k), sway);
  R(rig.head, -tx * 0.5 + Math.sin(t * 0.9 + ph) * 0.06, Math.sin(t * 0.5 + ph) * 0.3 * (1 - k), -sway * 0.8);
  R(rig.jaw, a >= 0 ? 0.4 * bellK(a) : 0.05 + 0.05 * Math.max(0, Math.sin(t * 1.3 + ph)));
  const ts = one(rig.tassel); if (ts) R(ts, Math.sin(t * 3 + ph) * 0.3, 0, Math.cos(t * 2.2 + ph) * 0.4 + sway);
  const ch = one(rig.chain); if (ch) R(ch, Math.sin(gait) * 0.2 * k, Math.sin(t * 0.8 + ph) * 0.1, 0);
  if (dieHeavy(inner, c, s, 0.22, 1.2)) return;
  inner.position.y = k * Math.abs(Math.sin(gait)) * 0.03 * s;
  inner.rotation.z = sway * 0.4;
  inner.position.z = (a >= 0 ? keys(a, [[0, 0], [0.3, -0.06], [0.55, 0.12], [1, 0]]) : 0) * s;
}

/** the carousel horse: the old rise and fall of the merry-go-round, faster at the gallop, legs rocking in their carved
 *  prance; the rider looses arrows from the saddle; it crashes onto its side */
function carouselAnim(rig, inner, c, base) {
  const { R } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, k = c.moving ? 1 : 0;
  const rate = k ? 6.5 : 1.6, bob = Math.sin(t * rate + ph);
  const L = rig.legs || [], Sh = rig.shins || [];
  for (let i = 0; i < L.length; i++) { const fr = i < 2; R(L[i], (fr ? -1 : 1) * bob * (0.12 + 0.2 * k) + (fr ? 0 : 0.05)); R(Sh[i], (fr ? 0.15 : -0.1) * bob * k); }
  R(rig.body, bob * (0.03 + 0.05 * k), 0, 0);
  (rig.mneck || []).forEach((n) => R(n, -bob * 0.06 - (c.atk >= 0 ? 0.05 : 0), Math.sin(t * 0.5 + ph) * 0.08 * (1 - k)));
  R(one(rig.mhead), bob * 0.08, 0);
  (rig.tail || []).forEach((seg, i) => R(seg, bob * 0.1 * (i + 1) * 0.5, Math.sin(t * 1.3 + ph - i * 0.6) * 0.05));
  const dead = dieSide(inner, c, base, 0.15);
  poseRider(rig, c, base, dead, 0.08);
  if (dead) return;
  inner.position.y = (0.06 + bob * (0.05 + 0.04 * k)) * s;
}

// =====================================================================================
//  exports
// =====================================================================================
const guard = (fn) => (def, o) => { plague(); try { return fn(def || {}, o && typeof o === 'object' ? o : {}); } finally { plague(); } };
const ALL = { fireEater, ironLifter, swordSwallower, knifeThrower, poxJuggler, tightropeWalker, unicyclist, twoHeadedMarvel, contortionist, seltzerClown, roustabout, lionTamer, rotLion, mangeBear, carouselArcher };
export const bodies = Object.fromEntries(Object.entries(ALL).map(([k, f]) => [k, guard(f)]));
export const animators = { 'troupeA.fire': fireAnim, 'troupeA.iron': ironAnim, 'troupeA.sword': swordAnim, 'troupeA.knife': knifeAnim, 'troupeA.juggle': juggleAnim, 'troupeA.rope': ropeAnim,
  'troupeA.uni': uniAnim, 'troupeA.marvel': marvelAnim, 'troupeA.contort': contortAnim, 'troupeA.seltzer': seltzerAnim, 'troupeA.roust': roustAnim, 'troupeA.tamer': tamerAnim,
  'troupeA.lion': lionAnim, 'troupeA.bear': bearAnim, 'troupeA.carousel': carouselAnim };
