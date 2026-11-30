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
const grimeF = (c0, rough = 0.88, amp = 0.0012) => (q) => q.color(c0).bump(amp, 70, 'weave').tint(0.22, 7).pbr(rough);
/** sores and boils scattered over a node's sculpt: n of them, from centre c toward random directions (w weights the axes) */
function poxOver(part, rnd, c, n, r, w = [1, 1, 1], bias = [0, 0, 0], base = null) {
  const surf = surfaceOf(base ?? part.prims.slice());
  for (let i = 0; i < n; i++) {
    const [q, nn] = surf(c, rdir(rnd, w, bias));
    if (i % 3 === 2) sore(part, q, r * (0.8 + rnd() * 0.5)); else boil(part, q, nn, r * (0.7 + rnd() * 0.6));
  }
}
/** a hard piece shown on the close levels, with a cheap stand-in from level 2 on */
const twoLv = (near, far) => [near.lod(1), far.from(2)];
/** a bone from a to b (hard): a capsule up close, a five-sided rod beyond */
const boneH = (a, b, r, c = BONE, dirt = 0x8a7a58) => {
  const L = len3(sub3(b, a)), sh = (x, y, z) => (noise3(x * 70 + 3, y * 70, z * 70) > 0.62 ? rgb(dirt) : null);
  return twoLv(orient(H.capsule(r, Math.max(L, r * 2.05), 8).at(0, L / 2, 0), a, sub3(b, a)).color(c).pbr(0.55).shade(sh), rod(a, b, r, r, 5).color(c).pbr(0.55));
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
  out.push(...twoLv(H.torus(r, w * 0.3, 30, 6).rot(0, 90, 0).color(tyre).pbr(0.5, 0.6).shade(rusty(tyre, 0.5, 30)), H.torus(r, w * 0.32, 12, 3).rot(0, 90, 0).color(tyre).pbr(0.5, 0.6)));
  out.push(H.torus(r * 0.9, w * 0.32, 26, 5).scale(1.6, 1, 1).rot(0, 90, 0).color(cA).pbr(0.6).shade(flaking(cA)).lod(1));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, e = [0, Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86];
    out.push(rod([0, 0, 0], e, w * 0.16, w * 0.11, 6).color(i % 2 ? cA : cB).pbr(0.6).lod(1));
  }
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.3; out.push(rod([0, 0, 0], [0, Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9], w * 0.2, w * 0.2, 4).color(cB).pbr(0.6).from(2)); }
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
  const trunk = N(nm, parent, X([0, 0.66, 0]), { rig: 'teams', detail: 0.9, minRes: 20 });
  const tp = trunk.prims, th = trunk.hard;
  // the spine: a ridge of vertebrae from the croup to the withers
  const SP = [X([0, 0.64, -0.4]), X([0, 0.7, -0.2]), X([0, 0.71, 0.04]), X([0, 0.74, 0.24])];
  th.push(...twoLv(H.tube(SP, 0.022 * f, 24, 7).color(bone).pbr(0.55), H.tube(SP, 0.024 * f, 6, 4).color(bone).pbr(0.55)));
  for (let i = 0; i < 12; i++) { const q = lerp3(SP[0], SP[3], i / 11); th.push(H.box(0.012 * f, 0.05 * f, 0.022 * f, 0.004).rot(-15, 0, 0).at(q[0], q[1] + 0.035 * f, q[2]).color(bone).pbr(0.55).lod(1)); }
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
  const bl = (u, v) => { const a = (u - 0.5) * Math.PI * 0.9, R0 = 0.2; return [Math.sin(a) * R0 - (u - 0.5) * 0.34, Math.cos(a) * R0 - R0 + (v < 0.15 && u % 0.25 < 0.12 ? -0.02 : 0), 0]; };
  th.push(H.sheet(0.34 * f, 0.26 * f, 10, 4, (u, v) => { const d = bl(u, v); return [d[0] * f, d[1] * f, (noise3(u * 5, v * 5, 1) - 0.5) * 0.02]; }).rot(-90, 0, 0).rot(0, 90, 0).at(...X([0, 0.74, -0.06]))
    .color(blanketC).pbr(0.85).shade((x, y, z) => (Math.abs(Math.sin(z * 40)) > 0.85 ? rgb(blanket2) : noise3(x * 50, y * 50, z * 50) > 0.65 ? rgb(0x3a2a1a) : null)));
  for (const sx of [1, -1]) th.push(H.sphere(0.012 * f, 6).at(...X([sx * 0.14, 0.56, 0.08])).color(GOLD).pbr(0.3, 0.9).lod(1));
  // neck and skull, one node: vertebrae, a black tattered mane, the plume
  const NB = X([0, 0.74, 0.24]), nk = N(`${nm}N`, nm, NB, { rig: 'hnecks', detail: 1.1, minRes: 22 });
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
  for (let i = 0; i < 6; i++) for (const sx of [1, -1]) nk.hard.push(H.box(0.008 * f, 0.016 * f, 0.008 * f, 0.002).at(...X([sx * 0.02, 0.87 - i * 0.002, 0.6 - i * 0.022])).color(0xe0d6b8).pbr(0.4).lod(0));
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
  const node = N(name, parent, add3(c, [0, m.foot, 0]), { rig, detail: opt.detail ?? 1.4, minRes: 26 });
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

// =====================================================================================
//  the carnival's foot: barker, harpoon-gunner, tent-pole pikeman, ribbon-pole dancer, hoop-hurler
// =====================================================================================
/** vertical stripes painted through a torso: slabs every `gap` across x, from y0 to y1 */
function vStripes(prims, color, y0, y1, gap = 0.04, w = 0.014, x0 = -0.2, x1 = 0.2) {
  for (let x = x0; x <= x1 + 1e-6; x += gap) prims.push(S.box(w, y1 - y0, 0.4, 0.002).at(x, (y0 + y1) / 2, 0).color(color).paint(0.003));
}
/** horizontal stripes: slabs every `gap` up y */
function hStripes(prims, color, y0, y1, gap = 0.04, w = 0.014) {
  for (let y = y0; y <= y1 + 1e-6; y += gap) prims.push(S.box(0.5, w, 0.4, 0.002).at(0, y, 0).color(color).paint(0.003));
}
/** a straw boater on a head (H0 from humanHead) */
function boater(H0, straw = 0xd8c078, band = RED, tilt = -8) {
  const L = H0.L, sh = (x, y, z) => (Math.sin(y * 900) > 0.5 ? rgb(tone(straw, 0, 0, -0.1)) : null);
  H0.hd.hard.push(H.cyl(0.058, 0.06, 0.04, 22).rot(tilt, 0, 0).at(...L(0, 0.066, -0.01)).color(straw).pbr(0.85).shade(sh));
  H0.hd.hard.push(H.cyl(0.098, 0.098, 0.005, 26).rot(tilt, 0, 0).at(...L(0, 0.048, -0.008)).color(straw).pbr(0.85).shade((x, y, z) => (Math.sin(Math.hypot(x, z) * 700) > 0.4 ? rgb(tone(straw, 0, 0, -0.08)) : null)));
  H0.hd.hard.push(H.cyl(0.0605, 0.0615, 0.014, 22, true).rot(tilt, 0, 0).at(...L(0, 0.058, -0.01)).color(band).pbr(0.7));
}
/** rotten teeth: a few brown pegs in a grin */
function badTeeth(H0, rnd, n = 4) {
  for (let i = 0; i < n; i++) { const x = (rnd() - 0.5) * 0.03; H0.hd.hard.push(H.box(0.005, 0.006, 0.003, 0.001).at(...H0.L(x, -0.036, 0.0625 - Math.abs(x) * 0.3)).color(i % 2 ? 0x6a5a2a : 0x8a7a3a).pbr(0.5).lod(0)); }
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
  const skin = sallow(col(o.skin, PALE)), coat = col(o.cloth, RED), c2 = col(o.cloth2, GOLD);
  const rnd = rng(hashStr((def.id || 'barker') + ':barker'));
  const sk = poxSkinF(skin), clC = grimeF(coat, 0.75), clT = grimeF(PURP, 0.8), boot = leatherF(0x2a1a12), clW = grimeF(0xe8e0c8, 0.8);
  const N = rigOf();
  const B = humanBody(N, {
    s: 1.0, w: 1.05, chest: 1.05, belly: 0.45, sk, legC: (sx, part) => (part === 'lo' ? clT : clT), foot: { kind: 'boot', len: 0.115, w: 0.036 }, footC: () => boot,
    torsoC: (r) => (r === 'neck' ? sk : r === 'pelvis' ? clT : clC),
  });
  // checked trousers, spats
  for (const lg of B.legs) { for (let y = 0.1; y < 0.5; y += 0.06) lg[y > 0.29 ? 'up' : 'lo'].prims.push(S.box(0.5, 0.012, 0.5, 0.002).at(0, y, 0).color(0x3a1a3a).paint(0.002)); lg.lo.prims.push(cuff(lerp3(lg.A, lg.F, 0.2), sub3(lg.K, lg.A), 0.04, 0.02, CREAM, 0.004)); }
  const tp = B.torso.prims, T = B.torso;
  // the striped coat: red and cream stripes, a yellow waistcoat over the paunch, a watch-chain, grime at the hem
  vStripes(tp, CREAM, 0.58, 0.86, 0.042, 0.016);
  tp.push(S.ellipsoid(0.08, 0.13, 0.08).at(0, 0.68, 0.1).color(c2).bump(0.0012, 60, 'weave').pbr(0.7).paint(0.006, 0.004));
  for (let i = 0; i < 4; i++) T.hard.push(H.sphere(0.007, 6).at(0, 0.62 + i * 0.045, 0.175 - Math.abs(i - 1.5) * 0.008).color(BRASS).pbr(0.3, 0.9).lod(1));
  T.hard.push(H.tube([[0.0, 0.66, 0.175], [0.04, 0.63, 0.17], [0.07, 0.65, 0.16]], 0.002, 8, 3).color(GOLD).pbr(0.3, 0.9).lod(0));
  tp.push(S.cyl(0.14, 0.03).at(0, 0.565, 0.02).color(0x2a1a12).paint(0.003, 0.008));
  for (const sx of [1, -1]) tp.push(band([sx * 0.04, 0.86, 0.08], [sx * 0.085, 0.72, 0.1], 0.012, coat, 0.006));
  tp.push(S.ellipsoid(0.14, 0.04, 0.13).at(0, 0.56, -0.02).color(0x5a4a2a).tint(0.4, 10).paint(0.03));
  // a bow tie, and the megaphone slung on his back
  T.hard.push(H.sphere(0.022, 8).scale(1.4, 0.7, 0.6).at(0.02, 0.875, 0.06).color(c2).pbr(0.7), H.sphere(0.022, 8).scale(1.4, 0.7, 0.6).at(-0.02, 0.875, 0.06).color(c2).pbr(0.7));
  const mg = N('megaphone', 'torso', [0, 0.72, -0.12], { rig: 'megaphone', detail: 1 });
  mg.hard.push(orient(H.cyl(0.055, 0.014, 0.22, 16, true), [0.04, 0.74, -0.135], [0.35, -1, -0.1]).color(RED).pbr(0.6).shade(stripes(RED, CREAM, 6)));
  tp.push(S.capsule([0.14, 0.86, 0.0], [-0.12, 0.6, -0.1], 0.009).color(0x3a2418).paint(0.003, 0.004));
  // the head: a boater, a waxed moustache, a showman's leer with bad teeth, a boil or two
  const H0 = humanHead(N, 'torso', B.neck, { c: [0, 0.955, 0.012], s: 1.02, wide: 1.06, sk, skin, nose: 'bulb', noseC: tone(skin, 0, 0.1, -0.08), mouth: 'grin', lips: 0x6a3a34, hair: { style: 'part', col: 0x3a2a18 }, moustache: 'waxed', facial: 0x3a2a18, brow: 0x3a2a18, eye: { iris: 0x6a7a2a, white: 0xd8d0a0 } });
  boater(H0, 0xd8c078, RED);
  badTeeth(H0, rnd); faceBoils(H0, rnd, 3);
  // arms: the right at the grip on his hip, the left under the barrel
  const grip = [-0.11, 0.62, 0.11], dir = [0.06, 0.12, 1];
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', Sp = B.Sp(sx);
    const El = sx > 0 ? [0.16, 0.65, 0.1] : [-0.22, 0.66, -0.04], Wr = sx > 0 ? [0.0, 0.665, 0.25] : [-0.14, 0.6, 0.06];
    const g = sx > 0 ? add3(grip, mul3(norm3(dir), 0.2)) : grip;
    const A = humanArm(N, nm, 'torso', Sp, El, Wr, { sk, upC: clC, foC: clC, r: [0.034, 0.027, 0.021], axis: [0, 1, 0], g });
    A.fo.prims.push(cuff(lerp3(El, Wr, 0.85), sub3(Wr, El), 0.026, 0.012, CREAM, 0.005));
    A.up.prims.push(cuff(lerp3(Sp, El, 0.5), sub3(El, Sp), 0.036, 0.006, CREAM, 0.004));
    if (sx < 0) {
      const w = N('weapon', 'foreR', grip, { rig: 'weapon', detail: 1 });
      w.hard.push(...blunderbussGeo(grip, dir));
      const mz = add3(grip, mul3(norm3(dir), 0.6));
      const pf = N('puff', 'weapon', mz, { rig: 'puff', detail: 1 });
      pf.hard.push(...flame(mz, 0.14, norm3(dir)));
      for (let i = 0; i < 5; i++) pf.hard.push(H.sphere(0.05 + rnd() * 0.03, 8).at(...add3(mz, [(rnd() - 0.5) * 0.1, (rnd() - 0.3) * 0.08, 0.08 + rnd() * 0.14])).color(0x8a8a78).pbr(1));
    }
  }
  return { kind: 'troupeB.barker', attack: 'shoot', nodes: finish(N.nodes) };
}

// ---------- the harpoon-gunner ----------
// rig: torso, head, legs, shins, arms, forearms, weapon (the gun on his shoulder), harpoon (the dart), puff, line
function harpoonGunner(def, o = {}) {
  const skin = sallow(col(o.skin, PALE), 0.4), oil = col(o.cloth, BLUE), c2 = col(o.cloth2, GOLD);
  const rnd = rng(hashStr((def.id || 'harpoon') + ':harpoon'));
  const sk = poxSkinF(skin), clO = (q) => q.color(oil).bump(0.0015, 30, 'noise').tint(0.25, 6).pbr(0.35), clT = grimeF(0x4a4234, 0.9), boot = leatherF(0x1a1410);
  const N = rigOf();
  const B = humanBody(N, {
    s: 1.02, w: 1.1, chest: 1.15, belly: 0.1, sk, legC: (sx, part) => (part === 'lo' ? boot : clT), foot: { kind: 'boot', len: 0.12, w: 0.04 }, footC: () => boot,
    torsoC: (r) => (r === 'neck' ? sk : clO), thigh: 1.05, detail: { torso: 0.74, leg: 0.8 },
  });
  for (const lg of B.legs) lg.lo.prims.push(cuff(lerp3(lg.K, lg.A, 0.15), sub3(lg.K, lg.A), 0.05, 0.02, 0x2a1c14, 0.01));
  const tp = B.torso.prims, T = B.torso;
  // the oilskin coat: long skirts to the knee, split behind; toggles; salt-stains and rot
  tp.push(clO(S.cone(0.2, 0.15, 0.34, 0.03).at(0, 0.39, -0.005).blend(0.05)));
  tp.push(S.box(0.02, 0.32, 0.2, 0.004).at(0, 0.38, -0.12).color(0x1a2a3a).cut(0.004));
  for (let i = 0; i < 4; i++) T.hard.push(H.capsule(0.006, 0.04, 6).rot(0, 0, 90).at(0.01, 0.62 + i * 0.065, 0.12 - (i === 0 ? -0.04 : 0)).color(0xd8c8a0).pbr(0.6).lod(1));
  tp.push(S.capsule([0, 0.86, 0.1], [0, 0.3, 0.17], 0.006).color(tone(oil, 0, 0, -0.12)).paint(0.003, -0.002));
  for (let i = 0; i < 9; i++) { const [q] = surfaceOf(tp.slice(0, 8))([0, 0.6, 0], rdir(rnd, [1, 1.2, 1])); tp.push(S.sphere(0.02 + rnd() * 0.025).at(...q).color(i % 2 ? 0xc8c8b0 : 0x6a7a3a).paint(0.01)); }
  tp.push(S.cyl(0.15, 0.025).at(0, 0.565, 0.0).color(0x2a1a12).paint(0.003, 0.008));
  // the coiled line on his back, a gutting knife, a scarf
  T.hard.push(ropeCoil([0, 0.74, -0.15], 0.1, 5, 0.012, 0xc8b080, [0, 0.15, -1]));
  T.hard.push(H.torus(0.045, 0.016, 14, 6).rot(84, 0, 0).at(0, 0.87, 0.0).color(RED).pbr(0.85).shade((x, y, z) => (Math.sin(Math.atan2(z, x) * 6) > 0 ? rgb(CREAM) : null)));
  T.hard.push(rod([-0.14, 0.58, 0.06], [-0.15, 0.44, 0.08], 0.008, 0.004, 6).color(0xb8bcc0).pbr(0.3, 0.8).lod(1));
  // the head: a sou'wester, one eye under a patch, grey stubble, barnacle boils
  const H0 = humanHead(N, 'torso', B.neck, { c: [0, 0.965, 0.012], s: 1.03, wide: 1.08, sk, skin, nose: 'hook', mouth: 'frown', hair: { style: 'cap', col: 0x6a6458 }, beard: 'stubble', chops: true, facial: 0x8a8478, brow: 0x5a5448, eye: { iris: 0x5a7a8a, white: 0xd8d0a0 }, scar: true });
  const L = H0.L;
  H0.hd.hard.push(H.lathe([[0.001, 0.07], [0.04, 0.068], [0.062, 0.04], [0.066, 0.0], [0.1, -0.03], [0.11, -0.04], [0.001, -0.02]], 22).scale(1, 1, 1.12).rot(-6, 0, 0).at(...L(0, 0.025, -0.02)).color(c2 === GOLD ? 0xd8b030 : c2).pbr(0.35).shade(rusty(0xd8b030, 0.7, 60)));
  H0.hd.prims.push(S.ellipsoid(0.016, 0.014, 0.008).at(...L(0.021, 0.0, 0.058)).color(0x1a1410).pbr(0.8).paint(0.002, 0.004));
  H0.hd.prims.push(band(L(0.058, 0.02, 0.0), L(-0.055, 0.03, 0.01), 0.003, 0x1a1410, 0.002));
  faceBoils(H0, rnd, 3);
  // the gun: a long iron tube on the right shoulder, brass-bound, the barbed harpoon in its mouth
  const grip = [-0.13, 0.8, 0.14], dir = norm3([0.04, 0.06, 1]);
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', Sp = B.Sp(sx);
    const El = sx > 0 ? [0.12, 0.66, 0.16] : [-0.24, 0.68, 0.06], Wr = sx > 0 ? [-0.03, 0.8, 0.32] : [-0.15, 0.76, 0.12];
    const g = sx > 0 ? add3(grip, mul3(dir, 0.22)) : grip;
    const A = humanArm(N, nm, 'torso', Sp, El, Wr, { sk, upC: clO, foC: clO, r: [0.038, 0.03, 0.023], handR: 0.024, axis: [0, 1, 0], g });
    A.fo.prims.push(cuff(lerp3(El, Wr, 0.82), sub3(Wr, El), 0.03, 0.014, tone(oil, 0, 0, -0.1), 0.006));
    if (sx < 0) {
      const w = N('weapon', 'foreR', grip, { rig: 'weapon', detail: 1 }), at = (t) => add3(grip, mul3(dir, t));
      const iron = 0x4a4a48;
      w.hard.push(orient(H.cyl(0.03, 0.034, 0.78, 16), at(0.15), dir).color(iron).pbr(0.45, 0.7).shade(rusty(iron, 0.5, 25)));
      w.hard.push(orient(H.cyl(0.04, 0.04, 0.1, 16), at(-0.2), dir).color(iron).pbr(0.45, 0.7).shade(rusty(iron, 0.5, 25)));
      for (const t of [-0.15, 0.05, 0.3, 0.52]) w.hard.push(orient(H.cyl(0.037, 0.037, 0.03, 16), at(t), dir).color(BRASS).pbr(0.3, 0.85));
      w.hard.push(orient(H.box(0.03, 0.12, 0.04, 0.008), add3(at(0.02), [0, -0.06, 0]), [0, 1, 0.2]).color(0x5a3a20).pbr(0.6));
      w.hard.push(orient(H.cyl(0.016, 0.016, 0.07, 10), add3(at(0.18), [0.04, 0.03, 0]), dir).color(BRASS).pbr(0.3, 0.85).lod(1));
      const hp = N('harpoon', 'weapon', at(0.55), { rig: 'harpoon', detail: 1 }), tipB = at(0.6), tip = at(0.8);
      hp.hard.push(rod(at(0.4), tipB, 0.009, 0.009, 6).color(0x8a6a42).pbr(0.6));
      hp.hard.push(orient(H.cone(0.022, 0.18, 8), add3(tipB, mul3(dir, 0.09)), dir).color(0xa8acb0).pbr(0.3, 0.85));
      for (const s2 of [1, -1]) hp.hard.push(spike(add3(tipB, mul3(dir, 0.05)), [s2 * 0.5, 0, -1], 0.08, 0.012, 0xa8acb0, [0, 1, 0], 0.4));
      hp.hard.push(H.tube([at(0.42), add3(at(0.3), [0.05, -0.08, 0]), [0.0, 0.62, -0.1]], 0.004, 12, 4).color(0xc8b080).pbr(0.85).lod(1));
      const mz = at(0.56), pf = N('puff', 'weapon', mz, { rig: 'puff', detail: 1 });
      for (let i = 0; i < 5; i++) pf.hard.push(H.sphere(0.045 + rnd() * 0.03, 8).at(...add3(mz, [(rnd() - 0.5) * 0.09, (rnd() - 0.3) * 0.07, 0.02 + rnd() * 0.08])).color(0xb8b8a8).pbr(1));
    }
  }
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
  const skin = sallow(col(o.skin, PALE)), shirt = col(o.cloth, RED), c2 = col(o.cloth2, CREAM);
  const rnd = rng(hashStr((def.id || 'tentpole') + ':tentpole'));
  const sk = poxSkinF(skin), clS = grimeF(shirt, 0.85), clT = grimeF(0x6a5a3a, 0.9, 0.0016), boot = leatherF(0x2a1a12), jer = leatherF(0x5a3a22);
  const N = rigOf();
  const B = humanBody(N, {
    s: 1.0, w: 1.06, chest: 1.1, sk, legC: () => clT, foot: { kind: 'boot', len: 0.115, w: 0.038 }, footC: () => boot,
    torsoC: (r) => (r === 'neck' ? sk : r === 'pelvis' ? clT : clS), thigh: 1.05,
    legs: (sx) => (sx > 0 ? [[0.085, 0.49, 0], [0.09, 0.28, 0.1], [0.085, 0.06, 0.08], [0.085, 0, 0.11]] : [[-0.085, 0.49, 0], [-0.1, 0.27, -0.07], [-0.1, 0.06, -0.15], [-0.1, 0, -0.13]]),
  });
  // puttees round the shins, patches on the knees
  for (const lg of B.legs) for (let k = 0; k < 4; k++) lg.lo.prims.push(cuff(lerp3(lg.K, lg.A, 0.25 + k * 0.17), sub3(lg.K, lg.A), 0.038, 0.012, 0x8a7a5a, 0.005));
  for (const lg of B.legs) lg.up.prims.push(S.box(0.06, 0.06, 0.08, 0.01).at(...lg.K).color(0x8a3a2a).paint(0.004, 0.003));
  const tp = B.torso.prims, T = B.torso;
  // a red-and-cream striped jersey under a leather jerkin, a canvas bag of stakes
  hStripes(tp, c2, 0.6, 0.86, 0.04, 0.016);
  tp.push(jer(S.ellipsoid(0.135, 0.15, 0.1).at(0, 0.71, 0.0).blend(0.01)).paint(0.006, 0.01));
  tp.push(S.box(0.07, 0.3, 0.2, 0.01).at(0, 0.72, 0.12).color(shirt).paint(0.004));
  for (let y = 0.6; y < 0.87; y += 0.04) tp.push(S.box(0.07, 0.016, 0.2, 0.002).at(0, y, 0.12).color(c2).paint(0.003));
  tp.push(S.cyl(0.13, 0.025).at(0, 0.565, 0.0).color(0x2a1a12).paint(0.003, 0.008));
  T.hard.push(H.box(0.12, 0.16, 0.06, 0.02).rot(0, 0, 8).at(0.08, 0.5, -0.1).color(0x8a7a5a).pbr(0.9));
  for (let k = 0; k < 4; k++) T.hard.push(rod([0.04 + k * 0.025, 0.56, -0.1], [0.05 + k * 0.025, 0.66, -0.1], 0.007, 0.004, 5).color(0x6a4a2a).pbr(0.7).lod(1));
  // the head: a knitted cap, a wall eye, sores at the mouth
  const H0 = humanHead(N, 'torso', B.neck, { c: [0, 0.955, 0.012], sk, skin, nose: 'snub', mouth: 'open', hair: { style: 'cap', col: 0x4a3020 }, beard: 'stubble', brow: 0x3a2414, eye: { iris: 0x8a8a5a, white: 0xd0c898 } });
  H0.hd.prims.push(S.ellipsoid(0.062, 0.05, 0.068).at(...H0.L(0, 0.045, -0.012)).color(0x8a2a2a).bump(0.0018, 90, 'weave').pbr(0.95).paint(0.004, 0.006));
  H0.hd.hard.push(H.sphere(0.018, 8).at(...H0.L(0, 0.1, -0.02)).color(CREAM).pbr(0.95).lod(1));
  faceBoils(H0, rnd, 2); badTeeth(H0, rnd, 3);
  // the pole held low and braced, two-handed, pointing up and out
  const g1 = [-0.12, 0.64, 0.02], dir = norm3([0.08, 0.42, 1]), g0 = add3(g1, mul3(dir, 0.3));
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', Sp = B.Sp(sx);
    const El = sx > 0 ? [0.15, 0.68, 0.12] : [-0.24, 0.66, -0.08], Wr = sx > 0 ? [0.0, 0.73, 0.28] : [-0.15, 0.62, -0.01];
    const A = humanArm(N, nm, 'torso', Sp, El, Wr, { sk, upC: clS, r: [0.036, 0.029, 0.022], bicep: 1.1, axis: dir, g: sx > 0 ? g0 : g1 });
    A.up.prims.push(cuff(lerp3(Sp, El, 0.6), sub3(El, Sp), 0.04, 0.01, c2, 0.004));
    if (sx < 0) {
      const w = N('weapon', 'foreR', g1, { rig: 'weapon', detail: 1 }), a = add3(g1, mul3(dir, -0.45)), b = add3(g1, mul3(dir, 1.45));
      w.hard.push(...stripedPole(a, b, 0.017, RED, CREAM, 'spike'));
      for (const t of [0.95, 1.05]) w.hard.push(orient(H.torus(0.02, 0.005, 10, 4).rot(90, 0, 0), add3(g1, mul3(dir, t)), dir).color(IRON).pbr(0.5, 0.7).lod(1));
      // a scrap of torn striped canvas lashed below the point
      const pq = add3(g1, mul3(dir, 1.25)), pn = N('pennant', 'weapon', pq, { rig: 'pennant', detail: 1 });
      pn.hard.push(H.sheet(0.18, 0.1, 6, 3, (u, v) => [0, (u > 0.7 && v < 0.4 ? 0.02 : 0), Math.sin(u * 4) * 0.02]).rot(0, 90, 0).at(pq[0], pq[1] - 0.06, pq[2] - 0.09).color(RED).pbr(0.9).shade((x, y, z) => (Math.sin(z * 90) > 0 ? rgb(CREAM) : noise3(x * 40, y * 40, z * 40) > 0.62 ? rgb(0x6a6a3a) : null)));
    }
  }
  return { kind: 'troupeB.tentpole', attack: 'thrust', nodes: finish(N.nodes) };
}

/** the ribbon-pole dancer: a grubby white smock, a wilted garland, bells at the knees; a maypole pike in a low lunge */
function ribbonPoleDancer(def, o = {}) {
  const skin = sallow(col(o.skin, PALE), 0.36), smock = mix(col(o.cloth, CREAM), 0xc8c090, 0.25), ribbons = Array.isArray(o.ribbons) && o.ribbons.length ? o.ribbons : [RED, YEL, BLUE];
  const rnd = rng(hashStr((def.id || 'ribbon') + ':ribbon'));
  const sk = poxSkinF(skin), clS = grimeF(smock, 0.9, 0.0014), stock = grimeF(0xe8dcc8, 0.85), shoe = leatherF(0x4a2a1a);
  const N = rigOf();
  const B = humanBody(N, {
    s: 0.97, w: 0.9, hip: 0.98, chest: 0.92, sk, legC: () => stock, foot: { kind: 'boot', len: 0.1, w: 0.03 }, footC: () => shoe,
    torsoC: (r) => (r === 'neck' ? sk : clS), thigh: 0.95, calf: 0.95,
    legs: (sx) => (sx > 0 ? [[0.08, 0.47, 0], [0.09, 0.25, 0.14], [0.085, 0.05, 0.12], [0.085, 0, 0.15]] : [[-0.08, 0.47, 0], [-0.09, 0.27, -0.1], [-0.09, 0.07, -0.2], [-0.09, 0, -0.17]]),
  });
  // bells at the knees on red ribbons; striped stockings below
  for (const lg of B.legs) {
    for (let k = 0; k < 4; k++) lg.lo.prims.push(cuff(lerp3(lg.K, lg.A, 0.22 + k * 0.18), sub3(lg.K, lg.A), 0.032, 0.012, RED, 0.002));
    lg.lo.prims.push(cuff(lerp3(lg.K, lg.A, 0.08), sub3(lg.K, lg.A), 0.04, 0.008, ribbons[1], 0.005));
    for (let k = 0; k < 4; k++) { const a = k * 1.6; lg.lo.hard.push(...bell(add3(lerp3(lg.K, lg.A, 0.1), [Math.sin(a) * 0.04, -0.005, Math.cos(a) * 0.04]), 0.01, BRASS, false).map((h) => h.lod(1))); }
  }
  const tp = B.torso.prims, T = B.torso;
  // the smock: gathered at the neck, flaring to a knee-length skirt, grass-stained and spattered with bile
  tp.push(clS(S.cone(0.23, 0.13, 0.28, 0.03).at(0, 0.42, 0.0).blend(0.06)));
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; tp.push(S.capsule([Math.sin(a) * 0.12, 0.54, Math.cos(a) * 0.1], [Math.sin(a) * 0.21, 0.3, Math.cos(a) * 0.19], 0.012).color(tone(smock, 0, 0, -0.08)).paint(0.008, -0.004)); }
  tp.push(S.cyl(0.24, 0.03).at(0, 0.3, 0).color(PINK).paint(0.004, 0.004));
  for (let i = 0; i < 12; i++) { const [q] = surfaceOf(tp.slice(0, 10))([0, 0.55, 0], rdir(rnd, [1, 1.4, 1])); tp.push(S.sphere(0.015 + rnd() * 0.025).at(...q).color(i % 3 ? 0x8a9a4a : 0x6a5a3a).paint(0.008)); }
  tp.push(S.cyl(0.11, 0.022).at(0, 0.6, 0.0).color(ribbons[0]).paint(0.003, 0.006));
  T.hard.push(H.sheet(0.03, 0.18, 2, 6, (u, v) => [0, 0, Math.sin(v * 5) * 0.012]).at(0.06, 0.5, 0.1).color(ribbons[0]).pbr(0.6).lod(1));
  // the head: hair in a bun, a wilted flower garland, rosy fever cheeks, a sore at the lip
  const H0 = humanHead(N, 'torso', B.neck, { c: [0, 0.935, 0.01], s: 0.96, sk, skin, nose: 'snub', mouth: 'smile', lips: 0xa85a5a, hair: { style: 'bun', col: 0x8a5a2a }, brow: 0x6a4a2a, eye: { iris: 0x4a6a3a } });
  for (const sx of [1, -1]) H0.hd.prims.push(S.sphere(0.014).at(...H0.L(sx * 0.03, -0.018, 0.045)).color(0xc8606a).paint(0.008));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, p = H0.L(Math.sin(a) * 0.06, 0.045 + Math.cos(a * 2) * 0.004, Math.cos(a) * 0.064 - 0.01);
    H0.hd.hard.push(H.sphere(0.011, 7).scale(1, 0.6, 1).at(...p).color([PINK, YEL, 0xd8d0c0, 0x9a6a8a][i % 4]).pbr(0.7));
    H0.hd.hard.push(H.sphere(0.008, 5).at(...add3(p, [0, -0.004, 0.006])).color(0x5a6a2a).pbr(0.8).lod(1));
  }
  for (const k of [0, 1, 2]) H0.hd.hard.push(H.sheet(0.012, 0.14, 1, 5, (u, v) => [0, 0, Math.sin(v * 4 + k) * 0.015]).at(...H0.L(-0.02 + k * 0.02, -0.03, -0.075)).color(ribbons[k % ribbons.length]).pbr(0.6).lod(1));
  faceBoils(H0, rnd, 1);
  // the maypole: braced low, butt by the back foot, the blade high
  const g1 = [-0.1, 0.56, -0.02], dir = norm3([0.08, 0.5, 1]), g0 = add3(g1, mul3(dir, 0.34));
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', Sp = B.Sp(sx);
    const El = sx > 0 ? [0.14, 0.62, 0.12] : [-0.22, 0.62, -0.1], Wr = sx > 0 ? [0.02, 0.69, 0.27] : [-0.13, 0.55, -0.04];
    humanArm(N, nm, 'torso', Sp, El, Wr, { sk, upC: clS, r: [0.03, 0.024, 0.019], handR: 0.02, axis: dir, g: sx > 0 ? g0 : g1 });
    if (sx < 0) {
      const w = N('weapon', 'foreR', g1, { rig: 'weapon', detail: 1 }), a = add3(g1, mul3(dir, -0.5)), b = add3(g1, mul3(dir, 1.5));
      w.hard.push(...stripedPole(a, b, 0.015, RED, CREAM, 'leaf'));
      // a little gilt crown at the top, ribbons streaming from it
      const cr = add3(g1, mul3(dir, 1.35));
      w.hard.push(orient(H.cyl(0.05, 0.035, 0.035, 12, true), cr, dir).color(GOLD).pbr(0.3, 0.9));
      for (let i = 0; i < 6; i++) { const a2 = (i / 6) * Math.PI * 2; w.hard.push(orient(H.cone(0.008, 0.03, 4), add3(cr, [Math.sin(a2) * 0.045, 0.03, Math.cos(a2) * 0.045]), dir).color(GOLD).pbr(0.3, 0.9).lod(1)); }
      for (let i = 0; i < ribbons.length * 2; i++) {
        const c0 = ribbons[i % ribbons.length], a2 = (i / (ribbons.length * 2)) * Math.PI * 2, q = add3(cr, [Math.sin(a2) * 0.04, -0.01, Math.cos(a2) * 0.04]);
        const rb = N(`ribbon${i}`, 'weapon', q, { rig: 'ribbons', detail: 1 });
        const Lr = 0.35 + rnd() * 0.25;
        rb.hard.push(H.sheet(0.022, Lr, 1, 8, (u, v) => [Math.sin((1 - v) * 6 + i) * 0.03 * (1 - v), 0, -(1 - v) * Lr * 0.6 + Math.cos((1 - v) * 4) * 0.02]).rot(0, 90, 0).at(q[0], q[1] - Lr / 2, q[2]).color(c0).pbr(0.6));
      }
      // ribbons wound round the shaft
      for (let k = 0; k < 10; k++) w.hard.push(orient(H.torus(0.017, 0.004, 8, 3).rot(90, 0, 0).rot(20, 0, 0), add3(g1, mul3(dir, 0.6 + k * 0.07)), dir).color(ribbons[k % ribbons.length]).pbr(0.6).lod(1));
    }
  }
  return { kind: 'troupeB.ribbon', attack: 'thrust', nodes: finish(N.nodes) };
}

/** the hoop-hurler: a green striped booth-keeper's apron, sleeve garters, a boater; a stack of edged hoops on the left arm,
 *  one spinning on a finger of the raised right hand; a pegboard of grubby prizes on his back */
function hoopGeo(c, R, axis, color) {
  return [orient(H.torus(R, 0.007, 26, 5).rot(90, 0, 0), c, axis).color(color).pbr(0.3, 0.85).shade(rusty(color, 0.66, 50)),
    orient(H.torus(R + 0.006, 0.0025, 26, 3).rot(90, 0, 0), c, axis).color(0xd8dce0).pbr(0.2, 0.95).lod(1)];
}
function hoopHurler(def, o = {}) {
  const skin = sallow(col(o.skin, PALE)), apron = col(o.cloth, 0x4a7a3a), c2 = col(o.cloth2, GOLD), hoopC = col(o.hoops, GOLD);
  const rnd = rng(hashStr((def.id || 'hoop') + ':hoop'));
  const sk = poxSkinF(skin), clW = grimeF(0xd8d0b8, 0.85), clA = grimeF(apron, 0.85), clT = grimeF(0x3a3430, 0.85), boot = leatherF(0x2a1a12);
  const N = rigOf();
  const B = humanBody(N, {
    s: 1.0, w: 0.98, chest: 1.0, belly: 0.2, sk, legC: () => clT, foot: { kind: 'boot', len: 0.11, w: 0.034 }, footC: () => boot,
    torsoC: (r) => (r === 'neck' ? sk : r === 'pelvis' ? clT : clW),
  });
  const tp = B.torso.prims, T = B.torso;
  // a waistcoat, an apron in green and yellow stripes with a coin pocket, stains
  tp.push(S.ellipsoid(0.135, 0.13, 0.095).at(0, 0.73, -0.005).color(0x5a2a3a).bump(0.0012, 60, 'weave').pbr(0.8).paint(0.006, 0.006));
  tp.push(S.box(0.1, 0.24, 0.2, 0.01).at(0, 0.73, 0.09).color(0xd8d0b8).paint(0.004));
  for (let i = 0; i < 3; i++) T.hard.push(H.sphere(0.006, 6).at(0.055, 0.68 + i * 0.05, 0.105).color(BRASS).pbr(0.3, 0.9).lod(1));
  const ap = (u, v) => [0, 0, Math.sin(u * Math.PI) * 0.04 + (1 - v) * 0.02];
  T.hard.push(H.sheet(0.24, 0.4, 8, 8, ap).at(0, 0.42, 0.12).color(apron).pbr(0.85).shade((x, y, z) => (Math.sin(x * 120) > 0.3 ? rgb(c2) : noise3(x * 30, y * 30, z * 30) > 0.62 ? rgb(0x5a4a2a) : null)));
  T.hard.push(H.box(0.1, 0.06, 0.012, 0.004).at(0, 0.5, 0.165).color(tone(apron, 0, 0, -0.1)).pbr(0.85));
  tp.push(S.cyl(0.125, 0.02).at(0, 0.6, 0.0).color(apron).paint(0.003, 0.006));
  // the pegboard of prizes on his back: a dolly, a bear, a striped stick of rock, a skull-rattle
  const pb = N('board', 'torso', [0, 0.72, -0.13], { detail: 1 });
  pb.hard.push(H.box(0.26, 0.3, 0.02, 0.004).at(0, 0.74, -0.14).color(0xc8a878).pbr(0.7).shade((x, y, z) => (Math.hypot((x * 100) % 4, (y * 100) % 4) < 1 ? rgb(0x3a2a1a) : null)));
  pb.hard.push(H.box(0.28, 0.32, 0.012, 0.003).at(0, 0.74, -0.135).color(RED).pbr(0.7).shade((x, y) => (Math.abs(x) < 0.125 && Math.abs(y - 0.74) < 0.145 ? null : null)));
  pb.hard.push(H.sphere(0.03, 8).at(-0.07, 0.8, -0.165).color(0x8a5a2a).pbr(0.9), H.sphere(0.02, 8).at(-0.07, 0.84, -0.165).color(0x8a5a2a).pbr(0.9));
  pb.hard.push(H.cyl(0.012, 0.012, 0.16, 8).at(0.07, 0.72, -0.165).color(PINK).pbr(0.4).shade(stripes(PINK, CREAM, 2, 60)));
  pb.hard.push(H.sphere(0.025, 8).at(0.0, 0.66, -0.165).color(BONE).pbr(0.5), H.sphere(0.018, 7).at(-0.06, 0.66, -0.165).color(OLIVE).pbr(0.6));
  // the head: boater, mutton chops, a cunning squint, sores
  const H0 = humanHead(N, 'torso', B.neck, { c: [0, 0.95, 0.01], sk, skin, nose: 'long', mouth: 'smile', hair: { style: 'part', col: 0x5a3a20 }, chops: true, facial: 0x5a3a20, brow: 0x5a3a20, eye: { iris: 0x6a5a2a } });
  boater(H0, 0xd8c078, apron, 6);
  faceBoils(H0, rnd, 2);
  // arms: the left forearm threaded with a stack of hoops; the right raised, one hoop spinning on a finger
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', Sp = B.Sp(sx);
    const El = sx > 0 ? [0.2, 0.64, 0.06] : [-0.24, 0.86, 0.04], Wr = sx > 0 ? [0.18, 0.62, 0.24] : [-0.22, 1.04, 0.06];
    const A = humanArm(N, nm, 'torso', Sp, El, Wr, { sk, upC: clW, foC: sk, r: [0.032, 0.026, 0.02], axis: [0, 0, 1], open: sx < 0, curl: 0.6 });
    A.up.prims.push(cuff(lerp3(Sp, El, 0.6), sub3(El, Sp), 0.035, 0.008, RED, 0.004));
    A.fo.prims.push(cuff(El, sub3(Wr, El), 0.034, 0.016, 0xd8d0b8, 0.006));
    if (sx > 0) { for (let k = 0; k < 6; k++) A.fo.hard.push(...hoopGeo(lerp3(El, Wr, 0.3 + k * 0.08), 0.1 - k * 0.002, norm3(add3(sub3(Wr, El), [0.2 * Math.sin(k), 0, 0])), hoopC)); A.fo.hard.forEach((h, i) => { if (i % 2) h.lod(1); }); }
    else {
      const fin = add3(Wr, [0.0, 0.07, 0.01]), hp = N('hoop', 'foreR', fin, { rig: 'hoop', detail: 1 });
      hp.hard.push(...hoopGeo(add3(fin, [0, 0.0, 0.0]), 0.11, [0.2, 1, 0.3], hoopC));
      hp.hard.push(rod(Wr, add3(fin, [0, 0.005, 0]), 0.006, 0.005, 6).color(skin).pbr(0.6));
    }
  }
  return { kind: 'troupeB.hoop', attack: 'shoot', nodes: finish(N.nodes) };
}

// =====================================================================================
//  CRYSTAL-BALL SEER: a hunched old fortune-teller in layered coin-sewn purple shawls, a headscarf, rings and bangles,
//  a long hooked nose; a crystal ball swirling sickly green in both hands; tarot cards fanning from a sleeve; an
//  incense pot smoking at the belt
// =====================================================================================
// rig: torso, head, legs[2], shins[2], arms[2], forearms[2], ball (glows and lifts), smoke (incense)
function fortuneSeer(def, o = {}) {
  const skin = sallow(col(o.skin, 0xc8a890), 0.3), shawl = col(o.cloth, PURP), c2 = col(o.cloth2, GOLD), ballC = col(o.ball, 0x9ad0c0);
  const rnd = rng(hashStr((def.id || 'seer') + ':seer'));
  const sk = poxSkinF(skin), clP = grimeF(shawl, 0.9, 0.0016), clP2 = grimeF(tone(shawl, 0.03, 0, -0.08), 0.9, 0.0016), clR = grimeF(0x3a2a3a, 0.9);
  const N = rigOf();
  const B = humanBody(N, {
    s: 0.92, w: 0.95, chest: 0.95, belly: 0.25, sk, legC: () => clR, foot: { kind: 'boot', len: 0.1, w: 0.032 }, footC: () => leatherF(0x2a1a12),
    torsoC: (r) => (r === 'neck' ? sk : clP), detail: { torso: 0.66, leg: 0.6 },
  });
  B.torso.rot = [16, 0, 0];
  // the skirts: layered to the ground, hung from the hips (on the root, so the legs walk unseen beneath)
  const root = N.nodes.find((n) => n.name === 'root');
  root.detail = 0.55; root.minRes = 16;
  root.prims.push(clR(S.cone(0.2, 0.135, 0.46, 0.03).at(0, 0.27, -0.01)));
  root.prims.push(clP2(S.cone(0.17, 0.14, 0.18, 0.02).at(0, 0.42, 0.0).blend(0.02)));
  for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; root.prims.push(S.capsule([Math.sin(a) * 0.15, 0.48, Math.cos(a) * 0.14], [Math.sin(a) * 0.2, 0.06, Math.cos(a) * 0.19], 0.012).color(0x2a1a2a).paint(0.01, -0.005)); }
  root.prims.push(S.cyl(0.21, 0.03).at(0, 0.05, -0.01).color(0x2a2a1a).tint(0.4, 12).paint(0.02));
  for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2; root.hard.push(H.cyl(0.008, 0.008, 0.002, 7).rot(90, 0, 0).rot(0, a / DEG, 0).at(Math.sin(a) * 0.168, 0.34, Math.cos(a) * 0.166).color(GOLD).pbr(0.25, 0.95).lod(1)); }
  const tp = B.torso.prims, T = B.torso;
  // the shawls: a fringed purple wrap over the shoulders and a second, darker, knotted at the breast
  tp.push(clP(S.ellipsoid(0.2, 0.09, 0.15).at(0, 0.8, -0.01).blend(0.03)));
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
  const H0 = humanHead(N, 'torso', B.neck, { detail: 1.35, c: [0, 0.935, 0.03], s: 0.97, sk, skin, nose: 'hook', mouth: 'open', lips: 0x6a3a3a, hair: { style: 'cap', col: 0x8a8478 }, brow: 0x8a8478, eye: { iris: 0x8ab84a, white: 0xd8d0a0 }, kohl: 0x2a1a2a, earrings: GOLD });
  const L = H0.L;
  H0.hd.prims.push(S.ellipsoid(0.07, 0.068, 0.072).at(...L(0, 0.022, -0.02)).color(c2).bump(0.0012, 80, 'weave').tint(0.2, 20).pbr(0.85).paint(0.005, 0.01));
  H0.hd.prims.push(S.ellipsoid(0.05, 0.06, 0.03).at(...L(0, 0.0, -0.07)).color(c2).pbr(0.85).blend(0.01));
  H0.hd.prims.push(S.torus(0.062, 0.005).rot(-8, 0, 0).at(...L(0, 0.03, -0.004)).color(RED).paint(0.003, 0.005));
  for (let i = 0; i < 9; i++) { const a = -0.9 + i * 0.22; H0.hd.hard.push(H.cyl(0.006, 0.006, 0.0015, 7).rot(90, 0, 0).rot(0, a / DEG, 0).at(...L(Math.sin(a) * 0.066, 0.018, Math.cos(a) * 0.066 - 0.004)).color(GOLD).pbr(0.25, 0.95).lod(1)); }
  H0.hd.hard.push(H.sheet(0.04, 0.1, 2, 4, (u, v) => [0, 0, (1 - v) * 0.02]).at(...L(0.02, -0.05, -0.08)).color(c2).pbr(0.85).lod(1));
  H0.hd.prims.push(S.sphere(0.0045).at(...L(0.024, -0.026, 0.07)).color(0x6a5a3a).blend(0.002));
  faceBoils(H0, rnd, 2); badTeeth(H0, rnd, 3);
  // arms: both cupped round the ball before the breast; bangles and rings; cards fanning from the right cuff
  const BC = [0, 0.66, 0.24];
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', Sp = B.Sp(sx);
    const El = [sx * 0.16, 0.64, 0.08], Wr = [sx * 0.08, 0.62, 0.2];
    const A = humanArm(N, nm, 'torso', Sp, El, Wr, { sk, upC: clP, foC: clP2, r: [0.032, 0.028, 0.017], handR: 0.018, open: true, curl: 0.9, long: 1.5, g: add3(BC, [sx * 0.04, -0.03, 0]) });
    A.fo.prims.push(clP2(S.cone(0.045, 0.03, 0.06).rot(0, 0, 0).at(...lerp3(El, Wr, 0.72)).blend(0.01)));
    for (let k = 0; k < 3; k++) A.fo.hard.push(orient(H.torus(0.02, 0.003, 12, 4).rot(90, 0, 0), lerp3(El, Wr, 0.86 + k * 0.035), sub3(Wr, El)).color(k === 1 ? 0xc8c8c0 : GOLD).pbr(0.25, 0.95).lod(1));
    if (sx < 0) for (let k = 0; k < 5; k++) A.fo.hard.push(orient(H.box(0.022, 0.036, 0.0015, 0.001), add3(lerp3(El, Wr, 0.75), [-0.01, -0.03, 0]), [Math.sin(k * 0.3 - 0.6), -1, 0.2]).color(k % 2 ? 0xe8d8b0 : 0x6a2a6a).pbr(0.7).lod(0));
  }
  const ball = N('ball', 'torso', BC, { rig: 'ball', detail: 1 });
  ball.hard.push(H.sphere(0.07, 26).at(...BC).color(ballC).pbr(0.05, 0.1).shade((x, y, z) => { const r = Math.hypot(x, y, z) || 1, a = Math.atan2(z, x) + y * 40; return Math.sin(a * 2) > 0.4 ? rgb(0xb8f07a) : rgb(mix(ballC, 0x2a5a4a, 0.3 + 0.3 * (y / r))); }).glow(0.25));
  ball.hard.push(H.sphere(0.04, 12).at(...BC).color(0x9ae04a).glow(1.6).pbr(0.4));
  ball.hard.push(H.lathe([[0.001, -0.01], [0.04, -0.015], [0.05, -0.04], [0.035, -0.07], [0.001, -0.07]], 14).at(BC[0], BC[1] - 0.045, BC[2]).color(BRASS).pbr(0.35, 0.85).lod(1));
  return { kind: 'troupeB.seer', attack: 'cast', nodes: finish(N.nodes) };
}

// =====================================================================================
//  BLADDER-BELLY CLOWN: swollen like a veined pig's-bladder balloon straining a yellow polka-dot suit, the belly
//  glowing green and sloshing; a painted grin, a red nose, pink tufts; a squeaky horn and a pin; spindly striped legs
//  in huge shoes. He bursts when he dies.
// =====================================================================================
// rig: torso, head, legs[2], shins[2], arms[2], forearms[2], belly (swells and wobbles), splat (the burst), horn
function bladderClown(def, o = {}) {
  const skin = mix(col(o.skin, 0xe8d8c8), 0xb8b888, 0.25), bellyC = col(o.belly, 0xc8c070), nose = col(o.nose, RED), suit = col(o.cloth, GOLD);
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
  const H0 = humanHead(N, 'torso', B.neck, { c: [0, 0.95, 0.012], sk, skin, nose: 'bulb', noseC: nose, mouth: 'grin', hair: { style: 'bald', col: PINK }, brow: 0x2a1a1a, eye: { iris: 0x6a8a3a, white: 0xd8d0a0 }, paint: { base: 0xf0ece0, grin: true, col: RED, eyes: 0x3a2a6a } });
  for (const sx of [1, -1]) for (let k = 0; k < 4; k++) H0.hd.prims.push(S.sphere(0.022).at(...H0.L(sx * (0.06 + k * 0.004), 0.01 + k * 0.012, -0.02 - k * 0.006)).color(PINK).bump(0.003, 80, 'fur').pbr(0.9).blend(0.008));
  H0.hd.hard.push(H.lathe([[0.001, 0.036], [0.028, 0.034], [0.034, 0.012], [0.034, 0.0], [0.05, -0.002], [0.05, -0.006], [0.001, -0.004]], 16).rot(-6, 0, 14).at(...H0.L(0.01, 0.068, -0.01)).color(0x2a2420).pbr(0.85));
  H0.hd.hard.push(H.sphere(0.009, 8).at(...H0.L(0.04, 0.085, 0.0)).color(CREAM).pbr(0.8).lod(1));
  faceBoils(H0, rnd, 2);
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
//  animation: the foot
// =====================================================================================
/** a gun held at the ready: it sways at rest, steadies to aim, kicks on the shot (atk 0.45), the blast shows and fades */
function gunnerAnim(rig, inner, c, base, opt = {}) {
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
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk;
  const A = rig.arms || [], F = rig.forearms || [];
  const { gait, k, idle } = perfBase(rig, c, base, 5.6, 0.36, 0.6);
  let tx = 0.02 * k + idle * 0.01, ax = Math.sin(t * 0.9 + ph) * 0.03, lz = 0;
  if (a >= 0) {
    tx = keys(a, [[0, 0], [0.35, -0.1], [0.55, 0.25], [1, 0]]);
    ax = keys(a, [[0, 0], [0.35, 0.25], [0.55, -0.35], [1, 0]]);
    lz = keys(a, [[0, 0], [0.35, -0.06], [0.55, 0.16], [1, 0]]);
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
    if (sp) { const e = clamp((c.dead - 0.2) / 0.5); show(sp, burst && c.dead < 1.2, 0.5 + e * 2.2); }
  } else {
    if (bl) { bl.visible = true; bl.scale.set(wob, 2 - wob, wob); }
    if (sp) show(sp, false);
  }
  const hn = one(rig.horn); if (hn) hn.scale.setScalar(a >= 0 ? 1 + 0.2 * bellK(a * 2 % 1) : 1);
  if (dieHeavy(inner, c, s, 0.05, 1.2)) return;
  inner.position.y = k * Math.abs(Math.sin(gait)) * 0.04 * s;
}

// =====================================================================================
//  exports
// =====================================================================================
const guard = (fn) => (def, o) => fn(def || {}, o && typeof o === 'object' ? o : {});
const ALL = { blunderbussBarker, harpoonGunner, tentPolePike, ribbonPoleDancer, hoopHurler, fortuneSeer, bladderClown };
export const bodies = Object.fromEntries(Object.entries(ALL).map(([k, f]) => [k, guard(f)]));
export const animators = { 'troupeB.barker': barkerAnim, 'troupeB.harpoon': harpoonAnim, 'troupeB.tentpole': pikeAnim, 'troupeB.ribbon': pikeAnim, 'troupeB.hoop': hoopAnim, 'troupeB.seer': seerAnim, 'troupeB.bladder': bladderAnim };
