// Landmark buildings of the hidden thrones and the last leagues: twelve showpieces, two for each of six realms.
//
//   structures[def.model](def, w, h, place) -> Mesh centred on its footprint, resting on y = 0
//       silverthrone  silverthrone_faceTemple silverthrone_drumRoost      gossamer   gossamer_ringThrone gossamer_dewLantern
//       lowlight      lowlight_lampShaft lowlight_windingHouse            stonehide  stonehide_mootCairn stonehide_trollGate
//       saltmere      saltmere_fourDoorHall saltmere_tideClock            umbral     umbral_emptyThrone umbral_eclipseGate
//
// Built like realmsYoung.js and with the same construction kit (repeated here because that module keeps it private):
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
// THE HIDDEN THRONES AND THE LAST LEAGUES: pieces shared by their landmarks
// =====================================================================================================
const tintN = (c, f = 6, a = 0.25, seed = 0) => (x, y, z) => mul(c, 1 - a / 2 + a * noise3(x * f + seed, y * f, z * f));
const gauss = (x, y, sx, sy) => Math.exp(-(x * x) / (sx * sx) - (y * y) / (sy * sy));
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
/** the frame on face s of a box (0: +Z, 1: +X, 2: -Z, 3: -X) at x along the face, height y and d out from the centre */
const onFace = (s, x, y, d) => M(0, 0, 0, 0, s * 90, 0).multiply(M(x, y, d));
/** coursed stone wrapped right round a drum */
function drumWall(g, R, y0, y1, st, seed) { g.surf(K_STONE, 0.9); g.in(M(0, y0, 0, 0, seed * 23, 0), () => g.bend(R - st.r, () => g.ashlar((R - st.r) * TAU, y1 - y0, { ...st, seed, wrap: true }))); }
/** a level floor over a rectangle, cut into a grid so that its colour can vary */
function floorAt(g, x0, z0, x1, z1, y, col, nx = 4, nz = 4, dip = null) {
  g.sheet(nx, nz, (u, v) => { const x = lerp(x0, x1, u), z = lerp(z0, z1, v); return [x, y + (dip ? dip(x, z) : 0), z]; }, col, false, true);
}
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
/** a rope slung from a to b with a sag */
function slung(g, a, b, sag, rad = 0.012, col = rgb(0xb89c68), n = 6) {
  const pts = [];
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t) - sag * Math.sin(t * Math.PI), lerp(a[2], b[2], t)]); }
  rope(g, pts, rad, col, 4);
  return pts;
}
/** a light chain through pts: links s across, every other one turned */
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
/**
 * One rock centred on the local origin: a lump cut by random planes into facets. o: nu, top / bot (how flat the top and
 * the bed are cut, 0..1), snow (how white its upward faces go), paint(x, y, z, nx, ny, nz, c) -> colour or null.
 */
function rock(g, rx, ry, rz, seed, col, o = {}) {
  const nu = Math.max(6, Math.round(nq(o.nu || 18) / 2) * 2), nv = Math.max(4, nu / 2), rnd = rng(seed * 71 + 3), planes = [];
  for (let i = 0; i < 11; i++) { const a = rnd() * TAU, y = rnd() * 1.9 - 0.8, l = Math.hypot(1, y); planes.push([Math.cos(a) / l, y / l, Math.sin(a) / l, 0.7 + rnd() * 0.3]); }
  planes.push([0, 1, 0, o.top ?? 0.8 + rnd() * 0.15], [0, -1, 0, o.bot ?? 0.78]);
  const beds = 5 + rnd() * 3, tilt = (rnd() - 0.5) * 0.5;
  const rad = (dx, dy, dz) => {
    let s = 0;
    for (const p of planes) { const d = dx * p[0] + dy * p[1] + dz * p[2]; if (d > 0.05) s += Math.pow(d / p[3], 22); }
    return Math.min(s > 0 ? Math.pow(s, -1 / 22) : 1.2, 1.2) * (1 + 0.08 * (fbm3(dx * 2.6 + seed, dy * 2.6, dz * 2.6, 2) - 0.5));
  };
  g.surf(K_STONE, 0.95);
  g.sheet(nu, nv, (u, v) => {
    const a = u * TAU, b = lerp(Math.PI / 2, -Math.PI / 2, v), dx = Math.cos(a) * Math.cos(b), dy = Math.sin(b), dz = Math.sin(a) * Math.cos(b), r = rad(dx, dy, dz);
    return [dx * r * rx, dy * r * ry, dz * r * rz];
  }, (x, y, z, nx, ny, nz) => {
    const band = hash1(Math.floor((y / ry + x / rx * tilt) * beds), seed | 0);
    let c = mul(col, (0.76 + 0.36 * band) * (0.84 + 0.3 * fbm3(x * 4, y * 4, z * 4 + seed, 2)) * (0.72 + 0.28 * smooth(-0.5, 0.6, ny)));
    if (o.paint) { const p = o.paint(x, y, z, nx, ny, nz, c); if (p) c = p; }
    if (o.snow && ny > 0.35) c = mix(c, [0.86, 0.9, 0.95], o.snow * smooth(0.35, 0.7, ny));
    return c;
  }, true);
  return (dx, dy, dz) => { const l = Math.hypot(dx, dy, dz) || 1, r = rad(dx / l, dy / l, dz / l) / l; return [dx * r * rx, dy * r * ry, dz * r * rz]; };
}
/** a hand-print daubed on a rock: at = the surface function rock() returned, d = the direction it is slapped on from */
function handDaub(g, at, d, s, col, turn = 0) {
  const p = at(d[0], d[1], d[2]), z = new THREE.Vector3(p[0], p[1] * 0.6, p[2]).normalize(), x = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), z).normalize(), y = new THREE.Vector3().crossVectors(z, x);
  g.in(new THREE.Matrix4().makeBasis(x, y, z).setPosition(p[0] + z.x * 0.012, p[1] + z.y * 0.012, p[2] + z.z * 0.012).multiply(M(0, 0, 0, 0, 0, turn)), () => {
    const q = (pts) => g.poly(pts.map(([a, b]) => [a * s, (b - 0.4) * s, 0]), 0, 0, 1, col);
    q([[-0.2, 0.08], [0.2, 0.08], [0.25, 0.3], [0.22, 0.52], [-0.22, 0.52], [-0.25, 0.3]]);
    for (const [fx, top] of [[-0.18, 0.84], [-0.06, 0.98], [0.065, 0.93], [0.18, 0.78]]) q([[fx - 0.045, 0.5], [fx + 0.045, 0.5], [fx * 1.25 + 0.04, top], [fx * 1.25 - 0.04, top]]);
    q([[-0.2, 0.2], [-0.2, 0.34], [-0.42, 0.5], [-0.46, 0.42]]);
  });
}
/** a daub the shape of an open hand: true where the point (x, y) of a hand s high, wrist at the origin, lies on it */
function handAt(x, y, s) {
  x /= s; y /= s;
  if (Math.hypot(x, (y - 0.3) * 0.95) < 0.25) return true;
  for (const [fx, top] of [[-0.18, 0.84], [-0.06, 0.96], [0.065, 0.92], [0.18, 0.78]]) if (Math.abs(x - fx * (0.75 + y * 0.5)) < 0.05 && y > 0.3 && y < top) return true;
  const tx = x + 0.2, ty = y - 0.26, tu = tx * -0.8 + ty * 0.6, tv = tx * 0.6 + ty * 0.8;
  return tu > 0 && tu < 0.3 && Math.abs(tv) < 0.055;
}
/** wall: an open hand cut from plate, s high, wrist at the origin, standing off the wall */
function handGlyph(g, s, col) {
  g.in(M(0, 0.3 * s, 0.012), () => prism(g, [[-0.22, -0.2], [0.22, -0.2], [0.26, 0.05], [0.24, 0.24], [-0.24, 0.24], [-0.26, 0.05]].map(([x, y]) => [x * s, y * s]), 0.024, col));
  [[-0.185, 0.3], [-0.062, 0.42], [0.065, 0.38], [0.185, 0.25]].forEach(([fx, len], i) => g.in(M(fx * s, (0.52 + len / 2) * s, 0.012, 0, 0, -fx * 40), () => g.cbox(0.095 * s, (len + 0.06) * s, 0.024, 0.008 * s, col)));
  g.in(M(-0.3 * s, 0.34 * s, 0.012, 0, 0, 52), () => g.cbox(0.1 * s, 0.34 * s, 0.024, 0.008 * s, col));
}
/** a flag on its hoist at the local origin flying toward +X: cols(u, v) -> colour (u along the fly, v 0 at the foot) */
function flagOf(g, len, hgt, cols, seed = 0, nu = 8) {
  g.surf(K_CLOTH, 0.9);
  g.sheet(nq(nu), 4, (u, v) => [u * len, (v - 1) * hgt - 0.05 * len * u * u, 0.05 * len * Math.sin(u * 6 + seed + v) * u], (x, y, z, nx, ny, nz, u, v) => mul(cols(u, v), 0.84 + 0.26 * Math.sin(u * 8 + seed)));
}
/** a disc lying on the local XY plane facing +Z, cut into rings and spokes so that cols(r, a) can paint it (r = 0..1) */
function dial(g, R, cols, nr = 4, na = 24) {
  g.sheet(nq(na), nr, (u, v) => { const a = u * TAU; return [Math.cos(a) * R * v, Math.sin(a) * R * v, 0]; }, (x, y) => cols(Math.hypot(x, y) / R, Math.atan2(y, x)), true, true);
}

// =====================================================================================================
// THE SILVERBACK THRONE OF THE THOUSAND ATOLLS: grey-green stone carved into faces, palm trunks and thatch,
// turmeric and deep teal, bronze and bone
// =====================================================================================================
const ST = { stone: rgb(0x7e8a78), stoneDk: rgb(0x566254), stoneLt: rgb(0x98a48e), tur: rgb(0xe0a82a), teal: rgb(0x1e5a5a), bronze: rgb(0x8a6a3a), bone: rgb(0xe8dcc0), gold: rgb(0xe8b030), glow: [1.0, 0.72, 0.2], wood: rgb(0x6a4a2a), palm: rgb(0x8a7450), thatch: rgb(0xb89a54), leaf: [rgb(0x2f6a2a), rgb(0x3f7a30), rgb(0x24521f)], root: rgb(0x6a5a44) };
/**
 * wall: a colossal carved ape face w x h standing d proud of the wall, on the local XY plane facing +Z.
 * e = expression: 0 calm, 1 roaring, 2 grinning, 3 scowling, 4 hooting, 5 asleep
 */
function apeFace(g, w, h, d, e, seed = 0) {
  const curve = [0, -0.1, 0.34, -0.36, 0, 0.1][e], open = [0.03, 0.26, 0.07, 0.03, 0.14, 0.02][e], mw = [0.5, 0.5, 0.62, 0.52, 0.2, 0.42][e], brow = [0, 0.16, -0.06, 0.24, -0.12, 0.05][e], shut = e === 5;
  const mouthAt = (x, y) => { const ym = -0.52 + curve * x * x * 2.2 + (e === 1 ? -0.06 : 0), hh = Math.max(0.035, open * Math.sqrt(Math.max(0, 1 - (x / mw) * (x / mw)))); return Math.abs(x) < mw ? 1 - smooth(hh * 0.7, hh * 1.25, Math.abs(y - ym)) : 0; };
  const f = (x, y) => {
    const ax = Math.abs(x), head = Math.pow(Math.max(0, 1 - Math.pow(ax, 3.4) - Math.pow(Math.abs(y), 3.4)), 0.42);
    let z = 0.52 * head;
    z += 0.34 * Math.exp(-Math.pow((y - 0.34 + brow * (0.5 - ax)) / 0.12, 2)) * smooth(1.0, 0.7, ax);
    z -= 0.3 * gauss(ax - 0.4, y - 0.13, 0.19, 0.11);
    z += (shut ? 0.1 : 0.16) * gauss(ax - 0.4, y - 0.12, 0.08, shut ? 0.03 : 0.055);
    z += 0.2 * gauss(x, y - 0.0, 0.2, 0.24) - 0.12 * gauss(ax - 0.12, y + 0.13, 0.055, 0.045);
    z += 0.34 * gauss(x, y + 0.5, 0.62, 0.3);
    z -= 0.36 * mouthAt(x, y);
    z += 0.16 * gauss(x, y - 0.9, 0.14, 0.34);
    return Math.max(0, z) * head ** 0.3;
  };
  const n = nq(16);
  g.surf(K_STONE, 0.92);
  g.sheet(n, n, (u, v) => { const x = u * 2 - 1, y = v * 2 - 1; return [x * w / 2, y * h / 2, f(x, y) * d]; }, (px, py, pz, nx, ny, nz, u, v) => {
    const x = u * 2 - 1, y = v * 2 - 1, z = pz / d, m = mouthAt(x, y);
    let c = mul(ST.stone, (0.55 + 0.75 * smooth(0, 0.9, z)) * (0.86 + 0.28 * noise3(px * 7 + seed, py * 7, seed * 3.1)) * (0.8 + 0.25 * nz));
    c = mix(c, [0.05, 0.03, 0.03], m * (open > 0.1 ? 0.92 : 0.75));
    if (gauss(Math.abs(x) - 0.4, y - 0.13, 0.15, 0.09) > 0.5) c = mul(c, 0.5);
    return c;
  });
  // eyes inlaid in bone and a daub of turmeric on the brow
  if (!shut && qual() > 0.7) { g.surf(K_PLAIN, 0.5, 0, e === 1 ? 0.5 : 0); for (const sx of [-1, 1]) g.in(M(sx * 0.4 * w / 2, 0.12 * h / 2, f(0.4, 0.12) * d - 0.006), () => g.stud(0.06 * w, e === 1 ? ST.glow : ST.bone, 6, 0.5)); }
}
/** a palm frond springing from the local origin toward +X, L long */
function frond(g, L, seed = 0, pal = ST.leaf) {
  g.surf(K_LEAF, 0.8);
  const c = pal[Math.abs(seed) % pal.length];
  g.sheet(nq(8), 2, (u, v) => {
    const wd = 0.17 * L * Math.pow(Math.sin(Math.PI * (0.06 + 0.94 * u)), 0.6), e = Math.abs(v - 0.5) * 2;
    return [L * u * (1 - 0.18 * u), 0.32 * L * Math.sin(u * 2.3) - 0.62 * L * u * u - e * wd * 0.55, (v - 0.5) * 2 * wd + 0.03 * Math.sin(seed)];
  }, (x, y, z, nx, ny, nz, u, v) => mul(c, (Math.abs(v - 0.5) < 0.1 ? 0.55 : 0.85 + 0.35 * tri1(u * 9)) * (0.8 + 0.3 * u)));
}
/** a hide-headed drum standing on the local origin */
function standDrum(g, r, h, seed = 0) {
  g.surf(K_WOOD, 0.85);
  rev(g, nq(12), 4, (a, t) => [r * (0.8 + 0.2 * Math.sin(Math.PI * (0.15 + 0.7 * t))), t * h], (x, y, z) => mul(y > h * 0.3 && y < h * 0.5 ? ST.teal : y > h * 0.62 && y < h * 0.72 ? ST.tur : ST.wood, 0.75 + 0.4 * noise3(x * 30, y * 3 + seed, z * 30)));
  g.surf(K_CLOTH, 0.8); g.in(M(0, h, 0), () => g.cyl(r * 0.99, r * 0.9, 0.012, nq(12), mul(ST.bone, 0.92), false, true));
  rope(g, Array.from({ length: 13 }, (_, k) => { const a = (k / 12) * TAU; return [Math.cos(a) * r * 0.98, h * (k % 2 ? 0.98 : 0.78), Math.sin(a) * r * 0.98]; }), 0.008, rgb(0xb89c68), 3);
}
function faceTemple(g) {
  g.moss = 1.1;
  pad(g, 5, 5, 0.04, tintN(rgb(0x4e5a34), 3, 0.4, 2), 12101, { sq: 5 });
  const st = stoneStyle(0x7e8a78, { course: 0.3, len: [0.5, 0.92], cell: 0.5 / qual(), seed: 12102, var: 0.16, r: 0.022, b: 0.02 });
  const T = [[2.2, 0, 0.9], [1.62, 0.9, 1.8], [1.06, 1.8, 2.52]];
  // three tiers, each with its row of faces: no two alike
  let fi = 0;
  T.forEach(([hw, y0, y1], i) => {
    stoneBox(g, hw, hw, y0, y1, st, 12110 + i * 9, { noFoot: i > 0 });
    g.surf(K_STONE, 0.9);
    floorAt(g, -hw, -hw, hw, hw, y1, (x, y, z) => mul(ST.stoneDk, 0.8 + 0.4 * noise3(x * 2.3 + i, 1, z * 2.3)), nq(6), nq(6));
    for (let s = 0; s < 4; s++) g.in(onFace(s, 0, y1 - 0.04, hw), () => g.cbox(2 * hw + 0.1, 0.1, 0.1, 0.02, mul(ST.stoneLt, 0.95 + 0.03 * s)));
    const fh = (y1 - y0) * 0.84, fw = [0.78, 0.7, 0.72][i], yc = y0 + (y1 - y0) * 0.46;
    for (let s = 0; s < 4; s++) {
      const xs = s === 0 ? (i === 2 ? [] : [-(hw + 0.62) / 2, (hw + 0.62) / 2]) : i === 0 ? [-1.36, 0, 1.36] : i === 1 ? [-0.74, 0.74] : [0];
      for (const x of xs) { g.in(onFace(s, x, yc, hw), () => apeFace(g, fw, fh, 0.3, fi % 6, fi)); fi++; }
    }
  });
  // the steep stair straight up the front, between stepped cheeks
  const NS = 13, rise = 2.52 / NS, run = 0.106, zt = 1.06;
  g.surf(K_STONE, 0.9);
  for (let k = 0; k < NS; k++) box(g, 0, ((k + 1) * rise) / 2, zt + (NS - k - 0.5) * run, 1.0, (k + 1) * rise, run + 0.004, mul(ST.stoneLt, 0.82 + 0.2 * hash1(k, 3)), 0.008);
  for (const e of [-1, 1]) {
    for (let k = 0; k < 4; k++) { const z1 = zt + (4 - k) * run * 3.25, hgt = (k + 1) * 0.63 + 0.16; box(g, e * 0.62, hgt / 2, z1 - run * 1.6, 0.24, hgt, run * 3.3, mul(ST.stone, 0.9 + 0.08 * k), 0.015); }
    g.surf(K_PLAIN, 0.8);
    for (let k = 0; k < 4; k++) g.in(M(e * 0.62, (k + 1) * 0.63 + 0.04, zt + (4 - k) * run * 3.25 + 0.004), () => g.poly([[-0.09, -0.07, 0], [0.09, -0.07, 0], [0.09, 0.07, 0], [-0.09, 0.07, 0]], 0, 0, 1, k % 2 ? ST.teal : ST.tur));
    g.surf(K_STONE, 0.9);
  }
  // the shrine on top: a dark door, a stepped roof and a roof-comb carrying the gilded palm
  const SZ = -0.22, SY = 2.52;
  g.in(M(0, 0, SZ), () => {
    stoneBox(g, 0.66, 0.52, SY, SY + 0.9, st, 12150, { noFoot: true, holes: [[[0.66 - 0.022 - 0.2, 0, 0.66 - 0.022 + 0.2, 0.6]], null, null, null] });
    g.surf(K_PLAIN, 1); g.in(M(0, SY + 0.3, 0.44), () => g.poly([[-0.2, -0.3, 0], [0.2, -0.3, 0], [0.2, 0.3, 0], [-0.2, 0.3, 0]], 0, 0, 1, [0.02, 0.015, 0.012]));
    g.surf(K_PLAIN, 0.6, 0, 0.9); g.in(M(0, SY + 0.1, 0.4), () => g.cyl(0.08, 0.1, 0.02, 6, ST.glow, false, true));
    g.surf(K_STONE, 0.9);
    box(g, 0, SY + 0.97, 0, 1.56, 0.14, 1.28, mul(ST.stoneLt, 0.95), 0.02);
    box(g, 0, SY + 1.1, 0, 1.24, 0.13, 1.0, ST.stone, 0.02);
    box(g, 0, SY + 1.22, 0, 0.94, 0.12, 0.72, mul(ST.stoneLt, 0.9), 0.02);
    g.in(M(0, SY + 1.28, -0.05), () => prism(g, MERLON.step(1.1, 1.0), 0.2, (x, y) => mul(ST.stone, 0.8 + 0.3 * noise3(x * 5, y * 5, 2)), [0, 0.3]));
    g.surf(K_PLAIN, 0.8); for (const [x, y] of [[-0.42, 0.14], [0.42, 0.14], [-0.26, 0.52], [0.26, 0.52]]) g.in(M(x, SY + 1.28 + y, 0.052), () => g.poly([[-0.07, -0.07, 0], [0.07, -0.07, 0], [0.07, 0.07, 0], [-0.07, 0.07, 0]], 0, 0, 1, ST.teal));
    g.in(M(0, SY + 1.72, 0.06), () => {
      g.surf(K_PLAIN, 0.3, 0.9, 0.12); dial(g, 0.34, (r, a) => mul(ST.gold, r > 0.86 ? 0.7 : 0.85 + 0.25 * tri1(a / TAU * 16)), 2, 16);
      g.in(M(0, 0, -0.03), () => g.in(M(0, 0, 0, 90, 0, 0), () => g.cyl(0.34, 0.34, 0.03, nq(16), mul(ST.gold, 0.6), true, false)));
      g.surf(K_PLAIN, 0.6); g.in(M(0, -0.26, 0), () => handGlyph(g, 0.5, ST.teal));
    });
    for (const e of [-1, 1]) g.in(M(e * 0.672, SY + 0.8, 0), () => g.in(M(0, 0, 0, 0, e * 90, 0), () => hanging(g, 0.4, 0.66, e > 0 ? ST.teal : ST.tur, ST.bone, { device: e > 0 ? ST.tur : ST.teal, point: true, bar: ST.bronze })));
  });
  // drums at the stair-head, offering bowls at its foot, fire on the lowest corners
  for (const e of [-1, 1]) {
    g.in(M(e * 0.8, SY, 0.72), () => standDrum(g, 0.17, 0.36, e + 2));
    g.in(M(e * 1.9, 0.9, 1.9), () => brazier(g, 0.5, FIRE_HOT, mul(ST.bronze, 0.5), e + 3));
    g.in(M(e * 0.98, 0, 2.38), () => {
      g.surf(K_PLAIN, 0.4, 0.8); g.lathe([[0.1, 0], [0.05, 0.05], [0.05, 0.12], [0.18, 0.2], [0.21, 0.26], [0.18, 0.26], [0.14, 0.22], [0, 0.2]], nq(10), tintN(ST.bronze, 20, 0.4));
      g.surf(K_PLAIN, 0.6);
      [[0, 0, rgb(0xe8862a)], [0.07, 0.03, rgb(0xc8281e)], [-0.06, 0.05, rgb(0xe8c83a)], [0.01, -0.07, rgb(0x6a9a2a)], [-0.05, -0.04, rgb(0xe8862a)]].forEach(([x, z, c], k) => orb(g, x, 0.27 + (k ? 0 : 0.05), z, 0.05, c, 1, 0));
    });
    g.in(M(e * 1.02, SY, 0.98), () => pennon(g, 1.3, 0.62, e > 0 ? ST.tur : ST.teal, e > 0 ? ST.teal : ST.tur, { hgt: 0.22, knob: ST.gold, bars: 5 }));
  }
  // the banyan that has taken one corner: a trunk of fused roots seated on the second tier, roots poured down the stone
  const BX = -1.42, BZ = -1.3, bark = (sd) => (x, y, z) => mul(ST.root, (0.62 + 0.6 * noise3(x * 9 + sd, y * 1.2, z * 9)) * (0.9 + 0.2 * tri1(y * 3 + sd)));
  g.surf(K_WOOD, 0.95);
  limb(g, [[BX, 1.6, BZ], [BX + 0.06, 2.3, BZ + 0.04], [BX + 0.16, 3.0, BZ + 0.12], [BX + 0.3, 3.6, BZ + 0.24]], [0.42, 0.33, 0.27, 0.2], { nu: nq(10), nv: nq(10), amp: 0.22, nf: 2.4, seed: 5, col: bark(1) });
  const rootsTo = [[-2.34, -1.9, 0.09], [-2.36, -0.9, 0.08], [-2.34, -0.1, 0.075], [-2.36, 0.75, 0.065], [-2.3, 1.55, 0.055], [-1.7, -2.36, 0.08], [-0.8, -2.34, 0.07], [0.1, -2.36, 0.055]];
  rootsTo.forEach(([x, z, r], k) => {
    const side = Math.abs(x) > Math.abs(z), t2 = side ? [-1.68, lerp(BZ, z, 0.45)] : [lerp(BX, x, 0.45), -1.68], t1 = side ? [-2.26, lerp(BZ, z, 0.85)] : [lerp(BX, x, 0.85), -2.26];
    g.surf(K_WOOD, 0.95);
    limb(g, [[BX, 2.35, BZ], [t2[0], 1.86, t2[1]], [side ? -1.72 : t2[0], 1.3, side ? t2[1] : -1.72], [t1[0], 0.96, t1[1]], [x * 0.985, 0.45, z * 0.985], [x * 1.01, -0.08, z * 1.01]], [r * 1.5, r * 1.2, r, r * 1.05, r * 0.9, r * 1.2], { nu: nq(6), nv: nq(14), amp: 0.2, seed: k + 9, col: bark(k + 2) });
  });
  const boughs = [[BX + 1.25, 4.05, BZ + 0.5], [BX - 0.5, 4.15, BZ + 1.5], [BX + 0.5, 4.4, BZ - 0.45], [BX - 0.75, 3.95, BZ - 0.3], [BX + 0.7, 4.0, BZ + 1.65]];
  boughs.forEach((p, k) => { g.surf(K_WOOD, 0.95); limb(g, [[BX + 0.2, 3.2, BZ + 0.15], [lerp(BX, p[0], 0.5), 3.75, lerp(BZ, p[2], 0.5)], p], [0.17, 0.11, 0.06], { nu: nq(6), nv: nq(6), amp: 0.15, seed: k + 30, col: bark(k + 20) }); });
  [[BX + 0.3, 4.55, BZ + 0.35, 0.95], ...boughs.map((p) => [p[0], p[1] + 0.12, p[2], 0.72])].forEach(([x, y, z, r], k) => g.in(M(x, y, z), () => leafClump(g, r, 12160 + k, ST.leaf, 4, { flat: 0.55 })));
  // aerial roots let down from the boughs, not yet at the ground
  g.surf(K_WOOD, 0.95);
  [[BX + 1.1, 3.9, BZ + 0.5, 1.75], [BX - 0.4, 4.0, BZ + 1.4, 2.4], [BX + 0.65, 3.9, BZ + 1.55, 1.9], [BX + 0.9, 3.95, BZ + 0.9, 1.4], [BX - 0.6, 3.85, BZ - 0.2, 2.2]].forEach(([x, y, z, len], k) => g.tube([[x, y, z], [x + 0.03, y - len * 0.5, z + 0.02], [x, y - len, z - 0.02]], [0.02, 0.014, 0.008], 4, mul(ST.root, 0.8), false));
}
function drumRoost(g) {
  g.moss = 0.5;
  pad(g, 2, 2, 0.05, tintN(rgb(0x4e5a34), 3, 0.4, 4), 12201, { sq: 3 });
  // the mast: one palm trunk, ringed with old leaf scars, swelling at the root
  const H = 4.55, DY = 3.2, ax = (y) => [0.1 * Math.sin(y * 0.7), y, 0.07 * Math.sin(y * 0.5 + 1)];
  g.surf(K_WOOD, 0.95);
  limb(g, [-0.1, 0.5, 1.6, 2.7, 3.6, H].map(ax), [0.26, 0.17, 0.14, 0.13, 0.125, 0.12], { nu: nq(10), nv: nq(46), col: (x, y, z) => mul(ST.palm, (0.62 + 0.5 * tri1(y * 5.2)) * (0.85 + 0.3 * noise3(x * 9, y * 2, z * 9))) });
  const c0 = ax(DY);
  g.in(M(c0[0], DY, c0[2]), () => {
    // the platform on its struts, a rope rail, the thatched roof on four posts
    roundDeck(g, 0.8, ST.wood, 3);
    g.surf(K_WOOD, 0.9);
    for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + 0.3; g.beamTo([Math.cos(a) * 0.12, -0.62, Math.sin(a) * 0.12], [Math.cos(a) * 0.7, -0.07, Math.sin(a) * 0.7], 0.05, 0.05, 0.01, woodTint(ST.wood, k), 1); }
    ringRail(g, 0.75, 0.32, 10, ST.wood, 5, [Math.PI / 2, 0.42]);
    for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU + 0.785; g.surf(K_WOOD, 0.9); g.in(M(Math.cos(a) * 0.6, 0, Math.sin(a) * 0.6), () => g.cyl(0.03, 0.025, 0.82, 5, woodTint(ST.wood, k + 9), false, false)); }
    g.surf(K_ROOF, 0.96);
    rev(g, nq(22), nq(6), (a, t) => [lerp(1.06, 0.1, Math.pow(t, 0.8)) * (1 + 0.05 * Math.sin(a * 13) * (1 - t)), 0.72 + 0.95 * Math.pow(t, 1.25) - 0.05 * (1 - t) * Math.abs(Math.sin(a * 6.5))],
      (x, y, z) => mul(ST.thatch, (0.62 + 0.5 * noise3(x * 26, y * 2, z * 26)) * (0.75 + 0.3 * tri1(y * 5.5))));
    g.surf(K_PLAIN, 1); g.in(M(0, 0.74, 0), () => g.cyl(1.0, 1.0, 0.001, nq(14), [0.06, 0.045, 0.03], true, false));
    g.surf(K_PLAIN, 0.8); g.lathe([[0.14, 1.6], [0.16, 1.64], [0.14, 1.7]], nq(8), ST.teal);
    for (let k = 0; k < 9; k++) g.in(M(0, 1.66, 0, 0, k * 40 + 11, 14 - (k % 3) * 9), () => frond(g, 0.95 + 0.25 * hash1(k, 4), k));
    // a rack of javelins, a feathered standard, the long teal banner
    for (let k = 0; k < 5; k++) g.in(M(-0.52 + k * 0.045, 0, -0.42 - k * 0.03, 8 + k, 0, -7 + k * 2), () => { g.surf(K_WOOD, 0.9); g.cyl(0.011, 0.009, 0.95, 4, woodTint(rgb(0x9a7a4a), k), false, false); g.surf(K_PLAIN, 0.6); g.in(M(0, 0.95, 0), () => g.cyl(0.02, 0, 0.12, 4, ST.bone, false, false)); });
    g.in(onDrum(Math.PI, 0.82, -0.02), () => hanging(g, 0.42, 1.45, ST.teal, ST.tur, { device: ST.bone, point: true, bar: ST.bronze }));
    g.in(onDrum(0.25, 0.82, -0.02), () => hanging(g, 0.3, 0.8, ST.tur, ST.teal, { point: true, bar: ST.bronze }));
    // the great slit drum slung under the platform
    g.in(M(-0.5, -0.62, 0.44, 0, 0, -90), () => {
      log(g, 0.21, 0.2, 1.0, 12210, { bark: rgb(0x5a3a22), heart: rgb(0xb88a52), capB: true, seg: nq(12), vseg: 3 });
      g.surf(K_PLAIN, 0.8);
      for (const y of [0.08, 0.86]) g.lathe([[0.215, y], [0.225, y + 0.03], [0.215, y + 0.06]], nq(12), y < 0.5 ? ST.tur : ST.teal);
      g.surf(K_PLAIN, 1);
      g.in(M(0.15, 0.5, 0.155, 0, 45, 0), () => { g.cbox(0.012, 0.56, 0.035, 0.003, [0.03, 0.02, 0.015]); for (const y of [-0.28, 0.28]) g.in(M(0, y, 0), () => g.cbox(0.012, 0.035, 0.16, 0.003, [0.03, 0.02, 0.015])); });
    });
    for (const x of [-0.42, 0.42]) rope(g, [[x, -0.42, 0.44], [x * 1.1, -0.03, 0.62]], 0.012, rgb(0xb89c68), 4);
  });
  // vine guys to pegs at the corners, and the rope ladder
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * TAU + 0.785, p = ax(2.5), q = [Math.cos(a) * 1.2, 0.05, Math.sin(a) * 1.2];
    const pts = slung(g, [p[0], 2.5, p[2]], q, 0.12, 0.012, rgb(0x5a6a34), 7);
    g.surf(K_LEAF, 0.85);
    for (let i = 1; i < 7; i++) g.in(M(pts[i][0], pts[i][1] - 0.02, pts[i][2], 20, i * 70, 30), () => g.poly([[0, -0.07, 0], [0.045, 0, 0.01], [0, 0.07, 0], [-0.045, 0, 0.01]], 0, 0, 1, ST.leaf[i % 3]));
    g.in(M(q[0], 0, q[2], 0, 0, 0), () => stake(g, 0.03, 0.2, k));
  }
  ladder(g, [c0[0] + 0.05, 0.02, 0.92], [c0[0], DY, c0[2] + 0.74], 0.28, 12220, rgb(0xa88a5a));
  g.in(M(-0.7, 0, 0.55), () => standDrum(g, 0.15, 0.3, 7));
}

// =====================================================================================================
// THE GOSSAMER COURT OF THE RINGED GLADE: toadstools, briar and moth-wing; foxglove pink, midnight blue, fox-fire
// =====================================================================================================
const GS = { pink: rgb(0xd85a9a), pinkLt: rgb(0xf0a8c8), mid: rgb(0x2a2a5a), beetle: rgb(0x3a8a7a), silver: rgb(0xe8e8f0), glow: [0.4, 1.0, 0.75], red: rgb(0xc4261c), stem: rgb(0xe8dcc8), turf: rgb(0x4a8a3a), turfDk: rgb(0x1f4a26), briar: rgb(0x4a3a26), green: rgb(0x4a8a3a) };
/** a red-capped toadstool standing on the local origin: stem h, cap R; returns nothing. Spots are raised */
function toadstoolG(g, h, R, seed = 0, cap = GS.red) {
  g.surf(K_PLAIN, 0.85);
  limb(g, [[0, -0.04, 0], [R * 0.1 * Math.sin(seed), h * 0.5, R * 0.06], [0, h, 0]], [Math.max(0.035, R * 0.3), Math.max(0.028, R * 0.2), Math.max(0.03, R * 0.24)], { nu: nq(8), nv: nq(5), col: (x, y, z) => mul(GS.stem, 0.72 + 0.3 * noise3(x * 30, y * 3, z * 30)) });
  const dome = (a, t) => { const wob = 1 + 0.06 * Math.sin(a * 5 + seed); return [Math.sin(t * Math.PI / 2) * R * wob, h + R * 0.62 * Math.cos(t * Math.PI / 2) - R * 0.1 * Math.sin(t * Math.PI / 2) * (0.5 + 0.5 * Math.sin(a * 3 + seed))]; };
  g.surf(K_PLAIN, 0.5);
  rev(g, nq(18), nq(6), (a, t) => dome(a, 1 - t), (x, y, z) => mul(cap, 0.72 + 0.4 * noise3(x * 6 + seed, y * 6, z * 6)));
  g.surf(K_PLAIN, 0.9);
  g.sheet(nq(18), 1, (u, v) => { const a = u * TAU, q = dome(a, 1); return [Math.cos(a) * q[0] * (1 - 0.82 * v), q[1] - 0.14 * R * v, Math.sin(a) * q[0] * (1 - 0.82 * v)]; }, (x, y, z, nx, ny, nz, u) => mul(GS.stem, 0.5 + 0.4 * (Math.round(u * nq(18)) % 2)), true);
  const rnd = rng(seed * 97 + 5), ns = qual() < 0.75 ? 4 : 7;
  g.surf(K_PLAIN, 0.7);
  for (let i = 0; i < ns; i++) { const a = (i / ns) * TAU + rnd(), t = 0.2 + 0.6 * rnd(), q = dome(a, t); orb(g, Math.cos(a) * q[0] * 0.97, q[1] - 0.01 * R, Math.sin(a) * q[0] * 0.97, R * (0.07 + 0.07 * rnd()), [0.95, 0.93, 0.86], 0.7, 0); }
}
/** a round daub lying on a sheet fn(u, v) at (u, v), on both of its faces */
function spotOn(g, fn, u, v, r, col, n = 8) {
  const p = fn(u, v), a = fn(u + 0.02, v), b = fn(u, v + 0.02);
  const tu = new THREE.Vector3(a[0] - p[0], a[1] - p[1], a[2] - p[2]).normalize(), tv = new THREE.Vector3(b[0] - p[0], b[1] - p[1], b[2] - p[2]), nn = new THREE.Vector3().crossVectors(tu, tv).normalize();
  tv.crossVectors(nn, tu);
  for (const s of [1, -1]) {
    const o = [p[0] + nn.x * 0.006 * s, p[1] + nn.y * 0.006 * s, p[2] + nn.z * 0.006 * s];
    g.poly(Array.from({ length: n }, (_, k) => { const an = (k / n) * TAU, c = Math.cos(an) * r, d = Math.sin(an) * r; return [o[0] + tu.x * c + tv.x * d, o[1] + tu.y * c + tv.y * d, o[2] + tu.z * c + tv.z * d]; }), nn.x * s, nn.y * s, nn.z * s, col);
  }
}
/** a moth wing spread from the local origin toward +X and up: s long. Pale, banded, with one staring eye-spot */
function mothWing(g, s, seed = 0, hind = false, fz = 1) {
  const fn = (u, v) => {
    const a = hind ? lerp(-0.9, 0.25, v) : lerp(-0.2, 1.0, v), len = s * (hind ? 0.72 : 1) * (0.5 + 0.5 * Math.pow(Math.sin(Math.PI * (0.12 + 0.8 * v)), 0.7)) * (1 + 0.04 * Math.sin(v * 22 + seed));
    return [Math.cos(a) * len * u, Math.sin(a) * len * u, fz * (0.3 * s * u * u + 0.03 * s * Math.sin(v * 9) * u)];
  };
  g.surf(K_CLOTH, 0.75, 0, 0.06);
  g.sheet(nq(6), nq(8), fn, (x, y, z, nx, ny, nz, u, v) => {
    const band = tri1(u * 2.6 + 0.1 * Math.sin(v * 12));
    return mul(u > 0.93 ? GS.mid : band > 0.78 ? GS.pink : mix(GS.silver, GS.pinkLt, 0.35 * u), 0.86 + 0.2 * tri1(v * 9));
  });
  g.surf(K_PLAIN, 0.6); spotOn(g, fn, 0.66, 0.5, 0.13 * s, GS.mid, 10);
  g.surf(K_PLAIN, 0.5, 0, 1.1); spotOn(g, (u, v) => { const p = fn(u, v); return [p[0], p[1], p[2] + 0.004 * fz]; }, 0.66, 0.5, 0.06 * s, GS.glow, 8);
}
function ringThrone(g) {
  g.moss = 0.4;
  const hill = (r) => 0.02 + 0.34 * smooth(1.2, 0.25, r);
  pad(g, 3, 3, 0.04, tintN(GS.turf, 3, 0.4, 2), 12301, { sq: 3, kind: K_LEAF });
  // the mound: the grass inside the ring is darker than the glade's
  g.surf(K_LEAF, 0.95);
  g.sheet(nq(28), nq(6), (u, v) => { const a = u * TAU, r = 1.26 * (1 - v) * (1 + 0.03 * Math.sin(a * 7)); return [Math.cos(a) * r, hill(r) + 0.02 * noise3(Math.cos(a) * r * 3, 1, Math.sin(a) * r * 3), Math.sin(a) * r]; },
    (x, y, z) => mul(mix(GS.turfDk, GS.turf, smooth(1.05, 1.26, Math.hypot(x, z))), 0.75 + 0.5 * noise3(x * 7, 2, z * 7)), true, true);
  // thirteen toadstools, the least in front and the greatest behind
  for (let k = 0; k < 13; k++) {
    const a = Math.PI / 2 + ((k + 0.5) / 13) * TAU, f = (1 - Math.sin(a)) / 2, h = 0.34 + 1.66 * Math.pow(f, 1.2) * (0.78 + 0.3 * hash1(k, 3)), R = 0.17 + 0.27 * (h / 2) + 0.05 * hash1(k, 5), r0 = 1.22 + 0.05 * (hash1(k, 7) - 0.5);
    g.in(M(Math.cos(a) * r0, 0, Math.sin(a) * r0, (hash1(k, 8) - 0.5) * 7, k * 77, (hash1(k, 9) - 0.5) * 7), () => toadstoolG(g, h, R, 12310 + k));
    if (h > 0.9) g.in(M(Math.cos(a) * (r0 - R * 0.62), h - 0.06, Math.sin(a) * (r0 - R * 0.62)), () => { g.surf(K_PLAIN, 0.9); g.in(M(0, -0.12, 0), () => g.cyl(0.004, 0.004, 0.12, 3, GS.silver, false, false)); g.in(M(0, -0.1, 0), () => glim(g, 1.1, GS.glow, 1.3, GS.silver)); });
  }
  // the throne: living briar woven into a seat and a high back, roses in it, under a canopy of moth-wing
  const TZ = -0.2, TY = hill(0.2) - 0.02, cane = (sd) => (x, y, z) => mul(mix(GS.briar, rgb(0x3a5a2a), 0.5 * noise3(x * 4 + sd, y * 2, z * 4)), 0.7 + 0.5 * noise3(x * 20, y * 20, z * 20));
  g.in(M(0, TY, TZ), () => {
    g.surf(K_WOOD, 0.9);
    const canes = [];
    for (let i = 0; i < 7; i++) { const x = (i - 3) * 0.105, top = 1.72 - Math.abs(i - 3) * 0.17, pts = [[x * 1.25, -0.05, -0.2], [x * 0.95, 0.5, -0.27], [x * 1.1, top * 0.8, -0.32], [x * 0.55, top, -0.2 + 0.05 * (i % 2)]]; canes.push(pts); limb(g, pts, [0.036, 0.03, 0.024, 0.012], { nu: 5, nv: nq(8), col: cane(i) }); }
    for (const y of [0.62, 0.92, 1.2]) g.tube(Array.from({ length: 9 }, (_, k) => { const x = (k - 4) * 0.094 * (1.25 - y * 0.3); return [x, y + 0.03 * Math.sin(k * 2.1 + y * 5), -0.28 + (k % 2 ? 0.035 : -0.035)]; }), 0.017, 4, cane(y * 9), false);
    for (const e of [-1, 1]) {
      limb(g, [[e * 0.4, -0.05, 0.22], [e * 0.42, 0.34, 0.24], [e * 0.4, 0.6, 0.1], [e * 0.37, 0.58, -0.24]], [0.04, 0.034, 0.03, 0.026], { nu: 5, nv: nq(8), col: cane(e + 20) });
      limb(g, [[e * 0.4, -0.05, -0.18], [e * 0.43, 0.22, 0.0], [e * 0.4, 0.3, 0.26]], [0.03, 0.026, 0.02], { nu: 5, nv: nq(5), col: cane(e + 30) });
    }
    g.surf(K_CLOTH, 0.9);
    g.in(M(0, 0.34, 0), () => g.add(new THREE.IcosahedronGeometry(0.36, 1).scale(1.05, 0.26, 0.86), (x, y, z) => mul(mix(GS.mid, GS.pink, smooth(0.02, 0.07, y)), 0.8 + 0.3 * noise3(x * 12, y * 12, z * 12))));
    g.surf(K_PLAIN, 0.7);
    for (const p of canes) for (let k = 1; k < 4; k++) { const q = p[k]; g.in(M(q[0], q[1] - 0.1, q[2], 70 + k * 30, k * 90 + q[0] * 300, 0), () => g.cyl(0.011, 0, 0.06, 3, [0.3, 0.2, 0.12], false, false)); }
    [[-0.28, 1.2, -0.26], [0.2, 1.42, -0.24], [0.02, 1.76, -0.18], [-0.12, 0.98, -0.24], [0.33, 0.96, -0.24], [-0.41, 0.62, 0.12], [0.41, 0.6, 0.02]].forEach(([x, y, z], k) => { g.surf(K_PLAIN, 0.7); orb(g, x, y, z + 0.03, 0.05, k % 3 ? GS.pink : GS.pinkLt, 0.8, 0); g.surf(K_LEAF, 0.85); g.in(M(x + 0.05, y - 0.04, z + 0.02, 0, 0, 30), () => g.poly([[0, -0.05, 0], [0.035, 0, 0.01], [0, 0.05, 0], [-0.035, 0, 0.01]], 0, 0, 1, GS.green)); });
    for (const e of [-1, 1]) {
      g.in(M(e * 0.06, 1.66, -0.22, -18, e > 0 ? -24 : 204, 0), () => mothWing(g, 1.12, e, false, e));
      g.in(M(e * 0.06, 1.62, -0.24, -6, e > 0 ? -16 : 196, 0), () => mothWing(g, 1.0, e + 3, true, e));
    }
    g.surf(K_PLAIN, 0.6); orb(g, 0, 1.7, -0.22, 0.07, GS.beetle, 2.2, 0);
    for (const e of [-1, 1]) g.tube([[e * 0.02, 1.84, -0.2], [e * 0.1, 2.0, -0.1], [e * 0.2, 2.02, 0.02]], 0.006, 3, GS.mid, false);
  });
  // the pool at the throne's foot, rimmed with pebbles, and a few small caps in the grass
  g.in(M(0.06, hill(0.82) + 0.012, 0.82), () => {
    g.surf(K_PLAIN, 0.08, 0.2, 0.7); g.in(M(0, 0, 0, -90, 0, 0), () => dial(g, 0.27, (r) => mix(mul(GS.glow, 0.8), [0.05, 0.3, 0.34], smooth(0.2, 1, r)), 2, 14));
    for (let k = 0; k < 11; k++) { const a = (k / 11) * TAU; g.in(M(Math.cos(a) * 0.29, 0, Math.sin(a) * 0.26, 0, k * 50, 0), () => rock(g, 0.05 + 0.02 * hash1(k, 2), 0.03, 0.045, 12340 + k, rgb(0x9a9a92), { nu: 6 })); }
  });
  for (const [x, z, s] of [[0.55, 0.5, 0.16], [-0.6, 0.42, 0.13], [-0.35, 0.72, 0.1], [0.62, -0.1, 0.12]]) g.in(M(x, hill(Math.hypot(x, z)), z), () => toadstoolG(g, s, s * 0.55, x * 20, rgb(0xe8c84a)));
}
function dewLantern(g) {
  g.moss = 0.4;
  pad(g, 1, 1, 0.03, tintN(GS.turf, 4, 0.4, 5), 12401, { sq: 2.5, kind: K_LEAF, nu: 20, nv: 4 });
  // a rosette of broad felted leaves
  for (let k = 0; k < 6; k++) g.in(M(0, 0.02, 0, 0, k * 60 + 20, 0), () => { g.surf(K_LEAF, 0.9); g.sheet(nq(5), 2, (u, v) => { const wd = 0.13 * Math.sin(Math.PI * (0.08 + 0.9 * u)); return [0.04 + u * 0.42, 0.16 * Math.sin(u * 2.4) - 0.1 * u * u - Math.abs(v - 0.5) * wd * 0.5, (v - 0.5) * 2 * wd]; }, (x, y, z, nx, ny, nz, u, v) => mul(GS.green, (Math.abs(v - 0.5) < 0.1 ? 0.6 : 0.9) * (0.75 + 0.3 * hash1(k, 2)))); });
  // the stalk, nodding at the tip
  const SP = [[0, -0.05, 0], [0.02, 0.8, 0.0], [-0.03, 1.6, 0.02], [0.0, 2.3, 0.04], [0.1, 2.72, 0.1], [0.24, 2.9, 0.2]];
  const curve = new THREE.CatmullRomCurve3(SP.map((p) => new THREE.Vector3(...p))), at = (t) => { const p = curve.getPoint(clamp(t, 0, 1)); return [p.x, p.y, p.z]; };
  g.surf(K_LEAF, 0.85);
  limb(g, SP, [0.055, 0.045, 0.038, 0.03, 0.02, 0.012], { nu: nq(7), nv: nq(22), col: (x, y, z) => mul(mix(GS.green, rgb(0x6a4a5a), 0.35 * smooth(1.2, 2.8, y)), 0.75 + 0.4 * noise3(x * 20, y * 3, z * 20)) });
  // the bells: every one holds a bead of glowing dew
  const NB = 11;
  for (let i = 0; i < NB; i++) {
    const t = 0.36 + 0.62 * (i / (NB - 1)), p = at(t), s = lerp(1.25, 0.42, Math.pow(i / (NB - 1), 1.3)), a = [0.5, -0.5, 1.3, -1.2, 0.1][i % 5] + 0.3, bud = i > NB - 3;
    g.in(M(p[0], p[1], p[2], 0, 90 - (Math.PI / 2 - a) / DEG, 0), () => g.in(M(0, 0, 0.02, 0, 0, 0), () => {
      g.surf(K_LEAF, 0.85); g.tube([[0, 0, 0], [0, 0.03 * s, 0.07 * s], [0, 0, 0.12 * s]], 0.008 * s, 3, GS.green, false);
      g.in(M(0, 0, 0.12 * s, 38, 0, 0), () => {
        g.surf(K_CLOTH, 0.6, 0, 0.1);
        if (bud) { orb(g, 0, -0.06 * s, 0, 0.05 * s, GS.pink, 1.6, 0); return; }
        g.lathe([[0.1, -0.25], [0.085, -0.21], [0.062, -0.12], [0.05, -0.04], [0.02, 0]].map(([r, y]) => [r * s, y * s]), nq(8), (x, y, z) => mul(mix(GS.pinkLt, GS.pink, smooth(-0.25 * s, -0.05 * s, y)), 0.85 + 0.2 * noise3(x * 30, y * 30, z * 30)));
        g.surf(K_PLAIN, 0.2, 0, 1.5); orb(g, 0, -0.2 * s, 0, 0.05 * s, GS.glow, 1, 1);
      });
    }));
  }
  // the silk ladder wound round the stem
  const helix = (ph, dy) => Array.from({ length: nq(40) + 1 }, (_, k) => { const t = k / nq(40), p = at(0.03 + 0.72 * t), a = t * 5.5 * TAU + ph; return [p[0] + Math.cos(a) * 0.085, p[1] + dy, p[2] + Math.sin(a) * 0.085]; });
  const h1 = helix(0, 0), h2 = helix(0, 0.075);
  g.surf(K_CLOTH, 0.5, 0.2);
  g.tube(h1, 0.006, 3, GS.silver, false); g.tube(h2, 0.006, 3, GS.silver, false);
  for (let k = 0; k < h1.length; k += 1) g.tube([h1[k], h2[k]], 0.004, 3, mul(GS.silver, 0.85), false);
  // the watch-basket: a silver thimble lashed below the nodding tip, a thread of pennant above it
  const wp = at(0.8);
  g.in(M(wp[0] - 0.09, wp[1], wp[2] - 0.02), () => {
    g.surf(K_PLAIN, 0.3, 0.85);
    g.lathe([[0.03, 0], [0.085, 0.01], [0.1, 0.13], [0.115, 0.15], [0.1, 0.15], [0.085, 0.03], [0, 0.03]], nq(10), (x, y, z) => mul(GS.silver, 0.7 + 0.35 * (cells3(x * 40, y * 40, z * 40) > 0.25 ? 1 : 0.4)));
    g.surf(K_WOOD, 0.8); g.in(M(-0.07, 0.1, 0), () => g.cyl(0.006, 0.005, 0.5, 3, GS.mid, false, false));
    g.in(M(-0.07, 0.6, 0, 0, 200, 0), () => ribbon(g, 0.3, 0.06, GS.pink, 3, 0.2));
  });
}

// =====================================================================================================
// THE LANTERN COMMONS OF THE LOWLIGHT DEEPS: fitted dark stone, riveted iron and pewter, shutters, lamp-amber
// =====================================================================================================
const LL = { stone: rgb(0x3e444e), stoneLt: rgb(0x5a626c), coat: rgb(0x3a4a6a), cream: rgb(0xd8d0b8), pewter: rgb(0x7a8690), amber: rgb(0xffc04a), glow: [1.0, 0.45, 0.05], timber: rgb(0x4a4038), slate: rgb(0x2e3440), mirror: [0.92, 0.86, 0.7] };
const pewterC = (seed = 0, c = LL.pewter) => (x, y, z) => mul(c, 0.62 + 0.55 * noise3(x * 15 + seed, y * 15, z * 15));
const darkIron = (seed = 0) => (x, y, z) => mul([0.075, 0.08, 0.095], 0.7 + 0.7 * noise3(x * 15 + seed, y * 15, z * 15));
/** wall: a small shuttered window alight, w x h, its two pewter shutters folded back */
function litWindow(g, w, h, seed = 0) {
  g.surf(K_PLAIN, 0.5, 0, 0.85); g.in(M(0, 0, 0.012), () => g.poly([[-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [w / 2, h / 2, 0], [-w / 2, h / 2, 0]], 0, 0, 1, mul(LL.glow, 0.85 + 0.3 * hash1(seed, 3))));
  g.surf(K_PLAIN, 0.5, 0.7);
  g.in(M(0, 0, 0.018), () => { g.cbox(0.014, h, 0.012, 0.003, IRON); g.cbox(w, 0.014, 0.012, 0.003, IRON); });
  for (const e of [-1, 1]) g.in(M(e * (w / 2 + w * 0.27), 0, 0.016, 0, e * -18, 0), () => g.cbox(w * 0.5, h * 1.06, 0.014, 0.004, pewterC(seed + e)));
  g.in(M(0, -h / 2 - 0.02, 0.02), () => g.cbox(w * 1.3, 0.03, 0.04, 0.006, LL.stoneLt));
}
/** a hanging lamp of the commons at the local origin (its top): an amber glass in a pewter cage under a wide hood */
function commonsLamp(g, s, glow = 1.3) {
  g.surf(K_PLAIN, 0.45, 0.8);
  g.lathe([[0.02, 0], [0.03, -0.03], [0.2, -0.1], [0.22, -0.13], [0.18, -0.13]].reverse().map(([r, y]) => [r * s, y * s]), nq(10), pewterC(1));
  g.lathe([[0.03, -0.5], [0.12, -0.46], [0.14, -0.43]].map(([r, y]) => [r * s, y * s]), nq(8), pewterC(2));
  for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; g.in(M(Math.cos(a) * 0.14 * s, -0.28 * s, Math.sin(a) * 0.14 * s), () => g.cbox(0.016 * s, 0.32 * s, 0.016 * s, 0.003, IRON)); }
  g.surf(K_PLAIN, 0.25, 0, glow);
  g.lathe([[0.1, -0.44], [0.13, -0.36], [0.13, -0.2], [0.09, -0.13]].map(([r, y]) => [r * s, y * s]), nq(8), (x, y, z) => mul(LL.glow, 0.8 + 0.4 * tri1(Math.atan2(z, x) / TAU * 6)));
}
function lampShaft(g, f) {
  g.moss = 0.15;
  pad(g, 2, 2, 0.04, tintN(rgb(0x4a4a48), 3, 0.4, 2), 12501, { sq: 3 });
  // the shaft-head: a round tower of fitted dark stone, open at the top
  const R = 0.62, TH = 3.0, st = stoneStyle(0x3e444e, { course: 0.2, len: [0.3, 0.52], cell: 0.3 / qual(), seed: 12502, var: 0.2, mortar: [0.02, 0.02, 0.025], pal: [LL.stone, mul(LL.stone, 0.8), mul(LL.stone, 1.25), mix(LL.stone, LL.coat, 0.4), mul(LL.stone, 0.65)] });
  drumWall(g, R, 0, TH, st, 12503);
  g.surf(K_STONE, 0.9);
  g.lathe([[R + 0.1, -0.05], [R + 0.1, 0.16], [R + 0.02, 0.22]], nq(20), tintN(LL.stoneLt, 7, 0.3));
  g.lathe([[R, TH - 0.04], [R + 0.08, TH], [R + 0.08, TH + 0.1], [R - 0.14, TH + 0.1], [R - 0.14, TH - 0.5]], nq(20), tintN(LL.stoneLt, 7, 0.3));
  g.surf(K_PLAIN, 1, 0, 0.5); g.in(M(0, TH - 0.5, 0), () => g.cyl(R - 0.14, R - 0.14, 0.001, nq(16), (x, y, z) => mul(LL.glow, 0.25 + 0.5 * smooth(0.5, 0, Math.hypot(x, z))), false, true));
  g.surf(K_PLAIN, 0.5, 0.8);
  for (const y of [1.0, 2.0]) g.lathe([[R + 0.004, y], [R + 0.02, y + 0.015], [R + 0.02, y + 0.075], [R + 0.004, y + 0.09]], nq(20), darkIron(y));
  for (let k = 0; k < 16; k++) for (const y of [1.045, 2.045]) g.in(onDrum((k / 16) * TAU, R + 0.02, y), () => g.stud(0.016, LL.pewter, 5));
  // a door at the foot under a hooded lamp; shuttered slits up the wall
  g.in(onDrum(Math.PI / 2, R + 0.012, 0.2), () => {
    g.surf(K_PLAIN, 0.5, 0.7); g.in(M(0, 0.36, 0), () => g.cbox(0.4, 0.72, 0.03, 0.006, (x, y, z) => mul(LL.pewter, (0.5 + 0.2 * hash1(Math.floor(y / 0.18 + 9), 1)) * (0.8 + 0.3 * noise3(x * 20, y * 20, 1)))));
    for (const y of [0.1, 0.36, 0.62]) for (const e of [-1, 1]) g.in(M(e * 0.15, y, 0.016), () => g.stud(0.018, LL.pewter, 5));
    g.surf(K_STONE, 0.9); g.in(M(0, 0.78, 0.02), () => g.cbox(0.56, 0.1, 0.1, 0.012, tintN(LL.stoneLt, 7, 0.3)));
    g.in(M(0, 1.02, 0.03), () => bracketLamp(g, 0.9, LL.glow, { shape: 'cage', frame: LL.pewter, glow: 1.2 }));
  });
  [[0.3, 1.5], [2.3, 0.62], [3.7, 1.62], [5.2, 2.5], [1.2, 2.55]].forEach(([a, y], k) => g.in(onDrum(a, R + 0.004, y), () => litWindow(g, 0.12, 0.24, k)));
  // the outside stair: iron treads on brackets winding once round the tower, a rail of chain
  const NS = 27, a0 = Math.PI / 2 - 0.6, rail = [];
  for (let k = 0; k < NS; k++) {
    const a = a0 - k * 0.225, y = 0.16 + (k * (TH - 0.1)) / NS;
    g.surf(K_PLAIN, 0.6, 0.8);
    g.in(onDrum(a, R + 0.14, y), () => { g.cbox(0.19, 0.022, 0.26, 0.004, darkIron(k)); g.in(M(0, -0.07, -0.06, 38, 0, 0), () => g.cbox(0.02, 0.02, 0.2, 0.003, IRON)); });
    if (k % 3 === 0 || k === NS - 1) { g.in(M(Math.cos(a) * (R + 0.25), y, Math.sin(a) * (R + 0.25)), () => g.cyl(0.008, 0.008, 0.3, 3, IRON, false, false)); }
    rail.push([Math.cos(a) * (R + 0.25), y + 0.3, Math.sin(a) * (R + 0.25)]);
  }
  g.surf(K_PLAIN, 0.5, 0.8); g.tube(rail, 0.011, 4, LL.pewter, false);
  // the cradle: three iron ribs meeting over the mouth, the mirror ring, and the great lamp on its chains
  const AY = TH + 1.62;
  g.surf(K_PLAIN, 0.55, 0.85);
  for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU + 0.5, c = Math.cos(a), s = Math.sin(a); g.tube([[c * R, TH + 0.08, s * R], [c * R * 1.04, TH + 0.6, s * R * 1.04], [c * R * 0.8, TH + 1.15, s * R * 0.8], [c * R * 0.3, TH + 1.52, s * R * 0.3], [0, AY, 0]], 0.03, 5, darkIron(k), false); }
  g.lathe([[0.03, AY - 0.1], [0.09, AY - 0.04], [0.09, AY + 0.04], [0.03, AY + 0.1], [0, AY + 0.2]], nq(8), pewterC(3));
  const MY = TH + 0.52, MR = 0.56;
  g.in(M(0, MY, 0, 90, 0, 0), () => g.add(new THREE.TorusGeometry(MR, 0.018, 4, nq(20)), IRON));
  for (let k = 0; k < 9; k++) g.in(onDrum((k / 9) * TAU + 0.15, MR, MY + 0.02, 24), () => {
    g.surf(K_PLAIN, 0.5, 0.8); g.in(M(0, 0.12, 0.008), () => g.cbox(0.25, 0.3, 0.012, 0.004, pewterC(k)));
    g.surf(K_PLAIN, 0.06, 1, 0.22); g.in(M(0, 0.12, -0.001), () => g.poly([[-0.105, -0.13, 0], [0.105, -0.13, 0], [0.105, 0.13, 0], [-0.105, 0.13, 0]], 0, 0, -1, k % 2 ? LL.mirror : mul(LL.mirror, 1.1)));
  });
  const LY = TH + 1.12;
  links(g, [[0, AY - 0.1, 0], [0, LY, 0]], 0.08, IRON);
  g.in(M(0, LY, 0), () => commonsLamp(g, 1.9, 0.85));
  f.surf(K_PLAIN, 1, 0, 0.7); orb(f, 0, LY - 0.55, 0, 0.58, [1.0, 0.42, 0.04], 1, 1);
  // the winch-house against the foot of the tower, its cable going up to the cradle
  g.in(M(0.6, 0, -0.62, 0, 45, 0), () => {
    g.surf(K_STONE, 0.9); box(g, 0, 0.2, 0, 0.62, 0.4, 0.56, tintN(LL.stone, 6, 0.3), 0.02);
    g.surf(K_WOOD, 0.9); box(g, 0, 0.6, 0, 0.58, 0.44, 0.52, (x, y, z) => mul(LL.timber, 0.7 + 0.5 * hash1(Math.floor(x / 0.1 + 20), Math.floor(z / 0.1 + 20))), 0.012);
    g.surf(K_ROOF, 0.7); g.in(M(0, 0.82, 0), () => prism(g, [[-0.36, 0], [0.36, 0], [0.3, 0.1], [-0.36, 0.34]], 0.66, tintN(LL.slate, 9, 0.4), [0, 0.1]));
    g.in(M(0, 0.6, 0.262), () => litWindow(g, 0.14, 0.16, 7));
    g.surf(K_WOOD, 0.9);
    for (const e of [-1, 1]) g.in(M(0.44, 0.3, e * 0.2), () => g.cbox(0.06, 0.6, 0.05, 0.008, woodTint(LL.timber, e)));
    g.surf(K_PLAIN, 0.5, 0.8);
    g.in(M(0.44, 0.5, -0.19, 90, 0, 0), () => { g.cyl(0.09, 0.09, 0.38, nq(10), (x, y, z) => mul(rgb(0xb89c68), 0.7 + 0.3 * tri1(y * 30)), true, true); for (const y of [-0.01, 0.37]) g.in(M(0, y, 0), () => g.cyl(0.14, 0.14, 0.02, nq(10), darkIron(y), true, true)); });
  });
  rope(g, [[0.93, 0.56, -0.93], [0.52, TH + 0.14, -0.52], [0.06, AY - 0.12, -0.06]], 0.011, rgb(0xb89c68), 4);
}
function windingHouse(g) {
  g.moss = 0.15;
  pad(g, 4, 3, 0.03, tintN(rgb(0x4a4a48), 3, 0.4, 2), 12601, { sq: 6 });
  const HX = 1.68, ZC = -0.52, HZ = 0.84, Y1 = 1.2, Y2 = 2.0, ZF = ZC + HZ;
  const st = stoneStyle(0x3e444e, { course: 0.2, len: [0.34, 0.6], cell: 0.32 / qual(), seed: 12602, var: 0.2, mortar: [0.02, 0.02, 0.025], pal: [LL.stone, mul(LL.stone, 0.8), mul(LL.stone, 1.25), mix(LL.stone, LL.coat, 0.4), mul(LL.stone, 0.65)] });
  // the stone storey with its two rail-mouths
  g.in(M(0, 0, ZC), () => stoneBox(g, HX, HZ, 0, Y1, st, 12603));
  for (const e of [-1, 1]) g.in(M(e * 0.84, 0, ZF + 0.022), () => {
    archFrame(g, 0.72, 0.92, 'round', tintN(LL.stoneLt, 7, 0.3), { t: 0.05, fill: [0.015, 0.015, 0.02], fillRough: 1 });
    g.surf(K_PLAIN, 0.5, 0, 0.8); g.in(M(0.2, 0.6, 0.012), () => g.poly([[-0.03, -0.04, 0], [0.03, -0.04, 0], [0.03, 0.04, 0], [-0.03, 0.04, 0]], 0, 0, 1, mul(LL.glow, 0.7)));
    g.surf(K_STONE, 0.9); g.in(M(0, 0.94, 0.03), () => g.cbox(0.16, 0.2, 0.08, 0.02, LL.stoneLt));
  });
  g.in(M(0, 0.72, ZF + 0.03), () => bracketLamp(g, 0.9, LL.glow, { shape: 'cage', frame: LL.pewter, glow: 1.2 }));
  for (const e of [-1, 1]) g.in(M(e * 1.62, 0.72, ZF + 0.03), () => bracketLamp(g, 0.8, LL.glow, { shape: 'cage', frame: LL.pewter, glow: 1.2 }));
  // the timber storey, jettied out on corbels: a row of small shuttered windows, every one alight
  const plank = (sd) => (x, y, z) => mul(LL.timber, (0.72 + 0.4 * hash1(Math.floor((Math.abs(x) > HX ? z : x) / 0.14 + 40), sd)) * (0.9 + 0.2 * noise3(x * 5, y * 30, z * 5)));
  g.surf(K_WOOD, 0.9);
  box(g, 0, (Y1 + Y2) / 2, ZC, 2 * HX + 0.14, Y2 - Y1, 2 * HZ + 0.14, plank(1), 0.012);
  box(g, 0, Y1 + 0.035, ZC, 2 * HX + 0.2, 0.09, 2 * HZ + 0.2, woodTint(mul(LL.timber, 0.7), 2), 0.015);
  box(g, 0, Y2 - 0.02, ZC, 2 * HX + 0.2, 0.08, 2 * HZ + 0.2, woodTint(mul(LL.timber, 0.7), 3), 0.015);
  for (let i = 0; i < 8; i++) { const x = -HX + (i * 2 * HX) / 7; for (const e of [-1, 1]) g.in(M(x, (Y1 + Y2) / 2, ZC + e * (HZ + 0.075)), () => g.cbox(0.07, Y2 - Y1, 0.03, 0.006, woodTint(mul(LL.timber, 0.6), i))); }
  for (let i = 0; i < 7; i++) for (const e of [1, -1]) g.in(M(0, 0, ZC).multiply(onFace(e > 0 ? 0 : 2, (-HX + ((i + 0.5) * 2 * HX) / 7) * e, Y1 + 0.44, HZ + 0.072)), () => litWindow(g, 0.14, 0.24, i + e));
  for (const s of [1, 3]) for (const x of [-0.38, 0.38]) g.in(M(0, 0, ZC).multiply(onFace(s, x, Y1 + 0.44, HX + 0.072)), () => litWindow(g, 0.14, 0.24, s * 3 + x));
  g.surf(K_PLAIN, 0.5, 0.8);
  for (let i = 0; i < 12; i++) g.in(M(-HX + 0.1 + (i * (2 * HX - 0.2)) / 11, Y1 + 0.035, ZF + 0.102), () => g.stud(0.018, LL.pewter, 5));
  // the roof of dark slate
  hipRoof(g, HX + 0.16, HZ + 0.16, Y2 + 0.02, Y2 + 0.56, HX - 0.5, [LL.slate, mul(LL.slate, 0.8), mul(LL.slate, 1.25), mix(LL.slate, LL.coat, 0.5)], 12610, { cz: ZC, tw: 0.3, th: 0.24, ridgeCol: LL.pewter });
  // the headgear: an A-frame on the roof carrying the big spoked winding-wheel, its cable run down to a sheave
  const WX = 0.78, WY = 3.42, WR = 0.78;
  g.surf(K_WOOD, 0.9);
  for (const e of [-1, 1]) {
    for (const d of [-1, 1]) g.beamTo([WX + d * 0.62, Y2 + 0.2, ZC + e * 0.2], [WX, WY, ZC + e * 0.2], 0.09, 0.08, 0.012, woodTint(LL.timber, e + d * 3), 2);
    g.beamTo([WX - 0.3, Y2 + 0.82, ZC + e * 0.2], [WX + 0.3, Y2 + 0.82, ZC + e * 0.2], 0.07, 0.07, 0.01, woodTint(LL.timber, e + 9), 1);
  }
  g.in(M(WX, WY, ZC), () => {
    g.surf(K_PLAIN, 0.5, 0.85);
    g.add(new THREE.TorusGeometry(WR, 0.045, 5, nq(26)), darkIron(1));
    g.add(new THREE.TorusGeometry(WR - 0.09, 0.02, 4, nq(22)), pewterC(4));
    for (let k = 0; k < 8; k++) g.in(M(0, 0, 0, 0, 0, k * 45 + 10), () => g.in(M(WR / 2, 0, 0), () => g.cbox(WR - 0.04, 0.035, 0.03, 0.006, pewterC(k))));
    g.in(M(0, 0, -0.26, 90, 0, 0), () => g.cyl(0.07, 0.07, 0.52, nq(8), darkIron(2), true, true));
    g.in(M(0, 0, 0.05, 90, 0, 0), () => g.cyl(0.13, 0.13, 0.04, nq(8), LL.pewter, true, true));
  });
  const SX = -1.05, SY = Y2 + 0.74;
  g.surf(K_WOOD, 0.9);
  for (const e of [-1, 1]) g.beamTo([SX, Y2 + 0.2, ZC + e * 0.14], [SX, SY, ZC + e * 0.14], 0.06, 0.06, 0.01, woodTint(LL.timber, e + 14), 1);
  g.surf(K_PLAIN, 0.5, 0.85);
  g.in(M(SX, SY, ZC), () => { g.add(new THREE.TorusGeometry(0.2, 0.03, 4, nq(12)), darkIron(5)); for (let k = 0; k < 4; k++) g.in(M(0, 0, 0, 0, 0, k * 45), () => g.cbox(0.4, 0.025, 0.02, 0.004, LL.pewter)); });
  rope(g, [[WX - 0.2, WY + WR + 0.03, ZC], [SX + 0.02, SY + 0.22, ZC]], 0.014, [0.2, 0.2, 0.22], 4);
  rope(g, [[SX - 0.21, SY, ZC], [SX - 0.21, Y2 + 0.3, ZC]], 0.014, [0.2, 0.2, 0.22], 4);
  rope(g, [[WX + WR + 0.03, WY, ZC], [WX + WR + 0.03, Y2 + 0.1, ZC]], 0.014, [0.2, 0.2, 0.22], 4);
  // the yard: a turntable, rails from both mouths, a wagon half out of one of them
  const TZ = 1.0, railTo = (a, b) => { const fr = along(a, b); g.surf(K_PLAIN, 0.5, 0.85); g.in(fr.m, () => { for (const e of [-1, 1]) g.in(M(0, 0, e * 0.11), () => g.beam(fr.L, 0.03, 0.025, 0.005, darkIron(a[0]), 1)); g.surf(K_WOOD, 0.9); const n = Math.max(2, Math.round(fr.L / 0.16)); for (let i = 0; i < n; i++) g.in(M(-fr.L / 2 + ((i + 0.5) * fr.L) / n, -0.022, 0), () => g.cbox(0.06, 0.02, 0.34, 0.004, woodTint(mul(LL.timber, 0.8), i))); }); };
  for (const e of [-1, 1]) railTo([e * 0.84, 0.05, ZF + 0.02], [e * 0.3, 0.05, TZ - 0.18]);
  railTo([0.4, 0.05, TZ + 0.3], [1.5, 0.05, TZ + 0.42]);
  g.in(M(0, 0, TZ), () => {
    g.surf(K_STONE, 0.9); g.lathe([[0.47, -0.04], [0.47, 0.06], [0.4, 0.06]], nq(18), tintN(LL.stoneLt, 7, 0.3));
    g.in(M(0, 0.05, 0), () => roundDeck(g, 0.4, LL.timber, 5, 0.04));
    g.in(M(0, 0, 0, 0, 28, 0), () => { g.surf(K_PLAIN, 0.5, 0.85); for (const e of [-1, 1]) g.in(M(0, 0.065, e * 0.11), () => g.beam(0.78, 0.03, 0.025, 0.005, darkIron(e), 1)); });
    g.surf(K_PLAIN, 0.5, 0.85); g.in(M(0.3, 0.05, -0.2), () => { g.cyl(0.02, 0.016, 0.34, 4, IRON, false, true); orb(g, 0, 0.36, 0, 0.035, LL.pewter, 1, 0); });
  });
  g.in(M(-0.84, 0.05, ZF + 0.2), () => {
    g.surf(K_WOOD, 0.9);
    g.in(M(0, 0.25, 0), () => g.sheet(4, 1, (u, v) => { const a = (u + 0.125) * TAU, k = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))), w = v ? 1 : 0.72; return [Math.cos(a) * k * 0.17 * w, v * 0.24 - 0.12, Math.sin(a) * k * 0.24 * w]; }, (x, y, z) => mul(LL.timber, 0.75 + 0.5 * hash1(Math.floor(y * 20 + 9), 3)), true, true));
    g.in(M(0, 0.13, 0), () => g.cbox(0.24, 0.02, 0.34, 0.004, mul(LL.timber, 0.6)));
    g.surf(K_PLAIN, 0.5, 0.8);
    g.in(M(0, 0.37, 0), () => { for (const e of [-1, 1]) { g.in(M(e * 0.17, 0, 0), () => g.cbox(0.02, 0.025, 0.5, 0.004, LL.pewter)); g.in(M(0, 0, e * 0.24), () => g.cbox(0.36, 0.025, 0.02, 0.004, LL.pewter)); } });
    for (const e of [-1, 1]) for (const d of [-1, 1]) g.in(M(e * 0.11, 0.07, d * 0.14, 0, 0, 90), () => g.in(M(0, -0.015, 0), () => g.cyl(0.07, 0.07, 0.03, nq(8), darkIron(e + d), true, true)));
    g.surf(K_PLAIN, 0.3, 0.2, 0.5);
    for (const [x, z, r] of [[0, 0, 0.11], [0.05, 0.12, 0.08], [-0.04, -0.13, 0.09]]) orb(g, x, 0.37, z, r, mul(LL.amber, 0.7), 0.8, 0);
  });
  // a stack of lamp-oil casks and a signal lamp on a post by the turntable
  for (const [x, z, sd] of [[1.5, 0.74, 1], [1.72, 0.92, 2]]) g.in(M(x, 0.02, z), () => barrel(g, 0.13, 0.32, rgb(0x5a4a3a), sd));
  g.in(M(-1.2, 0, 1.12), () => { g.surf(K_PLAIN, 0.5, 0.85); g.cyl(0.03, 0.022, 1.25, 5, darkIron(7), false, true); g.tube([[0, 1.2, 0], [0, 1.42, 0.02], [0.14, 1.5, 0.02], [0.24, 1.42, 0.02]], 0.014, 4, IRON, false); g.in(M(0.24, 1.42, 0.02), () => commonsLamp(g, 0.75, 1.3)); });
}

// =====================================================================================================
// THE STONEHIDE TRIBES OF THE SHATTERED PASSES: boulders nobody else could lift, horn, knotted hide, red hands, snow
// =====================================================================================================
const SH = { rock: rgb(0x7a8288), rockDk: rgb(0x565c66), ochre: rgb(0xb8a03a), rust: rgb(0x8a3a22), red: rgb(0xa8281a), slate: rgb(0x4a4e56), bone: rgb(0xd8ccb0), hide: rgb(0x7a5a3a), frost: [0.55, 0.82, 1.0] };
const SH_ROCKS = [rgb(0x7a8288), rgb(0x666c74), rgb(0x8a8a80), rgb(0x8a7a5a), rgb(0x5a6068), rgb(0x94989c), rgb(0x7a6a5e)];
/** a horn standard: a leaning pole with a pair of horns at its head and a hide banner under them */
function hornStandard(g, h, seed = 0, col = SH.rust) {
  g.surf(K_WOOD, 0.95); g.cyl(0.03, 0.022, h, 5, woodTint(rgb(0x5a4632), seed), false, true);
  for (const e of [-1, 1]) g.in(M(0, h - 0.05, 0), () => horn(g, [[0, 0, 0], [e * 0.14, 0.03, 0], [e * 0.26, 0.14, 0.02], [e * 0.3, 0.32, 0.03]], 0.05, SH.bone, mul(SH.bone, 0.4), { nu: nq(6), nv: nq(8) }));
  g.surf(K_WOOD, 0.9); g.in(M(0, h - 0.22, 0.02), () => g.cbox(0.4, 0.03, 0.03, 0.006, woodTint(rgb(0x5a4632), seed + 2)));
  g.in(M(0, h - 0.23, 0.03), () => rag(g, 0.34, 0.62 + 0.2 * hash1(seed, 3), col, seed, 0.5, seed % 2 ? SH.ochre : null));
  g.surf(K_PLAIN, 0.7); for (const e of [-1, 1]) g.in(M(e * 0.19, h - 0.32, 0.03), () => g.cyl(0.012, 0.008, 0.1, 4, SH.bone, false, true));
}
/** a ram's skull with curled horns, s across the horns, looking out along +Z */
function ramSkull(g, s, seed = 0) {
  g.surf(K_PLAIN, 0.75);
  g.in(M(0, 0, 0.1 * s), () => g.add(new THREE.IcosahedronGeometry(0.2 * s, 1).scale(0.75, 0.8, 1.2), (x, y, z) => mul(SH.bone, (0.75 + 0.35 * noise3(x * 20 + seed, y * 20, z * 20)) * (z > 0.16 * s && Math.abs(x) < 0.03 * s ? 0.5 : 1))));
  g.in(M(0, -0.07 * s, 0.3 * s), () => g.add(new THREE.IcosahedronGeometry(0.1 * s, 0).scale(0.8, 0.9, 1.4), mul(SH.bone, 0.85)));
  g.surf(K_PLAIN, 1); for (const e of [-1, 1]) orb(g, e * 0.095 * s, 0.03 * s, 0.2 * s, 0.045 * s, [0.03, 0.025, 0.02], 1, 0);
  for (const e of [-1, 1]) horn(g, Array.from({ length: 8 }, (_, k) => { const t = k / 7, a = -0.5 + t * 5.0, r = s * (0.22 - 0.1 * t); return [e * s * (0.12 + 0.36 * t), 0.06 * s + Math.sin(a) * r - 0.1 * s * t, -0.02 * s - Math.cos(a) * r + 0.1 * s]; }), 0.085 * s, mul(SH.bone, 0.85), mul(SH.hide, 0.6), { nu: nq(6), nv: nq(14), rings: 60 });
}
function mootCairn(g) {
  g.moss = 0.25;
  pad(g, 3, 3, 0.05, tintN(rgb(0x6a6e68), 3, 0.4, 2), 12701, { sq: 3 });
  // the cairn: every stone the size of a cart and no two from the same hillside
  const CZ = -0.42, stones = [];
  for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + 0.3; stones.push([Math.cos(a) * 0.74, 0.4, CZ + Math.sin(a) * 0.7, 0.5, 0.44, 0.48]); }
  stones.push([0, 0.42, CZ, 0.5, 0.46, 0.5]);
  for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU + 0.9; stones.push([Math.cos(a) * 0.44, 1.12, CZ + Math.sin(a) * 0.42, 0.46, 0.4, 0.44]); }
  for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU + 0.2; stones.push([Math.cos(a) * 0.27, 1.76, CZ + Math.sin(a) * 0.26, 0.4, 0.36, 0.38]); }
  stones.push([0.02, 2.34, CZ, 0.44, 0.34, 0.42]);
  stones.forEach(([x, y, z, rx, ry, rz], k) => g.in(M(x, y, z, (hash1(k, 1) - 0.5) * 16, k * 67, (hash1(k, 2) - 0.5) * 16), () => rock(g, rx * (0.92 + 0.2 * hash1(k, 3)), ry, rz * (0.92 + 0.2 * hash1(k, 4)), 12710 + k, SH_ROCKS[k % 7], { nu: 18, snow: y > 1.5 ? 0.55 : y > 1 ? 0.25 : 0 })));
  // the speaking-stone on top: flat, worn by feet, a summoning horn laid on it
  const TY = 2.74;
  g.in(M(0, TY, CZ, 0, 20, 2), () => rock(g, 0.68, 0.11, 0.54, 12740, rgb(0x94989c), { nu: 20, top: 0.55, bot: 0.6, snow: 0.3 }));
  g.in(M(0.1, TY + 0.1, CZ + 0.08, 0, 30, 0), () => horn(g, [[-0.3, 0.06, 0], [-0.1, 0.03, 0.02], [0.12, 0.06, 0], [0.3, 0.16, -0.03]], 0.085, SH.bone, mul(SH.hide, 0.7), { nu: nq(7), nv: nq(10) }));
  // horn standards and hide banners wedged between the stones
  [[-0.92, 1.0, CZ + 0.5, -24, 2.1, 1], [0.95, 0.95, CZ + 0.42, 22, 2.3, 2], [-0.5, 1.9, CZ + 0.3, -14, 1.5, 3], [0.55, 1.85, CZ + 0.2, 16, 1.6, 4], [0, 2.8, CZ - 0.3, 3, 1.3, 5]].forEach(([x, y, z, lean, h, sd]) => g.in(M(x, y - 0.5, z, 6, 0, -lean), () => hornStandard(g, h, sd, sd % 2 ? SH.rust : SH.red)));
  // the fire-pit before it and the ring of sitting-boulders, worn smooth
  const FZ = 0.78;
  for (let k = 0; k < 9; k++) { const a = (k / 9) * TAU; g.in(M(Math.cos(a) * 0.27, 0.05, FZ + Math.sin(a) * 0.27, 0, k * 50, 0), () => rock(g, 0.085, 0.07, 0.075, 12750 + k, SH_ROCKS[(k + 3) % 7], { nu: 8 })); }
  g.surf(K_PLAIN, 1); g.in(M(0, 0.03, FZ), () => g.cyl(0.24, 0.24, 0.02, nq(10), charCol(3), false, true));
  g.surf(K_WOOD, 0.95); for (let k = 0; k < 4; k++) g.in(M(0, 0.07, FZ, 0, k * 47, 14), () => g.in(M(-0.17, 0, 0, 0, 0, -90), () => g.cyl(0.035, 0.03, 0.34, 5, charCol(k), true, true)));
  g.in(M(0, 0.08, FZ), () => fire(g, 0.5, FIRE_HOT, 4));
  [[-1.15, 0.5], [1.15, 0.45], [-0.82, 1.14], [0.85, 1.12], [0.02, 1.3]].forEach(([x, z], k) => g.in(M(x, 0.14, z, 0, k * 80, 0), () => rock(g, 0.24, 0.19, 0.22, 12760 + k, SH_ROCKS[(k * 2 + 1) % 7], { nu: 14, top: 0.6 })));
  // a little cairn of three: the tribes' mark
  [[0.12, 0.09], [0.09, 0.07], [0.06, 0.05]].reduce((y, [r, hh], k) => { g.in(M(1.22, y + hh, -0.2, 0, k * 60, 0), () => rock(g, r, hh, r * 0.9, 12770 + k, SH_ROCKS[k + 2], { nu: 8 })); return y + hh * 1.7; }, 0);
}
function trollGate(g) {
  g.moss = 0.1;
  pad(g, 2, 2, 0.05, (x, y, z) => mix(mul(rgb(0x6a6e68), 0.75 + 0.4 * noise3(x * 3, 1, z * 3)), [0.86, 0.9, 0.95], smooth(0.45, 0.7, noise3(x * 2.1 + 4, 2, z * 2.1))), 12801, { sq: 3 });
  // two leaning pillars of stacked boulders, red hand-prints of everyone who helped raise them
  const tops = [];
  for (const e of [-1, 1]) {
    let y = 0;
    [[0.42, 0.36, 0.42], [0.39, 0.35, 0.39], [0.36, 0.33, 0.37], [0.34, 0.31, 0.35], [0.31, 0.29, 0.33]].forEach(([rx, ry, rz], k) => {
      const x = e * (0.7 - 0.012 * k * k - 0.025 * k);
      g.in(M(x, y + ry * 0.86, 0.02 * Math.sin(k * 2 + e), (hash1(k, e + 3) - 0.5) * 10, 0, e * (4 + 2 * k)), () => {
        const at = rock(g, rx, ry, rz, 12810 + k * 3 + e, SH_ROCKS[(k * 2 + (e > 0 ? 1 : 4)) % 7], { nu: 20, snow: k === 4 ? 0.3 : 0 }), sd = k * 7 + e + 30;
        g.surf(K_PLAIN, 0.9);
        for (let i = 0; i < 4; i++) handDaub(g, at, [(hash1(sd, i) - 0.5) * 0.9, (hash1(sd, i + 5) - 0.45) * 0.9, i % 2 ? -1 : 1], 0.3 + 0.1 * hash1(sd, i + 9), mul(SH.red, 0.8 + 0.4 * hash1(sd, i + 20)), (hash1(sd, i + 12) - 0.5) * 80);
      });
      y += ry * 1.66;
      if (k === 4) tops.push([x, y]);
    });
  }
  // the lintel: one slab, far too heavy; snow lying on it, icicles under its lip
  const LY = tops[0][1] + 0.2;
  g.in(M(0, LY, 0, 0, 3, 2.5), () => {
    rock(g, 1.22, 0.27, 0.5, 12830, rgb(0x6a7078), { nu: 26, top: 0.62, bot: 0.7, snow: 0.5 });
    g.surf(K_PLAIN, 0.6);
    g.in(M(0.05, 0.16, -0.03), () => g.add(new THREE.IcosahedronGeometry(1, 1).scale(0.62, 0.06, 0.22), (x, y, z) => mul([0.88, 0.92, 0.97], 0.9 + 0.12 * noise3(x * 4, y * 4, z * 4))));
    g.surf(K_PLAIN, 0.2, 0, 0.25);
    for (let k = 0; k < 9; k++) { const x = -0.9 + k * 0.225 + 0.05 * hash1(k, 2); g.in(M(x, -0.14, 0.4 - 0.03 * hash1(k, 3), 180, 0, 0), () => g.cyl(0.022, 0, 0.12 + 0.16 * hash1(k, 5), 4, SH.frost, false, false)); }
    // ram skulls lashed along it
    for (const [x, s] of [[-0.62, 0.5], [0, 0.66], [0.62, 0.5]]) g.in(M(x, 0.02, 0.44, -8, 0, 0), () => ramSkull(g, s, x * 9));
    rope(g, [[-1.0, 0.12, 0.42], [-0.62, 0.2, 0.47], [0, 0.26, 0.48], [0.62, 0.2, 0.47], [1.0, 0.12, 0.42]], 0.014, rgb(0x6a5236), 4);
  });
  // knotted hide hung in the gateway's shoulders, and the cairn-mark by one foot
  for (const e of [-1, 1]) g.in(M(e * 0.4, LY - 0.3, 0.3, 0, e * -20, 0), () => rag(g, 0.3, 0.8, e > 0 ? SH.rust : SH.ochre, e + 5, 0.6, e > 0 ? SH.ochre : SH.rust));
  [[0.13, 0.09], [0.1, 0.075], [0.065, 0.055]].reduce((y, [r, hh], k) => { g.in(M(0.86, y + hh, 0.72, 0, k * 60, 0), () => rock(g, r, hh, r * 0.9, 12840 + k, SH_ROCKS[k + 2], { nu: 8, snow: 0.6 })); return y + hh * 1.7; }, 0);
  g.in(M(-0.9, 0, 0.7, 0, 0, 8), () => hornStandard(g, 1.5, 6, SH.red));
}

// =====================================================================================================
// THE SALTMERE LEAGUE OF THE FOUR HOUSES: brick on pale stone, slate and brass, league teal and salt white,
// and every house's colours side by side
// =====================================================================================================
const SM = { brick: rgb(0xa8583a), stone: rgb(0xd8d0bc), stoneDk: rgb(0xb0a890), teal: rgb(0x2a7a8a), white: rgb(0xe8e0c8), steel: rgb(0xa8b0b8), brass: rgb(0xd8b04a), slate: rgb(0x3a4a58), oak: rgb(0x5a4030), copper: rgb(0x4a9a86), glow: [1.0, 0.62, 0.2] };
// the four houses, in the order of the hall's faces (+Z, +X, -Z, -X): cloth, device
const SM_HOUSES = [[rgb(0xe8e0c8), rgb(0x9a4a2a)], [rgb(0x1e4a4a), rgb(0xd8b04a)], [rgb(0xa82a2a), rgb(0xe8e0c8)], [rgb(0x26264a), rgb(0xd8dce8)]];
const brassC = (c = SM.brass) => (x, y, z) => mul(c, 0.72 + 0.5 * noise3(x * 21, y * 21, z * 21));
const paleC = (seed = 0, c = SM.stone) => (x, y, z) => mul(c, 0.86 + 0.2 * fbm3(x * 2.3 + seed, y * 2.3, z * 2.3, 2));
const brickStyle = (seed) => stoneStyle(0xa8583a, { course: 0.16, len: [0.3, 0.46], cell: 2, r: 0.01, b: 0.012, flat: true, var: 0.16, chip: 0, rough: 0.003, seed, mortar: mul(SM.stone, 0.6) });
/** wall: a band of checkers W long on the local XY plane, centred */
function checkers(g, W, h, c1, c2, n = Math.round(W / h)) {
  g.surf(K_PLAIN, 0.8);
  for (let i = 0; i < n; i++) { const x0 = -W / 2 + (i * W) / n, x1 = x0 + W / n; g.poly([[x0, -h / 2, 0], [x1, -h / 2, 0], [x1, 0, 0], [x0, 0, 0]], 0, 0, 1, i % 2 ? c1 : c2); g.poly([[x0, 0, 0], [x1, 0, 0], [x1, h / 2, 0], [x0, h / 2, 0]], 0, 0, 1, i % 2 ? c2 : c1); }
}
/** a sack of salt lying on the local origin */
function saltSack(g, s, seed = 0) { g.surf(K_CLOTH, 0.95); g.in(M(0, 0.1 * s, 0), () => g.add(new THREE.IcosahedronGeometry(0.2 * s, 1).scale(1.25, 0.55, 0.85), (x, y, z) => mul(SM.white, (0.8 + 0.25 * noise3(x * 14 + seed, y * 14, z * 14)) * (Math.abs(x) > 0.2 * s ? 0.7 : 1)))); }
function fourDoorHall(g) {
  g.moss = 0.2;
  pad(g, 5, 4, 0.03, tintN(rgb(0x8a8474), 3, 0.35, 2), 12901, { sq: 7 });
  const HX = 2.02, HZ = 1.52, Y0 = 0.4, Y1 = 2.0;
  const pst = stoneStyle(0xd8d0bc, { course: 0.2, len: [0.4, 0.7], cell: 0.6 / qual(), seed: 12902, var: 0.07 });
  stoneBox(g, HX + 0.05, HZ + 0.05, 0, Y0, pst, 12903);
  stoneBox(g, HX, HZ, Y0, Y1, brickStyle(12904), 12905, { noFoot: true });
  g.surf(K_STONE, 0.85);
  for (let s = 0; s < 4; s++) {
    const W = s % 2 ? HZ : HX, D = s % 2 ? HX : HZ, [cloth, dev] = SM_HOUSES[s];
    g.in(onFace(s, 0, 0, D), () => {
      // string course, cornice and the checker band of the league under it
      g.surf(K_STONE, 0.85);
      g.in(M(0, Y0 + 0.03, 0.03), () => g.cbox(2 * W + 0.12, 0.08, 0.08, 0.015, paleC(s)));
      g.in(M(0, Y1 + 0.07, 0.05), () => g.cbox(2 * W + 0.22, 0.16, 0.16, 0.03, paleC(s + 4)));
      for (const e of [-1, 1]) g.in(M(e * (W - 0.02), (Y0 + Y1) / 2 + 0.03, 0.02), () => g.cbox(0.2, Y1 - Y0 - 0.06, 0.1, 0.015, paleC(s + e)));
      g.in(M(0, Y1 - 0.09, 0.016), () => checkers(g, 2 * W - 0.24, 0.14, SM.teal, SM.white));
      // the grand door of this face: two steps, pilasters, a round arch, leaves of oak banded in brass
      g.surf(K_STONE, 0.85);
      for (let k = 0; k < 2; k++) g.in(M(0, 0.07 + k * 0.13, 0.2 - k * 0.1 + 0.1), () => g.cbox(1.3 - k * 0.2, 0.14, 0.4 - k * 0.2, 0.012, paleC(s * 3 + k, SM.stoneDk)));
      for (const e of [-1, 1]) { g.in(M(e * 0.48, 0.3 + 0.62, 0.05), () => g.cbox(0.14, 1.24, 0.12, 0.015, paleC(s + e + 9))); g.in(M(e * 0.48, 1.56, 0.06), () => g.cbox(0.2, 0.08, 0.16, 0.015, paleC(s + e + 12))); }
      g.in(M(0, 0.33, 0.03), () => {
        archFrame(g, 0.8, 1.42, 'round', paleC(s + 20), { t: 0.055, fill: mul(SM.oak, 0.55), fillRough: 0.8 });
        g.surf(K_PLAIN, 0.4, 0.85);
        g.in(M(0, 0.52, 0.016), () => g.cbox(0.02, 1.04, 0.01, 0.003, mul(SM.brass, 0.7)));
        for (const y of [0.25, 0.8]) g.in(M(0, y, 0.016), () => g.cbox(0.74, 0.04, 0.01, 0.003, brassC()));
        for (const e of [-1, 1]) g.in(M(e * 0.08, 0.55, 0.02), () => g.stud(0.028, SM.brass, 6));
        g.surf(K_CLOTH, 0.9); g.in(M(0, 1.1, 0.014), () => dial(g, 0.24, (r, a) => mul(Math.sin(a * 6) > 0 ? cloth : dev, r > 0.85 ? 0.6 : 1), 2, 12));
      });
      // the house's badge over the door and its colours hung to either side
      g.in(M(0, 1.68, 0.11, 6, 0, 0), () => heater(g, 0.56, cloth, dev, { quarter: true, boss: SM.brass }));
      for (const e of [-1, 1]) g.in(M(e * 0.92, 1.84, 0.02), () => hanging(g, 0.36, 1.18, cloth, dev, { device: dev, point: true, bar: SM.brass }));
      // tall lit windows
      for (const e of [-1, 1]) g.in(M(e * (W - 0.5), 0.72, 0.014), () => { archFrame(g, 0.28, 0.86, 'round', paleC(s + e + 30), { t: 0.03, fill: mul(SM.glow, 0.9), fillGlow: 0.8 }); g.surf(K_PLAIN, 0.5, 0.7); g.in(M(0, 0.4, 0.014), () => { g.cbox(0.012, 0.8, 0.008, 0.002, IRON); g.cbox(0.26, 0.012, 0.008, 0.002, IRON); }); });
      if (s % 2 === 0) for (const e of [-1, 1]) g.in(M(e * 1.42, 0.5, 0.03), () => bracketLamp(g, 0.8, SM.glow, { frame: SM.brass }));
    });
  }
  // one roof over all four houses, and on it the lantern-cupola flying the quartered banner
  hipRoof(g, HX + 0.2, HZ + 0.2, Y1 + 0.15, Y1 + 1.0, HX - HZ, [SM.slate, mul(SM.slate, 0.82), mul(SM.slate, 1.2), mix(SM.slate, SM.teal, 0.3)], 12910, { tw: 0.3, th: 0.25, ridgeCol: mul(SM.steel, 0.8) });
  const CY = Y1 + 0.92;
  g.surf(K_STONE, 0.85);
  g.in(M(0, CY, 0, 0, 22.5, 0), () => g.lathe([[0.5, 0], [0.5, 0.2], [0.44, 0.22], [0.44, 0.3], [0, 0.3]], 8, paleC(40)));
  for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; g.in(M(Math.cos(a) * 0.36, CY + 0.3, Math.sin(a) * 0.36), () => g.cyl(0.04, 0.035, 0.5, 5, paleC(k + 41), false, false)); }
  g.surf(K_PLAIN, 0.4, 0, 1.2); orb(g, 0, CY + 0.56, 0, 0.17, SM.glow, 1.2, 1);
  g.surf(K_STONE, 0.85); g.in(M(0, CY + 0.8, 0, 0, 22.5, 0), () => g.lathe([[0.46, 0], [0.5, 0.03], [0.5, 0.09], [0.44, 0.1]], 8, paleC(50)));
  g.surf(K_ROOF, 0.5, 0.5);
  g.in(M(0, CY + 0.9, 0, 0, 22.5, 0), () => g.lathe([[0.5, 0], [0.42, 0.14], [0.2, 0.3], [0.1, 0.52], [0.05, 0.66], [0, 0.7]], 8, (x, y, z) => mul(SM.copper, 0.75 + 0.4 * noise3(x * 9, y * 9, z * 9))));
  g.surf(K_PLAIN, 0.35, 0.9); orb(g, 0, CY + 1.62, 0, 0.06, SM.brass, 1, 0);
  g.in(M(0, CY + 1.6, 0), () => g.cyl(0.018, 0.012, 1.25, 5, brassC(), false, true));
  g.in(M(0.01, CY + 2.82, 0, 0, -18, 0), () => flagOf(g, 0.95, 0.62, (u, v) => ((u < 0.5) === (v < 0.5) ? SM.teal : SM.white), 2, 10));
  // by the front door: tally-tables with their ledgers and scales, and salt in sacks
  g.in(M(1.2, 0, HZ + 0.34), () => {
    g.surf(K_WOOD, 0.85); g.in(M(0, 0.36, 0), () => g.cbox(0.7, 0.045, 0.36, 0.008, woodTint(SM.oak, 3)));
    for (const [x, z] of [[-0.3, -0.13], [0.3, -0.13], [-0.3, 0.13], [0.3, 0.13]]) g.in(M(x, 0.17, z), () => g.cbox(0.045, 0.34, 0.045, 0.006, woodTint(SM.oak, x * 7)));
    g.surf(K_CLOTH, 0.9); g.in(M(-0.14, 0.4, 0, 0, 12, 0), () => g.cbox(0.22, 0.03, 0.16, 0.005, (x, y, z) => (Math.abs(x) < 0.008 ? mul(SM.oak, 0.6) : SM.white)));
    g.surf(K_PLAIN, 0.35, 0.9);
    g.in(M(0.18, 0.385, 0), () => { g.cyl(0.03, 0.012, 0.2, 5, brassC(), false, true); g.in(M(0, 0.2, 0), () => g.cbox(0.26, 0.012, 0.012, 0.002, SM.brass)); for (const e of [-1, 1]) g.in(M(e * 0.12, 0.1, 0), () => g.lathe([[0, 0], [0.05, 0.01], [0.055, 0.03]], 6, brassC())); });
  });
  [[-1.5, 0, 0], [-1.16, 0, 20], [-1.34, 0.16, 80], [-0.92, 0, -30], [-1.1, 0.16, 10], [-1.2, 0.32, 60]].forEach(([x, y, ry], k) => g.in(M(x, y + 0.02, HZ + 0.36 + (k % 2) * 0.06, 0, ry, 0), () => saltSack(g, 0.85, k)));
  g.in(M(-0.72, 0.02, HZ + 0.5), () => barrel(g, 0.12, 0.3, rgb(0x6a5236), 4));
}
function tideClock(g) {
  g.moss = 0.3;
  pad(g, 2, 2, 0.03, tintN(rgb(0x8a8474), 3, 0.35, 5), 13001, { sq: 4 });
  // the quay-foot: dressed stone, mooring posts, an iron ring, weed at the waterline
  const QH = 0.5, pst = stoneStyle(0xd8d0bc, { course: 0.25, len: [0.4, 0.7], cell: 0.6 / qual(), seed: 13002, var: 0.08 });
  stoneBox(g, 0.86, 0.86, 0, QH, pst, 13003);
  g.surf(K_STONE, 0.85); floorAt(g, -0.86, -0.86, 0.86, 0.86, QH, paleC(3, SM.stoneDk), 3, 3);
  for (let s = 0; s < 4; s++) g.in(onFace(s, 0, QH - 0.03, 0.86), () => g.cbox(1.8, 0.08, 0.08, 0.015, paleC(s)));
  for (const [x, z] of [[-0.68, 0.68], [0.68, 0.68]]) g.in(M(x, QH, z), () => { g.surf(K_PLAIN, 0.6, 0.6); g.lathe([[0.07, 0], [0.055, 0.04], [0.05, 0.2], [0.08, 0.24], [0.08, 0.3], [0, 0.32]], nq(8), [0.1, 0.1, 0.11]); });
  rope(g, [[-0.68, QH + 0.16, 0.73], [-0.3, QH + 0.03, 0.8], [0.2, QH + 0.03, 0.78], [0.68, QH + 0.16, 0.73]], 0.014);
  g.in(M(0.3, 0.2, 0.875), () => seaCrust(g, 0.7, 3));
  g.in(onFace(1, -0.2, 0.2, 0.875), () => seaCrust(g, 0.7, 5));
  // the tower: slim, brick, banded in stone and league checkers
  const TW = 0.42, TH = 3.6;
  stoneBox(g, TW, TW, QH, TH, brickStyle(13004), 13005, { noFoot: true });
  for (let s = 0; s < 4; s++) g.in(onFace(s, 0, 0, TW), () => {
    g.surf(K_STONE, 0.85);
    for (const y of [QH + 0.06, 1.62, TH - 0.04]) g.in(M(0, y, 0.03), () => g.cbox(2 * TW + 0.12, 0.1, 0.08, 0.015, paleC(s + y)));
    for (const e of [-1, 1]) g.in(M(e * (TW - 0.02), (QH + TH) / 2, 0.015), () => g.cbox(0.1, TH - QH - 0.1, 0.06, 0.012, paleC(s + e + 5)));
    g.in(M(0, 1.5, 0.014), () => checkers(g, 2 * TW - 0.12, 0.12, SM.teal, SM.white, 6));
    if (s === 0) g.in(M(0, QH, 0.02), () => { archFrame(g, 0.34, 0.72, 'round', paleC(9), { t: 0.035, fill: mul(SM.oak, 0.6), fillRough: 0.8 }); g.in(M(0.24, 0.62, 0.02), () => bracketLamp(g, 0.6, SM.glow, { frame: SM.brass })); });
    else g.in(M(0, 0.95, 0.012), () => archFrame(g, 0.14, 0.4, 'round', paleC(s + 11), { t: 0.02, fill: mul(SM.glow, 0.9), fillGlow: 0.8 }));
    // the tide-dial on the two faces the harbour sees: the ring shows the state of the tide, the heart the age of the moon
    if (s < 2) g.in(M(0, 2.72, 0.03), () => {
      g.surf(K_STONE, 0.85); g.in(M(0, 0, 0, 90, 0, 0), () => g.cyl(0.44, 0.44, 0.03, nq(20), paleC(s + 15), false, false));
      g.surf(K_PLAIN, 0.6);
      g.in(M(0, 0, 0.032), () => dial(g, 0.4, (r, a) => {
        if (r < 0.34) return Math.cos(a) * (0.45 + s * 0.2) + r * 0.6 * Math.cos(a) > 0.02 + 0.1 * s ? [0.86, 0.87, 0.9] : [0.04, 0.05, 0.12];
        if (r < 0.42) return SM.brass;
        if (r > 0.92) return mul(SM.brass, 0.8);
        return a < 0 ? mul(SM.teal, 0.7 + 0.5 * tri1(a * 3.2 + r * 3)) : SM.white;
      }, 6, 32));
      g.surf(K_PLAIN, 0.35, 0.9);
      g.in(M(0, 0, 0.03), () => g.add(new THREE.TorusGeometry(0.42, 0.026, 5, nq(24)), brassC()));
      for (let k = 0; k < 12; k++) g.in(M(Math.cos(k * TAU / 12) * 0.335, Math.sin(k * TAU / 12) * 0.335, 0.036), () => g.stud(k % 3 ? 0.012 : 0.02, SM.brass, 5));
      g.in(M(0, 0, 0.05, 0, 0, s ? 200 : -38), () => { g.in(M(0.12, 0, 0), () => g.cbox(0.44, 0.03, 0.012, 0.004, [0.05, 0.05, 0.06])); g.in(M(0.34, 0, 0), () => prism(g, [[0, -0.045], [0.08, 0], [0, 0.045]], 0.012, [0.05, 0.05, 0.06])); });
      g.in(M(0, 0, 0.05), () => g.stud(0.04, SM.brass, 6));
    });
  });
  // the belfry, a copper cap and the brass armillary on its point
  const BY = TH + 0.02, BH = 0.72;
  g.surf(K_STONE, 0.85);
  for (const ex of [-1, 1]) for (const ez of [-1, 1]) g.in(M(ex * (TW - 0.05), BY + BH / 2, ez * (TW - 0.05)), () => g.cbox(0.16, BH, 0.16, 0.015, paleC(ex + ez * 2 + 20)));
  for (let s = 0; s < 4; s++) g.in(onFace(s, 0, BY, TW + 0.004), () => archFrame(g, 0.52, BH - 0.02, 'round', paleC(s + 30), { t: 0.03 }));
  box(g, 0, BY + BH + 0.06, 0, 2 * TW + 0.18, 0.12, 2 * TW + 0.18, paleC(35), 0.025);
  g.surf(K_PLAIN, 0.4, 0.85);
  g.in(M(0, BY + 0.1, 0), () => g.lathe([[0.26, 0], [0.24, 0.03], [0.17, 0.2], [0.13, 0.36], [0.07, 0.44], [0, 0.46]], nq(10), brassC(mul(SM.brass, 0.8))));
  g.in(M(0, BY + 0.5, 0), () => g.cyl(0.02, 0.02, 0.2, 4, IRON, false, false));
  const RY = BY + BH + 0.12;
  g.surf(K_ROOF, 0.5, 0.5);
  g.in(M(0, RY, 0, 0, 45, 0), () => g.lathe([[0.7, 0], [0.62, 0.1], [0.3, 0.42], [0.12, 0.8], [0.05, 0.98], [0, 1.0]], 4, (x, y, z) => mul(SM.copper, 0.72 + 0.45 * noise3(x * 9, y * 9, z * 9))));
  const AY = RY + 1.32;
  g.surf(K_PLAIN, 0.35, 0.9);
  g.in(M(0, RY + 0.95, 0), () => g.cyl(0.02, 0.014, 0.7, 5, brassC(), false, true));
  for (const [rx, rz] of [[90, 0], [0, 0], [66, 24], [20, -30]]) g.in(M(0, AY, 0, rx, 0, rz), () => g.add(new THREE.TorusGeometry(0.2, 0.014, 4, nq(18)), brassC()));
  orb(g, 0, AY, 0, 0.06, SM.brass, 1, 0);
  // the signal-arm for the fleet: a yard on the seaward face hung with a ball, a cone and the league's pennant
  g.in(M(TW, 3.25, -0.1), () => {
    g.surf(K_WOOD, 0.85); g.in(M(0.42, 0.06, 0, 0, 0, 8), () => g.beam(0.95, 0.045, 0.045, 0.008, woodTint(SM.oak, 5), 1));
    rope(g, [[0.86, 0.14, 0], [0, 0.72, 0]], 0.008, rgb(0xb89c68), 3);
    g.surf(K_PLAIN, 0.8);
    rope(g, [[0.42, 0.06, 0], [0.42, -0.2, 0]], 0.006, rgb(0xb89c68), 3); orb(g, 0.42, -0.28, 0, 0.09, [0.06, 0.06, 0.07], 1, 1);
    rope(g, [[0.74, 0.1, 0], [0.74, -0.14, 0]], 0.006, rgb(0xb89c68), 3); g.surf(K_PLAIN, 0.8); g.in(M(0.74, -0.34, 0), () => g.cyl(0.1, 0, 0.2, 6, rgb(0xa82a2a), true, false));
    g.in(M(0.9, 0.15, 0, 0, 0, 0), () => ribbon(g, 0.42, 0.14, SM.teal, 3, 0.25, SM.white));
  });
  // the float in its well at the foot, and the rod that carries its news up to the dial
  g.in(M(-0.6, QH, 0.52), () => {
    g.surf(K_STONE, 0.85); g.lathe([[0.2, 0], [0.2, 0.14], [0.14, 0.14], [0.14, 0.02]], nq(10), paleC(60));
    g.surf(K_PLAIN, 0.08, 0.2); g.in(M(0, 0.06, 0), () => g.cyl(0.14, 0.14, 0.001, nq(10), [0.04, 0.12, 0.15], false, true));
    g.surf(K_PLAIN, 0.3, 0.9); orb(g, 0, 0.1, 0, 0.075, SM.brass, 0.8, 1);
    g.tube([[0, 0.14, 0], [0, 0.7, 0], [0.17, 0.9, -0.1], [0.2, 2.2, -0.1]], 0.012, 4, brassC(), false);
    for (const y of [1.2, 1.9]) g.in(M(0.2, y, -0.1), () => g.cbox(0.05, 0.04, 0.05, 0.006, IRON));
  });
}

// =====================================================================================================
// THE UMBRAL REMNANT OF VHAL-ORRUN: black stone and verdigris bronze, faded wine cloth, and round every dark
// shape a thin bright rim
// =====================================================================================================
const UM = { stone: rgb(0x2c2834), stoneLt: rgb(0x443e50), black: rgb(0x0c0a10), wine: rgb(0x6a2a4a), bronze: rgb(0x4a6a62), verd: rgb(0x4a8a78), gold: rgb(0xe8c86a), glow: [1.0, 0.7, 0.3], hot: [1.0, 0.86, 0.6] };
const umC = (seed = 0, c = UM.stone) => (x, y, z) => mul(c, 0.78 + 0.4 * fbm3(x * 2.6 + seed, y * 2.6, z * 2.6, 2));
const verdC = (seed = 0) => (x, y, z) => mix(mul(UM.bronze, 0.7 + 0.5 * noise3(x * 18 + seed, y * 18, z * 18)), UM.verd, 0.6 * smooth(0.4, 0.75, noise3(x * 5 + seed, y * 5, z * 5)));
const umStyle = (seed, o = {}) => stoneStyle(0x2c2834, { course: 0.25, len: [0.4, 0.72], cell: 0.6 / qual(), seed, var: 0.2, mortar: [0.012, 0.01, 0.016], pal: [UM.stone, mul(UM.stone, 0.75), mul(UM.stone, 1.3), mix(UM.stone, UM.wine, 0.25), UM.stoneLt], ...o });
/** a thin bright line of gilt from a to b */
function rim(g, a, b, t = 0.014, glow = 0.35) { g.surf(K_PLAIN, 0.3, 0.9, glow); g.beamTo(a, b, t, t, 0.003, UM.gold, 1); }
/** a column of the old empire standing on the local origin: whole (with its capital) when broken = 0, else snapped off ragged at h */
function umColumn(g, h, r, seed = 0, broken = 0) {
  g.surf(K_STONE, 0.85);
  g.lathe([[r * 1.5, -0.02], [r * 1.5, 0.07], [r * 1.12, 0.1]], nq(10), umC(seed, UM.stoneLt));
  const top = (a) => (broken ? h + broken * (noise3(Math.cos(a) * 1.7 + seed, 3, Math.sin(a) * 1.7) - 0.5) * 2 : h - r * 1.5);
  rev(g, nq(12), Math.max(2, Math.round(h / 0.4)), (a, t) => [r * (1 - 0.1 * t) * (0.95 + 0.07 * Math.cos(a * 12)), 0.1 + t * (top(a) - 0.1)], (x, y, z) => mul(UM.stone, (0.72 + 0.4 * tri1(Math.atan2(z, x) / TAU * 12)) * (0.85 + 0.3 * noise3(x * 6 + seed, y * 2, z * 6))));
  if (broken) { g.surf(K_PLAIN, 1); g.in(M(0, h - broken * 0.7, 0), () => g.cyl(r * 0.9, r * 0.9, 0.001, nq(8), mul(UM.stone, 0.5), false, true)); return; }
  g.lathe([[r * 0.9, h - r * 1.5], [r * 1.02, h - r * 1.2], [r * 1.5, h - r * 0.4], [r * 1.62, h - r * 0.1], [r * 1.62, h], [0, h]], nq(10), umC(seed + 3, UM.stoneLt));
  g.surf(K_PLAIN, 0.3, 0.9, 0.3); g.lathe([[r * 1.0, h - r * 1.3], [r * 1.08, h - r * 1.22], [r * 1.0, h - r * 1.14]], nq(10), UM.gold);
}
/** wall: a mask of the old empire, s high: a long blank face with slit eyes */
function umMask(g, s, col, glow = 0) {
  g.surf(K_PLAIN, 0.45, 0.6);
  g.in(M(0, 0, 0.02 * s), () => g.add(new THREE.IcosahedronGeometry(0.5 * s, 1).scale(0.62, 1, 0.3), typeof col === 'function' ? col : (x, y, z) => mul(col, 0.75 + 0.4 * noise3(x * 14, y * 14, z * 14))));
  g.in(M(0, 0.05 * s, 0.13 * s), () => g.cbox(0.07 * s, 0.4 * s, 0.1 * s, 0.02 * s, typeof col === 'function' ? col : mul(col, 1.05)));
  g.in(M(0, 0.2 * s, 0.13 * s), () => g.cbox(0.5 * s, 0.07 * s, 0.1 * s, 0.02 * s, typeof col === 'function' ? col : mul(col, 0.95)));
  g.surf(K_PLAIN, 1, 0, glow);
  for (const e of [-1, 1]) g.in(M(e * 0.14 * s, 0.1 * s, 0.168 * s), () => g.poly([[-0.085 * s, -0.018 * s, 0], [0.085 * s, -0.018 * s, 0], [0.085 * s, 0.018 * s, 0], [-0.085 * s, 0.018 * s, 0]], 0, 0, 1, glow ? UM.hot : [0.01, 0.01, 0.012]));
  g.surf(K_PLAIN, 1); g.in(M(0, -0.24 * s, 0.14 * s), () => g.poly([[-0.07 * s, -0.012 * s, 0], [0.07 * s, -0.012 * s, 0], [0.07 * s, 0.012 * s, 0], [-0.07 * s, 0.012 * s, 0]], 0, 0, 1, [0.01, 0.01, 0.012]));
}
/** wall: the eclipse: a black disc in a ring of gilt with a thin corona of rays, R across the disc */
function eclipseDevice(g, R, glow = 0.5) {
  g.surf(K_PLAIN, 0.1, 0.5); g.in(M(0, 0, 0.012), () => dial(g, R, () => UM.black, 1, 16));
  g.surf(K_PLAIN, 0.3, 0.9, glow); g.in(M(0, 0, 0.012), () => g.add(new THREE.TorusGeometry(R * 1.04, R * 0.07, 4, nq(18)), UM.gold));
  for (let k = 0; k < 12; k++) g.in(M(0, 0, 0.012, 0, 0, k * 30), () => g.in(M(0, R * 1.14, 0), () => g.poly([[-0.05 * R, 0, 0], [0.05 * R, 0, 0], [0, (k % 2 ? 0.22 : 0.4) * R, 0]], 0, 0, 1, UM.gold)));
}
/** a legion standard with nothing on its head: pole, crossbar, a faded hanging, the empty socket */
function emptyStandard(g, h, seed = 0) {
  g.surf(K_WOOD, 0.85); g.cyl(0.022, 0.018, h, 5, woodTint(rgb(0x2a2228), seed), false, true);
  g.surf(K_PLAIN, 0.4, 0.8);
  g.in(M(0, h - 0.2, 0.02), () => g.cbox(0.34, 0.026, 0.026, 0.005, verdC(seed)));
  g.in(M(0, h + 0.03, 0, 90, 0, 0), () => g.add(new THREE.TorusGeometry(0.05, 0.012, 4, 8), verdC(seed + 1)));
  for (const y of [0.42, 0.56]) g.in(M(0, h - y, 0, 90, 0, 0), () => g.add(new THREE.TorusGeometry(0.07, 0.014, 4, 8, Math.PI * 1.5), UM.gold));
  g.in(M(0, h - 0.21, 0.03), () => rag(g, 0.28, 0.5, UM.wine, seed, 0.6, seed % 2 ? UM.gold : null));
}
function emptyThrone(g, f) {
  g.moss = 0.2;
  pad(g, 3, 4, 0.03, tintN(rgb(0x4a464a), 3, 0.35, 2), 13101, { sq: 6 });
  // the floor: cracked flags, sunk in places, sea-water standing in the low ones
  const FX = 1.36, FZ = 1.88, FY = 0.14;
  const low = (x, z) => smooth(0.56, 0.74, noise3(x * 1.5 + 3.3, 4.1, z * 1.5 + 1.7)) * smooth(-1.0, -0.5, z) * (Math.abs(x) < FX - 0.1 && z < FZ - 0.1 ? 1 : 0);
  g.surf(K_STONE, 0.9);
  for (let s = 0; s < 4; s++) { const W = s % 2 ? FZ : FX, D = s % 2 ? FX : FZ; g.in(onFace(s, 0, FY / 2 - 0.03, D), () => g.cbox(2 * W, FY + 0.06, 0.02, 0.008, umC(s, UM.stoneLt))); }
  floorAt(g, -FX, -FZ, FX, FZ, FY, (x, y, z) => { const fx = (x + 4) / 0.46, fz = (z + 4) / 0.46, e = Math.min(Math.abs(fx - Math.round(fx)), Math.abs(fz - Math.round(fz))); return mul(mix(UM.stone, UM.stoneLt, hash1(Math.round(fx), Math.round(fz))), (e < 0.06 ? 0.45 : 1) * (1 - 0.5 * low(x, z)) * (0.85 + 0.3 * noise3(x * 5, 1, z * 5))); }, nq(18), nq(24), (x, z) => -0.07 * low(x, z));
  g.surf(K_PLAIN, 0.04, 0.3); g.in(M(0, FY - 0.03, 0), () => g.poly([[-FX + 0.02, 0, -FZ + 0.02], [-FX + 0.02, 0, FZ - 0.02], [FX - 0.02, 0, FZ - 0.02], [FX - 0.02, 0, -FZ + 0.02]], 0, 1, 0, [0.03, 0.09, 0.11]));
  // two rows of columns, most of them broken; one length of architrave still up
  const CX = 0.9, cols = [[-1, -0.82, 2.3, 0], [1, -0.82, 2.3, 0], [-1, -0.2, 2.3, 0], [1, -0.2, 1.55, 0.14], [-1, 0.42, 0.5, 0.1], [1, 0.42, 2.3, 0], [-1, 1.04, 1.85, 0.16], [1, 1.04, 0.75, 0.12], [-1, 1.62, 1.15, 0.14], [1, 1.62, 1.4, 0.16]];
  cols.forEach(([e, z, h, br], k) => g.in(M(e * CX, FY, z), () => umColumn(g, h, 0.125, 13110 + k, br)));
  g.surf(K_STONE, 0.85);
  box(g, -CX, FY + 2.3 + 0.11, -0.51, 0.34, 0.22, 0.98, umC(7, UM.stoneLt), 0.02);
  rim(g, [-CX + 0.175, FY + 2.52, -1.0], [-CX + 0.175, FY + 2.52, -0.02]);
  g.surf(K_STONE, 0.85);
  box(g, CX, FY + 2.3 + 0.09, 0.42, 0.36, 0.18, 0.36, umC(8, UM.stoneLt), 0.02);
  g.in(M(0.34, FY + 0.12, 0.82, 90, 0, 62), () => g.in(M(0, -0.3, 0), () => rev(g, nq(10), 2, (a, t) => [0.12 * (0.95 + 0.07 * Math.cos(a * 12)), t * 0.62], umC(21))));
  g.in(M(-0.36, FY + 0.1, 1.3, 0, 30, 4), () => g.cbox(0.34, 0.2, 0.3, 0.03, umC(22, UM.stoneLt)));
  // the far wall, roofless, with the niche the throne stands before
  const st = umStyle(13120), WZ = -1.72;
  g.in(M(0, 0, WZ), () => stoneBox(g, 0.62, 0.15, FY, 3.14, st, 13121, { noFoot: true }));
  for (const e of [-1, 1]) { g.in(M(e * 0.98, 0, WZ), () => stoneBox(g, 0.38, 0.15, FY, e > 0 ? 2.14 : 2.64, st, 13122 + e, { noFoot: true })); g.in(M(e * 1.22, 0, WZ + 0.52), () => stoneBox(g, 0.14, 0.4, FY, e > 0 ? 1.39 : 0.89, st, 13125 + e, { noFoot: true })); }
  g.surf(K_STONE, 0.9);
  [[-0.3, 3.2, 0.3, 0.16, 12], [0.36, 3.19, 0.24, 0.1, -8], [1.0, 2.2, 0.26, 0.12, 20], [-1.1, 2.7, 0.2, 0.12, 5], [1.22, 1.44, 0.2, 0.1, 30]].forEach(([x, y, w, hh, ry], k) => box(g, x, y, WZ + (Math.abs(x) > 1.15 ? 0.5 : 0), w, hh, 0.26, umC(k + 30, k % 2 ? UM.stoneLt : UM.stone), 0.02, ry));
  g.in(M(0, FY + 0.5, WZ + 0.165), () => { archFrame(g, 0.84, 2.1, 'round', umC(40, UM.stoneLt), { t: 0.05, fill: [0.012, 0.01, 0.016], fillRough: 1 }); g.in(M(0, 1.62, 0.012), () => eclipseDevice(g, 0.2, 0.7)); });
  // the dais: three steps, the bronze canopy on four posts, and under it the throne with the mask laid on its seat
  const DZ = -1.2, DY = FY + 0.36;
  g.surf(K_STONE, 0.85);
  for (let k = 0; k < 3; k++) { g.surf(K_STONE, 0.85); box(g, 0, FY + 0.06 + k * 0.12, DZ - 0.02 - k * 0.07, 1.62 - k * 0.2, 0.12, 0.92 - k * 0.14, umC(50 + k, k % 2 ? UM.stone : UM.stoneLt), 0.012); rim(g, [-0.81 + k * 0.1, FY + 0.122 + k * 0.12, DZ + 0.44 - k * 0.14], [0.81 - k * 0.1, FY + 0.122 + k * 0.12, DZ + 0.44 - k * 0.14], 0.012, 0.3); }
  g.in(M(0, DY, DZ - 0.14), () => {
    g.surf(K_PLAIN, 0.45, 0.8);
    for (const ex of [-1, 1]) for (const ez of [-1, 1]) { g.in(M(ex * 0.46, 0, ez * 0.24), () => { g.cyl(0.03, 0.024, 1.5, 6, verdC(ex + ez * 2), false, false); g.lathe([[0.05, 0], [0.035, 0.05], [0.03, 0.1]], 6, verdC(5)); g.lathe([[0.026, 1.42], [0.05, 1.5]], 6, verdC(6)); }); }
    g.in(M(0, 1.5, 0), () => { g.cbox(1.06, 0.06, 0.62, 0.012, verdC(9)); g.in(M(0, 0.03, 0, 0, 45, 0), () => g.in(M(0, 0, 0, 0, 0, 0), () => g.lathe([[0.72, 0], [0.5, 0.12], [0.16, 0.4], [0.05, 0.62], [0, 0.82]].map(([r, y]) => [r, y]), 4, verdC(11)))); });
    for (const ez of [-1, 1]) rim(g, [-0.53, 1.5, ez * 0.31], [0.53, 1.5, ez * 0.31], 0.014, 0.4);
    for (const ex of [-1, 1]) rim(g, [ex * 0.53, 1.5, -0.31], [ex * 0.53, 1.5, 0.31], 0.014, 0.4);
    // the throne
    g.surf(K_STONE, 0.6, 0.2);
    g.in(M(0, 0.2, 0), () => g.cbox(0.5, 0.4, 0.44, 0.02, umC(60, UM.black)));
    g.in(M(0, 0.4, -0.19), () => prism(g, [[-0.25, 0], [0.25, 0], [0.25, 0.86], [0.12, 1.0], [0, 1.2], [-0.12, 1.0], [-0.25, 0.86]], 0.08, umC(61, UM.black), [0, 0.4]));
    for (const e of [-1, 1]) g.in(M(e * 0.27, 0.34, 0.02), () => g.cbox(0.08, 0.68, 0.42, 0.015, umC(62 + e, UM.black)));
    for (const e of [-1, 1]) { rim(g, [e * 0.25, 0.4, -0.148], [e * 0.25, 1.26, -0.148], 0.012, 0.5); rim(g, [e * 0.25, 1.26, -0.148], [e * 0.12, 1.4, -0.148], 0.012, 0.5); rim(g, [e * 0.12, 1.4, -0.148], [0, 1.6, -0.148], 0.012, 0.5); rim(g, [e * 0.27, 0.685, -0.19], [e * 0.27, 0.685, 0.23], 0.012, 0.5); }
    g.surf(K_CLOTH, 0.9); g.in(M(0, 0.41, 0.03), () => g.cbox(0.44, 0.03, 0.36, 0.01, mul(UM.wine, 0.8)));
    g.in(M(0, 0.47, 0.06, -62, 0, 0), () => umMask(g, 0.34, mul(UM.gold, 0.95)));
  });
  // the lamp kept burning before it
  g.in(M(0, FY + 0.12, DZ + 0.56), () => {
    g.surf(K_PLAIN, 0.45, 0.8); g.lathe([[0.1, 0], [0.03, 0.04], [0.025, 0.3], [0.09, 0.36], [0.11, 0.42], [0.08, 0.42], [0, 0.39]], nq(8), verdC(13));
    g.in(M(0, 0.4, 0), () => fire(g, 0.34, [[1.0, 0.7, 0.3], [1.0, 0.5, 0.12], [1.0, 0.32, 0.05]], 3, 1.2));
    f.surf(K_PLAIN, 1, 0, 0.8); orb(f, 0, 0.54, 0, 0.2, [1.0, 0.5, 0.1], 1, 1);
  });
  // standards with no eagles, leant against the dais
  [[-0.92, DZ + 0.1, 16, -9, 1], [-0.72, DZ + 0.42, 10, -22, 2], [0.9, DZ + 0.14, 14, 11, 3], [0.74, DZ + 0.46, 8, 24, 4]].forEach(([x, z, rx, rz, sd]) => g.in(M(x, FY, z, -rx, 0, rz), () => emptyStandard(g, 1.75 - 0.12 * (sd % 2), sd)));
}
function eclipseGate(g, f) {
  g.moss = 0.1;
  pad(g, 3, 3, 0.03, tintN(rgb(0x4a464a), 3, 0.35, 4), 13201, { sq: 5 });
  // two piers of black stone on stepped plinths, engaged columns before and behind
  const PX = 0.9, PW = 0.44, PD = 0.52, PH = 2.25, OW = PX - PW, SP = 1.5, st = umStyle(13202);
  g.surf(K_STONE, 0.85);
  for (const [w, d, y] of [[2.92, 1.5, 0.05], [2.8, 1.32, 0.15]]) box(g, 0, y, 0, w, 0.1, d, umC(y * 9, UM.stoneLt), 0.012);
  for (const e of [-1, 1]) {
    g.in(M(e * PX, 0, 0), () => stoneBox(g, PW, PD, 0.2, PH, st, 13203 + e, { noFoot: true }));
    g.surf(K_STONE, 0.85);
    box(g, e * PX, 0.32, 0, 2 * PW + 0.12, 0.24, 2 * PD + 0.2, umC(e + 3, UM.stoneLt), 0.02);
    for (const ez of [-1, 1]) {
      for (const dx of [-0.27, 0.27]) g.in(M(e * PX + dx, 0.44, ez * (PD + 0.06)), () => umColumn(g, PH - 0.46, 0.065, 13210 + e + ez * 2 + dx * 9));
      g.in(M(e * PX, 1.36, ez * (PD + 0.012), 0, ez > 0 ? 0 : 180, 0), () => umMask(g, 0.42, verdC(e + ez), ez > 0 ? 0.9 : 0));
    }
    g.in(M(e * (PX + PW + 0.012), 2.02, 0, 0, e * 90, 0), () => hanging(g, 0.5, 1.5, UM.wine, UM.gold, { device: UM.black, point: true, bar: UM.gold }));
  }
  // the arch between them: nothing can be seen through it but dark
  const arc = Array.from({ length: 7 }, (_, k) => { const a = Math.PI - (k / 12) * Math.PI; return [Math.cos(a) * OW, SP + Math.sin(a) * OW]; });
  g.surf(K_STONE, 0.85);
  for (const e of [-1, 1]) g.in(M(0, 0, 0, 0, e > 0 ? 180 : 0, 0), () => prism(g, [[-OW - 0.02, PH], [-OW - 0.02, SP], ...arc, [0, PH]], 2 * PD - 0.04, umC(e + 20), [-OW * 0.55, PH - 0.06]));
  for (const ez of [-1, 1]) g.in(M(0, 0.2, ez * (PD - 0.012), 0, ez > 0 ? 0 : 180, 0), () => { archFrame(g, 2 * OW + 0.1, SP + OW - 0.14, 'round', umC(25, UM.stoneLt), { t: 0.05 }); g.surf(K_PLAIN, 0.3, 0.9, 0.5); g.tube(Array.from({ length: 13 }, (_, k) => { const a = Math.PI - (k / 12) * Math.PI; return [Math.cos(a) * (OW - 0.03), SP - 0.2 + Math.sin(a) * (OW - 0.03), 0.03]; }), 0.012, 4, UM.gold, false); });
  g.surf(K_PLAIN, 1);
  for (const ez of [-1, 1]) g.poly([[-OW, 0.2, ez * (PD - 0.07)], [OW, 0.2, ez * (PD - 0.07)], ...Array.from({ length: 13 }, (_, k) => [Math.cos((k / 12) * Math.PI) * OW, SP + Math.sin((k / 12) * Math.PI) * OW, ez * (PD - 0.07)])], 0, 0, ez, [0.004, 0.004, 0.006]);
  // entablature and attic, graven with script; thin gilt on every edge
  const EY = PH;
  g.surf(K_STONE, 0.85);
  box(g, 0, EY + 0.07, 0, 2 * (PX + PW) + 0.24, 0.14, 2 * PD + 0.3, umC(30, UM.stoneLt), 0.025);
  box(g, 0, EY + 0.42, 0, 2 * (PX + PW) + 0.04, 0.56, 2 * PD + 0.04, umC(31), 0.015);
  box(g, 0, EY + 0.76, 0, 2 * (PX + PW) + 0.26, 0.12, 2 * PD + 0.32, umC(32, UM.stoneLt), 0.025);
  const HW = PX + PW + 0.13, HD = PD + 0.16;
  for (const y of [EY + 0.145, EY + 0.825]) { for (const ez of [-1, 1]) rim(g, [-HW, y, ez * HD], [HW, y, ez * HD]); for (const ex of [-1, 1]) rim(g, [ex * HW, y, -HD], [ex * HW, y, HD]); }
  for (const ez of [-1, 1]) for (let k = 0; k < 7; k++) g.in(M((k - 3) * 0.36 * ez, EY + 0.3, ez * (PD + 0.03), 0, ez > 0 ? 0 : 180, 0), () => sigil(g, 13220 + k, 0.24, UM.gold, 0.8, 0.014));
  // the eclipse: a disc of black glass upright in a gilded ring graven with the names of the provinces
  const DR = 0.98, DY = EY + 0.82 + DR + 0.16;
  g.surf(K_PLAIN, 0.4, 0.8);
  for (const e of [-1, 1]) g.in(M(e * 0.36, EY + 0.82, 0), () => g.in(M(0, 0, 0, 0, 0, e * -20), () => g.in(M(0, 0.12, 0), () => g.cbox(0.2, 0.3, 0.34, 0.03, verdC(e + 40)))));
  box(g, 0, EY + 0.86, 0, 0.9, 0.1, 0.4, verdC(42), 0.02);
  g.in(M(0, DY, 0), () => {
    g.surf(K_PLAIN, 0.05, 0.55);
    g.add(new THREE.SphereGeometry(DR, nq(30), nq(12)).rotateX(Math.PI / 2).scale(1, 1, 0.06), (x, y, z) => mix(UM.black, [0.07, 0.04, 0.12], 0.6 * tri1(Math.hypot(x, y) * 2.2 + 0.2 * Math.atan2(y, x))));
    g.surf(K_PLAIN, 0.3, 0.9, 0.12);
    g.add(new THREE.TorusGeometry(DR + 0.06, 0.085, 6, nq(40)), (x, y, z) => mul(UM.gold, 0.75 + 0.4 * noise3(x * 12, y * 12, z * 12)));
    g.surf(K_PLAIN, 0.8);
    for (const ez of [-1, 1]) for (let k = 0; k < 40; k++) { if (k % 5 === 4) continue; const a = (k / 40) * TAU; g.in(M(Math.cos(a) * (DR + 0.06), Math.sin(a) * (DR + 0.06), ez * 0.088, 0, ez > 0 ? 0 : 180, ez * (a / DEG - 90)), () => g.poly([[-0.05, -0.04, 0], [0.05, -0.04, 0], [0.05 - 0.03 * hash1(k, 2), 0.04, 0], [-0.05 + 0.04 * hash1(k, 3), 0.04, 0]], 0, 0, 1, [0.1, 0.07, 0.03])); }
    // the corona: a hair of light inside the ring and rays of it outside
    g.surf(K_PLAIN, 0.4, 0, 1.6);
    g.add(new THREE.TorusGeometry(DR - 0.025, 0.014, 4, nq(40)), UM.hot);
    g.surf(K_PLAIN, 0.4, 0.3, 1.1);
    for (let k = 0; k < 36; k++) { const a = (k / 36) * TAU, len = [0.42, 0.12, 0.22, 0.12][k % 4] * (0.8 + 0.4 * hash1(k, 7)); g.in(M(0, 0, 0, 0, 0, a / DEG), () => g.in(M(0, DR + 0.14, 0), () => prism(g, [[-0.022, 0], [0.022, 0], [0, len]], 0.014, UM.glow, [0, len * 0.3]))); }
    f.surf(K_PLAIN, 1, 0, 0.7);
    f.sheet(nq(30), 2, (u, v) => { const a = u * TAU, r = DR + 0.1 + v * 0.55; return [Math.cos(a) * r, Math.sin(a) * r, 0]; }, (x, y, z, nx, ny, nz, u, v) => mul(UM.glow, 1 - v), true);
  });
  // lamps at the foot of the piers
  for (const e of [-1, 1]) g.in(M(e * 1.3, 0.2, 0.62), () => { g.surf(K_PLAIN, 0.45, 0.8); g.lathe([[0.09, 0], [0.03, 0.04], [0.025, 0.42], [0.08, 0.5], [0.1, 0.56], [0.07, 0.56], [0, 0.53]], nq(8), verdC(e + 50)); g.in(M(0, 0.54, 0), () => fire(g, 0.28, [[1.0, 0.7, 0.3], [1.0, 0.5, 0.12], [1.0, 0.32, 0.05]], e + 5, 1.2)); });
}

// =====================================================================================================
// THE TABLE: id -> [footprint w, footprint h, builder]
// =====================================================================================================
const BUILDERS = {
  silverthrone_faceTemple: [5, 5, faceTemple], silverthrone_drumRoost: [2, 2, drumRoost],
  gossamer_ringThrone: [3, 3, ringThrone], gossamer_dewLantern: [1, 1, dewLantern],
  lowlight_lampShaft: [2, 2, lampShaft], lowlight_windingHouse: [4, 3, windingHouse],
  stonehide_mootCairn: [3, 3, mootCairn], stonehide_trollGate: [2, 2, trollGate],
  saltmere_fourDoorHall: [5, 4, fourDoorHall], saltmere_tideClock: [2, 2, tideClock],
  umbral_emptyThrone: [3, 4, emptyThrone], umbral_eclipseGate: [3, 3, eclipseGate],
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
/** every landmark of the hidden thrones and the last leagues */
export const structures = Object.fromEntries(Object.keys(BUILDERS).map((id) => [id, (def, w, h, place) => landmark(id, w, h)]));
