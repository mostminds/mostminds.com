// The Carnival of Chaos: its booths, mini-game nodes, field works, set dressing and hoardings (the BOOTHS agent).
//
//   structures[key](def, w, h, place) -> Group centred on its footprint, resting on y = 0, front toward +Z
//   weapons[key](w, h, def)            -> Group with userData.turret (the barrel along +X), for the carnival's guns
//   boothFrame(view, alpha, t)         every frame (landView, through registry.BOOTHS): the mini-game nodes follow
//                                      their item.state (the wheel spins, targets pop up, the dunk seat drops, the
//                                      puck rises and the bell rings, ropes are cut, the fishbowl's glass breaks...),
//                                      and the light strings, bunting, door arches and carnival banners are laid once
//
// Every piece is built with the construction kit of props/carnival.js (repeated here because that module keeps it
// private): everything is emitted into vertex-coloured geometry for the shared sculpt material, built once per model,
// detail preset and LOD tier. Each mesh carries three tiers in userData.lod (rigkit's format: one mesh, its geometry
// swapped), so landView's structure LOD pass can drop a far booth to a few hundred triangles. Small repeated set
// dressing is built lean in one tier and drawn instanced by landView (structures.js `instanced: true`).
// Moving parts are their own meshes. Nothing here calls Math.random(): every shape is seeded.
import * as THREE from 'three';
import { S, H, rgb, noise3, fbm3, cells3, buildPartGeometry, sculptMaterial } from '../sculpt.js';
import { getDetail } from '../rigkit.js';

const LEVEL_H = 0.8;   // height of one walkable level (same value as models.js; importing it would be a cycle)
const COURSE = 0.2;    // castle ashlar course: four to a level, so every walk surface lands on a joint
const DEG = Math.PI / 180, TAU = Math.PI * 2;

// surface kinds: they decide how a vertex weathers (see Geo.weather)
const K_PLAIN = 0, K_STONE = 1, K_WOOD = 2, K_PLASTER = 3, K_ROOF = 4, K_CLOTH = 5, K_LEAF = 6;
// stone edge styles
const GROOVE = 0, CORNER = 1, CUT = 2;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
function hash1(a, b = 0, c = 0) {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** seeded random stream: builds must be repeatable, so nothing here ever calls Math.random() */
function rng(seed) {
  let s = seed | 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** translate, rotate (degrees, about X then Y then Z axes of the piece), uniform scale */
function M(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx * DEG, ry * DEG, rz * DEG, 'ZYX')), new THREE.Vector3(s, s, s));
}
/** a frame whose X axis runs from a to b, centred between them */
function along(a, b, up = [0, 1, 0]) {
  const x = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const L = x.length(); x.normalize();
  const u = new THREE.Vector3(up[0], up[1], up[2]);
  if (Math.abs(x.dot(u)) > 0.985) u.set(1, 0, 0);
  const z = new THREE.Vector3().crossVectors(x, u).normalize(), y = new THREE.Vector3().crossVectors(z, x);
  return { m: new THREE.Matrix4().makeBasis(x, y, z).setPosition((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), L };
}
const QUAL = { low: 0.6, medium: 0.8, high: 1, ultra: 1.2 };
// LOD tier being built: 0 near, 1 middle, 2 far. Segment counts fall with it, and fine() leaves small details out.
let TIER = 0;
const TQ = [1, 0.5, 0.28];
const qual = () => (QUAL[getDetail()] || 1) * TQ[TIER];
/** draw this detail only on tiers below t (fine() = near tier only, fine(2) = near and middle) */
const fine = (t = 1) => TIER < t;
// ---------- geometry accumulator ----------
class Geo {
  constructor() {
    this.P = []; this.N = []; this.C = []; this.A = []; this.K = []; this.I = [];
    this.n = 0; this.st = []; this.seg = { e: null, ne: null, bend: 0, up: null };
    this.rough = 0.9; this.metal = 0; this.glow = 0; this.kind = K_PLAIN; this.shades = []; this.moss = 1;
  }
  // A vertex passes through a chain of segments, innermost first: each applies its matrix, then (optionally)
  // wraps the result round a vertical drum, then hands on to the segment outside it.
  push(m) {
    this.st.push(this.seg);
    const s = this.seg, c = s.e ? new THREE.Matrix4().fromArray(s.e).multiply(m) : m;
    this.seg = { e: c.elements.slice(), ne: new THREE.Matrix3().getNormalMatrix(c).elements.slice(), bend: s.bend, up: s.up };
    return this;
  }
  pop() { this.seg = this.st.pop(); return this; }
  /** run fn with transform m in effect (nests) */
  in(m, fn) { this.push(m); fn(); this.pop(); return this; }
  /**
   * Run fn with its local XY plane wrapped round a vertical drum of radius R: x becomes arc length, z stays
   * "out". A negative R wraps the other way, so +z faces the axis (the inside of a vault or well).
   */
  bend(R, fn) { this.st.push(this.seg); this.seg = { e: null, ne: null, bend: R, up: this.seg }; fn(); this.seg = this.st.pop(); return this; }
  /** what the following vertices are made of */
  surf(kind, rough = 0.9, metal = 0, glow = 0) { this.kind = kind; this.rough = rough; this.metal = metal; this.glow = glow; return this; }
  v(x, y, z, nx, ny, nz, c) {
    for (let s = this.seg; s; s = s.up) {
      const e = s.e;
      if (e) {
        const px = e[0] * x + e[4] * y + e[8] * z + e[12], py = e[1] * x + e[5] * y + e[9] * z + e[13], pz = e[2] * x + e[6] * y + e[10] * z + e[14];
        const q = s.ne;
        const qx = q[0] * nx + q[3] * ny + q[6] * nz, qy = q[1] * nx + q[4] * ny + q[7] * nz, qz = q[2] * nx + q[5] * ny + q[8] * nz;
        x = px; y = py; z = pz; nx = qx; ny = qy; nz = qz;
      }
      if (s.bend) {
        const th = x / s.bend, si = Math.sin(th), co = Math.cos(th), rr = s.bend + z;
        x = si * rr; z = co * rr;
        const tx = nx * co + nz * si; nz = -nx * si + nz * co; nx = tx;
      }
    }
    const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    this.P.push(x, y, z); this.N.push(nx / l, ny / l, nz / l); this.C.push(c[0], c[1], c[2]);
    this.A.push(this.rough, this.metal, this.glow); this.K.push(this.kind);
    return this.n++;
  }
  /** vertex whose colour may be a function of its local position and normal */
  vc(x, y, z, nx, ny, nz, c) { return this.v(x, y, z, nx, ny, nz, typeof c === 'function' ? c(x, y, z, nx, ny, nz) : c); }
  /** triangle, wound to agree with its vertex normals (so mirrored and bent pieces need no special care) */
  tri(a, b, c) {
    const P = this.P, N = this.N, a3 = a * 3, b3 = b * 3, c3 = c * 3;
    const ux = P[b3] - P[a3], uy = P[b3 + 1] - P[a3 + 1], uz = P[b3 + 2] - P[a3 + 2];
    const vx = P[c3] - P[a3], vy = P[c3 + 1] - P[a3 + 1], vz = P[c3 + 2] - P[a3 + 2];
    const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
    if (fx * fx + fy * fy + fz * fz < 1e-16) return;
    const d = fx * (N[a3] + N[b3] + N[c3]) + fy * (N[a3 + 1] + N[b3 + 1] + N[c3 + 1]) + fz * (N[a3 + 2] + N[b3 + 2] + N[c3 + 2]);
    if (d < 0) this.I.push(a, c, b); else this.I.push(a, b, c);
  }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }

  /** flat polygon (fan) with one normal */
  poly(pts, nx, ny, nz, c) {
    const id = pts.map((p) => this.vc(p[0], p[1], p[2], nx, ny, nz, c));
    for (let i = 1; i < id.length - 1; i++) this.tri(id[0], id[i], id[i + 1]);
  }
  /** box centred on the origin with chamfered edges; normals are shared across each chamfer so it reads as a rounded arris */
  cbox(w, h, d, b, c) {
    b = Math.min(b, w / 2.02, h / 2.02, d / 2.02);
    const X = w / 2, Y = h / 2, Z = d / 2, id = [];
    for (let k = 0; k < 8; k++) {
      const sx = k & 1 ? 1 : -1, sy = k & 2 ? 1 : -1, sz = k & 4 ? 1 : -1;
      id.push([this.vc(sx * X, sy * (Y - b), sz * (Z - b), sx, 0, 0, c), this.vc(sx * (X - b), sy * Y, sz * (Z - b), 0, sy, 0, c), this.vc(sx * (X - b), sy * (Y - b), sz * Z, 0, 0, sz, c)]);
    }
    for (let a = 0; a < 3; a++) {
      const p = (a + 1) % 3, q = (a + 2) % 3;
      for (let s = 0; s < 2; s++) { // the two faces across axis a
        const k = (i, j) => (s << a) | (i << p) | (j << q);
        this.quad(id[k(0, 0)][a], id[k(1, 0)][a], id[k(1, 1)][a], id[k(0, 1)][a]);
      }
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { // the four edges along axis a
        const k0 = (i << p) | (j << q), k1 = k0 | (1 << a);
        this.quad(id[k0][p], id[k1][p], id[k1][q], id[k0][q]);
      }
    }
    for (let k = 0; k < 8; k++) this.tri(id[k][0], id[k][1], id[k][2]);
  }
  /** chamfered beam along X, centred, with `segs` stations so colour and warp can vary along its length */
  beam(L, h, d, b, c, segs = 1, warp = null) {
    b = Math.min(b, h / 2.02, d / 2.02, L / 2.02);
    const Y = h / 2, Z = d / 2, X = L / 2;
    const ring = [[Y - b, Z, 0, 1], [Y, Z - b, 1, 0], [Y, -(Z - b), 1, 0], [Y - b, -Z, 0, -1], [-(Y - b), -Z, 0, -1], [-Y, -(Z - b), -1, 0], [-Y, Z - b, -1, 0], [-(Y - b), Z, 0, 1]];
    const capP = [[Y - b, Z - b], [Y - b, -(Z - b)], [-(Y - b), -(Z - b)], [-(Y - b), Z - b]];
    let prev = null;
    for (let i = 0; i <= segs; i++) {
      const x = -X + b + ((L - 2 * b) * i) / segs;
      const w = warp ? warp(x) : null, oy = w ? w[0] : 0, oz = w ? w[1] : 0;
      const cur = ring.map(([y, z, ny, nz]) => this.vc(x, y + oy, z + oz, 0, ny, nz, c));
      if (prev) for (let k = 0; k < 8; k++) this.quad(prev[k], cur[k], cur[(k + 1) % 8], prev[(k + 1) % 8]);
      if (i === 0 || i === segs) {
        const s = i === 0 ? -1 : 1;
        const cap = capP.map(([y, z]) => this.vc(s * X, y + oy, z + oz, s, 0, 0, c));
        this.quad(cap[0], cap[1], cap[2], cap[3]);
        for (let q = 0; q < 4; q++) { this.tri(cur[2 * q], cur[2 * q + 1], cap[q]); this.quad(cur[2 * q + 1], cur[(2 * q + 2) % 8], cap[(q + 1) % 4], cap[q]); }
      }
      prev = cur;
    }
  }
  /** a beam from point a to point b (h along `up`, d sideways) */
  beamTo(a, b, h, d, bev, c, segs = 1, up = [0, 1, 0]) { const f = along(a, b, up); this.in(f.m, () => this.beam(f.L, h, d, bev, c, segs)); }
  /** surface of revolution about Y: profile [[radius, y], ...] listed bottom to top; sharp profile corners stay sharp */
  lathe(prof, seg, c, a0 = 0, a1 = TAU) {
    const ns = [];
    for (let k = 0; k < prof.length - 1; k++) { const dr = prof[k + 1][0] - prof[k][0], dy = prof[k + 1][1] - prof[k][1], l = Math.hypot(dr, dy) || 1; ns.push([dy / l, -dr / l]); }
    const soft = (i, j) => ns[i][0] * ns[j][0] + ns[i][1] * ns[j][1] > 0.75;
    for (let k = 0; k < ns.length; k++) {
      const n0 = k > 0 && soft(k, k - 1) ? [ns[k][0] + ns[k - 1][0], ns[k][1] + ns[k - 1][1]] : ns[k];
      const n1 = k < ns.length - 1 && soft(k, k + 1) ? [ns[k][0] + ns[k + 1][0], ns[k][1] + ns[k + 1][1]] : ns[k];
      let pa = -1, pb = -1;
      for (let s = 0; s <= seg; s++) {
        const an = lerp(a0, a1, s / seg), co = Math.cos(an), si = Math.sin(an);
        const a = this.vc(prof[k][0] * co, prof[k][1], prof[k][0] * si, n0[0] * co, n0[1], n0[0] * si, c);
        const b = this.vc(prof[k + 1][0] * co, prof[k + 1][1], prof[k + 1][0] * si, n1[0] * co, n1[1], n1[0] * si, c);
        if (s) this.quad(pa, a, b, pb);
        pa = a; pb = b;
      }
    }
  }
  /** frustum up +Y from the origin with optional end discs */
  cyl(r0, r1, h, seg, c, capB = false, capT = true) {
    this.lathe([[r0, 0], [r1, h]], seg, c);
    for (const [on, r, y, ny] of [[capB, r0, 0, -1], [capT, r1, h, 1]]) {
      if (!on || r <= 0) continue;
      const ce = this.vc(0, y, 0, 0, ny, 0, c);
      let p = -1;
      for (let s = 0; s <= seg; s++) { const an = (s / seg) * TAU, q = this.vc(Math.cos(an) * r, y, Math.sin(an) * r, 0, ny, 0, c); if (s) this.tri(ce, p, q); p = q; }
    }
  }
  /**
   * A moulding: profile [[out, y], ...] listed bottom to top, standing out toward +Z and swept along X
   * over -L/2..L/2. mitreL/R = 1 lengthens that end by each point's own projection (outside corner),
   * -1 shortens it (inside corner). capL/R closes a free end.
   */
  mould(prof, L, c, mitreL = 0, mitreR = 0, segs = 1, capL = false, capR = false) {
    const ns = [];
    for (let k = 0; k < prof.length - 1; k++) { const dz = prof[k + 1][0] - prof[k][0], dy = prof[k + 1][1] - prof[k][1], l = Math.hypot(dz, dy) || 1; ns.push([dy / l, -dz / l]); }
    const soft = (i, j) => ns[i][0] * ns[j][0] + ns[i][1] * ns[j][1] > 0.75;
    const xl = (p) => -L / 2 - mitreL * p[0], xr = (p) => L / 2 + mitreR * p[0];
    for (let k = 0; k < ns.length; k++) {
      const n0 = k > 0 && soft(k, k - 1) ? [ns[k][0] + ns[k - 1][0], ns[k][1] + ns[k - 1][1]] : ns[k];
      const n1 = k < ns.length - 1 && soft(k, k + 1) ? [ns[k][0] + ns[k + 1][0], ns[k][1] + ns[k + 1][1]] : ns[k];
      let pa = -1, pb = -1;
      for (let s = 0; s <= segs; s++) {
        const f = s / segs;
        const a = this.vc(lerp(xl(prof[k]), xr(prof[k]), f), prof[k][1], prof[k][0], 0, n0[1], n0[0], c);
        const b = this.vc(lerp(xl(prof[k + 1]), xr(prof[k + 1]), f), prof[k + 1][1], prof[k + 1][0], 0, n1[1], n1[0], c);
        if (s) this.quad(pa, a, b, pb);
        pa = a; pb = b;
      }
    }
    if (capL) this.poly(prof.map((p) => [xl(p), p[1], p[0]]), -1, 0, 0, c);
    if (capR) this.poly(prof.map((p) => [xr(p), p[1], p[0]]), 1, 0, 0, c);
  }
  /** parametric surface fn(u, v) -> [x, y, z] over 0..1 with smooth normals; c may be an rgb or c(x, y, z, nx, ny, nz, u, v) */
  sheet(nu, nv, fn, c, wrapU = false, flip = false) {
    const pts = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pts.push(fn(i / nu, j / nv));
    const at = (i, j) => pts[j * (nu + 1) + i];
    const id = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const a = at(wrapU ? (i === 0 ? nu - 1 : i - 1) : Math.max(0, i - 1), j), b = at(wrapU ? (i === nu ? 1 : i + 1) : Math.min(nu, i + 1), j);
      const d = at(i, Math.max(0, j - 1)), e = at(i, Math.min(nv, j + 1));
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = e[0] - d[0], vy = e[1] - d[1], vz = e[2] - d[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (nx * nx + ny * ny + nz * nz < 1e-18) { nx = 0; ny = 1; nz = 0; }
      if (flip) { nx = -nx; ny = -ny; nz = -nz; }
      const l = Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx /= l; ny /= l; nz /= l;
      const p = at(i, j);
      id.push(this.v(p[0], p[1], p[2], nx, ny, nz, typeof c === 'function' ? c(p[0], p[1], p[2], nx, ny, nz, i / nu, j / nv) : c));
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const o = j * (nu + 1) + i; this.quad(id[o], id[o + 1], id[o + nu + 2], id[o + nu + 1]); }
  }
  /** tube through points; rad is a number or one radius per point; c may be c(x, y, z, nx, ny, nz, t) */
  tube(pts, rad, radial, c, caps = true) {
    const n = pts.length, rings = [];
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2];
      const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
      if (i === 0) { if (Math.abs(ty) < 0.9) { nx = 0; ny = 1; nz = 0; } else { nx = 1; ny = 0; nz = 0; } }
      const d = nx * tx + ny * ty + nz * tz; nx -= d * tx; ny -= d * ty; nz -= d * tz; // carry the frame along without twisting
      const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      const bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx;
      const r = typeof rad === 'number' ? rad : rad[i], p = pts[i], ring = [];
      for (let k = 0; k <= radial; k++) {
        const an = (k / radial) * TAU, co = Math.cos(an), si = Math.sin(an);
        const ox = nx * co + bx * si, oy = ny * co + by * si, oz = nz * co + bz * si;
        const x = p[0] + ox * r, y = p[1] + oy * r, z = p[2] + oz * r;
        ring.push(this.v(x, y, z, ox, oy, oz, typeof c === 'function' ? c(x, y, z, ox, oy, oz, i / (n - 1), k) : c));
      }
      if (i) for (let k = 0; k < radial; k++) this.quad(rings[i - 1][k], ring[k], ring[k + 1], rings[i - 1][k + 1]);
      rings.push(ring);
      if (caps && (i === 0 || i === n - 1) && r > 0) {
        const s = i === 0 ? -1 : 1, cc = typeof c === 'function' ? c(p[0], p[1], p[2], tx * s, ty * s, tz * s, i ? 1 : 0, 0) : c;
        const ce = this.v(p[0], p[1], p[2], tx * s, ty * s, tz * s, cc);
        const rim = ring.map((_, k) => { const an = (k / radial) * TAU, co = Math.cos(an), si = Math.sin(an); return this.v(p[0] + (nx * co + bx * si) * r, p[1] + (ny * co + by * si) * r, p[2] + (nz * co + bz * si) * r, tx * s, ty * s, tz * s, cc); });
        for (let k = 0; k < radial; k++) this.tri(ce, rim[k], rim[k + 1]);
      }
    }
  }
  /** small dome standing on the local XY plane toward +Z: nail heads, studs, rivets */
  stud(r, c, seg = 6, hgt = 0.7) {
    const tip = this.vc(0, 0, r * hgt, 0, 0, 1, c);
    let pa = -1, pb = -1;
    for (let s = 0; s <= seg; s++) {
      const an = (s / seg) * TAU, co = Math.cos(an), si = Math.sin(an);
      const a = this.vc(co * r, si * r, 0, co, si, 0.25, c), b = this.vc(co * r * 0.62, si * r * 0.62, r * hgt * 0.72, co * 0.6, si * 0.6, 0.8, c);
      if (s) { this.quad(pa, a, b, pb); this.tri(pb, b, tip); }
      pa = a; pb = b;
    }
  }
  /** merge a BufferGeometry: c = rgb, c(x, y, z, nx, ny, nz), or omitted to keep the geometry's own baked colour and finish */
  add(geo, c) {
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const p = geo.attributes.position, nr = geo.attributes.normal, col = geo.attributes.color, pb = geo.attributes.aPbr, base = this.n;
    const keep = [this.rough, this.metal, this.glow];
    for (let i = 0; i < p.count; i++) {
      if (pb && !c) { this.rough = pb.getX(i); this.metal = pb.getY(i); this.glow = pb.getZ(i); }
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), nx = nr.getX(i), ny = nr.getY(i), nz = nr.getZ(i);
      this.v(x, y, z, nx, ny, nz, c ? (typeof c === 'function' ? c(x, y, z, nx, ny, nz) : c) : col ? [col.getX(i), col.getY(i), col.getZ(i)] : [0.6, 0.6, 0.6]);
    }
    [this.rough, this.metal, this.glow] = keep;
    const ix = geo.index, cnt = ix ? ix.count : p.count;
    for (let i = 0; i < cnt; i += 3) this.tri(base + (ix ? ix.getX(i) : i), base + (ix ? ix.getX(i + 1) : i + 1), base + (ix ? ix.getX(i + 2) : i + 2));
  }
  /** mesh a sculpt part ({ prims, hard }) and merge it */
  sculpt(part, res, ao = 0.75) { const geo = buildPartGeometry(part, { res: res * qual(), ao }); if (geo) this.add(geo); }

  /**
   * One dressed stone lying on the local XY plane and facing +Z, filling the cell (u0, v0)-(u1, v1).
   * Its face stands o.r proud; the joint round it is a V groove that bottoms out on the cell edge at
   * z = 0, so neighbouring stones share those edge vertices' positions and the wall is watertight.
   * Edge styles: GROOVE (a joint), CORNER (the face runs o.r past the edge to meet the stone of the face
   * round an outside corner), CUT (sawn off flush at the edge).
   */
  stone(u0, v0, u1, v1, o, eL, eR, eB, eT, sd) {
    const r = o.r, b = Math.min(o.b, (u1 - u0) * 0.3, (v1 - v0) * 0.3);
    const h1 = hash1(sd, 11), h2 = hash1(sd, 23), h3 = hash1(sd, 37);
    const nx = clamp(Math.round((u1 - u0) / o.cell), 1, 7), ny = clamp(Math.round((v1 - v0) / o.cell), 1, 5);
    const a0 = u0 + (eL === GROOVE ? b : eL === CORNER ? -r : 0), a1 = u1 - (eR === GROOVE ? b : eR === CORNER ? -r : 0);
    const c0 = v0 + (eB === GROOVE ? b : eB === CORNER ? -r : 0), c1 = v1 - (eT === GROOVE ? b : eT === CORNER ? -r : 0);
    const rm = o.flat ? 1 : 0.7 + 0.45 * h1;
    const base = mul(o.pal[Math.floor(h2 * o.pal.length) % o.pal.length], 1 + o.var * (h3 * 2 - 1));
    const chipAt = (k, ea, eb) => (ea === GROOVE && eb === GROOVE && hash1(sd, 51 + k) < o.chip ? (0.25 + 0.5 * hash1(sd, 61 + k)) * Math.min(u1 - u0, v1 - v0, 0.22) * 0.5 : 0);
    const chips = [chipAt(0, eL, eB), chipAt(1, eR, eB), chipAt(2, eL, eT), chipAt(3, eR, eT)];
    const nf = o.nf, sx = sd * 0.173, eps = 0.35 / nf, W = nx + 1;
    const id = new Array(W * (ny + 1));
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      let pu = a0 + ((a1 - a0) * i) / nx, pv = c0 + ((c1 - c0) * j) / ny;
      const L = i === 0, R = i === nx, B = j === 0, T = j === ny;
      const n0 = noise3(pu * nf + sx, pv * nf, sx * 0.7), n1 = noise3((pu + eps) * nf + sx, pv * nf, sx * 0.7), n2 = noise3(pu * nf + sx, (pv + eps) * nf, sx * 0.7);
      let d = r * rm - o.rough * n0, lite = 0.9 + 0.2 * n0;
      let nX = ((n0 - n1) / eps) * o.bump * 0.02, nY = ((n0 - n2) / eps) * o.bump * 0.02;
      if ((L && eL === CORNER) || (R && eR === CORNER) || (B && eB === CORNER) || (T && eT === CORNER)) d = r;
      if (L) nX -= eL === CORNER ? 1 : eL === GROOVE ? 0.5 : 0; else if (R) nX += eR === CORNER ? 1 : eR === GROOVE ? 0.5 : 0;
      if (B) nY -= eB === CORNER ? 1 : eB === GROOVE ? 0.5 : 0; else if (T) nY += eT === CORNER ? 1 : eT === GROOVE ? 0.5 : 0;
      if ((L || R) && (B || T)) {
        const cs = chips[(R ? 1 : 0) + (T ? 2 : 0)];
        if (cs) { pu += L ? cs : -cs; pv += B ? cs * 0.8 : -cs * 0.8; d *= 0.25; lite *= 1.1; nX *= 1.6; nY *= 1.6; }
        else lite *= 1.04;
      } else if (L || R || B || T) lite *= 1.03;
      id[j * W + i] = this.v(pu, pv, d, nX, nY, 1, [base[0] * lite, base[1] * lite, base[2] * lite]);
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = j * W + i; this.quad(id[q], id[q + 1], id[q + W + 1], id[q + W]); }
    // groove walls down to the joint line
    const per = [];
    for (let i = 0; i < nx; i++) per.push([i, 0, eB]);
    for (let j = 0; j < ny; j++) per.push([nx, j, eR]);
    for (let i = nx; i > 0; i--) per.push([i, ny, eT]);
    for (let j = ny; j > 0; j--) per.push([0, j, eL]);
    const m = o.mortar, out = per.map(([i, j]) => this.v(u0 + ((u1 - u0) * i) / nx, v0 + ((v1 - v0) * j) / ny, 0, i === 0 ? -1 : i === nx ? 1 : 0, j === 0 ? -1 : j === ny ? 1 : 0, 0.6, m));
    for (let k = 0; k < per.length; k++) {
      if (per[k][2] === CORNER) continue;
      const k2 = (k + 1) % per.length;
      this.quad(out[k], out[k2], id[per[k2][1] * W + per[k2][0]], id[per[k][1] * W + per[k][0]]);
    }
  }
  /** a dressed stone with any convex outline [[u, v], ...] on the local XY plane: voussoirs, flags, rubble */
  stonePoly(pts, o, sd, relief = o.r) {
    const n = pts.length, h1 = hash1(sd, 11), h2 = hash1(sd, 23), h3 = hash1(sd, 37);
    let cu = 0, cv = 0;
    for (const p of pts) { cu += p[0] / n; cv += p[1] / n; }
    const base = mul(o.pal[Math.floor(h2 * o.pal.length) % o.pal.length], 1 + o.var * (h3 * 2 - 1));
    const rm = o.flat ? 1 : 0.8 + 0.3 * h1, sx = sd * 0.173;
    const ce = this.v(cu, cv, relief * rm, 0, 0, 1, base);
    const inn = [], out = [];
    for (const p of pts) {
      const dx = p[0] - cu, dy = p[1] - cv, l = Math.hypot(dx, dy) || 1, k = Math.min(0.45, (o.b * 1.5) / l);
      const nz = noise3(p[0] * o.nf + sx, p[1] * o.nf, sx), lite = 0.92 + 0.18 * nz;
      inn.push(this.v(p[0] - dx * k, p[1] - dy * k, relief * rm - o.rough * nz, (dx / l) * 0.5, (dy / l) * 0.5, 1, [base[0] * lite, base[1] * lite, base[2] * lite]));
      out.push(this.v(p[0], p[1], 0, dx / l, dy / l, 0.6, o.mortar));
    }
    for (let k = 0; k < n; k++) { const k2 = (k + 1) % n; this.tri(ce, inn[k], inn[k2]); this.quad(out[k], out[k2], inn[k2], inn[k]); }
  }
  /** flat polygon with its own normal and a colour per corner (or one colour) */
  flat(pts, cols) {
    const a = pts[0], b = pts[1], c = pts[2];
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const id = pts.map((p, i) => this.v(p[0], p[1], p[2], nx, ny, nz, Array.isArray(cols[0]) ? cols[i] : cols));
    for (let i = 1; i < id.length - 1; i++) this.tri(id[0], id[i], id[i + 1]);
  }
  /**
   * A coursed face W x H on the local XY plane. o = stone style plus:
   *   ends [left, right, bottom, top] edge styles, holes [[u0, v0, u1, v1, edgeStyle?], ...] (keep them on course lines),
   *   holeEdge (style of a stone end at a hole), quoin [long, short] (alternating lengths at CORNER ends),
   *   wrap (the face goes right round a drum: courses start at staggered offsets and close on themselves).
   */
  ashlar(W, H, o) {
    const ch = o.course, ends = o.ends || [0, 0, 0, 0], holes = o.holes || [], he = o.holeEdge ?? CORNER;
    const lmin = o.len[0], lmax = o.len[1], rows = Math.ceil(H / ch - 1e-6);
    for (let j = 0; j < rows; j++) {
      const v0 = j * ch, v1 = Math.min(H, v0 + ch);
      if (v1 - v0 < 0.015) continue;
      const rnd = rng(o.seed * 7919 + j * 104729 + 13);
      const off = o.wrap ? rnd() * lmax : 0;
      let runs = [[off, off + W, ends[0], ends[1]]];
      for (const hl of holes) {
        if (hl[1] >= v1 - 1e-4 || hl[3] <= v0 + 1e-4) continue;
        for (const sh of o.wrap ? [0, W] : [0]) {
          const ha = hl[0] + sh, hb = hl[2] + sh, next = [];
          for (const [a, b, sa, sb] of runs) {
            if (hb <= a + 1e-4 || ha >= b - 1e-4) { next.push([a, b, sa, sb]); continue; }
            if (ha > a + 1e-4) next.push([a, ha, sa, hl[4] ?? he]);
            if (hb < b - 1e-4) next.push([hb, b, hl[4] ?? he, sb]);
          }
          runs = next;
        }
      }
      const eB = j === 0 ? ends[2] : GROOVE, eT = v1 >= H - 1e-6 ? ends[3] : GROOVE;
      let ri = 0;
      for (const [a, b, sa, sb] of runs) {
        const rem = b - a, cuts = [a];
        const first = o.quoin && sa === CORNER ? o.quoin[j % 2] : lmin * 0.55 + rnd() * (lmax - lmin * 0.55);
        const last = o.quoin && sb === CORNER ? o.quoin[1 - (j % 2)] : 0;
        if (first + last > rem - lmin * 0.5) { if (rem > lmax * 1.3) cuts.push(a + rem / 2); } else {
          let x = a + first; cuts.push(x);
          const end = b - last;
          while (end - x > lmax * 1.05) { let L = lmin + rnd() * (lmax - lmin); if (end - x - L < lmin * 0.75) L = (end - x) / 2; x += L; cuts.push(x); }
          if (last > 0) cuts.push(end);
        }
        cuts.push(b);
        for (let k = 0; k < cuts.length - 1; k++) {
          this.stone(cuts[k], v0, cuts[k + 1], v1, o, k === 0 ? sa : GROOVE, k === cuts.length - 2 ? sb : GROOVE, eB, eT, (o.seed * 131 + j * 977 + ri * 53 + k * 7 + 1) | 0);
        }
        ri++;
      }
    }
  }
  /** darken everything inside a box, fading over `soft` at its faces; ramp = [axis, sign] makes it strongest toward one face */
  shade(x0, y0, z0, x1, y1, z1, k, soft = 0.1, ramp = null) { this.shades.push([x0, y0, z0, x1, y1, z1, k, soft, ramp]); }

  // Dirt, damp and sun: one pass over the finished model so every piece ages the same way.
  weather() {
    const P = this.P, N = this.N, C = this.C, K = this.K;
    const moss = [0.1, 0.16, 0.045], mud = [0.11, 0.085, 0.05];
    for (let i = 0; i < this.n; i++) {
      const k = K[i], o = i * 3;
      const x = P[o], y = P[o + 1], z = P[o + 2], ny = N[o + 1];
      let r = C[o], g = C[o + 1], b = C[o + 2];
      if (k !== K_PLAIN) {
        let m = 0.9 + 0.2 * fbm3(x * 0.9 + 3.1, y * 0.9 + 1.3, z * 0.9 + 7.7, 2);
        const damp = smooth(0.55, 0, y) * (0.4 + 0.6 * noise3(x * 2.3 + 5, 1.7, z * 2.3));
        if (k === K_STONE) {
          const green = clamp(damp * 0.7 + (ny > 0.4 ? 0.2 * smooth(0.55, 0.8, noise3(x * 3.1, y * 3.1 + 9, z * 3.1)) : 0), 0, 0.65) * this.moss;
          r += (moss[0] - r) * green; g += (moss[1] - g) * green; b += (moss[2] - b) * green;
          m *= 1 - 0.3 * damp;
          m *= 1 - 0.1 * smooth(0.62, 0.9, noise3(x * 7 + 2, y * 0.55, z * 7)); // rain streaks
          if (ny > 0.6) m *= 1.05;
        } else if (k === K_WOOD) {
          r += (mud[0] - r) * damp * 0.5; g += (mud[1] - g) * damp * 0.5; b += (mud[2] - b) * damp * 0.5;
          if (ny > 0.6) { const l = (r + g + b) / 3; r += (l - r) * 0.25; g += (l - g) * 0.25; b += (l - b) * 0.25; m *= 1.06; }
        } else if (k === K_PLASTER) {
          r += (mud[0] * 2 - r) * damp * 0.55; g += (mud[1] * 2 - g) * damp * 0.55; b += (mud[2] * 2 - b) * damp * 0.55;
          m *= 1 - 0.12 * smooth(0.6, 0.9, noise3(x * 5 + 2, y * 0.5, z * 5));
        } else if (k === K_ROOF) {
          const green = ny > 0.2 ? 0.3 * smooth(0.6, 0.85, noise3(x * 2.2, y * 2.2 + 4, z * 2.2)) * this.moss : 0;
          r += (moss[0] - r) * green; g += (moss[1] - g) * green; b += (moss[2] - b) * green;
        } else if (k === K_CLOTH) {
          r += (mud[0] * 1.5 - r) * damp * 0.6; g += (mud[1] * 1.5 - g) * damp * 0.6; b += (mud[2] * 1.5 - b) * damp * 0.6;
        }
        r *= m; g *= m; b *= m;
      }
      // the carnival of rot: every canvas, board and fitting is stained, mouldy, slimed and rusted
      [r, g, b] = rotPass(k, this.A[o + 1], this.A[o + 2], x, y, z, ny, r, g, b);
      for (const s of this.shades) {
        const sf = s[7];
        const wx = Math.min(x - s[0], s[3] - x) / sf + 1, wy = Math.min(y - s[1], s[4] - y) / sf + 1, wz = Math.min(z - s[2], s[5] - z) / sf + 1;
        if (wx <= 0 || wy <= 0 || wz <= 0) continue;
        let w = Math.min(1, wx) * Math.min(1, wy) * Math.min(1, wz);
        if (s[8]) { const a = s[8][0], t = clamp(((a === 0 ? x : a === 1 ? y : z) - s[a]) / (s[a + 3] - s[a]), 0, 1); w *= s[8][1] > 0 ? t : 1 - t; }
        const f = 1 - s[6] * w;
        r *= f; g *= f; b *= f;
      }
      C[o] = r; C[o + 1] = g; C[o + 2] = b;
    }
  }
  build() {
    this.weather();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.P), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.N), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.C), 3));
    g.setAttribute('aPbr', new THREE.BufferAttribute(new Float32Array(this.A), 3));
    g.setIndex(new THREE.BufferAttribute(this.n > 65535 ? new Uint32Array(this.I) : new Uint16Array(this.I), 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

// ---------- the plague's weathering (the BOOTHS agent: the user wants a carnival of rot, not a clean fairground) ----------
const BILE_C = [0.42, 0.5, 0.08], MOULD_C = [0.3, 0.34, 0.1], STAIN_C = [0.24, 0.17, 0.07], RUST_C = [0.36, 0.14, 0.05], VERD_C = [0.2, 0.36, 0.26];
/**
 * One vertex's rot: cloth gets mould blooms, brown tide-marks rising from the ground, bile drips running down from its
 * seams and dark moth holes; boards rot green-black at the foot with fungus spots; metal rusts in patches and goes green.
 * Glowing vertices (bulbs, brews) are left alone.
 */
function rotPass(k, metal, glow, x, y, z, ny, r, g, b) {
  if (glow > 0.3) return [r, g, b];
  const mixTo = (c, t) => { r += (c[0] - r) * t; g += (c[1] - g) * t; b += (c[2] - b) * t; };
  if (k === K_CLOTH || k === K_ROOF) {
    const bloom = smooth(0.5, 0.78, noise3(x * 2.6 + 11, y * 2.2, z * 2.6 + 5));
    mixTo(MOULD_C, bloom * 0.65);
    mixTo(STAIN_C, smooth(0.9, 0.05, y) * (0.45 + 0.3 * noise3(x * 4, 3, z * 4)));
    const grime = 0.62 + 0.38 * noise3(x * 1.3 + 4, y * 1.6, z * 1.3); r *= grime; g *= grime; b *= grime;
    const drip = smooth(0.62, 0.9, noise3(x * 13 + z * 13, y * 0.9 + 2, 7)) * smooth(-0.2, 0.6, y);
    mixTo(BILE_C, drip * 0.6);
    if (cells3(x * 4.2 + 3, y * 4.2, z * 4.2) < 0.06) { r *= 0.22; g *= 0.2; b *= 0.18; }
  } else if (k === K_WOOD) {
    mixTo(MOULD_C, smooth(0.55, 0.8, noise3(x * 2.4 + 11, y * 2.4, z * 2.4 + 5)) * 0.5);
    mixTo(STAIN_C, smooth(0.8, 0.0, y) * 0.35);
    const grime = 0.7 + 0.3 * noise3(x * 1.7 + 4, y * 1.9, z * 1.7); r *= grime; g *= grime; b *= grime;
    mixTo([0.08, 0.1, 0.04], smooth(0.5, 0.0, y) * 0.5 + smooth(0.6, 0.85, noise3(x * 3 + 1, y * 3, z * 3)) * 0.35);
    if (cells3(x * 9 + 7, y * 9, z * 9) < 0.07) mixTo([0.62, 0.6, 0.3], 0.7);
  } else if (k === K_PLAIN && metal > 0.55) {
    const rust = smooth(0.42, 0.7, noise3(x * 5 + 2, y * 5, z * 5 + 9));
    mixTo(RUST_C, rust * 0.7);
    mixTo(VERD_C, smooth(0.66, 0.85, noise3(x * 7 + 9, y * 7, z * 7)) * 0.45);
  }
  return [r, g, b];
}

// ---------- shared construction ----------
function meshOf(geo) {
  const m = new THREE.Mesh(geo, sculptMaterial());
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
/** dressed-stone style from a base colour */
function stoneStyle(hex, o = {}) {
  const c = rgb(hex);
  return {
    r: 0.016, b: 0.014, cell: 0.1 / qual(), rough: 0.008, bump: 0.8, nf: 9, var: 0.11, chip: 0.14, course: COURSE, len: [0.3, 0.56], seed: 1,
    pal: [c, c, c, mix(c, rgb(0xbfa67a), 0.34), mix(c, rgb(0x6f7e8e), 0.34), mul(c, 0.84), mul(c, 1.1), mix(c, rgb(0xa98466), 0.3), mul(c, 0.72)],
    mortar: mul(mix(c, rgb(0x4a4238), 0.55), 0.42), ...o,
  };
}
const IRON = [0.035, 0.035, 0.04];
/** streaky timber colour: grain runs along the piece's local X */
const woodTint = (c, seed = 0) => (x, y, z) => mul(c, 0.78 + 0.34 * noise3(x * 1.7 + seed * 1.3, y * 23 + seed, z * 23 + seed * 0.7));
/**
 * The ground under a long building rolls a little, so everything that stands on it is carried a hand's breadth
 * below y = 0: a plain strip of footing under the face z = 0 of the current frame, from x0 to x1.
 */
function footing(g, x0, x1, col, z = 0, depth = 0.16) {
  const k = g.kind;
  g.surf(K_STONE, 0.97);
  const zz = z - 0.004;   // a hair behind the stone faces above it, so the two never fight for the same depth
  g.flat([[x0, 0.003, zz], [x1, 0.003, zz], [x1, -depth, zz], [x0, -depth, zz]], [mul(col, 0.6), mul(col, 0.6), mul(col, 0.4), mul(col, 0.4)]);
  g.kind = k;
}
const stoneTint = (c, seed = 0, f = 2.3) => (x, y, z) => mul(c, 0.9 + 0.2 * noise3(x * f + seed, y * f * 2.1, z * f + seed * 0.37));
/**
 * Rows of overlapping roof tiles on any surface. at(u, v) -> [x, y, z] with u 0..1 along a row and v 0..1 from
 * eave to ridge; count(row) = tiles in that row. o: pal, lift (how far a tile's foot stands off the one below),
 * lap, gap, round (rounded foot), wrap (rows close on themselves), seed.
 */
function tiles(g, rows, count, at, o) {
  const rnd = rng(o.seed * 977 + 5), lap = o.lap ?? 0.4, gap = o.gap ?? 0.07;
  const add = (a, n, k) => [a[0] + n[0] * k, a[1] + n[1] * k, a[2] + n[2] * k];
  for (let j = 0; j < rows; j++) {
    const n = Math.max(1, Math.round(count(j))), v0 = j / rows, v1 = Math.min(1, (j + 1 + lap) / rows), half = j % 2 ? 0.5 : 0;
    for (let i = o.wrap ? 0 : -1; i < n; i++) {
      let u0 = (i + half) / n, u1 = (i + 1 + half) / n;
      if (!o.wrap) { if (u1 <= 0.004 || u0 >= 0.996) continue; u0 = Math.max(0, u0); u1 = Math.min(1, u1); }
      const gp = (gap * 0.5) / n;
      const A = at(u0 + gp, v0), B = at(u1 - gp, v0), C = at(u1 - gp, v1), D = at(u0 + gp, v1);
      let nx = (B[1] - A[1]) * (D[2] - A[2]) - (B[2] - A[2]) * (D[1] - A[1]), ny = (B[2] - A[2]) * (D[0] - A[0]) - (B[0] - A[0]) * (D[2] - A[2]), nz = (B[0] - A[0]) * (D[1] - A[1]) - (B[1] - A[1]) * (D[0] - A[0]);
      const l = Math.hypot(nx, ny, nz);
      if (l < 1e-9) continue;
      const sg = ny < 0 ? -1 / l : 1 / l, N = [nx * sg, ny * sg, nz * sg];
      const lf = o.lift * (0.75 + 0.6 * rnd()), A2 = add(A, N, lf), B2 = add(B, N, lf);
      const base = mul(o.pal[Math.floor(rnd() * o.pal.length) % o.pal.length], 0.85 + 0.3 * rnd());
      const lo = mul(base, 1.08), hi = mul(base, 0.66), dk = mul(base, 0.42);
      if (o.round) {
        const m0 = at((u0 + u1) / 2, v0 - 0.32 / rows), m1 = at((u0 + u1) / 2, v0), Mt = add(m0, N, lf);
        g.flat([D, C, B2, Mt, A2], [hi, hi, lo, lo, lo]);
        g.flat([A2, Mt, m1, A], dk); g.flat([Mt, B2, B, m1], dk);
      } else {
        g.flat([D, C, B2, A2], [hi, hi, lo, lo]);
        g.flat([A2, B2, B, A], dk);
      }
      g.flat([A, A2, D], dk); g.flat([B, B2, C], dk);
    }
  }
}
/** half-round ridge tiles laid along the line a -> b */
function ridge(g, a, b, rad, col, seed) {
  const f = along(a, b), n = Math.max(1, Math.round(f.L / 0.2)), rnd = rng(seed * 13 + 3);
  g.in(f.m.clone().multiply(M(0, 0, 0, 0, 0, -90)), () => {
    for (let i = 0; i < n; i++) {
      const y0 = -f.L / 2 + (i * f.L) / n, c = mul(col, 0.82 + 0.32 * rnd());
      g.in(M(0, y0, 0), () => g.lathe([[rad * 1.12, 0], [rad * 1.12, 0.012], [rad * 0.94, f.L / n + 0.03]], 7, c, Math.PI * 0.42, Math.PI * 1.58));
    }
  });
}
const OAK = 0x4b3423;
const TERRACOTTA = [rgb(0xb5502f), rgb(0xa8452a), rgb(0xc0603a), rgb(0x9a4830), rgb(0xbb6b42), rgb(0x8f4a38)];
const SHINGLE = [rgb(0x7a6650), rgb(0x8a7862), rgb(0x6a5a4a), rgb(0x94826a), rgb(0x5e5248)];
/** a round log up +Y from the origin: ridged bark, sawn ends that show the heartwood */
function log(g, r0, r1, len, seed, o = {}) {
  const seg = o.seg || 12, vs = o.vseg || Math.max(2, Math.round(len / 0.22)), bark = o.bark || rgb(0x5d4830), heart = o.heart || rgb(0xc8a472), amp = o.amp ?? 0.1;
  const rad = (a, y, t) => lerp(r0, r1, t) * (1 + amp * (noise3(Math.cos(a) * 2.2 + seed, y * 1.6, Math.sin(a) * 2.2) - 0.5) + amp * 0.45 * (Math.abs(Math.sin(a * 5 + seed + y * 0.7)) - 0.5));
  g.surf(K_WOOD, 0.95);
  g.sheet(seg, vs, (u, v) => { const a = u * TAU, rr = rad(a, v * len, v); return [Math.cos(a) * rr, v * len, Math.sin(a) * rr]; }, (x, y, z) => mul(bark, 0.68 + 0.64 * noise3(x * 11 + seed, y * 1.4, z * 11)), true);
  for (const [on, y, t, ny] of [[o.capB, 0, 0, -1], [o.capT !== false, len, 1, 1]]) {
    if (!on) continue;
    const ce = g.v(0, y, 0, 0, ny, 0, mul(heart, 0.7));
    let pa = -1, pb = -1;
    for (let k = 0; k <= seg; k++) {
      const a = (k / seg) * TAU, rr = rad(a, y, t), co = Math.cos(a), si = Math.sin(a);
      const m = g.v(co * rr * 0.5, y, si * rr * 0.5, 0, ny, 0, mul(heart, 1.05)), e = g.v(co * rr, y, si * rr, 0, ny, 0, mul(heart, 0.8));
      if (k) { g.tri(ce, pa, m); g.quad(pa, pb, e, m); }
      pa = m; pb = e;
    }
  }
}
/** a log laid from point a to point b */
function logTo(g, a, b, r0, r1, seed, o) { const f = along(a, b); g.in(f.m.clone().multiply(M(-f.L / 2, 0, 0, 0, 0, -90)), () => log(g, r0, r1, f.L, seed, o)); }
/** rope through points: two-strand twist picked out in the colour */
function rope(g, pts, rad = 0.012, col = rgb(0xb89c68), radial = 6) {
  g.surf(K_CLOTH, 0.95);
  const L = pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1], p[2] - pts[i - 1][2]) : 0), 0);
  g.tube(pts, rad, radial, (x, y, z, nx, ny, nz, t, k) => mul(col, (k + Math.floor(t * L * 40)) % 2 ? 1.05 : 0.68), false);
}
/** a ring of rope lashed round something of radius R standing along local Y */
function lashing(g, R, turns = 3, rad = 0.011) {
  for (let i = 0; i < turns; i++) { const pts = []; for (let k = 0; k <= 12; k++) { const a = (k / 12) * TAU; pts.push([Math.cos(a) * (R + rad * 0.6), (i - (turns - 1) / 2) * rad * 1.9 + Math.sin(a + i) * rad * 0.4, Math.sin(a) * (R + rad * 0.6)]); } rope(g, pts, rad); }
}
/** a cask standing on the local origin */
function barrel(g, r, h, wood, seed = 0) {
  const n = 14, prof = (v) => r * (0.83 + 0.17 * Math.sin(Math.PI * (0.08 + v * 0.84)));
  g.surf(K_WOOD, 0.85);
  g.sheet(n * 2, 6, (u, v) => { const a = u * TAU, rr = prof(v); return [Math.cos(a) * rr, v * h, Math.sin(a) * rr]; },
    (x, y, z, nx, ny, nz, u) => { const i = Math.round(u * n * 2); return i % 2 ? mul(wood, 0.8 + 0.35 * hash1((i >> 1) % n, seed)) : mul(wood, 0.38); }, true);
  g.in(M(0, h - 0.025, 0), () => g.cyl(prof(1) * 0.9, prof(1) * 0.9, 0.001, 14, woodTint(mul(wood, 0.9), seed), false, true));
  g.lathe([[prof(1) * 0.9, h - 0.025], [prof(1) * 0.93, h], [prof(1), h]], 20, mul(wood, 0.7));
  g.surf(K_PLAIN, 0.5, 0.85);
  for (const v of [0.12, 0.36, 0.64, 0.88]) g.lathe([[prof(v - 0.03) + 0.004, (v - 0.03) * h], [prof(v) + 0.007, v * h], [prof(v + 0.03) + 0.004, (v + 0.03) * h]], 20, IRON);
}
/** one boulder on the local origin: a lump cut by random planes into facets, bedded in strata, cracked and mossed */
function boulder(g, rx, ry, rz, seed, col, nu = 48) {
  nu = Math.max(8, Math.round(nu / 2) * 2);
  const rnd = rng(seed * 71 + 3), planes = [];
  for (let i = 0; i < 13; i++) { const a = rnd() * TAU, y = rnd() * 1.9 - 0.6, l = Math.hypot(1, y); planes.push([Math.cos(a) / l, y / l, Math.sin(a) / l, 0.66 + rnd() * 0.34]); }
  planes.push([0, 1, 0, 0.8 + rnd() * 0.15]);
  const tiltA = rnd() * TAU, tilt = 0.12 + rnd() * 0.22, beds = 7 + rnd() * 3;
  const bedOf = (x, y, z) => (y / ry) * beds + ((x / rx) * Math.cos(tiltA) + (z / rz) * Math.sin(tiltA)) * tilt * beds;
  const crackOf = (x, y, z) => smooth(0.44, 0.5, 1 - Math.abs(noise3(x * 3.1 + seed * 2, y * 3.1, z * 3.1) - 0.5) * 2);
  const rad = (dx, dy, dz) => {
    let s = 0;
    for (const p of planes) { const d = dx * p[0] + dy * p[1] + dz * p[2]; if (d > 0.05) s += Math.pow(d / p[3], 26); }   // a nearly hard minimum over the cut planes
    let r = Math.min(s > 0 ? Math.pow(s, -1 / 26) : 1.2, 1.2);
    const bed = bedOf(dx * r * rx, dy * r * ry, dz * r * rz), fr = ((bed % 1) + 1) % 1;
    r *= 1 - 0.1 * smooth(0, 0.12, fr) * (1 - smooth(0.12, 0.3, fr)) * hash1(Math.floor(bed), seed)   // ledges where a bed has weathered back
      + 0.06 * (fbm3(dx * 2.6 + seed, dy * 2.6, dz * 2.6, 3) - 0.5) - 0.03 * crackOf(dx, dy, dz);
    return r;
  };
  g.surf(K_STONE, 0.96);
  g.sheet(nu, nu / 2, (u, v) => {
    const a = u * TAU, b = lerp(Math.PI / 2, -0.44 * Math.PI, v), dx = Math.cos(a) * Math.cos(b), dy = Math.sin(b), dz = Math.sin(a) * Math.cos(b), r = rad(dx, dy, dz);
    return [dx * r * rx, Math.max(-0.14, dy * r * ry + ry * 0.34), dz * r * rz];
  }, (x, y, z, nx, ny, nz) => {
    const yy = y - ry * 0.34, bed = bedOf(x, yy, z), band = hash1(Math.floor(bed), seed), lich = smooth(0.7, 0.84, noise3(x * 6 + seed, y * 6, z * 6));
    const l = Math.hypot(x / rx, yy / ry, z / rz) || 1, crack = crackOf(x / rx / l, yy / ry / l, z / rz / l);
    let c = mul(col, (0.74 + 0.4 * band) * (0.84 + 0.3 * fbm3(x * 4, y * 4, z * 4 + seed, 2)) * (1 - 0.45 * crack) * (0.8 + 0.2 * smooth(-0.3, 0.6, ny)));
    c = mix(c, [0.44, 0.45, 0.3], lich * 0.5);
    return mix(c, [0.13, 0.2, 0.055], ny > 0.3 ? smooth(0.4, 0.6, noise3(x * 2.4 + 9, y * 2, z * 2.4 + seed)) * 0.8 * smooth(0.3, 0.7, ny) : 0);
  }, true);
}
/** four coursed faces round a box hx x hz (half sizes) from y0 to y1. o.holes[s] = holes of face s (0: +Z, 1: +X, 2: -Z, 3: -X), o.each(s, W) runs in each face's frame (origin at its lower left) */
function stoneBox(g, hx, hz, y0, y1, st, seed, o = {}) {
  const r = st.r;
  g.surf(K_STONE, 0.93);
  for (let s = 0; s < 4; s++) {
    if (o.skip && o.skip.includes(s)) continue;
    const W = s % 2 ? hz : hx, D = s % 2 ? hx : hz;
    g.in(M(0, 0, 0, 0, s * 90, 0).multiply(M(-(W - r), y0, D - r)), () => {
      g.ashlar(2 * (W - r), y1 - y0, { ...st, seed: seed + s * 7, ends: [CORNER, CORNER, 0, 0], quoin: o.quoin, holes: o.holes ? o.holes[s] : null });
      if (y0 < 0.02 && !o.noFoot) footing(g, -r, 2 * W - r, st.pal[0], r);
      if (o.each) { o.each(s, W); g.surf(K_STONE, 0.93); }
    });
  }
}

// =====================================================================================================
// Faction kit: the pieces every family below is made of
// =====================================================================================================
const BONE = rgb(0xd9d0b4), BONE_OLD = rgb(0xa89a78), GOLD = rgb(0xe0aa2e), BRASS = rgb(0x96702e), RUST = rgb(0x8a4520), SOOT = rgb(0x1a1a1e);
const EMBER = [1.0, 0.3, 0.03], GHOST = [0.22, 1.0, 0.12], FROST = [0.2, 0.62, 1.0], DRAKE = [1.0, 0.42, 0.04];
const geoCache = new Map();
/** a geometry built once per detail preset */
function geoOnce(key, make) { const k = `${key}|${getDetail()}|${TIER}`; if (!geoCache.has(k)) geoCache.set(k, make()); return geoCache.get(k); }
const structCache = new Map();
/** build once per key and detail preset; make(g) draws the building. Placements share the geometry. */
function struct(key, make) {
  const k = `${key}|${getDetail()}`;
  if (!structCache.has(k)) { const g = new Geo(); make(g); structCache.set(k, g.build()); }
  return meshOf(structCache.get(k));
}
const nq = (n) => Math.max(3, Math.round(n * qual()));   // a segment count scaled with the detail preset

/**
 * A limb: a round (or squared) section carried along a curve through pts, radii one per point. Horns, tusks, bones,
 * crags, standing stones, stems and pipes are all this. o: nu, nv, seed, amp (rock roughness), sq (squareness 0..1),
 * flat [a, b] (section scale), facets (cut the section to a polygon), col (rgb or fn(x, y, z, nx, ny, nz, u, v)),
 * capA / capB (close the ends), up (first frame normal).
 */
function limb(g, pts, radii, o = {}) {
  const n = pts.length, nv = o.nv || nq((n - 1) * 5), nu = o.nu || nq(12), seed = o.seed || 0, amp = o.amp || 0, sq = o.sq || 0, fl = o.flat || [1, 1], nf = o.nf || 1.6;
  const curve = n > 2 ? new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])), false, 'catmullrom', 0.5) : null;
  const fr = [], tmp = new THREE.Vector3();
  const at = (t) => { if (curve) { curve.getPoint(clamp(t, 0, 1), tmp); return [tmp.x, tmp.y, tmp.z]; } return [lerp(pts[0][0], pts[1][0], t), lerp(pts[0][1], pts[1][1], t), lerp(pts[0][2], pts[1][2], t)]; };
  const radAt = (t) => { const f = clamp(t, 0, 1) * (n - 1), i = Math.min(n - 2, Math.floor(f)); return lerp(radii[i], radii[i + 1], f - i); };
  let nx = 0, ny = 0, nz = 0, len = 0, prev = null;
  for (let j = 0; j <= nv; j++) {
    const t = j / nv, p = at(t), a = at(t - 0.5 / nv), b = at(t + 0.5 / nv);
    let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2];
    const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    if (j === 0) { if (o.up) { nx = o.up[0]; ny = o.up[1]; nz = o.up[2]; } else if (Math.abs(ty) < 0.9) { nx = 0; ny = 1; nz = 0; } else { nx = 1; ny = 0; nz = 0; } }
    const d = nx * tx + ny * ty + nz * tz; nx -= d * tx; ny -= d * ty; nz -= d * tz;
    const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    if (prev) len += Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]);
    prev = p;
    fr.push({ p, t: [tx, ty, tz], n: [nx, ny, nz], b: [ty * nz - tz * ny, tz * nx - tx * nz, tx * ny - ty * nx], r: radAt(t), s: len });
  }
  const pw = 2 + sq * 8, fac = o.facets || 0;
  const point = (u, v) => {
    const f = fr[Math.round(v * nv)], a = u * TAU, co = Math.cos(a), si = Math.sin(a);
    let k = 1;
    if (sq) k = Math.pow(Math.pow(Math.abs(co), pw) + Math.pow(Math.abs(si), pw), -1 / pw);
    if (fac) { const w = TAU / fac, m = ((a % w) + w) % w - w / 2; k *= Math.cos(w / 2) / Math.cos(m); }
    if (amp) {
      const q = f.s * nf;
      k *= 1 + amp * (2 * fbm3(co * nf * 1.3 + seed * 1.7, q, si * nf * 1.3 + seed, 3) - 1) + amp * 0.35 * (Math.abs(Math.sin(a * 3 + seed + q * 2.2)) - 0.6);
    }
    const r = f.r * k;
    return [f.p[0] + (f.n[0] * co * fl[0] + f.b[0] * si * fl[1]) * r, f.p[1] + (f.n[1] * co * fl[0] + f.b[1] * si * fl[1]) * r, f.p[2] + (f.n[2] * co * fl[0] + f.b[2] * si * fl[1]) * r];
  };
  g.sheet(nu, nv, point, o.col || [0.5, 0.5, 0.5], true);
  for (const [on, j, s] of [[o.capA, 0, -1], [o.capB, nv, 1]]) {
    if (!on || fr[j].r <= 0) continue;
    const f = fr[j], cc = typeof o.col === 'function' ? o.col(f.p[0], f.p[1], f.p[2], f.t[0] * s, f.t[1] * s, f.t[2] * s, 0, j / nv) : o.col || [0.5, 0.5, 0.5];
    const ce = g.v(f.p[0], f.p[1], f.p[2], f.t[0] * s, f.t[1] * s, f.t[2] * s, on === true ? cc : on);
    let pa = -1;
    for (let k = 0; k <= nu; k++) { const p = point(k / nu, j / nv), q = g.v(p[0], p[1], p[2], f.t[0] * s, f.t[1] * s, f.t[2] * s, on === true ? cc : on); if (k) g.tri(ce, pa, q); pa = q; }
  }
}
/** layered rock: beds, cracks and lichen (moss = how green its upward faces go) */
const rockCol = (col, seed = 0, moss = 0, beds = 5) => (x, y, z, nx, ny) => {
  const bed = (y + 0.13 * noise3(x * 1.3 + seed, 0.5, z * 1.3)) * beds, band = hash1(Math.floor(bed), seed | 0);
  const crack = smooth(0.42, 0.5, 1 - Math.abs(noise3(x * 2.7 + seed * 2, y * 2.7, z * 2.7) - 0.5) * 2);
  let c = mul(col, (0.76 + 0.36 * band) * (0.82 + 0.34 * fbm3(x * 3.6, y * 3.6, z * 3.6 + seed, 2)) * (1 - 0.5 * crack) * (0.78 + 0.22 * smooth(-0.4, 0.6, ny)));
  if (moss && ny > 0.25) c = mix(c, [0.13, 0.2, 0.055], moss * smooth(0.4, 0.62, noise3(x * 2.1 + 9, y * 2, z * 2.1 + seed)) * smooth(0.25, 0.7, ny));
  return c;
};
const boneCol = (seed = 0, base = BONE) => (x, y, z) => mix(mul(base, 0.72 + 0.4 * noise3(x * 9 + seed, y * 9, z * 9)), BONE_OLD, 0.55 * smooth(0.5, 0.8, noise3(x * 3.3 + seed, y * 3.3 + 4, z * 3.3)));
/** tanned hide: blotched, darker along the seams of its panels */
const hideCol = (col, seed = 0, panel = 0.5) => (x, y, z, nx, ny, nz, u = 0, v = 0) => {
  const pu = u / panel * 2, seam = Math.min(Math.abs(pu - Math.round(pu)), 0.5) * panel;
  return mul(mix(col, mul(col, 0.55), smooth(0.45, 0.75, noise3(x * 2.6 + seed, y * 2.6, z * 2.6 + seed * 0.3))), (0.82 + 0.3 * noise3(x * 11, y * 11 + seed, z * 11)) * (0.6 + 0.4 * smooth(0, 0.02, seam)));
};
const charCol = (seed = 0) => (x, y, z) => { const n = noise3(x * 5 + seed, y * 5, z * 5), a = noise3(x * 19 + seed, y * 19, z * 19); return mix(mul([0.035, 0.03, 0.028], 0.6 + 0.9 * a), [0.24, 0.23, 0.22], smooth(0.62, 0.8, n) * 0.6); };

/** a mound of earth or rock that fills a footprint w x h: its skirt runs just under the ground */
function pad(g, w, h, hgt, col, seed = 0, o = {}) {
  const hx = w / 2 - (o.inset ?? 0.03), hz = h / 2 - (o.inset ?? 0.03), pw = o.sq ?? 5, nu = nq(o.nu || 56), nv = nq(o.nv || 10);
  g.surf(o.kind ?? K_STONE, 0.97);
  g.sheet(nu, nv, (u, v) => {
    const a = u * TAU, co = Math.cos(a), si = Math.sin(a), k = Math.pow(Math.pow(Math.abs(co), pw) + Math.pow(Math.abs(si), pw), -1 / pw);
    const x = co * k * hx * v, z = si * k * hz * v, edge = smooth(1, 0.72, v), n = fbm3(x * 1.7 + seed, 0.3, z * 1.7, 3);
    return [x * (1 + 0.03 * (n - 0.5) * (v > 0.99 ? 0 : 1)), v > 0.995 ? -0.06 : edge * (hgt * (0.75 + 0.5 * n) + (o.top ? o.top(x, z) : 0)), z];
  }, typeof col === 'function' ? col : (x, y, z) => mul(col, 0.72 + 0.5 * fbm3(x * 3.1 + seed, y * 6, z * 3.1, 3)), true);
}
/** a horn, tusk or claw: curved, tapering to a point, ringed toward the root */
function horn(g, pts, r0, c0 = BONE, c1 = mul(BONE, 0.45), o = {}) {
  const n = pts.length, radii = pts.map((_, i) => r0 * Math.pow(1 - i / (n - 1), o.pow || 0.85) + (i === n - 1 ? 0 : r0 * 0.04));
  g.surf(K_PLAIN, o.rough ?? 0.55, o.metal || 0);
  limb(g, pts, radii, { nu: o.nu || nq(10), nv: o.nv || nq(n * 4), flat: o.flat, col: (x, y, z, nx, ny, nz, u, v) => mul(mix(c1, c0, smooth(0, 0.55, v)), (0.82 + 0.2 * Math.sin(v * (o.rings || 46)) * (1 - v)) * (0.9 + 0.2 * noise3(x * 14, y * 14, z * 14))), capA: mul(c1, 0.7) });
}
/** a long bone from a to b: shaft and two knuckled ends */
function bone(g, a, b, r, seed = 0, base = BONE) {
  const f = along(a, b), c = boneCol(seed, base);
  g.surf(K_PLAIN, 0.7);
  g.in(f.m, () => {
    const L = f.L, pr = [[-L / 2, 0.6], [-L / 2 + r * 0.7, 1.55], [-L / 2 + r * 2.2, 1.25], [-L / 2 + r * 4, 0.8], [0, 0.72], [L / 2 - r * 4, 0.8], [L / 2 - r * 2.2, 1.25], [L / 2 - r * 0.7, 1.55], [L / 2, 0.6]];
    g.in(M(0, 0, 0, 0, 0, -90), () => g.lathe(pr.map(([x, k]) => [r * k, x]), nq(8), c));
    for (const e of [-1, 1]) for (const s of [-1, 1]) g.in(M(e * (L / 2 - r * 0.5), 0, s * r * 0.7), () => g.add(new THREE.SphereGeometry(r * 1.05, nq(7), nq(4)), c));
  });
}
/** a curved rib springing from `a`, bowing by `bow` and ending at `b` */
function rib(g, a, b, bow, r, seed = 0) {
  const pts = [];
  for (let k = 0; k <= 5; k++) { const t = k / 5, s = Math.sin(t * Math.PI); pts.push([lerp(a[0], b[0], t) + bow[0] * s, lerp(a[1], b[1], t) + bow[1] * s, lerp(a[2], b[2], t) + bow[2] * s]); }
  g.surf(K_PLAIN, 0.7);
  limb(g, pts, [r * 1.3, r * 1.1, r, r * 0.9, r * 0.7, r * 0.25], { nu: nq(8), nv: nq(16), flat: [1, 0.62], col: boneCol(seed), capA: true });
}
/** a human skull about 0.24 high, sculpted once: jaw toward +Z, resting on y = 0 */
function skullGeo(coarse = false) {
  return geoOnce(coarse ? 'skullLo' : 'skull', () => {
    const c = 0xd9d0b4, d = 0x1a1612, P = [];
    P.push(S.ellipsoid(0.085, 0.082, 0.1).at(0, 0.155, -0.01).color(c).tint(0.14, 30));
    P.push(S.box(0.105, 0.075, 0.07, 0.03).at(0, 0.085, 0.055).color(c).blend(0.03));
    P.push(S.box(0.085, 0.045, 0.06, 0.018).at(0, 0.03, 0.05).color(0xc8bc9c).blend(0.012));
    P.push(...S.mirrorX([S.ellipsoid(0.024, 0.014, 0.02).rot(0, 0, -14).at(0.04, 0.142, 0.085).color(c).blend(0.014)]));
    P.push(...S.mirrorX([S.ellipsoid(0.027, 0.026, 0.03).at(0.036, 0.112, 0.088).color(d).cut(0.008)]));
    P.push(S.cone(0.016, 0.004, 0.04, 0.004).at(0, 0.078, 0.095).color(d).cut(0.005));
    P.push(S.box(0.07, 0.006, 0.03, 0.002).at(0, 0.052, 0.085).color(d).cut(0.003));
    for (let i = -3; i <= 3; i++) P.push(S.box(0.003, 0.03, 0.02, 0.001).at(i * 0.0115, 0.05, 0.09).color(d).cut(0.002));
    return buildPartGeometry({ prims: P }, { res: (coarse ? 40 : 80) * qual(), ao: 0.8 });
  });
}
function skull(g, s = 1, coarse = false) { const k = g.kind; g.surf(K_PLAIN, 0.75); g.in(M(0, 0, 0, 0, 0, 0, s), () => g.add(skullGeo(coarse))); g.kind = k; }
/** chain hanging through pts: links s across, every other one turned */
function chain(g, pts, s = 0.045, col = IRON, metal = 0.85) {
  g.surf(K_PLAIN, 0.5, metal);
  let acc = 0, i = 0;
  for (let k = 0; k < pts.length - 1; k++) {
    const a = pts[k], b = pts[k + 1], f = along(a, b), step = s * 1.45;
    let x = -f.L / 2 + acc;
    for (; x <= f.L / 2; x += step, i++) g.in(f.m.clone().multiply(M(x, 0, 0, i % 2 ? 90 : 0, 0, 0)), () => g.add(new THREE.TorusGeometry(s * 0.5, s * 0.15, 5, nq(9)).scale(1.35, 1, 1), col));
    acc = x - f.L / 2;
  }
}
/** a seeded glyph of glowing strokes on the local XY plane, about s high, facing +Z */
function sigil(g, seed, s, col, glow = 1.5, rad = 0.05) {
  const rnd = rng(seed * 577 + 11), P = (i) => [((i % 3) - 1) * 0.3 * s, (Math.floor(i / 3) - 1.5) * 0.3 * s, 0.006];
  g.surf(K_PLAIN, 0.4, 0, glow);
  const path = [Math.floor(rnd() * 3)];
  for (let k = 0; k < 4 + Math.floor(rnd() * 3); k++) { let nx; do { nx = Math.floor(rnd() * 12); } while (nx === path[path.length - 1]); path.push(nx); }
  for (let k = 0; k < path.length - 1; k++) { const a = P(path[k]), b = P(path[k + 1]); g.tube([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.012 * s + 0.006], b], rad * s, 5, col, true); }
  const d = P(Math.floor(rnd() * 12));
  g.in(M(d[0], d[1], 0.004), () => g.add(new THREE.TorusGeometry(0.1 * s, rad * s * 0.8, 4, 12), col));
  if (rnd() < 0.6) { const e = P(Math.floor(rnd() * 12)); g.in(M(e[0] + 0.15 * s, e[1] + 0.15 * s, 0.004), () => g.stud(rad * s * 1.6, col, 6, 0.6)); }
}
/** flames standing on the local origin, s high: cols = [core, mid, tip] */
function fire(g, s, cols, seed = 0, glow = 1.4) {
  g.surf(K_PLAIN, 1, 0, glow);
  const fl = (x, y) => (y > s * 0.62 ? cols[2] : y > s * 0.28 ? cols[1] : cols[0]);
  g.lathe([[0.13, 0], [0.2, 0.16], [0.16, 0.38], [0.08, 0.62], [0.03, 0.84], [0, 1]].map(([r, y]) => [r * s, y * s]), nq(8), fl);
  for (let i = 0; i < 3; i++) { const a = seed + i * 2.2; g.in(M(Math.cos(a) * 0.1 * s, 0, Math.sin(a) * 0.1 * s, 12 * Math.cos(a + 1), a * 57, 12 * Math.sin(a)), () => g.lathe([[0.09, 0], [0.12, 0.14], [0.06, 0.4], [0, 0.62 + 0.1 * i]].map(([r, y]) => [r * s, y * s]), nq(6), fl)); }
}
const FIRE_HOT = [[1.0, 0.55, 0.1], [1.0, 0.32, 0.04], [0.95, 0.14, 0.02]], FIRE_GHOST = [[0.6, 1.0, 0.35], [0.25, 1.0, 0.14], [0.08, 0.7, 0.1]], FIRE_FROST = [[0.6, 0.9, 1.0], [0.25, 0.65, 1.0], [0.12, 0.35, 0.95]];
/** an iron fire bowl on three legs standing on the local origin, s high to its rim */
function brazier(g, s, cols = FIRE_HOT, metal = IRON, seed = 0) {
  g.surf(K_PLAIN, 0.5, 0.85);
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.4; g.tube([[Math.cos(a) * 0.3 * s, 0, Math.sin(a) * 0.3 * s], [Math.cos(a) * 0.1 * s, 0.45 * s, Math.sin(a) * 0.1 * s], [Math.cos(a) * 0.22 * s, 0.82 * s, Math.sin(a) * 0.22 * s]], 0.03 * s, 5, metal); }
  g.lathe([[0.04, 0.62], [0.2, 0.68], [0.3, 0.82], [0.33, 1], [0.36, 1.02], [0.36, 1.06], [0.3, 1.06], [0.27, 0.9], [0, 0.84]].map(([r, y]) => [r * s, y * s]), nq(14), metal);
  g.surf(K_PLAIN, 1, 0, 1.1);
  g.in(M(0, 0.93 * s, 0), () => g.add(new THREE.SphereGeometry(0.27 * s, nq(10), 5, 0, TAU, 0, 1.4).scale(1, 0.45, 1), (x, y, z) => mix(mul(cols[2], 0.35), cols[0], smooth(0.4, 0.7, noise3(x * 30 + seed, y * 30, z * 30)))));
  g.in(M(0, 0.98 * s, 0), () => fire(g, 0.75 * s, cols, seed));
}
/** a round shield lying on the local XY plane facing +Z: planks or hide, iron rim and boss, a daub of paint */
function roundShield(g, r, col, paint, seed = 0) {
  g.surf(K_WOOD, 0.85);
  g.in(M(0, 0, 0, 90, 0, 0), () => g.lathe([[0, 0.05], [r * 0.5, 0.042], [r * 0.93, 0.02], [r, 0], [r * 0.93, -0.02], [0, -0.02]].reverse(), nq(18), (x, y, z) => {
    const a = Math.atan2(z, x), d = Math.hypot(x, z) / r, plank = Math.floor((x / r) * 3 + 9 + seed);
    const daub = paint && d < 0.82 && (Math.abs(Math.sin(a * 2 + seed)) < 0.22 + 0.1 * noise3(x * 20, seed, z * 20) || (d > 0.5 && d < 0.64));
    return daub ? mul(paint, 0.8 + 0.3 * noise3(x * 30, 2, z * 30)) : mul(col, (0.75 + 0.4 * hash1(plank, seed)) * (0.85 + 0.2 * noise3(x * 4, 1, z * 30)));
  }));
  g.surf(K_PLAIN, 0.55, 0.8);
  g.in(M(0, 0, 0.012), () => g.add(new THREE.TorusGeometry(r * 0.97, r * 0.055, 5, nq(18)), mul(RUST, 0.6)));
  g.in(M(0, 0, 0.04, 90, 0, 0), () => g.lathe([[r * 0.3, 0], [r * 0.24, 0.03], [r * 0.1, 0.07], [0, 0.085]], nq(10), [0.1, 0.09, 0.085]));
  for (let i = 0; i < 8; i++) g.in(M(Math.cos(i * 0.785) * r * 0.8, Math.sin(i * 0.785) * r * 0.8, 0.026), () => g.stud(r * 0.05, [0.1, 0.09, 0.085], 5));
}
/** cloth hanging from the local origin (middle of its top edge) down -Y, facing +Z: torn = how ragged its foot is */
function rag(g, w, h, col, seed = 0, torn = 0.4, stripe = null) {
  g.surf(K_CLOTH, 0.95);
  const nu = nq(12), nv = nq(10);
  g.sheet(nu, nv, (u, v) => {
    const tear = torn * h * (0.5 * Math.abs(Math.sin(u * 9 + seed * 3)) + 0.5 * noise3(u * 7 + seed, 3, seed)), y = -v * (h - tear * v);
    return [(u - 0.5) * w * (1 - 0.12 * v * Math.sin(u * 5 + seed)), y, 0.02 + 0.05 * v * Math.sin(u * 8 + seed + v * 3) * w + 0.03 * v];
  }, (x, y, z, nx, ny, nz, u, v) => mul(stripe && Math.abs(u - 0.5) < 0.16 && v > 0.12 && v < 0.8 ? stripe : col, (0.72 + 0.4 * noise3(x * 9 + seed, y * 9, 1)) * (1 - 0.35 * v)));
}
/** a sharpened stake standing on the local origin */
function stake(g, r, h, seed = 0, bark = rgb(0x5d4830), tipC = rgb(0xc8a472)) {
  g.surf(K_WOOD, 0.95);
  const tip = Math.min(h * 0.3, r * 4.5);
  limb(g, [[0, -0.08, 0], [0, (h - tip) * 0.5, 0], [0, h - tip, 0], [0, h, 0]], [r * 1.05, r, r * 0.92, 0.004], { nu: nq(10), nv: nq(12), amp: 0.08, seed, nf: 3,
    col: (x, y, z) => (y > h - tip ? mul(tipC, 0.75 + 0.4 * noise3(x * 30, y * 6, z * 30)) : mul(bark, 0.66 + 0.6 * noise3(x * 13 + seed, y * 1.6, z * 13))) });
}
/** a crystal standing on the local origin: m crisp sides with chamfered arrises, lit from within. o: deep, bright, glow, lean */
function crystal(g, r, h, seed = 0, o = {}) {
  const m = o.m || 6, rnd = rng(seed * 311 + 7), deep = o.deep || rgb(0x1f58c8), bright = o.bright || rgb(0x9fe8ff), glow = o.glow ?? 0.9, ns = nq(o.ns || 6);
  const tipH = h * (0.16 + 0.14 * rnd()), ring = [], cut = 0.16;
  for (let i = 0; i < m; i++) { const a = (i / m) * TAU + (rnd() - 0.5) * 0.3, rr = r * (0.8 + 0.4 * rnd()); ring.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
  const tip = [(rnd() - 0.5) * r * 0.5, h, (rnd() - 0.5) * r * 0.5], ys = [];
  for (let j = 0; j <= ns; j++) ys.push(((h - tipH) * j) / ns);
  const wid = (y) => 0.86 + 0.14 * Math.sin((y / h) * 2.6 + 0.4), keep = [g.rough, g.metal, g.glow, g.kind];
  g.kind = K_PLAIN; g.rough = 0.12; g.metal = 0.15;
  const put = (x, y, z, n, k) => { const t = clamp(y / h, 0, 1), e = 0.35 + 0.65 * Math.pow(Math.abs(1 - 2 * t), 1.5); g.glow = glow * (0.45 + 0.75 * e) * k; return g.v(x, y, z, n[0], n[1], n[2], mul(mix(deep, bright, clamp(e * 0.8 + 0.25 * (k - 1), 0, 1)), k)); };
  for (let i = 0; i < m; i++) {
    const a = ring[i], b = ring[(i + 1) % m], c = ring[(i + 2) % m];
    const a2 = [lerp(a[0], b[0], cut), lerp(a[1], b[1], cut)], b1 = [lerp(a[0], b[0], 1 - cut), lerp(a[1], b[1], 1 - cut)], b2 = [lerp(b[0], c[0], cut), lerp(b[1], c[1], cut)];
    const fn = [b[1] - a[1], 0.12 * r, -(b[0] - a[0])], sg = fn[0] * (a[0] + b[0]) + fn[2] * (a[1] + b[1]) < 0 ? -1 : 1, N = [fn[0] * sg, Math.abs(fn[1]), fn[2] * sg];
    const en = [b[0], 0.1 * r, b[1]], sh = 0.8 + 0.4 * hash1(i, seed);
    let pA = -1, pB = -1, pC = -1, pD = -1;
    for (let j = 0; j <= ns; j++) {
      const y = ys[j], k = wid(y);
      const A = put(a2[0] * k, y, a2[1] * k, N, sh), B = put(b1[0] * k, y, b1[1] * k, N, sh), C = put(b1[0] * k, y, b1[1] * k, en, 1.25), D = put(b2[0] * k, y, b2[1] * k, en, 1.25);
      if (j) { g.quad(pA, pB, B, A); g.quad(pC, pD, D, C); }
      pA = A; pB = B; pC = C; pD = D;
    }
    // the point: each side and each chamfer runs up to the tip
    const k = wid(h - tipH), tn = [N[0], Math.hypot(N[0], N[2]) * 0.6 + 0.2, N[2]], T1 = put(tip[0], tip[1], tip[2], tn, sh * 1.2), T2 = put(tip[0], tip[1], tip[2], en, 1.3);
    g.tri(put(a2[0] * k, h - tipH, a2[1] * k, tn, sh * 1.1), put(b1[0] * k, h - tipH, b1[1] * k, tn, sh * 1.1), T1);
    g.tri(put(b1[0] * k, h - tipH, b1[1] * k, en, 1.3), put(b2[0] * k, h - tipH, b2[1] * k, en, 1.3), T2);
  }
  [g.rough, g.metal, g.glow, g.kind] = keep;
}
/** a heap of gold: a glittering mound with coins lying on it and a few gems; returns height(x, z) */
function goldPile(g, rx, rz, h, seed = 0, coins = 60) {
  const hgt = (x, z) => { const d = Math.hypot(x / rx, z / rz); return d >= 1 ? 0 : h * Math.pow(1 - d * d, 0.8) * (0.8 + 0.35 * noise3(x * 4 + seed, 1, z * 4)); };
  g.surf(K_PLAIN, 0.38, 0.85, 0.06);
  g.sheet(nq(40), nq(12), (u, v) => { const a = u * TAU, x = Math.cos(a) * rx * v, z = Math.sin(a) * rz * v; return [x, v > 0.995 ? -0.03 : hgt(x, z), z]; },
    (x, y, z) => { const n = hash1(Math.round(x * 55), Math.round(z * 55), seed); return mul(GOLD, 0.45 + 0.9 * n * n); }, true);
  const rnd = rng(seed * 97 + 3), gems = [rgb(0xd8283a), rgb(0x2fa8e8), rgb(0x3ad86a), rgb(0xb048e8)];
  for (let i = 0; i < coins; i++) {
    const a = rnd() * TAU, d = Math.sqrt(rnd()) * 0.96, x = Math.cos(a) * rx * d, z = Math.sin(a) * rz * d, y = hgt(x, z);
    if (i % 11 === 5) { g.surf(K_PLAIN, 0.1, 0.1, 0.5); g.in(M(x, y - 0.01, z, rnd() * 60, rnd() * 360, rnd() * 60), () => g.add(new THREE.OctahedronGeometry(0.035 + 0.02 * rnd(), 0).scale(1, 1.3, 1), gems[i % 4])); g.surf(K_PLAIN, 0.3, 0.9, 0.06); }
    else { g.surf(K_PLAIN, 0.3, 0.9, 0.06); g.in(M(x, y + 0.003, z, (rnd() - 0.5) * 70, rnd() * 360, (rnd() - 0.5) * 70), () => g.cyl(0.03, 0.03, 0.008, nq(8), mul(GOLD, 0.8 + 0.5 * rnd()), false, true)); }
  }
  return hgt;
}
/** a wall of crooked planks W x H on the local XY plane facing +Z: uneven tops, gaps, nails. skip(x) leaves a hole */
function plankWall(g, W, H, pal, seed = 0, o = {}) {
  const rnd = rng(seed * 131 + 5), pw = o.pw || 0.14;
  let x = 0, i = 0;
  while (x < W - 0.02) {
    const w = Math.min(W - x, pw * (0.7 + 0.6 * rnd())), hh = H * (o.even ? 1 : 0.86 + 0.2 * rnd()), tilt = (rnd() - 0.5) * (o.tilt ?? 5), c = mul(pal[Math.floor(rnd() * pal.length)], 0.8 + 0.4 * rnd());
    if (!(o.skip && o.skip(x + w / 2))) {
      g.surf(K_WOOD, 0.9);
      g.in(M(x + w / 2, hh / 2 - 0.04, 0, 0, 0, 90 + tilt), () => g.beam(hh + 0.08, w - 0.008, 0.035, 0.008, woodTint(c, seed + i), 4));
      g.surf(K_PLAIN, 0.6, 0.8);
      for (const fy of [0.16, 0.78]) g.in(M(x + w / 2, hh * fy, 0.018), () => g.stud(0.01, IRON, 5, 0.5));
    }
    x += w; i++;
  }
}
/** a mushroom standing on the local origin: stem h tall, cap R across, spots that may glow */
function mushroom(g, h, R, cap, seed = 0, glow = 0) {
  const stem = rgb(0xd8cfae);
  g.surf(K_PLAIN, 0.85);
  limb(g, [[0, -0.03, 0], [R * 0.08, h * 0.4, R * 0.03], [0.02 * R, h * 0.8, 0], [0, h, 0]], [R * 0.3, R * 0.2, R * 0.17, R * 0.22], { nu: nq(12), nv: nq(10), col: (x, y, z) => mul(stem, 0.7 + 0.35 * noise3(x * 30, y * 3, z * 30)) });
  const nu = nq(44), nv = nq(18), keep = g.glow;
  g.sheet(nu, nv, (u, v) => {
    const a = u * TAU, t = v * 1.25, wob = 1 + 0.07 * Math.sin(a * 5 + seed) + 0.05 * noise3(Math.cos(a) * 2 + seed, 1, Math.sin(a) * 2);
    const rr = t <= 1 ? Math.sin(t * Math.PI / 2) * R * wob : R * wob * (1 - (t - 1) * 3.2), y = t <= 1 ? h + R * 0.55 * Math.cos(t * Math.PI / 2) : h - (t - 1) * R * 0.2;
    return [Math.cos(a) * rr, y - R * 0.12 * Math.sin(t * Math.PI / 2) * (0.5 + 0.5 * Math.sin(a * 3 + seed)), Math.sin(a) * rr];
  }, (x, y, z, nx, ny, nz, u, v) => {
    if (v * 1.25 > 1) { g.glow = 0; return mul(stem, 0.35 + 0.3 * Math.abs(Math.sin(u * TAU * 22))); }
    const spot = cells3(x * 3.4 / R + seed, y * 3.4 / R, z * 3.4 / R) < 0.24;
    g.glow = spot ? glow : 0;
    return spot ? mul(rgb(0xe8e2c8), glow ? 1.1 : 0.95) : mul(cap, 0.7 + 0.4 * noise3(x * 6, y * 6, z * 6));
  }, true);
  g.glow = keep;
}
/** an egg standing on the local origin */
function egg(g, r, h, col, seed = 0, glow = 0) {
  g.surf(K_PLAIN, 0.42, 0.05, glow);
  g.sheet(nq(22), nq(16), (u, v) => { const a = u * TAU, t = v * Math.PI, rr = Math.sin(t) * r * (1 - 0.22 * v + 0.1); return [Math.cos(a) * rr, h * 0.5 * (1 - Math.cos(t)), Math.sin(a) * rr]; },
    (x, y, z) => { const c = cells3(x * 9 / r * 0.3 + seed, y * 9 / r * 0.3, z * 9 / r * 0.3); return mul(mix(col, mul(col, 0.4), smooth(0.34, 0.2, c)), 0.85 + 0.3 * noise3(x * 5 + seed, y * 5, z * 5)); }, true, true);
}
/** a molten or glowing pool: a disc on the local origin, crusted dark between bright seams */
function pool(g, R, cols, seed = 0, glow = 1.3, crust = [0.03, 0.02, 0.02]) {
  const keep = g.glow;
  g.surf(K_PLAIN, 0.6, 0, glow);
  g.sheet(nq(36), nq(10), (u, v) => { const a = u * TAU, d = v * R; return [Math.cos(a) * d, 0.012 * Math.sin(d * 23 + seed), Math.sin(a) * d]; }, (x, y, z) => {
    const c = cells3(x * 3.4 + seed, 0.5, z * 3.4), hot = smooth(0.2, 0.5, c) * (0.6 + 0.4 * noise3(x * 2 + seed, 1, z * 2));
    g.glow = glow * (0.25 + 0.75 * hot);
    return mix(mix(crust, cols[2], 0.5), hot > 0.7 ? cols[0] : cols[1], hot);
  }, true);
  g.glow = keep;
}

const LEAD = rgb(0x6f7a80);
/** tiled hipped roof over a rectangle: eaves at +-ex, +-ez (height eY) about (cx, cz), ridge of half length rl at rY */
function hipRoof(g, ex, ez, eY, rY, rl, pal, seed, o = {}) {
  const cx = o.cx || 0, cz = o.cz || 0, tw = o.tw || 0.17, th = o.th || 0.15;
  g.surf(K_ROOF, o.rough ?? 0.8);
  const faces = [
    [[-ex, ez], [ex, ez], [-rl, 0], [rl, 0]], [[ex, -ez], [-ex, -ez], [rl, 0], [-rl, 0]],
    [[ex, ez], [ex, -ez], [rl, 0], [rl, 0]], [[-ex, -ez], [-ex, ez], [-rl, 0], [-rl, 0]],
  ];
  faces.forEach(([a, b, c, d], fi) => {
    const wb = Math.hypot(b[0] - a[0], b[1] - a[1]), wt = Math.hypot(d[0] - c[0], d[1] - c[1]);
    const sl = Math.hypot(rY - eY, fi < 2 ? ez : ex - rl), rows = Math.max(3, Math.round(sl / th));
    tiles(g, rows, (j) => Math.max(1, lerp(wb, wt, (j + 0.5) / rows) / tw), (u, v) => { const k = Math.min(v, 0.985); return [cx + lerp(lerp(a[0], b[0], u), lerp(c[0], d[0], u), k), lerp(eY, rY, k), cz + lerp(lerp(a[1], b[1], u), lerp(c[1], d[1], u), k)]; }, { pal, lift: o.lift || 0.02, seed: seed + fi, round: o.round });
  });
  const rc = o.ridgeCol || LEAD;
  g.surf(K_PLAIN, 0.5, o.ridgeMetal ?? 0.7);
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) ridge(g, [cx + sx * (ex + 0.02), eY - 0.01, cz + sz * (ez + 0.02)], [cx + sx * rl, rY + 0.02, cz], 0.05, rc, seed + 10 + sx + sz * 2);
  if (rl > 0.03) ridge(g, [cx - rl - 0.05, rY + 0.02, cz], [cx + rl + 0.05, rY + 0.02, cz], 0.055, rc, seed + 15);
  g.surf(K_PLAIN, 1);
  g.flat([[cx - ex, eY - 0.012, cz - ez], [cx + ex, eY - 0.012, cz - ez], [cx + ex, eY - 0.012, cz + ez], [cx - ex, eY - 0.012, cz + ez]], [0.035, 0.03, 0.026]);
}
const sw = (...hex) => hex.map((h) => rgb(h));
const tri1 = (v) => Math.abs(v - Math.floor(v) - 0.5) * 2;   // triangle wave 0..1: folds a surface into flat facets
/** a solid slice: outline [[x, y], ...] (star-shaped about `hub`) on the local XY plane, `depth` thick about z = 0 */
function prism(g, pts, depth, col, hub = null) {
  const n = pts.length, h = hub || [pts.reduce((s, p) => s + p[0], 0) / n, pts.reduce((s, p) => s + p[1], 0) / n];
  for (const s of [1, -1]) { const ce = g.vc(h[0], h[1], (s * depth) / 2, 0, 0, s, col), id = pts.map((p) => g.vc(p[0], p[1], (s * depth) / 2, 0, 0, s, col)); for (let i = 0; i < n; i++) g.tri(ce, id[i], id[(i + 1) % n]); }
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; let nx = dy / l, ny = -dx / l; if (nx * ((a[0] + b[0]) / 2 - h[0]) + ny * ((a[1] + b[1]) / 2 - h[1]) < 0) { nx = -nx; ny = -ny; } g.quad(g.vc(a[0], a[1], depth / 2, nx, ny, 0, col), g.vc(b[0], b[1], depth / 2, nx, ny, 0, col), g.vc(b[0], b[1], -depth / 2, nx, ny, 0, col), g.vc(a[0], a[1], -depth / 2, nx, ny, 0, col)); }
}
const MERLON = {
  square: (w, h) => [[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]],
  step: (w, h) => [[-w / 2, 0], [w / 2, 0], [w / 2, h * 0.36], [w * 0.3, h * 0.36], [w * 0.3, h * 0.7], [w * 0.12, h * 0.7], [w * 0.12, h], [-w * 0.12, h], [-w * 0.12, h * 0.7], [-w * 0.3, h * 0.7], [-w * 0.3, h * 0.36], [-w / 2, h * 0.36]],
  round: (w, h) => [[-w / 2, 0], [w / 2, 0], [w / 2, h * 0.5], [w * 0.36, h * 0.8], [0, h], [-w * 0.36, h * 0.8], [-w / 2, h * 0.5]],
  point: (w, h) => [[-w / 2, 0], [w / 2, 0], [w / 2, h * 0.45], [0, h], [-w / 2, h * 0.45]],
  swallow: (w, h) => [[-w / 2, 0], [w / 2, 0], [w / 2, h], [w * 0.2, h * 0.72], [0, h * 0.6], [-w * 0.2, h * 0.72], [-w / 2, h]],
};
// ---------- the realm ornament kit: "wall" pieces lie on the local XY plane facing +Z, "top" pieces stand on the origin ----------
const tintTo = (c, p, t) => { c[0] += (p[0] - c[0]) * t; c[1] += (p[1] - c[1]) * t; c[2] += (p[2] - c[2]) * t; };
/** top: a pole with a swallow-tailed pennant flying toward +X */
function pennon(g, h, len, c1, c2, o = {}) {
  g.surf(K_WOOD, 0.8); g.cyl(0.02, 0.014, h, 6, o.pole || rgb(0x4a3626), false, true);
  if (o.knob !== false) { g.surf(K_PLAIN, 0.4, 0.9); g.in(M(0, h, 0), () => g.lathe([[0.02, -0.01], [0.035, 0.02], [0.02, 0.05], [0, 0.09]], 6, o.knob || GOLD)); }
  const hg = o.hgt || len * 0.42;
  g.surf(K_CLOTH, 0.9);
  g.sheet(nq(10), 3, (u, v) => { const fork = o.square ? 0 : u > 0.6 ? (u - 0.6) / 0.4 : 0, wd = hg * (1 - (o.square ? 0 : 0.3) * u); return [0.02 + u * len - fork * (1 - Math.abs(v - 0.5) * 2) * len * 0.3, h - 0.04 - hg * 0.5 + (v - 0.5) * wd - u * u * 0.06, Math.sin(u * 7 + v + h) * 0.04 * u]; },
    (x, y, z, nx, ny, nz, u, v) => (c2 && (o.bars ? Math.floor(u * o.bars) % 2 : Math.abs(v - 0.5) < 0.18) ? c2 : c1));
}
/** wall: a long banner hanging from a bar; device = [colour] paints a lozenge on it */
function hanging(g, w, h, c1, c2, o = {}) {
  g.surf(K_PLAIN, 0.5, 0.8); g.in(M(0, 0.02, 0.035), () => g.cbox(w + 0.12, 0.03, 0.03, 0.006, o.bar || IRON));
  g.surf(K_CLOTH, 0.92);
  g.sheet(nq(8), nq(8), (u, v) => { const tail = o.point ? Math.abs(u - 0.5) * 2 * 0.16 * h * v * v : 0; return [(u - 0.5) * w, -v * h + tail * (v > 0.9 ? 1 : 0.4), 0.03 + 0.03 * v * Math.sin(u * 6 + v * 3 + w * 9)]; },
    (x, y, z, nx, ny, nz, u, v) => { const dv = Math.abs(u - 0.5) + Math.abs(v - 0.42) * 0.8; return mul(o.device && dv < 0.24 ? o.device : c2 && (Math.abs(u - 0.5) > 0.36 || (o.chief && v < 0.16)) ? c2 : c1, 0.82 + 0.25 * noise3(x * 7, y * 7, 2) - 0.2 * v); });
}
/** wall: a heater shield, parted in two colours with a boss */
function heater(g, s, c1, c2, o = {}) {
  const pts = [[-0.3, 0.36], [0.3, 0.36], [0.31, 0.05], [0.22, -0.2], [0, -0.42], [-0.22, -0.2], [-0.31, 0.05]].map(([x, y]) => [x * s, y * s]);
  g.surf(K_PLAIN, 0.55, o.metal ?? 0.3);
  g.in(M(0, 0, 0.03), () => prism(g, pts, 0.04, (x, y) => mul(o.quarter ? ((x > 0) === (y > 0) ? c1 : c2) : o.bend ? (y > x * 1.2 ? c1 : c2) : x > 0 ? c1 : c2, 0.9 + 0.2 * noise3(x * 20, y * 20, 1)), [0, 0]));
  g.surf(K_PLAIN, 0.4, 0.9); g.in(M(0, 0, 0.05), () => g.stud(0.06 * s, o.boss || GOLD, 6));
}
/** a lantern hanging at the local origin (its top): shape 'box' | 'paper' | 'orb' | 'cage' */
function lamp(g, s, glowCol, o = {}) {
  const fr = o.frame || IRON, sh = o.shape || 'box', gl = o.glow ?? 1.0;
  g.surf(K_PLAIN, 0.5, o.frameMetal ?? 0.8);
  if (sh === 'paper') {
    g.cyl(0.012 * s, 0.012 * s, 0.08 * s, 5, fr); g.in(M(0, -0.31 * s, 0), () => { g.lathe([[0.07, 0.26], [0.09, 0.3], [0.07, 0.31]].map(([r, y]) => [r * s, y * s]), nq(8), fr); g.lathe([[0.07, 0], [0.09, 0.012], [0.07, 0.03]].map(([r, y]) => [r * s, y * s]), nq(8), fr);
      g.surf(K_PLAIN, 0.8, 0, gl); g.lathe([[0.075, 0.03], [0.13, 0.09], [0.15, 0.15], [0.13, 0.21], [0.075, 0.27]].map(([r, y]) => [r * s, y * s]), nq(10), (x, y, z) => mul(glowCol, 0.75 + 0.25 * tri1((Math.atan2(z, x) / TAU) * 8)));
      if (o.tassel) { g.surf(K_CLOTH, 0.9); g.in(M(0, -0.12 * s, 0), () => g.cyl(0.008 * s, 0.02 * s, 0.12 * s, 5, o.tassel)); } });
  } else if (sh === 'orb') { g.cyl(0.01 * s, 0.01 * s, 0.1 * s, 5, fr); g.surf(K_PLAIN, 0.3, 0, gl); g.in(M(0, -0.1 * s, 0), () => g.add(new THREE.SphereGeometry(0.1 * s, nq(10), nq(7)), glowCol)); }
  else {
    g.in(M(0, -0.34 * s, 0), () => { g.lathe([[0.085, 0.25], [0.03, 0.31], [0.012, 0.34]].map(([r, y]) => [r * s, y * s]), 6, fr); g.lathe([[0.065, 0], [0.085, 0.016], [0.085, 0.03]].map(([r, y]) => [r * s, y * s]), 6, fr);
      for (let q = 0; q < (sh === 'cage' ? 6 : 4); q++) { const a = q * (sh === 'cage' ? 1.047 : 1.5708) + 0.5; g.in(M(Math.cos(a) * 0.075 * s, 0.14 * s, Math.sin(a) * 0.075 * s), () => g.cbox(0.012 * s, 0.23 * s, 0.012 * s, 0.002, fr)); }
      g.surf(K_PLAIN, 1, 0, gl); g.lathe([[0.062 * s, 0.03 * s], [0.062 * s, 0.25 * s]], 6, glowCol); });
  }
}
/** wall: a lantern on a bracket */
function bracketLamp(g, s, glowCol, o = {}) {
  s = Math.min(s, 1.2);
  g.surf(K_PLAIN, 0.55, 0.85); g.tube([[0, 0.02, 0], [0, 0.12 * s, 0.1 * s], [0, 0.1 * s, 0.24 * s]], 0.014 * s, 5, o.frame || IRON);
  g.in(M(0, 0.1 * s, 0.24 * s), () => lamp(g, s, glowCol, o));
}
/** top: a plain spike (iron thorn, obsidian shard, icicle turned up) */
function thorn(g, h, r, col, o = {}) {
  g.surf(K_PLAIN, o.rough ?? 0.45, o.metal ?? 0.7, o.glow || 0);
  const m = o.m || 5, bend = o.bend || 0;
  limb(g, [[0, -0.1, 0], [bend * h * 0.2, h * 0.4, 0], [bend * h * 0.5, h * 0.75, 0], [bend * h, h, 0]], [r, r * 0.8, r * 0.45, 0.003], { nu: m, nv: 6, facets: o.round ? 0 : m, col });
}
/** wall: a round disc with rays (a sun, a mirror, a gong) */
function sunDisc(g, s, col, o = {}) {
  g.surf(K_PLAIN, o.rough ?? 0.3, o.metal ?? 0.9, o.glow || 0);
  g.in(M(0, 0, 0.02, 90, 0, 0), () => g.lathe([[0, 0.05], [0.12, 0.045], [0.2, 0.03], [0.24, 0], [0, 0]].reverse().map(([r, y]) => [r * s, y * s]), nq(16), (x, y, z) => mul(col, Math.hypot(x, z) < 0.1 * s ? 1.15 : 0.8 + 0.3 * tri1((Math.atan2(z, x) / TAU) * 12))));
  const nr = o.rays ?? 12;
  for (let i = 0; i < nr; i++) g.in(M(0, 0, 0.02, 0, 0, (i * 360) / nr), () => g.in(M(0, 0.25 * s, 0), () => prism(g, [[-0.035 * s, 0], [0.035 * s, 0], [0, (i % 2 ? 0.1 : 0.17) * s]], 0.02, o.ray || col, [0, 0.03 * s])));
}
/** top: a heap of skulls */
function skullPile(g, s, n = 4, seed = 0) {
  const rnd = rng(seed * 31 + 7);
  for (let i = 0; i < n; i++) { const a = (i / Math.max(1, n - 1)) * TAU + rnd(), d = i === n - 1 ? 0 : 0.13 * s; g.in(M(Math.cos(a) * d, i === n - 1 && n > 2 ? 0.16 * s : 0, Math.sin(a) * d, (rnd() - 0.5) * 30, a / DEG + 90 + (rnd() - 0.5) * 60, (rnd() - 0.5) * 30), () => skull(g, s, true)); }
}
/** wall: a crouching beast jutting from the wall (+Z), sculpted once */
function gargoyle(g, s, col) {
  const geo = geoOnce('gargoyle', () => {
    const c = 0x8a8a8a, P = [];
    P.push(S.ellipsoid(0.1, 0.11, 0.2).at(0, 0, 0.14).color(c).tint(0.15, 20));
    P.push(S.capsule([0, 0.04, 0.26], [0, 0.0, 0.42], 0.07, 0.055).color(c).blend(0.04));
    P.push(S.ellipsoid(0.075, 0.07, 0.1).at(0, -0.02, 0.5).color(c).blend(0.03));
    P.push(S.box(0.07, 0.05, 0.12, 0.02).at(0, -0.06, 0.58).color(c).blend(0.02));
    P.push(...S.mirrorX([S.cone(0.022, 0.004, 0.12, 0.004).rot(-50, 0, -22).at(0.045, 0.06, 0.47).color(c).blend(0.01)]));
    P.push(...S.mirrorX([S.ellipsoid(0.03, 0.14, 0.11).rot(18, 0, -38).at(0.14, 0.1, 0.14).color(c).blend(0.03)]));
    P.push(...S.mirrorX([S.capsule([0.07, -0.06, 0.2], [0.09, -0.15, 0.3], 0.035, 0.03).color(c).blend(0.03)]));
    P.push(...S.mirrorX([S.sphere(0.014).at(0.035, 0.005, 0.585).color(0x111111).cut(0.004)]));
    return buildPartGeometry({ prims: P }, { res: 56 * qual(), ao: 0.8 });
  });
  const keep = g.kind; g.surf(K_STONE, 0.9);
  g.in(M(0, 0, -0.04, 0, 0, 0, s), () => g.add(geo, (x, y, z) => mul(col, 0.75 + 0.4 * noise3(x * 14, y * 14, z * 14) + 0.1 * y)));
  g.kind = keep;
}
/** wall: a bat spread flat (a carved or cut-out motif) */
function batMotif(g, s, col, o = {}) {
  const half = [[0, 0.1], [0.05, 0.16], [0.07, 0.08], [0.2, 0.16], [0.42, 0.1], [0.5, -0.02], [0.4, 0.0], [0.34, -0.08], [0.26, -0.02], [0.2, -0.1], [0.12, -0.03], [0.05, -0.12], [0, -0.14]];
  const pts = [...half, ...half.slice(1, -1).reverse().map(([x, y]) => [-x, y])].map(([x, y]) => [x * s, y * s]);
  g.surf(K_PLAIN, o.rough ?? 0.5, o.metal ?? 0.6, o.glow || 0);
  g.in(M(0, 0, 0.025), () => prism(g, pts, 0.03, col, [0, 0]));
}
/** top: a gateway of two posts and two lintels standing across local X (the torii-like gate, a trilithon, a gallows frame) */
function gateFrame(g, w, h, col, o = {}) {
  const r = o.r || 0.07, tc = typeof col === 'function' ? col : woodTint(col, 3);
  g.surf(o.kind ?? K_WOOD, o.rough ?? 0.7);
  for (const e of [-1, 1]) g.in(M(e * w / 2, 0, 0, 0, 0, e * -(o.lean ?? 3)), () => { g.cyl(r, r * 0.9, h, nq(8), tc, false, true); if (o.foot) { g.surf(K_STONE, 0.9); g.cyl(r * 1.5, r * 1.3, 0.12, nq(8), o.foot, false, true); g.surf(o.kind ?? K_WOOD, o.rough ?? 0.7); } });
  g.in(M(0, h * 0.8, 0), () => g.beam(w + 0.16, 0.09, 0.07, 0.01, tc, 2));
  const cur = o.curve ?? 0.1;
  g.in(M(0, h + 0.02, 0), () => g.beam(w * 1.4, 0.12, 0.12, 0.014, tc, 8, (x) => [cur * Math.pow(Math.abs(x) / (w * 0.7), 2.2), 0]));
  if (o.cap) { g.surf(K_ROOF, 0.6); g.in(M(0, h + 0.1, 0), () => g.beam(w * 1.5, 0.05, 0.2, 0.012, o.cap, 8, (x) => [cur * 1.15 * Math.pow(Math.abs(x) / (w * 0.75), 2.2), 0])); }
}
/** a run of pipe through pts with flanged joints */
function pipe(g, pts, r, col, o = {}) {
  g.surf(K_PLAIN, o.rough ?? 0.4, o.metal ?? 0.85, o.glow || 0);
  g.tube(pts, r, nq(8), col, true);
  for (let i = 0; i < pts.length; i += o.every || 1) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], f = along(a, b); g.in(new THREE.Matrix4().copy(f.m).setPosition(pts[i][0], pts[i][1], pts[i][2]).multiply(M(0, 0, 0, 0, 0, 90)), () => g.lathe([[r * 1.5, -r * 0.4], [r * 1.5, r * 0.4]], nq(8), typeof col === 'function' ? col(pts[i][0], pts[i][1], pts[i][2]) : mul(col, 0.8))); }
}
/** top: a puff of smoke or steam rising from the origin */
function plume(g, s, col, seed = 0, glow = 0) {
  g.surf(K_PLAIN, 1, 0, glow);
  for (let i = 0; i < 4; i++) { const t = i / 3; g.in(M(Math.sin(seed + i * 1.7) * 0.1 * s * t, (0.1 + t * 0.55) * s, Math.cos(seed + i * 2.3) * 0.08 * s * t), () => g.add(new THREE.IcosahedronGeometry((0.09 + 0.1 * t) * s, 1), (x, y, z) => mul(col, 0.8 + 0.3 * noise3(x * 9 + seed, y * 9, z * 9) + 0.2 * t))); }
}
/** wall: rickety scaffolding: poles, a cross-brace and a plank walk */
function scaffold(g, w, h, wood, seed = 0) {
  const rnd = rng(seed * 53 + 3), tc = (i) => woodTint(mul(wood, 0.8 + 0.4 * rnd()), seed + i);
  g.surf(K_WOOD, 0.92);
  for (const e of [-1, 1]) g.in(M(e * w / 2, -h * 0.5, 0.2, (rnd() - 0.5) * 6, 0, (rnd() - 0.5) * 8), () => g.in(M(0, h * 0.55, 0, 0, 0, 90), () => g.beam(h * 1.15, 0.045, 0.045, 0.01, tc(e), 2)));
  g.beamTo([-w / 2, -h * 0.4, 0.2], [w / 2, h * 0.3, 0.21], 0.035, 0.03, 0.006, tc(3), 2);
  for (const y of [-0.05, 0.42]) { if (y * h > h * 0.5) continue; g.in(M(0, y * h, 0.12, (rnd() - 0.5) * 5, 0, (rnd() - 0.5) * 6), () => g.beam(w * 1.15, 0.03, 0.22, 0.006, tc(5 + y), 3)); for (const e of [-1, 1]) g.beamTo([e * w / 2, y * h - 0.03, 0], [e * w / 2, y * h - 0.03, 0.24], 0.04, 0.04, 0.006, tc(7), 1); }
}
/** wall: an awning in two colours on two props */
function awning(g, w, d, c1, c2, o = {}) {
  g.surf(K_CLOTH, 0.9);
  g.sheet(nq(10), 3, (u, v) => [(u - 0.5) * w, -v * d * 0.45 - 0.03 * Math.sin(u * Math.PI * (o.scallop || 3)) * v, 0.02 + v * d], (x, y, z, nx, ny, nz, u) => mul(Math.floor(u * (o.n || 6)) % 2 ? c1 : c2, 0.85 + 0.2 * noise3(x * 6, y * 6, z * 6)));
  g.surf(K_WOOD, 0.9);
  if (o.props !== false) for (const e of [-1, 1]) g.beamTo([e * w * 0.48, -d * 0.45, d], [e * w * 0.48, -d * 0.45 - 0.5, d * 0.25], 0.03, 0.03, 0.006, woodTint(rgb(0x5a4630), e), 1);
}
/** wall: a creeper climbing h up from the origin (or hanging when h < 0): stems and leaves */
function creeper(g, w, h, seed = 0, o = {}) {
  const rnd = rng(seed * 71 + 9), leaf = o.leaf || [rgb(0x3f6a2a), rgb(0x55803a), rgb(0x2f5524)], n = o.n || 3, nl = o.leaves ?? 9;
  for (let s = 0; s < n; s++) {
    const x0 = (s / Math.max(1, n - 1) - 0.5) * w * 0.7, pts = [];
    for (let q = 0; q <= 5; q++) { const t = q / 5; pts.push([x0 + (noise3(seed + s * 3.1, t * 2.2, 1) - 0.5) * w * 0.7 * t + (rnd() - 0.5) * 0.04, h * t * (0.75 + 0.25 * hash1(s, seed)), 0.02 + 0.015 * Math.sin(t * 9 + s)]); }
    g.surf(K_WOOD, 0.95); g.tube(pts, 0.014, 4, o.stem || [0.2, 0.17, 0.09], false);
    g.surf(K_LEAF, 0.8, 0, o.glow || 0);
    for (let q = 0; q < nl; q++) { const t = (q + rnd()) / nl, i = Math.min(4, Math.floor(t * 5)), f = t * 5 - i, x = lerp(pts[i][0], pts[i + 1][0], f) + (rnd() - 0.5) * 0.12, y = lerp(pts[i][1], pts[i + 1][1], f) + (rnd() - 0.5) * 0.08, sz = (o.size || 0.07) * (0.7 + 0.6 * rnd()), c = mul(o.bloom && rnd() < o.bloomP ? o.bloom : leaf[Math.floor(rnd() * leaf.length)], 0.8 + 0.4 * rnd());
      g.in(M(x, y, 0.035 + rnd() * 0.02, -20 + rnd() * 40, 0, rnd() * 360), () => g.poly([[0, -sz, 0], [sz * 0.6, 0, 0.012], [0, sz, 0], [-sz * 0.6, 0, 0.012]], 0, 0, 1, c)); }
  }
}
/** wall: a garland slung between two points w apart, beads of two colours */
function garland(g, w, sag, c1, c2, o = {}) {
  const n = Math.max(6, Math.round(w / 0.07));
  g.surf(K_LEAF, 0.8, 0, o.glow || 0);
  for (let i = 0; i <= n; i++) { const t = i / n, x = (t - 0.5) * w, y = -sag * Math.sin(t * Math.PI); g.in(M(x, y, 0.04), () => g.add(new THREE.IcosahedronGeometry(o.r || 0.035, 0), i % 3 === 0 ? c2 : mul(c1, 0.85 + 0.3 * hash1(i, 7)))); }
}

// =====================================================================================================
// The carnival's palette, its canvas and its paint
// =====================================================================================================
const RED = rgb(0x8e2a1e), CREAM = rgb(0xc8b88e), ROT = rgb(0x8e993a), ROT_D = rgb(0x4c5822), PURP = rgb(0x5a2a5e), YEL = rgb(0xc89a2a), PINK = rgb(0xb05a7a);
const WOOD = rgb(0x584032), WOOD_L = rgb(0x7e6444), WOOD_D = rgb(0x34261a), OCHRE = rgb(0xc89838), TEAL = rgb(0x3e8a86), INK = [0.07, 0.045, 0.04];
const VOID = [0.016, 0.013, 0.015], GLASS = rgb(0x9ab86a);
const STRIPES = [RED, CREAM];

/** colour c gone to rot: green-yellow bloom creeps up from the ground and spreads in patches */
function rotten(c, x, y, z, seed = 0, k = 1) {
  const blot = smooth(0.56, 0.84, noise3(x * 2.1 + seed * 0.37, y * 2.6 + 1.7, z * 2.1)) * 0.55, damp = smooth(0.5, 0, y) * 0.4;
  const t = clamp((blot + damp) * k, 0, 0.7);
  return mul(mix(c, ROT, t), 0.84 + 0.24 * noise3(x * 7 + seed, y * 7, z * 7));
}
const rotCol = (c, seed = 0, k = 1) => (x, y, z) => rotten(c, x, y, z, seed, k);
const lerp3 = (p, q, t) => [lerp(p[0], q[0], t), lerp(p[1], q[1], t), lerp(p[2], q[2], t)];
/** piecewise-linear profile through [[r, y], ...]: v 0..1 -> [r, y] */
const profAt = (pts) => (v) => { const f = clamp(v, 0, 1) * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)), t = f - i; return [lerp(pts[i][0], pts[i + 1][0], t), lerp(pts[i][1], pts[i + 1][1], t)]; };

/**
 * A round run of striped canvas about the local Y axis, laid stripe by stripe so every seam is crisp.
 * prof(v) -> [radius, y] for v 0..1; n stripes from angle o.a0; o.sag dips the cloth between the seams (o.sagV(v) shapes it).
 */
function drum(g, n, prof, cols, seed, o = {}) {
  const a0 = o.a0 || 0, span = o.span || TAU, nu = o.nu || 2, nv = o.nv || nq(5), sag = o.sag || 0;
  g.surf(o.kind ?? K_CLOTH, 0.92);
  for (let i = 0; i < n; i++) {
    if (o.skip && o.skip(i)) continue;
    const c = cols[i % cols.length];
    g.sheet(nu, nv, (u, v) => {
      const a = a0 + ((i + u) / n) * span, [r, y] = prof(v), rr = r * (1 - sag * Math.sin(u * Math.PI) * (o.sagV ? o.sagV(v) : 1));
      return [Math.cos(a) * rr, y, Math.sin(a) * rr];
    }, o.col ? o.col(c, i) : (x, y, z) => rotten(c, x, y, z, seed + i, o.rot ?? 1));
  }
}
/** a scalloped valance round a drum: one tongue per stripe, hanging d from height y0 at radius R */
function valance(g, n, R, y0, d, cols, seed, a0 = 0) {
  g.surf(K_CLOTH, 0.92);
  for (let i = 0; i < n; i++) {
    const c = cols[i % cols.length];
    g.sheet(3, 1, (u, v) => { const a = a0 + ((i + u) / n) * TAU, r = R + v * 0.015; return [Math.cos(a) * r, y0 - v * d * (0.45 + 0.55 * Math.sin(u * Math.PI)), Math.sin(a) * r]; }, (x, y, z) => rotten(c, x, y, z, seed + i, 0.5));
  }
}
/** a flat panel A B C D (A-B its foot, D-C its head) in n stripes running foot to head */
function panel(g, A, B, C, D, n, cols, seed, o = {}) {
  g.surf(o.kind ?? K_CLOTH, 0.9);
  for (let i = 0; i < n; i++) {
    const c = cols[i % cols.length];
    g.sheet(o.nu || 1, o.nv || 1, (u, v) => { const t = (i + u) / n, p = lerp3(lerp3(A, B, t), lerp3(D, C, t), v); if (o.sag) p[1] -= o.sag * Math.sin(u * Math.PI) * Math.sin(v * Math.PI); return p; },
      (x, y, z) => rotten(c, x, y, z, seed + i, o.rot ?? 1));
  }
}
/** a scalloped valance hanging d below the line a -> b: one tongue per stripe */
function valanceLine(g, a, b, n, d, cols, seed) {
  g.surf(K_CLOTH, 0.92);
  for (let i = 0; i < n; i++) {
    const c = cols[i % cols.length];
    g.sheet(3, 1, (u, v) => { const p = lerp3(a, b, (i + u) / n); p[1] -= v * d * (0.45 + 0.55 * Math.sin(u * Math.PI)); return p; }, (x, y, z) => rotten(c, x, y, z, seed + i, 0.5));
  }
}
/**
 * Marks that read as hand-painted lettering from across the field (no real words): rows of little strokes on the
 * local XY plane facing +Z, w x h, centred on the origin.
 */
function scrawl(g, w, h, seed, col = INK, rows = 1) {
  const rnd = rng(seed * 31 + 7), k = g.kind, lh = h / rows;
  g.surf(K_PLAIN, 0.8);
  for (let r = 0; r < rows; r++) {
    const cy = h / 2 - lh * (r + 0.5), n = Math.max(2, Math.round(w / (lh * 0.7))), cw = w / n, s = lh * 0.36, th = Math.max(0.006, lh * 0.09);
    const inks = Array.isArray(col[0]) ? col : [col], ink = inks[r % inks.length];
    for (let i = 0; i < n; i++) {
      const cx = -w / 2 + cw * (i + 0.5);
      if (rnd() < 0.12) continue; // a space between words
      const strokes = 2 + Math.floor(rnd() * 2);
      for (let q = 0; q < strokes; q++) {
        const ang = [0, 90, 90, 60, -60, 0, 90][Math.floor(rnd() * 7)] * DEG, len = s * (0.7 + 0.8 * rnd()), ox = cx + (rnd() - 0.5) * cw * 0.35, oy = cy + (rnd() - 0.5) * s * 0.7;
        const ca = Math.cos(ang), sa = Math.sin(ang), hx = (len / 2) * ca, hy = (len / 2) * sa, tx = -sa * th / 2, ty = ca * th / 2;
        g.flat([[ox - hx - tx, oy - hy - ty, 0.003], [ox + hx - tx, oy + hy - ty, 0.003], [ox + hx + tx, oy + hy + ty, 0.003], [ox - hx + tx, oy - hy + ty, 0.003]], ink);
      }
    }
  }
  g.kind = k;
}
/** a painted board w x h on the local origin facing +Z: framed, with lettering (rows) and o.blot dabs of colour */
function signboard(g, w, h, seed, o = {}) {
  const base = o.col || CREAM, edge = o.edge || RED;
  g.surf(K_WOOD, 0.85);
  g.cbox(w, h, 0.035, 0.008, (x, y, z) => mul(mix(base, ROT, 0.18 * smooth(0.5, 0.9, noise3(x * 4 + seed, y * 4, 1))), 0.8 + 0.25 * noise3(x * 9 + seed, y * 9, z * 9)));
  g.surf(K_WOOD, 0.8);
  for (const s of [-1, 1]) { g.in(M(0, s * (h / 2 - 0.012), 0.02), () => g.cbox(w, 0.024, 0.01, 0.003, edge)); g.in(M(s * (w / 2 - 0.012), 0, 0.02), () => g.cbox(0.024, h, 0.01, 0.003, edge)); }
  g.in(M(0, 0, 0.018), () => scrawl(g, w * 0.8, h * 0.62, seed, o.ink || [INK, mul(RED, 0.8)], o.rows || 1));
}
/** a paper bill pasted flat on the local XY plane facing +Z: torn at one corner, lettered, a daub or two of colour */
function poster(g, w, h, seed, o = {}) {
  const rnd = rng(seed * 13 + 1), tear = 0.25 + 0.2 * rnd();
  g.surf(K_PLAIN, 0.9);
  g.flat([[-w / 2, -h / 2, 0.004], [w / 2, -h / 2 + h * 0.08 * tear, 0.004], [w / 2 - w * tear * 0.4, h / 2, 0.004], [-w / 2, h / 2, 0.004]], [mul(CREAM, 0.78), mul(CREAM, 0.95), mul(CREAM, 0.9), mul(mix(CREAM, OCHRE, 0.3), 0.85)]);
  g.in(M(0, h * 0.22, 0.004), () => scrawl(g, w * 0.72, h * 0.18, seed, INK));
  g.in(M(0, -h * 0.26, 0.004), () => scrawl(g, w * 0.66, h * 0.3, seed + 3, [mul(RED, 0.8), INK], 2));
  const blot = o.blot || [RED, ROT_D, PURP][Math.floor(rnd() * 3)];
  g.in(M((rnd() - 0.5) * w * 0.2, -h * 0.02, 0.006), () => g.poly([0, 1, 2, 3, 4, 5].map((i) => { const a = (i / 6) * TAU, r = h * 0.09 * (0.8 + 0.4 * hash1(i, seed)); return [Math.cos(a) * r * 1.4, Math.sin(a) * r, 0]; }), 0, 0, 1, blot));
}
/** a string of pennant flags slung from a to b, sagging by sag */
function bunting(g, a, b, sag, cols, seed) {
  const pts = [];
  for (let i = 0; i <= 10; i++) { const t = i / 10, p = lerp3(a, b, t); p[1] -= sag * Math.sin(t * Math.PI); pts.push(p); }
  rope(g, pts, 0.007, [0.16, 0.12, 0.1], 4);
  const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, n = Math.max(3, Math.round(Math.hypot(dx, b[1] - a[1], dz) / 0.14)), s = 0.05;
  g.surf(K_CLOTH, 0.9);
  for (let i = 1; i < n; i++) {
    const t = i / n, p = lerp3(a, b, t); p[1] -= sag * Math.sin(t * Math.PI);
    g.flat([[p[0] - ux * s, p[1], p[2] - uz * s], [p[0] + ux * s, p[1], p[2] + uz * s], [p[0], p[1] - s * 1.9, p[2]]], mul(cols[i % cols.length], 0.85 + 0.25 * hash1(i, seed)));
  }
}
/** a cart wheel in the local XY plane, axle along Z: felloe, iron tyre, spokes and hub */
function cartWheel(g, r, spokes, rim, spoke, seed = 0, o = {}) {
  const th = o.th || r * 0.16;
  g.surf(K_WOOD, 0.85);
  g.add(new THREE.TorusGeometry(r * 0.9, r * 0.085, 5, nq(18)).scale(1, 1, th / (r * 0.17)), (x, y, z) => mul(rim, 0.8 + 0.3 * noise3(x * 9 + seed, y * 9, z * 9)));
  g.surf(K_PLAIN, 0.55, 0.75);
  g.add(new THREE.TorusGeometry(r, r * 0.035, 4, nq(20)).scale(1, 1, th / (r * 0.07)), mix(IRON, RUST, 0.45));
  g.surf(K_WOOD, 0.85);
  for (let i = 0; i < spokes; i++) g.in(M(0, 0, 0, 0, 0, (i * 360) / spokes + seed * 7), () => g.in(M(r * 0.46, 0, 0), () => g.beam(r * 0.78, r * 0.075, r * 0.055, 0.003, woodTint(spoke, seed + i))));
  g.in(M(0, 0, -th * 0.9, 90, 0, 0), () => g.cyl(r * 0.17, r * 0.15, th * 1.8, nq(8), mul(spoke, 0.75), true, true));
  g.surf(K_PLAIN, 0.5, 0.8);
  g.in(M(0, 0, th * 0.92), () => g.stud(r * 0.08, IRON, 6));
}
/** a supply crate standing on the local origin, s across: planked, with batten bands and a cross brace */
function crate(g, s, seed, col = WOOD_L, o = {}) {
  const c = mul(col, 0.82 + 0.3 * hash1(seed, 1));
  g.surf(K_WOOD, 0.9);
  g.in(M(0, s / 2, 0), () => g.cbox(s, s * (o.tall || 1), s, s * 0.03, (x, y, z) => mul(c, (0.8 + 0.25 * noise3(x * 3, y * 22 + seed, z * 3)) * (Math.abs(((y / s) * 4 + 8) % 1 - 0.5) > 0.46 ? 0.6 : 1))));
  const hh = s * (o.tall || 1);
  for (const y of [0.05, 0.95]) g.in(M(0, hh * y, 0), () => g.cbox(s * 1.04, s * 0.08, s * 1.04, 0.006, woodTint(mul(c, 0.7), seed + y)));
  for (const z of [-1, 1]) g.in(M(0, hh / 2, z * (s / 2 + 0.006), 0, 0, 45 * z), () => g.beam(s * 1.2, s * 0.08, 0.014, 0.004, woodTint(mul(c, 0.7), seed + z)));
  if (o.mark) { g.surf(K_PLAIN, 0.8); g.in(M(s * 0.5 + 0.009, hh * 0.55, 0, 0, 90, 0), () => g.flat([[-s * 0.16, -s * 0.16, 0], [s * 0.16, -s * 0.16, 0], [s * 0.16, s * 0.16, 0], [-s * 0.16, s * 0.16, 0]], o.mark)); }
}
/** a tied sack slumped on the local origin, s high */
function sack(g, s, seed, col = rgb(0xb8a37a)) {
  const rnd = rng(seed * 7 + 2), lean = (rnd() - 0.5) * 0.3;
  g.surf(K_CLOTH, 0.95);
  g.sheet(nq(10), nq(7), (u, v) => {
    const a = u * TAU, t = v, rr = s * 0.46 * Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.08)) * (t > 0.8 ? 0.55 + 0.45 * (1 - (t - 0.8) / 0.2) : 1) * (1 + 0.12 * noise3(Math.cos(a) * 2 + seed, t * 3, Math.sin(a) * 2));
    return [Math.cos(a) * rr * 1.1 + lean * t * s, t * s * 0.95 - 0.01, Math.sin(a) * rr];
  }, (x, y, z) => mul(col, 0.7 + 0.4 * noise3(x * 14 + seed, y * 14, z * 14)), true);
  rope(g, [[lean * 0.82 * s - s * 0.12, s * 0.8, 0], [lean * 0.82 * s, s * 0.84, s * 0.12], [lean * 0.82 * s + s * 0.12, s * 0.8, 0]], s * 0.025, rgb(0x8a6a3a), 4);
}
/** an iron-bound chest standing on the local origin, w x d, h to the lid; open = lid thrown back, heaped with gold */
function chest(g, w, d, h, seed, o = {}) {
  const wood = o.wood || rgb(0x5a3a24), iron = o.iron || mix(IRON, RUST, 0.3);
  g.surf(K_WOOD, 0.85);
  g.in(M(0, h / 2, 0), () => g.cbox(w, h, d, 0.012, (x, y, z) => mul(wood, (0.75 + 0.3 * noise3(x * 2, y * 30 + seed, z * 2)) * (Math.abs(((y / h) * 3 + 6) % 1 - 0.5) > 0.47 ? 0.6 : 1))));
  const lid = () => {
    g.surf(K_WOOD, 0.85);
    g.in(new THREE.Matrix4().makeScale(1, 0.55, 1), () => {
      g.in(M(-w / 2, 0, 0, 0, 0, -90), () => g.lathe([[d / 2, 0], [d / 2, w]], nq(8), (x, y, z) => mul(wood, 0.8 + 0.25 * noise3(x * 20, y * 3 + seed, z * 20)), Math.PI / 2, Math.PI * 1.5));
      for (const s of [-1, 1]) g.poly(Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * Math.PI; return [s * w / 2, Math.sin(a) * d / 2, Math.cos(a) * d / 2]; }), s, 0, 0, mul(wood, 0.7));
      g.surf(K_PLAIN, 0.5, 0.85);
      for (const x of [-w * 0.32, w * 0.32]) g.in(M(x - 0.015, 0, 0, 0, 0, -90), () => g.lathe([[d / 2 + 0.008, 0], [d / 2 + 0.008, 0.03]], nq(8), iron, Math.PI / 2, Math.PI * 1.5));
    });
  };
  if (o.open) {
    g.in(M(0, h, -d / 2, -100, 0, 0), () => g.in(M(0, 0, d / 2), lid));
    g.in(M(0, h - 0.04, 0), () => goldPile(g, w * 0.44, d * 0.4, d * 0.3, seed, Math.round(nq(10))));
  } else g.in(M(0, h, 0), lid);
  g.surf(K_PLAIN, 0.5, 0.85);
  for (const x of [-w * 0.32, w * 0.32]) g.in(M(x, h / 2, 0), () => g.cbox(0.03, h + 0.008, d + 0.012, 0.004, iron));
  g.in(M(0, h * 0.72, d / 2 + 0.012), () => g.cbox(0.06, 0.07, 0.018, 0.005, o.lock || BRASS));
}
/** a little rock to bed things in: an icosahedron knocked about */
function pebble(g, r, seed, col) {
  const geo = new THREE.IcosahedronGeometry(r, 1), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = 0.8 + 0.35 * noise3(p.getX(i) * 4 / r + seed, p.getY(i) * 4 / r, p.getZ(i) * 4 / r); p.setXYZ(i, p.getX(i) * k, Math.max(-r * 0.3, p.getY(i) * k * 0.7), p.getZ(i) * k); }
  geo.computeVertexNormals();
  g.surf(K_STONE, 0.95);
  g.add(geo, (x, y, z, nx, ny) => mul(col, (0.7 + 0.4 * noise3(x * 9 + seed, y * 9, z * 9)) * (0.8 + 0.2 * ny)));
}
/** a spear standing from a to b (iron head at b) */
function spear(g, a, b, seed = 0) {
  const f = along(a, b);
  g.surf(K_WOOD, 0.85);
  g.in(f.m, () => g.beam(f.L, 0.028, 0.028, 0.008, woodTint(WOOD, seed)));
  const t = [(b[0] - a[0]) / f.L, (b[1] - a[1]) / f.L, (b[2] - a[2]) / f.L];
  g.surf(K_PLAIN, 0.4, 0.85);
  g.tube([b, [b[0] + t[0] * 0.08, b[1] + t[1] * 0.08, b[2] + t[2] * 0.08], [b[0] + t[0] * 0.2, b[1] + t[1] * 0.2, b[2] + t[2] * 0.2]], [0.022, 0.03, 0.001], 4, [0.3, 0.3, 0.32]);
}
const DIRT = rgb(0x5a4a36);


/** a round tent at the local origin: striped wall and bell-curved roof, scalloped valance, door toward +Z (from props/carnival.js) */
function roundTent(g, o) {
  const n = o.n || 16, R = o.R, wh = o.wh, pk = o.pk, seed = o.seed || 1, cols = o.cols || STRIPES, a0 = Math.PI / 2 - Math.PI / n;
  drum(g, n, (v) => [R * (1 + 0.03 * Math.sin(v * Math.PI)), v * wh], cols, seed, { a0, nv: 2 });
  const eave = R * 1.1;
  drum(g, n, (v) => [eave * (1 - v), wh + 0.03 + (pk - wh - 0.03) * Math.pow(v, 1.75)], cols, seed + 30, { a0, nv: nq(7), sag: 0.05, sagV: (v) => 1 - v, rot: 0.6 });
  valance(g, n, eave + 0.005, wh + 0.035, 0.11, [cols[1], cols[0]], seed + 60, a0);
  if (o.door !== false) {
    const dz = R * 1.03 + 0.005, dw = Math.min(0.17, R * 0.22), dh = wh * 0.92;
    g.surf(K_PLAIN, 1);
    g.flat([[-dw, 0.005, dz], [dw, 0.005, dz], [dw * 0.7, dh * 0.75, dz], [0, dh, dz], [-dw * 0.7, dh * 0.75, dz]].map((p) => p), VOID);
    g.surf(K_CLOTH, 0.9);
    for (const s of [-1, 1]) g.flat([[s * dw, 0.01, dz + 0.012], [s * dw * 0.7, dh * 0.75, dz + 0.012], [s * dw * 0.2, dh, dz + 0.012], [s * (dw + 0.12), 0.06, dz + 0.03]], [rotten(cols[0], s, 0.1, 1, seed), mul(cols[0], 0.9), mul(cols[0], 0.85), mul(cols[0], 0.7)]);
  }
  // finial and pennant
  g.surf(K_PLAIN, 0.35, 0.9);
  g.in(M(0, pk - 0.03, 0), () => { g.lathe([[0.03, 0], [0.045, 0.03], [0.03, 0.07], [0.012, 0.09]], 8, YEL); g.in(M(0, 0.05, 0), () => pennon(g, o.pole || 0.34, 0.26, RED, null, { knob: YEL })); });
  // guy ropes and pegs
  const ng = o.guys ?? 6;
  for (let i = 0; i < ng; i++) {
    const a = a0 + Math.PI / n + ((i + 0.5) / ng) * TAU;
    if (Math.abs(Math.sin(a) - 1) < 0.15) continue;
    const c = Math.cos(a), s = Math.sin(a), ex = eave + 0.01, gx = Math.min(eave + 0.3, o.reach || 9);
    rope(g, [[c * ex, wh + 0.04, s * ex], [c * (ex + gx) / 2, wh * 0.45, s * (ex + gx) / 2], [c * gx, 0.04, s * gx]], 0.006, rgb(0xb89c68), 3);
    g.surf(K_WOOD, 0.9); g.in(M(c * gx, 0.04, s * gx, 0, 0, 0), () => g.cbox(0.03, 0.1, 0.03, 0.005, WOOD_L));
  }
}

// =====================================================================================================
// The booth kit: tiers, parts, the root, and the pieces every booth is made of
// =====================================================================================================
const EMPTY = (() => {
  const e = new THREE.BufferGeometry();
  for (const [k, n] of [['position', 3], ['normal', 3], ['color', 3], ['aPbr', 3]]) e.setAttribute(k, new THREE.BufferAttribute(new Float32Array(0), n));
  e.setIndex([]);
  e.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0.01); e.boundingBox = new THREE.Box3(new THREE.Vector3(), new THREE.Vector3());
  return e;
})();
/** one geometry per LOD tier (make(g) runs with TIER set, so nq() and fine() follow it); levels = 1 for lean clutter */
function tierGeos(key, make, levels = 3) {
  const out = [];
  for (let t = 0; t < levels; t++) {
    const prev = TIER;
    TIER = levels === 1 ? 1 : t;
    try { out.push(geoOnce(`booth:${key}`, () => { const a = new Geo(); make(a); return a.n ? a.build() : EMPTY; })); } finally { TIER = prev; }
  }
  return out;
}
/** a mesh of the shared sculpt material carrying its tiers */
function part(key, make, levels = 3, parent = null) {
  const geos = tierGeos(key, make, levels), m = meshOf(geos[0]);
  m.userData.geos = geos;
  if (parent) parent.add(m);
  return m;
}
const NOW = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
/**
 * Hand the piece back: its meshes' tiers gathered in userData.lod (rigkit's format, so setLod and the viewer's lod=
 * work), moving parts posed from updateMatrixWorld (an own property: factions.js restyle leaves it alone), the
 * item-state animator as userData.booth, and userData.animated so landView never draws it instanced.
 */
function finish(root, o = {}) {
  const meshes = [];
  root.traverse((c) => { if (c.isMesh && c.userData.geos) meshes.push({ mesh: c, geos: c.userData.geos }); });
  const levels = meshes.reduce((n, e) => Math.max(n, e.geos.length), 1);
  root.userData.lod = levels > 1 ? { levels, level: 0, meshes, struct: true, steps: o.steps } : null;
  const pose = o.pose || null;
  root.updateMatrixWorld = function (force) { if (pose) pose(NOW()); THREE.Object3D.prototype.updateMatrixWorld.call(this, force); };
  if (o.anim) root.userData.booth = o.anim;
  if (o.setup) root.userData.boothSetup = o.setup;
  if (pose || o.anim || o.setup) root.userData.animated = true;
  if (o.muzzle) root.userData.muzzle = o.muzzle;
  if (o.tall) root.userData.tall = o.tall;
  return root;
}
/** a root whose content group is quarter-turned when the footprint is placed long way down (h > w) */
function rootFor(w, h) { const root = new THREE.Group(), g = new THREE.Group(); if (h > w) g.rotation.y = Math.PI / 2; root.add(g); return [root, g]; }
/** a static piece: one mesh, three tiers (or one, for lean clutter) */
const solid = (key, make, levels = 3) => (def, w, h) => { const [root, g] = rootFor(w, h); part(key, make, levels, g); return finish(root); };

const COPPER = rgb(0xb8683a), VERD = rgb(0x4f9a80), SLIME = rgb(0xa6c430), PUS = rgb(0xd8cf6a), MURK = rgb(0x34421e), BLOOD = rgb(0x6e1812);
const FLESH = rgb(0xc8957a), CANVAS = rgb(0xcfc29c), MUSTARD = rgb(0xc8a030), GILT = rgb(0xa8823a), STEEL = rgb(0x6e6a62), POP = rgb(0xf2e6b0);
const FLOSS = rgb(0xf0a0c8), TOFFEE = rgb(0x8e2010), NAVY = rgb(0x2a3a6a), MIRROR = rgb(0xc4d4dc), TOADC = rgb(0x7f8f34), BULB = [1.0, 0.78, 0.36];
// pustule-bulbs: the carnival's lights are swollen boils, bile-green, jaundiced, and raw red
const BULBS = [[0.62, 1.0, 0.2], [1.0, 0.78, 0.22], [0.9, 0.3, 0.16], [0.75, 0.95, 0.4]];
const SICK = [rgb(0x8e993a), rgb(0xc8b040)];

/** a squared timber post standing at (x, z) */
function post(g, x, z, h, r = 0.04, col = WOOD, seed = 0, y0 = 0) { g.surf(K_WOOD, 0.88); g.in(M(x, y0 + h / 2, z), () => g.cbox(r * 2, h, r * 2, r * 0.25, woodTint(col, seed + x * 7 + z * 3))); }
/** a round pole painted in bands (crisp seams: each band is its own drum) */
function bandPole(g, x, z, h, r, cols = STRIPES, band = 0.2, y0 = 0) {
  const n = Math.max(1, Math.round(h / band)), bh = h / n;
  g.surf(K_WOOD, 0.7);
  for (let i = 0; i < n; i++) g.in(M(x, y0 + i * bh, z), () => g.cyl(r, r, bh, nq(8), cols[i % cols.length], false, i === n - 1));
}
function ball(g, x, y, z, r, col, seg = 8) { g.in(M(x, y, z), () => g.add(new THREE.SphereGeometry(r, nq(seg), Math.max(3, nq(seg * 0.6))), col)); }
function knob(g, x, y, z, r, col = GILT) { g.surf(K_PLAIN, 0.35, 0.9); ball(g, x, y, z, r, col); }
/** a row of glowing bulbs from a to b (left out on the far tier) */
function bulbs(g, a, b, n, r = 0.022, glow = 1.4, cols = BULBS) {
  if (!fine(2)) return;
  g.surf(K_PLAIN, 0.3, 0, glow);
  for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) : 0.5; g.in(M(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)), () => g.add(new THREE.IcosahedronGeometry(r, 0), cols[i % cols.length])); }
}
/** a lettered board, plain on the far tier */
function sign(g, w, h, seed, o = {}) {
  if (fine(2)) return signboard(g, w, h, seed, o);
  g.surf(K_WOOD, 0.85); g.cbox(w, h, 0.035, 0.006, o.col || CREAM);
}
/** a striped panel, fewer stripes far off */
const stripes = (n) => (fine(2) ? n : Math.max(2, Math.round(n / 2.5)) * 2 - (n % 2 ? 1 : 0));
// ---------- plague imagery: daemon heads, imps, pustules, flies and bile ----------
const DSKIN = [rgb(0x8a9a44), rgb(0xb8a050), rgb(0x9a7a8a)];
/**
 * A plague-daemon's head s across, on the origin, looking toward +Z: a bloated mottled skull, one great rheumy eye,
 * a crooked horn (or two), a split grin of rotten teeth and a lolling tongue, boils. o.hood puts a jester's hood on it.
 */
function daemonHead(g, s, seed = 0, o = {}) {
  const skin = o.skin || DSKIN[seed % 3], sores = (x, y, z) => mix(mul(skin, 0.75 + 0.35 * noise3(x * 9 / s + seed, y * 9 / s, z * 9 / s)), [0.55, 0.18, 0.16], 0.5 * smooth(0.2, 0.06, cells3(x * 6 / s + seed, y * 6 / s, z * 6 / s)));
  g.surf(K_PLAIN, 0.55, 0.05);
  g.in(M(0, 0, 0, 0, 0, 0, s), () => {
    g.add(new THREE.SphereGeometry(0.5, nq(12), nq(9)).scale(1.05, 0.95, 0.9), sores);
    g.in(M(0, -0.28, 0.12), () => g.add(new THREE.SphereGeometry(0.36, nq(10), nq(6)).scale(1.15, 0.6, 0.9), sores));
    // the one great eye, glowing a little, its lid drooping
    g.surf(K_PLAIN, 0.25, 0.05, 0.5); ball(g, 0.04, 0.1, 0.42, 0.15, [0.95, 0.85, 0.3], 8);
    g.surf(K_PLAIN, 0.4); ball(g, 0.06, 0.1, 0.55, 0.055, VOID, 5);
    g.surf(K_PLAIN, 0.6); g.in(M(0.04, 0.2, 0.42, -25, 0, 0), () => g.add(new THREE.SphereGeometry(0.17, nq(8), nq(4), 0, TAU, 0, Math.PI / 2).scale(1, 0.5, 1), mul(skin, 0.7)));
    // the grin and its teeth, the tongue lolling out
    g.surf(K_PLAIN, 0.9); g.in(M(0, -0.25, 0.42), () => g.add(new THREE.SphereGeometry(0.22, nq(8), nq(4)).scale(1.3, 0.35, 0.3), [0.12, 0.03, 0.03]));
    if (fine(2)) { g.surf(K_PLAIN, 0.6); for (let i = 0; i < 6; i++) g.in(M(-0.22 + i * 0.09, -0.2 - (i % 2) * 0.02, 0.5), () => g.add(new THREE.ConeGeometry(0.025, 0.07, 4).rotateX(Math.PI), mix(BONE, PUS, 0.5))); }
    g.surf(K_PLAIN, 0.3, 0.05); g.tube([[0.05, -0.3, 0.48], [0.08, -0.42, 0.6], [0.04, -0.6, 0.58]], [0.07, 0.065, 0.04], Math.max(4, nq(6)), rgb(0xa8506a), true);
    // the horn: one crooked, or a pair
    g.surf(K_PLAIN, 0.6);
    const horns = o.pair ? [-1, 1] : [seed % 2 ? 1 : -1];
    for (const e of horns) horn(g, [[e * 0.18, 0.38, 0], [e * 0.3, 0.6, -0.05], [e * 0.26, 0.82, 0.05], [e * 0.36, 0.95, 0.1]], 0.09, BONE_OLD, mul(BONE, 0.4));
    // boils
    if (fine(2)) { g.surf(K_PLAIN, 0.3, 0.05, 0.4); for (let i = 0; i < 4; i++) { const a = i * 1.7 + seed; ball(g, Math.cos(a) * 0.42, 0.05 + Math.sin(a * 2) * 0.2, Math.sin(a) * 0.3 + 0.12, 0.05, PUS, 5); } }
    if (o.hood) { g.surf(K_CLOTH, 0.85); for (const e of [-1, 1]) g.tube([[e * 0.15, 0.4, -0.1], [e * 0.45, 0.65, -0.15], [e * 0.75, 0.45, -0.1]], [0.22, 0.13, 0.04], 6, e > 0 ? PURP : MUSTARD, true); g.surf(K_PLAIN, 0.4, 0.8); for (const e of [-1, 1]) ball(g, e * 0.78, 0.42, -0.1, 0.07, BRASS, 5); }
  });
}
/** a squat grinning imp about s tall sitting on the origin: round belly, horns, lolling tongue, boils */
function imp(g, s, seed = 0) {
  const skin = mix(rgb(0x7a9a3a), rgb(0xa8a040), hash1(seed, 3));
  g.surf(K_PLAIN, 0.55, 0.05);
  g.in(M(0, 0, 0, 0, 0, 0, s), () => {
    g.add(new THREE.SphereGeometry(0.32, nq(10), nq(7)).translate(0, 0.32, 0), (x, y, z) => mul(skin, 0.75 + 0.35 * noise3(x * 12 + seed, y * 12, z * 12)));
    g.in(M(0, 0.7, 0.05), () => g.add(new THREE.SphereGeometry(0.2, nq(9), nq(6)), skin));
    g.surf(K_PLAIN, 0.3, 0, 0.5); ball(g, 0, 0.74, 0.19, 0.06, [0.95, 0.85, 0.3], 5);
    g.surf(K_PLAIN, 0.4); g.tube([[0, 0.6, 0.18], [0.02, 0.5, 0.26], [0, 0.42, 0.25]], [0.05, 0.04, 0.02], 4, rgb(0xa8506a), true);
    g.surf(K_PLAIN, 0.6); for (const e of [-1, 1]) horn(g, [[e * 0.1, 0.84, 0], [e * 0.18, 0.98, -0.02], [e * 0.16, 1.08, 0.03]], 0.04, BONE_OLD, mul(BONE, 0.45));
    for (const e of [-1, 1]) { g.surf(K_PLAIN, 0.55); g.tube([[e * 0.25, 0.45, 0.05], [e * 0.36, 0.3, 0.16], [e * 0.3, 0.16, 0.24]], 0.05, 4, skin, true); g.tube([[e * 0.15, 0.08, 0.1], [e * 0.2, 0.02, 0.3]], 0.06, 4, skin, true); }
    if (fine(2)) { g.surf(K_PLAIN, 0.3, 0.05, 0.4); for (let i = 0; i < 3; i++) ball(g, Math.cos(i * 2 + seed) * 0.28, 0.3 + i * 0.08, Math.sin(i * 2 + seed) * 0.2 + 0.1, 0.035, PUS, 4); }
  });
}
/** a cloud of flies about (x, y, z), r across (left out far off) */
function flies(g, x, y, z, n = 10, r = 0.25, seed = 0) {
  if (!fine(2)) return;
  const rnd = rng(seed * 17 + 5), k = g.kind;
  g.surf(K_PLAIN, 0.5);
  for (let i = 0; i < (fine() ? n : Math.ceil(n / 2)); i++) { const a = rnd() * TAU, d = r * Math.sqrt(rnd()); g.in(M(x + Math.cos(a) * d, y + (rnd() - 0.5) * r, z + Math.sin(a) * d), () => g.add(new THREE.OctahedronGeometry(0.014, 0), [0.03, 0.035, 0.02])); }
  g.kind = k;
}
/** bile drips hanging under the edge a -> b */
function drips(g, a, b, n = 6, len = 0.12, seed = 0) {
  if (!fine(2)) return;
  g.surf(K_PLAIN, 0.2, 0.1, 0.35);
  for (let i = 0; i < n; i++) { const t = (i + 0.5 + (hash1(i, seed) - 0.5) * 0.6) / n, p = lerp3(a, b, t), l = len * (0.4 + hash1(i, seed, 2)); g.in(M(p[0], p[1] - l / 2, p[2]), () => { g.add(new THREE.ConeGeometry(0.014, l, 4).rotateX(Math.PI), BILE_C.map((c) => c * 1.6)); }); g.in(M(p[0], p[1] - l, p[2]), () => g.add(new THREE.SphereGeometry(0.018, 4, 3), BILE_C.map((c) => c * 1.7))); }
}
/** a puddle of bile on the ground at (x, z) */
function bilePuddle(g, x, z, r, seed = 0) { g.in(M(x, 0.012, z), () => waterDisc(g, r, 0, mix(SLIME, MURK, 0.35), seed, 0.25)); }

/**
 * A game or food booth hx across (half), between fz (its front, +Z) and bz (its back): a striped skirt under a
 * counter, a back wall of boards, corner posts, a striped awning with its valance, a lettered board with bulbs.
 * o: h (counter), top (wall), cols, wall (board colours), counter, edge, signCol, seed, awn (false), sign (false), sides
 */
function booth(g, hx, fz, bz, o = {}) {
  const h = o.h ?? 0.52, top = o.top ?? 1.22, cols = o.cols || STRIPES, seed = o.seed || 1, fw = fz + 0.06;
  panel(g, [-hx, 0, fz], [hx, 0, fz], [hx, h, fz], [-hx, h, fz], stripes(10), cols, seed);
  for (const s of [-1, 1]) panel(g, [s * hx, 0, bz], [s * hx, 0, fz], [s * hx, h, fz], [s * hx, h, bz], stripes(4), cols, seed + 2 + s);
  g.surf(K_WOOD, 0.85); g.in(M(0, h + 0.025, (fz + bz) / 2 + 0.04), () => g.cbox(hx * 2 + 0.1, 0.05, fz - bz + 0.14, 0.01, woodTint(o.counter || WOOD_L, seed)));
  const wall = o.wall || [mul(PURP, 1.1), PURP, mul(PURP, 0.85)];
  if (fine(2)) g.in(M(-hx, 0, bz), () => plankWall(g, hx * 2, top, wall, seed + 5, { even: true }));
  else { g.surf(K_WOOD, 0.9); g.in(M(0, top / 2, bz), () => g.cbox(hx * 2, top, 0.04, 0.005, wall[1])); }
  if (o.sides !== false) for (const s of [-1, 1]) { g.surf(K_WOOD, 0.9); g.in(M(s * hx, (h + top) / 2 + 0.03, (fz + bz) / 2), () => g.cbox(0.03, top - h - 0.06, fz - bz, 0.004, rotCol(wall[0], seed + s, 0.6))); }
  for (const [x, z, hh] of [[-hx, fw, top + 0.2], [hx, fw, top + 0.2], [-hx, bz, top + 0.1], [hx, bz, top + 0.1]]) post(g, x, z, hh, 0.035, WOOD, seed);
  if (o.awn !== false) {
    const y0 = top + 0.1, ov = 0.3;
    panel(g, [-hx - 0.06, y0 + 0.16, bz], [hx + 0.06, y0 + 0.16, bz], [hx + 0.06, y0 - 0.06, fz + ov], [-hx - 0.06, y0 - 0.06, fz + ov], stripes(10), cols, seed + 7);
    if (fine(2)) valanceLine(g, [-hx - 0.06, y0 - 0.06, fz + ov], [hx + 0.06, y0 - 0.06, fz + ov], 10, 0.08, [cols[1], cols[0]], seed + 8);
  }
  if (o.sign !== false) {
    const sy = top + 0.45, sz = fz + 0.33;
    g.in(M(0, sy, sz, -8, 0, 0), () => sign(g, hx * 1.8, 0.26, seed + 9, { edge: o.edge || YEL, col: o.signCol }));
    bulbs(g, [-hx * 0.88, sy + 0.16, sz - 0.02], [hx * 0.88, sy + 0.16, sz - 0.02], fine() ? 9 : 5);
    // a plague-daemon's head leers over the board
    if (fine(2) && o.crest !== false) g.in(M(0, sy + 0.32, sz - 0.04), () => daemonHead(g, 0.3, seed, { hood: seed % 2 === 0 }));
  }
  // rot: bile dripping from the awning, a puddle at the counter, flies, an imp squatting on the roof
  if (o.awn !== false) drips(g, [-hx, top + 0.04, fz + 0.3], [hx, top + 0.04, fz + 0.3], Math.round(hx * 8), 0.14, seed);
  if (fine(2)) bilePuddle(g, hx * 0.4, fz + 0.32, 0.2, seed);
  flies(g, -hx * 0.3, h + 0.3, fz, 12, 0.3, seed);
  if (fine() && o.imp !== false) g.in(M(hx * 0.7 * (seed % 2 ? 1 : -1), top + 0.22, (fz + bz) / 2, 0, (seed % 2 ? -30 : 30), 0), () => imp(g, 0.32, seed));
}
/** a little person s tall (0.9 is a man) on the origin, facing +Z: coat, arms, head, an optional hat */
function mannikin(g, s, coat, o = {}) {
  g.in(M(0, 0, 0, 0, 0, 0, s), () => {
    g.surf(K_CLOTH, 0.9);
    g.lathe([[0.11, 0], [0.15, 0.1], [0.145, 0.42], [0.11, 0.6], [0.055, 0.66]], nq(8), coat);
    const up = o.up || 0;
    for (const e of [-1, 1]) g.tube([[e * 0.14, 0.58, 0], [e * 0.21, 0.42 + up * 0.25, 0.05], [e * 0.2, 0.28 + up * 0.5, 0.1]], 0.035, Math.max(4, nq(5)), coat, true);
    g.surf(K_PLAIN, 0.7); ball(g, 0, 0.76, 0, 0.1, o.skin || mix(FLESH, DSKIN[2], 0.45), 8);
    if (o.hat) { g.surf(K_CLOTH, 0.8); g.in(M(0, 0.82, 0), () => { g.cyl(0.16, 0.16, 0.015, nq(10), o.hat, true, true); g.cyl(0.08, 0.07, o.tall ?? 0.16, nq(8), o.hat, false, true); }); }
    if (o.ruff) { g.surf(K_CLOTH, 0.9); g.in(M(0, 0.655, 0), () => g.add(new THREE.TorusGeometry(0.075, 0.03, 4, nq(10)).rotateX(Math.PI / 2), o.ruff)); }
  });
}
/** a squat warty toad, s long, on the origin facing +Z; bloat swells it; its pustules glow a little */
function toad(g, s, seed = 0, col = TOADC, bloat = 1) {
  const nu = nq(18), nv = nq(12);
  g.surf(K_PLAIN, 0.5, 0.05);
  g.sheet(nu, nv, (u, v) => {
    const a = u * TAU, t = v * Math.PI, sx = Math.sin(t) * Math.cos(a), sy = Math.cos(t), sz = Math.sin(t) * Math.sin(a);
    const wart = 1 + 0.07 * smooth(0.28, 0.08, cells3(sx * 3.2 + seed, sy * 3.2, sz * 3.2));
    const y = Math.max(0.02 * s, (0.26 + sy * 0.24 * bloat) * s);
    return [sx * 0.4 * s * bloat * wart, y * wart, sz * 0.48 * s * wart + Math.max(0, sy) * 0.08 * s];
  }, (x, y, z) => {
    const c = cells3(x * 9 / s + seed, y * 9 / s, z * 9 / s), belly = smooth(0.24 * s, 0.1 * s, y);
    return mix(mix(mul(col, 0.7 + 0.4 * noise3(x * 6 / s, y * 6 / s, z * 6 / s)), PUS, 0.6 * smooth(0.2, 0.05, c)), mul(PUS, 0.9), belly * 0.6);
  }, true);
  for (const e of [-1, 1]) {
    g.surf(K_PLAIN, 0.2, 0.1, 0.25); ball(g, e * 0.16 * s, 0.47 * s * Math.min(1.15, bloat), 0.27 * s, 0.065 * s, YEL, 7);
    g.surf(K_PLAIN, 0.3); ball(g, e * 0.17 * s, 0.48 * s * Math.min(1.15, bloat), 0.32 * s, 0.025 * s, VOID, 5);
    g.surf(K_PLAIN, 0.6);
    g.tube([[e * 0.3 * s, 0.16 * s, 0.22 * s], [e * 0.36 * s, 0.07 * s, 0.34 * s], [e * 0.33 * s, 0.01 * s, 0.42 * s]], 0.045 * s, Math.max(4, nq(5)), mul(col, 0.8), true);
    g.tube([[e * 0.32 * s, 0.14 * s, -0.25 * s], [e * 0.48 * s, 0.06 * s, -0.12 * s], [e * 0.44 * s, 0.01 * s, 0.04 * s]], 0.06 * s, Math.max(4, nq(5)), mul(col, 0.75), true);
  }
}
/** a glass bowl of radius r and height h on the origin: thin glass, murky water to `fill`, a rolled lip */
function bowlGlass(g, r, h, o = {}) {
  const prof = [[r * 0.45, 0], [r * 0.85, h * 0.12], [r, h * 0.45], [r * 0.92, h * 0.8], [r * 0.7, h * 0.97], [r * 0.74, h]];
  g.surf(K_PLAIN, 0.05, 0.3, o.glow || 0);
  g.lathe(prof, nq(o.seg || 20), (x, y, z) => mix(o.tint || rgb(0x9ac8c0), [1, 1, 1], 0.15 + 0.2 * smooth(0.6, 0.95, noise3(x * 6, y * 6, z * 6))));
}
/** murky water standing in a bowl or tub of radius r: a disc at height y */
function waterDisc(g, r, y, col = MURK, seed = 0, glow = 0.05) {
  g.surf(K_PLAIN, 0.15, 0.2, glow);
  g.in(M(0, y, 0), () => g.sheet(nq(20), Math.max(2, nq(4)), (u, v) => { const a = u * TAU; return [Math.cos(a) * r * v, 0.008 * Math.sin(v * 12 + a * 3 + seed), Math.sin(a) * r * v]; }, (x, y2, z) => mul(col, 0.75 + 0.45 * noise3(x * 5 + seed, 1, z * 5)), true));
}
/** an iron-hooped wooden tub on the origin, radius r, height h */
function tub(g, r, h, wood = WOOD, seed = 0) {
  g.surf(K_WOOD, 0.85);
  const n = nq(16);
  g.sheet(n * 2, 2, (u, v) => { const a = u * TAU; return [Math.cos(a) * r * (1 - 0.06 * (1 - v)), v * h, Math.sin(a) * r * (1 - 0.06 * (1 - v))]; },
    (x, y, z, nx, ny, nz, u) => { const i = Math.round(u * n * 2); return i % 2 ? mul(wood, 0.8 + 0.35 * hash1((i >> 1) % n, seed)) : mul(wood, 0.45); }, true);
  g.lathe([[r * 0.98, h], [r * 0.9, h], [r * 0.9, h * 0.1], [0, h * 0.1]], n, mul(wood, 0.6));
  if (fine(2)) { g.surf(K_PLAIN, 0.5, 0.85); for (const v of [0.15, 0.85]) g.lathe([[r * (1 - 0.06 * (1 - v)) + 0.004, v * h - 0.025], [r * (1 - 0.06 * (1 - v)) + 0.01, v * h], [r * (1 - 0.06 * (1 - v)) + 0.004, v * h + 0.025]], n, IRON); }
}
/** a wooden cart wheel stood on its rim at (x, z), axle along Z */
function wheelAt(g, x, z, r, rim = RED, spoke = CREAM, seed = 0) { g.in(M(x, r, z), () => (fine(2) ? cartWheel(g, r, 8, rim, spoke, seed, { th: 0.04 }) : (g.surf(K_WOOD, 0.85), g.in(M(0, 0, -0.02, 90, 0, 0), () => g.cyl(r, r, 0.04, nq(10), rim, true, true))))); }
/** a coil of rope lying on the origin */
function coil(g, r, turns = 3, col = rgb(0xb89c68)) { if (!fine(2)) return; for (let i = 0; i < turns; i++) { const pts = []; for (let k = 0; k <= 12; k++) { const a = (k / 12) * TAU; pts.push([Math.cos(a) * (r - i * 0.012), 0.014 + i * 0.02, Math.sin(a) * (r - i * 0.012)]); } rope(g, pts, 0.012, col, 4); } }
/** a hanging string between a and b sagging by sag (rope, or a light string with bulbs when n > 0) */
function sling(g, a, b, sag, rad = 0.008, col = [0.16, 0.12, 0.1], n = 0) {
  const pts = [];
  for (let i = 0; i <= 8; i++) { const t = i / 8, p = lerp3(a, b, t); p[1] -= sag * Math.sin(t * Math.PI); pts.push(p); }
  g.surf(K_CLOTH, 0.9); g.tube(pts, rad, 4, col, false);
  if (n && fine(2)) { g.surf(K_PLAIN, 0.3, 0, 1.5); for (let i = 1; i < n; i++) { const t = i / n, p = lerp3(a, b, t); p[1] -= sag * Math.sin(t * Math.PI) + 0.03; g.in(M(p[0], p[1], p[2]), () => g.add(new THREE.IcosahedronGeometry(0.03, 0), BULBS[i % 4])); } }
}
/** a heap of bones and skulls over an ellipse rx x rz, h high, on the origin */
function boneHeap(g, rx, rz, h, seed = 0, n = 14) {
  const rnd = rng(seed * 41 + 3);
  pad(g, rx * 2, rz * 2, 0.04, mix(DIRT, BONE_OLD, 0.3), seed, { inset: 0.04 });
  const cnt = fine() ? n : fine(2) ? Math.round(n * 0.55) : Math.round(n * 0.3);
  for (let i = 0; i < cnt; i++) {
    const a = rnd() * TAU, d = Math.sqrt(rnd()) * 0.85, x = Math.cos(a) * rx * d, z = Math.sin(a) * rz * d, y = 0.04 + h * (1 - d) * rnd(), dir = rnd() * TAU, l = 0.2 + rnd() * 0.25;
    bone(g, [x - Math.cos(dir) * l / 2, y, z - Math.sin(dir) * l / 2], [x + Math.cos(dir) * l / 2, y + (rnd() - 0.5) * 0.12, z + Math.sin(dir) * l / 2], 0.02 + 0.01 * rnd(), i + seed);
  }
  const ns = fine() ? 4 : fine(2) ? 2 : 1;
  for (let i = 0; i < ns; i++) { const a = rnd() * TAU, d = rnd() * 0.6; g.in(M(Math.cos(a) * rx * d, 0.03 + h * 0.5 * (1 - d), Math.sin(a) * rz * d, (rnd() - 0.5) * 40, rnd() * 360, (rnd() - 0.5) * 30), () => skull(g, 0.85 + 0.3 * rnd(), true)); }
}
/** a glass jar on the origin (contents col, glowing a little), with a cork */
function jar(g, r, h, col, glow = 0.15) {
  g.surf(K_PLAIN, 0.15, 0.1, glow); g.lathe([[r * 0.9, 0], [r, h * 0.1], [r, h * 0.8], [r * 0.7, h * 0.92], [0, h * 0.92]], nq(8), mix(GLASS, col, 0.6));
  g.surf(K_WOOD, 0.9); g.in(M(0, h * 0.9, 0), () => g.cyl(r * 0.6, r * 0.65, h * 0.14, nq(6), WOOD_L, false, true));
}

// =====================================================================================================
// The mini-game nodes (GAMES report, "Node state"): each animator reads its item's state
// =====================================================================================================
let glassMat = null;
/** see-through glass for the fishbowls and the popcorn case (the sculpt material, clear) */
function glass() {
  if (!glassMat) { glassMat = sculptMaterial().clone(); glassMat.transparent = true; glassMat.opacity = 0.34; glassMat.depthWrite = false; }
  return glassMat;
}
let waterMat = null;
/** murky water you can half see into (the deep fishbowl, so its captives show) */
function waterPart(key, make, parent) {
  if (!waterMat) { waterMat = sculptMaterial().clone(); waterMat.transparent = true; waterMat.opacity = 0.62; waterMat.depthWrite = false; }
  const m = part(key, make, 3, parent); m.material = waterMat; m.castShadow = false; m.renderOrder = 1; return m;
}
function glassPart(key, make, parent) { const m = part(key, make, 3, parent); m.material = glass(); m.castShadow = false; m.renderOrder = 2; return m; }
const ease = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));
/** ticks since a tick stamp (a large number when there is none) */
const since = (c, at) => (at === undefined || at === null || at < 0 ? 1e9 : c.tick - at);

// ---------- the Wheel of Misfortune, 2 x 2: a great painted wheel on a dais, a bony clapper over it ----------
const MW = { hub: 1.74, R: 1.12, n: 12 };
const MW_COLS = [RED, CREAM, PURP, SICK[0], RED, CREAM, rgb(0x2a2a30), YEL];
function mwStand(g) {
  // the dais: planks over a striped skirt, a step at the front
  g.surf(K_WOOD, 0.9);
  g.in(M(0, 0.2, 0), () => g.cbox(1.9, 0.06, 1.7, 0.01, woodTint(WOOD_L, 3)));
  for (const s of [-1, 1]) { panel(g, [-0.95, 0, s * 0.85], [0.95, 0, s * 0.85], [0.95, 0.18, s * 0.85], [-0.95, 0.18, s * 0.85], stripes(12), STRIPES, 5 + s); panel(g, [s * 0.95, 0, -0.85], [s * 0.95, 0, 0.85], [s * 0.95, 0.18, 0.85], [s * 0.95, 0.18, -0.85], stripes(10), STRIPES, 8 + s); }
  g.surf(K_WOOD, 0.9); g.in(M(0, 0.06, 0.98), () => g.cbox(0.8, 0.12, 0.26, 0.01, woodTint(WOOD, 4)));
  // the frame: a central upright, raked struts behind, splayed legs and the axle
  const tc = (s) => woodTint(rgb(0x5a2a22), s);
  g.surf(K_WOOD, 0.85);
  g.beamTo([0, 0.2, -0.18], [0, MW.hub + 0.32, -0.12], 0.16, 0.12, 0.02, tc(1), 3);
  for (const s of [-1, 1]) {
    g.beamTo([s * 0.78, 0.2, -0.3], [s * 0.1, MW.hub + 0.1, -0.16], 0.09, 0.08, 0.015, tc(2 + s), 3);
    g.beamTo([s * 0.28, 0.2, -0.82], [s * 0.04, MW.hub + 0.15, -0.2], 0.08, 0.07, 0.015, tc(4 + s), 3);
  }
  g.beamTo([-0.5, 0.95, -0.25], [0.5, 0.95, -0.25], 0.07, 0.06, 0.01, tc(7), 2);
  g.surf(K_PLAIN, 0.45, 0.85); g.in(M(0, MW.hub, -0.12, 90, 0, 0), () => g.cyl(0.07, 0.07, 0.26, nq(10), mix(IRON, RUST, 0.3), true, true));
  // the barker's lectern and a stool of skulls
  g.surf(K_WOOD, 0.85); g.in(M(0.72, 0.62, 0.55), () => g.cbox(0.26, 0.82, 0.22, 0.012, woodTint(PURP, 9)));
  g.in(M(0.72, 1.06, 0.58, -20, 0, 0), () => g.cbox(0.34, 0.04, 0.26, 0.008, woodTint(WOOD_D, 9)));
  if (fine(2)) { g.in(M(0.72, 0.62, 0.67), () => sign(g, 0.2, 0.5, 13, { col: YEL, edge: RED })); g.in(M(-0.7, 0.23, 0.6), () => skullPile(g, 0.9, fine() ? 4 : 2, 3)); }
  // a board under the wheel, and bulbs along the dais lip
  g.in(M(0, 0.48, 0.12, -4, 0, 0), () => sign(g, 1.1, 0.22, 17, { col: mix(CREAM, YEL, 0.4), edge: PURP }));
  bulbs(g, [-0.9, 0.25, 0.88], [0.9, 0.25, 0.88], fine() ? 13 : 7);
  if (fine()) g.in(M(0.72, 1.12, 0.5, 0, -20, 0), () => imp(g, 0.34, 21));
  flies(g, -0.6, 0.5, 0.6, 12, 0.3, 22);
  bilePuddle(g, 0.4, 0.95, 0.25, 23);
}
function mwWheel(g) {
  const R = MW.R, n = MW.n, r0 = 0.2;
  // the painted face: one wedge per prize, crisp seams
  g.surf(K_WOOD, 0.75);
  for (let i = 0; i < n; i++) {
    const c = MW_COLS[i % MW_COLS.length];
    g.sheet(Math.max(2, nq(4)), 2, (u, v) => { const a = ((i + u) / n) * TAU, r = lerp(r0, R * 0.9, v); return [Math.cos(a) * r, Math.sin(a) * r, 0.035]; }, (x, y) => rotten(c, x, y + 2, 0, i, 0.5), false, true);
  }
  // the back boards and the rim
  g.in(M(0, 0, -0.035), () => g.sheet(nq(24), 2, (u, v) => { const a = u * TAU, r = v * R * 0.96; return [Math.cos(a) * r, Math.sin(a) * r, 0]; }, woodTint(WOOD_D, 3), true));
  g.in(M(0, 0, 0, 90, 0, 0), () => { g.lathe([[R * 0.9, -0.04], [R, -0.05], [R, 0.05], [R * 0.9, 0.045]], nq(36), (x, y, z) => mul(GILT, 0.7 + 0.35 * noise3(x * 5, y * 5, z * 5))); });
  g.surf(K_PLAIN, 0.35, 0.85);
  g.in(M(0, 0, 0.04), () => g.add(new THREE.TorusGeometry(R * 0.9, 0.02, 4, nq(36)), GOLD));
  // pegs at every seam, a bulb between them, and the gilt hub
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    g.surf(K_PLAIN, 0.4, 0.85); g.in(M(Math.cos(a) * R * 0.95, Math.sin(a) * R * 0.95, 0.05, 90, 0, 0), () => g.cyl(0.018, 0.018, 0.1, Math.max(4, nq(5)), BRASS, false, true));
    if (fine(2)) { const b = a + Math.PI / n; g.surf(K_PLAIN, 0.3, 0, 1.4); ball(g, Math.cos(b) * R * 0.95, Math.sin(b) * R * 0.95, 0.06, 0.028, BULBS[i % 4], 5); }
    // the prize painted on each wedge: a skull, a coin or a bone
    if (fine()) {
      const b = a + Math.PI / n, x = Math.cos(b) * R * 0.66, y = Math.sin(b) * R * 0.66;
      if (i % 3 === 0) g.in(M(x, y - 0.1, 0.03, 0, 0, b / DEG - 90), () => skull(g, 0.75, true));
      else if (i % 3 === 1) { g.surf(K_PLAIN, 0.35, 0.9); g.in(M(x, y, 0.04, 90, 0, 0), () => g.cyl(0.08, 0.08, 0.02, nq(10), GOLD, true, true)); }
      else { g.surf(K_PLAIN, 0.7); g.in(M(x, y, 0.045, 0, 0, b / DEG), () => { g.cbox(0.24, 0.035, 0.02, 0.008, BONE); for (const e of [-1, 1]) for (const f of [-1, 1]) ball(g, e * 0.12, f * 0.025, 0, 0.026, BONE, 5); }); }
    }
  }
  g.surf(K_PLAIN, 0.35, 0.9);
  g.in(M(0, 0, 0.04, 90, 0, 0), () => g.lathe([[r0, 0], [r0 * 0.9, 0.04], [r0 * 0.55, 0.08], [0.06, 0.12], [0, 0.13]], nq(14), GILT));
  if (fine(2)) g.in(M(0, -0.02, 0.2), () => daemonHead(g, 0.3, 1, { pair: true }));
}
/** the clapper: a bony hand on a gilt bracket, pointing down at the rim (pivot at its top) */
function mwPointer(g) {
  g.surf(K_PLAIN, 0.4, 0.85); g.in(M(0, 0.06, -0.1), () => g.cbox(0.12, 0.16, 0.22, 0.02, GILT));
  g.surf(K_PLAIN, 0.7);
  bone(g, [0, 0, 0.02], [0, -0.26, 0.04], 0.03, 7);
  for (let k = 0; k < (fine(2) ? 3 : 1); k++) bone(g, [(k - 1) * 0.03, -0.26, 0.04], [(k - 1) * 0.04, -0.4 - (k === 1 ? 0.04 : 0), 0.05], 0.012, 8 + k);
}
function misfortuneWheel(def, w, h) {
  const [root, g] = rootFor(w, h);
  part('mwStand', mwStand, 3, g);
  const wheel = part('mwWheel', mwWheel, 3, g); wheel.position.set(0, MW.hub, 0.12);
  const ptr = part('mwPointer', mwPointer, 3, g); ptr.position.set(0, MW.hub + MW.R + 0.18, 0.2);
  return finish(root, {
    tall: MW.hub + MW.R + 0.3,
    anim: (c) => {
      const S = c.S, a = S.angle ?? 0, seg = TAU / MW.n;
      wheel.rotation.z = -a;
      const on = S.spin && c.tick < S.spin.until, ph = (((a % seg) + seg) % seg) / seg;
      ptr.rotation.z = on ? -0.4 * Math.max(0, 1 - ph * 3) : 0;
    },
  });
}

// ---------- the toad-weight, 3 x 2: a bloated toad on a brass balance, the wager's weights on the other pan ----------
function tsPen(g) {
  pad(g, 2.9, 1.9, 0.04, mix(DIRT, ROT_D, 0.35), 31, { inset: 0.04 });
  // the hurdle fence, open at the front
  const pts = [[-1.4, 0.9], [-1.4, -0.9], [1.4, -0.9], [1.4, 0.9]];
  for (const [x, z] of [...pts, [-0.7, -0.9], [0, -0.9], [0.7, -0.9], [-1.4, 0], [1.4, 0], [-0.9, 0.9], [0.9, 0.9]]) post(g, x, z, 0.62, 0.035, WOOD, 31);
  g.surf(K_WOOD, 0.9);
  for (const y of [0.3, 0.52]) { g.beamTo([-1.4, y, -0.9], [1.4, y, -0.9], 0.045, 0.03, 0.006, woodTint(WOOD_L, y)); for (const s of [-1, 1]) { g.beamTo([s * 1.4, y, -0.9], [s * 1.4, y, 0.9], 0.045, 0.03, 0.006, woodTint(WOOD_L, y + s)); g.beamTo([s * 1.4, y, 0.9], [s * 0.9, y, 0.9], 0.045, 0.03, 0.006, woodTint(WOOD_L, y - s)); } }
  // the balance's pillar, its foot and the sign
  g.surf(K_WOOD, 0.85); g.in(M(0, 0.1, -0.2), () => g.cbox(0.5, 0.2, 0.5, 0.02, woodTint(WOOD_D, 3)));
  g.surf(K_PLAIN, 0.35, 0.9); g.in(M(0, 0.2, -0.2), () => g.lathe([[0.08, 0], [0.06, 0.1], [0.045, 1.2], [0.07, 1.25], [0.05, 1.32]], nq(10), BRASS));
  g.in(M(0.95, 0, -0.55), () => { post(g, 0, 0, 1.1, 0.03, WOOD, 3); g.in(M(0, 1.0, 0.04, -5, 0, 0), () => sign(g, 0.6, 0.32, 37, { col: TOADC, edge: YEL, rows: 2 })); });
  // a bucket of flies and a ledger on a crate
  if (fine(2)) { g.in(M(-1.0, 0, -0.5), () => crate(g, 0.3, 5, WOOD_L)); g.in(M(-1.0, 0.32, -0.5), () => { g.surf(K_PLAIN, 0.8); g.cbox(0.22, 0.04, 0.16, 0.005, rgb(0x6a2a22)); }); g.in(M(0.6, 0, 0.5), () => tub(g, 0.14, 0.2, WOOD, 3)); }
  flies(g, -0.7, 1.0, -0.2, 16, 0.35, 31);
  bilePuddle(g, -0.4, 0.3, 0.35, 32);
  g.in(M(0.95, 1.3, -0.5), () => daemonHead(g, 0.28, 33));
}
const TS = { y: 1.5, arm: 0.68 };
function tsBeam(g) {
  g.surf(K_PLAIN, 0.35, 0.9);
  g.in(M(0, 0, 0), () => g.beam(TS.arm * 2 + 0.1, 0.06, 0.05, 0.012, BRASS, 2, (x) => [-0.05 * (x / TS.arm) ** 2, 0]));
  g.in(M(0, 0.08, 0), () => g.lathe([[0.05, 0], [0.02, 0.12], [0, 0.16]], nq(8), GOLD));
  for (const s of [-1, 1]) knob(g, s * (TS.arm + 0.06), -0.04, 0, 0.04, GOLD);
}
function tsPan(g, which) {
  // three chains to a shallow pan; the weights stand on the right one
  for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU; if (fine(2)) chain(g, [[0, 0, 0], [Math.cos(a) * 0.3, -0.72, Math.sin(a) * 0.3]], 0.03, BRASS, 0.9); else { g.surf(K_PLAIN, 0.4, 0.9); g.tube([[0, 0, 0], [Math.cos(a) * 0.3, -0.72, Math.sin(a) * 0.3]], 0.008, 3, BRASS, false); } }
  g.surf(K_PLAIN, 0.35, 0.9); g.in(M(0, -0.8, 0), () => g.lathe([[0, 0], [0.28, 0.02], [0.36, 0.08], [0.37, 0.09]], nq(16), BRASS));
  if (which === 'w') {
    g.surf(K_PLAIN, 0.5, 0.8);
    for (const [x, z, r, hh] of [[0, 0, 0.14, 0.16], [0.12, 0.12, 0.1, 0.12], [-0.12, 0.1, 0.09, 0.1], [0, 0, 0.1, 0.12]]) g.in(M(x, -0.78 + (r === 0.1 && x === 0 ? 0.16 : 0), z), () => { g.cyl(r, r * 0.9, hh, nq(10), IRON, false, true); g.in(M(0, hh, 0), () => g.cyl(0.02, 0.02, 0.05, 5, IRON, false, true)); });
    if (fine()) g.in(M(0, -0.48, 0.12, -10, 0, 0), () => scrawl(g, 0.16, 0.05, 41, [YEL]));
  }
}
function tsToad(g) { toad(g, 0.62, 5, TOADC, 1.35); }
function toadScale(def, w, h) {
  const [root, g] = rootFor(w, h);
  part('tsPen', tsPen, 3, g);
  const beam = new THREE.Group(); beam.position.set(0, TS.y, -0.2); g.add(beam);
  part('tsBeam', tsBeam, 3, beam);
  const pans = ['t', 'w'].map((k, i) => { const p = new THREE.Group(); p.position.set((i ? 1 : -1) * TS.arm, -0.03, 0); beam.add(p); part(`tsPan${k}`, (q) => tsPan(q, k), 3, p); return p; });
  const tz = part('tsToad', tsToad, 3, pans[0]); tz.position.y = -0.79;
  const pose = (t) => { const k = 0.07 * Math.sin(t * 0.8) - 0.06; beam.rotation.z = k; for (const p of pans) p.rotation.z = -k; const br = 1 + 0.07 * Math.sin(t * 2.3); tz.scale.set(br, 1 + 0.1 * Math.sin(t * 2.3), br); };
  pose(0);
  return finish(root, { pose });
}

// ---------- the Gallery of the Damned, 4 x 2: a long booth, pop-up daemon boards, a row of tin rats on a rail ----------
const GB = { hx: 1.92, fz: 0.78, bz: -0.86, h: 0.66, top: 2.05 };
function gbBooth(g) {
  const { hx, fz, bz, h, top } = GB;
  booth(g, hx, fz, bz, { h, top, cols: [PURP, CREAM], wall: [rgb(0x2a1a2e), rgb(0x3a2440), rgb(0x24162a)], counter: rgb(0x5a2a22), seed: 51, sign: false, awn: false, sides: true });
  // the painted back: a frieze of flames along the foot and a bat over the boards
  if (fine(2)) for (let i = 0; i < 7; i++) g.in(M(-hx + 0.3 + i * 0.55, 0.3, bz + 0.03), () => fire(g, 0.35, [[0.9, 0.5, 0.1], [0.7, 0.2, 0.05], [0.4, 0.1, 0.04]], i, 0.2));
  if (fine()) g.in(M(0, 1.72, bz + 0.03), () => batMotif(g, 1.3, mul(BONE, 0.9), { metal: 0 }));
  // the rail for the tin rats and the hinges of the boards
  g.surf(K_PLAIN, 0.45, 0.85);
  g.in(M(0, 1.42, bz + 0.18), () => g.cbox(hx * 2 - 0.1, 0.04, 0.05, 0.01, IRON));
  g.in(M(0, 0.76, bz + 0.3), () => g.cbox(hx * 2 - 0.2, 0.04, 0.05, 0.01, IRON));
  // striped pillars, a deep canopy with its valance, the great sign with bulbs
  for (const s of [-1, 1]) bandPole(g, s * (hx + 0.06), fz + 0.06, top + 0.5, 0.07, [PURP, CREAM], 0.24);
  panel(g, [-hx - 0.1, top + 0.3, bz], [hx + 0.1, top + 0.3, bz], [hx + 0.1, top + 0.02, fz + 0.4], [-hx - 0.1, top + 0.02, fz + 0.4], stripes(16), [PURP, CREAM], 53);
  if (fine(2)) valanceLine(g, [-hx - 0.1, top + 0.02, fz + 0.4], [hx + 0.1, top + 0.02, fz + 0.4], 16, 0.1, [CREAM, PURP], 54);
  g.in(M(0, top + 0.62, fz + 0.36, -6, 0, 0), () => sign(g, 3.0, 0.46, 55, { col: rgb(0x1e1418), edge: GILT, ink: [YEL, mul(RED, 1.2)], rows: 2 }));
  g.in(M(0, top + 1.05, fz + 0.3), () => daemonHead(g, 0.55, 2, { pair: true }));
  if (fine()) for (const e of [-1, 1]) g.in(M(e * 1.75, top + 0.52, fz + 0.1, 0, -e * 40, 0), () => imp(g, 0.36, 4 + e));
  drips(g, [-hx, top + 0.02, fz + 0.4], [hx, top + 0.02, fz + 0.4], 18, 0.2, 57);
  flies(g, 0, h + 0.4, fz, 18, 0.6, 58);
  bulbs(g, [-1.45, top + 0.9, fz + 0.38], [1.45, top + 0.9, fz + 0.38], fine() ? 19 : 9);
  bulbs(g, [-1.45, top + 0.34, fz + 0.42], [1.45, top + 0.34, fz + 0.42], fine() ? 19 : 9);
  // the chained cork rifles on the counter, a prize shelf of jars and a skull
  if (fine(2)) for (let i = 0; i < 4; i++) { const x = -1.3 + i * 0.86; g.surf(K_WOOD, 0.85); g.in(M(x, h + 0.08, fz - 0.05, 0, 12 - i * 8, 4), () => { g.beam(0.62, 0.04, 0.035, 0.006, woodTint(WOOD, i)); g.surf(K_PLAIN, 0.45, 0.85); g.in(M(0.3, 0.01, 0, 0, 0, 90), () => g.cyl(0.016, 0.016, 0.3, 5, IRON, false, true)); }); }
  if (fine()) for (let i = 0; i < 5; i++) g.in(M(-1.5 + i * 0.75, 1.62, bz + 0.12), () => jar(g, 0.06, 0.18, [ROT, PINK, YEL, TEAL, BLOOD][i]));
}
/** a pop-up board: a horned daemon cut from planks with a bullseye on its belly (its foot at the origin) */
function gbTarget(g) {
  const pts = [[-0.17, 0], [0.17, 0], [0.2, 0.32], [0.14, 0.42], [0.2, 0.52], [0.16, 0.64], [0.24, 0.8], [0.1, 0.7], [0, 0.74], [-0.1, 0.7], [-0.24, 0.8], [-0.16, 0.64], [-0.2, 0.52], [-0.14, 0.42], [-0.2, 0.32]];
  g.surf(K_WOOD, 0.8); prism(g, pts, 0.03, (x, y) => rotten(rgb(0x6a8a2a), x, y, 0, 3, 0.4), [0, 0.35]);
  g.surf(K_PLAIN, 0.7);
  for (const [r, c] of [[0.11, CREAM], [0.075, RED], [0.04, CREAM], [0.016, RED]]) g.in(M(0, 0.3, 0.017 + (0.11 - r) * 0.02, 90, 0, 0), () => g.cyl(r, r, 0.004, nq(12), c, false, true));
  if (fine(2)) { g.surf(K_PLAIN, 0.3, 0, 0.8); for (const e of [-1, 1]) ball(g, e * 0.05, 0.6, 0.02, 0.018, GHOST, 4); }
}
/** the tin rats and ducks that run along the rail */
function gbRats(g) {
  for (let i = 0; i < 9; i++) {
    const x = -1.7 + i * 0.42, duck = i % 3 === 1;
    g.surf(K_PLAIN, 0.45, 0.7);
    g.in(M(x, 0, 0), () => prism(g, duck ? [[-0.1, 0], [0.1, 0], [0.12, 0.08], [0.05, 0.1], [0.06, 0.18], [0.0, 0.2], [-0.05, 0.16], [-0.1, 0.08]] : [[-0.13, 0], [0.1, 0], [0.14, 0.05], [0.08, 0.1], [-0.08, 0.09], [-0.13, 0.04], [-0.22, 0.06]], 0.015, duck ? YEL : mul(STEEL, 0.8), [0, 0.06]));
  }
}
function galleryBooth(def, w, h) {
  const [root, g] = rootFor(w, h);
  part('gbBooth', gbBooth, 3, g);
  const boards = [0, 1, 2, 3].map((k) => { const b = part('gbTarget', gbTarget, 3, g); b.position.set(-1.35 + k * 0.9, 0.78, GB.bz + 0.3); b.rotation.x = -Math.PI / 2; b.userData.a = -Math.PI / 2; return b; });
  const rats = part('gbRats', gbRats, 3, g); rats.position.set(0, 1.44, GB.bz + 0.2);
  const pose = (t) => { rats.position.x = (((t * 0.35) % 0.42) + 0.42) % 0.42 - 0.21; };
  return finish(root, {
    pose,
    anim: (c) => {
      const T = c.S.targets || [];
      boards.forEach((b, k) => { const goal = T[k] && T[k].up ? 0 : -Math.PI / 2; b.userData.a += (goal - b.userData.a) * Math.min(1, c.dt * 7); b.rotation.x = b.userData.a; });
    },
  });
}
/** a running belt `L` long: frame, rollers, the dark belt; a bile tub where it ends */
function gcFrame(g, L) {
  g.surf(K_WOOD, 0.88);
  for (const s of [-1, 1]) g.in(M(0, 0.42, s * 0.36), () => g.cbox(L - 0.1, 0.1, 0.06, 0.01, woodTint(rgb(0x4a3a2c), s)));
  const nl = Math.max(2, Math.round(L / 1.2));
  for (let i = 0; i <= nl; i++) { const x = -L / 2 + 0.1 + (i * (L - 0.2)) / nl; for (const s of [-1, 1]) post(g, x, s * 0.36, 0.42, 0.035, WOOD_D, i); g.beamTo([x, 0.12, -0.36], [x, 0.12, 0.36], 0.04, 0.04, 0.006, woodTint(WOOD_D, i)); }
  g.surf(K_PLAIN, 0.6, 0.3); g.in(M(0, 0.44, 0), () => g.cbox(L - 0.25, 0.04, 0.62, 0.01, rgb(0x2a2420)));
  if (fine(2)) { g.surf(K_PLAIN, 0.45, 0.85); const nr = Math.round(L / 0.5); for (let i = 0; i <= nr; i++) g.in(M(-L / 2 + 0.15 + i * ((L - 0.3) / nr), 0.4, -0.32, 90, 0, 0), () => g.cyl(0.04, 0.04, 0.64, 6, mix(IRON, RUST, 0.4), true, true)); }
  // the bile tub at the far end, and a hopper with a skull at the start
  g.in(M(L / 2 - 0.35, 0, 0), () => { tub(g, 0.42, 0.5, WOOD, 7); waterDisc(g, 0.38, 0.44, SLIME, 3, 0.35); });
  g.in(M(-L / 2 + 0.2, 0.46, 0), () => { g.surf(K_WOOD, 0.85); g.cbox(0.36, 0.5, 0.7, 0.01, woodTint(PURP, 3)); if (fine(2)) g.in(M(0.19, 0.08, 0, 0, 90, 0), () => skull(g, 0.9, true)); });
  flies(g, L / 2 - 0.35, 0.8, 0, 14, 0.35, 41);
  if (fine(2)) g.in(M(-L / 2 + 0.2, 0.98, 0), () => daemonHead(g, 0.3, 42, { pair: true }));
}
function gcCleats(g, L) { g.surf(K_PLAIN, 0.5, 0.6); const n = Math.round(L / 0.4); for (let i = 0; i < n; i++) g.in(M(-L / 2 + 0.4 + i * 0.4, 0.47, 0), () => g.cbox(0.04, 0.025, 0.6, 0.005, mix(IRON, RUST, 0.5))); }
/** a soldier bound and dragged: a little figure lying on its back */
function captive(g) { g.in(M(0, 0.1, 0, -88, 0, 0), () => mannikin(g, 0.62, rgb(0x6a6a72), { skin: FLESH })); rope(g, [[-0.2, 0.15, 0.05], [0, 0.2, 0.2], [0.2, 0.15, 0.3]], 0.012, rgb(0xb89c68), 4); }
function galleryConveyor(def, w, h) {
  const L = Math.max(w, h);
  const [root, g] = rootFor(w, h);
  part(`gcFrame:${L}`, (q) => gcFrame(q, L), 3, g);
  const cleats = part(`gcCleats:${L}`, (q) => gcCleats(q, L), 2, g);
  const caps = [0, 1, 2, 3, 4, 5].map(() => { const m = part('captive', captive, 3, g); m.visible = false; return m; });
  return finish(root, {
    anim: (c) => {
      const cv = c.S.conveyor || { n: 0, phase: 0 }, run = (c.tick * 0.025) % 1;
      cleats.position.x = (run * 0.4) % 0.4 - 0.2;
      caps.forEach((m, k) => { m.visible = k < Math.min(6, cv.n); m.position.set(-L / 2 + 0.7 + ((k / 6 + run * 0.05) % 1) * (L - 1.6), 0.46, 0); m.rotation.y = Math.PI / 2; m.rotation.z = Math.sin(c.t * 3 + k) * 0.08; });
    },
  });
}

// ---------- Dunk the Witch-Finder, 2 x 2: a hooped tank, a seat on a trap over it, a bullseye on an arm ----------
const DK = { seat: 1.28, water: 0.82 };
function dkTank(g) {
  g.in(M(-0.1, 0, 0), () => {
    tub(g, 0.72, 0.95, rgb(0x5a3e2a), 61);
    waterDisc(g, 0.66, DK.water, mix(MURK, TEAL, 0.25), 2, 0.08);
    // the porthole at the front
    if (fine(2)) { g.surf(K_PLAIN, 0.45, 0.85); g.in(M(0, 0.48, 0.72), () => g.add(new THREE.TorusGeometry(0.2, 0.035, 5, nq(14)), BRASS)); g.surf(K_PLAIN, 0.1, 0.2, 0.1); g.in(M(0, 0.48, 0.71), () => g.poly(Array.from({ length: 12 }, (_, i) => [Math.cos((i / 12) * TAU) * 0.19, Math.sin((i / 12) * TAU) * 0.19, 0]), 0, 0, 1, mix(MURK, TEAL, 0.4))); }
    // the cage over it
    const tc = woodTint(rgb(0x3a3a3e), 3);
    for (const [x, z] of [[-0.62, -0.62], [0.62, -0.62], [-0.62, 0.62], [0.62, 0.62]]) { g.surf(K_PLAIN, 0.5, 0.8); g.in(M(x, 1.05, z), () => g.cbox(0.05, 2.1, 0.05, 0.008, tc)); }
    for (const y of [2.08, 1.0]) for (const s of [-1, 1]) { g.surf(K_PLAIN, 0.5, 0.8); g.in(M(0, y, s * 0.62), () => g.cbox(1.28, 0.04, 0.04, 0.006, tc)); g.in(M(s * 0.62, y, 0), () => g.cbox(0.04, 0.04, 1.28, 0.006, tc)); }
    if (fine(2)) for (let i = 0; i < 6; i++) { g.surf(K_PLAIN, 0.5, 0.8); g.in(M(-0.62, 1.55, -0.5 + i * 0.2), () => g.cbox(0.02, 1.05, 0.02, 0.004, tc)); }
    // the seat's hinge bar and the trap's arm out to the target
    g.surf(K_PLAIN, 0.45, 0.85); g.in(M(0, DK.seat, -0.45, 0, 0, 90), () => g.cyl(0.03, 0.03, 1.24, 6, IRON));
    g.surf(K_WOOD, 0.85); g.beamTo([0.62, 1.2, 0.3], [1.0, 1.2, 0.3], 0.06, 0.06, 0.01, woodTint(RED, 4));
    g.in(M(0, 2.3, 0.64, -6, 0, 0), () => sign(g, 1.3, 0.3, 63, { col: CREAM, edge: NAVY, rows: 2 }));
    bulbs(g, [-0.6, 2.48, 0.66], [0.6, 2.48, 0.66], fine() ? 9 : 5);
  });
  // a ladder at the back, and the balls in a bucket for throwing
  if (fine(2)) { g.surf(K_WOOD, 0.85); for (const s of [-1, 1]) g.beamTo([s * 0.18 - 0.1, 0, -0.92], [s * 0.18 - 0.1, 1.3, -0.66], 0.035, 0.035, 0.006, woodTint(WOOD, s)); for (let i = 1; i < 6; i++) { const t = i / 6; g.in(M(-0.1, t * 1.3, -0.92 + t * 0.26), () => g.cbox(0.38, 0.025, 0.03, 0.004, woodTint(WOOD, i))); } }
  g.in(M(0.78, 0, 0.78), () => { tub(g, 0.13, 0.22, WOOD_L, 6); if (fine(2)) { g.surf(K_PLAIN, 0.6); for (let i = 0; i < 3; i++) ball(g, (i - 1) * 0.06, 0.24, 0.02, 0.045, CREAM, 6); } });
  g.in(M(-0.1, 2.62, 0.62), () => daemonHead(g, 0.3, 64, { hood: true }));
  drips(g, [-0.75, 0.95, 0.62], [0.55, 0.95, 0.62], 8, 0.3, 65);
  flies(g, -0.1, 1.2, 0, 12, 0.4, 66);
}
function dkSeat(g) { g.surf(K_WOOD, 0.85); g.in(M(0, 0, 0.3), () => g.cbox(0.62, 0.05, 0.6, 0.01, woodTint(WOOD_L, 2))); }
function dkFinder(g) { g.in(M(0, -0.32, 0), () => mannikin(g, 0.8, rgb(0x1e1c22), { hat: rgb(0x16141a), tall: 0.22, ruff: CREAM, up: 0.4 })); }
function dkTarget(g) {
  g.surf(K_PLAIN, 0.6); for (const [r, c] of [[0.26, RED], [0.19, CREAM], [0.12, RED], [0.05, CREAM]]) g.in(M(0, 0, (0.26 - r) * 0.04, 90, 0, 0), () => g.cyl(r, r, 0.012, nq(14), c, false, true));
  g.surf(K_PLAIN, 0.45, 0.85); g.in(M(0, 0, -0.03), () => g.cbox(0.06, 0.06, 0.05, 0.01, IRON));
}
function dunkTank(def, w, h) {
  const [root, g] = rootFor(w, h);
  part('dkTank', dkTank, 3, g);
  const hinge = new THREE.Group(); hinge.position.set(-0.1, DK.seat, -0.45); g.add(hinge);
  part('dkSeat', dkSeat, 3, hinge);
  const man = part('dkFinder', dkFinder, 3, g);
  const tgt = part('dkTarget', dkTarget, 3, g); tgt.position.set(1.0, 1.2, 0.34);
  let hits = -1, hitAt = -99;
  return finish(root, {
    tall: 2.6,
    anim: (c) => {
      const S = c.S, d = since(c, S.dunkedAt), nh = (S.hits || [0, 0]).reduce((a, b) => a + b, 0);
      if (nh !== hits) { if (hits >= 0 && nh > hits) hitAt = c.tick; hits = nh; }
      // the trap: the seat swings down, he drops in, splashes and bobs, and climbs back
      const drop = d < 6 ? ease(d / 6) : d < 90 ? 1 : d < 120 ? 1 - ease((d - 90) / 30) : 0;
      hinge.rotation.x = drop * 1.45;
      const fall = d < 10 ? ease(d / 10) : d < 110 ? 1 : d < 125 ? 1 - (d - 110) / 15 : 0;
      man.position.set(-0.1, DK.seat + 0.05 - fall * 0.95 + (d < 110 && d > 12 ? Math.sin(c.t * 4) * 0.03 : 0), -0.1 + fall * 0.08);
      man.rotation.z = d < 110 && d > 10 ? Math.sin(c.t * 2.2) * 0.25 : 0;
      const k = since(c, hitAt); tgt.rotation.x = k < 12 ? -Math.sin((k / 12) * Math.PI) * 0.8 : 0;
    },
  });
}

// ---------- food: the mystery-meat stall and the plain food stall, 2 x 1 ----------
function meatJoint(g, x, y, z, s, seed) {
  g.surf(K_PLAIN, 0.6, 0.05);
  g.in(M(x, y, z, 0, seed * 40, 8 * Math.sin(seed)), () => {
    g.add(new THREE.SphereGeometry(0.1 * s, nq(8), nq(6)).scale(0.8, 1.35, 0.8), (px, py, pz) => mix(rgb(0x9a3a32), rgb(0xd88a7a), 0.4 * noise3(px * 30 + seed, py * 30, pz * 30)));
    bone(g, [0, 0.1 * s, 0], [0, 0.22 * s, 0], 0.016 * s, seed);
  });
  g.surf(K_PLAIN, 0.45, 0.85); g.tube([[x, y + 0.24 * s, z], [x, y + 0.3 * s, z + 0.02], [x, y + 0.34 * s, z]], 0.006, 3, IRON, false);
}
function mysteryMeat(g) {
  booth(g, 0.74, 0.3, -0.3, { cols: [RED, CREAM], wall: [rgb(0x5a2a22), rgb(0x4a221c), rgb(0x6a3426)], seed: 71, signCol: rgb(0xd8c8a0), edge: RED });
  g.surf(K_PLAIN, 0.45, 0.85); g.in(M(0, 1.05, 0.05), () => g.cbox(1.4, 0.02, 0.02, 0.004, IRON));
  for (let i = 0; i < (fine() ? 5 : fine(2) ? 3 : 0); i++) meatJoint(g, -0.56 + i * 0.28, 0.72, 0.05, 1 + 0.25 * hash1(i, 3), i + 3);
  // the block and its cleaver, a grill of skewers, a crock of something
  g.surf(K_WOOD, 0.85); g.in(M(-0.4, 0.6, 0.12), () => g.cyl(0.13, 0.14, 0.12, nq(10), woodTint(WOOD_L, 4), false, true));
  if (fine(2)) { g.surf(K_PLAIN, 0.4, 0.85); g.in(M(-0.4, 0.78, 0.12, 0, 30, 80), () => g.cbox(0.16, 0.01, 0.1, 0.003, STEEL)); }
  g.surf(K_PLAIN, 0.5, 0.8); g.in(M(0.32, 0.6, 0.1), () => g.cbox(0.5, 0.06, 0.26, 0.01, SOOT));
  if (fine(2)) for (let i = 0; i < 5; i++) { g.surf(K_PLAIN, 0.6); g.in(M(0.14 + i * 0.09, 0.66, 0.1, 0, 0, 90), () => { g.cyl(0.004, 0.004, 0.3, 3, BONE_OLD); for (let k = 0; k < 3; k++) ball(g, 0, -0.08 + k * 0.08, 0, 0.022, [rgb(0x7a2a22), rgb(0xb8a050), rgb(0x5a3a2a)][(i + k) % 3], 5); }); }
  g.in(M(0.2, 1.65, 0.65), () => { g.surf(K_PLAIN, 0.6); if (fine(2)) prism(g, [[-0.05, -0.15], [0.05, -0.15], [0.05, -0.05], [-0.05, -0.05]], 0.02, RED, [0, -0.1]); });
}
function foodStall(g) {
  booth(g, 0.74, 0.3, -0.3, { cols: [rgb(0xd8862a), CREAM], wall: [rgb(0x6a4a2a), rgb(0x5a3a22), rgb(0x7a5432)], seed: 75 });
  for (let i = 0; i < (fine(2) ? 4 : 2); i++) { g.surf(K_PLAIN, 0.7); g.in(M(-0.55 + i * 0.3, 0.57, 0.12), () => { g.cyl(0.11, 0.12, 0.04, nq(10), rgb(0xa86a2a), false, true); if (fine()) g.in(M(0, 0.04, 0), () => g.cyl(0.08, 0.1, 0.02, nq(10), rgb(0xd8a050), false, true)); }); }
  if (fine(2)) for (let i = 0; i < 3; i++) g.in(M(-0.5 + i * 0.25, 0.92, -0.2), () => jar(g, 0.06, 0.18, [ROT, PINK, YEL][i]));
  g.surf(K_PLAIN, 0.45, 0.85); g.in(M(0.5, 0.57, 0.05), () => g.lathe([[0, 0], [0.12, 0.02], [0.14, 0.12], [0.1, 0.2], [0.04, 0.22], [0.04, 0.26], [0, 0.27]], nq(10), mix(IRON, RUST, 0.4)));
}

// ---------- the lasso vat, 2 x 2: a bubbling cauldron of bile over a fire, rum kegs bobbing, a gantry with a lasso ----------
function lvVat(g) {
  // the fire ring of bricks, glowing coals, the cauldron on its trivet
  g.surf(K_STONE, 0.95);
  const nb = fine(2) ? 14 : 8;
  for (let i = 0; i < nb; i++) { const a = (i / nb) * TAU; g.in(M(Math.cos(a) * 0.78, 0.11, Math.sin(a) * 0.78, 0, -a / DEG, 0), () => g.cbox(0.2, 0.22, 0.34, 0.02, stoneTint(mul(rgb(0x8a4a32), 0.8 + 0.3 * hash1(i, 3)), i))); }
  g.in(M(0, 0.02, 0), () => pool(g, 0.62, FIRE_HOT, 3, 0.9));
  g.surf(K_PLAIN, 0.55, 0.8);
  g.lathe([[0.3, 0.18], [0.58, 0.28], [0.74, 0.55], [0.76, 0.85], [0.72, 1.0], [0.8, 1.04], [0.8, 1.08], [0.68, 1.08], [0.66, 1.0], [0.6, 0.6]], nq(22), (x, y, z) => mix(IRON, RUST, 0.25 + 0.5 * noise3(x * 4, y * 4, z * 4)));
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.3; g.tube([[Math.cos(a) * 0.4, 0.3, Math.sin(a) * 0.4], [Math.cos(a) * 0.62, 0.0, Math.sin(a) * 0.62]], 0.03, 5, IRON, true); }
  if (fine(2)) for (let i = 0; i < 2; i++) { g.surf(K_PLAIN, 0.45, 0.85); g.in(M((i ? 1 : -1) * 0.8, 0.92, 0), () => g.add(new THREE.TorusGeometry(0.08, 0.016, 4, 8).rotateY(Math.PI / 2), IRON)); }
  // the gantry and its windlass
  for (const s of [-1, 1]) g.beamTo([s * 0.92, 0, -0.55], [s * 0.85, 2.05, -0.5], 0.08, 0.08, 0.012, woodTint(WOOD_D, s), 3);
  g.beamTo([-0.95, 2.05, -0.5], [0.95, 2.05, -0.5], 0.09, 0.08, 0.012, woodTint(WOOD, 3), 2);
  g.beamTo([0, 2.05, -0.5], [0, 2.05, 0.15], 0.07, 0.07, 0.01, woodTint(WOOD, 4), 1);
  if (fine(2)) { g.in(M(0.84, 1.05, -0.38, 0, 90, 0), () => cartWheel(g, 0.18, 6, WOOD_D, WOOD, 3)); g.in(M(-0.95, 0, 0.55), () => coil(g, 0.16, 3)); for (let k = 0; k < 2; k++) { g.surf(K_PLAIN, 0.4); g.in(M(-0.88, 1.3 + k * 0.25, -0.42), () => g.add(new THREE.TorusGeometry(0.14, 0.014, 4, nq(10)), rgb(0xb89c68))); } }
  post(g, 0.72, 0.86, 1.1, 0.03, WOOD, 7);
  g.in(M(0.72, 1.18, 0.89, -6, 0, 0), () => sign(g, 0.5, 0.26, 81, { col: mix(SLIME, CREAM, 0.4), edge: RED }));
  flies(g, 0, 1.4, 0, 18, 0.5, 82);
  bilePuddle(g, -0.6, 0.75, 0.3, 83);
  g.in(M(0, 2.25, -0.5), () => daemonHead(g, 0.34, 84, { pair: true }));
}
function lvBrew(g) {
  waterDisc(g, 0.68, 0, mix(SLIME, PUS, 0.3), 5, 0.55);
  g.surf(K_PLAIN, 0.3, 0, 0.5);
  if (fine(2)) for (let i = 0; i < 7; i++) { const a = i * 2.4, r = 0.15 + 0.45 * hash1(i, 9); ball(g, Math.cos(a) * r, 0.01, Math.sin(a) * r, 0.03 + 0.04 * hash1(i, 4), mix(SLIME, PUS, 0.5), 6); }
  for (const [x, z, ry] of [[0.25, 0.15, 30], [-0.3, -0.12, -50]]) g.in(M(x, -0.05, z, 90, ry, 0), () => barrel(g, 0.12, 0.3, rgb(0x6a4a2a), x * 10));
}
function lvLasso(g) {
  rope(g, [[0, 0, 0], [0.02, -0.5, 0], [0, -0.95, 0]], 0.014, rgb(0xb89c68), 5);
  g.surf(K_CLOTH, 0.95); g.in(M(0, -1.08, 0), () => g.add(new THREE.TorusGeometry(0.15, 0.014, 4, nq(12)).rotateX(1.2), rgb(0xb89c68)));
}
function lassoVat(def, w, h) {
  const [root, g] = rootFor(w, h);
  part('lvVat', lvVat, 3, g);
  const brew = part('lvBrew', lvBrew, 3, g); brew.position.y = 0.97;
  const lasso = part('lvLasso', lvLasso, 3, g); lasso.position.set(0, 2.02, 0.15);
  const pose = (t) => { brew.position.y = 0.97 + 0.015 * Math.sin(t * 2.6); brew.rotation.y = t * 0.15; lasso.rotation.z = Math.sin(t * 1.1) * 0.18; lasso.rotation.x = Math.sin(t * 0.8 + 1) * 0.1; };
  pose(0);
  return finish(root, { pose });
}

// ---------- Zoltan's Moldering Tent, 3 x 3: a round purple tent, a crystal ball on a post at the door ----------
function zoTent(g) {
  roundTent(g, { R: 1.08, wh: 0.78, pk: 2.55, n: 14, seed: 91, cols: [PURP, MUSTARD], reach: 1.42, guys: fine(2) ? 6 : 0 });
  // painted stars and an eye about the drum, a mouldy rug out the door
  if (fine()) for (let i = 0; i < 5; i++) { const a = Math.PI / 2 + (i - 2) * 0.55; if (i === 2) continue; g.in(M(Math.cos(a) * 1.1, 0.45, Math.sin(a) * 1.1, 0, 90 - a / DEG, 0), () => sunDisc(g, 0.55, YEL, { metal: 0.2, rays: 8 })); }
  if (fine(2)) g.in(M(0, 1.55, 0.64, -50, 0, 0), () => { g.surf(K_PLAIN, 0.6); g.add(new THREE.SphereGeometry(0.16, nq(10), nq(6)).scale(1.6, 0.8, 0.1), CREAM); g.surf(K_PLAIN, 0.4, 0, 0.6); ball(g, 0, 0, 0.012, 0.07, GHOST, 6); });
  g.surf(K_CLOTH, 0.95); g.in(M(0, 0.012, 1.42), () => g.cbox(0.7, 0.02, 0.62, 0.005, (x, y, z) => mul(mix(rgb(0x7a2a3a), ROT_D, 0.4 * smooth(0.4, 0.8, noise3(x * 4, 1, z * 4))), 0.8 + 0.3 * noise3(x * 20, 2, z * 20))));
  // the post that holds the crystal ball, a lamp each side of the door
  post(g, 0.62, 1.25, 1.1, 0.035, WOOD_D, 3);
  g.surf(K_PLAIN, 0.4, 0.85); g.in(M(0.62, 1.1, 1.25), () => g.lathe([[0.04, 0], [0.11, 0.06], [0.12, 0.1], [0.08, 0.1]], nq(10), GILT));
  if (fine(2)) for (const s of [-1, 1]) g.in(M(s * 0.38, 1.0, 1.18), () => lamp(g, 0.55, [0.6, 1.0, 0.4], { shape: 'paper', frame: GILT }));
  if (fine(2)) for (const s of [-1, 1]) g.in(M(s * 0.38, 1.0, 1.18), () => post(g, 0, 0, 0.18, 0.012, IRON));
  if (fine()) { g.in(M(-0.8, 0, 1.05), () => { crate(g, 0.26, 7, PURP); g.in(M(0, 0.27, 0), () => skull(g, 0.8, true)); }); g.surf(K_PLAIN, 0.6, 0, 1.0); g.in(M(-0.8, 0.5, 1.05), () => fire(g, 0.08, FIRE_GHOST, 3, 1.2)); }
  g.in(M(0, 2.65, 0), () => daemonHead(g, 0.36, 92, { hood: true }));
  flies(g, 0.5, 1.3, 1.2, 12, 0.3, 93);
}
function zoOrb(g) { g.surf(K_PLAIN, 0.05, 0.2, 1.3); g.add(new THREE.SphereGeometry(0.13, nq(14), nq(10)), (x, y, z) => mix(rgb(0x7ac0b0), GHOST, smooth(0.4, 0.7, noise3(x * 12, y * 12, z * 12)))); }
function zoltanTent(def, w, h) {
  const [root, g] = rootFor(w, h);
  part('zoTent', zoTent, 3, g);
  const orb = part('zoOrb', zoOrb, 3, g); orb.position.set(0.62, 1.33, 1.25);
  const pose = (t) => { orb.position.y = 1.33 + 0.02 * Math.sin(t * 1.7); const k = 1 + 0.06 * Math.sin(t * 3.1); orb.scale.setScalar(k); };
  return finish(root, { pose, tall: 2.7 });
}

// ---------- a freakshow pavilion, 3 x 3: a square striped pavilion, a pyramid roof, painted canvases on its front ----------
function freakPavilion(g) {
  const hx = 1.3, wh = 1.05, pk = 2.3, cols = [PURP, CREAM];
  for (let s = 0; s < 4; s++) {
    const a = [[-hx, hx], [hx, hx], [hx, -hx], [-hx, -hx]][s], b = [[-hx, hx], [hx, hx], [hx, -hx], [-hx, -hx]][(s + 1) % 4];
    panel(g, [a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], wh, b[1]], [a[0], wh, a[1]], stripes(12), cols, 101 + s, { sag: 0.04, nv: fine(2) ? 2 : 1 });
    panel(g, [a[0] * 1.08, wh, a[1] * 1.08], [b[0] * 1.08, wh, b[1] * 1.08], [0, pk, 0], [0, pk, 0], stripes(12), cols, 111 + s, { rot: 0.5 });
    if (fine(2)) valanceLine(g, [a[0] * 1.08, wh, a[1] * 1.08], [b[0] * 1.08, wh, b[1] * 1.08], 12, 0.1, [MUSTARD, PURP], 121 + s);
  }
  for (const [x, z] of [[-hx, hx], [hx, hx], [hx, -hx], [-hx, -hx]]) { post(g, x, z, wh + 0.1, 0.04, WOOD_D, 3); knob(g, x * 1.08, wh + 0.06, z * 1.08, 0.05); }
  g.surf(K_PLAIN, 0.35, 0.9); g.in(M(0, pk - 0.02, 0), () => g.lathe([[0.04, 0], [0.06, 0.04], [0.02, 0.12], [0, 0.2]], 8, GILT));
  if (fine(2)) g.in(M(0, pk + 0.15, 0), () => pennon(g, 0.32, 0.26, PURP, MUSTARD, { knob: YEL }));
  // the curtained door
  g.surf(K_PLAIN, 1); g.flat([[-0.24, 0.01, hx + 0.01], [0.24, 0.01, hx + 0.01], [0.24, 0.85, hx + 0.01], [-0.24, 0.85, hx + 0.01]], VOID);
  g.in(M(0, 1.0, hx + 0.06), () => daemonHead(g, 0.32, 3));
  drips(g, [-hx * 1.08, wh, hx * 1.08], [hx * 1.08, wh, hx * 1.08], 8, 0.2, 105);
  g.surf(K_CLOTH, 0.9); for (const s of [-1, 1]) g.flat([[s * 0.24, 0.01, hx + 0.02], [s * 0.06, 0.01, hx + 0.04], [s * 0.2, 0.85, hx + 0.02], [s * 0.26, 0.85, hx + 0.02]], mul(rgb(0x8a1a2a), 0.9));
  // the banner-line: three painted canvases on a frame across the front
  const fy = 1.15, fz = hx + 0.22;
  for (const x of [-1.25, 1.25]) post(g, x, fz, 1.9, 0.03, WOOD, x);
  g.surf(K_WOOD, 0.85); g.in(M(0, 1.85, fz), () => g.cbox(2.6, 0.04, 0.04, 0.006, woodTint(WOOD, 4)));
  for (let i = 0; i < 3; i++) g.in(M(-0.82 + i * 0.82, fy + 0.2, fz + 0.02), () => { if (fine(2)) { poster(g, 0.72, 0.9, 131 + i, { blot: [ROT, PINK, YEL][i] }); g.surf(K_PLAIN, 0.6); g.in(M(0, 0.05, 0.01), () => g.add(new THREE.SphereGeometry(0.13, nq(8), nq(6)).scale(0.8, 1, 0.1), [FLESH, ROT, PINK][i])); } else { g.surf(K_PLAIN, 0.9); g.cbox(0.72, 0.9, 0.01, 0.002, CREAM); } });
}

// ---------- the Pox-Schnapps still, 3 x 3: a copper pot on a brick furnace, the swan neck to a worm tub, kegs ----------
const ST = { px: -0.45, pz: -0.1 };
function stStill(g) {
  pad(g, 2.9, 2.9, 0.03, mix(DIRT, SOOT, 0.3), 141, { inset: 0.05 });
  // the furnace: a squat brick block with an arched fire mouth toward +Z
  g.in(M(ST.px, 0, ST.pz), () => {
    g.surf(K_STONE, 0.95);
    g.in(M(0, 0.3, 0), () => g.cbox(1.15, 0.6, 1.15, 0.03, (x, y, z) => mul(rgb(0x8a4632), (0.75 + 0.3 * noise3(x * 4, y * 4, z * 4)) * (Math.abs((((y + 0.3) / 0.075) % 1) - 0.5) > 0.42 ? 0.55 : 1))));
    g.surf(K_PLAIN, 1); g.flat([[-0.22, 0.02, 0.58], [0.22, 0.02, 0.58], [0.22, 0.28, 0.58], [0, 0.38, 0.58], [-0.22, 0.28, 0.58]], [0.05, 0.02, 0.01]);
    // the onion pot, its helmet and the swan neck
    g.surf(K_PLAIN, 0.32, 0.92);
    const cu = (x, y, z) => mix(mul(COPPER, 0.8 + 0.35 * noise3(x * 6, y * 6, z * 6)), VERD, 0.45 * smooth(0.55, 0.85, noise3(x * 3 + 4, y * 3, z * 3)));
    g.lathe([[0.3, 0.6], [0.5, 0.68], [0.6, 0.9], [0.56, 1.15], [0.38, 1.34], [0.2, 1.42], [0.18, 1.55], [0.26, 1.7], [0.28, 1.82], [0.2, 1.95], [0.08, 2.0], [0, 2.0]], nq(22), cu);
    if (fine(2)) { g.surf(K_PLAIN, 0.4, 0.9); for (const y of [0.9, 1.15]) g.lathe([[0.605, y - 0.012], [0.62, y], [0.605, y + 0.012]].map(([r, yy]) => [r * (y === 0.9 ? 1 : 0.93), yy]), nq(22), mul(BRASS, 0.8)); }
    g.surf(K_PLAIN, 0.35, 0.9);
    g.tube([[0.1, 1.95, 0], [0.4, 2.08, 0], [0.8, 1.98, 0.05], [1.12, 1.62, 0.1], [1.3, 1.3, 0.12]], 0.06, nq(8), cu, true);
    // the column with portholes beside the pot
    g.in(M(-0.42, 0.6, -0.42), () => { g.surf(K_PLAIN, 0.35, 0.9); g.cyl(0.13, 0.13, 1.5, nq(12), cu, false, true); if (fine()) for (let i = 0; i < 4; i++) { g.surf(K_PLAIN, 0.2, 0.2, 0.6); g.in(M(0.09, 0.3 + i * 0.3, 0.09, 0, 45, 0), () => g.in(M(0, 0, 0.04, 90, 0, 0), () => g.cyl(0.05, 0.05, 0.02, 8, mix(SLIME, PUS, 0.4), false, true))); } });
  });
  // the worm tub with its coil showing, the spout into a keg
  g.in(M(0.85, 0, 0.12), () => {
    tub(g, 0.42, 1.25, rgb(0x5a3e2a), 143);
    waterDisc(g, 0.36, 1.18, mix(MURK, TEAL, 0.3), 5, 0.05);
    if (fine(2)) { const pts = []; for (let k = 0; k <= 40; k++) { const a = k * 0.5; pts.push([Math.cos(a) * 0.25, 1.32 - k * 0.006, Math.sin(a) * 0.25]); } g.surf(K_PLAIN, 0.35, 0.9); g.tube(pts, 0.025, 5, COPPER, false); }
    g.surf(K_PLAIN, 0.4, 0.85); g.tube([[0, 0.3, 0.42], [0, 0.3, 0.62], [0, 0.22, 0.68]], 0.025, 5, COPPER, true);
    g.in(M(0, 0, 0.82), () => barrel(g, 0.18, 0.42, rgb(0x6a4a2a), 3));
  });
  // a stack of kegs and a heap of firewood
  if (fine(2)) { for (const [x, z, y] of [[-1.15, -1.05, 0], [-0.8, -1.15, 0], [-0.98, -1.1, 0.4]]) g.in(M(x, y, z), () => barrel(g, 0.18, 0.4, rgb(0x6a5a2a), x * 10)); for (let i = 0; i < (fine() ? 6 : 3); i++) logTo(g, [0.2 + (i % 3) * 0.1, 0.06 + Math.floor(i / 3) * 0.1, 0.85], [0.75 + (i % 3) * 0.1, 0.06 + Math.floor(i / 3) * 0.1, 1.1], 0.05, 0.045, i); }
  // the gauge on the pot, its face (the needle is its own)
  g.in(M(ST.px + 0.42, 1.25, ST.pz + 0.42, 0, 45, 0), () => { g.surf(K_PLAIN, 0.4, 0.9); g.in(M(0, 0, 0.06, 90, 0, 0), () => g.cyl(0.11, 0.11, 0.04, nq(12), BRASS, true, true)); g.surf(K_PLAIN, 0.8); g.in(M(0, 0, 0.081, 90, 0, 0), () => g.cyl(0.09, 0.09, 0.002, nq(12), CREAM, false, true)); });
  g.in(M(1.0, 0, -0.95), () => { post(g, 0, 0, 1.2, 0.03, WOOD); g.in(M(0, 1.1, 0.04, -5, 0, 0), () => sign(g, 0.62, 0.3, 147, { col: mix(SLIME, CREAM, 0.5), edge: COPPER })); });
  g.in(M(ST.px, 0.45, ST.pz + 0.6), () => daemonHead(g, 0.26, 148, { pair: true }));
  flies(g, 0.85, 1.5, 0.1, 14, 0.35, 149);
  bilePuddle(g, 0.85, 0.75, 0.3, 150);
}
function stFire(g) { fire(g, 0.3, FIRE_HOT, 7, 1.6); }
function stNeedle(g) { g.surf(K_PLAIN, 0.5, 0.5); g.in(M(0, 0.035, 0), () => g.cbox(0.012, 0.075, 0.006, 0.002, RED)); }
function stSteam(g) { plume(g, 0.7, rgb(0xd8dcd0), 3, 0); }
function copperStill(def, w, h) {
  const [root, g] = rootFor(w, h);
  part('stStill', stStill, 3, g);
  const fl = part('stFire', stFire, 3, g); fl.position.set(ST.px, 0.05, ST.pz + 0.45);
  const gauge = new THREE.Group(); gauge.position.set(ST.px + 0.42, 1.25, ST.pz + 0.42); gauge.rotation.y = Math.PI / 4; g.add(gauge);
  const needle = part('stNeedle', stNeedle, 2, gauge); needle.position.z = 0.085;
  const steam = part('stSteam', stSteam, 2, g);
  let flood = false;
  const pose = (t) => {
    const k = (t * 0.45) % 1;
    steam.position.set(ST.px + 0.1, 2.0 + k * 0.9, ST.pz); steam.scale.setScalar((0.4 + k) * (flood ? 1.6 : 1)); steam.visible = k < 0.92;
    fl.scale.set(1 + 0.12 * Math.sin(t * 9), (flood ? 1.4 : 1) * (1 + 0.2 * Math.sin(t * 13 + 1)), 1 + 0.1 * Math.sin(t * 7));
  };
  pose(0);
  return finish(root, {
    pose,
    tall: 2.2,
    anim: (c) => {
      const S = c.S, p = Math.max(...(S.prog || [0, 0])) / (S.work || 75);
      flood = (S.floodUntil ?? -1) > c.tick;
      needle.rotation.z = 1.2 - Math.min(1, flood ? 1 : p) * 2.4 + (flood ? Math.sin(c.t * 30) * 0.08 : 0);
    },
  });
}

// ---------- the brewery taps, 2 x 1: three casks on a cradle behind a bar, brass taps over it ----------
function atBar(g) {
  g.surf(K_WOOD, 0.88);
  g.in(M(0, 0.48, 0.2), () => g.cbox(1.6, 0.96, 0.32, 0.02, (x, y, z) => mul(rgb(0x5a3a22), (0.75 + 0.3 * noise3(x * 2, y * 20, z * 2)) * (Math.abs(((x / 0.2) % 1) - 0.5) > 0.46 ? 0.6 : 1))));
  g.in(M(0, 0.98, 0.22), () => g.cbox(1.7, 0.05, 0.4, 0.01, woodTint(rgb(0x3e2418), 3)));
  // the cradle and its three casks lying toward +Z
  for (const x of [-0.56, 0, 0.56]) { g.in(M(x, 0, -0.22), () => { g.surf(K_WOOD, 0.9); g.in(M(0, 0.42, 0), () => g.cbox(0.44, 0.84, 0.34, 0.015, woodTint(WOOD_D, x))); g.in(M(0, 1.1, -0.26, 90, 0, 0), () => cask(g, 0.25, 0.52, x === 0 ? rgb(0x7a5a2a) : rgb(0x6a4a24), x * 10 + 3)); }); }
  g.surf(K_PLAIN, 0.35, 0.9);
  for (const x of [-0.56, 0, 0.56]) g.tube([[x, 1.02, 0.24], [x, 1.04, 0.36], [x, 1.12, 0.42], [x, 1.04, 0.44]], 0.022, Math.max(4, nq(6)), BRASS, true);
  if (fine(2)) for (const x of [-0.56, 0, 0.56]) { g.surf(K_WOOD, 0.8); g.in(M(x, 1.12, 0.4), () => g.cyl(0.018, 0.022, 0.14, 5, x === 0 ? RED : CREAM, false, true)); g.surf(K_PLAIN, 0.6); g.in(M(x, 1.1, 0.27, 90, 0, 0), () => g.cyl(0.08, 0.08, 0.01, 8, x ? YEL : SLIME, false, true)); }
  // tankards on the bar, a drip tray of foam
  if (fine(2)) for (let i = 0; i < (fine() ? 5 : 3); i++) g.in(M(-0.7 + i * 0.35, 1.0, 0.3), () => { g.surf(K_PLAIN, 0.45, 0.6); g.cyl(0.05, 0.055, 0.12, nq(8), mix(IRON, BRASS, 0.4), true, false); g.surf(K_PLAIN, 0.9); g.in(M(0, 0.11, 0), () => g.cyl(0.05, 0.055, 0.025, nq(8), CREAM, false, true)); });
  for (const s of [-1, 1]) post(g, s * 0.88, -0.42, 1.7, 0.035, WOOD_D, s);
  g.in(M(0, 1.62, -0.4, -4, 0, 0), () => sign(g, 1.6, 0.3, 151, { col: mix(OCHRE, CREAM, 0.4), edge: rgb(0x3e2418), rows: 1 }));
  bulbs(g, [-0.8, 1.82, -0.38], [0.8, 1.82, -0.38], fine() ? 9 : 5);
  g.in(M(0, 2.0, -0.4), () => daemonHead(g, 0.34, 152));
  drips(g, [-0.85, 0.98, 0.42], [0.85, 0.98, 0.42], 10, 0.25, 153);
  flies(g, 0, 1.2, 0.3, 12, 0.4, 154);
}
function atStream(g) { g.surf(K_PLAIN, 0.3, 0, 0.15); g.in(M(0, -0.14, 0), () => g.cyl(0.012, 0.02, 0.14, 5, rgb(0xd8a84a), false, false)); }
function aleTaps(def, w, h) {
  const [root, g] = rootFor(w, h);
  part('atBar', atBar, 3, g);
  const streams = [-0.56, 0, 0.56].map((x) => { const m = part('atStream', atStream, 2, g); m.position.set(x, 1.04, 0.44); m.visible = false; return m; });
  return finish(root, { anim: (c) => { const d = since(c, c.S.lastAt); streams.forEach((m, k) => { m.visible = d < 40 && (k + Math.floor(d / 12)) % 3 === 0; }); } });
}

// ---------- kegs and casks (lean: drawn instanced) ----------
/** a pyramid of three hooped casks on the origin; bile = green bands and a skull, one weeping */
/** a lean cask standing on the origin: bellied staves, two iron hoops, a lid */
function cask(g, r, h, wood, seed = 0) {
  const n = nq(10), prof = (v) => r * (0.84 + 0.16 * Math.sin(Math.PI * (0.08 + v * 0.84)));
  g.surf(K_WOOD, 0.85);
  g.sheet(n, 3, (u, v) => { const a = u * TAU, rr = prof(v); return [Math.cos(a) * rr, v * h, Math.sin(a) * rr]; }, (x, y, z, nx, ny, nz, u) => mul(wood, 0.7 + 0.4 * hash1(Math.floor(u * n * 1.5), seed)), true);
  g.in(M(0, h, 0), () => g.cyl(prof(1), prof(1) * 0.96, 0.004, n, mul(wood, 0.75), false, true));
  g.surf(K_PLAIN, 0.5, 0.85);
  for (const v of [0.18, 0.82]) g.lathe([[prof(v) + 0.006, v * h - 0.02], [prof(v) + 0.006, v * h + 0.02]], n, IRON);
}
function caskStack(g, seed, bile) {
  const wood = bile ? rgb(0x5a5a2a) : rgb(0x6a4a2a), r = 0.2, hh = 0.42;
  for (const [x, z, y, ry] of [[-0.21, 0.02, 0, 10], [0.21, -0.02, 0, -20], [0, 0, hh * 0.98, 40]]) g.in(M(x, y, z, 0, ry, 0), () => { cask(g, r, hh, wood, seed + x * 10); if (bile) { g.surf(K_PLAIN, 0.6, 0, 0.25); g.lathe([[r + 0.006, hh * 0.45], [r + 0.006, hh * 0.55]], nq(10), SLIME); } });
  g.surf(K_PLAIN, 0.7); g.in(M(0.21, 0.16, 0.17), () => g.flat([[-0.06, -0.06, 0], [0.06, -0.06, 0], [0.06, 0.06, 0], [-0.06, 0.06, 0]], bile ? CREAM : YEL));
  g.in(M(-0.21, 0.2, 0.19), () => { g.surf(K_PLAIN, 0.7); g.flat([[-0.05, -0.04, 0], [0.05, -0.04, 0], [0.05, 0.04, 0], [-0.05, 0.04, 0]], [0.08, 0.06, 0.05]); });
  // the weeping one
  g.surf(K_PLAIN, 0.2, 0.1, 0.6); g.in(M(0.12, 0.005, 0.26), () => g.add(new THREE.SphereGeometry(0.15, 8, 3, 0, TAU, 0, 1.2).scale(1, 0.12, 0.7), SLIME));
  g.tube([[0.18, 0.12, 0.17], [0.15, 0.06, 0.22], [0.13, 0.01, 0.24]], 0.012, 3, SLIME, false);
}
/** prop crates in a stack, a coil of rope and a juggling club on top */
function propCrates(g) {
  crate(g, 0.44, 3, rgb(0x9a6a42)); g.in(M(0.05, 0.44, 0.02, 0, 20, 0), () => crate(g, 0.32, 5, rgb(0x6a4a8a)));
  g.in(M(-0.26, 0, 0.18, 0, -15, 0), () => crate(g, 0.26, 7, RED));
  g.surf(K_PLAIN, 0.8); g.in(M(0.223, 0.25, 0, 0, 90, 0), () => scrawl(g, 0.3, 0.08, 9, [RED]));
  g.in(M(0.05, 0.76, 0.02), () => { g.surf(K_CLOTH, 0.95); g.add(new THREE.TorusGeometry(0.09, 0.025, 4, 10).rotateX(Math.PI / 2), rgb(0xb89c68)); });
  g.surf(K_WOOD, 0.6); g.in(M(-0.05, 0.8, 0.06, 0, 30, 80), () => g.lathe([[0, 0], [0.025, 0.02], [0.018, 0.1], [0.04, 0.2], [0.035, 0.26], [0, 0.28]], 6, CREAM));
}

// ---------- the acrobats' rigging anchor, 1 x 1: a banded post with a capstan; its rope runs up to the high rigging ----------
function raPost(g) {
  pad(g, 0.9, 0.9, 0.03, DIRT, 161, { inset: 0.02 });
  g.surf(K_WOOD, 0.9); g.in(M(0, 0, 0), () => log(g, 0.13, 0.11, 1.9, 161, { bark: rgb(0x5a4632) }));
  g.surf(K_PLAIN, 0.5, 0.85); for (const y of [0.3, 1.0, 1.7]) g.in(M(0, y, 0), () => g.lathe([[0.135, -0.03], [0.14, 0], [0.135, 0.03]], nq(10), mix(IRON, RUST, 0.3)));
  // the capstan at its foot and the guy ropes to pegs
  g.surf(K_WOOD, 0.85); g.in(M(0, 0.25, 0), () => g.cyl(0.2, 0.2, 0.2, nq(10), woodTint(WOOD_L, 4), true, true));
  if (fine(2)) for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; g.beamTo([0, 0.38, 0], [Math.cos(a) * 0.42, 0.42, Math.sin(a) * 0.42], 0.03, 0.03, 0.005, woodTint(WOOD, i)); }
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 1.1, gx = Math.cos(a) * 0.44, gz = Math.sin(a) * 0.44; rope(g, [[0, 1.75, 0], [gx * 0.6, 0.9, gz * 0.6], [gx, 0.04, gz]], 0.008, rgb(0xd8d0c0), 3); post(g, gx, gz, 0.1, 0.02, WOOD_L, i); }
  if (fine(2)) g.in(M(0, 0.18, 0), () => coil(g, 0.32, 2, rgb(0xd8d0c0)));
  g.in(M(0, 1.9, 0), () => pennon(g, 0.4, 0.3, RED, CREAM, { knob: YEL, bars: 3 }));
  flies(g, 0, 1.9, 0, 8, 0.25, 162);
}
function raRope(g) { g.surf(K_CLOTH, 0.9); g.in(M(0, 0, 0), () => g.lathe([[0.022, 0], [0.022, 1]], 5, rgb(0xe0d8c8))); }
function raStub(g) { rope(g, [[0, 0, 0], [0.08, -0.3, 0.02], [0.12, -0.6, 0.05]], 0.02, rgb(0xe0d8c8), 4); g.surf(K_CLOTH, 0.9); for (let i = 0; i < 3; i++) g.tube([[0.12, -0.6, 0.05], [0.12 + (i - 1) * 0.04, -0.68, 0.05 + 0.03 * i]], 0.006, 3, rgb(0xe0d8c8), false); }
function riggingAnchor(def, w, h) {
  const [root, g] = rootFor(w, h);
  part('raPost', raPost, 3, g);
  const ropeM = part('raRope', raRope, 2, root); ropeM.visible = false;
  const stub = part('raStub', raStub, 2, g); stub.position.y = 1.75; stub.visible = false;
  return finish(root, {
    tall: 2.3,
    // the rope runs from the post's head to the high rigging over the arena's middle (the item's x, y)
    setup: (c) => {
      const s = c.s, it = c.it; if (!it) return;
      const top = new THREE.Vector3(0, 1.75, 0), far = new THREE.Vector3(it.x + 0.5 - (s.x + 0.5), 4.6, it.y + 0.5 - (s.y + 0.5));
      const d = far.clone().sub(top), L = d.length();
      ropeM.position.copy(top); ropeM.scale.set(1, L, 1); ropeM.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); ropeM.visible = true;
    },
    anim: (c) => { const r = (c.S.ropes || []).find((q) => q.si === c.si), cut = !!(r && r.cut); ropeM.visible = !cut && ropeM.scale.y > 1; stub.visible = cut; },
  });
}

// ---------- pen fencing (lean): wattle hurdles between stakes ----------
function penFence(g) {
  const L = 1.95;
  for (const x of [-L / 2, 0, L / 2]) { g.surf(K_WOOD, 0.95); g.in(M(x, 0, 0), () => g.cyl(0.035, 0.03, 0.72, 5, woodTint(WOOD, x * 5), false, true)); }
  g.surf(K_WOOD, 0.95);
  for (let r = 0; r < 4; r++) { const y = 0.12 + r * 0.14; g.tube([[-L / 2, y, 0], [-L / 4, y + 0.01, (r % 2 ? 1 : -1) * 0.03], [0, y, 0], [L / 4, y + 0.01, (r % 2 ? -1 : 1) * 0.03], [L / 2, y, 0]], 0.028, 4, (x, yy, z) => mul(rgb(0x7a5a36), 0.7 + 0.4 * noise3(x * 9, yy * 9 + r, z * 9)), false); }
  g.surf(K_PLAIN, 0.6); g.in(M(0.5, 0.42, 0.04), () => g.flat([[-0.12, -0.08, 0], [0.12, -0.08, 0], [0.12, 0.08, 0], [-0.12, 0.08, 0]], mul(TOADC, 0.6)));
}

// ---------- the marionette stage controls, 2 x 1: a lever bank, a crank, spools of string up to the rafters ----------
function scDesk(g) {
  g.surf(K_WOOD, 0.85);
  g.in(M(0, 0.45, -0.05), () => g.cbox(1.5, 0.9, 0.5, 0.02, (x, y, z) => mul(rgb(0x5a2a22), 0.75 + 0.3 * noise3(x * 3, y * 18, z * 3))));
  g.in(M(0, 0.92, 0.02, 16, 0, 0), () => g.cbox(1.56, 0.05, 0.56, 0.01, woodTint(rgb(0x3a1a14), 3)));
  if (fine(2)) { g.surf(K_PLAIN, 0.35, 0.9); for (const x of [-0.7, 0.7]) g.in(M(x, 0.45, 0.21), () => g.cbox(0.06, 0.86, 0.02, 0.005, GILT)); g.in(M(0, 0.5, 0.21), () => sunDisc(g, 0.7, GILT, { rays: 10 })); }
  // the spool frame above, its drums and strings up into the dark
  for (const s of [-1, 1]) post(g, s * 0.7, -0.25, 2.4, 0.03, WOOD_D, s);
  g.surf(K_WOOD, 0.85); g.in(M(0, 2.3, -0.25), () => g.cbox(1.5, 0.06, 0.06, 0.01, woodTint(WOOD_D, 3)));
  for (let i = 0; i < 4; i++) { const x = -0.48 + i * 0.32; g.surf(K_WOOD, 0.8); g.in(M(x, 1.4, -0.25, 90, 0, 0), () => g.cyl(0.08, 0.08, 0.1, nq(8), woodTint(i % 2 ? RED : CREAM, i), true, true)); g.surf(K_CLOTH, 0.9); g.tube([[x, 1.48, -0.25], [x + 0.04, 2.3, -0.25]], 0.004, 3, CREAM, false); g.tube([[x, 1.4, -0.17], [x * 0.6, 0.98, 0.1]], 0.004, 3, CREAM, false); }
  // the gilded crossbar that hangs as a sign
  g.surf(K_PLAIN, 0.4, 0.85); g.in(M(0, 2.0, 0.05), () => { g.cbox(0.6, 0.04, 0.04, 0.01, GILT); g.cbox(0.04, 0.04, 0.4, 0.01, GILT); });
  if (fine(2)) for (const [x, z] of [[-0.3, 0], [0.3, 0], [0, 0.2], [0, -0.2]]) { g.surf(K_CLOTH, 0.9); g.tube([[x, 2.0, 0.05 + z], [x, 1.62, 0.05 + z]], 0.003, 3, CREAM, false); }
  g.in(M(0, 2.5, -0.25), () => daemonHead(g, 0.3, 172, { hood: true }));
}
function scLevers(g) {
  for (let i = 0; i < 5; i++) { const x = -0.5 + i * 0.25; g.surf(K_PLAIN, 0.45, 0.85); g.tube([[x, 0, 0], [x, 0.3, 0.02]], 0.014, 5, mix(IRON, BRASS, 0.3), false); g.surf(K_PLAIN, 0.6); ball(g, x, 0.32, 0.02, 0.035, [RED, CREAM, YEL, PURP, RED][i], 6); }
}
function scCrank(g) { cartWheel(g, 0.26, 6, GILT, rgb(0x5a2a22), 4, { th: 0.04 }); g.surf(K_PLAIN, 0.45, 0.85); g.tube([[0.2, 0.05, 0.04], [0.2, 0.05, 0.16]], 0.016, 5, IRON, true); }
function stageControls(def, w, h) {
  const [root, g] = rootFor(w, h);
  part('scDesk', scDesk, 3, g);
  const lev = part('scLevers', scLevers, 3, g); lev.position.set(0, 0.95, 0.06);
  const crank = part('scCrank', scCrank, 3, g); crank.position.set(0.82, 0.6, -0.05); crank.rotation.y = Math.PI / 2;
  let work = 0;
  const pose = (t) => { crank.rotation.x = t * 3 * work; lev.rotation.x = -0.2 + Math.sin(t * 5) * 0.25 * work; };
  return finish(root, { pose, tall: 2.4, anim: (c) => { const S = c.S, on = (S.prog || [0, 0]).some((p) => p > 0) || since(c, S.last && S.last.at) < 60; work += ((on ? 1 : 0) - work) * Math.min(1, c.dt * 3); } });
}

// ---------- the ventriloquist's box, 2 x 1: a painted cabinet, its dummy sitting on the lid ----------
function dbBox(g) {
  g.surf(K_WOOD, 0.85);
  g.in(M(0, 0.5, 0), () => g.cbox(1.0, 1.0, 0.56, 0.02, (x, y, z) => mul(mix(rgb(0x2a4a3a), rgb(0x6a2a22), smooth(-0.2, 0.2, y)), 0.75 + 0.3 * noise3(x * 4, y * 4, z * 4))));
  g.surf(K_PLAIN, 0.4, 0.85); for (const x of [-0.49, 0.49]) g.in(M(x, 0.5, 0.28), () => g.cbox(0.03, 1.0, 0.02, 0.005, GILT));
  if (fine(2)) { g.in(M(0, 0.55, 0.29), () => batMotif(g, 0.6, GILT, { metal: 0.8 })); for (const s of [-1, 1]) g.in(M(s * 0.25, 0.2, 0.29), () => sunDisc(g, 0.35, CREAM, { metal: 0, rays: 6 })); }
  // the curtain at the back and a little stool, a sign
  g.in(M(0.75, 0, 0.1), () => { g.surf(K_WOOD, 0.85); g.in(M(0, 0.35, 0), () => g.cyl(0.14, 0.14, 0.04, nq(10), RED, true, true)); for (let i = 0; i < 3; i++) { const a = i * 2.094; g.beamTo([Math.cos(a) * 0.1, 0.35, Math.sin(a) * 0.1], [Math.cos(a) * 0.14, 0, Math.sin(a) * 0.14], 0.025, 0.025, 0.004, woodTint(WOOD, i)); } });
  g.in(M(-0.78, 0, 0.12), () => { post(g, 0, 0, 1.0, 0.025, WOOD); g.in(M(0, 0.9, 0.03, -5, 0, 0), () => sign(g, 0.36, 0.22, 171, { col: CREAM, edge: RED })); });
  flies(g, 0, 1.3, 0.2, 8, 0.25, 175);
}
function dbLid(g) { g.surf(K_WOOD, 0.85); g.in(M(0, 0.02, 0.28), () => g.cbox(1.04, 0.04, 0.6, 0.01, woodTint(rgb(0x6a2a22), 3))); }
function dbDummy(g) {
  // a sitting dummy: big painted head, red cheeks, a top hat, legs over the edge
  g.in(M(0, 0, 0), () => {
    g.surf(K_CLOTH, 0.9);
    g.lathe([[0.1, 0], [0.13, 0.06], [0.12, 0.28], [0.06, 0.33]], nq(8), rgb(0x2a2a5a));
    for (const e of [-1, 1]) { g.tube([[e * 0.06, 0.04, 0.02], [e * 0.07, 0.04, 0.2], [e * 0.07, -0.22, 0.24]], 0.03, 5, rgb(0x2a2a5a), true); g.surf(K_PLAIN, 0.5); ball(g, e * 0.07, -0.25, 0.27, 0.035, SOOT, 5); g.surf(K_CLOTH, 0.9); g.tube([[e * 0.11, 0.28, 0], [e * 0.16, 0.16, 0.06], [e * 0.12, 0.06, 0.12]], 0.025, 5, rgb(0x2a2a5a), true); }
    g.surf(K_PLAIN, 0.55); ball(g, 0, 0.45, 0.01, 0.13, mix(CREAM, DSKIN[0], 0.45), 10); g.surf(K_PLAIN, 0.6); horn(g, [[0.05, 0.54, 0], [0.1, 0.66, -0.02], [0.08, 0.74, 0.03]], 0.025, BONE_OLD, mul(BONE, 0.45));
    if (fine(2)) { g.surf(K_PLAIN, 0.6); for (const e of [-1, 1]) { ball(g, e * 0.07, 0.42, 0.1, 0.03, RED, 5); ball(g, e * 0.045, 0.49, 0.11, 0.02, VOID, 4); } g.in(M(0, 0.38, 0.12), () => g.cbox(0.09, 0.012, 0.01, 0.003, VOID)); }
    g.surf(K_CLOTH, 0.8); g.in(M(0, 0.55, 0), () => { g.cyl(0.15, 0.15, 0.012, nq(10), SOOT, true, true); g.cyl(0.085, 0.08, 0.16, nq(8), SOOT, false, true); });
  });
}
function dummyBox(def, w, h) {
  const [root, g] = rootFor(w, h);
  part('dbBox', dbBox, 3, g);
  const hinge = new THREE.Group(); hinge.position.set(0, 1.0, -0.28); g.add(hinge);
  part('dbLid', dbLid, 3, hinge);
  const dummy = part('dbDummy', dbDummy, 3, g); dummy.position.set(0, 1.04, 0.05);
  const pose = (t) => { dummy.rotation.y = Math.sin(t * 0.9) * 0.3; dummy.rotation.z = Math.sin(t * 2.1) * 0.05; };
  return finish(root, {
    pose,
    anim: (c) => { const S = c.S, u = S.dummy >= 0 && c.b.units ? c.b.units[S.dummy] : null, out = !!(u && u.alive); dummy.visible = !out; hinge.rotation.x = out ? -1.3 : 0; },
  });
}

// ---------- the bog-beast's trough, 2 x 1, and the plague-toad pens, 3 x 2 ----------
function feedTrough(g) {
  for (const x of [-0.6, 0.6]) for (const s of [-1, 1]) g.beamTo([x, 0, s * 0.22], [x, 0.4, -s * 0.05], 0.05, 0.05, 0.008, woodTint(WOOD_D, x + s));
  g.surf(K_WOOD, 0.95);
  g.in(M(-0.8, 0.42, 0, 0, 0, -90), () => g.lathe([[0.22, 0], [0.24, 0.05], [0.24, 1.55], [0.22, 1.6]], nq(12), (x, y, z) => mul(rgb(0x5d4830), 0.68 + 0.6 * noise3(x * 11, y * 1.4, z * 11)), Math.PI * 0.95, Math.PI * 2.05));
  g.surf(K_PLAIN, 0.4, 0.1, 0.1); g.in(M(0, 0.48, 0), () => g.cbox(1.5, 0.02, 0.3, 0.008, (x, y, z) => mix(rgb(0x5a4a2a), ROT, 0.4 * noise3(x * 5, 1, z * 5))));
  if (fine(2)) { bone(g, [-0.3, 0.5, 0.02], [0.05, 0.52, -0.06], 0.02, 3); g.in(M(0.4, 0.48, 0), () => skull(g, 0.7, true)); g.in(M(0.9, 0, 0.3), () => tub(g, 0.14, 0.24, WOOD_L, 3)); }
  flies(g, 0, 0.8, 0, 14, 0.4, 176);
}
function ptPen(g) {
  pad(g, 2.9, 1.9, 0.05, mix(DIRT, ROT_D, 0.5), 181, { inset: 0.04 });
  g.in(M(-0.3, 0.03, 0.1), () => waterDisc(g, 0.55, 0, mix(MURK, SLIME, 0.3), 3, 0.12));
  for (const [x, z] of [[-1.4, -0.9], [0, -0.9], [1.4, -0.9], [-1.4, 0.9], [1.4, 0.9], [-1.4, 0], [1.4, 0]]) post(g, x, z, 0.55, 0.03, WOOD, x + z);
  g.surf(K_WOOD, 0.9);
  for (const y of [0.25, 0.45]) { g.beamTo([-1.4, y, -0.9], [1.4, y, -0.9], 0.04, 0.03, 0.006, woodTint(WOOD_L, y)); for (const s of [-1, 1]) g.beamTo([s * 1.4, y, -0.9], [s * 1.4, y, 0.9], 0.04, 0.03, 0.006, woodTint(WOOD_L, y + s)); g.beamTo([-1.4, y, 0.9], [-0.5, y, 0.9], 0.04, 0.03, 0.006, woodTint(WOOD_L, y + 3)); g.beamTo([0.5, y, 0.9], [1.4, y, 0.9], 0.04, 0.03, 0.006, woodTint(WOOD_L, y + 4)); }
  // the milking stool and its pail of green milk
  g.in(M(0.75, 0, 0.45), () => { g.surf(K_WOOD, 0.85); g.in(M(0, 0.24, 0), () => g.cyl(0.11, 0.11, 0.04, nq(8), WOOD_L, true, true)); for (let i = 0; i < 3; i++) { const a = i * 2.094; g.beamTo([Math.cos(a) * 0.07, 0.24, Math.sin(a) * 0.07], [Math.cos(a) * 0.11, 0, Math.sin(a) * 0.11], 0.022, 0.022, 0.004, woodTint(WOOD, i)); } });
  g.in(M(0.45, 0, 0.55), () => { tub(g, 0.11, 0.2, rgb(0x8a8a8a), 3); waterDisc(g, 0.1, 0.18, SLIME, 1, 0.4); });
  g.in(M(1.2, 0, 0.95), () => { post(g, 0, 0, 0.95, 0.025, WOOD); g.in(M(0, 0.86, 0.03, -5, 0, 0), () => sign(g, 0.42, 0.24, 183, { col: TOADC, edge: CREAM })); });
  flies(g, -0.3, 0.6, 0.1, 16, 0.5, 184);
  g.in(M(1.2, 1.12, 0.95), () => daemonHead(g, 0.22, 185));
}
function ptToads(g) { for (const [x, z, ry, s] of [[-0.55, -0.3, 30, 0.42], [0.2, -0.45, -40, 0.36], [-0.05, 0.3, 160, 0.4]]) g.in(M(x, 0.02, z, 0, ry, 0), () => toad(g, s, x * 10, mix(TOADC, ROT_D, 0.3), 1.05)); }
function plagueToadPen(def, w, h) {
  const [root, g] = rootFor(w, h);
  part('ptPen', ptPen, 3, g);
  const tz = part('ptToads', ptToads, 3, g);
  const pose = (t) => { const k = 1 + 0.05 * Math.sin(t * 2.7); tz.scale.set(k, 1 + 0.08 * Math.sin(t * 2.7), k); };
  return finish(root, { pose });
}

// ---------- the apothecary's leech wagon, 3 x 1: shelves of leech jars under a green tilt, on four wheels ----------
function leechWagon(g) {
  const L = 2.3, B = 0.78, y0 = 0.5;
  wheelAt(g, -0.75, -0.42, 0.34, rgb(0x2a4a3a), CREAM, 1); wheelAt(g, -0.75, 0.42, 0.34, rgb(0x2a4a3a), CREAM, 2);
  wheelAt(g, 0.7, -0.42, 0.28, rgb(0x2a4a3a), CREAM, 3); wheelAt(g, 0.7, 0.42, 0.28, rgb(0x2a4a3a), CREAM, 4);
  g.surf(K_WOOD, 0.88); g.in(M(0, y0, 0), () => g.cbox(L, 0.1, B, 0.015, woodTint(WOOD_D, 3)));
  // the van: closed back and ends, the long side open on shelves toward +Z
  g.in(M(0, y0 + 0.55, -B / 2 + 0.03), () => g.cbox(L, 1.0, 0.05, 0.01, (x, y, z) => mul(rgb(0x2a4a3a), 0.75 + 0.3 * noise3(x * 3, y * 18, z * 3))));
  for (const s of [-1, 1]) g.in(M(s * L / 2, y0 + 0.55, 0), () => g.cbox(0.05, 1.0, B, 0.01, woodTint(rgb(0x2a4a3a), s)));
  for (const y of [0.15, 0.48, 0.8]) g.in(M(0, y0 + y, -0.12), () => g.cbox(L - 0.1, 0.03, 0.46, 0.006, woodTint(WOOD_L, y)));
  // the green tilt over it, a scalloped edge
  drumTilt(g, L + 0.1, B / 2 + 0.1, y0 + 1.05, 0.32, [rgb(0x3a6a3a), rgb(0xd8d0a0)], 191);
  // jars of leeches on the shelves, glowing a little
  const nj = fine() ? 7 : fine(2) ? 4 : 2;
  for (const [k, y] of [[0, 0.17], [1, 0.5], [2, 0.82]]) for (let i = 0; i < nj; i++) {
    const x = -L / 2 + 0.2 + (i * (L - 0.4)) / Math.max(1, nj - 1);
    g.in(M(x, y0 + y, -0.05 + 0.05 * ((i + k) % 2)), () => { jar(g, 0.08, 0.22, mix(SLIME, MURK, 0.4), 0.3); if (fine()) { g.surf(K_PLAIN, 0.3); for (let q = 0; q < 2; q++) g.tube([[-0.04, 0.06 + q * 0.07, 0.01], [0, 0.1 + q * 0.06, 0.05], [0.04, 0.07 + q * 0.07, 0.02]], 0.012, 3, [0.08, 0.05, 0.05], true); } });
  }
  // the shafts down on the ground, a lantern, the hanging sign of the leech
  for (const s of [-1, 1]) g.beamTo([L / 2, y0 - 0.05, s * 0.28], [L / 2 + 0.8, 0.05, s * 0.32], 0.05, 0.05, 0.008, woodTint(WOOD, s));
  if (fine(2)) { g.in(M(-L / 2 - 0.05, y0 + 1.0, 0.3), () => bracketLamp(g, 0.6, [0.6, 1.0, 0.4])); g.in(M(L / 2 + 0.04, y0 + 0.8, 0.0, 0, 90, 0), () => { sign(g, 0.5, 0.3, 193, { col: CREAM, edge: rgb(0x2a4a3a) }); g.surf(K_PLAIN, 0.4); g.tube([[-0.15, 0, 0.03], [0, 0.05, 0.04], [0.15, -0.02, 0.03]], 0.03, 5, [0.1, 0.06, 0.05], true); }); }
  drips(g, [-1.15, 0.5, 0.39], [1.15, 0.5, 0.39], 10, 0.25, 194);
  flies(g, 0, 1.3, 0.3, 14, 0.5, 195);
  g.in(M(0, 1.92, 0), () => daemonHead(g, 0.3, 196));
}
/** a half-barrel tilt (canvas roof) L long over half-width b, its foot at y, rising rise, in alternating colours */
function drumTilt(g, L, b, y, rise, cols, seed) {
  const n = stripes(8);
  g.surf(K_CLOTH, 0.9);
  for (let i = 0; i < n; i++) g.sheet(2, fine(2) ? 6 : 3, (u, v) => { const x = -L / 2 + ((i + u) / n) * L, a = Math.PI * v; return [x, y + Math.sin(a) * rise, -Math.cos(a) * b]; }, (x, yy, z) => rotten(cols[i % cols.length], x, yy, z, seed + i, 0.6));
  if (fine(2)) for (const s of [-1, 1]) valanceLine(g, [-L / 2, y, s * b], [L / 2, y, s * b], n, 0.07, [cols[1], cols[0]], seed + 10 + s);
}

// ---------- the candied-grub stall, 2 x 1: skewers of glossy grubs, a copper pan of syrup ----------
function candiedGrubs(g) {
  booth(g, 0.74, 0.3, -0.3, { cols: [rgb(0xd8862a), rgb(0x6a2a5e)], wall: [rgb(0x6a4a2a), rgb(0x5a3a22), rgb(0x7a5432)], seed: 201, signCol: rgb(0xf0c060) });
  const ns = fine() ? 6 : fine(2) ? 3 : 1;
  for (let i = 0; i < ns; i++) g.in(M(-0.55 + i * 0.22, 0.6, 0.15, -15, 0, 0), () => {
    g.surf(K_WOOD, 0.8); g.cyl(0.006, 0.006, 0.35, 3, BONE_OLD, false, true);
    g.surf(K_PLAIN, 0.15, 0.1, 0.2); for (let k = 0; k < 3; k++) g.in(M(0, 0.18 + k * 0.055, 0), () => g.add(new THREE.SphereGeometry(0.03, 6, 4).scale(1, 0.8, 1.6), mix(rgb(0xd88a2a), TOFFEE, 0.3 * k)));
  });
  g.surf(K_PLAIN, 0.35, 0.9); g.in(M(0.45, 0.55, 0.05), () => g.lathe([[0, 0], [0.16, 0.01], [0.2, 0.08], [0.21, 0.09]], nq(12), COPPER));
  g.surf(K_PLAIN, 0.2, 0.1, 0.3); g.in(M(0.45, 0.6, 0.05), () => g.cyl(0.17, 0.17, 0.01, nq(12), rgb(0xd8862a), false, true));
  if (fine(2)) g.in(M(-0.3, 0.9, -0.2), () => jar(g, 0.08, 0.24, rgb(0xd8c8a0)));
}

// ---------- the goldfish toss, 2 x 2: little bowls on a table, a cracked bowl, or the giant fishbowl with its glass ----------
function gfTable(g) {
  // a round table on a striped skirt
  g.in(M(0, 0, 0), () => drum(g, stripes(14), (v) => [0.78, v * 0.55], STRIPES, 211, { nv: 1 }));
  g.surf(K_WOOD, 0.85); g.in(M(0, 0.55, 0), () => g.cyl(0.84, 0.84, 0.05, nq(20), woodTint(WOOD_L, 3), true, true));
}
function gfSmall(g) {
  gfTable(g);
  for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU, r = i === 6 ? 0 : 0.5; g.in(M(Math.cos(a) * r * (i === 6 ? 0 : 1), 0.6, Math.sin(a) * r * (i === 6 ? 0 : 1)), () => { waterDisc(g, 0.1, 0.1, mix(TEAL, SLIME, 0.3), i, 0.1); if (fine(2)) { g.surf(K_PLAIN, 0.4, 0.1, 0.15); g.in(M(0.02, 0.09, 0), () => g.add(new THREE.SphereGeometry(0.035, 6, 4).scale(1.5, 0.8, 0.6), [rgb(0xe8802a), PUS, PINK][i % 3])); } }); }
  if (fine(2)) for (let k = 0; k < 4; k++) { g.surf(K_CLOTH, 0.9); g.in(M(0.62, 0.6 + k * 0.012, 0.5), () => g.add(new THREE.TorusGeometry(0.07, 0.012, 3, 10).rotateX(Math.PI / 2), [RED, YEL, CREAM, PURP][k])); }
}
function gfSmallGlass(g) { for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU, r = i === 6 ? 0 : 0.5; g.in(M(Math.cos(a) * r, 0.58, Math.sin(a) * r), () => bowlGlass(g, 0.12, 0.2, { seg: 10 })); } }
function gfCracked(g) {
  pad(g, 1.9, 1.9, 0.03, DIRT, 213, { inset: 0.04 });
  g.in(M(0, 0, 0), () => { g.surf(K_STONE, 0.9); g.cyl(0.6, 0.66, 0.3, nq(16), rgb(0x8a8478), false, true); });
  g.in(M(0, 0.3, 0), () => waterDisc(g, 0.5, 0.35, mix(MURK, TEAL, 0.4), 5, 0.1));
  // the leak: a puddle and a crab or two
  g.in(M(0.55, 0.01, 0.55), () => waterDisc(g, 0.4, 0, mix(MURK, TEAL, 0.4), 7, 0.05));
  for (const [x, z, ry] of [[0.6, 0.7, 30], [-0.65, 0.45, -50]]) g.in(M(x, 0.02, z, 0, ry, 0), () => { g.surf(K_PLAIN, 0.5); g.add(new THREE.SphereGeometry(0.09, nq(8), nq(5)).scale(1.3, 0.45, 1), rgb(0x9a3a2a)); if (fine(2)) for (const e of [-1, 1]) g.tube([[e * 0.08, 0.02, 0.06], [e * 0.16, 0.05, 0.14], [e * 0.12, 0.04, 0.2]], 0.018, 4, rgb(0x9a3a2a), true); });
  g.in(M(-0.7, 0, -0.7), () => { post(g, 0, 0, 1.0, 0.025, WOOD); g.in(M(0, 0.9, 0.03, -5, 0, 0), () => sign(g, 0.42, 0.24, 215, { col: CREAM, edge: TEAL })); });
}
function gfCrackedGlass(g) { g.in(M(0, 0.3, 0), () => bowlGlass(g, 0.62, 0.9, { tint: rgb(0xa8c0b0) })); }
function gfCracks(g, r, h, y0) {
  g.surf(K_PLAIN, 0.3, 0.1, 0.25);
  for (let k = 0; k < 6; k++) { const a = k * 1.05 + 0.3, pts = []; let yy = h * (0.3 + 0.1 * (k % 3)); for (let q = 0; q < 5; q++) { const aa = a + (q - 2) * 0.07 * (k % 2 ? 1 : -1), rr = r * (0.97 + 0.03 * Math.sin(yy * 3)); pts.push([Math.cos(aa) * rr * 1.01, y0 + yy, Math.sin(aa) * rr * 1.01]); yy += h * 0.09 * (q % 2 ? 1 : -0.4) + 0.06; } g.tube(pts, 0.006, 3, [0.9, 0.95, 0.95], false); }
}
const GD = { r: 0.95, h: 1.75, y0: 0.32 };
function gfDeep(g) {
  // a low stone plinth and the bowl's water: murk with a great maw-fish turning in it
  g.surf(K_STONE, 0.9); g.lathe([[0.75, 0], [0.8, 0.05], [0.8, 0.22], [0.72, GD.y0], [0, GD.y0]], nq(18), stoneTint(rgb(0x7a7468), 3));
  g.in(M(0.95, 0, 0.75), () => { post(g, 0, 0, 1.3, 0.03, WOOD); g.in(M(0, 1.2, 0.03, -5, 0, 0), () => sign(g, 0.5, 0.3, 217, { col: CREAM, edge: NAVY, rows: 2 })); });
  g.in(M(0.95, 1.48, 0.75), () => daemonHead(g, 0.22, 218));
}
/** the deep bowl's water and the great maw-fish turning in it (murky, half see-through) */
function gfDeepWater(g) {
  g.surf(K_PLAIN, 0.2, 0.1, 0.08);
  g.in(M(0, GD.y0, 0), () => g.lathe([[GD.r * 0.42, 0.02], [GD.r * 0.82, GD.h * 0.12], [GD.r * 0.97, GD.h * 0.45], [GD.r * 0.89, GD.h * 0.72], [GD.r * 0.62, GD.h * 0.74], [0, GD.h * 0.74]], nq(20), (x, y, z) => mix(mix(MURK, TEAL, 0.35), rgb(0x203018), smooth(0.4, -0.2, y))));
  g.surf(K_PLAIN, 0.4, 0.1, 0.2);
  if (fine(2)) g.in(M(0.2, GD.y0 + 0.75, 0.1, 0, 30, 0), () => { g.add(new THREE.SphereGeometry(0.32, nq(10), nq(7)).scale(1.4, 0.8, 0.7), rgb(0x6a5a3a)); g.surf(K_PLAIN, 0.3, 0, 0.9); for (const e of [-1, 1]) ball(g, 0.3, 0.1, e * 0.13, 0.05, PUS, 5); g.surf(K_PLAIN, 0.6); g.in(M(0.42, -0.05, 0), () => g.add(new THREE.SphereGeometry(0.14, nq(8), nq(5)).scale(0.4, 1, 1.2), VOID)); });
}
function gfDeepGlass(g) { g.in(M(0, GD.y0, 0), () => bowlGlass(g, GD.r, GD.h, { seg: 24 })); }
function gfDeepCracks(g) { gfCracks(g, GD.r, GD.h * 0.8, GD.y0); }
function gfShards(g) { const rnd = rng(219); g.surf(K_PLAIN, 0.1, 0.3, 0.1); for (let i = 0; i < (fine() ? 26 : 12); i++) { const a = rnd() * TAU, d = 0.9 + rnd() * 0.5; g.in(M(Math.cos(a) * d, 0.02, Math.sin(a) * d, rnd() * 40, rnd() * 360, rnd() * 40), () => prism(g, [[0, 0], [0.12 * rnd() + 0.05, 0.02], [0.04, 0.14 * rnd() + 0.04]], 0.008, rgb(0xb8d8d0), [0.04, 0.04])); } g.in(M(0, 0.015, 0), () => waterDisc(g, 1.45, 0, mix(MURK, TEAL, 0.3), 9, 0.05)); }
function goldfishBowl(def, w, h) {
  const [root, g] = rootFor(w, h);
  const V = {
    small: [part('gfSmall', gfSmall, 3, g), glassPart('gfSmallGlass', gfSmallGlass, g)],
    cracked: [part('gfCracked', gfCracked, 3, g), glassPart('gfCrackedGlass', gfCrackedGlass, g), part('gfCrackedCracks', (q) => gfCracks(q, 0.62, 0.7, 0.3), 2, g)],
    deep: [part('gfDeep', gfDeep, 3, g), glassPart('gfDeepGlass', gfDeepGlass, g), waterPart('gfDeepWater', gfDeepWater, g)],
  };
  const cracks = part('gfDeepCracks', gfDeepCracks, 2, g), shards = part('gfShards', gfShards, 2, g);
  const caps = [0, 1, 2].map((k) => { const m = part('captive', captive, 3, g); m.position.set(-0.3 + k * 0.3, GD.y0 + 0.4 + 0.15 * k, -0.1 + 0.15 * k); m.rotation.set(0.6 * k, k, 0.4); m.visible = false; return m; });
  let kind = 'small', held = false, smashedAt = -1e9;
  const show = () => { for (const [k, ms] of Object.entries(V)) for (const m of ms) m.visible = k === kind; cracks.visible = false; shards.visible = false; };
  show();
  return finish(root, {
    tall: GD.y0 + GD.h,
    setup: (c) => { kind = V[c.s && c.s.bowl] ? c.s.bowl : 'small'; show(); },
    anim: (c) => {
      if (kind !== 'deep') return;
      const S = c.S, deepHere = S.deepSi === undefined || S.deepSi === c.si, gl = deepHere ? S.glass : null;
      if (held && !gl) smashedAt = c.tick;
      held = !!gl;
      const broken = c.tick - smashedAt < 400;
      V.deep[1].visible = !broken; V.deep[2].visible = !broken; shards.visible = broken;
      cracks.visible = !!gl && gl.hp < gl.max * 0.7;
      caps.forEach((m, k) => { m.visible = !!gl; if (gl) m.position.y = GD.y0 + 0.4 + 0.15 * k + Math.sin(c.t * 1.3 + k) * 0.06; });
    },
  });
}

// ---------- the Pox-Striker, 1 x 1: a tall post marked to the bell, the puck on its rails, a mallet ----------
const PX = { H: 2.6, y0: 0.32 };
function pxPost(g) {
  g.surf(K_WOOD, 0.9); g.in(M(0, 0.05, 0), () => g.cbox(0.8, 0.1, 0.8, 0.015, woodTint(WOOD_L, 1)));
  g.in(M(0, 0.1 + PX.H / 2, -0.12), () => g.cbox(0.2, PX.H, 0.12, 0.015, rotCol(RED, 3, 0.5)));
  g.surf(K_PLAIN, 0.45, 0.85); for (const s of [-1, 1]) g.in(M(s * 0.055, 0.1 + PX.H / 2, -0.05), () => g.cbox(0.015, PX.H - 0.1, 0.02, 0.004, STEEL));
  // the scale: rungs up the face, the top ones gilt, and painted pox-faces between
  g.surf(K_PLAIN, 0.7);
  const nr = fine(2) ? 15 : 6;
  for (let i = 0; i < nr; i++) { const y = PX.y0 + 0.08 + (i * (PX.H - 0.5)) / nr, wd = i % 3 === 2 ? 0.04 : 0.025; g.flat([[-0.1, y - 0.012, -0.058], [-0.1 + wd, y - 0.012, -0.058], [-0.1 + wd, y + 0.012, -0.058], [-0.1, y + 0.012, -0.058]], i > nr * 0.75 ? YEL : CREAM); }
  if (fine()) for (let i = 0; i < 3; i++) { g.surf(K_PLAIN, 0.6); g.in(M(0.07, 0.7 + i * 0.6, -0.055), () => { g.add(new THREE.SphereGeometry(0.035, 6, 4).scale(1, 1, 0.3), FLESH); for (let k = 0; k < 3; k++) ball(g, -0.015 + k * 0.015, 0.01 * (k % 2), 0.01, 0.008, PUS, 3); }); }
  // the head piece and its sign
  g.surf(K_WOOD, 0.85); g.in(M(0, PX.H + 0.12, -0.1), () => g.cbox(0.44, 0.08, 0.2, 0.012, woodTint(rgb(0x5a2a22), 2)));
  g.in(M(0, PX.H + 0.48, -0.16), () => sign(g, 0.62, 0.36, 231, { col: mix(PUS, CREAM, 0.4), edge: RED, ink: [RED, INK], rows: 2 }));
  bulbs(g, [-0.29, PX.H + 0.7, -0.14], [0.29, PX.H + 0.7, -0.14], fine() ? 7 : 4);
  // the strike pad, and the mallet leaning on the post
  g.surf(K_WOOD, 0.85); g.in(M(0, 0.15, 0.18, 8, 0, 0), () => g.cbox(0.26, 0.06, 0.26, 0.01, rotCol(mul(RED, 0.7), 5)));
  const a = [0.3, 0.1, 0.32], b = [0.14, 1.1, 0.04];
  g.beamTo(a, b, 0.055, 0.055, 0.01, woodTint(mix(WOOD_L, CREAM, 0.3), 9));
  const f = along(a, b);
  g.in(f.m.clone().multiply(M(f.L / 2 + 0.06, 0, 0, 90, 0, 0)), () => { g.in(M(0, -0.15, 0), () => g.cyl(0.08, 0.08, 0.3, nq(10), woodTint(WOOD, 4), true, true)); });
  g.in(M(0, PX.H + 0.82, -0.16), () => daemonHead(g, 0.3, 232, { pair: true }));
  flies(g, 0, 0.5, 0.2, 8, 0.2, 233);
}
function pxPuck(g) { g.surf(K_PLAIN, 0.4, 0.85); g.cbox(0.15, 0.09, 0.07, 0.015, mix(IRON, RUST, 0.25)); g.surf(K_PLAIN, 0.3, 0, 0.9); g.in(M(0, 0, 0.036), () => g.cbox(0.06, 0.03, 0.004, 0.002, BULBS[0])); }
function pxBell(g) { g.surf(K_PLAIN, 0.3, 0.92); g.lathe([[0, 0.26], [0.045, 0.255], [0.08, 0.22], [0.1, 0.12], [0.125, 0.03], [0.145, 0.0], [0.11, 0.0], [0.09, 0.05], [0, 0.07]], nq(14), BRASS); }
function poxStriker(def, w, h) {
  const [root, g] = rootFor(w, h);
  part('pxPost', pxPost, 3, g);
  const puck = part('pxPuck', pxPuck, 3, g); puck.position.set(0, PX.y0, -0.02);
  const bell = part('pxBell', pxBell, 3, g); bell.position.set(0, PX.H + 0.16, 0.02);
  let lastP = null, lastR = null, hitAt = -1e9, peak = 0, rang = false;
  return finish(root, {
    tall: PX.H + 0.8,
    anim: (c) => {
      const S = c.S, p = S.puck ?? 0, r = S.rungAt ?? -99;
      if (lastP !== null && (p !== lastP || r !== lastR)) { hitAt = c.tick; peak = r !== lastR ? 1 : p; rang = r !== lastR; }
      lastP = p; lastR = r;
      // the puck flies up its rails to the height of the blow and drops back; a full blow rings the bell
      const k = (c.tick - hitAt) * 0.5, up = k < 1 ? ease(k) : k < 2.6 ? 1 - ease((k - 1) / 1.6) : 0;
      puck.position.y = PX.y0 + up * peak * (PX.H - PX.y0 - 0.05);
      const rk = c.tick - hitAt - 2;
      bell.rotation.z = rang && rk > 0 && rk < 30 ? Math.sin(rk * 1.6) * 0.35 * (1 - rk / 30) : 0;
    },
  });
}

// ---------- the silk-walk rigging, 1 x 1: a slender mast on a landing, its yard, silks and a rope ladder ----------
function srMast(g) {
  g.surf(K_WOOD, 0.85); g.in(M(0, 0.04, 0), () => g.cbox(0.6, 0.08, 0.6, 0.012, woodTint(WOOD_D, 3)));
  bandPole(g, 0, 0, 2.7, 0.05, [CREAM, PURP], 0.3, 0.08);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.78; g.beamTo([0, 0.6, 0], [Math.cos(a) * 0.3, 0.08, Math.sin(a) * 0.3], 0.03, 0.03, 0.005, woodTint(WOOD, i)); }
  g.surf(K_WOOD, 0.85); g.in(M(0, 2.6, 0), () => g.cbox(1.0, 0.05, 0.05, 0.01, woodTint(WOOD_D, 4)));
  g.in(M(0, 2.2, 0), () => g.cyl(0.32, 0.32, 0.04, nq(12), woodTint(WOOD_L, 5), true, true));
  knob(g, 0, 2.82, 0, 0.05);
  // the rope ladder up the mast
  if (fine(2)) { g.surf(K_CLOTH, 0.9); for (const s of [-1, 1]) g.tube([[s * 0.1, 0.1, 0.12], [s * 0.1, 2.2, 0.08]], 0.008, 3, rgb(0xd8d0c0), false); for (let i = 1; i < 10; i++) g.in(M(0, 0.1 + i * 0.21, 0.115 - i * 0.004), () => g.cbox(0.2, 0.012, 0.012, 0.003, woodTint(WOOD_L, i))); }
}
function srSilks(g) { for (const [x, c] of [[-0.42, PINK], [0.42, PURP]]) g.in(M(x, 0, 0), () => rag(g, 0.12, 2.0, c, x * 10, 0.08)); }
function silkRafter(def, w, h) {
  const [root, g] = rootFor(w, h);
  part('srMast', srMast, 3, g);
  const silk = part('srSilks', srSilks, 3, g); silk.position.y = 2.58;
  const pose = (t) => { silk.rotation.x = Math.sin(t * 0.9) * 0.08; silk.rotation.z = Math.sin(t * 0.7 + 1) * 0.04; };
  return finish(root, { pose, tall: 2.9 });
}

// ---------- the cannon-catch net, 3 x 2: a net slung between four striped poles ----------
function cnPoles(g) {
  for (const [x, z] of [[-1.35, -0.85], [1.35, -0.85], [-1.35, 0.85], [1.35, 0.85]]) { bandPole(g, x, z, 1.25, 0.05, STRIPES, 0.25); knob(g, x, 1.28, z, 0.06); for (const s of [-1, 1]) rope(g, [[x, 1.2, z], [x + Math.sign(x) * 0.25, 0.6, z + s * 0.08], [x + Math.sign(x) * 0.4, 0.03, z + s * 0.15]], 0.008, rgb(0xb89c68), 3); }
  g.surf(K_WOOD, 0.85); for (const s of [-1, 1]) { g.beamTo([-1.35, 1.0, s * 0.85], [1.35, 1.0, s * 0.85], 0.05, 0.05, 0.008, woodTint(RED, s)); g.beamTo([s * 1.35, 1.0, -0.85], [s * 1.35, 1.0, 0.85], 0.05, 0.05, 0.008, woodTint(RED, s + 2)); }
}
function cnNet(g) {
  const n = fine() ? 12 : fine(2) ? 7 : 4, sag = (x, z) => 0.38 * (1 - (x / 1.35) ** 2) * (1 - (z / 0.85) ** 2);
  g.surf(K_CLOTH, 0.95);
  for (let i = 0; i <= n; i++) { const t = i / n, a = [], b = []; for (let k = 0; k <= n; k++) { const s = k / n, x = lerp(-1.35, 1.35, t), z = lerp(-0.85, 0.85, s), x2 = lerp(-1.35, 1.35, s), z2 = lerp(-0.85, 0.85, t); a.push([x, -sag(x, z), z]); b.push([x2, -sag(x2, z2), z2]); } g.tube(a, 0.008, 3, rgb(0xc8b48a), false); g.tube(b, 0.008, 3, rgb(0xc8b48a), false); }
}
function catchNet(def, w, h) {
  const [root, g] = rootFor(w, h);
  part('cnPoles', cnPoles, 3, g);
  const net = part('cnNet', cnNet, 3, g); net.position.y = 1.0;
  let last = -1, at = -1e9;
  return finish(root, { anim: (c) => { const n = (c.S.strikes || [0, 0]).reduce((a, b) => a + b, 0); if (n !== last) { if (last >= 0) at = c.tick; last = n; } const k = c.tick - at; net.scale.y = k < 40 ? 1 + Math.sin(k * 0.6) * 1.2 * (1 - k / 40) : 1; } });
}

// ---------- the Popcorn-Lung stand, 2 x 1: a red cart with a glass case of popcorn, the kettle over it ----------
function pcCart(g) {
  wheelAt(g, -0.5, -0.32, 0.25, RED, CREAM, 1); wheelAt(g, -0.5, 0.32, 0.25, RED, CREAM, 2); wheelAt(g, 0.5, -0.32, 0.25, RED, CREAM, 3); wheelAt(g, 0.5, 0.32, 0.25, RED, CREAM, 4);
  g.surf(K_WOOD, 0.85); g.in(M(0, 0.5, 0), () => g.cbox(1.3, 0.36, 0.6, 0.02, (x, y, z) => (Math.floor((x + 2) / 0.13) % 2 ? RED : CREAM)));
  g.in(M(0, 0.69, 0), () => g.cbox(1.36, 0.04, 0.66, 0.01, woodTint(rgb(0x6a1a14), 3)));
  // the case's frame, the heap of popcorn inside it
  g.surf(K_PLAIN, 0.4, 0.85); for (const [x, z] of [[-0.6, -0.27], [0.6, -0.27], [-0.6, 0.27], [0.6, 0.27]]) g.in(M(x, 1.08, z), () => g.cbox(0.04, 0.78, 0.04, 0.008, GILT));
  g.in(M(0, 1.47, 0), () => g.cbox(1.26, 0.04, 0.6, 0.01, GILT));
  g.surf(K_PLAIN, 0.8, 0, 0.05);
  g.in(M(0, 0.72, 0), () => g.sheet(nq(16), nq(6), (u, v) => { const x = (u - 0.5) * 1.15, z = (v - 0.5) * 0.5; return [x, 0.1 + 0.18 * (1 - (2 * u - 1) ** 2) * (1 - (2 * v - 1) ** 2) + 0.02 * noise3(x * 20, 1, z * 20), z]; }, (x, y, z) => (hash1(Math.round(x * 60), Math.round(z * 60)) > 0.85 ? mix(POP, SLIME, 0.4) : mul(POP, 0.85 + 0.2 * hash1(Math.round(x * 50), Math.round(z * 50), 3)))));
  // the domed roof, its sign, and paper cones
  drumTilt(g, 1.42, 0.38, 1.49, 0.2, [RED, CREAM], 241);
  g.in(M(0, 1.92, 0.08, -10, 0, 0), () => sign(g, 0.9, 0.24, 243, { col: YEL, edge: RED }));
  bulbs(g, [-0.42, 2.06, 0.08], [0.42, 2.06, 0.08], fine() ? 7 : 4);
  if (fine(2)) for (let i = 0; i < 4; i++) g.in(M(0.75, 0.72, -0.2 + i * 0.13, 0, 0, -10), () => { g.surf(K_PLAIN, 0.8); g.cyl(0.0, 0.05, 0.16, 6, i % 2 ? RED : CREAM, false, false); });
  // the bellows like a pair of lungs at the side, wheezing the kernels in
  if (fine()) g.in(M(-0.7, 0.85, 0), () => { g.surf(K_PLAIN, 0.6, 0.05); for (const s of [-1, 1]) g.in(M(0, 0, s * 0.1), () => g.add(new THREE.SphereGeometry(0.1, 8, 6).scale(0.5, 1.2, 0.8), mix(PINK, ROT, 0.3))); });
  g.in(M(0, 2.24, 0.08), () => daemonHead(g, 0.28, 244, { hood: true }));
  flies(g, 0.7, 0.9, 0, 12, 0.3, 245);
}
function pcCase(g) { g.surf(K_PLAIN, 0.05, 0.2); g.in(M(0, 1.08, 0), () => g.cbox(1.2, 0.74, 0.54, 0.01, rgb(0xd0e0e0))); }
function pcKettle(g) { g.surf(K_PLAIN, 0.3, 0.92); g.lathe([[0, -0.1], [0.12, -0.08], [0.15, 0], [0.13, 0.06], [0.1, 0.07], [0, 0.07]], nq(12), BRASS); g.tube([[0, 0.07, 0], [0, 0.22, 0]], 0.01, 4, BRASS, false); }
function pcPops(g) { g.surf(K_PLAIN, 0.8); for (let i = 0; i < 9; i++) ball(g, Math.cos(i * 2.4) * 0.15 * hash1(i, 2), 0.05 + 0.12 * hash1(i, 5), Math.sin(i * 2.4) * 0.1 * hash1(i, 7), 0.018, POP, 4); }
function popcornStand(def, w, h) {
  const [root, g] = rootFor(w, h);
  part('pcCart', pcCart, 3, g);
  const kettle = part('pcKettle', pcKettle, 3, g); kettle.position.set(0.15, 1.3, 0);
  const pops = part('pcPops', pcPops, 2, g); pops.position.set(0.15, 1.22, 0);
  glassPart('pcCase', pcCase, g);
  let busy = 0;
  const pose = (t) => { kettle.rotation.z = -0.15 - busy * (0.5 + 0.2 * Math.sin(t * 6)); pops.rotation.y = t * 4; pops.scale.setScalar(0.6 + 0.4 * Math.abs(Math.sin(t * 9))); pops.visible = busy > 0.1; };
  return finish(root, { pose, anim: (c) => { const on = since(c, c.S.lastAt) < 80; busy += ((on ? 1 : 0.15) - busy) * Math.min(1, c.dt * 2); } });
}

// ---------- Festerglut's vat, 2 x 2: a riveted vat of glowing pus-brew, pipes into it, leeches over its lip ----------
function fvVat(g) {
  pad(g, 1.9, 1.9, 0.04, mix(DIRT, ROT_D, 0.5), 251, { inset: 0.04 });
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.78; g.surf(K_PLAIN, 0.5, 0.8); g.tube([[Math.cos(a) * 0.55, 0.35, Math.sin(a) * 0.55], [Math.cos(a) * 0.78, 0.0, Math.sin(a) * 0.78]], 0.07, 6, mix(IRON, RUST, 0.4), true); }
  g.surf(K_PLAIN, 0.55, 0.8);
  const iron = (x, y, z) => mix(mix(IRON, RUST, 0.3 + 0.5 * noise3(x * 3, y * 3, z * 3)), ROT_D, 0.4 * smooth(0.6, 0.2, y));
  g.lathe([[0.5, 0.25], [0.78, 0.35], [0.86, 0.6], [0.88, 1.35], [0.84, 1.52], [0.92, 1.56], [0.92, 1.62], [0.8, 1.62], [0.78, 1.5], [0.72, 1.0]], nq(24), iron);
  if (fine(2)) { g.surf(K_PLAIN, 0.4, 0.85); for (const y of [0.6, 1.0, 1.35]) { g.lathe([[0.885, y - 0.03], [0.905, y], [0.885, y + 0.03]], nq(24), mix(IRON, RUST, 0.5)); if (fine()) for (let k = 0; k < 16; k++) { const a = (k / 16) * TAU; g.in(M(Math.cos(a) * 0.9, y, Math.sin(a) * 0.9, 0, 90 - a / DEG, 0), () => g.stud(0.016, IRON, 4)); } } }
  // the pipes running in, a valve wheel, a ladder up the side
  g.surf(K_PLAIN, 0.4, 0.85);
  g.tube([[-0.95, 0.05, -0.5], [-0.95, 1.2, -0.5], [-0.9, 1.75, -0.3], [-0.55, 1.75, -0.2], [-0.45, 1.5, -0.18]], 0.06, nq(8), COPPER, true);
  if (fine(2)) g.in(M(-0.95, 0.9, -0.5, 0, 90, 0), () => cartWheel(g, 0.12, 5, RED, IRON, 3));
  if (fine(2)) { g.surf(K_WOOD, 0.85); for (const s of [-1, 1]) g.beamTo([0.95, 0, s * 0.16 + 0.3], [0.86, 1.62, s * 0.16 + 0.3], 0.035, 0.035, 0.006, woodTint(WOOD, s)); for (let i = 1; i < 8; i++) g.in(M(0.95 - i * 0.012, i * 0.2, 0.3), () => g.cbox(0.03, 0.025, 0.32, 0.004, woodTint(WOOD, i))); }
  // fat leeches slung over the lip
  g.surf(K_PLAIN, 0.3, 0.05, 0.05);
  for (let i = 0; i < (fine() ? 5 : fine(2) ? 3 : 1); i++) { const a = i * 1.3 + 0.4; g.tube([[Math.cos(a) * 0.7, 1.55, Math.sin(a) * 0.7], [Math.cos(a) * 0.93, 1.66, Math.sin(a) * 0.93], [Math.cos(a) * 0.97, 1.3, Math.sin(a) * 0.97], [Math.cos(a) * 0.95, 1.05 - 0.1 * (i % 2), Math.sin(a) * 0.95]], [0.03, 0.05, 0.05, 0.02], 6, mix(rgb(0x2a1a1a), BLOOD, 0.4), true); }
  flies(g, 0, 1.9, 0, 20, 0.6, 252);
  bilePuddle(g, 0.5, 0.7, 0.35, 253);
}
function fvBrew(g) {
  waterDisc(g, 0.8, 0, mix(SLIME, PUS, 0.45), 7, 0.9);
  if (fine(2)) { g.surf(K_PLAIN, 0.3, 0, 0.8); for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.12 + 0.55 * hash1(i, 3); ball(g, Math.cos(a) * r, 0.01, Math.sin(a) * r, 0.04 + 0.05 * hash1(i, 8), mix(SLIME, PUS, 0.6), 6); } }
}
function fvFumes(g) { plume(g, 1.0, mix(SLIME, CREAM, 0.5), 5, 0.3); }
function festerVat(def, w, h) {
  const [root, g] = rootFor(w, h);
  part('fvVat', fvVat, 3, g);
  const brew = part('fvBrew', fvBrew, 3, g); brew.position.y = 1.47;
  const fumes = part('fvFumes', fvFumes, 2, g);
  const pose = (t) => { brew.position.y = 1.47 + 0.02 * Math.sin(t * 1.9); brew.rotation.y = -t * 0.12; const k = (t * 0.3) % 1; fumes.position.y = 1.5 + k * 0.8; fumes.scale.setScalar(0.4 + k * 0.8); fumes.visible = k < 0.9; };
  pose(0);
  return finish(root, { pose, tall: 2.0 });
}

// =====================================================================================================
// The carnival's guns (weapons: the turret turns with the gun's aim, its barrel along +X)
// =====================================================================================================
function gun(base, top, ty, muzzle) {
  const root = new THREE.Group(), t = new THREE.Group();
  part(base[0], base[1], 3, root);
  t.position.y = ty; root.add(t);
  part(top[0], top[1], 3, t);
  root.userData.turret = t;
  return finish(root, { muzzle });
}
// the Gallery's turret: a brass blunderbuss with a drum on a swivel over a striped cask and sandbags
function gtBase(g) {
  g.in(M(0, 0, 0), () => { barrel(g, 0.28, 0.5, rgb(0x6a2a5e), 3); });
  g.surf(K_PLAIN, 0.45, 0.85); g.in(M(0, 0.5, 0), () => g.cyl(0.1, 0.12, 0.12, nq(10), IRON, false, true));
  for (let i = 0; i < (fine(2) ? 5 : 3); i++) { const a = (i / 5) * TAU + 0.3; g.in(M(Math.cos(a) * 0.38, 0, Math.sin(a) * 0.38, 0, -a / DEG + 90, 0), () => sack(g, 0.2, i, rgb(0xa89a70))); }
}
function gtTop(g) {
  g.surf(K_PLAIN, 0.45, 0.85); g.in(M(0, 0, 0), () => g.cbox(0.2, 0.12, 0.26, 0.02, IRON));
  for (const s of [-1, 1]) g.in(M(0, 0.1, s * 0.12), () => g.cbox(0.08, 0.16, 0.03, 0.01, IRON));
  g.surf(K_PLAIN, 0.3, 0.92);
  g.in(M(0.05, 0.16, 0, 0, 0, -90), () => g.lathe([[0.05, -0.3], [0.055, 0.0], [0.045, 0.3], [0.05, 0.55], [0.1, 0.68], [0.13, 0.72], [0.11, 0.72], [0.05, 0.64], [0, 0.6]], nq(12), BRASS));
  g.surf(K_PLAIN, 0.45, 0.85); g.in(M(0.05, 0.08, 0, 90, 0, 0), () => g.cyl(0.11, 0.11, 0.1, nq(12), mix(IRON, PURP, 0.2), true, true));
  g.surf(K_WOOD, 0.85); g.in(M(-0.38, 0.12, 0, 0, 0, 8), () => g.cbox(0.32, 0.09, 0.08, 0.015, woodTint(WOOD, 3)));
}
// the harpoon gun: a whaling gun on a banded post, its barbed iron run out, the line on a spool
function hgBase(g) {
  g.surf(K_WOOD, 0.85); g.in(M(0, 0.05, 0), () => g.cbox(0.86, 0.1, 0.86, 0.015, woodTint(WOOD_D, 3)));
  g.in(M(0, 0.1, 0), () => log(g, 0.14, 0.12, 0.62, 271, { bark: rgb(0x4a3a2a) }));
  g.surf(K_PLAIN, 0.5, 0.85); for (const y of [0.25, 0.6]) g.in(M(0, y, 0), () => g.lathe([[0.15, -0.025], [0.16, 0], [0.15, 0.025]], nq(10), mix(IRON, RUST, 0.4)));
  if (fine(2)) { g.in(M(0.3, 0.1, 0.28), () => coil(g, 0.16, 3)); g.in(M(-0.3, 0.1, -0.28), () => barrel(g, 0.14, 0.3, rgb(0x5a4a2a), 4)); }
}
function hgTop(g) {
  g.surf(K_PLAIN, 0.5, 0.85); g.in(M(0, 0, 0), () => g.cyl(0.12, 0.12, 0.08, nq(10), IRON, false, true));
  g.in(M(0, 0.14, 0), () => g.cbox(0.16, 0.14, 0.2, 0.02, IRON));
  g.in(M(0.05, 0.22, 0, 0, 0, -90), () => g.lathe([[0.07, -0.35], [0.075, 0], [0.06, 0.55], [0.07, 0.6], [0.04, 0.6]], nq(10), mix(IRON, RUST, 0.3)));
  // the harpoon: shaft and barbed head out of the muzzle
  g.surf(K_PLAIN, 0.4, 0.9); g.in(M(0.75, 0.22, 0, 0, 0, -90), () => g.cyl(0.018, 0.018, 0.4, 5, STEEL, false, false));
  g.in(M(1.15, 0.22, 0, 0, 0, -90), () => g.lathe([[0.018, 0], [0.06, 0.04], [0.02, 0.06], [0.045, 0.12], [0, 0.24]], 6, STEEL));
  g.surf(K_WOOD, 0.85); g.in(M(-0.45, 0.2, 0, 0, 0, 10), () => g.cbox(0.34, 0.1, 0.09, 0.015, woodTint(WOOD, 7)));
  if (fine(2)) { g.surf(K_PLAIN, 0.45, 0.85); g.in(M(-0.15, 0.22, 0.15, 90, 0, 0), () => g.cyl(0.09, 0.09, 0.06, nq(10), WOOD_L, true, true)); rope(g, [[-0.15, 0.3, 0.15], [0.4, 0.33, 0.06], [0.95, 0.25, 0.02]], 0.008, rgb(0xb89c68), 3); }
}
// the pus-mortar: a squat bulging tube cocked at the sky on a timber bed, sacks of glowing shells by it
function pmBase(g) {
  g.surf(K_WOOD, 0.85); g.in(M(0, 0.12, 0), () => g.cbox(0.8, 0.24, 0.7, 0.02, woodTint(WOOD_D, 3)));
  g.surf(K_PLAIN, 0.5, 0.8); for (const s of [-1, 1]) g.in(M(0, 0.3, s * 0.26), () => g.cbox(0.4, 0.16, 0.06, 0.012, IRON));
  for (let i = 0; i < (fine(2) ? 4 : 2); i++) { g.surf(K_PLAIN, 0.35, 0.05, 0.6); ball(g, -0.32 + (i % 2) * 0.12, 0.28 + Math.floor(i / 2) * 0.1, 0.32 - Math.floor(i / 2) * 0.05, 0.065, mix(SLIME, PUS, 0.4), 7); }
}
function pmTop(g) {
  g.surf(K_PLAIN, 0.5, 0.8);
  g.in(M(0, 0, 0, 0, 0, -48), () => {
    g.lathe([[0, -0.1], [0.16, -0.08], [0.22, 0.05], [0.2, 0.2], [0.15, 0.32], [0.17, 0.36], [0.17, 0.4], [0.13, 0.4], [0.12, 0.3], [0, 0.3]], nq(14), (x, y, z) => mix(mix(IRON, RUST, 0.35), ROT_D, 0.5 * smooth(0.4, 0.8, noise3(x * 5, y * 5, z * 5))));
    g.surf(K_PLAIN, 0.4, 0, 0.9); g.in(M(0, 0.3, 0), () => g.cyl(0.115, 0.115, 0.01, nq(12), mix(SLIME, PUS, 0.4), false, true));
    if (fine()) { g.surf(K_PLAIN, 0.3, 0.05, 0.4); for (let k = 0; k < 6; k++) { const a = k * 1.1; ball(g, Math.cos(a) * 0.2, 0.05 + 0.04 * k, Math.sin(a) * 0.2, 0.025, PUS, 4); } }
  });
  g.surf(K_PLAIN, 0.5, 0.85); g.in(M(0, 0, 0, 90, 0, 0), () => g.cyl(0.035, 0.035, 0.5, 6, IRON, true, true));
  flies(g, 0.2, 0.5, 0, 10, 0.25, 7);
}
// the harpoon bolter: a striped bolt-thrower on a tripod with a harpoon laid in its groove
function hbBase(g) {
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.5; g.surf(K_WOOD, 0.85); g.beamTo([0, 0.42, 0], [Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42], 0.05, 0.05, 0.008, woodTint(WOOD, i)); }
  g.surf(K_PLAIN, 0.45, 0.85); g.in(M(0, 0.38, 0), () => g.cyl(0.07, 0.08, 0.12, nq(8), IRON, false, true));
}
function hbTop(g) {
  g.surf(K_WOOD, 0.85); g.in(M(0.05, 0.02, 0), () => g.cbox(0.95, 0.08, 0.12, 0.015, (x) => (Math.floor((x + 2) / 0.12) % 2 ? RED : CREAM)));
  for (const s of [-1, 1]) g.tube([[0.35, 0.03, 0], [0.32, 0.05, s * 0.28], [0.22, 0.06, s * 0.45]], 0.025, 5, rgb(0x3a2a22), true);
  g.surf(K_CLOTH, 0.9); g.tube([[0.22, 0.06, -0.45], [-0.15, 0.08, 0], [0.22, 0.06, 0.45]], 0.008, 3, rgb(0xd8d0c0), false);
  g.surf(K_PLAIN, 0.4, 0.9); g.in(M(0.2, 0.09, 0, 0, 0, -90), () => g.cyl(0.015, 0.015, 0.75, 5, STEEL, false, false));
  g.in(M(0.6, 0.09, 0, 0, 0, -90), () => g.lathe([[0.015, 0], [0.05, 0.03], [0.018, 0.05], [0, 0.18]], 5, STEEL));
  g.surf(K_PLAIN, 0.45, 0.85); g.in(M(0, -0.04, 0), () => g.cyl(0.06, 0.06, 0.06, 8, IRON, false, true));
}
// the barker cannon: a jester-striped gun flaring to a barker's horn, on a red carriage with big wheels
function bcBase(g) {
  for (const s of [-1, 1]) wheelAt(g, 0, s * 0.34, 0.3, RED, YEL, s + 2);
  g.surf(K_WOOD, 0.85); g.beamTo([0.2, 0.3, 0], [-0.55, 0.05, 0], 0.12, 0.1, 0.015, woodTint(rgb(0x6a1a14), 3), 2);
  g.surf(K_PLAIN, 0.5, 0.85); g.in(M(0, 0.3, -0.36, 90, 0, 0), () => g.cyl(0.03, 0.03, 0.72, 6, IRON, true, true));
  if (fine(2)) for (let i = 0; i < 3; i++) { g.surf(K_PLAIN, 0.5, 0.85); ball(g, -0.45 + i * 0.09, 0.05, 0.25, 0.05, SOOT, 6); }
}
function bcTop(g) {
  g.surf(K_PLAIN, 0.4, 0.8);
  g.in(M(0, 0, 0, 0, 0, -84), () => {
    const n = fine(2) ? 8 : 4;
    for (let i = 0; i < n; i++) { const y0 = -0.25 + (i * 0.8) / n, y1 = y0 + 0.8 / n, r = (y) => lerp(0.13, 0.08, (y + 0.25) / 0.8); g.lathe([[r(y0), y0], [r(y1), y1]], nq(12), i % 2 ? PURP : YEL); }
    g.surf(K_PLAIN, 0.3, 0.9); g.lathe([[0.08, 0.55], [0.1, 0.68], [0.17, 0.78], [0.22, 0.82], [0.19, 0.82], [0.1, 0.74], [0, 0.74]], nq(14), BRASS);
    // an imp pops out of the horn, grinning, like the carnival's own cannons
    g.in(M(0, 0.62, 0), () => imp(g, 0.24, 6));
    g.surf(K_PLAIN, 0.4, 0.85); g.in(M(0, -0.28, 0), () => g.add(new THREE.SphereGeometry(0.12, nq(8), nq(6)), mix(IRON, BRASS, 0.3)));
  });
  g.surf(K_PLAIN, 0.5, 0.85); g.in(M(0, 0, -0.16, 90, 0, 0), () => g.cyl(0.035, 0.035, 0.32, 6, IRON, true, true));
}

// =====================================================================================================
// The engineers' carnival field works (MAP report: command.js finishBuild swaps them in)
// =====================================================================================================
function boneHeapW(g) { boneHeap(g, 0.95, 0.42, 0.45, 281, 22); }
/** the bone barricade, 3 x 1: crossed long bones lashed on a spine, skulls jammed between */
function boneBarricade(g) {
  const L = 2.8;
  bone(g, [-L / 2, 0.42, 0], [L / 2, 0.42, 0], 0.05, 291);
  const n = fine(2) ? 6 : 4;
  for (let i = 0; i < n; i++) { const x = -L / 2 + 0.25 + (i * (L - 0.5)) / (n - 1); for (const s of [-1, 1]) bone(g, [x - 0.1, 0.02, s * 0.38], [x + 0.1, 0.85, -s * 0.3], 0.035, 292 + i + s); if (fine(2)) rope(g, [[x - 0.06, 0.4, 0.06], [x, 0.47, 0], [x + 0.06, 0.4, -0.06]], 0.012, rgb(0x8a6a3a), 4); }
  for (let i = 0; i < (fine() ? 4 : fine(2) ? 2 : 1); i++) g.in(M(-1.0 + i * 0.66, 0.45, 0.06, 0, (i % 2 ? 20 : -20), 0), () => skull(g, 0.95, true));
}
/** the bone palisade, 4 x 1: a fence of femurs and tusks lashed to two rails, skulls on the tallest */
function bonePalisade(g) {
  const L = 3.9, n = fine(2) ? 11 : 6;
  for (let i = 0; i < n; i++) {
    const x = -L / 2 + 0.18 + (i * (L - 0.36)) / (n - 1), hgt = 1.45 + 0.3 * hash1(i, 3), lean = (hash1(i, 5) - 0.5) * 0.12;
    g.surf(K_PLAIN, 0.7);
    limb(g, [[x, -0.05, 0], [x + lean * 0.5, hgt * 0.5, 0.02], [x + lean, hgt, 0]], [0.07, 0.055, 0.012], { nu: nq(7), nv: nq(6), col: boneCol(i) });
    if (fine(2) && i % 3 === 1) g.in(M(x + lean, hgt - 0.05, 0.02), () => skull(g, 0.9, true));
  }
  for (const y of [0.4, 1.05]) { g.surf(K_WOOD, 0.9); g.beamTo([-L / 2, y, -0.06], [L / 2, y, -0.06], 0.07, 0.06, 0.01, woodTint(WOOD_D, y), 3); }
  if (fine()) for (let i = 0; i < n; i += 2) { const x = -L / 2 + 0.18 + (i * (L - 0.36)) / (n - 1); rope(g, [[x - 0.05, 1.0, 0.07], [x, 1.08, 0.05], [x + 0.05, 1.0, -0.07]], 0.012, rgb(0x8a6a3a), 4); }
}
/** the rickety watchtower, 2 x 2 (level 2: its deck stands at 1.6): crooked legs, a striped roof, a ladder */
function ricketyTower(g) {
  const top = LEVEL_H * 2, rnd = rng(301);
  for (const [x, z] of [[-0.85, -0.85], [0.85, -0.85], [-0.85, 0.85], [0.85, 0.85]]) { const lx = x * (1.02 + 0.06 * rnd()), lz = z * (1.04 + 0.05 * rnd()); logTo(g, [lx, -0.05, lz], [x * 0.9, top, z * 0.9], 0.07, 0.06, x * 3 + z, { seg: nq(8), vseg: Math.max(2, nq(6)) }); }
  g.surf(K_WOOD, 0.9);
  for (const y of [0.5, 1.15]) for (let s = 0; s < 4; s++) { const a = [[-0.88, -0.88], [0.88, -0.88], [0.88, 0.88], [-0.88, 0.88]][s], b = [[-0.88, -0.88], [0.88, -0.88], [0.88, 0.88], [-0.88, 0.88]][(s + 1) % 4]; g.beamTo([a[0], y + 0.05 * rnd(), a[1]], [b[0], y + 0.4 - 0.1 * rnd(), b[1]], 0.05, 0.04, 0.006, woodTint(WOOD_L, s + y)); }
  // the deck at the walk height, a plank rail with a gap at the ladder
  g.in(M(0, top - 0.04, 0), () => g.cbox(1.92, 0.08, 1.92, 0.01, (x, y, z) => mul(WOOD_L, (0.75 + 0.3 * noise3(x * 2, y, z * 20)) * (Math.abs(((x / 0.16) % 1) - 0.5) > 0.45 ? 0.6 : 1))));
  for (const [a, b] of [[[-0.92, -0.92], [0.92, -0.92]], [[0.92, -0.92], [0.92, 0.92]], [[-0.92, -0.92], [-0.92, 0.92]], [[-0.92, 0.92], [-0.3, 0.92]], [[0.3, 0.92], [0.92, 0.92]]]) { g.beamTo([a[0], top + 0.5, a[1]], [b[0], top + 0.52, b[1]], 0.05, 0.04, 0.006, woodTint(WOOD, a[0] + b[1])); }
  for (const [x, z] of [[-0.92, -0.92], [0.92, -0.92], [-0.92, 0.92], [0.92, 0.92]]) post(g, x, z, 1.35, 0.035, WOOD_D, x + z, top);
  // the striped roof on its posts
  const ry = top + 1.35;
  for (let s = 0; s < 4; s++) { const a = [[-1.05, -1.05], [1.05, -1.05], [1.05, 1.05], [-1.05, 1.05]][s], b = [[-1.05, -1.05], [1.05, -1.05], [1.05, 1.05], [-1.05, 1.05]][(s + 1) % 4]; panel(g, [a[0], ry, a[1]], [b[0], ry, b[1]], [0, ry + 0.75, 0], [0, ry + 0.75, 0], stripes(8), STRIPES, 303 + s, { rot: 0.6 }); if (fine(2)) valanceLine(g, [a[0], ry, a[1]], [b[0], ry, b[1]], 8, 0.08, [CREAM, RED], 307 + s); }
  g.in(M(0, ry + 0.72, 0), () => pennon(g, 0.45, 0.32, RED, CREAM, { knob: YEL }));
  // the ladder up to the gap
  for (const s of [-1, 1]) g.beamTo([s * 0.2, 0, 1.3], [s * 0.2, top + 0.3, 0.92], 0.04, 0.035, 0.006, woodTint(WOOD, s));
  for (let i = 1; i < 8; i++) { const t = i / 8; g.in(M(0, t * (top + 0.3), 1.3 - t * 0.38), () => g.cbox(0.42, 0.03, 0.035, 0.005, woodTint(WOOD_L, i))); }
  if (fine(2)) g.in(M(0, 0, 0), () => { bunting(g, [-0.92, top + 0.55, 0.92], [0.92, top + 0.55, 0.92], 0.15, [RED, YEL, CREAM, PURP], 309); });
}
/** the grease-tent, 2 x 2: a stained round tent, grease barrels and a hanging apron */
function greaseTent(g) {
  roundTent(g, { R: 0.72, wh: 0.55, pk: 1.65, n: 12, seed: 311, cols: [mix(CANVAS, OCHRE, 0.3), mix(CANVAS, rgb(0x6a5a2a), 0.4)], reach: 0.98, guys: fine(2) ? 5 : 0 });
  g.surf(K_PLAIN, 0.2, 0.2, 0.05); g.in(M(0, 0.015, 0.9), () => waterDisc(g, 0.3, 0, rgb(0x4a3a1a), 3, 0.02));
  for (const [x, z] of [[-0.72, 0.7], [0.8, 0.55]]) g.in(M(x, 0, z), () => barrel(g, 0.15, 0.34, rgb(0x4a3a20), x * 9));
  if (fine(2)) { post(g, 0.55, 0.9, 0.9, 0.02, WOOD, 3); g.in(M(0.55, 0.85, 0.92), () => rag(g, 0.22, 0.32, mix(CREAM, BLOOD, 0.35), 3, 0.2)); }
  g.surf(K_PLAIN, 0.7); g.in(M(0, 1.0, 0.72), () => { g.cbox(0.2, 0.06, 0.01, 0.002, RED); g.cbox(0.06, 0.2, 0.01, 0.002, RED); });
}

// =====================================================================================================
// The zone hoardings, posts and the big top's canvas (lean: drawn instanced)
// =====================================================================================================
/** a painted hoarding L long: boards on two posts, bills pasted both sides, a striped cap; variant v */
function hoarding(g, L, v) {
  const H = 1.62, cols = [[rgb(0x6a2a4a), rgb(0x5a1a3a)], [rgb(0x2a4a3a), rgb(0x1e3a2e)], [rgb(0x4a2a5a), rgb(0x3a1e4a)]][v % 3];
  g.surf(K_WOOD, 0.9);
  g.in(M(0, H / 2 + 0.05, 0), () => g.cbox(L, H, 0.06, 0.01, (x, y, z) => mul((Math.floor((x + 9) / 0.25) % 2 ? cols[0] : cols[1]), 0.8 + 0.3 * noise3(x * 2, y * 12, z * 2))));
  for (const x of [-L / 2 + 0.06, L / 2 - 0.06]) post(g, x, 0, H + 0.2, 0.06, WOOD_D, x);
  for (let i = 0; i < Math.round(L / 0.5); i++) { const x = -L / 2 + 0.25 + i * 0.5; g.surf(K_WOOD, 0.8); g.in(M(x, H + 0.1, 0), () => g.cbox(0.25, 0.1, 0.1, 0.01, i % 2 ? RED : CREAM)); }
  // bills both sides, and a painted bigger poster
  for (const s of [-1, 1]) {
    const n = Math.max(1, Math.round(L / 1.4));
    for (let k = 0; k < n; k++) {
      const x = -L / 2 + (k + 0.5) * (L / n) + (hash1(k, v, s) - 0.5) * 0.3, big = (k + v) % 2 === 0;
      g.in(M(x, 0.85 + (hash1(k, v) - 0.5) * 0.2, s * 0.035, 0, s < 0 ? 180 : 0, (hash1(k, s, v) - 0.5) * 6), () => {
        if (fine(2)) poster(g, big ? 0.8 : 0.5, big ? 1.0 : 0.66, 321 + k + v * 7 + s, { blot: [ROT, PINK, YEL, PURP][(k + v) % 4] }); else { g.surf(K_PLAIN, 0.9); g.flat([[-0.3, -0.4, 0.004], [0.3, -0.4, 0.004], [0.3, 0.4, 0.004], [-0.3, 0.4, 0.004]], mul(CREAM, 0.85)); }
      });
    }
  }
  // the braces behind
  for (const x of [-L / 4, L / 4]) g.beamTo([x, 1.2, -0.04], [x, 0, -0.55], 0.05, 0.04, 0.006, woodTint(WOOD_D, x));
  // a plague-daemon's head nailed over the boards, bile weeping down both faces
  if (L >= 3) g.in(M((v - 1) * 0.6, H + 0.2, 0), () => daemonHead(g, 0.36, v + 3, { pair: v === 1 }));
  for (const sd of [-1, 1]) drips(g, [-L / 2, H, sd * 0.04], [L / 2, H, sd * 0.04], Math.round(L * 2), 0.3, v + sd);
}
function hoardPost(g) {
  bandPole(g, 0, 0, 1.95, 0.09, [PURP, CREAM, rgb(0x2a4a3a), CREAM], 0.24);
  g.surf(K_PLAIN, 0.4, 0.85); g.in(M(0, 1.95, 0), () => g.lathe([[0.1, 0], [0.12, 0.04], [0.08, 0.08]], 8, GILT));
  g.in(M(0, 2.16, 0), () => daemonHead(g, 0.26, 7));
}
/** the big top's canvas wall L long: tall striped canvas on poles with a scalloped head and guy ropes */
function canvasWall(g, L) {
  const H = 2.75, n = Math.round(L / 0.33);
  for (const s of [-1, 1]) panel(g, [-L / 2, 0, s * 0.02], [L / 2, 0, s * 0.02], [L / 2, H, s * 0.02], [-L / 2, H, s * 0.02], n, STRIPES, 331 + s, { sag: 0.03, nv: 2 });
  valanceLine(g, [-L / 2, H, 0.05], [L / 2, H, 0.05], n, 0.14, [YEL, RED], 333);
  // patches stitched over the rips, bile run down from the head
  for (let k = 0; k < Math.round(L / 1.6); k++) for (const sd of [-1, 1]) { g.surf(K_CLOTH, 0.95); g.in(M(-L / 2 + 0.6 + k * 1.6 + 0.3 * sd, 0.8 + 0.9 * hash1(k, sd), sd * 0.03), () => g.flat([[-0.18, -0.15, 0], [0.2, -0.13, 0], [0.17, 0.16, 0], [-0.16, 0.14, 0]], [MUSTARD, PURP, mul(CANVAS, 0.6)][(k + (sd > 0 ? 1 : 0)) % 3])); }
  for (const sd of [-1, 1]) drips(g, [-L / 2, H - 0.12, sd * 0.05], [L / 2, H - 0.12, sd * 0.05], Math.round(L * 2.5), 0.4, 333 + sd);
  for (const x of [-L / 2, L / 2]) { bandPole(g, x, 0, H + 0.3, 0.06, [RED, CREAM], 0.4); knob(g, x, H + 0.34, 0, 0.06); rope(g, [[x, H + 0.2, 0], [x, H * 0.5, 0.45], [x, 0.03, 0.9]], 0.008, rgb(0xb89c68), 3); }
}

// =====================================================================================================
// The troupe's attractions, food stalls and set dressing (TROUPE report, "Buildings")
// =====================================================================================================
// ---------- the hall of mirrors booth, 3 x 3: warped mirrors in gilt frames under a striped awning roof ----------
function mirrorBooth(g) {
  pad(g, 2.9, 2.9, 0.03, mix(DIRT, rgb(0x3a2a2a), 0.4), 341, { inset: 0.04 });
  g.surf(K_WOOD, 0.85); g.in(M(0, 0.05, 0), () => g.cbox(2.7, 0.08, 2.7, 0.01, (x, y, z) => ((Math.floor((x + 3) / 0.34) + Math.floor((z + 3) / 0.34)) % 2 ? mul(CREAM, 0.8) : rgb(0x2a1a2a))));
  for (const [x, z] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) bandPole(g, x, z, 2.1, 0.05, [PURP, CREAM], 0.3);
  // the awning roof, four striped slopes to a gilt crown
  for (let s = 0; s < 4; s++) { const c = [[-1.42, -1.42], [1.42, -1.42], [1.42, 1.42], [-1.42, 1.42]], a = c[s], b = c[(s + 1) % 4]; panel(g, [a[0], 2.1, a[1]], [b[0], 2.1, b[1]], [0, 2.75, 0], [0, 2.75, 0], stripes(10), [PURP, CREAM], 343 + s, { rot: 0.4 }); if (fine(2)) valanceLine(g, [a[0], 2.1, a[1]], [b[0], 2.1, b[1]], 10, 0.1, [GILT, PURP], 347 + s); }
  g.surf(K_PLAIN, 0.35, 0.9); g.in(M(0, 2.72, 0), () => g.lathe([[0.08, 0], [0.12, 0.06], [0.04, 0.16], [0, 0.26]], 8, GILT));
  // tall mirrors set at angles: a gilt frame round a warped glass that catches the sky
  const rnd = rng(349), n = fine(2) ? 7 : 4;
  for (let i = 0; i < n; i++) {
    const x = -0.9 + (i % 3) * 0.9 + (rnd() - 0.5) * 0.3, z = -0.8 + Math.floor(i / 3) * 0.8 + (rnd() - 0.5) * 0.3, ry = rnd() * 180;
    g.in(M(x, 0.09, z, 0, ry, 0), () => {
      g.surf(K_PLAIN, 0.35, 0.9); g.in(M(0, 0.85, 0), () => g.cbox(0.62, 1.62, 0.05, 0.02, GILT)); knob(g, 0, 1.72, 0, 0.05);
      g.surf(K_PLAIN, 0.04, 1.0, 0.04);
      for (const s of [-1, 1]) g.sheet(4, nq(8), (u, v) => [(u - 0.5) * 0.52, 0.12 + v * 1.46, s * (0.03 + 0.03 * Math.sin(v * Math.PI * 2 + i) * Math.sin(u * Math.PI))], (px, py) => mix(MIRROR, rgb(0x9ab8d0), 0.4 * smooth(0.3, 1.5, py)), false, s > 0);
    });
  }
  g.in(M(0, 2.35, 1.46, -8, 0, 0), () => sign(g, 1.9, 0.3, 351, { col: rgb(0x1e1a2a), edge: GILT, ink: [YEL, PINK], rows: 2 }));
  bulbs(g, [-1.3, 2.12, 1.44], [1.3, 2.12, 1.44], fine() ? 15 : 7);
  g.in(M(0, 2.85, 1.42), () => daemonHead(g, 0.38, 352, { hood: true }));
}
// ---------- the freak tent, 3 x 3: square purple and mustard canvas, a painted banner-line, a curtained door ----------
function freakTent(g) {
  const hx = 1.1, wh = 1.15, pk = 2.05, cols = [rgb(0x4e2a52), MUSTARD];
  for (let s = 0; s < 4; s++) { const c = [[-hx, hx], [hx, hx], [hx, -hx], [-hx, -hx]], a = c[s], b = c[(s + 1) % 4]; panel(g, [a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], wh, b[1]], [a[0], wh, a[1]], stripes(8), cols, 361 + s, { sag: 0.05, nv: fine(2) ? 2 : 1 }); panel(g, [a[0] * 1.1, wh, a[1] * 1.1], [b[0] * 1.1, wh, b[1] * 1.1], [b[0] * 0.15, pk, b[1] * 0.15], [a[0] * 0.15, pk, a[1] * 0.15], stripes(8), cols, 365 + s, { rot: 0.7, sag: 0.04, nv: fine(2) ? 3 : 1 }); }
  g.surf(K_CLOTH, 0.9); g.in(M(0, pk, 0), () => g.cbox(0.34, 0.02, 0.34, 0.005, cols[0]));
  for (const [x, z] of [[-hx, -hx], [hx, -hx], [-hx, hx], [hx, hx]]) post(g, x * 1.1, z * 1.1, wh + 0.05, 0.035, WOOD_D, x + z);
  if (fine(2)) for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.78, c = Math.cos(a), s = Math.sin(a); rope(g, [[c * 1.55, wh, s * 1.55], [c * 1.5, wh * 0.5, s * 1.5], [c * 1.45, 0.03, s * 1.45]], 0.007, rgb(0xb89c68), 3); }
  // the step, the curtained door, the banner-line on its frame
  g.surf(K_WOOD, 0.85); g.in(M(0, 0.08, hx + 0.2), () => g.cbox(0.8, 0.16, 0.36, 0.01, woodTint(WOOD_L, 3)));
  g.surf(K_PLAIN, 1); g.flat([[-0.25, 0.02, hx + 0.012], [0.25, 0.02, hx + 0.012], [0.25, 0.95, hx + 0.012], [-0.25, 0.95, hx + 0.012]], VOID);
  g.surf(K_CLOTH, 0.9); for (const s of [-1, 1]) g.flat([[s * 0.25, 0.02, hx + 0.02], [s * 0.05, 0.02, hx + 0.05], [s * 0.2, 0.95, hx + 0.02], [s * 0.27, 0.95, hx + 0.02]], rgb(0x8a1a2a));
  for (const x of [-1.25, 1.25]) post(g, x, hx + 0.42, 2.2, 0.03, WOOD, x);
  g.surf(K_WOOD, 0.85); g.in(M(0, 2.15, hx + 0.42), () => g.cbox(2.6, 0.04, 0.04, 0.006, woodTint(WOOD, 4)));
  for (let i = 0; i < 2; i++) g.in(M((i ? 1 : -1) * 0.75, 1.55, hx + 0.45), () => { if (fine(2)) { poster(g, 0.95, 1.1, 371 + i, { blot: [BONE, ROT][i] }); g.surf(K_PLAIN, 0.6); g.in(M(0, 0.05, 0.01), () => g.add(new THREE.SphereGeometry(0.16, nq(8), nq(6)).scale(0.6 + 0.3 * i, 1.1, 0.1), [BONE, mix(FLESH, ROT, 0.4)][i])); } else { g.surf(K_PLAIN, 0.9); g.cbox(0.95, 1.1, 0.01, 0.002, CREAM); } });
  g.in(M(0, 2.32, hx + 0.46, -5, 0, 0), () => sign(g, 1.8, 0.26, 373, { col: YEL, edge: rgb(0x4e2a52) }));
  g.in(M(0, 2.62, hx + 0.44), () => daemonHead(g, 0.4, 4, { hood: true }));
  flies(g, 0, 0.6, hx + 0.4, 14, 0.4, 374);
}
// ---------- the sideshow stage, 4 x 2 (level 1: its boards at 0.8): footlights, a painted backcloth, side curtains ----------
function sideStage(g) {
  const top = LEVEL_H, hx = 1.95, hz = 0.95;
  g.surf(K_WOOD, 0.9);
  g.in(M(0, top - 0.04, 0), () => g.cbox(hx * 2, 0.08, hz * 2, 0.01, (x, y, z) => mul(WOOD_L, (0.75 + 0.3 * noise3(x * 20, y, z * 2)) * (Math.abs(((z / 0.18) % 1) - 0.5) > 0.45 ? 0.6 : 1))));
  panel(g, [-hx, 0, hz], [hx, 0, hz], [hx, top - 0.08, hz], [-hx, top - 0.08, hz], stripes(14), STRIPES, 381);
  for (const s of [-1, 1]) panel(g, [s * hx, 0, -hz], [s * hx, 0, hz], [s * hx, top - 0.08, hz], [s * hx, top - 0.08, -hz], stripes(6), STRIPES, 382 + s);
  // the step up at the front corner, footlights of tin reflectors
  g.surf(K_WOOD, 0.85); for (let i = 0; i < 2; i++) g.in(M(-hx + 0.4, (i + 0.5) * top / 3, hz + 0.18 + (1 - i) * 0.18), () => g.cbox(0.5, top / 3, 0.2, 0.01, woodTint(WOOD, i)));
  if (fine(2)) for (let i = 0; i < 6; i++) { const x = -1.5 + i * 0.6; g.surf(K_PLAIN, 0.3, 0.9); g.in(M(x, top, hz - 0.08, -30, 0, 0), () => g.lathe([[0.02, 0], [0.09, 0.05], [0.1, 0.06]], 8, STEEL)); g.surf(K_PLAIN, 0.3, 0, 1.3); ball(g, x, top + 0.04, hz - 0.06, 0.025, BULB, 5); }
  // the backcloth on poles: painted with a jester's face over a cloudy sky
  for (const x of [-hx + 0.05, hx - 0.05]) post(g, x, -hz + 0.05, 2.6, 0.04, WOOD_D, x, top);
  g.surf(K_WOOD, 0.85); g.in(M(0, top + 2.55, -hz + 0.05), () => g.cbox(hx * 2, 0.06, 0.06, 0.01, woodTint(WOOD_D, 3)));
  g.surf(K_CLOTH, 0.9);
  g.sheet(fine(2) ? 12 : 4, fine(2) ? 8 : 2, (u, v) => [(u - 0.5) * (hx * 2 - 0.1), top + 0.05 + v * 2.45, -hz + 0.06 + 0.03 * Math.sin(u * 9)], (x, y) => { const dx = x / 0.9, dy = (y - top - 1.3) / 0.9, d = Math.hypot(dx, dy); return d < 1 ? (Math.abs(dx) < 0.3 && dy > 0.1 && dy < 0.4 ? VOID : dy < -0.35 && dy > -0.55 && Math.abs(dx) < 0.55 ? RED : mix(CREAM, FLESH, 0.4)) : mix(rgb(0x3a4a7a), rgb(0x8a6a9a), smooth(top, top + 2.5, y) * noise3(x * 2, y * 2, 1)); }, false, true);
  // the striped curtains either side, the barker's podium
  for (const s of [-1, 1]) g.in(M(s * (hx - 0.25), top + 2.5, -hz + 0.25), () => rag(g, 0.46, 2.4, s > 0 ? RED : rgb(0x8a1a2a), s * 3, 0.05, CREAM));
  g.surf(K_WOOD, 0.85); g.in(M(hx - 0.45, top + 0.45, hz - 0.3), () => g.cbox(0.34, 0.9, 0.28, 0.015, woodTint(PURP, 7)));
  g.in(M(hx - 0.45, top + 0.95, hz - 0.28, -18, 0, 0), () => g.cbox(0.42, 0.04, 0.3, 0.008, woodTint(WOOD_D, 7)));
  g.in(M(0, top + 2.78, -hz + 0.05), () => daemonHead(g, 0.5, 384, { hood: true }));
  flies(g, 1.2, top + 0.5, 0.4, 12, 0.4, 385);
}
// ---------- the ring toss, 2 x 1: rows of bottles and pegs behind a counter, a rack of prizes, a bucket of hoops ----------
function ringToss(g) {
  booth(g, 0.74, 0.3, -0.3, { cols: [RED, CREAM], seed: 391, wall: [rgb(0x2a4a3a), rgb(0x1e3a2e), rgb(0x34563f)] });
  for (let r = 0; r < (fine(2) ? 3 : 1); r++) for (let i = 0; i < (fine() ? 7 : 4); i++) { const x = -0.5 + (i * 1.0) / (fine() ? 6 : 3), y = 0.56 + r * 0.03, z = -0.15 + r * 0.12; g.surf(K_PLAIN, 0.15, 0.1, 0.05); g.in(M(x, y, z), () => g.lathe([[0.03, 0], [0.032, 0.09], [0.012, 0.14], [0.012, 0.17]], 6, [rgb(0x3a7a3a), rgb(0x7a3a2a), rgb(0x3a3a7a)][(i + r) % 3])); }
  // the prizes hung from the awning: a rag doll, a stuffed rat, a jar with a pickled head
  if (fine(2)) { g.in(M(-0.45, 1.05, 0.1), () => rag(g, 0.14, 0.26, rgb(0xb8a070), 1, 0.3, RED)); g.in(M(0.05, 0.98, 0.1), () => { g.surf(K_PLAIN, 0.8); g.add(new THREE.SphereGeometry(0.06, 6, 4).scale(1.6, 0.8, 0.8), rgb(0x6a5a4a)); }); g.in(M(0.45, 0.86, 0.1), () => { jar(g, 0.08, 0.22, mix(SLIME, FLESH, 0.4)); }); }
  g.in(M(0.6, 0.55, 0.22), () => { tub(g, 0.08, 0.1, WOOD_L, 3); if (fine(2)) for (let k = 0; k < 3; k++) { g.surf(K_WOOD, 0.8); g.in(M(0, 0.1 + k * 0.012, 0), () => g.add(new THREE.TorusGeometry(0.06, 0.01, 3, 8).rotateX(Math.PI / 2 + k * 0.3), WOOD_L)); } });
}
// ---------- the duck pond, 2 x 2: a round tub of murk on a striped skirt; tin ducks (and a rat) ride its current ----------
function dpTub(g) {
  drum(g, stripes(14), (v) => [0.82, v * 0.5], [YEL, CREAM], 401, { nv: 1 });
  g.surf(K_WOOD, 0.85); g.in(M(0, 0.5, 0), () => g.lathe([[0.85, 0], [0.86, 0.06], [0.72, 0.06], [0.72, 0]], nq(24), woodTint(WOOD_L, 3)));
  waterDisc(g, 0.74, 0.5, mix(MURK, TEAL, 0.4), 3, 0.06);
  // the hook-poles in their rack and the little sign
  g.in(M(0.85, 0, -0.65), () => { post(g, 0, 0, 0.9, 0.025, WOOD); if (fine(2)) for (let i = 0; i < 3; i++) { g.surf(K_WOOD, 0.8); g.beamTo([-0.06 + i * 0.06, 0.05, 0.05], [-0.1 + i * 0.07, 1.15, 0.0], 0.015, 0.015, 0.003, woodTint(WOOD_L, i)); } g.in(M(0, 0.82, 0.03, -5, 0, 0), () => sign(g, 0.4, 0.2, 403, { col: YEL, edge: TEAL })); });
  flies(g, 0, 0.9, 0, 12, 0.4, 404);
}
function dpDucks(g) {
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, r = 0.56, rat = i === 5; g.in(M(Math.cos(a) * r, 0.5, Math.sin(a) * r, 0, -a / DEG, 0), () => { g.surf(K_PLAIN, 0.4, 0.5); g.add(new THREE.SphereGeometry(0.06, nq(7), nq(5)).scale(rat ? 0.7 : 0.8, 0.6, rat ? 1.5 : 1.2), rat ? rgb(0x5a4a42) : YEL); ball(g, 0, 0.06, 0.05, rat ? 0.03 : 0.035, rat ? rgb(0x5a4a42) : YEL, 6); g.surf(K_PLAIN, 0.6); ball(g, 0, 0.055, 0.09, 0.015, rat ? PINK : rgb(0xd86a2a), 4); }); }
}
function duckPond(def, w, h) {
  const [root, g] = rootFor(w, h);
  part('dpTub', dpTub, 3, g);
  const ducks = part('dpDucks', dpDucks, 3, g);
  const pose = (t) => { ducks.rotation.y = t * 0.35; ducks.position.y = Math.sin(t * 2) * 0.008; };
  return finish(root, { pose });
}
// ---------- the coconut shy, 2 x 1: a canvas backdrop, cups on posts holding coconuts (and a skull), a rope line ----------
function coconutShy(g) {
  for (const x of [-0.85, 0.85]) post(g, x, -0.38, 1.6, 0.035, WOOD, x);
  panel(g, [-0.85, 0, -0.4], [0.85, 0, -0.4], [0.85, 1.55, -0.4], [-0.85, 1.55, -0.4], stripes(8), [rgb(0x3a5a2a), CREAM], 411, { sag: 0.03 });
  g.in(M(0, 1.72, -0.36, -5, 0, 0), () => sign(g, 1.4, 0.24, 413, { col: YEL, edge: rgb(0x3a5a2a) }));
  const n = fine(2) ? 5 : 3;
  for (let i = 0; i < n; i++) { const x = -0.6 + (i * 1.2) / (n - 1); g.surf(K_WOOD, 0.85); g.in(M(x, 0, -0.15), () => g.cyl(0.02, 0.025, 0.72, 5, woodTint(WOOD_L, i), false, true)); g.surf(K_PLAIN, 0.5, 0.8); g.in(M(x, 0.72, -0.15), () => g.lathe([[0.02, 0], [0.06, 0.02], [0.07, 0.07]], 6, IRON)); if (i === 2) g.in(M(x, 0.74, -0.15), () => skull(g, 0.7, true)); else { g.surf(K_PLAIN, 0.9); g.in(M(x, 0.8, -0.15), () => g.add(new THREE.SphereGeometry(0.07, nq(7), nq(5)).scale(1, 1.15, 1), (px, py, pz) => mul(rgb(0x6a4a2a), 0.7 + 0.4 * noise3(px * 40, py * 40, pz * 40)))); } }
  // the rope line and the basket of balls
  for (const x of [-0.85, 0.85]) post(g, x, 0.42, 0.55, 0.025, WOOD_L, x + 3);
  sling(g, [-0.85, 0.52, 0.42], [0.85, 0.52, 0.42], 0.06, 0.01, rgb(0xb89c68));
  g.in(M(0.6, 0, 0.2), () => { tub(g, 0.13, 0.18, rgb(0x8a6a3a), 3); if (fine(2)) { g.surf(K_PLAIN, 0.7); for (let k = 0; k < 4; k++) ball(g, Math.cos(k * 1.7) * 0.05, 0.2, Math.sin(k * 1.7) * 0.05, 0.04, CREAM, 5); } });
}
// ---------- the fortune booth, 2 x 2: a domed kiosk, a glass front, a turbaned automaton with a crystal ball ----------
function fbKiosk(g) {
  const hx = 0.62, hz = 0.5;
  g.surf(K_WOOD, 0.85);
  g.in(M(0, 0.4, 0), () => g.cbox(hx * 2, 0.8, hz * 2, 0.02, (x, y, z) => mul(rgb(0x6a2a22), 0.75 + 0.3 * noise3(x * 4, y * 4, z * 4))));
  g.surf(K_PLAIN, 0.4, 0.85); for (const x of [-hx, hx]) for (const z of [-hz, hz]) g.in(M(x, 1.05, z), () => g.cbox(0.06, 1.3, 0.06, 0.01, GILT));
  g.surf(K_WOOD, 0.85); g.in(M(0, 1.05, -hz + 0.02), () => g.cbox(hx * 2, 1.3, 0.04, 0.008, rgb(0x2a1a2e)));
  for (const s of [-1, 1]) g.in(M(s * hx, 1.05, 0), () => g.cbox(0.04, 1.3, hz * 2, 0.008, rgb(0x3a2440)));
  g.in(M(0, 1.72, 0), () => g.cbox(hx * 2 + 0.12, 0.08, hz * 2 + 0.12, 0.015, woodTint(rgb(0x6a2a22), 3)));
  g.surf(K_PLAIN, 0.35, 0.9); g.in(M(0, 1.76, 0), () => g.add(new THREE.SphereGeometry(0.58, nq(14), nq(7), 0, TAU, 0, Math.PI / 2).scale(1.05, 0.7, 0.86), (x, y, z) => mix(GILT, PURP, Math.floor((Math.atan2(z, x) / TAU) * 12 + 12) % 2 ? 0.0 : 0.7)));
  knob(g, 0, 2.2, 0, 0.06);
  // the table inside, the crystal ball, a card slot at the front
  g.surf(K_WOOD, 0.85); g.in(M(0, 0.84, -0.05), () => g.cbox(1.0, 0.06, 0.6, 0.01, woodTint(WOOD_D, 4)));
  g.surf(K_PLAIN, 0.05, 0.2, 1.0); ball(g, 0, 0.98, 0.1, 0.1, mix(rgb(0x7ac0d0), GHOST, 0.3), 10);
  g.surf(K_PLAIN, 1); g.in(M(0, 0.6, hz + 0.012), () => g.flat([[-0.1, -0.02, 0], [0.1, -0.02, 0], [0.1, 0.02, 0], [-0.1, 0.02, 0]], VOID));
  g.in(M(0, 0.35, hz + 0.02), () => sign(g, 0.8, 0.26, 421, { col: YEL, edge: PURP }));
  bulbs(g, [-0.6, 1.66, hz + 0.08], [0.6, 1.66, hz + 0.08], fine() ? 9 : 5);
  g.in(M(0, 2.36, 0), () => daemonHead(g, 0.26, 422));
}
function fbSeer(g) {
  g.surf(K_CLOTH, 0.9); g.lathe([[0.2, 0], [0.22, 0.1], [0.18, 0.3], [0.08, 0.4]], nq(10), rgb(0x2a5a5a));
  g.surf(K_PLAIN, 0.5, 0.2); ball(g, 0, 0.5, 0, 0.11, mix(DSKIN[2], rgb(0x6a5a3a), 0.2), 10);
  if (fine(2)) { g.surf(K_PLAIN, 0.3, 0, 0.9); for (const e of [-1, 1]) ball(g, e * 0.04, 0.52, 0.095, 0.015, GHOST, 4); g.surf(K_PLAIN, 0.8); g.tube([[-0.04, 0.44, 0.09], [0, 0.4, 0.1], [0.04, 0.44, 0.09]], 0.008, 3, VOID, false); g.in(M(0, 0.36, 0.08), () => g.add(new THREE.ConeGeometry(0.05, 0.14, 5).rotateX(Math.PI), CREAM)); }
  g.surf(K_CLOTH, 0.9); g.in(M(0, 0.6, 0), () => g.add(new THREE.SphereGeometry(0.15, nq(10), nq(7)).scale(1, 0.7, 1), mix(CREAM, YEL, 0.3)));
  g.surf(K_PLAIN, 0.3, 0, 0.6); ball(g, 0, 0.66, 0.13, 0.03, rgb(0xd8283a), 5);
}
function fbHand(g) { g.surf(K_CLOTH, 0.9); g.tube([[0, 0, 0], [0.12, -0.06, 0.12], [0.1, -0.12, 0.24]], 0.03, 5, rgb(0x2a5a5a), true); g.surf(K_PLAIN, 0.5, 0.2); ball(g, 0.1, -0.13, 0.27, 0.035, mix(FLESH, rgb(0x6a5a3a), 0.3), 6); }
function fortuneBooth(def, w, h) {
  const [root, g] = rootFor(w, h);
  part('fbKiosk', fbKiosk, 3, g);
  const seer = part('fbSeer', fbSeer, 3, g); seer.position.set(0, 0.87, -0.28);
  const hand = part('fbHand', fbHand, 3, g); hand.position.set(0.16, 1.18, -0.3);
  glassPart('fbGlass', (q) => { q.surf(K_PLAIN, 0.05, 0.2); q.in(M(0, 1.05, 0.5), () => q.cbox(1.2, 1.25, 0.012, 0.002, rgb(0xd0e0e0))); }, g);
  const pose = (t) => { seer.rotation.y = Math.sin(t * 0.6) * 0.35; hand.rotation.x = Math.sin(t * 1.4) * 0.3; hand.rotation.z = Math.sin(t * 0.9) * 0.2; };
  return finish(root, { pose });
}
// ---------- the pop-gun gallery, 2 x 1: chained cork guns on a counter, tin ducks and rats sliding along the back ----------
function popGunBooth(g) {
  booth(g, 0.74, 0.3, -0.3, { cols: [NAVY, CREAM], seed: 431, wall: [rgb(0x1e2a4a), rgb(0x2a3a5a), rgb(0x18223a)] });
  g.surf(K_PLAIN, 0.45, 0.85); g.in(M(0, 0.86, -0.22), () => g.cbox(1.4, 0.03, 0.04, 0.006, IRON));
  if (fine(2)) { for (let i = 0; i < 3; i++) { g.surf(K_WOOD, 0.85); g.in(M(-0.45 + i * 0.45, 0.6, 0.2, 0, 10 - i * 10, 0), () => { g.beam(0.42, 0.035, 0.03, 0.005, woodTint(WOOD, i)); g.surf(K_PLAIN, 0.4, 0.85); g.in(M(0.2, 0.01, 0, 0, 0, 90), () => g.cyl(0.012, 0.012, 0.2, 5, IRON, false, true)); }); } for (const x of [-0.6, 0.6]) { g.surf(K_PLAIN, 0.3, 0.9); g.in(M(x, 1.15, -0.2), () => g.lathe([[0, 0.1], [0.05, 0.08], [0.06, 0], [0.05, 0]], 8, BRASS)); } }
}
function popGunTargets(g) { gbRatsRow(g, 1.3, 6); }
function gbRatsRow(g, L, n) { for (let i = 0; i < n; i++) { const x = -L / 2 + (i + 0.5) * (L / n), duck = i % 2; g.surf(K_PLAIN, 0.45, 0.7); g.in(M(x, 0, 0), () => prism(g, duck ? [[-0.07, 0], [0.07, 0], [0.08, 0.06], [0.03, 0.07], [0.04, 0.13], [0.0, 0.14], [-0.04, 0.11], [-0.07, 0.06]] : [[-0.09, 0], [0.07, 0], [0.1, 0.04], [0.05, 0.07], [-0.06, 0.06], [-0.09, 0.03], [-0.16, 0.04]], 0.012, duck ? YEL : mul(STEEL, 0.8), [0, 0.04])); } }
function popGunGallery(def, w, h) {
  const [root, g] = rootFor(w, h);
  part('popGunBooth', popGunBooth, 3, g);
  const row = part('popGunTargets', popGunTargets, 2, g); row.position.set(0, 0.88, -0.2);
  const pose = (t) => { row.position.x = ((((t * 0.18) % (1.3 / 6)) + 1.3 / 6) % (1.3 / 6)) - 1.3 / 12; };
  return finish(root, { pose });
}
// ---------- the strongman's weights, 2 x 1: dumbbells and globe-barbells on a rack, a chalk bowl, a carpet ----------
function weightRack(g) {
  g.surf(K_CLOTH, 0.95); g.in(M(0, 0.01, 0.1), () => g.cbox(1.7, 0.02, 0.7, 0.004, (x, y, z) => (Math.abs(x) > 0.75 || Math.abs(z - 0.1) > 0.3 ? GILT : mix(RED, BLOOD, 0.3 + 0.3 * noise3(x * 5, 1, z * 5)))));
  for (const x of [-0.75, 0.75]) post(g, x, -0.32, 0.8, 0.03, WOOD_D, x);
  for (const y of [0.35, 0.7]) { g.surf(K_WOOD, 0.85); g.in(M(0, y, -0.3), () => g.cbox(1.6, 0.04, 0.18, 0.006, woodTint(WOOD, y))); }
  const globe = (x, y, z, r, len) => { g.surf(K_PLAIN, 0.45, 0.85); g.in(M(x, y, z, 0, 0, 90), () => g.cyl(0.02, 0.02, len, 6, IRON, false, false)); g.in(M(x - len / 2, y, z), () => { g.surf(K_PLAIN, 0.4, 0.7); g.add(new THREE.SphereGeometry(r, nq(10), nq(7)), SOOT); }); g.in(M(x + len / 2, y, z), () => g.add(new THREE.SphereGeometry(r, nq(10), nq(7)), SOOT)); if (fine()) { g.surf(K_PLAIN, 0.8); for (const e of [-1, 1]) g.in(M(x + e * len / 2, y, z + r * 0.98), () => scrawl(g, r, r * 0.4, 441 + x * 10, [CREAM])); } };
  globe(0, 0.15 + 0.16, 0.25, 0.16, 1.1);
  for (let i = 0; i < (fine(2) ? 4 : 2); i++) globe(-0.55 + i * 0.36, 0.42, -0.3, 0.05, 0.22);
  globe(0.05, 0.77, -0.3, 0.07, 0.6);
  g.in(M(-0.65, 0, 0.35), () => { tub(g, 0.12, 0.12, rgb(0xd8d0c0), 3); g.surf(K_PLAIN, 0.95); g.in(M(0, 0.1, 0), () => g.cyl(0.1, 0.1, 0.01, 8, rgb(0xf0f0e8), false, true)); });
  // the painted board of the iron-lifter
  g.in(M(0.72, 0, 0.32), () => { post(g, 0, 0, 1.2, 0.025, WOOD); g.in(M(0, 1.0, 0.03, -5, 0, 0), () => { sign(g, 0.5, 0.42, 443, { col: rgb(0xd8b880), edge: RED, rows: 2 }); if (fine(2)) { g.surf(K_PLAIN, 0.6); g.in(M(0, 0.04, 0.03), () => g.add(new THREE.SphereGeometry(0.08, 6, 4).scale(1.4, 1.1, 0.2), mix(rgb(0xd8a050), SOOT, 0.3))); } }); });
  flies(g, 0, 0.7, 0.1, 8, 0.3, 444);
}
// ---------- food carts and stalls (lean: drawn instanced) ----------
function popcornCart(g) {
  wheelAt(g, -0.5, -0.3, 0.22, RED, CREAM, 1); wheelAt(g, -0.5, 0.3, 0.22, RED, CREAM, 2); wheelAt(g, 0.5, -0.3, 0.22, RED, CREAM, 3); wheelAt(g, 0.5, 0.3, 0.22, RED, CREAM, 4);
  g.surf(K_WOOD, 0.85); g.in(M(0, 0.45, 0), () => g.cbox(1.25, 0.32, 0.56, 0.02, (x) => (Math.floor((x + 2) / 0.125) % 2 ? RED : CREAM)));
  g.in(M(0, 0.63, 0), () => g.cbox(1.3, 0.04, 0.6, 0.01, woodTint(rgb(0x6a1a14), 3)));
  g.surf(K_PLAIN, 0.4, 0.85); for (const [x, z] of [[-0.55, -0.24], [0.55, -0.24], [-0.55, 0.24], [0.55, 0.24]]) g.in(M(x, 0.95, z), () => g.cbox(0.035, 0.6, 0.035, 0.006, GILT));
  g.surf(K_PLAIN, 0.1, 0.2, 0.05); g.in(M(0, 0.95, 0.245), () => g.cbox(1.08, 0.58, 0.01, 0.002, mix(rgb(0xd0e0e0), POP, 0.2)));
  g.surf(K_PLAIN, 0.8, 0, 0.05); g.in(M(0, 0.66, 0), () => g.sheet(nq(10), nq(4), (u, v) => { const x = (u - 0.5) * 1.05, z = (v - 0.5) * 0.44; return [x, 0.08 + 0.16 * (1 - (2 * u - 1) ** 2) * (1 - (2 * v - 1) ** 2), z]; }, (x, y, z) => mul(POP, 0.8 + 0.25 * hash1(Math.round(x * 50), Math.round(z * 50)))));
  g.surf(K_PLAIN, 0.3, 0.9); g.in(M(0.2, 1.1, 0), () => g.lathe([[0, -0.08], [0.1, -0.06], [0.12, 0], [0.1, 0.05], [0, 0.05]], nq(8), BRASS));
  panel(g, [-0.72, 1.25, -0.34], [0.72, 1.25, -0.34], [0.72, 1.38, 0.34], [-0.72, 1.38, 0.34], stripes(8), STRIPES, 451);
  g.in(M(0, 1.55, 0.0, -10, 0, 0), () => sign(g, 0.72, 0.2, 453, { col: YEL, edge: RED }));
  for (const s of [-1, 1]) g.beamTo([0.62, 0.48, s * 0.18], [1.0, 0.04, s * 0.22], 0.035, 0.035, 0.006, woodTint(WOOD, s));
  flies(g, 0, 1.0, 0.2, 10, 0.3, 455);
}
function flossStall(g) {
  booth(g, 0.72, 0.28, -0.3, { cols: [PINK, CREAM], seed: 461, wall: [mix(PINK, CREAM, 0.4), PINK, mix(PINK, PURP, 0.3)], signCol: rgb(0xf8d8e8), edge: PINK, top: 1.15 });
  g.surf(K_PLAIN, 0.35, 0.9); g.in(M(0.2, 0.55, 0.05), () => g.lathe([[0, 0], [0.18, 0.02], [0.22, 0.12], [0.23, 0.14]], nq(12), STEEL));
  g.surf(K_PLAIN, 0.1, 0.2); g.in(M(0.2, 0.69, 0.05), () => g.add(new THREE.SphereGeometry(0.22, nq(10), nq(5), 0, TAU, 0, Math.PI / 2), rgb(0xd0e0e8)));
  g.surf(K_CLOTH, 0.95); g.in(M(0.2, 0.7, 0.05), () => g.add(new THREE.IcosahedronGeometry(0.14, 1), FLOSS));
  for (let i = 0; i < (fine() ? 6 : 3); i++) g.in(M(-0.6 + i * 0.1, 0.56, -0.12), () => { g.surf(K_WOOD, 0.8); g.cyl(0.006, 0.006, 0.28, 3, CREAM, false, true); g.surf(K_CLOTH, 0.95); g.in(M(0, 0.33, 0), () => g.add(new THREE.IcosahedronGeometry(0.07, 0).scale(1, 1.2, 1), i % 3 === 2 ? SLIME : FLOSS)); });
  if (fine(2)) g.in(M(0, 1.62, 0.6), () => { g.surf(K_CLOTH, 0.95); for (let k = 0; k < 4; k++) ball(g, -0.18 + k * 0.12, 0.05 * Math.sin(k * 2), 0, 0.09, FLOSS, 6); });
}
function sausageStall(g) {
  booth(g, 0.72, 0.28, -0.3, { cols: [rgb(0xb8742a), CREAM], seed: 471, wall: [rgb(0x3a2a22), rgb(0x2a1e18), rgb(0x4a3428)], edge: OCHRE, top: 1.15 });
  g.surf(K_PLAIN, 0.5, 0.7); g.in(M(0, 0.56, 0.05), () => g.cbox(1.1, 0.06, 0.34, 0.01, SOOT));
  g.surf(K_PLAIN, 0.4, 0.05, 0.05);
  for (let i = 0; i < (fine() ? 8 : 4); i++) g.in(M(-0.45 + i * 0.13, 0.61, 0.05, 0, 90 + i * 7, 90), () => g.cyl(0.025, 0.025, 0.2, 6, i % 4 === 3 ? mix(rgb(0x6a3a2a), ROT, 0.5) : rgb(0x8a3a22), true, true));
  // links hanging from the awning, the grimy chimney, the mustard pot
  if (fine(2)) for (let k = 0; k < 2; k++) { const pts = []; for (let i = 0; i <= 6; i++) pts.push([-0.6 + k * 1.1 + i * 0.03, 1.25 - Math.sin((i / 6) * Math.PI) * 0.28, 0.25]); g.surf(K_PLAIN, 0.45, 0.05); g.tube(pts, 0.025, 5, rgb(0x8a3a22), true); }
  g.surf(K_PLAIN, 0.5, 0.75); g.in(M(0.55, 0.6, -0.15), () => g.cyl(0.05, 0.05, 1.1, nq(8), mix(IRON, RUST, 0.5), false, true));
  g.surf(K_PLAIN, 0.6); g.in(M(-0.55, 0.58, 0.18), () => { g.cyl(0.04, 0.035, 0.08, 6, CREAM, false, true); g.in(M(0, 0.08, 0), () => g.cyl(0.036, 0.036, 0.01, 6, rgb(0xd8b02a), false, true)); });
}
function toffeeStall(g) {
  booth(g, 0.72, 0.28, -0.3, { cols: [RED, YEL], seed: 481, wall: [rgb(0x5a2a22), rgb(0x4a1e18), rgb(0x6a3428)], top: 1.15 });
  for (let i = 0; i < (fine() ? 9 : 4); i++) { const x = -0.55 + (i % 5) * 0.14, z = 0.12 - Math.floor(i / 5) * 0.14; g.surf(K_PLAIN, 0.12, 0.1, 0.08); ball(g, x, 0.6, z, 0.045, i === 6 ? mix(SLIME, TOFFEE, 0.3) : TOFFEE, 7); g.surf(K_WOOD, 0.8); g.in(M(x, 0.64, z), () => g.cyl(0.005, 0.005, 0.1, 3, CREAM, false, true)); }
  g.in(M(0.4, 0.55, 0.0), () => { brazier(g, 0.28, FIRE_HOT, IRON, 3); g.surf(K_PLAIN, 0.35, 0.9); g.in(M(0, 0.3, 0), () => g.lathe([[0, 0], [0.13, 0.01], [0.15, 0.07]], nq(10), COPPER)); });
  if (fine(2)) g.in(M(0, 1.62, 0.62), () => { g.surf(K_PLAIN, 0.3); g.add(new THREE.SphereGeometry(0.14, nq(10), nq(7)), TOFFEE); g.surf(K_PLAIN, 0.6); for (const e of [-1, 1]) ball(g, e * 0.05, 0.03, 0.12, 0.02, CREAM, 4); g.tube([[-0.06, -0.04, 0.12], [0, -0.07, 0.13], [0.06, -0.04, 0.12]], 0.01, 3, CREAM, false); });
}
function trestleBenches(g) {
  const L = 2.7;
  g.surf(K_WOOD, 0.9); g.in(M(0, 0.62, 0), () => g.cbox(L, 0.05, 0.48, 0.01, woodTint(WOOD_L, 3)));
  for (const x of [-L / 2 + 0.25, L / 2 - 0.25]) for (const s of [-1, 1]) g.beamTo([x, 0.6, 0], [x + s * 0.12, 0, s * 0.18], 0.04, 0.04, 0.006, woodTint(WOOD, x + s));
  for (const z of [-0.45, 0.45]) { g.in(M(0, 0.36, z), () => g.cbox(L, 0.04, 0.2, 0.008, woodTint(WOOD, z))); for (const x of [-L / 2 + 0.2, 0, L / 2 - 0.2]) g.in(M(x, 0.17, z), () => g.cbox(0.05, 0.34, 0.16, 0.006, woodTint(WOOD_D, x))); }
  // the litter: paper cones, cups, a gnawed bone, a spilt jug
  g.surf(K_PLAIN, 0.8);
  for (let i = 0; i < 5; i++) { const x = -1.1 + i * 0.5; g.in(M(x, 0.645, (i % 2 ? 0.1 : -0.1)), () => (i % 2 ? g.cyl(0.035, 0.03, 0.08, 6, CREAM, false, true) : g.in(M(0, 0.02, 0, 0, i * 30, 90), () => g.cyl(0.0, 0.035, 0.1, 5, i % 4 ? RED : CREAM, false, false)))); }
  bone(g, [0.3, 0.66, 0.05], [0.55, 0.66, -0.05], 0.015, 3);
  g.in(M(-0.4, 0.66, 0.05, 0, 0, 90), () => { g.surf(K_PLAIN, 0.5, 0.3); g.lathe([[0, 0], [0.07, 0.02], [0.08, 0.12], [0.04, 0.2], [0.045, 0.22]], 6, rgb(0x8a6a4a)); });
  g.surf(K_PLAIN, 0.3, 0.1, 0.05); g.in(M(-0.6, 0.648, 0.08), () => g.cbox(0.3, 0.004, 0.2, 0.001, rgb(0x8a6a2a)));
}
// ---------- the entrance arch, 4 x 2 (walk-through): striped pillars, a curved board lit with bulbs, a jester's face ----------
function entranceArch(g) {
  for (const s of [-1, 1]) {
    g.surf(K_STONE, 0.9); g.in(M(s * 1.75, 0.15, 0), () => g.cbox(0.5, 0.3, 0.5, 0.02, stoneTint(rgb(0x6a6458), s)));
    bandPole(g, s * 1.75, 0, 3.0, 0.16, STRIPES, 0.3, 0.3);
    knob(g, s * 1.75, 3.45, 0, 0.2, GILT);
    if (fine(2)) for (let i = 0; i < 6; i++) { g.surf(K_PLAIN, 0.3, 0, 1.4); ball(g, s * 1.75 + 0.17, 0.6 + i * 0.45, 0.0, 0.03, BULBS[i % 4], 5); }
  }
  // the curved sign spanning the lane
  g.surf(K_WOOD, 0.85);
  const arc = (t) => [lerp(-1.75, 1.75, t), 3.0 + Math.sin(t * Math.PI) * 0.45];
  const n = fine(2) ? 16 : 6;
  for (let i = 0; i < n; i++) { const [x0, y0] = arc(i / n), [x1, y1] = arc((i + 1) / n); g.flat([[x0, y0 - 0.32, 0.05], [x1, y1 - 0.32, 0.05], [x1, y1 + 0.18, 0.05], [x0, y0 + 0.18, 0.05]], i % 2 ? rgb(0x2a1a2e) : rgb(0x341e38)); g.flat([[x0, y0 - 0.32, -0.05], [x0, y0 + 0.18, -0.05], [x1, y1 + 0.18, -0.05], [x1, y1 - 0.32, -0.05]], rgb(0x2a1a2e)); g.surf(K_PLAIN, 0.4, 0.85); g.flat([[x0, y0 + 0.18, 0.05], [x1, y1 + 0.18, 0.05], [x1, y1 + 0.18, -0.05], [x0, y0 + 0.18, -0.05]], GILT); g.flat([[x0, y0 - 0.32, -0.05], [x1, y1 - 0.32, -0.05], [x1, y1 - 0.32, 0.05], [x0, y0 - 0.32, 0.05]], GILT); g.surf(K_WOOD, 0.85); }
  if (fine(2)) for (const z of [0.055, -0.055]) for (let i = 0; i < (fine() ? 22 : 12); i++) { const t = (i + 0.5) / (fine() ? 22 : 12), [x, y] = arc(t); g.surf(K_PLAIN, 0.3, 0, 1.5); ball(g, x, y - 0.07, z, 0.03, BULBS[i % 4], 4); }
  if (fine()) for (const z of [0.06, -0.06]) for (let i = 0; i < 5; i++) { const t = 0.2 + i * 0.15, [x, y] = arc(t); g.in(M(x, y - 0.07, z, 0, z < 0 ? 180 : 0, 0), () => scrawl(g, 0.4, 0.2, 491 + i, [YEL])); }
  // a hooded plague-daemon leers from the keystone, imps clamber on the pillars' globes, flies everywhere
  g.in(M(0, 3.66, 0.04), () => daemonHead(g, 0.7, 9, { hood: true }));
  if (fine()) for (const e of [-1, 1]) g.in(M(e * 1.75, 3.62, 0, 0, e * 30, 0), () => imp(g, 0.42, 11 + e));
  flies(g, 0, 3.2, 0.2, 16, 0.6, 9);
  for (const z of [0.06, -0.06]) drips(g, [-1.6, 3.0, z], [1.6, 3.0, z], 10, 0.22, z > 0 ? 3 : 4);
  if (fine(2)) for (const z of [0.3, -0.3]) bunting(g, [-1.75, 2.6, z], [1.75, 2.6, z], 0.35, [RED, YEL, CREAM, PURP, SICK[0]], 497);
}
// ---------- the light-string pole, 1 x 1, and the pennant mast, 1 x 1 (lean: instanced; their strings are laid by boothFrame) ----------
const LP = { top: 2.85, arm: 0.42 };
function lightPole(g) {
  g.surf(K_WOOD, 0.9); g.in(M(0, 0, 0), () => g.cyl(0.055, 0.045, LP.top, 6, (x, y, z) => mul(WOOD, 0.75 + 0.35 * noise3(x * 20, y * 3, z * 20)), false, true));
  g.surf(K_STONE, 0.95); g.in(M(0, 0, 0), () => g.cyl(0.12, 0.1, 0.12, 6, rgb(0x6a6458), false, true));
  g.surf(K_WOOD, 0.9); g.in(M(0, LP.top - 0.25, 0), () => g.cbox(LP.arm * 2, 0.05, 0.05, 0.008, woodTint(WOOD_D, 3)));
  g.surf(K_PLAIN, 0.45, 0.8); for (const s of [-1, 1]) g.tube([[s * LP.arm, LP.top - 0.23, 0], [s * LP.arm, LP.top - 0.32, 0]], 0.008, 3, IRON, false);
  g.in(M(0, LP.top + 0.05, 0), () => { g.surf(K_PLAIN, 0.5, 0.8); g.cyl(0.06, 0.03, 0.06, 6, IRON, false, true); g.in(M(0, -0.02, 0), () => { g.surf(K_PLAIN, 0.6, 0.8); g.lathe([[0.04, -0.2], [0.08, -0.18], [0.08, -0.04], [0.05, 0]], 6, IRON); g.surf(K_PLAIN, 0.3, 0.05, 1.5); for (let i = 0; i < 3; i++) ball(g, Math.cos(i * 2.1) * 0.03, -0.1 - i * 0.025, Math.sin(i * 2.1) * 0.03, 0.05, BULBS[i], 5); }); });
  flies(g, 0, LP.top - 0.1, 0, 8, 0.2, 3);
}
const PM = { top: 3.4 };
function pennantMast(g) {
  bandPole(g, 0, 0, PM.top, 0.05, STRIPES, 0.34);
  g.surf(K_STONE, 0.95); g.cyl(0.11, 0.09, 0.1, 6, rgb(0x6a6458), false, true);
  knob(g, 0, PM.top + 0.07, 0, 0.08, GOLD);
  g.surf(K_CLOTH, 0.9);
  g.sheet(8, 4, (u, v) => { const fork = u > 0.62 ? (u - 0.62) / 0.38 : 0, wd = 0.34 * (1 - 0.35 * u); return [0.05 + u * 1.05 - fork * (1 - Math.abs(v - 0.5) * 2) * 0.32, PM.top - 0.25 + (v - 0.5) * wd - u * u * 0.12, Math.sin(u * 6) * 0.06 * u]; }, (x, y, z, nx, ny, nz, u, v) => { const c = Math.abs(v - 0.5) < 0.18 ? YEL : u < 0.5 ? RED : PURP; return hash1(Math.floor(u * 8), Math.floor(v * 4), 3) < 0.12 ? [0.05, 0.04, 0.03] : mix(c, MOULD_C, 0.35 * u); });
  flies(g, 0.5, PM.top - 0.3, 0, 8, 0.25, 5);
}
// ---------- the menagerie cage, 3 x 1 (lean: instanced): bars on blocks, straw, a slumped beast, a placard ----------
function menagerieCage(g) {
  const L = 2.6, B = 0.8, H = 1.35;
  for (const x of [-1.05, 1.05]) for (const z of [-0.3, 0.3]) { g.surf(K_STONE, 0.95); g.in(M(x, 0.08, z), () => g.cbox(0.24, 0.16, 0.24, 0.02, stoneTint(rgb(0x6a6458), x + z))); }
  g.surf(K_WOOD, 0.88); g.in(M(0, 0.2, 0), () => g.cbox(L, 0.08, B, 0.012, woodTint(rgb(0x5a3a22), 3)));
  g.in(M(0, 0.25 + H, 0), () => g.cbox(L + 0.06, 0.1, B + 0.06, 0.012, woodTint(rgb(0x6a1a14), 4)));
  for (const s of [-1, 1]) g.in(M(s * L / 2, 0.25 + H / 2, 0), () => g.cbox(0.06, H, B, 0.01, woodTint(rgb(0x5a3a22), s)));
  g.in(M(0, 0.25 + H / 2, -B / 2 + 0.03), () => g.cbox(L, H, 0.04, 0.008, woodTint(rgb(0x3a2a22), 7)));
  g.surf(K_PLAIN, 0.5, 0.8); for (let i = 0; i < 13; i++) g.in(M(-L / 2 + 0.1 + i * 0.2, 0.25 + H / 2, B / 2 - 0.02), () => g.cyl(0.014, 0.014, H, 4, IRON, false, false));
  g.surf(K_CLOTH, 0.95); g.in(M(0, 0.26, 0), () => g.cbox(L - 0.1, 0.03, B - 0.1, 0.01, (x, y, z) => mul(rgb(0xc8a850), 0.7 + 0.4 * noise3(x * 20, 1, z * 20))));
  // the slumped beast: a heap of mangy fur with a muzzle and an ear
  g.surf(K_PLAIN, 0.9); g.in(M(0.1, 0.3, -0.05), () => { g.add(new THREE.SphereGeometry(0.38, 8, 6).scale(1.5, 0.6, 0.8), (x, y, z) => mul(rgb(0x6a5a42), 0.7 + 0.4 * noise3(x * 10, y * 10, z * 10))); g.in(M(0.55, 0.05, 0.1), () => g.add(new THREE.SphereGeometry(0.16, 6, 5).scale(1.3, 0.9, 0.9), rgb(0x5a4a38))); });
  g.in(M(0, 0.25 + H + 0.22, B / 2 + 0.02), () => { g.surf(K_WOOD, 0.85); g.cbox(0.7, 0.24, 0.03, 0.006, CREAM); g.in(M(0, 0, 0.016), () => scrawl(g, 0.56, 0.12, 501, [RED])); });
  g.in(M(-1.0, 0.26, 0.3), () => tub(g, 0.09, 0.12, rgb(0x8a8a8a), 3));
  g.surf(K_PLAIN, 0.4, 0.85); g.in(M(L / 2 - 0.25, 0.25 + H / 2, B / 2), () => g.cbox(0.06, 0.1, 0.04, 0.008, BRASS));
  flies(g, 0.1, 0.7, 0, 12, 0.4, 502);
}
// ---------- the steam calliope, 2 x 2: a bank of brass whistles in a red and gilt case, a boiler behind, steam ----------
function caOrgan(g) {
  g.surf(K_WOOD, 0.85);
  g.in(M(0, 0.45, 0.1), () => g.cbox(1.7, 0.9, 0.9, 0.03, (x, y, z) => mul(RED, 0.75 + 0.3 * noise3(x * 3, y * 3, z * 3))));
  g.surf(K_PLAIN, 0.35, 0.9); for (const x of [-0.84, 0.84]) g.in(M(x, 0.45, 0.56), () => g.cbox(0.06, 0.9, 0.04, 0.01, GILT));
  g.in(M(0, 0.92, 0.1), () => g.cbox(1.76, 0.05, 0.96, 0.01, GILT));
  if (fine(2)) { g.in(M(-0.45, 0.45, 0.56), () => sunDisc(g, 0.7, GILT, { rays: 10 })); g.in(M(0.45, 0.45, 0.56), () => sunDisc(g, 0.7, GILT, { rays: 10 })); g.in(M(0, 0.5, 0.57), () => { g.surf(K_PLAIN, 0.6); g.add(new THREE.SphereGeometry(0.12, 8, 6).scale(1, 1.2, 0.4), mix(CREAM, FLESH, 0.3)); }); }
  // the whistle pipes in a rising bank
  const n = fine(2) ? 13 : 7;
  for (let i = 0; i < n; i++) { const x = -0.75 + (i * 1.5) / (n - 1), hh = 0.4 + 0.75 * Math.sin((i / (n - 1)) * Math.PI); g.surf(K_PLAIN, 0.3, 0.92); g.in(M(x, 0.95, 0.25), () => { g.cyl(0.045, 0.045, hh, nq(8), BRASS, false, false); g.in(M(0, hh, 0), () => g.lathe([[0.045, 0], [0.06, 0.04], [0.05, 0.08], [0, 0.08]], nq(8), GILT)); if (fine()) { g.surf(K_PLAIN, 1); g.in(M(0, hh * 0.35, 0.046), () => g.flat([[-0.02, -0.02, 0], [0.02, -0.02, 0], [0.02, 0.02, 0], [-0.02, 0.02, 0]], VOID)); } }); }
  // the boiler behind and its stack, a drum and a cymbal on cranks
  g.surf(K_PLAIN, 0.4, 0.85);
  g.in(M(0, 0.55, -0.55), () => { g.in(M(-0.6, 0, 0, 0, 0, -90), () => g.cyl(0.32, 0.32, 1.2, nq(12), mix(COPPER, IRON, 0.4), true, true)); });
  g.in(M(0.45, 0.85, -0.55), () => g.cyl(0.08, 0.1, 0.9, nq(8), SOOT, false, true));
  if (fine(2)) { g.in(M(-0.95, 0.5, 0.3, 0, 90, 0), () => { g.surf(K_WOOD, 0.8); g.in(M(0, 0, -0.12, 90, 0, 0), () => g.cyl(0.22, 0.22, 0.24, nq(12), RED, true, true)); }); g.surf(K_PLAIN, 0.3, 0.9); g.in(M(0.95, 1.0, 0.3), () => g.cyl(0.18, 0.18, 0.01, nq(12), BRASS, true, true)); }
  g.in(M(0, 2.05, 0.3), () => daemonHead(g, 0.34, 425, { hood: true }));
  drips(g, [-0.85, 0.92, 0.56], [0.85, 0.92, 0.56], 10, 0.2, 426);
}
function caSteam(g) { for (let i = 0; i < 3; i++) g.in(M(-0.5 + i * 0.5, 0, 0), () => plume(g, 0.45, rgb(0xe8ece4), i, 0)); }
function calliope(def, w, h) {
  const [root, g] = rootFor(w, h);
  part('caOrgan', caOrgan, 3, g);
  const steam = part('caSteam', caSteam, 2, g);
  const pose = (t) => { const k = (t * 0.6) % 1; steam.position.set(0, 2.0 + k * 0.6, 0.25); steam.scale.setScalar(0.5 + k); steam.visible = k < 0.85; };
  pose(0);
  return finish(root, { pose });
}
// ---------- the ticket arch, 4 x 2: two kiosks under an ADMIT ONE header, turnstile bars between ----------
function ticketArch(g) {
  for (const s of [-1, 1]) g.in(M(s * 1.55, 0, 0), () => {
    panel(g, [-0.36, 0, 0.36], [0.36, 0, 0.36], [0.36, 0.7, 0.36], [-0.36, 0.7, 0.36], stripes(6), STRIPES, 511 + s);
    panel(g, [-0.36, 0, -0.36], [-0.36, 0, 0.36], [-0.36, 0.7, 0.36], [-0.36, 0.7, -0.36], stripes(6), STRIPES, 513 + s);
    panel(g, [0.36, 0, 0.36], [0.36, 0, -0.36], [0.36, 0.7, -0.36], [0.36, 0.7, 0.36], stripes(6), STRIPES, 515 + s);
    panel(g, [0.36, 0, -0.36], [-0.36, 0, -0.36], [-0.36, 0.7, -0.36], [0.36, 0.7, -0.36], stripes(6), STRIPES, 517 + s);
    g.surf(K_WOOD, 0.85); g.in(M(0, 0.72, 0), () => g.cbox(0.8, 0.05, 0.8, 0.01, woodTint(RED, s)));
    for (const [x, z] of [[-0.36, 0.36], [0.36, 0.36], [-0.36, -0.36], [0.36, -0.36]]) post(g, x, z, 1.55, 0.03, CREAM, s, 0.7);
    g.surf(K_PLAIN, 1); g.flat([[-0.3, 0.8, 0.37], [0.3, 0.8, 0.37], [0.3, 1.5, 0.37], [-0.3, 1.5, 0.37]], mul(VOID, 3));
    g.surf(K_WOOD, 0.85); g.in(M(0, 2.3, 0), () => g.cbox(0.9, 0.06, 0.9, 0.012, woodTint(RED, 3)));
    g.in(M(0, 2.33, 0), () => g.add(new THREE.ConeGeometry(0.55, 0.35, 4).rotateY(Math.PI / 4).translate(0, 0.17, 0), (x, y, z) => (Math.floor((Math.atan2(z, x) / TAU) * 8 + 8) % 2 ? RED : CREAM)));
  });
  // the header and its lettering both ways
  g.in(M(0, 2.0, 0), () => { sign(g, 2.5, 0.36, 519, { col: YEL, edge: RED, ink: [RED] }); g.in(M(0, 0, 0, 0, 180, 0), () => sign(g, 2.5, 0.36, 520, { col: YEL, edge: RED, ink: [RED] })); });
  bulbs(g, [-1.15, 2.22, 0.03], [1.15, 2.22, 0.03], fine() ? 13 : 7);
  // the turnstile bars and the box of torn tickets
  for (const x of [-0.6, 0, 0.6]) { g.surf(K_PLAIN, 0.4, 0.85); g.in(M(x, 0, 0), () => g.cyl(0.04, 0.04, 0.8, 6, IRON, false, true)); for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU + x; g.surf(K_PLAIN, 0.45, 0.85); g.tube([[x, 0.75, 0], [x + Math.cos(a) * 0.3, 0.75, Math.sin(a) * 0.3]], 0.015, 4, STEEL, true); } }
  if (fine(2)) g.in(M(1.1, 0, 0.55), () => { crate(g, 0.22, 3, WOOD_L); g.surf(K_PLAIN, 0.8); for (let k = 0; k < 5; k++) g.in(M((hash1(k, 1) - 0.5) * 0.3, 0.23 + 0.01 * k, (hash1(k, 2) - 0.5) * 0.2, 0, k * 40, 0), () => g.flat([[-0.04, 0, -0.02], [0.04, 0, -0.02], [0.04, 0, 0.02], [-0.04, 0, 0.02]], YEL)); });
  g.in(M(0, 2.5, 0), () => daemonHead(g, 0.36, 521, { pair: true }));
  flies(g, 0, 1.0, 0.3, 12, 0.5, 522);
}
// ---------- rubbish and a balloon seller (lean: instanced) ----------
function trashHeap(g) {
  pad(g, 1.8, 1.7, 0.08, mix(DIRT, ROT_D, 0.4), 521, { inset: 0.08, nu: 24, nv: 5 });
  const rnd = rng(523);
  g.surf(K_PLAIN, 0.8);
  for (let i = 0; i < 6; i++) g.in(M((rnd() - 0.5) * 1.2, 0.08, (rnd() - 0.5) * 1.1, rnd() * 50, rnd() * 360, 80), () => g.cyl(0, 0.045, 0.14, 5, [CREAM, RED, YEL][i % 3], false, false));
  for (let i = 0; i < 4; i++) { g.surf(K_PLAIN, 0.4, 0.05, 0.05); g.in(M((rnd() - 0.5) * 1.2, 0.06, (rnd() - 0.5) * 1.1, 0, rnd() * 360, 0), () => g.add(new THREE.SphereGeometry(0.08, 6, 3, 0, TAU, 0, 1.6).scale(1.2, 0.35, 1), BULBS[i % 4])); }
  for (let i = 0; i < 4; i++) { g.surf(K_PLAIN, 0.7); ball(g, (rnd() - 0.5) * 1.1, 0.1, (rnd() - 0.5) * 1.0, 0.05, mix(RED, ROT, 0.5 * rnd()), 5); }
  bone(g, [-0.3, 0.12, 0.2], [0.05, 0.14, 0.35], 0.022, 7); bone(g, [0.2, 0.1, -0.3], [0.45, 0.13, -0.1], 0.02, 8);
  g.in(M(0.35, 0.08, 0.3, 0, 30, 0), () => skull(g, 0.8, true));
  g.in(M(-0.4, 0.06, -0.3, 90, 20, 0), () => { g.surf(K_WOOD, 0.85); g.lathe([[0.14, 0], [0.16, 0.12], [0.15, 0.3]], 6, rgb(0x6a4a2a), 0, Math.PI * 1.3); });
  g.surf(K_CLOTH, 0.9); g.in(M(0.1, 0.12, -0.05, 20, 40, 60), () => { g.add(new THREE.SphereGeometry(0.07, 6, 4), rgb(0xd8b8a0)); g.cbox(0.12, 0.22, 0.08, 0.02, PINK); });
  flies(g, 0, 0.45, 0, 18, 0.5, 524);
}
function balloonSeller(g) {
  g.surf(K_WOOD, 0.85); g.in(M(0, 0, 0), () => g.cyl(0.03, 0.03, 1.4, 5, woodTint(WOOD, 3), false, true));
  g.in(M(0.25, 0, 0.2), () => { wheelAt(g, 0, -0.14, 0.12, RED, CREAM, 1); g.surf(K_WOOD, 0.85); g.in(M(0.05, 0.26, 0), () => g.cbox(0.34, 0.14, 0.3, 0.01, woodTint(RED, 3))); g.surf(K_PLAIN, 0.45, 0.85); g.in(M(0.1, 0.33, 0), () => g.cyl(0.04, 0.04, 0.3, 6, STEEL, false, true)); });
  const rnd = rng(531), cols = [RED, YEL, rgb(0x3a7ad8), PINK, SLIME, PURP, rgb(0xe8802a)];
  for (let i = 0; i < 12; i++) {
    const a = rnd() * TAU, r = 0.08 + rnd() * 0.32, y = 2.0 + rnd() * 0.55, x = Math.cos(a) * r, z = Math.sin(a) * r, pus = i === 7;
    g.surf(K_CLOTH, 0.7); g.tube([[0, 1.38, 0], [x * 0.5, (1.38 + y) / 2, z * 0.5], [x, y - 0.13, z]], 0.003, 3, CREAM, false);
    g.surf(K_PLAIN, 0.25, 0.1, pus ? 0.4 : 0.05); g.in(M(x, y, z), () => g.add(new THREE.SphereGeometry(0.13, 6, 5).scale(1, 1.2, 1), pus ? mix(PUS, SLIME, 0.3) : cols[i % cols.length]));
  }
}
// ---------- the troupe caravan, 3 x 1 (lean: instanced): a barrel-roofed living wagon, painted panels, steps, shafts down ----------
function troupeCaravan(g) {
  const L = 2.3, B = 0.82, y0 = 0.45, H = 0.95;
  wheelAt(g, -0.65, -0.46, 0.38, rgb(0x2a5a2a), YEL, 1); wheelAt(g, -0.65, 0.46, 0.38, rgb(0x2a5a2a), YEL, 2); wheelAt(g, 0.75, -0.46, 0.3, rgb(0x2a5a2a), YEL, 3); wheelAt(g, 0.75, 0.46, 0.3, rgb(0x2a5a2a), YEL, 4);
  g.surf(K_WOOD, 0.88); g.in(M(0, y0, 0), () => g.cbox(L, 0.1, B, 0.015, woodTint(WOOD_D, 3)));
  const body = (x, y, z) => { const px = Math.abs(((x + 4) / 0.38) % 1 - 0.5) > 0.44, py = Math.abs(y / H) > 0.42; return px || py ? GILT : mul(mix(RED, rgb(0x2a5a2a), Math.floor((x + 4) / 0.38) % 2 ? 0 : 0.85), 0.85 + 0.2 * noise3(x * 4, y * 4, z * 4)); };
  g.in(M(0, y0 + H / 2 + 0.05, 0), () => g.cbox(L, H, B, 0.02, body));
  // the barrel roof and its little chimney
  g.surf(K_ROOF, 0.85); g.in(M(-L / 2 - 0.06, y0 + H + 0.05, 0, 0, 0, -90), () => g.lathe([[B / 2 + 0.06, 0], [B / 2 + 0.06, L + 0.12]], 8, (x, y, z) => mul(rgb(0x2a4a2a), 0.8 + 0.3 * noise3(x * 4, y * 4, z * 4)), Math.PI * 0.05 + Math.PI, Math.PI * 1.95));
  g.surf(K_PLAIN, 0.5, 0.75); g.in(M(0.6, y0 + H + 0.3, -0.15), () => g.cyl(0.04, 0.045, 0.35, 6, SOOT, false, true));
  // the back door, its steps folded down, a lantern
  g.surf(K_WOOD, 0.85); g.in(M(-L / 2 - 0.01, y0 + 0.5, 0), () => g.cbox(0.02, 0.75, 0.42, 0.005, rgb(0x6a1a14)));
  for (let i = 0; i < 3; i++) g.in(M(-L / 2 - 0.12 - i * 0.1, y0 - 0.12 - i * 0.14, 0), () => g.cbox(0.12, 0.03, 0.4, 0.005, woodTint(WOOD_L, i)));
  g.surf(K_PLAIN, 0.3, 0, 1.2); g.in(M(-L / 2 - 0.05, y0 + 1.0, 0.3), () => g.cbox(0.06, 0.1, 0.06, 0.01, BULB));
  // the little window each side, and the shafts down at the front
  g.surf(K_PLAIN, 0.3, 0, 0.5); for (const s of [-1, 1]) g.in(M(0.1, y0 + 0.62, s * (B / 2 + 0.006)), () => g.cbox(0.34, 0.24, 0.004, 0.002, mix(BULB, rgb(0x2a2a2a), 0.4)));
  for (const s of [-1, 1]) g.beamTo([L / 2, y0, s * 0.3], [L / 2 + 0.75, 0.04, s * 0.34], 0.05, 0.05, 0.008, woodTint(WOOD, s));
  drips(g, [-1.15, 1.45, 0.47], [1.15, 1.45, 0.47], 8, 0.2, 532);
}

/** the theatre bench, 4 x 1 (lean: instanced): a long pew with a back on three trestles */
function theatreBench(g) {
  const L = 3.8;
  g.surf(K_WOOD, 0.9); g.in(M(0, 0.4, 0.05), () => g.cbox(L, 0.05, 0.36, 0.01, woodTint(rgb(0x6a4a2a), 3)));
  g.in(M(0, 0.72, -0.16, -10, 0, 0), () => g.cbox(L, 0.3, 0.04, 0.008, woodTint(rgb(0x5a3a22), 5)));
  for (const x of [-L / 2 + 0.2, 0, L / 2 - 0.2]) { g.in(M(x, 0.2, 0.05), () => g.cbox(0.06, 0.4, 0.32, 0.008, woodTint(WOOD_D, x))); g.in(M(x, 0.6, -0.16), () => g.cbox(0.05, 0.4, 0.04, 0.006, woodTint(WOOD_D, x + 1))); }
  g.surf(K_PLAIN, 0.8); g.in(M(L / 2 - 0.6, 0.43, 0.1, 0, 20, 0), () => g.cbox(0.1, 0.01, 0.07, 0.002, YEL));
}

// =====================================================================================================
// exports
// =====================================================================================================
const lean = (key, make) => solid(key, make, 1);
/** a long lean piece whose length follows the footprint (the hoardings and the big top's canvas) */
const span = (key, make, variants = 1) => (def, w, h, place) => {
  const L = Math.max(w, h), v = variants > 1 && place ? Math.floor(hash1(place.x | 0, place.y | 0, 7) * variants) : 0;
  const [root, g] = rootFor(w, h); part(`${key}:${L}:${v}`, (q) => make(q, L, v), 1, g); return finish(root);
};
export const structures = {
  // ---- the mini-game nodes ----
  /** the Wheel of Misfortune, 2 x 2: turns with item.state.angle */
  cbMisfortuneWheel: misfortuneWheel,
  /** the toad-weight's balance and its bloated toad, 3 x 2 */
  cbToadScale: toadScale,
  /** the Gallery of the Damned, 4 x 2: its daemon boards pop up with item.state.targets */
  cbGalleryBooth: galleryBooth,
  /** the Gallery's conveyor (stretch x 1): carries item.state.conveyor.n captives */
  cbGalleryConveyor: galleryConveyor,
  /** Dunk the Witch-Finder, 2 x 2: drops at item.state.dunkedAt */
  cbDunkTank: dunkTank,
  cbMysteryMeat: solid('mysteryMeat', mysteryMeat),
  cbFoodStall: solid('foodStall', foodStall),
  /** the lasso game's boiling vat, 2 x 2 */
  cbLassoVat: lassoVat,
  cbZoltanTent: zoltanTent,
  /** a freakshow pavilion, 3 x 3 (lean: there are a score of them) */
  cbFreakPavilion: lean('freakPavilion', freakPavilion),
  /** the Pox-Schnapps still, 3 x 3: its gauge follows the work, the ale flood makes it roar */
  cbCopperStill: copperStill,
  cbAleTaps: aleTaps,
  cbBileKegs: lean('bileKegs', (g) => caskStack(g, 11, true)),
  /** the acrobats' anchor, 1 x 1: its rope to the high rigging is cut with item.state.ropes */
  cbRiggingAnchor: riggingAnchor,
  cbPenFence: lean('penFence', penFence),
  cbStageControls: stageControls,
  /** the ventriloquist's box, 2 x 1: the dummy leaves its lid while item.state.dummy walks */
  cbDummyBox: dummyBox,
  cbTheatreBench: lean('theatreBench', theatreBench),
  cbFeedTrough: solid('feedTrough', feedTrough),
  cbPlagueToadPen: plagueToadPen,
  cbLeechWagon: solid('leechWagon', leechWagon),
  cbCandiedGrubs: solid('candiedGrubs', candiedGrubs),
  /** a goldfish bowl, 2 x 2: small, cracked or the deep giant (s.bowl), whose glass breaks */
  cbGoldfishBowl: goldfishBowl,
  /** the Pox-Striker, 1 x 1: the puck rises with item.state.puck, the bell rings at rungAt */
  cbPoxStriker: poxStriker,
  cbSilkRafter: silkRafter,
  /** the cannon-catch net, 3 x 2: bounces with item.state.strikes */
  cbCatchNet: catchNet,
  cbPopcornStand: popcornStand,
  /** Festerglut's vat, 2 x 2 */
  cbFesterVat: festerVat,
  // ---- the engineers' carnival works ----
  cbBoneHeap: solid('boneHeap', boneHeapW),
  cbBoneBarricade: solid('boneBarricade', boneBarricade),
  cbBonePalisade: solid('bonePalisade', bonePalisade),
  cbRicketyTower: solid('ricketyTower', ricketyTower),
  cbGreaseTent: solid('greaseTent', greaseTent),
  // ---- the zone boundaries (lean) ----
  cbHoarding: span('hoarding', hoarding, 3),
  cbHoardPost: lean('hoardPost', hoardPost),
  cbCanvasWall: span('canvasWall', canvasWall),
  // ---- the troupe's attractions, food and dressing ----
  cbMirrorBooth: solid('mirrorBooth', mirrorBooth),
  cbFreakTent: solid('freakTent', freakTent),
  cbSideStage: solid('sideStage', sideStage),
  cbRingToss: lean('ringToss', ringToss),
  cbDuckPond: duckPond,
  cbCoconutShy: lean('coconutShy', coconutShy),
  cbFortuneBooth: fortuneBooth,
  cbPopGunGallery: popGunGallery,
  cbWeightRack: solid('weightRack', weightRack),
  cbPopcornCart: lean('popcornCart', popcornCart),
  cbFlossStall: lean('flossStall', flossStall),
  cbSausageStall: lean('sausageStall', sausageStall),
  cbToffeeStall: lean('toffeeStall', toffeeStall),
  cbTrestleBenches: lean('trestleBenches', trestleBenches),
  cbEntranceArch: solid('entranceArch', entranceArch),
  cbLightPole: lean('lightPole', lightPole),
  cbPennantMast: lean('pennantMast', pennantMast),
  cbMenagerieCage: lean('menagerieCage', menagerieCage),
  cbCalliope: calliope,
  cbTicketArch: solid('ticketArch', ticketArch),
  cbTrashHeap: lean('trashHeap', trashHeap),
  cbCarnBarrels: lean('carnBarrels', (g) => caskStack(g, 13, false)),
  cbCarnCrates: lean('carnCrates', propCrates),
  cbTroupeCaravan: lean('troupeCaravan', troupeCaravan),
  cbBalloonSeller: lean('balloonSeller', balloonSeller),
};
/** the carnival's guns (registry.js adds them to SIEGE: models.js buildWeapon looks there first) */
export const weapons = {
  cbGalleryTurret: () => gun(['gtBase', gtBase], ['gtTop', gtTop], 0.56, [0.78, 0.75]),
  cbHarpoonGun: () => gun(['hgBase', hgBase], ['hgTop', hgTop], 0.72, [1.2, 0.95]),
  cbPusMortar: () => gun(['pmBase', pmBase], ['pmTop', pmTop], 0.38, [0.3, 0.75]),
  cbHarpoonBolter: () => gun(['hbBase', hbBase], ['hbTop', hbTop], 0.47, [0.75, 0.56]),
  cbBarkerCannon: () => gun(['bcBase', bcBase], ['bcTop', bcTop], 0.34, [0.85, 0.42]),
};

// =====================================================================================================
// boothFrame: the nodes follow their item's state; the dressing between pieces is laid once per battle
// =====================================================================================================
const BUNT = [RED, YEL, CREAM, PURP, SICK[0], PINK];
/** every game, ride and boss item by the structure indices it owns */
function itemsBySi(b) {
  const out = new Map();
  if (b.carnival) for (const z of b.carnival.zones) for (const list of ['games', 'rides', 'bosses']) for (const it of z[list] || []) for (const si of it.sis || []) out.set(si, it);
  return out;
}
/** pairs of nearby pieces of one type, each joined to its nearest one or two within reach */
function pairs(view, type, reach, most) {
  const b = view.b, idx = [];
  b.structures.forEach((s, i) => { if (s.type === type && !s.destroyed && view.structModels[i]) idx.push(i); });
  const seen = new Set(), out = [];
  for (const i of idx) {
    const a = b.structures[i], near = [];
    for (const j of idx) { if (j === i) continue; const c = b.structures[j], d = Math.hypot(c.x - a.x, c.y - a.y); if (d > 1.5 && d <= reach) near.push([d, j]); }
    near.sort((p, q) => p[0] - q[0]);
    for (const [, j] of near.slice(0, most)) { const k = i < j ? `${i}:${j}` : `${j}:${i}`; if (!seen.has(k)) { seen.add(k); out.push([i, j]); } }
  }
  return out;
}
/** the door gaps in the zone boundaries: runs of boundary tiles with nothing built on them */
function doorRuns(b) {
  const C = b.carnival; if (!C || !C.zoneMap || !b.sid) return [];
  const W = b.W, H = b.H, Z = C.zoneMap, seen = new Uint8Array(W * H), out = [];
  const open = (x, y) => x >= 0 && y >= 0 && x < W && y < H && Z[y * W + x] === 0 && !b.sid[y * W + x];
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    if (seen[y * W + x] || !open(x, y)) continue;
    const q = [[x, y]]; seen[y * W + x] = 1; let x0 = x, x1 = x, y0 = y, y1 = y, n = 0;
    while (q.length && n < 40) { const [cx, cy] = q.pop(); n++; x0 = Math.min(x0, cx); x1 = Math.max(x1, cx); y0 = Math.min(y0, cy); y1 = Math.max(y1, cy); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = cx + dx, ny = cy + dy; if (open(nx, ny) && !seen[ny * W + nx]) { seen[ny * W + nx] = 1; q.push([nx, ny]); } } }
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    if (n >= 3 && n <= 14 && Math.min(w, h) <= 2) out.push({ x: x0, y: y0, w, h });
  }
  return out;
}
/** a door arch spanning L (across local X): striped posts, a lettered header with bulbs, a pennant */
function doorArch(g, L) {
  const hx = L / 2 + 0.2, H = 2.55;
  for (const s of [-1, 1]) { bandPole(g, s * hx, 0, H, 0.08, [PURP, YEL], 0.26); knob(g, s * hx, H + 0.06, 0, 0.1, GILT); }
  g.surf(K_WOOD, 0.85); g.in(M(0, H - 0.12, 0), () => g.cbox(L + 0.5, 0.36, 0.06, 0.01, rgb(0x2a1a2e)));
  g.surf(K_PLAIN, 0.4, 0.85); for (const y of [H - 0.3, H + 0.06]) g.in(M(0, y, 0), () => g.cbox(L + 0.5, 0.03, 0.08, 0.006, GILT));
  for (const z of [0.035, -0.035]) g.in(M(0, H - 0.12, z, 0, z < 0 ? 180 : 0, 0), () => scrawl(g, L * 0.7, 0.18, 541 + L, [YEL, PINK]));
  g.surf(K_PLAIN, 0.3, 0, 1.5);
  const nb = Math.round(L * 2.4);
  for (let i = 0; i < nb; i++) for (const z of [0.05, -0.05]) ball(g, -L / 2 - 0.1 + (i + 0.5) * ((L + 0.2) / nb), H + 0.11, z, 0.026, BULBS[i % 4], 4);
  g.in(M(0, H + 0.4, 0), () => daemonHead(g, 0.46, Math.round(L), { hood: true }));
  for (const s of [-1, 1]) g.in(M(s * hx, H + 0.16, 0), () => skull(g, 0.9, true));
  for (const z of [0.04, -0.04]) drips(g, [-L / 2, H - 0.3, z], [L / 2, H - 0.3, z], Math.round(L * 2), 0.18, z > 0 ? 1 : 2);
}
/** the carnival banner's dressing: a striped sleeve, a jester's three-pointed crown, a maypole of bunting */
function bannerDress(g, H) {
  bandPole(g, 0, 0, H - 0.3, 0.085, [RED, CREAM], 0.32, 0.0);
  g.in(M(0, H - 0.05, 0), () => daemonHead(g, 0.4, 5, { pair: true }));
  g.in(M(0, H + 0.3, 0), () => {
    g.surf(K_CLOTH, 0.85);
    for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU; g.tube([[0, 0, 0], [Math.cos(a) * 0.2, 0.22, Math.sin(a) * 0.2], [Math.cos(a) * 0.36, 0.12, Math.sin(a) * 0.36]], [0.12, 0.07, 0.02], 6, [RED, PURP, YEL][k], true); g.surf(K_PLAIN, 0.3, 0.9); ball(g, Math.cos(a) * 0.37, 0.09, Math.sin(a) * 0.37, 0.045, GOLD, 6); g.surf(K_CLOTH, 0.85); }
  });
  for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + 0.3, gx = Math.cos(a) * 2.2, gz = Math.sin(a) * 2.2; bunting(g, [0, H - 0.4, 0], [gx, 0.35, gz], 0.25, BUNT, 551 + k); post(g, gx, gz, 0.4, 0.025, WOOD, k); }
}
/** lay the dressing that runs between pieces: light strings, bunting, door arches, the carnival banners */
function dress(view) {
  const b = view.b, grp = new THREE.Group(), pos = (i) => view.structModels[i].position;
  grp.name = 'carnivalDressing';
  const prev = TIER; TIER = 1;
  try {
    // light strings, arm tip to arm tip, between neighbouring poles
    const L = pairs(view, 'lightPole', 7.5, 2), lights = new Geo();
    for (const [i, j] of L) {
      const a = pos(i), c = pos(j), sx = Math.sign(c.x - a.x) || 1, sz = Math.abs(c.x - a.x) > Math.abs(c.z - a.z) ? 0 : Math.sign(c.z - a.z);
      const p = [a.x + (sz ? 0 : sx * LP.arm), a.y + LP.top - 0.3, a.z], q = [c.x - (sz ? 0 : sx * LP.arm), c.y + LP.top - 0.3, c.z];
      sling(lights, p, q, 0.32 + 0.02 * Math.hypot(c.x - a.x, c.z - a.z), 0.008, [0.12, 0.1, 0.09], Math.round(Math.hypot(c.x - a.x, c.z - a.z) * 1.6));
    }
    if (lights.n) grp.add(meshOf(lights.build()));
    // bunting between pennant masts and from them to the nearest light pole
    const P = pairs(view, 'pennantMast', 8.5, 1), flags = new Geo();
    for (const [i, j] of P) { const a = pos(i), c = pos(j); bunting(flags, [a.x, a.y + PM.top - 0.45, a.z], [c.x, c.y + PM.top - 0.45, c.z], 0.45, BUNT, i); }
    if (flags.n) grp.add(meshOf(flags.build()));
    // an arch over every door in the zone boundaries
    const arches = new Geo();
    for (const d of doorRuns(b)) {
      const along = d.w >= d.h, len = along ? d.w : d.h, cx = d.x + d.w / 2, cz = d.y + d.h / 2;
      arches.in(M(cx, Math.max(0, view.groundY ? view.groundY(Math.floor(cx), Math.floor(cz)) : 0), cz, 0, along ? 0 : 90, 0), () => doorArch(arches, len));
    }
    if (arches.n) grp.add(meshOf(arches.build()));
  } finally { TIER = prev; }
  dressBanners(view);
  grp.traverse((c) => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
  return grp;
}
/** the carnival banners on the rally points (their marks can appear after the first frame, so this is retried) */
function dressBanners(view) {
  const b = view.b;
  if (!b || !b.cmd || !view.pointMarks) return;
  const prev = TIER; TIER = 1;
  try {
    for (const p of b.cmd.points) {
      const pm = view.pointMarks.get(p.id);
      if (!pm || !p.banner || !pm.g || pm.g.userData.cbDressed) continue;
      const m = meshOf(geoOnce(`booth:banner:${pm.H}`, () => { const q = new Geo(); bannerDress(q, pm.H); return q.build(); }));
      m.castShadow = true; pm.g.add(m); pm.g.userData.cbDressed = true;
    }
  } finally { TIER = prev; }
}
/** (re)bind the animators to their items; lay the dressing when the battle is new */
function bind(view, st) {
  const b = view.b, fresh = !st || st.b !== b;
  if (fresh && st && st.group) { view.root.remove(st.group); st.group.traverse((c) => { if (c.isMesh) c.geometry.dispose(); }); }
  const out = { b, models: view.structModels, n: view.structModels.length, live: [], group: fresh ? null : st.group, last: st ? st.last : undefined };
  const its = itemsBySi(b);
  view.structModels.forEach((m, si) => {
    if (!m || !(m.userData.booth || m.userData.boothSetup)) return;
    const ctx = { b, view, si, s: b.structures[si], it: its.get(si) || null, S: {}, tick: b.tick, t: 0, dt: 0.016 };
    ctx.S = ctx.it ? ctx.it.state || {} : {};
    if (m.userData.boothSetup && !m.userData.boothDone) { try { m.userData.boothSetup(ctx); } catch (err) { console.info('[booths] setup failed', err); } m.userData.boothDone = true; }
    if (m.userData.booth) out.live.push({ m, si, it: ctx.it, ctx });
  });
  if (fresh && b.carnival) { out.group = dress(view); view.root.add(out.group); }
  return out;
}
/** every frame (landView, through registry.BOOTHS.frame) */
export function boothFrame(view, alpha, t) {
  const b = view.b;
  if (!b || !view.structModels || !view.root) return;
  let st = view.boothState;
  if (!st || st.b !== b || st.models !== view.structModels || st.n !== view.structModels.length) st = view.boothState = bind(view, st);
  if (b.carnival && (st.bannerTurn = (st.bannerTurn || 0) + 1) % 90 === 1) dressBanners(view);
  if (!st.live.length) return;
  const dt = st.last === undefined ? 0.016 : Math.min(0.1, Math.max(0, t - st.last));
  st.last = t;
  const tick = b.tick + alpha;
  for (const e of st.live) {
    if (!e.m.visible) continue;
    const c = e.ctx;
    c.tick = tick; c.t = t; c.dt = dt; c.S = e.it ? e.it.state || {} : {};
    e.m.userData.booth(c);
  }
}
/** the preview's hook: run a piece's setup and animator on a made-up item state (tools in the scratchpad use it) */
export function previewPose(m, S = {}, o = {}) {
  const c = { b: o.b || { units: [], tick: o.tick ?? 100 }, view: null, si: o.si ?? 0, s: o.s || {}, it: o.it || null, S, tick: o.tick ?? 100, t: o.t ?? 1, dt: o.dt ?? 1 };
  if (m.userData.boothSetup) m.userData.boothSetup(c);
  if (m.userData.booth && o.from) { c.S = o.from; m.userData.booth(c); c.tick += 2; c.S = S; }
  if (m.userData.booth) for (let k = 0; k < (o.steps || 1); k++) { m.userData.booth(c); c.tick += 1; c.t += 0.05; }
  return m;
}
