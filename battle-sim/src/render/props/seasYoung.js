// Beasts of the younger peoples and the three cults: three great sea monsters sculpted, rigged and animated in code.
//
//   creatures[def.model](def)            -> a rigged model (rigkit.cloneRigged of a cached template),
//                                           head toward +X, waterline at y = 0, sized by def.size
//   animators[kind](model, { t, phase }) -> poses model.userData.rig each frame (kind = the model key)
//
//       pumiceCrab (Emberhollow)   wreckWyrm (the Sundering Rite)   tideElder (the Equinox Circle)
//
// Same conventions as seacreatures.js, ancientseas.js and realmseas2.js: every beast is authored facing +Z, mirrored
// across X = 0, in a normalised space where it fits a circle of radius ~1.3; the root node turns it to +X and assemble()
// scales it by def.size. Diving, sinking and the death roll are done by the naval view around the whole model; the
// animators here swim, rear, strike and snap. The kit below is a copy of the private helpers of realmseas2.js.
// Every design here is our own.
import * as THREE from 'three';
import { S, H, noise3, cells3, distanceField, sculptMaterial } from '../sculpt.js';
import { assemble, cloneRigged, getDetail } from '../rigkit.js';

const DEG = Math.PI / 180, PI = Math.PI;
const _c = new THREE.Color(), _c2 = new THREE.Color();
function tone(hex, dh = 0, ds = 0, dl = 0) { return _c.set(hex).offsetHSL(dh, ds, dl).getHex(); }
function mix(a, b, t) { return _c.set(a).lerp(_c2.set(b), t).getHex(); }
const rnd = (i, k = 0) => noise3(i * 7 + 3, k * 13 + 5, 11);
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const fin0 = (v) => (Number.isFinite(v) ? v : 0);
const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

const geoCache = new Map();
function cached(key, make) { if (!geoCache.has(key)) geoCache.set(key, make()); return geoCache.get(key); }
/** move a finished list of prims / hard pieces (authored in creature space) into a node whose origin is `o` */
function into(o, list) { for (const p of list.flat(Infinity)) if (p) p.at(-o[0], -o[1], -o[2]); return list; }

// ---------- custom geometry ----------
/** skin a stack of closed rings ([[x,y,z] * n] per ring) into a solid with outward faces */
function loft(rings, capA = true, capB = true) {
  const n = rings[0].length, m = rings.length, pos = [], idx = [];
  for (const r of rings) for (const p of r) pos.push(p[0], p[1], p[2]);
  for (let i = 0; i < m - 1; i++) for (let j = 0; j < n; j++) {
    const a = i * n + j, b = i * n + ((j + 1) % n), c = (i + 1) * n + ((j + 1) % n), d = (i + 1) * n + j;
    idx.push(a, b, c, a, c, d);
  }
  const cap = (ri, flip) => {
    const r = rings[ri], base = ri * n, ci = pos.length / 3;
    let cx = 0, cy = 0, cz = 0;
    for (const p of r) { cx += p[0]; cy += p[1]; cz += p[2]; }
    pos.push(cx / n, cy / n, cz / n);
    for (let j = 0; j < n; j++) { const a = base + j, b = base + ((j + 1) % n); if (flip) idx.push(ci, b, a); else idx.push(ci, a, b); }
  };
  if (capA) cap(0, true);
  if (capB) cap(m - 1, false);
  let vol = 0;
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    vol += pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1]) + pos[a + 1] * (pos[b + 2] * pos[c] - pos[b] * pos[c + 2]) + pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c]);
  }
  if (vol < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * A solid fin, flipper or fluke. The root runs along Z on the plane y = 0 (leading edge toward +Z), the span rises
 * +Y and the thickness is along X. chord = widest chord; root = root chord as a fraction of it; peak = where along
 * the span it is widest (0 = at the root); tip = tip chord fraction; pw shapes the taper; sweep = how far the tip
 * trails (in spans); curve bends the leading edge; fwd = share of the swelling that goes forward.
 */
function finGeo(o) {
  const { span, chord, peak = 0, tip = 0.2, pw = 1.2, sweep = 0.5, curve = 1.35, fwd = 0.3, thick = 0.1, rows = 9, seg = 5, lean = 0 } = o;
  const root = peak > 0 ? (o.root ?? 0.6) : 1;
  const prof = (v) => {
    if (v < peak) return lerp(root, 1, smooth(v / peak));
    const u = (v - peak) / (1 - peak);
    return lerp(1, tip, Math.pow(u, pw)) * Math.sqrt(1 - Math.pow(u, 6));
  };
  const rings = [];
  for (let r = 0; r <= rows; r++) {
    const v = (r / rows) * 0.992, c = chord * Math.max(0.04, prof(v));
    const le = chord * root * 0.5 + (c - chord * root) * fwd - sweep * span * Math.pow(v, curve), te = le - c;
    const th = thick * (chord * 0.35 + c * 0.65) * (1 - 0.6 * v), ring = [];
    for (let k = 0; k < seg * 2; k++) {
      const a = (k / (seg * 2)) * PI * 2, xc = (1 - Math.cos(a)) / 2;
      const yt = th * 1.3 * Math.sqrt(xc) * Math.pow(1 - xc, 0.8) * (a < PI ? 1 : -1);
      ring.push([yt + lean * span * v * v, span * v, le + (te - le) * xc]);
    }
    rings.push(ring);
  }
  return loft(rings, true, true);
}
function fin(o) { return H.geo(cached(`fin:${JSON.stringify(o)}`, () => finGeo(o))); }

/** eyeball looking along +Z. look: { iris, pupil, white, rim, shape: 'round' | 'slit' | 'bar' | 'none', pupilDeg, irisDeg, glow, rough } */
function eye(r, look = {}) {
  const pA = look.pupilDeg ?? 15, iA = look.irisDeg ?? 36, shape = look.shape || 'round';
  const iris = look.iris ?? 0xc9a23a, white = look.white ?? 0xe8e2d2, pupil = look.pupil ?? 0x07070a, rim = look.rim ?? tone(iris, 0, 0.05, -0.2);
  const geo = cached(`eye:${pA}:${iA}:${look.seg || 20}`, () => {
    const angles = [125, 104, 84, 66, 50, iA + 0.6, iA - 0.6, iA * 0.82, (iA + pA) / 2, pA + 0.5, pA - 0.5, pA * 0.5, 0];
    return new THREE.LatheGeometry(angles.map((a) => new THREE.Vector2(Math.max(1e-5, Math.sin(a * DEG)), Math.cos(a * DEG))), look.seg || 20);
  });
  const sP = Math.sin(pA * DEG), sI = Math.sin(iA * DEG);
  const h = H.geo(geo).shade((x, y, z) => {
    if (y < 0.1) return null;
    const d = Math.hypot(x, z);
    if (d > sI) return null;
    if (shape === 'slit') { if (Math.abs(x) < sP * 0.32 * (1 - (z / sI) ** 2) + 0.01 && Math.abs(z) < sI * 0.9) return pupil; }
    else if (shape === 'bar') { if (Math.abs(z) < sP * 0.5 && Math.abs(x) < sI * 0.8) return pupil; }
    else if (shape !== 'none' && d < sP * 1.02) return pupil;
    if (d > sI * 0.84) return rim;
    return iris;
  }).color(white).pbr(look.rough ?? 0.12, 0);
  if (look.glow) h.glow(look.glow);
  return h.scale(r).rot(90, 0, 0);
}

/** a conical tooth / spine / claw: base at the origin, point along +Y, optional hook toward +Z */
function spikeGeo(hook = 0, seg = 6, rows = 5, flat = 1) {
  return cached(`spike:${hook}:${seg}:${rows}:${flat}`, () => {
    const rings = [];
    for (let i = 0; i <= rows; i++) {
      const v = i / rows, r = Math.pow(1 - v, 0.85) * 0.98 + 0.02, ring = [];
      for (let k = 0; k < seg; k++) { const a = (k / seg) * PI * 2; ring.push([Math.cos(a) * r * flat, v, Math.sin(a) * r + hook * v * v]); }
      rings.push(ring);
    }
    return loft(rings, true, true);
  });
}
function spike(len, r, hook = 0, seg = 6, flat = 1) { return H.geo(spikeGeo(hook, seg, 5, flat)).scale(r, len, r); }

/** point a +Y-built piece along direction d (any length) and put its base at p */
function aim(piece, p, d, roll = 0) {
  const l = Math.hypot(d[0], d[1], d[2]) || 1, x = d[0] / l, y = d[1] / l, z = d[2] / l;
  const tilt = Math.acos(clamp(y, -1, 1)) / DEG, yaw = Math.atan2(x, z) / DEG;
  return piece.rot(0, roll, 0).rot(tilt, 0, 0).rot(0, yaw, 0).at(p[0], p[1], p[2]);
}

// ---------- sculpt helpers ----------
/** compiled once: (from, dir) walks from `from` along `dir` (unit) until the surface of `prims` is reached */
function surfer(prims) {
  const f = distanceField(prims);
  return (from, dir) => {
    let x = from[0], y = from[1], z = from[2];
    for (let i = 0; i < 56; i++) {
      const d = f(x, y, z);
      if (!(d > 0.0008)) break;
      x += dir[0] * d * 0.9; y += dir[1] * d * 0.9; z += dir[2] * d * 0.9;
    }
    return [x, y, z];
  };
}
/** linear lookup in a table of stations [{ z, ... }] sorted by falling z */
function station(tab, z) {
  if (z >= tab[0].z) return tab[0];
  for (let i = 1; i < tab.length; i++) if (z >= tab[i].z) {
    const a = tab[i - 1], b = tab[i], f = (a.z - z) / (a.z - b.z), o = { z };
    for (const k of Object.keys(a)) if (k !== 'z') o[k] = lerp(a[k], b[k], f);
    return o;
  }
  return tab[tab.length - 1];
}
/**
 * A fish-like hull through stations { z, w, h, y }: half-width, half-height, centre height. Authored in
 * creature space (run it through into() for a node), so relief and mottling line up across the joints.
 * paint(prim, part) colours each piece; part is 'core' | 'top' | 'bottom'.
 */
const LOBE = 0.9;   // lobe radius as a share of the core radius: near 1 keeps the seam between them shallow
function hull(st, paint, k = 0.04) {
  const out = [];
  const cap = (ax, ay, az, bx, by, bz, ra, rb) => S.capsule([ax, -az, ay], [bx, -bz, by], ra, rb).rot(-90, 0, 0).blend(k);
  for (let i = 0; i < st.length - 1; i++) {
    const a = st[i], b = st[i + 1], ra = Math.min(a.w, a.h), rb = Math.min(b.w, b.h);
    out.push(paint(cap(0, a.y, a.z, 0, b.y, b.z, ra, rb), 'core'));
    // deeper than wide: lobes above and below; wider than deep: lobes to either side
    const ea = Math.max(0, a.h - ra * LOBE), eb = Math.max(0, b.h - rb * LOBE);
    if ((ea > 0.003 || eb > 0.003) && (a.h > a.w || b.h > b.w)) {
      out.push(paint(cap(0, a.y + ea, a.z, 0, b.y + eb, b.z, ra * LOBE, rb * LOBE), 'top'));
      out.push(paint(cap(0, a.y - ea, a.z, 0, b.y - eb, b.z, ra * LOBE, rb * LOBE), 'bottom'));
    }
    const sa = Math.max(0, a.w - ra * LOBE), sb = Math.max(0, b.w - rb * LOBE);
    if ((sa > 0.003 || sb > 0.003) && (a.w > a.h || b.w > b.h)) for (const sd of [-1, 1]) out.push(paint(cap(sd * sa, a.y, a.z, sd * sb, b.y, b.z, ra * LOBE, rb * LOBE), 'core'));
  }
  return out;
}
/** stations of `tab` between z0 and z1 (inclusive, interpolated at the ends) */
function span(tab, z0, z1) {
  const out = [station(tab, z0)];
  for (const s of tab) if (s.z < z0 - 1e-6 && s.z > z1 + 1e-6) out.push(s);
  out.push(station(tab, z1));
  return out;
}
/** a thick slab lying against the line (z0, y0) - (z1, y1) in the YZ plane: side -1 = under it, +1 = over it */
function slab(z0, y0, z1, y1, side = -1, pad = 0.05, D = 0.6, W = 1.6) {
  if (z1 < z0) { let t = z0; z0 = z1; z1 = t; t = y0; y0 = y1; y1 = t; }
  const ang = Math.atan2(y1 - y0, z1 - z0), len = Math.hypot(z1 - z0, y1 - y0) + pad * 2;
  return S.box(W, D, len, 0.02).rot(-ang / DEG, 0, 0).at(0, (y0 + y1) / 2 + side * Math.cos(ang) * D / 2, (z0 + z1) / 2 - side * Math.sin(ang) * D / 2);
}
/** paint everything under the line (z0, y0) - (z1, y1), for bellies */
function under(z0, y0, z1, y1, color, soft = 0.03, rough = 0.4, metal = 0) { return slab(z0, y0, z1, y1, -1).color(color).pbr(rough, metal).paint(soft, 0); }
/** a plain tapered prism from the origin along +Z: hidden inside a thin sculpted limb so that it survives at the far detail levels */
function coreGeo(r0, r1, L, k = 0.8) {
  return loft([0, 1].map((e) => { const r = (e ? r1 : r0) * k, ring = []; for (let j = 0; j < 6; j++) { const a = (j / 6) * PI * 2; ring.push([Math.cos(a) * r, Math.sin(a) * r, e * L]); } return ring; }));
}

// ---------- rig helpers ----------
function R(o, x = 0, y = 0, z = 0) {
  if (!o) return;
  const r = o.userData.rest;
  if (r) o.rotation.set(r[0] + x, r[1] + y, r[2] + z); else o.rotation.set(x, y, z);
}
function P(o, x = 0, y = 0, z = 0) {
  if (!o) return;
  const r = o.userData.rest;
  if (r) o.position.set(r[3] + x, r[4] + y, r[5] + z);
}
/** eased pulse 0..1..0 over the window [a, b] of a 0..1 cycle */
function pulse(c, a, b) { if (c <= a || c >= b) return 0; const u = (c - a) / (b - a); return Math.sin(u * PI) ** 2; }
const frac = (v) => v - Math.floor(v);

// templates are cached per creature and detail preset; clones share their geometry
const templates = new Map();
let cachedDetail = null;
function rigged(def, build, k = 1) {
  def = def && typeof def === 'object' ? def : {};
  const detail = getDetail();
  if (detail !== cachedDetail) { templates.clear(); cachedDetail = detail; }
  const size = num(def.size, 1) > 0 ? num(def.size, 1) : 1;
  const key = `${build.name}:${def.id || def.model}:${def.color}:${size}`;
  let tpl = templates.get(key);
  if (!tpl) { tpl = assemble(build(def), size * k); templates.set(key, tpl); }
  return cloneRigged(tpl);
}
const ROOT = { name: 'root', pos: [0, 0, 0], rot: [0, 90, 0] };

// =====================================================================================
// THE SHARED CARCASS: a hull cut into rigid pieces, with the paint, jaws, teeth and fins that go on it
// =====================================================================================
/**
 * Cut the hull TAB into segments [[name, zFront, zBack], ...] listed from the snout back. `bodyName` is the piece
 * that hangs from the root; pieces ahead of it hinge at their rear end on the piece behind (a neck, a head), pieces
 * behind it hinge at their front end on the piece ahead (a tail). Everything is authored in creature space and
 * moved into its node by nodes(). Rig tags: body, head, `necks` (from the body outward), `tail` (from the body back).
 */
function carcass(TAB, segs, bodyName, sk, o = {}) {
  const at = (z) => station(TAB, z);
  /** a point on the hull th degrees round from the top, and the way out from it */
  let sfAll = null;
  const skin = (z, th, lift = 0) => {
    const q = at(z), a = th * DEG, nx = Math.sin(a) / q.w, ny = Math.cos(a) / q.h, nl = Math.hypot(nx, ny), n = [nx / nl, ny / nl, 0];
    sfAll ||= surfer(Object.values(bare));
    // the hull is fuller than an ellipse: drop onto the real surface from just outside it
    const p = sfAll([Math.sin(a) * q.w + n[0] * 0.12, q.y + Math.cos(a) * q.h + n[1] * 0.12, z], [-n[0], -n[1], 0]);
    return { p: [p[0] + n[0] * lift, p[1] + n[1] * lift, z], n };
  };
  const bi = segs.findIndex((s) => s[0] === bodyName);
  const prims = {}, hard = {}, ORG = {}, bare = {};
  segs.forEach(([n, z0, z1], i) => {
    prims[n] = hull(span(TAB, z0, z1), sk, o.kOf?.[n] ?? o.k ?? 0.016);
    hard[n] = []; bare[n] = prims[n].slice();
    const pz = i < bi ? z1 : i > bi ? z0 : (o.pivot ?? (z0 + z1) / 2);
    ORG[n] = [0, at(pz).y + (o.lift?.[n] || 0), pz];
    // a plain core inside the thin pieces, so that they are still there at the far detail levels
    if (o.core != null && Math.min(at(z0).w, at(z1).w, at(z0).h, at(z1).h) < 0.075) {
      const rings = span(TAB, z0, z1).map((q) => { const ring = []; for (let j = 0; j < 6; j++) { const a = (j / 6) * PI * 2; ring.push([Math.cos(a) * q.w * 0.74, q.y + Math.sin(a) * q.h * 0.74, q.z]); } return ring; });
      const c = o.core;
      hard[n].push(H.geo(loft(rings)).shade(typeof c === 'function' ? c : () => c).pbr(0.4));
    }
  });
  const nodeOf = (z) => { for (const [n, z0, z1] of segs) if (z <= z0 && z >= z1) return n; return z > segs[0][1] ? segs[0][0] : segs[segs.length - 1][0]; };
  const rigOf = (n) => (n === bodyName ? 'body' : n === 'head' ? 'head' : n.startsWith('neck') ? 'necks' : n.startsWith('tail') ? 'tail' : undefined);
  const K = { TAB, segs, at, skin, prims, hard, bare, ORG, nodeOf };
  /** paint everything below line(z) on every piece */
  K.belly = (line, color, soft = 0.03, rough = 0.4, metal = 0) => {
    for (const [n, z0, z1] of segs) { const st = span(TAB, z0, z1); for (let i = 0; i < st.length - 1; i++) prims[n].push(under(st[i].z + 0.01, line(st[i].z + 0.01), st[i + 1].z - 0.01, line(st[i + 1].z - 0.01), color, soft, rough, metal)); }
  };
  /** a painted (or embossed) line along the hull at th degrees round from the top, on both flanks unless th is 0 or 180 */
  K.stripe = (z0, z1, th, r, make, step = 0.11) => {
    for (const [n, a0, a1] of segs) {
      if (Math.min(z0, a0) - Math.max(z1, a1) < 0.004) continue;
      // run a little past each joint: the rounded ends of a piece can show through its neighbour there
      const hi = Math.min(z0, a0 + 0.03), lo = Math.max(z1, a1 - 0.03);
      const m = Math.max(1, Math.ceil((hi - lo) / step));
      for (let i = 0; i < m; i++) {
        const za = lerp(hi, lo, i / m), zb = lerp(hi, lo, (i + 1) / m), ra = typeof r === 'function' ? r(za) : r, rb = typeof r === 'function' ? r(zb) : r;
        for (const sd of th % 180 === 0 ? [1] : [1, -1]) prims[n].push(make(S.capsule(skin(za + 0.004, sd * th).p, skin(zb - 0.004, sd * th).p, ra, rb)));
      }
    }
  };
  /** scatter painted blots over the hull: o = { n, z0, z1, th0, th1, r0, r1, seed, make(prim, i), stretch } */
  K.dapple = (d) => {
    for (let i = 0; i < d.n; i++) {
      const z = lerp(d.z0, d.z1, rnd(i, d.seed)), th = lerp(d.th0, d.th1, rnd(i, d.seed + 1)) * (rnd(i, d.seed + 2) > 0.5 ? 1 : -1);
      const q = skin(z, th), r = (d.r0 + rnd(i, d.seed + 3) ** 2 * (d.r1 - d.r0)) * clamp(at(z).w / (d.wref || 0.2), 0.3, 1.2);
      prims[nodeOf(z)].push(d.make(S.ellipsoid(r, r, r * (d.stretch || 1.2)).at(q.p[0], q.p[1], q.p[2]), i));
    }
  };
  /** the finished node list: detail = { default, name: multiplier }, rot = { name: [degX, degY, degZ] } */
  K.nodes = (n2 = {}) => {
    const out = [ROOT];
    const mk = (i) => {
      const n = segs[i][0], parent = i === bi ? 'root' : i < bi ? segs[i + 1][0] : segs[i - 1][0];
      out.push({ name: n, parent, rig: rigOf(n), pos: i === bi ? ORG[n].slice() : sub(ORG[n], ORG[parent]), rot: n2.rot?.[n], prims: into(ORG[n], prims[n]), hard: into(ORG[n], hard[n]), detail: n2.detail?.[n] ?? n2.detail?.default ?? 0.8, minRes: n2.minRes?.[n] });
    };
    mk(bi);
    for (let i = bi - 1; i >= 0; i--) mk(i);
    for (let i = bi + 1; i < segs.length; i++) mk(i);
    return out;
  };
  return K;
}

/**
 * Split a mouth into the piece `hn` of a carcass: everything under the line from (hinge, yH) to (tip, yT) is cut
 * away and comes back as a lower jaw on its own joint. o = { tip, hinge, yT, yH, mouth, sk, extra: prims for the jaw,
 * palate: depth of the vault, back: how far the jaw runs on behind the hinge }.
 * Call it after the head is otherwise finished (the cut takes every prim before it).
 */
function addJaw(K, hn, o) {
  const { tip, hinge, yT, yH, mouth, sk } = o, D = o.D ?? 0.6, back = o.back ?? 0.06, wk = o.wk ?? 0.97;
  const mY = (z) => lerp(yH, yT, (z - hinge) / (tip - hinge)), zF = tip + 0.3;
  K.prims[hn].push(slab(zF, mY(zF), hinge, yH, -1, 0, D).cut(0.006).color(mouth));
  if (o.palate) { const z = lerp(hinge, tip, 0.45), q = K.at(z); K.prims[hn].push(S.ellipsoid(q.w * 0.6, o.palate, (tip - hinge) * 0.42).at(0, mY(z) + 0.004, z).cut(0.02).color(tone(mouth, 0, 0, -0.1))); }
  const TJ = K.TAB.map((q) => ({ ...q, w: q.w * wk, h: q.h * wk }));
  const jawHull = hull(span(TJ, o.jawTip ?? tip - 0.01, hinge - back), sk, 0.016);
  const jaw = [...jawHull, ...(o.extra || [])];
  if (o.belly != null) jaw.push(under(zF, o.bellyLine(tip), hinge - back - 0.1, o.bellyLine(hinge - back), o.belly, 0.03, o.wet ?? 0.4));
  jaw.push(...(o.paint || []));
  jaw.push(slab(zF, mY(zF), hinge - back - 0.15, mY(hinge - back - 0.15), 1, 0, D).cut(0.006).color(mouth));
  if (o.palate) { const z = lerp(hinge, tip, 0.45), q = K.at(z); jaw.push(S.ellipsoid(q.w * 0.56, o.palate * 0.6, (tip - hinge) * 0.4).at(0, mY(z) - 0.004, z).cut(0.02).color(tone(mouth, 0, 0, -0.06))); }
  if (o.tongue) { const z = lerp(hinge, tip, 0.4), q = K.at(z); jaw.push(S.ellipsoid(q.w * 0.36, o.tongue, (tip - hinge) * 0.3).at(0, mY(z) - (o.palate || 0) * 0.6, z).color(o.tongueCol ?? 0xa04a56).pbr(0.3).blend(0.012)); }
  const J = [0, yH, hinge];
  return { J, mY, jaw, jawHull, node: (hard, open, detail) => ({ name: 'jaw', parent: hn, rig: 'jaw', pos: sub(J, K.ORG[hn]), rot: [open, 0, 0], prims: into(J, jaw), hard: into(J, hard), detail }) };
}

/**
 * A row of teeth along the lip on both sides: sf = surfer of the hull they stand on, mY = the mouth line,
 * up = +1 hangs from the upper jaw, -1 stands on the lower. len may be a function (i, f).
 */
function teeth(out, sf, o) {
  const { z0, z1, n, mY, up, r, hook = 0.2, col = 0xf2eede, lod = 1, splay = 6, flat = 1, rake = 8, inset = 1 } = o;
  for (let i = 0; i < n; i++) {
    const f = n > 1 ? i / (n - 1) : 0, z = lerp(z0, z1, f), y = mY(z);
    const x = clamp(sf([1.4, y + up * (o.dy ?? 0.012), z], [-1, 0, 0])[0] - r * inset, o.xMin ?? 0.004, 1.4) * (o.xk ?? 1);
    const L = typeof o.len === 'function' ? o.len(i, f) : o.len, rr = typeof r === 'function' ? r(i, f) : r;
    for (const sd of [-1, 1]) out.push(spike(L, rr, hook, 5, flat).rot(up > 0 ? 180 : 0, 0, 0).rot(up > 0 ? -rake : rake, 0, sd * (up > 0 ? splay : -splay)).at(sd * x, y + up * 0.004, z).color(typeof col === 'function' ? col(i) : col).pbr(0.25).lod(lod));
  }
}
/** eyes on both sides of piece `hn`: a socket cut into the hull and a ball set in it. Returns the surface point. */
function eyes(K, hn, sf, z, y, r, look, o = {}) {
  const p = sf([1.4, y, z], [-1, 0, 0]);
  K.prims[hn].push(...S.mirrorX([S.sphere(r * 1.16).at(p[0] - r * 0.3, y, z).cut(0.006).color(o.socket ?? 0x14181c)]));
  const ball = eye(r, { seg: r < 0.03 ? 12 : 18, ...look }).rot(o.pitch ?? 0, o.yaw ?? 80, 0).at(p[0] - r * (o.inset ?? 0.75), y, z);
  K.hard[hn].push(...H.mirrorX([r < 0.02 ? ball.near() : ball]));
  // a ring of bone round the eye (the sclerotic ring of the old sea reptiles and armoured fishes)
  if (o.ring != null) K.hard[hn].push(...H.mirrorX([H.torus(r * 1.08, r * 0.3, 14, 6).rot(o.pitch ?? 0, o.yaw ?? 80, 0).at(p[0] - r * 0.3, y, z).color(o.ring).pbr(0.6).lod(2)]));
  return p;
}
/** a fin or flipper on its own joint. at = root in creature space; rot = rest pose in degrees. */
function finNode(K, name, parent, at3, rot, pieces, rig = 'fins') {
  return { name, parent, rig, pos: sub(at3, K.ORG[parent]), rot, hard: pieces };
}
/** two-tone shading for a flipper built by fin(): over = upper side, und = under side, dark toward the tip. sd = +1 left (+X) flipper */
const flipShade = (over, und, tipCol, sp, sd) => (x, y) => mix(x * sd > 0 ? und : over, tipCol, clamp(y / sp, 0, 1) ** 1.6 * 0.6);
/**
 * An FK limb of sculpted segments from `pos` on `parent`; each segment runs down its own +Z. `rots` is a list of
 * nested base rotations (degrees). With [[0, 0, az], [-splay, 0, 0]] the limb leaves along +Z leaning `splay` degrees
 * outward at azimuth az about Z ([180 - splay, 0, 0] for one that trails down -Z); for such a limb a positive X
 * rotation of a segment closes it toward the axis and a Y rotation swings it round the axis.
 */
function chain(nodes, name, parent, pos, rots, lens, radii, o) {
  let par = parent;
  rots.forEach((r, i) => { nodes.push({ name: `${name}B${i}`, parent: par, pos: i ? [0, 0, 0] : pos, rot: r }); par = `${name}B${i}`; });
  for (let j = 0; j < lens.length; j++) {
    const L = lens[j], r0 = radii[j], r1 = radii[j + 1];
    const g = o.seg ? o.seg(j, r0, r1, L) : null;
    const prims = g ? g.prims : [o.sk(S.capsule([0, 0, 0], [0, 0, L], r0, r1), j)];
    const hard = g ? g.hard : [H.geo(coreGeo(r0, r1, L, 0.78)).color(o.col).pbr(0.4)];
    nodes.push({ name: `${name}_${j}`, parent: j ? `${name}_${j - 1}` : par, rig: o.rig, pos: j ? [0, 0, lens[j - 1]] : [0, 0, 0], rot: o.rest ? o.rest(j) : undefined, prims, hard, detail: o.detail ?? 0.8, minRes: o.minRes });
  }
}

// ---------- from seacreatures.js ----------
/** upright membrane in the plane x = 0 from z0 to z1: base(z) and top(z) give its root and edge heights */
function finStrip(z0, z1, base, top, colA, colB, o = {}) {
  const nz = Math.max(3, Math.round(Math.abs(z1 - z0) / (o.step || 0.012))), ny = o.rows || 4, rays = o.rays || 175, amp = o.amp ?? 0.007, wave = o.wave || 40;
  const g = new THREE.PlaneGeometry(1, 1, nz, ny), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5, v = p.getY(i) + 0.5, z = lerp(z0, z1, u);
    p.setXYZ(i, Math.sin(z * wave) * amp * v * v, lerp(base(z), top(z), v), z);
  }
  g.computeVertexNormals();
  const dark = mix(colA, 0x101410, 0.5);
  return H.geo(g).shade((x, y, z) => {
    const b = base(z), v = clamp((y - b) / ((top(z) - b) || 1e-6), 0, 1);
    return mix(mix(colA, colB, v * v), dark, Math.sin(z * rays) > 0.72 ? 0.3 : 0);
  });
}

/**
 * A spined, webbed fan in the plane x = 0, hinged at the origin: each spine { a, len } leans a degrees from +Y
 * toward -Z. The web dips between the spines. Returns hard pieces: the web, then the spines.
 */
function fan(spines, colA, colB, spineCol, o = {}) {
  const dip = o.dip ?? 0.22, rows = o.rows || 4, sub = o.sub || 3, cup = o.cup || 0, r0 = o.inner || 0;
  const edge = (a) => {
    for (let i = 0; i < spines.length - 1; i++) if (a <= spines[i + 1].a + 1e-6) { const f = clamp((a - spines[i].a) / (spines[i + 1].a - spines[i].a), 0, 1); return lerp(spines[i].len, spines[i + 1].len, f) * (1 - dip * Math.sin(f * PI)); }
    return spines[spines.length - 1].len;
  };
  const cols = (spines.length - 1) * sub, pos = [], idx = [];
  for (let c = 0; c <= cols; c++) {
    const si = Math.min(spines.length - 2, Math.floor(c / sub)), f = (c - si * sub) / sub, a = lerp(spines[si].a, spines[si + 1].a, f) * DEG, R = edge(a / DEG);
    for (let j = 0; j <= rows; j++) { const r = lerp(r0, R, j / rows); pos.push(cup * Math.sin((c / cols) * PI) * (r / R) ** 2 * R, r * Math.cos(a), -r * Math.sin(a)); }
  }
  for (let c = 0; c < cols; c++) for (let j = 0; j < rows; j++) { const a = c * (rows + 1) + j, b = a + rows + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx); g.computeVertexNormals();
  const dark = mix(colA, 0x0c0c10, 0.45);
  const web = H.geo(g).shade((x, y, z) => {
    const r = Math.hypot(y, z), a = Math.atan2(-z, y) / DEG, v = clamp(r / (edge(a) || 1e-6), 0, 1);
    return mix(mix(colA, colB, v ** (o.fade || 1.6)), dark, Math.sin(a * (o.rays || 2.4)) > 0.75 ? 0.28 : 0);
  }).pbr(o.rough ?? 0.45);
  const out = [web];
  for (const sp of spines) if (!sp.bare) { const sk = spike(sp.len * (o.over ?? 1.08), o.spineR || 0.007, 0, 5); if (o.tipCol != null) sk.shade((x, y) => (y > 0.8 ? o.tipCol : null)); out.push(sk.rot(-sp.a, 0, 0).color(spineCol).pbr(0.4).lod(o.spineLod ?? 1)); }
  return out;
}
/** move / turn a list of hard pieces together */
function place(list, rx, ry, rz, x, y, z) { for (const h of list.flat(Infinity)) h.rot(rx, ry, rz).at(x, y, z); return list; }
/** a ridged horn through points, base colour to tip colour */
function horn(pts, r0, r1, colA, colB, rings = 7, radial = 7) {
  const n = rings * 2 + 1, radii = [];
  for (let i = 0; i < n; i++) { const f = i / (n - 1); radii.push(lerp(r0, r1, Math.pow(f, 0.8)) * (i % 2 ? 1.07 : 0.96)); }
  radii[n - 1] = r1 * 0.4;
  const a = pts[0], len = pts.reduce((acc, q, i) => (i ? acc + Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1], q[2] - pts[i - 1][2]) : 0), 0);
  return H.tube(pts, radii, n - 1, radial).shade((x, y, z) => mix(colA, colB, clamp(Math.hypot(x - a[0], y - a[1], z - a[2]) / len, 0, 1) ** 1.3)).pbr(0.42);
}

/** a barnacle: ribbed cone with a crater, base at the origin, opening +Y, radius 1 */
function barnacleGeo() {
  return cached('barnacle', () => new THREE.LatheGeometry([[1, -0.15], [0.96, 0.1], [0.72, 0.6], [0.46, 1.0], [0.36, 1.08], [0.27, 1.0], [0.2, 0.7]].map(([r, y]) => new THREE.Vector2(r, y)), 9));
}
function barnacle(r, p, n, col = 0xb9b29c) {
  return aim(H.geo(barnacleGeo()).shade((x, y, z) => (y > 0.75 && Math.hypot(x, z) < 0.36 ? 0x5a5446 : Math.sin(Math.atan2(z, x) * 9) > 0.3 ? mix(col, 0x7a705a, 0.5) : null)).scale(r, r * (0.8 + rnd(Math.round(r * 9973), 2) * 0.5), r), p, n).color(col).pbr(0.9);
}
/** point on a Catmull-Rom spline through P at parameter u (0 .. P.length - 1) */
function crEval(P, u, o) {
  const n = P.length - 1, i = Math.min(n - 1, Math.max(0, Math.floor(u))), f = u - i;
  const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(n, i + 2)];
  for (let k = 0; k < 3; k++) o[k] = 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * f + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * f * f + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * f * f * f);
  return o;
}
/** a kelp-like ribbon along a path: ruffled edges, a raised midrib. width(s) for s = 0..1, out = the side the blade faces */
function ribbonGeo(pts, width, out, ruffle = 0.35, rings = 14) {
  const pos = [], idx = [], c = [0, 0, 0], d = [0, 0, 0];
  for (let i = 0; i <= rings; i++) {
    const s = i / rings, u = s * (pts.length - 1);
    crEval(pts, u, c); crEval(pts, Math.min(pts.length - 1, u + 0.05), d);
    let tx = d[0] - c[0], ty = d[1] - c[1], tz = d[2] - c[2]; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    let bx = ty * out[2] - tz * out[1], by = tz * out[0] - tx * out[2], bz = tx * out[1] - ty * out[0]; const bl = Math.hypot(bx, by, bz) || 1; bx /= bl; by /= bl; bz /= bl;
    const nx = by * tz - bz * ty, ny = bz * tx - bx * tz, nz = bx * ty - by * tx, w = width(s), r = Math.sin(s * 19 + pts[0][0] * 40) * ruffle * w;
    pos.push(c[0] - bx * w + nx * r, c[1] - by * w + ny * r, c[2] - bz * w + nz * r, c[0] + nx * w * 0.25, c[1] + ny * w * 0.25, c[2] + nz * w * 0.25, c[0] + bx * w - nx * r, c[1] + by * w - ny * r, c[2] + bz * w - nz * r);
    if (i < rings) for (let k = 0; k < 2; k++) { const a = i * 3 + k, b = a + 3; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// ---------- bodies that follow a curve ----------
const _q = new THREE.Quaternion(), _qp = new THREE.Quaternion(), _qi = new THREE.Quaternion(), _eu = new THREE.Euler(), _v = [0, 0, 0];
function newLay(n) { return { pos: [0, 0, 0], quats: Array.from({ length: n }, () => new THREE.Quaternion()), abs: Array.from({ length: n }, () => new THREE.Quaternion()) }; }
/**
 * Lay a chain of rigid segments (each running down its own -Z) along a curve. f(p, out) writes the point of the
 * curve at distance-parameter p, growing toward the tail. Fills lay.pos (joint 0), lay.quats (each segment's
 * rotation relative to the one before) and lay.abs (in creature space). The dorsal side stays up; roll(i) banks.
 */
function layChain(f, L, lay, roll) {
  let p = 0;
  f(0, _v);
  let px = _v[0], py = _v[1], pz = _v[2];
  lay.pos[0] = px; lay.pos[1] = py; lay.pos[2] = pz;
  _qp.identity();
  for (let i = 0; i < L.length; i++) {
    let q = p + L[i], dx = 0, dy = 0, dz = -1, d = 1;
    for (let it = 0; it < 4; it++) {
      f(q, _v); dx = _v[0] - px; dy = _v[1] - py; dz = _v[2] - pz; d = Math.hypot(dx, dy, dz) || 1e-6;
      if (it < 3) q = p + (q - p) * L[i] / d;
    }
    dx /= d; dy /= d; dz /= d;
    _eu.set(Math.asin(clamp(dy, -1, 1)), Math.atan2(-dx, -dz), roll ? roll(i) : 0, 'YXZ');
    _q.setFromEuler(_eu);
    lay.abs[i].copy(_q);
    lay.quats[i].copy(_qi.copy(_qp).invert().multiply(_q));
    _qp.copy(_q);
    px += dx * L[i]; py += dy * L[i]; pz += dz * L[i]; p = q;
  }
  return lay;
}
function eulerDeg(q) { _eu.setFromQuaternion(q, 'XYZ'); return [_eu.x / DEG, _eu.y / DEG, _eu.z / DEG]; }
function poseChain(segs, lay) {
  if (!segs || !segs.length) return;
  segs[0].position.set(lay.pos[0], lay.pos[1], lay.pos[2]);
  for (let i = 0; i < segs.length; i++) segs[i].quaternion.copy(lay.quats[i]);
}


// ---------- long bodies laid along a traced path ----------
/** a reusable buffer for a path of length `len`, sampled every `step` */
function newPath(len, step = 0.02) { const n = Math.ceil(len / step) + 3; return { step, n, x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n) }; }
/**
 * Trace a path back from the head joint `at` = [x, y, z, yaw]: at distance p behind the head it turns by yaw(p)
 * radians per unit and slopes down by pitch(p) radians. level = [p, y] lifts or sinks the whole path so that it
 * passes height y at distance p (so a body that rears its neck keeps its coils on the water).
 */
function trace(T, at, yaw, pitch, level) {
  let x = at[0], y = at[1], z = at[2], psi = at[3] || 0;
  for (let i = 0; i < T.n; i++) {
    const p = i * T.step, ph = pitch(p);
    T.x[i] = x; T.y[i] = y; T.z[i] = z;
    psi += fin0(yaw(p)) * T.step;
    const c = Math.cos(ph);
    x -= Math.sin(psi) * c * T.step; y -= Math.sin(ph) * T.step; z -= Math.cos(psi) * c * T.step;
  }
  if (level) {
    const i = clamp(Math.round(level[0] / T.step), 0, T.n - 1), d = level[1] - T.y[i];
    for (let k = 0; k < T.n; k++) T.y[k] += d;
  }
  return T;
}
function pathAt(T, p, o) {
  const f = clamp(p / T.step, 0, T.n - 1.001), i = Math.floor(f), k = f - i;
  o[0] = lerp(T.x[i], T.x[i + 1], k); o[1] = lerp(T.y[i], T.y[i + 1], k); o[2] = lerp(T.z[i], T.z[i + 1], k);
  return o;
}
/** n segment lengths summing to total, in proportion to w(u) for u = 0..1 */
function lens(total, n, w) { const ws = Array.from({ length: n }, (_, i) => w(n > 1 ? i / (n - 1) : 0)); const s = ws.reduce((a, b) => a + b, 0); return ws.map((v) => (v * total) / s); }
/**
 * A long body cut into a head (tip .. 0) and a chain of segments down -Z: the first segment is the rig's body,
 * the rest its tail. TAB is authored straight, with y = 0 along the axis behind the head.
 */
function serpent(TAB, tip, Ls, sk, o = {}) {
  const segs = [['head', tip, 0]];
  let z = 0;
  Ls.forEach((L, i) => { segs.push([i ? `tail${i - 1}` : 'body', z, z - L]); z -= L; });
  const K = carcass(TAB, segs, 'body', sk, { pivot: 0, ...o });
  K.Ls = Ls;
  return K;
}
/** the carcass nodes with the chain laid along `lay` (traced on T) for the rest pose; the head looks along the path */
function serpentNodes(K, lay, n2, T, hx = 0) {
  const nodes = K.nodes(n2);
  for (const nd of nodes) {
    if (nd.name === 'body') { nd.pos = lay.pos.slice(); nd.rot = eulerDeg(lay.quats[0]); }
    else if (/^tail\d+$/.test(nd.name)) nd.rot = eulerDeg(lay.quats[+nd.name.slice(4) + 1]);
    else if (nd.name === 'head') nd.rot = eulerDeg(headQuat(_hq, T, lay, hx * DEG, 0, 0));
  }
  return nodes;
}
const _hq = new THREE.Quaternion(), _hq2 = new THREE.Quaternion(), _he = new THREE.Euler(), _h0 = [0, 0, 0], _h1 = [0, 0, 0];
/** the head's turn relative to the first segment so that it looks along the start of the path, then turned by (x, y, z) */
function headQuat(out, T, lay, x = 0, y = 0, z = 0) {
  pathAt(T, 0, _h0); pathAt(T, 0.04, _h1);
  const dx = _h1[0] - _h0[0], dy = _h1[1] - _h0[1], dz = _h1[2] - _h0[2], d = Math.hypot(dx, dy, dz) || 1;
  _he.set(Math.asin(clamp(dy / d, -1, 1)), Math.atan2(-dx / d, -dz / d), 0, 'YXZ');
  out.copy(lay.abs[0]).invert().multiply(_hq2.setFromEuler(_he));
  return out.multiply(_hq2.setFromEuler(_he.set(x, y, z, 'XYZ')));
}
/** lay the chain along T and turn the head to look along it, then by (hx, hy, hz) radians */
function laySerpent(rig, T, lay, Ls, hx = 0, hy = 0, hz = 0) {
  layChain((p, o) => pathAt(T, p, o), Ls, lay);
  const segs = [rig.body, ...(rig.tail || [])];
  if (segs.every(Boolean)) poseChain(segs, lay);
  if (rig.head) headQuat(rig.head.quaternion, T, lay, hx, hy, hz);
}
/** a dorsal / anal membrane along the segments of K between z0 and z1 (straight space) */
function strip(K, z0, z1, base, top, colA, colB, o = {}) {
  for (const [n, a0, a1] of K.segs) {
    const hi = Math.min(z0, a0 + 0.01), lo = Math.max(z1, a1 - 0.01);
    if (hi - lo < 0.01) continue;
    K.hard[n].push(finStrip(hi, lo, base, top, colA, colB, o).pbr(o.rough ?? 0.4, o.metal ?? 0));
  }
}
/** a strand of weed or a streamer: a ribbon through pts, wide at the root, shaded root -> tip */
function streamer(pts, w0, w1, out, colA, colB, ruffle = 0.3, rings = 12) {
  const a = pts[0], b = pts[pts.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1;
  return H.geo(ribbonGeo(pts, (s) => lerp(w0, w1, s) * (0.6 + 0.4 * Math.sin(Math.min(1, s * 4) * PI / 2)), out, ruffle, rings))
    .shade((x, y, z) => mix(colA, colB, clamp(Math.hypot(x - a[0], y - a[1], z - a[2]) / L, 0, 1) ** 1.2));
}
/** a whisker / barbel: a tapering tube through pts */
function whisker(pts, r0, col, colTip = col, seg = 14) {
  const a = pts[0], radii = pts.map((_, i) => r0 * Math.pow(1 - i / pts.length, 0.9) + 0.0008);
  return H.tube(pts, radii, seg, 5).shade((x, y, z) => mix(col, colTip, clamp(Math.hypot(x - a[0], y - a[1], z - a[2]) / 0.4, 0, 1))).pbr(0.45);
}
const octaGeo = () => cached('octa', () => new THREE.OctahedronGeometry(1, 0));

// templates with a finishing step run once on the template (the mirage's own material)
function riggedWith(def, build, post) {
  def = def && typeof def === 'object' ? def : {};
  const detail = getDetail();
  if (detail !== cachedDetail) { templates.clear(); cachedDetail = detail; }
  const size = num(def.size, 1) > 0 ? num(def.size, 1) : 1;
  const key = `${build.name}:${def.id || def.model}:${def.color}:${size}`;
  let tpl = templates.get(key);
  if (!tpl) { tpl = assemble(build(def), size); post(tpl); templates.set(key, tpl); }
  return cloneRigged(tpl);
}

// =====================================================================================

// =====================================================================================
// WRECK-WYRM: the Sundering Rite's sea-beast. A long dark-red serpent that has grown through the ribs of a burnt-out
// ship: charred frames, a stump of mast and a trailing chain are caught round its body, and its mouth glows
// =====================================================================================
const WRECK = { len: 3.3, tip: 0.44, n: 13 };
WRECK.Ls = lens(WRECK.len, WRECK.n, (u) => 0.85 + 0.3 * Math.sin(u * PI));
WRECK.T = newPath(WRECK.len + 0.3); WRECK.lay = newLay(WRECK.n);
function wreckPath(t, phase, lunge = 0) {
  const w = t * 1.5 + phase;
  return trace(WRECK.T, [0, 0, 1.05 + lunge * 0.12, Math.sin(t * 0.6 + phase) * 0.12],
    (p) => Math.sin(p * 2.5 - w) * (0.9 + 0.9 * smooth(p / 2.2)) * smooth((p - 0.25) / 0.4),
    (p) => (0.62 + lunge * 0.22) * (smooth(p / 0.12) - smooth((p - 0.36) / 0.45)) + Math.sin(p * 3.4 - w * 0.4 + 0.6) * 0.3 * smooth((p - 0.8) / 0.5) * (1 - smooth((p - 2.7) / 0.4)),
    [1.25, 0.03]);
}
function wreckWyrmDesc(def) {
  const base = num(def.color, 0x5a1a14), red = tone(base, 0, 0.08, 0.04), back = mix(base, 0x140a0c, 0.55), belly = 0xa85a2e, ember = 0xff5a1a, hot = 0xffa040;
  const char = 0x15110f, charLt = 0x3a332e, iron = 0x24201e, tooth = 0xe8dcc0, wet = 0.36;
  const TAB = [
    { z: 0.44, w: 0.03, h: 0.028, y: -0.008 }, { z: 0.41, w: 0.05, h: 0.042, y: -0.004 }, { z: 0.32, w: 0.068, h: 0.056, y: 0 }, { z: 0.22, w: 0.085, h: 0.07, y: 0.008 },
    { z: 0.15, w: 0.11, h: 0.092, y: 0.02 }, { z: 0.06, w: 0.125, h: 0.105, y: 0.016 }, { z: 0.0, w: 0.11, h: 0.11, y: 0 }, { z: -0.3, w: 0.105, h: 0.125, y: 0 },
    { z: -1.1, w: 0.115, h: 0.14, y: 0 }, { z: -2.0, w: 0.085, h: 0.11, y: 0 }, { z: -2.8, w: 0.045, h: 0.07, y: 0 }, { z: -3.15, w: 0.02, h: 0.035, y: 0 }, { z: -WRECK.len, w: 0.008, h: 0.012, y: 0 },
  ];
  const sk = (p, part) => p.color(part === 'top' ? back : part === 'bottom' ? belly : red).pbr(wet).bump(0.006, 30, 'scales').tint(0.14, 12);
  const K = serpent(TAB, WRECK.tip, WRECK.Ls, sk, { core: red });
  const { at, prims, hard } = K;
  // ---- the head: a heavy brow, a ridged snout, a frill of charred spines behind the skull ----
  prims.head.push(
    ...S.mirrorX([
      sk(S.ellipsoid(0.05, 0.05, 0.075).at(0.07, 0.01, 0.1).blend(0.04), 'core'),
      sk(S.capsule([0.03, 0.062, 0.3], [0.06, 0.1, 0.13], 0.016, 0.03).blend(0.03), 'top'),
      sk(S.capsule([0.06, 0.1, 0.14], [0.085, 0.11, 0.02], 0.028, 0.02).blend(0.03), 'top'),
    ]),
    sk(S.capsule([0, 0.04, 0.4], [0, 0.09, 0.2], 0.018, 0.03).blend(0.03), 'top'),
  );
  const headHull = prims.head.slice();
  prims.head.push(...S.mirrorX([S.sphere(0.008).at(0.016, 0.022, 0.43).color(0x000000).paint(0.003, -0.004)]));
  K.stripe(0.36, -3.1, 0, (z) => at(z).h * 0.5, (p) => p.color(back).pbr(wet).paint(0.02, 0), 0.14);
  K.belly((z) => at(z).y - at(z).h * 0.45, belly, 0.02, wet);
  // seams of fire between the belly plates and along the flanks
  K.stripe(-0.1, -3.0, 118, (z) => at(z).h * 0.06, (p) => p.color(ember).glow(1.1).paint(0.005, -0.003), 0.14);
  for (let z = -0.15; z > -3.0; z -= 0.16) { const q = at(z), n = K.nodeOf(z); prims[n].push(S.box(q.w * 1.5, 0.014, 0.012, 0.003).at(0, q.y - q.h * 0.97, z).color(ember).glow(0.9).paint(0.006, -0.004)); }
  K.dapple({ n: 90, z0: -0.1, z1: -3.0, th0: 20, th1: 100, r0: 0.012, r1: 0.03, seed: 41, wref: 0.11, make: (p) => p.color(mix(base, 0x0c0608, 0.6)).pbr(wet).paint(0.006, 0) });
  eyes(K, 'head', surfer(headHull), 0.2, 0.062, 0.018, { iris: 0xffb020, rim: 0x8a2a08, white: 0xff8a20, pupilDeg: 14, irisDeg: 58, rough: 0.06, glow: 1.2, shape: 'slit' }, { socket: 0x080404, yaw: 56, pitch: -8 });
  // ---- jaws: the whole mouth alight ----
  const JW = addJaw(K, 'head', { tip: WRECK.tip, hinge: 0.09, yT: -0.014, yH: -0.034, mouth: ember, sk, palate: 0.026, tongue: 0.012, tongueCol: hot, back: 0.04, belly, bellyLine: (z) => at(z).y - at(z).h * 0.3, wet, jawTip: WRECK.tip - 0.016 });
  const sfH = surfer(headHull), sfJ = surfer(JW.jawHull);
  hard.head.push(H.sphere(1, 10).scale(0.05, 0.022, 0.12).at(0, -0.012, 0.2).color(hot).pbr(0.6).glow(1.7));
  teeth(hard.head, sfH, { z0: 0.14, z1: 0.42, n: 8, mY: JW.mY, up: 1, r: 0.0065, len: (i) => (i === 6 ? 0.055 : i % 2 ? 0.03 : 0.02), col: tooth, hook: 0.3, rake: 8, splay: 10, inset: 0.5 });
  const jawHard = [H.sphere(1, 10).scale(0.045, 0.012, 0.1).at(0, -0.045, 0.2).color(ember).pbr(0.6).glow(1.5)];
  teeth(jawHard, sfJ, { z0: 0.15, z1: 0.41, n: 7, mY: JW.mY, up: -1, r: 0.0065, len: (i) => (i === 5 ? 0.05 : i % 2 ? 0.028 : 0.018), col: tooth, hook: 0.3, rake: -8, splay: 10, inset: 0.5 });
  // horns swept back like burnt spars, a frill of spines down the neck
  hard.head.push(...H.mirrorX([
    horn([[0.07, 0.1, 0.1], [0.11, 0.16, 0.0], [0.13, 0.2, -0.12], [0.12, 0.2, -0.26]], 0.028, 0.006, charLt, char, 7),
    horn([[0.1, 0.05, 0.06], [0.16, 0.07, -0.02], [0.19, 0.07, -0.12]], 0.018, 0.004, charLt, char, 5).lod(1),
  ]));
  for (const [n, z0, z1] of K.segs) {
    const a = Math.min(z0, 0.06), b = Math.max(z1, -0.72);
    if (a - b < 0.02) continue;
    const m = Math.max(1, Math.round((a - b) / 0.075));
    for (let i = 0; i < m; i++) { const z = lerp(a, b, (i + 0.5) / m), q = at(z), k = 1 - smooth((-z - 0.1) / 0.62) * 0.6; hard[n].push(aim(spike(0.13 * k, 0.02, 0.35, 5, 0.5), [0, q.y + q.h * 0.92, z], [0, 1, -0.75], 0).shade((x, y) => (y > 0.6 ? ember : null)).color(char).pbr(0.7).lod(i % 2 ? 1 : 2)); }
  }
  // ---- the wreck: charred frames hooped round the body, a run of keel and strakes, a mast stump, a trailing chain ----
  const charShade = (seed) => (x, y, z) => mix(char, charLt, clamp(noise3(x * 14 + seed, y * 14, z * 14) * 1.3 - 0.35, 0, 1));
  const Z0 = -0.72, Z1 = -1.86;
  let ri = 0;
  for (let z = Z0 - 0.05; z > Z1; z -= 0.15, ri++) {
    // a frame: a U of charred oak under the body, its futtocks standing up past the back like a rib cage (some snapped short)
    const q = at(z), n = K.nodeOf(z), rx = q.w * 2.0, ry = q.h * 1.8, upL = 0.06 + rnd(ri, 61) * (ri % 3 === 1 ? 0.06 : 0.3), upR = 0.06 + rnd(ri, 62) * (ri % 4 === 2 ? 0.05 : 0.3), pts = [];
    pts.push([rx * 0.93, q.y + upR, z]);
    for (let k = 0; k <= 8; k++) { const th = lerp(86, 274, k / 8) * DEG; pts.push([Math.sin(th) * rx, q.y - 0.02 + Math.cos(th) * ry, z + Math.sin(k * 1.3 + ri) * 0.006]); }
    pts.push([-rx * 0.93, q.y + upL, z]);
    const rib = H.tube(pts, 0.027, 10, 5).shade(charShade(ri)).color(char).pbr(0.92);
    hard[n].push(ri % 2 ? rib.lod(2) : rib);
    for (const end of [pts[0], pts[10]]) if (rnd(ri, end[0] > 0 ? 63 : 64) > 0.4) hard[n].push(H.box(0.04, 0.04, 0.04, 0.008).at(end[0], end[1] + 0.01, end[2]).color(ember).pbr(0.7).glow(1.2).lod(1));
  }
  for (const [n, z0, z1] of K.segs) {
    const a = Math.min(z0, Z0), b = Math.max(z1, Z1), L = a - b, zm = (a + b) / 2;
    if (L < 0.06) continue;
    const q = at(zm);
    hard[n].push(H.box(0.06, 0.055, L - 0.012, 0.01).at(0, q.y - 0.02 - q.h * 1.8, zm).shade(charShade(zm * 9)).color(char).pbr(0.92));
    for (const sd of [-1, 1]) for (const [th, wd] of [[138, 0.095], [110, 0.09], [84, 0.08]]) {
      if (rnd(Math.round(zm * 100) + th, sd + 70) < 0.42) continue;
      const t = th * DEG, len = L * (0.55 + 0.4 * rnd(Math.round(zm * 100), th + sd));
      hard[n].push(H.box(0.016, wd, len, 0.004).rot(0, 0, sd * (th - 90)).at(sd * Math.sin(t) * q.w * 2.12, q.y - 0.02 + Math.cos(t) * q.h * 1.92, zm + (rnd(th, sd + 5) - 0.5) * (L - len)).shade(charShade(th + sd)).color(char).pbr(0.92).lod(th === 110 ? 2 : 1));
    }
  }
  { // the mast stump with a broken yard and a rag of burnt sail, stepped on the keel beside the body
    const z = -1.08, q = at(z), n = K.nodeOf(z), mx = q.w * 1.3, y0 = q.y - q.h * 1.75, mh = 1.08;
    const mast = [
      H.cyl(0.036, 0.05, mh, 7).at(0, mh / 2, 0).shade(charShade(3)).color(char).pbr(0.92),
      spike(0.13, 0.036, 0.5, 5).at(0, mh, 0).color(char).pbr(0.9),
      spike(0.07, 0.016, -0.6, 4).at(0.012, mh - 0.01, 0.008).color(charLt).pbr(0.9).lod(1),
      H.box(0.62, 0.034, 0.034, 0.006).rot(0, 12, -14).at(0.03, mh - 0.17, 0).shade(charShade(5)).color(char).pbr(0.92),
      H.torus(0.045, 0.012, 10, 5).rot(90, 0, 0).at(0, mh - 0.3, 0).color(iron).pbr(0.6, 0.7),
      H.sheet(0.4, 0.42, 6, 6, (u, v) => [0, -v * 0.03 * Math.sin(u * 9), 0.04 * Math.sin(u * 5 + v * 4) * v]).shade((x, y) => (y < -0.1 - 0.08 * Math.sin(x * 30) ? char : null)).rot(0, 12, -14).at(0.08, mh - 0.4, 0.014).color(0x7a1a12).pbr(0.95),
    ];
    hard[n].push(...place(mast, -7, 0, -9, mx, y0, z));
    // the chain: caught on a frame, trailing back and down into the water
    const zc = -1.62, qc = at(zc), nc = K.nodeOf(zc), links = [];
    for (let i = 0; i < 11; i++) { const f = i / 10; links.push(H.torus(0.026, 0.0075, 8, 5).scale(1, 1.45, 1).rot(90 - 60 * f, i % 2 ? 90 : 0, 0).at(-qc.w * 1.9 - 0.02 * f, qc.y + qc.h * 0.9 - 0.02 - 0.34 * f * f, zc - 0.055 * i).color(iron).pbr(0.55, 0.75).lod(i % 2 ? 1 : 2)); }
    hard[nc].push(...links);
  }
  // ---- fins: a ragged black crest down the tail ----
  const finH = (z) => 0.085 * smooth((-1.95 - z) / 0.3) * (1 - smooth((-3.0 - z) / 0.25)) * (0.75 + 0.25 * Math.sin(z * 31));
  strip(K, -1.95, -3.2, (z) => at(z).h - 0.02, (z) => at(z).h + finH(z), mix(back, red, 0.3), 0x0c0808, { step: 0.03, rows: 3 });
  strip(K, -2.1, -3.2, (z) => -at(z).h + 0.02, (z) => -at(z).h - 0.05 * smooth((-2.1 - z) / 0.3) * (1 - smooth((-3.0 - z) / 0.25)), mix(belly, red, 0.5), back, { step: 0.04, rows: 2 });
  const lay = layChain((p, o) => pathAt(wreckPath(0, 0), p, o), WRECK.Ls, WRECK.lay);
  const nodes = serpentNodes(K, lay, { detail: { default: 0.5, head: 0.85, body: 0.6 } }, WRECK.T);
  nodes.push(JW.node(jawHard, 14, 0.9));
  return { kind: 'wreckWyrm', nodes };
}
function animWreckWyrm(model, ctx) {
  const rig = model?.userData?.rig; if (!rig) return;
  const t = fin0(ctx?.t), phase = fin0(ctx?.phase);
  // it drags its wreck along in slow heaves; now and then it rears, gapes and breathes out its fire
  const c = frac(t * 0.16 + phase * 0.23), lunge = pulse(c, 0.0, 0.3), roar = pulse(c, 0.08, 0.36);
  wreckPath(t, phase, lunge);
  laySerpent(rig, WRECK.T, WRECK.lay, WRECK.Ls, -lunge * 0.22 + Math.sin(t * 1.1 + phase) * 0.04, Math.sin(t * 0.7 + phase) * 0.1 + Math.sin(t * 9 + phase) * 0.03 * roar, 0);
  R(rig.jaw, 0.1 + roar * 0.6 + Math.max(0, Math.sin(t * 1.7 + phase)) * 0.07);
}

// =====================================================================================
// TIDE-ELDER: the Equinox Circle's ancient. A long-necked sea beast, grey-green and barnacled, with weed and a few
// small standing stones growing along its back as if it were a reef; pale underside, calm dark eyes
// =====================================================================================
function tideElderDesc(def) {
  const base = num(def.color, 0x5a7a6a), back = mix(base, 0x26342e, 0.5), lite = tone(base, 0, 0.02, 0.08), belly = 0xdcd8c4, weed = 0x3a6a34, weedLt = 0x7a9a44, stone = 0x74766e, moss = 0x4a6a34, mouth = 0x7a4a4e, wet = 0.38;
  const CY = -0.06, HO = 0.36;
  const TAB = [
    { z: 1.42 + HO, w: 0.032, h: 0.028, y: CY - 0.004 }, { z: 1.38 + HO, w: 0.058, h: 0.046, y: CY }, { z: 1.28 + HO, w: 0.084, h: 0.064, y: CY + 0.004 }, { z: 1.18 + HO, w: 0.094, h: 0.08, y: CY + 0.008 },
    { z: 1.08 + HO, w: 0.076, h: 0.074, y: CY }, { z: 1.2, w: 0.07, h: 0.074, y: CY }, { z: 0.9, w: 0.08, h: 0.086, y: CY }, { z: 0.62, w: 0.105, h: 0.11, y: CY },
    { z: 0.46, w: 0.16, h: 0.15, y: CY }, { z: 0.3, w: 0.27, h: 0.21, y: CY }, { z: 0.08, w: 0.37, h: 0.27, y: CY }, { z: -0.16, w: 0.38, h: 0.28, y: CY }, { z: -0.4, w: 0.3, h: 0.23, y: CY },
    { z: -0.62, w: 0.17, h: 0.15, y: CY + 0.01 }, { z: -0.85, w: 0.095, h: 0.09, y: CY + 0.02 }, { z: -1.05, w: 0.05, h: 0.052, y: CY + 0.02 }, { z: -1.2, w: 0.018, h: 0.022, y: CY + 0.02 },
  ];
  const sk = (p, part) => p.color(part === 'top' ? back : part === 'bottom' ? belly : base).pbr(wet).bump(0.004, 22).tint(0.14, 8);
  const HZ = 1.1 + HO;
  const NK = 7, nz = (i) => lerp(HZ, 0.46, i / NK);
  const K = carcass(TAB, [['head', 1.42 + HO, HZ], ...Array.from({ length: NK }, (_, i) => [`neck${i}`, nz(i), nz(i + 1)]), ['body', 0.46, -0.48], ['tail0', -0.48, -0.72], ['tail1', -0.72, -0.96], ['tail2', -0.96, -1.2]], 'body', sk, { pivot: 0.0, core: base });
  const { at, skin, prims, hard } = K;
  // ---- the head: small, blunt and mild, with a domed brow ----
  prims.head.push(
    ...S.mirrorX([sk(S.ellipsoid(0.04, 0.034, 0.06).at(0.05, CY + 0.055, 1.2 + HO).blend(0.035), 'top')]),
    sk(S.ellipsoid(0.06, 0.04, 0.08).at(0, CY + 0.06, 1.2 + HO).blend(0.04), 'top'),
  );
  const headHull = prims.head.slice();
  prims.head.push(...S.mirrorX([S.sphere(0.006).at(0.022, CY + 0.03, 1.4 + HO).color(0x101412).paint(0.003, -0.003)]));
  // ---- hide: dark along the spine, pale beneath, old scars and blotches of lichen-grey ----
  K.stripe(1.3 + HO, -1.1, 0, (z) => at(z).h * 0.5, (p) => p.color(back).pbr(wet).paint(0.03, 0), 0.12);
  K.belly((z) => at(z).y - at(z).h * 0.35, belly, 0.035, wet);
  K.dapple({ n: 110, z0: 1.3, z1: -1.0, th0: 15, th1: 100, r0: 0.012, r1: 0.04, seed: 23, wref: 0.25, make: (p, i) => p.color(i % 3 ? mix(base, 0x1e2a26, 0.5) : mix(lite, 0xb8c0a8, 0.5)).pbr(wet).paint(0.008, 0) });
  for (const th of [150, 163, 176]) K.stripe(0.4, -0.45, th, 0.007, (p) => p.color(mix(belly, 0x9a927a, 0.5)).pbr(wet).paint(0.004, -0.003), 0.12);
  eyes(K, 'head', surfer(headHull), 1.22 + HO, CY + 0.045, 0.02, { iris: 0x2a221a, rim: 0x5a4a2a, white: 0x3a3226, pupilDeg: 24, irisDeg: 62, rough: 0.04 }, { socket: 0x1a1e1a, yaw: 72 });
  prims.head.push(...S.mirrorX([sk(S.capsule([0.07, CY + 0.07, 1.27 + HO], [0.082, CY + 0.075, 1.18 + HO], 0.01, 0.013).blend(0.014), 'top')]));
  const JW = addJaw(K, 'head', { tip: 1.42 + HO, hinge: 1.16 + HO, yT: CY - 0.008, yH: CY - 0.02, mouth, sk, palate: 0.016, tongue: 0.008, back: 0.03, belly, bellyLine: (z) => at(z).y - at(z).h * 0.3, wet, jawTip: 1.405 + HO });
  const jawHard = [];
  teeth(hard.head, surfer(headHull), { z0: 1.24 + HO, z1: 1.4 + HO, n: 6, mY: JW.mY, up: 1, r: 0.0035, len: 0.012, col: 0xe8e2d0, hook: 0.1, rake: 4, splay: 4, inset: 0.6, lod: 0 });
  // ---- the reef on its back: a crust of rock, standing stones, barnacles, weed ----
  const rock = (p) => p.color(stone).pbr(0.92).bump(0.01, 26, 'rock').tint(0.2, 7);
  for (const [z, th, r, hgt] of [[0.14, 0, 0.13, 0.05], [-0.1, 14, 0.15, 0.06], [-0.3, -10, 0.11, 0.045], [0.0, -32, 0.1, 0.04], [0.2, 30, 0.09, 0.035], [-0.2, 38, 0.09, 0.035], [0.33, -8, 0.07, 0.03]]) {
    const q = skin(z, th); prims.body.push(rock(S.ellipsoid(r, hgt, r * 1.15).at(q.p[0], q.p[1] + hgt * 0.2, q.p[2]).blend(0.03)));
  }
  const sfB = surfer(prims.body.slice());
  const top = (x, z) => sfB([x, 0.9, z], [0, -1, 0]);
  const stoneShade = (seed) => (px, py, pz, nx, ny) => (ny > 0.6 || noise3(px * 22 + seed, py * 22, pz * 22) > 0.7 ? moss : mix(stone, 0x4e524c, clamp(noise3(px * 9 + seed, py * 30, pz * 9) * 1.2 - 0.2, 0, 1)));
  const menhir = (x, z, h, w, lean, yaw, seed) => { const p = top(x, z); return H.cyl(w * 0.4, w * 0.58, h, 5).scale(1, 1, 0.58).at(0, h * 0.46, 0).rot(lean, yaw, lean * 0.6).at(p[0], p[1] - 0.012, p[2]).shade(stoneShade(seed)).color(stone).pbr(0.95); };
  // a trilithon amidships, and single stones leaning fore and aft
  hard.body.push(menhir(-0.085, -0.06, 0.25, 0.1, 0, 90, 1), menhir(0.085, -0.06, 0.25, 0.1, 0, 90, 2), menhir(0.0, 0.2, 0.2, 0.09, 6, 80, 3), menhir(-0.04, -0.31, 0.19, 0.085, -8, 100, 4), menhir(0.16, 0.12, 0.13, 0.07, 10, 60, 5), menhir(-0.17, 0.1, 0.11, 0.06, -6, 110, 6));
  { const p = top(0, -0.06); hard.body.push(H.box(0.3, 0.055, 0.075, 0.016).at(0, p[1] + 0.245, -0.06).shade(stoneShade(9)).color(stone).pbr(0.95)); }
  for (const [x, z, r] of [[0.02, 0.05, 0.1], [-0.06, -0.2, 0.09], [0.1, -0.18, 0.07], [-0.12, 0.16, 0.07]]) { const p = top(x, z); prims.body.push(S.ellipsoid(r, 0.03, r).at(p[0], p[1], p[2]).color(moss).pbr(0.95).paint(0.03, 0)); }
  for (let i = 0; i < 26; i++) {
    const z = lerp(0.42, -0.6, rnd(i, 81)), th = (rnd(i, 82) - 0.5) * 150, q = skin(z, th), r = 0.011 + rnd(i, 83) * 0.014;
    hard[K.nodeOf(z)].push(barnacle(r, [q.p[0], q.p[1] - r * 0.2, q.p[2]], [q.n[0], q.n[1] + 0.3, 0]).lod(r > 0.018 ? 2 : 1));
  }
  for (let i = 0; i < 6; i++) { const z = lerp(1.0, 0.5, i / 5), th = (i % 2 ? 1 : -1) * (30 + rnd(i, 85) * 40), q = skin(z, th), r = 0.008 + rnd(i, 86) * 0.006; hard[K.nodeOf(z)].push(barnacle(r, [q.p[0], q.p[1] - r * 0.2, q.p[2]], [q.n[0], q.n[1], 0]).lod(1)); }
  for (let i = 0; i < 14; i++) {
    const z = lerp(0.38, -0.45, rnd(i, 91)), sd = i % 2 ? 1 : -1, th = sd * (24 + rnd(i, 92) * 50), q = skin(z, th), L = 0.16 + rnd(i, 93) * 0.2, dz = -0.05 - rnd(i, 94) * 0.08;
    const pts = [q.p, [q.p[0] + q.n[0] * 0.03 + sd * 0.03, q.p[1] - L * 0.3, z + dz * 0.4], [q.p[0] + sd * (0.07 + L * 0.2), q.p[1] - L * 0.7, z + dz * 0.8], [q.p[0] + sd * (0.09 + L * 0.3), q.p[1] - L, z + dz]];
    hard.body.push(streamer(pts, 0.022 + rnd(i, 95) * 0.014, 0.006, [sd * 0.8, 0.5, 0.2], i % 3 ? weed : weedLt, i % 3 ? weedLt : 0xb8b060, 0.5, 8).pbr(0.5).lod(i % 2 ? 1 : 2));
  }
  for (let i = 0; i < 9; i++) { const x = (rnd(i, 71) - 0.5) * 0.4, z = lerp(0.3, -0.36, rnd(i, 72)), p = top(x, z); hard.body.push(H.sphere(1, 7).scale(0.035 + rnd(i, 73) * 0.03, 0.02, 0.035 + rnd(i, 74) * 0.03).at(p[0], p[1] + 0.004, p[2]).color(i % 2 ? moss : 0x5a7a3a).pbr(0.95).lod(1)); }
  // ---- flippers: four long paddles, and a small fluke on the tail ----
  const flipper = (sd, sp, ch) => [fin({ span: sp, chord: ch, peak: 0.35, root: 0.6, tip: 0.3, pw: 1.15, sweep: 0.5, curve: 1.4, thick: 0.13, rows: 9 }).shade((x, y) => mix(x * sd > 0 ? belly : mix(base, back, 0.4), back, clamp(y / sp, 0, 1) ** 2 * 0.5)).pbr(wet)];
  const fluke = (sd) => place([fin({ span: 0.14, chord: 0.11, peak: 0.3, root: 0.7, tip: 0.3, pw: 1.0, sweep: 0.6, curve: 1.5, thick: 0.12, rows: 6 }).shade((x, y) => mix(base, back, clamp(y / 0.14, 0, 1))).pbr(wet)], 0, 0, sd * -90, 0, at(-1.12).y, -1.1);
  hard.tail2.push(...fluke(1), ...fluke(-1));
  const nodes = K.nodes({ detail: { default: 0.5, head: 1.05, body: 0.42, neck0: 0.7, neck1: 0.6 }, minRes: Object.fromEntries(Array.from({ length: NK }, (_, i) => [`neck${i}`, 40]).concat([['head', 44], ['tail1', 36], ['tail2', 44]])), rot: { neck6: [-17, 0, 0], neck5: [-16, 0, 0], neck4: [-15, 0, 0], neck3: [-13, 0, 0], neck2: [-10, 0, 0], neck1: [-7, 0, 0], neck0: [-4, 0, 0], head: [68, 0, 0] } });
  nodes.push(JW.node(jawHard, 4, 1.0));
  const fz = 0.2, fx = at(fz).w - 0.05, rz = -0.36, rx = at(rz).w - 0.05;
  nodes.push(
    finNode(K, 'finFL', 'body', [fx, CY - 0.14, fz], [-12, -22, -110], flipper(1, 0.52, 0.19)), finNode(K, 'finFR', 'body', [-fx, CY - 0.14, fz], [-12, 22, 110], flipper(-1, 0.52, 0.19)),
    finNode(K, 'finBL', 'body', [rx, CY - 0.12, rz], [-10, -34, -112], flipper(1, 0.42, 0.16)), finNode(K, 'finBR', 'body', [-rx, CY - 0.12, rz], [-10, 34, 112], flipper(-1, 0.42, 0.16)),
  );
  return { kind: 'tideElder', nodes };
}
function animTideElder(model, ctx) {
  const rig = model?.userData?.rig; if (!rig) return;
  const t = fin0(ctx?.t), phase = fin0(ctx?.phase);
  const w = t * 0.9 + phase;
  // the reef drifts, rising and settling like the tide; the neck sways, and now and then stoops slowly to strike
  const c = frac(t * 0.09 + phase * 0.19), stoop = pulse(c, 0.0, 0.34), snap = pulse(c, 0.14, 0.26);
  R(rig.body, Math.sin(w) * 0.018, Math.sin(w * 0.5) * 0.025, Math.sin(w * 0.5 + 1) * 0.02);
  P(rig.body, 0, Math.sin(w * 0.6 + 0.4) * 0.018, 0);
  (rig.necks || []).forEach((n, i) => R(n, stoop * 0.15 + Math.sin(w * 0.7 - i * 0.4) * 0.02, Math.sin(t * 0.4 + phase - i * 0.35) * 0.05, 0));
  R(rig.head, -stoop * 0.35 + Math.sin(w * 0.7 - 2.6) * 0.04, Math.sin(t * 0.5 + phase + 1) * 0.14, Math.sin(t * 0.3 + phase) * 0.05);
  R(rig.jaw, 0.02 + snap * 0.5 + Math.max(0, Math.sin(t * 0.8 + phase)) * 0.03);
  (rig.tail || []).forEach((n, i) => R(n, 0, Math.sin(w - 0.8 - i * 0.7) * (0.1 + i * 0.07), 0));
  (rig.fins || []).forEach((n, i) => { const sg = i % 2 ? -1 : 1, lag = i < 2 ? 0 : 1.3; R(n, Math.sin(w + 0.5 - lag) * 0.2, 0, sg * Math.sin(w - lag) * 0.22); });
}

// =====================================================================================
// PUMICE-SHELL CRAB: the Glassborn's sea-beast. A crab the size of a brig whose shell is pale grey pumice riddled with
// holes, so that it floats high in the water; black glass claws and legs, steam from the shell vents, fire in the joints
// =====================================================================================
function pumiceCrabDesc(def) {
  const glass = num(def.color, 0x2a2630), glassDk = mix(glass, 0x08060a, 0.55), sheen = 0x5a3a8a, pumice = 0xb8b4aa, pumDk = 0x7c786e, pumLt = 0xd6d2c6, ember = 0xff5a1a, hot = 0xffa040, pit = 0x3e3a34;
  const pm = (p) => p.color(pumice).pbr(0.96).bump(0.011, 30, 'rock').tint(0.16, 9);
  const gl = (p) => p.color(glass).pbr(0.14, 0.35).tint(0.25, 16);
  const joint = (r, x, y, z) => S.sphere(r).at(x, y, z).color(ember).pbr(0.5).glow(1.2).blend(0.006);
  const CY = 0.07;
  // ---- the shell: a high dome of pumice, lobed, with a ragged rim ----
  const top = [
    pm(S.ellipsoid(0.41, 0.2, 0.3).at(0, CY + 0.03, 0.01)),
    pm(S.ellipsoid(0.3, 0.17, 0.22).at(0, CY + 0.02, -0.12).blend(0.06)),
    ...S.mirrorX([
      pm(S.ellipsoid(0.17, 0.12, 0.16).at(0.25, CY + 0.02, 0.1).blend(0.05)),
      pm(S.ellipsoid(0.16, 0.1, 0.17).at(0.2, CY + 0.12, -0.04).blend(0.05)).color(pumLt),
    ]),
    pm(S.ellipsoid(0.14, 0.09, 0.13).at(0, CY + 0.17, 0.08).blend(0.05)).color(pumLt),
    pm(S.ellipsoid(0.11, 0.08, 0.12).at(0.02, CY + 0.16, -0.12).blend(0.05)),
  ];
  const body = top.slice(), sfT = surfer(top), grow = (x, z) => sfT([x, 0.7, z], [0, -1, 0]);
  for (let i = 0; i < 9; i++) for (const sd of [-1, 1]) { const a = (18 + i * 17) * DEG, x = Math.sin(a) * 0.41, z = 0.01 + Math.cos(a) * 0.3, r = 0.04 + rnd(i, 3 + sd) * 0.03; body.push(pm(S.ellipsoid(r, r * 0.7, r).at(sd * x * 0.98, CY - 0.03 + rnd(i, 9) * 0.02, z * 0.98).blend(0.02)).color(i % 2 ? pumDk : pumice)); }
  // the holes: bubbles of every size, dark inside, the deepest still glowing
  for (let i = 0; i < 64; i++) {
    const x = (rnd(i, 51) - 0.5) * 0.74, z = (rnd(i, 52) - 0.5) * 0.52, q = grow(x, z), r = 0.01 + rnd(i, 53) ** 2 * 0.034;
    if (q[1] < CY - 0.02) continue;
    const deep = r > 0.03 && i % 3 === 0, c = S.sphere(r).at(x, q[1] + r * 0.25, z).cut(0.008).color(deep ? ember : pit);
    body.push(deep ? c.glow(0.9) : c);
  }
  // steam vents: three chimneys of fused glass
  const vents = [[-0.16, -0.08, 0.055], [0.13, 0.04, 0.045], [0.02, -0.19, 0.04]];
  const bodyHard = [];
  for (const [x, z, r] of vents) {
    const q = grow(x, z);
    body.push(gl(S.cone(r * 1.25, r * 0.8, r * 1.9, 0.01).at(x, q[1] + r * 0.6, z).blend(0.02)), S.cyl(r * 0.55, r * 1.6, 0.004).at(x, q[1] + r * 1.1, z).cut(0.006).color(hot).glow(1.5));
    for (let k = 0; k < 3; k++) bodyHard.push(H.sphere(r * (0.55 + k * 0.32), 8).scale(1, 0.85, 1).at(x + 0.02 * k * k, q[1] + r * 1.9 + k * r * 1.25, z - 0.012 * k).color(0xdcdcd4).pbr(1).shade((px, py, pz, nx, ny) => (ny < -0.2 ? 0xa8a8a2 : null)).lod(k ? 1 : 2));
  }
  // underside: plates of black glass, a seam of fire where the shell sits on them
  body.push(
    gl(S.ellipsoid(0.35, 0.075, 0.25).at(0, CY - 0.09, 0).blend(0.02)),
    under(0.5, CY - 0.075, -0.5, CY - 0.075, glassDk, 0.012, 0.14, 0.35),
    S.ellipsoid(0.42, 0.014, 0.31).at(0, CY - 0.058, 0.005).color(ember).pbr(0.5).glow(1.2).paint(0.008, 0),
  );
  for (let i = 0; i < 5; i++) body.push(S.box(0.34, 0.1, 0.008, 0.003).at(0, CY - 0.17, 0.1 - i * 0.05).color(ember).glow(0.9).paint(0.004, -0.004));
  // the face under the brow of the shell
  body.push(...S.mirrorX([S.sphere(0.034).at(0.1, CY - 0.02, 0.3).cut(0.01).color(glassDk)]), S.ellipsoid(0.1, 0.035, 0.03).at(0, CY - 0.085, 0.262).cut(0.012).color(ember).glow(0.8));
  bodyHard.push(...H.mirrorX([H.box(0.046, 0.042, 0.012, 0.006).rot(8, 0, 0).at(0.027, CY - 0.09, 0.25).color(glassDk).pbr(0.14, 0.35).lod(1)]));
  const nodes = [ROOT, { name: 'body', parent: 'root', rig: 'body', pos: [0, 0.0, 0], prims: body, hard: bodyHard, detail: 0.8 }];
  // ---- eyes: embers on stalks of glass ----
  for (const sd of [1, -1]) {
    nodes.push({ name: `eye${sd}`, parent: 'body', rig: 'eyes', pos: [sd * 0.1, CY - 0.01, 0.295], rot: [24, sd * 14, sd * -14],
      prims: [gl(S.capsule([0, 0, 0], [0, 0.07, 0], 0.016, 0.014)), gl(S.sphere(0.02).at(0, 0.074, 0).blend(0.006))],
      hard: [H.sphere(0.019, 12).at(0, 0.082, 0.006).color(hot).pbr(0.2).glow(1.6), H.geo(coreGeo(0.014, 0.012, 0.07, 0.7)).rot(-90, 0, 0).color(glass)], detail: 1.5 });
  }
  // ---- claws: knapped black glass with a purple edge; the right is the crusher ----
  const claw = (sd, big) => {
    const k = big ? 1.05 : 0.78, La = 0.2 * (big ? 1 : 0.94), pr = [0.08 * k, 0.074 * k, 0.118 * k], fl = big ? 0.18 : 0.2, pz = 0.05 + pr[2];
    const n = sd > 0 ? 'L' : 'R';
    nodes.push({ name: `clawBase${n}`, parent: 'body', pos: [sd * 0.3, CY - 0.07, 0.19], rot: [0, sd * 50, 0] });
    const arm = [gl(S.capsule([0, 0, 0], [0, 0.005, La], 0.055 * k, 0.05 * k)), gl(S.ellipsoid(0.045 * k, 0.05 * k, 0.08).at(0, 0.012, La * 0.55).blend(0.03)), joint(0.04 * k, 0, 0, 0.0)];
    const armHard = [H.geo(coreGeo(0.05 * k, 0.045 * k, La)).color(glass)];
    for (let i = 0; i < 3; i++) armHard.push(spike(0.04 * k, 0.012 * k, 0.3, 4).rot(-15, 0, 0).at(0, 0.045 * k, La * (0.3 + i * 0.25)).color(sheen).pbr(0.14, 0.4).lod(1));
    nodes.push({ name: `arm${n}`, parent: `clawBase${n}`, rig: 'arms', pos: [0, 0, 0], rot: [-24, 0, 0], prims: arm, hard: armHard, detail: 0.85 });
    const fixed = [[0, -pr[1] * 0.42, pz + pr[2] * 0.55], [0, -pr[1] * 0.46, pz + pr[2] * 0.55 + fl * 0.5], [0, -pr[1] * 0.16, pz + pr[2] * 0.55 + fl]];
    const fr = big ? [0.042, 0.03, 0.01] : [0.026, 0.019, 0.007];
    const palm = [
      joint(0.05 * k, 0, 0, 0.005),
      gl(S.ellipsoid(pr[0], pr[1], pr[2]).at(0, 0, pz).blend(0.02)),
      gl(S.ellipsoid(pr[0] * 0.5, pr[1] * 0.5, pr[2] * 0.85).at(0, pr[1] * 0.66, pz - 0.01).blend(0.02)).color(mix(glass, sheen, 0.6)),
      gl(S.capsule(fixed[0], fixed[1], fr[0], fr[1]).blend(0.02)),
      gl(S.capsule(fixed[1], fixed[2], fr[1], fr[2]).blend(0.012)).color(mix(glass, sheen, 0.5)),
      S.box(0.004, 0.2, 0.5, 0.001).at(0, 0.0, pz + 0.05).color(sheen).pbr(0.1, 0.5).paint(0.004, 0.003),
    ];
    const palmHard = [H.geo(coreGeo(pr[0] * 0.8, fr[1], pz + pr[2] * 0.55 + fl * 0.5)).color(glass)];
    for (let i = 0; i < (big ? 5 : 7); i++) {
      const f = (i + 0.6) / (big ? 5.4 : 7.6), z = lerp(fixed[0][2] + 0.02, fixed[2][2] - 0.012, f), y = lerp(fixed[0][1], fixed[2][1], f * f) + lerp(fr[0], fr[2], f) * 0.8;
      palmHard.push(spike(big ? 0.03 - i * 0.003 : 0.016, big ? 0.012 : 0.007, 0, 4).at(0, y, z).color(sheen).pbr(0.12, 0.4).lod(1));
    }
    nodes.push({ name: `fore${n}`, parent: `arm${n}`, rig: 'forearms', pos: [0, 0.005, La], rot: [-12, sd * -76, 0], prims: palm, hard: palmHard, detail: 0.9 });
    const dz = fl + pr[2] * 0.18, dr = big ? [0.04, 0.03, 0.009] : [0.025, 0.018, 0.006];
    const dPts = [[0, 0, 0], [0, 0.03, dz * 0.5], [0, -0.03, dz]];
    const dact = [joint(dr[0] * 0.8, 0, 0, 0), gl(S.capsule(dPts[0], dPts[1], dr[0], dr[1])), gl(S.capsule(dPts[1], dPts[2], dr[1], dr[2]).blend(0.012)).color(mix(glass, sheen, 0.5))];
    const dHard = [H.geo(coreGeo(dr[0], dr[1], dz * 0.5)).rot(-3, 0, 0).color(glass)];
    for (let i = 0; i < (big ? 4 : 6); i++) {
      const f = (i + 0.7) / (big ? 4.6 : 6.8), z = lerp(0.03, dz - 0.014, f), y = (f < 0.5 ? lerp(0, 0.03, f * 2) : lerp(0.03, -0.03, (f - 0.5) * 2)) - lerp(dr[0], dr[2], f) * 0.8;
      dHard.push(spike(big ? 0.028 - i * 0.003 : 0.015, big ? 0.011 : 0.006, 0, 4).rot(180, 0, 0).at(0, y, z).color(sheen).pbr(0.12, 0.4).lod(1));
    }
    nodes.push({ name: `dact${n}`, parent: `fore${n}`, rig: 'claws', pos: [0, pr[1] * 0.3, pz + pr[2] * 0.42], rot: [-16, 0, 0], prims: dact, hard: dHard, detail: 0.9 });
  };
  claw(1, false); claw(-1, true);
  // ---- legs: four pairs of glass stilts, each joint a coal ----
  const LEG = [{ z: 0.12, fwd: 28, len: 1 }, { z: 0.03, fwd: 6, len: 1.1 }, { z: -0.07, fwd: -18, len: 1.05 }, { z: -0.16, fwd: -44, len: 0.92 }];
  for (const sd of [1, -1]) LEG.forEach((lg, i) => {
    const n = `${sd > 0 ? 'L' : 'R'}${i}`, L1 = 0.27 * lg.len, L2 = 0.2 * lg.len, L3 = 0.21 * lg.len, r = 0.034;
    nodes.push({ name: `legBase${n}`, parent: 'body', pos: [sd * (0.3 - i * 0.02), CY - 0.09, lg.z], rot: [0, sd * (90 - lg.fwd), 0] });
    const upper = [gl(S.capsule([0, 0, 0], [0, 0, L1], r * 1.05, r * 0.85)), gl(S.ellipsoid(r * 0.7, r * 1.3, L1 * 0.36).at(0, 0.004, L1 * 0.5).blend(0.02)).color(mix(glass, sheen, 0.35)), joint(r * 0.75, 0, 0, 0)];
    nodes.push({ name: `leg${n}`, parent: `legBase${n}`, rig: 'legs', pos: [0, 0, 0], rot: [-30, 0, 0], prims: upper, hard: [H.geo(coreGeo(r, r * 0.85, L1)).color(glass)], detail: 0.7 });
    const c3 = Math.cos(36 * DEG), s3 = Math.sin(36 * DEG);
    const lower = [gl(S.capsule([0, 0, 0], [0, 0, L2], r * 0.82, r * 0.6)), joint(r * 0.7, 0, 0, 0), joint(r * 0.5, 0, 0, L2)];
    const lowerHard = [
      H.geo(coreGeo(r * 0.82, r * 0.6, L2)).color(glass),
      aim(spike(L3 * 1.05, r * 0.52, 0, 4), [0, 0, L2], [0, -s3, c3]).shade((x, y) => (y > 0.6 ? sheen : null)).color(glassDk).pbr(0.12, 0.4),
    ];
    nodes.push({ name: `shin${n}`, parent: `leg${n}`, rig: 'shins', pos: [0, 0, L1], rot: [70, 0, 0], prims: lower, hard: lowerHard, detail: 0.7 });
  });
  return { kind: 'pumiceCrab', nodes };
}
function animPumiceCrab(model, ctx) {
  const rig = model?.userData?.rig; if (!rig) return;
  const t = fin0(ctx?.t), phase = fin0(ctx?.phase);
  // it bobs like a cork; the stilts tread water in turn, the claws lift, threaten and snap
  R(rig.body, Math.sin(t * 1.3 + phase) * 0.05, 0, Math.sin(t * 1.0 + phase * 1.7) * 0.055);
  P(rig.body, 0, Math.sin(t * 1.6 + phase) * 0.02, 0);
  const L = rig.legs || [], S2 = rig.shins || [], per = L.length / 2;
  for (let i = 0; i < L.length; i++) {
    const k = i % per, sg = i < per ? 1 : -1, w = t * 4.2 + phase + k * 1.5 + (i < per ? 0 : PI);
    R(L[i], -Math.max(0, Math.sin(w)) * 0.3, sg * Math.cos(w) * 0.22, 0);
    R(S2[i], Math.max(0, Math.sin(w + 0.5)) * 0.3);
  }
  const A = rig.arms || [], F = rig.forearms || [], C = rig.claws || [];
  for (let i = 0; i < A.length; i++) {
    const sg = i ? -1 : 1, c = frac(t * 0.22 + i * 0.5 + phase * 0.13), snap = pulse(c, 0, 0.2), raise = pulse(frac(c + 0.1), 0, 0.5);
    R(A[i], -raise * 0.4 + Math.sin(t * 1.5 + i * 2 + phase) * 0.06, sg * Math.sin(t * 0.9 + i + phase) * 0.1, 0);
    R(F[i], -raise * 0.2, sg * (raise * 0.3 + Math.sin(t * 1.2 + i * 3 + phase) * 0.08), 0);
    R(C[i], -0.2 - Math.sin(t * 2.1 + i * 1.7 + phase) * 0.12 + snap * 0.45);
  }
  (rig.eyes || []).forEach((e, i) => R(e, Math.sin(t * 2.7 + i * 2 + phase) * 0.12, 0, Math.sin(t * 2.1 + i + phase) * 0.14));
}

export const creatures = {
  pumiceCrab: (def) => rigged(def, pumiceCrabDesc),
  wreckWyrm: (def) => rigged(def, wreckWyrmDesc),
  tideElder: (def) => rigged(def, tideElderDesc),
};
export const animators = {
  pumiceCrab: animPumiceCrab,
  wreckWyrm: animWreckWyrm,
  tideElder: animTideElder,
};
