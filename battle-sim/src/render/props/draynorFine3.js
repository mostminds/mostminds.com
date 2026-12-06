// Finer versions of some Draynor pieces: see the end of draynor.js.
// Here: the doors and gates, the crypt furniture, and the pieces of the grounds (graves, gallows, fountains, statues).
export default function fine(K, base) {
  const { THREE, piece, hash, vOf, faceOf, archGeo, archShape, planarUV, C } = K;
  const { MAHOG, WOOD, GOLD, BRASS, IRON, CRIMSON, MIDNIGHT, HONEY, SLATE, BONE, CREAM, FLAME, YEW, BOOKS } = C;

  // ---------- small helpers ----------
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const at = (g, x, y, z) => { g.translate(x, y, z); return g; };
  const flat = (g) => { const f = g.index ? g.toNonIndexed() : g; f.computeVertexNormals(); return f; };
  /** a faceted lump: an icosahedron of detail d, stretched and placed */
  const ico = (r, d, x, y, z, sx = 1, sy = 1, sz = 1) => { const g = new THREE.IcosahedronGeometry(r, d); g.scale(sx, sy, sz); return at(g, x, y, z); };
  /** a turned profile: [radius, height] pairs from the bottom up */
  const lathe = (pts, seg = 10) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(r, 0.0005), y)), seg);
  /** push a turned shape in and out round its axis: flutes, gadroons, folds of cloth. amt may be a function of height */
  const ripple = (g, n, amt, ph = 0) => {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z); if (r < 1e-4) continue;
      const a = typeof amt === 'function' ? amt(p.getY(i)) : amt, f = 1 + a * Math.cos(n * Math.atan2(z, x) + ph);
      p.setX(i, x * f); p.setZ(i, z * f);
    }
    g.computeVertexNormals(); return g;
  };
  /** a round bar from a to b */
  const rod = (a, b, r, seg = 4, r2 = r, cap = false, spin = 0) => {
    const d = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length() || 0.001;
    const g = new THREE.CylinderGeometry(r2, r, L, seg, 1, !cap); if (spin) g.rotateY(spin); g.translate(0, L / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()));
    return at(g, a[0], a[1], a[2]);
  };
  /** a square timber from a to b */
  const beam = (a, b, w) => flat(rod(a, b, w * 0.7071, 4, w * 0.7071, true, Math.PI / 4));
  /** a bent bar through points */
  const tube = (pts, r, seg = 4, closed = false, n = 0) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(p[0], p[1], p[2])), closed), n || pts.length * 2, r, seg, closed);
  /** the points of a scroll in the x-y plane */
  const spiral = (cx, cy, z, r0, r1, a0, a1, n = 10) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, a = a0 + (a1 - a0) * t, r = r0 + (r1 - r0) * t; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r, z]; });
  /** a box about its own centre, turned */
  const xb = (w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz); return at(g, x, y, z); };
  const swap = (g) => { for (const a of Object.values(g.attributes)) { const n = a.itemSize, arr = a.array; for (let i = 0; i < a.count; i += 3) for (let j = 0; j < n; j++) { const p = (i + 1) * n + j, q = (i + 2) * n + j, v = arr[p]; arr[p] = arr[q]; arr[q] = v; } } return g; };
  /** a shape seen from within: only its far wall shows, so what stands inside it is seen */
  const inside = (g) => swap(g.index ? g.toNonIndexed() : g);
  /** build parts in their own frame, then lean, turn, scale (or mirror) and place them all */
  const sub = (k, o, fn) => {
    const t = new k.constructor(); fn(t);
    const s = o.s ?? 1, sc = V((o.sx ?? 1) * s, (o.sy ?? 1) * s, (o.sz ?? 1) * s);
    const m = new THREE.Matrix4().compose(V(o.x || 0, o.y || 0, o.z || 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')), sc);
    const mirror = sc.x * sc.y * sc.z < 0;
    for (const p of t.parts) { p.applyMatrix4(m); if (mirror) swap(p); k.parts.push(p); }
    t.parts = []; return k;
  };
  /** a nail head or boss: a little pyramid pointing along z (dz 1 or -1) or up (dz 0) */
  const stud = (k, x, y, z, r, hex, kk = 1, dz = 1) => { const g = new THREE.ConeGeometry(r, r * 0.9, 4); if (dz) g.rotateX(dz * Math.PI / 2); return k.add(at(g, x, y, z), hex, kk); };
  const torus = (r, t, x, y, z, rx = 0, ry = 0, seg = 10, arc = Math.PI * 2, rad = 4) => { const g = new THREE.TorusGeometry(r, t, rad, seg, arc); if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); return at(g, x, y, z); };
  /** a small flame */
  const fl = (kg, x, y, z, s = 1, col = FLAME) => { kg.cone(0.03 * s, 0.1 * s, x, y, z, col, 1, 5); kg.add(ico(0.022 * s, 0, x, y + 0.025 * s, z), 0xfff0c0, 1); };
  const taper = (k, kg, x, y, z, h = 0.12) => { k.cyl(0.016, 0.019, h, x, y, z, CREAM, 1, 5); fl(kg, x, y + h, z, 0.8); };
  /** a spray of ivy on an upright face, w by h, its foot at y, turned ry */
  const ivy = (tk, w, h, x, y, z, ry = 0) => { const g = new THREE.PlaneGeometry(w, h); if (ry) g.rotateY(ry); tk.geo(at(g, x, y + h / 2, z), 'ivy', { cut: true }); };
  const moss = (k, x, y, z, r = 0.1, sy = 0.4, kk = 0.8) => k.add(ico(r, 0, x, y, z, 1, sy, 1), 0x2a4a2a, kk);
  const STONE_L = 0x9a968c, STONE_D = 0x7a766c, RUST = 0x6a3a22, MOSS = 0x2a4a2a, WATER = 0xbad8e8;

  const out = {};

  // ---------- doors ----------
  // doors: iron-banded oak in a moulded stone surround; the great door is a pair of panelled leaves under a carved tympanum
  out.drDoor = (def, w, h, place) => {
    const len = Math.max(w, h), f = faceOf(place) | (w >= h ? 0 : 1);
    return piece(`f:door:${len}:${def.color}`, (k, kg, tk) => {
      const great = len >= 5, dh = great ? 2.0 : 1.9, W = len - 0.45, LH = dh - 0.17, LS = dh - 0.58, wood = def.color || 0x2a1a10;
      const top = (u) => { const t = Math.sqrt(Math.max(0, 1 - 2 * Math.abs(u) / W)); return LH - (LH - LS) * (1 - t) * (1 - t); };
      // the stone surround, an inner order, plinth blocks, imposts and a keystone
      const sh = archShape(len - 0.05, dh, dh - 0.4); sh.holes.push(archShape(len - 0.37, dh - 0.13, dh - 0.56));
      const fr = new THREE.ExtrudeGeometry(sh, { depth: 0.4, bevelEnabled: false, curveSegments: 6 }); fr.translate(0, 0, -0.2); tk.geo(planarUV(fr, 1.4), 'honey');
      const s2 = archShape(len - 0.36, dh - 0.125, dh - 0.555); s2.holes.push(archShape(W - 0.04, LH - 0.02, LS - 0.02));
      const f2 = new THREE.ExtrudeGeometry(s2, { depth: 0.26, bevelEnabled: false, curveSegments: 6 }); f2.translate(0, 0, -0.13); k.add(f2, HONEY, 0.72);
      for (const sx of [-1, 1]) k.box(0.19, 0.2, 0.45, sx * (len / 2 - 0.115), 0, 0, HONEY, 0.85).box(0.18, 0.05, 0.44, sx * (len / 2 - 0.115), dh - 0.46, 0, HONEY, 1.1);
      k.box(0.2, 0.15, 0.45, 0, dh - 0.145, 0, HONEY, 1.12).box(0.12, 0.05, 0.47, 0, dh - 0.11, 0, HONEY, 0.8);
      // the leaf: planks, each its own shade
      k.add(archGeo(W, LH, LS, 0.07), wood, 0.5);
      const pw = W / Math.round(W / 0.21);
      for (let i = 0, u = -W / 2; i < Math.round(W / pw); i++, u += pw) { const hh = Math.min(top(u + 0.01), top(u + pw - 0.01)) - 0.012; k.box(pw - 0.014, hh, 0.1, u + pw / 2, 0.005, 0, wood, 0.9 + hash(i, len) * 0.5); }
      for (const s of [1, -1]) {
        const P = (wd, ht, dp, x, y, hex, kk = 1) => k.box(wd, ht, dp, x, y, s * (0.05 + dp / 2), hex, kk);
        const N = (x, y, r = 0.016, hex = IRON, kk = 2.6, lift = 0.018) => stud(k, x, y, s * (0.05 + lift + r * 0.4), r, hex, kk, s);
        const strap = (x0, dir, y, L) => { // a strap hinge: a tapering band, a spear end between two curls, nail heads
          P(L, 0.07, 0.018, x0 + dir * L / 2, y, IRON, 1.7);
          k.add(xb(0.1, 0.1, 0.018, x0 + dir * L, y + 0.035, s * 0.059, 0, 0, Math.PI / 4), IRON, 1.7);
          for (const c of [-1, 1]) k.add(tube(spiral(x0 + dir * (L - 0.07), y + 0.035 + c * 0.075, s * 0.06, 0.05, 0.02, c * -Math.PI / 2, c * -Math.PI / 2 + dir * c * 3.4, 3), 0.011, 3, false, 5), IRON, 1.7);
          for (let u = 0.08; u < L; u += 0.2) N(x0 + dir * u, y + 0.035);
        };
        const ringPull = (x, y) => { k.add(ico(0.05, 0, x, y, s * 0.075, 1, 1, 0.6), BRASS, 0.9); k.add(torus(0.075, 0.014, x, y - 0.07, s * 0.1, 0.25 * s), BRASS, 1.1); };
        if (!great) {
          for (const y of [0.2, 0.7, 1.18]) strap(-W / 2 + 0.02, 1, y, W * 0.7);
          P(W - 0.04, 0.08, 0.014, 0, 0.02, IRON, 1.5); for (let u = -W / 2 + 0.12; u < W / 2; u += 0.26) N(u, 0.06, 0.014, IRON, 2.6, 0.014);
          P(0.05, LS - 0.1, 0.014, W / 2 - 0.045, 0.1, IRON, 1.5); for (let y = 0.2; y < LS - 0.05; y += 0.24) N(W / 2 - 0.045, y, 0.013, IRON, 2.6, 0.014);
          P(0.17, 0.26, 0.02, W / 2 - 0.27, 0.8, IRON, 1.9);
          P(0.03, 0.07, 0.022, W / 2 - 0.27, 0.86, 0x050505); ringPull(W / 2 - 0.27, 1.03);
          for (const [dx, dy] of [[-0.065, 0.02], [0.065, 0.02], [-0.065, 0.22], [0.065, 0.22]]) N(W / 2 - 0.27 + dx, 0.8 + dy, 0.012, IRON, 3, 0.02);
          // a barred peep-hole
          P(0.3, 0.2, 0.012, 0, 1.4, 0x040404);
          P(0.36, 0.035, 0.03, 0, 1.375, IRON, 1.8); P(0.36, 0.035, 0.03, 0, 1.595, IRON, 1.8); P(0.035, 0.22, 0.03, -0.165, 1.39, IRON, 1.8); P(0.035, 0.22, 0.03, 0.165, 1.39, IRON, 1.8);
          for (const u of [-0.075, 0, 0.075]) k.add(rod([u, 1.4, s * 0.072], [u, 1.6, s * 0.072], 0.011, 4), IRON, 2.2);
        } else {
          const yT = 1.36, lw = W / 2 - 0.03, pwid = (lw - 0.36) / 2;
          for (const sx of [-1, 1]) {
            const cx = sx * (0.03 + lw / 2);
            // stiles, a muntin and three rails
            P(0.13, yT, 0.022, sx * 0.095, 0, wood, 1.75); P(0.13, yT, 0.022, sx * (W / 2 - 0.065), 0, wood, 1.75); P(0.1, yT, 0.022, cx, 0, wood, 1.65);
            for (const [y, hh] of [[0, 0.2], [0.62, 0.12], [1.24, 0.12]]) P(lw, hh, 0.02, cx, y, wood, 1.55);
            // fielded panels: linenfold above, a diamond boss below
            for (const c of [0, 1]) {
              const px = sx * (0.16 + pwid / 2 + c * (pwid + 0.1));
              P(pwid - 0.07, 0.34, 0.016, px, 0.24, wood, 1.3); k.add(xb(0.16, 0.16, 0.02, px, 0.41, s * 0.074, 0, 0, Math.PI / 4), wood, 1.9); N(px, 0.41, 0.03, GOLD, 0.9, 0.034);
              P(pwid - 0.07, 0.42, 0.016, px, 0.78, wood, 1.3); for (const dx of [-0.3, -0.1, 0.1, 0.3]) P(pwid * 0.14, 0.34, 0.016, px + dx * pwid, 0.82, wood, 1.8 + dx);
            }
            for (const y of [0.065, 0.645, 1.265]) strap(sx * (W / 2 - 0.01), -sx, y, 0.62);
            P(lw - 0.04, 0.09, 0.008, cx, 0.012, BRASS, 0.55);
            ringPull(sx * 0.34, 0.71);
          }
          // the iron astragal where the leaves meet, and the lock
          P(0.07, yT, 0.03, 0, 0, IRON, 1.7); for (let y = 0.1; y < yT; y += 0.21) N(0, y, 0.016, IRON, 2.8, 0.03);
          P(0.14, 0.2, 0.014, 0.2, 0.9, BRASS, 0.75); P(0.025, 0.06, 0.016, 0.2, 0.96, 0x050505);
          // the transom and the tympanum over it: a carved shield between blind lights, a gilt bead following the head
          k.box(W, 0.09, 0.03, 0, yT, s * 0.065, wood, 1.9).box(W, 0.022, 0.04, 0, yT + 0.09, s * 0.07, GOLD, 0.8);
          for (let u = -W / 2 + 0.15; u < W / 2; u += 0.36) k.box(0.1, 0.03, 0.012, u, yT + 0.03, s * 0.086, wood, 1.2);
          const cg = new THREE.PlaneGeometry(0.46, 0.33); if (s < 0) cg.rotateY(Math.PI); tk.geo(at(cg, 0, yT + 0.29, s * 0.058), 'carve');
          P(0.52, 0.02, 0.012, 0, yT + 0.112, GOLD, 0.7);
          for (const sx of [-1, 1]) for (let i = 0; i < 6; i++) {
            const u = sx * (0.3 + i * 0.33), hh = top(u) - yT - 0.16; if (hh < 0.06) break;
            P(0.035, hh, 0.02, u, yT + 0.112, wood, 1.9);
            const um = u + sx * 0.165, hm = top(um + sx * 0.1) - yT - 0.2; if (hm > 0.1 && i < 5) { N(um, yT + 0.112 + hm * 0.55, 0.035, GOLD, 0.85, 0.01); P(0.2, hm, 0.006, um, yT + 0.13, 0x0a0806); }
          }
          const bead = []; for (let i = 0; i <= 14; i++) { const u = -W / 2 + 0.12 + (i / 14) * (W - 0.24); bead.push([u, top(u) - 0.05, s * 0.062]); }
          k.add(tube(bead, 0.014, 3, false, 20), GOLD, 0.85);
        }
      }
    }, f);
  };

  // the bookcase that is a door: a mahogany press of four shelves, one book standing proud of its fellows
  out.drSecret = (def, w, h, place) => piece('f:secret', (k, kg) => {
    k.box(1.9, 1.95, 0.05, 0, 0, -0.175, MAHOG, 0.8);
    for (const sx of [-1, 1]) {
      k.box(0.08, 1.95, 0.4, sx * 0.91, 0, 0, MAHOG, 1.15).box(0.1, 0.14, 0.42, sx * 0.9, 0, 0, MAHOG, 1.4).box(0.1, 0.05, 0.42, sx * 0.9, 1.72, 0, WOOD, 1.3);
      for (const dx of [-0.02, 0, 0.02]) k.box(0.008, 1.5, 0.01, sx * 0.91 + dx, 0.18, 0.2, 0x0a0504);
    }
    k.box(1.9, 0.13, 0.4, 0, 0, 0, MAHOG, 0.9).box(1.74, 0.025, 0.42, 0, 0.13, 0, WOOD, 1.25).box(1.5, 0.07, 0.01, 0, 0.03, 0.2, MAHOG, 1.5);
    k.box(1.9, 0.09, 0.4, 0, 1.77, 0, MAHOG, 1.0).box(1.9, 0.09, 0.44, 0, 1.86, 0, MAHOG, 1.3).box(1.9, 0.02, 0.45, 0, 1.845, 0, GOLD, 0.7);
    for (let u = -0.84; u < 0.86; u += 0.105) k.box(0.05, 0.04, 0.03, u, 1.8, 0.205, WOOD, 1.5);
    k.add(xb(0.34, 0.07, 0.012, 0, 1.815, 0.205), GOLD, 0.6);
    const ys = [0.155, 0.58, 0.99, 1.39];
    const row = (x0, x1, y, hh, seed) => {
      let x = x0, i = 0;
      while (x < x1 - 0.03) {
        const bw = Math.min(0.04 + hash(i, seed) * 0.045, x1 - x), bh = hh * (0.72 + hash(seed, i) * 0.28), dz = hash(i, seed + 3) * 0.04;
        k.box(bw * 0.92, bh, 0.26, x + bw / 2, y, 0.03 - dz, BOOKS[Math.floor(hash(i * 3, seed) * BOOKS.length)], 0.8 + hash(i, 7 + seed) * 0.45);
        if (i % 3 === 0) k.box(bw * 0.92 + 0.002, 0.018, 0.01, x + bw / 2, y + bh * 0.74, 0.158 - dz, GOLD, 0.9);
        x += bw; i++;
      }
    };
    ys.forEach((y, s) => k.box(1.74, 0.035, 0.36, 0, y - 0.035, 0, WOOD, 1.1));
    row(-0.86, 0.86, ys[0], 0.36, 3);
    row(-0.86, -0.1, ys[1], 0.33, 14); row(0.2, 0.86, ys[1], 0.33, 15);
    // a skull between the books
    k.add(ico(0.075, 1, 0.05, ys[1] + 0.09, 0.04, 0.95, 1, 1.1), BONE, 0.9); k.box(0.08, 0.04, 0.07, 0.05, ys[1], 0.07, BONE, 0.75);
    for (const dx of [-0.028, 0.028]) k.box(0.028, 0.026, 0.01, 0.05 + dx, ys[1] + 0.08, 0.12, 0x0a0806);
    row(-0.86, 0.3, ys[2], 0.32, 25);
    // a pile lying flat, a candle stub on it
    for (let i = 0; i < 4; i++) k.box(0.3 - i * 0.03, 0.045, 0.24, 0.6, ys[2] + i * 0.05, 0.02, BOOKS[(i * 2 + 1) % BOOKS.length], 0.9 + i * 0.1);
    k.cyl(0.05, 0.06, 0.015, 0.6, ys[2] + 0.2, 0.04, BRASS, 1, 6); taper(k, kg, 0.6, ys[2] + 0.215, 0.04, 0.06);
    row(-0.86, -0.32, ys[3], 0.3, 36); row(-0.16, 0.86, ys[3], 0.3, 37);
    // the book that works the catch, tipped out; and one fallen aslant
    k.add(xb(0.07, 0.3, 0.24, -0.24, ys[3] + 0.16, 0.1, 0.32), CRIMSON, 1.5); k.add(xb(0.072, 0.03, 0.01, -0.24, ys[3] + 0.26, 0.245, 0.32), GOLD, 1);
    k.add(xb(0.05, 0.3, 0.24, 0.36, ys[2] + 0.15, 0.02, 0, 0, -0.35), 0x1a3a6a, 1.1);
    // a brass pull on the leading stile, and the plain panelled back
    k.add(tube([[0.91, 0.78, 0.2], [0.91, 0.82, 0.245], [0.91, 1.02, 0.245], [0.91, 1.06, 0.2]], 0.014, 4), BRASS, 1.1);
    for (const sx of [-1, 1]) for (let r = 0; r < 3; r++) k.box(0.76, 0.48, 0.02, sx * 0.44, 0.2 + r * 0.56, -0.205, MAHOG, 1.2).box(0.6, 0.32, 0.02, sx * 0.44, 0.28 + r * 0.56, -0.213, MAHOG, 0.9);
  }, faceOf(place));

  // a rusted iron door: riveted plates in a heavy frame, a barred spy-hole, a draw bolt and a lock box
  out.drIronDoor = (def, w, h, place) => piece('f:irondoor', (k) => {
    const FR = 0x2a2420, PL = 0x4a2a1e;
    for (const sx of [-1, 1]) { k.box(0.09, 1.95, 0.24, sx * 0.455, 0, 0, FR, 1.1); for (let y = 0.2; y < 1.9; y += 0.3) for (const s of [1, -1]) stud(k, sx * 0.455, y, s * 0.126, 0.02, FR, 1.9, s); }
    k.box(1, 0.11, 0.24, 0, 1.84, 0, FR, 1.25).box(1, 0.04, 0.24, 0, 0, 0, FR, 0.8).box(0.84, 1.8, 0.08, 0, 0.04, 0, PL, 0.7);
    for (const s of [1, -1]) {
      const P = (wd, ht, dp, x, y, hex, kk = 1) => k.box(wd, ht, dp, x, y, s * (0.04 + dp / 2), hex, kk);
      // three plates, each rusted its own shade, lapped by riveted bands
      P(0.8, 0.56, 0.012, 0, 0.08, PL, 0.95); P(0.8, 0.56, 0.012, 0, 0.66, PL, 1.2); P(0.8, 0.56, 0.012, 0, 1.24, PL, 0.85);
      for (const y of [0.05, 0.62, 1.2, 1.76]) { P(0.84, 0.06, 0.024, 0, y, RUST, 1.0); for (let u = -0.36; u < 0.4; u += 0.12) stud(k, u, y + 0.03, s * 0.07, 0.016, 0x8a5a2a, 1.1, s); }
      for (const sx of [-1, 1]) P(0.05, 1.76, 0.02, sx * 0.395, 0.05, RUST, 0.85);
      for (const [x, y, l] of [[-0.2, 0.3, 0.3], [0.12, 0.2, 0.42], [0.3, 0.85, 0.2], [-0.3, 0.9, 0.26], [0.05, 1.3, 0.1]]) P(0.02, l, 0.014, x, y, 0x9a5a2a, 0.9);
      // the spy-hole
      P(0.3, 0.2, 0.014, 0, 1.4, 0x040404); P(0.36, 0.03, 0.03, 0, 1.375, FR, 1.6); P(0.36, 0.03, 0.03, 0, 1.6, FR, 1.6); P(0.03, 0.25, 0.03, -0.165, 1.375, FR, 1.6); P(0.03, 0.25, 0.03, 0.165, 1.375, FR, 1.6);
      for (const u of [-0.08, 0, 0.08]) k.add(rod([u, 1.4, s * 0.062], [u, 1.6, s * 0.062], 0.012, 4), IRON, 2.4);
    }
    // on the front: a draw bolt in two staples, a lock box with its keyhole, hinge barrels
    k.add(rod([-0.05, 0.98, 0.085], [0.47, 0.98, 0.085], 0.022, 5, 0.022, true), IRON, 2.6);
    for (const x of [0.06, 0.3]) k.box(0.05, 0.09, 0.05, x, 0.935, 0.085, FR, 1.8);
    k.box(0.025, 0.1, 0.025, 0.0, 0.98, 0.1, IRON, 2.6);
    k.box(0.18, 0.2, 0.06, 0.27, 0.68, 0.08, 0x8a5a2a, 0.8).box(0.03, 0.07, 0.01, 0.27, 0.74, 0.14, 0x050505).cyl(0.025, 0.025, 0.012, 0.27, 0.8, 0.14, 0x050505, 1, 6);
    for (const y of [0.25, 0.95, 1.6]) k.cyl(0.03, 0.03, 0.16, -0.41, y, 0.13, FR, 2, 6).box(0.2, 0.05, 0.02, -0.31, y + 0.055, 0.105, FR, 1.9);
  }, faceOf(place));

  // a barred gate in the vault: spiked bars with collars, a wicket in the middle with its lock box and padlock
  out.drBars = (def, w, h) => piece(`f:bars:${Math.max(w, h)}`, (k) => {
    const len = Math.max(w, h), n = Math.round((len - 0.24) / 0.18), sp = (len - 0.24) / n;
    k.box(len, 0.09, 0.12, 0, 0, 0, IRON, 1.3).box(len, 0.08, 0.12, 0, 1.82, 0, IRON, 1.5).box(len, 0.05, 0.08, 0, 0.98, 0, IRON, 1.6).box(len, 0.03, 0.06, 0, 1.6, 0, IRON, 1.6);
    for (const sx of [-1, 1]) k.box(0.08, 1.9, 0.12, sx * (len / 2 - 0.04), 0, 0, IRON, 1.4);
    for (let i = 0; i <= n; i++) {
      const u = -len / 2 + 0.12 + i * sp;
      k.add(rod([u, 0.05, 0], [u, 1.9, 0], 0.021, 5), IRON, i % 2 ? 1.5 : 1.9).cone(0.038, 0.12, u, 1.9, 0, IRON, 2.2, 4);
      k.cyl(0.034, 0.034, 0.04, u, 1.86, 0, IRON, 2.6, 4);
      if (i % 2) k.cyl(0.033, 0.033, 0.05, u, 0.5, 0, IRON, 2.6, 4); else k.cyl(0.033, 0.033, 0.05, u, 1.3, 0, IRON, 2.6, 4);
      if (i < n && i % 2 === 0) k.add(torus(sp / 2 - 0.02, 0.011, u + sp / 2, 1.72, 0, 0, 0, 8), IRON, 2.2);
    }
    // the wicket: heavier stiles, hinge barrels, the lock and a hanging padlock
    const g = Math.min(0.54, len / 2 - 0.4);
    for (const sx of [-1, 1]) k.box(0.055, 1.78, 0.1, sx * g, 0.06, 0, IRON, 2.0);
    for (const y of [0.3, 1.0, 1.55]) k.cyl(0.035, 0.035, 0.14, -g, y, 0.06, IRON, 2.8, 6);
    k.box(0.2, 0.22, 0.15, g, 0.88, 0, IRON, 2.3).box(0.08, 0.1, 0.16, g, 0.94, 0, BRASS, 0.6).box(0.02, 0.05, 0.17, g, 0.96, 0, 0x040404);
    k.add(torus(0.035, 0.01, g + 0.05, 0.86, 0.085, 0, 0, 6, Math.PI), IRON, 3).box(0.09, 0.09, 0.035, g + 0.05, 0.77, 0.085, BRASS, 0.7);
    for (const sx of [-1, 1]) for (const y of [0.045, 1.86]) for (const s of [1, -1]) stud(k, sx * (len / 2 - 0.04), y, s * 0.064, 0.02, IRON, 3, s);
  }, w >= h ? 0 : 1);

  // a roof truss: a tie beam on wall posts with knee braces, principals rising to a king post, struts and iron straps
  out.drRafter = (def, w, h) => piece(`f:rafter:${Math.max(w, h)}`, (k) => {
    const L = Math.max(w, h), e = L / 2, ty = 2.0;
    k.box(L, 0.2, 0.2, 0, ty, 0, WOOD, 0.9);
    k.box(0.16, 0.8, 0.16, 0, ty + 0.2, 0, WOOD, 0.95).box(0.26, 0.1, 0.18, 0, ty + 0.2, 0, WOOD, 1.1).box(0.26, 0.12, 0.18, 0, ty + 0.84, 0, WOOD, 1.1);
    for (const s of [-1, 1]) {
      k.add(beam([s * (e - 0.08), ty + 0.16, 0], [s * 0.04, ty + 0.94, 0], 0.16), WOOD, 0.8);
      k.add(beam([s * 0.1, ty + 0.3, 0], [s * e * 0.5, ty + 0.2 + 0.72 * 0.5, 0], 0.1), WOOD, 1.05);
      if (L > 8) k.box(0.12, 0.72 * 0.3, 0.12, s * e * 0.72, ty + 0.2, 0, WOOD, 1.0);
      for (const t of [0.3, 0.62]) k.box(0.14, 0.14, 0.44, s * e * t, ty + 0.2 + 0.78 * (1 - t) + 0.04, 0, WOOD, 1.15);
      // the wall post on its pad, a moulded head, and a brace up to the beam
      const px = s * (e - 0.1);
      k.box(0.18, ty, 0.18, px, 0, 0, WOOD, 0.85).box(0.24, 0.24, 0.24, px, 0, 0, MAHOG, 1).box(0.24, 0.07, 0.24, px, ty - 0.1, 0, WOOD, 1.2);
      const bl = Math.min(0.8, e * 0.45);
      k.add(beam([px - s * 0.06, ty - bl - 0.1, 0], [px - s * (bl + 0.06), ty + 0.02, 0], 0.1), WOOD, 1.1);
      for (const z of [-1, 1]) { stud(k, px - s * 0.05, ty - 0.3, z * 0.092, 0.018, 0x8a6a4a, 1, z); stud(k, s * (e - 0.3), ty + 0.1, z * 0.102, 0.02, IRON, 3, z); }
    }
    // the iron stirrup at the king post's foot
    for (const z of [-1, 1]) { k.box(0.07, 0.42, 0.012, 0, ty - 0.02, z * 0.104, IRON, 2); stud(k, 0, ty + 0.3, z * 0.112, 0.02, IRON, 3, z); stud(k, 0, ty + 0.1, z * 0.112, 0.02, IRON, 3, z); }
    k.box(0.09, 0.012, 0.22, 0, ty - 0.03, 0, IRON, 2);
  }, w >= h ? 0 : 1);

  // ---------- the basements ----------
  // the hexagonal dais: two tiers of slate with gilt nosings, corner blocks, steps on the west and a runner up them
  out.drDais = (def, w, h) => piece(`f:dais:${w}x${h}`, (k, kg, tk) => {
    const R = Math.min(w, h) / 2, R2 = R * 0.72;
    const g1 = new THREE.CylinderGeometry(R, R + 0.1, 0.4, 6); g1.translate(0, 0.2, 0); tk.geo(planarUV(g1, 1.5), 'slate');
    const g2 = new THREE.CylinderGeometry(R2, R * 0.74, 0.4, 6); g2.translate(0, 0.6, 0); tk.geo(planarUV(g2, 1.5), 'slate');
    k.cyl(R + 0.12, R + 0.12, 0.05, 0, 0.38, 0, GOLD, 0.8, 6).cyl(R * 0.74 + 0.04, R * 0.74 + 0.04, 0.05, 0, 0.78, 0, GOLD, 0.8, 6).cyl(R + 0.16, R + 0.18, 0.06, 0, 0, 0, SLATE, 1.3, 6);
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      sub(k, { ry: a }, (t) => {
        // corner blocks with gilt caps; on each face a sunk panel and a boss
        t.box(0.2, 0.46, 0.2, 0, 0, R + 0.03, SLATE, 1.5).box(0.23, 0.03, 0.23, 0, 0.46, R + 0.03, GOLD, 0.9);
        t.box(0.16, 0.42, 0.16, 0, 0.4, R2 + 0.01, SLATE, 1.5).box(0.18, 0.025, 0.18, 0, 0.82, R2 + 0.01, GOLD, 0.9);
      });
      sub(k, { ry: a + Math.PI / 6 }, (t) => {
        const ap = R * 0.866, ap2 = R2 * 0.866;
        if (i !== 4) { t.add(xb(R * 0.62, 0.2, 0.02, 0, 0.19, ap + 0.05, -0.21), 0x14121a, 1); stud(t, 0, 0.19, ap + 0.07, 0.05, GOLD, 0.8, 1); t.add(xb(R2 * 0.6, 0.2, 0.02, 0, 0.6, ap2 + 0.02, -0.04), 0x14121a, 1); stud(t, 0, 0.6, ap2 + 0.035, 0.04, GOLD, 0.8, 1); }
        // the gilt line let into the top, and a rune that glows faintly
        t.box(R2 * 0.6, 0.006, 0.03, 0, 0.8, ap2 * 0.62, GOLD, 0.7);
      });
      sub(kg, { ry: a + Math.PI / 6 }, (t) => { t.box(0.14, 0.004, 0.035, 0, 0.802, R2 * 0.7, 0x6a8aff, 0.5).box(0.035, 0.004, 0.12, 0.03, 0.802, R2 * 0.7, 0x6a8aff, 0.5); });
      // a candle in a brass pan on four of the lower corners
      if (i !== 4 && i !== 5 && i % 3 !== 0) { const cx = Math.sin(a) * R * 0.88, cz = Math.cos(a) * R * 0.88; k.cyl(0.07, 0.05, 0.03, cx, 0.4, cz, BRASS, 1, 6); taper(k, kg, cx, 0.43, cz, 0.13); }
    }
    k.cyl(0.55, 0.55, 0.008, 0, 0.8, 0, GOLD, 0.55, 12).cyl(0.47, 0.47, 0.01, 0, 0.8, 0, 0x14121a, 1, 12);
    // the steps on the west, each with a gilt nosing
    const xa = -R * 0.866, xb2 = -R2 * 0.866, dd = (xb2 - xa) / 2;
    const steps = [[xa - 0.8, xa + 0.02, 0, 0.2, 1.7], [xa - 0.4, xa + 0.02, 0.2, 0.2, 1.56], [xa, xa + dd, 0.4, 0.2, 1.42], [xa + dd, xb2 + 0.02, 0.4, 0.4, 1.3]];
    for (const [x0, x1, y, hh, d] of steps) { k.box(x1 - x0, hh, d, (x0 + x1) / 2, y, 0, SLATE, 1.1 + y); k.box(0.04, 0.025, d, x0 + 0.02, y + hh - 0.02, 0, GOLD, 0.8); }
    // the runner: down the steps and across the top, gold-edged and fringed
    const run = (x0, x1, y) => k.box(x1 - x0, 0.012, 0.9, (x0 + x1) / 2, y, 0, CRIMSON, 1).box(x1 - x0, 0.008, 0.98, (x0 + x1) / 2, y, 0, GOLD, 0.8);
    run(xa - 0.8, xa - 0.4, 0.2); run(xa - 0.4, xa, 0.4); run(xa, xa + dd, 0.6); run(xa + dd, R * 0.1, 0.81);
    for (const [x, y0] of [[xa - 0.8, 0.0], [xa - 0.4, 0.2], [xa, 0.4], [xa + dd, 0.6]]) k.box(0.012, 0.2, 0.9, x - 0.006, y0 + 0.005, 0, CRIMSON, 0.8);
    for (let z = -0.42; z < 0.45; z += 0.07) k.box(0.07, 0.006, 0.02, R * 0.1 + 0.035, 0.81, z, GOLD, 1);
  });

  // the Count's sarcophagus under its canopy: an arcaded chest, his effigy on the lid, four turned posts and gathered drapes
  out.drCanopy = () => piece('f:canopy', (k, kg) => {
    const ST = 0x4a4850, STL = 0x5a5860, STD = 0x3a3840, BLK = 0x1a1a1e;
    k.box(1.44, 0.08, 2.44, 0, 0, 0, STD, 1.2).box(1.2, 0.62, 2.2, 0, 0.08, 0, ST).box(1.3, 0.06, 2.3, 0, 0.08, 0, STL, 1.1);
    // blind arcades down both sides, a roundel at each end
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const z = -0.8 + i * 0.4, a = archGeo(0.28, 0.42, 0.26, 0.03); a.rotateY(Math.PI / 2); k.add(at(a, sx * 0.6, 0.18, z), 0x16141a, 1);
        k.box(0.03, 0.2, 0.05, sx * 0.615, 0.2, z, GOLD, 0.6);
        k.box(0.03, 0.05, 0.14, sx * 0.615, 0.32, z, GOLD, 0.6);
      }
      for (let i = 0; i <= 5; i++) k.cyl(0.028, 0.028, 0.44, sx * 0.615, 0.16, -1.0 + i * 0.4, STL, 1.25, 5).box(0.07, 0.04, 0.08, sx * 0.615, 0.6, -1.0 + i * 0.4, STL, 1.3);
      k.add(torus(0.2, 0.025, 0, 0.42, sx * 1.105, 0, 0, 12), STL, 1.3); k.add(torus(0.1, 0.02, 0, 0.42, sx * 1.105, 0, 0, 4), GOLD, 0.7);
    }
    for (const [x, z] of [[-0.56, -1.06], [0.56, -1.06], [-0.56, 1.06], [0.56, 1.06]]) k.add(ico(0.1, 0, x, 0.07, z, 1, 0.7, 1), GOLD, 0.6);
    // the lid in three steps, edged in gold
    k.box(1.3, 0.1, 2.3, 0, 0.7, 0, STL).box(1.1, 0.1, 2.1, 0, 0.8, 0, STD).box(0.9, 0.05, 1.9, 0, 0.9, 0, 0x2a2830).box(0.94, 0.012, 1.94, 0, 0.9, 0, GOLD, 0.7);
    // the effigy: a cloaked man laid out, hands crossed over a red stone, his head on a pillow
    const EF = 0x6a6870;
    k.box(0.4, 0.07, 0.3, 0, 0.95, -0.72, CRIMSON, 0.9).add(ico(0.115, 1, 0, 1.1, -0.72, 0.9, 0.95, 1.1), EF, 1.2);
    k.box(0.03, 0.03, 0.06, 0, 1.2, -0.7, EF, 1.3).box(0.12, 0.012, 0.02, 0, 1.19, -0.76, 0x2a2830);
    for (const sx of [-1, 1]) k.add(xb(0.05, 0.2, 0.3, sx * 0.17, 1.06, -0.66, 0, 0, sx * -0.3), 0x2a2830, 1.1);
    k.add(xb(0.46, 0.16, 0.62, 0, 1.03, -0.3, -0.03), EF, 1.05).add(xb(0.38, 0.13, 0.8, 0, 1.0, 0.36, 0.04), EF, 0.95).add(xb(0.3, 0.2, 0.1, 0, 1.03, 0.8, -0.2), EF, 1.1);
    for (const sx of [-1, 1]) { k.add(xb(0.1, 0.09, 0.34, sx * 0.25, 1.07, -0.36, 0, sx * 0.2), EF, 1.15); k.add(xb(0.3, 0.07, 0.09, sx * 0.08, 1.14, -0.24, 0, sx * 0.35), EF, 1.25); }
    for (let i = 0; i < 5; i++) k.add(xb(0.02, 0.012, 0.74, -0.14 + i * 0.07, 1.068, 0.36, 0.04), EF, 0.7);
    k.add(torus(0.045, 0.012, 0, 1.175, -0.24, Math.PI / 2, 0, 6), GOLD, 1); kg.add(ico(0.035, 0, 0, 1.18, -0.24), 0xff2a3a, 0.9);
    // the posts: turned, ringed in gold, with gilt finials
    const post = lathe([[0.09, 0.24], [0.1, 0.3], [0.055, 0.37], [0.07, 0.9], [0.09, 0.96], [0.05, 1.03], [0.065, 1.9], [0.09, 1.96], [0.055, 2.03], [0.07, 2.36]], 6);
    for (const [x, z] of [[-1.1, -1.3], [1.1, -1.3], [-1.1, 1.3], [1.1, 1.3]]) {
      k.box(0.2, 0.24, 0.2, x, 0, z, BLK, 1.3).add(at(post.clone(), x, 0, z), BLK, 1.7);
      k.cyl(0.095, 0.095, 0.03, x, 0.945, z, GOLD, 0.9, 6).cyl(0.095, 0.095, 0.03, x, 1.945, z, GOLD, 0.9, 6).cyl(0.05, 0.08, 0.06, x, 2.45, z, GOLD, 0.8, 6).add(ico(0.07, 0, x, 2.53, z, 1, 1.15, 1), GOLD, 1);
      // the drapes, gathered to the post by a gold cord
      const dr = ripple(lathe([[0.2, 0.16], [0.17, 0.5], [0.1, 0.95], [0.11, 1.05], [0.19, 1.6], [0.2, 2.08]], 10), 5, 0.22, x + z); dr.scale(0.8, 1, 0.7);
      const ix = x - Math.sign(x) * 0.05, iz = z - Math.sign(z) * 0.1;
      k.add(at(dr, ix, 0, iz), MIDNIGHT, 1.25).cyl(0.105, 0.105, 0.035, ix, 0.98, iz, GOLD, 0.9, 6);
      k.add(rod([ix + Math.sign(x) * 0.1, 0.98, iz], [ix + Math.sign(x) * 0.13, 0.78, iz], 0.012, 3), GOLD, 1).cone(0.03, 0.09, ix + Math.sign(x) * 0.13, 0.7, iz, GOLD, 0.9, 4);
    }
    // the tester and its valance, scalloped and tasselled
    k.box(2.4, 0.1, 2.8, 0, 2.35, 0, BLK, 1.2).box(2.5, 0.035, 2.9, 0, 2.43, 0, GOLD, 0.7).box(2.2, 0.02, 2.6, 0, 2.34, 0, CRIMSON, 0.7);
    k.box(2.5, 0.3, 0.05, 0, 2.1, 1.4, MIDNIGHT).box(2.5, 0.3, 0.05, 0, 2.1, -1.4, MIDNIGHT).box(0.05, 0.3, 2.8, -1.2, 2.1, 0, MIDNIGHT).box(0.05, 0.3, 2.8, 1.2, 2.1, 0, MIDNIGHT);
    const scal = (x, z, alongX) => { const g = new THREE.ConeGeometry(0.14, 0.16, 4); g.rotateX(Math.PI); g.scale(alongX ? 1 : 0.2, 1, alongX ? 0.2 : 1); k.add(at(g, x, 2.03, z), MIDNIGHT, 1.2).cyl(0.012, 0.018, 0.08, x, 1.89, z, GOLD, 1, 3); };
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) scal(-1.1 + i * 0.275, s * 1.4, true);
    for (let i = 0; i < 10; i++) for (const s of [-1, 1]) scal(s * 1.2, -1.24 + i * 0.275, false);
    for (const s of [-1, 1]) { k.box(2.5, 0.025, 0.06, 0, 2.3, s * 1.4, GOLD, 0.8); k.box(0.06, 0.025, 2.8, s * 1.2, 2.3, 0, GOLD, 0.8); }
    // two iron candle stands at the head
    for (const sx of [-1, 1]) { const x = sx * 0.9, z = -0.75; k.cyl(0.1, 0.13, 0.04, x, 0, z, BLK, 1.6, 6).cyl(0.02, 0.025, 1.0, x, 0.04, z, BLK, 1.8, 5).cyl(0.035, 0.035, 0.04, x, 0.5, z, BLK, 2, 5).cyl(0.08, 0.03, 0.04, x, 1.04, z, BLK, 1.8, 6); taper(k, kg, x, 1.08, z, 0.16); }
  });

  // a crypt obelisk: a stepped base, a panelled die, the tapering shaft cut with runes that glow blue
  out.drObelisk = () => piece('f:obelisk', (k, kg) => {
    const ST = 0x5a5860, SL = 0x6a6870;
    k.box(0.6, 0.1, 0.6, 0, 0, 0, ST, 0.9).box(0.52, 0.09, 0.52, 0, 0.1, 0, ST, 1.15).box(0.44, 0.3, 0.44, 0, 0.19, 0, SL, 0.85).box(0.52, 0.05, 0.52, 0, 0.49, 0, SL, 1.15).box(0.46, 0.03, 0.46, 0, 0.54, 0, SL, 0.95);
    const sh = new THREE.CylinderGeometry(0.184, 0.27, 1.68, 4); sh.rotateY(Math.PI / 4); k.add(flat(at(sh, 0, 0.57 + 0.84, 0)), SL, 0.9);
    const py = new THREE.ConeGeometry(0.184, 0.3, 4); py.rotateY(Math.PI / 4); k.add(flat(at(py, 0, 2.4, 0)), SL, 1.05);
    k.box(0.39, 0.035, 0.39, 0, 0.62, 0, GOLD, 0.6).box(0.275, 0.03, 0.275, 0, 2.2, 0, GOLD, 0.6);
    const tip = new THREE.ConeGeometry(0.06, 0.1, 4); tip.rotateY(Math.PI / 4); k.add(at(tip, 0, 2.5, 0), GOLD, 0.9);
    for (let f = 0; f < 4; f++) {
      const half = (y) => 0.191 - (y - 0.57) / 1.68 * 0.061 + 0.004;
      sub(k, { ry: f * Math.PI / 2 }, (t) => { t.box(0.3, 0.18, 0.012, 0, 0.25, 0.22, SL, 0.55); if (f % 2) { t.add(xb(0.012, 0.34, 0.01, 0.06, 1.0, half(1.0), 0, 0, 0.3), 0x1a1a20, 1); t.add(xb(0.012, 0.2, 0.01, 0.0, 1.22, half(1.22), 0, 0, -0.5), 0x1a1a20, 1); } });
      // runes down each face: a few strokes apiece
      sub(kg, { ry: f * Math.PI / 2 }, (t) => {
        for (let i = 0; i < 5; i++) {
          const y = 0.8 + i * 0.27, z = half(y), s = 0.8 - i * 0.07, r = (a) => hash(f * 7 + i, a);
          t.add(xb(0.016 * s, 0.15 * s, 0.006, (r(1) - 0.5) * 0.06, y, z), 0x6a8aff, 0.7);
          t.add(xb(0.016 * s, 0.1 * s, 0.006, 0.03 * s, y + (r(2) - 0.5) * 0.06, z, 0, 0, r(3) > 0.5 ? 0.8 : -0.8), 0x6a8aff, 0.7);
          if (r(4) > 0.4) t.add(xb(0.09 * s, 0.014 * s, 0.006, 0, y + (r(5) - 0.5) * 0.1, z), 0x6a8aff, 0.7);
          if (r(6) > 0.6) t.add(xb(0.02 * s, 0.02 * s, 0.006, -0.04 * s, y - 0.05 * s, z, 0, 0, 0.78), 0x8aa8ff, 0.9);
        }
      });
    }
  });

  // a blue-marble column: an attic base, a veined shaft with entasis, a gilt capital of leaves and corner scrolls
  out.drColumn = () => piece('f:bluecol', (k) => {
    const BL = 0x2a3a6a, VEIN = 0x8a9ac8;
    k.box(0.7, 0.22, 0.7, 0, 0, 0, 0x2a2830).box(0.74, 0.04, 0.74, 0, 0, 0, 0x2a2830, 1.4);
    k.add(lathe([[0.34, 0.22], [0.37, 0.26], [0.34, 0.31], [0.295, 0.325], [0.32, 0.36], [0.3, 0.4], [0.275, 0.42]], 12), GOLD, 0.6);
    const R = (y) => 0.272 - Math.pow(Math.max(0, (y - 1.0) / 1.8), 1.6) * 0.04;
    k.add(lathe([0.42, 1.0, 1.6, 2.2, 2.78].map((y) => [R(y), y]), 12), BL, 1);
    for (const y of [1.0, 1.6, 2.2]) k.add(at(new THREE.CylinderGeometry(R(y) + 0.003, R(y) + 0.003, 0.012, 12, 1, true), 0, y, 0), 0x16204a, 1);
    // veins wandering up the marble
    for (let v = 0; v < 6; v++) {
      const pts = [], a0 = v * 1.1, y0 = 0.5 + hash(v, 1) * 1.2;
      for (let i = 0; i < 6; i++) { const y = y0 + i * 0.16, a = a0 + i * 0.22 * (v % 2 ? 1 : -1) + (hash(v, i) - 0.5) * 0.3; pts.push([Math.cos(a) * (R(y) + 0.001), y, Math.sin(a) * (R(y) + 0.001)]); }
      k.add(tube(pts, 0.007, 3, false, 7), VEIN, 0.55 + hash(v, 9) * 0.3);
    }
    k.cyl(0.25, 0.25, 0.04, 0, 2.76, 0, GOLD, 0.9, 12).add(lathe([[0.235, 2.8], [0.24, 2.92], [0.3, 3.06], [0.33, 3.1]], 12), GOLD, 0.6);
    for (let i = 0; i < 8; i++) sub(k, { ry: i * Math.PI / 4 }, (t) => {
      t.add(xb(0.12, 0.17, 0.025, 0, 2.89, 0.27, 0.3), GOLD, 0.85).add(xb(0.1, 0.05, 0.03, 0, 2.985, 0.315, 1.1), GOLD, 1);
      if (i % 2) { t.add(xb(0.1, 0.16, 0.025, 0, 3.0, 0.31, 0.45), GOLD, 0.75); const c = new THREE.CylinderGeometry(0.07, 0.07, 0.06, 7); c.rotateZ(Math.PI / 2); c.rotateY(Math.PI / 4); t.add(at(c, 0, 3.07, 0.43), GOLD, 0.95); t.add(ico(0.03, 0, 0.03, 3.07, 0.46), GOLD, 1.2).add(ico(0.03, 0, -0.03, 3.07, 0.46), GOLD, 1.2); }
      else stud(t, 0, 3.16, 0.352, 0.035, GOLD, 1.1, 1);
    });
    k.box(0.7, 0.08, 0.7, 0, 3.12, 0, GOLD, 0.75).box(0.62, 0.05, 0.62, 0, 3.2, 0, GOLD, 0.6);
  });

  // a warded cage: riveted base, barred sides and roof, a padlocked door, paper wards that glow, and something hunched inside
  out.drCage = () => piece('f:cage', (k, kg) => {
    k.box(1.7, 0.08, 1.7, 0, 0, 0, IRON, 1.3);
    for (const s of [-1, 1]) {
      k.box(1.7, 0.1, 0.09, 0, 0, s * 0.805, IRON, 1.9).box(0.09, 0.1, 1.7, s * 0.805, 0, 0, IRON, 1.9).box(1.7, 0.07, 0.08, 0, 1.56, s * 0.81, IRON, 1.9).box(0.08, 0.07, 1.7, s * 0.81, 1.56, 0, IRON, 1.9);
      k.box(1.64, 0.035, 0.03, 0, 0.8, s * 0.82, IRON, 2.2).box(0.03, 0.035, 1.64, s * 0.82, 0.8, 0, IRON, 2.2);
      for (const s2 of [-1, 1]) { k.box(0.075, 1.6, 0.075, s * 0.81, 0, s2 * 0.81, IRON, 1.7); k.add(ico(0.055, 0, s * 0.81, 1.66, s2 * 0.81), IRON, 2.4); }
      for (let i = 1; i < 7; i++) { const u = -0.805 + i * 0.23; k.add(rod([u, 0.08, s * 0.82], [u, 1.58, s * 0.82], 0.02, 5), IRON, 1.5 + (i % 2) * 0.4).add(rod([s * 0.82, 0.08, u], [s * 0.82, 1.58, u], 0.02, 5), IRON, 1.5 + (i % 2) * 0.4); }
      for (let u = -0.7; u < 0.75; u += 0.2) { stud(k, u, 0.1, s * 0.805, 0.02, IRON, 3, 0); stud(k, s * 0.805, 0.1, u, 0.02, IRON, 3, 0); }
    }
    // the roof: flat bars crossing, a boss and the lifting ring
    for (let i = -2; i <= 2; i++) k.box(1.62, 0.02, 0.045, 0, 1.6, i * 0.27, IRON, 1.6).box(0.045, 0.02, 1.62, i * 0.27, 1.585, 0, IRON, 2);
    k.cyl(0.09, 0.11, 0.05, 0, 1.6, 0, IRON, 2.4, 6).add(torus(0.13, 0.028, 0, 1.76, 0, 0, 0.5, 10, Math.PI * 2, 5), IRON, 2.2);
    // the door in the front, hinged on the left and padlocked
    for (const sx of [-1, 1]) k.box(0.05, 1.32, 0.05, sx * 0.36, 0.1, 0.845, IRON, 2.3);
    k.box(0.77, 0.05, 0.05, 0, 1.38, 0.845, IRON, 2.3).box(0.77, 0.05, 0.05, 0, 0.1, 0.845, IRON, 2.3);
    for (const y of [0.35, 1.15]) k.cyl(0.03, 0.03, 0.12, -0.36, y, 0.875, IRON, 2.8, 5);
    k.box(0.12, 0.1, 0.05, 0.36, 0.72, 0.89, IRON, 2.6).box(0.1, 0.11, 0.045, 0.36, 0.58, 0.9, BRASS, 0.8).add(torus(0.035, 0.011, 0.36, 0.69, 0.9, 0, 0, 6, Math.PI), IRON, 3);
    // the wards: slips of parchment tied to the bars, each with a mark that glows
    const ward = (x, y, z, ry) => { sub(k, { x, y, z, ry }, (t) => t.add(xb(0.1, 0.2, 0.008, 0, 0, 0.03, 0.1), 0xc8b890, 1).add(rod([0, 0.1, 0.03], [0, 0.16, 0], 0.006, 3), 0x6a1a1a, 1)); sub(kg, { x, y, z, ry }, (t) => t.add(xb(0.06, 0.06, 0.006, 0, 0.02, 0.04, 0.1, 0, 0.78), 0xb06aff, 0.9).add(xb(0.012, 0.07, 0.006, 0, -0.05, 0.036, 0.1), 0xb06aff, 0.9)); };
    for (let i = 0; i < 4; i++) ward(-0.6 + i * 0.4 + (i === 3 ? -0.06 : 0), 1.02 + (i % 2) * 0.16, 0.84, 0);
    ward(0.84, 1.1, 0.3, Math.PI / 2); ward(0.84, 0.95, -0.4, Math.PI / 2); ward(-0.84, 1.05, -0.2, -Math.PI / 2); ward(-0.84, 1.2, 0.45, -Math.PI / 2); ward(0.2, 1.1, -0.84, Math.PI); ward(-0.4, 0.98, -0.84, Math.PI);
    // the thing inside: a hunched back with a ridge of spines, a long head, a claw round the bars, red eyes
    const HIDE = 0x2a2420;
    k.add(ico(0.3, 1, -0.02, 0.36, 0, 1.15, 0.75, 0.95), HIDE, 1).add(ico(0.17, 0, -0.22, 0.24, 0.2), HIDE, 0.85).add(ico(0.17, 0, -0.22, 0.24, -0.2), HIDE, 0.85);
    k.add(ico(0.13, 1, 0.36, 0.44, 0.08, 1.2, 0.9, 0.9), HIDE, 1.25); { const sn = new THREE.ConeGeometry(0.07, 0.2, 5); sn.rotateZ(-Math.PI / 2 - 0.2); k.add(at(sn, 0.52, 0.4, 0.09), HIDE, 1.1); }
    for (const dz of [-0.06, 0.06]) { k.add(rod([0.3, 0.52, 0.08 + dz * 1.4], [0.24, 0.68, 0.08 + dz * 2.2], 0.035, 4, 0.004), HIDE, 1.3); kg.add(ico(0.022, 0, 0.455, 0.47, 0.085 + dz * 1.1), 0xff3a2a, 1); }
    for (let i = 0; i < 5; i++) k.add(rod([0.2 - i * 0.11, 0.55 - Math.abs(i - 1.5) * 0.02, 0], [0.17 - i * 0.12, 0.7 - Math.abs(i - 1.5) * 0.035, 0], 0.03, 4, 0.003), HIDE, 0.7);
    k.add(rod([0.18, 0.4, 0.2], [0.34, 0.3, 0.52], 0.045, 5, 0.035, true), HIDE, 1.1).add(rod([0.34, 0.3, 0.52], [0.42, 0.52, 0.8], 0.035, 5, 0.028, true), HIDE, 1.15);
    for (const d of [-0.035, 0, 0.035]) k.add(rod([0.42 + d, 0.52, 0.8], [0.42 + d * 1.6, 0.48, 0.88], 0.012, 3, 0.003), BONE, 0.8);
    k.add(rod([0.2, 0.3, -0.2], [0.42, 0.1, -0.3], 0.045, 5, 0.03, true), HIDE, 0.95);
    k.add(tube([[-0.3, 0.2, 0], [-0.52, 0.12, -0.15], [-0.62, 0.11, -0.42], [-0.45, 0.11, -0.6], [-0.3, 0.13, -0.5]], 0.028, 4, false, 10), HIDE, 0.8);
    // the floor: straw, old bones, a bowl
    for (let i = 0; i < 9; i++) k.add(xb(0.3, 0.012, 0.02, (hash(i, 1) - 0.5) * 1.2, 0.09, (hash(i, 2) - 0.5) * 1.2, 0, hash(i, 3) * 3, 0), 0x8a7a3a, 0.7 + hash(i, 4) * 0.5);
    k.add(rod([-0.6, 0.1, 0.45], [-0.35, 0.1, 0.62], 0.016, 4), BONE, 0.9).add(ico(0.03, 0, -0.6, 0.1, 0.45), BONE, 0.9).add(ico(0.03, 0, -0.35, 0.1, 0.62), BONE, 0.9);
    k.add(ico(0.075, 1, -0.55, 0.15, -0.5, 1, 0.9, 1.1), BONE, 0.85).box(0.03, 0.025, 0.01, -0.58, 0.15, -0.42, 0x0a0806).box(0.03, 0.025, 0.01, -0.52, 0.15, -0.42, 0x0a0806);
    k.cyl(0.11, 0.07, 0.05, 0.5, 0.08, -0.5, 0x5a5860, 1, 7).cyl(0.09, 0.09, 0.005, 0.5, 0.125, -0.5, 0x2a0a0a, 1, 7);
  });

  // specimen jars on a bench: each a glass of coloured spirit with something kept in it, lidded, sealed and labelled
  out.drJars = () => piece('f:jars', (k, kg, tk, gl) => {
    const TB = 0x5a4028;
    k.box(0.8, 0.04, 0.7, 0, 0.46, 0, TB, 1.25).box(0.72, 0.1, 0.62, 0, 0.36, 0, TB, 0.9).box(0.7, 0.025, 0.6, 0, 0.1, 0, TB, 0.8);
    for (const [x, z] of [[-0.35, -0.3], [0.35, -0.3], [-0.35, 0.3], [0.35, 0.3]]) k.box(0.07, 0.46, 0.07, x, 0, z, TB, 1.05).box(0.085, 0.05, 0.085, x, 0, z, TB, 0.7);
    k.box(0.36, 0.07, 0.012, 0, 0.375, 0.312, TB, 1.35).add(ico(0.02, 0, 0, 0.41, 0.33), BRASS, 1.1);
    // under the bench: stoppered bottles and a box
    for (const [x, z, c] of [[-0.2, 0.05, 0x2a4a3a], [-0.08, -0.1, 0x4a2a1a], [-0.24, -0.15, 0x3a3a5a]]) k.cyl(0.045, 0.05, 0.14, x, 0.125, z, c, 1.2, 6).cyl(0.018, 0.03, 0.05, x, 0.265, z, c, 1.4, 5).cyl(0.02, 0.02, 0.025, x, 0.315, z, 0x8a6a4a, 1, 5);
    k.box(0.22, 0.14, 0.2, 0.18, 0.125, 0, 0x3a2a1a, 1.2).box(0.23, 0.02, 0.21, 0.18, 0.265, 0, 0x3a2a1a, 1.6);
    const jar = (x, z, c, lid, what) => {
      gl.cyl(0.13, 0.13, 0.34, x, 0.5, z, 0x9ab8c8, 1, 10).cyl(0.095, 0.13, 0.05, x, 0.84, z, 0x9ab8c8, 1, 10);
      // the spirit: its far wall and its bed are coloured, so what floats in it shows against them
      kg.add(inside(at(new THREE.CylinderGeometry(0.118, 0.118, 0.27, 10, 1, true), x, 0.645, z)), c, 0.45);
      kg.cyl(0.118, 0.118, 0.008, x, 0.505, z, c, 0.3, 10).add(torus(0.112, 0.008, x, 0.78, z, Math.PI / 2, 0, 10, Math.PI * 2, 3), c, 0.8);
      k.cyl(0.135, 0.14, 0.02, x, 0.5, z, 0x1a1a1e, 1.5, 10);
      if (lid === 0) k.cyl(0.105, 0.105, 0.035, x, 0.89, z, IRON, 1.8, 10).cyl(0.03, 0.04, 0.03, x, 0.925, z, IRON, 2.4, 5);
      else if (lid === 1) k.cyl(0.085, 0.095, 0.06, x, 0.88, z, 0x8a6a4a, 1, 8).cyl(0.1, 0.1, 0.015, x, 0.885, z, 0x7a1a1a, 1, 8).box(0.02, 0.05, 0.012, x + 0.05, 0.84, z + 0.085, 0x7a1a1a);
      else k.cyl(0.11, 0.1, 0.03, x, 0.885, z, 0xc8b890, 0.9, 8).cyl(0.1, 0.1, 0.012, x, 0.875, z, 0x4a3a2a, 1, 8);
      // a paper label, written on
      k.box(0.11, 0.09, 0.006, x, 0.6, z + 0.131, CREAM, 0.9).box(0.07, 0.008, 0.008, x, 0.66, z + 0.132, 0x1a1a1a).box(0.08, 0.008, 0.008, x, 0.64, z + 0.132, 0x1a1a1a).box(0.05, 0.008, 0.008, x - 0.012, 0.62, z + 0.132, 0x1a1a1a);
      what(x, z);
      for (let i = 0; i < 3; i++) kg.add(ico(0.008, 0, x + (hash(i, lid) - 0.5) * 0.12, 0.6 + hash(lid, i) * 0.16, z + (hash(i, lid + 5) - 0.5) * 0.12), 0xffffff, 0.9);
    };
    // a brain, its two halves and its stem
    jar(-0.2, -0.15, 0x5aff8a, 0, (x, z) => { for (const s of [-1, 1]) k.add(ico(0.05, 1, x + s * 0.028, 0.66, z, 0.75, 0.9, 1.2), 0xc89a98, 1); k.add(ico(0.03, 0, x, 0.61, z - 0.03), 0xa87a78, 1).add(rod([x, 0.6, z - 0.02], [x, 0.53, z], 0.014, 4), 0xa87a78, 0.9); });
    // eyes on their strings
    jar(0.2, -0.1, 0xc8ff6a, 1, (x, z) => { for (const [dx, y, dz] of [[-0.04, 0.6, 0.03], [0.04, 0.68, -0.02], [0.0, 0.56, -0.04]]) { k.add(ico(0.034, 1, x + dx, y, z + dz), 0xe8e4d8, 1).add(ico(0.016, 0, x + dx, y, z + dz + 0.026), 0x1a3a5a, 1).add(rod([x + dx, y, z + dz - 0.03], [x + dx * 0.3, y - 0.05, z + dz - 0.07], 0.006, 3), 0x8a2a2a, 1); } });
    // a hand, cut at the wrist
    jar(0, 0.18, 0x6ac8ff, 2, (x, z) => { k.add(xb(0.075, 0.08, 0.03, x, 0.62, z, 0, 0.3), 0xb8c0a0, 1).add(rod([x, 0.53, z], [x, 0.59, z], 0.024, 5, 0.03, true), 0xb8c0a0, 0.9).cyl(0.012, 0.012, 0.012, x, 0.52, z, 0xe8e0d0, 1, 4); for (let i = 0; i < 4; i++) k.add(rod([x - 0.028 + i * 0.019, 0.655, z + 0.01 - i * 0.006], [x - 0.04 + i * 0.027, 0.735 - Math.abs(i - 1.3) * 0.012, z + 0.02 - i * 0.008], 0.009, 4, 0.006, true), 0xb8c0a0, 1.05); k.add(rod([x + 0.035, 0.62, z - 0.01], [x + 0.075, 0.67, z - 0.02], 0.01, 4, 0.006, true), 0xb8c0a0, 1.05); });
    // on the bench beside them: a little corked phial and a scalpel on a cloth
    k.cyl(0.03, 0.035, 0.1, 0.3, 0.5, 0.22, 0x6a2a5a, 1.3, 6).cyl(0.014, 0.014, 0.04, 0.3, 0.6, 0.22, 0x8a6a4a, 1, 4);
    k.add(xb(0.2, 0.006, 0.12, -0.26, 0.503, 0.2, 0, 0.3), 0xa89a88, 1).add(xb(0.15, 0.008, 0.012, -0.26, 0.51, 0.2, 0, 0.5), 0xc8c8d0, 1.1).add(xb(0.06, 0.012, 0.016, -0.31, 0.512, 0.228, 0, 0.5), 0x1a1a1a);
  });

  // an oil can on a stone pedestal: a brass pot with a long spout, a looped handle and a thumb pump, oil pooled beneath
  out.drOilcan = () => piece('f:oilcan', (k) => {
    const ST = 0x5a5860, SL = 0x6a6870;
    k.cyl(0.36, 0.36, 0.08, 0, 0, 0, ST, 0.9, 8).cyl(0.31, 0.34, 0.1, 0, 0.08, 0, SL, 1, 8);
    k.add(lathe([[0.3, 0.18], [0.25, 0.23], [0.24, 0.5], [0.235, 0.76], [0.3, 0.82]], 8), ST, 1).cyl(0.36, 0.32, 0.06, 0, 0.82, 0, SL, 1.1, 8).cyl(0.34, 0.36, 0.04, 0, 0.88, 0, SL, 0.9, 8);
    for (let i = 0; i < 8; i += 2) sub(k, { ry: i * Math.PI / 4 + Math.PI / 8 }, (t) => t.box(0.14, 0.4, 0.01, 0, 0.3, 0.222, ST, 0.6));
    k.box(0.16, 0.1, 0.012, 0, 0.5, 0.225, BRASS, 0.8).box(0.1, 0.01, 0.014, 0, 0.56, 0.225, 0x1a1a1a).box(0.12, 0.01, 0.014, 0, 0.535, 0.225, 0x1a1a1a);
    // the can
    k.add(lathe([[0.0, 0.92], [0.15, 0.92], [0.16, 0.95], [0.15, 1.13], [0.12, 1.17], [0.05, 1.24], [0.04, 1.28], [0, 1.28]], 10), BRASS, 1);
    k.add(at(new THREE.CylinderGeometry(0.158, 0.158, 0.015, 10, 1, true), 0, 1.0, 0), BRASS, 0.7).add(at(new THREE.CylinderGeometry(0.156, 0.156, 0.015, 10, 1, true), 0, 1.1, 0), BRASS, 0.7);
    k.cyl(0.03, 0.045, 0.03, 0, 1.28, 0, BRASS, 1.3, 6).add(rod([0, 1.31, 0], [-0.13, 1.34, 0], 0.012, 4), BRASS, 1.3).add(ico(0.025, 0, -0.14, 1.34, 0, 1.3, 0.6, 1.3), BRASS, 1.4);
    k.add(tube([[0.12, 1.12, 0], [0.2, 1.2, 0], [0.27, 1.3, 0], [0.36, 1.4, 0]], 0.02, 5, false, 6), BRASS, 1.15).add(rod([0.345, 1.385, 0], [0.4, 1.445, 0], 0.014, 5, 0.006, true), BRASS, 1.4);
    k.add(tube([[-0.14, 1.0, 0], [-0.26, 1.02, 0], [-0.3, 1.12, 0], [-0.24, 1.2, 0], [-0.1, 1.19, 0]], 0.016, 4, false, 8), BRASS, 0.85);
    // spilt oil, a run of it down the stone, a rag
    k.cyl(0.13, 0.13, 0.004, 0.16, 0.92, 0.12, 0x08080a, 1, 8).cyl(0.06, 0.06, 0.004, 0.26, 0.92, -0.06, 0x08080a, 1, 6).add(xb(0.035, 0.34, 0.01, 0.2, 0.74, 0.305, 0.06), 0x08080a, 1).add(ico(0.014, 0, 0.4, 1.4, 0), 0x08080a, 1);
    k.add(ico(0.09, 0, -0.18, 0.95, 0.16, 1.2, 0.35, 0.9), 0x6a5a4a, 0.9).add(ico(0.06, 0, -0.12, 0.96, 0.22, 1, 0.4, 1), 0x6a5a4a, 1.15);
  });

  // cobwebs under the ceiling: sagging rings strung on radial threads, torn in places, a spider and what it has wrapped
  out.drWeb = (def, w, h, place) => piece('f:web', (k) => {
    const N = 12, T = 0xd8d8d8, ang = [], len = [];
    for (let i = 0; i < N; i++) { ang.push(((i + (hash(i, 3) - 0.5) * 0.5) / N) * Math.PI * 2); len.push(0.92 + hash(i, 5) * 0.28); }
    const P = (i, r) => { const a = ang[i % N]; return [Math.cos(a) * r, 1.93 - r * 0.2 - r * r * 0.05, Math.sin(a) * r]; };
    for (let i = 0; i < N; i++) k.add(rod(P(i, 0), P(i, len[i]), 0.005, 3), T, 0.75);
    [0.16, 0.32, 0.5, 0.7, 0.9, 1.08].forEach((r, j) => {
      for (let i = 0; i < N; i++) {
        if (r > len[i] || r > len[(i + 1) % N] || hash(i * 7 + j, 11) < 0.1) continue;
        const a = P(i, r), b = P(i + 1, r), m = [(a[0] + b[0]) * 0.46, (a[1] + b[1]) / 2 - 0.012 - r * 0.02, (a[2] + b[2]) * 0.46];
        k.add(rod(a, m, 0.004, 3), T, 0.6).add(rod(m, b, 0.004, 3), T, 0.6);
      }
    });
    // torn ends hanging, with dust on them
    for (let i = 0; i < 7; i++) { const p = P(i * 5 + 1, 0.3 + hash(i, 21) * 0.7), l = 0.12 + hash(i, 22) * 0.3; k.add(rod(p, [p[0] + 0.02, p[1] - l, p[2] + 0.01], 0.004, 3), T, 0.55).add(ico(0.014, 0, p[0] + 0.02, p[1] - l, p[2] + 0.01, 1, 1.6, 1), 0x8a8a88, 0.9); }
    // the spider, and two wrapped flies
    const s = P(2, 0.42); s[2] += 0.04;
    k.add(ico(0.05, 0, s[0], s[1] - 0.045, s[2] + 0.04, 1, 0.8, 1.2), 0x141014, 1.3).add(ico(0.03, 0, s[0], s[1] - 0.035, s[2] - 0.03), 0x141014, 1.6);
    for (let i = 0; i < 8; i++) { const sx = i < 4 ? -1 : 1, a = ((i % 4) - 1.5) * 0.5, kx = sx * Math.cos(a) * 0.07, kz = Math.sin(a) * 0.07 - 0.02; k.add(rod([s[0], s[1] - 0.035, s[2] - 0.02], [s[0] + kx, s[1] + 0.0, s[2] + kz], 0.005, 3), 0x141014, 1.5).add(rod([s[0] + kx, s[1], s[2] + kz], [s[0] + kx * 2, s[1] - 0.05, s[2] + kz * 2], 0.004, 3), 0x141014, 1.5); }
    for (const [i, r] of [[7, 0.6], [10, 0.34]]) { const p = P(i, r); k.add(ico(0.035, 0, p[0], p[1] - 0.03, p[2], 0.8, 1.5, 0.8), 0xe8e8e8, 0.8); }
  });

  // TEST
  out.__door3 = (def, w, h, place) => out.drDoor({ color: 0x2a1a10 }, 3, 1, place);
  // ---- more below ----
  return out;
}
