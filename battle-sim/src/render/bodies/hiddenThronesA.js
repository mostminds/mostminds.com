// Signature bodies of three of the Hidden Thrones: the Silverback Throne, the Gossamer Court and the Lantern Commons.
// Every design here is our own.
//
//   bodies.mandrillCharger(def, o)   baboon-kin the size of a mastiff: painted muzzle, mane, bare rump         'ht.mandrill'
//        o: { fur, face (the scarlet stripe), ridge (cobalt cheeks), rump, trim (neck fringe) }
//   bodies.silverbackGuard(def, o)   throne-guard gorilla with a temple door-post for a club                    'ht.silverback'
//        o: { fur, saddle (the silver back), skin (bare chest, face, hands), armor, cloth, trim }
//        A stock `ape` humanoid underneath, so every combat animation applies.
//   bodies.templeIdol(def, o)        a seated ape statue that has stood up; four carved faces on a block head   'ht.idol'
//        o: { stone, moss, gilt, glow }
//   bodies.pixieSwarm(def, o)        a loose ball of a dozen hand-high winged folk about a shared lantern       'ht.pixies'  (flies)
//        o: { skin, wing, cloth, glow, count }
//   bodies.capAncient(def, o)        a walking toadstool on three root-legs, with arms of bundled mycelium      'ht.cap'
//        o: { cap, spot, stem, gill, moss, glow }
//   bodies.thornChampion(def, o)     the queen's champion in grown beetle-shell plate, briar and moth wings     'ht.champion'
//        o: { skin, armor, briar, rose, wing, trim, glow }
//        A stock humanoid underneath.
//   bodies.cricketRider(def, o)      a lantern-folk arbalester on a blind cave cricket                          'ht.cricket'
//        o: { shell, belly, skin, cloth, trim, glow } (the data keys mountType and weapon belong to the engine)
//   bodies.starMole(def, o)          star-nosed mole the size of an ox, in working harness                      'ht.mole'
//        o: { fur, snout, claw, harness, glow }
//   bodies.tunnelWagon(def, o)       narrow six-wheeled battery wagon: two rows of spring-lock crossbows        'ht.wagon'
//        o: { wood, iron, cloth, glass, glow }
//
// Authoring convention (as in youngFolkA.js): one rest-pose space (Y up, facing +Z, feet on y = 0, a man stands 1.0
// tall). Every node records the point it pivots about (`o`); finish() moves its pieces into its own space.
// Crew members are stock humanoids filed as `<tag>_<node>` / `<tag>_<key>` and posed through the shared upper body.
// Rig keys:
//   mandrillCharger  body, neck, head, jaw, legs[4], shins[4] (front L, front R, hind L, hind R), tail[2]
//   silverbackGuard  the humanoid's own
//   templeIdol       torso, head, arms[2], forearms[2], legs[2], shins[2]
//   pixieSwarm       core (the lantern), orbits[], pixies[], wings[]
//   capAncient       torso (the stem), head (the cap), arms[2], forearms[2], legs[3], shins[3], spores[1]
//   thornChampion    the humanoid's own, cloak[2] (the folded moth wings)
//   cricketRider     body, head, antennae[2], legs[6], shins[6] (front, middle, hind; L before R), r_* (the rider)
//   starMole         body, head, star[2], legs[4], shins[4], tail[1]
//   tunnelWagon      body, wheels[6], windlass[2], shutters[2], brake[1], flywheel[1], a_* b_* c_* (the crew)
//   warTortoise      body, neck, head, jaw, legs[4], shins[4], tail[1], howdah[1], turret[1], flash[1], a_* .. e_* (crew)
import * as THREE from 'three';
import { S, H, rgb, noise3, distanceField } from '../sculpt.js';
import { humanoid, poseCarried } from './humanoid.js';
import { proportions } from './anatomy.js';
import { runAnimator } from '../animate.js';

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
const col = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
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
const geoCache = new Map();
function cached(key, make) { if (!geoCache.has(key)) geoCache.set(key, make()); return geoCache.get(key); }

// ---------- nodes ----------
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
  const N = (name, parent, o, extra = {}) => { const n = { name, parent, o, prims: [], hard: [], ...extra }; nodes.push(n); return n; };
  N.nodes = nodes;
  return N;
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
/** a flat ribbon between two rows of 3D points (far stand-ins for wings and sails); the rows may differ in length */
function flatPoly(lead, trail, color) {
  const n = Math.max(lead.length, trail.length), pos = [], idx = [];
  const at = (row, i) => { const f = (i / (n - 1)) * (row.length - 1), j = Math.min(row.length - 2, Math.floor(f)); return lerp3(row[j], row[j + 1], f - j); };
  for (let i = 0; i < n; i++) pos.push(...at(lead, i), ...at(trail, i));
  for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx); g.computeVertexNormals();
  if (g.attributes.normal.getY(0) < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } g.computeVertexNormals(); }
  return H.geo(g).color(color).pbr(0.85);
}
/** eyeball looking along +Z. look: { iris, rim, pupil, white, glow, slit } */
function eyeball(r, look = {}) {
  const iris = rgb(look.iris ?? 0xffc21a), rim = rgb(look.rim ?? 0x5a2a08), pupil = rgb(look.pupil ?? 0x080606), white = rgb(look.white ?? 0x2a1a10);
  const h = H.sphere(1, 14).shade((x, y, z) => {
    if (z < 0.2) return white;
    const d = Math.hypot(x, y);
    if (look.slit ? (Math.abs(x) < 0.1 * (1.15 - Math.abs(y) * 0.9) && Math.abs(y) < 0.56) : d < (look.pupilR ?? 0.3)) return pupil;
    if (d < 0.68) return mixRgb(iris, rim, clamp((d - 0.3) / 0.38));
    return white;
  }).color(look.white ?? 0x2a1a10).pbr(0.12, 0).scale(r);
  if (look.glow) h.glow(look.glow);
  return h;
}
const eyeAt = (p, dir, r, look) => orient(eyeball(r, look).rot(-90, 0, 0), p, dir);
/** a plain twelve-triangle box (planks, shingles, panels: the kit's bevelled box costs twenty times as much) */
const box = (w, h, d) => H.geo(cached('box', () => new THREE.BoxGeometry(1, 1, 1))).scale(w, h, d);
/** a rope or strut through points */
const rope = (pts, r, color, lod = 2, rough = 0.85) => H.tube(pts, r, Math.max(4, pts.length * 3), 5).color(color).pbr(rough).lod(lod);
/** a straight bar from a to b */
function bar(a, b, r, color, seg = 6, rough = 0.8, metal = 0) { const L = len3(sub3(b, a)); return orient(H.cyl(r, r, L, seg).at(0, L / 2, 0), a, sub3(b, a)).color(color).pbr(rough, metal); }
/** a plank from a to b: w across (toward `side`), t thick */
function plank(a, b, w, t, color, side = [1, 0, 0]) { const L = len3(sub3(b, a)); return orient(box(t, L, w).at(0, L / 2, 0), a, sub3(b, a), side).color(color).pbr(0.85).shade((x, y, z) => (noise3(x * 40, y * 9, z * 40) > 0.62 ? tone(color, 0, 0, -0.06) : null)); }

// ---------- crews ----------
/** build a stock humanoid to crew something. f scales it inside the model. */
function makeCrew(def, tag, ro, f = 1) {
  const rdesc = { ...ro, body: 'humanoid', alt: undefined, scale: undefined };
  const desc = humanoid({ id: `${(def && def.id) || 'yf'}:${tag}`, style: ro.style }, rdesc);
  return { desc, P: proportions(rdesc), f, tag };
}
const CREW_DET = { legL: 0.4, legR: 0.4, shinL: 0.4, shinR: 0.4, head: 0.6, handL: 0.36, handR: 0.36, hair: 0.5 };
/**
 * Add a crew member's nodes under parentName (pivot parentO). `at` is where its hip joint sits when riding, or its
 * feet when standing (authoring space); yaw turns it (degrees). Returns the plain values its small rig needs.
 */
function seatCrew(out, C, parentName, parentO, at, opt = {}) {
  const f = C.f, P = C.P, tag = C.tag, det = opt.det ?? 0.5, riding = C.desc.nodes.some((n) => n.name === 'legL' && !n.rig);
  for (const n of C.desc.nodes) {
    if (opt.noLegs && /^(leg|shin)[LR]$/.test(n.name)) continue;
    const m = { ...n, name: n.name === 'root' ? tag : `${tag}_${n.name}` };
    if (n.name === 'root') { m.parent = parentName; m.pos = [at[0] - parentO[0], at[1] - parentO[1] - (riding ? P.hipY * f : 0), at[2] - parentO[2]]; m.rot = [0, opt.yaw || 0, 0]; }
    else { m.parent = n.parent === 'root' ? tag : `${tag}_${n.parent}`; m.pos = mul3(n.pos || [0, 0, 0], f); }
    const rk = n.rig || (/^leg[LR]$/.test(n.name) ? 'legs' : /^shin[LR]$/.test(n.name) ? 'shins' : null);
    if (rk) m.rig = `${tag}_${rk}`; else delete m.rig;
    if (opt.legRot && opt.legRot[n.name]) m.rot = opt.legRot[n.name];
    // a crew member is a fraction of the model on screen: its trim drops out a level sooner, and the smallest is left off
    m.prims = flat(n.prims).map((q) => q.clone().scale(f));
    m.hard = flat(n.hard).filter((q) => !(q.maxLod <= (opt.trim ?? 0) && !q.span)).map((q) => { const c = q.clone().scale(f); if (c.maxLod !== 99) c.maxLod = Math.max(0, c.maxLod - 1); return c; });
    m.detail = (n.detail ?? 1) * (CREW_DET[n.name] ?? 0.5) * (det / 0.5);
    if (n.minRes) m.minRes = n.minRes * 0.5;
    out.push(m);
  }
  const extra = {};
  for (const [k, v] of Object.entries(C.desc)) if (k !== 'nodes' && k !== 'kind' && (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean')) extra[`${tag}_${k}`] = v;
  extra[`${tag}_hold`] = C.desc.hold || 'none';
  extra[`${tag}_attack`] = C.desc.attack || 'swing';
  return extra;
}
const _subs = new WeakMap();
const ONE = new Set(['torso', 'head']);
/** the crew member `tag` as a rig of its own: torso, head, arms, forearms, hands, weapon, legs, shins and its plain values */
function crewRig(rig, tag) {
  let m = _subs.get(rig);
  if (!m) _subs.set(rig, m = {});
  if (m[tag]) return m[tag];
  const sub = { v2: true }, pre = `${tag}_`;
  for (const k of Object.keys(rig)) if (k.startsWith(pre)) { const kk = k.slice(pre.length), v = rig[k]; sub[kk] = Array.isArray(v) && ONE.has(kk) ? v[0] : v; }
  sub.kind = 'crew';
  return (m[tag] = sub);
}
const _cu = {};
/** stock upper body for one crew member: its blow when `atk` >= 0, the weapon carried as a humanoid carries it */
function poseCrew(rig, tag, c, base, atk, opt = {}) {
  const sub = crewRig(rig, tag);
  if (!sub.torso || !sub.arms) return sub;
  const dead = c.dead > 0;
  _cu.t = c.t; _cu.phase = (c.phase || 0) + (opt.phase || 0); _cu.dead = c.dead; _cu.flying = false; _cu.moving = false; _cu.atk = dead ? -1 : atk;
  base.cur.vr = null;
  base.upperBody(sub, _cu);
  poseCarried(sub, _cu, base, sub.hold || 'none', !!opt.oneHand);
  if (dead) { const e = smooth(c.dead * 2); sub.torso.rotation.x += (opt.slump ?? 0.7) * e; if (sub.head) sub.head.rotation.x += 0.4 * e; }
  return sub;
}

// ---------- animation helpers ----------
const sgn = (w, i) => ((w.userData.rest?.[3] ?? (i ? -1 : 1)) >= 0 ? 1 : -1);
const bellK = (k) => Math.sin(clamp(k) * Math.PI);
const one = (x) => (Array.isArray(x) ? x[0] : x);

// ---------- shared pieces ----------
/** a two-part limb: `up` from J to K, `lo` from K on through the remaining points; returns [up, lo] */
function limb2(N, names, parent, rigs, pts, radii, skin, opt = {}) {
  const [J, K, ...rest] = pts;
  const up = N(names[0], parent, J, { rig: rigs[0], detail: opt.detail ?? 0.6, minRes: opt.minRes ?? 18 });
  up.prims.push(skin(S.sphere(radii[0] * 1.04).at(...J)), skin(S.capsule(J, K, radii[0], radii[1]).blend(0.03)), skin(S.sphere(radii[1] * 1.03).at(...K).blend(0.02)));
  const lo = N(names[1], names[0], K, { rig: rigs[1], detail: opt.detail ?? 0.6, minRes: opt.minRes2 ?? opt.minRes ?? 22 });
  lo.prims.push(skin(S.sphere(radii[1]).at(...K)));
  let a = K;
  rest.forEach((b, i) => { lo.prims.push(skin(S.capsule(a, b, radii[i + 1], radii[i + 2]).blend(0.02))); a = b; });
  if (opt.color != null) {
    const rods = [bar(J, K, (radii[0] + radii[1]) * 0.5, opt.color, 5), bar(K, rest[rest.length - 1], (radii[1] + radii[radii.length - 1]) * 0.5, opt.color, 5)];
    for (const h of rods) { if (opt.rodFrom != null) h.from(opt.rodFrom); else h.far(); }
    up.hard.push(rods[0]); lo.hard.push(rods[1]);
  }
  return [up, lo];
}
/** a hooded lamp hanging from p (its top): brass cap and base, a glowing body */
function hoodLamp(p, r, glowC, brass = 0x8a6a2a) {
  const lit = mix(glowC, 0xff7a10, 0.45);
  return [
    H.cyl(r * 0.82, r, r * 2.1, 8).at(p[0], p[1] - r * 1.9, p[2]).color(lit).glow(1.8).pbr(0.4),
    H.cone(r * 1.3, r * 1.1, 8).at(p[0], p[1] - r * 0.4, p[2]).color(brass).pbr(0.4, 0.8),
    H.cyl(r * 1.12, r * 1.12, r * 0.28, 8).at(p[0], p[1] - r * 3.05, p[2]).color(brass).pbr(0.4, 0.8).lod(2),
    H.torus(r * 0.36, r * 0.1, 8, 5).at(p[0], p[1] + r * 0.3, p[2]).color(brass).pbr(0.4, 0.8).lod(1),
  ];
}
const octa = () => H.geo(cached('octa', () => new THREE.OctahedronGeometry(1, 0)));

// =====================================================================================
//  PAINTED MANDRILL CHARGER
// =====================================================================================
function mandrillCharger(def, o = {}) {
  const furC = col(o.fur, 0x5a4a36), faceC = col(o.face, 0xc8342a), ridge = col(o.ridge, 0x3a7ad8), rump = col(o.rump, 0xb86ac8), trim = col(o.trim, 0xe0a82a);
  const furD = tone(furC, 0, 0, -0.08), furL = mix(furC, 0xe0d2a8, 0.5), bare = 0x2c2624, beard = 0xe8b030, bone = 0xe8dcc0;
  const fur = (q, c = furC, amp = 0.008) => q.color(c).bump(amp, 36, 'fur').tint(0.2, 20).pbr(0.9);
  const sk = (q, c = bare) => q.color(c).tint(0.1, 20).pbr(0.55);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const HIP = [0, 0.5, -0.3];
  const body = N('body', 'root', HIP, { rig: 'body', detail: 0.5 });
  {
    const p = body.prims;
    p.push(fur(S.ellipsoid(0.18, 0.21, 0.24).at(0, 0.57, 0.2)));
    p.push(fur(S.ellipsoid(0.17, 0.15, 0.2).at(0, 0.69, 0.22).blend(0.06), furD, 0.014));
    p.push(fur(S.ellipsoid(0.15, 0.16, 0.26).at(0, 0.53, -0.06).blend(0.08)));
    p.push(fur(S.ellipsoid(0.135, 0.145, 0.17).at(0, 0.5, -0.3).blend(0.07)));
    p.push(S.ellipsoid(0.11, 0.07, 0.3).at(0, 0.42, 0.0).color(furL).paint(0.05));
    // a cape of long fur over the shoulders
    for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.42; p.push(fur(S.capsule([Math.sin(a) * 0.12, 0.71 + Math.cos(a) * 0.05, 0.28], [Math.sin(a) * 0.175, 0.55 + Math.cos(a) * 0.05, 0.04], 0.046, 0.018).blend(0.02), i % 2 ? furD : furC, 0.012)); }
    // the bare rump: lilac pads in a rim of blue
    p.push(S.ellipsoid(0.1, 0.105, 0.07).at(0, 0.5, -0.44).color(ridge).pbr(0.5).paint(0.02));
    p.push(...S.mirrorX([S.ellipsoid(0.05, 0.066, 0.05).at(0.042, 0.5, -0.465).color(rump).pbr(0.45).paint(0.012, 0.005)]));
    body.hard.push(H.sphere(0.07, 8).scale(1.3, 1.35, 0.5).at(0, 0.5, -0.455).color(rump).pbr(0.5).far());
  }
  const NO = [0, 0.64, 0.34], HO = [0, 0.76, 0.5], HK = 1.24;
  const neck = N('neck', 'body', NO, { rig: 'neck', detail: 0.55 });
  {
    neck.prims.push(fur(S.sphere(0.13).at(...NO)), fur(S.capsule(NO, HO, 0.13, 0.105).blend(0.04)));
    neck.prims.push(fur(S.capsule(add3(NO, [0, 0.1, -0.04]), add3(HO, [0, 0.07, -0.05]), 0.07, 0.05).blend(0.03), furD, 0.014));
    const ax = norm3(sub3(HO, NO)), u = [1, 0, 0], v = cross3(ax, u);
    const ring = (a, r, t) => add3(lerp3(NO, HO, t), add3(mul3(u, Math.sin(a) * r), mul3(v, Math.cos(a) * r)));
    // the mane: a ruff of paler fur swept back from the cheeks
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2 + 0.35; if (Math.cos(a) < -0.75) continue; neck.prims.push(fur(S.capsule(ring(a, 0.1, 0.95), ring(a, 0.19, 0.2), 0.042, 0.014).blend(0.02), i % 2 ? furL : furC, 0.014)); }
    // a turmeric fringe round the neck and a bone throat-guard under it
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, out = add3(mul3(u, Math.sin(a)), mul3(v, Math.cos(a)));
      neck.hard.push(orient(box(0.05, 0.1, 0.008).at(0, 0.05, 0), ring(a, 0.132, 0.1), norm3(add3(out, mul3(ax, -1.2))), out).color(i % 2 ? trim : tone(trim, 0, 0, -0.1)).pbr(0.9).lod(2));
    }
    neck.hard.push(H.torus(0.134, 0.012, 14, 6).rot(90, 0, 0).rot(Math.atan2(ax[1], ax[2]) / DEG * -1, 0, 0).at(...lerp3(NO, HO, 0.12)).color(tone(trim, 0, 0, -0.16)).pbr(0.85));
    for (let j = 0; j < 3; j++) {
      const pts = []; for (let b = -1.25; b <= 1.26; b += 0.25) pts.push(ring(Math.PI + b, 0.142 - j * 0.01, 0.34 + j * 0.2));
      neck.hard.push(H.tube(pts, 0.014 - j * 0.002, 12, 5).color(bone).pbr(0.45).lod(2));
    }
    for (const sx of [1, -1]) neck.hard.push(spike(ring(Math.PI + sx * 1.3, 0.14, 0.3), norm3(add3(mul3(ax, 1), [sx * 0.3, -0.3, 0])), 0.07, 0.011, bone, [0, -1, 0], 0.3).lod(1));
  }
  const head = N('head', 'neck', HO, { rig: 'head', detail: 0.8 });
  {
    const p = head.prims;
    p.push(fur(S.ellipsoid(0.094, 0.09, 0.1).at(0, 0.79, 0.55)));
    p.push(fur(S.capsule([-0.05, 0.852, 0.628], [0.05, 0.852, 0.628], 0.03).blend(0.014), furD));
    p.push(fur(S.capsule([0, 0.87, 0.6], [0, 0.86, 0.46], 0.03, 0.02).blend(0.02), furD, 0.014));
    p.push(sk(S.capsule([0, 0.762, 0.62], [0, 0.7, 0.86], 0.056, 0.048).blend(0.022)));
    p.push(...S.mirrorX([fur(S.ellipsoid(0.04, 0.075, 0.07).rot(0, 0, 14).at(0.092, 0.745, 0.53).blend(0.03), furL, 0.012)]));
    p.push(...S.mirrorX([sk(S.ellipsoid(0.01, 0.022, 0.018).at(0.094, 0.805, 0.52).blend(0.008), 0x4a3a36)]));
    // the painted muzzle: ridged cobalt cheeks either side of a scarlet stripe
    p.push(...S.mirrorX([S.ellipsoid(0.026, 0.034, 0.1).rot(15, 0, 0).at(0.046, 0.752, 0.755).color(ridge).pbr(0.45).bump(0.006, 70, 'ridges').blend(0.012)]));
    p.push(S.capsule([0, 0.816, 0.662], [0, 0.746, 0.885], 0.019, 0.024).color(faceC).pbr(0.4).blend(0.008));
    p.push(S.ellipsoid(0.036, 0.026, 0.03).at(0, 0.725, 0.895).color(faceC).pbr(0.35).blend(0.012));
    p.push(...S.mirrorX([S.sphere(0.01).at(0.016, 0.722, 0.922).cut(0.003).color(0x3a0c0a)]));
    p.push(S.ellipsoid(0.05, 0.012, 0.11).at(0, 0.668, 0.77).color(0x5a1c1a).pbr(0.4).paint(0.006));
    head.hard.push(...H.mirrorX([eyeAt([0.041, 0.812, 0.648], [0.25, 0.05, 1], 0.02, { iris: 0xd89a2a, rim: 0x5a2a08, white: 0x2a1a10 }).lod(2)]));
    for (const sx of [1, -1]) head.hard.push(spike([sx * 0.036, 0.69, 0.845], [sx * 0.08, -1, 0.12], 0.085, 0.013, bone, [0, 0, 1], 0.22));
    for (let i = 0; i < 6; i++) { const sx = i % 2 ? 1 : -1, z = 0.7 + Math.floor(i / 2) * 0.045; head.hard.push(spike([sx * 0.04, 0.685, z], [0, -1, 0], 0.018, 0.007, bone, [0, 0, 1], 0.1).lod(1)); }
  }
  const jaw = N('jaw', 'head', [0, 0.725, 0.6], { rig: 'jaw', detail: 1.0 });
  {
    jaw.prims.push(sk(S.capsule([0, 0.705, 0.62], [0, 0.655, 0.835], 0.044, 0.032)));
    jaw.prims.push(S.ellipsoid(0.032, 0.012, 0.09).at(0, 0.69, 0.75).color(0x8a2a26).pbr(0.4).paint(0.006));
    // the yellow beard
    jaw.prims.push(fur(S.capsule([0, 0.655, 0.76], [0, 0.55, 0.72], 0.042, 0.012).blend(0.02), beard, 0.012));
    jaw.prims.push(...S.mirrorX([fur(S.capsule([0.03, 0.67, 0.68], [0.045, 0.575, 0.64], 0.032, 0.01).blend(0.02), tone(beard, 0, 0, -0.06), 0.012)]));
    for (const sx of [1, -1]) jaw.hard.push(spike([sx * 0.028, 0.675, 0.82], [sx * 0.1, 1, 0.1], 0.05, 0.01, bone, [0, 0, 1], 0.2).lod(2));
  }
  // a big head for the body: everything forward of the neck is grown about the head's pivot
  for (const n of [head, jaw]) { for (const q of n.prims) q.at(-HO[0], -HO[1], -HO[2]).scale(HK).at(...HO); for (const q of n.hard) q.at(-HO[0], -HO[1], -HO[2]).scale(HK, HK, HK).at(...HO); }
  jaw.o = add3(HO, mul3(sub3(jaw.o, HO), HK));
  // limbs: long and lean, with bare dark hands and feet
  const legs = [];
  for (const sx of [1, -1]) {
    const sd = sx > 0 ? 'L' : 'R', X = sideX(sx);
    const [, lo] = limb2(N, [`legF${sd}`, `shinF${sd}`], 'body', ['legs', 'shins'], [X([0.125, 0.6, 0.27]), X([0.135, 0.33, 0.21]), X([0.135, 0.055, 0.27])], [0.068, 0.045, 0.031], fur, { color: furC, detail: 0.46 });
    lo.prims.push(sk(S.ellipsoid(0.036, 0.023, 0.06).at(sx * 0.135, 0.025, 0.305).blend(0.016)));
    for (let i = 0; i < 4; i++) lo.prims.push(sk(S.sphere(0.013).at(sx * 0.135 + (i - 1.5) * 0.017, 0.019, 0.357).blend(0.006)));
    legs.push(lo);
  }
  for (const sx of [1, -1]) {
    const sd = sx > 0 ? 'L' : 'R', X = sideX(sx);
    const [up, lo] = limb2(N, [`legH${sd}`, `shinH${sd}`], 'root', ['legs', 'shins'], [X([0.105, 0.5, -0.3]), X([0.13, 0.3, -0.19]), X([0.126, 0.16, -0.37]), X([0.126, 0.05, -0.32])], [0.086, 0.05, 0.034, 0.03], fur, { color: furC, detail: 0.46 });
    up.prims.push(fur(S.ellipsoid(0.06, 0.09, 0.08).at(sx * 0.11, 0.44, -0.27).blend(0.03)));
    lo.prims.push(sk(S.ellipsoid(0.03, 0.02, 0.07).at(sx * 0.126, 0.022, -0.275).blend(0.014)));
    for (let i = 0; i < 4; i++) lo.prims.push(sk(S.sphere(0.011).at(sx * 0.126 + (i - 1.5) * 0.014, 0.016, -0.212).blend(0.006)));
  }
  // a short tail, carried high
  const TP = [[0, 0.57, -0.44], [0, 0.71, -0.5], [0, 0.735, -0.62]];
  for (let i = 0; i < 2; i++) {
    const n = N(`tail${i}`, i ? 'tail0' : 'body', TP[i], { rig: 'tail', detail: 0.6, minRes: 22 });
    n.prims.push(fur(S.sphere(0.03 - i * 0.006).at(...TP[i])), fur(S.capsule(TP[i], TP[i + 1], 0.03 - i * 0.006, 0.022 - i * 0.006).blend(0.01)));
    n.hard.push(bar(TP[i], TP[i + 1], 0.024, furC, 5).far());
  }
  return { kind: 'ht.mandrill', attack: 'bite', nodes: finish(N.nodes) };
}

function mandrillAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk, dead = c.dead > 0;
  const k = c.moving && !dead ? 1 : 0, g = t * 11 + ph, idle = Math.sin(t * 1.5 + ph);
  const L = rig.legs || [], Sh = rig.shins || [];
  // a bounding gallop: the forelegs reach together, then the hind legs drive
  for (let i = 0; i < L.length; i++) {
    const front = i < 2, f = g + (front ? 0 : 2.5) + (i % 2 ? 0.4 : 0);
    R(L[i], -Math.sin(f) * (front ? 0.78 : 0.62) * k);
    R(Sh[i], Math.max(0, Math.cos(f)) * (front ? 1.0 : 0.7) * k);
  }
  let rear = 0, lunge = 0, jaw = 0.04 + 0.04 * Math.max(0, idle), hx = 0;
  if (a >= 0 && !dead) {
    // rears, slaps the ground, lunges with the teeth
    rear = keys(a, [[0, 0], [0.26, 1], [0.4, 0.9], [0.5, -0.14], [0.62, 0], [1, 0]]);
    lunge = keys(a, [[0, 0], [0.5, -0.04], [0.68, 0.26], [0.84, 0.2], [1, 0]]);
    jaw = keys(a, [[0, 0.05], [0.24, 0.85], [0.5, 0.45], [0.66, 0.95], [0.82, 0.1], [1, 0.04]]);
    hx = keys(a, [[0, 0], [0.26, 0.3], [0.5, 0.2], [0.68, -0.28], [1, 0]]);
    const up = Math.max(0, rear);
    R(L[0], -0.9 * up); R(L[1], -1.15 * up); R(Sh[0], 1.0 * up); R(Sh[1], 0.7 * up);
  }
  R(rig.body, -0.62 * rear + k * Math.sin(g + 0.6) * 0.1, 0, 0);
  R(rig.neck, 0.4 * Math.max(0, rear) + hx * 0.5 - k * Math.sin(g + 0.6) * 0.06, Math.sin(t * 0.6 + ph * 2) * 0.16 * (1 - k) * (a >= 0 ? 0 : 1));
  R(rig.head, hx * 0.5 - jaw * 0.22 + idle * 0.03, Math.sin(t * 0.6 + ph * 2) * 0.1 * (1 - k) * (a >= 0 ? 0 : 1));
  R(rig.jaw, jaw * 0.75);
  (rig.tail || []).forEach((q, i) => R(q, Math.sin(t * 3 + ph + i) * 0.12 + 0.3 * Math.max(0, rear), Math.sin(t * 2.2 + ph - i * 0.6) * 0.15, 0));
  inner.position.z = lunge * s;
  if (dead) { base.die(inner, c, true); const e = Math.min(1, c.dead * 2); L.forEach((l, i) => R(l, (i < 2 ? -0.5 : 0.4) * e)); R(rig.jaw, 0.4 * e); }
  else { inner.rotation.z = 0; inner.rotation.x = 0; inner.position.y = k * Math.abs(Math.sin(g)) * 0.05 * s; }
}

// =====================================================================================
//  STAR-SNOUT DELVER
// =====================================================================================
function starMole(def, o = {}) {
  const furC = col(o.fur, 0x4a4650), snout = col(o.snout, 0xe8a0a8), clawC = col(o.claw, 0xe8dcc0), harness = col(o.harness, 0x3a4a6a), glow = col(o.glow, 0xffc04a);
  const furD = tone(furC, 0, 0, -0.07), furL = tone(furC, 0, -0.02, 0.09), pink = mix(snout, 0xb87a80, 0.4), brass = 0x9a7a30, wood = 0x5a4634;
  const rnd = rng(hashStr((def.id || 'mole') + ':mole'));
  const fur = (q, c = furC) => q.color(c).bump(0.0045, 52, 'fur').tint(0.16, 14).pbr(0.82);
  const sk = (q, c = pink) => q.color(c).tint(0.12, 24).pbr(0.5);
  const lea = (q, c = harness) => q.color(c).tint(0.1, 40).pbr(0.75);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const HIP = [0, 0.26, -0.36];
  const body = N('body', 'root', HIP, { rig: 'body', detail: 0.55 });
  {
    const p = body.prims;
    p.push(fur(S.ellipsoid(0.25, 0.225, 0.36).at(0, 0.31, -0.05)));
    p.push(fur(S.ellipsoid(0.245, 0.215, 0.23).at(0, 0.32, 0.24).blend(0.08)));
    p.push(fur(S.ellipsoid(0.225, 0.2, 0.2).at(0, 0.29, -0.36).blend(0.08)));
    p.push(fur(S.ellipsoid(0.16, 0.08, 0.2).at(0, 0.5, 0.2).blend(0.06), furD));
    p.push(S.ellipsoid(0.17, 0.08, 0.5).at(0, 0.12, 0).color(furL).paint(0.05));
    // working harness: two girths, a spine strap, a breast-band
    for (const z of [0.1, -0.24]) p.push(lea(S.cyl(0.4, 0.06, 0).rot(90, 0, 0).at(0, 0.31, z)).paint(0.003, 0.007));
    p.push(lea(S.box(0.06, 0.8, 0.4, 0).at(0, 0.4, -0.07)).paint(0.003, 0.007));
    p.push(lea(S.cyl(0.4, 0.05, 0).rot(90, 0, 0).rot(-38, 0, 0).at(0, 0.3, 0.33)).paint(0.003, 0.006));
    for (const z of [0.1, -0.24]) for (const sx of [1, -1]) body.hard.push(H.torus(0.022, 0.006, 10, 5).rot(0, 90, 0).rot(0, 0, sx * -36).at(sx * 0.2, 0.455, z).color(brass).pbr(0.35, 0.9).lod(1));
    // the lamp on the withers
    body.hard.push(H.tube([[0, 0.52, 0.16], [0, 0.72, 0.15], [0, 0.78, 0.2], [0, 0.77, 0.26]], 0.011, 10, 5).color(0x3a3430).pbr(0.6, 0.6));
    body.hard.push(...hoodLamp([0, 0.765, 0.26], 0.03, glow));
    // tool panniers
    for (const sx of [1, -1]) {
      p.push(S.box(0.1, 0.17, 0.26, 0.02).rot(0, 0, sx * -14).at(sx * 0.265, 0.36, -0.07).color(wood).tint(0.2, 30).pbr(0.85).blend(0.006));
      p.push(lea(S.box(0.11, 0.035, 0.27, 0.01).rot(0, 0, sx * -14).at(sx * 0.248, 0.445, -0.07).blend(0.004)));
      p.push(lea(S.box(0.2, 0.2, 0.03, 0).rot(0, 0, sx * -14).at(sx * 0.27, 0.36, -0.07)).paint(0.003, 0.004));
      body.hard.push(bar([sx * 0.25, 0.42, -0.14], [sx * 0.31, 0.68, -0.2], 0.01, 0x7a6248, 5).lod(2), box(0.012, 0.07, 0.085).rot(-12, 0, sx * -12).at(sx * 0.315, 0.7, -0.205).color(0x7a8690).pbr(0.4, 0.9).lod(2));
      body.hard.push(bar([sx * 0.25, 0.42, 0.0], [sx * 0.3, 0.64, 0.05], 0.01, 0x7a6248, 5).lod(2), bar([sx * 0.3, 0.64, -0.02], [sx * 0.3, 0.645, 0.13], 0.011, 0x7a8690, 5, 0.4, 0.9).lod(2));
    }
  }
  const HO = [0, 0.3, 0.4];
  const head = N('head', 'body', HO, { rig: 'head', detail: 0.7 });
  {
    const p = head.prims;
    p.push(fur(S.sphere(0.19).at(0, 0.3, 0.4)), fur(S.capsule([0, 0.3, 0.42], [0, 0.225, 0.7], 0.17, 0.07).blend(0.05)));
    p.push(sk(S.capsule([0, 0.235, 0.66], [0, 0.215, 0.75], 0.066, 0.05).blend(0.02)));
    p.push(...S.mirrorX([S.sphere(0.012).at(0.02, 0.215, 0.795).cut(0.004).color(0x5a2a30)]));
    p.push(S.ellipsoid(0.07, 0.01, 0.1).at(0, 0.175, 0.62).color(0x3a2a2e).paint(0.004, -0.004));
    // whiskers of pale bristle where the eyes would be
    for (const sx of [1, -1]) for (let i = 0; i < 3; i++) head.hard.push(H.tube([[sx * 0.1, 0.27 + i * 0.02, 0.6], [sx * (0.2 + i * 0.01), 0.26 + i * 0.035, 0.68]], 0.0022, 3, 3).color(0xd8d0c8).pbr(0.6).lod(0));
  }
  // the star: twenty-two fleshy rays round the nostrils, in two interleaved sets that never stop moving
  const SO = [0, 0.214, 0.765];
  for (let j = 0; j < 2; j++) {
    const st = N(`star${j}`, 'head', SO, { rig: 'star' });
    for (let i = j; i < 22; i += 2) {
      const a = (i / 22) * Math.PI * 2, len = 0.085 + rnd() * 0.035 - (Math.abs(Math.sin(a)) < 0.3 ? 0.03 : 0), cs = Math.cos(a), sn = Math.sin(a);
      const pt = (r, z, w = 0) => [SO[0] + cs * r - sn * w, SO[1] + sn * r + cs * w, SO[2] + z];
      st.hard.push(H.tube([pt(0.034, 0), pt(0.034 + len * 0.5, 0.03, (rnd() - 0.5) * 0.02), pt(0.034 + len, 0.022 + rnd() * 0.03, (rnd() - 0.5) * 0.03)], [0.0125, 0.0105, 0.005], 6, 5).color(i % 3 ? snout : tone(snout, 0, 0.04, -0.06)).pbr(0.42).lod(2));
    }
    if (!j) st.hard.push(H.sphere(0.07, 8).scale(1.5, 1.5, 0.4).at(SO[0], SO[1], SO[2] + 0.02).color(snout).pbr(0.45).from(3));
  }
  // forelegs: short arms and huge outward-turned spades with ivory claws; small hind feet
  for (const sx of [1, -1]) {
    const sd = sx > 0 ? 'L' : 'R', X = sideX(sx);
    const [, lo] = limb2(N, [`legF${sd}`, `shinF${sd}`], 'body', ['legs', 'shins'], [X([0.2, 0.25, 0.27]), X([0.33, 0.17, 0.31]), X([0.4, 0.09, 0.38])], [0.1, 0.075, 0.06], fur, { color: furC, detail: 0.6 });
    const palm = X([0.43, 0.065, 0.42]);
    lo.prims.push(sk(S.ellipsoid(0.105, 0.036, 0.1).rot(0, sx * 30, sx * -16).at(...palm).blend(0.03)));
    for (let i = 0; i < 5; i++) {
      const a = (i - 2) * 0.36 + 0.5, d = norm3([sx * Math.sin(a), -0.16, Math.cos(a)]), b = add3(palm, mul3(d, 0.08));
      lo.prims.push(sk(S.sphere(0.024).at(...b).blend(0.012)));
      lo.hard.push(spike(b, d, 0.135 - Math.abs(i - 2) * 0.014, 0.022, clawC, [0, -1, 0], 0.22, 1.5));
    }
  }
  for (const sx of [1, -1]) {
    const sd = sx > 0 ? 'L' : 'R', X = sideX(sx);
    const [, lo] = limb2(N, [`legH${sd}`, `shinH${sd}`], 'root', ['legs', 'shins'], [X([0.17, 0.22, -0.34]), X([0.25, 0.14, -0.27]), X([0.26, 0.05, -0.24])], [0.1, 0.07, 0.05], fur, { color: furC });
    lo.prims.push(sk(S.ellipsoid(0.055, 0.025, 0.085).at(sx * 0.265, 0.026, -0.19).blend(0.02)));
    for (let i = 0; i < 4; i++) lo.hard.push(spike([sx * 0.265 + (i - 1.5) * 0.026, 0.022, -0.12], [(i - 1.5) * 0.12, -0.1, 1], 0.045, 0.011, clawC, [0, -1, 0], 0.2).lod(1));
  }
  const tail = N('tail0', 'body', [0, 0.25, -0.52], { rig: 'tail', detail: 0.55, minRes: 20 });
  tail.prims.push(fur(S.sphere(0.07).at(0, 0.25, -0.52)), sk(S.capsule([0, 0.25, -0.54], [0, 0.2, -0.76], 0.055, 0.02).blend(0.03), pink).bump(0.004, 50, 'scales'));
  return { kind: 'ht.mole', attack: 'slam', nodes: finish(N.nodes) };
}

function moleAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk, dead = c.dead > 0;
  const k = c.moving && !dead ? 1 : 0, g = t * 7 + ph, idle = Math.sin(t * 1.2 + ph);
  const L = rig.legs || [], Sh = rig.shins || [];
  for (let i = 0; i < L.length; i++) {
    const sg = sgn(L[i], i % 2), f = g + (i === 0 || i === 3 ? 0 : Math.PI);
    R(L[i], -Math.sin(f) * 0.4 * k, sg * Math.sin(f) * 0.3 * k, sg * Math.max(0, -Math.cos(f)) * 0.25 * k);
    R(Sh[i], Math.max(0, Math.cos(f)) * 0.3 * k);
  }
  let rear = 0, hx = idle * 0.04;
  if (a >= 0 && !dead) {
    // rears, and brings both digging hands down
    rear = keys(a, [[0, 0], [0.36, 1], [0.48, 1], [0.6, -0.12], [0.76, 0], [1, 0]]);
    const up = Math.max(0, rear), reach = keys(a, [[0, 0], [0.36, 1], [0.48, 1.1], [0.6, -0.3], [1, 0]]);
    for (const i of [0, 1]) { const sg = sgn(L[i], i); R(L[i], -1.1 * reach, 0, sg * 0.5 * up); R(Sh[i], -0.5 * up); }
    hx = -0.3 * up;
  }
  R(rig.body, -0.55 * rear, Math.sin(g) * 0.07 * k, Math.sin(g) * 0.04 * k);
  R(rig.head, hx + 0.35 * Math.max(0, rear), Math.sin(t * 0.9 + ph * 2) * 0.22 * (a >= 0 ? 0.2 : 1), 0);
  (rig.star || []).forEach((q, i) => { const w = Math.sin(t * (9 + i * 3) + ph + i * 2); R(q, 0, 0, (i ? -1 : 1) * (t * 0.7 + w * 0.12)); q.scale.setScalar(dead ? 0.8 : 1 + 0.12 * Math.sin(t * 13 + i * 2.6 + ph)); });
  (rig.tail || []).forEach((q) => R(q, 0, Math.sin(g * 0.5) * 0.2 * k + idle * 0.1, 0));
  if (dead) { base.die(inner, c, true); const e = Math.min(1, c.dead * 2); L.forEach((l, i) => R(l, 0, 0, sgn(l, i % 2) * -0.3 * e)); }
  else { inner.rotation.z = 0; inner.rotation.x = 0; inner.position.y = k * Math.abs(Math.sin(g)) * 0.012 * s; }
  inner.position.z = (a >= 0 && !dead ? keys(a, [[0, 0], [0.5, 0], [0.62, 0.1], [1, 0]]) : 0) * s;
}

// =====================================================================================
//  CRICKET-BACK BOLT-RIDER
// =====================================================================================
function cricketRider(def, o = {}) {
  const shell = col(o.shell, 0xb8b0a0), belly = col(o.belly, 0xe8e0d0), glow = col(o.glow, 0xffc04a), cloth = col(o.cloth, 0x3a4a6a), trim = col(o.trim, 0xffc04a);
  const shD = tone(shell, 0, 0.02, -0.12), shL = mix(shell, 0xfff4e0, 0.45), leather = 0x4a3a2c, brass = 0x9a7a30;
  const sh = (q, c = shell) => q.color(c).tint(0.14, 16).pbr(0.3, 0.05).glow(0.06);
  const lea = (q, c = leather) => q.color(c).tint(0.12, 40).pbr(0.8);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const BO = [0, 0.42, 0];
  const body = N('body', 'root', BO, { rig: 'body', detail: 0.48 });
  {
    const p = body.prims;
    p.push(sh(S.ellipsoid(0.15, 0.135, 0.18).at(0, 0.46, 0.2)));
    p.push(sh(S.ellipsoid(0.165, 0.185, 0.3).at(0, 0.49, -0.14).blend(0.04)));
    p.push(sh(S.ellipsoid(0.11, 0.11, 0.16).at(0, 0.42, -0.42).blend(0.05)));
    p.push(S.ellipsoid(0.12, 0.06, 0.5).at(0, 0.33, -0.06).color(belly).pbr(0.4).glow(0.06).paint(0.04));
    for (let i = 0; i < 6; i++) p.push(S.box(0.6, 0.6, 0.009, 0).rot(-8, 0, 0).at(0, 0.5, -0.12 - i * 0.075).color(shD).paint(0.004, -0.005));
    p.push(S.torus(0.142, 0.012).rot(90, 0, 0).scale(1).at(0, 0.455, 0.045).color(shL).paint(0.004, 0.004));
    for (const sx of [1, -1]) body.hard.push(spike([sx * 0.05, 0.42, -0.55], [sx * 0.4, 0.3, -1], 0.28, 0.013, shD, [0, 1, 0], 0.18));
    // a light saddle on the shield of the neck, its girth and stirrups
    p.push(lea(S.ellipsoid(0.11, 0.03, 0.13).at(0, 0.622, 0.08).blend(0.008)));
    p.push(lea(S.ellipsoid(0.1, 0.05, 0.03).rot(-18, 0, 0).at(0, 0.655, -0.045).blend(0.01), tone(leather, 0, 0, -0.05)));
    p.push(lea(S.ellipsoid(0.05, 0.04, 0.03).at(0, 0.64, 0.2).blend(0.01), tone(leather, 0, 0, -0.05)));
    p.push(lea(S.cyl(0.4, 0.04, 0).rot(90, 0, 0).at(0, 0.46, 0.11)).paint(0.003, 0.006));
    p.push(S.cyl(0.4, 0.014, 0).rot(90, 0, 0).at(0, 0.46, 0.11).color(cloth).paint(0.002, 0.008));
    for (const sx of [1, -1]) {
      body.hard.push(bar([sx * 0.135, 0.58, 0.1], [sx * 0.2, 0.37, 0.15], 0.006, leather, 4).lod(2));
      body.hard.push(H.torus(0.026, 0.006, 10, 5).rot(0, 90, 0).at(sx * 0.205, 0.345, 0.15).color(brass).pbr(0.35, 0.9).lod(2));
    }
    // the hooded lamp on its pole at the cantle
    body.hard.push(H.tube([[0, 0.62, -0.07], [0, 1.0, -0.12], [0, 1.3, -0.16], [0, 1.37, -0.22], [0, 1.35, -0.3]], 0.0095, 14, 5).color(0x3a3430).pbr(0.6, 0.5));
    body.hard.push(...hoodLamp([0, 1.34, -0.3], 0.04, glow));
    body.hard.push(box(0.012, 0.09, 0.06).at(0.007, 1.12, -0.165).color(cloth).pbr(0.9).lod(2), box(0.012, 0.05, 0.06).at(0.007, 1.05, -0.165).color(trim).pbr(0.9).lod(2));
  }
  const HO = [0, 0.44, 0.34];
  const head = N('head', 'body', HO, { rig: 'head', detail: 0.72 });
  {
    const p = head.prims;
    p.push(sh(S.ellipsoid(0.1, 0.118, 0.098).at(0, 0.43, 0.42)));
    p.push(sh(S.ellipsoid(0.07, 0.06, 0.05).at(0, 0.345, 0.47).blend(0.03), shL));
    // blind: two smooth pale bosses where the eyes would be
    p.push(...S.mirrorX([sh(S.sphere(0.032).at(0.062, 0.475, 0.475).blend(0.012), shL)]));
    p.push(S.box(0.3, 0.008, 0.3, 0).at(0, 0.385, 0.45).color(shD).paint(0.003, -0.004));
    for (const sx of [1, -1]) {
      head.hard.push(spike([sx * 0.032, 0.31, 0.49], [-sx * 0.35, -1, 0.3], 0.065, 0.015, 0x5a4030, [-sx, 0, 0], 0.4).lod(2));
      head.hard.push(H.tube([[sx * 0.05, 0.33, 0.47], [sx * 0.095, 0.25, 0.56], [sx * 0.085, 0.17, 0.6]], [0.008, 0.007, 0.005], 8, 4).color(shL).pbr(0.4).lod(2));
    }
  }
  // antennae twice the body's length, sweeping the ground ahead
  for (const sx of [1, -1]) {
    const an = N(`ant${sx > 0 ? 'L' : 'R'}`, 'head', [sx * 0.045, 0.52, 0.47], { rig: 'antennae' });
    an.hard.push(H.tube([[sx * 0.045, 0.52, 0.47], [sx * 0.1, 0.84, 0.74], [sx * 0.2, 0.76, 1.2], [sx * 0.3, 0.32, 1.62], [sx * 0.34, 0.07, 1.86]], [0.01, 0.008, 0.006, 0.0045, 0.003], 18, 4).color(shD).pbr(0.4).near());
    an.hard.push(H.sphere(0.02, 6).at(sx * 0.045, 0.52, 0.47).color(shL).pbr(0.4).lod(2));
  }
  // six legs: two slim walking pairs, and the great folded hind legs with their knees above the rider's head
  for (const [nm, pts, radii] of [['F', [[0.11, 0.37, 0.27], [0.25, 0.36, 0.37], [0.3, 0.03, 0.46]], [0.03, 0.022, 0.012]], ['M', [[0.125, 0.36, 0.1], [0.3, 0.38, 0.09], [0.37, 0.03, 0.05]], [0.03, 0.022, 0.012]],
    ['H', [[0.14, 0.4, -0.1], [0.27, 1.24, -0.5], [0.3, 0.04, -0.26]], [0.075, 0.034, 0.016]]]) for (const sx of [1, -1]) {
    const sd = sx > 0 ? 'L' : 'R', X = sideX(sx), q = pts.map(X);
    const [up, lo] = limb2(N, [`leg${nm}${sd}`, `shin${nm}${sd}`], 'body', ['legs', 'shins'], q, radii, sh, { color: shell, detail: 0.5, minRes: 12, minRes2: 12, rodFrom: 2 });
    if (nm === 'H') {
      up.prims.push(sh(orient(S.ellipsoid(0.075, 0.3, 0.06), lerp3(q[0], q[1], 0.36), sub3(q[1], q[0])).blend(0.03)));
      for (let i = 0; i < 4; i++) up.prims.push(orient(S.box(0.2, 0.01, 0.2, 0), lerp3(q[0], q[1], 0.16 + i * 0.13), sub3(q[1], q[0])).rot(0, 0, 0).color(shD).paint(0.003, -0.004));
      lo.prims.push(sh(S.capsule(q[2], X([0.3, 0.022, -0.1]), 0.016, 0.012).blend(0.01), shD));
      for (let i = 0; i < 7; i++) lo.hard.push(spike(add3(lerp3(q[1], q[2], 0.2 + i * 0.1), [0, 0, -0.012]), [0, -0.5, -1], 0.04, 0.007, shD, [0, -1, 0], 0.2).lod(1));
    } else {
      lo.prims.push(sh(S.capsule(q[2], add3(q[2], [sx * 0.03, -0.012, 0.05]), 0.012, 0.009).blend(0.008), shD));
    }
  }
  const nodes = finish(N.nodes);
  const C = makeCrew(def, 'r', { species: 'lantern', outfit: 'arbalist', weapon: 'crossbow', pose: 'riding', skin: col(o.skin, 0xdcdcd4), cloth, cloth2: 0xd8d0b8, armor: 0x7a8690, trim, glow, style: 'ranged' }, 0.92);
  const extra = seatCrew(nodes, C, 'body', BO, [0, 0.665, 0.075], { det: 0.38, trim: 1 });
  return { kind: 'ht.cricket', attack: 'shoot', ...extra, nodes };
}

function cricketAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk, dead = c.dead > 0;
  const k = c.moving && !dead ? 1 : 0, g = t * 11 + ph, idle = Math.sin(t * 1.3 + ph), e = dead ? Math.min(1, c.dead * 2) : 0;
  const L = rig.legs || [], Sh = rig.shins || [];
  // a scuttle on alternate tripods; the hind legs pump
  for (let i = 0; i < L.length; i++) {
    const sg = sgn(L[i], i % 2), f = g + (i === 0 || i === 3 || i === 4 ? 0 : Math.PI), lift = Math.max(0, -Math.cos(f));
    if (i < 4) { R(L[i], 0, sg * Math.sin(f) * 0.42 * k, sg * (lift * 0.3 * k - 0.5 * e)); R(Sh[i], 0, 0, -sg * (lift * 0.25 * k + 0.6 * e)); }
    else { R(L[i], Math.sin(f) * 0.09 * k - 0.25 * e, 0, sg * 0.25 * e); R(Sh[i], -Math.sin(f) * 0.11 * k + 0.3 * e); }
  }
  const kick = a >= 0 && !dead ? keys(a, [[0, 0], [0.3, 0], [0.38, 1], [0.6, 0.2], [1, 0]]) : 0;
  R(rig.body, -0.03 * kick + k * Math.sin(g * 2) * 0.012, 0, 0);
  R(rig.head, idle * 0.05 + 0.3 * e, Math.sin(t * 0.8 + ph * 2) * 0.12 * (1 - k), 0);
  (rig.antennae || []).forEach((q, i) => { const sg = sgn(q, i); R(q, Math.sin(t * 1.7 + i * 2 + ph) * 0.07 + 0.05 * k + 0.25 * e, sg * (0.06 + Math.sin(t * 1.1 + i * 1.9 + ph) * 0.22), 0); });
  poseCrew(rig, 'r', c, base, a);
  if (dead) base.die(inner, c, true);
  else { inner.rotation.z = 0; inner.rotation.x = 0; inner.position.y = (k * Math.abs(Math.sin(g)) * 0.012 + idle * 0.004) * s; }
  inner.position.z = -0.02 * kick * s;
}

// =====================================================================================
//  TUNNEL-WAGON BATTERY
// =====================================================================================
function tunnelWagon(def, o = {}) {
  const wood = col(o.wood, 0x4a4038), iron = col(o.iron, 0x7a8690), cloth = col(o.cloth, 0x3a4a6a), glass = col(o.glass, 0xffe0a0), glow = col(o.glow, 0xffc04a);
  const woodL = tone(wood, 0.01, 0.02, 0.07), woodD = tone(wood, 0, 0, -0.07), ironD = tone(iron, 0, 0, -0.16), brass = 0x9a7a30, lit = mix(glow, 0xff7a10, 0.45);
  const fe = (h, c = iron) => h.color(c).pbr(0.42, 0.85);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const BO = [0, 0.2, 0], HW = 0.24, HL = 0.62, FY = 0.2, RY = 0.62;
  const body = N('body', 'root', BO, { rig: 'body', detail: 0.5 });
  {
    const p = body.prims, h = body.hard;
    p.push(S.box(HW * 2 + 0.02, 0.05, HL * 2 + 0.02, 0.008).at(0, FY, 0).color(woodD).tint(0.2, 30).pbr(0.85));
    // the timber box: two courses of planks a side, end boards, iron straps
    for (const sx of [1, -1]) {
      for (let j = 0; j < 2; j++) h.push(plank([sx * HW, FY + 0.075 + j * 0.105, -HL], [sx * HW, FY + 0.075 + j * 0.105, HL], 0.1, 0.022, j ? wood : woodL, [0, 1, 0]));
      h.push(plank([sx * HW, RY, -HL - 0.01], [sx * HW, RY, HL - 0.2], 0.05, 0.03, woodL, [0, 1, 0]));
      for (let i = 0; i < 4; i++) { const z = -HL + 0.01 + i * ((HL * 2 - 0.22) / 3); h.push(plank([sx * HW, FY, z], [sx * HW, RY, z], 0.045, 0.034, woodD, [0, 0, 1])); h.push(fe(box(0.012, 0.21, 0.05), ironD).at(sx * (HW + 0.014), FY + 0.125, z).lod(2)); }
      for (let i = 0; i < 9; i++) h.push(fe(H.sphere(0.008, 5), iron).at(sx * (HW + 0.014), FY + 0.07 + (i % 3) * 0.075, -HL + 0.14 + Math.floor(i / 3) * 0.42).lod(1));
    }
    for (const sz of [1, -1]) {
      h.push(plank([-HW, FY + 0.075, sz * HL], [HW, FY + 0.075, sz * HL], 0.1, 0.022, woodL, [0, 1, 0]), plank([-HW, FY + 0.18, sz * HL], [HW, FY + 0.18, sz * HL], 0.1, 0.022, wood, [0, 1, 0]));
      h.push(fe(box(HW * 2 + 0.05, 0.03, 0.014), ironD).at(0, FY + 0.03, sz * (HL + 0.014)).lod(2));
      h.push(fe(H.cyl(0.03, 0.036, 0.05, 8), ironD).rot(90, 0, 0).at(0, FY + 0.03, sz * (HL + 0.04)), fe(H.torus(0.022, 0.006, 8, 5), iron).at(0, FY + 0.03, sz * (HL + 0.08)).lod(1));
    }
    // the canvas tilt on its hoops, over the rear two thirds
    const tilt = cached('htTilt2', () => { const g = new THREE.CylinderGeometry(1, 1, 1, 14, 6, true, -Math.PI / 2, Math.PI); g.rotateX(-Math.PI / 2); return g; });
    const z0 = -HL - 0.01, z1 = HL - 0.2, zc = (z0 + z1) / 2, zl = z1 - z0;
    h.push(H.geo(tilt).scale(HW + 0.012, 0.27, zl).at(0, RY + 0.02, zc).color(cloth).pbr(0.92).shade((x, y, z) => (Math.abs(((z + 0.5) * 6) % 1 - 0.5) > 0.44 ? tone(cloth, 0, 0, -0.08) : noise3(x * 9, y * 9, z * 30) > 0.6 ? tone(cloth, 0, 0, 0.035) : null)));
    for (let i = 0; i < 4; i++) { const z = z0 + 0.012 + i * ((zl - 0.024) / 3), pts = []; for (let b = 0; b <= 8; b++) { const an = (b / 8) * Math.PI; pts.push([Math.cos(an) * (HW + 0.02), RY + 0.02 + Math.sin(an) * 0.278, z]); } h.push(H.tube(pts, 0.011, 10, 4).color(woodL).pbr(0.8).lod(2)); }
    h.push(box(0.1, 0.07, 0.006).at(0, RY + 0.2, z1 + 0.012).color(glow).pbr(0.9).lod(2));
    // the lamp behind its lens at the front, and the driver's footboard
    h.push(fe(box(0.13, 0.13, 0.09), ironD).at(0, FY + 0.33, HL + 0.035), H.sphere(0.052, 12).scale(1, 1, 0.5).at(0, FY + 0.33, HL + 0.08).color(mix(glass, lit, 0.5)).glow(1.8).pbr(0.15));
    h.push(fe(H.torus(0.054, 0.009, 14, 6), brass).at(0, FY + 0.33, HL + 0.082), fe(H.cone(0.03, 0.05, 6), ironD).at(0, FY + 0.42, HL + 0.035).lod(2));
    h.push(plank([-HW, FY + 0.27, HL - 0.19], [HW, FY + 0.27, HL - 0.19], 0.07, 0.02, woodL, [0, 1, 0]));
    // each side: six spring-lock crossbows through the gallery, stocks inboard, prods outboard
    for (const sx of [1, -1]) for (let i = 0; i < 6; i++) {
      const z = -0.52 + i * 0.176, y = FY + 0.315, x0 = sx * (HW - 0.08), x1 = sx * (HW + 0.2);
      h.push(bar([x0, y, z], [x1, y, z], 0.017, woodL, 5));
      h.push(fe(H.tube([[x1 - sx * 0.045, y, z - 0.084], [x1 - sx * 0.01, y, z - 0.045], [x1, y, z], [x1 - sx * 0.01, y, z + 0.045], [x1 - sx * 0.045, y, z + 0.084]], 0.0095, 8, 4), iron).lod(2));
      h.push(fe(box(0.02, 0.016, 0.16), iron).at(x1 - sx * 0.02, y, z).from(3));
      h.push(bar([x1 - sx * 0.045, y, z - 0.084], [x1 - sx * 0.045, y, z + 0.084], 0.0026, 0xd8d0c0, 3).lod(1));
      h.push(bar([x1 - sx * 0.06, y + 0.016, z], [x1 + sx * 0.05, y + 0.016, z], 0.0045, 0xc8b890, 4).lod(2), fe(H.cone(0.008, 0.024, 4), iron).rot(0, 0, -sx * 90).at(x1 + sx * 0.06, y + 0.016, z).lod(1));
    }
    // the flywheel housing and the crank rods under the floor
    h.push(fe(box(0.06, 0.05, 0.5), ironD).at(0, FY - 0.05, 0).lod(2));
    for (const z of [-0.45, 0, 0.45]) h.push(fe(H.cyl(0.012, 0.012, HW * 2 + 0.1, 6), ironD).rot(0, 0, 90).at(0, 0.1, z));
  }
  // six small iron-tyred wheels for the gallery rails
  const wheelGeo = () => [
    H.cyl(0.085, 0.085, 0.028, 14).rot(0, 0, 90).color(woodL).pbr(0.85).shade((x, y, z) => (Math.abs(Math.sin(Math.atan2(y, z) * 3)) < 0.2 && Math.hypot(y, z) > 0.03 ? woodD : null)),
    fe(H.torus(0.092, 0.013, 14, 5), iron).rot(0, 90, 0).near(),
    fe(H.torus(0.1, 0.008, 14, 4), ironD).rot(0, 90, 0).at(-0.016, 0, 0).lod(1),
    fe(H.cyl(0.024, 0.024, 0.05, 8), ironD).rot(0, 0, 90),
  ];
  for (const z of [0.45, 0, -0.45]) for (const sx of [1, -1]) {
    const w = N(`wheel${z > 0 ? 'F' : z < 0 ? 'B' : 'M'}${sx > 0 ? 'L' : 'R'}`, 'root', [sx * (HW + 0.045), 0.1, z], { rig: 'wheels' });
    w.hard.push(...wheelGeo().map((q) => (sx > 0 ? q.mirrorX() : q).at(sx * (HW + 0.045), 0.1, z)));
  }
  const fly = N('flywheel', 'body', [0, 0.115, 0.2], { rig: 'flywheel' });
  fly.hard.push(fe(H.cyl(0.075, 0.075, 0.03, 12), iron).rot(0, 0, 90).at(0, 0.115, 0.2).shade((x, y, z) => (Math.hypot(x, z) < 0.05 && Math.abs(Math.sin(Math.atan2(x, z) * 2)) > 0.5 ? ironD : null)), fe(H.cyl(0.02, 0.02, 0.05, 6), brass).rot(0, 0, 90).at(0, 0.115, 0.2).lod(2));
  // the windlass shaft over each row, with a cog at every lock and a crank at the tail
  for (const sx of [1, -1]) {
    const wy = FY + 0.4, wx = sx * (HW - 0.045), wl = N(`windlass${sx > 0 ? 'L' : 'R'}`, 'body', [wx, wy, 0], { rig: 'windlass' });
    wl.hard.push(fe(H.cyl(0.011, 0.011, HL * 2 + 0.06, 6), ironD).rot(90, 0, 0).at(wx, wy, -0.02));
    for (let i = 0; i < 6; i++) wl.hard.push(fe(H.cyl(0.03, 0.03, 0.014, 8), brass).rot(90, 0, 0).at(wx, wy, -0.52 + i * 0.176).lod(2));
    wl.hard.push(bar([wx, wy, -HL - 0.045], [wx, wy + 0.07, -HL - 0.045], 0.008, ironD, 4), bar([wx, wy + 0.07, -HL - 0.045], [wx, wy + 0.07, -HL - 0.1], 0.01, woodL, 5));
  }
  // the gallery shutters, hinged along the rail
  for (const sx of [1, -1]) {
    const sh = N(`shutter${sx > 0 ? 'L' : 'R'}`, 'body', [sx * (HW + 0.02), RY - 0.01, 0], { rig: 'shutters', rot: [0, 0, sx * 58] });
    for (let i = 0; i < 3; i++) {
      const z = -HL + 0.12 + i * 0.36;
      sh.hard.push(box(0.016, 0.2, 0.34).at(sx * (HW + 0.02), RY - 0.115, z).color(i % 2 ? wood : woodL).pbr(0.85).shade((x, y, zz) => (Math.abs(((y + 0.5) * 4) % 1 - 0.5) > 0.42 ? woodD : null)));
      sh.hard.push(fe(box(0.022, 0.03, 0.34), ironD).at(sx * (HW + 0.02), RY - 0.2, z).lod(2));
    }
  }
  // the brake-wheel at the tail
  const BRK = [-0.13, FY + 0.5, -HL - 0.06];
  body.hard.push(bar([BRK[0], FY + 0.1, -HL - 0.02], BRK, 0.011, ironD, 5));
  const brake = N('brake', 'body', BRK, { rig: 'brake' });
  brake.hard.push(fe(H.torus(0.07, 0.01, 14, 6), iron).at(...BRK), fe(H.cyl(0.016, 0.016, 0.03, 6), ironD).rot(90, 0, 0).at(...BRK));
  for (let i = 0; i < 4; i++) { const an = (i / 4) * Math.PI; brake.hard.push(bar(add3(BRK, [Math.cos(an) * 0.07, Math.sin(an) * 0.07, 0]), add3(BRK, [-Math.cos(an) * 0.07, -Math.sin(an) * 0.07, 0]), 0.005, iron, 4, 0.42, 0.85).lod(2)); }
  const nodes = finish(N.nodes);
  // a crew of three under the tilt: the driver at the footboard, two winders at the windlasses
  const extra = {};
  for (const [tag, at, yaw, outfit] of [['a', [0, FY + 0.21, HL - 0.15], 0, 'doublet'], ['b', [0.03, FY + 0.2, 0.06], 90, 'sapper'], ['c', [-0.03, FY + 0.2, -0.34], -90, 'sapper']]) {
    const C = makeCrew(def, tag, { species: 'lantern', outfit, weapon: 'none', pose: 'riding', skin: col(o.skin, 0xdcdcd4), cloth, cloth2: 0xd8d0b8, armor: iron, trim: glow, style: 'ranged' }, 0.74);
    Object.assign(extra, seatCrew(nodes, C, 'body', BO, at, { det: tag === 'a' ? 0.4 : 0.32, yaw, noLegs: true, trim: 1 }));
  }
  return { kind: 'ht.wagon', attack: 'shoot', ...extra, nodes };
}

function wagonAnim(rig, inner, c, base) {
  const { R, P, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk, dead = c.dead > 0;
  const k = c.moving && !dead ? 1 : 0, e = dead ? smooth(Math.min(1, c.dead * 1.6)) : 0, roll = k ? t * 9 + ph : ph;
  (rig.wheels || []).forEach((w) => R(w, roll, 0, 0));
  const fl = one(rig.flywheel);
  if (fl) R(fl, dead ? 0 : t * (k ? 14 : 3) + ph, 0, 0);
  // the ripple: the shutters fly up, the locks loose, the windlasses wind them back
  const open = a >= 0 && !dead ? keys(a, [[0, 0], [0.16, 1], [0.7, 1], [1, 0]]) : 0, wind = a >= 0 && !dead ? keys(a, [[0, 0], [0.4, 0], [0.95, 1], [1, 1]]) : 0;
  const rec = a >= 0 && !dead ? keys(a, [[0, 0], [0.24, 0], [0.3, 1], [0.5, 0.3], [1, 0]]) : 0;
  (rig.shutters || []).forEach((q, i) => { const sg = sgn(q, i); R(q, 0, 0, sg * (0.62 * open - 0.5 * k * (1 - open) - 0.85 * e + Math.sin(t * 2 + i + ph) * 0.02)); });
  (rig.windlass || []).forEach((q, i) => R(q, 0, 0, (i ? -1 : 1) * (wind * 9 + (k ? 0 : 0))));
  const br = one(rig.brake);
  if (br) R(br, 0, 0, k ? Math.sin(t * 2 + ph) * 0.3 : a >= 0 ? -1.2 * open : 0);
  // crew: the driver keeps a hand on the brake side and points; the winders crank
  const A = poseCrew(rig, 'a', c, base, -1, { phase: 0.4 });
  if (A.arms && !dead) { R(A.arms[1], -0.9 - 0.5 * open, 0, -0.25); R(A.forearms[1], -0.5 + 0.2 * open); R(A.arms[0], -0.7, 0, 0.2); R(A.forearms[0], -0.9); A.torso.rotation.x += 0.12 + 0.06 * Math.sin(t * 1.4 + ph); }
  ['b', 'c'].forEach((tag, j) => {
    const B = poseCrew(rig, tag, c, base, -1, { phase: 1.3 + j * 1.7 });
    if (!B.arms || dead) return;
    const w = wind > 0 && wind < 1 ? t * 12 + j * 2 : j * 1.5, cr = wind > 0 && wind < 1 ? 1 : 0.15;
    R(B.arms[1], -1.15 + Math.sin(w) * 0.3 * cr, 0, -0.1); R(B.forearms[1], -0.8 + Math.cos(w) * 0.4 * cr);
    R(B.arms[0], -1.15 - Math.sin(w) * 0.3 * cr, 0, 0.1); R(B.forearms[0], -0.8 - Math.cos(w) * 0.4 * cr);
    B.torso.rotation.x += 0.2 + 0.08 * Math.sin(w) * cr;
  });
  if (rig.body) { P(rig.body, 0, 0, 0); R(rig.body, 0, 0, Math.sin(a * Math.PI * 6) * 0.012 * rec); }
  inner.rotation.x = 0;
  inner.rotation.z = 0.22 * e;
  inner.position.y = (k * Math.abs(Math.sin(t * 13 + ph)) * 0.004 - 0.05 * e - Math.max(0, c.dead - 1.0) * 0.4) * s;
  inner.position.z = 0;
}

// =====================================================================================
//  WAKING IDOL
// =====================================================================================
/** one carved face on the +Z side of the idol's head block (centre cy, half-size hs), turned to `yaw`: calm | laugh | snarl | weep */
function idolFace(head, cy, hs, yaw, mood, K) {
  const { stone, dark, glow, pale, moss } = K, z = hs, p = [], hard = [];
  const st = (q, c = stone) => q.color(c).bump(0.005, 24, 'rock').tint(0.2, 10).pbr(0.92).blend(0.004);
  const tilt = { calm: 0, laugh: 9, snarl: -17, weep: 14 }[mood];
  for (const sx of [1, -1]) {
    p.push(st(S.box(0.15, 0.05, 0.06, 0.012).rot(0, 0, sx * tilt).at(sx * 0.082, cy + 0.088 + (mood === 'snarl' ? -0.008 : 0), z + 0.004)));
    p.push(S.box(0.086, mood === 'calm' ? 0.028 : mood === 'laugh' ? 0.034 : 0.05, 0.05, 0.008).at(sx * 0.08, cy + 0.04, z).cut(0.004).color(dark));
    const eye = H.sphere(0.021, 8).scale(1.25, mood === 'calm' || mood === 'laugh' ? 0.6 : 1, 0.6).at(sx * 0.08, cy + 0.04, z - 0.014);
    hard.push(mood === 'snarl' ? eye.color(glow).glow(1.9).pbr(0.4) : eye.color(pale).pbr(0.8).lod(2));
    if (mood === 'weep') { p.push(S.box(0.016, 0.15, 0.04, 0).at(sx * 0.082, cy - 0.05, z + 0.005).cut(0.003).color(dark)); p.push(S.ellipsoid(0.02, 0.06, 0.02).at(sx * 0.082, cy - 0.1, z + 0.006).color(moss).bump(0.004, 40, 'noise').paint(0.01, 0.003)); }
  }
  p.push(st(S.box(0.1, 0.1, 0.06, 0.016).at(0, cy - 0.005, z + 0.008)));
  p.push(...S.mirrorX([S.sphere(0.014).at(0.024, cy - 0.04, z + 0.04).cut(0.003).color(dark)]));
  p.push(st(S.box(0.25, 0.13, 0.07, 0.02).at(0, cy - 0.1, z + 0.004)));
  const my = cy - 0.105, mz = z + 0.04;
  if (mood === 'calm') p.push(S.box(0.17, 0.013, 0.04, 0).at(0, my, mz).cut(0.003).color(dark));
  if (mood === 'laugh') {
    p.push(S.ellipsoid(0.095, 0.05, 0.035).at(0, my, mz).cut(0.004).color(dark), st(S.ellipsoid(0.12, 0.045, 0.03).at(0, my + 0.045, mz - 0.01)));
    for (let i = -2; i <= 2; i++) hard.push(box(0.026, 0.022, 0.014).at(i * 0.03, my + 0.006, mz - 0.012).color(pale).pbr(0.8).lod(1));
  }
  if (mood === 'snarl') {
    p.push(S.box(0.2, 0.075, 0.04, 0.008).at(0, my, mz).cut(0.004).color(dark));
    for (let i = -3; i <= 3; i++) for (const sy of [1, -1]) hard.push(box(0.022, 0.022, 0.014).at(i * 0.026, my + sy * 0.024, mz - 0.012).color(pale).pbr(0.8).lod(1));
    for (const sx of [1, -1]) hard.push(H.cone(0.014, 0.05, 4).rot(180, 0, 0).at(sx * 0.085, my + 0.012, mz - 0.008).color(pale).pbr(0.7), H.cone(0.012, 0.04, 4).at(sx * 0.06, my - 0.014, mz - 0.008).color(pale).pbr(0.7).lod(2));
  }
  if (mood === 'weep') p.push(S.ellipsoid(0.085, 0.04, 0.035).at(0, my, mz).cut(0.004).color(dark), st(S.ellipsoid(0.11, 0.04, 0.03).at(0, my - 0.036, mz - 0.01)));
  for (const q of p) head.prims.push(q.rot(0, yaw, 0));
  for (const h of hard) head.hard.push(h.rot(0, yaw, 0));
}
function templeIdol(def, o = {}) {
  const stone = col(o.stone, 0x7a7a62), mossC = col(o.moss, 0x4a6a3a), gilt = col(o.gilt, 0xe0a82a), glow = col(o.glow, 0xffd24a);
  const stoneL = tone(stone, 0, -0.02, 0.07), stoneD = tone(stone, 0, 0.02, -0.1), dark = tone(stone, 0, 0, -0.26), pale = mix(stone, 0xe8e0c8, 0.55);
  const rnd = rng(hashStr((def.id || 'idol') + ':idol'));
  const st = (q, c = stone) => q.color(c).bump(0.006, 22, 'rock').tint(0.22, 9).pbr(0.92);
  const blk = (w, h, d, at, c, round = 0.014) => st(S.box(w, h, d, round).at(...at).blend(0.004), c);
  const gold = (q) => q.color(gilt).tint(0.3, 26).pbr(0.38, 0.85);
  const moss = (at, r, flat = 0.5) => S.ellipsoid(r, r * flat, r).at(...at).color(rnd() > 0.5 ? mossC : tone(mossC, 0.02, 0, 0.06)).bump(0.006, 44, 'noise').pbr(0.95).blend(0.012);
  const groove = (w, h, d, at) => S.box(w, h, d, 0).at(...at).color(stoneD).paint(0.003, -0.006);
  const fern = (at, n = 3) => { const out = []; for (let i = 0; i < n; i++) { const a = rnd() * 6.28, d = norm3([Math.cos(a) * 0.7, 0.7, Math.sin(a) * 0.7]); out.push(orient(H.cone(0.012, 0.07 + rnd() * 0.04, 3).at(0, 0.04, 0).scale(1, 1, 0.3), at, d).color(tone(mossC, 0.03, 0.1, 0.1)).pbr(0.8).lod(1)); } return out; };
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const torso = N('torso', 'root', [0, 0.4, 0], { rig: 'torso', detail: 0.5 });
  {
    const p = torso.prims;
    p.push(blk(0.5, 0.17, 0.3, [0, 0.44, 0]), blk(0.46, 0.2, 0.3, [0, 0.59, 0.01], stoneL), blk(0.62, 0.23, 0.34, [0, 0.77, 0]), blk(0.76, 0.1, 0.3, [0, 0.87, 0], stoneL), blk(0.22, 0.09, 0.22, [0, 0.93, 0]));
    // the cupped lap-hollow, its offerings still in it
    p.push(blk(0.3, 0.1, 0.1, [0, 0.52, 0.18], stoneL, 0.03));
    p.push(S.ellipsoid(0.12, 0.06, 0.06).at(0, 0.565, 0.19).cut(0.006).color(dark));
    for (let i = 0; i < 5; i++) torso.hard.push(H.sphere(0.022 + rnd() * 0.008, 7).at((i - 2) * 0.042, 0.545 + (i % 2) * 0.012, 0.19 + (i % 2) * 0.014).color([0xe0802a, 0xc8342a, 0xe8c83a, 0x8a3a6a, 0xe0802a][i]).pbr(0.5).lod(2));
    torso.hard.push(H.cone(0.012, 0.045, 5).at(0.1, 0.58, 0.2).color(glow).glow(1.8).lod(2));
    // the broad collar and the breast panel: stepped frets, traces of gilding
    p.push(gold(S.box(0.56, 0.06, 0.37, 0.01).at(0, 0.865, 0.005).blend(0.004)));
    for (let i = -3; i <= 3; i++) p.push(gold(S.box(0.05, 0.07, 0.03, 0.004).at(i * 0.075, 0.815 - (Math.abs(i) % 2) * 0.02, 0.165).blend(0.003)));
    p.push(groove(0.4, 0.012, 0.1, [0, 0.72, 0.17]), groove(0.012, 0.1, 0.1, [-0.2, 0.69, 0.17]), groove(0.012, 0.1, 0.1, [0.2, 0.69, 0.17]), groove(0.3, 0.012, 0.1, [0, 0.67, 0.165]));
    for (const y of [0.52, 0.685, 0.82]) p.push(groove(0.8, 0.01, 0.6, [0, y, 0]));
    p.push(groove(0.012, 0.3, 0.6, [0.12, 0.6, 0]), groove(0.012, 0.25, 0.6, [-0.16, 0.78, 0]), groove(0.012, 0.2, 0.6, [0.08, 0.45, 0]));
    // moss and small ferns where the blocks meet
    for (const at of [[0.3, 0.925, 0.04], [-0.28, 0.925, -0.06], [0.22, 0.69, 0.15], [-0.24, 0.52, 0.12], [0.1, 0.92, -0.1], [-0.2, 0.69, -0.16], [0.25, 0.53, -0.13]]) { p.push(moss(at, 0.05 + rnd() * 0.03)); torso.hard.push(...fern([at[0], at[1] + 0.01, at[2]], 2)); }
    torso.hard.push(box(0.46, 0.5, 0.3).at(0, 0.62, 0).color(stone).pbr(0.92).far());
  }
  // the head: a four-sided block, a different carved face on every side, under a stepped crown
  const HY = 1.14, HS = 0.185;
  const head = N('head', 'torso', [0, 0.97, 0], { rig: 'head', detail: 0.8 });
  {
    const p = head.prims;
    p.push(blk(HS * 2, 0.36, HS * 2, [0, HY, 0], stone, 0.02), blk(0.31, 0.05, 0.31, [0, HY + 0.2, 0], stoneL), blk(0.21, 0.05, 0.21, [0, HY + 0.245, 0]), blk(0.1, 0.04, 0.1, [0, HY + 0.285, 0], stoneL));
    p.push(gold(S.box(HS * 2 + 0.014, 0.04, HS * 2 + 0.014, 0.006).at(0, HY + 0.15, 0).blend(0.003)));
    for (const sx of [1, -1]) for (const sz of [1, -1]) p.push(blk(0.07, 0.15, 0.07, [sx * HS, HY + 0.02, sz * HS], stoneL, 0.02), S.box(0.03, 0.08, 0.03, 0.006).rot(0, 45, 0).at(sx * (HS + 0.02), HY + 0.02, sz * (HS + 0.02)).cut(0.003).color(dark));
    const K = { stone, dark, glow, pale, moss: mossC };
    idolFace(head, HY, HS, 0, 'calm', K); idolFace(head, HY, HS, 90, 'laugh', K); idolFace(head, HY, HS, 180, 'weep', K); idolFace(head, HY, HS, 270, 'snarl', K);
    p.push(moss([0.1, HY + 0.225, -0.08], 0.06), moss([-0.12, HY + 0.18, 0.1], 0.045));
    head.hard.push(...fern([0.1, HY + 0.24, -0.08], 3));
    head.hard.push(box(HS * 2, 0.36, HS * 2).at(0, HY, 0).color(stone).pbr(0.92).far());
  }
  // arms longer than the legs, ending in open stone palms
  for (const sx of [1, -1]) {
    const sd = sx > 0 ? 'L' : 'R', x = sx * 0.4;
    const arm = N(`arm${sd}`, 'torso', [x, 0.85, 0], { rig: 'arms', detail: 0.5 });
    arm.prims.push(blk(0.2, 0.14, 0.24, [x, 0.84, 0], stoneL, 0.03), blk(0.17, 0.26, 0.2, [x, 0.67, 0]), groove(0.3, 0.01, 0.4, [x, 0.76, 0]));
    arm.prims.push(moss([x + sx * 0.02, 0.915, 0.02], 0.06));
    arm.hard.push(...fern([x, 0.93, 0.02], 2), box(0.17, 0.4, 0.2).at(x, 0.72, 0).color(stone).pbr(0.92).far());
    const fore = N(`fore${sd}`, `arm${sd}`, [x, 0.54, 0], { rig: 'forearms', detail: 0.55 });
    fore.prims.push(st(S.sphere(0.075).at(x, 0.54, 0), stoneD), blk(0.165, 0.27, 0.19, [x, 0.4, 0], stoneL), gold(S.box(0.18, 0.05, 0.205, 0.006).at(x, 0.295, 0).blend(0.003)));
    fore.prims.push(blk(0.18, 0.13, 0.08, [x, 0.2, 0.01], stone, 0.02));
    for (let i = 0; i < 4; i++) fore.prims.push(blk(0.037, 0.1, 0.06, [x + (i - 1.5) * 0.045, 0.095, 0.012], i % 2 ? stone : stoneL, 0.012));
    fore.prims.push(blk(0.045, 0.1, 0.05, [x - sx * 0.1, 0.17, 0.035], stoneL, 0.012));
    fore.prims.push(S.box(0.1, 0.012, 0.03, 0).at(x, 0.2, 0.052).color(stoneD).paint(0.003, -0.005), S.box(0.012, 0.09, 0.03, 0).at(x + sx * 0.02, 0.21, 0.052).color(stoneD).paint(0.003, -0.005));
    fore.prims.push(moss([x + sx * 0.03, 0.535, -0.05], 0.045));
    fore.hard.push(box(0.165, 0.46, 0.19).at(x, 0.3, 0).color(stone).pbr(0.92).far());
  }
  // short thick legs on slab feet
  for (const sx of [1, -1]) {
    const sd = sx > 0 ? 'L' : 'R', x = sx * 0.15;
    const leg = N(`leg${sd}`, 'root', [x, 0.4, 0], { rig: 'legs', detail: 0.5 });
    leg.prims.push(blk(0.22, 0.2, 0.25, [x, 0.3, 0.01]), groove(0.3, 0.01, 0.4, [x, 0.34, 0]), moss([x + sx * 0.06, 0.4, 0.09], 0.04));
    leg.hard.push(box(0.2, 0.2, 0.22).at(x, 0.3, 0.01).color(stone).pbr(0.92).far());
    const shin = N(`shin${sd}`, `leg${sd}`, [x, 0.2, 0.01], { rig: 'shins', detail: 0.5 });
    shin.prims.push(st(S.sphere(0.08).at(x, 0.2, 0.01), stoneD), blk(0.19, 0.16, 0.2, [x, 0.12, 0.01], stoneL), blk(0.24, 0.07, 0.33, [x, 0.036, 0.06]));
    for (let i = -1; i <= 1; i++) shin.prims.push(S.box(0.01, 0.1, 0.1, 0).at(x + i * 0.06, 0.04, 0.21).color(stoneD).paint(0.003, -0.006));
    shin.prims.push(gold(S.box(0.2, 0.03, 0.21, 0.004).at(x, 0.19 - 0.115, 0.01).blend(0.003)), moss([x - sx * 0.07, 0.075, 0.12], 0.04));
    shin.hard.push(box(0.2, 0.2, 0.26).at(x, 0.1, 0.04).color(stone).pbr(0.92).far());
  }
  // authored large: brought down to the height its scale expects
  const F = 0.8;
  for (const n of N.nodes) { n.o = mul3(n.o, F); for (const q of n.prims) q.scale(F); for (const h of n.hard) h.scale(F, F, F); }
  return { kind: 'ht.idol', attack: 'slam', nodes: finish(N.nodes) };
}

function idolAnim(rig, inner, c, base) {
  const { R } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk, dead = c.dead > 0;
  const k = c.moving && !dead ? 1 : 0, g = t * 4.6 + ph;
  const L = rig.legs || [], Sh = rig.shins || [];
  for (let i = 0; i < L.length; i++) { const sg = i ? -1 : 1; R(L[i], -Math.sin(g) * sg * 0.42 * k); R(Sh[i], k * Math.max(0, Math.cos(g) * sg) * 0.55); }
  base.upperBody(rig, c, 'slam');
  const A = rig.arms || [], F = rig.forearms || [];
  if (a < 0 && !dead) for (let i = 0; i < A.length; i++) { const sg = i ? -1 : 1; R(A[i], Math.sin(g) * sg * 0.3 * k, 0, sg * 0.04); R(F[i], -0.12 - 0.15 * k); }
  // the face it shows: calm at rest, snarling in a fight, weeping when it falls
  const hd = rig.head;
  if (hd) {
    const want = dead ? Math.PI : a >= 0 || k ? Math.PI / 2 : 0, u = hd.userData;
    u.hy = u.hy == null ? want : u.hy + (want - u.hy) * 0.1;
    hd.rotation.y += u.hy;
    hd.rotation.x *= 0.4;
  }
  if (rig.torso) rig.torso.rotation.z += k * Math.sin(g) * 0.04;
  inner.position.y = k * Math.abs(Math.sin(g)) * 0.018 * s;
  base.die(inner, c);
}

// =====================================================================================
//  RING-CAP ANCIENT
// =====================================================================================
function capAncient(def, o = {}) {
  const capC = col(o.cap, 0xb8342a), spot = col(o.spot, 0xf0ead8), stem = col(o.stem, 0xe8dcc0), gill = col(o.gill, 0xc8a888), mossC = col(o.moss, 0x4a7a3a), glow = col(o.glow, 0xa8ffe0);
  const stemD = tone(stem, 0, 0.04, -0.14), stemL = tone(stem, 0, -0.02, 0.04), capD = tone(capC, -0.01, 0.02, -0.1), dark = 0x241a16, root = mix(stem, 0x8a6a4a, 0.45);
  const rnd = rng(hashStr((def.id || 'cap') + ':cap'));
  const fl = (q, c = stem) => q.color(c).bump(0.006, 30, 'ridges').tint(0.16, 12).pbr(0.78);
  const myc = (q, c = stemL) => q.color(c).bump(0.005, 44, 'ridges').tint(0.14, 20).pbr(0.7);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const TO = [0, 0.3, 0], CO = [0, 0.98, 0.05], CY = 1.03;
  const torso = N('torso', 'root', TO, { rig: 'torso', detail: 0.5 });
  {
    const p = torso.prims;
    p.push(fl(S.ellipsoid(0.23, 0.15, 0.23).at(0, 0.32, 0)));
    p.push(...S.limb([[0, 0.3, 0], [0.03, 0.56, 0.02], [0.0, 0.82, 0.05], [-0.01, 1.0, 0.055]], [0.2, 0.165, 0.145, 0.16]).map((q) => fl(q.blend(0.05))));
    p.push(S.ellipsoid(0.2, 0.12, 0.2).at(0, 0.3, 0).color(root).paint(0.06));
    // no true face: two dark hollows and a split under the brim
    for (const sx of [1, -1]) { p.push(S.ellipsoid(0.036, 0.05, 0.05).rot(0, 0, sx * 12).at(sx * 0.062, 0.89, 0.185).cut(0.012).color(dark)); torso.hard.push(H.sphere(0.01, 6).at(sx * 0.06, 0.888, 0.158).color(glow).glow(1.6).lod(2)); }
    p.push(S.ellipsoid(0.085, 0.02, 0.06).rot(0, 0, -7).at(0.005, 0.795, 0.18).cut(0.008).color(dark));
    p.push(S.ellipsoid(0.03, 0.012, 0.05).rot(0, 0, 30).at(0.085, 0.805, 0.16).cut(0.006).color(dark));
    // the ragged skirt-ring halfway up the stem
    const ragged = cached('htSkirt', () => {
      const g = new THREE.LatheGeometry([[0.15, 0.03], [0.2, 0.02], [0.27, -0.03], [0.31, -0.1]].map(([a, b]) => new THREE.Vector2(a, b)), 28), q = g.attributes.position;
      for (let i = 0; i < q.count; i++) { const r = Math.hypot(q.getX(i), q.getZ(i)), an = Math.atan2(q.getZ(i), q.getX(i)); if (r > 0.25) { const d = 1 + 0.16 * Math.sin(an * 7) * Math.sin(an * 3 + 1) + 0.06 * Math.sin(an * 17); q.setXYZ(i, q.getX(i) * d, q.getY(i) - Math.max(0, d - 1) * 0.12, q.getZ(i) * d); } }
      g.computeVertexNormals();
      return g;
    });
    torso.hard.push(H.geo(ragged).at(0.02, 0.63, 0.03).color(stemD).pbr(0.85).shade((x, y, z) => (Math.hypot(x, z) > 0.27 ? gill : null)));
    // moss on the shoulders and small toadstools growing from it
    for (const [x, y, z, r] of [[0.14, 0.84, -0.02, 0.07], [-0.15, 0.82, 0.0, 0.065], [0.05, 0.66, -0.15, 0.06], [-0.12, 0.5, 0.12, 0.05], [0.16, 0.42, 0.1, 0.05]]) p.push(S.ellipsoid(r, r * 0.6, r).at(x, y, z).color(rnd() > 0.5 ? mossC : tone(mossC, 0.02, 0, 0.07)).bump(0.007, 44, 'noise').pbr(0.95).blend(0.014));
    for (const [x, y, z, hgt, lean] of [[0.2, 0.85, -0.04, 0.1, 30], [0.17, 0.87, 0.06, 0.07, 18], [-0.2, 0.83, -0.03, 0.09, -32], [-0.17, 0.86, 0.07, 0.06, -15], [0.08, 0.68, -0.2, 0.07, 0]]) {
      const d = norm3([Math.sin(lean * DEG), Math.cos(lean * DEG), z < -0.1 ? -0.8 : 0]);
      torso.hard.push(bar([x, y, z], add3([x, y, z], mul3(d, hgt)), 0.009, stemL, 5).lod(2));
      torso.hard.push(orient(H.lathe([[0.001, 0.03], [0.02, 0.026], [0.036, 0.012], [0.04, 0], [0.001, 0.004]], 8), add3([x, y, z], mul3(d, hgt)), d).color(capC).pbr(0.5).shade((px, py) => (py > 0.022 ? spot : null)).lod(2));
    }
    torso.hard.push(H.cyl(0.14, 0.19, 0.66, 7).at(0.01, 0.64, 0.03).color(stem).pbr(0.8).far());
  }
  // the cap: a broad scarlet dome flecked with warts, tan gills beneath
  const cap = N('cap', 'torso', CO, { rig: 'head', detail: 0.52 });
  {
    const p = cap.prims, cz = 0.05, R0 = 0.54;
    const cs = (q, c = capC) => q.color(c).tint(0.14, 7).pbr(0.42);
    p.push(cs(S.ellipsoid(R0, 0.21, R0).at(0, CY, cz)));
    p.push(cs(S.ellipsoid(0.32, 0.17, 0.32).at(0, CY + 0.11, cz).blend(0.09)));
    p.push(S.torus(R0 - 0.03, 0.05).at(0, CY - 0.01, cz).color(capD).paint(0.03));
    p.push(S.box(1.4, 0.3, 1.4, 0).at(0, CY - 0.17, cz).cut(0.012).color(gill));
    p.push(S.cyl(0.19, 0.06, 0.02).at(0, CY - 0.03, cz).color(stemL).pbr(0.8).blend(0.03));
    for (let i = 0; i < 28; i++) p.push(S.box(0.34, 0.03, 0.008, 0).at(0.34, CY - 0.02, 0).rot(0, (i / 28) * 360, 0).at(0, 0, cz).color(tone(gill, 0, 0.02, -0.16)).paint(0.003, -0.006));
    const top = (r) => CY + Math.max(0.21 * Math.sqrt(Math.max(0, 1 - (r / R0) ** 2)), r < 0.32 ? 0.11 + 0.17 * Math.sqrt(1 - (r / 0.32) ** 2) : 0);
    for (let i = 0; i < 30; i++) {
      const r = 0.06 + Math.sqrt(rnd()) * 0.43, an = rnd() * 6.28 + i, wr = 0.022 + rnd() * 0.03;
      p.push(S.ellipsoid(wr, wr * 0.42, wr * (0.8 + rnd() * 0.4)).rot(0, rnd() * 180, 0).at(Math.cos(an) * r, top(r) + 0.004, cz + Math.sin(an) * r).color(i % 4 ? spot : tone(spot, 0, 0.04, -0.07)).pbr(0.8).blend(0.006));
    }
    cap.hard.push(H.lathe([[0.001, 0.29], [0.2, 0.26], [0.38, 0.16], [0.52, 0.02], [0.5, -0.02], [0.001, -0.02]], 10).at(0, CY, cz).color(capC).pbr(0.5).shade((x, y) => (y < 0 ? gill : null)).far());
  }
  // a slow fall of glowing spores from under the brim: two flights, so one is always in the air
  for (let j = 0; j < 2; j++) {
    const sp = N(`spores${j}`, 'cap', [0, CY - 0.04, 0.05], { rig: 'spores' });
    for (let i = 0; i < 9; i++) { const an = rnd() * 6.28, r = 0.22 + rnd() * 0.3; sp.hard.push(octa().scale(0.008 + rnd() * 0.007).rot(rnd() * 90, rnd() * 90, 0).at(Math.cos(an) * r, CY - 0.06 - rnd() * 0.16, 0.05 + Math.sin(an) * r).color(i % 3 ? glow : mix(glow, 0xffffff, 0.5)).glow(1.8).lod(1)); }
  }
  // arms of bundled mycelium ending in club fists
  for (const sx of [1, -1]) {
    const sd = sx > 0 ? 'L' : 'R', X = sideX(sx), Sp = X([0.15, 0.78, 0.04]), E = X([0.4, 0.6, 0.07]), W = X([0.48, 0.33, 0.14]);
    const strand = (a, b, r, tw, n = 3) => { const out = []; for (let i = 0; i < n; i++) { const an = (i / n) * 6.28 + tw, off = (t) => [Math.cos(an + t * 2.4) * r * 0.75, 0, Math.sin(an + t * 2.4) * r * 0.75]; out.push(...S.limb([add3(a, off(0)), add3(lerp3(a, b, 0.5), off(0.5)), add3(b, off(1))], [r, r * 0.92, r * 0.84]).map((q) => myc(q.blend(0.012), i % 2 ? stemL : stem))); } return out; };
    const arm = N(`arm${sd}`, 'torso', Sp, { rig: 'arms', detail: 0.5, minRes: 16 });
    arm.prims.push(myc(S.sphere(0.075).at(...Sp)), ...strand(Sp, E, 0.045, sx), myc(S.sphere(0.058).at(...E).blend(0.02)));
    arm.hard.push(bar(Sp, E, 0.06, stem, 5).far());
    const fore = N(`fore${sd}`, `arm${sd}`, E, { rig: 'forearms', detail: 0.5, minRes: 16 });
    fore.prims.push(myc(S.sphere(0.056).at(...E)), ...strand(E, W, 0.042, sx * 2, 3));
    const fist = add3(W, [sx * 0.01, -0.07, 0.01]);
    fore.prims.push(myc(S.ellipsoid(0.1, 0.11, 0.1).at(...fist).blend(0.03), stemD));
    for (let i = 0; i < 6; i++) { const an = (i / 6) * 6.28; fore.prims.push(myc(S.sphere(0.04 + rnd() * 0.015).at(fist[0] + Math.cos(an) * 0.07, fist[1] - 0.03 + (i % 2) * 0.05, fist[2] + Math.sin(an) * 0.07).blend(0.02), i % 2 ? root : stemD)); }
    fore.hard.push(bar(E, W, 0.055, stem, 5).far(), H.sphere(0.1, 6).at(...fist).color(stemD).pbr(0.8).far());
  }
  // three root-legs: one before, two behind
  for (let i = 0; i < 3; i++) {
    const an = [Math.PI / 2, Math.PI * 7 / 6, Math.PI * 11 / 6][i], ca = Math.cos(an), sa = Math.sin(an), nm = ['F', 'R', 'L'][i];
    const at = (r, y) => [ca * r, y, sa * r];
    const [, lo] = limb2(N, [`leg${nm}`, `shin${nm}`], 'root', ['legs', 'shins'], [at(0.11, 0.3), at(0.3, 0.26), at(0.42, 0.06)], [0.1, 0.075, 0.05], (q) => fl(q, root), { color: root, detail: 0.5 });
    for (let j = -1; j <= 1; j++) { const a2 = an + j * 0.55; lo.prims.push(fl(S.capsule(at(0.42, 0.06), [ca * 0.42 + Math.cos(a2) * 0.14, 0.02, sa * 0.42 + Math.sin(a2) * 0.14], 0.04, 0.016).blend(0.02), root)); }
  }
  return { kind: 'ht.cap', attack: 'slam', nodes: finish(N.nodes) };
}

function capAnim(rig, inner, c, base) {
  const { R, P } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk, dead = c.dead > 0;
  const k = c.moving && !dead ? 1 : 0, g = t * 5.2 + ph, idle = Math.sin(t * 1.1 + ph);
  const L = rig.legs || [], Sh = rig.shins || [];
  for (let i = 0; i < L.length; i++) {
    const f = g + i * 2.094, lift = Math.max(0, -Math.cos(f)), sg = i === 1 ? -1 : 1;
    if (i === 0) { R(L[i], Math.sin(f) * 0.3 * k - lift * 0.22 * k); R(Sh[i], lift * 0.3 * k); }
    else { R(L[i], Math.sin(f) * 0.3 * k, 0, -sg * lift * 0.25 * k); R(Sh[i], 0, 0, -sg * lift * 0.25 * k); }
  }
  base.upperBody(rig, c, 'slam');
  const A = rig.arms || [], F = rig.forearms || [];
  if (a < 0 && !dead) for (let i = 0; i < A.length; i++) { const sg = i ? -1 : 1; R(A[i], Math.sin(g + i * 3.1) * 0.25 * k + idle * 0.03, 0, sg * (0.05 + 0.04 * idle)); R(F[i], -0.1 - 0.1 * k, 0, 0); }
  if (rig.torso) { rig.torso.rotation.z += Math.sin(g) * 0.05 * k + idle * 0.012; rig.torso.rotation.x *= 0.6; }
  if (rig.head) R(rig.head, idle * 0.035 + k * Math.sin(g * 2) * 0.03 + (a >= 0 ? -0.12 * Math.sin(a * Math.PI) : 0), 0, Math.sin(t * 0.8 + ph * 2) * 0.03);
  (rig.spores || []).forEach((q, i) => { const u = ((t * 0.22 + i * 0.5 + ph * 0.1) % 1 + 1) % 1; P(q, Math.sin(t * 0.7 + i * 2) * 0.02, -u * 0.5, 0); q.rotation.y = t * 0.3 + i; q.scale.setScalar(dead ? 0.01 : Math.max(0.01, Math.sin(u * Math.PI))); });
  inner.position.y = k * Math.abs(Math.sin(g * 1.5)) * 0.015 * s;
  base.die(inner, c);
}

// =====================================================================================
//  stock figures re-dressed
// =====================================================================================
const _cv = new THREE.Vector3();
/** centre of a sculpt prim or hard piece in its node's space */
function centreOf(x) {
  if (x.geo) { if (!x.geo.boundingSphere) x.geo.computeBoundingSphere(); _cv.copy(x.geo.boundingSphere.center); } else if (x.p && x.p.a) _cv.set((x.p.a[0] + x.p.b[0]) / 2, (x.p.a[1] + x.p.b[1]) / 2, (x.p.a[2] + x.p.b[2]) / 2); else _cv.set(0, 0, 0);
  return _cv.applyMatrix4(x.m);
}
/** where a ray from `from` along `dir` first meets the body whose distance field is f */
function hitField(f, from, dir, max = 1.2) {
  let t = 0;
  for (let i = 0; i < 40 && t < max; i++) { const d = f(from[0] + dir[0] * t, from[1] + dir[1] * t, from[2] + dir[2] * t); if (d < 0.0012) break; t += Math.max(d * 0.9, 0.002); }
  return add3(from, mul3(dir, t));
}
/** a vine wound round a limb or trunk: a helix about the Y axis from y0 to y1, with thorns */
function briarWind(y0, y1, rx, rz, turns, briar, thorn, opt = {}) {
  const pts = [], out = [], n = Math.max(8, Math.round(turns * 12)), a0 = opt.a0 || 0;
  for (let i = 0; i <= n; i++) { const t = i / n, a = a0 + t * turns * 6.283, k = opt.taper ? lerp(1, opt.taper, t) : 1; pts.push([Math.cos(a) * rx * k + (opt.x || 0), lerp(y0, y1, t), Math.sin(a) * rz * k + (opt.z || 0)]); }
  out.push(H.tube(pts, opt.r ?? 0.006, n * 2, 4).color(briar).pbr(0.7).lod(opt.lod ?? 2));
  for (let i = 1; i < n; i += 2) { const p = pts[i], d = norm3([p[0] - (opt.x || 0), 0.25, p[2] - (opt.z || 0)]); out.push(spike(p, d, (opt.thorn ?? 0.022), 0.005, thorn, [0, 1, 0], 0.25).lod(1)); }
  return out;
}

// =====================================================================================
//  SILVERBACK THRONE-GUARD
// =====================================================================================
function silverbackGuard(def, o = {}) {
  const furC = col(o.fur, 0x26201e), saddle = col(o.saddle, 0xb8b8b4), armor = col(o.armor, 0x8a6a3a), cloth = col(o.cloth, 0xe0a82a), trim = col(o.trim, 0xe8dcc0);
  const hardwood = 0x4a2e1c, woodL = 0x6a4428, leather = 0x3a2a1e, bronze = mix(armor, 0xd8a040, 0.45);
  const ho = { species: 'ape', build: 'heavy', outfit: 'loincloth', weapon: 'club', skin: furC, cloth, armor, trim };
  const desc = humanoid({ ...def }, ho), P = proportions(ho), T = P.torso, cw = P.chestW / 2, cd = P.chestD / 2, U = P.upper, ws = desc.wscale || 1;
  for (const n of desc.nodes) n.detail = (n.detail ?? 1) * (n.name === 'head' ? 0.74 : n.name === 'weaponR' ? 0.6 : 0.62);
  const by = Object.fromEntries(desc.nodes.map((n) => [n.name, n]));
  const silver = (q) => q.color(saddle).bump(0.0045, 40, 'fur').tint(0.16, 16).pbr(0.85);
  const wd = (q, c = hardwood) => q.color(c).bump(0.004, 26, 'ridges').tint(0.2, 30).pbr(0.7);
  const bz = (q) => q.color(bronze).tint(0.2, 30).pbr(0.38, 0.85);
  // the silver saddle across the back and down the thighs
  by.torso.prims.push(silver(S.ellipsoid(cw * 1.1, T * 0.36, cd * 0.85).at(0, T * 0.44, -cd * 0.7)).paint(0.05));
  for (const [nm, sx] of [['legL', 1], ['legR', -1]]) by[nm].prims.push(silver(S.ellipsoid(P.rThigh * 1.3, P.thigh * 0.5, P.rThigh * 1.2).at(sx * P.rThigh * 0.3, -P.thigh * 0.3, -P.rThigh * 0.7)).paint(0.03));
  // a bronze-studded hardwood breastplate on straps
  {
    const f = distanceField(by.torso.prims), y = T * 0.66, front = hitField(f, [0, y, 0.6], [0, 0, -1])[2], side = hitField(f, [cw * 0.62, y, 0.6], [0, 0, -1])[2];
    const p = by.torso.prims, h = by.torso.hard, w = cw * 0.8, hh = T * 0.21;
    for (const sx of [1, -1]) {
      const yaw = Math.atan2(front - side, cw * 0.62) / DEG * sx;
      p.push(wd(S.box(w, hh * 2, 0.036, 0.014).rot(0, yaw, 0).at(sx * w * 0.5, y, (front + side) / 2 + 0.014).blend(0.004), sx > 0 ? hardwood : woodL));
      p.push(bz(S.box(w * 1.04, 0.022, 0.044, 0.006).rot(0, yaw, 0).at(sx * w * 0.5, y + hh, (front + side) / 2 + 0.016).blend(0.003)), bz(S.box(w * 1.04, 0.022, 0.044, 0.006).rot(0, yaw, 0).at(sx * w * 0.5, y - hh, (front + side) / 2 + 0.016).blend(0.003)));
      for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) h.push(H.sphere(0.012, 8).at(sx * w * (0.25 + i * 0.3), y + (j - 0.5) * hh * 0.9, lerp(front, side, (0.25 + i * 0.3) * 0.8 / 0.62 * 0.62) + 0.034).color(bronze).pbr(0.35, 0.9).lod(2));
      // straps over the shoulder and round the ribs
      p.push(S.capsule([sx * cw * 0.5, y + hh, front], [sx * cw * 0.56, T + 0.04, 0], 0.034).color(leather).pbr(0.8).paint(0.003, 0.007), S.capsule([sx * cw * 0.56, T + 0.04, 0], [sx * cw * 0.1, T * 0.56, -cd], 0.034).color(leather).pbr(0.8).paint(0.003, 0.007));
      p.push(S.capsule([sx * w, y - hh * 0.6, side], [sx * cw * 1.0, T * 0.5, -cd * 0.4], 0.03).color(leather).pbr(0.8).paint(0.003, 0.007));
    }
    p.push(bz(S.box(0.03, hh * 2.1, 0.05, 0.008).at(0, y, front + 0.02).blend(0.003)));
    h.push(H.cyl(0.036, 0.04, 0.016, 10).rot(90, 0, 0).at(0, y, front + 0.046).color(bronze).pbr(0.35, 0.9).lod(2));
    for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.5; h.push(box(0.008, 0.026, 0.006).rot(0, 0, -a / DEG).at(Math.sin(a) * 0.02, y + Math.cos(a) * 0.016, front + 0.056).color(trim).pbr(0.6).lod(1)); }
  }
  // boar-tusk armbands
  for (const [nm, sx] of [['armL', 1], ['armR', -1]]) {
    const r = P.rUpper * 1.12, y = -U * 0.5;
    by[nm].prims.push(S.cyl(r * 2.6, 0.034, 0).at(0, y, 0).color(leather).pbr(0.8).paint(0.003, 0.007));
    for (let i = 0; i < 4; i++) { const a = (i - 1.5) * 0.62 + (sx > 0 ? 0 : Math.PI), d = [Math.cos(a), 0, Math.sin(a)]; by[nm].hard.push(spike([d[0] * r * 1.05, y - 0.012, d[2] * r * 1.05], norm3([d[0] * 0.75, 1, d[2] * 0.75]), 0.085, 0.015, trim, d, -0.3).lod(2)); }
  }
  // the weapon: a temple door-post, banded in bronze, its carved head-block still on it
  if (by.weaponR) {
    const p = [], h = [];
    p.push(wd(S.box(0.058, 0.62, 0.058, 0.01).at(0, 0.22, 0), woodL));
    p.push(S.cyl(0.05, 0.14, 0.01).at(0, 0.0, 0).color(leather).pbr(0.85).bump(0.004, 60, 'weave').blend(0.004));
    p.push(wd(S.box(0.1, 0.3, 0.1, 0.012).at(0, 0.66, 0).blend(0.008)), wd(S.box(0.125, 0.045, 0.125, 0.01).at(0, 0.83, 0).blend(0.004), woodL), wd(S.box(0.085, 0.04, 0.085, 0.01).at(0, 0.87, 0).blend(0.004)));
    for (const y of [0.5, 0.8]) p.push(bz(S.box(0.112, 0.03, 0.112, 0.004).at(0, y, 0).blend(0.003)));
    // a snarling face on the block, worn by hands and weather
    p.push(S.box(0.07, 0.014, 0.03, 0).at(0, 0.71, 0.05).cut(0.003).color(0x1e120a), S.box(0.06, 0.03, 0.03, 0.004).at(0, 0.6, 0.05).cut(0.003).color(0x1e120a));
    for (const sx of [1, -1]) { p.push(S.sphere(0.012).at(sx * 0.022, 0.685, 0.052).cut(0.003).color(0x1e120a)); h.push(H.cone(0.007, 0.02, 4).rot(180, 0, 0).at(sx * 0.018, 0.607, 0.046).color(trim).pbr(0.6).lod(1)); }
    p.push(wd(S.box(0.03, 0.04, 0.03, 0.006).at(0, 0.648, 0.05).blend(0.004), woodL));
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283 + 0.39; h.push(H.sphere(0.008, 6).at(Math.cos(a) * 0.078, 0.8, Math.sin(a) * 0.078).color(bronze).pbr(0.35, 0.9).lod(1)); }
    h.push(H.cone(0.016, 0.07, 5).at(0, 0.925, 0).color(0x4a4a4e).pbr(0.45, 0.9).lod(2), box(0.058, 0.9, 0.058).at(0, 0.4, 0).color(hardwood).pbr(0.8).far());
    const wk = ws * 0.82;
    for (const q of p) q.scale(wk);
    for (const q of h) q.scale(wk, wk, wk);
    by.weaponR.prims = p; by.weaponR.hard = h;
  }
  return { ...desc, stock: desc.kind, kind: 'ht.silverback' };
}

function silverbackAnim(rig, inner, c, base) {
  runAnimator(rig.stock, rig, inner, c);
  if (c.dead > 0 || c.atk >= 0 || c.moving) return;
  // between blows it rests on the knuckles of its free hand; now and then it beats its chest with it
  const { R } = base, t = c.t, ph = c.phase || 0, A = rig.arms || [], F = rig.forearms || [];
  const cyc = ((t * 0.17 + ph * 0.07) % 1 + 1) % 1, beat = cyc > 0.8 ? Math.sin(((cyc - 0.8) / 0.2) * Math.PI) : 0, rest = 1 - beat;
  if (rig.torso) rig.torso.rotation.x += 0.2 * rest - 0.14 * beat;
  if (rig.head) rig.head.rotation.x += -0.18 * rest - 0.16 * beat;
  R(A[0], -0.42 * rest - 0.8 * beat, 0, 0.1 - 0.42 * beat);
  R(F[0], -0.04 * rest - (1.7 + 0.28 * Math.sin(t * 17)) * beat);
}

// =====================================================================================
//  QUEEN'S THORN CHAMPION
// =====================================================================================
/** a folded moth forewing hanging from the origin down -Y: unit long, unit wide at the hem, cupped round the back */
function mothWingGeo(fine = 1) {
  return cached(`htMoth${fine}`, () => {
    const n = fine ? 30 : 6, m = fine ? 14 : 3, pos = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, w = 0.5 * (0.16 + 0.84 * Math.pow(Math.sin(Math.min(1, t * 1.12) * Math.PI * 0.5), 0.8)) * (t > 0.86 ? Math.sqrt(Math.max(0, 1 - ((t - 0.86) / 0.14) ** 2)) * 0.5 + 0.5 : 1);
      for (let j = 0; j <= m; j++) { const u = j / m - 0.5; pos.push(u * 2 * w + 0.14 * t, -t, 0.9 * u * u * w - 0.13 * Math.sin(Math.min(1, t * 1.5) * Math.PI * 0.5)); }
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j, b = a + m + 1; idx.push(a, a + 1, b + 1, a, b + 1, b); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  });
}
function thornChampion(def, o = {}) {
  const armor = col(o.armor, 0x3a8a7a), briar = col(o.briar, 0x3a5a2a), rose = col(o.rose, 0xd85a9a), wing = col(o.wing, 0xd8c8a0), trim = col(o.trim, 0xe8e8f0), glow = col(o.glow, 0xa8ffe0);
  const thorn = mix(briar, 0x2a1a12, 0.45), wingD = mix(wing, 0x5a4030, 0.6), leaf = tone(briar, 0.02, 0.1, 0.08), armD = tone(armor, 0, 0.04, -0.12);
  const ho = { species: 'elf', outfit: 'barbed', weapon: 'greatsword', helm: 'full', skin: col(o.skin, 0xe8dce6), cloth: rose, cloth2: wing, armor, trim };
  const desc = humanoid({ ...def }, ho), P = proportions(ho), T = P.torso, R = P.headR, cw = P.chestW / 2, cd = P.chestD / 2, ws = desc.wscale || 1;
  for (const n of desc.nodes) n.detail = (n.detail ?? 1) * (n.name === 'head' ? 0.7 : 0.56);
  const by = Object.fromEntries(desc.nodes.map((n) => [n.name, n]));
  // the forged cloak comes off: this one wears wings
  for (const nm of ['torso', 'root']) {
    const n = by[nm], y0 = nm === 'root' ? P.hipY : 0, behind = (x) => { const c = centreOf(x); return c.z < -cd - 0.028 && c.y - y0 < T + 0.02 && !(x.metal > 0.5); };
    n.prims = n.prims.filter((x) => !behind(x)); n.hard = n.hard.filter((x) => !behind(x));
  }
  // living rose-briar binds the plates: round the trunk, the arms and the thighs
  by.torso.hard.push(...briarWind(0.03, T * 0.92, cw * 0.92 + 0.03, cd + 0.036, 2.3, briar, thorn, { r: 0.0075, thorn: 0.026, taper: 1.08 }));
  for (const [nm, sx] of [['armL', 1], ['armR', -1]]) by[nm].hard.push(...briarWind(-0.03, -P.upper * 0.96, P.rUpper + 0.024, P.rUpper + 0.024, 1.6, briar, thorn, { a0: sx > 0 ? 0 : 3.1 }));
  for (const [nm, sx] of [['foreL', 1], ['foreR', -1]]) by[nm].hard.push(...briarWind(-0.01, -P.fore * 0.8, P.rFore + 0.022, P.rFore + 0.022, 1.4, briar, thorn, { a0: sx > 0 ? 1 : 4.1, taper: 0.85 }));
  for (const [nm, sx] of [['legL', 1], ['legR', -1]]) by[nm].hard.push(...briarWind(-0.04, -P.thigh * 0.95, P.rThigh + 0.026, P.rThigh + 0.026, 1.5, briar, thorn, { a0: sx > 0 ? 2 : 5.1, taper: 0.86 }));
  // it flowers at the shoulders
  const bloom = (at, r, up) => {
    const out = [ico().scale(r * 0.42).at(...add3(at, mul3(up, r * 0.3))).color(tone(rose, 0, 0, -0.1)).pbr(0.6)];
    for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 5; i++) {
      const a = (i / 5) * 6.283 + ring * 0.63, side = norm3(cross3(up, [Math.cos(a), 0.2, Math.sin(a)])), d = norm3(add3(mul3(up, 0.7 - ring * 0.4), mul3(side, 0.8 + ring * 0.3)));
      out.push(orient(octa().scale(r * (0.5 + ring * 0.12), r * (0.62 + ring * 0.1), r * 0.2).at(0, r * 0.5, 0), add3(at, mul3(up, r * 0.1)), d, up).color(ring ? rose : tone(rose, 0, 0.04, 0.07)).pbr(0.6).lod(ring ? 1 : 2));
    }
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.5, d = norm3(add3(mul3(up, 0.15), [Math.cos(a), 0, Math.sin(a)])); out.push(orient(octa().scale(r * 0.42, r * 0.95, r * 0.08).at(0, r * 0.9, 0), at, d, up).color(leaf).pbr(0.7).lod(1)); }
    return out;
  };
  for (const [nm, sx] of [['armL', 1], ['armR', -1]]) {
    by[nm].hard.push(...bloom([sx * 0.025, 0.065, 0.02], 0.05, norm3([sx * 0.4, 1, 0.25])), ...bloom([sx * 0.05, 0.035, -0.045], 0.036, norm3([sx * 0.7, 0.8, -0.5])), ...bloom([sx * 0.01, 0.05, 0.065], 0.03, norm3([sx * 0.1, 0.7, 0.9])));
  }
  by.torso.hard.push(...bloom([cw * 0.5, T * 0.5, cd + 0.045], 0.03, norm3([0.3, 0.3, 1])));
  // the helm: a seed-pod with two thorn-antlers, and the light behind the eye-slit
  {
    const h = by.head.hard, p = by.head.prims;
    p.push(S.capsule([0, R * 1.0, -R * 0.05], [0, R * 2.05, -R * 0.42], R * 0.52, R * 0.05).color(armor).tint(0.12, 20).pbr(0.3, 0.6).blend(0.03));
    for (let i = 0; i < 6; i++) p.push(S.box(R * 0.03, R * 1.6, R * 2.6, 0).rot(0, i * 30, 0).at(0, R * 1.3, -R * 0.1).color(armD).paint(0.003, -0.004));
    for (const sx of [1, -1]) {
      const pts = [[sx * R * 0.78, R * 0.62, -R * 0.1], [sx * R * 1.3, R * 1.25, -R * 0.3], [sx * R * 1.42, R * 2.1, -R * 0.25], [sx * R * 1.18, R * 2.95, -R * 0.05]];
      h.push(H.tube(pts, [R * 0.15, R * 0.12, R * 0.085, R * 0.02], 14, 6).color(thorn).pbr(0.55));
      h.push(spike(pts[1], norm3([sx * 0.9, 0.5, 0.3]), R * 0.62, R * 0.09, thorn, [0, 1, 0], 0.3), spike(lerp3(pts[1], pts[2], 0.6), norm3([sx * 0.5, 0.6, 0.7]), R * 0.6, R * 0.075, thorn, [0, 1, 0], 0.3));
      h.push(spike(pts[2], norm3([sx * 0.9, 0.7, -0.4]), R * 0.55, R * 0.065, thorn, [0, 1, 0], 0.3).lod(2));
    }
    h.push(H.torus(R * 1.19, R * 0.06, 12, 4, Math.PI * 0.62).rot(90, 0, 0).rot(0, -34.2, 0).at(0, R * 0.12, -R * 0.02).color(glow).glow(1.9).pbr(0.4));
    h.push(...bloom([0, R * 0.98, R * 0.74], R * 0.26, norm3([0, 0.5, 1])));
  }
  // a cloak that is a pair of folded pale moth wings
  const pale = rgb(wing), dk = rgb(wingD), rs = rgb(mix(rose, wing, 0.3)), wh = rgb(mix(wing, 0xffffff, 0.6));
  const mothShade = (x, y) => {
    const t = -y, u = x - 0.14 * t, d = Math.hypot(u - 0.04, (t - 0.64) * 0.85);
    if (d < 0.035) return wh;
    if (d < 0.085) return dk;
    if (d < 0.13) return rs;
    if (d < 0.165) return dk;
    if (t > 0.93) return dk;
    if (t > 0.84) return Math.sin(u * 30) > 0 ? dk : wh;
    if (t < 0.13) return mixRgb(pale, wh, 0.7);
    const wave = 0.03 * Math.sin(u * 16);
    if (Math.abs(t - 0.34 - wave) < 0.028 || Math.abs(t - 0.44 - wave) < 0.014) return mixRgb(pale, dk, 0.7);
    if (Math.abs(Math.sin(u * 24)) < 0.22) return mixRgb(pale, dk, 0.22);
    return null;
  };
  const LEN = T + P.thigh + P.shin * 0.75, extra = [];
  for (const sx of [1, -1]) {
    const g = H.geo(mothWingGeo(1)).scale(sx * LEN * 0.66, LEN, LEN * 0.66).color(wing).pbr(0.9).shade(mothShade).near(), gf = H.geo(mothWingGeo(0)).scale(sx * LEN * 0.66, LEN, LEN * 0.66).color(mix(wing, wingD, 0.2)).pbr(0.9).far();
    extra.push({ name: `cloak${sx > 0 ? 'L' : 'R'}`, parent: 'torso', rig: 'cloak', pos: [sx * cw * 0.2, T - 0.01, -cd - 0.05], rot: [7, sx * -9, sx * 4], prims: [], hard: [g, gf, H.sphere(0.03, 6).scale(1.2, 0.8, 0.8).color(mix(wing, 0xffffff, 0.4)).pbr(0.95).lod(2)] });
  }
  by.torso.hard.push(H.sphere(1, 8).scale(cw * 0.86, 0.06, 0.05).at(0, T - 0.01, -cd - 0.04).color(mix(wing, 0xffffff, 0.3)).pbr(0.95).lod(2));
  // the sword: a blade like one long thorn, grown not forged
  if (by.weaponR) {
    const h = [], ivory = mix(thorn, 0xe8e0c8, 0.75);
    h.push(H.cyl(0.013, 0.015, 0.2, 7).at(0, -0.02, 0).color(thorn).pbr(0.7));
    for (let i = 0; i < 5; i++) h.push(H.torus(0.0155, 0.004, 8, 4).rot(90, 0, 0).at(0, -0.09 + i * 0.035, 0).color(briar).pbr(0.7).lod(1));
    h.push(...bloom([0, -0.135, 0], 0.03, [0, -1, 0]));
    for (const sz of [1, -1]) h.push(spike([0, 0.085, sz * 0.008], norm3([0, 0.45, sz]), 0.11, 0.014, thorn, [0, 1, 0], 0.5));
    h.push(H.sphere(0.024, 7).scale(0.8, 1.2, 1.3).at(0, 0.088, 0).color(briar).pbr(0.6));
    h.push(spike([0, 0.09, 0], [0, 1, 0], 1.02, 0.036, ivory, [0, 0, 1], 0.05, 0.36).shade((x, y) => (y < 0.16 ? rgb(thorn) : y < 0.34 ? mixRgb(rgb(thorn), rgb(ivory), (y - 0.16) / 0.18) : y > 0.86 ? rgb(mix(ivory, glow, 0.5)) : null)).pbr(0.3, 0.1));
    for (let i = 0; i < 3; i++) h.push(spike([0, 0.2 + i * 0.13, (i % 2 ? -1 : 1) * 0.02], norm3([0, 0.8, i % 2 ? -1 : 1]), 0.05, 0.008, thorn, [0, 1, 0], 0.3).lod(1));
    for (const q of h) q.scale(ws, ws, ws);
    by.weaponR.prims = []; by.weaponR.hard = h;
  }
  return { ...desc, nodes: [...desc.nodes, ...extra], stock: desc.kind, kind: 'ht.champion' };
}

function championAnim(rig, inner, c, base) {
  runAnimator(rig.stock, rig, inner, c);
  const { R } = base, t = c.t, ph = c.phase || 0, dead = c.dead > 0, k = c.moving && !dead ? 1 : 0, hit = c.atk >= 0 && !dead ? bellK(c.atk) : 0;
  (rig.cloak || []).forEach((w, i) => { const sg = sgn(w, i); R(w, 0.05 * Math.sin(t * 1.3 + ph + i) + 0.22 * k + 0.3 * hit, sg * (0.04 * Math.sin(t * 1.1 + ph) - 0.45 * hit), sg * (0.03 * Math.sin(t * 1.7 + ph + i * 2) + 0.12 * k * Math.abs(Math.sin(t * 9.5 + ph)) + 0.5 * hit)); });
}

// =====================================================================================
//  PIXIE SWARM
// =====================================================================================
const PIXIE_Y = 0.62;
const pixieSpin = (i) => (i % 3 === 0 ? -1 : 1) * (1.5 + ((i * 7) % 5) * 0.2);
const ico = () => H.geo(cached('ico1', () => new THREE.IcosahedronGeometry(1, 1)));
/** one hand-high pixie in flight, chest at the origin, flying toward +Z (hard pieces only: it is far too small to sculpt) */
function pixieParts(C, i, K) {
  const hairC = [0xf0e0a0, 0xd8b8e0, 0xb8e0d0, 0xe8e0f0, 0xf0a8c0][i % 5], cl = i % 3 === 2 ? C.cloth2 : C.cloth, h = [];
  const sk = (q) => q.color(C.skin).pbr(0.7), ct = (q, c = cl) => q.color(c).pbr(0.85);
  h.push(sk(ico().scale(0.0165)).at(0, 0.036, 0.008).lod(2));
  h.push(ico().scale(0.0178, 0.015, 0.018).at(0, 0.042, 0.001).color(hairC).pbr(0.7).lod(1));
  h.push(orient(H.cone(0.007, 0.03, 5).at(0, 0.012, 0), [0, 0.046, -0.008], [0, 0.5, -1]).color(hairC).pbr(0.7).lod(0));
  for (const sx of [1, -1]) h.push(orient(H.cone(0.004, 0.016, 3).at(0, 0.008, 0), [sx * 0.015, 0.038, 0.004], [sx, 0.5, -0.3]).color(C.skin).pbr(0.7).lod(0), octa().scale(0.0026, 0.0034, 0.002).at(sx * 0.0065, 0.038, 0.0235).color(0x2a2030).pbr(0.3).lod(0));
  h.push(ct(orient(H.capsule(0.0105, 0.04, 6).at(0, 0, 0), [0, 0.006, -0.003], [0, 1, 0.35])).lod(2));
  // a skirt of petal scraps
  for (let j = 0; j < 5; j++) { const a = (j / 5) * 6.283, d = norm3([Math.cos(a) * 0.55, -1, Math.sin(a) * 0.55 - 0.45]); h.push(ct(orient(ico().scale(0.008, 0.02, 0.003).at(0, 0.016, 0), [Math.cos(a) * 0.005, -0.008, Math.sin(a) * 0.005 - 0.008], d, [Math.cos(a), 0, Math.sin(a)]), j % 2 ? cl : tone(cl, 0, 0, 0.08)).lod(j % 2 ? 0 : 1)); }
  // legs trailing, one arm forward with its thorn
  for (const sx of [1, -1]) {
    h.push(sk(bar([sx * 0.005, -0.014, -0.01], [sx * 0.007, -0.04, -0.03], 0.0042, C.skin, 4)).lod(1), sk(bar([sx * 0.007, -0.04, -0.03], [sx * 0.006, -0.058, -0.056], 0.0036, C.skin, 4)).lod(1));
  }
  h.push(sk(bar([-0.011, 0.02, 0.002], [-0.014, 0.012, 0.022], 0.0034, C.skin, 4)).lod(1), sk(bar([-0.014, 0.012, 0.022], [-0.011, 0.02, 0.04], 0.003, C.skin, 4)).lod(1));
  h.push(sk(bar([0.011, 0.02, 0.002], [0.02, 0.006, -0.012], 0.0034, C.skin, 4)).lod(1));
  h.push(orient(H.cone(0.0026, 0.06, 4).at(0, 0.03, 0), [-0.011, 0.02, 0.036], [0.05, 0.1, 1]).color(i % 2 ? 0xd8d8e4 : 0x5a3a22).pbr(0.4, i % 2 ? 0.8 : 0).lod(1));
  // at distance: a mote of skin and petal
  h.push(octa().scale(0.014, 0.034, 0.014).rot(20, 0, 0).at(0, 0.008, 0).color(mix(C.skin, cl, 0.5)).pbr(0.8).from(3));
  for (const q of h) q.scale(K, K, K);
  return h;
}
function pixieSwarm(def, o = {}) {
  const C = { skin: col(o.skin, 0xe8dce6), wing: col(o.wing, 0xc8f0ff), cloth: col(o.cloth, 0xd85a9a), glow: col(o.glow, 0xa8ffe0) };
  C.cloth2 = tone(C.cloth, 0.08, -0.05, 0.12);
  const count = clamp(Math.round(typeof o.count === 'number' ? o.count : 12), 6, 16), K = 1.5, HC = PIXIE_Y;
  const rnd = rng(hashStr((def.id || 'pixies') + ':swarm'));
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  // the shared glow-lantern at the heart of the ball
  const core = N('core', 'root', [0, HC, 0], { rig: 'core' });
  {
    const h = core.hard, lit = tone(C.glow, 0, 0.1, -0.12);
    h.push(ico().scale(0.04).at(0, HC, 0).color(lit).glow(1.5).pbr(0.4));
    h.push(H.torus(0.043, 0.004, 12, 4).at(0, HC, 0).color(0xd8d8e4).pbr(0.3, 0.9).lod(1), H.torus(0.043, 0.004, 12, 4).rot(0, 90, 0).at(0, HC, 0).color(0xd8d8e4).pbr(0.3, 0.9).lod(1), H.torus(0.043, 0.004, 12, 4).rot(90, 0, 0).at(0, HC, 0).color(0xd8d8e4).pbr(0.3, 0.9).lod(1));
    h.push(H.cone(0.03, 0.03, 6).at(0, HC + 0.052, 0).color(0x7a9a5a).pbr(0.7).lod(2));
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.4; h.push(bar([0, HC + 0.06, 0], [Math.cos(a) * 0.1, HC + 0.15, Math.sin(a) * 0.1], 0.0018, 0xe8e8f0, 3).lod(1)); }
    for (let i = 0; i < 8; i++) { const a = rnd() * 6.283, r = 0.07 + rnd() * 0.12; h.push(octa().scale(0.005 + rnd() * 0.004).at(Math.cos(a) * r, HC + (rnd() - 0.5) * 0.24, Math.sin(a) * r).color(C.glow).glow(1.8).lod(1)); }
  }
  for (let i = 0; i < count; i++) {
    const bearer = i < 3, r = bearer ? 0.105 : 0.2 + rnd() * 0.2 + (i % 2) * 0.05, dy = bearer ? 0.15 : (rnd() - 0.5) * 0.46, a0 = bearer ? i * 120 + 24 : (i / count) * 360 + rnd() * 18, tilt = bearer ? 0 : (rnd() - 0.5) * 40;
    const dir = bearer ? 1 : Math.sign(pixieSpin(i));
    N(`orbit${i}`, 'root', [0, 0, 0], { pos: [0, HC, 0], rot: [tilt, a0, 0], rig: 'orbits' });
    const px = N(`pixie${i}`, `orbit${i}`, [0, 0, 0], { pos: [r, dy, 0], rot: [(rnd() - 0.5) * 16 + 12, dir > 0 ? 180 : 0, dir * 12], rig: 'pixies' });
    px.hard.push(...pixieParts(C, i, K));
    // wings drawn as the blur they make
    for (const sx of [1, -1]) {
      const wg = N(`wing${sx > 0 ? 'L' : 'R'}${i}`, `pixie${i}`, [0, 0, 0], { pos: [sx * 0.006 * K, 0.022 * K, -0.008 * K], rig: 'wings' });
      const disc = (rx, rz, x, z, yaw, g) => ico().scale(rx * K, 0.0016 * K, rz * K).at(x * K, 0, z * K).rot(0, yaw, 14).color(g ? mix(C.wing, 0xffffff, 0.5) : C.wing).pbr(0.15, 0.1).glow(g ? 0.5 : 0.3);
      const parts = [disc(0.034, 0.014, 0.034, -0.004, 14, 0).lod(1), disc(0.024, 0.011, 0.024, -0.02, 30, 1).lod(0), octa().scale(0.034 * K, 0.0016 * K, 0.014 * K).at(0.034 * K, 0, -0.004 * K).rot(0, 14, 14).color(C.wing).pbr(0.15, 0.1).glow(0.3).from(2)];
      wg.hard.push(...(sx > 0 ? parts : parts.map((q) => q.mirrorX())));
    }
  }
  return { kind: 'ht.pixies', attack: 'bite', cloudY: HC, nodes: finish(N.nodes) };
}

/** the swarm: every pixie circles the lantern on its own tilted ring; on the attack the ball draws out into a stream that winds forward; dead, they fall */
function pixieAnim(rig, inner, c, base) {
  const { R, P } = base, s = inner.scale.y || 1, ph = c.phase || 0, HC = rig.cloudY || PIXIE_Y;
  const f = c.dead > 0 ? smooth(Math.min(1, c.dead * 1.6)) : 0, t = c.dead > 0 ? c.t - c.dead : c.t;
  const atk = c.atk >= 0 ? Math.sin(Math.PI * c.atk) : 0, mv = c.moving ? 1 : 0, O = rig.orbits || [], n = O.length || 1;
  O.forEach((o, i) => {
    const bearer = i < 3;
    R(o, 0, (bearer ? 1.2 : pixieSpin(i)) * (t + ph * 0.3) * (1 + atk * 0.8), 0);
    P(o, 0, (Math.sin(c.t * 2.1 + i * 1.7 + ph) * 0.05 + Math.sin(c.t * 3.3 + i) * 0.02) * (1 - f) * (bearer ? 0.2 : 1) - f * HC * 0.12, bearer ? 0 : atk * (0.1 + (i / n) * 0.62) * (1 - f));
  });
  (rig.pixies || []).forEach((w, i) => {
    const r = w.userData.rest || [0, 0, 0, 0, 0, 0], bearer = i < 3, fall = (HC + r[4]) * f * 0.92;
    P(w, bearer ? 0 : -r[3] * (0.55 * atk + 0.1 * mv) + f * r[3] * 0.4, -fall - r[4] * 0.4 * atk * (bearer ? 0 : 1) + Math.sin(c.t * 8 + i * 2.3) * 0.01 * (1 - f), Math.sin(c.t * 6 + i) * 0.015 * (1 - f));
    R(w, Math.sin(c.t * 5 + i * 1.3) * 0.14 * (1 - f) + f * (1.2 + (i % 3) * 0.6), 0, Math.sin(c.t * 4 + i * 2) * 0.2 * (1 - f) + f * (i % 2 ? 2.4 : -2.4));
  });
  (rig.wings || []).forEach((g, i) => {
    const sg = (g.userData.rest?.[3] ?? 1) >= 0 ? 1 : -1, fl = 0.5 + 0.5 * Math.sin(c.t * 47 + i * 1.9);
    R(g, 0, 0, sg * ((1 - f) * (0.15 + 0.5 * fl) - f * 0.4));
    g.scale.set(1, 1 + (1 - f) * 5 * fl, 1);
  });
  if (rig.core) { P(rig.core, 0, Math.sin(c.t * 1.3 + ph) * 0.015 - f * (HC - 0.05), atk * 0.1 * (1 - f)); R(rig.core, 0, t * 0.6, f * 1.1); }
  inner.position.z = atk * 0.3 * s;
  inner.position.y = 0;
  inner.rotation.x = (mv * 0.08 + atk * 0.12) * (1 - f);
  inner.rotation.z = 0;
}

const ALL = { mandrillCharger, starMole, cricketRider, tunnelWagon, templeIdol, capAncient, silverbackGuard, thornChampion, pixieSwarm };
const guard = (fn) => (def, o) => fn(def || {}, o && typeof o === 'object' ? o : {});
export const bodies = Object.fromEntries(Object.entries(ALL).map(([k, f]) => [k, guard(f)]));
export const animators = { 'ht.mandrill': mandrillAnim, 'ht.mole': moleAnim, 'ht.cricket': cricketAnim, 'ht.wagon': wagonAnim, 'ht.idol': idolAnim, 'ht.cap': capAnim, 'ht.silverback': silverbackAnim, 'ht.champion': championAnim, 'ht.pixies': pixieAnim };
