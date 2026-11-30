// The Carnival of Chaos: its rides, sculpted (owned by the RIDE-MODELS agent).
//
//   structures[def.model](def, w, h, place) -> Group centred on its footprint, resting on y = 0
//     the engine's rides (src/engine/rides.js; their props in src/data/structures.js CARNIVAL_STRUCTURES):
//       rideTeacup rideTurnstile rideBumperRail rideMaggotGoRound rideScrambler rideTiltAWhirl rideGravyChute
//       rideMirrorHall rideRapidsWeir rideYeastVat rideCoasterStation rideBoneGrinder rideTunnelMouth
//       rideGondolaPylon rideFlyPylon rideCentipedeBurrow rideWheelOfFortune rideDropTower rideCannonMortar
//       rideTrapezeRig ridePier rideDeck ridePendulumFrame
//     the troupe's ride buildings (src/data/carnivalTroupe.js): rideCarousel rideSwings rideBumperRink
//       rideTeacupSpinner rideCoasterTrestle ridePlummet rideHauntedHouse rideHelterSkelter rideChairOPlane
//   rigs[kind](it, ctx) -> { root, frame(it, alpha, t, ctx) }: what a ride draws in the world beside its props
//     (its cars, cables, tracks and water), driven from the engine's item state (see rideView.js)
//   ridePose on a prop model's userData: (it, alpha, t) poses the prop's moving parts from the item state
//   rideCamera(camera): the view hands over its camera each frame, so every piece here picks its own detail level
//
// The troupe's rides belong to no engine item: they run on the clock. Built with the carnival kit (repeated here,
// as props/carnival.js keeps it private), three detail levels per geometry (setLod-compatible userData.lod).
// Nothing here calls Math.random(): every shape is seeded. Fronts face +Z.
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
const qual = () => QUAL[getDetail()] || 1;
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
const BONE = rgb(0xcfc4a0), BONE_OLD = rgb(0xa89a78), GOLD = rgb(0xa8843a), BRASS = rgb(0x8a6a30), RUST = rgb(0x8a4520), SOOT = rgb(0x1a1a1e);
const EMBER = [1.0, 0.3, 0.03], GHOST = [0.22, 1.0, 0.12], FROST = [0.2, 0.62, 1.0], DRAKE = [1.0, 0.42, 0.04];
const geoCache = new Map();
/** a geometry built once per detail preset */
function geoOnce(key, make) { const k = `${key}|${getDetail()}|${LV}`; if (!geoCache.has(k)) geoCache.set(k, make()); return geoCache.get(k); }
const structCache = new Map();
/** build once per key and detail preset; make(g) draws the building. Placements share the geometry. */
function struct(key, make) {
  const k = `${key}|${getDetail()}`;
  if (!structCache.has(k)) { const g = new Geo(); make(g); structCache.set(k, g.build()); }
  return meshOf(structCache.get(k));
}
// segment counts scale with the detail preset and with the level of detail being built (LV: 0 near .. 2 far)
let LV = 0;
const LQ = [1, 0.5, 0.3];
const nq = (n) => Math.max(3, Math.round(n * qual() * LQ[LV]));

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
function skull(g, s = 1, coarse = false) { const k = g.kind; g.surf(K_PLAIN, 0.75); g.in(M(0, 0, 0, 0, 0, 0, s), () => g.add(skullGeo(coarse || s < 1.2))); g.kind = k; }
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
const RED = rgb(0x9a3428), CREAM = rgb(0xc4b78e), ROT = rgb(0x8e993a), ROT_D = rgb(0x4c5822), PURP = rgb(0x6a2a66), YEL = rgb(0xbf922a), PINK = rgb(0xa8587a);
const WOOD = rgb(0x6a4630), WOOD_L = rgb(0x9a6a42), WOOD_D = rgb(0x3e2a1c), OCHRE = rgb(0xc89838), TEAL = rgb(0x3e8a86), INK = [0.07, 0.045, 0.04];
const VOID = [0.016, 0.013, 0.015], GLASS = rgb(0x9ab86a), BILE = rgb(0x8ab02a), MOULD = rgb(0x5a5a6a), STAIN = rgb(0x5a3e22);
const STRIPES = [RED, CREAM];

/** colour c gone to rot: green-yellow bloom creeps up from the ground and spreads in patches */
function rotten(c, x, y, z, seed = 0, k = 1) {
  k *= 1.5;
  const blot = smooth(0.54, 0.8, noise3(x * 2.1 + seed * 0.37, y * 2.6 + 1.7, z * 2.1)) * 0.6, damp = smooth(0.6, 0, y) * 0.5;
  const t = clamp((blot + damp) * k, 0, 0.8);
  let o = mix(c, ROT, t);
  // brown stains running down in streaks, and grey-purple mould blooms
  const streak = smooth(0.6, 0.78, noise3(x * 9 + seed, y * 0.9, z * 9)) * 0.55 * Math.min(1, k);
  o = mix(o, STAIN, streak);
  const mould = smooth(0.7, 0.82, noise3(x * 4.3 + 7, y * 4.3 + seed, z * 4.3)) * 0.6 * Math.min(1, k);
  o = mix(o, MOULD, mould);
  return mul(o, 0.8 + 0.26 * noise3(x * 7 + seed, y * 7, z * 7));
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
    if ((o.kind ?? K_CLOTH) === K_CLOTH && LV < 2 && !o.clean) {
      const h = hash1(seed * 7 + i, 13);
      const P = (u, v) => { const a = a0 + ((i + u) / n) * span, [r, y] = prof(v), rr = r * (1 - sag * Math.sin(u * Math.PI) * (o.sagV ? o.sagV(v) : 1)); return [Math.cos(a) * rr, y, Math.sin(a) * rr]; };
      if (h < 0.4) decal(g, P, 0.2, 0.25 + 0.4 * hash1(i, seed), 0.55, 0.22, [mul(STAIN, 1.6), mul(PURP, 1.2), mul(YEL, 0.8), mul(ROT_D, 1.3)][Math.floor(hash1(i, seed + 2) * 4)], 0.006, true);
      else if (h < 0.6) decal(g, P, 0.35, 0.3 + 0.3 * hash1(i, seed), 0.3, 0.16, VOID, 0.004, false);
    }
  }
}
/** a patch (stitched) or a rip laid over a parametric surface P(u, v), on the sub-rectangle at (u0, v0), du x dv */
function decal(g, P, u0, v0, du, dv, col, lift, stitch) {
  const e = 0.01, nrm = (u, v) => { const a = P(u + e, v), b = P(u - e, v), c = P(u, v + e), d = P(u, v - e), ux = a[0] - b[0], uy = a[1] - b[1], uz = a[2] - b[2], vx = c[0] - d[0], vy = c[1] - d[1], vz = c[2] - d[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const p = P(u, v); if (nx * p[0] + nz * p[2] + ny * 0.3 < 0) { nx = -nx; ny = -ny; nz = -nz; } const l = Math.hypot(nx, ny, nz) || 1; return [nx / l, ny / l, nz / l]; };
  const at = (s2, t2) => { const u = u0 + s2 * du, v = v0 + t2 * dv, p = P(u, v), q = nrm(u, v), jag = col === VOID ? 0.25 * Math.sin(s2 * 17 + t2 * 5) * (s2 * (1 - s2)) : 0; return [p[0] + q[0] * lift, p[1] + q[1] * lift - jag * dv * 0.3, p[2] + q[2] * lift]; };
  const k = g.kind; g.surf(K_CLOTH, 0.95);
  g.sheet(2, 2, at, (x, y, z) => (col === VOID ? VOID : mul(col, 0.8 + 0.3 * noise3(x * 9, y * 9, z * 9))));
  if (stitch) for (const t2 of [0, 1]) for (let q = 0; q <= 4; q++) { const a = at(q / 4, t2), b = at(q / 4 + 0.05, t2 + (t2 ? -0.12 : 0.12)); g.tube([a, b], 0.004, 3, INK, false); }
  g.kind = k;
}
/** a scalloped valance round a drum: one tongue per stripe, hanging d from height y0 at radius R */
function valance(g, n, R, y0, d, cols, seed, a0 = 0) {
  g.surf(K_CLOTH, 0.92);
  for (let i = 0; i < n; i++) {
    const c = cols[i % cols.length];
    g.sheet(3, 1, (u, v) => { const a = a0 + ((i + u) / n) * TAU, r = R + v * 0.015; return [Math.cos(a) * r, y0 - v * d * (0.45 + 0.55 * Math.sin(u * Math.PI)), Math.sin(a) * r]; }, (x, y, z) => rotten(c, x, y, z, seed + i, 0.8));
    if (LV < 2 && hash1(i, seed) < 0.3) { const a = a0 + ((i + 0.5) / n) * TAU, L = d * (0.6 + 1.4 * hash1(i, seed + 1)); slimeDrip(g, [Math.cos(a) * (R + 0.01), y0 - d, Math.sin(a) * (R + 0.01)], L, d * 0.12); g.surf(K_CLOTH, 0.92); }
  }
}
/** a drip of bile-green slime hanging L from point p */
function slimeDrip(g, p, L, r) {
  const k = g.kind; g.surf(K_PLAIN, 0.15, 0, 0.25);
  g.tube([[p[0], p[1] + r, p[2]], [p[0], p[1] - L * 0.5, p[2]], [p[0], p[1] - L, p[2]]], [r, r * 0.6, r * 1.1], 5, BILE, true);
  g.in(M(p[0], p[1] - L, p[2]), () => g.add(new THREE.SphereGeometry(r * 1.4, 5, 4), BILE));
  g.kind = k;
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

// =====================================================================================================
// Levels of detail, the camera, and the pieces handed back
// =====================================================================================================
let CAM = null;
/** the view's camera, handed over each frame (rideView.rideFrame): every ride piece picks its detail level from it */
export function rideCamera(cam) { CAM = cam; }
const NOW = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
const TICK = 0.6; // seconds per engine tick (the demo poses run the rides at their engine speed)
/** the three geometries (near, middle, far) of one key: make(g, lv) draws it at level lv */
function lods(key, make, turn = false) {
  const out = [];
  for (let lv = 0; lv < 3; lv++) {
    const prev = LV;
    LV = lv;
    try {
      const g = geoOnce(`rides:${key}`, () => { const a = new Geo(); make(a, lv); return a.build(); });
      out.push(turn ? geoOnce(`rides:${key}|turned`, () => g.clone().rotateY(Math.PI / 2)) : g);
    } finally { LV = prev; }
  }
  return out;
}
/** a mesh that changes its geometry with the level of detail */
function lodMesh(geos) { const m = meshOf(geos[0]); m.userData.geos = geos; return m; }
const lm = (key, make, turn = false) => lodMesh(lods(key, make, turn));
function setLevel(root, n) {
  const L = root.userData.lod;
  if (!L || L.level === n) return;
  for (const { mesh, geos } of L.meshes) mesh.geometry = geos[Math.min(n, geos.length - 1)];
  L.level = n;
}
const LOD_NEAR = 15, LOD_MID = 38;
const _v = new THREE.Vector3();
/**
 * The root every piece is handed back in. Its own updateMatrixWorld poses the moving parts (from the engine's item
 * when rideView drives it, else on the clock for previews) and picks the detail level from the camera's distance
 * (an own property, which also tells factions.js restyle to leave the piece its own look).
 */
function piece(parts, pose = null, rad = 2) {
  const root = new THREE.Group();
  for (const p of parts) if (p) root.add(p);
  const meshes = [];
  root.traverse((o) => { if (o.isMesh && o.userData.geos) meshes.push({ mesh: o, geos: o.userData.geos }); });
  root.userData.lod = { levels: 3, level: 0, meshes };
  root.updateMatrixWorld = function (force) {
    const now = NOW();
    if (pose && !((root.userData.drivenAt || -9) > now - 1)) pose(now);
    THREE.Object3D.prototype.updateMatrixWorld.call(this, force);
    if (CAM) { _v.setFromMatrixPosition(this.matrixWorld); const r = _v.distanceTo(CAM.position) / rad; setLevel(root, r < LOD_NEAR ? 0 : r < LOD_MID ? 1 : 2); }
  };
  return root;
}
/** give a piece its engine pose: fn(it, alpha, t) is called by rideView each frame while the battle runs */
function driven(root, fn) { root.userData.ridePose = (it, alpha, t) => { root.userData.drivenAt = NOW(); fn(it, alpha, t); }; return root; }
const one = (key, make, rad) => () => piece([lm(key, make)], null, rad);
const longPiece = (key, make, rad) => (def, w, h) => piece([lm(key, make, h > w)], null, rad);

// =====================================================================================================
// The rides' own kit: bulbs, rusted iron, barber poles, struts, lattice, figures
// =====================================================================================================
const BULB = [0.95, 0.9, 0.35], BULB_G = [0.55, 1.0, 0.2], BULB_R = [1.0, 0.45, 0.3], BULB_P = [0.9, 0.4, 0.75];
const IRON_L = rgb(0x4a4440), GREASE = rgb(0x3a2a12), GRAVY = rgb(0x6a3e18), PHLEGM = rgb(0x9fb43a), FLESH = rgb(0xc88a7a), FLESH_D = rgb(0x8a4a4a);
const CHINA = rgb(0xd0c49c), TEAL_L = rgb(0x5a9a88), BLUE = rgb(0x4a4a7a), MOSS = rgb(0x5a6a2a), MUD = rgb(0x4a3a26), WATER = rgb(0x3a4a2a);
/** rusted iron: dark steel blotched with rust */
const rustCol = (seed = 0, base = IRON_L, k = 1) => (x, y, z) => mul(mix(base, RUST, clamp(smooth(0.42, 0.75, noise3(x * 3.1 + seed, y * 3.1, z * 3.1)) * k + 0.15 * k, 0, 0.85)), 0.8 + 0.35 * noise3(x * 13 + seed, y * 13, z * 13));
/** paint gone to rot on metal or wood */
const paintCol = (c, seed = 0, k = 0.7) => (x, y, z) => rotten(c, x, y, z, seed, k);
/** a light bulb at the local origin */
function bulb(g, r = 0.035, col = BULB) { if (LV > 1) return; g.surf(K_PLAIN, 0.3, 0, 1.6); g.add(new THREE.IcosahedronGeometry(r * 1.15, 0).scale(1, 1.3, 1), col); g.surf(K_PLAIN, 0.6, 0, 0); g.in(M(0, -r * 1.1, 0), () => g.add(new THREE.CylinderGeometry(r * 0.75, r * 0.6, r * 0.5, 5), mix(FLESH_D, RUST, 0.5))); }
/** n bulbs along a -> b (ends included when ends) */
function bulbsAlong(g, a, b, n, r = 0.035, col = BULB, ends = true) {
  if (LV > 1) return;
  if (LV === 1) n = Math.max(2, Math.ceil(n / 2));
  for (let i = 0; i < n; i++) { const t = ends ? (n === 1 ? 0.5 : i / (n - 1)) : (i + 0.5) / n; g.in(M(...lerp3(a, b, t)), () => bulb(g, r, Array.isArray(col[0]) ? col[i % col.length] : col)); }
}
/** a ring of bulbs radius R at height y */
function bulbRing(g, R, y, n, r = 0.035, col = BULB) {
  if (LV > 1) return;
  if (LV === 1) n = Math.ceil(n / 2);
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU; g.in(M(Math.cos(a) * R, y, Math.sin(a) * R), () => bulb(g, r, Array.isArray(col[0]) ? col[i % col.length] : col)); }
}
/** a metal rod or tube from a to b */
function rod(g, a, b, r, col = IRON, seg = 6, metal = 0.8) { g.surf(K_PLAIN, 0.5, metal); g.tube([a, b], r, LV > 1 ? 4 : seg, col, false); }
/** a squared timber from a to b */
function timber(g, a, b, s, col = WOOD_L, seed = 0) { const wt = woodTint(mul(col, 0.85), seed); g.surf(K_WOOD, 0.9); g.beamTo(a, b, s, s, s * 0.14, (x, y, z) => rotten(wt(x, y, z), x, y, z, seed, 0.6), LV ? 1 : 2); }
/**
 * Helical stripes round a surface of revolution, laid stripe by stripe so the seams stay crisp: prof(t) -> [r, y]
 * for t 0..1 up the piece; n stripes, turning `turns` times from foot to head.
 */
function helix(g, prof, n, turns, cols, seed = 0, o = {}) {
  const nv = Math.max(3, nq(Math.round((o.rows || 6) * Math.max(1, turns) + 2))), nu = o.nu || 2;
  for (let k = 0; k < n; k++) {
    const c = cols[k % cols.length];
    g.sheet(nu, nv, (w, t) => { const a = (k + w) * (TAU / n) + TAU * turns * t, [r, y] = prof(t); return [Math.cos(a) * r, y, Math.sin(a) * r]; }, o.col ? o.col(c, k) : (x, y, z) => rotten(c, x, y, z, seed + k, o.rot ?? 0.4));
  }
}
/** a barber-striped pole standing h up from the origin */
function barber(g, r, h, c1 = RED, c2 = CREAM, turns = 3, seed = 0) {
  g.surf(K_WOOD, 0.6);
  helix(g, (t) => [r, t * h], LV > 1 ? 2 : 4, turns * 0.5, [c1, c2], seed, { rows: 5 });
  g.in(M(0, h, 0), () => g.cyl(r, r * 0.6, r * 0.6, nq(10), GOLD));
}
/** a brass barley-sugar pole from a up to b */
function barleyPole(g, a, b, r = 0.022) {
  const f = along(a, b);
  g.surf(K_PLAIN, 0.3, 0.9);
  g.in(f.m.clone().multiply(M(-f.L / 2, 0, 0, 0, 0, -90)), () => g.sheet(nq(8), Math.max(3, nq(Math.round(f.L * 18))), (u, v) => { const an = u * TAU, rr = r * (1 + 0.25 * Math.sin(an * 2 + v * f.L * 50)); return [Math.cos(an) * rr, v * f.L, Math.sin(an) * rr]; }, (x, y, z) => mul(BRASS, 0.8 + 0.4 * noise3(x * 20, y * 20, z * 20)), true));
}
/** a lattice mast of four corner posts, s across, h high, braced in X every `bay` */
function lattice(g, s, h, bay, col, seed = 0, r = 0.035) {
  const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => [x * s / 2, z * s / 2]);
  for (const [x, z] of c) rod(g, [x, 0, z], [x * 0.85, h, z * 0.85], r * 1.3, col, 6, 0.6);
  const nb = Math.max(1, Math.round(h / bay)), sk = LV > 1 ? 2 : 1;
  for (let i = 0; i < nb; i += sk) {
    const y0 = (i / nb) * h, y1 = ((i + 1) / nb) * h, k0 = 1 - 0.15 * (y0 / h), k1 = 1 - 0.15 * (y1 / h);
    for (let q = 0; q < 4; q++) {
      const [ax, az] = c[q], [bx, bz] = c[(q + 1) % 4];
      rod(g, [ax * k1, y1, az * k1], [bx * k1, y1, bz * k1], r, col, 5, 0.6);
      if (LV < 2) { rod(g, [ax * k0, y0, az * k0], [bx * k1, y1, bz * k1], r * 0.8, col, 4, 0.6); if (LV === 0) rod(g, [bx * k0, y0, bz * k0], [ax * k1, y1, az * k1], r * 0.8, col, 4, 0.6); }
    }
  }
}
/** a ground plate of planks or iron, radius R, y0 up to y1, with a rim moulding */
function plinth(g, R, h, col, rim = RUST, seed = 0, n = 24) {
  g.surf(K_WOOD, 0.9);
  g.lathe([[R, -0.08], [R, h * 0.85], [R * 0.985, h]], nq(n), (x, y, z) => mul(col, 0.7 + 0.35 * noise3(x * 5 + seed, y * 9, z * 5)));
  g.in(M(0, h, 0), () => g.sheet(nq(n), 2, (u, v) => { const a = u * TAU, r = R * 0.985 * v; return [Math.cos(a) * r, 0, Math.sin(a) * r]; }, (x, y, z) => mul(col, ((Math.floor((x + 9) * 6) % 2) ? 0.95 : 0.78) * (0.8 + 0.3 * noise3(x * 4 + seed, 3, z * 4)))));
  g.surf(K_PLAIN, 0.55, 0.7);
  g.lathe([[R + 0.005, h - 0.05], [R + 0.025, h - 0.02], [R + 0.01, h + 0.01]], nq(n), rustCol(seed, rim));
}
/** a little seated figure (a rider, a corpse at the controls): torso, head, arms; about 0.42 high sitting */
function sitter(g, s, cloth, skin = rgb(0xa8a060), o = {}) {
  if (LV > 1) return;
  g.surf(K_CLOTH, 0.9);
  g.in(M(0, 0.12 * s, 0), () => g.add(new THREE.CapsuleGeometry(0.07 * s, 0.13 * s, 2, LV ? 5 : 8), cloth));
  for (const e of [-1, 1]) { g.tube([[e * 0.04 * s, 0.05 * s, 0], [e * 0.045 * s, 0.05 * s, 0.13 * s], [e * 0.045 * s, -0.05 * s, 0.16 * s]], 0.028 * s, LV ? 4 : 6, cloth, true); g.tube([[e * 0.08 * s, 0.24 * s, 0], [e * 0.1 * s, 0.14 * s, 0.07 * s], [e * 0.05 * s, 0.17 * s, 0.14 * s]], 0.022 * s, 5, cloth, true); }
  g.surf(K_PLAIN, 0.7);
  if (o.skull) g.in(M(0, 0.28 * s, 0, 0, 0, 0, 0.55 * s), () => skull(g, 1, LV > 0));
  else { const sk = mix(skin, [rgb(0x9a6a8a), rgb(0xb8a040), rgb(0x8a9a50)][Math.floor(Math.abs(s * 97 + cloth[0] * 31)) % 3], 0.6); g.in(M(0, 0.33 * s, 0), () => g.add(new THREE.SphereGeometry(0.06 * s, LV ? 6 : 9, LV ? 4 : 7).scale(1.1, 1.1, 1.05), sk)); if (!o.hat) g.in(M(0.02 * s, 0.39 * s, 0, 0, 0, -20), () => g.cyl(0.013 * s, 0, 0.06 * s, 4, BONE_OLD)); g.in(M(0, 0.13 * s, 0.05 * s), () => g.add(new THREE.SphereGeometry(0.065 * s, 6, 5), sk)); }
  if (o.hat) { g.surf(K_CLOTH, 0.9); g.in(M(0, 0.39 * s, 0, -10, 0, 0), () => g.cyl(0.05 * s, 0.005, 0.12 * s, 6, o.hat)); }
}

// ---------- the plague's own dressing: figurehead heads, imps, flies, fungus, bile ----------
const DSKIN = [rgb(0x9a6a86), rgb(0xb8a048), rgb(0x8a9a50), rgb(0xc8a8a0)];
/** a bloated grinning daemon head s across, facing +Z, sitting on the origin: one eye or two, horns, boils, a lolling tongue */
function daemonHead(g, s, seed = 0, o = {}) {
  const rnd = rng(seed * 41 + 7), skin = o.skin || DSKIN[seed % DSKIN.length], sk = (x, y, z) => mix(mul(skin, 0.8 + 0.3 * noise3(x * 9 / s, y * 9 / s, z * 9 / s)), mul(FLESH_D, 0.8), 0.35 * smooth(0.6, 0.85, noise3(x * 4 / s + seed, y * 4 / s, z * 4 / s)));
  const k = g.kind; g.surf(K_PLAIN, 0.6, 0, 0.02);
  g.in(M(0, s * 0.5, 0), () => {
    g.add(new THREE.SphereGeometry(s * 0.5, nq(16), nq(12)).scale(1.1, 0.95, 1), sk);
    // jowls and a sagging chin
    g.in(M(0, -s * 0.3, s * 0.12), () => g.add(new THREE.SphereGeometry(s * 0.36, nq(12), nq(8)).scale(1.25, 0.7, 1), sk));
    // the grin: a dark crescent with stubs of rotten teeth, a tongue lolling out
    g.surf(K_PLAIN, 0.8);
    g.sheet(nq(12), 2, (u, v) => { const a = (u - 0.5) * 2.1, r = s * (0.38 + 0.02 * v); return [Math.sin(a) * r * 1.05, -s * 0.1 - Math.cos(a) * s * 0.12 * (1 - v * 0.6) - v * s * 0.1, Math.cos(a) * r + 0.01 * s]; }, VOID);
    if (LV < 2) {
      g.surf(K_PLAIN, 0.6);
      for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 1.9; g.in(M(Math.sin(a) * s * 0.4, -s * 0.12 - Math.cos(a) * s * 0.1, Math.cos(a) * s * 0.4, -90, 0, 0), () => g.cyl(s * 0.03, s * 0.008, s * 0.07 * (0.6 + rnd()), 4, mix(BONE, rgb(0x8a7a3a), rnd() * 0.6))); }
      g.surf(K_PLAIN, 0.3, 0, 0.05); g.tube([[s * 0.06, -s * 0.2, s * 0.36], [s * 0.1, -s * 0.38, s * 0.48], [s * 0.08, -s * 0.55, s * 0.46]], [s * 0.07, s * 0.06, s * 0.04], 6, PINK, true);
    }
    // the eye (a cyclops' or a mismatched pair), yellow and rheumy
    const eyes = o.cyclops ?? (seed % 2 === 0) ? [[0, 0.16, 0.13]] : [[-0.17, 0.12, 0.1], [0.2, 0.14, 0.08]];
    for (const [x, y, r] of eyes) g.in(M(x * s, y * s, s * 0.42), () => { g.surf(K_PLAIN, 0.25, 0, 0.35); g.add(new THREE.SphereGeometry(r * s, nq(9), nq(7)), [0.85, 0.8, 0.25]); g.surf(K_PLAIN, 0.6); g.in(M(0, 0, r * s * 0.85), () => g.add(new THREE.SphereGeometry(r * s * 0.35, 6, 4), INK)); g.in(M(0, r * s * 0.55, 0.0), () => g.add(new THREE.SphereGeometry(r * s * 1.1, nq(9), 5, 0, TAU, 0, Math.PI * 0.4), sk)); });
    // horns: one crooked, or a pair curling out
    g.surf(K_PLAIN, 0.6);
    const horn1 = (e, len) => horn(g, [[e * s * 0.25, s * 0.35, 0], [e * s * 0.4, s * 0.6, -s * 0.05], [e * s * 0.38, s * (0.6 + len), s * 0.1]], s * 0.1, mix(BONE_OLD, STAIN, 0.3), mul(BONE, 0.55), { nu: nq(7), nv: nq(10) });
    if (o.oneHorn ?? seed % 3 === 1) horn(g, [[0, s * 0.4, s * 0.1], [s * 0.05, s * 0.72, s * 0.15], [s * 0.18, s * 1.0, s * 0.05]], s * 0.12, mix(BONE_OLD, STAIN, 0.3), mul(BONE, 0.5), { nu: nq(7), nv: nq(10) });
    else { horn1(-1, 0.3); horn1(1, 0.25); }
    // boils
    if (LV < 2) { g.surf(K_PLAIN, 0.25, 0, 0.2); for (let i = 0; i < (LV ? 4 : 9); i++) { const a = rnd() * TAU, b = (rnd() - 0.3) * 1.2, d = s * 0.5; g.in(M(Math.cos(b) * Math.sin(a) * d * 1.08, Math.sin(b) * d * 0.95, Math.cos(b) * Math.cos(a) * d), () => g.add(new THREE.SphereGeometry(s * (0.035 + rnd() * 0.04), 6, 4), rnd() < 0.5 ? [0.9, 0.85, 0.3] : [0.85, 0.35, 0.25])); } }
  });
  g.kind = k;
}
/** a round grinning imp about s tall standing (or squatting) on the origin, facing +Z: horns, a lolling tongue, boils */
function imp(g, s, seed = 0, o = {}) {
  if (LV > 1) return;
  const skin = o.skin || [rgb(0x8aa048), rgb(0xa8a050), rgb(0x9a7a8a)][seed % 3], rnd = rng(seed * 13 + 3);
  const k = g.kind; g.surf(K_PLAIN, 0.55, 0, 0.02);
  g.in(M(0, s * 0.32, 0), () => g.add(new THREE.SphereGeometry(s * 0.3, nq(10), nq(8)).scale(1, 0.9, 0.95), skin));
  g.in(M(0, s * 0.68, s * 0.04), () => {
    g.add(new THREE.SphereGeometry(s * 0.22, nq(10), nq(8)), skin);
    g.surf(K_PLAIN, 0.8); g.in(M(0, -s * 0.04, s * 0.17, 0, 0, 0), () => g.add(new THREE.TorusGeometry(s * 0.1, s * 0.025, 4, nq(8), Math.PI).rotateZ(Math.PI), VOID));
    g.surf(K_PLAIN, 0.4); g.in(M(0, -s * 0.09, s * 0.19, 30, 0, 0), () => g.add(new THREE.SphereGeometry(s * 0.05, 5, 4).scale(1, 0.5, 1.6), PINK));
    g.in(M(0, s * 0.06, s * 0.19), () => { g.surf(K_PLAIN, 0.3, 0, 0.3); g.add(new THREE.SphereGeometry(s * 0.05, 6, 5), [0.85, 0.8, 0.25]); });
    g.surf(K_PLAIN, 0.6); for (const e of [-1, 1]) horn(g, [[e * s * 0.1, s * 0.14, 0], [e * s * 0.18, s * 0.26, 0], [e * s * 0.14, s * 0.36, s * 0.04]], s * 0.04, BONE_OLD, mul(BONE, 0.5), { nu: 5, nv: 5 });
    if (o.hat) { g.surf(K_CLOTH, 0.9); g.in(M(0, s * 0.18, 0, -12, 0, 0), () => { g.cyl(s * 0.16, s * 0.12, s * 0.06, 8, o.hat); g.in(M(0, s * 0.06, 0), () => g.cyl(s * 0.1, s * 0.1, s * 0.16, 8, o.hat)); }); }
  });
  for (const e of [-1, 1]) { g.surf(K_PLAIN, 0.6); g.tube([[e * s * 0.22, s * 0.42, 0], [e * s * 0.36, s * 0.3 + (o.wave && e > 0 ? s * 0.4 : 0), s * 0.12]], [s * 0.06, s * 0.045], 5, skin, true); g.tube([[e * s * 0.12, s * 0.1, 0.0], [e * s * 0.16, 0.01, s * 0.1]], [s * 0.07, s * 0.05], 5, skin, true); }
  g.surf(K_PLAIN, 0.25, 0, 0.2); for (let i = 0; i < 3; i++) g.in(M((rnd() - 0.5) * s * 0.4, s * (0.25 + rnd() * 0.2), s * 0.27), () => g.add(new THREE.SphereGeometry(s * 0.035, 5, 4), [0.9, 0.85, 0.3]));
  g.kind = k;
}
/** a cloud of flies round the origin (near detail only) */
function flies(g, n, R, seed = 0) {
  if (LV > 0) return;
  const rnd = rng(seed * 5 + 1), k = g.kind; g.surf(K_PLAIN, 0.5);
  for (let i = 0; i < n; i++) { const a = rnd() * TAU, r = R * Math.sqrt(rnd()); g.in(M(Math.cos(a) * r, (rnd() - 0.3) * R * 0.6, Math.sin(a) * r, rnd() * 90, rnd() * 360, 0), () => g.add(new THREE.TetrahedronGeometry(0.018, 0).scale(1.4, 0.6, 1), [0.03, 0.04, 0.02])); }
  g.kind = k;
}
/** a clump of pale fungus round the origin */
function fungus(g, n, R, seed = 0) {
  if (LV > 1) return;
  const rnd = rng(seed * 11 + 4), k = g.kind;
  for (let i = 0; i < (LV ? Math.ceil(n / 2) : n); i++) {
    const a = rnd() * TAU, r = R * rnd(), h = 0.05 + rnd() * 0.1, cr = 0.035 + rnd() * 0.06, cap = [rgb(0xc8b88a), rgb(0x9aa04a), rgb(0xa86a8a)][i % 3];
    g.in(M(Math.cos(a) * r, 0, Math.sin(a) * r, (rnd() - 0.5) * 20, 0, (rnd() - 0.5) * 20), () => {
      g.surf(K_PLAIN, 0.7); g.cyl(cr * 0.3, cr * 0.22, h, 5, rgb(0xd8d0b0), false, false);
      g.surf(K_PLAIN, 0.5, 0, i % 4 === 0 ? 0.4 : 0); g.in(M(0, h, 0), () => g.add(new THREE.SphereGeometry(cr, 7, 3, 0, TAU, 0, Math.PI / 2).scale(1, 0.6, 1), (x, y, z) => mul(cap, 0.75 + 0.4 * noise3(x * 30, y * 30, z * 30))));
    });
  }
  g.kind = k;
}
/** a little bile vat on the origin: a rusted tub brimming with glowing green, slopping over */
function bileVat(g, r, h, seed = 0) {
  g.surf(K_PLAIN, 0.55, 0.6);
  g.lathe([[r * 0.9, 0], [r, h * 0.1], [r, h * 0.9], [r * 1.06, h], [r * 0.96, h]], nq(14), rustCol(seed));
  g.surf(K_PLAIN, 0.1, 0, 0.5); g.in(M(0, h * 0.94, 0), () => g.add(new THREE.CircleGeometry(r * 0.97, nq(14)).rotateX(-Math.PI / 2), BILE));
  if (LV < 2) for (let i = 0; i < 3; i++) { const a = i * 2.1 + seed; slimeDrip(g, [Math.cos(a) * r * 1.04, h, Math.sin(a) * r * 1.04], h * (0.4 + 0.25 * i), r * 0.07); }
  if (LV < 2) { g.surf(K_PLAIN, 0.1, 0, 0.4); g.in(M(r * 0.6, 0.01, r * 0.5), () => g.add(new THREE.CircleGeometry(r * 0.7, 8).rotateX(-Math.PI / 2).scale(1.4, 1, 1), BILE)); }
}

// =====================================================================================================
// The spinners: teacups, the Merry-Go-Maggot, the scrambler, the tilt-a-whirl, the yeast vat, the grinder, the
// turnstile. Each has a static base and a rotor that rideView turns with item.angle (rotation.y = -angle).
// =====================================================================================================
/** china: cream, with pink blooms, a teal band under the rim, chips and the rot creeping up from the foot */
const chinaCol = (body, band, bloom, seed, H) => (x, y, z) => {
  const chip = noise3(x * 9 / Math.max(0.3, H) + seed, y * 9 / Math.max(0.3, H), z * 9 / Math.max(0.3, H));
  const c = mix(body, bloom, 0.12 * smooth(0.5, 0.8, noise3(x * 3 + seed, y * 3, z * 3)));
  return rotten(chip > 0.8 ? mul(rgb(0x8a7a5a), 0.75) : c, x, y * 0.6, z, seed, 0.45);
};
/** a teacup of rim radius R and height H standing on its saucer at the origin; o.crack spills brew down one side */
function teacup(g, R, H, seed, o = {}) {
  const body = o.body || CHINA, band = o.band || TEAL, bloom = o.bloom || PINK, col = chinaCol(body, band, bloom, seed, H), n = nq(24);
  // the saucer
  g.surf(K_PLAIN, 0.35);
  g.lathe([[R * 0.55, 0], [R * 1.28, 0.03], [R * 1.42, 0.1]], n, (x, y, z) => rotten(body, x, y * 0.3, z, seed + 3, 0.5));
  g.lathe([[R * 1.42, 0.1], [R * 1.44, 0.13], [R * 1.36, 0.12]], n, (x, y, z) => rotten(band, x, y, z, seed + 4, 0.3));
  g.lathe([[R * 1.36, 0.12], [R * 1.05, 0.07], [R * 0.6, 0.06], [0, 0.06]], n, (x, y, z) => rotten(mix(body, bloom, 0.12), x, 0.2, z, seed + 5, 0.5));
  // the cup: outside, lip, inside down to the brew
  g.in(M(0, 0.06, 0), () => {
    // the outside in three crisp bands (foot and body, the coloured band, the rim), then the lip and the inside
    const pr = (y) => R * (y < 0.2 ? lerp(0.48, 0.66, y / 0.2) : y < 0.5 ? lerp(0.66, 0.86, (y - 0.2) / 0.3) : y < 0.85 ? lerp(0.86, 0.97, (y - 0.5) / 0.35) : lerp(0.97, 1, (y - 0.85) / 0.15));
    const body1 = (x, y, z) => rotten(mix(body, mul(body, 0.82), smooth(0.5, 0.9, noise3(x * 6 / R, y * 6 / R, z * 6 / R)) * 0.5), x, y * 0.5, z, seed, 0.4);
    g.lathe([[R * 0.42, 0], [R * 0.48, 0.03 * H], [pr(0.2), 0.2 * H], [pr(0.5), 0.5 * H], [pr(0.76), 0.76 * H]], n, body1);
    g.lathe([[pr(0.76), 0.76 * H], [pr(0.81), 0.81 * H], [pr(0.86), 0.86 * H]], n, (x, y, z) => rotten(band, x, y, z, seed + 1, 0.3));
    g.lathe([[pr(0.86), 0.86 * H], [R, H], [R * 0.95, H * 1.005], [R * 0.92, H * 0.9], [R * 0.86, H * 0.74]], n, body1);
    // painted blooms round the body: five petals and a heart each, laid on the china
    if (LV < 2) {
      const nf = LV ? 6 : 14, rnd = rng(seed * 17 + 3);
      g.surf(K_PLAIN, 0.35);
      for (let i = 0; i < nf; i++) {
        const a = (i / nf) * TAU + rnd() * 0.3, yy = (0.35 + 0.3 * ((i * 7) % 3) / 2) * H, r = pr(yy / H) + 0.004, fs = R * (0.07 + 0.03 * rnd());
        g.in(M(Math.cos(a) * r, yy, Math.sin(a) * r, 0, 90 - a / DEG, 0), () => {
          for (let q = 0; q < 5; q++) { const b2 = (q / 5) * TAU; g.poly([[0, 0, 0.002], [Math.cos(b2 - 0.5) * fs, Math.sin(b2 - 0.5) * fs, 0.002], [Math.cos(b2) * fs * 1.3, Math.sin(b2) * fs * 1.3, 0.002], [Math.cos(b2 + 0.5) * fs, Math.sin(b2 + 0.5) * fs, 0.002]], 0, 0, 1, mul(bloom, 0.85 + 0.2 * rnd())); }
          g.in(M(0, 0, 0.003), () => g.poly([0, 1, 2, 3, 4, 5].map((q) => [Math.cos(q * 1.047) * fs * 0.3, Math.sin(q * 1.047) * fs * 0.3, 0]), 0, 0, 1, YEL));
          if (rnd() < 0.6) g.in(M(fs * 1.4, -fs * 0.6, 0.002, 0, 0, -30), () => g.poly([[0, 0, 0], [fs * 0.9, fs * 0.25, 0], [fs * 1.4, 0, 0], [fs * 0.9, -fs * 0.25, 0]], 0, 0, 1, mul(rgb(0x4a7a3a), 0.9)));
        });
      }
    }
    g.surf(K_PLAIN, 0.25, 0, o.glow || 0.05);
    g.in(M(0, H * 0.74, 0), () => g.sheet(n, 3, (u, v) => { const a = u * TAU, r = R * 0.86 * v; return [Math.cos(a) * r, 0.01 * Math.sin(r * 9 + a * 3), Math.sin(a) * r]; }, (x, y, z) => mix(o.brew || GRAVY, ROT, 0.35 * smooth(0.5, 0.8, noise3(x * 4 + seed, 1, z * 4)))));
    // the handle
    g.surf(K_PLAIN, 0.35);
    g.in(M(-R * 0.86, H * 0.52, 0, 0, 0, 90), () => g.add(new THREE.TorusGeometry(H * 0.26, R * 0.07, nq(6), nq(12), Math.PI * 1.15).rotateZ(-Math.PI * 0.07), body));
    if (o.crack && LV < 2) {
      g.surf(K_PLAIN, 0.8);
      const a = 0.9, pts = [];
      for (let i = 0; i <= 5; i++) { const y = H * (1 - i * 0.16), r = lerp(R, R * 0.6, 1 - y / H) + 0.012; pts.push([Math.cos(a + (i % 2 ? 0.05 : -0.04)) * r, y, Math.sin(a + (i % 2 ? 0.05 : -0.04)) * r]); }
      g.tube(pts, 0.012, 4, INK, false);
      g.surf(K_PLAIN, 0.2, 0, 0.05);
      g.tube([[Math.cos(a) * R * 0.98, H * 0.6, Math.sin(a) * R * 0.98], [Math.cos(a) * R * 0.9, H * 0.3, Math.sin(a) * R * 0.9], [Math.cos(a) * R * 1.0, 0.02, Math.sin(a) * R * 1.0], [Math.cos(a) * R * 1.25, 0.0, Math.sin(a) * R * 1.25]], [0.03, 0.04, 0.05, 0.02], 5, GRAVY, true);
    }
  });
}
/** a lumpy plume of steam or stink rising from the origin */
function stink(g, s, col, seed) { if (LV > 1) return; plume(g, s, col, seed, 0.05); }

/** Teacup Trough, 4 x 4: one giant chipped cup spinning on its saucer over a bulb-lit plinth */
function teacupBase(g) {
  plinth(g, 1.95, 0.12, WOOD, RUST, 3, 28);
  bulbRing(g, 1.97, 0.07, 24, 0.03, [BULB, BULB_R]);
  g.surf(K_PLAIN, 0.5, 0.8); g.in(M(0, 0.1, 0), () => g.cyl(0.35, 0.3, 0.12, nq(12), rustCol(4)));
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; g.in(M(Math.cos(a) * 1.85, 0.12, Math.sin(a) * 1.85), () => { if (LV < 2) skull(g, 0.7, LV > 0); }); }
  g.in(M(1.6, 0, 1.6), () => bileVat(g, 0.22, 0.35, 2)); g.in(M(-1.7, 0, -1.4), () => fungus(g, 6, 0.3, 4));
}
function teacupRotor(g) {
  g.in(M(0, 0.13, 0), () => teacup(g, 1.32, 1.05, 11, { crack: true, body: rgb(0xc8bb90), bloom: PURP, band: ROT_D, brew: rgb(0x5a6a1a), glow: 0.25 }));
  // the brew slopping over the rim in green tongues; an imp perched on the lip; flies
  if (LV < 2) for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.3; slimeDrip(g, [Math.cos(a) * 1.33, 0.13 + 0.06 + 1.05, Math.sin(a) * 1.33], 0.25 + 0.35 * hash1(i, 3), 0.03); }
  g.in(M(Math.cos(2.0) * 1.28, 0.13 + 0.06 + 1.04, Math.sin(2.0) * 1.28, 0, -2.0 / DEG - 90, 0), () => imp(g, 0.42, 1, { hat: PURP }));
  g.in(M(0, 2.1, 0), () => flies(g, 14, 0.7, 3));
  // the riders sit in the brew, round a steering wheel
  g.in(M(0, 0.13 + 0.06 + 0.74 * 1.05, 0), () => {
    g.surf(K_PLAIN, 0.5, 0.8); g.cyl(0.04, 0.04, 0.32, 6, IRON);
    g.in(M(0, 0.33, 0, 90, 0, 0), () => g.add(new THREE.TorusGeometry(0.17, 0.02, 5, nq(14)), mix(IRON, RUST, 0.4)));
    for (const [a, c, sk] of [[0.3, PURP, false], [2.4, ROT_D, true], [4.3, RED, false]]) g.in(M(Math.cos(a) * 0.7, -0.08, Math.sin(a) * 0.7, 0, -a / DEG - 90, 0), () => sitter(g, 0.95, c, rgb(0xb8b07a), { skull: sk, hat: sk ? null : YEL }));
    g.in(M(0.2, 0, -0.5), () => stink(g, 0.7, rgb(0x8a8a5a), 4));
  });
}
function rideTeacup() {
  const base = lm('teacupBase', teacupBase), rotor = lm('teacupRotor', teacupRotor);
  const root = piece([base, rotor], (t) => { rotor.rotation.y = -t * 0.25 / TICK; }, 2.2);
  return driven(root, (it, alpha) => { rotor.rotation.y = -((it.angle || 0) + (it.spin || 0) * alpha); });
}

/** a fat segmented maggot about len long along local +Z, lying on y = 0, head toward +Z */
function maggot(g, len, r, seed, col = rgb(0xd8c48a)) {
  const N = 14, pts = [], radii = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, z = (t - 0.5) * len;
    pts.push([Math.sin(t * 3 + seed) * r * 0.25, r * 0.9 + Math.sin(t * Math.PI) * r * 0.1 + (t > 0.85 ? (t - 0.85) * r * 2 : 0), z]);
    radii.push(r * (0.35 + 0.65 * Math.sin(Math.min(1, t * 1.15 + 0.05) * Math.PI)) * (i % 2 ? 0.86 : 1));
  }
  g.surf(K_PLAIN, 0.45, 0, 0.02);
  limb(g, pts, radii, { nu: nq(12), nv: nq(56), capA: true, capB: true, col: (x, y, z) => { const band = 0.5 + 0.5 * Math.cos((z / len) * N * Math.PI); return mul(mix(col, rgb(0xb8742a), 0.35 * band + 0.3 * smooth(0.55, 0.8, noise3(x * 5 + seed, y * 5, z * 5))), 0.85 + 0.2 * (y / r)); } });
  // the mouth: a dark ring of hooks at the head
  if (LV < 2) {
    const h = pts[N];
    g.in(M(h[0], h[1], h[2] + 0.01), () => { g.surf(K_PLAIN, 0.8); g.add(new THREE.TorusGeometry(r * 0.26, r * 0.07, 4, nq(10)), mul(FLESH_D, 0.6)); g.in(M(0, 0, 0.005), () => g.add(new THREE.CircleGeometry(r * 0.22, nq(8)), VOID)); });
    for (const e of [-1, 1]) g.in(M(h[0] + e * r * 0.3, h[1] + r * 0.25, h[2] - r * 0.15), () => g.add(new THREE.SphereGeometry(r * 0.07, 5, 4), [0.05, 0.05, 0.03]));
  }
}
/** Merry-Go-Maggot, 3 x 3 (its arms sweep out to r 4): base, and the rotor of canopy, arms and maggots */
const MGM = { R: 4.05, armY: 1.28 };
function maggotBase(g) {
  plinth(g, 1.5, 0.16, WOOD_D, RUST, 5, 26);
  bulbRing(g, 1.52, 0.09, 20, 0.03, [BULB, BULB_G]);
  for (let i = 0; i < 3; i++) { const a = i * 2.2 + 0.5; g.in(M(Math.cos(a) * 1.6, 0, Math.sin(a) * 1.6), () => fungus(g, 5, 0.25, i)); }
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.2; g.in(M(Math.cos(a) * 1.25, 0.16, Math.sin(a) * 1.25, 0, -a / DEG, 0), () => { if (LV < 1) bone(g, [-0.12, 0.03, 0], [0.12, 0.03, 0.04], 0.025, i); }); }
}
function maggotRotor(g) {
  const { R, armY } = MGM;
  // the organ drum and the mast
  g.surf(K_WOOD, 0.8);
  drum(g, 12, (v) => [0.62, 0.16 + v * 1.1], [PURP, YEL], 61, { nv: 2 });
  g.surf(K_PLAIN, 0.4, 0.85);
  if (LV < 2) for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI - Math.PI / 2 + Math.PI / 2; g.in(M(Math.cos(a) * 0.64, 0.4, Math.sin(a) * 0.64), () => g.cyl(0.025, 0.02, 0.35 + 0.25 * Math.sin(i * 0.7), 5, BRASS)); }
  g.in(M(0, 0.16, 0), () => g.cyl(0.08, 0.07, 3.0, nq(8), rustCol(2)));
  // the canopy: rounding boards, striped cone, valance, crown
  drum(g, 12, (v) => [1.5, armY + 0.05 + v * 0.29], [RED, CREAM], 9, { nv: 1, kind: K_WOOD, rot: 0.4 });
  bulbRing(g, 1.53, armY + 0.2, 24, 0.028, [BULB, BULB_R, BULB_G]);
  drum(g, 16, (v) => [1.62 * (1 - v), armY + 0.36 + Math.pow(v, 1.6) * 1.45], [RED, CREAM], 70, { nv: nq(6), sag: 0.04, sagV: (v) => 1 - v, rot: 0.6 });
  valance(g, 16, 1.63, armY + 0.37, 0.16, [CREAM, RED], 72);
  g.surf(K_PLAIN, 0.35, 0.9);
  g.in(M(0, armY + 1.72, 0), () => { daemonHead(g, 0.93, 1); g.in(M(0, 1.50, 0), () => pennon(g, 0.45, 0.4, PURP, YEL, { knob: GOLD })); });
  g.in(M(0, armY + 2.4, 0), () => flies(g, 16, 0.6, 9));
  // four sweeping arms, tie rods from the mast head, and a maggot slung from each tip on a barley-sugar pole
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * TAU, c = Math.cos(a), s = Math.sin(a), tip = [c * R, armY - 0.12, s * R];
    timber(g, [c * 1.45, armY + 0.08, s * 1.45], tip, 0.13, WOOD_L, k);
    g.surf(K_PLAIN, 0.4, 0.8);
    g.in(M(c * (R + 0.08), armY - 0.12, s * (R + 0.08)), () => g.add(new THREE.SphereGeometry(0.08, 8, 6), GOLD));
    rod(g, [0, armY + 1.55, 0], [c * (R - 0.2), armY - 0.05, s * (R - 0.2)], 0.018, mix(IRON, RUST, 0.4));
    bulbsAlong(g, [c * 1.7, armY + 0.02, s * 1.7], [c * (R - 0.15), armY - 0.07, s * (R - 0.15)], 6, 0.03, [BULB, BULB_R], true);
    barleyPole(g, [c * R, 0.55, s * R], tip);
    g.in(M(c * R, 0.02, s * R, 0, -a / DEG, 0), () => {
      maggot(g, 1.55, 0.3, k * 3.1, k % 2 ? rgb(0xd8c48a) : rgb(0xc89a5a));
      g.surf(K_CLOTH, 0.8);
      g.in(M(0, 0.58, 0.05), () => g.cbox(0.3, 0.06, 0.34, 0.02, k % 2 ? RED : PURP));
      if (k === 1) g.in(M(0, 0.6, 0.05), () => sitter(g, 1, ROT_D, BONE, { skull: true }));
      else if (k === 3) g.in(M(0, 0.6, 0.05), () => imp(g, 0.4, k, { wave: true }));
    });
  }
}
function rideMaggotGoRound() {
  const base = lm('maggotBase', maggotBase), rotor = lm('maggotRotor', maggotRotor);
  const root = piece([base, rotor], (t) => { rotor.rotation.y = -t * 0.18 / TICK; }, 4);
  return driven(root, (it, alpha) => { rotor.rotation.y = -((it.angle || 0) + (it.spin || 0) * alpha); });
}

/** a scab-crusted car tub at the origin, open toward +Z, about 0.7 across */
function scabCar(g, seed, col = RED) {
  g.surf(K_PLAIN, 0.6, 0.2);
  g.lathe([[0.18, 0], [0.32, 0.05], [0.36, 0.22], [0.34, 0.38], [0.3, 0.39], [0.3, 0.12]], nq(14), (x, y, z) => { const n = noise3(x * 9 + seed, y * 9, z * 9); return n > 0.62 ? mul(rgb(0x5a2a1a), 0.7 + n * 0.3) : rotten(col, x, y, z, seed, 0.5); }, 0, TAU);
  g.surf(K_CLOTH, 0.9); g.in(M(0, 0.18, -0.08), () => g.cbox(0.48, 0.08, 0.3, 0.02, CREAM));
  g.in(M(0, 0.34, -0.22), () => g.cbox(0.48, 0.28, 0.06, 0.02, PURP));
  if (LV < 2) { g.surf(K_PLAIN, 0.8); const rnd = rng(seed * 7 + 1); for (let i = 0; i < 7; i++) { const a = rnd() * TAU, y = 0.08 + rnd() * 0.25; g.in(M(Math.cos(a) * 0.35, y, Math.sin(a) * 0.35, 0, -a / DEG + 90, 0), () => g.stud(0.03 + rnd() * 0.03, mul(rgb(0x6a2a1a), 0.7 + rnd() * 0.4), 6, 0.5)); } }
}
const SCR = { arm: 2.8, sub: 1.2 };
function scramblerBase(g) {
  plinth(g, 1.0, 0.14, WOOD_D, RUST, 8, 20);
  g.surf(K_PLAIN, 0.5, 0.7); g.in(M(0, 0.14, 0), () => g.cyl(0.55, 0.45, 0.3, nq(12), rustCol(8)));
  bulbRing(g, 1.02, 0.08, 16, 0.03, [BULB_R, BULB]);
  g.in(M(0.75, 0.14, 0.75, 0, 40, 0), () => { if (LV < 2) signboard(g, 0.5, 0.22, 81, { col: CREAM, edge: PURP }); });
}
function scramblerRotor(g) {
  const { arm } = SCR;
  g.surf(K_PLAIN, 0.5, 0.7);
  g.in(M(0, 0.44, 0), () => g.cyl(0.24, 0.2, 1.25, nq(10), paintCol(PURP, 4, 0.6)));
  g.in(M(0, 1.69, 0), () => { drum(g, 12, profAt([[0.42, 0], [0.45, 0.06], [0.3, 0.18], [0.08, 0.36], [0, 0.42]]), [RED, YEL], 13, { nv: nq(5), kind: K_PLAIN, rot: 0.7 }); bulbRing(g, 0.44, 0.03, 12, 0.03); g.in(M(0, 0.3, 0), () => daemonHead(g, 0.65, 2)); });
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * TAU, c = Math.cos(a), s = Math.sin(a);
    rod(g, [c * 0.2, 1.55, s * 0.2], [c * arm, 1.05, s * arm], 0.07, rustCol(k), 8, 0.6);
    rod(g, [c * 0.2, 0.85, s * 0.2], [c * arm * 0.7, 1.15, s * arm * 0.7], 0.035, rustCol(k + 3), 6, 0.6);
    rod(g, [c * arm, 1.12, s * arm], [c * arm, 0.72, s * arm], 0.05, rustCol(k + 6), 6, 0.6);
    bulbsAlong(g, [c * 0.5, 1.6, s * 0.5], [c * (arm - 0.2), 1.15, s * (arm - 0.2)], 5, 0.028, [BULB, BULB_P]);
  }
}
function scramblerSub(g) {
  const { sub } = SCR;
  g.surf(K_PLAIN, 0.5, 0.7); g.in(M(0, 0.62, 0), () => g.cyl(0.12, 0.1, 0.14, nq(8), YEL));
  for (let j = 0; j < 3; j++) {
    const a = (j / 3) * TAU, c = Math.cos(a), s = Math.sin(a);
    rod(g, [0, 0.68, 0], [c * sub, 0.62, s * sub], 0.035, rustCol(j + 9), 5, 0.6);
    rod(g, [c * sub, 0.64, s * sub], [c * sub, 0.42, s * sub], 0.03, IRON);
    g.in(M(c * sub, 0.06, s * sub, 0, -a / DEG - 90, 0), () => { scabCar(g, 20 + j, [RED, PURP, rgb(0x8a6a2a)][j]); if (j === 0) g.in(M(0, 0.2, -0.05), () => sitter(g, 0.9, CREAM, rgb(0xb8b07a), { hat: RED })); else if (j === 1) g.in(M(0, 0.2, -0.05), () => imp(g, 0.36, j)); });
  }
}
function rideScrambler() {
  const base = lm('scramblerBase', scramblerBase), rotor = lm('scramblerRotor', scramblerRotor), sg = lods('scramblerSub', scramblerSub);
  const subs = [0, 1, 2].map((k) => { const m = lodMesh(sg), a = (k / 3) * TAU; m.position.set(Math.cos(a) * SCR.arm, 0, Math.sin(a) * SCR.arm); rotor.add(m); return m; });
  const set = (ang) => { rotor.rotation.y = -ang; subs.forEach((m, k) => { m.rotation.y = 3.4 * ang - k; }); };
  const root = piece([base, rotor], (t) => set(t * 0.15 / TICK), 3.6);
  return driven(root, (it, alpha) => set((it.angle || 0) + (it.spin || 0) * alpha));
}

/** Stomach-Churner Tilt-a-Whirl, 3 x 3: a motor house in its grease slick; three clam-shell cars whirl at r 3 */
const TAW = { R: 3 };
function tiltBase(g) {
  // the grease slick, r 5, glossy and ragged at the rim
  g.surf(K_PLAIN, 0.12, 0.1, 0.0);
  g.sheet(nq(40), nq(8), (u, v) => { const a = u * TAU, r = (4.7 + 0.45 * noise3(Math.cos(a) * 2, 1, Math.sin(a) * 2)) * Math.sqrt(v); return [Math.cos(a) * r, 0.02, Math.sin(a) * r]; }, (x, y, z) => mix(mix(GREASE, BILE, 0.25), BILE, 0.35 * smooth(0.5, 0.8, noise3(x * 0.7, 2, z * 0.7))));
  // the motor house: an octagon of striped boards under a peaked roof
  drum(g, 8, (v) => [0.95, v * 0.62], [RED, CREAM], 3, { a0: Math.PI / 8, nv: 1, kind: K_WOOD, rot: 0.6 });
  drum(g, 8, (v) => [1.08 * (1 - v * 0.85), 0.64 + v * 0.75], [YEL, RED], 33, { a0: Math.PI / 8, nv: 2 });
  valance(g, 8, 1.09, 0.65, 0.12, [RED, YEL], 35, Math.PI / 8);
  g.in(M(0, 0.64, 0), () => bulbRing(g, 1.1, 0, 16, 0.03));
  g.in(M(0, 0, 0.94), () => { g.surf(K_PLAIN, 1); g.flat([[-0.18, 0.01, 0.01], [0.18, 0.01, 0.01], [0.18, 0.45, 0.01], [-0.18, 0.45, 0.01]], VOID); });
  g.in(M(0, 1.3, 0), () => { daemonHead(g, 0.75, 3); g.in(M(0, 1.12, 0), () => pennon(g, 0.4, 0.34, RED, CREAM)); });
  for (let i = 0; i < 3; i++) { const a = i * 2.1 + 1; g.in(M(Math.cos(a) * 1.15, 0, Math.sin(a) * 1.15), () => fungus(g, 4, 0.2, i + 7)); }
}
function tiltRotor(g) {
  const { R } = TAW;
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * TAU, c = Math.cos(a), s = Math.sin(a);
    rod(g, [c * 0.9, 0.5, s * 0.9], [c * R, 0.36, s * R], 0.06, paintCol(YEL, k, 0.5), 8, 0.4);
    rod(g, [c * 0.9, 0.3, s * 0.9], [c * (R - 0.2), 0.32, s * (R - 0.2)], 0.03, rustCol(k), 5);
    g.surf(K_PLAIN, 0.5, 0.8); g.in(M(c * R, 0.18, s * R), () => g.cyl(0.08, 0.08, 0.22, nq(8), IRON));
  }
}
/** a clam-shell car, open toward +Z: a half shell, a bench, a lap bar, bulbs round its lip */
function clamCar(g, seed, col) {
  g.surf(K_PLAIN, 0.5, 0.2);
  g.sheet(nq(16), nq(8), (u, v) => { const a = -Math.PI * 0.1 + u * Math.PI * 1.2, el = v * Math.PI * 0.5, r = 0.48 * (1 + 0.06 * Math.sin(u * 16)); return [Math.cos(a + Math.PI) * Math.cos(el) * r * -1, Math.sin(el) * r * 0.9 + 0.08, -Math.sin(a) * Math.cos(el) * r]; },
    (x, y, z, nx, ny, nz, u) => rotten(Math.floor(u * 8) % 2 ? col : CREAM, x, y, z, seed, 0.5), false);
  g.surf(K_WOOD, 0.85); g.in(M(0, 0.08, 0), () => g.cyl(0.5, 0.5, 0.06, nq(14), woodTint(WOOD_D, seed), true, true));
  g.surf(K_CLOTH, 0.9); g.in(M(0, 0.2, -0.15), () => g.cbox(0.6, 0.1, 0.22, 0.03, PURP));
  rod(g, [-0.3, 0.32, 0.12], [0.3, 0.32, 0.12], 0.018, BRASS);
  g.in(M(0, 0, 0), () => { if (LV < 2) for (let i = 0; i <= 6; i++) { const a = Math.PI * 1.1 - (i / 6) * Math.PI * 1.2; g.in(M(Math.cos(a) * 0.49, 0.1, -Math.sin(a) * 0.49), () => bulb(g, 0.025, i % 2 ? BULB : BULB_R)); } });
  if (seed % 2) g.in(M(0.1, 0.24, -0.1), () => sitter(g, 0.85, ROT_D, rgb(0xb8b07a), { skull: seed % 3 === 0 }));
}
function rideTiltAWhirl() {
  const base = lm('tiltBase', tiltBase), rotor = lm('tiltRotor', tiltRotor);
  const cars = [0, 1, 2].map((k) => { const m = lm(`clamCar${k}`, (g) => clamCar(g, k + 1, [RED, PURP, TEAL][k])); const a = (k / 3) * TAU; m.position.set(Math.cos(a) * TAW.R, 0.3, Math.sin(a) * TAW.R); rotor.add(m); return m; });
  const set = (ang) => { rotor.rotation.y = -ang; cars.forEach((m, k) => { m.rotation.y = -((k / 3) * TAU + Math.sin(ang * 3 + k) * 0.8) - Math.PI / 2; m.rotation.z = Math.sin(ang * 2 + k * 2) * 0.12; }); };
  const root = piece([base, rotor], (t) => set(t * 0.22 / TICK), 5);
  return driven(root, (it, alpha) => set((it.angle || 0) + (it.spin || 0) * alpha));
}

/** Yeast-Vat Centrifuge, 2 x 2: a hooped tun frothing over; its paddle rotor stirs the swirl round it (r 3-4) */
function yeastBase(g) {
  g.in(M(0, 0, 0), () => barrel(g, 0.82, 1.3, WOOD_L, 4));
  // the froth over the rim and down the staves
  g.surf(K_PLAIN, 0.7, 0, 0.04);
  const rnd = rng(77);
  for (let i = 0; i < (LV ? 10 : 26); i++) { const a = rnd() * TAU, r = rnd() * 0.72; g.in(M(Math.cos(a) * r, 1.28 + rnd() * 0.1, Math.sin(a) * r), () => g.add(new THREE.IcosahedronGeometry(0.1 + rnd() * 0.12, LV ? 0 : 1), mul(mix(rgb(0xe0d090), ROT, rnd() * 0.4), 0.8 + rnd() * 0.3))); }
  for (let i = 0; i < (LV > 1 ? 0 : 6); i++) { const a = rnd() * TAU; g.tube([[Math.cos(a) * 0.8, 1.3, Math.sin(a) * 0.8], [Math.cos(a) * 0.87, 1.0, Math.sin(a) * 0.87], [Math.cos(a) * 0.86, 0.6 - rnd() * 0.4, Math.sin(a) * 0.86]], [0.06, 0.04, 0.01], 5, rgb(0xd8cc90), true); }
  // a tap and a pipe, a ladder up the side, a warning board
  pipe(g, [[0.8, 0.3, 0.2], [1.05, 0.3, 0.2], [1.1, 0.1, 0.2]], 0.05, mix(BRASS, ROT, 0.3), { every: 2 });
  if (LV < 2) { g.surf(K_WOOD, 0.9); for (const e of [-1, 1]) timber(g, [-0.88, 0, e * 0.17], [-0.84, 1.4, e * 0.17], 0.04, WOOD_D, e); for (let i = 1; i < 7; i++) timber(g, [-0.89 + i * 0.006, i * 0.2, -0.17], [-0.89 + i * 0.006, i * 0.2, 0.17], 0.03, WOOD_L, i); }
  g.in(M(0.3, 0.5, 0.86, 0, 15, 0), () => { if (LV < 2) signboard(g, 0.45, 0.25, 91, { col: YEL, edge: INK }); });
  g.in(M(-0.35, 1.38, 0.3), () => imp(g, 0.4, 2, { wave: true })); g.in(M(0, 1.9, 0), () => flies(g, 14, 0.8, 5));
  g.in(M(0.75, 0, -0.7), () => bileVat(g, 0.2, 0.3, 6));
}
function yeastRotor(g) {
  g.surf(K_PLAIN, 0.5, 0.8);
  g.in(M(0, 1.2, 0), () => g.cyl(0.07, 0.07, 0.95, nq(8), rustCol(1)));
  g.in(M(0, 2.05, 0, 90, 0, 0), () => cartWheel(g, 0.3, 8, rustCol(3), IRON_L, 4, { th: 0.06 }));
  for (let k = 0; k < 2; k++) {
    const a = k * Math.PI, c = Math.cos(a), s = Math.sin(a);
    rod(g, [0, 1.95, 0], [c * 1.1, 1.45, s * 1.1], 0.05, rustCol(k), 6);
    rod(g, [c * 1.1, 1.45, s * 1.1], [c * 3.3, 0.22, s * 3.3], 0.045, rustCol(k + 2), 6);
    rod(g, [c * 0.4, 1.7, s * 0.4], [c * 2.2, 0.85, s * 2.2], 0.025, IRON);
    for (const r of [2.2, 2.75, 3.3]) g.in(M(c * r, 0.12, s * r, 0, -a / DEG, 0), () => { g.surf(K_WOOD, 0.9); g.cbox(0.06, 0.28, 0.42, 0.01, woodTint(WOOD_D, r)); });
  }
  // the foam the paddles drag round: a broken spiral of froth on the ground
  if (LV < 2) {
    g.surf(K_PLAIN, 0.8, 0, 0.03);
    for (let arm = 0; arm < 3; arm++) g.sheet(nq(30), 1, (u, v) => { const a = arm * TAU / 3 + u * 2.6, r = 1.1 + u * 2.6, w = 0.18 * Math.sin(u * Math.PI) + 0.04; return [Math.cos(a) * (r + (v - 0.5) * w), 0.025, Math.sin(a) * (r + (v - 0.5) * w)]; }, (x, y, z) => mul(rgb(0xd8d0a0), 0.65 + 0.45 * noise3(x * 6, 1, z * 6)));
  }
}
function rideYeastVat() {
  const base = lm('yeastBase', yeastBase), rotor = lm('yeastRotor', yeastRotor);
  const root = piece([base, rotor], (t) => { rotor.rotation.y = -t * 0.3 / TICK; }, 3.5);
  return driven(root, (it, alpha) => { rotor.rotation.y = -((it.angle || 0) + (it.spin || 0) * alpha); });
}

/** Bone-Grinder Rotor, 2 x 2: an iron trough of bone-mush, two spiked edge-runner stones going round */
function grinderBase(g) {
  g.surf(K_PLAIN, 0.55, 0.7);
  g.lathe([[1.0, -0.05], [1.05, 0.3], [1.12, 0.36], [1.12, 0.4], [0.98, 0.4], [0.96, 0.22]], nq(26), rustCol(6));
  g.surf(K_PLAIN, 0.7, 0, 0.02);
  g.in(M(0, 0.2, 0), () => g.sheet(nq(26), 3, (u, v) => { const a = u * TAU, r = 0.97 * v; return [Math.cos(a) * r, 0.03 * noise3(Math.cos(a) * r * 4, 1, Math.sin(a) * r * 4), Math.sin(a) * r]; }, (x, y, z) => mix(rgb(0xc8a890), rgb(0x8a3a2a), smooth(0.4, 0.8, noise3(x * 5, 2, z * 5)))));
  g.in(M(0, 0.2, 0), () => g.cyl(0.18, 0.15, 0.3, nq(10), IRON_L));
  // the leavings: bones and skulls heaped round the rim
  if (LV < 2) {
    const rnd = rng(31);
    for (let i = 0; i < (LV ? 6 : 14); i++) { const a = rnd() * TAU, r = 1.2 + rnd() * 0.5, b = rnd() * TAU; g.in(M(Math.cos(a) * r, 0.03, Math.sin(a) * r), () => bone(g, [Math.cos(b) * -0.14, 0, Math.sin(b) * -0.14], [Math.cos(b) * 0.14, 0.02, Math.sin(b) * 0.14], 0.022, i)); }
    for (let i = 0; i < 4; i++) { const a = i * 1.7 + 0.5; g.in(M(Math.cos(a) * 1.35, 0, Math.sin(a) * 1.35, 0, -a / DEG + 90, 0), () => skull(g, 0.8, LV > 0)); }
  }
}
function spikedStone(g, r, w, seed) {
  g.surf(K_STONE, 0.9);
  g.in(M(0, 0, 0, 0, 0, 90), () => g.in(M(0, -w / 2, 0), () => g.cyl(r, r, w, nq(16), (x, y, z) => mul(rgb(0x7a7064), 0.7 + 0.4 * noise3(x * 6 + seed, y * 6, z * 6)), true, true)));
  g.surf(K_PLAIN, 0.5, 0.8);
  const n = LV > 1 ? 6 : 12;
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU; for (const e of [-1, 1]) g.in(M(e * w * 0.25, Math.sin(a) * r, Math.cos(a) * r, a / DEG, 0, 0), () => g.cyl(0.035, 0, 0.12, 5, mix(IRON, RUST, 0.5))); }
}
function grinderRotor(g) {
  g.surf(K_PLAIN, 0.5, 0.8);
  g.in(M(0, 0.4, 0), () => g.cyl(0.08, 0.08, 1.0, nq(8), rustCol(3)));
  rod(g, [-0.85, 0.62, 0], [0.85, 0.62, 0], 0.05, rustCol(4), 8);
  for (const e of [-1, 1]) g.in(M(e * 0.58, 0.62, 0), () => spikedStone(g, 0.4, 0.24, e + 3));
  // the driving crown: a gear and a ring of skulls
  g.in(M(0, 1.35, 0, 90, 0, 0), () => cartWheel(g, 0.32, 10, rustCol(9), IRON_L, 5, { th: 0.05 }));
  if (LV < 2) for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; g.in(M(Math.cos(a) * 0.22, 1.4, Math.sin(a) * 0.22, 0, -a / DEG + 90, 0), () => skull(g, 0.55, LV > 0)); }
  rod(g, [0, 1.4, 0], [0, 1.7, 0], 0.03, IRON);
  g.in(M(0, 1.62, 0), () => daemonHead(g, 0.42, 4, { cyclops: true }));
  g.in(M(0, 1.0, 0), () => flies(g, 18, 1.1, 2));
}
function rideBoneGrinder() {
  const base = lm('grinderBase', grinderBase), rotor = lm('grinderRotor', grinderRotor);
  const root = piece([base, rotor], (t) => { rotor.rotation.y = -t * 0.4 / TICK; }, 2);
  return driven(root, (it, alpha) => { rotor.rotation.y = -((it.angle || 0) + (it.spin || 0) * alpha); });
}

/** Turnstile Turnpike, 6 x 1 (1 x 6 turned): an arch of striped pylons over a spiked revolving bar that lies across the gap when shut */
function turnBase(g) {
  const L = 3.0;
  for (const e of [-1, 1]) g.in(M(e * L, 0, 0), () => { barber(g, 0.14, 2.25, RED, CREAM, 4, e + 2); g.in(M(0, 2.28, 0), () => daemonHead(g, 0.5, e > 0 ? 5 : 6)); g.surf(K_PLAIN, 0.5, 0.7); g.cyl(0.24, 0.2, 0.12, nq(10), rustCol(e)); });
  // the arch and its sign
  const pts = [];
  for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push([(t - 0.5) * 2 * L, 2.1 + Math.sin(t * Math.PI) * 0.5, 0]); }
  g.surf(K_PLAIN, 0.5, 0.7); g.tube(pts, 0.05, nq(6), rustCol(5), false);
  if (LV < 2) for (let i = 1; i < 12; i++) bulbsAlong(g, pts[i], pts[i], 1, 0.035, i % 2 ? BULB : BULB_G);
  g.in(M(0, 2.45, 0.04), () => signboard(g, 1.5, 0.36, 101, { col: YEL, edge: RED, rows: 1 }));
  g.in(M(0, 2.45, -0.04, 0, 180, 0), () => signboard(g, 1.5, 0.36, 102, { col: YEL, edge: RED, rows: 1 }));
  // the hub's footing
  g.surf(K_PLAIN, 0.5, 0.75); g.in(M(0, 0, 0), () => g.cyl(0.3, 0.26, 0.1, nq(12), rustCol(7)));
}
function turnRotor(g) {
  g.surf(K_PLAIN, 0.5, 0.7);
  g.in(M(0, 0.1, 0), () => g.cyl(0.13, 0.11, 1.0, nq(10), paintCol(PURP, 3)));
  g.in(M(0, 1.1, 0), () => g.lathe([[0.16, 0], [0.2, 0.06], [0.08, 0.2], [0, 0.26]], nq(10), GOLD));
  for (const y of [0.35, 0.62, 0.88]) {
    g.surf(K_WOOD, 0.6);
    g.in(M(0, y, 0, 0, 0, 90), () => g.in(M(0, -2.75, 0), () => g.sheet(nq(8), nq(30), (u, v) => { const a = u * TAU; return [Math.cos(a) * 0.045, v * 5.5, Math.sin(a) * 0.045]; }, (x, yy, z, nx, ny, nz, u, v) => (Math.floor(v * 22 + u * 2) % 2 ? RED : CREAM), true)));
    if (LV < 2) for (let i = -5; i <= 5; i++) if (i) g.in(M(i * 0.5, y, 0), () => { g.surf(K_PLAIN, 0.4, 0.85); for (const e of [-1, 1]) g.in(M(0, 0, e * 0.04, e * 90, 0, 0), () => g.cyl(0.018, 0, 0.11, 4, IRON)); });
  }
  for (const e of [-1, 1]) g.in(M(e * 2.78, 0.62, 0), () => { g.surf(K_PLAIN, 0.4, 0.85); g.cbox(0.06, 0.6, 0.1, 0.01, BRASS); });
}
function rideTurnstile(def, w, h) {
  const turn = h > w;
  const base = lm('turnBase', turnBase, turn), rotor = lm('turnRotor', turnRotor);
  const off = turn ? Math.PI / 2 : 0;
  const root = piece([base, rotor], (t) => { const k = (t / TICK) % 50; rotor.rotation.y = off + (k < 32 ? -k * 0.35 : 0); }, 3);
  return driven(root, (it, alpha) => { rotor.rotation.y = off - ((it.angle || 0) + (it.spin || 0) * alpha); });
}

// =====================================================================================================
// Ferris Wheel of Fortune, 3 x 3: the great rough-hewn wheel of the wagon-slum. It turns with item.angle; the
// fortune-teller's dial at its foot points to the weather it has rolled, and the lamp over it burns that colour.
// =====================================================================================================
const FW = { hub: 3.25, R: 2.6, n: 10, zf: 0.3 };
function fwFrame(g) {
  const { hub } = FW;
  for (const z of [-0.62, 0.62]) {
    for (const x of [-1.35, 1.35]) timber(g, [x, -0.05, z], [0, hub + 0.1, z * 0.62], 0.13, WOOD_L, x + z);
    timber(g, [-1.35, 0.06, z], [1.35, 0.06, z], 0.1, WOOD, z);
    timber(g, [-0.95, 1.05, z * 0.85], [0.95, 1.05, z * 0.85], 0.08, WOOD, z + 1);
    timber(g, [-0.5, 2.2, z * 0.74], [0.5, 2.2, z * 0.74], 0.07, WOOD, z + 2);
    timber(g, [-0.95, 1.05, z * 0.85], [0.5, 2.2, z * 0.74], 0.06, WOOD_D, z + 3);
    timber(g, [0.95, 1.05, z * 0.85], [-0.5, 2.2, z * 0.74], 0.06, WOOD_D, z + 4);
    g.surf(K_PLAIN, 0.5, 0.8); g.in(M(0, hub, z * 0.62), () => g.cbox(0.22, 0.22, 0.08, 0.02, rustCol(z)));
  }
  for (const x of [-1.35, 1.35]) timber(g, [x, 0.06, -0.62], [x, 0.06, 0.62], 0.09, WOOD_D, x);
  g.surf(K_PLAIN, 0.45, 0.85); g.in(M(0, hub, -0.45, 90, 0, 0), () => g.cyl(0.07, 0.07, 0.9, nq(8), IRON, true, true));
  // the boarding stage and its rope
  g.surf(K_WOOD, 0.88); g.in(M(0, 0.07, 0.95), () => g.cbox(1.2, 0.14, 0.5, 0.015, woodTint(WOOD_L, 4)));
  g.in(M(0, 0.04, 1.3), () => g.cbox(1.0, 0.08, 0.2, 0.012, woodTint(WOOD_L, 5)));
  for (const x of [-0.6, 0.6]) { timber(g, [x, 0, 1.2], [x, 0.85, 1.2], 0.06, WOOD, x); g.in(M(x, 0.88, 1.2), () => bulb(g, 0.04)); }
  rope(g, [[-0.6, 0.75, 1.2], [0, 0.62, 1.24], [0.6, 0.75, 1.2]], 0.016, PINK, 5);
  // the fortune-teller's kiosk at the west foot: striped walls, and a painted dial on its roof board
  g.in(M(-1.05, 0, 1.0), () => {
    g.surf(K_WOOD, 0.85);
    for (const [x, z, w, d] of [[0, -0.22, 0.6, 0.04], [-0.28, 0, 0.04, 0.44], [0.28, 0, 0.04, 0.44]]) g.in(M(x, 0.35, z), () => g.cbox(w, 0.7, d, 0.01, (xx, y, zz) => rotten(Math.floor((xx + zz + 3) * 14) % 2 ? RED : CREAM, xx, y, zz, 7, 0.5)));
    g.in(M(0, 0.36, 0.2), () => g.cbox(0.6, 0.12, 0.08, 0.01, woodTint(WOOD_L, 2)));
    for (const x of [-0.28, 0.28]) timber(g, [x, 0.7, 0.2], [x, 1.2, 0.2], 0.04, WOOD_D, x);
    g.in(M(0, 1.22, 0), () => g.cbox(0.7, 0.05, 0.55, 0.01, woodTint(WOOD_D, 3)));
    g.in(M(0, 1.6, 0.04), () => {
      g.surf(K_WOOD, 0.7);
      g.in(M(0, 0, 0, 90, 0, 0), () => g.cyl(0.36, 0.36, 0.05, nq(18), WOOD_D, true, true));
      for (let i = 0; i < 6; i++) g.sheet(3, 1, (u, v) => { const a = ((i + u) / 6) * TAU; return [Math.cos(a) * 0.33 * v, Math.sin(a) * 0.33 * v, 0.03]; }, [YEL, BULB_G, RED, CREAM, PURP, rgb(0x9a9a8a)][i]);
      bulbRing(g, 0, 0, 1, 0.03);
    });
    timber(g, [0, 1.22, 0], [0, 1.25, 0], 0.03, WOOD, 1);
    if (LV < 2) g.in(M(0, 0.62, 0.05), () => sitter(g, 1.1, PURP, rgb(0xb8a07a), { hat: PURP }));
  });
}
function fwWheel(g) {
  const { R, n, zf } = FW, rim = (k, r, z) => { const a = (k / n) * TAU; return [Math.cos(a) * r, Math.sin(a) * r, z]; };
  for (const z of [-zf, zf]) {
    for (let k = 0; k < n; k++) timber(g, [0, 0, z], rim(k, R, z), 0.08, WOOD_L, k + z * 10);
    for (let k = 0; k < n; k++) { g.surf(K_WOOD, 0.8); g.beamTo(rim(k, R + 0.04, z), rim(k + 1, R + 0.04, z), 0.1, 0.08, 0.012, (x, y, zz) => rotten(k % 3 === 1 ? CREAM : RED, x, y + 3, zz, 80 + k, 0.35), 2); }
    if (LV < 2) for (let k = 0; k < n; k++) { g.surf(K_WOOD, 0.8); g.beamTo(rim(k + 0.5, 0.62, z), rim(k + 1.5, 0.62, z), 0.06, 0.05, 0.01, k % 2 ? RED : CREAM); }
    bulbRing(g, 0, 0, 0, 0.03);
  }
  // bulbs along every other spoke and on the rim joints
  if (LV < 2) for (let k = 0; k < n; k++) { const p = rim(k, R + 0.12, zf + 0.06); g.in(M(...p), () => bulb(g, 0.04, k % 2 ? BULB : BULB_R)); if (k % 2 === 0) bulbsAlong(g, rim(k, 0.4, zf + 0.06), rim(k, R - 0.2, zf + 0.06), 5, 0.028, BULB, true); }
  for (let k = 0; k < n; k++) { const a = rim(k, R + 0.04, 0); g.surf(K_PLAIN, 0.45, 0.85); g.in(M(a[0], a[1], -zf - 0.07, 90, 0, 0), () => g.cyl(0.03, 0.03, zf * 2 + 0.14, 6, IRON, true, true)); }
  g.surf(K_PLAIN, 0.4, 0.85);
  g.in(M(0, 0, -zf - 0.06, 90, 0, 0), () => g.cyl(0.18, 0.18, zf * 2 + 0.12, nq(12), rustCol(2), true, true));
  for (const s of [-1, 1]) g.in(M(0, 0, s * (zf + 0.07)), () => { g.add(new THREE.SphereGeometry(0.11, nq(10), nq(6), 0, TAU, 0, Math.PI / 2).rotateX(s * Math.PI / 2), GOLD); if (s > 0) g.in(M(0, -0.4, 0.0), () => daemonHead(g, 0.8, 7)); });
}
/** one car of the wheel, hung from its pivot at the origin: a rough open box with a rider or two */
function fwCar(g, seed) {
  const z = 0.27;
  if (LV > 1) { g.surf(K_WOOD, 0.85); g.in(M(0, -0.5, 0), () => g.cbox(0.48, 0.3, 0.46, 0.01, seed % 2 ? RED : CREAM)); rod(g, [0, 0, 0], [0, -0.35, 0], 0.015, IRON); return; }
  g.surf(K_PLAIN, 0.5, 0.8);
  for (const s of [-1, 1]) g.tube([[0, 0, s * z], [0, -0.16, s * z], [0, -0.3, s * z * 0.9]], 0.014, 4, IRON, false);
  const y = -0.48;
  g.surf(K_WOOD, 0.85);
  g.in(M(0, y - 0.13, 0), () => g.cbox(0.48, 0.04, 0.46, 0.008, woodTint(WOOD_D, seed)));
  for (const s of [-1, 1]) { g.in(M(s * 0.23, y, 0), () => g.cbox(0.04, 0.26, 0.46, 0.008, rotCol(seed % 2 ? RED : CREAM, seed + s, 0.4))); g.in(M(0, y, s * 0.22), () => g.cbox(0.48, 0.26, 0.04, 0.008, rotCol(seed % 2 ? CREAM : RED, seed + 4 + s, 0.4))); }
  g.in(M(0, y + 0.14, 0), () => { for (const s of [-1, 1]) { g.in(M(0, 0, s * 0.22), () => g.cbox(0.5, 0.035, 0.05, 0.008, YEL)); g.in(M(s * 0.23, 0, 0), () => g.cbox(0.05, 0.035, 0.48, 0.008, YEL)); } });
  g.surf(K_PLAIN, 0.5, 0.8); g.in(M(0, -0.3, -z, 90, 0, 0), () => g.cyl(0.018, 0.018, z * 2, 5, IRON, true, true));
  if (seed % 3 !== 2) g.in(M(0, y - 0.08, -0.05), () => sitter(g, 1.15, [ROT_D, PURP, rgb(0x6a5a2a)][seed % 3], rgb(0xb8b07a), { skull: seed % 4 === 3, hat: seed % 2 ? RED : null }));
}
const WEATHER_COL = { acidRain: 0x9ae03a, healingMist: 0xf08ad0, blindFog: 0xc8c8b8 };
const WEATHER_DIAL = { acidRain: 1, healingMist: 4, blindFog: 5 };
function rideWheelOfFortune() {
  const frame = lm('fwFrame', fwFrame), wheel = lm('fwWheel', fwWheel), cg = [0, 1, 2, 3].map((k) => lods(`fwCar${k}`, (g) => fwCar(g, k)));
  wheel.position.set(0, FW.hub, 0);
  const cars = [];
  for (let k = 0; k < FW.n; k++) cars.push(lodMesh(cg[k % 4]));
  // the weather lamp and the dial's pointer: their own materials, so the lamp can change colour
  const lampMat = new THREE.MeshStandardMaterial({ color: 0x404040, emissive: 0xffd080, emissiveIntensity: 1.4, roughness: 0.4 });
  const lamp = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 1), lampMat); lamp.position.set(-1.05, 2.12, 1.05);
  const ptr = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.3, 4).translate(0, 0.15, 0), new THREE.MeshStandardMaterial({ color: 0x1a1a1a, metalness: 0.6, roughness: 0.4 }));
  ptr.position.set(-1.05, 1.6, 1.12);
  let key = null;
  const set = (ang, wkey, dial, t) => {
    wheel.rotation.z = ang;
    cars.forEach((c, k) => { const b = ang + (k / FW.n) * TAU, r = FW.R + 0.04; c.position.set(Math.cos(b) * r, FW.hub + Math.sin(b) * r, 0); c.rotation.z = Math.sin(t * 1.1 + k * 1.7) * 0.06; });
    ptr.rotation.z = dial;
    if (wkey !== key) { key = wkey; lampMat.emissive.setHex(WEATHER_COL[wkey] || 0xffd080); }
    lampMat.emissiveIntensity = 1.1 + 0.4 * Math.sin(t * 3);
  };
  const root = piece([frame, wheel, ...cars, lamp, ptr], (t) => { const k = Math.floor(t / (50 * TICK)) % 3, wk = ['acidRain', 'healingMist', 'blindFog'][k]; set(t * (TAU / 200) / TICK, wk, -((WEATHER_DIAL[wk] + 0.5) / 6) * TAU + Math.PI / 2, t); }, 3.2);
  return driven(root, (it, alpha, t) => {
    const wk = it.weather && it.weather.key, target = -(((WEATHER_DIAL[wk] ?? 0) + 0.5) / 6) * TAU + Math.PI / 2;
    // while the turn is young the dial still spins down to its answer
    const ph = it.phase || 0, dial = ph < 0.12 ? target + (1 - ph / 0.12) ** 2 * TAU * 3 : target;
    set((it.angle || 0) + (it.spin || 0) * alpha, wk, dial, t);
  });
}

// =====================================================================================================
// Human Cannonball Mortar, 2 x 2: a fat clown-painted mortar on a turntable; it turns to item.aim (its barrel
// points along local +X) and kicks back when item.fired
// =====================================================================================================
function cannonBase(g) {
  g.surf(K_WOOD, 0.9);
  g.in(M(0, 0, 0), () => plinth(g, 0.98, 0.12, WOOD_D, RUST, 2, 22));
  g.surf(K_PLAIN, 0.5, 0.8); g.in(M(0, 0.12, 0), () => g.lathe([[0.82, 0], [0.84, 0.05], [0.78, 0.07]], nq(22), rustCol(3)));
  // a net of the misfired and a powder keg
  if (LV < 2) { g.in(M(0.72, 0.12, 0.7), () => barrel(g, 0.13, 0.3, rgb(0x5a3a22), 4)); g.in(M(-0.78, 0.12, 0.62, 0, 30, 0), () => crate(g, 0.22, 4, WOOD_L)); }
}
function cannonTurret(g) {
  // the carriage cheeks either side of the trunnions
  for (const z of [-0.36, 0.36]) {
    g.surf(K_WOOD, 0.85);
    g.in(M(0, 0.12, z), () => prism(g, [[-0.55, 0], [0.45, 0], [0.25, 0.55], [-0.15, 0.62], [-0.5, 0.3]], 0.1, (x, y) => rotten(Math.floor((x + y + 2) * 5) % 2 ? RED : YEL, x, y, z, 3, 0.5), null));
    g.surf(K_PLAIN, 0.5, 0.8); g.in(M(0, 0.62, z, 90, 0, 0), () => g.cyl(0.09, 0.09, 0.1, nq(10), rustCol(z), true, true));
  }
  g.surf(K_WOOD, 0.9); g.in(M(-0.05, 0.16, 0), () => g.cbox(0.95, 0.1, 0.8, 0.02, woodTint(WOOD_D, 3)));
  for (const x of [-0.4, 0.3]) for (const z of [-0.45, 0.45]) g.in(M(x, 0.15, z, 90, 0, 0), () => cartWheel(g, 0.13, 6, WOOD_L, WOOD, x * 10 + z, { th: 0.05 }));
  if (LV < 2) g.in(M(-0.7, 0.12, 0.3, 0, 90, 0), () => sitter(g, 1.0, RED, rgb(0xc8b88a), { hat: YEL }));
  // a bunch of red balloons tied to the carriage
  if (LV < 2) for (let i = 0; i < 3; i++) { const p2 = [-0.45 + i * 0.12, 1.35 + i * 0.15, -0.45 + (i % 2) * 0.1]; rope(g, [[-0.4, 0.5, -0.4], p2], 0.004, [0.2, 0.15, 0.1], 3); g.surf(K_PLAIN, 0.3, 0.05); g.in(M(...p2), () => g.add(new THREE.SphereGeometry(0.12, nq(10), nq(8)).scale(1, 1.15, 1), mul(RED, 1.25))); }
}
/** the barrel: along +X from its trunnions, cocked up 52 degrees, striped in a spiral with a jester's grin at the muzzle */
const CANNON_EL = 52;
function cannonBarrel(g) {
  g.in(M(0, 0, 0, 0, 0, CANNON_EL), () => g.in(M(0, 0, 0, 0, 0, -90), () => {
    g.surf(K_PLAIN, 0.45, 0.5);
    g.lathe([[0.3, -0.42], [0.36, -0.3]], nq(22), mix(IRON, RUST, 0.4));
    helix(g, profAt([[0.36, -0.3], [0.37, 0.2], [0.33, 0.8]]), 8, 0.6, [RED, CREAM], 5, { rows: 8 });
    g.lathe([[0.33, 0.8], [0.36, 0.86], [0.42, 0.92], [0.4, 1.02], [0.3, 1.02], [0.26, 0.9]], nq(22), (x, y, z) => mix(rotten(YEL, x, y, z, 6, 0.6), rustCol(6)(x, y, z), 0.45 * smooth(0.4, 0.7, noise3(x * 6, y * 6, z * 6))));
    g.in(M(0, 1.0, 0), () => { g.surf(K_PLAIN, 1); g.add(new THREE.CircleGeometry(0.27, nq(14)).rotateX(-Math.PI / 2), VOID); });
    g.in(M(0, 0.78, 0, -90 + CANNON_EL, 0, 0), () => imp(g, 0.45, 0, { wave: true, hat: YEL }));
    g.in(M(0, -0.42, 0), () => g.lathe([[0.3, 0], [0.22, -0.12], [0, -0.18]], nq(16), mix(IRON, RUST, 0.4)));
    // the grin and the eyes painted on the muzzle swell
    if (LV < 2) { g.surf(K_PLAIN, 0.6); g.in(M(0, 0.6, 0.345, 0, 0, 0), () => { g.sheet(nq(10), 1, (u, v) => [(u - 0.5) * 0.36, -0.08 * Math.sin(u * Math.PI) + v * 0.05, 0.02 * Math.sin(u * Math.PI)], mul(RED, 0.6)); for (const e of [-1, 1]) g.in(M(e * 0.1, 0.12, 0), () => g.stud(0.045, INK, 6, 0.4)); }); }
    g.surf(K_PLAIN, 0.4, 0.85); g.in(M(0, 0, 0, 90, 0, 0), () => g.in(M(0, -0.46, 0), () => g.cyl(0.08, 0.08, 0.92, nq(8), IRON, true, true)));
  }));
}
function rideCannonMortar() {
  const base = lm('cannonBase', cannonBase), turret = lm('cannonTurret', cannonTurret), barrel = lm('cannonBarrel', cannonBarrel);
  turret.position.y = 0.12; barrel.position.set(0, 0.62, 0); turret.add(barrel);
  const el = (CANNON_EL * Math.PI) / 180;
  const set = (aim, kick) => { turret.rotation.y = -aim; barrel.position.set(-Math.cos(el) * kick, 0.62 - Math.sin(el) * kick * 0.6, 0); };
  const root = piece([base, turret], (t) => { const k = (t / TICK) % 30; set(Math.PI * 0.15 * Math.sin(t * 0.2), k < 1 ? 0.22 * (1 - k) : 0); }, 2);
  return driven(root, (it, alpha) => { const b = rideB(); const since = b ? b.tick + alpha - (it.fired ?? -99) : 99; set(it.aim || 0, since >= 0 && since < 1 ? 0.24 * (1 - since) : 0); });
}
/** the battle an item belongs to (rideView hands it over with the pose) */
let CUR_B = null;
const rideB = () => CUR_B;
export function rideBattle(b) { CUR_B = b; }

// =====================================================================================================
// The rest of the engine's props: rails, chutes, weirs, halls, stations, mouths, pylons, burrows, towers, masts,
// frames, piers
// =====================================================================================================
/** Bumper-tub rail, 3 x 1: a rubber-padded rail at knee height and a pickup-wire gallows at each end */
function bumperRail(g) {
  for (const x of [-1.35, 0, 1.35]) { timber(g, [x, -0.04, 0], [x, 0.36, 0], 0.07, WOOD_D, x); }
  g.surf(K_PLAIN, 0.85, 0);
  g.in(M(0, 0.26, 0, 0, 0, 90), () => g.in(M(0, -1.45, 0), () => g.cyl(0.075, 0.075, 2.9, nq(8), (x, y, z) => mul([0.07, 0.065, 0.06], 0.8 + 0.5 * noise3(x * 9, y * 3, z * 9)), true, true)));
  for (let i = -1; i <= 1; i++) g.in(M(i * 0.97, 0.26, 0.078), () => { g.surf(K_PLAIN, 0.6); g.flat([[-0.3, -0.03, 0], [0.3, -0.03, 0], [0.3, 0.03, 0], [-0.3, 0.03, 0]], (i & 1) ? YEL : [0.08, 0.07, 0.06]); });
  for (const e of [-1, 1]) {
    rod(g, [e * 1.42, -0.05, -0.05], [e * 1.42, 1.75, -0.05], 0.035, rustCol(e), 6);
    rod(g, [e * 1.42, 1.72, -0.05], [e * 1.42, 1.72, 0.45], 0.025, rustCol(e + 1));
    if (LV < 2) g.in(M(e * 1.42, 1.74, -0.05), () => bulb(g, 0.04, BULB_R));
  }
  // the pickup wire, a little slack, and a spark where a tub's pole last kissed it
  g.surf(K_PLAIN, 0.4, 0.9); g.tube([[-1.42, 1.7, 0.42], [0, 1.62, 0.42], [1.42, 1.7, 0.42]], 0.008, 4, [0.6, 0.45, 0.25], false);
  if (LV < 2) g.in(M(0.4, 1.63, 0.42), () => { g.surf(K_PLAIN, 0.3, 0, 2.2); g.add(new THREE.OctahedronGeometry(0.05, 0), [0.6, 0.85, 1.0]); });
}
/** a bumper tub (a car of the bumper track and the rink): a wash-tub on a rubber skirt, a pole to the wire, front toward +X */
function bumperTub(g, seed, col) {
  g.surf(K_PLAIN, 0.85);
  g.in(M(0, 0.02, 0), () => g.add(new THREE.TorusGeometry(0.42, 0.09, nq(6), nq(18)).rotateX(Math.PI / 2), [0.07, 0.065, 0.06]));
  g.surf(K_PLAIN, 0.5, 0.6);
  g.lathe([[0.36, 0.02], [0.4, 0.06], [0.42, 0.3], [0.44, 0.34], [0.4, 0.35], [0.37, 0.12]], nq(18), (x, y, z) => { const ribs = Math.abs(Math.sin(Math.atan2(z, x) * 12)) > 0.9; return mix(rotten(col, x, y, z, seed, 0.4), mul(col, 0.6), ribs ? 0.5 : 0); });
  g.surf(K_CLOTH, 0.9); g.in(M(-0.08, 0.2, 0), () => g.cbox(0.3, 0.1, 0.5, 0.02, CREAM));
  rod(g, [0.18, 0.18, 0], [0.24, 0.38, 0], 0.018, IRON);
  g.in(M(0.24, 0.39, 0, 0, 0, 65), () => g.add(new THREE.TorusGeometry(0.08, 0.012, 4, nq(10)).rotateX(Math.PI / 2), [0.1, 0.1, 0.1]));
  rod(g, [-0.3, 0.3, 0], [-0.32, 1.55, 0], 0.016, rustCol(seed));
  if (LV < 2) g.in(M(-0.32, 1.58, 0), () => { g.surf(K_PLAIN, 0.3, 0, 2.2); g.add(new THREE.OctahedronGeometry(0.04, 0), [0.6, 0.85, 1.0]); });
  if (LV < 2) { g.surf(K_PLAIN, 0.5); g.in(M(0.39, 0.22, 0, 0, 90, 0), () => g.stud(0.06, YEL, 6, 0.4)); }
  if (seed % 2) g.in(M(-0.08, 0.24, 0, 0, 90, 0), () => sitter(g, 0.95, [PURP, ROT_D, RED][seed % 3], rgb(0xb8b07a), { hat: seed % 3 ? YEL : null, skull: seed === 3 }));
}

/** Gravy-Boat Flume chute, 2 x 2: a timber tower with a giant sauce-boat tipping gravy into the flume (toward +Z) */
function sauceBoat(g, L, seed) {
  // a china sauce-boat along +X (spout at +X), about L long
  const prof = (u) => { const x = (u - 0.5) * L, w = L * 0.28 * Math.sqrt(Math.max(0, 1 - Math.pow((u - 0.45) * 2, 2))) * (u > 0.8 ? 1 - (u - 0.8) * 2.5 : 1); return [x, w]; };
  g.surf(K_PLAIN, 0.3);
  g.sheet(nq(18), nq(8), (u, v) => { const [x, w] = prof(u), a = v * Math.PI, lip = u > 0.85 ? (u - 0.85) * L * 0.8 : 0; return [x, -Math.sin(a) * L * 0.22 * (0.6 + 0.4 * Math.sin(u * Math.PI)) + lip * (1 - Math.sin(a)), Math.cos(a) * w]; }, chinaCol(CHINA, PURP, PINK, seed, 0.05), false, true);
  g.sheet(nq(18), nq(8), (u, v) => { const [x, w] = prof(u), a = v * Math.PI; return [x, -Math.sin(a) * L * 0.2 * (0.6 + 0.4 * Math.sin(u * Math.PI)) + 0.01, Math.cos(a) * w * 0.94]; }, CHINA, false, false);
  g.surf(K_PLAIN, 0.2, 0, 0.04); g.in(M(-L * 0.05, -0.03, 0), () => g.add(new THREE.CircleGeometry(L * 0.24, nq(14)).rotateX(-Math.PI / 2).scale(1.4, 1, 0.9), GRAVY));
  g.surf(K_PLAIN, 0.3); g.in(M(-L * 0.52, -L * 0.07, 0), () => g.add(new THREE.TorusGeometry(L * 0.11, L * 0.025, 5, nq(10), Math.PI * 1.2).rotateZ(Math.PI * 0.4), CHINA));
}
function gravyChute(g) {
  for (const x of [-0.75, 0.75]) for (const z of [-0.75, 0.6]) timber(g, [x, -0.04, z], [x * 0.85, 2.3, z * 0.85], 0.09, WOOD_L, x + z);
  for (const y of [0.7, 1.5, 2.25]) { timber(g, [-0.75, y, -0.7], [0.75, y, -0.7], 0.06, WOOD, y); timber(g, [-0.72, y, 0.55], [0.72, y, 0.55], 0.06, WOOD, y + 1); timber(g, [-0.72, y, -0.7], [-0.72, y, 0.55], 0.06, WOOD, y + 2); timber(g, [0.72, y, -0.7], [0.72, y, 0.55], 0.06, WOOD, y + 3); }
  if (LV < 2) { timber(g, [-0.75, 0.1, -0.7], [0.75, 1.5, -0.7], 0.05, WOOD_D, 7); timber(g, [0.72, 0.1, 0.55], [0.72, 1.5, -0.7], 0.05, WOOD_D, 8); }
  g.surf(K_WOOD, 0.9); g.in(M(0, 2.3, -0.05), () => g.cbox(1.6, 0.08, 1.45, 0.015, woodTint(WOOD_D, 3)));
  // the boat, tipped toward the flume
  g.in(M(0, 2.62, 0.05, 0, -90, 0), () => g.in(M(0, 0, 0, 0, 0, -22), () => sauceBoat(g, 1.4, 5)));
  // the gravy pouring from its spout down into the flume's head
  g.surf(K_PLAIN, 0.15, 0, 0.05);
  g.tube([[0, 2.72, 0.78], [0, 2.4, 1.0], [0, 1.4, 1.08], [0, 0.4, 1.0], [0, 0.04, 0.95]], [0.08, 0.1, 0.09, 0.1, 0.16], nq(8), (x, y, z) => mul(GRAVY, 0.8 + 0.4 * noise3(x * 6, y * 3, z * 6)), true);
  // steps up the back and a sign
  if (LV < 2) for (let i = 0; i < 8; i++) { g.surf(K_WOOD, 0.9); g.in(M(-0.4, 0.2 + i * 0.28, -0.95 + i * 0.03), () => g.cbox(0.5, 0.04, 0.2, 0.008, woodTint(WOOD_L, i))); }
  g.in(M(0, 1.15, 0.6), () => { if (LV < 2) signboard(g, 1.1, 0.35, 121, { col: CREAM, edge: GRAVY, rows: 2 }); });
  g.in(M(-0.78, 2.4, 0.62), () => pennon(g, 0.5, 0.34, YEL, GRAVY));
  g.in(M(0.55, 0, -0.55), () => bileVat(g, 0.25, 0.4, 3)); g.in(M(-0.6, 0, 0.2), () => fungus(g, 5, 0.25, 2)); g.in(M(0, 2.9, 0.6), () => flies(g, 12, 0.5, 4));
}

/** Barrel-Roll Rapids weir, 3 x 1: a timber dam and sluice at the head of the river lane; brew spills over toward +Z */
function rapidsWeir(g) {
  g.surf(K_WOOD, 0.9);
  for (let i = 0; i < 5; i++) g.in(M(0, 0.1 + i * 0.13, -0.15), () => g.cbox(3.0, 0.12, 0.2, 0.02, woodTint(i % 2 ? WOOD : WOOD_D, i)));
  for (const x of [-1.45, -0.5, 0.5, 1.45]) timber(g, [x, -0.1, -0.1], [x, 1.25, -0.1], 0.12, WOOD_L, x);
  timber(g, [-1.5, 1.2, -0.1], [1.5, 1.2, -0.1], 0.1, WOOD, 3);
  // the sluice gate on its screw, raised
  g.surf(K_PLAIN, 0.5, 0.7); g.in(M(0, 0.85, -0.1), () => g.cbox(0.9, 0.5, 0.06, 0.01, rustCol(4)));
  rod(g, [0, 1.1, -0.1], [0, 1.6, -0.1], 0.03, IRON);
  g.in(M(0, 1.62, -0.1, 90, 0, 0), () => cartWheel(g, 0.18, 6, rustCol(2), IRON, 2, { th: 0.04 }));
  // the spill: a sheet of green brew over the lip, foaming at the foot
  g.surf(K_PLAIN, 0.12, 0, 0.04);
  g.sheet(nq(16), nq(6), (u, v) => { const x = (u - 0.5) * 2.8; return [x, 0.72 * Math.cos(v * Math.PI / 2) + 0.03, 0.06 + 0.3 * Math.sin(v * Math.PI / 2) + 0.03 * Math.sin(x * 9)]; }, (x, y) => mix(mix(WATER, ROT, 0.5), rgb(0xc8c890), smooth(0.25, 0.05, y) * 0.7));
  if (LV < 2) { const rnd = rng(9); g.surf(K_PLAIN, 0.8, 0, 0.05); for (let i = 0; i < (LV ? 6 : 14); i++) g.in(M((rnd() - 0.5) * 2.7, 0.06, 0.45 + rnd() * 0.3), () => g.add(new THREE.IcosahedronGeometry(0.06 + rnd() * 0.06, 0), rgb(0xd8d8a0))); }
  for (const x of [-1.45, 1.45]) g.in(M(x, 1.25, -0.1), () => bulb(g, 0.045, BULB_G));
  g.in(M(0.95, 0.95, 0.0), () => { if (LV < 2) signboard(g, 0.8, 0.28, 131, { col: YEL, edge: ROT_D }); });
}

/** Hall of Distorted Mirrors, w x h (walk-through, it blinds): a striped canvas roof on posts over a maze of warped mirrors */
function mirrorHall(g, w, h) {
  const hx = w / 2 - 0.15, hz = h / 2 - 0.15, eave = 2.0, ridge = 2.9, rnd = rng(w * 31 + h);
  const nx = Math.max(2, Math.round(w / 1.5)), nz = Math.max(2, Math.round(h / 1.5));
  const posts = [];
  for (let i = 0; i <= nx; i++) for (const z of [-hz, hz]) posts.push([-hx + (i / nx) * 2 * hx, z]);
  for (let j = 1; j < nz; j++) for (const x of [-hx, hx]) posts.push([x, -hz + (j / nz) * 2 * hz]);
  for (const [x, z] of posts) g.in(M(x, 0, z), () => barber(g, 0.06, eave, PURP, CREAM, 3, Math.round(x * 7 + z)));
  // the roof: a striped gable along X with a scalloped valance and bulbs at the eaves
  for (const s of [-1, 1]) panel(g, [-hx - 0.1, eave, s * (hz + 0.15)], [hx + 0.1, eave, s * (hz + 0.15)], [hx + 0.1, ridge, 0], [-hx - 0.1, ridge, 0], Math.max(4, Math.round(w * 1.6)), [RED, CREAM], 140 + s, { nv: 1, sag: 0.05 });
  for (const s of [-1, 1]) { g.in(M(s * (hx + 0.1), 0, 0, 0, 90 * s, 0), () => { g.surf(K_CLOTH, 0.9); g.poly([[-(hz + 0.15), eave, 0], [hz + 0.15, eave, 0], [0, ridge, 0]], 0, 0, 1, (x, y, z) => rotten(YEL, x, y, z, 3, 0.5)); }); }
  for (const s of [-1, 1]) valanceLine(g, [-hx - 0.1, eave, s * (hz + 0.16)], [hx + 0.1, eave, s * (hz + 0.16)], Math.max(4, Math.round(w * 2)), 0.16, [CREAM, RED], 150 + s);
  for (const s of [-1, 1]) bulbsAlong(g, [-hx, eave - 0.05, s * (hz + 0.2)], [hx, eave - 0.05, s * (hz + 0.2)], Math.round(w * 2), 0.03, [BULB, BULB_P]);
  // the mirrors: tall warped glasses in gilt frames, set at angles in a broken lattice (the alleys between stay clear)
  const mx = Math.max(1, Math.floor(w / 1.7)), mz = Math.max(1, Math.floor(h / 1.6));
  for (let i = 0; i < mx; i++) for (let j = 0; j < mz; j++) {
    if (LV > 1 && (i + j) % 2) continue;
    const x = -hx + ((i + 0.5) / mx) * 2 * hx + (rnd() - 0.5) * 0.3, z = -hz + ((j + 0.5) / mz) * 2 * hz + (rnd() - 0.5) * 0.3, a = (rnd() < 0.5 ? 1 : -1) * (25 + rnd() * 30), k = rnd();
    g.in(M(x, 0, z, 0, a, 0), () => {
      g.surf(K_PLAIN, 0.35, 0.9);
      g.in(M(0, 0.85, 0), () => g.cbox(0.8, 1.7, 0.06, 0.02, GOLD));
      g.in(M(0, 1.78, 0), () => g.lathe([[0.1, 0], [0.14, 0.06], [0.04, 0.16], [0, 0.22]], 6, GOLD));
      // the glass bulges or pinches (the distortion); one side, then the other
      for (const s of [-1, 1]) { g.surf(K_PLAIN, 0.06, 1.0, 0.06); g.sheet(nq(6), nq(10), (u, v) => { const bu = Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * (k > 0.5 ? 0.06 : -0.03) * s; return [(u - 0.5) * 0.66, 0.12 + v * 1.46, s * (0.035 + Math.max(0, bu))]; }, (x2, y2) => mix(rgb(0xb8c8d0), rgb(0x8aa0a8), 0.5 + 0.5 * Math.sin(y2 * 7 + x2 * 3 + k * 9)), false, s < 0); }
    });
  }
  // the front: a sign arching over the middle of the long side
  g.in(M(0, eave + 0.45, hz + 0.3), () => { signboard(g, Math.min(w * 0.6, 3.2), 0.5, 161, { col: rgb(0x9ab0c0), edge: GOLD, rows: 2, ink: [PURP, INK] }); bulbsAlong(g, [-Math.min(w * 0.3, 1.6), 0.3, 0.03], [Math.min(w * 0.3, 1.6), 0.3, 0.03], 9, 0.03); });
  for (const s of [-1, 1]) g.in(M(s * (hx + 0.1), ridge, 0), () => pennon(g, 0.6, 0.45, s > 0 ? PURP : RED, YEL));
  g.in(M(0, eave + 0.75, hz + 0.32), () => daemonHead(g, 0.55, 8, { oneHorn: true }));
  for (const [x, z] of [[-hx, hz], [hx, -hz]]) g.in(M(x, 0, z), () => fungus(g, 5, 0.3, Math.round(x)));
}

/** Whip-Worm Rollercoaster station, 2 x 1 (on the rim): a platform under a striped canopy, the brake lever, a ticket box */
function coasterStation(g) {
  g.surf(K_WOOD, 0.9); g.in(M(0, 0.06, 0), () => g.cbox(1.9, 0.12, 0.9, 0.02, woodTint(WOOD_L, 2)));
  for (const x of [-0.85, 0.85]) for (const z of [-0.38, 0.38]) timber(g, [x, 0.1, z], [x, 1.45, z], 0.07, WOOD_D, x + z);
  for (const s of [-1, 1]) panel(g, [-1.0, 1.4, s * 0.55], [1.0, 1.4, s * 0.55], [1.0, 1.75, 0], [-1.0, 1.75, 0], 8, [RED, CREAM], 170 + s, { nv: 1 });
  for (const s of [-1, 1]) valanceLine(g, [-1.0, 1.4, s * 0.56], [1.0, 1.4, s * 0.56], 8, 0.12, [CREAM, RED], 175 + s);
  bulbsAlong(g, [-0.95, 1.36, 0.6], [0.95, 1.36, 0.6], 8, 0.03, [BULB, BULB_P]);
  g.in(M(0, 1.98, 0.02), () => signboard(g, 1.3, 0.38, 181, { col: rgb(0xc88aa0), edge: PURP, ink: [INK, RED] }));
  timber(g, [-0.55, 1.75, 0], [-0.55, 1.95, 0], 0.04, WOOD_D, 1); timber(g, [0.55, 1.75, 0], [0.55, 1.95, 0], 0.04, WOOD_D, 2);
  g.in(M(0.72, 2.0, 0.05), () => daemonHead(g, 0.36, 9));
  // the brake lever and a ticket box with its keeper
  rod(g, [0.55, 0.12, 0.25], [0.7, 0.75, 0.3], 0.025, IRON);
  g.in(M(0.7, 0.77, 0.3), () => { g.surf(K_PLAIN, 0.4); g.add(new THREE.SphereGeometry(0.05, 6, 4), RED); });
  g.in(M(-0.55, 0.12, -0.15), () => { g.surf(K_WOOD, 0.85); g.in(M(0, 0.3, 0), () => g.cbox(0.45, 0.6, 0.4, 0.02, (x, y, z) => rotten(Math.floor((x + 1) * 12) % 2 ? RED : CREAM, x, y, z, 4, 0.5))); g.in(M(0, 0.66, 0.05), () => sitter(g, 1, PURP, rgb(0xb8b07a), { hat: INK })); });
}

/** Tunnel of Lumps, 3 x 2 (walk-through): an arch of boils over the way in, a drooping face above, flesh flaps hanging in the dark */
function lumpCol(seed) { return (x, y, z) => { const n = noise3(x * 4 + seed, y * 4, z * 4); return mix(mix(FLESH, rgb(0xb8a050), smooth(0.5, 0.8, n)), FLESH_D, smooth(0.45, 0.2, n) * 0.6); }; }
function tunnelArch(g) {
  const rnd = rng(55);
  // the arch: a ring of lumps from foot to foot
  const N = LV ? 14 : 28;
  g.surf(K_PLAIN, 0.55, 0, 0.02);
  for (let i = 0; i <= N; i++) {
    const t = i / N, a = Math.PI * t, x = Math.cos(a) * 1.25, y = Math.sin(a) * 1.75;
    for (let d = 0; d < (LV ? 1 : 2); d++) g.in(M(x * (1 + rnd() * 0.08), y + rnd() * 0.1, -0.2 + d * 0.35 + (rnd() - 0.5) * 0.1), () => g.add(new THREE.IcosahedronGeometry(0.28 + rnd() * 0.16, LV ? 1 : 2), lumpCol(i * 3 + d)));
  }
  // pustules on the lumps, glowing a little
  if (LV < 2) { g.surf(K_PLAIN, 0.2, 0, 0.6); for (let i = 0; i < (LV ? 8 : 20); i++) { const a = Math.PI * rnd(), r = 1.25 + 0.3; g.in(M(Math.cos(a) * r, Math.sin(a) * 1.75 + 0.2 * rnd(), 0.15 + rnd() * 0.3), () => g.add(new THREE.SphereGeometry(0.05 + rnd() * 0.04, 6, 4), [0.8, 0.85, 0.3])); } }
  // the face above the arch: brow, two drooping eyes, a sign for a nose
  g.surf(K_PLAIN, 0.6, 0, 0.02);
  g.in(M(0, 2.15, 0.05), () => g.add(new THREE.SphereGeometry(0.85, nq(14), nq(10)).scale(1.25, 0.65, 0.6), lumpCol(91)));
  for (const e of [-1, 1]) g.in(M(e * 0.45, 2.2, 0.48), () => { g.surf(K_PLAIN, 0.3, 0, 0.5); g.add(new THREE.SphereGeometry(0.16, nq(10), nq(8)), [0.85, 0.82, 0.4]); g.surf(K_PLAIN, 0.6); g.in(M(0, 0.02, 0.14), () => g.add(new THREE.SphereGeometry(0.07, 6, 5), INK)); g.in(M(0, 0.1, 0.02), () => g.add(new THREE.SphereGeometry(0.19, nq(10), nq(6), 0, TAU, 0, Math.PI * 0.45), lumpCol(e + 7))); });
  g.in(M(0, 1.92, 0.6, -8, 0, 0), () => signboard(g, 1.3, 0.32, 191, { col: rgb(0xc8a070), edge: FLESH_D, ink: [INK, PURP] }));
  for (const e of [-1, 1]) horn(g, [[e * 0.75, 2.45, 0.1], [e * 1.05, 2.8, 0.0], [e * 1.0, 3.15, 0.15]], 0.14, mix(BONE_OLD, STAIN, 0.3), mul(BONE, 0.5));
  g.in(M(0, 2.6, 0.3), () => flies(g, 18, 1.2, 8));
  // the darkness inside and the track running into it
  g.surf(K_PLAIN, 1); g.in(M(0, 0, -0.55), () => g.poly(Array.from({ length: 13 }, (_, i) => { const a = Math.PI * (i / 12); return [Math.cos(a) * 1.1, Math.sin(a) * 1.6, 0]; }), 0, 0, 1, VOID));
  for (const x of [-0.25, 0.25]) rod(g, [x, 0.03, -0.55], [x, 0.03, 1.0], 0.02, rustCol(x));
  if (LV < 2) for (let i = 0; i < 6; i++) { g.surf(K_WOOD, 0.9); g.in(M(0, 0.015, -0.45 + i * 0.28), () => g.cbox(0.7, 0.03, 0.1, 0.005, woodTint(WOOD_D, i))); }
}
function tunnelFlaps(g) {
  // strips of hanging skin across the way in (their own mesh: they sway as the cars push through)
  for (let i = 0; i < (LV ? 5 : 9); i++) { const x = -0.95 + (i / (LV ? 4 : 8)) * 1.9, L = 1.25 + 0.2 * Math.sin(i * 2.3); g.surf(K_PLAIN, 0.6); g.sheet(2, nq(4), (u, v) => [x + (u - 0.5) * 0.2, -v * L, 0.02 * Math.sin(v * 3 + i)], (xx, y) => mix(FLESH_D, FLESH, 0.5 + 0.5 * Math.sin(i + y * 4))); }
}
function rideTunnelMouth() {
  const arch = lm('tunnelArch', tunnelArch), flaps = lm('tunnelFlaps', tunnelFlaps);
  flaps.position.set(0, 1.5, -0.35);
  const set = (ph, t) => { flaps.rotation.x = ph < 0.25 ? Math.sin((ph / 0.25) * Math.PI) * -0.5 : Math.sin(t * 1.3) * 0.04; arch.scale.setScalar(1 + 0.012 * Math.sin(t * 2.2)); };
  const root = piece([arch, flaps], (t) => set(((t / TICK) % 20) / 20, t), 2);
  return driven(root, (it, alpha, t) => set(it.phase || 0, t));
}

/** a cable-car pylon, 2 x 2, about 4.4 high: a lattice under a bull-wheel and a striped cap; fly = the rot-fly line's, gone to mould */
const PYLON_TOP = 4.45;
function pylon(g, fly) {
  const col = fly ? rustCol(3, rgb(0x4a5a3a), 1.2) : rustCol(2);
  g.surf(K_STONE, 0.9); g.in(M(0, 0.1, 0), () => g.cbox(1.5, 0.2, 1.5, 0.04, (x, y, z) => mul(rgb(0x6a6458), 0.75 + 0.35 * noise3(x * 5, y * 5, z * 5))));
  g.in(M(0, 0.2, 0), () => lattice(g, 1.2, 3.85, 0.65, col, 1, 0.04));
  g.surf(K_WOOD, 0.9); g.in(M(0, 4.08, 0), () => g.cbox(1.25, 0.1, 1.25, 0.02, woodTint(WOOD_D, 2)));
  // the bull-wheel the cable turns on, and its cap
  g.in(M(0, 4.25, 0), () => g.in(M(0, 0, 0, 90, 0, 0), () => cartWheel(g, 0.5, 8, col, IRON_L, 3, { th: 0.06 })));
  rod(g, [0, 4.12, 0], [0, 4.6, 0], 0.05, IRON);
  if (fly) {
    // moss and fungus up the legs, a clutch of fly eggs in the lattice
    g.surf(K_LEAF, 0.9);
    const rnd = rng(17);
    for (let i = 0; i < (LV ? 6 : 16); i++) { const s = rnd() < 0.5 ? -1 : 1, y = 0.3 + rnd() * 3.2; g.in(M(s * 0.55 * (1 - y * 0.04), y, (rnd() - 0.5) * 1.1), () => g.add(new THREE.IcosahedronGeometry(0.1 + rnd() * 0.08, 0), mix(MOSS, ROT, rnd()))); }
    if (LV < 2) g.in(M(0, 2.2, 0), () => { for (let i = 0; i < 9; i++) g.in(M(Math.cos(i * 2.4) * 0.18, Math.sin(i * 1.7) * 0.2, Math.sin(i * 2.4) * 0.18), () => egg(g, 0.08, 0.2, rgb(0xd8d8b0), i, 0.2)); });
    drum(g, 8, (v) => [0.85 * (1 - v), 4.7 + v * 0.55], [ROT_D, rgb(0x8a8a5a)], 201, { nv: 2 });
  } else {
    drum(g, 8, (v) => [0.85 * (1 - v), 4.7 + v * 0.6], [RED, CREAM], 211, { nv: 2 });
    valance(g, 8, 0.86, 4.71, 0.12, [CREAM, RED], 212);
    g.in(M(0, 4.7, 0), () => bulbRing(g, 0.88, -0.05, 12, 0.03));
    g.in(M(0, 3.75, 0.62), () => daemonHead(g, 0.4, 10));
  }
  g.in(M(0, 5.3, 0), () => pennon(g, 0.5, 0.4, fly ? ROT : RED, fly ? ROT_D : YEL));
  // a ladder up one face
  if (LV < 2) { for (const x of [-0.18, 0.18]) timber(g, [x, 0.2, 0.62], [x, 4.05, 0.53], 0.035, WOOD_D, x); for (let i = 1; i < 14; i++) timber(g, [-0.18, 0.2 + i * 0.28, 0.62 - i * 0.0065], [0.18, 0.2 + i * 0.28, 0.62 - i * 0.0065], 0.025, WOOD_L, i); }
}

/** Centipede Express burrow, 2 x 2 (walk-over): a ring of churned earth and chitin round a black hole */
function burrow(g) {
  const rnd = rng(23);
  g.surf(K_PLAIN, 0.95);
  g.sheet(nq(28), nq(5), (u, v) => { const a = u * TAU, r = lerp(0.55, 1.05, v), y = Math.sin(v * Math.PI) * 0.26 * (0.8 + 0.4 * noise3(Math.cos(a) * 2, 1, Math.sin(a) * 2)); return [Math.cos(a) * r, y - 0.02, Math.sin(a) * r]; }, (x, y, z) => mul(MUD, 0.7 + 0.5 * noise3(x * 6, y * 6, z * 6)), true);
  g.surf(K_PLAIN, 1); g.in(M(0, 0.0, 0), () => g.sheet(nq(20), 2, (u, v) => { const a = u * TAU, r = 0.6 * v; return [Math.cos(a) * r, 0.03 + 0.03 * v, Math.sin(a) * r]; }, (x, y, z) => mix(VOID, mul(MUD, 0.4), smooth(0.4, 0.6, Math.hypot(x, z))), false, true));
  // shed chitin plates and bones in the spoil
  if (LV < 2) {
    g.surf(K_PLAIN, 0.35, 0.2);
    for (let i = 0; i < (LV ? 4 : 9); i++) { const a = rnd() * TAU, r = 0.7 + rnd() * 0.3; g.in(M(Math.cos(a) * r, 0.18, Math.sin(a) * r, -30 + rnd() * 60, rnd() * 360, 0), () => g.add(new THREE.SphereGeometry(0.16, 6, 4, 0, TAU, 0, Math.PI * 0.35).scale(1.2, 0.5, 0.8), mix(rgb(0x5a3a1a), rgb(0x9a6a2a), rnd()))); }
    for (let i = 0; i < (LV ? 2 : 5); i++) { const a = rnd() * TAU, r = 0.85, b = rnd() * TAU; g.in(M(Math.cos(a) * r, 0.17, Math.sin(a) * r), () => bone(g, [Math.cos(b) * -0.12, 0, Math.sin(b) * -0.12], [Math.cos(b) * 0.12, 0.02, Math.sin(b) * 0.12], 0.02, i)); }
  }
  g.in(M(-0.6, 0.12, -0.55), () => fungus(g, 6, 0.3, 1)); g.in(M(0.2, 0.6, 0), () => flies(g, 10, 0.5, 2));
  // the crooked stop sign
  timber(g, [0.8, 0, 0.75], [0.85, 1.25, 0.8], 0.05, WOOD_D, 3);
  g.in(M(0.85, 1.15, 0.84, 0, 30, -6), () => signboard(g, 0.55, 0.24, 221, { col: rgb(0x8a6a3a), edge: ROT_D }));
}
/** a centipede segment along +X: chitin shell, belly, a pair of legs each side; head = mandibles and feelers */
function centiSeg(g, head) {
  const L = 0.62, R = 0.3;
  g.surf(K_PLAIN, 0.35, 0.25);
  g.in(M(0, R * 0.85, 0), () => g.add(new THREE.SphereGeometry(R, nq(14), nq(9)).scale(head ? 1.35 : 1.25, 0.8, 1.15), (x, y, z) => mix(rgb(0x6a3a18), rgb(0xb07a2a), smooth(-0.1, 0.3, y) * 0.7 + 0.2 * noise3(x * 8, y * 8, z * 8))));
  g.surf(K_PLAIN, 0.5); g.in(M(0, R * 0.5, 0), () => g.add(new THREE.SphereGeometry(R * 0.85, nq(10), nq(6)).scale(1.2, 0.5, 1), rgb(0xc8a870)));
  for (const e of [-1, 1]) for (const dx of head ? [0.1] : [-0.14, 0.14]) { g.surf(K_PLAIN, 0.4, 0.2); g.tube([[dx, R * 0.6, e * R * 0.8], [dx + 0.05, R * 0.9, e * R * 1.7], [dx + 0.12, 0.02, e * R * 2.1]], [0.04, 0.03, 0.012], 5, rgb(0x5a3010), true); }
  if (head) {
    for (const e of [-1, 1]) { g.tube([[L * 0.45, R * 0.6, e * 0.1], [L * 0.75, R * 0.55, e * 0.2], [L * 0.85, R * 0.5, e * 0.05]], [0.05, 0.035, 0.01], 5, rgb(0x2a1a10), true); g.tube([[L * 0.35, R * 1.3, e * 0.1], [L * 0.7, R * 2.3, e * 0.3], [L * 1.0, R * 2.6, e * 0.55]], [0.02, 0.015, 0.005], 4, rgb(0x3a2a10), true); }
    g.surf(K_PLAIN, 0.2, 0, 0.8); for (const e of [-1, 1]) g.in(M(L * 0.38, R * 1.1, e * 0.15), () => g.add(new THREE.SphereGeometry(0.05, 6, 4), [0.9, 0.7, 0.2]));
    // a howdah of planks for the riders on the back of the head
    g.surf(K_WOOD, 0.9); g.in(M(-0.05, R * 1.55, 0), () => g.cbox(0.4, 0.05, 0.4, 0.01, woodTint(WOOD_L, 3)));
  }
}

/** Drop-Tower of Despair, 2 x 2, about 6.4 high: a lattice tower; its seat ring rides up and down it (ridePose) */
const DT = { top: 6.2, car0: 0.3, car1: 5.3 };
function dropTowerFrame(g) {
  g.surf(K_STONE, 0.9); g.in(M(0, 0.08, 0), () => g.cbox(1.7, 0.16, 1.7, 0.04, (x, y, z) => mul(rgb(0x5a5a50), 0.75 + 0.35 * noise3(x * 5, y * 5, z * 5))));
  g.in(M(0, 0.16, 0), () => lattice(g, 0.75, DT.top - 0.16, 0.55, rustCol(5), 2, 0.035));
  // the rails the ring runs on, striped red and white
  for (const [x, z] of [[0.33, 0], [-0.33, 0], [0, 0.33], [0, -0.33]]) { g.surf(K_PLAIN, 0.4, 0.6); g.in(M(x, 0.16, z), () => barber(g, 0.03, DT.top - 0.3, RED, CREAM, 10, x * 9 + z)); }
  // bulbs up the corners, the crown and its sign
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) bulbsAlong(g, [x * 0.4, 0.4, z * 0.4], [x * 0.33, DT.top - 0.1, z * 0.33], 12, 0.028, [BULB, BULB_R]);
  g.in(M(0, DT.top, 0), () => {
    g.surf(K_PLAIN, 0.5, 0.7); g.cyl(0.6, 0.55, 0.18, nq(12), rustCol(8), true, true);
    drum(g, 10, (v) => [0.62 * (1 - v), 0.18 + v * 0.75], [RED, CREAM], 231, { nv: 2 });
    for (let q = 0; q < 4; q++) g.in(M(0, 0.05, 0, 0, q * 90, 0), () => g.in(M(0, 0, 0.62), () => signboard(g, 0.9, 0.26, 241 + q, { col: YEL, edge: RED, ink: [INK, RED] })));
    g.in(M(0, 0.85, 0), () => { daemonHead(g, 0.75, 11); g.in(M(0, 1.12, 0), () => pennon(g, 0.4, 0.4, RED, null)); });
  });
  // the winch house at the foot
  g.in(M(0.55, 0.16, 0.6), () => { g.surf(K_WOOD, 0.85); g.in(M(0, 0.28, 0), () => g.cbox(0.5, 0.56, 0.4, 0.02, (x, y, z) => rotten(Math.floor((x + 2) * 10) % 2 ? PURP : CREAM, x, y, z, 2, 0.5))); g.in(M(0, 0.6, 0), () => g.cbox(0.6, 0.06, 0.5, 0.01, woodTint(WOOD_D, 1))); });
}
function dropTowerCar(g) {
  g.surf(K_PLAIN, 0.5, 0.6);
  g.lathe([[0.42, -0.06], [0.75, -0.06], [0.8, 0.0], [0.75, 0.04], [0.42, 0.04]], nq(18), rustCol(4));
  const n = LV ? 6 : 10;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    g.in(M(Math.cos(a) * 0.62, 0.04, Math.sin(a) * 0.62, 0, -a / DEG - 90, 0), () => {
      g.surf(K_PLAIN, 0.6); g.in(M(0, 0.12, -0.08), () => g.cbox(0.2, 0.2, 0.06, 0.01, i % 2 ? RED : YEL)); g.in(M(0, 0.03, 0), () => g.cbox(0.2, 0.04, 0.16, 0.01, i % 2 ? RED : YEL));
      rod(g, [-0.07, 0.24, -0.06], [-0.05, 0.16, 0.12], 0.012, IRON); rod(g, [0.07, 0.24, -0.06], [0.05, 0.16, 0.12], 0.012, IRON);
      if (i % 3 === 0) g.in(M(0, 0.03, -0.02), () => sitter(g, 0.65, [ROT_D, PURP][i % 2], rgb(0xb8b07a), { skull: i === 3 }));
    });
  }
  bulbRing(g, 0.8, 0, 16, 0.025, [BULB_R, BULB]);
}
function dropH(k) { return k < 8 ? 0 : k < 16 ? (k - 8) / 8 : k < 22 ? 1 : 1 - Math.pow((k - 22) / 8, 1.6); }
function rideDropTower() {
  const frame = lm('dropFrame', dropTowerFrame), car = lm('dropCar', dropTowerCar);
  const set = (h, t) => { car.position.y = DT.car0 + h * (DT.car1 - DT.car0); car.rotation.y = t * 0.2; };
  const root = piece([frame, car], (t) => set(dropH((t / TICK) % 30), t), 3.2);
  return driven(root, (it, alpha, t) => set(dropH(((it.phase || 0) * 30 + alpha) % 30), t));
}

/** Trapeze-Wheel rig, 1 x 1: a tall barber mast with a crow's nest, rope ladder and guys (the wheel's cables run to its head) */
const RIG_TOP = 8.2;
function trapezeRig(g) {
  g.surf(K_PLAIN, 0.5, 0.7); g.cyl(0.28, 0.22, 0.12, nq(10), rustCol(3));
  barber(g, 0.1, RIG_TOP, RED, CREAM, 12, 4);
  g.in(M(0, 6.2, 0), () => { g.surf(K_WOOD, 0.88); g.cyl(0.5, 0.5, 0.06, nq(14), woodTint(WOOD_L, 2), true, true); if (LV < 2) for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; rod(g, [Math.cos(a) * 0.48, 0.06, Math.sin(a) * 0.48], [Math.cos(a) * 0.48, 0.42, Math.sin(a) * 0.48], 0.012, BRASS); } g.lathe([[0.49, 0.4], [0.5, 0.42], [0.49, 0.44]], nq(14), BRASS); bulbRing(g, 0.52, 0.42, 10, 0.03); });
  // rope ladder up one side
  if (LV < 2) { for (const x of [-0.12, 0.12]) rope(g, [[x, 0, 0.35], [x, 3.0, 0.22], [x, 6.15, 0.12]], 0.01); for (let i = 1; i < 20; i++) { const y = i * 0.31, z = 0.35 - (y / 6.15) * 0.23; rope(g, [[-0.12, y, z], [0.12, y, z]], 0.008); } }
  // guys to the ground and a pennant
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.5; rope(g, [[0, RIG_TOP - 0.2, 0], [Math.cos(a) * 0.8, RIG_TOP * 0.45, Math.sin(a) * 0.8], [Math.cos(a) * 1.4, 0.02, Math.sin(a) * 1.4]], 0.01, rgb(0xb89c68), 4); g.surf(K_WOOD, 0.9); g.in(M(Math.cos(a) * 1.4, 0.04, Math.sin(a) * 1.4), () => g.cbox(0.05, 0.12, 0.05, 0.005, WOOD_D)); }
  g.in(M(0, RIG_TOP + 0.05, 0), () => pennon(g, 0.6, 0.55, PURP, YEL, { knob: GOLD }));
  g.in(M(0.25, 6.26, 0.1), () => imp(g, 0.42, 1, { hat: RED, wave: true }));
}

/** Pendulum frame, 1 x 1 (over the water): an A-frame of rusted iron 10.6 high; the beam, rod and bob are the ride's rig */
const PEND_TOP = 10.6;
function pendulumFrame(g) {
  for (const e of [-1, 1]) rod(g, [0, -1.2, e * 1.5], [0, PEND_TOP, e * 0.05], 0.09, rustCol(e), 8, 0.5);
  for (let i = 1; i < 7; i++) { const y = -1.2 + i * 1.6, w = 1.5 * (1 - (y + 1.2) / (PEND_TOP + 1.2)); rod(g, [0, y, -w], [0, y, w], 0.04, rustCol(i)); if (LV < 2 && i < 6) { const y2 = y + 1.6, w2 = 1.5 * (1 - (y2 + 1.2) / (PEND_TOP + 1.2)); rod(g, [0, y, -w], [0, y2, w2], 0.03, rustCol(i + 9)); } }
  g.in(M(0, PEND_TOP + 0.05, 0), () => { g.surf(K_PLAIN, 0.5, 0.8); g.cbox(0.3, 0.2, 0.3, 0.02, rustCol(4)); g.in(M(0, 0.1, 0), () => daemonHead(g, 0.5, 12, { cyclops: true })); });
  bulbsAlong(g, [0, 0.4, 1.38], [0, PEND_TOP - 0.3, 0.1], 10, 0.035, BULB_G);
  g.surf(K_WOOD, 0.9); for (const e of [-1, 1]) g.in(M(0, -0.3, e * 1.45), () => g.cyl(0.16, 0.16, 0.5, nq(8), woodTint(WOOD_D, e), true, true));
}

/** a boardwalk: planks on piles, laid over the water at level 1 (top at 0.8); len x wid, the planks across the short side */
function boardwalk(g, w, h, seed, deck) {
  const top = LEVEL_H, rnd = rng(seed), alongX = w >= h, L = alongX ? w : h, D = alongX ? h : w;
  g.in(alongX ? M() : M(0, 0, 0, 0, 90, 0), () => {
    // planks, each its own shade: a top and a front edge each, the gaps between showing the dark stringers
    const n = Math.round(L * (LV ? 2 : 4));
    g.surf(K_WOOD, 0.9);
    for (let i = 0; i < n; i++) {
      const x0 = -L / 2 + i * (L / n) + 0.012, x1 = x0 + L / n - 0.024, dz = rnd() * 0.06, y = top - 0.005 + (rnd() - 0.5) * 0.012, c = woodTint(mul(WOOD_L, 0.6 + rnd() * 0.5), i + seed);
      g.flat([[x0, y, D / 2 - 0.02], [x1, y, D / 2 - 0.02], [x1, y, -D / 2 + 0.02 + dz], [x0, y, -D / 2 + 0.02 + dz]], [c(x0, 0, 0), c(x1, 0, 1), c(x1, 0, 2), c(x0, 0, 3)]);
      if (LV < 2) g.flat([[x0, y - 0.06, D / 2 - 0.02], [x1, y - 0.06, D / 2 - 0.02], [x1, y, D / 2 - 0.02], [x0, y, D / 2 - 0.02]], mul(c(x0, 0, 0), 0.7));
    }
    g.surf(K_PLAIN, 1); g.in(M(0, top - 0.07, 0), () => g.flat([[-L / 2, 0, D / 2], [L / 2, 0, D / 2], [L / 2, 0, -D / 2], [-L / 2, 0, -D / 2]], [0.05, 0.04, 0.03]));
    // stringers and piles down into the water
    for (const z of [-D / 2 + 0.08, D / 2 - 0.08]) g.in(M(0, top - 0.14, z), () => g.beam(L, 0.12, 0.1, 0.015, woodTint(WOOD_D, z + seed), Math.max(1, Math.round(L / 2))));
    const np = Math.max(2, Math.round(L / 2) + 1);
    for (let i = 0; i < np; i++) for (const z of deck ? [-D / 2 + 0.1, 0, D / 2 - 0.1] : [-D / 2 + 0.1, D / 2 - 0.1]) {
      const x = -L / 2 + 0.1 + (i / (np - 1)) * (L - 0.2);
      if (LV > 1 && i % 2) continue;
      g.in(M(x, -1.3, z), () => log(g, 0.08, 0.07, top + 1.2, i * 7 + seed, { seg: LV ? 4 : 6, vseg: LV ? 1 : 3, bark: rgb(0x3a3022), amp: 0.08, capT: false }));
      if (LV < 1 && i % 2 === 0) g.in(M(x, -0.02, z), () => { g.surf(K_PLAIN, 0.4, 0); g.add(new THREE.TorusGeometry(0.09, 0.025, 3, 6).rotateX(Math.PI / 2), mix(MOSS, PHLEGM, 0.4)); });
    }
    // lamp posts with green-glass lanterns down one side, every few tiles; a cleat or two
    for (let x = -L / 2 + 1.5; x < L / 2 - 0.5; x += deck ? 3 : 5) {
      timber(g, [x, top, D / 2 - 0.08], [x, top + 1.2, D / 2 - 0.08], 0.05, WOOD_D, x);
      g.in(M(x, top + 1.2, D / 2 - 0.08), () => { rod(g, [0, 0, 0], [0, 0, 0.18], 0.012, IRON); g.in(M(0, -0.02, 0.18), () => { if (LV < 2) lamp(g, 0.6, BULB_G, { glow: 1.6 }); }); });
    }
    if (deck && LV < 1) for (let i = 0; i < Math.round(L * D / 8); i++) { const x = (rnd() - 0.5) * (L - 0.8), z = (rnd() - 0.5) * (D - 0.8); g.in(M(x, top, z), () => (rnd() < 0.5 ? barrel(g, 0.14, 0.34, rgb(0x5a3a22), i) : crate(g, 0.26, i, WOOD_L))); }
  });
}

// =====================================================================================================
// The troupe's ride buildings (src/data/carnivalTroupe.js): they run on the clock
// =====================================================================================================
/** a carved carousel beast along +X (head at +X), its back at y ~0.34, about 0.62 long: kind horse | pig | serpent */
function carouselBeast(g, kind, col, trim, seed, o = {}) {
  const rnd = rng(seed * 13 + 5);
  if (kind === 'serpent') {
    const pts = [], radii = [];
    for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push([(t - 0.5) * 0.7, 0.2 + Math.sin(t * TAU * 1.2) * 0.07 + t * 0.12, Math.sin(t * 5) * 0.04]); radii.push(0.07 * (0.5 + Math.sin(Math.min(1, t * 1.1 + 0.1) * Math.PI) * 0.6)); }
    g.surf(K_PLAIN, 0.35, 0.1); limb(g, pts, radii, { nu: nq(8), nv: nq(24), capA: true, capB: true, col: (x, y, z) => mix(col, trim, 0.5 + 0.5 * Math.sin(x * 40)) });
    const h = pts[8]; g.in(M(h[0] + 0.05, h[1] + 0.02, h[2]), () => { g.add(new THREE.SphereGeometry(0.075, nq(8), nq(6)).scale(1.5, 0.8, 0.9), col); if (LV < 2) for (const e of [-1, 1]) g.in(M(0.04, 0.04, e * 0.05), () => { g.surf(K_PLAIN, 0.3, 0, 0.6); g.add(new THREE.SphereGeometry(0.015, 5, 4), [1, 0.8, 0.2]); }); });
    g.surf(K_CLOTH, 0.9); g.in(M(-0.05, 0.31, 0), () => g.cbox(0.16, 0.04, 0.16, 0.01, trim));
    return;
  }
  const pig = kind === 'pig', bodyC = (x, y, z) => rotten(col, x, y, z, seed, o.rot ?? 0.35);
  g.surf(K_PLAIN, 0.4, 0.05);
  g.in(M(0, 0.28, 0), () => g.add(new THREE.CapsuleGeometry(pig ? 0.12 : 0.1, pig ? 0.24 : 0.3, 3, nq(9)).rotateZ(Math.PI / 2), bodyC));
  // legs: prancing (front pair raised), or trotting
  const legs = [[0.17, 1, 0.06, 0.65], [0.17, -1, 0.06, 0.5], [-0.17, 1, 0.06, -0.2], [-0.17, -1, 0.06, 0.15]];
  for (const [x, e, z, lift] of legs) {
    const a = [x, 0.24, e * z], k = [x + 0.06 + lift * 0.08, 0.12 + lift * 0.1, e * z], f = [x + (lift > 0.3 ? 0.14 : 0.0), lift > 0.3 ? 0.13 : 0.0, e * z];
    g.surf(K_PLAIN, 0.4); g.tube([a, k, f], [0.035, 0.025, 0.02], LV ? 4 : 6, bodyC, true);
    if (LV < 2) g.in(M(...f), () => g.add(new THREE.SphereGeometry(0.024, 5, 4), pig ? rgb(0x6a4a3a) : GOLD));
  }
  if (pig) {
    g.in(M(0.25, 0.3, 0), () => { g.add(new THREE.SphereGeometry(0.1, nq(9), nq(7)), bodyC); g.in(M(0.09, -0.01, 0, 0, 0, 90), () => g.cyl(0.04, 0.045, 0.04, 8, mul(col, 0.8), false, true)); for (const e of [-1, 1]) g.in(M(-0.01, 0.08, e * 0.06, e * 30, 0, 20), () => g.add(new THREE.ConeGeometry(0.03, 0.06, 4), mul(col, 0.85))); });
  } else {
    // neck, head, mane, tail
    g.tube([[0.16, 0.32, 0], [0.24, 0.45, 0], [0.27, 0.52, 0]], [0.06, 0.05, 0.045], nq(7), bodyC, false);
    g.in(M(0.31, 0.5, 0, 0, 0, -40), () => { if (o.skullHead) { g.in(M(0, -0.05, 0, 0, 90, 0), () => skull(g, 0.5, LV > 0)); } else g.add(new THREE.CapsuleGeometry(0.04, 0.12, 2, nq(7)).rotateZ(Math.PI / 2).translate(0.04, 0, 0), bodyC); for (const e of [-1, 1]) g.in(M(-0.03, 0.05, e * 0.025), () => g.add(new THREE.ConeGeometry(0.015, 0.05, 4), bodyC)); });
    g.surf(K_PLAIN, 0.3, 0.8);
    g.tube([[0.15, 0.4, 0], [0.22, 0.52, 0], [0.27, 0.58, 0]], 0.03, 5, trim, false);
    g.tube([[-0.24, 0.3, 0], [-0.33, 0.26, 0], [-0.35, 0.12, 0.02]], [0.04, 0.035, 0.015], 5, trim, true);
  }
  // saddle and garland
  g.surf(K_CLOTH, 0.7); g.in(M(-0.02, 0.37, 0), () => g.cbox(0.16, 0.035, 0.21, 0.01, o.saddle || RED));
  if (LV < 2) { g.surf(K_PLAIN, 0.3, 0.8); g.tube([[0.12, 0.3, -0.1], [0.12, 0.36, 0], [0.12, 0.3, 0.1]], 0.012, 4, GOLD, false); }
  void rnd;
}
/** Grand Carousel, 4 x 4: a striped canopy over mirrored rounding boards and an organ; two rings of beasts rise and fall on brass poles */
const CAR4 = { R: 1.9, pY: 0.22, cY: 2.0 };
function carouselBase(g) {
  plinth(g, CAR4.R + 0.08, 0.12, WOOD_D, RUST, 2, 30);
  for (let i = 0; i < 4; i++) { const a = i * 1.6 + 0.3; g.in(M(Math.cos(a) * 2.0, 0, Math.sin(a) * 2.0), () => fungus(g, 5, 0.25, i + 3)); }
  g.in(M(-1.75, 0, 1.6), () => bileVat(g, 0.2, 0.32, 5));
  for (const a of [0.5 * Math.PI]) g.in(M(Math.cos(a) * 0, 0, CAR4.R + 0.22), () => { g.surf(K_WOOD, 0.9); g.cbox(0.8, 0.06, 0.28, 0.01, woodTint(WOOD_L, 2)); });
  g.in(M(1.75, 0, 1.75, 0, 45, 0), () => { if (LV < 2) signboard(g, 0.6, 0.3, 251, { col: CREAM, edge: GOLD }); timber(g, [-0.2, 0, -0.02], [-0.2, 0.3, -0.02], 0.03, WOOD_D, 1); });
}
function carouselRotor(g) {
  const { R, pY, cY } = CAR4;
  g.in(M(0, 0.12, 0), () => { g.surf(K_WOOD, 0.85); g.cyl(R, R, pY - 0.12, nq(30), (x, y, z) => mul(WOOD_L, (Math.floor((Math.atan2(z, x) / TAU + 1) * 24) % 2 ? 0.95 : 0.75) * (0.8 + 0.3 * noise3(x * 4, 1, z * 4))), false, true); });
  g.lathe([[R + 0.005, 0.12], [R + 0.02, pY], [R, pY + 0.01]], nq(30), GOLD);
  // the organ drum, painted and piped
  drum(g, 10, (v) => [0.55, pY + v * 1.6], [PURP, RED], 261, { nv: 2 });
  if (LV < 2) for (let i = 0; i < 11; i++) { const a = -0.6 + (i / 10) * 1.2 + Math.PI / 2; g.surf(K_PLAIN, 0.3, 0.9); g.in(M(Math.cos(a) * 0.57, pY + 0.5, Math.sin(a) * 0.57), () => g.cyl(0.028, 0.024, 0.4 + 0.35 * Math.sin((i / 10) * Math.PI), 6, BRASS)); }
  // the poles
  const rings = [[1.45, 6, 0], [0.95, 5, 0.5]];
  for (const [r, n, off] of rings) for (let i = 0; i < n; i++) { const a = ((i + off) / n) * TAU; barleyPole(g, [Math.cos(a) * r, pY, Math.sin(a) * r], [Math.cos(a) * r, cY - 0.25, Math.sin(a) * r], 0.02); }
  // rounding boards: painted panels and mirrors, bulbs; the canopy and its valance; the crown
  drum(g, 18, (v) => [R + 0.06, cY - 0.25 + v * 0.43], [RED, rgb(0xb8c8d0), PURP, rgb(0xb8c8d0), TEAL, rgb(0xb8c8d0)], 17, { nv: 1, kind: K_WOOD, rot: 0.3 });
  g.surf(K_PLAIN, 0.3, 0.9); for (const y of [cY - 0.25, cY + 0.18]) g.in(M(0, y, 0), () => g.add(new THREE.TorusGeometry(R + 0.07, 0.022, 4, nq(32)).rotateX(Math.PI / 2), GOLD));
  g.in(M(0, cY - 0.04, 0), () => bulbRing(g, R + 0.09, 0, 32, 0.03, [BULB, BULB_R]));
  drum(g, 20, (v) => [(R + 0.18) * (1 - v), cY + 0.2 + Math.pow(v, 1.5) * 1.05], [RED, YEL], 271, { nv: nq(6), sag: 0.04, sagV: (v) => 1 - v, rot: 0.5 });
  valance(g, 20, R + 0.19, cY + 0.21, 0.17, [YEL, RED], 272);
  g.in(M(0, cY + 1.15, 0), () => { daemonHead(g, 0.90, 13); g.in(M(0, 1.42, 0), () => pennon(g, 0.4, 0.4, RED, YEL)); });
}
function carouselBeasts(g, ring) {
  const [r, n, off] = ring ? [0.95, 5, 0.5] : [1.45, 6, 0];
  const looks = [['horse', CREAM, GOLD, RED], ['horse', [0.12, 0.1, 0.1], GOLD, PURP], ['pig', PINK, GOLD, TEAL], ['horse', rgb(0xa89a6a), BONE_OLD, RED, 1], ['serpent', rgb(0x3a7a5a), YEL, YEL], ['horse', CREAM, GOLD, BLUE]];
  for (let i = 0; i < n; i++) {
    const a = ((i + off) / n) * TAU, [kind, col, trim, saddle, rotten2] = looks[(i * 2 + ring * 3) % looks.length];
    if (LV > 1) { g.surf(K_PLAIN, 0.5); g.in(M(Math.cos(a) * r, CAR4.pY + 0.1, Math.sin(a) * r, 0, -a / DEG, 0), () => g.cbox(0.14, 0.2, 0.45, 0.03, col)); continue; }
    g.in(M(Math.cos(a) * r, CAR4.pY + 0.18, Math.sin(a) * r, 0, -a / DEG - 90 + 180, 0), () => {
      g.in(M(0, -0.34, 0), () => carouselBeast(g, kind, col, trim, i * 7 + ring, { saddle, rot: rotten2 ? 1.2 : 0.35, skullHead: rotten2 && i % 2 === 0 }));
      if ((i + ring) % 3 === 0) g.in(M(-0.02, 0.03, 0, 0, 90, 0), () => sitter(g, 0.8, [PURP, ROT_D][i % 2], rgb(0xb8b07a), { hat: YEL }));
      else if (!ring && i % 3 === 1) g.in(M(-0.02, 0.04, 0, 0, 90, 0), () => imp(g, 0.32, i, { wave: i % 2 === 0 }));
    });
  }
}
function rideCarousel() {
  const base = lm('carouselBase', carouselBase), rotor = lm('carouselRotor', carouselRotor), A = lm('carouselBeastsA', (g) => carouselBeasts(g, 0)), B = lm('carouselBeastsB', (g) => carouselBeasts(g, 1));
  rotor.add(A); rotor.add(B);
  return piece([base, rotor], (t) => { rotor.rotation.y = -t * 0.45; A.position.y = 0.12 + Math.sin(t * 2.2) * 0.12; B.position.y = 0.12 - Math.sin(t * 2.2) * 0.12; }, 2.4);
}

/** Chain-Swing Ride, 3 x 3: a mast under a jester-faced umbrella crown; twelve seats fly out on long chains */
const SW = { mast: 3.1, cr: 1.05, len: 1.35, out: 42 };
function swingBase(g) {
  plinth(g, 1.2, 0.12, WOOD_D, RUST, 9, 22);
  g.in(M(0, 0.12, 0), () => barber(g, 0.16, SW.mast - 0.1, PURP, YEL, 7, 2));
  g.in(M(0, 0.12, 0), () => { g.surf(K_PLAIN, 0.5, 0.7); g.cyl(0.4, 0.3, 0.35, nq(12), rustCol(4)); });
  bulbRing(g, 1.22, 0.06, 18, 0.03, [BULB, BULB_P]);
}
function swingRotor(g) {
  const { mast, cr, len, out } = SW, n = 12, oa = (out * Math.PI) / 180;
  // the umbrella crown: striped, with a jester's face painted on the front panels
  g.in(M(0, mast, 0), () => {
    drum(g, 12, (v) => [cr * 1.12 * (1 - v * 0.92), 0.08 + v * 0.75], [RED, CREAM], 281, { nv: nq(5), sag: 0.05 });
    valance(g, 12, cr * 1.13, 0.09, 0.15, [CREAM, RED], 282);
    bulbRing(g, cr * 1.15, 0.05, 24, 0.03);
    if (LV < 2) { g.surf(K_PLAIN, 0.6); for (const e of [-1, 1]) g.in(M(e * 0.2, 0.42, cr * 0.62, -32, e * 16, 0), () => { g.add(new THREE.CircleGeometry(0.1, 8), YEL); g.in(M(0, 0, 0.004), () => g.add(new THREE.CircleGeometry(0.045, 6), INK)); }); g.in(M(0, 0.22, cr * 0.82, -40, 0, 0), () => g.sheet(nq(10), 1, (u, v) => [(u - 0.5) * 0.5, -0.07 * Math.sin(u * Math.PI) + v * 0.06, 0], RED)); }
    g.in(M(0, 0.76, 0), () => { daemonHead(g, 0.75, 14, { oneHorn: true }); g.in(M(0, 1.27, 0), () => pennon(g, 0.45, 0.4, YEL, PURP, { bars: 3 })); });
  });
  // the chains and seats, flung out
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, c = Math.cos(a), s = Math.sin(a), top = [c * cr, mast + 0.04, s * cr], seat = [c * (cr + Math.sin(oa) * len), mast + 0.04 - Math.cos(oa) * len, s * (cr + Math.sin(oa) * len)];
    for (const e of [-1, 1]) { const tz = [-s * e * 0.08, 0, c * e * 0.08]; rod(g, [top[0] + tz[0], top[1], top[2] + tz[2]], [seat[0] + tz[0], seat[1], seat[2] + tz[2]], 0.008, IRON); }
    g.in(M(...seat, 0, -a / DEG, 0), () => g.in(M(0, 0, 0, 0, 0, out), () => {
      g.surf(K_WOOD, 0.8); g.cbox(0.12, 0.03, 0.2, 0.008, i % 2 ? RED : YEL); g.in(M(-0.06, 0.1, 0), () => g.cbox(0.02, 0.2, 0.2, 0.006, i % 2 ? RED : YEL));
      if (i % 3 === 1) g.in(M(-0.02, -0.08, 0, 0, 90, 0), () => sitter(g, 0.6, [PURP, ROT_D, CREAM][i % 3], BONE, { skull: i === 4 }));
    }));
  }
}
function rideSwings() {
  const base = lm('swingBase', swingBase), rotor = lm('swingRotor', swingRotor);
  const tilt = new THREE.Group(); tilt.position.y = SW.mast; rotor.position.y = -SW.mast; tilt.add(rotor);
  return piece([base, tilt], (t) => { rotor.rotation.y = -t * 0.9; tilt.rotation.x = Math.sin(t * 0.35) * 0.12; tilt.rotation.z = Math.cos(t * 0.35) * 0.12; }, 2.6);
}

/** Bumper-Tub Rink, 4 x 3 (walk-in): a riveted steel floor in a padded fence under a sparking net of pickup wire; four tubs */
function rinkGeo(g, w, h) {
  const hx = w / 2 - 0.1, hz = h / 2 - 0.1;
  g.surf(K_PLAIN, 0.5, 0.6);
  g.in(M(0, 0.02, 0), () => g.cbox(2 * hx, 0.04, 2 * hz, 0.01, (x, y, z) => { const r = (Math.abs(((x * 3) % 1 + 1) % 1 - 0.5) < 0.03 || Math.abs(((z * 3) % 1 + 1) % 1 - 0.5) < 0.03) ? 0.55 : 1; return mul(mix(IRON_L, RUST, 0.3 * smooth(0.5, 0.8, noise3(x * 2, 1, z * 2))), r); }));
  // the padded fence, open at the front
  const edges = [[[-hx, -hz], [hx, -hz]], [[hx, -hz], [hx, hz]], [[-hx, hz], [-hx, -hz]], [[-hx, hz], [-0.6, hz]], [[0.6, hz], [hx, hz]]];
  for (const [a, b] of edges) { g.surf(K_PLAIN, 0.85); g.tube([[a[0], 0.25, a[1]], [b[0], 0.25, b[1]]], 0.06, nq(6), [0.07, 0.065, 0.06], true); const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 1)); for (let i = 0; i <= n; i++) { const p = [lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n)]; timber(g, [p[0], 0, p[1]], [p[0], 0.3, p[1]], 0.05, i % 2 ? RED : YEL, i); } }
  // the gallows and the wire net
  for (const [x, z] of [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]]) { rod(g, [x, 0, z], [x, 1.85, z], 0.04, rustCol(x + z), 6); g.in(M(x, 1.88, z), () => bulb(g, 0.045, BULB_R)); }
  const nx = LV ? 4 : 8, nz = LV ? 3 : 6;
  for (let i = 0; i <= nx; i++) { const x = -hx + (i / nx) * 2 * hx; g.surf(K_PLAIN, 0.4, 0.9); g.tube([[x, 1.82, -hz], [x, 1.76, 0], [x, 1.82, hz]], 0.007, 3, [0.5, 0.4, 0.25], false); }
  for (let j = 0; j <= nz; j++) { const z = -hz + (j / nz) * 2 * hz; g.surf(K_PLAIN, 0.4, 0.9); g.tube([[-hx, 1.82, z], [0, 1.76, z], [hx, 1.82, z]], 0.007, 3, [0.5, 0.4, 0.25], false); }
  if (LV < 2) { const rnd = rng(5); g.surf(K_PLAIN, 0.3, 0, 2.2); for (let i = 0; i < 5; i++) g.in(M((rnd() - 0.5) * 2 * hx, 1.77, (rnd() - 0.5) * 2 * hz), () => g.add(new THREE.OctahedronGeometry(0.05, 0), [0.6, 0.85, 1.0])); }
  g.in(M(-hx + 0.6, 0.0, hz + 0.15), () => { timber(g, [0, 0, 0], [0, 0.9, 0], 0.04, WOOD_D, 3); g.in(M(0, 0.85, 0.03), () => signboard(g, 0.8, 0.3, 291, { col: rgb(0x9ab0c0), edge: RED })); });
  if (LV < 2) { g.surf(K_PLAIN, 0.1, 0, 0.3); for (const [x, z, r] of [[-hx * 0.5, hz * 0.3, 0.4], [hx * 0.4, -hz * 0.5, 0.3], [hx * 0.7, hz * 0.6, 0.25]]) g.in(M(x, 0.045, z), () => g.add(new THREE.CircleGeometry(r, 9).rotateX(-Math.PI / 2).scale(1.4, 1, 1), BILE)); }
  g.in(M(hx, 1.95, hz), () => daemonHead(g, 0.38, 15));
}
function rideBumperRink(def, w, h) {
  const turn = h > w, W = turn ? h : w, H = turn ? w : h;
  const floor = lm(`rink${W}x${H}`, (g) => rinkGeo(g, W, H), false);
  const tg = [0, 1, 2, 3].map((k) => lods(`rinkTub${k}`, (g) => bumperTub(g, k, [RED, TEAL, YEL, PURP][k])));
  const tubs = tg.map((gs) => lodMesh(gs));
  const inner = new THREE.Group(); inner.add(floor, ...tubs); if (turn) inner.rotation.y = Math.PI / 2;
  const at = (t, k) => [Math.sin(t * 0.43 + k * 1.7) * (W / 2 - 0.65) * Math.cos(t * 0.17 + k), Math.sin(t * 0.61 + k * 2.9) * (H / 2 - 0.6)];
  return piece([inner], (t) => tubs.forEach((m, k) => { const p = at(t, k), q = at(t + 0.1, k); m.position.set(p[0], 0.04, p[1]); m.rotation.y = -Math.atan2(q[1] - p[1], q[0] - p[0]); }), Math.max(W, H) * 0.6);
}

/** Spinning Teacups, 3 x 3: a turntable of three giant cups on their own saucers round a teapot */
function spinnerBase(g) { plinth(g, 1.45, 0.08, WOOD_D, RUST, 3, 24); bulbRing(g, 1.47, 0.05, 18, 0.028, [BULB_P, BULB]); }
function spinnerTable(g) {
  drum(g, 12, (v) => [1.35, 0.08 + v * 0.07], [TEAL, CREAM], 21, { nv: 1, kind: K_WOOD });
  g.surf(K_WOOD, 0.8); for (let i = 0; i < 12; i++) g.sheet(2, 2, (u, v) => { const a = ((i + u) / 12) * TAU, r = 1.35 * v; return [Math.cos(a) * r, 0.15, Math.sin(a) * r]; }, i % 2 ? CREAM : mix(TEAL, CREAM, 0.3), false, true);
  // the teapot
  g.in(M(0, 0.15, 0), () => {
    g.surf(K_PLAIN, 0.3);
    g.lathe([[0.2, 0], [0.33, 0.1], [0.38, 0.28], [0.32, 0.48], [0.18, 0.56], [0.12, 0.58]], nq(18), chinaCol(CHINA, PINK, TEAL, 5, 0.6));
    g.in(M(0, 0.58, 0), () => { g.lathe([[0.15, 0], [0.13, 0.08], [0.04, 0.12], [0.05, 0.17], [0, 0.2]], nq(12), PINK); g.in(M(0, 0.16, 0), () => imp(g, 0.34, 2, { hat: PURP })); });
    if (LV < 2) for (let i = 0; i < 4; i++) { const a = i * 1.6; slimeDrip(g, [Math.cos(a) * 0.36, 0.3, Math.sin(a) * 0.36], 0.15 + 0.1 * i, 0.025); }
    g.tube([[0.3, 0.2, 0], [0.48, 0.32, 0], [0.56, 0.5, 0], [0.62, 0.56, 0]], [0.07, 0.05, 0.035, 0.03], nq(7), CHINA, false);
    g.in(M(-0.36, 0.32, 0, 0, 0, 90), () => g.add(new THREE.TorusGeometry(0.13, 0.03, 5, nq(10), Math.PI * 1.2).rotateZ(-0.3), CHINA));
    if (LV < 2) g.in(M(0.62, 0.6, 0), () => stink(g, 0.45, rgb(0xb8b890), 3));
  });
}
const SPIN_CUPS = [{ body: rgb(0xc8a8a8), band: ROT_D, bloom: PURP, brew: rgb(0x5a6a1a) }, { body: rgb(0xa8b8a0), band: PURP, bloom: YEL, brew: rgb(0x6a4a1a) }, { body: rgb(0xc8bb90), band: PURP, bloom: PINK, crack: true, brew: BILE, glow: 0.3 }];
function rideTeacupSpinner() {
  const base = lm('spinnerBase', spinnerBase), table = lm('spinnerTable', spinnerTable);
  const cups = SPIN_CUPS.map((o, k) => { const m = lm(`spinCup${k}`, (g) => { g.in(M(0, 0.15, 0), () => teacup(g, 0.42, 0.36, 40 + k, o)); if (k !== 2) g.in(M(0.1, 0.15 + 0.06 + 0.27 - 0.1, 0.05), () => sitter(g, 0.7, [PURP, ROT_D][k], rgb(0xb8b07a), { hat: k ? null : YEL })); }); const a = (k / 3) * TAU; m.position.set(Math.cos(a) * 0.88, 0, Math.sin(a) * 0.88); table.add(m); return m; });
  return piece([base, table], (t) => { table.rotation.y = -t * 0.5; cups.forEach((m, k) => { m.rotation.y = t * (1.6 + k * 0.3); }); }, 1.8);
}

/** Coaster trestle, len x 1: criss-cross timber bents carrying twin rails ~1.45 up; now and then a car rattles over */
const TRESTLE_H = 1.42;
function trestle(g, L) {
  const n = Math.max(1, Math.round(L));
  for (let i = 0; i <= n; i++) {
    const x = -L / 2 + (i / n) * L;
    for (const e of [-1, 1]) timber(g, [x, -0.05, e * 0.42], [x, TRESTLE_H, e * 0.26], 0.07, WOOD_L, i + e);
    timber(g, [x, 0.55, -0.36], [x, 0.55, 0.36], 0.05, WOOD, i);
    if (LV < 2) { timber(g, [x, 0.0, -0.4], [x, 1.1, 0.29], 0.045, WOOD_D, i + 3); timber(g, [x, 0.0, 0.4], [x, 1.1, -0.29], 0.045, WOOD_D, i + 4); }
    timber(g, [x, TRESTLE_H, -0.36], [x, TRESTLE_H, 0.36], 0.08, WOOD_D, i + 5);
  }
  for (const e of [-1, 1]) timber(g, [-L / 2, TRESTLE_H + 0.07, e * 0.24], [L / 2, TRESTLE_H + 0.07, e * 0.24], 0.07, WOOD, e + 9);
  if (LV < 2) for (let i = 0; i < n * 3; i++) { const x = -L / 2 + (i + 0.5) * (L / (n * 3)); g.surf(K_WOOD, 0.9); g.in(M(x, TRESTLE_H + 0.12, 0), () => g.cbox(0.08, 0.03, 0.62, 0.005, woodTint(WOOD_D, i))); }
  for (const e of [-1, 1]) rod(g, [-L / 2, TRESTLE_H + 0.16, e * 0.22], [L / 2, TRESTLE_H + 0.16, e * 0.22], 0.02, rustCol(e));
  for (let x = -L / 2 + 0.5; x < L / 2; x += 2) bulbsAlong(g, [x, TRESTLE_H + 0.05, 0.4], [x, TRESTLE_H + 0.05, 0.4], 1, 0.03, BULB_R);
}
/** a coaster car along +X: a little worm-faced tub for two */
function coasterCar(g, seed, head) {
  g.surf(K_PLAIN, 0.45, 0.3);
  g.in(M(0, 0.2, 0), () => g.cbox(0.62, 0.26, 0.5, 0.06, (x, y, z) => rotten(seed % 2 ? rgb(0xb85a7a) : RED, x, y, z, seed, 0.5)));
  g.surf(K_CLOTH, 0.9); g.in(M(-0.08, 0.3, 0), () => g.cbox(0.4, 0.06, 0.42, 0.02, PURP));
  for (const x of [-0.2, 0.2]) for (const e of [-1, 1]) { g.surf(K_PLAIN, 0.5, 0.8); g.in(M(x, 0.07, e * 0.24, 90, 0, 0), () => g.cyl(0.06, 0.06, 0.04, 8, IRON, true, true)); }
  if (head) {
    // the worm's face: a fleshy snout ring of teeth and two stalked eyes
    g.surf(K_PLAIN, 0.5, 0, 0.02);
    g.in(M(0.36, 0.26, 0), () => { g.add(new THREE.SphereGeometry(0.2, nq(12), nq(9)).scale(0.9, 1, 1.1), (x, y, z) => mix(FLESH, rgb(0xb85a7a), 0.5 + 0.5 * Math.sin(x * 60))); g.in(M(0.17, 0, 0, 0, 0, -90), () => { g.add(new THREE.TorusGeometry(0.1, 0.035, 5, nq(10)).rotateX(Math.PI / 2), FLESH_D); g.surf(K_PLAIN, 1); g.add(new THREE.CircleGeometry(0.085, nq(10)).rotateX(-Math.PI / 2).translate(0, 0.01, 0), VOID); }); });
    if (LV < 2) { g.surf(K_PLAIN, 0.4); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; g.in(M(0.55, 0.26 + Math.sin(a) * 0.09, Math.cos(a) * 0.09, 0, 0, -90), () => g.add(new THREE.ConeGeometry(0.015, 0.05, 4), BONE)); } for (const e of [-1, 1]) { g.tube([[0.35, 0.42, e * 0.08], [0.4, 0.6, e * 0.14]], 0.015, 4, FLESH, false); g.in(M(0.4, 0.62, e * 0.14), () => { g.add(new THREE.SphereGeometry(0.035, 6, 5), CHINA); g.in(M(0.03, 0, 0), () => g.add(new THREE.SphereGeometry(0.015, 4, 3), INK)); }); } }
  }
  if (seed % 3 === 0) g.in(M(-0.08, 0.3, 0, 0, 90, 0), () => sitter(g, 0.8, ROT_D, rgb(0xb8b07a), { skull: seed === 3 }));
}
function rideCoasterTrestle(def, w, h, place) {
  const turn = h > w, L = turn ? h : w;
  const frame = lm(`trestle${L}`, (g) => trestle(g, L)), car = lm('trestleCar', (g) => coasterCar(g, 1, true));
  const inner = new THREE.Group(); inner.add(frame, car); if (turn) inner.rotation.y = Math.PI / 2;
  const at = place ? (turn ? place.y : place.x) : 0;
  return piece([inner], (t) => { const s = (t * 6 + 0) % 90 - (at + L / 2) - 20; car.visible = Math.abs(s) < L / 2 + 0.3; car.position.set(s, TRESTLE_H + 0.15 + (car.visible ? Math.sin(t * 40) * 0.01 : 0), 0); }, Math.max(1.5, L * 0.5));
}

/** Plummet Tower, 2 x 2: a bulb-lit lattice with a PLUMMET sign; its seat ring climbs slowly and drops like a stone */
function plummetFrame(g) {
  g.surf(K_STONE, 0.9); g.in(M(0, 0.06, 0), () => g.cbox(1.6, 0.12, 1.6, 0.03, (x, y, z) => mul(rgb(0x5a5248), 0.75 + 0.35 * noise3(x * 5, y * 5, z * 5))));
  g.in(M(0, 0.12, 0), () => lattice(g, 0.7, 5.6, 0.5, rustCol(9, rgb(0x3a4a6a)), 3, 0.033));
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) bulbsAlong(g, [x * 0.37, 0.3, z * 0.37], [x * 0.3, 5.6, z * 0.3], 14, 0.028, [BULB, BULB_G]);
  g.in(M(0, 5.7, 0), () => { drum(g, 8, (v) => [0.55 * (1 - v), v * 0.7], [PURP, CREAM], 301, { nv: 2 }); g.in(M(0, 0.55, 0), () => { daemonHead(g, 0.68, 16); g.in(M(0, 1.12, 0), () => pennon(g, 0.45, 0.4, YEL, PURP)); }); });
  // the striped sign, hung across one face
  g.in(M(0, 4.4, 0.42), () => { signboard(g, 0.95, 0.42, 311, { col: CREAM, edge: RED, ink: [RED, INK] }); bulbsAlong(g, [-0.45, 0.24, 0.03], [0.45, 0.24, 0.03], 6, 0.025, BULB_R); });
  // the little cabin at the base
  g.in(M(0.62, 0.12, 0.62), () => { g.surf(K_WOOD, 0.85); g.in(M(0, 0.32, 0), () => g.cbox(0.5, 0.64, 0.45, 0.02, (x, y, z) => rotten(Math.floor((x + 2) * 10) % 2 ? BLUE : CREAM, x, y, z, 4, 0.5))); drum(g, 4, (v) => [0.42 * (1 - v), 0.64 + v * 0.3], [RED, CREAM], 321, { a0: Math.PI / 4, nv: 1 }); });
}
function plummetH(k) { return k < 3 ? 0 : k < 12 ? (k - 3) / 9 : k < 13.5 ? 1 : k < 14.4 ? 1 - Math.pow((k - 13.5) / 0.9, 2) : 0; }
function ridePlummet() {
  const frame = lm('plummetFrame', plummetFrame), car = lm('plummetCar', dropTowerCar);
  car.scale.setScalar(0.92);
  return piece([frame, car], (t) => { car.position.y = 0.25 + plummetH(t % 16) * 4.9; }, 3);
}

/** clapboard: overlapping boards on the local XY plane, W wide from y 0 to H, standing out toward +Z */
function clapboard(g, W, H, seed, col) {
  const n = Math.max(2, Math.round(H / (LV ? 0.2 : 0.11))), bh = H / n, rnd = rng(seed * 19 + 1);
  g.surf(K_WOOD, 0.9);
  for (let i = 0; i < n; i++) { const k = 0.75 + 0.3 * rnd(); g.in(M((rnd() - 0.5) * 0.04, bh * (i + 0.5), 0.015, -6, 0, (rnd() - 0.5) * 1.2), () => g.beam(W + 0.02, bh + 0.012, 0.022, 0.004, (x, y, z) => mul(rotten(col, x, y + i * bh, z + seed, seed + i, 0.9), k), 1)); }
}
/** House of Weeping Haunts, 4 x 3: a crooked two-storey facade, boarded windows with green eyes, a skull over the doors */
function hauntedHouse(g) {
  const W = 3.6, D = 2.4, H1 = 1.35, H2 = 2.55, rnd = rng(331);
  const wall = (x, y, z) => { const b = Math.floor((y + 3) * 9); return mul(rotten(PURP, x, y, z, b, 0.8), (b % 2 ? 0.75 : 0.62) * (0.85 + 0.25 * noise3(x * 5, y * 2, z * 5))); };
  g.surf(K_WOOD, 0.9);
  g.in(M(0, H1 / 2, 0), () => g.cbox(W, H1, D, 0.03, wall));
  g.in(M(-0.25, H1 + (H2 - H1) / 2, -0.1, 0, 0, 2), () => g.cbox(W * 0.78, H2 - H1, D * 0.85, 0.03, wall));
  // clapboard over every face of both storeys
  if (LV < 2) {
    const faces = (w, d, h, seed) => { for (const [ry, off, len] of [[0, d / 2, w], [180, d / 2, w], [90, w / 2, d], [-90, w / 2, d]]) g.in(M(0, 0, 0, 0, ry, 0), () => g.in(M(0, 0, off), () => clapboard(g, len, h, seed + ry, PURP))); };
    faces(W, D, H1, 3);
    g.in(M(-0.25, H1, -0.1, 0, 0, 2), () => faces(W * 0.78, D * 0.85, H2 - H1, 7));
  }
  // crooked gables: two steep roofs leaning against each other
  for (const [x, w, pk, lean] of [[-1.0, 1.6, 3.7, -4], [0.75, 1.3, 3.3, 5]]) g.in(M(x, H2, -0.1, 0, 0, lean), () => { for (const s of [-1, 1]) panel(g, [-w / 2 * s - 0.08 * s, 0, D * 0.46], [-w / 2 * s - 0.08 * s, 0, -D * 0.46], [0, pk - H2, -D * 0.46], [0, pk - H2, D * 0.46], 6, [rgb(0x2a2a30), rgb(0x3a3438)], 340 + x, { kind: K_ROOF, nv: 2, sag: 0.04 }); g.surf(K_WOOD, 0.9); g.poly([[-w / 2 - 0.08, 0, D * 0.46 + 0.01], [w / 2 + 0.08, 0, D * 0.46 + 0.01], [0, pk - H2, D * 0.46 + 0.01]], 0, 0, 1, wall); });
  // the front: boarded windows with glowing eyes, the double doors under a giant carved skull, the ghost-train track
  const front = D / 2 + 0.045;
  for (const [x, y] of [[-1.3, 0.75], [1.3, 0.75], [-1.2, 1.95], [0.15, 1.95], [1.05, 1.9]]) g.in(M(x, y, front + (y > H1 ? -D * 0.075 + 0.02 : 0)), () => {
    g.surf(K_PLAIN, 1); g.flat([[-0.22, -0.28, 0], [0.22, -0.28, 0], [0.22, 0.28, 0], [-0.22, 0.28, 0]], VOID);
    g.surf(K_PLAIN, 0.3, 0, 1.6); for (const e of [-1, 1]) g.in(M(e * 0.07, 0.04, 0.01), () => g.add(new THREE.CircleGeometry(0.03, 6).scale(1.4, 1, 1), GHOST));
    g.surf(K_WOOD, 0.9); for (let i = 0; i < 3; i++) g.in(M(0, -0.18 + i * 0.17, 0.03, 0, 0, (rnd() - 0.5) * 30), () => g.cbox(0.56, 0.07, 0.025, 0.005, woodTint(WOOD, i + x)));
  });
  g.in(M(0, 0, front), () => {
    g.surf(K_PLAIN, 1); g.flat([[-0.5, 0, 0.005], [0.5, 0, 0.005], [0.5, 1.0, 0.005], [0, 1.2, 0.005], [-0.5, 1.0, 0.005]], VOID);
    g.surf(K_WOOD, 0.85); for (const e of [-1, 1]) g.in(M(e * 0.62, 0.32, 0.18, 0, e * 70, 0), () => g.cbox(0.5, 0.95, 0.04, 0.01, woodTint(rgb(0x3a2a22), e)));
    g.surf(K_PLAIN, 0.6, 0, 0.02); g.in(M(0, 1.5, 0.05), () => g.add(new THREE.SphereGeometry(0.42, nq(14), nq(10)).scale(1.1, 0.95, 0.5), BONE_OLD));
    g.surf(K_PLAIN, 0.9, 0, 0.9); for (const e of [-1, 1]) g.in(M(e * 0.16, 1.55, 0.24), () => g.add(new THREE.SphereGeometry(0.1, 8, 6).scale(1, 1.2, 0.4), GHOST));
    g.surf(K_PLAIN, 0.8); g.in(M(0, 1.35, 0.25), () => g.add(new THREE.ConeGeometry(0.06, 0.12, 3).rotateX(Math.PI), VOID));
    for (let i = -3; i <= 3; i++) g.in(M(i * 0.07, 1.2, 0.22), () => g.cbox(0.04, 0.1, 0.03, 0.006, BONE));
    for (const x of [-0.2, 0.2]) rod(g, [x, 0.03, 0.0], [x, 0.03, 0.9], 0.02, rustCol(x));
    g.in(M(0, 2.7 - 0.1, -0.15), () => signboard(g, 1.6, 0.36, 351, { col: rgb(0x8a8a70), edge: GHOST, ink: [INK, rgb(0x2a4a1a)] }));
  });
  // painted bats on the walls
  if (LV < 2) { g.surf(K_PLAIN, 0.8); for (let i = 0; i < 6; i++) g.in(M(-1.5 + rnd() * 3, 1.1 + rnd() * 1.3, front + 0.012 - (i > 2 ? D * 0.07 : 0)), () => g.poly([[-0.12, 0, 0], [-0.05, 0.04, 0], [0, 0.01, 0], [0.05, 0.04, 0], [0.12, 0, 0], [0.04, -0.03, 0], [0, -0.05, 0], [-0.04, -0.03, 0]], 0, 0, 1, INK)); }
  for (const [x, z] of [[-1.7, 1.2], [1.6, 1.25], [-1.6, -1.1]]) g.in(M(x, 0, z), () => fungus(g, 6, 0.3, Math.round(x * 3)));
  if (LV < 2) for (const x of [-1.3, 1.3, 0.15]) slimeDrip(g, [x, x === 0.15 ? 1.66 : 0.46, D / 2 + 0.06], 0.3, 0.03);
  g.in(M(0, 2.0, 1.3), () => flies(g, 16, 0.9, 6));
  // a bent chimney and a weathervane
  g.surf(K_STONE, 0.9); g.in(M(1.2, H2, -0.6, 0, 0, -8), () => g.cbox(0.26, 1.0, 0.26, 0.02, (x, y, z) => mul(rgb(0x5a4a44), 0.7 + 0.4 * noise3(x * 9, y * 9, z * 9))));
  if (LV < 2) g.in(M(1.2, H2 + 1.05, -0.6), () => plume(g, 0.6, rgb(0x6a7a5a), 3, 0.05));
}
function ghostCar(g) {
  coasterCar(g, 2, false);
  g.surf(K_CLOTH, 0.8, 0, 0.3);
  g.in(M(-0.05, 0.3, 0), () => g.sheet(nq(10), nq(6), (u, v) => { const a = u * TAU, r = 0.18 * (1 - v * 0.75) + 0.03 * Math.sin(a * 5) * (1 - v); return [Math.cos(a) * r, 0.55 * v, Math.sin(a) * r]; }, [0.85, 0.95, 0.85], true));
  g.surf(K_PLAIN, 1); for (const e of [-1, 1]) g.in(M(0.1, 0.72, e * 0.05), () => g.add(new THREE.SphereGeometry(0.025, 5, 4), VOID));
}
function rideHauntedHouse(def, w, h) {
  const turn = h > w;
  const house = lm('hauntedHouse', hauntedHouse, turn), car = lm('ghostCar', ghostCar);
  const inner = new THREE.Group(); inner.add(car); if (turn) inner.rotation.y = Math.PI / 2;
  return piece([house, inner], (t) => { const k = (t * 0.5) % 1; car.position.set(0, 0.04 + Math.abs(Math.sin(t * 23)) * 0.015, 1.25 + 0.6 * (1 - k)); car.rotation.y = Math.PI / 2 + Math.sin(t * 17) * 0.04; car.visible = k < 0.9; }, 2.4);
}

/** Helter-Skelter, 2 x 2: a striped lighthouse of a tower with a wooden slide winding round it */
function helterSkelter(g) {
  const H = 4.1;
  g.surf(K_WOOD, 0.8);
  const tr = profAt([[0.55, -0.05], [0.52, 1], [0.46, 2.5], [0.42, H]]), nb = 10;
  for (let i = 0; i < nb; i++) { const a = tr(i / nb), b = tr((i + 1) / nb); g.lathe([a, b], nq(18), (x, y, z) => rotten(i % 2 ? RED : CREAM, x, y, z, i, 0.45)); }
  // the lookout hut and its cone
  g.in(M(0, H, 0), () => { g.cyl(0.5, 0.5, 0.06, nq(14), woodTint(WOOD_D, 1), true, true); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; timber(g, [Math.cos(a) * 0.42, 0.06, Math.sin(a) * 0.42], [Math.cos(a) * 0.42, 0.55, Math.sin(a) * 0.42], 0.04, WOOD, i); } drum(g, 12, (v) => [0.62 * (1 - v), 0.55 + v * 0.65], [RED, CREAM], 361, { nv: 2 }); valance(g, 12, 0.63, 0.56, 0.1, [CREAM, RED], 362); g.in(M(0, 1.05, 0), () => { daemonHead(g, 0.63, 17, { oneHorn: true }); g.in(M(0, 1.05, 0), () => pennon(g, 0.5, 0.42, RED, CREAM, { knob: GOLD })); }); bulbRing(g, 0.64, 0.55, 12, 0.03); });
  // the slide: 2.6 turns down from the hut to the mats, a chute with raised lips on posts
  const turns = 2.6, N = nq(140), slide = (t, r) => { const a = t * turns * TAU, y = lerp(H - 0.05, 0.12, t), R = lerp(0.6, 0.98, t) + r; return [Math.cos(a) * R, y, Math.sin(a) * R]; };
  g.surf(K_WOOD, 0.4);
  g.sheet(N, 2, (u, v) => slide(u, (v - 0.5) * 0.42), (x, y, z, nx, ny, nz, u) => mul(rgb(0xc8a060), 0.75 + 0.3 * noise3(u * 30, 1, 2)), false);
  g.sheet(N, 2, (u, v) => { const p = slide(u, (v - 0.5) * 0.42); p[1] -= 0.04; return p; }, WOOD_D, false, true);
  for (const s of [-1, 1]) g.sheet(N, 1, (u, v) => { const p = slide(u, s * 0.21); p[1] += v * 0.11; return p; }, (x, y, z, nx, ny, nz, u) => (Math.floor(u * turns * 8) % 2 ? RED : YEL), false);
  const np = LV ? 8 : 16;
  for (let i = 1; i < np; i++) { const p = slide(i / np, 0.22); timber(g, [p[0], -0.02, p[2]], [p[0], p[1] - 0.05, p[2]], 0.04, WOOD_D, i); }
  // the mats at the foot and the doorway
  g.surf(K_CLOTH, 0.95); const e = slide(1, 0); for (let i = 0; i < 3; i++) g.in(M(e[0] + 0.25 * i, 0.02, e[2] + 0.1 * i, 0, 15 * i, 0), () => g.cbox(0.4, 0.03, 0.3, 0.01, (x, y, z) => mul(rgb(0x9a7a4a), 0.75 + 0.3 * noise3(x * 30, y, z * 30))));
  g.surf(K_PLAIN, 1); g.in(M(0, 0, 0.535), () => g.flat([[-0.16, 0.01, 0], [0.16, 0.01, 0], [0.16, 0.5, 0], [0, 0.6, 0], [-0.16, 0.5, 0]], VOID));
  g.in(M(-0.7, 0, 0.5), () => fungus(g, 5, 0.25, 9));
}

/** Chair-o-Plane, 3 x 3: a fluted pillar whose crown swings four little biplanes out on their rods */
const COP = { top: 2.35, R: 0.55, rod: 0.95 };
function copBase(g) {
  plinth(g, 1.3, 0.1, WOOD_D, RUST, 4, 22);
  drum(g, 16, profAt([[0.3, 0.1], [0.22, 0.4], [0.18, COP.top - 0.1], [0.24, COP.top]]), [BLUE, CREAM], 7, { nv: 4, kind: K_PLAIN, rot: 0.3 });
  bulbRing(g, 1.32, 0.05, 16, 0.028, [BULB, rgb(0x8ab0ff)]);
}
function copRotor(g) {
  g.in(M(0, COP.top, 0), () => {
    drum(g, 8, (v) => [0.32, v * 0.14], [BLUE, CREAM], 8, { nv: 1, kind: K_PLAIN }); g.surf(K_PLAIN, 0.4); g.in(M(0, 0.14, 0), () => g.cyl(0.32, 0.32, 0.001, nq(14), CREAM, false, true));
    drum(g, 8, (v) => [0.5 * (1 - v), 0.14 + v * 0.4], [BLUE, CREAM], 371, { nv: 2 });
    g.in(M(0, 0.5, 0), () => { daemonHead(g, 0.63, 18); g.in(M(0, 1.05, 0), () => pennon(g, 0.4, 0.34, PURP, CREAM, { knob: GOLD })); });
    for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU; rod(g, [Math.cos(a) * 0.25, 0.07, Math.sin(a) * 0.25], [Math.cos(a) * COP.R, 0.07, Math.sin(a) * COP.R], 0.03, BLUE); g.in(M(Math.cos(a) * COP.R, 0.07, Math.sin(a) * COP.R), () => bulb(g, 0.035)); }
  });
}
/** a little biplane hung from its rod at the origin: fuselage along +Z, wings along X */
function biplane(g, seed) {
  rod(g, [0, 0, 0], [0, -COP.rod + 0.18, 0], 0.014, IRON);
  g.in(M(0, -COP.rod, 0), () => {
    g.surf(K_PLAIN, 0.45, 0.2);
    g.in(M(0, 0, 0), () => g.add(new THREE.CapsuleGeometry(0.1, 0.42, 3, nq(8)).rotateX(Math.PI / 2), (x, y, z) => rotten(z > 0.15 ? CREAM : BLUE, x, y, z, seed, 0.4)));
    for (const y of [-0.05, 0.12]) g.in(M(0, y, 0.06), () => g.cbox(0.9, 0.025, 0.18, 0.008, (x) => (Math.abs(x) > 0.3 && Math.abs(x) < 0.4 ? RED : CREAM)));
    if (LV < 2) { for (const x of [-0.32, 0.32]) rod(g, [x, -0.05, 0.06], [x, 0.12, 0.06], 0.008, WOOD_D); for (const x of [-0.36, 0.36]) g.in(M(x, 0.134, 0.06), () => { g.surf(K_PLAIN, 0.5); g.add(new THREE.CircleGeometry(0.05, 8).rotateX(-Math.PI / 2), BLUE); g.in(M(0, 0.001, 0), () => g.add(new THREE.CircleGeometry(0.025, 6).rotateX(-Math.PI / 2), RED)); }); }
    g.in(M(0, 0.04, -0.3), () => { g.surf(K_PLAIN, 0.5); g.cbox(0.3, 0.02, 0.1, 0.005, CREAM); g.in(M(0, 0.08, 0), () => g.cbox(0.02, 0.14, 0.1, 0.005, BLUE)); });
    g.in(M(0, 0, 0.33), () => { g.surf(K_PLAIN, 0.4, 0.8); g.add(new THREE.SphereGeometry(0.04, 6, 4), GOLD); g.cbox(0.36, 0.035, 0.015, 0.005, WOOD_D); });
    if (seed % 2 === 0) g.in(M(0, 0.03, -0.05), () => sitter(g, 0.6, [PURP, ROT_D][seed % 2], rgb(0xb8b07a), { hat: RED }));
  });
}
function rideChairOPlane() {
  const base = lm('copBase', copBase), rotor = lm('copRotor', copRotor);
  const planes = [0, 1, 2, 3].map((k) => { const m = lm(`biplane${k}`, (g) => biplane(g, k)), a = (k / 4) * TAU, hold = new THREE.Group(); hold.position.set(Math.cos(a) * COP.R, COP.top + 0.07, Math.sin(a) * COP.R); hold.rotation.y = -a; hold.add(m); rotor.add(hold); return m; });
  return piece([base, rotor], (t) => { const sp = 0.65 + 0.35 * Math.sin(t * 0.25); rotor.rotation.y = -t * 1.3 * sp; planes.forEach((m, k) => { m.rotation.z = 0.25 + 0.7 * sp + Math.sin(t * 2 + k) * 0.03; }); }, 2.2);
}

// =====================================================================================================
// The rides' rigs: what each ride draws in the world beside its props (cars, cables, tracks, water), from the
// engine's item state. rigs[kind](it, ctx) -> { root, frame(it, alpha, t), seat?(u, k) }. ctx: { b, ground(x, z),
// prop(si) }. Map tile index i is world i + 0.5. seat(u, k) gives where a carried unit sits at ride progress k.
// =====================================================================================================
const W5 = (i) => i + 0.5;
/** a car's position this frame (interpolated from the last tick), in world x, z */
function carAt(c, alpha) { const px = c.px ?? c.x, py = c.py ?? c.y; return [W5(px + (c.x - px) * alpha), W5(py + (c.y - py) * alpha)]; }
/** the world centres of an item's props of a given type */
function propsOf(it, ctx, types) {
  const out = [];
  for (const si of it.sis || []) { const s = ctx.b.structures[si]; if (s && (!types || types.includes(s.type))) out.push({ x: s.x + s.w / 2, z: s.y + s.h / 2, s }); }
  return out;
}
const carPiece = (key, make, rad = 0.8) => piece([lm(key, make)], null, rad);

/** a bumper track's two tubs */
function rigBumperTrack(it) {
  const tubs = (it.cars || []).map((c, k) => carPiece(`trackTub${k}`, (g) => bumperTub(g, k + 2, [YEL, RED][k % 2])));
  const root = new THREE.Group(); root.add(...tubs);
  return { root, frame(it2, alpha, t, ctx) { it2.cars.forEach((c, k) => { const m = tubs[k]; if (!m) return; const [x, z] = carAt(c, alpha); m.position.set(x, Math.max(0, ctx.ground(x, z)) + 0.02, z); m.rotation.y = -(c.a || 0) + Math.sin(t * 5 + k) * 0.15; }); } };
}

/** the gravy flume: its trough down the greased strip, and three gravy boats */
function flumeTrough(g, L, D) {
  // laid along +X, L long, D wide; the gravy runs toward +X
  g.surf(K_PLAIN, 0.15, 0, 0.03);
  g.sheet(Math.max(2, nq(Math.round(L * 2))), 3, (u, v) => [(u - 0.5) * L, 0.05 + 0.012 * Math.sin(u * L * 5 + v * 4), (v - 0.5) * (D - 0.2)], (x, y, z) => mix(GRAVY, rgb(0xa87038), 0.4 * smooth(0.55, 0.85, noise3(x * 0.8, 1, z * 4))));
  for (const e of [-1, 1]) {
    g.surf(K_WOOD, 0.9);
    g.in(M(0, 0.12, e * (D / 2 - 0.05)), () => g.beam(L, 0.24, 0.07, 0.015, (x, y, z) => mul(rotten(e > 0 ? RED : CREAM, x, y, z, 3, 0.8), 0.7 + 0.3 * noise3(x * 2, y, z)), Math.max(1, Math.round(L / 2))));
    for (let x = -L / 2; x <= L / 2; x += LV > 1 ? 4 : 2) timber(g, [x, -0.05, e * (D / 2 - 0.02)], [x, 0.3, e * (D / 2 - 0.02)], 0.06, WOOD_D, x);
    if (LV < 2) for (let x = -L / 2 + 1; x < L / 2; x += 3) g.in(M(x, 0.3, e * (D / 2 - 0.02)), () => bulb(g, 0.03, e > 0 ? BULB : BULB_R));
  }
}
function gravyBoat(g, k) {
  g.in(M(0, 0.32, 0, 0, 0, 0), () => sauceBoat(g, 0.95, 60 + k));
  if (k !== 1) g.in(M(-0.12, 0.2, 0, 0, 90, 0), () => sitter(g, 0.75, [ROT_D, PURP, RED][k], rgb(0xb8b07a), { skull: k === 2, hat: k === 0 ? YEL : null }));
}
function rigGravyFlume(it, ctx) {
  const r = it.rect, root = new THREE.Group();
  if (!r) return { root, frame() {} };
  const turn = r.h > r.w, L = turn ? r.h : r.w, D = turn ? r.w : r.h;
  const trough = piece([lm(`flume${L}x${D}`, (g) => flumeTrough(g, L, D))], null, L * 0.5);
  const cx = r.x + r.w / 2, cz = r.y + r.h / 2;
  trough.position.set(cx, Math.max(0, ctx.ground(cx, cz)), cz);
  const [dx, dy] = it.state && it.state.d ? it.state.d : [0, 1];
  trough.rotation.y = -Math.atan2(dy, dx);
  const boats = (it.cars || []).map((c, k) => carPiece(`gravyBoat${k}`, (g) => gravyBoat(g, k)));
  root.add(trough, ...boats);
  return { root, frame(it2, alpha, t) { it2.cars.forEach((c, k) => { const m = boats[k]; if (!m) return; const [x, z] = carAt(c, alpha); m.position.set(x, trough.position.y + 0.04 + Math.sin(t * 3 + k) * 0.02, z); m.rotation.y = -(c.a || 0); m.rotation.x = Math.sin(t * 2.3 + k) * 0.05; }); } };
}

/** the barrel-roll rapids: the river lane's water and its four barrels */
function riverSheet(g, L, D) {
  g.surf(K_PLAIN, 0.1, 0, 0.04);
  g.sheet(Math.max(2, nq(Math.round(L * 1.5))), nq(6), (u, v) => [(u - 0.5) * L, 0.04 + 0.03 * Math.sin(u * L * 3.1 + v * 6) * Math.sin(v * Math.PI), (v - 0.5) * D], (x, y, z) => mix(WATER, rgb(0xb8c070), smooth(0.06, 0.075, y) * 0.7));
  if (LV < 2) { const rnd = rng(L * 7 + D); g.surf(K_STONE, 0.9); for (let x = -L / 2; x < L / 2; x += LV ? 3 : 1.6) for (const e of [-1, 1]) g.in(M(x + rnd(), 0.03, e * (D / 2 + 0.05), rnd() * 60, rnd() * 360, 0), () => g.add(new THREE.IcosahedronGeometry(0.2 + rnd() * 0.08, LV ? 0 : 1).scale(1.2, 0.6, 1), (xx, yy, zz) => mul(rgb(0x6a6458), 0.7 + 0.4 * noise3(xx * 7, yy * 7, zz * 7)))); }
}
function rigBarrelRapids(it, ctx) {
  const r = it.rect, root = new THREE.Group();
  if (!r) return { root, frame() {} };
  const turn = r.h > r.w, L = turn ? r.h : r.w, D = turn ? r.w : r.h, cx = r.x + r.w / 2, cz = r.y + r.h / 2;
  const water = piece([lm(`river${L}x${D}`, (g) => riverSheet(g, L, D))], null, L * 0.5);
  water.position.set(cx, Math.max(0, ctx.ground(cx, cz)), cz); water.rotation.y = -Math.atan2(it.dy ?? 1, it.dx ?? 0);
  const bg = lods('rapidsBarrel', (g) => g.in(M(0, 0, -0.32, 90, 0, 0), () => barrel(g, 0.26, 0.64, rgb(0x6a4a2a), 3)));
  const barrels = (it.cars || []).map(() => { const yaw = new THREE.Group(), m = lodMesh(bg); yaw.add(m); return { yaw, m, p: piece([yaw], null, 0.6) }; });
  root.add(water, ...barrels.map((q) => q.p));
  return { root, frame(it2, alpha) { it2.cars.forEach((c, k) => { const q = barrels[k]; if (!q) return; const [x, z] = carAt(c, alpha); q.p.position.set(x, water.position.y + 0.22, z); q.yaw.rotation.y = -Math.atan2(it2.dy ?? 1, it2.dx ?? 0); q.m.rotation.z = -((c.a || 0) + 0.5 * alpha); }); } };
}

/** the whip-worm coaster: its track round the rim and its train */
const coasterCurves = new WeakMap();
function coasterCurve(it) {
  let f = coasterCurves.get(it);
  if (f) return f;
  const path = it.state && it.state.path;
  if (!path || !path.length) return null;
  const n = path.length;
  const P = (s) => { s = ((s % n) + n) % n; const i = Math.floor(s), q = s - i, a = path[i], b = path[(i + 1) % n]; return [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q]; };
  f = { n, at: (s) => { let x = 0, y = 0; for (const d of [-1.2, -0.6, 0, 0.6, 1.2]) { const p = P(s + d); x += p[0]; y += p[1]; } return [W5(x / 5), W5(y / 5)]; } };
  coasterCurves.set(it, f);
  return f;
}
const COASTER_Y = 2 * LEVEL_H + 0.02;
function coasterTrack(g, curve, cx, cz) {
  const n = curve.n, step = LV ? 0.5 : 0.25, N = Math.round(n / step), side = (s, e) => { const p = curve.at(s), q = curve.at(s + 0.2), dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz) || 1; return [p[0] - cx - (dz / l) * e, p[1] - cz + (dx / l) * e]; };
  for (const e of [-0.24, 0.24]) { const pts = []; for (let i = 0; i <= N; i++) { const [x, z] = side(i * step, e); pts.push([x, 0.15, z]); } g.surf(K_PLAIN, 0.4, 0.85); g.tube(pts, 0.04, LV > 1 ? 3 : 5, (x, y, z) => mix(IRON_L, RUST, 0.4 * noise3(x, 1, z)), false); }
  // sleepers, a spine of fleshy ribs (the whip-worm's), and bulbs every few tiles
  const sk = LV > 1 ? 4 : LV ? 2 : 1;
  for (let i = 0; i < N; i += sk * 2) {
    const [ax, az] = side(i * step, -0.36), [bx, bz] = side(i * step, 0.36);
    g.surf(K_WOOD, 0.9); g.beamTo([ax, 0.08, az], [bx, 0.08, bz], 0.08, 0.16, 0.01, woodTint(WOOD_L, i));
    if (LV < 2 && i % (sk * 8) === 0) { const [rx, rz] = side(i * step, -0.42), [qx, qz] = side(i * step, 0.42); g.surf(K_PLAIN, 0.5, 0, 0.02); g.tube([[rx, 0.04, rz], [(rx + qx) / 2, 0.1, (rz + qz) / 2], [qx, 0.04, qz]], 0.05, 5, FLESH_D, true); g.in(M(qx, 0.1, qz), () => bulb(g, 0.035, i % 16 ? BULB : BULB_P)); }
  }
}
function rigRollercoaster(it) {
  const curve = coasterCurve(it), root = new THREE.Group();
  if (!curve) return { root, frame() {} };
  let cx = 0, cz = 0;
  for (let i = 0; i < curve.n; i++) { const p = curve.at(i); cx += p[0]; cz += p[1]; }
  cx /= curve.n; cz /= curve.n;
  const track = piece([lm(`coasterTrack:${it.id}`, (g) => coasterTrack(g, curve, cx, cz))], null, Math.sqrt(curve.n) * 1.6);
  track.position.set(cx, COASTER_Y, cz);
  const cars = [0, 1, 2].map((k) => carPiece(`whipCar${k}`, (g) => coasterCar(g, k + 3, k === 0)));
  root.add(track, ...cars);
  let s0 = 0;
  const pose = (s) => cars.map((m, k) => { const p = curve.at(s - k * 0.85), q = curve.at(s - k * 0.85 + 0.3); m.position.set(p[0], COASTER_Y + 0.17, p[1]); m.rotation.y = -Math.atan2(q[1] - p[1], q[0] - p[0]); m.rotation.z = Math.sin(s * 3 + k) * 0.03; return p; });
  return {
    root,
    frame(it2, alpha) { s0 = (it2.phase || 0) * curve.n - 2 + 2 * alpha; pose(s0); },
    seat(u) { const k = 1 + (u.id % 2), p = curve.at(s0 - k * 0.85); return [p[0] + ((u.id >> 1) % 2 ? 0.1 : -0.1), COASTER_Y + 0.35, p[1]]; },
  };
}

/** a cable between two pylon heads (world coordinates relative to the cable's middle), sagging */
function cableGeo(g, a, b, sag, col = [0.15, 0.13, 0.12]) {
  const pts = [];
  for (let i = 0; i <= (LV ? 10 : 24); i++) { const t = i / (LV ? 10 : 24); pts.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t) - Math.sin(t * Math.PI) * sag, lerp(a[2], b[2], t)]); }
  g.surf(K_PLAIN, 0.5, 0.8); g.tube(pts, 0.022, LV ? 3 : 5, col, false);
  if (LV < 2) for (let i = 1; i < 8; i++) { const t = i / 8, p = [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - Math.sin(t * Math.PI) * sag - 0.05, lerp(a[2], b[2], t)]; g.in(M(...p), () => bulb(g, 0.04, i % 2 ? BULB : BULB_R)); }
}
/** the gallery gondola's cabin, hung from its trolley at the origin (the cable), front toward +X */
function galleryCabin(g) {
  g.surf(K_PLAIN, 0.5, 0.8);
  for (const x of [-0.15, 0.15]) g.in(M(x, 0.02, 0, 90, 0, 0), () => g.in(M(0, -0.04, 0), () => g.cyl(0.07, 0.07, 0.08, 8, IRON, true, true)));
  g.in(M(0, 0.0, 0), () => g.cbox(0.45, 0.08, 0.12, 0.01, rustCol(2)));
  rod(g, [0, -0.02, 0], [0, -0.55, 0], 0.03, IRON);
  const y = -1.05;
  g.surf(K_WOOD, 0.85);
  g.in(M(0, y - 0.3, 0), () => g.cbox(1.0, 0.06, 0.72, 0.01, woodTint(WOOD_D, 1)));
  for (const e of [-1, 1]) { g.in(M(0, y - 0.12, e * 0.35), () => g.cbox(1.0, 0.32, 0.04, 0.01, (x, yy, z) => rotten(Math.floor((x + 2) * 8) % 2 ? RED : CREAM, x, yy, z, 3, 0.5))); g.in(M(e * 0.49, y - 0.12, 0), () => g.cbox(0.04, 0.32, 0.72, 0.01, (x, yy, z) => rotten(RED, x, yy, z, 4, 0.5))); }
  for (const [x, z] of [[-0.48, -0.34], [0.48, -0.34], [0.48, 0.34], [-0.48, 0.34]]) timber(g, [x, y - 0.3, z], [x, y + 0.32, z], 0.04, WOOD_D, x + z);
  drum(g, 4, (v) => [0.75 * (1 - v), y + 0.32 + v * 0.25], [RED, CREAM], 401, { a0: Math.PI / 4, nv: 1 });
  bulbsAlong(g, [-0.5, y + 0.3, 0.37], [0.5, y + 0.3, 0.37], 5, 0.025);
  g.in(M(0, y - 0.15, 0.38), () => { if (LV < 2) signboard(g, 0.6, 0.16, 411, { col: YEL, edge: RED }); });
}
/** the rot-fly gondola: a bloated fly clinging to the trolley, a wicker basket slung under it */
function rotFly(g) {
  g.surf(K_PLAIN, 0.5, 0.8); g.in(M(0, 0.0, 0), () => g.cbox(0.4, 0.07, 0.1, 0.01, rustCol(5)));
  // the fly: thorax, bloated abdomen, head with red compound eyes, legs gripping the trolley
  g.surf(K_PLAIN, 0.35, 0.2, 0.02);
  g.in(M(0, -0.35, 0), () => {
    g.add(new THREE.SphereGeometry(0.24, nq(12), nq(9)).scale(1.1, 0.85, 0.9), (x, y, z) => mix(rgb(0x2a3a1a), rgb(0x6a7a2a), 0.5 + 0.5 * noise3(x * 9, y * 9, z * 9)));
    g.in(M(-0.42, -0.06, 0), () => g.add(new THREE.SphereGeometry(0.32, nq(12), nq(9)).scale(1.3, 0.9, 1), (x, y, z) => mix(mix(rgb(0x5a6a2a), PHLEGM, 0.5 + 0.5 * Math.sin(x * 30)), rgb(0xb8a050), smooth(0.6, 0.8, noise3(x * 6, y * 6, z * 6)))));
    g.in(M(0.3, 0.02, 0), () => { g.add(new THREE.SphereGeometry(0.14, nq(10), nq(7)), rgb(0x2a2a1a)); g.surf(K_PLAIN, 0.25, 0.3, 0.3); for (const e of [-1, 1]) g.in(M(0.04, 0.04, e * 0.1), () => g.add(new THREE.SphereGeometry(0.09, nq(9), nq(7)), rgb(0x9a1a10))); });
    g.surf(K_PLAIN, 0.4);
    for (const e of [-1, 1]) for (const x of [-0.12, 0.05, 0.2]) g.tube([[x, 0.05, e * 0.15], [x + 0.05, 0.25, e * 0.22], [x * 0.5, 0.36, e * 0.06]], [0.025, 0.02, 0.012], 4, rgb(0x1a1a10), true);
    // pollen sacs, glowing a sickly yellow
    if (LV < 2) { g.surf(K_PLAIN, 0.3, 0, 0.7); for (let i = 0; i < 5; i++) g.in(M(-0.5 + i * 0.1, -0.3, Math.sin(i * 2) * 0.12), () => g.add(new THREE.SphereGeometry(0.05, 6, 4), [0.85, 0.9, 0.3])); }
  });
  // the basket on four ropes
  const y = -1.25;
  for (const [x, z] of [[-0.3, -0.25], [0.3, -0.25], [0.3, 0.25], [-0.3, 0.25]]) rope(g, [[x * 0.4, -0.45, z * 0.4], [x, y + 0.2, z]], 0.008);
  g.surf(K_WOOD, 0.95); g.in(M(0, y, 0), () => g.cbox(0.7, 0.4, 0.6, 0.06, (x, yy, z) => mul(rgb(0xa88550), ((Math.round(x * 40) + Math.round(yy * 40) + Math.round(z * 40)) % 2 ? 1.05 : 0.7))));
  g.in(M(-0.1, y + 0.12, 0), () => sitter(g, 0.8, ROT_D, BONE, { skull: true }));
}
function flyWings(g) {
  g.surf(K_PLAIN, 0.2, 0.3, 0.05);
  for (const e of [-1, 1]) g.sheet(nq(6), 2, (u, v) => [-u * 0.6, 0.02 * Math.sin(u * 3), e * (0.08 + v * 0.22 * Math.sin(u * Math.PI + 0.3))], (x, y, z) => mix([0.55, 0.6, 0.5], [0.25, 0.3, 0.2], Math.abs(Math.sin(x * 20 + z * 11)) > 0.9 ? 1 : 0.2), false);
}
function rigGondola(fly) {
  return (it, ctx) => {
    const root = new THREE.Group();
    let ends = propsOf(it, ctx, [fly ? 'flyGondolaPylon' : 'gondolaPylon']);
    if (ends.length < 2) { const E = it.state && it.state.ends; if (!E || E.length < 2) return { root, frame() {} }; ends = E.map((e) => (Array.isArray(e) ? { x: W5(e[0]), z: W5(e[1]) } : { x: W5(e.x), z: W5(e.y) })); }
    // end 0 is the one nearer the engine's first end
    const e0 = it.state && it.state.ends ? it.state.ends[0] : null, e0x = e0 ? W5(Array.isArray(e0) ? e0[0] : e0.x) : ends[0].x, e0z = e0 ? W5(Array.isArray(e0) ? e0[1] : e0.y) : ends[0].z;
    if (Math.hypot(ends[1].x - e0x, ends[1].z - e0z) < Math.hypot(ends[0].x - e0x, ends[0].z - e0z)) ends = [ends[1], ends[0]];
    const g0 = Math.max(0, ctx.ground(ends[0].x, ends[0].z)), g1 = Math.max(0, ctx.ground(ends[1].x, ends[1].z));
    const A = [ends[0].x, g0 + PYLON_TOP, ends[0].z], B = [ends[1].x, g1 + PYLON_TOP, ends[1].z], mid = lerp3(A, B, 0.5), len = Math.hypot(B[0] - A[0], B[2] - A[2]), sag = Math.min(1.2, len * 0.02);
    const cable = piece([lm(`cable:${it.id}`, (g) => cableGeo(g, [A[0] - mid[0], A[1] - mid[1], A[2] - mid[2]], [B[0] - mid[0], B[1] - mid[1], B[2] - mid[2]], sag))], null, len * 0.5);
    cable.position.set(...mid);
    const yaw = -Math.atan2(B[2] - A[2], B[0] - A[0]);
    const body = lm(fly ? 'rotFly' : 'galleryCabin', fly ? rotFly : galleryCabin), wings = fly ? lm('flyWings', flyWings) : null;
    if (wings) { wings.position.set(-0.05, -0.18, 0); body.add(wings); }
    const car = piece([body], null, 1);
    root.add(cable, car);
    let at = A.slice(), tt = 0;
    const cableAt = (t) => [lerp(A[0], B[0], t), lerp(A[1], B[1], t) - Math.sin(t * Math.PI) * sag, lerp(A[2], B[2], t)];
    return {
      root,
      frame(it2, alpha, t) {
        const c = it2.cars && it2.cars[0];
        if (c) { const [x, z] = carAt(c, alpha), dx = B[0] - A[0], dz = B[2] - A[2]; tt = clamp(((x - A[0]) * dx + (z - A[2]) * dz) / (dx * dx + dz * dz || 1), 0, 1); }
        at = cableAt(tt);
        car.position.set(...at); car.rotation.y = yaw;
        const moving = tt > 0.01 && tt < 0.99;
        body.rotation.x = Math.sin(t * 1.3) * (moving ? 0.06 : 0.02); body.rotation.z = moving ? 0.05 * Math.sin(t * 0.7) : 0;
        if (wings) wings.scale.set(1, 1, 0.55 + 0.45 * Math.abs(Math.sin(t * 40)));
      },
      seat(u) { const k = u.id % 4; return [at[0] + ((k % 2) - 0.5) * 0.4, at[1] - 1.32, at[2] + ((k >> 1) - 0.5) * 0.3]; },
    };
  };
}

/** the centipede express: it rears out of whichever burrow it waits at (hidden while it tunnels) */
function rigCentipede(it) {
  const segs = [0, 1, 2, 3, 4, 5].map((k) => carPiece(k ? 'centiSeg' : 'centiHead', (g) => centiSeg(g, !k), 0.6));
  const root = new THREE.Group(); root.add(...segs);
  let rise = 0;
  return {
    root,
    frame(it2, alpha, t, ctx) {
      const cars = it2.cars || [], c = cars[0];
      if (!c) return;
      const up = !c.under;
      rise = clamp(rise + (up ? 0.05 : -0.08), 0, 1);
      const [x, z] = carAt(c, alpha), a = c.a || 0, ca = Math.cos(a), sa = Math.sin(a), gy = Math.max(0, ctx.ground(x, z));
      segs.forEach((m, k) => {
        m.visible = rise > 0.02;
        const tk = k / 5, ext = rise * (1 - tk * 0.85), sway = Math.sin(t * 2.2 - k * 0.7) * 0.15 * rise;
        const f = 0.55 * ext - 0.1, h = 1.45 * Math.pow(1 - tk, 1.25) * rise - 0.45 * tk - 0.35 * (1 - rise);
        m.position.set(x + ca * f - sa * sway, gy + h, z + sa * f + ca * sway);
        m.rotation.set(0, -a, (k ? 1.0 : 0.4) * rise * (1 - tk * 0.4) + 0.2);
      });
    },
  };
}

/** the pendulum: the beam between its frames, the rod and its bob of phlegm */
function pendBeam(g, L) { rod(g, [-L / 2, 0, 0], [L / 2, 0, 0], 0.1, rustCol(3), 8, 0.5); for (let i = 0; i < (LV ? 3 : 7); i++) { const x = -L / 2 + ((i + 0.5) / (LV ? 3 : 7)) * L; rod(g, [x - 0.3, -0.35, 0], [x + 0.3, 0, 0], 0.035, rustCol(i)); } rod(g, [-L / 2, -0.35, 0], [L / 2, -0.35, 0], 0.05, rustCol(9)); g.in(M(0, -0.45, 0), () => { g.surf(K_PLAIN, 0.5, 0.8); g.cbox(0.35, 0.2, 0.35, 0.03, rustCol(5)); }); }
const PEND = { pivot: PEND_TOP - 0.55, L: 8.95 };
function pendBob(g) {
  const L = PEND.L;
  rod(g, [0, 0, 0], [0, -L + 0.6, 0], 0.05, rustCol(2), 6);
  g.in(M(0, -L, 0), () => {
    g.surf(K_PLAIN, 0.15, 0, 0.12);
    g.add(new THREE.IcosahedronGeometry(0.66, LV ? 1 : 3), (x, y, z) => mix(PHLEGM, rgb(0x5a7a1a), 0.5 + 0.5 * noise3(x * 4, y * 4, z * 4)));
    g.surf(K_PLAIN, 0.5, 0.8); for (const r of [0, 90]) g.in(M(0, 0, 0, 0, r, 0), () => g.add(new THREE.TorusGeometry(0.68, 0.04, 5, nq(18)), rustCol(r)));
    // the crescent blade under it
    g.surf(K_PLAIN, 0.3, 0.9); g.sheet(nq(14), 1, (u, v) => { const a = Math.PI * (0.15 + u * 0.7), r = 0.8 + v * 0.35; return [Math.cos(a) * r * 1.3, -Math.sin(a) * r + 0.1, 0]; }, (x, y) => mix(IRON_L, [0.75, 0.75, 0.72], smooth(-0.85, -1.05, y)));
    // drips of phlegm
    if (LV < 2) { g.surf(K_PLAIN, 0.1, 0, 0.15); for (let i = 0; i < 5; i++) { const a = i * 1.3; g.tube([[Math.cos(a) * 0.4, -0.45, Math.sin(a) * 0.4], [Math.cos(a) * 0.42, -0.75 - i * 0.05, Math.sin(a) * 0.42], [Math.cos(a) * 0.4, -0.95 - i * 0.1, Math.sin(a) * 0.4]], [0.06, 0.04, 0.025], 5, PHLEGM, true); } }
  });
}
function rigPendulum(it, ctx) {
  const root = new THREE.Group(), fr = propsOf(it, ctx, ['pendulumFrame']), ax = it.axis === 'y';
  const px = W5(it.x), pz = W5(it.y), gy = Math.max(0, ctx.ground(px, pz));
  const L = fr.length >= 2 ? Math.hypot(fr[1].x - fr[0].x, fr[1].z - fr[0].z) : 7;
  const beam = piece([lm(`pendBeam${Math.round(L)}`, (g) => pendBeam(g, L))], null, L * 0.6);
  const mx = fr.length >= 2 ? (fr[0].x + fr[1].x) / 2 : px, mz = fr.length >= 2 ? (fr[0].z + fr[1].z) / 2 : pz;
  beam.position.set(mx, gy + PEND_TOP + 0.05, mz); if (fr.length >= 2) beam.rotation.y = -Math.atan2(fr[1].z - fr[0].z, fr[1].x - fr[0].x);
  const bob = lm('pendBob', pendBob), pivot = new THREE.Group();
  pivot.position.set(px, gy + PEND.pivot, pz); pivot.add(bob);
  const swing = piece([pivot], null, 4);
  root.add(beam, swing);
  return { root, frame(it2, alpha) { const ph = ((it2.phase || 0) + alpha / 24) * TAU, ang = Math.sin(ph) * 0.9; if (ax) bob.rotation.x = -ang; else bob.rotation.z = ang; } };
}

/** the drop tower's zip line from its crown to the bell tower's top tier (where its riders are set down) */
function rigDropTower(it, ctx) {
  const root = new THREE.Group(), tw = propsOf(it, ctx, ['dropTower'])[0];
  const tx = tw ? tw.x : W5(it.x), tz = tw ? tw.z : W5(it.y), top = it.top || null;
  if (!top) return { root, frame() {} };
  const A = [tx, Math.max(0, ctx.ground(tx, tz)) + DT.top - 0.2, tz], B = [W5(top.x), (top.level || 3) * LEVEL_H + 1.1, W5(top.y)], mid = lerp3(A, B, 0.5), len = Math.hypot(B[0] - A[0], B[2] - A[2]);
  const line = piece([lm(`zip:${it.id}`, (g) => { cableGeo(g, [A[0] - mid[0], A[1] - mid[1], A[2] - mid[2]], [B[0] - mid[0], B[1] - mid[1], B[2] - mid[2]], len * 0.03); g.in(M(B[0] - mid[0], B[1] - mid[1] - 1.1, B[2] - mid[2]), () => { barber(g, 0.06, 1.15, RED, CREAM, 3, 1); bulb(g, 0.04, BULB_R); }); })], null, len * 0.5);
  line.position.set(...mid);
  root.add(line);
  let carY = A[1];
  return {
    root,
    frame(it2, alpha) { carY = Math.max(0, ctx.ground(tx, tz)) + DT.car0 + dropH(((it2.phase || 0) * 30 + alpha) % 30) * (DT.car1 - DT.car0); },
    // up in the ring with the car, then down the zip line to the tier
    seat(u, k) {
      if (k < 0.8) { const a = u.id * 2.4; return [tx + Math.cos(a) * 0.62, carY + 0.1, tz + Math.sin(a) * 0.62]; }
      const q = (k - 0.8) / 0.2, p = lerp3(A, B, q); p[1] -= Math.sin(q * Math.PI) * len * 0.03 + 0.5; return p;
    },
  };
}

/** the trapeze wheel over the centre ring: a crown slung from the four masts, its rotor of spokes and bars */
function trapezeCrown(g, cx, cz, tops, cy) {
  for (const p of tops) { const pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push([lerp(p[0] - cx, 0, t), lerp(p[1], cy, t) - Math.sin(t * Math.PI) * 0.5, lerp(p[2] - cz, 0, t)]); } rope(g, pts, 0.025, rgb(0xb89c68), LV ? 3 : 5); }
  g.in(M(0, cy, 0), () => { g.surf(K_PLAIN, 0.5, 0.7); g.add(new THREE.TorusGeometry(0.7, 0.07, 6, nq(18)).rotateX(Math.PI / 2), rustCol(3)); drum(g, 10, (v) => [0.75 * (1 - v), v * 0.8], [RED, YEL], 421, { nv: 2 }); g.in(M(0, 0.78, 0), () => pennon(g, 0.6, 0.6, PURP, YEL, { knob: GOLD })); bulbRing(g, 0.76, 0, 14, 0.04); });
}
const TRAP = { hub: 5.4, crown: 9.0, R: 10, bar: 3.45 };
function trapezeRotor(g) {
  const { hub, crown, R, bar } = TRAP;
  rod(g, [0, hub - 0.2, 0], [0, crown, 0], 0.08, rustCol(1), 8);
  g.in(M(0, hub - 0.2, 0), () => { g.surf(K_PLAIN, 0.4, 0.5); g.cyl(0.4, 0.3, 0.4, nq(12), paintCol(PURP, 2), true, true); });
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * TAU, c = Math.cos(a), s = Math.sin(a);
    for (let q = 0; q < 10; q++) rod(g, [c * lerp(0.3, R, q / 10), hub - 0.15 * q / 10, s * lerp(0.3, R, q / 10)], [c * lerp(0.3, R, (q + 1) / 10), hub - 0.15 * (q + 1) / 10, s * lerp(0.3, R, (q + 1) / 10)], 0.06, q % 2 ? RED : CREAM, 6, 0.3);
    rod(g, [0, crown - 0.4, 0], [c * R * 0.7, hub - 0.08, s * R * 0.7], 0.02, IRON);
    rod(g, [0, crown - 0.4, 0], [c * R, hub - 0.12, s * R], 0.016, IRON);
    bulbsAlong(g, [c * 1, hub + 0.07, s * 1], [c * (R - 0.3), hub - 0.07, s * (R - 0.3)], 12, 0.035, [BULB, BULB_P]);
    // the bar on its two ropes, slung across the spoke's tip; an acrobat on two of them
    const tz = [-s * 0.45, 0, c * 0.45];
    for (const e of [-1, 1]) rope(g, [[c * R + tz[0] * e, hub - 0.15, s * R + tz[2] * e], [c * R + tz[0] * e, bar, s * R + tz[2] * e]], 0.012);
    rod(g, [c * R - tz[0], bar, s * R - tz[2]], [c * R + tz[0], bar, s * R + tz[2]], 0.03, GOLD, 6, 0.3);
    if (k % 2 === 0 && LV < 2) g.in(M(c * R, bar - 0.02, s * R, 0, -a / DEG, 180), () => { sitter(g, 1.1, k ? PINK : YEL, rgb(0xd8c8b0), { hat: k ? null : RED }); });
  }
}
function rigTrapezeWheel(it, ctx) {
  const root = new THREE.Group(), cx = W5(it.x), cz = W5(it.y), gy = Math.max(0, ctx.ground(cx, cz));
  const tops = propsOf(it, ctx, ['trapezeRig']).map((p) => [p.x, Math.max(0, ctx.ground(p.x, p.z)) + RIG_TOP - 0.3 - gy, p.z]);
  const crown = piece([lm(`trapezeCrown:${it.id}`, (g) => trapezeCrown(g, cx, cz, tops, TRAP.crown))], null, 8);
  crown.position.set(cx, gy, cz);
  const rotor = lm('trapezeRotor', trapezeRotor), spin = piece([rotor], null, 9);
  spin.position.set(cx, gy, cz);
  root.add(crown, spin);
  return { root, frame(it2, alpha) { rotor.rotation.y = -((it2.angle || 0) + (it2.spin || 0) * alpha); } };
}

export const rigs = {
  bumperTrack: rigBumperTrack, gravyFlume: rigGravyFlume, barrelRapids: rigBarrelRapids, rollercoaster: rigRollercoaster,
  galleryGondolas: rigGondola(false), flyGondola: rigGondola(true), centipedeExpress: rigCentipede, pendulum: rigPendulum,
  dropTower: rigDropTower, trapezeWheel: rigTrapezeWheel,
};

// =====================================================================================================
// exports
// =====================================================================================================
export const structures = {
  // the engine's rides (src/engine/rides.js)
  /** Teacup Trough cup, 4 x 4 */
  rideTeacup: () => rideTeacup(),
  /** Turnstile Turnpike, 6 x 1 (or 1 x 6) */
  rideTurnstile: (def, w, h) => rideTurnstile(def, w, h),
  /** bumper-tub rail, 3 x 1 (or 1 x 3) */
  rideBumperRail: longPiece('bumperRail', bumperRail, 1.6),
  /** Merry-Go-Maggot, 3 x 3 (arms to r 4) */
  rideMaggotGoRound: () => rideMaggotGoRound(),
  /** Scrambler of Scabs, 3 x 3 */
  rideScrambler: () => rideScrambler(),
  /** Stomach-Churner Tilt-a-Whirl, 3 x 3 (its slick r 5) */
  rideTiltAWhirl: () => rideTiltAWhirl(),
  /** Gravy-Boat Flume chute, 2 x 2: pours toward +Z */
  rideGravyChute: one('gravyChute', gravyChute, 1.6),
  /** Hall of Distorted Mirrors, w x h */
  rideMirrorHall: (def, w, h) => piece([lm(`mirrorHall${w}x${h}`, (g) => mirrorHall(g, w, h))], null, Math.max(w, h) * 0.6),
  /** Barrel-Roll Rapids weir, 3 x 1: spills toward +Z */
  rideRapidsWeir: longPiece('rapidsWeir', rapidsWeir, 1.6),
  /** Yeast-Vat Centrifuge, 2 x 2 (its paddles to r 3.3) */
  rideYeastVat: () => rideYeastVat(),
  /** Whip-Worm Rollercoaster station, 2 x 1 */
  rideCoasterStation: longPiece('coasterStation', coasterStation, 1.2),
  /** Bone-Grinder Rotor, 2 x 2 */
  rideBoneGrinder: () => rideBoneGrinder(),
  /** Tunnel of Lumps, 3 x 2, the way in toward +Z */
  rideTunnelMouth: () => rideTunnelMouth(),
  /** Gallery Gondola pylon, 2 x 2 */
  rideGondolaPylon: one('pylon', (g) => pylon(g, false), 2.5),
  /** Rot-Fly Gondola pylon, 2 x 2 */
  rideFlyPylon: one('flyPylon', (g) => pylon(g, true), 2.5),
  /** Centipede Express burrow, 2 x 2 */
  rideCentipedeBurrow: one('burrow', burrow, 1.2),
  /** Ferris Wheel of Fortune, 3 x 3 */
  rideWheelOfFortune: () => rideWheelOfFortune(),
  /** Drop-Tower of Despair, 2 x 2 */
  rideDropTower: () => rideDropTower(),
  /** Human Cannonball Mortar, 2 x 2 */
  rideCannonMortar: () => rideCannonMortar(),
  /** Trapeze-Wheel rig, 1 x 1 */
  rideTrapezeRig: one('trapezeRig', trapezeRig, 3.5),
  /** a boardwalk pier, len x 1 (or 1 x len), its top at level 1 */
  ridePier: (def, w, h) => piece([lm(`pier${w}x${h}`, (g) => boardwalk(g, w, h, w * 7 + h, false))], null, Math.max(w, h) * 0.5),
  /** a boardwalk deck, len x wid, its top at level 1 */
  rideDeck: (def, w, h) => piece([lm(`deck${w}x${h}`, (g) => boardwalk(g, w, h, w * 7 + h, true))], null, Math.max(w, h) * 0.5),
  /** Pendulum of Phlegm frame, 1 x 1 */
  ridePendulumFrame: one('pendulumFrame', pendulumFrame, 4),
  // the troupe's ride buildings (src/data/carnivalTroupe.js)
  /** Grand Carousel, 4 x 4 */
  rideCarousel: () => rideCarousel(),
  /** Chain-Swing Ride, 3 x 3 */
  rideSwings: () => rideSwings(),
  /** Bumper-Tub Rink, 4 x 3 */
  rideBumperRink: (def, w, h) => rideBumperRink(def, w, h),
  /** Spinning Teacups, 3 x 3 */
  rideTeacupSpinner: () => rideTeacupSpinner(),
  /** Coaster trestle, len x 1 */
  rideCoasterTrestle: (def, w, h, place) => rideCoasterTrestle(def, w, h, place),
  /** Plummet Tower, 2 x 2 */
  ridePlummet: () => ridePlummet(),
  /** House of Weeping Haunts, 4 x 3, front toward +Z */
  rideHauntedHouse: (def, w, h) => rideHauntedHouse(def, w, h),
  /** Helter-Skelter, 2 x 2 */
  rideHelterSkelter: one('helterSkelter', helterSkelter, 2.2),
  /** Chair-o-Plane, 3 x 3 */
  rideChairOPlane: () => rideChairOPlane(),
};
