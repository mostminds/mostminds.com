// Plague lords: the greater daemons, heralds and mortal champions of Morbus, the festering gardens.
//
//   bodies.rotGrandsire(def, o)   colossal sagging bloat robed in folds of its own skin, branching antlers, a tusked
//                                 pink-gummed grin; the belly split into a fanged maw of purple guts and groping
//                                 tentacles; a notched rusted greatsword in the right fist, chains of skulls in the left;
//                                 glowing pustules, mites clinging on, a swarm of flies                   'plague.grandsire'
//   bodies.poxHerald(def, o)      the plague-carnival's crier: hunched, one-eyed, horned through a two-coloured jester hood;
//                                 a banner frame on his back, a hand-bell fuming miasma in the left fist, a corroded rune
//                                 bladesword in the right; abdomen packed with fly larvae                  'plague.herald'
//   bodies.gutPiper(def, o)       manic three-faced jester daemon in harlequin motley and a ruff, crowned over his cap of
//                                 three bell-tipped flops, guts spilling under his hem, playing bagpipes of a wheezing
//                                 gut-sac                                                                  'plague.piper'
//   bodies.blightTallier(def, o)  crooked many-mouthed daemon clerk in a battered top hat and striped waistcoat: a ledger
//                                 tray on his belly unrolls a flayed-skin scroll to the ground; quill left, whip right  'plague.tallier'
//   bodies.mouldLord(def, o)      towering mortal champion in pitted green-bronze baroque plate fused to swollen flesh,
//                                 branching antlers, a pus-dripping greataxe (o.weapon 'hammer': rusted warhammer) 'plague.lord'
//   bodies.mireSorcerer(def, o)   MOUNTED: a bloated hooded sage on a rotting throne hung with potion flasks, on the back
//                                 of a giant rot-snail: a spiral shell with a dead tree growing from it, eye-stalks, a
//                                 toothed maw; the sage holds a mushroom staff that belches spore-fog       'plague.sorcerer'
//
// Options (every one optional; colours are hex numbers):
//   all     skin, glow (bile / miasma / spore colour), scale (handled by models.js)
//   rotGrandsire   belly, guts (the purple of the belly maw), metal (rusted iron of sword and chains), size (growth over
//                  ogre size, default 2.4: he stands about 3.9 tall to the antler tips at scale 1, the size-3 hero he is)
//   poxHerald      metal (sword), cloth (loin rag), hood, hood2 (the hood's two halves), banner
//   gutPiper       cloth, cloth2, cloth3 (the three colours of the motley), sac (gut-sac colour), ruff
//   blightTallier  scroll (flayed-skin colour), metal (monocle, inkpot, buttons), hat, cloth, cloth2 (waistcoat stripes)
//   mouldLord      armor (bronze), trim (verdigris), cloth (cloak), weapon: 'axe' (default) | 'hammer'
//   mireSorcerer   cloth (robe), skin (the sage), wood (staff), snail (the snail's flesh), shell, throne
//
// Authoring convention (chaosbeasts.js / titans.js): one rest-pose space, Y up, facing +Z, feet on y = 0, an adult man
// stands 1.0 tall; every node records the point it pivots about (`o`) and finish() moves its pieces into node space.
// Each is authored at about man height (1.15 - 1.7 tall with horns, antlers and banner) except the grandsire, built at
// his true size (about 3.9 tall, 2.4 wide), and the sorcerer's snail (about 2.4 long, 2.5 to the tree top; the roster
// scales it 1.5); the roster's scale fine-tunes them.
// Triangle budget (high preset, LOD0): grandsire <= 80k, the mounted sorcerer <= 60k, the others <= 35k. Fine detail
// (teeth, rivets, cords, flies) sits on .lod(0) / .lod(1).
//
// Rig keys: the stock ones (torso, head, jaw, legs[2], shins[2], arms[2], forearms[2], weapon) where they exist, plus
//   flies        a cloud of flies that circles (every body)
//   guts         grandsire: the loops of gut spilling over the maw's lower lip (sway)
//   tentacles    grandsire: four toothed tentacles groping out of the belly maw (writhe; lash out on the attack)
//   flail        grandsire: the bundle of skull chains hung from the left fist (swings)
//   bile         grandsire: a stream of bile from the mouth; hidden unless vomiting
//   larvae       herald: larvae wriggling out of the abdomen window
//   handbell     herald: the hand-bell in the left fist (shakes as he rings it)
//   miasma       herald: the cloud round the hand-bell's mouth (swells when casting)
//   banner       herald: the banner cloth on the frame on his back (sways)
//   bag          piper: the gut-sac with its drones, blowpipe and chanter (inflates / squeezes)
//   puffs        piper: the gas the drones puff; hidden unless playing hard
//   flops        piper: the three bell-tipped points of the jester cap (wobble)
//   whip         tallier: five lash segments, handle to tip (crack in a wave)
//   tongue       tallier: the belly-mouth's tongue (wags)
//   cape         mould lord: the mouldy cloak (sways)
//   sorcerer (mounted; no legs keys): body (the snail's foot with shell, tree and throne), tail[1] (the rear of the foot),
//                mhead, mjaw (the snail's head and lower lip), stalks[2] (eye-stalks); the sage keeps torso, head,
//                arms[2], forearms[2], weapon (the staff) and spores (the fog at the staff head; hidden unless belching)
//
// userData.actions (fx.act(model, name, dur) calls fn(k 0..1)): installed on first animation.
//   grandsire  'bile' (vomits a bile stream), 'laugh'      herald  'miasma' (rings the bell overhead)      piper  'pipe'
//   tallier    'tally' (scribbles in a frenzy), 'whip'     mould lord  'roar'    sorcerer  'spores'
import * as THREE from 'three';
import { S, H, rgb, noise3 } from '../sculpt.js';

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
const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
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
/** a plain box (12 triangles) for small crisp details */
const slab = (w, h, d) => H.geo(cached(`slab${w}:${h}:${d}`, () => new THREE.BoxGeometry(w, h, d)));
const orientAll = (list, origin, yDir, zHint) => list.map((q) => orient(q, origin, yDir, zHint));
/** tapered capsule from a to b whose local Y follows the bone */
function bone(a, b, ra, rb = ra, zHint) { return orient(S.capsule([0, 0, 0], [0, len3(sub3(b, a)), 0], ra, rb), a, sub3(b, a), zHint); }
const geoCache = new Map();
function cached(key, make) { if (!geoCache.has(key)) geoCache.set(key, make()); return geoCache.get(key); }
/** a point on an ellipsoid (centre c, radii r): u = round from the front (+ toward +X), v = -1 (bottom) .. 1 (top) */
function onEll(c, r, u, v, lift = 0) {
  const cv = Math.cos(v * Math.PI / 2), sv = Math.sin(v * Math.PI / 2), d = [Math.sin(u) * cv, sv, Math.cos(u) * cv];
  return { p: [c[0] + r[0] * d[0] * (1 + lift), c[1] + r[1] * d[1] * (1 + lift), c[2] + r[2] * d[2] * (1 + lift)], n: norm3([d[0] / r[0], d[1] / r[1], d[2] / r[2]]) };
}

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
    if (n.detail) out.detail = n.detail;
    if (n.minRes) out.minRes = n.minRes;
    return out;
  });
}
function rigOf() {
  const nodes = [];
  const N = (name, parent, o, extra) => { const n = node(name, parent, o, extra); nodes.push(n); return n; };
  N.nodes = nodes;
  return N;
}

/** scale a whole world-space node list about the origin (keeps the sculpt resolution per model) */
function scaleNodes(nodes, u) {
  for (const n of nodes) {
    n.o = mul3(n.o, u); if (n.pos) n.pos = mul3(n.pos, u);
    for (const p of flat(n.prims)) p.scale(u);
    for (const h of flat(n.hard)) h.scale(u);
    n.detail = (n.detail ?? 1) / u; if (n.minRes) n.minRes /= u;
  }
}
/** grow a node's pieces (and its pivot) by f about point c */
function scaleAbout(n, c, f) {
  for (const q of [...flat(n.prims), ...flat(n.hard)]) q.at(-c[0], -c[1], -c[2]).scale(f).at(c[0], c[1], c[2]);
  n.o = add3(c, mul3(sub3(n.o, c), f));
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
const spike = (base, dir, len, r, color, toward = [0, 0, 1], hook = 0.3, flatX = 1) => orient(claw(len, r, color, hook, flatX), base, dir, toward);

/** a horn: tapering ringed tube plus a plain core for distance; opt.broken caps it blunt */
function horn(pts, r0, cols, opt = {}) {
  const n = opt.rings ?? 16, radii = [], tipR = opt.broken ? 0.45 : 0.04;
  for (let i = 0; i <= n; i++) {
    const t = i / n, taper = Math.pow(1 - t, opt.pow ?? 0.8) * (1 - tipR) + tipR;
    radii.push(r0 * taper * (1 + (opt.ripple ?? 0.12) * (i % 2 ? -1 : 0.6) * (1 - t * 0.75)));
  }
  const a = rgb(cols[0]), b = rgb(cols[1] ?? cols[0]), c = rgb(cols[2] ?? cols[1] ?? cols[0]);
  const base = pts[0], end = pts[pts.length - 1], L = len3(sub3(end, base)) || 1;
  const shade = (x, y, z) => { const t = clamp(len3(sub3([x, y, z], base)) / L); return t < 0.5 ? mixRgb(a, b, t * 2) : mixRgb(b, c, (t - 0.5) * 2); };
  const out = [
    H.tube(pts, radii, n * 2, 7).shade(shade).color(cols[1] ?? cols[0]).pbr(opt.rough ?? 0.5, 0).lod(1),
    H.tube(pts, [r0 * 0.85, r0 * 0.6, r0 * Math.max(0.3, tipR), r0 * tipR * 0.9], 5, 5).shade(shade).color(cols[1] ?? cols[0]).pbr(opt.rough ?? 0.5, 0).from(2),
  ];
  if (opt.broken) out.push(orient(H.cyl(r0 * tipR * 0.9, r0 * tipR, r0 * 0.12, 7).color(tone(cols[2] ?? cols[1], 0, -0.1, -0.2)).pbr(0.8), end, sub3(end, pts[pts.length - 2])).lod(1));
  return out;
}

/** eyeball looking along +Z. look: { iris, rim, pupil, white, glow, slit, veins } */
function eyeball(r, look = {}) {
  const iris = rgb(look.iris ?? 0xd8c040), rim = rgb(look.rim ?? 0x6a4a10), pupil = rgb(look.pupil ?? 0x080606), white = rgb(look.white ?? 0xc8c098), vein = rgb(0x9a2a1a);
  const slit = !!look.slit, veins = look.veins ?? 0.5;
  const h = H.sphere(1, 18).shade((x, y, z) => {
    if (z < -0.2) return white;
    const d = Math.hypot(x, y);
    if (slit ? (Math.abs(x) < 0.1 * (1.15 - Math.abs(y) * 0.9) && Math.abs(y) < 0.5 && z > 0.6) : d < 0.26 && z > 0.6) return pupil;
    if (d < 0.6 && z > 0.5) return mixRgb(iris, rim, clamp((d - 0.26) / 0.34));
    return noise3(x * 7, y * 7, z * 7) > 1 - veins * 0.5 ? mixRgb(white, vein, 0.7) : white;
  }).color(look.white ?? 0xc8c098).pbr(0.1, 0).scale(r);
  if (look.glow) h.glow(look.glow);
  return h;
}
const eyeAt = (p, dir, r, look, lod = 2) => orient(eyeball(r, look).rot(-90, 0, 0), p, dir).lod(lod);
const glowEye = (p, r, color, g = 1.6) => H.sphere(r, 10).at(p[0], p[1], p[2]).color(color).glow(g).pbr(0.3);

/** prims for a small skull facing `dir` at p (radius r) */
function skull(p, r, dir = [0, 0, 1], up = [0, 1, 0], color = 0xd8cdb0) {
  const e = frameEuler(up, dir), place = (q) => q.rot(e[0], e[1], e[2]).at(p[0], p[1], p[2]);
  const b = (q) => place(q.color(color).pbr(0.55).tint(0.14, 40));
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
/** a hanging bell (open end down) at p */
function bell(p, r, color) {
  return [
    H.lathe([[0.001, r * 1.25], [r * 0.35, r * 1.2], [r * 0.6, r * 0.9], [r * 0.7, r * 0.3], [r, -r * 0.05], [r * 0.92, -r * 0.1], [r * 0.6, r * 0.25], [r * 0.5, r * 0.85], [0.001, r * 1.05]], 10)
      .at(p[0], p[1] - r * 1.25, p[2]).color(color).pbr(0.75, 0.55).shade((x, y, z) => (noise3(x * 90 / r * 0.035, y * 90 / r * 0.035, z * 90 / r * 0.035) > 0.6 ? 0x5a3a1c : null)),
    H.sphere(r * 0.22, 6).at(p[0], p[1] - r * 1.25, p[2]).color(0x3a2a1a).pbr(0.6, 0.5).lod(1),
  ];
}
/** chain of links from a to b */
function chain(a, b, r = 0.02, color = 0x3a3430, lod = 2) {
  const L = len3(sub3(b, a)), n = Math.max(2, Math.round(L / (r * 2.4))), out = [];
  for (let i = 0; i < n; i++) {
    const c = lerp3(a, b, (i + 0.5) / n);
    out.push(orient(H.torus(r, r * 0.32, 8, 5).scale(0.75, 1.25, 1).rot(0, i % 2 ? 90 : 0, 0), c, sub3(b, a)).color(color).pbr(0.7, 0.6).lod(lod));
  }
  out.push(H.cyl(r * 0.3, r * 0.3, L, 5).rot(0, 0, 0).at(0, L / 2, 0).color(color).pbr(0.7, 0.6).from(lod + 1));
  orient(out[out.length - 1], a, sub3(b, a));
  return out;
}
/** a drip of fluid hanging from p: thread and bead */
function drip(p, len, color, w = 0.006, glow = 0) {
  const t = H.tube([p, add3(p, [0.002, -len * 0.55, 0.002]), add3(p, [0, -len, 0])], [w, w * 0.55, w * 0.9], 6, 5).color(color).pbr(0.08);
  const b = H.sphere(w * 1.5, 7).scale(1, 1.3, 1).at(p[0], p[1] - len - w * 0.6, p[2]).color(color).pbr(0.06);
  if (glow) { t.glow(glow); b.glow(glow); }
  return [t.lod(1), b.lod(1)];
}
/** a weeping boil at p (surface normal n), radius r */
function boil(part, p, n, r, C, weep = 0) {
  part.prims.push(S.sphere(r * 1.7).at(...p).color(C.boilR ?? 0x9a3a2a).paint(r * 0.6));
  part.prims.push(S.sphere(r).at(...add3(p, mul3(n, r * 0.3))).color(C.pus ?? 0xd8c048).pbr(0.14).blend(r * 0.6));
  part.hard.push(H.sphere(r * 0.3, 6).at(...add3(p, mul3(n, r * 1.18))).color(0xf4eab0).pbr(0.06).lod(0));
  if (weep) part.hard.push(...drip(add3(p, mul3(n, r * 0.9)), weep, C.pus ?? 0xd8c048, r * 0.22));
}
/** an open sore: a dark wet pit with a raw rim */
function sore(part, p, r, C) {
  part.prims.push(S.sphere(r * 1.5).at(...p).color(C.raw ?? 0x8a3a30).paint(r * 0.5));
  part.prims.push(S.sphere(r * 0.75).at(...p).color(C.pit ?? 0x3a1410).pbr(0.2).cut(r * 0.3));
}
/** a mushroom standing on p along dir: stalk height h, cap radius cr */
function mushroom(p, dir, h, cr, cap, spot = null, lod = 1) {
  return [
    orient(H.cyl(cr * 0.26, cr * 0.36, h, 7).at(0, h / 2, 0).color(0xd8d0b4).pbr(0.8), p, dir).lod(lod),
    orient(H.lathe([[0.001, h + cr * 0.55], [cr * 0.5, h + cr * 0.5], [cr * 0.9, h + cr * 0.2], [cr, h - cr * 0.05], [cr * 0.3, h], [0.001, h]], 10).color(cap).pbr(0.55)
      .shade(spot ? (x, y, z) => (noise3(x * 4 / cr, y * 4 / cr, z * 4 / cr) > 0.66 ? spot : null) : null), p, dir).lod(lod),
  ];
}
/** a length of gut: a glossy sausage-chain tube through pts */
function gut(pts, r, color, lod = 99) {
  const nseg = Math.max(6, pts.length * 4), radii = [];
  for (let i = 0; i <= nseg; i++) radii.push(r * (i % 2 ? 0.78 : 1.0) * (0.92 + 0.16 * Math.sin(i * 1.7)));
  const c = rgb(color), d = rgb(tone(color, -0.02, 0.05, -0.16)), v = rgb(0x6a2a3a);
  const sh = (x, y, z) => { const n = noise3(x * 60, y * 60, z * 60); return n > 0.72 ? v : mixRgb(c, d, n); };
  const h = H.tube(pts, radii, nseg * 3, 8).shade(sh).color(color).pbr(0.16).lod(Math.min(lod, 1));
  if (lod < 2) return h;
  return [h, H.tube(pts, r * 0.9, pts.length * 2, 5).shade(sh).color(color).pbr(0.16).from(2)];
}
/** flies circling a point: a node of tiny bodies and wings (close views only) */
function flyCloud(N, parent, center, R, n, rnd, size = 0.01, H0 = 0.25) {
  const f = N('flies', parent, center, { rig: 'flies', detail: 1 });
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2, rr = R * (0.55 + rnd() * 0.5), y = (rnd() - 0.5) * H0;
    const p = [center[0] + Math.cos(a) * rr, center[1] + y, center[2] + Math.sin(a) * rr], s = size * (0.8 + rnd() * 0.4);
    f.hard.push(H.sphere(s, 5).scale(1, 0.8, 1.5).rot(0, -a / DEG, 0).at(...p).color(0x14160c).pbr(0.3, 0.2).lod(0));
    for (const sx of [1, -1]) f.hard.push(H.sheet(s * 1.7, s * 0.9, 1, 1).rot(-90, 0, sx * 25).at(sx * s * 0.95, s * 0.45, -s * 0.2).rot(0, -a / DEG, 0).at(...p).color(0xb8c0b0).pbr(0.15).lod(0));
  }
  return f;
}
/** a small round mite-imp (for the grandsire's shoulders): prims at p, facing dir */
function mite(p, r, C, dir = [0, 0, 1]) {
  const e = frameEuler([0, 1, 0], dir), place = (q) => q.rot(e[0], e[1], e[2]).at(p[0], p[1], p[2]);
  const out = [
    place(S.sphere(r).color(C.mite).bump(r * 0.05, 4 / r, 'noise').tint(0.2, 2 / r).pbr(0.5).blend(r * 0.3)),
    place(S.ellipsoid(r * 0.75, r * 0.12, r * 0.4).at(0, -r * 0.2, r * 0.7).color(0x3a1410).cut(r * 0.08)),
    place(S.ellipsoid(r * 0.55, r * 0.05, r * 0.3).at(0, -r * 0.26, r * 0.72).color(0xe0d8b0).blend(r * 0.03)),
  ];
  for (const sx of [1, -1]) {
    out.push(place(S.sphere(r * 0.2).at(sx * r * 0.38, r * 0.25, r * 0.82).color(0xe8d040).pbr(0.1).blend(r * 0.05)));
    out.push(place(S.capsule([sx * r * 0.8, -r * 0.1, r * 0.2], [sx * r * 1.15, -r * 0.5, r * 0.5], r * 0.2, r * 0.14).color(C.mite).blend(r * 0.12)));
  }
  out.push(place(S.capsule([r * 0.2, r * 0.8, 0], [r * 0.35, r * 1.25, -r * 0.1], r * 0.16, r * 0.04).color(0x6a5a3a).blend(r * 0.1)));
  return out;
}

/**
 * A two-bone leg. pts = [hip, knee, ankle, ground] on the +X side; sx mirrors. radii = [hip, knee, ankle].
 * foot: { kind: 'claw' | 'pillar' | 'paw', len, w, toes, clawLen, claw, col, spread }.
 */
function addLeg(N, nm, parent, sx, pts, radii, sk, opt = {}) {
  const X = sideX(sx), [J, K, A, F] = pts.map(X);
  const up = N(`leg${nm}`, parent, J, { rig: 'legs', detail: opt.detail ?? 1, minRes: opt.minRes });
  const lo = N(`shin${nm}`, `leg${nm}`, K, { rig: 'shins', detail: opt.detail ?? 1, minRes: opt.minRes });
  const m = opt.muscle ?? 1.2;
  up.prims.push(sk(S.capsule(J, K, radii[0], radii[1])));
  up.prims.push(sk(S.ellipsoid(radii[0] * m, radii[0] * m * 1.2, radii[0] * m * 1.15).at(...lerp3(J, K, 0.3)).blend(0.04)));
  up.prims.push(sk(S.sphere(radii[1] * 1.08).at(...K).blend(0.02)));
  lo.prims.push(sk(S.sphere(radii[1] * 1.02).at(...K)));
  lo.prims.push(sk(S.capsule(K, A, radii[1], radii[2]).blend(0.02)));
  lo.prims.push(sk(S.ellipsoid(radii[1] * 0.95, radii[1] * 1.3, radii[1] * 1.05).at(...add3(lerp3(K, A, 0.28), [0, 0, -radii[1] * 0.25])).blend(0.03)));
  const ft = opt.foot ?? {}, fl = ft.len ?? radii[2] * 2.6, fw = ft.w ?? radii[2] * 1.5, fc = ft.col ?? null;
  const skf = (q) => (fc != null ? sk(q).color(fc) : sk(q));
  if (ft.kind === 'pillar') {
    lo.prims.push(skf(S.capsule(A, F, radii[2], fw).blend(0.02)));
    lo.prims.push(skf(S.cyl(fw * 1.02, fw * 0.5, fw * 0.25).at(F[0], fw * 0.25, F[2]).blend(0.03)));
  } else {
    lo.prims.push(skf(S.capsule(A, add3(F, [0, fw * 0.55, 0]), radii[2], fw * 0.75).blend(0.02)));
    lo.prims.push(skf(S.ellipsoid(fw, fw * 0.55, fl * 0.5).at(F[0], fw * 0.5, F[2] + fl * 0.3).blend(0.025)));
    const nt = ft.toes ?? 3, cl = ft.clawLen ?? fl * 0.4;
    for (let i = 0; i < nt; i++) {
      const a = (i - (nt - 1) / 2) * (ft.spread ?? 0.42), d = [Math.sin(a), 0, Math.cos(a)];
      const tb = [F[0] + d[0] * fl * 0.5, fw * 0.36, F[2] + fl * 0.3 + d[2] * fl * 0.5];
      lo.prims.push(skf(S.capsule([F[0] + d[0] * fl * 0.1, fw * 0.4, F[2] + fl * 0.25], tb, fw * 0.36, fw * 0.3).blend(0.012)));
      if (cl > 0.002) lo.hard.push(spike(add3(tb, [0, fw * 0.05, fw * 0.1]), [d[0], -0.25, d[2]], cl, cl * 0.26, ft.claw ?? 0x1c1814, [0, -1, 0], 0.35).lod(1));
    }
  }
  return { up, lo, J, K, A, F };
}
/** an arm: upper arm and forearm nodes from shoulder Sp, elbow El, wrist Wr (already sided); radii [shoulder, elbow, wrist] */
function addArm(N, nm, parent, Sp, El, Wr, radii, sk, opt = {}) {
  const up = N(`arm${nm}`, parent, Sp, { rig: 'arms', detail: opt.detail ?? 1.1, minRes: opt.minRes ?? 30 });
  up.prims.push(sk(S.capsule(Sp, El, radii[0], radii[1])), sk(S.sphere(radii[0] * 1.12).at(...Sp).blend(0.03)), sk(S.ellipsoid(radii[0] * 0.95, radii[0] * 1.3, radii[0] * 1.0).at(...lerp3(Sp, El, 0.42)).blend(0.03)));
  const fo = N(`fore${nm}`, `arm${nm}`, El, { rig: 'forearms', detail: opt.detail ?? 1.1, minRes: opt.minRes ?? 30 });
  fo.prims.push(sk(S.sphere(radii[1] * 1.02).at(...El)), sk(S.capsule(El, Wr, radii[1], radii[2]).blend(0.015)), sk(S.ellipsoid(radii[1] * 1.05, radii[1] * 1.25, radii[1] * 1.0).at(...lerp3(El, Wr, 0.3)).blend(0.03)));
  return { up, fo };
}
/** a hand at the wrist Wr closing round a grip at g (fist), or splayed (open) toward dir */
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
    // knuckles wrapped round the grip
    for (let i = 0; i < nf; i++) {
      const s = (i - (nf - 1) / 2) * r * 0.52, q = add3(add3(g, mul3(opt.axis ?? [0, 1, 0], s)), mul3(d, r * 0.15));
      part.prims.push(sk(S.sphere(r * 0.36).at(...q).blend(r * 0.22)));
      if (opt.nail) part.hard.push(spike(add3(q, mul3(d, r * 0.25)), add3(mul3(d, -0.3), [0, -0.6, 0]), r * 0.45, r * 0.12, opt.nail, [0, -1, 0], 0.3).lod(1));
    }
    part.prims.push(sk(S.ellipsoid(r * 0.32, r * 0.32, r * 0.55).at(...add3(palm, mul3(side, r * 0.7))).blend(r * 0.25)));   // thumb
  }
}

// ---------- animation helpers ----------
const one = (x) => (Array.isArray(x) ? x[0] : x);
const bellK = (k) => Math.sin(clamp(k) * Math.PI);
/** fx.act hooks: action(k) stores { name, k } on the rig; the animator layers that pose on its next frame */
function useActions(inner, rig, names) {
  if (rig._acts || !inner || !inner.parent) return;
  rig._acts = true;
  const A = inner.parent.userData.actions || (inner.parent.userData.actions = {});
  for (const nm of names) A[nm] = (k) => { rig.act = k >= 1 ? null : { name: nm, k: clamp(k) }; };
}
const actK = (rig, name) => (rig.act && rig.act.name === name ? rig.act.k : -1);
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
  base.P(f, 0, Math.sin(c.t * 3.1 + (c.phase || 0)) * 0.02, 0);
}
/** topple backwards (or as fx.death turns it) and rest `lift` above the ground; sink once long dead */
function dieHeavy(inner, c, s, lift = 0.15, rate = 1.6) {
  if (c.dead <= 0) { inner.rotation.x = 0; inner.rotation.z = 0; return false; }
  const e = smooth(c.dead * rate);
  inner.rotation.x = -e * Math.PI / 2; inner.rotation.z = 0;
  inner.position.y = (e * lift - Math.max(0, c.dead - 0.95) * 0.7) * s;
  inner.position.z = 0;
  return true;
}
function show(n, on, sc = 1) { n = one(n); if (!n) return; n.visible = on && sc > 0.01; if (on) n.scale.setScalar(Math.max(0.01, sc)); }

// =====================================================================================
//  GRANDSIRE OF ROT: a colossal sagging bloat robed in its own skin, antlered, grinning, its belly split into a maw
// =====================================================================================
/** a fold of skin over the ellipsoid (c, r): a raised crest along the (u, v) path with a shadowed crease beneath */
function skinFold(part, c, r, path, w, hi, lo) {
  for (let i = 0; i < path.length - 1; i++) {
    const a = onEll(c, r, path[i][0], path[i][1], -0.01), b = onEll(c, r, path[i + 1][0], path[i + 1][1], -0.01);
    const t = 1 - Math.abs(i / (path.length - 2) - 0.5) * 0.9, ww = w * (0.55 + 0.45 * t);
    part.prims.push(S.capsule(add3(a.p, mul3(a.n, -ww * 0.35)), add3(b.p, mul3(b.n, -ww * 0.35)), ww, ww).color(hi).tint(0.2, 20).pbr(0.5).blend(ww * 0.6));
    const da = add3(a.p, mul3(a.n, ww * 0.1)), db = add3(b.p, mul3(b.n, ww * 0.1));
    part.prims.push(S.capsule(add3(da, [0, -ww * 1.0, 0]), add3(db, [0, -ww * 1.0, 0]), ww * 0.75).color(lo).paint(ww * 0.6));
  }
}
const arcPath = (u0, u1, n, vf) => Array.from({ length: n + 1 }, (_, i) => { const u = lerp(u0, u1, i / n); return [u, vf(u, i / n)]; });
/** a glowing pustule: a raw ring and a lit bead of bile */
function glowBoil(part, p, n, r, C, g) {
  part.prims.push(S.sphere(r * 1.6).at(...p).color(C.boilR ?? 0x8a3a28).paint(r * 0.5, r * 0.25));
  part.hard.push(H.sphere(r, 8).scale(1, 1, 0.75).rot(...frameEuler(n, [0, 1, 0])).at(...add3(p, mul3(n, r * 0.35))).color(g).glow(0.9).pbr(0.1).lod(1));
}

// rig: torso, head, jaw, legs[2], shins[2], arms[2], forearms[2], weapon (greatsword), flail (the skull chains), guts,
//      tentacles[4] (from the belly maw), bile, flies
function rotGrandsire(def, o = {}) {
  const skin = col(o.skin, 0x8a9a52), belly = col(o.belly, 0xb8b070), metal = col(o.metal, 0x5a544c), glowC = col(o.glow, 0xa8d040);
  const skinD = tone(skin, 0.02, -0.08, -0.15), skinL = tone(skin, -0.02, 0.03, 0.1), moss = 0x4e5e22;
  const gutC = col(o.guts, 0x6a3a68), gutD = tone(gutC, 0.02, 0, -0.12), raw = 0x9a3a34, tent = 0x7a5a9a;
  const C = { boilR: 0x9a3a28, pus: 0xd8c048, raw: 0x8a3a30, pit: 0x3a1410, mite: 0x9ab25e };
  const rnd = rng(hashStr((def.id || 'grandsire') + ':grandsire'));
  const sk = (q) => q.color(skin).bump(0.006, 14, 'noise').tint(0.32, 6).pbr(0.5, 0);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  // stumpy elephantine legs, mostly hidden under the hanging skin
  for (const sx of [1, -1]) {
    const lg = addLeg(N, sx > 0 ? 'L' : 'R', 'root', sx, [[0.27, 0.36, -0.04], [0.31, 0.2, 0.06], [0.3, 0.07, 0.0], [0.31, 0, 0.03]], [0.13, 0.105, 0.085], sk,
      { detail: 0.4, muscle: 1.25, foot: { kind: 'claw', len: 0.18, w: 0.09, toes: 3, clawLen: 0.05, claw: 0x2a2418, spread: 0.5 } });
    lg.lo.prims.push(S.torus(0.1, 0.014).rot(0, 0, sx * 8).at(sx * 0.305, 0.13, 0.02).color(skinD).paint(0.012, -0.01));   // ankle fat
    const b = onEll([sx * 0.3, 0.14, 0.02], [0.1, 0.07, 0.1], sx * 0.9, 0.3); boil(lg.lo, b.p, b.n, 0.02, C);
  }
  const torso = N('torso', 'root', [0, 0.38, 0], { rig: 'torso', detail: 0.5 });
  const BC = [0, 0.5, 0.07], BR = [0.5, 0.42, 0.47], CC = [0, 0.86, -0.03], CR = [0.43, 0.26, 0.33], SC = [0, 0.27, 0.06], SR = [0.5, 0.2, 0.46];
  const G = [-0.03, 0.36, 0.51];    // the belly maw
  {
    const p = torso.prims;
    p.push(sk(S.ellipsoid(...BR).at(...BC)));
    p.push(sk(S.ellipsoid(...SR).at(...SC).blend(0.12)));                                    // the sag, hanging like a robe to the shins
    p.push(sk(S.ellipsoid(0.44, 0.1, 0.4).at(0, 0.15, 0.08).blend(0.08)));                   // the hem of skin
    p.push(sk(S.ellipsoid(...CR).at(...CC).blend(0.12)));
    p.push(sk(S.ellipsoid(0.34, 0.28, 0.26).at(0, 0.92, -0.17).blend(0.12)));                // hump
    p.push(...S.mirrorX([sk(S.ellipsoid(0.16, 0.15, 0.16).at(0.38, 0.88, -0.02).blend(0.08)), sk(S.ellipsoid(0.15, 0.1, 0.08).rot(-14, 0, 0).at(0.18, 0.77, 0.26).blend(0.06))]));
    p.push(...S.mirrorX([sk(S.ellipsoid(0.2, 0.24, 0.2).at(0.3, 0.42, -0.1).blend(0.1))]));  // flanks
    p.push(S.ellipsoid(0.42, 0.4, 0.3).at(0, 0.44, 0.26).color(belly).tint(0.2, 9).paint(0.1));
    // the skin hangs like a robe: a heavy fold under the chest, drapes down the belly, the flanks and the back
    skinFold(torso, BC, BR, arcPath(-2.1, 2.1, 9, (u) => 0.36 - 0.2 * Math.cos(u * 0.75)), 0.046, skinL, skinD);
    skinFold(torso, BC, BR, arcPath(-1.9, -0.55, 4, (u) => 0.12 - 0.1 * Math.cos((u + 1.2) * 1.4)), 0.036, skinL, skinD);
    skinFold(torso, BC, BR, arcPath(0.45, 1.9, 4, (u) => 0.1 - 0.1 * Math.cos((u - 1.2) * 1.4)), 0.036, skinL, skinD);
    for (const [u0, u1] of [[1.0, 0.62], [-1.05, -0.7], [1.55, 1.3], [-1.6, -1.35], [2.2, 2.15], [-2.25, -2.2], [2.75, 2.8], [-2.7, -2.8], [Math.PI, Math.PI + 0.1]])
      skinFold(torso, BC, BR, arcPath(u0, u1, 4, (u, f) => lerp(Math.abs(u) > 1.3 ? 0.35 : -0.15, -0.88, f)), 0.032, skinL, skinD);
    skinFold(torso, CC, CR, arcPath(-1.3, 1.3, 6, (u) => 0.55 - 0.35 * Math.cos(u * 1.1)), 0.02, skinL, skinD);     // the neck roll
    p.push(S.sphere(0.03).at(0.12, 0.66, 0.5).color(0x3a2a14).cut(0.012));                                         // navel
    // the split belly: raw torn lips round a wet purple pit full of coiled guts, ringed with fangs
    p.push(S.ellipsoid(0.23, 0.19, 0.12).rot(0, 0, -8).at(...G).color(raw).pbr(0.3).tint(0.2, 30).paint(0.03, 0.022));
    p.push(S.ellipsoid(0.27, 0.23, 0.1).rot(0, 0, -8).at(...add3(G, [0, 0, -0.02])).color(tone(belly, 0.0, -0.05, -0.08)).paint(0.03, 0.006));
    p.push(S.ellipsoid(0.19, 0.15, 0.17).rot(0, 0, -8).at(...add3(G, [0, 0, 0.03])).color(0x3a1424).pbr(0.25).cut(0.025));
    for (let i = 0; i < 9; i++) {                                                                                    // coils of gut packed in the pit
      const a0 = rnd() * Math.PI * 2, c0 = add3(G, [(rnd() - 0.5) * 0.22, (rnd() - 0.5) * 0.17, -0.1 + rnd() * 0.05]), rr = 0.035 + rnd() * 0.025, pts = [];
      for (let j = 0; j <= 4; j++) { const a = a0 + j * 1.3; pts.push(add3(c0, [Math.cos(a) * rr, Math.sin(a) * rr, j * 0.004])); }
      p.push(...S.limb(pts, pts.map(() => 0.024 + (i % 3) * 0.004)).map((q) => q.color(i % 3 ? gutC : gutD).bump(0.003, 60, 'ridges').pbr(0.18).blend(0.012)));
    }
    // a rotted patch on the left flank showing ribs; moss over the hump and shoulders
    p.push(S.ellipsoid(0.08, 0.15, 0.14).at(0.44, 0.68, -0.02).color(0x5a2a1e).pbr(0.35).paint(0.03));
    p.push(S.ellipsoid(0.06, 0.12, 0.11).at(0.48, 0.68, -0.02).color(0x2a100c).cut(0.02));
    p.push(S.ellipsoid(0.32, 0.12, 0.22).at(0, 1.09, -0.16).color(moss).bump(0.012, 40, 'fur').tint(0.35, 18).pbr(0.95).paint(0.05, 0.012));
    p.push(...S.mirrorX([S.ellipsoid(0.12, 0.08, 0.12).at(0.38, 1.01, -0.04).color(tone(moss, 0.03, 0.05, 0.05)).bump(0.01, 44, 'fur').pbr(0.95).paint(0.04, 0.01)]));
    // boils, warts, weeping sores and glowing pustules
    for (let i = 0; i < 26; i++) {
      const onB = rnd() < 0.6, u = (rnd() * 2 - 1) * 2.7, v = onB ? rnd() * 1.2 - 0.5 : rnd() * 0.9 - 0.1;
      const s = onB ? onEll(BC, BR, u, v) : onEll(CC, CR, u, v);
      if (Math.hypot(s.p[0] - G[0], s.p[1] - G[1]) < 0.3 && s.p[2] > 0.2) continue;   // clear of the maw
      if (i % 4 === 0) glowBoil(torso, s.p, s.n, 0.018 + rnd() * 0.014, C, glowC);
      else if (i % 4 === 1) boil(torso, s.p, s.n, 0.02 + rnd() * 0.024, C, rnd() < 0.4 ? 0.05 + rnd() * 0.05 : 0);
      else if (i % 4 === 2) p.push(S.sphere(0.014 + rnd() * 0.018).at(...s.p).color(i % 3 ? skinL : 0xc8a050).tint(0.2, 60).blend(0.012));
      else sore(torso, s.p, 0.022 + rnd() * 0.016, C);
    }
    for (let i = 0; i < 6; i++) { const s = onEll([0, 0.92, -0.17], [0.34, 0.28, 0.26], Math.PI, 0.75 - i * 0.22); p.push(S.ellipsoid(0.026, 0.032, 0.026).at(...add3(s.p, mul3(s.n, -0.008))).color(tone(skin, 0.03, -0.12, 0.06)).pbr(0.6).blend(0.025)); }
    { const s = onEll(BC, BR, Math.PI - 0.6, 0.3); sore(torso, s.p, 0.055, C); torso.hard.push(...drip(add3(s.p, mul3(s.n, 0.03)), 0.09, 0xc8a840, 0.008)); }
    for (let i = 0; i < 6; i++) { const s = onEll(i % 2 ? BC : CC, i % 2 ? BR : CR, Math.PI + (rnd() * 2 - 1) * 1.1, rnd() * 1.0 - 0.3); boil(torso, s.p, s.n, 0.022 + rnd() * 0.02, C, i % 3 ? 0 : 0.05); }
    // mites clinging to him: one on the left shoulder, one riding the chest fold, one on the hump
    p.push(...mite([0.38, 1.06, 0.07], 0.05, C, [0.3, 0, 1]));
    p.push(...mite([0.2, 0.74, 0.41], 0.042, C, [0.2, -0.2, 1]));
    p.push(...mite([-0.24, 1.08, -0.2], 0.04, C, [-0.6, 0, 0.4]));
  }
  {
    const h = torso.hard;
    for (let i = 0; i < 3; i++) { const y = 0.62 + i * 0.05; h.push(H.tube([[0.41, y + 0.01, -0.12], [0.48, y, -0.03], [0.47, y - 0.01, 0.06]], [0.011, 0.012, 0.008], 8, 5).color(0xd0c4a0).pbr(0.55).lod(1)); }
    for (let i = 0; i < 5; i++) {
      const s = onEll([0, 0.92, -0.17], [0.34, 0.28, 0.26], Math.PI + (rnd() * 2 - 1) * 1.3, 0.2 + rnd() * 0.6, -0.05);
      h.push(...mushroom(s.p, norm3(add3(s.n, [0, 0.4, 0])), 0.04 + rnd() * 0.06, 0.025 + rnd() * 0.035, [0xb85a2a, 0xc8b8a0, 0x8a5a7a, 0xd8a040][i % 4], i % 4 === 0 ? 0xf0e8d0 : null, i % 2 ? 1 : 2));
    }
    h.push(...bell([0.3, 0.6, 0.38], 0.032, metal), ...bell([-0.33, 0.62, 0.36], 0.028, metal));
    // the maw's fangs: a ring of yellowed teeth leaning in from the torn lips
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2, e = [Math.cos(a) * 0.19, Math.sin(a) * 0.15], ca = Math.cos(-8 * DEG), sa = Math.sin(-8 * DEG);
      const q = add3(G, [e[0] * ca - e[1] * sa, e[0] * sa + e[1] * ca, 0.035 - Math.abs(Math.sin(a)) * 0.01]);
      h.push(spike(q, norm3([-(q[0] - G[0]), -(q[1] - G[1]), 0.35]), 0.05 + (i % 3) * 0.018, 0.016, i % 4 ? 0xd8c890 : 0xc0a868, [0, 0, 1], 0.25).lod(1));
    }
    for (const [x, d] of [[-0.12, 0.08], [0.05, 0.11]]) h.push(...drip(add3(G, [x, -0.14, 0.02]), d, 0xb0a040, 0.008));
  }
  // the guts: two loops spilling over the lower lip
  const guts = N('guts', 'torso', add3(G, [0, -0.1, 0]), { rig: 'guts', detail: 1 });
  guts.hard.push(gut([add3(G, [-0.1, -0.08, -0.02]), add3(G, [-0.12, -0.17, 0.07]), add3(G, [-0.08, -0.28, 0.09]), add3(G, [0.0, -0.3, 0.07]), add3(G, [0.02, -0.2, 0.06]), add3(G, [0.0, -0.12, 0.0])], 0.03, gutC, 1));
  guts.hard.push(gut([add3(G, [0.06, -0.1, -0.02]), add3(G, [0.1, -0.2, 0.06]), add3(G, [0.09, -0.27, 0.05]), add3(G, [0.15, -0.24, 0.02])], 0.026, gutD, 1));
  guts.hard.push(...drip(add3(G, [-0.04, -0.3, 0.09]), 0.06, 0x7a3a5a, 0.008));
  // the maw's tentacles: purple, toothed at the tips, curling out of the pit
  [[-0.1, 0.06, [-0.3, 0.12, 0.25]], [0.08, 0.07, [0.28, 0.2, 0.22]], [-0.06, -0.06, [-0.2, -0.3, 0.3]], [0.07, -0.04, [0.2, -0.25, 0.28]]].forEach(([dx, dy, d], i) => {
    const b = add3(G, [dx, dy, -0.06]), tn = N(`tent${i}`, 'torso', b, { rig: 'tentacles', detail: 1 });
    const side = norm3([d[1], -d[0], 0.2]), pts = [b];
    for (let j = 1; j <= 5; j++) { const f = j / 5; pts.push(add3(add3(b, mul3(d, f * 0.8)), add3(mul3(side, Math.sin(f * 4.2) * 0.08 * f), [0, f * f * 0.06, f * f * 0.04]))); }
    tn.hard.push(H.tube(pts, [0.03, 0.028, 0.024, 0.019, 0.013, 0.006], 18, 7).color(tent).pbr(0.25).shade((x, y, z) => (noise3(x * 50, y * 50, z * 50) > 0.62 ? rgb(0x4a2a5a) : null)));
    const tp = pts[5], td = norm3(sub3(pts[5], pts[4]));
    for (const s of [1, -1]) tn.hard.push(spike(add3(tp, mul3(side, s * 0.012)), add3(td, mul3(side, s * 0.6)), 0.025, 0.007, 0xd8c890, [0, 0, 1], 0.3).lod(1));
  });
  // head: a broad toad skull sunk into the shoulders, a pustuled brow, a wide pink-gummed grin, branching antlers
  const head = N('head', 'torso', [0, 0.97, 0.14], { rig: 'head', detail: 0.64 });
  {
    const p = head.prims;
    p.push(sk(S.ellipsoid(0.21, 0.14, 0.18).at(0, 1.05, 0.2)));
    p.push(sk(S.ellipsoid(0.2, 0.055, 0.08).at(0, 1.1, 0.31).blend(0.04)));                // brow
    p.push(...S.mirrorX([sk(S.ellipsoid(0.1, 0.095, 0.095).at(0.145, 0.985, 0.27).blend(0.05))]));   // jowls
    p.push(sk(S.ellipsoid(0.075, 0.05, 0.06).at(0, 1.035, 0.38).blend(0.035)));             // the pig snout
    p.push(S.ellipsoid(0.2, 0.06, 0.1).at(0, 0.968, 0.34).color(0xc8707a).pbr(0.3).paint(0.012, 0.012));   // pink gums
    p.push(S.ellipsoid(0.175, 0.038, 0.09).at(0, 0.965, 0.36).color(0x3a1014).cut(0.01));    // the grin
    for (const sx of [1, -1]) {
      p.push(S.capsule([sx * 0.15, 0.965, 0.32], [sx * 0.2, 1.0, 0.27], 0.022, 0.012).color(0x3a1014).cut(0.008));   // corners turned up
      p.push(S.sphere(0.034).at(sx * 0.08, 1.075, 0.35).color(0x2a1a10).cut(0.012));
      head.hard.push(eyeAt([sx * 0.08, 1.075, 0.345], [sx * 0.25, 0.05, 1], 0.024, { iris: 0xe0d040, rim: 0x8a3a10, white: 0xc8b880, veins: 0.6, glow: 0.25 }));
      p.push(S.ellipsoid(0.013, 0.008, 0.012).rot(0, 0, sx * 30).at(sx * 0.025, 1.035, 0.435).color(0x1a1008).cut(0.004));   // nostrils
    }
    for (let i = 0; i < 12; i++) {                                                           // the pustuled brow
      const q = [(rnd() - 0.5) * 0.34, 1.12 + rnd() * 0.05, 0.16 + rnd() * 0.17];
      if (i % 3 === 0) glowBoil(head, q, norm3([q[0], 0.6, 0.6]), 0.012, C, glowC); else p.push(S.sphere(0.01 + rnd() * 0.013).at(...q).color(i % 2 ? skinL : 0xc89048).blend(0.01));
    }
    p.push(S.ellipsoid(0.12, 0.05, 0.1).at(0.02, 1.18, 0.14).color(moss).bump(0.01, 44, 'fur').pbr(0.95).paint(0.03, 0.008));
    for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.21; head.hard.push(spike([Math.sin(a) * 0.15, 0.982, 0.33 + Math.cos(a) * 0.05 - Math.abs(a) * 0.06], [0, -1, 0.1], 0.03 + (i % 3) * 0.007, 0.011, i % 3 ? 0xd8c890 : 0xb8a068, [0, 0, 1], 0.1).lod(1)); }
    // the antlers: a main beam each side with tines, bone-pale at the tips
    const cols = [0x5a4028, 0x9a7a52, 0xd8c8a0];
    for (const sx of [1, -1]) {
      const X = sideX(sx), A0 = X([0.15, 1.12, 0.21]), A1 = X([0.27, 1.18, 0.19]), A2 = X([0.4, 1.3, 0.16]), A3 = X([0.5, 1.45, 0.1]);
      head.hard.push(...horn([A0, A1, A2, A3], 0.036, cols, { rings: 14, ripple: 0.1 }));
      head.hard.push(...horn([lerp3(A1, A2, 0.5), X([0.34, 1.35, 0.25]), X([0.33, 1.43, 0.29])], 0.018, cols, { rings: 7 }));
      head.hard.push(...horn([lerp3(A2, A3, 0.4), X([0.48, 1.47, 0.21]), X([0.47, 1.55, 0.23])], 0.016, cols, { rings: 7 }));
      head.hard.push(...horn([lerp3(A1, A2, 0.7), X([0.4, 1.31, 0.02]), X([0.45, 1.34, -0.06])], 0.016, cols, { rings: 6 }));
      head.hard.push(...horn([lerp3(A2, A3, 0.75), X([0.58, 1.44, 0.1]), X([0.63, 1.48, 0.06])], 0.013, cols, { rings: 6 }));
    }
  }
  const jaw = N('jaw', 'head', [0, 0.97, 0.18], { rig: 'jaw', detail: 0.66 });
  {
    jaw.prims.push(sk(S.ellipsoid(0.18, 0.07, 0.15).at(0, 0.915, 0.28)));
    jaw.prims.push(sk(S.ellipsoid(0.21, 0.09, 0.13).at(0, 0.87, 0.21).blend(0.05)));                     // the dewlap
    jaw.prims.push(S.ellipsoid(0.18, 0.04, 0.12).at(0, 0.948, 0.3).color(0xc8707a).pbr(0.3).paint(0.01, 0.008));
    jaw.prims.push(S.ellipsoid(0.15, 0.02, 0.1).at(0, 0.962, 0.3).color(0x5a1a20).pbr(0.3).blend(0.006));
    jaw.prims.push(S.ellipsoid(0.17, 0.06, 0.12).at(0, 0.88, 0.25).color(belly).paint(0.03));
    for (let i = 0; i < 8; i++) { const a = (i - 3.5) * 0.22; jaw.hard.push(spike([Math.sin(a) * 0.14, 0.948, 0.32 + Math.cos(a) * 0.05 - Math.abs(a) * 0.05], [0, 1, 0.12], 0.026 + (i % 2) * 0.008, 0.01, 0xd8c890, [0, 0, 1], 0.1).lod(1)); }
    // the tusks: great hooked ivory from the corners of the jaw
    for (const sx of [1, -1]) jaw.hard.push(...horn([[sx * 0.15, 0.94, 0.33], [sx * 0.2, 1.0, 0.38], [sx * 0.22, 1.08, 0.37], [sx * 0.19, 1.13, 0.32]], 0.026, [0xb8a878, 0xe0d4b0, 0xf0e8d0], { rings: 8, ripple: 0.05, rough: 0.35 }));
    jaw.hard.push(H.tube([[0.03, 0.958, 0.3], [0.06, 0.95, 0.41], [0.075, 0.89, 0.44], [0.07, 0.84, 0.42]], [0.032, 0.03, 0.024, 0.016], 10, 7).color(0x8a4a7a).pbr(0.2));   // lolling purple tongue
    for (const [x, d] of [[-0.11, 0.12], [-0.04, 0.07], [0.12, 0.09]]) jaw.hard.push(...drip([x, 0.94, 0.4 - Math.abs(x) * 0.4], d, glowC, 0.008, 0.35));
  }
  // the bile stream, hidden until he vomits
  const bileN = N('bile', 'jaw', [0, 0.94, 0.38], { rig: 'bile', detail: 1 });
  bileN.hard.push(H.tube([[0, 0.95, 0.38], [0, 0.9, 0.55], [0, 0.66, 0.78], [0, 0.32, 0.95], [0, 0.03, 1.05]], [0.035, 0.05, 0.065, 0.08, 0.1], 16, 8).color(glowC).glow(0.7).pbr(0.1).near());
  bileN.hard.push(H.sphere(0.2, 12).scale(1, 0.12, 1).at(0, 0.01, 1.1).color(tone(glowC, 0, 0, -0.1)).glow(0.5).pbr(0.1).near());
  // arms: the greatsword in the right fist, the chains of skulls in the left
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', X = sideX(sx);
    const Sp = X([0.42, 0.88, 0.0]), El = X([0.57, 0.64, 0.1]), Wr = X([0.56, 0.46, 0.27]);
    const { up, fo } = addArm(N, nm, 'torso', Sp, El, Wr, [0.12, 0.095, 0.075], sk, { detail: 0.42, minRes: 0 });
    up.prims.push(sk(S.ellipsoid(0.125, 0.11, 0.12).at(...add3(lerp3(Sp, El, 0.55), X([0.02, -0.02, -0.03]))).blend(0.05)));   // flab
    skinFold(up, lerp3(Sp, El, 0.5), [0.12, 0.16, 0.12], arcPath(sx * 0.4, sx * 2.2, 3, (u, f) => 0.2 - f * 0.5), 0.016, skinL, skinD);
    for (let i = 0; i < 3; i++) { const s = onEll(lerp3(Sp, El, 0.3 + i * 0.25), [0.115, 0.11, 0.115], sx * (0.8 + i), 0.1); if (i === 1) glowBoil(up, s.p, s.n, 0.016, C, glowC); else boil(up, s.p, s.n, 0.016 + 0.006 * i, C); }
    fo.prims.push(sk(S.ellipsoid(0.095, 0.085, 0.095).at(...lerp3(El, Wr, 0.35)).blend(0.04)));
    const g = add3(Wr, [0, -0.07, 0.07]);
    hand(fo, Wr, g, 0.075, sk, { axis: [1, 0, 0], nail: 0x3a3020 });
    if (sx < 0) {
      const wn = N('weapon', `fore${nm}`, g, { rig: 'weapon', detail: 1 });
      wn.hard = rotBlade(metal, C.pus).map((q) => orient(q, g, [0, 1, 0.3]));
    } else {
      // the chains: four lengths of rusted chain from the fist, a skull at each end
      const fl = N('flail', `fore${nm}`, g, { rig: 'flail', detail: 0.85, minRes: 0 });
      fl.prims.push(S.sphere(0.045).at(...add3(g, [0, -0.06, 0])).color(metal).bump(0.004, 40, 'rock').pbr(0.6, 0.7));
      [[-0.07, 0.03], [0.05, 0.06], [-0.02, -0.07], [0.09, -0.03]].forEach(([dx, dz], i) => {
        const end = [g[0] + dx, 0.06 + (i % 2) * 0.05, g[2] + dz];
        fl.hard.push(...chain(add3(g, [dx * 0.25, -0.08, dz * 0.25]), add3(end, [0, 0.045, 0]), 0.017, 0x4a3a30, 1));
        fl.prims.push(...skull(end, 0.04 + (i % 2) * 0.006, norm3([dx, -0.1, 1]), [0, 1, 0]));
      });
    }
  }
  flyCloud(N, 'torso', [0, 0.95, 0.15], 0.72, 16, rnd, 0.007, 0.65);
  const big = 1.16;
  for (const nm of ['head', 'jaw', 'bile']) { const n = N.nodes.find((q) => q.name === nm); scaleAbout(n, head.o, big); }
  // a mountain: authored at ogre size, then grown to his true size (about 3.4 tall to the antler tips)
  const U = num(o.size, 2.4);
  scaleNodes(N.nodes, U);
  return { kind: 'plague.grandsire', attack: 'swing', u: U, nodes: finish(N.nodes) };
}

/** the grandsire's greatsword, grip at the origin, blade along +Y, edges toward +-Z: notched, rust-streaked, a hooked tip */
function rotBlade(metal, pus) {
  const iron = mix(metal, 0x8a8478, 0.45), rust = 0x7a4020, rustL = 0x9a5a2a, steel = 0xb8b0a0, stain = 0x5a6a20, out = [];
  const R = [], L = [];
  for (let i = 0; i <= 14; i++) {
    const y = 0.16 + i * 0.062, w = 0.062 - i * 0.0014;
    R.push([w - ([3, 8, 12].includes(i) ? 0.022 : 0), y]); if ([3, 8].includes(i)) R.push([w, y + 0.012]);
    L.push([-w + ([5, 10].includes(i) ? 0.02 : 0), y]);
  }
  const outline = [[-0.07, 0.15], [0.07, 0.15], ...R, [0.035, 1.07], [0.0, 1.13], [-0.03, 1.08], [-0.085, 1.07], [-0.05, 1.03], ...L.reverse()];
  const shade = (x, y, z) => {
    const n = noise3(x * 26, y * 26, z * 26 + 3), m = noise3(x * 7 + 3, y * 5, 1.5), e = 0.045 + 0.01 * Math.sin(y * 9);
    if (Math.abs(x) > e) return n > 0.64 ? rust : steel;            // the honed edges
    if (Math.abs(x) < 0.007 && y > 0.22 && y < 0.95) return 0x3a3630;  // the fuller
    if (m > 0.55) return n > 0.5 ? rust : rustL;                     // rust blooms
    if (m < 0.3 && y < 0.6) return stain;
    return n > 0.56 ? tone(iron, 0, 0, -0.06) : iron;
  };
  out.push(H.extrude(outline, 0.022, 0.004).rot(0, -28, 0).color(iron).pbr(0.62, 0.55).shade(shade));
  out.push(H.box(0.2, 0.05, 0.03, 0.01).rot(0, -28, 0).at(0, 0.13, 0).color(rust).pbr(0.6, 0.6));                                // crossguard
  for (const sz of [1, -1]) { const d = [sz * Math.cos(28 * DEG), 0, sz * Math.sin(28 * DEG)]; out.push(spike(mul3(d, 0.1), [d[0], 0.7, d[2]], 0.07, 0.016, rust, [0, 1, 0], -0.5).lod(1)); }
  out.push(H.cyl(0.024, 0.026, 0.26, 8).at(0, -0.02, 0).color(0x3a2a1a).pbr(0.85));                              // grip
  for (let i = 0; i < 4; i++) out.push(H.torus(0.026, 0.005, 8, 4).rot(90, 0, 0).at(0, -0.11 + i * 0.06, 0).color(0x2a1c10).pbr(0.9).lod(1));
  out.push(H.sphere(0.042, 9).at(0, -0.17, 0).color(rust).pbr(0.6, 0.6));
  for (const [x, y] of [[0.055, 0.4], [-0.05, 0.62], [0.05, 0.8]]) out.push(...drip([x * Math.cos(28 * DEG), y, x * Math.sin(28 * DEG)], 0.06, pus, 0.006));
  return out;
}

function grandsireAnim(rig, inner, c, base) {
  const { R, P, keys } = base, s = (inner.scale.y || 1) * (rig.u || 1), t = c.t, ph = c.phase || 0, a = c.atk;
  useActions(inner, rig, ['bile', 'laugh']);
  const A = rig.arms || [], F = rig.forearms || [], L = rig.legs || [], Sh = rig.shins || [];
  const k = c.moving ? 1 : 0, gait = t * 4.2 + ph, sw = Math.sin(gait);
  for (let i = 0; i < 2; i++) { const sg = i ? -1 : 1; R(L[i], -sw * sg * 0.3 * k, 0, sg * 0.05 * k); R(Sh[i], k * (0.06 + Math.max(0, Math.cos(gait) * sg) * 0.5)); }
  const breathe = Math.sin(t * 1.5 + ph), vb = actK(rig, 'bile'), la = actK(rig, 'laugh');
  // a rolling waddle: the whole mass sways side to side over each planted foot
  let tx = breathe * 0.015 + k * 0.03, ty = sw * 0.06 * k, tz = sw * 0.09 * k, hx = Math.sin(t * 0.9 + ph) * 0.04, hy = Math.sin(t * 0.5 + ph * 2) * 0.12 * (1 - k), jaw = 0.06 + 0.05 * Math.max(0, Math.sin(t * 2.4 + ph));
  let a0 = [sw * 0.22 * k + breathe * 0.02, 0, 0.05], a1 = [-sw * 0.22 * k - breathe * 0.02, 0, -0.05], f0 = -0.15, f1 = -0.2, fl = [Math.sin(t * 1.3 + ph) * 0.1 + sw * 0.22 * k, 0, Math.sin(t * 1.1 + ph) * 0.07];
  if (a >= 0) {
    // the greatsword comes up over his head and hacks down; then the skull chains sweep across
    a1 = [keys(a, [[0, 0], [0.2, -2.5], [0.34, -2.65], [0.48, 0.3], [0.62, 0.15], [1, 0]]), 0, keys(a, [[0, -0.05], [0.2, -0.3], [0.48, 0.1], [1, -0.05]])];
    f1 = keys(a, [[0, -0.2], [0.2, -1.1], [0.34, -1.25], [0.48, -0.1], [1, -0.2]]);
    a0 = [keys(a, [[0, 0], [0.45, 0.2], [0.62, -1.3], [0.8, -1.1], [1, 0]]), 0, keys(a, [[0, 0.05], [0.5, 1.0], [0.66, 0.5], [0.82, -0.5], [1, 0.05]])];
    f0 = keys(a, [[0, -0.15], [0.5, -0.5], [0.75, -0.1], [1, -0.15]]);
    fl = [keys(a, [[0, 0], [0.5, 0.6], [0.66, -0.4], [0.84, 0.3], [1, 0]]), 0, keys(a, [[0, 0], [0.55, 1.2], [0.7, 0.9], [0.86, -1.3], [1, 0]])];
    tx += keys(a, [[0, 0], [0.2, -0.14], [0.46, 0.22], [0.6, 0.12], [1, 0]]);
    ty += keys(a, [[0, 0], [0.2, 0.25], [0.46, -0.25], [0.56, -0.2], [0.78, 0.35], [1, 0]]);
    jaw = keys(a, [[0, 0.06], [0.2, 0.3], [0.46, 0.12], [0.7, 0.35], [1, 0.06]]);
    hx += keys(a, [[0, 0], [0.2, -0.2], [0.46, 0.1], [1, 0]]);
  }
  if (la >= 0) { const b = bellK(la), q = Math.sin(la * 40); tx -= 0.12 * b; hx -= 0.35 * b; jaw = Math.max(jaw, 0.3 * b + 0.1 * q * b); tz += q * 0.02 * b; }
  if (vb >= 0) { const b = smooth(vb * 5) * (1 - smooth((vb - 0.85) * 6.6)); tx += 0.18 * b; hx += 0.35 * b; jaw = Math.max(jaw, 0.5 * b); }
  R(A[0], ...a0); R(A[1], ...a1); R(F[0], f0); R(F[1], f1); R(one(rig.flail), ...fl);
  R(rig.torso, tx, ty, tz); R(rig.head, hx, hy); R(rig.jaw, jaw);
  // the belly, its guts and the maw's tentacles wobble and grope with every step; they lash out when he strikes
  const gutsN = one(rig.guts), hit = a >= 0 ? bellK(a) : 0;
  if (gutsN) R(gutsN, Math.sin(t * 1.7 + ph) * 0.05 + k * Math.sin(gait * 2) * 0.12 + hit * 0.2, 0, Math.sin(t * 1.2 + ph) * 0.05 + tz * 0.6);
  (rig.tentacles || []).forEach((tn, i) => R(tn, Math.sin(t * 2.1 + i * 1.9 + ph) * (0.18 + hit * 0.35), Math.sin(t * 1.6 + i * 2.7) * (0.25 + hit * 0.3), Math.sin(t * 2.6 + i) * 0.15));
  if (rig.torso) rig.torso.scale.set(1 + breathe * 0.008, 1 - breathe * 0.006, 1 + breathe * 0.01 + (la >= 0 ? Math.abs(Math.sin(la * 40)) * 0.015 : 0));
  const bl = one(rig.bile);
  if (bl) { const on = vb >= 0 && vb > 0.12 && vb < 0.92; show(bl, on, on ? smooth((vb - 0.12) * 4) : 0); }
  fliesAnim(rig, c, base, 0.8);
  if (c.dead > 0) {
    // he sits down on his haunches, then rolls back onto the hump, belly to the sky; the tentacles go limp
    const kn = smooth(c.dead * 4);
    for (const sh of Sh) sh.rotation.x += 0.9 * kn;
    for (const lg of L) lg.rotation.x -= 0.5 * kn;
    R(rig.jaw, 0.45 * kn); R(A[0], -0.6 * kn, 0, 0.9 * kn); R(A[1], -0.5 * kn, 0, -0.9 * kn);
    (rig.tentacles || []).forEach((tn) => R(tn, 0.6 * kn, 0, 0));
    const e = smooth((c.dead - 0.15) * 1.5);
    inner.rotation.x = -e * 1.25; inner.rotation.z = 0;
    inner.position.y = (-0.12 * kn * (1 - e) + e * 0.36 - Math.max(0, c.dead - 1.0) * 0.6) * s;
    inner.position.z = 0;
    return;
  }
  inner.rotation.x = 0; inner.rotation.z = 0;
  inner.position.y = k * Math.abs(sw) * 0.02 * s;
  inner.position.z = (a >= 0 ? keys(a, [[0, 0], [0.2, -0.03], [0.48, 0.08], [1, 0]]) : 0) * s;
  P(rig.torso, 0, (vb >= 0 ? -0.02 * bellK(vb) * (rig.u || 1) : 0), 0);
}

// =====================================================================================
//  POX-HERALD: the plague-carnival's crier: hunched, one-eyed, horned through a jester's hood; a banner frame on his back,
//  a hand-bell in one fist and a corroded rune blade in the other; an abdomen packed with larvae
// =====================================================================================
// rig: torso, head, jaw, legs[2], shins[2], arms[2], forearms[2], weapon, larvae, miasma, handbell, banner, flies
function poxHerald(def, o = {}) {
  const skin = col(o.skin, 0x7a8648), metal = col(o.metal, 0x7a786a), cloth = col(o.cloth, 0x6a5c3a), glowC = col(o.glow, 0x9ab838);
  const hoodA = col(o.hood, 0xc8a030), hoodB = col(o.hood2, 0x6a3a7a), banC = col(o.banner, 0x5a2a6a), brass = 0x8a6a30, rope = 0x8a7448;
  const skinD = tone(skin, 0.03, -0.08, -0.14), skinL = tone(skin, -0.02, 0.02, 0.08), larva = 0xe0d4a4;
  const C = { boilR: 0x8a3a28, pus: 0xd0c048, raw: 0x8a3a30, pit: 0x2a100c };
  const rnd = rng(hashStr((def.id || 'herald') + ':herald'));
  const sk = (q) => q.color(skin).bump(0.003, 30, 'noise').tint(0.3, 10).pbr(0.55, 0);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  // gaunt bowed legs, knobbed knees, three-toed feet
  for (const sx of [1, -1]) {
    const lg = addLeg(N, sx > 0 ? 'L' : 'R', 'root', sx, [[0.09, 0.47, -0.02], [0.13, 0.27, 0.07], [0.115, 0.07, -0.03], [0.115, 0, 0.01]], [0.055, 0.036, 0.028], sk,
      { detail: 0.62, minRes: 26, muscle: 1.1, foot: { kind: 'claw', len: 0.11, w: 0.04, toes: 3, clawLen: 0.035, claw: 0x2a2014, spread: 0.5 } });
    lg.up.prims.push(sk(S.sphere(0.03).at(sx * 0.135, 0.275, 0.1).blend(0.015)));
    const b = onEll([sx * 0.11, 0.38, 0.01], [0.055, 0.08, 0.055], sx * 0.9, 0.1); boil(lg.up, b.p, b.n, 0.012, C);
    sore(lg.lo, [sx * 0.135, 0.17, 0.05], 0.012, C);
    lg.lo.prims.push(S.torus(0.04, 0.009).at(sx * 0.12, 0.14, 0.0).color(sx > 0 ? hoodA : hoodB).pbr(0.9).paint(0.005, 0.006));   // a motley garter
  }
  const torso = N('torso', 'root', [0, 0.47, 0], { rig: 'torso', detail: 0.64 });
  const AB = [0, 0.62, 0.09], ABR = [0.16, 0.165, 0.17];
  {
    const p = torso.prims;
    p.push(sk(S.ellipsoid(0.11, 0.07, 0.08).at(0, 0.5, 0)));
    p.push(sk(S.ellipsoid(...ABR).at(...AB).blend(0.05)));
    p.push(sk(S.ellipsoid(0.14, 0.12, 0.1).rot(28, 0, 0).at(0, 0.8, 0.02).blend(0.05)));
    p.push(sk(S.ellipsoid(0.17, 0.08, 0.1).rot(35, 0, 0).at(0, 0.88, 0.03).blend(0.05)));
    p.push(sk(S.ellipsoid(0.1, 0.11, 0.09).at(0, 0.86, -0.06).blend(0.05)));
    for (let i = 0; i < 3; i++) p.push(...S.mirrorX([S.capsule([0.05, 0.84 - i * 0.035, 0.1 - i * 0.008], [0.13, 0.8 - i * 0.04, 0.0], 0.009, 0.007).color(skinD).paint(0.005, -0.004)]));   // ribs
    for (let i = 0; i < 5; i++) p.push(S.sphere(0.018).at(0, 0.95 - i * 0.06, -0.12 - Math.sin(i * 0.5) * 0.02 + i * 0.01).color(skinL).blend(0.02));   // spine knuckles
    // the larva-window: a torn hole in the belly, red-rimmed, packed with pale grubs
    p.push(S.ellipsoid(0.12, 0.12, 0.08).at(0.01, 0.6, 0.24).color(0x8a3a2a).pbr(0.3).paint(0.02, 0.008));
    p.push(S.ellipsoid(0.095, 0.095, 0.07).at(0.01, 0.6, 0.26).color(0x2a1410).cut(0.015));
    for (let i = 0; i < 11; i++) {
      const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 0.07, c = [0.01 + Math.cos(a) * r, 0.6 + Math.sin(a) * r, 0.215 + rnd() * 0.02], d = norm3([rnd() - 0.5, rnd() - 0.5, 0.3]);
      p.push(S.capsule(add3(c, mul3(d, -0.024)), add3(c, mul3(d, 0.024)), 0.018, 0.013).color(i % 4 ? larva : 0xc8b888).bump(0.002, 140, 'ridges').pbr(0.25).blend(0.006));
    }
    p.push(S.ellipsoid(0.15, 0.05, 0.13).at(0, 0.73, 0.1).color(skinD).paint(0.03));
    for (let i = 0; i < 12; i++) {
      const u = (rnd() * 2 - 1) * 2.6, v = rnd() * 1.2 - 0.5, sp = onEll(AB, ABR, u, v);
      if (Math.abs(u) < 0.7 && Math.abs(v) < 0.6) continue;
      if (i % 3) boil(torso, sp.p, sp.n, 0.013 + rnd() * 0.014, C, i % 4 ? 0 : 0.035); else sore(torso, sp.p, 0.015, C);
    }
    p.push(S.torus(0.1, 0.013).at(0, 0.5, 0.0).color(rope).pbr(0.85).paint(0.005, 0.011));                              // rope belt
    // the banner frame's harness: a rope across the chest, a strap over each shoulder
    for (const sx of [1, -1]) p.push(S.capsule([sx * 0.11, 0.92, 0.03], [-sx * 0.09, 0.56, 0.2], 0.013).color(rope).pbr(0.85).paint(0.006, 0.01));
  }
  // carnival rags: a loin-rag in two colours, its points hung with little bells
  for (const sz of [1, -1]) torso.hard.push(H.sheet(0.13, 0.2, 3, 5, (u, v) => [Math.sin(v * 9 + u) * 0.006, 0, (1 - v) * 0.025 * sz + Math.sin(u * 7) * 0.004]).rot(0, sz > 0 ? 0 : 180, 0).at(0, 0.41, 0.085 * sz)
    .color(sz > 0 ? hoodB : cloth).pbr(0.9).shade((x, y) => (y < -0.04 && x > 0 ? rgb(hoodA) : null)));
  torso.hard.push(...bell([0.06, 0.32, 0.1], 0.014, brass), ...bell([-0.06, 0.32, 0.1], 0.014, brass));
  // the banner frame: two iron-shod poles from the shoulder blades, cross-bars, a pennant streaming from one finial
  {
    const h = torso.hard, polC = 0x4a3420;
    for (const sx of [1, -1]) {
      const b = [sx * 0.1, 0.74, -0.15], tp = [sx * 0.12, 1.5, -0.19];
      h.push(H.tube([b, lerp3(b, tp, 0.5), tp], 0.011, 6, 6).color(polC).pbr(0.85));
      for (const f of [0.12, 0.6]) h.push(H.cyl(0.015, 0.015, 0.022, 7).at(...lerp3(b, tp, f)).color(metal).pbr(0.55, 0.7).lod(1));
      h.push(spike(tp, [sx * 0.05, 1, -0.05], 0.06, 0.014, metal, [0, 0, 1], 0));
      h.push(H.sphere(0.017, 7).at(...tp).color(brass).pbr(0.45, 0.75));
    }
    for (const y of [1.42, 1.06]) h.push(orient(H.cyl(0.009, 0.009, 0.25, 6), [0, y, -0.18 - (y - 1) * 0.04], [1, 0, 0]).color(polC).pbr(0.85));
    const pt = [0.12, 1.48, -0.19];
    h.push(H.sheet(0.18, 0.05, 6, 1, (u) => [0, Math.sin(u * 5) * 0.012 - u * 0.03, Math.sin(u * 7) * 0.015]).at(0.09, 0, 0).rot(0, 20, 0).at(...pt).color(hoodA).pbr(0.9)
      .shade((x) => (x > 0.1 ? rgb(hoodB) : null)));
  }
  // the banner itself, hung from the top bar (sways): purple cloth, a three-ringed sigil, a fringe of tatters
  const ban = N('banner', 'torso', [0, 1.42, -0.2], { rig: 'banner', detail: 1 });
  {
    const W = 0.21, Hh = 0.3, cx = 0, cy = 1.42 - Hh / 2 - 0.01;
    ban.hard.push(H.sheet(W, Hh, 12, 16, (u, v) => [0, v < 0.08 ? -Math.abs(Math.sin(u * 19)) * 0.025 : 0, Math.sin(u * Math.PI) * 0.012 + (1 - v) * 0.02]).rot(0, 180, 0).at(cx, cy, -0.205)
      .color(banC).pbr(0.9).shade((x, y) => {
        const r = (a, b) => Math.hypot(x - a, y - b);
        const ring = [[0, 0.04], [-0.04, -0.025], [0.04, -0.025]].some(([a, b]) => Math.abs(r(a, b) - 0.032) < 0.008);
        if (ring) return rgb(hoodA);
        if (Math.abs(y - 0.13) < 0.012 || Math.abs(y + 0.11) < 0.008) return rgb(brass);
        return noise3(x * 30, y * 30, 1) > 0.66 ? rgb(tone(banC, 0, -0.1, -0.1)) : null;
      }));
  }
  // the larvae squirming out of the window
  const lv = N('larvae', 'torso', [0.01, 0.6, 0.26], { rig: 'larvae', detail: 1 });
  for (const [a, b, c] of [[[0.04, 0.56, 0.26], [0.07, 0.53, 0.3], [0.08, 0.5, 0.3]], [[-0.04, 0.63, 0.26], [-0.08, 0.64, 0.29], [-0.11, 0.62, 0.29]], [[0.0, 0.66, 0.27], [0.02, 0.7, 0.3], [0.0, 0.72, 0.31]]]) {
    const radii = []; for (let i = 0; i <= 6; i++) radii.push(0.013 * (i % 2 ? 0.8 : 1) * (1 - i * 0.06));
    lv.hard.push(H.tube([a, b, c], radii, 12, 6).color(larva).pbr(0.25).lod(1));
  }
  // the head: a long skull in a two-coloured jester's hood, one great rheumy eye, a horn through the cloth, a needle grin
  const head = N('head', 'torso', [0, 0.92, 0.12], { rig: 'head', detail: 0.9, minRes: 32 });
  {
    const p = head.prims;
    // the hood: over the crown and down the back of the neck, halved yellow and purple, a rolled rim round the face
    const hd = (q) => q.color(hoodA).bump(0.002, 60, 'weave').tint(0.2, 16).pbr(0.9);
    p.push(hd(S.ellipsoid(0.098, 0.1, 0.1).at(0, 1.015, 0.115)));
    p.push(hd(S.ellipsoid(0.1, 0.07, 0.085).at(0, 0.93, 0.07).blend(0.03)));
    p.push(S.box(0.2, 0.4, 0.34).at(-0.1, 1.0, 0.02).color(hoodB).paint(0.004));
    p.push(sk(S.capsule([0, 0.88, 0.06], [0, 0.95, 0.14], 0.05, 0.045).blend(0.006)));
    p.push(sk(S.ellipsoid(0.075, 0.072, 0.09).at(0, 0.995, 0.16).blend(0.006)));
    p.push(sk(S.ellipsoid(0.058, 0.045, 0.07).at(0, 0.965, 0.225).blend(0.03)));
    p.push(sk(S.ellipsoid(0.07, 0.022, 0.035).at(0, 1.025, 0.225).blend(0.02)));
    p.push(S.torus(0.078, 0.014).rot(74, 0, 0).at(0, 1.0, 0.195).color(hoodB).bump(0.002, 60, 'weave').pbr(0.9).blend(0.006));
    p.push(S.sphere(0.031).at(0, 1.0, 0.252).color(0x2a1410).cut(0.008));
    p.push(S.torus(0.03, 0.008).rot(90, 0, 0).at(0, 1.0, 0.255).color(0x9a4a3a).paint(0.004, 0.005));
    head.hard.push(eyeAt([0, 1.0, 0.246], [0, 0.05, 1], 0.027, { iris: 0xe0c850, rim: 0x8a3a10, white: 0xd0c8a0, slit: true, veins: 0.9 }, 3));
    p.push(S.ellipsoid(0.008, 0.012, 0.008).at(0, 0.975, 0.29).color(0x1a0a08).cut(0.003));                         // nose pit
    p.push(S.ellipsoid(0.052, 0.012, 0.05).at(0, 0.948, 0.24).color(0x3a1410).cut(0.006));                           // the mouth
    for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.28; head.hard.push(spike([Math.sin(a) * 0.045, 0.955, 0.2 + Math.cos(a) * 0.05], [0, -1, 0.1], 0.016, 0.004, 0xd8d0a8, [0, 0, 1], 0.1).lod(1)); }
    for (let i = 0; i < 3; i++) { const s2 = onEll([0, 0.995, 0.16], [0.075, 0.072, 0.09], (rnd() * 2 - 1) * 0.8, -0.3 - rnd() * 0.3); boil(head, s2.p, s2.n, 0.008 + rnd() * 0.005, C); }
    // the hood's long point, flopping forward over the brow, a bell at its tip; lappets hanging to the chest
    const pts = [[0, 1.09, 0.1], [0, 1.17, 0.06], [0.01, 1.22, 0.1], [0.02, 1.2, 0.18], [0.025, 1.14, 0.22]];
    p.push(...S.limb(pts, [0.06, 0.042, 0.03, 0.02, 0.011]).map((q, i) => hd(q).color(i < 2 ? hoodA : hoodB).blend(0.012)));
    head.hard.push(...bell(add3(pts[4], [0, -0.01, 0]), 0.015, brass));
    for (const sx of [1, -1]) {
      const lp = [[sx * 0.075, 0.95, 0.15], [sx * 0.085, 0.89, 0.18], [sx * 0.075, 0.84, 0.2]];
      p.push(...S.limb(lp, [0.03, 0.022, 0.012]).map((q) => q.color(sx > 0 ? hoodB : hoodA).bump(0.002, 60, 'weave').pbr(0.9).blend(0.01)));
      head.hard.push(...bell(add3(lp[2], [0, -0.008, 0]), 0.012, brass));
    }
    // horns pushing out through the hood: a great one sweeping back, a broken stub
    head.hard.push(...horn([[0.04, 1.06, 0.14], [0.08, 1.12, 0.12], [0.11, 1.17, 0.06], [0.12, 1.19, -0.02], [0.11, 1.17, -0.08]], 0.028, [0x3a2a18, 0x7a6448, 0xc8b890], { rings: 14 }));
    head.hard.push(...horn([[-0.06, 1.06, 0.13], [-0.09, 1.1, 0.12]], 0.016, [0x3a2a18, 0x6a5438], { rings: 4, broken: true }));
  }
  const jaw = N('jaw', 'head', [0, 0.955, 0.17], { rig: 'jaw', detail: 0.9, minRes: 32 });
  jaw.prims.push(sk(S.ellipsoid(0.05, 0.022, 0.06).at(0, 0.928, 0.215)));
  jaw.prims.push(S.ellipsoid(0.04, 0.008, 0.045).at(0, 0.946, 0.22).color(0x5a1a18).pbr(0.3).blend(0.004));
  for (let i = 0; i < 8; i++) { const a = (i - 3.5) * 0.3; jaw.hard.push(spike([Math.sin(a) * 0.042, 0.94, 0.2 + Math.cos(a) * 0.045], [0, 1, 0.1], 0.014, 0.004, 0xd8d0a8, [0, 0, 1], 0.1).lod(1)); }
  jaw.hard.push(...drip([0.02, 0.92, 0.26], 0.06, glowC, 0.004, 0.3));
  // arms: long and thin; the blade in the right fist, a great hand-bell in the left, fuming miasma
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', X = sideX(sx);
    const Sp = X([0.15, 0.87, 0.04]), El = X([0.22, 0.68, 0.1]), Wr = sx > 0 ? X([0.24, 0.62, 0.28]) : X([0.2, 0.49, 0.16]);
    const { up, fo } = addArm(N, nm, 'torso', Sp, El, Wr, [0.044, 0.034, 0.027], sk, { detail: 0.68, minRes: 26 });
    up.prims.push(sk(S.sphere(0.03).at(...El).blend(0.01)));
    const b = onEll(lerp3(Sp, El, 0.4), [0.045, 0.06, 0.045], sx * 1.2, 0.2); boil(up, b.p, b.n, 0.011, C);
    up.prims.push(S.torus(0.045, 0.012).rot(0, 0, sx * 40).at(...lerp3(Sp, El, 0.1)).color(sx > 0 ? hoodB : hoodA).pbr(0.9).blend(0.006));   // motley cuff
    if (sx < 0) {
      const g = add3(Wr, [0, -0.04, 0.04]);
      hand(fo, Wr, g, 0.03, sk, { axis: [1, 0, 0], nail: 0x2a2014 });
      const wn = N('weapon', `fore${nm}`, g, { rig: 'weapon', detail: 1 });
      wn.hard = runeBlade(metal, glowC).map((q) => orient(q, g, [0, 0.62, 1]));
    } else {
      const g = add3(Wr, [0, -0.03, 0.04]);
      hand(fo, Wr, g, 0.03, sk, { axis: [0, 1, 0], nail: 0x2a2014 });
      // the hand-bell: a turned bone handle in the fist, a big cracked bronze bell hanging below (swings as he rings it)
      const hb = N('handbell', `fore${nm}`, g, { rig: 'handbell', detail: 1 });
      hb.hard.push(H.cyl(0.011, 0.013, 0.1, 7).at(g[0], g[1] + 0.01, g[2]).color(0xd0c4a0).pbr(0.6));
      hb.hard.push(H.sphere(0.016, 7).at(g[0], g[1] + 0.065, g[2]).color(brass).pbr(0.45, 0.75));
      hb.hard.push(...bell([g[0], g[1] - 0.035, g[2]], 0.055, brass));
      hb.hard.push(H.torus(0.055, 0.006, 12, 4).rot(90, 0, 0).at(g[0], g[1] - 0.135, g[2]).color(tone(brass, 0, 0, 0.1)).pbr(0.4, 0.8).lod(1));
      // the miasma: puffs of green fog round the bell's mouth
      const M0 = add3(g, [0, -0.16, 0.0]);
      const mi = N('miasma', 'handbell', M0, { rig: 'miasma', detail: 1 });
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4, r = 0.03 + (i % 4) * 0.022, q = add3(M0, [Math.cos(a) * r, (i % 4) * 0.018 - 0.02, Math.sin(a) * r]);
        mi.hard.push(H.sphere(0.026 + (i % 3) * 0.01, 7).scale(1.3, 0.7, 1.3).rot(0, i * 40, i * 13).at(...q).color([glowC, tone(glowC, 0.04, -0.2, -0.12), tone(glowC, -0.02, -0.25, -0.2)][i % 3]).glow(0.22).pbr(1).near());
      }
    }
  }
  flyCloud(N, 'torso', [0, 0.75, 0.05], 0.3, 10, rnd, 0.008, 0.4);
  return { kind: 'plague.herald', attack: 'swing', nodes: finish(N.nodes) };
}

/** a corroded rune-etched bladesword, grip at the origin, along +Y, the edge leading toward +Z */
function runeBlade(metal, glowC) {
  const out = [], rust = 0x6a4a28, verd = 0x4a8a6a;
  const o = [[-0.02, 0.09]];
  for (let i = 0; i <= 8; i++) { const y = 0.09 + i * 0.065, w = 0.026 - i * 0.0015, nick = i % 3 === 1 ? 0.006 : 0; o.push([w - nick, y]); }
  o.push([0.0, 0.7]);
  for (let i = 8; i >= 0; i--) { const y = 0.09 + i * 0.065, w = 0.026 - i * 0.0015, nick = i % 4 === 2 ? 0.007 : 0; o.push([-w + nick, y]); }
  const sh = (x, y, z) => {
    const n = noise3(x * 50, y * 50, z * 50 + 1), m = noise3(x * 12 + 4, y * 12, 2);
    if (Math.abs(x) < 0.005 && y > 0.14 && y < 0.6) return 0x2a2a20;                               // the fuller
    return m > 0.58 ? verd : n > 0.52 ? rust : m < 0.3 ? 0x4a3a28 : metal;
  };
  out.push(H.extrude(o, 0.009, 0.003).rot(0, -90, 0).color(metal).pbr(0.55, 0.65).shade(sh));
  for (let i = 0; i < 5; i++) for (const sx of [1, -1]) {                                       // runes etched down the fuller, faintly alight
    const y = 0.17 + i * 0.08, w = [0.012, 0.006, 0.014, 0.008, 0.012][i];
    out.push(slab(0.003, 0.022, w).rot((i % 2 ? 25 : -25) * sx, 0, 0).at(sx * 0.0055, y, 0).color(glowC).glow(0.7).pbr(0.4).lod(1));
  }
  out.push(H.box(0.03, 0.022, 0.12, 0.006).at(0, 0.08, 0).color(rust).pbr(0.6, 0.6));          // crossguard
  for (const sz of [1, -1]) out.push(spike([0, 0.08, sz * 0.06], [0, 0.6, sz], 0.035, 0.009, rust, [0, 1, 0], -0.4).lod(1));
  out.push(H.cyl(0.013, 0.014, 0.12, 7).at(0, 0.01, 0).color(0x2a1c10).pbr(0.9));
  out.push(H.sphere(0.02, 7).at(0, -0.06, 0).color(verd).pbr(0.5, 0.5));
  return out;
}

function heraldAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk;
  useActions(inner, rig, ['miasma']);
  const A = rig.arms || [], F = rig.forearms || [], k = c.moving ? 1 : 0;
  const gait = walk2(rig, c, base, 6.5, 0.48, 0.85);
  base.upperBody(rig, c, 'swing');
  const mk = actK(rig, 'miasma'), idle = Math.sin(t * 1.3 + ph);
  // the hunch: a slow, wheezing sway; the left hand holds the bell up and gives it a lazy shake now and then
  if (rig.torso) { rig.torso.rotation.x += 0.06 + 0.02 * idle + k * 0.08; rig.torso.rotation.z += Math.sin(gait) * 0.05 * k; }
  let ring = Math.max(0, Math.sin(t * 0.7 + ph)) ** 6 * 0.5 + k * 0.25;
  if (a < 0) { R(A[0], -0.35 + idle * 0.05 + Math.sin(gait) * 0.2 * k, 0, 0.1); R(F[0], -0.5); }
  let mScale = 0.55 + 0.1 * Math.sin(t * 2.1 + ph);
  if (a >= 0) { mScale = 0.6 + bellK(a) * 0.5; ring = Math.max(ring, bellK(a)); }
  if (mk >= 0) {
    // the herald's cry: the bell rung high overhead, the miasma billowing from it
    const b = bellK(mk);
    R(A[0], -2.2 * b - 0.35 * (1 - b), 0, 0.1 - 0.25 * b); R(F[0], -0.5 + 0.35 * b);
    if (rig.torso) rig.torso.rotation.x -= 0.15 * b;
    R(rig.head, -0.3 * b);
    mScale = 0.6 + 1.6 * b; ring = Math.max(ring, b * 1.4);
  }
  R(one(rig.handbell), Math.sin(t * 16 + ph) * 0.35 * ring, 0, Math.sin(t * 16 + ph + 1) * 0.2 * ring);
  const ban = one(rig.banner);
  if (ban) R(ban, -0.05 - k * 0.2 + Math.sin(t * 1.5 + ph) * 0.06 + Math.sin(gait * 2) * 0.05 * k, 0, Math.sin(t * 1.1 + ph) * 0.05);
  const mi = one(rig.miasma);
  if (mi) { show(mi, c.dead <= 0, mScale); base.R(mi, 0, t * 1.4 + ph, 0); }
  R(rig.jaw, 0.06 + (a >= 0 ? 0.3 * bellK(a) : mk >= 0 ? 0.35 * bellK(mk) : 0.06 * Math.max(0, Math.sin(t * 3 + ph))));
  if (rig.head && a < 0 && mk < 0) rig.head.rotation.z = Math.sin(t * 0.8 + ph) * 0.12;
  const lv = one(rig.larvae);
  if (lv) { R(lv, Math.sin(t * 7 + ph) * 0.12, Math.sin(t * 5.3 + ph) * 0.15, 0); lv.scale.setScalar(1 + Math.sin(t * 6 + ph) * 0.06); }
  fliesAnim(rig, c, base, 1.4);
  if (dieHeavy(inner, c, s, 0.08)) return;
  inner.position.y = k * Math.abs(Math.sin(gait)) * 0.02 * s;
  inner.position.z = (a >= 0 ? keys(a, [[0, 0], [0.38, -0.04], [0.56, 0.1], [1, 0]]) : 0) * s;
}

// =====================================================================================
//  GUT-PIPER: a manic three-faced jester daemon in harlequin motley, squeezing a gut-sac bagpipe
// =====================================================================================
// rig: torso, head, legs[2], shins[2], arms[2], forearms[2], bag, puffs, flops[3], flies
function gutPiper(def, o = {}) {
  const skin = col(o.skin, 0x86944e), mA = col(o.cloth, 0x9a8436), mB = col(o.cloth2, 0x55642a), mC = col(o.cloth3, 0x6a2a26), sac = col(o.sac, 0x9a6a62), glowC = col(o.glow, 0xb0c850);
  const skinD = tone(skin, 0.03, -0.08, -0.14), bone = 0xb8a882, brass = 0x8a6a30, ruff = col(o.ruff, 0xd0a838), ruffL = 0xe0d8b8, gutC = 0xa85a5a;
  const C = { boilR: 0x8a3a28, pus: 0xd0c048 };
  const rnd = rng(hashStr((def.id || 'piper') + ':piper'));
  const sk = (q) => q.color(skin).bump(0.003, 30, 'noise').tint(0.25, 10).pbr(0.55, 0);
  const cl = (c0) => (q) => q.color(c0).bump(0.002, 60, 'weave').tint(0.18, 14).pbr(0.9);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  // long thin legs in harlequin hose, pointed curling shoes with bells
  for (const sx of [1, -1]) {
    const hose = sx > 0 ? cl(mA) : cl(mB), hose2 = sx > 0 ? cl(mB) : cl(mA);
    const lg = addLeg(N, sx > 0 ? 'L' : 'R', 'root', sx, [[0.075, 0.46, 0], [0.105, 0.26, 0.05], [0.095, 0.07, -0.02], [0.095, 0, 0.01]], [0.045, 0.031, 0.025], hose,
      { detail: 0.7, minRes: 26, muscle: 1.05, foot: { kind: 'claw', len: 0.1, w: 0.034, toes: 1, clawLen: 0, col: mC } });
    for (const q of lg.lo.prims) hose2(q);
    lg.lo.prims[lg.lo.prims.length - 1].color(mC); lg.lo.prims[lg.lo.prims.length - 2].color(mC); lg.lo.prims[lg.lo.prims.length - 3].color(mC);
    const toe = [sx * 0.095, 0.02, 0.07];
    lg.lo.hard.push(H.tube([toe, add3(toe, [0, 0.0, 0.06]), add3(toe, [0, 0.03, 0.1]), add3(toe, [0, 0.06, 0.09])], [0.018, 0.012, 0.007, 0.004], 14, 6).color(mC).pbr(0.85));
    lg.lo.hard.push(...bell(add3(toe, [0, 0.055, 0.09]), 0.011, brass));
    lg.up.prims.push(S.torus(0.05, 0.012).at(sx * 0.08, 0.43, 0).color(mC).paint(0.004, 0.008));
  }
  const torso = N('torso', 'root', [0, 0.46, 0], { rig: 'torso', detail: 0.64 });
  {
    const p = torso.prims;
    p.push(sk(S.ellipsoid(0.1, 0.07, 0.08).at(0, 0.49, 0)));
    p.push(sk(S.ellipsoid(0.145, 0.145, 0.145).at(0, 0.6, 0.06).blend(0.05)));                    // pot belly
    p.push(cl(mA)(S.ellipsoid(0.12, 0.12, 0.09).rot(10, 0, 0).at(0, 0.78, 0.0).blend(0.05)));     // doublet
    for (let i = -3; i <= 3; i++) for (let j = 0; j < 4; j++) {                                      // harlequin diamonds
      if ((i + j) % 2) continue;
      p.push(S.box(0.05, 0.05, 0.4).rot(0, 0, 45).scale(1).at(i * 0.045, 0.7 + j * 0.055, 0).color(j % 2 ? mC : mB).paint(0.004));
    }
    p.push(...S.mirrorX([cl(mA)(S.ellipsoid(0.06, 0.06, 0.06).at(0.12, 0.84, 0.0).blend(0.04))]));
    // the belly bursts out under the doublet's ragged hem
    p.push(S.ellipsoid(0.13, 0.11, 0.12).at(0, 0.58, 0.1).color(tone(skin, 0, -0.05, 0.06)).paint(0.03));
    p.push(S.sphere(0.014).at(0.01, 0.6, 0.21).color(0x3a2a14).cut(0.006));
    for (let i = 0; i < 7; i++) { const sp = onEll([0, 0.6, 0.06], [0.145, 0.145, 0.145], (rnd() * 2 - 1) * 2.5, rnd() * 0.9 - 0.6); boil(torso, sp.p, sp.n, 0.01 + rnd() * 0.01, C); }
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; p.push(S.ellipsoid(0.03, 0.02, 0.016).rot(0, -a / DEG, 0).at(Math.sin(a) * 0.12, 0.69, Math.cos(a) * 0.095 + 0.03).color([mA, mB, mC][i % 3]).pbr(0.9).blend(0.008)); }   // hem points
    p.push(S.torus(0.105, 0.01).at(0, 0.52, 0.02).color(0x3a2a18).pbr(0.85).paint(0.004, 0.008));
    // the ruff: a scalloped ring of filthy linen
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; p.push(S.ellipsoid(0.05, 0.02, 0.04).rot(0, -a / DEG, 0).at(Math.sin(a) * 0.105, 0.895 + (i % 2) * 0.008, Math.cos(a) * 0.09).color(i % 2 ? ruff : ruffL).pbr(0.85).blend(0.01)); }
  }
  for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.55; torso.hard.push(...bell([Math.sin(a) * 0.13, 0.875, Math.cos(a) * 0.11], 0.011, brass)); }
  // the belly split under the hem, loops of gut spilling down over the hose
  torso.prims.push(S.ellipsoid(0.07, 0.04, 0.05).at(-0.02, 0.53, 0.17).color(0x8a3a30).paint(0.01, 0.006), S.ellipsoid(0.05, 0.025, 0.05).at(-0.02, 0.53, 0.19).color(0x3a1410).cut(0.008));
  torso.hard.push(gut([[-0.05, 0.53, 0.18], [-0.07, 0.48, 0.22], [-0.04, 0.42, 0.22], [0.0, 0.44, 0.2], [0.01, 0.5, 0.19]], 0.018, gutC, 1));
  torso.hard.push(gut([[0.0, 0.53, 0.19], [0.03, 0.47, 0.21], [0.05, 0.4, 0.19], [0.03, 0.36, 0.17]], 0.015, tone(gutC, 0.01, -0.05, -0.08), 1), ...drip([0.03, 0.36, 0.17], 0.04, 0x8a3a3a, 0.005));
  // the head: round and three-faced: the front one a huge manic eye and cheeks blown out round the blowpipe, two wailing
  // faces either side; a harlequin cap under a brass crown, three bell-tipped flops
  const head = N('head', 'torso', [0, 0.9, 0.02], { rig: 'head', detail: 0.95, minRes: 32 });
  {
    const p = head.prims;
    p.push(sk(S.capsule([0, 0.88, 0.0], [0, 0.94, 0.04], 0.04, 0.04)));
    p.push(sk(S.ellipsoid(0.092, 0.08, 0.082).at(0, 0.99, 0.05)));
    p.push(...S.mirrorX([sk(S.sphere(0.04).at(0.05, 0.95, 0.1).blend(0.03))]));
    p.push(S.sphere(0.036).at(0.005, 1.005, 0.12).color(0x2a1410).cut(0.008));
    p.push(S.torus(0.034, 0.008).rot(90, 0, 0).at(0.005, 1.005, 0.122).color(0x9a4a3a).paint(0.004, 0.006));
    head.hard.push(eyeAt([0.005, 1.005, 0.115], [0.05, 0.1, 1], 0.032, { iris: 0xd85a2a, rim: 0x5a1a08, white: 0xe0d8b0, veins: 1.2 }, 3));
    p.push(S.ellipsoid(0.07, 0.014, 0.03).rot(0, 0, 0).at(0, 0.935, 0.12).color(0x3a1410).cut(0.006));        // the grin
    for (const sx of [1, -1]) p.push(S.ellipsoid(0.02, 0.01, 0.02).rot(0, 0, sx * -30).at(sx * 0.065, 0.945, 0.1).color(0x3a1410).cut(0.004));
    for (let i = 0; i < 6; i++) { const x = (i - 2.5) * 0.02; if (Math.abs(x) < 0.012) continue; head.hard.push(spike([x, 0.94, 0.135 - Math.abs(x) * 0.3], [0, -1, 0.1], 0.012, 0.004, 0xd8d0a8, [0, 0, 1], 0.1).lod(1)); }
    p.push(sk(S.ellipsoid(0.014, 0.02, 0.016).at(0, 0.97, 0.15).blend(0.01)));                                   // nose stub
    // two more faces, one on each side of the skull, wailing along to the tune
    for (const sx of [1, -1]) {
      const f = onEll([0, 0.99, 0.05], [0.085, 0.08, 0.082], sx * 1.25, 0.0), n = f.n, tg = norm3([n[2], 0, -n[0]]), U = [0, 1, 0];
      const F = (a, b, c) => add3(add3(add3(f.p, mul3(tg, a)), mul3(U, b)), mul3(n, c));
      p.push(sk(S.ellipsoid(0.04, 0.014, 0.02).at(...F(0, 0.022, 0.0)).blend(0.01)));                          // brow
      p.push(sk(S.ellipsoid(0.012, 0.018, 0.014).at(...F(0, -0.002, 0.012)).blend(0.008)));                    // nose
      for (const e of [1, -1]) { p.push(S.sphere(0.011).at(...F(e * 0.019, 0.008, 0.002)).color(0x1a0a08).cut(0.004)); head.hard.push(glowEye(F(e * 0.019, 0.008, -0.002), 0.006, 0xe0d050, 0.6).lod(1)); }
      p.push(S.ellipsoid(0.014, 0.016, 0.02).at(...F(0, -0.032, 0.0)).color(0x3a1410).cut(0.005));            // a wailing mouth
      p.push(S.ellipsoid(0.022, 0.024, 0.012).at(...F(0, -0.032, 0.004)).color(0x9a4a3a).paint(0.004, 0.004));
    }
    // the hood and its crown: a harlequin cap, a dented brass crown of ball-tipped points
    p.push(S.ellipsoid(0.094, 0.06, 0.09).at(0, 1.035, 0.04).color(mB).bump(0.002, 60, 'weave').pbr(0.9).blend(0.006));
    p.push(S.box(0.2, 0.1, 0.2).rot(0, 45, 0).at(0, 1.06, 0.04).color(mA).paint(0.004));
    p.push(S.torus(0.088, 0.013).rot(-6, 0, 0).at(0, 1.02, 0.045).color(brass).pbr(0.4, 0.75).blend(0.004));
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.2, q = [Math.sin(a) * 0.088, 1.03, 0.045 + Math.cos(a) * 0.088];
      head.hard.push(spike(q, [Math.sin(a) * 0.25, 1, Math.cos(a) * 0.25], 0.045, 0.016, brass, [0, 0, 1], 0).lod(1), H.sphere(0.009, 6).at(q[0] + Math.sin(a) * 0.012, q[1] + 0.047, q[2] + Math.cos(a) * 0.012).color(ruff).pbr(0.4, 0.7).lod(1));
    }
    for (let i = 0; i < 3; i++) { const sp = onEll([0, 0.99, 0.05], [0.085, 0.08, 0.082], (i - 1) * 1.2 + 0.3, -0.3); boil(head, sp.p, sp.n, 0.008, C); }
  }
  const flops = [[[0.07, 1.05, 0.03], [0.16, 1.1, 0.02], [0.22, 1.06, 0.04], [0.24, 0.98, 0.06]], [[-0.07, 1.05, 0.03], [-0.15, 1.13, 0.0], [-0.2, 1.12, 0.02], [-0.22, 1.05, 0.04]], [[0, 1.08, -0.02], [0.0, 1.17, -0.06], [0.03, 1.2, -0.13], [0.04, 1.13, -0.18]]];
  flops.forEach((pts, i) => {
    const f = N(`flop${i}`, 'head', pts[0], { rig: 'flops', detail: 0.8, minRes: 26 });
    const c0 = [mA, mC, mB][i];
    f.prims.push(...S.limb(pts, [0.03, 0.024, 0.016, 0.01]).map((q) => cl(c0)(q).blend(0.01)));
    f.hard.push(...bell(add3(pts[3], [0, -0.008, 0]), 0.016, brass));
  });
  // arms in the playing pose: the left hugs the gut-sac, the right fingers the chanter
  const arms = { L: [[0.13, 0.84, 0.0], [0.2, 0.66, 0.03], [0.13, 0.62, 0.17]], R: [[-0.13, 0.84, 0.0], [-0.2, 0.68, 0.08], [-0.07, 0.64, 0.2]] };
  for (const nm of ['L', 'R']) {
    const [Sp, El, Wr] = arms[nm], sx = nm === 'L' ? 1 : -1;
    const sleeve = nm === 'L' ? cl(mC) : cl(mA);
    const { up, fo } = addArm(N, nm, 'torso', Sp, El, Wr, [0.04, 0.03, 0.024], sk, { detail: 0.76, minRes: 26 });
    up.prims.forEach((q) => sleeve(q));
    up.prims.push(S.torus(0.035, 0.01).rot(0, 0, sx * 50).at(...lerp3(Sp, El, 0.95)).color(ruff).pbr(0.85).blend(0.006));
    hand(fo, Wr, add3(Wr, nm === 'L' ? [-0.02, 0.0, 0.05] : [0.04, -0.03, 0.04]), 0.026, sk, { open: true, curl: nm === 'L' ? -0.2 : -0.6, long: 1.5, nail: 0x2a2014 });
  }
  // the bagpipes, all on the bag node: the gut-sac, three drones over the left shoulder, a blowpipe, the chanter
  const BC = [0.17, 0.71, 0.1];
  const bag = N('bag', 'torso', BC, { rig: 'bag', detail: 0.8 });
  {
    const p = bag.prims;
    p.push(S.ellipsoid(0.1, 0.075, 0.09).rot(0, 0, -25).at(...BC).color(sac).tint(0.18, 20).bump(0.003, 30, 'noise').pbr(0.25));
    p.push(S.ellipsoid(0.05, 0.04, 0.04).at(...add3(BC, [0.06, -0.06, 0.02])).color(sac).pbr(0.25).blend(0.03));
    for (const d of [-0.04, 0.03]) p.push(S.torus(0.075, 0.008).rot(0, 0, 65).at(...add3(BC, [d, d * -0.4, 0])).color(tone(sac, 0, 0.05, -0.18)).pbr(0.3).paint(0.004, -0.004));
    for (let i = 0; i < 5; i++) { const sp = onEll(BC, [0.1, 0.075, 0.09], (rnd() * 2 - 1) * 2.8, rnd() * 1.2 - 0.6); p.push(S.capsule(sp.p, add3(sp.p, mul3(norm3([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]), 0.05)), 0.004, 0.003).color(0x7a3a4a).paint(0.004, 0.003)); }   // veins
    p.push(S.capsule(add3(BC, [-0.05, 0.06, 0.06]), add3(BC, [0.06, -0.05, 0.07]), 0.003, 0.003).color(0x2a1408).paint(0.003, 0.002));   // stitched seam
    boil(bag, add3(BC, [0.02, 0.03, 0.088]), [0, 0.3, 1], 0.013, C, 0.03);
  }
  const drones = [[[0.18, 0.77, 0.06], [0.22, 0.95, -0.06], [0.25, 1.1, -0.14]], [[0.16, 0.77, 0.05], [0.16, 0.94, -0.08], [0.14, 1.04, -0.15]], [[0.2, 0.76, 0.05], [0.29, 0.9, -0.05], [0.36, 1.0, -0.1]]];
  const tips = [];
  drones.forEach((pts, i) => {
    bag.hard.push(H.tube(pts, [0.012, 0.011, 0.01], 12, 7).color(i === 1 ? brass : bone).pbr(i === 1 ? 0.5 : 0.6, i === 1 ? 0.6 : 0));
    const d = norm3(sub3(pts[2], pts[1]));
    bag.hard.push(orient(H.lathe([[0.01, 0], [0.013, 0.01], [0.016, 0.03], [0.026, 0.05], [0.022, 0.052], [0.008, 0.035]], 10).color(brass).pbr(0.5, 0.6), pts[2], d));
    for (const u of [0.3, 0.65]) bag.hard.push(orient(H.cyl(0.015, 0.015, 0.012, 8), lerp3(pts[1], pts[u > 0.5 ? 2 : 0], 0.5), d).color(brass).pbr(0.5, 0.6).lod(1));
    tips.push(add3(pts[2], mul3(d, 0.06)));
  });
  bag.hard.push(H.tube([add3(BC, [-0.05, 0.05, 0.04]), [0.08, 0.86, 0.14], [0.02, 0.93, 0.15]], 0.007, 12, 6).color(bone).pbr(0.6));      // blowpipe
  bag.hard.push(H.tube([add3(BC, [-0.06, -0.04, 0.06]), [0.02, 0.62, 0.21], [-0.1, 0.56, 0.24]], [0.012, 0.011, 0.01], 12, 7).color(bone).pbr(0.6));   // chanter
  bag.hard.push(orient(H.lathe([[0.01, 0], [0.014, 0.01], [0.024, 0.035], [0.02, 0.037], [0.008, 0.02]], 10).color(brass).pbr(0.5, 0.6), [-0.1, 0.56, 0.24], [-0.8, -0.45, 0.2]));
  for (let i = 0; i < 4; i++) bag.hard.push(H.sphere(0.004, 5).at(...add3(lerp3([0.02, 0.62, 0.21], [-0.1, 0.56, 0.24], 0.15 + i * 0.2), [0, 0.01, 0.004])).color(0x1a0a06).lod(0));
  // the gas it wheezes out
  const pf = N('puffs', 'bag', BC, { rig: 'puffs', detail: 1 });
  tips.forEach((tp, i) => { for (let j = 0; j < 3; j++) pf.hard.push(H.sphere(0.02 + j * 0.01, 7).at(...add3(tp, [0.01 * j, 0.03 * j, -0.02 * j])).color(j % 2 ? glowC : tone(glowC, 0.03, -0.2, -0.1)).glow(0.4).pbr(0.95).near()); });
  flyCloud(N, 'torso', [0.1, 0.8, 0.05], 0.25, 8, rnd, 0.008, 0.3);
  return { kind: 'plague.piper', attack: 'cast', nodes: finish(N.nodes) };
}

function piperAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk;
  useActions(inner, rig, ['pipe']);
  const A = rig.arms || [], F = rig.forearms || [], L = rig.legs || [], Sh = rig.shins || [], k = c.moving ? 1 : 0;
  const pk = actK(rig, 'pipe'), frenzy = Math.max(a >= 0 ? bellK(a) : 0, pk >= 0 ? bellK(pk) : 0);
  // a jig: idle he hops from foot to foot to his own tune; walking it becomes high capering kicks
  const beat = t * (k ? 7 : 4.5) + ph, hop = Math.sin(beat);
  for (let i = 0; i < 2; i++) {
    const sg = i ? -1 : 1, lift = Math.max(0, hop * sg);
    R(L[i], -(k ? 0.7 : 0.25) * lift - (k ? Math.sin(beat) * sg * 0.3 : 0), 0, sg * 0.04);
    R(Sh[i], (k ? 1.2 : 0.6) * lift + 0.05);
  }
  // squeeze: the bag swells and empties on the beat; harder in the frenzy
  const sq = Math.sin(t * (3 + frenzy * 9) + ph), bg = one(rig.bag);
  if (bg) { const f = 1 + sq * (0.07 + frenzy * 0.12) - frenzy * 0.08; bg.scale.set(f * (1 + frenzy * 0.05), f, f); R(bg, sq * 0.04, 0, frenzy * 0.1); }
  R(A[0], -0.05 + sq * 0.05, 0, -0.06 - sq * (0.05 + frenzy * 0.1)); R(F[0], -0.05 - sq * 0.04);
  R(A[1], -0.03 + Math.sin(t * 2 + ph) * 0.02, 0, 0.02); R(F[1], Math.sin(t * 15 + ph) * (0.05 + frenzy * 0.08));
  let tx = Math.sin(beat * 2) * 0.03 - frenzy * 0.25, tz = hop * 0.08 + Math.sin(t * 1.1) * 0.03;
  R(rig.torso, tx, Math.sin(beat) * 0.12 * (k ? 1 : 0.5) + (a >= 0 ? Math.sin(a * 18) * 0.2 * frenzy : 0), tz);
  R(rig.head, Math.sin(beat * 2) * 0.08 - frenzy * 0.25, Math.sin(t * 1.3 + ph) * 0.2 * (1 - frenzy), -tz * 1.4 + Math.sin(t * 9) * 0.08 * frenzy);
  (rig.flops || []).forEach((f, i) => R(f, Math.sin(beat * 2 + i * 1.7) * (0.18 + frenzy * 0.2), 0, Math.sin(beat + i) * 0.2));
  const pf = one(rig.puffs);
  if (pf) show(pf, frenzy > 0.15 && c.dead <= 0, 0.4 + frenzy * 1.0 + Math.max(0, sq) * 0.2);
  fliesAnim(rig, c, base, 1.2);
  if (c.dead > 0) {
    if (bg) bg.scale.setScalar(Math.max(0.55, 1 - c.dead * 0.6));
    dieHeavy(inner, c, s, 0.08);
    return;
  }
  inner.rotation.x = 0; inner.rotation.z = 0;
  inner.position.y = (Math.max(0, hop) * (k ? 0.07 : 0.025) + frenzy * Math.abs(Math.sin(t * 14)) * 0.03) * s;
  inner.position.z = 0;
}

// =====================================================================================
//  BLIGHT-TALLIER: a crooked, many-mouthed daemon clerk, the carnival's book-keeper: a battered top hat, a striped waistcoat,
//  a flayed-skin scroll, a quill and a whip
// =====================================================================================
// rig: torso, head, jaw, legs[2], shins[2], arms[2], forearms[2], weapon (whip handle), whip[5] (lash), tongue, flies
function blightTallier(def, o = {}) {
  const skin = col(o.skin, 0x808c52), parch = col(o.scroll, 0xc8a88a), metal = col(o.metal, 0x8a6a30), glowC = col(o.glow, 0xa8c040);
  const hatC = col(o.hat, 0x2e2a26), vestA = col(o.cloth, 0x6a2a5a), vestB = col(o.cloth2, 0xb89a48);
  const skinD = tone(skin, 0.03, -0.08, -0.14), skinL = tone(skin, -0.02, 0.02, 0.08), mouthC = 0x4a1414, lipC = 0x8a4a3a, ink = 0x1a1008, LEATHER = 0x3a2616;
  const C = { boilR: 0x8a3a28, pus: 0xd0c048, raw: 0x8a3a30, pit: 0x2a100c };
  const rnd = rng(hashStr((def.id || 'tallier') + ':tallier'));
  const sk = (q) => q.color(skin).bump(0.003, 28, 'noise').tint(0.28, 10).pbr(0.55, 0);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  /** a mouth on the skin at p facing n: raw lips, a dark gullet, little teeth */
  const mouth = (part, p, n, w, h, rot = 0, teeth = 5) => {
    const e = frameEuler(n, [0, 1, 0]);
    const pl = (q) => q.rot(0, 0, rot).rot(90, 0, 0).rot(e[0], e[1], e[2]).at(p[0], p[1], p[2]);
    part.prims.push(pl(S.ellipsoid(w * 1.25, h * 2.2, w * 0.5).color(lipC).pbr(0.35).paint(w * 0.15, w * 0.12)));
    part.prims.push(pl(S.ellipsoid(w, h, w * 0.6).color(mouthC).pbr(0.3).cut(w * 0.12)));
    for (let i = 0; i < teeth; i++) for (const sy of [1, -1]) {
      const x = (i - (teeth - 1) / 2) / teeth * w * 1.5, q = pl(S.sphere(0.001).at(x, sy * h * 0.75, w * 0.05));
      q.m.decompose(_t, _q, _s);
      part.hard.push(spike([_t.x, _t.y, _t.z], add3(mul3(n, 0.3), mul3(new THREE.Vector3(0, -sy, 0).applyQuaternion(_q).toArray(), 1)), h * 0.9, h * 0.25, 0xd8d0a8, n, 0.1).lod(1));
    }
  };
  for (const sx of [1, -1]) {
    const lg = addLeg(N, sx > 0 ? 'L' : 'R', 'root', sx, [[0.09, 0.42, 0], [0.12, 0.23, 0.06], [0.11, 0.06, -0.01], [0.11, 0, 0.02]], [0.05, 0.035, 0.028], sk,
      { detail: 0.64, minRes: 24, muscle: 1.1, foot: { kind: 'claw', len: 0.1, w: 0.036, toes: 3, clawLen: 0.03, claw: 0x2a2014, spread: 0.5 } });
    if (sx > 0) mouth(lg.up, [0.135, 0.34, 0.05], norm3([0.6, 0, 0.8]), 0.022, 0.006, 70, 3);
    else { const b = onEll([-0.11, 0.34, 0.01], [0.05, 0.08, 0.05], -1, 0.1); boil(lg.up, b.p, b.n, 0.012, C, 0.03); }
  }
  const torso = N('torso', 'root', [0, 0.42, 0], { rig: 'torso', detail: 0.66 });
  const BC = [0, 0.56, 0.06], BRr = [0.16, 0.15, 0.15];
  {
    const p = torso.prims;
    p.push(sk(S.ellipsoid(0.11, 0.07, 0.08).at(0, 0.45, 0)));
    p.push(sk(S.ellipsoid(...BRr).at(...BC).blend(0.05)));
    p.push(sk(S.ellipsoid(0.13, 0.11, 0.09).rot(20, 0, -10).at(0.03, 0.76, 0.02).blend(0.05)));
    p.push(sk(S.ellipsoid(0.12, 0.11, 0.1).rot(0, 0, -12).at(0.05, 0.8, -0.07).blend(0.05)));       // the crooked hump
    p.push(sk(S.ellipsoid(0.07, 0.06, 0.07).at(0.14, 0.86, 0.0).blend(0.04)), sk(S.ellipsoid(0.06, 0.05, 0.06).at(-0.11, 0.8, 0.0).blend(0.04)));
    for (let i = 0; i < 5; i++) p.push(S.sphere(0.016).at(0.06 - i * 0.012, 0.9 - i * 0.07, -0.15 + i * 0.012).color(skinL).blend(0.02));
    for (let i = 0; i < 8; i++) { const sp = onEll(BC, BRr, Math.PI + (rnd() * 2 - 1) * 1.6, rnd() * 1.0 - 0.4); if (i % 3) boil(torso, sp.p, sp.n, 0.011 + rnd() * 0.01, C); else sore(torso, sp.p, 0.013, C); }
    p.push(S.torus(0.105, 0.012).at(0, 0.45, 0.01).color(LEATHER).pbr(0.85).paint(0.004, 0.01));
    // a striped waistcoat, too small, buttoned over the hump and gaping at the belly
    for (let i = -5; i <= 5; i++) p.push(S.box(0.026, 0.26, 0.5).rot(0, 0, -10).at(0.03 + i * 0.026, 0.8, 0).color(i % 2 ? vestA : vestB).pbr(0.85).paint(0.003, 0.004));
    for (let i = 0; i < 3; i++) p.push(S.sphere(0.011).at(0.1, 0.84 - i * 0.05, 0.1 - i * 0.004).color(metal).pbr(0.4, 0.8).blend(0.003));
  }
  // the mouths: a great grin across the belly, one on the chest, one on the shoulder
  mouth(torso, [0, 0.53, 0.205], [0, -0.1, 1], 0.075, 0.016, 0, 7);
  mouth(torso, [-0.05, 0.77, 0.118], norm3([-0.3, 0.15, 1]), 0.03, 0.008, 75, 4);
  mouth(torso, [0.09, 0.62, 0.17], norm3([0.6, 0.2, 1]), 0.024, 0.007, -30, 3);
  mouth(torso, [0.16, 0.88, 0.03], norm3([0.6, 0.6, 0.3]), 0.022, 0.006, 20, 3);
  const tg = N('tongue', 'torso', [0, 0.52, 0.2], { rig: 'tongue', detail: 1 });
  tg.hard.push(H.tube([[0, 0.525, 0.19], [0.01, 0.51, 0.24], [-0.01, 0.48, 0.27], [0.0, 0.45, 0.27]], [0.018, 0.016, 0.012, 0.008], 12, 7).color(0xa85a62).pbr(0.25));
  // the ledger: a tray hung from the neck, a flayed-skin scroll unrolling over its side to the ground
  {
    const h = torso.hard, TY = 0.7, tz = 0.25;
    h.push(H.box(0.22, 0.014, 0.13, 0.004).rot(18, 0, 0).at(0.01, TY, tz).color(0x4a3420).pbr(0.85));
    h.push(slab(0.2, 0.003, 0.11).rot(18, 0, 0).at(0.01, TY + 0.009, tz).color(parch).pbr(0.85));
    for (let r = 0; r < 3; r++) for (let gI = 0; gI < 3; gI++) for (let i = 0; i < 5; i++) {        // tallies in fives
      const x0 = -0.075 + gI * 0.055 + i * 0.008, z0 = -0.03 + r * 0.03;
      const st = i < 4 ? slab(0.002, 0.002, 0.018) : slab(0.002, 0.002, 0.03).rot(0, 62, 0).at(-0.016, 0, 0);
      h.push(st.at(x0, 0.0025, z0).rot(18, 0, 0).at(0.01, TY + 0.009, tz).color(ink).pbr(0.5).lod(0));
    }
    for (const sx of [1, -1]) h.push(H.tube([[sx * 0.09, TY + 0.01, tz - 0.04], [sx * 0.11, 0.8, 0.12], [sx * 0.07, 0.9, 0.04]], 0.005, 10, 5).color(LEATHER).pbr(0.85).lod(1));
    const R0 = [0.13, TY - 0.005, tz];
    h.push(H.cyl(0.016, 0.016, 0.15, 10).rot(90, 0, 0).at(...R0).color(0xd0c4a0).pbr(0.6));
    for (const sz of [1, -1]) h.push(H.sphere(0.02, 8).at(R0[0], R0[1], R0[2] + sz * 0.08).color(0xd0c4a0).pbr(0.6).lod(1));
    const sheet = H.sheet(0.13, 0.66, 4, 22, (u, v) => { const d = 1 - v; return [0.035 * Math.sin(d * 5.5) * d + 0.02 * d, 0, 0.02 * Math.sin(d * 7 + u)]; }).rot(0, 90, 0).at(R0[0] + 0.018, R0[1] - 0.33, R0[2])
      .color(parch).pbr(0.8).shade((x, y, z) => {
        const ry = (y + 1) * 34, fy = ry % 1, cx = (x + 1) * 75, fx = cx % 1, grp = Math.floor(cx) % 6;
        if (fy > 0.25 && fy < 0.75 && ((grp < 4 && fx < 0.28) || (grp === 4 && Math.abs(fx - fy) < 0.15)) && Math.floor(ry) % 4 !== 3) return ink;   // tallies in fives
        const n = noise3(x * 40, y * 40, z * 40); return n > 0.68 ? 0x9a6a5a : n < 0.25 ? 0xb08870 : null;                      // blotched skin
      });
    h.push(sheet);
    h.push(H.cyl(0.02, 0.02, 0.14, 10).rot(90, 0, 0).at(R0[0] + 0.05, 0.03, R0[2]).color(parch).pbr(0.8));
    h.push(...bell([-0.1, 0.46, 0.08], 0.018, metal));
    h.push(H.cyl(0.022, 0.026, 0.04, 9).at(-0.13, 0.4, 0.04).color(0x2a2a1a).pbr(0.4, 0.3), H.cyl(0.012, 0.012, 0.012, 8).at(-0.13, 0.425, 0.04).color(metal).pbr(0.5, 0.6).lod(1));   // inkpot
    for (let i = 0; i < 2; i++) {                                                                   // scroll cases slung on the back
      h.push(H.cyl(0.022, 0.022, 0.2, 9).rot(0, 0, 20 - i * 34).at(0.07 - i * 0.1, 0.78, -0.17 + i * 0.01).color(i ? 0x6a4a2a : 0x8a5a3a).pbr(0.7));
      for (const e of [-0.1, 0.1]) h.push(H.cyl(0.025, 0.025, 0.015, 9).at(0, e, 0).rot(0, 0, 20 - i * 34).at(0.07 - i * 0.1, 0.78, -0.17 + i * 0.01).color(metal).pbr(0.5, 0.6).lod(1));
    }
  }
  // the head: broad and bald, one eye behind a brass monocle, one crooked horn, a wide mouth
  const head = N('head', 'torso', [0.03, 0.88, 0.06], { rig: 'head', detail: 0.95, minRes: 30 });
  {
    const p = head.prims;
    p.push(sk(S.capsule([0.03, 0.86, 0.02], [0.03, 0.93, 0.07], 0.045, 0.045)));
    p.push(sk(S.ellipsoid(0.09, 0.07, 0.08).at(0.03, 0.96, 0.09)));
    p.push(...S.mirrorX([sk(S.ellipsoid(0.04, 0.045, 0.04).at(0.06, 0.92, 0.12).blend(0.03))]).map((q, i) => (i ? q.at(0.06, 0, 0) : q)));
    p.push(S.sphere(0.03).at(0.055, 0.985, 0.155).color(0x2a1410).cut(0.008));
    head.hard.push(eyeAt([0.055, 0.985, 0.15], [0.1, 0.05, 1], 0.026, { iris: 0xc8d050, rim: 0x5a6a10, white: 0xd8d0a8, veins: 0.7 }, 3));
    head.hard.push(orient(H.torus(0.032, 0.005, 14, 5), [0.055, 0.985, 0.175], [0, 0, 1], [0, 1, 0]).color(metal).pbr(0.35, 0.85));
    head.hard.push(H.tube([[0.087, 0.985, 0.172], [0.11, 0.93, 0.16], [0.1, 0.88, 0.14]], 0.0022, 10, 4).color(metal).pbr(0.35, 0.85).lod(1));
    p.push(sk(S.ellipsoid(0.018, 0.022, 0.02).at(0.01, 0.955, 0.165).blend(0.01)));
    head.hard.push(...horn([[-0.02, 1.0, 0.08], [-0.05, 1.06, 0.06], [-0.04, 1.11, 0.01], [-0.075, 1.15, -0.04]], 0.02, [0x3a2a18, 0x7a6448, 0xb8a888], { rings: 14 }));
    // a battered top hat, crumpled and tilted, a purple band with a quill stuck in it; the horn goes straight through
    const hatP = [[0.001, 0], [0.105, 0], [0.11, 0.008], [0.068, 0.012], [0.064, 0.03], [0.07, 0.1], [0.074, 0.15], [0.068, 0.158], [0.001, 0.156]];
    head.hard.push(H.lathe(hatP, 14).scale(1, 1, 0.88).rot(-6, 0, 12).at(0.04, 1.015, 0.08).color(hatC).pbr(0.9)
      .shade((x, y, z) => (noise3(x * 50, y * 50, z * 50) > 0.66 ? rgb(0x4a4232) : y < 0.01 && noise3(x * 20, 1, z * 20) > 0.6 ? rgb(0x5a4a2a) : null)));
    head.hard.push(H.cyl(0.067, 0.066, 0.026, 14, true).scale(1, 1, 0.88).at(0, 0.03, 0).rot(-6, 0, 12).at(0.04, 1.015, 0.08).color(vestA).pbr(0.85));
    head.hard.push(...orientAll(feather(0.17, 0xd8d0c0), [0.1, 1.04, 0.06], [-0.25, 1, -0.35]));    // a spare quill in the hat band
    for (let i = 0; i < 3; i++) { const sp = onEll([0.03, 0.96, 0.09], [0.09, 0.07, 0.08], (rnd() * 2 - 1) * 2.5, rnd() * 0.6); boil(head, sp.p, sp.n, 0.008, C); }
  }
  const jaw = N('jaw', 'head', [0.03, 0.92, 0.07], { rig: 'jaw', detail: 0.95, minRes: 30 });
  jaw.prims.push(sk(S.ellipsoid(0.075, 0.03, 0.06).at(0.03, 0.9, 0.12)));
  jaw.prims.push(S.ellipsoid(0.06, 0.01, 0.05).at(0.03, 0.925, 0.125).color(mouthC).pbr(0.3).blend(0.004));
  for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.32; jaw.hard.push(spike([0.03 + Math.sin(a) * 0.06, 0.918, 0.1 + Math.cos(a) * 0.065], [0, 1, 0.1], 0.014, 0.005, 0xd0c8a0, [0, 0, 1], 0.1).lod(1)); }
  head.prims.push(S.ellipsoid(0.07, 0.012, 0.05).at(0.03, 0.928, 0.13).color(mouthC).cut(0.005));
  // arms: the left (higher, crooked) writes with a quill on the tray; the right holds the whip
  const LA = [[0.16, 0.86, 0.0], [0.22, 0.7, 0.1], [0.1, 0.73, 0.23]], RA = [[-0.12, 0.8, 0.0], [-0.18, 0.6, 0.04], [-0.18, 0.44, 0.13]];
  for (const [nm, [Sp, El, Wr]] of [['L', LA], ['R', RA]]) {
    const { up, fo } = addArm(N, nm, 'torso', Sp, El, Wr, [0.042, 0.033, 0.026], sk, { detail: 0.74, minRes: 26 });
    if (nm === 'L') {
      const g = add3(Wr, [-0.02, -0.02, 0.03]);
      hand(fo, Wr, g, 0.027, sk, { axis: [0, 0.3, 1], nail: 0x2a2014 });
      fo.hard.push(...orientAll(feather(0.2, 0xc8c0a8), add3(g, [0, -0.035, 0.0]), [0.25, 1, -0.45]));
      const b = onEll(lerp3(Sp, El, 0.5), [0.045, 0.05, 0.045], 1.4, 0.2); boil(up, b.p, b.n, 0.01, C);
    } else {
      const g = add3(Wr, [0, -0.04, 0.03]);
      hand(fo, Wr, g, 0.028, sk, { axis: [1, 0, 0], nail: 0x2a2014 });
      mouth(fo, lerp3(El, Wr, 0.5), norm3([-0.8, 0, 0.6]), 0.018, 0.005, 90, 3);
      // the whip: a bone-and-leather handle, a plaited lash coiling to the ground
      const d = norm3([0, -0.25, 1]), H0 = add3(g, mul3(d, 0.16));
      const wn = N('weapon', `fore${nm}`, g, { rig: 'weapon', detail: 1.2 });
      wn.hard.push(orient(H.cyl(0.014, 0.012, 0.2, 8).at(0, 0.06, 0), g, d).color(0xd0c4a0).pbr(0.6));
      wn.hard.push(orient(H.sphere(0.018, 8).at(0, -0.05, 0), g, d).color(metal).pbr(0.5, 0.6));
      for (const y of [0.0, 0.06, 0.12]) wn.hard.push(orient(H.torus(0.014, 0.004, 9, 4).rot(90, 0, 0).at(0, y, 0), g, d).color(LEATHER).pbr(0.8).lod(1));
      const pts = [H0, add3(H0, [-0.01, -0.06, 0.12]), add3(H0, [-0.03, -0.2, 0.17]), add3(H0, [-0.02, -0.33, 0.12]), [H0[0] + 0.03, 0.02, H0[2] + 0.18], [H0[0] + 0.12, 0.01, H0[2] + 0.26]];
      let parent = 'weapon';
      for (let i = 0; i < 5; i++) {
        const ln = N(`lash${i}`, parent, pts[i], { rig: 'whip', detail: 1 });
        const r0 = 0.009 - i * 0.0013, r1 = 0.009 - (i + 1) * 0.0013;
        ln.hard.push(H.tube([pts[i], lerp3(pts[i], pts[i + 1], 0.5), pts[i + 1]], [r0, (r0 + r1) / 2, r1], 8, 5).color(i % 2 ? LEATHER : 0x4a3220).pbr(0.75));
        if (i === 4) ln.hard.push(H.tube([pts[5], add3(pts[5], [0.03, 0.005, 0.02])], 0.002, 3, 3).color(0xb8a888).pbr(0.6).lod(1));
        parent = `lash${i}`;
      }
    }
  }
  flyCloud(N, 'torso', [0.0, 0.7, 0.1], 0.26, 9, rnd, 0.008, 0.35);
  return { kind: 'plague.tallier', attack: 'swing', nodes: finish(N.nodes) };
}
const _t = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
/** a quill feather along +Y from its tip at the origin: shaft and a vane */
function feather(len, color) {
  const g = cached(`feather${len}`, () => {
    const o = [[0, 0.2 * len], [0.06 * len, 0.35 * len], [0.075 * len, 0.7 * len], [0.04 * len, len], [0, len * 1.02], [-0.03 * len, 0.9 * len], [-0.05 * len, 0.55 * len], [-0.01 * len, 0.25 * len]];
    return new THREE.ShapeGeometry(new THREE.Shape(o.map(([x, y]) => new THREE.Vector2(x, y))));
  });
  return [H.geo(g).color(color).pbr(0.8).shade((x, y) => (Math.abs(Math.sin(y * 260 / len * 0.2)) < 0.2 ? rgb(tone(color, 0, 0, -0.15)) : null)), H.cyl(0.002, 0.003, len, 5).at(0, len / 2, 0).color(0xe8e0d0).pbr(0.5), H.cyl(0.0015, 0.0025, 0.02, 4).at(0, 0.0, 0).color(0x1a1008).pbr(0.3).lod(0)];
}

function tallierAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk;
  useActions(inner, rig, ['tally', 'whip']);
  const A = rig.arms || [], F = rig.forearms || [], W = rig.whip || [], k = c.moving ? 1 : 0;
  const gait = walk2(rig, c, base, 6, 0.4, 0.7);
  const tk = actK(rig, 'tally'), wk = actK(rig, 'whip'), wa = a >= 0 ? a : wk;
  // counting: the left hand scribbles, the head nods over the ledger, every mouth mutters
  const scr = tk >= 0 ? 2.2 : 1, fast = t * 9 * scr + ph;
  R(A[0], Math.sin(fast * 0.5) * 0.04 * scr + Math.sin(gait) * 0.1 * k, Math.sin(fast) * 0.05 * scr, 0); R(F[0], Math.sin(fast * 1.3) * 0.06 * scr);
  R(rig.head, 0.18 + Math.sin(t * 2.2 + ph) * 0.05 + (tk >= 0 ? 0.08 : 0), Math.sin(t * 0.6 + ph) * 0.1, 0.12);
  R(rig.jaw, 0.04 + 0.12 * Math.max(0, Math.sin(t * 7 + ph)) * (tk >= 0 ? 1.6 : 1));
  R(one(rig.tongue), Math.sin(t * 5 + ph) * 0.25, Math.sin(t * 3.3 + ph) * 0.2, 0);
  let tx = 0.04 + k * 0.06, ty = Math.sin(gait) * 0.06 * k, tz = -0.05 + Math.sin(gait) * 0.07 * k;     // the crooked lean
  // the whip: wound back over the shoulder, then the crack runs down the lash as a travelling wave
  let a1 = [Math.sin(gait) * 0.25 * k, 0, 0], f1 = -0.15, lag = (i) => Math.sin(t * 1.8 + ph - i * 0.7) * 0.08 + Math.sin(gait - i) * 0.15 * k;
  if (wa >= 0) {
    const x = wa;
    a1 = [keys(x, [[0, 0], [0.3, -2.5], [0.5, -0.5], [0.62, -0.1], [1, 0]]), 0, keys(x, [[0, 0], [0.3, -0.4], [0.5, 0.15], [1, 0]])];
    f1 = keys(x, [[0, -0.15], [0.3, -1.3], [0.5, -0.1], [1, -0.15]]);
    tx += keys(x, [[0, 0], [0.3, -0.15], [0.52, 0.2], [1, 0]]); ty += keys(x, [[0, 0], [0.3, 0.3], [0.52, -0.25], [1, 0]]);
    lag = (i) => keys(clamp(x - i * 0.035), [[0, 0], [0.3, 0.9], [0.5, -0.9], [0.6, 0.5], [0.75, -0.2], [1, 0]]) * (0.8 + i * 0.15);
  }
  R(A[1], ...a1); R(F[1], f1);
  W.forEach((w, i) => R(w, lag(i), 0, wa >= 0 ? Math.sin(wa * 9 - i) * 0.1 : 0));
  R(rig.torso, tx, ty, tz);
  fliesAnim(rig, c, base, 1.2);
  if (dieHeavy(inner, c, s, 0.08)) return;
  inner.position.y = k * Math.abs(Math.sin(gait)) * 0.02 * s;
  inner.position.z = 0;
}

// =====================================================================================
//  LORD OF MOULD: a towering mortal champion in pitted green-bronze baroque plate grown into swollen flesh
// =====================================================================================
// rig: torso, head, legs[2], shins[2], arms[2], forearms[2], weapon, cape, flies
function mouldLord(def, o = {}) {
  const armor = col(o.armor, 0x6e6436), verd = col(o.trim, 0x58806a), cloak = col(o.cloth, 0x4a4a2c), skin = col(o.skin, 0x98a062), glowC = col(o.glow, 0xb8d040);
  const armorD = tone(armor, 0, -0.05, -0.14), armorL = tone(armor, 0.01, -0.06, 0.12), rust = 0x6a3a1c, moss = 0x4e5e22;
  const C = { boilR: 0x8a3a28, pus: 0xd8c048, raw: 0x8a3a30, pit: 0x2a100c, mite: 0x9ab25e };
  const rnd = rng(hashStr((def.id || 'mouldLord') + ':lord'));
  const br = (q) => q.color(armor).bump(0.0035, 34, 'rock').tint(0.22, 9).pbr(0.5, 0.6);
  const sk = (q) => q.color(skin).bump(0.003, 30, 'noise').tint(0.28, 10).pbr(0.45, 0);
  /** verdigris and rust blooms over a plate (an ellipsoid c, r) */
  const patina = (part, c, r, n, uR = Math.PI, vR = [-0.6, 0.8]) => {
    for (let i = 0; i < n; i++) {
      const sp = onEll(c, r, (rnd() * 2 - 1) * uR, lerp(vR[0], vR[1], rnd()));
      part.prims.push(S.sphere(0.02 + rnd() * 0.035).at(...sp.p).color(rnd() < 0.62 ? verd : rnd() < 0.5 ? rust : 0x4a4a2a).pbr(0.85, 0.15).tint(0.3, 50).paint(0.022, 0.0015));
    }
  };
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  // legs in plate: cuisses, knee cops with fans, greaves, broad sabatons; swollen flesh at the backs of the knees
  for (const sx of [1, -1]) {
    const X = sideX(sx);
    const lg = addLeg(N, sx > 0 ? 'L' : 'R', 'root', sx, [[0.1, 0.53, 0], [0.12, 0.3, 0.03], [0.12, 0.08, -0.02], [0.12, 0, 0.02]], [0.078, 0.06, 0.046], br,
      { detail: 0.56, minRes: 18, muscle: 1.15, foot: { kind: 'claw', len: 0.16, w: 0.055, toes: 2, clawLen: 0, spread: 0.3 } });
    const K = lg.K;
    lg.up.prims.push(br(S.ellipsoid(0.065, 0.055, 0.052).at(K[0], K[1] + 0.005, K[2] + 0.045).blend(0.004)));
    lg.up.prims.push(S.torus(0.052, 0.007).rot(80, 0, 0).at(K[0], K[1] + 0.005, K[2] + 0.06).color(armorL).pbr(0.35, 0.8).paint(0.004, 0.006));
    lg.up.hard.push(orient(H.extrude([[-0.05, 0], [0.05, 0], [0.04, 0.05], [0, 0.065], [-0.04, 0.05]], 0.008, 0.003), add3(K, X([0.06, 0.0, 0.02])), [0, 1, 0], X([1, 0, 0.4])).color(armorD).pbr(0.4, 0.75).lod(1));
    lg.up.prims.push(sk(S.ellipsoid(0.05, 0.04, 0.035).at(K[0], K[1] + 0.03, K[2] - 0.045).blend(0.01)));
    lg.lo.prims.push(S.capsule(lerp3(K, lg.A, 0.2), lerp3(K, lg.A, 0.85), 0.004, 0.004).at(0, 0, 0.055).color(armorL).paint(0.004, 0.005));
    patina(lg.up, lerp3(lg.J, K, 0.5), [0.08, 0.12, 0.08], 4);
    patina(lg.lo, lerp3(K, lg.A, 0.5), [0.065, 0.11, 0.065], 4);
  }
  const torso = N('torso', 'root', [0, 0.53, 0], { rig: 'torso', detail: 0.58 });
  {
    const p = torso.prims;
    p.push(br(S.ellipsoid(0.15, 0.08, 0.11).at(0, 0.57, 0)));
    p.push(sk(S.ellipsoid(0.17, 0.13, 0.15).at(0, 0.67, 0.04).blend(0.04)));
    p.push(br(S.ellipsoid(0.225, 0.15, 0.155).at(0, 0.86, 0.0).blend(0.03)));
    p.push(br(S.ellipsoid(0.2, 0.16, 0.12).at(0, 0.86, -0.05).blend(0.03)));
    p.push(br(S.ellipsoid(0.185, 0.1, 0.16).at(0, 0.69, 0.04).blend(0.012)));
    p.push(br(S.box(0.022, 0.22, 0.04, 0.011).rot(12, 0, 0).at(0, 0.86, 0.145).blend(0.012)));                      // the medial ridge
    for (const x of [-0.1, -0.055, 0.055, 0.1]) p.push(S.capsule([x * 0.8, 0.96, 0.13], [x, 0.77, 0.15], 0.007, 0.006).color(armorD).paint(0.004, -0.0045));   // fluting
    p.push(S.torus(0.105, 0.012).at(0, 0.96, 0.0).color(armorL).pbr(0.35, 0.8).paint(0.006, 0.01));                    // rolled neck edge
    // baroque scrollwork: raised curling ribs over the breast and round the armholes
    for (const sx of [1, -1]) {
      const X = sideX(sx);
      for (const [a, b, c2] of [[[0.04, 0.94, 0.14], [0.12, 0.9, 0.13], [0.14, 0.82, 0.13]], [[0.14, 0.82, 0.13], [0.1, 0.78, 0.15], [0.07, 0.8, 0.155]], [[0.17, 0.96, 0.06], [0.2, 0.86, 0.08], [0.17, 0.76, 0.1]]])
        p.push(S.capsule(X(a), X(b), 0.007, 0.007).color(armorL).pbr(0.35, 0.75).paint(0.004, 0.006), S.capsule(X(b), X(c2), 0.007, 0.005).color(armorL).pbr(0.35, 0.75).paint(0.004, 0.006));
      p.push(S.sphere(0.012).at(...X([0.07, 0.8, 0.155])).color(armorL).pbr(0.35, 0.75).paint(0.004, 0.008));
    }
    // the rupture: the plackart split open, a swollen boil-crusted gut forcing through the rent
    p.push(S.ellipsoid(0.105, 0.09, 0.08).at(0.03, 0.67, 0.18).color(rust).pbr(0.6, 0.4).paint(0.012, 0.004));
    p.push(S.ellipsoid(0.09, 0.075, 0.09).at(0.03, 0.67, 0.19).color(0x3a1810).cut(0.008));
    p.push(sk(S.ellipsoid(0.085, 0.068, 0.07).at(0.03, 0.665, 0.158).blend(0.008)));
    for (let i = 0; i < 5; i++) { const sp = onEll([0.03, 0.665, 0.158], [0.085, 0.068, 0.07], (rnd() * 2 - 1) * 0.9, rnd() * 1.2 - 0.6); if (i % 2) glowBoil(torso, sp.p, sp.n, 0.011, C, glowC); else boil(torso, sp.p, sp.n, 0.01 + rnd() * 0.01, C, i === 2 ? 0.06 : 0); }
    for (let i = 0; i < 9; i++) { const sp = onEll([0, 0.86, 0.0], [0.225, 0.15, 0.155], (rnd() * 2 - 1) * 3, rnd() * 1.3 - 0.5); p.push(S.sphere(0.008 + rnd() * 0.01).at(...sp.p).color(i % 3 ? rust : 0xb8b088).pbr(0.8, 0.2).blend(0.006)); }   // rust barnacles
    // faulds: three flared lames; a belt with an eye-sigil buckle
    for (let i = 0; i < 3; i++) p.push(br(S.cone(0.168 + i * 0.016, 0.15 + i * 0.016, 0.05, 0.012).at(0, 0.585 - i * 0.042, 0.02).blend(0.004)), S.torus(0.168 + i * 0.016, 0.005).at(0, 0.561 - i * 0.042, 0.02).color(armorL).paint(0.004, 0.005));
    p.push(S.torus(0.158, 0.014).at(0, 0.615, 0.02).color(0x3a2616).pbr(0.85).paint(0.005, 0.012));
    patina(torso, [0, 0.86, 0.0], [0.225, 0.15, 0.155], 12, 2.8);
    patina(torso, [0, 0.69, 0.04], [0.185, 0.1, 0.16], 5, 2.6, [-0.5, 0.3]);
    p.push(...S.mirrorX([S.ellipsoid(0.07, 0.035, 0.05).at(0.13, 0.95, -0.02).color(moss).bump(0.006, 60, 'fur').pbr(0.95).paint(0.02, 0.006)]));
  }
  {
    const h = torso.hard;
    // the sigil on the breast: a ring, a weeping eye, three drips
    h.push(H.torus(0.03, 0.006, 16, 6).at(0, 0.86, 0.168).color(armorL).pbr(0.3, 0.85));
    h.push(H.sphere(0.014, 10).scale(1.3, 0.8, 0.6).at(0, 0.86, 0.165).color(glowC).glow(0.5).pbr(0.2));
    for (const x of [-0.015, 0, 0.015]) h.push(...drip([x, 0.835, 0.168], 0.035, glowC, 0.0035, 0.4));
    h.push(H.box(0.05, 0.04, 0.018, 0.006).at(0, 0.615, 0.18).color(armorD).pbr(0.4, 0.8));
    // tassets over the thighs
    for (const sx of [1, -1]) for (let i = 0; i < 2; i++) h.push(orient(H.extrude([[-0.06, 0], [0.06, 0], [0.055, -0.075], [0, -0.09], [-0.055, -0.075]], 0.01, 0.004), [sx * 0.1, 0.5 - i * 0.05, 0.13 - i * 0.01], [0, 1, 0.25], [sx * 0.3, 0, 1]).color(i ? tone(armor, 0, 0, -0.05) : armor).pbr(0.55, 0.45)
      .shade((x, y, z) => (noise3(x * 50 + i, y * 50, z * 50) > 0.6 ? verd : Math.abs(y + 0.045) > 0.035 ? armorL : null)));
    // two rusted rot-chimneys on the back, leaking a little fume
    for (const sx of [1, -1]) {
      const b = [sx * 0.08, 0.9, -0.15], d = norm3([sx * 0.25, 1, -0.35]);
      h.push(orient(H.cyl(0.024, 0.028, 0.2, 10).at(0, 0.1, 0), b, d).color(rust).pbr(0.75, 0.5).shade((x, y) => (noise3(x * 60, y * 60, 1) > 0.6 ? verd : null)));
      h.push(orient(H.lathe([[0.024, 0], [0.036, 0.015], [0.034, 0.03], [0.02, 0.03]], 10).at(0, 0.2, 0), b, d).color(armorD).pbr(0.5, 0.7));
      h.push(orient(H.sphere(0.03, 7).scale(1, 0.6, 1).at(0, 0.24, 0), b, d).color(0x8a9a5a).glow(0.15).pbr(1).near());
    }
    // pouches, a bell and a hanging skull on the belt
    h.push(...bell([0.13, 0.56, 0.1], 0.02, 0x7a5a2a));
  }
  torso.prims.push(...skull([-0.13, 0.55, 0.1], 0.03, [-0.3, 0, 1]));
  // the cloak: mouldering, torn, hung from the shoulders
  const cape = N('cape', 'torso', [0, 0.95, -0.13], { rig: 'cape', detail: 1 });
  {
    const W = 0.46, Hh = 0.82;
    const sh = H.sheet(W, Hh, 12, 16, (u, v) => {
      const d = 1 - v, x = (u - 0.5) * W, hem = v < 0.06 ? -0.06 * noise3(u * 11, 1, 2) - 0.02 : 0;
      return [x * (-0.3 * v + 0.12 * d), hem, -0.05 - d * d * 0.1 + Math.sin(u * Math.PI * 6) * 0.02 * (0.2 + d) - Math.sin(u * Math.PI) * 0.06 * (0.4 + v)];
    }).at(0, 0.95 - Hh / 2 + 0.02, -0.12);
    const cA = rgb(cloak), cM = rgb(0x7a8a5e), cR = rgb(tone(cloak, 0.02, -0.1, -0.12));
    sh.color(cloak).pbr(0.95).shade((x, y, z) => { const n = noise3(x * 5 + 0.5, y * 4 + 0.5, 3.5), m = noise3(x * 9 + 0.3, y * 9 + 0.7, 7.5); return mixRgb(mixRgb(cA, cR, clamp(n * 1.2 - 0.1)), cM, clamp((m - 0.5) * 1.6) * 0.7 + clamp(-(y + 0.25) * 2) * 0.35); });
    cape.hard.push(sh);
    for (const sx of [1, -1]) cape.hard.push(H.sphere(0.025, 10).at(sx * 0.16, 0.95, -0.12).color(armorL).pbr(0.35, 0.8));
  }
  // the head: a great snouted helm with one dark slit, flesh bulging at the neck, branching antlers grown through the helm
  const head = N('head', 'torso', [0, 0.97, 0.0], { rig: 'head', detail: 0.84, minRes: 28 });
  {
    const p = head.prims;
    p.push(sk(S.torus(0.072, 0.03).at(0, 0.985, 0.01)));
    p.push(...S.mirrorX([sk(S.sphere(0.03).at(0.07, 1.0, 0.04).blend(0.01))]));
    p.push(br(S.ellipsoid(0.085, 0.098, 0.095).at(0, 1.07, 0.015).blend(0.01)));
    p.push(br(S.ellipsoid(0.07, 0.065, 0.06).at(0, 1.035, 0.085).blend(0.01)));
    p.push(br(S.box(0.016, 0.06, 0.17, 0.008).at(0, 1.155, 0.0).blend(0.012)));
    p.push(S.box(0.11, 0.013, 0.08).at(0, 1.08, 0.1).color(0x0a0806).cut(0.003));
    for (let i = 0; i < 6; i++) p.push(S.sphere(0.0065).at((i % 3 - 1) * 0.018, 1.03 - Math.floor(i / 3) * 0.018, 0.142).color(0x0a0806).cut(0.002));
    p.push(S.torus(0.087, 0.008).rot(-10, 0, 0).at(0, 1.0, 0.03).color(armorL).paint(0.004, 0.006));
    patina(head, [0, 1.07, 0.015], [0.085, 0.098, 0.095], 5, 3.1, [0.4, 0.95]);
    head.hard.push(slab(0.085, 0.005, 0.01).at(0, 1.08, 0.098).color(glowC).glow(1.3).pbr(0.3));
    head.hard.push(...drip([0.012, 0.98, 0.12], 0.05, C.pus, 0.005), ...drip([-0.03, 0.985, 0.1], 0.035, C.pus, 0.004));
    for (const sx of [1, -1]) {
      const X = sideX(sx), A0 = X([0.07, 1.11, 0.0]), A1 = X([0.16, 1.2, -0.02]), A2 = X([0.25, 1.32, 0.02]), A3 = X([0.29, 1.47, -0.03]);
      const cols = [0x4a3824, 0x8a7458, 0xc8b894];
      head.hard.push(...horn([A0, A1, A2, A3], 0.026, cols, { rings: 12, ripple: 0.08 }));
      head.hard.push(...horn([lerp3(A0, A1, 0.6), X([0.15, 1.24, 0.1]), X([0.17, 1.29, 0.15])], 0.014, cols, { rings: 6 }));
      head.hard.push(...horn([lerp3(A1, A2, 0.6), X([0.3, 1.33, 0.08]), X([0.36, 1.37, 0.1])], 0.013, cols, { rings: 6 }));
      head.hard.push(...horn([lerp3(A2, A3, 0.5), X([0.22, 1.45, 0.02]), X([0.21, 1.51, 0.03])], 0.011, cols, { rings: 5 }));
      head.hard.push(...horn([lerp3(A1, A2, 0.2), X([0.2, 1.21, -0.1]), X([0.24, 1.25, -0.14])], 0.011, cols, { rings: 5 }));
      // moss hanging from the antlers
      for (const [q, l] of [[lerp3(A1, A2, 0.5), 0.12], [lerp3(A2, A3, 0.2), 0.09]]) head.hard.push(H.tube([q, add3(q, X([0.01, -l * 0.5, 0.01])), add3(q, X([-0.005, -l, 0.0]))], [0.008, 0.006, 0.003], 8, 5).color(moss).pbr(0.95).lod(1));
    }
  }
  scaleAbout(head, head.o, 1.18);
  // arms: plate with layered pauldrons; the right fist holds the weapon, the left is a swollen bare-fleshed limb in a gauntlet
  let wn = null;
  for (const sx of [1, -1]) {
    const nm = sx > 0 ? 'L' : 'R', X = sideX(sx);
    const Sp = X([0.23, 0.9, 0.0]), El = X([0.28, 0.69, 0.05]), Wr = X([0.27, 0.5, 0.14]);
    const fleshy = sx > 0;
    const { up, fo } = addArm(N, nm, 'torso', Sp, El, Wr, [0.066, 0.053, 0.043], fleshy ? sk : br, { detail: 0.6, minRes: 22 });
    if (fleshy) { for (let i = 0; i < 4; i++) { const sp = onEll(lerp3(Sp, El, 0.35 + i * 0.15), [0.066, 0.07, 0.066], 0.5 + i * 0.8, 0.1); if (i === 1) glowBoil(up, sp.p, sp.n, 0.011, C, glowC); else boil(up, sp.p, sp.n, 0.01 + rnd() * 0.008, C, i === 2 ? 0.04 : 0); }
      up.prims.push(...mite(add3(Sp, X([0.06, 0.13, 0.02])), 0.035, C, [0.4, 0, 1]));   // a mite riding the pauldron
      up.prims.push(br(S.torus(0.058, 0.014).rot(0, 0, 70).at(...lerp3(Sp, El, 0.8)).blend(0.004)));
    }
    up.prims.push(br(S.ellipsoid(0.11, 0.08, 0.105).rot(0, 0, sx * -22).at(...add3(Sp, X([0.015, 0.04, 0]))).blend(0.004)));
    up.prims.push(br(S.ellipsoid(0.095, 0.05, 0.095).rot(0, 0, sx * -38).at(...add3(Sp, X([0.05, -0.02, 0]))).blend(0.004)));
    up.prims.push(br(S.ellipsoid(0.08, 0.04, 0.085).rot(0, 0, sx * -50).at(...add3(Sp, X([0.075, -0.065, 0]))).blend(0.004)));
    up.prims.push(S.ellipsoid(0.113, 0.083, 0.108).rot(0, 0, sx * -22).at(...add3(Sp, X([0.015, 0.038, 0]))).color(armorL).paint(0.004, 0.005));
    patina(up, add3(Sp, X([0.015, 0.04, 0])), [0.11, 0.08, 0.105], 5, 2.5, [-0.1, 0.9]);
    up.prims.push(S.ellipsoid(0.07, 0.03, 0.06).at(...add3(Sp, X([0.03, 0.12, -0.01]))).color(moss).bump(0.006, 60, 'fur').pbr(0.95).paint(0.02, 0.006));
    up.hard.push(spike(add3(Sp, X([0.05, 0.1, -0.03])), X([0.4, 1, -0.3]), 0.08, 0.02, armorD, [0, 0, 1], 0.3).lod(1));
    fo.prims.push(br(S.capsule(lerp3(El, Wr, 0.2), lerp3(El, Wr, 0.9), 0.052, 0.046).blend(0.004)));
    fo.prims.push(S.torus(0.046, 0.006).at(...lerp3(El, Wr, 0.88)).color(armorL).paint(0.004, 0.005));
    fo.prims.push(br(S.ellipsoid(0.05, 0.04, 0.05).at(El[0], El[1], El[2] - 0.035).blend(0.004)));
    const g = add3(Wr, [0, -0.055, 0.05]);
    hand(fo, Wr, g, 0.044, br, { axis: [1, 0, 0] });
    if (sx < 0) {
      wn = N('weapon', `fore${nm}`, g, { rig: 'weapon', detail: 1 });
      wn.hard = (o.weapon === 'hammer' ? rotHammer(armor, verd) : rotAxe(armor, verd, C.pus)).map((q) => orient(q, g, [0, 1, 0.35]));
    }
  }
  flyCloud(N, 'torso', [0, 0.95, 0.0], 0.35, 10, rnd, 0.009, 0.4);
  return { kind: 'plague.lord', attack: 'slam', hold: 'two', nodes: finish(N.nodes) };
}

/** a pus-dripping greataxe: grip at the origin, haft along +Y, the crescent edge forward (+Z) */
function rotAxe(bronze, verd, pus) {
  const out = [], iron = 0x5a544a, rust = 0x7a4020;
  out.push(H.cyl(0.018, 0.02, 1.02, 9).at(0, 0.16, 0).color(0x3a2a1a).pbr(0.85));
  for (const y of [-0.3, 0.3, 0.42]) out.push(H.cyl(0.024, 0.024, 0.03, 9).at(0, y, 0).color(bronze).pbr(0.4, 0.75).lod(1));
  out.push(H.cone(0.02, 0.07, 8).rot(180, 0, 0).at(0, -0.38, 0).color(bronze).pbr(0.4, 0.75));
  const blade = [[0.02, 0.42], [0.1, 0.4], [0.2, 0.37], [0.27, 0.43], [0.31, 0.52], [0.3, 0.62], [0.25, 0.72], [0.15, 0.76], [0.06, 0.72], [0.02, 0.66], [0.08, 0.6], [0.1, 0.54], [0.07, 0.47]].map(([x, y]) => [x * 0.78, 0.56 + (y - 0.56) * 0.8]);
  out.push(H.extrude(blade, 0.016, 0.004).rot(0, -90, 0).color(iron).pbr(0.55, 0.65).shade((x, y, z) => {
    const n = noise3(x * 30, y * 30, z * 30), m = noise3(x * 8 + 2, y * 8, 4), e = Math.hypot(x - 0.09, (y - 0.56) * 1.1);
    return e > 0.135 ? (n > 0.62 ? rust : 0x8a8478) : m > 0.6 ? verd : n > 0.5 ? rust : m < 0.32 ? 0x5a6230 : iron;
  }));
  out.push(H.box(0.04, 0.16, 0.05, 0.01).at(0, 0.54, 0.0).color(bronze).pbr(0.4, 0.75));            // socket
  out.push(spike([0, 0.54, -0.02], [0, 0.15, -1], 0.13, 0.025, bronze, [0, 1, 0], 0.4));             // back spike
  out.push(spike([0, 0.62, 0], [0, 1, 0], 0.09, 0.018, iron, [0, 0, 1], 0));                           // top spike
  for (const [z, y] of [[0.22, 0.48], [0.24, 0.56], [0.21, 0.65], [0.16, 0.41]]) out.push(...drip([0, y, z], 0.06 + (y % 0.1) * 0.4, pus, 0.0055));
  return out;
}
/** a rusted warhammer: grip at the origin, haft along +Y, the head's striking face forward (+Z) */
function rotHammer(bronze, verd) {
  const out = [], iron = 0x5a544a, rust = 0x7a4020;
  out.push(H.cyl(0.02, 0.022, 0.98, 9).at(0, 0.15, 0).color(0x3a2a1a).pbr(0.85));
  for (const y of [-0.3, 0.3]) out.push(H.cyl(0.026, 0.026, 0.03, 9).at(0, y, 0).color(bronze).pbr(0.4, 0.75).lod(1));
  out.push(H.box(0.12, 0.13, 0.22, 0.02).at(0, 0.56, 0.02).color(iron).pbr(0.6, 0.6).shade((x, y, z) => { const n = noise3(x * 30, y * 30, z * 30); return n > 0.6 ? rust : n < 0.3 ? verd : null; }));
  out.push(H.cyl(0.07, 0.075, 0.04, 12).rot(90, 0, 0).at(0, 0.56, 0.14).color(rust).pbr(0.6, 0.55));
  out.push(spike([0, 0.56, -0.09], [0, 0.1, -1], 0.12, 0.03, bronze, [0, 1, 0], 0.5));
  out.push(spike([0, 0.63, 0.02], [0, 1, 0], 0.07, 0.02, bronze, [0, 0, 1], 0));
  return out;
}

function lordAnim(rig, inner, c, base) {
  const { R, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk;
  useActions(inner, rig, ['roar']);
  const k = c.moving ? 1 : 0, gait = walk2(rig, c, base, 6.8, 0.5, 0.9);
  base.upperBody(rig, c, 'slam');
  const rk = actK(rig, 'roar');
  if (rk >= 0) {
    const b = bellK(rk), A = rig.arms || [];
    R(A[0], -0.4 * b, 0, 0.9 * b); R(A[1], -0.4 * b, 0, -0.9 * b);
    if (rig.torso) rig.torso.rotation.x -= 0.18 * b;
    if (rig.head) rig.head.rotation.x -= 0.45 * b;
  }
  if (rig.torso) rig.torso.rotation.z += Math.sin(gait) * 0.04 * k;
  const cp = one(rig.cape);
  if (cp) R(cp, 0.05 + k * 0.28 + Math.sin(t * 1.7 + ph) * 0.04 + Math.sin(gait * 2) * 0.05 * k + (a >= 0 ? bellK(a) * 0.3 : 0), 0, Math.sin(t * 1.2 + ph) * 0.04);
  fliesAnim(rig, c, base, 0.9);
  if (base.die(inner, c)) { inner.position.y += Math.min(1, c.dead * 2) * 0.1 * s; return; }
  inner.position.y = k * Math.abs(Math.sin(gait)) * 0.025 * s;
  inner.position.z = (a >= 0 ? keys(a, [[0, 0], [0.4, -0.06], [0.58, 0.12], [1, 0]]) : 0) * s;
}

// =====================================================================================
//  MIRE-SORCERER: a bloated hooded sage on a rotting throne, riding a giant rot-snail with a dead tree in its shell
// =====================================================================================
/** a glass flask hanging on a cord from `hook`: round, tall or square-shouldered, its liquid faintly alight */
function flask(out, hook, len, r, liquid, kind = 0, lod = 1) {
  const neck = add3(hook, [0, -len, 0]);
  out.push(H.tube([hook, add3(hook, [0.004, -len * 0.5, 0.003]), neck], 0.0035, 4, 4).color(0x4a3a24).pbr(0.9).lod(lod));
  const prof = [[[0.001, 0], [r * 0.7, r * 0.15], [r, r * 0.8], [r * 0.85, r * 1.5], [r * 0.32, r * 1.95], [r * 0.3, r * 2.5], [0.001, r * 2.5]],
    [[0.001, 0], [r * 0.8, r * 0.05], [r * 0.82, r * 2.0], [r * 0.6, r * 2.4], [r * 0.3, r * 2.6], [r * 0.3, r * 3.0], [0.001, r * 3.0]],
    [[0.001, 0], [r * 1.0, r * 0.05], [r * 0.95, r * 1.2], [r * 0.4, r * 1.7], [r * 0.32, r * 2.2], [0.001, r * 2.2]]][kind % 3];
  const hgt = prof[prof.length - 1][1];
  out.push(H.lathe(prof, 7).at(neck[0], neck[1] - hgt, neck[2]).color(liquid).glow(0.35).pbr(0.08, 0.1)
    .shade((x, y) => (y > hgt * 0.62 ? rgb(mix(liquid, 0xd8e0c8, 0.6)) : null)));
  out.push(H.cyl(r * 0.36, r * 0.3, r * 0.4, 6).at(neck[0], neck[1] - r * 0.1, neck[2]).color(0x7a5a3a).pbr(0.9).lod(lod));   // cork
}

// rig: body (the snail's foot, shell, tree and throne), tail[1] (the rear of the foot), mhead, mjaw, stalks[2] (eye-stalks),
//      torso, head, arms[2], forearms[2] (the seated sage), weapon (the staff), spores, flies
function mireSorcerer(def, o = {}) {
  const robe = col(o.cloth, 0x5a3a3a), wood = col(o.wood, 0x4a3a24), skin = col(o.skin, 0xb8b088), glowC = col(o.glow, 0xc0d850);
  const flesh = col(o.snail, 0x9aa868), shellC = col(o.shell, 0x34505a), throneC = col(o.throne, 0x5a4630);
  const robeD = tone(robe, 0.01, -0.05, -0.1), robeL = tone(robe, 0, -0.06, 0.08), mould = 0x9aa87a, lichen = 0xb0a84a, bone = 0xd0c4a0;
  const fleshD = tone(flesh, 0.02, -0.06, -0.14), fleshL = tone(flesh, -0.02, 0.0, 0.1), sole = 0xb88a4a, shellL = tone(shellC, -0.03, -0.1, 0.22), bark = 0x2e2620;
  const C = { boilR: 0x8a3a48, pus: 0xd0c048, raw: 0x8a3a40, pit: 0x2a1014 };
  const rnd = rng(hashStr((def.id || 'sorcerer') + ':sorcerer'));
  const sn = (q) => q.color(flesh).bump(0.006, 16, 'noise').tint(0.3, 7).pbr(0.35, 0);
  const rb = (q) => q.color(robe).bump(0.004, 24, 'noise').tint(0.28, 8).pbr(0.95);
  const sk = (q) => q.color(skin).bump(0.002, 30, 'noise').tint(0.25, 10).pbr(0.55);
  const N = rigOf();
  N('root', null, [0, 0, 0]);
  // ---- the snail: a long slimy foot with a frilled skirt, wrinkled across the back, pocked with boils
  const body = N('body', 'root', [0, 0.3, 0.1], { rig: 'body', detail: 0.28 });
  const FC = [0, 0.2, 0.1], FR = [0.38, 0.24, 0.62];
  {
    const p = body.prims;
    p.push(sn(S.ellipsoid(...FR).at(...FC)));
    p.push(sn(S.ellipsoid(0.3, 0.16, 0.42).at(0, 0.32, 0.25).blend(0.08)));                          // the back, under the throne
    p.push(sn(S.ellipsoid(0.25, 0.22, 0.3).at(0, 0.3, 0.78).blend(0.1)));                            // the neck
    p.push(S.ellipsoid(0.4, 0.07, 0.66).at(0, 0.035, 0.1).color(sole).pbr(0.4).paint(0.05));        // the sole and its rim
    for (let i = 0; i < 12; i++) {                                                                     // the frilled skirt
      const z = -0.48 + i * 0.1, w = 0.36 * Math.sqrt(Math.max(0.1, 1 - ((z - 0.1) / 0.68) ** 2)) + 0.04;
      for (const sx of [1, -1]) p.push(S.ellipsoid(0.06, 0.045, 0.065).at(sx * w, 0.06 + (i % 2) * 0.01, z).color(i % 2 ? sole : tone(sole, 0, 0, -0.08)).pbr(0.4).blend(0.03));
    }
    for (let i = 0; i < 7; i++) {                                                                      // wrinkles across the back
      const z = 0.62 - i * 0.12, rx = 0.38 * Math.sqrt(Math.max(0, 1 - ((z - 0.1) / 0.62) ** 2)), pts = [];
      for (let j = 0; j <= 4; j++) { const th = (j / 4 - 0.5) * 2.4; pts.push([Math.sin(th) * rx * 0.98, 0.2 + Math.cos(th) * 0.22 * (z > 0.35 ? 1.25 : 1), z]); }
      p.push(...S.limb(pts, pts.map(() => 0.022)).map((q) => q.color(fleshL).pbr(0.35).blend(0.03)));
    }
    for (let i = 0; i < 14; i++) {
      const sx = i % 2 ? 1 : -1, z = -0.4 + rnd() * 1.05, th = sx * (0.9 + rnd() * 0.6), rx = 0.38 * Math.sqrt(Math.max(0, 1 - ((z - 0.1) / 0.62) ** 2));
      const q = [Math.sin(th) * rx, 0.2 + Math.cos(th) * 0.22, z], n = norm3([Math.sin(th), Math.cos(th), 0]);
      if (i % 3 === 0) sore(body, q, 0.022, C); else boil(body, q, n, 0.016 + rnd() * 0.014, C, i % 4 === 1 ? 0.04 : 0);
    }
  }
  // the shell: a great whorl of slate-teal horn, a pale spiral ridge winding in on both faces, wet with slime
  const SH = [0, 0.86, -0.32], SR = [0.34, 0.58, 0.56];
  {
    const p = body.prims;
    p.push(S.ellipsoid(...SR).at(...SH).color(shellC).bump(0.006, 10, 'ridges').tint(0.25, 5).pbr(0.3, 0.1).blend(0.03));
    p.push(S.ellipsoid(0.3, 0.2, 0.3).at(0, 0.42, -0.24).color(shellC).pbr(0.35).blend(0.06));     // the aperture's rim, sunk in the foot
    for (const sx of [1, -1]) {
      const c0 = [0, SH[1] + 0.06, SH[2] - 0.04], pts = [], radii = [];
      for (let th = 0.3; th < 13.5; th += 0.4) {
        const r = 0.53 * Math.exp(-th * 0.15), dy = Math.cos(th) * r, dz = Math.sin(th) * r * 0.97;
        const yy = (c0[1] + dy - SH[1]) / SR[1], zz = (c0[2] + dz - SH[2]) / SR[2], x = SR[0] * Math.sqrt(Math.max(0.02, 1 - yy * yy - zz * zz));
        pts.push([sx * (x - 0.008), c0[1] + dy, c0[2] + dz]); radii.push(0.026 * Math.exp(-th * 0.09));
      }
      body.hard.push(H.tube(pts, radii, 60, 6).color(shellL).pbr(0.3, 0.1).shade((x, y, z) => (noise3(x * 40, y * 40, z * 40) > 0.6 ? rgb(tone(shellL, 0.02, 0.05, 0.08)) : null)));
      p.push(...S.limb(pts.filter((q, i) => i % 3 === 0), radii.filter((q, i) => i % 3 === 0).map((r) => r * 1.6)).map((q) => q.color(tone(shellC, 0, 0, -0.08)).paint(0.03)));
      p.push(S.sphere(0.06).at(sx * (SR[0] - 0.02), c0[1], c0[2]).color(tone(shellC, 0, 0, -0.1)).paint(0.04, -0.01));   // the umbilicus
    }
    // slime and moss in the seams; a couple of barnacle-like boils on the shell
    p.push(S.ellipsoid(0.3, 0.12, 0.3).at(0, 1.4, -0.38).color(0x4e5e22).bump(0.01, 40, 'fur').pbr(0.95).paint(0.04, 0.01));
    for (let i = 0; i < 5; i++) { const s = onEll(SH, SR, (rnd() * 2 - 1) * 2.8, rnd() * 0.8 - 0.2); boil(body, s.p, s.n, 0.016 + rnd() * 0.012, C); }
  }
  // the dead tree rooted in the shell: a gnarled black trunk, crooked branches ending in curls, moss dripping from them
  {
    const h = body.hard, T0 = [0.02, 1.38, -0.42];
    const trunk = [T0, [0.06, 1.62, -0.48], [-0.02, 1.88, -0.5], [0.05, 2.12, -0.58], [0.0, 2.3, -0.62]];
    const shTree = (x, y, z) => (noise3(x * 30, y * 70, z * 30) > 0.58 ? rgb(0x1a1612) : noise3(x * 9, y * 9, z * 9) > 0.7 ? rgb(0x3a4a2a) : null);
    h.push(H.tube(trunk, [0.075, 0.06, 0.05, 0.036, 0.018], 16, 7).color(bark).pbr(0.9).shade(shTree));
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.5; h.push(H.tube([add3(T0, [0, 0.1, 0]), add3(T0, [Math.cos(a) * 0.08, 0.02, Math.sin(a) * 0.08]), add3(T0, [Math.cos(a) * 0.16, -0.05, Math.sin(a) * 0.14])], [0.04, 0.025, 0.008], 8, 5).color(bark).pbr(0.9).lod(1)); }   // roots over the shell
    const branch = (b, d, L, r, curl) => {
      const side = norm3([d[2] || 0.3, 0.2, -d[0]]), pts = [b];
      for (let j = 1; j <= 4; j++) { const f = j / 4; pts.push(add3(add3(b, mul3(d, L * f)), add3(mul3(side, Math.sin(f * 4) * 0.05), [0, -f * f * 0.05, 0]))); }
      const e = pts[4], dd = norm3(sub3(pts[4], pts[3]));
      for (let j = 1; j <= 3; j++) { const a = j * 1.4 * curl; pts.push(add3(e, add3(mul3(dd, Math.sin(a) * 0.05), [0, (1 - Math.cos(a)) * 0.05, 0]))); }
      h.push(H.tube(pts, [r, r * 0.8, r * 0.65, r * 0.5, r * 0.38, r * 0.28, r * 0.2, r * 0.12], 16, 5).color(bark).pbr(0.9).shade(shTree));
      return pts;
    };
    const bA = branch(trunk[1], norm3([0.8, 0.5, 0.1]), 0.42, 0.03, 1), bB = branch(trunk[2], norm3([-0.9, 0.45, 0.15]), 0.46, 0.03, -1);
    branch(trunk[3], norm3([0.5, 0.7, -0.4]), 0.36, 0.024, 1); branch(trunk[3], norm3([-0.4, 0.8, 0.3]), 0.3, 0.02, -1); branch(trunk[4], norm3([0.1, 1, -0.3]), 0.22, 0.016, 1);
    branch(lerp3(trunk[0], trunk[1], 0.6), norm3([-0.6, 0.3, -0.8]), 0.3, 0.022, 1);
    for (const [q, l] of [[bA[2], 0.14], [bA[3], 0.1], [bB[2], 0.16], [bB[3], 0.09], [trunk[2], 0.12]]) h.push(H.tube([q, add3(q, [0.01, -l * 0.5, 0.01]), add3(q, [-0.005, -l, 0.0])], [0.012, 0.009, 0.003], 6, 5).color(0x6a7a3a).pbr(0.6).lod(1));
    flask(h, add3(bA[3], [0, -0.01, 0]), 0.08, 0.022, 0x8ac040, 0, 1);
    h.push(...bell(add3(bB[3], [0, -0.02, 0]), 0.028, 0x7a5a2a));
  }
  // the rotting throne on the snail's back, its high back against the shell, flasks hung all about it
  const TZ = 0.2, TY = 0.62;
  {
    const h = body.hard, plank = (w, hh, d) => slab(w, hh, d).color(throneC).pbr(0.9)
      .shade((x, y, z) => { const n = noise3(x * 60, y * 6, z * 60); return n > 0.68 ? rgb(0x2a2016) : n < 0.25 ? rgb(tone(throneC, 0.05, 0.05, -0.08)) : null; });
    h.push(plank(0.62, 0.05, 0.6).rot(-4, 0, 0).at(0, TY - 0.06, TZ));                                    // the deck
    for (const sx of [1, -1]) h.push(plank(0.06, 0.08, 0.6).rot(-4, 0, 0).at(sx * 0.3, TY - 0.1, TZ));  // its side rails
    h.push(plank(0.5, 0.06, 0.42).at(0, TY, TZ - 0.02));                                                  // the seat
    h.push(H.box(0.46, 0.03, 0.38, 0.01).at(0, TY + 0.04, TZ - 0.02).color(0x6a2a2a).pbr(0.95).lod(1));  // a rotten cushion
    for (const sx of [1, -1]) {
      h.push(plank(0.07, 0.95, 0.07).rot(-8, 0, sx * 3).at(sx * 0.24, TY + 0.45, TZ - 0.25));           // back posts
      h.push(spike([sx * 0.255, TY + 0.93, TZ - 0.32], [sx * 0.15, 1, -0.2], 0.12, 0.03, bone, [0, 0, 1], 0.3));   // horn finials
      h.push(plank(0.06, 0.05, 0.38).at(sx * 0.25, TY + 0.25, TZ));                                       // armrests
      h.push(plank(0.05, 0.25, 0.05).at(sx * 0.25, TY + 0.12, TZ + 0.16));                               // arm supports
    }
    for (let i = 0; i < 4; i++) h.push(plank(0.1, 0.62, 0.025).rot(-8, 0, (i - 1.5) * 2.5).at(-0.15 + i * 0.1, TY + 0.38 + (i % 2) * 0.03, TZ - 0.27));   // back slats
    h.push(plank(0.56, 0.07, 0.05).rot(-8, 0, 0).at(0, TY + 0.8, TZ - 0.3));                              // top rail
    // rotten cloth hanging from the deck down the snail's flanks
    for (const sx of [1, -1]) h.push(H.sheet(0.5, 0.26, 6, 4, (u, v) => [0, 0, (1 - v) * 0.05 + Math.sin(u * 13) * 0.012 * (1 - v)]).rot(0, sx * 90, 0).rot(0, 0, sx * -12).at(sx * 0.33, TY - 0.2, TZ)
      .color(0x6a4a2e).pbr(0.95).shade((x, y) => (y < -0.08 && Math.sin(x * 60) > 0.3 ? rgb(0x4a321e) : null)));
    // flasks: from the top rail, the posts and the armrests
    [[[-0.2, TY + 0.77, TZ - 0.27], 0.1, 0x8ac040, 0], [[0.12, TY + 0.77, TZ - 0.27], 0.14, 0x9a50b0, 1], [[0.27, TY + 0.6, TZ - 0.27], 0.12, 0xd8a030, 2],
      [[-0.28, TY + 0.22, TZ + 0.18], 0.1, 0x5ac0a0, 0], [[0.28, TY + 0.22, TZ + 0.18], 0.12, 0x9a50b0, 2], [[-0.33, TY - 0.08, TZ - 0.1], 0.08, 0xd8a030, 1]]
      .forEach(([q, l, c, k]) => flask(h, q, l, 0.026, c, k, 1));
    h.push(...bell([0.33, TY - 0.08, TZ + 0.2], 0.024, 0x7a5a2a));
  }
  // skulls on the armrest ends
  for (const sx of [1, -1]) body.prims.push(...skull([sx * 0.25, TY + 0.3, TZ + 0.21], 0.032, [0, -0.1, 1], [0, 1, 0], bone));
  // ---- the rear of the foot, tapering from under the shell
  const tail = N('tail0', 'body', [0, 0.18, -0.42], { rig: 'tail', detail: 0.28 });
  tail.prims.push(sn(S.ellipsoid(0.3, 0.17, 0.42).at(0, 0.16, -0.62)));
  tail.prims.push(sn(S.capsule([0, 0.13, -0.8], [0, 0.07, -1.12], 0.15, 0.04).blend(0.06)));
  tail.prims.push(S.ellipsoid(0.32, 0.05, 0.6).at(0, 0.03, -0.7).color(sole).pbr(0.4).paint(0.04));
  for (let i = 0; i < 3; i++) { const z = -0.6 - i * 0.14; tail.prims.push(S.capsule([-0.2 + i * 0.05, 0.25 - i * 0.04, z], [0.2 - i * 0.05, 0.25 - i * 0.04, z], 0.02).color(fleshL).blend(0.03)); }
  boil(tail, [0.2, 0.2, -0.72], norm3([1, 0.6, 0]), 0.018, C, 0.03);
  // ---- the head: a blunt slug head, a round maw ringed with teeth, two lolling feelers and two long eye-stalks
  const head = N('mhead', 'body', [0, 0.34, 0.86], { rig: 'mhead', detail: 0.44 });
  const MW = [0, 0.33, 1.2];
  {
    const p = head.prims;
    p.push(sn(S.ellipsoid(0.25, 0.2, 0.22).at(0, 0.38, 1.04)));
    p.push(sn(S.ellipsoid(0.21, 0.13, 0.12).at(0, 0.36, 1.16).blend(0.05)));
    for (let i = 0; i < 3; i++) p.push(S.capsule([-0.18, 0.5 - i * 0.03, 0.98 + i * 0.06], [0.18, 0.5 - i * 0.03, 0.98 + i * 0.06], 0.016).color(fleshL).blend(0.03));
    p.push(S.torus(0.11, 0.035).rot(90, 0, 0).scale(1).at(...MW).color(0x9a4a5a).pbr(0.3).blend(0.03));   // the lip ring
    p.push(S.ellipsoid(0.1, 0.075, 0.12).at(...add3(MW, [0, 0, 0.03])).color(0x2a0a14).cut(0.02));
    for (const sx of [1, -1]) { const b = onEll([0, 0.38, 1.04], [0.25, 0.2, 0.22], sx * 1.2, 0.1); boil(head, b.p, b.n, 0.02, C); }
  }
  for (let i = 0; i < 12; i++) {                                                                              // the teeth, leaning in
    const a = (i / 12) * Math.PI * 2, q = add3(MW, [Math.cos(a) * 0.105, Math.sin(a) * 0.075, 0.03]);
    head.hard.push(spike(q, norm3([-Math.cos(a), -Math.sin(a), 0.6]), 0.04 + (i % 2) * 0.015, 0.012, 0xd8c890, [0, 0, 1], 0.25).lod(1));
  }
  head.hard.push(...drip(add3(MW, [0.03, -0.09, 0.04]), 0.09, 0xb0b060, 0.008), ...drip(add3(MW, [-0.05, -0.08, 0.03]), 0.06, 0xb0b060, 0.007));
  for (const sx of [1, -1]) {
    head.hard.push(H.tube([[sx * 0.15, 0.32, 1.14], [sx * 0.24, 0.25, 1.26], [sx * 0.27, 0.15, 1.3], [sx * 0.25, 0.08, 1.36]], [0.035, 0.026, 0.016, 0.008], 12, 7).color(fleshD).pbr(0.35));   // feelers
    const st = N(`stalk${sx > 0 ? 'L' : 'R'}`, 'mhead', [sx * 0.09, 0.52, 1.0], { rig: 'stalks', detail: 1 });
    const top = [sx * 0.2, 1.0, 1.12];
    st.hard.push(H.tube([[sx * 0.09, 0.5, 1.0], [sx * 0.13, 0.7, 1.06], [sx * 0.17, 0.88, 1.1], top], [0.04, 0.03, 0.026, 0.024], 14, 7).color(flesh).pbr(0.35)
      .shade((x, y) => (Math.sin(y * 90) > 0.6 ? rgb(fleshL) : null)));
    st.hard.push(eyeAt(add3(top, [0, 0.03, 0.02]), [sx * 0.2, 0.15, 1], 0.045, { iris: 0xe8c030, rim: 0x8a5a10, white: 0xe0d8a0, veins: 0.8 }, 3));
  }
  const jaw = N('mjaw', 'mhead', [0, 0.3, 1.08], { rig: 'mjaw', detail: 0.42 });
  jaw.prims.push(sn(S.ellipsoid(0.18, 0.08, 0.13).at(0, 0.22, 1.12)));
  jaw.prims.push(S.ellipsoid(0.11, 0.03, 0.08).at(0, 0.26, 1.18).color(0x8a3a4a).pbr(0.3).paint(0.01, 0.006));
  jaw.hard.push(H.tube([[0, 0.27, 1.12], [0.02, 0.27, 1.22], [0.03, 0.22, 1.28], [0.02, 0.16, 1.27]], [0.04, 0.035, 0.026, 0.015], 10, 7).color(0x9a4a6a).pbr(0.2));   // tongue
  // ---- the sage: hips and legs on the seat, a bare bloated belly bursting from a mouldy hooded robe
  const rider = N('rider', 'body', [0, TY + 0.1, TZ], { detail: 0.4 });
  for (const sx of [1, -1]) {
    const Hp = [sx * 0.1, TY + 0.12, TZ - 0.02], K = [sx * 0.14, TY + 0.12, TZ + 0.3], A = [sx * 0.15, TY - 0.2, TZ + 0.36];
    rider.prims.push(rb(S.capsule(Hp, K, 0.085, 0.07)), rb(S.capsule(K, A, 0.065, 0.06).blend(0.03)));
    rider.prims.push(sk(S.ellipsoid(0.045, 0.035, 0.08).at(A[0], A[1] - 0.02, A[2] + 0.04).blend(0.02)));                // bare feet
    for (let i = 0; i < 3; i++) rider.hard.push(spike([A[0] + (i - 1) * 0.02, A[1] - 0.04, A[2] + 0.11], [0, -0.3, 1], 0.018, 0.006, 0x3a3020, [0, -1, 0], 0.4).lod(1));
  }
  rider.prims.push(rb(S.ellipsoid(0.24, 0.1, 0.22).at(0, TY + 0.12, TZ + 0.02).blend(0.05)));                         // the robe's lap
  rider.hard.push(H.sheet(0.34, 0.26, 5, 4, (u, v) => [0, 0, (1 - v) * 0.04 + Math.sin(u * 14) * 0.012 * (1 - v)]).rot(-12, 0, 0).at(0, TY - 0.03, TZ + 0.36).color(robeD).pbr(0.95)
    .shade((x, y) => (y < -0.06 && Math.sin(x * 70) > 0.2 ? rgb(tone(robe, 0, -0.1, -0.15)) : null)));
  const torso = N('torso', 'rider', [0, TY + 0.14, TZ], { rig: 'torso', detail: 0.48 });
  const BB = [0, TY + 0.3, TZ + 0.1];
  {
    const p = torso.prims;
    p.push(sk(S.ellipsoid(0.23, 0.22, 0.22).at(...BB)));                                                               // the belly
    p.push(sk(S.ellipsoid(0.2, 0.14, 0.15).at(0, TY + 0.5, TZ + 0.02).blend(0.07)));                                  // chest
    p.push(...S.mirrorX([sk(S.ellipsoid(0.08, 0.07, 0.06).at(0.09, TY + 0.47, TZ + 0.13).blend(0.04))]));              // sagging breasts
    p.push(rb(S.ellipsoid(0.24, 0.3, 0.16).at(0, TY + 0.4, TZ - 0.1).blend(0.06)));                                   // the robe's back
    p.push(rb(S.ellipsoid(0.28, 0.08, 0.2).rot(10, 0, 0).at(0, TY + 0.6, TZ - 0.02).blend(0.04)));                     // the mantle
    for (const sx of [1, -1]) p.push(rb(S.capsule([sx * 0.16, TY + 0.6, TZ + 0.05], [sx * 0.2, TY + 0.2, TZ + 0.17], 0.045, 0.06).blend(0.04)));   // the robe's open front
    p.push(S.sphere(0.02).at(0.02, TY + 0.3, TZ + 0.32).color(0x3a2a14).cut(0.008));                                    // navel
    p.push(S.torus(0.215, 0.012).rot(-10, 0, 0).at(0, TY + 0.2, TZ + 0.08).color(0x4a3a24).pbr(0.9).paint(0.006, 0.008));   // a cord belt sunk in fat
    for (let i = 0; i < 9; i++) {
      const s = onEll(BB, [0.23, 0.22, 0.22], (rnd() * 2 - 1) * 1.3, rnd() * 1.4 - 0.7);
      if (i % 3 === 0) sore(torso, s.p, 0.016, C); else boil(torso, s.p, s.n, 0.011 + rnd() * 0.01, C, i % 4 === 1 ? 0.03 : 0);
    }
    for (let i = 0; i < 10; i++) {
      const s = onEll([0, TY + 0.4, TZ - 0.1], [0.24, 0.3, 0.16], Math.PI + (rnd() * 2 - 1) * 1.6, rnd() * 1.2 - 0.4);
      p.push(S.sphere(0.025 + rnd() * 0.03).at(...s.p).color(i % 3 ? mould : lichen).bump(0.004, 90, 'fur').pbr(1).paint(0.012, 0.004));
    }
  }
  {
    const h = torso.hard;
    // bone fetishes on cords from the belt, a necklace of teeth and knuckle-bones
    for (const [a, l] of [[0.9, 0.1], [1.3, 0.07], [-0.9, 0.12], [-1.3, 0.08]]) {
      const top = [Math.sin(a) * 0.215, TY + 0.2, TZ + 0.08 + Math.cos(a) * 0.2], bot = add3(top, [0, -l, 0.01]);
      h.push(H.tube([top, lerp3(top, bot, 0.5), bot], 0.0025, 4, 4).color(0x5a4a30).pbr(0.9).lod(1));
      h.push(H.capsule(0.009, 0.04, 5).rot(0, 0, 90).at(...bot).color(bone).pbr(0.6));
    }
    for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.3, q = [Math.sin(a) * 0.13, TY + 0.62 - Math.cos(a * 0.8) * 0.03, TZ + 0.06 + Math.cos(a) * 0.1]; h.push((i % 2 ? H.sphere(0.011, 6) : H.cone(0.008, 0.03, 6).rot(180, 0, 0)).at(...q).color(i % 2 ? bone : 0xe0d8b8).pbr(0.6).lod(1)); }
    for (let i = 0; i < 4; i++) {
      const s = onEll([0, TY + 0.4, TZ - 0.1], [0.24, 0.3, 0.16], Math.PI + (rnd() * 2 - 1) * 1.4, 0.3 + rnd() * 0.5, -0.02);
      h.push(...mushroom(s.p, norm3(add3(s.n, [0, 0.6, 0])), 0.03 + rnd() * 0.03, 0.022 + rnd() * 0.02, [0xb85a2a, 0xc8b8a0, 0x8a5a7a, 0xd8a040][i % 4], i % 4 === 0 ? 0xf0e8d0 : null));
    }
  }
  // the hood: a deep cowl hung with mould; inside, a fat wasted face, a long nose, sickly glowing eyes, a straggling beard
  const HO = [0, TY + 0.62, TZ + 0.06];
  const hd = N('head', 'torso', HO, { rig: 'head', detail: 0.7, minRes: 36 });
  {
    const p = hd.prims, F = (x, y, z) => add3(HO, [x, y, z]);
    p.push(rb(S.ellipsoid(0.13, 0.13, 0.135).at(...F(0, 0.08, 0.02))));
    p.push(rb(S.capsule(F(0, 0.15, -0.02), F(0, 0.1, -0.14), 0.07, 0.02).blend(0.05)));
    p.push(rb(S.ellipsoid(0.17, 0.06, 0.15).at(...F(0, -0.01, -0.01)).blend(0.04)));
    p.push(S.torus(0.09, 0.018).rot(78, 0, 0).at(...F(0, 0.06, 0.12)).color(robeL).bump(0.004, 40, 'noise').pbr(0.95).paint(0.008, 0.006));
    p.push(S.ellipsoid(0.088, 0.1, 0.1).at(...F(0, 0.06, 0.14)).color(0x0c0a06).cut(0.012));
    p.push(sk(S.ellipsoid(0.07, 0.075, 0.06).at(...F(0, 0.04, 0.08)).blend(0.01)));
    p.push(...S.mirrorX([sk(S.sphere(0.035).at(...F(0.04, 0.0, 0.1)).blend(0.02))]));                                  // jowls
    p.push(sk(S.capsule(F(0, 0.065, 0.13), F(0, 0.03, 0.17), 0.015, 0.01).blend(0.006)));
    for (const sx of [1, -1]) p.push(S.sphere(0.014).at(...F(sx * 0.025, 0.07, 0.122)).color(0x0a0804).cut(0.004));
    p.push(S.sphere(0.014).at(...F(0.03, 0.03, 0.13)).color(C.pus).pbr(0.2).blend(0.003));
    for (let i = 0; i < 5; i++) { const s = onEll(F(0, 0.08, 0.02), [0.13, 0.13, 0.135], (rnd() * 2 - 1) * 2.6, rnd() * 0.8 - 0.1); p.push(S.sphere(0.022 + rnd() * 0.02).at(...s.p).color(mould).bump(0.004, 90, 'fur').pbr(1).paint(0.01, 0.004)); }
    for (const sx of [1, -1]) hd.hard.push(glowEye(F(sx * 0.025, 0.07, 0.115), 0.008, glowC, 1.6));
    for (let i = 0; i < 7; i++) { const x = (i - 3) * 0.01, q = F(x, 0.005, 0.125); hd.hard.push(H.tube([q, add3(q, [x * 0.4, -0.03, 0.008]), add3(q, [x * 0.8, -0.06 - (i % 3) * 0.012, 0.0])], [0.0035, 0.0025, 0.001], 6, 4).color(0x8a8a70).pbr(0.9).lod(1)); }
    hd.hard.push(...mushroom(F(0.07, 0.17, 0.0), [0.4, 1, -0.2], 0.035, 0.026, 0xb85a2a, 0xf0e8d0), ...mushroom(F(0.03, 0.19, -0.05), [0.1, 1, -0.3], 0.025, 0.017, 0xc8b8a0));
  }
  // arms in wide sleeves: the right grips the staff, the left cradles a flask on his knee
  const RA = [[-0.2, TY + 0.56, TZ + 0.02], [-0.3, TY + 0.36, TZ + 0.1], [-0.27, TY + 0.3, TZ + 0.28]], LA = [[0.2, TY + 0.56, TZ + 0.02], [0.27, TY + 0.36, TZ + 0.12], [0.15, TY + 0.24, TZ + 0.3]];
  for (const [nm, [Sp, El, Wr]] of [['L', LA], ['R', RA]]) {
    const { up, fo } = addArm(N, nm, 'torso', Sp, El, Wr, [0.06, 0.062, 0.055], rb, { detail: 0.5, minRes: 30 });
    up.prims.push(sk(S.sphere(0.065).at(...Sp).blend(0.02)).color(robe));
    fo.prims.push(rb(S.capsule(lerp3(El, Wr, 0.5), lerp3(El, Wr, 0.92), 0.065, 0.08).blend(0.02)));      // the sleeve flares
    fo.prims.push(S.ellipsoid(0.065, 0.065, 0.03).at(...lerp3(El, Wr, 0.96)).color(0x0c0a06).cut(0.01));
    const g = add3(Wr, [0, -0.03, 0.04]);
    fo.prims.push(sk(S.capsule(lerp3(El, Wr, 0.85), Wr, 0.026, 0.025)));
    hand(fo, Wr, g, 0.03, sk, { axis: nm === 'R' ? [0, 1, 0] : [1, 0, 0], nail: 0x3a3020 });
    if (nm === 'L') flask(fo.hard, add3(g, [0, 0.06, 0.02]), 0.01, 0.03, 0x9a50b0, 0, 2);
    else {
      // the staff: gnarled black wood, its head a twisted crown of prongs round a fungal heart that belches spores
      const wnode = N('weapon', `fore${nm}`, g, { rig: 'weapon', detail: 1, minRes: 30 });
      const base0 = add3(g, [-0.02, -0.4, 0.04]), top = add3(g, [-0.03, 0.85, 0.0]);
      const pts = [], radii = [];
      for (let i = 0; i <= 8; i++) { const u = i / 8, q = lerp3(base0, top, u); pts.push([q[0] + Math.sin(u * 11) * 0.014, q[1], q[2] + Math.cos(u * 8) * 0.012]); radii.push(0.02 + (i % 3 === 1 ? 0.007 : 0)); }
      const barkS = (x, y, z) => (noise3(x * 20, y * 120, z * 20) > 0.55 ? tone(wood, 0, -0.05, -0.1) : null);
      wnode.hard.push(H.tube(pts, radii, 30, 7).color(wood).pbr(0.85).shade(barkS));
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2, b = add3(top, [0, -0.02, 0]);
        wnode.hard.push(H.tube([b, add3(b, [Math.cos(a) * 0.05, 0.06, Math.sin(a) * 0.05]), add3(b, [Math.cos(a + 0.6) * 0.07, 0.14, Math.sin(a + 0.6) * 0.07]), add3(b, [Math.cos(a + 1.2) * 0.035, 0.2, Math.sin(a + 1.2) * 0.035])], [0.014, 0.011, 0.008, 0.003], 12, 5).color(wood).pbr(0.85).shade(barkS));
      }
      const heart = add3(top, [0, 0.08, 0]);
      wnode.hard.push(H.sphere(0.045, 12).scale(1, 1.15, 1).at(...heart).color(glowC).glow(0.55).pbr(0.3).shade((x, y, z) => (noise3(x * 140, y * 140, z * 140) > 0.6 ? 0x6a7a20 : null)));
      for (let i = 0; i < 5; i++) {
        const a = i * 2.1, q = add3(top, [Math.cos(a) * 0.04, 0.02 + (i % 3) * 0.04, Math.sin(a) * 0.04]);
        wnode.hard.push(...mushroom(q, norm3([Math.cos(a), 1.2, Math.sin(a)]), 0.035 + (i % 2) * 0.03, 0.024 + (i % 3) * 0.01, [0xc8b8a0, 0xb85a2a, 0x8a5a7a, 0xd8a040][i % 4], i % 4 === 1 ? 0xf0e8d0 : null));
      }
      for (const [u, a] of [[0.55, 0.5], [0.35, 2.6]]) { const q = pts[Math.round(u * 8)]; wnode.hard.push(H.cyl(0.034, 0.025, 0.009, 9, false).scale(1, 1, 0.6).at(Math.cos(a) * 0.024, 0, Math.sin(a) * 0.024).at(...q).color(lichen).pbr(0.8).lod(1)); }
      wnode.prims.push(...skull(add3(top, [0, -0.1, 0.03]), 0.03, [0, 0, 1], [0, 1, 0], bone));
      const spN = N('spores', 'weapon', heart, { rig: 'spores', detail: 1 });
      for (let i = 0; i < 14; i++) {
        const a = i * 2.4, r = 0.05 + (i % 4) * 0.045, y = (i % 5) * 0.04 - 0.03;
        spN.hard.push(H.sphere(0.04 + (i % 3) * 0.018, 7).scale(1.2, 0.8, 1.2).at(...add3(heart, [Math.cos(a) * r, y, Math.sin(a) * r])).color([glowC, tone(glowC, 0.04, -0.25, -0.1), 0x8a9a50][i % 3]).glow(0.22).pbr(1).near());
      }
    }
  }
  flyCloud(N, 'body', [0, 1.3, -0.1], 0.6, 10, rnd, 0.009, 0.8);
  return { kind: 'plague.sorcerer', attack: 'cast', mounted: true, nodes: finish(N.nodes) };
}

/** the snail slithers (a slow ripple: the tail swings, the head stretches and pulls back, the eye-stalks sway); the sage
 *  raises the staff to cast; on death the snail sags and rolls onto its flank and the sage slumps */
function sorcererAnim(rig, inner, c, base) {
  const { R, P, keys } = base, s = inner.scale.y || 1, t = c.t, ph = c.phase || 0, a = c.atk;
  useActions(inner, rig, ['spores']);
  const A = rig.arms || [], F = rig.forearms || [], k = c.moving ? 1 : 0;
  const sk = actK(rig, 'spores'), cast = a >= 0 ? a : sk;
  const wave = t * (k ? 2.6 : 0.8) + ph, sw = Math.sin(wave), idle = Math.sin(t * 1.2 + ph);
  // the snail: the head reaches forward and draws back with each ripple; the rear sways; the stalks bob and look about
  const stretch = (k ? 0.5 + 0.5 * sw : 0.15 + 0.15 * idle);
  let hx = -0.04 + Math.sin(t * 0.9 + ph) * 0.04 - stretch * 0.05, hy = Math.sin(t * 0.45 + ph) * 0.18 * (1 - k * 0.6), jaw = 0.04 + 0.04 * Math.max(0, Math.sin(t * 1.7 + ph));
  (rig.tail || []).forEach((tl) => R(tl, Math.sin(wave + 1.4) * 0.03 * (1 + k), Math.sin(wave * 0.5 + ph) * (0.06 + 0.1 * k), 0));
  R(rig.body, Math.sin(wave + 0.7) * 0.012 * k, Math.sin(wave * 0.5 + ph + 2) * 0.03 * k, Math.sin(wave * 0.5 + ph) * 0.015 * k);
  const stalks = rig.stalks || [];
  stalks.forEach((st, i) => R(st, Math.sin(t * 1.3 + i * 2 + ph) * 0.15, 0, Math.sin(t * 0.9 + i * 1.7 + ph) * 0.15 * (i ? 1 : -1)));
  // the sage: leaning on the staff, rocking with the snail; the cast hoists the staff high, then thrusts it at the foe
  let a1 = [-0.05 + idle * 0.03, 0, 0], f1 = -0.05, a0 = [-0.05 + Math.sin(t * 1.1 + ph) * 0.04, 0, 0.02], f0 = -0.05 + Math.sin(t * 2.3 + ph) * 0.04;
  let tx = 0.04 + Math.sin(t * 1.4 + ph) * 0.02 + sw * 0.02 * k, rhx = Math.sin(t * 0.7 + ph) * 0.05, rhy = Math.sin(t * 0.4 + ph * 2) * 0.3;
  let bloom = 0;
  if (cast >= 0) {
    a1 = [keys(cast, [[0, 0], [0.3, -1.9], [0.5, -2.5], [0.7, -1.6], [0.88, -1.4], [1, 0]]), 0, keys(cast, [[0, 0], [0.3, -0.3], [0.5, -0.15], [1, 0]])];
    f1 = keys(cast, [[0, -0.05], [0.3, -0.5], [0.5, -0.1], [0.7, -0.2], [1, -0.05]]);
    a0 = [keys(cast, [[0, -0.05], [0.3, -0.7], [0.6, -1.1], [1, -0.05]]), 0, keys(cast, [[0, 0.02], [0.5, 0.45], [1, 0.02]])];
    tx += keys(cast, [[0, 0], [0.3, -0.18], [0.55, -0.1], [0.72, 0.2], [1, 0]]);
    rhx += keys(cast, [[0, 0], [0.3, -0.3], [0.72, 0.15], [1, 0]]);
    hx += keys(cast, [[0, 0], [0.3, -0.25], [0.7, 0.12], [1, 0]]); jaw = Math.max(jaw, 0.35 * bellK(cast));
    bloom = smooth((cast - 0.45) * 4) * (1 - smooth((cast - 0.88) * 7));
  }
  R(A[1], ...a1); R(F[1], f1); R(A[0], ...a0); R(F[0], f0);
  R(rig.torso, tx, Math.sin(wave * 0.5 + ph) * 0.05 * k, -Math.sin(wave * 0.5 + ph) * 0.03 * k);
  R(rig.head, rhx, rhy);
  R(one(rig.mhead), hx, hy); R(one(rig.mjaw), jaw);
  P(one(rig.mhead), 0, 0, stretch * 0.06);
  const sp = one(rig.spores);
  if (sp) { show(sp, bloom > 0.02 && c.dead <= 0, 0.3 + bloom * 1.5); R(sp, 0, t * 0.8 + ph, 0); }
  fliesAnim(rig, c, base, 0.7);
  if (c.dead > 0) {
    const e = smooth(c.dead * 1.4), e2 = smooth((c.dead - 0.3) * 1.6);
    stalks.forEach((st, i) => R(st, 1.2 * e, 0, (i ? 0.5 : -0.5) * e));
    R(one(rig.mhead), 0.35 * e, 0.2 * e); R(one(rig.mjaw), 0.4 * e);
    R(rig.torso, 0.65 * e, 0, 0.25 * e); R(rig.head, 0.5 * e); R(A[1], -0.3 * e, 0, -0.5 * e); R(A[0], 0.2 * e, 0, 0.5 * e);
    inner.rotation.x = 0; inner.rotation.z = e2 * 0.95;
    inner.position.y = (-0.06 * e - Math.max(0, c.dead - 1.0) * 0.5) * s;
    inner.position.z = 0;
    return;
  }
  inner.rotation.x = 0; inner.rotation.z = 0;
  inner.position.y = 0;
  inner.position.z = 0;
}

// ---------- registry ----------
const guard = (fn) => (def, o) => fn(def || {}, o && typeof o === 'object' ? o : {});
const ALL = { rotGrandsire, poxHerald, gutPiper, blightTallier, mouldLord, mireSorcerer };
export const bodies = Object.fromEntries(Object.entries(ALL).map(([k, f]) => [k, guard(f)]));
export const animators = { 'plague.grandsire': grandsireAnim, 'plague.herald': heraldAnim, 'plague.piper': piperAnim, 'plague.tallier': tallierAnim, 'plague.lord': lordAnim, 'plague.sorcerer': sorcererAnim };
