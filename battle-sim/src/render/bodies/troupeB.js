// The Carnival of Chaos troupe, part B: the rest of the troupe roster (src/data/carnivalTroupe.js) and the three
// carnival army units of src/data/carnivalUnits.js. Part A (troupeA.js) covers the first fifteen acts; the two files
// never share an id.
//
// Units covered here:
//   troupe_carouselLancer, troupe_fishRider, troupe_elephantHowdah, troupe_balloonCluster, troupe_balloonGunship,
//   troupe_calliope, troupe_cannonWagon, troupe_beastCage, troupe_maggotSwarm, troupe_impTower, troupe_bladderClown,
//   troupe_poxBellShrine, troupe_fortuneSeer, troupe_ribbonPole, troupe_hoopHurler,
//   carn_blunderbuss, carn_harpoonGunner, carn_tentPole
//
//   bodies.carouselLancer(def, o)    a black carousel charger gone to rot, rearing, its pole snapped; a tin-breasted lancer  'troupeB.lancer'
//   bodies.fishRider(def, o)         a bloated gulper-fish hopping on fin-legs, angler lure aglow; a gill-scarred mariner     'troupeB.fish'
//   bodies.poxElephant(def, o)       a rotting circus elephant, blistered hide, a gilded bandstand howdah with two imps       'troupeB.elephant'
//   bodies.balloonImp(def, o)        a grinning plague imp dangling under a bunch of striped balloons, a pail of bile         'troupeB.balloonImp'
//   bodies.balloonGunship(def, o)    a patched red-and-white hot-air balloon, wicker gondola, swivel gun and goggled imps     'troupeB.gunship'
//   bodies.calliopeWagon(def, o)     a steam calliope wagon: brass whistle-pipes, boiler, organist imp; a skeletal horse     'troupeB.calliope'
//   bodies.cannonWagon(def, o)       "THE GREAT BOMBARDO": a flared purple-and-red mortar on a gilt carriage, imp crew          'troupeB.cannon'
//   bodies.beastCageWagon(def, o)    a barred menagerie wagon, rot-hounds at the bars, two skeletal horses, a top-hat driver  'troupeB.cage'
//   bodies.maggotSwarm(def, o)       a heaving mound of fat striped maggot-worms in party scraps, flies above                 'troupeB.maggots'
//   bodies.impTower(def, o)          five imps on each other's shoulders under one striped coat; a beard to the knees          'troupeB.tower'
//   bodies.bladderClown(def, o)      a clown blown up like a veined bladder, the belly glowing green; he bursts               'troupeB.bladder'
//   bodies.poxBellShrine(def, o)     a rolling belfry on a sledge of bones, a cracked verdigris bell, two plague-monks        'troupeB.shrine'
//   bodies.fortuneSeer(def, o)       a hunched seer in coin-sewn purple shawls, a crystal ball swirling green                 'troupeB.seer'
//   bodies.ribbonPoleDancer(def, o)  a grubby maypole dancer bracing a striped, bladed maypole hung with ribbons              'troupeB.ribbon'
//   bodies.hoopHurler(def, o)        a ring-toss barker with a stack of edged iron hoops, one spinning on a finger             'troupeB.hoop'
//   bodies.blunderbussBarker(def, o) a barker in a striped coat and boater with a flared brass blunderbuss                     'troupeB.barker'
//   bodies.harpoonGunner(def, o)     an oilskinned harpooneer with a shoulder harpoon-gun, line coiled on his back             'troupeB.harpoon'
//   bodies.tentPolePike(def, o)      a tent-hand bracing a sharpened, striped tent pole                                        'troupeB.tentpole'
//
// Look: the plague carnival of the user's photos. The daemons (imps, the organist, the crews) are olive-yellow-green
// with boils and sores; the performers are carnival folk the pox has touched: sallow skin, sores, grime, bad teeth.
// Red-and-white stripes, rusted iron, bone, canvas, with purple, yellow and pink accents.
//
// Authoring convention (carnival.js / troupeA.js): one rest-pose space, Y up, facing +Z, feet on y = 0, a man stands
// 1.0 tall; every node records the point it pivots about (`o`) and finish() moves its pieces into node space.
// Sizes: the size-2 wagons and the gunship are about 2 long / 2 tall; the elephant (size 3) about 2.4 tall.
// Fliers are authored aloft: the model's origin is the point landView lifts to flying height, and they bob always.
// Budget (high preset, LOD0): every body <= 40k triangles; level 1 about a third, level 2 under a tenth; fine detail
// (rivets, teeth, coins, flies, ribbons) sits on .lod(0) / .lod(1).
//
// Rig keys (beyond the stock torso, head, jaw, legs[2], shins[2], arms[2], forearms[2], weapon):
//   mounted   lancer: rotSteedRider's mount keys (body, mneck[], mhead, legs[4], shins[4], tail[]) plus the stock rider
//             keys; fish: body, mhead, mjaw, lure, legs[2] / shins[2] (the fin-legs), tail[]; elephant: body, mhead,
//             trunk[], legs[4], shins[4], ears[2], tail[], imps[2] (the howdah crew), flag
//   wagons    body (the box), wheels[], teams (each horse's trunk), hnecks, hlegs[4 per horse], hshins[4 per horse],
//             crew[] (imps / driver); calliope: pipes[] (puff), steam[] (the puffs), keys; cannon: gun (recoils), puff,
//             shot (the imp in the muzzle), crank; cage: whip, hounds[] (snouts at the bars), door
//   fliers    balloons[] (each balloon on its string), core (the imp / the gondola), pail, gun, puff, keg, brazier
//   swarm     worms[] (each maggot, writhing), flies;  tower: imps[5] (stacked; topples on death), legs[2], arms[]
//   bladder   belly (swells; bursts on death), splat (the burst), horn
//   shrine    body (the belfry on its sledge), bell (swings), clapper, censer, monks[2] (+ their legs), smoke
//   seer      ball (glow pulse), smoke;  ribbon: ribbons[] (flutter);  hoop: hoop (the spinning one), stack
//   barker / harpoon: puff (muzzle smoke), harpoon (the dart, hidden as it flies);  tentpole: pennant
import * as THREE from 'three';
import { S, H, rgb, noise3, distanceField } from '../sculpt.js';
import { humanoid, poseCarried } from './humanoid.js';
import { proportions } from './anatomy.js';

// ---------- shared kit (copied from troupeA.js: helpers, the human kit, the beast and rider kits; and carnival.js's imps) ----------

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
  up.prims.push(sk(S.capsule(J, K, radii[0], radii[1])));
  up.prims.push(sk(S.ellipsoid(radii[0] * m, radii[0] * m * 1.2, radii[0] * m * 1.15).at(...lerp3(J, K, 0.3)).blend(0.04)));
  up.prims.push(sk(S.sphere(radii[1] * 1.08).at(...K).blend(0.02)));
  lo.prims.push(sk(S.sphere(radii[1] * 1.02).at(...K)));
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
//  the human kit: faces, bodies and limbs for the troupe's performers
// =====================================================================================
const PALE = 0xd9a77c, HAIR = 0x2a1c14, BLACKC = 0x1a1716, WHITE = 0xece6da, TEAL = 0x1f4a4a, BLUE = 0x2e5a86;
/** skin: fine pores, a little mottling */
const skinF = (skin) => (q) => q.color(skin).bump(0.0004, 60, 'noise').tint(0.06, 12).pbr(0.55, 0);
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
  const s = F.s ?? 1, wd = F.wide ?? 1, c = F.c, sk = F.sk;
  const L = (x, y, z) => [c[0] + x * s * wd, c[1] + y * s, c[2] + z * s];
  const hd = N(name, parent, nb, { rig, detail: F.detail ?? 1.65, minRes: 24 });
  const p = hd.prims, hard = hd.hard;
  const skinD = tone(F.skin ?? PALE, 0.0, 0.05, -0.12), skinR = mix(F.skin ?? PALE, 0xc0604a, 0.3);
  // neck, skull, the face's mass, jaw and chin
  p.push(sk(S.capsule(nb, L(0, -0.05, -0.008), 0.033 * s * (F.neck ?? 1), 0.03 * s)));
  p.push(sk(S.ellipsoid(0.053 * s * wd, 0.062 * s, 0.06 * s).at(...L(0, 0.006, -0.008))));
  p.push(sk(S.ellipsoid(0.043 * s * wd, 0.04 * s, 0.042 * s).at(...L(0, -0.03, 0.016)).blend(0.02 * s)));
  p.push(sk(S.ellipsoid(0.018 * s, 0.015 * s, 0.016 * s).at(...L(0, -0.058, 0.042)).blend(0.014 * s)));
  for (const sx of [1, -1]) {
    p.push(sk(S.ellipsoid(0.014 * s, 0.016 * s, 0.018 * s).at(...L(sx * 0.033, -0.04, 0.0)).blend(0.02 * s)));                 // the jaw's angle
    p.push(sk(S.ellipsoid(0.012 * s, 0.008 * s, 0.01 * s).at(...L(sx * 0.034, -0.01, 0.036)).blend(0.018 * s)));               // cheekbone
    p.push(S.sphere(0.0115 * s).at(...L(sx * 0.0205, 0.0, 0.056)).color(mix(F.skin ?? PALE, skinD, 0.5)).cut(0.009 * s));                                 // eye socket
    p.push(sk(S.ellipsoid(0.008 * s, 0.017 * s, 0.011 * s).rot(0, sx * 20, sx * 8).at(...L(sx * 0.054, -0.006, -0.002)).blend(0.006 * s)));   // ears
    p.push(S.sphere(0.005 * s).at(...L(sx * 0.058, -0.004, 0.0)).color(skinD).cut(0.002 * s));
    hard.push(eyeAt(L(sx * 0.0205, -0.0005, 0.0485), [sx * 0.12, 0, 1], 0.0094 * s, { iris: F.eye?.iris ?? 0x4a3a22, white: F.eye?.white ?? 0xe8e2d4, pupilR: 0.22 }, 12));
    // the upper lid, a crease over each eye
    hard.push(H.sphere(0.0104 * s, 12).scale(1, 0.55, 1).rot(-25, 0, 0).at(...L(sx * 0.0205, 0.0035, 0.0488)).color(tone(F.skin ?? PALE, 0, 0, -0.04)).pbr(0.6).lod(1));
    if (F.kohl) p.push(S.ellipsoid(0.014 * s, 0.009 * s, 0.01 * s).rot(0, 0, sx * -8).at(...L(sx * 0.022, 0.001, 0.058)).color(F.kohl).paint(0.0025 * s));
    if (F.brow) p.push(S.capsule(L(sx * 0.008, 0.017, 0.06), L(sx * 0.034, 0.019, 0.05), 0.0045 * s, 0.003 * s).color(F.brow).bump(0.001, 200, 'fur').pbr(0.95).blend(0.003 * s));
  }
  // brow ridge
  p.push(sk(S.ellipsoid(0.038 * s * wd, 0.009 * s, 0.012 * s).at(...L(0, 0.014, 0.05)).blend(0.02 * s)));
  // the nose
  const nose = F.nose ?? 'straight';
  if (nose === 'bulb') {
    p.push(sk(S.capsule(L(0, 0.006, 0.058), L(0, -0.012, 0.068), 0.006 * s, 0.008 * s).blend(0.006 * s)));
    p.push(S.sphere(0.017 * s).at(...L(0, -0.016, 0.077)).color(F.noseC ?? RED).pbr(0.25).blend(0.004 * s));
  } else {
    const tip = nose === 'long' ? L(0, -0.024, 0.08) : nose === 'hook' ? L(0, -0.024, 0.078) : nose === 'snub' ? L(0, -0.018, 0.07) : L(0, -0.021, 0.073);
    p.push(sk(S.capsule(L(0, 0.006, 0.058), tip, 0.0055 * s, 0.0085 * s).blend(0.006 * s)));
    if (nose === 'hook') p.push(sk(S.sphere(0.0075 * s).at(...L(0, -0.004, 0.071)).blend(0.004 * s)));
    for (const sx of [1, -1]) p.push(sk(S.sphere(0.0062 * s).at(...add3(tip, [sx * 0.0085 * s, -0.002 * s, -0.008 * s])).blend(0.004 * s)));
    p.push(S.sphere(0.0035 * s).at(...add3(tip, [0.004 * s, -0.007 * s, -0.004 * s])).color(skinD).cut(0.0015 * s));
    p.push(S.sphere(0.0035 * s).at(...add3(tip, [-0.004 * s, -0.007 * s, -0.004 * s])).color(skinD).cut(0.0015 * s));
  }
  // the mouth
  const mouth = F.mouth ?? 'flat', lips = F.lips ?? skinR;
  const my = -0.039;
  p.push(sk(S.ellipsoid(0.022 * s, 0.01 * s, 0.01 * s).at(...L(0, my + 0.006, 0.058)).blend(0.008 * s)));         // the upper lip's fullness
  if (mouth === 'open') {
    p.push(S.ellipsoid(0.014 * s, 0.009 * s, 0.014 * s).at(...L(0, my, 0.06)).color(MAWD).cut(0.003 * s));
    p.push(S.torus(0.013 * s, 0.0035 * s).rot(90, 0, 0).scale(1).at(...L(0, my, 0.064)).color(lips).paint(0.002 * s, 0.002 * s));
  } else {
    const curve = mouth === 'grin' || mouth === 'smile' ? 1 : mouth === 'frown' ? -1 : 0;
    const w = mouth === 'grin' ? 0.022 : 0.017;
    p.push(S.ellipsoid(w * s, 0.0024 * s, 0.008 * s).at(...L(0, my, 0.061)).color(MAWD).cut(0.002 * s));
    if (curve) for (const sx of [1, -1]) p.push(S.sphere(0.0028 * s).at(...L(sx * w * 0.95, my + curve * 0.003, 0.055)).color(MAWD).cut(0.0015 * s));
    p.push(S.ellipsoid(0.019 * s, 0.0065 * s, 0.01 * s).at(...L(0, my + 0.002 * curve, 0.06)).color(lips).paint(0.0025 * s));
    if (mouth === 'grin') for (let i = -3; i <= 3; i++) hard.push(H.box(0.0045 * s, 0.004 * s, 0.002 * s, 0.0008).at(...L(i * 0.0047, my + 0.0005 + Math.abs(i) * 0.0009, 0.0615 - Math.abs(i) * 0.0015)).color(0xe8e0c8).pbr(0.3).lod(0));
  }
  // hair
  const hs = F.hair?.style ?? 'slick', hc = F.hair?.col ?? HAIR;
  const hairQ = (q, amp = 0.0014) => q.color(hc).bump(amp, 160, 'fur').tint(0.12, 30).pbr(0.7);
  if (hs === 'slick' || hs === 'part' || hs === 'bun' || hs === 'pinned') {
    p.push(hairQ(S.ellipsoid(0.058 * s * wd, 0.05 * s, 0.064 * s).at(...L(0, 0.03, -0.014))).paint(0.004 * s, 0.003 * s));
    p.push(hairQ(S.ellipsoid(0.056 * s * wd, 0.05 * s, 0.04 * s).at(...L(0, 0.0, -0.045))).paint(0.004 * s, 0.003 * s));
    if (hs === 'part') p.push(S.capsule(L(0, 0.066, 0.04), L(0, 0.06, -0.05), 0.0018 * s).color(skinD).cut(0.0012 * s));
    else if (hs === 'slick') for (let i = -3; i <= 3; i++) p.push(S.capsule(L(i * 0.011, 0.063 - Math.abs(i) * 0.004, 0.035), L(i * 0.013, 0.05 - Math.abs(i) * 0.004, -0.055), 0.0012 * s).color(tone(hc, 0, 0, -0.06)).cut(0.0008 * s));
    if (hs === 'bun') p.push(hairQ(S.sphere(0.024 * s).at(...L(0, 0.05, -0.05)), 0.002).blend(0.008 * s));
    if (hs === 'pinned') {
      p.push(hairQ(S.ellipsoid(0.036 * s, 0.026 * s, 0.03 * s).rot(30, 0, 0).at(...L(0, 0.065, -0.04)), 0.002).blend(0.01 * s));
      p.push(hairQ(S.torus(0.022 * s, 0.009 * s).rot(70, 0, 0).at(...L(0, 0.072, -0.03)), 0.002).blend(0.006 * s));
    }
  } else if (hs === 'curly') {
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2, b = (i % 2 ? 0.55 : 0.2); p.push(hairQ(S.sphere(0.016 * s).at(...L(Math.sin(a) * 0.05 * Math.cos(b), 0.03 + Math.sin(b) * 0.04, -0.012 + Math.cos(a) * 0.055 * Math.cos(b))), 0.003).blend(0.006 * s)); }
  } else if (hs === 'cap') {
    p.push(hairQ(S.ellipsoid(0.056 * s, 0.03 * s, 0.04 * s).at(...L(0, -0.005, -0.045))).paint(0.004 * s, 0.002 * s));
  }
  // facial hair
  const fc = F.facial ?? hc, fur = (q, amp = 0.0016) => q.color(fc).bump(amp, 150, 'fur').tint(0.14, 30).pbr(0.9);
  if (F.beard === 'full') {
    p.push(fur(S.ellipsoid(0.046 * s * wd, 0.036 * s, 0.036 * s).at(...L(0, -0.05, 0.03)), 0.003).blend(0.012 * s));
    p.push(fur(S.ellipsoid(0.03 * s, 0.03 * s, 0.024 * s).at(...L(0, -0.078, 0.048)), 0.003).blend(0.012 * s));
    for (const sx of [1, -1]) p.push(fur(S.ellipsoid(0.014 * s, 0.03 * s, 0.026 * s).at(...L(sx * 0.044, -0.026, 0.012)), 0.002).blend(0.01 * s));
    p.push(S.ellipsoid(0.012 * s, 0.004 * s, 0.01 * s).at(...L(0, my, 0.066)).color(MAWD).cut(0.002 * s));
  } else if (F.beard === 'stubble') {
    p.push(S.ellipsoid(0.047 * s, 0.03 * s, 0.045 * s).at(...L(0, -0.045, 0.02)).color(mix(F.skin ?? PALE, hc, 0.35)).paint(0.004 * s));
  }
  if (F.chops) for (const sx of [1, -1]) p.push(fur(S.ellipsoid(0.012 * s, 0.032 * s, 0.022 * s).at(...L(sx * 0.047, -0.026, 0.014)), 0.0022).blend(0.008 * s));
  const ms = F.moustache;
  if (ms) {
    const thick = ms === 'pencil' ? 0.0022 : 0.005;
    for (const sx of [1, -1]) {
      p.push(fur(S.capsule(L(sx * 0.003, my + 0.012, 0.067), L(sx * 0.018, my + 0.008, 0.062), thick * s, thick * 0.8 * s)).blend(0.004 * s));
      if (ms === 'handlebar') hard.push(H.tube([L(sx * 0.012, my + 0.01, 0.065), L(sx * 0.03, my + 0.004, 0.058), L(sx * 0.044, my + 0.012, 0.05), L(sx * 0.046, my + 0.024, 0.048), L(sx * 0.038, my + 0.028, 0.05)], [0.0055 * s, 0.0045 * s, 0.003 * s, 0.002 * s, 0.0012 * s], 14, 6).color(fc).pbr(0.45));
      if (ms === 'waxed') hard.push(H.tube([L(sx * 0.012, my + 0.01, 0.065), L(sx * 0.03, my + 0.008, 0.06), L(sx * 0.05, my + 0.016, 0.052)], [0.004 * s, 0.0025 * s, 0.0008 * s], 10, 5).color(fc).pbr(0.4));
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
  const Sp = (sx) => [sx * 0.155 * w * ch ** 0.25, 0.812 * s, -0.004];
  return { torso, legs, Sp, neck: X([0, 0.875, 0.004]), X, s, w };
}

/**
 * One arm from shoulder Sp through elbow El to wrist Wr (absolute, already sided), with a hand gripping at g (or open).
 * opt: r [shoulder, elbow, wrist] radii, upC / foC prim fns (sleeves), sk (bare skin fn for the hand), axis (grip axis),
 * open, parent, nm (node suffix), detail, handR, bicep (1 = a man's).
 */
function humanArm(N, nm, parent, Sp, El, Wr, opt) {
  const r = opt.r ?? [0.034, 0.027, 0.021], sk = opt.sk;
  const { up, fo } = addArm(N, nm, parent, Sp, El, Wr, r, (q) => q, { detail: opt.detail ?? 0.85, minRes: 20 });
  if (opt.bicep) up.prims.push(S.ellipsoid(r[0] * 0.95 * opt.bicep, r[0] * 1.4, r[0] * 0.95 * opt.bicep).at(...add3(lerp3(Sp, El, 0.5), mul3(norm3(sub3(Wr, El)), r[0] * 0.25))).blend(0.02));
  fo.prims.push(S.ellipsoid(r[1] * 1.05, r[1] * 1.5, r[1] * 0.95).at(...lerp3(El, Wr, 0.28)).blend(0.02));
  for (const q of up.prims) (opt.upC ?? sk)(q);
  for (const q of fo.prims) (opt.foC ?? sk)(q);
  const g = opt.g ?? add3(Wr, mul3(norm3(sub3(Wr, El)), (opt.handR ?? 0.022) * 1.6));
  hand(fo, Wr, g, opt.handR ?? 0.022, opt.handC ?? sk, { axis: opt.axis ?? [1, 0, 0], open: opt.open, curl: opt.curl, long: opt.long });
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
const RIDER_DET = { rider: 0.45, r_legL: 0.4, r_legR: 0.4, r_shinL: 0.4, r_shinR: 0.4, r_head: 0.7, r_handL: 0.4, r_handR: 0.4 };
function coarseRider(nodes, k = 1) { for (const n of nodes) if (n.name === 'rider' || n.name.startsWith('r_')) n.detail = (n.detail ?? 1) * (RIDER_DET[n.name] ?? 0.55) * k; }
/**
 * One imp about its own centre (facing +Z, up +Y), radius r. C: { skin, belly, eye, hat, hat2 }.
 * opt.arms: [left, right] poses 'up' | 'fwd' | 'out' | 'down' | 'mouth'; opt.hat: 'jester' | 'cone' | 'pot' | 'top' | none;
 * opt.tongue, opt.eyes (1 | 2), opt.horns (0 | 1 | 2). Returns { prims, hard, hands: [left, right], foot (the y of the soles) }.
 */
function imp(rnd, r, C, opt = {}) {
  const prims = [], hard = [];
  const sk = (q) => q.color(C.skin).bump(r * 0.018, 4.2 / r, 'noise').tint(0.24, 1.8 / r).pbr(0.5, 0.02);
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


// =====================================================================================
//  part B's own kit: the plague look, wheels, skeletal horses, imps on their own nodes
// =====================================================================================
const PINK = 0xd86a8a, OLIVE = 0x9aa86a, OLIVE_D = 0x6a7a3a, BELLY_C = 0xc8c890, SLIME = 0xb8c070, VERD = 0x5a9a7a, WOODC = 0x5a4228;
const IMPC = { skin: OLIVE, belly: BELLY_C, eye: 0xd8c040 };
/** pox-touched human skin: the base tone pulled toward a sallow, olive pallor */
const sallow = (hex, k = 0.32) => mix(hex, 0xa8a868, k);
/** skin with grime and a blotchy, feverish mottle */
const poxSkinF = (skin) => (q) => q.color(skin).bump(0.0005, 60, 'noise').tint(0.16, 9).pbr(0.55, 0);
/** cloth worn filthy: a weave, a heavy mottle of grime */
const grimeF = (c0, rough = 0.88, amp = 0.0012) => (q) => q.color(c0).bump(amp, 70, 'weave').tint(0.34, 7).pbr(rough);
/** sores and boils scattered over a node's sculpt: n of them, from centre c toward random directions (w weights the axes) */
function poxOver(part, rnd, c, n, r, w = [1, 1, 1], bias = [0, 0, 0], base = null) {
  const surf = surfaceOf(base ?? part.prims.slice());
  for (let i = 0; i < n; i++) {
    const [q, nn] = surf(c, rdir(rnd, w, bias));
    if (i % 3 === 2) sore(part, q, r * (0.8 + rnd() * 0.5)); else boil(part, q, nn, r * (0.7 + rnd() * 0.6));
  }
}
/** a hard piece shown on the close levels, with a cheap stand-in from level 2 on */
const twoLv = (near, far) => [near.lod(0), far.from(1)];
/** two pieces driven as one: every chained call goes to both (a detailed piece and its cheap stand-in) */
function pair(a, b) {
  const p = [a, b];
  for (const m of ['at', 'rot', 'scale', 'color', 'pbr', 'shade', 'glow']) p[m] = (...args) => { a[m](...args); b[m](...args); return p; };
  p.lod = (n) => { b.lod(n); if (n < 1) b.from(99); return p; };
  return p;
}
/** a bevelled box up close, a plain 12-triangle box from level 1 on */
const bx = (w, h, d, b = 0.006) => pair(H.box(w, h, d, b).lod(0), slab(w, h, d).from(1));
/** a bone from a to b (hard): a capsule up close, a five-sided rod beyond */
const boneH = (a, b, r, c = BONE, dirt = 0x8a7a58) => {
  const L = len3(sub3(b, a)), sh = (x, y, z) => (noise3(x * 70 + 3, y * 70, z * 70) > 0.62 ? rgb(dirt) : null);
  return twoLv(orient(H.cyl(r * 0.85, r, L, 8).at(0, L / 2, 0), a, sub3(b, a)).color(c).pbr(0.55).shade(sh), rod(a, b, r, r, 5).color(c).pbr(0.55));
};
/** rust and flaking paint over a colour: returns a shade fn */
const rusty = (base, k = 0.6, f = 40) => { const B = rgb(base), R1 = rgb(RUST), R2 = rgb(0xa8642e); return (x, y, z) => { const n = noise3(x * f + 7, y * f, z * f); return n > k ? mixRgb(B, noise3(x * f * 3, y * f * 3, z * f * 3) > 0.5 ? R2 : R1, clamp((n - k) * 4)) : null; }; };
/** chipped paint showing bare grain, and green mould in the cracks */
const flaking = (base, grain = 0x9a7a50, mould = 0x6a7a3a, f = 22) => { const B = rgb(base), G = rgb(grain), M = rgb(mould); return (x, y, z) => { const n = noise3(x * f, y * f + 3, z * f); if (n > 0.7) return G; if (n < 0.22) return mixRgb(B, M, 0.6); return null; }; };
/** board stripes across local x (n per unit) */
const xStripes = (a, b, n) => { const A = rgb(a), B = rgb(b); return (x) => (Math.sin(x * n * Math.PI) > 0 ? A : B); };

/**
 * A spoked cart wheel about its own hub, the axle along X: radius r, width w. Spokes alternate two paints; an iron
 * tyre, rusted; a brass hub. A cheap 4-spoke wheel from level 2 on.
 */
function wheelPieces(r, w, cA = RED, cB = YEL, hub = BRASS, n = 10) {
  const out = [], tyre = 0x3a3430;
  out.push(...twoLv(H.torus(r, w * 0.3, 26, 5).rot(0, 90, 0).color(tyre).pbr(0.5, 0.6).shade(rusty(tyre, 0.5, 30)), H.torus(r, w * 0.32, 12, 3).rot(0, 90, 0).color(tyre).pbr(0.5, 0.6)));
  out.push(H.torus(r * 0.9, w * 0.32, 22, 4).scale(1, 1, 1.6).rot(0, 90, 0).color(cA).pbr(0.6).shade(flaking(cA)).lod(0));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, e = [0, Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86];
    out.push(rod([0, 0, 0], e, w * 0.16, w * 0.11, 5).color(i % 2 ? cA : cB).pbr(0.6).lod(0));
  }
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.3; out.push(rod([0, 0, 0], [0, Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9], w * 0.2, w * 0.2, 4).color(cB).pbr(0.6).from(1)); }
  out.push(H.cyl(r * 0.17, r * 0.2, w * 1.3, 12).rot(0, 0, 90).color(hub).pbr(0.35, 0.8));
  out.push(H.cyl(r * 0.07, r * 0.07, w * 1.8, 8).rot(0, 0, 90).color(IRON).pbr(0.5, 0.7).lod(1));
  return out;
}
/** a wheel node at hub c (rig 'wheels'), sx = side, the hub turned outward */
function wheelNode(N, name, parent, c, r, w, cols = []) {
  const n = N(name, parent, c, { rig: 'wheels', detail: 1 });
  for (const q of wheelPieces(r, w, ...cols)) n.hard.push(q.at(...c));
  return n;
}

/**
 * A skeletal carnival horse standing at ground point P (facing +Z), scale f: bare dirty bone, a black tattered mane,
 * a red-and-white plume, a red harness with gold, a tattered purple-and-yellow blanket, scraps of rotten hide.
 * Nodes: `${nm}` (rig teams: the trunk), `${nm}N` (hnecks: neck and skull), legs (hlegs) and shins (hshins), FL FR BL BR.
 */
function skelHorse(N, nm, parent, P, rnd, opt = {}) {
  const f = opt.f ?? 1, X = (p) => [P[0] + p[0] * f, P[1] + p[1] * f, P[2] + p[2] * f];
  const bone = opt.bone ?? 0xd8cdb0, boneD = tone(bone, 0, -0.05, -0.18), hide = 0x4a3a2a, flesh = 0x6a3a30;
  const trunk = N(nm, parent, X([0, 0.66, 0]), { rig: 'teams', detail: 0.45, minRes: 16 });
  const tp = trunk.prims, th = trunk.hard;
  // the spine: a ridge of vertebrae from the croup to the withers
  const SP = [X([0, 0.64, -0.4]), X([0, 0.7, -0.2]), X([0, 0.71, 0.04]), X([0, 0.74, 0.24])];
  th.push(...twoLv(H.tube(SP, 0.022 * f, 24, 7).color(bone).pbr(0.55), H.tube(SP, 0.024 * f, 6, 4).color(bone).pbr(0.55)));
  for (let i = 0; i < 12; i++) { const q = lerp3(SP[0], SP[3], i / 11); th.push(slab(0.012 * f, 0.05 * f, 0.022 * f).rot(-15, 0, 0).at(q[0], q[1] + 0.035 * f, q[2]).color(bone).pbr(0.55).lod(1)); }
  // the ribs: hoops hanging from the spine, open below, a keel of breastbone
  for (let i = 0; i < 8; i++) {
    const t = i / 7, z = lerp(-0.14, 0.2, t), R0 = (0.15 + Math.sin(t * Math.PI) * 0.05) * f, cy = 0.71 - R0 / f * 1.0;
    th.push(...twoLv(H.torus(R0, 0.011 * f, 18, 5, Math.PI * 1.6).rot(0, 0, -54).scale(0.72, 1, 1).rot(8, 0, 0).at(...X([0, cy, z])).color(i % 3 ? bone : boneD).pbr(0.55),
      H.torus(R0, 0.012 * f, 8, 3, Math.PI * 1.6).rot(0, 0, -54).scale(0.72, 1, 1).at(...X([0, cy, z])).color(bone).pbr(0.55)));
  }
  th.push(...boneH(X([0, 0.4, -0.08]), X([0, 0.44, 0.24]), 0.018 * f, bone));
  // the pelvis and the shoulder blades (sculpted bone)
  const bq = (q) => q.color(bone).bump(0.0015, 30, 'noise').tint(0.2, 8).pbr(0.55);
  tp.push(bq(S.ellipsoid(0.11 * f, 0.06 * f, 0.1 * f).at(...X([0, 0.66, -0.32]))));
  for (const sx of [1, -1]) {
    tp.push(bq(S.ellipsoid(0.04 * f, 0.07 * f, 0.05 * f).rot(0, 0, sx * 25).at(...X([sx * 0.09, 0.62, -0.3])).blend(0.02 * f)));
    tp.push(bq(S.ellipsoid(0.015 * f, 0.09 * f, 0.05 * f).rot(-20, 0, sx * 10).at(...X([sx * 0.1, 0.62, 0.2]))));
    tp.push(S.sphere(0.022 * f).at(...X([sx * 0.11, 0.6, -0.3])).color(boneD).cut(0.008 * f));
  }
  tp.push(bq(S.capsule(X([0, 0.66, -0.4]), X([0, 0.56, -0.5]), 0.02 * f, 0.012 * f)));
  // rotten hide clinging to the haunch and the flank, one patch weeping
  for (const sx of [1, -1]) if (rnd() < 0.8) th.push(H.sheet(0.14 * f, 0.12 * f, 4, 4, (u, v) => [0, (noise3(u * 4, v * 4, sx) - 0.5) * 0.02, Math.sin(u * 3) * 0.02]).rot(0, sx * 90, 0).at(...X([sx * 0.12, 0.6, -0.26])).color(hide).pbr(0.8).shade((x, y, z) => (noise3(x * 60, y * 60, z * 60) > 0.6 ? rgb(flesh) : null)));
  // the harness: a red girth strap with gold studs; a tattered blanket in purple and yellow
  const blanketC = opt.blanket ?? PURP, blanket2 = opt.blanket2 ?? YEL;
  th.push(H.torus(0.19 * f, 0.012 * f, 22, 4).scale(0.75, 1, 1).rot(0, 0, 0).at(...X([0, 0.54, 0.08])).color(RED).pbr(0.6));
  const bl = (u, v) => { const a = (u - 0.5) * 2.0, R0 = 0.17; return [(Math.sin(a) * R0 - (u - 0.5) * 0.34) * f, 0, (Math.cos(a) * R0 - R0 + (v < 0.12 && (u * 8) % 1 < 0.5 ? -0.02 : 0)) * f]; };
  th.push(H.sheet(0.34 * f, 0.26 * f, 10, 4, bl).rot(-90, 0, 0).at(...X([0, 0.75, -0.06]))
    .color(blanketC).pbr(0.85).shade((x, y, z) => (Math.abs(Math.sin(y * 40)) > 0.85 ? rgb(blanket2) : noise3(x * 50, y * 50, z * 50) > 0.65 ? rgb(0x3a2a1a) : null)));
  for (const sx of [1, -1]) th.push(H.sphere(0.012 * f, 6).at(...X([sx * 0.14, 0.56, 0.08])).color(GOLD).pbr(0.3, 0.9).lod(1));
  // neck and skull, one node: vertebrae, a black tattered mane, the plume
  const NB = X([0, 0.74, 0.24]), nk = N(`${nm}N`, nm, NB, { rig: 'hnecks', detail: 0.55, minRes: 18 });
  const NK = [NB, X([0, 0.84, 0.36]), X([0, 0.95, 0.44])];
  nk.hard.push(...twoLv(H.tube(NK, [0.026 * f, 0.022 * f, 0.02 * f], 16, 7).color(bone).pbr(0.55), H.tube(NK, 0.024 * f, 4, 4).color(bone).pbr(0.55)));
  for (let i = 0; i < 6; i++) { const q = lerp3(NK[0], NK[2], i / 5); nk.hard.push(H.torus(0.026 * f, 0.008 * f, 8, 4).rot(55, 0, 0).at(...q).color(boneD).pbr(0.55).lod(1)); }
  for (let i = 0; i < 9; i++) {
    const q = lerp3(NK[0], NK[2], i / 8), sx = i % 2 ? 1 : -1, L = (0.1 + rnd() * 0.07) * f;
    nk.hard.push(H.tube([add3(q, [0, 0.02 * f, -0.01 * f]), add3(q, [sx * 0.03 * f, -0.02 * f, -0.05 * f]), add3(q, [sx * 0.05 * f, -L, -0.07 * f])], [0.012 * f, 0.009 * f, 0.002 * f], 8, 5).color(0x1a1614).pbr(0.85).lod(1));
  }
  nk.hard.push(H.tube([add3(NK[0], [0, 0.02, -0.02]), add3(NK[1], [0, 0.03 * f, -0.02 * f]), add3(NK[2], [0, 0.03 * f, -0.02 * f])], 0.02 * f, 6, 4).color(0x1a1614).pbr(0.85).from(2));
  // the skull: long, sockets dark, teeth bared; a bridle in red with a gold rosette
  const sq = (q) => q.color(bone).bump(0.001, 40, 'noise').tint(0.15, 10).pbr(0.5);
  const SK = X([0, 0.98, 0.47]), SN = X([0, 0.86, 0.66]);
  nk.prims.push(sq(S.ellipsoid(0.055 * f, 0.055 * f, 0.07 * f).at(...SK)));
  nk.prims.push(sq(S.capsule(SK, SN, 0.045 * f, 0.03 * f).blend(0.02 * f)));
  nk.prims.push(sq(S.capsule(add3(SK, [0, -0.04 * f, -0.02 * f]), add3(SN, [0, -0.035 * f, -0.01 * f]), 0.03 * f, 0.02 * f).blend(0.01 * f)));
  for (const sx of [1, -1]) {
    nk.prims.push(S.sphere(0.022 * f).at(...X([sx * 0.045, 0.995, 0.5])).color(0x1a1410).cut(0.006 * f));
    nk.prims.push(S.ellipsoid(0.008 * f, 0.012 * f, 0.03 * f).at(...X([sx * 0.016, 0.9, 0.64])).color(0x1a1410).cut(0.004 * f));
    nk.hard.push(H.sphere(0.006 * f, 6).at(...X([sx * 0.04, 0.99, 0.51])).color(0xb8e04a).glow(1.3).lod(1));
    nk.hard.push(H.cone(0.014 * f, 0.05 * f, 6).rot(-25, 0, sx * -15).at(...X([sx * 0.032, 1.04, 0.44])).color(boneD).pbr(0.6).lod(1));
  }
  nk.prims.push(S.box(0.04 * f, 0.012 * f, 0.16 * f, 0.004 * f).rot(-30, 0, 0).at(...X([0, 0.865, 0.57])).color(0x1a1410).cut(0.003 * f));
  for (let i = 0; i < 6; i++) for (const sx of [1, -1]) nk.hard.push(slab(0.008 * f, 0.016 * f, 0.008 * f).at(...X([sx * 0.02, 0.87 - i * 0.002, 0.6 - i * 0.022])).color(0xe0d6b8).pbr(0.4).lod(0));
  nk.prims.push(S.torus(0.05 * f, 0.006 * f).rot(0, 90, 0).rot(-40, 0, 0).at(...X([0, 0.92, 0.58])).color(RED).paint(0.002, 0.004));
  nk.hard.push(H.cyl(0.016 * f, 0.016 * f, 0.008 * f, 10).rot(0, 0, 90).at(...X([0.052, 0.95, 0.52])).color(GOLD).pbr(0.3, 0.9).lod(1));
  // the plume: red and white, nodding over the brow
  const pl0 = X([0, 1.03, 0.46]), pl1 = X([0, 1.16, 0.42]), pl2 = X([0, 1.22, 0.34]);
  nk.hard.push(H.tube([pl0, pl1, pl2], [0.03 * f, 0.034 * f, 0.004 * f], 14, 8).color(RED).pbr(0.9).shade((x, y, z) => (y > pl1[1] - 0.01 * f ? rgb(CREAM) : null)));
  nk.hard.push(H.cyl(0.012 * f, 0.014 * f, 0.03 * f, 8).at(...pl0).color(GOLD).pbr(0.3, 0.9).lod(1));
  // the legs: bare bone, hooves black and split
  const LEGS = [['FL', 1, [0.1, 0.58, 0.2], [0.1, 0.34, 0.24], [0.1, 0.08, 0.2], [0.1, 0, 0.24]], ['FR', -1, [0.1, 0.58, 0.2], [0.1, 0.34, 0.24], [0.1, 0.08, 0.2], [0.1, 0, 0.24]],
    ['BL', 1, [0.1, 0.62, -0.3], [0.11, 0.4, -0.2], [0.1, 0.2, -0.36], [0.1, 0, -0.32]], ['BR', -1, [0.1, 0.62, -0.3], [0.11, 0.4, -0.2], [0.1, 0.2, -0.36], [0.1, 0, -0.32]]];
  for (const [ln, sx, a, b, c, d] of LEGS) {
    const [J, K, A, F] = [a, b, c, d].map((p) => X([p[0] * sx, p[1], p[2]]));
    const up = N(`${nm}leg${ln}`, nm, J, { rig: 'hlegs', detail: 1 }), lo = N(`${nm}shin${ln}`, `${nm}leg${ln}`, K, { rig: 'hshins', detail: 1 });
    up.hard.push(...boneH(J, K, 0.022 * f, bone), H.sphere(0.03 * f, 8).at(...J).color(bone).pbr(0.55).lod(1));
    lo.hard.push(H.sphere(0.024 * f, 8).at(...K).color(boneD).pbr(0.55).lod(1), ...boneH(K, A, 0.017 * f, bone), ...boneH(A, F, 0.014 * f, bone));
    lo.hard.push(H.cyl(0.024 * f, 0.03 * f, 0.04 * f, 8).at(F[0], F[1] + 0.02 * f, F[2] + 0.005 * f).color(0x1a1614).pbr(0.6));
    lo.hard.push(H.torus(0.02 * f, 0.005 * f, 8, 4).rot(90, 0, 0).at(...lerp3(K, A, 0.5)).color(RED).pbr(0.7).lod(0));
  }
  // the tail: a few vertebrae and a black hank of hair
  const TL = [X([0, 0.62, -0.46]), X([0, 0.52, -0.54]), X([0, 0.34, -0.56])];
  th.push(H.tube(TL, [0.03 * f, 0.025 * f, 0.004 * f], 10, 6).color(0x1a1614).pbr(0.85));
  return { trunk, neck: nk };
}
/** reins / traces from a to b: a sagging leather line */
function trace(a, b, sag = 0.05, r = 0.006, c = 0x3a2418) { const m = add3(lerp3(a, b, 0.5), [0, -sag, 0]); return H.tube([a, m, b], r, 10, 4).color(c).pbr(0.8); }
/** an imp on its own node: centre c, radius r, facing yaw (deg); returns { node, hands, top, foot } */
function impNode(N, name, parent, c, r, rnd, opt = {}, rig = 'crew', C = IMPC) {
  const m = imp(rnd, r, { ...C, hat: opt.hatC ?? C.hat, hat2: opt.hatC2 ?? C.hat2 }, opt);
  const yaw = opt.yaw ?? 0, tilt = opt.tilt ?? 0, pitch = opt.pitch ?? 0;
  const pl = placeImp(m, c, yaw, tilt, pitch);
  const node = N(name, parent, add3(c, [0, m.foot, 0]), { rig, detail: opt.detail ?? 0.72, minRes: 22 });
  node.prims.push(...pl.prims); node.hard.push(...pl.hard);
  return { node, hands: m.hands.map((h) => turnPt(h, c, yaw, tilt, pitch)), foot: add3(c, [0, m.foot, 0]), top: add3(c, [0, r, 0]) };
}
/** a little cloud of puffs (steam, smoke, bile mist) as one node: n blobs about c, radius R */
function puffNode(N, name, parent, c, R, n, color, rnd, rig = 'steam', glow = 0) {
  const p = N(name, parent, c, { rig, detail: 1 });
  for (let i = 0; i < n; i++) {
    const q = add3(c, [(rnd() - 0.5) * R * 1.4, rnd() * R * 1.2, (rnd() - 0.5) * R * 1.4]);
    const piece = H.sphere(R * (0.4 + rnd() * 0.35), 8).at(...q).color(color).pbr(1);
    if (glow) piece.glow(glow);
    p.hard.push(piece);
  }
  return p;
}

// ---------- the plague style (plague_style.md): diseased skins, horns, hoods, motley, split bellies ----------
const SKINS = { mustard: 0xc8ae5a, olive: 0xa4a464, mauve: 0xb48a96, corpse: 0xdacbb4 };
const IVORY = 0xd6c8a2, RUSTRED = 0x9a3a2a, MUSTARD = 0xc89a2a, LIME = 0x8aa83a, MAGENTA = 0x8a2a6a;
/** blotches of bruise and fever painted over a part's sculpt near centre c */
function blotches(part, rnd, c, n, r, w = [1, 1, 1], base = null) {
  const surf = surfaceOf(base ?? part.prims.slice());
  for (let i = 0; i < n; i++) { const [q] = surf(c, rdir(rnd, w)); part.prims.push(S.sphere(r * (0.7 + rnd() * 0.8)).at(...q).color([0xb05a5a, 0x8a4a6a, 0x9aa84a, 0xc87a6a][i % 4]).tint(0.3, 40).paint(r * 0.5)); }
}
/** a crooked horn (or a pair) from a human head H0, through whatever hat it wears; side sx (0 = a pair) */
function headHorns(H0, sx = 0, len = 1, cols = HORN) {
  const s = H0.s, out = [];
  for (const k of sx ? [sx] : [1, -1]) {
    const b = H0.L(k * 0.03, 0.055, 0.0), d = (x, y, z) => add3(b, [k * x * s * len, y * s * len, z * s * len]);
    out.push(...horn([b, d(0.02, 0.04, -0.005), d(0.05, 0.08, -0.02), d(0.05, 0.12, 0.01), d(0.03, 0.14, 0.035)], 0.013 * s, cols, { rings: 8 }));
  }
  H0.hd.hard.push(...out);
}
/** a lolling tongue from an open mouth, drooling */
function lollTongue(H0, len = 1) {
  const a = H0.L(0, -0.038, 0.055), b = H0.L(0.006, -0.07 * len, 0.08), c = H0.L(0.01, -0.09 * len, 0.074);
  H0.hd.prims.push(S.capsule(a, b, 0.012 * H0.s, 0.01 * H0.s).color(0xc06070).pbr(0.2).blend(0.004), S.capsule(b, c, 0.01 * H0.s, 0.008 * H0.s).color(0xc06070).pbr(0.2).blend(0.004));
  H0.hd.hard.push(...drip(c, 0.05, SLIME, 0.003).map((h) => h.lod(0)));
}
/** an eye sewn shut over a weeping socket (H0 head, side sx) */
function sewnEye(H0, sx) {
  const p = H0.L(sx * 0.0205, -0.0005, 0.05);
  H0.hd.hard.push(H.sphere(0.0115 * H0.s, 10).scale(1.1, 0.9, 0.8).at(...p).color(0x8a5a5a).pbr(0.5));
  for (let i = 0; i < 3; i++) H0.hd.hard.push(slab(0.0015, 0.016 * H0.s, 0.002).at(...add3(p, [(i - 1) * 0.006, 0, 0.009])).color(0x1a1010).lod(0));
}
/** a single great eye in the brow (the seer's third eye, a cyclops) */
function browEye(H0, r = 0.016, color = 0x9ae04a) {
  const p = H0.L(0, 0.03, 0.058);
  H0.hd.prims.push(S.sphere(r * 1.5 * H0.s).at(...add3(p, [0, 0, -0.006])).color(0x8a4a5a).paint(r * 0.6));
  H0.hd.hard.push(eyeAt(p, [0, 0.05, 1], r * H0.s, { iris: color, white: 0xd8d098, pupilR: 0.3 }, 14));
}
/** a jester hood over a human head: two colours, `pts` bell-tipped points, a dagged collar */
function jesterHood(H0, cA, cB, pts = 2, rnd = Math.random) {
  const L = H0.L, s = H0.s, hp = H0.hd.prims, hh = H0.hd.hard;
  hp.push(S.ellipsoid(0.07 * s, 0.075 * s, 0.07 * s).at(...L(0, 0.02, -0.03)).color(cA).bump(0.0012, 70, 'weave').tint(0.25, 12).pbr(0.85).paint(0.004, 0.012));
  hp.push(S.ellipsoid(0.04 * s, 0.075 * s, 0.07 * s).at(...L(0.035, 0.02, -0.03)).color(cB).bump(0.0012, 70, 'weave').tint(0.25, 12).pbr(0.85).paint(0.004, 0.012));
  hp.push(S.torus(0.052 * s, 0.008 * s).rot(80, 0, 0).at(...L(0, 0.0, 0.035)).color(cB).pbr(0.85).blend(0.004));
  for (let i = 0; i < pts; i++) {
    const sx = pts === 1 ? 0 : (i / (pts - 1)) * 2 - 1, b = L(sx * 0.04, 0.06, -0.02);
    const P = [b, add3(b, [sx * 0.05 * s, 0.07 * s, -0.03 * s]), add3(b, [sx * 0.11 * s, 0.06 * s, -0.04 * s]), add3(b, [sx * 0.13 * s, 0.0, -0.02 * s])];
    if (!sx) { P[1] = add3(b, [0, 0.08 * s, -0.04 * s]); P[2] = add3(b, [0.02 * s, 0.13 * s, -0.08 * s]); P[3] = add3(b, [0.04 * s, 0.1 * s, -0.13 * s]); }
    hh.push(H.tube(P, [0.028 * s, 0.02 * s, 0.012 * s, 0.004 * s], 14, 8).color(i % 2 ? cB : cA).pbr(0.85).shade((x, y, z) => (noise3(x * 90, y * 90, z * 90) > 0.65 ? rgb(0x4a4a2a) : null)));
    hh.push(...bell(add3(P[3], [0, -0.004, 0]), 0.012 * s, BRASS, false));
  }
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; hh.push(H.cone(0.014 * s, 0.03 * s, 4).rot(180, 0, 0).at(...L(Math.sin(a) * 0.06, -0.085, Math.cos(a) * 0.05 - 0.005)).color(i % 2 ? cA : cB).pbr(0.85).lod(1)); }
}
/** diamond motley painted through a torso between y0 and y1 */
function motley(prims, cB, y0, y1, d = 0.05) {
  for (let y = y0, row = 0; y <= y1; y += d * 0.7, row++) for (let x = -0.2 + (row % 2) * d * 0.5; x <= 0.2; x += d) prims.push(S.box(d * 0.5, d * 0.5, 0.4, 0.002).rot(0, 0, 45).at(x, y, 0).color(cB).paint(0.003));
}
/** a split in the belly at c (facing +Z), coils of gut slipping out, drooling */
function splitBelly(part, c, r, rnd, gutC = GUT) {
  part.prims.push(S.ellipsoid(r * 0.9, r * 0.5, r * 0.6).at(...c).color(0x6a1a1a).cut(r * 0.2));
  part.prims.push(S.ellipsoid(r * 1.1, r * 0.7, r * 0.5).at(...add3(c, [0, 0, -r * 0.1])).color(0x8a3a3a).paint(r * 0.3));
  const q0 = add3(c, [-r * 0.4, 0, 0]);
  part.hard.push(...gut([q0, add3(c, [0, -r * 0.3, r * 0.6]), add3(c, [r * 0.5, -r * 0.6, r * 0.5]), add3(c, [r * 0.2, -r * 1.3, r * 0.7]), add3(c, [-r * 0.4, -r * 1.5, r * 0.5])], r * 0.18, gutC));
  part.hard.push(...gut([add3(c, [r * 0.3, 0.0, 0]), add3(c, [r * 0.6, -r * 0.2, r * 0.5]), add3(c, [r * 0.1, -r * 0.5, r * 0.75])], r * 0.15, tone(gutC, 0, 0, -0.06)));
  part.hard.push(...drip(add3(c, [r * 0.2, -r * 1.55, r * 0.6]), r * 0.6, SLIME, r * 0.05));
}
/** the plague dressing every performer gets: boils on the torso and arms, bruise blotches, flies round the head */
function plagueBody(N, B, H0, rnd, opt = {}) {
  poxOver(B.torso, rnd, [0, 0.7, 0], opt.boils ?? 9, opt.boilR ?? 0.012, [1, 1, 1], [0, 0, 0.2]);
  blotches(B.torso, rnd, [0, 0.7, 0], opt.blotch ?? 6, 0.02);
  for (const nm of ['armL', 'armR', 'foreL', 'foreR']) { const n = N.nodes.find((x) => x.name === nm); if (n && n.prims.length) { const c = n.o; poxOver(n, rnd, add3(c, [0, -0.08, 0]), 2, 0.009, [1, 1, 1], [0, -0.5, 0], n.prims.slice(0, 3)); } }
  if (H0) { blotches(H0.hd, rnd, H0.c, 4, 0.008, [1, 1, 1], H0.hd.prims.slice(0, 3)); if (opt.flies !== false) flyCloud(N, H0.hd.name, add3(H0.c, [0, 0.05, 0]), 0.14, 10, rnd, 0.006, 0.12); }
}

// =====================================================================================
//  the second plague correction (plague_style.md): hunched, lumpy, daemon-faced cultists in rotted clothes
// =====================================================================================
const _pv = new THREE.Vector3();
/** the centre of a sculpt prim or a hard piece, in the shared rest space */
function pieceCentre(q) {
  if (q.geo) {
    if (!q.geo.boundingBox) q.geo.computeBoundingBox();
    q.geo.boundingBox.getCenter(_pv);
  } else if (q.type === 2) {
    const a = q.p.a, b = q.p.b;
    _pv.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  } else _pv.set(0, 0, 0);
  _pv.applyMatrix4(q.m);
  return [_pv.x, _pv.y, _pv.z];
}
/** turn a point about the X axis through P by deg (positive tips +Y toward +Z) */
function rotXAbout(p, P, deg) {
  const r = deg * DEG, d = sub3(p, P), c = Math.cos(r), s = Math.sin(r);
  return [p[0], P[1] + d[1] * c - d[2] * s, P[2] + d[1] * s + d[2] * c];
}
const pieceRot = (q, P, deg) => q.at(-P[0], -P[1], -P[2]).rot(deg, 0, 0).at(P[0], P[1], P[2]);
function subtreeOf(nodes, root) {
  const out = [root];
  for (let i = 0; i < out.length; i++) for (const n of nodes) if (n.parent === out[i].name) out.push(n);
  return out;
}
function turnSub(sub, P, deg) { for (const n of sub) { n.o = rotXAbout(n.o, P, deg); for (const q of flat(n.prims)) pieceRot(q, P, deg); for (const q of flat(n.hard)) pieceRot(q, P, deg); } }
function shiftSub(sub, d) { for (const n of sub) { n.o = add3(n.o, d); for (const q of flat(n.prims)) q.at(d[0], d[1], d[2]); for (const q of flat(n.hard)) q.at(d[0], d[1], d[2]); } }
/**
 * Hunch a built body before finish(): the torso bends forward about the waist (pieces turn more the higher they sit, so
 * the spine curves), the head rides forward and low but turns back up to face ahead, the arms move with their shoulders
 * and keep their aim (so a gun still points where it did). opt: { pivot, deg, y0, y1, head (0..1 of the bend undone at
 * the neck), arms (0..1 of the bend the arms take), drop (lower the whole upper body) }
 */
function hunch(N, opt = {}) {
  const nodes = N.nodes, tn = opt.torso ?? 'torso', torso = nodes.find((n) => n.name === tn);
  if (!torso) return;
  const P = opt.pivot ?? [0, 0.54, 0], deg = opt.deg ?? 32, y0 = opt.y0 ?? 0.55, y1 = opt.y1 ?? 0.86;
  const ang = (y) => deg * smooth((y - y0) / (y1 - y0));
  for (const q of [...flat(torso.prims), ...flat(torso.hard)]) pieceRot(q, P, ang(pieceCentre(q)[1]));
  for (const ch of nodes.filter((n) => n.parent === tn)) {
    const a = ang(ch.o[1]), sub = subtreeOf(nodes, ch);
    if (ch.rig === 'arms' || (opt.follow || []).includes(ch.name)) {
      const keep = opt.arms ?? 0, to = rotXAbout(ch.o, P, a);
      if (keep) turnSub(sub, ch.o, a * keep);
      shiftSub(sub, sub3(to, ch.o));
    } else {
      turnSub(sub, P, a);
      if (ch.rig === 'head') turnSub(sub, ch.o, -a * (opt.head ?? 0.8));
    }
  }
  if (opt.drop) { const d = [0, -opt.drop, 0]; shiftSub(subtreeOf(nodes, torso), d); }
}
/** bent, splayed knees for a stooped body (P.legs of humanBody): hip at y = 0.5 s */
const bentLegs = (s = 1, wide = 1, bend = 1) => (sx) => [[sx * 0.085 * wide, 0.5 * s, -0.01], [sx * 0.1 * wide, 0.27 * s, 0.075 * bend], [sx * 0.09 * wide, 0.065, -0.02], [sx * 0.095 * wide, 0, 0.01]];

/** lumps of flesh: tumours, warts and fat bulges blended into a part's surface (n of them, radius r) */
function lumps(part, rnd, c, n, r, skinFn, w = [1, 1, 1], bias = [0, 0, 0], base = null) {
  const surf = surfaceOf(base ?? part.prims.slice());
  for (let i = 0; i < n; i++) {
    const [q, nn] = surf(c, rdir(rnd, w, bias)), rr = r * (0.55 + rnd() * 0.8);
    part.prims.push(skinFn(S.sphere(rr).at(...add3(q, mul3(nn, -rr * 0.35)))).blend(rr * 0.7));
    if (i % 3 === 0) part.prims.push(S.sphere(rr * 0.4).at(...add3(q, mul3(nn, rr * 0.45))).color(0xc8b060).pbr(0.2).blend(rr * 0.3));
  }
}
/** rolls of fat round a belly: raised bands with a dark crease under each (centre c, radii R, n rolls going down) */
function fatRolls(part, c, R, n, skinFn, crease) {
  for (let i = 0; i < n; i++) {
    const y = c[1] - R[1] * (0.15 + i * 0.32), k = Math.sqrt(Math.max(0.2, 1 - ((y - c[1]) / R[1]) ** 2));
    part.prims.push(skinFn(S.torus(R[0] * k * 0.92, R[1] * 0.1).scale(1).at(c[0], y, c[2] + R[2] * 0.05)).blend(R[1] * 0.12));
    part.prims.push(S.torus(R[0] * k * 0.95, R[1] * 0.04).at(c[0], y - R[1] * 0.12, c[2] + R[2] * 0.05).color(crease).paint(R[1] * 0.05, -R[1] * 0.02));
  }
}
/** a sunken chest's ribs showing through skin: n raised ridges either side of the breastbone at c (width w) */
function ribs(part, c, n, w, skinFn, gap = 0.028) {
  for (let i = 0; i < n; i++) for (const sx of [1, -1]) {
    const y = c[1] - i * gap;
    part.prims.push(skinFn(S.capsule([c[0] + sx * 0.012, y, c[2]], [c[0] + sx * w, y - 0.02, c[2] - w * 0.45], 0.006, 0.004)).blend(0.006));
  }
}
/** rot holes in clothing: skin showing through ragged holes with a dark frayed rim (n holes about c) */
function rotHoles(part, rnd, c, n, r, skin, w = [1, 1, 1], bias = [0, 0, 0.3], base = null) {
  const surf = surfaceOf(base ?? part.prims.slice());
  for (let i = 0; i < n; i++) {
    const [q] = surf(c, rdir(rnd, w, bias)), rr = r * (0.6 + rnd() * 0.8);
    part.prims.push(S.ellipsoid(rr * 1.25, rr * 1.1, rr * 1.25).at(...q).color(0x2a1e14).paint(rr * 0.25));
    part.prims.push(S.ellipsoid(rr, rr * (0.8 + rnd() * 0.5), rr).at(...q).color(skin).tint(0.3, 30).paint(rr * 0.15, -rr * 0.15));
    if (i % 2) part.prims.push(S.sphere(rr * 0.35).at(...q).color(0x8a3a30).paint(rr * 0.2));
  }
}
/** rags: strips of rotten cloth hanging from a ring (centre c, radii rx / rz) down by len; close levels only */
function tatters(part, rnd, c, rx, rz, n, len, color, arc = [0, Math.PI * 2]) {
  for (let i = 0; i < n; i++) {
    const a = arc[0] + (arc[1] - arc[0]) * ((i + rnd() * 0.6) / n), L = len * (0.5 + rnd() * 0.7), wd = 0.018 + rnd() * 0.02;
    const p = [c[0] + Math.sin(a) * rx, c[1], c[2] + Math.cos(a) * rz];
    const sh = (x, y, z) => (noise3(x * 80, y * 80, z * 80) > 0.6 ? rgb(0x2a2414) : null);
    part.hard.push(H.sheet(wd, L, 1, 4, (u, v) => [Math.sin(v * 5 + i) * 0.006, 0, (1 - v) * L * 0.18 + Math.sin(v * 7 + i) * 0.004]).rot(0, a / DEG, 0).at(p[0], p[1] - L / 2, p[2]).color(tone(color, 0, -0.05, -0.04 - rnd() * 0.08)).pbr(0.9).shade(sh).lod(1));
  }
}
/** knobbed, warty arms: a swollen elbow and wrist, a wart or two (A from humanArm) */
function gnarlArm(A, rnd, skinFn, r = 0.03) {
  A.up.prims.push(skinFn(S.sphere(r * 1.15).at(...A.El)).blend(r * 0.4));
  A.fo.prims.push(skinFn(S.sphere(r * 0.95).at(...lerp3(A.El, A.Wr, 0.95))).blend(r * 0.4));
  for (let i = 0; i < 2; i++) A.fo.prims.push(skinFn(S.sphere(r * (0.3 + rnd() * 0.3)).at(...add3(lerp3(A.El, A.Wr, 0.3 + rnd() * 0.4), [(rnd() - 0.5) * r, r * 0.5, (rnd() - 0.5) * r]))).blend(r * 0.3));
}

/**
 * A plague cultist's head: misshapen, oversized, lumpy, with a daemon's face. Keeps humanHead's frame (L in a man's head
 * units, scaled by s; returns { hd, L, c, s, top }) so hoods, horns, hats and tongues still fit. F:
 *   c, s (1.3 .. 1.6), wide, sk, skin, rnd, detail
 *   eyes   'cyclops' (one great eye) | 'odd' (one bulging, one small and milky) | 'sunk' (two sunken pin-eyes)
 *   mouth  'grin' (a wide grin of rotten teeth) | 'gape' (a gaping drooling maw)
 *   nose   'bulb' (a bulbous warty nose) | 'rot' (rotted away to a hole) | 'slit'
 *   lumps  tumours on the skull;  tusks;  ears 'point' | 'rag' | none;  eyeCol;  drool
 */
function plagueHead(N, parent, nb, F, name = 'head', rig = 'head') {
  const s = F.s ?? 1.4, wd = F.wide ?? 1.08, c = F.c, sk = F.sk, rnd = F.rnd ?? rng(7);
  const L = (x, y, z) => [c[0] + x * s * wd, c[1] + y * s, c[2] + z * s];
  const hd = N(name, parent, nb, { rig, detail: F.detail ?? 1.25, minRes: 24 });
  const p = hd.prims, hard = hd.hard, skin = F.skin, skinD = tone(skin, 0.02, -0.06, -0.2), lip = mix(skin, 0x6a2a2a, 0.55);
  // a thick short neck thrust forward; a low lumpy skull; a heavy jowled face mass
  p.push(sk(S.capsule(nb, L(0, -0.05, -0.006), 0.036 * s, 0.032 * s)));
  p.push(sk(S.ellipsoid(0.055 * s * wd, 0.05 * s, 0.058 * s).at(...L(0, 0.008, -0.012))));
  p.push(sk(S.ellipsoid(0.05 * s * wd, 0.042 * s, 0.046 * s).at(...L(0, -0.03, 0.018)).blend(0.018 * s)));
  p.push(sk(S.ellipsoid(0.047 * s * wd, 0.014 * s, 0.018 * s).rot(-12, 0, 0).at(...L(0, 0.017, 0.049)).blend(0.012 * s)).color(skinD));
  for (const sx of [1, -1]) {
    p.push(sk(S.ellipsoid(0.022 * s, 0.026 * s, 0.022 * s).at(...L(sx * 0.04, -0.052, 0.018)).blend(0.016 * s)));        // sagging jowls
    p.push(sk(S.ellipsoid(0.014 * s, 0.012 * s, 0.012 * s).at(...L(sx * 0.036, -0.008, 0.044)).blend(0.012 * s)));       // swollen cheek
  }
  p.push(sk(S.ellipsoid(0.034 * s * wd, 0.02 * s, 0.026 * s).at(...L(0, -0.078, 0.022)).blend(0.016 * s)));               // the wattle under the chin
  for (let i = 0; i < (F.lumps ?? 4); i++) {
    const a = rnd() * Math.PI * 2, b = 0.2 + rnd() * 1.0, d = [Math.cos(b) * Math.sin(a), Math.sin(b), Math.cos(b) * Math.cos(a) * 0.8 - 0.25];
    p.push(sk(S.sphere((0.011 + rnd() * 0.013) * s).at(...L(d[0] * 0.054, 0.008 + d[1] * 0.05, -0.012 + d[2] * 0.056))).blend(0.008 * s));
  }
  // eyes
  const eyes = F.eyes ?? 'odd', eyeCol = F.eyeCol ?? 0xd8c040;
  if (eyes === 'cyclops') {
    const e = L(0, 0.002, 0.05);
    p.push(S.sphere(0.024 * s).at(...e).color(0x2a0e0a).cut(0.006 * s));
    hard.push(eyeAt(add3(e, [0, 0, -0.004 * s]), [0, -0.05, 1], 0.021 * s, { iris: eyeCol, white: 0xd8cc8a, pupilR: 0.26 }, 16));
    p.push(sk(S.ellipsoid(0.03 * s, 0.011 * s, 0.02 * s).rot(-16, 0, 0).at(...L(0, 0.024, 0.052)).blend(0.006 * s)).color(skinD));
    p.push(sk(S.ellipsoid(0.026 * s, 0.008 * s, 0.014 * s).at(...L(0, -0.02, 0.058)).blend(0.006 * s)).color(mix(skin, 0x6a3a4a, 0.4)));
  } else {
    for (const sx of [1, -1]) {
      const big = eyes === 'odd' ? sx > 0 : false, er = (eyes === 'odd' ? (big ? 0.015 : 0.0075) : 0.008) * s;
      const e = L(sx * 0.024, big ? 0.004 : -0.004, 0.05);
      p.push(S.sphere(er * 1.35).at(...e).color(0x2a0e0a).cut(er * 0.3));
      p.push(S.sphere(er * 2.1).at(...e).color(tone(skinD, 0, 0, -0.08)).paint(er * 0.8));
      const look = big || eyes === 'sunk' ? { iris: eyeCol, white: 0xd8c890, pupilR: 0.28 } : { iris: 0xd0d0b8, rim: 0xb8b8a0, white: 0xc8c8a8, pupilR: 0.1 };
      hard.push(eyeAt(add3(e, [0, 0, big ? 0.002 : -0.004 * s]), [sx * 0.15, 0, 1], er, look, 12));
      p.push(sk(S.ellipsoid(er * 1.6, er * 0.55, er * 1.1).rot(-18, 0, sx * -10).at(...add3(e, [0, er * 1.0, 0])).blend(0.004 * s)).color(skinD));
    }
  }
  // the nose
  const nose = F.nose ?? 'bulb';
  if (nose === 'bulb') {
    const nc = mix(skin, 0x8a3a5a, 0.55);
    p.push(sk(S.capsule(L(0, 0.004, 0.058), L(0, -0.014, 0.07), 0.007 * s, 0.01 * s)).blend(0.006 * s));
    p.push(S.sphere(0.019 * s).at(...L(0, -0.02, 0.074)).color(nc).bump(0.001 * s, 90, 'rock').tint(0.3, 30).pbr(0.35).blend(0.006 * s));
    for (let i = 0; i < 3; i++) p.push(S.sphere(0.005 * s).at(...L((rnd() - 0.5) * 0.03, -0.02 + (rnd() - 0.5) * 0.02, 0.088)).color(tone(nc, 0, 0, -0.08)).blend(0.003 * s));
  } else if (nose === 'rot') {
    p.push(S.ellipsoid(0.014 * s, 0.017 * s, 0.014 * s).at(...L(0, -0.014, 0.062)).color(0x1a0806).cut(0.004 * s));
    p.push(S.ellipsoid(0.02 * s, 0.022 * s, 0.012 * s).at(...L(0, -0.014, 0.06)).color(0x8a3a34).paint(0.004 * s));
  } else for (const sx of [1, -1]) p.push(S.ellipsoid(0.004 * s, 0.008 * s, 0.006 * s).at(...L(sx * 0.008, -0.016, 0.064)).color(0x1a0806).cut(0.002 * s));
  // the mouth: a grin of rotten pegs from jowl to jowl, or a gaping drooling maw
  const gape = F.mouth === 'gape', mw = (gape ? 0.03 : 0.04) * s * wd, mh = (gape ? 0.022 : 0.008) * s, my = -0.046;
  p.push(S.ellipsoid(mw, mh, 0.026 * s).rot(-6, 0, 0).at(...L(0, my, 0.058)).color(0x1e0806).cut(0.004 * s));
  p.push(S.ellipsoid(mw * 1.12, mh + 0.007 * s, 0.018 * s).rot(-6, 0, 0).at(...L(0, my, 0.06)).color(lip).paint(0.004 * s));
  const nt = gape ? 7 : 9;
  for (let i = 0; i < nt; i++) {
    if (rnd() < 0.2) continue;
    const u = (i / (nt - 1) - 0.5) * 2, x = u * mw * 0.9 / (s * wd), z = 0.062 - Math.abs(u) * 0.016, tc = rnd() < 0.45 ? 0x6a5a26 : rnd() < 0.5 ? 0x9a8a4a : 0xd0c090;
    hard.push(spike(L(x, my + mh / s * 0.9, z), [(rnd() - 0.5) * 0.4, -1, 0.15], (0.008 + rnd() * 0.008) * s, 0.003 * s, tc, [0, 0, 1], 0.1).lod(1));
    if (gape || i % 2) hard.push(spike(L(x * 0.9, my - mh / s * 0.9, z - 0.002), [(rnd() - 0.5) * 0.4, 1, 0.15], (0.006 + rnd() * 0.006) * s, 0.0026 * s, tc, [0, 0, 1], 0.1).lod(1));
  }
  if (F.tusks) for (const sx of [1, -1]) hard.push(spike(L(sx * mw / (s * wd) * 0.85, my - 0.004, 0.056), [sx * 0.3, 1, 0.25], 0.026 * s, 0.006 * s, BONE, [sx, 0, 0], -0.25));
  if (gape) {
    p.push(S.capsule(L(0, my - 0.008, 0.05), L(0.004, my - 0.03, 0.078), 0.011 * s, 0.009 * s).color(0xb85a66).pbr(0.2).blend(0.004 * s));
    hard.push(...drip(L(0.004, my - 0.034, 0.08), 0.06 * s, SLIME, 0.003 * s));
  }
  if (F.drool !== false) hard.push(...drip(L(-mw / (s * wd) * 0.7, my - 0.006, 0.062), 0.045 * s, SLIME, 0.0025 * s));
  // ears: small and ragged, or pointed
  if (F.ears !== false) for (const sx of [1, -1]) {
    const pt = F.ears === 'point';
    p.push(sk(S.ellipsoid(0.007 * s, (pt ? 0.022 : 0.014) * s, 0.012 * s).rot(pt ? -30 : 0, sx * 25, sx * (pt ? -50 : 8)).at(...L(sx * 0.055, pt ? 0.006 : -0.006, -0.006)).blend(0.005 * s)));
    p.push(S.sphere(0.006 * s).at(...L(sx * 0.06, (pt ? 0.016 : 0.002), -0.006)).color(skin).cut(0.002 * s));
  }
  // warts and a weeping boil or two
  for (let i = 0; i < 3; i++) p.push(sk(S.sphere((0.003 + rnd() * 0.003) * s).at(...L((rnd() - 0.5) * 0.09, -0.04 + rnd() * 0.06, 0.04 + rnd() * 0.02))).color(tone(skin, 0, 0, -0.06)).blend(0.002 * s));
  for (let i = 0; i < 2; i++) { const sx = i ? -1 : 1, q = L(sx * (0.042 + rnd() * 0.01), -0.024 + rnd() * 0.03, 0.03); boil(hd, q, norm3([sx * 0.7, 0.1, 0.7]), 0.007 * s); }
  return { hd, L, c, s, top: L(0, 0.058, -0.01) };
}
/** the cultist's skin, lumpier and blotchier than a man's */
const rotSkinF = (skin) => (q) => q.color(skin).bump(0.0024, 24, 'rock').tint(0.34, 7).pbr(0.58, 0);
/** a hunchback's hump on the upper back, in the coat's cloth (or skin) */
function hump(T, fn, r = 1, y = 0.79, z = -0.075) {
  T.prims.push(fn(S.ellipsoid(0.13 * r, 0.11 * r, 0.1 * r).at(0, y, z)).blend(0.05));
  T.prims.push(fn(S.ellipsoid(0.08 * r, 0.07 * r, 0.06 * r).at(0.045, y + 0.05, z - 0.03)).blend(0.04));
}
/** a sagging gut that overhangs the belt (part centre c, radii R) */
function saggingGut(T, fn, c, R) {
  T.prims.push(fn(S.ellipsoid(R[0], R[1], R[2]).at(...c)).blend(0.04));
  T.prims.push(fn(S.ellipsoid(R[0] * 0.85, R[1] * 0.5, R[2] * 0.75).at(c[0], c[1] - R[1] * 0.6, c[2] + R[2] * 0.15)).blend(0.04));
}

// =====================================================================================
//  the carnival's foot: barker, harpoon-gunner, tent-pole pikeman, ribbon-pole dancer, hoop-hurler
// =====================================================================================
/** vertical stripes painted through a torso: slabs every `gap` across x, from y0 to y1 */
function vStripes(prims, color, y0, y1, gap = 0.04, w = 0.014, x0 = -0.2, x1 = 0.2) {
  for (let x = x0; x <= x1 + 1e-6; x += gap) prims.push(S.box(w, y1 - y0, 0.4, 0.002).at(x, (y0 + y1) / 2, 0).color(color).tint(0.35, 9).paint(0.003));
}
/** horizontal stripes: slabs every `gap` up y */
function hStripes(prims, color, y0, y1, gap = 0.04, w = 0.014) {
  for (let y = y0; y <= y1 + 1e-6; y += gap) prims.push(S.box(0.5, w, 0.4, 0.002).at(0, y, 0).color(color).tint(0.35, 9).paint(0.003));
}
/** a straw boater on a head (H0 from humanHead) */
function boater(H0, straw = 0xd8c078, band = RED, tilt = -8) {
  const L = H0.L, k = H0.s ?? 1, sh = (x, y, z) => (Math.sin(y * 900 / k) > 0.5 ? rgb(tone(straw, 0, 0, -0.1)) : noise3(x * 60, y * 60, z * 60) > 0.66 ? rgb(0x5a4a24) : null);
  H0.hd.hard.push(H.cyl(0.058 * k, 0.06 * k, 0.04 * k, 22).rot(tilt, 0, 0).at(...L(0, 0.066, -0.01)).color(straw).pbr(0.85).shade(sh));
  H0.hd.hard.push(H.cyl(0.098 * k, 0.098 * k, 0.005 * k, 26).rot(tilt, 0, 0).at(...L(0, 0.048, -0.008)).color(straw).pbr(0.85).shade((x, y, z) => (Math.sin(Math.hypot(x, z) * 700 / k) > 0.4 ? rgb(tone(straw, 0, 0, -0.08)) : noise3(x * 50, y * 50, z * 50) > 0.64 ? rgb(0x4a3a1a) : null)));
  H0.hd.hard.push(H.cyl(0.0605 * k, 0.0615 * k, 0.014 * k, 22, true).rot(tilt, 0, 0).at(...L(0, 0.058, -0.01)).color(band).pbr(0.7));
}
/** rotten teeth: a few brown pegs in a grin */
function badTeeth(H0, rnd, n = 4) {
  for (let i = 0; i < n; i++) { const x = (rnd() - 0.5) * 0.03; H0.hd.hard.push(slab(0.005, 0.006, 0.003).at(...H0.L(x, -0.036, 0.0625 - Math.abs(x) * 0.3)).color(i % 2 ? 0x6a5a2a : 0x8a7a3a).pbr(0.5).lod(0)); }
}
/** a boil or two on the face */
function faceBoils(H0, rnd, n = 2) {
  for (let i = 0; i < n; i++) {
    const sx = rnd() < 0.5 ? 1 : -1, p = H0.L(sx * (0.03 + rnd() * 0.015), -0.01 - rnd() * 0.03, 0.04 + rnd() * 0.01);
    boil(H0.hd, p, norm3([sx * 0.6, 0, 0.8]), 0.006 + rnd() * 0.003);
  }
}

// ---------- the blunderbuss barker ----------
// rig: torso, head, legs, shins, arms, forearms, weapon (the gun), puff (the muzzle blast), megaphone
function blunderbussGeo(grip, dir, len = 0.62) {
  const out = [], d = norm3(dir), at = (t) => add3(grip, mul3(d, t));
  const brass = 0xc89a40, wood = 0x6a3a20;
  out.push(orient(H.lathe([[0.012, 0], [0.014, len * 0.55], [0.018, len * 0.78], [0.03, len * 0.92], [0.052, len], [0.046, len + 0.004], [0.022, len * 0.9], [0.01, len * 0.6], [0.008, 0.0]], 18), at(-0.03), d).color(brass).pbr(0.3, 0.85).shade(rusty(brass, 0.62, 30)));
  out.push(orient(H.box(0.03, 0.2, 0.05, 0.01), at(-0.12), add3(d, [0, -0.35, 0])).color(wood).pbr(0.6).shade((x, y, z) => (noise3(x * 90, y * 20, z * 90) > 0.6 ? rgb(0x4a2a14) : null)));
  out.push(orient(H.box(0.026, 0.3, 0.034, 0.008), at(0.12), d).color(wood).pbr(0.6));
  out.push(orient(H.box(0.03, 0.2, 0.012, 0.004), add3(at(0.08), [0, 0.018, 0]), d).color(0xd8d0b8).pbr(0.6).shade((x, y) => (Math.sin(y * 120) > 0 ? rgb(RED) : null)).lod(1));
  for (const t of [0.05, 0.22, 0.38]) out.push(orient(H.torus(0.017, 0.004, 10, 4).rot(90, 0, 0), at(t), d).color(GOLD).pbr(0.3, 0.9).lod(1));
  out.push(orient(H.box(0.008, 0.03, 0.02, 0.002), add3(at(0.02), [0, 0.022, 0]), [0, 1, 0], d).color(IRON).pbr(0.5, 0.7).lod(1));
  return out;
}
function blunderbussBarker(def, o = {}) {
  const skin = SKINS.mustard, coat = mix(col(o.cloth, RED), RUSTRED, 0.55), c2 = MUSTARD;
  const rnd = rng(hashStr((def.id || 'barker') + ':barker'));
  const sk = rotSkinF(skin), clC = grimeF(coat, 0.8), clT = grimeF(mix(PURP, 0x3a3020, 0.3), 0.85), boot = leatherF(0x2a1a12);
  const N = rigOf(), s = 0.9, dn = (p) => add3(p, [0, -(1 - s) * 0.82, 0]);
  const B = humanBody(N, {
    s, w: 1.16, hip: 1.0, chest: 0.85, belly: 1.0, sk, legC: () => clT, foot: { kind: 'boot', len: 0.12, w: 0.038 }, footC: () => boot,
    torsoC: (r) => (r === 'neck' ? sk : r === 'pelvis' ? clT : r === 'belly' ? sk : clC), thigh: 0.8, calf: 0.78, legs: bentLegs(s, 1.12, 1.1), detail: { torso: 0.84, leg: 0.72 },
  });
  for (const lg of B.legs) { for (let y = 0.1; y < 0.46; y += 0.06) lg[y > 0.25 ? 'up' : 'lo'].prims.push(S.box(0.5, 0.012, 0.5, 0.002).at(0, y, 0).color(0x2a1a2a).paint(0.002)); rotHoles(lg.up, rnd, lerp3(lg.J, lg.K, 0.5), 2, 0.016, skin, [1, 0.6, 1], [0, 0, 0.5], lg.up.prims.slice(0, 3)); }
  const tp = B.torso.prims, T = B.torso;
  // the gut: vast, bare and sagging over the belt, rolls of fat, the split with guts spilling; a sunken ribbed chest above
  saggingGut(T, sk, [0, 0.55, 0.11], [0.2, 0.16, 0.17]);
  fatRolls(T, [0, 0.58, 0.1], [0.2, 0.16, 0.17], 3, sk, tone(skin, 0, -0.1, -0.25));
  ribs(T, [0, 0.72, 0.1], 3, 0.07, sk);
  // the striped coat: rotten, open over the gut, hanging in strips; holes eaten through it
  for (let x = -0.2; x <= 0.2; x += 0.042) if (Math.abs(x) > 0.06) tp.push(S.box(0.016, 0.3, 0.4, 0.002).at(x, 0.68, -0.1).color(mix(IVORY, 0x8a7a4a, 0.3)).tint(0.35, 9).paint(0.003));
  for (const sx of [1, -1]) tp.push(clC(S.ellipsoid(0.08, 0.17, 0.09).at(sx * 0.12, 0.66, 0.02)).blend(0.03));
  for (const sx of [1, -1]) tp.push(band([sx * 0.05, 0.8, 0.09], [sx * 0.14, 0.52, 0.14], 0.016, coat, 0.006));
  hump(T, clC, 1.05, 0.74, -0.07);
  rotHoles(T, rnd, [0, 0.7, -0.02], 5, 0.02, skin, [1, 0.8, 1], [0, 0, -0.6]);
  tatters(T, rnd, [0, 0.5, -0.01], 0.2, 0.16, 12, 0.22, coat, [Math.PI * 0.45, Math.PI * 1.55]);
  T.hard.push(H.tube([[-0.16, 0.52, 0.18], [0.0, 0.47, 0.24], [0.16, 0.52, 0.18]], 0.012, 12, 5).color(0x2a1a12).pbr(0.7));
  T.hard.push(H.box(0.05, 0.04, 0.015, 0.004).at(0.0, 0.47, 0.245).color(BRASS).pbr(0.4, 0.8).shade(rusty(BRASS, 0.5, 60)));
  // the megaphone slung on his hump
  const mg = N('megaphone', 'torso', [0, 0.72, -0.15], { rig: 'megaphone', detail: 1 });
  mg.hard.push(orient(H.cyl(0.06, 0.014, 0.24, 16, true), [0.05, 0.74, -0.17], [0.35, -1, -0.1]).color(RED).pbr(0.6).shade((x, y, z) => (noise3(x * 40, y * 40, z * 40) > 0.62 ? rgb(RUST) : Math.sin(Math.atan2(z, x) * 6) > 0 ? rgb(RUSTRED) : rgb(0x8a7a52))));
  tp.push(S.capsule([0.15, 0.8, 0.0], [-0.13, 0.56, -0.1], 0.009).color(0x3a2418).paint(0.003, 0.004));
  // the head: swollen and one-eyed, a grin of rotten pegs, a horn through the battered boater
  const H0 = plagueHead(N, 'torso', B.neck, { c: add3(B.neck, [0, 0.095, 0.035]), s: 1.7, wide: 1.12, sk, skin, rnd, eyes: 'cyclops', mouth: 'grin', nose: 'bulb', lumps: 5, ears: 'rag', eyeCol: 0xd8d040, detail: 1.1 });
  boater(H0, 0x9a8a50, RUSTRED, -14);
  headHorns(H0, 1, 1.3);
  splitBelly(T, [0.02, 0.52, 0.26], 0.06, rnd);
  plagueBody(N, B, H0, rnd, { boils: 14, boilR: 0.014, blotch: 8 });
  lumps(T, rnd, [0, 0.55, 0.05], 6, 0.022, sk, [1, 0.6, 0.6], [0, 0, 0.6], tp.slice(0, 6));
  // arms: thin and knotted; the right at the grip on his hip, the left under the barrel
  const grip = dn([-0.11, 0.62, 0.13]), dir = [0.06, 0.12, 1];
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', Sp = B.Sp(sx);
    const El = dn(sx > 0 ? [0.17, 0.66, 0.1] : [-0.23, 0.66, -0.02]), Wr = dn(sx > 0 ? [0.0, 0.665, 0.27] : [-0.14, 0.6, 0.08]);
    const g = sx > 0 ? add3(grip, mul3(norm3(dir), 0.2)) : grip;
    const A = humanArm(N, nm, 'torso', Sp, El, Wr, { sk, upC: clC, foC: sk, r: [0.032, 0.022, 0.018], handR: 0.024, axis: [0, 1, 0], g });
    gnarlArm(A, rnd, sk, 0.024);
    A.up.prims.push(cuff(lerp3(Sp, El, 0.5), sub3(El, Sp), 0.034, 0.006, IVORY, 0.004));
    tatters(A.up, rnd, lerp3(Sp, El, 0.92), 0.03, 0.03, 4, 0.08, coat);
    if (sx < 0) {
      const w = N('weapon', 'foreR', grip, { rig: 'weapon', detail: 1 });
      w.hard.push(...blunderbussGeo(grip, dir));
      const mz = add3(grip, mul3(norm3(dir), 0.6));
      const pf = N('puff', 'weapon', mz, { rig: 'puff', detail: 1 });
      pf.hard.push(...flame(mz, 0.14, norm3(dir)));
      for (let i = 0; i < 5; i++) pf.hard.push(H.sphere(0.05 + rnd() * 0.03, 8).at(...add3(mz, [(rnd() - 0.5) * 0.1, (rnd() - 0.3) * 0.08, 0.08 + rnd() * 0.14])).color(0x8a8a78).pbr(1));
    }
  }
  hunch(N, { deg: 30, y0: 0.5, y1: 0.8, head: 0.75 });
  return { kind: 'troupeB.barker', attack: 'shoot', nodes: finish(N.nodes) };
}

// ---------- the harpoon-gunner ----------
// rig: torso, head, legs, shins, arms, forearms, weapon (the gun on his shoulder), harpoon (the dart), puff, line
function harpoonGunner(def, o = {}) {
  const skin = SKINS.corpse, oil = mix(col(o.cloth, BLUE), 0x2a6a6a, 0.5), c2 = MUSTARD;
  const rnd = rng(hashStr((def.id || 'harpoon') + ':harpoon'));
  const sk = rotSkinF(skin), clO = (q) => q.color(oil).bump(0.0018, 30, 'noise').tint(0.34, 6).pbr(0.4), clT = grimeF(0x4a4234, 0.9), boot = leatherF(0x1a1410);
  const N = rigOf(), s = 0.92, dn = (p) => add3(p, [0, -(1 - s) * 0.82, 0]);
  const B = humanBody(N, {
    s, w: 0.9, chest: 0.8, belly: 0.55, sk, neck: 0.8, legC: (sx, part) => (part === 'lo' ? boot : clT), foot: { kind: 'boot', len: 0.13, w: 0.042 }, footC: () => boot,
    torsoC: (r) => (r === 'neck' ? sk : clO), thigh: 0.78, calf: 0.75, legs: bentLegs(s, 1.05, 1.25), detail: { torso: 0.72, leg: 0.72 },
  });
  for (const lg of B.legs) lg.lo.prims.push(cuff(lerp3(lg.K, lg.A, 0.15), sub3(lg.K, lg.A), 0.05, 0.02, 0x2a1c14, 0.01));
  const tp = B.torso.prims, T = B.torso;
  // the oilskin: hanging off him in rotten strips, holes showing the corpse-pale ribs and a sagging pot
  tp.push(clO(S.cone(0.19, 0.14, 0.3, 0.03).at(0, 0.37, -0.01).blend(0.05)));
  tp.push(S.box(0.02, 0.32, 0.2, 0.004).at(0, 0.36, -0.12).color(0x1a2a3a).cut(0.004));
  tp.push(S.ellipsoid(0.07, 0.13, 0.08).at(0, 0.62, 0.1).color(skin).tint(0.3, 20).paint(0.02));
  ribs(T, [0, 0.72, 0.085], 4, 0.065, sk, 0.024);
  saggingGut(T, sk, [0, 0.56, 0.08], [0.11, 0.1, 0.1]);
  for (let i = 0; i < 4; i++) T.hard.push(H.capsule(0.006, 0.04, 6).rot(0, 0, 90).at(0.09, 0.6 + i * 0.06, 0.1).color(0xd8c8a0).pbr(0.6).lod(1));
  for (let i = 0; i < 9; i++) { const [q] = surfaceOf(tp.slice(0, 8))([0, 0.6, 0], rdir(rnd, [1, 1.2, 1])); tp.push(S.sphere(0.02 + rnd() * 0.025).at(...q).color(i % 2 ? 0xa8a890 : 0x6a7a3a).paint(0.01)); }
  hump(T, clO, 1.15, 0.76, -0.08);
  rotHoles(T, rnd, [0, 0.66, -0.02], 5, 0.02, skin, [1, 1, 1], [0, 0, -0.5]);
  tatters(T, rnd, [0, 0.24, -0.01], 0.19, 0.16, 14, 0.16, oil);
  // the coiled line on his hump, a gutting knife, a scarf
  T.hard.push(ropeCoil([0, 0.8, -0.2], 0.09, 5, 0.012, 0xa89a70, [0, 0.3, -1]));
  T.hard.push(H.torus(0.045, 0.016, 14, 6).rot(84, 0, 0).at(0, 0.81, 0.0).color(RUSTRED).pbr(0.85).shade((x, y, z) => (Math.sin(Math.atan2(z, x) * 6) > 0 ? rgb(IVORY) : null)));
  T.hard.push(rod([-0.14, 0.52, 0.06], [-0.15, 0.4, 0.08], 0.008, 0.004, 6).color(0x8a8070).pbr(0.4, 0.6).shade(rusty(0x8a8070, 0.4, 60)).lod(1));
  // the head: a drowned corpse's, gaping, one eye bulging and one milky, the nose rotted off, gill-slits; two horns through
  // the sou'wester
  const H0 = plagueHead(N, 'torso', B.neck, { c: add3(B.neck, [0, 0.09, 0.04]), s: 1.6, wide: 1.0, sk, skin, rnd, eyes: 'odd', mouth: 'gape', nose: 'rot', lumps: 4, ears: 'rag', eyeCol: 0x9ad8c8, detail: 1.1 });
  const L = H0.L, k = H0.s;
  H0.hd.hard.push(H.lathe([[0.001, 0.07 * k], [0.04 * k, 0.068 * k], [0.062 * k, 0.04 * k], [0.066 * k, 0.0], [0.1 * k, -0.03 * k], [0.11 * k, -0.04 * k], [0.001, -0.02 * k]], 22).scale(1, 1, 1.12).rot(-6, 0, 0).at(...L(0, 0.03, -0.02)).color(0xb8902a).pbr(0.4).shade((x, y, z) => (noise3(x * 50, y * 50, z * 50) > 0.6 ? rgb(0x4a4a2a) : noise3(x * 30 + 5, y * 30, z * 30) > 0.68 ? rgb(RUST) : null)));
  for (const sx of [1, -1]) for (let g = 0; g < 3; g++) H0.hd.prims.push(S.capsule(L(sx * 0.045, -0.06 - g * 0.012, 0.0), L(sx * 0.05, -0.064 - g * 0.012, 0.025), 0.0025 * k).color(0x5a1a1a).cut(0.0015 * k));
  headHorns(H0, 0, 1.0);
  plagueBody(N, B, H0, rnd, { boils: 10, blotch: 10 });
  lumps(T, rnd, [0, 0.7, 0], 5, 0.018, sk, [1, 1, 0.5], [0, 0, 0.6], tp.slice(0, 6));
  // the gun on the right shoulder, the barbed harpoon in its mouth
  const grip = dn([-0.13, 0.8, 0.15]), dir = norm3([0.04, 0.06, 1]);
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', Sp = B.Sp(sx);
    const El = dn(sx > 0 ? [0.12, 0.66, 0.17] : [-0.24, 0.68, 0.07]), Wr = dn(sx > 0 ? [-0.03, 0.8, 0.33] : [-0.15, 0.76, 0.13]);
    const g = sx > 0 ? add3(grip, mul3(dir, 0.22)) : grip;
    const A = humanArm(N, nm, 'torso', Sp, El, Wr, { sk, upC: clO, foC: sk, r: [0.03, 0.02, 0.017], handR: 0.026, axis: [0, 1, 0], g });
    gnarlArm(A, rnd, sk, 0.022);
    tatters(A.up, rnd, lerp3(Sp, El, 0.9), 0.03, 0.03, 4, 0.08, oil);
    if (sx < 0) {
      const w = N('weapon', 'foreR', grip, { rig: 'weapon', detail: 1 }), at = (t) => add3(grip, mul3(dir, t));
      const iron = 0x4a4a48;
      w.hard.push(orient(H.cyl(0.03, 0.034, 0.78, 16), at(0.15), dir).color(iron).pbr(0.45, 0.7).shade(rusty(iron, 0.42, 25)));
      w.hard.push(orient(H.cyl(0.04, 0.04, 0.1, 16), at(-0.2), dir).color(iron).pbr(0.45, 0.7).shade(rusty(iron, 0.42, 25)));
      for (const t of [-0.15, 0.05, 0.3, 0.52]) w.hard.push(orient(H.cyl(0.037, 0.037, 0.03, 16), at(t), dir).color(BRASS).pbr(0.3, 0.85).shade(rusty(0x5a9a7a, 0.45, 50)));
      w.hard.push(orient(H.box(0.03, 0.12, 0.04, 0.008), add3(at(0.02), [0, -0.06, 0]), [0, 1, 0.2]).color(0x4a3a20).pbr(0.6));
      w.hard.push(orient(H.cyl(0.016, 0.016, 0.07, 10), add3(at(0.18), [0.04, 0.03, 0]), dir).color(BRASS).pbr(0.3, 0.85).lod(1));
      const hp = N('harpoon', 'weapon', at(0.55), { rig: 'harpoon', detail: 1 }), tipB = at(0.6);
      hp.hard.push(rod(at(0.4), tipB, 0.009, 0.009, 6).color(0x6a5a3a).pbr(0.6));
      hp.hard.push(orient(H.cone(0.022, 0.18, 8), add3(tipB, mul3(dir, 0.09)), dir).color(0x8a8478).pbr(0.4, 0.7).shade(rusty(0x8a8478, 0.45, 60)));
      for (const s2 of [1, -1]) hp.hard.push(spike(add3(tipB, mul3(dir, 0.05)), [s2 * 0.5, 0, -1], 0.08, 0.012, 0x8a8478, [0, 1, 0], 0.4));
      hp.hard.push(H.tube([at(0.42), add3(at(0.3), [0.05, -0.08, 0]), dn([0.0, 0.62, -0.1])], 0.004, 12, 4).color(0xa89a70).pbr(0.85).lod(1));
      const mz = at(0.56), pf = N('puff', 'weapon', mz, { rig: 'puff', detail: 1 });
      for (let i = 0; i < 5; i++) pf.hard.push(H.sphere(0.045 + rnd() * 0.03, 8).at(...add3(mz, [(rnd() - 0.5) * 0.09, (rnd() - 0.3) * 0.07, 0.02 + rnd() * 0.08])).color(0xb8b8a8).pbr(1));
    }
  }
  hunch(N, { deg: 38, y0: 0.45, y1: 0.8, head: 0.8 });
  return { kind: 'troupeB.harpoon', attack: 'shoot', nodes: finish(N.nodes) };
}

// ---------- pikes: the tent-pole pikeman and the ribbon-pole dancer ----------
/** a long striped pole from butt a to tip b, an iron-shod blade at the tip; returns hard pieces */
function stripedPole(a, b, r, cA, cB, blade = 'spike') {
  const d = norm3(sub3(b, a)), L = len3(sub3(b, a)), out = [];
  out.push(orient(H.cyl(r, r * 1.08, L, 10).at(0, L / 2, 0), a, d).color(cA).pbr(0.55).shade((x, y, z) => (Math.sin(Math.atan2(z, x) + y * 28) > 0 ? rgb(cA) : rgb(cB))).lod(1));
  out.push(orient(H.cyl(r, r, L, 5).at(0, L / 2, 0), a, d).color(cA).pbr(0.55).from(2));
  if (blade === 'leaf') {
    out.push(orient(H.extrude([[0, 0], [0.03, 0.06], [0.026, 0.16], [0, 0.24], [-0.026, 0.16], [-0.03, 0.06]], 0.006, 0.002), b, d).color(0xa8acb0).pbr(0.3, 0.85).shade(rusty(0xa8acb0, 0.62, 50)));
  } else {
    out.push(orient(H.cone(r * 1.1, 0.2, 6).at(0, 0.1, 0), b, d).color(0x8a8070).pbr(0.4, 0.7).shade(rusty(0x8a8070, 0.45, 40)));
  }
  out.push(orient(H.cyl(r * 1.25, r * 1.25, 0.05, 10), add3(b, mul3(d, -0.02)), d).color(IRON).pbr(0.45, 0.7));
  return out;
}
function tentPolePike(def, o = {}) {
  const skin = SKINS.olive, shirt = mix(col(o.cloth, RED), RUSTRED, 0.5), c2 = mix(IVORY, 0x8a7a4a, 0.25);
  const rnd = rng(hashStr((def.id || 'tentpole') + ':tentpole'));
  const sk = rotSkinF(skin), clS = grimeF(shirt, 0.88), clT = grimeF(0x5a4a30, 0.9, 0.0016), boot = leatherF(0x2a1a12), jer = leatherF(0x4a3020);
  const N = rigOf(), s = 0.92, dn = (p) => add3(p, [0, -(1 - s) * 0.82, 0]);
  const B = humanBody(N, {
    s, w: 1.24, chest: 1.25, belly: 0.9, sk, legC: () => clT, foot: { kind: 'boot', len: 0.125, w: 0.042 }, footC: () => boot,
    torsoC: (r) => (r === 'neck' ? sk : r === 'pelvis' ? clT : r === 'belly' ? sk : clS), thigh: 1.15, calf: 1.1, detail: { torso: 0.8, leg: 0.7 },
    legs: (sx) => (sx > 0 ? [[0.1, 0.45, 0], [0.12, 0.25, 0.12], [0.1, 0.06, 0.08], [0.1, 0, 0.11]] : [[-0.1, 0.45, 0], [-0.12, 0.25, -0.05], [-0.11, 0.06, -0.15], [-0.11, 0, -0.13]]),
  });
  for (const lg of B.legs) for (let k = 0; k < 4; k++) lg.lo.prims.push(cuff(lerp3(lg.K, lg.A, 0.25 + k * 0.17), sub3(lg.K, lg.A), 0.044, 0.012, 0x6a5a3a, 0.005));
  for (const lg of B.legs) lg.up.prims.push(S.box(0.07, 0.07, 0.09, 0.01).at(...lg.K).color(0x6a2a20).paint(0.004, 0.003));
  const tp = B.torso.prims, T = B.torso;
  // swollen ogre mass: a vast bare gut under a too-small jersey rotted to rags, a leather jerkin, the hump
  saggingGut(T, sk, [0, 0.55, 0.1], [0.19, 0.15, 0.15]);
  fatRolls(T, [0, 0.58, 0.09], [0.19, 0.15, 0.15], 2, sk, tone(skin, 0, -0.1, -0.25));
  tp.push(clS(S.ellipsoid(0.2, 0.1, 0.13).at(0, 0.76, -0.01)).blend(0.03));
  for (let y = 0.68; y < 0.84; y += 0.04) tp.push(S.box(0.6, 0.016, 0.6, 0.002).at(0, y, 0).color(c2).paint(0.003));
  tp.push(jer(S.ellipsoid(0.17, 0.12, 0.12).at(0, 0.76, -0.04).blend(0.01)).paint(0.006, 0.01));
  hump(T, jer, 1.2, 0.77, -0.08);
  rotHoles(T, rnd, [0, 0.74, 0], 5, 0.02, skin, [1, 0.6, 1]);
  tatters(T, rnd, [0, 0.68, 0.0], 0.2, 0.15, 10, 0.12, shirt, [-1.2, 1.2]);
  tp.push(S.cyl(0.14, 0.025).at(0, 0.44, 0.0).color(0x2a1a12).paint(0.003, 0.008));
  T.hard.push(H.box(0.12, 0.16, 0.06, 0.02).rot(0, 0, 8).at(0.1, 0.48, -0.13).color(0x6a5a3a).pbr(0.9).shade((x, y, z) => (noise3(x * 50, y * 50, z * 50) > 0.6 ? rgb(0x3a3a1a) : null)));
  for (let k = 0; k < 4; k++) T.hard.push(rod([0.06 + k * 0.025, 0.54, -0.13], [0.07 + k * 0.025, 0.64, -0.13], 0.007, 0.004, 5).color(0x5a3a1a).pbr(0.7).lod(1));
  // the head: a low ogre skull, tusks, a gaping maw, a sunken pin-eyed glare, a knitted cap with a horn through it
  const H0 = plagueHead(N, 'torso', B.neck, { c: add3(B.neck, [0, 0.075, 0.04]), s: 1.55, wide: 1.2, sk, skin, rnd, eyes: 'sunk', mouth: 'gape', nose: 'slit', tusks: true, lumps: 5, ears: 'rag', eyeCol: 0xe0b020, detail: 1.05 });
  H0.hd.prims.push(S.ellipsoid(0.062, 0.042, 0.066).at(...H0.L(0, 0.042, -0.016)).color(0x6a2a24).bump(0.0018, 90, 'weave').tint(0.3, 20).pbr(0.95).paint(0.004, 0.006));
  headHorns(H0, -1, 1.2);
  splitBelly(T, [0.04, 0.5, 0.24], 0.055, rnd);
  T.prims.push(S.torus(0.19, 0.012).rot(90, 0, 0).at(0, 0.47, 0.05).color(0x8a7a50).bump(0.003, 60, 'ridges').pbr(0.9).blend(0.004));
  plagueBody(N, B, H0, rnd, { boils: 13, boilR: 0.014 });
  lumps(T, rnd, [0, 0.62, 0], 6, 0.022, sk, [1, 0.8, 0.6], [0, 0, 0.5], tp.slice(0, 6));
  // the pole held low and braced, two-handed, pointing up and out; great knotted arms
  const g1 = dn([-0.13, 0.64, 0.05]), dir = norm3([0.08, 0.42, 1]), g0 = add3(g1, mul3(dir, 0.3));
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', Sp = B.Sp(sx);
    const El = dn(sx > 0 ? [0.18, 0.66, 0.14] : [-0.27, 0.64, -0.05]), Wr = dn(sx > 0 ? [0.0, 0.73, 0.31] : [-0.16, 0.62, 0.02]);
    const A = humanArm(N, nm, 'torso', Sp, El, Wr, { sk, upC: sk, r: [0.046, 0.038, 0.028], bicep: 1.3, handR: 0.03, axis: dir, g: sx > 0 ? g0 : g1 });
    gnarlArm(A, rnd, sk, 0.036);
    A.up.prims.push(cuff(lerp3(Sp, El, 0.2), sub3(El, Sp), 0.05, 0.02, shirt, 0.004));
    if (sx < 0) {
      const w = N('weapon', 'foreR', g1, { rig: 'weapon', detail: 1 }), a = add3(g1, mul3(dir, -0.45)), b = add3(g1, mul3(dir, 1.45));
      w.hard.push(...stripedPole(a, b, 0.018, RUSTRED, c2, 'spike'));
      for (const t of [0.95, 1.05]) w.hard.push(orient(H.torus(0.021, 0.005, 10, 4).rot(90, 0, 0), add3(g1, mul3(dir, t)), dir).color(IRON).pbr(0.5, 0.7).lod(1));
      const pq = add3(g1, mul3(dir, 1.25)), pn = N('pennant', 'weapon', pq, { rig: 'pennant', detail: 1 });
      pn.hard.push(H.sheet(0.18, 0.1, 6, 3, (u, v) => [0, (u > 0.7 && v < 0.4 ? 0.02 : 0), Math.sin(u * 4) * 0.02]).rot(0, 90, 0).at(pq[0], pq[1] - 0.06, pq[2] - 0.09).color(RUSTRED).pbr(0.9).shade((x, y, z) => (Math.sin(z * 90) > 0 ? rgb(c2) : noise3(x * 40, y * 40, z * 40) > 0.58 ? rgb(0x5a5a2a) : null)));
    }
  }
  hunch(N, { deg: 26, y0: 0.5, y1: 0.82, head: 0.75 });
  return { kind: 'troupeB.tentpole', attack: 'thrust', nodes: finish(N.nodes) };
}

/** the ribbon-pole dancer: a gaunt capering jester-daemon in a rotten motley smock, bells at the knees; a maypole pike */
function ribbonPoleDancer(def, o = {}) {
  const skin = SKINS.mauve, smock = mix(IVORY, 0x8a8a4a, 0.4), ribbons = Array.isArray(o.ribbons) && o.ribbons.length ? o.ribbons.map((c) => mix(c, 0x6a6a4a, 0.3)) : [RUSTRED, MUSTARD, 0x3a6a7a];
  const rnd = rng(hashStr((def.id || 'ribbon') + ':ribbon'));
  const sk = rotSkinF(skin), clS = grimeF(smock, 0.9, 0.0016), stock = grimeF(mix(IVORY, 0x8a7a5a, 0.35), 0.85), shoe = leatherF(0x4a2a1a);
  const N = rigOf(), s = 0.92, dn = (p) => add3(p, [0, -(1 - s) * 0.82, 0]);
  const B = humanBody(N, {
    s, w: 0.86, hip: 0.95, chest: 0.78, belly: 0.6, sk, legC: () => stock, foot: { kind: 'boot', len: 0.12, w: 0.03 }, footC: () => shoe,
    torsoC: (r) => (r === 'neck' ? sk : clS), thigh: 0.78, calf: 0.72, detail: { torso: 0.8, leg: 0.75 },
    legs: (sx) => (sx > 0 ? [[0.08, 0.44, 0], [0.1, 0.25, 0.16], [0.085, 0.05, 0.12], [0.085, 0, 0.15]] : [[-0.08, 0.44, 0], [-0.1, 0.25, -0.08], [-0.09, 0.07, -0.2], [-0.09, 0, -0.17]]),
  });
  for (const lg of B.legs) {
    for (let k = 0; k < 4; k++) lg.lo.prims.push(cuff(lerp3(lg.K, lg.A, 0.22 + k * 0.18), sub3(lg.K, lg.A), 0.028, 0.012, RUSTRED, 0.002));
    lg.lo.prims.push(cuff(lerp3(lg.K, lg.A, 0.08), sub3(lg.K, lg.A), 0.036, 0.008, ribbons[1], 0.005));
    lg.lo.prims.push(sk(S.sphere(0.03).at(...lg.K)).blend(0.01));
    for (let k = 0; k < 4; k++) { const a = k * 1.6; lg.lo.hard.push(...bell(add3(lerp3(lg.K, lg.A, 0.1), [Math.sin(a) * 0.04, -0.005, Math.cos(a) * 0.04]), 0.01, BRASS, false).map((h) => h.lod(1))); }
    lg.lo.hard.push(H.cone(0.012, 0.06, 6).rot(-80, 0, 0).at(lg.F[0], 0.02, lg.F[2] + 0.12).color(0x3a2418).pbr(0.7).lod(1));
  }
  const tp = B.torso.prims, T = B.torso;
  // the smock: rotten motley hanging in strips to the knee, a pot belly pushing through, ribs above it
  tp.push(clS(S.cone(0.21, 0.12, 0.24, 0.03).at(0, 0.38, 0.0).blend(0.06)));
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; tp.push(S.capsule([Math.sin(a) * 0.11, 0.5, Math.cos(a) * 0.1], [Math.sin(a) * 0.2, 0.27, Math.cos(a) * 0.18], 0.012).color(tone(smock, 0, 0, -0.1)).paint(0.008, -0.004)); }
  motley(tp, PURP, 0.3, 0.8, 0.06);
  saggingGut(T, sk, [0, 0.56, 0.07], [0.1, 0.09, 0.1]);
  ribs(T, [0, 0.7, 0.07], 3, 0.06, sk, 0.024);
  hump(T, clS, 0.95, 0.76, -0.07);
  rotHoles(T, rnd, [0, 0.55, 0], 6, 0.02, skin);
  tatters(T, rnd, [0, 0.27, 0], 0.2, 0.18, 16, 0.14, smock);
  for (let i = 0; i < 10; i++) { const [q] = surfaceOf(tp.slice(0, 10))([0, 0.55, 0], rdir(rnd, [1, 1.4, 1])); tp.push(S.sphere(0.015 + rnd() * 0.025).at(...q).color(i % 3 ? 0x8a9a4a : 0x5a4a2a).paint(0.008)); }
  tp.push(S.cyl(0.1, 0.022).at(0, 0.5, 0.0).color(ribbons[0]).paint(0.003, 0.006));
  // the head: a grinning jester-daemon, sunken pin-eyes, a single horn through the belled hood
  const H0 = plagueHead(N, 'torso', B.neck, { c: add3(B.neck, [0, 0.085, 0.03]), s: 1.55, wide: 0.98, sk, skin, rnd, eyes: 'sunk', mouth: 'grin', nose: 'rot', lumps: 3, ears: 'point', eyeCol: 0xc8e040, detail: 1.05 });
  jesterHood(H0, PURP, MUSTARD, 2); headHorns(H0, 1, 0.9);
  plagueBody(N, B, H0, rnd, { boils: 9 });
  lumps(T, rnd, [0, 0.62, 0], 4, 0.016, sk, [1, 0.8, 0.6], [0, 0, 0.6], tp.slice(0, 6));
  // the maypole: braced low, butt by the back foot, the blade high; long gnarled arms
  const g1 = dn([-0.1, 0.56, 0.0]), dir = norm3([0.08, 0.5, 1]), g0 = add3(g1, mul3(dir, 0.34));
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', Sp = B.Sp(sx);
    const El = dn(sx > 0 ? [0.15, 0.6, 0.13] : [-0.23, 0.6, -0.08]), Wr = dn(sx > 0 ? [0.02, 0.69, 0.28] : [-0.13, 0.55, -0.02]);
    const A = humanArm(N, nm, 'torso', Sp, El, Wr, { sk, upC: clS, foC: sk, r: [0.026, 0.018, 0.015], handR: 0.024, axis: dir, g: sx > 0 ? g0 : g1 });
    gnarlArm(A, rnd, sk, 0.02);
    tatters(A.up, rnd, lerp3(Sp, El, 0.85), 0.03, 0.03, 4, 0.09, smock);
    if (sx < 0) {
      const w = N('weapon', 'foreR', g1, { rig: 'weapon', detail: 1 }), a = add3(g1, mul3(dir, -0.5)), b = add3(g1, mul3(dir, 1.5));
      w.hard.push(...stripedPole(a, b, 0.015, RUSTRED, IVORY, 'leaf'));
      const cr = add3(g1, mul3(dir, 1.35));
      w.hard.push(orient(H.cyl(0.05, 0.035, 0.035, 12, true), cr, dir).color(BRASS).pbr(0.35, 0.8).shade(rusty(BRASS, 0.45, 50)));
      for (let i = 0; i < 6; i++) { const a2 = (i / 6) * Math.PI * 2; w.hard.push(orient(H.cone(0.008, 0.03, 4), add3(cr, [Math.sin(a2) * 0.045, 0.03, Math.cos(a2) * 0.045]), dir).color(BRASS).pbr(0.35, 0.8).lod(1)); }
      w.hard.push(H.sphere(0.03, 10).at(...add3(cr, mul3(dir, 0.06))).color(BONE).pbr(0.5).lod(1));
      for (let i = 0; i < ribbons.length * 2; i++) {
        const c0 = ribbons[i % ribbons.length], a2 = (i / (ribbons.length * 2)) * Math.PI * 2, q = add3(cr, [Math.sin(a2) * 0.04, -0.01, Math.cos(a2) * 0.04]);
        const rb = N(`ribbon${i}`, 'weapon', q, { rig: 'ribbons', detail: 1 });
        const Lr = 0.35 + rnd() * 0.25;
        rb.hard.push(H.sheet(0.022, Lr, 1, 8, (u, v) => [Math.sin((1 - v) * 6 + i) * 0.03 * (1 - v), 0, -(1 - v) * Lr * 0.6 + Math.cos((1 - v) * 4) * 0.02]).rot(0, 90, 0).at(q[0], q[1] - Lr / 2, q[2]).color(c0).pbr(0.7).shade((x, y, z) => (noise3(x * 60, y * 60, z * 60) > 0.6 ? rgb(0x3a3a1a) : null)));
      }
      for (let k = 0; k < 10; k++) w.hard.push(orient(H.torus(0.017, 0.004, 8, 3).rot(90, 0, 0).rot(20, 0, 0), add3(g1, mul3(dir, 0.6 + k * 0.07)), dir).color(ribbons[k % ribbons.length]).pbr(0.6).lod(1));
    }
  }
  hunch(N, { deg: 34, y0: 0.45, y1: 0.8, head: 0.8 });
  return { kind: 'troupeB.ribbon', attack: 'thrust', nodes: finish(N.nodes) };
}

/** the hoop-hurler: a green striped booth-keeper's apron, sleeve garters, a boater; a stack of edged hoops on the left arm,
 *  one spinning on a finger of the raised right hand; a pegboard of grubby prizes on his back */
function hoopGeo(c, R, axis, color) {
  return [orient(H.torus(R, 0.007, 26, 5).rot(90, 0, 0), c, axis).color(color).pbr(0.3, 0.85).shade(rusty(color, 0.66, 50)),
    orient(H.torus(R + 0.006, 0.0025, 26, 3).rot(90, 0, 0), c, axis).color(0xd8dce0).pbr(0.2, 0.95).lod(1)];
}
function hoopHurler(def, o = {}) {
  const skin = SKINS.mustard, apron = mix(col(o.cloth, 0x4a7a3a), LIME, 0.4), c2 = PURP, hoopC = mix(col(o.hoops, GOLD), RUST, 0.35);
  const rnd = rng(hashStr((def.id || 'hoop') + ':hoop'));
  const sk = rotSkinF(skin), clW = grimeF(0x8a7a58, 0.85), clA = grimeF(apron, 0.85), clT = grimeF(0x3a3430, 0.85), boot = leatherF(0x2a1a12);
  const N = rigOf(), s = 0.9, dn = (p) => add3(p, [0, -(1 - s) * 0.82, 0]);
  const B = humanBody(N, {
    s, w: 1.12, chest: 0.85, belly: 1.0, sk, legC: () => clT, foot: { kind: 'boot', len: 0.12, w: 0.036 }, footC: () => boot,
    torsoC: (r) => (r === 'neck' ? sk : r === 'pelvis' ? clT : r === 'belly' ? sk : clW), thigh: 0.82, calf: 0.78, legs: bentLegs(s, 1.1, 1.05), detail: { torso: 0.82, leg: 0.72 },
  });
  const tp = B.torso.prims, T = B.torso;
  // a waistcoat rotted open over a vast bare gut, the apron hanging in strips below it, rolls and a split
  saggingGut(T, sk, [0, 0.54, 0.1], [0.19, 0.15, 0.16]);
  fatRolls(T, [0, 0.57, 0.09], [0.19, 0.15, 0.16], 3, sk, tone(skin, 0, -0.1, -0.25));
  for (const sx of [1, -1]) tp.push(S.ellipsoid(0.08, 0.13, 0.09).at(sx * 0.11, 0.69, 0.02).color(0x4a2030).bump(0.0012, 60, 'weave').tint(0.3, 10).pbr(0.8).paint(0.006, 0.006));
  hump(T, clW, 1.05, 0.74, -0.07);
  rotHoles(T, rnd, [0, 0.7, -0.03], 4, 0.02, skin, [1, 0.8, 1], [0, 0, -0.6]);
  const ap = (u, v) => [0, 0, Math.sin(u * Math.PI) * 0.04 + (1 - v) * 0.02];
  T.hard.push(H.sheet(0.24, 0.24, 8, 6, ap).at(0, 0.32, 0.17).color(apron).pbr(0.85).shade((x, y, z) => (Math.sin(x * 120) > 0.3 ? rgb(c2) : noise3(x * 30, y * 30, z * 30) > 0.55 ? rgb(0x4a3a1a) : null)));
  tatters(T, rnd, [0, 0.21, 0.15], 0.1, 0.03, 8, 0.12, apron, [-0.9, 0.9]);
  tp.push(S.cyl(0.13, 0.02).at(0, 0.44, 0.0).color(apron).paint(0.003, 0.006));
  // the pegboard of grubby prizes on his hump: a rotten dolly, a bear, a stick of rock, a skull-rattle
  const pb = N('board', 'torso', [0, 0.7, -0.15], { detail: 1 });
  pb.hard.push(H.box(0.26, 0.3, 0.02, 0.004).at(0, 0.72, -0.17).color(0x8a7050).pbr(0.75).shade((x, y, z) => (Math.hypot((x * 100) % 4, (y * 100) % 4) < 1 ? rgb(0x3a2a1a) : noise3(x * 30, y * 30, z * 30) > 0.6 ? rgb(0x5a6a3a) : null)));
  pb.hard.push(H.box(0.28, 0.32, 0.012, 0.003).at(0, 0.72, -0.165).color(RUSTRED).pbr(0.7));
  pb.hard.push(H.sphere(0.03, 8).at(-0.07, 0.78, -0.195).color(0x6a4a2a).pbr(0.9), H.sphere(0.02, 8).at(-0.07, 0.82, -0.195).color(0x6a4a2a).pbr(0.9));
  pb.hard.push(H.cyl(0.012, 0.012, 0.16, 8).at(0.07, 0.7, -0.195).color(PINK).pbr(0.4).shade(stripes(mix(PINK, 0x8a6a4a, 0.4), IVORY, 2, 60)));
  pb.hard.push(H.sphere(0.025, 8).at(0.0, 0.64, -0.195).color(BONE).pbr(0.5), H.sphere(0.018, 7).at(-0.06, 0.64, -0.195).color(OLIVE).pbr(0.6));
  // the head: swollen, odd-eyed, a grin of brown pegs, two horns through the boater
  const H0 = plagueHead(N, 'torso', B.neck, { c: add3(B.neck, [0, 0.09, 0.035]), s: 1.6, wide: 1.15, sk, skin, rnd, eyes: 'odd', mouth: 'grin', nose: 'bulb', lumps: 5, ears: 'rag', eyeCol: 0xd8a020, detail: 1.05 });
  boater(H0, 0x9a8a50, PURP, 8);
  headHorns(H0, 0, 1.1);
  splitBelly(T, [0, 0.5, 0.25], 0.055, rnd);
  plagueBody(N, B, H0, rnd, { boils: 13, boilR: 0.014 });
  lumps(T, rnd, [0, 0.55, 0.05], 5, 0.022, sk, [1, 0.6, 0.6], [0, 0, 0.6], tp.slice(0, 6));
  // arms: the left threaded with a stack of hoops; the right raised, one hoop spinning on a finger
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', Sp = B.Sp(sx);
    const El = dn(sx > 0 ? [0.21, 0.62, 0.07] : [-0.25, 0.84, 0.05]), Wr = dn(sx > 0 ? [0.19, 0.6, 0.25] : [-0.23, 1.02, 0.07]);
    const A = humanArm(N, nm, 'torso', Sp, El, Wr, { sk, upC: clW, foC: sk, r: [0.03, 0.02, 0.017], handR: 0.024, axis: [0, 0, 1], open: sx < 0, curl: 0.6 });
    gnarlArm(A, rnd, sk, 0.022);
    A.up.prims.push(cuff(lerp3(Sp, El, 0.6), sub3(El, Sp), 0.033, 0.008, RUSTRED, 0.004));
    if (sx > 0) { for (let k = 0; k < 6; k++) A.fo.hard.push(...hoopGeo(lerp3(El, Wr, 0.3 + k * 0.08), 0.1 - k * 0.002, norm3(add3(sub3(Wr, El), [0.2 * Math.sin(k), 0, 0])), hoopC)); A.fo.hard.forEach((h, i) => { if (i % 2) h.lod(1); }); }
    else {
      const fin = add3(Wr, [0.0, 0.07, 0.01]), hp = N('hoop', 'foreR', fin, { rig: 'hoop', detail: 1 });
      hp.hard.push(...hoopGeo(add3(fin, [0, 0.0, 0.0]), 0.11, [0.2, 1, 0.3], hoopC));
      hp.hard.push(rod(Wr, add3(fin, [0, 0.005, 0]), 0.006, 0.005, 6).color(skin).pbr(0.6));
    }
  }
  hunch(N, { deg: 28, y0: 0.5, y1: 0.8, head: 0.75 });
  return { kind: 'troupeB.hoop', attack: 'shoot', nodes: finish(N.nodes) };
}

// =====================================================================================
//  CRYSTAL-BALL SEER: a hunched old fortune-teller in layered coin-sewn purple shawls, a headscarf, rings and bangles,
//  a long hooked nose; a crystal ball swirling sickly green in both hands; tarot cards fanning from a sleeve; an
//  incense pot smoking at the belt
// =====================================================================================
// rig: torso, head, legs[2], shins[2], arms[2], forearms[2], ball (glows and lifts), smoke (incense)
function fortuneSeer(def, o = {}) {
  const skin = SKINS.mauve, shawl = col(o.cloth, PURP), c2 = col(o.cloth2, GOLD), ballC = col(o.ball, 0x9ad0c0);
  const rnd = rng(hashStr((def.id || 'seer') + ':seer'));
  const sk = rotSkinF(skin), clP = grimeF(shawl, 0.9, 0.0016), clP2 = grimeF(tone(shawl, 0.03, 0, -0.08), 0.9, 0.0016), clR = grimeF(0x3a2a3a, 0.9);
  const N = rigOf();
  const B = humanBody(N, {
    s: 0.9, w: 0.95, chest: 0.8, belly: 0.7, sk, legC: () => clR, foot: { kind: 'boot', len: 0.1, w: 0.032 }, footC: () => leatherF(0x2a1a12),
    torsoC: (r) => (r === 'neck' ? sk : clP), detail: { torso: 0.6, leg: 0.42 },
  });
  // the skirts: layered to the ground, hung from the hips (on the root, so the legs walk unseen beneath)
  const root = N.nodes.find((n) => n.name === 'root');
  root.detail = 0.5; root.minRes = 16;
  root.prims.push(clR(S.cone(0.2, 0.135, 0.46, 0.03).at(0, 0.27, -0.01)));
  root.prims.push(clP2(S.cone(0.17, 0.14, 0.18, 0.02).at(0, 0.42, 0.0).blend(0.02)));
  for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; root.prims.push(S.capsule([Math.sin(a) * 0.15, 0.48, Math.cos(a) * 0.14], [Math.sin(a) * 0.2, 0.06, Math.cos(a) * 0.19], 0.012).color(0x2a1a2a).paint(0.01, -0.005)); }
  root.prims.push(S.cyl(0.21, 0.03).at(0, 0.05, -0.01).color(0x2a2a1a).tint(0.4, 12).paint(0.02));
  for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2; root.hard.push(H.cyl(0.008, 0.008, 0.002, 7).rot(90, 0, 0).rot(0, a / DEG, 0).at(Math.sin(a) * 0.168, 0.34, Math.cos(a) * 0.166).color(GOLD).pbr(0.25, 0.95).lod(1)); }
  const tp = B.torso.prims, T = B.torso;
  // the shawls: a fringed purple wrap over the shoulders and a second, darker, knotted at the breast
  tp.push(clP(S.ellipsoid(0.15, 0.06, 0.11).at(0, 0.76, -0.02).blend(0.03)));
  hump(T, clP, 1.25, 0.74, -0.09);
  saggingGut(T, sk, [0, 0.56, 0.09], [0.12, 0.1, 0.11]);
  rotHoles(T, rnd, [0, 0.66, 0], 6, 0.02, skin);
  tatters(T, rnd, [0, 0.62, 0], 0.17, 0.14, 14, 0.14, shawl);
  tatters(root, rnd, [0, 0.06, -0.01], 0.21, 0.2, 14, 0.06, 0x3a2a3a);
  tp.push(clP2(S.ellipsoid(0.17, 0.14, 0.13).at(0, 0.7, 0.0).blend(0.03)));
  tp.push(clP2(S.sphere(0.03).at(0.0, 0.72, 0.13).blend(0.01)));
  tp.push(S.ellipsoid(0.12, 0.05, 0.14).at(0, 0.61, 0.0).color(c2).bump(0.001, 60, 'weave').pbr(0.8).paint(0.004, 0.004));
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * Math.PI * 2, p = [Math.sin(a) * 0.2, 0.75, Math.cos(a) * 0.15];
    T.hard.push(H.cyl(0.009, 0.009, 0.002, 7).rot(90, 0, 0).rot(0, a / DEG, 0).at(...p).color(GOLD).pbr(0.25, 0.95).lod(1));
    T.hard.push(H.box(0.004, 0.035, 0.002, 0.001).rot(0, a / DEG, 0).at(p[0], p[1] - 0.025, p[2]).color(c2).pbr(0.8).lod(0));
  }
  // the incense pot on a chain at the left hip, smoking
  const ip = [0.17, 0.42, 0.06];
  T.hard.push(...chain([0.13, 0.56, 0.06], add3(ip, [0, 0.05, 0]), 0.008, BRASS));
  T.hard.push(H.lathe([[0.001, -0.03], [0.03, -0.025], [0.038, 0.0], [0.03, 0.03], [0.02, 0.04], [0.001, 0.05]], 12).at(...ip).color(BRASS).pbr(0.35, 0.8).shade(rusty(0x5a9a7a, 0.4, 30)));
  const sm = puffNode(N, 'smoke', 'torso', add3(ip, [0, 0.07, 0]), 0.04, 6, 0x9aa88a, rnd, 'smoke');
  // the head: an old face, hooked nose, a wart, a scarf with a gold-coined band, big hoop earrings
  const H0 = plagueHead(N, 'torso', B.neck, { c: add3(B.neck, [0, 0.085, 0.035]), s: 1.55, wide: 1.0, sk, skin, rnd, eyes: 'cyclops', mouth: 'gape', nose: 'bulb', lumps: 4, ears: 'point', eyeCol: 0x9ae04a, detail: 1.05 });
  jesterHood(H0, PURP, LIME, 3);
  headHorns(H0, -1, 0.9);
  for (const sx of [1, -1]) H0.hd.hard.push(H.torus(0.011 * H0.s, 0.0018 * H0.s, 10, 4).rot(0, 90, 0).at(...H0.L(sx * 0.058, -0.026, 0.0)).color(BRASS).pbr(0.3, 0.85).lod(1));
  plagueBody(N, B, H0, rnd, { boils: 9 });
  lumps(T, rnd, [0, 0.66, 0], 4, 0.018, sk, [1, 0.8, 0.6], [0, 0, 0.6], tp.slice(0, 6));
  // arms: both cupped round the ball before the breast; bangles and rings; cards fanning from the right cuff
  const BC = [0, 0.66, 0.24];
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', Sp = B.Sp(sx);
    const El = [sx * 0.16, 0.64, 0.08], Wr = [sx * 0.08, 0.62, 0.2];
    const A = humanArm(N, nm, 'torso', Sp, El, Wr, { sk, upC: clP, foC: clP2, r: [0.028, 0.022, 0.015], handR: 0.022, open: true, curl: 0.9, long: 1.8, g: add3(BC, [sx * 0.04, -0.03, 0]) });
    gnarlArm(A, rnd, sk, 0.018);
    A.fo.prims.push(clP2(S.cone(0.045, 0.03, 0.06).rot(0, 0, 0).at(...lerp3(El, Wr, 0.72)).blend(0.01)));
    for (let k = 0; k < 3; k++) A.fo.hard.push(orient(H.torus(0.02, 0.003, 12, 4).rot(90, 0, 0), lerp3(El, Wr, 0.86 + k * 0.035), sub3(Wr, El)).color(k === 1 ? 0xc8c8c0 : GOLD).pbr(0.25, 0.95).lod(1));
    if (sx < 0) for (let k = 0; k < 5; k++) A.fo.hard.push(orient(H.box(0.022, 0.036, 0.0015, 0.001), add3(lerp3(El, Wr, 0.75), [-0.01, -0.03, 0]), [Math.sin(k * 0.3 - 0.6), -1, 0.2]).color(k % 2 ? 0xe8d8b0 : 0x6a2a6a).pbr(0.7).lod(0));
  }
  const ball = N('ball', 'torso', BC, { rig: 'ball', detail: 1 });
  ball.hard.push(H.sphere(0.07, 26).at(...BC).color(ballC).pbr(0.05, 0.1).shade((x, y, z) => { const r = Math.hypot(x, y, z) || 1, a = Math.atan2(z, x) + y * 40; return Math.sin(a * 2) > 0.4 ? rgb(0xb8f07a) : rgb(mix(ballC, 0x2a5a4a, 0.3 + 0.3 * (y / r))); }).glow(0.25));
  ball.hard.push(H.sphere(0.04, 12).at(...BC).color(0x9ae04a).glow(1.6).pbr(0.4));
  ball.hard.push(H.lathe([[0.001, -0.01], [0.04, -0.015], [0.05, -0.04], [0.035, -0.07], [0.001, -0.07]], 14).at(BC[0], BC[1] - 0.045, BC[2]).color(BRASS).pbr(0.35, 0.85).lod(1));
  hunch(N, { deg: 36, y0: 0.45, y1: 0.78, head: 0.78, follow: ['ball'] });
  return { kind: 'troupeB.seer', attack: 'cast', nodes: finish(N.nodes) };
}

// =====================================================================================
//  BLADDER-BELLY CLOWN: swollen like a veined pig's-bladder balloon straining a yellow polka-dot suit, the belly
//  glowing green and sloshing; a painted grin, a red nose, pink tufts; a squeaky horn and a pin; spindly striped legs
//  in huge shoes. He bursts when he dies.
// =====================================================================================
// rig: torso, head, legs[2], shins[2], arms[2], forearms[2], belly (swells and wobbles), splat (the burst), horn
function bladderClown(def, o = {}) {
  const skin = SKINS.corpse, bellyC = col(o.belly, 0xc8c070), nose = col(o.nose, RED), suit = col(o.cloth, GOLD);
  const rnd = rng(hashStr((def.id || 'bladder') + ':bladder'));
  const sk = poxSkinF(skin), clY = grimeF(suit, 0.75), stock = grimeF(CREAM, 0.8), shoe = (q) => q.color(RED).bump(0.0006, 30).tint(0.1, 6).pbr(0.3);
  const N = rigOf();
  const B = humanBody(N, {
    s: 0.98, w: 0.95, hip: 0.9, chest: 0.9, sk, legC: (sx, part) => (part === 'up' ? clY : stock), foot: { kind: 'boot', len: 0.19, w: 0.05 }, footC: () => shoe,
    torsoC: (r) => (r === 'neck' ? sk : clY), thigh: 0.72, calf: 0.68, detail: { torso: 0.75, leg: 0.75 },
  });
  for (const lg of B.legs) {
    for (let k = 0; k < 6; k++) lg.lo.prims.push(cuff(lerp3(lg.K, lg.A, 0.1 + k * 0.15), sub3(lg.K, lg.A), 0.03, 0.012, RED, 0.002));
    lg.up.prims.push(cuff(lerp3(lg.J, lg.K, 0.85), sub3(lg.J, lg.K), 0.05, 0.02, suit, 0.012));
    lg.lo.prims.push(S.sphere(0.03).at(...add3(lg.F, [0, 0.04, 0.12])).color(RED).pbr(0.3).blend(0.02));
  }
  const tp = B.torso.prims, T = B.torso;
  // a ruff of purple and pink, a tiny bowler
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; T.hard.push(H.sphere(0.03, 8).scale(1, 0.5, 1).at(Math.sin(a) * 0.075, 0.86, Math.cos(a) * 0.07).color(i % 2 ? PURP : PINK).pbr(0.85)); }
  // the belly: blown up taut, the suit strained to splitting, glowing veined skin at the gaps, the buttons popping
  const BC = [0, 0.64, 0.1], bl = N('belly', 'torso', [0, 0.64, 0.0], { rig: 'belly', detail: 0.8, minRes: 20 });
  const bp = bl.prims;
  bp.push(S.ellipsoid(0.25, 0.23, 0.25).at(...BC).color(suit).bump(0.0012, 50, 'weave').tint(0.15, 6).pbr(0.6));
  const surf = surfaceOf([S.ellipsoid(0.25, 0.23, 0.25).at(...BC)]);
  for (let i = 0; i < 26; i++) { const [q] = surf(BC, rdir(rnd, [1, 1, 1], [0, 0, 0.3])); bp.push(S.sphere(0.03).at(...q).color([RED, PURP, PINK][i % 3]).paint(0.004)); }
  for (const [sx, ang] of [[1, 0.5], [-1, -0.4], [0.2, 0.05]]) {
    const [q] = surf(BC, norm3([sx * 0.6, ang, 0.8]));
    bp.push(S.ellipsoid(0.04, 0.09, 0.05).rot(0, 0, sx * 25).at(...q).color(bellyC).glow(0.45).pbr(0.15).paint(0.006, 0.006));
    for (let k = 0; k < 3; k++) bp.push(S.capsule(add3(q, [0, -0.06 + k * 0.05, 0]), add3(q, [sx * 0.03, -0.04 + k * 0.05, 0.01]), 0.003).color(0x4a7a2a).paint(0.002, 0.002));
  }
  for (let i = 0; i < 4; i++) { const [q, n] = surf(BC, norm3([0, 0.7 - i * 0.4, 1])); bl.hard.push(orient(H.cyl(0.014, 0.014, 0.008, 10), add3(q, mul3(n, 0.004)), n).color(0xd8d0b8).pbr(0.4).lod(1)); }
  for (let i = 0; i < 3; i++) { const [q] = surf(BC, rdir(rnd, [1, 0.6, 0.4], [0, -0.2, 0.8])); bp.push(S.sphere(0.012).at(...q).color(0x5a8a2a).glow(0.2).pbr(0.1).blend(0.008)); }
  // the burst: a green spray, shown only as he pops
  const sp = puffNode(N, 'splat', 'root', BC, 0.16, 10, 0x9ad04a, rnd, 'splat', 0.5);
  // the head: white paint, a red grin, a red bulb nose, pink tufts over the ears, a tiny bowler with a daisy
  const H0 = humanHead(N, 'torso', B.neck, { c: [0, 0.95, 0.012], sk, skin, nose: 'bulb', noseC: nose, mouth: 'open', hair: { style: 'bald', col: PINK }, brow: 0x2a1a1a, eye: { iris: 0x6a8a3a, white: 0xd8d0a0 }, paint: { base: 0xf0ece0, grin: true, col: RED, eyes: 0x3a2a6a } });
  for (const sx of [1, -1]) for (let k = 0; k < 4; k++) H0.hd.prims.push(S.sphere(0.022).at(...H0.L(sx * (0.06 + k * 0.004), 0.01 + k * 0.012, -0.02 - k * 0.006)).color(PINK).bump(0.003, 80, 'fur').pbr(0.9).blend(0.008));
  H0.hd.hard.push(H.lathe([[0.001, 0.036], [0.028, 0.034], [0.034, 0.012], [0.034, 0.0], [0.05, -0.002], [0.05, -0.006], [0.001, -0.004]], 16).rot(-6, 0, 14).at(...H0.L(0.01, 0.068, -0.01)).color(0x2a2420).pbr(0.85));
  H0.hd.hard.push(H.sphere(0.009, 8).at(...H0.L(0.04, 0.085, 0.0)).color(CREAM).pbr(0.8).lod(1));
  faceBoils(H0, rnd, 4); headHorns(H0, 1, 1.0); lollTongue(H0, 0.9);
  plagueBody(N, B, H0, rnd, { boils: 4 });
  // arms: the horn in the left hand, squeezed; the pin in the right, held up to the belly
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', Sp = B.Sp(sx);
    const El = sx > 0 ? [0.24, 0.66, 0.06] : [-0.24, 0.68, 0.1], Wr = sx > 0 ? [0.25, 0.68, 0.22] : [-0.2, 0.74, 0.26];
    const A = humanArm(N, nm, 'torso', Sp, El, Wr, { sk, upC: clY, foC: clY, r: [0.028, 0.024, 0.019], handR: 0.024, axis: [0, 1, 0] });
    A.fo.prims.push(S.sphere(0.03).at(...Wr).color(0xf0ece0).pbr(0.6).blend(0.01));
    if (sx > 0) {
      const hn = N('horn', 'foreL', A.g, { rig: 'horn', detail: 1 });
      hn.hard.push(H.sphere(0.03, 12).at(...add3(A.g, [0, 0, -0.03])).color(RED).pbr(0.3));
      hn.hard.push(orient(H.cyl(0.03, 0.006, 0.12, 12, true), add3(A.g, [0, 0, 0.05]), [0, 0.1, 1]).color(BRASS).pbr(0.3, 0.85));
    } else {
      A.fo.hard.push(rod(A.g, add3(A.g, [0.06, 0.0, 0.1]), 0.0025, 0.0008, 5).color(0xc8ccd0).pbr(0.2, 0.9));
      A.fo.hard.push(H.sphere(0.008, 6).at(...add3(A.g, [-0.006, 0, -0.01])).color(RED).pbr(0.3).lod(1));
    }
  }
  return { kind: 'troupeB.bladder', attack: 'swing', nodes: finish(N.nodes) };
}

// =====================================================================================
//  WAGONS: the calliope, the Great Bombardo and the beast-cage
// =====================================================================================
/** a carved grinning mask in relief, facing along n (unit, horizontal), centre c, size r: gilt with a red mouth */
function maskRelief(part, c, n, r, gilt = GOLD) {
  const side = [n[2], 0, -n[0]], P = (u, v, w) => add3(add3(add3(c, mul3(side, u * r)), [0, v * r, 0]), mul3(n, w * r));
  part.prims.push(S.ellipsoid(r * 0.8, r, r * 0.35).rot(0, Math.atan2(n[0], n[2]) / DEG, 0).at(...P(0, 0, 0.1)).color(gilt).pbr(0.35, 0.8).blend(r * 0.1));
  for (const s of [1, -1]) {
    part.prims.push(S.sphere(r * 0.2).at(...P(s * 0.32, 0.25, 0.42)).color(0x1a1410).cut(r * 0.05));
    part.prims.push(S.sphere(r * 0.22).at(...P(s * 0.55, -0.25, 0.32)).color(gilt).pbr(0.35, 0.8).blend(r * 0.1));
  }
  part.prims.push(S.ellipsoid(r * 0.5, r * 0.16, r * 0.3).at(...P(0, -0.38, 0.4)).color(RED).cut(r * 0.04));
  part.prims.push(S.sphere(r * 0.14).at(...P(0, 0.0, 0.48)).color(RED).pbr(0.4).blend(r * 0.05));
}
/** wagon paint gone to rot: the saturation knocked out, grimed toward mouldy brown */
const wagonWood = (hex) => mix(tone(hex, 0, -0.38, -0.04), 0x4a4434, 0.38);
/** the running gear every wagon shares: bed, axles, four wheels, a perch pole; returns the wheel nodes */
function runningGear(N, parent, o) {
  const { z0, z1, tw, rF, rR, wood, gilt, bedY } = o, out = [];
  const body = N.nodes.find((n) => n.name === parent);
  body.hard.push(bx(tw * 1.7, 0.05, z1 - z0, 0.01).at(0, bedY, (z0 + z1) / 2).color(wood).pbr(0.6).shade(flaking(wood)));
  body.hard.push(bx(0.05, 0.05, z1 - z0 + 0.25, 0.01).at(0, bedY - 0.06, (z0 + z1) / 2 + 0.05).color(0x3a2a1a).pbr(0.7));
  for (const [z, r] of [[z1 - rF * 0.9, rF], [z0 + rR * 1.1, rR]]) {
    body.hard.push(bx(tw * 2.2, 0.05, 0.06, 0.01).at(0, r, z).color(0x3a2a1a).pbr(0.7));
    for (const sx of [1, -1]) out.push(wheelNode(N, `wheel${out.length}`, parent, [sx * tw, r, z], r, 0.05, [wagonWood(o.spokeA ?? RED), wagonWood(o.spokeB ?? YEL), gilt]));
    for (const sx of [1, -1]) body.hard.push(...[0, 1, 2].map((k) => slab(0.012, 0.04 + k * 0.02, 0.012).at(sx * tw * 0.7, bedY - 0.05 - k * 0.02, z + (k - 1) * 0.06).color(IRON).pbr(0.5, 0.6).lod(1)));
  }
  return out;
}
/** the shafts and traces from the wagon front to a horse's breast */
function shafts(part, zFront, zHorse, x, y, gilt) {
  for (const sx of [1, -1]) {
    part.hard.push(rod([sx * x, y, zFront], [sx * (x - 0.02), y + 0.1, zHorse], 0.016, 0.013, 6).color(0x5a3a22).pbr(0.6));
    part.hard.push(H.sphere(0.02, 8).at(sx * (x - 0.02), y + 0.1, zHorse).color(gilt).pbr(0.3, 0.9).lod(1));
  }
}

// ---------- the steam calliope ----------
// rig: body, wheels[4], teams[1] / hnecks / hlegs[4] / hshins[4] (the skeletal horse), crew[1] (the organist imp),
//      steam[3] (puffs over the pipes), smoke (from the stack), fire (the firebox glow)
function calliopeWagon(def, o = {}) {
  const wood = wagonWood(col(o.wood, RED)), brass = col(o.brass, 0xc8a040), pipeC = col(o.pipes, 0xc8a040), gilt = GOLD;
  const rnd = rng(hashStr((def.id || 'calliope') + ':calliope'));
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const body = N('body', 'root', [0, 0.4, -0.25], { rig: 'body', detail: 0.55, minRes: 16 });
  const bh = body.hard, bp = body.prims;
  const z0 = -0.95, z1 = 0.3, tw = 0.34, bedY = 0.42;
  runningGear(N, 'body', { z0, z1, tw, rF: 0.22, rR: 0.29, wood, gilt, bedY });
  // the case: red lacquer, gilt mouldings, mould in the corners, a grinning mask each side, posters peeling
  const cs = [0.5, 0.48, 0.78], cc = [0, bedY + 0.28, -0.5];
  bh.push(bx(...cs, 0.015).at(...cc).color(wood).pbr(0.35).shade(flaking(wood, 0x8a6a40, 0x5a7a3a, 14)));
  for (const y of [bedY + 0.05, bedY + 0.5]) bh.push(bx(cs[0] + 0.03, 0.03, cs[2] + 0.03, 0.008).at(0, y, cc[2]).color(gilt).pbr(0.3, 0.85));
  for (const sx of [1, -1]) for (const sz of [1, -1]) bh.push(H.cyl(0.02, 0.02, cs[1] + 0.04, 8).at(sx * cs[0] / 2, cc[1], cc[2] + sz * cs[2] / 2).color(gilt).pbr(0.3, 0.85).shade(stripes(gilt, RED, 1, 60)));
  for (const sx of [1, -1]) {
    bp.push(S.box(0.03, 0.24, 0.22, 0.008).at(sx * (cs[0] / 2 - 0.01), cc[1], cc[2]).color(wood).pbr(0.35));
    maskRelief(body, [sx * (cs[0] / 2 + 0.005), cc[1], cc[2]], [sx, 0, 0], 0.09, gilt);
    bh.push(bx(0.004, 0.16, 0.12, 0.001).rot(0, 0, sx * 3).at(sx * (cs[0] / 2 + 0.006), cc[1] + 0.05, cc[2] + 0.25).color(0xe0d0a0).pbr(0.9).shade((x, y, z) => (Math.abs(y - cc[1] - 0.08) < 0.02 ? rgb(RED) : noise3(x * 80, y * 80, z * 80) > 0.64 ? rgb(0x8a7a4a) : null)).lod(1));
  }
  // the pipes: a rising rank of twenty brass whistles, verdigris at the lips; a manifold below them
  const nP = 20;
  for (let i = 0; i < nP; i++) {
    const row = i % 2, k = Math.floor(i / 2), x = (k - 4.5) * 0.045, z = cc[2] - 0.12 + row * 0.12, h = 0.18 + k * 0.045 + row * 0.03, y0 = cc[1] + cs[1] / 2;
    bh.push(H.cyl(0.016, 0.018, h, 10).at(x, y0 + h / 2, z).color(pipeC).pbr(0.3, 0.85).shade(rusty(0x4a9a7a, 0.6, 30)));
    bh.push(H.cyl(0.02, 0.02, 0.012, 10).at(x, y0 + h * 0.72, z).color(0x2a1a14).pbr(0.6).lod(1));
    bh.push(H.cyl(0.022, 0.018, 0.02, 10).at(x, y0 + h, z).color(gilt).pbr(0.3, 0.9).lod(1));
  }
  bh.push(bx(0.5, 0.04, 0.26, 0.01).at(0, cc[1] + cs[1] / 2 + 0.02, cc[2] - 0.06).color(BRASS).pbr(0.35, 0.8));
  // the boiler and firebox before the case, a tall stack with a crown cap
  const bc = [0, bedY + 0.2, -0.0];
  bh.push(H.cyl(0.15, 0.15, 0.34, 18).rot(90, 0, 0).at(...bc).color(0xb06a3a).pbr(0.35, 0.8).shade(rusty(0xb06a3a, 0.55, 25)));
  for (const z of [-0.12, 0, 0.12]) bh.push(H.torus(0.152, 0.008, 22, 4).at(bc[0], bc[1], bc[2] + z).color(BRASS).pbr(0.3, 0.85).lod(1));
  bh.push(bx(0.2, 0.12, 0.08, 0.01).at(0, bedY + 0.08, 0.16).color(IRON).pbr(0.5, 0.6));
  const fire = N('fire', 'body', [0, bedY + 0.08, 0.205], { rig: 'fire', detail: 1 });
  fire.hard.push(H.box(0.12, 0.06, 0.01, 0.002).at(0, bedY + 0.08, 0.205).color(0xffa030).glow(1.8));
  const st0 = [0.0, bc[1] + 0.12, 0.06];
  bh.push(H.cyl(0.035, 0.04, 0.6, 12).at(st0[0], st0[1] + 0.3, st0[2]).color(0x2a2624).pbr(0.5, 0.5).shade(rusty(0x2a2624, 0.5, 20)));
  bh.push(H.lathe([[0.04, 0], [0.08, 0.06], [0.09, 0.1], [0.06, 0.1], [0.04, 0.04]], 14).at(st0[0], st0[1] + 0.6, st0[2]).color(0x2a2624).pbr(0.5, 0.5));
  for (let k = 0; k < 6; k++) bh.push(H.cone(0.012, 0.04, 5).at(Math.sin(k) * 0.08, st0[1] + 0.72, st0[2] + Math.cos(k) * 0.08).color(gilt).pbr(0.3, 0.85).lod(1));
  puffNode(N, 'smoke', 'body', [st0[0], st0[1] + 0.8, st0[2]], 0.08, 5, 0x4a4844, rnd, 'smoke');
  for (let i = 0; i < 3; i++) puffNode(N, `steam${i}`, 'body', [(i - 1) * 0.15, cc[1] + cs[1] / 2 + 0.5 + i * 0.05, cc[2] - 0.05], 0.06, 4, 0xe8ecec, rnd, 'steam');
  // the keyboard at the back, a stool, the organist imp in a top hat hunched over the keys
  const kb = [0, cc[1] - 0.04, cc[2] - cs[2] / 2 - 0.06];
  bh.push(bx(0.4, 0.04, 0.12, 0.008).at(...kb).color(0x2a1a14).pbr(0.5));
  for (let i = 0; i < 14; i++) bh.push(slab(0.024, 0.012, 0.06).at(-0.17 + i * 0.026, kb[1] + 0.025, kb[2] - 0.02).color(i % 3 === 1 ? 0x1a1410 : 0xe8e0c8).pbr(0.4).lod(1));
  bh.push(H.cyl(0.07, 0.07, 0.03, 12).at(0, bedY + 0.15, kb[2] - 0.2).color(PURP).pbr(0.8), H.cyl(0.015, 0.015, 0.12, 6).at(0, bedY + 0.08, kb[2] - 0.2).color(0x3a2a1a));
  const org = impNode(N, 'organist', 'body', [0, bedY + 0.3, kb[2] - 0.2], 0.12, rnd, { hat: 'top', hatC: PURP, arms: ['fwd', 'fwd'], eyes: 1, yaw: 180, horns: 1 });
  // the platform's red-and-white fringed canopy rail and two brass lamps
  for (const sx of [1, -1]) bh.push(rod([sx * 0.27, bedY, z1 - 0.02], [sx * 0.27, bedY + 0.32, z1 - 0.02], 0.01, 0.01, 6).color(gilt).pbr(0.3, 0.85), H.sphere(0.045, 10).scale(1, 1.2, 1).at(sx * 0.27, bedY + 0.37, z1 - 0.02).color(0xa8d040).glow(0.9).pbr(0.15));
  bh.push(H.sheet(0.56, 0.08, 10, 1, (u) => [0, Math.abs(Math.sin(u * 31)) * -0.015, 0]).at(0, bedY + 0.58, cc[2] + cs[2] / 2 + 0.005).color(RED).pbr(0.85).shade((x) => (Math.sin(x * 60) > 0 ? rgb(RED) : rgb(CREAM))));
  // slime from a split seam, dripping on the bed
  bh.push(...drip([0.15, bc[1] - 0.12, bc[2] + 0.1], 0.08, SLIME, 0.008));
  // the shafts and the skeletal horse
  shafts(body, z1, 0.9, 0.17, bedY - 0.02, gilt);
  skelHorse(N, 'horse', 'root', [0, 0, 0.95], rnd, { blanket: PURP, blanket2: YEL });
  const horse = N.nodes.find((n) => n.name === 'horse');
  horse.hard.push(trace([0.15, 0.55, 1.15], [0.17, 0.4, 0.3], 0.05), trace([-0.15, 0.55, 1.15], [-0.17, 0.4, 0.3], 0.05));
  flyCloud(N, 'body', [0, bedY + 0.6, -0.4], 0.5, 14, rnd, 0.012, 0.4);
  return { kind: 'troupeB.calliope', attack: 'cast', nodes: finish(N.nodes) };
}

// ---------- the Great Bombardo ----------
// rig: body (the carriage), wheels[4], gun (the barrel: elevates and recoils), shot (the imp in the muzzle), puff, crank,
//      crew[2] (the imps at the elevating wheel)
function cannonWagon(def, o = {}) {
  const wood = wagonWood(col(o.wood, PURP)), barrel = col(o.barrel, 0x3a3a3a), stripe = col(o.stripe, RED), gilt = GOLD;
  const rnd = rng(hashStr((def.id || 'cannon') + ':cannon'));
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const body = N('body', 'root', [0, 0.4, 0], { rig: 'body', detail: 0.8 });
  const bh = body.hard, z0 = -0.75, z1 = 0.65, tw = 0.4, bedY = 0.44;
  runningGear(N, 'body', { z0, z1, tw, rF: 0.27, rR: 0.32, wood, gilt, bedY, spokeA: wood, spokeB: gilt });
  // the carriage cheeks: purple, gilt scrollwork, the trunnion blocks
  for (const sx of [1, -1]) {
    bh.push(H.extrude([[-0.5, 0], [0.45, 0], [0.4, 0.22], [0.1, 0.36], [-0.15, 0.3], [-0.5, 0.12]], 0.05, 0.008).rot(0, -90, 0).at(sx * 0.17, bedY + 0.02, -0.05).color(wood).pbr(0.45).shade(flaking(wood, 0x9a7a50, 0x5a7a3a, 16)));
    for (let k = 0; k < 4; k++) bh.push(H.torus(0.04, 0.007, 12, 4, Math.PI * 1.5).rot(0, 90, k * 50).at(sx * 0.198, bedY + 0.12 + (k % 2) * 0.1, -0.35 + k * 0.18).color(gilt).pbr(0.3, 0.9).lod(1));
  }
  // a pyramid of iron balls, a powder keg striped red
  for (let i = 0; i < 6; i++) { const lay = i < 3 ? 0 : i < 5 ? 1 : 2, k = i < 3 ? i : i < 5 ? i - 3 : 0; bh.push(H.sphere(0.05, 12).at(-0.05 * lay + (k - 1) * 0.1 + 0.05 * lay * 1, bedY + 0.08 + lay * 0.08, 0.42 + lay * 0.0).color(0x2a2a2a).pbr(0.5, 0.6).shade(rusty(0x2a2a2a, 0.55, 30))); }
  bh.push(H.cyl(0.07, 0.07, 0.16, 14).at(0.12, bedY + 0.11, -0.6).color(0x6a4a2a).pbr(0.7).shade(stripes(RED, 0x6a4a2a, 3)));
  // the banner on poles: "THE GREAT BOMBARDO" in yellow on red, sagging and stained
  for (const sx of [1, -1]) bh.push(rod([sx * 0.33, bedY, -0.7], [sx * 0.33, bedY + 0.62, -0.7], 0.012, 0.01, 6).color(gilt).pbr(0.3, 0.85));
  const letters = (x, y) => { const cx = Math.floor((x + 0.3) * 50), on = (cx % 3 !== 2) && Math.abs(y) < 0.04 && ((cx * 7 + Math.floor((y + 0.05) * 60)) % 4 !== 0); return on; };
  bh.push(H.sheet(0.64, 0.16, 16, 3, (u, v) => [0, -Math.sin(u * Math.PI) * 0.03, Math.sin(u * 9) * 0.008]).rot(0, 180, 0).at(0, bedY + 0.52, -0.705).color(RED).pbr(0.85)
    .shade((x, y, z) => (letters(x, y) ? rgb(YEL) : Math.abs(y) > 0.065 ? rgb(gilt) : noise3(x * 30, y * 30, 1) > 0.66 ? rgb(0x6a5a2a) : null)));
  // the gun: a short fat mortar of rusted copper, as in the photo: carved ring-bands, a flared banded muzzle, verdigris
  // weeping from the seams, rust-brown grime; pivots at the trunnions
  const GP = [0, bedY + 0.28, -0.05], dirG = norm3([0, 0.62, 1]);
  const gun = N('gun', 'body', GP, { rig: 'gun', detail: 1 });
  const CU = 0xa0582e, cuL = rgb(0xc07a44), cuD = rgb(0x5a2e14), verd = rgb(0x5a8a6a), rustC = rgb(0x7a3a18);
  const copper = (x, y, z) => { const n = noise3(x * 16, y * 16, z * 16), m = noise3(x * 45 + 3, y * 45, z * 45); if (m > 0.7) return verd; if (n > 0.6) return mixRgb(rustC, cuD, clamp((n - 0.6) * 4)); if (Math.abs(Math.sin(y * 34)) > 0.93) return cuD; return mixRgb(rgb(CU), cuL, clamp(n * 1.4 - 0.2)); };
  gun.hard.push(orient(H.lathe([[0.001, -0.18], [0.12, -0.18], [0.15, -0.12], [0.135, 0.0], [0.12, 0.22], [0.13, 0.36], [0.19, 0.49], [0.25, 0.55], [0.23, 0.58], [0.15, 0.5], [0.1, 0.3], [0.001, 0.3]], 32), GP, dirG).color(CU).pbr(0.42, 0.65).shade(copper));
  for (const t of [-0.12, 0.02, 0.14, 0.26, 0.38]) gun.hard.push(orient(H.torus(t > 0.3 ? 0.14 : 0.145, 0.016, 24, 5).rot(90, 0, 0), add3(GP, mul3(dirG, t)), dirG).color(0x7a4220).pbr(0.45, 0.6).shade(copper));
  gun.hard.push(orient(H.torus(0.245, 0.02, 28, 6).rot(90, 0, 0), add3(GP, mul3(dirG, 0.565)), dirG).color(0x7a4220).pbr(0.45, 0.6).shade(copper));
  gun.hard.push(orient(H.torus(0.2, 0.012, 28, 5).rot(90, 0, 0), add3(GP, mul3(dirG, 0.52)), dirG).color(0x6a3a1c).pbr(0.45, 0.6).shade(copper).lod(1));
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, q = add3(add3(GP, mul3(dirG, 0.24)), [Math.cos(a) * 0.125, Math.sin(a) * 0.1, -Math.sin(a) * 0.06]); gun.hard.push(...drip(q, 0.05 + rnd() * 0.05, 0x6a9a6a, 0.006)); }
  gun.hard.push(H.cyl(0.04, 0.04, 0.42, 12).rot(0, 0, 90).at(...GP).color(0x5a4a3a).pbr(0.45, 0.6).shade(rusty(0x5a4a3a, 0.4, 30)));
  gun.hard.push(orient(H.sphere(0.05, 10), add3(GP, mul3(dirG, -0.2)), dirG).color(0x7a4220).pbr(0.45, 0.6).shade(copper));
  // the helmeted imp waiting in the muzzle to be fired, grinning
  const mz = add3(GP, mul3(dirG, 0.5));
  const shot = impNode(N, 'shot', 'gun', add3(mz, mul3(dirG, 0.02)), 0.1, rnd, { hat: 'none', horns: 2, arms: ['up', 'out'], eyes: 1, tongue: true, pitch: -40 }, 'shot');
  for (const [k, cc] of [[0, RED], [1, RED]]) bh.push(...balloon([-0.3 + k * 0.05, bedY + 0.62, -0.7], 0.5 + k * 0.08, cc, 0.08, [(k - 0.5) * 0.12, 0, -0.05]));
  bh.push(rod([0.3, bedY, 0.3], [0.32, bedY + 0.5, 0.32], 0.01, 0.008, 5).color(0x4a3a24).pbr(0.8));
  bh.push(H.box(0.2, 0.08, 0.012, 0.003).rot(0, -20, 6).at(0.32, bedY + 0.47, 0.33).color(0x6a2a1a).pbr(0.8).shade((x, y) => { const cx = Math.floor((x + 0.1) * 40); return cx % 2 && Math.abs(y) < 0.025 ? rgb(0xd8b84a) : null; }));
  flyCloud(N, 'body', [0, bedY + 0.5, 0], 0.5, 14, rnd, 0.012, 0.3);
  const pf = N('puff', 'gun', add3(mz, mul3(dirG, 0.1)), { rig: 'puff', detail: 1 });
  pf.hard.push(...flame(add3(mz, mul3(dirG, 0.05)), 0.3, dirG));
  for (let i = 0; i < 7; i++) pf.hard.push(H.sphere(0.09 + rnd() * 0.06, 9).at(...add3(add3(mz, mul3(dirG, 0.15 + rnd() * 0.2)), [(rnd() - 0.5) * 0.24, (rnd() - 0.5) * 0.15, 0])).color(0x8a8a7a).pbr(1));
  // the elevating wheel on the left cheek, and the two crew imps working it
  const cw = [0.24, bedY + 0.26, -0.42], crank = N('crank', 'body', cw, { rig: 'crank', detail: 1 });
  crank.hard.push(...wheelPieces(0.1, 0.02, gilt, RED, BRASS, 6).map((h) => h.at(...cw)));
  impNode(N, 'crew0', 'body', [0.42, 0.13, -0.42], 0.12, rnd, { hat: 'cone', arms: ['fwd', 'up'], yaw: -90, eyes: 1 }, 'crew');
  impNode(N, 'crew1', 'body', [-0.3, 0.13, -0.85], 0.11, rnd, { hat: 'jester', arms: ['fwd', 'fwd'], yaw: 20, eyes: 2 }, 'crew');
  bh.push(rod([0.24, bedY + 0.26, -0.42], [0.34, bedY + 0.26, -0.42], 0.012, 0.012, 6).color(IRON).pbr(0.5, 0.6));
  return { kind: 'troupeB.cannon', attack: 'shoot', nodes: finish(N.nodes) };
}

// ---------- the beast-cage wagon ----------
// rig: body (the cage box), wheels[4], teams[2] / hnecks[2] / hlegs[8] / hshins[8] (two skeletal horses), crew[1] (the
//      driver), whip (his whip arm), hounds[3] (rot-hound snouts and paws at the bars: they lunge), door
function hound(part, c, n, r, rnd) {
  const skin = 0x7a6a4a, raw = 0xa86a62, side = [n[2], 0, -n[0]], P = (u, v, w) => add3(add3(add3(c, mul3(side, u * r)), [0, v * r, 0]), mul3(n, w * r));
  const sq = (q) => q.color(skin).bump(r * 0.03, 3 / r, 'noise').tint(0.3, 2 / r).pbr(0.6);
  part.prims.push(sq(S.ellipsoid(r * 0.7, r * 0.6, r * 0.8).at(...P(0, 0, -0.3))));
  part.prims.push(sq(S.capsule(P(0, -0.05, 0.2), P(0, -0.15, 1.1), r * 0.38, r * 0.24).blend(r * 0.2)));
  part.prims.push(S.ellipsoid(r * 0.22, r * 0.12, r * 0.5).at(...P(0, -0.28, 0.8)).color(MAWD).cut(r * 0.05));
  part.prims.push(S.sphere(r * 0.14).at(...P(0, 0.0, 1.17)).color(0x1a1210).pbr(0.3).blend(r * 0.05));
  for (const s of [1, -1]) {
    part.prims.push(S.sphere(r * 0.12).at(...P(s * 0.3, 0.32, 0.25)).color(0xd8e040).glow(0.7).pbr(0.2));
    part.prims.push(sq(S.ellipsoid(r * 0.12, r * 0.35, r * 0.2).rot(-30, 0, s * 25).at(...P(s * 0.45, 0.55, -0.35)).blend(r * 0.1)));
    part.prims.push(S.sphere(r * 0.18).at(...P(s * 0.4, -0.05, -0.1)).color(raw).paint(r * 0.08));
  }
  for (let i = 0; i < 5; i++) for (const s of [1, -1]) part.hard.push(spike(P(s * (0.08 + i * 0.03), s > 0 ? -0.2 : -0.36, 1.0 - i * 0.12), [0, s > 0 ? -1 : 1, 0.2], r * 0.15, r * 0.04, 0xe8dcb0, n, 0.1).lod(1));
}
function beastCageWagon(def, o = {}) {
  const wood = wagonWood(col(o.wood, 0x5a3a5a)), bars = col(o.bars, 0x3a3a3a), boneC = col(o.bone, 0xe8e0c8), gilt = GOLD;
  const rnd = rng(hashStr((def.id || 'cage') + ':cage'));
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const body = N('body', 'root', [0, 0.4, -0.3], { rig: 'body', detail: 0.8, minRes: 18 });
  const bh = body.hard, z0 = -1.0, z1 = 0.25, tw = 0.36, bedY = 0.42;
  runningGear(N, 'body', { z0, z1, tw, rF: 0.22, rR: 0.3, wood, gilt, bedY, spokeA: RED, spokeB: YEL });
  // the cage box: purple boards below and a roof, iron bars on the sides, gilt carved corner-posts
  const cb = [0, bedY + 0.32, -0.42], W = 0.6, Hh = 0.56, D = 0.95;
  bh.push(bx(W, 0.1, D, 0.01).at(cb[0], bedY + 0.06, cb[2]).color(wood).pbr(0.55).shade(flaking(wood, 0x8a6a4a, 0x5a7a3a, 14)));
  bh.push(bx(W + 0.08, 0.05, D + 0.08, 0.012).at(cb[0], bedY + Hh + 0.04, cb[2]).color(wood).pbr(0.55).shade(flaking(wood, 0x8a6a4a, 0x5a7a3a, 14)));
  bh.push(bx(W + 0.02, 0.02, D + 0.02, 0.006).at(cb[0], bedY + Hh + 0.075, cb[2]).color(0xc8a060).pbr(0.6).shade(xStripes(RED, CREAM, 18)));
  for (const sx of [1, -1]) for (const sz of [1, -1]) {
    const cp = [sx * W / 2, bedY + Hh / 2 + 0.05, cb[2] + sz * D / 2];
    bh.push(H.cyl(0.03, 0.03, Hh + 0.02, 10).at(...cp).color(gilt).pbr(0.3, 0.85).shade(stripes(gilt, tone(gilt, 0, 0, -0.2), 3, 30)));
    bh.push(H.sphere(0.04, 10).at(cp[0], bedY + Hh + 0.12, cp[2]).color(gilt).pbr(0.3, 0.9));
  }
  for (const sx of [1, -1]) for (let i = 0; i < 11; i++) bh.push(rod([sx * W / 2, bedY + 0.1, cb[2] - D / 2 + 0.06 + i * 0.083], [sx * W / 2, bedY + Hh, cb[2] - D / 2 + 0.06 + i * 0.083], 0.008, 0.008, 6).color(bars).pbr(0.45, 0.6).shade(rusty(bars, 0.5, 30)));
  for (const sz of [1, -1]) for (let i = 0; i < 7; i++) bh.push(rod([-W / 2 + 0.06 + i * 0.08, bedY + 0.1, cb[2] + sz * D / 2], [-W / 2 + 0.06 + i * 0.08, bedY + Hh, cb[2] + sz * D / 2], 0.008, 0.008, 6).color(bars).pbr(0.45, 0.6).shade(rusty(bars, 0.5, 30)));
  for (const sx of [1, -1]) bh.push(bx(0.02, 0.025, D, 0.005).at(sx * W / 2, bedY + Hh * 0.55, cb[2]).color(bars).pbr(0.45, 0.6));
  // the straw, the bones and a dark heap inside
  bh.push(bx(W - 0.04, 0.03, D - 0.04, 0.01).at(cb[0], bedY + 0.12, cb[2]).color(0xb89a50).pbr(0.95).shade((x, y, z) => (noise3(x * 60, y * 60, z * 60) > 0.6 ? rgb(0x6a5a2a) : null)));
  for (let i = 0; i < 4; i++) bh.push(...boneH([(rnd() - 0.5) * 0.4, bedY + 0.14, cb[2] + (rnd() - 0.5) * 0.6], [(rnd() - 0.5) * 0.4, bedY + 0.15, cb[2] + (rnd() - 0.5) * 0.6], 0.012, boneC));
  // the signboard on the roof: WILD BEASTS OF THE ROT, red with yellow lettering, gilt frame, a skull crest
  const sb = [0, bedY + Hh + 0.24, cb[2] + 0.05];
  const letters = (x, y) => { const cx = Math.floor((x + 0.4) * 55), cy = Math.floor((y + 0.1) * 40); return (cx % 3 !== 2) && Math.abs(y) < 0.05 && ((cx * 5 + cy * 3) % 5 !== 0); };
  bh.push(bx(0.74, 0.18, 0.025, 0.006).at(...sb).color(RED).pbr(0.6).shade((x, y, z) => (Math.abs(y) > 0.07 ? rgb(gilt) : letters(x, y) ? rgb(YEL) : noise3(x * 30, y * 30, z * 30) > 0.68 ? rgb(0x5a6a2a) : null)));
  for (const sx of [1, -1]) bh.push(rod([sx * 0.3, bedY + Hh + 0.06, sb[2]], [sx * 0.3, sb[1] - 0.08, sb[2]], 0.01, 0.01, 6).color(gilt).pbr(0.3, 0.85));
  bh.push(H.sphere(0.06, 12).scale(1, 1.1, 0.9).at(0, sb[1] + 0.13, sb[2]).color(boneC).pbr(0.5));
  for (const sx of [1, -1]) bh.push(H.sphere(0.016, 6).at(sx * 0.022, sb[1] + 0.14, sb[2] + 0.05).color(0x1a1410).pbr(0.5).lod(1));
  // the rot-hounds thrusting at the bars: snouts out between them, paws hooked round
  const HN = [[[W / 2 - 0.05, bedY + 0.32, cb[2] + 0.12], [1, 0, 0.15]], [[-W / 2 + 0.05, bedY + 0.3, cb[2] - 0.2], [-1, 0, -0.1]], [[0.05, bedY + 0.3, cb[2] - D / 2 + 0.05], [0.1, 0, -1]]];
  HN.forEach(([c, n], i) => {
    const hn = N(`hound${i}`, 'body', c, { rig: 'hounds', detail: 0.75, minRes: 18 });
    hound(hn, add3(c, mul3(norm3(n), -0.09)), norm3(n), 0.1, rnd);
    for (const s of [1, -1]) { const pq = add3(add3(c, [0, -0.12, 0]), mul3(norm3([n[2], 0, -n[0]]), s * 0.07)); hn.prims.push(S.capsule(add3(pq, mul3(norm3(n), -0.1)), add3(pq, mul3(norm3(n), 0.04)), 0.022, 0.018).color(0x7a6a4a).pbr(0.6)); for (let k = 0; k < 3; k++) hn.hard.push(spike(add3(add3(pq, mul3(norm3(n), 0.05)), [0, 0, (k - 1) * 0.015]), [n[0], -0.6, n[2]], 0.03, 0.008, CLAWC, [0, -1, 0], 0.4).lod(1)); }
  });
  // the box seat at the front, and the driver: bone-thin, a long coat, a top hat, cracking a whip
  bh.push(bx(0.5, 0.05, 0.18, 0.01).at(0, bedY + 0.42, z1 - 0.12).color(wood).pbr(0.55), bx(0.5, 0.25, 0.03, 0.01).at(0, bedY + 0.2, z1 - 0.03).color(wood).pbr(0.55).shade(flaking(wood)));
  const dv = N('driver', 'body', [0, bedY + 0.45, z1 - 0.12], { rig: 'crew', detail: 0.45, minRes: 16 });
  const dq = (q) => q.color(0x2a2420).bump(0.0012, 60, 'weave').tint(0.25, 8).pbr(0.85), dsk = (q) => q.color(0xb8b088).bump(0.001, 40).tint(0.2, 10).pbr(0.6);
  const DS = [0, bedY + 0.45, z1 - 0.12];
  dv.prims.push(dq(S.capsule(add3(DS, [0, 0.05, 0]), add3(DS, [0, 0.38, 0.03]), 0.07, 0.06)));
  dv.prims.push(dq(S.capsule(add3(DS, [0.04, 0.04, 0.02]), add3(DS, [0.05, 0.02, 0.2]), 0.035)), dq(S.capsule(add3(DS, [-0.04, 0.04, 0.02]), add3(DS, [-0.05, 0.02, 0.2]), 0.035)));
  dv.prims.push(dq(S.capsule(add3(DS, [0.05, 0.02, 0.2]), add3(DS, [0.05, -0.25, 0.24]), 0.026)), dq(S.capsule(add3(DS, [-0.05, 0.02, 0.2]), add3(DS, [-0.05, -0.25, 0.24]), 0.026)));
  dv.prims.push(dq(S.cone(0.11, 0.07, 0.2).at(...add3(DS, [0, 0.05, -0.02])).blend(0.02)));
  dv.prims.push(dsk(S.ellipsoid(0.045, 0.06, 0.05).at(...add3(DS, [0, 0.46, 0.03]))), dsk(S.capsule(add3(DS, [0, 0.45, 0.04]), add3(DS, [0, 0.4, 0.08]), 0.02).blend(0.02)));
  for (const s of [1, -1]) dv.prims.push(S.sphere(0.013).at(...add3(DS, [s * 0.018, 0.47, 0.075])).color(0x1a1410).cut(0.004));
  dv.hard.push(H.sphere(0.005, 6).at(...add3(DS, [0.018, 0.468, 0.072])).color(0xb8e04a).glow(1.2).lod(1), H.sphere(0.005, 6).at(...add3(DS, [-0.018, 0.468, 0.072])).color(0xb8e04a).glow(1.2).lod(1));
  dv.hard.push(H.lathe([[0.001, 0], [0.08, 0], [0.08, 0.008], [0.048, 0.01], [0.05, 0.13], [0.054, 0.14], [0.001, 0.14]], 16).rot(-8, 0, 6).at(...add3(DS, [0, 0.5, 0.02])).color(0x1a1614).pbr(0.85));
  dv.hard.push(H.cyl(0.0505, 0.049, 0.025, 16, true).rot(-8, 0, 6).at(...add3(DS, [0, 0.525, 0.02])).color(PURP).pbr(0.8));
  dv.hard.push(H.tube([add3(DS, [-0.06, 0.32, 0.05]), add3(DS, [-0.08, 0.2, 0.16]), add3(DS, [-0.05, 0.16, 0.26])], 0.018, 10, 6).color(0x2a2420).pbr(0.85));
  dv.hard.push(trace(add3(DS, [-0.05, 0.16, 0.27]), [-0.1, 0.9, 0.95], 0.1, 0.004), trace(add3(DS, [-0.05, 0.16, 0.27]), [0.1, 0.9, 0.95], 0.1, 0.004));
  const WA = add3(DS, [0.07, 0.34, 0.03]), whip = N('whip', 'driver', WA, { rig: 'whip', detail: 1 });
  whip.hard.push(H.tube([WA, add3(WA, [0.05, 0.05, 0.08]), add3(WA, [0.07, 0.12, 0.14])], 0.016, 10, 6).color(0x2a2420).pbr(0.85));
  whip.hard.push(rod(add3(WA, [0.07, 0.12, 0.14]), add3(WA, [0.1, 0.4, 0.26]), 0.008, 0.005, 6).color(0x5a3a22).pbr(0.7));
  whip.hard.push(H.tube([add3(WA, [0.1, 0.4, 0.26]), add3(WA, [0.25, 0.48, 0.4]), add3(WA, [0.4, 0.38, 0.55]), add3(WA, [0.45, 0.2, 0.62])], [0.004, 0.003, 0.002, 0.001], 20, 4).color(0x3a2418).pbr(0.8));
  // the door at the back, padlocked
  const dr = N('door', 'body', [-W / 2 + 0.03, bedY + 0.3, cb[2] - D / 2 - 0.01], { rig: 'door', detail: 1 });
  dr.hard.push(bx(0.36, 0.42, 0.025, 0.006).at(-W / 2 + 0.21, bedY + 0.34, cb[2] - D / 2 - 0.02).color(wood).pbr(0.55).shade(flaking(wood)));
  dr.hard.push(bx(0.04, 0.05, 0.02, 0.004).at(0.0, bedY + 0.34, cb[2] - D / 2 - 0.04).color(BRASS).pbr(0.4, 0.8).lod(1));
  // the pole and two skeletal horses side by side
  body.hard.push(rod([0, bedY - 0.05, z1], [0, 0.5, 1.3], 0.02, 0.016, 6).color(0x5a3a22).pbr(0.6));
  body.hard.push(bx(0.6, 0.03, 0.03, 0.008).at(0, 0.5, 1.0).color(0x5a3a22).pbr(0.6));
  skelHorse(N, 'horseL', 'root', [0.22, 0, 0.75], rnd, { blanket: RED, blanket2: CREAM, f: 0.96 });
  skelHorse(N, 'horseR', 'root', [-0.22, 0, 0.78], rnd, { blanket: PURP, blanket2: YEL, f: 0.96 });
  flyCloud(N, 'body', [0, bedY + 0.4, -0.4], 0.5, 16, rnd, 0.012, 0.4);
  return { kind: 'troupeB.cage', attack: 'slam', nodes: finish(N.nodes) };
}

// =====================================================================================
//  FLIERS: the balloon-cluster imp and the hot-air gunship (authored aloft: the origin is the flying point)
// =====================================================================================
/** a party balloon at top t on a string from h, striped or patched or a bloated pustule */
function partyBalloon(h, t, color, r, kind, rnd) {
  const out = [], C = rgb(color), Cd = rgb(tone(color, 0, 0, -0.14)), Cl = rgb(tone(color, 0, -0.08, 0.14)), W = rgb(CREAM);
  out.push(H.tube([h, add3(lerp3(h, t, 0.35), [0.015, 0, -0.01]), add3(lerp3(h, t, 0.7), [-0.01, 0, 0.008]), add3(t, [0, -r * 1.12, 0])], 0.0025, 12, 3).color(CREAM).pbr(0.8).lod(1));
  const sh = (x, y, z) => {
    const lit = clamp(0.5 + 0.5 * (x * 0.3 + y * 0.8 + z * 0.4) / r);
    let c = mixRgb(Cd, Cl, lit);
    if (kind === 'striped' && Math.sin(Math.atan2(z, x) * 4) > 0.3) c = mixRgb(W, c, 0.15);
    if (kind === 'patched' && Math.abs(x - r * 0.3) < r * 0.28 && Math.abs(y - r * 0.2) < r * 0.3) c = Math.abs(x - r * 0.3) > r * 0.25 || Math.abs(y - r * 0.2) > r * 0.26 ? rgb(0x1a1410) : rgb(0x8a6a4a);
    return c;
  };
  if (kind === 'pustule') {
    out.push(H.sphere(r * 1.1, 16).scale(1, 1.05, 1).at(...t).color(0xb8c050).pbr(0.2).shade((x, y, z) => (noise3(x * 30 / r, y * 30 / r, z * 30 / r) > 0.6 ? rgb(0x8a4a2a) : mixRgb(rgb(0x8a9a3a), rgb(0xd8d070), clamp(0.5 + y / r * 0.5)))).lod(0));
    for (let i = 0; i < 5; i++) { const d = rdir(rnd); out.push(H.sphere(r * 0.18, 7).at(...add3(t, mul3(d, r * 1.08))).color(0xd0c048).pbr(0.12).lod(0)); }
    out.push(H.sphere(r * 1.1, 8).at(...t).color(0xa8b048).pbr(0.2).from(1));
  } else {
    out.push(H.sphere(r, 16).scale(0.92, 1.1, 0.92).at(...t).color(color).pbr(0.22).shade(sh).lod(0));
    out.push(H.sphere(r, 8).scale(0.92, 1.1, 0.92).at(...t).color(color).pbr(0.22).shade(sh).from(1));
  }
  out.push(H.cone(r * 0.18, r * 0.22, 6).rot(180, 0, 0).at(t[0], t[1] - r * 1.12, t[2]).color(color).pbr(0.3).lod(1));
  return out;
}
// rig: core (the imp), legs[2] (kicking), balloons[8] (each pivots at the fist), pail (tips on the attack), splash
function balloonImp(def, o = {}) {
  const skin = col(o.skin, 0x8aa04a), cols = Array.isArray(o.balloons) && o.balloons.length ? o.balloons : [RED, GOLD, BLUE, 0x4a8a3a, PURP];
  const rnd = rng(hashStr((def.id || 'balloonImp') + ':bimp'));
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const C = { skin, belly: 0xc8c890, eye: 0xd8c040 };
  const r = 0.17, ic = [0, 0.0, 0];
  const im = impNode(N, 'core', 'root', ic, r, rnd, { hat: 'jester', hatC: RED, hatC2: YEL, arms: ['up', 'fwd'], eyes: 1, horns: 2, tongue: true, detail: 0.9 }, 'core', C);
  // a quiver of darts on its back, a bandolier
  im.node.hard.push(H.cyl(0.03, 0.025, 0.16, 10).rot(-20, 0, 15).at(0.02, 0.03, -0.17).color(0x5a3a22).pbr(0.7));
  for (let i = 0; i < 4; i++) im.node.hard.push(rod([0.0 + i * 0.012, 0.1, -0.18], [0.03 + i * 0.012, 0.16, -0.2], 0.003, 0.003, 4).color(i % 2 ? RED : CREAM).pbr(0.6).lod(1));
  im.node.prims.push(S.capsule([r * 0.8, r * 0.5, 0.05], [-r * 0.7, -r * 0.4, 0.12], 0.012).color(0x3a2418).paint(0.004, 0.006));
  // the legs, kicking
  for (const sx of [1, -1]) {
    const hp = [sx * r * 0.45, -r * 0.75, 0.0], ft = [sx * r * 0.55, -r * 1.75, 0.06];
    const lg = N(`leg${sx > 0 ? 'L' : 'R'}`, 'core', hp, { rig: 'legs', detail: 0.9, minRes: 20 });
    const sk = (q) => q.color(skin).bump(0.002, 30, 'noise').tint(0.2, 10).pbr(0.5);
    lg.prims.push(sk(S.capsule(hp, ft, 0.035, 0.026)), sk(S.ellipsoid(0.035, 0.025, 0.055).at(ft[0], ft[1] - 0.01, ft[2] + 0.03).blend(0.015)));
    for (let k = 0; k < 3; k++) lg.prims.push(cuff(lerp3(hp, ft, 0.35 + k * 0.2), sub3(hp, ft), 0.034, 0.01, k % 2 ? RED : CREAM, 0.003));
    for (let k = 0; k < 3; k++) lg.hard.push(spike([ft[0] + (k - 1) * 0.015, ft[1] - 0.01, ft[2] + 0.075], [0, -0.3, 1], 0.025, 0.006, CLAWC, [0, -1, 0], 0.3).lod(1));
  }
  // the balloons, fanned above the raised fist: some striped, one patched, one a bloated pustule
  const fist = im.hands[0], kinds = ['striped', 'plain', 'striped', 'patched', 'plain', 'pustule', 'striped', 'plain'];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + rnd() * 0.4, rr = 0.14 + (i % 3) * 0.06, top = add3(fist, [Math.cos(a) * rr, 0.7 + (i % 3) * 0.12 + rnd() * 0.06, Math.sin(a) * rr]);
    const b = N(`balloon${i}`, 'core', fist, { rig: 'balloons', detail: 1 });
    b.hard.push(...partyBalloon(fist, top, cols[i % cols.length], 0.1 + rnd() * 0.02, kinds[i], rnd));
  }
  // the pail of bile in the other fist, a ladle in it; a splash shown as it is flung
  const ph = im.hands[1], pl = N('pail', 'core', ph, { rig: 'pail', detail: 1 });
  const pc = add3(ph, [0, -0.09, 0.03]);
  pl.hard.push(H.lathe([[0.001, -0.06], [0.05, -0.06], [0.06, 0.04], [0.064, 0.05], [0.055, 0.05], [0.048, -0.05], [0.001, -0.05]], 14).at(...pc).color(0x6a6a5a).pbr(0.45, 0.6).shade(rusty(0x6a6a5a, 0.45, 40)));
  pl.hard.push(H.cyl(0.054, 0.054, 0.004, 14).at(pc[0], pc[1] + 0.035, pc[2]).color(0xa8c040).glow(0.5).pbr(0.1));
  pl.hard.push(H.torus(0.055, 0.004, 14, 4, Math.PI).at(pc[0], pc[1] + 0.05, pc[2]).color(IRON).pbr(0.5, 0.6));
  pl.hard.push(rod(add3(pc, [0.02, 0.0, 0.0]), add3(pc, [0.06, 0.14, -0.02]), 0.004, 0.004, 5).color(0x8a8070).pbr(0.4, 0.7).lod(1));
  pl.hard.push(...drip(add3(pc, [0.055, -0.04, 0.0]), 0.06, SLIME, 0.006));
  const sp = puffNode(N, 'splash', 'pail', add3(pc, [0, 0.02, 0.14]), 0.06, 7, 0xa8d040, rnd, 'splash', 0.45);
  return { kind: 'troupeB.balloonImp', attack: 'shoot', nodes: finish(N.nodes) };
}

// ---------- the hot-air gunship ----------
// rig: body (the gondola), envelope (sways), brazier (flame flickers), gun (swivel cannon: recoils), puff, crew[2], keg
function balloonGunship(def, o = {}) {
  const env = col(o.envelope, RED), stripe = col(o.stripe, GOLD), basket = col(o.basket, 0x8a6a3a);
  const rnd = rng(hashStr((def.id || 'gunship') + ':gunship'));
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  // the gondola: a deep wicker basket with a padded rail, sandbags and bunting
  const body = N('body', 'root', [0, 0.2, 0], { rig: 'body', detail: 0.8 });
  const bh = body.hard, BW = 0.62, BD = 0.62, BH = 0.36;
  const weave = (x, y, z) => { const a = Math.sin(y * 160) > 0, b = Math.sin((x + z) * 160) > 0; return a !== b ? rgb(basket) : rgb(tone(basket, 0, 0, -0.12)); };
  bh.push(H.cyl(BW * 0.72, BW * 0.66, BH, 8, false).rot(0, 22.5, 0).at(0, BH / 2, 0).color(basket).pbr(0.85).shade(weave));
  bh.push(H.torus(BW * 0.72, 0.03, 8, 6).rot(90, 0, 0).rot(0, 22.5, 0).at(0, BH, 0).color(0x5a3a22).pbr(0.6));
  bh.push(H.cyl(BW * 0.68, BW * 0.68, 0.02, 8).rot(0, 22.5, 0).at(0, BH - 0.06, 0).color(0x6a4a2a).pbr(0.8));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2, q = [Math.sin(a) * BW * 0.74, BH * 0.55, Math.cos(a) * BW * 0.74];
    if (i % 2) bh.push(H.sphere(0.07, 10).scale(0.8, 1.2, 0.7).at(q[0], q[1] - 0.05, q[2]).color(0xa89a70).pbr(0.95).shade((x, y, z) => (noise3(x * 40, y * 40, z * 40) > 0.6 ? rgb(0x6a5a3a) : null)));
    bh.push(H.sheet(0.18, 0.09, 2, 2, (u, v) => [0, -Math.sin(u * Math.PI) * 0.03, 0]).rot(0, a / DEG + 90, 0).at(Math.sin(a + 0.39) * BW * 0.68, BH - 0.02, Math.cos(a + 0.39) * BW * 0.68).color([RED, YEL, CREAM, PURP][i % 4]).pbr(0.8).lod(1));
  }
  // the rigging: eight ropes from the rail to the envelope's load ring; the load ring; the brazier on its frame
  const ringY = 0.95, ringR = 0.32;
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.39; bh.push(rod([Math.sin(a) * BW * 0.7, BH, Math.cos(a) * BW * 0.7], [Math.sin(a) * ringR, ringY, Math.cos(a) * ringR], 0.006, 0.006, 4).color(0xc8b080).pbr(0.9)); }
  bh.push(H.torus(ringR, 0.012, 24, 5).rot(90, 0, 0).at(0, ringY, 0).color(IRON).pbr(0.5, 0.6));
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; bh.push(rod([Math.sin(a) * ringR, ringY, Math.cos(a) * ringR], [Math.sin(a) * 0.08, ringY - 0.06, Math.cos(a) * 0.08], 0.008, 0.008, 4).color(IRON).pbr(0.5, 0.6)); }
  bh.push(H.lathe([[0.001, -0.06], [0.08, -0.06], [0.11, 0.0], [0.1, 0.02], [0.06, 0.0], [0.001, 0.0]], 14).at(0, ringY - 0.03, 0).color(BRASS).pbr(0.35, 0.8).shade(rusty(BRASS, 0.5, 30)));
  const br = N('brazier', 'body', [0, ringY, 0], { rig: 'brazier', detail: 1 });
  br.hard.push(...flame([0, ringY - 0.02, 0], 0.32));
  // the envelope: red and gold gores, patched with sewn hides, a band lettered round its waist, a scalloped fringe
  const envN = N('envelope', 'root', [0, ringY + 0.1, 0], { rig: 'envelope', detail: 1 });
  const EC = [0, 1.75, 0];
  const prof = [[0.3, -0.72], [0.42, -0.62], [0.62, -0.35], [0.76, -0.05], [0.8, 0.15], [0.78, 0.35], [0.7, 0.55], [0.55, 0.72], [0.35, 0.83], [0.12, 0.88], [0.001, 0.885]];
  // a smooth profile (sampled from the key points), with rows at the banner's edges so its colour stays crisp
  const curve = new THREE.SplineCurve(prof.map(([rr, y]) => new THREE.Vector2(rr, y)));
  const pts = curve.getSpacedPoints(26).filter((p) => Math.abs(p.y - 0.12) > 0.075);
  for (const y of [0.045, 0.195]) { const q = curve.getSpacedPoints(400).reduce((m, p) => (Math.abs(p.y - y) < Math.abs(m.y - y) ? p : m)); pts.push(new THREE.Vector2(q.x, y)); }
  pts.sort((p, q) => p.y - q.y);
  const grime = (base) => { const B0 = rgb(base); return (x, y, z) => (noise3(x * 9, y * 9, z * 9) > 0.66 ? mixRgb(B0, rgb(0x6a7a3a), 0.45) : y < -0.55 ? mixRgb(B0, rgb(0x2a2018), 0.35) : null); };
  for (let i = 0; i < 16; i++) {
    const g = new THREE.LatheGeometry(pts, 4, (i / 16) * Math.PI * 2, Math.PI * 2 / 16);
    envN.hard.push(H.geo(g).at(...EC).color(i % 2 ? env : IVORY).pbr(0.6).shade(grime(i % 2 ? env : IVORY)).lod(1));
    const gf = new THREE.LatheGeometry(curve.getSpacedPoints(9), 1, (i / 16) * Math.PI * 2, Math.PI * 2 / 16);
    envN.hard.push(H.geo(gf).at(...EC).color(i % 2 ? env : IVORY).pbr(0.6).from(2));
  }
  // the lettered band round its waist: GRAND AERIAL DISPLAY, red on gold
  const bandG = new THREE.CylinderGeometry(0.812, 0.81, 0.15, 160, 6, true);
  envN.hard.push(H.geo(bandG).at(EC[0], EC[1] + 0.12, EC[2]).color(stripe).pbr(0.6).shade((x, y, z) => {
    if (Math.abs(y) > 0.05) return rgb(RED);
    const k = Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 160), j = Math.floor((y + 0.05) * 60);
    return k % 4 !== 3 && ((k * 7 + j * 3) % 5 !== 0) && (k % 40) < 34 ? rgb(0x6a1a1a) : null;
  }).lod(1));
  envN.hard.push(H.cyl(0.812, 0.81, 0.15, 24, true).at(EC[0], EC[1] + 0.12, EC[2]).color(RED).pbr(0.6).from(2));
  // patches of sewn hide over the rents, with dark stitching rims
  for (let i = 0; i < 6; i++) {
    const phi = rnd() * Math.PI * 2, y0 = -0.45 + rnd() * 0.5, sub = pts.filter((p) => p.y > y0 && p.y < y0 + 0.28);
    if (sub.length < 2) continue;
    const g = new THREE.LatheGeometry(sub.map((p) => new THREE.Vector2(p.x * 1.012, p.y)), 3, phi, 0.32);
    envN.hard.push(H.geo(g).at(...EC).color(0x8a6a48).pbr(0.85).shade((x, y, z) => (noise3(x * 50, y * 50, z * 50) > 0.6 ? rgb(0x5a4028) : null)));
  }
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; envN.hard.push(H.sheet(0.16, 0.08, 2, 2, (u, v) => [0, 0, -Math.sin(u * Math.PI) * 0.01]).rot(0, a / DEG, 0).at(Math.sin(a) * 0.34, EC[1] - 0.76, Math.cos(a) * 0.34).color(i % 2 ? stripe : RED).pbr(0.8).lod(1)); }
  envN.hard.push(H.sphere(0.06, 10).at(EC[0], EC[1] + 0.9, EC[2]).color(GOLD).pbr(0.3, 0.9));
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; envN.hard.push(H.tube(prof.slice(2).map(([rr, y]) => [Math.cos(a) * rr * 1.005, EC[1] + y, Math.sin(a) * rr * 1.005]), 0.006, 16, 3).color(0xc8b080).pbr(0.9).lod(0)); }
  // the swivel cannon at the front rail, and the crew: a goggled gunner and a bomber with a keg
  const GP = [0, BH + 0.08, BW * 0.6], gun = N('gun', 'body', GP, { rig: 'gun', detail: 1 });
  bh.push(rod([0, BH - 0.04, BW * 0.6], GP, 0.02, 0.02, 8).color(IRON).pbr(0.5, 0.6));
  gun.hard.push(H.box(0.06, 0.04, 0.1, 0.008).at(...GP).color(IRON).pbr(0.5, 0.6));
  gun.hard.push(orient(H.lathe([[0.04, -0.15], [0.045, -0.1], [0.035, 0.1], [0.032, 0.24], [0.042, 0.27], [0.03, 0.28], [0.022, 0.0], [0.001, -0.15]], 16), add3(GP, [0, 0.03, 0.08]), [0, 0.15, 1]).color(BRASS).pbr(0.3, 0.85).shade(rusty(BRASS, 0.6, 30)));
  const pf = N('puff', 'gun', add3(GP, [0, 0.08, 0.42]), { rig: 'puff', detail: 1 });
  pf.hard.push(...flame(add3(GP, [0, 0.07, 0.38]), 0.16, [0, 0.15, 1]));
  for (let i = 0; i < 5; i++) pf.hard.push(H.sphere(0.06 + rnd() * 0.04, 8).at(...add3(GP, [(rnd() - 0.5) * 0.14, 0.08 + (rnd() - 0.5) * 0.1, 0.45 + rnd() * 0.15])).color(0x8a8a7a).pbr(1));
  const goggle = (m, c, r) => { for (const s of [1, -1]) m.node.hard.push(H.torus(r * 0.2, r * 0.06, 12, 5).at(...add3(c, [s * r * 0.36, r * 0.42, r * 0.82])).color(BRASS).pbr(0.3, 0.85), H.cyl(r * 0.19, r * 0.19, r * 0.04, 12).rot(90, 0, 0).at(...add3(c, [s * r * 0.36, r * 0.42, r * 0.84])).color(0x6ab0a0).pbr(0.05, 0.3).glow(0.3)); m.node.prims.push(S.torus(r * 0.95, r * 0.06).rot(10, 0, 0).at(...add3(c, [0, r * 0.42, 0])).color(0x3a2418).paint(r * 0.04, r * 0.03)); };
  const c0 = [0.12, BH + 0.06, 0.18], c1 = [-0.12, BH + 0.06, -0.12];
  const g0 = impNode(N, 'crew0', 'body', c0, 0.12, rnd, { hat: 'none', arms: ['fwd', 'fwd'], eyes: 2, horns: 1, yaw: -10 }, 'crew'); goggle(g0, c0, 0.12);
  const g1 = impNode(N, 'crew1', 'body', c1, 0.12, rnd, { hat: 'pot', arms: ['up', 'up'], eyes: 2, horns: 2, yaw: 150 }, 'crew'); goggle(g1, c1, 0.12);
  const kc = add3(c1, [0.0, 0.22, -0.05]), keg = N('keg', 'body', kc, { rig: 'keg', detail: 1 });
  keg.hard.push(H.lathe([[0.001, -0.07], [0.05, -0.07], [0.06, 0.0], [0.05, 0.07], [0.001, 0.07]], 12).at(...kc).color(0x6a4a2a).pbr(0.7).shade(stripes(RED, 0x6a4a2a, 3)));
  keg.hard.push(rod(add3(kc, [0, 0.07, 0]), add3(kc, [0.02, 0.12, 0]), 0.004, 0.004, 4).color(0xc8b080).pbr(0.9), H.sphere(0.01, 6).at(...add3(kc, [0.02, 0.125, 0])).color(0xffb040).glow(1.6));
  return { kind: 'troupeB.gunship', attack: 'shoot', nodes: finish(N.nodes) };
}

// =====================================================================================
//  SWARMS, TOWERS AND THE SHRINE
// =====================================================================================
/** a lathe in alternating coloured gores, so stripes stay crisp: profile [[r, y]], n stripes, `seg` segments each */
function stripedLathe(profile, n, cA, cB, seg = 2, shadeFn = null) {
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y)), out = [];
  for (let i = 0; i < n; i++) {
    const c0 = i % 2 ? cB : cA, piece = H.geo(new THREE.LatheGeometry(pts, seg, (i / n) * Math.PI * 2, (Math.PI * 2) / n)).color(c0).pbr(0.85);
    if (shadeFn) piece.shade(shadeFn(c0));
    out.push(piece.lod(1));
  }
  out.push(H.lathe(profile, Math.max(8, n)).color(mix(cA, cB, 0.5)).pbr(0.85).from(2));
  return out;
}
const grimeShade = (k = 0.64, f = 20, grime = 0x5a5a2a) => (c0) => { const B0 = rgb(c0), G = rgb(grime); return (x, y, z) => (noise3(x * f, y * f, z * f) > k ? mixRgb(B0, G, 0.5) : null); };

// ---------- the maggot swarm ----------
/** one fat maggot along the points pts (tail first), radius r: ringed, banded, the head end a round toothed mouth */
function maggot(pts, r, skin, band, mouth, open, rnd) {
  const out = [], n = 26, radii = [];
  for (let i = 0; i <= n; i++) { const t = i / n, env = Math.sin(Math.min(1, t * 1.15 + 0.05) * Math.PI) ** 0.5; radii.push(r * (0.25 + 0.75 * env) * (i % 2 ? 0.86 : 1)); }
  if (open) radii[n] = r * 0.8;
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), L = curve.getLength();
  const S0 = rgb(skin), B0 = rgb(band), D0 = rgb(tone(skin, 0, 0, -0.18));
  const sh = (x, y, z) => { const q = new THREE.Vector3(x, y, z); let best = 0, bd = 9; for (let i = 0; i <= 20; i++) { const d = curve.getPoint(i / 20).distanceToSquared(q); if (d < bd) { bd = d; best = i / 20; } } return Math.sin(best * L * 55) > 0.35 ? B0 : noise3(x * 40, y * 40, z * 40) > 0.65 ? D0 : S0; };
  out.push(H.tube(pts, radii, n * 2, 9).color(skin).pbr(0.25).shade(sh).lod(0));
  out.push(H.tube(pts, radii.filter((x, i) => i % 2 === 0), n, 6).color(skin).pbr(0.25).shade(sh).from(1).lod(1));
  out.push(H.tube(pts, r * 0.8, 6, 5).color(skin).pbr(0.25).from(2));
  const head = pts[pts.length - 1], dir = norm3(sub3(head, pts[pts.length - 2]));
  out.push(orient(H.cyl(r * (open ? 0.72 : 0.4), r * (open ? 0.72 : 0.4), r * 0.1, 14), add3(head, mul3(dir, r * 0.02)), dir).color(mouth).pbr(0.3));
  if (open) {
    out.push(orient(H.cyl(r * 0.55, r * 0.55, r * 0.12, 14), add3(head, mul3(dir, r * 0.04)), dir).color(MAWD).pbr(0.4));
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, side = norm3([dir[2] || 0.001, 0, -dir[0]]), up = norm3([dir[1] * -dir[0], 1 - dir[1] * dir[1], -dir[1] * dir[2]]); const q = add3(add3(head, mul3(side, Math.cos(a) * r * 0.62)), mul3(up, Math.sin(a) * r * 0.62)); out.push(spike(q, add3(mul3(sub3(head, q), 2.5), mul3(dir, 0.4)), r * 0.25, r * 0.06, 0xe8dcb0, dir, 0.1).lod(1)); }
  }
  return out;
}
// rig: worms[] (each writhes about its tail), flies, slime
function maggotSwarm(def, o = {}) {
  const skin = col(o.skin, 0xe8e0b0), slime = col(o.slime, SLIME), band = col(o.band, 0xc8843a), mouth = 0xc85a62;
  const rnd = rng(hashStr((def.id || 'maggots') + ':maggots'));
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const sl = N('slime', 'root', [0, 0, 0], { rig: 'slime', detail: 0.3, minRes: 12 });
  sl.prims.push(S.ellipsoid(0.55, 0.05, 0.5).at(0, 0.0, 0).color(slime).pbr(0.1).tint(0.2, 4), S.ellipsoid(0.28, 0.08, 0.25).at(0.05, 0.02, -0.05).color(tone(slime, 0, 0, -0.1)).pbr(0.12).blend(0.06));
  for (let i = 0; i < 6; i++) { const a = rnd() * Math.PI * 2; sl.prims.push(S.ellipsoid(0.16, 0.03, 0.07).rot(0, a / DEG, 0).at(Math.cos(a) * 0.5, 0.0, Math.sin(a) * 0.45).color(slime).pbr(0.1).blend(0.04)); }
  const W = 14, costume = ['hat', null, 'bell', null, 'ruff', null, null, 'hat', null, null, 'ruff', null, 'bell', null];
  for (let i = 0; i < W; i++) {
    const rear = i % 5 === 0, a = (i / W) * Math.PI * 2 + rnd() * 0.4, rr = rear ? 0.12 + rnd() * 0.14 : 0.18 + rnd() * 0.36;
    const base = [Math.cos(a) * rr, 0.05 + (rear ? 0.02 : rnd() * 0.08), Math.sin(a) * rr], r = 0.065 + rnd() * 0.025, L = 0.36 + rnd() * 0.2;
    const head = rear ? add3(base, [Math.cos(a) * 0.1, L * 0.95, Math.sin(a) * 0.1]) : add3(base, [Math.cos(a + 1.6) * L * 0.8, 0.06 + rnd() * 0.08, Math.sin(a + 1.6) * L * 0.8]);
    const mid = add3(lerp3(base, head, 0.5), rear ? [Math.cos(a) * 0.06, 0, Math.sin(a) * 0.06] : [(rnd() - 0.5) * 0.12, 0.06, (rnd() - 0.5) * 0.12]);
    const w = N(`worm${i}`, 'root', base, { rig: 'worms', detail: 1 });
    w.hard.push(...maggot([base, mid, head], r, skin, i % 3 ? band : tone(band, 0.95, 0, 0.05), mouth, rear || i % 4 === 1, rnd));
    const dir = norm3(sub3(head, mid)), cz = costume[i];
    if (cz === 'hat') w.hard.push(orient(H.cone(r * 0.7, r * 1.8, 10), add3(head, [0, r * 0.9, 0]), [dir[0] * 0.3, 1, dir[2] * 0.3]).color(RED).pbr(0.85).shade(stripes(RED, YEL, 0, 70)), H.sphere(r * 0.22, 6).at(...add3(head, [0, r * 2.7, 0])).color(CREAM).pbr(0.9).lod(1));
    if (cz === 'bell') w.hard.push(...bell(add3(lerp3(mid, head, 0.6), [0, -r * 0.8, 0]), r * 0.35, BRASS, false));
    if (cz === 'ruff') for (let k = 0; k < 8; k++) { const b = (k / 8) * Math.PI * 2; w.hard.push(H.sphere(r * 0.35, 6).scale(1, 0.5, 1).at(...add3(lerp3(mid, head, 0.7), [Math.cos(b) * r * 1.1, Math.sin(b) * r * 1.0, 0])).color(k % 2 ? PINK : CREAM).pbr(0.85).lod(1)); }
    w.hard.push(...drip(add3(mid, [0, -r * 0.8, 0]), 0.04, slime, 0.006).map((h) => h.lod(0)));
  }
  flyCloud(N, 'root', [0, 0.55, 0], 0.4, 26, rnd, 0.012, 0.35);
  return { kind: 'troupeB.maggots', attack: 'bite', nodes: finish(N.nodes) };
}

// ---------- the bearded imp-tower ----------
// rig: legs[2] (the boots), segs[3] (the coat, stacked: each sways on the one below; on death they topple apart),
//      imps[5] (the heads that poke out), flail[3] (arms out of the coat with a club, a rattle, a mallet)
function impTower(def, o = {}) {
  const skin = col(o.skin, 0x8aa04a), beardC = col(o.beard, 0xd8d0c0), hatC = col(o.hat, RED);
  const rnd = rng(hashStr((def.id || 'tower') + ':tower'));
  const C = { skin: mix(skin, 0xc8a0b0, 0.65), belly: 0xd8c8b8, eye: 0xd8c040 };
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  // the boots at the bottom: a pair of great cracked boots and stubby green shins
  const boot = leatherF(0x2a1a12), sk = (q) => q.color(skin).bump(0.002, 30, 'noise').tint(0.25, 8).pbr(0.5);
  for (const sx of [1, -1]) {
    const hp = [sx * 0.12, 0.42, 0], an = [sx * 0.13, 0.1, 0.02];
    const lg = N(`leg${sx > 0 ? 'L' : 'R'}`, 'root', hp, { rig: 'legs', detail: 0.5, minRes: 16 });
    lg.prims.push(sk(S.capsule(hp, an, 0.06, 0.05)));
    lg.prims.push(boot(S.capsule(an, [sx * 0.13, 0.18, 0.02], 0.07, 0.065).blend(0.02)), boot(S.ellipsoid(0.08, 0.07, 0.15).at(sx * 0.13, 0.06, 0.07).blend(0.03)), boot(S.box(0.16, 0.025, 0.28, 0.01).at(sx * 0.13, 0.012, 0.07).blend(0.01)).color(0x1a120c));
    lg.prims.push(S.sphere(0.02).at(sx * 0.16, 0.08, 0.2).color(skin).pbr(0.5).blend(0.01));
  }
  // the coat in three stacked sections, red and cream stripes, gold buttons, patched; the imps poke out of it
  const stripeShade = grimeShade(0.62, 14, 0x4a4a2a);
  const segs = [[0.38, 0.92, 0.28, 0.24], [0.88, 1.36, 0.25, 0.22], [1.32, 1.72, 0.22, 0.17]];
  const segN = [];
  segs.forEach(([y0, y1, r0, r1], i) => {
    const n = N(`seg${i}`, i ? `seg${i - 1}` : 'root', [0, y0 + 0.02, 0], { rig: 'segs', detail: 0.8, minRes: 18 });
    const prof = [[r0 * 1.12, y0 - 0.04], [r0 * 1.05, y0], [lerp(r0, r1, 0.5) * 1.03, (y0 + y1) / 2], [r1, y1], [r1 * 0.5, y1 + 0.02]];
    n.hard.push(...stripedLathe(prof, 14, mix(hatC, 0x5a1020, 0.5), mix(MUSTARD, 0x6a2a1a, 0.15), 2, stripeShade));
    for (let k = 0; k < 3; k++) n.hard.push(H.sphere(0.018, 8).at(0, lerp(y0, y1, 0.25 + k * 0.25), lerp(r0, r1, 0.25 + k * 0.25) * 1.06 + 0.01).color(GOLD).pbr(0.3, 0.9).lod(1));
    if (i === 0) n.hard.push(bx(0.1, 0.1, 0.01, 0.003).rot(0, 40, 6).at(0.2, 0.55, 0.16).color(0x6a5a3a).pbr(0.9));
    segN.push(n);
  });
  // the imps: the bottom one's long white beard to the knees; every one a different hat; the top one crowned
  const heads = [
    { c: [0, 0.82, 0.2], r: 0.13, hat: 'cone', beard: true, seg: 0 },
    { c: [0.2, 1.08, 0.08], r: 0.11, hat: 'pot', seg: 1, yaw: 40 },
    { c: [-0.19, 1.27, 0.06], r: 0.11, hat: 'jester', seg: 1, yaw: -40 },
    { c: [0.03, 1.55, 0.15], r: 0.115, hat: 'top', seg: 2 },
    { c: [0, 1.88, 0.02], r: 0.15, hat: 'crown', seg: 2 },
  ];
  heads.forEach((h, i) => {
    const m = impNode(N, `imp${i}`, `seg${h.seg}`, h.c, h.r, rnd, { hat: h.hat === 'crown' ? 'none' : h.hat, arms: ['down', 'down'], eyes: i % 2 ? 1 : 2, yaw: h.yaw ?? 0, tongue: i === 2, detail: 0.6 }, 'imps', C);
    if (h.hat === 'crown') {
      for (let k = 0; k < 4; k++) { const f0 = add3(h.c, [(k - 1.5) * 0.03, h.r * 1.1, -0.04]); m.node.hard.push(H.tube([f0, add3(f0, [(k - 1.5) * 0.08, 0.16, -0.06]), add3(f0, [(k - 1.5) * 0.16, 0.3, 0.02]), add3(f0, [(k - 1.5) * 0.2, 0.32, 0.12])], [0.03, 0.035, 0.022, 0.004], 16, 6).color(k % 2 ? RED : IVORY).pbr(0.9).shade((x, y, z) => (Math.sin((x + y + z) * 160) > 0.3 ? rgb(k % 2 ? IVORY : RED) : null))); }
      const cc = add3(h.c, [0, h.r * 0.85, -0.01]);
      m.node.hard.push(H.cyl(h.r * 0.42, h.r * 0.38, h.r * 0.3, 12, true).at(...cc).color(GOLD).pbr(0.3, 0.9));
      for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; m.node.hard.push(H.cone(h.r * 0.08, h.r * 0.25, 5).at(cc[0] + Math.sin(a) * h.r * 0.4, cc[1] + h.r * 0.25, cc[2] + Math.cos(a) * h.r * 0.4).color(GOLD).pbr(0.3, 0.9), H.sphere(h.r * 0.05, 6).at(cc[0] + Math.sin(a) * h.r * 0.41, cc[1], cc[2] + Math.cos(a) * h.r * 0.41).color([RED, PURP, 0x3a8a5a][k % 3]).pbr(0.2, 0.3).lod(1)); }
    }
    if (h.beard) {
      const bt = add3(h.c, [0, -h.r * 0.45, h.r * 0.55]);
      for (let k = 0; k < 7; k++) m.node.hard.push(H.tube([add3(bt, [(k - 3) * 0.02, 0, 0]), add3(bt, [(k - 3) * 0.028, -0.18, 0.05]), add3(bt, [(k - 3) * 0.024 + Math.sin(k) * 0.02, -0.38, 0.04]), add3(bt, [(k - 3) * 0.015, -0.5, 0.02])], [0.022, 0.02, 0.014, 0.003], 14, 6).color(k % 2 ? beardC : tone(beardC, 0, 0, -0.08)).pbr(0.9));
    }
  });
  // arms sticking out of the coat: a club, a rattle, a mallet
  const ARMS = [[0, [0.24, 0.72, 0.05], [0.48, 0.82, 0.16], 'club'], [1, [-0.22, 1.12, 0.02], [-0.46, 1.3, 0.1], 'rattle'], [2, [0.19, 1.45, 0.02], [0.4, 1.66, 0.12], 'mallet']];
  for (const [si, sh, hd, tool] of ARMS) {
    const a = N(`flail${si}`, `seg${si}`, sh, { rig: 'flail', detail: 0.8, minRes: 18 });
    a.prims.push(sk(S.capsule(sh, hd, 0.04, 0.032)), sk(S.sphere(0.042).at(...hd).blend(0.02)));
    a.prims.push(orient(S.cyl(0.05, 0.08), lerp3(sh, hd, 0.15), sub3(hd, sh)).color(hatC).pbr(0.85).blend(0.02));
    const d = norm3(sub3(hd, sh)), up = [0, 1, 0.1];
    if (tool === 'club') { a.hard.push(orient(H.cyl(0.05, 0.022, 0.34, 10), add3(hd, [0, 0.16, 0]), up).color(0x6a4a2a).pbr(0.7)); for (let k = 0; k < 5; k++) a.hard.push(spike(add3(hd, [Math.sin(k * 1.3) * 0.045, 0.24 + k * 0.02, Math.cos(k * 1.3) * 0.045]), [Math.sin(k * 1.3), 0.2, Math.cos(k * 1.3)], 0.04, 0.01, IRON, [0, 1, 0], 0.1).lod(1)); }
    if (tool === 'rattle') { a.hard.push(rod(hd, add3(hd, [0, 0.16, 0]), 0.01, 0.01, 6).color(0x6a4a2a).pbr(0.7), H.sphere(0.06, 12).at(...add3(hd, [0, 0.22, 0])).color(BONE).pbr(0.5)); for (const s2 of [1, -1]) a.hard.push(H.sphere(0.014, 6).at(...add3(hd, [s2 * 0.025, 0.24, 0.045])).color(0x1a1410).lod(1)); }
    if (tool === 'mallet') { a.hard.push(rod(hd, add3(hd, [0, 0.26, 0]), 0.01, 0.01, 6).color(0x8a6a42).pbr(0.7), H.cyl(0.06, 0.06, 0.16, 12).rot(0, 0, 90).at(...add3(hd, [0, 0.28, 0])).color(RED).pbr(0.6).shade(stripes(RED, CREAM, 2))); }
    void d;
  }
  return { kind: 'troupeB.tower', attack: 'swing', nodes: finish(N.nodes) };
}

// ---------- the pox-bell shrine ----------
// rig: body (the belfry on its sledge), bell (swings from its beam), censer (swings from the eaves), smoke, monks[2],
//      mlegs[4] (the monks' legs, two each, under the robes), flies
function monk(N, name, c, rnd, robe) {
  const m = N(name, 'body', add3(c, [0, 0.45, 0]), { rig: 'monks', detail: 0.45, minRes: 16 });
  const rq = (q) => q.color(robe).bump(0.0018, 40, 'weave').tint(0.3, 6).pbr(0.95);
  m.prims.push(rq(S.cone(0.16, 0.1, 0.5).at(...add3(c, [0, 0.38, 0]))));
  m.prims.push(rq(S.ellipsoid(0.13, 0.16, 0.12).rot(25, 0, 0).at(...add3(c, [0, 0.66, 0.04])).blend(0.04)));
  m.prims.push(rq(S.ellipsoid(0.085, 0.1, 0.1).rot(30, 0, 0).at(...add3(c, [0, 0.83, 0.1])).blend(0.03)));
  m.prims.push(rq(S.cone(0.04, 0.01, 0.12).rot(-60, 0, 0).at(...add3(c, [0, 0.88, 0.0])).blend(0.02)));
  m.prims.push(S.ellipsoid(0.06, 0.07, 0.06).at(...add3(c, [0, 0.8, 0.17])).color(0x0a0806).cut(0.01));
  for (const s of [1, -1]) {
    m.hard.push(H.sphere(0.011, 6).at(...add3(c, [s * 0.022, 0.81, 0.15])).color(0xb8e04a).glow(1.5));
    const sh = add3(c, [s * 0.11, 0.68, 0.06]), hd = add3(c, [s * 0.1, 0.62, 0.32]);
    m.prims.push(rq(S.capsule(sh, hd, 0.045, 0.04).blend(0.03)));
    m.prims.push(S.sphere(0.03).at(...add3(hd, [0, 0, 0.03])).color(0x8a9a5a).pbr(0.55).blend(0.01));
  }
  m.prims.push(S.cyl(0.13, 0.018).at(...add3(c, [0, 0.52, 0.0])).color(0x3a2418).paint(0.004, 0.008));
  m.hard.push(...bell(add3(c, [0.1, 0.48, 0.1]), 0.018, BRASS, false));
  for (let i = 0; i < 3; i++) { const [q, n] = surfaceOf(m.prims.slice(0, 2))(add3(c, [0, 0.5, 0]), rdir(rnd, [1, 1, 1])); boil(m, q, n, 0.012); }
  for (const s of [1, -1]) {
    const hp = add3(c, [s * 0.06, 0.25, 0]), ft = add3(c, [s * 0.07, 0.0, 0.03]);
    const lg = N(`${name}leg${s > 0 ? 'L' : 'R'}`, 'body', add3(hp, [0, 0.0, 0]), { rig: 'mlegs', detail: 0.7, minRes: 16 });
    lg.prims.push(rq(S.capsule(hp, add3(ft, [0, 0.06, 0]), 0.04, 0.035)), S.ellipsoid(0.035, 0.025, 0.06).at(...add3(ft, [0, 0.02, 0.02])).color(0x6a7a3a).pbr(0.6).blend(0.02));
  }
  return m;
}
function poxBellShrine(def, o = {}) {
  const wood = col(o.wood, 0x5a3a2a), bronze = col(o.bronze, 0xa07a3a), moss = col(o.moss, 0x6a8a3a);
  const rnd = rng(hashStr((def.id || 'shrine') + ':shrine'));
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const body = N('body', 'root', [0, 0.1, 0], { rig: 'body', detail: 0.35, minRes: 14 });
  const bh = body.hard, bp = body.prims;
  const woodS = (x, y, z) => (noise3(x * 30, y * 6, z * 30) > 0.6 ? rgb(tone(wood, 0, 0, -0.1)) : noise3(x * 12, y * 12, z * 12) > 0.68 ? rgb(moss) : null);
  // the sledge of bones: two great rib-runners curling up at the front, cross-bones lashed between, skulls at the ends
  for (const sx of [1, -1]) {
    bh.push(H.tube([[sx * 0.42, 0.06, -0.75], [sx * 0.44, 0.04, -0.2], [sx * 0.44, 0.05, 0.4], [sx * 0.42, 0.15, 0.68], [sx * 0.4, 0.3, 0.74]], 0.045, 30, 8).color(BONE).pbr(0.55).shade((x, y, z) => (noise3(x * 40, y * 40, z * 40) > 0.6 ? rgb(0x8a7a58) : null)));
    bh.push(H.sphere(0.07, 12).scale(1, 1.1, 1.1).at(sx * 0.4, 0.36, 0.74).color(BONE).pbr(0.5));
    for (const s2 of [1, -1]) bh.push(H.sphere(0.018, 6).at(sx * 0.4 + s2 * 0.025, 0.37, 0.8).color(0x1a1410).lod(1));
  }
  for (const z of [-0.6, -0.2, 0.2, 0.55]) bh.push(...boneH([-0.44, 0.1, z], [0.44, 0.1, z], 0.03, BONE));
  bh.push(bx(0.86, 0.05, 1.3, 0.01).at(0, 0.16, 0).color(wood).pbr(0.75).shade(woodS));
  // the belfry: four leaning posts, rails, a pitched roof thick with moss and fungus; ribbons, rattles, dolls hang from it
  const PH = 1.35, BW = 0.7, BD = 0.7;
  for (const sx of [1, -1]) for (const sz of [1, -1]) bh.push(rod([sx * BW / 2, 0.18, sz * BD / 2], [sx * (BW / 2 - 0.04), PH, sz * (BD / 2 - 0.04)], 0.035, 0.03, 7).color(wood).pbr(0.8).shade(woodS));
  for (const y of [0.55, PH - 0.05]) for (const sz of [1, -1]) bh.push(bx(BW, 0.05, 0.05, 0.008).at(0, y, sz * (BD / 2 - 0.02)).color(wood).pbr(0.8).shade(woodS), bx(0.05, 0.05, BD, 0.008).at(sz * (BW / 2 - 0.02), y, 0).color(wood).pbr(0.8).shade(woodS));
  bh.push(bx(0.08, 0.08, BD + 0.1, 0.01).at(0, PH - 0.02, 0).color(wood).pbr(0.8));
  // the roof: a sculpted pitched roof so the moss, shelf-fungus and drips sit on it
  for (const sx of [1, -1]) bp.push(S.box(0.56, 0.05, 1.0, 0.01).rot(0, 0, -sx * 38).at(sx * 0.22, PH + 0.2, 0).color(wood).bump(0.006, 8, 'noise').tint(0.3, 5).pbr(0.85));
  for (let i = 0; i < 14; i++) { const sx = rnd() < 0.5 ? 1 : -1, z = (rnd() - 0.5) * 0.9, u = rnd() * 0.42; bp.push(S.ellipsoid(0.07 + rnd() * 0.05, 0.03, 0.08 + rnd() * 0.05).rot(0, 0, -sx * 38).at(sx * (0.05 + u * 0.79), PH + 0.36 - u * 0.62 + 0.03, z).color(i % 3 ? moss : tone(moss, 0.05, 0, 0.1)).bump(0.004, 40, 'noise').pbr(0.95).blend(0.02)); }
  for (let i = 0; i < 6; i++) { const sx = i % 2 ? 1 : -1, z = -0.4 + i * 0.16; bh.push(H.cyl(0.06, 0.07, 0.025, 12).scale(1, 1, 0.6).rot(0, 0, sx * -15).at(sx * 0.44, PH + 0.02, z).color(i % 3 ? 0xc89a5a : 0xa8b04a).pbr(0.8).lod(1)); }
  for (let i = 0; i < 5; i++) bh.push(...drip([(i % 2 ? 1 : -1) * 0.44, PH + 0.0, -0.35 + i * 0.18], 0.06 + rnd() * 0.08, SLIME, 0.006));
  bh.push(H.cone(0.04, 0.16, 6).at(0, PH + 0.5, 0).color(BRASS).pbr(0.4, 0.8), H.sphere(0.045, 10).at(0, PH + 0.42, 0).color(bronze).pbr(0.4, 0.8));
  for (let i = 0; i < 10; i++) { const sx = i % 2 ? 1 : -1, z = -0.42 + (i >> 1) * 0.2; bh.push(H.sheet(0.03, 0.22 + rnd() * 0.12, 1, 5, (u, v) => [0, 0, Math.sin(v * 5 + i) * 0.02]).rot(0, 90, 0).at(sx * 0.47, PH - 0.2, z).color([RED, YEL, PINK, PURP, CREAM][i % 5]).pbr(0.7).lod(1)); }
  for (let i = 0; i < 3; i++) { const p = [i === 1 ? 0.48 : -0.48, PH - 0.32, -0.25 + i * 0.25]; bh.push(H.sphere(0.035, 8).at(...p).color(0xc8b090).pbr(0.9), H.sphere(0.025, 8).at(p[0], p[1] + 0.05, p[2]).color(0xc8b090).pbr(0.9), H.box(0.012, 0.03, 0.006, 0.002).at(p[0], p[1] + 0.05, p[2] + 0.024).color(RED).pbr(0.7).lod(1)); }
  // the bell: cracked bronze green with verdigris, bile dripping from its lip; on its own swinging node
  const BB = [0, PH - 0.06, 0], bl = N('bell', 'body', BB, { rig: 'bell', detail: 1 });
  const verd = (x, y, z) => { const n = noise3(x * 12, y * 12, z * 12); return n > 0.55 ? mixRgb(rgb(bronze), rgb(VERD), clamp((n - 0.55) * 4)) : null; };
  bl.hard.push(H.lathe([[0.001, 0.0], [0.08, -0.01], [0.14, -0.08], [0.17, -0.3], [0.24, -0.46], [0.23, -0.49], [0.16, -0.4], [0.12, -0.12], [0.001, -0.05]], 28).at(...BB).color(bronze).pbr(0.4, 0.75).shade(verd));
  bl.hard.push(H.box(0.004, 0.18, 0.004, 0.001).rot(0, 0, 8).at(0.2, BB[1] - 0.36, 0.1).color(0x1a1410).lod(1));
  bl.hard.push(H.sphere(0.05, 10).at(BB[0], BB[1] - 0.42, BB[2]).color(0x3a2a1a).pbr(0.6, 0.5), rod(BB, add3(BB, [0, -0.4, 0]), 0.008, 0.008, 5).color(IRON).pbr(0.5, 0.6));
  for (let i = 0; i < 4; i++) { const a = i * 1.7; bl.hard.push(...drip([Math.sin(a) * 0.22, BB[1] - 0.48, Math.cos(a) * 0.22], 0.07, SLIME, 0.008)); }
  // the censer swinging from the front eave, green smoke curling from it
  const CE = [0, PH + 0.0, BD / 2 + 0.12], ce = N('censer', 'body', CE, { rig: 'censer', detail: 1 });
  ce.hard.push(...chain(CE, add3(CE, [0, -0.3, 0]), 0.008, BRASS));
  ce.hard.push(H.lathe([[0.001, -0.06], [0.05, -0.05], [0.06, 0.0], [0.04, 0.04], [0.001, 0.07]], 12).at(...add3(CE, [0, -0.36, 0])).color(BRASS).pbr(0.35, 0.8).shade(verd));
  puffNode(N, 'smoke', 'censer', add3(CE, [0, -0.25, 0]), 0.07, 6, 0x8ac04a, rnd, 'smoke', 0.25);
  // the two hooded plague-monks pushing from behind
  monk(N, 'monkL', [0.24, 0.0, -0.95], rnd, 0x5a5a3a);
  monk(N, 'monkR', [-0.24, 0.0, -0.95], rnd, 0x4a4434);
  bh.push(rod([-0.4, 0.62, -0.7], [0.4, 0.62, -0.7], 0.025, 0.025, 7).color(wood).pbr(0.8));
  flyCloud(N, 'body', [0, PH - 0.4, 0], 0.5, 20, rnd, 0.012, 0.4);
  return { kind: 'troupeB.shrine', attack: 'cast', nodes: finish(N.nodes) };
}

// =====================================================================================
//  MOUNTED ACTS: the carousel lancer, the gulper-fish rider, the pox-elephant
// =====================================================================================
/** push a hard piece into a seated rider's node, given in that node's own space */
function riderAdd(nodes, name, pieces) { const n = nodes.find((x) => x.name === name); if (n) (n.hard ||= []).push(...pieces); }

// ---------- the bespoke plague riders (replacing the stock humanoid on the carousel charger and the gulper-fish) ----------
/**
 * A hunched plague rider sat astride a mount, built into the mount's own rig before finish(). seat: the saddle point;
 * f: scale (a man = 1); R: {
 *   kind 'lancer' | 'mariner'; skin; cloth; spread (half-width of the knees, to straddle the mount); legDrop
 * }. Nodes: rider (pelvis and seated legs, static, on the mount's body), r_torso (rig torso), r_head (rig head),
 * armL / armR (arms), foreL / foreR (forearms), weapon (on the right forearm). Returns the head frame.
 */
function plagueRider(N, parent, seat, f, R, rnd) {
  const X = (p) => add3(seat, mul3(p, f)), skin = R.skin, cloth = R.cloth, sp = R.spread ?? 0.18, dropY = R.legDrop ?? 0.3;
  const sk = rotSkinF(skin), clC = grimeF(cloth, 0.88), trous = grimeF(R.trousers ?? 0x3a3024, 0.9), boot = leatherF(0x24180e);
  const pel = N('rider', parent, X([0, 0.04, 0]), { detail: 0.42, minRes: 14 });
  pel.prims.push(trous(S.ellipsoid(0.12 * f, 0.075 * f, 0.1 * f).at(...X([0, 0.06, -0.01]))));
  for (const sx of [1, -1]) {
    const hip = X([sx * 0.08, 0.06, 0.02]), knee = X([sx * sp, -0.02, 0.17]), ank = X([sx * (sp + 0.02), -dropY, 0.12]), toe = X([sx * (sp + 0.02), -dropY - 0.03, 0.23]);
    pel.prims.push(trous(S.capsule(hip, knee, 0.05 * f, 0.038 * f)).blend(0.02 * f), sk(S.sphere(0.04 * f).at(...knee)).blend(0.01 * f));
    pel.prims.push(trous(S.capsule(knee, ank, 0.034 * f, 0.026 * f)).blend(0.01 * f));
    pel.prims.push(boot(S.capsule(add3(ank, [0, 0.06 * f, 0]), ank, 0.034 * f, 0.03 * f)).blend(0.01 * f), boot(S.ellipsoid(0.034 * f, 0.026 * f, 0.065 * f).at(...lerp3(ank, toe, 0.55))).blend(0.01 * f));
    rotHoles(pel, rnd, lerp3(hip, knee, 0.5), 2, 0.016 * f, skin, [1, 1, 1], [0, 0.5, 0], pel.prims.slice(0, 1));
    pel.hard.push(H.torus(0.03 * f, 0.004 * f, 10, 4).rot(90, 0, 0).at(...add3(ank, [0, -0.01 * f, 0.03 * f])).color(0x5a5048).pbr(0.5, 0.6).shade(rusty(0x5a5048, 0.4, 40)).lod(1));
  }
  // the trunk: a sagging gut and a sunken chest under a hump; armour or an oilskin over it, rotten through
  const T = N('r_torso', 'rider', X([0, 0.08, 0]), { rig: 'torso', detail: 0.5, minRes: 16 }), tp = T.prims;
  tp.push(sk(S.ellipsoid(0.13 * f, 0.08 * f, 0.1 * f).at(...X([0, 0.1, 0]))));
  saggingGut(T, sk, X([0, 0.16, 0.07]), [0.15 * f, 0.13 * f, 0.13 * f]);
  tp.push(sk(S.ellipsoid(0.12 * f, 0.1 * f, 0.085 * f).at(...X([0, 0.3, 0]))).blend(0.04 * f));
  for (const sx of [1, -1]) tp.push(sk(S.sphere(0.045 * f).at(...X([sx * 0.14, 0.34, -0.01]))).blend(0.03 * f));
  tp.push(sk(S.capsule(X([0, 0.36, 0]), X([0, 0.41, 0.02]), 0.038 * f)).blend(0.02 * f));
  const outer = R.kind === 'lancer' ? (q) => q.color(0x6a645a).bump(0.0015 * f, 40, 'rock').tint(0.4, 6).pbr(0.45, 0.55) : clC;
  tp.push(clC(S.ellipsoid(0.15 * f, 0.13 * f, 0.11 * f).at(...X([0, 0.27, -0.02]))).blend(0.03 * f));
  hump(T, clC, 1.05 * f, seat[1] + 0.33 * f, seat[2] - 0.07 * f);
  if (R.kind === 'lancer') {
    // a dented, rust-eaten breastplate that no longer closes over the gut
    tp.push(outer(S.ellipsoid(0.135 * f, 0.1 * f, 0.1 * f).at(...X([0, 0.29, 0.03]))).blend(0.012 * f));
    for (let i = 0; i < 9; i++) { const [q] = surfaceOf(tp.slice(-1))(X([0, 0.29, 0.03]), rdir(rnd, [1, 1, 1], [0, 0, 0.6])); tp.push(S.sphere((0.012 + rnd() * 0.02) * f).at(...q).color(i % 2 ? RUST : 0xa8642e).paint(0.006 * f)); }
    for (const sx of [1, -1]) T.hard.push(H.sphere(0.055 * f, 12).scale(1, 0.75, 1).rot(0, 0, sx * -25).at(...X([sx * 0.15, 0.37, -0.01])).color(0x5a544a).pbr(0.45, 0.6).shade(rusty(0x5a544a, 0.4, 30)));
  } else {
    ribs(T, X([0, 0.3, 0.075]), 3, 0.06 * f, sk, 0.022 * f);
    tp.push(S.ellipsoid(0.07 * f, 0.12 * f, 0.08 * f).at(...X([0, 0.27, 0.08])).color(skin).paint(0.02 * f));
  }
  rotHoles(T, rnd, X([0, 0.25, -0.02]), 4, 0.018 * f, skin, [1, 1, 1], [0, 0, -0.5]);
  tatters(T, rnd, X([0, 0.12, -0.01]), 0.16 * f, 0.14 * f, 14, 0.2 * f, cloth);
  lumps(T, rnd, X([0, 0.2, 0]), 4, 0.018 * f, sk, [1, 0.8, 0.6], [0, 0, 0.6], tp.slice(0, 4));
  splitBelly(T, X([0.02, 0.12, 0.19]), 0.045 * f, rnd);
  // the head: thrust forward and low, a daemon's face
  const nb = X([0, 0.4, 0.02]);
  const H0 = plagueHead(N, 'r_torso', nb, { c: add3(nb, [0, 0.085 * f, 0.035 * f]), s: 1.55 * f, wide: 1.08, sk, skin, rnd, eyes: R.eyes ?? 'cyclops', mouth: R.mouth ?? 'grin', nose: R.nose ?? 'bulb', lumps: 4, ears: 'rag', eyeCol: R.eyeCol ?? 0xd8d040, detail: 0.78 }, 'r_head', 'head');
  for (let i = 0; i < 6; i++) { const [q, n] = surfaceOf(tp.slice(0, 5))(X([0, 0.25, 0]), rdir(rnd, [1, 1, 1], [0, 0.2, 0.3])); boil(T, q, n, (0.01 + rnd() * 0.006) * f); }
  flyCloud(N, 'r_head', add3(H0.c, [0, 0.05 * f, 0]), 0.14 * f, 8, rnd, 0.006 * f, 0.12 * f);
  return { T, H0, X, sk, clC };
}
/** the rider's pose: hunched in the saddle bouncing with the gait; the weapon arm drives forward on the attack */
function riderPose(rig, c, base, dead) {
  if (!rig.torso) return;
  const { R, keys } = base, A = rig.arms || [], F = rig.forearms || [], t = c.t, ph = c.phase || 0, k = c.moving ? 1 : 0, a = dead ? -1 : c.atk;
  const bounce = Math.sin(t * (k ? 7 : 1.6) + ph);
  if (dead) { R(rig.torso, 0.5, 0, 0.25); R(rig.head, 0.4, 0, 0); R(A[0], 0.5, 0, 0.3); R(A[1], 0.6, 0, -0.3); R(F[0], 0); R(F[1], 0); return; }
  let tx = bounce * (0.02 + 0.04 * k), ax = 0, fx = 0;
  if (a >= 0) { ax = keys(a, [[0, 0], [0.35, -0.3], [0.55, 0.22], [1, 0]]); fx = keys(a, [[0, 0], [0.35, -0.25], [0.55, 0.15], [1, 0]]); tx += keys(a, [[0, 0], [0.35, -0.12], [0.55, 0.2], [1, 0]]); }
  R(rig.torso, tx, 0, Math.sin(t * 0.8 + ph) * 0.03);
  R(rig.head, -tx * 0.6 + Math.sin(t * 0.7 + ph) * 0.04, Math.sin(t * 0.5 + ph) * 0.25 * (1 - k), 0);
  R(A[1], ax, 0, 0); R(F[1], fx);
  R(A[0], bounce * 0.05, 0, 0); R(F[0], -bounce * 0.04);
}

// ---------- the carousel lancer ----------
// rig: body, mneck[2], mhead, legs[4] (FL FR BL BR), shins[4], tail[3]; the rider: torso, head, arms, forearms, hands, weapon
function carouselLancer(def, o = {}) {
  const paint = col(o.mount, 0x2a2a2a), saddle = col(o.saddle, GOLD), pole = col(o.pole, GOLD), coat = col(o.cloth, RED);
  const rnd = rng(hashStr((def.id || 'lancer') + ':lancer'));
  const grain = 0x9a7a50, gilt = 0xd8b04a, mould = 0x6a7a3a;
  const chip = (x, y, z) => { const n = noise3(x * 14, y * 14, z * 14); return n > 0.7 ? rgb(grain) : n < 0.2 ? rgb(mix(paint, mould, 0.6)) : null; };
  const wood = (q, c0 = paint) => q.color(c0).bump(0.0008, 40, 'noise').tint(0.12, 6).pbr(0.3, 0.02);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const BO = [0, 0.76, 0], body = N('body', 'root', BO, { rig: 'body', detail: 0.5, minRes: 16 }), bp = body.prims;
  // the barrel reared a little, front high; chipped to bare grain, mould in the cracks, worm-holes
  bp.push(wood(S.ellipsoid(0.15, 0.16, 0.36).rot(-12, 0, 0).at(0, 0.78, 0.0)));
  bp.push(wood(S.ellipsoid(0.15, 0.17, 0.16).at(0, 0.86, 0.24).blend(0.06)));
  bp.push(wood(S.ellipsoid(0.16, 0.17, 0.18).at(0, 0.74, -0.24).blend(0.06)));
  const surf = surfaceOf(bp.slice(0, 3));
  for (let i = 0; i < 16; i++) { const [q] = surf([0, 0.78, 0], rdir(rnd, [1, 1, 1.6])); bp.push(S.sphere(0.014 + rnd() * 0.022).at(...q).color(i % 3 ? grain : mould).pbr(0.85).paint(0.004, -0.002)); }
  for (let i = 0; i < 10; i++) { const [q] = surf([0, 0.78, 0], rdir(rnd, [1, 1, 1.6])); bp.push(S.sphere(0.006).at(...q).color(0x1a1008).cut(0.002)); }
  // the painted barding: red with gold scallops and a diamond of purple
  bp.push(S.ellipsoid(0.165, 0.09, 0.36).rot(-12, 0, 0).at(0, 0.73, 0.0).color(coat).pbr(0.4).paint(0.004, 0.004));
  for (let i = 0; i < 12; i++) { const z = -0.3 + i * 0.055; for (const sx of [1, -1]) bp.push(S.sphere(0.022).at(sx * 0.15, 0.66 + z * 0.2, z).color(gilt).pbr(0.3, 0.8).paint(0.004, 0.003)); }
  for (const sx of [1, -1]) bp.push(S.box(0.02, 0.06, 0.06, 0.005).rot(45, 0, 0).at(sx * 0.155, 0.76, 0.02).color(PURP).paint(0.004, 0.004));
  // the saddle, gold and red; the stirrup leathers
  bp.push(S.ellipsoid(0.18, 0.1, 0.16).at(0, 0.92, -0.03).color(saddle).pbr(0.35, 0.6).paint(0.004, 0.012));
  body.hard.push(H.lathe([[0.001, 0.0], [0.11, 0.0], [0.12, 0.02], [0.1, 0.035], [0.001, 0.03]], 18).scale(0.85, 1, 1.15).at(0, 0.94, -0.04).color(coat).pbr(0.45));
  body.hard.push(H.torus(0.04, 0.012, 10, 5, Math.PI).rot(90, 0, 0).at(0, 0.97, 0.08).color(gilt).pbr(0.3, 0.85));
  // the brass barley-sugar pole, snapped off jagged above the saddle; a stump below the belly
  const twist = (x, y, z) => (Math.sin(Math.atan2(z - 0.02, x) * 2 + y * 55) > 0 ? rgb(pole) : rgb(tone(pole, 0, 0, -0.18)));
  body.hard.push(H.cyl(0.022, 0.022, 0.72, 12).at(0, 1.03, 0.02).color(pole).pbr(0.25, 0.9).shade(twist));
  for (let k = 0; k < 5; k++) body.hard.push(H.cone(0.008, 0.03 + (k % 2) * 0.03, 4).rot(0, 0, (k - 2) * 12).at(Math.sin(k * 1.3) * 0.013, 1.4 + (k % 2) * 0.012, 0.02 + Math.cos(k * 1.3) * 0.013).color(pole).pbr(0.3, 0.85).shade(rusty(pole, 0.45, 60)));
  body.hard.push(H.cone(0.022, 0.05, 7).rot(180, 0, 0).at(0, 0.65, 0.02).color(pole).pbr(0.25, 0.9));
  // the neck, arched and straining; the gilt mane flying; the head with flaring nostrils and a rolling glass eye
  const NK = [[0, 0.88, 0.3], [0, 1.08, 0.4], [0, 1.24, 0.43]];
  const necks = addChain(N, 'mneck', 'body', NK, [0.1, 0.075, 0.06], (q) => wood(q), { rig: 'mneck', detail: 0.6, cap: false });
  for (let i = 0; i < 9; i++) { const t = i / 8, q = lerp3(add3(NK[0], [0, 0.08, -0.05]), add3(NK[2], [0, 0.07, -0.04]), t); necks[t < 0.5 ? 0 : 1].hard.push(H.tube([q, add3(q, [0.05 * (i % 2 ? 1 : -1), 0.03, -0.06]), add3(q, [0.07 * (i % 2 ? 1 : -1), -0.02, -0.12]), add3(q, [0.05 * (i % 2 ? 1 : -1), -0.05, -0.14])], [0.022, 0.016, 0.01, 0.003], 10, 6).color(gilt).pbr(0.3, 0.85).shade(rusty(gilt, 0.6, 40))); }
  const head = N('mhead', 'mneck1', NK[2], { rig: 'mhead', detail: 0.85, minRes: 20 }), hp = head.prims;
  hp.push(wood(S.ellipsoid(0.06, 0.07, 0.08).at(0, 1.27, 0.47)));
  hp.push(wood(bone([0, 1.25, 0.49], [0, 1.12, 0.64], 0.05, 0.042).blend(0.03)));
  hp.push(wood(S.ellipsoid(0.045, 0.042, 0.046).at(0, 1.11, 0.66).blend(0.02)));
  for (const sx of [1, -1]) {
    hp.push(S.sphere(0.017).at(sx * 0.027, 1.12, 0.695).color(0x8a1a1a).cut(0.005));
    hp.push(wood(S.sphere(0.02).at(sx * 0.032, 1.125, 0.685).blend(0.008)));
    head.hard.push(eyeAt([sx * 0.048, 1.24, 0.52], [sx * 1, 0.1, 0.4], 0.015, { iris: 0xc83a2a, white: 0xf0e8c0, pupilR: 0.2 }, 12));
    head.hard.push(H.cone(0.02, 0.07, 8).rot(-30, 0, sx * -12).at(sx * 0.03, 1.36, 0.43).color(paint).pbr(0.35));
  }
  hp.push(S.ellipsoid(0.03, 0.01, 0.034).at(0, 1.085, 0.67).color(0x6a1a1a).cut(0.005));
  for (let i = 0; i < 4; i++) head.hard.push(slab(0.008, 0.012, 0.008).at((i - 1.5) * 0.012, 1.09, 0.7).color(BONE).pbr(0.4).lod(0));
  hp.push(S.torus(0.05, 0.007).rot(0, 90, 0).at(0, 1.16, 0.6).color(coat).paint(0.002, 0.004));
  head.hard.push(H.sphere(0.012, 7).at(0.055, 1.18, 0.58).color(gilt).pbr(0.3, 0.9).lod(1), H.sphere(0.012, 7).at(-0.055, 1.18, 0.58).color(gilt).pbr(0.3, 0.9).lod(1));
  head.hard.push(H.tube([[0, 1.35, 0.44], [0, 1.4, 0.4], [0, 1.46, 0.3]], [0.024, 0.03, 0.004], 10, 7).color(RED).pbr(0.85).shade((x, y) => (y > 1.42 ? rgb(CREAM) : null)));
  // legs: rearing, the forelegs pawing high, the hind legs planted; gilt hooves, one cracked
  const LEGS = [
    ['FL', 1, [[0.08, 0.76, 0.28], [0.1, 0.66, 0.46], [0.09, 0.48, 0.46], [0.09, 0.42, 0.52]]],
    ['FR', -1, [[0.08, 0.76, 0.28], [0.09, 0.6, 0.44], [0.09, 0.42, 0.42], [0.09, 0.36, 0.48]]],
    ['BL', 1, [[0.09, 0.72, -0.28], [0.1, 0.48, -0.2], [0.09, 0.26, -0.36], [0.09, 0.0, -0.3]]],
    ['BR', -1, [[0.09, 0.72, -0.28], [0.1, 0.48, -0.24], [0.09, 0.24, -0.4], [0.09, 0.0, -0.36]]],
  ];
  for (const [nm, sx, pts] of LEGS) {
    const X = sideX(sx), [J, K, A, F] = pts.map(X);
    const up = N(`leg${nm}`, 'body', J, { rig: 'legs', detail: 0.55, minRes: 16 }), lo = N(`shin${nm}`, `leg${nm}`, K, { rig: 'shins', detail: 0.55, minRes: 16 });
    up.prims.push(wood(S.capsule(J, K, 0.062, 0.036)), wood(S.ellipsoid(0.062, 0.1, 0.07).at(...lerp3(J, K, 0.3)).blend(0.03)), wood(S.sphere(0.036).at(...K).blend(0.01)));
    lo.prims.push(wood(S.sphere(0.034).at(...K)), wood(S.capsule(K, A, 0.03, 0.022).blend(0.01)), wood(S.sphere(0.027).at(...A).blend(0.008)), wood(S.capsule(A, F, 0.022, 0.02).blend(0.008)));
    lo.hard.push(orient(H.cyl(0.026, 0.032, 0.04, 10), F, norm3(sub3(F, A))).color(gilt).pbr(0.3, 0.9).shade(rusty(gilt, 0.55, 50)));
    up.hard.push(rod(J, K, 0.05, 0.034, 6).color(paint).pbr(0.35).far());
    lo.hard.push(rod(K, A, 0.03, 0.022, 5).color(paint).pbr(0.35).far(), rod(A, F, 0.022, 0.02, 5).color(paint).pbr(0.35).far());
    lo.hard.push(orient(H.torus(0.028, 0.006, 10, 4).rot(90, 0, 0), lerp3(A, F, 0.6), norm3(sub3(F, A))).color(gilt).pbr(0.3, 0.9).lod(1));
  }
  const TP = [[0, 0.84, -0.36], [0, 0.82, -0.48], [0, 0.66, -0.56], [0, 0.48, -0.56]];
  const tail = addChain(N, 'tail', 'body', TP, [0.04, 0.05, 0.045, 0.02], (q) => wood(q, gilt).pbr(0.3, 0.8), { rig: 'tail', detail: 0.5 });
  for (let k = 0; k < 4; k++) tail[1].hard.push(H.tube([add3(TP[1], [(k - 1.5) * 0.02, 0, 0]), add3(TP[2], [(k - 1.5) * 0.035, 0.02, -0.03]), add3(TP[3], [(k - 1.5) * 0.04, -0.02, -0.02])], [0.012, 0.01, 0.003], 10, 5).color(paint).pbr(0.35).lod(1));
  // the rider: a bloated plague-knight hunched in the saddle, rust-eaten breastplate over a rotting red surcoat, a dented
  // kettle helm with a horn through it, a striped lance couched under the right arm
  const seat = [0, 0.95, -0.04], f = 0.92;
  const RD = plagueRider(N, 'body', seat, f, { kind: 'lancer', skin: SKINS.mauve, cloth: mix(coat, RUSTRED, 0.5), trousers: 0x2a2030, spread: 0.19, legDrop: 0.3 }, rnd);
  const { X, sk: rsk, clC, H0 } = RD;
  const kk = H0.s;
  H0.hd.hard.push(H.lathe([[0.001, 0.07 * kk], [0.03 * kk, 0.068 * kk], [0.056 * kk, 0.05 * kk], [0.064 * kk, 0.01 * kk], [0.1 * kk, -0.01 * kk], [0.1 * kk, -0.018 * kk], [0.062 * kk, -0.004 * kk], [0.001, 0.0]], 20).rot(-10, 0, 0).at(...H0.L(0, 0.03, -0.012)).color(0x5a544a).pbr(0.45, 0.6).shade(rusty(0x5a544a, 0.38, 50)));
  H0.hd.hard.push(H.tube([H0.L(-0.01, 0.1, -0.02), H0.L(-0.02, 0.14, -0.06), H0.L(-0.02, 0.12, -0.12)], [0.012 * kk, 0.016 * kk, 0.003 * kk], 10, 7).color(RUSTRED).pbr(0.9).shade((x, y, z) => (noise3(x * 60, y * 60, z * 60) > 0.55 ? rgb(0x4a3a2a) : null)));
  headHorns(H0, 1, 1.1);
  const ldir = norm3([-0.06, 0.06, 1]);
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', Sp = X([sx * 0.155, 0.34, 0]);
    const El = X(sx > 0 ? [0.21, 0.2, 0.05] : [-0.22, 0.22, -0.04]), Wr = X(sx > 0 ? [0.13, 0.17, 0.22] : [-0.17, 0.2, 0.13]);
    const g = sx > 0 ? X([0.1, 0.16, 0.27]) : X([-0.15, 0.2, 0.18]);
    const A = humanArm(N, nm, 'r_torso', Sp, El, Wr, { sk: rsk, upC: clC, foC: rsk, r: [0.034 * f, 0.026 * f, 0.02 * f], handR: 0.026 * f, axis: sx > 0 ? [1, 0, 0] : ldir, g });
    gnarlArm(A, rnd, rsk, 0.025 * f);
    tatters(A.up, rnd, lerp3(Sp, El, 0.85), 0.03 * f, 0.03 * f, 4, 0.08 * f, coat);
    if (sx < 0) {
      const w = N('weapon', 'foreR', g, { rig: 'weapon', detail: 1 }), a0 = add3(g, mul3(ldir, -0.3 * f)), tip = add3(g, mul3(ldir, 1.25 * f));
      w.hard.push(orient(H.cyl(0.012 * f, 0.026 * f, len3(sub3(tip, a0)), 12).at(0, len3(sub3(tip, a0)) / 2, 0), a0, ldir).color(RUSTRED).pbr(0.6).shade((x, y, z) => (noise3(x * 40, y * 40, z * 40) > 0.62 ? rgb(0x3a2a1a) : Math.sin(Math.atan2(z, x) + y * 40) > 0 ? rgb(RUSTRED) : rgb(mix(IVORY, 0x8a7a4a, 0.3)))));
      w.hard.push(orient(H.cone(0.07 * f, 0.12 * f, 14, true), add3(g, mul3(ldir, 0.08 * f)), ldir).color(0x5a544a).pbr(0.45, 0.6).shade(rusty(0x5a544a, 0.38, 40)));
      w.hard.push(orient(H.cone(0.02 * f, 0.14 * f, 8), add3(tip, mul3(ldir, 0.06 * f)), ldir).color(0x7a7062).pbr(0.4, 0.6).shade(rusty(0x7a7062, 0.4, 60)));
      const pq = add3(tip, mul3(ldir, -0.12 * f));
      w.hard.push(H.sheet(0.2 * f, 0.08 * f, 6, 2, (u, v) => [0, (u > 0.6 && v < 0.5 ? 0.015 : 0), Math.sin(u * 5) * 0.015]).rot(0, 90, 0).at(pq[0] - 0.01, pq[1] - 0.05 * f, pq[2] - 0.1 * f).color(PURP).pbr(0.9).shade((x, y, z) => (noise3(x * 40, y * 40, z * 40) > 0.58 ? rgb(0x3a3a1a) : Math.sin(z * 80) > 0.3 ? rgb(MUSTARD) : null)));
    }
  }
  hunch(N, { torso: 'r_torso', pivot: X([0, 0.08, 0]), deg: 26, y0: seat[1] + 0.1 * f, y1: seat[1] + 0.36 * f, head: 0.75 });
  return { kind: 'troupeB.lancer', attack: 'thrust', mounted: true, nodes: finish(N.nodes) };
}

// ---------- the gulper-fish rider ----------
// rig: body (the fish), mhead (the upper head), mjaw (the vast underslung jaw), lure (the glowing angler on its stalk),
//      legs[2] / shins[2] (the stubby fin-legs), tail[3]; the rider on the stock keys
function fishRider(def, o = {}) {
  const fishC = col(o.fish, 0x3a5a5a), belly = col(o.belly, 0xa8b8a0), lureC = col(o.lure, 0xb8e04a), coat = col(o.cloth, 0x3a6a5a);
  const rnd = rng(hashStr((def.id || 'fish') + ':fish'));
  const scales = (q, c0 = fishC) => q.color(c0).bump(0.004, 22, 'scales').tint(0.3, 5).pbr(0.25);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const BO = [0, 0.5, 0], body = N('body', 'root', BO, { rig: 'body', detail: 0.36, minRes: 14 }), bp = body.prims;
  bp.push(scales(S.ellipsoid(0.3, 0.3, 0.42).at(0, 0.52, -0.02)));
  bp.push(scales(S.ellipsoid(0.2, 0.18, 0.2).at(0, 0.56, -0.38).blend(0.1)));
  bp.push(S.ellipsoid(0.26, 0.2, 0.36).at(0, 0.36, 0.02).color(belly).tint(0.2, 6).pbr(0.3).paint(0.04));
  for (let i = 0; i < 12; i++) { const [q, n] = surfaceOf(bp.slice(0, 2))([0, 0.52, -0.05], rdir(rnd, [1, 1, 1.2])); if (i % 2) boil(body, q, n, 0.018); else sore(body, q, 0.02); }
  for (const sx of [1, -1]) {
    for (let k = 0; k < 3; k++) bp.push(S.capsule([sx * 0.27, 0.62 - k * 0.04, 0.18 - k * 0.04], [sx * 0.27, 0.42 - k * 0.04, 0.2 - k * 0.04], 0.008).color(0x6a2a2a).cut(0.004));
    body.hard.push(H.sheet(0.14, 0.12, 4, 3, (u, v) => [0, 0, Math.sin(u * 6) * 0.01]).rot(0, sx * 90, 30).at(sx * 0.2, 0.75, -0.2).color(tone(fishC, 0.02, 0.1, 0.1)).pbr(0.3));
  }
  // the dorsal crest: ragged spines with torn webbing
  for (let i = 0; i < 6; i++) { const z = 0.05 - i * 0.07, p = [0, 0.8 - i * 0.01, z]; body.hard.push(spike(p, [0, 1, -0.4], 0.12 - i * 0.012, 0.01, 0xc8c0a0, [0, 0, 1], 0.2)); }
  body.hard.push(H.sheet(0.4, 0.1, 6, 2, (u, v) => [0, Math.sin(u * 20) * 0.01 * v, 0]).rot(0, 90, 0).at(0, 0.86, -0.12).color(tone(fishC, 0, 0.1, 0.12)).pbr(0.3).lod(1));
  // the saddle behind the gills; a goldfish bowl of water for the rider
  body.hard.push(H.lathe([[0.001, 0.0], [0.12, 0.0], [0.13, 0.025], [0.1, 0.04], [0.001, 0.035]], 18).scale(0.9, 1, 1.1).at(0, 0.8, -0.12).color(0x5a3a22).pbr(0.6));
  body.hard.push(H.torus(0.27, 0.012, 20, 4).scale(1, 1.15, 1.25).rot(90, 0, 0).rot(0, 0, 0).at(0, 0.56, -0.12).color(0x3a2418).pbr(0.7).lod(1));
  // the head: the upper skull and its bulging eyes; the stalk and its lure
  const head = N('mhead', 'body', [0, 0.6, 0.3], { rig: 'mhead', detail: 0.42, minRes: 14 }), hp = head.prims;
  hp.push(scales(S.ellipsoid(0.24, 0.16, 0.22).at(0, 0.64, 0.36)));
  for (const sx of [1, -1]) {
    hp.push(scales(S.sphere(0.065).at(sx * 0.17, 0.72, 0.4).blend(0.04)));
    head.hard.push(eyeAt([sx * 0.2, 0.73, 0.43], [sx * 0.8, 0.2, 0.6], 0.05, { iris: 0xd8c040, white: 0xb8c890, pupilR: 0.32 }, 14));
  }
  for (let i = 0; i < 9; i++) { const a = -1.1 + i * 0.275, q = [Math.sin(a) * 0.2, 0.54, 0.36 + Math.cos(a) * 0.2]; head.hard.push(spike(q, [Math.sin(a) * 0.2, -1, 0.2], 0.08 + (i % 2) * 0.04, 0.008, 0xe8e0c0, [0, 0, 1], 0.15)); }
  const LS = [[0, 0.78, 0.42], [0, 0.95, 0.5], [0, 0.98, 0.68], [0, 0.88, 0.78]];
  const lure = N('lure', 'mhead', LS[0], { rig: 'lure', detail: 1 });
  lure.hard.push(H.tube(LS, [0.012, 0.01, 0.007, 0.005], 18, 6).color(tone(fishC, 0, 0, 0.05)).pbr(0.3));
  lure.hard.push(H.sphere(0.04, 14).at(...add3(LS[3], [0, -0.03, 0])).color(lureC).glow(1.6).pbr(0.2));
  lure.hard.push(H.sphere(0.06, 10).at(...add3(LS[3], [0, -0.03, 0])).color(lureC).glow(0.4).pbr(0.9).lod(1));
  // the vast underslung jaw of needle teeth, hinged under the gills
  const jaw = N('mjaw', 'body', [0, 0.42, 0.12], { rig: 'mjaw', detail: 0.42, minRes: 14 }), jp = jaw.prims;
  jp.push(scales(S.ellipsoid(0.27, 0.1, 0.3).at(0, 0.4, 0.4)));
  jp.push(S.ellipsoid(0.2, 0.06, 0.24).at(0, 0.46, 0.42).color(0x6a2a2a).cut(0.02));
  jp.push(S.ellipsoid(0.24, 0.07, 0.26).at(0, 0.36, 0.4).color(belly).paint(0.02));
  for (let i = 0; i < 13; i++) { const a = -1.25 + i * 0.21, q = [Math.sin(a) * 0.24, 0.47, 0.4 + Math.cos(a) * 0.26]; jaw.hard.push(spike(q, [Math.sin(a) * 0.15, 1, 0.15], 0.1 + (i % 3) * 0.04, 0.009, 0xe8e0c0, [0, 0, 1], 0.12)); }
  jaw.hard.push(...drip([0.1, 0.36, 0.6], 0.1, SLIME, 0.008), ...drip([-0.14, 0.37, 0.55], 0.07, SLIME, 0.007));
  // the fin-legs: two stubby pectoral fins it hops on
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', J = [sx * 0.24, 0.4, 0.12], K = [sx * 0.32, 0.18, 0.18], F = [sx * 0.33, 0.0, 0.24];
    const up = N(`leg${nm}`, 'body', J, { rig: 'legs', detail: 0.6, minRes: 16 }), lo = N(`shin${nm}`, `leg${nm}`, K, { rig: 'shins', detail: 0.6, minRes: 16 });
    up.prims.push(scales(S.capsule(J, K, 0.07, 0.05)));
    lo.prims.push(scales(S.capsule(K, F, 0.05, 0.04)), scales(S.ellipsoid(0.1, 0.03, 0.12).at(F[0], 0.02, F[2] + 0.04).blend(0.02)));
    for (let k = 0; k < 4; k++) lo.hard.push(rod([F[0], 0.03, F[2]], [F[0] + sx * (k - 1.5) * 0.04, 0.01, F[2] + 0.12], 0.006, 0.003, 4).color(0xc8c0a0).pbr(0.4).lod(1));
  }
  // the tail: a ragged fan
  const TP = [[0, 0.55, -0.52], [0, 0.56, -0.68], [0, 0.6, -0.82]];
  const tail = addChain(N, 'tail', 'body', TP, [0.1, 0.07, 0.04], (q) => scales(q), { rig: 'tail', detail: 0.5 });
  tail[1].hard.push(H.sheet(0.34, 0.3, 4, 4, (u, v) => [0, 0, (u - 0.5) ** 2 * -0.1 + Math.sin(v * 9) * 0.008]).rot(0, 90, 0).at(0, 0.6, -0.95).color(tone(fishC, 0, 0.1, 0.12)).pbr(0.3).shade((x, y, z) => (noise3(x * 30, y * 30, z * 30) > 0.62 ? rgb(0x2a1a14) : null)));
  // the rider: a drowned, gill-slit mariner-daemon hunched over the gills in a rotted oilskin and a hooded cowl, a horn
  // through it, a rusty boathook raised to strike
  const seat = [0, 0.84, -0.13], f = 0.9;
  const RD = plagueRider(N, 'body', seat, f, { kind: 'mariner', skin: SKINS.olive, cloth: mix(coat, 0x2a4a4a, 0.4), trousers: 0x3a3a2a, spread: 0.3, legDrop: 0.24, eyes: 'odd', mouth: 'gape', nose: 'rot', eyeCol: 0x9ad8c8 }, rnd);
  const { X, sk: rsk, clC, H0 } = RD;
  jesterHood(H0, mix(coat, 0x2a4a4a, 0.3), MUSTARD, 1);
  headHorns(H0, -1, 1.0);
  for (const sx of [1, -1]) for (let g = 0; g < 3; g++) H0.hd.prims.push(S.capsule(H0.L(sx * 0.045, -0.06 - g * 0.012, 0.0), H0.L(sx * 0.05, -0.064 - g * 0.012, 0.025), 0.0025 * H0.s).color(0x5a1a1a).cut(0.0015 * H0.s));
  const sdir = norm3([0.0, -0.4, 1]);
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', Sp = X([sx * 0.155, 0.34, 0]);
    const El = X(sx > 0 ? [0.21, 0.2, 0.04] : [-0.25, 0.42, 0.0]), Wr = X(sx > 0 ? [0.13, 0.12, 0.15] : [-0.2, 0.52, 0.13]);
    const g = sx > 0 ? X([0.1, 0.08, 0.19]) : X([-0.19, 0.55, 0.17]);
    const A = humanArm(N, nm, 'r_torso', Sp, El, Wr, { sk: rsk, upC: clC, foC: rsk, r: [0.03 * f, 0.022 * f, 0.018 * f], handR: 0.026 * f, axis: sx > 0 ? [1, 0, 0] : sdir, g });
    gnarlArm(A, rnd, rsk, 0.022 * f);
    tatters(A.up, rnd, lerp3(Sp, El, 0.85), 0.03 * f, 0.03 * f, 4, 0.09 * f, coat);
    if (sx < 0) {
      const w = N('weapon', 'foreR', g, { rig: 'weapon', detail: 1 }), a0 = add3(g, mul3(sdir, -0.5 * f)), tip = add3(g, mul3(sdir, 0.85 * f));
      w.hard.push(rod(a0, tip, 0.011 * f, 0.011 * f, 7).color(0x5a4a30).pbr(0.75).shade((x, y, z) => (noise3(x * 50, y * 50, z * 50) > 0.6 ? rgb(0x2a3a1a) : null)));
      w.hard.push(orient(H.cone(0.018 * f, 0.13 * f, 8), add3(tip, mul3(sdir, 0.06 * f)), sdir).color(0x7a7062).pbr(0.4, 0.6).shade(rusty(0x7a7062, 0.35, 60)));
      w.hard.push(H.tube([tip, add3(tip, [0, 0.05 * f, -0.02 * f]), add3(tip, [0, 0.07 * f, -0.07 * f]), add3(tip, [0, 0.04 * f, -0.09 * f])], [0.008 * f, 0.007 * f, 0.005 * f, 0.002 * f], 12, 5).color(0x7a7062).pbr(0.4, 0.6).shade(rusty(0x7a7062, 0.35, 60)));
      w.hard.push(...chain(add3(g, mul3(sdir, -0.3 * f)), add3(g, [0.02 * f, -0.2 * f, -0.12 * f]), 0.006 * f, 0x5a544a));
    }
  }
  hunch(N, { torso: 'r_torso', pivot: X([0, 0.08, 0]), deg: 34, y0: seat[1] + 0.1 * f, y1: seat[1] + 0.36 * f, head: 0.8 });
  return { kind: 'troupeB.fish', attack: 'thrust', mounted: true, nodes: finish(N.nodes) };
}

// ---------- the pox-elephant howdah ----------
// rig: body, mhead, trunk[4], ears[2], legs[4] (FL FR BL BR), shins[4], tail[2], imps[2] (the howdah crew), flag (the
//      pennant an imp waves), drum (the drumstick arm)
function poxElephant(def, o = {}) {
  const hide = mix(mix(col(o.hide, 0x7a7a6a), 0x9a7a86, 0.45), 0x6a6650, 0.3), howdahC = col(o.howdah, RED), tassel = col(o.tassels, GOLD), soreC = col(o.sores, 0xa86a72);
  const rnd = rng(hashStr((def.id || 'elephant') + ':elephant'));
  const sk = (q) => q.color(hide).bump(0.006, 10, 'rock').tint(0.18, 3).pbr(0.85);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const BO = [0, 1.2, 0], body = N('body', 'root', BO, { rig: 'body', detail: 0.155, minRes: 10 }), bp = body.prims;
  bp.push(sk(S.ellipsoid(0.55, 0.55, 0.85).at(0, 1.25, -0.05)));
  bp.push(sk(S.ellipsoid(0.5, 0.48, 0.42).at(0, 1.35, 0.45).blend(0.15)));
  bp.push(sk(S.ellipsoid(0.48, 0.44, 0.4).at(0, 1.2, -0.6).blend(0.15)));
  bp.push(sk(S.ellipsoid(0.42, 0.25, 0.6).at(0, 0.88, 0.0).blend(0.15)));
  // sagging folds, blisters and sores, a raw patch
  for (let i = 0; i < 6; i++) bp.push(S.torus(0.56 - Math.abs(i - 2.5) * 0.04, 0.015).rot(90, 0, 0).at(0, 1.18, -0.5 + i * 0.18).color(tone(hide, 0, 0, -0.1)).paint(0.012, -0.008));
  const surf = surfaceOf(bp.slice(0, 4));
  for (let i = 0; i < 26; i++) { const [q, n] = surf([0, 1.2, 0], rdir(rnd, [1, 0.8, 1.3])); if (i % 3 === 0) sore(body, q, 0.075 + rnd() * 0.03, { ...BOILS, raw: soreC }); else boil(body, q, n, 0.065 + rnd() * 0.045); }
  lumps(body, rnd, [0, 1.2, 0], 10, 0.09, sk, [1, 0.8, 1.3], [0, 0, 0], bp.slice(0, 4));
  blotches(body, rnd, [0, 1.2, 0], 16, 0.11, [1, 0.8, 1.3], bp.slice(0, 4));
  splitBelly(body, [0.18, 0.78, 0.4], 0.14, rnd);
  // the striped circus blanket, red and gold, a fringe; the howdah platform on it
  const blanket = (u, v) => { const a = (u - 0.5) * 2.1; return [Math.sin(a) * 0.6 - (u - 0.5) * 1.3, 0, Math.cos(a) * 0.6 - 0.6]; };
  body.hard.push(H.sheet(1.3, 0.9, 16, 6, blanket).rot(-90, 0, 0).at(0, 1.79, 0.0).color(howdahC).pbr(0.85).shade((x, y, z) => (Math.sin(y * 26) > 0.3 ? rgb(tassel) : noise3(x * 12, y * 12, z * 12) > 0.66 ? rgb(0x5a5a2a) : null)));
  for (const sx of [1, -1]) for (let i = 0; i < 9; i++) body.hard.push(H.cone(0.02, 0.07, 5).rot(180, 0, 0).at(sx * 0.6, 1.17, -0.4 + i * 0.1).color(tassel).pbr(0.8).lod(1));
  // the howdah: a little gilded bandstand, twisted posts, a scalloped striped canopy
  const HY = 1.82, HW = 0.36;
  body.hard.push(bx(HW * 2 + 0.08, 0.06, HW * 2 + 0.08, 0.01).at(0, HY, 0).color(0x8a5a2a).pbr(0.6));
  for (const sx of [1, -1]) for (const sz of [1, -1]) body.hard.push(H.cyl(0.025, 0.025, 0.52, 8).at(sx * HW, HY + 0.29, sz * HW).color(GOLD).pbr(0.3, 0.85).shade(stripes(GOLD, howdahC, 1, 50)));
  for (const sz of [1, -1]) body.hard.push(bx(HW * 2, 0.14, 0.02, 0.005).at(0, HY + 0.1, sz * HW).color(howdahC).pbr(0.5).shade(flaking(howdahC)), bx(0.02, 0.14, HW * 2, 0.005).at(sz * HW, HY + 0.1, 0).color(howdahC).pbr(0.5).shade(flaking(howdahC)));
  body.hard.push(...stripedLathe([[0.001, HY + 0.82], [0.2, HY + 0.7], [0.45, HY + 0.55], [0.52, HY + 0.52]], 12, howdahC, CREAM, 2, grimeShade()));
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; body.hard.push(H.sphere(0.05, 8).scale(1, 0.6, 0.3).rot(0, a / DEG, 0).at(Math.sin(a) * 0.51, HY + 0.49, Math.cos(a) * 0.51).color(i % 2 ? tassel : howdahC).pbr(0.8).lod(1)); }
  body.hard.push(H.sphere(0.04, 10).at(0, HY + 0.86, 0).color(GOLD).pbr(0.3, 0.9));
  // the crew: one imp at a drum, one waving a pennant
  const i0 = impNode(N, 'imp0', 'body', [0.14, HY + 0.17, -0.1], 0.12, rnd, { hat: 'cone', arms: ['fwd', 'up'], eyes: 1, yaw: 20, detail: 0.5 }, 'imps');
  const i1 = impNode(N, 'imp1', 'body', [-0.14, HY + 0.17, 0.12], 0.12, rnd, { hat: 'jester', arms: ['up', 'down'], eyes: 2, yaw: -20, detail: 0.5 }, 'imps');
  body.hard.push(H.cyl(0.09, 0.09, 0.1, 14).at(0.14, HY + 0.1, 0.12).color(howdahC).pbr(0.6).shade(stripes(howdahC, CREAM, 6)));
  const fh = i1.hands[0], fl = N('flag', 'imp1', fh, { rig: 'flag', detail: 1 });
  fl.hard.push(rod(add3(fh, [0, -0.1, 0]), add3(fh, [0, 0.4, 0]), 0.008, 0.006, 5).color(GOLD).pbr(0.3, 0.85));
  fl.hard.push(H.sheet(0.24, 0.12, 6, 2, (u, v) => [0, 0, Math.sin(u * 5) * 0.03]).rot(0, 90, 0).at(fh[0], fh[1] + 0.32, fh[2] - 0.12).color(YEL).pbr(0.8).shade((x, y, z) => (Math.sin(z * 50) > 0 ? rgb(PURP) : null)));
  // the head and its tasselled head-dress; one tusk whole, the other broken and capped in brass
  const head = N('mhead', 'body', [0, 1.5, 0.75], { rig: 'mhead', detail: 0.27, minRes: 12 }), hp = head.prims;
  hp.push(sk(S.ellipsoid(0.3, 0.34, 0.3).at(0, 1.55, 0.85)));
  hp.push(sk(S.ellipsoid(0.2, 0.22, 0.2).at(0, 1.36, 1.0).blend(0.1)));
  for (let i = 0; i < 6; i++) { const [q, n] = surfaceOf(hp.slice(0, 2))([0, 1.5, 0.9], rdir(rnd, [1, 1, 0.6], [0, 0.3, 0.5])); boil(head, q, n, 0.04 + rnd() * 0.03); }
  for (const sx of [1, -1]) {
    hp.push(S.sphere(0.03).at(sx * 0.2, 1.55, 1.02).color(0x1a1410).cut(0.01));
    head.hard.push(eyeAt([sx * 0.2, 1.55, 1.0], [sx, 0.1, 0.6], 0.022, { iris: 0xc8b040, white: 0xc8c088, pupilR: 0.3 }, 10));
    const tb = [sx * 0.14, 1.28, 1.08];
    if (sx > 0) head.hard.push(H.tube([tb, add3(tb, [0.04, -0.15, 0.15]), add3(tb, [0.02, -0.15, 0.35]), add3(tb, [-0.03, 0.0, 0.48])], [0.045, 0.04, 0.03, 0.008], 16, 8).color(BONE).pbr(0.45));
    else { head.hard.push(H.tube([tb, add3(tb, [-0.03, -0.12, 0.13])], [0.045, 0.042], 6, 8).color(BONE).pbr(0.45), H.cyl(0.05, 0.05, 0.06, 12).rot(-40, 0, 0).at(...add3(tb, [-0.035, -0.135, 0.15])).color(BRASS).pbr(0.3, 0.85)); }
  }
  head.hard.push(H.sheet(0.4, 0.3, 6, 4, (u, v) => [0, 0, -Math.sin(u * Math.PI) * 0.08]).rot(-15, 0, 0).at(0, 1.66, 1.06).color(howdahC).pbr(0.8).shade((x, y) => (Math.abs(y + 0.0) < 0.04 ? rgb(tassel) : null)));
  for (let i = 0; i < 7; i++) head.hard.push(H.cone(0.022, 0.08, 5).rot(180, 0, 0).at(-0.18 + i * 0.06, 1.48, 1.12).color(tassel).pbr(0.8).lod(1));
  head.hard.push(H.sphere(0.06, 10).at(0, 1.86, 0.92).color(tassel).pbr(0.4, 0.7), H.cone(0.04, 0.2, 8).at(0, 1.98, 0.92).color(RED).pbr(0.8).shade((x, y) => (y > 0.03 ? rgb(CREAM) : null)));
  // the ears: great tattered flaps, mottled pink inside, torn
  for (const sx of [1, -1]) {
    const ep = [sx * 0.24, 1.62, 0.8], ear = N(`ear${sx > 0 ? 'L' : 'R'}`, 'mhead', ep, { rig: 'ears', detail: 0.3, minRes: 12 });
    const ec = [sx * 0.42, 1.48, 0.72];
    ear.prims.push(sk(S.ellipsoid(0.035, 0.3, 0.24).rot(0, sx * -25, sx * 12).at(...ec)));
    ear.prims.push(S.ellipsoid(0.03, 0.24, 0.19).rot(0, sx * -25, sx * 12).at(...add3(ec, [sx * -0.02, 0.02, 0.03])).color(0xa87a78).tint(0.3, 8).paint(0.01));
    ear.prims.push(S.sphere(0.07).at(...add3(ec, [sx * 0.0, -0.26, -0.1])).color(hide).cut(0.02));
    sore(ear, add3(ec, [sx * 0.03, 0.05, -0.05]), 0.03, { ...BOILS, raw: soreC });
  }
  // the trunk: four segments, mottled, its tip curled
  const TK = [[0, 1.34, 1.05], [0, 1.12, 1.16], [0, 0.86, 1.18], [0, 0.62, 1.14], [0, 0.45, 1.2]];
  addChain(N, 'trunk', 'mhead', TK, [0.12, 0.1, 0.08, 0.065, 0.05], sk, { rig: 'trunk', detail: 0.45, deco: (n, a, b, ra) => { for (let k = 0; k < 3; k++) n.prims.push(S.torus(ra * 0.95, ra * 0.08).rot(90, 0, 0).at(...lerp3(a, b, 0.2 + k * 0.3)).color(tone(hide, 0, 0, -0.12)).paint(0.008, -0.004)); } });
  // the legs: columns with folds, ankle-chains with bells, toenails cracked
  const LEGS = [['FL', 1, [0.3, 1.0, 0.45], [0.32, 0.55, 0.5], [0.32, 0.0, 0.5]], ['FR', -1, [0.3, 1.0, 0.45], [0.32, 0.55, 0.45], [0.32, 0.0, 0.42]],
    ['BL', 1, [0.3, 1.0, -0.55], [0.32, 0.55, -0.58], [0.32, 0.0, -0.6]], ['BR', -1, [0.3, 1.0, -0.55], [0.32, 0.55, -0.55], [0.32, 0.0, -0.5]]];
  for (const [nm, sx, a, b, c] of LEGS) {
    const [J, K, F] = [a, b, c].map((p) => [p[0] * sx, p[1], p[2]]);
    const up = N(`leg${nm}`, 'body', J, { rig: 'legs', detail: 0.2, minRes: 10 }), lo = N(`shin${nm}`, `leg${nm}`, K, { rig: 'shins', detail: 0.2, minRes: 10 });
    up.prims.push(sk(S.capsule(J, K, 0.22, 0.17)));
    lo.prims.push(sk(S.capsule(K, add3(F, [0, 0.1, 0]), 0.17, 0.17)), sk(S.cyl(0.18, 0.12, 0.02).at(F[0], 0.06, F[2]).blend(0.04)));
    for (let k = 0; k < 3; k++) lo.prims.push(S.sphere(0.035).at(F[0] + (k - 1) * 0.08, 0.05, F[2] + 0.15).color(0xd8c8a0).pbr(0.4).blend(0.01));
    lo.hard.push(H.torus(0.19, 0.012, 16, 4).rot(90, 0, 0).at(F[0], 0.2, F[2]).color(IRON).pbr(0.5, 0.6).lod(1));
    for (let k = 0; k < 3; k++) { const an = k * 2.1; lo.hard.push(...bell([F[0] + Math.sin(an) * 0.2, 0.19, F[2] + Math.cos(an) * 0.2], 0.025, BRASS, false).map((h) => h.lod(1))); }
  }
  const TL = [[0, 1.3, -1.0], [0, 1.05, -1.1], [0, 0.8, -1.08]];
  const tl = addChain(N, 'tail', 'body', TL, [0.04, 0.025, 0.02], sk, { rig: 'tail', detail: 0.5 });
  tl[1].hard.push(H.cone(0.035, 0.12, 6).rot(180, 0, 0).at(0, 0.74, -1.08).color(0x2a2420).pbr(0.9));
  flyCloud(N, 'body', [0, 1.3, -0.2], 0.8, 14, rnd, 0.016, 0.6);
  return { kind: 'troupeB.elephant', attack: 'slam', mounted: true, nodes: finish(N.nodes) };
}

// =====================================================================================
//  animation: fliers
// =====================================================================================
/** the balloon imp: it bobs and turns under its balloons, legs kicking; it flings bile from the pail; dying, the
 *  balloons pop one by one and it drops */
function balloonImpAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk;
  const core = rig.core, k = c.moving ? 1 : 0;
  (rig.balloons || []).forEach((b, i) => {
    R(b, Math.sin(t * 1.3 + i * 1.7 + ph) * 0.08 - k * 0.12, Math.sin(t * 0.7 + i) * 0.1, Math.cos(t * 1.1 + i * 2.3 + ph) * 0.08);
    show(b, !(c.dead > 0.1 + i * 0.08));
  });
  (rig.legs || []).forEach((l, i) => R(l, Math.sin(t * 7 + i * Math.PI + ph) * 0.5, 0, (i ? -1 : 1) * Math.abs(Math.sin(t * 3.5 + i)) * 0.2));
  let pail = Math.sin(t * 2 + ph) * 0.1, lean = k * 0.15;
  if (a >= 0) { pail = keys(a, [[0, 0], [0.35, 0.6], [0.55, -1.4], [0.8, -1.2], [1, 0]]); lean = keys(a, [[0, 0], [0.55, 0.25], [1, 0]]); }
  const pl = one(rig.pail); if (pl) R(pl, pail, 0, 0);
  const sp = one(rig.splash); if (sp) { const on = a > 0.5 && a < 0.95, e = clamp((a - 0.5) / 0.4); show(sp, on, 0.5 + e * 1.6); P(sp, 0, -e * 0.3, e * 0.25); }
  const R0 = core && core.userData.rest;
  if (core && R0) { core.rotation.set(R0[0] + lean, R0[1] + Math.sin(t * 0.4 + ph) * 0.4, R0[2] + Math.sin(t * 1.7 + ph) * 0.06); }
  if (c.dead > 0) { const f = Math.max(0, c.dead - 0.4); inner.position.y = -Math.min(2.4, f * f * 6) * s; inner.rotation.z = Math.min(1, c.dead) * 1.4; return; }
  inner.rotation.z = 0;
  inner.position.y = Math.sin(t * 2.2 + ph) * 0.06 * s;
}

/** the gunship: it rides the air, the envelope swaying a beat behind the gondola; the brazier roars; the swivel gun
 *  kicks; the bomber heaves a keg over the side; shot down, it sags and falls, the envelope crumpling */
function gunshipAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk, k = c.moving ? 1 : 0, fire = 0.45;
  const sway = Math.sin(t * 0.9 + ph) * 0.04, pitch = Math.sin(t * 0.7 + ph) * 0.03 + k * 0.05;
  const env = one(rig.envelope), body = rig.body;
  if (body) R(body, pitch, Math.sin(t * 0.3 + ph) * 0.1, sway);
  if (env) { R(env, pitch * 0.5, 0, -sway * 0.5); env.scale.set(1, 1, 1); }
  const br = one(rig.brazier); if (br) { const q = 1 + Math.sin(t * 15 + ph) * 0.12 + (a >= 0 ? 0.2 : 0); br.scale.set(1, q, 1); br.visible = !(c.dead > 0.3); }
  let gy = Math.sin(t * 0.6 + ph) * 0.25, gx = 0, kick = 0;
  if (a >= 0) { gy = 0; gx = keys(a, [[0, 0], [fire, -0.05], [fire + 0.05, -0.3], [0.85, -0.05], [1, 0]]); kick = keys(a, [[0, 0], [fire, 0], [fire + 0.04, -0.06], [1, 0]]); }
  const g = one(rig.gun); if (g) { R(g, gx, gy, 0); P(g, 0, 0, kick); }
  const pf = one(rig.puff); if (pf) { const on = a >= fire && a < 0.92, e = clamp((a - fire) / 0.4); show(pf, on, 0.4 + e * 1.3); }
  const kg = one(rig.keg); if (kg) { const drop = a >= 0.5 ? clamp((a - 0.5) / 0.4) : 0; P(kg, drop * 0.3, -drop * drop * 0.9, 0); show(kg, drop < 0.98); }
  (rig.crew || []).forEach((m, i) => R(m, Math.sin(t * 2.5 + i * 2 + ph) * 0.08 + (a >= 0 && i === 0 ? -0.15 : 0), Math.sin(t * 0.8 + i * 3) * 0.3, Math.sin(t * 3 + i) * 0.05));
  if (c.dead > 0) {
    const f = Math.min(1, c.dead), fall = Math.max(0, c.dead - 0.25);
    if (env) { env.scale.set(1 - f * 0.35, 1 - f * 0.55, 1 - f * 0.35); env.rotation.z += f * 0.6; }
    inner.position.y = -Math.min(2.6, fall * fall * 5) * s; inner.rotation.z = f * 0.5; inner.rotation.x = f * 0.3;
    return;
  }
  inner.rotation.set(0, 0, 0);
  inner.position.y = Math.sin(t * 1.1 + ph) * 0.08 * s;
}

// =====================================================================================
//  animation: the foot
// =====================================================================================
/** the flies about a performer's head circle and drift */
function fliesSpin(rig, c) { (rig.flies || []).forEach((f, i) => { const r = f.userData.rest; if (r) f.rotation.set(r[0] + Math.sin(c.t * 2.3 + i) * 0.1, r[1] + c.t * 1.8 + (c.phase || 0) + i, r[2]); f.visible = !(c.dead > 1.1); }); }
/** a gun held at the ready: it sways at rest, steadies to aim, kicks on the shot (atk 0.45), the blast shows and fades */
function gunnerAnim(rig, inner, c, base, opt = {}) {
  fliesSpin(rig, c);
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk;
  const A = rig.arms || [], F = rig.forearms || [];
  const { gait, k, idle } = perfBase(rig, c, base, opt.rate ?? 5.8, 0.4, 0.65);
  const sway = Math.sin(t * 1.2 + ph) * 0.03 + Math.sin(gait) * 0.05 * k;
  let tx = 0.03 * k + idle * 0.01, ty = Math.sin(gait) * 0.06 * k, gx = 0, pz = 0;
  const fire = opt.fire ?? 0.45;
  if (a >= 0) {
    tx = keys(a, [[0, 0], [0.3, 0.06], [fire, 0.06], [fire + 0.06, -0.16], [0.8, -0.05], [1, 0]]);
    ty = keys(a, [[0, 0], [0.3, -0.12], [fire, -0.12], [1, 0]]);
    gx = keys(a, [[0, 0], [fire, 0], [fire + 0.05, -0.28], [0.85, -0.05], [1, 0]]);
    pz = keys(a, [[0, 0], [fire, 0], [fire + 0.06, -0.06], [1, 0]]);
  }
  R(A[0], sway + gx * 0.8, 0, 0); R(F[0], 0); R(A[1], sway * 0.6 + gx, 0, 0); R(F[1], 0);
  R(rig.torso, tx, ty, 0);
  const pf = one(rig.puff);
  if (pf) {
    const on = a >= fire - 0.02 && a < 0.92, e = clamp((a - fire) / 0.4);
    show(pf, on, 0.4 + e * 1.1);
    if (on) P(pf, 0, e * 0.05, e * 0.15);
  }
  const hp = one(rig.harpoon); if (hp) show(hp, !(a > fire && a < 0.95));
  const mg = one(rig.megaphone); if (mg) R(mg, Math.sin(gait) * 0.05 * k, 0, 0);
  if (dieHeavy(inner, c, s, 0.1, 1.6)) return;
  inner.position.y = k * Math.abs(Math.sin(gait)) * 0.02 * s;
  inner.position.z = pz * s;
}
const P = (o, x = 0, y = 0, z = 0) => { if (!o) return; const r = o.userData.rest; if (r) o.position.set(r[3] + x, r[4] + y, r[5] + z); };
function barkerAnim(rig, inner, c, base) { gunnerAnim(rig, inner, c, base, { fire: 0.42 }); }
function harpoonAnim(rig, inner, c, base) { gunnerAnim(rig, inner, c, base, { fire: 0.46, rate: 5.2 }); }

/** pikes: the pole held braced; the thrust is a lunge from the hips; ribbons and pennants stream */
function pikeAnim(rig, inner, c, base) {
  fliesSpin(rig, c);
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk;
  const A = rig.arms || [], F = rig.forearms || [];
  const { gait, k, idle } = perfBase(rig, c, base, 5.6, 0.36, 0.6);
  let tx = 0.02 * k + idle * 0.01, ax = Math.sin(t * 0.9 + ph) * 0.03, lz = 0;
  if (a >= 0) {
    tx = keys(a, [[0, 0], [0.35, -0.1], [0.55, 0.25], [1, 0]]);
    ax = keys(a, [[0, 0], [0.35, 0.15], [0.55, -0.06], [1, 0]]);
    lz = keys(a, [[0, 0], [0.35, -0.08], [0.55, 0.24], [1, 0]]);
  }
  R(A[0], ax, 0, 0); R(F[0], 0); R(A[1], ax, 0, 0); R(F[1], 0);
  R(rig.torso, tx, Math.sin(gait) * 0.05 * k, 0);
  const wind = c.moving ? 1.6 : 1;
  (rig.ribbons || []).forEach((r, i) => R(r, Math.sin(t * 4.5 * wind + i * 1.3 + ph) * 0.25, Math.sin(t * 3 + i) * 0.4, Math.cos(t * 3.7 * wind + i * 0.9) * 0.3));
  const pn = one(rig.pennant); if (pn) R(pn, 0, Math.sin(t * 5 * wind + ph) * 0.35, 0);
  if (dieHeavy(inner, c, s, 0.1, 1.6)) return;
  inner.position.y = k * Math.abs(Math.sin(gait)) * 0.02 * s;
  inner.position.z = lz * s;
}

/** the hoop-hurler: the hoop spins on his finger; the throw is a whipping sidearm skim; the hoop leaves his hand */
function hoopAnim(rig, inner, c, base) {
  fliesSpin(rig, c);
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk;
  const A = rig.arms || [], F = rig.forearms || [];
  const { gait, k, idle } = perfBase(rig, c, base, 6, 0.4, 0.65);
  let ra = Math.sin(t * 1.1 + ph) * 0.05, rz = 0, rf = 0, ty = 0, tx = 0.02 * k;
  if (a >= 0) {
    ra = keys(a, [[0, 0], [0.35, 0.5], [0.55, -0.4], [1, 0]]);
    rz = keys(a, [[0, 0], [0.35, -0.6], [0.55, 0.5], [1, 0]]);
    rf = keys(a, [[0, 0], [0.35, -0.3], [0.55, 0.4], [1, 0]]);
    ty = keys(a, [[0, 0], [0.35, -0.45], [0.55, 0.4], [1, 0]]);
  }
  R(A[1], ra, 0, rz); R(F[1], rf);
  armSwing(base, rig, 0, gait, k, 0.25, 0);
  R(rig.torso, tx + idle * 0.01, ty + Math.sin(gait) * 0.06 * k, 0);
  const hp = one(rig.hoop);
  if (hp) { R(hp, 0, t * 14 + ph, 0); show(hp, !(a > 0.52 && a < 0.95)); }
  if (dieHeavy(inner, c, s, 0.1, 1.6)) return;
  inner.position.y = k * Math.abs(Math.sin(gait)) * 0.02 * s;
}

/** the seer: a slow shuffle, the ball rocked and peered into; on the cast the ball is thrust up and flares; smoke curls */
function seerAnim(rig, inner, c, base) {
  fliesSpin(rig, c);
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk;
  const A = rig.arms || [], F = rig.forearms || [];
  const gait = walk2(rig, c, base, 3.8, 0.22, 0.4), k = c.moving ? 1 : 0, idle = Math.sin(t * 1.1 + ph);
  let lift = idle * 0.01, ax = idle * 0.04, tx = 0, glow = 1 + Math.sin(t * 3 + ph) * 0.08;
  if (a >= 0) {
    ax = keys(a, [[0, 0], [0.4, -0.7], [0.6, -0.5], [1, 0]]);
    lift = keys(a, [[0, 0], [0.4, 0.1], [0.6, 0.08], [1, 0]]);
    tx = keys(a, [[0, 0], [0.4, -0.2], [0.6, 0.05], [1, 0]]);
    glow = 1 + keys(a, [[0, 0], [0.4, 0.15], [0.5, 0.45], [0.7, 0.1], [1, 0]]);
  }
  for (const i of [0, 1]) { R(A[i], ax, 0, 0); R(F[i], 0); }
  R(rig.torso, tx + Math.sin(gait) * 0.03 * k, Math.sin(gait) * 0.06 * k, Math.sin(t * 0.7 + ph) * 0.03);
  R(rig.head, 0.08 + idle * 0.03, Math.sin(t * 0.5 + ph) * 0.15, 0);
  const b = one(rig.ball); if (b) { P(b, 0, lift + ax * -0.12, ax * -0.1); b.scale.setScalar(glow); }
  const sm = one(rig.smoke); if (sm) { R(sm, 0, t * 0.8 + ph, Math.sin(t * 1.3) * 0.1); sm.scale.setScalar(0.8 + 0.3 * ((t * 0.7 + ph) % 1)); }
  if (dieHeavy(inner, c, s, 0.1, 1.5, 1)) return;
  inner.position.y = k * Math.abs(Math.sin(gait)) * 0.012 * s;
}

/** the bladder clown: a waddle on spindly legs, the belly wobbling and sloshing; he flaps at foes with the horn; on
 *  death the belly swells and bursts in a green spray and what is left falls flat */
function bladderAnim(rig, inner, c, base) {
  fliesSpin(rig, c);
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk;
  const A = rig.arms || [], F = rig.forearms || [];
  const gait = walk2(rig, c, base, 7, 0.45, 0.7, 0.1), k = c.moving ? 1 : 0, idle = Math.sin(t * 1.4 + ph);
  let ax = [Math.sin(gait) * 0.4 * k + idle * 0.06, -Math.sin(gait) * 0.4 * k - idle * 0.06], tx = 0;
  if (a >= 0) {
    ax = [keys(a, [[0, 0], [0.35, -1.6], [0.55, -0.4], [1, 0]]), keys(a, [[0, 0], [0.4, -1.2], [0.6, -0.1], [1, 0]])];
    tx = keys(a, [[0, 0], [0.35, -0.12], [0.55, 0.2], [1, 0]]);
  }
  for (const i of [0, 1]) { R(A[i], ax[i], 0, (i ? -1 : 1) * (0.35 + Math.abs(Math.sin(gait)) * 0.2 * k)); R(F[i], -0.3); }
  R(rig.torso, tx, Math.sin(gait) * 0.1 * k, Math.sin(gait) * 0.08 * k);
  const bl = one(rig.belly), sp = one(rig.splat);
  const wob = 1 + Math.sin(t * 5 + ph) * 0.02 + Math.sin(gait * 2) * 0.04 * k;
  if (c.dead > 0) {
    const sw = smooth(c.dead / 0.22), burst = c.dead > 0.22;
    if (bl) { bl.visible = !burst; bl.scale.setScalar(1 + sw * 0.45); }
    if (sp) { const e = clamp((c.dead - 0.2) / 0.5); show(sp, burst && c.dead < 1.2, 0.5 + e * 1.0); }
  } else {
    if (bl) { bl.visible = true; bl.scale.set(wob, 2 - wob, wob); }
    if (sp) show(sp, false);
  }
  const hn = one(rig.horn); if (hn) hn.scale.setScalar(a >= 0 ? 1 + 0.2 * bellK(a * 2 % 1) : 1);
  if (dieHeavy(inner, c, s, 0.05, 1.2)) return;
  inner.position.y = k * Math.abs(Math.sin(gait)) * 0.04 * s;
}

// =====================================================================================
//  animation: mounted acts
// =====================================================================================
/** the carousel lancer: the old merry-go-round bob, faster at the charge; on the attack the charger lunges and the
 *  lance drives home; it crashes onto its side */
function lancerAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, k = c.moving ? 1 : 0, a = c.atk;
  const rate = k ? 7 : 1.5, bob = Math.sin(t * rate + ph);
  const L = rig.legs || [], Sh = rig.shins || [];
  const lunge = a >= 0 ? keys(a, [[0, 0], [0.35, -0.12], [0.55, 0.22], [1, 0]]) : 0;
  for (let i = 0; i < L.length; i++) { const fr = i < 2; R(L[i], (fr ? -1 : 1) * bob * (0.14 + 0.22 * k) + (fr ? -lunge * 1.5 : lunge * 0.5), 0, 0); R(Sh[i], (fr ? 0.18 : -0.1) * bob * k + (fr ? lunge : 0), 0, 0); }
  R(rig.body, bob * (0.03 + 0.06 * k) - lunge * 0.5, 0, 0);
  (rig.mneck || []).forEach((n) => R(n, -bob * 0.07 + lunge * 0.4, Math.sin(t * 0.5 + ph) * 0.08 * (1 - k)));
  R(one(rig.mhead), bob * 0.08 + lunge * 0.2, 0);
  (rig.tail || []).forEach((seg, i) => R(seg, bob * 0.1 * (i + 1) * 0.5 + k * 0.2, Math.sin(t * 1.3 + ph - i * 0.6) * 0.06));
  const dead = dieSide(inner, c, base, 0.15);
  riderPose(rig, c, base, dead);
  if (dead) return;
  inner.position.y = (0.05 + bob * (0.05 + 0.05 * k)) * s;
  inner.position.z = lunge * 0.6 * s;
}

/** the gulper-fish hops on its fin-legs, the lure bobbing; it lunges and the great jaw gapes and snaps; it rolls belly-up */
function fishAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, k = c.moving ? 1 : 0, a = c.atk;
  const hop = (t * 4.2 + ph) % (Math.PI * 2), air = k * Math.max(0, Math.sin(hop));
  let jaw = 0.08 + Math.max(0, Math.sin(t * 0.9 + ph)) ** 4 * 0.2, pz = 0, pitch = -air * 0.15 + Math.sin(t * 1.3 + ph) * 0.03;
  if (a >= 0) { jaw = keys(a, [[0, 0.1], [0.35, 0.75], [0.55, 0.0], [1, 0.1]]); pz = keys(a, [[0, 0], [0.35, -0.05], [0.55, 0.22], [1, 0]]); pitch = keys(a, [[0, 0], [0.35, -0.2], [0.55, 0.15], [1, 0]]); }
  R(rig.body, pitch, Math.sin(t * 0.8 + ph) * 0.05, Math.sin(hop) * 0.04 * k);
  R(one(rig.mjaw), jaw, 0, 0);
  const lu = one(rig.lure); if (lu) R(lu, Math.sin(t * 2.4 + ph) * 0.15 - air * 0.3, Math.sin(t * 1.7 + ph) * 0.2, 0);
  (rig.legs || []).forEach((l, i) => R(l, -Math.cos(hop) * 0.6 * k, 0, (i ? -1 : 1) * Math.sin(t * 2 + ph) * 0.05));
  (rig.shins || []).forEach((l) => R(l, air * 0.5, 0, 0));
  (rig.tail || []).forEach((seg, i) => R(seg, Math.sin(hop) * 0.2 * k, Math.sin(t * (k ? 7 : 2.5) + ph - i * 0.8) * (0.25 + 0.15 * k), 0));
  const dead = dieSide(inner, c, base, 0.25);
  riderPose(rig, c, base, dead);
  if (dead) { R(one(rig.mjaw), 0.5, 0, 0); return; }
  inner.position.y = air * 0.22 * s;
  inner.position.z = pz * s;
}

/** the pox-elephant: a slow rolling walk, the trunk swinging, the ears flapping; it rears and stamps; the drummer
 *  drums, the pennant waves; it goes over on its side */
function elephantAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, k = c.moving ? 1 : 0, a = c.atk;
  const gait = walk4(rig, c, base, 3.6, 0.28, 0.4, -0.35);
  const rear = a >= 0 ? keys(a, [[0, 0], [0.35, 1], [0.5, 1], [0.62, 0], [1, 0]]) : 0;
  const L = rig.legs || [], Sh = rig.shins || [];
  if (rear) { for (const i of [0, 1]) { R(L[i], -0.9 * rear, 0, 0); R(Sh[i], 0.6 * rear, 0, 0); } for (const i of [2, 3]) R(L[i], 0.3 * rear, 0, 0); }
  R(rig.body, -rear * 0.32 + Math.sin(gait * 2) * 0.015 * k, 0, Math.sin(gait) * 0.03 * k);
  R(one(rig.mhead), -rear * 0.3 + Math.sin(t * 0.9 + ph) * 0.04, Math.sin(t * 0.4 + ph) * 0.12 * (1 - k), 0);
  (rig.trunk || []).forEach((n, i) => R(n, Math.sin(t * 1.4 + ph - i * 0.6) * 0.1 - rear * 0.35, Math.sin(t * (k ? 3.6 : 1.1) + ph - i * 0.7) * 0.18, 0));
  (rig.ears || []).forEach((e, i) => R(e, 0, (i ? -1 : 1) * (Math.sin(t * 2.2 + ph + i) * 0.25 + 0.1), 0));
  (rig.imps || []).forEach((m, i) => { R(m, Math.sin(t * 6 + i * 2 + ph) * 0.15, Math.sin(t * 1.2 + i) * 0.3, Math.sin(gait + i) * 0.1 * k); P(m, 0, Math.abs(Math.sin(t * 6 + i * 2 + ph)) * 0.03, 0); });
  const fl = one(rig.flag); if (fl) R(fl, Math.sin(t * 4 + ph) * 0.3, Math.sin(t * 3 + ph) * 0.5, 0);
  (rig.tail || []).forEach((seg, i) => R(seg, 0, Math.sin(t * 2 + ph - i) * 0.3, 0));
  const fly = one(rig.flies); if (fly) R(fly, 0, t * 1.3 + ph, 0);
  const dead = dieSide(inner, c, base, 0.35);
  if (dead) { (rig.trunk || []).forEach((n) => R(n, 0.3, 0, 0)); return; }
  inner.position.y = k * Math.abs(Math.sin(gait)) * 0.03 * s;
  inner.position.z = (a >= 0 ? keys(a, [[0, 0], [0.5, 0.0], [0.62, 0.12], [1, 0]]) : 0) * s;
}

// =====================================================================================
//  animation: swarm, tower, shrine
// =====================================================================================
/** the maggots writhe and heave; the rearing ones strike forward on the attack; dying, they curl and sink into slime */
function maggotsAnim(rig, inner, c, base) {
  const { R } = base, t = c.t, ph = c.phase || 0, a = c.atk, k = c.moving ? 1 : 0, s = inner.scale.y || 1;
  const strike = a >= 0 ? bellK(a) : 0, dead = c.dead > 0 ? Math.min(1, c.dead * 1.4) : 0;
  (rig.worms || []).forEach((w, i) => {
    const q = t * (2.2 + (i % 4) * 0.4 + k * 2) + i * 1.9 + ph;
    R(w, Math.sin(q) * 0.12 - (i % 5 === 0 ? strike * 0.6 : 0) + dead * 0.4, Math.sin(q * 0.7) * 0.35, Math.cos(q * 0.9) * 0.12);
    w.scale.set(1, (1 + Math.sin(q * 1.6) * 0.08) * (1 - dead * 0.75), 1 + Math.sin(q * 1.6 + 1.5) * 0.06);
  });
  const sl = one(rig.slime); if (sl) sl.scale.set(1 + dead * 0.3, 1 - dead * 0.4, 1 + dead * 0.3);
  const fl = one(rig.flies); if (fl) { fl.visible = !(c.dead > 1.1); R(fl, Math.sin(t * 2.3) * 0.08, t * 1.8 + ph, Math.cos(t * 1.7) * 0.08); }
  inner.rotation.set(0, 0, 0);
  inner.position.y = (k * Math.abs(Math.sin(t * 5 + ph)) * 0.02 - dead * 0.04) * s;
}

/** the imp-tower wobbles as it walks, each section swaying on the one below; the arms flail; on death it topples
 *  apart, the sections thrown each its own way */
function towerAnim(rig, inner, c, base) {
  const { R, keys } = base, t = c.t, ph = c.phase || 0, a = c.atk, s = inner.scale.y || 1;
  const gait = walk2(rig, c, base, 5.2, 0.4, 0.5, 0.08), k = c.moving ? 1 : 0;
  const lean = a >= 0 ? keys(a, [[0, 0], [0.35, -0.15], [0.55, 0.25], [1, 0]]) : 0;
  (rig.segs || []).forEach((sg, i) => {
    const w = Math.sin(t * 1.6 + ph - i * 0.9) * (0.05 + i * 0.015) + Math.sin(gait - i * 0.7) * 0.07 * k;
    R(sg, lean * (i ? 0.4 : 0.6) + Math.cos(t * 1.1 + ph - i) * 0.03, Math.sin(t * 0.5 + i * 2) * 0.1, w);
  });
  (rig.flail || []).forEach((f, i) => R(f, a >= 0 && i === (Math.floor(a * 3) % 3) ? keys((a * 3) % 1, [[0, 0], [0.4, -1.4], [0.7, 0.6], [1, 0]]) : Math.sin(t * 3 + i * 2 + ph) * 0.3, 0, Math.sin(t * 2.5 + i + ph) * 0.4));
  (rig.imps || []).forEach((m, i) => R(m, Math.sin(t * 2 + i * 1.3) * 0.1, Math.sin(t * 0.9 + i * 2.1 + ph) * 0.4, 0));
  if (c.dead > 0) {
    const e = smooth(c.dead * 1.5);
    (rig.segs || []).forEach((sg, i) => { if (i) shed(sg, e, (i % 2 ? -1 : 1) * 0.35 * i, -0.4 * i, 0.2 * i, 0.8 * (i % 2 ? 1 : -1), 0, (i % 2 ? 1.4 : -1.4)); });
    inner.rotation.x = -e * 1.4; inner.position.y = -Math.max(0, c.dead - 1) * 0.5 * s;
    return;
  }
  inner.rotation.set(0, 0, 0);
  inner.position.y = k * Math.abs(Math.sin(gait)) * 0.03 * s;
}

/** the shrine: dragged on, the bell swings and tolls, the censer swings and smokes, the monks heave behind it; it
 *  topples on death, the bell crashing down */
function shrineAnim(rig, inner, c, base) {
  const { R, keys } = base, t = c.t, ph = c.phase || 0, a = c.atk, k = c.moving ? 1 : 0, s = inner.scale.y || 1;
  const toll = a >= 0 ? keys(a, [[0, 0], [0.3, 0.5], [0.55, -0.45], [0.8, 0.25], [1, 0]]) : 0;
  const swing = Math.sin(t * 2.2 + ph) * (0.08 + 0.12 * k) + toll;
  const bl = one(rig.bell); if (bl) R(bl, swing, 0, Math.sin(t * 1.3 + ph) * 0.05);
  const ce = one(rig.censer); if (ce) R(ce, Math.sin(t * 2.6 + ph + 1) * 0.35, 0, Math.sin(t * 1.9 + ph) * 0.2);
  const sm = one(rig.smoke); if (sm) { const q = (t * 0.7 + ph) % 1; show(sm, !(c.dead > 0.5), 0.6 + q * 1.0); P(sm, 0, q * 0.25, 0); }
  (rig.monks || []).forEach((m, i) => { const g = t * 6 + i * Math.PI + ph; R(m, 0.12 * k + Math.sin(g) * 0.04 * k, 0, Math.sin(g) * 0.05 * k); P(m, 0, Math.abs(Math.sin(g)) * 0.02 * k, 0); });
  (rig.mlegs || []).forEach((l, i) => R(l, Math.sin(t * 6 + Math.floor(i / 2) * Math.PI + (i % 2) * Math.PI + ph) * 0.4 * k, 0, 0));
  const fl = one(rig.flies); if (fl) R(fl, 0, t * 1.4 + ph, 0);
  const b = rig.body;
  if (c.dead > 0) {
    const e = smooth(c.dead * 1.4);
    if (b) { b.rotation.z = e * 1.2; b.position.y = b.userData.rest[4] - e * 0.1; }
    if (bl) bl.rotation.x = e * 1.1;
    (rig.monks || []).forEach((m) => { m.rotation.x = -e * 1.3; });
    inner.position.y = -Math.max(0, c.dead - 1) * 0.4 * s;
    return;
  }
  if (b) R(b, Math.sin(t * 6 + ph) * 0.012 * k, 0, Math.sin(t * 3 + ph) * 0.015 * k);
  inner.position.y = 0;
}

// =====================================================================================
//  animation: wagons and their teams
// =====================================================================================
/** time since the last frame on this rig (the clock only runs forward while the unit moves) */
function wagonFlies(rig, c) { (rig.flies || []).forEach((f) => { const r = f.userData.rest; if (r) f.rotation.set(r[0], r[1] + c.t * 1.5, r[2]); }); }
function rigDt(rig, t) { const d = rig._t === undefined ? 0 : t - rig._t; rig._t = t; return d > 0 && d < 0.5 ? d : 0; }
/** roll the wheels by the ground covered: each wheel keeps its own angle */
function rollWheels(rig, c, base, dt, rate = 5) {
  const k = c.moving && !(c.dead > 0) ? 1 : 0;
  (rig.wheels || []).forEach((w) => { w.userData.ang = (w.userData.ang || 0) + dt * rate * k; base.R(w, w.userData.ang, 0, 0); });
}
/** the skeletal team: a jerky trot when moving, heads tossing; on `rear` the forelegs paw the air; dead, they fold */
function teamAnim(rig, c, base, rear = 0) {
  const { R } = base, t = c.t, ph = c.phase || 0, k = c.moving ? 1 : 0, L = rig.hlegs || [], Sh = rig.hshins || [];
  const dead = c.dead > 0 ? Math.min(1, c.dead * 1.8) : 0;
  for (let i = 0; i < L.length; i++) {
    const h = Math.floor(i / 4), j = i % 4, fr = j < 2, sg = j === 0 || j === 3 ? 1 : -1, g = t * 8 + ph + h * 1.7;
    const sw = Math.sin(g) * sg, lift = Math.max(0, Math.cos(g) * sg);
    let lx = -sw * 0.45 * k, sx = k * lift * (fr ? -0.7 : 0.6);
    if (fr && rear) { lx = lx * (1 - rear) - rear * (0.9 + Math.sin(t * 9 + j) * 0.3); sx = sx * (1 - rear) - rear * 1.0; }
    if (dead) { lx = lx * (1 - dead) + dead * (fr ? -0.3 : 0.4); sx = sx * (1 - dead) + dead * (fr ? -1.6 : 1.4); }
    R(L[i], lx, 0, 0); R(Sh[i], sx, 0, 0);
  }
  (rig.teams || []).forEach((b, h) => {
    const g = t * 8 + ph + h * 1.7;
    R(b, -rear * 0.35 + Math.sin(g * 2) * 0.02 * k, 0, Math.sin(g) * 0.02 * k);
    if (dead) { b.rotation.z += dead * (h ? -1 : 1) * 0.5; b.position.y = b.userData.rest[4] - dead * 0.42; }
    else b.position.y = b.userData.rest[4] + rear * 0.08;
  });
  (rig.hnecks || []).forEach((n, h) => R(n, Math.sin(t * (k ? 8 : 1.3) + ph + h * 2) * (k ? 0.08 : 0.05) - rear * 0.4 + dead * 0.7, Math.sin(t * 0.6 + h * 3 + ph) * 0.15 * (1 - k), 0));
}
/** a wagon dies: it lurches over onto one side and a wheel comes off */
function wagonDeath(rig, inner, c, base, side = 1) {
  if (c.dead <= 0) { inner.rotation.set(0, 0, 0); inner.position.y = 0; const w0 = (rig.wheels || [])[0]; if (w0 && w0.userData.rest) w0.position.set(w0.userData.rest[3], w0.userData.rest[4], w0.userData.rest[5]); return false; }
  const e = smooth(c.dead * 1.6), s = inner.scale.y || 1;
  const b = rig.body;
  if (b) { b.rotation.z = side * e * 1.1; b.position.y = b.userData.rest[4] - e * 0.12; }
  const w0 = (rig.wheels || [])[0];
  if (w0) shed(w0, smooth(c.dead * 1.3), 0.5 * side, -0.25, 0.3, 0, 0, side * 1.5);
  inner.position.y = -Math.max(0, c.dead - 1.0) * 0.4 * s;
  return true;
}

/** the calliope: steam puffs rise from the pipes as it plays, the organist rocks over the keys, the fire flickers;
 *  on its "attack" the whole rank blasts at once */
function calliopeAnim(rig, inner, c, base) {
  const { R, keys } = base, t = c.t, ph = c.phase || 0, a = c.atk, k = c.moving ? 1 : 0, dt = rigDt(rig, t);
  rollWheels(rig, c, base, dt, 4.5);
  wagonFlies(rig, c);
  teamAnim(rig, c, base, 0);
  const blast = a >= 0 ? bellK(a) : 0, alive = !(c.dead > 0);
  (rig.steam || []).forEach((p, i) => {
    const q = (t * 0.9 + ph + i * 0.37) % 1;
    show(p, alive, (0.4 + q * 1.1) * (1 + blast * 0.8));
    P(p, Math.sin(t + i) * 0.05, q * 0.35 + blast * 0.15, -q * 0.12 * (1 + k));
  });
  const sm = one(rig.smoke); if (sm) { const q = (t * 0.6 + ph) % 1; show(sm, alive, 0.6 + q * 0.9); P(sm, 0, q * 0.3, -q * 0.2 * (1 + k)); }
  const f = one(rig.fire); if (f) f.scale.set(1, 1 + Math.sin(t * 13 + ph) * 0.15, 1);
  (rig.crew || []).forEach((m) => R(m, Math.sin(t * 4.5 + ph) * 0.12 + blast * 0.2, Math.sin(t * 2.2 + ph) * 0.2, Math.sin(t * 3 + ph) * 0.08));
  const b = rig.body; if (b && alive) R(b, Math.sin(t * 6 + ph) * 0.008 * (1 + k), 0, Math.sin(t * 3.1 + ph) * 0.01 * (1 + k));
  wagonDeath(rig, inner, c, base, 1);
}

/** the Great Bombardo: the crew crank the barrel up, the gun kicks back on the shot, the imp is gone from the muzzle
 *  (fired) and a fresh one is in by the next shot */
function cannonAnim(rig, inner, c, base) {
  const { R, keys } = base, t = c.t, ph = c.phase || 0, a = c.atk, dt = rigDt(rig, t), fire = 0.5;
  rollWheels(rig, c, base, dt, 4);
  wagonFlies(rig, c);
  let el = Math.sin(t * 0.5 + ph) * 0.02, kick = 0;
  if (a >= 0) {
    el = keys(a, [[0, 0], [0.4, -0.12], [fire, -0.12], [fire + 0.05, -0.28], [0.85, -0.1], [1, 0]]);
    kick = keys(a, [[0, 0], [fire, 0], [fire + 0.04, -0.12], [0.85, -0.02], [1, 0]]);
  }
  const g = one(rig.gun); if (g) { R(g, el, 0, 0); P(g, 0, kick * 0.3, kick); }
  const cr = one(rig.crank); if (cr) R(cr, 0, 0, 0), cr.rotation.x = (cr.userData.rest?.[0] || 0) + (a >= 0 ? keys(a, [[0, 0], [0.4, 3.5], [1, 3.5]]) : 0);
  const shot = one(rig.shot); if (shot) { show(shot, !(a > fire && a < 0.92) && !(c.dead > 0)); R(shot, Math.sin(t * 3 + ph) * 0.1, Math.sin(t * 1.7) * 0.2, 0); }
  const pf = one(rig.puff); if (pf) { const on = a >= fire && a < 0.95, e = clamp((a - fire) / 0.4); show(pf, on, 0.4 + e * 1.4); }
  (rig.crew || []).forEach((m, i) => { R(m, a >= 0 ? Math.sin(a * 20 + i) * 0.25 : Math.sin(t * 2 + i * 2 + ph) * 0.06, 0, Math.sin(t * 3 + i) * 0.06); P(m, 0, a >= 0 ? Math.abs(Math.sin(a * 20 + i)) * 0.03 : 0, 0); });
  const b = rig.body; if (b && !(c.dead > 0)) { R(b, kick * 0.15, 0, 0); P(b, 0, 0, kick * 0.3); }
  wagonDeath(rig, inner, c, base, -1);
}

/** the beast-cage: the hounds hurl themselves at the bars, the driver cracks his whip; on the charge the horses rear */
function cageAnim(rig, inner, c, base) {
  const { R, keys } = base, t = c.t, ph = c.phase || 0, a = c.atk, dt = rigDt(rig, t);
  rollWheels(rig, c, base, dt, 4.5);
  wagonFlies(rig, c);
  const rear = a >= 0 ? keys(a, [[0, 0], [0.3, 1], [0.55, 0.2], [1, 0]]) : 0;
  teamAnim(rig, c, base, rear);
  (rig.hounds || []).forEach((h, i) => {
    const q = Math.max(0, Math.sin(t * (2.3 + i * 0.4) + ph + i * 2)) ** 4 + (a >= 0 ? bellK(a) * 0.5 : 0);
    const r = h.userData.rest; if (!r) return;
    h.position.set(r[3], r[4], r[5]); h.rotation.set(r[0] + q * 0.12, r[1] + Math.sin(t * 3 + i) * 0.08, r[2]);
    h.scale.setScalar(1 + q * 0.12);
  });
  const crack = a >= 0 ? keys(a, [[0, 0], [0.2, 0.9], [0.35, -0.8], [0.6, 0], [1, 0]]) : Math.max(0, Math.sin(t * 0.9 + ph)) ** 12 * -0.8;
  const w = one(rig.whip); if (w) R(w, crack, Math.sin(t * 2) * 0.1, 0);
  (rig.crew || []).forEach((m) => R(m, Math.sin(t * 6 + ph) * 0.03 + crack * -0.1, 0, Math.sin(t * 3 + ph) * 0.03));
  const d = one(rig.door); if (d) R(d, 0, c.dead > 0 ? -smooth(c.dead * 2) * 1.6 : Math.sin(t * 2.7 + ph) * 0.02, 0);
  const b = rig.body; if (b && !(c.dead > 0)) R(b, Math.sin(t * 7 + ph) * 0.01 * (c.moving ? 1 : 0.3), 0, Math.sin(t * 5.3 + ph) * 0.015);
  wagonDeath(rig, inner, c, base, 1);
}

// =====================================================================================
//  exports
// =====================================================================================
const guard = (fn) => (def, o) => fn(def || {}, o && typeof o === 'object' ? o : {});
const ALL = { blunderbussBarker, harpoonGunner, tentPolePike, ribbonPoleDancer, hoopHurler, fortuneSeer, bladderClown, calliopeWagon, cannonWagon, beastCageWagon, balloonImp, balloonGunship, maggotSwarm, impTower, poxBellShrine, carouselLancer, fishRider, poxElephant };
export const bodies = Object.fromEntries(Object.entries(ALL).map(([k, f]) => [k, guard(f)]));
export const animators = { 'troupeB.barker': barkerAnim, 'troupeB.harpoon': harpoonAnim, 'troupeB.tentpole': pikeAnim, 'troupeB.ribbon': pikeAnim, 'troupeB.hoop': hoopAnim, 'troupeB.seer': seerAnim, 'troupeB.bladder': bladderAnim, 'troupeB.calliope': calliopeAnim, 'troupeB.cannon': cannonAnim, 'troupeB.cage': cageAnim, 'troupeB.balloonImp': balloonImpAnim, 'troupeB.gunship': gunshipAnim, 'troupeB.maggots': maggotsAnim, 'troupeB.tower': towerAnim, 'troupeB.shrine': shrineAnim, 'troupeB.lancer': lancerAnim, 'troupeB.fish': fishAnim, 'troupeB.elephant': elephantAnim };
