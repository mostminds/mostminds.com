// The neutral camps: the Morbus carnival, the other mercenary companies' camps, and the beast lairs.
//
//   structures[def.model](def, w, h, place) -> Group centred on its footprint, resting on y = 0
//       carnivalStrongbox cageWagon bigTop circusTent sideshowBooth ticketBooth ferrisWheel strengthBell
//       hotAirBalloon jesterCannon
//       mercHoard mercStockade mercPavilion mercYurt mercBanner mercTotem campBallista tributeTable
//       beastLair (its look follows place.biome: temperate snow swamp jungle desert volcanic) lairBones
//
// Built like realmsFringe.js and with the same construction kit (repeated here because that module keeps it
// private): everything is emitted into one vertex-coloured geometry for the shared sculpt material, built once
// per model and detail preset; every placement shares it (a piece placed turned shares a turned copy). Striped
// canvas is laid stripe by stripe, so the red and the white meet on a clean seam instead of blurring pink.
// The wheel of wonders turns and the carnival balloon sways on its tether: their moving parts are their own
// meshes, posed each frame from the root's updateMatrixWorld (which also tells the faction restyle in
// factions.js to leave these pieces their own look: the camps belong to no faction). Nothing here calls
// Math.random(): every shape is seeded. Fronts face +Z.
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
      if (this.plague && this.A[o + 2] < 0.05) [r, g, b] = plagueRot(r, g, b, x, y, z, ny, k, this.A[o + 1]);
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

// =====================================================================================================
// The carnival's palette, its canvas and its paint
// =====================================================================================================
const RED = rgb(0x9a3426), CREAM = rgb(0xcabd96), ROT = rgb(0x8e993a), ROT_D = rgb(0x4c5822), PURP = rgb(0x58285e), YEL = rgb(0xc8a032), PINK = rgb(0xcc5e8e);
const WOOD = rgb(0x6a4630), WOOD_L = rgb(0x9a6a42), WOOD_D = rgb(0x3e2a1c), OCHRE = rgb(0xc89838), TEAL = rgb(0x3e8a86), INK = [0.07, 0.045, 0.04];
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

// =====================================================================================================
// The Morbus carnival
// =====================================================================================================
/** a round circus tent at the local origin: striped wall and bell-curved roof, scalloped valance, door toward +Z */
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

/** circus tent, 2 x 2 */
function circusTent(g) {
  roundTent(g, { R: 0.7, wh: 0.5, pk: 1.55, n: 16, seed: 11, reach: 0.98 });
  // a bill pasted on the wall beside the door
  const a = 55 * DEG;
  g.in(M(Math.cos(a) * 0.715, 0.3, Math.sin(a) * 0.715, 0, 90 - 55, 0), () => poster(g, 0.2, 0.28, 17));
  // a rope-barrier post by the door, and a crate of rotten fruit
  g.in(M(-0.55, 0, 0.62), () => crate(g, 0.2, 3, WOOD_L));
  g.surf(K_PLAIN, 0.6, 0, 0.05);
  for (let i = 0; i < 4; i++) g.in(M(-0.6 + (i % 2) * 0.09, 0.22, 0.58 + Math.floor(i / 2) * 0.07), () => g.add(new THREE.IcosahedronGeometry(0.04, 0), mix(ROT, [0.5, 0.3, 0.1], i * 0.2)));
}

/** the big top, 3 x 3: three striped peaks, bunting between them, an arched sign and a tongue of a carpet out the door */
function bigTop(g) {
  const C = [0, 0, -0.18], L = [-0.86, 0, 0.12], Rt = [0.86, 0, 0.12];
  g.in(M(...L), () => roundTent(g, { R: 0.62, wh: 0.6, pk: 2.0, n: 14, seed: 21, door: false, guys: 0, pole: 0.3 }));
  g.in(M(...Rt), () => roundTent(g, { R: 0.62, wh: 0.6, pk: 2.0, n: 14, seed: 23, door: false, guys: 0, pole: 0.3 }));
  g.in(M(...C), () => roundTent(g, { R: 0.92, wh: 0.72, pk: 2.75, n: 20, seed: 25, guys: 0, pole: 0.42 }));
  // bunting from the high peak to the low ones and down to the corners
  const top = [C[0], 2.62, C[2]], lt = [L[0], 1.9, L[2]], rt = [Rt[0], 1.9, Rt[2]];
  bunting(g, top, lt, 0.18, [RED, CREAM, YEL], 1);
  bunting(g, top, rt, 0.18, [CREAM, RED, PURP], 2);
  bunting(g, lt, [-1.42, 0.9, 1.3], 0.2, [YEL, RED, CREAM], 3);
  bunting(g, rt, [1.42, 0.9, 1.3], 0.2, [PURP, CREAM, RED], 4);
  for (const x of [-1.42, 1.42]) { g.surf(K_WOOD, 0.9); g.in(M(x, 0.45, 1.3), () => g.cbox(0.05, 0.9, 0.05, 0.008, woodTint(WOOD, x))); g.surf(K_PLAIN, 0.4, 0.85); g.in(M(x, 0.92, 1.3), () => g.add(new THREE.SphereGeometry(0.035, 6, 4), YEL)); }
  // the arched sign on two posts before the door
  const sz = 1.18;
  for (const x of [-0.5, 0.5]) { g.surf(K_WOOD, 0.9); g.in(M(x, 0.55, sz), () => g.cbox(0.06, 1.1, 0.06, 0.01, woodTint(WOOD, x * 3))); g.surf(K_PLAIN, 0.4, 0.85); g.in(M(x, 1.1, sz), () => g.add(new THREE.SphereGeometry(0.04, 6, 4), YEL)); }
  g.surf(K_WOOD, 0.85);
  const arch = (u) => [(u - 0.5) * 1.12, 0.86 + 0.14 * Math.sin(u * Math.PI)];
  g.sheet(nq(10), 1, (u, v) => { const [x, y] = arch(u); return [x, y + (v - 0.5) * 0.24, sz + 0.04]; }, (x, y) => mul(CREAM, 0.8 + 0.25 * noise3(x * 6, y * 6, 3)));
  for (const e of [-1, 1]) g.sheet(nq(10), 1, (u, v) => { const [x, y] = arch(u); return [x, y + e * (0.12 + v * 0.03), sz + 0.045]; }, RED);
  for (let i = 0; i < 7; i++) { const u = 0.12 + (i / 6) * 0.76, [x, y] = arch(u), a = Math.atan2(Math.cos(u * Math.PI) * 0.14 * Math.PI, 1.12) / DEG; g.in(M(x, y, sz + 0.05, 0, 0, a), () => scrawl(g, 0.12, 0.13, 40 + i, [INK], 1)); }
  // the carpet runs out of the door like a tongue
  g.surf(K_PLAIN, 0.55, 0, 0.02);
  g.sheet(nq(8), nq(8), (u, v) => { const z = 0.72 + v * 0.62, w = 0.17 * Math.sin(Math.min(1, (1 - v) * 3 + 0.25) * Math.PI / 2) * (1 + 0.15 * v), x = (u - 0.5) * 2 * w; return [x, 0.012 + 0.03 * Math.sin(u * Math.PI) * (1 - Math.abs(u - 0.5) * 0.3) + 0.01 * Math.sin(v * 9), z]; },
    (x, y, z) => mul(Math.abs(x) < 0.012 ? mul(PINK, 0.6) : PINK, 0.8 + 0.25 * noise3(x * 20, y, z * 20)));
  // barrels of the takings and a bill on the side wall
  g.in(M(1.2, 0, -1.0), () => barrel(g, 0.17, 0.4, WOOD_L, 5));
  g.in(M(-1.18, 0, -1.05), () => crate(g, 0.3, 7, WOOD_L));
  g.in(M(0.5, 0.42, 0.62, 0, 32, 0), () => poster(g, 0.22, 0.3, 9));
}

/** sideshow booth, 2 x 1, open toward +Z: striped counter, painted board over it, an arrow sign pointing in */
function sideshowBooth(g) {
  const hx = 0.74, fz = 0.32, bz = -0.28;
  // the striped counter skirt and its top
  panel(g, [-hx, 0, fz], [hx, 0, fz], [hx, 0.52, fz], [-hx, 0.52, fz], 10, STRIPES, 31);
  for (const s of [-1, 1]) panel(g, [s * hx, 0, bz], [s * hx, 0, fz], [s * hx, 0.52, fz], [s * hx, 0.52, bz], 4, STRIPES, 33 + s);
  g.surf(K_WOOD, 0.85);
  g.in(M(0, 0.54, (fz + bz) / 2 + 0.03), () => g.cbox(hx * 2 + 0.1, 0.05, fz - bz + 0.12, 0.01, woodTint(WOOD_L, 2)));
  // the back wall in purple boards, and its frame
  g.in(M(-hx, 0, bz), () => plankWall(g, hx * 2, 1.15, [mul(PURP, 1.1), PURP, mul(PURP, 0.85)], 35, { even: true }));
  for (const [x, z, h] of [[-hx, fz, 1.45], [hx, fz, 1.45], [-hx, bz, 1.2], [hx, bz, 1.2]]) { g.surf(K_WOOD, 0.9); g.in(M(x, h / 2, z), () => g.cbox(0.07, h, 0.07, 0.01, woodTint(WOOD, x + z))); }
  // a striped awning, and the board over it
  panel(g, [-hx, 1.12, fz], [hx, 1.12, fz], [hx, 0.97, fz + 0.32], [-hx, 0.97, fz + 0.32], 10, STRIPES, 36, { rot: 0.4 });
  valanceLine(g, [-hx, 0.97, fz + 0.32], [hx, 0.97, fz + 0.32], 10, 0.07, [CREAM, RED], 38);
  g.in(M(0, 1.33, fz + 0.04, -6, 0, 0), () => signboard(g, hx * 2 + 0.14, 0.26, 37, { edge: YEL }));
  // jars of curiosities, a lamp, and a pickled thing
  for (let i = 0; i < 4; i++) {
    const x = -0.5 + i * 0.32, h = 0.16 + 0.05 * (i % 2);
    g.surf(K_PLAIN, 0.15, 0.1, 0.12); g.in(M(x, 0.565, 0.1), () => g.lathe([[0.055, 0], [0.065, 0.02], [0.065, h * 0.85], [0.045, h], [0, h]], nq(8), mix(GLASS, [ROT, PINK, YEL, TEAL][i], 0.4)));
    g.surf(K_PLAIN, 0.6, 0.6); g.in(M(x, 0.565 + h, 0.1), () => g.cyl(0.048, 0.048, 0.02, nq(8), BRASS));
  }
  g.in(M(hx - 0.02, 1.08, fz + 0.08), () => lamp(g, 0.5, [1.0, 0.7, 0.25]));
  // the arrow sign on its own post, pointing at the booth
  g.surf(K_WOOD, 0.9); g.in(M(0.7, 0.24, 0.46), () => g.cbox(0.05, 0.48, 0.05, 0.008, woodTint(WOOD, 5)));
  g.in(M(0.7, 0.36, 0.49, 0, 0, 4), () => {
    g.surf(K_WOOD, 0.85);
    prism(g, [[0.12, -0.08], [0.12, 0.08], [-0.16, 0.08], [-0.16, 0.13], [-0.3, 0], [-0.16, -0.13], [-0.16, -0.08]], 0.03, (x, y) => mul(mix(CREAM, OCHRE, 0.3), 0.8 + 0.25 * noise3(x * 9, y * 9, 2)), [-0.05, 0]);
    g.in(M(-0.04, 0, 0.016), () => scrawl(g, 0.2, 0.11, 39, [mul(RED, 0.8), INK], 2));
  });
}

/** ticket booth, 2 x 1: a striped kiosk with a window and a red crest, rope barriers either side; the tribute is paid here */
function ticketBooth(g) {
  const hx = 0.36, hz = 0.28, low = 0.62, top = 1.3;
  // the four striped lower walls
  const box = [[-hx, hz], [hx, hz], [hx, -hz], [-hx, -hz]];
  for (let s = 0; s < 4; s++) { const a = box[s], b = box[(s + 1) % 4]; panel(g, [a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], low, b[1]], [a[0], low, a[1]], s % 2 ? 5 : 7, STRIPES, 41 + s); }
  g.surf(K_WOOD, 0.85);
  g.in(M(0, low + 0.025, 0.04), () => g.cbox(hx * 2 + 0.12, 0.05, hz * 2 + 0.16, 0.01, woodTint(RED, 3)));
  // corner posts, back and side walls above the counter, the dark window
  for (const [x, z] of box) { g.surf(K_WOOD, 0.85); g.in(M(x, (low + top) / 2, z), () => g.cbox(0.06, top - low, 0.06, 0.01, CREAM)); }
  g.surf(K_PLASTER, 0.9);
  g.in(M(0, (low + top) / 2, -hz + 0.01), () => g.cbox(hx * 2, top - low, 0.03, 0.005, rotCol(CREAM, 4, 0.5)));
  for (const s of [-1, 1]) g.in(M(s * hx, low + 0.2, 0), () => g.cbox(0.03, 0.36, hz * 2, 0.005, rotCol(RED, 5 + s, 0.4)));
  g.surf(K_PLAIN, 1);
  g.flat([[-hx + 0.03, low + 0.05, -hz + 0.03], [hx - 0.03, low + 0.05, -hz + 0.03], [hx - 0.03, top - 0.05, -hz + 0.03], [-hx + 0.03, top - 0.05, -hz + 0.03]], mul(VOID, 2));
  // roof and the red crest with a yellow ticket on it
  g.surf(K_WOOD, 0.85);
  g.in(M(0, top + 0.03, 0), () => g.cbox(hx * 2 + 0.2, 0.06, hz * 2 + 0.2, 0.012, woodTint(RED, 6)));
  g.in(M(0, top + 0.06, hz + 0.06), () => {
    const pts = []; for (let i = 0; i <= 10; i++) { const a = Math.PI * (i / 10); pts.push([Math.cos(a) * 0.46, 0.1 + Math.sin(a) * 0.26]); }
    pts.push([-0.46, 0], [0.46, 0]);
    pts.unshift(pts.pop());
    g.surf(K_WOOD, 0.8); prism(g, pts, 0.04, (x, y) => rotten(RED, x, y + 1, 0, 7, 0.4), [0, 0.12]);
    g.in(M(0, 0, 0.022), () => { g.surf(K_PLAIN, 0.8); const p2 = pts.map(([x, y]) => [x * 0.9, y * 0.9 + 0.012]); prism(g, p2, 0.004, CREAM, [0, 0.12]); });
    g.in(M(0, 0.17, 0.03), () => {
      g.surf(K_PLAIN, 0.7);
      // the ticket stub: notched ends
      prism(g, [[-0.25, -0.08], [0.25, -0.08], [0.25, -0.03], [0.21, 0], [0.25, 0.03], [0.25, 0.08], [-0.25, 0.08], [-0.25, 0.03], [-0.21, 0], [-0.25, -0.03]], 0.012, YEL, [0, 0]);
      g.in(M(0, 0, 0.008), () => scrawl(g, 0.36, 0.1, 47, [mul(RED, 0.75)], 1));
    });
  });
  g.in(M(0, top + 0.06, -hz), () => pennon(g, 0.5, 0.3, RED, CREAM, { knob: YEL, bars: 3 }));
  // the takings on the counter
  g.surf(K_PLAIN, 0.3, 0.9, 0.06);
  for (let i = 0; i < 4; i++) g.in(M(-0.2 + i * 0.1, low + 0.05, hz - 0.02), () => g.cyl(0.03, 0.03, 0.03 + 0.025 * (i % 3), nq(8), mul(GOLD, 0.85 + 0.1 * i), false, true));
  g.in(M(0.22, low + 0.05, hz - 0.06), () => chest(g, 0.16, 0.12, 0.09, 49, { open: true }));
  // rope barriers either side: posts with brass knobs, pink rope sagging between
  for (const s of [-1, 1]) {
    const posts = [[s * 0.5, 0.46], [s * 0.74, 0.46], [s * 0.96, 0.46], [s * 0.96, 0.05]];
    for (const [x, z] of posts) { g.surf(K_WOOD, 0.9); g.in(M(x, 0.2, z), () => g.cbox(0.045, 0.4, 0.045, 0.008, woodTint(WOOD_L, x))); g.surf(K_PLAIN, 0.4, 0.85); g.in(M(x, 0.41, z), () => g.add(new THREE.SphereGeometry(0.03, 6, 4), BRASS)); }
    for (let k = 0; k < posts.length - 1; k++) { const [x0, z0] = posts[k], [x1, z1] = posts[k + 1]; const pts = []; for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push([lerp(x0, x1, t), 0.36 - 0.1 * Math.sin(t * Math.PI), lerp(z0, z1, t)]); } rope(g, pts, 0.016, PINK, 5); }
  }
}

/** the strength-test bell, 1 x 1: a tall red post marked in yellow, the striker on its run, the bell on top, a mallet against it */
function strengthBell(g) {
  const H = 2.25;
  g.surf(K_WOOD, 0.9);
  g.in(M(0, 0.04, 0), () => g.cbox(0.7, 0.08, 0.7, 0.012, woodTint(WOOD_L, 1)));
  g.in(M(0, 0.08 + H / 2, -0.12), () => g.cbox(0.17, H, 0.12, 0.012, rotCol(RED, 3, 0.5)));
  for (const s of [-1, 1]) { g.surf(K_WOOD, 0.8); g.in(M(s * 0.05, 0.08 + H / 2, -0.05), () => g.cbox(0.02, H - 0.1, 0.025, 0.004, CREAM)); }
  // the scale up the face
  g.surf(K_PLAIN, 0.7);
  for (let i = 0; i < 13; i++) { const y = 0.25 + i * 0.15, w = i % 3 === 2 ? 0.035 : 0.02; g.flat([[-w, y - 0.012, -0.059], [w, y - 0.012, -0.059], [w, y + 0.012, -0.059], [-w, y + 0.012, -0.059]].map(([x, yy, z]) => [x, yy, z + 0.002]), i > 10 ? YEL : CREAM); }
  // the striker, caught on its way up
  g.surf(K_PLAIN, 0.5, 0.8); g.in(M(0, 1.35, -0.03), () => g.cbox(0.13, 0.08, 0.06, 0.012, mix(IRON, RUST, 0.3)));
  // head piece, bell and pennant
  g.surf(K_WOOD, 0.85); g.in(M(0, H + 0.1, -0.09), () => g.cbox(0.3, 0.06, 0.18, 0.012, woodTint(RED, 2)));
  g.surf(K_PLAIN, 0.3, 0.9);
  g.in(M(0, H + 0.13, 0.0), () => g.lathe([[0, 0.24], [0.04, 0.235], [0.075, 0.2], [0.09, 0.1], [0.11, 0.03], [0.13, 0.0], [0.1, 0.0], [0.08, 0.05], [0, 0.07]], nq(12), BRASS));
  g.in(M(0, H + 0.13 + 0.24, -0.04), () => pennon(g, 0.28, 0.24, RED, CREAM, { knob: YEL, square: true, bars: 2 }));
  // the strike pad at its foot
  g.surf(K_WOOD, 0.85); g.in(M(0, 0.13, 0.16, 8, 0, 0), () => g.cbox(0.22, 0.05, 0.24, 0.01, rotCol(mul(RED, 0.7), 5)));
  g.surf(K_PLAIN, 0.5, 0.8); g.in(M(0, 0.12, 0.05, 0, 0, 90), () => g.cyl(0.025, 0.025, 0.24, 6, IRON));
  // the mallet, leaning on the post
  const a = [0.28, 0.08, 0.3], b = [0.12, 1.05, 0.02];
  g.surf(K_WOOD, 0.85); g.beamTo(a, b, 0.055, 0.055, 0.01, woodTint(mix(WOOD_L, CREAM, 0.3), 9));
  const f = along(a, b);
  g.in(f.m.clone().multiply(M(f.L / 2 + 0.06, 0, 0, 90, 0, 0)), () => { g.in(M(0, -0.14, 0), () => g.cyl(0.075, 0.075, 0.28, nq(10), woodTint(WOOD, 4), true, true)); g.surf(K_PLAIN, 0.5, 0.8); for (const y of [-0.13, 0.13]) g.in(M(0, y - 0.015, 0), () => g.cyl(0.08, 0.08, 0.03, nq(10), IRON, true, true)); });
}

/** jester cannon, 1 x 1: a candy-striped barrel cocked at the sky on a red carriage, flame licking its mouth */
function jesterCannon(g) {
  const ay = 0.3, tr = [0, 0.48, 0.02];
  for (const s of [-1, 1]) g.in(M(s * 0.33, ay, 0.0, 0, 90, 0), () => cartWheel(g, 0.28, 8, RED, CREAM, 3 + s, { th: 0.05 }));
  g.surf(K_PLAIN, 0.5, 0.8); g.in(M(-0.36, ay, 0, 0, 0, -90), () => g.cyl(0.03, 0.03, 0.72, 6, IRON));
  // cheeks and trail
  for (const s of [-1, 1]) g.in(M(s * 0.16, 0, 0, 0, 90, 0), () => { g.surf(K_WOOD, 0.85); prism(g, [[0.5, 0.02], [0.4, 0.02], [0.0, 0.3], [-0.06, 0.5], [0.06, 0.56], [0.14, 0.42], [0.5, 0.12]], 0.05, rotCol(RED, 7 + s, 0.4), [0.12, 0.25]); });
  g.surf(K_WOOD, 0.85); g.in(M(0, 0.12, -0.36, -14, 0, 0), () => g.cbox(0.3, 0.07, 0.34, 0.012, rotCol(RED, 9, 0.4)));
  g.surf(K_PLAIN, 0.5, 0.8); g.in(M(0, 0.04, -0.5), () => g.cbox(0.2, 0.06, 0.06, 0.01, IRON));
  // the barrel, cocked up 40 degrees toward +Z
  g.in(M(tr[0], tr[1], tr[2], 50, 0, 0), () => {
    const prof = [[0, -0.34], [0.09, -0.33], [0.14, -0.27], [0.16, -0.14], [0.15, 0.2], [0.14, 0.5], [0.16, 0.68], [0.21, 0.8], [0.225, 0.85], [0.2, 0.86], [0.15, 0.78], [0.12, 0.62]];
    const n = 12;
    g.surf(K_PLAIN, 0.45, 0.25);
    for (let i = 0; i < n; i++) g.lathe(prof, 2, (x, y, z) => rotten(i % 2 ? RED : CREAM, x, y + 1.2, z, 51 + i, 0.25), (i / n) * TAU, ((i + 1) / n) * TAU);
    g.surf(K_PLAIN, 0.35, 0.9);
    for (const [y, r] of [[-0.18, 0.165], [0.18, 0.157], [0.66, 0.165]]) g.in(M(0, y, 0, 90, 0, 0), () => g.add(new THREE.TorusGeometry(r, 0.018, 5, nq(14)), YEL));
    g.in(M(0, -0.37, 0), () => g.add(new THREE.SphereGeometry(0.05, 8, 6), BRASS));
    g.surf(K_PLAIN, 1); g.in(M(0, 0.6, 0), () => g.cyl(0.12, 0.12, 0.005, nq(10), VOID, false, true));
    g.in(M(0, 0.0, 0, 0, 0, 90), () => { g.surf(K_PLAIN, 0.5, 0.8); g.in(M(0, -0.23, 0), () => g.cyl(0.045, 0.045, 0.46, 8, IRON, true, true)); });
    g.in(M(0, 0.82, 0), () => fire(g, 0.32, FIRE_HOT, 3, 1.2));
  });
  // a stack of balls for it (the act is the ammunition, but it keeps up appearances)
  g.surf(K_PLAIN, 0.4, 0.7);
  for (const [x, z, y] of [[-0.3, 0.35, 0.07], [-0.18, 0.37, 0.07], [-0.24, 0.42, 0.18]]) g.in(M(x, y, z), () => g.add(new THREE.SphereGeometry(0.07, 8, 6), mix(IRON, RUST, 0.4)));
}

/** caged wagon, 3 long (modelled along X): a closed ochre van with bills on it, an iron-barred cage with something in it, four wheels */
function cageWagon(g) {
  const x0 = -1.22, x1 = 1.0, d = 0.4, bedY = 0.58, roofY = 1.55, mid = -0.12;
  for (const x of [-0.82, 0.62]) for (const z of [-1, 1]) g.in(M(x, 0.37, z * 0.47), () => cartWheel(g, 0.37, 8, WOOD, mix(WOOD_L, RED, 0.3), x * 3 + z));
  g.surf(K_PLAIN, 0.5, 0.8);
  for (const x of [-0.82, 0.62]) g.in(M(x, 0.37, -0.5, 90, 0, 0), () => g.cyl(0.03, 0.03, 1.0, 6, IRON));
  g.surf(K_WOOD, 0.85);
  g.in(M((x0 + x1) / 2, bedY - 0.04, 0), () => g.cbox(x1 - x0 + 0.1, 0.1, d * 2 + 0.1, 0.012, woodTint(WOOD_D, 1)));
  // the closed van at the back: planked in ochre, framed dark, bills pasted on
  for (const z of [-1, 1]) g.in(M(x0, bedY, z * d, 0, z > 0 ? 0 : 180, 0), () => g.in(M(z > 0 ? 0 : -(mid - x0), 0, 0), () => plankWall(g, mid - x0, roofY - bedY, [OCHRE, mul(OCHRE, 0.9), mix(OCHRE, CREAM, 0.2)], 61 + z, { even: true, pw: 0.18, tilt: 1 })));
  g.in(M(x0, bedY, -d, 0, -90, 0), () => plankWall(g, d * 2, roofY - bedY, [OCHRE, mul(OCHRE, 0.88)], 63, { even: true, pw: 0.18, tilt: 1 }));
  g.in(M(mid, bedY, -d, 0, -90, 0), () => plankWall(g, d * 2, roofY - bedY, [mul(OCHRE, 0.8)], 64, { even: true, pw: 0.2, tilt: 0 }));
  g.in(M((x0 + mid) / 2, bedY + 0.5, d + 0.03), () => poster(g, 0.42, 0.5, 65));
  g.in(M((x0 + mid) / 2 + 0.05, bedY + 0.48, -d - 0.03, 0, 180, 0), () => poster(g, 0.4, 0.46, 66, { blot: PURP }));
  g.in(M(x0 - 0.03, bedY + 0.5, 0, 0, -90, 0), () => poster(g, 0.34, 0.42, 67));
  // frame posts
  for (const x of [x0, mid, (mid + x1) / 2, x1]) for (const z of [-d, d]) { g.surf(K_WOOD, 0.9); g.in(M(x, (bedY + roofY) / 2, z), () => g.cbox(0.07, roofY - bedY, 0.07, 0.01, woodTint(WOOD_D, x + z))); }
  // iron bars round the cage
  g.surf(K_PLAIN, 0.45, 0.85);
  const bar = mix(IRON, RUST, 0.35);
  for (let x = mid + 0.1; x < x1 - 0.04; x += 0.1) for (const z of [-d, d]) g.in(M(x, bedY, z), () => g.cyl(0.012, 0.012, roofY - bedY, 5, bar, false, false));
  for (let z = -d + 0.1; z < d - 0.04; z += 0.1) g.in(M(x1, bedY, z), () => g.cyl(0.012, 0.012, roofY - bedY, 5, bar, false, false));
  for (const y of [bedY + 0.1, roofY - 0.08]) { for (const z of [-d, d]) g.in(M((mid + x1) / 2, y, z, 0, 0, 90), () => g.in(M(0, -(x1 - mid) / 2, 0), () => g.cyl(0.018, 0.018, x1 - mid, 5, bar, true, true))); }
  // the plank roof over all
  g.surf(K_WOOD, 0.88);
  const np = 9;
  for (let i = 0; i < np; i++) { const x = x0 - 0.06 + ((i + 0.5) * (x1 - x0 + 0.12)) / np; g.in(M(x, roofY + 0.03, 0), () => g.cbox((x1 - x0 + 0.12) / np - 0.01, 0.05, d * 2 + 0.16, 0.008, woodTint(mul(rgb(0x8a5a3a), 0.85 + 0.3 * hash1(i, 6)), i))); }
  // what is in the cage: a lump of rot with yellow eyes
  g.surf(K_PLAIN, 0.6, 0, 0);
  g.in(M(0.5, bedY + 0.26, -0.05), () => g.add(new THREE.SphereGeometry(0.3, nq(12), nq(9)).scale(1.1, 0.9, 0.9), (x, y, z) => mul(mix(ROT, ROT_D, smooth(0.4, 0.7, noise3(x * 8, y * 8, z * 8))), 0.7 + 0.45 * noise3(x * 15, y * 15, z * 15))));
  g.surf(K_PLAIN, 0.3, 0, 1.2);
  for (const s of [-1, 1]) g.in(M(0.6 + s * 0.08, bedY + 0.38, 0.2), () => g.add(new THREE.SphereGeometry(0.035, 6, 4), [1, 0.85, 0.2]));
  // the tongue, run out to the ground at the front
  g.surf(K_WOOD, 0.85);
  for (const z of [-0.14, 0.14]) g.beamTo([x1 - 0.05, bedY - 0.1, z], [1.48, 0.06, z * 0.4], 0.05, 0.05, 0.01, woodTint(WOOD, z * 10));
  // a lamp on the corner and a pennant on the roof
  g.in(M(x1 + 0.06, roofY - 0.05, d + 0.05), () => lamp(g, 0.45, [1.0, 0.75, 0.3]));
  g.in(M(x0 + 0.1, roofY + 0.06, 0), () => pennon(g, 0.42, 0.3, PURP, YEL, { knob: YEL }));
}

/** the carnival strongbox, 3 x 3: an iron-bound treasure wagon, lid thrown back, heaped with what the carnival has taken */
function strongbox(g) {
  const hx = 1.02, hz = 0.6, y0 = 0.62, y1 = 1.34, iron = mix(IRON, RUST, 0.35);
  for (const x of [-0.72, 0.72]) for (const z of [-1, 1]) g.in(M(x, 0.46, z * 0.7), () => cartWheel(g, 0.46, 10, mul(RED, 0.8), WOOD_L, x * 5 + z, { th: 0.08 }));
  g.surf(K_PLAIN, 0.5, 0.8); for (const x of [-0.72, 0.72]) g.in(M(x, 0.46, -0.76, 90, 0, 0), () => g.cyl(0.04, 0.04, 1.52, 6, IRON));
  g.surf(K_WOOD, 0.85); g.in(M(0, y0 - 0.06, 0), () => g.cbox(hx * 2 + 0.24, 0.12, hz * 2 + 0.1, 0.015, woodTint(WOOD_D, 3)));
  // the chest itself: dark boards, iron bands and rivets, corner caps
  g.in(M(0, (y0 + y1) / 2, 0), () => g.cbox(hx * 2, y1 - y0, hz * 2, 0.02, (x, y, z) => mul(rgb(0x4a2e1e), (0.75 + 0.3 * noise3(x * 2, y * 26, z * 2)) * (Math.abs(((y - y0) * 7 + 9) % 1 - 0.5) > 0.47 ? 0.55 : 1))));
  g.surf(K_PLAIN, 0.5, 0.85);
  for (const x of [-0.9, -0.45, 0, 0.45, 0.9]) {
    g.in(M(x, (y0 + y1) / 2, 0), () => g.cbox(0.07, y1 - y0 + 0.012, hz * 2 + 0.024, 0.006, iron));
    for (const y of [y0 + 0.12, (y0 + y1) / 2, y1 - 0.12]) for (const s of [-1, 1]) g.in(M(x, y, s * (hz + 0.012), 0, s > 0 ? 0 : 180, 0), () => g.stud(0.018, mul(iron, 1.4), 5));
  }
  for (const s of [-1, 1]) g.in(M(s * hx, (y0 + y1) / 2, 0), () => g.cbox(0.03, y1 - y0 + 0.01, hz * 2 + 0.02, 0.006, iron));
  // purple drape with a yellow fringe over the front
  g.in(M(-0.45, y1 - 0.02, hz + 0.02), () => { rag(g, 0.7, 0.42, PURP, 3, 0.1); g.surf(K_CLOTH, 0.9); for (let i = 0; i < 9; i++) g.in(M(-0.33 + i * 0.083, -0.4 + 0.02 * Math.sin(i * 1.7), 0.05), () => g.cyl(0.012, 0.004, 0.05, 4, YEL)); });
  g.surf(K_PLAIN, 0.3, 0.9);
  g.in(M(0.3, y1 - 0.2, hz + 0.03), () => { g.in(M(0, 0.05, 0), () => g.add(new THREE.TorusGeometry(0.05, 0.012, 4, 10, Math.PI), BRASS)); g.cbox(0.11, 0.1, 0.04, 0.01, BRASS); });
  // the lid, thrown back on its hinges
  g.in(M(0, y1, -hz, -112, 0, 0), () => g.in(M(0, 0.05, hz), () => {
    g.surf(K_WOOD, 0.85); g.cbox(hx * 2 + 0.04, 0.1, hz * 2 + 0.04, 0.015, (x, y, z) => mul(rgb(0x4a2e1e), 0.75 + 0.3 * noise3(x * 26, y * 2, z * 2)));
    g.surf(K_PLAIN, 0.5, 0.85); for (const x of [-0.9, -0.45, 0, 0.45, 0.9]) g.in(M(x, 0, 0), () => g.cbox(0.07, 0.11, hz * 2 + 0.06, 0.006, iron));
  }));
  // the heap: coin in a drift, crates and sacks of the Supply riding on it
  g.in(M(0, y1 - 0.04, 0), () => goldPile(g, hx * 0.95, hz * 0.92, 0.42, 71, nq(40)));
  g.in(M(-0.55, y1 + 0.06, -0.12, 8, 25, -6), () => crate(g, 0.36, 72, WOOD_L));
  g.in(M(0.52, y1 + 0.05, 0.08, -6, -15, 10), () => crate(g, 0.32, 73, WOOD_L));
  g.in(M(0.05, y1 + 0.2, -0.2, 0, 40, 0), () => sack(g, 0.36, 74));
  g.in(M(-0.15, y1 + 0.16, 0.22, 0, -20, 0), () => sack(g, 0.3, 75, rgb(0xc8b088)));
  g.in(M(0.86, y1 + 0.1, -0.3, 0, 0, 80), () => barrel(g, 0.12, 0.3, WOOD_L, 76));
  // the tongue to the ground, and a pennant pole on the back corner
  g.surf(K_WOOD, 0.85);
  for (const z of [-0.16, 0.16]) g.beamTo([-hx - 0.08, y0 - 0.1, z], [-1.48, 0.06, z * 0.4], 0.06, 0.06, 0.012, woodTint(WOOD, z * 10));
  g.in(M(hx - 0.04, y1, -hz + 0.04), () => { g.surf(K_WOOD, 0.85); g.cyl(0.025, 0.02, 0.9, 6, WOOD_D); g.in(M(0, 0.3, 0), () => pennon(g, 0.6, 0.42, RED, CREAM, { knob: YEL, bars: 4 })); });
}

/** the wheel of wonders: its frame (static), and the wheel and its cars (turning) */
const WHEEL = { hub: 2.5, R: 1.85, n: 8, zf: 0.17 };
function wheelFrame(g) {
  const { hub } = WHEEL;
  for (const z of [-0.38, 0.38]) {
    g.surf(K_WOOD, 0.88);
    for (const x of [-0.9, 0.9]) g.beamTo([x, -0.02, z], [0, hub + 0.06, z * 0.9], 0.1, 0.1, 0.015, woodTint(WOOD_L, x + z), 3);
    g.beamTo([-0.9, 0.04, z], [0.9, 0.04, z], 0.08, 0.1, 0.012, woodTint(WOOD, z));
    g.beamTo([-0.62, 0.8, z], [0.62, 0.8, z], 0.06, 0.06, 0.01, woodTint(WOOD, z + 1));
    g.beamTo([-0.3, 1.7, z], [0.3, 1.7, z], 0.05, 0.05, 0.01, woodTint(WOOD, z + 2));
    g.beamTo([-0.62, 0.8, z], [0.3, 1.7, z], 0.045, 0.045, 0.01, woodTint(WOOD, z + 3));
    g.surf(K_PLAIN, 0.5, 0.8); g.in(M(0, hub, z * 0.9), () => g.add(new THREE.BoxGeometry(0.16, 0.16, 0.06), mix(IRON, RUST, 0.3)));
  }
  g.surf(K_PLAIN, 0.45, 0.85); g.in(M(0, hub, -0.4, 90, 0, 0), () => g.cyl(0.05, 0.05, 0.8, 8, IRON, true, true));
  // a boarding step at the foot of the wheel
  g.surf(K_WOOD, 0.88); g.in(M(0, 0.05, 0.62), () => g.cbox(0.7, 0.1, 0.32, 0.012, woodTint(WOOD_L, 4)));
  g.in(M(0, 0.03, 0.82), () => g.cbox(0.6, 0.06, 0.12, 0.01, woodTint(WOOD_L, 5)));
  for (const x of [-0.42, 0.42]) { g.in(M(x, 0.4, 0.75), () => g.cbox(0.05, 0.8, 0.05, 0.008, woodTint(WOOD, x))); g.surf(K_PLAIN, 0.4, 0.85); g.in(M(x, 0.82, 0.75), () => g.add(new THREE.SphereGeometry(0.035, 6, 4), YEL)); g.surf(K_WOOD, 0.88); }
  rope(g, [[-0.42, 0.7, 0.75], [0, 0.6, 0.78], [0.42, 0.7, 0.75]], 0.014, PINK, 5);
}
function wheelGeo(g) {
  const { R, n, zf } = WHEEL, rim = (k, r, z) => { const a = (k / n) * TAU; return [Math.cos(a) * r, Math.sin(a) * r, z]; };
  for (const z of [-zf, zf]) {
    g.surf(K_WOOD, 0.85);
    for (let k = 0; k < n; k++) g.beamTo([0, 0, z], rim(k, R, z), 0.07, 0.06, 0.012, woodTint(WOOD_L, k + z * 10), 2);
    for (let k = 0; k < n; k++) g.beamTo(rim(k, R + 0.03, z), rim(k + 1, R + 0.03, z), 0.08, 0.07, 0.012, (x, y, zz) => rotten(k % 2 ? CREAM : RED, x, y + 2.5, zz, 80 + k, 0.35), 2);
    for (let k = 0; k < n; k++) g.beamTo(rim(k + 0.5, 0.5, z), rim(k + 1.5, 0.5, z), 0.05, 0.05, 0.01, RED);
    for (let k = 0; k < n; k++) g.beamTo(rim(k, R * 0.55, z), rim(k + 1, R, z), 0.04, 0.04, 0.008, woodTint(WOOD, k));
  }
  g.surf(K_WOOD, 0.85);
  for (let k = 0; k < n; k++) { const a = rim(k, R + 0.03, 0); g.in(M(a[0], a[1], 0, 90, 0, 0), () => g.in(M(0, -zf - 0.06, 0), () => g.cyl(0.03, 0.03, zf * 2 + 0.12, 6, k % 2 ? CREAM : RED, true, true))); }
  g.surf(K_PLAIN, 0.4, 0.85);
  g.in(M(0, 0, -zf - 0.05, 90, 0, 0), () => g.cyl(0.13, 0.13, zf * 2 + 0.1, nq(10), mix(IRON, RUST, 0.3), true, true));
  for (const s of [-1, 1]) g.in(M(0, 0, s * (zf + 0.06)), () => g.add(new THREE.SphereGeometry(0.08, 8, 6, 0, TAU, 0, Math.PI / 2).rotateX(s * Math.PI / 2), YEL));
}
/** one car of the wheel, hung from its pivot at the origin */
function gondolaGeo(g) {
  const z = 0.15;
  g.surf(K_PLAIN, 0.5, 0.8);
  for (const s of [-1, 1]) g.tube([[0, 0, s * z], [0, -0.12, s * z], [s * 0 + 0, -0.24, s * z * 0.9]], 0.012, 4, IRON, false);
  g.surf(K_WOOD, 0.85);
  const y = -0.38;
  g.in(M(0, y - 0.1, 0), () => g.cbox(0.36, 0.03, 0.28, 0.006, woodTint(WOOD_D, 1)));
  for (const s of [-1, 1]) {
    g.in(M(s * 0.17, y, 0), () => g.cbox(0.03, 0.2, 0.28, 0.006, rotCol(RED, 3 + s, 0.4)));
    g.in(M(0, y, s * 0.13), () => g.cbox(0.36, 0.2, 0.03, 0.006, rotCol(RED, 5 + s, 0.4)));
  }
  g.in(M(0, y + 0.1, 0), () => { for (const s of [-1, 1]) { g.in(M(0, 0, s * 0.13), () => g.cbox(0.38, 0.03, 0.04, 0.006, CREAM)); g.in(M(s * 0.17, 0, 0), () => g.cbox(0.04, 0.03, 0.3, 0.006, CREAM)); } });
  g.in(M(0, y - 0.03, -0.06), () => g.cbox(0.3, 0.05, 0.1, 0.006, woodTint(WOOD, 2)));
  g.surf(K_PLAIN, 0.5, 0.8); g.in(M(0, -0.24, -z, 90, 0, 0), () => g.cyl(0.015, 0.015, z * 2, 5, IRON, true, true));
}

/** the carnival balloon: its mooring (static) and the balloon on its tether (swaying about the anchor) */
const BALLOON = { pivot: [0, 0.36, 0] };
function balloonMoor(g) {
  // the anchor: a stake with a winch drum, sandbags round it
  g.surf(K_WOOD, 0.9);
  for (const s of [-1, 1]) g.in(M(s * 0.2, 0.22, 0), () => g.cbox(0.07, 0.44, 0.1, 0.01, woodTint(WOOD, s)));
  g.in(M(-0.2, 0.36, 0, 0, 0, -90), () => g.cyl(0.08, 0.08, 0.4, nq(10), woodTint(WOOD_L, 2), true, true));
  rope(g, [[-0.12, 0.44, 0], [0, 0.45, 0.02], [0.12, 0.44, 0]], 0.03, rgb(0xb89c68), 5);
  g.in(M(0, 0.02, 0), () => g.cbox(0.6, 0.04, 0.3, 0.008, woodTint(WOOD_D, 3)));
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.3; g.in(M(Math.cos(a) * 0.5, 0, Math.sin(a) * 0.45, 0, -a / DEG, 0), () => sack(g, 0.22, 90 + i, rgb(0xa89470))); }
  // a cluster of toy balloons tied to a post
  g.surf(K_WOOD, 0.9); g.in(M(0.68, 0.55, 0.62), () => g.cbox(0.05, 1.1, 0.05, 0.008, woodTint(WOOD, 7)));
  const rnd = rng(93), cols = [RED, CREAM, RED, YEL, RED, CREAM, RED, PINK, RED];
  for (let i = 0; i < 9; i++) {
    const a = rnd() * TAU, r = 0.05 + rnd() * 0.16, p = [0.68 + Math.cos(a) * r * 1.4, 1.45 + rnd() * 0.5, 0.62 + Math.sin(a) * r * 1.4];
    rope(g, [[0.68, 1.08, 0.62], [(0.68 + p[0]) / 2, (1.08 + p[1]) / 2 - 0.02, (0.62 + p[2]) / 2], [p[0], p[1] - 0.08, p[2]]], 0.004, [0.85, 0.82, 0.75], 3);
    g.surf(K_PLAIN, 0.3, 0.05); g.in(M(...p), () => g.add(new THREE.SphereGeometry(0.12, nq(8), nq(6)).scale(1, 1.15, 1), mul(cols[i], 0.95 + 0.1 * rnd())));
  }
}
function balloonGeo(g) {
  // geometry about the anchor (the pivot); everything here sways together
  const top = BALLOON.pivot[1], bY = 2.15 - top;
  rope(g, [[0, 0.06, 0], [0.02, bY * 0.5, 0.01], [0, bY, 0]], 0.012, rgb(0xb89c68), 4);
  // the basket
  g.surf(K_WOOD, 0.95);
  g.in(M(0, bY + 0.18, 0), () => g.cbox(0.44, 0.36, 0.44, 0.03, (x, y, z) => mul(rgb(0xa88550), ((Math.round(x * 40) + Math.round(y * 40) + Math.round(z * 40)) % 2 ? 1.05 : 0.7) * (0.85 + 0.2 * noise3(x * 5, y * 5, z * 5)))));
  g.in(M(0, bY + 0.37, 0), () => g.cbox(0.48, 0.04, 0.48, 0.01, rgb(0x6a4a2a)));
  for (const [x, z] of [[-0.2, -0.2], [0.2, -0.2], [0.2, 0.2], [-0.2, 0.2]]) for (let k = 0; k < 2; k++) g.in(M(x, bY + 0.08 + k * 0.08, z), () => g.add(new THREE.SphereGeometry(0.04, 5, 4).scale(1, 1.3, 1), rgb(0xa89470)));
  // the rigging up to the skirt
  const sk = bY + 0.95;
  for (const [x, z] of [[-0.21, -0.21], [0.21, -0.21], [0.21, 0.21], [-0.21, 0.21]]) rope(g, [[x, bY + 0.38, z], [x * 1.1, sk, z * 1.1]], 0.006, rgb(0xb89c68), 3);
  g.surf(K_PLAIN, 0.6, 0, 0.9); g.in(M(0, bY + 0.62, 0), () => fire(g, 0.18, FIRE_HOT, 4, 1.0));
  // the envelope: twelve gores, red and white, with the rot in them
  const prof = profAt([[0.25, 0], [0.42, 0.2], [0.66, 0.52], [0.82, 0.88], [0.86, 1.12], [0.78, 1.42], [0.56, 1.66], [0.28, 1.8], [0, 1.84]].map(([r, y]) => [r, y]));
  g.in(M(0, sk, 0), () => {
    drum(g, 12, (v) => prof(v), STRIPES, 95, { nv: nq(10), sag: -0.03, rot: 0.5 });
    g.surf(K_PLAIN, 0.4, 0.8); g.in(M(0, 0, 0, 90, 0, 0), () => g.add(new THREE.TorusGeometry(0.25, 0.02, 4, nq(14)), YEL));
    g.in(M(0, 1.83, 0), () => g.cyl(0.12, 0.08, 0.04, nq(10), YEL, false, true));
  });
}

// =====================================================================================================
// The other companies' camps
// =====================================================================================================
const COMPANY = rgb(0x8a2424), OCHRE_CANVAS = rgb(0xcdb070), HIDE = rgb(0x8d6e4a);

/** the mercenary hoard, 3 x 3: chests, crates, sacks and barrels heaped round a drift of coin, spears stuck in the ground over it */
function mercHoard(g) {
  pad(g, 2.9, 2.9, 0.06, DIRT, 3, { inset: 0.08 });
  g.in(M(0, 0.03, 0), () => goldPile(g, 0.72, 0.55, 0.38, 101, nq(50)));
  g.in(M(-0.72, 0.02, -0.55, 0, 20, 0), () => chest(g, 0.6, 0.4, 0.36, 102, { open: true }));
  g.in(M(0.7, 0.02, -0.62, 0, -15, 0), () => chest(g, 0.54, 0.38, 0.34, 103));
  g.in(M(0.75, 0.36, -0.62, 0, -5, 0), () => chest(g, 0.44, 0.32, 0.28, 104, { wood: rgb(0x6a3a24) }));
  for (const [x, z, s, r] of [[-0.95, 0.35, 0.4, 10], [-0.62, 0.72, 0.34, -20], [-0.92, 0.35, 0.3, 40]]) g.in(M(x, x === -0.92 ? 0.42 : 0.02, z, 0, r, 0), () => crate(g, s, 105 + r, WOOD_L));
  for (const [x, z, s] of [[0.32, 0.72, 0.34], [0.6, 0.6, 0.3], [0.95, 0.3, 0.36], [0.14, -0.78, 0.3]]) g.in(M(x, 0.02, z, 0, x * 90, 0), () => sack(g, s, 110 + Math.round(x * 10)));
  g.in(M(1.0, 0.02, -0.12), () => barrel(g, 0.16, 0.42, WOOD_L, 113));
  g.in(M(-0.15, 0.02, -0.95), () => barrel(g, 0.15, 0.4, WOOD_L, 114));
  // spears stuck in over the heap, a shield hung on them, and a spear rack
  spear(g, [-0.3, 0, 0.42], [-0.08, 1.55, 0.05], 1); spear(g, [0.3, 0, 0.42], [0.06, 1.55, 0.02], 2);
  g.in(M(0, 0.85, 0.27, -14, 0, 0), () => roundShield(g, 0.24, rgb(0x6a4a30), COMPANY, 4));
  g.surf(K_WOOD, 0.9);
  for (const x of [-1.25, -0.75]) g.in(M(x, 0.4, -1.2), () => g.cbox(0.05, 0.8, 0.05, 0.008, woodTint(WOOD, x)));
  g.in(M(-1.0, 0.7, -1.2), () => g.cbox(0.6, 0.05, 0.06, 0.008, woodTint(WOOD, 3)));
  for (let i = 0; i < 4; i++) spear(g, [-1.18 + i * 0.12, 0.02, -1.05], [-1.2 + i * 0.12, 1.3, -1.24], 5 + i);
  // a fire to keep the guard warm
  g.in(M(1.05, 0, 0.9), () => brazier(g, 0.45, FIRE_HOT, IRON, 5));
  g.in(M(1.2, 0, -1.1), () => pennon(g, 1.4, 0.5, COMPANY, OCHRE_CANVAS, { knob: GOLD }));
}

/** camp stockade, 3 long (modelled along X): sharpened stakes lashed to two rails, braced from behind, a shield on the face */
function mercStockade(g) {
  const L = 3, n = 16;
  for (let i = 0; i < n; i++) { const x = -L / 2 + (i + 0.5) * (L / n), h = 1.45 + 0.28 * hash1(i, 5); g.in(M(x, 0, 0.02 * Math.sin(i * 2.1), 0, 0, (hash1(i, 9) - 0.5) * 5), () => stake(g, 0.085, h, i)); }
  logTo(g, [-L / 2, 0.45, -0.11], [L / 2, 0.47, -0.11], 0.05, 0.048, 3);
  logTo(g, [-L / 2, 1.08, -0.11], [L / 2, 1.1, -0.11], 0.045, 0.042, 4);
  for (const x of [-1.0, 0, 1.0]) { logTo(g, [x, 1.05, -0.14], [x + 0.06, 0, -0.48], 0.045, 0.04, 6 + x); g.in(M(x, 1.06, -0.12, 0, 0, 90), () => lashing(g, 0.05, 2, 0.01)); }
  g.in(M(0.35, 0.92, 0.12), () => roundShield(g, 0.22, rgb(0x6a4a30), COMPANY, 7));
  { const i = 4, x = -L / 2 + (i + 0.5) * (L / n), h = 1.45 + 0.28 * hash1(i, 5); g.in(M(x, h - 0.06, 0.02 * Math.sin(i * 2.1)), () => skull(g, 0.8, true)); }
}

/** captain's pavilion, 3 x 3: a striped marquee, hipped, with poles and pennants at each end and the door tied back */
function mercPavilion(g) {
  const hx = 1.1, hz = 0.82, eave = 0.78, ridge = 1.8, rl = 0.42, ov = 0.08, cols = [COMPANY, OCHRE_CANVAS];
  // the walls (the front one opens at the door)
  const sides = [[[-hx, hz], [hx, hz]], [[hx, hz], [hx, -hz]], [[hx, -hz], [-hx, -hz]], [[-hx, -hz], [-hx, hz]]];
  sides.forEach(([a, b], s) => {
    if (s === 0) { panel(g, [-hx, 0, hz], [-0.25, 0, hz], [-0.25, eave, hz], [-hx, eave, hz], 4, cols, 120, { rot: 0.25 }); panel(g, [0.25, 0, hz], [hx, 0, hz], [hx, eave, hz], [0.25, eave, hz], 4, [cols[1], cols[0]], 124, { rot: 0.25 }); g.in(M(-0.25, 0, hz), () => panel(g, [0, eave, 0], [0.5, eave, 0], [0.5, eave - 0.18, 0], [0, eave - 0.18, 0], 2, cols, 128, { rot: 0.25 })); }
    else panel(g, [a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], eave, b[1]], [a[0], eave, a[1]], s % 2 ? 6 : 8, cols, 130 + s * 7, { rot: 0.25 });
  });
  g.surf(K_PLAIN, 1); g.flat([[-0.25, 0.005, hz - 0.02], [0.25, 0.005, hz - 0.02], [0.25, eave - 0.18, hz - 0.02], [-0.25, eave - 0.18, hz - 0.02]], VOID);
  for (const s of [-1, 1]) { g.surf(K_CLOTH, 0.9); g.flat([[s * 0.25, eave - 0.18, hz + 0.01], [s * 0.25, 0.02, hz + 0.01], [s * 0.5, 0.05, hz + 0.06]], mul(OCHRE_CANVAS, 0.75)); rope(g, [[s * 0.25, 0.42, hz + 0.02], [s * 0.42, 0.4, hz + 0.05]], 0.008, rgb(0xb89c68), 3); }
  // the roof: two long faces and two hipped ends
  const E = (x, z) => [x, eave, z], Rg = (x) => [x, ridge, 0];
  panel(g, E(-hx - ov, hz + ov), E(hx + ov, hz + ov), Rg(rl), Rg(-rl), 10, cols, 140, { nv: 3, sag: 0.03, rot: 0.25 });
  panel(g, E(hx + ov, -hz - ov), E(-hx - ov, -hz - ov), Rg(-rl), Rg(rl), 10, cols, 150, { nv: 3, sag: 0.03, rot: 0.25 });
  panel(g, E(hx + ov, hz + ov), E(hx + ov, -hz - ov), Rg(rl), Rg(rl), 8, cols, 160, { nv: 3, rot: 0.25 });
  panel(g, E(-hx - ov, -hz - ov), E(-hx - ov, hz + ov), Rg(-rl), Rg(-rl), 8, cols, 170, { nv: 3, rot: 0.25 });
  for (const [a, b, n] of [[E(-hx - ov, hz + ov), E(hx + ov, hz + ov), 12], [E(hx + ov, -hz - ov), E(-hx - ov, -hz - ov), 12], [E(hx + ov, hz + ov), E(hx + ov, -hz - ov), 9], [E(-hx - ov, -hz - ov), E(-hx - ov, hz + ov), 9]]) valanceLine(g, [a[0], a[1] + 0.005, a[2]], [b[0], b[1] + 0.005, b[2]], n, 0.13, [cols[1], cols[0]], 180 + n);
  // poles through the ridge ends, with knobs and pennants; guy ropes to pegs
  for (const s of [-1, 1]) { g.surf(K_WOOD, 0.85); g.in(M(s * rl, 0, 0), () => g.cyl(0.04, 0.035, ridge + 0.4, 6, WOOD_D)); g.in(M(s * rl, ridge + 0.25, 0), () => pennon(g, 0.35, 0.5, s > 0 ? COMPANY : OCHRE_CANVAS, s > 0 ? OCHRE_CANVAS : COMPANY, { knob: GOLD })); }
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const ex = x * (hx + ov), ez = z * (hz + ov), gx = x * 1.42, gz = z * 1.38; rope(g, [[ex, eave, ez], [(ex + gx) / 2, eave * 0.45, (ez + gz) / 2], [gx, 0.04, gz]], 0.007, rgb(0xb89c68), 3); g.surf(K_WOOD, 0.9); g.in(M(gx, 0.04, gz), () => g.cbox(0.035, 0.1, 0.035, 0.005, WOOD_L)); }
  // a heater shield of the company over the door, a chest and a stool by it
  g.in(M(0, eave + 0.22, hz + ov + 0.06, -20, 0, 0), () => heater(g, 0.55, COMPANY, OCHRE_CANVAS, { boss: GOLD }));
  g.in(M(0.75, 0.0, hz + 0.34, 0, 10, 0), () => chest(g, 0.36, 0.26, 0.24, 190));
  g.in(M(-0.7, 0, hz + 0.3), () => { g.surf(K_WOOD, 0.85); g.in(M(0, 0.22, 0), () => g.cyl(0.13, 0.13, 0.04, 8, woodTint(WOOD_L, 1), true, true)); for (let i = 0; i < 3; i++) { const a = i * 2.09; g.beamTo([Math.cos(a) * 0.1, 0.22, Math.sin(a) * 0.1], [Math.cos(a) * 0.14, 0, Math.sin(a) * 0.14], 0.025, 0.025, 0.005, WOOD); } });
}

/** camp hut, 2 x 2: hide panels round a frame, a smoke-hole roof bristling with poles, a plank door toward +Z */
function mercYurt(g) {
  const R = 0.72, wh = 0.55, pk = 1.32, n = 10, hides = [HIDE, mul(HIDE, 0.82), mix(HIDE, OCHRE, 0.25)];
  const a0 = Math.PI / 2 - Math.PI / n;
  drum(g, n, (v) => [R * (1 + 0.04 * Math.sin(v * Math.PI)), v * wh], hides, 201, { a0, nv: 3, sag: -0.03, col: (c, i) => (x, y, z, nx, ny, nz, u, v) => hideCol(c, 201 + i, 0.4)(x, y, z, nx, ny, nz, u * 0.4, v), skip: (i) => i === 0 });
  drum(g, n, (v) => [R * 1.12 * (1 - v * 0.88), wh + 0.02 + (pk - wh) * v], hides, 211, { a0: a0 + 0.2, nv: 4, sag: 0.05, col: (c, i) => hideCol(mul(c, 0.85), 211 + i, 0.4) });
  for (const y of [0.16, 0.44]) g.in(M(0, y, 0), () => lashing(g, R * (1 + 0.04 * Math.sin((y / wh) * Math.PI)), 1, 0.014));
  // poles through the smoke hole
  for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; logTo(g, [Math.cos(a) * 0.1, pk - 0.08, Math.sin(a) * 0.1], [Math.cos(a) * 0.22, pk + 0.32 + 0.06 * hash1(i, 3), Math.sin(a) * 0.22], 0.025, 0.018, 220 + i, { seg: 5, vseg: 2 }); }
  // the door: a plank leaf in a frame on the open stripe
  const dz = R + 0.01;
  g.surf(K_PLAIN, 1); g.flat([[-0.24, 0.0, dz - 0.04], [0.24, 0, dz - 0.04], [0.24, wh, dz - 0.04], [-0.24, wh, dz - 0.04]], VOID);
  g.in(M(-0.16, 0, dz), () => plankWall(g, 0.32, 0.5, [WOOD_L, WOOD], 225, { pw: 0.1 }));
  g.surf(K_WOOD, 0.9); for (const s of [-1, 1]) g.in(M(s * 0.2, 0.3, dz), () => g.cbox(0.05, 0.6, 0.05, 0.008, WOOD_D));
  g.in(M(0, 0.62, dz + 0.02), () => g.cbox(0.5, 0.05, 0.05, 0.008, WOOD_D));
  g.in(M(0, 0.66, dz + 0.04), () => skull(g, 0.7, true));
  // a drying rack with a skin on it
  g.surf(K_WOOD, 0.9);
  g.in(M(-0.74, 0, 0.56, 0, -48, 0), () => {
  for (const x of [-0.22, 0.22]) g.beamTo([x, 0, 0], [x + 0.02, 0.75, 0.02], 0.035, 0.035, 0.006, woodTint(WOOD, x));
  g.beamTo([-0.26, 0.72, 0.02], [0.26, 0.72, 0.02], 0.03, 0.03, 0.006, woodTint(WOOD, 4));
  g.in(M(0, 0.7, 0.04), () => rag(g, 0.38, 0.5, mix(HIDE, OCHRE, 0.4), 7, 0.3));
  });
}

/** company banner, 1 x 1: a tall pole with a crossbar and a long banner bearing the company's device, on a cairn */
function mercBanner(g) {
  const rnd = rng(231);
  for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU, r = 0.22 + 0.06 * rnd(); g.in(M(Math.cos(a) * r, 0.04, Math.sin(a) * r), () => pebble(g, 0.11 + 0.05 * rnd(), 232 + i, rgb(0x7a766c))); }
  g.in(M(0, 0.16, 0), () => pebble(g, 0.14, 239, rgb(0x6a665c)));
  g.surf(K_WOOD, 0.85); g.cyl(0.045, 0.035, 2.75, 7, woodTint(WOOD_D, 1));
  g.surf(K_PLAIN, 0.4, 0.85); g.in(M(0, 2.75, 0), () => g.lathe([[0.04, 0], [0.05, 0.03], [0.012, 0.22], [0, 0.24]], 6, [0.3, 0.3, 0.32]));
  g.surf(K_WOOD, 0.85); g.in(M(0, 2.42, 0.05), () => g.cbox(0.78, 0.05, 0.05, 0.008, woodTint(WOOD_D, 2)));
  g.surf(K_CLOTH, 0.9);
  for (const s of [-1, 1]) g.in(M(s * 0.39, 2.38, 0.05), () => { rope(g, [[0, 0, 0], [0, -0.12, 0]], 0.006, YEL, 3); g.in(M(0, -0.2, 0), () => g.cyl(0.03, 0.005, 0.1, 5, YEL)); });
  // the banner: swallow-tailed, bordered, a device of crossed blades and a ring
  g.in(M(0, 2.4, 0.08), () => {
    g.sheet(nq(8), nq(10), (u, v) => { const fork = v > 0.8 ? (1 - Math.abs(u - 0.5) * 2) * (v - 0.8) / 0.2 * 0.2 : 0; return [(u - 0.5) * 0.62, -v * 1.2 + fork * 1.2, 0.02 + 0.04 * Math.sin(u * 5 + v * 4) * v]; },
      (x, y, z, nx, ny, nz, u, v) => rotten(Math.abs(u - 0.5) > 0.4 || v < 0.06 ? OCHRE_CANVAS : COMPANY, x, y + 1, z, 240, 0.25));
    g.surf(K_PLAIN, 0.7);
    for (const s of [-1, 1]) g.in(M(0, -0.48, 0.05, 0, 0, 40 * s), () => g.flat([[-0.018, -0.24, 0], [0.018, -0.24, 0], [0.018, 0.2, 0], [0, 0.25, 0], [-0.018, 0.2, 0]], CREAM));
    g.in(M(0, -0.48, 0.055), () => g.add(new THREE.RingGeometry(0.1, 0.13, nq(14)), GOLD));
  });
  // spears and a shield leaning on the cairn
  spear(g, [0.3, 0, 0.22], [0.08, 1.3, 0.05], 3);
  g.in(M(-0.12, 0.25, 0.3, -18, -25, 0), () => roundShield(g, 0.2, rgb(0x6a4a30), COMPANY, 5));
}

/** band totem, 1 x 1: a carved log, its faces daubed red, a horned skull on top, trophies on a cross-arm */
function mercTotem(g) {
  const H = 2.7, rnd = rng(251);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.4; g.in(M(Math.cos(a) * 0.3, 0.04, Math.sin(a) * 0.3), () => pebble(g, 0.1 + 0.05 * rnd(), 252 + i, rgb(0x6e665a))); }
  g.in(M(0, -0.05, 0), () => log(g, 0.21, 0.16, H, 253, { capT: true, amp: 0.06 }));
  // three carved faces up the front: brows, hollow eyes, a mouth, red paint
  for (let k = 0; k < 3; k++) {
    const y = 0.55 + k * 0.62, r = lerp(0.21, 0.16, y / H) + 0.005;
    g.in(M(0, y, r, 0, 0, 0, 1.3), () => {
      g.surf(K_WOOD, 0.9); g.in(M(0, 0.13, 0.01), () => g.cbox(0.26, 0.045, 0.05, 0.01, mul(WOOD_D, 0.9)));
      g.surf(K_PLAIN, 0.9); for (const s of [-1, 1]) g.in(M(s * 0.075, 0.06, 0.005), () => g.stud(0.04, VOID, 6, -0.4));
      g.flat([[-0.09, -0.1, 0.012], [0.09, -0.1, 0.012], [0.07, -0.05, 0.012], [-0.07, -0.05, 0.012]], VOID);
      g.surf(K_PLAIN, 0.8); for (const s of [-1, 1]) g.flat([[s * 0.13, -0.02, 0.012], [s * 0.15, 0.02, 0.012], [s * 0.1, 0.0, 0.016]], mul(RED, 0.85));
    });
  }
  // the horned skull crowning it
  g.in(M(0, H - 0.07, 0.02), () => { skull(g, 1.7, true); for (const s of [-1, 1]) horn(g, [[s * 0.09, 0.26, -0.01], [s * 0.28, 0.33, -0.05], [s * 0.36, 0.52, 0.0], [s * 0.3, 0.68, 0.06]], 0.05); });
  // a cross-arm hung with trophies
  g.surf(K_WOOD, 0.85); g.in(M(0, 2.05, 0.05), () => g.cbox(0.95, 0.07, 0.07, 0.012, woodTint(WOOD_D, 4)));
  for (const s of [-1, 1]) { const x = s * 0.4; rope(g, [[x, 2.02, 0.05], [x, 1.8, 0.06]], 0.006, rgb(0xb89c68), 3); g.in(M(x, 1.66, 0.06), () => skull(g, 0.6, true)); }
  g.in(M(0.2, 2.0, 0.1), () => rag(g, 0.16, 0.5, mul(RED, 0.7), 8, 0.6));
  chain(g, [[-0.2, 2.02, 0.09], [-0.24, 1.7, 0.1]], 0.04, mix(IRON, RUST, 0.5));
  g.in(M(0.0, 0.02, 0.4, 0, 30, 0), () => bone(g, [-0.2, 0.03, 0], [0.2, 0.04, 0.05], 0.025, 2));
}

/** camp bolt-thrower, 1 x 1: a trestle, a stock with its bow and string, a bolt laid ready, aimed toward +Z */
function campBallista(g) {
  const pv = [0, 0.62, -0.05];
  g.surf(K_WOOD, 0.88);
  for (const [x, z] of [[-0.36, 0.3], [0.36, 0.3], [0, -0.42]]) g.beamTo([x, 0, z], pv, 0.06, 0.06, 0.01, woodTint(WOOD, x + z));
  g.beamTo([-0.3, 0.2, 0.25], [0.3, 0.2, 0.25], 0.04, 0.04, 0.008, woodTint(WOOD, 7));
  g.surf(K_PLAIN, 0.5, 0.85); g.in(M(...pv), () => g.cbox(0.12, 0.08, 0.12, 0.012, IRON));
  g.in(M(0, pv[1] + 0.1, 0.05, -4, 0, 0), () => {
    g.surf(K_WOOD, 0.85);
    g.in(M(0, 0, 0, 0, 90, 0), () => g.beam(1.05, 0.09, 0.12, 0.012, woodTint(WOOD_L, 2), 3));
    // the arms: springy, swept back to the tips
    for (const s of [-1, 1]) {
      limb(g, [[s * 0.07, 0.02, 0.38], [s * 0.3, 0.02, 0.33], [s * 0.52, 0.02, 0.22]], [0.04, 0.032, 0.02], { nu: nq(6), nv: nq(6), col: (x, y, z) => woodTint(mul(WOOD_L, 0.9), s)(z, y, x), capB: true });
      g.surf(K_PLAIN, 0.8); g.in(M(s * 0.11, -0.08, 0.38), () => g.cyl(0.05, 0.05, 0.2, 7, (x, y, z) => mul(rgb(0xb89c68), 0.7 + 0.3 * Math.abs(Math.sin(y * 120)))));
      g.surf(K_PLAIN, 0.5, 0.85); g.in(M(s * 0.11, 0.13, 0.38), () => g.cyl(0.055, 0.055, 0.02, 7, IRON, false, true));
    }
    g.surf(K_PLAIN, 0.8); g.tube([[-0.52, 0.03, 0.22], [0, 0.05, -0.22], [0.52, 0.03, 0.22]], 0.006, 3, [0.75, 0.7, 0.6], false);
    // the bolt
    g.surf(K_WOOD, 0.8); g.in(M(0, 0.08, 0.08, 0, 90, 0), () => g.beam(0.66, 0.025, 0.025, 0.006, woodTint(WOOD_L, 9)));
    g.surf(K_PLAIN, 0.4, 0.85); g.in(M(0, 0.08, 0.41, 90, 0, 0), () => g.cyl(0.026, 0.001, 0.12, 4, [0.3, 0.3, 0.32]));
    g.surf(K_CLOTH, 0.8); for (const s of [-1, 1]) g.flat([[0, 0.08, -0.25], [0, 0.08, -0.12], [s * 0.05, 0.08, -0.26]], mul(RED, 0.8));
    // a windlass at the butt
    g.surf(K_WOOD, 0.85); g.in(M(-0.12, -0.02, -0.46, 0, 0, -90), () => g.cyl(0.035, 0.035, 0.24, 7, woodTint(WOOD, 3), true, true));
    for (const s of [-1, 1]) g.in(M(s * 0.14, -0.02, -0.46, 0, 0, 0), () => g.in(M(0, -0.08, 0), () => g.cbox(0.02, 0.16, 0.02, 0.004, WOOD_D)));
  });
  for (let i = 0; i < 3; i++) g.in(M(0.3, 0.02 + i * 0.03, -0.3 + i * 0.01, 0, 20 + i * 8, 0), () => { g.surf(K_WOOD, 0.8); g.in(M(0, 0.015, 0, 0, 90, 0), () => g.beam(0.62, 0.025, 0.025, 0.006, woodTint(WOOD_L, i))); });
}

/** pay table, 2 long (modelled along X): a trestle table with the coin counted out on it, scales, a ledger, chests under it */
function tributeTable(g) {
  const ty = 0.55, hx = 0.78, hz = 0.3;
  g.surf(K_WOOD, 0.85);
  for (let i = 0; i < 4; i++) g.in(M(0, ty, -hz + (i + 0.5) * (hz * 2 / 4)), () => g.cbox(hx * 2, 0.05, hz / 2 - 0.006, 0.006, woodTint(mul(WOOD_L, 0.85 + 0.3 * hash1(i, 3)), i)));
  for (const x of [-0.58, 0.58]) { for (const s of [-1, 1]) g.beamTo([x + s * 0.08, 0, -0.24 * s], [x - s * 0.02, ty - 0.03, 0.2 * s], 0.05, 0.05, 0.008, woodTint(WOOD, x + s)); g.beamTo([x, 0.3, -0.2], [x, 0.3, 0.2], 0.04, 0.04, 0.008, woodTint(WOOD, x)); }
  // a green cloth with a yellow fringe over the front
  g.in(M(0, ty + 0.026, hz), () => { g.surf(K_CLOTH, 0.9); g.sheet(nq(8), 2, (u, v) => [(u - 0.5) * hx * 2, -v * 0.18, 0.005 + 0.012 * Math.sin(u * 13) * v], (x, y) => mul(rgb(0x2e5a34), 0.75 + 0.3 * noise3(x * 8, y * 8, 1))); for (let i = 0; i < 12; i++) g.in(M(-hx + 0.06 + i * 0.13, -0.2, 0.01), () => g.cyl(0.01, 0.004, 0.05, 4, YEL)); });
  const t = ty + 0.025;
  // stacks of coin, a heap, an open ledger, a pair of scales, a cash chest
  g.surf(K_PLAIN, 0.3, 0.9, 0.06);
  for (let i = 0; i < 6; i++) g.in(M(-0.6 + i * 0.075, t, 0.12 - (i % 2) * 0.07), () => g.cyl(0.03, 0.03, 0.025 + 0.02 * ((i * 7) % 4), nq(8), mul(GOLD, 0.85 + 0.05 * i), false, true));
  g.in(M(-0.2, t, 0.04), () => goldPile(g, 0.16, 0.12, 0.07, 261, nq(10)));
  g.in(M(0.12, t + 0.005, 0.08, 0, -10, 0), () => { g.surf(K_PLAIN, 0.8); for (const s of [-1, 1]) g.in(M(s * 0.075, 0, 0, 0, 0, -s * 4), () => { g.flat([[-0.07, 0.01, -0.09], [0.07, 0.01, -0.09], [0.07, 0.01, 0.09], [-0.07, 0.01, 0.09]], mul(CREAM, 0.95)); g.in(M(0, 0.012, 0, -90, 0, 0), () => scrawl(g, 0.11, 0.13, 262 + s, INK, 5)); }); g.surf(K_PLAIN, 0.7); g.in(M(0, 0.003, 0), () => g.cbox(0.32, 0.012, 0.2, 0.003, mul(RED, 0.6))); });
  g.in(M(0.42, t, -0.08), () => { g.surf(K_PLAIN, 0.3, 0.9); g.cyl(0.05, 0.035, 0.03, 8, BRASS, false, true); g.cyl(0.012, 0.012, 0.3, 6, BRASS); g.in(M(0, 0.3, 0), () => g.cbox(0.34, 0.015, 0.015, 0.003, BRASS)); for (const s of [-1, 1]) { g.tube([[s * 0.16, 0.3, 0], [s * 0.16, 0.16 + s * 0.02, 0]], 0.003, 3, BRASS, false); g.in(M(s * 0.16, 0.15 + s * 0.02, 0), () => g.lathe([[0, -0.02], [0.05, -0.005], [0.06, 0.004]], 8, BRASS)); } });
  g.in(M(0.64, t, 0.02), () => chest(g, 0.2, 0.15, 0.11, 264, { open: true }));
  g.in(M(-0.42, t, -0.16), () => { g.surf(K_PLAIN, 0.4); g.cyl(0.025, 0.03, 0.05, 7, [0.08, 0.06, 0.05], false, true); g.surf(K_PLAIN, 0.8); g.tube([[0, 0.04, 0], [0.04, 0.2, -0.02]], 0.004, 3, CREAM, false); });
  // under and about it: chests, a sack, a stool behind, a lantern on a post
  g.in(M(-0.42, 0, -0.02), () => chest(g, 0.42, 0.3, 0.26, 265));
  g.in(M(0.32, 0, 0.04, 0, 12, 0), () => sack(g, 0.32, 266));
  g.in(M(0.05, 0, -0.42), () => { g.surf(K_WOOD, 0.85); g.in(M(0, 0.34, 0), () => g.cyl(0.13, 0.13, 0.04, 8, woodTint(WOOD_L, 1), true, true)); for (let i = 0; i < 3; i++) { const a = i * 2.09 + 0.3; g.beamTo([Math.cos(a) * 0.1, 0.34, Math.sin(a) * 0.1], [Math.cos(a) * 0.15, 0, Math.sin(a) * 0.15], 0.025, 0.025, 0.005, WOOD); } });
  g.surf(K_WOOD, 0.9); g.in(M(0.93, 0.6, -0.3), () => g.cbox(0.05, 1.2, 0.05, 0.008, woodTint(WOOD_D, 3)));
  g.in(M(0.88, 1.15, -0.3), () => g.cbox(0.16, 0.035, 0.035, 0.005, WOOD_D));
  g.in(M(0.82, 1.13, -0.3), () => lamp(g, 0.5, [1.0, 0.72, 0.3]));
}

// =====================================================================================================
// Beast lairs
// =====================================================================================================
/** a faceted boulder like the kit's, with a post(c, x, y, z, nx, ny, nz) colour pass taken in the caller's frame (offset o) */
function rockP(g, rx, ry, rz, seed, col, o, post, nu = 40) {
  nu = Math.max(8, Math.round(nq(nu) / 2) * 2);
  const rnd = rng(seed * 71 + 3), planes = [];
  for (let i = 0; i < 13; i++) { const a = rnd() * TAU, y = rnd() * 1.9 - 0.6, l = Math.hypot(1, y); planes.push([Math.cos(a) / l, y / l, Math.sin(a) / l, 0.66 + rnd() * 0.34]); }
  planes.push([0, 1, 0, 0.8 + rnd() * 0.15]);
  const tiltA = rnd() * TAU, tilt = 0.12 + rnd() * 0.22, beds = 7 + rnd() * 3;
  const bedOf = (x, y, z) => (y / ry) * beds + ((x / rx) * Math.cos(tiltA) + (z / rz) * Math.sin(tiltA)) * tilt * beds;
  const rad = (dx, dy, dz) => {
    let s = 0;
    for (const p of planes) { const d = dx * p[0] + dy * p[1] + dz * p[2]; if (d > 0.05) s += Math.pow(d / p[3], 26); }
    let r = Math.min(s > 0 ? Math.pow(s, -1 / 26) : 1.2, 1.2);
    const bed = bedOf(dx * r * rx, dy * r * ry, dz * r * rz), fr = ((bed % 1) + 1) % 1;
    r *= 1 - 0.1 * smooth(0, 0.12, fr) * (1 - smooth(0.12, 0.3, fr)) * hash1(Math.floor(bed), seed) + 0.06 * (fbm3(dx * 2.6 + seed, dy * 2.6, dz * 2.6, 3) - 0.5);
    return r;
  };
  g.surf(K_STONE, 0.96);
  g.in(M(o[0], o[1], o[2]), () => g.sheet(nu, nu / 2, (u, v) => {
    const a = u * TAU, b = lerp(Math.PI / 2, -0.44 * Math.PI, v), dx = Math.cos(a) * Math.cos(b), dy = Math.sin(b), dz = Math.sin(a) * Math.cos(b), r = rad(dx, dy, dz);
    return [dx * r * rx, Math.max(-0.14, dy * r * ry + ry * 0.34), dz * r * rz];
  }, (x, y, z, nx, ny, nz) => {
    const yy = y - ry * 0.34, band = hash1(Math.floor(bedOf(x, yy, z)), seed);
    const c = mul(col, (0.74 + 0.4 * band) * (0.84 + 0.3 * fbm3(x * 4, y * 4, z * 4 + seed, 2)) * (0.8 + 0.2 * smooth(-0.3, 0.6, ny)));
    return post ? post(c, x + o[0], y + o[1], z + o[2], nx, ny, nz) : c;
  }, true));
  g.glow = 0;
}
const MOUTH = { z: 0.86, w: 0.46, h: 0.78 };
/** how far inside the cave mouth's shadow a point lies (0 outside, 1 deep in) */
const inMouth = (x, y, z) => (z < 0.05 ? 0 : smooth(1.05, 0.75, Math.hypot(x / (MOUTH.w + 0.08), Math.max(0, y) / (MOUTH.h + 0.06))));
/** the lair kinds: rock and ground colours, and what dresses each */
const LAIR_LOOKS = {
  temperate: { rock: rgb(0x7c7a70), ground: rgb(0x4a4232), moss: 0.7 },
  snow: { rock: rgb(0x6c7480), ground: rgb(0xd8dee6), moss: 0, snow: true },
  swamp: { rock: rgb(0x4a4a30), ground: rgb(0x3a3a22), moss: 1, mud: true },
  jungle: { rock: rgb(0x5e5a48), ground: rgb(0x3a3220), moss: 1, tree: true },
  desert: { rock: rgb(0xc08a58), ground: rgb(0xc8a46a), moss: 0, sand: true },
  volcanic: { rock: rgb(0x3a3434), ground: rgb(0x2a2424), moss: 0, lava: true },
};
/** the colour pass every lair rock gets: moss, snow or embers on top, and the mouth's shadow */
function lairPost(L, g) {
  return (c, x, y, z, nx, ny, nz) => {
    let k = c;
    if (L.moss && ny > 0.25) k = mix(k, [0.13, 0.2, 0.055], L.moss * smooth(0.4, 0.62, noise3(x * 2.1 + 9, y * 2, z * 2.1)) * smooth(0.25, 0.7, ny));
    if (L.snow && ny > 0.55) k = mix(k, [0.86, 0.9, 0.95], smooth(0.62, 0.85, ny + 0.25 * (noise3(x * 3, y * 3, z * 3) - 0.5)));
    if (L.sand && ny > 0.55 && y < 0.6) k = mix(k, L.ground, smooth(0.55, 0.8, ny));
    g.glow = 0;
    if (L.lava) { const cr = smooth(0.93, 0.985, 1 - Math.abs(noise3(x * 3.3, y * 3.3, z * 3.3) - 0.5) * 2) * smooth(1.6, 0.6, y); if (cr > 0.05) { g.glow = 1.2 * cr; k = mix(k, [1.0, 0.3, 0.03], cr); } }
    const m = inMouth(x, y, z);
    if (m > 0) { g.glow *= 1 - m; k = mix(k, VOID, m * 0.94); }
    return k;
  };
}
/** the hollow behind the cave mouth: a dark half-shell seen from inside, with a floor */
function caveHollow(g, depth = 0.62) {
  g.surf(K_PLAIN, 1);
  g.sheet(nq(14), nq(7), (u, v) => { const a = lerp(0, Math.PI, u), b = v * Math.PI / 2; return [Math.cos(a) * Math.cos(b) * MOUTH.w * 1.05, Math.sin(a) * Math.cos(b) * MOUTH.h * 1.05 - 0.02, MOUTH.z - Math.sin(b) * depth]; },
    (x, y, z) => mul(VOID, 0.6 + 2.0 * smooth(MOUTH.z - 0.2, MOUTH.z, z)), false, true);
  g.flat([[-MOUTH.w, 0.012, MOUTH.z], [MOUTH.w, 0.012, MOUTH.z], [MOUTH.w * 0.6, 0.012, MOUTH.z - depth], [-MOUTH.w * 0.6, 0.012, MOUTH.z - depth]], [mul(VOID, 2.5), mul(VOID, 2.5), VOID, VOID]);
}
/** a beast lair, 3 x 3: a den mound in the look of its biome, the cave mouth toward +Z with stolen crates inside it */
function beastLair(g, biome) {
  const L = LAIR_LOOKS[biome] || LAIR_LOOKS.temperate, post = lairPost(L, g), seed = 300 + Object.keys(LAIR_LOOKS).indexOf(biome) * 17;
  pad(g, 3.0, 3.0, L.mud ? 0.1 : 0.14, (x, y, z) => mul(L.ground, 0.75 + 0.4 * fbm3(x * 3 + seed, y * 6, z * 3, 3)), seed, { inset: 0.06 });
  caveHollow(g);
  if (L.tree) {
    // a giant hollow stump: buttress roots, a split crown, vines
    g.surf(K_WOOD, 0.95);
    const bark = rgb(0x5a4632);
    g.in(M(0, 0, -0.32), () => g.sheet(nq(28), nq(10), (u, v) => {
      const a = u * TAU, y = v * 2.1, r = (1.0 - 0.22 * v) * (1 + 0.1 * noise3(Math.cos(a) * 2 + seed, y * 1.4, Math.sin(a) * 2) + 0.06 * Math.abs(Math.sin(a * 5 + y)) + (v > 0.9 ? -0.25 * (v - 0.9) * 10 * hash1(Math.round(u * 9), seed) : 0));
      return [Math.cos(a) * r, y + (v > 0.92 ? 0.25 * hash1(Math.round(u * 7), seed + 1) : 0), Math.sin(a) * r];
    }, (x, y, z, nx, ny, nz) => { let c = mul(bark, 0.62 + 0.6 * noise3(x * 9 + seed, y * 1.6, z * 9)); if (ny > 0.3) c = mix(c, [0.13, 0.22, 0.06], 0.7 * smooth(0.3, 0.6, ny)); const m = inMouth(x, y, z - 0.32); return mix(c, VOID, m * 0.94); }, true));
    for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + 0.25; if (Math.abs(Math.sin(a) - 1) < 0.25) continue; const c = Math.cos(a), s = Math.sin(a); limb(g, [[c * 0.75, 0.75, s * 0.75 - 0.32], [c * 1.1, 0.35, s * 1.05 - 0.32], [c * 1.4, 0.04, s * 1.3 - 0.32]].map(([x, y, z]) => [clamp(x, -1.45, 1.45), y, clamp(z, -1.45, 1.45)]), [0.26, 0.17, 0.07], { nu: nq(8), nv: nq(8), amp: 0.1, seed: i, col: (x, y, z) => mul(bark, 0.6 + 0.5 * noise3(x * 9, y * 9, z * 9 + i)) }); }
    for (const s of [-1, 1]) limb(g, [[s * 0.6, 0.0, 0.78], [s * 0.58, 0.55, 0.72], [s * 0.3, 1.0, 0.62]], [0.22, 0.2, 0.14], { nu: nq(8), nv: nq(8), amp: 0.1, seed: 5 + s, col: (x, y, z) => mul(bark, 0.6 + 0.5 * noise3(x * 9, y * 9, z * 9)) });
    g.in(M(0.2, 0.25, 0.68), () => creeper(g, 0.8, 1.5, seed, { n: 3, leaves: 10 }));
    g.surf(K_LEAF, 0.8);
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.3 + 0.45 * hash1(i, 7); g.in(M(Math.cos(a) * r, 2.1 + 0.15 * hash1(i, 3), Math.sin(a) * r - 0.32, 0, i * 40, 0), () => g.add(new THREE.IcosahedronGeometry(0.24 + 0.1 * hash1(i, 5), 1).scale(1.3, 0.45, 1), (x, y, z) => mul([0.09, 0.22, 0.06], 0.6 + 0.6 * noise3(x * 9 + i, y * 9, z * 9)))); }
    for (let k = 0; k < 6; k++) { const a = k * 1.05 + 0.3; g.in(M(Math.cos(a) * 0.95, 2.05, Math.sin(a) * 0.9 - 0.32), () => creeper(g, 0.2, -0.9 - 0.4 * hash1(k, 2), seed + k, { n: 1, leaves: 5 })); }
  } else {
    // the den: a great rock behind, two cheek rocks and a lintel framing the mouth
    rockP(g, 1.3, L.mud ? 0.95 : 1.25, 1.0, seed, L.rock, [0, 0, -0.38], post, 44);
    for (const s of [-1, 1]) rockP(g, 0.5, 0.62, 0.48, seed + 2 + s, L.rock, [s * (MOUTH.w + 0.42), 0, 0.72], post, 26);
    rockP(g, 0.86, 0.28, 0.42, seed + 5, L.rock, [0, MOUTH.h + 0.1, 0.62], post, 28);
    for (const [x, z, r] of [[-1.2, -1.0, 0.3], [1.15, -0.95, 0.36], [1.2, 0.95, 0.22]]) rockP(g, r, r * 0.8, r, seed + 9 + x, L.rock, [x, 0, z], post, 18);
  }
  // the stolen hoard just inside the mouth
  g.in(M(-0.17, 0.0, MOUTH.z - 0.18, 0, 14, 0), () => crate(g, 0.3, seed + 1, WOOD_L, { mark: [0.7, 0.62, 0.3] }));
  g.in(M(0.2, 0.0, MOUTH.z - 0.08, 0, -24, 0), () => crate(g, 0.26, seed + 2, WOOD_L));
  g.in(M(-0.12, 0.3, MOUTH.z - 0.2, 0, 40, 8), () => crate(g, 0.2, seed + 3, WOOD_L));
  g.in(M(0.26, 0.0, MOUTH.z + 0.2, 0, 60, 0), () => sack(g, 0.24, seed + 4));
  g.in(M(0.02, 0.01, MOUTH.z + 0.3, 0, 0, 0), () => goldPile(g, 0.18, 0.12, 0.05, seed + 5, nq(8)));
  g.in(M(-0.38, 0.0, MOUTH.z + 0.25, 0, 0, 0), () => { g.surf(K_WOOD, 0.9); g.in(M(0, 0.03, 0, 0, 30, 70), () => g.cbox(0.26, 0.02, 0.2, 0.004, woodTint(WOOD_L, 7))); g.in(M(0.12, 0.02, 0.08, 0, -20, 0), () => g.cbox(0.24, 0.02, 0.05, 0.004, woodTint(WOOD_L, 8))); });
  // the leavings at the door
  bone(g, [-0.7, 0.04, 1.2], [-0.32, 0.05, 1.02], 0.028, seed);
  bone(g, [0.5, 0.04, 1.28], [0.75, 0.05, 0.96], 0.025, seed + 1);
  g.in(M(0.56, 0.01, 1.12, 0, -30, 0), () => skull(g, 0.75, true));
  // the biome's own dressing
  if (L.snow) {
    g.surf(K_PLAIN, 0.2, 0.1, 0.05);
    const rnd = rng(seed);
    for (let i = 0; i < 9; i++) { const x = -0.7 + i * 0.17 + (rnd() - 0.5) * 0.05, l = 0.12 + 0.22 * rnd(); g.in(M(x, MOUTH.h + 0.08, 0.86 + 0.08 * Math.sin(i * 1.7), 180, 0, 0), () => g.cyl(0.03, 0.002, l, 5, [0.72, 0.85, 0.95])); }
    for (const [x, z, r] of [[-1.0, 0.9, 0.5], [0.9, -1.1, 0.6]]) g.in(M(x, 0, z), () => g.add(new THREE.SphereGeometry(r, nq(10), nq(5), 0, TAU, 0, Math.PI / 2).scale(1, 0.32, 0.8), [0.86, 0.9, 0.95]));
  }
  if (L.mud) {
    const rnd = rng(seed + 1);
    g.in(M(-0.9, 0.01, 0.7), () => pool(g, 0.42, [[0.2, 0.26, 0.12], [0.12, 0.16, 0.08], [0.06, 0.08, 0.04]], seed, 0));
    g.surf(K_LEAF, 0.85);
    for (let i = 0; i < 22; i++) { const a = rnd() * TAU, r = 1.0 + rnd() * 0.38, x = clamp(Math.cos(a) * r, -1.4, 1.4), z = clamp(Math.sin(a) * r, -1.4, 1.4); if (z > 0.6 && Math.abs(x) < 0.7) continue; g.tube([[x, 0, z], [x + (rnd() - 0.5) * 0.12, 0.3 + rnd() * 0.3, z + (rnd() - 0.5) * 0.12]], [0.014, 0.004], 3, mix([0.3, 0.36, 0.14], [0.5, 0.44, 0.24], rnd()), false); }
    // webs strung across the mouth's corners, and moss hanging off the lintel
    g.surf(K_PLAIN, 0.8, 0, 0.1);
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) g.tube([[s * (MOUTH.w + 0.15), 0.25 + k * 0.15, MOUTH.z + 0.02], [s * (MOUTH.w - 0.1 - k * 0.04), 0.72, MOUTH.z + 0.04], [s * 0.1, MOUTH.h + 0.05, MOUTH.z + 0.03]], 0.004, 3, [0.82, 0.82, 0.76], false);
    for (let k = 0; k < 4; k++) g.in(M(-0.45 + k * 0.3, MOUTH.h + 0.05, MOUTH.z + 0.03), () => rag(g, 0.1, 0.25 + 0.1 * (k % 2), [0.2, 0.3, 0.1], k, 0.8));
  }
  if (L.sand) {
    g.in(M(0.4, 1.5, -0.4, -20, 20, 0), () => { skull(g, 2.0, true); for (const s of [-1, 1]) horn(g, [[s * 0.1, 0.3, 0], [s * 0.35, 0.35, -0.08], [s * 0.5, 0.55, -0.04], [s * 0.45, 0.72, 0.05]], 0.06, BONE); });
    for (const [x, z] of [[-1.05, 0.95], [1.1, 0.55]]) { g.surf(K_WOOD, 0.9); const rnd = rng(seed + x * 10); for (let i = 0; i < 6; i++) { const a = rnd() * TAU; g.tube([[x, 0.02, z], [x + Math.cos(a) * 0.12, 0.16, z + Math.sin(a) * 0.12], [x + Math.cos(a) * 0.22, 0.3 * rnd() + 0.12, z + Math.sin(a) * 0.22]], [0.012, 0.008, 0.002], 3, [0.4, 0.32, 0.2], false); } }
  }
  if (L.lava) {
    g.in(M(1.0, 0.012, 0.75), () => pool(g, 0.38, FIRE_HOT, seed, 1.3));
    g.in(M(-0.95, 0.012, 1.0), () => pool(g, 0.22, FIRE_HOT, seed + 1, 1.2));
  }
  if (biome === 'temperate' || !LAIR_LOOKS[biome]) {
    // a fallen tree half across the den, and ferns
    logTo(g, [-1.35, 0.12, -1.15], [0.2, 0.5, -1.3], 0.12, 0.08, seed, { capB: true });
    g.surf(K_LEAF, 0.8);
    for (const [x, z] of [[1.15, 0.9], [-1.05, 0.45], [1.3, -0.3]]) for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; g.in(M(x, 0.02, z, 0, -a / DEG, 0), () => g.sheet(4, 1, (u, v) => [u * 0.28, Math.sin(u * 2.4) * 0.16, (v - 0.5) * 0.08 * (1 - u)], [0.2, 0.36, 0.12])); }
  }
}

/** gnawed bones, 2 x 2: a trampled patch strewn with bones and skulls, a ribcage, one great horned skull */
function lairBones(g) {
  pad(g, 1.9, 1.9, 0.05, DIRT, 401, { inset: 0.06 });
  const rnd = rng(402);
  for (let i = 0; i < 8; i++) {
    const a = rnd() * TAU, r = 0.25 + rnd() * 0.6, x = Math.cos(a) * r, z = Math.sin(a) * r, d = rnd() * TAU, l = 0.18 + rnd() * 0.22;
    bone(g, [x - Math.cos(d) * l / 2, 0.06 + 0.04 * rnd(), z - Math.sin(d) * l / 2], [x + Math.cos(d) * l / 2, 0.05 + 0.05 * rnd(), z + Math.sin(d) * l / 2], 0.018 + 0.01 * rnd(), i);
  }
  // a ribcage arched over its spine
  const sx = -0.2, sz = -0.25;
  bone(g, [sx - 0.45, 0.07, sz], [sx + 0.45, 0.09, sz + 0.05], 0.03, 9);
  for (let k = 0; k < 5; k++) for (const s of [-1, 1]) { const x = sx - 0.3 + k * 0.15; rib(g, [x, 0.09, sz + s * 0.03], [x + 0.04, 0.05, sz + s * 0.38], [0, 0.2 - k * 0.02, s * 0.05], 0.018, k + s); }
  // skulls, and the great horned one
  for (const [x, z, r] of [[0.45, 0.35, 20], [-0.5, 0.45, -40], [0.65, -0.3, 80]]) g.in(M(x, 0.03, z, 0, r, 0), () => skull(g, 0.8, true));
  g.in(M(0.2, 0.0, 0.6, -12, -20, 0), () => { skull(g, 1.9, true); for (const s of [-1, 1]) horn(g, [[s * 0.1, 0.28, 0], [s * 0.32, 0.3, -0.06], [s * 0.44, 0.45, -0.02], [s * 0.4, 0.6, 0.06]], 0.05); });
  for (let i = 0; i < 5; i++) g.in(M((rnd() - 0.5) * 1.6, 0.02, (rnd() - 0.5) * 1.6), () => pebble(g, 0.05 + 0.04 * rnd(), 410 + i, rgb(0x6e665a)));
}

// =====================================================================================================
// The carnival of rot: the plague carnival's own pieces (not the other camps') are stained, faded, mouldy, rusted and
// slimed. A colour pass at weather time (no triangles) and a little dressing: slime drips, pustule-bulbs, bile pools.
// =====================================================================================================
const ROT_KEYS = new Set(['strongbox', 'cageWagon', 'bigTop', 'circusTent', 'sideshowBooth', 'ticketBooth', 'wheelFrame', 'wheel', 'gondola', 'strengthBell', 'balloonMoor', 'balloon', 'jesterCannon']);
const ROT_BARE = new Set(['wheel', 'gondola', 'balloon']);   // moving parts: colour rot only, nothing hanging off them
const R_GRIME = [0.05, 0.038, 0.018], R_MOULD = [0.1, 0.16, 0.025], R_BILE = [0.2, 0.3, 0.02], R_RUST = [0.2, 0.065, 0.025], R_RUST2 = [0.08, 0.03, 0.015], R_DAMP = [0.05, 0.07, 0.015];
/** one vertex of the carnival gone to rot (linear rgb in, linear rgb out) */
function plagueRot(r, g, b, x, y, z, ny, kind, metal) {
  let c = [r, g, b];
  const lum = (r + g + b) / 3;
  c = mix(c, [lum, lum, lum], 0.28);                                   // faded paint and canvas
  c = [c[0] * 0.97, c[1] * 0.93, c[2] * 0.74];                         // yellowed with age
  if (metal > 0.4) { const n = fbm3(x * 9 + 2, y * 9, z * 9, 2); c = mix(c, n > 0.55 ? R_RUST : R_RUST2, smooth(0.3, 0.6, n) * 0.85); }
  const st = fbm3(x * 2.4 + 11, y * 2.4, z * 2.4 + 3, 3);
  c = mix(c, R_GRIME, smooth(0.56, 0.74, st) * 0.65);                  // grime stains
  const mo = noise3(x * 4.3 + 3, y * 4.3 + 7, z * 4.3);
  c = mix(c, mo > 0.84 ? R_BILE : R_MOULD, smooth(0.7, 0.84, mo) * 0.75); // mould and bile blooms
  const dr = noise3(x * 17 + 1, y * 0.9, z * 17 + 4);
  c = mix(c, R_DAMP, smooth(0.66, 0.85, dr) * 0.7);                    // slime streaks running down
  const damp = smooth(0.75, 0.0, y) * (0.5 + 0.5 * noise3(x * 3 + 5, 1.3, z * 3));
  c = mix(c, R_DAMP, damp * 0.6);                                     // rot creeping up from the ground
  if (kind === K_CLOTH && cells3(x * 9, y * 9, z * 9) < 0.12) c = [0.02, 0.015, 0.012];   // moth-holes and rips
  return c;
}
/** slime drips under the eaves, pustule-bulbs on the high places, a glowing bile pool or two at the foot */
function rotDress(g, key) {
  const rnd = rng(Array.from(key).reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) | 0, 7)), P = g.P, Nn = g.N, n = g.n;
  if (!n) return;
  let y1 = 0, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < n; i++) { y1 = Math.max(y1, P[i * 3 + 1]); x0 = Math.min(x0, P[i * 3]); x1 = Math.max(x1, P[i * 3]); z0 = Math.min(z0, P[i * 3 + 2]); z1 = Math.max(z1, P[i * 3 + 2]); }
  const pick = (test, k) => { const out = []; for (let t = 0; t < k * 60 && out.length < k; t++) { const i = Math.floor(rnd() * n); if (test(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], Nn[i * 3 + 1])) out.push([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]); } return out; };
  const slime = rgb(0x9ab83a), slimeD = rgb(0x5a7a1a), pus = rgb(0xd8c850), boilC = rgb(0x8a3a28);
  g.surf(K_PLAIN, 0.15, 0, 0.15);
  for (const [x, y, z] of pick((x, y, z, ny) => ny < -0.4 && y > 0.3, nq(14))) {
    const L = 0.05 + rnd() * 0.12;
    g.tube([[x, y, z], [x + 0.003, y - L * 0.6, z], [x, y - L, z]], [0.012, 0.007, 0.01], 5, (xx, yy, zz, nx, nny, nz, t) => mix(slime, slimeD, t));
  }
  g.surf(K_PLAIN, 0.3, 0, 0);
  for (const [x, y, z] of pick((x, y, z, ny) => ny > 0.5 && y > y1 * 0.35, nq(10))) {
    const r = 0.018 + rnd() * 0.022;
    g.in(M(x, y - r * 0.3, z), () => { g.lathe([[0.001, 0], [r * 1.5, 0.002], [r * 1.1, r * 0.5], [0.001, r * 0.6]], 7, boilC); g.surf(K_PLAIN, 0.1, 0, 0.9); g.lathe([[0.001, r * 0.2], [r * 0.85, r * 0.7], [r * 0.6, r * 1.4], [0.001, r * 1.7]], 7, pus); g.surf(K_PLAIN, 0.3, 0, 0); });
  }
  g.surf(K_PLAIN, 0.08, 0, 0.55);
  for (let k = 0; k < 2; k++) {
    const x = lerp(x0, x1, 0.2 + rnd() * 0.6), z = k ? z1 + 0.05 : lerp(z0, z1, rnd()), R = 0.12 + rnd() * 0.12;
    g.in(M(x, 0.006, z), () => g.lathe([[0.001, 0.004], [R * 0.7, 0.004], [R, 0.0], [R * 1.08, -0.004]], nq(12), (xx, yy, zz) => mix(R_BILE, slimeD, noise3(xx * 20, 0, zz * 20))));
  }
  g.surf(K_PLAIN, 0.9, 0, 0);
}

// =====================================================================================================
// exports
// =====================================================================================================
/** one geometry per key and detail preset; `turn` gives the quarter-turned copy (a long piece placed h > w) */
function geo(key, make, turn = false) {
  const g = geoOnce(`carnival:${key}`, () => { const a = new Geo(); a.plague = ROT_KEYS.has(key); make(a); if (a.plague && !ROT_BARE.has(key)) rotDress(a, key); return a.build(); });
  return turn ? geoOnce(`carnival:${key}|turned`, () => g.clone().rotateY(Math.PI / 2)) : g;
}
const NOW = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
/**
 * The root every piece is handed back in. Its own updateMatrixWorld poses any moving parts before the matrices are
 * worked out each frame, and (being an own property) tells factions.js restyle to leave the piece as it is.
 */
function piece(meshes, pose = null) {
  const root = new THREE.Group();
  for (const m of meshes) root.add(m);
  root.updateMatrixWorld = function (force) { if (pose) pose(NOW()); THREE.Object3D.prototype.updateMatrixWorld.call(this, force); };
  return root;
}
const one = (key, make) => () => piece([meshOf(geo(key, make))]);
const longPiece = (key, make) => (def, w, h) => piece([meshOf(geo(key, make, h > w))]);

function ferrisWheel() {
  const frame = meshOf(geo('wheelFrame', wheelFrame)), wheel = meshOf(geo('wheel', wheelGeo)), gGeo = geo('gondola', gondolaGeo);
  wheel.position.set(0, WHEEL.hub, 0);
  const cars = [];
  for (let k = 0; k < WHEEL.n; k++) cars.push(meshOf(gGeo));
  const pose = (t) => {
    const a = t * 0.16;
    wheel.rotation.z = a;
    cars.forEach((c, k) => { const b = a + (k / WHEEL.n) * TAU, r = WHEEL.R + 0.03; c.position.set(Math.cos(b) * r, WHEEL.hub + Math.sin(b) * r, 0); c.rotation.z = Math.sin(t * 1.1 + k * 1.7) * 0.06; });
  };
  pose(0);
  return piece([frame, wheel, ...cars], pose);
}
function hotAirBalloon() {
  const moor = meshOf(geo('balloonMoor', balloonMoor)), bal = meshOf(geo('balloon', balloonGeo)), [px, py, pz] = BALLOON.pivot;
  bal.position.set(px, py, pz);
  const pose = (t) => { bal.rotation.x = Math.sin(t * 0.55) * 0.05; bal.rotation.z = Math.sin(t * 0.41 + 1.3) * 0.065; bal.position.y = py + Math.sin(t * 0.9) * 0.025; };
  pose(0);
  return piece([moor, bal], pose);
}
/** which lair look a placement takes: its biome (landView passes it), or the preview's opts={"biome":...} */
function lairBiome(place) {
  let b = place && place.biome;
  if (!b && typeof location !== 'undefined') { try { b = JSON.parse(new URLSearchParams(location.search).get('opts') || '{}').biome; } catch (err) { b = null; } }
  return LAIR_LOOKS[b] ? b : 'temperate';
}

export const structures = {
  /** the carnival's hoard, 3 x 3: an iron-bound treasure wagon heaped with the Supply, tongue toward -X */
  carnivalStrongbox: one('strongbox', strongbox),
  /** caged wagon, 3 x 1 (or 1 x 3): van and cage on four wheels, tongue toward +X */
  cageWagon: longPiece('cageWagon', cageWagon),
  /** the big top, 3 x 3: three striped peaks, door and sign toward +Z */
  bigTop: one('bigTop', bigTop),
  /** circus tent, 2 x 2, door toward +Z */
  circusTent: one('circusTent', circusTent),
  /** sideshow booth, 2 x 1, open toward +Z */
  sideshowBooth: longPiece('sideshowBooth', sideshowBooth),
  /** ticket booth, 2 x 1: the carnival's tribute spot, window toward +Z */
  ticketBooth: longPiece('ticketBooth', ticketBooth),
  /** the wheel of wonders, 2 x 2: turns slowly in the XY plane, its cars hanging level */
  ferrisWheel: () => ferrisWheel(),
  /** strength-test bell, 1 x 1, facing +Z */
  strengthBell: one('strengthBell', strengthBell),
  /** the carnival balloon, 2 x 2: moored, swaying on its tether */
  hotAirBalloon: () => hotAirBalloon(),
  /** jester cannon, 1 x 1, cocked toward +Z */
  jesterCannon: one('jesterCannon', jesterCannon),
  /** a mercenary company's hoard, 3 x 3 */
  mercHoard: one('mercHoard', mercHoard),
  /** camp stockade, 3 x 1 (or 1 x 3), face toward +Z */
  mercStockade: longPiece('mercStockade', mercStockade),
  /** captain's pavilion, 3 x 3, door toward +Z */
  mercPavilion: one('mercPavilion', mercPavilion),
  /** camp hut, 2 x 2, door toward +Z */
  mercYurt: one('mercYurt', mercYurt),
  /** company banner, 1 x 1 */
  mercBanner: one('mercBanner', mercBanner),
  /** band totem, 1 x 1 */
  mercTotem: one('mercTotem', mercTotem),
  /** camp bolt-thrower, 1 x 1, aimed toward +Z */
  campBallista: one('campBallista', campBallista),
  /** pay table, 2 x 1 (or 1 x 2): the other camps' tribute spot */
  tributeTable: longPiece('tributeTable', tributeTable),
  /** beast lair, 3 x 3, mouth toward +Z; its look follows place.biome */
  beastLair: (def, w, h, place) => { const b = lairBiome(place); return piece([meshOf(geo(`lair:${b}`, (g) => beastLair(g, b)))]); },
  /** gnawed bones, 2 x 2 */
  lairBones: one('lairBones', lairBones),
};
