// The Carnival of Chaos: its sixteen bosses and the denizens of its zones (src/data/carnivalUnits.js, src/engine/bosses.js).
//
// Bosses (each body name is the `body` of its unit in carnivalUnits.js):
//   barkerBrute         Barker-Brute Gutrot: a hulking one-horned barker in a red-and-yellow striped waistcoat over a bare
//                       gut, a battered straw boater, a dented brass megaphone in the left fist, a spiked cane in the right,
//                       a ticket-roll on his belt and a mite riding his shoulder                          'cboss.gutrot'
//   madameMucus         Madame Mucus: a lithe, long-limbed plague-witch in a purple-and-green harlequin bodice and a
//                       veiled pointed hood, a long slime-dripping dagger in each hand, bells at her hips  'cboss.mucus'
//   chefBoils           Chef Boils-in-the-Bag: a vast boil-crusted cook in a stained apron and towering toque, a meat
//                       cleaver in the right hand, a ladle in the left, sausages slung round his neck     'cboss.chef'
//   conjoinedChoir      the Conjoined Choir: one slumped body in a purple choir robe with three singing heads on
//                       crooked necks, a hymn-book, a sheet-music scroll and a candle stuck in a skull   'cboss.choir'
//   sloshBelly          Brewmaster Slosh-Belly: a fat brewer sitting in the copper pot of a motorised still on iron
//                       tracks, a spray-hose in his fists, a smoking chimney and a coil, kegs strapped on 'cboss.slosh'
//   pussKnuckle         Champ Puss-Knuckle: a pit-wrestler, all gut and arms, red trunks, a gold champion's belt,
//                       taped fists the size of his head, a curled-moustache grin                         'cboss.puss'
//   stitchwright        Master Stitchwright the Flesh-Weaver: a gaunt hunched puppet-master hanging in a harness of
//                       moth-wings, a control cross in each hand, marionette strings running down     'cboss.stitch'
//   mamaMange           Matriarch Mama-Mange: a vast mangy sow-hound on four legs, rows of teats, a frilled bonnet
//                       askew, bald patches and sores, tusks; she rears up and slams                   'cboss.mange'
//   docSawbones         Doctor Sawbones: a stooped surgeon in a bloodied coat and leather apron, a head-mirror, a
//                       great bone-saw in the right hand, a doctor's bag and forceps in the left     'cboss.sawbones'
//   nurseGangrene       Nurse Gangrene: a tall gaunt nurse in a stained white dress and winged cap, a huge brass
//                       syringe of green ichor, a lantern of glowing bile                              'cboss.nurse'
//   barnacleBile        Captain Barnacle-Bile: a drowned captain grown into a barnacle-crusted shipwreck cannon on
//                       a split gun-carriage, a tricorne, a crab-claw arm, an anchor           'cboss.barnacle'
//   campanologist       the Campanologist of Decay: a hunchbacked giant carrying a cracked bronze bell on a yoke,
//                       a great clapper-mace in both hands, small bells strung on his hump          'cboss.campan'
//   gigglesPiper        Giggles the Bile-Piper: a capering gangly jester with a set of bone bagpipes made from a
//                       bladder, a three-pointed belled cap, curled shoes                            'cboss.giggles'
//   boboClown           Bobo the Bloat-Clown: an enormous clown, a bulging striped belly that swells and bursts, a red
//                       nose, a ruff, a tiny hat, white face paint, a bunch of balloons                 'cboss.bobo'
//   ringmasterMorbidus  Ringmaster Morbidus: a tall corpulent ringmaster in a crimson tailcoat with gold frogging, a
//                       tall top hat with two horns through it, a whip, a skull-topped cane, a spinning wheel badge
//                                                                                              'cboss.morbidus'
//   festerglut          Festerglut the Leechlord: a vast leech-mouthed daemon rising out of a soup cauldron that walks
//                       on four iron claw-feet, leeches all over him, a ladle-sceptre              'cboss.fester'
// Denizens:
//   carnivalAcrobat     a lean trapeze daemon in a harlequin leotard with silk ribbons            'cden.acrobat'
//   rotHound            a lean mangy hound with sores, a spiked collar and a ruff                 'cden.hound'
//   gutBurster          a squat swollen spawn with a split belly bulging with guts                 'cden.burster'
//   rotPatient          a stitched shambling patient in a hospital smock (the burster's frame)     'cden.burster'
//   bogCrab             a broad mud-crab with a great claw and barnacles                           'cden.crab'
//   mawFish             an anglerfish on stubby fins with a lure                                    'cden.fish'
//   swampLeviathan      a vast swamp serpent: a great head, a sinuous body, fins                   'cden.leviathan'
//   ventDummy           a grinning wooden ventriloquist's dummy with a hinged jaw                  'cden.dummy'
//   cauldronBearer      a stooped thrall with a steaming cauldron on his back                        'cden.bearer'
//   bogBeast            a big friendly slime-hound with a lolling tongue, a groomed tuft and a bow 'cden.bogbeast'
// (Loose mites reuse the mite swarm sculpt.)
//
// Authoring convention as carnival.js: one rest-pose space, Y up, facing +Z, feet on y = 0, a man 1.0 tall; every node
// records the point it pivots about (`o`) and finish() moves its pieces into node space. The roster's `scale` sizes them.
// Triangle budget (high preset, LOD0): bosses <= 80k, denizens <= 40k, each level about a third of the last.
//
// Signature actions: landView sets rig.sig (the boss event type) and rig.sigAt = null on the boss's model when its
// event fires; the animator stamps sigAt with its clock and plays the action over SIG seconds. The viewer's pose
// `sig` (or `sig-<event>`) shows it.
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

const BRASS = 0x9a7430, GOLD = 0xc8a040, CREAM = 0xe4dcc0, RED = 0xb02a26, YEL = 0xd8b030, PURP = 0x6a2a6a, RUST = 0x6e4428, IRON = 0x3a3430,
  BONE = 0xd8cdb0, MAWD = 0x2a0a08, GUT = 0xb05a5e, LEATHER = 0x3a2616, CLAWC = 0x2a2014, PINK = 0xc86a8a, WOOD = 0x5a4228, COPPER = 0xa8603a,
  BILE = 0x9ac030, TEAL = 0x3a7a72;
const BOILS = { boilR: 0x8a3a28, pus: 0xd0c048, raw: 0x8a3a30, pit: 0x2a100c };
const HORN = [0x3a2a18, 0x8a7450, 0xd0c098];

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
/** a plain box (12 triangles) */
const slab = (w, h, d) => H.geo(cached('slab', () => new THREE.BoxGeometry(1, 1, 1))).scale(w, h, d);
/** a hard cylinder from a to b */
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
function horn(pts, r0, cols = HORN, opt = {}) {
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
/** scatter boils and sores over an ellipsoid region (u range, v range) */
function pox(part, c, r, n, rnd, size, uR = [-2.4, 2.4], vR = [-0.6, 0.6]) {
  for (let i = 0; i < n; i++) {
    const sp = onEll(c, r, lerp(uR[0], uR[1], rnd()), lerp(vR[0], vR[1], rnd()));
    if (i % 3 === 2) sore(part, sp.p, size * (0.9 + rnd() * 0.5)); else boil(part, sp.p, sp.n, size * (0.7 + rnd() * 0.7));
  }
}
/** a length of gut: a glossy sausage-chain tube */
function gut(pts, r, color = GUT) {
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
/** horizontal bands of paint across a torso: n bands of colour c between y0 and y1 (paint-only prims) */
function bands(part, c, y0, y1, n, w = 0.6, d = 0.6, x = 0, z = 0) {
  const h = (y1 - y0) / (n * 2);
  for (let i = 0; i < n; i++) part.prims.push(S.box(w, h, d).at(x, y0 + h * (i * 2 + 0.5), z).color(c).paint(0.003));
}
/** vertical stripes painted round a body about the Y axis through (x, z) */
function vstripes(part, c, cy, h, n, R, x = 0, z = 0, w = 0.03) {
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; part.prims.push(S.box(w, h, R * 2.4).rot(0, a / DEG, 0).at(x, cy, z).color(c).paint(0.003)); }
}
/** diseased mottling: soft blotches of bruise-red and mauve painted over skin round an ellipsoid region (no shape change) */
function mottle(part, c, r, n, rnd, size, cols = [0xa84a4a, 0x8a4a6a, 0xc87a6a]) {
  for (let i = 0; i < n; i++) { const sp = onEll(c, r, rnd() * 6.283, rnd() * 1.6 - 0.8); part.prims.push(S.sphere(size * (0.6 + rnd() * 0.8)).at(...sp.p).color(cols[i % cols.length]).paint(size * 0.7)); }
}
/** grime on a costume round an ellipsoid region: brown stains, bile-green slime, black mould spots, moth holes */
function grime(part, c, r, n, rnd, size, cols = [0x5a4a2a, 0x8a9a2a, 0x2a2418, 0x6a3a1a]) {
  for (let i = 0; i < n; i++) {
    const sp = onEll(c, r, rnd() * 6.283, rnd() * 1.6 - 0.8), s0 = size * (0.5 + rnd());
    if (i % 5 === 4) part.prims.push(S.sphere(s0 * 0.35).at(...sp.p).color(0x1a1008).cut(s0 * 0.1));
    else part.prims.push(S.ellipsoid(s0, s0 * (1.2 + rnd()), s0).at(...add3(sp.p, [0, -s0 * 0.5, 0])).color(cols[i % cols.length]).paint(s0 * 0.6));
  }
}

// ---------- limbs ----------
/**
 * A two-bone leg. pts = [hip, knee, ankle, ground] on the +X side; sx mirrors. radii = [hip, knee, ankle].
 * foot: { kind: 'claw' | 'boot' | 'hoof', len, w, toes, clawLen, claw, col, spread }
 */
function addLeg(N, nm, parent, sx, pts, radii, sk, opt = {}) {
  const X = sideX(sx), [J, K, A, F] = pts.map(X);
  const up = N(`leg${nm}`, parent, J, { rig: opt.rig ?? 'legs', detail: opt.detail ?? 0.7, minRes: opt.minRes ?? 24 });
  const lo = N(`shin${nm}`, `leg${nm}`, K, { rig: opt.rig2 ?? 'shins', detail: opt.detail ?? 0.7, minRes: opt.minRes ?? 24 });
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
    lo.prims.push(skf(S.capsule(A, [F[0], fw * 0.7, F[2] + fl * 0.05], radii[2] * 1.1, fw * 0.8).blend(0.02)));
    lo.prims.push(skf(S.ellipsoid(fw, fw * 0.62, fl * 0.55).at(F[0], fw * 0.55, F[2] + fl * 0.25).blend(0.02)));
    lo.prims.push(skf(S.box(fw * 2, fw * 0.3, fl * 1.08, fw * 0.12).at(F[0], fw * 0.14, F[2] + fl * 0.23).blend(0.012)).color(0x1a120c));
    if (ft.curl) lo.prims.push(skf(S.capsule([F[0], fw * 0.6, F[2] + fl * 0.7], [F[0], fw * 1.6, F[2] + fl * 1.05], fw * 0.45, fw * 0.2).blend(0.02)));
  } else if (ft.kind === 'hoof') {
    lo.prims.push(skf(S.capsule(A, [F[0], fw * 0.6, F[2]], radii[2], fw * 0.8).blend(0.02)));
    lo.prims.push(S.cone(fw * 0.85, fw, fw * 0.7, 0.004).at(F[0], fw * 0.35, F[2]).color(ft.claw ?? CLAWC).pbr(0.4).blend(0.006));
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

// ---------- the plague daemon: the frame most of the bosses are built on ----------
/**
 * Legs, pelvis, gut, chest, shoulders and neck of a pot-bellied daemon. B: {
 *   hip (y), hipX, knee, ankle (y of each), legR [hip, knee, ankle], foot (addLeg foot), legSk (a skin fn for the legs),
 *   BC, BR (gut centre / radii), CC, CR (chest), shX, shY (shoulder), neck [base y, top y, z], neckR,
 *   split (a gut split, true: guts hang from it), pox (number of boils), navel }
 * Returns { torso, legs: [L, R] }.
 */
function daemonFrame(N, B, sk, rnd) {
  const legs = [];
  for (const sx of [1, -1]) {
    const k = B.knee, a = B.ankle;
    legs.push(addLeg(N, sx > 0 ? 'L' : 'R', 'root', sx, [[B.hipX, B.hip, -0.01], [B.hipX + 0.02, k, 0.05], [B.hipX + 0.01, a, -0.01], [B.hipX + 0.01, 0, 0.03]], B.legR, B.legSk || sk,
      { detail: B.legDetail ?? 0.6, minRes: 22, muscle: B.muscle ?? 1.15, foot: B.foot ?? { kind: 'claw', len: B.legR[2] * 2.8, w: B.legR[2] * 1.25, toes: 3, clawLen: B.legR[2] * 0.75, spread: 0.45 } }));
  }
  const torso = N('torso', 'root', [0, B.hip, 0], { rig: 'torso', detail: B.torsoDetail ?? 0.6 });
  const p = torso.prims;
  p.push(sk(S.ellipsoid(B.hipX + B.legR[0] * 0.9, B.legR[0] * 1.3, B.legR[0] * 1.5).at(0, B.hip + 0.03, -0.01)));
  p.push(sk(S.ellipsoid(...B.BR).at(...B.BC).blend(0.05)));
  p.push(sk(S.ellipsoid(...B.CR).at(...B.CC).blend(0.06)));
  p.push(sk(S.ellipsoid(B.CR[0] * 0.7, B.CR[1] * 0.55, B.CR[2] * 0.6).at(B.CC[0], B.CC[1] + B.CR[1] * 0.55, B.CC[2] - B.CR[2] * 0.3).blend(0.05)));      // the traps
  p.push(...S.mirrorX([sk(S.ellipsoid(B.shR ?? 0.1, (B.shR ?? 0.1) * 0.95, B.shR ?? 0.1).at(B.shX - 0.02, B.shY, -0.01).blend(0.05))]));
  const nk = B.neck;
  if (nk) p.push(sk(S.capsule([0, nk[0], nk[2] - 0.02], [0, nk[1], nk[2]], B.neckR ?? 0.07, (B.neckR ?? 0.07) * 0.85).blend(0.04)));
  // the gut sags and folds over the belt line; a navel; a dark crease under it
  p.push(sk(S.ellipsoid(B.BR[0] * 0.8, B.BR[1] * 0.45, B.BR[2] * 0.7).at(B.BC[0], B.BC[1] - B.BR[1] * 0.55, B.BC[2] + B.BR[2] * 0.2).blend(0.05)));
  p.push(S.sphere(B.BR[0] * 0.07).at(B.BC[0], B.BC[1] - B.BR[1] * 0.1, B.BC[2] + B.BR[2] * 0.98).color(0x3a2a14).cut(B.BR[0] * 0.03));
  p.push(S.ellipsoid(B.BR[0] * 0.9, B.BR[1] * 0.06, B.BR[2] * 0.9).at(B.BC[0], B.BC[1] - B.BR[1] * 0.78, B.BC[2] + B.BR[2] * 0.18).color(tone(B.skin, 0.02, -0.1, -0.2)).paint(B.BR[1] * 0.06));
  if (B.split !== false) {
    // a ragged split in the gut, guts slipping out
    const sc = [B.BC[0] + B.BR[0] * 0.25, B.BC[1] - B.BR[1] * 0.15, B.BC[2] + B.BR[2] * 0.93];
    p.push(S.ellipsoid(B.BR[0] * 0.32, B.BR[1] * 0.16, B.BR[2] * 0.25).rot(0, 0, -18).at(...sc).color(0x5a1a16).cut(B.BR[0] * 0.05));
    p.push(S.ellipsoid(B.BR[0] * 0.4, B.BR[1] * 0.23, B.BR[2] * 0.2).rot(0, 0, -18).at(...sc).color(0x9a4a3a).paint(B.BR[0] * 0.04, B.BR[0] * 0.02));
    for (let i = 0; i < 3; i++) p.push(S.sphere(B.BR[0] * 0.09).at(sc[0] + (i - 1) * B.BR[0] * 0.12, sc[1] + (i % 2) * 0.01, sc[2] - B.BR[2] * 0.06).color(GUT).pbr(0.16).blend(0.01));
    const g0 = add3(sc, [0, -B.BR[1] * 0.05, 0]);
    torso.hard.push(...gut([g0, add3(g0, [0.03, -0.06, 0.05]), add3(g0, [-0.02, -0.13, 0.07]), add3(g0, [0.04, -0.2, 0.05]), add3(g0, [0.0, -0.24, 0.02])], B.BR[0] * 0.07, GUT));
    torso.hard.push(...drip(add3(g0, [-0.04, -0.02, 0.01]), 0.06, 0xb0b040, 0.004));
  }
  if (B.pox) pox(torso, B.BC, B.BR, B.pox, rnd, B.BR[0] * 0.06, [-2.3, 2.3], [-0.6, 0.5]);
  mottle(torso, B.BC, B.BR, B.mottle ?? 9, rnd, B.BR[0] * 0.18);
  mottle(torso, B.CC, B.CR, 5, rnd, B.CR[0] * 0.15);
  return { torso, legs };
}
/**
 * A plague daemon's head on node `parent`: cranium centre c, size R. F: { sk, skin, eyes (1 | 2 | 0), eyeCol, horns: [[base, tip-dir, len, r]...],
 * maw (mouth width 0..1), teeth, tongue, nose, ears, brow, jawDrop } -> { head, jaw, top: the crown point }
 */
function daemonHead(N, parent, at, c, R, F, rnd) {
  const hn = F.name ?? 'head', head = N(hn, parent, at, { rig: F.rig ?? 'head', detail: F.detail ?? 1, minRes: 30 });
  const sk = F.sk, skinD = tone(F.skin, 0.03, -0.08, -0.16), p = head.prims;
  const lenZ = F.lenZ ?? 1;
  p.push(sk(S.ellipsoid(R * (F.wide ?? 0.95), R, R * 0.95 * lenZ).at(...c)));
  p.push(sk(S.ellipsoid(R * 0.8 * (F.wide ?? 1), R * 0.45, R * 0.6).at(c[0], c[1] - R * 0.35, c[2] + R * 0.35 * lenZ).blend(R * 0.25)));          // the muzzle / cheeks
  if (F.brow !== false) p.push(sk(S.ellipsoid(R * 0.8, R * 0.2, R * 0.35).rot(-12, 0, 0).at(c[0], c[1] + R * 0.28, c[2] + R * 0.72 * lenZ).blend(R * 0.15)).color(skinD));
  // the maw: a wide grin cut across the face, upper teeth along it
  const mw = R * (F.maw ?? 0.75), my = c[1] - R * 0.42, mz = c[2] + R * 0.78 * lenZ;
  p.push(S.ellipsoid(mw, R * 0.16, R * 0.4).rot(-8, 0, 0).at(c[0], my, mz).color(MAWD).cut(R * 0.08));
  p.push(S.ellipsoid(mw * 1.06, R * 0.22, R * 0.32).rot(-8, 0, 0).at(c[0], my, mz + R * 0.03).color(0x6a2a24).paint(R * 0.05));
  const nt = F.teeth ?? 9;
  for (let i = 0; i < nt; i++) {
    const u = (i / (nt - 1) - 0.5) * 2, x = u * mw * 0.85;
    head.hard.push(spike([c[0] + x, my + R * 0.1, mz + R * 0.15 - Math.abs(u) * R * 0.3], [(rnd() - 0.5) * 0.3, -1, 0.15], R * (0.12 + rnd() * 0.08), R * 0.045, rnd() < 0.3 ? 0x7a6a3a : 0xd8c890, [0, 0, 1], 0.12).lod(1));
  }
  // nose slits
  if (F.nose !== false) { p.push(sk(S.ellipsoid(R * 0.16, R * 0.12, R * 0.12).at(c[0], c[1] - R * 0.1, c[2] + R * 0.95 * lenZ).blend(R * 0.08))); for (const sx of [1, -1]) p.push(S.sphere(R * 0.04).at(c[0] + sx * R * 0.06, c[1] - R * 0.14, c[2] + R * 1.03 * lenZ).color(0x1a0a06).cut(R * 0.02)); }
  // eyes
  const ne = F.eyes ?? 1;
  for (let i = 0; i < ne; i++) {
    // two eyes never match: one bulging and bloodshot, the other small, milky and drooping
    const er = R * (ne === 1 ? 0.22 : i ? 0.1 : 0.17), milky = ne > 1 && i === 1 && !F.keepEyes;
    const ex = c[0] + (ne === 1 ? 0 : (i ? -1 : 1) * R * 0.36), ey = c[1] + R * (milky ? 0.06 : 0.12), ez = c[2] + R * 0.8 * lenZ;
    p.push(S.sphere(er * 1.15).at(ex, ey, ez).color(0x2a100c).cut(er * 0.3));
    head.hard.push(eyeball(er, milky ? { iris: 0xd8d8c0, rim: 0xb8b8a0, white: 0xc8c8a8, pupilR: 0.12 } : { iris: F.eyeCol ?? 0xd8c040, white: 0xd8c890, pupilR: 0.3 }, 12).at(ex, ey, ez - er * 0.3));
    p.push(sk(S.ellipsoid(er * 1.4, er * 0.45, er * 0.9).rot(-18, 0, 0).at(ex, ey + er * 0.95, ez - er * 0.1).blend(R * 0.06)).color(skinD));
  }
  if (F.ears) for (const sx of [1, -1]) p.push(sk(S.ellipsoid(R * 0.12, R * 0.3, R * 0.08).rot(0, sx * 20, sx * -55).at(c[0] + sx * R * 0.95, c[1] + R * 0.1, c[2] - R * 0.05).blend(R * 0.06)));
  // every daemon has at least one crooked horn unless told otherwise
  const horns = F.horns === false ? [] : F.horns || [[[c[0] + R * 0.35, c[1] + R * 0.75, c[2] - R * 0.1], [0.45, 1, -0.15], R * 1.1, R * 0.17]];
  for (const h of horns) {
    const [b0, dir, L, r] = h, d = norm3(dir);
    const mid = add3(b0, mul3(d, L * 0.5)), tip = add3(add3(b0, mul3(d, L)), [0, -L * 0.15, L * 0.1]);
    head.hard.push(...horn([b0, add3(mid, [0, L * 0.12, -L * 0.05]), add3(lerp3(mid, tip, 0.6), [0, L * 0.08, 0]), tip], r, HORN, { rings: 10 }));
  }
  pox(head, c, [R, R, R], Math.max(2, F.boils ?? 3), rnd, R * 0.07, [-2.2, 2.2], [-0.1, 0.7]);
  mottle(head, c, [R, R, R], 4, rnd, R * 0.22);
  const jaw = N(F.jawName ?? 'jaw', hn, [c[0], my + R * 0.05, c[2] + R * 0.2 * lenZ], { rig: F.jawRig ?? 'jaw', detail: F.detail ?? 1, minRes: 30 });
  jaw.prims.push(sk(S.ellipsoid(mw * 0.98, R * 0.24, R * 0.52).at(c[0], my - R * 0.2, mz - R * 0.25)));
  jaw.prims.push(sk(S.ellipsoid(mw * 0.6, R * 0.2, R * 0.3).at(c[0], my - R * 0.33, mz - R * 0.12).blend(R * 0.1)));      // the chins
  for (let i = 0; i < nt - 2; i++) {
    const u = (i / (nt - 3) - 0.5) * 2, x = u * mw * 0.75;
    jaw.hard.push(spike([c[0] + x, my - R * 0.08, mz + R * 0.05 - Math.abs(u) * R * 0.3], [(rnd() - 0.5) * 0.3, 1, 0.1], R * (0.1 + rnd() * 0.07), R * 0.04, rnd() < 0.3 ? 0x6a5a30 : 0xd0c088, [0, 0, 1], 0.1).lod(1));
  }
  if (F.tusks) for (const sx of [1, -1]) jaw.hard.push(spike([c[0] + sx * mw * 0.8, my - R * 0.05, mz - R * 0.05], [sx * 0.3, 1, 0.2], R * 0.35, R * 0.08, BONE, [sx, 0, 0], -0.25));
  if (F.tongue) jaw.prims.push(S.capsule([c[0], my - R * 0.1, mz - R * 0.1], [c[0] + R * 0.1, my - R * 0.4, mz + R * 0.3], R * 0.12, R * 0.08).color(0xc85a62).pbr(0.2).blend(R * 0.04));
  return { head, jaw, top: [c[0], c[1] + R, c[2]] };
}

// =====================================================================================
//  BARKER-BRUTE GUTROT: the turnstile barker, megaphone and spiked cane, a mite on his shoulder
// =====================================================================================
// rig: torso, head, jaw, legs[2], shins[2], arms[2], forearms[2], weapon (cane), horn (megaphone), mite, flies
/** a straw boater: crown height h, brim radius r, a band of colour band; built about its own base at the origin */
function boater(r, h, band, straw = 0xd8c078) {
  const sh = (x, y, z) => (Math.sin(Math.atan2(z, x) * 40 + y * 200) > 0.6 ? rgb(tone(straw, 0, 0, -0.1)) : null);
  return [
    H.cyl(r, r, 0.006, 24).at(0, 0.003, 0).color(straw).pbr(0.85).shade(sh),
    H.cyl(r * 0.6, r * 0.62, h, 20).at(0, h / 2, 0).color(straw).pbr(0.85).shade(sh),
    H.cyl(r * 0.615, r * 0.63, h * 0.38, 20, true).at(0, h * 0.22, 0).color(band).pbr(0.7),
  ];
}
/** a little mite: a round warty body on six legs, one eye, a grin; about centre c, radius r */
function mite(rnd, r, skin, c) {
  const prims = [], hard = [];
  const sk = (q) => q.color(skin).bump(r * 0.03, 4 / r, 'noise').tint(0.25, 2 / r).pbr(0.5);
  prims.push(sk(S.ellipsoid(r, r * 0.8, r * 1.05).at(...c)));
  prims.push(sk(S.ellipsoid(r * 0.6, r * 0.5, r * 0.5).at(c[0], c[1] + r * 0.05, c[2] + r * 0.8).blend(r * 0.3)));
  prims.push(S.ellipsoid(r * 0.45, r * 0.12, r * 0.3).at(c[0], c[1] - r * 0.12, c[2] + r * 1.2).color(MAWD).cut(r * 0.08));
  hard.push(eyeball(r * 0.22, { iris: 0xe0d040 }, 8).at(c[0], c[1] + r * 0.3, c[2] + r * 1.05));
  for (let i = 0; i < 4; i++) hard.push(spike([c[0] + (i / 3 - 0.5) * r * 0.6, c[1] - r * 0.02, c[2] + r * 1.2], [0, -1, 0.3], r * 0.18, r * 0.06, BONE, [0, 0, 1], 0.1).lod(0));
  for (const sx of [1, -1]) for (let i = 0; i < 3; i++) {
    const a = c[2] + (i - 1) * r * 0.6, k0 = [c[0] + sx * r * 0.8, c[1] - r * 0.1, a], k1 = [c[0] + sx * r * 1.4, c[1] + r * 0.2, a + (i - 1) * r * 0.2], k2 = [c[0] + sx * r * 1.6, c[1] - r * 0.9, a + (i - 1) * r * 0.4];
    prims.push(sk(S.capsule(k0, k1, r * 0.14, r * 0.11).blend(r * 0.1)), sk(S.capsule(k1, k2, r * 0.11, r * 0.05).blend(r * 0.05)));
  }
  for (let i = 0; i < 4; i++) { const sp = onEll(c, [r, r * 0.8, r], (rnd() - 0.5) * 5, rnd() * 0.8); prims.push(S.sphere(r * 0.16).at(...sp.p).color(0xb0b040).pbr(0.2).blend(r * 0.08)); }
  return { prims, hard };
}
function barkerBrute(def, o = {}) {
  const skin = col(o.skin, 0x9aa66a), cA = col(o.cloth, RED), cB = col(o.cloth2, 0xd8b84a), coatC = col(o.coat, 0x2a3a5a);
  const rnd = rng(hashStr((def.id || 'gutrot') + ':gutrot'));
  const sk = (q) => q.color(skin).bump(0.003, 24, 'noise').tint(0.3, 9).pbr(0.55, 0);
  const cl = (c0) => (q) => q.color(c0).bump(0.002, 50, 'weave').tint(0.14, 14).pbr(0.9);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  // hulking and bloated: a vast sagging gut, the chest and shoulders rolled forward under a hump of fat, the head low
  const B = { skin, hip: 0.4, hipX: 0.15, knee: 0.22, ankle: 0.07, legR: [0.11, 0.08, 0.062], BC: [0, 0.58, 0.15], BR: [0.34, 0.31, 0.32], CC: [0, 0.86, 0.06], CR: [0.31, 0.19, 0.2],
    shX: 0.33, shY: 0.9, shR: 0.14, neck: [0.92, 0.98, 0.16], neckR: 0.105, split: true, pox: 16, torsoDetail: 0.5, legDetail: 0.5 };
  const { torso, legs } = daemonFrame(N, B, sk, rnd);
  torso.prims.push(sk(S.ellipsoid(0.24, 0.15, 0.17).at(0, 0.99, -0.06).blend(0.07)), sk(S.ellipsoid(0.12, 0.09, 0.1).at(0.08, 1.06, -0.1).blend(0.05)));
  torso.prims.push(sk(S.ellipsoid(0.3, 0.14, 0.26).at(0, 0.36, 0.2).blend(0.06)));
  for (let i = 0; i < 3; i++) torso.prims.push(S.torus(0.3 - i * 0.03, 0.012).rot(90 - 12, 0, 0).at(0, 0.66 - i * 0.12, 0.16 + i * 0.02).color(tone(skin, 0, -0.1, -0.25)).paint(0.012, -0.008));
  mottle(torso, B.BC, B.BR, 12, rnd, 0.06, [0x7a4a5a, 0x9aa040, 0xa85a4a]);
  // red-and-yellow striped trousers held up by braces, cut off ragged at the shin
  legs.forEach((lg, i) => {
    lg.up.prims.slice(0, 3).forEach((q) => cl(cB)(q));
    for (let k = 0; k < 4; k++) lg.up.prims.push(S.box(0.03, 0.3, 0.3).rot(0, 0, 0).at((i ? -1 : 1) * (0.1 + k * 0.025), 0.33, 0.02).color(cA).paint(0.003));
    lg.lo.prims.push(S.box(0.22, 0.07, 0.22).at((i ? -1 : 1) * 0.145, 0.215, 0.04).color(cB).paint(0.006));
    for (let k = 0; k < 5; k++) lg.lo.prims.push(S.cone(0.018, 0.001, 0.04, 0.002).rot(180, 0, 0).at((i ? -1 : 1) * 0.145 + Math.sin(k * 1.3) * 0.06, 0.17, 0.04 + Math.cos(k * 1.3) * 0.06).color(cB).pbr(0.9).blend(0.006));
  });
  {
    const p = torso.prims;
    p.push(cl(cB)(S.ellipsoid(0.26, 0.1, 0.18).at(0, 0.44, 0)));                                                       // the trouser seat
    for (let k = -3; k <= 3; k++) p.push(S.box(0.025, 0.12, 0.5).at(k * 0.055, 0.45, 0).color(cA).paint(0.003));
    // the waistcoat: open down the front over the gut, red and yellow stripes, brass buttons, lapels
    p.push(S.ellipsoid(0.33, 0.22, 0.24).at(0, 0.86, 0.0).color(cA).paint(0.008, 0.008));
    for (let k = 0; k < 9; k++) { const a = -2.2 + k * 0.55; p.push(S.box(0.034, 0.44, 0.6).rot(0, a / DEG, 0).at(0, 0.86, 0.0).color(cB).paint(0.003)); }
    p.push(S.ellipsoid(0.16, 0.3, 0.12).at(0, 0.78, 0.26).color(skin).paint(0.03));                                    // the open front: bare skin
    p.push(S.ellipsoid(0.3, 0.26, 0.2).at(0, 0.56, 0.3).color(skin).paint(0.03));
    for (const sx of [1, -1]) p.push(S.capsule([sx * 0.1, 1.0, 0.2], [sx * 0.2, 0.74, 0.3], 0.04, 0.024).color(coatC).paint(0.004, 0.012));   // lapels
    for (const sx of [1, -1]) p.push(S.capsule([sx * 0.19, 0.98, 0.14], [sx * 0.2, 0.42, 0.3], 0.02).color(LEATHER).pbr(0.7).paint(0.004, 0.01));  // braces
    p.push(S.torus(0.27, 0.022).rot(14, 0, 0).at(0, 0.36, 0.1).color(LEATHER).pbr(0.75).paint(0.004, 0.018));         // the belt, lost under the gut
    for (let i = 0; i < 6; i++) { const a = -1.2 + i * 0.5; p.push(S.sphere(0.05).at(Math.sin(a) * 0.3, 0.84 + (i % 2) * 0.08, Math.cos(a) * 0.2).color(skin).tint(0.3, 20).paint(0.012, -0.01), S.sphere(0.06).at(Math.sin(a) * 0.3, 0.84 + (i % 2) * 0.08, Math.cos(a) * 0.2).color(0x2a1e14).paint(0.004)); }
    for (let i = 0; i < 4; i++) { const sp = onEll([0, 0.92, -0.08], [0.17, 0.1, 0.1], (rnd() - 0.5) * 3 + Math.PI, 0.3); boil(torso, sp.p, sp.n, 0.014); }
    grime(torso, [0, 0.8, -0.02], [0.27, 0.22, 0.19], 14, rnd, 0.03);
    grime(torso, [0, 0.45, 0], [0.2, 0.1, 0.15], 6, rnd, 0.025);
  }
  for (const sx of [1, -1]) for (let k = 0; k < 3; k++) torso.hard.push(H.sphere(0.014, 8).at(sx * 0.17, 0.92 - k * 0.08, 0.25 + k * 0.02).color(BRASS).pbr(0.35, 0.85).lod(1));
  torso.hard.push(H.box(0.08, 0.06, 0.02, 0.006).at(0, 0.33, 0.37).color(BRASS).pbr(0.4, 0.8));
  // a roll of carnival tickets on the belt, a strip trailing
  torso.hard.push(H.cyl(0.04, 0.04, 0.05, 16).rot(0, 0, 90).at(0.28, 0.38, 0.2).color(0xa89a70).pbr(0.8));
  torso.hard.push(H.sheet(0.035, 0.14, 1, 6, (u, v) => [0, 0, Math.sin(v * 6) * 0.008]).at(0.29, 0.3, 0.24).color(0x9a3a2a).pbr(0.8).lod(1));
  // the head: a big jowly daemon head with a wide barking maw, one great horn up through a straw boater
  const { head, jaw } = daemonHead(N, 'torso', [0, 0.97, 0.18], [0, 1.03, 0.25], 0.13, { sk, skin, eyes: 2, eyeCol: 0xe0c030, maw: 0.9, teeth: 11, tusks: true, tongue: true, ears: true, boils: 7,
    horns: [[[0.03, 1.12, 0.22], [0.2, 1, -0.05], 0.18, 0.026]] }, rnd);
  head.prims.push(sk(S.ellipsoid(0.11, 0.06, 0.08).at(0, 0.93, 0.3).blend(0.05)), sk(S.sphere(0.04).at(-0.08, 1.12, 0.2).blend(0.03)));
  head.hard.push(...boater(0.17, 0.065, cA, 0x9a8a50).map((h) => h.rot(-10, 0, 14).at(-0.02, 1.13, 0.22)));
  for (const sx of [1, -1]) head.hard.push(H.tube([[sx * 0.01, 0.975, 0.37], [sx * 0.07, 0.965, 0.36], [sx * 0.12, 0.98, 0.33], [sx * 0.13, 1.01, 0.32]], [0.012, 0.011, 0.006, 0.002], 12, 6).color(0x2a1a10).pbr(0.4));   // waxed moustache
  // arms: megaphone raised in the left fist, the spiked cane in the right
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', X = sideX(sx);
    const Sp = X([0.33, 0.9, 0.08]), El = X([0.45, 0.64, 0.14]), Wr = sx > 0 ? X([0.43, 0.45, 0.27]) : X([0.42, 0.46, 0.26]);
    const { up, fo } = addArm(N, nm, 'torso', Sp, El, Wr, [0.105, 0.085, 0.066], sk, { detail: 0.5, minRes: 22 });
    up.prims.push(sk(S.ellipsoid(0.1, 0.12, 0.1).at(...add3(lerp3(Sp, El, 0.45), [0, 0, 0.03])).blend(0.04)));
    fo.prims.push(sk(S.ellipsoid(0.088, 0.1, 0.088).at(...lerp3(El, Wr, 0.32)).blend(0.04)));
    fo.prims.push(sk(S.sphere(0.07).at(...El).blend(0.03)));
    up.prims.push(S.ellipsoid(0.12, 0.08, 0.12).at(...lerp3(Sp, El, 0.15)).color(cA).paint(0.01, 0.004));          // the waistcoat's shoulder
    for (let i = 0; i < 3; i++) { const b = onEll(lerp3(Sp, El, 0.5), [0.1, 0.12, 0.1], sx * (0.6 + i * 0.7), 0.1 - i * 0.2); boil(up, b.p, b.n, 0.018); }
    const g = add3(Wr, [0, -0.06, 0.06]);
    hand(fo, Wr, g, 0.068, sk, { axis: [1, 0, 0], nail: CLAWC });
    if (sx > 0) {
      // the megaphone: a dented brass cone, mouthpiece toward the head, bell forward and up
      const mg = N('megaphone', `fore${nm}`, g, { rig: 'horn', detail: 1 });
      const ax = norm3([-0.15, 0.35, 1]), L = 0.36, base = add3(g, mul3(ax, -0.05));
      const prof = []; for (let i = 0; i <= 8; i++) { const t = i / 8; prof.push([0.018 + Math.pow(t, 2.2) * 0.11, t * L]); }
      mg.hard.push(orient(H.lathe(prof, 20).shade((x, y, z) => { const n = noise3(x * 25, y * 25, z * 25); return Math.abs(y - L * 0.55) < 0.012 ? rgb(cA) : n > 0.66 ? rgb(0x5a4a20) : null; }).color(BRASS).pbr(0.32, 0.85), base, ax, [0, 1, 0]));
      mg.hard.push(orient(H.torus(0.128, 0.008, 24, 6).rot(90, 0, 0).at(0, L, 0), base, ax, [0, 1, 0]).color(GOLD).pbr(0.3, 0.9));
      mg.hard.push(orient(H.cyl(0.012, 0.016, 0.07, 10).at(0, -0.03, 0), base, ax, [0, 1, 0]).color(0x2a2018).pbr(0.6));
      mg.hard.push(orient(H.box(0.012, 0.05, 0.03).at(0.03, 0.08, 0), base, ax, [0, 1, 0]).color(LEATHER).pbr(0.7).lod(1));
    } else {
      // the cane: a striped cane topped by a brass knob, studded with nails near the end
      const cn = N('weapon', `fore${nm}`, g, { rig: 'weapon', detail: 1 });
      const ax = norm3([0.05, 0.25, 1]), top = add3(g, mul3(ax, -0.1)), end = add3(g, mul3(ax, 0.62));
      cn.hard.push(rod(top, end, 0.016, 0.022, 10).shade((x, y, z) => (Math.sin((x + y + z) * 120) > 0 ? rgb(cA) : rgb(CREAM))).color(CREAM).pbr(0.6));
      cn.hard.push(H.sphere(0.035, 14).at(...top).color(GOLD).pbr(0.3, 0.9));
      for (let i = 0; i < 9; i++) { const q = lerp3(g, end, 0.55 + (i / 9) * 0.42), a = i * 2.3; cn.hard.push(spike(q, [Math.cos(a), Math.sin(a), 0.2], 0.045, 0.01, 0x6a6458, [0, 0, 1], 0).pbr(0.4, 0.7)); }
    }
  }
  // a mite riding his right shoulder, clutching his ear
  {
    const c = [-0.32, 1.02, 0.04];
    const m = N('mite', 'torso', [c[0], c[1] - 0.04, c[2]], { rig: 'mite', detail: 1.4, minRes: 30 });
    const mt = mite(rnd, 0.05, tone(skin, 0.05, 0.1, 0.05), c);
    m.prims.push(...mt.prims); m.hard.push(...mt.hard);
  }
  flyCloud(N, 'torso', [0, 0.75, 0.15], 0.45, 14, rnd, 0.01, 0.45);
  return { kind: 'cboss.gutrot', attack: 'slam', nodes: finish(N.nodes) };
}

// =====================================================================================
//  THE JESTER KIN: Madame Mucus, Giggles the Bile-Piper, the carnival acrobats
// =====================================================================================
/** a hood point flopping from base b along pts (relative), sculpted, a bell at the tip: its own node (rig 'flops') */
function hoodFlop(N, parent, b, rel, r0, color, nm, bellC = BRASS) {
  const f = N(nm, parent, b, { rig: 'flops', detail: 0.8, minRes: 26 });
  const pts = [b, ...rel.map((d) => add3(b, d))], n = pts.length, radii = pts.map((_, i) => r0 * (1 - (i / (n - 1)) * 0.82));
  f.prims.push(...S.limb(pts, radii).map((q) => q.color(color).bump(r0 * 0.04, 2.5 / r0, 'weave').tint(0.12, 6).pbr(0.88).blend(r0 * 0.3)));
  f.hard.push(...bell(add3(pts[n - 1], [0, -r0 * 0.15, 0]), r0 * 0.55, bellC, true));
  return f;
}
/** a harlequin diamond pattern painted over an ellipsoid region (diamonds of colour c on whatever is under them) */
function diamonds(part, c, cy, R, rows, per, h, z0 = 0) {
  for (let j = 0; j < rows; j++) for (let i = 0; i < per; i++) {
    if ((i + j) % 2) continue;
    const a = (i / per) * Math.PI * 2 + (j % 2) * Math.PI / per, y = cy + (j - (rows - 1) / 2) * h;
    part.prims.push(S.box(h * 0.7, h * 0.7, R * 2.2).rot(0, 0, 45).rot(0, a / DEG, 0).at(0, y, z0).color(c).paint(0.003));
  }
}
/** a dagger along +Y from the grip: blade length L */
function dagger(L, metal = 0x6a665c, grip = LEATHER) {
  const outline = [[-0.012, 0], [0.014, 0], [0.012, L * 0.6], [0.004, L], [-0.01, L * 0.55]];
  return [
    H.extrude(outline, 0.006, 0.002).rot(0, 90, 0).color(metal).pbr(0.4, 0.75).shade((x, y, z) => (noise3(x * 60, y * 60, z * 60) > 0.6 ? rgb(0x9ab040) : null)),
    H.box(0.07, 0.014, 0.02, 0.004).at(0, -0.004, 0).color(BRASS).pbr(0.4, 0.8),
    H.cyl(0.011, 0.012, 0.07, 8).at(0, -0.045, 0).color(grip).pbr(0.85),
    H.sphere(0.014, 8).at(0, -0.085, 0).color(BRASS).pbr(0.4, 0.8).lod(1),
  ];
}

// ---- MADAME MUCUS ----
// rig: torso, head, jaw, legs, shins, arms, forearms, weapon[2] (the daggers), flops (the hood point), veil, skirt
function madameMucus(def, o = {}) {
  const skin = col(o.skin, 0xa8b870), cA = col(o.cloth, PURP), cB = col(o.cloth2, 0x3a8a6a), slime = 0xb8d050;
  const rnd = rng(hashStr((def.id || 'mucus') + ':mucus'));
  const sk = (q) => q.color(skin).bump(0.002, 30, 'noise').tint(0.22, 10).pbr(0.42, 0);
  const cl = (c0) => (q) => q.color(c0).bump(0.0015, 60, 'weave').tint(0.12, 14).pbr(0.75);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  // long thin legs in striped hose, pointed curling shoes
  const B = { skin, hip: 0.56, hipX: 0.075, knee: 0.3, ankle: 0.06, legR: [0.05, 0.036, 0.026], BC: [0, 0.73, 0.05], BR: [0.11, 0.1, 0.1], CC: [0, 0.9, 0.0], CR: [0.13, 0.12, 0.09],
    shX: 0.15, shY: 0.99, shR: 0.055, neck: [1.0, 1.08, 0.02], neckR: 0.035, pox: 3, legSk: cl(cA), foot: { kind: 'boot', len: 0.11, w: 0.034, col: cB, curl: true }, torsoDetail: 0.85, legDetail: 0.85 };
  const { torso, legs } = daemonFrame(N, B, sk, rnd);
  legs.forEach((lg) => { for (let k = 0; k < 7; k++) lg.up.prims.push(S.box(0.3, 0.018, 0.3).at(0, 0.3 + k * 0.04, 0).color(cB).paint(0.003)); for (let k = 0; k < 6; k++) lg.lo.prims.push(S.box(0.3, 0.018, 0.3).at(0, 0.07 + k * 0.04, 0).color(cB).paint(0.003)); });
  {
    const p = torso.prims;
    // the bodice: purple with green harlequin diamonds, a laced front, a tattered slime-stained skirt of strips
    p.push(S.ellipsoid(0.15, 0.24, 0.12).at(0, 0.84, 0.01).color(cA).paint(0.006, 0.006));
    diamonds(torso, cB, 0.84, 0.15, 4, 10, 0.07);
    for (let k = 0; k < 5; k++) p.push(S.capsule([-0.025, 0.76 + k * 0.035, 0.118], [0.025, 0.775 + k * 0.035, 0.118], 0.004).color(BONE).paint(0.002, 0.004));
    p.push(S.ellipsoid(0.09, 0.05, 0.05).at(0, 1.0, 0.07).color(skin).paint(0.01));
    p.push(S.torus(0.115, 0.012).at(0, 0.66, 0.0).color(LEATHER).pbr(0.6).paint(0.003, 0.012));
    pox(torso, [0, 0.97, -0.04], [0.12, 0.06, 0.08], 3, rnd, 0.009, [2.2, 4.0], [0, 0.6]);
    grime(torso, [0, 0.84, 0.01], [0.15, 0.24, 0.12], 10, rnd, 0.018);
  }
  for (const sx of [1, -1]) torso.hard.push(...bell([sx * 0.12, 0.64, 0.04], 0.022, GOLD, true));
  const skirt = N('skirt', 'torso', [0, 0.66, 0], { rig: 'skirt', detail: 1 });
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2, L = 0.2 + rnd() * 0.12, c0 = i % 2 ? cA : cB;
    skirt.hard.push(H.sheet(0.075, L, 1, 4, (u, v) => [0, 0, (1 - v) * (1 - v) * 0.05]).at(0, -L / 2, 0).rot(-6, 0, 0).rot(0, a / DEG, 0).at(Math.sin(a) * 0.12, 0.66, Math.cos(a) * 0.11).color(c0).pbr(0.85)
      .shade((x, y, z) => (y < -L * 0.2 && noise3(x * 40, y * 40, z * 40) > 0.55 ? rgb(slime) : null)));
  }
  // the head: a gaunt one-eyed face with a long hooked nose under a tall pointed hood; a veil of gauze over the mouth
  const { head, jaw } = daemonHead(N, 'torso', [0, 1.08, 0.02], [0, 1.15, 0.04], 0.07, { sk, skin, eyes: 1, eyeCol: 0x9ae040, maw: 0.6, teeth: 7, nose: false, boils: 2, lenZ: 1.15, detail: 1.25 }, rnd);
  head.prims.push(sk(S.capsule([0, 1.15, 0.12], [0, 1.08, 0.165], 0.016, 0.006).blend(0.01)));                   // the hooked nose
  head.prims.push(S.ellipsoid(0.085, 0.08, 0.08).at(0, 1.19, 0.0).color(cA).bump(0.001, 60, 'weave').pbr(0.8).blend(0.01));
  head.prims.push(S.ellipsoid(0.08, 0.04, 0.03).at(0, 1.18, 0.095).color(skin).paint(0.004));
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI - Math.PI / 2; head.prims.push(S.cone(0.022, 0.001, 0.05, 0.002).rot(180, 0, 0).at(Math.sin(a) * 0.08, 1.03, Math.cos(a) * 0.06 - 0.01).color(i % 2 ? cA : cB).pbr(0.85).blend(0.006)); }
  const veil = N('veil', 'head', [0, 1.13, 0.1], { rig: 'veil', detail: 1 });
  veil.hard.push(H.sheet(0.13, 0.11, 6, 6, (u, v) => [0, 0, Math.sin(u * Math.PI) * 0.018 + Math.sin(u * 20) * 0.003]).at(0, 1.075, 0.115).color(0x8a6a9a).pbr(0.6)
    .shade((x, y, z) => (noise3(x * 50, y * 50, z * 50) > 0.6 ? rgb(slime) : null)));
  hoodFlop(N, 'head', [0, 1.24, -0.01], [[0, 0.09, -0.03], [0.0, 0.17, -0.09], [0.0, 0.2, -0.17], [0, 0.17, -0.22]], 0.045, cA, 'flop');
  // long arms, a slime-dripping dagger in each hand
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', X = sideX(sx);
    const Sp = X([0.15, 0.99, 0.0]), El = X([0.2, 0.8, -0.02]), Wr = X([0.2, 0.62, 0.08]);
    const { up, fo } = addArm(N, nm, 'torso', Sp, El, Wr, [0.036, 0.03, 0.024], sk, { detail: 0.9, minRes: 26 });
    up.prims.push(S.ellipsoid(0.05, 0.05, 0.05).at(...Sp).color(sx > 0 ? cA : cB).paint(0.006, 0.006));
    for (let k = 0; k < 4; k++) up.prims.push(S.box(0.1, 0.02, 0.1).at(...add3(lerp3(Sp, El, 0.25 + k * 0.2), [0, 0, 0])).color(k % 2 ? cA : cB).paint(0.003));
    const g = add3(Wr, [0, -0.035, 0.03]);
    hand(fo, Wr, g, 0.026, sk, { axis: [1, 0, 0], nail: 0x2a3a10 });
    const w = N(`dagger${nm}`, `fore${nm}`, g, { rig: 'weapon', detail: 1 });
    w.hard.push(...dagger(0.2).map((h) => orient(h, g, [0, -0.15, 1], [sx, 0, 0])));
    w.hard.push(...drip(add3(g, [0, -0.02, 0.17]), 0.05, slime, 0.004));
  }
  return { kind: 'cboss.mucus', attack: 'thrust', nodes: finish(N.nodes) };
}

// ---- GIGGLES THE BILE-PIPER ----
// rig: torso, head, jaw, legs, shins, arms, forearms, flops[3], pipes (the bladder bag), weapon (the chanter)
function gigglesPiper(def, o = {}) {
  const skin = col(o.skin, 0x9aa86a), cA = col(o.cloth, 0xc8402a), cB = col(o.cloth2, 0x3a6a8a), cC = col(o.cloth3, 0xd8b84a);
  const rnd = rng(hashStr((def.id || 'giggles') + ':giggles'));
  const sk = (q) => q.color(skin).bump(0.0025, 26, 'noise').tint(0.26, 9).pbr(0.48, 0);
  const cl = (c0) => (q) => q.color(c0).bump(0.0015, 60, 'weave').tint(0.12, 14).pbr(0.82);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const B = { skin, hip: 0.5, hipX: 0.08, knee: 0.27, ankle: 0.06, legR: [0.05, 0.035, 0.026], BC: [0, 0.68, 0.08], BR: [0.17, 0.16, 0.16], CC: [0, 0.86, 0.0], CR: [0.15, 0.12, 0.1],
    shX: 0.16, shY: 0.93, shR: 0.06, neck: [0.95, 1.02, 0.02], neckR: 0.04, split: true, pox: 6, foot: { kind: 'boot', len: 0.13, w: 0.035, col: cC, curl: true }, torsoDetail: 0.75, legDetail: 0.85 };
  const { torso, legs } = daemonFrame(N, B, sk, rnd);
  legs.forEach((lg, i) => { lg.up.prims.slice(0, 3).forEach((q) => cl(i ? cA : cB)(q)); lg.lo.prims.slice(0, 3).forEach((q) => cl(i ? cB : cA)(q)); });
  {
    const p = torso.prims;
    // motley: a two-colour doublet riding up over the gut, a dagged hem, a frilled ruff
    p.push(S.ellipsoid(0.17, 0.15, 0.13).at(0, 0.88, -0.01).color(cA).paint(0.006, 0.006));
    p.push(S.box(0.4, 0.4, 0.4).at(-0.2, 0.88, 0).color(cB).paint(0.004));
    p.push(S.ellipsoid(0.16, 0.08, 0.13).at(0, 0.53, 0.0).color(cC).paint(0.005, 0.006));
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; p.push(S.cone(0.03, 0.001, 0.06, 0.003).rot(180, 0, 0).at(Math.sin(a) * 0.15, 0.48, Math.cos(a) * 0.14 + 0.02).color(i % 2 ? cA : cB).pbr(0.85).blend(0.008)); }
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; p.push(S.ellipsoid(0.03, 0.022, 0.012).rot(0, a / DEG, 0).at(Math.sin(a) * 0.075, 0.99, Math.cos(a) * 0.065 + 0.02).color(CREAM).pbr(0.8).blend(0.006)); }
    grime(torso, [0, 0.88, -0.01], [0.17, 0.15, 0.13], 12, rnd, 0.02);
  }
  for (let i = 0; i < 3; i++) torso.hard.push(H.sphere(0.012, 8).at(0, 0.9 - i * 0.05, 0.12 + i * 0.01).color(GOLD).pbr(0.35, 0.8).lod(1));
  // the head: a long grinning face, one eye, a three-pointed belled cap
  const { head } = daemonHead(N, 'torso', [0, 1.02, 0.02], [0, 1.1, 0.04], 0.075, { sk, skin, eyes: 2, eyeCol: 0xe0e040, maw: 0.9, teeth: 11, tongue: true, boils: 3, lenZ: 1.1, detail: 1.25,
    horns: [[[0.05, 1.16, 0.0], [0.6, 1, -0.2], 0.06, 0.012]] }, rnd);
  head.prims.push(S.ellipsoid(0.085, 0.07, 0.085).at(0, 1.15, 0.0).color(cA).bump(0.001, 60, 'weave').pbr(0.85).blend(0.01));
  head.prims.push(S.box(0.2, 0.2, 0.2).at(-0.1, 1.16, 0).color(cB).paint(0.003));
  head.prims.push(S.torus(0.08, 0.01).rot(-10, 0, 0).at(0, 1.13, 0.01).color(cC).pbr(0.8).blend(0.006));
  hoodFlop(N, 'head', [0.05, 1.2, 0.0], [[0.06, 0.06, 0], [0.13, 0.08, -0.01], [0.18, 0.03, 0.0], [0.19, -0.03, 0.01]], 0.034, cA, 'flopA');
  hoodFlop(N, 'head', [-0.05, 1.2, 0.0], [[-0.06, 0.06, 0], [-0.13, 0.08, -0.01], [-0.18, 0.03, 0.0], [-0.19, -0.03, 0.01]], 0.034, cB, 'flopB');
  hoodFlop(N, 'head', [0, 1.22, -0.03], [[0, 0.08, -0.03], [0, 0.14, -0.09], [0, 0.12, -0.16], [0, 0.07, -0.19]], 0.034, cC, 'flopC');
  // the arms: the chanter held to his mouth with both hands, the bag under the left arm
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', X = sideX(sx);
    const Sp = X([0.16, 0.93, 0.0]), El = X([0.21, 0.76, 0.06]), Wr = X([0.09, 0.82, 0.17]);
    const { up, fo } = addArm(N, nm, 'torso', Sp, El, Wr, [0.036, 0.03, 0.024], sk, { detail: 0.9, minRes: 26 });
    for (let k = 0; k < 3; k++) up.prims.push(S.box(0.1, 0.03, 0.1).at(...lerp3(Sp, El, 0.2 + k * 0.3)).color(k % 2 ? cC : (sx > 0 ? cA : cB)).paint(0.004));
    hand(fo, Wr, add3(Wr, [-sx * 0.02, 0.0, 0.03]), 0.026, sk, { open: true, curl: -0.6, long: 1.1, nail: CLAWC });
    if (sx < 0) {
      const w = N('chanter', `fore${nm}`, Wr, { rig: 'weapon', detail: 1 });
      const top = [0, 1.05, 0.14], bot = [0, 0.68, 0.26];
      w.hard.push(rod(top, bot, 0.012, 0.016, 10).color(BONE).pbr(0.5).shade((x, y, z) => (Math.sin(y * 160) > 0.75 ? rgb(0x2a1a10) : null)));
      w.hard.push(H.lathe([[0.016, 0], [0.03, -0.02], [0.045, -0.06], [0.001, -0.061]], 14).at(...bot).rot(-17, 0, 0).color(BONE).pbr(0.5));
    }
  }
  // the bagpipes: a pale veined bladder under the left arm, three bone drones over the shoulder, ribbons
  const bag = N('pipes', 'torso', [0.17, 0.82, 0.02], { rig: 'pipes', detail: 1, minRes: 30 });
  bag.prims.push(S.ellipsoid(0.09, 0.075, 0.11).rot(10, -20, 0).at(0.19, 0.8, 0.04).color(0xd8b8a0).bump(0.002, 40, 'noise').tint(0.2, 12).pbr(0.25));
  for (let i = 0; i < 6; i++) bag.prims.push(S.capsule(onEll([0.19, 0.8, 0.04], [0.09, 0.075, 0.11], rnd() * 6, rnd() - 0.5).p, onEll([0.19, 0.8, 0.04], [0.09, 0.075, 0.11], rnd() * 6, rnd() - 0.5).p, 0.003).color(0x9a3a4a).paint(0.002));
  for (let i = 0; i < 3; i++) {
    const b0 = [0.17 + i * 0.03, 0.86, -0.02], tip = [0.12 + i * 0.07, 1.25 - i * 0.07, -0.18 - i * 0.03];
    bag.hard.push(rod(b0, tip, 0.012, 0.009, 8).color(BONE).pbr(0.5));
    bag.hard.push(H.lathe([[0.009, 0], [0.02, 0.02], [0.028, 0.05], [0.001, 0.051]], 12).rot(0, 0, 0).at(0, 0, 0).at(...tip).color(BONE).pbr(0.5).lod(1));
    bag.hard.push(H.sheet(0.02, 0.15, 1, 5, (u, v) => [Math.sin(v * 5 + i) * 0.02, 0, 0]).at(tip[0], tip[1] - 0.09, tip[2] - 0.02).color(i % 2 ? cA : cC).pbr(0.85).lod(1));
  }
  bag.hard.push(rod([0.15, 0.85, 0.08], [0.02, 0.98, 0.15], 0.007, 0.007, 6).color(BONE).pbr(0.5));
  flyCloud(N, 'torso', [0, 0.8, 0.06], 0.3, 7, rnd, 0.008, 0.35);
  return { kind: 'cboss.giggles', attack: 'swing', nodes: finish(N.nodes) };
}

// ---- CARNIVAL ACROBAT ----
// rig: torso, head, jaw, legs, shins, arms, forearms, flops[2], ribbons
function carnivalAcrobat(def, o = {}) {
  const skin = col(o.skin, 0x9aa86a), cA = col(o.cloth, 0xc8402a), cB = col(o.cloth2, 0xd8b84a);
  const rnd = rng(hashStr((def.id || 'acro') + ':acro'));
  const sk = (q) => q.color(skin).bump(0.002, 30, 'noise').tint(0.22, 10).pbr(0.45, 0);
  const cl = (c0) => (q) => q.color(c0).bump(0.001, 60, 'weave').pbr(0.5);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const B = { skin, hip: 0.5, hipX: 0.07, knee: 0.27, ankle: 0.05, legR: [0.045, 0.032, 0.022], BC: [0, 0.66, 0.03], BR: [0.09, 0.09, 0.08], CC: [0, 0.82, 0.0], CR: [0.12, 0.1, 0.08],
    shX: 0.14, shY: 0.9, shR: 0.05, neck: [0.92, 0.98, 0.02], neckR: 0.032, pox: 2, legSk: cl(cA), foot: { kind: 'claw', len: 0.08, w: 0.028, toes: 3, clawLen: 0.02, col: skin }, torsoDetail: 0.9, legDetail: 0.9 };
  const { torso, legs } = daemonFrame(N, B, sk, rnd);
  legs[1].up.prims.slice(0, 3).forEach((q) => cl(cB)(q));
  torso.prims.push(S.ellipsoid(0.14, 0.32, 0.11).at(0, 0.74, 0.01).color(cA).paint(0.006, 0.004));
  diamonds(torso, cB, 0.74, 0.14, 5, 8, 0.07);
  grime(torso, [0, 0.74, 0.01], [0.14, 0.32, 0.11], 8, rnd, 0.016);
  torso.prims.push(S.ellipsoid(0.08, 0.04, 0.04).at(0, 0.93, 0.06).color(skin).paint(0.008));
  const { head } = daemonHead(N, 'torso', [0, 0.98, 0.02], [0, 1.05, 0.03], 0.062, { sk, skin, eyes: 2, eyeCol: 0xe0c040, maw: 0.8, teeth: 9, boils: 1, detail: 1.2,
    horns: [[[0.03, 1.09, 0.0], [0.3, 1, 0], 0.07, 0.01], [[-0.03, 1.09, 0.0], [-0.3, 1, 0], 0.07, 0.01]] }, rnd);
  head.prims.push(S.ellipsoid(0.066, 0.04, 0.066).at(0, 1.09, -0.01).color(cA).pbr(0.6).blend(0.008));
  hoodFlop(N, 'head', [0.04, 1.11, -0.01], [[0.04, 0.04, -0.01], [0.09, 0.03, -0.02], [0.11, -0.02, -0.02]], 0.022, cA, 'flopA', GOLD);
  hoodFlop(N, 'head', [-0.04, 1.11, -0.01], [[-0.04, 0.04, -0.01], [-0.09, 0.03, -0.02], [-0.11, -0.02, -0.02]], 0.022, cB, 'flopB', GOLD);
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', X = sideX(sx);
    const Sp = X([0.14, 0.9, 0.0]), El = X([0.2, 0.72, 0.0]), Wr = X([0.22, 0.55, 0.05]);
    const { fo } = addArm(N, nm, 'torso', Sp, El, Wr, [0.032, 0.026, 0.02], sk, { detail: 0.95, minRes: 26 });
    hand(fo, Wr, add3(Wr, [0, -0.04, 0.02]), 0.024, sk, { open: true, curl: 0.3, long: 1.6, nail: CLAWC });
  }
  // silk ribbons from the wrists' cuffs and the waist: they stream behind in flight
  const rb = N('ribbons', 'torso', [0, 0.62, -0.06], { rig: 'ribbons', detail: 1 });
  for (let i = 0; i < 3; i++) rb.hard.push(H.sheet(0.035, 0.42, 1, 10, (u, v) => [Math.sin((1 - v) * 7 + i * 2) * 0.03, 0, (1 - v) * 0.05]).at((i - 1) * 0.05, 0.42, -0.08).rot(-8, 0, 0).color(i % 2 ? cB : 0xe8e0d8).pbr(0.4));
  return { kind: 'cden.acrobat', attack: 'claw', nodes: finish(N.nodes) };
}

// =====================================================================================
//  THE BRUISERS: Chef Boils-in-the-Bag, Bobo the Bloat-Clown, Champ Puss-Knuckle
// =====================================================================================
/** a string of sausages hanging from a through pts */
function sausages(pts, r, color = 0x9a4a3a) {
  const out = [], c = rgb(color), d = rgb(tone(color, 0, 0, -0.15));
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], L = len3(sub3(b, a));
    out.push(orient(H.capsule(r, L * 0.92, 10).shade((x, y, z) => mixRgb(c, d, noise3(x * 80, y * 80, z * 80))).color(color).pbr(0.3), lerp3(a, b, 0.5), sub3(b, a)).lod(1));
  }
  out.push(H.tube(pts, r * 0.9, pts.length * 2, 5).color(color).pbr(0.3).from(2));
  return out;
}
/** a cleaver along +Y from the grip: a broad notched rectangle of rusty steel */
function cleaver(L = 0.3, W = 0.13, metal = 0x8a867c) {
  const outline = [[-0.012, 0.06], [W * 0.15, 0.06], [W, 0.08], [W * 1.02, L], [W * 0.1, L + 0.01], [-0.012, L * 0.9]];
  return [
    H.extrude(outline, 0.012, 0.003).rot(0, 90, 0).color(metal).pbr(0.42, 0.7).shade((x, y, z) => { const n = noise3(x * 30, y * 30, z * 30); return z > W * 0.85 ? rgb(0xc8c4ba) : n > 0.62 ? rgb(RUST) : n < 0.22 ? rgb(0x7a2a1a) : null; }),
    H.cyl(0.016, 0.018, 0.12, 8).at(0, 0.0, 0).color(WOOD).pbr(0.8),
    H.torus(0.012, 0.005, 10, 5).rot(0, 90, 0).at(0, L * 0.85, W * 0.25).color(IRON).lod(1),
  ];
}

// ---- CHEF BOILS-IN-THE-BAG ----
// rig: torso, head, jaw, legs, shins, arms, forearms, weapon (cleaver), ladle, hat, flies
function chefBoils(def, o = {}) {
  const skin = col(o.skin, 0xb0a070), apron = col(o.apron, 0xe8e0c8), hatC = col(o.hat, 0xf0ece0), check = 0x3a3a5a;
  const rnd = rng(hashStr((def.id || 'chef') + ':chef'));
  const sk = (q) => q.color(skin).bump(0.003, 22, 'noise').tint(0.32, 8).pbr(0.5, 0);
  const cl = (c0) => (q) => q.color(c0).bump(0.002, 50, 'weave').tint(0.1, 14).pbr(0.9);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const B = { skin, hip: 0.4, hipX: 0.13, knee: 0.22, ankle: 0.065, legR: [0.095, 0.07, 0.052], BC: [0, 0.6, 0.11], BR: [0.28, 0.25, 0.26], CC: [0, 0.84, 0.0], CR: [0.25, 0.16, 0.17],
    shX: 0.27, shY: 0.88, shR: 0.1, neck: [0.9, 0.97, 0.04], neckR: 0.09, pox: 16, legSk: cl(0x4a4a5a), foot: { kind: 'boot', len: 0.14, w: 0.05, col: 0x2a2018 }, torsoDetail: 0.6 };
  const { torso, legs } = daemonFrame(N, B, sk, rnd);
  legs.forEach((lg) => { for (let k = 0; k < 6; k++) lg.up.prims.push(S.box(0.3, 0.015, 0.3).at(0, 0.25 + k * 0.03, 0).color(check).paint(0.003)); });
  {
    const p = torso.prims;
    // a chef's jacket strained across the chest (cream, double-breasted), the bare gut bursting out below; a great apron over it all
    p.push(S.ellipsoid(0.27, 0.19, 0.19).at(0, 0.83, 0.0).color(apron).paint(0.008, 0.008));
    p.push(S.ellipsoid(0.12, 0.07, 0.06).at(0, 0.95, 0.12).color(skin).paint(0.01));
    // the apron: a stained sheet tied at the back, hanging over the gut
    p.push(S.box(0.4, 0.5, 0.5, 0.04).at(0, 0.5, 0.18).color(apron).paint(0.006, 0.01));
    p.push(S.torus(0.28, 0.016).rot(8, 0, 0).at(0, 0.7, 0.07).color(apron).pbr(0.9).paint(0.004, 0.014));
    for (let i = 0; i < 9; i++) { const sp = onEll(B.BC, B.BR, (rnd() - 0.5) * 1.6, rnd() * 0.9 - 0.7); p.push(S.ellipsoid(0.012 + rnd() * 0.02, 0.03 + rnd() * 0.03, 0.03).at(...sp.p).color(i % 3 ? 0x8a5a3a : 0x9a8a4a).paint(0.012)); }
    pox(torso, [0, 0.9, -0.06], [0.2, 0.1, 0.12], 8, rnd, 0.016, [2.4, 4.0], [0, 0.6]);
    grime(torso, [0, 0.83, 0.0], [0.27, 0.19, 0.19], 14, rnd, 0.03);
  }
  for (let i = 0; i < 3; i++) for (const sx of [1, -1]) torso.hard.push(H.sphere(0.012, 8).at(sx * 0.08, 0.92 - i * 0.05, 0.16 + i * 0.01).color(0xe8e0c8).pbr(0.5).lod(1));
  // apron flap below the gut, and the apron's front pocket with a meat hook in it
  const flap = N('apron', 'torso', [0, 0.45, 0.32], { rig: 'skirt', detail: 1 });
  flap.hard.push(H.sheet(0.42, 0.32, 14, 14, (u, v) => [0, 0, Math.sin(u * Math.PI) * 0.06 - (1 - v) * 0.03]).at(0, 0.3, 0.33).color(apron).pbr(0.9)
    .shade((x, y, z) => { const n = noise3(x * 12, y * 12, z * 12); return n > 0.66 ? rgb(0x9a6a4a) : n < 0.22 ? rgb(0xa89a6a) : null; }));
  // the head: a fat jowly face, piggy eyes, a broad grin, a towering pleated toque
  const { head } = daemonHead(N, 'torso', [0, 0.96, 0.05], [0, 1.06, 0.09], 0.11, { sk, skin, eyes: 2, eyeCol: 0xd8a030, maw: 0.85, teeth: 11, tongue: true, ears: true, boils: 7, detail: 1.1 }, rnd);
  for (const sx of [1, -1]) head.prims.push(sk(S.sphere(0.05).at(sx * 0.07, 1.0, 0.13).blend(0.03)));          // the jowls
  const hat = N('hat', 'head', [0, 1.15, 0.06], { rig: 'hat', detail: 1 });
  hat.hard.push(H.cyl(0.1, 0.1, 0.05, 24).at(0, 1.17, 0.06).color(hatC).pbr(0.9));
  hat.hard.push(H.lathe([[0.001, 0], [0.1, 0], [0.12, 0.05], [0.15, 0.13], [0.16, 0.2], [0.13, 0.25], [0.06, 0.27], [0.001, 0.27]], 24).at(0, 1.19, 0.05).color(hatC).pbr(0.9)
    .shade((x, y, z) => (Math.sin(Math.atan2(z, x) * 14) > 0.85 ? rgb(tone(hatC, 0, 0, -0.12)) : noise3(x * 20, y * 20, z * 20) > 0.7 ? rgb(0x9a8a5a) : null)));
  // sausage links slung round his neck
  const sl = []; for (let i = 0; i <= 12; i++) { const a = -Math.PI * 0.7 + (i / 12) * Math.PI * 1.4; sl.push([Math.sin(a) * 0.24, 0.99 - 0.17 * Math.cos(a) ** 2, Math.cos(a) * 0.19 + 0.04]); }
  torso.hard.push(...sausages(sl, 0.022));
  // arms: cleaver in the right, ladle in the left
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', X = sideX(sx);
    const Sp = X([0.28, 0.88, 0.0]), El = X([0.37, 0.66, 0.06]), Wr = X([0.34, 0.48, 0.17]);
    const { up, fo } = addArm(N, nm, 'torso', Sp, El, Wr, [0.09, 0.07, 0.054], sk, { detail: 0.6, minRes: 22 });
    up.prims.push(S.ellipsoid(0.1, 0.12, 0.1).at(...lerp3(Sp, El, 0.3)).color(apron).paint(0.008, 0.006));
    up.prims.push(S.torus(0.085, 0.015).rot(0, 0, sx * 60).at(...lerp3(Sp, El, 0.62)).color(apron).pbr(0.9).blend(0.008));
    const b = onEll(lerp3(El, Wr, 0.5), [0.07, 0.08, 0.07], sx * 1.0, 0.1); boil(fo, b.p, b.n, 0.014);
    const g = add3(Wr, [0, -0.055, 0.05]);
    hand(fo, Wr, g, 0.056, sk, { axis: [1, 0, 0], nail: CLAWC });
    if (sx < 0) {
      const w = N('weapon', `fore${nm}`, g, { rig: 'weapon', detail: 1 });
      w.hard.push(...cleaver(0.38, 0.2).map((h) => orient(h.at(0, -0.04, 0), g, [0, 0.35, 1], [0, -1, 0])));
    } else {
      const w = N('ladle', `fore${nm}`, g, { rig: 'ladle', detail: 1 });
      const ax = norm3([0, 0.3, 1]), end = add3(g, mul3(ax, 0.42));
      w.hard.push(rod(add3(g, mul3(ax, -0.08)), end, 0.012, 0.01, 8).color(0x8a8278).pbr(0.4, 0.7));
      w.hard.push(H.sphere(0.07, 16, 8).scale(1, 0.7, 1).at(end[0], end[1] - 0.05, end[2] + 0.04).color(0x8a8278).pbr(0.4, 0.75));
      w.hard.push(H.cyl(0.06, 0.06, 0.01, 14).at(end[0], end[1] - 0.025, end[2] + 0.04).color(0x8a9a3a).pbr(0.15).glow(0.2));
      w.hard.push(...drip([end[0], end[1] - 0.09, end[2] + 0.04], 0.07, 0x8a9a3a, 0.006));
    }
  }
  flyCloud(N, 'torso', [0, 0.8, 0.08], 0.38, 9, rnd, 0.009, 0.35);
  return { kind: 'cboss.chef', attack: 'swing', nodes: finish(N.nodes) };
}

// ---- BOBO THE BLOAT-CLOWN ----
// rig: torso, belly (swells and bursts), head, jaw, legs, shins, arms, forearms, balloons, hat
function boboClown(def, o = {}) {
  const skin = col(o.skin, 0xe0d0c0), nose = col(o.nose, 0xc8202a), cA = col(o.cloth, 0xd8b84a), stripe = col(o.stripe, 0xc8202a), hair = 0x6a7a2a, rot = col(o.rot, 0xb890a0);
  // the limbs: the motley gone to filth, saturation knocked out, grimed toward bile and mould
  const limbA = mix(tone(cA, 0, -0.25, -0.06), 0x5a5030, 0.4), limbB = mix(tone(stripe, 0, -0.25, -0.05), 0x4a3020, 0.4);
  const rnd = rng(hashStr((def.id || 'bobo') + ':bobo'));
  const sk = (q) => q.color(rot).bump(0.003, 22, 'noise').tint(0.3, 8).pbr(0.5, 0);
  const face = (q) => q.color(skin).bump(0.002, 30, 'noise').tint(0.08, 10).pbr(0.6, 0);
  const cl = (c0) => (q) => q.color(c0).bump(0.002, 50, 'weave').tint(0.12, 14).pbr(0.85);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const B = { skin: rot, hip: 0.38, hipX: 0.13, knee: 0.21, ankle: 0.06, legR: [0.09, 0.065, 0.05], BC: [0, 0.6, 0.02], BR: [0.22, 0.2, 0.18], CC: [0, 0.84, -0.01], CR: [0.24, 0.16, 0.15],
    shX: 0.26, shY: 0.88, shR: 0.1, neck: [0.9, 0.96, 0.03], neckR: 0.085, pox: 0, legSk: cl(limbB), foot: { kind: 'boot', len: 0.26, w: 0.07, col: 0x5a2a20 }, torsoDetail: 0.6 };
  const { torso, legs } = daemonFrame(N, B, sk, rnd);
  legs.forEach((lg, i) => {
    for (let k = 0; k < 5; k++) lg.up.prims.push(S.box(0.3, 0.02, 0.3).at(0, 0.24 + k * 0.035, 0).color(limbA).paint(0.003)); lg.up.prims.push(S.sphere(0.03).at((i ? -1 : 1) * 0.15, 0.28, 0.09).color(0x3a4a4a).paint(0.004, 0.006));
    grime(lg.up, lerp3(lg.J, lg.K, 0.5), [0.1, 0.12, 0.1], 8, rnd, 0.03); grime(lg.lo, lerp3(lg.K, lg.A, 0.5), [0.08, 0.1, 0.08], 6, rnd, 0.025);
    for (let k = 0; k < 2; k++) { const sp = onEll(lerp3(lg.K, lg.A, 0.4 + k * 0.2), [0.07, 0.08, 0.07], (rnd() - 0.5) * 3, 0); lg.lo.prims.push(S.sphere(0.03).at(...sp.p).color(rot).paint(0.008, -0.004)); boil(lg.lo, sp.p, sp.n, 0.012); }
  });
  {
    const p = torso.prims;
    // baggy clown suit on the chest and shoulders, big pompom buttons; the vast belly is its own node
    p.push(S.ellipsoid(0.26, 0.2, 0.17).at(0, 0.82, -0.01).color(cA).paint(0.008, 0.008));
    vstripes(torso, stripe, 0.82, 0.4, 7, 0.26, 0, -0.01, 0.04);
    p.push(cl(cA)(S.ellipsoid(0.22, 0.12, 0.18).at(0, 0.45, 0.0).blend(0.03)));
    // the ruff: a big pleated collar
    for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; p.push(S.ellipsoid(0.07, 0.04, 0.02).rot(0, a / DEG, 0).rot(-20 * Math.cos(a), 0, 0).at(Math.sin(a) * 0.14, 0.95 + Math.cos(a * 2) * 0.005, Math.cos(a) * 0.12 + 0.02).color(i % 2 ? CREAM : 0xd8d0f0).pbr(0.8).blend(0.01)); }
  }
  const bel = N('belly', 'torso', [0, 0.6, 0.1], { rig: 'belly', detail: 0.65 });
  bel.prims.push(cl(cA)(S.ellipsoid(0.3, 0.27, 0.28).at(0, 0.6, 0.1)));
  vstripes(bel, stripe, 0.6, 0.6, 8, 0.3, 0, 0.1, 0.06);
  for (let i = 0; i < 3; i++) { bel.prims.push(S.sphere(0.035).at(0, 0.78 - i * 0.13, 0.36 - Math.abs(i - 1) * 0.03).color(i === 1 ? 0x3a6a8a : stripe).pbr(0.9).blend(0.01)); }
  // a tear in the belly cloth, bloated green flesh pressing through, boils on it
  bel.prims.push(S.ellipsoid(0.1, 0.08, 0.08).at(0.13, 0.52, 0.33).color(rot).paint(0.01, 0.015));
  for (let i = 0; i < 4; i++) { const sp = onEll([0.13, 0.52, 0.31], [0.08, 0.07, 0.05], (rnd() - 0.5) * 1.5, (rnd() - 0.5) * 1.2); boil(bel, sp.p, sp.n, 0.014); }
  grime(bel, [0, 0.6, 0.1], [0.3, 0.27, 0.28], 30, rnd, 0.05);
  grime(torso, [0, 0.82, -0.01], [0.26, 0.2, 0.17], 14, rnd, 0.04);
  pox(bel, [0, 0.6, 0.1], [0.3, 0.27, 0.28], 6, rnd, 0.016, [-2, 2], [-0.6, 0.6]);
  // the head: white face paint, a red ball nose, blue diamond eyes, a huge red-lipped grin, green tufts of hair, a tiny hat
  const { head } = daemonHead(N, 'torso', [0, 0.96, 0.04], [0, 1.06, 0.07], 0.11, { sk: face, skin, eyes: 2, eyeCol: 0x3a9ae0, maw: 0.95, teeth: 13, tongue: true, nose: false, boils: 0, brow: false, detail: 1.1 }, rnd);
  head.prims.push(S.ellipsoid(0.11, 0.05, 0.05).at(0, 0.995, 0.17).color(0xc8202a).paint(0.008, 0.004));                          // the painted lips
  for (const sx of [1, -1]) head.prims.push(S.box(0.05, 0.05, 0.05).rot(0, 0, 45).at(sx * 0.038, 1.08, 0.165).color(0x3a6aa0).paint(0.004));
  head.hard.push(H.sphere(0.035, 18).at(0, 1.05, 0.2).color(nose).pbr(0.25).shade((x, y, z) => (y > 0.02 && z > 0 ? rgb(0xf08080) : null)));
  for (const sx of [1, -1]) for (let i = 0; i < 6; i++) head.prims.push(S.sphere(0.035).at(sx * (0.1 + (i % 3) * 0.025), 1.08 + Math.floor(i / 3) * 0.04, 0.02 - (i % 3) * 0.02).color(hair).bump(0.004, 50, 'fur').pbr(0.95).blend(0.015));
  const hat = N('hat', 'head', [0.02, 1.16, 0.04], { rig: 'hat', detail: 1 });
  hat.hard.push(H.lathe([[0.001, 0], [0.055, 0], [0.055, 0.008], [0.032, 0.01], [0.03, 0.07], [0.034, 0.075], [0.001, 0.075]], 18).rot(0, 0, -14).at(0.02, 1.16, 0.04).color(0x2a3a7a).pbr(0.8));
  hat.hard.push(H.sphere(0.012, 8).at(-0.005, 1.25, 0.04).color(YEL).pbr(0.6).lod(1));
  // arms in baggy sleeves with frilled cuffs; a bunch of balloons tied to the left wrist
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', X = sideX(sx);
    const Sp = X([0.27, 0.88, 0.0]), El = X([0.4, 0.67, 0.02]), Wr = X([0.42, 0.48, 0.12]);
    const { up, fo } = addArm(N, nm, 'torso', Sp, El, Wr, [0.085, 0.068, 0.05], cl(i2c(sx, limbA, limbB)), { detail: 0.6, minRes: 22 });
    up.prims.push(cl(i2c(sx, limbA, limbB))(S.ellipsoid(0.1, 0.12, 0.1).at(...lerp3(Sp, El, 0.5)).blend(0.03)));
    fo.prims.push(cl(i2c(sx, limbA, limbB))(S.ellipsoid(0.08, 0.1, 0.08).at(...lerp3(El, Wr, 0.4)).blend(0.03)));
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; fo.prims.push(S.ellipsoid(0.04, 0.025, 0.012).rot(0, a / DEG, 0).at(...add3(lerp3(El, Wr, 0.88), [Math.sin(a) * 0.06, 0, Math.cos(a) * 0.06])).color(i % 3 ? 0xa89a78 : 0x6a6a3a).pbr(0.8).blend(0.008)); }
    grime(up, lerp3(Sp, El, 0.5), [0.1, 0.12, 0.1], 9, rnd, 0.035); grime(fo, lerp3(El, Wr, 0.45), [0.08, 0.1, 0.08], 7, rnd, 0.03);
    { const sp = onEll(lerp3(Sp, El, 0.55), [0.1, 0.12, 0.1], sx * 1.4, 0); up.prims.push(S.sphere(0.05).at(...sp.p).color(rot).paint(0.01, -0.006)); boil(up, sp.p, sp.n, 0.016); }
    const g = add3(Wr, [0, -0.06, 0.04]);
    hand(fo, Wr, g, 0.06, face, { axis: [1, 0, 0] });
    if (sx > 0) {
      const bl = N('balloons', `fore${nm}`, g, { rig: 'balloons', detail: 1 });
      const cs = [0x8a2a24, 0xa89038, 0x3a5a7a, 0x7a8a3a, 0x8a5a6a];
      for (let i = 0; i < 5; i++) {
        const a = i * 1.3, top = add3(g, [Math.cos(a) * 0.1 + 0.05, 0.62 + (i % 2) * 0.1, Math.sin(a) * 0.08]);
        bl.hard.push(H.tube([g, lerp3(g, top, 0.5), add3(top, [0, -0.07, 0])], 0.002, 8, 3).color(CREAM).pbr(0.8).lod(1));
        bl.hard.push(H.sphere(0.07, 14).scale(0.92, 1.12, 0.92).at(...top).color(cs[i]).pbr(0.25));
      }
    }
  }
  flyCloud(N, 'torso', [0, 0.8, 0.1], 0.36, 8, rnd, 0.009, 0.35);
  return { kind: 'cboss.bobo', attack: 'slam', nodes: finish(N.nodes) };
}
const i2c = (sx, a, b) => (sx > 0 ? a : b);

// ---- CHAMP PUSS-KNUCKLE ----
// rig: torso, head, jaw, legs, shins, arms, forearms, belt
function pussKnuckle(def, o = {}) {
  const skin = col(o.skin, 0x9aa66a), trunks = col(o.trunks, RED), beltC = col(o.belt, 0xd8b84a);
  const rnd = rng(hashStr((def.id || 'puss') + ':puss'));
  const sk = (q) => q.color(skin).bump(0.003, 24, 'noise').tint(0.3, 9).pbr(0.45, 0);
  const cl = (c0) => (q) => q.color(c0).bump(0.0015, 50, 'weave').pbr(0.55);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const B = { skin, hip: 0.4, hipX: 0.12, knee: 0.22, ankle: 0.06, legR: [0.088, 0.064, 0.048], BC: [0, 0.58, 0.07], BR: [0.22, 0.19, 0.2], CC: [0, 0.83, -0.01], CR: [0.28, 0.18, 0.17],
    shX: 0.3, shY: 0.9, shR: 0.13, neck: [0.92, 0.97, 0.03], neckR: 0.1, pox: 8, foot: { kind: 'boot', len: 0.13, w: 0.05, col: 0x5a2a1a }, torsoDetail: 0.6 };
  const { torso, legs } = daemonFrame(N, B, sk, rnd);
  legs.forEach((lg, i) => { lg.up.prims.push(cl(trunks)(S.ellipsoid(0.1, 0.07, 0.1).at((i ? -1 : 1) * 0.13, 0.36, 0).blend(0.02))); lg.lo.prims.push(S.box(0.2, 0.1, 0.2).at((i ? -1 : 1) * 0.135, 0.1, 0.03).color(0x5a2a1a).paint(0.006)); });
  {
    const p = torso.prims;
    p.push(cl(trunks)(S.ellipsoid(0.22, 0.12, 0.19).at(0, 0.43, 0.0).blend(0.03)));
    p.push(S.box(0.03, 0.2, 0.6).at(0.1, 0.43, 0).color(CREAM).paint(0.003)); p.push(S.box(0.03, 0.2, 0.6).at(-0.1, 0.43, 0).color(CREAM).paint(0.003));
    // great slab pecs, a hairy chest, a lopsided crest of muscle up to the neck
    for (const sx of [1, -1]) p.push(sk(S.ellipsoid(0.13, 0.085, 0.07).rot(0, 0, sx * -10).at(sx * 0.11, 0.87, 0.12).blend(0.04)));
    p.push(S.ellipsoid(0.06, 0.07, 0.05).at(0, 0.86, 0.18).color(0x5a5a2a).bump(0.003, 60, 'fur').paint(0.02));
    pox(torso, [0, 0.9, -0.08], [0.2, 0.1, 0.1], 5, rnd, 0.015, [2.4, 4.0], [0, 0.6]);
    // a stitched old wound across the gut
    p.push(S.capsule([-0.15, 0.62, 0.22], [0.12, 0.52, 0.25], 0.007).color(0x6a2a24).paint(0.004, -0.002));
    grime(torso, [0, 0.43, 0.0], [0.22, 0.12, 0.19], 6, rnd, 0.025);
  }
  // the champion's belt: a gold plate with a skull, studs round the strap
  const belt = N('belt', 'torso', [0, 0.5, 0.2], { rig: 'belt', detail: 1 });
  belt.prims.push(S.torus(0.215, 0.032).rot(4, 0, 0).at(0, 0.5, 0.06).color(0x5a2a1a).pbr(0.6));
  belt.hard.push(H.cyl(0.11, 0.11, 0.025, 24).rot(90, 0, 0).at(0, 0.5, 0.29).color(beltC).pbr(0.25, 0.95).shade((x, y, z) => (Math.hypot(x, y) > 0.09 ? rgb(GOLD) : null)));
  belt.hard.push(H.sphere(0.045, 14).scale(1, 1.1, 0.6).at(0, 0.51, 0.31).color(BONE).pbr(0.5));
  for (const sx of [1, -1]) belt.hard.push(H.sphere(0.011, 6).at(sx * 0.016, 0.515, 0.335).color(0x1a1008).lod(1));
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; if (Math.cos(a) > 0.6) continue; belt.hard.push(H.sphere(0.01, 6).at(Math.sin(a) * 0.245, 0.5, Math.cos(a) * 0.225 + 0.06).color(GOLD).pbr(0.3, 0.9).lod(1)); }
  // the head: small and bald on that neck, a topknot, cauliflower ears, a broken-toothed grin, a curled moustache
  const { head } = daemonHead(N, 'torso', [0, 0.97, 0.04], [0, 1.04, 0.07], 0.085, { sk, skin, eyes: 2, eyeCol: 0xe0a030, maw: 0.8, teeth: 7, tusks: true, boils: 3, detail: 1.2 }, rnd);
  for (const sx of [1, -1]) head.prims.push(sk(S.sphere(0.03).at(sx * 0.085, 1.04, 0.05).bump(0.006, 40, 'noise').blend(0.012)));
  head.prims.push(S.capsule([0, 1.12, 0.03], [0, 1.18, -0.02], 0.022, 0.012).color(0x1a1410).bump(0.003, 60, 'fur').pbr(0.8).blend(0.01));
  head.hard.push(H.torus(0.018, 0.006, 12, 6).rot(90, 0, 0).at(0, 1.13, 0.025).color(GOLD).pbr(0.3, 0.9).lod(1));
  for (const sx of [1, -1]) head.hard.push(H.tube([[sx * 0.008, 0.995, 0.15], [sx * 0.05, 0.99, 0.145], [sx * 0.08, 1.0, 0.125], [sx * 0.085, 1.025, 0.115], [sx * 0.07, 1.035, 0.12]], [0.009, 0.008, 0.005, 0.003, 0.002], 12, 6).color(0x1a1410).pbr(0.4));
  // huge arms, fists the size of his head wrapped in grubby tape, the knuckles swollen with pus
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', X = sideX(sx);
    const Sp = X([0.31, 0.9, 0.0]), El = X([0.42, 0.67, 0.05]), Wr = X([0.38, 0.5, 0.17]);
    const { up, fo } = addArm(N, nm, 'torso', Sp, El, Wr, [0.1, 0.085, 0.07], sk, { detail: 0.6, minRes: 22 });
    up.prims.push(sk(S.ellipsoid(0.1, 0.12, 0.1).at(...add3(lerp3(Sp, El, 0.45), [0, 0, 0.03])).blend(0.04)));
    fo.prims.push(sk(S.ellipsoid(0.09, 0.11, 0.09).at(...lerp3(El, Wr, 0.3)).blend(0.04)));
    const g = add3(Wr, [0, -0.07, 0.06]);
    hand(fo, Wr, g, 0.085, sk, { axis: [1, 0, 0] });
    for (let k = 0; k < 4; k++) fo.prims.push(S.torus(0.075, 0.012).rot(70, 0, 0).at(...add3(Wr, [0, -0.01 - k * 0.022, 0.02 + k * 0.012])).color(0xd8d0b0).pbr(0.9).blend(0.01));
    for (let k = 0; k < 4; k++) { const q = add3(g, [(k - 1.5) * 0.04, 0.0, 0.08]); boil(fo, q, [0, 0.3, 1], 0.018); }
    if (sx > 0) up.prims.push(S.ellipsoid(0.04, 0.03, 0.05).at(...add3(lerp3(Sp, El, 0.4), [0.07, 0, 0.03])).color(0x3a4a7a).paint(0.004));
  }
  return { kind: 'cboss.puss', attack: 'slam', nodes: finish(N.nodes) };
}

// =====================================================================================
//  THE BIG TOP AND THE BELL-TOWER: Ringmaster Morbidus, the Campanologist of Decay, Festerglut the Leechlord
// =====================================================================================
/** a top hat built about its base (origin), height h, brim r */
function topHat(r, h, color, band) {
  return [
    H.lathe([[0.001, 0], [r, 0], [r * 1.02, r * 0.08], [r * 0.62, r * 0.06], [r * 0.6, h * 0.5], [r * 0.66, h], [r * 0.66, h + 0.004], [0.001, h + 0.004]], 24).color(color).pbr(0.75)
      .shade((x, y, z) => (noise3(x * 30, y * 30, z * 30) > 0.68 ? rgb(tone(color, 0, 0, 0.08)) : null)),
    H.cyl(r * 0.625, r * 0.605, h * 0.2, 24, true).at(0, h * 0.14, 0).color(band).pbr(0.6),
  ];
}
/** a whip of n segments hanging from the hand at g along pts: each a node (rig 'whip') parented to the last */
function whipNodes(N, parent, pts, r0, color) {
  let par = parent;
  for (let i = 0; i < pts.length - 1; i++) {
    const nd = N(`whip${i}`, par, pts[i], { rig: 'whip', detail: 1 });
    const r = r0 * (1 - i / (pts.length - 1) * 0.8);
    nd.hard.push(rod(pts[i], pts[i + 1], r, r * 0.85, 6).color(color).pbr(0.6).shade((x, y, z) => (Math.sin((x + y + z) * 300) > 0.3 ? rgb(tone(color, 0, 0, -0.08)) : null)));
    par = `whip${i}`;
  }
}

// ---- RINGMASTER MORBIDUS ----
// rig: torso, head, jaw, legs, shins, arms, forearms, whip[5], weapon (cane), hat, tails, flies
function ringmasterMorbidus(def, o = {}) {
  const skin = col(o.skin, 0x8a9a5a), coat = col(o.coat, 0x7a1a24), hatC = col(o.hat, 0x1a1a1a), gold = GOLD, glove = 0xe8e4d8;
  const rnd = rng(hashStr((def.id || 'morbidus') + ':morbidus'));
  const sk = (q) => q.color(skin).bump(0.003, 24, 'noise').tint(0.3, 9).pbr(0.5, 0);
  const cl = (c0) => (q) => q.color(c0).bump(0.0015, 60, 'weave').tint(0.1, 14).pbr(0.7);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const B = { skin, hip: 0.56, hipX: 0.11, knee: 0.3, ankle: 0.07, legR: [0.075, 0.055, 0.042], BC: [0, 0.74, 0.08], BR: [0.23, 0.21, 0.22], CC: [0, 0.98, -0.01], CR: [0.22, 0.15, 0.15],
    shX: 0.24, shY: 1.03, shR: 0.09, neck: [1.05, 1.12, 0.03], neckR: 0.075, pox: 7, legSk: cl(0x2a2a2a), foot: { kind: 'boot', len: 0.13, w: 0.045, col: 0x141210 }, torsoDetail: 0.62, legDetail: 0.7 };
  const { torso, legs } = daemonFrame(N, B, sk, rnd);
  legs.forEach((lg) => { for (let k = 0; k < 5; k++) lg.up.prims.push(S.box(0.012, 0.4, 0.4).rot(0, k * 36, 0).at(lg.J[0], 0.42, 0).color(0xd8d0c0).paint(0.002)); for (let k = 0; k < 5; k++) lg.lo.prims.push(S.box(0.012, 0.2, 0.4).rot(0, k * 36, 0).at(lg.K[0], 0.25, 0.03).color(0xd8d0c0).paint(0.002)); lg.lo.prims.push(S.box(0.2, 0.12, 0.2).at(lg.A[0], 0.12, 0.0).color(0x141210).paint(0.008, 0.006)); });
  {
    const p = torso.prims;
    p.push(cl(0x2a2a2a)(S.ellipsoid(0.2, 0.1, 0.16).at(0, 0.6, 0)));
    // the crimson tailcoat: shoulders, back and sides, hanging open over the gut; gold frogging across the chest; a waistcoat
    p.push(S.ellipsoid(0.26, 0.3, 0.22).at(0, 0.92, -0.04).color(coat).paint(0.006, 0.01));
    p.push(S.ellipsoid(0.13, 0.28, 0.12).at(0, 0.86, 0.17).color(0xd8b84a).paint(0.01, 0.004));
    p.push(S.ellipsoid(0.1, 0.2, 0.1).at(0, 0.72, 0.24).color(skin).paint(0.03));
    for (let k = 0; k < 4; k++) for (const sx of [1, -1]) p.push(S.capsule([sx * 0.08, 1.02 - k * 0.055, 0.15], [sx * 0.16, 1.02 - k * 0.055, 0.12], 0.008).color(gold).pbr(0.35, 0.8).paint(0.003, 0.008));
    for (const sx of [1, -1]) p.push(S.capsule([sx * 0.07, 1.08, 0.12], [sx * 0.14, 0.78, 0.2], 0.035, 0.02).color(tone(coat, 0, 0, -0.08)).paint(0.004, 0.014));     // the lapels
    p.push(S.torus(0.2, 0.018).rot(8, 0, 0).at(0, 0.6, 0.03).color(0x1a1410).pbr(0.6).paint(0.004, 0.016));
    grime(torso, [0, 0.92, -0.04], [0.26, 0.3, 0.22], 14, rnd, 0.03);
  }
  // a wheel-of-fortune badge on the chest; gold buttons
  torso.hard.push(H.cyl(0.04, 0.04, 0.01, 16).rot(90, 0, 0).at(0.1, 0.98, 0.2).color(gold).pbr(0.3, 0.9).shade((x, y) => (Math.sin(Math.atan2(y, x) * 4) > 0 ? rgb(RED) : rgb(CREAM))));
  for (let k = 0; k < 3; k++) torso.hard.push(H.sphere(0.012, 8).at(0, 0.96 - k * 0.06, 0.2 + k * 0.012).color(gold).pbr(0.3, 0.9).lod(1));
  // epaulettes with gold fringe
  for (const sx of [1, -1]) {
    torso.hard.push(H.cyl(0.07, 0.075, 0.02, 16).rot(0, 0, sx * 20).at(sx * 0.24, 1.09, -0.01).color(gold).pbr(0.35, 0.85));
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI - Math.PI / 2; torso.hard.push(rod([sx * (0.24 + Math.cos(a) * 0.065 * (sx > 0 ? 1 : -1)), 1.075, -0.01 + Math.sin(a) * 0.065], [sx * (0.25 + Math.cos(a) * 0.08 * (sx > 0 ? 1 : -1)), 1.02, -0.01 + Math.sin(a) * 0.075], 0.006, 0.004, 4).color(gold).pbr(0.4, 0.8).lod(1)); }
  }
  // the coat-tails, hanging to the knees behind
  const tails = N('tails', 'torso', [0, 0.66, -0.12], { rig: 'tails', detail: 1 });
  for (const sx of [1, -1]) tails.hard.push(H.sheet(0.17, 0.42, 4, 8, (u, v) => [0, 0, -Math.sin(u * Math.PI) * 0.04 - (1 - v) * 0.06]).at(sx * 0.09, 0.47, -0.17).rot(0, sx * 10, 0).color(coat).pbr(0.75)
    .shade((x, y, z) => (y < -0.19 ? rgb(gold) : null)));
  // the head: a heavy bearded face, a monocle, a tall top hat with two horns through it
  const { head, jaw } = daemonHead(N, 'torso', [0, 1.12, 0.04], [0, 1.21, 0.07], 0.1, { sk, skin, eyes: 1, eyeCol: 0xd04030, maw: 0.75, teeth: 11, ears: true, boils: 3, detail: 1.15, horns: false }, rnd);
  // a forked, waxed beard hanging from the chin
  for (const sx of [1, -1]) jaw.prims.push(S.capsule([sx * 0.03, 1.1, 0.13], [sx * 0.05, 0.98, 0.15], 0.04, 0.012).color(0x2a2418).bump(0.003, 70, 'fur').pbr(0.85).blend(0.02));
  for (const sx of [1, -1]) head.prims.push(S.capsule([sx * 0.02, 1.15, 0.17], [sx * 0.08, 1.14, 0.15], 0.012, 0.004).color(0x2a2418).bump(0.002, 70, 'fur').pbr(0.85).blend(0.01));
  head.hard.push(H.torus(0.026, 0.004, 16, 5).at(0.0, 1.235, 0.168).color(gold).pbr(0.3, 0.9));
  head.hard.push(H.cyl(0.024, 0.024, 0.002, 14).rot(90, 0, 0).at(0.0, 1.235, 0.169).color(0xd0e0e8).pbr(0.05, 0.3).lod(1));
  const hat = N('hat', 'head', [0, 1.29, 0.05], { rig: 'hat', detail: 1 });
  hat.hard.push(...topHat(0.15, 0.3, hatC, coat).map((h) => h.rot(-6, 0, -5).at(0, 1.28, 0.05)));
  for (const sx of [1, -1]) hat.hard.push(...horn([[sx * 0.06, 1.38, 0.05], [sx * 0.12, 1.47, 0.04], [sx * 0.16, 1.56, 0.0], [sx * 0.15, 1.63, -0.04]], 0.026, HORN, { rings: 10 }));
  // arms: white-gloved; the skull-topped cane in the left, the whip in the right
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', X = sideX(sx);
    const Sp = X([0.25, 1.03, 0.0]), El = X([0.33, 0.82, 0.03]), Wr = X([0.32, 0.64, 0.14]);
    const { up, fo } = addArm(N, nm, 'torso', Sp, El, Wr, [0.075, 0.062, 0.048], cl(coat), { detail: 0.65, minRes: 22 });
    fo.prims.push(S.torus(0.055, 0.018).rot(0, 0, sx * 20).at(...lerp3(El, Wr, 0.8)).color(gold).pbr(0.4, 0.8).blend(0.01));
    const g = add3(Wr, [0, -0.05, 0.05]);
    hand(fo, Wr, g, 0.05, (q) => q.color(glove).pbr(0.8), { axis: [1, 0, 0] });
    if (sx > 0) {
      const cn = N('cane', `fore${nm}`, g, { rig: 'weapon', detail: 1 });
      const bot = [g[0] + 0.04, 0.02, g[2] + 0.12], top = add3(g, [0, 0.1, -0.02]);
      cn.hard.push(rod(top, bot, 0.014, 0.012, 10).color(0x1a1410).pbr(0.4));
      cn.hard.push(H.sphere(0.04, 14).scale(1, 1.1, 1.05).at(top[0], top[1] + 0.035, top[2]).color(BONE).pbr(0.5));
      for (const ex of [1, -1]) cn.hard.push(H.sphere(0.011, 6).at(top[0] + ex * 0.015, top[1] + 0.04, top[2] + 0.035).color(0x1a0a06).lod(1));
      cn.hard.push(H.cyl(0.018, 0.018, 0.02, 10).at(top[0], top[1] - 0.01, top[2]).color(gold).pbr(0.3, 0.9));
    } else {
      const pts = [g, add3(g, [-0.04, -0.12, 0.08]), add3(g, [-0.06, -0.3, 0.12]), add3(g, [-0.02, -0.48, 0.2]), [g[0] + 0.06, 0.03, g[2] + 0.36], [g[0] + 0.15, 0.01, g[2] + 0.58]];
      whipNodes(N, `fore${nm}`, pts, 0.012, 0x3a2416);
      N.nodes[N.nodes.length - 5].hard.push(H.cyl(0.017, 0.015, 0.12, 8).at(...add3(g, [0, 0.02, 0])).color(0x1a1410).pbr(0.6));
    }
  }
  flyCloud(N, 'torso', [0, 0.95, 0.06], 0.34, 8, rnd, 0.009, 0.4);
  return { kind: 'cboss.morbidus', attack: 'swing', nodes: finish(N.nodes) };
}

// ---- THE CAMPANOLOGIST OF DECAY ----
// rig: torso, head, jaw, legs, shins, arms, forearms, weapon (the clapper-mace), bell (the great bell on his back), bells (the little ones)
function campanologist(def, o = {}) {
  const skin = col(o.skin, 0x7a8a4a), bronze = col(o.bronze, 0xa07a3a), robe = 0x4a3a2a, rope = 0x8a7a5a;
  const rnd = rng(hashStr((def.id || 'campan') + ':campan'));
  const sk = (q) => q.color(skin).bump(0.004, 20, 'noise').tint(0.3, 8).pbr(0.55, 0);
  const cl = (c0) => (q) => q.color(c0).bump(0.003, 40, 'weave').tint(0.15, 10).pbr(0.95);
  const brz = (x, y, z) => { const n = noise3(x * 14, y * 14, z * 14); return n > 0.6 ? rgb(0x4a8a6a) : n < 0.25 ? rgb(0x5a3a1a) : null; };
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  // a stooped giant: short bowed legs, a vast hump rising behind the head, long dragging arms
  const B = { skin, hip: 0.46, hipX: 0.14, knee: 0.25, ankle: 0.07, legR: [0.095, 0.07, 0.055], BC: [0, 0.68, 0.1], BR: [0.24, 0.22, 0.2], CC: [0, 0.92, 0.04], CR: [0.27, 0.18, 0.18],
    shX: 0.3, shY: 0.98, shR: 0.12, neck: [0.97, 1.05, 0.28], neckR: 0.09, pox: 10, legSk: cl(robe), foot: { kind: 'claw', len: 0.16, w: 0.06, toes: 3, clawLen: 0.04 }, torsoDetail: 0.55 };
  const { torso, legs } = daemonFrame(N, B, sk, rnd);
  legs.forEach((lg) => lg.lo.prims.push(S.box(0.24, 0.05, 0.24).at(lg.K[0], 0.23, 0.04).color(robe).paint(0.01)));
  {
    const p = torso.prims;
    // the hump: a great lumpy mound over the shoulders, boils and bell-ropes tied round it
    p.push(sk(S.ellipsoid(0.27, 0.25, 0.22).at(0, 1.06, -0.13).blend(0.08)));
    p.push(sk(S.ellipsoid(0.16, 0.14, 0.13).at(0.08, 1.2, -0.17).blend(0.06)));
    pox(torso, [0, 1.06, -0.13], [0.27, 0.25, 0.22], 10, rnd, 0.018, [2.0, 4.3], [-0.2, 0.8]);
    // a ragged sackcloth loincloth and a rope girdle
    p.push(cl(robe)(S.ellipsoid(0.24, 0.13, 0.2).at(0, 0.5, 0.01).blend(0.03)));
    p.push(S.torus(0.22, 0.016).rot(5, 0, 0).at(0, 0.55, 0.04).color(rope).bump(0.003, 80, 'ridges').pbr(0.9).blend(0.008));
    for (let k = 0; k < 2; k++) p.push(S.torus(0.25, 0.014).rot(-60 + k * 20, 0, 0).at(0, 1.0, -0.04).color(rope).bump(0.003, 80, 'ridges').pbr(0.9).blend(0.008));
  }
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2, r = 0.29;
    const hang = N(`ldbell${i}`, 'torso', [Math.sin(a) * r * 0.85, 0.53, Math.cos(a) * r * 0.75 + 0.04], { rig: 'bells', detail: 1 });
    if (Math.cos(a) > 0.7) continue;
    hang.hard.push(rod([Math.sin(a) * r * 0.85, 0.53, Math.cos(a) * r * 0.75 + 0.04], [Math.sin(a) * r * 0.9, 0.47, Math.cos(a) * r * 0.8 + 0.04], 0.003, 0.003, 4).color(rope).lod(1));
    hang.hard.push(...bell([Math.sin(a) * r * 0.9, 0.47, Math.cos(a) * r * 0.8 + 0.04], 0.025, i % 2 ? BRASS : bronze));
  }
  // the belfry frame on his back: two posts from the hump and a yoke beam; the great cracked bell hangs between them
  const yokeY = 1.86;
  for (const sx of [1, -1]) torso.hard.push(rod([sx * 0.2, 1.05, -0.22], [sx * 0.26, yokeY, -0.3], 0.024, 0.02, 8).color(WOOD).pbr(0.85).shade((x, y, z) => (noise3(x * 40, y * 10, z * 40) > 0.6 ? rgb(0x3a2a18) : null)));
  torso.hard.push(rod([0.32, yokeY, -0.3], [-0.32, yokeY, -0.3], 0.03, 0.03, 8).color(WOOD).pbr(0.85));
  for (const sx of [1, -1]) torso.hard.push(H.box(0.05, 0.05, 0.07, 0.008).at(sx * 0.32, yokeY, -0.3).color(IRON).pbr(0.5, 0.6).lod(1));
  for (const sx of [1, -1]) torso.hard.push(...chain([sx * 0.2, 1.12, -0.2], [sx * 0.08, yokeY - 0.02, -0.3], 0.01, IRON));
  const bl = N('bell', 'torso', [0, yokeY, -0.3], { rig: 'bell', detail: 1 });
  {
    const r = 0.21, top = [0, yokeY - 0.03, -0.3];
    bl.hard.push(H.lathe([[0.001, r * 1.3], [r * 0.4, r * 1.28], [r * 0.6, r * 1.1], [r * 0.66, r * 0.5], [r * 0.85, -r * 0.2], [r, -r * 0.45], [r * 0.95, -r * 0.5], [r * 0.82, -r * 0.3], [r * 0.56, r * 0.5], [r * 0.5, r * 1.0], [0.001, r * 1.15]], 32)
      .at(top[0], top[1] - r * 1.3, top[2]).color(bronze).pbr(0.38, 0.8).shade((x, y, z) => { const c0 = brz(x, y, z); return Math.abs(Math.atan2(z, x) - 1.2) < 0.06 && y < r * 0.6 ? rgb(0x1a0a04) : c0; }));
    bl.hard.push(H.torus(r * 0.78, 0.012, 32, 6).rot(90, 0, 0).at(top[0], top[1] - r * 1.2, top[2]).color(tone(bronze, 0, 0, 0.1)).pbr(0.3, 0.85));
    bl.hard.push(H.torus(0.035, 0.012, 10, 5).at(top[0], top[1] + 0.01, top[2]).color(IRON).pbr(0.5, 0.6));
    bl.hard.push(H.sphere(0.05, 10).at(top[0], top[1] - r * 1.65, top[2]).color(IRON).pbr(0.5, 0.6));
    bl.hard.push(rod([top[0], top[1] - r * 0.5, top[2]], [top[0], top[1] - r * 1.6, top[2]], 0.012, 0.012, 6).color(IRON).lod(1));
    // a face cast in the bronze: a grinning skull boss
    bl.hard.push(H.sphere(0.05, 12).scale(1, 1.1, 0.5).at(top[0], top[1] - r * 1.0, top[2] + r * 0.72).color(tone(bronze, 0, 0, 0.12)).pbr(0.35, 0.85).lod(1));
  }
  // the head: thrust forward under the hump, a bald bulbous skull, one huge bloodshot eye, a drooping lip, a ring through the nose
  const { head } = daemonHead(N, 'torso', [0, 1.02, 0.26], [0, 1.1, 0.35], 0.1, { sk, skin, eyes: 1, eyeCol: 0xd06030, maw: 0.7, teeth: 9, tongue: true, ears: true, boils: 5, detail: 1.15,
    horns: [[[0.06, 1.17, 0.33], [0.7, 0.6, 0.2], 0.12, 0.018], [[-0.06, 1.17, 0.33], [-0.7, 0.6, 0.2], 0.12, 0.018]] }, rnd);
  head.hard.push(H.torus(0.022, 0.005, 14, 5).rot(90, 0, 0).at(0, 1.05, 0.45).color(BRASS).pbr(0.35, 0.85));
  // long arms; the clapper-mace in both fists: an iron haft ending in a great bell-clapper studded with spikes
  let gR = null;
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', X = sideX(sx);
    const Sp = X([0.31, 0.98, 0.04]), El = X([0.38, 0.72, 0.1]), Wr = X([0.18, 0.55, 0.26]);
    const { up, fo } = addArm(N, nm, 'torso', Sp, El, Wr, [0.09, 0.075, 0.06], sk, { detail: 0.6, minRes: 22 });
    up.prims.push(sk(S.ellipsoid(0.09, 0.12, 0.09).at(...lerp3(Sp, El, 0.4)).blend(0.04)));
    fo.prims.push(sk(S.ellipsoid(0.08, 0.1, 0.08).at(...lerp3(El, Wr, 0.3)).blend(0.04)));
    fo.prims.push(S.torus(0.06, 0.014).rot(0, 0, sx * 30).at(...lerp3(El, Wr, 0.85)).color(rope).bump(0.003, 80, 'ridges').pbr(0.9).blend(0.008));
    const g = add3(Wr, [-sx * 0.03, -0.05, 0.05]);
    hand(fo, Wr, g, 0.06, sk, { axis: [1, 0, 0], nail: CLAWC });
    if (sx < 0) gR = g;
  }
  {
    const w = N('weapon', 'foreR', gR, { rig: 'weapon', detail: 1 });
    const ax = norm3([0.5, -0.2, 1]), a = add3(gR, mul3(ax, -0.12)), e = add3(gR, mul3(ax, 0.55));
    w.hard.push(rod(a, e, 0.02, 0.024, 10).color(IRON).pbr(0.5, 0.6).shade((x, y, z) => (noise3(x * 30, y * 30, z * 30) > 0.6 ? rgb(RUST) : null)));
    w.hard.push(...chain(e, add3(e, mul3(ax, 0.12)), 0.016, IRON));
    const c = add3(e, mul3(ax, 0.24));
    w.hard.push(orient(H.lathe([[0.001, -0.1], [0.05, -0.09], [0.08, -0.03], [0.085, 0.03], [0.05, 0.1], [0.025, 0.12], [0.001, 0.13]], 16), c, ax).color(IRON).pbr(0.5, 0.6)
      .shade((x, y, z) => (noise3(x * 25, y * 25, z * 25) > 0.55 ? rgb(RUST) : null)));
    for (let i = 0; i < 10; i++) { const u = i * 0.62 * Math.PI, v = (i % 3 - 1) * 0.6, sp = onEll(c, [0.08, 0.08, 0.08], u, v); w.hard.push(spike(sp.p, sp.n, 0.05, 0.014, 0x5a5048, [0, 1, 0], 0).pbr(0.45, 0.6)); }
  }
  flyCloud(N, 'torso', [0, 1.1, 0.0], 0.4, 9, rnd, 0.01, 0.4);
  return { kind: 'cboss.campan', attack: 'slam', nodes: finish(N.nodes) };
}

// ---- FESTERGLUT THE LEECHLORD ----
// rig: body (the cauldron), legs[4] (its iron claw-feet), torso (he rises from the soup), head, jaw, arms, forearms, weapon (the ladle-sceptre),
//      leeches (the tendrils at his shoulders), soup
function festerglut(def, o = {}) {
  const skin = col(o.skin, 0x7a8a4a), belly = col(o.belly, 0xc8b870), soupC = 0x8a9a2a, iron = 0x3a3632;
  const rnd = rng(hashStr((def.id || 'fester') + ':fester'));
  const sk = (q) => q.color(skin).bump(0.004, 18, 'noise').tint(0.32, 7).pbr(0.32, 0);
  const leechC = 0x3a2a2a;
  const ironSh = (x, y, z) => { const n = noise3(x * 12, y * 12, z * 12); return n > 0.6 ? rgb(RUST) : n < 0.25 ? rgb(0x2a2a20) : null; };
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  // the cauldron: a great iron pot, a rim of soup, firewood smouldering under it, walking on four iron claw-feet
  const RIM = 0.62, CR = 0.46;
  const body = N('pot', 'root', [0, 0.38, 0], { rig: 'body', detail: 1 });
  body.hard.push(H.lathe([[0.001, 0.08], [CR * 0.55, 0.1], [CR * 0.9, 0.2], [CR, 0.36], [CR * 0.98, 0.5], [CR * 0.9, RIM - 0.02], [CR * 0.94, RIM], [CR * 0.9, RIM + 0.02], [CR * 0.84, RIM - 0.01], [CR * 0.84, 0.2], [0.001, 0.2]], 40)
    .color(iron).pbr(0.5, 0.65).shade(ironSh));
  for (let i = 0; i < 3; i++) body.hard.push(H.torus(CR * (0.98 - Math.abs(i - 1) * 0.04), 0.012, 40, 6).rot(90, 0, 0).at(0, 0.3 + i * 0.1, 0).color(tone(iron, 0, 0, 0.06)).pbr(0.45, 0.7).lod(1));
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; body.hard.push(H.sphere(0.012, 6).at(Math.sin(a) * CR * 1.0, 0.4, Math.cos(a) * CR * 1.0).color(0x5a5248).pbr(0.4, 0.7).lod(0)); }
  for (const sx of [1, -1]) body.hard.push(H.torus(0.07, 0.016, 14, 6).rot(0, 90, 0).at(sx * (CR + 0.03), 0.5, 0).color(iron).pbr(0.5, 0.65));
  // painted on the pot: a carnival banner of red and yellow
  body.hard.push(H.cyl(CR * 1.005, CR * 1.01, 0.07, 40, true).at(0, 0.44, 0).color(RED).pbr(0.6).shade((x, y, z) => (Math.sin(Math.atan2(z, x) * 10) > 0 ? rgb(YEL) : rgb(RED))));
  // the soup at the rim, bubbling, bones and a skull floating
  body.hard.push(H.cyl(CR * 0.86, CR * 0.86, 0.01, 36).at(0, RIM - 0.03, 0).color(soupC).pbr(0.1).glow(0.15).shade((x, y, z) => (noise3(x * 10, y, z * 10) > 0.62 ? rgb(0xc0c840) : null)));
  for (let i = 0; i < 9; i++) { const a = rnd() * 6.28, r = CR * (0.5 + rnd() * 0.32); body.hard.push(H.sphere(0.02 + rnd() * 0.025, 8).scale(1, 0.6, 1).at(Math.sin(a) * r, RIM - 0.025, Math.cos(a) * r).color(0xb8c040).pbr(0.1).lod(1)); }
  body.hard.push(rod([0.25, RIM - 0.02, -0.1], [0.32, RIM + 0.06, -0.25], 0.012, 0.01, 6).color(BONE).pbr(0.6).lod(1));
  body.hard.push(H.sphere(0.04, 10).scale(1, 1.1, 1.1).at(-0.28, RIM - 0.02, 0.12).color(BONE).pbr(0.6).lod(1));
  // smouldering logs slung under the pot
  for (let i = 0; i < 3; i++) body.hard.push(rod([-0.2 + i * 0.2, 0.42, -0.2], [-0.15 + i * 0.15, 0.42, 0.2], 0.03, 0.03, 7).color(0x2a1a10).pbr(0.95).shade((x, y, z) => (noise3(x * 30, y * 30, z * 30) > 0.62 ? rgb(0xe86a1a) : null)).glow(0.3));
  // the four claw-feet
  for (let i = 0; i < 4; i++) {
    const a = (i + 0.5) * Math.PI / 2, d = [Math.sin(a), 0, Math.cos(a)];
    const hip = [d[0] * CR * 0.75, 0.47, d[2] * CR * 0.75], knee = [d[0] * CR * 1.15, 0.3, d[2] * CR * 1.15], foot = [d[0] * CR * 1.1, 0.0, d[2] * CR * 1.1];
    const lg = N(`foot${i}`, 'pot', hip, { rig: 'legs', detail: 1 });
    lg.hard.push(rod(hip, knee, 0.04, 0.035, 9).color(iron).pbr(0.5, 0.65).shade(ironSh));
    lg.hard.push(rod(knee, add3(foot, [0, 0.05, 0]), 0.035, 0.03, 9).color(iron).pbr(0.5, 0.65).shade(ironSh));
    lg.hard.push(H.sphere(0.045, 12).at(...knee).color(iron).pbr(0.5, 0.65));
    lg.hard.push(H.sphere(0.05, 12).scale(1, 0.7, 1).at(foot[0], 0.04, foot[2]).color(iron).pbr(0.5, 0.65));
    for (let k = 0; k < 3; k++) { const b = Math.atan2(d[0], d[2]) + (k - 1) * 0.5; lg.hard.push(spike([foot[0], 0.03, foot[2]], [Math.sin(b), -0.25, Math.cos(b)], 0.08, 0.02, 0x2a2622, [0, -1, 0], 0.3).pbr(0.45, 0.65)); }
  }
  // the Leechlord: a vast glistening slug-daemon rising out of the soup to the waist
  const torso = N('torso', 'pot', [0, RIM - 0.05, 0], { rig: 'torso', detail: 0.6 });
  const BC = [0, 0.9, 0.06], BR = [0.36, 0.3, 0.32];
  {
    const p = torso.prims;
    p.push(sk(S.ellipsoid(0.38, 0.22, 0.36).at(0, RIM + 0.02, 0)));
    p.push(sk(S.ellipsoid(...BR).at(...BC).blend(0.08)));
    p.push(S.ellipsoid(BR[0] * 0.8, BR[1] * 0.85, BR[2] * 0.5).at(BC[0], BC[1] - 0.02, BC[2] + BR[2] * 0.55).color(belly).paint(0.05));
    for (let i = 0; i < 6; i++) p.push(S.torus(0.3 - Math.abs(i - 2.5) * 0.03, 0.01).rot(90, 0, 0).at(0, 0.75 + i * 0.07, 0.05).color(tone(skin, 0, 0, -0.12)).paint(0.008, -0.004));   // the slug's rings
    p.push(sk(S.ellipsoid(0.34, 0.2, 0.28).at(0, 1.14, -0.02).blend(0.08)));
    p.push(...S.mirrorX([sk(S.ellipsoid(0.14, 0.13, 0.13).at(0.32, 1.16, -0.02).blend(0.06))]));
    pox(torso, BC, BR, 16, rnd, 0.025, [-2.8, 2.8], [-0.4, 0.7]);
    p.push(S.ellipsoid(0.12, 0.08, 0.06).at(0.12, 0.84, 0.36).color(0x5a1a16).cut(0.02));
    for (let i = 0; i < 4; i++) p.push(S.sphere(0.035).at(0.12 + (i - 1.5) * 0.04, 0.83, 0.33).color(GUT).pbr(0.16).blend(0.01));
  }
  torso.hard.push(...gut([[0.12, 0.82, 0.36], [0.16, 0.76, 0.42], [0.1, 0.7, 0.45], [0.16, 0.64, 0.44]], 0.025, GUT));
  // leeches clinging all over him: fat ringed slugs
  for (let i = 0; i < 14; i++) {
    const sp = onEll(BC, BR, (rnd() - 0.5) * 5.5, rnd() * 1.2 - 0.4, 0.05), t = norm3([sp.n[2] + 0.2, (rnd() - 0.5), -sp.n[0]]);
    const a = sp.p, b = add3(a, mul3(t, 0.07 + rnd() * 0.05)), c = add3(add3(b, mul3(t, 0.04)), mul3(sp.n, 0.02));
    torso.hard.push(H.tube([a, b, c], [0.016, 0.022, 0.012], 12, 7).color(leechC).pbr(0.15).shade((x, y, z) => (Math.sin((x + y + z) * 260) > 0.6 ? rgb(0x6a3a30) : null)).lod(1));
    torso.hard.push(H.tube([a, b, c], 0.016, 3, 4).color(leechC).pbr(0.15).from(2));
  }
  // the head: a great leech maw for a face, ringed with hooked teeth, three eyes on stalks, a crown of horns
  const head = N('head', 'torso', [0, 1.22, 0.06], { rig: 'head', detail: 0.95, minRes: 30 });
  {
    const p = head.prims, c = [0, 1.33, 0.12];
    p.push(sk(S.ellipsoid(0.19, 0.17, 0.18).at(...c)));
    p.push(sk(S.capsule([0, 1.3, 0.18], [0, 1.27, 0.33], 0.15, 0.13).blend(0.05)));                                     // the snout-tube of the maw
    p.push(S.cyl(0.1, 0.1).rot(90, 0, 0).at(0, 1.27, 0.37).color(0x5a1018).cut(0.02));
    p.push(S.torus(0.115, 0.022).rot(90, 0, 0).at(0, 1.27, 0.34).color(0xa85a5a).pbr(0.2).blend(0.02));
    for (let ring = 0; ring < 3; ring++) for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + ring * 0.2, r = 0.1 - ring * 0.025, q = [Math.cos(a) * r, 1.27 + Math.sin(a) * r, 0.37 - ring * 0.04];
      head.hard.push(spike(q, [-Math.cos(a) * 0.8, -Math.sin(a) * 0.8, -0.5], 0.04 - ring * 0.006, 0.01, 0xe0d4a8, [0, 0, -1], 0.3).lod(1));
    }
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * 0.09, base0 = [x, 1.44, 0.13], tip = [x * 1.6, 1.55 + (i === 1 ? 0.04 : 0), 0.2];
      p.push(sk(S.capsule(base0, tip, 0.025, 0.018).blend(0.02)));
      head.hard.push(eyeball(0.032, { iris: 0xe0d040, pupilR: 0.2 }, 12).at(tip[0], tip[1] + 0.01, tip[2] + 0.02));
    }
    for (let i = 0; i < 5; i++) { const a = (i / 4 - 0.5) * 2.4; head.hard.push(...horn([[Math.sin(a) * 0.16, 1.43, 0.06 + Math.cos(a) * 0.02 - 0.06], [Math.sin(a) * 0.22, 1.53, 0.02], [Math.sin(a) * 0.24, 1.62, -0.04]], 0.026, HORN, { rings: 8 })); }
    pox(head, c, [0.19, 0.17, 0.18], 5, rnd, 0.016, [-2.4, 2.4], [-0.2, 0.7]);
  }
  const jaw = N('jaw', 'head', [0, 1.2, 0.3], { rig: 'jaw', detail: 1 });
  for (let i = 0; i < 6; i++) { const a = Math.PI * (1.1 + i * 0.16); jaw.hard.push(spike([Math.cos(a) * 0.12, 1.27 + Math.sin(a) * 0.12, 0.36], [Math.cos(a), Math.sin(a), 0.6], 0.06, 0.012, BONE, [0, 0, 1], -0.2)); }
  jaw.prims.push(sk(S.ellipsoid(0.13, 0.05, 0.08).at(0, 1.15, 0.3)));
  // leech-tendrils writhing from his shoulders
  for (let i = 0; i < 4; i++) {
    const sx = i % 2 ? -1 : 1, b0 = [sx * (0.28 + (i >> 1) * 0.08), 1.18 - (i >> 1) * 0.06, -0.12];
    const tn = N(`tendril${i}`, 'torso', b0, { rig: 'leeches', detail: 1 });
    const pts = [b0, add3(b0, [sx * 0.08, 0.12, -0.06]), add3(b0, [sx * 0.18, 0.2, -0.04]), add3(b0, [sx * 0.26, 0.18, 0.04])];
    tn.hard.push(H.tube(pts, [0.04, 0.035, 0.028, 0.02], 18, 8).color(leechC).pbr(0.15).shade((x, y, z) => (Math.sin((x + y + z) * 160) > 0.5 ? rgb(0x6a3a30) : null)));
    tn.hard.push(H.torus(0.018, 0.006, 10, 5).at(...pts[3]).rot(0, 0, 0).color(0x8a3a3a).lod(1));
  }
  // arms: the ladle-sceptre in the right fist, a squirming leech in the left
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', X = sideX(sx);
    const Sp = X([0.36, 1.16, 0.0]), El = X([0.5, 0.94, 0.08]), Wr = X([0.46, 0.78, 0.26]);
    const { up, fo } = addArm(N, nm, 'torso', Sp, El, Wr, [0.1, 0.08, 0.06], sk, { detail: 0.6, minRes: 22 });
    up.prims.push(sk(S.ellipsoid(0.1, 0.13, 0.1).at(...lerp3(Sp, El, 0.4)).blend(0.05)));
    const g = add3(Wr, [0, -0.05, 0.06]);
    hand(fo, Wr, g, 0.065, sk, { axis: [1, 0, 0], nail: CLAWC });
    const b = onEll(lerp3(Sp, El, 0.5), [0.1, 0.12, 0.1], sx * 1.3, 0.2); boil(up, b.p, b.n, 0.02);
    if (sx < 0) {
      const w = N('weapon', `fore${nm}`, g, { rig: 'weapon', detail: 1 });
      const top = add3(g, [0, 0.62, 0.06]), bot = add3(g, [0, -0.3, -0.02]);
      w.hard.push(rod(bot, top, 0.018, 0.022, 10).color(0x6a5a3a).pbr(0.6).shade((x, y, z) => (Math.sin(y * 90) > 0.6 ? rgb(GOLD) : null)));
      w.hard.push(H.sphere(0.11, 18).scale(1, 0.7, 1).at(top[0], top[1] + 0.06, top[2] + 0.08).color(0x8a8070).pbr(0.4, 0.75).shade(ironSh));
      w.hard.push(H.cyl(0.095, 0.095, 0.01, 18).at(top[0], top[1] + 0.1, top[2] + 0.08).color(soupC).pbr(0.1).glow(0.3));
      w.hard.push(H.sphere(0.045, 12).scale(1, 1.15, 1).at(top[0], top[1] + 0.12, top[2] + 0.08).color(BONE).pbr(0.5));
      w.hard.push(...drip([top[0] + 0.08, top[1] + 0.02, top[2] + 0.12], 0.1, soupC, 0.008));
    } else {
      fo.hard.push(H.tube([add3(g, [0.0, 0.03, 0.06]), add3(g, [0.05, 0.08, 0.1]), add3(g, [0.02, 0.15, 0.09]), add3(g, [-0.03, 0.18, 0.06])], [0.03, 0.035, 0.025, 0.012], 16, 8).color(leechC).pbr(0.15).shade((x, y, z) => (Math.sin((x + y + z) * 260) > 0.6 ? rgb(0x6a3a30) : null)));
    }
  }
  flyCloud(N, 'torso', [0, 1.1, 0.1], 0.5, 12, rnd, 0.011, 0.5);
  return { kind: 'cboss.fester', attack: 'slam', nodes: finish(N.nodes) };
}

// =====================================================================================
//  THE FREAKS AND THE WAGON-SLUM: the Conjoined Choir, Master Stitchwright, Doctor Sawbones, Nurse Gangrene
// =====================================================================================
/** a robe hanging from the hips to the ground: a flared bell of cloth with a dagged hem, built into part (prims) */
function robeBell(part, top, r0, r1, color, hem, rnd, opt = {}) {
  const h = top[1] - (opt.floor ?? 0.02);
  part.prims.push(S.cone(r1, r0, h, 0.02).at(top[0], top[1] - h / 2, top[2]).color(color).bump(0.003, 30, 'weave').tint(0.14, 8).pbr(0.92));
  for (let i = 0; i < (opt.folds ?? 10); i++) { const a = (i / (opt.folds ?? 10)) * Math.PI * 2; part.prims.push(S.capsule([Math.sin(a) * r0 * 0.9 + top[0], top[1] - 0.05, Math.cos(a) * r0 * 0.9 + top[2]], [Math.sin(a) * r1 * 1.0 + top[0], 0.04, Math.cos(a) * r1 * 1.0 + top[2]], 0.012, 0.03).color(color).pbr(0.92).blend(0.03)); }
  if (hem) part.prims.push(S.cyl(r1 * 1.04, 0.05).at(top[0], 0.05, top[2]).color(hem).paint(0.005, 0.004));
  for (let i = 0; i < 6; i++) { const a = rnd() * 6.28; part.prims.push(S.ellipsoid(0.04, 0.06, 0.04).at(top[0] + Math.sin(a) * r1 * 0.95, 0.08 + rnd() * 0.15, top[2] + Math.cos(a) * r1 * 0.95).color(0x6a7a2a).paint(0.02)); }
}
/** a candle on a skull: the candle's flame glows */
function skullCandle(p) {
  return [
    H.sphere(0.04, 12).scale(1, 0.95, 1.1).at(p[0], p[1], p[2]).color(BONE).pbr(0.5),
    H.sphere(0.01, 6).at(p[0] + 0.014, p[1] + 0.004, p[2] + 0.035).color(0x1a0a06).lod(1), H.sphere(0.01, 6).at(p[0] - 0.014, p[1] + 0.004, p[2] + 0.035).color(0x1a0a06).lod(1),
    H.cyl(0.014, 0.015, 0.08, 10).at(p[0], p[1] + 0.07, p[2]).color(0xe8e0c0).pbr(0.6),
    H.sphere(0.012, 8).scale(1, 1.8, 1).at(p[0], p[1] + 0.125, p[2]).color(0xffd060).glow(2.2),
    ...drip([p[0] + 0.012, p[1] + 0.07, p[2] + 0.008], 0.03, 0xe8e0c0, 0.004),
  ];
}

// ---- THE CONJOINED CHOIR ----
// rig: torso, head (the middle head), heads[2] (the side heads), jaw, jaws[2], arms[2] (hymn-book), forearms[2], extra arms 'arms2' (candle and raised), skirt (the robe's hem)
function conjoinedChoir(def, o = {}) {
  const skin = col(o.skin, 0xb8b088), robe = col(o.cloth, 0x4a2a5a), surplice = 0xe0dcc8;
  const rnd = rng(hashStr((def.id || 'choir') + ':choir'));
  const sk = (q) => q.color(skin).bump(0.002, 28, 'noise').tint(0.22, 9).pbr(0.45, 0);
  const cl = (c0) => (q) => q.color(c0).bump(0.002, 40, 'weave').tint(0.12, 10).pbr(0.9);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const torso = N('torso', 'root', [0, 0.45, 0], { rig: 'torso', detail: 0.62 });
  robeBell(torso, [0, 0.72, 0], 0.24, 0.36, robe, 0xc8a040, rnd, { folds: 12 });
  {
    const p = torso.prims;
    // one broad slumped chest that has grown for three, a white lace surplice over it
    p.push(sk(S.ellipsoid(0.33, 0.2, 0.2).at(0, 0.9, 0.0).blend(0.06)));
    p.push(cl(robe)(S.ellipsoid(0.3, 0.16, 0.2).at(0, 0.78, 0.0).blend(0.06)));
    p.push(S.ellipsoid(0.36, 0.1, 0.23).at(0, 1.0, 0.0).color(surplice).paint(0.006, 0.008));
    for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; p.push(S.cone(0.03, 0.001, 0.05, 0.003).rot(180, 0, 0).at(Math.sin(a) * 0.35, 0.9, Math.cos(a) * 0.23).color(surplice).pbr(0.85).blend(0.006)); }
    for (const sx of [-1, 0, 1]) p.push(sk(S.capsule([sx * 0.2, 1.0, 0.0], [sx * 0.27, 1.17, 0.05], 0.065, 0.05).blend(0.05)));     // three thick crooked necks
    p.push(S.ellipsoid(0.36, 0.06, 0.2).at(0, 1.02, 0.0).color(robe).paint(0.006, 0.008));                                             // a purple stole across the shoulders
    pox(torso, [0, 0.95, -0.05], [0.3, 0.12, 0.18], 6, rnd, 0.016, [2.4, 4.0], [0, 0.6]);
    grime(torso, [0, 0.92, 0], [0.34, 0.22, 0.22], 12, rnd, 0.03);
  }
  for (const sx of [1, -1]) torso.hard.push(H.box(0.03, 0.03, 0.006).at(sx * 0.1, 0.7, 0.225).color(GOLD).pbr(0.35, 0.85).lod(1));
  // three heads: the middle one tall and gaunt, the side ones lolling on crooked necks; round singing mouths
  const heads = [
    { name: 'head', rig: 'head', jawName: 'jaw', jawRig: 'jaw', at: [0, 1.14, 0.05], c: [0, 1.25, 0.08], R: 0.1, eyes: 2, tilt: 0 },
    { name: 'headL', rig: 'heads', jawName: 'jawL', jawRig: 'jaws', at: [0.27, 1.14, 0.05], c: [0.3, 1.23, 0.07], R: 0.09, eyes: 1, tilt: -1 },
    { name: 'headR', rig: 'heads', jawName: 'jawR', jawRig: 'jaws', at: [-0.27, 1.13, 0.05], c: [-0.3, 1.21, 0.07], R: 0.088, eyes: 2, tilt: 1 },
  ];
  for (const hd of heads) {
    const { head } = daemonHead(N, 'torso', hd.at, hd.c, hd.R, { sk, skin, eyes: hd.eyes, eyeCol: 0xc8d0e0, maw: 0.45, teeth: 7, nose: true, boils: 2, detail: 1.15, name: hd.name, rig: hd.rig, jawName: hd.jawName, jawRig: hd.jawRig }, rnd);
    if (hd.name === 'head') head.hard.push(H.cone(0.09, 0.2, 16).at(0, 1.42, 0.06).color(robe).pbr(0.8).shade((x, y, z) => (Math.abs(x) < 0.012 ? rgb(GOLD) : null)));     // a tall choirmaster's mitre
    else head.prims.push(S.ellipsoid(hd.R * 1.05, hd.R * 0.5, hd.R * 1.05).at(hd.c[0], hd.c[1] + hd.R * 0.7, hd.c[2] - hd.R * 0.1).color(0x2a2418).bump(0.004, 60, 'fur').pbr(0.9).blend(0.01));
  }
  // four arms: two hold the open hymn-book before the chest, one lifts a skull-candle, one conducts with a bone baton
  const arm = (nm, Sp, El, Wr, rigKey) => {
    const up = N(`arm${nm}`, 'torso', Sp, { rig: rigKey, detail: 0.85, minRes: 26 });
    up.prims.push(cl(robe)(S.capsule(Sp, El, 0.05, 0.04)), cl(robe)(S.sphere(0.055).at(...Sp).blend(0.03)));
    const fo = N(`fore${nm}`, `arm${nm}`, El, { rig: rigKey === 'arms' ? 'forearms' : 'forearms2', detail: 0.85, minRes: 26 });
    fo.prims.push(cl(robe)(S.sphere(0.042).at(...El)), cl(robe)(S.capsule(El, Wr, 0.042, 0.035).blend(0.015)), S.torus(0.04, 0.012).rot(0, 0, 0).at(...lerp3(El, Wr, 0.85)).color(surplice).pbr(0.8).blend(0.008));
    return { up, fo };
  };
  const bk = [0, 0.85, 0.34];
  for (const sx of [1, -1]) {
    const X = sideX(sx), { fo } = arm(sx > 0 ? 'L' : 'R', X([0.3, 0.95, 0.04]), X([0.34, 0.78, 0.15]), X([0.13, 0.82, 0.3]), 'arms');
    hand(fo, X([0.13, 0.82, 0.3]), X([0.08, 0.84, 0.34]), 0.03, sk, { open: true, curl: 0.4, long: 1.1, nail: CLAWC });
  }
  const book = N('book', 'foreL', bk, { rig: 'book', detail: 1 });
  for (const sx of [1, -1]) book.hard.push(H.box(0.16, 0.01, 0.2, 0.004).rot(-30, 0, sx * 12).at(sx * 0.08, bk[1], bk[2]).color(0x5a1a1a).pbr(0.7));
  for (const sx of [1, -1]) book.hard.push(H.sheet(0.14, 0.18, 4, 1, (u) => [0, 0, Math.sin(u * Math.PI) * 0.01]).rot(-120, 0, sx * 12).at(sx * 0.075, bk[1] + 0.012, bk[2]).color(0xe8dcb0).pbr(0.9)
    .shade((x, y, z) => (Math.sin(y * 300) > 0.6 && Math.abs(x) < 0.055 ? rgb(0x3a2a1a) : null)));
  {
    const { fo } = arm('L2', [0.31, 1.0, -0.06], [0.48, 1.14, -0.04], [0.5, 1.34, 0.02], 'arms2');
    const w = [0.5, 1.34, 0.02];
    hand(fo, w, add3(w, [0, 0.05, 0]), 0.03, sk, { axis: [1, 0, 0] });
    fo.hard.push(...skullCandle(add3(w, [0, 0.09, 0])));
  }
  {
    const { fo } = arm('R2', [-0.31, 1.0, -0.06], [-0.47, 0.92, 0.06], [-0.5, 1.06, 0.2], 'arms2');
    const w = [-0.5, 1.06, 0.2];
    hand(fo, w, add3(w, [0, 0.0, 0.05]), 0.03, sk, { axis: [0, 1, 0] });
    fo.hard.push(rod(add3(w, [0, 0, 0.03]), add3(w, [0.05, 0.2, 0.2]), 0.006, 0.003, 6).color(BONE).pbr(0.5));
  }
  const hem = N('hem', 'torso', [0, 0.4, 0], { rig: 'skirt', detail: 1 });
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; hem.hard.push(H.sheet(0.1, 0.12, 1, 2, (u, v) => [0, 0, (1 - v) * 0.03]).at(0, 0.06, 0).rot(-8, 0, 0).rot(0, a / DEG, 0).at(Math.sin(a) * 0.37, 0, Math.cos(a) * 0.37).color(i % 2 ? robe : tone(robe, 0, 0, -0.06)).pbr(0.92)); }
  flyCloud(N, 'torso', [0, 1.05, 0.05], 0.42, 8, rnd, 0.009, 0.3);
  return { kind: 'cboss.choir', attack: 'cast', nodes: finish(N.nodes) };
}

// ---- MASTER STITCHWRIGHT THE FLESH-WEAVER ----
// rig: torso, head, jaw, legs, shins, arms, forearms, wings[4], crosses[2] (the controls), strings[2] (hanging under the crosses)
function stitchwright(def, o = {}) {
  const skin = col(o.skin, 0x8a9a5a), cloth = col(o.cloth, 0x3a2a1a), wingC = 0x8a7a5a, thread = 0xd8d0b8;
  const rnd = rng(hashStr((def.id || 'stitch') + ':stitch'));
  const sk = (q) => q.color(skin).bump(0.002, 30, 'noise').tint(0.22, 9).pbr(0.48, 0);
  const cl = (c0) => (q) => q.color(c0).bump(0.002, 40, 'weave').tint(0.12, 10).pbr(0.85);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  // a gaunt, hunched, long-limbed body: dangling legs in patched breeches, a leather apron of tools, stitched skin
  const B = { skin, hip: 0.5, hipX: 0.07, knee: 0.28, ankle: 0.06, legR: [0.045, 0.033, 0.025], BC: [0, 0.64, 0.03], BR: [0.1, 0.1, 0.09], CC: [0, 0.84, -0.02], CR: [0.13, 0.12, 0.1],
    shX: 0.15, shY: 0.93, shR: 0.055, neck: [0.95, 1.0, 0.06], neckR: 0.035, pox: 2, legSk: cl(cloth), foot: { kind: 'claw', len: 0.1, w: 0.03, toes: 3, clawLen: 0.03, col: skin }, torsoDetail: 0.85, legDetail: 0.85 };
  const { torso } = daemonFrame(N, B, sk, rnd);
  {
    const p = torso.prims;
    p.push(sk(S.ellipsoid(0.12, 0.1, 0.09).at(0, 0.93, -0.08).blend(0.05)));                     // the hunch
    p.push(S.box(0.22, 0.42, 0.3, 0.03).at(0, 0.68, 0.06).color(0x5a3a22).paint(0.004, 0.008));   // the leather apron
    for (let i = 0; i < 9; i++) { const y = 0.6 + rnd() * 0.3, x = (rnd() - 0.5) * 0.2; p.push(S.capsule([x, y, 0.13], [x + (rnd() - 0.5) * 0.06, y - 0.05, 0.135], 0.003).color(0x3a1a14).paint(0.002, -0.001)); }   // stitched seams
  }
  for (let i = 0; i < 5; i++) torso.hard.push(rod([-0.06 + i * 0.03, 0.62, 0.17], [-0.06 + i * 0.03 + 0.005, 0.72, 0.18], 0.004, 0.003, 5).color(i % 2 ? 0x8a8a8a : BRASS).pbr(0.4, 0.8).lod(1));   // needles and tools in the apron pocket
  torso.hard.push(H.torus(0.02, 0.008, 14, 6).rot(90, 0, 0).at(0.06, 0.6, 0.17).color(0x8a2a2a).pbr(0.8).lod(1));                                                                         // a spool of red thread
  // the head: long and narrow, a stitched scalp, brass magnifying goggles, a thin cruel grin
  const { head } = daemonHead(N, 'torso', [0, 1.0, 0.07], [0, 1.07, 0.1], 0.07, { sk, skin, eyes: 2, eyeCol: 0xe0e0a0, maw: 0.7, teeth: 11, boils: 1, lenZ: 1.2, detail: 1.25, ears: true }, rnd);
  for (const sx of [1, -1]) {
    head.hard.push(H.cyl(0.024, 0.02, 0.03, 14).rot(90, 0, 0).at(sx * 0.025, 1.085, 0.18).color(BRASS).pbr(0.3, 0.85));
    head.hard.push(H.cyl(0.018, 0.018, 0.004, 14).rot(90, 0, 0).at(sx * 0.025, 1.085, 0.196).color(0xa0d0c0).pbr(0.05, 0.3).glow(0.3));
  }
  head.prims.push(S.torus(0.072, 0.006).rot(-8, 0, 0).at(0, 1.09, 0.09).color(0x3a2a1a).pbr(0.7).paint(0.003, 0.006));
  for (let i = 0; i < 6; i++) head.prims.push(S.capsule([-0.05 + i * 0.02, 1.15, 0.05], [-0.05 + i * 0.02, 1.14, 0.0], 0.003).color(0x3a1a14).paint(0.002, -0.001));
  // long arms raised before him, a wooden control cross in each hand, strings hanging to the puppets far below
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', X = sideX(sx);
    const Sp = X([0.15, 0.93, 0.0]), El = X([0.27, 0.82, 0.12]), Wr = X([0.2, 0.92, 0.3]);
    const { fo } = addArm(N, nm, 'torso', Sp, El, Wr, [0.034, 0.028, 0.022], cl(cloth), { detail: 0.9, minRes: 26 });
    const g = add3(Wr, [0, 0.0, 0.04]);
    hand(fo, Wr, g, 0.026, sk, { open: true, curl: 0.6, long: 1.6, nail: CLAWC });
    const cr = N(`cross${nm}`, `fore${nm}`, g, { rig: 'crosses', detail: 1 });
    const c0 = add3(g, [0, -0.02, 0.02]);
    cr.hard.push(H.box(0.2, 0.016, 0.016, 0.004).at(...c0).color(WOOD).pbr(0.8));
    cr.hard.push(H.box(0.016, 0.016, 0.14, 0.004).at(...c0).color(WOOD).pbr(0.8));
    const st = N(`strings${nm}`, `cross${nm}`, c0, { rig: 'strings', detail: 1 });
    for (const e of [[0.095, 0], [-0.095, 0], [0, 0.065], [0, -0.065]]) {
      const top = add3(c0, [e[0], 0, e[1]]), bot = add3(top, [e[0] * 0.6, -1.7, e[1] * 0.6 + 0.05]);
      st.hard.push(rod(top, bot, 0.0022, 0.0022, 3).color(thread).pbr(0.6).glow(0.25));
      st.hard.push(spike(bot, [0, -1, 0], 0.03, 0.006, 0x8a8a8a, [0, 0, 1], 0.6).lod(1));
    }
  }
  // the moth-wing harness: four great dusty wings on the hunch, eye-spots on the upper pair
  const wingAt = [0, 0.92, -0.12];
  for (let i = 0; i < 4; i++) {
    const sx = i % 2 ? -1 : 1, upper = i < 2, w = N(`wing${i}`, 'torso', [sx * 0.05, upper ? 0.95 : 0.86, -0.13], { rig: 'wings', detail: 1 });
    w.hard.push(...mothWing(upper, wingC).map((h) => (sx < 0 ? h.mirrorX() : h).rot(0, sx * 25, 0).at(sx * 0.05 + wingAt[0], upper ? 0.95 : 0.86, -0.14)));
  }
  torso.hard.push(H.torus(0.09, 0.01, 18, 5).rot(80, 0, 0).at(0, 0.88, -0.04).color(0x3a2a1a).pbr(0.6));
  return { kind: 'cboss.stitch', attack: 'cast', nodes: finish(N.nodes) };
}

/** a moth's wing in the XY plane, root at the origin, spreading toward +X: dusty brown, an eye-spot on the upper wing, dark veins */
function mothWing(upper, color) {
  const S0 = upper ? 0.62 : 0.42;
  const outline = (upper ? [[0, 0.02], [0.18, 0.2], [0.42, 0.3], [0.6, 0.26], [0.66, 0.12], [0.6, -0.04], [0.42, -0.12], [0.2, -0.1], [0, -0.03]]
    : [[0, 0.0], [0.12, 0.02], [0.3, -0.04], [0.42, -0.16], [0.38, -0.3], [0.24, -0.32], [0.1, -0.2], [0, -0.06]]).map(([x, y]) => [x * S0 / 0.62 * (upper ? 1 : 1.48), y * S0 / 0.62 * (upper ? 1 : 1.48)]);
  const spot = upper ? [0.4, 0.12] : [0.25, -0.16], C = rgb(color), dark = rgb(0x4a3a2a), ring = rgb(0xc89a3a);
  return [H.extrude(outline, 0.003, 0).color(color).pbr(0.95).shade((x, y, z) => {
    const d = Math.hypot(x - spot[0] * S0 / 0.62, y - spot[1] * S0 / 0.62);
    if (d < 0.025) return rgb(0x1a1008);
    if (d < 0.055) return ring;
    const vein = Math.abs(Math.sin(Math.atan2(y, x) * 9)) < 0.08 && Math.hypot(x, y) > 0.05;
    return vein ? dark : noise3(x * 14, y * 14, 3) > 0.6 ? mixRgb(C, dark, 0.5) : null;
  })];
}

// ---- DOCTOR SAWBONES ----
// rig: torso, head, jaw, legs, shins, arms, forearms, weapon (the bone-saw), bag, coat (the coat-skirts)
function docSawbones(def, o = {}) {
  const skin = col(o.skin, 0x8a9a5a), coat = col(o.coat, 0xd8d0b8), apronC = 0x4a3020, blood = 0x6a1a14;
  const rnd = rng(hashStr((def.id || 'sawbones') + ':sawbones'));
  const sk = (q) => q.color(skin).bump(0.003, 24, 'noise').tint(0.3, 9).pbr(0.5, 0);
  const cl = (c0) => (q) => q.color(c0).bump(0.002, 40, 'weave').tint(0.14, 10).pbr(0.88);
  const stain = (x, y, z) => { const n = noise3(x * 9, y * 9, z * 9); return n > 0.64 ? rgb(blood) : n > 0.58 ? rgb(0x9a4a3a) : null; };
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const B = { skin, hip: 0.46, hipX: 0.1, knee: 0.25, ankle: 0.065, legR: [0.07, 0.052, 0.04], BC: [0, 0.66, 0.08], BR: [0.2, 0.19, 0.19], CC: [0, 0.88, -0.03], CR: [0.21, 0.15, 0.15],
    shX: 0.23, shY: 0.93, shR: 0.09, neck: [0.95, 1.0, 0.08], neckR: 0.06, pox: 6, legSk: cl(0x3a3a3a), foot: { kind: 'boot', len: 0.13, w: 0.045, col: 0x1a1410 }, torsoDetail: 0.65 };
  const { torso } = daemonFrame(N, B, sk, rnd);
  {
    const p = torso.prims;
    p.push(sk(S.ellipsoid(0.16, 0.11, 0.11).at(0, 0.97, -0.09).blend(0.05)));                                               // the stoop
    p.push(S.ellipsoid(0.24, 0.24, 0.21).at(0, 0.85, -0.03).color(coat).paint(0.006, 0.01));                              // the coat over the shoulders
    p.push(S.box(0.3, 0.46, 0.4, 0.04).at(0, 0.64, 0.12).color(apronC).paint(0.006, 0.01));                                // the leather apron
    for (let i = 0; i < 8; i++) { const sp = onEll(B.BC, B.BR, (rnd() - 0.5) * 1.3, rnd() * 0.9 - 0.5); p.push(S.ellipsoid(0.015, 0.035, 0.02).at(...sp.p).color(blood).paint(0.012)); }
    p.push(S.torus(0.18, 0.016).rot(6, 0, 0).at(0, 0.5, 0.03).color(0x2a1a10).pbr(0.6).paint(0.004, 0.014));
    grime(torso, [0, 0.85, -0.03], [0.24, 0.24, 0.21], 12, rnd, 0.028, [blood, 0x5a4a2a, 0x8a9a2a, 0x2a2418]);
  }
  // the coat-skirts, long and blood-spattered, to the knee
  const cs = N('coat', 'torso', [0, 0.56, 0], { rig: 'skirt', detail: 1 });
  for (let i = 0; i < 7; i++) { const a = Math.PI * (0.45 + i * 0.18); cs.hard.push(H.sheet(0.14, 0.38, 2, 6, (u, v) => [0, 0, (1 - v) * 0.05]).at(0, -0.19, 0).rot(-4, 0, 0).rot(0, a / DEG, 0).at(Math.sin(a) * 0.2, 0.56, Math.cos(a) * 0.18).color(coat).pbr(0.88).shade(stain)); }
  // instruments in the apron: scalpels, a bone-file, a stethoscope round the neck
  for (let i = 0; i < 4; i++) torso.hard.push(rod([-0.08 + i * 0.03, 0.64, 0.27], [-0.08 + i * 0.03, 0.74, 0.27], 0.004, 0.003, 5).color(0xa8a8a0).pbr(0.3, 0.9).lod(1));
  torso.hard.push(H.tube([[-0.1, 0.99, 0.1], [-0.15, 0.88, 0.17], [-0.06, 0.8, 0.21], [0.02, 0.84, 0.22], [0.1, 0.98, 0.12]], 0.007, 24, 5).color(0x1a1a1a).pbr(0.5).lod(1));
  torso.hard.push(H.cyl(0.02, 0.02, 0.01, 12).rot(90, 0, 0).at(0.02, 0.83, 0.23).color(0xb8b8b0).pbr(0.3, 0.9).lod(1));
  // the head: thrust forward, a head-mirror on a strap, one swollen magnified eye behind a monocle, a surgical mask pulled under the chin
  const { head, jaw } = daemonHead(N, 'torso', [0, 1.0, 0.09], [0, 1.08, 0.13], 0.09, { sk, skin, eyes: 2, eyeCol: 0xe0d060, maw: 0.75, teeth: 9, boils: 3, ears: true, detail: 1.15 }, rnd);
  head.prims.push(S.torus(0.09, 0.008).rot(-15, 0, 0).at(0, 1.14, 0.12).color(0x2a2018).pbr(0.6).paint(0.003, 0.008));
  head.hard.push(H.cyl(0.045, 0.045, 0.008, 22).rot(55, 0, 0).at(0.0, 1.17, 0.21).color(0xc8ccd0).pbr(0.08, 0.95));
  head.hard.push(H.torus(0.045, 0.005, 22, 5).rot(55, 0, 0).at(0.0, 1.17, 0.21).color(0x6a6a6a).pbr(0.4, 0.8));
  head.hard.push(H.torus(0.028, 0.004, 14, 5).at(0.032, 1.095, 0.205).color(GOLD).pbr(0.3, 0.9));
  jaw.prims.push(S.ellipsoid(0.08, 0.035, 0.07).at(0, 0.985, 0.17).color(0xc8d0c0).pbr(0.9).blend(0.01));
  // arms: the great bone-saw in the right, the doctor's bag and forceps in the left
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', X = sideX(sx);
    const Sp = X([0.23, 0.93, -0.02]), El = X([0.31, 0.72, 0.04]), Wr = X([0.3, 0.54, 0.15]);
    const { up, fo } = addArm(N, nm, 'torso', Sp, El, Wr, [0.07, 0.058, 0.045], cl(coat), { detail: 0.65, minRes: 22 });
    up.prims.push(S.ellipsoid(0.07, 0.05, 0.07).at(...lerp3(Sp, El, 0.5)).color(blood).paint(0.02));
    fo.prims.push(S.torus(0.05, 0.016).at(...lerp3(El, Wr, 0.85)).color(coat).pbr(0.88).blend(0.01));
    const g = add3(Wr, [0, -0.05, 0.04]);
    hand(fo, Wr, g, 0.048, sk, { axis: [1, 0, 0], nail: CLAWC });
    if (sx < 0) {
      const w = N('weapon', `fore${nm}`, g, { rig: 'weapon', detail: 1 });
      const ax = norm3([0, 0.3, 1]);
      // a great amputation saw: a bone handle, a long rusty toothed blade
      const outline = [[0, 0.04], [0.09, 0.04], [0.075, 0.6], [0, 0.62]];
      const teeth = []; for (let i = 0; i <= 20; i++) { const y = 0.6 - i * 0.028; teeth.push([0.075 + (0.09 - 0.075) * (1 - y / 0.6) + (i % 2 ? 0.02 : 0), y]); }
      w.hard.push(orient(H.extrude([[0, 0.04], ...teeth.reverse(), [0, 0.62]], 0.006, 0.002).color(0xa8a498).pbr(0.35, 0.8).shade((x, y, z) => { const n = noise3(x * 30, y * 30, z * 30); return n > 0.66 ? rgb(RUST) : n < 0.2 ? rgb(blood) : null; }), add3(g, mul3(ax, 0.02)), ax, [0, -1, 0]));
      w.hard.push(orient(H.box(0.05, 0.1, 0.03, 0.01).at(0.03, -0.02, 0), g, ax, [0, -1, 0]).color(BONE).pbr(0.6));
      w.hard.push(orient(H.cyl(0.006, 0.006, 0.04, 6).rot(90, 0, 0).at(0.03, 0.03, 0), g, ax, [0, -1, 0]).color(BRASS).pbr(0.4, 0.8).lod(1));
    } else {
      const bg = N('bag', `fore${nm}`, g, { rig: 'bag', detail: 1 });
      const c = add3(g, [0.01, -0.12, 0.0]);
      bg.hard.push(H.box(0.2, 0.13, 0.1, 0.03).at(c[0], c[1], c[2]).color(0x2a1a10).pbr(0.6).shade((x, y, z) => (noise3(x * 30, y * 30, z * 30) > 0.65 ? rgb(0x4a3020) : null)));
      bg.hard.push(H.torus(0.05, 0.008, 14, 5, Math.PI).at(c[0], c[1] + 0.065, c[2]).color(0x1a100a).pbr(0.6));
      bg.hard.push(H.box(0.2, 0.012, 0.102, 0.002).at(c[0], c[1] + 0.03, c[2]).color(BRASS).pbr(0.35, 0.85).lod(1));
      bg.hard.push(rod(add3(c, [0.04, 0.06, 0.03]), add3(c, [0.07, 0.17, 0.05]), 0.006, 0.004, 5).color(0xa8a8a0).pbr(0.3, 0.9).lod(1));
    }
  }
  flyCloud(N, 'torso', [0, 0.8, 0.08], 0.32, 7, rnd, 0.009, 0.35);
  return { kind: 'cboss.sawbones', attack: 'swing', nodes: finish(N.nodes) };
}

// ---- NURSE GANGRENE ----
// rig: torso, head, jaw, arms, forearms, weapon (the syringe), lantern, skirt, cap
function nurseGangrene(def, o = {}) {
  const skin = col(o.skin, 0x9aa86a), dress = col(o.cloth, 0xe8e0c8), trim = col(o.cloth2, 0x6a8a3a), ichor = 0x9ae040;
  const rnd = rng(hashStr((def.id || 'nurse') + ':nurse'));
  const sk = (q) => q.color(skin).bump(0.002, 30, 'noise').tint(0.22, 10).pbr(0.45, 0);
  const cl = (c0) => (q) => q.color(c0).bump(0.0015, 50, 'weave').tint(0.1, 12).pbr(0.85);
  const stain = (x, y, z) => { const n = noise3(x * 8, y * 8, z * 8), m = noise3(x * 30 + 2, y * 30, z * 30); return n > 0.58 ? rgb(0x7a8a2a) : n < 0.3 ? rgb(0x5a2418) : m > 0.62 ? rgb(0x3a3a2a) : y < 0.2 ? rgb(0x4a4430) : null; };
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  // tall and gaunt: a long stained dress to the ankles hides the legs, which still stride beneath it
  const B = { skin, hip: 0.6, hipX: 0.06, knee: 0.33, ankle: 0.06, legR: [0.045, 0.032, 0.024], BC: [0, 0.78, 0.02], BR: [0.1, 0.1, 0.09], CC: [0, 0.96, 0.0], CR: [0.12, 0.12, 0.09],
    shX: 0.14, shY: 1.06, shR: 0.05, neck: [1.07, 1.15, 0.02], neckR: 0.035, pox: 2, legSk: cl(0x2a2a2a), foot: { kind: 'boot', len: 0.1, w: 0.03, col: 0x1a1410 }, torsoDetail: 0.85, legDetail: 0.8 };
  const { torso } = daemonFrame(N, B, sk, rnd);
  {
    const p = torso.prims;
    p.push(S.ellipsoid(0.15, 0.3, 0.12).at(0, 0.88, 0.0).color(dress).paint(0.006, 0.006));
    p.push(S.ellipsoid(0.1, 0.18, 0.04).at(0, 0.9, 0.09).color(0xa8a080).tint(0.4, 10).paint(0.004, 0.006));                       // the bib apron, soaked
    p.push(S.torus(0.1, 0.012).at(0, 0.76, 0.0).color(trim).pbr(0.8).paint(0.003, 0.01));
    p.push(S.ellipsoid(0.06, 0.03, 0.03).at(0, 1.06, 0.07).color(skin).paint(0.006));
    // a plague-sigil on the bib: three linked rings
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + 1.57; p.push(S.torus(0.016, 0.004).rot(90, 0, 0).at(Math.cos(a) * 0.014, 0.95 + Math.sin(a) * 0.014, 0.1).color(trim).paint(0.002, 0.003)); }
    grime(torso, [0, 0.88, 0], [0.15, 0.3, 0.12], 12, rnd, 0.02, [0x8a9a2a, 0x6a2a1a, 0x5a4a2a, 0x2a2418]);
  }
  const skirt = N('skirt', 'torso', [0, 0.78, 0], { rig: 'skirt', detail: 1 });
  // the skirt hangs full to the ground (wide enough that the striding legs stay inside it) and ends in rotten strips
  skirt.hard.push(H.lathe([[0.1, 0.78], [0.15, 0.7], [0.23, 0.45], [0.3, 0.15], [0.32, 0.03], [0.315, 0.015]], 28).color(dress).pbr(0.88).shade(stain));
  skirt.hard.push(H.cyl(0.322, 0.322, 0.04, 28, true).at(0, 0.06, 0).color(mix(trim, 0x3a3a2a, 0.4)).pbr(0.8));
  for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2 + rnd() * 0.2, L = 0.05 + rnd() * 0.06; skirt.hard.push(H.sheet(0.035, L, 1, 3, (u, v) => [0, 0, (1 - v) * 0.02]).rot(-8, a / DEG, 0).at(Math.sin(a) * 0.318, 0.03 + L * 0.2, Math.cos(a) * 0.318).color(tone(dress, 0, -0.05, -0.08)).pbr(0.9).lod(1)); }
  // the head: hollow-cheeked, a thin smile full of needle teeth, a winged nurse's cap
  const { head } = daemonHead(N, 'torso', [0, 1.15, 0.02], [0, 1.22, 0.04], 0.07, { sk, skin, eyes: 1, eyeCol: 0x9ae040, maw: 0.7, teeth: 13, boils: 3, lenZ: 1.05, detail: 1.25, nose: true }, rnd);
  head.prims.push(S.ellipsoid(0.075, 0.06, 0.075).at(0, 1.26, 0.0).color(0x3a3020).bump(0.003, 60, 'fur').pbr(0.9).blend(0.01));
  const cap = N('cap', 'head', [0, 1.28, 0.0], { rig: 'cap', detail: 1 });
  const capSh = (x, y, z) => (noise3(x * 50, y * 50, z * 50) > 0.58 ? rgb(0x7a7a4a) : noise3(x * 30 + 3, y * 30, z * 30) < 0.25 ? rgb(0x6a3a2a) : null);
  cap.hard.push(H.box(0.1, 0.05, 0.08, 0.01).at(0, 1.3, 0.0).color(0xb0a888).pbr(0.85).shade(capSh));
  for (const sx of [1, -1]) cap.hard.push(H.sheet(0.12, 0.07, 4, 2, (u, v) => [0, 0, Math.sin(u * Math.PI) * 0.015]).rot(0, sx * 70, sx * 20).at(sx * 0.09, 1.32, -0.01).color(0xb0a888).pbr(0.85).shade(capSh));
  cap.hard.push(H.box(0.03, 0.008, 0.002).at(0, 1.31, 0.041).color(trim).lod(1)); cap.hard.push(H.box(0.008, 0.03, 0.002).at(0, 1.31, 0.041).color(trim).lod(1));
  // arms: the huge brass syringe in the right, a lantern of glowing bile in the left
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', X = sideX(sx);
    const Sp = X([0.14, 1.06, 0.0]), El = X([0.2, 0.86, 0.0]), Wr = X([0.2, 0.68, 0.1]);
    const { fo } = addArm(N, nm, 'torso', Sp, El, Wr, [0.034, 0.028, 0.022], cl(dress), { detail: 0.9, minRes: 26 });
    fo.prims.push(S.torus(0.03, 0.01).at(...lerp3(El, Wr, 0.85)).color(trim).pbr(0.8).blend(0.006));
    const g = add3(Wr, [0, -0.03, 0.03]);
    hand(fo, Wr, g, 0.026, sk, { axis: [1, 0, 0], nail: 0x3a4a1a });
    if (sx < 0) {
      const w = N('weapon', `fore${nm}`, g, { rig: 'weapon', detail: 1 });
      const ax = norm3([0, 0.1, 1]), z = (d) => add3(g, mul3(ax, d));
      w.hard.push(orient(H.cyl(0.035, 0.035, 0.3, 16).at(0, 0.12, 0), g, ax).color(0xd0e8c0).pbr(0.05, 0.1).shade((x, y) => (y > 0.0 ? rgb(ichor) : null)).glow(0.5));
      w.hard.push(orient(H.cyl(0.038, 0.038, 0.02, 16).at(0, -0.03, 0), g, ax).color(BRASS).pbr(0.3, 0.85));
      w.hard.push(orient(H.cyl(0.038, 0.038, 0.02, 16).at(0, 0.27, 0), g, ax).color(BRASS).pbr(0.3, 0.85));
      w.hard.push(rod(z(0.28), z(0.36), 0.012, 0.004, 8).color(BRASS).pbr(0.3, 0.85));
      w.hard.push(rod(z(0.36), z(0.48), 0.003, 0.0015, 5).color(0xc8c8c8).pbr(0.2, 0.9));
      w.hard.push(rod(z(-0.03), z(-0.12), 0.008, 0.008, 6).color(BRASS).pbr(0.3, 0.85));
      w.hard.push(orient(H.torus(0.03, 0.007, 14, 5).rot(90, 0, 0), z(-0.13), ax).color(BRASS).pbr(0.3, 0.85));
      for (const s2 of [1, -1]) w.hard.push(orient(H.torus(0.018, 0.005, 10, 5).at(s2 * 0.05, 0, 0), z(-0.02), ax).color(BRASS).pbr(0.3, 0.85).lod(1));
    } else {
      const ln = N('lantern', `fore${nm}`, g, { rig: 'lantern', detail: 1 });
      const c = add3(g, [0, -0.13, 0.02]);
      ln.hard.push(rod(g, add3(c, [0, 0.07, 0]), 0.003, 0.003, 4).color(IRON).lod(1));
      ln.hard.push(H.cyl(0.045, 0.05, 0.1, 12).at(...c).color(ichor).pbr(0.1).glow(1.4));
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.78; ln.hard.push(rod(add3(c, [Math.sin(a) * 0.05, -0.05, Math.cos(a) * 0.05]), add3(c, [Math.sin(a) * 0.045, 0.05, Math.cos(a) * 0.045]), 0.005, 0.005, 4).color(IRON).pbr(0.5, 0.6)); }
      ln.hard.push(H.cone(0.055, 0.04, 12).at(c[0], c[1] + 0.07, c[2]).color(IRON).pbr(0.5, 0.6));
      ln.hard.push(H.cyl(0.055, 0.055, 0.015, 12).at(c[0], c[1] - 0.055, c[2]).color(IRON).pbr(0.5, 0.6));
    }
  }
  return { kind: 'cboss.nurse', attack: 'thrust', nodes: finish(N.nodes) };
}

// =====================================================================================
//  THE BEASTS AND ENGINES: Matriarch Mama-Mange, Brewmaster Slosh-Belly, Captain Barnacle-Bile
// =====================================================================================
/** barnacles crusting a part about centre c, radii r (hard pieces, close levels only) */
function barnacles(part, c, r, n, rnd, size = 0.02, uR = [-3.1, 3.1], vR = [-0.6, 0.8]) {
  for (let i = 0; i < n; i++) {
    const sp = onEll(c, r, lerp(uR[0], uR[1], rnd()), lerp(vR[0], vR[1], rnd())), s0 = size * (0.6 + rnd() * 0.8);
    part.hard.push(orient(H.cone(s0, s0 * 1.1, 6).rot(0, 0, 0), add3(sp.p, mul3(sp.n, s0 * 0.3)), sp.n).color(0xd8d0b8).pbr(0.7).shade((x, y) => (y > s0 * 0.35 ? rgb(0x5a5a4a) : null)).lod(1));
  }
}

/**
 * A sea-rotted tricorne about crown base c, brim radius R: a domed crown, three upturned brim flaps meeting in points
 * (one to the front), a tarnished braid along their edges, ragged notches, barnacles, a skull badge and a mouldy plume.
 */
function tricorne(c, R, rnd) {
  const out = [], felt = 0x2a2a26, braid = 0x8a7a3a;
  const grimeSh = (x, y, z) => { const n = noise3(x * 30 + 5, y * 30, z * 30); return n > 0.62 ? rgb(0x4a5a3a) : n < 0.2 ? rgb(0x4a3a2a) : null; };
  out.push(H.lathe([[0.001, R * 0.62], [R * 0.3, R * 0.6], [R * 0.52, R * 0.45], [R * 0.6, R * 0.15], [R * 0.62, 0.0], [0.001, 0.0]], 16).at(...c).color(felt).pbr(0.9).shade(grimeSh));
  out.push(H.cyl(R * 0.7, R * 0.7, R * 0.05, 18).at(c[0], c[1] + R * 0.02, c[2]).color(felt).pbr(0.9).shade(grimeSh));
  const W = R * 1.72, h = R * 0.42;
  const outline = [[-W / 2, 0], [W / 2, 0], [W / 2 + R * 0.02, h * 0.55], [W * 0.3, h * 0.82], [W * 0.18, h * 0.74], [W * 0.05, h * 0.98], [-W * 0.1, h * 0.86], [-W * 0.22, h * 0.96], [-W * 0.36, h * 0.78], [-W / 2 - R * 0.02, h * 0.55]];
  for (const deg of [60, 180, 300]) {
    const a = deg * DEG, rf = R * 0.5;
    out.push(H.extrude(outline, R * 0.05, R * 0.012).rot(-22, 0, 0).rot(0, deg, 0).at(c[0] + Math.sin(a) * rf, c[1] + R * 0.02, c[2] + Math.cos(a) * rf).color(felt).pbr(0.9)
      .shade((x, y, z) => (y > c[1] + h * 0.62 ? rgb(braid) : grimeSh(x, y, z))));
  }
  for (let i = 0; i < 7; i++) { const a = rnd() * Math.PI * 2, q = [c[0] + Math.sin(a) * R * 0.45, c[1] + R * (0.2 + rnd() * 0.3), c[2] + Math.cos(a) * R * 0.45], s0 = R * (0.06 + rnd() * 0.05); out.push(H.cone(s0, s0 * 1.2, 6).at(...q).color(0xd0c8b0).pbr(0.7).shade((x, y) => (y > q[1] + s0 * 0.3 ? rgb(0x5a5a4a) : null)).lod(1)); }
  out.push(H.sphere(R * 0.12, 10).scale(1, 1.1, 0.7).at(c[0], c[1] + R * 0.3, c[2] + R * 0.92).color(BONE).pbr(0.5).lod(1));
  for (const sx of [1, -1]) out.push(H.box(R * 0.32, R * 0.05, R * 0.04, 0.002).rot(0, 0, sx * 40).at(c[0], c[1] + R * 0.15, c[2] + R * 0.9).color(BONE).pbr(0.5).lod(1));
  out.push(H.tube([[c[0] - R * 0.5, c[1] + R * 0.4, c[2] - R * 0.3], [c[0] - R * 0.8, c[1] + R * 0.7, c[2] - R * 0.6], [c[0] - R * 0.9, c[1] + R * 0.45, c[2] - R * 1.0], [c[0] - R * 0.85, c[1] + R * 0.1, c[2] - R * 1.1]], [R * 0.08, R * 0.11, R * 0.07, R * 0.02], 14, 6).color(0x4a5a3a).pbr(0.9).shade((x, y, z) => (noise3(x * 40, y * 40, z * 40) > 0.5 ? rgb(0x2a3020) : null)));
  return out;
}

// ---- MATRIARCH MAMA-MANGE ----
// rig (quadruped): torso (the body, pivots at the hind hips), head, jaw, legs[4] FL FR BL BR, shins[4], tail, bonnet
function mamaMange(def, o = {}) {
  // a mangy, pestilent sow: matted bile-olive fur in patches, bald jaundiced hide between, raw weeping lesions, a split
  // belly crawling with maggots, bruise-purple snout and teats; no clean pink anywhere
  const skin = col(o.skin, 0x7a7048), mange = col(o.mange, 0x5a5232), bald = 0xb4a868, bruise = 0x7a4a5a, raw = 0x8a2a24, bonnetC = 0xb8ac88;
  const rnd = rng(hashStr((def.id || 'mange') + ':mange'));
  const sk = (q) => q.color(skin).bump(0.008, 16, 'fur').tint(0.42, 5).pbr(0.88, 0);
  const bare = (q) => q.color(bald).bump(0.005, 14, 'rock').tint(0.4, 6).pbr(0.5, 0);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const torso = N('torso', 'root', [0, 0.5, -0.42], { rig: 'torso', detail: 0.45 });
  const BC = [0, 0.58, 0.0], BR = [0.37, 0.32, 0.64];
  {
    const p = torso.prims;
    p.push(sk(S.ellipsoid(...BR).at(...BC)));
    p.push(sk(S.ellipsoid(0.32, 0.3, 0.3).at(0, 0.64, 0.44).blend(0.1)));                                   // the shoulders, hunched high
    p.push(sk(S.ellipsoid(0.3, 0.27, 0.3).at(0, 0.6, -0.47).blend(0.1)));                                   // the haunches
    p.push(sk(S.ellipsoid(0.16, 0.12, 0.2).at(0, 0.84, 0.36).blend(0.08)));                                 // a hump over the withers
    p.push(bare(S.ellipsoid(0.34, 0.24, 0.54).at(0, 0.36, 0.02).blend(0.09)));                                // the vast sagging bald belly
    p.push(bare(S.ellipsoid(0.26, 0.12, 0.4).at(0, 0.24, 0.0).blend(0.08)));
    for (const sx of [1, -1]) p.push(S.capsule([sx * 0.1, 0.83, -0.5], [sx * 0.12, 0.8, -0.4], 0.04).color(tone(skin, 0, 0, -0.06)).bump(0.004, 20, 'rock').blend(0.03));  // hip-bones jutting
    // rolls and creases along the flank
    for (let i = 0; i < 4; i++) p.push(S.torus(0.33 - i * 0.012, 0.012).rot(90, 0, 0).scale(1).at(0, 0.5, -0.32 + i * 0.2).color(0x3a3020).paint(0.012, -0.008));
    // swollen bruised teats, two rows
    for (const sx of [1, -1]) for (let i = 0; i < 5; i++) p.push(S.capsule([sx * 0.13, 0.17, -0.3 + i * 0.15], [sx * 0.14, 0.1, -0.3 + i * 0.15], 0.035, 0.022).color(bruise).bump(0.003, 30, 'noise').tint(0.3, 20).pbr(0.4).blend(0.02));
    // the mange: bald jaundiced patches, bruise patches, raw weeping lesions cut into the hide
    for (let i = 0; i < 26; i++) {
      const sp = onEll(BC, BR, rnd() * 6.28, rnd() * 1.4 - 0.3), r = 0.05 + rnd() * 0.07;
      if (i % 3 === 0) p.push(S.sphere(r).at(...sp.p).color(bald).tint(0.3, 20).paint(0.02, -0.006));
      else if (i % 3 === 1) p.push(S.sphere(r * 0.9).at(...sp.p).color(bruise).tint(0.3, 20).paint(0.025));
      else { p.push(S.sphere(r * 0.7).at(...sp.p).color(raw).paint(0.012)); p.push(S.ellipsoid(r * 0.45, r * 0.3, r * 0.45).at(...sp.p).color(0x3a0a08).pbr(0.15).cut(0.01)); p.push(S.sphere(r * 1.05).at(...sp.p).color(0x9aa040).paint(0.01, 0.004)); }
    }
    pox(torso, BC, BR, 22, rnd, 0.04, [-3, 3], [-0.3, 0.7]);
    // a ridge of matted bristles down the spine, clumped and broken
    for (let i = 0; i < 14; i++) p.push(S.cone(0.035, 0.002, 0.07 + (i % 3) * 0.03, 0.004).rot(-25 + (i % 2) * 15, 0, (i % 3 - 1) * 12).at((i % 2 - 0.5) * 0.03, 0.9 - Math.abs(i - 6) * 0.012, -0.5 + i * 0.075).color(tone(mange, 0, 0, -0.1)).bump(0.004, 40, 'fur').pbr(0.9).blend(0.02));
    // the split belly: a long ragged wound along the left flank, guts sliding out, maggots crawling in it
    const sc = [0.3, 0.36, 0.08];
    p.push(S.ellipsoid(0.06, 0.07, 0.24).rot(0, 0, 25).at(...sc).color(0x4a0e0c).cut(0.015));
    p.push(S.ellipsoid(0.08, 0.1, 0.3).rot(0, 0, 25).at(...sc).color(raw).paint(0.012, 0.006));
    for (let i = 0; i < 4; i++) p.push(S.sphere(0.04).at(sc[0] - 0.02, sc[1] - 0.01 + (i % 2) * 0.02, sc[2] - 0.15 + i * 0.1).color(GUT).pbr(0.16).blend(0.012));
    torso.hard.push(...gut([[0.3, 0.33, 0.0], [0.38, 0.22, 0.05], [0.36, 0.08, 0.12], [0.4, 0.03, 0.2], [0.34, 0.02, 0.27]], 0.035, GUT));
    torso.hard.push(...gut([[0.31, 0.34, 0.14], [0.37, 0.2, 0.2], [0.33, 0.1, 0.26]], 0.028, tone(GUT, 0, 0, -0.08)));
    for (const q of [[0.37, 0.23, 0.1], [0.35, 0.09, 0.27]]) torso.hard.push(...drip(q, 0.08, 0xa8b040, 0.007));
    for (let i = 0; i < 16; i++) {
      const q = [0.3 + rnd() * 0.08, 0.28 + rnd() * 0.16, -0.12 + rnd() * 0.36], d = norm3([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]);
      torso.hard.push(orient(H.capsule(0.009, 0.034, 6), q, d).color(0xe4dcb4).pbr(0.35).shade((x, y) => (Math.sin(y * 300) > 0.4 ? rgb(0xb8a878) : null)).lod(1));
    }
  }
  // legs: front pair hang from the body (they rise when she rears), hind pair from the root; sores at the knees
  const legPts = (z, front) => [[0.21, 0.48, z], [0.24, 0.28, z + (front ? 0.04 : -0.05)], [0.23, 0.08, z + (front ? -0.01 : 0.02)], [0.23, 0, z + 0.04]];
  for (const [nm, sx, front] of [['FL', 1, true], ['FR', -1, true], ['BL', 1, false], ['BR', -1, false]]) {
    const z = front ? 0.42 : -0.47;
    const lg = addLeg(N, nm, front ? 'torso' : 'root', sx, legPts(z, front), [0.13, 0.085, 0.065], sk, { detail: 0.48, minRes: 20, muscle: 1.2, foot: { kind: 'hoof', w: 0.075, claw: 0x2a2018 } });
    lg.lo.prims.push(S.sphere(0.05).at(...lg.K).color(bald).paint(0.015), S.sphere(0.03).at(...add3(lg.K, [sx * 0.05, 0, 0.04])).color(raw).paint(0.01));
    lg.up.prims.push(S.sphere(0.06).at(...lerp3(lg.J, lg.K, 0.4)).color(bruise).tint(0.3, 20).paint(0.02));
  }
  // the head: a great scabbed sow skull, a bruised crusted snout, one mean eye and one milky, yellowed tusks, torn ears,
  // the frilled bonnet stained and askew
  const head = N('head', 'torso', [0, 0.66, 0.68], { rig: 'head', detail: 0.85, minRes: 28 });
  const HC = [0, 0.68, 0.84];
  {
    const p = head.prims;
    p.push(sk(S.ellipsoid(0.22, 0.2, 0.23).at(...HC)));
    p.push(sk(S.ellipsoid(0.12, 0.1, 0.1).at(0.06, 0.84, 0.82).blend(0.05)));                                // a lump on the brow
    p.push(bare(S.capsule([0, 0.64, 0.92], [0, 0.6, 1.07], 0.14, 0.12).blend(0.05)));
    p.push(S.cyl(0.11, 0.05, 0.02).rot(90, 0, 0).at(0, 0.6, 1.17).color(0x6a3a3a).bump(0.004, 30, 'rock').tint(0.4, 20).pbr(0.4).blend(0.03));   // the snout disc, bruised and crusted
    for (const sx of [1, -1]) p.push(S.ellipsoid(0.024, 0.034, 0.03).at(sx * 0.042, 0.6, 1.19).color(0x1a0806).cut(0.01));
    p.push(S.sphere(0.05).at(-0.08, 0.66, 1.02).color(raw).paint(0.012), S.sphere(0.03).at(-0.08, 0.66, 1.04).color(0x2a0a08).cut(0.008));
    for (const sx of [1, -1]) {
      p.push(S.sphere(0.038).at(sx * 0.12, 0.77, 0.98).color(0x1a0a06).cut(0.012));
      head.hard.push(eyeball(sx > 0 ? 0.03 : 0.018, sx > 0 ? { iris: 0xe0a020, pupilR: 0.3 } : { iris: 0xd0d0b8, rim: 0xb8b8a0, white: 0xc8c8a8, pupilR: 0.1 }, 10).at(sx * 0.12, sx > 0 ? 0.775 : 0.765, 0.975));
      p.push(sk(S.ellipsoid(0.055, 0.022, 0.045).rot(-15, 0, sx * -20).at(sx * 0.12, 0.81, 0.98).blend(0.02)));
      // the ears: big ragged flaps, bitten through
      p.push(sk(S.ellipsoid(0.11, 0.03, 0.15).rot(30, sx * 30, sx * 50).at(sx * 0.22, 0.74, 0.76).blend(0.03)));
      p.push(S.sphere(0.04).at(sx * 0.3, 0.68, 0.8).color(skin).cut(0.01));
      p.push(S.ellipsoid(0.08, 0.03, 0.1).rot(30, sx * 30, sx * 50).at(sx * 0.23, 0.73, 0.77).color(bruise).paint(0.01));
    }
    pox(head, HC, [0.22, 0.2, 0.23], 8, rnd, 0.026, [-2, 2], [-0.2, 0.7]);
  }
  const bonnet = N('bonnet', 'head', [0, 0.86, 0.8], { rig: 'bonnet', detail: 1 });
  bonnet.hard.push(H.sphere(0.18, 18).scale(1.1, 0.75, 1).rot(-20, 0, 18).at(0.04, 0.84, 0.76).color(bonnetC).pbr(0.85).shade((x, y, z) => { const n = noise3(x * 30, y * 30, z * 30); return n > 0.6 ? rgb(0x6a6a3a) : n < 0.25 ? rgb(0x8a6a4a) : Math.sin(Math.atan2(z, x) * 10) > 0.7 ? rgb(0x9a7a6a) : null; }));
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; bonnet.hard.push(H.sphere(0.036, 6).scale(1, 0.6, 1).at(0.04 + Math.sin(a) * 0.2, 0.8 + Math.cos(a) * 0.04, 0.76 + Math.cos(a) * 0.18).color(i % 3 ? 0xc8bc98 : 0x8a7a5a).pbr(0.85).lod(1)); }
  for (const sx of [1, -1]) bonnet.hard.push(H.tube([[sx * 0.16, 0.78, 0.82], [sx * 0.18, 0.62, 0.88], [sx * 0.08, 0.5, 0.92]], 0.012, 10, 5).color(0x7a3a4a).pbr(0.7).lod(1));
  bonnet.hard.push(H.sphere(0.04, 10).at(0.12, 0.5, 0.92).color(0x7a3a4a).pbr(0.7).lod(1));
  const jaw = N('jaw', 'head', [0, 0.6, 0.88], { rig: 'jaw', detail: 0.85, minRes: 28 });
  jaw.prims.push(sk(S.ellipsoid(0.13, 0.055, 0.17).at(0, 0.53, 1.0)));
  jaw.prims.push(bare(S.ellipsoid(0.1, 0.05, 0.1).at(0, 0.49, 0.92).blend(0.04)));                                  // a sagging dewlap
  for (const sx of [1, -1]) jaw.hard.push(spike([sx * 0.1, 0.54, 1.08], [sx * 0.4, 1, 0.3], 0.17, 0.03, 0xc8b878, [sx, 0, 0], -0.3).shade((x, y, z) => (y > 0.1 ? rgb(0xe0d8b0) : rgb(0x8a7a4a))));
  for (let i = 0; i < 6; i++) jaw.hard.push(spike([(i / 5 - 0.5) * 0.15, 0.56, 1.12 - Math.abs(i / 5 - 0.5) * 0.06], [0, 1, 0.2], 0.03, 0.008, i % 2 ? 0x8a7a3a : 0xd0c090, [0, 0, 1], 0.1).lod(1));
  jaw.hard.push(...drip([0.06, 0.5, 1.1], 0.12, 0xa8b040, 0.007), ...drip([-0.05, 0.49, 1.08], 0.09, 0xa8b040, 0.006));
  // the tail: a scabbed, half-bald corkscrew
  const tail = N('tail', 'torso', [0, 0.68, -0.62], { rig: 'tail', detail: 1 });
  tail.hard.push(H.tube([[0, 0.68, -0.62], [0, 0.74, -0.74], [0.06, 0.82, -0.76], [0.08, 0.78, -0.68], [0.03, 0.74, -0.7], [0.04, 0.8, -0.74]], [0.042, 0.032, 0.026, 0.02, 0.014, 0.01], 24, 8).color(skin).pbr(0.7).shade((x, y, z) => (noise3(x * 40, y * 40, z * 40) > 0.55 ? rgb(raw) : noise3(x * 25 + 4, y * 25, z * 25) > 0.5 ? rgb(bald) : null)));
  flyCloud(N, 'torso', [0, 0.7, 0.0], 0.7, 18, rnd, 0.012, 0.5);
  return { kind: 'cboss.mange', attack: 'bite', nodes: finish(N.nodes) };
}

// ---- BREWMASTER SLOSH-BELLY ----
// rig: body (the still on its tracks), wheels[4] (the track wheels), torso (the brewer in the pot), head, jaw, arms, forearms, weapon (hose nozzle), spray, chimney (smoke puff)
function sloshBelly(def, o = {}) {
  const copper = col(o.metal, 0xa86a3a), skin = col(o.flesh, 0x9aa66a), iron = 0x3a3632, ale = 0xd8a030;
  const rnd = rng(hashStr((def.id || 'slosh') + ':slosh'));
  const sk = (q) => q.color(skin).bump(0.003, 24, 'noise').tint(0.3, 9).pbr(0.45, 0);
  const cop = (x, y, z) => { const n = noise3(x * 10, y * 10, z * 10); return n > 0.62 ? rgb(0x4a9a7a) : n < 0.28 ? rgb(0x6a3a1a) : null; };
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const body = N('still', 'root', [0, 0.25, 0], { rig: 'body', detail: 1 });
  // the chassis and the two tracks
  body.hard.push(H.box(0.62, 0.08, 1.1, 0.02).at(0, 0.24, 0).color(iron).pbr(0.5, 0.6));
  for (const sx of [1, -1]) {
    body.hard.push(H.box(0.14, 0.2, 1.2, 0.06).at(sx * 0.36, 0.12, 0).color(0x2a2622).pbr(0.6, 0.5).shade((x, y, z) => (Math.sin(z * 80) > 0.5 ? rgb(0x4a4440) : null)));
    for (let i = 0; i < 8; i++) body.hard.push(H.box(0.16, 0.02, 0.05, 0.005).at(sx * 0.36, 0.225, -0.52 + i * 0.15).color(0x4a4440).pbr(0.55, 0.6).lod(1));
  }
  for (let i = 0; i < 4; i++) {
    const sx = i % 2 ? -1 : 1, z = i < 2 ? 0.4 : -0.4, w = N(`wheel${i}`, 'still', [sx * 0.45, 0.12, z], { rig: 'wheels', detail: 1 });
    w.hard.push(H.cyl(0.1, 0.1, 0.04, 14).rot(0, 0, 90).at(sx * 0.45, 0.12, z).color(RED).pbr(0.6, 0.3).shade((x, y, z2) => (Math.abs(y - 0.12) < 0.012 || Math.abs(z2 - z) < 0.012 ? rgb(YEL) : null)));
    w.hard.push(H.cyl(0.03, 0.03, 0.06, 8).rot(0, 0, 90).at(sx * 0.46, 0.12, z).color(BRASS).pbr(0.35, 0.85).lod(1));
  }
  // the copper pot he sits in, a rivetted band, a firebox under it glowing, a gauge
  body.hard.push(H.lathe([[0.001, 0.28], [0.3, 0.3], [0.38, 0.4], [0.4, 0.58], [0.36, 0.72], [0.33, 0.74], [0.35, 0.76], [0.3, 0.76], [0.3, 0.5], [0.001, 0.5]], 32).at(0, 0, 0.12).color(copper).pbr(0.32, 0.85).shade(cop));
  body.hard.push(H.torus(0.395, 0.014, 32, 6).rot(90, 0, 0).at(0, 0.55, 0.12).color(BRASS).pbr(0.35, 0.85));
  for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; body.hard.push(H.sphere(0.01, 5).at(Math.sin(a) * 0.405, 0.55, 0.12 + Math.cos(a) * 0.405).color(BRASS).pbr(0.35, 0.85).lod(0)); }
  body.hard.push(H.box(0.3, 0.06, 0.25, 0.01).at(0, 0.31, 0.12).color(0x1a1410).pbr(0.8));
  body.hard.push(H.box(0.24, 0.03, 0.02, 0.005).at(0, 0.31, 0.38).color(0xf07020).glow(1.2).lod(1));
  body.hard.push(H.cyl(0.04, 0.04, 0.02, 14).rot(90, 0, 0).at(0.2, 0.62, 0.48).color(BRASS).pbr(0.3, 0.85));
  body.hard.push(H.cyl(0.034, 0.034, 0.004, 14).rot(90, 0, 0).at(0.2, 0.62, 0.492).color(0xe8e0c8).pbr(0.6).lod(1));
  // the still behind: a tall copper column, a coil of pipe, a chimney
  body.hard.push(H.lathe([[0.001, 0.28], [0.16, 0.28], [0.18, 0.5], [0.16, 0.9], [0.1, 1.0], [0.04, 1.05], [0.001, 1.06]], 24).at(0, 0, -0.38).color(copper).pbr(0.32, 0.85).shade(cop));
  const coil = []; for (let i = 0; i <= 40; i++) { const a = i * 0.45; coil.push([0.28 + Math.cos(a) * 0.08, 0.4 + i * 0.012, -0.38 + Math.sin(a) * 0.08]); }
  body.hard.push(H.tube(coil, 0.014, 120, 6).color(copper).pbr(0.32, 0.85));
  body.hard.push(H.tube([[0, 1.04, -0.38], [0, 1.12, -0.2], [0, 1.0, 0.0], [0, 0.82, 0.05]], 0.02, 20, 6).color(copper).pbr(0.32, 0.85));
  body.hard.push(H.cyl(0.05, 0.06, 0.5, 12).at(-0.22, 0.8, -0.42).color(iron).pbr(0.6, 0.5));
  body.hard.push(H.cyl(0.08, 0.05, 0.06, 12).at(-0.22, 1.07, -0.42).color(iron).pbr(0.6, 0.5));
  // kegs strapped either side
  for (const sx of [1, -1]) {
    body.hard.push(H.lathe([[0.001, -0.12], [0.08, -0.12], [0.095, -0.06], [0.1, 0], [0.095, 0.06], [0.08, 0.12], [0.001, 0.12]], 16).rot(90, 0, 0).at(sx * 0.42, 0.42, -0.2).color(WOOD).pbr(0.8)
      .shade((x, y, z) => (Math.abs(Math.abs(z + 0.2) - 0.08) < 0.012 ? rgb(IRON) : null)));
    body.hard.push(H.cyl(0.015, 0.015, 0.03, 8).rot(0, 0, 90).at(sx * 0.42, 0.42, -0.06).color(BRASS).pbr(0.35, 0.85).lod(1));
  }
  // a painted carnival sign: red and yellow stripes along the chassis
  for (const sx of [1, -1]) body.hard.push(H.box(0.01, 0.06, 0.9, 0.003).at(sx * 0.312, 0.24, 0).color(RED).shade((x, y, z) => (Math.sin(z * 30) > 0 ? rgb(YEL) : null)).pbr(0.6));
  const chim = N('chimney', 'still', [-0.22, 1.12, -0.42], { rig: 'puff', detail: 1 });
  for (let i = 0; i < 4; i++) chim.hard.push(H.sphere(0.05 + i * 0.02, 10).at(-0.22 + i * 0.02, 1.16 + i * 0.08, -0.42 - i * 0.03).color(0x6a6458).pbr(0.95));
  // the brewer: a fat bald daemon sitting in the pot to the waist, a leather apron-bib, goggles on his brow, a beer-froth beard
  const torso = N('torso', 'still', [0, 0.72, 0.12], { rig: 'torso', detail: 0.7 });
  {
    const p = torso.prims;
    p.push(sk(S.ellipsoid(0.3, 0.24, 0.28).at(0, 0.82, 0.14)));
    p.push(sk(S.ellipsoid(0.24, 0.16, 0.18).at(0, 1.04, 0.1).blend(0.06)));
    p.push(...S.mirrorX([sk(S.ellipsoid(0.09, 0.08, 0.09).at(0.22, 1.08, 0.08).blend(0.05))]));
    p.push(S.box(0.3, 0.3, 0.4, 0.04).at(0, 0.88, 0.3).color(0x5a3a22).paint(0.006, 0.008));
    for (const sx of [1, -1]) p.push(S.capsule([sx * 0.12, 1.12, 0.14], [sx * 0.12, 0.98, 0.3], 0.012).color(0x5a3a22).paint(0.003, 0.008));
    pox(torso, [0, 0.82, 0.14], [0.3, 0.24, 0.28], 8, rnd, 0.018, [-2.2, 2.2], [-0.2, 0.6]);
  }
  const { head } = daemonHead(N, 'torso', [0, 1.1, 0.14], [0, 1.2, 0.17], 0.1, { sk, skin, eyes: 2, eyeCol: 0xe0b030, maw: 0.85, teeth: 11, tongue: true, ears: true, boils: 4, detail: 1.1 }, rnd);
  for (const sx of [1, -1]) head.hard.push(H.cyl(0.03, 0.026, 0.03, 12).rot(80, 0, 0).at(sx * 0.04, 1.3, 0.22).color(BRASS).pbr(0.3, 0.85));
  head.prims.push(S.torus(0.1, 0.008).rot(-20, 0, 0).at(0, 1.27, 0.15).color(0x3a2a1a).pbr(0.7).paint(0.003, 0.008));
  for (let i = 0; i < 8; i++) head.prims.push(S.sphere(0.03 + rnd() * 0.015).at((rnd() - 0.5) * 0.14, 1.07 + rnd() * 0.04, 0.24).color(0xf0e8c8).pbr(0.7).blend(0.01));
  // arms gripping the hose and its brass nozzle; the hose runs back into the pot
  let gR = null, gL = null;
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', X = sideX(sx);
    const Sp = X([0.23, 1.08, 0.08]), El = X([0.32, 0.92, 0.2]), Wr = X([0.15, 0.94, 0.38]);
    const { fo } = addArm(N, nm, 'torso', Sp, El, Wr, [0.075, 0.06, 0.048], sk, { detail: 0.7, minRes: 22 });
    const g = add3(Wr, [-sx * 0.03, 0, 0.04]);
    hand(fo, Wr, g, 0.048, sk, { axis: [0, 0, 1], nail: CLAWC });
    if (sx < 0) gR = g; else gL = g;
  }
  const nz = N('nozzle', 'foreR', gR, { rig: 'weapon', detail: 1 });
  const tip = [-0.05, 1.0, 0.75];
  nz.hard.push(rod(lerp3(gR, gL, 0.0), tip, 0.03, 0.02, 12).color(BRASS).pbr(0.3, 0.85));
  nz.hard.push(H.cyl(0.035, 0.025, 0.06, 12).rot(90, 0, 0).at(...tip).color(BRASS).pbr(0.3, 0.85));
  torso.hard.push(H.tube([[0.1, 0.78, 0.42], [0.3, 0.7, 0.4], [0.25, 0.85, 0.5], [gL[0], gL[1], gL[2]]], 0.025, 24, 8).color(0x3a2a1a).pbr(0.6));
  const spray = N('spray', 'nozzle', tip, { rig: 'spray', detail: 1 });
  spray.hard.push(H.cone(0.16, 0.8, 16, true).rot(-90, 0, 0).at(tip[0], tip[1] - 0.04, tip[2] + 0.42).color(ale).glow(1.1).pbr(0.2)
    .shade((x, y, z) => (noise3(x * 12, y * 12, z * 12) > 0.55 ? rgb(0xf06a20) : null)));
  return { kind: 'cboss.slosh', attack: 'shoot', nodes: finish(N.nodes) };
}

// ---- CAPTAIN BARNACLE-BILE ----
// rig: body (the carriage), wheels[2], gun (the barrel, recoils), puff, torso (the captain), head, jaw, arms, forearms, claw
function barnacleBile(def, o = {}) {
  const wood = col(o.wood, 0x4a3a2a), barrel = col(o.barrel, 0x3a4a4a), skin = col(o.skin, 0x7a9a8a), coat = 0x2a3a5a, weed = 0x3a5a2a;
  const rnd = rng(hashStr((def.id || 'barnacle') + ':barnacle'));
  const sk = (q) => q.color(skin).bump(0.003, 24, 'noise').tint(0.3, 8).pbr(0.35, 0);
  const verd = (x, y, z) => { const n = noise3(x * 8, y * 8, z * 8); return n > 0.6 ? rgb(0x5a9a8a) : n < 0.3 ? rgb(0x2a2a22) : null; };
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  // the broken gun-carriage, split and slimed, two big wheels
  const body = N('carriage', 'root', [0, 0.2, 0], { rig: 'body', detail: 1 });
  for (const sx of [1, -1]) body.hard.push(H.extrude([[-0.45, 0], [0.4, 0], [0.4, 0.18], [0.1, 0.32], [-0.15, 0.32], [-0.45, 0.12]], 0.06, 0.008).rot(0, -90, 0).at(sx * 0.2, 0.08, 0).color(wood).pbr(0.85)
    .shade((x, y, z) => (y < 0.06 ? rgb(weed) : noise3(x * 20, y * 20, z * 20) > 0.62 ? rgb(0x2a2418) : null)));
  body.hard.push(H.box(0.42, 0.06, 0.6, 0.01).at(0, 0.12, -0.05).color(wood).pbr(0.85));
  for (let i = 0; i < 6; i++) body.hard.push(H.box(0.02, 0.1 + rnd() * 0.15, 0.03).rot(0, 0, (rnd() - 0.5) * 40).at((rnd() - 0.5) * 0.5, 0.05, -0.4 - rnd() * 0.2).color(wood).pbr(0.9).lod(1));    // broken planks
  for (let i = 0; i < 2; i++) {
    const sx = i ? -1 : 1, w = N(`wheel${i}`, 'carriage', [sx * 0.29, 0.2, 0.18], { rig: 'wheels', detail: 1 });
    w.hard.push(H.torus(0.17, 0.03, 24, 8).rot(0, 90, 0).at(sx * 0.29, 0.2, 0.18).color(wood).pbr(0.85).shade(verd));
    for (let k = 0; k < 8; k++) w.hard.push(rod([sx * 0.29, 0.2, 0.18], [sx * 0.29, 0.2 + Math.cos(k * 0.785) * 0.16, 0.18 + Math.sin(k * 0.785) * 0.16], 0.012, 0.012, 5).color(wood).pbr(0.85).lod(1));
    w.hard.push(H.cyl(0.04, 0.04, 0.08, 10).rot(0, 0, 90).at(sx * 0.29, 0.2, 0.18).color(IRON).pbr(0.5, 0.6));
  }
  // the barrel: an old bronze ship's gun, green with verdigris, encrusted with barnacles and weed
  const gun = N('gun', 'carriage', [0, 0.46, 0.0], { rig: 'gun', detail: 1 });
  {
    const prof = [[0.001, -0.3], [0.1, -0.32], [0.16, -0.28], [0.17, -0.2], [0.15, 0.1], [0.13, 0.5], [0.12, 0.6], [0.15, 0.62], [0.15, 0.68], [0.09, 0.68], [0.09, 0.3], [0.001, 0.3]].map(([r, y]) => [r * 1.4, y]);
    gun.hard.push(orient(H.lathe(prof, 28), [0, 0.46, 0.0], [0, 0.2, 1]).color(0x8a6a3a).pbr(0.4, 0.8).shade(verd));
    for (const sx of [1, -1]) gun.hard.push(H.cyl(0.04, 0.04, 0.1, 10).rot(0, 0, 90).at(sx * 0.18, 0.45, 0.0).color(0x8a6a3a).pbr(0.4, 0.8));
    barnacles(gun, [0, 0.48, 0.12], [0.23, 0.23, 0.42], 26, rnd, 0.024, [-3.1, 3.1], [-0.6, 0.9]);
    for (let i = 0; i < 6; i++) { const a = rnd() * 6.28, z0 = rnd() * 0.5 - 0.1; gun.hard.push(H.sheet(0.03, 0.18, 1, 5, (u, v) => [Math.sin(v * 4) * 0.01, 0, 0]).at(Math.sin(a) * 0.16, 0.42 + Math.cos(a) * 0.1, z0 + 0.1).color(weed).pbr(0.5).lod(1)); }
  }
  const puff = N('puff', 'gun', [0, 0.6, 0.72], { rig: 'puff', detail: 1 });
  for (let i = 0; i < 5; i++) puff.hard.push(H.sphere(0.08 + rnd() * 0.06, 10).at((rnd() - 0.5) * 0.15, 0.6 + (rnd() - 0.5) * 0.1, 0.75 + rnd() * 0.15).color(i % 2 ? 0x8a8a80 : 0xb0b0a0).pbr(0.95));
  puff.hard.push(H.sphere(0.07, 10).at(0, 0.6, 0.72).color(0xf0a040).glow(1.6));
  // the captain: his drowned body grows out of the breech, a tattered navy coat with gold buttons, a tricorne, weed for hair
  const torso = N('torso', 'gun', [0, 0.5, -0.32], { rig: 'torso', detail: 0.8 });
  {
    const p = torso.prims;
    p.push(sk(S.ellipsoid(0.15, 0.12, 0.14).at(0, 0.56, -0.34)));
    p.push(sk(S.ellipsoid(0.19, 0.17, 0.15).at(0, 0.75, -0.32).blend(0.06)));
    p.push(...S.mirrorX([sk(S.ellipsoid(0.07, 0.07, 0.07).at(0.17, 0.85, -0.33).blend(0.04))]));
    p.push(S.ellipsoid(0.21, 0.2, 0.17).at(0, 0.74, -0.33).color(coat).paint(0.006, 0.008));
    p.push(S.ellipsoid(0.07, 0.16, 0.06).at(0, 0.72, -0.19).color(skin).paint(0.015));
    p.push(sk(S.capsule([0, 0.86, -0.3], [0, 0.92, -0.28], 0.05, 0.045).blend(0.03)));
    for (let i = 0; i < 4; i++) p.push(S.capsule([0, 0.55 + i * 0.06, -0.3 + i * 0.02], [0.08, 0.5 + i * 0.05, -0.2], 0.008).color(0x6a4a4a).paint(0.004, 0.006));   // where flesh fuses into bronze
  }
  for (const sx of [1, -1]) for (let k = 0; k < 3; k++) torso.hard.push(H.sphere(0.01, 6).at(sx * 0.08, 0.82 - k * 0.06, -0.19).color(GOLD).pbr(0.35, 0.85).lod(1));
  barnacles(torso, [0, 0.72, -0.33], [0.2, 0.18, 0.16], 10, rnd, 0.018, [1.5, 4.8], [-0.4, 0.8]);
  const { head } = daemonHead(N, 'torso', [0, 0.92, -0.28], [0, 1.0, -0.25], 0.085, { sk, skin, eyes: 1, eyeCol: 0xe0e040, maw: 0.8, teeth: 9, tongue: false, boils: 2, detail: 1.15, ears: true }, rnd);
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; head.hard.push(H.tube([[Math.sin(a) * 0.08, 0.98, -0.25 + Math.cos(a) * 0.07], [Math.sin(a) * 0.1, 0.9, -0.26 + Math.cos(a) * 0.09], [Math.sin(a) * 0.1, 0.82, -0.27 + Math.cos(a) * 0.08]], [0.008, 0.006, 0.002], 8, 4).color(weed).pbr(0.5).lod(1)); }
  head.hard.push(...tricorne([0, 1.06, -0.26], 0.16, rnd).map((h) => h.rot(-8, 0, 6).at(0, 0, 0)));
  // arms: a huge crab-claw for the left, the right a hook on an anchor-chain
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', X = sideX(sx);
    const Sp = X([0.18, 0.85, -0.33]), El = X([0.3, 0.68, -0.25]), Wr = X([0.26, 0.6, -0.08]);
    const { fo } = addArm(N, nm, 'torso', Sp, El, Wr, [0.055, 0.045, 0.036], (q) => q.color(coat).bump(0.002, 40, 'weave').pbr(0.85), { detail: 0.85, minRes: 24 });
    if (sx > 0) {
      const cl = N('claw', `fore${nm}`, Wr, { rig: 'claw', detail: 1, minRes: 30 });
      const cc = add3(Wr, [0.02, 0.02, 0.12]);
      cl.prims.push(S.ellipsoid(0.08, 0.07, 0.12).at(...cc).color(0xa84a2a).bump(0.004, 30, 'noise').pbr(0.35));
      cl.prims.push(S.capsule(add3(cc, [0.02, 0.03, 0.08]), add3(cc, [0.0, 0.05, 0.24]), 0.045, 0.012).color(0xa84a2a).pbr(0.35).blend(0.02));
      cl.prims.push(S.capsule(add3(cc, [0.0, -0.04, 0.08]), add3(cc, [0.02, -0.01, 0.2]), 0.035, 0.01).color(0xa84a2a).pbr(0.35).blend(0.02));
      barnacles(cl, cc, [0.08, 0.07, 0.12], 6, rnd, 0.012);
    } else {
      fo.hard.push(...chain(Wr, add3(Wr, [0, -0.15, 0.08]), 0.012, IRON));
      fo.hard.push(H.torus(0.06, 0.012, 16, 6, Math.PI * 1.3).rot(0, 90, 200).at(...add3(Wr, [0, -0.2, 0.12])).color(IRON).pbr(0.5, 0.6));
      fo.hard.push(spike(add3(Wr, [0, -0.24, 0.07]), [0, 0.5, 1], 0.05, 0.012, IRON, [0, 1, 0], 0.2));
    }
  }
  flyCloud(N, 'torso', [0, 0.8, -0.2], 0.3, 6, rnd, 0.009, 0.3);
  return { kind: 'cboss.barnacle', attack: 'shoot', nodes: finish(N.nodes) };
}

// =====================================================================================
//  DENIZENS: the rot-hound, the bog-beast, the gut-burster and the stitched patient, the bog-crab, the maw-fish, the swamp leviathan,
//  the ventriloquist's dummy, the cauldron-bearer
// =====================================================================================
/**
 * A four-legged beast. Q: { skin, sk, BC, BR (the barrel), chest [c, r], haunch [c, r], legX, hipY, legF / legB (z of the shoulders / hips),
 * legR [hip, knee, ankle], foot, head: { at, c, R, snout, ears, eyes, eyeCol }, tail: [pts], tailR }. Body pivots at the hips' line.
 * rig: torso, head, jaw, legs[4] FL FR BL BR, shins[4], tail
 */
function beast4(N, Q, rnd) {
  const sk = Q.sk;
  const torso = N('torso', 'root', [0, Q.hipY, 0], { rig: 'torso', detail: Q.detail ?? 0.75 });
  const p = torso.prims;
  p.push(sk(S.ellipsoid(...Q.BR).at(...Q.BC)));
  p.push(sk(S.ellipsoid(...Q.chest[1]).at(...Q.chest[0]).blend(0.06)));
  p.push(sk(S.ellipsoid(...Q.haunch[1]).at(...Q.haunch[0]).blend(0.06)));
  mottle(torso, Q.BC, Q.BR, 8, rnd, Q.BR[0] * 0.3);
  pox(torso, Q.BC, Q.BR, 6, rnd, Q.BR[0] * 0.08, [-3, 3], [-0.3, 0.7]);
  const legPts = (z, front) => [[Q.legX, Q.hipY, z], [Q.legX + 0.01, Q.hipY * (front ? 0.55 : 0.6), z + (front ? -0.02 : -0.06)], [Q.legX, Q.hipY * 0.16, z + (front ? 0.0 : -0.03)], [Q.legX, 0, z + 0.03]];
  for (const [nm, sx, front] of [['FL', 1, true], ['FR', -1, true], ['BL', 1, false], ['BR', -1, false]]) addLeg(N, nm, 'torso', sx, legPts(front ? Q.legF : Q.legB, front), Q.legR, sk, { detail: Q.legDetail ?? 0.8, minRes: 24, muscle: 1.25, foot: Q.foot });
  const H0 = Q.head;
  const head = N('head', 'torso', H0.at, { rig: 'head', detail: Q.headDetail ?? 1, minRes: 30 });
  const c = H0.c, R = H0.R, hp = head.prims;
  hp.push(sk(S.ellipsoid(R, R * 0.9, R * 1.05).at(...c)));
  pox(head, c, [R, R * 0.9, R], 2, rnd, R * 0.09, [-2, 2], [0, 0.7]);
  hp.push(sk(S.capsule(add3(c, [0, -R * 0.15, R * 0.5]), add3(c, [0, -R * 0.3, R * (1 + H0.snout)]), R * 0.6, R * 0.42).blend(R * 0.25)));
  hp.push(S.sphere(R * 0.2).at(...add3(c, [0, -R * 0.15, R * (1.4 + H0.snout)])).color(0x1a1010).pbr(0.3).blend(R * 0.1));
  const ne = H0.eyes ?? 2;
  for (let i = 0; i < ne; i++) { const ex = ne === 1 ? 0 : (i ? -1 : 1) * R * 0.45; const ep = add3(c, [ex, R * 0.25, R * 0.75]); hp.push(S.sphere(R * 0.22).at(...ep).color(0x1a0a06).cut(R * 0.06)); head.hard.push(eyeball(R * (H0.eyeR ?? 0.18), { iris: H0.eyeCol ?? 0xe0c040, pupilR: H0.pupil ?? 0.3 }, 10).at(ep[0], ep[1], ep[2] - R * 0.04)); }
  if (H0.ears) for (const sx of [1, -1]) hp.push(sk(S.ellipsoid(R * 0.18, R * 0.45, R * 0.12).rot(H0.ears === 'flop' ? 60 : -15, 0, sx * (H0.ears === 'flop' ? -70 : -25)).at(...add3(c, [sx * R * 0.6, R * 0.7, -R * 0.2])).blend(R * 0.1)));
  const jaw = N('jaw', 'head', add3(c, [0, -R * 0.35, R * 0.2]), { rig: 'jaw', detail: Q.headDetail ?? 1, minRes: 30 });
  jaw.prims.push(sk(S.capsule(add3(c, [0, -R * 0.45, R * 0.3]), add3(c, [0, -R * 0.6, R * (0.85 + H0.snout)]), R * 0.4, R * 0.28)));
  if (H0.teeth !== false) for (let i = 0; i < 8; i++) { const sx = i % 2 ? -1 : 1, zz = R * (0.6 + Math.floor(i / 2) * 0.22 + H0.snout * 0.6); head.hard.push(spike(add3(c, [sx * R * 0.3, -R * 0.42, zz]), [0, -1, 0.1], R * 0.18, R * 0.05, 0xe0d4a8, [0, 0, 1], 0.2).lod(1)); jaw.hard.push(spike(add3(c, [sx * R * 0.25, -R * 0.48, zz]), [0, 1, 0.1], R * 0.14, R * 0.045, 0xd8cca0, [0, 0, 1], 0.2).lod(1)); }
  if (Q.tail) { const tl = N('tail', 'torso', Q.tail[0], { rig: 'tail', detail: 1 }); tl.prims.push(...S.limb(Q.tail, Q.tailR).map((q) => sk(q).blend(0.02))); }
  return { torso, head, jaw };
}

// ---- ROT-HOUND ----
function rotHound(def, o = {}) {
  const fur = col(o.fur, 0x6a7a3a), soreC = col(o.sores, 0xa86a72);
  const rnd = rng(hashStr((def.id || 'hound') + ':hound'));
  const sk = (q) => q.color(tone(fur, 0, 0, 0.08)).bump(0.004, 26, 'fur').tint(0.3, 8).pbr(0.85, 0);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const { torso, head, jaw } = beast4(N, { sk, BC: [0, 0.46, -0.02], BR: [0.13, 0.13, 0.34], chest: [[0, 0.5, 0.2], [0.15, 0.17, 0.17]], haunch: [[0, 0.47, -0.26], [0.13, 0.13, 0.14]],
    legX: 0.1, hipY: 0.42, legF: 0.22, legB: -0.28, legR: [0.06, 0.038, 0.026], foot: { kind: 'claw', len: 0.08, w: 0.03, toes: 4, clawLen: 0.022, spread: 0.3 },
    head: { at: [0, 0.58, 0.32], c: [0, 0.62, 0.42], R: 0.1, snout: 0.9, ears: 'up', eyeCol: 0xe0c030 },
    tail: [[0, 0.5, -0.38], [0, 0.48, -0.5], [0, 0.42, -0.6], [0, 0.36, -0.66]], tailR: [0.04, 0.03, 0.02, 0.01] }, rnd);
  // the mange: ribs showing through bald patches, weeping sores, a ruff of matted fur, a spiked collar
  for (let i = 0; i < 5; i++) torso.prims.push(S.torus(0.13, 0.008).rot(0, 0, 90).scale(1).at(0, 0.45, 0.08 - i * 0.06).color(tone(fur, 0, -0.1, 0.12)).paint(0.006, 0.004));
  for (let i = 0; i < 8; i++) { const sp = onEll([0, 0.46, -0.02], [0.13, 0.13, 0.34], rnd() * 6.28, rnd() * 1.2 - 0.3); torso.prims.push(S.sphere(0.03 + rnd() * 0.02).at(...sp.p).color(soreC).paint(0.012)); if (i % 2) boil(torso, sp.p, sp.n, 0.012); }
  torso.prims.push(S.ellipsoid(0.17, 0.17, 0.08).at(0, 0.56, 0.3).color(tone(fur, 0, 0, -0.1)).bump(0.01, 30, 'fur').pbr(0.95).blend(0.03));
  torso.hard.push(H.torus(0.12, 0.018, 20, 6).rot(80, 0, 0).at(0, 0.6, 0.33).color(0x3a2616).pbr(0.6));
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; torso.hard.push(spike([Math.sin(a) * 0.13, 0.6 + Math.cos(a) * 0.13, 0.33 + Math.cos(a) * 0.02], [Math.sin(a), Math.cos(a), 0], 0.04, 0.01, 0x8a8478, [0, 0, 1], 0).pbr(0.4, 0.8).lod(1)); }
  jaw.prims.push(S.capsule([0.02, 0.5, 0.5], [0.04, 0.42, 0.56], 0.02, 0.014).color(0xc85a62).pbr(0.2).blend(0.01));
  jaw.hard.push(...drip([0.04, 0.42, 0.56], 0.06, 0xc8d090, 0.004));
  head.hard.push(spike([0.06, 0.7, 0.4], [0.3, 1, -0.3], 0.06, 0.015, HORN[1], [0, 0, -1], 0.3));
  head.hard.push(spike([-0.06, 0.7, 0.4], [-0.3, 1, -0.3], 0.06, 0.015, HORN[1], [0, 0, -1], 0.3));
  return { kind: 'cden.hound', attack: 'bite', nodes: finish(N.nodes) };
}

// ---- THE BOG-BEAST (groomable) ----
function bogBeast(def, o = {}) {
  const skin = col(o.skin, 0xb4bc5c), spots = col(o.spots, 0x5a3a3a), slime = 0xc8e070, bow = 0xd04a8a;
  const rnd = rng(hashStr((def.id || 'bog') + ':bog'));
  const sk = (q) => q.color(skin).bump(0.003, 16, 'noise').tint(0.2, 5).pbr(0.3, 0);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const { torso, head, jaw } = beast4(N, { sk, detail: 0.55, legDetail: 0.6, headDetail: 0.75, BC: [0, 0.4, -0.02], BR: [0.22, 0.2, 0.32], chest: [[0, 0.44, 0.16], [0.22, 0.22, 0.2]], haunch: [[0, 0.4, -0.22], [0.2, 0.18, 0.18]],
    legX: 0.14, hipY: 0.34, legF: 0.2, legB: -0.24, legR: [0.08, 0.06, 0.05], foot: { kind: 'claw', len: 0.09, w: 0.045, toes: 4, clawLen: 0.012, spread: 0.32 },
    head: { at: [0, 0.56, 0.3], c: [0, 0.6, 0.38], R: 0.16, snout: 0.35, ears: 'flop', eyeCol: 0x3a2a1a, eyeR: 0.26, pupil: 0.45, teeth: false },
    tail: [[0, 0.48, -0.42], [0, 0.6, -0.5], [0, 0.7, -0.48]], tailR: [0.05, 0.04, 0.03] }, rnd);
  for (let i = 0; i < 14; i++) { const sp = onEll([0, 0.4, -0.02], [0.22, 0.2, 0.32], rnd() * 6.28, rnd() * 1.3 - 0.2); torso.prims.push(S.sphere(0.03 + rnd() * 0.04).at(...sp.p).color(spots).paint(0.012)); }
  for (let i = 0; i < 6; i++) { const sp = onEll([0, 0.4, -0.02], [0.22, 0.2, 0.32], rnd() * 6.28, -0.4 - rnd() * 0.3); torso.hard.push(...drip(sp.p, 0.05 + rnd() * 0.06, slime, 0.008)); }
  // a groomed tuft on top tied with a pink bow, a lolling tongue, a happy grin
  head.prims.push(S.ellipsoid(0.07, 0.09, 0.07).at(0, 0.8, 0.36).color(tone(skin, 0, 0, 0.12)).bump(0.008, 30, 'fur').pbr(0.9).blend(0.03));
  head.hard.push(H.sphere(0.035, 10).scale(1.6, 0.8, 0.6).at(0.05, 0.86, 0.36).color(bow).pbr(0.5).rot(0, 0, 0));
  head.hard.push(H.sphere(0.035, 10).scale(1.6, 0.8, 0.6).at(-0.05, 0.86, 0.36).color(bow).pbr(0.5));
  head.hard.push(H.sphere(0.02, 8).at(0, 0.86, 0.37).color(tone(bow, 0, 0, -0.1)).pbr(0.5));
  head.prims.push(S.ellipsoid(0.12, 0.03, 0.06).at(0, 0.53, 0.56).color(0x5a2020).cut(0.01));
  jaw.prims.push(S.capsule([0, 0.5, 0.5], [0.03, 0.38, 0.64], 0.045, 0.035).color(0xd86a7a).pbr(0.2).blend(0.01));
  jaw.hard.push(...drip([0.03, 0.36, 0.65], 0.08, slime, 0.006));
  return { kind: 'cden.bogbeast', attack: 'bite', nodes: finish(N.nodes) };
}

// ---- GUT-BURSTER SPAWN and the STITCHED PATIENT ----
// rig: torso, belly (swells, bursts), head, jaw, legs, shins, arms, forearms
function gutBurster(def, o = {}, patient = false) {
  const skin = col(o.skin, patient ? 0x9aa070 : 0xa8a85a), bellyC = col(o.belly, 0xc8b870), smock = 0xc8c8b0;
  const rnd = rng(hashStr((def.id || 'burster') + (patient ? ':patient' : ':burster')));
  const sk = (q) => q.color(skin).bump(0.003, 24, 'noise').tint(0.3, 9).pbr(0.4, 0);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const B = patient
    ? { skin, hip: 0.46, hipX: 0.08, knee: 0.25, ankle: 0.06, legR: [0.055, 0.04, 0.03], BC: [0, 0.62, 0.04], BR: [0.14, 0.14, 0.13], CC: [0, 0.8, -0.02], CR: [0.15, 0.12, 0.1], shX: 0.16, shY: 0.86, shR: 0.06, neck: [0.88, 0.95, 0.04], neckR: 0.045, pox: 4 }
    : { skin, hip: 0.3, hipX: 0.1, knee: 0.17, ankle: 0.05, legR: [0.065, 0.05, 0.04], BC: [0, 0.4, 0.03], BR: [0.12, 0.12, 0.12], CC: [0, 0.6, -0.02], CR: [0.16, 0.12, 0.12], shX: 0.17, shY: 0.65, shR: 0.07, neck: [0.66, 0.7, 0.04], neckR: 0.06, pox: 3 };
  const { torso } = daemonFrame(N, { ...B, torsoDetail: 0.65, legDetail: 0.75, foot: { kind: 'claw', len: 0.08, w: 0.035, toes: 3, clawLen: 0.02 } }, sk, rnd);
  if (patient) {
    // a stained hospital smock tied at the back, stitched seams all over, a bandaged head
    torso.prims.push(S.ellipsoid(0.18, 0.28, 0.16).at(0, 0.68, 0.01).color(smock).paint(0.006, 0.008));
    torso.hard.push(H.lathe([[0.15, 0.6], [0.18, 0.5], [0.2, 0.38], [0.205, 0.36]], 20).color(smock).pbr(0.9).shade((x, y, z) => (noise3(x * 10, y * 10, z * 10) > 0.62 ? rgb(0x8a6a3a) : null)));
    for (let i = 0; i < 6; i++) { const sp = onEll([0, 0.7, 0.0], [0.17, 0.2, 0.15], rnd() * 6.28, rnd() - 0.5); const q = add3(sp.p, [0.05, -0.03, 0]); torso.prims.push(S.capsule(sp.p, q, 0.004).color(0x3a1a14).paint(0.002, -0.001)); for (let k = 0; k < 4; k++) torso.hard.push(rod(add3(lerp3(sp.p, q, k / 3), [0, 0.01, 0]), add3(lerp3(sp.p, q, k / 3), [0, -0.01, 0.003]), 0.002, 0.002, 3).color(0x1a1010).lod(0)); }
  } else {
    // the vast belly is its own node: it swells and bursts
    const bel = N('belly', 'torso', [0, 0.42, 0.1], { rig: 'belly', detail: 0.6 });
    bel.prims.push(sk(S.ellipsoid(0.22, 0.2, 0.22).at(0, 0.42, 0.1)));
    bel.prims.push(S.ellipsoid(0.18, 0.16, 0.12).at(0, 0.42, 0.22).color(bellyC).paint(0.03));
    for (let i = 0; i < 6; i++) bel.prims.push(S.capsule(onEll([0, 0.42, 0.1], [0.22, 0.2, 0.22], (rnd() - 0.5) * 2, rnd() - 0.5).p, onEll([0, 0.42, 0.1], [0.22, 0.2, 0.22], (rnd() - 0.5) * 2, rnd() - 0.5).p, 0.004).color(0x6a3a5a).paint(0.003));
    bel.prims.push(S.ellipsoid(0.08, 0.05, 0.05).rot(0, 0, -20).at(0.04, 0.38, 0.31).color(0x5a1a16).cut(0.012));
    for (let i = 0; i < 3; i++) bel.prims.push(S.sphere(0.028).at(0.0 + i * 0.03, 0.38, 0.3).color(GUT).pbr(0.16).blend(0.008));
    pox(bel, [0, 0.42, 0.1], [0.22, 0.2, 0.22], 5, rnd, 0.014, [-1.8, 1.8], [-0.5, 0.6]);
    bel.hard.push(...gut([[0.04, 0.36, 0.31], [0.06, 0.3, 0.34], [0.02, 0.24, 0.33]], 0.018, GUT));
  }
  const top = patient ? [0, 0.97, 0.06] : [0, 0.74, 0.07];
  const { head } = daemonHead(N, 'torso', patient ? [0, 0.93, 0.04] : [0, 0.69, 0.05], top, patient ? 0.075 : 0.07, { sk, skin, eyes: patient ? 2 : 1, eyeCol: 0xd8d040, maw: 0.7, teeth: 9, tongue: !patient, boils: 2, detail: 1.25 }, rnd);
  if (patient) for (let i = 0; i < 3; i++) head.prims.push(S.torus(0.077, 0.012).rot(-10 + i * 25, 0, i * 15 - 15).at(top[0], top[1] + 0.03, top[2] - 0.01).color(0xd8d0b8).pbr(0.9).blend(0.006));
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', X = sideX(sx);
    const Sp = X([B.shX, B.shY, 0.0]), El = X([B.shX + 0.06, B.shY - 0.17, 0.04]), Wr = X([B.shX + 0.04, B.shY - 0.32, 0.12]);
    const { fo } = addArm(N, nm, 'torso', Sp, El, Wr, [0.045, 0.037, 0.03], sk, { detail: 0.9, minRes: 26 });
    hand(fo, Wr, add3(Wr, [0, -0.03, 0.03]), 0.032, sk, { open: true, curl: 0.4, long: 1.4, nail: CLAWC });
  }
  return { kind: 'cden.burster', attack: 'claw', nodes: finish(N.nodes) };
}
const rotPatient = (def, o) => gutBurster(def, o, true);

// ---- BOG-CRAB ----
// rig: body, legs[6], claws[2] (each a pincer node), jaw (the upper pincer of the great claw), eyes
function bogCrab(def, o = {}) {
  const shell = col(o.shell, 0x5a6a4a), clawC = col(o.claw, 0xa86a3a), under = 0xc8b088;
  const rnd = rng(hashStr((def.id || 'crab') + ':crab'));
  const sh = (q) => q.color(shell).bump(0.004, 18, 'rock').tint(0.25, 6).pbr(0.4, 0);
  const cs = (q) => q.color(clawC).bump(0.002, 30, 'noise').tint(0.2, 8).pbr(0.35, 0);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const body = N('carapace', 'root', [0, 0.26, 0], { rig: 'body', detail: 0.75 });
  {
    const p = body.prims;
    p.push(sh(S.ellipsoid(0.32, 0.13, 0.26).at(0, 0.3, 0)));
    p.push(sh(S.ellipsoid(0.22, 0.06, 0.18).at(0, 0.4, -0.02).blend(0.06)));
    for (const sx of [1, -1]) for (let i = 0; i < 4; i++) p.push(sh(S.cone(0.025, 0.002, 0.06, 0.004).rot(0, 0, sx * -80).at(sx * (0.3 - i * 0.02), 0.32, 0.12 - i * 0.09).blend(0.01)));
    p.push(S.ellipsoid(0.26, 0.06, 0.2).at(0, 0.21, 0).color(under).paint(0.02));
    p.push(S.ellipsoid(0.15, 0.04, 0.06).at(0, 0.27, 0.25).color(0x3a1a14).cut(0.015));
  }
  barnacles(body, [0, 0.3, 0], [0.32, 0.13, 0.26], 12, rnd, 0.018, [-3.1, 3.1], [0.2, 0.9]);
  pox(body, [0, 0.3, 0], [0.32, 0.13, 0.26], 7, rnd, 0.018, [-3, 3], [0.1, 0.8]);
  for (let i = 0; i < 4; i++) body.hard.push(H.sheet(0.025, 0.14, 1, 4, (u, v) => [Math.sin(v * 4 + i) * 0.01, 0, 0]).at((rnd() - 0.5) * 0.3, 0.32, -0.18 - rnd() * 0.05).rot(20, 0, 0).color(0x3a5a2a).pbr(0.5).lod(1));
  for (const sx of [1, -1]) {
    body.prims.push(sh(S.capsule([sx * 0.07, 0.36, 0.2], [sx * 0.09, 0.46, 0.24], 0.015, 0.012).blend(0.01)));
    body.hard.push(eyeball(0.022, { iris: 0x1a1a10, white: 0xb8b070, pupilR: 0.5 }, 8).at(sx * 0.09, 0.47, 0.25));
  }
  // six walking legs, three a side, splayed and jointed
  for (let i = 0; i < 6; i++) {
    const sx = i % 2 ? -1 : 1, k = Math.floor(i / 2), z = 0.1 - k * 0.12;
    const hip = [sx * 0.26, 0.26, z], knee = [sx * 0.44, 0.36, z + (k - 1) * 0.05], foot = [sx * 0.56, 0.0, z + (k - 1) * 0.12];
    const lg = N(`leg${i}`, 'carapace', hip, { rig: 'legs', detail: 0.7, minRes: 22 });
    lg.prims.push(cs(S.capsule(hip, knee, 0.03, 0.024)), cs(S.sphere(0.027).at(...knee).blend(0.01)), cs(S.capsule(knee, foot, 0.024, 0.008).blend(0.01)));
  }
  // claws: a great crusher on the right, a slender cutter on the left
  for (const sx of [1, -1]) {
    const big = sx < 0, s = big ? 1.5 : 0.9, sh0 = [sx * 0.24, 0.28, 0.18], el = [sx * 0.34, 0.33, 0.32], c = [sx * 0.24, 0.32, 0.44];
    const arm = N(`claw${sx > 0 ? 'L' : 'R'}`, 'carapace', sh0, { rig: 'claws', detail: 1, minRes: 26 });
    arm.prims.push(cs(S.capsule(sh0, el, 0.035, 0.03)), cs(S.capsule(el, c, 0.03 * s, 0.04 * s).blend(0.02)));
    arm.prims.push(cs(S.ellipsoid(0.06 * s, 0.05 * s, 0.08 * s).at(...c).blend(0.02)));
    arm.prims.push(cs(S.capsule(add3(c, [0, -0.02 * s, 0.05 * s]), add3(c, [-sx * 0.01, -0.03 * s, 0.15 * s]), 0.025 * s, 0.006).blend(0.01)));
    const pin = N(big ? 'jaw' : `pincer${sx}`, `claw${sx > 0 ? 'L' : 'R'}`, add3(c, [0, 0.02 * s, 0.04 * s]), { rig: big ? 'jaw' : 'pincers', detail: 1, minRes: 26 });
    pin.prims.push(cs(S.capsule(add3(c, [0, 0.025 * s, 0.04 * s]), add3(c, [-sx * 0.01, 0.03 * s, 0.15 * s]), 0.022 * s, 0.005)));
    for (let k = 0; k < 3; k++) pin.hard.push(spike(add3(c, [0, 0.01 * s, (0.07 + k * 0.025) * s]), [0, -1, 0.2], 0.012 * s, 0.004 * s, 0xe8d8b0, [0, 0, 1], 0).lod(1));
    barnacles(arm, c, [0.06 * s, 0.05 * s, 0.08 * s], 3, rnd, 0.01);
  }
  return { kind: 'cden.crab', attack: 'claw', nodes: finish(N.nodes) };
}

// ---- ABYSSAL MAW-FISH ----
// rig: torso (the body), jaw, legs[2] (the pectoral fins it waddles on), tail, lure
function mawFish(def, o = {}) {
  const skin = col(o.skin, 0x2a4a4a), belly = col(o.belly, 0x8a9a8a), lure = col(o.lure, 0xb8e04a);
  const rnd = rng(hashStr((def.id || 'maw') + ':maw'));
  const sk = (q) => q.color(skin).bump(0.003, 20, 'scales').tint(0.25, 6).pbr(0.25, 0);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const torso = N('torso', 'root', [0, 0.35, 0], { rig: 'torso', detail: 0.62 });
  {
    const p = torso.prims;
    p.push(sk(S.ellipsoid(0.3, 0.28, 0.34).at(0, 0.38, 0.0)));
    p.push(sk(S.ellipsoid(0.2, 0.18, 0.2).at(0, 0.36, -0.3).blend(0.08)));
    p.push(S.ellipsoid(0.26, 0.16, 0.3).at(0, 0.24, 0.05).color(belly).paint(0.04));
    p.push(S.ellipsoid(0.26, 0.12, 0.2).at(0, 0.36, 0.3).color(0x0a0204).cut(0.03));                 // the gape
    for (const sx of [1, -1]) {
      p.push(sk(S.sphere(0.05).at(sx * 0.16, 0.55, 0.2).blend(0.03)));
      torso.hard.push(eyeball(0.035, { iris: 0xd8e0e0, white: 0xc0c8c0, pupilR: 0.15 }, 10).at(sx * 0.17, 0.56, 0.23));
    }
    for (let i = 0; i < 6; i++) p.push(sk(S.cone(0.03, 0.002, 0.07, 0.003).rot(-20, 0, 0).at(0, 0.66 - i * 0.02, 0.0 - i * 0.07).blend(0.01)));
    for (let i = 0; i < 10; i++) { const sp = onEll([0, 0.38, 0], [0.3, 0.28, 0.34], rnd() * 6.28, rnd() - 0.2); p.push(S.sphere(0.02).at(...sp.p).color(0x8ac0b0).glow(0.6).paint(0.006)); }
    pox(torso, [0, 0.38, 0], [0.3, 0.28, 0.34], 10, rnd, 0.02, [-2.8, 2.8], [-0.4, 0.8]);
    mottle(torso, [0, 0.38, 0], [0.3, 0.28, 0.34], 6, rnd, 0.08, [0x6a3a4a, 0x4a6a3a]);
  }
  // needle teeth all round the upper gape
  for (let i = 0; i < 14; i++) { const a = (i / 13 - 0.5) * 2.6; torso.hard.push(spike([Math.sin(a) * 0.24, 0.42, 0.3 + Math.cos(a) * 0.05 - 0.04], [0, -1, 0.3], 0.07 + (i % 3) * 0.02, 0.008, 0xe8e0c8, [0, 0, 1], 0.2).lod(1)); }
  const jaw = N('jaw', 'torso', [0, 0.32, 0.1], { rig: 'jaw', detail: 0.9 });
  jaw.prims.push(sk(S.ellipsoid(0.28, 0.08, 0.24).at(0, 0.2, 0.22)));
  for (let i = 0; i < 12; i++) { const a = (i / 11 - 0.5) * 2.4; jaw.hard.push(spike([Math.sin(a) * 0.24, 0.24, 0.32 + Math.cos(a) * 0.08 - 0.06], [0, 1, 0.4], 0.09 + (i % 2) * 0.03, 0.009, 0xe8e0c8, [0, 0, 1], 0.2).lod(1)); }
  // the lure on its stalk
  const lu = N('lure', 'torso', [0, 0.64, 0.05], { rig: 'lure', detail: 1 });
  lu.hard.push(H.tube([[0, 0.64, 0.05], [0, 0.82, 0.12], [0, 0.88, 0.3], [0, 0.82, 0.42]], [0.014, 0.01, 0.007, 0.005], 16, 6).color(skin).pbr(0.3));
  lu.hard.push(H.sphere(0.04, 12).at(0, 0.78, 0.44).color(lure).glow(2.0).pbr(0.2));
  // stubby fins it waddles on, and a tail fin
  for (const sx of [1, -1]) {
    const f = N(`fin${sx}`, 'torso', [sx * 0.24, 0.26, 0.05], { rig: 'legs', detail: 1, minRes: 24 });
    f.prims.push(sk(S.capsule([sx * 0.24, 0.26, 0.05], [sx * 0.36, 0.04, 0.12], 0.045, 0.03)));
    f.prims.push(sk(S.ellipsoid(0.08, 0.02, 0.07).at(sx * 0.38, 0.02, 0.14).blend(0.02)));
  }
  const tail = N('tail', 'torso', [0, 0.36, -0.44], { rig: 'tail', detail: 1 });
  tail.hard.push(H.sheet(0.26, 0.3, 4, 4, (u, v) => [0, 0, -Math.abs(u - 0.5) * 0.06]).rot(0, 90, 0).at(0, 0.36, -0.58).color(tone(skin, 0, 0, 0.08)).pbr(0.3));
  return { kind: 'cden.fish', attack: 'bite', nodes: finish(N.nodes) };
}

// ---- SWAMP LEVIATHAN ----
// rig: head, jaw, tail[6] (the body's coils, head to tip), legs[2] (stubby forelimbs), torso (the first coil)
function swampLeviathan(def, o = {}) {
  const skin = col(o.skin, 0x4a5a3a), belly = col(o.belly, 0x9a9a6a), frill = 0x8a3a3a;
  const rnd = rng(hashStr((def.id || 'levi') + ':levi'));
  const sk = (q) => q.color(skin).bump(0.005, 14, 'scales').tint(0.25, 4).pbr(0.35, 0);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  // the body lies in a long S behind the raised head and neck
  const pts = [[0, 0.55, 0.3], [0.0, 0.42, -0.1], [0.15, 0.3, -0.5], [0.05, 0.24, -0.9], [-0.15, 0.2, -1.25], [-0.1, 0.16, -1.6], [0.08, 0.12, -1.9], [0.15, 0.08, -2.15]];
  const radii = [0.22, 0.26, 0.27, 0.25, 0.21, 0.16, 0.11, 0.05];
  const torso = N('torso', 'root', pts[0], { rig: 'torso', detail: 0.33 });
  torso.prims.push(sk(S.capsule(pts[0], pts[1], radii[0], radii[1])), sk(S.sphere(radii[0] * 1.05).at(...pts[0]).blend(0.05)));
  torso.prims.push(S.ellipsoid(radii[0] * 0.8, radii[0] * 0.5, 0.3).at(0, 0.38, 0.15).color(belly).paint(0.04));
  let par = 'torso';
  for (let i = 1; i < pts.length - 1; i++) {
    const seg = N(`coil${i}`, par, pts[i], { rig: 'tail', detail: 0.28 });
    seg.prims.push(sk(S.capsule(pts[i], pts[i + 1], radii[i], radii[i + 1])), sk(S.sphere(radii[i] * 1.03).at(...pts[i]).blend(0.04)));
    seg.prims.push(S.capsule(add3(pts[i], [0, -radii[i] * 0.7, 0]), add3(pts[i + 1], [0, -radii[i + 1] * 0.7, 0]), radii[i] * 0.6, radii[i + 1] * 0.6).color(belly).paint(0.02));
    // a ridge of fin-spines down the back
    for (let k = 0; k < 3; k++) { const q = lerp3(pts[i], pts[i + 1], k / 3); seg.prims.push(S.cone(radii[i] * 0.25, 0.002, radii[i] * 0.55, 0.004).rot(-30, 0, 0).at(q[0], q[1] + radii[i] * 0.95, q[2]).color(frill).pbr(0.5).blend(0.02)); }
    pox(seg, lerp3(pts[i], pts[i + 1], 0.5), [radii[i], radii[i], 0.2], 2, rnd, 0.02, [-2, 2], [0, 0.7]);
    par = `coil${i}`;
  }
  // stubby clawed forelimbs
  for (const sx of [1, -1]) {
    const sh = [sx * 0.2, 0.42, 0.05], el = [sx * 0.36, 0.2, 0.15], ft = [sx * 0.38, 0.0, 0.28];
    const lg = N(`fore${sx}`, 'torso', sh, { rig: 'legs', detail: 0.6, minRes: 22 });
    lg.prims.push(sk(S.capsule(sh, el, 0.09, 0.06)), sk(S.capsule(el, ft, 0.06, 0.05).blend(0.02)), sk(S.ellipsoid(0.08, 0.04, 0.1).at(ft[0], 0.03, ft[2] + 0.03).blend(0.02)));
    for (let k = 0; k < 3; k++) lg.hard.push(spike([ft[0] + (k - 1) * 0.04, 0.03, ft[2] + 0.1], [(k - 1) * 0.3, -0.3, 1], 0.06, 0.016, CLAWC, [0, -1, 0], 0.3));
  }
  // the head: long and crocodilian, a frill of skin flaps, a jaw full of teeth, eyes up on top
  const head = N('head', 'torso', [0, 0.72, 0.42], { rig: 'head', detail: 0.6, minRes: 26 });
  {
    const p = head.prims;
    p.push(sk(S.ellipsoid(0.2, 0.16, 0.22).at(0, 0.78, 0.5)));
    p.push(sk(S.capsule([0, 0.78, 0.6], [0, 0.72, 1.0], 0.15, 0.1).blend(0.05)));
    for (const sx of [1, -1]) {
      p.push(sk(S.sphere(0.05).at(sx * 0.1, 0.9, 0.62).blend(0.03)));
      head.hard.push(eyeball(0.035, { iris: 0xd0a020, pupilR: 0.12 }, 10).at(sx * 0.11, 0.91, 0.65));
      for (let k = 0; k < 4; k++) head.hard.push(H.sheet(0.12, 0.16, 2, 3, (u, v) => [0, 0, Math.sin(u * Math.PI) * 0.02]).rot(0, sx * 70, sx * (k - 1.5) * 20).at(sx * 0.2, 0.8 + (k - 1.5) * 0.05, 0.4).color(frill).pbr(0.5).lod(1));
    }
    for (let i = 0; i < 14; i++) { const sx = i % 2 ? -1 : 1, z = 0.62 + Math.floor(i / 2) * 0.055; head.hard.push(spike([sx * (0.12 - Math.floor(i / 2) * 0.008), 0.68, z], [0, -1, 0.1], 0.06, 0.014, 0xe0d4a8, [0, 0, 1], 0.2).lod(1)); }
    pox(head, [0, 0.78, 0.5], [0.2, 0.16, 0.22], 3, rnd, 0.018, [-2, 2], [0, 0.7]);
  }
  const jaw = N('jaw', 'head', [0, 0.7, 0.52], { rig: 'jaw', detail: 0.6, minRes: 26 });
  jaw.prims.push(sk(S.capsule([0, 0.66, 0.55], [0, 0.62, 0.95], 0.12, 0.08)));
  jaw.prims.push(S.capsule([0, 0.61, 0.55], [0, 0.6, 0.9], 0.08, 0.05).color(belly).paint(0.02));
  for (let i = 0; i < 10; i++) { const sx = i % 2 ? -1 : 1, z = 0.62 + Math.floor(i / 2) * 0.065; jaw.hard.push(spike([sx * (0.1 - Math.floor(i / 2) * 0.008), 0.68, z], [0, 1, 0.1], 0.05, 0.012, 0xd8cca0, [0, 0, 1], 0.2).lod(1)); }
  return { kind: 'cden.leviathan', attack: 'bite', nodes: finish(N.nodes) };
}

// ---- VENTRILOQUIST'S DUMMY ----
// rig: torso, head, jaw, legs, shins, arms, forearms, weapon (a little mallet)
function ventDummy(def, o = {}) {
  const wood = col(o.wood, 0xa07a48), coat = col(o.cloth, RED), paint = 0xe8d0b0;
  const rnd = rng(hashStr((def.id || 'dummy') + ':dummy'));
  const wd = (q) => q.color(wood).bump(0.001, 40, 'ridges').tint(0.1, 6).pbr(0.45, 0);
  const cl = (c0) => (q) => q.color(c0).bump(0.0015, 50, 'weave').pbr(0.8);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  // wooden limbs: straight dowels with ball joints, painted shoes
  for (const sx of [1, -1]) {
    const lg = addLeg(N, sx > 0 ? 'L' : 'R', 'root', sx, [[0.07, 0.46, 0], [0.07, 0.25, 0.01], [0.07, 0.06, 0], [0.07, 0, 0.03]], [0.035, 0.03, 0.025], cl(0x2a2a3a), { detail: 1, minRes: 26, muscle: 0.8, foot: { kind: 'boot', len: 0.1, w: 0.035, col: 0x1a1410 } });
    lg.lo.prims.push(wd(S.sphere(0.034).at(sx * 0.07, 0.25, 0.01)));
  }
  const torso = N('torso', 'root', [0, 0.46, 0], { rig: 'torso', detail: 1 });
  torso.prims.push(cl(0x2a2a3a)(S.ellipsoid(0.11, 0.07, 0.08).at(0, 0.5, 0)));
  torso.prims.push(cl(coat)(S.box(0.24, 0.3, 0.15, 0.05).at(0, 0.68, 0).blend(0.03)));
  torso.prims.push(S.box(0.06, 0.22, 0.02, 0.01).at(0, 0.7, 0.075).color(CREAM).paint(0.004, 0.006));
  for (const sx of [1, -1]) torso.prims.push(S.capsule([sx * 0.03, 0.82, 0.075], [sx * 0.07, 0.66, 0.08], 0.018, 0.01).color(tone(coat, 0, 0, -0.1)).paint(0.003, 0.008));
  torso.hard.push(H.sphere(0.02, 8).scale(1.8, 1, 0.8).at(0.025, 0.83, 0.08).color(0x1a1a1a).pbr(0.5)); torso.hard.push(H.sphere(0.02, 8).scale(1.8, 1, 0.8).at(-0.025, 0.83, 0.08).color(0x1a1a1a).pbr(0.5));
  for (let k = 0; k < 3; k++) torso.hard.push(H.sphere(0.008, 6).at(0, 0.76 - k * 0.05, 0.088).color(GOLD).pbr(0.3, 0.9).lod(1));
  torso.prims.push(wd(S.cyl(0.025, 0.06).at(0, 0.86, 0)));
  grime(torso, [0, 0.68, 0], [0.13, 0.16, 0.08], 18, rnd, 0.025);
  // the head: a big lacquered wooden head, painted rosy cheeks, staring painted eyes, a slot-jaw grin, painted hair
  const head = N('head', 'torso', [0, 0.88, 0], { rig: 'head', detail: 1.2, minRes: 30 });
  {
    const p = head.prims, c = [0, 0.98, 0.01];
    p.push(S.ellipsoid(0.1, 0.11, 0.1).at(...c).color(paint).pbr(0.25));
    p.push(S.ellipsoid(0.1, 0.06, 0.1).at(0, 1.04, -0.01).color(0x3a2010).pbr(0.3).paint(0.008, 0.004));
    for (const sx of [1, -1]) { p.push(S.sphere(0.025).at(sx * 0.055, 0.95, 0.085).color(0xd87a6a).paint(0.01)); p.push(S.sphere(0.025).at(sx * 0.035, 1.0, 0.085).color(0xf8f8f0).paint(0.003, 0.004)); p.push(S.sphere(0.012).at(sx * 0.035, 1.0, 0.1).color(0x2a3a8a).paint(0.002)); }
    p.push(S.capsule([0, 0.99, 0.09], [0, 0.97, 0.11], 0.012, 0.01).color(paint).pbr(0.25).blend(0.005));
    p.push(S.ellipsoid(0.06, 0.012, 0.03).at(0, 0.935, 0.09).color(0x8a1a1a).paint(0.003));
    for (const sx of [1, -1]) p.push(S.box(0.004, 0.05, 0.03).at(sx * 0.045, 0.91, 0.08).color(0x2a1a10).cut(0.002));
    for (const sx of [1, -1]) p.push(S.ellipsoid(0.015, 0.03, 0.02).at(sx * 0.1, 0.98, 0.0).color(paint).pbr(0.25).blend(0.006));
    grime(head, c, [0.1, 0.11, 0.1], 10, rnd, 0.014, [0x6a8a3a, 0x5a4a2a, 0x2a2418, 0x9a8a5a]);
    p.push(S.capsule([0.02, 1.08, 0.08], [0.06, 0.95, 0.09], 0.004).color(0x1a1008).cut(0.002));
    pox(head, c, [0.1, 0.11, 0.1], 2, rnd, 0.008, [-1.5, 1.5], [-0.3, 0.5]);
  }
  head.hard.push(...horn([[-0.05, 1.06, 0.0], [-0.08, 1.12, -0.01], [-0.1, 1.17, -0.04], [-0.08, 1.2, -0.07]], 0.016, [WOOD, 0x8a6a3a, 0xc8a870], { rings: 8 }));
  const jaw = N('jaw', 'head', [0, 0.93, 0.06], { rig: 'jaw', detail: 1.2, minRes: 30 });
  jaw.prims.push(S.box(0.09, 0.035, 0.05, 0.012).at(0, 0.9, 0.065).color(paint).pbr(0.25));
  jaw.prims.push(S.ellipsoid(0.04, 0.008, 0.01).at(0, 0.915, 0.09).color(0x8a1a1a).paint(0.002));
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', X = sideX(sx);
    const Sp = X([0.13, 0.8, 0.0]), El = X([0.15, 0.64, 0.02]), Wr = X([0.15, 0.5, 0.06]);
    const { up, fo } = addArm(N, nm, 'torso', Sp, El, Wr, [0.028, 0.024, 0.02], cl(coat), { detail: 1, minRes: 26 });
    fo.prims.push(wd(S.sphere(0.03).at(...El)));
    fo.prims.push(S.ellipsoid(0.03, 0.035, 0.015).at(...add3(Wr, [0, -0.03, 0.01])).color(0xf0f0e8).pbr(0.6).blend(0.006));
    if (sx < 0) {
      const w = N('weapon', `fore${nm}`, Wr, { rig: 'weapon', detail: 1 });
      const g = add3(Wr, [0, -0.04, 0.02]), e = add3(g, [0, 0.03, 0.22]);
      w.hard.push(rod(add3(g, [0, -0.01, -0.04]), e, 0.01, 0.01, 6).color(WOOD).pbr(0.7));
      w.hard.push(H.cyl(0.035, 0.035, 0.09, 12).rot(0, 0, 90).at(...e).color(RED).pbr(0.5).shade((x) => (Math.abs(x) > 0.03 ? rgb(YEL) : null)));
    }
  }
  return { kind: 'cden.dummy', attack: 'swing', nodes: finish(N.nodes) };
}

// ---- CAULDRON-BEARER ----
// rig: torso, head, jaw, legs, shins, arms, forearms, cauldron, steam
function cauldronBearer(def, o = {}) {
  const skin = col(o.skin, 0x9c9868), cloth = col(o.cloth, 0x5a4a2a), iron = 0x3a3632, soup = 0x8a9a2a;
  const rnd = rng(hashStr((def.id || 'bearer') + ':bearer'));
  const sk = (q) => q.color(skin).bump(0.003, 24, 'noise').tint(0.28, 9).pbr(0.45, 0);
  const cl = (c0) => (q) => q.color(c0).bump(0.002, 40, 'weave').pbr(0.9);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const B = { skin, hip: 0.45, hipX: 0.08, knee: 0.25, ankle: 0.06, legR: [0.055, 0.04, 0.032], BC: [0, 0.6, 0.06], BR: [0.13, 0.12, 0.12], CC: [0, 0.78, 0.0], CR: [0.15, 0.12, 0.11],
    shX: 0.16, shY: 0.84, shR: 0.06, neck: [0.84, 0.9, 0.1], neckR: 0.045, pox: 4, legSk: cl(cloth), foot: { kind: 'claw', len: 0.09, w: 0.035, toes: 3, clawLen: 0.02 }, torsoDetail: 0.85, legDetail: 0.85 };
  const { torso } = daemonFrame(N, B, sk, rnd);
  torso.prims.push(cl(cloth)(S.ellipsoid(0.14, 0.1, 0.12).at(0, 0.48, 0).blend(0.02)));
  for (const sx of [1, -1]) torso.prims.push(S.capsule([sx * 0.1, 0.9, 0.06], [sx * 0.12, 0.6, 0.12], 0.014).color(LEATHER).pbr(0.7).paint(0.003, 0.012));
  const { head } = daemonHead(N, 'torso', [0, 0.89, 0.11], [0, 0.95, 0.15], 0.065, { sk, skin, eyes: 2, eyeCol: 0xd8c040, maw: 0.65, teeth: 7, boils: 2, detail: 1.2, ears: true }, rnd);
  head.hard.push(H.cyl(0.07, 0.075, 0.03, 14).at(0, 1.02, 0.14).color(0x5a4a3a).pbr(0.85));
  // the cauldron on his back in a frame of straps, steaming, a ladle hooked on the rim
  const cd = N('cauldron', 'torso', [0, 0.78, -0.2], { rig: 'cauldron', detail: 1 });
  cd.hard.push(H.lathe([[0.001, 0.0], [0.1, 0.01], [0.16, 0.06], [0.17, 0.16], [0.15, 0.24], [0.16, 0.25], [0.14, 0.26], [0.13, 0.18], [0.001, 0.18]], 20).at(0, 0.64, -0.24).color(iron).pbr(0.5, 0.65)
    .shade((x, y, z) => (noise3(x * 12, y * 12, z * 12) > 0.6 ? rgb(RUST) : null)));
  cd.hard.push(H.cyl(0.14, 0.14, 0.01, 18).at(0, 0.88, -0.24).color(soup).pbr(0.1).glow(0.3));
  cd.hard.push(rod([0.1, 0.86, -0.2], [0.18, 1.1, -0.15], 0.008, 0.008, 6).color(0x8a8278).pbr(0.4, 0.7));
  cd.hard.push(H.sphere(0.03, 8).scale(1, 0.6, 1).at(0.08, 0.86, -0.22).color(0x8a8278).pbr(0.4, 0.7).lod(1));
  const st = N('steam', 'cauldron', [0, 0.9, -0.24], { rig: 'puff', detail: 1 });
  for (let i = 0; i < 4; i++) st.hard.push(H.sphere(0.04 + i * 0.015, 8).at((rnd() - 0.5) * 0.06, 0.94 + i * 0.07, -0.24 + (rnd() - 0.5) * 0.06).color(0xd8e0c8).pbr(0.95).lod(1));
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', X = sideX(sx);
    const Sp = X([0.16, 0.84, 0.02]), El = X([0.2, 0.68, 0.08]), Wr = X([0.13, 0.82, 0.14]);
    const { fo } = addArm(N, nm, 'torso', Sp, El, Wr, [0.04, 0.033, 0.027], sk, { detail: 0.9, minRes: 26 });
    hand(fo, Wr, add3(Wr, [-sx * 0.01, 0.05, -0.01]), 0.03, sk, { axis: [1, 0, 0], nail: CLAWC });
  }
  return { kind: 'cden.bearer', attack: 'claw', nodes: finish(N.nodes) };
}

// =====================================================================================
//  THE LAST FOUR DENIZENS (they rode stand-ins until now): the choir-warden, the ringhand, the pop-up plague-daemon and
//  the elite rot-spawn. All to plague_style.md's second correction: hunched, lumpy, daemon-faced, rotten.
// =====================================================================================

// ---- CHOIR-WARDEN: the Choir's temple-guard, a hunched one-eyed bell-ringer in a rotting purple choir robe over scraps of
// rusted mail, a chained hymnal, a bell-glaive in both hands ----
// rig: torso, head, jaw, legs, shins, arms, forearms, weapon, flies
function choirWarden(def, o = {}) {
  const skin = col(o.skin, 0xa8a070), robe = col(o.armor, 0x5a3a6a), mail = 0x5a544a;
  const rnd = rng(hashStr((def.id || 'warden') + ':warden'));
  const sk = (q) => q.color(skin).bump(0.004, 18, 'rock').tint(0.38, 7).pbr(0.55, 0);
  const cl = (c0) => (q) => q.color(c0).bump(0.002, 40, 'weave').tint(0.3, 8).pbr(0.9);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const B = { skin, hip: 0.4, hipX: 0.1, knee: 0.22, ankle: 0.06, legR: [0.07, 0.052, 0.04], BC: [0, 0.56, 0.08], BR: [0.18, 0.17, 0.17], CC: [0, 0.76, 0.06], CR: [0.17, 0.12, 0.12],
    shX: 0.19, shY: 0.82, shR: 0.07, neck: [0.84, 0.9, 0.14], neckR: 0.06, split: true, pox: 6, torsoDetail: 0.6, legDetail: 0.5, legSk: cl(0x3a2a3a) };
  const { torso } = daemonFrame(N, B, sk, rnd);
  {
    const p = torso.prims;
    p.push(sk(S.ellipsoid(0.15, 0.1, 0.11).at(0, 0.86, -0.04).blend(0.05)));                              // the hunch
    // the robe: a purple tabard to the knee, rotten to strips, a mail shirt showing at the flanks; the gut bare at the split
    p.push(cl(robe)(S.cone(0.22, 0.17, 0.26, 0.02).at(0, 0.3, 0.02).blend(0.04)));
    p.push(S.ellipsoid(0.2, 0.2, 0.18).at(0, 0.72, 0.04).color(robe).paint(0.006, 0.006));
    p.push(S.ellipsoid(0.1, 0.12, 0.08).at(0, 0.58, 0.2).color(skin).paint(0.02));
    for (const sx of [1, -1]) p.push(S.ellipsoid(0.08, 0.16, 0.12).at(sx * 0.17, 0.6, 0.04).color(mail).bump(0.002, 120, 'scales').pbr(0.5, 0.5).paint(0.01, 0.004));
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; p.push(S.capsule([Math.sin(a) * 0.17, 0.4, 0.02 + Math.cos(a) * 0.15], [Math.sin(a) * 0.23, 0.18, 0.02 + Math.cos(a) * 0.2], 0.01).color(tone(robe, 0, 0, -0.12)).paint(0.008, -0.004)); }
    bands(torso, 0xa8903a, 0.66, 0.7, 1, 0.5, 0.5);
    grime(torso, [0, 0.6, 0.04], [0.2, 0.25, 0.18], 16, rnd, 0.03);
  }
  for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2 + rnd() * 0.2, L = 0.06 + rnd() * 0.08; torso.hard.push(H.sheet(0.03, L, 1, 3, (u, v) => [0, 0, (1 - v) * 0.02]).rot(-10, a / DEG, 0).at(Math.sin(a) * 0.22, 0.17 - L / 2, 0.02 + Math.cos(a) * 0.2).color(tone(robe, 0, -0.05, -0.06)).pbr(0.9).lod(1)); }
  // the hymnal chained at the hip, the hood with one horn through it, a stole with sigils
  torso.hard.push(H.box(0.08, 0.1, 0.03, 0.006).rot(0, 20, -10).at(0.2, 0.4, 0.06).color(0x3a2a1a).pbr(0.8).shade((x, y, z) => (Math.abs(z - 0.06) < 0.012 ? rgb(0xc8b888) : null)));
  torso.hard.push(...chain([0.15, 0.5, 0.1], [0.2, 0.45, 0.07], 0.006, mail));
  const { head } = daemonHead(N, 'torso', [0, 0.9, 0.15], [0, 0.97, 0.2], 0.075, { sk, skin, eyes: 1, eyeCol: 0xe0d040, maw: 0.8, teeth: 9, tongue: true, boils: 4, ears: false, detail: 0.95,
    horns: [[[0.03, 1.04, 0.18], [0.3, 1, -0.2], 0.09, 0.013]] }, rnd);
  head.prims.push(cl(robe)(S.ellipsoid(0.095, 0.09, 0.1).at(0, 0.99, 0.17)).blend(0.01));
  head.prims.push(S.ellipsoid(0.07, 0.075, 0.06).at(0, 0.96, 0.26).color(skin).paint(0.015, -0.004));
  head.hard.push(H.cone(0.06, 0.12, 10).rot(-40, 0, 0).at(0, 1.03, 0.08).color(robe).pbr(0.9));
  head.hard.push(...bell([0, 0.98, 0.02], 0.016, BRASS, false));
  // arms: the bell-glaive held across the body, both hands
  const gA = [-0.12, 0.62, 0.3], dir = norm3([0.35, 0.75, 0.25]), gB = add3(gA, mul3(dir, 0.22));
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', X = sideX(sx);
    const Sp = X([0.19, 0.82, 0.08]), El = sx > 0 ? [0.24, 0.66, 0.2] : [-0.24, 0.6, 0.12], Wr = sx > 0 ? add3(gB, [0.03, -0.04, -0.05]) : add3(gA, [-0.02, -0.05, -0.05]);
    const { up, fo } = addArm(N, nm, 'torso', Sp, El, Wr, [0.05, 0.04, 0.03], sk, { detail: 0.65, minRes: 22 });
    up.prims.push(cl(robe)(S.ellipsoid(0.065, 0.08, 0.065).at(...lerp3(Sp, El, 0.3))).blend(0.02));
    fo.prims.push(sk(S.sphere(0.045).at(...El)).blend(0.02));
    hand(fo, Wr, sx > 0 ? gB : gA, 0.033, sk, { axis: dir, nail: CLAWC });
    if (sx < 0) {
      const w = N('weapon', `fore${nm}`, gA, { rig: 'weapon', detail: 1 }), a0 = add3(gA, mul3(dir, -0.3)), tip = add3(gA, mul3(dir, 0.9));
      w.hard.push(rod(a0, tip, 0.012, 0.012, 7).color(0x4a3420).pbr(0.75));
      w.hard.push(orient(H.extrude([[0, -0.05], [0.13, 0.02], [0.16, 0.12], [0.1, 0.22], [0.04, 0.12], [0, 0.06]], 0.008, 0.002), tip, dir, [1, 0, 0]).color(0x6a6458).pbr(0.4, 0.65).shade((x, y, z) => (noise3(x * 40, y * 40, z * 40) > 0.48 ? rgb(RUST) : null)));
      w.hard.push(...bell(add3(tip, [0, -0.02, 0]), 0.035, 0x7a6a3a, true));
      for (let i = 0; i < 3; i++) w.hard.push(H.sheet(0.02, 0.18, 1, 4, (u, v) => [0, 0, Math.sin(v * 4 + i) * 0.02]).at(...add3(tip, [-0.03 + i * 0.02, -0.12, -0.02])).color([PURP, 0xa8903a, 0x5a6a3a][i]).pbr(0.85).lod(1));
    }
  }
  flyCloud(N, 'head', [0, 1.02, 0.2], 0.16, 8, rnd, 0.007, 0.14);
  return { kind: 'cden.warden', attack: 'swing', nodes: finish(N.nodes) };
}

// ---- RINGHAND: the Ringmaster's stilt-crew, a gaunt hunched daemon strapped to rotten wooden stilts, a red tailcoat
// gone to rags, a squashed top hat with a horn through it, a long hooked ring-pole ----
// rig: torso, head, jaw, legs, shins (the stilts walk with the legs), arms, forearms, weapon, tails[2]
function ringhand(def, o = {}) {
  const skin = col(o.skin, 0x9aa070), coat = col(o.cloth, 0x7a1a24), trim = mix(col(o.cloth2, 0xd8b84a), 0x6a5a2a, 0.4), wood = 0x5a4a32;
  const rnd = rng(hashStr((def.id || 'ringhand') + ':ringhand'));
  const sk = (q) => q.color(skin).bump(0.004, 18, 'rock').tint(0.38, 7).pbr(0.55, 0);
  const cl = (c0) => (q) => q.color(c0).bump(0.002, 40, 'weave').tint(0.3, 8).pbr(0.88);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  // the stilts are the shins: strapped from the knee, a peg-foot on the ground; the legs above are thin and knotted
  const SH = 0.55, B = { skin, hip: SH + 0.36, hipX: 0.08, knee: SH + 0.17, ankle: SH + 0.03, legR: [0.045, 0.034, 0.028], BC: [0, SH + 0.5, 0.06], BR: [0.13, 0.13, 0.13], CC: [0, SH + 0.66, 0.06], CR: [0.13, 0.1, 0.1],
    shX: 0.14, shY: SH + 0.72, shR: 0.055, neck: [SH + 0.73, SH + 0.79, 0.14], neckR: 0.045, split: true, pox: 4, torsoDetail: 0.9, legDetail: 0.8, legSk: cl(0x2a2a20),
    foot: { kind: 'boot', len: 0.08, w: 0.028, col: 0x1a1410 } };
  const { torso, legs } = daemonFrame(N, B, sk, rnd);
  legs.forEach((lg) => {
    const x = lg.K[0];
    lg.lo.hard.push(rod([x, SH + 0.2, 0.0], [x, 0.0, 0.02], 0.022, 0.016, 7).color(wood).pbr(0.8).shade((px, py, pz) => (noise3(px * 40, py * 40, pz * 40) > 0.6 ? rgb(0x3a4a2a) : Math.sin(py * 50) > 0.85 ? rgb(0x8a2a24) : null)));
    lg.lo.hard.push(H.cyl(0.03, 0.022, 0.03, 8).at(x, 0.015, 0.02).color(IRON).pbr(0.5, 0.6));
    for (const y of [SH + 0.15, SH + 0.05]) lg.lo.hard.push(H.torus(0.035, 0.007, 10, 4).rot(90, 0, 0).at(x, y, 0.0).color(LEATHER).pbr(0.8).lod(1));
  });
  {
    const p = torso.prims;
    p.push(sk(S.ellipsoid(0.12, 0.09, 0.1).at(0, SH + 0.74, -0.03).blend(0.04)));
    p.push(S.ellipsoid(0.15, 0.15, 0.14).at(0, SH + 0.64, 0.04).color(coat).paint(0.006, 0.008));
    p.push(S.ellipsoid(0.07, 0.12, 0.06).at(0, SH + 0.56, 0.18).color(skin).paint(0.015));
    for (let k = 0; k < 4; k++) p.push(S.capsule([-0.07, SH + 0.72 - k * 0.04, 0.15], [0.07, SH + 0.72 - k * 0.04, 0.15], 0.005).color(trim).paint(0.002, 0.004));
    grime(torso, [0, SH + 0.62, 0.04], [0.15, 0.15, 0.14], 12, rnd, 0.025);
  }
  // the tailcoat's tails, rotten into strips, swinging below the hips
  for (const sx of [1, -1]) {
    const tl = N(`tail${sx > 0 ? 'L' : 'R'}`, 'torso', [sx * 0.06, SH + 0.45, -0.1], { rig: 'tails', detail: 1 });
    tl.hard.push(H.sheet(0.1, 0.32, 3, 6, (u, v) => [0, 0, -(1 - v) * 0.05]).rot(8, sx * 10, 0).at(sx * 0.06, SH + 0.3, -0.12).color(coat).pbr(0.85).shade((x, y, z) => (y < SH + 0.18 && Math.sin(x * 200) > 0 ? rgb(0x3a1a1a) : noise3(x * 50, y * 50, z * 50) > 0.6 ? rgb(0x3a3a20) : null)));
  }
  const { head } = daemonHead(N, 'torso', [0, SH + 0.79, 0.15], [0, SH + 0.85, 0.2], 0.07, { sk, skin, eyes: 2, eyeCol: 0xd8c040, maw: 0.85, teeth: 9, tongue: true, boils: 4, ears: true, detail: 1.25,
    horns: [[[0.03, SH + 0.92, 0.17], [0.2, 1, 0.1], 0.1, 0.012]] }, rnd);
  head.hard.push(H.lathe([[0.001, 0], [0.085, 0], [0.085, 0.006], [0.05, 0.008], [0.055, 0.09], [0.06, 0.1], [0.001, 0.1]], 14).rot(-6, 0, -16).at(-0.02, SH + 0.9, 0.18).color(0x2a2420).pbr(0.85).shade((x, y, z) => (noise3(x * 40, y * 40, z * 40) > 0.58 ? rgb(0x4a4a2a) : null)));
  head.hard.push(H.cyl(0.056, 0.056, 0.02, 14, true).rot(-6, 0, -16).at(-0.025, SH + 0.92, 0.18).color(coat).pbr(0.8));
  // arms: long and gaunt; the ring-pole (a hooked pole for herding the crowd) in both hands
  const gA = [-0.1, SH + 0.5, 0.22], dir = norm3([0.1, 0.25, 1]), gB = add3(gA, mul3(dir, 0.25));
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', X = sideX(sx);
    const Sp = X([0.14, SH + 0.72, 0.08]), El = sx > 0 ? [0.2, SH + 0.55, 0.18] : [-0.22, SH + 0.52, 0.06], Wr = sx > 0 ? add3(gB, [0.02, -0.03, -0.04]) : add3(gA, [-0.02, -0.03, -0.04]);
    const { up, fo } = addArm(N, nm, 'torso', Sp, El, Wr, [0.035, 0.028, 0.022], sk, { detail: 0.9, minRes: 24 });
    up.prims.push(cl(coat)(S.ellipsoid(0.045, 0.07, 0.045).at(...lerp3(Sp, El, 0.4))).blend(0.015));
    fo.prims.push(sk(S.sphere(0.034).at(...El)).blend(0.015));
    hand(fo, Wr, sx > 0 ? gB : gA, 0.026, sk, { axis: dir, nail: CLAWC });
    if (sx < 0) {
      const w = N('weapon', `fore${nm}`, gA, { rig: 'weapon', detail: 1 }), a0 = add3(gA, mul3(dir, -0.4)), tip = add3(gA, mul3(dir, 1.05));
      w.hard.push(rod(a0, tip, 0.012, 0.012, 7).color(wood).pbr(0.8).shade((x, y, z) => (Math.sin((x + y + z) * 60) > 0.3 ? rgb(0x7a2a24) : null)));
      w.hard.push(H.tube([tip, add3(tip, [0, 0.06, 0.06]), add3(tip, [0, 0.13, 0.02]), add3(tip, [0, 0.11, -0.06])], [0.012, 0.01, 0.008, 0.004], 14, 6).color(0x6a6458).pbr(0.4, 0.65).shade(rusty_(0x6a6458)));
      w.hard.push(orient(H.cone(0.016, 0.08, 6), add3(tip, mul3(dir, 0.04)), dir).color(0x6a6458).pbr(0.4, 0.65).shade(rusty_(0x6a6458)));
    }
  }
  flyCloud(N, 'head', [0, SH + 0.9, 0.2], 0.15, 6, rnd, 0.007, 0.14);
  return { kind: 'cden.ringhand', attack: 'thrust', nodes: finish(N.nodes) };
}
const rusty_ = (base) => { const B = rgb(base), R1 = rgb(RUST); return (x, y, z) => { const n = noise3(x * 40 + 7, y * 40, z * 40); return n > 0.5 ? mixRgb(B, R1, clamp((n - 0.5) * 4)) : null; }; };

// ---- POP-UP PLAGUE-DAEMON: a jack-in-the-box from the shooting gallery: a rusted striped box waddling on two clawed
// feet, a coiled spring, and on it a grinning horned daemon with a bone-and-rust crossbow ----
// rig: legs, shins (the box's feet), body (the box), spring, torso (the daemon on the spring), head, jaw, arms, forearms,
//      weapon (the crossbow), lid
function popDaemon(def, o = {}) {
  const skin = col(o.skin, 0x8a9a4a), red = 0x8a2a24, ivory = 0xb8ac88;
  const rnd = rng(hashStr((def.id || 'pop') + ':pop'));
  const sk = (q) => q.color(skin).bump(0.004, 18, 'rock').tint(0.38, 7).pbr(0.55, 0);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  for (const sx of [1, -1]) addLeg(N, sx > 0 ? 'L' : 'R', 'root', sx, [[0.1, 0.17, 0], [0.12, 0.1, 0.04], [0.11, 0.035, -0.01], [0.11, 0, 0.02]], [0.045, 0.034, 0.028], sk, { detail: 0.9, minRes: 22, foot: { kind: 'claw', len: 0.09, w: 0.038, toes: 3, clawLen: 0.03 } });
  // the box: rusted tin painted in faded red-and-ivory stripes, dented, a grinning face daubed on the front
  const body = N('body', 'root', [0, 0.16, 0], { rig: 'body', detail: 1 });
  const W = 0.32, BY = 0.16, BH = 0.3;
  const boxSh = (x, y, z) => { const n = noise3(x * 25, y * 25, z * 25); if (n > 0.58) return mixRgb(rgb(RUST), rgb(0x5a3a1a), clamp((n - 0.58) * 3)); if (n < 0.2) return rgb(0x5a6a3a); return Math.sin((x + z) * 40) > 0 ? rgb(red) : rgb(ivory); };
  body.hard.push(H.box(W, BH, W, 0.02).at(0, BY + BH / 2, 0).color(red).pbr(0.6, 0.3).shade(boxSh));
  body.hard.push(H.box(W * 1.06, 0.03, W * 1.06, 0.008).at(0, BY + BH, 0).color(0x6a5a3a).pbr(0.5, 0.5).shade(rusty_(0x6a5a3a)));
  for (let i = 0; i < 4; i++) body.hard.push(H.sphere(0.012, 6).at((i % 2 ? 1 : -1) * W * 0.45, BY + 0.03 + (i < 2 ? 0 : BH - 0.06), W * 0.51).color(BRASS).pbr(0.4, 0.7).lod(1));
  body.hard.push(H.cyl(0.02, 0.02, 0.06, 8).rot(0, 0, 90).at(W * 0.53, BY + BH * 0.6, 0).color(IRON).pbr(0.5, 0.6), H.box(0.01, 0.09, 0.02, 0.003).at(W * 0.57, BY + BH * 0.6 - 0.03, 0).color(IRON).pbr(0.5, 0.6));
  for (let i = 0; i < 5; i++) body.hard.push(...drip([(rnd() - 0.5) * W, BY + BH * (0.3 + rnd() * 0.5), W * 0.505], 0.04 + rnd() * 0.04, 0x9ab040, 0.006));
  const lid = N('lid', 'body', [0, BY + BH, -W / 2], { rig: 'lid', detail: 1 });
  lid.hard.push(H.box(W, 0.02, W, 0.006).rot(-110, 0, 0).at(0, BY + BH + W / 2 * 0.94, -W / 2 - W / 2 * 0.34).color(red).pbr(0.6, 0.3).shade(boxSh));
  // the spring: a rusty coil
  const spring = N('spring', 'body', [0, BY + BH, 0], { rig: 'spring', detail: 1 });
  const pts = []; for (let i = 0; i <= 60; i++) { const a = i * 0.52, t = i / 60; pts.push([Math.cos(a) * 0.05, BY + BH + t * 0.16, Math.sin(a) * 0.05]); }
  spring.hard.push(H.tube(pts, 0.008, 120, 5).color(0x6a6052).pbr(0.45, 0.6).shade(rusty_(0x6a6052)));
  // the daemon: a fat squat body popping from the spring, a big horned head, a crossbow
  const T0 = BY + BH + 0.16, torso = N('torso', 'spring', [0, T0, 0], { rig: 'torso', detail: 1.0, minRes: 24 }), p = torso.prims;
  p.push(sk(S.ellipsoid(0.14, 0.13, 0.13).at(0, T0 + 0.1, 0.02)));
  p.push(sk(S.ellipsoid(0.11, 0.08, 0.1).at(0, T0 + 0.05, 0.07).blend(0.04)));
  p.push(sk(S.ellipsoid(0.1, 0.07, 0.08).at(0, T0 + 0.2, -0.04).blend(0.04)));
  p.push(S.ellipsoid(0.15, 0.04, 0.14).at(0, T0 + 0.02, 0.02).color(0x8a8a5a).paint(0.02));                       // the ruff of the jack, gone to rot
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; torso.hard.push(H.cone(0.03, 0.06, 5).rot(90, 0, 0).rot(0, a / DEG, 0).at(Math.sin(a) * 0.14, T0 + 0.02, Math.cos(a) * 0.14 + 0.02).color(i % 2 ? ivory : PURP).pbr(0.85).lod(1)); }
  for (let i = 0; i < 4; i++) torso.hard.push(...bell([Math.sin(i * 1.57 + 0.78) * 0.16, T0 + 0.02, Math.cos(i * 1.57 + 0.78) * 0.16], 0.014, BRASS, false));
  pox(torso, [0, T0 + 0.1, 0.02], [0.14, 0.13, 0.13], 6, rnd, 0.012, [-2, 2], [-0.4, 0.6]);
  mottle(torso, [0, T0 + 0.1, 0.02], [0.14, 0.13, 0.13], 6, rnd, 0.03);
  const { head } = daemonHead(N, 'torso', [0, T0 + 0.22, 0.04], [0, T0 + 0.3, 0.07], 0.1, { sk, skin, eyes: 1, eyeCol: 0xe0e040, maw: 0.95, teeth: 11, tongue: true, boils: 4, ears: true, detail: 1.15,
    horns: [[[0.06, T0 + 0.38, 0.04], [0.6, 1, -0.1], 0.12, 0.018], [[-0.06, T0 + 0.38, 0.04], [-0.6, 1, -0.1], 0.12, 0.018]] }, rnd);
  // arms: the crossbow levelled before the gut
  const g = [-0.02, T0 + 0.1, 0.2], dir = [0, 0, 1];
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', X = sideX(sx);
    const Sp = X([0.12, T0 + 0.16, 0.02]), El = X([0.16, T0 + 0.06, 0.1]), Wr = X([0.08, T0 + 0.09, 0.2]);
    const { fo } = addArm(N, nm, 'torso', Sp, El, Wr, [0.035, 0.03, 0.024], sk, { detail: 1, minRes: 24 });
    hand(fo, Wr, add3(Wr, [-sx * 0.02, 0, 0.03]), 0.026, sk, { axis: [1, 0, 0], nail: CLAWC });
    if (sx < 0) {
      const w = N('weapon', `fore${nm}`, g, { rig: 'weapon', detail: 1 });
      w.hard.push(H.box(0.03, 0.03, 0.3, 0.006).at(g[0], g[1], g[2] + 0.05).color(0x5a4a30).pbr(0.8));
      w.hard.push(H.tube([[g[0] - 0.16, g[1], g[2] + 0.12], [g[0] - 0.08, g[1], g[2] + 0.19], [g[0], g[1], g[2] + 0.2], [g[0] + 0.08, g[1], g[2] + 0.19], [g[0] + 0.16, g[1], g[2] + 0.12]], 0.009, 20, 5).color(BONE).pbr(0.5).shade((x, y, z) => (noise3(x * 50, y * 50, z * 50) > 0.6 ? rgb(0x8a7a4a) : null)));
      w.hard.push(H.tube([[g[0] - 0.16, g[1], g[2] + 0.12], [g[0], g[1], g[2] - 0.02], [g[0] + 0.16, g[1], g[2] + 0.12]], 0.002, 10, 3).color(0xc8c0a0).pbr(0.8).lod(1));
      w.hard.push(rod([g[0], g[1] + 0.02, g[2] - 0.02], [g[0], g[1] + 0.02, g[2] + 0.26], 0.005, 0.005, 5).color(0x6a5a3a).pbr(0.7), orient(H.cone(0.012, 0.04, 6), [g[0], g[1] + 0.02, g[2] + 0.28], dir).color(0x6a6458).pbr(0.4, 0.6));
    }
  }
  flyCloud(N, 'torso', [0, T0 + 0.25, 0.05], 0.2, 8, rnd, 0.007, 0.2);
  return { kind: 'cden.pop', attack: 'shoot', nodes: finish(N.nodes) };
}

// ---- ELITE ROT-SPAWN: a heaving mound of plague-flesh on writhing tentacle-legs, a crown of bone and purple growths, a
// great maw full of teeth, eye-stalks, boils and split sores, guts and maggots spilling ----
// rig: body (the mass), head (the crowned maw), jaw, tentacles[6] (2 nodes each: their roots and tips), stalks[3], flies
function rotSpawn(def, o = {}) {
  const skin = col(o.skin, 0x96a258), flesh = col(o.flesh, 0xa86a72), crown = col(o.crown, 0x8a4a7a);
  const rnd = rng(hashStr((def.id || 'spawn') + ':spawn'));
  const sk = (q) => q.color(skin).bump(0.006, 14, 'rock').tint(0.42, 6).pbr(0.45, 0);
  const fl = (q) => q.color(flesh).bump(0.004, 20, 'noise').tint(0.35, 8).pbr(0.25, 0);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  const body = N('body', 'root', [0, 0.3, 0], { rig: 'body', detail: 0.4, minRes: 18 }), bp = body.prims;
  const BC = [0, 0.42, -0.04], BR = [0.3, 0.26, 0.34];
  bp.push(sk(S.ellipsoid(...BR).at(...BC)));
  bp.push(sk(S.ellipsoid(0.22, 0.2, 0.22).at(0.08, 0.6, -0.14).blend(0.08)));
  bp.push(sk(S.ellipsoid(0.18, 0.15, 0.18).at(-0.14, 0.52, 0.14).blend(0.08)));
  for (let i = 0; i < 9; i++) { const sp = onEll(BC, BR, rnd() * 6.28, rnd() * 1.4 - 0.4); bp.push((i % 3 ? sk : fl)(S.sphere(0.05 + rnd() * 0.07).at(...sp.p)).blend(0.05)); }
  pox(body, BC, BR, 18, rnd, 0.03, [-3, 3], [-0.4, 0.8]);
  mottle(body, BC, BR, 14, rnd, 0.07, [0x7a4a5a, 0xa8a040, 0x8a4a3a]);
  // a split down the flank: guts, maggots
  const sc = [0.2, 0.36, 0.2];
  bp.push(S.ellipsoid(0.05, 0.12, 0.08).rot(0, 40, 15).at(...sc).color(0x4a0e0c).cut(0.012), S.ellipsoid(0.07, 0.15, 0.1).rot(0, 40, 15).at(...sc).color(0x8a2a24).paint(0.012, 0.006));
  body.hard.push(...gut([sc, [0.28, 0.24, 0.26], [0.26, 0.12, 0.32], [0.3, 0.04, 0.3]], 0.03, GUT));
  for (let i = 0; i < 10; i++) body.hard.push(orient(H.capsule(0.008, 0.03, 6), [sc[0] + (rnd() - 0.5) * 0.06, sc[1] + (rnd() - 0.5) * 0.2, sc[2] + 0.02], norm3([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5])).color(0xe4dcb4).pbr(0.35).lod(1));
  // the head: a broad toothed maw at the front of the mass, one great eye over it, a crown of bone spurs and purple growths
  const head = N('head', 'body', [0, 0.5, 0.22], { rig: 'head', detail: 0.65, minRes: 22 }), hp = head.prims;
  hp.push(sk(S.ellipsoid(0.2, 0.15, 0.16).at(0, 0.54, 0.3)));
  hp.push(S.ellipsoid(0.16, 0.05, 0.1).at(0, 0.48, 0.42).color(0x2a0806).cut(0.02));
  hp.push(S.ellipsoid(0.17, 0.07, 0.08).at(0, 0.48, 0.42).color(flesh).paint(0.012));
  for (let i = 0; i < 11; i++) { const u = (i / 10 - 0.5) * 2; head.hard.push(spike([u * 0.14, 0.5, 0.44 - Math.abs(u) * 0.06], [(rnd() - 0.5) * 0.3, -1, 0.2], 0.04 + rnd() * 0.02, 0.01, rnd() < 0.3 ? 0x7a6a3a : 0xd8c890, [0, 0, 1], 0.1).lod(1)); }
  hp.push(S.sphere(0.06).at(0, 0.62, 0.38).color(0x2a0e0a).cut(0.012));
  head.hard.push(eyeball(0.05, { iris: 0xe0c030, white: 0xd8cc8a, pupilR: 0.28 }, 14).at(0, 0.62, 0.395));
  for (let i = 0; i < 9; i++) { const a = -1.2 + (i / 8) * 2.4, b = [Math.sin(a) * 0.16, 0.66, 0.26 + Math.cos(a) * 0.06 - 0.06]; head.hard.push(spike(b, [Math.sin(a) * 0.4, 1, -0.1], 0.08 + (i % 2) * 0.05, 0.015, i % 2 ? BONE : crown, [0, 0, 1], -0.2)); }
  for (let i = 0; i < 5; i++) hp.push(S.sphere(0.03 + rnd() * 0.02).at((rnd() - 0.5) * 0.24, 0.66 + rnd() * 0.03, 0.22 + rnd() * 0.06).color(crown).bump(0.003, 30, 'noise').tint(0.3, 20).pbr(0.3).blend(0.02));
  const jaw = N('jaw', 'head', [0, 0.47, 0.25], { rig: 'jaw', detail: 0.65, minRes: 22 });
  jaw.prims.push(sk(S.ellipsoid(0.17, 0.06, 0.13).at(0, 0.43, 0.34)));
  for (let i = 0; i < 9; i++) { const u = (i / 8 - 0.5) * 2; jaw.hard.push(spike([u * 0.12, 0.46, 0.42 - Math.abs(u) * 0.06], [(rnd() - 0.5) * 0.3, 1, 0.2], 0.035 + rnd() * 0.02, 0.009, 0xd0c088, [0, 0, 1], 0.1).lod(1)); }
  jaw.hard.push(...drip([0.05, 0.4, 0.44], 0.1, 0xa8b040, 0.007), ...drip([-0.07, 0.41, 0.42], 0.07, 0xa8b040, 0.006));
  // tentacle-legs: six, writhing, each two nodes
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.5, d = [Math.sin(a), 0, Math.cos(a)];
    const r0 = add3(BC, [d[0] * 0.2, -0.16, d[2] * 0.22]), k = add3(r0, [d[0] * 0.18, -0.12, d[2] * 0.18]), tip = [r0[0] + d[0] * 0.4, 0.02, r0[2] + d[2] * 0.4];
    const t1 = N(`tent${i}`, 'body', r0, { rig: 'tentacles', detail: 0.5, minRes: 16 }), t2 = N(`tentB${i}`, `tent${i}`, k, { rig: 'tentacles', detail: 0.5, minRes: 16 });
    t1.prims.push(sk(S.capsule(r0, k, 0.07, 0.05)));
    t2.prims.push(sk(S.sphere(0.05).at(...k)), sk(S.capsule(k, tip, 0.05, 0.015)).blend(0.01));
    for (let s = 0; s < 3; s++) t2.prims.push(S.sphere(0.012).at(...add3(lerp3(k, tip, 0.25 + s * 0.22), [0, -0.035, 0])).color(flesh).blend(0.006));
  }
  // eye-stalks on the back of the mass
  for (let i = 0; i < 3; i++) {
    const b = [(-1 + i) * 0.12, 0.66, -0.1 - (i % 2) * 0.06], tp = add3(b, [(-1 + i) * 0.08, 0.18 + i * 0.03, -0.04]);
    const st = N(`stalk${i}`, 'body', b, { rig: 'stalks', detail: 1 });
    st.hard.push(H.tube([b, lerp3(b, tp, 0.5), tp], [0.02, 0.014, 0.012], 10, 6).color(skin).pbr(0.45), eyeball(0.026, { iris: 0xd8c040, pupilR: 0.3 }, 10).at(...tp));
  }
  flyCloud(N, 'body', [0, 0.6, 0], 0.4, 12, rnd, 0.01, 0.35);
  return { kind: 'cden.spawn', attack: 'bite', nodes: finish(N.nodes) };
}

// =====================================================================================
//  animation
// =====================================================================================
const one = (x) => (Array.isArray(x) ? x[0] : x);
const bellK = (k) => Math.sin(clamp(k) * Math.PI);
/** how long a signature action plays, in seconds of the model's clock */
const SIG = 2.4;
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion();
/** the signature action's progress 0..1, or -1: landView sets rig.sig and clears rig.sigAt when the boss's event fires */
function sigK(rig, c) {
  if (!rig.sig || c.dead > 0) return -1;
  if (rig.sigAt == null || c.t < rig.sigAt - 0.01) rig.sigAt = c.t;
  const k = (c.t - rig.sigAt) / SIG;
  if (k > 1) { rig.sig = null; return -1; }
  return k;
}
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
/** topple backwards (dir -1) or forwards (1) and rest `lift` above the ground; sink once long dead */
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
/** squash a node: sy up, the other two axes keep the volume */
function squash(n, sy) { n = one(n); if (!n) return; const q = 1 / Math.sqrt(Math.max(0.05, sy)); n.scale.set(q, sy, q); }

// the attack styles every biped boss draws on: each edits the pose P for attack progress a
const ATK = {
  swing(P, a, keys) {
    P.a1 = [keys(a, [[0, 0], [0.35, -2.2], [0.55, 0.45], [1, 0]]), 0, keys(a, [[0, 0], [0.35, -0.55], [0.55, 0.3], [1, 0]])];
    P.f1 = keys(a, [[0, -0.3], [0.35, -1.25], [0.55, -0.1], [1, -0.3]]);
    P.tor[1] += keys(a, [[0, 0], [0.35, 0.45], [0.55, -0.5], [1, 0]]); P.tor[0] += keys(a, [[0, 0], [0.35, -0.1], [0.55, 0.2], [1, 0]]);
    P.fwd = keys(a, [[0, 0], [0.38, -0.03], [0.56, 0.08], [1, 0]]);
  },
  slam(P, a, keys) {
    const x = keys(a, [[0, 0], [0.4, -2.7], [0.6, -0.55], [1, 0]]), f = keys(a, [[0, -0.3], [0.4, -0.7], [0.6, -0.1], [1, -0.3]]);
    P.a0 = [x, 0, 0.15]; P.a1 = [x, 0, -0.15]; P.f0 = f; P.f1 = f;
    P.tor[0] += keys(a, [[0, 0], [0.4, -0.22], [0.6, 0.38], [1, 0]]);
    P.fwd = keys(a, [[0, 0], [0.4, -0.04], [0.6, 0.09], [1, 0]]); P.lift += keys(a, [[0, 0], [0.4, 0.03], [0.6, -0.01], [1, 0]]);
  },
  thrust(P, a, keys) {
    P.a1 = [keys(a, [[0, 0], [0.35, 0.6], [0.55, -1.45], [1, 0]]), 0, keys(a, [[0, 0], [0.35, -0.15], [0.55, 0.1], [1, 0]])];
    P.f1 = keys(a, [[0, -0.3], [0.35, -1.8], [0.55, -0.05], [1, -0.3]]);
    P.a0 = [keys(a, [[0, 0], [0.35, -0.5], [0.55, 0.3], [1, 0]]), 0, 0.1]; P.f0 = -0.7;
    P.tor[0] += keys(a, [[0, 0], [0.35, -0.08], [0.55, 0.25], [1, 0]]); P.tor[1] += keys(a, [[0, 0], [0.35, -0.35], [0.55, 0.3], [1, 0]]);
    P.fwd = keys(a, [[0, 0], [0.35, -0.04], [0.55, 0.12], [1, 0]]);
  },
  cast(P, a, keys) {
    const x = keys(a, [[0, 0], [0.3, -2.4], [0.55, -1.5], [1, 0]]), z = keys(a, [[0, 0], [0.3, 0.5], [0.55, 0.2], [1, 0]]);
    P.a0 = [x, 0, z]; P.a1 = [x, 0, -z]; P.f0 = P.f1 = keys(a, [[0, -0.3], [0.3, -0.6], [0.55, -0.1], [1, -0.3]]);
    P.tor[0] += keys(a, [[0, 0], [0.3, -0.25], [0.55, 0.15], [1, 0]]); P.head[0] += keys(a, [[0, 0], [0.3, -0.35], [0.55, 0.1], [1, 0]]);
  },
  claw(P, a, keys) {
    const k0 = keys(a, [[0, 0], [0.3, -2.0], [0.5, -0.3], [1, 0]]), k1 = keys(a, [[0, 0], [0.45, 0], [0.65, -2.0], [0.85, -0.3], [1, 0]]);
    P.a0 = [k0, 0, 0.3]; P.a1 = [k1, 0, -0.3]; P.f0 = -0.6; P.f1 = -0.6;
    P.tor[0] += 0.2 * bellK(a); P.fwd = 0.08 * bellK(a);
  },
};
/**
 * The shared biped boss animator. A: { rate, amp, bend, sway (the gait), atk (an ATK key or a function), rest0 / rest1 ([x, y, z] arm
 * offsets at rest), f0 / f1 (forearm bends at rest), idle (P, c, gait, k), sig (P, sk, keys, type, c), extra (rig, c, base, P, gait, sk),
 * lift (how high the body rests once fallen), dieRate, dieDir (1 falls on his face), death (rig, c, base) }
 */
function bossBiped(rig, inner, c, base, A) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.dead > 0 ? -1 : c.atk, k = c.moving ? 1 : 0;
  const AR = rig.arms || [], F = rig.forearms || [];
  const gait = walk2(rig, c, base, A.rate ?? 5, A.amp ?? 0.38, A.bend ?? 0.6, A.sway ?? 0.04);
  const idle = Math.sin(t * 1.2 + ph), r0 = A.rest0 || [0, 0, 0.08], r1 = A.rest1 || [0, 0, -0.08];
  const P = {
    a0: [r0[0] - Math.sin(gait) * 0.28 * k + idle * 0.03, r0[1], r0[2]], f0: (A.f0 ?? -0.35) - 0.1 * k,
    a1: [r1[0] + Math.sin(gait) * 0.28 * k - idle * 0.03, r1[1], r1[2]], f1: (A.f1 ?? -0.35) - 0.1 * k,
    tor: [0.04 + k * 0.06, Math.sin(gait) * 0.1 * k, Math.sin(gait) * 0.05 * k + idle * 0.015],
    head: [Math.sin(t * 1.3 + ph) * 0.03, Math.sin(t * 0.5 + ph) * 0.22 * (1 - k), 0],
    jaw: 0.05 + 0.04 * Math.sin(t * 2 + ph), lift: k * Math.abs(Math.sin(gait)) * (A.bob ?? 0.02), fwd: 0, pitch: 0, roll: k * Math.sin(gait) * (A.roll ?? 0.02), y: 0,
  };
  if (A.idle) A.idle(P, c, gait, k);
  if (a >= 0) { (typeof A.atk === 'function' ? A.atk : ATK[A.atk || 'swing'])(P, a, keys, c); P.jaw = Math.max(P.jaw, 0.3 * bellK(a)); }
  const sk = a < 0 ? sigK(rig, c) : -1;
  if (sk >= 0 && A.sig) A.sig(P, sk, keys, rig.sig, c);
  R(AR[0], ...P.a0); R(F[0], P.f0); R(AR[1], ...P.a1); R(F[1], P.f1);
  R(rig.torso, ...P.tor); R(rig.head, ...P.head); R(rig.jaw, P.jaw);
  if (A.extra) A.extra(rig, c, base, P, gait, sk, a, inner);
  fliesAnim(rig, c, base, 1.2);
  if (dieHeavy(inner, c, s, A.lift ?? 0.12, A.dieRate ?? 1.4, A.dieDir ?? -1)) { if (A.death) A.death(rig, c, base, inner); return; }
  inner.position.y = (P.lift + P.y) * s;
  inner.position.z = P.fwd * s;
  inner.rotation.x = P.pitch; inner.rotation.z = P.roll;
  // a tumble turns about the middle of the body, not the feet
  if (P.pitch && A.pivot) { inner.position.y += A.pivot * (1 - Math.cos(P.pitch)) * s; inner.position.z -= A.pivot * Math.sin(P.pitch) * s; }
}

/** Gutrot: a heavy swagger, the megaphone held at the chest; he barks into it (bossBark) and clubs with the cane */
function gutrotAnim(rig, inner, c, base) {
  bossBiped(rig, inner, c, base, {
    rate: 5, amp: 0.36, bend: 0.6, sway: 0.05, atk: 'swing', rest0: [-0.35, 0, 0.1], f0: -0.9, rest1: [0.05, 0, -0.1], f1: -0.5,
    idle(P, c, gait, k) {
      // every so often he lifts the megaphone and hollers at the crowd
      const holler = Math.max(0, Math.sin(c.t * 0.35 + (c.phase || 0))) ** 10 * (1 - k);
      P.a0[0] -= holler * 0.9; P.f0 -= holler * 0.5; P.jaw += holler * 0.35; P.head[0] -= holler * 0.15;
    },
    sig(P, sk, keys) {
      const up = keys(sk, [[0, 0], [0.15, 1], [0.85, 1], [1, 0]]), bark = Math.abs(Math.sin(sk * Math.PI * 7)) * keys(sk, [[0, 0], [0.18, 0], [0.25, 1], [0.8, 1], [0.9, 0]]);
      P.a0 = [lerp(P.a0[0], -0.75, up), lerp(P.a0[1], -0.5, up), lerp(P.a0[2], -0.25, up)]; P.f0 = lerp(P.f0, -1.75, up); P.hornX = up * 2.0;
      P.jaw = 0.1 + bark * 0.45; P.tor[0] += up * 0.12 + bark * 0.08; P.head[0] += -up * 0.1 + bark * 0.12; P.head[1] = 0;
      P.a1[0] = lerp(P.a1[0], -0.6, up) - bark * 0.3; P.fwd = bark * 0.03;
    },
    extra(rig, c, base, P, gait, sk) {
      base.R(one(rig.horn), P.hornX || 0, 0, 0);
      const m = one(rig.mite);
      if (m) {
        const cheer = sk >= 0 ? bellK(sk) : Math.max(0, Math.sin(c.t * 1.1 + (c.phase || 0) * 2)) ** 4;
        base.P(m, 0, Math.abs(Math.sin(gait * 2)) * 0.012 * (c.moving ? 1 : 0) + cheer * 0.02, 0);
        base.R(m, Math.sin(c.t * 9) * 0.12 * cheer, Math.sin(c.t * 0.7) * 0.5, Math.sin(c.t * 2.1) * 0.1);
        squash(m, 1 + Math.sin(c.t * 15) * 0.07 * cheer);
      }
    },
    death(rig, c) { const m = one(rig.mite); if (m) shed(m, smooth(c.dead * 2), -0.3, -0.9, 0.2, 0.6, 1.5, 1.2); },
  });
}

/** hood points, skirts and ribbons that swing after the body */
function swingAll(list, c, base, amp = 0.2, lagX = 0, rate = 1) {
  (list || []).forEach((f, i) => base.R(f, Math.sin(c.t * 3.1 * rate + i * 1.7 + (c.phase || 0)) * amp * 0.6 + lagX, Math.sin(c.t * 1.3 + i) * amp * 0.3, Math.sin(c.t * 2.3 * rate + i * 2.1) * amp));
}
/** Madame Mucus: a gliding stalk, both daggers low; she stabs left and right; she springs over the line onto her prey (mucusLeap / assassinate) */
function mucusAnim(rig, inner, c, base) {
  bossBiped(rig, inner, c, base, {
    rate: 6.5, amp: 0.48, bend: 0.8, sway: 0.03, rest0: [-0.35, 0, 0.25], f0: -0.6, rest1: [-0.35, 0, -0.25], f1: -0.6, bob: 0.03,
    idle(P, c, gait, k) { P.tor[0] += 0.12 + k * 0.08; P.head[0] -= 0.1; P.tor[1] += Math.sin(c.t * 0.7 + (c.phase || 0)) * 0.2 * (1 - k); },
    atk(P, a, keys) {
      const s0 = keys(a, [[0, 0], [0.25, 0.5], [0.42, -1.5], [0.6, -0.4], [1, 0]]), s1 = keys(a, [[0, 0], [0.4, 0.4], [0.6, 0.5], [0.75, -1.5], [1, 0]]);
      P.a0 = [-0.35 + s0, 0, 0.2]; P.f0 = keys(a, [[0, -0.6], [0.25, -1.6], [0.42, -0.1], [1, -0.6]]);
      P.a1 = [-0.35 + s1, 0, -0.2]; P.f1 = keys(a, [[0, -0.6], [0.6, -1.6], [0.75, -0.1], [1, -0.6]]);
      P.tor[1] += keys(a, [[0, 0], [0.42, -0.4], [0.75, 0.4], [1, 0]]); P.fwd = 0.12 * bellK(a); P.tor[0] += 0.15 * bellK(a);
    },
    sig(P, sk, keys) {
      // crouch, spring high in a tumbling arc, land in a crouch with both blades down
      const crouch = keys(sk, [[0, 0], [0.18, 1], [0.24, 0], [0.75, 0], [0.82, 1], [1, 0]]), air = clamp((sk - 0.22) / 0.55);
      P.y = Math.sin(air * Math.PI) * 0.55 - crouch * 0.12; P.fwd = (air - 0.5) * 0.4 * (air > 0 && air < 1 ? 1 : 0);
      P.pitch = air > 0 && air < 1 ? air * Math.PI * 2 : 0; P.tuck = Math.sin(air * Math.PI) + crouch * 0.6;
      P.a0 = [-2.4 * Math.sin(air * Math.PI) - 0.3, 0, 0.4]; P.a1 = [-2.4 * Math.sin(air * Math.PI) - 0.3, 0, -0.4];
      P.tor[0] += crouch * 0.4; P.jaw = 0.3;
    },
    extra(rig, c, base, P) {
      if (P.tuck) for (let i = 0; i < 2; i++) { base.R((rig.legs || [])[i], -1.3 * P.tuck, 0, (i ? -1 : 1) * 0.1); base.R((rig.shins || [])[i], 2.0 * P.tuck); }
      swingAll(rig.flops, c, base, 0.15, -0.1 * (c.moving ? 1 : 0));
      const s = one(rig.skirt); if (s) base.R(s, Math.sin(c.t * 6 + (c.phase || 0)) * 0.05 * (c.moving ? 1 : 0.3), Math.sin(c.t * 1.1) * 0.1, Math.sin(c.t * 4.3) * 0.04);
      const v = one(rig.veil); if (v) base.R(v, -0.1 * (c.moving ? 1 : 0) + Math.sin(c.t * 5) * 0.05, 0, Math.sin(c.t * 3.3) * 0.05);
    },
    dieDir: 1, lift: 0.08, pivot: 0.6,
  });
}
/** Giggles: he plays as he capers, the bag squeezed under his arm; he cracks the chanter down on a head; he dances a squad away (lured) */
function gigglesAnim(rig, inner, c, base) {
  bossBiped(rig, inner, c, base, {
    rate: 7, amp: 0.5, bend: 0.9, sway: 0.05, rest0: [0, 0, 0], f0: 0, rest1: [0, 0, 0], f1: 0, bob: 0.05,
    idle(P, c, gait, k) {
      const beat = c.t * 4.2 + (c.phase || 0);
      P.a0 = [Math.sin(beat) * 0.05, 0, 0.04]; P.a1 = [Math.sin(beat + 1) * 0.05, 0, -0.04]; P.f0 = Math.sin(beat * 2) * 0.05; P.f1 = Math.sin(beat * 2 + 1) * 0.05;
      P.head[2] = Math.sin(beat) * 0.15; P.tor[2] += Math.sin(beat) * 0.06; P.lift += (1 - k) * Math.abs(Math.sin(beat)) * 0.015;
      P.squeeze = 1 + Math.sin(beat * 2) * 0.06;
    },
    atk(P, a, keys) { ATK.swing(P, a, keys); P.a0 = [keys(a, [[0, 0], [0.35, -0.6], [0.55, 0.3], [1, 0]]), 0, 0.3]; P.f0 = -0.4; },
    sig(P, sk) {
      // a wild jig: hopping foot to foot, spinning, the pipes pumped hard
      const beat = sk * Math.PI * 14;
      P.y = Math.abs(Math.sin(beat)) * 0.08; P.tor[1] += sk * Math.PI * 2; P.tor[2] += Math.sin(beat) * 0.15; P.head[2] = Math.sin(beat) * 0.3;
      P.jig = Math.sin(beat); P.squeeze = 1 + Math.sin(beat * 2) * 0.15;
    },
    extra(rig, c, base, P) {
      if (P.jig !== undefined) for (let i = 0; i < 2; i++) { const l = Math.max(0, P.jig * (i ? -1 : 1)); base.R((rig.legs || [])[i], -0.9 * l, 0, (i ? -1 : 1) * 0.1); base.R((rig.shins || [])[i], 1.4 * l); }
      squash(rig.pipes, P.squeeze || 1);
      swingAll(rig.flops, c, base, 0.25, 0, 1.4);
    },
    dieDir: -1, lift: 0.08,
  });
}
/** the acrobat: on the wing it tumbles and swoops, ribbons streaming; on the ground it crouches to spring; it dives claws-first */
function acrobatAnim(rig, inner, c, base) {
  bossBiped(rig, inner, c, base, {
    rate: 7, amp: 0.5, bend: 0.9, rest0: [-0.2, 0, 0.3], f0: -0.5, rest1: [-0.2, 0, -0.3], f1: -0.5, atk: 'claw', bob: 0.04,
    idle(P, c, gait, k) {
      if (c.flying) {
        const flip = Math.max(0, Math.sin(c.t * 0.6 + (c.phase || 0)));
        P.pitch = 0.9 + (flip > 0.97 ? (flip - 0.97) / 0.03 * Math.PI * 2 : 0);
        P.a0 = [-2.8, 0, 0.3]; P.a1 = [-2.8, 0, -0.3]; P.f0 = P.f1 = -0.2; P.fly = 1;
      } else { P.tor[0] += 0.2; P.crouch = 0.4 + Math.sin(c.t * 2 + (c.phase || 0)) * 0.1; }
    },
    extra(rig, c, base, P) {
      if (P.fly) for (let i = 0; i < 2; i++) { base.R((rig.legs || [])[i], 0.3 + Math.sin(c.t * 4 + i * 2) * 0.2, 0, (i ? -1 : 1) * 0.15); base.R((rig.shins || [])[i], 0.6); }
      else if (P.crouch && !c.moving) for (let i = 0; i < 2; i++) { base.R((rig.legs || [])[i], -0.8 * P.crouch, 0, (i ? -1 : 1) * 0.2); base.R((rig.shins || [])[i], 1.5 * P.crouch); }
      if (P.crouch && !c.moving) P.y = -0.08 * P.crouch;
      swingAll(rig.flops, c, base, 0.2);
      const rb = one(rig.ribbons); if (rb) base.R(rb, (P.fly ? 0.9 : 0.2) + Math.sin(c.t * 7) * 0.15, 0, Math.sin(c.t * 5.3) * 0.2);
    },
    dieDir: 1, lift: 0.06, pivot: 0.6,
  });
}

/** the Chef: a ponderous waddle, ladle stirring the air; he chops with the cleaver; tasting from the ladle as his bearers heal him (bossHeal) */
function chefAnim(rig, inner, c, base) {
  bossBiped(rig, inner, c, base, {
    rate: 4.2, amp: 0.3, bend: 0.5, sway: 0.06, roll: 0.04, atk: 'swing', rest0: [-0.45, 0, 0.12], f0: -0.6, rest1: [-0.2, 0, -0.1], f1: -0.6,
    idle(P, c, gait, k) { const st = c.t * 1.8 + (c.phase || 0); P.a0[0] += Math.sin(st) * 0.1 * (1 - k); P.a0[2] += Math.cos(st) * 0.08 * (1 - k); P.tor[0] -= 0.04; },
    atk(P, a, keys) { ATK.swing(P, a, keys); P.tor[0] += 0.1 * bellK(a); },
    sig(P, sk, keys, type) {
      if (type === 'bearerDown') { const r = bellK(sk); P.a1 = [-2.6 * r, 0, -0.3 * r]; P.f1 = -0.4; P.jaw = 0.45 * r; P.head[0] -= 0.3 * r; P.tor[0] -= 0.15 * r; return; }
      // the ladle to his lips, a slurp, a satisfied pat of the gut
      const up = keys(sk, [[0, 0], [0.2, 1], [0.65, 1], [0.8, 0]]), slurp = Math.abs(Math.sin(sk * Math.PI * 8)) * keys(sk, [[0.2, 0], [0.3, 1], [0.6, 1], [0.65, 0]]);
      P.a0 = [lerp(P.a0[0], -1.25, up), lerp(0, -0.4, up), lerp(P.a0[2], -0.2, up)]; P.f0 = lerp(P.f0, -1.7, up); P.ladle = up * 2.5;
      P.jaw = 0.1 + slurp * 0.2; P.head[0] = -0.25 * up; P.tor[0] -= 0.1 * up;
      const pat = keys(sk, [[0.7, 0], [0.8, 1], [1, 0]]); P.a1 = [lerp(P.a1[0], -0.6, pat), 0, lerp(P.a1[2], 0.3, pat)]; P.f1 = lerp(P.f1, -1.2, pat) + Math.sin(sk * 60) * 0.1 * pat;
    },
    extra(rig, c, base, P, gait) {
      base.R(one(rig.ladle), P.ladle || 0, 0, 0);
      const ap = one(rig.skirt); if (ap) base.R(ap, -Math.abs(Math.sin(gait)) * 0.15 * (c.moving ? 1 : 0) - 0.03 * Math.sin(c.t * 1.5), 0, Math.sin(gait) * 0.06 * (c.moving ? 1 : 0));
      const h = one(rig.hat); if (h) base.R(h, Math.sin(gait * 2) * 0.03 * (c.moving ? 1 : 0), 0, Math.sin(c.t * 1.1) * 0.03);
    },
    lift: 0.16, dieRate: 1.2,
  });
}
/** Bobo: a lumbering clown-shuffle, balloons bobbing; he hammers with both fists; he swells (bloatSwell) and stays swollen; he bursts on death */
function boboAnim(rig, inner, c, base) {
  const bel = one(rig.belly);
  if (rig.sig && rig.sig !== 'bossDown') rig.swollen = 1;
  bossBiped(rig, inner, c, base, {
    rate: 4.6, amp: 0.34, bend: 0.55, sway: 0.08, roll: 0.05, atk: 'slam', rest0: [-0.1, 0, 0.2], f0: -0.3, rest1: [-0.1, 0, -0.2], f1: -0.3,
    idle(P, c, gait, k) { const g = Math.max(0, Math.sin(c.t * 0.8 + (c.phase || 0))) ** 6; P.jaw += g * 0.3; P.tor[0] -= g * 0.1; P.head[0] -= g * 0.2; P.belly = 1 + Math.sin(c.t * 1.6) * 0.02 + g * 0.04; },
    sig(P, sk) { P.belly = 1 + Math.sin(sk * Math.PI) * 0.25; P.a0[2] += 0.4 * bellK(sk); P.a1[2] -= 0.4 * bellK(sk); P.jaw = 0.4 * bellK(sk); },
    extra(rig, c, base, P) {
      if (bel) { const sw = (P.belly || 1) * (rig.swollen ? 1.22 + Math.sin(c.t * 7) * 0.02 : 1); bel.scale.set(sw, sw * 0.96, sw * 1.04); bel.visible = true; }
      (rig.balloons || []).forEach((b, i) => base.R(b, Math.cos(c.t * 1.1 + i) * 0.1 - (c.moving ? 0.25 : 0), 0, Math.sin(c.t * 1.4 + i * 2) * 0.12));
    },
    death(rig, c, base, inner) {
      // the burst: the belly balloons out, then is gone in a spray; the body slumps; the balloons float off
      const e = c.dead;
      if (bel) { const g = e < 0.3 ? 1.3 + e * 2.5 : 0.01; bel.scale.setScalar(g); bel.visible = e < 0.3; }
      (rig.balloons || []).forEach((b) => { const r = b.userData.rest; b.position.set(r[3], r[4] + clamp(e) * 1.8, r[5]); b.visible = e < 1.2; });
    },
    lift: 0.1, dieRate: 1.2,
  });
}
/** Puss-Knuckle: a rolling pit-fighter's bounce, fists up; haymakers; he seizes a man and heaves him back over his shoulder (thrown) */
function pussAnim(rig, inner, c, base) {
  bossBiped(rig, inner, c, base, {
    rate: 5.2, amp: 0.36, bend: 0.6, sway: 0.05, rest0: [-0.75, 0, 0.25], f0: -1.4, rest1: [-0.75, 0, -0.25], f1: -1.4,
    idle(P, c, gait, k) { const b = Math.sin(c.t * 5 + (c.phase || 0)); P.lift += (1 - k) * Math.abs(b) * 0.012; P.a0[0] += b * 0.08; P.a1[0] -= b * 0.08; P.tor[1] += b * 0.08; P.tor[0] += 0.08; },
    atk(P, a, keys) {
      // a left jab then a right haymaker
      P.a0 = [keys(a, [[0, -0.75], [0.2, -1.6], [0.35, -0.75], [1, -0.75]]), 0, 0.25]; P.f0 = keys(a, [[0, -1.4], [0.2, -0.2], [0.35, -1.4], [1, -1.4]]);
      P.a1 = [keys(a, [[0, -0.75], [0.45, -0.5], [0.65, -1.5], [1, -0.75]]), 0, keys(a, [[0, -0.25], [0.45, -0.9], [0.65, 0.3], [1, -0.25]])]; P.f1 = keys(a, [[0, -1.4], [0.45, -1.6], [0.65, -0.3], [1, -1.4]]);
      P.tor[1] += keys(a, [[0, 0], [0.2, -0.3], [0.45, 0.45], [0.65, -0.5], [1, 0]]); P.fwd = keys(a, [[0, 0], [0.2, 0.05], [0.45, 0], [0.65, 0.1], [1, 0]]);
    },
    sig(P, sk, keys) {
      // grab low, hoist overhead, hurl backwards
      const x = keys(sk, [[0, -0.75], [0.2, -1.0], [0.45, -3.0], [0.7, -3.3], [0.8, -2.0], [1, -0.75]]);
      P.a0 = [x, 0, 0.3]; P.a1 = [x, 0, -0.3]; P.f0 = P.f1 = keys(sk, [[0, -1.4], [0.2, -0.3], [0.45, -0.6], [0.7, -0.8], [0.8, -0.2], [1, -1.4]]);
      P.tor[0] += keys(sk, [[0, 0], [0.2, 0.45], [0.45, -0.1], [0.7, -0.35], [0.8, 0.2], [1, 0]]);
      P.y = keys(sk, [[0, 0], [0.2, -0.06], [0.45, 0.02], [1, 0]]); P.jaw = 0.4 * keys(sk, [[0.6, 0], [0.75, 1], [1, 0]]);
    },
    lift: 0.12, dieRate: 1.3,
  });
}

/** a whip's segments lag behind the arm; crack (0..1) snaps them through */
function whipAnim(W, c, base, gait, crack) {
  const k = c.moving ? 1 : 0, t = c.t, ph = c.phase || 0;
  W.forEach((w, i) => {
    const v = crack >= 0 ? base.keys(clamp(crack - i * 0.035), [[0, 0], [0.3, 0.9], [0.5, -0.9], [0.6, 0.5], [0.75, -0.2], [1, 0]]) * (0.8 + i * 0.15) : Math.sin(t * 1.7 + ph - i * 0.7) * 0.08 + Math.sin(gait - i) * 0.15 * k;
    base.R(w, v, 0, crack >= 0 ? Math.sin(crack * 9 - i) * 0.1 : 0);
  });
}
/** Morbidus: a pompous strut, the cane planted; he cracks the whip; a grand flourish of cane and hat as the Wheel spins (wheelSpin),
 *  a whip-crack over his head as he swaps the rings (ringSwap) */
function morbidusAnim(rig, inner, c, base) {
  bossBiped(rig, inner, c, base, {
    rate: 5.2, amp: 0.4, bend: 0.65, sway: 0.03, rest0: [-0.15, 0, 0.05], f0: -0.15, rest1: [-0.1, 0, -0.08], f1: -0.25,
    idle(P, c, gait, k) { P.tor[0] -= 0.06; P.a0[0] -= Math.max(0, Math.sin(gait)) * 0.3 * k; P.head[0] -= 0.05; P.jaw = 0.03 + 0.1 * Math.max(0, Math.sin(c.t * 5)) * Math.max(0, Math.sin(c.t * 0.6 + (c.phase || 0))); },
    atk(P, a, keys) {
      P.a1 = [keys(a, [[0, 0], [0.3, -2.5], [0.5, -0.5], [0.62, -0.1], [1, 0]]), 0, keys(a, [[0, 0], [0.3, -0.4], [0.5, 0.15], [1, 0]])];
      P.f1 = keys(a, [[0, -0.2], [0.3, -1.3], [0.5, -0.1], [1, -0.2]]); P.tor[0] += keys(a, [[0, 0], [0.3, -0.12], [0.52, 0.18], [1, 0]]); P.tor[1] += keys(a, [[0, 0], [0.3, 0.3], [0.52, -0.25], [1, 0]]);
      P.crack = a;
    },
    sig(P, sk, keys, type) {
      if (type === 'ringSwap') { const s = (sk * 2) % 1; P.a1 = [-2.8, 0, -0.2 + Math.sin(sk * Math.PI * 4) * 0.4]; P.f1 = -0.3; P.crack = s; P.jaw = 0.3 * bellK(sk); return; }
      // the grand flourish: cane thrust to the sky, head thrown back in a roar of laughter, the whip hand sweeping wide
      const up = keys(sk, [[0, 0], [0.2, 1], [0.8, 1], [1, 0]]), laugh = Math.abs(Math.sin(sk * Math.PI * 10)) * up;
      P.a0 = [lerp(P.a0[0], -2.9, up), 0, lerp(P.a0[2], 0.2, up)]; P.f0 = lerp(P.f0, -0.1, up);
      P.a1 = [lerp(P.a1[0], -0.3, up), 0, lerp(P.a1[2], -1.2, up)]; P.f1 = lerp(P.f1, -0.3, up);
      P.tor[0] -= 0.18 * up; P.head[0] -= 0.4 * up; P.jaw = 0.1 + laugh * 0.35; P.hatTip = up;
    },
    extra(rig, c, base, P, gait) {
      whipAnim(rig.whip || [], c, base, gait, P.crack ?? -1);
      const tl = one(rig.tails); if (tl) base.R(tl, 0.06 + Math.abs(Math.sin(gait)) * 0.25 * (c.moving ? 1 : 0), 0, Math.sin(gait) * 0.12 * (c.moving ? 1 : 0) + Math.sin(c.t * 1.4) * 0.03);
      const h = one(rig.hat); if (h) { base.R(h, -(P.hatTip || 0) * 0.3, (P.hatTip || 0) * Math.sin(c.t * 6) * 0.3, 0); base.P(h, 0, (P.hatTip || 0) * 0.04, 0); }
    },
    lift: 0.12,
  });
}
/** the Campanologist: a stooped lurch under the bell, which sways; the clapper-mace brought down; he swings it round into the great bell
 *  and it booms (bellToll): the bell rocks hard, the little bells jangle */
function campanAnim(rig, inner, c, base) {
  bossBiped(rig, inner, c, base, {
    rate: 3.8, amp: 0.32, bend: 0.55, sway: 0.08, roll: 0.05, atk: 'slam', rest0: [-0.1, 0, 0.0], f0: -0.2, rest1: [-0.1, 0, 0.0], f1: -0.15, bob: 0.03,
    idle(P, c, gait, k) { P.tor[0] += 0.05; P.head[1] *= 0.5; },
    sig(P, sk, keys) {
      // wind back to the left, then a huge sweep round to the right and up into the bell behind him
      const tw = keys(sk, [[0, 0], [0.25, 0.9], [0.45, -1.4], [0.6, -1.6], [1, 0]]);
      P.tor[1] += tw; P.tor[0] += keys(sk, [[0, 0], [0.25, 0.1], [0.45, -0.2], [1, 0]]);
      P.a0 = [keys(sk, [[0, -0.35], [0.25, -1.2], [0.45, -2.4], [0.6, -2.6], [1, -0.35]]), 0, keys(sk, [[0, 0], [0.45, 0.5], [1, 0]])];
      P.a1 = [keys(sk, [[0, -0.35], [0.25, -1.0], [0.45, -2.6], [0.6, -2.8], [1, -0.35]]), 0, keys(sk, [[0, 0], [0.45, -0.3], [1, 0]])];
      P.f0 = P.f1 = keys(sk, [[0, -0.6], [0.45, -0.2], [1, -0.6]]); P.jaw = 0.4 * bellK(sk);
      P.toll = clamp((sk - 0.45) / 0.55);
    },
    extra(rig, c, base, P, gait) {
      const bl = one(rig.bell), k = c.moving ? 1 : 0;
      const ring = P.toll !== undefined ? Math.sin(P.toll * Math.PI * 6) * 0.6 * (1 - P.toll) : 0;
      if (bl) base.R(bl, Math.sin(gait) * 0.12 * k + Math.sin(c.t * 0.9) * 0.04 + ring + (c.atk >= 0 ? bellK(c.atk) * 0.2 : 0), 0, Math.sin(c.t * 0.7) * 0.03 + ring * 0.3);
      (rig.bells || []).forEach((b, i) => base.R(b, Math.sin(c.t * 9 + i * 2) * (0.1 + k * 0.2 + Math.abs(ring)), 0, Math.cos(c.t * 7 + i) * (0.08 + Math.abs(ring) * 0.5)));
    },
    lift: 0.2, dieRate: 1.1, dieDir: 1,
  });
}
/** Festerglut: the cauldron stalks on its iron claws, slopping; he slams with the ladle-sceptre; he rises out of the soup (bossPhase),
 *  stirs the brew (brew), heaves out spawn (spawnWave); dying, he sinks back into the pot */
function festerAnim(rig, inner, c, base) {
  const { R, P: Pos, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.dead > 0 ? -1 : c.atk, k = c.moving ? 1 : 0;
  const pot = rig.body, L = rig.legs || [], AR = rig.arms || [], F = rig.forearms || [];
  const g = t * 4.5 + ph;
  L.forEach((l, i) => {
    const ang = (i + 0.5) * Math.PI / 2, sw = Math.sin(g + (i % 2) * Math.PI) * 0.3 * k;
    R(l, sw * Math.cos(ang) - Math.max(0, Math.sin(g + (i % 2) * Math.PI)) * 0.1 * k, 0, -sw * Math.sin(ang));
  });
  R(pot, Math.sin(g * 2) * 0.03 * k, Math.sin(t * 0.4 + ph) * 0.1 * (1 - k), Math.sin(g) * 0.04 * k);
  const idle = Math.sin(t * 1.1 + ph);
  const P = { a0: [-0.3 + idle * 0.05, 0, 0.15], f0: -0.5, a1: [-0.3 - idle * 0.05, 0, -0.15], f1: -0.5, tor: [0.05 + idle * 0.02, Math.sin(t * 0.5 + ph) * 0.15, Math.sin(g) * 0.04 * k], head: [Math.sin(t * 0.8) * 0.05, Math.sin(t * 0.6 + ph) * 0.2, 0], jaw: 0.1 + 0.08 * Math.sin(t * 2 + ph), fwd: 0, lift: 0 };
  if (a >= 0) { ATK.slam(P, a, keys); P.a0 = [-0.3, 0, 0.3]; P.f0 = -0.8; }
  const sk = a < 0 ? sigK(rig, c) : -1, type = rig.sig;
  let rise = 0;
  if (sk >= 0) {
    if (type === 'brew') {
      const st = sk * Math.PI * 6; P.a1 = [-0.8 + Math.sin(st) * 0.3, Math.cos(st) * 0.4, -0.3]; P.f1 = -0.2; P.tor[0] += 0.25; P.head[0] += 0.2;
    } else if (type === 'spawnWave' || type === 'vatDown' || type === 'brewSpoiled') {
      const h = bellK(sk); P.tor[0] -= 0.25 * h; P.jaw = 0.5 * h; P.a0 = [-1.5 * h - 0.3, 0, 0.8 * h]; P.a1 = [-1.5 * h - 0.3, 0, -0.8 * h]; P.lift = Math.sin(sk * Math.PI * 6) * 0.02;
    } else {
      // rising from the soup: from under the surface, shuddering up, arms flung wide, a roar
      rise = 1 - smooth(sk / 0.6);
      const roar = keys(sk, [[0.5, 0], [0.65, 1], [0.9, 1], [1, 0]]);
      P.a0 = [-2.4 * (1 - rise) * roar - 0.3, 0, 0.9 * roar]; P.a1 = [-2.4 * (1 - rise) * roar - 0.3, 0, -0.9 * roar]; P.jaw = 0.1 + roar * 0.5; P.head[0] -= roar * 0.3; P.tor[0] -= roar * 0.15;
      P.tor[2] += Math.sin(sk * 50) * 0.04 * rise;
    }
  }
  R(AR[0], ...P.a0); R(F[0], P.f0); R(AR[1], ...P.a1); R(F[1], P.f1);
  R(rig.head, ...P.head); R(rig.jaw, P.jaw);
  (rig.leeches || []).forEach((l, i) => R(l, Math.sin(t * 2.2 + i * 1.7) * 0.3, Math.sin(t * 1.3 + i) * 0.3, Math.sin(t * 1.9 + i * 2.3) * 0.35));
  fliesAnim(rig, c, base, 0.9);
  let sink = rise * 0.85;
  if (c.dead > 0) {
    // he sinks back into the soup, gurgling; the pot lurches and settles
    const e = smooth(c.dead * 0.9);
    sink = e * 0.85; P.tor[0] -= 0.2 * e; R(rig.jaw, 0.4 * e);
    R(AR[0], -2.5 * e, 0, 0.4); R(AR[1], -2.2 * e, 0, -0.3);
    R(pot, 0.12 * smooth(c.dead * 2), 0, -0.06 * smooth(c.dead * 2));
    inner.position.y = -Math.max(0, c.dead - 1.1) * 0.5 * s;
  } else inner.position.y = P.lift * s + k * Math.abs(Math.sin(g)) * 0.02 * s;
  inner.position.z = P.fwd * s; inner.rotation.set(0, 0, 0);
  R(rig.torso, ...P.tor);
  // sunk in the soup: he shrinks down about the rim as well as dropping, so nothing pokes out under the pot
  Pos(rig.torso, 0, -sink * 0.75, 0);
  if (rig.torso) rig.torso.scale.setScalar(Math.max(0.05, 1 - sink * 0.85));
}

/** the Choir: it glides, the robe swaying, the three heads singing out of time; it casts with the hymn-book raised; it hexes (hex) with all
 *  three heads thrown back in a shriek; silenced (silenced), the heads droop and the mouths shut */
function choirAnim(rig, inner, c, base) {
  bossBiped(rig, inner, c, base, {
    rate: 3, amp: 0, bend: 0, atk: 'cast', rest0: [0, 0, 0], f0: 0, rest1: [0, 0, 0], f1: 0, bob: 0.015, roll: 0.03,
    idle(P, c) { P.sing = 1; P.tor[0] += 0.05; },
    atk(P, a, keys) { const r = bellK(a); P.a0 = [-0.6 * r, 0, 0]; P.a1 = [-0.6 * r, 0, 0]; P.tor[0] -= 0.15 * r; P.shriek = r; P.head[0] -= 0.3 * r; },
    sig(P, sk, keys, type) {
      if (type === 'silenced') { const d = bellK(sk); P.mute = d; P.head[0] += 0.5 * d; P.tor[0] += 0.2 * d; return; }
      const r = keys(sk, [[0, 0], [0.15, 1], [0.85, 1], [1, 0]]); P.shriek = r; P.head[0] -= 0.45 * r; P.tor[0] -= 0.2 * r; P.raise = r;
    },
    extra(rig, c, base, P) {
      const t = c.t, ph = c.phase || 0, sh = P.shriek || 0, mute = P.mute || 0;
      const jawOf = (i) => (0.12 + 0.25 * Math.max(0, Math.sin(t * (2.1 + i * 0.7) + i * 2 + ph))) * (1 - mute) + sh * 0.5;
      base.R(rig.jaw, jawOf(0));
      (rig.jaws || []).forEach((j, i) => base.R(j, jawOf(i + 1)));
      (rig.heads || []).forEach((h, i) => { const sg = i ? -1 : 1; base.R(h, Math.sin(t * 0.9 + i * 1.3) * 0.08 - 0.45 * sh + 0.55 * mute, Math.sin(t * 0.6 + i) * 0.3 * (1 - sh), sg * (0.25 + Math.sin(t * 1.1 + i) * 0.08) * (1 - sh)); });
      const A2 = rig.arms2 || [], F2 = rig.forearms2 || [], up = P.raise || 0;
      base.R(A2[0], -0.1 - up * 0.6 + Math.sin(t * 1.2) * 0.05, 0, up * 0.3); base.R(F2[0], Math.sin(t * 1.5) * 0.05);
      base.R(A2[1], Math.sin(t * 3 + ph) * 0.25 - up * 1.4, Math.cos(t * 3 + ph) * 0.2, -up * 0.4); base.R(F2[1], -0.2 + Math.sin(t * 6 + ph) * 0.3);
      const hm = one(rig.skirt); if (hm) base.R(hm, Math.sin(t * 2.2 + ph) * 0.04, 0, Math.cos(t * 1.7) * 0.04);
    },
    lift: 0.15, dieRate: 1.1,
  });
}
/** Stitchwright: he hangs on his moth-wings, legs dangling, fingers twitching the strings; casts with a sweep of both crosses; seizes a squad
 *  (strings): crosses jerked high, strings taut and glowing; the strings cut (stringsCut): he recoils and the strings fly loose */
function stitchAnim(rig, inner, c, base) {
  bossBiped(rig, inner, c, base, {
    rate: 4, amp: 0.3, bend: 0.5, atk: 'cast', rest0: [-0.1, 0, 0.05], f0: -0.15, rest1: [-0.1, 0, -0.05], f1: -0.15, bob: 0,
    idle(P, c) { const t = c.t; P.f0 += Math.max(0, Math.sin(t * 5.3)) ** 6 * -0.3; P.f1 += Math.max(0, Math.sin(t * 4.1 + 1)) ** 6 * -0.3; P.tor[0] += 0.15; P.y = Math.sin(t * 2) * 0.03; },
    sig(P, sk, keys, type) {
      if (type === 'stringsCut') { const r = bellK(sk); P.tor[0] -= 0.5 * r; P.a0 = [-1.8 * r, 0, 0.8 * r]; P.a1 = [-1.8 * r, 0, -0.8 * r]; P.jaw = 0.4 * r; P.cut = r; return; }
      const r = keys(sk, [[0, 0], [0.2, 1], [0.8, 1], [1, 0]]), jerk = Math.max(0, Math.sin(sk * Math.PI * 9)) * r;
      P.a0 = [-0.9 * r - 0.1, 0, 0.3 * r]; P.a1 = [-0.9 * r - 0.1, 0, -0.3 * r]; P.f0 = P.f1 = -0.5 * r - jerk * 0.4; P.jaw = 0.25 * r; P.taut = r;
    },
    extra(rig, c, base, P, gait, sk, a, inner) {
      const t = c.t, L = rig.legs || [], Sh = rig.shins || [];
      for (let i = 0; i < 2; i++) { base.R(L[i], 0.2 + Math.sin(t * 1.6 + i * 2) * 0.15, 0, (i ? -1 : 1) * 0.05); base.R(Sh[i], 0.4 + Math.sin(t * 1.6 + i * 2 + 1) * 0.2); }
      const flap = Math.sin(t * (c.flying ? 9 : 2.5)) * (c.flying ? 0.55 : 0.12);
      (rig.wings || []).forEach((w, i) => { const sx = i % 2 ? -1 : 1; base.R(w, 0, -sx * (flap * (i < 2 ? 1 : 0.8) - 0.1), 0); });
      // the strings always hang straight down from the crosses, however the hands turn
      (rig.strings || []).forEach((s, i) => {
        s.parent.getWorldQuaternion(_qa); inner.getWorldQuaternion(_qb);
        s.quaternion.copy(_qa.invert().multiply(_qb));
        s.rotateX(Math.sin(t * 1.3 + i) * 0.05 * (1 - (P.taut || 0))); s.rotateZ(Math.cos(t * 1.1 + i) * 0.05);
        show(s, c.dead <= 0, P.cut ? 1 - P.cut : 1);
      });
    },
    lift: 0.05, dieDir: 1,
  });
}
/** Sawbones: a stooped hurrying shuffle, saw at the ready, bag swinging; he hacks with the saw; shredding armour (shred), he saws back and forth */
function sawbonesAnim(rig, inner, c, base) {
  bossBiped(rig, inner, c, base, {
    rate: 5.5, amp: 0.36, bend: 0.65, atk: 'swing', rest0: [0.05, 0, 0.1], f0: -0.2, rest1: [-0.3, 0, -0.05], f1: -0.7,
    idle(P, c) { P.tor[0] += 0.14; P.head[0] -= 0.12; },
    sig(P, sk, keys) {
      const r = keys(sk, [[0, 0], [0.12, 1], [0.88, 1], [1, 0]]), saw = Math.sin(sk * Math.PI * 16);
      P.a1 = [-1.1 * r + saw * 0.35 * r, 0, -0.2 * r]; P.f1 = -0.6 * r + saw * 0.4 * r; P.tor[0] += 0.25 * r; P.tor[1] += saw * 0.08 * r; P.jaw = 0.3 * r; P.fwd = 0.04 * r;
    },
    extra(rig, c, base, P, gait) {
      const k = c.moving ? 1 : 0, cs = one(rig.skirt); if (cs) base.R(cs, -Math.abs(Math.sin(gait)) * 0.12 * k, 0, Math.sin(gait) * 0.05 * k);
      const bg = one(rig.bag); if (bg) base.R(bg, Math.sin(gait) * 0.3 * k + Math.sin(c.t * 1.3) * 0.05, 0, 0);
    },
    lift: 0.12,
  });
}
/** Gangrene: an upright glide, the lantern swinging; she jabs with the syringe; raising the dead (raised), the lantern and the needle lifted high */
function nurseAnim(rig, inner, c, base) {
  bossBiped(rig, inner, c, base, {
    rate: 5.5, amp: 0.2, bend: 0.3, atk: 'thrust', rest0: [-0.2, 0, 0.1], f0: -0.6, rest1: [-0.25, 0, -0.08], f1: -0.6, bob: 0.01,
    idle(P, c) { P.tor[0] -= 0.03; P.head[2] = Math.sin(c.t * 0.7 + (c.phase || 0)) * 0.12; },
    sig(P, sk, keys) {
      const r = keys(sk, [[0, 0], [0.2, 1], [0.8, 1], [1, 0]]);
      P.a0 = [-2.7 * r - 0.2, 0, 0.2]; P.f0 = -0.2; P.a1 = [-2.0 * r - 0.25, 0, -0.4 * r]; P.f1 = -0.3; P.head[0] -= 0.35 * r; P.tor[0] -= 0.1 * r; P.jaw = 0.25 * r;
      P.y = Math.sin(sk * Math.PI) * 0.04;
    },
    extra(rig, c, base, P, gait) {
      const k = c.moving ? 1 : 0, ln = one(rig.lantern); if (ln) base.R(ln, -(P.a0[0] + P.f0) * 0.9 + Math.sin(c.t * 2 + (c.phase || 0)) * 0.12 + Math.sin(gait) * 0.2 * k, 0, Math.cos(c.t * 1.6) * 0.08);
      const sk = one(rig.skirt); if (sk) base.R(sk, Math.sin(gait * 2) * 0.03 * k, 0, Math.sin(gait) * 0.04 * k);
    },
    lift: 0.08,
  });
}

/** Mama-Mange: a heavy rolling trot, ears and bonnet flopping, the tail curling; she bites; she rears up on her hind legs and slams down
 *  on a wall (wallSmash); dying, she rolls over on her side */
function mangeAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.dead > 0 ? -1 : c.atk, k = c.moving ? 1 : 0;
  const L = rig.legs || [], Sh = rig.shins || [], g = t * 4.2 + ph;
  const offs = [0, Math.PI, Math.PI, 0];
  for (let i = 0; i < 4; i++) { const q = g + offs[i]; R(L[i], -Math.sin(q) * 0.38 * k, 0, 0); R(Sh[i], k * Math.max(0, Math.cos(q)) * 0.55 + 0.02); }
  let tx = Math.sin(g * 2) * 0.03 * k, ty = Math.sin(t * 0.5 + ph) * 0.04 * (1 - k), tz = Math.sin(g) * 0.04 * k, hx = Math.sin(t * 0.9 + ph) * 0.06, hy = Math.sin(t * 0.4 + ph) * 0.3 * (1 - k), jaw = 0.06 + 0.05 * Math.sin(t * 1.7 + ph), lift = k * Math.abs(Math.sin(g)) * 0.015, fwd = 0;
  if (a >= 0) { const b = bellK(a); hx += keys(a, [[0, 0], [0.35, -0.3], [0.55, 0.35], [1, 0]]); jaw = 0.1 + keys(a, [[0, 0], [0.35, 0.55], [0.55, 0.05], [1, 0]]); fwd = 0.1 * b; tx += 0.06 * b; }
  const sk = a < 0 ? sigK(rig, c) : -1;
  if (sk >= 0) {
    // rear up: the front rises about the hind hips, forelegs paw the air; then the whole weight slams down
    const rear = keys(sk, [[0, 0], [0.35, 1], [0.5, 1.05], [0.6, -0.12], [0.75, -0.05], [1, 0]]);
    tx = -0.75 * rear; hx += 0.4 * Math.max(0, rear); jaw = 0.1 + 0.5 * Math.max(0, rear);
    for (const i of [0, 1]) { R(L[i], -0.9 * Math.max(0, rear) + Math.sin(sk * 30 + i) * 0.3 * Math.max(0, rear), 0, 0); R(Sh[i], 0.9 * Math.max(0, rear)); }
    lift = keys(sk, [[0.5, 0], [0.58, -0.03], [0.7, 0], [1, 0]]);
  }
  R(rig.torso, tx, ty, tz); R(rig.head, hx, hy, Math.sin(g) * 0.05 * k); R(rig.jaw, jaw);
  const tl = one(rig.tail); if (tl) R(tl, Math.sin(t * 3 + ph) * 0.15, Math.sin(t * 5 + ph) * 0.3, 0);
  const bn = one(rig.bonnet); if (bn) R(bn, Math.sin(g * 2) * 0.05 * k, 0, Math.sin(g) * 0.08 * k + Math.sin(t * 1.3) * 0.03);
  fliesAnim(rig, c, base, 0.8);
  if (c.dead > 0) {
    const e = smooth(c.dead * 1.2);
    inner.rotation.set(0, 0, e * Math.PI / 2 * 0.92); inner.position.set(0, (e * 0.18 - Math.max(0, c.dead - 1) * 0.5) * s, 0);
    for (let i = 0; i < 4; i++) { R(L[i], -0.3 * e * (i < 2 ? 1 : -1), 0, 0); R(Sh[i], 0.1); }
    R(rig.jaw, 0.4 * e);
    return;
  }
  inner.rotation.set(0, 0, 0); inner.position.set(0, lift * s, fwd * s);
}
/** Slosh-Belly: the still rumbles along on its tracks, smoke puffing, the brewer swaying in his pot; he hoses the target with burning ale
 *  (attack, aleSpray); wrecked, the still lurches over and the brewer slumps */
function sloshAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.dead > 0 ? -1 : c.atk, k = c.moving ? 1 : 0;
  (rig.wheels || []).forEach((w) => R(w, k * t * 4));
  const body = rig.body, rumble = Math.sin(t * 31) * 0.004 + Math.sin(t * 23) * 0.003;
  R(body, rumble + k * Math.sin(t * 6) * 0.01, 0, rumble);
  const sk = a < 0 ? sigK(rig, c) : -1;
  const spr = a >= 0 ? keys(a, [[0, 0], [0.15, 1], [0.8, 1], [1, 0]]) : sk >= 0 ? keys(sk, [[0, 0], [0.12, 1], [0.85, 1], [1, 0]]) : 0;
  const sweep = sk >= 0 ? Math.sin(sk * Math.PI * 3) * 0.4 : 0;
  R(rig.torso, 0.03 + Math.sin(t * 1.1 + ph) * 0.03 - spr * 0.08, Math.sin(t * 0.5 + ph) * 0.25 * (1 - spr) + sweep, Math.sin(t * 0.9) * 0.03);
  R(rig.head, -spr * 0.1 + Math.sin(t * 1.3) * 0.04, Math.sin(t * 0.7 + ph) * 0.2 * (1 - spr), 0);
  R(rig.jaw, 0.06 + spr * 0.35 * Math.abs(Math.sin(t * 9)) + 0.05 * Math.max(0, Math.sin(t * 3 + ph)));
  const A = rig.arms || [], F = rig.forearms || [];
  for (const i of [0, 1]) { R(A[i], -spr * 0.25 + Math.sin(t * 1.4 + i) * 0.03, 0, 0); R(F[i], -spr * 0.15); }
  const sp = one(rig.spray);
  if (sp) { show(sp, spr > 0.05 && c.dead <= 0, spr); sp.scale.set(spr * (1 + Math.sin(t * 40) * 0.08), spr * (1 + Math.sin(t * 37) * 0.08), spr); }
  const pf = one(rig.puff);
  if (pf) { const q = (t * 0.8 + ph) % 1; pf.position.set(pf.userData.rest[3], pf.userData.rest[4] + q * 0.12, pf.userData.rest[5]); pf.scale.setScalar(0.6 + q * 0.8 + spr * 0.4); pf.visible = c.dead <= 0 || c.dead < 1.2; }
  if (c.dead > 0) {
    const e = smooth(c.dead * 1.3);
    R(rig.torso, 0.6 * e, 0.3 * e, 0.2 * e); R(rig.head, 0.5 * e, 0, 0);
    for (const i of [0, 1]) R(A[i], 0.2 * e, 0, (i ? -1 : 1) * 0.5 * e);
    inner.rotation.set(0.08 * e, 0, -0.22 * e); inner.position.set(0, -Math.max(0, c.dead - 1) * 0.4 * s, 0);
    return;
  }
  inner.rotation.set(0, 0, 0); inner.position.set(0, 0, -spr * 0.015 * s);
}
/** Barnacle-Bile: rooted to his wreck; the captain sways and snaps his claw; the gun fires (attack) with a great recoil and smoke; for a
 *  walkway blast (walkwayBlast) he points the claw, roars, and the gun bucks twice; dying, the gun slumps and a wheel rolls away */
function barnacleAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.dead > 0 ? -1 : c.atk;
  const gun = one(rig.gun), puff = one(rig.puff), A = rig.arms || [], F = rig.forearms || [];
  const sk = a < 0 ? sigK(rig, c) : -1;
  let fire = a, point = 0;
  if (sk >= 0) { fire = sk < 0.5 ? sk * 2 : (sk - 0.5) * 2; point = keys(sk, [[0, 0], [0.1, 1], [0.9, 1], [1, 0]]); }
  const kick = fire >= 0 ? keys(fire, [[0, 0], [0.3, 0], [0.34, -0.16], [0.6, 0], [1, 0]]) : 0;
  R(gun, kick + Math.sin(t * 0.7 + ph) * 0.01, Math.sin(t * 0.3 + ph) * 0.06, 0);
  if (puff) { const f = fire >= 0.32 && fire < 0.8 ? (fire - 0.32) / 0.48 : -1; show(puff, f >= 0 && c.dead <= 0, 0.4 + f * 1.3); if (f >= 0) puff.position.y = puff.userData.rest[4] + f * 0.12; }
  R(rig.torso, Math.sin(t * 0.9 + ph) * 0.06 - point * 0.15 + (fire >= 0 ? bellK(fire) * 0.1 : 0), Math.sin(t * 0.5 + ph) * 0.2 * (1 - point), Math.sin(t * 0.7) * 0.05);
  R(rig.head, Math.sin(t * 1.1) * 0.05 - point * 0.2, Math.sin(t * 0.6 + ph) * 0.3 * (1 - point), 0);
  R(rig.jaw, 0.06 + point * 0.4 * Math.abs(Math.sin(t * 6)) + (fire >= 0 ? bellK(fire) * 0.2 : 0));
  R(A[0], -0.4 - point * 1.1 + Math.sin(t * 1.3) * 0.08, 0, 0.2); R(F[0], -0.5 + point * 0.3);
  R(A[1], -0.2 + Math.sin(t * 1.0 + 2) * 0.08, 0, -0.2); R(F[1], -0.6);
  const cl = one(rig.claw); if (cl) R(cl, 0, 0, Math.max(0, Math.sin(t * 2.2 + ph)) ** 8 * 0.4);
  fliesAnim(rig, c, base, 1);
  if (c.dead > 0) {
    const e = smooth(c.dead * 1.4);
    R(gun, 0.4 * e, 0, 0.12 * e); R(rig.torso, 0.7 * e, 0, 0.2 * e); R(rig.head, 0.4 * e, 0, 0);
    const W = rig.wheels || []; if (W[1]) shed(W[1], e, -0.3, -0.12, 0.08, 1.2 * e, 0, 1.45);
    inner.rotation.set(0.04 * e, 0, -0.14 * e); inner.position.set(0, (-0.04 * e - Math.max(0, c.dead - 1) * 0.3) * s, 0);
    return;
  }
  inner.rotation.set(0, 0, 0); inner.position.set(0, 0, (fire >= 0 ? keys(fire, [[0, 0], [0.32, 0], [0.36, -0.06], [0.7, 0], [1, 0]]) : 0) * s);
}

// ---------- the denizens ----------
/** four-legged beasts (rot-hound, bog-beast): a diagonal trot that becomes a bounding run, a lunging bite, a roll onto the flank */
function quad4(rig, inner, c, base, A) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.dead > 0 ? -1 : c.atk, k = c.moving ? 1 : 0;
  const L = rig.legs || [], Sh = rig.shins || [], g = t * (A.rate ?? 7) + ph, offs = [0, Math.PI, Math.PI * 0.85, Math.PI * 1.85];
  for (let i = 0; i < 4; i++) { const q = g + offs[i]; R(L[i], -Math.sin(q) * (A.amp ?? 0.5) * k, 0, 0); R(Sh[i], k * Math.max(0, Math.cos(q)) * 0.7 + 0.03); }
  let tx = Math.sin(g * 2) * 0.05 * k, hx = Math.sin(t * 1.1 + ph) * 0.05 - k * 0.1, hy = Math.sin(t * 0.5 + ph) * 0.35 * (1 - k), jaw = (A.pant ? 0.15 + 0.08 * Math.sin(t * 9 + ph) : 0.04), fwd = 0;
  if (a >= 0) { const b = bellK(a); hx += keys(a, [[0, 0], [0.35, -0.25], [0.55, 0.3], [1, 0]]); jaw = keys(a, [[0, jaw], [0.35, 0.6], [0.55, 0.05], [1, jaw]]); fwd = 0.12 * b; tx += 0.1 * b; }
  R(rig.torso, tx, Math.sin(g) * 0.04 * k, Math.sin(g) * 0.03 * k); R(rig.head, hx, hy, Math.sin(t * 0.7 + ph) * (A.tilt ?? 0.05)); R(rig.jaw, jaw);
  const tl = one(rig.tail); if (tl) R(tl, Math.sin(t * 2 + ph) * 0.1 - k * 0.2, Math.sin(t * (A.wag ?? 6) + ph) * (A.wagAmp ?? 0.35), 0);
  if (c.dead > 0) {
    const e = smooth(c.dead * 1.5);
    inner.rotation.set(0, 0, e * Math.PI / 2 * 0.9); inner.position.set(0, (e * 0.08 - Math.max(0, c.dead - 1) * 0.4) * s, 0);
    for (let i = 0; i < 4; i++) { R(L[i], -0.4 * e * (i < 2 ? 1 : -1), 0, 0); R(Sh[i], 0.2 * e); }
    R(rig.jaw, 0.35 * e);
    return;
  }
  inner.rotation.set(0, 0, 0); inner.position.set(0, k * Math.abs(Math.sin(g)) * (A.bound ?? 0.04) * s, fwd * s);
}
const houndAnim = (rig, inner, c, base) => quad4(rig, inner, c, base, { rate: 9, amp: 0.6, bound: 0.05, wag: 3, wagAmp: 0.2 });
const bogBeastAnim = (rig, inner, c, base) => quad4(rig, inner, c, base, { rate: 6, amp: 0.45, bound: 0.05, pant: true, wag: 11, wagAmp: 0.5, tilt: 0.25 });
/** the gut-burster: a waddle, the belly wobbling; it claws; dying, the belly swells and bursts. The stitched patient shambles, arms out */
function bursterAnim(rig, inner, c, base) {
  const bel = one(rig.belly), patient = !bel;
  bossBiped(rig, inner, c, base, {
    rate: patient ? 3.6 : 6.5, amp: patient ? 0.3 : 0.4, bend: 0.5, sway: patient ? 0.08 : 0.12, roll: patient ? 0.06 : 0.08, atk: 'claw',
    rest0: patient ? [-1.3, 0, 0.15] : [-0.2, 0, 0.3], f0: patient ? -0.2 : -0.4, rest1: patient ? [-1.2, 0, -0.15] : [-0.2, 0, -0.3], f1: patient ? -0.3 : -0.4,
    idle(P, c) { if (patient) { P.head[2] = 0.3 + Math.sin(c.t * 0.7) * 0.1; P.tor[0] += 0.1; P.jaw = 0.15 + 0.1 * Math.sin(c.t * 1.3); } },
    extra(rig, c) { if (bel) { const w = 1 + Math.sin(c.t * 7 + (c.phase || 0)) * 0.03 * (c.moving ? 1 : 0.3); bel.scale.set(w, 1 / w, w); bel.visible = true; } },
    death(rig, c) { if (bel) { const e = c.dead; bel.scale.setScalar(e < 0.25 ? 1 + e * 2.4 : 0.01); bel.visible = e < 0.25; } },
    lift: 0.08, dieRate: 1.6,
  });
}
/** the bog-crab: a sideways scuttle on six legs, claws raised and snapping; it pinches with the great claw */
function crabAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.dead > 0 ? -1 : c.atk, k = c.moving ? 1 : 0;
  (rig.legs || []).forEach((l, i) => { const q = t * 11 + ph + (i % 2) * Math.PI + Math.floor(i / 2) * 1.1; R(l, Math.sin(q) * 0.25 * k, Math.cos(q) * 0.2 * k, (i % 2 ? -1 : 1) * Math.max(0, Math.sin(q)) * 0.25 * k); });
  const C = rig.claws || [];
  const pinch = a >= 0 ? keys(a, [[0, 0], [0.35, 1], [0.55, -0.3], [1, 0]]) : 0;
  C.forEach((cl, i) => R(cl, -0.2 - (i === 1 ? pinch * 0.9 : 0) + Math.sin(t * 1.3 + i * 2 + ph) * 0.08, (i ? 1 : -1) * Math.sin(t * 0.8 + i) * 0.1, 0));
  R(rig.jaw, 0.1 + Math.max(0, Math.sin(t * 1.7 + ph)) ** 6 * 0.4 + (a >= 0 ? keys(a, [[0, 0], [0.35, 0.6], [0.55, 0], [1, 0]]) : 0));
  (rig.pincers || []).forEach((p) => R(p, 0.08 + Math.max(0, Math.sin(t * 2.1 + ph)) ** 6 * 0.4));
  R(rig.body, Math.sin(t * 22) * 0.02 * k, Math.sin(t * 0.6 + ph) * 0.15 * (1 - k), Math.sin(t * 11 + ph) * 0.04 * k);
  if (c.dead > 0) { const e = smooth(c.dead * 1.6); inner.rotation.set(0, 0, e * Math.PI * 0.95); inner.position.set(0, (e * 0.5 - Math.max(0, c.dead - 1) * 0.3) * s, 0); (rig.legs || []).forEach((l, i) => R(l, Math.sin(t * 20 + i) * 0.3 * (1 - clamp(c.dead - 0.5)), 0, 0)); return; }
  inner.rotation.set(0, 0, 0); inner.position.set(0, k * Math.abs(Math.sin(t * 11)) * 0.01 * s, (a >= 0 ? 0.08 * bellK(a) : 0) * s);
}
/** the maw-fish: a waddle on its fins, rocking; the lure bobs and glows; it gapes and lunges to swallow */
function fishAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.dead > 0 ? -1 : c.atk, k = c.moving ? 1 : 0;
  const L = rig.legs || [], g = t * 6 + ph;
  L.forEach((l, i) => R(l, -Math.sin(g + i * Math.PI) * 0.5 * k + Math.sin(t * 1.4 + i) * 0.05, 0, 0));
  const gape = a >= 0 ? keys(a, [[0, 0], [0.3, 1], [0.5, 1], [0.6, 0], [1, 0]]) : Math.max(0, Math.sin(t * 0.7 + ph)) ** 4 * 0.4;
  R(rig.jaw, 0.08 + gape * 0.75); R(rig.torso, -gape * 0.25 + Math.sin(g * 2) * 0.03 * k, 0, Math.sin(g) * 0.12 * k);
  const lu = one(rig.lure); if (lu) R(lu, Math.sin(t * 1.9 + ph) * 0.12, Math.sin(t * 1.1) * 0.15, 0);
  const tl = one(rig.tail); if (tl) R(tl, 0, Math.sin(t * 4 + ph) * (0.2 + k * 0.3), 0);
  if (c.dead > 0) { const e = smooth(c.dead * 1.5); inner.rotation.set(0, 0, e * Math.PI * 0.6); inner.position.set(0, -Math.max(0, c.dead - 1) * 0.3 * s, 0); R(rig.jaw, 0.6 * e); return; }
  inner.rotation.set(0, 0, 0); inner.position.set(0, k * Math.abs(Math.sin(g)) * 0.04 * s, (a >= 0 ? keys(a, [[0, 0], [0.4, 0.2], [0.6, 0], [1, 0]]) : 0) * s);
}
/** the leviathan: the coils undulate as it slithers, the head swaying high; it strikes with the jaws; dying, the head crashes down */
function leviathanAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.dead > 0 ? -1 : c.atk, k = c.moving ? 1 : 0;
  const T = rig.tail || [], sp = t * (k ? 4 : 1.2) + ph;
  T.forEach((seg, i) => R(seg, Math.sin(sp - i * 0.9) * 0.04, Math.sin(sp - i * 0.9) * (0.12 + k * 0.15), 0));
  (rig.legs || []).forEach((l, i) => R(l, -Math.sin(sp * 1.5 + i * Math.PI) * 0.4 * k, 0, 0));
  const strike = a >= 0 ? keys(a, [[0, 0], [0.3, -0.3], [0.5, 0.45], [1, 0]]) : 0;
  R(rig.torso, -0.05 + Math.sin(t * 0.8 + ph) * 0.04 - strike * 0.3, Math.sin(sp) * 0.1, 0);
  R(rig.head, strike + Math.sin(t * 1.1 + ph) * 0.06, Math.sin(t * 0.6 + ph) * 0.3 * (1 - k), Math.sin(t * 0.9) * 0.08);
  R(rig.jaw, 0.06 + (a >= 0 ? keys(a, [[0, 0], [0.3, 0.7], [0.5, 0.05], [1, 0]]) : Math.max(0, Math.sin(t * 0.5 + ph)) ** 6 * 0.4));
  if (c.dead > 0) { const e = smooth(c.dead * 1.2); R(rig.torso, 0.4 * e, 0, 0.3 * e); R(rig.head, 0.5 * e, 0, 0.3 * e); R(rig.jaw, 0.5 * e); inner.rotation.set(0, 0, 0.3 * e); inner.position.set(0, -Math.max(0, c.dead - 1) * 0.3 * s, 0); return; }
  inner.rotation.set(0, 0, 0); inner.position.set(0, 0, (a >= 0 ? keys(a, [[0, 0], [0.3, -0.05], [0.5, 0.15], [1, 0]]) : 0) * s);
}
/** the dummy: jerky, puppet-stepped motion, the jaw clacking, the head snapping round; it bashes with its mallet */
function dummyAnim(rig, inner, c, base) {
  const step = (x, n = 8) => Math.floor(x * n) / n;
  const c2 = { ...c, t: step(c.t, c.moving ? 10 : 4) };
  bossBiped(rig, inner, c2, base, {
    rate: 7, amp: 0.55, bend: 0.4, sway: 0.08, roll: 0.06, atk: 'swing', rest0: [-0.1, 0, 0.1], f0: -0.2, rest1: [-0.3, 0, -0.1], f1: -0.6, bob: 0.03,
    idle(P, c) { P.head[1] = Math.round(Math.sin(c.t * 0.9 + (c.phase || 0)) * 2) * 0.35; P.head[2] = Math.round(Math.sin(c.t * 0.6)) * 0.2; P.jaw = Math.max(0, Math.sin(c.t * 9)) > 0.5 ? 0.35 : 0.02; },
    lift: 0.05, dieRate: 2.2,
  });
}
/** the cauldron-bearer: a stooped trudge under the cauldron, steam rising */
function bearerAnim(rig, inner, c, base) {
  bossBiped(rig, inner, c, base, {
    rate: 5, amp: 0.34, bend: 0.6, sway: 0.04, atk: 'claw', rest0: [-0.2, 0, 0.1], f0: -1.2, rest1: [-0.2, 0, -0.1], f1: -1.2,
    idle(P) { P.tor[0] += 0.22; P.head[0] -= 0.25; },
    extra(rig, c) { const st = one(rig.puff); if (st) { const q = (c.t * 0.6 + (c.phase || 0)) % 1; st.position.y = st.userData.rest[4] + q * 0.08; st.scale.setScalar(0.7 + q * 0.6); st.visible = c.dead <= 0; } },
    lift: 0.1,
  });
}

// =====================================================================================
//  animation: the last four denizens
// =====================================================================================
/** the choir-warden: a stooped shuffle, the glaive's bell swinging; a two-handed sweep */
function wardenAnim(rig, inner, c, base) {
  bossBiped(rig, inner, c, base, {
    rate: 5, amp: 0.32, bend: 0.55, sway: 0.05, atk: 'swing', rest0: [-0.1, 0, 0.05], f0: -0.4, rest1: [-0.1, 0, -0.05], f1: -0.4,
    idle(P) { P.tor[0] += 0.1; P.head[0] -= 0.12; },
    extra(rig, c, base, P) { base.R(one(rig.weapon), Math.sin(c.t * 1.5 + (c.phase || 0)) * 0.04, 0, 0); P.a0 = P.a1; },
    lift: 0.1,
  });
}
/** the ringhand: a lurching stilt-walk, the coat-tails swinging; a jabbing thrust of the ring-pole */
function ringhandAnim(rig, inner, c, base) {
  bossBiped(rig, inner, c, base, {
    rate: 3.6, amp: 0.26, bend: 0.25, sway: 0.08, roll: 0.05, atk: 'thrust', rest0: [-0.1, 0, 0.05], f0: -0.5, rest1: [-0.1, 0, -0.05], f1: -0.5, bob: 0.03,
    idle(P, c) { P.tor[0] += 0.12; P.head[2] = Math.sin(c.t * 0.9 + (c.phase || 0)) * 0.1; },
    extra(rig, c, base, P, gait) { swingAll(rig.tails, c, base, 0.25 + (c.moving ? 0.2 : 0), 0.1); },
    lift: 0.15, dieRate: 1.2,
  });
}
/** the pop-up daemon: the box waddles; the daemon bobs on its spring and ducks; it pops up high to shoot and recoils */
function popAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, k = c.moving ? 1 : 0, a = c.dead > 0 ? -1 : c.atk;
  const L = rig.legs || [], Sh = rig.shins || [], g = t * 8 + ph;
  for (let i = 0; i < 2; i++) { const sg = i ? -1 : 1; R(L[i], -Math.sin(g) * sg * 0.5 * k, 0, 0); R(Sh[i], k * Math.max(0, Math.cos(g) * sg) * 0.6); }
  R(rig.body, 0, 0, Math.sin(g) * 0.08 * k + Math.sin(t * 1.1 + ph) * 0.02);
  let up = 1 + Math.sin(t * 3 + ph) * 0.08, tx = Math.sin(t * 2.2 + ph) * 0.06, ax = 0, kick = 0;
  if (a >= 0) { up = keys(a, [[0, 1], [0.3, 1.45], [0.45, 1.45], [0.55, 1.2], [1, 1]]); ax = keys(a, [[0, 0], [0.3, -0.15], [0.45, -0.15], [1, 0]]); kick = keys(a, [[0, 0], [0.45, 0], [0.5, -0.3], [0.8, 0], [1, 0]]); }
  const sp = one(rig.spring);
  if (sp) { sp.scale.set(1, Math.max(0.2, up), 1); R(sp, tx * 0.5, 0, Math.sin(t * 2.7 + ph) * 0.08); }
  const tor = rig.torso;
  if (tor) { tor.scale.set(1, 1 / Math.max(0.2, up), 1); R(tor, tx + kick, Math.sin(t * 0.7 + ph) * 0.4 * (1 - k), 0); }
  R(rig.head, Math.sin(t * 1.9 + ph) * 0.08, 0, Math.sin(t * 1.3 + ph) * 0.12); R(rig.jaw, 0.1 + Math.max(0, Math.sin(t * 2.5 + ph)) * 0.2 + (a >= 0 ? 0.25 * bellK(a) : 0));
  const AR = rig.arms || [], F = rig.forearms || [];
  R(AR[0], ax + kick, 0, 0); R(AR[1], ax + kick, 0, 0); R(F[0], 0); R(F[1], 0);
  const lid = one(rig.lid); if (lid) R(lid, Math.sin(t * 5 + ph) * 0.06 + (a >= 0 ? -0.2 * bellK(a) : 0), 0, 0);
  fliesAnim(rig, c, base, 1.2);
  if (c.dead > 0) {
    const e = smooth(c.dead * 1.8);
    if (sp) sp.scale.set(1, Math.max(0.15, 1 - e * 0.85), 1);
    if (tor) tor.scale.set(1, 1, 1);
    inner.rotation.set(0, 0, e * 0.5); inner.position.set(0, -Math.max(0, c.dead - 1) * 0.4 * s, 0);
    return;
  }
  inner.rotation.set(0, 0, 0);
  inner.position.set(0, k * Math.abs(Math.sin(g)) * 0.03 * s, 0);
}
/** the rot-spawn: the mass heaves and pulses, tentacles writhe in a crawling wave, eye-stalks sway; it lunges and bites */
function spawnAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, k = c.moving ? 1 : 0, a = c.dead > 0 ? -1 : c.atk;
  const T = rig.tentacles || [];
  T.forEach((n, i) => { const j = i % 6, tip = i >= 6, q = t * (k ? 7 : 2) + ph + j * 1.05; R(n, Math.sin(q) * (tip ? 0.35 : 0.22) * (0.4 + k), Math.cos(q * 0.7) * 0.15, Math.sin(q + 1) * (tip ? 0.25 : 0.12)); });
  (rig.stalks || []).forEach((n, i) => R(n, Math.sin(t * 1.3 + i * 2 + ph) * 0.25, Math.sin(t * 0.9 + i) * 0.3, Math.cos(t * 1.1 + i) * 0.2));
  const b = rig.body, pulse = 1 + Math.sin(t * 2.4 + ph) * 0.035;
  let lunge = 0, jaw = 0.1 + Math.max(0, Math.sin(t * 1.4 + ph)) * 0.2, hx = 0;
  if (a >= 0) { lunge = keys(a, [[0, 0], [0.35, -0.1], [0.55, 0.25], [1, 0]]); jaw = keys(a, [[0, 0.1], [0.35, 0.7], [0.55, 0.05], [1, 0.1]]); hx = keys(a, [[0, 0], [0.35, -0.25], [0.55, 0.2], [1, 0]]); }
  if (b) { b.scale.set(pulse, 2 - pulse, pulse); R(b, lunge * 0.4, Math.sin(t * 0.6 + ph) * 0.1, Math.sin(t * 3 + ph) * 0.04 * k); }
  R(rig.head, hx, 0, 0); R(rig.jaw, jaw);
  fliesAnim(rig, c, base, 1);
  if (c.dead > 0) {
    const e = smooth(c.dead * 1.5);
    if (b) b.scale.set(1 + e * 0.25, 1 - e * 0.55, 1 + e * 0.25);
    T.forEach((n) => R(n, -0.5 * e, 0, 0));
    inner.position.set(0, -Math.max(0, c.dead - 1) * 0.5 * s, 0);
    return;
  }
  inner.position.set(0, k * Math.abs(Math.sin(t * 7 + ph)) * 0.03 * s, lunge * 0.4 * s);
}

// =====================================================================================
//  PLAGUE MASS (the second correction, plague_style.md): a pass over every finished boss. Skin goes lumpy and blotched
//  (a craggy wart-and-tumour relief and a heavy feverish mottle in place of smooth noise), cloth is grimed harder, and the
//  trunk, head, limbs and beast bodies sprout weeping boils, tumours and crawling maggots on their true surfaces.
// =====================================================================================
const _pc = new THREE.Vector3();
function primCentre(q) {
  if (q.type === 2) _pc.set((q.p.a[0] + q.p.b[0]) / 2, (q.p.a[1] + q.p.b[1]) / 2, (q.p.a[2] + q.p.b[2]) / 2); else _pc.set(0, 0, 0);
  _pc.applyMatrix4(q.m);
  return [_pc.x, _pc.y, _pc.z];
}
function primSize(q) {
  const p = q.p, s = Math.cbrt(Math.abs(q.m.determinant())) || 1;
  switch (q.type) { case 0: return p.r * s; case 1: return Math.max(p.rx, p.ry, p.rz) * s; case 2: return Math.max(p.ra, p.rb) * s; default: return 0; }
}
const MASS_RIGS = new Set(['torso', 'head', 'body', 'arms', 'legs', 'belly', 'mhead', 'neck', 'heads', 'bodyF']);
function plagueMass(desc, seed, opt = {}) {
  const rnd = rng(seed), k = opt.k ?? 1;
  for (const n of desc.nodes || []) {
    const prims = flat(n.prims);
    if (!prims.length) continue;
    const skin = prims.filter((q) => q.op === 0 && q.hasCol && q.bKind === 0 && q.bAmp > 0);
    for (const q of skin) { q.bAmp = Math.max(q.bAmp * 2.4, 0.0055); q.bKind = 4; q.bFreq = Math.min(q.bFreq, 16); q.tAmp = Math.max(q.tAmp, 0.4); q.tFreq = Math.min(q.tFreq, 7); }
    for (const q of prims) if (q.op === 0 && q.bKind === 5) q.tAmp = Math.max(q.tAmp, 0.28);
    if (!MASS_RIGS.has(n.rig) || skin.length < 2) continue;
    // the skin's extent: boils sized to it
    const cs = skin.map(primCentre), c = cs.reduce((a, b) => add3(a, mul3(b, 1 / cs.length)), [0, 0, 0]);
    const big = skin.reduce((m, q) => Math.max(m, primSize(q)), 0);
    if (big < 0.03) continue;
    const df = distanceField(prims), R0 = big * 2.5;
    const surf = (d) => {
      let lo = 0, hi = 0.01;
      const at = (t) => df(c[0] + d[0] * t, c[1] + d[1] * t, c[2] + d[2] * t);
      if (at(0) > 0) return null;
      while (at(hi) < 0 && hi < R0 * 2) { lo = hi; hi *= 1.4; }
      if (at(hi) < 0) return null;
      for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (at(m) < 0) lo = m; else hi = m; }
      const q = add3(c, mul3(d, hi)), e = 0.002;
      return [q, norm3([df(q[0] + e, q[1], q[2]) - df(q[0] - e, q[1], q[2]), df(q[0], q[1] + e, q[2]) - df(q[0], q[1] - e, q[2]), df(q[0], q[1], q[2] + e) - df(q[0], q[1], q[2] - e)])];
    };
    const skinCol = skin[0].col, lumpQ = (s0) => S.sphere(s0).color(skinCol).bump(0.004, 16, 'rock').tint(0.4, 7).pbr(0.55);
    const nb = Math.round((n.rig === 'head' || n.rig === 'mhead' ? 5 : n.rig === 'arms' || n.rig === 'legs' ? 3 : 12) * k * (opt.boils ?? 1));
    const r0 = clamp(big * 0.12, 0.008, 0.05);
    for (let i = 0; i < nb; i++) {
      const d = norm3([rnd() * 2 - 1, rnd() * 2 - 1.2, rnd() * 2 - 0.6]), hit = surf(d);
      if (!hit) continue;
      const [q, nn] = hit, r = r0 * (0.6 + rnd() * 0.9);
      if (i % 4 === 3) { n.prims.push(lumpQ(r * 1.6).at(...add3(q, mul3(nn, -r * 0.5))).blend(r)); continue; }
      if (i % 4 === 2) { n.prims.push(S.sphere(r * 1.6).at(...q).color(0x8a3a30).paint(r * 0.5), S.sphere(r * 0.8).at(...q).color(0x2a100c).pbr(0.2).cut(r * 0.3)); continue; }
      n.prims.push(S.sphere(r * 1.8).at(...q).color(0x8a3a28).paint(r * 0.6));
      n.prims.push(S.sphere(r).at(...add3(q, mul3(nn, r * 0.3))).color(rnd() < 0.5 ? 0xd0c048 : 0xb8c040).pbr(0.14).blend(r * 0.6));
    }
    // fever blotches, bruise to bile
    for (let i = 0; i < Math.round(nb * 0.8); i++) {
      const hit = surf(norm3([rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1]));
      if (hit) n.prims.push(S.sphere(r0 * (2 + rnd() * 2.5)).at(...hit[0]).color([0x8a4a5a, 0x9aa040, 0x6a3a4a, 0xa8a050][i % 4]).tint(0.3, 30).paint(r0 * 1.2));
    }
    // maggots crawling out of the trunk's sores (close levels)
    if (n.rig === 'torso' || n.rig === 'body' || n.rig === 'belly') for (let i = 0; i < Math.round(6 * k); i++) {
      const hit = surf(norm3([rnd() * 2 - 1, rnd() * 1.4 - 1, rnd() + 0.2]));
      if (!hit) continue;
      const [q, nn] = hit, L = r0 * 2.2, t = norm3([nn[1] - nn[2], nn[2] - nn[0], nn[0] - nn[1]]);
      n.hard.push(orient(H.capsule(r0 * 0.38, L, 6), add3(q, mul3(nn, r0 * 0.25)), t).color(0xe0d8b0).pbr(0.35).shade((x, y, z) => (Math.sin(y * 260 / L) > 0.5 ? rgb(0xb8a878) : null)).lod(0));
    }
  }
  return desc;
}

// =====================================================================================
//  exports
// =====================================================================================
const guard = (fn) => (def, o) => {
  const desc = fn(def || {}, o && typeof o === 'object' ? o : {});
  if (desc && typeof desc.kind === 'string' && desc.kind.startsWith('cboss.')) plagueMass(desc, hashStr(((def && def.id) || desc.kind) + ':mass'), MASS_OPT[desc.kind] || {});
  return desc;
};
// per-boss weight of the plague pass (k scales boil counts; the big beasts take more)
const MASS_OPT = { 'cboss.mange': { k: 1.6 }, 'cboss.gutrot': { k: 1.4 }, 'cboss.chef': { k: 1.2 }, 'cboss.bobo': { k: 1.1 }, 'cboss.fester': { k: 0.8 }, 'cboss.choir': { k: 0.8 } };
const ALL = { barkerBrute, madameMucus, gigglesPiper, carnivalAcrobat, chefBoils, boboClown, pussKnuckle, ringmasterMorbidus, campanologist, festerglut, conjoinedChoir, stitchwright, docSawbones, nurseGangrene, mamaMange, sloshBelly, barnacleBile, rotHound, bogBeast, gutBurster: (d, o) => gutBurster(d, o), rotPatient, bogCrab, mawFish, swampLeviathan, ventDummy, cauldronBearer, choirWarden, ringhand, popDaemon, rotSpawn };
export const bodies = Object.fromEntries(Object.entries(ALL).map(([k, f]) => [k, guard(f)]));
// every animator gets R / P that accept a missing node or a list (a rig key that is a list, or absent at some detail level), and a
// failure in one model's pose never throws into the render loop (it is reported once, as info)
const _safeBases = new WeakMap();
function safeBase(base) {
  let sb = _safeBases.get(base);
  if (!sb) { sb = { ...base, R: (o, ...a) => { o = one(o); if (o && o.userData) base.R(o, ...a); }, P: (o, ...a) => { o = one(o); if (o && o.userData) base.P(o, ...a); } }; _safeBases.set(base, sb); }
  return sb;
}
let _animFailed = false;
const guardAnim = (fn, kind) => (rig, inner, c, base) => {
  try { fn(rig || {}, inner, c, safeBase(base)); }
  catch (err) { if (!_animFailed) { _animFailed = true; console.info(`[carnivalBosses] ${kind} animator failed`, err?.message || err); } }
};
const RAW_ANIMATORS = { 'cboss.gutrot': gutrotAnim, 'cboss.mucus': mucusAnim, 'cboss.giggles': gigglesAnim, 'cden.acrobat': acrobatAnim, 'cboss.chef': chefAnim, 'cboss.bobo': boboAnim, 'cboss.puss': pussAnim, 'cboss.morbidus': morbidusAnim, 'cboss.campan': campanAnim, 'cboss.fester': festerAnim, 'cboss.choir': choirAnim, 'cboss.stitch': stitchAnim, 'cboss.sawbones': sawbonesAnim, 'cboss.nurse': nurseAnim, 'cboss.mange': mangeAnim, 'cboss.slosh': sloshAnim, 'cboss.barnacle': barnacleAnim,
  'cden.hound': houndAnim, 'cden.bogbeast': bogBeastAnim, 'cden.burster': bursterAnim, 'cden.crab': crabAnim, 'cden.fish': fishAnim, 'cden.leviathan': leviathanAnim, 'cden.dummy': dummyAnim, 'cden.bearer': bearerAnim, 'cden.warden': wardenAnim, 'cden.ringhand': ringhandAnim, 'cden.pop': popAnim, 'cden.spawn': spawnAnim };
export const animators = Object.fromEntries(Object.entries(RAW_ANIMATORS).map(([k, f]) => [k, guardAnim(f, k)]));
