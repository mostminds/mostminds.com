// Plague engines of Morbus: the walking war-engines, the great swamp-wyrm and the living shrine.
//
//   bodies.mireCrab(def, o)     towering six-legged biomechanical crab-daemon: a rusted, vine-clogged iron chassis,   'plague.crab'
//                               a bloated daemon torso fused into it (honeycomb lesions, red boils, guts spilling from
//                               a split belly), a pestilence cannon arm (+X), a crushing iron claw (-X), mites riding.
//                                                                     o: color | metal (iron), rust, skin | flesh, glow (bile), vine
//   bodies.fenWyrm(def, o)      colossal wingless swamp-dragon: bloated toad maw with jaw tusks, bone dorsal scutes, a   'plague.wyrm'
//                               clubbed tail, warty mottled hide with lesions and boil clusters, mites riding; breathes
//                               acid gas.                             o: skin, belly, scute (dorsal plates), glow (gas)
//   bodies.bileThrower(def, o)  worm-eaten timber catapult bound in rusted chains, a dripping ball of filth in the   'plague.catapult'
//                               bucket, a pot of bile slung from the rail, two mites aboard, worked by two fever-thralls.
//                                                                     o: wood, iron (chains / bands), glow (filth),
//                               skin (crew), cloth (crew rags), crew (0 = no crew; default 2)
//   bodies.gnarlShrine(def, o)  a towering daemon tree that stalks on two root-and-bone stilts: a bloated trunk-head    'plague.shrine'
//                               with a drooping elephant-trunk snout, a crescent maw ringed with tusks, a great horn
//                               crest, honeycomb lesions and red boils; one long branch-claw arm (+X) with hooked
//                               talons and a withered twig-arm (-X); boughs on its back hung with plague bells and
//                               pulsing fungal fruit; mites clambering about its feet.
//                                                                     o: bark, skin (the bloated head), moss, fruit, glow
//                                                                        (eyes / fruit / sap), bell, claw (talons), mite
//
// Every builder honours o.scale through rigkit.assemble and ignores what it does not know. Each is sized so that scale 1
// is its intended size in the field (GROW below): crab ~2.25 tall and ~3.6 across the legs; wyrm ~1.5 tall, ~4.3 long;
// catapult ~1.5 tall and ~2.3 long with man-sized crew (keep it at scale 1); shrine ~3.1 tall to the horn tip.
// Triangle budgets at level 0 (high preset): crab ~72k, wyrm ~79k (size 3, cap 80k); shrine ~60k (size 2, cap 60k);
// catapult ~35k (cap 40k). Detail falls off steeply: level 1 is under half, level 2 under a sixth.
//
// Rig keys beyond the stock ones (all lists unless stock singles):
//   crab:      body (chassis), torso, head, jaw, arms[2] / forearms[2] ([cannon +X, claw -X]), legs[6] / shins[6]
//              ([+X front, mid, back, -X front, mid, back]), gun (recoiling barrel), gas (muzzle puffs), pincer (the claw's
//              upper jaw), smoke (exhaust puffs), stacks (exhaust pipes, shed on death), mites (riders, thrown on death)
//   wyrm:      torso, neck, head, jaw, legs[4] / shins[4] (FL FR BL BR), tail[] (the club is the last), throat (gular
//              sac that swells), breath (gas puffs that pour from the maw on attack), tongue, mites
//   catapult:  body (frame), beam (throwing arm), shot (the filth ball in the bucket), wheels[4], crank, drips,
//              crew (one per thrall, its hips), crewTorso, crewHead, crewArms (2 per thrall), crewFore (2 per thrall),
//              crewLegs (2 per thrall), mites
//   shrine:    body (the root-knot pelvis the stilts hang from), legs[2] / shins[2] (stilts [+X, -X]; the shin carries the
//              root-toes), torso (the bloated trunk-head, on the pelvis), jaw (the face hanging in the maw), trunk[5]
//              (the snout, root to tip), arms[2] / forearms[2] ([claw arm +X, withered arm -X]), hands[1] (the talon
//              cluster), boughs, bells (each hangs from its chain top), fruit (pulsing), mites (on the feet, the arm and
//              the ground; they scatter on death), flies
//
// Authoring convention (the same one titans.js and chaosbeasts.js use): a model is laid out in ONE space, its rest pose
// (Y up, facing +Z, feet on y = 0, an adult man stands 1.0 tall). Every node records the point it pivots about (`o`);
// finish() moves each node's pieces into the node's own space. Nodes given `pos` / `rot` are authored in their own frame
// (the catapult crew, each turned to face its work).
// Detail tiers: L0 / L1 pieces (rivets, leaves, small fungus) show on the closest levels; N() pieces on every level but the
// last; Fr() pieces are the plain stand-ins that make up the last level and the merged far mesh.
import * as THREE from 'three';
import { S, H, rgb, noise3, cells3, distanceField } from '../sculpt.js';

const DEG = Math.PI / 180;
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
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
const mixRgb = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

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
const mix = (a, b, t) => _c.set(a).lerp(_c2.set(b), t).getHex();

// the Morbus palette
const RUST = 0x6e4024, RUST_D = 0x3e2616, RUST_L = 0x9a5a2a, IRON = 0x34302c, VERD = 0x5e7a5a, BRONZE = 0x7a6634;
const SKIN = 0x7e8c4c, BOIL = 0xd8c048, BOIL_R = 0x8a3a2a, PUS = 0xe8dc80, BONE = 0xd8cdb0, BONE_D = 0x9a8c6c;
const MOSS = 0x4a5a26, VINE = 0x34421e, LEAF = 0x5a6a2a, BILE = 0x9ac83a, MUD = 0x3e3220, GUM = 0x5a2a2a, TOOTH = 0xd8cc9a;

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
/** tapered sculpt capsule from a to b */
const bone = (a, b, ra, rb = ra) => S.capsule(a, b, ra, rb);
const geoCache = new Map();
function cached(key, make) { if (!geoCache.has(key)) geoCache.set(key, make()); return geoCache.get(key); }

// ---------- cheap hard pieces ----------
const box = (w, h, d) => H.geo(cached('box', () => new THREE.BoxGeometry(1, 1, 1))).scale(w, h, d);
const stud = (r) => H.geo(cached('stud', () => new THREE.SphereGeometry(1, 6, 4))).scale(r);
const ball = (r, seg = 10) => H.geo(cached(`ball${seg}`, () => new THREE.SphereGeometry(1, seg, Math.max(4, Math.round(seg * 0.6))))).scale(r);
/** cylinder from a to b (radius r at a, r2 at b) */
const rod = (a, b, r, seg = 8, r2 = r) => { const L = len3(sub3(b, a)); return orient(H.cyl(r2, r, L, seg).at(0, L / 2, 0), a, sub3(b, a)); };
/** square timber from a to b */
const bar = (a, b, w, d = w, zHint) => { const L = len3(sub3(b, a)); return orient(box(w, L, d).at(0, L / 2, 0), a, sub3(b, a), zHint); };
/** cone from a toward dir */
const spikeAt = (a, dir, len, r, seg = 5) => orient(H.cone(r, len, seg).at(0, len / 2, 0), a, dir);
// tiers
const L0 = (x) => flat(x).map((p) => p.lod(0));
const L1 = (x) => flat(x).map((p) => p.lod(1));
const Nr = (x) => flat(x).map((p) => p.near());
const Fr = (x) => flat(x).map((p) => p.far());
/** the same shape twice: fine for the near levels, coarse for the far one. make(hi) -> piece(s) */
const NF = (make) => [...Nr(make(true)), ...Fr(make(false))];
/** rusted iron: blotches of orange rust over dark iron */
const rusty = (base = IRON, rust = RUST, f = 16, amt = 0.55) => { const a = rgb(base), b = rgb(rust), c = rgb(RUST_L); return (x, y, z) => { const n = noise3(x * f + 3, y * f, z * f + 7); return n > 1 - amt * 0.6 ? mixRgb(b, c, clamp((n - 0.8) * 4)) : mixRgb(a, b, clamp(n * 1.6 - 0.3) * Math.min(1, amt * 1.5)); }; };
/** worm-eaten timber: grain along the piece's own Y, pocked with dark bore-holes */
const wormwood = (hex, seed = 0) => {
  const a = rgb(tone(hex, 0, 0, -0.08)), b = rgb(tone(hex, 0, 0, 0.05)), hole = [0.03, 0.025, 0.02], rot = rgb(mix(hex, MOSS, 0.5));
  return (x, y, z) => {
    if (noise3(x * 160 + seed, y * 160, z * 160) > 0.8) return hole;
    const g = clamp(0.2 + noise3(x * 50 + seed, y * 6, z * 50) * 1.1);
    const m = noise3(x * 9 + seed, y * 9, z * 9);
    return m > 0.66 ? mixRgb(mixRgb(a, b, g), rot, clamp((m - 0.66) * 4)) : mixRgb(a, b, g);
  };
};
const ironP = (p, c = IRON) => p.color(c).pbr(0.6, 0.7).shade(rusty(c));
/** iron with only a little rust (limbs, frames) */
const ironDark = (p, c = IRON) => p.color(c).pbr(0.52, 0.75).shade(rusty(c, RUST, 12, 0.25));
const woodP = (p, c, seed = 0) => p.color(c).pbr(0.88, 0).shade(wormwood(c, seed));

// the size each model is laid out at is multiplied by this at the end, so scale 1 is the intended size in the field
const GROW = { crab: 1.5, wyrm: 1.5, shrine: 1 };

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
    for (const k of ['rig', 'rot', 'detail', 'minRes']) if (n[k] !== undefined) out[k] = n[k];
    return out;
  });
}
/** enlarge one authored node about the origin (keepPos: leave an explicit pos alone) */
function scaleNode(n, k, keepPos = false) {
  n.o = mul3(n.o, k); if (n.pos && !keepPos) n.pos = mul3(n.pos, k);
  for (const p of flat(n.prims)) p.scale(k);
  for (const h of flat(n.hard)) h.scale(k);
  n.detail = (n.detail ?? 1) / k;
}
/** a collector: N(name, parent, pivot, extra) adds and returns a node */
function rigOf() {
  const nodes = [];
  const N = (name, parent, o, extra) => { const n = node(name, parent, o, extra); nodes.push(n); return n; };
  N.nodes = nodes;
  return N;
}

// ---------- shared pieces ----------
/** claw / talon geometry: a cone along +Y hooking toward +Z */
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
const claw = (len, r, color, hook = 0.3, flatX = 1) => H.geo(clawGeo(hook, Math.max(0.05, Math.round((r / len) * 20) / 20), flatX)).scale(len).color(color).pbr(0.35, 0);
const spike = (base, dir, len, r, color, toward = [0, 0, 1], hook = 0.3, flatX = 1) => orient(claw(len, r, color, hook, flatX), base, dir, toward);
/** eyeball looking along +Z */
function eyeball(r, look = {}) {
  const iris = rgb(look.iris ?? 0xd8c040), rim = rgb(look.rim ?? 0x5a4a08), pupil = rgb(look.pupil ?? 0x080606), white = rgb(look.white ?? 0xc8c098);
  const vein = rgb(0x9a3a2a);
  const h = H.sphere(1, 16).shade((x, y, z) => {
    const d = Math.hypot(x, y);
    if (z > 0.2) {
      if (look.slit ? Math.abs(x) < 0.09 * (1.15 - Math.abs(y) * 0.9) && Math.abs(y) < 0.5 : d < (look.pupilR ?? 0.24)) return pupil;
      if (d < 0.6) return mixRgb(iris, rim, clamp((d - 0.24) / 0.36));
    }
    return noise3(x * 9, y * 9, z * 9) > 0.62 ? mixRgb(white, vein, 0.6) : white;   // rheumy, bloodshot
  }).color(look.white ?? 0xc8c098).pbr(0.1, 0).scale(r);
  if (look.glow) h.glow(look.glow);
  return h;
}
const eyeAt = (p, dir, r, look) => orient(eyeball(r, look).rot(-90, 0, 0), p, dir);
/** a leaf (or weed frond) from p along dir: a small bent double-sided sheet */
function leaf(p, dir, len, w, c0, c1, up = [0, 1, 0]) {
  const g = cached(`leaf`, () => {
    const s = new THREE.PlaneGeometry(1, 1, 2, 3), q = s.attributes.position;
    for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i) + 0.5; q.setXYZ(i, x * Math.sin(Math.PI * clamp(y)) ** 0.7, y, x * x * 0.6 - y * y * 0.25); }
    s.computeVertexNormals();
    return s;
  });
  const a = rgb(c0), b = rgb(c1);
  return orient(H.geo(g).scale(w, len, w).shade((x, y) => mixRgb(a, b, clamp(y / len))).color(c0).pbr(0.75, 0), p, dir, up);
}
/** a toadstool from p growing along dir */
function shroom(p, dir, h, cr, capC, stalk = 0xd8d0b0, spot = null) {
  return [
    orient(H.cyl(cr * 0.28, cr * 0.38, h, 6).at(0, h / 2, 0).color(stalk).pbr(0.8), p, dir),
    orient(H.lathe([[0.001, h + cr * 0.55], [cr * 0.5, h + cr * 0.5], [cr * 0.9, h + cr * 0.2], [cr, h - cr * 0.05], [cr * 0.3, h], [0.001, h]], 9).color(capC).pbr(0.55)
      .shade(spot ? (x, y, z) => (noise3(x * 140, y * 140, z * 140) > 0.66 ? spot : null) : null), p, dir),
  ];
}
/** bracket fungus: a half disc stuck to a surface at p, facing out along n */
function bracket(p, n, r, c) {
  return orient(H.cyl(r, r * 0.8, r * 0.35, 9, false).scale(1, 1, 0.6).at(0, 0, r * 0.35).color(c).pbr(0.7).shade((x, y, z) => (y > 0 ? tone(c, 0, 0, 0.08) : tone(c, 0, 0, -0.1))), p, [0, 1, 0], n);
}
/** a chain of links from a to b */
function chain(a, b, r = 0.02, color = 0x4a3020, lod = 1) {
  const L = len3(sub3(b, a)), n = Math.max(2, Math.round(L / (r * 2.4))), out = [];
  for (let i = 0; i < n; i++) {
    const c = lerp3(a, b, (i + 0.5) / n);
    out.push(orient(H.torus(r, r * 0.3, 7, 4).scale(0.75, 1.25, 1).rot(0, i % 2 ? 90 : 0, 0), c, sub3(b, a)).color(i % 3 ? color : RUST_L).pbr(0.6, 0.6).lod(lod));
  }
  return out;
}
/** a hanging bell (mouth down), its top at p */
function bellPiece(p, r, color) {
  return [
    H.lathe([[0.001, r * 1.25], [r * 0.35, r * 1.2], [r * 0.6, r * 0.9], [r * 0.7, r * 0.3], [r, -r * 0.05], [r * 0.92, -r * 0.1], [r * 0.6, r * 0.25], [r * 0.5, r * 0.85], [0.001, r * 1.05]], 12)
      .at(p[0], p[1] - r * 1.25, p[2]).color(color).pbr(0.6, 0.6).shade((x, y, z) => { const n = noise3(x * 70, y * 70, z * 70); return n > 0.62 ? 0x6a8a6a : n < 0.3 ? RUST_D : null; }),
    H.torus(r * 0.2, r * 0.06, 8, 5).at(p[0], p[1], p[2]).color(RUST).pbr(0.5, 0.7).lod(1),
    H.sphere(r * 0.24, 8).at(p[0], p[1] - r * 1.3, p[2]).color(0x3a2a1a).pbr(0.6, 0.5).lod(1),
  ];
}
/** a weeping boil at q on a surface with normal n: angry rim (prim), glossy dome (prim), a bead of pus (hard) */
function boil(q, n, r, prims, hard) {
  prims.push(S.sphere(r * 1.5).at(...q).color(BOIL_R).paint(r * 0.5));
  prims.push(S.sphere(r).at(...add3(q, mul3(n, r * 0.35))).color(BOIL).pbr(0.15).blend(r * 0.4));
  hard.push(H.sphere(r * 0.35, 6).at(...add3(q, mul3(n, r * 1.2))).color(PUS).pbr(0.08).lod(0));
}
/** a drip of slime hanging from p */
const drip = (p, len, r, c) => H.tube([p, add3(p, [0.003, -len * 0.55, 0.002]), add3(p, [0, -len, 0])], [r * 0.8, r * 0.45, r], 6, 5).color(c).pbr(0.08);
/** a lumpy puff of gas or smoke on the origin */
function puff(r, color, glow = 0, seed = 0) {
  const g = cached(`puff${seed}`, () => {
    const geo = new THREE.SphereGeometry(1, 9, 6), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = 0.75 + 0.55 * noise3(p.getX(i) * 1.7 + seed * 3.1, p.getY(i) * 1.7, p.getZ(i) * 1.7 + 5); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); }
    geo.computeVertexNormals();
    return geo;
  });
  const h = H.geo(g).scale(r).color(color).pbr(0.95, 0);
  if (glow) h.glow(glow);
  return h;
}
/** a vine from a through pts, with leaves along it */
function vine(pts, r, rnd, c = VINE, leafC = LEAF, leaves = 4) {
  const out = [H.tube(pts, [r, r * 0.85, r * 0.7, r * 0.4].slice(0, Math.max(2, pts.length)), Math.max(8, pts.length * 5), 5).color(c).pbr(0.8)];
  const cur = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  for (let i = 0; i < leaves; i++) {
    const u = (i + 0.6) / (leaves + 0.4), v = cur.getPoint(u), tg = cur.getTangent(u);
    const d = norm3([tg.x + (rnd() - 0.5) * 1.6, tg.y + 0.4 + rnd() * 0.6, tg.z + (rnd() - 0.5) * 1.6]);
    out.push(leaf([v.x, v.y, v.z], d, r * 4.2, r * 2.6, i % 2 ? leafC : tone(leafC, 0.02, 0, -0.06), tone(leafC, -0.03, 0.05, 0.08)).lod(1));
  }
  return out;
}

/** first point on a sculpt surface met marching in from `from + dir * far` toward `from`; returns { p, n } or null */
function onSurf(df, from, dir, far = 1.6) {
  const d = norm3(dir);
  for (let t = far; t > 0; t -= 0.006) {
    const p = add3(from, mul3(d, t));
    if (df(p[0], p[1], p[2]) < 0) {
      const e = 0.01, n = norm3([df(p[0] + e, p[1], p[2]) - df(p[0] - e, p[1], p[2]), df(p[0], p[1] + e, p[2]) - df(p[0], p[1] - e, p[2]), df(p[0], p[1], p[2] + e) - df(p[0], p[1], p[2] - e)]);
      return { p, n };
    }
  }
  return null;
}
/** honeycomb lesion: a raised pale crust pitted with dark cells, a dome along +Y (hi: dense for the closest level) */
function lesionGeo(hi, seed) {
  return cached(`lesion${hi}:${seed}`, () => {
    const g = new THREE.SphereGeometry(1, hi ? 22 : 10, hi ? 10 : 5, 0, Math.PI * 2, 0, Math.PI * 0.5), q = g.attributes.position;
    for (let i = 0; i < q.count; i++) {
      const x = q.getX(i), y = q.getY(i), z = q.getZ(i), d = cells3(x * 2.7 + seed * 1.7, y * 2.7, z * 2.7 + seed);
      const k = hi && d < 0.3 ? 1 - (0.3 - d) * 1.2 : 1;
      q.setXYZ(i, x, y * k, z);
    }
    g.computeVertexNormals();
    return g;
  });
}
function lesion(q, n, r, seed = 0, hi = true) {
  const pale = rgb(0xc4cc8a), rim = rgb(0x8a9a52), hole = rgb(0x162008), wet = rgb(0x4a6420), edge = rgb(0x6a5a2a);
  return orient(H.geo(lesionGeo(hi, seed % 3)).scale(r, r * 0.3, r).at(0, -r * 0.12, 0).color(0xc4cc8a).pbr(0.3)
    .shade((x, y, z) => {
      const d = cells3(x * 2.7 + (seed % 3) * 1.7, y * 2.7, z * 2.7 + (seed % 3));
      const c = d < 0.24 ? hole : d < 0.32 ? mixRgb(wet, hole, (0.32 - d) / 0.08) : mixRgb(rim, pale, clamp((d - 0.32) * 2.4));
      return y < 0.3 ? mixRgb(edge, c, y / 0.3) : c;                     // an angry raw margin where it meets the skin
    }), q, n);
}
/** a lesion at both tiers: dense for level 0, light for level 1 */
const lesion2 = (q, n, r, seed) => [lesion(q, n, r, seed, true).lod(0), lesion(q, n, r, seed, false).from(1).lod(1)];
/** a cluster of glossy red boils and dark pocks round q on a surface with normal n */
function boilCluster(q, n, r, rnd, count = 4) {
  const side = norm3(len3(cross3(n, [0, 1, 0])) > 0.1 ? cross3(n, [0, 1, 0]) : [1, 0, 0]), up = cross3(side, n), out = [];
  for (let i = 0; i < count; i++) {
    const a = rnd() * Math.PI * 2, rr = r * (i ? 0.7 + rnd() * 0.9 : 0), s = r * (i ? 0.45 + rnd() * 0.35 : 0.8);
    const p = add3(q, add3(mul3(side, Math.cos(a) * rr), mul3(up, Math.sin(a) * rr)));
    out.push(orient(ball(1, 8).scale(s, s * 0.7, s), p, n).color(0xc0402e).pbr(0.12)
      .shade((x, y) => (y > 0.82 ? 0xf08a6a : y < 0.25 ? 0x6a1a12 : null)).lod(1));
  }
  for (let i = 0; i < count + 2; i++) {
    const a = rnd() * Math.PI * 2, rr = r * (1.4 + rnd() * 1.4), s = r * (0.2 + rnd() * 0.2);
    out.push(orient(H.torus(s, s * 0.45, 6, 3).rot(90, 0, 0), add3(q, add3(mul3(side, Math.cos(a) * rr), mul3(up, Math.sin(a) * rr))), n).color(0x2a2a12).pbr(0.6).lod(0));
  }
  return out;
}
/**
 * a mite: a little round grinning imp with one or two horns, built facing +Z and posed at p with yaw / pitch (degrees).
 * Hard pieces for level 0-1 only (too small to matter further out).
 */
function mite(p, yaw, r, skin, seed = 0, pitch = 0) {
  const rnd = rng(seed * 977 + 13), out = [], belly = rgb(tone(skin, -0.02, -0.05, 0.12)), dk = rgb(tone(skin, 0.02, 0, -0.12)), sp = rgb(0x8a3a2a);
  const put = (q, lod = 1) => out.push(q.rot(pitch, yaw, 0).at(p[0], p[1], p[2]).lod(lod));
  put(ball(r, 10).scale(1, 0.92, 0.95).at(0, r * 0.92, 0).color(skin).pbr(0.45)
    .shade((x, y, z) => { if (noise3(x * 30 / r + seed, y * 30 / r, z * 30 / r) > 0.74) return sp; return z > r * 0.3 && y < r * 0.4 ? belly : y > r * 0.6 ? dk : null; }));
  // the grin, teeth, eyes and horns
  put(ball(1, 7).scale(r * 0.55, r * 0.2, r * 0.3).at(0, r * 0.72, r * 0.8).color(0x3a0e0a).pbr(0.3));
  put(H.geo(cached('box', () => new THREE.BoxGeometry(1, 1, 1))).scale(r * 0.7, r * 0.1, r * 0.12).at(0, r * 0.8, r * 0.86).color(0xe0d8b0).pbr(0.4), 0);
  for (const sx of [1, -1]) {
    put(ball(r * 0.2, 6).at(sx * r * 0.32, r * 1.2, r * 0.78).color(0xe8d040).glow(0.35).pbr(0.2));
    put(stud(r * 0.08).at(sx * r * 0.33, r * 1.21, r * 0.97).color(0x100808), 0);
    if (sx > 0 || rnd() > 0.4) put(orient(claw(r * (0.6 + rnd() * 0.3), r * 0.15, BONE_D, 0.5), [sx * r * 0.45, r * 1.55, r * 0.1], [sx * 0.9, 1, 0], [sx, 0, 0]));
    // stubby arms and feet
    put(H.tube([[sx * r * 0.85, r * 0.9, r * 0.2], [sx * r * 1.25, r * 0.7, r * 0.5], [sx * r * 1.2, r * 0.45, r * 0.85]], r * 0.16, 6, 4).color(skin).pbr(0.5), 0);
    put(ball(r * 0.22, 6).scale(1, 0.6, 1.4).at(sx * r * 0.45, r * 0.12, r * 0.45).color(tone(skin, 0, 0, -0.06)).pbr(0.5));
  }
  return out;
}

// ---------- animation helpers ----------
/** put every rigged node back in its rest pose (position, rotation, size, visibility) */
function resetAll(rig, inner) {
  for (const k in rig) {
    const v = rig[k];
    if (Array.isArray(v)) { for (const n of v) restNode(n); } else if (v && v.isObject3D) restNode(v);
  }
  inner.rotation.set(0, 0, 0); inner.position.set(0, 0, 0);
}
function restNode(n) {
  const r = n && n.userData && n.userData.rest;
  if (!r) return;
  n.rotation.set(r[0], r[1], r[2]); n.position.set(r[3], r[4], r[5]);
  if (n.scale.x !== 1 || n.scale.y !== 1 || n.scale.z !== 1) n.scale.set(1, 1, 1);
  n.visible = true;
}
/** puffs rise from their rest point, swell and fade, one after another */
function smokeAnim(list, c, rate = 0.45, rise = 0.5, drift = -0.12, size = 1) {
  if (!list) return;
  for (let i = 0; i < list.length; i++) {
    const n = list[i], r = n.userData.rest;
    if (!r) continue;
    const u = (((c.t * rate + i / list.length + (c.phase || 0) * 0.13) % 1) + 1) % 1;
    n.position.set(r[3] + Math.sin(u * 5 + i * 2.1) * 0.035 * rise, r[4] + u * rise, r[5] + u * drift);
    n.scale.setScalar(Math.max(0.001, size * Math.sin(Math.min(1, u * 1.25) * Math.PI) ** 0.7 * (0.45 + u * 0.9)));
    n.rotation.set(u * 2 + i, u * 3, i);
  }
}
/** a wrecked part comes away: slides by (x, y, z) and tumbles by (rx, ry, rz) as e goes 0..1 */
function shed(n, e, x, y, z, rx, ry, rz) {
  const r = n && n.userData.rest;
  if (!r) return;
  n.position.set(r[3] + x * e, r[4] + y * e * e + Math.sin(e * Math.PI) * Math.abs(y) * 0.25, r[5] + z * e);
  n.rotation.set(r[0] + rx * e, r[1] + ry * e, r[2] + rz * e);
}
const hide = (list) => { for (const n of list || []) n.scale.setScalar(0.001); };
const sideOf = (n, i) => ((n.userData.rest?.[3] ?? (i ? -1 : 1)) >= 0 ? 1 : -1);
const bellK = (k) => Math.sin(clamp(k) * Math.PI);

// =====================================================================================
//  MIRE-CRAB ENGINE
// =====================================================================================
function mireCrab(def, o = {}) {
  const COL = num(o.color, num(o.metal, IRON)), RST = num(o.rust, RUST), SK = num(o.skin, num(o.flesh, SKIN)), GLOW = num(o.glow, BILE), VN = num(o.vine, VINE);
  const SKD = tone(SK, 0.02, -0.05, -0.12), SKL = tone(SK, -0.02, 0.04, 0.08), HOT = mix(GLOW, 0xf0f0a0, 0.3);
  const rnd = rng(hashStr((def.id || 'crab') + ':crab'));
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const CZ = -0.1, CY = 0.56;
  // ---------------- chassis: a rusted iron carapace, clogged with swamp-growth ----------------
  const ch = N('chassis', 'root', [0, CY, CZ], { rig: 'body', detail: 0.5 });
  const crust = (q) => q.color(RST).bump(0.006, 16, 'rock').tint(0.32, 7).pbr(0.62, 0.55);
  const ironC = (q) => q.color(COL).bump(0.004, 22, 'rock').tint(0.22, 9).pbr(0.5, 0.75);
  {
    const p = ch.prims;
    p.push(crust(S.ellipsoid(0.52, 0.2, 0.46).at(0, CY + 0.04, CZ - 0.02)));
    p.push(ironC(S.ellipsoid(0.44, 0.15, 0.4).at(0, CY - 0.1, CZ).blend(0.05)));
    p.push(crust(S.ellipsoid(0.42, 0.13, 0.16).at(0, CY - 0.02, CZ + 0.34).blend(0.06)));       // the brow over the furnace
    p.push(crust(S.ellipsoid(0.3, 0.14, 0.2).at(0, CY + 0.06, CZ - 0.36).blend(0.06)));         // engine hump at the back
    // plate seams scored into the shell, and a raised spine plate
    for (const x of [-0.3, -0.1, 0.1, 0.3]) p.push(S.box(0.012, 0.5, 0.9, 0.004).at(x, CY + 0.1, CZ).rot(0, 0, x * 40).color(RUST_D).paint(0.004, -0.004));
    p.push(S.box(0.12, 0.05, 0.7, 0.02).at(0, CY + 0.24, CZ - 0.04).color(COL).pbr(0.45, 0.8).blend(0.03));
    // moss and weed matted over the top, mud caked on the flanks
    p.push(S.ellipsoid(0.42, 0.1, 0.34).at(0.04, CY + 0.2, CZ - 0.08).color(MOSS).bump(0.012, 38, 'fur').tint(0.35, 16).pbr(0.95).paint(0.05, 0.012));
    p.push(S.ellipsoid(0.2, 0.08, 0.16).at(-0.24, CY + 0.16, CZ + 0.14).color(tone(MOSS, 0.04, 0.05, 0.05)).bump(0.01, 44, 'fur').pbr(0.95).paint(0.04, 0.01));
    for (const sx of [1, -1]) p.push(S.ellipsoid(0.1, 0.1, 0.36).at(sx * 0.5, CY - 0.04, CZ).color(MUD).tint(0.3, 18).paint(0.07));
    p.push(S.ellipsoid(0.36, 0.06, 0.3).at(0, CY - 0.22, CZ).color(MUD).tint(0.3, 14).paint(0.06));
  }
  {
    const h = ch.hard;
    // an iron rim-band around the shell, riveted
    h.push(NF((hi) => H.torus(1, 0.055, hi ? 40 : 14, hi ? 6 : 3).rot(90, 0, 0).scale(0.525, 0.5, 0.465).at(0, CY - 0.02, CZ - 0.02).color(COL).pbr(0.5, 0.75).shade(hi ? rusty(COL, RST, 20) : null)));
    for (let k = 0; k < 30; k++) { const a = (k / 30) * Math.PI * 2; h.push(L0(stud(0.012).at(Math.cos(a) * 0.545, CY - 0.02, CZ - 0.02 + Math.sin(a) * 0.485).color(RUST_L).pbr(0.5, 0.7))); }
    // the furnace grille in the brow: bile-light behind iron bars, a jagged lip of teeth
    h.push(NF((hi) => orient(H.cyl(0.13, 0.13, 0.03, hi ? 16 : 7), [0, CY - 0.06, CZ + 0.47], [0, 0, 1]).color(GLOW).glow(0.9)));
    h.push(NF((hi) => orient(H.torus(0.14, 0.028, hi ? 18 : 8, 5).rot(90, 0, 0), [0, CY - 0.06, CZ + 0.48], [0, 0, 1]).color(BRONZE).pbr(0.45, 0.8).shade(hi ? rusty(BRONZE, 0x4a6a4a, 18) : null)));
    for (let k = -2; k <= 2; k++) h.push(Nr(ironP(box(0.018, 0.26 * Math.cos(k * 0.4), 0.02).at(k * 0.05, CY - 0.06, CZ + 0.49), 0x1e1c1a)));
    for (let k = 0; k < 9; k++) { const a = Math.PI * (0.1 + 0.8 * (k / 8)); h.push(L1(spikeAt([Math.cos(a) * 0.16, CY - 0.06 - Math.sin(a) * 0.15, CZ + 0.49], [Math.cos(a) * 0.3, -Math.sin(a) * 0.6, 1], 0.07, 0.016, 4).color(BONE_D).pbr(0.5))); }
    // overlapping armour plates down each flank
    for (const sx of [1, -1]) for (let i = 0; i < 4; i++) {
      const z = CZ + 0.24 - i * 0.17, y = CY + 0.02 - Math.abs(i - 1.5) * 0.01;
      h.push(Nr(ironP(box(0.03, 0.15, 0.19).rot(0, 0, sx * -12).at(sx * (0.5 - Math.abs(i - 1.5) * 0.02), y + 0.06, z), tone(COL, 0, 0, 0.04))));
      for (const dy of [0.12, 0.0]) h.push(L0(stud(0.01).at(sx * (0.52 - Math.abs(i - 1.5) * 0.02), y + dy, z).color(RUST_L).pbr(0.5, 0.7)));
    }
    // exhaust stacks at the back: rusted pipes that belch gas
    [[-0.16, -0.32, 0.36, 0.05], [0.0, -0.4, 0.46, 0.06], [0.17, -0.3, 0.3, 0.045]].forEach(([x, z, hgt, r], i) => {
      const base = [x, CY + 0.12, CZ + z], top = add3(base, [x * 0.3, hgt, -hgt * 0.4]);
      const st = N(`stack${i}`, 'chassis', base, { rig: 'stacks', detail: 1 });
      st.hard.push(NF((hi) => ironP(rod(base, top, r, hi ? 10 : 5, r * 0.9), COL)));
      st.hard.push(NF((hi) => orient(H.lathe([[r * 0.85, 0], [r * 1.35, 0.03], [r * 1.5, 0.08], [r * 1.1, 0.08], [r * 0.85, 0.05]], hi ? 10 : 5), top, sub3(top, base)).color(RUST).pbr(0.6, 0.6)));
      st.hard.push(L1(orient(H.torus(r * 1.05, 0.008, 10, 4).rot(90, 0, 0), lerp3(base, top, 0.5), sub3(top, base)).color(BRONZE).pbr(0.45, 0.8)));
      st.hard.push(L1(drip(add3(top, [r * 1.2, -0.02, 0]), 0.06, 0.008, 0x6a7a2a)));
      for (let k = 0; k < 2; k++) {
        const pp = add3(top, [0, 0.04, -0.02]);
        const s = N(`smoke${i}${k}`, 'chassis', pp, { rig: 'smoke', detail: 1 });
        s.hard.push(Nr(puff(0.06, k ? 0x7a8460 : 0x8e9a6e, 0.05, i * 2 + k).at(...pp)));
      }
    });
    // vines: grown over the shell from the moss, hanging off the rim in loops and trailing strands
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2 + rnd() * 0.3, ca = Math.cos(a), sa = Math.sin(a);
      if (sa > 0.75 && Math.abs(ca) < 0.4) continue;                         // keep the furnace clear
      const top = [ca * 0.22, CY + 0.2, CZ + sa * 0.2], rim = [ca * 0.54, CY + 0.0, CZ + sa * 0.48], end = [ca * 0.58, CY - 0.18 - rnd() * 0.2, CZ + sa * 0.5];
      h.push(Nr(vine([top, [ca * 0.42, CY + 0.13, CZ + sa * 0.38], rim, end], 0.014, rnd, VN, LEAF, 4)));
      h.push(L1(H.tube([add3(rim, [0, -0.02, 0]), add3(rim, [ca * 0.02, -0.12, sa * 0.02]), add3(rim, [ca * 0.01, -0.22 - rnd() * 0.12, sa * 0.01])], [0.006, 0.004, 0.002], 6, 4).color(tone(MOSS, 0, -0.1, -0.05)).pbr(0.9)));
    }
    h.push(Fr(H.tube([[-0.4, CY + 0.12, CZ + 0.2], [-0.54, CY, CZ + 0.2], [-0.56, CY - 0.25, CZ + 0.22]], 0.02, 3, 3).color(VN)));
    h.push(Fr(H.tube([[0.4, CY + 0.12, CZ - 0.25], [0.54, CY, CZ - 0.25], [0.56, CY - 0.28, CZ - 0.25]], 0.02, 3, 3).color(VN)));
    // fungus in the moss, a skull caught in the weed, a hanging plague-bell
    for (let i = 0; i < 9; i++) {
      const a = rnd() * Math.PI * 2, rr = 0.1 + rnd() * 0.26, q = [Math.cos(a) * rr, CY + 0.2 + (0.36 - rr) * 0.12, CZ - 0.06 + Math.sin(a) * rr * 0.85];
      h.push(L1(shroom(q, norm3([Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4]), 0.03 + rnd() * 0.05, 0.02 + rnd() * 0.03, [0xb8783a, 0xc8b8a0, 0x8a6a3a][i % 3], 0xd8d0b0, i % 3 === 0 ? 0xf0e8d0 : null)));
    }
    for (const [x, z] of [[0.5, CZ + 0.3], [-0.45, CZ - 0.34], [0.3, CZ - 0.42]]) h.push(L1(bracket([x, CY - 0.06, z], norm3([x, 0, z - CZ]), 0.05, 0xb8a070)));
    h.push(...L1(bellPiece([0.36, CY - 0.06, CZ + 0.36], 0.035, BRONZE)), ...L1(chain([0.36, CY + 0.02, CZ + 0.36], [0.36, CY - 0.06, CZ + 0.36], 0.01, RUST)));
  }

  // ---------------- legs: three a side, armoured iron segments on bronze knuckles ----------------
  let li = 0;
  for (const sd of [1, -1]) for (const ad of [38, 0, -38]) {
    const a = ad * DEG, d0 = sd * Math.cos(a), d2 = Math.sin(a);
    const P0 = [d0 * 0.44, CY - 0.04, CZ + d2 * 0.4], K = [d0 * 0.84, CY + 0.48, CZ + d2 * 0.76], Ft = [d0 * 1.2, 0.0, CZ + d2 * 1.08];
    const dirU = norm3(sub3(K, P0)), dirL = norm3(sub3(Ft, K));
    const out = norm3([d0, 0, d2]);
    const lg = N(`leg${li}`, 'chassis', P0, { rig: 'legs', detail: 1 });
    lg.hard.push(NF((hi) => (hi ? ironP : ironDark)(bar(P0, K, 0.1, 0.085, [0, 1, 0]), tone(COL, 0, 0, 0.02))));
    for (const u of [0.35, 0.7]) lg.hard.push(L1(spikeAt(add3(lerp3(P0, K, u), [0, 0.06, 0]), [out[0] * 0.5, 1, out[2] * 0.5], 0.07, 0.016, 4).color(BONE_D).pbr(0.5)));
    lg.hard.push(Nr(ironP(bar(add3(P0, [0, 0.05, 0]), add3(K, [0, 0.04, 0]), 0.06, 0.05, [0, 1, 0]), RST)));                       // a crest along the top
    lg.hard.push(NF((hi) => ball(0.075, hi ? 12 : 6).at(...P0).color(BRONZE).pbr(0.45, 0.8).shade(hi ? rusty(BRONZE, VERD, 16) : null)));
    lg.hard.push(L1(ironP(rod(add3(P0, [0, -0.06, 0]), lerp3(P0, K, 0.55), 0.018, 6), 0x5a5048)), L1(rod(add3(P0, [0, -0.06, 0]), lerp3(P0, K, 0.3), 0.026, 6).color(BRONZE).pbr(0.4, 0.85)));  // the piston
    for (const u of [0.25, 0.5, 0.75]) h2(lg.hard, lerp3(P0, K, u), out);
    // vines wound round the upper segment
    if (li % 2 === 0) {
      const sp = []; for (let k = 0; k <= 8; k++) { const u = k / 8, c = lerp3(P0, K, u), side = norm3(cross3(dirU, [0, 1, 0])), up = norm3(cross3(side, dirU)), ang = u * Math.PI * 3; sp.push(add3(c, add3(mul3(side, Math.cos(ang) * 0.06), mul3(up, Math.sin(ang) * 0.06)))); }
      lg.hard.push(L1(vine(sp, 0.009, rnd, VN, LEAF, 3)));
      lg.hard.push(L1(H.tube([lerp3(P0, K, 0.6), add3(lerp3(P0, K, 0.6), [0, -0.12, 0]), add3(lerp3(P0, K, 0.6), [out[0] * 0.02, -0.24, out[2] * 0.02])], [0.006, 0.004, 0.002], 6, 4).color(VN).pbr(0.9)));
    }
    const sh = N(`shin${li}`, `leg${li}`, K, { rig: 'shins', detail: 1 });
    sh.hard.push(NF((hi) => ball(0.07, hi ? 12 : 6).at(...K).color(BRONZE).pbr(0.45, 0.8).shade(hi ? rusty(BRONZE, VERD, 16) : null)));
    sh.hard.push(NF((hi) => ironDark(orient(H.lathe(hi ? [[0.001, 0], [0.05, 0.02], [0.058, 0.1], [0.05, 0.3], [0.056, 0.33], [0.04, 0.36], [0.034, 0.52], [0.04, 0.54], [0.026, 0.62], [0.012, 0.66], [0.001, 0.68]] : [[0.001, 0], [0.058, 0.1], [0.036, 0.5], [0.001, 0.68]], hi ? 9 : 5).scale(1, len3(sub3(Ft, K)) / 0.68, 1), K, dirL, out), COL)));
    sh.hard.push(Nr(orient(H.torus(0.054, 0.011, 10, 4).rot(90, 0, 0), lerp3(K, Ft, 0.16), dirL).color(BRONZE).pbr(0.4, 0.85)));
    sh.hard.push(Nr(orient(H.torus(0.04, 0.009, 10, 4).rot(90, 0, 0), lerp3(K, Ft, 0.78), dirL).color(BRONZE).pbr(0.4, 0.85)));
    sh.hard.push(L1(spikeAt(lerp3(K, Ft, 0.35), add3(mul3(out, 1), [0, 0.6, 0]), 0.08, 0.018, 4).color(BONE_D).pbr(0.5)));
    sh.hard.push(L1(H.tube([lerp3(K, Ft, 0.55), lerp3(K, Ft, 0.75), add3(lerp3(K, Ft, 0.9), [0, 0.01, 0])], [0.012, 0.016, 0.01], 6, 5).color(MUD).pbr(0.9)));   // weed caught on the shin
    li++;
  }

  // ---------------- the daemon: a bloated torso grown up out of the chassis ----------------
  const TO = [0, CY + 0.18, CZ + 0.24];
  const torso = N('torso', 'chassis', TO, { rig: 'torso', detail: 0.66 });
  const sk = (q) => q.color(SK).bump(0.004, 22, 'noise').tint(0.24, 10).pbr(0.5, 0);
  {
    const p = torso.prims;
    p.push(sk(S.ellipsoid(0.2, 0.16, 0.17).at(0, CY + 0.28, CZ + 0.3)));                                     // gut
    p.push(sk(S.ellipsoid(0.23, 0.17, 0.18).at(0, CY + 0.47, CZ + 0.28).blend(0.07)));                          // chest
    p.push(sk(S.ellipsoid(0.15, 0.11, 0.13).at(0, CY + 0.57, CZ + 0.22).blend(0.06)));                          // hunched upper back
    p.push(...S.mirrorX([sk(S.sphere(0.1).at(0.22, CY + 0.52, CZ + 0.27).blend(0.06))]));                       // shoulders
    p.push(S.ellipsoid(0.14, 0.12, 0.08).at(0, CY + 0.26, CZ + 0.42).color(SKL).tint(0.15, 14).paint(0.04));       // pale paunch
    // a split in the gut, weeping
    p.push(S.ellipsoid(0.07, 0.016, 0.06).rot(0, 0, 18).at(0.04, CY + 0.28, CZ + 0.46).color(0x3a1414).cut(0.008));
    p.push(S.ellipsoid(0.09, 0.03, 0.06).rot(0, 0, 18).at(0.04, CY + 0.28, CZ + 0.46).color(GUM).paint(0.012));
    // loops of gut spilled out of the split and draped over the iron collar
    const gut = (q) => q.color(0xb86a5a).bump(0.003, 30, 'noise').tint(0.2, 20).pbr(0.2);
    p.push(gut(S.capsule([0.06, CY + 0.27, CZ + 0.47], [0.1, CY + 0.2, CZ + 0.5], 0.026, 0.024).blend(0.01)), gut(S.capsule([0.1, CY + 0.2, CZ + 0.5], [0.02, CY + 0.17, CZ + 0.52], 0.024).blend(0.01)),
      gut(S.capsule([0.02, CY + 0.17, CZ + 0.52], [-0.06, CY + 0.2, CZ + 0.5], 0.024, 0.022).blend(0.01)), gut(S.capsule([-0.06, CY + 0.2, CZ + 0.5], [-0.04, CY + 0.12, CZ + 0.5], 0.022, 0.02).blend(0.01)));
    // the iron collar it grows out of, and plates bolted into the flesh
    p.push(S.torus(0.18, 0.03).at(0, CY + 0.18, CZ + 0.28).color(COL).pbr(0.5, 0.75).tint(0.25, 12).blend(0.02));
    p.push(S.ellipsoid(0.2, 0.06, 0.18).at(0, CY + 0.2, CZ + 0.28).color(SKD).paint(0.03));
  }
  {
    const h = torso.hard;
    for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; h.push(L0(stud(0.012).at(Math.cos(a) * 0.2, CY + 0.19, CZ + 0.28 + Math.sin(a) * 0.2).color(RUST_L).pbr(0.5, 0.7))); }
    h.push(Nr(ironP(H.extrude([[-0.08, 0.07], [0.09, 0.08], [0.1, -0.05], [0.02, -0.09], [-0.09, -0.04]], 0.016, 0.005).rot(-14, 22, 0).at(0.1, CY + 0.5, CZ + 0.43), COL)));
    for (const [x, y] of [[0.04, 0.55], [0.17, 0.53], [0.15, 0.45], [0.04, 0.44]]) h.push(L0(stud(0.011).at(x, CY + y, CZ + 0.455).color(RUST_L).pbr(0.5, 0.7)));
    h.push(Nr(ironP(H.extrude([[-0.06, 0.05], [0.07, 0.06], [0.07, -0.05], [-0.06, -0.06]], 0.014, 0.004).rot(-8, -28, 6).at(-0.13, CY + 0.33, CZ + 0.42), tone(COL, 0, 0, 0.04))));
    // feed hoses from the chassis into the back
    for (const sx of [1, -1]) h.push(Nr(H.tube([[sx * 0.12, CY + 0.18, CZ + 0.08], [sx * 0.2, CY + 0.32, CZ + 0.05], [sx * 0.14, CY + 0.5, CZ + 0.12]], [0.03, 0.026, 0.022], 12, 6).color(0x4a3a2a).pbr(0.55, 0.2).shade((x, y, z) => ((y * 60) % 1 < 0.25 ? 0x2a2018 : null))));
    // boils and spines
    const bt = [[0.16, 0.42, 0.4], [-0.18, 0.47, 0.38], [0.08, 0.2, 0.44], [-0.12, 0.25, 0.43], [0.2, 0.58, 0.24], [-0.06, 0.62, 0.3], [0.0, 0.4, 0.46]];
    bt.forEach(([x, y, z], i) => boil([x, CY + y, CZ + z], norm3([x, (y - 0.4) * 0.6, z - 0.28]), 0.02 + (i % 3) * 0.008, torso.prims, h));
    for (let k = 0; k < 5; k++) h.push(Nr(spike([(k - 2) * 0.05, CY + 0.62 - Math.abs(k - 2) * 0.02, CZ + 0.14], [(k - 2) * 0.3, 1, -0.6], 0.08 + (k % 2) * 0.03, 0.02, BONE_D, [0, 0, -1], 0.25)));
    // honeycomb lesions and clusters of red boils eating the daemon's hide
    const tdf = distanceField(torso.prims), TC = [0, CY + 0.42, CZ + 0.27];
    for (const [dir, r, sd] of [[[-0.8, 0.3, 0.5], 0.075, 0], [[0.6, -0.4, 0.6], 0.06, 1], [[0.3, 0.7, -0.6], 0.07, 2]]) { const q = onSurf(tdf, TC, dir); if (q) h.push(lesion2(add3(q.p, mul3(q.n, -0.012)), q.n, r, sd)); }
    for (const dir of [[0.7, 0.4, 0.5], [-0.5, -0.2, 0.8], [-0.7, 0.5, -0.4], [0.2, 0.9, 0.3]]) { const q = onSurf(tdf, TC, dir); if (q) h.push(boilCluster(add3(q.p, mul3(q.n, -0.004)), q.n, 0.016, rnd, 3 + Math.floor(rnd() * 2))); }
    // flies about the gut
    for (let k = 0; k < 6; k++) h.push(L0(ball(0.008, 5).scale(1, 0.7, 1.4).at((rnd() - 0.5) * 0.4, CY + 0.25 + rnd() * 0.3, CZ + 0.5 + rnd() * 0.12).color(0x141810).pbr(0.3)));
    h.push(L1(drip([0.06, CY + 0.25, CZ + 0.475], 0.08, 0.01, PUS)));
  }

  // ---------------- head: one rheumy eye, one crooked horn, a wide maw ----------------
  const HO = [0, CY + 0.6, CZ + 0.36];
  const head = N('head', 'torso', HO, { rig: 'head', detail: 0.95 });
  {
    const p = head.prims, Y = CY + 0.66, Z = CZ + 0.42;
    p.push(sk(S.ellipsoid(0.105, 0.095, 0.11).at(0, Y, Z)));
    p.push(sk(S.ellipsoid(0.09, 0.05, 0.06).at(0, Y + 0.035, Z + 0.07).blend(0.03)));                // brow
    p.push(sk(S.ellipsoid(0.085, 0.045, 0.07).at(0, Y - 0.05, Z + 0.06).blend(0.03)));               // upper lip
    p.push(S.sphere(0.042).at(0, Y + 0.015, Z + 0.1).color(0x1a0e08).cut(0.01));                      // eye socket
    p.push(sk(S.torus(0.044, 0.012).rot(80, 0, 0).at(0, Y + 0.015, Z + 0.1).blend(0.012)).color(SKD));  // swollen lids
    p.push(S.ellipsoid(0.03, 0.022, 0.02).at(0.02, Y - 0.012, Z + 0.135).color(0x1a1408).cut(0.006));  // a nose-pit
    p.push(S.ellipsoid(0.08, 0.012, 0.05).at(0, Y - 0.07, Z + 0.08).color(0x2a1010).cut(0.006));
    head.hard.push(eyeAt([0, Y + 0.015, Z + 0.098], [0, 0.05, 1], 0.036, { iris: 0xd8c040, rim: 0x6a5a10, white: 0xc8c090, glow: 0.15 }));
    // an iron half-mask bolted over the left cheek
    head.hard.push(Nr(ironP(H.extrude([[-0.02, 0.05], [0.07, 0.04], [0.08, -0.04], [0.0, -0.06]], 0.012, 0.004).rot(0, 50, 0).at(0.075, Y - 0.01, Z + 0.07), COL)));
    head.hard.push(L0(stud(0.009).at(0.1, Y + 0.02, Z + 0.07).color(RUST_L)), L0(stud(0.009).at(0.11, Y - 0.03, Z + 0.06).color(RUST_L)));
    // the single crooked horn, and the stump of the other
    const hp = [[-0.03, Y + 0.08, Z - 0.01], [-0.06, Y + 0.17, Z + 0.01], [-0.03, Y + 0.25, Z + 0.07], [0.02, Y + 0.28, Z + 0.15]];
    head.hard.push(NF((hi) => H.tube(hp, [0.028, 0.02, 0.012, 0.002], hi ? 18 : 5, hi ? 7 : 4).color(BONE_D).pbr(0.5).shade((x, y, z) => mixRgb(rgb(0x4a3a24), rgb(BONE), clamp((y - Y - 0.06) * 5)))));
    head.hard.push(Nr(H.cyl(0.016, 0.022, 0.035, 7).rot(0, 0, -20).at(0.05, Y + 0.085, Z - 0.0).color(0x6a5a3a).pbr(0.6)));
  }
  const jaw = N('jaw', 'head', [0, CY + 0.62, CZ + 0.38], { rig: 'jaw', detail: 0.9 });
  {
    const Y = CY + 0.66, Z = CZ + 0.42;
    jaw.prims.push(sk(S.ellipsoid(0.09, 0.04, 0.08).at(0, Y - 0.1, Z + 0.04)));
    jaw.prims.push(S.ellipsoid(0.065, 0.012, 0.055).at(0, Y - 0.075, Z + 0.06).color(GUM).pbr(0.3).blend(0.006));
    for (let k = 0; k < 7; k++) {
      const u = (k - 3) / 3, x = u * 0.06, z = Z + 0.105 - u * u * 0.04;
      jaw.hard.push(Nr(spike([x, Y - 0.08, z], [u * 0.2, 1, 0.15], 0.022 + (k % 2) * 0.012, 0.008, TOOTH, [0, 0, 1], 0.1)));
      head.hard.push(Nr(spike([x * 0.95, Y - 0.07, z - 0.005], [u * 0.2, -1, 0.1], 0.018 + ((k + 1) % 2) * 0.01, 0.007, TOOTH, [0, 0, 1], 0.1)));
    }
    jaw.hard.push(L1(drip([0.03, Y - 0.12, Z + 0.1], 0.08, 0.007, 0xa8c070)), L1(drip([-0.04, Y - 0.12, Z + 0.09], 0.05, 0.006, 0xa8c070)));
  }

  // ---------------- arms: the pestilence cannon (+X) and the crushing claw (-X) ----------------
  for (const sd of [1, -1]) {
    const nm = sd > 0 ? 'L' : 'R', S0 = [sd * 0.24, CY + 0.52, CZ + 0.27], E = [sd * 0.4, CY + 0.36, CZ + 0.38];
    const A = N(`arm${nm}`, 'torso', S0, { rig: 'arms', detail: 0.7 });
    A.prims.push(sk(S.sphere(0.1).at(...S0)), sk(S.capsule(S0, E, 0.085, 0.07).blend(0.03)), sk(S.ellipsoid(0.08, 0.1, 0.08).at(...lerp3(S0, E, 0.35)).blend(0.04)));
    A.hard.push(NF((hi) => (H.lathe([[0.001, 0.1], [0.07, 0.09], [0.12, 0.04], [0.13, -0.02], [0.11, -0.06], [0.001, -0.06]], hi ? 12 : 6).scale(1, 1, 1).rot(0, 0, sd * -40).at(S0[0] + sd * 0.03, S0[1] + 0.03, S0[2]).color(BRONZE).pbr(0.45, 0.8).shade(rusty(BRONZE, VERD, 10, 0.7)))));   // pauldron
    for (let k = 0; k < 3; k++) A.hard.push(L1(spikeAt([S0[0] + sd * (0.06 + k * 0.03), S0[1] + 0.1 - k * 0.02, S0[2] - 0.04 + k * 0.04], [sd * 0.6, 1, 0], 0.08, 0.018, 4).color(BONE_D).pbr(0.5)));
    boil(add3(lerp3(S0, E, 0.6), [0, 0.02, 0.06]), [0, 0.3, 1], 0.018, A.prims, A.hard);
    const F = N(`fore${nm}`, `arm${nm}`, E, { rig: 'forearms', detail: 0.72 });
    F.prims.push(sk(S.sphere(0.07).at(...E)));
    if (sd > 0) {
      // the cannon: a great bronze-and-iron gun fused onto the forearm, its breech a riveted vat of bile
      const B = [E[0] + 0.03, E[1] - 0.02, E[2] - 0.08], Mz = [E[0] + 0.05, E[1] - 0.06, E[2] + 0.62], dir = norm3(sub3(Mz, B)), L = len3(sub3(Mz, B));
      F.prims.push(sk(S.capsule(E, add3(E, [0.02, -0.04, 0.16]), 0.07, 0.06).blend(0.03)));
      F.hard.push(NF((hi) => orient(H.lathe(hi ? [[0.001, -0.08], [0.09, -0.07], [0.12, -0.02], [0.125, 0.12], [0.11, 0.16], [0.001, 0.17]] : [[0.001, -0.08], [0.12, -0.04], [0.12, 0.14], [0.001, 0.17]], hi ? 14 : 6), B, dir).color(BRONZE).pbr(0.42, 0.8).shade(hi ? rusty(BRONZE, VERD, 14, 0.7) : null)));
      for (const u of [-0.03, 0.12]) F.hard.push(Nr(orient(H.torus(0.124, 0.014, 16, 4).rot(90, 0, 0), add3(B, mul3(dir, u)), dir).color(COL).pbr(0.5, 0.75)));
      F.hard.push(L1(H.cyl(0.03, 0.03, 0.04, 8).at(B[0] + 0.12, B[1] + 0.06, B[2] + 0.05).color(BRONZE).pbr(0.4, 0.85)), L1(H.torus(0.035, 0.008, 10, 4).at(B[0] + 0.12, B[1] + 0.085, B[2] + 0.05).color(COL).pbr(0.5, 0.7)));
      F.hard.push(L1(H.tube([[E[0] - 0.04, E[1] + 0.05, E[2] - 0.02], [B[0] - 0.06, B[1] + 0.14, B[2] - 0.08], [B[0] - 0.02, B[1] + 0.1, B[2] + 0.02]], 0.022, 10, 6).color(0x4a3a2a).pbr(0.55, 0.2)));
      const gun = N('gun', `fore${nm}`, B, { rig: 'gun', detail: 0.9 });
      const prof = (hi) => (hi ? [[0.001, 0.15], [0.075, 0.15], [0.08, 0.2], [0.07, L * 0.55], [0.075, L * 0.6], [0.062, L * 0.62], [0.06, L * 0.86], [0.09, L * 0.92], [0.11, L], [0.07, L], [0.06, L * 0.9], [0.001, L * 0.9]]
        : [[0.001, 0.15], [0.08, 0.15], [0.06, L * 0.86], [0.11, L], [0.001, L * 0.95]]);
      gun.hard.push(NF((hi) => orient(H.lathe(prof(hi), hi ? 16 : 6), B, dir).color(COL).pbr(0.48, 0.75).shade(hi ? (x, y, z) => (y > L * 0.97 && Math.hypot(x, z) < 0.075 ? rgb(0x1a2008) : rusty(COL, RST, 12)(x, y, z)) : null)));
      for (const u of [0.3, 0.58, 0.9]) gun.hard.push(Nr(orient(H.torus(u > 0.8 ? 0.092 : 0.078, 0.013, 16, 4).rot(90, 0, 0), add3(B, mul3(dir, L * u)), dir).color(BRONZE).pbr(0.4, 0.85)));
      gun.hard.push(Nr(orient(H.cyl(0.062, 0.062, 0.02, 12), add3(B, mul3(dir, L * 0.9)), dir).color(GLOW).glow(0.9)));
      // a fanged muzzle-skull, and bile dripping from the lip
      for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + 0.5, rr = [Math.cos(a), Math.sin(a), 0]; gun.hard.push(L1(spike(add3(add3(B, mul3(dir, L)), [rr[0] * 0.1, rr[1] * 0.1, 0]), [rr[0] * 0.4, rr[1] * 0.4, 1], 0.06, 0.014, BONE_D, [0, -1, 0], 0.2))); }
      for (const [x, l] of [[-0.05, 0.1], [0.02, 0.07], [0.06, 0.12]]) gun.hard.push(L1(drip(add3(add3(B, mul3(dir, L * 0.98)), [x, -0.09, 0]), l, 0.012, BILE).glow(0.4)));
      // the gas it belches, waiting in the bore
      for (let k = 0; k < 4; k++) {
        const pp = add3(B, mul3(dir, L + 0.02));
        const g = N(`gas${k}`, 'gun', pp, { rig: 'gas', detail: 1 });
        g.hard.push(Nr(puff(0.09, k % 2 ? 0x9ab84a : 0x7a9a3a, 0.35, 8 + k).at(...pp)));
      }
    } else {
      // the claw: a heavy iron forearm ending in a crushing pincer
      const W = [E[0] - 0.04, E[1] - 0.05, E[2] + 0.22];
      F.prims.push(sk(S.capsule(E, lerp3(E, W, 0.5), 0.07, 0.06).blend(0.03)));
      F.hard.push(NF((hi) => ironP(orient(H.lathe(hi ? [[0.06, 0], [0.085, 0.05], [0.1, 0.16], [0.11, 0.22], [0.09, 0.26], [0.001, 0.27]] : [[0.07, 0], [0.11, 0.2], [0.001, 0.27]], hi ? 12 : 6), lerp3(E, W, 0.1), sub3(W, E)), COL)));
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; F.hard.push(L0(stud(0.01).at(W[0] + Math.cos(a) * 0.1, W[1] + Math.sin(a) * 0.1, W[2] - 0.04).color(RUST_L))); }
      F.hard.push(Nr(spikeAt(add3(E, [-0.06, 0.06, 0.06]), [-0.5, 1, -0.2], 0.1, 0.02, 4).color(BONE_D).pbr(0.5)));
      // the fixed lower jaw: a heavy toothed blade
      const jawO = [[0, 0.02], [0.08, -0.05], [0.22, -0.08], [0.36, -0.05], [0.46, 0.04], [0.4, 0.03], [0.32, 0.0], [0.2, -0.005], [0.08, 0.03]];
      const upO = [[0, 0.0], [0.09, 0.1], [0.24, 0.14], [0.38, 0.11], [0.48, 0.02], [0.4, 0.05], [0.3, 0.06], [0.18, 0.05], [0.07, 0.03]];
      const blade = (o2, hi) => ironDark(H.extrude(o2.map(([x, y]) => [x * 1.15, y * 1.25]), 0.11, hi ? 0.02 : 0).rot(0, -90, 0), tone(COL, 0, 0, 0.04));
      F.hard.push(NF((hi) => blade(jawO, hi).at(W[0], W[1] - 0.05, W[2])));
      F.hard.push(NF((hi) => ball(0.105, hi ? 12 : 6).scale(1, 0.9, 1.1).at(W[0], W[1] - 0.01, W[2] + 0.02).color(COL).pbr(0.5, 0.75).shade(hi ? rusty(COL, RST) : null)));
      for (let k = 0; k < 5; k++) F.hard.push(L1(spikeAt([W[0], W[1] - 0.05 + 0.005, W[2] + 0.12 + k * 0.075], [0, 1, 0.3], 0.035, 0.014, 4).color(0x8a8070).pbr(0.4, 0.8)));
      const pin = N('pincer', `fore${nm}`, W, { rig: 'pincer', detail: 0.9 });
      pin.hard.push(NF((hi) => blade(upO, hi).at(W[0], W[1] - 0.01, W[2])));
      for (let k = 0; k < 5; k++) pin.hard.push(L1(spikeAt([W[0], W[1] + 0.02, W[2] + 0.12 + k * 0.075], [0, -1, 0.3], 0.035, 0.014, 4).color(0x8a8070).pbr(0.4, 0.8)));
      pin.hard.push(NF((hi) => H.cyl(0.04, 0.04, 0.12, hi ? 10 : 5).rot(0, 0, 90).at(W[0], W[1] - 0.01, W[2] + 0.02).color(BRONZE).pbr(0.42, 0.85)));
      pin.hard.push(L1(H.tube([[W[0] + 0.03, W[1] + 0.12, W[2] + 0.22], [W[0] + 0.04, W[1] + 0.02, W[2] + 0.3], [W[0] + 0.035, W[1] - 0.08, W[2] + 0.32]], [0.007, 0.005, 0.003], 6, 4).color(VN).pbr(0.9)));
    }
  }
  // mites riding the engine: one astride the hump among the stacks, one clinging to the rim, one on a leg
  [[[0.12, CY + 0.2, CZ - 0.3], 200, 0.045, 1, 0, 'chassis'], [[-0.52, CY + 0.06, CZ + 0.16], -80, 0.04, 2, -30, 'chassis'], [[0.3, CY + 0.08, CZ - 0.02], 160, 0.04, 3, 10, 'chassis']].forEach(([p, yaw, r, sd, pitch, par]) => {
    const m = N(`mite${sd}`, par, p, { rig: 'mites', detail: 1 });
    m.hard.push(mite(p, yaw, r, tone(SK, 0.02 * sd, 0.05, 0.04), sd + 20, pitch));
  });
  for (const n of N.nodes) scaleNode(n, GROW.crab);
  return { kind: 'plague.crab', attack: 'slam', nodes: finish(N.nodes) };
}
/** a ring of rivets round a leg segment at c (helper for the crab) */
function h2(list, c, out) { for (let k = 0; k < 3; k++) list.push(L0(stud(0.009).at(c[0] + out[2] * (k - 1) * 0.03, c[1] + 0.045, c[2] - out[0] * (k - 1) * 0.03).color(RUST_L).pbr(0.5, 0.7))); }

function crabAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk, dead = c.dead > 0;
  resetAll(rig, inner);
  const L = rig.legs || [], Sh = rig.shins || [], A = rig.arms || [], F = rig.forearms || [];
  const k = c.moving && !dead ? 1 : 0, gait = t * 5.2 + ph;
  // six legs on an alternating tripod: front and back of one side step with the middle of the other
  L.forEach((l, i) => {
    const sd = sideOf(l, i), j = i % 3, grp = (j + (sd > 0 ? 0 : 1)) % 2, g = gait + grp * Math.PI;
    const lift = k * Math.max(0, Math.cos(g)) * 0.3, sweep = k * Math.sin(g) * 0.26 - (1 - k) * Math.sin(t * 0.8 + i) * 0.015;
    R(l, 0, sweep * sd, lift * sd);
    R(Sh[i], 0, 0, -lift * sd * 0.6);
  });
  const idle = Math.sin(t * 1.3 + ph);
  if (rig.body) { R(rig.body, k * Math.sin(gait * 2) * 0.02, k * Math.sin(gait) * 0.03, k * Math.sin(gait) * 0.025 + idle * 0.006); }
  inner.position.y = (k * Math.abs(Math.sin(gait)) * 0.018 + Math.sin(t * 23) * 0.0015) * s;
  if (!dead) {
    // the daemon breathes, looks about; cannon held level, claw idly clenching
    R(rig.torso, idle * 0.03, Math.sin(t * 0.5 + ph) * 0.12, 0);
    R(rig.head, Math.sin(t * 0.9 + ph) * 0.06, Math.sin(t * 0.7 + ph * 2) * 0.25, 0);
    R(rig.jaw, 0.08 + 0.06 * Math.max(0, Math.sin(t * 1.7 + ph)));
    R(A[0], idle * 0.03 + k * Math.sin(gait) * 0.05); R(F[0], 0);
    R(A[1], -idle * 0.03 - k * Math.sin(gait) * 0.05); R(F[1], 0);
    R(one(rig.pincer), -0.1 - 0.1 * Math.max(0, Math.sin(t * 1.1 + ph)));
    hide(rig.gas);
    (rig.mites || []).forEach((m, i) => R(m, Math.sin(t * 5 + i * 2.1) * 0.1, Math.sin(t * 1.7 + i * 1.3) * 0.4, Math.sin(t * 6.3 + i) * 0.08 + (a >= 0 ? Math.sin(t * 20 + i) * 0.1 : 0)));
    smokeAnim(rig.smoke, c, c.moving ? 0.7 : 0.45, 0.45, -0.18, a >= 0 ? 1.3 : 1);
    if (a >= 0) {
      // the cannon heaves up and fires: recoil, a gout of gas from the muzzle; then the claw rises, gapes and crushes
      R(A[0], keys(a, [[0, 0], [0.15, -0.25], [0.3, -0.3], [0.36, -0.12], [0.6, -0.2], [1, 0]]), 0, keys(a, [[0, 0], [0.15, -0.1], [1, 0]]));
      R(F[0], keys(a, [[0, 0], [0.15, -0.15], [0.3, -0.18], [0.36, 0.05], [0.6, -0.1], [1, 0]]));
      const gun = one(rig.gun);
      if (gun) base.P(gun, 0, keys(a, [[0, 0], [0.3, 0], [0.33, 0.03], [0.6, 0], [1, 0]]), keys(a, [[0, 0], [0.3, 0], [0.33, -0.13], [0.6, 0], [1, 0]]));
      (rig.gas || []).forEach((g, i) => {
        const u = clamp((a - 0.3 - i * 0.04) / 0.45);
        if (u <= 0) return;
        const r = g.userData.rest;
        g.position.set(r[3] + Math.sin(i * 2.3) * 0.06 * u, r[4] + 0.05 * u + Math.cos(i * 1.7) * 0.04 * u, r[5] + 0.55 * u * (1 + i * 0.3));
        g.scale.setScalar(Math.max(0.001, (0.6 + 2.6 * u) * Math.sin(Math.min(1, u * 1.15) * Math.PI) ** 0.6));
        g.rotation.set(u * 3 + i, u * 2, i);
      });
      R(A[1], keys(a, [[0, 0], [0.4, 0], [0.56, -1.05], [0.66, 0.3], [0.85, 0.2], [1, 0]]), 0, keys(a, [[0, 0], [0.56, 0.2], [0.66, -0.05], [1, 0]]));
      R(F[1], keys(a, [[0, 0], [0.56, -0.5], [0.66, 0.1], [1, 0]]));
      R(one(rig.pincer), keys(a, [[0, -0.1], [0.42, -0.1], [0.56, -0.75], [0.64, 0.05], [0.85, 0.05], [1, -0.1]]));
      R(rig.torso, keys(a, [[0, 0], [0.3, -0.06], [0.56, -0.1], [0.66, 0.16], [1, 0]]), keys(a, [[0, 0], [0.3, 0.18], [0.56, -0.2], [0.66, -0.12], [1, 0]]), 0);
      R(rig.jaw, keys(a, [[0, 0.08], [0.5, 0.35], [0.66, 0.4], [1, 0.08]]));
      inner.position.z += keys(a, [[0, 0], [0.33, -0.04], [0.56, 0], [0.66, 0.08], [1, 0]]) * s;
    }
    return;
  }
  // the bile goes out of it: the legs splay, the chassis crashes down, the daemon slumps over its gun
  const e = ease(c.dead * 1.4), e2 = ease(c.dead * 1.2 - 0.25);
  L.forEach((l, i) => { const sd = sideOf(l, i); R(l, 0, (i % 3 - 1) * 0.15 * e * sd, sd * 0.5 * e); R(Sh[i], 0, 0, -sd * 0.55 * e); });
  inner.position.y = -0.36 * e * s;
  if (rig.body) R(rig.body, 0.08 * e2, 0, 0.1 * e2);
  R(rig.torso, 0.6 * e2, 0.2 * e2, 0.15 * e2);
  R(rig.head, 0.45 * e2, -0.3 * e2, 0);
  R(rig.jaw, 0.35 * e);
  R(A[0], 0.25 * e2, 0, 0.2 * e2); R(A[1], 0.4 * e2, 0, -0.45 * e2); R(F[1], -0.3 * e2);
  R(one(rig.pincer), -0.5 * e2);
  hide(rig.gas);
  (rig.stacks || []).forEach((n, i) => shed(n, e2, (i - 1) * 0.25, -0.35, -0.3, -1.3, 0, (i - 1) * 0.9));
  (rig.mites || []).forEach((m, i) => shed(m, ease(c.dead * 1.8 - i * 0.1), (i - 1) * 0.35, -0.3, 0.2, 0.8, (i % 2 ? 1 : -1) * 2, 1.5));
  smokeAnim(rig.smoke, c, 0.5, 0.4, -0.1, 1.2 * (1 - clamp(c.dead - 0.8) * 2.5));
  inner.position.y -= Math.max(0, c.dead - 0.9) * 0.45 * s;
}
const one = (x) => (Array.isArray(x) ? x[0] : x);

// =====================================================================================
//  FEN-WYRM: a colossal wingless swamp-dragon with a toad's maw and a clubbed tail
// =====================================================================================
/**
 * A two-bone sculpted leg. pts = [hip, knee, ankle, ground] on the +X side; sx mirrors. radii = [hip, knee, ankle].
 * foot: { len, w, toes, clawLen, claw, spread }
 */
function addLeg(N, nm, parent, sx, pts, radii, sk, opt = {}) {
  const X = sideX(sx), [J, K, A, F] = pts.map(X);
  const up = N(`leg${nm}`, parent, J, { rig: 'legs', detail: opt.detail ?? 0.8 });
  const lo = N(`shin${nm}`, `leg${nm}`, K, { rig: 'shins', detail: opt.detail ?? 0.8 });
  const m = opt.muscle ?? 1.25;
  up.prims.push(sk(S.capsule(J, K, radii[0], radii[1])));
  up.prims.push(sk(S.ellipsoid(radii[0] * m, radii[0] * m * 1.2, radii[0] * m * 1.15).at(...lerp3(J, K, 0.3)).blend(0.05)));
  up.prims.push(sk(S.sphere(radii[1] * 1.05).at(...K).blend(0.02)));
  lo.prims.push(sk(S.sphere(radii[1] * 1.02).at(...K)));
  lo.prims.push(sk(S.capsule(K, A, radii[1], radii[2]).blend(0.02)));
  lo.prims.push(sk(S.ellipsoid(radii[1] * 0.95, radii[1] * 1.3, radii[1] * 1.05).at(...add3(lerp3(K, A, 0.28), [0, 0, -radii[1] * 0.25])).blend(0.03)));
  const ft = opt.foot ?? {}, fl = ft.len ?? radii[2] * 2.6, fw = ft.w ?? radii[2] * 1.5;
  lo.prims.push(sk(S.capsule(A, add3(F, [0, fw * 0.55, 0]), radii[2], fw * 0.75).blend(0.02)));
  lo.prims.push(sk(S.ellipsoid(fw, fw * 0.5, fl * 0.5).at(F[0], fw * 0.45, F[2] + fl * 0.25).blend(0.03)));
  const nt = ft.toes ?? 4, cl = ft.clawLen ?? fl * 0.5;
  for (let i = 0; i < nt; i++) {
    const a = (i - (nt - 1) / 2) * (ft.spread ?? 0.45) + sx * (ft.splay ?? 0), d = [Math.sin(a), 0, Math.cos(a)];
    const tb = [F[0] + d[0] * fl * 0.55, fw * 0.3, F[2] + fl * 0.25 + d[2] * fl * 0.55];
    lo.prims.push(sk(S.capsule([F[0] + d[0] * fl * 0.1, fw * 0.36, F[2] + fl * 0.2], tb, fw * 0.34, fw * 0.28).blend(0.015)));
    lo.prims.push(sk(S.sphere(fw * 0.3).at(...tb).blend(0.01)));
    lo.hard.push(spike(add3(tb, [0, fw * 0.04, fw * 0.12]), [d[0], -0.3, d[2]], cl, cl * 0.26, ft.claw ?? 0x2a2418, [0, -1, 0], 0.35).lod(opt.clawLod ?? 2));
  }
  return { up, lo, J, K, A, F };
}
/** first point straight below `from` (searching down) where a distance field reaches its surface */
function dropTo(df, x, z, from = 2, to = -0.5) {
  for (let y = from; y > to; y -= 0.01) if (df(x, y, z) < 0) return y;
  return null;
}
/** a keeled dorsal scute: a faceted bony cone, pointing up (+Y), long along Z: w half-width, h height, l half-length */
function scute(w, h, l, c, hi) {
  const a = rgb(tone(c, 0, -0.04, -0.03)), b = rgb(mix(c, BONE, 0.65)), mo = rgb(MOSS);
  const prof = hi ? [[0.001, 1], [0.18, 0.86], [0.45, 0.55], [0.8, 0.2], [1, 0], [0.85, -0.12], [0.001, -0.16]] : [[0.001, 1], [1, 0], [0.001, -0.16]];
  return H.lathe(prof.slice().reverse(), hi ? 7 : 4).scale(w, h, l).color(c).pbr(0.62, 0)
    .shade(hi ? (x, y, z) => { const t = clamp(y); const base = mixRgb(a, b, t * t); return noise3(x * 9 + 2, y * 9, z * 9) > 0.62 && t < 0.5 ? mixRgb(base, mo, 0.75) : base; } : null);
}

function fenWyrm(def, o = {}) {
  const skin = num(o.skin, 0x5e6a36), belly = num(o.belly, 0xb8b070), SC = num(o.scute, 0x9a8a64), GAS = num(o.glow, 0xa8c84a);
  const skinD = tone(skin, 0.02, -0.06, -0.12), skinL = tone(skin, -0.02, 0.05, 0.08), wart = tone(skin, -0.04, 0.08, -0.05), moss = mix(MOSS, skin, 0.3);
  const rnd = rng(hashStr((def.id || 'wyrm') + ':wyrm'));
  const sk = (q) => q.color(skin).bump(0.01, 11, 'scales').tint(0.34, 6).pbr(0.55, 0);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const torso = N('torso', 'root', [0, 0.5, 0], { rig: 'torso', detail: 0.3 });
  {
    const p = torso.prims;
    p.push(sk(S.ellipsoid(0.44, 0.3, 0.72).at(0, 0.56, -0.06)));
    p.push(sk(S.ellipsoid(0.44, 0.24, 0.58).at(0, 0.38, 0.0).blend(0.1)));                          // the bloated belly, sagging
    p.push(sk(S.ellipsoid(0.36, 0.27, 0.32).at(0, 0.64, 0.44).blend(0.1)));                          // shoulders
    p.push(sk(S.ellipsoid(0.34, 0.26, 0.3).at(0, 0.6, -0.6).blend(0.1)));                            // haunches
    p.push(...S.mirrorX([sk(S.ellipsoid(0.16, 0.2, 0.22).at(0.3, 0.56, -0.58).blend(0.08)), sk(S.ellipsoid(0.14, 0.17, 0.18).at(0.3, 0.56, 0.44).blend(0.08))]));
    p.push(S.ellipsoid(0.38, 0.2, 0.62).at(0, 0.3, 0.0).color(belly).tint(0.14, 10).bump(0.006, 10, 'ridges').paint(0.06));   // banded belly
    p.push(S.ellipsoid(0.28, 0.08, 0.6).at(0, 0.88, -0.04).color(moss).bump(0.012, 34, 'fur').tint(0.35, 14).pbr(0.95).paint(0.06, 0.01));
    for (const sx of [1, -1]) p.push(S.ellipsoid(0.1, 0.12, 0.5).at(sx * 0.42, 0.34, -0.04).color(MUD).tint(0.3, 16).paint(0.08));
    p.push(...S.mirrorX([S.ellipsoid(0.04, 0.18, 0.4).at(0.43, 0.56, 0.0).color(skinD).paint(0.06)]));   // darker flank stripe
  }
  // blotches of a darker, sicker hide
  for (let i = 0; i < 9; i++) { const sx = i % 2 ? 1 : -1; torso.prims.push(S.ellipsoid(0.1 + rnd() * 0.08, 0.08 + rnd() * 0.08, 0.12 + rnd() * 0.1).at(sx * (0.3 + rnd() * 0.15), 0.5 + rnd() * 0.3, -0.6 + rnd() * 1.1).color(i % 3 ? skinD : mix(skin, 0x6a5a2a, 0.6)).tint(0.3, 20).paint(0.05)); }
  // warts, boils, weed and dorsal scutes (placed on the surface the prims above make)
  const df = distanceField(torso.prims);
  {
    const h = torso.hard;
    for (let i = 0; i < 70; i++) {
      const x = (rnd() - 0.5) * 0.84, z = -0.75 + rnd() * 1.4, y = dropTo(df, x, z);
      if (y == null || y < 0.4) continue;
      const r = 0.012 + rnd() * 0.022;
      h.push(L1(ball(r, 7).scale(1, 0.6, 1).at(x, y - r * 0.15, z).color(i % 3 ? wart : skinD).pbr(0.5).shade((X, Y) => (Y > r * 0.5 ? tone(wart, 0, 0.1, 0.12) : null))));
    }
    // honeycomb lesions on the flanks, clusters of red boils, a mite or two riding the back
    for (const [dir, r, sd] of [[[1, 0.1, 0.3], 0.13, 0], [[-1, 0.2, -0.3], 0.15, 1], [[0.6, 0.4, -0.8], 0.1, 2], [[-0.7, -0.2, 0.7], 0.09, 0]]) { const q = onSurf(df, [0, 0.56, -0.06], dir); if (q) h.push(lesion2(add3(q.p, mul3(q.n, -0.02)), q.n, r, sd)); }
    for (const dir of [[0.8, 0.5, 0.1], [-0.6, 0.6, 0.4], [0.5, 0.6, -0.6], [-0.9, 0.0, -0.5], [0.9, -0.1, -0.3], [-0.3, 0.8, -0.2]]) { const q = onSurf(df, [0, 0.56, -0.06], dir); if (q) h.push(boilCluster(add3(q.p, mul3(q.n, -0.006)), q.n, 0.026, rnd, 3 + Math.floor(rnd() * 3))); }
    for (let i = 0; i < 10; i++) {
      const x = (rnd() > 0.5 ? 1 : -1) * (0.18 + rnd() * 0.18), z = -0.6 + rnd() * 1.1, y = dropTo(df, x, z);
      if (y == null) continue;
      boil([x, y, z], norm3([x * 2, 1, 0]), 0.022 + rnd() * 0.02, torso.prims, h);
    }
    // the dorsal crest: big keeled scutes down the spine, a row of smaller ones each side
    for (let i = 0; i < 9; i++) {
      const z = 0.62 - i * 0.16, y = dropTo(df, 0, z);
      if (y == null) continue;
      const big = 1 - Math.abs(i - 3.5) / 6;
      h.push(NF((hi) => scute(0.07 + 0.025 * big, 0.08 + 0.08 * big, 0.1, SC, hi).rot(-24, 0, 0).at(0, y - 0.02, z)));
      for (const sx of [1, -1]) { const x = sx * 0.17, yy = dropTo(df, x, z - 0.08); if (yy != null) h.push(Nr(scute(0.035, 0.05 + 0.03 * big, 0.05, tone(SC, 0, 0, -0.04), true).rot(-15, 0, -sx * 30).at(x, yy - 0.01, z - 0.08))); }
    }
    // weed hanging from the flanks
    for (let i = 0; i < 10; i++) {
      const sx = i % 2 ? 1 : -1, z = -0.55 + (i / 10) * 1.0, y = 0.6 + rnd() * 0.1, x = sx * 0.45;
      h.push(L1(H.tube([[x, y, z], [x + sx * 0.03, y - 0.1, z + 0.01], [x + sx * 0.02, y - 0.22 - rnd() * 0.12, z]], [0.008, 0.006, 0.002], 6, 4).color(tone(MOSS, 0, -0.1, -0.06)).pbr(0.9)));
    }
    for (let i = 0; i < 5; i++) { const x = (rnd() - 0.5) * 0.3, z = -0.4 + rnd() * 0.8, y = dropTo(df, x, z); if (y != null) h.push(L1(shroom([x, y - 0.01, z], [x, 1, 0], 0.03 + rnd() * 0.04, 0.022 + rnd() * 0.02, [0xb8783a, 0xc8b8a0, 0x9a6a9a][i % 3], 0xd8d0b0, i % 2 ? 0xf0e8d0 : null))); }
    for (let k = 0; k < 8; k++) h.push(L0(ball(0.009, 5).scale(1, 0.7, 1.4).at((rnd() - 0.5) * 0.7, 0.95 + rnd() * 0.25, -0.5 + rnd()).color(0x141810).pbr(0.3)));   // flies
  }
  // ---------- neck, head and the toad maw ----------
  const NO = [0, 0.64, 0.6];
  const neck = N('neck', 'torso', NO, { rig: 'neck', detail: 0.4 });
  neck.prims.push(sk(S.capsule(NO, [0, 0.64, 0.92], 0.26, 0.22)), sk(S.ellipsoid(0.24, 0.16, 0.2).at(0, 0.5, 0.78).blend(0.06)));
  neck.prims.push(S.ellipsoid(0.2, 0.1, 0.22).at(0, 0.44, 0.78).color(belly).tint(0.12, 12).paint(0.04));
  for (let i = 0; i < 2; i++) { const z = 0.74 + i * 0.14, y = 0.88 - i * 0.02; neck.hard.push(NF((hi) => scute(0.045, 0.1 - i * 0.02, 0.07, SC, hi).rot(-25, 0, 0).at(0, y - 0.03, z))); }
  const HO = [0, 0.66, 0.92];
  const head = N('head', 'neck', HO, { rig: 'head', detail: 0.52 });
  {
    const p = head.prims;
    p.push(sk(S.ellipsoid(0.32, 0.14, 0.28).at(0, 0.7, 1.12)));                                   // broad flat skull
    p.push(sk(S.ellipsoid(0.3, 0.09, 0.16).at(0, 0.66, 1.3).blend(0.07)));                         // the wide upper lip
    p.push(sk(S.ellipsoid(0.22, 0.1, 0.12).at(0, 0.74, 0.98).blend(0.08)));
    for (const sx of [1, -1]) {
      p.push(sk(S.ellipsoid(0.08, 0.07, 0.08).at(sx * 0.19, 0.8, 1.08).blend(0.05)));           // eye turrets
      p.push(sk(S.torus(0.052, 0.014).rot(70, sx * 30, 0).at(sx * 0.2, 0.83, 1.12).blend(0.02)).color(skinD));
      p.push(S.sphere(0.014).at(sx * 0.06, 0.72, 1.42).color(0x1a1408).cut(0.006));             // nostrils
      p.push(S.ellipsoid(0.05, 0.05, 0.03).at(sx * 0.28, 0.7, 0.98).color(skinD).paint(0.01, 0.006));   // eardrums
      head.hard.push(eyeAt([sx * 0.2, 0.84, 1.13], [sx * 0.6, 0.35, 0.75], 0.05, { iris: 0xd8b020, rim: 0x6a4a08, white: 0x3a3a14, slit: true }));
      // brow horns swept back, and a fringe of small spines along the jaw-hinge
      head.hard.push(NF((hi) => H.tube([[sx * 0.2, 0.86, 1.04], [sx * 0.26, 0.92, 0.94], [sx * 0.3, 0.95, 0.82]], [0.03, 0.018, 0.002], hi ? 10 : 4, hi ? 6 : 4).color(BONE_D).pbr(0.5).shade((x, y, z) => mixRgb(rgb(0x4a3a24), rgb(BONE), clamp((0.98 - z) * 4)))));
      for (let k = 0; k < 4; k++) head.hard.push(L1(spike([sx * (0.3 - k * 0.012), 0.66 + k * 0.03, 1.0 - k * 0.05], [sx, 0.3, -0.6], 0.06 - k * 0.008, 0.014, BONE_D, [0, 1, 0], 0.2)));
    }
    p.push(S.ellipsoid(0.31, 0.018, 0.16).at(0, 0.6, 1.24).color(0x2a1e10).paint(0.012, -0.008));   // the lip line
    for (let i = 0; i < 14; i++) { const x = (rnd() - 0.5) * 0.46, z = 0.96 + rnd() * 0.38; p.push(S.sphere(0.01 + rnd() * 0.014).at(x, 0.79 - (z - 1) * 0.25 - Math.abs(x) * 0.25, z).color(wart).pbr(0.5).blend(0.01)); }
    // upper teeth: blunt pegs round the lip
    for (let k = 0; k < 11; k++) { const u = (k - 5) / 5, x = u * 0.26, z = 1.38 - u * u * 0.2; head.hard.push(Nr(spike([x, 0.6, z], [0, -1, 0.15], 0.035, 0.012, TOOTH, [0, 0, 1], 0.1))); }
  }
  const JO = [0, 0.6, 0.98];
  const jaw = N('jaw', 'head', JO, { rig: 'jaw', detail: 0.5 });
  {
    jaw.prims.push(sk(S.ellipsoid(0.3, 0.08, 0.28).at(0, 0.54, 1.14)));
    jaw.prims.push(S.ellipsoid(0.27, 0.05, 0.24).at(0, 0.5, 1.14).color(belly).paint(0.03));
    jaw.prims.push(S.ellipsoid(0.26, 0.02, 0.22).at(0, 0.59, 1.15).color(GUM).pbr(0.3).blend(0.006));
    for (let k = 0; k < 11; k++) { const u = (k - 5) / 5, x = u * 0.25, z = 1.36 - u * u * 0.2; jaw.hard.push(Nr(spike([x, 0.59, z], [0, 1, 0.1], 0.03, 0.011, TOOTH, [0, 0, 1], 0.1))); }
    for (const [x, d] of [[-0.2, 0.12], [-0.04, 0.07], [0.15, 0.14], [0.24, 0.08]]) { const z = 1.38 - Math.abs(x) * 0.6; jaw.hard.push(L1(drip([x, 0.5, z], d, 0.008, 0xa8c070))); }
    for (const sx of [1, -1]) jaw.hard.push(NF((hi) => spike([sx * 0.24, 0.58, 1.24], norm3([sx * 0.35, 1, 0.25]), 0.16, 0.035, BONE, [0, 0, 1], 0.3)));   // tusks jutting from the lower jaw
  }
  const throat = N('throat', 'jaw', [0, 0.46, 1.0], { rig: 'throat', detail: 0.5 });
  throat.prims.push(S.ellipsoid(0.22, 0.1, 0.2).at(0, 0.46, 1.04).color(belly).bump(0.005, 18, 'ridges').tint(0.12, 18).pbr(0.35));
  const tongue = N('tongue', 'jaw', [0, 0.58, 1.0], { rig: 'tongue', detail: 1 });
  tongue.hard.push(H.capsule(0.06, 0.3, 10).rot(90, 0, 0).scale(1, 0.4, 1).at(0, 0.585, 1.14).color(0x9a5a5a).pbr(0.25));
  // the gas it breathes, waiting in the throat (hidden until it attacks)
  for (let k = 0; k < 6; k++) {
    const pp = [0, 0.62, 1.32];
    const g = N(`breath${k}`, 'head', pp, { rig: 'breath', detail: 1 });
    g.hard.push(Nr(puff(0.1, [GAS, tone(GAS, 0.03, -0.1, -0.1), tone(GAS, -0.04, -0.2, 0.05)][k % 3], 0.12, 20 + k).at(...pp)));
  }
  // ---------- legs: splayed and heavy, clawed feet caked in mud ----------
  const fFoot = { len: 0.2, w: 0.075, toes: 4, clawLen: 0.07, claw: 0x2a2418, spread: 0.4, splay: 0.25 };
  const bFoot = { len: 0.24, w: 0.085, toes: 4, clawLen: 0.08, claw: 0x2a2418, spread: 0.38, splay: 0.15 };
  const legs = [
    ['FL', 1, [[0.3, 0.52, 0.46], [0.56, 0.36, 0.52], [0.56, 0.1, 0.56], [0.6, 0, 0.6]], [0.15, 0.11, 0.085], fFoot],
    ['FR', -1, [[0.3, 0.52, 0.46], [0.56, 0.36, 0.52], [0.56, 0.1, 0.56], [0.6, 0, 0.6]], [0.15, 0.11, 0.085], fFoot],
    ['BL', 1, [[0.3, 0.54, -0.58], [0.56, 0.42, -0.42], [0.54, 0.1, -0.62], [0.58, 0, -0.58]], [0.19, 0.12, 0.09], bFoot],
    ['BR', -1, [[0.3, 0.54, -0.58], [0.56, 0.42, -0.42], [0.54, 0.1, -0.62], [0.58, 0, -0.58]], [0.19, 0.12, 0.09], bFoot],
  ];
  for (const [nm, sx, pts, radii, foot] of legs) {
    const lg = addLeg(N, nm, 'torso', sx, pts, radii, sk, { detail: 0.38, foot, muscle: 1.2, clawLod: 1 });
    lg.lo.prims.push(S.ellipsoid(radii[2] * 1.6, 0.08, radii[2] * 2).at(lg.A[0], 0.08, lg.A[2]).color(MUD).tint(0.3, 20).paint(0.04));
  }
  // ---------- tail: a long chain ending in a knobbed bone club ----------
  const tp = [[0, 0.58, -0.78], [0.02, 0.5, -1.08], [0.06, 0.4, -1.38], [0.08, 0.3, -1.66], [0.06, 0.22, -1.92], [0.02, 0.18, -2.14]];
  const tr = [0.24, 0.19, 0.15, 0.11, 0.085, 0.07];
  for (let i = 0; i < tp.length - 1; i++) {
    const a = tp[i], b = tp[i + 1];
    const n = N(`tail${i}`, i ? `tail${i - 1}` : 'torso', a, { rig: 'tail', detail: 0.36 });
    n.prims.push(sk(S.sphere(tr[i]).at(...a)), sk(bone(a, b, tr[i], tr[i + 1]).blend(0.02)));
    n.prims.push(S.capsule(add3(a, [0, -tr[i] * 0.7, 0]), add3(b, [0, -tr[i + 1] * 0.7, 0]), tr[i] * 0.45, tr[i + 1] * 0.45).color(belly).tint(0.1, 12).paint(0.03));
    const d = norm3(sub3(b, a)), e = frameEuler(d, [0, 1, 0]);
    for (const u of [0.25, 0.75]) {
      const c = lerp3(a, b, u), r = lerp(tr[i], tr[i + 1], u);
      n.hard.push(NF((hi) => scute(r * 0.32, r * 0.7, r * 0.45, SC, hi).rot(70, 0, 0).rot(e[0], e[1], e[2]).at(c[0], c[1] + r * 0.8, c[2])));
    }
    if (i === tp.length - 2) {
      // the club: a mace of fused bone
      const C = add3(b, [0, 0.02, -0.08]);
      n.prims.push(S.ellipsoid(0.17, 0.14, 0.2).at(...C).color(mix(SC, BONE, 0.3)).bump(0.02, 9, 'rock').tint(0.25, 10).pbr(0.6).blend(0.05));
      n.prims.push(...[[0.12, 0.06, 0], [-0.12, 0.05, 0.02], [0, 0.12, -0.04], [0.06, -0.07, -0.1], [-0.07, -0.06, -0.08]].map(([x, y, z]) => S.sphere(0.07).at(C[0] + x, C[1] + y, C[2] + z).color(mix(SC, BONE, 0.45)).bump(0.01, 14, 'rock').pbr(0.6).blend(0.04)));
      for (const dd of [[1, 0.3, 0], [-1, 0.3, 0], [0, 1, -0.2], [0.6, -0.4, -0.6], [-0.6, -0.4, -0.6], [0, 0.4, -1], [0.7, 0.7, -0.4], [-0.7, 0.7, -0.4]]) {
        const dn = norm3(dd);
        n.hard.push(Nr(spike(add3(C, [dn[0] * 0.15, dn[1] * 0.12, dn[2] * 0.17]), dn, 0.1, 0.03, BONE, [0, 0, -1], 0.1)));
      }
      n.prims.push(S.ellipsoid(0.12, 0.05, 0.12).at(C[0], C[1] + 0.11, C[2] + 0.04).color(moss).bump(0.01, 30, 'fur').paint(0.03, 0.006));
    }
  }
  // mites riding the wyrm: one astride the shoulders, one clinging to a flank, one capering on the tail
  [[0.0, 0.62, 'torso', 0.055, 1, 0], [-0.3, -0.3, 'torso', 0.05, 2, 0], [0.12, -0.12, 'torso', 0.045, 3, 1]].forEach(([x, z, par, r, sd, yawSide]) => {
    const y = dropTo(df, x, z); if (y == null) return;
    const p = [x, y - 0.01, z], m = N(`mite${sd}`, par, p, { rig: 'mites', detail: 1 });
    m.hard.push(mite(p, yawSide ? 160 : x < 0 ? -50 : 10, r, tone(skin, -0.04, 0.1, 0.1), sd + 40, x < -0.2 ? -25 : 0));
  });
  for (const n of N.nodes) scaleNode(n, GROW.wyrm);
  return { kind: 'plague.wyrm', attack: 'bite', nodes: finish(N.nodes) };
}

/** four-legged heavy walk; returns the gait phase. amp = stride, bend = knee lift */
function walk4(rig, c, base, rate, amp, bend, front) {
  const { R } = base, L = rig.legs || [], Sh = rig.shins || [], k = c.moving ? 1 : 0, gait = c.t * rate + (c.phase || 0);
  for (let i = 0; i < L.length; i++) {
    const fr = i < 2, sg = i === 0 || i === 3 ? 1 : -1;
    const sw = Math.sin(gait) * sg, lift = Math.max(0, Math.cos(gait) * sg);
    R(L[i], -sw * amp * k, 0, 0);
    R(Sh[i], k * lift * (fr ? front : bend) + k * sw * 0.1);
  }
  return gait;
}
function wyrmAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk, dead = c.dead > 0;
  resetAll(rig, inner);
  const k = c.moving && !dead ? 1 : 0, gait = walk4(rig, { ...c, moving: !!k }, base, 3.4, 0.3, 0.55, -0.6);
  const breathe = Math.sin(t * 1.6 + ph);
  // a heavy, rolling stride: the bulk sways side to side, the head bobs against it
  R(rig.torso, breathe * 0.01 + k * Math.abs(Math.sin(gait)) * 0.02, k * Math.sin(gait) * 0.05, k * Math.sin(gait) * 0.06);
  inner.position.y = (k * Math.abs(Math.cos(gait)) * 0.025 + breathe * 0.004) * s;
  let nx = breathe * 0.02 + k * Math.sin(gait * 2) * 0.04, hx = 0, hy = Math.sin(t * 0.6 + ph) * 0.12 * (1 - k), jaw = 0.03 + 0.03 * Math.max(0, breathe), throat = 1 + 0.12 * Math.max(0, Math.sin(t * 1.9 + ph));
  (rig.tail || []).forEach((seg, i) => R(seg, Math.sin(t * 1.1 + ph - i * 0.6) * 0.025, Math.sin(t * (k ? 3.4 : 1.2) + ph - i * 0.7) * (0.07 + 0.05 * k) * (1 + i * 0.15), 0));
  hide(rig.breath);
  (rig.mites || []).forEach((m, i) => (dead ? shed(m, ease(c.dead * 1.8 - i * 0.1), (i - 1) * 0.4, -0.2, 0.15, 0.8, 2, 1.5) : R(m, Math.sin(t * 5 + i * 2.1) * 0.1, Math.sin(t * 1.7 + i * 1.3) * 0.4, Math.sin(t * 6.3 + i) * 0.08 + k * Math.sin(gait * 2 + i) * 0.12)));
  if (!dead) {
    if (a >= 0) {
      // it rears and fills its throat, then thrusts the maw forward and pours out the gas
      nx = keys(a, [[0, 0], [0.25, -0.35], [0.42, 0.12], [0.85, 0.08], [1, 0]]);
      hx = keys(a, [[0, 0], [0.25, -0.15], [0.42, 0.05], [1, 0]]);
      jaw = keys(a, [[0, 0.03], [0.25, 0.15], [0.4, 0.62], [0.82, 0.55], [1, 0.03]]);
      throat = keys(a, [[0, 1], [0.25, 1.55], [0.4, 1.3], [0.8, 0.9], [1, 1]]);
      R(rig.torso, keys(a, [[0, 0], [0.25, -0.08], [0.42, 0.05], [1, 0]]), 0, 0);
      inner.position.z = keys(a, [[0, 0], [0.25, -0.05], [0.42, 0.06], [1, 0]]) * s;
      (rig.breath || []).forEach((g, i) => {
        const u = (a - 0.36) / 0.42 - i * 0.16;
        if (u <= 0 || u >= 1) return;
        const r = g.userData.rest;
        g.position.set(r[3] + Math.sin(i * 2.1 + u * 3) * 0.16 * u, r[4] - 0.1 * u + Math.cos(i * 1.3) * 0.08 * u, r[5] + 1.6 * u);
        g.scale.setScalar(Math.max(0.001, (0.5 + 3.2 * u) * Math.sin(Math.min(1, u * 1.1) * Math.PI) ** 0.5));
        g.rotation.set(u * 2 + i, u * 3, i * 0.7);
      });
    }
    R(rig.neck, nx, hy * 0.5); R(rig.head, hx + nx * 0.4, hy * 0.5); R(rig.jaw, jaw);
    if (one(rig.throat)) one(rig.throat).scale.set(throat, throat * 1.1, throat);
    if (one(rig.tongue)) R(one(rig.tongue), -jaw * 0.3);
    return;
  }
  // it slumps, rolls onto its flank, the jaw falls slack, the tail goes limp
  const f = Math.min(1, c.dead * 1.3), e = ease(f);
  (rig.legs || []).forEach((l, i) => R(l, (i < 2 ? -0.3 : 0.3) * e, 0, (i % 2 ? -1 : 1) * 0.5 * e));
  (rig.shins || []).forEach((l) => R(l, 0.6 * e));
  inner.rotation.z = e * Math.PI * 0.46 * ((ph * 7) % 2 > 1 ? 1 : -1);
  inner.position.y = (e * 0.3 - Math.max(0, c.dead - 0.9) * 0.4) * s;
  R(rig.neck, 0.2 * e, 0.3 * e); R(rig.head, 0.2 * e); R(rig.jaw, 0.35 * e);
  (rig.tail || []).forEach((seg, i) => R(seg, 0.05 * e, 0.12 * e * (i % 2 ? 1 : -1), 0));
}

// =====================================================================================
//  BILE-THROWER: a worm-eaten timber catapult bound in rusted chain, and its fever-thrall crew
// =====================================================================================
/** a solid plank wheel on the origin, axle along X */
function plankWheel(R, w, wood, ironC, seed) {
  const out = [];
  out.push(NF((hi) => H.cyl(R - 0.02, R - 0.02, w, hi ? 18 : 8).rot(0, 0, 90).color(wood).pbr(0.88).shade(hi ? (x, y, z) => wormwood(wood, seed)(z * 0.3, y, x) : null)));
  out.push(NF((hi) => H.torus(R - 0.012, 0.018, hi ? 22 : 8, 4).rot(0, 90, 0).color(ironC).pbr(0.6, 0.6).shade(hi ? rusty(ironC, RUST, 30, 0.8) : null)));
  for (const sx of [1, -1]) {
    out.push(Nr(box(0.012, R * 1.8, 0.03).at(sx * w * 0.52, 0, 0).color(tone(wood, 0, 0, -0.08)).pbr(0.85)), Nr(box(0.012, 0.03, R * 1.8).at(sx * w * 0.52, 0, 0).color(tone(wood, 0, 0, -0.08)).pbr(0.85)));
    out.push(NF((hi) => H.cyl(R * 0.22, R * 0.26, 0.03, hi ? 10 : 5).rot(0, 0, 90).at(sx * (w * 0.5 + 0.012), 0, 0).color(ironC).pbr(0.55, 0.65)));
  }
  for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; out.push(L0(stud(0.009).at(w * 0.52, Math.cos(a) * (R - 0.04), Math.sin(a) * (R - 0.04)).color(RUST_L).pbr(0.5, 0.7))); }
  return out;
}
/** chain wrapped round a timber: n turns at c, around axis dir, radius r */
function chainWrap(c, dir, r, turns, color, lod = 1) {
  const d = norm3(dir), side = norm3(len3(cross3(d, [0, 1, 0])) > 0.1 ? cross3(d, [0, 1, 0]) : [1, 0, 0]), up = cross3(side, d), out = [], pts = [];
  const n = Math.round(turns * 10);
  for (let i = 0; i < n; i++) {
    const a = (i / 10) * Math.PI * 2, along = (i / n - 0.5) * 0.06 * turns;
    const p = add3(add3(c, mul3(d, along)), add3(mul3(side, Math.cos(a) * r), mul3(up, Math.sin(a) * r)));
    const tg = add3(mul3(side, -Math.sin(a)), mul3(up, Math.cos(a)));
    pts.push(p);
    out.push(orient(H.torus(0.014, 0.0045, 6, 3).scale(0.75, 1.25, 1).rot(0, i % 2 ? 90 : 0, 0), p, tg).color(i % 4 ? color : RUST_L).pbr(0.6, 0.6).lod(0));
  }
  if (lod >= 1) out.push(H.tube(pts, 0.007, n, 3).color(color).pbr(0.6, 0.6).from(1).lod(lod));
  return out;
}
/** a ball of filth: lumpy, dripping, flecked with glowing bile */
function filthBall(p, r, glow, hi = true) {
  const g = cached(`filth${hi}`, () => {
    const geo = new THREE.SphereGeometry(1, hi ? 14 : 6, hi ? 10 : 4), q = geo.attributes.position;
    for (let i = 0; i < q.count; i++) { const k = 0.8 + 0.38 * noise3(q.getX(i) * 2.2 + 4, q.getY(i) * 2.2, q.getZ(i) * 2.2); q.setXYZ(i, q.getX(i) * k, q.getY(i) * k, q.getZ(i) * k); }
    geo.computeVertexNormals();
    return geo;
  });
  const a = rgb(0x2e2814), b = rgb(0x5a5424), gl = rgb(glow), bo = rgb(BONE_D);
  const out = [H.geo(g).scale(r).at(...p).color(0x4a4a20).pbr(0.35, 0).shade(hi ? (x, y, z) => { const n = noise3(x * 9 + 1, y * 9, z * 9); return n > 0.8 ? gl : n < 0.16 ? bo : mixRgb(a, b, n); } : null)];
  if (hi) for (const [x, z, l] of [[0.3, 0.2, 0.9], [-0.4, -0.1, 0.6], [0.05, -0.5, 1.2]]) out.push(drip([p[0] + x * r, p[1] - r * 0.7, p[2] + z * r], l * r, r * 0.12, mix(glow, 0x5a6a2a, 0.5)).lod(1));
  return out;
}

/**
 * One fever-thrall, authored at the origin facing +Z (local frame). Adds nodes under `parent` with the given world
 * position and yaw. Returns the root node. o: skin, cloth, iron, role ('crank' | 'load'), seed
 */
function addThrall(N, id, parent, at, yaw, o) {
  const skin = o.skin, cloth = o.cloth, rnd = rng(o.seed), skD = tone(skin, 0.02, -0.05, -0.12), sore = 0x8a3a2a;
  const sk = (q) => q.color(skin).tint(0.22, 18).pbr(0.6);
  const rag = (q) => q.color(cloth).bump(0.003, 60, 'weave').tint(0.3, 14).pbr(0.95);
  const root = N(`${id}`, parent, [0, 0, 0], { pos: at, rot: [0, yaw, 0], rig: 'crew', detail: 0.6 });
  // ragged kilt hung from the hips
  root.hard.push(NF((hi) => H.lathe(hi ? [[0.095, 0.56], [0.12, 0.5], [0.135, 0.42], [0.15, 0.34]] : [[0.095, 0.56], [0.15, 0.34]], hi ? 12 : 6, false).color(cloth).pbr(0.95)
    .shade(hi ? (x, y, z) => { const a = Math.atan2(z, x), tear = Math.sin(a * 7) * 0.5 + Math.sin(a * 13) * 0.3; return y < 0.36 + tear * 0.03 ? tone(cloth, 0, 0, -0.18) : noise3(x * 40, y * 40, z * 40) > 0.7 ? 0x2a2418 : null; } : null)));
  root.prims.push(rag(S.ellipsoid(0.11, 0.06, 0.08).at(0, 0.52, 0)));
  root.prims.push(S.torus(0.105, 0.014).at(0, 0.55, 0).color(0x6a5a3a).pbr(0.9).blend(0.01));        // rope belt
  const T = N(`${id}T`, `${id}`, [0, 0.52, 0], { rig: 'crewTorso', detail: 0.62 });
  {
    const p = T.prims;
    p.push(sk(S.ellipsoid(0.1, 0.09, 0.075).at(0, 0.6, 0.01)));                                     // the fever-swollen gut
    p.push(sk(S.ellipsoid(0.12, 0.08, 0.07).at(0, 0.71, -0.005).blend(0.04)));                          // chest, gaunt
    p.push(...S.mirrorX([sk(S.sphere(0.045).at(0.12, 0.75, -0.01).blend(0.03))]));
    p.push(sk(S.capsule([0, 0.76, -0.01], [0, 0.82, 0.0], 0.035).blend(0.02)));
    for (let i = 0; i < 6; i++) { const a = rnd() * Math.PI * 2, y = 0.58 + rnd() * 0.18; p.push(S.sphere(0.012 + rnd() * 0.008).at(Math.cos(a) * 0.1, y, Math.sin(a) * 0.08).color(i % 2 ? sore : BOIL).pbr(0.3).paint(0.006, 0.004)); }
    p.push(rag(S.box(0.05, 0.3, 0.18, 0.01).rot(0, 0, 35).at(0.03, 0.66, 0).paint(0.006, 0.004)));       // a rag sash
    T.hard.push(boilCluster([-0.04, 0.7, -0.07], [0, 0.2, -1], 0.012, rnd, 3));
    // a scrap pauldron on one shoulder, rusted
    T.hard.push(NF((hi) => H.lathe([[0.001, 0.05], [0.04, 0.045], [0.065, 0.02], [0.07, -0.02], [0.001, -0.02]], hi ? 9 : 5).rot(0, 0, -30).at(0.13, 0.77, 0).color(RUST).pbr(0.6, 0.6).shade(hi ? rusty(0x4a4440, RUST, 40) : null)));
  }
  const Hd = N(`${id}H`, `${id}T`, [0, 0.82, 0], { rig: 'crewHead', detail: 0.8 });
  {
    const p = Hd.prims;
    p.push(sk(S.ellipsoid(0.058, 0.068, 0.062).at(0, 0.875, 0.005)));
    p.push(sk(S.ellipsoid(0.04, 0.03, 0.035).at(0, 0.842, 0.035).blend(0.02)));
    p.push(...S.mirrorX([S.sphere(0.014).at(0.022, 0.885, 0.055).color(0x1a1008).cut(0.006)]));
    for (const sx of [1, -1]) Hd.hard.push(L1(H.sphere(0.008, 6).at(sx * 0.022, 0.884, 0.054).color(0xd8d060).glow(0.4)));
    p.push(S.ellipsoid(0.025, 0.006, 0.01).at(0, 0.848, 0.06).color(0x2a1010).cut(0.004));
    p.push(S.sphere(0.012).at(-0.035, 0.9, 0.045).color(sore).paint(0.005, 0.004));
    if (o.role === 'crank') p.push(rag(S.ellipsoid(0.068, 0.06, 0.07).at(0, 0.9, -0.012).blend(0.006)));       // a rag hood
    else Hd.hard.push(NF((hi) => H.lathe([[0.001, 0.05], [0.04, 0.045], [0.065, 0.015], [0.07, -0.01], [0.075, -0.015], [0.001, -0.015]], hi ? 10 : 5).at(0, 0.9, 0).color(RUST).pbr(0.6, 0.6).shade(hi ? rusty(0x4a4440, RUST, 40) : null)));
  }
  for (const sx of [1, -1]) {
    const X = sideX(sx), Sh = X([0.125, 0.755, -0.01]), El = X([0.15, 0.62, 0.02]), Wr = X([0.15, 0.5, 0.06]);
    const A = N(`${id}A${sx > 0 ? 'L' : 'R'}`, `${id}T`, Sh, { rig: 'crewArms', detail: 0.6, minRes: 20 });
    A.prims.push(sk(S.capsule(Sh, El, 0.03, 0.025)), sk(S.sphere(0.034).at(...Sh).blend(0.015)));
    const F = N(`${id}F${sx > 0 ? 'L' : 'R'}`, `${id}A${sx > 0 ? 'L' : 'R'}`, El, { rig: 'crewFore', detail: 0.6, minRes: 20 });
    F.prims.push(sk(S.capsule(El, Wr, 0.025, 0.02)), sk(S.ellipsoid(0.022, 0.03, 0.016).at(Wr[0], Wr[1] - 0.025, Wr[2]).blend(0.01)).color(skD));
    F.prims.push(rag(S.torus(0.026, 0.008).at(...lerp3(El, Wr, 0.6)).blend(0.004)));
    if (o.role === 'load' && sx < 0) F.hard.push(filthBall([-0.11, 0.44, 0.09], 0.06, o.glow, true).map((q) => q.lod(1)), filthBall([-0.11, 0.44, 0.09], 0.06, o.glow, false).map((q) => q.from(2)));
  }
  for (const sx of [1, -1]) {
    const X = sideX(sx), Hp = X([0.06, 0.5, 0]), Kn = X([0.065, 0.27, 0.02]), Ft = X([0.065, 0.04, 0.0]);
    const L = N(`${id}L${sx > 0 ? 'L' : 'R'}`, `${id}`, Hp, { rig: 'crewLegs', detail: 0.55, minRes: 20 });
    L.prims.push(sk(S.capsule(Hp, Kn, 0.04, 0.03)), sk(S.capsule(Kn, Ft, 0.03, 0.022).blend(0.015)));
    L.prims.push(rag(S.capsule(add3(Kn, [0, -0.06, 0]), add3(Ft, [0, 0.03, 0]), 0.034, 0.028).blend(0.01)).color(tone(cloth, 0.02, -0.1, -0.1)));   // leg-wraps
    L.prims.push(S.ellipsoid(0.03, 0.022, 0.055).at(Ft[0], 0.022, Ft[2] + 0.03).color(0x3a2a1a).pbr(0.9).blend(0.012));
  }
  return root;
}

function bileThrower(def, o = {}) {
  const WOOD = num(o.wood, 0x5a4a32), IRN = num(o.iron, 0x3a3430), GLOW = num(o.glow, BILE), CS = num(o.skin, 0x9aa06a), CL = num(o.cloth, 0x5a5236);
  const WD = tone(WOOD, 0, 0, -0.07), rnd = rng(hashStr((def.id || 'cat') + ':cat'));
  const crewN = o.crew === 0 ? 0 : 2;
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const Y0 = 0.3;                                         // rail height (centre of the side beams)
  const fr = N('frame', 'root', [0, 0, 0], { rig: 'body', detail: 1 });
  const h = fr.hard;
  // ---------- the frame ----------
  for (const sx of [1, -1]) {
    h.push(NF((hi) => woodP(bar([sx * 0.3, Y0, -0.82], [sx * 0.3, Y0, 0.74], 0.09, 0.1, [1, 0, 0]), WOOD, sx * 3)));
    h.push(Nr(woodP(bar([sx * 0.3, Y0 + 0.08, -0.6], [sx * 0.3, Y0 + 0.08, 0.5], 0.06, 0.05, [1, 0, 0]), WD, sx * 5)));    // a doubled rail
    // the A-frame: posts from the rail up to the crossbar
    const top = [sx * 0.3, 1.04, -0.04];
    h.push(NF((hi) => woodP(bar([sx * 0.3, Y0, -0.34], top, 0.075, 0.075, [1, 0, 0]), WOOD, sx * 7)));
    h.push(NF((hi) => woodP(bar([sx * 0.3, Y0, 0.52], top, 0.075, 0.075, [1, 0, 0]), WD, sx * 9)));
    h.push(Nr(woodP(bar([sx * 0.3, 0.62, -0.2], [sx * 0.3, 0.62, 0.3], 0.05, 0.05, [1, 0, 0]), WD, sx * 11)));        // a brace
    for (const z of [-0.6, 0.55]) h.push((chainWrap([sx * 0.3, Y0, z], [0, 0, 1], 0.07, 2.2, IRN)));
    h.push((chainWrap([sx * 0.3, 0.8, 0.3], sub3(top, [sx * 0.3, Y0, 0.52]), 0.05, 1.6, IRN)));
    // iron straps and nails
    for (const z of [-0.78, -0.2, 0.25, 0.7]) h.push(Nr(ironP(box(0.1, 0.11, 0.025).at(sx * 0.3, Y0, z), IRN)));
    for (let k = 0; k < 6; k++) h.push(L0(stud(0.009).at(sx * 0.352, Y0 + (k % 2 ? 0.03 : -0.03), -0.7 + k * 0.27).color(RUST_L).pbr(0.5, 0.7)));
    // the torsion-skein winding collars, ratchet and pawl
    h.push(NF((hi) => ironP(H.cyl(0.11, 0.11, 0.04, hi ? 14 : 6).rot(0, 0, 90).at(sx * 0.37, Y0 + 0.04, -0.15), IRN)));
    for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; h.push(L1(spikeAt([sx * 0.37, Y0 + 0.04 + Math.cos(a) * 0.11, -0.15 + Math.sin(a) * 0.11], [0, Math.cos(a), Math.sin(a)], 0.03, 0.012, 3).color(RUST).pbr(0.6, 0.6))); }
    h.push(L1(ironP(bar([sx * 0.4, Y0 + 0.22, -0.15], [sx * 0.4, Y0 + 0.14, -0.05], 0.015, 0.02), IRN)));
  }
  // cross-beams, the crossbar the arm strikes, and the padding of filthy sacking on it
  for (const z of [-0.76, -0.42, 0.18, 0.66]) h.push(NF((hi) => woodP(bar([-0.34, Y0 - 0.01, z], [0.34, Y0 - 0.01, z], 0.08, 0.08, [0, 0, 1]), z > 0 ? WD : WOOD, z * 10)));
  h.push(NF((hi) => woodP(bar([-0.36, 1.04, -0.04], [0.36, 1.04, -0.04], 0.1, 0.1, [0, 0, 1]), WOOD, 13)));
  h.push(Nr(H.cyl(0.075, 0.075, 0.3, 10).rot(0, 0, 90).at(0, 1.02, -0.09).color(0x6a6040).pbr(0.95).shade((x, y, z) => (noise3(x * 30, y * 30, z * 30) > 0.62 ? 0x3a3a22 : null))));
  // the torsion skein: a bundle of rope and gut twisted between the rails
  h.push(NF((hi) => H.cyl(0.085, 0.085, 0.56, hi ? 14 : 6).rot(0, 0, 90).at(0, Y0 + 0.04, -0.15).color(0x7a6a44).pbr(0.95).shade(hi ? (x, y, z) => ((Math.atan2(z, y) * 3 + x * 60) % 1 < 0.3 ? 0x4a3e28 : null) : null)));
  // skulls nailed to the front beam, a plague-bell hung from the crossbar
  for (const x of [-0.18, 0.0, 0.18]) {
    h.push(Nr(H.sphere(0.045, 10).scale(1, 0.95, 1.05).at(x, Y0 + 0.05, 0.72).color(BONE).pbr(0.55)));
    h.push(L1(H.sphere(0.012, 6).at(x - 0.016, Y0 + 0.055, 0.76).color(0x120a08)), L1(H.sphere(0.012, 6).at(x + 0.016, Y0 + 0.055, 0.76).color(0x120a08)));
    h.push(L1(H.box(0.04, 0.018, 0.03, 0.004).at(x, Y0 + 0.015, 0.75).color(BONE_D).pbr(0.55)));
  }
  h.push(...L1(bellPiece([0.24, 0.94, 0.0], 0.04, BRONZE)), ...L1(chain([0.24, 0.99, -0.02], [0.24, 0.94, 0.0], 0.01, IRN)));
  // the windlass at the back: a drum between the rails, its hook hanging
  h.push(NF((hi) => woodP(H.cyl(0.06, 0.06, 0.6, hi ? 12 : 6).rot(0, 0, 90).at(0, Y0 + 0.14, -0.7), WD, 17)));
  for (const sx of [1, -1]) h.push(Nr(woodP(bar([sx * 0.3, Y0, -0.7], [sx * 0.3, Y0 + 0.16, -0.7], 0.06, 0.06), WD, 19 + sx)));
  h.push(L1(chain([0.0, Y0 + 0.14, -0.66], [0.0, Y0 + 0.1, -0.85], 0.013, IRN)), L1(spikeAt([0, Y0 + 0.1, -0.86], [0, -0.5, -1], 0.06, 0.012, 4).color(RUST)));
  // ammunition: a heap of filth balls in a crude crate on the front of the frame
  h.push(Nr(woodP(box(0.36, 0.08, 0.2).at(0, Y0 + 0.08, 0.44), WD, 23)));
  for (const [x, y, z, r] of [[-0.1, 0.17, 0.44, 0.065], [0.04, 0.17, 0.46, 0.06], [0.14, 0.17, 0.42, 0.055], [-0.03, 0.24, 0.43, 0.06]]) h.push(...filthBall([x, Y0 + y, z], r, GLOW, true).map((q) => q.near()), Fr(filthBall([x, Y0 + y, z], r, GLOW, false)));
  // rot: moss on the timbers, bracket fungus, filth dripping off the frame
  for (let i = 0; i < 8; i++) {
    const sx = i % 2 ? 1 : -1, z = -0.7 + rnd() * 1.3;
    h.push(L1(bracket([sx * 0.35, Y0 - 0.02 + rnd() * 0.04, z], [sx, 0.1, 0], 0.03 + rnd() * 0.02, [0xb8a070, 0x8a6a3a, 0xc8b890][i % 3])));
  }
  for (let i = 0; i < 6; i++) { const sx = i % 2 ? 1 : -1, z = -0.6 + rnd() * 1.2; h.push(L1(H.sphere(0.04, 6).scale(1.3, 0.35, 1.8).at(sx * 0.3, Y0 + 0.055, z).color(MOSS).pbr(0.95))); }
  for (let i = 0; i < 5; i++) { const x = (rnd() - 0.5) * 0.6, z = -0.5 + rnd(); h.push(L1(drip([x, Y0 - 0.05, z], 0.04 + rnd() * 0.06, 0.008, mix(GLOW, 0x5a6a2a, 0.5)))); }
  // a ragged standard at the back: a pole, a tattered cloth with the three-spot sigil
  h.push(Nr(woodP(rod([-0.3, Y0 + 0.05, -0.8], [-0.3, 1.32, -0.84], 0.015, 6), WD, 29)));
  h.push(Nr(H.sheet(0.24, 0.34, 6, 6, (u, v) => [0, 0, Math.sin(u * 3 + v) * 0.03]).at(-0.3 + 0.12, 1.12, -0.84).color(0x6a6a3a).pbr(0.95)
    .shade((x, y) => { const d = [[0, 0.05], [-0.04, -0.03], [0.04, -0.03]].some(([a, b]) => Math.hypot(x - a, y - b) < 0.03); return d ? 0x2a2a14 : y < -0.12 + Math.sin(x * 60) * 0.03 ? 0x3a3a20 : null; })));
  h.push(L1(H.sphere(0.03, 8).at(-0.3, 1.34, -0.84).color(BONE).pbr(0.55)));

  // a rusted pot of bile slung from the rail, for dipping the shot
  {
    const V = [0.47, Y0 - 0.04, -0.42];
    h.push(NF((hi) => H.lathe(hi ? [[0.001, -0.09], [0.06, -0.085], [0.09, -0.04], [0.095, 0.03], [0.085, 0.07], [0.095, 0.08], [0.08, 0.085], [0.07, 0.05], [0.001, 0.05]] : [[0.001, -0.09], [0.095, -0.02], [0.09, 0.08], [0.001, 0.05]], hi ? 14 : 6)
      .at(...V).color(RUST).pbr(0.6, 0.6).shade(hi ? rusty(0x4a4038, RUST, 30, 0.7) : null)));
    h.push(Nr(H.cyl(0.075, 0.075, 0.01, 12).at(V[0], V[1] + 0.06, V[2]).color(GLOW).glow(0.8)));
    h.push(L1(ironP(H.torus(0.07, 0.006, 10, 3, Math.PI).rot(0, 90, 0).at(V[0], V[1] + 0.08, V[2]), IRN)));
    h.push(L1(chain([0.34, Y0 + 0.02, -0.42], [V[0], V[1] + 0.15, V[2]], 0.01, IRN)));
    for (const [x, z, l] of [[0.07, 0.02, 0.09], [-0.04, 0.06, 0.06], [0.0, -0.07, 0.12]]) h.push(L1(drip([V[0] + x, V[1] + 0.07, V[2] + z], l, 0.008, mix(GLOW, 0x5a6a2a, 0.3)).glow(0.4)));
    for (let k = 0; k < 3; k++) h.push(L0(H.sphere(0.012 + k * 0.004, 6).at(V[0] + (k - 1) * 0.03, V[1] + 0.065, V[2] + (k % 2) * 0.02).color(mix(GLOW, 0xf0f0a0, 0.3)).glow(0.6)));
  }
  // mites: one sat astride the crossbar by the bell, one hugging a ball in the ammunition heap
  [[[-0.12, 1.09, -0.04], 10, 0.05, 1, 0], [[0.16, Y0 + 0.2, 0.5], 30, 0.045, 2, 15]].forEach(([p, yaw, r, sd, pitch]) => {
    const m = N(`mite${sd}`, 'frame', p, { rig: 'mites', detail: 1 });
    m.hard.push(mite(p, yaw, r, 0x8aa04a, sd + 60, pitch));
  });

  // ---------- wheels ----------
  [[0.41, -0.5], [-0.41, -0.5], [0.41, 0.46], [-0.41, 0.46]].forEach(([x, z], i) => {
    const w = N(`wheel${i}`, 'root', [x, 0.23, z], { rig: 'wheels', detail: 1 });
    w.hard.push(flat(plankWheel(0.23, 0.07, WOOD, IRN, i)).map((q) => q.at(x, 0.23, z)));
  });
  for (const z of [-0.5, 0.46]) h.push(Nr(ironP(H.cyl(0.025, 0.025, 0.9, 8).rot(0, 0, 90).at(0, 0.23, z), IRN)), Nr(woodP(box(0.62, 0.06, 0.08).at(0, 0.23 + 0.03, z), WD, z * 7)));

  // ---------- the throwing arm, cocked back, its bucket full ----------
  const PV = [0, Y0 + 0.04, -0.15], dir = norm3([0, 0.1, -1]), L = 0.98, END = add3(PV, mul3(dir, L));
  const beam = N('beam', 'frame', PV, { rig: 'beam', detail: 1 });
  {
    const b = beam.hard;
    b.push(NF((hi) => woodP(orient(H.cyl(0.032, 0.05, L + 0.14, hi ? 8 : 5).at(0, (L + 0.14) / 2 - 0.14, 0), PV, dir, [0, 1, 0]), WOOD, 31)));
    for (const u of [0.2, 0.5, 0.82]) b.push(Nr(ironP(orient(H.torus(0.046 - u * 0.012, 0.009, 10, 4).rot(90, 0, 0), add3(PV, mul3(dir, L * u)), dir), IRN)));
    b.push((chainWrap(add3(PV, mul3(dir, L * 0.36)), dir, 0.05, 1.8, IRN)));
    // the bucket: an iron-bound wooden bowl, open upward
    const bowl = add3(END, [0, 0.03, 0]);
    b.push(NF((hi) => H.lathe(hi ? [[0.001, -0.04], [0.08, -0.035], [0.12, 0.0], [0.13, 0.05], [0.115, 0.06], [0.1, 0.02], [0.06, -0.01], [0.001, -0.015]] : [[0.001, -0.04], [0.13, 0.0], [0.12, 0.06], [0.001, 0.0]], hi ? 14 : 6).at(...bowl).color(WD).pbr(0.85).shade(hi ? wormwood(WD, 37) : null)));
    b.push(Nr(ironP(H.torus(0.128, 0.01, 14, 4).rot(90, 0, 0).at(bowl[0], bowl[1] + 0.045, bowl[2]), IRN)));
    b.push(L1(drip(add3(bowl, [0.06, -0.03, 0.02]), 0.08, 0.009, mix(GLOW, 0x5a6a2a, 0.4))), L1(drip(add3(bowl, [-0.05, -0.03, -0.04]), 0.05, 0.008, mix(GLOW, 0x5a6a2a, 0.4))));
    const shot = N('shot', 'beam', add3(bowl, [0, 0.08, 0]), { rig: 'shot', detail: 1 });
    shot.hard.push(...filthBall(add3(bowl, [0, 0.08, 0]), 0.1, GLOW, true).map((q) => q.near()), Fr(filthBall(add3(bowl, [0, 0.08, 0]), 0.1, GLOW, false)));
  }
  // ---------- the windlass crank ----------
  const CK = [-0.36, Y0 + 0.14, -0.7];
  const crank = N('crank', 'frame', CK, { rig: 'crank', detail: 1 });
  crank.hard.push(Nr(ironP(H.cyl(0.02, 0.02, 0.06, 6).rot(0, 0, 90).at(CK[0] - 0.02, CK[1], CK[2]), IRN)), NF((hi) => ironP(bar([CK[0] - 0.05, CK[1], CK[2]], [CK[0] - 0.05, CK[1] + 0.14, CK[2]], 0.02, 0.02), IRN)), Nr(woodP(rod([CK[0] - 0.05, CK[1] + 0.14, CK[2]], [CK[0] - 0.13, CK[1] + 0.14, CK[2]], 0.014, 6), WD, 41)));

  // ---------- the crew ----------
  if (crewN) {
    addThrall(N, 'crew0', 'root', [-0.58, 0, -0.66], 90, { skin: CS, cloth: CL, role: 'crank', seed: hashStr(def.id || 'c') + 1, glow: GLOW });
    addThrall(N, 'crew1', 'root', [0.6, 0, 0.12], -70, { skin: tone(CS, 0.02, -0.04, -0.04), cloth: tone(CL, 0.04, 0, 0.06), role: 'load', seed: hashStr(def.id || 'c') + 2, glow: GLOW });
  }
  // the engine is laid out small and enlarged here; the crew keep (nearly) a man's size
  for (const n of N.nodes) {
    if (n.name === 'root') continue;
    if (!n.name.startsWith('crew')) scaleNode(n, 1.4);
    else if (n.pos) { scaleNode(n, 1.12, true); n.pos = mul3(n.pos, 1.4); } else scaleNode(n, 1.12);
  }
  return { kind: 'plague.catapult', attack: 'shoot', nodes: finish(N.nodes) };
}

function catapultAnim(rig, inner, c, base) {
  const { R, keys } = base, t = c.t, ph = c.phase || 0, a = c.atk, dead = c.dead > 0, s = inner.scale.y || 1;
  resetAll(rig, inner);
  const k = c.moving && !dead ? 1 : 0;
  // a slow, creaking roll
  (rig.wheels || []).forEach((w) => R(w, k * t * 2.4));
  const CR = rig.crew || [], CT = rig.crewTorso || [], CH = rig.crewHead || [], CA = rig.crewArms || [], CF = rig.crewFore || [], CL = rig.crewLegs || [];
  let beam = Math.sin(t * 0.9 + ph) * 0.006, crank = 0, shotK = 1, rock = 0;
  if (a >= 0 && !dead) {
    beam = keys(a, [[0, 0], [0.16, -0.04], [0.22, 1.5], [0.27, 1.38], [0.32, 1.46], [0.5, 1.44], [0.92, 0.02], [1, 0]]);
    crank = keys(a, [[0, 0], [0.5, 0], [0.92, 9.5], [1, 9.5]]);
    shotK = a < 0.21 || a > 0.9 ? 1 : 0;
    rock = keys(a, [[0, 0], [0.2, 0], [0.24, -0.05], [0.3, 0.025], [0.38, 0], [1, 0]]);
  }
  R(one(rig.beam), beam);
  R(one(rig.crank), crank);
  (rig.mites || []).forEach((m, i) => (dead ? shed(m, ease(c.dead * 2 - i * 0.2), (i ? 1 : -1) * 0.25, -0.5, 0.2, 1, 2, 1.4)
    : R(m, Math.sin(t * 5 + i * 2.1) * 0.08 + (a >= 0 ? keys(a, [[0, 0], [0.2, 0], [0.26, -0.5], [0.4, 0.2], [0.6, 0], [1, 0]]) : 0), Math.sin(t * 1.7 + i * 1.3) * 0.35, Math.sin(t * 6.3 + i) * 0.08)));
  const shot = one(rig.shot);
  if (shot) shot.scale.setScalar(Math.max(0.001, shotK));
  if (!dead) {
    inner.rotation.x = rock;
    inner.position.y = (Math.max(0, -rock) * 0.3 + k * Math.abs(Math.sin(t * 4.8)) * 0.006) * s;
    for (let i = 0; i < CR.length; i++) {
      const gait = t * 7 + ph + i * 1.7, twitch = Math.sin(t * 13 + i * 5) * Math.max(0, Math.sin(t * 0.7 + i * 2)) * 0.12;
      R(CT[i], Math.sin(t * 1.5 + i) * 0.03 + k * 0.18, 0, 0);
      R(CH[i], twitch * 0.5 + 0.06, twitch, twitch * 0.4);
      for (const sd of [0, 1]) { const sg = sd ? -1 : 1; R(CL[i * 2 + sd], -k * Math.sin(gait) * 0.5 * sg); }
      CR[i].position.y += k * Math.abs(Math.sin(gait)) * 0.012;
      if (k) {
        // pushing the engine along
        for (const sd of [0, 1]) { R(CA[i * 2 + sd], -1.2, 0, 0); R(CF[i * 2 + sd], -0.5); }
        continue;
      }
      if (i === 0) {
        // the crank-man: hands on the handle, working it round as the arm is wound back down
        const ang = crank + 0.4;
        for (const sd of [0, 1]) { R(CA[i * 2 + sd], -0.9 + Math.sin(ang) * 0.35, 0, (sd ? 1 : -1) * 0.25); R(CF[i * 2 + sd], -0.7 - Math.cos(ang) * 0.35); }
        R(CT[i], 0.12 + (a >= 0 ? Math.sin(crank) * 0.08 : 0));
      } else {
        // the loader cradles a fresh ball and heaves it up when the bucket comes back down
        const lift = a >= 0 ? keys(a, [[0, 0], [0.7, 0], [0.88, 1], [0.96, 0.4], [1, 0]]) : 0;
        for (const sd of [0, 1]) { R(CA[i * 2 + sd], -0.75 - lift * 1.2, 0, (sd ? 1 : -1) * 0.18); R(CF[i * 2 + sd], -0.9 + lift * 0.5); }
        R(CT[i], 0.08 - lift * 0.15);
        if (a >= 0) R(CH[i], keys(a, [[0, 0], [0.22, -0.4], [0.4, -0.3], [0.6, 0], [1, 0]]), 0, 0);   // watches the shot fly
      }
    }
    return;
  }
  // wrecked: the arm snaps loose and falls aside, a wheel comes off, the frame slumps, the crew drop
  const e = ease(c.dead * 1.5), e2 = ease(c.dead * 1.2 - 0.2);
  R(one(rig.beam), 0.5 * e, 0, 1.1 * e2);
  if (shot) shot.scale.setScalar(0.001);
  const W = rig.wheels || [];
  if (W[1]) shed(W[1], e, -0.3, -0.12, 0.05, 0, 0, 1.5);
  inner.rotation.z = -0.12 * e; inner.rotation.x = 0.06 * e;
  inner.position.y = -0.06 * e * s;
  for (let i = 0; i < CR.length; i++) {
    const f = ease(c.dead * 2 - i * 0.2);
    R(CR[i], i ? 0 : -1.45 * f, 0, i ? 1.45 * f : 0);
    CR[i].position.y += 0.06 * f;
    for (const sd of [0, 1]) { R(CA[i * 2 + sd], -1.6 * f, 0, (sd ? 1 : -1) * 0.4 * f); R(CL[i * 2 + sd], (sd ? -0.3 : 0.2) * f); }
    R(CH[i], 0.3 * f, 0.4 * f, 0);
  }
  inner.position.y -= Math.max(0, c.dead - 0.9) * 0.3 * s;
}

// =====================================================================================
//  GNARL-SHRINE: a towering daemon tree that stalks on root-and-bone stilts
// =====================================================================================
/** points along a twisting path from a to b: the line, wound `turns` times round a helix of radius r */
function twist(a, b, n, r, turns, phase = 0, keepEnds = true) {
  const d = norm3(sub3(b, a)), side = norm3(len3(cross3(d, [0, 0, 1])) > 0.1 ? cross3(d, [0, 0, 1]) : [1, 0, 0]), up = cross3(side, d), out = [];
  for (let i = 0; i <= n; i++) { const u = i / n, ang = phase + u * turns * Math.PI * 2, k = keepEnds ? Math.sin(u * Math.PI) : 1; out.push(add3(lerp3(a, b, u), add3(mul3(side, Math.cos(ang) * r * k), mul3(up, Math.sin(ang) * r * k)))); }
  return out;
}
const taper = (n, r0, r1) => Array.from({ length: n + 1 }, (_, i) => lerp(r0, r1, i / n));

function gnarlShrine(def, o = {}) {
  const BARK = num(o.bark, 0x4a3e2c), MS = num(o.moss, MOSS), FRUIT = num(o.fruit, 0xd8b84a), GLOW = num(o.glow, BILE), BELL = num(o.bell, BRONZE);
  const SKN = num(o.skin, 0x7a9a3a), CLAW = num(o.claw, 0xe8a032), MITE = num(o.mite, 0x8aa04a);
  const barkD = tone(BARK, 0, -0.04, -0.09), barkL = mix(BARK, 0x8a8a5a, 0.35), sap = mix(GLOW, 0x6a7a2a, 0.3);
  const sknD = tone(SKN, 0.03, -0.08, -0.13), sknL = tone(SKN, -0.03, 0.05, 0.1);
  const rnd = rng(hashStr((def.id || 'gnarl') + ':gnarl'));
  const bk = (q) => q.color(BARK).bump(0.012, 22, 'fur').tint(0.4, 12).pbr(0.9);
  const bone2 = (q) => q.color(mix(BONE, BARK, 0.25)).bump(0.006, 18, 'rock').tint(0.25, 10).pbr(0.6);
  const sk = (q) => q.color(SKN).bump(0.008, 16, 'noise').tint(0.32, 9).pbr(0.5);
  const mossy = (q) => q.color(MS).bump(0.01, 34, 'fur').tint(0.35, 16).pbr(0.95);
  const N = rigOf();
  N('root', null, [0, 0, 0]);

  // ---------- the pelvis: a knot of roots the stilts hang from, a screaming face in it ----------
  const HIP = [0, 1.42, -0.06];
  const body = N('pelvis', 'root', HIP, { rig: 'body', detail: 0.34, minRes: 10 });
  {
    const p = body.prims, h = body.hard;
    p.push(bk(S.ellipsoid(0.27, 0.19, 0.24).at(0, 1.44, -0.06)));
    for (const ph of [0, 2.1, 4.2]) p.push(...S.limb(twist([0, 1.3, -0.04], [0, 1.72, 0.0], 4, 0.07, 0.5, ph), taper(4, 0.09, 0.11)).map((q) => bk(q).blend(0.04)));
    p.push(S.ellipsoid(0.045, 0.06, 0.04).at(0, 1.38, 0.17).color(0x120a06).cut(0.012));                       // the little screaming mouth
    p.push(...S.mirrorX([S.ellipsoid(0.03, 0.02, 0.03).at(0.05, 1.47, 0.16).color(0x120a06).cut(0.008)]));
    p.push(bk(S.torus(0.05, 0.016).rot(80, 0, 0).at(0, 1.38, 0.17).blend(0.012)).color(barkD));
    for (let k = 0; k < 5; k++) h.push(Nr(spike([(k - 2) * 0.018, 1.42, 0.19], [0, -1, 0.2], 0.03, 0.007, BONE_D, [0, 0, 1], 0.1)));
    // a cage of roots dangling beneath: thin, crooked, clawing at the air
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3, ca = Math.sin(a), cz = Math.cos(a), r0 = 0.2, L = 0.32 + rnd() * 0.3;
      const s0 = [ca * r0, 1.36, -0.06 + cz * r0 * 0.9], m = [ca * (r0 + 0.08), 1.36 - L * 0.5, -0.06 + cz * (r0 + 0.06)], e = [ca * r0 * 0.55, 1.36 - L, -0.06 + cz * r0 * 0.6];
      h.push(Nr(H.tube([s0, m, e], [0.022, 0.014, 0.003], 8, 5).color(i % 2 ? barkD : BARK).pbr(0.9)));
      h.push(L1(spike(m, norm3([ca, -0.3, cz]), 0.05, 0.008, barkD, [0, -1, 0], 0.4)));
    }
  }

  // ---------- the stilts: two long legs of twisted root grown round a core of bone ----------
  const legInfo = [];
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', X = sideX(sx);
    const Hp = X([0.2, 1.4, -0.06]), K = X([0.55, 0.78, 0.06]), A = X([0.74, 0.14, -0.02]);
    const lg = N(`leg${nm}`, 'pelvis', Hp, { rig: 'legs', detail: 0.36, minRes: 13 });
    lg.prims.push(bk(S.ellipsoid(0.13, 0.15, 0.13).at(...Hp)));
    lg.prims.push(bone2(S.capsule(Hp, K, 0.06, 0.05)));                                                       // the bone core
    for (const ph of [0, 2.2, 4.4]) lg.prims.push(...S.limb(twist(add3(Hp, [0, -0.04, 0]), K, 5, 0.055, 0.8 * sx, ph, false), taper(5, 0.055, 0.04)).map((q) => bk(q).blend(0.025)));
    lg.prims.push(bone2(S.sphere(0.085).at(...K).blend(0.03)));                                                // knee knuckle
    lg.prims.push(mossy(S.ellipsoid(0.08, 0.05, 0.08).at(...add3(lerp3(Hp, K, 0.35), [0, 0.05, 0])).paint(0.02, 0.006)));
    lg.hard.push(L1(spike(add3(K, [0, 0.02, -0.07]), [0, 0.2, -1], 0.13, 0.03, BONE, [0, 1, 0], 0.4)));          // a bone spur behind the knee
    for (let k = 0; k < 3; k++) lg.hard.push(L1(spike(lerp3(Hp, K, 0.25 + k * 0.22), norm3([sx * 0.8, 0.3, (k - 1) * 0.6]), 0.07, 0.012, barkD, [0, 1, 0], 0.35)));
    lg.hard.push(L1(H.tube([lerp3(Hp, K, 0.5), add3(lerp3(Hp, K, 0.5), [sx * 0.03, -0.14, 0.01]), add3(lerp3(Hp, K, 0.5), [sx * 0.02, -0.3, 0])], [0.012, 0.008, 0.002], 6, 4).color(tone(MS, 0, -0.1, -0.03)).pbr(0.95)));
    const sh = N(`shin${nm}`, `leg${nm}`, K, { rig: 'shins', detail: 0.36, minRes: 13 });
    sh.prims.push(bone2(S.capsule(K, A, 0.05, 0.04)));
    for (const ph of [1, 3.2]) sh.prims.push(...S.limb(twist(K, A, 5, 0.045, 0.7 * sx, ph, false), taper(5, 0.05, 0.035)).map((q) => bk(q).blend(0.02)));
    sh.prims.push(bk(S.sphere(0.07).at(...A).blend(0.025)));
    // root-toes clawing into the mud, tipped with bone
    for (let k = 0; k < 4; k++) {
      const a = (k === 3 ? Math.PI : (k - 1) * 0.6) + sx * 0.25, d = [Math.sin(a), 0, Math.cos(a)], L = k === 3 ? 0.2 : 0.3 - Math.abs(k - 1) * 0.04;
      const m = [A[0] + d[0] * L * 0.5, 0.1, A[2] + d[2] * L * 0.5], e = [A[0] + d[0] * L, 0.02, A[2] + d[2] * L];
      sh.prims.push(...S.limb([A, m, e], [0.04, 0.03, 0.014]).map((q) => bk(q).color(barkD).blend(0.015)));
      sh.hard.push(Nr(spike(e, norm3([d[0], -0.5, d[2]]), 0.07, 0.016, BONE_D, [0, -1, 0], 0.4)));
    }
    sh.prims.push(S.ellipsoid(0.16, 0.06, 0.16).at(A[0], 0.04, A[2]).color(MUD).tint(0.3, 20).paint(0.05));
    for (let k = 0; k < 2; k++) sh.hard.push(L1(spike(lerp3(K, A, 0.3 + k * 0.3), norm3([sx, 0.4, k ? 0.5 : -0.5]), 0.06, 0.011, barkD, [0, 1, 0], 0.35)));
    legInfo.push({ sx, nm, Hp, K, A, lg, sh });
  }
  // a honeycomb lesion eating up one thigh
  {
    const { Hp, K, lg } = legInfo[0], c = lerp3(Hp, K, 0.55);
    lg.hard.push(lesion2(add3(c, [0.03, 0, 0.06]), norm3([0.5, 0.2, 1]), 0.07, 1));
  }

  // ---------- the bloated trunk-head: one great swollen sack of a body that is all head ----------
  const TO = [0, 1.66, -0.02];
  const torso = N('torso', 'pelvis', TO, { rig: 'torso', detail: 0.2 });
  {
    const p = torso.prims;
    p.push(sk(S.ellipsoid(0.5, 0.42, 0.52).at(0, 2.0, -0.08)));                       // the bulk
    p.push(sk(S.ellipsoid(0.42, 0.4, 0.38).at(0, 2.14, -0.34).blend(0.12)));            // the hump behind
    p.push(sk(S.ellipsoid(0.38, 0.32, 0.3).at(0, 1.94, 0.3).blend(0.12)));              // the brow-mass the face hangs from
    p.push(sk(S.ellipsoid(0.36, 0.22, 0.36).at(0, 1.74, -0.04).blend(0.12)));           // the sagging underside
    p.push(bk(S.ellipsoid(0.2, 0.12, 0.2).at(0, 1.64, -0.04).blend(0.1)));             // where the root-spine grows into it
    // swellings: the sack is lumpy with tumours and pus-pockets
    for (const [x, y, z, r] of [[0.34, 2.22, 0.06, 0.16], [-0.3, 2.28, -0.02, 0.14], [0.4, 1.96, -0.36, 0.15], [-0.42, 1.92, -0.3, 0.16], [0.16, 2.4, -0.3, 0.13], [-0.22, 1.78, 0.24, 0.12], [0.3, 1.76, 0.22, 0.11]]) p.push(sk(S.sphere(r).at(x, y, z).blend(0.08)));
    // mottling, sagging folds, a darker crown
    p.push(S.ellipsoid(0.44, 0.2, 0.46).at(0, 2.3, -0.16).color(sknD).tint(0.3, 12).paint(0.08));
    p.push(...S.mirrorX([S.ellipsoid(0.08, 0.22, 0.34).at(0.47, 1.94, -0.1).color(sknL).tint(0.2, 14).paint(0.06)]));
    for (let k = 0; k < 4; k++) p.push(S.torus(0.44 - k * 0.02, 0.012).rot(90, 0, 0).at(0, 1.82 + k * 0.004, -0.1 - k * 0.06).color(sknD).paint(0.01, -0.004));
    // the maw: a great crescent of a mouth gaping above the face
    p.push(S.ellipsoid(0.27, 0.13, 0.2).at(0, 2.13, 0.44).color(0x1a0808).cut(0.03));
    p.push(S.ellipsoid(0.24, 0.1, 0.16).at(0, 2.11, 0.4).color(0x5a1a14).paint(0.03));
    p.push(S.ellipsoid(0.32, 0.18, 0.12).at(0, 2.13, 0.5).color(GUM).tint(0.2, 20).paint(0.04, 0.01));
  }
  const tdf = distanceField(torso.prims);
  {
    const h = torso.hard, C = [0, 2.0, -0.08];
    // tusks round the maw: long and yellowed above, a fringe of short ones along the lip
    for (let k = 0; k < 13; k++) {
      const u = (k - 6) / 6, a = u * 1.25, rr = 0.27;
      const base = [Math.sin(a) * rr, 2.14 + Math.cos(a) * 0.12, 0.5 + Math.cos(a) * 0.06 - Math.abs(u) * 0.1];
      const L = 0.09 + (1 - Math.abs(u)) * 0.1 + (k % 2) * 0.04;
      h.push(NF((hi) => spike(base, norm3([-Math.sin(a) * 0.4, -1, 0.5]), L, L * 0.24, TOOTH, [0, 0, 1], 0.25)));
    }
    for (const sx of [1, -1]) h.push(NF((hi) => spike([sx * 0.27, 2.04, 0.44], norm3([sx * 0.6, -0.2, 1]), 0.32, 0.06, BONE, [0, 1, 0], 0.5)));   // two great tusks at the corners
    // the horn crest: one huge curved horn and a ridge of lesser spines down the back
    const hp = [[0, 2.32, 0.18], [0.0, 2.62, 0.14], [0.02, 2.9, 0.0], [0.04, 3.1, -0.2]];
    h.push(NF((hi) => H.tube(hp, [0.12, 0.08, 0.04, 0.004], hi ? 22 : 6, hi ? 10 : 5).color(BONE).pbr(0.5)
      .shade((x, y, z) => mixRgb(rgb(0x5a4a2a), rgb(0xe8dcc0), clamp((y - 2.3) * 1.6)))));
    for (let k = 0; k < 4; k++) h.push(L1(ironP(rod(add3(lerp3(hp[1], hp[2], k / 3), [0, 0, -0.02]), add3(lerp3(hp[1], hp[2], k / 3), [0.0, 0.02, -0.12]), 0.008, 5), 0x6a6a6a)));   // iron pins driven through
    for (let k = 0; k < 6; k++) {
      const z = 0.0 - k * 0.11, s = onSurf(tdf, [0, 2.0, z], [0, 1, -0.2]);
      if (s) h.push(NF((hi) => spike(add3(s.p, mul3(s.n, -0.02)), norm3([0, 1, -0.4]), 0.24 - k * 0.025, 0.05 - k * 0.004, BONE, [0, 0, 1], -0.35)));
      for (const sx of [1, -1]) { const s2 = onSurf(tdf, [0, 2.05, z], [sx * 0.5, 1, -0.2]); if (s2 && k % 2 === 0) h.push(L1(spike(add3(s2.p, mul3(s2.n, -0.01)), norm3(add3(s2.n, [0, 0.5, -0.4])), 0.1, 0.025, BONE_D, [0, 0, 1], -0.3))); }
    }
    // honeycomb lesions and clusters of red boils
    for (const [dir, r, sd] of [[[0.9, -0.2, 0.5], 0.2, 0], [[-0.85, 0.2, -0.3], 0.16, 1], [[0.5, 0.5, -0.7], 0.13, 2], [[-0.3, -0.5, -0.8], 0.12, 0]]) {
      const s = onSurf(tdf, C, dir); if (s) h.push(lesion2(add3(s.p, mul3(s.n, -0.03)), s.n, r, sd));
    }
    for (const dir of [[-0.7, 0.1, 0.6], [0.6, 0.55, 0.3], [-0.4, 0.6, -0.5], [0.9, 0.1, -0.5], [-0.9, -0.4, 0.1], [0.2, 0.8, 0.5]]) {
      const s = onSurf(tdf, C, dir); if (s) h.push(boilCluster(add3(s.p, mul3(s.n, -0.01)), s.n, 0.035, rnd, 3 + Math.floor(rnd() * 3)));
    }
    for (let i = 0; i < 8; i++) {
      const d = norm3([rnd() - 0.5, rnd() * 0.8, rnd() - 0.6]), s = onSurf(tdf, C, d);
      if (s) boil(add3(s.p, mul3(s.n, -0.005)), s.n, 0.02 + rnd() * 0.02, torso.prims, h);
    }
    // moss on the crown, fungus and weed hanging from the underside
    for (let i = 0; i < 5; i++) { const d = norm3([rnd() - 0.5, 1, rnd() - 0.7]), s = onSurf(tdf, C, d); if (s) h.push(L1(shroom(add3(s.p, mul3(s.n, -0.01)), s.n, 0.04 + rnd() * 0.05, 0.03 + rnd() * 0.03, [0xb8783a, 0xc8b8a0, 0x9a6a9a][i % 3], 0xd8d0b0, i % 2 ? 0xf0e8d0 : null))); }
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2, s = onSurf(tdf, [0, 1.85, -0.08], [Math.sin(a), -0.6, Math.cos(a)]);
      if (!s || Math.cos(a) > 0.6) continue;
      const l = 0.12 + rnd() * 0.2;
      h.push(L1(H.tube([s.p, add3(s.p, [Math.sin(a) * 0.02, -l * 0.5, Math.cos(a) * 0.02]), add3(s.p, [0, -l, 0])], [0.012, 0.008, 0.002], 6, 4).color(i % 2 ? tone(MS, 0, -0.1, -0.04) : sap).pbr(0.9)));
    }
    for (const [x, y, z, l] of [[0.12, 2.0, 0.52, 0.12], [-0.16, 2.0, 0.5, 0.1], [0.0, 2.02, 0.54, 0.16]]) h.push(L1(drip([x, y, z], l, 0.012, sap).glow(0.3)));
  }

  // ---------- the face: hanging in the maw, eyes yellow, the elephant trunk drooping from it ----------
  const JO = [0, 2.02, 0.36];
  const jaw = N('jaw', 'torso', JO, { rig: 'jaw', detail: 0.36 });
  {
    const p = jaw.prims;
    p.push(sk(S.ellipsoid(0.22, 0.17, 0.16).at(0, 1.88, 0.56)));
    p.push(sk(S.ellipsoid(0.16, 0.12, 0.12).at(0, 1.8, 0.66).blend(0.06)));
    for (const sx of [1, -1]) {
      p.push(sk(S.ellipsoid(0.07, 0.06, 0.05).at(sx * 0.12, 1.95, 0.65).blend(0.03)).color(sknD));      // eye-bags
      p.push(S.sphere(0.05).at(sx * 0.12, 1.95, 0.68).color(0x8a2a1a).cut(0.01));
      jaw.hard.push(eyeAt([sx * 0.12, 1.95, 0.672], [sx * 0.35, 0.1, 1], 0.045, { iris: 0xe8d030, rim: 0x8a2a10, white: 0xd8c860, pupilR: 0.16, glow: 0.2 }));
      jaw.hard.push(L0(H.torus(0.05, 0.012, 12, 5).rot(0, sx * 18, 0).at(sx * 0.12, 1.95, 0.675).color(0xa83a28).pbr(0.3)));
    }
    p.push(S.ellipsoid(0.2, 0.03, 0.08).at(0, 2.02, 0.6).color(GUM).paint(0.02));
    // lower teeth jutting up from the face into the maw
    for (let k = 0; k < 7; k++) { const u = (k - 3) / 3; jaw.hard.push(Nr(spike([u * 0.17, 2.02, 0.6 - u * u * 0.06], [u * 0.3, 1, 0.3], 0.07 + (k % 2) * 0.03, 0.018, TOOTH, [0, 0, 1], 0.15))); }
    for (let i = 0; i < 4; i++) jaw.hard.push(boilCluster([(rnd() - 0.5) * 0.3, 1.84 + rnd() * 0.1, 0.68], [0, 0, 1], 0.018, rnd, 2));
  }
  // the trunk: ringed, warty, drooping in a long curl
  const tpts = [[0, 1.8, 0.7], [0, 1.6, 0.82], [0.02, 1.36, 0.88], [0.05, 1.14, 0.84], [0.04, 0.98, 0.74], [0.0, 0.92, 0.64]];
  const trad = [0.12, 0.1, 0.085, 0.07, 0.06, 0.055];
  for (let i = 0; i < tpts.length - 1; i++) {
    const a = tpts[i], b = tpts[i + 1];
    const n = N(`trunk${i}`, i ? `trunk${i - 1}` : 'jaw', a, { rig: 'trunk', detail: 0.36, minRes: 12 });
    n.prims.push(sk(S.sphere(trad[i]).at(...a)), sk(bone(a, b, trad[i], trad[i + 1]).blend(0.02)));
    const d = norm3(sub3(b, a)), e = frameEuler(d, [0, 0, 1]);
    for (let k = 0; k < 4; k++) { const u = (k + 0.5) / 4, c = lerp3(a, b, u), r = lerp(trad[i], trad[i + 1], u); n.prims.push(S.torus(r * 0.98, 0.012).rot(e[0], e[1], e[2]).at(...c).color(sknD).paint(0.012, -0.004)); }
    n.prims.push(S.capsule(add3(a, [0, 0, trad[i] * 0.8]), add3(b, [0, 0, trad[i + 1] * 0.8]), trad[i] * 0.4, trad[i + 1] * 0.4).color(sknL).paint(0.02));
    if (i % 2 === 0) n.hard.push(boilCluster(add3(lerp3(a, b, 0.5), [trad[i] * 0.9, 0, 0]), [1, 0, 0.3], 0.022, rnd, 3));
    if (i === tpts.length - 2) {
      n.prims.push(sk(S.ellipsoid(0.075, 0.06, 0.075).at(...b).blend(0.02)));
      n.prims.push(S.ellipsoid(0.04, 0.03, 0.04).at(b[0], b[1] - 0.04, b[2] - 0.02).color(0x1a0808).cut(0.01));
      n.hard.push(L1(drip(add3(b, [0, -0.05, -0.02]), 0.12, 0.012, sap).glow(0.3)));
    }
  }

  // ---------- the branch-claw arm (+X): long and crooked, ending in great hooked talons ----------
  const S0 = [0.42, 1.86, 0.16], E = [0.74, 1.52, 0.42], W = [0.82, 1.1, 0.62];
  const armL = N('armL', 'torso', S0, { rig: 'arms', detail: 0.4, minRes: 12 });
  armL.prims.push(sk(S.ellipsoid(0.17, 0.2, 0.18).at(...S0)));
  armL.prims.push(...S.limb(twist(S0, E, 4, 0.03, 0.6, 0.5), taper(4, 0.1, 0.085)).map((q) => bk(q).blend(0.04)));
  armL.prims.push(bone2(S.sphere(0.085).at(...E).blend(0.03)));
  armL.hard.push(lesion2(add3(S0, [0.1, -0.02, 0.1]), norm3([0.7, -0.1, 0.7]), 0.13, 2));
  for (let k = 0; k < 2; k++) armL.hard.push(L1(spike(add3(lerp3(S0, E, 0.4 + k * 0.3), [0, 0.07, 0]), [0.3, 1, -0.3], 0.08, 0.014, barkD, [0, 0, -1], 0.3)));
  const foreL = N('foreL', 'armL', E, { rig: 'forearms', detail: 0.4, minRes: 12 });
  foreL.prims.push(bk(S.sphere(0.08).at(...E)), ...S.limb(twist(E, W, 4, 0.025, 0.5, 1), taper(4, 0.085, 0.075)).map((q) => bk(q).blend(0.03)));
  foreL.prims.push(sk(S.ellipsoid(0.08, 0.13, 0.08).at(...lerp3(E, W, 0.4)).blend(0.04)));
  foreL.hard.push(lesion2(add3(lerp3(E, W, 0.45), [0.05, 0, 0.05]), norm3([0.7, 0, 0.7]), 0.1, 0));
  foreL.hard.push(L1(H.tube([lerp3(E, W, 0.3), add3(lerp3(E, W, 0.3), [0.02, -0.12, -0.03]), add3(lerp3(E, W, 0.3), [0.0, -0.26, -0.02])], [0.012, 0.008, 0.002], 6, 4).color(tone(MS, 0, -0.1, -0.03)).pbr(0.95)));
  // a mite riding the forearm, hanging on with both hands
  foreL.hard.push(mite(add3(lerp3(E, W, 0.25), [0.07, 0.02, 0.06]), 70, 0.06, MITE, 7, -20));
  const hand = N('handL', 'foreL', W, { rig: 'hands', detail: 0.5, minRes: 12 });
  hand.prims.push(bk(S.ellipsoid(0.09, 0.08, 0.09).at(...W)).color(barkD));
  const clawShade = (len) => (x, y) => mixRgb(rgb(tone(CLAW, 0, 0, -0.2)), rgb(mix(CLAW, 0xf8e8a0, 0.5)), clamp(y / len));
  for (let k = 0; k < 4; k++) {
    const a = (k - 1.5) * 0.42, b0 = add3(W, [Math.sin(a) * 0.07, -0.03, Math.cos(a) * 0.04]);
    const d = norm3([Math.sin(a) * 0.5, -1, 0.45]), L = 0.4 - Math.abs(k - 1.5) * 0.05;
    hand.prims.push(bk(S.capsule(W, b0, 0.04, 0.03).blend(0.015)).color(barkD));
    hand.hard.push(NF((hi) => orient(claw(L, L * 0.14, CLAW, 0.4).shade(clawShade(1)), b0, d, [Math.sin(a) * 0.3, 0, 1]).pbr(0.3)));
  }
  hand.hard.push(NF((hi) => orient(claw(0.22, 0.034, CLAW, 0.4).shade(clawShade(1)), add3(W, [-0.06, 0, 0.03]), norm3([-0.6, -0.6, 0.6]), [1, 0, 0]).pbr(0.3)));

  // ---------- the withered arm (-X): a short branch with twig fingers, a bell hung from it ----------
  const S1 = [-0.42, 1.8, 0.06], E1 = [-0.6, 1.66, 0.26], W1 = [-0.62, 1.5, 0.42];
  const armR = N('armR', 'torso', S1, { rig: 'arms', detail: 0.4, minRes: 12 });
  armR.prims.push(...S.limb([S1, lerp3(S1, E1, 0.5), E1], [0.08, 0.06, 0.05]).map((q) => bk(q).blend(0.03)));
  const foreR = N('foreR', 'armR', E1, { rig: 'forearms', detail: 0.4, minRes: 12 });
  foreR.prims.push(...S.limb([E1, W1], [0.05, 0.04]).map((q) => bk(q)));
  for (let k = 0; k < 3; k++) { const d = norm3([(k - 1) * 0.5 - 0.2, -0.6, 1]); foreR.hard.push(Nr(H.tube([W1, add3(W1, mul3(d, 0.08)), add3(add3(W1, mul3(d, 0.16)), [0, -0.04, 0])], [0.018, 0.012, 0.003], 6, 4).color(barkD).pbr(0.9))); }

  // ---------- plague bells, fungal fruit ----------
  let fi = 0, bi = 0;
  const fruitAt = (parent, at, r) => {
    const i = fi++, f = N(`fruit${i}`, parent, at, { rig: 'fruit', detail: 1 });
    const c = [FRUIT, tone(FRUIT, 0.08, -0.1, -0.08), mix(FRUIT, 0x8a5a8a, 0.65)][i % 3];
    f.hard.push(NF((hi) => H.sphere(r, hi ? 14 : 6).scale(1, 1.2, 1).at(...at).color(c).pbr(0.2).glow(0.3)
      .shade(hi ? (x, y, z) => { const n = noise3(x / r * 2 + i, y / r * 2, z / r * 2); return n > 0.66 ? GLOW : n < 0.25 ? tone(c, 0, 0, -0.2) : null; } : null)));
    f.hard.push(Nr(H.cyl(r * 0.25, r * 0.35, r * 0.6, 6).at(at[0], at[1] + r * 1.3, at[2]).color(barkD).pbr(0.9)));
    f.hard.push(L1(drip([at[0], at[1] - r * 1.1, at[2]], r * 0.9, r * 0.12, mix(c, GLOW, 0.5)).glow(0.3)));
    return f;
  };
  const bellAt = (parent, top, len, r) => {
    const b = N(`bell${bi++}`, parent, top, { rig: 'bells', detail: 1 });
    b.hard.push(...L0(chain(top, add3(top, [0, -len, 0]), 0.012, RUST)), Fr(rod(top, add3(top, [0, -len, 0]), 0.007, 3).color(RUST)), rod(top, add3(top, [0, -len, 0]), 0.007, 4).color(RUST).from(1).lod(2));
    b.hard.push(...bellPiece(add3(top, [0, -len, 0]), r, BELL));
    return b;
  };
  bellAt('foreR', lerp3(E1, W1, 0.5), 0.14, 0.07);
  bellAt('torso', [-0.38, 1.76, 0.3], 0.18, 0.06);
  bellAt('torso', [0.34, 1.74, -0.38], 0.2, 0.065);
  {
    const C = [0, 2.0, -0.08];
    for (const [dir, r] of [[[-0.75, -0.1, 0.5], 0.06], [[0.55, -0.3, -0.75], 0.055]]) { const s = onSurf(tdf, C, dir); if (s) fruitAt('torso', add3(s.p, [0, -0.06, 0]), r); }
  }

  // ---------- crown: crooked boughs grown out of the hump, hung with bells and fruit ----------
  const boughs = [[[0.18, 2.36, -0.36], [0.36, 2.6, -0.5], [0.5, 2.82, -0.58], [0.62, 2.92, -0.52]],
    [[-0.2, 2.34, -0.34], [-0.38, 2.56, -0.42], [-0.52, 2.74, -0.36], [-0.66, 2.8, -0.26]],
    [[0.0, 2.24, -0.6], [0.06, 2.42, -0.86], [0.02, 2.62, -1.04], [0.1, 2.72, -1.14]]];
  boughs.forEach((pts, i) => {
    const b = N(`bough${i}`, 'torso', pts[0], { rig: 'boughs', detail: 0.34, minRes: 12 });
    b.prims.push(...S.limb(pts, [0.075, 0.05, 0.03, 0.014]).map((q) => bk(q).blend(0.03)));
    b.prims.push(bk(S.sphere(0.1).at(...pts[0]).blend(0.04)));
    for (let k = 0; k < 4; k++) {
      const s0 = lerp3(pts[1 + (k % 2)], pts[2 + (k % 2)], 0.3 + rnd() * 0.5), d = norm3([rnd() - 0.5, 0.5 + rnd() * 0.5, rnd() - 0.5]), L = 0.12 + rnd() * 0.1;
      const e = add3(s0, mul3(d, L));
      b.hard.push(Nr(H.tube([s0, add3(lerp3(s0, e, 0.5), [d[2] * 0.03, 0, -d[0] * 0.03]), e], [0.016, 0.01, 0.002], 6, 4).color(barkD).pbr(0.9)));
      b.hard.push(L1(spike(e, d, 0.04, 0.006, barkD, [0, -1, 0], 0.5)));
      if (k % 2 === 0) b.hard.push(L1(leaf(e, norm3(add3(d, [0, -0.6, 0])), 0.06, 0.035, 0x6a6a2a, 0x8a7a3a)));
    }
    for (let k = 0; k < 2; k++) { const s0 = lerp3(pts[1], pts[2], 0.2 + k * 0.4), l = 0.14 + rnd() * 0.16; b.hard.push(L1(H.tube([s0, add3(s0, [0.01, -l * 0.5, 0.01]), add3(s0, [0, -l, 0])], [0.012, 0.009, 0.003], 6, 4).color(tone(MS, 0, -0.1, -0.03)).pbr(0.95))); }
    b.prims.push(mossy(S.ellipsoid(0.06, 0.03, 0.06).at(...lerp3(pts[0], pts[1], 0.6)).paint(0.02, 0.005)));
    if (i < 2) bellAt(`bough${i}`, lerp3(pts[1], pts[2], 0.6), 0.14 + i * 0.05, 0.055);
    else fruitAt(`bough${i}`, add3(lerp3(pts[1], pts[2], 0.5), [0.0, -0.07, 0]), 0.05);
  });

  // ---------- mites clambering about its feet ----------
  {
    const [Lf, Rt] = legInfo;
    const put = (parent, p, yaw, r, seed, pitch = 0) => { const m = N(`mite${seed}`, parent, p, { rig: 'mites', detail: 1 }); m.hard.push(mite(p, yaw, r, tone(MITE, (seed % 3) * 0.01, 0, (seed % 2) * 0.05 - 0.02), seed, pitch)); };
    put(Lf.sh.name, lerp3(Lf.K, Lf.A, 0.55).map((v, j) => (j === 0 ? v + 0.06 : j === 2 ? v + 0.05 : v)), 60, 0.08, 1, -70);   // climbing the left shin
    put(Lf.sh.name, [Lf.A[0] + 0.12, 0.06, Lf.A[2] + 0.18], 20, 0.09, 2);                                                  // squatting on the toes
    put(Rt.sh.name, [Rt.A[0] - 0.06, 0.06, Rt.A[2] + 0.22], -30, 0.095, 3);
    put(Rt.sh.name, lerp3(Rt.K, Rt.A, 0.7).map((v, j) => (j === 0 ? v - 0.06 : j === 2 ? v + 0.05 : v)), -60, 0.075, 4, -60);
    put('root', [0.2, 0, 0.5], 200, 0.09, 5);                                                                          // and one capering in front
  }
  // ---------- flies ----------
  for (let s = 0; s < 2; s++) {
    const c = s ? [-0.1, 2.6, -0.2] : [0.2, 1.7, 0.6];
    const f = N(`flies${s}`, 'torso', c, { rig: 'flies', detail: 1 });
    for (let k = 0; k < 9; k++) { const a = rnd() * Math.PI * 2, r = 0.14 + rnd() * 0.14; f.hard.push(L0(ball(0.01, 5).scale(1, 0.7, 1.4).at(c[0] + Math.cos(a) * r, c[1] + (rnd() - 0.5) * 0.18, c[2] + Math.sin(a) * r).color(0x141810).pbr(0.3))); }
  }
  if (GROW.shrine !== 1) for (const n of N.nodes) scaleNode(n, GROW.shrine);
  return { kind: 'plague.shrine', attack: 'claw', nodes: finish(N.nodes) };
}

function shrineAnim(rig, inner, c, base) {
  const { R, keys } = base, t = c.t, ph = c.phase || 0, a = c.atk, dead = c.dead > 0, s = inner.scale.y || 1;
  resetAll(rig, inner);
  const k = c.moving && !dead ? 1 : 0, A = rig.arms || [], F = rig.forearms || [], Hd = (rig.hands || [])[0];
  const L = rig.legs || [], Sh = rig.shins || [], T = rig.trunk || [];
  const breathe = Math.sin(t * 1.2 + ph);
  // ---- the stalking stride: a slow, high-kneed step, the great bulk rolling over the planted leg ----
  const g = t * 1.9 + ph;
  let roll = 0, bob = 0;
  for (let i = 0; i < L.length; i++) {
    const sg = sideOf(L[i], i), gi = g + i * Math.PI, sw = Math.sin(gi), lift = Math.max(0, Math.cos(gi));
    const stance = (1 - k) * (i ? -0.08 : 0.1);                    // standing, one stilt is set a little forward
    R(L[i], k * (-sw * 0.3 - lift * 0.22) - stance, 0, sg * k * lift * 0.05);
    R(Sh[i], k * lift * 0.55 + stance * 0.4);
    roll += sg * k * (1 - lift) * 0.035;
    bob += k * lift * 0.5;
  }
  if (!dead) {
    if (rig.body) { R(rig.body, k * 0.04, k * Math.sin(g) * 0.05, -roll); base.P(rig.body, 0, -k * (0.06 - bob * 0.05) + breathe * 0.006, 0); }
    let tx = k * 0.1 + breathe * 0.015, ty = Math.sin(t * 0.35 + ph) * 0.1 * (1 - k) + k * Math.sin(g) * 0.06, tz = roll * 0.6 + Math.sin(t * 0.5 + ph) * 0.012;
    let jaw = 0.04 + 0.05 * Math.max(0, Math.sin(t * 0.9 + ph)), ring = 0.12 + k * 0.18, rate = 1.6 + k * 1.8, pulse = 1, grip = 0;
    let trunkX = 0, trunkY = 0;
    // the claw-arm hangs heavy, swinging with the stride; the withered arm twitches
    R(A[0], Math.sin(t * 0.7 + ph) * 0.04 + k * Math.sin(g) * 0.12, 0, Math.sin(t * 0.5) * 0.03);
    R(F[0], -0.05 - 0.05 * Math.max(0, Math.sin(t * 0.8 + ph)));
    R(A[1], Math.sin(t * 1.1 + ph + 2) * 0.06, 0, -Math.sin(t * 0.9) * 0.05);
    R(F[1], Math.sin(t * 1.7 + ph) * 0.08);
    grip = 0.12 * Math.max(0, Math.sin(t * 0.6 + ph));
    if (a >= 0) {
      // the claw-sweep: the arm rears out and back, talons splayed, then rakes across the front and closes
      R(A[0], keys(a, [[0, 0], [0.32, -0.35], [0.56, -0.15], [0.78, 0.1], [1, 0]]),
        keys(a, [[0, 0], [0.32, 0.55], [0.56, -1.0], [0.72, -1.15], [1, 0]]),
        keys(a, [[0, 0], [0.32, 0.85], [0.56, 0.55], [0.72, 0.35], [1, 0]]));
      R(F[0], keys(a, [[0, 0], [0.32, -0.5], [0.52, 0.15], [0.72, 0.05], [1, 0]]));
      grip = keys(a, [[0, 0], [0.32, -0.55], [0.5, -0.4], [0.62, 0.45], [0.85, 0.3], [1, 0]]);
      ty += keys(a, [[0, 0], [0.32, 0.3], [0.56, -0.4], [0.72, -0.42], [1, 0]]);
      tx += keys(a, [[0, 0], [0.32, -0.12], [0.56, 0.16], [0.8, 0.08], [1, 0]]);
      jaw = keys(a, [[0, 0.04], [0.3, 0.42], [0.56, 0.2], [1, 0.04]]);
      trunkX = keys(a, [[0, 0], [0.32, -0.3], [0.56, 0.25], [1, 0]]);
      trunkY = keys(a, [[0, 0], [0.32, 0.25], [0.56, -0.35], [0.8, -0.2], [1, 0]]);
      ring = 0.15 + 0.6 * bellK(a); rate = 9; pulse = 1 + 0.3 * bellK(a);
      inner.position.z = keys(a, [[0, 0], [0.32, -0.05], [0.56, 0.1], [1, 0]]) * s;
    }
    R(rig.torso, tx, ty, tz); R(rig.jaw, jaw); if (Hd) R(Hd, grip);
    T.forEach((n, i) => R(n, (Math.sin(t * 1.3 + ph - i * 0.7) * 0.05 + k * Math.sin(g * 2 - i * 0.6) * 0.06) * (1 + i * 0.25) + trunkX * (0.4 + i * 0.15),
      (Math.sin(t * 0.8 + ph - i * 0.9) * 0.09 + k * Math.sin(g - i * 0.5) * 0.1) + trunkY * (0.3 + i * 0.12), 0));
    (rig.boughs || []).forEach((b, i) => R(b, Math.sin(t * 1.1 + i * 1.9 + ph) * 0.04 + (a >= 0 ? Math.sin(t * 14 + i) * 0.03 * bellK(a) : 0), 0, Math.sin(t * 0.8 + i * 2.7) * 0.04 + k * Math.sin(g) * 0.03));
    (rig.bells || []).forEach((b, i) => R(b, Math.sin(t * rate + i * 1.7 + ph) * ring, 0, Math.sin(t * rate * 0.8 + i * 2.3) * ring * 0.7));
    (rig.fruit || []).forEach((f, i) => f.scale.setScalar(pulse * (1 + 0.12 * Math.max(0, Math.sin(t * 2.6 + i * 1.3 + ph)) ** 3)));
    (rig.mites || []).forEach((m, i) => R(m, Math.sin(t * 6 + i * 2.1) * 0.12, Math.sin(t * 2.3 + i * 1.3) * 0.35, Math.sin(t * 7.3 + i) * 0.1));
    (rig.flies || []).forEach((f, i) => R(f, Math.sin(t * 3 + i) * 0.2, t * (2.5 + i) * (i ? -1 : 1), Math.cos(t * 2.3 + i) * 0.2));
    return;
  }
  // ---- it topples: the stilts buckle, the bulk pitches forward and crashes down, the mites scatter ----
  const d = c.dead, e1 = ease(d * 2.2), e2 = ease(d * 1.25 - 0.25), e3 = ease(d * 1.6 - 0.6);
  L.forEach((l, i) => { const sg = sideOf(l, i); R(l, -0.35 * e1 + 0.55 * e2, 0, sg * 0.25 * e2); });
  Sh.forEach((n, i) => R(n, 0.75 * e1 - 0.3 * e2));
  if (rig.body) base.P(rig.body, 0, -0.32 * e1, 0);
  inner.rotation.x = e2 * 1.42; inner.rotation.z = e2 * 0.22 * ((ph * 7) % 2 > 1 ? 1 : -1);
  inner.position.y = (-0.12 * e2 - Math.max(0, d - 1) * 0.45) * s;
  inner.position.z = 0.25 * e2 * s;
  R(rig.torso, -0.2 * e1 + 0.15 * e3, 0.15 * e2, 0); R(rig.jaw, 0.45 * e1);
  R(A[0], -0.6 * e2, 0, 0.9 * e2); R(F[0], 0.3 * e2); if (Hd) R(Hd, -0.5 * e3);
  R(A[1], -0.4 * e2, 0, -0.6 * e2);
  T.forEach((n, i) => R(n, (-0.25 * e2 + 0.35 * e3) * (1 + i * 0.2), Math.sin(i) * 0.1 * e3, 0));
  (rig.boughs || []).forEach((b, i) => R(b, 0.3 * e3, 0, (i % 2 ? -1 : 1) * 0.3 * e3));
  (rig.bells || []).forEach((b, i) => R(b, -e2 * 1.3 + Math.sin(t * 6 + i) * 0.3 * (1 - e3 * 0.7), 0, 0));
  (rig.fruit || []).forEach((f) => f.scale.setScalar(Math.max(0.25, 1 - 0.6 * e2)));
  (rig.mites || []).forEach((m, i) => shed(m, ease(d * 2 - i * 0.08), (i % 2 ? 1 : -1) * 0.3, -0.05, 0.25 + i * 0.05, 0, (i % 2 ? 1 : -1) * 2, 1.2));
  (rig.flies || []).forEach((f, i) => R(f, 0, t * (1.5 + i), 0));
}

// =====================================================================================
const guard = (fn) => (def, o) => fn(def || {}, o && typeof o === 'object' ? o : {});
const ALL = { mireCrab, fenWyrm, bileThrower, gnarlShrine };
export const bodies = Object.fromEntries(Object.entries(ALL).map(([k, f]) => [k, guard(f)]));
export const animators = { 'plague.crab': crabAnim, 'plague.wyrm': wyrmAnim, 'plague.catapult': catapultAnim, 'plague.shrine': shrineAnim };
