// Signature bodies of three of the Younger Peoples: the Windsworn, the Glassborn of Emberhollow and Nettlewick.
//
//   bodies.stormRoc(def, o)          tamed temple raptor the size of a draught horse                    'yf.roc'  (flies)
//        o: { plumage (slate back and wings), belly (cream, barred), crest (saffron), glow (eyes) }
//        Authored soaring: wings spread, legs under it. On the ground it rears up and half-folds its wings; aloft it
//        tucks its legs and beats slowly; it attacks talons-first.
//   bodies.zenithExemplar(def, o)    six-winged saint in fluted gilt half-plate, two-handed sunburst sword  'yf.exemplar'  (flies)
//        o: { skin, plumage (bone white), armor, cloth (saffron: wing tips, wrap), trim (cords), glow (the light behind the head) }
//        A stock humanoid underneath (so every combat animation applies) with three pairs of wings of its own.
//   bodies.magmaSalamander(def, o)   low six-legged lava lizard, crust split by glowing cracks              'yf.salamander'
//        o: { hide (belly, throat, limbs), crust (cooled back plates), glow }
//   bodies.obsidianColossus(def, o)  giant of fused glassborn: slabs of knapped glass over a molten core    'yf.colossus'
//        o: { glass, edge (the sheen along knapped edges), glow }
//   bodies.seedGlider(def, o)        one gnome in a seed-pod under a single great samara wing               'yf.glider'  (flies)
//        o: { wing, vein, cloth (cap), skin, trim (brass) }
//   bodies.whirligig(def, o)         pedal-driven three-wheeled thresher: two gnomes, a reel of scythes     'yf.whirligig'
//        o: { wood, brass, cloth, skin }
//   bodies.warTortoise(def, o)       giant river tortoise under a timber-and-wicker howdah                  'yf.tortoise'
//        o: { shell, skin, wood, cloth (awning), trim, crew: 'bows' | 'mortar' }
//        'bows': four gnome archers at the rail and a driver with a cane; 'mortar': a brass-bound seed-mortar on a
//        turntable with two loaders.
//
// Authoring convention (as in plagueBeasts.js / titans.js): one rest-pose space (Y up, facing +Z, feet on y = 0, a man
// stands 1.0 tall). Every node records the point it pivots about (`o`); finish() moves its pieces into its own space.
// Crews: each crew member is a stock humanoid whose nodes are renamed `<tag>_<node>` and whose rig keys are filed as
// `<tag>_<key>`; crewRig(rig, tag) gathers them back into a small rig the shared upper-body posing accepts.
// Rig keys:
//   stormRoc         body, neck, head, jaw, wings[2], wingtips[2], tail[1], legs[2], shins[2]
//   zenithExemplar   the humanoid's own, wings[2] + wingtips[2] (the flying pair), wingsU[2] (mantle), wingsD[2] (skirt)
//   magmaSalamander  body, neck, head, jaw, legs[6], shins[6] (front, middle, hind; L before R), tail[4], flame[1], embers[1]
//   obsidianColossus torso, head, core (the molten heart), legs[2], shins[2], arms[2], forearms[2] (index 1 is the blade)
//   seedGlider       body (the whole craft), vane[1], p_* (the pilot)
//   whirligig        body, wheels[3], drum[1], cranks[2], horn[1], a_* and b_* (the pedallers)
//   warTortoise      body, neck, head, jaw, legs[4], shins[4], tail[1], howdah[1], turret[1], flash[1], a_* .. e_* (crew)
import * as THREE from 'three';
import { S, H, rgb, noise3 } from '../sculpt.js';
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

/** a feather along +Y, one unit long and one wide, gently cupped, with a raised shaft: 20 triangles */
function featherGeo(tipW = 0) {
  return cached(`feather${tipW}`, () => {
    const n = 5, pos = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, w = 0.5 * Math.min(1, Math.pow(t * 3.2, 0.7)) * Math.pow(Math.max(0, 1 - Math.pow(t, 3.2)), 0.55) * (1 - tipW) + 0.5 * tipW * Math.min(1, t * 4) * (t < 1 ? 1 : 0.55) + 0.02 * (1 - t);
      pos.push(-w, t, -0.14 * w, 0, t, 0.05, w, t, -0.14 * w);
    }
    for (let i = 0; i < n; i++) { const a = i * 3, b = a + 3; idx.push(a, a + 1, b + 1, a, b + 1, b, a + 1, a + 2, b + 2, a + 1, b + 2, b + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  });
}
/**
 * feather from base along dir, its face toward `face`. cols = [root, vane, tip]; opt.bars paints cross-bars of
 * cols[3] (or the root colour), opt.tipAt is where the tip colour begins, opt.blunt squares the tip (flight feathers)
 */
function feather(base, dir, len, width, face, cols, opt = {}) {
  const tipAt = opt.tipAt ?? 0.74, bars = opt.bars || 0, bar = cols[3] ?? cols[0];
  const h = H.geo(featherGeo(opt.blunt || 0)).shade((x, y) => (y > tipAt ? cols[2] : y < 0.12 ? cols[0] : Math.abs(x) < 0.035 ? cols[0] : bars && Math.sin(y * bars) > 0.55 ? bar : cols[1]))
    .color(cols[1]).pbr(opt.rough ?? 0.8).scale(width, len, width);
  if (opt.glow) h.glow(opt.glow);
  if (opt.lod != null) h.lod(opt.lod);
  return orient(h, base, dir, face);
}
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

// =====================================================================================
//  STORM-ROC
// =====================================================================================
/**
 * One spread feathered wing on the +X side (sx mirrors): { inner, tip } part lists in authoring space.
 * J = [shoulder, elbow, wrist, tip]. opt.hang is the way the flight feathers trail (default back, for a soaring bird),
 * opt.out the way the last primary points (default along the wing), opt.face the way the feathers' upper faces look.
 */
function birdWing(sx, J, cols, opt = {}) {
  const X = sideX(sx), [Sh, E, W, T] = J.map(X), fe = opt.skin, lodF = opt.lod ?? 2;
  const inner = { prims: [], hard: [] }, tip = { prims: [], hard: [] };
  const r = opt.r ?? 0.055, up = X(opt.face ?? [0, 1, 0.08]), hang = norm3(X(opt.hang ?? [0, -0.03, -1])), out = norm3(X(opt.out ?? [1, 0, 0])), along = norm3(sub3(W, Sh));
  inner.prims.push(fe(S.sphere(r * 1.15).at(...Sh)), fe(S.capsule(Sh, E, r, r * 0.82).blend(0.02)), fe(S.capsule(E, W, r * 0.8, r * 0.62).blend(0.02)), fe(S.sphere(r * 0.66).at(...W).blend(0.01)));
  tip.prims.push(fe(S.sphere(r * 0.64).at(...W)), fe(S.capsule(W, T, r * 0.6, r * 0.3).blend(0.01)));
  const L = opt.len ?? 0.36, wd = opt.width ?? 0.1, nS = opt.secondaries ?? 12, nP = opt.primaries ?? 9, bars = opt.bars ?? 20, g = opt.glow || 0;
  const flight = [cols.root, cols.vane, cols.tip, cols.bar], covert = [cols.root, cols.covert, cols.vane], small = [cols.covert, cols.covert2 ?? cols.covert, cols.covert];
  const off = (k) => add3(mul3(hang, 0.01 * k), mul3(up, 0.012 * k)), dirOf = (a, b, k) => norm3(add3(mul3(hang, 1), add3(mul3(a, k), mul3(b, 0.03))));
  const trail = [];
  // tertials and secondaries trail from the arm
  for (let i = 0; i < nS; i++) {
    const t = (i + 0.5) / nS, a = t < 0.45 ? lerp3(Sh, E, t / 0.45) : lerp3(E, W, (t - 0.45) / 0.55), d = dirOf(along, up, -0.14 + t * 0.26), l = L * (0.82 + 0.2 * Math.sin(t * Math.PI));
    inner.hard.push(feather(add3(a, off(-1)), d, l, wd, up, flight, { bars, blunt: 0.45, lod: lodF, glow: g }));
    trail.push(add3(a, mul3(d, l)));
  }
  for (let i = 0; i < nS; i++) {
    const t = (i + 0.5) / nS, a = t < 0.45 ? lerp3(Sh, E, t / 0.45) : lerp3(E, W, (t - 0.45) / 0.55);
    inner.hard.push(feather(add3(a, mul3(up, 0.006)), dirOf(along, up, -0.1 + t * 0.2), L * 0.52, wd * 0.95, up, covert, { lod: 1, glow: g }));
    if (i % 2 === 0) inner.hard.push(feather(add3(a, mul3(up, 0.02)), dirOf(along, up, 0.04), L * 0.3, wd * 1.5, up, small, { lod: 1 }));
  }
  // the primaries fan from the hand and splay like fingers
  const tipTrail = [];
  for (let i = 0; i < nP; i++) {
    const t = i / (nP - 1), a = lerp3(W, T, t), ang = (8 + t * (opt.fan ?? 76)) * DEG, d = norm3(add3(mul3(out, Math.sin(ang)), mul3(hang, Math.cos(ang)))), l = L * (1.12 + 0.34 * Math.sin((t * 0.8 + 0.1) * Math.PI));
    tip.hard.push(feather(add3(a, off(-0.8)), d, l, wd * (0.92 - 0.22 * t), up, flight, { bars: bars * 0.8, blunt: 0.3, tipAt: 0.7, lod: lodF, glow: g }));
    tipTrail.push(add3(a, mul3(d, l)));
    if (i < nP - 1) tip.hard.push(feather(add3(a, mul3(up, 0.008)), norm3(add3(mul3(out, Math.sin(ang * 0.8)), mul3(hang, Math.cos(ang * 0.8)))), L * 0.5, wd * 0.85, up, covert, { lod: 1 }));
  }
  // far stand-ins: the whole wing as two flat ribbons
  inner.hard.push(flatPoly([Sh, E, W], trail, cols.vane).from(lodF + 1));
  tip.hard.push(flatPoly([W, lerp3(W, T, 0.5), T], tipTrail, cols.vane).from(lodF + 1));
  return { inner, tip };
}

function stormRoc(def, o = {}) {
  const plum = col(o.plumage, 0x3a4658), belly = col(o.belly, 0xe8dcc0), crest = col(o.crest, 0xe89a2a), glow = col(o.glow, 0xfff0b0);
  const plumD = tone(plum, 0, 0.02, -0.09), plumL = tone(plum, 0, -0.04, 0.13), beakC = 0xe0a832, hornC = 0x24201c, legC = 0xd8ac3a, cord = 0x4ad0c8;
  const fe = (q, c = plum) => q.color(c).bump(0.006, 34, 'scales').tint(0.22, 16).pbr(0.86);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const BO = [0, 0.46, -0.06];
  const body = N('body', 'root', BO, { rig: 'body', detail: 0.62 });
  {
    const p = body.prims;
    p.push(fe(S.ellipsoid(0.21, 0.2, 0.3).at(0, 0.56, 0.08)));
    p.push(fe(S.ellipsoid(0.17, 0.16, 0.26).at(0, 0.55, -0.16).blend(0.08)));
    p.push(fe(S.ellipsoid(0.16, 0.15, 0.16).at(0, 0.64, 0.24).blend(0.08)));
    p.push(...S.mirrorX([fe(S.ellipsoid(0.09, 0.08, 0.14).at(0.15, 0.65, 0.1).blend(0.05))]));
    p.push(fe(S.ellipsoid(0.19, 0.12, 0.34).at(0, 0.43, 0.04), belly).paint(0.05));
    for (let i = 0; i < 9; i++) p.push(S.box(0.6, 0.17, 0.016, 0.004).rot(0, (i % 2 ? 7 : -7), 0).at(0, 0.39, 0.32 - i * 0.062).color(mix(plum, belly, 0.15)).paint(0.006));
    p.push(S.ellipsoid(0.13, 0.05, 0.3).at(0, 0.74, -0.02).color(plumD).paint(0.05));
    // mantle feathers over the shoulders and back, lying flat
    const mant = [plumD, plum, plumL];
    for (let r = 0; r < 4; r++) for (let i = -2; i <= 2; i++) {
      const z = 0.2 - r * 0.13, x = (i + (r % 2) * 0.5) * 0.065, y = 0.56 + Math.sqrt(Math.max(0, 1 - (x / 0.21) ** 2 - ((z - 0.08) / 0.33) ** 2)) * 0.2;
      body.hard.push(feather([x, y - 0.006, z], norm3([x * 0.6, -0.12 - Math.abs(x) * 0.9, -1]), 0.16, 0.085, [0, 1, 0.2], mant, { lod: 1 }));
    }
    // breast feathers, cream with a slate chevron
    const br = [belly, belly, mix(plum, belly, 0.3)];
    for (let r = 0; r < 3; r++) for (let i = -2; i <= 2; i++) {
      const a = (i + (r % 2) * 0.5) * 0.32, y = 0.6 - r * 0.07;
      body.hard.push(feather([Math.sin(a) * 0.17, y, 0.2 + Math.cos(a) * 0.15 - r * 0.02], norm3([Math.sin(a) * 0.3, -1, 0.12]), 0.1, 0.075, [Math.sin(a), 0.2, Math.cos(a)], br, { lod: 0, tipAt: 0.6 }));
    }
  }
  // neck, with the temple's plaited cord and tassel
  const NO = [0, 0.66, 0.3], HO = [0, 0.78, 0.43];
  const neck = N('neck', 'body', NO, { rig: 'neck', detail: 0.7 });
  neck.prims.push(fe(S.sphere(0.13).at(0, 0.65, 0.29)), fe(S.capsule([0, 0.65, 0.29], [0, 0.78, 0.42], 0.115, 0.095).blend(0.03)));
  neck.prims.push(S.ellipsoid(0.08, 0.1, 0.06).at(0, 0.68, 0.4).color(belly).paint(0.03));
  neck.hard.push(H.torus(0.108, 0.011, 20, 7).rot(52, 0, 0).at(0, 0.715, 0.36).color(cord).pbr(0.7).shade((x, y, z) => (Math.sin(Math.atan2(z, x) * 14) > 0 ? tone(cord, 0, 0, -0.1) : null)));
  neck.hard.push(H.cyl(0.012, 0.02, 0.06, 6).at(0, 0.6, 0.45).color(cord).pbr(0.8).lod(2), H.sphere(0.016, 8).at(0, 0.635, 0.447).color(0xe0b040).pbr(0.35, 1).lod(2));
  // head: flat fierce brow, short heavy hooked beak, swept-back crest
  const head = N('head', 'neck', HO, { rig: 'head', detail: 1.25 });
  {
    const p = head.prims;
    p.push(fe(S.ellipsoid(0.092, 0.086, 0.1).at(0, 0.8, 0.46)));
    p.push(fe(S.ellipsoid(0.07, 0.06, 0.07).at(0, 0.79, 0.53).blend(0.03)));
    p.push(...S.mirrorX([
      fe(S.capsule([0.03, 0.845, 0.56], [0.086, 0.84, 0.46], 0.02, 0.016).blend(0.012), plumD),
      S.sphere(0.03).at(0.066, 0.812, 0.525).color(0x14100c).cut(0.008),
      S.ellipsoid(0.03, 0.045, 0.05).at(0.075, 0.775, 0.5).color(belly).paint(0.014),
    ]));
    p.push(S.ellipsoid(0.04, 0.036, 0.04).at(0, 0.8, 0.585).color(beakC).pbr(0.45).blend(0.012));
    p.push(S.capsule([0, 0.795, 0.6], [0, 0.775, 0.665], 0.036, 0.024).color(beakC).pbr(0.4).blend(0.008));
    p.push(S.capsule([0, 0.775, 0.665], [0, 0.728, 0.676], 0.022, 0.006).color(hornC).pbr(0.3).blend(0.008));
    p.push(...S.mirrorX([S.sphere(0.006).at(0.018, 0.812, 0.612).color(0x18120c).cut(0.003)]));
    p.push(S.box(0.2, 0.012, 0.1, 0.004).at(0, 0.762, 0.62).cut(0.003));
    for (const sx of [1, -1]) head.hard.push(eyeAt([sx * 0.064, 0.812, 0.527], [sx * 0.8, 0.05, 0.6], 0.023, { iris: glow, rim: 0xc88a18, white: 0x3a2c14, pupilR: 0.34, glow: 0.55 }));
    const cr = [tone(crest, -0.02, 0, -0.16), crest, tone(crest, 0.01, 0.05, 0.04)];
    for (let i = -3; i <= 3; i++) {
      const k = 1 - Math.abs(i) / 4;
      head.hard.push(feather([i * 0.018, 0.872 - Math.abs(i) * 0.006, 0.48 - Math.abs(i) * 0.012], norm3([i * 0.16, 0.34 + k * 0.16, -1]), 0.2 + k * 0.18, 0.05, [0, 1, 0.5], cr, { lod: 3, rough: 0.75 }));
      if (i % 2) head.hard.push(feather([i * 0.022, 0.865, 0.45], norm3([i * 0.2, 0.22, -1]), 0.16, 0.05, [0, 1, 0.5], cr, { lod: 1 }));
    }
  }
  const jaw = N('jaw', 'head', [0, 0.765, 0.535], { rig: 'jaw', detail: 1.25 });
  jaw.prims.push(S.capsule([0, 0.752, 0.54], [0, 0.746, 0.648], 0.032, 0.013).color(tone(beakC, 0, 0, -0.08)).pbr(0.45));
  jaw.prims.push(fe(S.ellipsoid(0.05, 0.03, 0.05).at(0, 0.745, 0.51).blend(0.02), belly));
  // wings
  const WJ = [[0.15, 0.665, 0.12], [0.41, 0.705, 0.03], [0.68, 0.69, 0.13], [0.94, 0.672, 0.05]];
  const wcols = { root: plumD, vane: plum, tip: tone(plum, 0, 0, -0.14), bar: tone(plum, 0, -0.02, 0.07), covert: plumL, covert2: mix(plumL, belly, 0.25) };
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', w = birdWing(sx, WJ, wcols, { skin: fe, len: 0.37, width: 0.1 });
    const wi = N(`wing${nm}`, 'body', sideX(sx)(WJ[0]), { rig: 'wings', detail: 0.6 });
    wi.prims.push(...w.inner.prims); wi.hard.push(...w.inner.hard);
    const wt = N(`wingtip${nm}`, `wing${nm}`, sideX(sx)(WJ[2]), { rig: 'wingtips', detail: 0.6 });
    wt.prims.push(...w.tip.prims); wt.hard.push(...w.tip.hard);
  }
  // tail: a broad banded fan
  const tail = N('tail', 'body', [0, 0.54, -0.38], { rig: 'tail', detail: 0.6 });
  tail.prims.push(fe(S.ellipsoid(0.1, 0.07, 0.12).at(0, 0.54, -0.38)));
  const tc = [plumD, plum, belly, tone(plum, 0, 0, -0.14)];
  for (let i = -4; i <= 4; i++) tail.hard.push(feather([i * 0.016, 0.535 - Math.abs(i) * 0.004, -0.4], norm3([i * 0.13, -0.04, -1]), 0.46 - Math.abs(i) * 0.018, 0.105, [0, 1, 0], tc, { bars: 13, blunt: 0.6, tipAt: 0.9, lod: 2 }));
  for (let i = -2; i <= 2; i++) tail.hard.push(feather([i * 0.03, 0.56, -0.36], norm3([i * 0.16, -0.02, -1]), 0.2, 0.1, [0, 1, 0], [plumD, plumL, plum], { lod: 1 }));
  tail.hard.push(flatPoly([[-0.08, 0.535, -0.4], [0, 0.535, -0.4], [0.08, 0.535, -0.4]], [[-0.3, 0.52, -0.78], [0, 0.515, -0.86], [0.3, 0.52, -0.78]], plum).from(3));
  // legs: feathered trousers, scaled yellow shanks, oversized talons
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', X = sideX(sx), J = X([0.105, 0.47, -0.05]), K = X([0.125, 0.25, 0.05]), A = X([0.125, 0.065, -0.005]);
    const up = N(`leg${nm}`, 'root', J, { rig: 'legs', detail: 0.62 });
    up.prims.push(fe(S.sphere(0.1).at(...J)), fe(S.capsule(J, K, 0.095, 0.05).blend(0.03)), fe(S.ellipsoid(0.085, 0.12, 0.1).at(...lerp3(J, K, 0.42)).blend(0.04), belly).paint(0.03));
    for (let i = 0; i < 4; i++) up.prims.push(S.box(0.3, 0.014, 0.3, 0.003).at(J[0], 0.42 - i * 0.045, 0).color(mix(plum, belly, 0.2)).paint(0.005));
    const tr = [belly, belly, mix(plum, belly, 0.4)];
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; up.hard.push(feather(add3(lerp3(J, K, 0.55), [Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05]), norm3([Math.cos(a) * 0.25, -1, Math.sin(a) * 0.25 + 0.2]), 0.13, 0.07, [Math.cos(a), 0.1, Math.sin(a)], tr, { lod: 1 })); }
    const lo = N(`shin${nm}`, `leg${nm}`, K, { rig: 'shins', detail: 0.9, minRes: 40 });
    const sc = (q) => q.color(legC).bump(0.004, 60, 'scales').pbr(0.5);
    lo.prims.push(sc(S.sphere(0.04).at(...K)), sc(S.capsule(K, A, 0.036, 0.03).blend(0.01)), sc(S.sphere(0.04).at(A[0], 0.05, A[2]).blend(0.015)));
    const toes = [[0.5, 1, 0.2], [0, 1, 0.23], [-0.5, 1, 0.19], [0, -1, 0.13]];
    for (const [a, fz, l] of toes) {
      const d = [Math.sin(a) * sx * (fz > 0 ? 1 : 0), 0, Math.cos(a) * fz], b = [A[0] + d[0] * l, 0.03, A[2] + d[2] * l];
      lo.prims.push(sc(S.capsule([A[0], 0.045, A[2]], b, 0.027, 0.022).blend(0.012)), sc(S.sphere(0.027).at(...lerp3([A[0], 0.04, A[2]], b, 0.55)).blend(0.008)));
      lo.hard.push(spike(add3(b, [0, 0.012, 0]), [d[0], 0.25, d[2]], fz > 0 ? 0.105 : 0.12, 0.024, hornC, [0, -1, 0], 0.55).lod(3));
    }
    lo.hard.push(H.cyl(0.03, 0.026, 0.14, 5).at(A[0], 0.15, lerp(K[2], A[2], 0.5)).color(legC).pbr(0.6).far());
    if (sx > 0) lo.hard.push(H.cyl(0.04, 0.04, 0.03, 12).at(...lerp3(K, A, 0.62)).color(0xe8c050).pbr(0.3, 1), H.torus(0.04, 0.005, 12, 5).rot(90, 0, 0).at(...add3(lerp3(K, A, 0.62), [0, 0.016, 0])).color(0xfff0b0).pbr(0.25, 1).lod(1));
  }
  return { kind: 'yf.roc', attack: 'claw', nodes: finish(N.nodes) };
}

function rocAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk, dead = c.dead > 0, fly = !!c.flying && !dead;
  const W = rig.wings || [], WT = rig.wingtips || [], L = rig.legs || [], Sh = rig.shins || [];
  const beat = t * 3.4 + ph, f = Math.sin(beat), idle = Math.sin(t * 1.5 + ph);
  let stoop = 0, strike = 0;
  if (a >= 0 && !dead) { stoop = keys(a, [[0, 0], [0.3, 1], [0.6, 1], [1, 0]]); strike = keys(a, [[0, 0], [0.32, 0.1], [0.5, 1], [0.66, 0.7], [1, 0]]); }
  const walk = c.moving && !fly && !dead ? 1 : 0, gait = t * 7 + ph;
  // how far the wings are folded (0 soaring .. 1 at rest on the ground)
  const fold = fly ? 0 : dead ? 0.55 : 1 - 0.75 * stoop;
  const rear = fly ? 0 : dead ? 0 : 1;
  W.forEach((w, i) => {
    const sg = sgn(w, i);
    const flapZ = fly ? 0.1 + f * (0.34 + 0.2 * stoop) + 0.45 * stoop : 0.05 * idle + 0.5 * stoop * Math.sin(t * 12 + ph);
    R(w, -0.1 * fold, sg * (0.95 * fold + (fly ? 0.06 * Math.cos(beat) : 0)), sg * (flapZ - 0.42 * fold));
    R(WT[i], 0, sg * (1.5 * fold + (fly ? 0.1 - 0.12 * Math.cos(beat - 0.5) : 0)), sg * (fly ? Math.sin(beat - 0.9) * 0.3 - 0.05 : -0.12 * fold));
  });
  // body: level aloft, reared up on the ground; the stoop throws the feet forward
  const pitch = -0.62 * rear - 0.75 * stoop * (fly ? 1 : 0.35) + (fly ? 0.05 * f : 0.015 * idle);
  R(rig.body, pitch, 0, walk * Math.sin(gait) * 0.05);
  R(rig.neck, -pitch * 0.62 + 0.12 * strike, Math.sin(t * 0.6 + ph * 2) * 0.25 * (walk || a >= 0 ? 0 : 1));
  R(rig.head, -pitch * 0.34 + 0.25 * strike + (walk ? Math.sin(gait * 2) * 0.05 : 0));
  R(rig.jaw, a >= 0 ? 0.5 * bellK(a) : Math.max(0, Math.sin(t * 0.9 + ph) - 0.9) * 3);
  (rig.tail || []).forEach((q) => R(q, 0.25 * rear + 0.4 * stoop + (fly ? -0.06 * f : 0), Math.sin(t * 1.1 + ph) * 0.06, 0));
  for (let i = 0; i < L.length; i++) {
    const sg = i ? -1 : 1;
    if (fly || stoop > 0) {
      const tuck = fly ? 1 - strike : 0;
      R(L[i], -0.8 * tuck - 1.25 * strike * (fly ? 1 : i ? 0 : 0.8), 0, sg * 0.1 * strike);
      R(Sh[i], 3.3 * tuck + 0.5 * strike);
    } else {
      R(L[i], -Math.sin(gait) * sg * 0.4 * walk);
      R(Sh[i], walk * Math.max(0, Math.cos(gait) * sg) * 0.6);
    }
  }
  inner.position.z = strike * (fly ? 0.3 : 0.12) * s;
  inner.position.y = (walk * Math.abs(Math.sin(gait)) * 0.025 + (fly ? Math.sin(beat - 1.2) * 0.04 - 0.1 * strike : 0)) * s;
  if (dead) { base.die(inner, c, true); inner.position.y += Math.min(1, c.dead * 2) * 0.12 * s; } else { inner.rotation.z = fly ? Math.sin(t * 0.8 + ph) * 0.06 : 0; inner.rotation.x = 0; }
}

// =====================================================================================
//  ZENITH EXEMPLAR
// =====================================================================================
function zenithExemplar(def, o = {}) {
  const plum = col(o.plumage, 0xf2ead8), cloth = col(o.cloth, 0xe89a2a), trim = col(o.trim, 0x4ad0c8), armor = col(o.armor, 0xe8d8a0), glow = col(o.glow, 0xfff0b0);
  const ho = { species: 'harpy', outfit: 'elfScale', weapon: 'greatsword', helm: true, skin: col(o.skin, 0xd8b890), cloth, cloth2: plum, armor, trim, plume: plum };
  const desc = humanoid({ ...def, fly: true }, ho), P = proportions(ho), T = P.torso, R = P.headR;
  // the humanoid's own wing pair and tail fan give way to three pairs of our own
  const nodes = desc.nodes.filter((n) => !/^(wing[LR]|tail\d)$/.test(n.name));
  for (const n of nodes) n.detail = (n.detail ?? 1) * (n.name === 'head' ? 0.7 : 0.58);
  const by = Object.fromEntries(nodes.map((n) => [n.name, n]));
  const fe = (q, c = plum) => q.color(c).bump(0.005, 40, 'scales').tint(0.1, 20).pbr(0.85);
  const cols = { root: tone(plum, 0, -0.04, -0.1), vane: plum, tip: cloth, bar: plum, covert: tone(plum, 0, 0, 0.03), covert2: mix(plum, cloth, 0.3) };
  const N = rigOf();
  N('torso', null, [0, 0, 0]);
  const pair = (nm, J, opt, rigA, rigB) => {
    for (const sx of [1, -1]) {
      const sd = sx > 0 ? 'L' : 'R', w = birdWing(sx, J, cols, { skin: fe, bars: 0, ...opt });
      const wi = N(`${nm}${sd}`, 'torso', sideX(sx)(J[0]), { rig: rigA, detail: 0.7 });
      wi.prims.push(...w.inner.prims); wi.hard.push(...w.inner.hard);
      if (rigB) { const wt = N(`${nm}tip${sd}`, `${nm}${sd}`, sideX(sx)(J[2]), { rig: rigB, detail: 0.7 }); wt.prims.push(...w.tip.prims); wt.hard.push(...w.tip.hard); }
      else { wi.prims.push(...w.tip.prims); wi.hard.push(...w.tip.hard); }
    }
  };
  // the flying pair: great wings from the shoulder blades
  pair('wing', [[0.06, T - 0.07, -0.085], [0.3, T + 0.14, -0.15], [0.58, T + 0.24, -0.12], [0.86, T + 0.12, -0.14]],
    { hang: [0, -1, -0.08], out: [1, -0.12, 0], face: [0, 0.1, 1], len: 0.36, width: 0.095, r: 0.036, secondaries: 11, primaries: 9, fan: 70 }, 'wings', 'wingtips');
  // the mantle: a smaller pair raised behind the head
  pair('wingU', [[0.045, T - 0.01, -0.09], [0.13, T + 0.17, -0.15], [0.2, T + 0.36, -0.14], [0.21, T + 0.54, -0.12]],
    { hang: [1, -0.3, -0.05], out: [0.25, 1, 0], face: [0, 0.1, 1], len: 0.2, width: 0.06, r: 0.022, secondaries: 7, primaries: 7, fan: 62, lod: 2, glow: 0.22 }, 'wingsU', null);
  // the skirt: the lowest pair folded about the hips
  pair('wingD', [[0.07, 0.1, -0.075], [0.15, 0.03, -0.1], [0.185, -0.1, -0.07], [0.18, -0.24, -0.02]],
    { hang: [0.5, -1, -0.5], out: [0.1, -1, 0.9], face: [1, 0.1, -0.6], len: 0.24, width: 0.075, r: 0.024, secondaries: 7, primaries: 7, fan: 64 }, 'wingsD', null);
  const extra = finish(N.nodes).filter((n) => n.name !== 'torso');
  nodes.push(...extra);
  // helm: a fan crest of real feathers, lit from behind (the light about the saint's head)
  const cr = [tone(plum, 0, 0, -0.06), plum, cloth];
  for (let i = 0; i < 11; i++) {
    const phi = (-38 + i * 13) * DEG, d = [0, Math.cos(phi), -Math.sin(phi)], k = 1 - Math.abs(i - 4.5) / 7;
    by.head.hard.push(feather(add3(mul3(d, R * 1.5), [0, R * 0.5, -R * 0.04]), d, 0.1 + 0.11 * k, 0.05, [1, 0, 0], cr, { lod: 3, glow: 0.3, tipAt: 0.62 }));
  }
  by.head.hard.push(H.sphere(R * 0.16, 10).at(0, R * 1.2, R * 1.02).color(trim).pbr(0.2, 0.2).glow(0.3).lod(2));
  by.head.hard.push(H.sphere(R * 0.5, 10).scale(1, 1, 0.12).at(0, R * 0.9, -R * 1.25).color(glow).glow(1.5).lod(2));
  // turquoise cords and tassels at the belt and shoulders
  const cd = P.waistD / 2, ww = P.waistW / 2;
  for (const sx of [1, -1]) {
    by.torso.hard.push(rope([[sx * ww * 0.5, 0.07, cd + 0.02], [sx * ww * 0.8, 0.0, cd + 0.03], [sx * ww * 0.7, -0.08, cd + 0.036]], 0.006, trim, 1));
    by.torso.hard.push(H.cone(0.014, 0.05, 6).at(sx * ww * 0.7, -0.1, cd + 0.036).color(trim).pbr(0.8).lod(2));
    by.torso.hard.push(H.sphere(0.012, 8).at(sx * ww * 0.7, -0.07, cd + 0.036).color(0xe8c050).pbr(0.3, 1).lod(1));
  }
  // the sword's sunburst guard
  if (by.weaponR) {
    const ws = desc.wscale || 1, gy = 0.068 * ws;
    by.weaponR.hard.push(H.cyl(0.03 * ws, 0.03 * ws, 0.012 * ws, 14).rot(0, 0, 90).at(0, gy, 0).color(0xf0d060).pbr(0.25, 1).lod(2));
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, d = [0, Math.cos(a), Math.sin(a)]; by.weaponR.hard.push(orient(H.cone(0.007 * ws, (i % 2 ? 0.035 : 0.055) * ws, 4).at(0, (i % 2 ? 0.0175 : 0.0275) * ws, 0), add3([0, gy, 0], mul3(d, 0.026 * ws)), d).color(0xf0d060).pbr(0.25, 1).lod(1)); }
    by.weaponR.hard.push(H.sphere(0.012 * ws, 8).scale(0.6, 1, 1).at(0, gy, 0).color(trim).pbr(0.15, 0.2).glow(0.4).lod(1));
  }
  return { ...desc, nodes, stock: desc.kind, kind: 'yf.exemplar' };
}

function exemplarAnim(rig, inner, c, base) {
  runAnimator(rig.stock, rig, inner, c);
  const { R } = base, t = c.t, ph = c.phase || 0, dead = c.dead > 0, fly = !!c.flying && !dead, a = c.atk;
  const beat = t * 4.2 + ph, f = Math.sin(beat), idle = Math.sin(t * 1.4 + ph), hit = a >= 0 && !dead ? bellK(a) : 0;
  const W = rig.wings || [], WT = rig.wingtips || [];
  W.forEach((w, i) => {
    const sg = sgn(w, i);
    if (fly) { R(w, 0, sg * (0.1 + 0.16 * Math.cos(beat)), sg * (0.05 + f * 0.36 + 0.2 * hit)); R(WT[i], 0, sg * (0.1 - 0.14 * Math.cos(beat - 0.5)), sg * (Math.sin(beat - 0.9) * 0.3 - 0.08)); }
    else { const k = dead ? 0.6 : 1 - 0.5 * hit; R(w, 0, sg * 0.4 * k, sg * (0.12 * k + 0.03 * idle)); R(WT[i], 0, sg * 0.3 * k, sg * (-1.8 * k)); }
  });
  (rig.wingsU || []).forEach((w, i) => { const sg = sgn(w, i); R(w, 0, sg * (0.05 * idle), sg * ((fly ? 0.08 * Math.sin(beat - 0.6) : 0.03 * idle) - 0.3 * hit + (dead ? -0.5 : 0))); });
  (rig.wingsD || []).forEach((w, i) => { const sg = sgn(w, i); R(w, fly ? 0.12 + 0.05 * f : 0, 0, sg * ((fly ? 0.22 + 0.08 * Math.sin(beat - 1.4) : 0.04 + 0.02 * idle) + 0.25 * hit)); });
  if (fly && a < 0) {
    // hovering at rest: the long sword held point-down before the body
    const A = rig.arms || [], F = rig.forearms || [], Wp = rig.weapon && rig.weapon[0];
    R(A[1], -0.55, 0, 0.3); R(F[1], -1.1); R(A[0], -0.55, 0, -0.3); R(F[0], -1.1);
    if (rig.hands) for (const h of rig.hands) h.quaternion.identity();
    if (Wp) R(Wp, 3.55, 0, 0);
  }
}

// =====================================================================================
//  MOLTEN SALAMANDER
// =====================================================================================
/** a gout of fire along +Z from the origin, one unit long (near levels only: a far mesh is the rest pose) */
function fireGout(len, r) {
  const prof = (k) => [[0.02, 0], [0.4 * k, 0.16], [0.85 * k, 0.42], [1.0 * k, 0.66], [0.7 * k, 0.86], [0.001, 1]].map(([a, b]) => [a * r, b * len]);
  return [
    H.lathe(prof(1), 10).rot(90, 0, 0).color(0xff5a14).glow(1.7).pbr(0.6).shade((x, y) => (y > len * 0.7 ? 0xd83a0c : y < len * 0.25 ? 0xffb040 : null)).near(),
    H.lathe(prof(0.55), 8).rot(90, 0, 0).scale(1, 1, 0.8).color(0xffd070).glow(2).pbr(0.6).lod(1),
  ];
}
function magmaSalamander(def, o = {}) {
  const hide = col(o.hide, 0x2a2026), crust = col(o.crust, 0x1c161c), glow = col(o.glow, 0xff6a1a);
  const rnd = rng(hashStr((def.id || 'salamander') + ':salamander'));
  const hot = mix(glow, 0xffe0a0, 0.55), ember = mix(glow, 0xd82a0a, 0.35), hideL = mix(hide, glow, 0.28), crustL = tone(crust, 0.02, 0, 0.07);
  const sk = (q, c = hide) => q.color(c).bump(0.005, 26, 'scales').tint(0.25, 12).pbr(0.6);
  const rock = (q, c = crust) => q.color(c).bump(0.012, 20, 'rock').tint(0.3, 30).pbr(0.42, 0.05);
  const lava = (q, g = 1.25) => q.color(glow).glow(g).pbr(0.7);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const BO = [0, 0.2, 0];
  const body = N('body', 'root', BO, { rig: 'body', detail: 0.56 });
  /** rows of cooled plates floating on a glowing bed: over a back whose crest is yOf(t) high and wOf(t) half-wide, from z0 to z1 */
  const plates = (node, z0, z1, yOf, wOf, n, m, sz = 1) => {
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const t = (i + 0.5) / n, z = lerp(z0, z1, t) + (j % 2 ? 0.5 : 0) * (z1 - z0) / n * 0.6, w = wOf(t), u = m > 1 ? (j / (m - 1) - 0.5) * 2 : 0, a = u * 0.9;
      const x = Math.sin(a) * w, y = yOf(t) - (1 - Math.cos(a)) * w * 0.62, rx = (w / m) * 1.02 * sz, rz = Math.abs(z1 - z0) / n * 0.47 * sz;
      node.prims.push(rock(S.box(rx * (1.24 + rnd() * 0.3), 0.036 + rnd() * 0.014, rz * (1.3 + rnd() * 0.32), 0.012).rot((rnd() - 0.5) * 14, (rnd() - 0.5) * 36, -a * 50).at(x, y + 0.004, z).blend(0.004), (i + j) % 3 ? crust : crustL));
    }
  };
  {
    const p = body.prims;
    p.push(sk(S.ellipsoid(0.19, 0.125, 0.3).at(0, 0.2, 0.2)));
    p.push(sk(S.ellipsoid(0.18, 0.12, 0.3).at(0, 0.19, -0.2).blend(0.1)));
    p.push(sk(S.ellipsoid(0.2, 0.1, 0.2).at(0, 0.17, 0.0).blend(0.1)));
    p.push(S.ellipsoid(0.16, 0.06, 0.5).at(0, 0.09, 0).color(hideL).glow(0.42).paint(0.05));                       // the belly lit from within
    p.push(lava(S.ellipsoid(0.17, 0.07, 0.5).at(0, 0.285, 0)).paint(0.012));                                         // the molten bed the crust floats on
    plates(body, 0.47, -0.47, (t) => 0.2 + 0.146 * Math.sqrt(1 - ((t - 0.5) * 1.62) ** 2), (t) => 0.2 * Math.sqrt(1 - ((t - 0.5) * 1.5) ** 2), 9, 4);
    for (let i = 0; i < 7; i++) body.hard.push(spike([(rnd() - 0.5) * 0.05, 0.352 - Math.abs(i - 3) * 0.006, 0.38 - i * 0.13], [(rnd() - 0.5) * 0.3, 1, -0.7], 0.05 + rnd() * 0.03, 0.022, crustL, [0, 0, -1], 0.2).lod(1));
  }
  // embers drifting up from the dorsal cracks
  const emb = N('embers', 'body', [0, 0.4, 0], { rig: 'embers' });
  for (let i = 0; i < 10; i++) emb.hard.push(H.geo(cached('octa', () => new THREE.OctahedronGeometry(1, 0))).scale(0.008 + rnd() * 0.008).rot(rnd() * 90, rnd() * 90, 0).at((rnd() - 0.5) * 0.24, 0.4 + rnd() * 0.22, (rnd() - 0.5) * 0.8).color(i % 3 ? glow : hot).glow(1.8).lod(1));
  // neck and the broad flat head
  const NO = [0, 0.2, 0.46], HO = [0, 0.2, 0.58];
  const neck = N('neck', 'body', NO, { rig: 'neck', detail: 0.56 });
  neck.prims.push(sk(S.sphere(0.13).scale(1).at(0, 0.2, 0.46)), sk(S.capsule([0, 0.2, 0.46], [0, 0.2, 0.6], 0.125, 0.115).blend(0.03)));
  neck.prims.push(S.ellipsoid(0.1, 0.05, 0.12).at(0, 0.11, 0.54).color(hideL).glow(0.55).paint(0.04));
  neck.prims.push(lava(S.ellipsoid(0.09, 0.04, 0.1).at(0, 0.3, 0.53)).paint(0.01));
  plates(neck, 0.61, 0.47, () => 0.33, () => 0.12, 2, 3, 1.0);
  const head = N('head', 'neck', HO, { rig: 'head', detail: 0.85 });
  {
    const p = head.prims;
    p.push(sk(S.ellipsoid(0.155, 0.068, 0.14).at(0, 0.225, 0.68)));
    p.push(sk(S.ellipsoid(0.125, 0.052, 0.1).at(0, 0.215, 0.79).blend(0.05)));
    p.push(lava(S.ellipsoid(0.11, 0.03, 0.13).at(0, 0.272, 0.69), 1.1).paint(0.008));
    plates(head, 0.86, 0.6, (t) => 0.27 + 0.026 * Math.sin(t * Math.PI), (t) => 0.105 + 0.05 * Math.sin(t * Math.PI), 4, 3, 1.04);
    p.push(S.ellipsoid(0.125, 0.03, 0.15).at(0, 0.172, 0.72).color(hot).glow(1.9).paint(0.012));                    // the roof of the mouth, white-hot
    for (const sx of [1, -1]) {
      p.push(rock(S.ellipsoid(0.045, 0.026, 0.055).rot(0, 0, -sx * 30).at(sx * 0.128, 0.285, 0.66).blend(0.008), crustL));
      head.hard.push(H.sphere(0.027, 12).at(sx * 0.137, 0.252, 0.7).color(hot).glow(1.9).pbr(0.3));
      head.hard.push(H.sphere(0.011, 6).scale(0.45, 1.5, 1).at(sx * 0.158, 0.254, 0.712).color(0x180804).pbr(0.3).lod(1));
      p.push(S.sphere(0.012).at(sx * 0.04, 0.245, 0.875).color(ember).glow(0.8).cut(0.004));
    }
    for (let i = 0; i < 13; i++) { const a = (i / 12 - 0.5) * 2.5, q = [Math.sin(a) * 0.12, 0.178, 0.72 + Math.cos(a) * 0.16]; head.hard.push(spike(q, [0, -1, 0.1], 0.022 + (i % 3) * 0.006, 0.008, 0x0c0a0e, [Math.sin(a), 0, Math.cos(a)], 0.1).lod(1)); }
  }
  const jaw = N('jaw', 'head', [0, 0.185, 0.6], { rig: 'jaw', detail: 0.85 });
  jaw.prims.push(sk(S.ellipsoid(0.14, 0.04, 0.14).at(0, 0.15, 0.7)), sk(S.ellipsoid(0.11, 0.035, 0.09).at(0, 0.152, 0.79).blend(0.04)));
  jaw.prims.push(S.ellipsoid(0.12, 0.025, 0.15).at(0, 0.182, 0.72).color(hot).glow(1.9).paint(0.012));
  jaw.prims.push(S.ellipsoid(0.11, 0.03, 0.12).at(0, 0.118, 0.7).color(hideL).glow(0.6).paint(0.03));
  for (let i = 0; i < 11; i++) { const a = (i / 10 - 0.5) * 2.4, q = [Math.sin(a) * 0.115, 0.176, 0.715 + Math.cos(a) * 0.15]; jaw.hard.push(spike(q, [0, 1, 0.1], 0.018 + (i % 2) * 0.006, 0.007, 0x0c0a0e, [Math.sin(a), 0, Math.cos(a)], 0.1).lod(1)); }
  const flame = N('flame', 'head', [0, 0.185, 0.84], { rig: 'flame' });
  flame.hard.push(...fireGout(0.95, 0.12).map((h) => h.at(0, 0.185, 0.84)));
  // six sprawled legs with blunt paddle feet
  for (const [nm, z, k] of [['F', 0.3, 1], ['M', 0.0, 0.96], ['H', -0.3, 1.04]]) for (const sx of [1, -1]) {
    const sd = sx > 0 ? 'L' : 'R', X = sideX(sx), J = X([0.15, 0.185, z]), K = X([0.33 * k, 0.215, z + 0.03]), A = X([0.385 * k, 0.045, z + 0.07]);
    const up = N(`leg${nm}${sd}`, 'body', J, { rig: 'legs', detail: 0.52, minRes: 16 });
    up.prims.push(sk(S.sphere(0.07).at(...J)), sk(S.capsule(J, K, 0.062, 0.05).blend(0.03)), sk(S.sphere(0.052).at(...K).blend(0.02)));
    up.prims.push(lava(S.ellipsoid(0.035, 0.02, 0.03).at(...add3(lerp3(J, K, 0.55), [0, 0.05, 0])), 1.1).paint(0.012));
    up.prims.push(rock(S.box(0.1, 0.03, 0.085, 0.01).rot(0, 12, -sx * 8).at(...add3(lerp3(J, K, 0.55), [0, 0.062, 0])).blend(0.004)));
    const lo = N(`shin${nm}${sd}`, `leg${nm}${sd}`, K, { rig: 'shins', detail: 0.56, minRes: 22 });
    lo.prims.push(sk(S.sphere(0.05).at(...K)), sk(S.capsule(K, A, 0.048, 0.038).blend(0.02)));
    lo.prims.push(rock(S.box(0.07, 0.03, 0.07, 0.01).rot(0, 20, -sx * 30).at(...add3(K, [sx * 0.02, 0.04, 0])).blend(0.004), crustL));
    lo.prims.push(sk(S.ellipsoid(0.058, 0.022, 0.07).at(A[0] + sx * 0.012, 0.024, A[2] + 0.035).blend(0.02)));
    for (let i = 0; i < 4; i++) { const a = (i - 1.5) * 0.42 + sx * 0.3, b = [A[0] + sx * 0.012 + Math.sin(a) * 0.085, 0.016, A[2] + 0.035 + Math.cos(a) * 0.09]; lo.prims.push(sk(S.capsule([A[0] + sx * 0.012, 0.022, A[2] + 0.04], b, 0.02, 0.017).blend(0.012)), S.sphere(0.012).at(b[0], 0.02, b[2]).color(crust).pbr(0.35).blend(0.004)); }
    lo.hard.push(H.cyl(0.04, 0.035, 0.17, 5).at(...lerp3(K, A, 0.5)).rot(0, 0, 0).color(hide).pbr(0.7).far());
  }
  // the thick dragged tail
  const TP = [[0, 0.19, -0.44], [0, 0.15, -0.62], [0, 0.1, -0.8], [0, 0.065, -0.96], [0, 0.04, -1.1]], TR = [0.125, 0.095, 0.068, 0.042, 0.014];
  for (let i = 0; i < 4; i++) {
    const a = TP[i], b = TP[i + 1], n = N(`tail${i}`, i ? `tail${i - 1}` : 'body', a, { rig: 'tail', detail: 0.52, minRes: 18 });
    n.prims.push(sk(S.sphere(TR[i]).scale(1).at(...a)), sk(S.capsule(a, b, TR[i], TR[i + 1]).blend(0.01)));
    n.prims.push(lava(S.capsule(add3(a, [0, TR[i] * 0.8, 0]), add3(b, [0, TR[i + 1] * 0.8, 0]), TR[i] * 0.45, TR[i + 1] * 0.45), 1.15).paint(0.012));
    for (let j = 0; j < 2; j++) { const t = 0.3 + j * 0.45, q = lerp3(a, b, t), r = lerp(TR[i], TR[i + 1], t); for (const sx of [1, -1]) n.prims.push(rock(S.box(r * 1.15, r * 0.42, 0.085, 0.01).rot(0, sx * 10, -sx * 32).at(sx * r * 0.56, q[1] + r * 0.84, q[2]).blend(0.004), (i + j) % 2 ? crust : crustL)); }
    n.prims.push(S.ellipsoid(TR[i] * 0.7, TR[i] * 0.5, 0.1).at(a[0], lerp(a[1], b[1], 0.5) - TR[i] * 0.8, lerp(a[2], b[2], 0.5)).color(hideL).glow(0.35).paint(0.03));
  }
  return { kind: 'yf.salamander', attack: 'bite', nodes: finish(N.nodes) };
}

function salamanderAnim(rig, inner, c, base) {
  const { R, P, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk, dead = c.dead > 0;
  const k = c.moving && !dead ? 1 : 0, gait = t * 8 + ph, idle = Math.sin(t * 1.3 + ph), wave = Math.sin(gait);
  const L = rig.legs || [], Sh = rig.shins || [];
  for (let i = 0; i < L.length; i++) {
    const sg = sgn(L[i], i % 2), grp = (i === 0 || i === 3 || i === 4) ? 0 : Math.PI, f = gait + grp;
    R(L[i], 0, sg * Math.sin(f) * 0.42 * k, sg * Math.max(0, -Math.cos(f)) * 0.32 * k);
    R(Sh[i], 0, 0, -sg * Math.max(0, -Math.cos(f)) * 0.2 * k);
  }
  let jaw = 0.03 + 0.03 * Math.max(0, idle), lunge = 0, hx = 0, fire = 0;
  if (a >= 0 && !dead) {
    jaw = keys(a, [[0, 0.03], [0.28, 0.75], [0.7, 0.7], [0.86, 0.05], [1, 0.03]]);
    lunge = keys(a, [[0, 0], [0.22, -0.08], [0.4, 0.2], [0.75, 0.16], [1, 0]]);
    hx = keys(a, [[0, 0], [0.22, 0.12], [0.4, -0.2], [0.75, -0.16], [1, 0]]);
    fire = keys(a, [[0, 0], [0.34, 0], [0.46, 1], [0.7, 0.9], [0.84, 0], [1, 0]]);
  }
  R(rig.body, 0, wave * 0.07 * k, 0);
  R(rig.neck, hx * 0.5, -wave * 0.1 * k + Math.sin(t * 0.5 + ph * 2) * 0.12 * (1 - k) * (a >= 0 ? 0 : 1));
  R(rig.head, hx * 0.5 - jaw * 0.35, -wave * 0.06 * k);
  R(rig.jaw, jaw);
  (rig.tail || []).forEach((q, i) => R(q, 0, Math.sin((k ? gait : t * 1.1 + ph) - 0.9 - i * 0.8) * (k ? 0.16 : 0.05) + (a >= 0 ? Math.sin(a * Math.PI * 2) * 0.1 : 0), 0));
  const fl = one(rig.flame);
  if (fl) { fl.visible = fire > 0.02; const w = 0.85 + 0.15 * Math.sin(t * 31 + ph); fl.scale.set(fire * w, fire * w, Math.max(0.01, fire * (0.8 + 0.25 * Math.sin(t * 23)))); }
  const em = one(rig.embers);
  if (em) { const u = ((t * 0.35 + ph * 0.1) % 1 + 1) % 1; P(em, 0, u * 0.14 * (dead ? 0 : 1), 0); em.rotation.y = t * 0.5; em.scale.setScalar(dead ? Math.max(0.01, 1 - c.dead * 2) : 1 - u * 0.6); }
  inner.position.z = lunge * s;
  if (dead) { base.die(inner, c, true); inner.position.y += Math.min(1, c.dead * 2) * 0.1 * s; L.forEach((l, i) => R(l, 0, 0, sgn(l, i % 2) * 0.5 * Math.min(1, c.dead * 2))); }
  else { inner.rotation.z = 0; inner.rotation.x = 0; inner.position.y = k * Math.abs(Math.sin(gait)) * 0.008 * s; }
}

// =====================================================================================
//  ANNEALED COLOSSUS
// =====================================================================================
/** a knapped flake: an irregular plate struck to a smaller crown, flat-faced so each scar catches the light on its own. Unit size, thick along Y. */
function shardGeo(seed, detail = 0) {
  return cached(`shard${seed}:${detail}`, () => {
    const rnd = rng(hashStr(`shard${seed}`)), n = 5 + Math.floor(rnd() * 3) + detail, a0 = rnd() * 6.28, rings = [];
    const ox = (rnd() - 0.5) * 0.3, oz = (rnd() - 0.5) * 0.3, tilt = (rnd() - 0.5) * 0.3;
    for (const [r, y, j, kx] of [[0.84, -0.5, 0.1, 0], [1.02, -0.12, 0.18, 0.3], [0.9, 0.2, 0.16, 0.7], [0.52, 0.5, 0.14, 1]]) {
      const ring = [];
      for (let i = 0; i < n; i++) { const a = a0 + (i + (rnd() - 0.5) * 0.5) / n * Math.PI * 2, rr = r * (1 + (rnd() - 0.5) * 2 * j); ring.push([Math.cos(a) * rr + ox * kx, y + (rnd() - 0.5) * 0.12 * (y > -0.4 ? 1 : 0) + Math.cos(a) * tilt * kx * 0.4, Math.sin(a) * rr + oz * kx]); }
      rings.push(ring);
    }
    const pos = [], tri = (a, b, c2) => pos.push(...a, ...c2, ...b);
    for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < n; i++) { const a = rings[k][i], b = rings[k][(i + 1) % n], c2 = rings[k + 1][(i + 1) % n], d = rings[k + 1][i]; if ((i + k) % 2) { tri(a, b, c2); tri(a, c2, d); } else { tri(a, b, d); tri(b, c2, d); } }
    const top = [ox, 0.56, oz], bot = [0, -0.5, 0];
    for (let i = 0; i < n; i++) { tri(rings[3][i], rings[3][(i + 1) % n], top); tri(rings[0][(i + 1) % n], rings[0][i], bot); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.computeVertexNormals();
    return g;
  });
}
function colossusKit(glass, edge, glowC) {
  const gl = rgb(glass), ed = rgb(edge), hi = rgb(mix(edge, 0x9a8ac8, 0.5));
  /** a slab of black glass: facets pick up the purple sheen by the way they face */
  const shard = (seed, sx, sy, sz, detail = 0) => H.geo(shardGeo(seed, detail)).shade((x, y, z, nx, ny, nz, i) => {
    const f = Math.floor(i / 3), u = ((f * 2654435761 + seed * 97) >>> 0) % 1000 / 1000;
    return u > 0.86 ? hi : u > 0.5 ? mixRgb(gl, ed, 0.3 + 0.7 * (u - 0.5) * 2 * clamp(0.5 + 0.5 * ny)) : mixRgb(gl, ed, u * 0.3);
  }).color(glass).pbr(0.1, 0.25).scale(sx, sy, sz);
  const lava = (q, g = 1.05) => q.color(mix(glowC, 0xb02c08, 0.3)).glow(g).pbr(0.8).bump(0.006, 30, 'rock').tint(0.5, 22);
  return { shard, lava };
}
/** the knapped blade: along -Y from the origin, len long, w wide (along Z), flaked on both faces, the edge sheened */
function knappedBlade(len, w, th, glass, edge, seed) {
  const g = cached(`blade${seed}`, () => {
    const rnd = rng(hashStr(`blade${seed}`)), n = 10, L = [], Rr = [], M = [], Li = [], Ri = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, ww = 0.5 * (0.42 + 0.58 * Math.sin(Math.min(1, t * 1.08 + 0.12) * Math.PI * 0.86)) * Math.pow(Math.max(0, 1 - Math.pow(t, 3.4)), 0.7) + 0.012;
      const jl = i && i < n ? 1 - rnd() * 0.3 : 1, jr = i && i < n ? 1 - rnd() * 0.3 : 1, m = [0.5 * (1 - t * 0.75) * (0.7 + rnd() * 0.5), -t + (rnd() - 0.5) * 0.04, (rnd() - 0.5) * 0.16 * ww];
      L.push([0, -t, ww * jl * 1.15]); Rr.push([0, -t, -ww * jr * 0.85]); M.push(m);
      Li.push([m[0] * 0.5, -t - 0.03 * rnd(), ww * jl * 1.15 * (0.6 + rnd() * 0.16)]); Ri.push([m[0] * 0.5, -t - 0.03 * rnd(), -ww * jr * 0.85 * (0.6 + rnd() * 0.16)]);
    }
    const pos = [], sx3 = (q, sx) => [q[0] * sx, q[1], q[2]], tri = (a, b, c2) => pos.push(...a, ...b, ...c2);
    for (const sx of [1, -1]) for (let i = 0; i < n; i++) {
      const rows = [M, Li, L].map((r) => [sx3(r[i], sx), sx3(r[i + 1], sx)]), rows2 = [M, Ri, Rr].map((r) => [sx3(r[i], sx), sx3(r[i + 1], sx)]);
      for (const rw of [rows, rows2]) for (let k = 0; k < 2; k++) { const [a0, a1] = rw[k], [b0, b1] = rw[k + 1]; if ((i + k) % 2) { tri(a0, b0, b1); tri(a0, b1, a1); } else { tri(a0, b0, a1); tri(b0, b1, a1); } }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    geo.computeVertexNormals();
    return geo;
  });
  const gl = rgb(glass), gl2 = rgb(mix(glass, edge, 0.5)), ed = rgb(mix(edge, 0xb49cf0, 0.5));
  return H.geo(g).shade((x, y, z, nx, ny, nz, i) => (Math.abs(x) < 0.02 ? ed : (Math.floor(i / 3) * 7) % 5 < 2 ? gl2 : gl)).color(glass).pbr(0.08, 0.3).scale(th, len, w);
}
function obsidianColossus(def, o = {}) {
  const glass = col(o.glass, 0x1c161c), edge = col(o.edge, 0x3a2a4a), glow = col(o.glow, 0xff6a1a);
  const rnd = rng(hashStr((def.id || 'colossus') + ':colossus')), { shard, lava } = colossusKit(glass, edge, glow);
  const hot = mix(glow, 0xffe0a0, 0.5), glassL = mix(glass, edge, 0.6);
  let sd = 1;
  const slab = (c, r, n, th = 0.07) => orient(shard(sd++, r[0] * 1.12, th * 1.5, (r[1] ?? r[0]) * 1.12), c, n, [0.3, 1, 0.2]);
  const gls = (q, c = glassL) => q.color(c).pbr(0.16, 0.2).tint(0.2, 30);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const TO = [0, 0.5, 0];
  const torso = N('torso', 'root', TO, { rig: 'torso', detail: 0.7 });
  // the molten heart the slabs are fused to: it shows wherever two slabs do not quite meet
  const core = N('core', 'torso', [0, 0.78, 0], { rig: 'core', detail: 0.5, minRes: 22 });
  core.prims.push(lava(S.ellipsoid(0.235, 0.26, 0.155).at(0, 0.79, 0)), lava(S.ellipsoid(0.19, 0.12, 0.14).at(0, 0.54, 0).blend(0.06)), lava(S.capsule([-0.3, 0.97, 0], [0.28, 0.96, 0], 0.075).blend(0.05)));
  {
    // slabs tiled over the heart: a ring of belly plates, two great chest plates, a spine of back plates, the shoulder yoke
    const C = [0, 0.79, 0], Rr = [0.27, 0.29, 0.19];
    const at = (d) => { const n = norm3(d), q = [C[0] + n[0] * Rr[0], C[1] + n[1] * Rr[1], C[2] + n[2] * Rr[2]]; return [q, norm3([n[0] / Rr[0], n[1] / Rr[1], n[2] / Rr[2]])]; };
    const put = (d, r, th) => { const [q, n] = at(d); torso.hard.push(slab(q, r, n, th)); };
    put([0.42, 0.34, 1], [0.15, 0.17], 0.075); put([-0.44, 0.3, 1], [0.16, 0.16], 0.08); put([0, 0.75, 0.8], [0.12, 0.08], 0.06); put([0.75, 0.75, 0.2], [0.1, 0.1], 0.06); put([-0.75, 0.75, 0.2], [0.1, 0.1], 0.06); put([0.7, 0.1, -0.7], [0.1, 0.14], 0.06); put([-0.7, 0.1, -0.7], [0.1, 0.14], 0.06); put([0.75, 0.2, 0.75], [0.08, 0.13], 0.06); put([-0.75, 0.2, 0.75], [0.08, 0.13], 0.06);
    put([0.3, -0.42, 1], [0.13, 0.12], 0.06); put([-0.26, -0.46, 1], [0.12, 0.13], 0.06); put([0, -0.05, 1], [0.07, 0.1], 0.05);
    put([1, 0.1, 0.15], [0.12, 0.18], 0.07); put([-1, 0.05, 0.1], [0.12, 0.19], 0.07); put([1, -0.6, -0.1], [0.1, 0.12], 0.06); put([-1, -0.62, 0], [0.1, 0.12], 0.06);
    put([0.4, 0.4, -1], [0.16, 0.17], 0.08); put([-0.42, 0.36, -1], [0.15, 0.17], 0.08); put([0.02, -0.3, -1], [0.17, 0.14], 0.07); put([0, 0.9, -0.6], [0.14, 0.1], 0.06);
    torso.hard.push(slab([0.17, 0.56, 0.1], [0.11, 0.1], [0.5, -0.2, 1], 0.06), slab([-0.17, 0.55, 0.1], [0.11, 0.1], [-0.5, -0.2, 1], 0.06), slab([0, 0.53, -0.13], [0.16, 0.1], [0, -0.2, -1], 0.06), slab([0, 0.5, 0.13], [0.07, 0.09], [0, -0.3, 1], 0.05));
    // the yoke: the right shoulder (the blade's) stands higher and heavier than the left
    torso.hard.push(shard(sd++, 0.19, 0.13, 0.17, 1).rot(0, 20, -14).at(-0.33, 1.03, 0), shard(sd++, 0.15, 0.1, 0.14).rot(0, -30, 10).at(0.31, 0.99, 0.01));
    torso.hard.push(shard(sd++, 0.1, 0.16, 0.07).rot(10, 0, 24).at(-0.4, 1.16, -0.03).lod(3), shard(sd++, 0.06, 0.12, 0.05).rot(-8, 0, 8).at(-0.27, 1.17, -0.06).lod(2), shard(sd++, 0.05, 0.1, 0.05).rot(0, 0, -20).at(0.36, 1.08, -0.04).lod(2));
    for (let i = 0; i < 16; i++) { const [q, n] = at([(rnd() - 0.5) * 2, (rnd() - 0.5) * 1.6, (rnd() - 0.5) * 2]); torso.hard.push(orient(shard(sd++, 0.03 + rnd() * 0.025, 0.02, 0.03 + rnd() * 0.02), add3(q, mul3(n, 0.05)), n).lod(1)); }
    // donors not quite merged: half-formed faces pressed out of the glass, and a hand still reaching
    const face = (c, n, sz) => {
      const e = frameEuler(n, [0, 1, 0]), F = (x, y, z) => { _vx.set(x * sz, z * sz, -y * sz).applyEuler(_eu.set(e[0] * DEG, e[1] * DEG, e[2] * DEG, 'XYZ')); return [c[0] + _vx.x, c[1] + _vx.y, c[2] + _vx.z]; };
      const p = torso.prims;
      p.push(gls(S.ellipsoid(0.06 * sz, 0.03 * sz, 0.075 * sz).rot(...e).at(...c)));
      p.push(gls(S.capsule(F(-0.04, 0.03, 0.022), F(0.04, 0.03, 0.022), 0.011 * sz).blend(0.008)), gls(S.capsule(F(0, 0.025, 0.026), F(0, -0.01, 0.036), 0.008 * sz, 0.011 * sz).blend(0.006)));
      p.push(S.sphere(0.012 * sz).at(...F(-0.023, 0.014, 0.027)).color(glow).glow(0.75).cut(0.004), S.sphere(0.012 * sz).at(...F(0.023, 0.014, 0.027)).color(glow).glow(0.75).cut(0.004));
      p.push(S.ellipsoid(0.02 * sz, 0.008 * sz, 0.016 * sz).rot(...e).at(...F(0, -0.035, 0.024)).color(glow).glow(0.9).cut(0.004));
    };
    face(at([0.4, 0.3, 1])[0].map((v, i) => v + [0.0, 0.0, 0.07][i]), [0.25, 0.1, 1], 1.15);
    face(at([-0.3, -0.4, 1])[0].map((v, i) => v + [0, 0, 0.055][i]), [-0.3, -0.2, 1], 0.95);
    face([-0.33, 1.03, 0.155], [-0.2, 0.25, 1], 0.9);
    face(at([0.4, 0.4, -1])[0].map((v, i) => v + [0, 0, -0.075][i]), [0.3, 0.2, -1], 1.05);
    const hb = [0.335, 1.07, 0.06];
    torso.prims.push(gls(S.ellipsoid(0.03, 0.022, 0.03).at(...hb)));
    for (let i = 0; i < 4; i++) { const a = (i - 1.5) * 0.36; torso.prims.push(gls(S.capsule(hb, add3(hb, [Math.sin(a) * 0.05, 0.075 - Math.abs(a) * 0.02, 0.03 + Math.cos(a) * 0.02]), 0.01, 0.007).blend(0.006))); }
  }
  // no head: a low dome with one glowing slit
  const head = N('head', 'torso', [0, 1.05, 0.02], { rig: 'head' });
  head.hard.push(shard(sd++, 0.16, 0.12, 0.15, 1).at(0, 1.1, 0.0), shard(sd++, 0.13, 0.035, 0.06).rot(-10, 0, 0).at(0, 1.15, 0.12).lod(3));
  head.hard.push(H.box(0.2, 0.03, 0.05, 0.004).at(0, 1.1, 0.135).color(mix(glow, hot, 0.4)).glow(1.9).pbr(0.5), H.box(0.24, 0.06, 0.03, 0.004).at(0, 1.1, 0.12).color(glow).glow(1.1).pbr(0.6).lod(2));
  // arms: [left: the blunt fist, right: the knapped blade]
  const arm = (sx, big) => {
    const sdn = sx > 0 ? 'L' : 'R', J = [sx * (big ? 0.39 : 0.36), big ? 1.0 : 0.97, 0], E = [sx * (big ? 0.46 : 0.43), big ? 0.72 : 0.71, 0];
    const up = N(`arm${sdn}`, 'torso', J, { rig: 'arms', detail: 0.6 });
    up.prims.push(lava(S.sphere(0.075).at(...J)), lava(S.capsule(J, E, 0.06, 0.055).blend(0.02)), lava(S.sphere(0.065).at(...E).blend(0.02)));
    const m = lerp3(J, E, 0.52), w = big ? 0.115 : 0.1;
    up.hard.push(slab(add3(m, [0, 0, w * 0.62]), [w, 0.13], [0, 0, 1], 0.06), slab(add3(m, [0, 0, -w * 0.62]), [w, 0.13], [0, 0, -1], 0.06), slab(add3(m, [sx * w * 0.66, 0, 0]), [0.13, w], [sx, 0.1, 0], 0.06), slab(add3(m, [-sx * w * 0.5, -0.02, 0]), [0.1, w * 0.8], [-sx, 0, 0], 0.045));
    const lo = N(`fore${sdn}`, `arm${sdn}`, E, { rig: 'forearms', detail: 0.6 });
    lo.prims.push(lava(S.sphere(0.066).at(...E)));
    return { lo, E };
  };
  {
    const { lo, E } = arm(1, false), W = [E[0] + 0.01, 0.5, 0.03];
    lo.prims.push(lava(S.capsule(E, W, 0.055, 0.06).blend(0.02)));
    const m = lerp3(E, W, 0.5);
    lo.hard.push(slab(add3(m, [0, 0, 0.07]), [0.1, 0.11], [0, 0, 1], 0.06), slab(add3(m, [0, 0, -0.07]), [0.1, 0.11], [0, 0, -1], 0.06), slab(add3(m, [0.075, 0, 0]), [0.11, 0.1], [1, 0, 0], 0.06), slab(add3(m, [-0.06, 0, 0]), [0.1, 0.09], [-1, 0, 0], 0.05));
    lo.hard.push(shard(sd++, 0.16, 0.14, 0.17, 1).at(W[0] + 0.01, 0.4, 0.05));
    for (let i = 0; i < 4; i++) lo.hard.push(shard(sd++, 0.045, 0.05, 0.045).at(W[0] - 0.08 + i * 0.058, 0.3, 0.13).lod(2));
    lo.hard.push(H.box(0.2, 0.012, 0.16, 0.003).at(W[0] + 0.01, 0.34, 0.07).color(glow).glow(1.2).lod(1));
  }
  {
    const { lo, E } = arm(-1, true);
    lo.prims.push(lava(S.capsule(E, [E[0], 0.6, 0.02], 0.06, 0.05).blend(0.02)));
    lo.hard.push(slab([E[0], 0.63, 0.085], [0.1, 0.09], [0, 0, 1], 0.06), slab([E[0], 0.63, -0.075], [0.1, 0.09], [0, 0, -1], 0.06), slab([E[0] - 0.08, 0.63, 0], [0.09, 0.1], [-1, 0, 0], 0.06), slab([E[0] + 0.07, 0.63, 0], [0.09, 0.09], [1, 0, 0], 0.05));
    lo.hard.push(knappedBlade(0.9, 0.36, 0.08, glass, edge, 7).rot(0, 58, 0).rot(-10, 0, 0).at(E[0], 0.64, 0.0));
    lo.hard.push(knappedBlade(0.3, 0.16, 0.05, glass, edge, 8).rot(0, 58, 0).rot(150, 0, 0).at(E[0], 0.66, -0.03).lod(3));
  }
  // legs: stacked slabs on glowing joints
  for (const sx of [1, -1]) {
    const sdn = sx > 0 ? 'L' : 'R', J = [sx * 0.15, 0.5, 0], K = [sx * 0.17, 0.27, 0.02];
    const up = N(`leg${sdn}`, 'root', J, { rig: 'legs', detail: 0.6 });
    up.prims.push(lava(S.sphere(0.09).at(...J)), lava(S.capsule(J, K, 0.075, 0.065).blend(0.02)), lava(S.sphere(0.07).at(...K).blend(0.02)));
    const m = lerp3(J, K, 0.5);
    up.hard.push(slab(add3(m, [0, 0, 0.085]), [0.1, 0.11], [0, 0, 1], 0.07), slab(add3(m, [0, 0, -0.08]), [0.1, 0.11], [0, 0, -1], 0.07), slab(add3(m, [sx * 0.085, 0, 0]), [0.11, 0.1], [sx, 0, 0], 0.07), slab(add3(m, [-sx * 0.07, -0.01, 0]), [0.1, 0.09], [-sx, 0, 0], 0.05));
    const lo = N(`shin${sdn}`, `leg${sdn}`, K, { rig: 'shins', detail: 0.6 });
    lo.prims.push(lava(S.sphere(0.072).at(...K)), lava(S.capsule(K, [K[0], 0.07, 0.02], 0.065, 0.07).blend(0.02)));
    lo.hard.push(slab([K[0], 0.16, 0.105], [0.105, 0.1], [0, 0.1, 1], 0.07), slab([K[0], 0.16, -0.07], [0.1, 0.1], [0, 0, -1], 0.07), slab([K[0] + sx * 0.085, 0.16, 0.02], [0.1, 0.1], [sx, 0, 0], 0.07), slab([K[0] - sx * 0.075, 0.16, 0.02], [0.1, 0.09], [-sx, 0, 0], 0.05));
    lo.hard.push(shard(sd++, 0.14, 0.06, 0.2, 0).at(K[0], 0.052, 0.06), shard(sd++, 0.05, 0.07, 0.05).rot(20, 0, 0).at(K[0], 0.26, 0.11).lod(2));
  }
  return { kind: 'yf.colossus', attack: 'swing', nodes: finish(N.nodes) };
}

function colossusAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk, dead = c.dead > 0;
  const k = c.moving && !dead ? 1 : 0, gait = t * 4.2 + ph, L = rig.legs || [], Sh = rig.shins || [];
  for (let i = 0; i < 2; i++) {
    const sg = i ? -1 : 1;
    R(L[i], -Math.sin(gait) * sg * 0.38 * k);
    R(Sh[i], k * (0.06 + Math.max(0, Math.cos(gait) * sg) * 0.55));
  }
  // the stock upper body (every blow of combat.js), slowed to the giant's pace
  _cu.t = t * 0.44; _cu.phase = ph; _cu.dead = c.dead; _cu.flying = false; _cu.moving = !!k; _cu.atk = dead ? -1 : a;
  base.upperBody(rig, _cu);
  if (rig.torso && !dead) { rig.torso.rotation.z += Math.sin(gait) * 0.05 * k; rig.torso.rotation.x += 0.05 * k; }
  const hit = a >= 0 && !dead ? keys(a, [[0, 0], [0.38, 0.25], [0.56, 1], [0.8, 0.5], [1, 0]]) : 0;
  const core = one(rig.core);
  if (core) core.scale.setScalar(dead ? Math.max(0.78, 1 - c.dead * 0.3) : 1 + 0.012 * Math.sin(t * 2.2 + ph) + 0.075 * hit);
  if (dead) {
    // the seams let go: it sinks to its knees and slumps forward on the blade
    const e = smooth(c.dead * 1.4);
    for (let i = 0; i < 2; i++) { R(L[i], -0.55 * e, 0, (i ? -1 : 1) * 0.12 * e); R(Sh[i], 1.6 * e); }
    R(rig.torso, 0.62 * e, 0, 0.12 * e); R(rig.head, 0.3 * e);
    (rig.arms || []).forEach((q, i) => R(q, -0.5 * e, 0, (i ? -1 : 1) * 0.3 * e)); (rig.forearms || []).forEach((q) => R(q, -0.3 * e));
    inner.rotation.x = 0; inner.rotation.z = 0;
    inner.position.y = (-0.23 * e - Math.max(0, c.dead - 0.9) * 0.5) * s;
    return;
  }
  inner.rotation.x = 0; inner.rotation.z = 0;
  inner.position.y = k * Math.abs(Math.sin(gait)) * 0.02 * s;
}

// =====================================================================================
//  NETTLEWICK: shared pieces
// =====================================================================================
const STEEL = 0xb8c0c4, IRON = 0x3a3c40, ROPE = 0xb89a62, WICKER = 0xb08a4a;
/** a gnome's pointed cap and brass goggles, for a head of radius R (head space) */
function gnomeCap(R, cloth, brass, goggles = true) {
  const out = [], capD = tone(cloth, 0, 0, -0.1);
  out.push(H.lathe([[R * 1.1, R * 0.2], [R * 1.06, R * 0.5], [R * 0.82, R * 1.0], [R * 0.46, R * 1.6], [R * 0.18, R * 2.2], [0.001, R * 2.5]], 12).color(cloth).pbr(0.9)
    .shade((x, y, z) => (y > R * 1.3 ? null : noise3(x * 60, y * 20, z * 60) > 0.6 ? capD : null)).rot(-16, 0, 0).at(0, R * 0.02, -R * 0.1));
  out.push(H.torus(R * 1.08, R * 0.1, 14, 6).rot(90, 0, 0).rot(-16, 0, 0).at(0, R * 0.26, -R * 0.04).color(capD).pbr(0.9).lod(2));
  out.push(H.sphere(R * 0.16, 8).at(0, R * 2.32, -R * 0.82).color(0xf0e8d0).pbr(0.9).lod(2));
  if (goggles) for (const sx of [1, -1]) {
    out.push(H.torus(R * 0.27, R * 0.07, 10, 5).at(sx * R * 0.38, R * 0.1, R * 0.95).color(brass).pbr(0.3, 1).lod(2));
    out.push(H.cyl(R * 0.25, R * 0.25, R * 0.06, 10).rot(90, 0, 0).at(sx * R * 0.38, R * 0.1, R * 0.95).color(0x243038).pbr(0.08, 0.3).lod(2));
  }
  if (goggles) out.push(H.torus(R * 1.02, R * 0.05, 14, 4).rot(90, 0, 0).at(0, R * 0.1, 0).color(0x4a3220).pbr(0.8).lod(1));
  return out;
}
/** a spoked wheel in the YZ plane (axle along X), centred on the origin */
function cartWheel(r, wood, brass, spokes = 8, wd = 0.05) {
  const out = [], dark = tone(wood, 0, 0, -0.1);
  out.push(H.torus(r - 0.022, 0.026, spokes * 3, 6).scale(1, 1, wd / 0.052).rot(0, 90, 0).color(wood).pbr(0.85).shade((x, y, z) => (noise3(x * 30, y * 30, z * 8) > 0.6 ? dark : null)));
  out.push(H.torus(r, 0.008, spokes * 3, 4).scale(1, 1, wd / 0.016).rot(0, 90, 0).color(IRON).pbr(0.5, 0.7).lod(2));
  for (let i = 0; i < spokes; i++) { const a = i / spokes * Math.PI * 2; out.push(bar([0, 0, 0], [0, Math.cos(a) * (r - 0.03), Math.sin(a) * (r - 0.03)], 0.014, dark, 5).lod(2)); }
  out.push(H.cyl(0.05, 0.05, wd * 1.5, 10).rot(0, 0, 90).color(wood).pbr(0.8), H.cyl(0.028, 0.028, wd * 1.9, 8).rot(0, 0, 90).color(brass).pbr(0.3, 1).lod(2));
  out.push(H.cyl(r - 0.03, r - 0.03, wd * 0.3, spokes * 2).rot(0, 0, 90).color(dark).pbr(0.9).from(3));
  return out;
}
/** a woven panel between a and b (bottom corners), h high, facing `face` */
function wickerPanel(a, b, h, face, color = WICKER) {
  const L = len3(sub3(b, a)), dark = tone(color, 0, 0, -0.14), c = lerp3(a, b, 0.5);
  return orient(box(L, h, 0.022).shade((x, y) => ((Math.floor(x * 46) + Math.floor(y * 60)) % 2 ? dark : null)).color(color).pbr(0.9), [c[0], c[1] + h / 2, c[2]], [0, 1, 0], face);
}
/** a hanging lantern at p */
function lantern(p, brass, glowC = 0xffc060) {
  return [box(0.045, 0.06, 0.045).at(p[0], p[1], p[2]).color(glowC).glow(1.6).pbr(0.4), H.cone(0.04, 0.03, 4).rot(0, 45, 0).at(p[0], p[1] + 0.045, p[2]).color(brass).pbr(0.35, 1).lod(2),
    box(0.052, 0.01, 0.052).at(p[0], p[1] - 0.032, p[2]).color(brass).pbr(0.35, 1).lod(2), H.torus(0.012, 0.003, 8, 4).at(p[0], p[1] + 0.07, p[2]).color(brass).pbr(0.35, 1).lod(1)];
}
/** a spiked seed-case (a war conker) at p */
function seedCase(p, r, color = 0x6a8a3a) {
  const out = [H.sphere(r, 10).at(...p).color(color).pbr(0.75)];
  for (let i = 0; i < 12; i++) { const y = 1 - (i + 0.5) / 6, rr = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.4, d = [Math.cos(a) * rr, y, Math.sin(a) * rr]; out.push(orient(H.cone(r * 0.2, r * 0.6, 4).at(0, r * 0.3, 0), add3(p, mul3(d, r * 0.9)), d).color(tone(color, 0.02, 0, 0.12)).pbr(0.6).lod(1)); }
  return out;
}

// =====================================================================================
//  SEED-WING GLIDER
// =====================================================================================
function samaraGeo() {
  return cached('samara', () => {
    const nu = 20, nv = 6, pos = [], idx = [];
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      const u = i / nu, v = j / nv, x = lerp(-0.32, 1.5, u), lead = 0.17 - 0.12 * u * u, chord = 0.56 * Math.pow(Math.sin(Math.PI * clamp(u * 0.9 + 0.07)), 0.55) * (1 + 0.05 * Math.sin(u * 23));
      pos.push(x, 0.1 * u - 0.07 * u * u + 0.035 * Math.sin(v * Math.PI) * (1 - 0.5 * u) + 0.012 * Math.sin(u * 40 + v * 3) * v, lead - chord * v);
    }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  });
}
/** a point on the samara wing: u along the span (0 root .. 1 tip), v across the chord (0 leading edge .. 1 trailing) */
function samaraAt(u, v) {
  const x = lerp(-0.32, 1.5, u), lead = 0.17 - 0.12 * u * u, chord = 0.56 * Math.pow(Math.sin(Math.PI * clamp(u * 0.9 + 0.07)), 0.55);
  return [x, 0.1 * u - 0.07 * u * u + 0.035 * Math.sin(v * Math.PI) * (1 - 0.5 * u), lead - chord * v];
}
function seedGlider(def, o = {}) {
  const wing = col(o.wing, 0xc8a050), vein = col(o.vein, 0x6a4a2a), cloth = col(o.cloth, 0xc8482a), skin = col(o.skin, 0xe8b890), brass = col(o.trim, 0xe8c84a);
  const husk = mix(vein, wing, 0.35), huskD = tone(husk, 0, 0, -0.1), withy = 0x8a6a3a;
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const WO = [0, 0.66, 0];                       // the wing root: the craft rocks about it
  const body = N('body', 'root', WO, { rig: 'body', detail: 0.6 });
  const up = (q) => add3(q, WO);
  {
    const p = body.prims, wdA = rgb(tone(wing, 0, 0, -0.07)), wdB = rgb(tone(wing, 0.01, 0.04, 0.07)), vn = rgb(mix(vein, wing, 0.45));
    // the pod: a ribbed husk open at the top
    p.push(S.ellipsoid(0.2, 0.17, 0.27).at(0, 0.2, 0).color(husk).bump(0.008, 24, 'ridges').tint(0.25, 14).pbr(0.85));
    p.push(S.ellipsoid(0.12, 0.1, 0.12).at(0, 0.16, 0.24).color(husk).bump(0.008, 24, 'ridges').pbr(0.85).blend(0.06));
    p.push(S.ellipsoid(0.165, 0.16, 0.2).at(0, 0.33, -0.02).color(0x3a2a1a).cut(0.012));
    p.push(S.torus(0.168, 0.02).scale(1).at(0, 0.292, -0.02).color(huskD).pbr(0.8).blend(0.012));
    for (let i = 0; i < 5; i++) p.push(S.capsule([0, 0.05, 0.24 - i * 0.02], [0, 0.03, -0.22], 0.012).rot(0, 0, (i - 2) * 22).color(huskD).paint(0.006, 0.005));
    // the wing: a papery blade on a thick leading rib, veins fanning back
    body.hard.push(H.geo(samaraGeo()).shade((x, y, z) => { const n = noise3(x * 9, y * 9, z * 14); return Math.sin(x * 26 + z * 30) > 0.9 ? vn : n > 0.56 ? wdB : n < 0.4 ? wdA : null; }).color(wing).pbr(0.9).at(...WO));
    const ribPts = []; for (let i = 0; i <= 10; i++) ribPts.push(up(add3(samaraAt(i / 10, 0), [0, 0.004, 0.004])));
    body.hard.push(H.tube(ribPts, [0.04, 0.036, 0.03, 0.022, 0.012, 0.006], 24, 7).color(vein).pbr(0.8));
    for (let k = 0; k < 9; k++) { const u0 = 0.02 + k * 0.085, pts = []; for (let i = 0; i <= 5; i++) { const t = i / 5; pts.push(up(add3(samaraAt(u0 + t * (0.2 + k * 0.012), t * 0.98), [0, 0.007, 0]))); } body.hard.push(H.tube(pts, [0.011, 0.004], 8, 4).color(vein).pbr(0.85).lod(2)); }
    // the nutlet at the wing root, lashed to the pod by two withy struts and a rope harness
    p.push(S.ellipsoid(0.2, 0.075, 0.14).at(-0.1, WO[1] + 0.0, 0.07).color(husk).bump(0.006, 30, 'ridges').tint(0.2, 16).pbr(0.85));
    for (const sx of [1, -1]) {
      body.hard.push(H.tube([[sx * 0.15, 0.3, 0.1], [sx * 0.17, 0.48, 0.12], [sx * 0.1, WO[1] - 0.02, 0.1]], 0.013, 10, 6).color(withy).pbr(0.85));
      body.hard.push(H.tube([[sx * 0.14, 0.3, -0.14], [sx * 0.16, 0.5, -0.12], [sx * 0.1, WO[1] - 0.01, -0.04]], 0.011, 10, 6).color(withy).pbr(0.85).lod(2));
      body.hard.push(H.torus(0.018, 0.006, 8, 5).rot(90, 0, 0).at(sx * 0.15, 0.3, 0.1).color(ROPE).pbr(0.9).lod(1));
    }
    body.hard.push(rope([up(samaraAt(0.42, 0.04)), [0.34, 0.5, 0.12], [0.17, 0.3, 0.06]], 0.005, ROPE, 2), rope([up(samaraAt(0.4, 0.7)), [0.3, 0.48, -0.12], [0.16, 0.3, -0.12]], 0.005, ROPE, 2), rope([up(samaraAt(0.72, 0.1)), [0.5, 0.56, 0.1], [0.18, 0.31, 0.02]], 0.004, ROPE, 1));
    for (let i = 0; i < 3; i++) body.hard.push(H.torus(0.045 - i * 0.006, 0.006, 10, 5).rot(0, 0, 90).at(-0.02 + i * 0.07, WO[1], 0.07).color(ROPE).pbr(0.9).lod(1));
    // a sling-bag of seed-bombs over the side, and a little brass bell on the prow
    p.push(S.ellipsoid(0.07, 0.085, 0.06).at(-0.215, 0.2, 0.04).color(0x8a6a44).bump(0.004, 50, 'weave').pbr(0.9));
    body.hard.push(rope([[-0.17, 0.3, 0.0], [-0.21, 0.27, 0.04], [-0.17, 0.3, 0.09]], 0.005, ROPE, 1), ...seedCase([-0.22, 0.285, 0.04], 0.03).map((h) => h.lod(2)), ...seedCase([-0.25, 0.255, 0.07], 0.026).map((h) => h.lod(1)));
    body.hard.push(H.sphere(0.02, 8).at(0, 0.18, 0.37).color(brass).pbr(0.3, 1).lod(2));
  }
  // the tail-vane and its brass whistle
  const vane = N('vane', 'body', [0, 0.26, -0.26], { rig: 'vane' });
  vane.hard.push(bar([0, 0.26, -0.24], [0, 0.34, -0.56], 0.01, withy, 6), H.extrude([[0, 0], [0.2, 0.09], [0.24, -0.02], [0.2, -0.1], [0.02, -0.03]], 0.006, 0.002).rot(0, 90, 0).at(0, 0.35, -0.5).color(brass).pbr(0.35, 1));
  vane.hard.push(H.cyl(0.014, 0.02, 0.07, 8).rot(90, 0, 0).at(0, 0.3, -0.44).color(brass).pbr(0.3, 1).lod(2), H.extrude([[0, 0], [0.16, 0.0], [0.13, 0.05], [0, 0.02]], 0.004, 0.001).rot(90, 0, 0).rot(0, 90, 0).at(0, 0.345, -0.52).color(cloth).pbr(0.9).lod(2));
  const nodes = finish(N.nodes);
  // the pilot: red cap, goggles, a seed-bomb in the throwing hand
  const C = makeCrew(def, 'p', { species: 'human', outfit: 'peasant', weapon: 'none', hair: 'bald', skin, cloth, pose: 'riding', style: 'ranged' }, 0.6);
  const extra = seatCrew(nodes, C, 'body', WO, [0, 0.235, -0.03], { det: 0.62, noLegs: true, trim: -1 });
  const by = Object.fromEntries(nodes.map((n) => [n.name, n])), R = C.P.headR * 0.6;
  by.p_head.hard.push(...gnomeCap(R, cloth, brass));
  by.p_handR.hard.push(...seedCase([0, -C.P.handR * 0.6 * 1.2, 0.012], 0.024).map((h) => h.lod(2)));
  by.p_torso.hard.push(H.torus(C.P.rNeck * 0.6 * 1.5, 0.012, 10, 5).rot(90, 0, 0).at(0, C.P.torso * 0.6 - 0.004, 0).color(0xf0e8d0).pbr(0.9).lod(2));
  return { ...extra, kind: 'yf.glider', attack: 'swing', nodes };
}

function gliderAnim(rig, inner, c, base) {
  const { R } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, dead = c.dead > 0, fly = !!c.flying && !dead;
  const k = fly ? 1 : 0.15, hit = c.atk >= 0 && !dead ? bellK(c.atk) : 0;
  R(rig.body, (Math.sin(t * 1.3 + ph) * 0.07 + 0.04) * k - 0.1 * hit, Math.sin(t * 0.7 + ph * 1.7) * 0.2 * k, (Math.sin(t * 0.9 + ph) * 0.12 - 0.05) * k);
  R(one(rig.vane), 0, Math.sin(t * 5 + ph) * 0.3 * k, 0);
  const sub = poseCrew(rig, 'p', c, base, c.atk, { oneHand: true, slump: 0.5 });
  if (sub.arms && c.atk < 0 && !dead) { R(sub.arms[0], -0.9, 0, 0.35); R(sub.forearms[0], -0.7); }
  if (dead) {
    // it autorotates down like the seed it is
    const e = Math.min(1, c.dead * 1.6);
    inner.rotation.y = c.dead * c.dead * 14; inner.rotation.z = 0.5 * smooth(e); inner.rotation.x = 0;
    inner.position.y = -Math.max(0, c.dead - 0.6) * 0.6 * s;
    return;
  }
  inner.rotation.x = 0; inner.rotation.y = 0; inner.rotation.z = 0;
  inner.position.y = (fly ? Math.sin(t * 1.3 + ph + 1) * 0.05 : 0) * s;
}

// =====================================================================================
//  WHIRLIGIG THRESHER
// =====================================================================================
function whirligig(def, o = {}) {
  const wood = col(o.wood, 0x7a5a36), brass = col(o.brass, 0xe8c84a), cloth = col(o.cloth, 0xc8482a), skin = col(o.skin, 0xe8b890);
  const woodD = tone(wood, 0, 0, -0.1), woodL = tone(wood, 0.01, 0, 0.09);
  const rnd = rng(hashStr((def.id || 'whirligig') + ':whirligig'));
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const BO = [0, 0.3, -0.05];
  const body = N('body', 'root', BO, { rig: 'body' });
  const h = body.hard;
  // the frame: two long rails, cross-beams, a plank floor, the booms that carry the reel
  for (const sx of [1, -1]) {
    h.push(plank([sx * 0.33, 0.31, -0.6], [sx * 0.33, 0.31, 0.46], 0.07, 0.05, wood, [0, 1, 0]));
    h.push(plank([sx * 0.36, 0.33, 0.3], [sx * 0.47, 0.31, 0.8], 0.06, 0.045, woodD, [0, 1, 0]));
    h.push(bar([sx * 0.34, 0.5, 0.36], [sx * 0.45, 0.33, 0.66], 0.014, brass, 6, 0.35, 1).lod(2));
    for (const z of [-0.5, 0.2]) h.push(plank([sx * 0.33, 0.33, z], [sx * 0.33, 0.96, z], 0.045, 0.045, woodD, [0, 0, 1]));
    h.push(plank([sx * 0.33, 0.33, -0.5], [sx * 0.33, 0.62, -0.2], 0.03, 0.03, woodL, [1, 0, 0]).lod(2));
    h.push(box(0.05, 0.05, 0.1).at(sx * 0.37, 0.27, -0.05).color(IRON).pbr(0.5, 0.7));
  }
  for (const z of [-0.58, -0.2, 0.18, 0.44]) h.push(plank([-0.36, 0.3, z], [0.36, 0.3, z], 0.06, 0.05, woodD, [0, 1, 0]));
  for (let i = 0; i < 6; i++) h.push(plank([-0.27 + i * 0.108, 0.34, -0.56], [-0.27 + i * 0.108, 0.34, 0.2], 0.1, 0.018, i % 2 ? wood : woodL, [1, 0, 0]).lod(2));
  h.push(box(0.64, 0.02, 0.78).at(0, 0.335, -0.18).color(wood).pbr(0.9).from(3));
  // the bench, the handlebar and the pedal bracket
  h.push(plank([-0.3, 0.5, -0.22], [0.3, 0.5, -0.22], 0.16, 0.03, woodL, [0, 1, 0]), plank([-0.3, 0.62, -0.34], [0.3, 0.62, -0.34], 0.03, 0.14, wood, [0, 1, 0.3]).lod(3));
  for (const sx of [1, -1]) h.push(bar([sx * 0.27, 0.34, -0.22], [sx * 0.27, 0.5, -0.22], 0.02, woodD, 6).lod(2), bar([sx * 0.3, 0.34, 0.16], [sx * 0.27, 0.68, 0.12], 0.016, woodD, 6));
  h.push(bar([-0.3, 0.68, 0.12], [0.3, 0.68, 0.12], 0.014, brass, 8, 0.35, 1));
  h.push(bar([-0.3, 0.42, 0.06], [0.3, 0.42, 0.06], 0.012, IRON, 6, 0.5, 0.7).lod(2));
  // the shingle roof on its four posts
  for (const sx of [1, -1]) {
    h.push(plank([sx * 0.33, 0.96, -0.56], [sx * 0.33, 0.96, 0.26], 0.04, 0.04, woodD, [0, 1, 0]).lod(2));
    for (let r = 0; r < 4; r++) for (let i = 0; i < 6; i++) {
      const u = (r + 0.5) / 4, x = sx * lerp(0.02, 0.44, u), y = lerp(1.13, 0.95, u) + 0.012, z = -0.56 + (i + 0.5 + (r % 2) * 0.5) * 0.137;
      if (z > 0.3) continue;
      h.push(box(0.125, 0.014, 0.132).rot(0, 0, -sx * 24).at(x, y, z).color([wood, woodD, woodL, mix(wood, cloth, 0.25)][Math.floor(rnd() * 4)]).pbr(0.9).lod(2));
    }
    h.push(box(0.47, 0.016, 0.86).rot(0, 0, -sx * 24).at(sx * 0.225, 1.04, -0.15).color(woodD).pbr(0.9));
  }
  h.push(bar([0, 1.14, -0.6], [0, 1.14, 0.3], 0.018, woodD, 6));
  h.push(plank([-0.33, 0.96, -0.5], [0.33, 0.96, -0.5], 0.035, 0.035, woodD, [0, 1, 0]).lod(2), plank([-0.33, 0.96, 0.2], [0.33, 0.96, 0.2], 0.035, 0.035, woodD, [0, 1, 0]).lod(2));
  // red pennant, a basket of spare blades, the chain that drives the reel
  h.push(bar([-0.33, 0.96, -0.5], [-0.33, 1.5, -0.52], 0.01, woodD, 5), H.sheet(0.3, 0.14, 6, 2, (u, v) => [0, (v - 0.5) * -0.13 * u, Math.sin(u * 7) * 0.02]).rot(0, 90, 0).at(-0.33, 1.42, -0.67).color(cloth).pbr(0.9));
  h.push(H.cyl(0.11, 0.085, 0.16, 10, true).at(0.14, 0.43, -0.5).color(WICKER).pbr(0.9).shade((x, y, z) => ((Math.floor(Math.atan2(z, x) * 5) + Math.floor(y * 60)) % 2 ? tone(WICKER, 0, 0, -0.14) : null)));
  for (let i = 0; i < 4; i++) h.push(box(0.012, 0.3, 0.05).rot((rnd() - 0.5) * 24, rnd() * 180, (rnd() - 0.5) * 24).at(0.14 + (rnd() - 0.5) * 0.08, 0.55, -0.5 + (rnd() - 0.5) * 0.08).color(STEEL).pbr(0.3, 0.9).lod(2));
  h.push(rope([[0.4, 0.44, 0.06], [0.44, 0.4, 0.4], [0.47, 0.36, 0.8]], 0.008, IRON, 2, 0.5), rope([[0.4, 0.4, 0.06], [0.44, 0.3, 0.4], [0.47, 0.25, 0.8]], 0.008, IRON, 1, 0.5));
  // the brass horn on the off-side post
  const horn = N('horn', 'body', [0.36, 0.84, 0.2], { rig: 'horn' });
  horn.hard.push(H.lathe([[0.012, 0], [0.016, 0.1], [0.03, 0.17], [0.06, 0.21], [0.066, 0.215], [0.05, 0.2], [0.0, 0.16]], 12).rot(78, 0, 0).at(0.39, 0.84, 0.2).color(brass).pbr(0.28, 1), H.sphere(0.03, 8).at(0.39, 0.84, 0.18).color(0x3a2420).pbr(0.9).lod(2));
  // wheels: two big cart wheels and a small trailing one in a fork
  for (const sx of [1, -1]) { const w = N(`wheel${sx > 0 ? 'L' : 'R'}`, 'body', [sx * 0.43, 0.27, -0.05], { rig: 'wheels' }); w.hard.push(...cartWheel(0.27, wood, brass, 8).map((q) => q.at(sx * 0.43, 0.27, -0.05))); }
  { const w = N('wheelB', 'body', [0, 0.14, -0.72], { rig: 'wheels' }); w.hard.push(...cartWheel(0.14, wood, brass, 6, 0.04).map((q) => q.at(0, 0.14, -0.72))); }
  for (const sx of [1, -1]) h.push(bar([sx * 0.1, 0.3, -0.58], [sx * 0.045, 0.14, -0.72], 0.014, IRON, 5, 0.5, 0.7));
  // the reel: brass spiders on an axle, long scythe blades between them
  const DO = [0, 0.32, 0.8], drum = N('drum', 'body', DO, { rig: 'drum' });
  drum.hard.push(bar([-0.5, DO[1], DO[2]], [0.5, DO[1], DO[2]], 0.02, IRON, 8, 0.5, 0.7));
  const DR = 0.27, NB = 5;
  for (const x of [-0.42, 0, 0.42]) {
    drum.hard.push(H.cyl(0.05, 0.05, 0.04, 10).rot(0, 0, 90).at(x, DO[1], DO[2]).color(brass).pbr(0.3, 1));
    for (let i = 0; i < NB; i++) { const a = i / NB * Math.PI * 2; drum.hard.push(bar([x, DO[1], DO[2]], [x, DO[1] + Math.cos(a) * DR, DO[2] + Math.sin(a) * DR], 0.012, brass, 5, 0.3, 1).lod(x ? 3 : 2)); }
  }
  for (let i = 0; i < NB; i++) {
    const a = i / NB * Math.PI * 2, c = [0, DO[1] + Math.cos(a) * DR, DO[2] + Math.sin(a) * DR], rad = [0, Math.cos(a), Math.sin(a)], tan = [0, -Math.sin(a), Math.cos(a)];
    // each blade: a long curved scythe edge leading the turn
    drum.hard.push(orient(H.extrude([[-0.012, -0.004], [0.06, -0.012], [0.11, 0.0], [0.135, 0.03], [0.1, 0.014], [0.05, 0.006], [-0.012, 0.008]], 0.9, 0.001).rot(0, 90, 0), c, rad, tan).color(STEEL).pbr(0.28, 0.9).shade((x, y) => (x > 0.07 ? 0xe8eef0 : null)).near());
    drum.hard.push(orient(box(0.9, 0.012, 0.13).at(0, 0.004, 0.06), c, rad, tan).color(STEEL).pbr(0.3, 0.9).far());
  }
  // pedal cranks
  for (const sx of [1, -1]) {
    const CO = [sx * 0.15, 0.42, 0.06], cr = N(`crank${sx > 0 ? 'L' : 'R'}`, 'body', CO, { rig: 'cranks' });
    cr.hard.push(H.cyl(0.05, 0.05, 0.012, 12).rot(0, 0, 90).at(...CO).color(brass).pbr(0.3, 1).lod(2));
    for (const d of [1, -1]) cr.hard.push(bar(add3(CO, [d * 0.045, 0, 0]), add3(CO, [d * 0.045, d * 0.06, 0]), 0.008, IRON, 5, 0.5, 0.7).lod(2), box(0.06, 0.012, 0.035).at(CO[0] + d * 0.08, CO[1] + d * 0.06, CO[2]).color(woodD).pbr(0.9).lod(2));
  }
  const nodes = finish(N.nodes);
  // two gnomes side by side: one steers, one prods ahead with a pike
  const legRot = { legL: [-78, 0, 10], legR: [-78, 0, -10], shinL: [62, 0, 0], shinR: [62, 0, 0] };
  const extra = {};
  for (const [tag, x, weapon] of [['a', 0.15, 'none'], ['b', -0.15, 'none']]) {
    const C = makeCrew(def, tag, { species: 'human', outfit: 'peasant', weapon, hair: 'bald', skin, cloth: tag === 'a' ? cloth : 0x2a6a4a, pose: 'riding' }, 0.6);
    Object.assign(extra, seatCrew(nodes, C, 'body', BO, [x, 0.585, -0.2], { det: 0.5, legRot }));
    nodes.find((n) => n.name === `${tag}_head`).hard.push(...gnomeCap(C.P.headR * 0.6, tag === 'a' ? cloth : tone(cloth, 0.02, 0, -0.08), brass, tag === 'a'));
  }
  return { ...extra, kind: 'yf.whirligig', attack: 'slam', nodes };
}

function whirligigAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk, dead = c.dead > 0;
  const k = c.moving && !dead ? 1 : 0, work = dead ? 0 : Math.max(k, a >= 0 ? 1 : 0), spin = t * 7 + ph;
  if (k) (rig.wheels || []).forEach((w, i) => R(w, t * (i === 2 ? 9 : 4.6)));
  const dr = one(rig.drum);
  if (dr && !dead) R(dr, t * (a >= 0 ? 15 : k ? 9 : 1.2) + ph);
  (rig.cranks || []).forEach((q, i) => R(q, work ? spin + i * 1.6 : 0.4 + i));
  const lunge = a >= 0 && !dead ? keys(a, [[0, 0], [0.3, -0.06], [0.55, 0.2], [0.8, 0.12], [1, 0]]) : 0;
  R(rig.body, (a >= 0 && !dead ? keys(a, [[0, 0], [0.3, -0.05], [0.55, 0.08], [1, 0]]) : 0) + Math.sin(t * 13 + ph) * 0.006 * work, 0, Math.sin(spin) * 0.015 * work);
  const hn = one(rig.horn);
  if (hn) { const f = a >= 0 && a < 0.3 && !dead ? 1 + 0.25 * Math.sin(a / 0.3 * Math.PI) : 1; hn.scale.setScalar(f); }
  ['a', 'b'].forEach((tag, j) => {
    const sub = poseCrew(rig, tag, c, base, tag === 'b' ? a : -1, { phase: j * 1.7, oneHand: false });
    if (!sub.torso) return;
    const L = sub.legs || [], Sh = sub.shins || [], cyc = spin + j * 1.6;
    for (let i = 0; i < L.length; i++) { const f = cyc + i * Math.PI; R(L[i], work * Math.sin(f) * 0.22, 0, 0); R(Sh[i], work * (0.2 + Math.cos(f) * 0.28), 0, 0); }
    if (!dead) {
      sub.torso.rotation.x += 0.16 + 0.04 * Math.sin(cyc * 2) * work;
      if (tag === 'a' && sub.arms) { R(sub.arms[0], -1.05, 0, 0.12); R(sub.arms[1], -1.05, 0, -0.12); R(sub.forearms[0], -0.5); R(sub.forearms[1], -0.5); }
    }
  });
  inner.position.z = lunge * s;
  if (dead) {
    const e = smooth(c.dead * 1.6);
    inner.rotation.z = e * 1.25; inner.rotation.x = 0;
    inner.position.y = (e * 0.3 - Math.max(0, c.dead - 0.8) * 0.5) * s;
    if (dr) R(dr, (1 - Math.exp(-c.dead * 2)) * 6);
    return;
  }
  inner.rotation.z = 0; inner.rotation.x = 0;
  inner.position.y = work * Math.abs(Math.sin(t * 13 + ph)) * 0.006 * s;
}

// =====================================================================================
//  WAR-TORTOISE
// =====================================================================================
function warTortoise(def, o = {}) {
  const shell = col(o.shell, 0x5a6a3a), skin = col(o.skin, 0x7a8a5a), wood = col(o.wood, 0x7a5a36), cloth = col(o.cloth, 0xc8482a), trim = col(o.trim, 0xe8c84a);
  const mortar = o.crew === 'mortar';
  const rnd = rng(hashStr((def.id || 'tortoise') + ':tortoise'));
  const shellD = tone(shell, 0.01, 0, -0.1), shellL = tone(shell, -0.02, 0.03, 0.1), skinD = tone(skin, 0, 0, -0.1), skinL = mix(skin, 0xd8d0a0, 0.4), horn = 0x3a3424, moss = 0x4a7a2a;
  const woodD = tone(wood, 0, 0, -0.1), woodL = tone(wood, 0.01, 0, 0.09);
  const sk = (q, c = skin) => q.color(c).bump(0.006, 20, 'scales').tint(0.3, 10).pbr(0.75);
  const sh = (q, c = shell) => q.color(c).bump(0.004, 26, 'ridges').tint(0.3, 12).pbr(0.6);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const BO = [0, 0.4, 0], SC = [0, 0.44, -0.02], SR = [0.52, 0.34, 0.66];
  const top = (x, z) => SC[1] + SR[1] * Math.sqrt(Math.max(0, 1 - (x / SR[0]) ** 2 - ((z - SC[2]) / SR[2]) ** 2));
  const body = N('body', 'root', BO, { rig: 'body', detail: 0.33, minRes: 9 });
  {
    const p = body.prims;
    p.push(sh(S.ellipsoid(...SR).at(...SC)));
    p.push(S.ellipsoid(0.47, 0.13, 0.6).at(0, 0.3, -0.02).color(skinL).bump(0.004, 16, 'ridges').pbr(0.7).blend(0.03));
    p.push(S.box(1.3, 0.3, 1.6, 0.02).at(0, 0.05, 0).cut(0.02));
    // scutes: a keel row and two flank rows, each a low dome ringed like a tree stump
    const scute = (x, z, rx, rz) => {
      const y = top(x, z), tilt = Math.atan2(x, 0.6) / DEG * 0.9, pit = -(z - SC[2]) * 34;
      p.push(sh(S.ellipsoid(rx, 0.075, rz).rot(pit, 0, -tilt).at(x, y - 0.022, z).blend(0.007), (Math.round(x * 10 + z * 10) % 2) ? shell : shellL));
      p.push(S.ellipsoid(rx * 0.66, 0.08, rz * 0.66).rot(pit, 0, -tilt).at(x, y + 0.01, z).color(shellD).paint(0.005, -0.004), S.ellipsoid(rx * 0.34, 0.08, rz * 0.34).rot(pit, 0, -tilt).at(x, y + 0.02, z).color(mix(shellL, 0xc8c080, 0.3)).paint(0.005, 0.004));
    };
    for (let i = 0; i < 5; i++) scute(0, 0.44 - i * 0.23, 0.135, 0.105);
    for (const sx of [1, -1]) for (let i = 0; i < 4; i++) scute(sx * 0.29, 0.34 - i * 0.24, 0.125, 0.11);
    // the scalloped rim, hung with little round shields
    for (let i = 0; i < 22; i++) {
      const a = (i + 0.5) / 22 * Math.PI * 2, x = Math.sin(a) * 0.53, z = SC[2] + Math.cos(a) * 0.67;
      p.push(sh(S.ellipsoid(0.085, 0.045, 0.085).at(x, 0.37, z).blend(0.02), i % 2 ? shellD : shell));
      if (Math.abs(Math.cos(a)) < 0.78) {
        const n = norm3([Math.sin(a) / 0.53, 0.25, Math.cos(a) / 0.67]), q = [x * 1.1, 0.4, SC[2] + (z - SC[2]) * 1.1], c1 = i % 2 ? trim : cloth, c2 = i % 2 ? cloth : trim;
        body.hard.push(orient(H.cyl(0.07, 0.07, 0.016, 12).shade((px, py, pz) => (Math.hypot(px, pz) < 0.035 ? c2 : null)).color(c1).pbr(0.6), q, n).lod(3));
        body.hard.push(orient(H.sphere(0.02, 8).scale(1, 0.6, 1).at(0, 0.012, 0), q, n).color(0xc8c0a0).pbr(0.3, 0.9).lod(1));
      }
    }
    for (let i = 0; i < 7; i++) { const x = (rnd() - 0.5) * 0.8, z = (rnd() - 0.5) * 1.0; p.push(S.ellipsoid(0.08 + rnd() * 0.06, 0.03, 0.07 + rnd() * 0.06).at(x, top(x, z) + 0.005, z).color(moss).bump(0.01, 46, 'fur').tint(0.3, 30).pbr(0.95).paint(0.02, 0.006)); }
    // the samara painted on the shell's brow
    for (const sx of [1, -1]) body.hard.push(orient(H.extrude([[0, 0], [0.03, 0.03], [0.14, 0.05], [0.17, 0.0], [0.1, -0.035], [0.02, -0.02]], 0.004, 0.001).rot(-90, 0, 0), [sx * 0.012, top(sx * 0.08, 0.56) + 0.012, 0.56], [0, 1, 0.5], [sx, 0, 0.3]).scale(sx, 1, 1).color(trim).pbr(0.7).lod(2));
  }
  // neck, head, jaw
  const NO = [0, 0.37, 0.56], HO = [0, 0.5, 0.9];
  const neck = N('neck', 'body', NO, { rig: 'neck', detail: 0.5, minRes: 13 });
  neck.prims.push(sk(S.sphere(0.13).at(0, 0.36, 0.56)), sk(S.capsule([0, 0.36, 0.56], [0, 0.5, 0.9], 0.125, 0.095).blend(0.03)).bump(0.01, 14, 'ridges'));
  neck.prims.push(S.ellipsoid(0.08, 0.06, 0.2).rot(-22, 0, 0).at(0, 0.36, 0.76).color(skinL).paint(0.04));
  const head = N('head', 'neck', HO, { rig: 'head', detail: 0.75, minRes: 18 });
  {
    const p = head.prims;
    p.push(sk(S.ellipsoid(0.105, 0.085, 0.13).at(0, 0.525, 0.98)), sk(S.ellipsoid(0.085, 0.06, 0.08).at(0, 0.525, 1.08).blend(0.04)));
    p.push(S.capsule([0, 0.515, 1.13], [0, 0.48, 1.165], 0.035, 0.012).color(horn).pbr(0.4).blend(0.012));
    p.push(S.box(0.3, 0.014, 0.2, 0.004).at(0, 0.49, 1.07).cut(0.004));
    for (const sx of [1, -1]) {
      p.push(sk(S.ellipsoid(0.035, 0.03, 0.045).at(sx * 0.07, 0.575, 1.0).blend(0.02), skinD));
      head.hard.push(eyeAt([sx * 0.082, 0.558, 1.02], [sx, 0.1, 0.5], 0.022, { iris: 0x8a6a20, rim: 0x2a1c08, white: 0x1a140c, pupilR: 0.36 }));
      p.push(S.sphere(0.006).at(sx * 0.02, 0.55, 1.15).color(0x18140c).cut(0.003));
      p.push(S.ellipsoid(0.03, 0.035, 0.05).at(sx * 0.09, 0.51, 0.94).color(skinL).paint(0.012));
    }
  }
  const jaw = N('jaw', 'head', [0, 0.49, 0.94], { rig: 'jaw', detail: 0.75, minRes: 18 });
  jaw.prims.push(sk(S.ellipsoid(0.085, 0.035, 0.11).at(0, 0.468, 1.02), skinL), S.capsule([0, 0.468, 1.1], [0, 0.48, 1.14], 0.03, 0.014).color(horn).pbr(0.4).blend(0.01));
  // tail
  const tail = N('tail', 'body', [0, 0.32, -0.64], { rig: 'tail', detail: 0.5 });
  tail.prims.push(sk(S.capsule([0, 0.32, -0.62], [0, 0.2, -0.84], 0.06, 0.015)));
  // legs: short pillars with horn claws
  const legs = [['FL', 1, 0.38], ['FR', -1, 0.38], ['BL', 1, -0.42], ['BR', -1, -0.42]];
  for (const [nm, sx, z] of legs) {
    const J = [sx * 0.36, 0.3, z], K = [sx * 0.5, 0.19, z + (z > 0 ? 0.07 : -0.05)], F = [sx * 0.5, 0, K[2] + 0.02];
    const up = N(`leg${nm}`, 'body', J, { rig: 'legs', detail: 0.36, minRes: 12 });
    up.prims.push(sk(S.sphere(0.13).at(...J)), sk(S.capsule(J, K, 0.125, 0.105).blend(0.03)).bump(0.01, 13, 'ridges'), sk(S.sphere(0.108).at(...K).blend(0.02)));
    const lo = N(`shin${nm}`, `leg${nm}`, K, { rig: 'shins', detail: 0.38, minRes: 12 });
    lo.prims.push(sk(S.sphere(0.106).at(...K)), sk(S.capsule(K, [F[0], 0.07, F[2]], 0.1, 0.105).blend(0.02)), sk(S.cyl(0.112, 0.07, 0.01).at(F[0], 0.04, F[2]).blend(0.03), skinD));
    for (let i = 0; i < 6; i++) lo.prims.push(S.ellipsoid(0.03, 0.022, 0.012).at(F[0] + sx * 0.06 + (rnd() - 0.5) * 0.1, 0.08 + rnd() * 0.12, F[2] + 0.085 + (rnd() - 0.5) * 0.02).color(skinD).pbr(0.6).blend(0.006));
    for (let i = 0; i < 4; i++) { const a = (i - 1.5) * 0.5 + sx * 0.25; lo.hard.push(spike([F[0] + Math.sin(a) * 0.1, 0.03, F[2] + Math.cos(a) * 0.1], [Math.sin(a), -0.15, Math.cos(a)], 0.06, 0.02, horn, [0, -1, 0], 0.3).lod(2)); }
  }
  // the howdah: a plank deck on brackets, a wicker rail, posts
  const DY = 0.83, HO2 = [0, 0.78, -0.06];
  const how = N('howdah', 'body', HO2, { rig: 'howdah' });
  const h = how.hard, X0 = 0.42, Z0 = -0.56, Z1 = 0.4;
  for (let i = 0; i < 8; i++) h.push(plank([-X0 + (i + 0.5) * 0.105, DY, Z0], [-X0 + (i + 0.5) * 0.105, DY, Z1], 0.1, 0.03, i % 2 ? wood : woodL, [1, 0, 0]).lod(2));
  h.push(box(X0 * 2, 0.03, Z1 - Z0).at(0, DY, (Z0 + Z1) / 2).color(wood).pbr(0.9).from(3));
  for (const z of [Z0 + 0.06, -0.08, Z1 - 0.06]) { h.push(plank([-X0 - 0.03, DY - 0.04, z], [X0 + 0.03, DY - 0.04, z], 0.06, 0.05, woodD, [0, 1, 0])); for (const sx of [1, -1]) h.push(bar([sx * X0, DY - 0.05, z], [sx * 0.3, top(sx * 0.3, z) - 0.02, z], 0.022, woodD, 6).lod(2)); }
  h.push(box(0.5, DY - 0.62, 0.7).at(0, (DY + 0.6) / 2 - 0.02, -0.08).color(woodD).pbr(0.9));
  const RH = 0.2, corners = [[-X0, Z0], [X0, Z0], [X0, Z1], [-X0, Z1]];
  for (let i = 0; i < 4; i++) {
    const a = [corners[i][0], DY + 0.015, corners[i][1]], b = [corners[(i + 1) % 4][0], DY + 0.015, corners[(i + 1) % 4][1]], mid = lerp3(a, b, 0.5), face = norm3([mid[0], 0, mid[2] - (Z0 + Z1) / 2]);
    if (i === 2 && !mortar) {       // the front rail opens for the driver's hatch: two short panels
      h.push(wickerPanel(a, lerp3(a, b, 0.32), RH, face), wickerPanel(lerp3(a, b, 0.68), b, RH, face));
    } else h.push(wickerPanel(a, b, mortar && i !== 0 ? RH * 0.6 : RH, face));
    h.push(bar(add3(a, [0, RH + 0.01, 0]), add3(b, [0, RH + 0.01, 0]), 0.014, woodD, 6).lod(2));
    const tall = !mortar || i < 2, ph = tall ? (mortar ? 0.46 : 0.72) : RH + 0.03;
    h.push(plank([a[0], DY, a[2]], [a[0], DY + ph, a[2]], 0.04, 0.04, woodD, [0, 0, 1]));
    if (tall) h.push(...lantern([a[0] * 1.08, DY + ph - 0.1, a[2] + (a[2] < 0 ? -0.04 : 0.04)], trim), bar([a[0], DY + ph - 0.03, a[2]], [a[0] * 1.08, DY + ph - 0.03, a[2] + (a[2] < 0 ? -0.04 : 0.04)], 0.006, IRON, 4, 0.5, 0.7).lod(1));
  }
  // rope ladders down both flanks
  for (const sx of [1, -1]) {
    const ta = [sx * (X0 + 0.02), DY, -0.02], ba = [sx * 0.6, 0.2, -0.02];
    for (const dz of [-0.07, 0.07]) h.push(rope([add3(ta, [0, 0, dz]), add3(lerp3(ta, ba, 0.45), [sx * 0.06, 0, dz]), add3(ba, [0, 0, dz])], 0.007, ROPE, 2));
    for (let i = 1; i < 6; i++) { const q = lerp3(ta, ba, i / 6); q[0] += sx * 0.06 * Math.sin(i / 6 * Math.PI) * 0.9; h.push(bar(add3(q, [0, 0, -0.08]), add3(q, [0, 0, 0.08]), 0.008, woodL, 5).lod(2)); }
  }
  // the emblem on the front panel
  if (mortar) for (const sx of [1, -1]) h.push(H.extrude([[0, 0], [0.03, 0.03], [0.14, 0.05], [0.17, 0.0], [0.1, -0.035], [0.02, -0.02]], 0.004, 0.001).scale(sx, 1, 1).at(sx * 0.012, DY + 0.07, Z1 + 0.014).color(trim).pbr(0.7).lod(2));
  const nodeList = N.nodes;
  let crew;
  if (!mortar) {
    // red awning with a scalloped hem and a brass finial
    const AY = DY + 0.72;
    h.push(H.lathe([[0.74, -0.03], [0.7, 0.0], [0.4, 0.14], [0.12, 0.26], [0.03, 0.3], [0.001, 0.3]], 4).rot(0, 45, 0).scale(0.88, 1, 1.0).at(0, AY, (Z0 + Z1) / 2).color(cloth).pbr(0.9)
      .shade((x, y, z) => (Math.abs(Math.abs(x) - Math.abs(z)) < 0.03 ? tone(cloth, 0, 0, -0.1) : Math.sin((Math.abs(x) + Math.abs(z)) * 60) > 0.9 ? trim : null)));
    for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) {
      const a = corners[i], b = corners[(i + 1) % 4], q = lerp3([a[0] * 1.09, AY - 0.03, (a[1] - (Z0 + Z1) / 2) * 1.09 + (Z0 + Z1) / 2], [b[0] * 1.09, AY - 0.03, (b[1] - (Z0 + Z1) / 2) * 1.09 + (Z0 + Z1) / 2], (j + 0.5) / 5);
      h.push(orient(H.cone(0.06, 0.07, 3).rot(180, 0, 0).at(0, -0.035, 0).scale(1, 1, 0.12), q, [0, 1, 0], [q[0], 0, q[2] - (Z0 + Z1) / 2]).color(j % 2 ? trim : cloth).pbr(0.9).lod(1));
    }
    h.push(H.sphere(0.03, 8).at(0, AY + 0.31, (Z0 + Z1) / 2).color(trim).pbr(0.3, 1), H.cone(0.014, 0.08, 6).at(0, AY + 0.37, (Z0 + Z1) / 2).color(trim).pbr(0.3, 1).lod(2));
    h.push(H.cyl(0.05, 0.05, 0.2, 8).at(-0.3, DY + 0.11, -0.44).color(woodL).pbr(0.9).lod(2));
    for (let i = 0; i < 5; i++) h.push(bar([-0.3 + (rnd() - 0.5) * 0.05, DY + 0.1, -0.44 + (rnd() - 0.5) * 0.05], [-0.3 + (rnd() - 0.5) * 0.1, DY + 0.38, -0.44 + (rnd() - 0.5) * 0.1], 0.004, 0x8a7450, 4).lod(1));
    crew = [['a', [0.27, DY + 0.016, 0.22], 26, 'longbow'], ['b', [-0.27, DY + 0.016, 0.22], -26, 'longbow'], ['c', [0.28, DY + 0.016, -0.3], 62, 'longbow'], ['d', [-0.28, DY + 0.016, -0.3], -62, 'longbow'], ['e', [0, 0.705, 0.5], 0, 'none']];
  } else {
    // the seed-mortar: a squat brass-bound barrel on a turntable, cases of spiked seed stacked behind
    h.push(H.cyl(0.3, 0.32, 0.03, 16).at(0, DY + 0.03, 0.02).color(woodD).pbr(0.9), H.torus(0.3, 0.012, 16, 5).rot(90, 0, 0).at(0, DY + 0.045, 0.02).color(trim).pbr(0.3, 1).lod(2));
    const TO2 = [0, DY + 0.16, 0.0], tur = N('turret', 'howdah', TO2, { rig: 'turret' });
    const brl = (q) => q.rot(38, 0, 0).at(TO2[0], TO2[1] + 0.02, TO2[2] + 0.02);
    tur.hard.push(brl(H.lathe([[0.001, -0.06], [0.1, -0.06], [0.125, -0.02], [0.13, 0.06], [0.12, 0.2], [0.125, 0.3], [0.14, 0.33], [0.14, 0.36], [0.1, 0.36], [0.1, 0.02], [0.001, 0.0]], 16).color(0x4a4238).pbr(0.5, 0.6)));
    for (const y of [0.0, 0.13, 0.26, 0.345]) tur.hard.push(brl(H.torus(y > 0.3 ? 0.14 : 0.128, 0.013, 16, 6).rot(90, 0, 0).at(0, y, 0).color(trim).pbr(0.3, 1)).lod(y === 0.13 ? 2 : 3));
    for (const sx of [1, -1]) tur.hard.push(H.extrude([[-0.14, -0.14], [0.16, -0.14], [0.1, 0.02], [0.0, 0.07], [-0.08, 0.02]], 0.035, 0.004).rot(0, 90, 0).at(sx * 0.15, TO2[1], 0.0).color(wood).pbr(0.85), H.cyl(0.03, 0.03, 0.05, 8).rot(0, 0, 90).at(sx * 0.15, TO2[1] + 0.02, 0.02).color(trim).pbr(0.3, 1).lod(2));
    tur.hard.push(...seedCase(add3(TO2, [0, 0.02 + Math.cos(38 * DEG) * 0.33, 0.02 + Math.sin(38 * DEG) * 0.33]), 0.085).map((q) => q.lod(2)));
    const fl = N('flash', 'turret', add3(TO2, [0, 0.02 + Math.cos(38 * DEG) * 0.4, 0.02 + Math.sin(38 * DEG) * 0.4]), { rig: 'flash' });
    fl.hard.push(...fireGout(0.5, 0.2).map((q) => q.rot(-52, 0, 0).at(...fl.o)));
    for (let i = 0; i < 5; i++) h.push(...seedCase([-0.24 + (i % 3) * 0.2 + (i > 2 ? 0.1 : 0), DY + 0.09 + (i > 2 ? 0.13 : 0), -0.44], 0.075, i % 2 ? 0x6a8a3a : 0x8a7a3a).map((q) => (q.maxLod === 1 ? q : q.lod(3))));
    h.push(box(0.72, 0.05, 0.22).at(0, DY + 0.03, -0.44).color(woodL).pbr(0.9).lod(2));
    crew = [['a', [0.3, DY + 0.016, 0.1], -70, 'none'], ['b', [-0.3, DY + 0.016, -0.12], 60, 'none']];
  }
  const nodes = finish(nodeList), extra = {};
  for (const [tag, at, yaw, weapon] of crew) {
    const driver = tag === 'e';
    const C = makeCrew(def, tag, { species: 'human', outfit: driver || mortar ? 'peasant' : 'ranger', weapon, hair: 'bald', skin: col(o.crewSkin, 0xe8b890), cloth: driver ? 0x2a6a4a : mortar ? 0x2a6a4a : cloth, ...(driver ? { pose: 'riding' } : {}), style: 'ranged' }, 0.55);
    Object.assign(extra, seatCrew(nodes, C, driver ? 'body' : 'howdah', driver ? BO : HO2, at, { det: driver ? 0.42 : 0.34, yaw, trim: 1 }));
    const R = C.P.headR * 0.55, hd = nodes.find((n) => n.name === `${tag}_head`), hr = nodes.find((n) => n.name === `${tag}_handR`);
    hd.hard.push(...gnomeCap(R, driver || mortar ? cloth : [cloth, tone(cloth, 0.03, 0, -0.06), tone(cloth, -0.02, 0, 0.05), cloth][tag.charCodeAt(0) % 4], trim, mortar));
    if (driver) hr.hard.push(bar([0, -0.02, 0.0], [0, 0.1, 0.62], 0.006, 0xc8b070, 5).lod(2), bar([0, -0.05, -0.04], [0, -0.02, 0.0], 0.008, 0x6a4a2a, 5).lod(1));
    if (mortar && tag === 'b') hr.hard.push(...seedCase([0, -0.05, 0.03], 0.05).map((q) => q.lod(2)));
  }
  return { ...extra, kind: 'yf.tortoise', attack: 'bite', fit: mortar ? 'mortar' : 'bows', nodes };
}

function tortoiseAnim(rig, inner, c, base) {
  const { R, P, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk, dead = c.dead > 0, mortar = rig.fit === 'mortar';
  const k = c.moving && !dead ? 1 : 0, gait = t * 3.4 + ph, idle = Math.sin(t * 1.1 + ph), e = dead ? smooth(c.dead * 1.3) : 0;
  const L = rig.legs || [], Sh = rig.shins || [];
  for (let i = 0; i < L.length; i++) {
    const sg = i === 0 || i === 3 ? 1 : -1, sd = sgn(L[i], i % 2), sw = Math.sin(gait) * sg, lift = Math.max(0, Math.cos(gait) * sg);
    R(L[i], -sw * 0.3 * k - 0.5 * e * (i < 2 ? 1 : -1), 0, sd * (lift * 0.1 * k - 1.0 * e));
    R(Sh[i], k * lift * (i < 2 ? -0.3 : 0.35) + k * sw * 0.08, 0, sd * -0.5 * e);
  }
  const roll = Math.sin(gait) * 0.035 * k;
  R(rig.body, Math.sin(gait * 2) * 0.012 * k, Math.sin(gait) * 0.03 * k, roll);
  let bite = 0;
  if (a >= 0 && !dead && !mortar) bite = keys(a, [[0, 0], [0.35, 0.35], [0.6, 0.35], [1, 0]]) * 0.4;
  R(rig.neck, -0.08 * idle * (1 - k) + 0.05 * Math.sin(gait * 2) * k - bite * 0.3 + 0.5 * e, Math.sin(t * 0.45 + ph * 2) * 0.22 * (1 - k) * (1 - e) - Math.sin(gait) * 0.06 * k, 0);
  R(rig.head, 0.1 * idle * (1 - k) + bite * 0.2 - 0.4 * e, Math.sin(t * 0.45 + ph * 2 - 0.6) * 0.15 * (1 - k) * (1 - e));
  R(rig.jaw, Math.max(0, Math.sin(t * 0.8 + ph) - 0.86) * 2.2 + bite * 0.7);
  if (rig.neck) { const z = 1 - 0.62 * e; rig.neck.scale.set(1, 1, z); }
  (rig.tail || []).forEach((q) => R(q, 0, Math.sin(t * 1.6 + ph) * 0.25, 0));
  R(one(rig.howdah), 0, 0, -roll * 0.6 + 0.1 * e);
  // the crew
  if (mortar) {
    const rec = a >= 0 && !dead ? keys(a, [[0, 0], [0.42, 0], [0.5, 1], [0.8, 0.2], [1, 0]]) : 0, fire = a >= 0 && !dead ? keys(a, [[0, 0], [0.42, 0], [0.48, 1], [0.62, 0.5], [0.72, 0], [1, 0]]) : 0;
    const tu = one(rig.turret), fl = one(rig.flash);
    if (tu) { P(tu, 0, -0.03 * rec, -0.05 * rec); R(tu, 0.06 * rec, Math.sin(t * 0.3 + ph) * 0.2 * (a >= 0 || dead ? 0 : 1), 0); }
    if (fl) { fl.visible = fire > 0.02; fl.scale.setScalar(Math.max(0.01, fire)); }
    // one loader rams the charge home before the shot, the other covers his ears after it
    const sa = poseCrew(rig, 'a', c, base, -1, { phase: 0.9 }), sb = poseCrew(rig, 'b', c, base, -1, { phase: 2.3 });
    if (!dead && sa.arms && sb.arms) {
      const load = a >= 0 ? keys(a, [[0, 0], [0.15, 1], [0.34, 1], [0.44, 0], [1, 0]]) : 0, duck = a >= 0 ? keys(a, [[0, 0], [0.4, 0], [0.5, 1], [0.8, 1], [1, 0]]) : 0;
      R(sa.arms[1], -1.6 * load - 2.6 * duck, 0, 0.5 * duck); R(sa.forearms[1], -0.3 - 0.6 * load - 1.6 * duck); R(sa.arms[0], -1.4 * load - 2.6 * duck, 0, -0.5 * duck); R(sa.forearms[0], -0.3 - 0.5 * load - 1.6 * duck);
      sa.torso.rotation.x += 0.3 * load + 0.25 * duck;
      R(sb.arms[1], -1.0 - 0.5 * load, 0, -0.2); R(sb.forearms[1], -1.1 + 0.6 * load); R(sb.arms[0], -0.9 - 0.5 * load, 0, 0.3); R(sb.forearms[0], -1.2 + 0.6 * load);
      sb.torso.rotation.x += 0.2 * duck;
    }
  } else {
    ['a', 'b', 'c', 'd'].forEach((tag, j) => poseCrew(rig, tag, c, base, a, { phase: j * 1.3 }));
    const dr = poseCrew(rig, 'e', c, base, -1, { phase: 0.5, slump: 0.4 });
    if (dr.arms && !dead) {
      const tap = k ? Math.max(0, Math.sin(gait * 0.5)) : 0.5 + 0.5 * Math.sin(t * 0.8 + ph);
      R(dr.arms[1], -0.9 - 0.25 * tap, 0, -0.1); R(dr.forearms[1], -0.5 - 0.3 * tap);
      R(dr.arms[0], -0.5, 0, 0.2); R(dr.forearms[0], -0.9);
      dr.torso.rotation.x += 0.12;
    }
  }
  inner.rotation.x = 0; inner.rotation.z = dead ? 0.1 * e : 0;
  inner.position.z = bite * 0.12 * s;
  inner.position.y = (k * Math.abs(Math.sin(gait)) * 0.012 - 0.17 * e - Math.max(0, c.dead - 1.0) * 0.4) * s;
}

const ALL = { stormRoc, zenithExemplar, magmaSalamander, obsidianColossus, seedGlider, whirligig, warTortoise };
const guard = (fn) => (def, o) => fn(def || {}, o && typeof o === 'object' ? o : {});
export const bodies = Object.fromEntries(Object.entries(ALL).map(([k, f]) => [k, guard(f)]));
export const animators = { 'yf.roc': rocAnim, 'yf.exemplar': exemplarAnim, 'yf.salamander': salamanderAnim, 'yf.colossus': colossusAnim, 'yf.glider': gliderAnim, 'yf.whirligig': whirligigAnim, 'yf.tortoise': tortoiseAnim };
