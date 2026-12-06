// finer garden pieces, laid over the builders of the same name in draynor.js
// Here: the unicorn grotto, the blood pools of the front court and their fonts, the water pavilion, the rotunda of the
// yacht dock, the colonnades, and the small pieces of the gardens (pots, cypresses, urns, rose beds, terraces).
export default function fine(K, base) {
  const { THREE, piece, hash, vOf, faceOf, archGeo, archShape, planarUV, bx, C } = K;
  const { IRON, CRIMSON, MARBLE, BLACKM, HONEY, BONE, GILT, GHOST, YEW, PORPHYRY } = C;

  // ---------- small helpers ----------
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const SX = V(1, 0, 0), UP = V(0, 1, 0);
  const at = (g, x, y, z) => { g.translate(x, y, z); return g; };
  const flat = (g) => { const f = g.index ? g.toNonIndexed() : g; f.computeVertexNormals(); return f; };
  const zeroUV = (g) => { g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; };
  const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  /** a turned profile: [radius, height] pairs from the bottom up */
  const lathe = (pts, seg = 12) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(r, 0.0005), y)), seg);
  /** push a turned shape in and out round its axis: flutes, gadroons, folds of cloth. amt may be a function of height */
  const ripple = (g, n, amt, ph = 0, smooth = false) => {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z); if (r < 1e-4) continue;
      const a = typeof amt === 'function' ? amt(p.getY(i)) : amt, f = 1 + a * Math.cos(n * Math.atan2(z, x) + ph);
      p.setX(i, x * f); p.setZ(i, z * f);
    }
    if (smooth) { g.computeVertexNormals(); return g; }
    return flat(g);
  };
  /** a round bar from a to b */
  const rod = (a, b, r, seg = 6, r2 = r, cap = false) => {
    const d = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length() || 0.001;
    const g = new THREE.CylinderGeometry(r2, r, L, seg, 1, !cap); g.translate(0, L / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()));
    return at(g, a[0], a[1], a[2]);
  };
  /** a bent bar through points */
  const tube = (pts, r, seg = 5, n = 0, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(p[0], p[1], p[2])), closed), n || pts.length * 2, r, seg, closed);
  const ball = (r, x, y, z, sx = 1, sy = 1, sz = 1, ws = 10, hs = 8) => { const g = new THREE.SphereGeometry(r, ws, hs); g.scale(sx, sy, sz); return at(g, x, y, z); };
  const ico = (r, d, x, y, z, sx = 1, sy = 1, sz = 1) => { const g = new THREE.IcosahedronGeometry(r, d); g.scale(sx, sy, sz); return at(g, x, y, z); };
  const torus = (r, t, x, y, z, rx = 0, ry = 0, seg = 14, arc = Math.PI * 2, rad = 5) => { const g = new THREE.TorusGeometry(r, t, rad, seg, arc); if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); return at(g, x, y, z); };
  const xb = (w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry); return at(g, x, y, z); };
  const swap = (g) => {
    if (g.index) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) { const v = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = v; } return g; }
    for (const a of Object.values(g.attributes)) { const n = a.itemSize, arr = a.array; for (let i = 0; i < a.count; i += 3) for (let j = 0; j < n; j++) { const p = (i + 1) * n + j, q = (i + 2) * n + j, v = arr[p]; arr[p] = arr[q]; arr[q] = v; } }
    return g;
  };
  const mat = ({ x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1, sx = 1, sy = 1, sz = 1 }) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), V(sx * s, sy * s, sz * s));
  /** parts gathered in their own frame, to be leaned, turned, scaled or mirrored and then handed to the kits */
  class Grp {
    constructor() { this.it = []; }
    add(g, hex, kk = 1, glow = 0) { this.it.push([g, hex, kk, glow]); return this; }
    xf(m) { const mir = m.determinant() < 0; for (const it of this.it) { it[0].applyMatrix4(m); if (mir) swap(it[0]); } return this; }
    put(o) { return this.xf(mat(o)); }
    join(o) { this.it.push(...o.it); o.it = []; return this; }
    into(k, kg) { for (const [g, hex, kk, glow] of this.it) (glow ? kg : k).add(g, hex, kk); this.it = []; }
  }
  /**
   * a skin drawn over rings: secs = [x, y, z, rx, ry] along a path; rx is the half width along `side`, ry the half
   * depth square to it. Smooth-shaded; the ends are closed unless told otherwise.
   */
  const loft = (secs, seg = 10, capA = true, capB = true, side = SX) => {
    const n = secs.length, pos = [], idx = [], t = V(0, 0, 0), sd = V(0, 0, 0), nr = V(0, 0, 0);
    for (let i = 0; i < n; i++) {
      const a = secs[Math.max(0, i - 1)], b = secs[Math.min(n - 1, i + 1)], c = secs[i];
      t.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      sd.copy(side).addScaledVector(t, -side.dot(t)); if (sd.lengthSq() < 1e-4) sd.set(0, 0, 1).addScaledVector(t, -t.z);
      sd.normalize(); nr.crossVectors(t, sd);
      for (let j = 0; j < seg; j++) { const an = (j / seg) * Math.PI * 2, cs = Math.cos(an) * c[3], sn = Math.sin(an) * (c[4] ?? c[3]); pos.push(c[0] + sd.x * cs + nr.x * sn, c[1] + sd.y * cs + nr.y * sn, c[2] + sd.z * cs + nr.z * sn); }
    }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + (j + 1) % seg, c = a + seg, d = b + seg; idx.push(a, b, c, b, d, c); }
    if (capA) { pos.push(secs[0][0], secs[0][1], secs[0][2]); const ci = pos.length / 3 - 1; for (let j = 0; j < seg; j++) idx.push(ci, (j + 1) % seg, j); }
    if (capB) { const e = secs[n - 1]; pos.push(e[0], e[1], e[2]); const ci = pos.length / 3 - 1, b0 = (n - 1) * seg; for (let j = 0; j < seg; j++) idx.push(ci, b0 + j, b0 + (j + 1) % seg); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    return zeroUV(g.toNonIndexed());
  };
  /** a lock of hair, a tendril: a strand through points, swelling and then tapering to nothing */
  const lock = (pts, r, seg = 5, n = 6, fl = 0.65) => {
    const c = new THREE.CatmullRomCurve3(pts.map((p) => V(p[0], p[1], p[2]))), secs = [];
    for (let i = 0; i <= n; i++) { const t = i / n, p = c.getPoint(t), rr = r * Math.min(1, 0.5 + t * 2.5) * (t < 0.62 ? 1 : Math.max(0.04, Math.pow((1 - t) / 0.38, 0.8))); secs.push([p.x, p.y, p.z, rr, rr * fl]); }
    return loft(secs, seg, true, true);
  };
  /** a lump of rock, or a clipped bush: an icosahedron whose corners are pushed in and out */
  const rock = (r, d, x, y, z, sx = 1, sy = 1, sz = 1, seed = 0, amp = 0.36) => {
    const g = new THREE.IcosahedronGeometry(1, d), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), c = p.getZ(i), f = r * (1 - amp / 2 + amp * hash(Math.round(a * 97) + seed * 131, Math.round(b * 89) * 57 + Math.round(c * 83))); p.setXYZ(i, a * f * sx, b * f * sy, c * f * sz); }
    g.computeVertexNormals(); return at(g, x, y, z);
  };
  /** a flat ribbon lying at height y through [x, z] points (an inlay, a ripple, a vein) */
  const ribbon = (pts, wd, y, closed = false) => {
    const n = pts.length, pos = [];
    const P = (i) => pts[closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
    const edge = (i) => { const a = P(i - 1), b = P(i + 1), c = P(i); let dx = b[0] - a[0], dz = b[1] - a[1]; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L; const hw = (c[2] ?? 1) * wd / 2; return [c[0] - dz * hw, c[1] + dx * hw, c[0] + dz * hw, c[1] - dx * hw]; };
    for (let i = 0; i < (closed ? n : n - 1); i++) { const a = edge(i), b = edge(i + 1); pos.push(a[0], y, a[1], a[2], y, a[3], b[0], y, b[1], a[2], y, a[3], b[2], y, b[3], b[0], y, b[1]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    if (g.attributes.normal.getY(0) < 0) swap(g).computeVertexNormals();
    return zeroUV(g);
  };
  /** a flat shape laid on the ground at height y: shape x stays x, shape y runs to -z */
  const laid = (shape, y, seg = 5) => { const g = new THREE.ShapeGeometry(shape, seg); g.rotateX(-Math.PI / 2); return at(g, 0, y, 0); };
  const ivy = (tk, w, h, x, y, z, ry = 0) => { const g = new THREE.PlaneGeometry(w, h); if (ry) g.rotateY(ry); tk.geo(at(g, x, y + h / 2, z), 'ivy', { cut: true }); };

  const UNI = 0xe6ece8, UNI_D = 0xc4ccc8, ROCK = 0x45464a, MOSS = 0x23402a, WAT = 0xd8ecf4, BLOOD = 0x8a0a14, BLOOD_L = 0xd81a24, BLOOD_D = 0x4a0408, POT = 0x7a3c26, LEAF = 0x16381e, ROSE = [0x8a0a16, 0x5a0610, 0x1a0c12, 0xa81420];
  const STONE_L = 0x8e8a80, STONE_D = 0x6e6a62, CREAM_ = C.CREAM || 0xe0d8c4;

  // ---------- the unicorn ----------
  /**
   * a unicorn carved in white marble, facing +z, its hooves on y = 0 and about 1.7 to the poll.
   * pose 0: pacing, a forefoot lifted; pose 1: rearing. det 1 is the full carving, less is lighter.
   */
  const unicorn = (pose = 0, det = 1) => {
    const g = new Grp(), body = new Grp(), W = UNI, full = det >= 1;
    const sB = full ? 12 : 9, sL = full ? 7 : 6, sK = full ? 5 : 4, nK = full ? 5 : 4, mW = full ? 10 : 8, mH = full ? 6 : 4;
    const pitch = pose ? 0.86 : 0, cp = Math.cos(pitch), sp = Math.sin(pitch), PV = [0, 0.9, -0.4];
    const inv = (v) => [v[0], v[1] * cp - v[2] * sp, v[1] * sp + v[2] * cp];           // a direction in the world, as the leaning body sees it
    const fwd = (p) => { const y = p[1] - PV[1], z = p[2] - PV[2]; return [p[0], PV[1] + y * cp + z * sp, PV[2] - y * sp + z * cp]; };
    // the barrel, quarters and shoulders
    body.add(loft([[0, 0.97, -0.64, 0.07, 0.09], [0, 0.95, -0.57, 0.19, 0.22], [0, 0.93, -0.4, 0.265, 0.3], [0, 0.885, -0.12, 0.27, 0.285], [0, 0.865, 0.18, 0.28, 0.31], [0, 0.9, 0.4, 0.25, 0.3], [0, 0.95, 0.54, 0.17, 0.23], [0, 0.98, 0.62, 0.07, 0.1]], sB), W, 1);
    for (const s of [-1, 1]) {
      body.add(ball(0.21, s * 0.13, 0.9, -0.38, 0.72, 1.12, 1.1, mW, mH), W, 1.02);
      body.add(ball(0.17, s * 0.13, 0.9, 0.4, 0.72, 1.2, 0.95, mW, mH), W, 1.02);
    }
    body.add(ball(0.13, 0, 0.9, 0.56, 1.2, 1.1, 0.7, mW, mH - 1), W, 1);                    // the breast
    // the neck, arched, and the head hung from it
    const NK = [[0, 0.95, 0.34, 0.16, 0.27], [0, 1.16, 0.42, 0.125, 0.21], [0, 1.36, 0.53, 0.1, 0.165], [0, 1.52, 0.66, 0.085, 0.13], [0, 1.62, 0.78, 0.078, 0.108], [0, 1.66, 0.84, 0.07, 0.09]];
    body.add(loft(NK, full ? 10 : 7, false, false), W, 1);
    body.add(loft([[0, 1.69, 0.76, 0.04, 0.05], [0, 1.675, 0.8, 0.08, 0.1], [0, 1.62, 0.875, 0.098, 0.118], [0, 1.53, 0.945, 0.086, 0.104], [0, 1.43, 1.0, 0.064, 0.078], [0, 1.34, 1.045, 0.052, 0.06], [0, 1.275, 1.078, 0.057, 0.06], [0, 1.235, 1.095, 0.034, 0.036]], sB - 2), W, 1.03);
    for (const s of [-1, 1]) {
      if (full) body.add(ball(0.078, s * 0.052, 1.55, 0.875, 0.6, 1.05, 1, 8, 5), W, 1.02);             // the cheek
      if (full) body.add(ball(0.03, s * 0.078, 1.632, 0.915, 0.6, 0.7, 1.1, 6, 4), W, 1.08);            // the brow
      body.add(ball(0.021, s * 0.086, 1.607, 0.925, 0.7, 1, 1, 5, 3), 0xb8ffd8, 0.9, 1);                // an eye with the green light in it
      body.add(ball(0.016, s * 0.036, 1.262, 1.103, 1, 1.2, 0.7, 5, 3), 0x2a2e2c, 1);                   // a nostril
      const ear = new THREE.ConeGeometry(0.036, 0.14, 7); ear.scale(1, 1, 0.5); ear.translate(0, 0.07, 0); ear.rotateX(0.25); ear.rotateZ(-s * 0.3);
      body.add(at(ear, s * 0.052, 1.685, 0.775), W, 1.05);
    }
    body.add(xb(0.07, 0.012, 0.02, 0, 1.245, 1.1, 0.5), 0x3a3e3c, 1);                   // the mouth
    // the horn: long, twisted, gilt
    const HL = 0.66, hn = new THREE.CylinderGeometry(0.004, 0.04, HL, full ? 8 : 6, full ? 12 : 8), hp = hn.attributes.position;
    for (let i = 0; i < hp.count; i++) { const x = hp.getX(i), z = hp.getZ(i), f = 1 + 0.26 * Math.cos(2 * Math.atan2(z, x) + (hp.getY(i) / HL) * 17); hp.setX(i, x * f); hp.setZ(i, z * f); }
    hn.computeVertexNormals(); hn.translate(0, HL / 2, 0); hn.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, V(0, 0.7, 0.714).normalize()));
    body.add(at(hn, 0, 1.685, 0.93), GILT, 1.15);
    if (full) body.add(torus(0.042, 0.012, 0, 1.692, 0.937, -0.79 + Math.PI / 2, 0, 8, Math.PI * 2, 3), GILT, 0.9);
    // the mane: locks springing from the crest and blown back along the neck
    const crest = new THREE.CatmullRomCurve3([[1.06, 0.1], [1.248, 0.23], [1.452, 0.393], [1.61, 0.566], [1.705, 0.72]].map(([y, z]) => V(0, y - 0.02, z + 0.012)));
    const nM = full ? 10 : 6;
    for (let i = 0; i < nM; i++) {
      const t = 0.04 + (i / (nM - 1)) * 0.94, c = crest.getPoint(t), s = i % 4 === 2 ? -1 : 1, h1 = hash(i, 11), h2 = hash(i, 12), h3 = hash(i, 13), L = 0.5 + 0.5 * Math.sin(Math.PI * Math.min(1, t * 1.25)) + h1 * 0.15;
      const w = 0.1 + (1 - t) * 0.07;
      const o = [[0, -0.02, 0.02], [s * w * 0.6, 0.035, -0.035], [s * (w + 0.03 + h2 * 0.02), -0.1 * L, -0.07 - h1 * 0.03], [s * (w + 0.05 + h3 * 0.03), -0.25 * L, -0.03 + h2 * 0.05], [s * (w + 0.05 + h1 * 0.03), -0.39 * L, -0.09 - h3 * 0.05], [s * (w + 0.03 + h2 * 0.05), -0.5 * L, -0.17 - h1 * 0.08]];
      body.add(lock(o.map((v) => { const b = inv(v); return [c.x + b[0], c.y + b[1], c.z + b[2]]; }), 0.085 + h3 * 0.02, sK, nK, 0.5), i % 2 ? W : UNI_D, i % 2 ? 1.04 : 1.1);
    }
    for (const [dx, r] of full ? [[0, 0.036], [0.045, 0.03], [-0.04, 0.028]] : [[0.01, 0.04]]) body.add(lock([[dx * 0.5, 1.7, 0.77], [dx, 1.715, 0.86], [dx * 1.4, 1.66, 0.955], [dx * 1.8, 1.56, 1.0 - Math.abs(dx)]], r, sK, 4), UNI_D, 1.1); // the forelock
    // a leg: a skin over its joints, the hoof gilt
    const leg = (J, R, grp) => {
      const [S, E, Kn, F, Hf, G] = J;
      const secs = [[...S, ...R[0]], [...E, ...R[1]], [...lerp(E, Kn, 0.55), ...R[2]], [...lerp(E, Kn, 0.95), ...R[3]], ...(full ? [[...lerp(Kn, F, 0.1), ...R[3].map((v) => v * 0.98)]] : []), [...lerp(Kn, F, 0.3), ...R[4]], [...lerp(Kn, F, 0.82), ...R[5]], [...F, ...R[6]], ...(full ? [[...lerp(F, Hf, 0.55), ...R[7]]] : []), [...Hf, ...R[6]]];
      grp.add(loft(secs, sL, false, false), W, 1);
      grp.add(rod(Hf, G, 0.066, full ? 10 : 6, 0.048, true), GILT, 0.85);
    };
    const RF = [[0.11, 0.14], [0.085, 0.105], [0.064, 0.075], [0.056, 0.061], [0.04, 0.045], [0.035, 0.039], [0.047, 0.05], [0.036, 0.04]];
    const RH = [[0.13, 0.17], [0.1, 0.135], [0.068, 0.088], [0.052, 0.063], [0.04, 0.047], [0.036, 0.04], [0.047, 0.05], [0.037, 0.04]];
    const fore = (s, kind) => {
      const S = [s * 0.15, 0.86, 0.42], E = [s * 0.15, 0.68, 0.41];
      const P = [[[0.46, 0.42], [0.14, 0.42], [0.065, 0.445], [0, 0.455]],              // standing
        [[0.57, 0.62], [0.266, 0.524], [0.196, 0.554], [0.136, 0.584]],                  // lifted, the knee high
        [[0.5, 0.6], [0.26, 0.81], [0.19, 0.85], [0.13, 0.88]],                          // pawing the air
        [[0.59, 0.62], [0.3, 0.5], [0.23, 0.52], [0.17, 0.545]]][kind];
      leg([S, E, ...P.map(([y, z]) => [s * 0.15, y, z])], RF, body);
    };
    const hind = (s, kind) => {
      const P = [[[0.66, -0.3], [0.47, -0.52], [0.14, -0.47], [0.065, -0.44], [0, -0.43]],  // standing
        [[0.66, -0.27], [0.47, -0.45], [0.15, -0.35], [0.07, -0.305], [0, -0.295]],          // stepping under
        [[0.66, -0.31], [0.46, -0.57], [0.14, -0.6], [0.065, -0.575], [0, -0.565]],          // trailing
        [[0.64, -0.22], [0.437, -0.426], [0.13, -0.304], [0.062, -0.275], [0, -0.265]]][kind]; // gathered under a rearing horse
      leg([[s * 0.17, 0.88, -0.42], ...P.map(([y, z]) => [s * (kind === 3 ? 0.2 : 0.18), y, z])], RH, g);
    };
    if (pose) { fore(1, 2); fore(-1, 3); hind(1, 3); hind(-1, 3); } else { fore(1, 1); fore(-1, 0); hind(1, 2); hind(-1, 1); }
    if (pose) body.xf(new THREE.Matrix4().makeTranslation(PV[0], PV[1], PV[2]).multiply(new THREE.Matrix4().makeRotationX(-pitch)).multiply(new THREE.Matrix4().makeTranslation(-PV[0], -PV[1], -PV[2])));
    g.join(body);
    // the tail: a plume of locks from the dock
    const D = fwd([0, 0.985, -0.6]), nT = full ? 8 : 5;
    for (let j = 0; j < nT; j++) {
      const u = j / (nT - 1) - 0.5, h1 = hash(j, 21), h2 = hash(j, 22), dx = u * 0.3, fall = D[1] - 0.1;
      const pts = [[0, 0, 0.03], [dx * 0.25, 0.08 + h1 * 0.03, -0.12], [dx * 0.6, 0.0, -0.27 - h2 * 0.05], [dx * 0.9 + (h1 - 0.5) * 0.06, -fall * 0.4, -0.36 - h1 * 0.08], [dx * 1.0 + (h2 - 0.5) * 0.1, -fall * 0.72, -0.34 - h2 * 0.1], [dx * 1.2, -fall * (0.86 + h1 * 0.1), -0.42 - h1 * 0.16]];
      g.add(lock(pts.map((v) => [D[0] + v[0], Math.max(0.03, D[1] + v[1]), D[2] + v[2]]), 0.075 + h2 * 0.02, sK, nK + 1, 0.8), j % 2 ? W : UNI_D, j % 2 ? 1.04 : 1.1);
    }
    return g;
  };

  /** a mourner in a cowl, about 1.42 high: pose 0 hands folded, 1 an arm raised to the face, 2 the face in both hands */
  const weeper = (pose = 0, hex = STONE_L) => {
    const g = new Grp();
    g.add(ripple(lathe([[0.25, 0], [0.21, 0.28], [0.155, 0.7], [0.135, 0.95], [0.16, 1.08], [0.11, 1.17]], 8), 4, (y) => 0.12 * Math.max(0, 1 - y / 1.0), pose), hex, 0.95);
    g.add(lathe([[0.17, 1.03], [0.155, 1.18], [0.12, 1.32], [0.0, 1.425]], 8), hex, 1.05);
    const face = new THREE.CircleGeometry(0.075, 7); face.scale(1, 1.25, 1); face.rotateX(-0.24); g.add(at(face, 0, 1.235, 0.142), 0x121214, 1);
    g.add(torus(0.085, 0.02, 0, 1.235, 0.128, -0.24, 0, 7, Math.PI * 2, 3), hex, 1.12);
    const arm = (s, e, h) => g.add(loft([[s * 0.15, 1.08, 0, 0.05], [s * e[0], e[1], e[2], 0.052], [s * h[0], h[1], h[2], 0.045], [s * h[0] * 0.6, h[1] + 0.01, h[2] + 0.02, 0.028]], 5), hex, 1.02);
    if (pose === 0) { arm(1, [0.19, 0.86, 0.08], [0.05, 0.93, 0.18]); arm(-1, [0.19, 0.86, 0.08], [0.05, 0.9, 0.18]); }
    else if (pose === 1) { arm(1, [0.2, 0.9, 0.12], [0.06, 1.2, 0.17]); arm(-1, [0.2, 0.84, 0.05], [0.08, 0.72, 0.17]); }
    else { arm(1, [0.19, 0.92, 0.13], [0.05, 1.2, 0.17]); arm(-1, [0.19, 0.92, 0.13], [0.05, 1.2, 0.17]); }
    return g;
  };
  /** a clipped ball of box in a pot */
  const potBall = (k, x, y, z, s = 1, v = 0, det = 1) => {
    const g = new Grp(), seg = det >= 1 ? 12 : 8;
    g.add(lathe(det >= 1 ? [[0.15, 0], [0.175, 0.015], [0.18, 0.05], [0.165, 0.07], [0.235, 0.3], [0.27, 0.31], [0.275, 0.36], [0.25, 0.375], [0.215, 0.35]] : [[0.16, 0], [0.17, 0.06], [0.235, 0.3], [0.275, 0.32], [0.27, 0.37], [0.215, 0.35]], seg), POT, 1);
    if (det >= 1) g.add(torus(0.205, 0.012, 0, 0.19, 0, Math.PI / 2, 0, seg, Math.PI * 2, 4), POT, 0.8);
    const soil = new THREE.CircleGeometry(0.22, seg); soil.rotateX(-Math.PI / 2); g.add(at(soil, 0, 0.345, 0), 0x1a120c, 1);
    g.add(rod([0, 0.34, 0], [0.01, 0.6, 0], 0.03, 6, 0.024), 0x2a1a10, 1);
    g.add(rock(0.36, det >= 1 ? 2 : 1, 0, 0.84, 0, 1, 1, 1, v + 3, 0.14), LEAF, 1.15);
    if (v === 2) { g.add(rod([0, 1.12, 0], [0, 1.36, 0], 0.022, 5), 0x2a1a10, 1); g.add(rock(0.21, 1, 0, 1.5, 0, 1, 1, 1, 9, 0.14), LEAF, 1.25); }
    g.put({ x, y, z, s }).into(k, k);
  };
  /** a baluster turned in stone, h high */
  const baluster = (h, r = 0.055, seg = 5) => lathe([[r * 0.85, 0], [r * 0.5, h * 0.12], [r, h * 0.36], [r * 0.45, h * 0.76], [r * 0.8, h]], seg);
  /** a run of balustrade along x from x0 to x1 at z: plinth rail, balusters, a moulded hand rail; 0.46 high */
  const balustrade = (k, x0, x1, y, z, put = null, sp = 0.48, hex = HONEY, seg = 4) => {
    const L = x1 - x0, n = Math.max(1, Math.round(L / sp)), A = (g, kk) => k.add(put ? put(g) : g, hex, kk);
    A(bx(L, 0.07, 0.16, (x0 + x1) / 2, y, z), 0.95); A(bx(L, 0.05, 0.2, (x0 + x1) / 2, y + 0.37, z), 1.12); A(bx(L, 0.04, 0.14, (x0 + x1) / 2, y + 0.42, z), 1.0);
    for (let i = 0; i < n; i++) A(at(baluster(0.3, 0.055, seg), x0 + (i + 0.5) * (L / n), y + 0.07, z), i % 2 ? 1.02 : 1.1);
  };
  /** a dark rose: a whorl of petals round a darker heart */
  const rose = (k, x, y, z, r, hex, kk = 1) => { k.add(ico(r, 0, x, y, z, 1, 0.75, 1), hex, kk); k.add(ico(r * 0.55, 0, x, y + r * 0.42, z, 1, 0.7, 1), hex, kk * 0.55); };
  /** an urn turned in stone: h high, r at the shoulder */
  const urn = (h, r, seg = 10) => lathe([[r * 0.58, 0], [r * 0.28, h * 0.1], [r * 0.3, h * 0.2], [r * 0.85, h * 0.42], [r, h * 0.58], [r * 0.86, h * 0.7], [r * 0.5, h * 0.76], [r * 0.62, h * 0.82], [r * 0.3, h * 0.9], [0.001, h]], seg);

  const out = {};

  // ---------- the unicorn grotto ----------
  // three tiers of ashlar and rockwork, each an arcade of shell-headed niches between strapwork piers; mourners stand on
  // the piers of the first tier, fountains play in the niches, balustrades run along every ledge, obelisks stand at
  // the ends, two unicorns pace the second terrace and a third rears on the rock at the top.
  out.drGrotto = () => piece('f5:grotto', (k, kg, tk) => {
    const T = [[9.6, 2.2, 5.0, 0], [6.6, 2.0, 3.6, -0.5], [3.6, 1.7, 2.2, -1.0]]; let y = 0;
    const shell = (r) => { // a scallop: ribs fanning from the hinge, standing in the x-y plane and bellying to +z
      const pos = [], idx = [], S = 14, Q = 3;
      for (let q = 0; q <= Q; q++) for (let j = 0; j <= S; j++) { const a = (j / S) * Math.PI, rr = r * (q / Q) * (q === Q ? 1 + 0.07 * (j % 2 ? -1 : 1) : 1); pos.push(Math.cos(a) * rr, Math.sin(a) * rr, r * 0.42 * Math.sin((q / Q) * 1.3) * (j % 2 ? 0.72 : 1)); }
      for (let q = 0; q < Q; q++) for (let j = 0; j < S; j++) { const a = q * (S + 1) + j, b = a + 1, c = a + S + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
      return zeroUV(flat(g));
    };
    T.forEach(([tw, th, td, tz], ti) => {
      tk.box('sandstone', tw, th, td, 0, y, tz, 2.6); tk.box('honey', tw + 0.16, 0.24, td + 0.16, 0, y, tz, 1.4);
      k.box(tw + 0.14, 0.07, td + 0.14, 0, y + th - 0.07, tz, HONEY, 0.8); tk.box('honey', tw + 0.3, 0.16, td + 0.3, 0, y + th, tz, 1.4);
      const top = y + th + 0.16, fz = tz + td / 2, n = 3 - ti, bay = (tw - 0.5) / n, pw = tw / (n + 0.5);
      for (let i = 0; i <= n; i++) {
        const px = -tw / 2 + 0.25 + i * bay;
        // the pier: strapwork on its face, a moulded foot and cap
        tk.geo(planarUV(bx(0.5, th + 0.16, 0.34, px, y, fz + 0.12), 0.5), 'strap');
        k.box(0.6, 0.26, 0.44, px, y, fz + 0.12, HONEY, 0.88).box(0.56, 0.05, 0.4, px, y + 0.26, fz + 0.12, HONEY, 1.1).box(0.58, 0.06, 0.42, px, y + th - 0.02, fz + 0.12, HONEY, 0.85);
        k.box(0.64, 0.1, 0.48, px, top, fz + 0.12, HONEY, 1.12).box(0.5, 0.06, 0.36, px, top + 0.1, fz + 0.12, HONEY, 0.95);
        const st = top + 0.16;
        if (ti === 0) weeper((i + 1) % 3, i % 2 ? 0xa6a298 : 0x96928a).put({ x: px, y: st, z: fz + 0.12, s: 0.74, ry: (1.5 - i) * 0.18 }).into(k, kg);
        else if (ti === 1) { k.add(at(urn(0.62, 0.17, 8), px, st, fz + 0.12), STONE_L, 1.05); kg.add(ico(0.05, 0, px, st + 0.66, fz + 0.12, 1, 1.6, 1), 0x7affb0, 0.8); }
        else { k.add(at(new THREE.CylinderGeometry(0.02, 0.12, 0.9, 4), px, st + 0.51, fz + 0.12), STONE_L, 1.05); k.box(0.28, 0.06, 0.28, px, st, fz + 0.12, STONE_D, 1); k.add(ball(0.045, px, st + 0.99, fz + 0.12, 1, 1, 1, 8, 6), GILT, 1); }
        // rock heaped at the pier's foot
        k.add(rock(0.3, 0, px + 0.12, y + 0.14, fz + 0.36, 1.2, 0.7, 0.9, i * 7 + ti), ROCK, 0.85 + hash(i, ti) * 0.3);
        if (i % 2) k.add(rock(0.17, 0, px - 0.26, y + 0.09, fz + 0.4, 1, 0.8, 1, i + ti * 5), MOSS, 1);
        if (i >= n) continue;
        // the niche between this pier and the next
        const ax = px + bay / 2, aw = Math.min(1.7, pw * 0.62), y0 = y + 0.24, nh = th * 0.78 - 0.1, sp = th * 0.5 - 0.1;
        k.add(at(archGeo(aw, nh, sp, 0.06), ax, y0, fz + 0.005), 0x0c0d10, 1);
        const hs = archShape(aw + 0.32, nh + 0.16, sp); hs.holes.push(archShape(aw, nh, sp));
        const hood = new THREE.ExtrudeGeometry(hs, { depth: 0.16, bevelEnabled: false, curveSegments: 4 }); tk.geo(planarUV(at(hood, ax, y0, fz - 0.02), 1.4), 'honey');
        k.box(0.2, 0.3, 0.24, ax, y0 + nh - 0.12, fz + 0.02, HONEY, 1.2).box(0.14, 0.05, 0.26, ax, y0 + nh + 0.18, fz + 0.02, HONEY, 0.9);
        for (const s of [-1, 1]) k.box(0.2, 0.07, 0.22, ax + s * (aw / 2 + 0.07), y0 + sp - 0.04, fz + 0.03, HONEY, 1.18);
        const fount = ti > 0 || i === 1;
        if (!fount) {
          k.box(0.56, 0.12, 0.3, ax, y0, fz + 0.14, STONE_D, 1);
          weeper(i ? 2 : 1, 0x86827a).put({ x: ax, y: y0 + 0.12, z: fz + 0.14, s: 0.86, ry: i ? -0.25 : 0.25 }).into(k, kg);
        } else {
          // a shell in the head of the niche, a mask under it, a thread of water falling to a half-round basin
          const sr = aw * 0.4, sy = y0 + sp + 0.02;
          const sh = shell(sr); sh.rotateX(0.32); k.add(at(sh, ax, sy, fz + 0.03), STONE_L, 1.1);
          k.add(ball(0.12, ax, sy - 0.2, fz + 0.06, 1, 1.1, 0.8, 7, 4), STONE_L, 1); k.add(ball(0.062, ax, sy - 0.25, fz + 0.15, 1.2, 0.8, 1, 5, 3), STONE_L, 1.12);
          k.add(torus(0.14, 0.04, ax, sy - 0.2, fz + 0.05, 0, 0, 8, Math.PI * 2, 3), STONE_D, 1.05);
          for (const s of [-1, 1]) k.add(ball(0.022, ax + s * 0.05, sy - 0.16, fz + 0.15, 1, 1, 0.6, 5, 3), 0x101012, 1);
          const br = Math.min(0.56, aw * 0.36), bh = 0.42;
          const bowl = new THREE.CylinderGeometry(br, br * 0.62, bh, 10, 1, false, -Math.PI / 2, Math.PI); ripple(bowl, 10, 0.05);
          k.add(at(bowl, ax, y0 + bh / 2 - 0.02, fz + 0.02), STONE_L, 0.95);
          k.add(torus(br + 0.01, 0.035, ax, y0 + bh - 0.02, fz + 0.02, Math.PI / 2, 0, 10, Math.PI, 3), HONEY, 1.15);
          const wt = new THREE.CircleGeometry(br - 0.04, 10, Math.PI, Math.PI); wt.rotateX(-Math.PI / 2); kg.add(at(wt, ax, y0 + bh - 0.015, fz + 0.02), 0x86b4b4, 0.7);
          kg.add(tube([[ax, sy - 0.27, fz + 0.2], [ax, sy - 0.33, fz + 0.3], [ax, y0 + bh + 0.3, fz + 0.36], [ax, y0 + bh - 0.02, fz + 0.37]], 0.018, 4, 6), WAT, 0.6);
          for (const s of [-1, 1]) kg.add(xb(0.16, bh - 0.05, 0.012, ax + s * br * 0.55, y0 + (bh - 0.05) / 2, fz + 0.03 + br * 0.84, 0.06, s * 0.58), WAT, 0.45);
        }
        // the ledge above: a balustrade between the piers, ivy hanging under it
        balustrade(k, px + 0.32, px + bay - 0.32, top, fz + 0.14);
        if ((i + ti) % 2) ivy(tk, 0.9, 0.8, ax + aw * 0.3, y + th - 0.8, fz + 0.01);
      }
      // the returns of the ledge down each side
      for (const s of [-1, 1]) {
        k.box(0.14, 0.34, td - 0.3, s * (tw / 2 + 0.02), top, tz - 0.12, HONEY, 0.92).box(0.2, 0.06, td - 0.24, s * (tw / 2 + 0.02), top + 0.34, tz - 0.12, HONEY, 1.12);
        ivy(tk, 1.5, 1.3, s * (tw / 2 + 0.015), y + th - 1.3, tz + (s > 0 ? 0.6 : -0.4) * (ti + 1) * 0.4, s * Math.PI / 2);
        k.add(rock(0.42, 0, s * (tw / 2 + 0.02), y + 0.2, fz - 0.5 - ti * 0.3, 0.7, 0.8, 1.3, 40 + ti + s), ROCK, 0.9);
      }
      y = top;
    });
    // the first terrace: clipped box in pots, and the tall obelisks at its ends
    for (const x of [-3.05, 3.05]) potBall(k, x, 2.36, 2.02, 0.72, 2, 0);
    const obelisk = (x, yy, z, s) => {
      const g = new Grp();
      g.add(bx(0.86, 0.1, 0.86, 0, 0, 0), STONE_D, 1).add(bx(0.7, 0.42, 0.7, 0, 0.1, 0), STONE_L, 0.92).add(bx(0.82, 0.08, 0.82, 0, 0.52, 0), HONEY, 1.12);
      if (s === 1) for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.add(ball(0.07, a * 0.2, 0.67, b * 0.2, 1, 1, 1, 6, 4), GILT, 0.9);
      const ob = new THREE.CylinderGeometry(0.075, 0.34, 5.0, 4, 1); ob.rotateY(Math.PI / 4); g.add(at(flat(ob), 0, 3.22, 0), STONE_L, 1.05);
      const pyr = new THREE.ConeGeometry(0.075, 0.2, 4); pyr.rotateY(Math.PI / 4); g.add(at(pyr, 0, 5.82, 0), GILT, 1);
      for (const yb of [1.5, 2.9]) g.add(bx(0.05 + (5.7 - yb) * 0.085, 0.05, 0.05 + (5.7 - yb) * 0.085, 0, yb, 0), HONEY, 1.15);
      g.put({ x, y: yy, z, s }).into(k, kg);
    };
    for (const s of [-1, 1]) { obelisk(s * 4.2, 2.36, 0.4, 1); obelisk(s * 2.75, 4.52, -1.75, 0.62); }
    // the unicorns of the second terrace, each on a low plinth, pacing outward
    for (const s of [-1, 1]) {
      k.box(0.8, 0.14, 1.9, s * 2.5, 4.52, -0.1, STONE_D, 1).box(0.86, 0.04, 1.96, s * 2.5, 4.66, -0.1, HONEY, 1.1);
      unicorn(0, 0).put({ x: s * 2.5, y: 4.7, z: -0.12, sx: s, ry: s * 0.1, s: 1.02 }).into(k, kg);
    }
    // the rock at the top, and the unicorn rearing on it
    const RK = [[0, 0.3, -1.0, 1.25, 0.75, 0.9, 1], [-0.95, 0.2, -0.7, 0.8, 0.6, 0.7, 2], [0.9, 0.25, -1.2, 0.85, 0.65, 0.7, 3], [0.1, 0.55, -1.25, 0.8, 0.6, 0.6, 4], [-0.5, 0.15, -1.6, 0.7, 0.5, 0.5, 5], [0.55, 0.12, -0.45, 0.6, 0.45, 0.45, 6], [-1.35, 0.1, -1.3, 0.45, 0.4, 0.5, 7], [1.4, 0.1, -0.7, 0.4, 0.35, 0.45, 8], [-0.3, 0.1, -0.3, 0.5, 0.35, 0.35, 9]];
    for (const [x, yy, z, sx, sy, sz, sd] of RK) k.add(rock(1, sd > 4 ? 0 : 1, x, y + yy, z, sx, sy, sz, sd, 0.4), sd === 7 || sd === 9 ? MOSS : ROCK, 0.8 + hash(sd, 3) * 0.4);
    k.add(rock(0.5, 1, 0, y + 0.86, -1.05, 1.3, 0.3, 1.1, 12, 0.2), ROCK, 1.15);
    unicorn(1, 1).put({ x: 0, y: y + 0.98, z: -0.78, s: 1.22, ry: 0.22 }).into(k, kg);
    // a spring breaks from the rock and runs down its face
    kg.add(tube([[0.5, y + 0.62, -0.42], [0.56, y + 0.4, -0.2], [0.6, y + 0.1, -0.08], [0.62, y + 0.01, 0.0]], 0.03, 4, 6), WAT, 0.55);
    // briar roses among the rocks at the foot
    for (let i = 0; i < 6; i++) { const x = -4.3 + i * 1.7 + hash(i, 5) * 0.3; k.add(ico(0.07, 0, x, 0.24 + hash(i, 6) * 0.16, 2.8 + hash(i, 7) * 0.1, 1, 0.75, 1), ROSE[i % 4], 1.1); k.add(ico(0.17, 0, x + 0.06, 0.12, 2.76, 1.3, 0.7, 0.8), 0x14301a, 1); }
  });

  // ---------- the blood pools of the front court ----------
  /** a bat with its wings spread, as a flat shape: wingspan 2s, the head to +y */
  const batShape = (s = 1) => {
    const R = [[0, 0.3]], q = (c, e, n = 4) => { const a = R[R.length - 1]; for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; R.push([u * u * a[0] + 2 * u * t * c[0] + t * t * e[0], u * u * a[1] + 2 * u * t * c[1] + t * t * e[1]]); } };
    R.push([0.07, 0.47], [0.13, 0.3], [0.17, 0.24]); q([0.3, 0.43], [0.52, 0.45], 3); q([0.82, 0.47], [1.0, 0.3], 3);
    q([0.86, 0.17], [0.8, -0.1]); q([0.62, 0.12], [0.52, -0.22]); q([0.36, 0.03], [0.24, -0.27]); q([0.14, -0.1], [0.08, -0.3], 3); R.push([0, -0.45]);
    const pts = [...R, ...R.slice(1, -1).reverse().map(([x, y]) => [-x, y])];
    return new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x * s, y * s)));
  };
  /** a bat let into the paving at (x, z), its head turned to `ry`: black marble on a gilt ground, red eyes */
  const batInlay = (k, kg, x, z, y, s, ry) => {
    const P = (sc, yy) => { const g = new THREE.ShapeGeometry(batShape(sc), 4); g.rotateX(-Math.PI / 2); g.rotateY(ry); return at(g, x, yy, z); };
    k.add(P(s * 1.09, y), GILT, 0.75); k.add(P(s, y + 0.006), 0x0c0a0e, 1);
    for (const e of [-1, 1]) { const d = V(e * 0.045 * s, 0, -0.33 * s).applyAxisAngle(UP, ry); const c = new THREE.CircleGeometry(0.022 * s, 5); c.rotateX(-Math.PI / 2); kg.add(at(c, x + d.x, y + 0.012, z + d.z), BLOOD_L, 1); }
  };
  /** a convex outline of [x, z] points pushed out by d (or in, if d is negative) */
  const offsetPoly = (P, d) => {
    const n = P.length, cx = P.reduce((a, p) => a + p[0], 0) / n, cz = P.reduce((a, p) => a + p[1], 0) / n, L = [];
    for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz); let nx = dz / len, nz = -dx / len; if (nx * (a[0] - cx) + nz * (a[1] - cz) < 0) { nx = -nx; nz = -nz; } L.push([a[0] + nx * d, a[1] + nz * d, dx, dz]); }
    return P.map((_, i) => { const l1 = L[(i + n - 1) % n], l2 = L[i], den = l1[2] * l2[3] - l1[3] * l2[2], t = ((l2[0] - l1[0]) * l2[3] - (l2[1] - l1[1]) * l2[2]) / den; return [l1[0] + l1[2] * t, l1[1] + l1[3] * t]; });
  };
  const polyShape = (P) => new THREE.Shape(P.map(([x, z]) => new THREE.Vector2(x, -z)));
  const ring = (cx, cz, r, n = 12, a0 = 0, a1 = Math.PI * 2) => Array.from({ length: n + (a1 - a0 < 6.28 ? 1 : 0) }, (_, i) => { const a = a0 + (i / n) * (a1 - a0); return [cx + Math.cos(a) * r, cz + Math.sin(a) * r]; });
  /** a skull set in the kerb, looking along +z over the pool, a thread of blood running from its teeth */
  const skullSpout = (y0) => {
    const g = new Grp();
    g.add(bx(0.36, 0.2, 0.34, 0, 0.04, -0.12), BLACKM, 1.7).add(bx(0.4, 0.022, 0.38, 0, 0.24, -0.12), GILT, 0.8).add(bx(0.3, 0.03, 0.28, 0, 0.262, -0.12), BLACKM, 2.1);
    g.add(ball(0.092, 0, 0.2, 0.05, 0.92, 0.95, 1.1, 10, 7), BONE, 1);
    g.add(ball(0.064, 0, 0.145, 0.105, 0.92, 0.95, 0.8, 7, 4), BONE, 0.92);
    for (const s of [-1, 1]) g.add(ball(0.027, s * 0.036, 0.2, 0.132, 1, 1.05, 0.55, 5, 3), 0x0a0406, 1);
    const nose = new THREE.ConeGeometry(0.014, 0.03, 3); g.add(at(nose, 0, 0.162, 0.152), 0x0a0406, 1);
    g.add(bx(0.07, 0.02, 0.02, 0, 0.108, 0.148), BONE, 1.12);
    g.add(tube([[0, 0.112, 0.15], [0, 0.118, 0.22], [0, 0.095, 0.28], [0, y0, 0.31]], 0.011, 4, 5), BLOOD_L, 0.95, 1);
    g.add(ribbon(ring(0, 0.31, 0.07, 8), 0.022, y0 + 0.004, true), BLOOD_L, 0.9, 1).add(ribbon(ring(0, 0.31, 0.14, 9), 0.018, y0 + 0.004, true), BLOOD_L, 0.6, 1);
    return g;
  };
  // the blood pool: a coffin-shaped basin of blood sunk in dark flags, kerbed in polished black marble with a gilt line;
  // skulls in the kerb bleed into it, bats and thorned briars are let into the paving, and low bat-carved blocks mark
  // the corners. Men walk over it, so nothing stands higher than the kerb but the corner blocks.
  out.drParterre = (def, w, h) => piece(`f5:bloodpool:${w}x${h}`, (k, kg, tk) => {
    const a = Math.min(w, h), b = Math.max(w, h), m = Math.min(1.15, a * 0.17), Wh = a / 2 - m, Lh = b / 2 - m, zs = -Lh + 0.3 * 2 * Lh, hw = Wh * 0.56, fw = Wh * 0.42;
    const PY = 0.04, BY = 0.055;
    tk.box('flag', a, PY, b, 0, 0, 0, 2);
    // the border of the paving: black marble with a gilt fillet inside it
    for (const s of [-1, 1]) {
      k.box(a, 0.05, 0.2, 0, 0.005, s * (b / 2 - 0.1), BLACKM, 1.5).box(0.2, 0.05, b - 0.4, s * (a / 2 - 0.1), 0.005, 0, BLACKM, 1.5);
      k.box(a - 0.44, 0.012, 0.04, 0, PY, s * (b / 2 - 0.24), GILT, 0.7).box(0.04, 0.012, b - 0.44, s * (a / 2 - 0.24), PY, 0, GILT, 0.7);
    }
    // the coffin: head to -z
    const IN = [[-hw, -Lh], [hw, -Lh], [Wh, zs], [fw, Lh], [-fw, Lh], [-Wh, zs]], OUTL = offsetPoly(IN, 0.27), MID = offsetPoly(IN, 0.135);
    const ks = polyShape(OUTL); ks.holes.push(new THREE.Path(IN.map(([x, z]) => new THREE.Vector2(x, -z))));
    const kerb = new THREE.ExtrudeGeometry(ks, { depth: 0.11, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 1 }); kerb.rotateX(-Math.PI / 2);
    k.add(at(kerb, 0, PY + 0.02, 0), BLACKM, 1.9);
    k.add(ribbon(MID, 0.05, PY + 0.158, true), GILT, 0.95);
    k.add(ribbon(offsetPoly(IN, 0.36), 0.05, PY + 0.004, true), GILT, 0.6);
    // the blood: a deep ground, a darker depth under the kerb, bright rings spreading from the font and veins from the spouts
    kg.add(laid(polyShape(IN), BY), BLOOD, 0.78);
    kg.add(ribbon(offsetPoly(IN, -0.16), 0.32, BY + 0.003, true), BLOOD_D, 1.05);
    const rs = Wh / 2.85;
    for (const [r, wd, kk, a0, a1] of [[1.28, 0.07, 0.95, 0.2, 2.6], [1.3, 0.07, 0.95, 3.4, 5.9], [1.66, 0.05, 0.8, 1.2, 4.2], [1.7, 0.05, 0.8, 4.9, 6.9], [2.08, 0.04, 0.7, -0.4, 1.5], [2.1, 0.04, 0.7, 2.4, 4.0]]) kg.add(ribbon(ring(0, 0, r * rs, 14, a0, a1).map((p, i, A) => [p[0], p[1], Math.sin((i / (A.length - 1)) * Math.PI) + 0.15]), wd, BY + 0.007), BLOOD_L, kk);
    kg.add(ribbon(ring(0, 0, 1.48 * rs, 20), 0.14, BY + 0.005, true), BLOOD_D, 1.25);
    // the skulls in the kerb, and a vein of brighter blood running in from each
    const spots = [];
    const E = (i, t) => { const p = IN[i], q = IN[(i + 1) % 6]; spots.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, q[0] - p[0], q[1] - p[1]]); };
    E(0, 0.5); E(3, 0.5); E(1, 0.55); E(5, 0.45);
    if (b >= 7) { E(2, 0.3); E(2, 0.74); E(4, 0.26); E(4, 0.7); } else { E(2, 0.5); E(4, 0.5); }
    spots.forEach(([x, z, dx, dz], i) => {
      let nx = dz, nz = -dx; if (nx * x + nz * z > 0) { nx = -nx; nz = -nz; } const L = Math.hypot(nx, nz); nx /= L; nz /= L;
      skullSpout(BY).put({ x, z, ry: Math.atan2(nx, nz) }).into(k, kg);
      const x0 = x + nx * 0.5, z0 = z + nz * 0.5, tx = -x0 * 0.62, tz = -z0 * 0.62, pts = [];
      for (let j = 0; j <= 7; j++) { const t = j / 7, wv = Math.sin(t * 5 + i * 1.7) * 0.12 * (1 - t); pts.push([x0 + tx * t - nz * wv, z0 + tz * t + nx * wv, 1 - t * 0.85]); }
      kg.add(ribbon(pts, 0.06, BY + 0.009), BLOOD_L, 0.72);
    });
    // briars let into the paving between the kerb and the border: a gilt stem, thorns, dark roses
    const thorn = [];
    const briar = (x0, z0, x1, z1, seed) => {
      const L = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / L, uz = (z1 - z0) / L, n = Math.max(6, Math.round(L * 3.2)), pts = [];
      for (let j = 0; j <= n; j++) { const t = j / n, d = t * L, wv = Math.sin(d * 2.6 + seed) * 0.11; pts.push([x0 + ux * d - uz * wv, z0 + uz * d + ux * wv]); }
      k.add(ribbon(pts, 0.035, PY + 0.005), 0x8a7430, 0.9);
      for (let j = 1; j < n; j++) {
        const [px, pz] = pts[j], sd = j % 2 ? 1 : -1;
        if (j % 3 === 1) { const c = new THREE.CircleGeometry(0.085, 6); c.rotateX(-Math.PI / 2); k.add(at(c, px - uz * sd * 0.12, PY + 0.008, pz + ux * sd * 0.12), ROSE[(j + seed) % 4], 1.25); const c2 = new THREE.CircleGeometry(0.04, 5); c2.rotateX(-Math.PI / 2); k.add(at(c2, px - uz * sd * 0.12, PY + 0.012, pz + ux * sd * 0.12), 0x1a0408, 1); }
        else thorn.push([px + ux * 0.03, pz + uz * 0.03, px - ux * 0.03, pz - uz * 0.03, px - uz * sd * 0.1 + ux * 0.04, pz + ux * sd * 0.1 + uz * 0.04]);
      }
    };
    const bz = b / 2 - 0.52, bxx = a / 2 - 0.52;
    for (const s of [-1, 1]) { briar(-bxx + 0.5, s * bz, bxx - 0.5, s * bz, s + 2); briar(s * bxx, -bz + 0.5, s * bxx, bz - 0.5, s + 5); }
    if (thorn.length) { const pos = []; for (const t of thorn) { const cr = (t[2] - t[0]) * (t[5] - t[1]) - (t[3] - t[1]) * (t[4] - t[0]); const o = cr > 0 ? [0, 4, 2] : [0, 2, 4]; for (const j of o) pos.push(t[j], PY + 0.006, t[j + 1]); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); k.add(zeroUV(g), 0x8a7430, 1); }
    // bats in the four spandrels beside the coffin's head and foot
    const bs = Math.min(0.95, m * 0.8);
    for (const s of [-1, 1]) { batInlay(k, kg, s * (hw + (a / 2 - hw) * 0.66), -Lh + (zs + Lh) * 0.1, PY + 0.004, bs * 0.8, s * -0.8 + Math.PI); batInlay(k, kg, s * (fw + (a / 2 - fw) * 0.55), Lh - (Lh - zs) * 0.2, PY + 0.004, bs, s * 0.8); }
    // the corner blocks: black marble, gilt-banded, a bat carved on each outward face and inlaid on the top
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const cx = sx * (a / 2 - 0.3), cz = sz * (b / 2 - 0.3);
      k.box(0.6, 0.07, 0.6, cx, 0, cz, BLACKM, 1.4).box(0.5, 0.3, 0.5, cx, 0.07, cz, BLACKM, 1.9).box(0.54, 0.025, 0.54, cx, 0.37, cz, GILT, 0.85).box(0.58, 0.06, 0.58, cx, 0.395, cz, BLACKM, 2.2).box(0.46, 0.035, 0.46, cx, 0.455, cz, BLACKM, 1.7);
      const tb = new THREE.ShapeGeometry(batShape(0.2), 3); tb.rotateX(-Math.PI / 2); tb.rotateY(Math.atan2(sx, sz) + Math.PI); k.add(at(tb, cx, 0.493, cz), GILT, 1);
      for (const [ry, ox, oz] of [[sx > 0 ? Math.PI / 2 : -Math.PI / 2, sx * 0.25, 0], [sz > 0 ? 0 : Math.PI, 0, sz * 0.25]]) { const rb = new THREE.ShapeGeometry(batShape(0.2), 3); rb.translate(0, 0, 0.006); rb.rotateY(ry); k.add(at(rb, cx + ox, 0.22, cz + oz), GILT, 0.9); }
    }
  }, w > h ? 1 : 0);

  // the blood font that stands in the middle of each pool: a black marble baluster in a round basin, gargoyle masks
  // spouting from its knop, briars climbing it, and on it a gilt-rimmed chalice brimming over; a bat perches above
  out.drBloodFont = () => piece('f5:bloodfont', (k, kg) => {
    const BM = 0x221f28, disc = (r, y, hex, kk, seg = 16) => { const c = new THREE.CircleGeometry(r, seg); c.rotateX(-Math.PI / 2); kg.add(at(c, 0, y, 0), hex, kk); };
    k.add(lathe([[0.99, 0], [0.99, 0.1], [0.92, 0.14], [0.92, 0.2], [0.5, 0.24]], 8).rotateY(Math.PI / 8), BM, 1.5);
    // the basin: gadrooned under, a gilt rim, blood in it
    k.add(ripple(lathe([[0.3, 0.22], [0.36, 0.3], [0.3, 0.38], [0.6, 0.48], [0.88, 0.62], [0.96, 0.74]], 16), 8, (y) => (y > 0.4 ? 0.035 : 0), 0, true), BM, 1.8);
    k.add(lathe([[0.96, 0.74], [0.99, 0.8], [0.96, 0.825], [0.9, 0.79], [0.86, 0.7]], 16), BM, 2.2);
    k.add(torus(0.975, 0.022, 0, 0.815, 0, Math.PI / 2, 0, 16, Math.PI * 2, 4), GILT, 1);
    disc(0.9, 0.775, BLOOD, 0.8); k.add(lathe([[0.3, 0.6], [0.24, 0.84]], 12), BM, 1.7);
    kg.add(ribbon(ring(0, 0, 0.5, 16), 0.04, 0.779, true), BLOOD_L, 0.8).add(ribbon(ring(0, 0, 0.82, 16), 0.1, 0.778, true), BLOOD_D, 1.2);
    // the stem
    k.add(lathe([[0.24, 0.82], [0.16, 0.9], [0.2, 1.0], [0.3, 1.16], [0.33, 1.3], [0.3, 1.42], [0.2, 1.58], [0.13, 1.76], [0.12, 1.86], [0.2, 1.93], [0.22, 1.99], [0.14, 2.04]], 12), BM, 2.0);
    for (const [r, y] of [[0.17, 0.9], [0.125, 1.82], [0.225, 1.96]]) k.add(torus(r, 0.018, 0, y, 0, Math.PI / 2, 0, 12, Math.PI * 2, 4), GILT, 0.95);
    // four gargoyle masks on the knop, each spewing an arc of blood into the basin
    for (let i = 0; i < 4; i++) {
      const g = new Grp(), a = i * Math.PI / 2 + Math.PI / 4;
      g.add(ball(0.1, 0, 0, 0.02, 1, 0.95, 0.85, 9, 6), BM, 2.6).add(ball(0.065, 0, -0.05, 0.085, 1.15, 0.8, 1, 7, 4), BM, 2.9).add(ball(0.034, 0, -0.055, 0.135, 1.2, 0.9, 0.6, 5, 3), 0x200408, 1);
      g.add(xb(0.2, 0.03, 0.05, 0, 0.035, 0.085, 0.3), BM, 3.2);
      for (const s of [-1, 1]) {
        g.add(ball(0.016, s * 0.045, 0.012, 0.102, 1, 1, 0.6, 4, 2), 0xff3a30, 1, 1);
        const hn = new THREE.ConeGeometry(0.028, 0.14, 5); hn.translate(0, 0.07, 0); hn.rotateX(-0.5); hn.rotateZ(-s * 0.55); g.add(at(hn, s * 0.065, 0.06, 0.02), GILT, 0.8);
        const er = new THREE.ConeGeometry(0.03, 0.09, 4); er.scale(1, 1, 0.4); er.translate(0, 0.045, 0); er.rotateZ(-s * 1.3); g.add(at(er, s * 0.09, 0.0, 0.03), BM, 2.6);
      }
      g.add(tube([[0, -0.055, 0.14], [0, -0.05, 0.24], [0, -0.2, 0.36], [0, -0.4, 0.41], [0, -0.515, 0.42]], 0.014, 4, 6), BLOOD_L, 0.95, 1);
      g.add(ribbon(ring(0, 0.42, 0.07, 8), 0.02, -0.512, true), BLOOD_L, 1, 1);
      g.put({ x: Math.sin(a) * 0.29, y: 1.295, z: Math.cos(a) * 0.29, ry: a }).into(k, kg);
    }
    // briars climbing the stem: two thorned canes, dark roses on them
    const prof = (y) => (y < 1.0 ? 0.2 : y < 1.3 ? 0.2 + (y - 1.0) * 0.43 : y < 1.76 ? 0.33 - (y - 1.3) * 0.43 : 0.14) + 0.02;
    for (const [ph, dir] of [[0, 1], [2.6, -1]]) {
      const pts = [];
      for (let j = 0; j <= 20; j++) { const t = j / 20, y = 0.86 + t * 1.16, a = ph + dir * t * 7.5, r = prof(y) + (j % 2) * 0.012; pts.push([Math.sin(a) * r, y, Math.cos(a) * r]); }
      k.add(tube(pts, 0.015, 4, 26), 0x26341c, 1.3);
      for (let j = 1; j < 20; j++) {
        const [x, y, z] = pts[j], L = Math.hypot(x, z), nx = x / L, nz = z / L;
        if (j % 4 === 2) { k.add(ico(0.05, 0, x + nx * 0.04, y, z + nz * 0.04, 1, 0.8, 1), ROSE[(j >> 2) % 4], 1.3); k.add(ico(0.028, 0, x + nx * 0.07, y + 0.012, z + nz * 0.07), 0x2a0408, 1); }
        else k.add(rod([x, y, z], [x + nx * 0.065, y + 0.03, z + nz * 0.065], 0.011, 4, 0.001), 0x3a3020, 1.3);
      }
    }
    // the chalice: a wide cup on the stem, gilt at the lip and the calyx, set with red stones, brimming
    k.add(lathe([[0.14, 2.02], [0.2, 2.08], [0.4, 2.15], [0.6, 2.28], [0.71, 2.44], [0.75, 2.56]], 16), BM, 2.1);
    k.add(lathe([[0.75, 2.56], [0.765, 2.6], [0.735, 2.61], [0.69, 2.54], [0.5, 2.46]], 16), BM, 2.4);
    k.add(torus(0.752, 0.02, 0, 2.6, 0, Math.PI / 2, 0, 16, Math.PI * 2, 4), GILT, 1.05);
    k.add(ripple(lathe([[0.15, 2.03], [0.22, 2.085], [0.43, 2.165], [0.5, 2.215], [0.47, 2.22]], 16), 8, 0.06, 0, true), GILT, 0.8);
    for (let i = 0; i < 8; i++) { const a = (i + 0.5) * Math.PI / 4; k.add(ico(0.04, 0, Math.sin(a) * 0.685, 2.4, Math.cos(a) * 0.685, 1, 1.3, 1), 0xb01020, 1.4); }
    disc(0.7, 2.555, BLOOD, 0.85); kg.add(ball(0.5, 0, 2.45, 0, 1, 0.24, 1, 12, 4), BLOOD, 0.95);
    kg.add(ribbon(ring(0, 0, 0.6, 16), 0.035, 2.559, true), BLOOD_L, 0.85);
    // it overflows: threads of blood from the lip to the basin, and runs of it down the bowl
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4 + 0.2, c = Math.sin(a), s = Math.cos(a), P = (r, y) => [c * r, y, s * r];
      kg.add(tube([P(0.7, 2.57), P(0.775, 2.6), P(0.8, 2.5), P(0.805, 1.7), P(0.8, 0.78)], i % 2 ? 0.01 : 0.016, 4, 5), BLOOD_L, i % 2 ? 0.75 : 0.95);
      kg.add(ribbon(ring(c * 0.8, s * 0.8, 0.06, 7), 0.02, 0.78, true), BLOOD_L, 0.9);
      const b2 = a + 0.39; kg.add(tube([[Math.sin(b2) * 0.765, 2.59, Math.cos(b2) * 0.765], [Math.sin(b2) * 0.74, 2.5, Math.cos(b2) * 0.74], [Math.sin(b2) * 0.66, 2.36 + (i % 3) * 0.03, Math.cos(b2) * 0.66]], 0.013, 3, 3), BLOOD_L, 0.8);
    }
    // the bat: perched on a spike that rises from the blood, wings half spread, looking down
    k.add(lathe([[0.1, 2.5], [0.07, 2.6], [0.085, 2.63], [0.05, 2.67], [0.04, 2.74], [0.055, 2.76], [0.03, 2.79]], 8), BM, 2.2).add(torus(0.075, 0.014, 0, 2.63, 0, Math.PI / 2, 0, 8, Math.PI * 2, 4), GILT, 1);
    const bat = new Grp(), BT = 0x2a2630, MB = 0x3a0c14;
    bat.add(loft([[0, -0.2, 0, 0.045, 0.04], [0, -0.12, 0.01, 0.1, 0.085], [0, 0, 0.02, 0.13, 0.115], [0, 0.1, 0.025, 0.12, 0.1], [0, 0.18, 0.03, 0.075, 0.07]], 12), BT, 1.5);
    bat.add(ripple(ball(0.09, 0, 0.1, 0.05, 1.25, 0.8, 0.9, 12, 5), 6, 0.08, 0, true), BT, 1.9);                         // the ruff
    bat.add(ball(0.088, 0, 0.255, 0.06, 1, 0.95, 1, 12, 9), BT, 1.6).add(ball(0.045, 0, 0.228, 0.135, 1, 0.8, 1, 8, 6), BT, 1.9);
    bat.add(at(new THREE.ConeGeometry(0.018, 0.04, 4), 0, 0.262, 0.172), BT, 2.3);
    for (const s of [-1, 1]) {
      const ear = new THREE.ConeGeometry(0.045, 0.17, 8); ear.scale(1, 1, 0.4); ear.translate(0, 0.085, 0); ear.rotateZ(-s * 0.32); bat.add(at(ear, s * 0.055, 0.31, 0.045), BT, 1.8);
      const ei = new THREE.ConeGeometry(0.026, 0.12, 5); ei.scale(1, 1, 0.3); ei.translate(0, 0.06, 0); ei.rotateZ(-s * 0.32); bat.add(at(ei, s * 0.058, 0.325, 0.062), MB, 1.5);
      bat.add(ball(0.016, s * 0.036, 0.275, 0.132, 1, 1, 0.7, 6, 4), 0xff2a30, 1, 1);
      bat.add(at(new THREE.ConeGeometry(0.009, 0.04, 4).rotateX(Math.PI), s * 0.018, 0.192, 0.158), BONE, 1.2);
      bat.add(ball(0.03, s * 0.045, -0.215, 0.03, 1, 0.8, 1.3, 6, 4), BT, 1.4);
      for (const t of [-1, 0, 1]) bat.add(rod([s * 0.045 + t * 0.02, -0.22, 0.05], [s * 0.045 + t * 0.028, -0.275, 0.065], 0.008, 4, 0.001), GILT, 0.9);
      // the wing: arm, forearm and three fingers, the membrane scalloped between them
      const S = [s * 0.11, 0.13, 0], El = [s * 0.36, 0.3, -0.07], Wr = [s * 0.56, 0.47, 0.02], F = [[s * 0.92, 0.2, 0.1], [s * 0.78, -0.12, 0.06], [s * 0.5, -0.27, 0.0]], Hp = [s * 0.08, -0.17, -0.02];
      bat.add(rod(S, El, 0.022, 5, 0.017), BT, 1.7).add(rod(El, Wr, 0.017, 5, 0.012), BT, 1.7).add(ball(0.022, ...Wr, 1, 1, 1, 6, 4), BT, 1.8).add(rod(Wr, [Wr[0] + s * 0.02, Wr[1] + 0.09, Wr[2] + 0.03], 0.01, 4, 0.001), GILT, 0.9);
      for (const f of F) bat.add(rod(Wr, f, 0.011, 4, 0.004), BT, 1.7);
      const sc = (p, q) => { const mm = lerp(lerp(p, q, 0.5), Wr, 0.28); return [[Wr, p, mm], [Wr, mm, q]]; };
      const T3 = [...sc(F[0], F[1]), ...sc(F[1], F[2]), ...sc(F[2], Hp).map(([x, y, z]) => [x, y, z]), [S, El, Hp], [El, Wr, Hp], [S, lerp(El, Wr, 0.5), El]];
      const pos = []; for (const [p, q, r] of T3) pos.push(...p, ...q, ...r, ...p, ...r, ...q);
      const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); mg.computeVertexNormals(); bat.add(zeroUV(mg), MB, 1.25);
    }
    bat.put({ y: 3.01, z: 0.02, rx: 0.3, s: 1.0 }).into(k, kg);
  });

  // ---------- the small pieces of the gardens ----------
  out.drPotBall = (def, w, h, place) => { const v = vOf(place, 3); return piece(`f5:potball:${v}`, (k) => potBall(k, 0, 0, 0, 1.15 + v * 0.12, v, 1)); };

  // a cypress: a dark flame of foliage, fluted and twisted, tufts breaking its outline
  out.drCypress = (def, w, h, place) => { const v = vOf(place, 3); return piece(`f5:cypress:${v}`, (k) => {
    const hh = 4.2 + v * 0.7;
    k.add(lathe([[0.17, 0], [0.1, 0.07], [0.075, 0.3], [0.07, 0.6]], 7), 0x2a1a10, 1);
    const g = lathe([[0.03, 0], [0.3, 0.1], [0.45, 0.36], [0.52, hh * 0.24], [0.5, hh * 0.42], [0.43, hh * 0.6], [0.32, hh * 0.76], [0.19, hh * 0.89], [0.08, hh * 0.97], [0.004, hh]], 12), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), f = 1 + 0.11 * Math.cos(6 * a + y * 1.3 + v) + 0.05 * Math.cos(5 * y + a * 3); p.setX(i, x * f); p.setZ(i, z * f); }
    k.add(at(flat(g), 0, 0.34, 0), 0x0c2416, 1.05);
    for (let i = 0; i < 22; i++) {
      const t = (i + 0.5) / 22, y = 0.5 + t * hh * 0.9, r = (0.5 - Math.abs(t - 0.3) * 0.62) * (t > 0.3 ? 1 : 0.95), a = i * 2.4 + v;
      k.add(ico(0.13 + hash(i, v) * 0.07, 0, Math.cos(a) * r * 0.9, y, Math.sin(a) * r * 0.9, 0.9, 1.9, 0.9), i % 3 ? 0x0f2c1a : 0x143622, 1 + hash(i, 3) * 0.25);
    }
  }); };

  // an urn of dark roses on a pedestal: black and blood-red heads over a mound of leaves, briars trailing from the lip
  out.drFlowerUrn = (def, w, h, place) => { const v = vOf(place, 3); return piece(`f5:flowerurn:${v}`, (k) => {
    k.box(0.72, 0.1, 0.72, 0, 0, 0, STONE_D, 0.95).box(0.58, 0.4, 0.58, 0, 0.1, 0, 0x7a766c, 1).box(0.64, 0.04, 0.64, 0, 0.46, 0, STONE_L, 0.9).box(0.72, 0.07, 0.72, 0, 0.5, 0, STONE_L, 1.08);
    for (let f = 0; f < 4; f++) k.add(xb(0.38, 0.24, 0.012, 0, 0.3, 0.291).rotateY(f * Math.PI / 2), STONE_D, 0.8);
    k.add(lathe([[0.2, 0.57], [0.215, 0.61], [0.11, 0.66], [0.1, 0.72], [0.14, 0.75]], 12), STONE_L, 1);
    k.add(ripple(lathe([[0.14, 0.75], [0.3, 0.84], [0.375, 0.98], [0.36, 1.06]], 12), 6, 0.05, 0, true), STONE_L, 1.05);
    k.add(lathe([[0.36, 1.06], [0.3, 1.1], [0.32, 1.14], [0.41, 1.2], [0.41, 1.23], [0.35, 1.215]], 12), STONE_L, 1.1);
    for (const s of [-1, 1]) k.add(torus(0.085, 0.022, s * 0.37, 1.0, 0, 0, 0, 6, Math.PI, 4).rotateZ(0), STONE_L, 0.95);
    k.add(rock(0.37, 1, 0, 1.27, 0, 1, 0.6, 1, v, 0.2), LEAF, 1.1);
    const cols = [[ROSE[0], ROSE[2]], [ROSE[1], ROSE[3]], [ROSE[2], 0x5a0a2a]][v];
    for (let i = 0; i < 13; i++) { const a = i * 2.4 + v, d = 0.08 + (i / 13) * 0.27; rose(k, Math.cos(a) * d, 1.3 + Math.sqrt(Math.max(0, 0.1 - d * d * 0.7)) * 0.72 + hash(i, v) * 0.03, Math.sin(a) * d, 0.062 + hash(i, v + 2) * 0.02, cols[i % 2], 1.15); }
    for (let i = 0; i < 4; i++) {
      const a = i * 1.57 + 0.5 + v, c = Math.cos(a), sn = Math.sin(a), L = 0.3 + hash(i, v + 7) * 0.3;
      k.add(tube([[c * 0.3, 1.22, sn * 0.3], [c * 0.43, 1.25, sn * 0.43], [c * 0.46, 1.1, sn * 0.46], [c * 0.42, 1.22 - L, sn * 0.42]], 0.012, 3, 5), 0x1e2a16, 1.2);
      k.add(ico(0.045, 0, c * 0.45, 1.2 - L * 0.5, sn * 0.45, 1, 0.6, 1), LEAF, 1.3); rose(k, c * 0.43, 1.2 - L, sn * 0.43, 0.04, cols[0], 1.2);
    }
  }); };

  // a bed of dark roses in a stone kerb: black and blood-red heads on low bushes, thorned canes arching between them
  out.drFlowerBed = (def, w, h) => { const len = Math.max(w, h); return piece(`f5:rosebed:${len}`, (k) => {
    for (const s of [-1, 1]) k.box(len, 0.15, 0.09, 0, 0, s * 0.405, HONEY, 0.8).box(len, 0.03, 0.11, 0, 0.15, s * 0.405, HONEY, 1.05).box(0.09, 0.15, 0.72, s * (len / 2 - 0.045), 0, 0, HONEY, 0.8);
    k.box(len - 0.16, 0.1, 0.74, 0, 0, 0, 0x16110d, 1);
    for (let i = 0; i < len; i++) {
      const x0 = -len / 2 + i + 0.5;
      for (let j = 0; j < 2; j++) {
        const sd = i * 2 + j, bxp = x0 - 0.24 + j * 0.48 + (hash(sd, 1) - 0.5) * 0.1, bz = (hash(sd, 2) - 0.5) * 0.3;
        k.add(rock(0.2, 0, bxp, 0.17, bz, 1.1, 0.75, 1, sd, 0.3), LEAF, 0.95 + hash(sd, 3) * 0.3).add(rock(0.14, 0, bxp + 0.13, 0.15, bz - 0.12, 1, 0.8, 1, sd + 40, 0.3), 0x1a4022, 1);
        for (let q = 0; q < 3; q++) { const a = q * 2.1 + sd; rose(k, bxp + Math.cos(a) * 0.12, 0.28 + hash(sd, q + 5) * 0.07, bz + Math.sin(a) * 0.12, 0.052 + hash(sd, q) * 0.014, ROSE[(sd + q) % 4], 1.2); }
      }
      const zc = i % 2 ? 0.2 : -0.2;
      const cane = [[x0 - 0.42, 0.1, zc], [x0 - 0.2, 0.33, zc * 0.6], [x0 + 0.12, 0.36, -zc * 0.3], [x0 + 0.4, 0.14, -zc]];
      k.add(tube(cane, 0.012, 3, 5), 0x2a2416, 1.2);
      for (const t of [0.25, 0.5, 0.75]) { const c = lerp(cane[1], cane[2], t); k.add(rod(c, [c[0] + 0.02, c[1] + 0.06, c[2] + (t - 0.5) * 0.1], 0.01, 3, 0.001), 0x5a4a30, 1.1); }
    }
  }, w >= h ? 0 : 1); };

  // a colonnade: banded columns on moulded bases under a deep entablature with dentils; open between
  out.drColonnade = (def, w, h) => { const len = Math.max(w, h); return piece(`f5:colonnade:${len}`, (k, kg, tk) => {
    for (let u = -len / 2 + 1; u < len / 2; u += 2) {
      k.box(0.92, 0.34, 0.92, u, 0, 0, STONE_D, 1).box(0.84, 0.06, 0.84, u, 0.34, 0, STONE_L, 1.05);
      k.add(at(lathe([[0.43, 0.4], [0.45, 0.45], [0.43, 0.5], [0.37, 0.53], [0.37, 0.58], [0.4, 0.62], [0.39, 0.67], [0.34, 0.7]], 10), u, 0, 0), STONE_L, 1.05);
      k.add(at(lathe([[0.34, 0.7], [0.345, 1.9], [0.33, 3.3], [0.3, 4.72]], 10), u, 0, 0), STONE_L, 1);
      for (const y of [1.25, 2.45, 3.65]) { const r = 0.385 - (y - 1.25) * 0.012; k.add(at(lathe([[r - 0.035, y], [r, y + 0.035], [r, y + 0.265], [r - 0.035, y + 0.3]], 10), u, 0, 0), HONEY, 1.05); }
      k.add(at(lathe([[0.3, 4.72], [0.33, 4.75], [0.3, 4.79], [0.3, 4.86], [0.37, 4.9], [0.45, 4.98], [0.45, 5.0]], 10), u, 0, 0), HONEY, 1.1);
      k.box(0.86, 0.1, 0.86, u, 5.0, 0, HONEY, 1).box(0.96, 0.15, 0.96, u, 5.1, 0, HONEY, 1.12);
      k.box(0.34, 0.5, 1.08, u, 5.52, 0, HONEY, 0.95).box(0.4, 0.07, 1.12, u, 6.02, 0, HONEY, 1.1);
    }
    tk.box('sandstone', len, 1.0, 1.0, 0, 5.25, 0, 2.2); k.box(len, 0.14, 1.06, 0, 5.25, 0, HONEY, 0.92).box(len, 0.05, 1.1, 0, 5.39, 0, HONEY, 1.1);
    k.box(len, 0.07, 1.1, 0, 6.12, 0, HONEY, 0.85);
    for (let u = -len / 2 + 0.2; u < len / 2; u += 0.4) for (const s of [-1, 1]) k.box(0.16, 0.1, 0.08, u, 6.02, s * 0.54, HONEY, 1.12);
    tk.box('honey', len, 0.2, 1.3, 0, 6.25, 0, 1.4); k.box(len, 0.05, 1.22, 0, 6.2, 0, HONEY, 1.15);
  }, w >= h ? 0 : 1); };

  // the square block that ends a colonnade: rusticated corners, a blind niche with an urn in each face, a dentilled
  // cornice, an attic with urns at its corners and a stone bowl of dead ivy on top
  out.drColBlock = () => piece('f5:colblock', (k, kg, tk) => {
    tk.box('sandstone', 2.6, 5.25, 2.6, 0, 0, 0, 2.2); tk.box('honey', 2.8, 0.45, 2.8, 0, 0, 0, 1.4); k.box(2.72, 0.07, 2.72, 0, 0.45, 0, HONEY, 1.12);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) tk.geo(planarUV(bx(0.46, 4.63, 0.46, sx * 1.1, 0.52, sz * 1.1), 0.5), 'strap');
    const hs = archShape(1.42, 3.16, 2.3); hs.holes.push(archShape(1.14, 3.0, 2.3));
    for (let f = 0; f < 4; f++) {
      const R = (g) => g.rotateY(f * Math.PI / 2);
      k.add(R(at(archGeo(1.14, 3.0, 2.3, 0.06), 0, 0.95, 1.305)), 0x0c0d10, 1);
      tk.geo(planarUV(R(at(new THREE.ExtrudeGeometry(hs, { depth: 0.14, bevelEnabled: false, curveSegments: 5 }), 0, 0.95, 1.28)), 1.4), 'honey');
      k.add(R(bx(0.2, 0.3, 0.2, 0, 3.88, 1.36)), HONEY, 1.2).add(R(bx(1.6, 0.1, 0.2, 0, 0.85, 1.36)), HONEY, 1.1).add(R(bx(0.44, 0.5, 0.2, 0, 0.95, 1.36)), STONE_D, 1);
      k.add(R(at(urn(0.95, 0.2, 7), 0, 1.45, 1.31)), STONE_L, 1.05);
      const cv = new THREE.PlaneGeometry(0.8, 0.62); tk.geo(R(at(cv, 0, 4.6, 1.306)), 'carve');
      for (let i = 0; i < 5; i++) k.add(R(bx(0.2, 0.12, 0.1, -1.1 + i * 0.55, 5.03, 1.33)), HONEY, 1.12);
      k.add(R(bx(1.4, 0.62, 0.03, 0, 5.8, 1.1)), HONEY, 0.82);
      if (f % 2) { const iv = new THREE.PlaneGeometry(1.5, 1.5); tk.geo(R(at(iv, 0, 6.3, 1.125)), 'ivy', { cut: true }); }
    }
    k.box(2.7, 0.1, 2.7, 0, 5.15, 0, HONEY, 0.85); tk.box('honey', 2.9, 0.25, 2.9, 0, 5.25, 0, 1.4);
    tk.box('sandstone', 2.2, 1.2, 2.2, 0, 5.5, 0, 2.2); tk.box('honey', 2.5, 0.2, 2.5, 0, 6.7, 0, 1.4); k.box(2.34, 0.06, 2.34, 0, 6.64, 0, HONEY, 0.85);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { k.box(0.4, 0.1, 0.4, sx * 1.0, 6.9, sz * 1.0, HONEY, 1); k.add(at(urn(0.6, 0.17, 6), sx * 1.0, 7.0, sz * 1.0), HONEY, 1.1); }
    k.add(lathe([[0.4, 6.9], [0.45, 6.95], [0.3, 7.0], [0.55, 7.12], [0.78, 7.26], [0.8, 7.32], [0.72, 7.3]], 10), STONE_L, 1);
    k.add(rock(0.7, 1, 0, 7.36, 0, 1, 0.5, 1, 4, 0.3), 0x2a3020, 0.95);
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4; k.add(tube([[Math.cos(a) * 0.6, 7.36, Math.sin(a) * 0.6], [Math.cos(a) * 0.86, 7.36, Math.sin(a) * 0.86], [Math.cos(a) * 0.9, 7.0 - hash(i, 9) * 0.3, Math.sin(a) * 0.9]], 0.014, 3, 4), 0x2a2416, 1.2); }
  });

  // a terrace: a moulded plinth, fielded panels along its faces, strapwork blocks at the corners, a nosed coping and a
  // dark fillet let into the paving of its top
  out.drStep = (def, w, h) => piece(`f5:dstep:${w}x${h}`, (k, kg, tk) => {
    tk.box('flag', w, 0.72, h, 0, 0, 0, 2); tk.box('honey', w + 0.06, 0.16, h + 0.06, 0, 0, 0, 1.4);
    k.box(w + 0.04, 0.04, h + 0.04, 0, 0.66, 0, HONEY, 0.8); tk.box('honey', w + 0.1, 0.12, h + 0.1, 0, 0.72, 0, 1.4); k.box(w + 0.15, 0.045, h + 0.15, 0, 0.75, 0, HONEY, 1.12);
    const nx = Math.max(1, Math.min(2, Math.round(w / 6))), nz = Math.max(1, Math.min(2, Math.round(h / 6)));
    for (const s of [-1, 1]) {
      if (w > 1.6) for (let i = 0; i < nx; i++) k.box((w - 0.9) / nx - 0.3, 0.32, 0.03, -w / 2 + 0.45 + (i + 0.5) * (w - 0.9) / nx, 0.24, s * (h / 2 + 0.005), HONEY, 0.88);
      if (h > 1.6) for (let i = 0; i < nz; i++) k.box(0.03, 0.32, (h - 0.9) / nz - 0.3, s * (w / 2 + 0.005), 0.24, -h / 2 + 0.45 + (i + 0.5) * (h - 0.9) / nz, HONEY, 0.88);
      if (w > 1.2 && h > 1.2) { k.box(w - 0.7, 0.006, 0.07, 0, 0.84, s * (h / 2 - 0.35), BLACKM, 1.6); k.box(0.07, 0.006, h - 0.7, s * (w / 2 - 0.35), 0.84, 0, BLACKM, 1.6); }
    }
    if (w > 1.2 && h > 1.2) for (const sx of [-1, 1]) for (const sz of [-1, 1]) tk.geo(planarUV(bx(0.36, 0.52, 0.36, sx * (w / 2 - 0.15), 0.16, sz * (h / 2 - 0.15)), 0.5), 'strap');
  });

  // ---------- the water pavilion ----------
  // an eight-sided summer house standing in its pond: tall traceried lights between corner shafts, a string course and
  // a dentilled cornice, pinnacles, an ogee roof of lead with rolls on its hips and a lit lantern; a balustrade round
  // the platform
  out.drTeaHouse = () => piece('f5:teahouse', (k, kg, tk) => {
    const R = 2.2, ap = R * Math.cos(Math.PI / 8), hh = 2.9, y0 = 0.3, top = y0 + hh, side = 2 * ap * Math.tan(Math.PI / 8);
    k.add(lathe([[2.92, -0.25], [2.88, 0.0], [2.8, 0.18], [2.8, 0.24]], 16), 0x7e7a70, 1);
    k.cyl(2.9, 2.9, 0.07, 0, 0.25, 0, HONEY, 1.05, 16); k.add(torus(2.9, 0.035, 0, 0.285, 0, Math.PI / 2, 0, 16, Math.PI * 2, 4), HONEY, 1.15);
    const oct = new THREE.CylinderGeometry(R, R, hh, 8, 1, false); oct.rotateY(Math.PI / 8); oct.translate(0, y0 + hh / 2, 0); tk.geo(planarUV(oct, 2.6), 'honey');
    const pl = new THREE.CylinderGeometry(R + 0.07, R + 0.1, 0.3, 8, 1, true); pl.rotateY(Math.PI / 8); k.add(at(flat(pl), 0, y0 + 0.15, 0), HONEY, 0.88);
    const ws = archShape(1.21, 2.13, 1.5); ws.holes.push(archShape(0.95, 2.0, 1.5));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, put = (g) => g.rotateY(a), ca = a + Math.PI / 8, cx = Math.sin(ca), cz = Math.cos(ca), lit = i % 3 === 0;
      // the light: leaded glass, a moulded surround, a mullion that parts into two under the head, a transom
      const lg = archGeo(0.95, 2.0, 1.5, 0.03); lg.translate(0, 0.62, ap + 0.02); tk.geo(planarUV(lg, 0.8).rotateY(a), lit ? 'leadL' : 'leadD', lit ? { glow: true } : { rough: 0.25 });
      k.add(put(at(new THREE.ExtrudeGeometry(ws, { depth: 0.1, bevelEnabled: false, curveSegments: 5 }), 0, 0.62, ap)), CREAM_, 1);
      k.add(put(bx(0.05, 1.5, 0.05, 0, 0.62, ap + 0.045)), CREAM_, 0.9).add(put(bx(0.95, 0.045, 0.05, 0, 1.4, ap + 0.045)), CREAM_, 0.9);
      for (const s of [-1, 1]) k.add(put(tube([[0, 2.1, ap + 0.045], [s * 0.1, 2.3, ap + 0.045], [s * 0.25, 2.47, ap + 0.045]], 0.024, 3, 4)), CREAM_, 0.9);
      k.add(put(bx(0.18, 0.24, 0.16, 0, 2.56, ap + 0.04)), HONEY, 1.18).add(put(bx(1.3, 0.08, 0.16, 0, 0.53, ap + 0.06)), HONEY, 1.12);
      for (const s of [-1, 1]) k.add(put(bx(0.1, 0.12, 0.1, s * 0.5, 0.41, ap + 0.05)), HONEY, 0.9);
      // a string course, a patera over the light
      k.add(put(bx(side + 0.06, 0.07, 0.08, 0, 2.88, ap + 0.03)), HONEY, 1.1);
      const pt = new THREE.CylinderGeometry(0.1, 0.12, 0.04, 8); pt.rotateX(Math.PI / 2); k.add(put(at(pt, 0, 3.04, ap + 0.02)), GILT, 0.85);
      for (let d = 0; d < 4; d++) k.add(put(bx(0.16, 0.1, 0.1, -0.6 + d * 0.4, top - 0.06, ap + 0.07)), HONEY, 1.12);
      // the shaft at the corner: a moulded base, a capital under the cornice
      k.add(at(lathe([[0.13, 0], [0.13, 0.3], [0.1, 0.34], [0.085, 0.4], [0.08, 2.5], [0.1, 2.54], [0.085, 2.6], [0.13, 2.74], [0.14, 2.9]], 6), cx * (R + 0.01), y0, cz * (R + 0.01)), HONEY, 1.1);
      // a pinnacle on the cornice
      k.add(at(xb(0.2, 0.16, 0.2, 0, 0.08, 0, 0, ca), cx * (R + 0.08), top + 0.25, cz * (R + 0.08)), HONEY, 0.95);
      const pn = new THREE.CylinderGeometry(0.012, 0.085, 0.5, 4); pn.rotateY(ca + Math.PI / 4); k.add(at(pn, cx * (R + 0.08), top + 0.66, cz * (R + 0.08)), HONEY, 1.08);
      k.add(ball(0.03, cx * (R + 0.08), top + 0.93, cz * (R + 0.08), 1, 1, 1, 6, 4), GILT, 1);
      // the balustrade of the platform, a post with a ball at each corner
      balustrade(k, -side * 0.59 + 0.12, side * 0.59 - 0.12, 0.32, 2.6, put, 0.36);
      const pr = 2.6 / Math.cos(Math.PI / 8);
      k.add(at(xb(0.2, 0.5, 0.2, 0, 0.25, 0, 0, ca), cx * pr, 0.32, cz * pr), HONEY, 1).add(at(xb(0.25, 0.05, 0.25, 0, 0.025, 0, 0, ca), cx * pr, 0.82, cz * pr), HONEY, 1.15).add(ball(0.085, cx * pr, 0.95, cz * pr, 1, 1, 1, 7, 5), HONEY, 1.1);
      // the lead roll down the hip of the roof
      const RR = R + 0.47, HH = 1.2, pf = [[RR, 0], [RR * 1.05, HH * 0.14], [RR * 0.92, HH * 0.42], [RR * 0.52, HH * 0.72], [0.36, HH]];
      for (let j = 0; j < 4; j++) k.add(rod([cx * pf[j][0], top + 0.27 + pf[j][1], cz * pf[j][0]], [cx * pf[j + 1][0], top + 0.27 + pf[j + 1][1], cz * pf[j + 1][0]], 0.05, 4), 0x5a5e68, 1.1);
    }
    const bed = new THREE.CylinderGeometry(R + 0.12, R + 0.06, 0.08, 8); bed.rotateY(Math.PI / 8); k.add(at(flat(bed), 0, top - 0.02, 0), HONEY, 0.85);
    const cor = new THREE.CylinderGeometry(R + 0.3, R + 0.15, 0.2, 8); cor.rotateY(Math.PI / 8); cor.translate(0, top + 0.15, 0); tk.geo(planarUV(cor, 1.4), 'honey');
    // the roof: an ogee of lead, and a lantern on it with a light inside, a gilt bat for a vane
    const RR = R + 0.45, HH = 1.2, roof = lathe([[RR, 0], [RR * 1.05, HH * 0.14], [RR * 0.92, HH * 0.42], [RR * 0.52, HH * 0.72], [0.34, HH]], 8); roof.rotateY(Math.PI / 8);
    tk.geo(planarUV(at(flat(roof), 0, top + 0.25, 0), 1.4), 'roof', { rough: 0.6 });
    const ly = top + 0.25 + HH;
    k.add(lathe([[0.42, ly - 0.06], [0.44, ly], [0.36, ly + 0.05]], 8), HONEY, 1.05);
    kg.cyl(0.24, 0.24, 0.42, 0, ly + 0.05, 0, 0xffc870, 0.95, 8);
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; k.cyl(0.03, 0.035, 0.42, Math.sin(a) * 0.31, ly + 0.05, Math.cos(a) * 0.31, HONEY, 1.1, 5); }
    k.add(lathe([[0.4, ly + 0.47], [0.42, ly + 0.52], [0.36, ly + 0.55]], 8), HONEY, 1.1);
    const cap = lathe([[0.42, 0], [0.43, 0.06], [0.34, 0.2], [0.14, 0.36], [0.05, 0.5]], 8); tk.geo(planarUV(at(flat(cap), 0, ly + 0.55, 0), 1.0), 'roof', { rough: 0.6 });
    k.add(ball(0.07, 0, ly + 1.08, 0, 1, 1, 1, 8, 6), GILT, 1).add(rod([0, ly + 1.03, 0], [0, ly + 1.36, 0], 0.014, 4), GILT, 0.9);
    const vane = new THREE.ExtrudeGeometry(batShape(0.2), { depth: 0.012, bevelEnabled: false, curveSegments: 3 }); k.add(at(vane, 0, ly + 1.3, -0.006), GILT, 1.05);
  });

  // ---------- the rotunda of the yacht dock ----------
  // eight piers of paired porphyry columns with gilt-banded capitals, a heavy eight-sided entablature on modillions,
  // a balustrade and urns on it, an attic of round lights, a ribbed dome of lead and a lantern; something green inside
  out.drRotunda = () => piece('f5:rotunda', (k, kg, tk) => {
    const R = 6.5, colH = 6.4, PORPH = PORPHYRY || 0x5a2622, oct = (r0, r1, hgt, y) => { const g = new THREE.CylinderGeometry(r0, r1, hgt, 8); g.rotateY(Math.PI / 8); return at(g, 0, y + hgt / 2, 0); };
    const dAp = (R + 1.2) * Math.cos(Math.PI / 8), F = (g, ang) => g.rotateY(Math.PI / 2 - ang);
    const colBase = lathe([[0.53, 0], [0.53, 0.1], [0.43, 0.15], [0.46, 0.22], [0.4, 0.3]], 8), shaft = lathe([[0.4, 0.3], [0.405, 1.8], [0.385, 3.6], [0.35, 4.98]], 10);
    const capital = lathe([[0.35, 5.05], [0.36, 5.12], [0.42, 5.24], [0.53, 5.3], [0.53, 5.33]], 8), astr = lathe([[0.36, 4.97], [0.4, 5.02], [0.36, 5.07]], 8);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8, c = Math.cos(a), sn = Math.sin(a), x = c * R, z = sn * R, P = (g) => at(g.rotateY(-a), x, 0, z);
      // the pier: a moulded plinth and cap, a strapwork panel on its outer face
      tk.geo(planarUV(P(bx(1.6, 0.9, 2.3, 0, 0.22, 0)), 2.2), 'sandstone'); tk.geo(planarUV(P(bx(1.8, 0.22, 2.5, 0, 0, 0)), 1.4), 'honey'); tk.geo(planarUV(P(bx(1.84, 0.18, 2.54, 0, 1.12, 0)), 1.4), 'honey');
      k.add(P(bx(1.7, 0.05, 2.4, 0, 0.22, 0)), HONEY, 1.12).add(P(bx(1.7, 0.05, 2.4, 0, 1.07, 0)), HONEY, 0.85);
      const sp = new THREE.PlaneGeometry(1.5, 0.6); sp.rotateY(Math.PI / 2); tk.geo(P(at(sp, 0.805, 0.67, 0)), 'strap');
      // the paired columns
      for (const t of [-0.75, 0.75]) {
        const cxp = x - sn * t, czp = z + c * t;
        k.add(at(colBase.clone(), cxp, 1.3, czp), HONEY, 1.05).add(at(shaft.clone(), cxp, 1.3, czp), PORPH, 1.1).add(at(astr.clone(), cxp, 1.3, czp), GILT, 0.9).add(at(capital.clone(), cxp, 1.3, czp), HONEY, 1.12);
        k.add(at(xb(1.04, 0.13, 1.04, 0, 0, 0, 0, -a), cxp, colH + 0.285, czp), HONEY, 1.05);
      }
      // a torchere inside each pier
      const tx = c * (R - 1.35), tz = sn * (R - 1.35);
      k.add(at(lathe([[0.2, 0], [0.16, 0.06], [0.05, 0.14], [0.04, 2.2], [0.09, 2.26], [0.2, 2.42], [0.21, 2.46]], 5), tx, 0, tz), IRON, 1.6);
      kg.cone(0.13, 0.42, tx, 2.44, tz, 0xffb24a, 1, 6); kg.add(ico(0.1, 0, tx, 2.52, tz, 1, 1.2, 1), 0xfff0c0, 1);
      // an urn on the cornice over the pier
      const ur = R + 1.42;
      k.add(at(xb(0.7, 0.5, 0.7, 0, 0.25, 0, 0, -a), c * ur, colH + 2.53, sn * ur), HONEY, 0.95).add(at(xb(0.8, 0.07, 0.8, 0, 0, 0, 0, -a), c * ur, colH + 3.06, sn * ur), HONEY, 1.12);
      k.add(at(urn(1.0, 0.33, 7), c * ur, colH + 3.1, sn * ur), HONEY, 1.1);
      // the face of the entablature between this pier and the next: strapwork in the frieze, modillions, a balustrade
      const fa = a + Math.PI / 8, fl2 = 2 * dAp * Math.tan(Math.PI / 8);
      const fr = new THREE.PlaneGeometry(fl2 - 1.2, 0.9); tk.geo(F(at(fr, 0, colH + 1.35, dAp + 0.012), fa), 'strap');
      for (let d = 0; d < 5; d++) k.add(F(bx(0.28, 0.26, 0.3, -fl2 / 2 + 0.6 + d * ((fl2 - 1.2) / 4), colH + 1.9, dAp + 0.13), fa), HONEY, 1.1);
      balustrade(k, (-fl2 / 2 + 0.3) / 1.6, (fl2 / 2 - 0.3) / 1.6, colH + 2.53, dAp + 0.12, (g) => { g.scale(1.6, 1.25, 1.6); g.translate(0, -(colH + 2.53) * 0.25, -(dAp + 0.12) * 0.6); return F(g, fa); }, 0.5);
      // a round light in the attic, green behind its leads
      const oc = new THREE.CircleGeometry(0.42, 12); tk.geo(F(at(oc, 0, colH + 3.05, R + 0.37), fa), 'leadG', { glow: true });
      k.add(F(torus(0.45, 0.07, 0, colH + 3.05, R + 0.36, 0, 0, 10, Math.PI * 2, 3), fa), HONEY, 1.12);
      // a rib of the dome over the pier and one between
      for (const ra of [a, fa]) { const pts = []; for (let j = 0; j <= 6; j++) { const ph = (j / 6) * 1.4, rr = (R + 0.24) * Math.cos(ph); pts.push([Math.cos(ra) * rr, colH + 3.65 + 0.75 * (R + 0.24) * Math.sin(ph), Math.sin(ra) * rr]); } k.add(tube(pts, 0.11, 3, 7), 0x5a5e68, 1.1); }
    }
    // the entablature: an eight-sided drum between two moulded bands
    tk.geo(planarUV(oct(R + 1.2, R + 1.2, 1.9, colH + 0.35), 2.2), 'sandstone');
    for (const y of [colH + 0.35, colH + 2.25]) tk.geo(planarUV(oct(R + 1.45, R + 1.45, 0.28, y - 0.14), 1.4), 'honey');
    k.add(flat(oct(R + 1.32, R + 1.24, 0.1, colH + 0.49)), HONEY, 0.85).add(flat(oct(R + 1.62, R + 1.45, 0.14, colH + 2.39)), HONEY, 1.12);
    // the attic and the dome
    const att = new THREE.CylinderGeometry(R + 0.2, R + 0.5, 1.3, 24); att.translate(0, colH + 3.0, 0); tk.geo(planarUV(att, 2.2), 'sandstone');
    k.add(lathe([[R + 0.3, colH + 3.56], [R + 0.42, colH + 3.62], [R + 0.42, colH + 3.7], [R + 0.26, colH + 3.76]], 24), HONEY, 1.1);
    const dm = new THREE.SphereGeometry(R + 0.2, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2); dm.scale(1, 0.75, 1); dm.translate(0, colH + 3.65, 0); tk.geo(planarUV(dm, 1.6), 'roof', { rough: 0.55 });
    // the lantern: a ring of small columns round a green light, a lead cap, a gilt finial
    const ly = colH + 3.65 + 0.75 * (R + 0.2) - 0.14;
    k.add(lathe([[1.5, ly - 0.2], [1.5, ly], [1.3, ly + 0.08], [1.3, ly + 0.2], [1.2, ly + 0.24]], 12), HONEY, 1.05);
    kg.cyl(0.62, 0.62, 1.0, 0, ly + 0.24, 0, 0x48c898, 0.62, 8);
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; k.cyl(0.085, 0.1, 1.0, Math.sin(a) * 1.02, ly + 0.24, Math.cos(a) * 1.02, PORPH, 1.2, 6); }
    k.add(lathe([[1.16, ly + 1.24], [1.3, ly + 1.3], [1.3, ly + 1.4], [1.18, ly + 1.44]], 12), HONEY, 1.1);
    const cap = lathe([[1.24, 0], [1.26, 0.12], [1.04, 0.42], [0.5, 0.74], [0.14, 0.98], [0.1, 1.1]], 12); tk.geo(planarUV(at(cap, 0, ly + 1.44, 0), 1.6), 'roof', { rough: 0.55 });
    k.add(ball(0.2, 0, ly + 2.68, 0, 1, 1, 1, 10, 7), GILT, 1).add(rod([0, ly + 2.5, 0], [0, ly + 3.5, 0], 0.035, 5, 0.004), GILT, 0.95);
    // the green thing inside
    for (const [dx, dz, hh] of [[0, 0, 4.6], [0.7, 0.4, 3.2], [-0.6, 0.5, 3.6], [0.1, -0.8, 2.8], [-0.5, -0.5, 2.2]]) kg.cone(0.28, hh, dx, 0.6, dz, 0x1e7a5c, 0.55, 8);
    kg.add(ball(0.45, 0, 3.4, 0, 1, 1, 1, 12, 8), 0x48c898, 0.6);
    k.add(lathe([[1.5, 0], [1.5, 0.5], [1.38, 0.62], [1.2, 0.62], [1.2, 0.4]], 12), STONE_D, 1).add(torus(1.44, 0.07, 0, 0.6, 0, Math.PI / 2, 0, 12, Math.PI * 2, 4), HONEY, 1.1);
  });

  out._vars = () => { const g = new THREE.Group(); let n = 0; // TEMP
    for (const nm of ['drPotBall', 'drCypress', 'drFlowerUrn']) for (let v = 0; v < 3; v++) { let px = 0; while (vOf({ x: px, y: 1 }, 3) !== v) px++; const m = out[nm]({}, 1, 1, { x: px, y: 1 }); m.position.x = n++ * 1.5; g.add(m); }
    const b = out.drFlowerBed({}, 3, 1, {}); b.position.set(3, 0, 2); g.add(b); const b2 = out.drFlowerBed({}, 1, 3, {}); b2.position.set(7, 0, 2.5); g.add(b2);
    const c = out.drColonnade({}, 1, 4, {}); c.position.set(11, 0, 2.5); g.add(c);
    return g; };
  out._uni = () => piece('f5:test' + Math.random(), (k, kg) => { // TEMP
    unicorn(1, 1).put({ x: -1.6, ry: Math.PI / 2 }).into(k, kg); unicorn(0, 1).put({ x: 0.6, ry: Math.PI / 2 }).into(k, kg); unicorn(0, 0).put({ x: 2.6, ry: Math.PI / 2 + 0.7 }).into(k, kg); unicorn(1, 1).put({ x: -3.4, ry: 2.4 }).into(k, kg);
    weeper(0).put({ x: 4, z: 0.5 }).into(k, kg); weeper(1).put({ x: 4.6, z: 0.5 }).into(k, kg); weeper(2).put({ x: 5.2, z: 0.5 }).into(k, kg);
  });
  return out;
}
