// The camp a held, fed rally point raises round itself (src/engine/supply.js), and the rings of works it throws
// out as it rises in tier: the six camp tents, the ring palisade, breastwork, watchtower and gate, and the yard
// where engineers frame up a siege engine.
//
//   structures[def.model](def, w, h, place) -> Object3D centred on its footprint, resting on y = 0
//   place: { side, tier?, out? }  (tier: the ring a work belongs to; out: [dx, dz] from the rally point to it)
//
// Built the same way as buildings.js, with the same construction kit (repeated here because that module keeps it
// private): one vertex-coloured geometry for the shared sculpt material, plus a second small mesh named 'colours',
// baked in greys, for whatever flies or wears the owning side's colour. The view retints that mesh when a camp
// changes hands. Geometry is built once per model, tier and detail preset; every placement shares it, and the
// placement only turns it so that a tent's door faces its rally point and a ring work's face looks out.
import * as THREE from 'three';
import { S, H, rgb, noise3, fbm3, buildPartGeometry, sculptMaterial } from '../sculpt.js';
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
    this.rough = 0.9; this.metal = 0; this.glow = 0; this.kind = K_PLAIN; this.shades = [];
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
    // a side-colour geometry follows the transforms of the geometry it is drawn alongside (see made)
    for (let s = this.lead ? this.lead.seg : this.seg; s; s = s.up) {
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
  /** flat polygon with its own normal and a colour per corner (or one colour, or a colour function of position) */
  flat(pts, cols) {
    const a = pts[0], b = pts[1], c = pts[2];
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const id = pts.map((p, i) => this.v(p[0], p[1], p[2], nx, ny, nz, typeof cols === 'function' ? cols(p[0], p[1], p[2]) : Array.isArray(cols[0]) ? cols[i] : cols));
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
          const green = clamp(damp * 0.7 + (ny > 0.4 ? 0.2 * smooth(0.55, 0.8, noise3(x * 3.1, y * 3.1 + 9, z * 3.1)) : 0), 0, 0.65);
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
          const green = ny > 0.2 ? 0.3 * smooth(0.6, 0.85, noise3(x * 2.2, y * 2.2 + 4, z * 2.2)) : 0;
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
const cache = new Map();
/** build once per key, hand out clones that share the geometry */
function cached(key, make) {
  const k = `${key}:${getDetail()}`;
  if (!cache.has(k)) cache.set(k, make());
  return cache.get(k).clone();
}
function meshOf(geo) {
  const m = new THREE.Mesh(geo, sculptMaterial());
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
const finish = (g) => meshOf(g.build());
/**
 * Long pieces are modelled along X: make(length, depth) -> Geo. A rotated placement arrives with w < h and
 * gets the same geometry turned a quarter, so the two orientations cost one build between them.
 */
const turned = new Map();
function oriented(def, w, h, make) {
  return cached(`${def.model}:${w}x${h}:${def.color}`, () => {
    const L = Math.max(w, h), D = Math.min(w, h), k = `${def.model}:${L}:${D}:${def.color}:${getDetail()}`;
    if (!turned.has(k)) turned.set(k, make(L, D).build());
    return meshOf(h > w ? turned.get(k).clone().rotateY(Math.PI / 2) : turned.get(k));
  });
}

/**
 * Scenery that should not all look alike: `count` variants are built on demand, and each placement picks
 * one, and a turn about its own axis, from where it stands. The choice is made the first time the object's
 * matrix is updated (by then the game has positioned it), so it is stable across scene rebuilds.
 */
const variantGeo = new Map();
function scattered(name, color, count, make, quarterTurns = false) {
  const geoOf = (v) => { const k = `${name}:${color}:${v}:${getDetail()}`; if (!variantGeo.has(k)) variantGeo.set(k, make(color, v).build()); return variantGeo.get(k); };
  const root = new THREE.Group(), mesh = new THREE.Mesh(geoOf(0), sculptMaterial());
  mesh.castShadow = true; mesh.receiveShadow = true;
  root.add(mesh);
  root.updateMatrixWorld = function (force) {
    delete this.updateMatrixWorld;
    const p = this.position, h = hash1(Math.round(p.x * 2), Math.round(p.z * 2), 7), h2 = hash1(Math.round(p.x * 2), Math.round(p.z * 2), 19);
    mesh.geometry = geoOf(Math.floor(h * count) % count);
    mesh.rotation.y = quarterTurns ? Math.floor(h2 * 4) * (Math.PI / 2) : h2 * TAU;
    if (!quarterTurns) mesh.scale.setScalar(0.92 + 0.2 * hash1(Math.round(p.x * 2), Math.round(p.z * 2), 31));
    return THREE.Object3D.prototype.updateMatrixWorld.call(this, force);
  };
  return root;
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
/** a pole with a swallow-tailed pennant flying toward +X; the foot of the pole is the local origin */
function pennant(g, h, len, hgt, c1, c2) {
  g.surf(K_WOOD, 0.8);
  g.cyl(0.022, 0.016, h, 8, woodTint(rgb(0x5a4028), 2), false, true);
  g.surf(K_PLAIN, 0.4, 0.9);
  g.in(M(0, h, 0), () => g.lathe([[0, 0.07], [0.016, 0.05], [0.03, 0.022], [0.018, 0], [0.024, -0.012], [0.024, -0.03]].reverse(), 8, rgb(0xc9a23a)));
  g.surf(K_CLOTH, 0.9);
  g.sheet(12, 4, (u, v) => {
    const fork = u > 0.7 ? (u - 0.7) / 0.3 : 0, w = hgt * (1 - 0.25 * u), y = (v - 0.5) * w;
    const cut = fork * (1 - Math.abs(v - 0.5) * 2) * len * 0.3;
    return [0.02 + u * len - cut, h - 0.05 - hgt * 0.5 + y - u * u * 0.05, Math.sin(u * 7 + v) * 0.035 * u];
  }, (x, y, z, nx, ny, nz, u, v) => (Math.abs(v - 0.5) < 0.17 ? c2 : c1));
}

// ---------- timber, rope and stores (as buildings.js) ----------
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
function rope(g, pts, rad = 0.012, col = rgb(0xb89c68)) {
  g.surf(K_CLOTH, 0.95);
  const L = pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1], p[2] - pts[i - 1][2]) : 0), 0);
  g.tube(pts, rad, 6, (x, y, z, nx, ny, nz, t, k) => mul(col, (k + Math.floor(t * L * 40)) % 2 ? 1.05 : 0.68), false);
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
/** ledged door of vertical planks: local origin at the middle of its foot, face on +Z */
function ladder(g, a, b, wide, step, wood, seed) {
  const f = along(a, b);
  g.in(f.m, () => {
    g.surf(K_WOOD, 0.9);
    for (const e of [-1, 1]) g.in(M(0, 0, e * wide / 2), () => g.beam(f.L, 0.05, 0.035, 0.01, woodTint(mul(wood, 0.8), seed + e), 5));
    const n = Math.floor((f.L - 0.2) / step);
    for (let i = 0; i <= n; i++) g.in(M(-f.L / 2 + 0.16 + i * step, 0, -wide / 2 - 0.03, 90, 0, 0), () => g.cyl(0.016, 0.016, wide + 0.06, 6, woodTint(wood, seed + i), true, true));
  });
}
function wheel(g, R, wood) {
  g.surf(K_WOOD, 0.9);
  g.add(new THREE.TorusGeometry(R, R * 0.085, 6, 28), (x, y, z) => mul(wood, 0.75 + 0.4 * noise3(x * 9, y * 9, z * 9)));
  for (let i = 0; i < 10; i++) g.in(M(0, 0, 0, 0, 0, i * 36), () => g.in(M(R * 0.52, 0, 0), () => g.beam(R * 0.9, R * 0.085, R * 0.075, 0.006, woodTint(mul(wood, 1.1), i), 2)));
  g.in(M(0, 0, -R * 0.14, 90, 0, 0), () => g.cyl(R * 0.17, R * 0.14, R * 0.28, 12, woodTint(mul(wood, 0.8), 3), true, true));
  g.surf(K_PLAIN, 0.5, 0.85);
  g.add(new THREE.TorusGeometry(R * 1.075, R * 0.03, 4, 28), IRON);
  g.in(M(0, 0, R * 0.14, 90, 0, 0), () => g.cyl(R * 0.07, R * 0.06, 0.03, 8, IRON, false, true));
}
function sacks(g, n, seed, col = rgb(0xb49a6c)) {
  const prims = [], hard = [], rnd = rng(seed);
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * 0.27 + (rnd() - 0.5) * 0.04, ry = (rnd() - 0.5) * 50, c = mul(col, 0.85 + 0.3 * rnd());
    const hexc = (c.map((q) => Math.round(255 * Math.pow(clamp(q, 0, 1), 1 / 2.2))).reduce((a, b) => (a << 8) | b, 0));
    prims.push(S.ellipsoid(0.13, 0.09, 0.18).rot(0, ry, 0).at(x, 0.085 + (i % 2) * 0.012, 0).color(hexc).tint(0.18, 26).bump(0.006, 13, 'weave').blend(0.012));
    prims.push(S.ellipsoid(0.05, 0.035, 0.03).rot(0, ry, 0).at(x + Math.sin(ry * DEG) * 0.17, 0.11, Math.cos(ry * DEG) * 0.17).color(hexc).blend(0.03));
    hard.push(H.torus(0.03, 0.007, 10, 5).rot(90, ry, 0).at(x + Math.sin(ry * DEG) * 0.155, 0.11, Math.cos(ry * DEG) * 0.155).color(0x7a6442));
  }
  g.surf(K_CLOTH, 0.95);
  g.sculpt({ prims, hard }, 44);
}

/** a packing crate w x h x d standing on the local origin: battens round every edge, boarded faces, nails */
function crate(g, w, h, d, wood, seed) {
  const bt = 0.05, tb = (i, k = 1) => woodTint(mul(wood, k * (0.82 + 0.36 * hash1(seed, i))), seed * 3 + i);
  g.surf(K_WOOD, 0.88);
  // boards on the four sides and the lid
  for (let f = 0; f < 4; f++) {
    const fw = f % 2 ? d : w, out = f % 2 ? w : d, nb = Math.max(3, Math.round(h / 0.13));
    g.in(M(0, 0, 0, 0, f * 90, 0).multiply(M(0, 0, out / 2 - 0.02)), () => {
      for (let i = 0; i < nb; i++) g.in(M(0, (h * (i + 0.5)) / nb, 0), () => g.beam(fw - 0.03, h / nb - 0.007, 0.02, 0.005, tb(f * 10 + i), 3));
      // corner battens and a diagonal
      for (const e of [-1, 1]) g.in(M(e * (fw / 2 - bt / 2), h / 2, 0.018, 0, 0, 90), () => g.beam(h, bt, 0.03, 0.007, tb(50 + f * 4 + e, 0.8), 3));
      for (const y of [bt / 2, h - bt / 2]) g.in(M(0, y, 0.018), () => g.beam(fw - 2 * bt, bt, 0.028, 0.007, tb(60 + f * 4 + y, 0.8), 3));
      if (f % 2 === (seed & 1)) g.beamTo([-fw / 2 + bt, bt, 0.016], [fw / 2 - bt, h - bt, 0.016], 0.024, bt * 0.9, 0.006, tb(70 + f, 0.78), 3, [0, 0, 1]);
      g.surf(K_PLAIN, 0.6, 0.8);
      for (const e of [-1, 1]) for (let i = 0; i < nb; i++) g.in(M(e * (fw / 2 - bt / 2), (h * (i + 0.5)) / nb, 0.034), () => g.stud(0.008, IRON, 5, 0.5));
      g.surf(K_WOOD, 0.88);
    });
  }
  const nl = Math.max(3, Math.round(d / 0.14));
  for (let i = 0; i < nl; i++) g.in(M(0, h - 0.012, -d / 2 + (d * (i + 0.5)) / nl), () => g.beam(w - 0.012, 0.024, d / nl - 0.007, 0.005, tb(80 + i), 3));
  for (const e of [-1, 1]) g.in(M(e * (w / 2 - bt / 2), h + 0.004, 0, 0, 90, 0), () => g.beam(d, 0.022, bt, 0.006, tb(90 + e, 0.8), 3));
}

// =====================================================================================================
// Camp kit
// =====================================================================================================
const SIDE_HEX = [0x3d7bd9, 0xd9463d, 0xc9a640], NEUTRAL = 0xcdbf9a;
const sideMats = new Map(), built = new Map();
/** the shared material tinted to a side's colour (side-coloured geometry is baked in greys) */
export function sideMaterial(hexCol) {
  if (!sideMats.has(hexCol)) { const m = sculptMaterial().clone(); m.color.setHex(hexCol); sideMats.set(hexCol, m); }
  return sideMats.get(hexCol);
}
export const sideHex = (side) => (SIDE_HEX[side] !== undefined ? SIDE_HEX[side] : NEUTRAL);
const GREY = [0.86, 0.86, 0.86];
const greyCloth = (k = 1) => (x, y, z) => mul(GREY, k * (0.86 + 0.18 * noise3(x * 6, y * 6, z * 6)));
const canvasTint = (c, f = 5) => (x, y, z) => mul(c, 0.86 + 0.2 * noise3(x * f, y * f, z * f));
const WOOD = rgb(0x7a5a3a), POLE = rgb(0x6a4c30), PALE = rgb(0xc8a472), DARK = [0.02, 0.016, 0.012], RED = rgb(0xb8221c);
const tb = (wood, seed, k = 1) => woodTint(mul(wood, k * (0.85 + 0.3 * hash1(seed, 3))), seed);

/**
 * Build once per key and detail preset: make(g, f) draws the work into g and whatever wears the owning side's
 * colour into f (in greys). Each placement gets its own root holding meshes that share that geometry, turned
 * by `turn` radians about Y.
 */
function made(key, turn, place, make) {
  const k = `${key}|${getDetail()}`;
  if (!built.has(k)) { const g = new Geo(), f = new Geo(); f.lead = g; make(g, f); built.set(k, { geo: g.build(), side: f.n ? f.build() : null }); }
  const c = built.get(k), root = new THREE.Group(), body = new THREE.Group();
  body.add(meshOf(c.geo));
  if (c.side) { const sm = new THREE.Mesh(c.side, sideMaterial(sideHex(place ? place.side : -1))); sm.castShadow = true; sm.receiveShadow = true; sm.name = 'colours'; body.add(sm); }
  body.rotation.y = turn;
  root.add(body);
  // each placement is turned its own way, so the faction restyle (which caches one geometry per model and
  // footprint) must leave it alone: restyle skips a model that carries its own updateMatrixWorld
  root.updateMatrixWorld = THREE.Object3D.prototype.updateMatrixWorld;
  root.userData.sideColours = true;
  return root;
}
const snap = (a) => Math.round(a / (Math.PI / 2)) * (Math.PI / 2);
/** a square tent: the door (+Z) turned toward its rally point */
const faceIn = (place) => { const o = place && place.out; return o && (o[0] || o[1]) ? snap(Math.atan2(-o[0], -o[1])) : 0; };
/**
 * A long work modelled along X with its face on +Z, laid in a w x h footprint: a quarter turn when h > w, and
 * then whichever way round puts the face outward from the point (or, with inward, toward it).
 */
function lie(w, h, place, inward = false) {
  const o = (place && place.out) || [0, 1], s = inward ? -1 : 1;
  if (h > w) return o[0] * s >= 0 ? Math.PI / 2 : -Math.PI / 2;
  return o[1] * s >= 0 ? 0 : Math.PI;
}

/** a pole standing on the local origin with a cloth (in f) flying toward +X; swallow-tailed if fork */
function flag(g, f, h, len, hgt, fork = true, finial = true) {
  g.surf(K_WOOD, 0.85);
  g.cyl(0.024, 0.017, h, 7, woodTint(POLE, 2), false, true);
  if (finial) { g.surf(K_PLAIN, 0.35, 0.9); g.in(M(0, h, 0), () => g.lathe([[0.018, -0.02], [0.03, 0.01], [0.022, 0.04], [0, 0.08]], 8, rgb(0xc9a23a))); }
  f.surf(K_CLOTH, 0.9);
  f.sheet(10, 3, (u, v) => {
    const fk = fork && u > 0.72 ? (u - 0.72) / 0.28 : 0, w = hgt * (1 - 0.2 * u), y = (v - 0.5) * w;
    const cut = fk * (1 - Math.abs(v - 0.5) * 2) * len * 0.3;
    return [0.02 + u * len - cut, h - 0.04 - hgt * 0.5 + y - u * u * 0.05, Math.sin(u * 6 + v) * 0.04 * u];
  }, (x, y, z, nx, ny, nz, u, v) => mul(GREY, Math.abs(v - 0.5) < 0.14 ? 0.62 : 0.95 + 0.08 * noise3(x * 9, y * 9, z)));
}
/** a cloth hanging from a bar, in f: local origin at the middle of the bar, cloth facing +Z */
function hanging(g, f, w, hh, seed = 0) {
  g.surf(K_WOOD, 0.85);
  g.beam(w + 0.1, 0.03, 0.03, 0.008, woodTint(POLE, seed), 2);
  f.surf(K_CLOTH, 0.9);
  f.sheet(6, 5, (u, v) => {
    const x = (u - 0.5) * w, tip = v > 0.82 ? (v - 0.82) / 0.18 * (1 - Math.abs(u - 0.5) * 2) * 0.6 : 0;
    return [x, -v * hh + tip * hh * 0.25, 0.012 + 0.018 * Math.sin(u * 9 + seed) * v];
  }, (x, y, z, nx, ny, nz, u, v) => mul(GREY, (u < 0.12 || u > 0.88 || v < 0.08) ? 0.6 : 0.95));
}
/** a ridge tent L along X, D across, centred on the local origin. o: wall, ridge, cv (canvas colour fn), skip
 *  { front, back, left, right } walls left off, door ('right' gable / 'front'), eave overhang, lining (dark inside) */
function ridgeTent(g, f, L, D, o) {
  const wall = o.wall, ridge = o.ridge, ov = o.ov ?? 0.06, eo = o.eo ?? 0.08, cv = o.cv, sk = o.skip || {};
  const raft = Math.max(2, Math.round(L / 0.45));
  const seam = (x) => Math.pow(Math.abs(Math.cos(((x + L / 2) / L) * raft * Math.PI)), 8);
  const roofAt = (s, u, v) => {
    const x = lerp(-L / 2 - ov, L / 2 + ov, u), sag = 0.035 * Math.sin(Math.PI * v) * (1 - seam(x));
    return [x, lerp(wall + 0.01, ridge, v) - sag, s * lerp(D / 2 + eo, 0, v) * (1 - sag * 0.3)];
  };
  g.surf(K_CLOTH, 0.96);
  for (const s of [-1, 1]) g.sheet(Math.round(L * 12), 5, (u, v) => roofAt(s, u, v), (x, y, z) => mul(cv(x, y, z), 1 - 0.22 * seam(x)));
  // the walls hang from the eave in loose folds
  const wallSheet = (fn) => g.sheet(Math.round(Math.max(L, D) * 10), 2, fn, cv);
  for (const s of [-1, 1]) {
    if (!(s > 0 ? sk.front : sk.back)) wallSheet((u, v) => { const x = lerp(-L / 2, L / 2, u); return [x, v * (wall + 0.02) - 0.04, s * (D / 2 + 0.012 * Math.sin(x * 23) + 0.03 * (1 - v) ** 2)]; });
    const door = o.door === 'right' && s > 0;
    if (s > 0 ? sk.right : sk.left) continue;
    const ex = s * L / 2;
    if (door) {
      // the end opens: the canvas each side of the doorway is drawn back and tied
      const dw = Math.min(D * 0.3, 0.26);
      for (const e of [-1, 1]) {
        g.flat([[ex, -0.03, e * D / 2], [ex, wall, e * D / 2], [ex, lerp(wall, ridge, 1 - (dw * 1.6) / D * 2), e * dw * 1.6], [ex, -0.03, e * dw]], cv(ex, 0.3, e * 0.4));
        g.sheet(4, 4, (u, v) => { const z = e * lerp(dw, dw + 0.12, u * (1 - v * 0.5)); return [ex + 0.03 + 0.06 * Math.sin(Math.PI * u) * (1 - v), v * wall * 1.1, z]; }, cv);
      }
      g.flat([[ex, lerp(wall, ridge, 1 - (dw * 1.6) / D * 2), -dw * 1.6], [ex, lerp(wall, ridge, 1 - (dw * 1.6) / D * 2), dw * 1.6], [ex, ridge, 0]], cv(ex, 1, 0));
    } else {
      g.flat([[ex, -0.03, -D / 2], [ex, wall, -D / 2], [ex, ridge, 0], [ex, wall, D / 2], [ex, -0.03, D / 2]], [cv(ex, 0, -D / 2), cv(ex, wall, -D / 2), cv(ex, ridge, 0), cv(ex, wall, D / 2), cv(ex, 0, D / 2)]);
    }
  }
  if (o.lining) {
    g.surf(K_PLAIN, 1);
    const l = 0.04;
    g.flat([[-L / 2 + l, 0.004, -D / 2 + l], [L / 2 - l, 0.004, -D / 2 + l], [L / 2 - l, 0.004, D / 2 - l], [-L / 2 + l, 0.004, D / 2 - l]], [0.05, 0.04, 0.03]);
    for (const s of [-1, 1]) g.flat([[-L / 2 + l, 0, s * (D / 2 - l)], [L / 2 - l, 0, s * (D / 2 - l)], [L / 2 - l, wall, s * (D / 2 - l)], [-L / 2 + l, wall, s * (D / 2 - l)]], DARK);
    g.flat([[-L / 2 + l, wall, -D / 2 + l], [L / 2 - l, wall, -D / 2 + l], [L / 2 - l, ridge - 0.05, 0], [-L / 2 + l, ridge - 0.05, 0]], DARK);
    g.flat([[-L / 2 + l, wall, D / 2 - l], [L / 2 - l, wall, D / 2 - l], [L / 2 - l, ridge - 0.05, 0], [-L / 2 + l, ridge - 0.05, 0]], DARK);
  }
  // the ridge pole, its uprights, and the guys to pegs
  g.surf(K_WOOD, 0.9);
  g.in(M(0, ridge + 0.015, 0), () => g.beam(L + 2 * ov + 0.08, 0.035, 0.035, 0.008, woodTint(POLE, 4), 2));
  for (const e of [-1, 1]) g.in(M(e * (L / 2 + ov * 0.5), 0, 0), () => g.cyl(0.024, 0.02, ridge + 0.08, 6, woodTint(POLE, 5 + e), false, true));
  if (o.guys !== false) for (const e of [-1, 1]) for (const s of [-1, 1]) {
    const x = e * (L / 2 - 0.08), z0 = s * (D / 2 + eo), z1 = s * Math.min(0.97, D / 2 + eo + 0.32);
    if (Math.abs(z1) <= Math.abs(z0) + 0.05) continue;
    rope(g, [[x, wall + 0.01, z0], [x, (wall + 0.01) * 0.5, (z0 + z1) / 2], [x, 0.03, z1]], 0.007);
    g.surf(K_WOOD, 0.9);
    g.beamTo([x, 0.08, z1 + s * 0.02], [x, -0.03, z1 - s * 0.03], 0.02, 0.02, 0.005, woodTint(POLE, 9), 1);
  }
  // the side's colour on a scalloped valance along both eaves
  if (o.valance !== false) {
    f.surf(K_CLOTH, 0.92);
    for (const s of [-1, 1]) f.sheet(Math.round(L * 14), 1, (u, v) => {
      const x = lerp(-L / 2 - ov, L / 2 + ov, u), drop = 0.05 + 0.045 * Math.abs(Math.sin(u * Math.round(L * 5) * Math.PI));
      return [x, wall + 0.012 - drop * (1 - v), s * (D / 2 + eo + 0.006)];
    }, greyCloth());
  }
}
/** an open fly: the roof of a ridge tent on poles, no walls */
function fly(g, f, L, D, eave, ridge, cv) {
  ridgeTent(g, f, L, D, { wall: eave, ridge, cv, skip: { front: 1, back: 1, left: 1, right: 1 }, ov: 0.04, eo: 0.02 });
  g.surf(K_WOOD, 0.9);
  for (const e of [-1, 1]) for (const s of [-1, 1]) g.in(M(e * (L / 2 - 0.02), 0, s * (D / 2 + 0.01)), () => g.cyl(0.022, 0.018, eave + 0.03, 6, woodTint(POLE, e * 3 + s), false, true));
}
/** a trestle table L x d at height h, standing on the local origin */
function table(g, L, d, h, wood, seed) {
  g.surf(K_WOOD, 0.85);
  for (let i = 0; i < 3; i++) g.in(M(0, h - 0.015, (i - 1) * d / 3), () => g.beam(L, 0.03, d / 3 - 0.006, 0.006, tb(wood, seed + i), 2));
  for (const e of [-1, 1]) for (const s of [-1, 1]) g.beamTo([e * (L / 2 - 0.1), h - 0.03, 0], [e * (L / 2 - 0.1 - s * 0.05), 0, s * d * 0.42], 0.03, 0.03, 0.006, tb(wood, seed + 7, 0.8), 1);
  for (const e of [-1, 1]) g.in(M(e * (L / 2 - 0.1), h * 0.35, 0, 0, 90, 0), () => g.beam(d * 0.7, 0.025, 0.025, 0.005, tb(wood, seed + 9, 0.8), 1));
}
function bench(g, L, h, wood, seed) {
  g.surf(K_WOOD, 0.85);
  g.in(M(0, h - 0.015, 0), () => g.beam(L, 0.03, 0.13, 0.008, tb(wood, seed), 2));
  for (const e of [-1, 1]) for (const s of [-1, 1]) g.beamTo([e * (L / 2 - 0.08), h - 0.02, s * 0.03], [e * (L / 2 - 0.05), 0, s * 0.06], 0.025, 0.025, 0.005, tb(wood, seed + 3, 0.8), 1);
}
function stool(g, h, wood, seed) {
  g.surf(K_WOOD, 0.85);
  g.in(M(0, h - 0.02, 0), () => g.cyl(0.08, 0.08, 0.03, 9, tb(wood, seed), true, true));
  for (let k = 0; k < 3; k++) { const a = k * TAU / 3; g.beamTo([Math.cos(a) * 0.045, h - 0.02, Math.sin(a) * 0.045], [Math.cos(a) * 0.08, 0, Math.sin(a) * 0.08], 0.02, 0.02, 0.004, tb(wood, seed + k, 0.8), 1); }
}
/** a sawhorse: two splayed leg pairs under a beam along X */
function sawhorse(g, L, h, wood, seed) {
  g.surf(K_WOOD, 0.88);
  g.in(M(0, h - 0.03, 0), () => g.beam(L, 0.06, 0.06, 0.01, tb(wood, seed), 2));
  for (const e of [-1, 1]) for (const s of [-1, 1]) g.beamTo([e * (L / 2 - 0.08), h - 0.04, 0], [e * (L / 2 - 0.02), 0, s * 0.16], 0.035, 0.035, 0.006, tb(wood, seed + e + s * 3, 0.85), 1);
}
/** a hewn plank stack along X */
function planks(g, L, n, wood, seed, w = 0.13, t = 0.03) {
  g.surf(K_WOOD, 0.88);
  const rnd = rng(seed);
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / 3), col = i % 3, y = t / 2 + row * (t + 0.004);
    g.in(M((rnd() - 0.5) * 0.05, y, (col - 1) * (w + 0.008), 0, (rnd() - 0.5) * 4, 0), () => g.beam(L * (0.9 + 0.1 * rnd()), t, w, 0.006, tb(wood, seed + i), 2));
  }
}
/** a pile of logs along X: rows of three, two, one */
function logPile(g, L, r, seed, bark = rgb(0x5d4830)) {
  let k = 0;
  for (const [n, row] of [[3, 0], [2, 1], [1, 2]]) for (let i = 0; i < n; i++) {
    const z = (i - (n - 1) / 2) * r * 2.05, y = r + row * r * 1.75;
    logTo(g, [-L / 2, y, z], [L / 2, y, z], r, r * 0.92, seed + k++, { seg: 8, vseg: 3, capB: true, bark });
  }
}
/** a strap-bound chest standing on the local origin, lid on top; a mark painted on the lid if mark */
function chest(g, w, h, d, wood, seed, mark = null) {
  g.surf(K_WOOD, 0.85);
  g.in(M(0, h * 0.4, 0), () => g.cbox(w, h * 0.8, d, 0.015, tb(wood, seed)));
  g.in(M(0, h * 0.88, 0), () => g.cbox(w + 0.01, h * 0.2, d + 0.01, 0.02, tb(wood, seed + 1, 0.9)));
  g.surf(K_PLAIN, 0.5, 0.8);
  for (const x of [-w * 0.3, w * 0.3]) g.in(M(x, h * 0.5, 0), () => g.cbox(0.03, h + 0.012, d + 0.014, 0.004, IRON));
  g.in(M(0, h * 0.72, d / 2 + 0.008), () => g.cbox(0.05, 0.06, 0.012, 0.003, rgb(0x8a7a40)));
  if (mark) { g.surf(K_PLAIN, 0.8); const y = h + 0.008, a = Math.min(w, d) * 0.3, b = a * 0.32; g.flat([[-a, y, -b], [a, y, -b], [a, y, b], [-a, y, b]], mark); g.flat([[-b, y + 0.001, -a], [b, y + 0.001, -a], [b, y + 0.001, a], [-b, y + 0.001, a]], mark); }
}
/** a camp cot along X: two side poles on X legs, the canvas slung between */
function cot(g, L, wood, cloth, seed) {
  const h = 0.24, w = 0.26;
  g.surf(K_WOOD, 0.88);
  for (const s of [-1, 1]) g.in(M(0, h, s * w / 2), () => g.beam(L, 0.03, 0.03, 0.006, tb(wood, seed + s), 2));
  for (const e of [-0.35, 0.35]) for (const s of [-1, 1]) g.beamTo([e * L, h, s * w / 2], [e * L, 0, -s * w / 2], 0.022, 0.022, 0.005, tb(wood, seed + 4, 0.8), 1);
  g.surf(K_CLOTH, 0.95);
  g.sheet(6, 2, (u, v) => [(u - 0.5) * (L - 0.06), h + 0.012 - 0.03 * Math.sin(Math.PI * v) * Math.sin(Math.PI * u), (v - 0.5) * w], canvasTint(cloth, 8));
}
/** a ground fire in a ring of stones, glowing */
function campfire(g, seed) {
  const rnd = rng(seed);
  g.surf(K_STONE, 0.95);
  for (let k = 0; k < 7; k++) { const a = k * TAU / 7 + rnd() * 0.3; g.in(M(Math.cos(a) * 0.16, 0.02, Math.sin(a) * 0.16, rnd() * 30, rnd() * 90, 0), () => g.cbox(0.07, 0.05, 0.06, 0.02, mul(rgb(0x7a766e), 0.7 + 0.4 * rnd()))); }
  for (let k = 0; k < 4; k++) { const a = k * TAU / 4 + 0.4; logTo(g, [Math.cos(a) * 0.15, 0.03, Math.sin(a) * 0.15], [Math.cos(a) * 0.02, 0.07, Math.sin(a) * 0.02], 0.022, 0.02, seed + k, { seg: 6, vseg: 2, capB: true, bark: rgb(0x2a2018) }); }
  g.surf(K_PLAIN, 1, 0, 1.6);
  g.in(M(0, 0.01, 0), () => g.lathe([[0.11, 0], [0.07, 0.04], [0, 0.06]], 8, rgb(0xff7a1a)));
  g.surf(K_PLAIN, 1, 0, 2.4);
  for (let k = 0; k < 3; k++) { const a = k * 2.1; g.in(M(Math.cos(a) * 0.03, 0.04, Math.sin(a) * 0.03), () => g.lathe([[0.035, 0], [0.02, 0.07], [0, 0.14 + 0.04 * k]], 5, rgb(0xffb43a))); }
}

// ---------- the six camp tents (2 x 2, door on +Z; the stables 3 x 2) ----------
function commandTent(g, f) {
  const cream = rgb(0xe4d8b8), cv = canvasTint(cream);
  g.in(M(0, 0, -0.3), () => ridgeTent(g, f, 1.55, 1.15, { wall: 0.62, ridge: 1.42, cv, lining: true, skip: { front: 1 } }));
  // the front stands open under an awning on two poles; its valance is the side's colour
  g.in(M(0, 0, -0.3), () => {
    const z0 = 0.575;
    g.surf(K_CLOTH, 0.96);
    for (const e of [-1, 1]) g.flat([[e * 0.775, -0.03, z0], [e * 0.775, 0.62, z0], [e * 0.3, 0.62, z0], [e * 0.36, -0.03, z0]], cv(e, 0.3, z0));
    g.sheet(14, 3, (u, v) => { const x = lerp(-0.8, 0.8, u); return [x, lerp(0.63, 0.9, 1 - v) - 0.03 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v), lerp(z0, 0.95, v)]; }, (x, y, z) => mul(cv(x, y, z), 0.96));
    g.surf(K_WOOD, 0.9);
    for (const e of [-1, 1]) g.in(M(e * 0.78, 0, 0.95), () => g.cyl(0.022, 0.018, 0.67, 6, woodTint(POLE, e), false, true));
    for (const e of [-1, 1]) rope(g, [[e * 0.78, 0.64, 0.95], [e * 0.86, 0.32, 1.02], [e * 0.92, 0.03, 1.1]], 0.007);
    f.surf(K_CLOTH, 0.92);
    f.sheet(16, 1, (u, v) => { const x = lerp(-0.82, 0.82, u), drop = 0.05 + 0.05 * Math.abs(Math.sin(u * 8 * Math.PI)); return [x, 0.64 - drop * (1 - v), 0.955]; }, greyCloth());
  });
  // the map table under the awning, a stool either side, a lantern
  g.in(M(0.05, 0, 0.62), () => {
    table(g, 0.7, 0.4, 0.42, WOOD, 11);
    g.surf(K_PLAIN, 0.95);
    const y = 0.425, parch = rgb(0xd8c48e);
    g.flat([[-0.26, y, -0.16], [0.24, y, -0.17], [0.27, y, 0.15], [-0.25, y, 0.16]], (x, yy, z) => mul(parch, 0.85 + 0.2 * noise3(x * 20, 1, z * 20)));
    const ink = rgb(0x3a2e22);
    for (const [a, b] of [[[-0.2, -0.1], [0.05, 0.02]], [[0.05, 0.02], [0.2, -0.08]], [[-0.15, 0.1], [0.1, 0.06]]]) g.flat([[a[0], y + 0.002, a[1] - 0.006], [b[0], y + 0.002, b[1] - 0.006], [b[0], y + 0.002, b[1] + 0.006], [a[0], y + 0.002, a[1] + 0.006]], ink);
    g.surf(K_PLAIN, 0.6, 0.3);
    for (const [x, z, c] of [[-0.12, -0.05, 0x3d7bd9], [-0.02, 0.04, 0x3d7bd9], [0.14, -0.02, 0xd9463d], [0.16, 0.09, 0xd9463d]]) g.in(M(x, y, z), () => g.cyl(0.016, 0.012, 0.04, 6, rgb(c), false, true));
    g.in(M(0.2, y, 0.1), () => { g.cyl(0.012, 0.012, 0.06, 6, rgb(0xe8e0c8), false, true); g.surf(K_PLAIN, 1, 0, 2); g.in(M(0, 0.06, 0), () => g.lathe([[0.007, 0], [0, 0.025]], 5, rgb(0xffc060))); });
    g.in(M(-0.3, y, -0.12, 0, 0, 90), () => { g.surf(K_PLAIN, 0.9); g.cyl(0.018, 0.018, 0.16, 7, parch, true, true); });
    g.in(M(-0.5, 0, 0.05), () => stool(g, 0.28, WOOD, 4)); g.in(M(0.52, 0, -0.02), () => stool(g, 0.28, WOOD, 5));
  });
  // the standard: a tall staff by the door with the side's banner, and pennants on both ridge poles
  g.in(M(0.86, 0, 0.82), () => {
    g.surf(K_WOOD, 0.85); g.cyl(0.03, 0.024, 2.05, 7, woodTint(rgb(0x4a3422), 3), false, true);
    g.surf(K_PLAIN, 0.3, 0.9); g.in(M(0, 2.05, 0), () => g.lathe([[0.03, 0], [0.05, 0.04], [0.03, 0.09], [0, 0.17]], 8, rgb(0xd0a838)));
    g.in(M(0, 1.92, 0.03), () => hanging(g, f, 0.42, 0.62, 3));
    g.surf(K_STONE, 0.95); g.in(M(0, 0.04, 0), () => g.cyl(0.09, 0.07, 0.08, 7, rgb(0x6a665e), false, true));
  });
  for (const e of [-1, 1]) g.in(M(e * 0.81, 1.49, -0.3), () => flag(g, f, 0.4, e > 0 ? 0.34 : 0.28, 0.15, true, true));
  g.shade(-0.8, 0, -0.9, 0.8, 0.6, 0.3, 0.25, 0.1, [1, -1]);
}
function barracksTent(g, f) {
  const drab = rgb(0x8f8262), cv = canvasTint(drab, 4);
  g.in(M(0, 0, -0.05), () => {
    ridgeTent(g, f, 1.86, 1.16, { wall: 0.42, ridge: 1.08, cv, skip: { front: 1 } });
    // the front wall rolled up and tied under the eave
    g.surf(K_CLOTH, 0.96);
    g.in(M(0, 0.4, 0.6, 0, 0, 90), () => g.in(M(0, -0.93, 0), () => g.cyl(0.04, 0.04, 1.86, 8, (x, y, z) => mul(drab, 0.75 + 0.2 * noise3(x * 30, y * 3, z * 30)), true, true)));
    for (let i = 0; i < 5; i++) { const x = -0.8 + i * 0.4; rope(g, [[x, 0.43, 0.57], [x, 0.36, 0.66], [x, 0.43, 0.64]], 0.006); }
    // a ground sheet and five bedrolls laid side by side, each blanket in the side's colour, pillow to the back
    g.surf(K_PLAIN, 1);
    g.flat([[-0.9, 0.006, -0.54], [0.9, 0.006, -0.54], [0.9, 0.006, 0.54], [-0.9, 0.006, 0.54]], rgb(0x3e3426));
    const straw = rgb(0xc4a865);
    for (let i = 0; i < 5; i++) {
      const x = -0.72 + i * 0.36, rr = hash1(i, 5);
      g.surf(K_CLOTH, 0.96);
      g.in(M(x, 0.03, -0.02, 0, (rr - 0.5) * 6, 0), () => g.cbox(0.27, 0.045, 0.78, 0.018, canvasTint(straw, 9)));
      g.in(M(x, 0.08, -0.4, 0, 90, 90), () => g.in(M(0, -0.12, 0), () => g.cyl(0.04, 0.04, 0.24, 8, canvasTint(rgb(0xe0d6bc), 9), true, true)));
      f.surf(K_CLOTH, 0.95);
      f.sheet(4, 4, (u, v) => { const xx = (u - 0.5) * 0.29, zz = lerp(-0.26, 0.4, v); return [xx + x, 0.058 + 0.012 * Math.sin(Math.PI * u) - (Math.abs(u - 0.5) > 0.45 ? 0.02 : 0), zz - 0.02]; }, (xx, y, z, nx, ny, nz, u, v) => mul(GREY, (Math.abs(v - 0.2) < 0.05 ? 0.55 : 0.9) * (0.9 + 0.12 * noise3(xx * 20, 1, z * 20))));
    }
    // a rack of spears at the end, a kit chest at the other
    g.surf(K_WOOD, 0.88);
    g.in(M(1.02, 0.5, 0.3, 0, 90, 0), () => g.beam(0.4, 0.03, 0.03, 0.006, woodTint(WOOD, 8), 1));
    for (let k = 0; k < 3; k++) {
      const z = 0.17 + k * 0.12;
      g.surf(K_WOOD, 0.85); g.beamTo([0.98, 0, z], [1.05, 1.15, z + 0.02], 0.018, 0.018, 0.004, woodTint(rgb(0x8a6a44), k), 2);
      g.surf(K_PLAIN, 0.4, 0.9); g.in(M(1.052, 1.15, z + 0.02, 0, 0, -3), () => g.lathe([[0.016, 0], [0.024, 0.04], [0, 0.17]], 4, rgb(0x9aa0a8)));
    }
    g.in(M(-1.0, 0, 0.32), () => chest(g, 0.22, 0.2, 0.32, WOOD, 13));
  });
}
function messTent(g, f) {
  const tan = rgb(0xc8a060), cv = canvasTint(tan, 4);
  g.in(M(-0.05, 0, -0.18), () => {
    fly(g, f, 1.6, 1.2, 0.86, 1.32, cv);
    g.in(M(0, 0, 0), () => table(g, 1.15, 0.34, 0.4, WOOD, 21));
    for (const s of [-1, 1]) g.in(M(0, 0, s * 0.35), () => bench(g, 1.1, 0.25, WOOD, 25 + s));
    // bowls, a loaf and a jug down the table
    g.surf(K_WOOD, 0.8);
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) if ((i + (s > 0)) % 2 === 0) g.in(M(-0.44 + i * 0.22, 0.41, s * 0.08), () => g.lathe([[0.025, 0], [0.042, 0.018], [0.046, 0.032], [0.038, 0.03], [0.02, 0.012]], 8, mul(rgb(0x8a6040), 0.9 + 0.2 * hash1(i, s))));
    g.surf(K_PLAIN, 0.9);
    g.in(M(0.1, 0.41, 0), () => g.lathe([[0.07, 0], [0.075, 0.025], [0.05, 0.05], [0, 0.058]], 9, rgb(0xb07a3a)));
    g.in(M(-0.12, 0.41, -0.02), () => g.lathe([[0.03, 0], [0.04, 0.04], [0.03, 0.09], [0.022, 0.11], [0.028, 0.12]], 8, rgb(0x9a5a36)));
    // barrels of salt meat and water at the back
    g.in(M(-0.6, 0, -0.5), () => barrel(g, 0.13, 0.32, rgb(0x7a5634), 3));
    g.in(M(-0.32, 0, -0.52), () => barrel(g, 0.11, 0.28, rgb(0x6e4c2e), 4));
  });
  // out front: the cooking fire, an iron cauldron on a tripod, and the firewood
  g.in(M(0.42, 0, 0.66), () => {
    campfire(g, 7);
    g.surf(K_WOOD, 0.9);
    for (let k = 0; k < 3; k++) { const a = k * TAU / 3 + 0.3; g.beamTo([Math.cos(a) * 0.28, 0, Math.sin(a) * 0.28], [0, 0.62, 0], 0.022, 0.022, 0.005, woodTint(rgb(0x4a3422), k + 3), 1); }
    g.surf(K_PLAIN, 0.55, 0.75);
    rope(g, [[0, 0.62, 0], [0.004, 0.5, 0], [0, 0.4, 0]], 0.006, [0.05, 0.05, 0.05]);
    g.in(M(0, 0.17, 0), () => g.lathe([[0.03, 0], [0.11, 0.04], [0.14, 0.12], [0.13, 0.2], [0.12, 0.22], [0.13, 0.23]], 12, [0.035, 0.035, 0.038]));
    g.add(new THREE.TorusGeometry(0.13, 0.006, 4, 12, Math.PI).rotateY(Math.PI / 2).translate(0, 0.4, 0), [0.04, 0.04, 0.045]);
    g.surf(K_PLAIN, 0.4, 0, 0.25);
    g.in(M(0, 0.375, 0), () => g.cyl(0.118, 0.118, 0.001, 12, rgb(0x8a6a38), false, true));
    g.in(M(0.3, 0, 0.12, 0, 30, 0), () => logPile(g, 0.36, 0.035, 41));
  });
  g.in(M(-0.78, 0, 0.7), () => chest(g, 0.26, 0.2, 0.2, WOOD, 17));
}
function medicalTent(g, f) {
  const white = rgb(0xf2eee2), cv = canvasTint(white, 4), L = 1.45, D = 1.12, wall = 0.5, ridge = 1.24;
  // a white ridge tent running front to back, its door at the front end, a red cross on both slopes and over the door
  g.in(M(-0.36, 0, -0.1, 0, -90, 0), () => {
    ridgeTent(g, f, L, D, { wall, ridge, cv, door: 'right', lining: true, valance: false });
    g.surf(K_PLAIN, 0.9);
    for (const s of [-1, 1]) {
      // the cross lies on the slope: v across the slope, x along it
      const pt = (x, v) => [x, lerp(wall + 0.01, ridge, v) + 0.012, s * lerp(D / 2 + 0.08, 0, v)];
      const c0 = 0.45, a = 0.17, b = 0.055, va = 0.27, vb = 0.09;
      g.flat([pt(-a, c0 - vb), pt(a, c0 - vb), pt(a, c0 + vb), pt(-a, c0 + vb)], RED);
      g.flat([pt(-b, c0 - va), pt(b, c0 - va), pt(b, c0 + va), pt(-b, c0 + va)], RED);
    }
    const ex = L / 2 + 0.008, cy = lerp(wall, ridge, 0.62);
    g.flat([[ex, cy - 0.035, -0.1], [ex, cy - 0.035, 0.1], [ex, cy + 0.035, 0.1], [ex, cy + 0.035, -0.1]], RED);
    g.flat([[ex + 0.001, cy - 0.1, -0.035], [ex + 0.001, cy - 0.1, 0.035], [ex + 0.001, cy + 0.1, 0.035], [ex + 0.001, cy + 0.1, -0.035]], RED);
    g.in(M(L / 2 + 0.03, ridge + 0.08, 0), () => flag(g, f, 0.36, 0.3, 0.14, false, false));
  });
  // two cots in the open beside it, one with a blanket and a rolled dressing on it; a basin on a stool
  g.in(M(0.6, 0, -0.42, 0, 90, 0), () => cot(g, 0.74, WOOD, rgb(0xe8e2d2), 31));
  g.in(M(0.6, 0, 0.3, 0, 90, 0), () => {
    cot(g, 0.74, WOOD, rgb(0xe8e2d2), 33);
    g.surf(K_CLOTH, 0.95);
    g.sheet(4, 3, (u, v) => [(u - 0.5) * 0.4 + 0.12, 0.27 + 0.02 * Math.sin(Math.PI * v) - (v < 0.08 || v > 0.92 ? 0.05 : 0), (v - 0.5) * 0.32], canvasTint(rgb(0x8a8270), 10));
  });
  g.in(M(0.86, 0, -0.02), () => { stool(g, 0.24, WOOD, 8); g.surf(K_PLAIN, 0.4, 0.8); g.in(M(0, 0.24, 0), () => g.lathe([[0.04, 0], [0.08, 0.03], [0.09, 0.05], [0.085, 0.05]], 10, rgb(0xa8a6a0))); });
  // the supply chest, marked, with a roll of linen on it
  g.in(M(-0.2, 0, 0.78, 0, 8, 0), () => {
    chest(g, 0.42, 0.26, 0.26, rgb(0x8a6a44), 19, RED);
    g.surf(K_CLOTH, 0.95); g.in(M(0.12, 0.31, 0.04, 0, 0, 90), () => g.in(M(0, -0.06, 0), () => g.cyl(0.035, 0.035, 0.12, 8, canvasTint(white, 10), true, true)));
  });
  g.in(M(-0.72, 0, 0.74), () => barrel(g, 0.1, 0.26, rgb(0x7a5634), 6));
}
function carpenterTent(g, f) {
  const oil = rgb(0xa88a5c), cv = canvasTint(oil, 4);
  // a lean-to fly: high at the back, low at the front, the ends open
  const zb = -0.82, zf = 0.12, yb = 1.32, yf = 0.92, X = 0.86;
  g.surf(K_CLOTH, 0.96);
  g.sheet(16, 5, (u, v) => { const x = lerp(-X, X, u), sag = 0.04 * Math.sin(Math.PI * v) * (1 - Math.pow(Math.abs(Math.cos(u * 4 * Math.PI)), 8)); return [x, lerp(yb, yf, v) - sag, lerp(zb, zf, v)]; }, cv);
  g.sheet(12, 2, (u, v) => { const x = lerp(-X, X, u); return [x, v * (yb - 0.02) - 0.03, zb - 0.01 + 0.012 * Math.sin(x * 21)]; }, cv);
  g.surf(K_WOOD, 0.9);
  for (const x of [-X + 0.02, 0, X - 0.02]) { g.in(M(x, 0, zb + 0.02), () => g.cyl(0.025, 0.02, yb + 0.03, 6, woodTint(POLE, x * 9), false, true)); g.in(M(x, 0, zf), () => g.cyl(0.025, 0.02, yf + 0.03, 6, woodTint(POLE, x * 9 + 1), false, true)); }
  g.in(M(0, yf + 0.02, zf), () => g.beam(2 * X + 0.06, 0.035, 0.035, 0.008, woodTint(POLE, 4), 2));
  for (const e of [-1, 1]) rope(g, [[e * X, yf, zf], [e * (X + 0.04), yf * 0.5, zf + 0.12], [e * (X + 0.08), 0.03, zf + 0.24]], 0.007);
  f.surf(K_CLOTH, 0.92);
  f.sheet(16, 1, (u, v) => { const x = lerp(-X - 0.02, X + 0.02, u), drop = 0.05 + 0.05 * Math.abs(Math.sin(u * 9 * Math.PI)); return [x, yf - 0.01 - drop * (1 - v), zf + 0.01]; }, greyCloth());
  // under it the workbench with its tools and a vice, and a rack of saws on the back wall
  g.in(M(-0.1, 0, -0.5), () => {
    g.surf(K_WOOD, 0.85);
    g.in(M(0, 0.46, 0), () => g.cbox(1.2, 0.07, 0.36, 0.012, tb(rgb(0x9a7a50), 3)));
    for (const e of [-1, 1]) for (const s of [-1, 1]) g.in(M(e * 0.52, 0.21, s * 0.13), () => g.cbox(0.06, 0.42, 0.06, 0.01, tb(rgb(0x8a6a44), 5 + e + s)));
    g.in(M(0, 0.12, 0), () => g.cbox(1.0, 0.03, 0.26, 0.006, tb(rgb(0x8a6a44), 7)));
    g.in(M(0.5, 0.52, 0.12), () => g.cbox(0.1, 0.08, 0.1, 0.01, tb(WOOD, 8, 0.8)));
    g.surf(K_PLAIN, 0.5, 0.85);
    g.in(M(0.5, 0.56, 0.12), () => g.cbox(0.02, 0.02, 0.18, 0.004, IRON));
    // a mallet, chisels, a plane on the bench; shavings curled under it
    g.surf(K_WOOD, 0.85);
    g.in(M(-0.3, 0.52, 0.02, 0, 30, 0), () => { g.cbox(0.12, 0.06, 0.06, 0.012, tb(rgb(0x6a4a30), 9)); g.in(M(0.12, 0, 0), () => g.beam(0.16, 0.02, 0.02, 0.004, woodTint(PALE, 2), 1)); });
    g.in(M(0.1, 0.52, -0.05, 0, -10, 0), () => g.cbox(0.2, 0.05, 0.06, 0.01, tb(rgb(0x8a6a44), 10)));
    for (let k = 0; k < 3; k++) g.in(M(-0.05 + k * 0.05, 0.505, 0.1, 0, 80 + k * 6, 0), () => { g.surf(K_WOOD, 0.85); g.beam(0.08, 0.016, 0.016, 0.003, woodTint(PALE, k), 1); g.surf(K_PLAIN, 0.4, 0.9); g.in(M(0.07, 0, 0), () => g.cbox(0.06, 0.006, 0.014, 0.002, rgb(0x9aa0a8))); });
    g.surf(K_PLAIN, 0.9);
    for (let k = 0; k < 9; k++) { const x = -0.5 + hash1(k, 1) * 1.0, z = -0.15 + hash1(k, 2) * 0.4; g.in(M(x, 0.012, z, 0, hash1(k, 3) * 180, 0), () => g.lathe([[0.03, 0], [0.032, 0.008], [0.02, 0.014]], 6, mul(PALE, 1.15), 0, Math.PI * 1.3)); }
  });
  g.surf(K_PLAIN, 0.5, 0.85);
  for (let k = 0; k < 2; k++) g.in(M(-0.5 + k * 0.32, 0.95, zb + 0.04), () => { g.cbox(0.26, 0.09, 0.004, 0.001, rgb(0x9aa0a8)); g.surf(K_WOOD, 0.85); g.in(M(0.15, 0, 0), () => g.cbox(0.06, 0.1, 0.025, 0.008, woodTint(WOOD, k))); g.surf(K_PLAIN, 0.5, 0.85); });
  // in the open front: the sawhorse with a plank across it and the saw in the cut, a plank stack, a chopping block and axe
  g.in(M(0.2, 0, 0.6, 0, 8, 0), () => {
    sawhorse(g, 0.5, 0.36, rgb(0x8a6a44), 51);
    g.in(M(0.1, 0.39, 0, 0, 0, 0), () => { g.surf(K_WOOD, 0.88); g.in(M(0, 0.015, 0), () => g.beam(0.95, 0.03, 0.15, 0.006, tb(PALE, 3), 2)); });
    g.surf(K_PLAIN, 0.5, 0.85);
    g.in(M(0.3, 0.52, 0.0, 0, 0, 62), () => { g.cbox(0.26, 0.08, 0.004, 0.001, rgb(0x9aa0a8)); g.surf(K_WOOD, 0.85); g.in(M(0.15, 0, 0), () => g.cbox(0.06, 0.1, 0.03, 0.008, woodTint(WOOD, 4))); });
  });
  g.in(M(-0.48, 0, 0.62, 0, -6, 0), () => planks(g, 0.9, 7, PALE, 61));
  g.in(M(0.78, 0, 0.14), () => {
    log(g, 0.11, 0.1, 0.26, 71, { seg: 9, vseg: 2, capB: false });
    g.surf(K_WOOD, 0.85); g.beamTo([0.01, 0.25, 0], [0.12, 0.52, 0.1], 0.02, 0.02, 0.004, woodTint(rgb(0x8a6a44), 6), 2);
    g.surf(K_PLAIN, 0.45, 0.85); g.in(M(0.0, 0.27, -0.01, 0, 40, 68), () => g.cbox(0.1, 0.06, 0.012, 0.004, rgb(0x8a9098)));
  });
}
function stables(g, f, L, D) {
  // long and open-sided: a board roof sloping to the front on posts, a hay rack along the back, stall rails
  const X = L / 2 - 0.08, zb = -D / 2 + 0.12, zf = D / 2 - 0.42, yb = 1.42, yf = 1.12;
  g.surf(K_WOOD, 0.88);
  const nb = Math.round(L / 0.16), roof = rgb(0x7a6046);
  for (let i = 0; i < nb; i++) {
    const x = -X - 0.05 + (2 * X + 0.1) * (i + 0.5) / nb;
    g.beamTo([x, yb + 0.03, zb - 0.12], [x, yf + 0.03 - 0.02, zf + 0.12], 0.03, (2 * X + 0.1) / nb - 0.008, 0.006, tb(roof, i, 0.9 + 0.2 * hash1(i, 7)), 2, [0, 0, 1]);
  }
  for (const [z, y] of [[zb, yb], [zf, yf]]) g.in(M(0, y - 0.03, z), () => g.beam(2 * X + 0.12, 0.07, 0.07, 0.012, tb(WOOD, z * 9), 3));
  const posts = [-X, -X / 3, X / 3, X];
  for (const x of posts) for (const [z, y] of [[zb, yb], [zf, yf]]) logTo(g, [x, -0.05, z], [x, y - 0.05, z], 0.045, 0.04, x * 7 + z, { seg: 7, vseg: 3, bark: rgb(0x5a4430) });
  // the hay rack: slatted, leaning out from the back rail, full of hay
  g.surf(K_WOOD, 0.88);
  g.in(M(0, 0.92, zb + 0.22), () => g.beam(2 * X - 0.1, 0.04, 0.04, 0.008, tb(WOOD, 31), 2));
  g.in(M(0, 0.48, zb + 0.04), () => g.beam(2 * X - 0.1, 0.04, 0.04, 0.008, tb(WOOD, 32), 2));
  for (let i = 0; i <= 14; i++) { const x = -X + 0.08 + (2 * X - 0.16) * i / 14; g.beamTo([x, 0.48, zb + 0.04], [x, 0.94, zb + 0.24], 0.018, 0.018, 0.004, tb(PALE, i, 0.8), 1); }
  const hay = rgb(0xc8a850);
  g.surf(K_LEAF, 0.95);
  g.sheet(20, 3, (u, v) => { const x = lerp(-X + 0.06, X - 0.06, u), n = noise3(x * 7, v * 3, 2); return [x, lerp(0.52, 0.98 + 0.05 * n, v), lerp(zb + 0.03, zb + 0.2, v) - 0.03 * Math.sin(Math.PI * v)]; }, (x, y, z) => mul(hay, 0.75 + 0.4 * noise3(x * 18, y * 18, z * 18)));
  // stall rails between the posts and along the front
  g.surf(K_WOOD, 0.88);
  for (const x of posts.slice(1, -1)) for (const y of [0.42, 0.72]) g.beamTo([x, y, zb + 0.05], [x, y, zf], 0.035, 0.035, 0.008, tb(PALE, x * 13 + y, 0.85), 2);
  for (const y of [0.5, 0.82]) g.in(M(0, y, zf + 0.03), () => g.beam(2 * X, 0.04, 0.04, 0.008, tb(PALE, y * 10, 0.85), 3));
  // horse blankets over the rails, in the side's colour
  f.surf(K_CLOTH, 0.94);
  for (const x of [-X * 2 / 3, X * 2 / 3]) f.sheet(5, 6, (u, v) => { const zz = lerp(-0.2, 0.2, v), dn = Math.abs(v - 0.5) * 2; return [x + (u - 0.5) * 0.4, 0.86 - dn * dn * 0.32 + 0.02 * Math.sin(u * 9), zf + 0.03 + zz * 0.55]; }, (xx, y, z, nx, ny, nz, u, v) => mul(GREY, (u < 0.1 || u > 0.9) ? 0.6 : 0.92));
  // straw on the floor, a pair of hay bales, a water trough at the end, a hitching post with a bucket
  g.surf(K_LEAF, 0.97);
  g.flat([[-X, 0.008, zb], [X, 0.008, zb], [X, 0.008, zf + 0.1], [-X, 0.008, zf + 0.1]], (x, y, z) => mul(hay, 0.55 + 0.35 * noise3(x * 9, 1, z * 9)));
  for (const [x, z, r] of [[-X + 0.25, zf + 0.42, 10], [-X + 0.68, zf + 0.46, -14]]) g.in(M(x, 0.13, z, 0, r, 0), () => {
    g.surf(K_LEAF, 0.97); g.cbox(0.38, 0.24, 0.24, 0.05, (xx, y, zz) => mul(hay, 0.75 + 0.4 * noise3(xx * 30, y * 30, zz * 30)));
    g.surf(K_CLOTH, 0.9); for (const e of [-0.1, 0.1]) g.in(M(e, 0, 0), () => g.cbox(0.012, 0.25, 0.25, 0.01, rgb(0x6a5a3a)));
  });
  g.in(M(X - 0.32, 0, zf + 0.45), () => {
    g.surf(K_WOOD, 0.85);
    for (const s of [-1, 1]) g.in(M(0, 0.17, s * 0.12), () => g.cbox(0.6, 0.22, 0.03, 0.008, tb(WOOD, 41 + s)));
    for (const e of [-1, 1]) g.in(M(e * 0.29, 0.17, 0), () => g.cbox(0.03, 0.22, 0.27, 0.008, tb(WOOD, 43 + e)));
    g.in(M(0, 0.07, 0), () => g.cbox(0.6, 0.03, 0.25, 0.008, tb(WOOD, 45)));
    g.surf(K_PLAIN, 0.15, 0.2); g.flat([[-0.27, 0.24, -0.1], [0.27, 0.24, -0.1], [0.27, 0.24, 0.1], [-0.27, 0.24, 0.1]], rgb(0x3a5a64));
  });
  g.in(M(0.1, 0, zf + 0.5), () => { logTo(g, [0, -0.04, 0], [0, 0.72, 0], 0.04, 0.035, 77, { seg: 7, vseg: 2 }); g.surf(K_PLAIN, 0.5, 0.8); g.in(M(0, 0.6, 0), () => g.add(new THREE.TorusGeometry(0.05, 0.008, 4, 10).rotateY(Math.PI / 2).translate(0.045, 0, 0), IRON)); g.in(M(0.16, 0, 0.06), () => barrel(g, 0.08, 0.16, rgb(0x7a5634), 9)); });
  g.in(M(X + 0.02, yb - 0.02, zb, 0, 0, 0), () => flag(g, f, 0.5, 0.36, 0.16));
  g.shade(-X, 0, zb - 0.1, X, 1.2, zf, 0.2, 0.2, [1, -1]);
}

// ---------- the rings of works (face on +Z, looking out from the point) ----------
/** a stake hewn to a point, standing up +Y from the local origin */
function stake(g, r, h, seed, bark, nseg = 7) {
  log(g, r, r * 0.88, h, seed, { seg: nseg, vseg: 3, bark, capT: false, amp: 0.12 });
  g.surf(K_WOOD, 0.85);
  const k = 4 + (seed & 1), rt = r * 0.88, th = 0.18 + 0.1 * hash1(seed, 2), ox = (hash1(seed, 3) - 0.5) * rt * 0.5, oz = (hash1(seed, 4) - 0.5) * rt * 0.5;
  for (let q = 0; q < k; q++) {
    const a0 = (q / k) * TAU, a1 = ((q + 1) / k) * TAU, c = mul(PALE, 0.75 + 0.35 * hash1(seed, q + 5));
    g.flat([[Math.cos(a0) * rt, h - 0.005, Math.sin(a0) * rt], [Math.cos(a1) * rt, h - 0.005, Math.sin(a1) * rt], [ox, h + th, oz]], [mul(c, 0.8), mul(c, 0.8), mul(c, 1.15)]);
  }
}
function earthBank(g, L, z0, z1, hgt, seed) {
  g.surf(K_PLAIN, 1);
  const zc = (z0 + z1) / 2, hz = (z1 - z0) / 2;
  g.sheet(Math.round(L * 5), 6, (u, v) => {
    const x = lerp(-L / 2, L / 2, u), z = lerp(z0, z1, v), e = Math.min(1, (1 - Math.abs(u * 2 - 1)) * L * 3);
    return [x, hgt * Math.pow(Math.max(0, 1 - ((z - zc) / hz) ** 2), 0.8) * (0.7 + 0.5 * noise3(x * 3 + seed, 2, z * 3)) * (0.5 + 0.5 * e) - 0.03, z];
  }, (x, y, z) => mix(mul(rgb(0x5c4a34), 0.75 + 0.5 * noise3(x * 7, 1, z * 7)), rgb(0x55783a), smooth(0.5, 0.75, noise3(x * 2.5 + 4, 3, z * 2.5)) * 0.7));
}
function ringPalisade(g, f, L, D, tier) {
  const rnd = rng(400 + tier), bark = rgb(0x6a5236), sturdy = tier >= 2;
  const n = Math.round(L * (sturdy ? 3.4 : 3)), H0 = [0, 1.3, 1.6, 1.8][tier], R0 = [0, 0.13, 0.15, 0.165][tier];
  earthBank(g, L, -0.5, 0.5, sturdy ? 0.26 : 0.2, tier);
  if (tier >= 3) {
    // a ditch dug out in front, its spoil thrown up into the bank
    g.surf(K_PLAIN, 1);
    g.flat([[-L / 2, 0.004, 0.32], [L / 2, 0.004, 0.32], [L / 2, 0.004, 0.5], [-L / 2, 0.004, 0.5]], rgb(0x2e2418));
  }
  const tops = [];
  for (let i = 0; i < n; i++) {
    const x = -L / 2 + (L * (i + 0.5)) / n, r = (L / n) * 0.48 * (0.9 + 0.15 * rnd()), h = H0 + rnd() * 0.22, zz = 0.02 + (rnd() - 0.5) * 0.04;
    g.in(M(x, -0.12, zz, (rnd() - 0.5) * 4, rnd() * 360, (rnd() - 0.5) * 4), () => stake(g, Math.min(r, R0), h, i * 7 + tier, mul(bark, 0.7 + 0.3 * rnd()), sturdy ? 8 : 7));
    tops.push([x, Math.min(r, R0)]);
  }
  // rails behind, lashed; a sturdier work gets a third rail and iron bands
  const rails = sturdy ? [0.38, 0.86, 1.3] : [0.4, 0.98];
  for (const y of rails) {
    logTo(g, [-L / 2 + 0.03, y, -0.17], [L / 2 - 0.03, y, -0.17], 0.055, 0.05, y * 10 + tier, { seg: 7, vseg: 3, capB: true, bark: mul(bark, 0.6) });
    if (!sturdy) for (const [x, r] of tops) rope(g, [[x - r * 0.8, y - 0.04, -0.22], [x - r, y, 0.02], [x + r, y, 0.02], [x + r * 0.8, y + 0.04, -0.22]], 0.01);
  }
  if (sturdy) { g.surf(K_PLAIN, 0.5, 0.8); for (const y of [0.55, 1.15]) g.in(M(0, y, 0.02), () => g.beam(L - 0.04, 0.035, 0.012, 0.004, IRON, 2)); }
  // raking shores; at tier two and up a fire-step of planks on trestles runs along behind
  const ns = Math.max(1, Math.round(L / 1.5));
  for (let i = 0; i < ns; i++) {
    const x = -L / 2 + (L * (i + 0.5)) / ns;
    logTo(g, [x + 0.12, -0.1, -0.48], [x + 0.12, 0.96, -0.2], 0.05, 0.042, i + 30 + tier, { seg: 7, vseg: 3, capB: true, bark: mul(bark, 0.6) });
  }
  if (sturdy) {
    g.surf(K_WOOD, 0.88);
    g.in(M(0, 0.5, -0.36), () => g.beam(L - 0.1, 0.035, 0.2, 0.008, tb(PALE, 3 + tier, 0.9), 4));
    for (let i = 0; i <= Math.round(L); i++) { const x = -L / 2 + 0.1 + (L - 0.2) * i / Math.round(L); g.in(M(x, 0.24, -0.36), () => g.cbox(0.05, 0.5, 0.18, 0.01, tb(WOOD, i + 50))); }
  }
  if (tier >= 3) {
    // abatis: sharpened stakes driven in slanting out over the ditch, and the side's pennons on the posts
    for (let i = 0; i < Math.round(L * 2); i++) {
      const x = -L / 2 + 0.2 + (L - 0.4) * (i + 0.5) / Math.round(L * 2);
      g.in(M(x, 0, 0.3, 50 + rnd() * 10, 0, (rnd() - 0.5) * 16), () => stake(g, 0.035, 0.55, 90 + i, mul(bark, 0.8), 5));
    }
    for (const e of [-1, 1]) g.in(M(e * (L / 2 - 0.3), 0, -0.3), () => flag(g, f, 2.05, 0.4, 0.17));
  } else if (sturdy) g.in(M(L / 2 - 0.3, 0, -0.3), () => flag(g, f, 1.9, 0.34, 0.15));
}
/** one sandbag (a chamfered pillow), standing on the local origin, laid along X */
function bag(g, len, col, seed) {
  g.surf(K_CLOTH, 0.97);
  const c = mul(col, 0.82 + 0.3 * hash1(seed, 1));
  g.in(M(0, 0.07, 0), () => g.cbox(len, 0.13, 0.2, 0.05, (x, y, z) => mul(c, 0.86 + 0.2 * noise3(x * 25 + seed, y * 25, z * 25))));
}
function ringSandbags(g, f, L, D, tier) {
  const col = rgb(0xc2ad84), rnd = rng(500 + tier), courses = tier + 2, bl = 0.34;
  earthBank(g, L, -0.5, 0.5, 0.12, tier + 3);
  // each course breaks joint with the one below and steps back a little from the face
  for (let c = 0; c < courses; c++) {
    const n = Math.floor((L - 0.1) / bl) - (c % 2), rows = c < courses - 1 ? 2 : 1;
    for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) {
      const x = -((n - 1) / 2) * bl + i * bl + (rnd() - 0.5) * 0.02, z = 0.15 - c * 0.04 - r * 0.22 + (rows === 1 ? -0.1 : 0);
      g.in(M(x, c * 0.125 - 0.02, z, (rnd() - 0.5) * 4, (rnd() - 0.5) * 7, (rnd() - 0.5) * 4), () => bag(g, bl - 0.02, mix(col, rgb(0x9a8660), rnd() * 0.5), c * 40 + r * 20 + i));
    }
  }
  if (tier >= 2) {
    // gabions: wicker baskets rammed with earth, one at each end
    for (const e of [-1, 1]) g.in(M(e * (L / 2 - 0.2), 0, -0.05), () => {
      g.surf(K_WOOD, 0.95);
      g.cyl(0.19, 0.19, 0.62, 12, (x, y, z) => mul(rgb(0x8a6a40), (Math.floor(y * 30) % 2 ? 0.7 : 1.05) * (0.85 + 0.25 * noise3(x * 20, y * 20, z * 20))), false, false);
      g.surf(K_PLAIN, 1); g.in(M(0, 0.6, 0), () => g.cyl(0.18, 0.15, 0.04, 10, rgb(0x5c4a34), false, true));
    });
  }
  if (tier >= 3) {
    // a timber revetment behind, a head-log over the crest, and a pennon
    g.surf(K_WOOD, 0.88);
    for (let k = 0; k < 3; k++) g.in(M(0, 0.12 + k * 0.16, -0.36), () => g.beam(L - 0.5, 0.15, 0.05, 0.01, tb(PALE, k + 70, 0.85), 3));
    for (const e of [-1, 0, 1]) g.in(M(e * (L / 2 - 0.45), 0.25, -0.4), () => g.cbox(0.06, 0.6, 0.06, 0.01, tb(WOOD, e + 80)));
    logTo(g, [-L / 2 + 0.4, courses * 0.125 + 0.04, -0.1], [L / 2 - 0.4, courses * 0.125 + 0.04, -0.1], 0.06, 0.055, 88, { seg: 8, vseg: 3, capB: true });
    g.in(M(L / 2 - 0.2, 0.62, -0.05), () => flag(g, f, 0.9, 0.3, 0.13));
  }
}
function ringWatchtower(g, f, tier) {
  const deck = 2 * LEVEL_H, bark = rgb(0x5e4630), wood = rgb(0x9c7a4c), rnd = rng(600 + tier);
  const fb = 0.82, ft = 0.66, r = tier >= 3 ? 0.075 : 0.065;
  // four raking legs, braced in an X on every face
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) logTo(g, [sx * fb, -0.1, sz * fb], [sx * ft, deck + (tier >= 3 ? 1.08 : 0.55), sz * ft], r, r * 0.85, sx * 3 + sz, { seg: 8, vseg: 4, bark });
  for (let s = 0; s < 4; s++) {
    const ang = s * 90;
    g.in(M(0, 0, 0, 0, ang, 0), () => {
      const z = (lerp(fb, ft, 0.45) + 0.02);
      for (const [y0, y1] of [[0.15, deck * 0.52], [deck * 0.52, deck - 0.1]]) {
        const w0 = lerp(fb, ft, y0 / deck), w1 = lerp(fb, ft, y1 / deck);
        logTo(g, [-w0, y0, lerp(fb, ft, y0 / deck) + 0.04], [w1, y1, lerp(fb, ft, y1 / deck) + 0.04], 0.03, 0.028, s * 5 + y0, { seg: 6, vseg: 2, capB: true, bark: mul(bark, 0.8) });
        if (tier >= 3 || y0 < 0.5) logTo(g, [w0, y0, lerp(fb, ft, y0 / deck) + 0.04], [-w1, y1, lerp(fb, ft, y1 / deck) + 0.04], 0.03, 0.028, s * 5 + y0 + 1, { seg: 6, vseg: 2, capB: true, bark: mul(bark, 0.8) });
      }
      void z;
    });
  }
  // the platform: joists and planks, a breastwork of planks round it, open at the ladder head
  g.surf(K_WOOD, 0.88);
  for (const z of [-0.5, 0, 0.5]) g.in(M(0, deck - 0.09, z), () => g.beam(1.5, 0.08, 0.08, 0.012, tb(wood, z * 9 + 1, 0.8), 2));
  const np = 10;
  for (let i = 0; i < np; i++) g.in(M(0, deck - 0.025, -0.78 + 1.56 * (i + 0.5) / np), () => g.beam(1.62, 0.04, 1.56 / np - 0.008, 0.006, tb(wood, i + 10), 2));
  const bh = tier >= 3 ? 0.62 : 0.5;
  for (let s = 0; s < 4; s++) g.in(M(0, 0, 0, 0, s * 90, 0), () => {
    const nb = 9;
    for (let i = 0; i < nb; i++) {
      const x = -0.8 + 1.6 * (i + 0.5) / nb;
      if (s === 2 && Math.abs(x) < 0.26) continue; // the ladder comes up at the back
      g.in(M(x, deck + bh / 2, 0.8), () => g.cbox(1.6 / nb - 0.012, bh + (hash1(i, s) - 0.5) * 0.06, 0.035, 0.008, tb(wood, s * 20 + i, 0.9)));
    }
    g.in(M(0, deck + bh - 0.04, 0.83), () => g.beam(1.66, 0.05, 0.05, 0.01, tb(wood, s + 40, 0.75), 2));
  });
  ladder(g, [0, 0, -1.02], [0, deck + 0.05, -0.8], 0.36, 0.25, rgb(0x8a6a44), 7);
  if (tier >= 3) {
    // a pitched roof of boards on the corner posts, and the side's pennant from its peak
    const ry = deck + 1.08, apex = ry + 0.55;
    g.surf(K_WOOD, 0.9);
    for (let s = 0; s < 4; s++) g.in(M(0, 0, 0, 0, s * 90, 0), () => {
      for (let i = 0; i < 6; i++) { const t0 = i / 6; g.flat([[lerp(-0.92, 0, t0), ry - 0.05 + 0.55 * t0, lerp(0.92, 0, t0)], [lerp(0.92, 0, t0), ry - 0.05 + 0.55 * t0, lerp(0.92, 0, t0)], [lerp(0.92, 0, t0 + 1 / 6), ry - 0.05 + 0.55 * (t0 + 1 / 6), lerp(0.92, 0, t0 + 1 / 6)], [lerp(-0.92, 0, t0 + 1 / 6), ry - 0.05 + 0.55 * (t0 + 1 / 6), lerp(0.92, 0, t0 + 1 / 6)]], mul(rgb(0x6e5438), 0.8 + 0.3 * hash1(i, s))); }
      g.in(M(0, ry - 0.05, 0.92), () => g.beam(1.9, 0.05, 0.05, 0.01, tb(wood, s + 60, 0.7), 2));
    });
    g.in(M(0, apex - 0.02, 0), () => flag(g, f, 0.6, 0.44, 0.18));
  } else g.in(M(ft - 0.02, deck + 0.55, ft - 0.02), () => flag(g, f, 0.75, 0.4, 0.16));
  // a bundle of javelins and a water butt on the deck
  g.in(M(-0.5, deck, 0.45), () => barrel(g, 0.1, 0.24, rgb(0x7a5634), 3));
  void rnd;
}
function ringGate(g, f, L, D, tier) {
  const bark = rgb(0x5e4630), wood = rgb(0x8a6a44), gap = 1.9, px = gap / 2 + 0.28, H = 2.3;
  earthBank(g, L, -0.9, 0.9, 0.12, 9);
  g.surf(K_PLAIN, 1);
  g.flat([[-gap / 2, 0.006, -D / 2], [gap / 2, 0.006, -D / 2], [gap / 2, 0.006, D / 2], [-gap / 2, 0.006, D / 2]], (x, y, z) => mul(rgb(0x6a5638), 0.7 + 0.4 * noise3(x * 6, 1, z * 6)));
  // two gate posts, each a square of four trunks, joined over the way by a fighting stage
  for (const e of [-1, 1]) {
    for (const ox of [-0.2, 0.2]) for (const oz of [-0.22, 0.22]) g.in(M(e * px + ox, -0.1, oz), () => stake(g, 0.1, H + (oz > 0 ? 0.25 : 0.1), 20 + ox * 10 + oz * 10 + e, bark, 8));
    g.surf(K_WOOD, 0.88);
    for (const y of [0.5, 1.2]) g.in(M(e * px, y, 0.31), () => g.beam(0.55, 0.12, 0.04, 0.01, tb(wood, y * 10 + e), 2));
    // palisade stubs out to the ends of the footprint
    const x0 = e * (px + 0.3), x1 = e * (L / 2 - 0.05), n = 3;
    for (let i = 0; i < n; i++) g.in(M(lerp(x0, x1, (i + 0.5) / n), -0.12, 0.05), () => stake(g, 0.12, 1.55 + hash1(i, e) * 0.2, 40 + i + e * 5, mul(bark, 0.85), 7));
    logTo(g, [x0, 0.8, -0.12], [x1, 0.8, -0.12], 0.05, 0.045, 50 + e, { seg: 7, vseg: 2, capB: true, bark: mul(bark, 0.6) });
  }
  const sy = 1.85;
  g.surf(K_WOOD, 0.88);
  for (const z of [-0.26, 0.26]) logTo(g, [-px - 0.32, sy, z], [px + 0.32, sy, z], 0.07, 0.065, z * 10 + 3, { seg: 8, vseg: 4, capB: true, bark });
  for (let i = 0; i < 12; i++) { const x = -px - 0.28 + (2 * px + 0.56) * (i + 0.5) / 12; g.in(M(x, sy + 0.09, 0), () => g.cbox((2 * px + 0.56) / 12 - 0.01, 0.04, 0.7, 0.008, tb(wood, i + 60))); }
  for (let i = 0; i < 14; i++) { const x = -px - 0.28 + (2 * px + 0.56) * (i + 0.5) / 14; g.in(M(x, sy + 0.38, 0.33), () => g.cbox((2 * px + 0.56) / 14 - 0.012, 0.56, 0.04, 0.008, tb(wood, i + 80, 0.9))); }
  // the two leaves of the gate, swung back inward
  for (const e of [-1, 1]) g.in(M(e * (gap / 2 - 0.02), 0, -0.25, 0, e * -78, 0), () => {
    const lw = gap / 2 - 0.04;
    g.surf(K_WOOD, 0.88);
    for (let i = 0; i < 5; i++) g.in(M(-e * (lw * (i + 0.5) / 5), 0.78, 0), () => g.cbox(lw / 5 - 0.012, 1.5 + (i % 2) * 0.04, 0.06, 0.012, tb(wood, i + e * 7 + 90)));
    for (const y of [0.3, 1.25]) g.in(M(-e * lw / 2, y, 0.045), () => g.beam(lw, 0.1, 0.04, 0.01, tb(wood, y * 7 + e, 0.8), 1));
    g.beamTo([-e * 0.05, 0.35, 0.05], [-e * (lw - 0.05), 1.2, 0.05], 0.08, 0.035, 0.01, tb(wood, 99 + e, 0.8), 1, [0, 0, 1]);
    g.surf(K_PLAIN, 0.5, 0.8);
    for (const y of [0.3, 1.25]) g.in(M(-e * 0.14, y, 0.07), () => g.cbox(0.26, 0.04, 0.01, 0.003, IRON));
  });
  // the side's banner hangs over the way; pennants fly from both posts
  g.in(M(0, sy - 0.04, 0.35), () => hanging(g, f, 0.6, 0.62, 5));
  for (const e of [-1, 1]) g.in(M(e * (px + 0.2), H + 0.35, 0.22), () => flag(g, f, 0.6, 0.42, 0.17));
  void tier;
}
function siegeYard(g, f) {
  // a pile of trunks, a stack of squared timber, and a ram's frame half raised on its rails
  g.in(M(-0.3, 0, -0.62), () => logPile(g, 1.2, 0.09, 11));
  g.surf(K_WOOD, 0.88);
  for (let r = 0; r < 3; r++) for (let i = 0; i < 3 - (r > 1); i++) g.in(M(0.62 + (i - 1) * 0.14 + r * 0.03, 0.06 + r * 0.115, 0.15, 0, 90, 0), () => g.beam(1.1, 0.11, 0.12, 0.012, tb(PALE, r * 3 + i), 2));
  g.in(M(-0.25, 0, 0.3), () => {
    for (const z of [-0.26, 0.26]) g.in(M(0, 0.06, z), () => g.beam(1.1, 0.1, 0.1, 0.015, tb(WOOD, z * 9 + 2), 2));
    for (const x of [-0.42, 0, 0.42]) g.in(M(x, 0.06, 0, 0, 90, 0), () => g.beam(0.64, 0.08, 0.08, 0.012, tb(WOOD, x * 9 + 3), 1));
    // one A-frame up, the other lying ready; the ridge pole not yet in
    for (const s of [-1, 1]) g.beamTo([-0.42, 0.1, s * 0.26], [-0.42, 0.95, 0], 0.08, 0.08, 0.012, tb(PALE, s + 10), 2);
    g.beamTo([-0.42, 0.45, -0.18], [-0.42, 0.45, 0.18], 0.06, 0.06, 0.01, tb(PALE, 12), 1);
    for (const s of [-1, 1]) g.beamTo([0.1, 0.14, s * 0.18], [0.7, 0.18, s * 0.06], 0.08, 0.08, 0.012, tb(PALE, s + 14), 2);
    g.beamTo([-0.42, 0.95, 0], [0.25, 0.12, 0.02], 0.09, 0.09, 0.014, tb(PALE, 16), 2);
    rope(g, [[-0.42, 0.95, 0.04], [-0.3, 0.6, 0.18], [-0.1, 0.25, 0.3], [0.05, 0.03, 0.4]], 0.01);
    g.surf(K_PLAIN, 0.5, 0.8);
    for (const s of [-1, 1]) g.in(M(-0.42, 0.45, s * 0.2), () => g.cbox(0.09, 0.09, 0.02, 0.004, IRON));
  });
  // a wheel leant against the timber, a sawhorse, the yard's pennant
  g.in(M(0.86, 0.32, -0.4, 0, 90, 12), () => wheel(g, 0.3, rgb(0x7a5a3a)));
  g.in(M(0.55, 0, 0.75, 0, 15, 0), () => sawhorse(g, 0.45, 0.3, rgb(0x8a6a44), 21));
  g.in(M(-0.88, 0, 0.82), () => flag(g, f, 1.1, 0.34, 0.15));
}

// ---------- what the camp's structure kinds are drawn with (models.js REG.STRUCT) ----------
// (globalThis.__campTier lets the model viewer, which passes no placement, preview a tier)
const tierOf = (place, dflt) => Math.max(1, Math.min(3, (place && place.tier) || globalThis.__campTier || dflt));
const tent = (name, make) => (def, w, h, place) => made(`camp:${name}`, faceIn(place), place, make);
export const structures = {
  commandTent: tent('command', commandTent),
  barracksTent: tent('barracks', barracksTent),
  messTent: tent('mess', messTent),
  medicalTent: tent('medical', medicalTent),
  carpenterTent: tent('carpenter', carpenterTent),
  stables: (def, w, h, place) => { const L = Math.max(w, h), D = Math.min(w, h); return made(`camp:stables:${L}x${D}`, lie(w, h, place, true), place, (g, f) => stables(g, f, L, D)); },
  ringPalisade: (def, w, h, place) => { const L = Math.max(w, h), D = Math.min(w, h), t = tierOf(place, 1); return made(`ring:palisade:${L}x${D}:${t}`, lie(w, h, place), place, (g, f) => ringPalisade(g, f, L, D, t)); },
  ringSandbags: (def, w, h, place) => { const L = Math.max(w, h), D = Math.min(w, h), t = tierOf(place, 1); return made(`ring:sandbags:${L}x${D}:${t}`, lie(w, h, place), place, (g, f) => ringSandbags(g, f, L, D, t)); },
  ringWatchtower: (def, w, h, place) => { const t = tierOf(place, 2); return made(`ring:tower:${t}`, faceIn(place) + Math.PI, place, (g, f) => ringWatchtower(g, f, t)); },
  ringGate: (def, w, h, place) => { const L = Math.max(w, h), D = Math.min(w, h), t = tierOf(place, 3); return made(`ring:gate:${L}x${D}:${t}`, lie(w, h, place), place, (g, f) => ringGate(g, f, L, D, t)); },
  siegeYard: (def, w, h, place) => made('camp:siegeYard', faceIn(place), place, siegeYard),
};
