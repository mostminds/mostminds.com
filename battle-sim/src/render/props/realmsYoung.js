// Landmark buildings of the younger peoples and the three cults: fourteen showpieces, two for each of seven realms.
//
//   structures[def.model](def, w, h, place) -> Mesh centred on its footprint, resting on y = 0
//       windsworn    windsworn_perchSpire windsworn_sunVane              emberhollow  emberhollow_annealingKiln emberhollow_ventPillar
//       nettlewick   nettlewick_boughHall nettlewick_gliderMast          brinevigil   brinevigil_wardBeacon brinevigil_riftSeal
//       concordat    concordat_highTribunal concordat_statuteStele       sundering    sundering_brokenAltar sundering_crownPyre
//       equinox      equinox_evenHenge equinox_scaleTree
//
// Built like realmsFringe.js and with the same construction kit (repeated here because that module keeps it private):
// everything is emitted into one vertex-coloured geometry for the shared sculpt material, built once per model and
// detail preset; every placement shares it (a piece placed turned shares a turned copy). Haze and leaking light that
// should read as soft and see-through go into a second geometry drawn with a translucent copy of the material, hung
// on the main mesh as a child that casts no shadow. Segment counts scale with the detail preset (nq), so the far
// presets are steeply cheaper. Nothing is built at module load and nothing here calls Math.random(): every shape is
// seeded. Fronts face +Z. Every design here is our own.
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
const BONE = rgb(0xd9d0b4), BONE_OLD = rgb(0xa89a78), GOLD = rgb(0xe0aa2e), BRASS = rgb(0xb8862e), RUST = rgb(0x8a4520), SOOT = rgb(0x1a1a1e);
const EMBER = [1.0, 0.3, 0.03], GHOST = [0.22, 1.0, 0.12], FROST = [0.2, 0.62, 1.0], DRAKE = [1.0, 0.42, 0.04];
const geoCache = new Map();
/** a geometry built once per detail preset */
function geoOnce(key, make) { const k = `${key}|${getDetail()}`; if (!geoCache.has(k)) geoCache.set(k, make()); return geoCache.get(k); }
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
/** wall: a staring eye, lidded, its iris alight */
function eyeball(g, s, iris, o = {}) {
  g.surf(K_PLAIN, 0.3, 0, 0.25); g.in(M(0, 0, 0.02), () => g.add(new THREE.SphereGeometry(0.14 * s, nq(12), nq(8)).scale(1.25, 0.8, 0.6), (x, y, z) => (Math.hypot(x, y) < 0.02 * s && z > 0 ? [0.01, 0.01, 0.01] : Math.hypot(x, y) < 0.075 * s && z > 0 ? iris : mix([0.85, 0.8, 0.7], [0.6, 0.15, 0.1], smooth(0.08, 0.2, Math.hypot(x, y) / s)))));
  g.surf(K_PLAIN, 0.1, 0, 1.6); g.in(M(0, 0, 0.1 * s), () => g.add(new THREE.TorusGeometry(0.05 * s, 0.018 * s, 4, 10), iris));
  g.surf(K_PLAIN, 0.6, o.lidMetal ?? 0.7);
  for (const e of [-1, 1]) g.tube([[-0.2 * s, 0, 0.02], [-0.1 * s, e * 0.1 * s, 0.07 * s], [0.1 * s, e * 0.1 * s, 0.07 * s], [0.2 * s, 0, 0.02]], 0.022 * s, 5, o.lid || BRASS);
}
/** wall: a crust of barnacles and a hank of weed */
function seaCrust(g, s, seed = 0) {
  const rnd = rng(seed * 17 + 5);
  g.surf(K_PLAIN, 0.9);
  for (let i = 0; i < 9; i++) { const x = (rnd() - 0.5) * 0.5 * s, y = (rnd() - 0.5) * 0.4 * s, r = (0.018 + 0.024 * rnd()) * s; g.in(M(x, y, 0.01, 90, 0, 0), () => g.lathe([[r, 0], [r * 0.6, r * 0.9], [r * 0.35, r * 0.9], [r * 0.3, r * 0.3]], 6, mul([0.4, 0.41, 0.36], 0.7 + 0.5 * rnd()))); }
  g.surf(K_CLOTH, 0.7);
  for (let i = 0; i < 3; i++) g.in(M((i - 1) * 0.14 * s, -0.1 * s, 0.03), () => g.sheet(2, 6, (u, v) => [(u - 0.5) * 0.07 * s + 0.04 * s * Math.sin(v * 5 + i * 2), -v * (0.5 + 0.3 * rnd()) * s, 0.02 * Math.sin(v * 7 + i)], (x, y, z, nx, ny, nz, u, v) => mul([0.12, 0.3, 0.16], 0.7 + 0.6 * v)));
}
/** top: a standing stone h high: o.col, o.flat (slab), o.lean */
function megalith(g, h, r, seed = 0, o = {}) {
  g.surf(K_STONE, 0.96);
  const col = rockCol(o.col || rgb(0x7d8078), seed, o.moss ?? 0.6, 6);
  limb(g, [[0, -0.12, 0], [0.03 * h, h * 0.35, 0.02 * h], [(o.lean || 0) * h * 0.5, h * 0.75, 0], [(o.lean || 0) * h, h, 0]], [r * 1.1, r, r * 0.86, r * 0.5], { nu: nq(12), nv: nq(10), amp: 0.13, seed, nf: 2.2, sq: o.sq ?? 0.5, flat: o.flat || [1, 0.6], col: o.paint ? (x, y, z, nx, ny, nz, u, v) => o.paint(x, y, z, col(x, y, z, nx, ny), u, v) : col, capB: true });
}
/** top: a tapering obelisk with a capped point */
function obeliskOn(g, h, r, col, cap, o = {}) {
  g.surf(K_STONE, 0.85);
  g.in(M(0, 0, 0, 0, 45, 0), () => { g.lathe([[r * 1.5, -0.05], [r * 1.5, 0.08], [r * 1.05, 0.1], [r * 0.72, h * 0.86]], 4, col); g.surf(K_PLAIN, 0.3, o.capMetal ?? 0.9, o.capGlow || 0); g.lathe([[r * 0.72, h * 0.86], [0, h]], 4, cap); });
}
/** top: a column h high: a drum base, a shaft (plain or painted in bands) and a spreading capital */
function columnOn(g, h, r, col, cap, o = {}) {
  g.surf(K_STONE, 0.85);
  const sh = [[r * 1.4, -0.03], [r * 1.4, 0.05], [r * 1.05, 0.08]], ns = Math.max(1, Math.round((h - r * 1.6 - 0.1) / 0.11));
  for (let i = 0; i <= ns; i++) sh.push([lerp(r, r * 0.9, i / ns), lerp(0.1, h - r * 1.6, i / ns)]);
  g.lathe(sh, nq(10), col);
  g.surf(K_STONE, 0.8, o.capMetal || 0);
  g.lathe([[r * 0.9, h - r * 1.6], [r * 1.0, h - r * 1.2], [r * 1.5, h - r * 0.4], [r * 1.6, h - r * 0.1], [r * 1.6, h], [0, h]], nq(10), cap);
}
/** wall: the outline of an arch standing on the origin: shape 'point' | 'horse' | 'round' | 'ogee'; fill paints the opening */
function archFrame(g, w, h, shape, col, o = {}) {
  const pts = [], n = 12, sp = h - (shape === 'horse' ? w * 0.56 : shape === 'point' || shape === 'ogee' ? w * 0.8 : w * 0.5);
  pts.push([-w / 2, 0], [-w / 2, sp]);
  for (let i = 1; i < n; i++) { const t = i / n; let x, y;
    if (shape === 'horse') { const a = Math.PI * (1.18 - t * 1.36); x = Math.cos(a) * w * 0.56; y = sp + w * 0.1 + Math.sin(a) * w * 0.56; }
    else if (shape === 'point') { const e = t < 0.5 ? -1 : 1, q = t < 0.5 ? t * 2 : (1 - t) * 2; x = e * (w / 2) * (1 - q * q); y = sp + w * 0.8 * Math.sin(q * Math.PI / 2); }
    else if (shape === 'ogee') { const e = t < 0.5 ? -1 : 1, q = t < 0.5 ? t * 2 : (1 - t) * 2; x = e * (w / 2) * (1 - q) * (1 + 0.25 * Math.sin(q * Math.PI)); y = sp + w * 0.8 * (q * q * (3 - 2 * q)); }
    else { const a = Math.PI * (1 - t); x = Math.cos(a) * w / 2; y = sp + Math.sin(a) * w / 2; }
    pts.push([x, y]); }
  pts.push([w / 2, sp], [w / 2, 0]);
  if (o.fill) { g.surf(K_PLAIN, o.fillRough ?? 0.5, 0, o.fillGlow || 0); g.in(M(0, 0, 0.008), () => g.poly(pts.map((p) => [p[0], p[1], 0]), 0, 0, 1, o.fill)); }
  g.surf(o.kind ?? K_STONE, o.rough ?? 0.85, o.metal || 0);
  g.tube(pts.map((p) => [p[0], p[1], 0.02]), o.t || 0.035, 5, typeof col === 'function' ? col : (x, y, z, nx, ny, nz, t) => (o.stripe && Math.floor(t * 14) % 2 ? o.stripe : col), true);
}
/** wall: a small figure standing in a niche */
function nicheFigure(g, s, col, o = {}) {
  g.surf(K_PLAIN, 1); g.poly([[-0.1 * s, -0.16 * s, 0.004], [0.1 * s, -0.16 * s, 0.004], [0.1 * s, 0.12 * s, 0.004], [0, 0.22 * s, 0.004], [-0.1 * s, 0.12 * s, 0.004]], 0, 0, 1, o.back || [0.12, 0.06, 0.04]);
  g.surf(K_STONE, 0.8, o.metal || 0);
  g.in(M(0, -0.16 * s, 0.03), () => { g.lathe([[0.06, 0], [0.07, 0.03], [0.035, 0.09], [0.05, 0.16], [0.055, 0.22], [0.03, 0.25]].map(([r, y]) => [r * s, y * s]), 6, col); g.in(M(0, 0.29 * s, 0), () => g.add(new THREE.IcosahedronGeometry(0.04 * s, 0), col)); });
  g.surf(K_STONE, 0.85); g.in(M(0, -0.18 * s, 0.03), () => g.cbox(0.26 * s, 0.04 * s, 0.07, 0.008, o.sill || col));
}
/** top: a glass-and-brass lamp or reactor vessel alight inside */
function vessel(g, s, glowCol, o = {}) {
  const m = o.metalCol || BRASS;
  g.surf(K_PLAIN, 0.4, 0.85); g.lathe([[0.1, 0], [0.12, 0.03], [0.09, 0.07]].map(([r, y]) => [r * s, y * s]), nq(8), m);
  g.surf(K_PLAIN, 0.15, 0, o.glow ?? 0.95); g.lathe([[0.08, 0.07], [0.1, 0.16], [0.1, 0.34], [0.08, 0.43]].map(([r, y]) => [r * s, y * s]), nq(8), (x, y, z) => mul(glowCol, 0.7 + 0.5 * noise3(x * 30, y * 30, z * 30)));
  g.surf(K_PLAIN, 0.4, 0.85); g.lathe([[0.09, 0.43], [0.12, 0.46], [0.06, 0.52], [0.03, 0.6], [0, 0.62]].map(([r, y]) => [r * s, y * s]), nq(8), m);
  for (let i = 0; i < 3; i++) g.in(M(Math.cos(i * 2.09) * 0.1 * s, 0.25 * s, Math.sin(i * 2.09) * 0.1 * s), () => g.cbox(0.014 * s, 0.38 * s, 0.014 * s, 0.003, m));
}
/** top: crossed gable beams ending in beast heads (set across local X at a ridge end) */
function crossedBeams(g, s, col, o = {}) {
  const tc = woodTint(col, 5);
  for (const e of [-1, 1]) g.in(M(0, 0, 0, 0, 0, e * 32), () => {
    g.surf(K_WOOD, 0.88); g.in(M(0, 0.25 * s, 0, 0, 0, 90), () => g.beam(1.1 * s, 0.07 * s, 0.06 * s, 0.01, tc, 2));
    g.in(M(0, 0.8 * s, 0), () => horn(g, [[0, -0.05 * s, 0], [e * -0.03 * s, 0.12 * s, 0], [e * -0.16 * s, 0.24 * s, 0], [e * -0.3 * s, 0.22 * s, 0], [e * -0.36 * s, 0.14 * s, 0]], 0.05 * s, o.head || mul(col, 1.3), mul(col, 0.8), { rings: 18, nu: 6, nv: 10, rough: 0.8 }));
  });
}
/** top: a rack of poles hung with bones and scraps of hide */
function boneRack(g, w, h, seed = 0) {
  for (const e of [-1, 1]) g.in(M(e * w / 2, 0, 0, 0, 0, e * -5), () => stake(g, 0.03, h, seed + e, rgb(0x5a4630)));
  logTo(g, [-w / 2 - 0.06, h * 0.88, 0], [w / 2 + 0.06, h * 0.9, 0], 0.022, 0.02, seed + 3, { seg: 6, capB: true });
  const n = Math.max(2, Math.round(w / 0.16));
  for (let i = 0; i < n; i++) { const x = -w / 2 + (w * (i + 0.5)) / n, l = h * (0.25 + 0.3 * hash1(i, seed)); if (i % 3 === 1) { g.in(M(x, h * 0.88, 0.01), () => rag(g, 0.13, l, rgb(0x8a6a48), seed + i, 0.5)); } else bone(g, [x, h * 0.86, 0.01], [x + 0.02, h * 0.86 - l, 0.02], 0.016, seed + i); }
}
/** a daub of paint in the shape of a row of teeth, on a wall */
function teethGlyph(g, w, s, col, n = 5) {
  g.surf(K_PLAIN, 0.9);
  for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * (w / n), up = i % 2 === 0; g.in(M(x, 0, 0.012 + 0.002 * i), () => g.poly(up ? [[-w / n * 0.5, -0.02 * s, 0], [w / n * 0.5, -0.02 * s, 0], [0.01 * s, 0.2 * s, 0]] : [[-w / n * 0.5, 0.2 * s, 0], [w / n * 0.5, 0.2 * s, 0], [-0.01 * s, -0.02 * s, 0]], 0, 0, 1, mul(col, 0.8 + 0.4 * hash1(i, 3)))); }
}
/** wall: an iron plate, riveted (basalt keeps, scrap forts) */
function plate(g, w, h, col, o = {}) {
  g.surf(K_PLAIN, o.rough ?? 0.6, o.metal ?? 0.8);
  g.in(M(0, 0, 0.014), () => g.cbox(w, h, 0.026, 0.008, typeof col === 'function' ? col : (x, y, z) => mul(col, 0.75 + 0.45 * noise3(x * 13, y * 13, 3))));
  const nx = Math.max(2, Math.round(w / 0.16)), ny = Math.max(2, Math.round(h / 0.16));
  for (let i = 0; i < nx; i++) for (const e of [-1, 1]) g.in(M(-w / 2 + 0.035 + ((w - 0.07) * i) / (nx - 1), e * (h / 2 - 0.035), 0.027), () => g.stud(0.014, o.rivet || mul(typeof col === 'function' ? [0.2, 0.2, 0.2] : col, 1.5), 5));
  for (let j = 1; j < ny - 1; j++) for (const e of [-1, 1]) g.in(M(e * (w / 2 - 0.035), -h / 2 + 0.035 + ((h - 0.07) * j) / (ny - 1), 0.027), () => g.stud(0.014, o.rivet || mul(typeof col === 'function' ? [0.2, 0.2, 0.2] : col, 1.5), 5));
}
/** wall: a bell in a little arched frame (set on top of a front) */
function bellFrame(g, s, wall, bellCol = BRASS) {
  g.surf(K_PLASTER, 0.9);
  for (const e of [-1, 1]) g.in(M(e * 0.2 * s, 0.25 * s, 0), () => g.cbox(0.1 * s, 0.5 * s, 0.14, 0.012, wall));
  g.in(M(0, 0.56 * s, 0), () => prism(g, [[-0.27 * s, -0.06 * s], [0.27 * s, -0.06 * s], [0.27 * s, 0.02 * s], [0.14 * s, 0.14 * s], [0, 0.2 * s], [-0.14 * s, 0.14 * s], [-0.27 * s, 0.02 * s]], 0.15, wall, [0, 0]));
  g.surf(K_PLAIN, 0.35, 0.9); g.in(M(0, 0.18 * s, 0), () => g.lathe([[0.11, 0], [0.1, 0.03], [0.07, 0.12], [0.05, 0.2], [0.02, 0.24], [0, 0.3]].map(([r, y]) => [r * s, y * s]), nq(10), bellCol));
}
/** top: a fungus shelf cluster or toadstools in sickly colours */
function fungi(g, s, cap, seed = 0, glow = 0.6) { for (const [x, z, h, r] of [[0, 0, 0.34, 0.2], [0.16, 0.05, 0.2, 0.12], [-0.12, 0.1, 0.15, 0.1]]) g.in(M(x * s, 0, z * s, 0, seed * 40 + x * 200, 0), () => mushroom(g, h * s, r * s, cap, seed + x * 9, glow)); }
const antler = (g, s, seed = 0) => {
  const c = boneCol(seed, rgb(0xcbbf9c));
  g.surf(K_PLAIN, 0.7);
  limb(g, [[0, 0, 0], [0.06 * s, 0.3 * s, 0.04 * s], [0.2 * s, 0.6 * s, 0.02 * s], [0.42 * s, 0.86 * s, -0.04 * s], [0.5 * s, 1.1 * s, -0.02 * s]], [0.06 * s, 0.05 * s, 0.042 * s, 0.03 * s, 0.006 * s], { nu: nq(8), nv: nq(18), col: c });
  for (const [t, len, a] of [[0.25, 0.34, -30], [0.5, 0.4, -18], [0.74, 0.3, 24]]) g.in(M(0.5 * s * t * t + 0.1 * s * t, 1.0 * s * t, 0, 0, 0, a - 20), () => limb(g, [[0, 0, 0], [-0.03 * s, len * s * 0.5, 0.05 * s], [0.02 * s, len * s, 0.07 * s]], [0.034 * s, 0.026 * s, 0.004 * s], { nu: nq(7), nv: nq(8), col: c }));
};
const GOB_WOOD = [rgb(0x6b5236), rgb(0x8a7448), rgb(0x4d4230), rgb(0x5c5a34), rgb(0x7a4a2c), rgb(0x94805a)];
const GOB_PAINT = [rgb(0xb8342a), rgb(0xd9b83a), rgb(0x2f7a66)];
const rustCol = (seed = 0) => (x, y, z) => mul(mix(RUST, [0.13, 0.11, 0.1], smooth(0.35, 0.7, noise3(x * 7 + seed, y * 7, z * 7))), 0.65 + 0.6 * noise3(x * 23, y * 23 + seed, z * 23));
/** a patch of scrap plate on the local XY plane facing +Z */
function scrapPlate(g, w, h, seed) {
  g.surf(K_PLAIN, 0.8, 0.5);
  g.in(M(0, 0, 0.012), () => g.cbox(w, h, 0.022, 0.008, rustCol(seed)));
  g.surf(K_PLAIN, 0.6, 0.8);
  const nx = Math.max(2, Math.round(w / 0.14)), ny = Math.max(2, Math.round(h / 0.14));
  for (let i = 0; i < nx; i++) for (const e of [-1, 1]) g.in(M(-w / 2 + 0.035 + ((w - 0.07) * i) / (nx - 1), e * (h / 2 - 0.035), 0.023), () => g.stud(0.014, IRON, 6));
  for (let j = 1; j < ny - 1; j++) for (const e of [-1, 1]) g.in(M(e * (w / 2 - 0.035), -h / 2 + 0.035 + ((h - 0.07) * j) / (ny - 1), 0.023), () => g.stud(0.014, IRON, 6));
}
/** a hide stretched over something: fn(u, v) -> point; patches of other hides are stitched on by colour */
function hideSheet(g, nu, nv, fn, col, seed, flip = false) {
  const alt = [mul(col, 0.72), mix(col, rgb(0x7a5a30), 0.6), mix(col, rgb(0xc8b070), 0.5)];
  g.surf(K_CLOTH, 0.95);
  g.sheet(nq(nu), nq(nv), fn, (x, y, z, nx, ny, nz, u, v) => {
    const cu = u * 3.3 + 0.35 * noise3(v * 3 + seed, 1, 2), cv = v * 2.6 + 0.35 * noise3(u * 3, seed, 5), iu = Math.floor(cu), iv = Math.floor(cv), h = hash1(iu, iv, seed);
    const edge = Math.min(cu - iu, 1 - (cu - iu), cv - iv, 1 - (cv - iv)), base = h < 0.45 ? col : alt[Math.floor(h * 3) % 3];
    const stitch = edge < 0.05 ? (Math.floor((cu + cv) * 24) % 2 ? 0.35 : 0.6) : 1;
    return mul(base, stitch * (0.75 + 0.4 * noise3(x * 8 + seed, y * 8, z * 8)));
  }, false, flip);
}


// =====================================================================================================
// THE YOUNGER PEOPLES AND THE THREE CULTS: pieces shared by their landmarks
// =====================================================================================================
const tintN = (c, f = 6, a = 0.25, seed = 0) => (x, y, z) => mul(c, 1 - a / 2 + a * noise3(x * f + seed, y * f, z * f));
/** surface of revolution with a free radius: fn(a, t) -> [r, y] (a = angle about Y, t = 0..1 up the profile); faces outward */
function rev(g, nu, nv, fn, col, a0 = 0, a1 = TAU) {
  const full = a1 - a0 >= TAU - 1e-6;
  g.sheet(nu, nv, (u, v) => { const a = a1 - u * (a1 - a0), q = fn(a, v); return [Math.cos(a) * q[0], q[1], Math.sin(a) * q[0]]; }, col, full);
}
/** a chamfered box centred on (x, y, z), turned about Y */
function box(g, x, y, z, w, h, d, c, b = 0.012, ry = 0, rx = 0, rz = 0) { g.in(M(x, y, z, rx, ry, rz), () => g.cbox(w, h, d, b, c)); }
/** a faceted ball (det 0) or a rounder one (det 1), squashed by sy */
function orb(g, x, y, z, r, c, sy = 1, det = 1) { g.in(M(x, y, z), () => g.add(new THREE.IcosahedronGeometry(r, qual() < 0.75 ? 0 : det).scale(1, sy, 1), c)); }
/** the frame that stands on a drum of radius r at angle a and height y: local +Z points outward, +X runs round the drum */
const onDrum = (a, r, y, tilt = 0) => M(Math.cos(a) * r, y, Math.sin(a) * r, tilt, 90 - a / DEG, 0);
/** coursed stone wrapped right round a drum */
function drumWall(g, R, y0, y1, st, seed) { g.surf(K_STONE, 0.9); g.in(M(0, y0, 0, 0, seed * 23, 0), () => g.bend(R - st.r, () => g.ashlar((R - st.r) * TAU, y1 - y0, { ...st, seed, wrap: true }))); }
/** a streamer of cloth flying from the local origin toward +X */
function ribbon(g, len, wid, col, seed = 0, droop = 0.25, col2 = null) {
  g.surf(K_CLOTH, 0.9);
  g.sheet(nq(7), 1, (u, v) => [u * len, (v - 0.5) * wid * (1 - 0.45 * u) - droop * len * u * u + 0.05 * len * Math.sin(u * 6 + seed) * u, 0.07 * len * Math.sin(u * 5 + seed * 2) * u],
    (x, y, z, nx, ny, nz, u) => mul(col2 && Math.floor(u * 6) % 2 ? col2 : col, 0.82 + 0.3 * Math.sin(u * 9 + seed)));
}
/** a clump of leaves (a bush or a branch-end cluster) around the origin, r across */
function leafClump(g, r, seed = 0, pal = [rgb(0x3a6a2a), rgb(0x4a7a32), rgb(0x2f5a24)], n = 5, o = {}) {
  const rnd = rng(seed * 59 + 1);
  g.surf(K_LEAF, 0.85, 0, o.glow || 0);
  for (let i = 0; i < n; i++) {
    const a = rnd() * TAU, d = r * 0.5 * Math.sqrt(rnd()), s = r * (0.4 + 0.35 * rnd()), c = pal[Math.floor(rnd() * pal.length)];
    g.in(M(Math.cos(a) * d, (rnd() - 0.3) * r * 0.4, Math.sin(a) * d, rnd() * 60, rnd() * 360, 0), () => g.add(new THREE.IcosahedronGeometry(s, qual() < 0.75 ? 0 : 1).scale(1, o.flat ?? 0.6, 1), (x, y, z, nx, ny) => {
      if (o.bloom && cells3(x * 5 / r + seed, y * 5 / r, z * 5 / r) < 0.16) return o.bloom;
      return mul(c, (0.6 + 0.4 * smooth(-0.6, 0.8, ny)) * (0.8 + 0.4 * noise3(x * 9 + seed, y * 9, z * 9)));
    }));
  }
}
/** a ladder from a to b, `wide` across */
function ladder(g, a, b, wide, seed, wood = rgb(0x8a6a44)) {
  const f = along(a, b);
  g.surf(K_WOOD, 0.9);
  g.in(f.m, () => {
    for (const e of [-1, 1]) g.in(M(0, 0, e * wide / 2), () => g.beam(f.L, 0.035, 0.03, 0.006, woodTint(mul(wood, 0.85), seed + e), 2));
    const n = Math.max(2, Math.round(f.L / 0.2));
    for (let i = 0; i < n; i++) g.in(M(-f.L / 2 + ((i + 0.5) * f.L) / n, 0, 0, 0, 90, 0), () => g.beam(wide + 0.05, 0.026, 0.026, 0.005, woodTint(wood, seed + i * 3), 1));
  });
}
/** drifting smoke: n puffs rising h from the origin, growing and paling as they go */
function smoke(g, s, h, seed = 0, c0 = [0.07, 0.07, 0.08], c1 = [0.36, 0.36, 0.38], n = 5, drift = 0.25, glow = 0) {
  g.surf(K_PLAIN, 1, 0, glow);
  for (let i = 0; i < n; i++) {
    const t = n > 1 ? i / (n - 1) : 0, r = s * (0.55 + 0.95 * t), cc = mix(c0, c1, t);
    g.in(M(drift * h * t * t + Math.sin(seed + i * 1.7) * 0.25 * s, h * (0.04 + 0.96 * t), Math.cos(seed + i * 2.3) * 0.25 * s, seed * 40 + i * 70, i * 50, 0), () =>
      g.add(new THREE.IcosahedronGeometry(r, qual() < 0.75 ? 0 : 1).scale(1, 0.82, 1), (x, y, z) => mul(cc, 0.75 + 0.4 * noise3(x * 3 / s + seed, y * 3 / s, z * 3 / s) + 0.15 * (y / r))));
  }
}
/** a rope slung from a to b with a sag */
function slung(g, a, b, sag, rad = 0.012, col = rgb(0xb89c68), n = 6) {
  const pts = [];
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t) - sag * Math.sin(t * Math.PI), lerp(a[2], b[2], t)]); }
  rope(g, pts, rad, col, 4);
  return pts;
}
/** a light chain through pts: links s across, every other one turned (cheaper than the kit's chain) */
function links(g, pts, s = 0.06, col = IRON, metal = 0.85) {
  g.surf(K_PLAIN, 0.5, metal);
  let acc = 0, i = 0;
  for (let k = 0; k < pts.length - 1; k++) {
    const f = along(pts[k], pts[k + 1]), step = s * 1.4;
    let x = -f.L / 2 + acc;
    for (; x <= f.L / 2; x += step, i++) g.in(f.m.clone().multiply(M(x, 0, 0, i % 2 ? 90 : 0, 0, 0)), () => g.add(new THREE.TorusGeometry(s * 0.5, s * 0.16, qual() < 0.75 ? 3 : 4, qual() < 0.75 ? 4 : 6).scale(1.4, 1, 1), col));
    acc = x - f.L / 2;
  }
}
/** a little glowing lantern ball with a cap, hanging at the local origin */
function glim(g, s, col, glow = 1.2, cap = IRON) {
  g.surf(K_PLAIN, 0.6, 0.6); g.in(M(0, -0.05 * s, 0), () => g.cyl(0.05 * s, 0.015 * s, 0.05 * s, 5, cap, false, true));
  g.surf(K_PLAIN, 0.5, 0, glow); orb(g, 0, -0.11 * s, 0, 0.07 * s, col, 1.1, 0);
}
/** planks: a round deck of radius R on the local origin, top at y = 0 */
function roundDeck(g, R, wood, seed = 0, th = 0.06) {
  g.surf(K_WOOD, 0.9);
  const c = (x, y, z) => mul(wood, (0.7 + 0.45 * hash1(Math.floor(x / 0.13 + 40), seed)) * (0.85 + 0.25 * noise3(x * 30, 1, z * 3)));
  g.in(M(0, -th, 0), () => g.cyl(R, R, th, nq(18), c, true, true));
}
/** a ring of posts and a rope rail round a deck of radius R; gap = [angle, half-width] leaves an opening */
function ringRail(g, R, h, n, wood, seed = 0, gap = null) {
  const pts = [];
  for (let k = 0; k <= n; k++) {
    const a = (k / n) * TAU;
    if (gap && Math.abs(Math.atan2(Math.sin(a - gap[0]), Math.cos(a - gap[0]))) < gap[1]) { if (pts.length > 1) rope(g, pts.splice(0), 0.011, rgb(0xb89c68), 4); else pts.length = 0; continue; }
    if (k < n) { g.surf(K_WOOD, 0.9); g.in(M(Math.cos(a) * R, 0, Math.sin(a) * R), () => g.cyl(0.02, 0.016, h, 5, woodTint(wood, seed + k), false, true)); }
    pts.push([Math.cos(a) * R, h * 0.92, Math.sin(a) * R]);
  }
  if (pts.length > 1) rope(g, pts, 0.011, rgb(0xb89c68), 4);
}

// =====================================================================================================
// THE WINDSWORN OF THE THOUSAND EYRIES: pale wind-carved stone, timber perches, saffron streamers, brass and sun-gold
// =====================================================================================================
const WS = { stone: rgb(0xe0d6c0), stoneDk: rgb(0xb0a084), saffron: rgb(0xe89a2a), slate: rgb(0x3a4658), steel: rgb(0xb8c4cc), turq: rgb(0x4ad0c8), sun: rgb(0xffe08a), wood: rgb(0x8a6844), brass: rgb(0xc89a3a), reed: rgb(0xb89a58) };
const brassCol = (c = WS.brass) => (x, y, z) => mul(c, 0.72 + 0.5 * noise3(x * 21, y * 21, z * 21));
/** a brass wind-chime hanging at the local origin */
function chime(g, len, seed = 0) {
  g.surf(K_PLAIN, 0.9); g.in(M(0, -0.07, 0), () => g.cyl(0.004, 0.004, 0.07, 3, [0.2, 0.17, 0.12], false, false));
  g.surf(K_PLAIN, 0.3, 0.9); g.in(M(0, -0.07 - len, 0), () => g.cyl(0.013, 0.013, len, 5, mul(WS.brass, 0.8 + 0.4 * hash1(seed, 3)), true, true));
}
function perchSpire(g) {
  g.moss = 0.25;
  pad(g, 3, 3, 0.05, tintN(rgb(0xa89c84), 3, 0.4, 3), 9101, { sq: 3 });
  for (const [x, z, r, sd] of [[-0.95, 0.6, 0.3, 1], [0.9, 0.75, 0.24, 2], [0.85, -0.8, 0.34, 3], [-0.8, -0.9, 0.22, 4], [0.1, 1.05, 0.18, 5]]) g.in(M(x, 0, z, 0, sd * 70, 0), () => boulder(g, r, r * 0.8, r * 0.85, 9110 + sd, WS.stoneDk, 14));
  // the shaft: one pale needle of rock, cut into soft ledges and hollows by the wind; no door, no stair
  const H0 = 4.5, R = (y) => lerp(0.8, 0.4, 0.3 * (y / H0) + 0.7 * smooth(0, 1, y / H0));
  const wave = (a, y) => Math.sin(y * 6.5 + 1.6 * Math.sin(a * 2 + y * 0.6));
  const rad = (a, y) => R(y) * (1 + 0.065 * wave(a, y) + 0.1 * (fbm3(Math.cos(a) * 1.4, y * 0.9, Math.sin(a) * 1.4, 3) - 0.5)) + 0.3 * smooth(0.6, 0, y);
  g.surf(K_STONE, 0.9);
  rev(g, nq(28), nq(46), (a, t) => { const y = -0.1 + t * (H0 + 0.1); return [rad(a, y), y]; },
    (x, y, z) => mul(mix(WS.stoneDk, WS.stone, smooth(-0.7, 0.4, wave(Math.atan2(z, x), y))), 0.86 + 0.24 * fbm3(x * 3, y * 9, z * 3, 2)));
  // the perches: timber pegs driven in all the way up, a saffron streamer on every third
  const rnd = rng(9120), tips = [], NP = nq(90);
  for (let i = 0; i < NP; i++) {
    const y = 1.45 + 2.85 * (i / (NP - 1)) + (rnd() - 0.5) * 0.06, a = i * 2.39996 + rnd() * 0.3, L = 0.3 + 0.36 * rnd(), r0 = rad(a, y) - 0.07;
    g.surf(K_WOOD, 0.9);
    g.in(M(Math.cos(a) * r0, y, Math.sin(a) * r0, 0, -a / DEG, 0), () => g.in(M(0, 0, 0, 0, 0, -82), () => g.cyl(0.024, 0.017, L + 0.07, 5, woodTint(mul(WS.wood, 0.7 + 0.5 * rnd()), i), false, true)));
    if (i % 3 === 0) tips.push([Math.cos(a) * (r0 + L), y + 0.05 + L * 0.13, Math.sin(a) * (r0 + L), i]);
  }
  for (const [x, y, z, i] of tips) g.in(M(x, y, z, 0, (hash1(i, 5) - 0.5) * 50, 0), () => ribbon(g, 0.3 + 0.25 * hash1(i, 7), 0.06, i % 2 ? WS.saffron : mul(WS.saffron, 1.15), i, 0.3));
  // ledge-balconies with nests of woven reed
  for (const [a, y, s] of [[0.9, 1.75, 1.15], [3.3, 2.2, 1], [5.2, 2.7, 0.95], [1.9, 3.2, 0.9], [4.2, 3.65, 0.8], [0.2, 3.95, 0.7], [2.8, 1.3, 1.2]]) {
    g.in(M(Math.cos(a) * (rad(a, y) - 0.1), y, Math.sin(a) * (rad(a, y) - 0.1), 0, -a / DEG, 0), () => {
      g.surf(K_STONE, 0.9);
      g.lathe([[0, -0.2 * s], [0.18 * s, -0.12 * s], [0.4 * s, -0.02], [0.42 * s, 0.03], [0, 0.03]], nq(10), tintN(WS.stone, 8, 0.25, a), -Math.PI / 2, Math.PI / 2);
      g.surf(K_CLOTH, 0.95);
      g.in(M(0.19 * s, 0.03, 0), () => g.lathe([[0.07, 0], [0.15, 0.015], [0.17, 0.075], [0.13, 0.09], [0.08, 0.04], [0, 0.03]].map(([r, yy]) => [r * s, yy * s]), nq(10), (x, yy, z) => mul(WS.reed, 0.6 + 0.6 * tri1(Math.atan2(z, x) * 3 + yy * 60))));
      g.surf(K_PLAIN, 0.4);
      for (const [ex, ez] of [[0.17, 0.03], [0.21, -0.03], [0.2, 0.05]]) orb(g, ex * s, 0.085 * s, ez * s, 0.03 * s, mix(WS.turq, [0.9, 0.9, 0.85], 0.6), 1.3, 0);
    });
  }
  // the crown: a ring of open arches, brass chimes under a wide slate eave, the sun-disc on its mast
  g.surf(K_STONE, 0.85);
  g.lathe([[0.36, H0 - 0.12], [0.5, H0 - 0.04], [0.54, H0 + 0.02], [0.54, H0 + 0.08], [0, H0 + 0.08]], nq(16), tintN(WS.stone, 7, 0.2));
  for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + 0.3; g.in(M(Math.cos(a) * 0.43, H0 + 0.08, Math.sin(a) * 0.43), () => columnOn(g, 0.66, 0.048, WS.stone, mul(WS.stone, 0.9))); }
  g.lathe([[0.4, H0 + 0.72], [0.52, H0 + 0.74], [0.54, H0 + 0.84], [0.38, H0 + 0.86], [0.38, H0 + 0.72]], nq(16), tintN(WS.stone, 7, 0.2));
  g.surf(K_PLAIN, 0.3, 0.9, 0.5); orb(g, 0, H0 + 0.42, 0, 0.13, WS.sun, 1, 1);
  g.surf(K_PLAIN, 0.9); g.in(M(0, H0 + 0.55, 0), () => g.cyl(0.006, 0.006, 0.2, 3, [0.2, 0.17, 0.12], false, false));
  const RY = H0 + 0.8;
  g.surf(K_ROOF, 0.7);
  rev(g, nq(20), nq(8), (a, t) => { const r = lerp(0.82, 0.03, Math.pow(t, 0.6)); return [r * (1 + 0.04 * Math.sin(a * 10) * (1 - t)), RY + 1.0 * Math.pow(t, 1.5) - 0.06 * Math.sin(t * Math.PI)]; },
    (x, y, z) => { const t = (y - RY) / 1.0; return mul(t > 0.16 && t < 0.24 ? WS.turq : WS.slate, 0.8 + 0.35 * tri1(Math.atan2(z, x) / TAU * 20) * (1 - t)); });
  g.surf(K_PLAIN, 1); g.in(M(0, RY - 0.02, 0), () => g.cyl(0.8, 0.8, 0.001, nq(14), [0.05, 0.05, 0.06], true, false));
  for (let k = 0; k < 14; k++) { const a = (k / 14) * TAU; g.in(M(Math.cos(a) * 0.7, RY - 0.02, Math.sin(a) * 0.7), () => chime(g, 0.12 + 0.12 * hash1(k, 9), k)); }
  g.surf(K_PLAIN, 0.4, 0.9); g.in(M(0, RY + 0.95, 0), () => g.cyl(0.02, 0.014, 0.5, 5, WS.brass, false, true));
  for (const ry of [0, 180]) g.in(M(0, RY + 1.67, 0, 0, ry, 0), () => sunDisc(g, 0.82, WS.sun, { glow: 0.45, rays: 12, ray: mul(WS.brass, 1.2) }));
  for (const [a, len, sd] of [[0.4, 1.5, 1], [3.6, 1.2, 2]]) g.in(M(Math.cos(a) * 0.78, RY, Math.sin(a) * 0.78, 0, 20 * sd, 0), () => ribbon(g, len, 0.16, WS.saffron, sd * 3, 0.35, sd === 1 ? WS.turq : null));
}
function sunVane(g) {
  g.moss = 0.2;
  pad(g, 2, 2, 0.03, tintN(rgb(0xa89c84), 3, 0.4, 5), 9201, { sq: 3 });
  // the drum: low, white, a band of chevrons cut round it; a step and an offering bowl before it
  const st = stoneStyle(0xe6dece, { course: 0.15, len: [0.26, 0.44], cell: 0.15 / qual(), seed: 9202 });
  drumWall(g, 0.72, 0, 0.45, st, 9203);
  g.surf(K_STONE, 0.85);
  g.lathe([[0.72, 0.45], [0.78, 0.47], [0.78, 0.53], [0.7, 0.56], [0.3, 0.6], [0, 0.6]], nq(22), tintN(WS.stone, 6, 0.2));
  g.lathe([[0.3, 0.6], [0.3, 0.74], [0.24, 0.78], [0.12, 0.8]], nq(12), tintN(WS.stone, 6, 0.2));
  g.surf(K_PLAIN, 0.8);
  for (let k = 0; k < 16; k++) g.in(onDrum((k / 16) * TAU, 0.725, 0.2), () => g.poly([[-0.09, -0.07, 0], [0, 0.07, 0], [0.09, -0.07, 0], [0.06, -0.07, 0], [0, 0.02, 0], [-0.06, -0.07, 0]], 0, 0, 1, k % 2 ? WS.saffron : WS.turq));
  g.surf(K_STONE, 0.9);
  g.lathe([[0.93, -0.04], [0.93, 0.08], [0.84, 0.1], [0.84, 0.16], [0.78, 0.18]], nq(24), (x, y, z) => mul(WS.stone, (0.84 + 0.2 * noise3(x * 6, y * 6, z * 6)) * (tri1(Math.atan2(z, x) / TAU * 14) < 0.06 ? 0.6 : 1)));
  const posts = [];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU + 0.52, px = Math.cos(a) * 0.88, pz = Math.sin(a) * 0.88, h = 0.95 + 0.25 * hash1(k, 3);
    g.surf(K_WOOD, 0.9); g.in(M(px, 0.08, pz, (hash1(k, 4) - 0.5) * 8, 0, (hash1(k, 5) - 0.5) * 8), () => g.cyl(0.022, 0.015, h, 5, woodTint(WS.wood, k), false, true));
    g.surf(K_PLAIN, 0.3, 0.9); orb(g, px, 0.1 + h, pz, 0.03, WS.sun, 1, 0);
    posts.push([px, 0.06 + h, pz]);
    g.in(M(px, 0.04 + h, pz, 0, k * 60, 0), () => ribbon(g, 0.34, 0.07, k % 2 ? WS.turq : WS.saffron, k, 0.3));
  }
  for (let k = 0; k < 6; k++) {
    if (k === 0) continue;
    const pts = slung(g, posts[k], posts[(k + 1) % 6], 0.16, 0.007, rgb(0xb89c68), 8);
    g.surf(K_CLOTH, 0.9);
    for (let i = 1; i < 8; i++) { const p = pts[i]; g.in(M(p[0], p[1], p[2], 0, 90 - Math.atan2(p[2], p[0]) / DEG, 0), () => g.poly([[-0.04, 0, 0], [0.04, 0, 0], [0.04, -0.1, 0.008], [-0.04, -0.1, 0.008]], 0, 0, 1, [WS.saffron, WS.turq, mul(WS.stone, 1.05)][(i + k) % 3])); }
  }
  g.in(M(0.52, 0, 0.74), () => {
    g.surf(K_PLAIN, 0.35, 0.85); g.lathe([[0.08, 0], [0.03, 0.05], [0.03, 0.2], [0.16, 0.27], [0.19, 0.33], [0.17, 0.33], [0.14, 0.29], [0, 0.27]], nq(12), brassCol());
    g.surf(K_PLAIN, 0.15, 0.2, 0.5); g.in(M(0, 0.315, 0), () => g.cyl(0.165, 0.165, 0.001, nq(12), mix(WS.turq, WS.sun, 0.4), false, true));
  });
  // the mast: bronze, ringed with collars, and at its head the great wing that turns to the wind
  const MH = 3.5, VY = 3.15;
  g.surf(K_PLAIN, 0.4, 0.85);
  g.in(M(0, 0.78, 0), () => g.cyl(0.06, 0.04, MH - 0.78, nq(8), brassCol(mul(WS.brass, 0.8)), false, true));
  for (const y of [0.82, 1.5, 2.15, 2.8]) g.lathe([[0.05, y - 0.04], [0.085, y], [0.05, y + 0.04]], nq(8), brassCol());
  g.in(M(0, VY, 0, 0, 18, 0), () => {
    const wing = [[0.12, 0.13], [-0.4, 0.34], [-0.9, 0.4], [-1.3, 0.3], [-1.62, 0.1], [-1.42, 0.0], [-1.3, 0.05], [-1.18, -0.12], [-1.05, -0.04], [-0.9, -0.22], [-0.76, -0.12], [-0.6, -0.3], [-0.46, -0.17], [-0.3, -0.32], [-0.16, -0.17], [0.12, -0.13]];
    g.surf(K_PLAIN, 0.35, 0.9);
    prism(g, wing, 0.035, (x, y) => mul(mix(WS.brass, WS.sun, smooth(0.0, 0.35, y)), 0.7 + 0.45 * tri1(x * 7 + y * 4)), [-0.6, 0.06]);
    g.in(M(0.5, 0, 0), () => g.beam(0.9, 0.05, 0.035, 0.008, brassCol(), 1));
    g.in(M(0.95, 0, 0), () => prism(g, [[0, -0.14], [0.3, 0], [0, 0.14], [0.06, 0]], 0.035, brassCol(WS.sun), [0.1, 0]));
    for (const rz of [0, 180]) g.in(M(0, 0, rz ? -0.03 : 0.03, 0, rz, 0), () => sunDisc(g, 0.95, mul(WS.sun, 1.05), { rough: 0.08, glow: 0.55, rays: 16, ray: WS.brass }));
  });
  g.surf(K_PLAIN, 0.3, 0.9); orb(g, 0, MH + 0.06, 0, 0.07, WS.sun, 1.2, 1);
  // four lesser arms hung with prayer-streamers and chimes
  for (let k = 0; k < 4; k++) g.in(M(0, 2.15, 0, 0, k * 90 + 45, 0), () => {
    g.surf(K_PLAIN, 0.4, 0.85); g.in(M(0.42, 0.03, 0), () => g.beam(0.84, 0.035, 0.03, 0.006, brassCol(), 2, (x) => [0.06 * (x + 0.42) * (x + 0.42), 0]));
    orb(g, 0.86, 0.09, 0, 0.035, WS.sun, 1, 0);
    for (let i = 0; i < 3; i++) { const x = 0.3 + i * 0.24, y = 0.02 + 0.06 * x * x; if (i === 1) g.in(M(x, y, 0), () => chime(g, 0.2, k)); else g.in(M(x, y, 0), () => rag(g, 0.09, 0.5 + 0.25 * hash1(k, i), (i + k) % 2 ? WS.saffron : WS.turq, k * 3 + i, 0.3)); }
  });
}

// =====================================================================================================
// THE GLASSBORN CASTES OF EMBERHOLLOW: black basalt and knapped obsidian, seams of orange light
// =====================================================================================================
const EH = { basalt: rgb(0x26222a), glass: rgb(0x1c161c), sheen: rgb(0x5a3a8a), magma: rgb(0x5a1a10), ember: [1.0, 0.24, 0.02], hot: [1.0, 0.72, 0.36], gold: rgb(0xffb040) };
const EMBERS = [[1.0, 0.5, 0.1], [1.0, 0.24, 0.03], [0.7, 0.08, 0.01]];
const glassCol = (seed = 0) => (x, y, z, nx, ny, nz) => { const f = tri1(x * 3.1 + y * 2.3 + z * 2.7 + seed); return mix(mul(EH.glass, 0.6 + 0.9 * f), EH.sheen, 0.5 * smooth(0.75, 1, tri1(nx * 2.1 + ny * 1.3 + nz * 1.7 + seed * 0.3))); };
/** a knapped shard of black glass standing on the local origin */
function shard(g, h, r, seed = 0, o = {}) {
  g.surf(K_PLAIN, 0.14, 0.35, o.glow || 0);
  limb(g, [[0, -0.06, 0], [(hash1(seed, 1) - 0.5) * r, h * 0.5, 0], [(hash1(seed, 2) - 0.5) * r * 2, h, 0]], [r, r * 0.8, 0.004], { nu: 5, nv: 4, facets: 5, flat: [1, 0.45], col: glassCol(seed) });
}
function annealingKiln(g) {
  g.moss = 0;
  pad(g, 3, 3, 0.04, (x, y, z) => mul(rgb(0x2a2526), 0.6 + 0.6 * fbm3(x * 3, y * 3, z * 3, 2)), 9301, { sq: 4 });
  // the kiln: a beehive of basalt blocks, every few courses parted by a seam of fire, one mouth showing white heat
  const CH = 0.19, NC = 12, KH = CH * NC, KR = (y) => 1.12 * Math.pow(Math.max(0.0001, 1 - Math.pow(clamp(y / (KH + 0.08), 0, 1), 2.4)), 0.55);
  const mouth = (a, y) => { const d = Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2)) * KR(y); return y < 0.55 ? Math.abs(d) < 0.36 : (d / 0.36) ** 2 + ((y - 0.55) / 0.4) ** 2 < 1; };
  const seams = new Set([3, 6, 9]);
  const keepGlow = () => { g.glow = 0; };
  g.surf(K_STONE, 0.85);
  const NV = NC * 3 + 2, KRc = (c) => KR(clamp(c, 0, NC - 1) * CH + CH / 2);
  rev(g, nq(40), NV, (a, t) => {
    const j = Math.round(t * NV), c = Math.floor(j / 3), m = j % 3;
    let y = c * CH + (m === 1 ? 0.035 : m === 2 ? CH - 0.035 : 0), r = m ? KRc(c) * (1 + 0.012 * Math.sin(a * 31 + c * 2.1)) : Math.min(KRc(c), KRc(c - 1)) - 0.03;
    if (j >= NC * 3) { y = KH + (j - NC * 3) * 0.05; r = j > NC * 3 ? 0.001 : KRc(NC - 1) - 0.03; }
    if (mouth(a, y)) r -= 0.4;
    return [r, y];
  }, (x, y, z, nx, ny, nz, u, v) => {
    const a = Math.atan2(z, x), j = Math.round(v * NV), c = Math.floor(j / 3), m = j % 3;
    if (mouth(a, y)) { g.glow = 1.7; return mix(EH.ember, EH.hot, smooth(0.0, 0.6, y) * 0.5 + 0.5); }
    if (m === 0 && j < NC * 3) { const hot = seams.has(c); g.glow = hot ? 1.0 : 0; return hot ? EH.ember : [0.02, 0.018, 0.02]; }
    g.glow = 0;
    const blk = hash1(c, Math.floor((a / TAU) * (22 - c) + c * 0.5));
    return mul(mix(EH.basalt, rgb(0x46424e), blk), (0.75 + 0.5 * blk) * (0.85 + 0.3 * noise3(x * 9, y * 9, z * 9)));
  });
  keepGlow();
  // the mouth's arch of dressed basalt, a sill, the glow spilling out over the ground
  g.surf(K_STONE, 0.8);
  { const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12, ang = Math.PI * (1 - t), y = t === 0 || t === 1 ? 0 : 0.55 + Math.sin(ang) * 0.44, x = Math.cos(ang) * 0.42; pts.push([x, i === 0 || i === 12 ? 0 : y, Math.sqrt(Math.max(0.01, KR(Math.min(y, 0.9)) ** 2 - x * x)) + 0.03]); }
    pts.splice(1, 0, [-0.42, 0.55, pts[1][2]]); pts.splice(pts.length - 1, 0, [0.42, 0.55, pts[pts.length - 2][2]]);
    g.tube(pts, 0.085, 6, (x, y, z, nx, ny, nz, t) => mul(rgb(0x3a3640), (Math.floor(t * 13) % 2 ? 1 : 0.7) * (0.8 + 0.3 * noise3(x * 12, y * 12, z * 12))), true); }
  box(g, 0, 0.03, 1.2, 0.9, 0.06, 0.3, tintN(rgb(0x3a3640), 8, 0.3), 0.012);
  g.in(M(0, 0.062, 1.05), () => pool(g, 0.28, EMBERS, 3, 1.4));
  // the flue: a tall leaning chimney out of the back, its lip alight, smoke trailing
  g.surf(K_STONE, 0.9);
  const F0 = [0, 1.5, -0.55], F1 = [-0.12, 3.75, -1.0];
  limb(g, [F0, [0, 2.6, -0.82], F1], [0.32, 0.24, 0.2], { nu: nq(10), nv: nq(14), sq: 0.5, col: (x, y, z) => mul(EH.basalt, (Math.floor(y / 0.17) % 2 ? 1 : 0.72) * (0.8 + 0.5 * noise3(x * 8, y * 8, z * 8))) });
  g.surf(K_PLAIN, 0.6, 0, 1.4); g.in(M(F1[0], F1[1] - 0.02, F1[2], -10, 0, 3), () => g.lathe([[0.2, 0], [0.22, 0.03], [0.15, 0.03], [0.1, -0.1]], nq(10), EH.ember));
  g.in(M(F1[0], F1[1], F1[2]), () => smoke(g, 0.2, 1.1, 5, [0.3, 0.1, 0.04], [0.2, 0.19, 0.2], 4, 0.4));
  for (const [a, y] of [[2.2, 0.9], [0.5, 1.2], [3.9, 0.7]]) { g.surf(K_PLAIN, 0.6, 0, 1.2); g.in(onDrum(a, KR(y) + 0.01, y, -20), () => g.cbox(0.03, 0.34, 0.03, 0.01, EH.ember)); }
  // the cooling racks: cracked limbs and blades of the glassborn hung up to anneal
  for (const sx of [-1, 1]) g.in(M(sx * 1.18, 0, 0.55, 0, sx * -62, 0), () => {
    g.surf(K_PLAIN, 0.6, 0.8);
    for (const e of [-1, 1]) g.in(M(e * 0.36, 0, 0), () => g.cyl(0.03, 0.025, 1.25, 5, IRON, false, true));
    for (const y of [1.2, 0.72]) g.in(M(0, y, 0), () => g.beam(0.86, 0.035, 0.035, 0.008, IRON, 1));
    for (let i = 0; i < 4; i++) g.in(M(-0.27 + i * 0.18, 1.18, 0.01, 0, 0, 180 + (hash1(i, sx + 3) - 0.5) * 16), () => {
      if ((i + (sx > 0 ? 1 : 0)) % 2) shard(g, 0.42 + 0.14 * hash1(i, 5), 0.06, i * 7 + sx);
      else { g.surf(K_PLAIN, 0.2, 0.3); g.tube([[0, 0, 0], [0.01, 0.2, 0.01], [0.04, 0.24, 0], [0.05, 0.44, 0]], [0.035, 0.04, 0.036, 0.028], 6, glassCol(i), true); g.surf(K_PLAIN, 0.5, 0, 1.3); g.in(M(0.03, 0.22, 0), () => g.add(new THREE.TorusGeometry(0.04, 0.008, 4, 8).rotateX(Math.PI / 2), EH.ember)); orb(g, 0.055, 0.47, 0, 0.04, EH.glass, 1.2, 0); }
    });
    for (let i = 0; i < 3; i++) g.in(M(-0.2 + i * 0.2, 0.7, 0.01, 0, 0, 180), () => shard(g, 0.3 + 0.1 * hash1(i, 9), 0.05, i * 5 + sx + 20));
  });
  // slag runnels: bright threads running off across the black ground, cooling as they go
  for (const [pts, sd] of [[[[0.15, 0.045, 1.25], [0.5, 0.04, 1.36], [0.85, 0.036, 1.22], [1.2, 0.03, 1.32]], 1], [[[-0.15, 0.045, 1.25], [-0.55, 0.04, 1.38], [-0.95, 0.036, 1.3], [-1.28, 0.03, 1.08]], 2], [[[0.85, 0.045, -0.7], [1.08, 0.038, -0.95], [1.25, 0.03, -1.26]], 3]]) {
    g.surf(K_PLAIN, 0.6, 0, 1.3);
    g.tube(pts, pts.map((_, i) => 0.04 - i * 0.008), 5, (x, y, z, nx, ny, nz, t) => { g.glow = 1.4 * (1 - 0.75 * t); return mix(EH.ember, [0.12, 0.03, 0.02], t * 0.9); }, true);
  }
  keepGlow();
  for (const [x, z, r, sd] of [[-1.2, -0.9, 0.2, 1], [1.25, 0.1, 0.14, 2], [-0.75, 1.3, 0.12, 3]]) g.in(M(x, 0, z, 0, sd * 80, 0), () => boulder(g, r, r * 0.7, r * 0.9, 9320 + sd, rgb(0x2e2a30), 12));
  for (let k = 0; k < 16; k++) { const a = (k / 16) * TAU + 0.1; if (Math.abs(a - Math.PI / 2) < 0.5) continue; g.in(M(Math.cos(a) * 1.2, 0, Math.sin(a) * 1.2, 0, k * 40, 0), () => boulder(g, 0.11, 0.09, 0.1, 9340 + k, rgb(0x34303a), 8)); }
  // ingots of raw glass stacked to feed it, and a quench trough still alight
  g.in(M(-1.05, 0.04, -0.2, 0, 20, 0), () => { for (let i = 0; i < 9; i++) { const row = i < 4 ? 0 : i < 7 ? 1 : 2, n = [4, 3, 2][row], j = i - [0, 4, 7][row]; g.surf(K_PLAIN, 0.16, 0.35); g.in(M((j - (n - 1) / 2) * 0.13, 0.04 + row * 0.075, (row % 2) * 0.02, 0, (hash1(i, 3) - 0.5) * 14, 0), () => g.cbox(0.11, 0.07, 0.3, 0.015, glassCol(i))); } });
  g.in(M(0.95, 0, -0.55, 0, -35, 0), () => {
    g.surf(K_STONE, 0.9); g.in(M(0, 0.1, 0), () => g.cbox(0.62, 0.2, 0.3, 0.02, tintN(rgb(0x3a3640), 8, 0.3)));
    g.surf(K_PLAIN, 0.5, 0, 1.2); g.in(M(0, 0.202, 0), () => g.cbox(0.52, 0.01, 0.2, 0.002, (x, y, z) => mix(EH.ember, EH.magma, smooth(0.4, 0.7, noise3(x * 14, 1, z * 14)))));
    g.surf(K_PLAIN, 0.16, 0.35); g.in(M(0.1, 0.2, 0.02, 0, 0, -62), () => shard(g, 0.5, 0.05, 77));
  });
}
function ventPillar(g, f) {
  g.moss = 0;
  pad(g, 2, 2, 0.04, (x, y, z) => mul(rgb(0x2a2526), 0.6 + 0.6 * fbm3(x * 3, y * 3, z * 3, 2)), 9401, { sq: 4 });
  // the pillar: a twisted rope of black glass, knapped into facets and pierced by holes the vent sings in
  const PH = 4.4, R = (y) => lerp(0.5, 0.2, Math.pow(clamp(y / PH, 0, 1), 0.8)) + 0.16 * smooth(0.5, 0, y), ax = (y) => [0.12 * Math.sin(y * 1.5), 0.1 * Math.sin(y * 1.1 + 2)];
  const HOLES = [[0.9, 1.0, 0.17], [3.4, 1.55, 0.15], [1.9, 2.1, 0.14], [5.1, 2.5, 0.13], [0.3, 2.95, 0.12], [3.0, 3.3, 0.1], [4.6, 0.75, 0.13], [1.4, 3.7, 0.09]];
  const hole = (a, y) => { let m = 9; for (const [ha, hy, hr] of HOLES) { const d = Math.hypot(Math.atan2(Math.sin(a - ha), Math.cos(a - ha)) * R(y), y - hy) / hr; if (d < m) m = d; } return m; };
  const N = 7, twist = (y) => y * 0.85;
  g.surf(K_PLAIN, 0.14, 0.35);
  g.sheet(nq(49), nq(56), (u, v) => {
    const a = TAU - u * TAU, y = -0.08 + v * (PH + 0.08), w = TAU / N, b = a + twist(y), m = ((b % w) + w) % w - w / 2;
    let r = R(y) * (Math.cos(w / 2) / Math.cos(m)) * (1 + 0.1 * (noise3(Math.cos(a) * 2, y * 1.3, Math.sin(a) * 2) - 0.5));
    const h = hole(a, y);
    if (h < 1) r -= 0.26 * smooth(1, 0.5, h);
    if (v > 0.985) r *= 0.3;
    const c = ax(y);
    return [c[0] + Math.cos(a) * r, y, c[1] + Math.sin(a) * r];
  }, (x, y, z, nx, ny, nz) => {
    const c = ax(y), a = Math.atan2(z - c[1], x - c[0]), h = hole(a, y);
    if (h < 0.72) { g.glow = 1.5 * smooth(0.72, 0.2, h); return mix(EH.magma, EH.ember, smooth(0.7, 0.2, h)); }
    g.glow = y < 0.5 ? 0.9 * smooth(0.5, 0.05, y) * smooth(0.5, 0.75, noise3(x * 5, y * 3, z * 5)) : 0;
    if (g.glow > 0.2) return EH.ember;
    return glassCol(3)(x, y, z, nx, ny, nz);
  }, true);
  g.glow = 0;
  // the fissure it stands in, the ring of offering shards set point-up round it, sparks and haze off the top
  g.in(M(0, 0.045, 0), () => pool(g, 0.78, EMBERS, 7, 1.1, [0.05, 0.035, 0.04]));
  for (let k = 0; k < 11; k++) { const a = (k / 11) * TAU + 0.2, r = 0.82 + 0.05 * hash1(k, 3); g.in(M(Math.cos(a) * r, 0, Math.sin(a) * r, (hash1(k, 4) - 0.5) * 14, k * 77, (hash1(k, 5) - 0.5) * 14), () => shard(g, 0.26 + 0.2 * hash1(k, 6), 0.055, k + 40)); }
  for (const [x, z, h, r, sd] of [[0.6, -0.42, 1.7, 0.2, 1], [-0.55, 0.5, 1.15, 0.16, 2], [0.38, 0.62, 0.7, 0.12, 3]]) g.in(M(x, 0, z, 0, sd * 50, 0), () => {
    g.surf(K_PLAIN, 0.14, 0.35);
    limb(g, [[0, -0.08, 0], [0.05 * h, h * 0.4, 0.03 * h], [-0.03 * h, h * 0.75, 0.05 * h], [0.02 * h, h, 0]], [r, r * 0.8, r * 0.55, 0.01], { nu: 7, nv: nq(10), facets: 7, col: glassCol(sd + 5) });
    g.surf(K_PLAIN, 0.5, 0, 1.4); g.in(M(0.04 * h, h * 0.45, r * 0.72, 0, 0, 0), () => g.add(new THREE.OctahedronGeometry(r * 0.3, 0).scale(0.6, 1.6, 0.3), EH.ember));
  });
  for (let k = 0; k < 7; k++) { const a = (k / 7) * TAU + 0.6, r = 0.93; g.surf(K_PLAIN, 0.5, 0, 1.2); orb(g, Math.cos(a) * r, 0.06, Math.sin(a) * r, 0.035, EH.ember, 0.7, 0); }
  const top = ax(PH);
  g.surf(K_PLAIN, 0.5, 0, 1.6);
  for (let i = 0; i < 9; i++) orb(g, top[0] + (hash1(i, 1) - 0.5) * 0.5, PH + 0.1 + i * 0.09, top[1] + (hash1(i, 2) - 0.5) * 0.5, 0.018 + 0.014 * hash1(i, 3), EH.ember, 1, 0);
  if (f) { f.surf(K_PLAIN, 1, 0, 0.25); for (let i = 0; i < 4; i++) f.in(M(top[0] + 0.1 * i, PH + 0.15 + i * 0.3, top[1] + 0.05 * Math.sin(i * 2)), () => f.add(new THREE.IcosahedronGeometry(0.15 + 0.06 * i, 1).scale(1, 1.4, 1), mix([0.8, 0.25, 0.06], [0.3, 0.24, 0.22], i / 3))); }
}

// =====================================================================================================
// THE CANOPY LEAGUE OF NETTLEWICK: one great tree full of round doors, rope bridges, lanterns and red caps
// =====================================================================================================
const NW = { red: rgb(0xc8482a), leaf: rgb(0x2a6a4a), bark: rgb(0x6a4a30), barkLt: rgb(0x8a6a44), copper: rgb(0xb8703a), butter: rgb(0xe8c84a), glow: [1.0, 0.6, 0.16], plank: rgb(0xa8844e), paper: rgb(0xd8c08a) };
const NW_LEAF = [rgb(0x2f7a3a), rgb(0x3f8a34), rgb(0x2a6a4a), rgb(0x5a9a3a)];
const barkCol = (seed = 0, base = NW.bark) => (x, y, z) => mul(mix(base, NW.barkLt, 0.5 * noise3(x * 1.3 + seed, y * 0.6, z * 1.3)), 0.62 + 0.6 * noise3(x * 9 + seed, y * 1.3, z * 9));
/** a round gnome door or window on the local XY plane facing +Z */
function roundel(g, r, fill, glow = 0, frame = NW.barkLt, door = false) {
  g.surf(K_PLAIN, 0.6, 0, glow);
  g.in(M(0, 0, 0.012, 90, 0, 0), () => g.cyl(r, r, 0.001, nq(12), door ? (x, y, z) => mul(fill, 0.75 + 0.35 * hash1(Math.floor(x / (r * 0.45) + 9), 3)) : fill, false, true));
  g.surf(K_WOOD, 0.85); g.in(M(0, 0, 0.02), () => g.add(new THREE.TorusGeometry(r, r * 0.16, 5, nq(14)), woodTint(frame, r * 40)));
  if (door) { g.surf(K_PLAIN, 0.35, 0.9); g.in(M(r * 0.5, 0, 0.02), () => g.stud(r * 0.12, NW.butter, 6)); g.in(M(0, 0, 0.016), () => g.cbox(r * 1.9, r * 0.1, 0.012, 0.003, NW.copper)); }
  else { g.surf(K_WOOD, 0.85); g.in(M(0, 0, 0.016), () => { g.cbox(r * 2, r * 0.12, 0.012, 0.003, frame); g.cbox(r * 0.12, r * 2, 0.012, 0.003, frame); }); }
}
/** a gnome roof: a tall bent red cap on the local origin, R across */
function redCap(g, R, h, seed = 0, col = NW.red) {
  g.surf(K_ROOF, 0.85);
  rev(g, nq(16), nq(9), (a, t) => [lerp(R, 0.01, Math.pow(t, 0.75)) * (1 + 0.05 * Math.sin(a * 7 + seed)), h * t - 0.05 * R * Math.cos(t * Math.PI * 0.5)], (x, y, z) => mul(col, (0.75 + 0.3 * tri1(y / h * 7)) * (0.85 + 0.25 * noise3(x * 9, y * 9, z * 9))));
  g.surf(K_PLAIN, 0.4, 0.8); orb(g, 0, h + 0.03, 0, R * 0.12, NW.butter, 1, 0);
}
/** a red-capped toadstool with pale spots */
function toadstool(g, h, R, cap, seed = 0) {
  g.surf(K_PLAIN, 0.85);
  g.lathe([[R * 0.3, -0.02], [R * 0.2, h * 0.5], [R * 0.24, h]], 6, rgb(0xd8cfae));
  g.lathe([[R * 0.3, h * 0.96], [R, h], [R * 0.86, h + R * 0.34], [R * 0.45, h + R * 0.6], [0, h + R * 0.68]], nq(10), (x, y, z) => (cells3(x * 4 / R + seed, y * 4 / R, z * 4 / R) < 0.2 ? rgb(0xe8e2c8) : mul(cap, 0.8 + 0.3 * noise3(x * 9, y * 9, z * 9))));
}
/** a small cask standing on the local origin */
function cask(g, r, h, seed = 0) {
  const wood = rgb(0x7a5a38);
  g.surf(K_WOOD, 0.85);
  g.lathe([[r * 0.84, 0], [r, h * 0.3], [r, h * 0.7], [r * 0.84, h], [0, h - 0.015]], nq(10), (x, y, z) => mul(wood, 0.7 + 0.4 * hash1(Math.floor(Math.atan2(z, x) * 2.6 + 9), seed)));
  g.surf(K_PLAIN, 0.5, 0.85);
  for (const v of [0.2, 0.8]) g.lathe([[r * 0.93 + 0.004, (v - 0.04) * h], [r * 0.95 + 0.006, v * h], [r * 0.93 + 0.004, (v + 0.04) * h]], nq(10), IRON);
}
function boughHall(g) {
  g.moss = 0.9;
  pad(g, 5, 5, 0.05, (x, y, z) => mix(mul(rgb(0x4a6a2e), 0.7 + 0.5 * fbm3(x * 2.4, y * 3, z * 2.4, 2)), rgb(0x5a4a30), smooth(0.55, 0.75, noise3(x * 1.3, 4, z * 1.3)) * 0.7), 9501, { sq: 3.2 });
  // the trunk: as wide as a keep, buttressed with roots, full of round doors and lit windows
  const TH = 5.3, TR = (y) => (y < 4.7 ? lerp(1.12, 0.78, smooth(0, 4.7, y)) : 0.78 * Math.sqrt(Math.max(0.02, 1 - ((y - 4.7) / 0.62) ** 2)));
  const rad = (a, y) => TR(y) * (1 + 0.05 * Math.sin(a * 9 + 0.8 * noise3(Math.cos(a), y * 0.6, Math.sin(a)))) + 0.55 * smooth(1.1, 0, y) * (0.45 + 0.55 * Math.max(0, Math.sin(a * 2.5 + 0.6)) ** 2);
  g.surf(K_WOOD, 0.95);
  rev(g, nq(36), nq(24), (a, t) => { const y = -0.1 + t * (TH + 0.1); return [rad(a, y), y]; }, barkCol(1));
  g.in(onDrum(Math.PI / 2, rad(Math.PI / 2, 0.45) - 0.02, 0.47, -8), () => roundel(g, 0.4, NW.red, 0, NW.barkLt, true));
  g.surf(K_STONE, 0.9); g.in(M(0, 0.03, rad(Math.PI / 2, 0.05) + 0.12), () => g.cbox(0.7, 0.07, 0.4, 0.02, tintN(rgb(0x8a8474), 8, 0.3)));
  for (const [a, y, r] of [[2.3, 1.2, 0.17], [0.7, 1.5, 0.15], [1.57, 2.0, 0.2], [3.4, 2.4, 0.16], [5.6, 1.9, 0.17], [4.5, 1.1, 0.15], [0.2, 3.0, 0.15], [2.0, 3.5, 0.17], [4.0, 3.7, 0.15], [5.3, 4.2, 0.14], [1.2, 4.3, 0.13]]) g.in(onDrum(a, rad(a, y) - 0.015, y, -3), () => roundel(g, r, NW.glow, 1.0));
  // the outside stair: plank treads winding up the trunk to the first bough
  const A0 = Math.PI / 2 + 0.75, NS = 24, railPts = [];
  for (let k = 0; k < NS; k++) {
    const a = A0 + k * 0.2, y = 0.14 + k * 0.1, r = rad(a, y) + 0.2;
    g.surf(K_WOOD, 0.9);
    g.in(M(Math.cos(a) * r, y, Math.sin(a) * r, 0, -a / DEG, 0), () => g.cbox(0.46, 0.05, 0.24, 0.008, woodTint(NW.plank, k)));
    if (k % 3 === 0 || k === NS - 1) { g.in(M(Math.cos(a) * (r + 0.2), y, Math.sin(a) * (r + 0.2)), () => g.cyl(0.02, 0.016, 0.42, 5, NW.barkLt, false, true)); railPts.push([Math.cos(a) * (r + 0.2), y + 0.4, Math.sin(a) * (r + 0.2)]); }
  }
  rope(g, railPts, 0.012, rgb(0xb89c68), 4);
  // three great boughs, each carrying a railed deck; rope bridges from deck to deck; lanterns everywhere
  const DECKS = [[A0 + NS * 0.2 + 0.25, 2.62], [A0 + NS * 0.2 + 1.75, 3.45], [A0 + NS * 0.2 + 3.25, 4.25]], DR = 1.72, dc = DECKS.map(([a, y]) => [Math.cos(a) * DR, y, Math.sin(a) * DR]);
  DECKS.forEach(([a, y], i) => {
    const ca = Math.cos(a), sa = Math.sin(a);
    g.surf(K_WOOD, 0.95);
    limb(g, [[ca * 0.5, y - 0.75, sa * 0.5], [ca * 1.2, y - 0.3, sa * 1.2], [ca * 1.9, y - 0.22, sa * 1.9], [ca * 2.3, y + 0.5, sa * 2.3]], [0.36, 0.26, 0.17, 0.05], { nu: nq(9), nv: nq(12), amp: 0.08, seed: i, col: barkCol(i + 2) });
    g.in(M(dc[i][0], y, dc[i][2]), () => {
      roundDeck(g, 0.58, NW.plank, i);
      ringRail(g, 0.54, 0.3, 9, NW.barkLt, i * 5, [a + Math.PI, 0.5]);
      g.surf(K_WOOD, 0.9); g.in(M(ca * 0.4, 0, sa * 0.4), () => g.cyl(0.022, 0.018, 0.75, 5, NW.bark, false, true));
      g.in(M(ca * 0.4, 0.78, sa * 0.4), () => glim(g, 1.3, NW.glow, 1.4, NW.copper));
      if (i === 1) g.in(M(-ca * 0.1, 0, -sa * 0.1), () => cask(g, 0.11, 0.24, 3));
    });
    g.in(M(ca * 2.3, y + 0.62, sa * 2.3), () => leafClump(g, 0.66, 9520 + i, NW_LEAF, 3));
  });
  for (let i = 0; i < 2; i++) {
    const a = dc[i], b = dc[i + 1], d = Math.hypot(b[0] - a[0], b[2] - a[2]), ux = (b[0] - a[0]) / d, uz = (b[2] - a[2]) / d, p = [a[0] + ux * 0.56, a[1], a[2] + uz * 0.56], q = [b[0] - ux * 0.56, b[1], b[2] - uz * 0.56];
    for (const e of [-1, 1]) { slung(g, [p[0] - uz * e * 0.16, p[1] + 0.3, p[2] + ux * e * 0.16], [q[0] - uz * e * 0.16, q[1] + 0.3, q[2] + ux * e * 0.16], 0.2); }
    g.surf(K_WOOD, 0.9);
    for (let k = 0; k < 9; k++) { const t = (k + 0.5) / 9; g.in(M(lerp(p[0], q[0], t), lerp(p[1], q[1], t) - 0.2 * Math.sin(t * Math.PI), lerp(p[2], q[2], t), 0, Math.atan2(ux, uz) / DEG, 0), () => g.cbox(0.36, 0.03, 0.14, 0.006, woodTint(NW.plank, k + i * 9))); }
    g.in(M((p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + 0.1, (p[2] + q[2]) / 2), () => glim(g, 1, NW.glow, 1.3, NW.copper));
  }
  // the crown: boughs lifting a canopy of leaf, with the trunk's own tip rising through it to the watch-cupola
  const rnd = rng(9530);
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * TAU + 0.5, L = 1.5 + 0.5 * rnd(), yT = 5.5 + 0.7 * rnd(), ca = Math.cos(a), sa = Math.sin(a);
    g.surf(K_WOOD, 0.95);
    limb(g, [[ca * 0.4, 4.5, sa * 0.4], [ca * 0.95, 5.0, sa * 0.95], [ca * L, yT, sa * L]], [0.27, 0.17, 0.05], { nu: nq(7), nv: nq(8), amp: 0.08, seed: k, col: barkCol(k + 7) });
    g.in(M(ca * L, yT + 0.15, sa * L), () => leafClump(g, 0.88, 9540 + k, NW_LEAF, 4));
    g.in(M(ca * (L + 0.1) * 0.62, yT - 0.05 + 0.3 * rnd(), sa * (L + 0.1) * 0.62, 0, 0, 0), () => leafClump(g, 0.66, 9560 + k, NW_LEAF, 2));
    if (k % 2 === 0) g.in(M(ca * L * 0.9, yT - 0.45, sa * L * 0.9), () => glim(g, 1.2, NW.glow, 1.4, NW.copper));
  }
  g.surf(K_WOOD, 0.95);
  g.in(M(0, TH - 0.3, 0), () => g.cyl(0.42, 0.36, 1.1, nq(12), barkCol(15), false, true));
  const CY = TH + 0.8;
  g.in(M(0, CY, 0), () => {
    roundDeck(g, 0.62, NW.plank, 7); ringRail(g, 0.58, 0.26, 10, NW.barkLt, 31);
    g.surf(K_PLASTER, 0.9); g.cyl(0.36, 0.36, 0.5, nq(12), tintN(NW.paper, 6, 0.2), false, false);
    for (let k = 0; k < 4; k++) g.in(onDrum(k * 1.5708 + 0.4, 0.36, 0.28), () => roundel(g, 0.1, NW.glow, 1.2));
    g.in(M(0, 0.46, 0), () => redCap(g, 0.6, 1.05, 3));
    g.in(M(0, 1.5, 0), () => pennon(g, 0.5, 0.42, NW.butter, NW.leaf, { knob: NW.butter }));
  });
  // the water-wheel, turned by sap running from a spout in the trunk
  const WX = -1.95, WZ = 0.75, WY = 0.72;
  g.in(M(WX, WY, WZ), () => {
    g.surf(K_WOOD, 0.9);
    for (const e of [-1, 1]) { g.in(M(0, 0, e * 0.13), () => g.add(new THREE.TorusGeometry(0.56, 0.035, 5, nq(18)), woodTint(NW.barkLt, e))); for (let k = 0; k < 4; k++) g.in(M(0, 0, e * 0.13, 0, 0, k * 45), () => g.cbox(1.1, 0.04, 0.03, 0.006, woodTint(NW.plank, k))); }
    for (let k = 0; k < 10; k++) g.in(M(0, 0, 0, 0, 0, k * 36), () => g.in(M(0.56, 0, 0, 0, 0, 20), () => g.cbox(0.2, 0.025, 0.3, 0.005, woodTint(NW.plank, k + 9))));
    g.in(M(0, 0, -0.3, 90, 0, 0), () => g.cyl(0.05, 0.05, 0.6, 6, NW.bark, true, true));
    for (const e of [-1, 1]) for (const s of [-1, 1]) g.beamTo([s * 0.35, -WY, e * 0.26], [0, 0.02, e * 0.26], 0.05, 0.05, 0.008, woodTint(NW.bark, e + s), 1);
  });
  g.surf(K_WOOD, 0.9);
  g.beamTo([-0.85, 1.62, WZ], [WX - 0.05, 1.42, WZ], 0.07, 0.16, 0.01, woodTint(NW.barkLt, 4), 2);
  g.surf(K_PLAIN, 0.2, 0, 0.7);
  g.tube([[WX - 0.05, 1.44, WZ], [WX - 0.14, 1.36, WZ], [WX - 0.17, 1.2, WZ]], [0.035, 0.03, 0.02], 5, [0.95, 0.62, 0.12], true);
  g.in(M(WX, 0.035, WZ), () => { g.surf(K_PLAIN, 0.15, 0.2, 0.3); g.cyl(0.6, 0.6, 0.001, nq(14), (x, y, z) => mul([0.6, 0.36, 0.08], 0.7 + 0.5 * noise3(x * 6, 1, z * 6)), false, true); });
  // round the foot: toadstools, a bench, casks from the brewery
  for (const [x, z, s, sd] of [[1.5, 1.5, 0.9, 1], [-1.3, -1.6, 0.7, 2], [1.9, -0.9, 0.6, 3], [1.72, 1.62, 0.5, 4]]) g.in(M(x, 0, z), () => toadstool(g, 0.3 * s, 0.2 * s, NW.red, sd));
  for (const [x, z] of [[0.95, 1.75], [1.2, 1.9]]) g.in(M(x, 0, z), () => cask(g, 0.13, 0.28, x * 9));
  for (const [x, z, r, sd] of [[-1.9, -0.7, 0.34, 1], [2.0, 0.6, 0.3, 2], [0.2, -2.0, 0.36, 3]]) g.in(M(x, 0.12, z), () => leafClump(g, r, 9580 + sd, NW_LEAF, 3, { bloom: sd === 2 ? NW.butter : null }));
}
function gliderMast(g) {
  g.moss = 0.5;
  pad(g, 2, 2, 0.04, (x, y, z) => mul(rgb(0x4a6a2e), 0.7 + 0.5 * fbm3(x * 2.4, y * 3, z * 2.4, 2)), 9601, { sq: 3 });
  // the mast: one tall trunk stayed by three props, lashed where they meet
  const MH = 5.0, PY = 3.95;
  g.surf(K_WOOD, 0.95);
  log(g, 0.11, 0.07, MH, 9602, { seg: nq(8), bark: NW.bark });
  for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.5; logTo(g, [Math.cos(a) * 0.82, -0.05, Math.sin(a) * 0.82], [Math.cos(a) * 0.06, 2.5, Math.sin(a) * 0.06], 0.06, 0.045, 9603 + k, { seg: 6, bark: NW.barkLt }); }
  for (const y of [2.45, 1.3, PY - 0.3]) g.in(M(0, y, 0), () => lashing(g, 0.12, 3, 0.014));
  for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.5; g.beamTo([Math.cos(a) * 0.5, 1.03, Math.sin(a) * 0.5], [Math.cos(a + 2.094) * 0.5, 1.03, Math.sin(a + 2.094) * 0.5], 0.04, 0.04, 0.008, woodTint(NW.barkLt, k), 1); }
  // the launching platform, with its rail and a little red-capped lookout's hutch
  g.in(M(0, PY, 0), () => {
    roundDeck(g, 0.6, NW.plank, 3); ringRail(g, 0.56, 0.28, 10, NW.barkLt, 3, [0, 0.45]);
    for (let k = 0; k < 4; k++) { const a = k * 1.5708 + 0.8; g.surf(K_WOOD, 0.9); g.beamTo([Math.cos(a) * 0.1, -0.5, Math.sin(a) * 0.1], [Math.cos(a) * 0.5, -0.06, Math.sin(a) * 0.5], 0.04, 0.04, 0.006, woodTint(NW.bark, k), 1); }
    g.in(M(-0.28, 0.5, 0.3), () => glim(g, 1.2, NW.glow, 1.4, NW.copper));
  });
  // the sprung launching arm, bent back by a rope to the masthead, a seed-wing glider parked on it
  const A = [0.1, PY + 0.1, 0], B = [1.05, PY + 0.95, 0];
  g.surf(K_WOOD, 0.85);
  g.beamTo(A, B, 0.06, 0.05, 0.01, woodTint(NW.barkLt, 9), 3);
  g.surf(K_PLAIN, 0.4, 0.85);
  { const pts = []; for (let i = 0; i <= 28; i++) { const t = i / 28, an = t * TAU * 4; pts.push([0.2 + t * 0.3 + 0.0 * Math.cos(an), PY + 0.02 + t * 0.26 + Math.cos(an) * 0.07, Math.sin(an) * 0.07]); } g.tube(pts, 0.012, 4, NW.copper, true); }
  slung(g, B, [0, MH - 0.1, 0], 0.08, 0.01);
  g.in(M(B[0] - 0.12, B[1] + 0.02, 0, 0, 0, 38), () => g.in(M(0, 0, 0, 50, 0, 0), () => {
    // the glider: one asymmetric seed-wing, veined, with a pod for the pilot at its root
    g.surf(K_CLOTH, 0.8);
    g.sheet(nq(12), 4, (u, v) => { const w = 0.44 * Math.sin(Math.pow(u, 0.7) * Math.PI) * (1 - 0.3 * u) + 0.03; return [-0.15 + u * 1.75, 0.06 + 0.08 * u * u + 0.04 * Math.sin(v * Math.PI), (v - 0.28) * w * 2]; },
      (x, y, z, nx, ny, nz, u, v) => mul(Math.abs(v - 0.28) < 0.04 || tri1(u * 9 + Math.abs(v - 0.28) * 2.2) > 0.9 ? rgb(0x6a4a28) : mix(NW.paper, rgb(0xc89a4a), u), 0.85 + 0.25 * noise3(x * 12, 2, z * 12)));
    g.surf(K_CLOTH, 0.9); orb(g, -0.16, 0.0, 0, 0.15, (x, y, z) => mul(NW.barkLt, 0.7 + 0.5 * tri1(y * 30 + x * 8)), 0.85, 1);
    g.surf(K_PLAIN, 0.8); orb(g, -0.16, 0.14, 0, 0.055, NW.red, 1.2, 0);
    g.surf(K_WOOD, 0.9); g.beamTo([-0.1, 0.02, 0.05], [0.6, 0.1, 0.1], 0.02, 0.02, 0.004, NW.bark, 1); g.beamTo([-0.1, 0.02, -0.05], [0.5, 0.1, -0.12], 0.02, 0.02, 0.004, NW.bark, 1);
  }));
  // winch and basket lift, a wind-sock at the masthead, bunting down to the ground
  g.in(M(-0.55, 0, -0.5, 0, 35, 0), () => {
    g.surf(K_WOOD, 0.9);
    for (const e of [-1, 1]) { g.beamTo([e * 0.2, 0, -0.14], [e * 0.2, 0.42, 0], 0.045, 0.045, 0.008, woodTint(NW.bark, e), 1); g.beamTo([e * 0.2, 0, 0.14], [e * 0.2, 0.42, 0], 0.045, 0.045, 0.008, woodTint(NW.bark, e + 2), 1); }
    g.in(M(-0.17, 0.4, 0, 0, 0, -90), () => g.cyl(0.07, 0.07, 0.34, nq(8), (x, y, z) => mul(rgb(0xb89c68), 0.7 + 0.4 * tri1(y * 40)), true, true));
    g.surf(K_PLAIN, 0.4, 0.85); g.tube([[0.2, 0.4, 0], [0.3, 0.4, 0], [0.3, 0.52, 0], [0.38, 0.52, 0]], 0.014, 4, NW.copper, true);
  });
  ladder(g, [-0.28, 0, 0.62], [-0.2, PY - 0.02, 0.5], 0.26, 9620, NW.barkLt);
  g.in(M(0.55, 0, -0.55), () => {
    g.surf(K_CLOTH, 0.95); g.lathe([[0.14, 0], [0.2, 0.06], [0.22, 0.2], [0.19, 0.22], [0.17, 0.08], [0, 0.05]], nq(10), (x, y, z) => mul(NW.paper, 0.6 + 0.6 * tri1(Math.atan2(z, x) * 4 + y * 50)));
    g.surf(K_PLAIN, 0.7); for (let i = 0; i < 6; i++) orb(g, Math.cos(i * 1.05) * 0.09, 0.2 + (i % 2) * 0.05, Math.sin(i * 1.05) * 0.09, 0.055, i % 3 ? rgb(0x7a5a2a) : NW.leaf, 1.25, 0);
  });
  g.in(M(-0.1, 0.07, -0.78, 4, 12, 0), () => {
    g.surf(K_CLOTH, 0.8);
    g.sheet(nq(10), 3, (u, v) => { const w = 0.3 * Math.sin(Math.pow(u, 0.7) * Math.PI) * (1 - 0.3 * u) + 0.03; return [-0.6 + u * 1.25, 0.03 * Math.sin(u * 7), (v - 0.28) * w * 2]; },
      (x, y, z, nx, ny, nz, u, v) => mul(Math.abs(v - 0.28) < 0.05 || tri1(u * 9 + Math.abs(v - 0.28) * 2.2) > 0.9 ? rgb(0x6a4a28) : mix(NW.paper, rgb(0xc89a4a), u), 0.85 + 0.25 * noise3(x * 12, 2, z * 12)));
    g.surf(K_WOOD, 0.9); for (const x of [-0.35, 0.3]) g.in(M(x, -0.04, 0), () => g.cbox(0.05, 0.06, 0.5, 0.008, woodTint(NW.bark, x * 9)));
  });
  const LX = 0.62, LZ = 0.0;
  g.surf(K_WOOD, 0.9); g.beamTo([0.3, PY - 0.03, 0.0], [LX + 0.08, PY + 0.16, LZ], 0.04, 0.04, 0.006, NW.bark, 1);
  rope(g, [[LX, PY + 0.14, LZ], [LX, 1.75, LZ]], 0.01, rgb(0xb89c68), 4);
  g.in(M(LX, 1.75, LZ), () => {
    for (let k = 0; k < 3; k++) rope(g, [[0, 0, 0], [Math.cos(k * 2.094) * 0.17, -0.3, Math.sin(k * 2.094) * 0.17]], 0.008, rgb(0xb89c68), 3);
    g.surf(K_CLOTH, 0.95); g.lathe([[0.12, -0.56], [0.17, -0.5], [0.19, -0.32], [0.17, -0.3], [0.15, -0.48], [0, -0.52]], nq(10), (x, y, z) => mul(NW.paper, 0.6 + 0.6 * tri1(Math.atan2(z, x) * 4 + y * 50)));
  });
  g.in(M(0, MH, 0), () => {
    g.surf(K_PLAIN, 0.4, 0.8); g.lathe([[0.03, 0], [0.05, 0.03], [0.02, 0.07], [0, 0.1]], 6, NW.butter);
    g.surf(K_CLOTH, 0.9);
    g.sheet(nq(10), nq(8), (u, v) => { const a = u * TAU, r = lerp(0.11, 0.04, v); return [0.06 + v * 0.75, -0.08 - 0.3 * v * v + Math.cos(a) * r, Math.sin(a) * r + 0.06 * Math.sin(v * 5)]; }, (x, y, z, nx, ny, nz, u, v) => mul(Math.floor(v * 5) % 2 ? NW.red : [0.9, 0.88, 0.8], 0.85 + 0.2 * Math.sin(u * TAU)), true);
  });
  for (const [bx, bz, sd] of [[-0.92, 0.9, 1], [0.92, -0.92, 2]]) {
    const pts = slung(g, [0, MH - 0.25, 0], [bx, 0.05, bz], 0.5, 0.008, rgb(0xb89c68), 16);
    g.surf(K_CLOTH, 0.9);
    for (let i = 1; i < 16; i++) { const p = pts[i]; g.in(M(p[0], p[1], p[2], 0, sd * 45 + 90, 0), () => g.poly([[-0.055, 0, 0], [0.055, 0, 0], [0, -0.14, 0.01]], 0, 0, 1, [NW.red, NW.butter, NW.leaf][i % 3])); }
  }
}

// =====================================================================================================
// THE WARDENS OF THE BRINE VIGIL: tarred stone, riveted iron, oilskin ochre, the green light of the ward-lamps
// =====================================================================================================
const BV = { tar: rgb(0x2a2e33), ochre: rgb(0xc89a2a), black: rgb(0x1e2226), pewter: rgb(0x8a9298), ward: [0.02, 0.62, 0.26], wardDk: [0.06, 0.4, 0.24], oak: rgb(0x5a4632), stone: rgb(0x7a7e80) };
const pewterCol = (seed = 0, c = BV.pewter) => (x, y, z) => mul(c, 0.62 + 0.55 * noise3(x * 15 + seed, y * 15, z * 15));
const ironCol = (seed = 0) => (x, y, z) => mix(mul([0.1, 0.105, 0.115], 0.7 + 0.7 * noise3(x * 15 + seed, y * 15, z * 15)), RUST, 0.35 * smooth(0.55, 0.8, noise3(x * 5 + seed, y * 5, z * 5)));
/** a ward-lamp: ring handle, cap, a green glass and a cage, hanging at the local origin (its ring) */
function wardLamp(g, s) {
  g.surf(K_PLAIN, 0.45, 0.85);
  g.in(M(0, -0.05 * s, 0), () => g.add(new THREE.TorusGeometry(0.05 * s, 0.012 * s, 4, 10), IRON));
  g.in(M(0, -0.2 * s, 0), () => g.lathe([[0.12, 0], [0.13, 0.02], [0.05, 0.08], [0.02, 0.1]].map(([r, y]) => [r * s, y * s]), 6, pewterCol()));
  g.in(M(0, -0.46 * s, 0), () => g.lathe([[0.07, 0], [0.11, 0.02], [0.11, 0.05]].map(([r, y]) => [r * s, y * s]), 6, pewterCol()));
  for (let q = 0; q < 6; q++) g.in(M(Math.cos(q * 1.047) * 0.1 * s, -0.31 * s, Math.sin(q * 1.047) * 0.1 * s), () => g.cbox(0.012 * s, 0.22 * s, 0.012 * s, 0.002, IRON));
  g.surf(K_PLAIN, 0.3, 0, 0.9); g.in(M(0, -0.41 * s, 0), () => g.lathe([[0.085 * s, 0], [0.085 * s, 0.21 * s]], 6, BV.ward));
}
function wardBeacon(g) {
  g.moss = 0.5;
  pad(g, 2, 2, 0.06, rockCol(rgb(0x6a6e6c), 3, 0.5), 9701, { sq: 3 });
  // the tower: squat, round, tarred black, banded in oilskin ochre; an oak door, slits lit green
  const tar = rgb(0x30343a), R = 0.6, TH = 2.7, st = stoneStyle(0x30343a, { course: 0.18, len: [0.26, 0.46], cell: 0.16 / qual(), seed: 9702, var: 0.25, mortar: [0.015, 0.015, 0.018], pal: [tar, mul(tar, 0.75), mul(tar, 1.3), mix(tar, rgb(0x4a5a66), 0.4), mul(tar, 0.6)] });
  drumWall(g, R, 0, TH, st, 9703);
  g.surf(K_STONE, 0.9);
  g.lathe([[R + 0.1, -0.05], [R + 0.1, 0.14], [R + 0.02, 0.2]], nq(20), tintN(BV.stone, 7, 0.3));
  g.surf(K_PLAIN, 0.8);
  for (const y of [1.1, 2.15]) g.lathe([[R + 0.006, y], [R + 0.022, y + 0.02], [R + 0.022, y + 0.2], [R + 0.006, y + 0.22]], nq(20), (x, yy, z) => mul(BV.ochre, 0.75 + 0.35 * noise3(x * 9, yy * 9, z * 9)));
  g.in(onDrum(Math.PI / 2, R + 0.012, 0.2), () => {
    g.surf(K_WOOD, 0.85); g.in(M(0, 0.36, 0), () => g.cbox(0.4, 0.72, 0.03, 0.006, (x, y, z) => mul(BV.oak, 0.7 + 0.4 * hash1(Math.floor(x / 0.1 + 9), 1))));
    g.surf(K_PLAIN, 0.5, 0.85); for (const y of [0.16, 0.56]) g.in(M(0, y, 0.02), () => g.cbox(0.4, 0.045, 0.012, 0.003, IRON));
    g.surf(K_STONE, 0.9); g.in(M(0, 0.78, 0.02), () => g.cbox(0.56, 0.1, 0.1, 0.012, tintN(BV.stone, 7, 0.3)));
    g.in(M(0.3, 0.95, 0.04), () => wardLamp(g, 0.7));
  });
  for (const [a, y] of [[Math.PI / 2, 1.65], [0.2, 1.55], [3.3, 1.7], [4.6, 0.8]]) { g.surf(K_PLAIN, 0.5, 0, 1.2); g.in(onDrum(a, R + 0.004, y), () => { g.cbox(0.07, 0.3, 0.012, 0.002, BV.ward); g.surf(K_STONE, 0.9); g.in(M(0, -0.17, 0.01), () => g.cbox(0.14, 0.04, 0.04, 0.006, BV.stone)); }); }
  // the iron gallery on its brackets
  const GY = TH, GR = 0.92;
  g.surf(K_PLAIN, 0.6, 0.8);
  g.lathe([[R - 0.02, GY - 0.12], [GR - 0.06, GY - 0.03], [GR, GY - 0.03], [GR, GY + 0.03], [0, GY + 0.03]], nq(20), ironCol(1));
  for (let k = 0; k < 8; k++) g.in(onDrum((k / 8) * TAU + 0.2, R, GY - 0.3), () => g.beamTo([0, 0, 0], [0, 0.26, GR - R - 0.04], 0.03, 0.03, 0.006, IRON, 1));
  for (let k = 0; k < 14; k++) { const a = (k / 14) * TAU; g.in(M(Math.cos(a) * (GR - 0.03), GY + 0.03, Math.sin(a) * (GR - 0.03)), () => g.cyl(0.013, 0.013, 0.32, 4, IRON, false, true)); }
  for (const y of [0.2, 0.35]) g.in(M(0, GY + y, 0, 90, 0, 0), () => g.add(new THREE.TorusGeometry(GR - 0.03, 0.012, 4, nq(22)), IRON));
  // the lamp: a great green glass under a conical cap, a ring on top to carry it by
  g.surf(K_STONE, 0.9); g.in(M(0, GY + 0.03, 0), () => g.cyl(0.46, 0.44, 0.22, nq(14), tintN(BV.tar, 9, 0.4), false, true));
  const LY = GY + 0.25;
  g.surf(K_PLAIN, 0.2, 0, 1.0);
  g.in(M(0, LY, 0), () => g.lathe([[0.38, 0], [0.4, 0.3], [0.38, 0.62]], nq(14), (x, y, z) => mul(BV.ward, 0.7 + 0.5 * tri1(Math.atan2(z, x) / TAU * 8 + 0.25) * (0.7 + 0.3 * Math.sin(y * 9)))));
  g.surf(K_PLAIN, 0.5, 0.85);
  for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; g.in(M(Math.cos(a) * 0.4, LY + 0.31, Math.sin(a) * 0.4), () => g.cbox(0.03, 0.64, 0.03, 0.005, IRON)); }
  g.in(M(0, LY + 0.3, 0, 90, 0, 0), () => g.add(new THREE.TorusGeometry(0.405, 0.014, 4, nq(16)), IRON));
  g.surf(K_ROOF, 0.6, 0.5);
  g.lathe([[0.6, LY + 0.58], [0.56, LY + 0.66], [0.3, LY + 0.98], [0.1, LY + 1.25], [0.06, LY + 1.32], [0, LY + 1.34]], nq(16), (x, y, z) => mul(Math.floor(Math.atan2(z, x) / TAU * 8 + 8) % 2 ? BV.ochre : BV.black, 0.8 + 0.3 * noise3(x * 9, y * 9, z * 9)));
  g.surf(K_PLAIN, 0.45, 0.85); g.in(M(0, LY + 1.42, 0), () => g.add(new THREE.TorusGeometry(0.1, 0.022, 5, 12), pewterCol()));
  // the signal mast with its ochre flags, and the landing boat on chocks at the foot
  g.in(M(-0.5, GY + 0.03, -0.62), () => {
    g.surf(K_WOOD, 0.85); g.cyl(0.03, 0.02, 2.5, 6, woodTint(BV.oak, 3), false, true);
    g.in(M(0, 1.9, 0, 0, 30, 0), () => g.beam(0.9, 0.03, 0.03, 0.006, woodTint(BV.oak, 5), 1));
    for (const [y, c1, c2, len] of [[2.42, BV.ochre, BV.black, 0.5], [1.86, BV.black, BV.ochre, 0.38], [1.42, BV.ochre, null, 0.34]]) g.in(M(0.02, y, 0, 0, -20, 0), () => ribbon(g, len, 0.24, c1, y * 3, 0.12, c2));
    rope(g, [[0.38, 1.9, -0.22], [0.02, 0.3, 0]], 0.007, rgb(0xb89c68), 3); rope(g, [[-0.38, 1.9, 0.22], [0.02, 0.3, 0]], 0.007, rgb(0xb89c68), 3);
  });
  g.in(M(0.74, 0.2, -0.1, 0, 82, 6), () => {
    g.surf(K_WOOD, 0.85);
    g.sheet(nq(12), 6, (u, v) => { const x = (u - 0.5) * 1.15, w = 0.19 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u - 0.45) / 0.55, 2.4)), 0.6), a = (v - 0.5) * Math.PI; return [x, -Math.cos(a) * 0.16 * (0.5 + 0.5 * w / 0.19) + 0.16, Math.sin(a) * w]; },
      (x, y, z, nx, ny, nz, u, v) => mul(Math.abs(v - 0.5) > 0.42 ? BV.ochre : BV.black, 0.8 + 0.4 * tri1(v * 6)));
    for (const x of [-0.25, 0.2]) g.in(M(x, 0.13, 0), () => g.cbox(0.05, 0.02, 0.3, 0.004, woodTint(BV.oak, x * 9)));
    for (const x of [-0.3, 0.3]) for (const e of [-1, 1]) g.in(M(x, -0.1, e * 0.12, e * 25, 0, 0), () => g.cbox(0.06, 0.24, 0.05, 0.008, woodTint(BV.oak, x * 5 + e)));
  });
  for (const [x, z, r, sd] of [[-0.8, 0.75, 0.16, 1], [-0.85, -0.2, 0.12, 2]]) g.in(M(x, 0, z, 0, sd * 80, 0), () => boulder(g, r, r * 0.7, r * 0.9, 9720 + sd, rgb(0x5a5e5c), 12));
}
function riftSeal(g, f) {
  g.moss = 0.6;
  pad(g, 3, 3, 0.03, (x, y, z) => mul(rgb(0x4a4c48), 0.7 + 0.5 * fbm3(x * 3, y * 3, z * 3, 2)), 9801, { sq: 4 });
  // the well-head: a kerb of grey stone ten paces across, its inner lip scored by claws
  const RO = 1.3, RI = 1.0, KH = 0.42, st = stoneStyle(0x7a7e80, { course: 0.14, len: [0.3, 0.52], cell: 0.17 / qual(), seed: 9802 });
  drumWall(g, RO, 0, KH, st, 9803);
  g.surf(K_STONE, 0.88);
  rev(g, nq(48), 6, (a, t) => [lerp(RO + 0.03, RI, t), KH + 0.03 - (t > 0.99 ? 0.02 : 0)], (x, y, z) => {
    const a = Math.atan2(z, x), d = Math.hypot(x, z), k = Math.floor((a / TAU) * 16 + 16);
    return mul(k % 4 === 1 ? (Math.floor(d * 14) % 2 ? BV.ochre : BV.black) : mix(BV.stone, rgb(0x9a9c94), hash1(k, 3)), (Math.abs((a / TAU) * 16 + 16 - k - 0.5) > 0.46 ? 0.5 : 1) * (0.82 + 0.3 * noise3(x * 9, 1, z * 9)));
  });
  g.lathe([[RO + 0.03, KH - 0.04], [RO + 0.03, KH + 0.03]], nq(40), tintN(BV.stone, 7, 0.3));
  g.lathe([[RI, KH + 0.01], [RI, 0.1]], nq(32), (x, y, z) => mul(rgb(0x2a2c2c), 0.6 + 0.6 * noise3(x * 9, y * 9, z * 9)));
  g.surf(K_PLAIN, 1);
  for (const [a, sd] of [[0.7, 1], [2.9, 2], [4.4, 3]]) for (let i = -1; i <= 1; i++) g.in(M(Math.cos(a + i * 0.07) * 1.13, KH + 0.034, Math.sin(a + i * 0.07) * 1.13, 0, -a / DEG + 8 * sd, 0), () => g.poly([[-0.17, 0, -0.012], [0.15, 0, -0.02], [0.19, 0, 0], [0.15, 0, 0.02], [-0.17, 0, 0.012]], 0, 1, 0, [0.04, 0.04, 0.045]));
  // green light leaking round the rim of the lid
  g.surf(K_PLAIN, 0.6, 0, 1.6);
  g.lathe([[RI + 0.001, 0.2], [RI - 0.05, 0.3], [RI - 0.1, 0.33]], nq(32), BV.ward);
  // the lid: a shallow dome of riveted iron plates, dented from below, a ward-lamp boss at its centre
  const LR = 0.94, lidY = (r) => 0.33 + 0.2 * Math.cos((r / LR) * Math.PI / 2) + 0.012 * Math.sin(r * 19);
  g.surf(K_PLAIN, 0.55, 0.85);
  rev(g, nq(32), nq(8), (a, t) => { const r = LR * t; return [r, lidY(r) + (t > 0.2 ? 0.035 * Math.max(0, Math.cos((a - 1.2) * 2.2)) ** 6 * Math.sin(t * Math.PI) : 0)]; }, (x, y, z) => {
    const a = Math.atan2(z, x), d = Math.hypot(x, z), k = (a / TAU) * 8 + 8, seam = Math.abs(k - Math.floor(k) - 0.5) > 0.47 || Math.abs(d - 0.5) < 0.012;
    return seam ? [0.02, 0.022, 0.024] : ironCol(Math.floor(k) * 3)(x, y, z);
  });
  g.lathe([[LR, lidY(LR) + 0.012], [LR + 0.03, lidY(LR)], [LR, lidY(LR) - 0.04]], nq(32), ironCol(9));
  for (let k = 0; k < 8; k++) for (const [r, da] of [[0.84, 0.1], [0.84, 0.39], [0.84, 0.68], [0.56, 0.2], [0.56, 0.58], [0.44, 0.39]]) { const a = (k / 8) * TAU + da; g.in(M(Math.cos(a) * r, lidY(r) + 0.004, Math.sin(a) * r, -90, 0, 0), () => g.stud(0.022, [0.16, 0.165, 0.17], 5, 0.6)); }
  g.lathe([[0.26, lidY(0.26)], [0.24, 0.6], [0.17, 0.64], [0.17, 0.6], [0, 0.6]], nq(12), pewterCol(2));
  g.surf(K_PLAIN, 0.3, 0, 0.95); g.lathe([[0.13, 0.62], [0.15, 0.72], [0.13, 0.84]], 8, BV.ward);
  g.surf(K_PLAIN, 0.45, 0.85);
  for (let q = 0; q < 8; q++) g.in(M(Math.cos(q * 0.785) * 0.15, 0.73, Math.sin(q * 0.785) * 0.15), () => g.cbox(0.016, 0.24, 0.016, 0.003, IRON));
  g.lathe([[0.17, 0.84], [0.18, 0.87], [0.06, 0.95], [0.02, 0.98]], 8, pewterCol(4));
  g.in(M(0, 1.04, 0), () => g.add(new THREE.TorusGeometry(0.06, 0.016, 4, 10), IRON));
  // eight heavy chains from the lid to ring-bolts in the kerb
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU + 0.39, ca = Math.cos(a), sa = Math.sin(a);
    links(g, [[ca * 0.66, lidY(0.66) + 0.03, sa * 0.66], [ca * 0.95, lidY(0.9) + 0.06, sa * 0.95], [ca * 1.17, KH + 0.08, sa * 1.17]], 0.1, [0.07, 0.072, 0.08]);
    for (const [r, y] of [[0.64, lidY(0.64) + 0.03], [1.19, KH + 0.06]]) g.in(M(ca * r, y, sa * r, 0, -a / DEG + 90, 0), () => g.add(new THREE.TorusGeometry(0.055, 0.02, 4, 8), IRON));
  }
  // four ward-lamps on posts stand round it
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.in(M(x * 1.3, 0, z * 1.3, 0, Math.atan2(-x, -z) / DEG, 0), () => {
    g.surf(K_PLAIN, 0.55, 0.85);
    g.cyl(0.035, 0.025, 1.25, 5, ironCol(x + z * 2), false, true);
    g.lathe([[0.09, 0], [0.05, 0.06], [0.035, 0.1]], 6, IRON);
    g.tube([[0, 1.22, 0], [0, 1.36, 0.08], [0, 1.34, 0.2]], 0.016, 4, IRON, true);
    g.in(M(0, 1.36, 0.2), () => wardLamp(g, 0.75));
    g.surf(K_CLOTH, 0.9); g.in(M(0, 0.8, 0.03), () => rag(g, 0.12, 0.3, BV.ochre, x * 3 + z, 0.3, BV.black));
  });
  if (f) { f.surf(K_PLAIN, 1, 0, 0.7); for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.3; f.in(M(Math.cos(a) * 0.99, 0.4, Math.sin(a) * 0.99, 0, -a / DEG, 0), () => f.add(new THREE.IcosahedronGeometry(0.1, 1).scale(0.7, 0.9 + 0.8 * hash1(i, 3), 2.2), [0.04, 0.5, 0.26])); } }
}

// =====================================================================================================
// THE CONCORDAT OF THE UNBROKEN LAW: white stone ruled in gilt, black banners, bells, the plumb-level
// =====================================================================================================
const CC = { white: rgb(0xf0ead8), shade: rgb(0xc8c0a8), black: rgb(0x26262e), gilt: rgb(0xe8c040), steel: rgb(0xd8c890), glow: [1.0, 0.92, 0.6], bronze: rgb(0x6a4a26) };
const whiteCol = (seed = 0, c = CC.white) => (x, y, z) => mul(c, 0.9 + 0.13 * fbm3(x * 2.1 + seed, y * 2.1, z * 2.1, 2));
const giltCol = (x, y, z) => mul(CC.gilt, 0.72 + 0.5 * noise3(x * 24, y * 24, z * 24));
/** wall: the plumb-level: a square frame with a plumb-line and bob */
function plumbLevel(g, s, col = giltCol, glow = 0) {
  g.surf(K_PLAIN, 0.3, 0.9, glow);
  for (const [x, y, w, h] of [[0, 0.3, 0.68, 0.07], [0, -0.3, 0.68, 0.07], [-0.3, 0, 0.07, 0.6], [0.3, 0, 0.07, 0.6]]) g.in(M(x * s, y * s, 0.02), () => g.cbox(w * s, h * s, 0.03, 0.006, col));
  g.in(M(0, 0.02 * s, 0.02), () => g.cbox(0.02 * s, 0.5 * s, 0.014, 0.003, col));
  g.in(M(0, -0.2 * s, 0.022), () => prism(g, [[-0.07 * s, 0.06 * s], [0.07 * s, 0.06 * s], [0, -0.12 * s]], 0.03, col, [0, 0]));
}
/** a robed judge in stone standing on the local origin, s tall */
function judge(g, s, seed = 0, col = CC.white) {
  const c = whiteCol(seed, mul(col, 0.94));
  g.surf(K_STONE, 0.8);
  g.lathe([[0.17, 0], [0.18, 0.04], [0.12, 0.3], [0.13, 0.52], [0.16, 0.66], [0.15, 0.74], [0.06, 0.8]].map(([r, y]) => [r * s, y * s]), nq(8), (x, y, z) => mul(c(x, y, z), 0.8 + 0.25 * tri1(Math.atan2(z, x) * 1.6)));
  orb(g, 0, 0.87 * s, 0, 0.075 * s, c, 1.15, 1);
  g.in(M(0, 0.96 * s, 0), () => g.cyl(0.08 * s, 0.065 * s, 0.1 * s, 6, c, false, true));
  g.in(M(0, 0.52 * s, 0.13 * s, -14, 0, 0), () => g.cbox(0.17 * s, 0.24 * s, 0.03 * s, 0.006, c));
  for (const e of [-1, 1]) g.tube([[e * 0.15 * s, 0.7 * s, 0], [e * 0.16 * s, 0.5 * s, 0.08 * s], [e * 0.07 * s, 0.5 * s, 0.14 * s]], 0.04 * s, 5, c, true);
}
function highTribunal(g) {
  g.moss = 0.15;
  pad(g, 4, 6, 0.02, tintN(rgb(0x9a947f), 3, 0.3, 2), 9901, { sq: 6 });
  // the platform and the broad stair up to the porch
  const BY = 0.44, st = stoneStyle(0xe6dfcc, { course: 0.22, len: [0.4, 0.7], cell: 0.24 / qual(), seed: 9902, var: 0.06 });
  g.in(M(0, 0, -0.5), () => { stoneBox(g, 1.86, 2.36, 0, BY, st, 9903); g.surf(K_STONE, 0.85); lidTop(g, 1.86, 2.36, BY, whiteCol(1, CC.shade)); });
  g.surf(K_STONE, 0.85);
  for (let k = 0; k < 5; k++) { const yk = (BY * (5 - k)) / 6; box(g, 0, yk / 2, 1.86 + 0.1 + k * 0.19, 2.5, yk, 0.2, whiteCol(k + 2, mul(CC.white, 0.96 - k * 0.012)), 0.01); }
  for (const e of [-1, 1]) box(g, e * 1.36, 0.3, 2.34, 0.22, 0.6, 0.98, whiteCol(8 + e), 0.02);
  // the hall: windowless, pilastered, under a low roof of pale lead
  const HX = 1.3, Z0 = -2.72, Z1 = 0.5, HT = 2.5, zc = (Z0 + Z1) / 2, zl = Z1 - Z0;
  box(g, 0, (BY + HT) / 2, zc, HX * 2, HT - BY, zl, whiteCol(3), 0.01);
  box(g, 0, BY + 0.09, zc, HX * 2 + 0.1, 0.18, zl + 0.1, whiteCol(4, CC.shade), 0.02);
  box(g, 0, HT + 0.07, zc, HX * 2 + 0.18, 0.14, zl + 0.18, whiteCol(5), 0.03);
  for (const e of [-1, 1]) for (let i = 0; i < 6; i++) { const z = Z0 + 0.25 + i * ((zl - 0.5) / 5); box(g, e * (HX + 0.02), (BY + HT) / 2 + 0.02, z, 0.08, HT - BY - 0.1, 0.17, whiteCol(i + 9, mul(CC.white, 1.02)), 0.012); g.surf(K_PLAIN, 0.3, 0.9); box(g, e * (HX + 0.03), HT - 0.12, z, 0.09, 0.05, 0.2, giltCol, 0.006); g.surf(K_STONE, 0.85); }
  for (let i = 0; i < 4; i++) box(g, -0.975 + i * 0.65, (BY + HT) / 2 + 0.02, Z0 - 0.02, 0.17, HT - BY - 0.1, 0.08, whiteCol(i + 20), 0.012);
  g.surf(K_PLAIN, 0.3, 0.9);
  for (const y of [BY + 0.62, BY + 1.24]) { for (const e of [-1, 1]) box(g, e * (HX + 0.004), y, zc, 0.012, 0.03, zl - 0.2, giltCol, 0.002); box(g, 0, y, Z0 - 0.004, HX * 2 - 0.2, 0.03, 0.012, giltCol, 0.002); }
  g.surf(K_ROOF, 0.6, 0.3);
  g.in(M(0, HT + 0.14, zc), () => prism(g, [[-HX - 0.1, 0], [HX + 0.1, 0], [0, 0.46]], zl + 0.2, (x, y, z) => mul(rgb(0xa8a89a), 0.85 + 0.25 * tri1(z * 3.2)), [0, 0.1]));
  // the low gilded dome on its drum, a lantern on top
  const DZ = -1.3, DY = HT + 0.42;
  g.surf(K_STONE, 0.85); g.in(M(0, 0, DZ), () => g.lathe([[0.82, DY - 0.2], [0.82, DY + 0.2], [0.88, DY + 0.22], [0.88, DY + 0.28], [0.8, DY + 0.3]], nq(22), whiteCol(6)));
  g.surf(K_PLAIN, 0.8); for (let k = 0; k < 12; k++) g.in(M(0, 0, DZ).multiply(onDrum((k / 12) * TAU, 0.824, DY + 0.06)), () => g.cbox(0.09, 0.2, 0.01, 0.002, CC.black));
  g.surf(K_PLAIN, 0.28, 0.9, 0.08);
  g.in(M(0, DY + 0.3, DZ), () => rev(g, nq(24), nq(7), (a, t) => [0.8 * Math.cos(t * Math.PI / 2 * 0.93), 0.48 * Math.sin(t * Math.PI / 2 * 0.93)], (x, y, z) => mul(CC.gilt, (0.74 + 0.4 * tri1(Math.atan2(z, x) / TAU * 16)) * (0.85 + 0.3 * noise3(x * 12, y * 12, z * 12)))));
  g.in(M(0, DY + 0.76, DZ), () => {
    g.surf(K_STONE, 0.85); g.cyl(0.16, 0.16, 0.05, 8, whiteCol(7), false, true);
    for (let k = 0; k < 6; k++) g.in(M(Math.cos(k * 1.047) * 0.12, 0.05, Math.sin(k * 1.047) * 0.12), () => g.cyl(0.02, 0.02, 0.22, 4, CC.white, false, false));
    g.surf(K_PLAIN, 0.5, 0, 1.4); orb(g, 0, 0.16, 0, 0.07, CC.glow, 1.3, 0);
    g.surf(K_PLAIN, 0.28, 0.9); g.lathe([[0.18, 0.27], [0.16, 0.3], [0.05, 0.42], [0.02, 0.56], [0, 0.58]], 8, giltCol); orb(g, 0, 0.6, 0, 0.04, CC.gilt, 1, 0);
  });
  // the porch: six columns, judges standing between them, a pediment carrying the plumb-level
  const PZ = 1.5;
  for (let i = 0; i < 6; i++) g.in(M(-1.25 + i * 0.5, BY, PZ), () => columnOn(g, HT - BY - 0.02, 0.1, whiteCol(i + 30), whiteCol(i + 40, mul(CC.white, 0.96))));
  for (const e of [-1, 1]) g.in(M(e * 1.25, BY, 0.98), () => columnOn(g, HT - BY - 0.02, 0.1, whiteCol(50 + e), whiteCol(52 + e, mul(CC.white, 0.96))));
  g.surf(K_STONE, 0.85);
  box(g, 0, HT + 0.1, 1.08, 2.92, 0.22, 1.24, whiteCol(11), 0.02);
  g.surf(K_PLAIN, 0.3, 0.9); box(g, 0, HT + 0.1, 1.705, 2.7, 0.045, 0.012, giltCol, 0.002);
  g.surf(K_STONE, 0.85);
  g.in(M(0, HT + 0.21, 1.08), () => prism(g, [[-1.5, 0], [1.5, 0], [1.5, 0.05], [0, 0.6], [-1.5, 0.05]], 1.26, whiteCol(12), [0, 0.15]));
  g.in(M(0, HT + 0.44, 1.715), () => plumbLevel(g, 0.42));
  for (const [x, sd] of [[-1.0, 1], [-0.5, 2], [0.5, 3], [1.0, 4]]) g.in(M(x, BY, PZ + 0.02), () => { g.surf(K_STONE, 0.85); g.in(M(0, 0.1, 0), () => g.cbox(0.3, 0.2, 0.3, 0.02, whiteCol(sd, CC.shade))); g.in(M(0, 0.2, 0), () => judge(g, 1.0, sd)); });
  // the great door: dark bronze, studded in gilt, a lamp above it
  g.in(M(0, BY, Z1 + 0.012), () => {
    g.surf(K_PLAIN, 0.45, 0.8); g.in(M(0, 0.72, 0), () => g.cbox(0.78, 1.44, 0.03, 0.006, (x, y, z) => mul(CC.bronze, (Math.abs(x) < 0.012 ? 0.4 : 1) * (0.75 + 0.4 * noise3(x * 9, y * 9, 3)))));
    g.surf(K_PLAIN, 0.3, 0.9); for (const e of [-1, 1]) for (let j = 0; j < 4; j++) for (let i = 0; i < 2; i++) g.in(M(e * (0.12 + i * 0.17), 0.22 + j * 0.34, 0.016), () => g.stud(0.026, CC.gilt, 5));
    g.surf(K_STONE, 0.85); archFrame(g, 0.86, 1.55, 'round', whiteCol(60), { t: 0.05 });
  });
  // two square bell-towers flanking the porch, gilt caps, black-and-gold banners down their fronts
  for (const e of [-1, 1]) g.in(M(e * 1.52, BY, 0.86), () => {
    const TW = 0.62, TT = 3.75;
    g.surf(K_STONE, 0.85);
    g.in(M(0, TT / 2, 0), () => g.cbox(TW, TT, TW, 0.012, whiteCol(13 + e)));
    for (const y of [1.45, 2.75, TT]) g.in(M(0, y, 0), () => g.cbox(TW + 0.1, 0.09, TW + 0.1, 0.02, whiteCol(15 + y)));
    for (let s = 0; s < 4; s++) g.in(M(0, 0, 0, 0, s * 90, 0).multiply(M(0, 2.88, TW / 2 + 0.004)), () => {
      archFrame(g, 0.3, 0.72, 'round', whiteCol(70 + s), { t: 0.03, fill: [0.03, 0.03, 0.04], fillRough: 1 });
      g.surf(K_PLAIN, 0.3, 0.9); g.in(M(0, 0.2, 0.01), () => g.lathe([[0.1, 0], [0.09, 0.03], [0.06, 0.13], [0.03, 0.2], [0, 0.24]], 6, giltCol, 0, Math.PI));
    });
    g.surf(K_PLAIN, 0.28, 0.9, 0.06);
    g.in(M(0, TT + 0.045, 0, 0, 45, 0), () => g.lathe([[0.5, 0], [0.5, 0.05], [0.26, 0.42], [0.06, 0.95], [0, 1.0]], 4, giltCol));
    orb(g, 0, TT + 1.08, 0, 0.05, CC.gilt, 1, 0);
    g.in(M(0, 2.6, TW / 2 + 0.01), () => hanging(g, 0.36, 1.5, CC.black, CC.gilt, { device: CC.gilt, point: true, bar: CC.gilt }));
  });
  // set out on the steps: the stone dock where the accused stands, and the lectern the sentence is read from
  g.in(M(-0.72, 0.18, 2.42), () => {
    g.surf(K_STONE, 0.85);
    for (const [x, z, w, d] of [[0, 0.2, 0.5, 0.06], [-0.22, 0, 0.06, 0.4], [0.22, 0, 0.06, 0.4]]) g.in(M(x, 0.3, z), () => g.cbox(w, 0.6, d, 0.012, whiteCol(x * 9 + 80, CC.shade)));
    g.in(M(0, 0.62, 0.2), () => g.cbox(0.56, 0.05, 0.1, 0.012, whiteCol(84)));
    g.surf(K_PLAIN, 0.5, 0.85); links(g, [[-0.2, 0.5, -0.18], [0, 0.4, -0.2], [0.2, 0.5, -0.18]], 0.05, [0.07, 0.07, 0.08]);
  });
  g.in(M(0.72, 0.18, 2.5), () => {
    g.surf(K_STONE, 0.85); g.lathe([[0.14, 0], [0.14, 0.05], [0.06, 0.1], [0.05, 0.62], [0.1, 0.68]], 6, whiteCol(90));
    g.in(M(0, 0.74, 0, 24, 0, 0), () => { g.cbox(0.4, 0.04, 0.3, 0.008, whiteCol(91)); g.surf(K_PLAIN, 0.8); g.in(M(0, 0.03, 0), () => g.cbox(0.3, 0.02, 0.22, 0.004, (x) => (Math.abs(x) < 0.01 ? CC.black : [0.9, 0.87, 0.78]))); });
  });
}
/** the flat top of a box (hx x hz half sizes) at height y */
function lidTop(g, hx, hz, y, col) { g.poly([[-hx, y, -hz], [-hx, y, hz], [hx, y, hz], [hx, y, -hz]], 0, 1, 0, col); }
function statuteStele(g) {
  g.moss = 0.1;
  // the stepped base
  g.surf(K_STONE, 0.85);
  for (const [w, y, h] of [[0.86, 0.05, 0.1], [0.66, 0.15, 0.1], [0.5, 0.26, 0.12]]) box(g, 0, y, 0, w, h, w, whiteCol(w * 9), 0.014);
  // the slab: four faces cut with close lines of gilt script
  const Y0 = 0.32, Y1 = 2.25, W0 = 0.19, W1 = 0.15;
  for (let s = 0; s < 4; s++) g.in(M(0, 0, 0, 0, s * 90, 0), () => {
    g.surf(K_STONE, 0.7, 0.3, 0.12);
    g.sheet(nq(14), nq(52), (u, v) => { const w = lerp(W0, W1, v); return [(u - 0.5) * 2 * w, lerp(Y0, Y1, v), w]; }, (x, y, z, nx, ny, nz, u, v) => {
      const row = (y - Y0) / 0.062, fr = row - Math.floor(row), ri = Math.floor(row), niche = s === 0 && Math.abs(x) < 0.062 && y > 0.86 && y < 1.08;
      if (niche) return [0.03, 0.028, 0.03];
      if (Math.abs(u - 0.5) < 0.4 && fr > 0.25 && fr < 0.7 && v > 0.03 && v < 0.95 && hash1(Math.floor(u * 28), ri, s) > 0.3 && hash1(Math.floor(u * 7 + ri * 0.37), ri, s + 9) > 0.14) return mul(CC.gilt, 0.95);
      return mul(CC.white, 0.9 + 0.12 * noise3(x * 8 + s, y * 8, 2));
    });
  });
  g.surf(K_STONE, 0.85);
  box(g, 0, Y1 + 0.04, 0, W1 * 2 + 0.07, 0.08, W1 * 2 + 0.07, whiteCol(3), 0.014);
  // the lamp niche at eye height
  g.in(M(0, 0.86, lerp(W0, W1, 0.29) + 0.004), () => {
    archFrame(g, 0.13, 0.23, 'round', whiteCol(5), { t: 0.012 });
    g.surf(K_PLAIN, 0.5, 0.85); g.in(M(0, 0.01, 0), () => g.lathe([[0.03, 0], [0.035, 0.02], [0.012, 0.035]], 6, CC.gilt));
    g.surf(K_PLAIN, 1, 0, 1.6); g.in(M(0, 0.04, 0), () => g.lathe([[0.016, 0], [0.02, 0.025], [0, 0.085]], 5, CC.glow));
  });
  // the bronze plumb-level on top, facing both ways
  g.surf(K_PLAIN, 0.4, 0.85); g.in(M(0, Y1 + 0.08, 0), () => g.cyl(0.03, 0.022, 0.08, 5, CC.bronze, false, true));
  for (const ry of [0, 180]) g.in(M(0, Y1 + 0.34, 0, 0, ry, 0), () => plumbLevel(g, 0.5, (x, y, z) => mul(mix(CC.bronze, CC.gilt, 0.55), 0.75 + 0.45 * noise3(x * 20, y * 20, z * 20))));
}

// =====================================================================================================
// THE SUNDERING RITE OF THE EMBER VEIN: scorched stone, charred posts, red rags, chains, everything broken
// =====================================================================================================
const PYRE = [[1.0, 0.45, 0.06], [1.0, 0.2, 0.02], [0.75, 0.06, 0.01]];
const SR = { ash: rgb(0x4a4244), stone: rgb(0x7a706c), red: rgb(0x9a1414), char: rgb(0x2a2226), copper: rgb(0x5a3a2a), ember: [1.0, 0.36, 0.08] };
const scorch = (seed = 0, c = SR.stone, y0 = 0.4, y1 = 1.4) => (x, y, z) => mix(mul(c, 0.72 + 0.5 * fbm3(x * 3.3 + seed, y * 3.3, z * 3.3, 2)), [0.035, 0.03, 0.03], 0.85 * smooth(0.35, 0.75, noise3(x * 2.2 + seed, y * 2.2, z * 2.2) + 0.25 * smooth(y0, y1, y)));
/** a crown lying on the local origin: a gold band with points, some snapped off */
function crown(g, r, seed = 0) {
  g.surf(K_PLAIN, 0.32, 0.9, 0.05);
  const gold = (x, y, z) => mul(GOLD, 0.6 + 0.6 * noise3(x * 40 + seed, y * 40, z * 40));
  g.lathe([[r, 0], [r * 1.04, r * 0.1], [r * 1.04, r * 0.5], [r, r * 0.55], [r * 0.9, r * 0.5], [r * 0.9, 0.02]], nq(12), gold, 0, TAU * (seed % 2 ? 0.82 : 1));
  for (let k = 0; k < 8; k++) if (hash1(k, seed) > 0.3) { const a = (k / 8) * TAU * (seed % 2 ? 0.8 : 1); g.in(M(Math.cos(a) * r * 0.97, r * 0.5, Math.sin(a) * r * 0.97), () => g.lathe([[r * 0.16, 0], [r * 0.05, r * 0.5], [0, r * 0.62]], 4, gold)); }
}
function brokenAltar(g) {
  g.moss = 0;
  // scorched paving, blood-channels cut in it from the altar to the edge
  pad(g, 3, 3, 0.04, (x, y, z) => { const ch = Math.min(Math.abs(x) + (Math.abs(z) > 0.2 ? 0 : 9), Math.abs(z) + (Math.abs(x) > 0.2 ? 0 : 9), Math.abs(Math.abs(x) - Math.abs(z)) * 0.7 + (Math.hypot(x, z) > 0.5 ? 0 : 9)); const flag = (Math.floor(x / 0.42 + 9) + Math.floor(z / 0.42 + 9)) % 2; return ch < 0.035 && Math.hypot(x, z) < 1.42 ? mul(SR.red, 0.55) : mul(SR.ash, (0.62 + 0.14 * flag) * (0.7 + 0.5 * fbm3(x * 3, y * 3, z * 3, 2))); }, 10001, { sq: 5, nu: 72, nv: 14 });
  // the altar: one great table of stone split clean in two, the halves heaved apart, fire in the crack
  for (const e of [-1, 1]) g.in(M(e * 0.52, 0, 0, 0, e * 4, e * -13), () => {
    g.surf(K_STONE, 0.9);
    g.in(M(e * 0.06, 0.14, 0), () => g.cbox(0.84, 0.3, 1.06, 0.03, scorch(e, mul(SR.stone, 0.85))));
    g.in(M(0, 0.6, 0), () => g.cbox(0.66, 0.62, 0.86, 0.03, scorch(e + 3)));
    g.in(M(e * 0.04, 0.98, 0), () => g.cbox(0.92, 0.16, 1.16, 0.035, scorch(e + 6, mul(SR.stone, 1.08))));
    // the broken faces: raw stone teeth, glowing where the fire licks them
    for (let i = 0; i < 6; i++) g.in(M(-e * 0.4, 0.3 + 0.14 * (i % 3) + 0.2 * hash1(i, 3), -0.42 + i * 0.17, 0, 0, e * (78 + 20 * hash1(i, 4))), () => thorn(g, 0.16 + 0.12 * hash1(i, 5), 0.09, scorch(i, mul(SR.stone, 0.6), -1, 0), { rough: 0.9, metal: 0, m: 4 }));
    // carved rings on each end, cracked across
    for (const s of [-1, 1]) g.in(M(0, 0.6, s * 0.435, 0, s > 0 ? 0 : 180, 0), () => { g.surf(K_PLAIN, 0.8, 0.3); g.add(new THREE.TorusGeometry(0.19, 0.03, 4, nq(14), TAU * 0.82).rotateZ(Math.PI * 0.68), mul(SR.copper, 1.2)); });
    g.surf(K_CLOTH, 0.95); g.in(M(e * 0.3, 1.06, 0.2, -90, 0, 0), () => rag(g, 0.3, 0.75, SR.red, e + 4, 0.5, SR.char));
  });
  g.in(M(0, 0.05, 0), () => pool(g, 0.34, PYRE, 5, 1.1));
  for (const [z, s, sd] of [[-0.25, 1.25, 1], [0.22, 1.5, 2], [0.02, 1.05, 3]]) g.in(M(0, 0.06, z), () => fire(g, s, PYRE, sd, 1.15));
  // the broken ring of the rite, raised behind the altar on a stump of wall
  g.in(M(0, 0, -1.02), () => {
    g.surf(K_STONE, 0.9); g.in(M(0, 0.2, 0), () => g.cbox(0.9, 0.4, 0.34, 0.03, scorch(11)));
    g.surf(K_PLAIN, 0.75, 0.6);
    g.in(M(0, 1.22, 0), () => g.add(new THREE.TorusGeometry(0.78, 0.085, 6, nq(26), TAU * 0.86).rotateZ(Math.PI * 0.5 + TAU * 0.07), rustCol(3)));
    g.surf(K_PLAIN, 0.6, 0, 1.3);
    g.tube([[0.02, 2.02, 0], [-0.06, 1.75, 0.01], [0.05, 1.5, 0], [-0.03, 1.28, 0.01], [0.02, 1.05, 0]], [0.012, 0.03, 0.034, 0.026, 0.008], 4, SR.ember, true);
    for (const a of [0.5, 1.2, 2.3, 3.6, 4.5, 5.4]) g.in(M(Math.cos(a) * 0.78, 1.22 + Math.sin(a) * 0.78, 0, 0, 0, a / DEG - 90), () => thorn(g, 0.22, 0.04, rustCol(a), { rough: 0.7, metal: 0.6, m: 4 }));
  });
  // the ring of charred posts hung with red rags and chains
  const posts = [];
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU + 0.39, r = 1.3, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 1.35 + 0.5 * hash1(k, 7);
    if (Math.abs(a - Math.PI * 1.5) < 0.3) continue;
    g.in(M(x, 0, z, (hash1(k, 8) - 0.5) * 12, k * 50, (hash1(k, 9) - 0.5) * 12), () => stake(g, 0.055, h, k + 100, [0.04, 0.035, 0.035], [0.14, 0.1, 0.08]));
    g.in(M(x * 0.97, h * 0.88, z * 0.97, 0, 90 - a / DEG, 0), () => rag(g, 0.2, 0.5 + 0.3 * hash1(k, 10), mul(SR.red, 0.8 + 0.4 * hash1(k, 11)), k, 0.6));
    posts.push([x, h * 0.8, z]);
  }
  for (let i = 0; i < posts.length; i += 2) { const a = posts[i], b = posts[(i + 1) % posts.length]; links(g, [a, [(a[0] + b[0]) / 2, Math.min(a[1], b[1]) - 0.4, (a[2] + b[2]) / 2], b], 0.085, [0.06, 0.055, 0.055]); }
  // at the foot: a heap of broken crowns, sceptres and seals
  g.in(M(0.1, 0.03, 1.08), () => {
    const hgt = goldPile(g, 0.5, 0.3, 0.14, 7, 26);
    g.in(M(-0.16, hgt(-0.16, 0.02), 0.02, 18, 30, -24), () => crown(g, 0.13, 1));
    g.in(M(0.2, hgt(0.2, -0.04), -0.04, -70, 10, 20), () => crown(g, 0.11, 2));
    g.in(M(0.52, 0, 0.08, 0, 50, 8), () => crown(g, 0.12, 3));
    g.surf(K_PLAIN, 0.32, 0.9);
    g.beamTo([-0.5, 0.03, 0.2], [-0.12, 0.14, 0.14], 0.026, 0.026, 0.006, GOLD, 1); g.beamTo([-0.02, 0.17, 0.12], [0.2, 0.2, 0.2], 0.026, 0.026, 0.006, GOLD, 1);
    orb(g, 0.24, 0.21, 0.21, 0.05, rgb(0xb02030), 1, 0);
    g.surf(K_PLAIN, 0.6, 0.2);
    for (const [x, z, sd] of [[-0.36, -0.1, 1], [0.38, 0.2, 2], [0.0, 0.28, 3]]) g.in(M(x, hgt(x, z) + 0.012, z, sd * 7 - 14, sd * 50, 0), () => g.cyl(0.06, 0.06, 0.016, 8, (xx, yy, zz) => (Math.abs(xx - 0.01 * sd) < 0.008 ? [0.04, 0.03, 0.03] : mul(SR.red, 1.2)), true, true));
  });
}
function crownPyre(g) {
  g.moss = 0;
  pad(g, 2, 2, 0.04, (x, y, z) => mul(SR.ash, 0.55 + 0.6 * fbm3(x * 3, y * 3, z * 3, 2)), 10101, { sq: 4 });
  // the head of a king's colossus, fallen on its crown, the neck broken open and used as a hearth
  const head = geoOnce('sunderingHead', () => {
    const c = 0x8a8078, d = 0x1a1414, gl = 0x9a8650, P = [];
    P.push(S.ellipsoid(0.44, 0.52, 0.5).at(0, 0.05, 0).color(c).tint(0.2, 5));
    P.push(S.box(0.56, 0.44, 0.5, 0.16).at(0, -0.36, 0.1).color(c).blend(0.1));
    P.push(S.cyl(0.3, 0.5, 0.06).at(0, -0.72, -0.06).color(c).blend(0.08));
    P.push(S.box(0.9, 0.14, 0.3, 0.06).at(0, 0.16, 0.44).color(c).blend(0.05));
    P.push(S.capsule([0, 0.14, 0.52], [0, -0.16, 0.7], 0.075, 0.12).color(c).blend(0.04));
    P.push(...S.mirrorX([S.ellipsoid(0.13, 0.085, 0.1).at(0.2, 0.02, 0.46).color(d).cut(0.03)]));
    P.push(...S.mirrorX([S.ellipsoid(0.085, 0.045, 0.06).at(0.2, 0.01, 0.43).color(c).blend(0.01)]));
    P.push(...S.mirrorX([S.ellipsoid(0.13, 0.11, 0.1).at(0.25, -0.17, 0.4).color(c).blend(0.05)]));
    P.push(S.ellipsoid(0.2, 0.05, 0.1).at(0, -0.3, 0.52).color(c).blend(0.03));
    P.push(S.box(0.34, 0.03, 0.14, 0.006).at(0, -0.31, 0.6).color(d).cut(0.012));
    P.push(S.ellipsoid(0.3, 0.34, 0.2).at(0, -0.6, 0.36).color(c).blend(0.08).bump(0.02, 16, 'ridges'));
    P.push(S.cone(0.2, 0.05, 0.3, 0.03).rot(180, 0, 0).at(0, -0.92, 0.36).color(c).blend(0.08).bump(0.02, 16, 'ridges'));
    P.push(...S.mirrorX([S.ellipsoid(0.07, 0.16, 0.11).at(0.46, -0.04, 0.02).color(c).blend(0.03)]));
    P.push(S.cyl(0.5, 0.2, 0.03).at(0, 0.38, 0).color(gl).pbr(0.55, 0.5).blend(0.015));
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + 0.39; P.push(S.cone(0.1, 0.03, 0.34, 0.02).at(Math.cos(a) * 0.45, 0.62, Math.sin(a) * 0.45).color(gl).pbr(0.55, 0.5).blend(0.02)); }
    P.push(S.box(0.05, 1.0, 1.4, 0.008).rot(0, 0, 24).at(0.2, 0.4, 0).color(d).cut(0.012));
    P.push(S.box(0.04, 0.5, 0.5, 0.006).rot(8, 0, -30).at(-0.24, 0.0, 0.42).color(d).cut(0.01));
    P.push(S.ellipsoid(0.22, 0.2, 0.22).at(0, -0.98, -0.06).color(0x2a0c06).cut(0.03));
    P.push(S.ellipsoid(0.5, 0.3, 0.6).at(0, -0.85, -0.1).color(0x16100e).paint(0.2, 0));
    P.push(S.ellipsoid(0.26, 0.3, 0.26).at(-0.36, -0.2, 0.36).color(0x1c1614).paint(0.2, 0));
    return buildPartGeometry({ prims: P }, { res: 27 * qual() * qual(), ao: 0.8 });
  });
  const HM = M(0.12, 0.74, 0.05, 0, -24, -113, 1.2);
  g.surf(K_STONE, 0.92); g.in(HM, () => g.add(head));
  // one shoulder under it, robed, and the rubble of the rest
  g.in(M(-0.38, 0, -0.22, 0, 30, 0), () => boulder(g, 0.5, 0.3, 0.42, 10110, mul(SR.stone, 0.8), 14));
  for (const [x, z, r, sd] of [[0.8, 0.72, 0.16, 1], [-0.75, 0.7, 0.2, 2], [0.72, -0.76, 0.22, 3], [0.2, 0.9, 0.1, 4]]) g.in(M(x, 0, z, 0, sd * 70, 0), () => boulder(g, r, r * 0.7, r * 0.85, 10111 + sd, mul(SR.stone, 0.75), 10));
  // the pyre in the hollow of the neck
  const neck = new THREE.Vector3(0, -0.98, -0.06).applyMatrix4(HM);
  g.in(M(neck.x, neck.y - 0.02, neck.z), () => {
    g.surf(K_WOOD, 0.95); for (let k = 0; k < 5; k++) g.in(M(0, 0.02, 0, 0, k * 72, 58), () => g.cbox(0.6, 0.06, 0.06, 0.01, charCol(k)));
    fire(g, 1.7, PYRE, 3, 1.15);
    for (const [x, z, s, sd] of [[0.14, 0.05, 1.1, 1], [-0.12, -0.08, 1.25, 2]]) g.in(M(x, 0, z), () => fire(g, s, PYRE, sd, 1.15));
    g.in(M(0, 1.5, 0), () => smoke(g, 0.13, 1.0, 4, [0.3, 0.09, 0.03], [0.12, 0.11, 0.12], 4, 0.35));
  });
  // three charred poles lashed over it, hung with chains and hooks
  const apex = [neck.x + 0.05, 3.5, neck.z];
  for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.9; logTo(g, [Math.cos(a) * 0.92, -0.05, Math.sin(a) * 0.92], [apex[0] - Math.cos(a) * 0.1, apex[1] + 0.25, apex[2] - Math.sin(a) * 0.1], 0.05, 0.035, 10120 + k, { seg: 6, bark: [0.045, 0.04, 0.04], heart: [0.12, 0.09, 0.07] }); }
  g.in(M(apex[0], apex[1] - 0.08, apex[2]), () => lashing(g, 0.09, 3, 0.016));
  for (const [dx, dz, len, sd] of [[0.2, 0.12, 0.95, 1], [-0.22, 0.1, 0.7, 2], [0.02, -0.24, 1.15, 3]]) {
    const p = [apex[0] + dx, apex[1] - 0.45 - 0.3 * Math.hypot(dx, dz), apex[2] + dz];
    links(g, [p, [p[0], p[1] - len, p[2]]], 0.075, [0.06, 0.055, 0.055]);
    g.surf(K_PLAIN, 0.5, 0.85); g.in(M(p[0], p[1] - len - 0.1, p[2], 0, sd * 60, 0), () => g.add(new THREE.TorusGeometry(0.07, 0.016, 4, 9, Math.PI * 1.35).rotateZ(Math.PI * 0.6), IRON));
  }
  g.in(M(apex[0] - 0.3, 2.3, apex[2] + 0.3, 0, 40, 0), () => rag(g, 0.26, 0.8, SR.red, 3, 0.6, SR.char));
}

// =====================================================================================================
// THE EQUINOX CIRCLE OF THE EVEN SCALE: everything in two halves, dawn (flowering) and dusk (bare, frosted)
// =====================================================================================================
const EQ = { sage: rgb(0x5a7a52), violet: rgb(0x4a3a5a), bronze: rgb(0x7a6a4a), bone: rgb(0xd8d0b8), glow: [0.72, 0.6, 1.0], stone: rgb(0x8a8c84), frost: rgb(0xc8d4e0), turf: rgb(0x4f7a34), bare: rgb(0x5a5660), bloom: rgb(0xf0b8d0) };
const EQ_LEAF = [rgb(0x4a7a34), rgb(0x5a8a3c), rgb(0x3f6a34), rgb(0x6a9a4a)];
const bronzeCol = (seed = 0) => (x, y, z) => mix(mul(EQ.bronze, 0.75 + 0.5 * noise3(x * 18 + seed, y * 18, z * 18)), rgb(0x4a8a70), 0.3 * smooth(0.55, 0.8, noise3(x * 6 + seed, y * 6, z * 6)));
const twoGround = (seed = 0) => (x, y, z) => {
  const n = fbm3(x * 2.6 + seed, y * 3, z * 2.6, 2), dawn = x < 0;
  return dawn ? mix(mul(EQ.turf, 0.7 + 0.5 * n), EQ.bloom, cells3(x * 5, 0.5, z * 5) < 0.1 ? 0.8 : 0) : mix(mul(EQ.bare, 0.7 + 0.5 * n), EQ.frost, 0.6 * smooth(0.45, 0.7, noise3(x * 3 + 5, 2, z * 3)));
};
/** a shallow hanging pan on the local origin (its rim at y = 0), R across, with n chains gathered at `top` above it */
function scalePan(g, R, top, n, col, chainS = 0.06) {
  g.surf(K_PLAIN, 0.5, 0.75);
  g.lathe([[0, -R * 0.36], [R * 0.5, -R * 0.3], [R * 0.9, -R * 0.1], [R, 0], [R * 1.03, 0.012], [R * 0.96, 0.02], [R * 0.86, -R * 0.08], [R * 0.48, -R * 0.24], [0, -R * 0.28]], nq(18), col);
  for (let k = 0; k < n; k++) { const a = (k / n) * TAU + 0.5; links(g, [[Math.cos(a) * R * 0.98, 0.01, Math.sin(a) * R * 0.98], top], chainS, [0.2, 0.17, 0.1], 0.8); }
}
function evenHenge(g) {
  g.moss = 0.5;
  pad(g, 5, 5, 0.05, twoGround(1), 10201, { sq: 3, nu: 64, nv: 14 });
  // the ring: twelve great uprights carrying a ring of lintels; the dawn half flowers, the dusk half is frosted and bare
  const N = 12, RR = 2.02, UH = 1.72;
  const stoneOf = (dawn, seed) => (dawn ? { col: mix(EQ.stone, rgb(0x8a8468), 0.4), moss: 1.0 } : { col: mix(EQ.stone, EQ.frost, 0.25), moss: 0, paint: (x, y, z, c) => mix(c, EQ.frost, 0.75 * smooth(0.25, 0.8, noise3(x * 2.5 + seed, y * 2.5, z * 2.5) * 0.6 + 0.5 * smooth(0.6, 1.0, y / UH))) });
  for (let k = 0; k < N; k++) {
    const a = ((k + 0.5) / N) * TAU, x = Math.cos(a) * RR, z = Math.sin(a) * RR, dawn = x < 0;
    g.in(M(x, 0, z, 0, 90 - a / DEG, 0), () => megalith(g, UH + 0.06 * hash1(k, 3), 0.27, 10210 + k, { flat: [1.15, 0.62], sq: 0.6, ...stoneOf(dawn, k) }));
    const al = (k / N) * TAU, lx = Math.cos(al) * RR, lz = Math.sin(al) * RR;
    g.surf(K_STONE, 0.95);
    const half = (RR * TAU) / N / 2 + 0.02, so = stoneOf(lx < 0, k + 30), rc = rockCol(so.col, 10230 + k, so.moss, 6);
    g.in(M(lx, UH + 0.17, lz, 0, -al / DEG + 90, 0), () => limb(g, [[-half, 0, 0], [0, 0.02, 0], [half, 0, 0]], [0.2, 0.21, 0.2], { nu: nq(10), nv: nq(5), amp: 0.1, seed: k + 50, sq: 0.7, flat: [0.8, 1.15], col: so.paint && Math.abs(lx) > 0.01 ? (px, py, pz, nx, ny) => mix(rc(px, py, pz, nx, ny), EQ.frost, 0.7 * smooth(0.3, 0.8, ny)) : rc, capA: true, capB: true, up: [0, 1, 0] }));
    if (dawn) {
      g.in(M(x * 1.0, 0.02, z * 1.0, 0, 90 - a / DEG, 0), () => g.in(M(0, 0, 0.19), () => creeper(g, 0.5, 1.5, k + 3, { leaf: EQ_LEAF, n: 3, leaves: 9, size: 0.075, bloom: EQ.bloom, bloomP: 0.35 })));
      g.in(M(x * 1.12, 0.08, z * 1.12), () => leafClump(g, 0.26, 10240 + k, EQ_LEAF, 2, { bloom: k % 2 ? EQ.bloom : rgb(0xf0e08a) }));
    } else {
      // bone charms on cords from the lintels
      for (const da of [-0.12, 0.1]) { const aa = al + da + 0.26, bx = Math.cos(aa) * (RR - 0.02), bz = Math.sin(aa) * (RR - 0.02), L = 0.32 + 0.3 * hash1(k, da * 50 + 9);
        g.surf(K_PLAIN, 0.9); g.in(M(bx, UH - L, bz), () => g.cyl(0.004, 0.004, L, 3, [0.1, 0.09, 0.08], false, false));
        if ((k + (da > 0 ? 1 : 0)) % 3 === 0) g.in(M(bx, UH - L - 0.09, bz, 0, k * 40, 0), () => skull(g, 0.5, true)); else bone(g, [bx, UH - L, bz], [bx + 0.02, UH - L - 0.2, bz], 0.014, k);
      }
    }
  }
  // the flat altar stone, the line of white pebbles through it, and the pans of the scale hung over the line
  g.in(M(0, 0.02, 0, 0, 90, 0), () => boulder(g, 0.62, 0.2, 0.42, 10250, EQ.stone, 20));
  g.surf(K_STONE, 0.6);
  for (let i = 0; i < 30; i++) { const z = -2.3 + (i / 29) * 4.6; if (Math.abs(z) < 0.5) continue; orb(g, (hash1(i, 2) - 0.5) * 0.03, 0.065, z, 0.05 + 0.02 * hash1(i, 5), mul([0.86, 0.85, 0.8], 0.85 + 0.2 * hash1(i, 7)), 0.6, 0); }
  g.surf(K_PLAIN, 0.5, 0.75); g.beamTo([0, UH + 0.2, RR - 0.1], [0, UH + 0.06, RR - 0.78], 0.05, 0.04, 0.01, bronzeCol(7), 1);
  g.in(M(0, UH + 0.06, RR - 0.74), () => {
    g.surf(K_PLAIN, 0.5, 0.75);
    g.in(M(0, -0.3, 0), () => g.cyl(0.014, 0.014, 0.3, 4, EQ.bronze, false, false));
    g.in(M(0, -0.3, 0), () => g.beam(1.1, 0.045, 0.04, 0.01, bronzeCol(1), 2));
    orb(g, 0, -0.3, 0, 0.05, EQ.bronze, 1, 0);
    g.in(M(-0.5, -0.86, 0), () => { scalePan(g, 0.24, [0, 0.55, 0], 3, bronzeCol(2), 0.05); leafClump(g, 0.16, 3, EQ_LEAF, 2, { bloom: EQ.bloom }); });
    g.in(M(0.5, -0.86, 0), () => { scalePan(g, 0.24, [0, 0.55, 0], 3, bronzeCol(3), 0.05); g.surf(K_PLAIN, 0.9); orb(g, 0, -0.04, 0, 0.15, [0.3, 0.3, 0.32], 0.35, 1); g.in(M(0.02, -0.03, 0, 0, 30, 0), () => skull(g, 0.45, true)); });
  });
  // dawn side: a young tree in blossom; dusk side: a dead one, and a violet lamp on the altar
  g.in(M(-1.05, 0, -0.6), () => { g.surf(K_WOOD, 0.95); limb(g, [[0, -0.05, 0], [0.04, 0.4, 0.02], [-0.03, 0.8, 0]], [0.06, 0.045, 0.02], { nu: 6, nv: 6, col: barkCol(3) }); g.in(M(0, 0.9, 0), () => leafClump(g, 0.42, 10260, EQ_LEAF, 4, { bloom: EQ.bloom })); });
  g.in(M(1.05, 0, -0.6), () => { g.surf(K_WOOD, 0.95); limb(g, [[0, -0.05, 0], [-0.04, 0.4, 0.02], [0.03, 0.85, 0]], [0.06, 0.045, 0.012], { nu: 6, nv: 6, col: tintN(rgb(0x5a5458), 9, 0.4) }); for (const [dx, dy, dz] of [[0.3, 0.3, 0.1], [-0.25, 0.35, -0.1], [0.1, 0.4, -0.25]]) limb(g, [[0, 0.55, 0], [dx * 0.6, 0.6 + dy * 0.5, dz * 0.6], [dx, 0.6 + dy, dz]], [0.025, 0.016, 0.004], { nu: 4, nv: 4, col: rgb(0x5a5458) }); });
  g.surf(K_PLAIN, 0.3, 0, 1.4); g.in(M(0, 0.24, 0), () => g.add(new THREE.OctahedronGeometry(0.09, 0).scale(1, 1.5, 1), EQ.glow));
}
function scaleTree(g) {
  g.moss = 0.6;
  pad(g, 3, 3, 0.05, twoGround(4), 10301, { sq: 3 });
  // the oak: a short thick bole, and two great boughs grown out level like the beam of a balance
  const bark = barkCol(5, rgb(0x5a4a38)), FY = 2.0, BX = 1.12, BY2 = 2.95;
  g.surf(K_WOOD, 0.95);
  rev(g, nq(20), nq(14), (a, t) => { const y = -0.1 + t * (FY + 0.3); return [(0.4 - 0.08 * t + 0.36 * smooth(0.9, 0, y) * (0.5 + 0.5 * Math.max(0, Math.sin(a * 2.5 + 1)) ** 2)) * (1 + 0.06 * Math.sin(a * 7 + y * 2)), y]; }, bark);
  for (const e of [-1, 1]) {
    limb(g, [[e * 0.1, FY - 0.1, 0], [e * 0.5, FY + 0.6, 0], [e * 0.9, BY2 - 0.02, 0], [e * 1.38, BY2, 0]], [0.3, 0.22, 0.16, 0.07], { nu: nq(9), nv: nq(14), amp: 0.08, seed: e + 2, col: bark });
    // each bough holds a stone pan on bronze chains
    const PY = 1.5, PR = 0.5;
    g.surf(K_PLAIN, 0.5, 0.75); g.in(M(e * BX, BY2 - 0.02, 0, 0, 0, 90), () => g.add(new THREE.TorusGeometry(0.19, 0.03, 5, 12).rotateY(Math.PI / 2), bronzeCol(e)));
    g.in(M(e * BX, PY, 0), () => {
      scalePan(g, PR, [0, BY2 - PY - 0.2, 0], 4, tintN(mul(EQ.stone, e < 0 ? 1.0 : 0.85), 7, 0.3), 0.085);
      if (e < 0) {
        // the dawn pan: a garden
        g.surf(K_LEAF, 0.9); orb(g, 0, -0.02, 0, PR * 0.86, (x, y, z) => mul(rgb(0x4a3a24), 0.7 + 0.5 * noise3(x * 9, y * 9, z * 9)), 0.14, 1);
        for (const [x, z, r, sd] of [[0.1, 0.08, 0.2, 1], [-0.2, -0.1, 0.18, 2], [0.12, -0.24, 0.15, 3], [-0.1, 0.26, 0.14, 4]]) g.in(M(x, 0.1, z), () => leafClump(g, r, 10310 + sd, EQ_LEAF, 2, { bloom: sd % 2 ? EQ.bloom : rgb(0xf0e08a) }));
        g.in(M(0.3, 0, 0.3, 0, 0, 0), () => creeper(g, 0.3, -0.5, 7, { leaf: EQ_LEAF, n: 2, leaves: 5 }));
      } else {
        // the dusk pan: ash and bones
        g.surf(K_PLAIN, 0.95); orb(g, 0, -0.02, 0, PR * 0.86, (x, y, z) => mul([0.36, 0.35, 0.36], 0.6 + 0.6 * noise3(x * 11, y * 11, z * 11)), 0.2, 1);
        g.in(M(0.05, 0.03, 0.05, 0, 30, 0), () => skull(g, 0.75, true));
        bone(g, [-0.3, 0.07, 0.1], [-0.05, 0.1, -0.22], 0.022, 3); bone(g, [0.3, 0.06, -0.15], [0.12, 0.09, 0.28], 0.02, 4); bone(g, [-0.25, 0.06, -0.2], [0.2, 0.08, -0.3], 0.018, 5);
      }
    });
  }
  // the crown: in leaf on the dawn side, bare on the dusk side
  limb(g, [[0, FY, 0], [0.03, FY + 0.9, 0.04], [-0.02, FY + 1.75, 0]], [0.26, 0.17, 0.06], { nu: nq(8), nv: nq(8), amp: 0.08, seed: 9, col: bark });
  const rnd = rng(10320);
  for (let k = 0; k < 6; k++) {
    const a = Math.PI / 2 + ((k + 0.5) / 6) * Math.PI, ca = Math.cos(a), sa = Math.sin(a), L = 0.8 + 0.5 * rnd(), y0 = FY + 0.7 + 0.8 * rnd(), y1 = y0 + 0.6 + 0.5 * rnd();
    limb(g, [[0, y0 - 0.2, 0], [ca * L * 0.5, (y0 + y1) / 2, sa * L * 0.5], [ca * L, y1, sa * L]], [0.11, 0.07, 0.025], { nu: 6, nv: 6, col: bark });
    g.in(M(ca * L, y1 + 0.1, sa * L), () => leafClump(g, 0.62, 10330 + k, EQ_LEAF, 4, { bloom: k % 3 === 0 ? EQ.bloom : null }));
  }
  g.in(M(-0.35, FY + 1.95, 0), () => leafClump(g, 0.7, 10340, EQ_LEAF, 5));
  g.in(M(-1.3, BY2 + 0.25, 0), () => leafClump(g, 0.45, 10341, EQ_LEAF, 3));
  const dead = tintN(rgb(0x6a6068), 8, 0.4);
  for (let k = 0; k < 6; k++) {
    const a = -Math.PI / 2 + ((k + 0.5) / 6) * Math.PI, ca = Math.cos(a), sa = Math.sin(a), L = 0.8 + 0.5 * rnd(), y0 = FY + 0.7 + 0.8 * rnd(), y1 = y0 + 0.6 + 0.5 * rnd(), tip = [ca * L, y1, sa * L];
    limb(g, [[0, y0 - 0.2, 0], [ca * L * 0.5, (y0 + y1) / 2 + 0.1, sa * L * 0.5], tip], [0.1, 0.06, 0.018], { nu: 6, nv: 6, col: dead });
    for (const s of [-1, 1]) limb(g, [[ca * L * 0.6, lerp(y0, y1, 0.65), sa * L * 0.6], [tip[0] + s * sa * 0.25, y1 + 0.1, tip[2] - s * ca * 0.25], [tip[0] + s * sa * 0.4 + ca * 0.2, y1 + 0.38, tip[2] - s * ca * 0.4 + sa * 0.2]], [0.035, 0.02, 0.004], { nu: 4, nv: 4, col: dead });
  }
  limb(g, [[1.3, BY2, 0], [1.5, BY2 + 0.25, 0.1], [1.62, BY2 + 0.6, 0.05]], [0.06, 0.035, 0.005], { nu: 5, nv: 4, col: dead });
  // the druid's platform in the fork, a ladder up to it, the halved disc hung on the bole
  g.in(M(0, FY + 0.34, 0), () => { roundDeck(g, 0.62, rgb(0x8a7450), 5); ringRail(g, 0.58, 0.3, 9, rgb(0x6a5a40), 7, [Math.PI / 2 * 3, 0.4]); g.in(M(0.3, 0.62, 0.3), () => glim(g, 1.3, EQ.glow, 1.5, EQ.bronze)); g.surf(K_WOOD, 0.9); g.in(M(0.3, 0, 0.3), () => g.cyl(0.02, 0.016, 0.62, 5, rgb(0x6a5a40), false, true)); });
  ladder(g, [0.05, 0, -1.0], [0, FY + 0.34, -0.6], 0.3, 10350, rgb(0x8a7450));
  g.in(M(0, 1.15, 0.44, -6, 0, 0), () => {
    g.surf(K_PLAIN, 0.6, 0.3);
    g.in(M(0, 0, 0, 90, 0, 0), () => g.cyl(0.21, 0.21, 0.03, nq(16), (x, y, z) => (x < 0 ? EQ.bone : mul(EQ.violet, 0.7)), true, true));
    g.in(M(0, 0, 0.02), () => g.add(new THREE.TorusGeometry(0.21, 0.022, 4, nq(16)), bronzeCol(4)));
    g.surf(K_LEAF, 0.8); g.in(M(0, 0, 0.035, 0, 0, 30), () => g.poly([[0, -0.13, 0], [0.06, 0, 0.006], [0, 0.13, 0], [-0.06, 0, 0.006]], 0, 0, 1, EQ.sage));
  });
  for (const [x, z, r, sd] of [[-1.15, 0.9, 0.28, 1], [-0.9, -1.1, 0.24, 2]]) g.in(M(x, 0.1, z), () => leafClump(g, r, 10360 + sd, EQ_LEAF, 3, { bloom: EQ.bloom }));
  for (const [x, z, sd] of [[1.1, 0.95, 1], [0.95, -1.05, 2]]) g.in(M(x, 0, z, 0, sd * 60, 0), () => megalith(g, 0.5 + 0.2 * sd, 0.14, 10370 + sd, { col: mix(EQ.stone, EQ.frost, 0.3), moss: 0 }));
}

// =====================================================================================================
// THE TABLE: id -> [footprint w, footprint h, builder]
// =====================================================================================================
const BUILDERS = {
  windsworn_perchSpire: [3, 3, perchSpire], windsworn_sunVane: [2, 2, sunVane],
  emberhollow_annealingKiln: [3, 3, annealingKiln], emberhollow_ventPillar: [2, 2, ventPillar],
  nettlewick_boughHall: [5, 5, boughHall], nettlewick_gliderMast: [2, 2, gliderMast],
  brinevigil_wardBeacon: [2, 2, wardBeacon], brinevigil_riftSeal: [3, 3, riftSeal],
  concordat_highTribunal: [4, 6, highTribunal], concordat_statuteStele: [1, 1, statuteStele],
  sundering_brokenAltar: [3, 3, brokenAltar], sundering_crownPyre: [2, 2, crownPyre],
  equinox_evenHenge: [5, 5, evenHenge], equinox_scaleTree: [3, 3, scaleTree],
};
let fogMat = null, fogDepth = null;
/** the translucent copy of the sculpt material that haze and leaking light are drawn with (and a depth material that casts no shadow) */
function fogMaterial() {
  if (!fogMat) {
    fogMat = sculptMaterial().clone();
    fogMat.transparent = true; fogMat.opacity = 0.3; fogMat.depthWrite = false;
    fogDepth = new THREE.MeshDepthMaterial({ transparent: true, opacity: 0, alphaTest: 0.5 });
  }
  return fogMat;
}
const built = new Map();
function landmark(id, w, h) {
  const [W, H, make] = BUILDERS[id], turn = W !== H && Number.isFinite(w) && Number.isFinite(h) && w !== h && (w < h) !== (W < H);
  const k = `${id}|${getDetail()}`;
  if (!built.has(k)) {
    const g = new Geo(), f = new Geo();
    make(g, f);
    built.set(k, { geo: g.build(), fog: f.n ? f.build() : null, turned: null });
  }
  const c = built.get(k);
  if (turn && !c.turned) c.turned = { geo: c.geo.clone().rotateY(Math.PI / 2), fog: c.fog ? c.fog.clone().rotateY(Math.PI / 2) : null };
  const src = turn ? c.turned : c;
  const m = meshOf(src.geo);
  if (src.fog) {
    const fm = new THREE.Mesh(src.fog, fogMaterial());
    fm.customDepthMaterial = fogDepth; fm.castShadow = false; fm.receiveShadow = false; fm.renderOrder = 2;
    m.add(fm);
  }
  return m;
}
/** every landmark of the younger peoples and the three cults */
export const structures = Object.fromEntries(Object.keys(BUILDERS).map((id) => [id, (def, w, h, place) => landmark(id, w, h)]));
