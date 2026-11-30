// Beasts of the hidden thrones and the last leagues: three great sea monsters sculpted, rigged and animated in code.
//
//   creatures[def.model](def)            -> a rigged model (rigkit.cloneRigged of a cached template),
//                                           head toward +X, waterline at y = 0, sized by def.size
//   animators[kind](model, { t, phase }) -> poses model.userData.rig each frame (kind = the model key)
//
//       palmCrab (the Silverback Throne)   glassAngler (the Lantern Commons)   sunkenTitan (the Umbral Remnant)
//
// Same conventions as seacreatures.js, ancientseas.js, realmseas2.js and seasYoung.js: every beast is authored facing
// +Z, mirrored across X = 0, in a normalised space where it fits a circle of radius ~1.3; the root node turns it to +X
// and assemble() scales it by def.size. Diving, sinking and the death roll are done by the naval view around the whole
// model; the animators here wade, swim, strike and snap. The kit below is a copy of the private helpers of
// realmseas2.js. Every design here is our own.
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
// PALM-THIEF CRAB: the Silverback Throne's sea-beast. A coconut crab grown to the size of a brig: a rust-and-violet
// armoured body carried high on long jointed legs, one claw far larger than the other, a whole palm and trailing vines
// rooted in the mud on its back, husks and a broken outrigger caught in its legs
// =====================================================================================
function palmCrabDesc(def) {
  const base = num(def.color, 0x7a4a3a), shell = tone(base, 0, 0.14, 0.04), shellDk = mix(base, 0x2a1410, 0.5), violet = 0x5a3a7a, violetDk = 0x2e2046, pale = 0xc8b4d8, belly = 0xd8b890, mud = 0x4a3826, moss = 0x4a6a2a;
  const trunk = 0x8a7450, trunkDk = 0x5a4a34, leaf = 0x3f7a30, leafLt = 0x6a9a3a, husk = 0x6a4a2a, wood = 0x8a6a44, tur = 0xe0a82a, teal = 0x1e5a5a;
  const sh = (p) => p.color(shell).pbr(0.5).bump(0.007, 30, 'rock').tint(0.2, 10);
  const vi = (p) => p.color(violet).pbr(0.45).bump(0.006, 30, 'rock').tint(0.22, 12);
  const joint = (r, x, y, z) => S.sphere(r).at(x, y, z).color(pale).pbr(0.5).blend(0.008);
  const CY = 0.3;
  // ---- the body: a broad shield in front, a fat ringed abdomen tucked behind and under ----
  const top = [
    sh(S.ellipsoid(0.3, 0.15, 0.25).at(0, CY, 0.08)),
    ...S.mirrorX([sh(S.ellipsoid(0.15, 0.1, 0.14).at(0.16, CY + 0.02, 0.2).blend(0.05)), vi(S.ellipsoid(0.13, 0.08, 0.15).at(0.17, CY + 0.07, 0.0).blend(0.04))]),
    sh(S.ellipsoid(0.25, 0.15, 0.17).at(0, CY - 0.01, -0.2).blend(0.03)),
    vi(S.ellipsoid(0.22, 0.14, 0.13).at(0, CY - 0.04, -0.35).blend(0.015)),
    sh(S.ellipsoid(0.17, 0.11, 0.1).at(0, CY - 0.09, -0.46).blend(0.015)),
    S.ellipsoid(0.19, 0.07, 0.2).at(0.01, CY + 0.13, -0.08).color(mud).pbr(0.96).bump(0.012, 22, 'noise').tint(0.2, 9).blend(0.04),
  ];
  const body = top.slice(), sfT = surfer(top), grow = (x, z) => sfT([x, 0.9, z], [0, -1, 0]);
  for (const z of [-0.12, -0.285, -0.41]) body.push(S.box(0.7, 0.4, 0.012, 0.004).at(0, CY, z).color(violetDk).paint(0.007, -0.006));
  body.push(S.box(0.012, 0.3, 0.3, 0.004).at(0, CY + 0.1, 0.2).color(shellDk).paint(0.006, -0.004));
  // knobs and thorns along the rim of the shield
  for (let i = 0; i < 9; i++) for (const sd of [-1, 1]) { const a = (12 + i * 16) * DEG, r = 0.022 + rnd(i, 3 + sd) * 0.018; body.push(vi(S.sphere(r).at(sd * Math.sin(a) * 0.3, CY - 0.02 + rnd(i, 7) * 0.03, 0.08 + Math.cos(a) * 0.25).blend(0.012))); }
  for (let i = 0; i < 26; i++) { const x = (rnd(i, 51) - 0.5) * 0.5, z = 0.3 - rnd(i, 52) * 0.72, q = grow(x, z), r = 0.012 + rnd(i, 53) * 0.014; if (Math.hypot(x, z + 0.08) < 0.2 || q[1] < CY) continue; body.push((i % 3 ? sh : vi)(S.sphere(r).at(x, q[1] - r * 0.3, z).blend(0.01))); }
  for (let i = 0; i < 7; i++) { const x = (rnd(i, 61) - 0.5) * 0.28, z = -0.08 + (rnd(i, 62) - 0.5) * 0.3, q = grow(x, z); if (q[1] < CY) continue; body.push(S.ellipsoid(0.035, 0.02, 0.04).at(x, q[1], z).color(moss).pbr(0.95).paint(0.012, 0.004)); }
  body.push(sh(S.ellipsoid(0.26, 0.07, 0.3).at(0, CY - 0.1, -0.06).blend(0.02)), under(0.5, CY - 0.09, -0.62, CY - 0.13, belly, 0.014, 0.5));
  for (let i = 0; i < 6; i++) body.push(S.box(0.3, 0.1, 0.008, 0.003).at(0, CY - 0.17, 0.14 - i * 0.09).color(mix(belly, shellDk, 0.6)).paint(0.004, -0.004));
  // the face: sockets, a notched brow, mouth-plates
  body.push(...S.mirrorX([S.sphere(0.034).at(0.09, CY + 0.0, 0.325).cut(0.01).color(shellDk)]), S.ellipsoid(0.09, 0.03, 0.03).at(0, CY - 0.075, 0.31).cut(0.012).color(0x2a1410));
  const bodyHard = [];
  bodyHard.push(...H.mirrorX([H.box(0.042, 0.044, 0.014, 0.006).rot(10, 0, 0).at(0.024, CY - 0.08, 0.298).color(shellDk).pbr(0.4).lod(1)]));
  for (let i = 0; i < 5; i++) for (const sd of [-1, 1]) { const a = (20 + i * 26) * DEG; bodyHard.push(aim(spike(0.05, 0.014, 0.2, 5), [sd * Math.sin(a) * 0.31, CY + 0.0, 0.08 + Math.cos(a) * 0.26], [sd * Math.sin(a), 0.5, Math.cos(a)]).color(violetDk).pbr(0.4).lod(1)); }
  // vines trailing from the mud down over the shell
  for (let i = 0; i < 9; i++) {
    const sd = i % 2 ? 1 : -1, z = 0.06 - (i >> 1) * 0.1 + rnd(i, 71) * 0.04, x0 = sd * (0.1 + rnd(i, 72) * 0.06), q = grow(x0, z), L = 0.28 + rnd(i, 73) * 0.3;
    const pts = [[x0, q[1] + 0.01, z], [sd * 0.27, CY + 0.07, z - 0.02], [sd * 0.345, CY - 0.04 - L * 0.3, z - 0.05], [sd * (0.36 + 0.04 * rnd(i, 74)), CY - 0.08 - L, z - 0.09]];
    bodyHard.push(streamer(pts, 0.03, 0.01, [sd, 0.3, 0], i % 3 ? leaf : leafLt, i % 3 ? leafLt : 0x9aa83a, 0.6, 9).pbr(0.6).lod(i % 2 ? 1 : 2));
  }
  // the broken outrigger hung up between the hind legs: half a hull, one boom, the float, its paint still showing
  const woodShade = (seed) => (x, y, z, nx, ny) => (ny > 0.75 ? 0x2a1e14 : mix(wood, 0x4a3a28, clamp(noise3(x * 30 + seed, y * 30, z * 6) * 1.4 - 0.3, 0, 1)));
  const outrig = [
    H.tube([[0, 0, -0.3], [0, -0.012, -0.12], [0, -0.012, 0.1], [0, 0.03, 0.26]], [0.022, 0.05, 0.052, 0.03], 10, 7).scale(0.72, 0.8, 1).shade((x, y, z, nx, ny) => (ny > 0.75 ? 0x2a1e14 : z > 0.12 && z < 0.17 ? tur : z > 0.18 && z < 0.215 ? teal : woodShade(1)(x, y, z, nx, ny))).pbr(0.85),
    spike(0.06, 0.03, 0.4, 5).rot(-100, 0, 0).at(0, 0, -0.3).color(0xb89a6a).pbr(0.9).lod(1),
    H.cyl(0.011, 0.012, 0.3, 5).rot(0, 0, 90).at(-0.15, 0.03, 0.06).shade(woodShade(2)).pbr(0.85),
    H.cyl(0.011, 0.012, 0.16, 5).rot(0, 0, 76).at(-0.08, 0.04, -0.14).shade(woodShade(3)).pbr(0.85).lod(1),
    H.tube([[-0.3, 0.0, -0.1], [-0.31, -0.01, 0.06], [-0.3, 0.02, 0.2]], [0.016, 0.022, 0.012], 6, 5).shade(woodShade(4)).pbr(0.85),
    H.torus(0.055, 0.008, 8, 4).rot(0, 90, 0).at(0, 0, 0.04).color(leaf).pbr(0.7).lod(1),
  ];
  bodyHard.push(...place(outrig, -30, 24, -38, -0.42, CY - 0.2, -0.27));
  const nodes = [ROOT, { name: 'body', parent: 'root', rig: 'body', pos: [0, 0, 0], prims: body, hard: bodyHard, detail: 0.62 }];
  // ---- the palm: rooted in the mud, leaning aft, its crown heavy with nuts ----
  {
    const p0 = grow(0.02, -0.1), tp = [[0, -0.02, 0], [0.01, 0.16, -0.02], [0.04, 0.32, -0.06], [0.09, 0.47, -0.12], [0.16, 0.6, -0.2]], crown = tp[4];
    const palm = [H.tube(tp, [0.046, 0.032, 0.027, 0.024, 0.022], 14, 7).shade((x, y) => mix(trunk, trunkDk, Math.sin(y * 85) > 0.25 ? 0.55 : 0)).pbr(0.9)];
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * PI * 2 + 0.3, c = Math.cos(a), s = Math.sin(a), L = 0.36 + rnd(i, 81) * 0.14, up = 0.1 + rnd(i, 82) * 0.1;
      const pts = [crown, [crown[0] + c * L * 0.3, crown[1] + up, crown[2] + s * L * 0.3], [crown[0] + c * L * 0.7, crown[1] + up * 0.6, crown[2] + s * L * 0.7], [crown[0] + c * L, crown[1] - 0.1 - rnd(i, 83) * 0.12, crown[2] + s * L]];
      palm.push(streamer(pts, 0.085, 0.012, [0, 1, 0], i % 2 ? leaf : mix(leaf, 0x24521f, 0.5), leafLt, 0.25, 9).pbr(0.6).lod(i % 3 ? 3 : 1));
    }
    for (let i = 0; i < 4; i++) palm.push(H.sphere(0.03, 8).scale(1, 1.15, 1).at(crown[0] + Math.cos(i * 1.7) * 0.035, crown[1] - 0.035, crown[2] + Math.sin(i * 1.7) * 0.035).color(i % 2 ? husk : 0x5a6a2a).pbr(0.8).lod(2));
    nodes.push({ name: 'palm', parent: 'body', rig: 'palms', pos: [p0[0], p0[1], p0[2]], rot: [-4, 0, 3], hard: palm });
  }
  // ---- eyes on stalks, and a pair of long feelers ----
  for (const sd of [1, -1]) {
    nodes.push({ name: `eye${sd}`, parent: 'body', rig: 'eyes', pos: [sd * 0.09, CY + 0.01, 0.31], rot: [26, sd * 16, sd * -16],
      prims: [vi(S.capsule([0, 0, 0], [0, 0.075, 0], 0.017, 0.015)), vi(S.sphere(0.021).at(0, 0.08, 0).blend(0.006))],
      hard: [H.sphere(0.02, 12).at(0, 0.088, 0.007).color(0xd8361e).pbr(0.15), H.sphere(0.009, 8).at(0, 0.092, 0.024).color(0x0a0808).pbr(0.2).lod(1), H.geo(coreGeo(0.015, 0.013, 0.075, 0.7)).rot(-90, 0, 0).color(violet)], detail: 1.4 });
    nodes.push({ name: `feeler${sd}`, parent: 'body', rig: 'feelers', pos: [sd * 0.05, CY - 0.03, 0.33], rot: [-18, sd * 20, 0], hard: [whisker([[0, 0, 0], [0, 0.06, 0.14], [sd * 0.02, 0.07, 0.3], [sd * 0.06, 0.0, 0.46]], 0.01, shell, violet, 12)] });
  }
  // ---- claws: the left is a nipper, the right a crusher half as big again as the crab's own body ----
  const claw = (sd, k) => {
    const big = k > 1, La = 0.2 * Math.pow(k, 0.5), pr = [0.08 * k, 0.076 * k, 0.118 * k], fl = (big ? 0.17 : 0.2) * k, pz = 0.05 * k + pr[2];
    const n = sd > 0 ? 'L' : 'R';
    nodes.push({ name: `clawBase${n}`, parent: 'body', pos: [sd * 0.25, CY - 0.06, 0.22], rot: [0, sd * (big ? 40 : 54), 0] });
    const arm = [sh(S.capsule([0, 0, 0], [0, 0.005, La], 0.055 * k, 0.05 * k)), vi(S.ellipsoid(0.046 * k, 0.05 * k, 0.08 * k).at(0, 0.014 * k, La * 0.55).blend(0.03)), joint(0.042 * k, 0, 0, 0)];
    const armHard = [H.geo(coreGeo(0.05 * k, 0.045 * k, La)).color(shell)];
    for (let i = 0; i < 3; i++) armHard.push(spike(0.045 * k, 0.014 * k, 0.3, 4).rot(-15, 0, 0).at(0, 0.045 * k, La * (0.3 + i * 0.25)).color(violetDk).pbr(0.4).lod(1));
    nodes.push({ name: `arm${n}`, parent: `clawBase${n}`, rig: 'arms', pos: [0, 0, 0], rot: [big ? -34 : -18, 0, 0], prims: arm, hard: armHard, detail: big ? 0.7 : 0.85 });
    const fixed = [[0, -pr[1] * 0.42, pz + pr[2] * 0.55], [0, -pr[1] * 0.46, pz + pr[2] * 0.55 + fl * 0.5], [0, -pr[1] * 0.16, pz + pr[2] * 0.55 + fl]];
    const fr = (big ? [0.044, 0.032, 0.012] : [0.027, 0.02, 0.008]).map((v) => v * k);
    const palm = [
      joint(0.05 * k, 0, 0, 0.005),
      sh(S.ellipsoid(pr[0], pr[1], pr[2]).at(0, 0, pz).blend(0.02)),
      vi(S.ellipsoid(pr[0] * 0.62, pr[1] * 0.5, pr[2] * 0.85).at(0, pr[1] * 0.64, pz - 0.01).blend(0.02)),
      sh(S.capsule(fixed[0], fixed[1], fr[0], fr[1]).blend(0.02)),
      S.capsule(fixed[1], fixed[2], fr[1], fr[2]).blend(0.012).color(0x1e1418).pbr(0.3),
    ];
    for (let i = 0; i < (big ? 9 : 4); i++) palm.push(vi(S.sphere(0.014 * k).at((rnd(i, 91) - 0.5) * pr[0] * 1.5, pr[1] * (0.5 + 0.4 * rnd(i, 92)), pz + (rnd(i, 93) - 0.5) * pr[2] * 1.4).blend(0.008)));
    const palmHard = [H.geo(coreGeo(pr[0] * 0.8, fr[1], pz + pr[2] * 0.55 + fl * 0.5)).color(shell)];
    for (let i = 0; i < (big ? 5 : 7); i++) {
      const f = (i + 0.6) / (big ? 5.4 : 7.6), z = lerp(fixed[0][2] + 0.02 * k, fixed[2][2] - 0.012 * k, f), y = lerp(fixed[0][1], fixed[2][1], f * f) + lerp(fr[0], fr[2], f) * 0.8;
      palmHard.push(H.sphere(1, 6).scale((big ? 0.014 : 0.007) * k, (big ? 0.016 : 0.012) * k, (big ? 0.02 : 0.009) * k).at(0, y, z).color(0xe8dcc0).pbr(0.35).lod(1));
    }
    nodes.push({ name: `fore${n}`, parent: `arm${n}`, rig: 'forearms', pos: [0, 0.005, La], rot: [big ? -4 : -12, sd * (big ? -64 : -76), 0], prims: palm, hard: palmHard, detail: big ? 0.65 : 0.9 });
    const dz = fl + pr[2] * 0.18, dr = (big ? [0.042, 0.032, 0.011] : [0.026, 0.019, 0.007]).map((v) => v * k);
    const dPts = [[0, 0, 0], [0, 0.03 * k, dz * 0.5], [0, -0.03 * k, dz]];
    const dact = [joint(dr[0] * 0.8, 0, 0, 0), sh(S.capsule(dPts[0], dPts[1], dr[0], dr[1])), S.capsule(dPts[1], dPts[2], dr[1], dr[2]).blend(0.012).color(0x1e1418).pbr(0.3)];
    const dHard = [H.geo(coreGeo(dr[0], dr[1], dz * 0.5)).rot(-3, 0, 0).color(shell)];
    for (let i = 0; i < (big ? 4 : 6); i++) {
      const f = (i + 0.7) / (big ? 4.6 : 6.8), z = lerp(0.03 * k, dz - 0.014 * k, f), y = (f < 0.5 ? lerp(0, 0.03 * k, f * 2) : lerp(0.03 * k, -0.03 * k, (f - 0.5) * 2)) - lerp(dr[0], dr[2], f) * 0.8;
      dHard.push(H.sphere(1, 6).scale((big ? 0.013 : 0.007) * k, (big ? 0.015 : 0.011) * k, (big ? 0.019 : 0.009) * k).at(0, y, z).color(0xe8dcc0).pbr(0.35).lod(1));
    }
    nodes.push({ name: `dact${n}`, parent: `fore${n}`, rig: 'claws', pos: [0, pr[1] * 0.3, pz + pr[2] * 0.42], rot: [-16, 0, 0], prims: dact, hard: dHard, detail: big ? 0.7 : 0.9 });
  };
  claw(1, 0.74); claw(-1, 1.55);
  // ---- legs: four pairs, long and high-kneed, so that the body rides well clear of the water ----
  const LEG = [{ z: 0.15, fwd: 36, len: 1 }, { z: 0.05, fwd: 10, len: 1.1 }, { z: -0.06, fwd: -16, len: 1.08 }, { z: -0.17, fwd: -44, len: 0.94 }];
  for (const sd of [1, -1]) LEG.forEach((lg, i) => {
    const n = `${sd > 0 ? 'L' : 'R'}${i}`, L1 = 0.34 * lg.len, L2 = 0.4 * lg.len, L3 = 0.32 * lg.len, r = 0.04;
    nodes.push({ name: `legBase${n}`, parent: 'body', pos: [sd * (0.25 - i * 0.012), CY - 0.07, lg.z], rot: [0, sd * (90 - lg.fwd), 0] });
    const upper = [sh(S.capsule([0, 0, 0], [0, 0, L1], r * 1.05, r * 0.85)), vi(S.ellipsoid(r * 0.75, r * 1.3, L1 * 0.36).at(0, 0.006, L1 * 0.5).blend(0.02)), joint(r * 0.8, 0, 0, 0)];
    const upHard = [H.geo(coreGeo(r, r * 0.85, L1)).color(shell)];
    for (let k = 0; k < 3; k++) upHard.push(spike(0.035, 0.011, 0.3, 4).rot(-20, 0, 0).at(0, r * 0.8, L1 * (0.3 + k * 0.24)).color(violetDk).pbr(0.4).lod(0));
    nodes.push({ name: `leg${n}`, parent: `legBase${n}`, rig: 'legs', pos: [0, 0, 0], rot: [-50, 0, 0], prims: upper, hard: upHard, detail: 0.55 });
    const c3 = Math.cos(24 * DEG), s3 = Math.sin(24 * DEG);
    const lower = [sh(S.capsule([0, 0, 0], [0, 0, L2], r * 0.84, r * 0.6)), vi(S.ellipsoid(r * 0.68, r * 0.7, L2 * 0.16).at(0, 0, L2 * 0.62).blend(0.012)), joint(r * 0.74, 0, 0, 0), joint(r * 0.52, 0, 0, L2)];
    const lowerHard = [
      H.geo(coreGeo(r * 0.82, r * 0.6, L2)).color(shell),
      aim(spike(L3, r * 0.55, 0.12, 5), [0, 0, L2], [0, -s3, c3]).shade((x, y) => (y > 0.55 ? 0x1e1418 : null)).color(shellDk).pbr(0.4),
    ];
    // husks and weed snagged on two of the legs
    if ((sd > 0 && i === 2) || (sd < 0 && i === 1)) {
      lowerHard.push(H.sphere(1, 8).scale(0.05, 0.062, 0.05).at(0.01, -0.045, L2 * 0.5).shade((x, y, z) => mix(husk, 0xa88a5a, clamp(noise3(x * 60, y * 12, z * 60) * 1.5 - 0.4, 0, 1))).pbr(0.95), H.sphere(1, 7).scale(0.04, 0.05, 0.04).at(-0.03, -0.05, L2 * 0.66).color(mix(husk, 0x2a1e14, 0.3)).pbr(0.95).lod(1));
      lowerHard.push(streamer([[0, 0.02, L2 * 0.4], [0.03, -0.08, L2 * 0.5], [0.02, -0.2, L2 * 0.56], [0.0, -0.32, L2 * 0.5]], 0.03, 0.008, [1, 0, 0], leaf, leafLt, 0.5, 7).pbr(0.6).lod(1));
    }
    nodes.push({ name: `shin${n}`, parent: `leg${n}`, rig: 'shins', pos: [0, 0, L1], rot: [104, 0, 0], prims: lower, hard: lowerHard, detail: 0.55 });
  });
  return { kind: 'palmCrab', nodes };
}
function animPalmCrab(model, ctx) {
  const rig = model?.userData?.rig; if (!rig) return;
  const t = fin0(ctx?.t), phase = fin0(ctx?.phase);
  // it stalks on its stilts with a slow roll; the palm on its back nods a beat behind; the great claw lifts, hangs and snaps
  const w = t * 1.1 + phase;
  R(rig.body, Math.sin(w) * 0.045, Math.sin(w * 0.5) * 0.04, Math.sin(w * 0.8 + 1.7) * 0.05);
  P(rig.body, 0, Math.sin(w * 1.6) * 0.015, 0);
  (rig.palms || []).forEach((p) => R(p, Math.sin(w - 0.9) * 0.07 + Math.sin(t * 2.3 + phase) * 0.015, 0, Math.sin(w * 0.8 + 0.6) * 0.08));
  const L = rig.legs || [], S2 = rig.shins || [], per = L.length / 2;
  for (let i = 0; i < L.length; i++) {
    const k = i % per, sg = i < per ? 1 : -1, ph = t * 2.6 + phase + k * 1.57 + (i < per ? 0 : PI), lift = Math.max(0, Math.sin(ph));
    R(L[i], -lift * 0.22, sg * Math.cos(ph) * 0.2, 0);
    R(S2[i], lift * 0.26 - Math.max(0, -Math.sin(ph)) * 0.05);
  }
  const A = rig.arms || [], F = rig.forearms || [], C = rig.claws || [];
  for (let i = 0; i < A.length; i++) {
    const sg = i ? -1 : 1, big = i === 1, c = frac(t * (big ? 0.14 : 0.3) + i * 0.4 + phase * 0.13), raise = pulse(c, 0, 0.55), snap = pulse(c, big ? 0.3 : 0.1, big ? 0.46 : 0.3);
    R(A[i], -raise * (big ? 0.5 : 0.3) + Math.sin(t * 1.3 + i * 2 + phase) * 0.05, sg * (Math.sin(t * 0.8 + i + phase) * 0.08 - raise * (big ? 0.2 : 0)), 0);
    R(F[i], -raise * 0.2, sg * (raise * 0.34 + Math.sin(t * 1.1 + i * 3 + phase) * 0.07), 0);
    R(C[i], -0.16 - raise * (big ? 0.5 : 0.25) + snap * (big ? 0.75 : 0.45) - Math.sin(t * 2.1 + i * 1.7 + phase) * 0.06);
  }
  (rig.eyes || []).forEach((e, i) => R(e, Math.sin(t * 2.7 + i * 2 + phase) * 0.12, 0, Math.sin(t * 2.1 + i + phase) * 0.14));
  (rig.feelers || []).forEach((e, i) => R(e, Math.sin(t * 1.9 + i * 2.2 + phase) * 0.16, Math.sin(t * 1.4 + i * 1.3 + phase) * 0.2, 0));
}

// =====================================================================================
// BLIND LAMP-ANGLER: the Lantern Commons' sea-beast. A cavern fish as long as a frigate, its flesh so pale that the spine
// and ribs show through as a shadow; needle teeth too long for its mouth, blank white discs where eyes would be, and
// above its head a lure on a long stalk, glowing the amber of the commons' lamps
// =====================================================================================
function glassAnglerDesc(def) {
  const base = num(def.color, 0xd8d8d0), back = mix(base, 0x8a9aa6, 0.4), belly = 0xf2eee6, shadow = 0x66727e, shadowLt = 0x98a2aa, gut = 0xa88a94, mouth = 0x40222e, tooth = 0xeef2f0, amber = 0xff7410, wet = 0.22;
  const CY = -0.05;
  const TAB = [
    { z: 0.98, w: 0.05, h: 0.045, y: CY + 0.02 }, { z: 0.94, w: 0.12, h: 0.1, y: CY + 0.02 }, { z: 0.82, w: 0.2, h: 0.19, y: CY + 0.012 }, { z: 0.62, w: 0.27, h: 0.28, y: CY },
    { z: 0.4, w: 0.3, h: 0.33, y: CY }, { z: 0.16, w: 0.27, h: 0.31, y: CY }, { z: -0.1, w: 0.2, h: 0.25, y: CY }, { z: -0.4, w: 0.13, h: 0.175, y: CY + 0.01 },
    { z: -0.68, w: 0.075, h: 0.11, y: CY + 0.02 }, { z: -0.92, w: 0.042, h: 0.07, y: CY + 0.03 }, { z: -1.08, w: 0.024, h: 0.05, y: CY + 0.03 },
  ];
  const sk = (p, part) => p.color(part === 'top' ? back : part === 'bottom' ? belly : base).pbr(wet).tint(0.07, 9);
  const K = carcass(TAB, [['head', 0.98, 0.42], ['body', 0.42, -0.1], ['tail0', -0.1, -0.4], ['tail1', -0.4, -0.68], ['tail2', -0.68, -0.9], ['tail3', -0.9, -1.08]], 'body', sk, { pivot: 0.2, core: base });
  const { at, skin, prims, hard } = K;
  // ---- the head: a heavy brow over nothing, a jutting chin ----
  prims.head.push(...S.mirrorX([sk(S.ellipsoid(0.1, 0.07, 0.14).at(0.13, CY + 0.2, 0.66).blend(0.05), 'top')]), sk(S.ellipsoid(0.12, 0.06, 0.16).at(0, CY + 0.25, 0.56).blend(0.05), 'top'));
  const headHull = prims.head.slice();
  // ---- flesh like wet glass: the spine and the ribs show through as a shadow, and something darker in the gut ----
  K.belly((z) => at(z).y - at(z).h * 0.4, belly, 0.05, wet);
  K.stripe(0.5, -1.04, 62, (z) => 0.012 + at(z).h * 0.06, (p) => p.color(shadow).pbr(wet).paint(0.014, 0), 0.1);
  for (let z = 0.46; z > -1.0; z -= 0.062) { const n = K.nodeOf(z), q = at(z); for (const sd of [1, -1]) prims[n].push(S.sphere(0.012 + q.h * 0.05).at(...skin(z, sd * 62).p).color(shadow).pbr(wet).paint(0.006, 0)); }
  for (let z = 0.36; z > -0.56; z -= 0.075) {
    const n = K.nodeOf(z), k = clamp((z + 0.6) / 0.5, 0.3, 1);
    for (const sd of [1, -1]) { const a = skin(z, sd * 66).p, b = skin(z - 0.035 * k, sd * 104).p, c = skin(z - 0.06 * k, sd * (104 + 38 * k)).p; prims[n].push(S.capsule(a, b, 0.009, 0.008).color(shadowLt).pbr(wet).paint(0.007, 0), S.capsule(b, c, 0.008, 0.004).color(shadowLt).pbr(wet).paint(0.007, 0)); }
  }
  for (const sd of [1, -1]) { const q = skin(0.12, sd * 118).p; prims.body.push(S.ellipsoid(0.07, 0.1, 0.16).at(q[0], q[1], 0.12).color(gut).pbr(wet).paint(0.05, 0)); }
  for (const sd of [1, -1]) { const q = skin(0.66, sd * 70).p; prims.head.push(S.ellipsoid(0.05, 0.11, 0.13).at(q[0], q[1], 0.64).color(shadowLt).pbr(wet).paint(0.04, 0)); }
  K.dapple({ n: 50, z0: 0.8, z1: -0.9, th0: 10, th1: 60, r0: 0.01, r1: 0.03, seed: 17, wref: 0.25, make: (p) => p.color(mix(back, 0x6a7a88, 0.4)).pbr(wet).paint(0.01, 0) });
  // gill slits
  for (let i = 0; i < 3; i++) for (const sd of [1, -1]) { const a = skin(0.36 - i * 0.045, sd * 80).p, b = skin(0.33 - i * 0.045, sd * 125).p; prims.body.push(S.capsule(a, b, 0.008, 0.006).color(0x7a5a66).pbr(wet).paint(0.004, -0.005)); }
  // ---- no eyes: blank white discs where they would be ----
  eyes(K, 'head', surfer(headHull), 0.72, CY + 0.12, 0.066, { iris: 0xf8f8f4, white: 0xf8f8f4, pupil: 0xf8f8f4, rim: 0xd0d4d8, shape: 'none', rough: 0.35 }, { socket: 0x8a94a0, yaw: 68, pitch: -6, inset: 0.6 });
  // ---- the mouth: an upturned gape, needles that do not fit inside it ----
  const JW = addJaw(K, 'head', { tip: 0.98, hinge: 0.5, yT: CY + 0.07, yH: CY - 0.1, mouth, sk, palate: 0.05, tongue: 0.02, tongueCol: 0x7a4a5a, back: 0.06, belly, bellyLine: (z) => at(z).y - at(z).h * 0.4, wet, jawTip: 0.985, wk: 1.0 });
  const sfH = surfer(headHull), sfJ = surfer(JW.jawHull);
  teeth(hard.head, sfH, { z0: 0.58, z1: 0.95, n: 9, mY: JW.mY, up: 1, r: 0.014, len: (i) => [0.17, 0.09, 0.13, 0.08][i % 4], col: tooth, hook: 0.3, rake: 10, splay: 14, inset: 0.5, lod: 2 });
  const jawHard = [];
  teeth(jawHard, sfJ, { z0: 0.6, z1: 0.96, n: 8, mY: JW.mY, up: -1, r: 0.015, len: (i) => [0.22, 0.11, 0.26, 0.13][i % 4], col: tooth, hook: 0.3, rake: -6, splay: 18, inset: 0.4, lod: 2 });
  for (const x of [-0.03, 0.03]) jawHard.push(spike(0.2, 0.012, 0.3, 5).rot(14, 0, x * 200).at(x, JW.mY(0.97) - 0.01, 0.97).color(tooth).pbr(0.25));
  // ---- fins: thin and ragged, the tail a fan of spines ----
  const finA = mix(base, 0xa8b4bc, 0.3), finB = 0x7a8894;
  const dTop = (z) => 0.13 * smooth((0.12 - z) / 0.12) * (1 - smooth((-0.62 - z) / 0.2)) * (0.7 + 0.3 * Math.abs(Math.sin(z * 26)));
  strip(K, 0.12, -0.8, (z) => at(z).y + at(z).h - 0.02, (z) => at(z).y + at(z).h + dTop(z), finA, finB, { step: 0.025, rows: 3, rays: 120 });
  strip(K, -0.3, -0.88, (z) => at(z).y - at(z).h + 0.02, (z) => at(z).y - at(z).h - 0.09 * smooth((-0.3 - z) / 0.12) * (1 - smooth((-0.72 - z) / 0.16)), finA, finB, { step: 0.03, rows: 2, rays: 120 });
  hard.tail3.push(...place(fan([{ a: 34, len: 0.3 }, { a: 58, len: 0.36 }, { a: 80, len: 0.3 }, { a: 100, len: 0.3 }, { a: 122, len: 0.36 }, { a: 146, len: 0.3 }], finA, finB, shadow, { dip: 0.3, rows: 3, sub: 3, spineR: 0.009, rays: 5 }), 0, 0, 0, 0, at(-1.04).y, -1.02));
  const nodes = K.nodes({ detail: { default: 0.5, head: 0.62, body: 0.5 }, minRes: { tail2: 26, tail3: 30 } });
  nodes.push(JW.node(jawHard, 20, 0.62));
  const pec = (sd) => [fin({ span: 0.3, chord: 0.2, peak: 0.4, root: 0.5, tip: 0.5, pw: 1.0, sweep: 0.4, curve: 1.3, thick: 0.06, rows: 7 }).shade((x, y) => mix(finA, finB, clamp(y / 0.3, 0, 1) ** 1.5 * (Math.sin(y * 90 + x * 30) > 0.4 ? 1 : 0.7))).pbr(wet)];
  const fx = at(0.2).w - 0.04;
  nodes.push(finNode(K, 'finL', 'body', [fx, CY - 0.1, 0.2], [-16, -30, -112], pec(1)), finNode(K, 'finR', 'body', [-fx, CY - 0.1, 0.2], [-16, 30, 112], pec(-1)));
  // ---- the lure: a jointed stalk rooted behind the brow, arching forward over the mouth, a lamp at its end ----
  const LR = [0, CY + 0.3, 0.6], LL = [0.27, 0.27, 0.22], stalkCol = (y0) => (x, y) => mix(base, shadow, clamp(0.25 + 0.5 * Math.sin((y + y0) * 60), 0, 1) * 0.6);
  LL.forEach((L, j) => {
    const r0 = 0.03 - j * 0.007, r1 = r0 - 0.007, piece = [H.tube([[0, 0, 0], [0, L * 0.5, 0], [0, L, 0]], [r0, (r0 + r1) / 2, r1], 4, 6).shade(stalkCol(j * 0.3)).pbr(wet), H.sphere(r0 * 1.15, 8).color(mix(base, shadow, 0.3)).pbr(wet)];
    if (j === 2) {
      piece.push(H.sphere(0.04, 10).scale(1, 1.2, 1).at(0, L + 0.02, 0).color(mix(base, shadow, 0.3)).pbr(wet));
      piece.push(H.sphere(0.08, 14).at(0, L + 0.1, 0).shade((x, y, z) => (Math.sin(Math.atan2(z, x) * 4) > 0.86 ? 0x8a4a14 : null)).color(amber).pbr(0.3).glow(0.95));
      for (let k = 0; k < 4; k++) { const a = k * 1.57 + 0.4; piece.push(whisker([[0, L + 0.16, 0], [Math.cos(a) * 0.07, L + 0.25, Math.sin(a) * 0.07], [Math.cos(a) * 0.13, L + 0.16, Math.sin(a) * 0.13]], 0.009, amber, 0xffb050, 8).glow(0.7).lod(1)); }
    }
    nodes.push({ name: `lure${j}`, parent: j ? `lure${j - 1}` : 'head', rig: 'lure', pos: j ? [0, LL[j - 1], 0] : sub(LR, K.ORG.head), rot: [[6, 0, 0], [36, 0, 0], [44, 0, 0]][j], hard: piece });
  });
  return { kind: 'glassAngler', nodes };
}
function animGlassAngler(model, ctx) {
  const rig = model?.userData?.rig; if (!rig) return;
  const t = fin0(ctx?.t), phase = fin0(ctx?.phase);
  // it hangs in the water sculling with its tail; the lamp sways and jigs; now and then the whole fish lunges at it, gaping
  const w = t * 1.6 + phase, c = frac(t * 0.13 + phase * 0.21), lunge = pulse(c, 0.0, 0.3), gape = pulse(c, 0.04, 0.34);
  R(rig.body, Math.sin(w * 0.5) * 0.03 - lunge * 0.1, Math.sin(w) * 0.05, Math.sin(w * 0.5 + 1) * 0.04);
  P(rig.body, 0, Math.sin(w * 0.6) * 0.02 + lunge * 0.03, lunge * 0.08);
  R(rig.head, -lunge * 0.16, -Math.sin(w) * 0.04, 0);
  R(rig.jaw, 0.04 + gape * 0.5 + Math.max(0, Math.sin(t * 0.9 + phase)) * 0.06);
  (rig.tail || []).forEach((n, i) => R(n, 0, Math.sin(w - 0.9 - i * 0.75) * (0.12 + i * 0.07), 0));
  (rig.fins || []).forEach((n, i) => { const sg = i % 2 ? -1 : 1; R(n, Math.sin(w * 1.3 + 0.5) * 0.22, 0, sg * Math.sin(w * 1.3) * 0.26); });
  const jig = Math.sin(t * 5.2 + phase) * Math.max(0, Math.sin(t * 0.7 + phase)) ** 3;
  (rig.lure || []).forEach((n, i) => R(n, Math.sin(w * 0.7 - i * 0.6) * 0.06 + jig * 0.07 * (i + 1) - lunge * 0.1, 0, Math.sin(w * 0.5 - i * 0.8) * 0.09));
}

// =====================================================================================
// SUNKEN BRONZE TITAN: the Umbral Remnant's sea-beast. One of the harbour colossi of the drowned capital, wading on the
// sea floor with its head and shoulders above water: a robed, masked figure in bronze gone green, crusted with coral and
// barnacles, weed hanging from its outstretched arm, one hand broken off, pale light in the slits of its mask
// =====================================================================================
function sunkenTitanDesc(def) {
  const verd = mix(num(def.color, 0x4a6a62), 0x6ab49a, 0.22), verdLt = 0x6ab49a, bronze = 0x7a5e34, dark = 0x1c2622, gilt = 0x9a8448, pale = 0xe6f2e2, weed = 0x2e5a34, weedLt = 0x6a8a3a, coralA = 0xd87a6a, coralB = 0xe8a070;
  const bz = (p) => p.color(verd).pbr(0.6, 0.55).bump(0.004, 26).tint(0.26, 6);
  const lt = (p) => p.color(verdLt).pbr(0.7, 0.4).tint(0.2, 9);
  const SY = 0.46, SX = 0.35;
  // ---- the body: a column of robe going down into the sea, a deep chest, heavy draped shoulders ----
  const body = [
    bz(S.cone(0.42, 0.3, 1.0, 0.05).at(0, -0.56, 0)),
    bz(S.ellipsoid(0.31, 0.4, 0.23).at(0, 0.16, 0).blend(0.08)),
    bz(S.ellipsoid(0.42, 0.17, 0.25).at(0, 0.43, -0.01).blend(0.07)),
    ...S.mirrorX([bz(S.ellipsoid(0.13, 0.1, 0.16).at(SX - 0.01, SY + 0.01, 0).blend(0.05)), bz(S.ellipsoid(0.07, 0.2, 0.14).at(SX + 0.03, SY - 0.18, -0.03).blend(0.05))]),
    bz(S.cone(0.2, 0.13, 0.22, 0.03).at(0, 0.6, 0).blend(0.05)),
  ];
  const sfB = surfer(body.slice());
  // the folds of the robe, a stole across the chest, the disc of the eclipse on the breast
  for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2 + 0.26, c = Math.sin(a), s = Math.cos(a); body.push(bz(S.capsule([c * 0.27, 0.3, s * 0.19], [c * 0.4, -1.02, s * 0.4], 0.028, 0.055).blend(0.03))); }
  body.push(lt(S.box(1.0, 0.11, 0.7, 0.02).rot(0, 0, -30).at(0, 0.22, 0)).paint(0.012, 0.007), S.box(1.0, 0.012, 0.7, 0.003).rot(0, 0, -30).at(0.03, 0.27, 0).color(gilt).pbr(0.4, 0.8).paint(0.004, 0.003));
  body.push(S.cyl(0.1, 0.05, 0.01).rot(90, 0, 0).at(0.0, 0.33, 0.235).color(dark).pbr(0.4, 0.6).blend(0.01), S.torus(0.105, 0.016).rot(90, 0, 0).at(0, 0.33, 0.25).color(gilt).pbr(0.4, 0.8).blend(0.006));
  // streaks where a thousand years of rain ran down it, and the dark tide-line
  for (let i = 0; i < 16; i++) { const a = rnd(i, 21) * PI * 2, c = Math.sin(a), s = Math.cos(a), y0 = 0.5 - rnd(i, 22) * 0.4, p0 = sfB([c * 0.8, y0, s * 0.8], [-c, 0, -s]), p1 = sfB([c * 0.8, y0 - 0.25 - rnd(i, 23) * 0.3, s * 0.8], [-c, 0, -s]); body.push(S.capsule(p0, p1, 0.016, 0.006).color(i % 3 ? verdLt : bronze).pbr(0.7, 0.4).paint(0.012, 0)); }
  body.push(S.cyl(0.6, 0.2, 0.02).at(0, -0.02, 0).color(mix(verd, 0x1a2a22, 0.6)).pbr(0.5, 0.3).paint(0.05, 0));
  const bodyHard = [];
  for (let i = 0; i < 46; i++) {
    const a = rnd(i, 31) * PI * 2, c = Math.sin(a), s = Math.cos(a), y = -0.08 + rnd(i, 32) ** 1.6 * 0.6, p = sfB([c * 0.9, y, s * 0.9], [-c, 0, -s]), r = 0.012 + rnd(i, 33) * 0.016;
    if (Math.hypot(p[0], p[2]) < 0.05) continue;
    bodyHard.push(barnacle(r, [p[0] - c * r * 0.2, p[1], p[2] - s * r * 0.2], [c, 0.35, s]).lod(r > 0.02 ? 2 : 1));
  }
  // coral on the left shoulder and the breast: little trees of it
  const coral = (p, n, s, seed) => { const out = []; for (let i = 0; i < n; i++) { const a = rnd(i, seed) * PI * 2, sp = 0.3 + rnd(i, seed + 1) * 0.5, h = s * (0.6 + rnd(i, seed + 2) * 0.6); out.push(H.tube([p, [p[0] + Math.cos(a) * sp * h * 0.4, p[1] + h * 0.55, p[2] + Math.sin(a) * sp * h * 0.4], [p[0] + Math.cos(a) * sp * h, p[1] + h, p[2] + Math.sin(a) * sp * h * 0.9]], [s * 0.16, s * 0.11, s * 0.07], 4, 5).color(i % 2 ? coralA : coralB).pbr(0.8).lod(i % 2 ? 1 : 2)); } return out; };
  bodyHard.push(...coral(sfB([SX, 0.9, 0.04], [0, -1, 0]), 6, 0.13, 41), ...coral(sfB([-0.14, 0.05, 0.6], [0, 0, -1]), 5, 0.1, 44), ...coral(sfB([-SX - 0.02, 0.9, -0.06], [0, -1, 0]), 3, 0.08, 47));
  for (let i = 0; i < 7; i++) { const a = (i / 7) * PI * 2 + 0.4, c = Math.sin(a), s = Math.cos(a), p = sfB([c * 0.9, 0.02, s * 0.9], [-c, 0, -s]), L = 0.2 + rnd(i, 51) * 0.2; bodyHard.push(streamer([p, [p[0] + c * 0.05, p[1] - L * 0.4, p[2] + s * 0.05], [p[0] + c * 0.08, p[1] - L, p[2] + s * 0.08]], 0.035, 0.008, [c, 0.2, s], weed, weedLt, 0.5, 7).pbr(0.5).lod(1)); }
  const nodes = [ROOT, { name: 'body', parent: 'root', rig: 'body', pos: [0, 0, 0], prims: body, hard: bodyHard, detail: 0.36 }];
  // ---- the head: a cowl, and in it the long blank mask of the old empire with light in its slits ----
  {
    const head = [
      bz(S.ellipsoid(0.17, 0.2, 0.185).at(0, 0.15, -0.03)),
      bz(S.cone(0.2, 0.15, 0.2, 0.03).at(0, -0.02, -0.03).blend(0.04)),
      S.ellipsoid(0.14, 0.17, 0.12).at(0, 0.13, 0.1).cut(0.012).color(dark),
      S.ellipsoid(0.105, 0.165, 0.07).at(0, 0.12, 0.105).color(gilt).pbr(0.5, 0.7).tint(0.3, 14).blend(0.004),
      S.box(0.2, 0.03, 0.045, 0.01).at(0, 0.2, 0.158).color(gilt).pbr(0.5, 0.7).blend(0.008),
      S.box(0.03, 0.17, 0.045, 0.01).at(0, 0.115, 0.165).color(gilt).pbr(0.5, 0.7).blend(0.008),
      ...S.mirrorX([S.box(0.07, 0.016, 0.06, 0.004).at(0.055, 0.155, 0.17).cut(0.003).color(dark), S.ellipsoid(0.03, 0.05, 0.02).at(0.07, 0.07, 0.15).color(verdLt).pbr(0.7, 0.4).paint(0.012, 0)]),
      S.box(0.06, 0.01, 0.05, 0.003).at(0, 0.015, 0.165).cut(0.003).color(dark),
      bz(S.torus(0.165, 0.028).rot(78, 0, 0).at(0, 0.14, 0.085).blend(0.012)),
    ];
    const headHard = [...H.mirrorX([H.box(0.064, 0.013, 0.012, 0.003).at(0.055, 0.155, 0.142).color(pale).pbr(0.5).glow(1.6)])];
    // the radiate crown behind the cowl: a broken ring, half its rays gone
    const arc = []; for (let k = 0; k <= 20; k++) { const a = (-70 + k * 12) * DEG; arc.push([Math.sin(a) * 0.27, 0.17 + Math.cos(a) * 0.27, -0.1]); }
    headHard.push(H.tube(arc, 0.02, 40, 6).shade((x, y, z) => (noise3(x * 20, y * 20, 3) > 0.62 ? gilt : mix(verd, verdLt, clamp(noise3(x * 9, y * 9, 1) * 1.4 - 0.2, 0, 1)))).pbr(0.6, 0.5));
    [-58, -34, -10, 14, 62, 110, 158].forEach((d, i) => { const a = d * DEG; headHard.push(aim(spike(i === 3 ? 0.1 : 0.17 + (i % 2) * 0.06, 0.022, 0, 4, 0.5), [Math.sin(a) * 0.28, 0.17 + Math.cos(a) * 0.28, -0.1], [Math.sin(a), Math.cos(a), 0]).shade((x, y) => (y > 0.7 ? gilt : null)).color(verd).pbr(0.6, 0.5)); });
    headHard.push(...coral([0.08, 0.33, -0.02], 4, 0.07, 55).map((h) => h.lod(1)), barnacle(0.02, [-0.13, 0.26, 0.04], [-0.6, 0.6, 0.2]).lod(1), barnacle(0.015, [-0.15, 0.2, 0.02], [-1, 0.2, 0.2]).lod(1));
    nodes.push({ name: 'head', parent: 'body', rig: 'head', pos: [0, 0.7, 0.02], rot: [6, 0, 0], prims: head, hard: headHard, detail: 0.82 });
  }
  // ---- the arms: the left held out over the water, weed hanging from it; the right broken off at the wrist ----
  const sleeve = (L, r0, r1, drop) => [bz(S.capsule([0, 0, 0], [0, 0, L], r0, r1)), bz(S.ellipsoid(r0 * 0.5, drop, L * 0.4).at(0, -drop * 0.75, L * 0.52).blend(0.05)), bz(S.torus(r1 * 1.05, 0.018).rot(90, 0, 0).at(0, 0, L - 0.03).blend(0.01))];
  const hang = (out, n, L, r, seed, k = 1) => { for (let i = 0; i < n; i++) { const z = L * (0.15 + 0.8 * rnd(i, seed)), len = k * (0.18 + rnd(i, seed + 1) * 0.3), x = (rnd(i, seed + 2) - 0.5) * r; out.push(streamer([[x, -r * 0.7, z], [x + 0.02, -r - len * 0.4, z - 0.02], [x - 0.01, -r - len * 0.75, z + 0.02], [x + 0.01, -r - len, z]], 0.04, 0.008, [1, 0, 0.3], i % 3 ? weed : weedLt, i % 3 ? weedLt : 0xa8a84a, 0.5, 8).pbr(0.5).lod(i % 2 ? 1 : 2)); } };
  {
    const L1 = 0.4, L2 = 0.36, up = sleeve(L1, 0.11, 0.09, 0.15), upH = [H.geo(coreGeo(0.1, 0.085, L1)).color(verd)];
    hang(upH, 5, L1, 0.11, 61);
    nodes.push({ name: 'armL', parent: 'body', rig: 'arms', pos: [SX, SY, 0.02], rot: [-12, 30, 0], prims: up, hard: upH, detail: 0.5 });
    const lo = sleeve(L2, 0.086, 0.066, 0.2), loH = [H.geo(coreGeo(0.08, 0.06, L2)).color(verd)];
    hang(loH, 8, L2, 0.09, 64, 1.5);
    loH.push(barnacle(0.018, [0.02, 0.085, L2 * 0.4], [0.2, 1, 0]).lod(1), barnacle(0.014, [-0.03, 0.08, L2 * 0.6], [-0.3, 1, 0]).lod(1));
    nodes.push({ name: 'foreL', parent: 'armL', rig: 'forearms', pos: [0, 0, L1], rot: [-8, -12, 0], prims: lo, hard: loH, detail: 0.5 });
    const hand = [bz(S.ellipsoid(0.058, 0.026, 0.075).at(0, 0, 0.07)), bz(S.capsule([0, 0, 0], [0, 0, 0.05], 0.05, 0.045))];
    [[-0.042, 0.11], [-0.014, 0.13], [0.015, 0.125], [0.042, 0.1]].forEach(([x, len]) => hand.push(bz(S.capsule([x, 0, 0.125], [x * 1.25, -0.012, 0.125 + len * 0.55], 0.017, 0.015).blend(0.012)), bz(S.capsule([x * 1.25, -0.012, 0.125 + len * 0.55], [x * 1.35, -0.04, 0.125 + len], 0.015, 0.012).blend(0.008))));
    hand.push(bz(S.capsule([-0.05, -0.005, 0.05], [-0.095, -0.02, 0.12], 0.02, 0.014).blend(0.012)));
    nodes.push({ name: 'handL', parent: 'foreL', rig: 'hands', pos: [0, 0, L2], rot: [14, 0, -20], prims: hand, hard: [H.geo(coreGeo(0.05, 0.04, 0.16)).color(verd)], detail: 0.85, minRes: 40 });
  }
  {
    const L1 = 0.4, L2 = 0.27, up = sleeve(L1, 0.11, 0.09, 0.15), upH = [H.geo(coreGeo(0.1, 0.085, L1)).color(verd)];
    nodes.push({ name: 'armR', parent: 'body', rig: 'arms', pos: [-SX, SY, 0.02], rot: [44, -12, 0], prims: up, hard: upH, detail: 0.5 });
    const lo = [bz(S.capsule([0, 0, 0], [0, 0, L2], 0.086, 0.07)), bz(S.ellipsoid(0.045, 0.14, L2 * 0.4).at(0, -0.1, L2 * 0.45).blend(0.05)), S.sphere(0.06).at(0, 0, L2 + 0.045).cut(0.006).color(dark)];
    const loH = [H.geo(coreGeo(0.08, 0.06, L2 - 0.02)).color(verd), H.cyl(0.045, 0.045, 0.01, 8).rot(90, 0, 0).at(0, 0, L2 - 0.03).color(0x0e1412).pbr(0.9)];
    for (let i = 0; i < 9; i++) { const a = (i / 9) * PI * 2; loH.push(aim(spike(0.03 + rnd(i, 71) * 0.06, 0.02, 0.2, 4, 0.4), [Math.cos(a) * 0.058, Math.sin(a) * 0.058, L2 - 0.02], [Math.cos(a) * 0.2, Math.sin(a) * 0.2, 1], a / DEG).shade((x, y) => (y > 0.5 ? bronze : null)).color(verd).pbr(0.5, 0.7).lod(1)); }
    hang(loH, 4, L2, 0.09, 74);
    nodes.push({ name: 'foreR', parent: 'armR', rig: 'forearms', pos: [0, 0, L1], rot: [-34, 10, 0], prims: lo, hard: loH, detail: 0.5 });
  }
  return { kind: 'sunkenTitan', nodes };
}
function animSunkenTitan(model, ctx) {
  const rig = model?.userData?.rig; if (!rig) return;
  const t = fin0(ctx?.t), phase = fin0(ctx?.phase);
  // it wades: each step heaves one shoulder forward and lets the whole statue settle; the mask turns slowly from side to
  // side; now and then the outstretched arm is raised and brought down flat on the water
  const w = t * 0.8 + phase, c = frac(t * 0.085 + phase * 0.17), raise = pulse(c, 0.0, 0.3), fall = pulse(c, 0.2, 0.36);
  R(rig.body, Math.abs(Math.sin(w)) * 0.03 + fall * 0.06, Math.sin(w) * 0.09, Math.sin(w) * 0.035);
  P(rig.body, 0, -Math.abs(Math.sin(w)) * 0.025, 0);
  R(rig.head, Math.sin(t * 0.23 + phase) * 0.04 - raise * 0.08, Math.sin(t * 0.31 + phase * 1.3) * 0.32 - Math.sin(w) * 0.06, 0);
  const A = rig.arms || [], F = rig.forearms || [];
  R(A[0], -raise * 0.75 + fall * 0.55 + Math.sin(w + 0.6) * 0.04, Math.sin(t * 0.4 + phase) * 0.1 - raise * 0.2, 0);
  R(F[0], -raise * 0.3 + fall * 0.2, Math.sin(t * 0.5 + phase) * 0.06, 0);
  R(A[1], Math.sin(w + PI) * 0.1, Math.sin(w) * 0.05, 0);
  R(F[1], Math.sin(w + PI - 0.5) * 0.08, 0, 0);
  (rig.hands || []).forEach((h) => R(h, raise * 0.3 - fall * 0.25, 0, 0));
}

export const creatures = {
  palmCrab: (def) => rigged(def, palmCrabDesc, 1.3),
  glassAngler: (def) => rigged(def, glassAnglerDesc),
  sunkenTitan: (def) => rigged(def, sunkenTitanDesc),
};
export const animators = {
  palmCrab: animPalmCrab,
  glassAngler: animGlassAngler,
  sunkenTitan: animSunkenTitan,
};
