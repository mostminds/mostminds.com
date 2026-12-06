// Finer versions of some Draynor pieces: see the end of draynor.js.
// Here: the doors and gates, the crypt furniture, and the pieces of the grounds (graves, gallows, fountains, statues).
export default function fine(K, base) {
  const { THREE, piece, hash, vOf, faceOf, archGeo, archShape, planarUV, bx, pinnacle, C } = K;
  const { MAHOG, WOOD, GOLD, BRASS, IRON, CRIMSON, MIDNIGHT, HONEY, SLATE, BONE, CREAM, FLAME, YEW, GILT, BOOKS } = C;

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
    return flat(g);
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
    k.add(lathe([[R + 0.03, 0.37], [R + 0.12, 0.38], [R + 0.12, 0.415], [R - 0.04, 0.415], [R - 0.04, 0.39]], 6), GOLD, 0.8).add(lathe([[R2, 0.77], [R * 0.74 + 0.04, 0.78], [R * 0.74 + 0.04, 0.812], [R2 - 0.07, 0.812], [R2 - 0.07, 0.79]], 6), GOLD, 0.8).cyl(R + 0.16, R + 0.18, 0.06, 0, 0, 0, SLATE, 1.3, 6);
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
    k.box(2.4, 0.1, 2.8, 0, 2.35, 0, BLK, 1.2).box(2.5, 0.035, 2.9, 0, 2.43, 0, GOLD, 0.7).box(2.36, 0.02, 2.76, 0, 2.455, 0, MIDNIGHT, 0.9).box(2.2, 0.02, 2.6, 0, 2.34, 0, CRIMSON, 0.7);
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


  // ---------- the grounds: stone figures ----------
  /** a crow, standing, its beak to +z */
  const crow = (k, x, y, z, ry = 0, s = 1) => sub(k, { x, y, z, ry, s }, (t) => {
    t.add(ico(0.07, 0, 0, 0.1, 0, 0.8, 0.8, 1.5), 0x0c0c10, 1.2).add(ico(0.04, 0, 0, 0.17, 0.09), 0x0c0c10, 1.6);
    const b = new THREE.ConeGeometry(0.015, 0.07, 4); b.rotateX(Math.PI / 2 + 0.3); t.add(at(b, 0, 0.16, 0.15), 0x3a3a3a, 1.2);
    t.add(xb(0.06, 0.012, 0.14, 0, 0.09, -0.15, 0.35), 0x0c0c10, 0.9);
    for (const sx of [-1, 1]) { t.add(xb(0.02, 0.07, 0.15, sx * 0.055, 0.11, -0.02, 0.15, 0, sx * 0.2), 0x0c0c10, 1.9); t.add(rod([sx * 0.025, 0.06, 0], [sx * 0.03, 0, 0.01], 0.006, 3), 0x3a3a3a, 1); }
  });
  /** an arm or a leg: shoulder, elbow, hand */
  const limb = (t, a, b, c, col, kk = 1, r = 0.05) => t.add(ico(r * 1.2, 0, a[0], a[1], a[2]), col, kk).add(rod(a, b, r, 5, r * 0.85, true), col, kk).add(rod(b, c, r * 0.85, 5, r * 0.68, true), col, kk * 1.05).add(ico(r * 0.9, 0, c[0], c[1], c[2]), col, kk * 1.1);
  /** a head on its neck, bowed by `bow`: nose, the shadow of the brow, the line of the mouth; hair if asked */
  const head = (t, y, c, d, o = {}) => sub(t, { y, rx: o.bow || 0, ry: o.turn || 0 }, (h) => {
    h.cyl(0.05, 0.06, 0.1, 0, -0.04, 0, c, 0.95, 6).add(ico(0.115, 1, 0, 0.14, 0, 0.9, 1.1, 0.98), c, 1.08);
    h.box(0.028, 0.05, 0.03, 0, 0.105, 0.105, c, 1.15).box(0.034, 0.018, 0.02, -0.04, 0.156, 0.094, d, 0.5).box(0.034, 0.018, 0.02, 0.04, 0.156, 0.094, d, 0.5).box(0.05, 0.01, 0.02, 0, 0.068, 0.098, d, 0.6);
    if (o.hair) h.add(ico(0.122, 1, 0, 0.165, -0.022, 0.95, 1.05, 1), d, 0.92).add(ico(0.06, 0, 0, 0.2, -0.13), d, 0.85);
  });
  /** a robed figure 1.57 high, facing +z: a skirt whose folds deepen to the hem, a girdled body, head and arms */
  const robed = (t, o = {}) => {
    const c = o.c ?? STONE_L, d = o.d ?? STONE_D;
    t.add(ripple(lathe([[0.3, 0], [0.31, 0.05], [0.25, 0.42], [0.185, 0.78], [0.17, 0.87]], 12), o.folds ?? 6, (y) => 0.2 * Math.max(0, 1 - y / 0.9), o.ph || 0), c, 0.94);
    const to = lathe([[0.17, 0.85], [0.19, 0.98], [0.205, 1.1], [0.17, 1.2], [0.075, 1.265], [0.05, 1.3]], 8); to.scale(1, 1, 0.74); t.add(to, c, 1.02);
    const gd = new THREE.CylinderGeometry(0.178, 0.184, 0.035, 8, 1, true); gd.scale(1, 1, 0.78); t.add(at(gd, 0, 0.87, 0), d, 0.85).add(rod([0.06, 0.87, 0.14], [0.08, 0.6, 0.2], 0.012, 3), d, 0.85);
    head(t, 1.3, c, d, o);
    for (const sx of [-1, 1]) { const A = (sx < 0 ? o.L : o.R) || [[sx * 0.27, 0.93, 0.02], [sx * 0.25, 0.68, 0.1]]; limb(t, [sx * 0.2, 1.17, 0], A[0], A[1], c, 1); }
  };
  /** a folded wing from its root: the arch of the bone, long flight feathers, two rows of coverts */
  const wing = (t, c) => {
    const g = tube([[0, 0, 0], [0.1, 0.28, 0], [0.26, 0.4, 0], [0.4, 0.3, 0], [0.45, 0.1, 0]], 0.04, 4, false, 8); g.scale(1, 1, 0.6); t.add(g, c, 1.1);
    const yb = (x) => 0.4 - Math.pow((x - 0.26) / 0.26, 2) * 0.38;
    const fe = (x0, y0, x1, y1, r, z, kk) => { const f = rod([x0, y0, 0], [x1, y1, 0], r, 4, r * 0.25, true); f.scale(1, 1, 0.3); t.add(at(f, 0, 0, z), c, kk); };
    for (let i = 0; i < 8; i++) { const x = 0.03 + i * 0.058, L = 0.75 + i * 0.07 - (i > 5 ? (i - 5) * 0.22 : 0); fe(x, yb(x) - 0.05, x + 0.04 + i * 0.012, yb(x) - L, 0.05, 0, i % 2 ? 0.78 : 0.88); }
    for (let i = 0; i < 7; i++) { const x = 0.05 + i * 0.06; for (const z of [0.022, -0.022]) fe(x, yb(x) - 0.02, x + 0.02, yb(x) - 0.42, 0.045, z, 0.96 + (i % 2) * 0.08); }
    for (let i = 0; i < 6; i++) { const x = 0.06 + i * 0.065; for (const z of [0.04, -0.04]) fe(x, yb(x), x + 0.01, yb(x) - 0.2, 0.04, z, 1.14); }
  };
  /** a statue's plinth, 1.0 high: a stepped base, a die with a sunk panel and an inscription, a cornice, the upper block; cracked, mossed */
  const plinth = (k, tk, v) => {
    const s = STONE_L, d = STONE_D, r = (a) => hash(v * 13 + a, 41);
    k.box(0.86, 0.13, 0.86, 0, 0, 0, d, 0.85).box(0.78, 0.06, 0.78, 0, 0.13, 0, s, 0.9).box(0.72, 0.29, 0.72, 0, 0.19, 0, d, 1).box(0.8, 0.04, 0.8, 0, 0.47, 0, d, 1.12).box(0.9, 0.09, 0.9, 0, 0.51, 0, s, 1).box(0.66, 0.34, 0.66, 0, 0.6, 0, d, 1.06).box(0.72, 0.06, 0.72, 0, 0.94, 0, s, 0.95);
    for (let f = 0; f < 4; f++) sub(k, { ry: f * Math.PI / 2 }, (t) => {
      t.box(0.54, 0.2, 0.01, 0, 0.23, 0.361, d, 0.68).box(0.5, 0.22, 0.01, 0, 0.66, 0.331, d, 0.8);
      if (f === 0) for (let i = 0; i < 3; i++) t.box(0.4 - i * 0.09 - r(i) * 0.06, 0.014, 0.008, 0, 0.375 - i * 0.05, 0.366, 0x2a2826);
      if (f === 0) t.box(0.3, 0.014, 0.008, 0, 0.8, 0.336, 0x2a2826).box(0.2, 0.014, 0.008, 0, 0.74, 0.336, 0x2a2826);
      // lichen in pale blots
      t.add(xb(0.14 + r(f) * 0.1, 0.1, 0.006, (r(f + 4) - 0.5) * 0.4, 0.7 + r(f + 8) * 0.14, 0.332, 0, 0, r(f) * 2), 0xa8a878, 0.85);
    });
    // a crack running up the die, another across the base
    k.add(xb(0.012, 0.2, 0.008, 0.22, 0.31, 0.366, 0, 0, 0.35), 0x1a1816, 1).add(xb(0.012, 0.14, 0.008, 0.27, 0.44, 0.366, 0, 0, -0.2), 0x1a1816, 1).add(xb(0.012, 0.13, 0.008, -0.25, 0.065, 0.434, 0, 0, 0.5), 0x1a1816, 1);
    moss(k, 0.22, 0.61, 0.33, 0.12, 0.45).add(ico(0.1, 0, -0.36, 0.14, 0.34, 1.2, 0.5, 1), MOSS, 0.7).add(ico(0.09, 0, 0.38, 0.03, -0.3, 1, 0.6, 1.3), MOSS, 0.9).add(ico(0.07, 0, -0.3, 0.61, -0.36, 1.4, 0.4, 1), MOSS, 0.75);
    ivy(tk, 0.8, 1.0, -0.447, 0, 0.05, -Math.PI / 2); if (v % 2) ivy(tk, 0.7, 0.8, 0.1, 0, -0.447, Math.PI);
  };
  // garden statues: a weeping angel, a hooded mourner, a knight on his sword, a veiled urn, a lady with a lamp
  const statue = (v, f) => piece(`f:dstatue:${v}`, (k, kg, tk) => {
    const s = STONE_L, d = STONE_D;
    plinth(k, tk, v);
    sub(k, { y: 1.0 }, (t) => {
      if (v === 0) { // the angel: head bowed into her hands, the wings folded behind
        robed(t, { bow: 0.6, hair: true, L: [[-0.21, 0.98, 0.17], [-0.05, 1.37, 0.18]], R: [[0.21, 0.98, 0.17], [0.05, 1.37, 0.18]] });
        for (const sx of [-1, 1]) sub(t, { sx }, (m) => sub(m, { x: 0.06, y: 1.12, z: -0.14, ry: 0.5, rx: -0.06 }, (wg) => wing(wg, s)));
      } else if (v === 1) { // the mourner: a cloak to the ground, the face lost in the hood, a wreath in the hands
        sub(t, { rx: 0.07 }, (m) => {
          m.add(ripple(lathe([[0.36, 0], [0.35, 0.06], [0.3, 0.4], [0.25, 0.8], [0.22, 1.1], [0.2, 1.22], [0.12, 1.3]], 14), 7, (y) => 0.13 * Math.max(0.15, 1 - y / 1.2), 0.4), d, 1);
          sub(m, { y: 1.24, rx: 0.4 }, (hd) => {
            const hood = lathe([[0.17, -0.04], [0.2, 0.1], [0.19, 0.22], [0.12, 0.32], [0.0, 0.36]], 8); hood.scale(1, 1, 1.12); hd.add(hood, d, 1.12);
            hd.add(ico(0.13, 1, 0, 0.13, 0.17, 0.85, 1.15, 0.55), 0x141210, 1).add(torus(0.125, 0.035, 0, 0.14, 0.2, 0.1, 0, 8, Math.PI * 2, 4), d, 1.25);
            hd.add(xb(0.2, 0.3, 0.1, 0, -0.02, -0.2, 0.5), d, 0.95);
          });
          for (const sx of [-1, 1]) { limb(m, [sx * 0.21, 1.15, 0.05], [sx * 0.24, 0.92, 0.2], [sx * 0.06, 0.86, 0.34], d, 1.1, 0.06); m.add(xb(0.1, 0.3, 0.07, sx * 0.2, 0.74, 0.27, 0.5, 0, sx * 0.2), d, 0.88); }
          m.add(torus(0.12, 0.03, 0, 0.74, 0.37, 0.15, 0, 9, Math.PI * 2, 4), s, 0.85); for (let i = 0; i < 6; i++) m.add(ico(0.035, 0, Math.cos(i * 1.05) * 0.12, 0.74 + Math.sin(i * 1.05) * 0.12, 0.39), s, 1.05);
        });
      } else if (v === 2) { // the knight: helm, surcoat and cloak, both gauntlets on the pommel of a sword set point down
        for (const sx of [-1, 1]) { t.cyl(0.062, 0.075, 0.6, sx * 0.1, 0, 0, s, 0.92, 6).add(xb(0.11, 0.07, 0.22, sx * 0.1, 0.035, 0.07), s, 0.85).add(ico(0.065, 0, sx * 0.1, 0.42, 0.04), s, 1.1); }
        t.add(ripple(lathe([[0.22, 0.38], [0.2, 0.6], [0.18, 0.86]], 12), 6, 0.07), s, 0.98);
        t.add(xb(0.2, 0.5, 0.02, 0, 0.6, 0.2, -0.07), s, 1.08).add(xb(0.03, 0.3, 0.008, 0, 0.62, 0.212, -0.07), d, 0.6).add(xb(0.14, 0.03, 0.008, 0, 0.68, 0.212, -0.07), d, 0.6);
        const br = lathe([[0.18, 0.84], [0.21, 0.98], [0.22, 1.1], [0.16, 1.2], [0.08, 1.26], [0.06, 1.3]], 8); br.scale(1, 1, 0.8); t.add(br, s, 1.05);
        t.box(0.38, 0.045, 0.3, 0, 0.84, 0, d, 0.8).box(0.06, 0.06, 0.02, 0, 0.835, 0.15, s, 1.2);
        for (const sx of [-1, 1]) { t.add(ico(0.1, 0, sx * 0.24, 1.2, 0, 1, 0.75, 1), s, 1.12); limb(t, [sx * 0.23, 1.15, 0.02], [sx * 0.27, 0.95, 0.14], [sx * 0.05, 1.0, 0.27], s, 0.98, 0.055); }
        // the great helm: a slit for the eyes, a rib down the face, breathing holes
        t.cyl(0.12, 0.125, 0.22, 0, 1.3, 0, s, 1.06, 8).cyl(0.07, 0.12, 0.04, 0, 1.52, 0, s, 1.14, 8).box(0.19, 0.022, 0.03, 0, 1.44, 0.108, 0x161412).box(0.025, 0.2, 0.03, 0, 1.31, 0.112, s, 1.2);
        for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) t.box(0.014, 0.014, 0.02, sx * (0.04 + i * 0.022), 1.36, 0.11, 0x161412);
        // the cloak behind, in folds
        const ck = new THREE.LatheGeometry([[0.3, 0.06], [0.27, 0.6], [0.23, 1.0], [0.2, 1.24]].map(([x, y]) => new THREE.Vector2(x, y)), 8, Math.PI * 0.5, Math.PI); t.add(ripple(ck, 8, 0.06), d, 0.95);
        // the sword
        t.box(0.05, 0.92, 0.018, 0, 0.0, 0.28, s, 1.15).box(0.012, 0.8, 0.02, 0, 0.1, 0.28, d, 0.8).box(0.34, 0.04, 0.05, 0, 0.9, 0.28, s, 1.0).cyl(0.02, 0.02, 0.14, 0, 0.94, 0.28, d, 0.9, 5).add(ico(0.04, 0, 0, 1.1, 0.28), s, 1.15);
        for (const sx of [-1, 1]) t.add(ico(0.03, 0, sx * 0.17, 0.92, 0.28), s, 1.1);
        // his shield, leant against his leg
        sub(t, { x: -0.3, y: 0, z: 0.14, ry: -0.5, rx: -0.2 }, (m) => { m.box(0.3, 0.3, 0.03, 0, 0.22, 0, d, 1.1); const pt = new THREE.ConeGeometry(0.15, 0.22, 4, 1, false, Math.PI / 4); pt.rotateX(Math.PI); pt.scale(1.41, 1, 0.14); m.add(at(pt, 0, 0.11, 0), d, 1.1); m.box(0.04, 0.4, 0.012, 0, 0.1, 0.018, s, 1.1).box(0.24, 0.04, 0.012, 0, 0.36, 0.018, s, 1.1); });
      } else if (v === 3) { // the urn, gadrooned, with a cloth thrown over it and falling down one side
        const amt = (y) => (y > 0.26 && y < 0.52 ? 0.07 : 0);
        t.add(ripple(lathe([[0, 0], [0.2, 0], [0.21, 0.05], [0.11, 0.1], [0.08, 0.2], [0.13, 0.26], [0.24, 0.36], [0.31, 0.5], [0.33, 0.64], [0.28, 0.8], [0.17, 0.88], [0.16, 0.94], [0.21, 0.98], [0.21, 1.01], [0.13, 1.05], [0.05, 1.13], [0.075, 1.18], [0, 1.22]], 16), 8, amt), s, 1);
        t.cyl(0.335, 0.335, 0.03, 0, 0.6, 0, d, 0.9, 16);
        for (const sx of [-1, 1]) t.add(tube([[sx * 0.3, 0.74, 0], [sx * 0.4, 0.8, 0], [sx * 0.39, 0.93, 0], [sx * 0.2, 0.96, 0]], 0.022, 4, false, 8), s, 0.9);
        const vl = new THREE.LatheGeometry([[0.36, 0.3], [0.355, 0.6], [0.31, 0.84], [0.25, 0.99], [0.16, 1.1], [0.001, 1.21]].map(([x, y]) => new THREE.Vector2(x, y)), 12, 0.1, Math.PI * 0.95);
        { const p = vl.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < 0.31) { const a = Math.atan2(p.getZ(i), p.getX(i)); p.setY(i, 0.3 + Math.sin(a * 2.3 + 1) * 0.22 - 0.1); } }
        t.add(ripple(vl, 10, (y) => 0.09 * Math.max(0, 1 - y / 1.2)), d, 0.9);
        // a wreath of roses at its foot
        for (let i = 0; i < 5; i++) t.add(ico(0.05, 0, -0.26 + i * 0.07, 0.04, 0.3 - Math.abs(i - 2) * 0.03, 1, 0.7, 1), s, 0.8 + (i % 2) * 0.25);
      } else { // the lady: one hand lifting a lantern, the other gathering her skirt; her hair bound up, a shawl on her shoulders
        robed(t, { bow: 0.12, turn: 0.25, hair: true, folds: 6, ph: 1, R: [[0.3, 1.26, 0.1], [0.36, 1.56, 0.16]], L: [[-0.27, 0.95, 0.06], [-0.2, 0.78, 0.17]] });
        { const sw = lathe([[0.27, 0.98], [0.26, 1.1], [0.17, 1.23], [0.09, 1.28]], 10); sw.scale(1, 1, 0.8); t.add(ripple(sw, 5, 0.08), d, 0.95); }
        t.add(ico(0.04, 0, 0, 1.2, 0.16, 1, 1.2, 0.6), s, 1.15);
        t.add(rod([0.36, 1.56, 0.16], [0.36, 1.46, 0.16], 0.008, 3), IRON, 2).add(torus(0.03, 0.008, 0.36, 1.45, 0.16, 0, 0, 6), IRON, 2);
        t.cyl(0.07, 0.07, 0.015, 0.36, 1.25, 0.16, IRON, 1.8, 4).cone(0.08, 0.07, 0.36, 1.39, 0.16, IRON, 1.8, 4);
        for (const [dx, dz] of [[0.048, 0], [-0.048, 0], [0, 0.048], [0, -0.048]]) t.add(rod([0.36 + dx, 1.26, 0.16 + dz], [0.36 + dx, 1.39, 0.16 + dz], 0.007, 3), IRON, 2);
      }
    });
    if (v === 4) kg.box(0.06, 0.1, 0.06, 0.36, 2.275, 0.16, 0xffc870, 0.9);
  }, f);
  out.drStatue = (def, w, h, place) => statue(vOf(place, 5), faceOf(place));

  // headstones: a round-headed slab, a ringed cross, a chest tomb, a small obelisk; leaning, mossed, a mound before them
  const grave = (v, f) => piece(`f:grave:${v}`, (k, kg, tk) => {
    const s = 0x6a6870, lean = (hash(v, 9) - 0.5) * 0.3, lz = (hash(v, 19) - 0.5) * 0.16, DK = 0x1c1c20;
    const mound = () => {
      k.add(ico(0.3, 1, 0, 0.0, 0.22, 0.95, 0.36, 1.5), 0x2a2418, 1).box(0.6, 0.03, 1.0, 0, 0, 0.15, 0x2a2418, 0.8);
      for (let i = 0; i < 9; i++) { const a = hash(i, v + 3) * 6.28, r = 0.2 + hash(i, v + 5) * 0.08; k.add(at(new THREE.ConeGeometry(0.03, 0.1 + hash(i, 2) * 0.1, 3), Math.cos(a) * r, 0.07, 0.22 + Math.sin(a) * r * 1.6), 0x2a3a1a, 0.8 + hash(i, 6) * 0.6); }
    };
    if (v === 0) {
      mound();
      sub(k, { z: -0.2, rx: lean, rz: lz }, (t) => {
        t.box(0.56, 0.6, 0.12, 0, 0, 0, s, 1); const a = archGeo(0.56, 0.3, 0.02, 0.12); t.add(at(a, 0, 0.6, 0), s, 1.04);
        t.box(0.66, 0.08, 0.2, 0, 0, 0, s, 0.8).box(0.6, 0.03, 0.14, 0, 0.56, 0, s, 1.15);
        // a winged death's head in the arch, and the lines of the epitaph
        t.add(ico(0.055, 0, 0, 0.73, 0.065, 1, 1.1, 0.5), s, 1.3).box(0.02, 0.018, 0.01, -0.02, 0.735, 0.09, DK).box(0.02, 0.018, 0.01, 0.02, 0.735, 0.09, DK);
        for (const sx of [-1, 1]) t.add(xb(0.16, 0.05, 0.012, sx * 0.14, 0.72, 0.064, 0, 0, sx * 0.3), s, 1.25).add(xb(0.12, 0.035, 0.012, sx * 0.13, 0.67, 0.064, 0, 0, sx * 0.15), s, 1.2);
        for (let i = 0; i < 5; i++) t.box(0.4 - (i % 2) * 0.1 - (i === 4 ? 0.14 : 0), 0.016, 0.008, 0, 0.5 - i * 0.075, 0.062, DK);
        t.add(xb(0.012, 0.3, 0.008, -0.17, 0.3, 0.062, 0, 0, 0.3), DK, 1);
        moss(t, 0.2, 0.84, 0, 0.09, 0.5).add(ico(0.08, 0, -0.24, 0.1, 0.07, 1, 0.8, 0.6), MOSS, 0.7);
        t.add(xb(0.16, 0.12, 0.006, 0.14, 0.2, 0.062, 0, 0, 0.5), 0xa8a878, 0.7);
      });
      ivy(tk, 0.6, 0.7, 0.14, 0, -0.11 + lean * 0.3, 0.1);
    } else if (v === 1) {
      mound();
      sub(k, { z: -0.2, rx: lean, rz: lz }, (t) => {
        t.box(0.44, 0.1, 0.3, 0, 0, 0, s, 0.8).box(0.32, 0.1, 0.22, 0, 0.1, 0, s, 0.95);
        const sh = new THREE.CylinderGeometry(0.075, 0.1, 1.0, 4); sh.rotateY(Math.PI / 4); sh.scale(1, 1, 0.75); t.add(flat(at(sh, 0, 0.7, 0)), s, 1.05);
        t.box(0.6, 0.13, 0.1, 0, 0.83, 0, s, 1.1).add(torus(0.2, 0.035, 0, 0.895, 0, 0, 0, 12, Math.PI * 2, 4), s, 0.9);
        stud(t, 0, 0.895, 0.055, 0.05, s, 1.35, 1);
        for (const sx of [-1, 1]) t.box(0.05, 0.17, 0.11, sx * 0.3, 0.81, 0, s, 1.2);
        t.box(0.16, 0.05, 0.1, 0, 1.18, 0, s, 1.2);
        // knotwork cut in the shaft, as crossing lines
        for (let i = 0; i < 4; i++) t.add(xb(0.1, 0.012, 0.008, 0, 0.32 + i * 0.1, 0.07, 0, 0, i % 2 ? 0.7 : -0.7), DK, 1);
        t.box(0.2, 0.014, 0.008, 0, 0.15, 0.112, DK).box(0.14, 0.014, 0.008, 0, 0.12, 0.112, DK);
        moss(t, -0.2, 0.97, 0, 0.07, 0.5).add(ico(0.09, 0, 0.16, 0.2, 0.08, 1, 0.6, 0.7), MOSS, 0.75);
      });
    } else if (v === 2) {
      // the chest tomb: panelled sides between corner balusters, a ledger slab cracked across, weeds at its foot
      k.box(0.56, 0.08, 1.06, 0, 0, 0.1, s, 0.75).box(0.46, 0.38, 0.94, 0, 0.08, 0.1, s, 0.92);
      for (const sx of [-1, 1]) { for (const z of [-0.2, 0.4]) k.box(0.01, 0.24, 0.24, sx * 0.232, 0.15, z + 0.0, s, 0.6); for (const sz of [-1, 1]) k.cyl(0.035, 0.045, 0.38, sx * 0.22, 0.08, 0.1 + sz * 0.46, s, 1.15, 5); k.box(0.3, 0.24, 0.01, 0, 0.15, 0.1 + sx * 0.472, s, 0.6); }
      k.add(xb(0.6, 0.06, 0.6, 0, 0.49, -0.16, 0.02), s, 1.1).add(xb(0.6, 0.06, 0.5, 0, 0.475, 0.39, -0.05, 0.03), s, 1.0).box(0.5, 0.03, 0.02, 0, 0.47, 0.135, DK);
      for (let i = 0; i < 4; i++) k.box(0.36 - (i % 2) * 0.1, 0.006, 0.02, 0, 0.523, -0.36 + i * 0.08, DK);
      k.add(torus(0.1, 0.02, 0, 0.5, 0.42, Math.PI / 2 - 0.05, 0, 8), s, 0.8);
      moss(k, -0.22, 0.52, 0.5, 0.1, 0.35).add(ico(0.1, 0, 0.26, 0.1, -0.3, 0.7, 0.8, 1.2), MOSS, 0.7).add(ico(0.08, 0, 0.2, 0.52, -0.3, 1.2, 0.3, 1), MOSS, 0.9);
      for (let i = 0; i < 8; i++) { const sx = i % 2 ? 1 : -1; k.add(at(new THREE.ConeGeometry(0.03, 0.14 + hash(i, 3) * 0.12, 3), sx * 0.28, 0.08, -0.3 + hash(i, 8) * 0.9), 0x2a3a1a, 0.8 + hash(i, 6) * 0.6); }
      ivy(tk, 0.7, 0.5, -0.24, 0, 0.2, -Math.PI / 2);
    } else {
      mound();
      sub(k, { z: -0.2, rx: lean, rz: lz }, (t) => {
        t.box(0.46, 0.1, 0.34, 0, 0, 0, s, 0.8).box(0.36, 0.28, 0.26, 0, 0.1, 0, s, 0.95).box(0.42, 0.05, 0.3, 0, 0.38, 0, s, 1.15);
        t.box(0.26, 0.18, 0.01, 0, 0.15, 0.131, s, 0.62); for (let i = 0; i < 3; i++) t.box(0.2 - i * 0.04, 0.012, 0.008, 0, 0.28 - i * 0.045, 0.136, DK);
        const sh = new THREE.CylinderGeometry(0.085, 0.17, 0.68, 4); sh.rotateY(Math.PI / 4); sh.scale(1, 1, 0.8); t.add(flat(at(sh, 0, 0.77, 0)), s, 1.02);
        const py = new THREE.ConeGeometry(0.085, 0.14, 4); py.rotateY(Math.PI / 4); py.scale(1, 1, 0.8); t.add(flat(at(py, 0, 1.18, 0)), s, 1.15);
        // a wreath cut on its face, and a chip out of the corner
        t.add(torus(0.065, 0.016, 0, 0.66, 0.085, -0.09, 0, 8, Math.PI * 2, 3), s, 1.3).add(xb(0.012, 0.2, 0.008, 0.02, 0.9, 0.068, -0.09, 0, 0.2), DK, 1);
        moss(t, 0.14, 0.44, 0.05, 0.08, 0.45).add(ico(0.07, 0, -0.2, 0.11, 0.12, 1.2, 0.5, 1), MOSS, 0.72);
      });
      ivy(tk, 0.5, 0.6, -0.12, 0, -0.06, -0.15);
    }
    // a withered posy on the two that are still visited
    if (v === 0 || v === 3) { k.add(rod([0.05, 0.1, 0.3], [0.2, 0.09, 0.45], 0.008, 3), 0x2a3a1a, 1).add(ico(0.03, 0, 0.04, 0.11, 0.29), 0x6a1a22, 1).add(ico(0.025, 0, 0.09, 0.11, 0.27), 0xb8a890, 0.9); }
  }, f);
  out.drGrave = (def, w, h, place) => grave(vOf(place, 4), faceOf(place));

  // clipped yew on a box of hedge: a cone, a stand of balls, a spiral, a peacock
  /** a clipped mass of yew: a faceted ball, its surface a little uneven */
  const bush = (R, x, y, z, sx = 1, sy = 1, sz = 1, seed = 1, det = 1) => {
    const g = new THREE.IcosahedronGeometry(R, det), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const px = p.getX(i), py = p.getY(i), pz = p.getZ(i), f = 1 + (hash(Math.round(px / R * 97) + Math.round(py / R * 61) * 31, Math.round(pz / R * 83) + seed) - 0.5) * 0.16; p.setXYZ(i, px * f, py * f, pz * f); }
    g.computeVertexNormals(); g.scale(sx, sy, sz); return at(g, x, y, z);
  };
  const topiary = (v) => piece(`f:topiary:${v}`, (k) => {
    const Y = (g, kk = 1.1) => k.add(g, YEW, kk), r = (a) => hash(v * 17 + a, 29);
    k.box(1.5, 0.1, 1.5, 0, 0, 0, YEW, 0.45).box(1.68, 0.9, 1.68, 0, 0.06, 0, YEW, 1).box(1.74, 0.07, 1.74, 0, 0.93, 0, YEW, 1.22).box(1.6, 0.04, 1.6, 0, 1.0, 0, YEW, 1.1);
    // the clipped faces are never one green: patches of older and newer growth
    for (let i = 0; i < 20; i++) { const f = i % 4, wd = 0.3 + r(i + 40) * 0.4, ht = 0.16 + r(i + 50) * 0.3, u = (r(i) - 0.5) * (1.6 - wd), y = 0.1 + r(i + 20) * (0.8 - ht); sub(k, { ry: f * Math.PI / 2 }, (t) => t.box(wd, ht, 0.02, u, y, 0.838, YEW, 0.82 + r(i + 60) * 0.5)); }
    for (let i = 0; i < 6; i++) { const wd = 0.3 + r(i + 70) * 0.4, dp = 0.3 + r(i + 75) * 0.4; k.box(wd, 0.012, dp, (r(i + 80) - 0.5) * (1.5 - wd), 1.04, (r(i + 90) - 0.5) * (1.5 - dp), YEW, 0.9 + r(i) * 0.4); }
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box(0.1, 0.92, 0.1, x * 0.82, 0.05, z * 0.82, YEW, 0.8);
    if (v === 0) { // the cone, its faces lightly stepped, a ball on its point
      for (let i = 0; i < 5; i++) Y(at(new THREE.CylinderGeometry(0.7 - (i + 1) * 0.128, 0.72 - i * 0.128, 0.4, 10), 0, 1.24 + i * 0.4, 0), 1.0 + (i % 2) * 0.16);
      Y(bush(0.14, 0, 3.06, 0, 1, 1, 1, 3), 1.25);
    } else if (v === 1) { // three balls on a stem, each smaller than the last
      k.cyl(0.05, 0.07, 1.9, 0, 1.0, 0, 0x2a1a10, 1, 5);
      Y(bush(0.62, 0, 1.54, 0, 1, 0.84, 1, 4), 1.05); Y(bush(0.46, 0, 2.3, 0, 1, 0.86, 1, 5), 1.15); Y(bush(0.31, 0, 2.88, 0, 1, 0.92, 1, 6), 1.25);
    } else if (v === 2) { // the spiral: a ribbon of yew winding up to a point
      Y(at(new THREE.ConeGeometry(0.34, 2.05, 8), 0, 2.03, 0), 0.72);
      for (let i = 0; i < 34; i++) { const t = i / 33, a = t * Math.PI * 2 * 3.5, R = 0.4 * (1 - t) + 0.05, br = 0.3 * (1 - t * 0.74); Y(bush(br, Math.cos(a) * R, 1.2 + t * 1.85, Math.sin(a) * R, 1, 0.55, 1, i, 0), 1.08 + (i % 3) * 0.05); }
      Y(bush(0.11, 0, 3.12, 0, 1, 1, 1, 7), 1.3);
    } else { // the peacock: on a ball, its tail spread behind
      Y(bush(0.52, 0, 1.47, 0, 1, 0.85, 1, 8), 1.05); k.cyl(0.05, 0.06, 0.4, 0, 1.8, 0, 0x2a1a10, 1, 5);
      Y(bush(0.34, 0, 2.36, 0.02, 0.8, 0.8, 1.3, 9), 1.15); Y(rod([0, 2.5, 0.3], [0, 2.9, 0.44], 0.11, 6, 0.08, true), 1.2); Y(bush(0.13, 0, 2.95, 0.48, 0.9, 1, 1.15, 10), 1.28);
      { const b = new THREE.ConeGeometry(0.05, 0.16, 4); b.rotateX(Math.PI / 2); Y(at(b, 0, 2.94, 0.68), 1.4); }
      for (let i = 0; i < 3; i++) Y(ico(0.04, 0, 0, 3.1 + i * 0.012, 0.42 + i * 0.05), 1.4);
      for (let i = -2; i <= 2; i++) sub(k, { x: 0, y: 2.3, z: -0.22, rx: -0.75, rz: -i * 0.3 }, (t) => t.add(bush(0.16, 0, 0.5, 0, 0.85, 3.0, 0.4, i + 20), YEW, 1.0 + (i & 1) * 0.18));
    }
  });
  out.drTopiary = (def, w, h, place) => topiary(vOf(place, 4));

  // a stone urn on a pedestal: a gadrooned bowl, loop handles, swags between rosettes; dead briars standing in it
  out.drUrn = () => piece('f:durn', (k) => {
    const P = 0x7a766c, U = 0x8a8478;
    k.box(0.64, 0.08, 0.64, 0, 0, 0, P, 0.85).box(0.5, 0.3, 0.5, 0, 0.08, 0, P, 1).box(0.6, 0.06, 0.6, 0, 0.38, 0, P, 1.15).box(0.52, 0.06, 0.52, 0, 0.44, 0, P, 0.95);
    for (let f = 0; f < 4; f++) sub(k, { ry: f * Math.PI / 2 }, (t) => { t.box(0.34, 0.2, 0.01, 0, 0.13, 0.251, P, 0.65); if (f === 0) t.box(0.2, 0.012, 0.008, 0, 0.27, 0.256, 0x2a2826).box(0.14, 0.012, 0.008, 0, 0.23, 0.256, 0x2a2826); if (f === 1) t.add(xb(0.012, 0.22, 0.008, 0.08, 0.24, 0.256, 0, 0, 0.4), 0x1a1816, 1); });
    const amt = (y) => (y > 0.72 && y < 0.93 ? 0.075 : y > 1.1 ? 0.03 : 0);
    k.add(ripple(lathe([[0, 0.5], [0.2, 0.5], [0.21, 0.54], [0.12, 0.58], [0.09, 0.66], [0.13, 0.7], [0.2, 0.74], [0.3, 0.86], [0.335, 0.96], [0.3, 1.0], [0.26, 1.04], [0.29, 1.08], [0.37, 1.12], [0.36, 1.145], [0.29, 1.12], [0.0, 1.1]], 16), 8, amt), U, 1);
    k.cyl(0.342, 0.342, 0.025, 0, 0.95, 0, U, 1.2, 16).cyl(0.1, 0.1, 0.03, 0, 0.645, 0, U, 1.2, 8);
    for (const sx of [-1, 1]) k.add(tube([[sx * 0.31, 0.9, 0], [sx * 0.43, 0.94, 0], [sx * 0.45, 1.06, 0], [sx * 0.34, 1.11, 0]], 0.025, 4, false, 8), U, 0.85);
    for (let i = 0; i < 4; i++) {
      const a0 = i * Math.PI / 2 + Math.PI / 4, a1 = a0 + Math.PI / 2, pts = [];
      for (let j = 0; j <= 4; j++) { const a = a0 + (a1 - a0) * j / 4, R = 0.305 + Math.sin(j / 4 * Math.PI) * 0.03; pts.push([Math.cos(a) * R, 1.03 - Math.sin(j / 4 * Math.PI) * 0.09, Math.sin(a) * R]); }
      k.add(tube(pts, 0.022, 4, false, 8), U, 1.2).add(ico(0.04, 0, Math.cos(a0) * 0.3, 1.04, Math.sin(a0) * 0.3), U, 1.3);
    }
    // black earth, and the briars: bare canes with a few dead heads
    k.cyl(0.3, 0.3, 0.02, 0, 1.115, 0, 0x2a1a2a, 0.8, 10).add(ico(0.2, 0, 0, 1.12, 0, 1, 0.3, 1), 0x2a1a2a, 1);
    for (let i = 0; i < 6; i++) {
      const a = i * 1.3, b = [(hash(i) - 0.5) * 0.3, 1.12, (hash(i, 1) - 0.5) * 0.3], l = 0.3 + hash(i, 2) * 0.22, m = [b[0] + Math.cos(a) * l * 0.4, b[1] + l * 0.7, b[2] + Math.sin(a) * l * 0.4], e = [m[0] + Math.cos(a) * l * 0.6, m[1] + l * 0.15, m[2] + Math.sin(a) * l * 0.6];
      k.add(rod(b, m, 0.014, 3, 0.01), 0x2a3a1a, 0.9).add(rod(m, e, 0.01, 3, 0.004), 0x2a3a1a, 1.1).add(rod(m, [m[0] - Math.sin(a) * 0.1, m[1] + 0.1, m[2] + Math.cos(a) * 0.1], 0.007, 3, 0.003), 0x2a3a1a, 1.2);
      if (i % 2) k.add(ico(0.035, 0, e[0], e[1], e[2]), 0x4a1418, 1);
    }
    moss(k, 0.22, 0.09, 0.26, 0.1, 0.5).add(ico(0.07, 0, -0.2, 0.5, 0.2, 1.3, 0.4, 1), MOSS, 0.75).add(xb(0.2, 0.12, 0.006, -0.06, 0.2, -0.252, 0, 0, 0.4), 0xa8a878, 0.75);
  });

  // a gas lamp: a moulded base, a fluted column with knops, the ladder bar, and a six-sided lantern under a vented cap
  out.drLamppost = () => piece('f:lamppost', (k, kg) => {
    const I = (g, kk = 1.6) => k.add(g, IRON, kk);
    k.cyl(0.2, 0.22, 0.06, 0, 0, 0, IRON, 1.2, 8); I(lathe([[0.19, 0.06], [0.16, 0.12], [0.15, 0.34], [0.175, 0.38], [0.11, 0.45], [0.1, 0.52]], 8), 1.4);
    for (let i = 0; i < 8; i += 2) sub(k, { ry: i * Math.PI / 4 + Math.PI / 8 }, (t) => t.box(0.08, 0.16, 0.01, 0, 0.15, 0.142, IRON, 2.4));
    I(ripple(lathe([[0.075, 0.52], [0.068, 1.4], [0.058, 2.3]], 12), 6, 0.14), 1.7);
    k.cyl(0.105, 0.105, 0.04, 0, 0.5, 0, IRON, 2.2, 8); I(lathe([[0.065, 1.42], [0.1, 1.47], [0.065, 1.52]], 8), 2.2); I(lathe([[0.06, 2.26], [0.085, 2.3], [0.05, 2.36], [0.045, 2.56]], 8), 2);
    // the ladder bar, with a curl under each arm
    I(rod([-0.2, 2.44, 0], [0.2, 2.44, 0], 0.014, 5, 0.014, true), 2.2);
    for (const sx of [-1, 1]) { I(ico(0.03, 0, sx * 0.21, 2.44, 0), 2.4); I(tube(spiral(sx * 0.1, 2.39, 0, 0.05, 0.02, Math.PI / 2, Math.PI / 2 - sx * 4, 5), 0.008, 3, false, 7), 2.2); }
    // four brackets up to the lantern
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4, c = Math.cos(a), s = Math.sin(a); I(tube([[c * 0.04, 2.46, s * 0.04], [c * 0.1, 2.5, s * 0.1], [c * 0.11, 2.58, s * 0.11]], 0.009, 3, false, 4), 2.2); }
    k.cyl(0.125, 0.11, 0.03, 0, 2.58, 0, IRON, 1.8, 6);
    kg.cyl(0.158, 0.11, 0.36, 0, 2.61, 0, 0xffd890, 0.9, 6); kg.cyl(0.05, 0.04, 0.14, 0, 2.99, 0, 0xfff0c0, 1, 5);
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + Math.PI / 6, c = Math.sin(a), s = Math.cos(a); I(rod([c * 0.117, 2.6, s * 0.117], [c * 0.172, 2.98, s * 0.172], 0.009, 3), 2); I(ico(0.016, 0, c * 0.172, 2.99, s * 0.172), 2.4); }
    k.cyl(0.18, 0.172, 0.025, 0, 2.97, 0, IRON, 1.8, 6).cone(0.235, 0.17, 0, 2.995, 0, IRON, 1.5, 6).cyl(0.05, 0.06, 0.06, 0, 3.15, 0, IRON, 2, 6).cone(0.085, 0.05, 0, 3.2, 0, IRON, 1.7, 6);
    I(rod([0, 3.24, 0], [0, 3.33, 0], 0.012, 4, 0.003), 2.2);
  });

  // a fountain jet in the canal: a bronze rose, a plume of water breaking at its head and falling back in arcs
  out.drJet = () => piece('f:jet', (k, kg) => {
    k.cyl(0.1, 0.14, 0.1, 0, -0.05, 0, 0x6a6a60, 1, 7).cyl(0.045, 0.07, 0.07, 0, 0.05, 0, 0x4a5a4a, 1.2, 5);
    kg.cone(0.055, 1.38, 0, 0.08, 0, 0xd8ecf4, 0.55, 5); kg.add(rod([0, 0.1, 0], [0, 1.2, 0], 0.022, 3, 0.012), 0xffffff, 0.75);
    kg.add(ico(0.1, 0, 0, 1.42, 0, 1, 0.8, 1), 0xd8ecf4, 0.5);
    for (let i = 0; i < 5; i++) { const a = i * 1.257 + 0.3, c = Math.cos(a), s = Math.sin(a); kg.add(rod([c * 0.03, 1.38, s * 0.03], [c * 0.12, 1.3, s * 0.12], 0.014, 3, 0.01), 0xd8ecf4, 0.5).add(rod([c * 0.12, 1.3, s * 0.12], [c * 0.17, 0.95, s * 0.17], 0.01, 3, 0.003), 0xd8ecf4, 0.42); }
  });

  // a gibbet: a braced post and arm, the iron cage on its chain, and what is left of the man in it; a crow keeps watch
  out.drGibbet = () => piece('f:gibbet', (k) => {
    const TM = 0x2a1c14, cx = 0.65, cz = -0.35;
    k.box(0.2, 3.0, 0.2, 0, 0, cz, TM, 1).box(0.9, 0.16, 0.16, 0.3, 2.9, cz, TM, 1.25).box(0.22, 0.05, 0.22, 0, 3.0, cz, TM, 0.7);
    k.add(beam([0.07, 2.3, cz], [0.52, 2.92, cz], 0.1), TM, 1.4).add(beam([-0.3, 0, cz], [-0.06, 0.7, cz], 0.1), TM, 1.3).add(beam([0, 0, cz + 0.4], [0, 0.7, cz + 0.06], 0.1), TM, 1.2);
    for (const [x, y, z, r] of [[0.14, 0.05, -0.2, 0.12], [-0.12, 0.04, -0.5, 0.1], [0.16, 0.03, -0.46, 0.09], [-0.18, 0.04, -0.2, 0.08]]) k.add(ico(r, 0, x, y, z, 1, 0.7, 1), 0x5a5860, 0.9 + r);
    k.box(0.22, 0.05, 0.22, 0, 2.6, cz, IRON, 2).box(0.05, 0.2, 0.18, 0.72, 2.88, cz, IRON, 2);
    for (const y of [0.5, 1.1, 1.7, 2.2]) k.box(0.012, 0.3, 0.012, 0.07 - (y * 7 % 1) * 0.12, y, cz + 0.102, 0x120c08);
    k.add(torus(0.03, 0.01, cx, 2.87, cz, 0, Math.PI / 2, 6), IRON, 2.4);
    for (let i = 0; i < 6; i++) k.add(xb(i % 2 ? 0.012 : 0.04, 0.09, i % 2 ? 0.04 : 0.012, cx, 2.8 - i * 0.075, cz), IRON, 2.4);
    // the cage: hoops, and straps bent to the shape of a man
    const prof = [[0.06, 1.14], [0.19, 1.3], [0.25, 1.6], [0.25, 1.95], [0.17, 2.2], [0.03, 2.36]];
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); for (let j = 0; j < 5; j++) k.add(rod([cx + c * prof[j][0], prof[j][1], cz + s * prof[j][0]], [cx + c * prof[j + 1][0], prof[j + 1][1], cz + s * prof[j + 1][0]], 0.011, 3), IRON, 1.9); }
    for (const [r, y] of prof.slice(1, 5)) k.add(torus(r, 0.014, cx, y, cz, Math.PI / 2, 0, 10), IRON, 2.3);
    k.cyl(0.07, 0.05, 0.03, cx, 1.13, cz, IRON, 2, 6);
    // the bones: skull fallen forward, ribs, an arm through the bars, the legs hanging
    k.add(ico(0.085, 1, cx, 2.04, cz + 0.05, 0.9, 1.05, 1.05), BONE, 0.85).box(0.07, 0.035, 0.06, cx, 1.93, cz + 0.08, BONE, 0.7);
    for (const sx of [-1, 1]) k.box(0.03, 0.03, 0.02, cx + sx * 0.032, 2.03, cz + 0.13, 0x0a0806);
    k.add(rod([cx, 1.96, cz], [cx, 1.48, cz - 0.02], 0.018, 4), BONE, 0.7);
    for (let i = 0; i < 4; i++) { const g = new THREE.TorusGeometry(0.1 - i * 0.008, 0.011, 3, 8); g.rotateX(Math.PI / 2); g.scale(1, 1, 0.75); k.add(at(g, cx, 1.86 - i * 0.07, cz + 0.02), BONE, 0.75); }
    k.add(ico(0.08, 0, cx, 1.47, cz, 1.3, 0.6, 0.9), BONE, 0.7).box(0.24, 0.02, 0.03, cx, 1.9, cz, BONE, 0.75);
    k.add(rod([cx + 0.12, 1.9, cz], [cx + 0.24, 1.66, cz + 0.06], 0.014, 4), BONE, 0.8).add(rod([cx + 0.24, 1.66, cz + 0.06], [cx + 0.33, 1.42, cz + 0.12], 0.012, 4), BONE, 0.85).add(ico(0.025, 0, cx + 0.335, 1.4, cz + 0.12, 1, 1.5, 1), BONE, 0.85);
    k.add(rod([cx - 0.12, 1.9, cz], [cx - 0.16, 1.62, cz + 0.05], 0.014, 4), BONE, 0.8).add(rod([cx - 0.16, 1.62, cz + 0.05], [cx - 0.1, 1.42, cz + 0.12], 0.012, 4), BONE, 0.8);
    for (const sx of [-1, 1]) k.add(rod([cx + sx * 0.06, 1.46, cz], [cx + sx * 0.05, 1.18, cz + 0.03], 0.016, 4), BONE, 0.8).add(rod([cx + sx * 0.05, 1.18, cz + 0.03], [cx + sx * 0.03, 0.9, cz + 0.02], 0.013, 4), BONE, 0.75).add(xb(0.035, 0.02, 0.09, cx + sx * 0.03, 0.89, cz + 0.05, 0.5), BONE, 0.7);
    for (const [dx, y, l] of [[0.1, 1.5, 0.22], [-0.14, 1.7, 0.16], [0.02, 1.36, 0.2]]) k.add(xb(0.05, l, 0.008, cx + dx, y, cz + 0.12, 0.1, 0, dx), 0x3a3028, 0.9);
    crow(k, 0.25, 3.06, cz, 1.2);
  });

  // a garden bench of cast iron: scrolled arms on curved legs, a slatted seat, a back of scrolls about a roundel
  out.drGardenBench = (def, w, h, place) => piece('f:gbench', (k) => {
    const I = (g, kk = 1.7) => k.add(g, IRON, kk), zy = (pts, x) => pts.map((p) => [x, p[1], p[0]]);
    for (const sx of [-1, 1]) {
      const x = sx * 0.82;
      I(tube([[x, 0, 0.24], [x, 0.14, 0.17], [x, 0.3, 0.2], [x, 0.42, 0.22]], 0.022, 4, false, 6), 1.5);
      I(tube([[x, 0, -0.25], [x, 0.2, -0.2], [x, 0.44, -0.22], [x, 0.7, -0.25], [x, 0.93, -0.3]], 0.022, 4, false, 8), 1.5);
      I(tube([[x, 0.68, -0.25], [x, 0.7, -0.05], [x, 0.67, 0.14], ...zy(spiral(0.17, 0.59, 0, 0.08, 0.025, Math.PI / 2, Math.PI / 2 - 4.6, 6), x)], 0.02, 4, false, 14), 1.9);
      I(tube(zy(spiral(-0.08, 0.53, 0, 0.09, 0.02, 0.3, 0.3 + 5, 7), x), 0.013, 3, false, 10), 2.1);
      I(tube(zy(spiral(0.06, 0.2, 0, 0.1, 0.025, 2.6, 2.6 + 4.6, 6), x), 0.013, 3, false, 9), 2.1);
      k.box(0.03, 0.035, 0.46, x, 0.385, 0, IRON, 1.6).box(0.07, 0.02, 0.08, x, 0, 0.24, IRON, 1.3).box(0.07, 0.02, 0.08, x, 0, -0.25, IRON, 1.3);
      I(ico(0.03, 0, x, 0.955, -0.305), 2.2);
    }
    I(rod([-0.82, 0.2, 0], [0.82, 0.2, 0], 0.014, 4), 1.5);
    // the seat: slats, dipping a little to the back
    for (let i = 0; i < 6; i++) k.box(1.66, 0.022, 0.066, 0, 0.42 - Math.sin(i / 5 * Math.PI) * 0.018, -0.2 + i * 0.082, 0x2a2018, 1.0 + (i % 2) * 0.25 + (i === 5 ? 0.2 : 0));
    // the back: rails, a roundel, scrolls either side, slender bars
    I(tube([[-0.82, 0.9, -0.295], [-0.42, 0.93, -0.3], [0, 0.97, -0.305], [0.42, 0.93, -0.3], [0.82, 0.9, -0.295]], 0.02, 4, false, 10), 1.9);
    k.add(xb(1.64, 0.03, 0.025, 0, 0.52, -0.235, -0.1), IRON, 1.9);
    const bz = (y) => -0.235 - (y - 0.52) * 0.16;
    I(torus(0.13, 0.014, 0, 0.73, bz(0.73), -0.16, 0, 10), 2.2); I(torus(0.05, 0.012, 0, 0.73, bz(0.73), -0.16, 0, 6), 2.4);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; I(rod([Math.cos(a) * 0.05, 0.73 + Math.sin(a) * 0.05, bz(0.73)], [Math.cos(a) * 0.13, 0.73 + Math.sin(a) * 0.13, bz(0.73)], 0.008, 3), 2.2); }
    for (const sx of [-1, 1]) {
      I(tube(spiral(sx * 0.3, 0.8, bz(0.8), 0.1, 0.025, sx > 0 ? Math.PI : 0, (sx > 0 ? Math.PI : 0) + sx * 4.7, 7), 0.012, 3, false, 10), 2.2);
      I(tube(spiral(sx * 0.3, 0.62, bz(0.62), 0.08, 0.02, sx > 0 ? 0 : Math.PI, (sx > 0 ? 0 : Math.PI) + sx * 4.7, 7), 0.012, 3, false, 10), 2.2);
      I(tube(spiral(sx * 0.6, 0.7, bz(0.7), 0.11, 0.03, -Math.PI / 2, -Math.PI / 2 - sx * 4.7, 7), 0.012, 3, false, 10), 2.2);
      for (const u of [0.17, 0.45, 0.74]) I(rod([sx * u, 0.53, bz(0.53)], [sx * u, 0.91 + (0.82 - u) * 0.07, bz(0.93)], 0.009, 3), 1.8);
    }
  }, faceOf(place));

  // ---------- the grounds: the great pieces ----------
  /** water thrown in an arc from a to b, rising `rise` on the way: for the glow kit */
  const arc = (kg, a, b, rise, r = 0.03, n = 5, kk = 0.5) => {
    const P = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t * t + rise * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
    for (let i = 0; i < n; i++) kg.add(rod(P(i / n), P((i + 1) / n), r * (1 + i * 0.25), 3, r * (1 + (i + 1) * 0.25)), WATER, kk - i * 0.02);
    kg.add(ico(r * 3.2, 0, b[0], b[1], b[2], 1, 0.4, 1), 0xffffff, kk + 0.1);
  };
  /** a dolphin of the old fountains: big head, beak to +z, the body curling up to the flukes behind */
  const dolphin = (t, c = 0x6a8a7a) => {
    t.add(ico(0.18, 1, 0, 0.26, 0.18, 0.85, 0.85, 1.25), c, 0.95);
    { const g = new THREE.ConeGeometry(0.09, 0.26, 6); g.rotateX(Math.PI / 2 + 0.25); t.add(at(g, 0, 0.2, 0.46), c, 1.1); }
    t.box(0.13, 0.02, 0.16, 0, 0.165, 0.4, 0x101414);
    for (const sx of [-1, 1]) { t.add(ico(0.03, 0, sx * 0.125, 0.33, 0.28), 0x101414, 1).add(xb(0.03, 0.03, 0.14, sx * 0.12, 0.38, 0.26, 0.2, sx * 0.3), c, 1.2); t.add(xb(0.18, 0.03, 0.11, sx * 0.21, 0.2, 0.06, 0, sx * 0.4, sx * -0.5), c, 0.8); }
    const sp = [[0, 0.26, 0.1, 0.17], [0, 0.36, -0.16, 0.15], [0, 0.62, -0.34, 0.12], [0, 0.9, -0.32, 0.085], [0, 1.08, -0.2, 0.05]];
    for (let i = 0; i < 4; i++) t.add(rod(sp[i], sp[i + 1], sp[i][3], 6, sp[i + 1][3], true), c, 0.9 + (i % 2) * 0.12);
    for (let i = 0; i < 3; i++) t.add(xb(0.025, 0.12, 0.1, 0, 0.5 + i * 0.2, -0.4 + i * 0.04 - (i === 2 ? -0.06 : 0), -0.5 - i * 0.5), c, 1.15);
    for (const sx of [-1, 1]) t.add(xb(0.22, 0.03, 0.12, sx * 0.11, 1.13, -0.14, 0.6, 0, sx * 0.55), c, 1.1);
  };
  /** a lion mask for a spout, facing +z: brows, a nose, the open mouth, a ruff of mane */
  const mask = (t, s = 1, c = STONE_L) => sub(t, { s }, (m) => {
    m.add(ico(0.16, 1, 0, 0, 0, 1, 1, 0.6), c, 1);
    for (let i = 0; i < 5; i++) { const a = -0.3 + i * 0.94; m.add(ico(0.075, 0, Math.cos(a) * 0.17, Math.sin(a) * 0.17, -0.02), c, 0.78 + (i % 2) * 0.12); }
    m.box(0.07, 0.08, 0.08, 0, -0.02, 0.09, c, 1.14).box(0.1, 0.06, 0.05, 0, -0.1, 0.07, 0x141412).box(0.13, 0.03, 0.08, 0, -0.145, 0.07, c, 0.9);
    for (const sx of [-1, 1]) m.add(xb(0.09, 0.035, 0.05, sx * 0.065, 0.065, 0.085, 0, 0, sx * -0.35), c, 0.8).box(0.03, 0.022, 0.02, sx * 0.065, 0.03, 0.09, 0x141412);
  });

  // the gallows: a planked scaffold on braced posts, stairs up its front, the beam with three nooses over a long trap; crows wait on it
  out.drGallows = () => piece('f:gallows', (k, kg) => {
    const TM = 0x2a1c14, ROPE = 0x8a7a5a, T = (g, kk = 1) => k.add(g, TM, kk);
    for (let i = 0; i < 12; i++) k.box(0.3, 0.07, 2.56 + hash(i, 1) * 0.08, -1.9 + 0.158 + i * 0.3167, 1.03, 0, TM, 0.95 + hash(i, 4) * 0.55);
    for (const s of [-1, 1]) k.box(3.8, 0.14, 0.12, 0, 0.9, s * 1.24, TM, 0.8).box(0.12, 0.14, 2.6, s * 1.84, 0.9, 0, TM, 0.8);
    for (const x of [-0.95, 0, 0.95]) k.box(0.1, 0.12, 2.4, x, 0.91, 0, TM, 0.65);
    for (const x of [-1.8, 0, 1.8]) for (const z of [-1.2, 1.2]) { k.box(0.16, 0.92, 0.16, x, 0, z, TM, 0.9).box(0.26, 0.06, 0.26, x, 0, z, 0x5a5860, 0.9); stud(k, x, 0.97, z + 0.062 * Math.sign(z), 0.02, IRON, 3, Math.sign(z)); }
    for (const z of [-1.2, 1.2]) for (const s of [-1, 1]) T(beam([s * 1.72, 0.12, z], [s * 0.08, 0.86, z], 0.09), 1.2);
    for (const x of [-1.8, 1.8]) { T(beam([x, 0.12, -1.12], [x, 0.86, 1.12], 0.09), 1.2); T(beam([x, 0.86, -1.12], [x, 0.12, 1.12], 0.09), 1.05); }
    // the stairs along the front: stringers, treads, a landing, a handrail on newels
    for (const z of [1.34, 1.72]) T(beam([0.42, -0.04, z], [-1.15, 0.92, z], 0.09), 0.85);
    for (let i = 0; i < 5; i++) k.box(0.3, 0.04, 0.44, 0.2 - i * 0.3, (i + 1) * 0.183 - 0.04, 1.53, TM, 1.15 + (i % 2) * 0.25);
    k.box(0.75, 0.07, 0.44, -1.525, 1.03, 1.53, TM, 1.3).box(0.1, 1.03, 0.1, -1.85, 0, 1.7, TM, 0.9).box(0.1, 1.03, 0.1, -1.2, 0, 1.7, TM, 0.9);
    for (const [x, y0] of [[0.3, 0.1], [-0.45, 0.55], [-1.2, 1.1], [-1.85, 1.1]]) k.box(0.08, 0.9, 0.08, x, y0, 1.72, TM, 1.1).box(0.11, 0.04, 0.11, x, y0 + 0.9, 1.72, TM, 1.4);
    T(beam([0.34, 0.95, 1.72], [-1.2, 1.9, 1.72], 0.07), 1.35); T(beam([-1.2, 1.9, 1.72], [-1.88, 1.9, 1.72], 0.07), 1.35);
    // the uprights, their knee braces and back stays, the beam
    for (const sx of [-1, 1]) {
      const x = sx * 1.5;
      k.box(0.2, 4.25, 0.2, x, 0, -0.3, TM, 0.95); T(beam([x - sx * 0.02, 3.4, -0.3], [x - sx * 0.72, 4.24, -0.3], 0.12), 1.25); T(beam([x, 2.5, -0.38], [x, 1.1, -1.18], 0.11), 1.1);
      k.box(0.22, 0.06, 0.22, x, 3.34, -0.3, IRON, 2).box(0.22, 0.06, 0.22, x, 1.12, -0.3, IRON, 2).box(0.24, 0.3, 0.012, x, 4.16, -0.185, IRON, 2);
      for (const dy of [0.06, 0.2]) stud(k, x, 4.16 + dy, -0.175, 0.022, IRON, 3, 1);
      k.box(0.03, 0.24, 0.24, sx * 1.86, 4.19, -0.3, TM, 0.6);
      for (const y of [1.6, 2.4, 3.0]) k.box(0.012, 0.36, 0.012, x + (y * 3 % 1 - 0.5) * 0.1, y, -0.198, 0x120c08);
    }
    k.box(3.7, 0.22, 0.22, 0, 4.2, -0.3, TM, 1.15);
    // three nooses: turns round the beam, the rope, the coiled knot, the loop
    [-0.8, 0, 0.8].forEach((x, i) => {
      k.add(torus(0.135, 0.018, x - 0.02, 4.31, -0.3, 0, Math.PI / 2, 8), ROPE, 0.9).add(torus(0.135, 0.018, x + 0.025, 4.31, -0.3, 0, Math.PI / 2, 8), ROPE, 1.1);
      sub(k, { x, y: 4.19, z: -0.3, rz: (i - 1) * 0.04 + (i === 2 ? 0.07 : 0) }, (t) => {
        t.add(rod([0, 0, 0], [0, -0.92, 0], 0.016, 4), ROPE, 1);
        for (let j = 0; j < 6; j++) t.cyl(0.034, 0.034, 0.028, 0, -0.95 - j * 0.03, 0, ROPE, 0.8 + (j % 2) * 0.3, 5);
        const lp = new THREE.TorusGeometry(0.105, 0.016, 4, 10); lp.scale(1, 1.35, 1); t.add(at(lp, 0, -1.24, 0), ROPE, 1.05);
      });
    });
    // the trap: two leaves on strap hinges, a dark gap round them; the lever that draws its bolt
    k.box(2.52, 0.012, 0.68, 0, 1.095, -0.3, 0x060403).box(2.46, 0.02, 0.3, 0, 1.1, -0.46, 0x1a1008, 1.5).box(2.46, 0.02, 0.3, 0, 1.1, -0.14, 0x1a1008, 1.2);
    for (const x of [-1.0, -0.35, 0.35, 1.0]) for (const z of [-0.6, 0.0]) k.box(0.05, 0.012, 0.22, x, 1.118, z + (z < -0.3 ? 0.06 : -0.06), IRON, 2.2);
    k.box(0.3, 0.014, 0.05, 0, 1.12, -0.3, IRON, 2.6).add(rod([0.15, 1.125, -0.3], [1.72, 1.125, 0.42], 0.012, 3), IRON, 2.2);
    k.box(0.07, 0.2, 0.3, 1.74, 1.1, 0.5, IRON, 1.8); T(beam([1.74, 1.14, 0.44], [1.74, 1.92, 0.74], 0.05), 0.6); k.add(rod([1.74, 1.86, 0.72], [1.74, 2.06, 0.8], 0.03, 5, 0.03, true), TM, 1.8);
    // a coffin waiting at the back, its lid not yet nailed
    sub(k, { x: 0, y: 1.1, z: -1.0, ry: Math.PI / 2 }, (t) => {
      const PINE = 0x6a5a3a; t.box(0.44, 0.26, 0.5, 0, 0, -0.5, PINE, 0.8).box(0.5, 0.26, 0.5, 0, 0, -0.1, PINE, 0.9).box(0.42, 0.26, 0.9, 0, 0, 0.5, PINE, 0.75);
      t.add(xb(0.5, 0.03, 1.74, 0.06, 0.28, 0.1, 0, 0.09), PINE, 1.1).add(xb(0.05, 0.012, 0.5, 0.06, 0.3, -0.2, 0, 0.09), 0x1a1008, 1).add(xb(0.24, 0.012, 0.05, 0.05, 0.3, -0.3, 0, 0.09), 0x1a1008, 1);
    });
    // a lantern hung on one upright, a notice nailed to the other
    k.add(rod([-1.5, 2.3, -0.2], [-1.5, 2.34, 0.0], 0.012, 3), IRON, 2).add(rod([-1.5, 2.34, 0.0], [-1.5, 2.2, 0.0], 0.006, 3), IRON, 2).cyl(0.07, 0.07, 0.015, -1.5, 1.98, 0, IRON, 1.8, 4).cone(0.08, 0.07, -1.5, 2.13, 0, IRON, 1.8, 4);
    kg.box(0.07, 0.13, 0.07, -1.5, 1.995, 0, 0xffc870, 0.9);
    k.box(0.3, 0.4, 0.012, 1.5, 1.6, -0.19, 0xc8b890, 0.95); for (let i = 0; i < 5; i++) k.box(0.22 - (i % 2) * 0.05, 0.014, 0.006, 1.5, 1.92 - i * 0.055, -0.182, 0x1a1a1a); k.add(ico(0.03, 0, 1.56, 1.66, -0.18, 1, 1, 0.3), 0x7a1a1a, 1); stud(k, 1.5, 1.97, -0.18, 0.015, IRON, 3, 1);
    crow(k, -0.4, 4.42, -0.3, 0.2, 1.2); crow(k, 1.15, 4.42, -0.3, 2.4, 1.1); crow(k, -1.85, 2.04, 1.72, -1.0, 1.1);
  });

  // the fountain: a moulded basin, a baluster pier with lion masks spouting, a scalloped bowl spilling in threads,
  // and the veiled weeping figure over all. The great one has a second bowl and four dolphins in the basin.
  out.drFountain = (def, w) => piece(`f:dfountain:${w}`, (k, kg, tk) => {
    const R = w / 2 - 0.2, big = w >= 5, ST = 0x8a8478, seg = big ? 24 : 16;
    tk.geo(planarUV(lathe([[R + 0.16, 0], [R + 0.16, 0.08], [R + 0.08, 0.13], [R + 0.06, 0.4], [R + 0.13, 0.47], [R + 0.13, 0.55], [R - 0.1, 0.55], [R - 0.13, 0.48], [R - 0.14, 0.2]], seg), 1.2), 'honey');
    k.cyl(R - 0.1, R - 0.1, 0.02, 0, 0.47, 0, 0x2a4a4a, 1, seg); kg.cyl(R - 0.18, R - 0.18, 0.01, 0, 0.485, 0, 0x5a8a9a, 0.35, seg);
    const ripples = (x, z, r) => { const g = new THREE.RingGeometry(r, r + 0.035, 10); g.rotateX(-Math.PI / 2); kg.add(at(g, x, 0.497, z), 0x9ac8d8, 0.55); };
    // pilaster strips round the wall, a knob on the rim over each
    const np = big ? 16 : 8;
    for (let i = 0; i < np; i++) sub(k, { ry: (i / np) * Math.PI * 2 }, (t) => { t.box(0.16, 0.3, 0.06, 0, 0.12, R + 0.07, HONEY, 0.82).box(0.2, 0.05, 0.12, 0, 0.55, R + 0.02, HONEY, 1.05).add(ico(0.075, 0, 0, 0.66, R + 0.02), HONEY, 0.9); });
    moss(k, R * 0.7, 0.56, R * 0.7, 0.14, 0.3).add(ico(0.12, 0, -R * 0.9, 0.57, R * 0.42, 1.4, 0.3, 1), MOSS, 0.7).add(ico(0.14, 0, R * 0.2, 0.1, -R - 0.12, 1.3, 0.7, 0.6), MOSS, 0.8);
    // the pier
    const y1 = big ? 1.9 : 1.3, Rb = big ? 1.3 : 0.7, ps = (y1 - 0.45) / 1.45, pr = big ? 1 : 0.8;
    k.add(lathe([[0.46, 0.4], [0.46, 0.55], [0.36, 0.62], [0.3, 0.7], [0.24, 0.95], [0.3, 1.2], [0.33, 1.36], [0.24, 1.6], [0.2, 1.72], [0.3, 1.84], [0.4, 1.9]].map(([r, y]) => [r * pr, 0.45 + (y - 0.45) * ps]), 10), ST, 1);
    k.cyl(0.5 * pr, 0.5 * pr, 0.1, 0, 0.42, 0, ST, 0.8, 8);
    const my = 0.45 + (1.3 - 0.45) * ps, mr = 0.31 * pr;
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + (big ? 0 : Math.PI / 4);
      sub(k, { ry: a }, (t) => sub(t, { y: my, z: mr }, (m) => mask(m, big ? 1 : 0.75, ST)));
      const c = Math.sin(a), s = Math.cos(a), far = big ? 1.25 : 0.82;
      arc(kg, [c * (mr + 0.08), my - 0.08, s * (mr + 0.08)], [c * far, 0.5, s * far], 0.1, 0.022, 4); ripples(c * far, s * far, 0.1);
    }
    // the bowl: a scalloped rim, water standing in it, a thread falling from every dip
    const bowl = (y0, Rw, n, sg) => {
      k.add(ripple(lathe([[Rw * 0.25, y0 - 0.06], [Rw * 0.42, y0], [Rw * 0.8, y0 + 0.1], [Rw, y0 + 0.2], [Rw + 0.04, y0 + 0.25], [Rw - 0.05, y0 + 0.25], [Rw - 0.12, y0 + 0.18], [Rw * 0.4, y0 + 0.1]], sg), n, (y) => (y > y0 + 0.14 ? 0.07 : 0)), ST, 1.06);
      kg.cyl(Rw - 0.08, Rw - 0.08, 0.01, 0, y0 + 0.215, 0, 0x7aaaba, 0.4, sg);
      k.add(lathe([[Rw * 0.2, y0 - 0.1], [Rw * 0.3, y0 - 0.07], [Rw * 0.26, y0 - 0.03]], 8), ST, 0.85);
    };
    const falls = (y0, Rw, n, yEnd, rEnd) => { for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), r0 = Rw * 0.955; kg.add(rod([c * r0, y0 + 0.23, s * r0], [c * (r0 + 0.04), yEnd, s * (r0 + 0.04)], 0.03, 3, 0.022), WATER, 0.5 + (i % 2) * 0.08).add(rod([c * r0, y0 + 0.24, s * r0], [c * (r0 + 0.03), y0 - 0.1, s * (r0 + 0.03)], 0.04, 3, 0.03), 0xffffff, 0.6); rEnd(c * (r0 + 0.04), s * (r0 + 0.04)); } };
    bowl(y1, Rb, 8, 16); falls(y1, Rb, 8, 0.5, (x, z) => ripples(x, z, 0.09));
    let fy = y1 + 0.25;
    if (big) {
      k.add(lathe([[0.26, 2.1], [0.2, 2.2], [0.14, 2.42], [0.2, 2.66], [0.16, 2.74], [0.26, 2.8]], 8), ST, 0.95);
      bowl(2.82, 0.56, 6, 12); falls(2.82, 0.56, 6, 2.12, () => {});
      fy = 3.02;
      // four dolphins in the basin, on rocks, spouting outward
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + Math.PI / 4, c = Math.sin(a), s = Math.cos(a);
        sub(k, { x: c * 1.72, z: s * 1.72, y: 0.46, ry: a, s: 0.95 }, (t) => { t.add(ico(0.32, 0, 0, 0.02, -0.08, 1.1, 0.5, 1.2), 0x5a5860, 0.9).add(ico(0.18, 0, 0.2, 0.0, 0.2, 1, 0.5, 1), 0x5a5860, 1.1); dolphin(t); });
        arc(kg, [c * 2.16, 0.65, s * 2.16], [c * 2.55, 0.5, s * 2.55], 0.14, 0.02, 4); ripples(c * 2.55, s * 2.55, 0.08);
      }
    }
    // the weeping figure: veiled, her hands lifted to the veil; she stands on a drum from which four small jets rise
    k.cyl(0.24, 0.28, 0.12, 0, fy - 0.07, 0, ST, 0.9, 8);
    sub(k, { y: fy + 0.05, s: 0.8 }, (t) => {
      robed(t, { c: 0x9a968c, d: 0x8a867c, bow: 0.45, L: [[-0.3, 1.26, 0.1], [-0.15, 1.52, 0.16]], R: [[0.3, 1.26, 0.1], [0.15, 1.52, 0.16]] });
      const vl = new THREE.LatheGeometry([[0.3, 0.5], [0.27, 0.9], [0.24, 1.2], [0.19, 1.45], [0.12, 1.58], [0.001, 1.62]].map(([x, y]) => new THREE.Vector2(x, y)), 10, Math.PI * 0.42, Math.PI * 1.16);
      t.add(ripple(vl, 9, (y) => 0.1 * Math.max(0, 1 - (y - 0.5) / 1.1)), 0x8a867c, 0.92);
    });
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4, c = Math.cos(a), s = Math.sin(a); arc(kg, [c * 0.26, fy + 0.02, s * 0.26], [c * (big ? 0.42 : 0.5), fy - 0.02, s * (big ? 0.42 : 0.5)], 0.16, 0.012, 3, 0.55); }
  });

  // the Water Organ: an arcaded screen of honey stone. Ranks of pipes stand in the middle bay over a great mask that
  // pours down three steps to the pool; musicians and water bearers in shell-headed niches; masks on the piers fill shell basins.
  out.drOrgan = (def, w, h) => piece(`f:organ:${w}x${h}`, (k, kg, tk) => {
    const ST = 0x8a8478, FIG = 0x9a968c, PIPE = 0x7a8a80, zf = -0.3, hw = w / 2;
    tk.box('honey', w, 4.6, 1.2, 0, 0, -0.9, 1.4); tk.box('sandstone', w, 0.9, 0.1, 0, 0, zf + 0.03, 1.4);
    k.box(w, 0.1, 0.16, 0, 0.86, zf + 0.06, HONEY, 1.1).box(w, 0.1, 0.22, 0, 4.5, zf + 0.09, HONEY, 1.12).box(w, 0.06, 0.14, 0, 3.94, zf + 0.05, HONEY, 1.05).box(w + 0.1, 0.06, 1.3, 0, 4.6, -0.9, HONEY, 0.95);
    for (let i = -2; i <= 2; i++) {
      const x = i * 2.6;
      // the niche: a dark recess in a moulded arch, a sill, a keystone, the ribs of a shell in its head
      k.add(at(archGeo(1.6, 2.6, 1.9, 0.06), x, 0.95, zf + 0.02), 0x1c1a18, 1);
      const sh = archShape(1.92, 2.78, 1.94); sh.holes.push(archShape(1.6, 2.6, 1.9)); const av = new THREE.ExtrudeGeometry(sh, { depth: 0.14, bevelEnabled: false, curveSegments: 5 }); k.add(at(av, x, 0.95, zf), HONEY, 1.08);
      k.box(1.96, 0.1, 0.5, x, 0.9, zf + 0.22, HONEY, 0.98).box(0.24, 0.3, 0.22, x, 3.46, zf + 0.1, HONEY, 1.18).box(0.16, 0.06, 0.24, x, 3.7, zf + 0.1, HONEY, 0.9);
      for (let j = 0; j < 9; j++) { const a = Math.PI * (0.06 + j * 0.11), L = 0.42 + Math.sin(a) * 0.2; k.add(rod([x, 2.84, zf + 0.06], [x + Math.cos(a) * L * 1.5, 2.84 + Math.sin(a) * L, zf + 0.06], 0.03, 3, 0.075), HONEY, 0.8 + (j % 2) * 0.16); }
      k.add(ico(0.1, 0, x, 2.84, zf + 0.08, 1, 1, 0.5), HONEY, 1.1);
      tk.geo(planarUV(bx(2.06, 0.34, 0.04, x, 4.08, zf + 0.02), 0.34), 'strap');
      if (i) {
        // a figure on a low pedestal: trumpeters next the middle, water bearers at the ends
        k.box(0.62, 0.26, 0.42, x, 1.0, zf + 0.26, ST, 0.95).box(0.7, 0.05, 0.48, x, 1.26, zf + 0.26, ST, 1.1);
        const sx = Math.sign(i), far = Math.abs(i) === 2;
        sub(k, { x, y: 1.31, z: zf + 0.26, s: 0.98, sx: -sx }, (t) => {
          if (!far) {
            robed(t, { c: FIG, bow: -0.15, turn: 0.4, hair: true, ph: i, R: [[0.3, 1.2, 0.14], [0.14, 1.42, 0.2]] });
            t.add(rod([0.1, 1.44, 0.18], [0.5, 1.78, 0.42], 0.016, 5, 0.03), FIG, 1.1).add(rod([0.5, 1.78, 0.42], [0.58, 1.85, 0.47], 0.03, 6, 0.09), FIG, 1.15);
          } else {
            robed(t, { c: FIG, bow: 0.25, turn: -0.3, hair: true, ph: i, R: [[0.28, 0.98, 0.12], [0.16, 0.9, 0.3]], L: [[-0.26, 0.96, 0.14], [-0.02, 0.84, 0.3]] });
            sub(t, { x: 0.06, y: 0.84, z: 0.34, rx: 1.1 }, (u) => u.add(lathe([[0, 0], [0.09, 0], [0.13, 0.1], [0.1, 0.22], [0.06, 0.26], [0.09, 0.3]], 8), FIG, 0.9));
          }
        });
        if (far) { kg.add(rod([x - sx * 0.06, 2.1, zf + 0.84], [x - sx * 0.06, 1.0, zf + 0.92], 0.025, 3, 0.04), WATER, 0.5); kg.add(ico(0.1, 0, x - sx * 0.06, 1.0, zf + 0.92, 1, 0.4, 1), 0xffffff, 0.6); k.box(0.5, 0.1, 0.3, x - sx * 0.06, 0.9, zf + 0.9, ST, 0.8); }
      }
    }
    // the piers between the bays: a base, a capital, a pinnacle or an urn; and a mask spouting into a shell basin
    for (let j = 0; j < 6; j++) {
      const x = -6.5 + j * 2.6, outer = j === 0 || j === 5;
      tk.box('honey', 0.5, 4.6, 0.5, x, 0, -0.2, 1.4);
      k.box(0.62, 0.5, 0.6, x, 0, -0.18, HONEY, 0.85).box(0.56, 0.06, 0.56, x, 0.5, -0.19, HONEY, 1.1).box(0.56, 0.06, 0.56, x, 3.88, -0.19, HONEY, 1.05).box(0.64, 0.12, 0.62, x, 4.5, -0.18, HONEY, 1.12);
      k.box(0.3, 2.3, 0.02, x, 1.2, 0.055, HONEY, 0.8);
      if (outer) { k.box(0.4, 0.2, 0.4, x, 4.62, -0.2, HONEY, 0.95).add(at(ripple(lathe([[0, 0], [0.12, 0], [0.08, 0.08], [0.1, 0.14], [0.2, 0.3], [0.21, 0.4], [0.14, 0.5], [0.16, 0.56], [0.08, 0.62], [0.03, 0.74], [0, 0.76]], 12), 6, (y) => (y > 0.12 && y < 0.34 ? 0.08 : 0)), x, 4.82, -0.2), HONEY, 1.05); }
      else if (Math.abs(x) > 3) pinnacle(k, x, 4.62, -0.2, 0.8, 0.14);
      if (!outer) {
        sub(k, { x, y: 2.0, z: 0.06 }, (t) => mask(t, 0.95, ST));
        const bs = new THREE.LatheGeometry([[0.05, -0.1], [0.2, -0.04], [0.36, 0.1], [0.4, 0.16], [0.34, 0.16], [0.15, 0.04]].map(([r, y]) => new THREE.Vector2(r, y)), 10, 0, Math.PI); bs.rotateY(-Math.PI / 2);
        k.add(at(ripple(bs, 9, 0.06), x, 1.02, 0.05), ST, 1.05).box(0.2, 0.52, 0.2, x, 0.5, 0.12, ST, 0.85);
        kg.add(at(new THREE.CircleGeometry(0.3, 8, 0, Math.PI).rotateX(-Math.PI / 2), x, 1.15, 0.06), 0x7aaaba, 0.42);
        arc(kg, [x, 1.86, 0.2], [x, 1.16, 0.26], 0.02, 0.022, 3);
        for (const dx of [-0.2, 0.2]) kg.add(rod([x + dx, 1.17, 0.32], [x + dx * 1.1, 0.06, 0.4], 0.02, 3, 0.03), WATER, 0.48);
      }
    }
    // a balustrade over the outer bays
    for (const sx of [-1, 1]) { k.box(3.2, 0.07, 0.2, sx * 4.85, 5.02, -0.3, HONEY, 1.1).box(3.2, 0.06, 0.2, sx * 4.85, 4.63, -0.3, HONEY, 0.9); for (let u = 3.56; u < 6.3; u += 0.34) if (Math.abs(u - 3.9) > 0.3) k.add(at(lathe([[0.04, 0], [0.065, 0.1], [0.035, 0.22], [0.05, 0.34]], 5), sx * u, 4.68, -0.3), HONEY, 0.95); k.box(0.3, 0.46, 0.26, sx * 3.25, 4.63, -0.3, HONEY, 1); }
    // the pediment: a moulded gable, the arms carved in it, an urn on its point
    const ped = new THREE.Shape(); ped.moveTo(-3, 0); ped.lineTo(0, 1.4); ped.lineTo(3, 0); ped.closePath();
    const pg = new THREE.ExtrudeGeometry(ped, { depth: 1.0, bevelEnabled: false }); pg.translate(0, 4.6, -1.2); tk.geo(planarUV(pg, 1.4), 'honey');
    for (const sx of [-1, 1]) { const rk = beam([sx * 3.12, 4.64, 0], [sx * -0.02, 6.1, 0], 0.14); rk.scale(1, 1, 8); k.add(at(rk, 0, 0, -0.66), HONEY, 1.1); }
    k.box(6.2, 0.1, 1.14, 0, 4.6, -0.68, HONEY, 1.05);
    { const cg = new THREE.PlaneGeometry(0.9, 0.9); tk.geo(at(cg, 0, 5.2, -0.19), 'carve'); }
    for (const sx of [-1, 1]) k.add(tube(spiral(sx * 1.25, 4.98, -0.18, 0.22, 0.05, sx > 0 ? Math.PI : 0, (sx > 0 ? Math.PI : 0) - sx * 5, 8), 0.035, 4, false, 12), HONEY, 1.15).add(ico(0.07, 0, sx * 2.0, 4.86, -0.18, 1, 1, 0.5), HONEY, 1.15);
    k.box(0.4, 0.12, 0.4, 0, 6.0, -0.7, HONEY, 1).add(at(ripple(lathe([[0, 0], [0.1, 0], [0.065, 0.06], [0.08, 0.1], [0.165, 0.21], [0.17, 0.3], [0.11, 0.37], [0.12, 0.41], [0.06, 0.45], [0.02, 0.54], [0, 0.55]], 12), 6, (y) => (y > 0.09 && y < 0.24 ? 0.08 : 0)), 0, 6.12, -0.7), HONEY, 1.08);
    // the organ: a wind chest on brackets, a rank of tall pipes and a rank of small before them, each with its mouth
    k.box(1.56, 0.2, 0.36, 0, 2.3, zf + 0.2, 0x3a2a1a, 1.1).box(1.6, 0.04, 0.4, 0, 2.5, zf + 0.2, GILT, 0.7).box(1.6, 0.03, 0.4, 0, 2.28, zf + 0.2, GILT, 0.6);
    for (const sx of [-1, 1]) k.add(xb(0.1, 0.3, 0.3, sx * 0.62, 2.16, zf + 0.14, 0.5), ST, 0.9);
    for (let i = 0; i < 9; i++) { const u = (i - 4) * 0.17, hh = 1.32 - Math.abs(i - 4) * 0.13, y = 2.54; k.cyl(0.066, 0.066, hh, u, y, zf + 0.14, PIPE, 1.0 + (i % 2) * 0.14, 7).box(0.07, 0.03, 0.02, u, y + 0.2, zf + 0.2, 0x101010).box(0.08, 0.012, 0.03, u, y + 0.235, zf + 0.2, GILT, 0.9); k.box(0.1, 0.02, 0.1, u, y + hh - 0.06, zf + 0.14, GILT, 0.75); }
    for (let i = 0; i < 10; i++) { const u = (i - 4.5) * 0.15, hh = 0.34 + Math.abs(i - 4.5) * 0.07, y = 2.54; k.cyl(0.04, 0.04, hh, u, y, zf + 0.32, PIPE, 1.25 + (i % 2) * 0.12, 5).box(0.05, 0.022, 0.014, u, y + 0.1, zf + 0.36, 0x101010); }
    // the great mask under the chest, and the sheet of water it throws on the first step
    sub(k, { x: 0, y: 1.92, z: zf + 0.12 }, (t) => mask(t, 2.0, ST));
    kg.box(0.34, 0.5, 0.05, 0, 1.24, zf + 0.34, WATER, 0.6); kg.box(0.1, 0.5, 0.06, 0.06, 1.24, zf + 0.345, 0xffffff, 0.75);
    // the cascade: three stepped basins, each with a lip, a sheet falling from it streaked with white, scrolled cheeks
    for (let s = 0; s < 3; s++) {
      const wd = 2.4 + s * 0.8, y = 1.2 - s * 0.4, z = 0.2 + s * 0.6;
      k.box(wd, y + 0.25, 0.8, 0, 0, z, ST, 0.82 + s * 0.06).box(wd + 0.08, 0.07, 0.86, 0, y + 0.2, z, ST, 1.12).box(wd - 0.3, 0.02, 0.6, 0, y + 0.265, z, 0x2a4a4a);
      kg.box(wd - 0.36, 0.012, 0.56, 0, y + 0.28, z, 0x7aaaba, 0.42);
      const fz = z + 0.44, drop = s < 2 ? 0.4 : y + 0.2;
      kg.box(wd - 0.5, drop + 0.08, 0.04, 0, y + 0.2 - drop, fz, WATER, 0.52);
      for (let u = -wd / 2 + 0.36; u < wd / 2 - 0.3; u += 0.27) kg.box(0.07 + hash(Math.round(u * 10), s) * 0.06, drop + 0.08, 0.05, u + hash(s, Math.round(u * 10)) * 0.1, y + 0.2 - drop, fz + 0.004, 0xffffff, 0.66 + hash(Math.round(u * 7), s + 3) * 0.2);
      if (s === 2) for (let u = -wd / 2 + 0.4; u < wd / 2 - 0.3; u += 0.4) kg.add(ico(0.1, 0, u, y + 0.22 - drop, fz + 0.08, 1.4, 0.5, 1), 0xffffff, 0.8);
      for (const sx of [-1, 1]) {
        const cx = sx * (wd / 2 + 0.1);
        k.box(0.26, y + 0.42, 0.84, cx, 0, z, ST, 0.95).box(0.3, 0.06, 0.88, cx, y + 0.42, z, ST, 1.15);
        k.add(tube(spiral(z + 0.2, y + 0.3, 0, 0.16, 0.04, Math.PI / 2, Math.PI / 2 - 5.2, 8).map((p) => [cx + sx * 0.14, p[1], p[0]]), 0.03, 4, false, 12), ST, 1.25);
        if (s === 2) k.add(ico(0.16, 1, cx, y + 0.64, z + 0.2), ST, 1.1).cyl(0.07, 0.1, 0.06, cx, y + 0.46, z + 0.2, ST, 0.9, 6);
      }
    }
    // the end pedestals, a dolphin on each spouting toward the pool
    for (const sx of [-1, 1]) {
      const px = sx * (hw - 0.6);
      k.box(1.2, 0.14, 1.2, px, 0, 0.8, ST, 0.85).box(1.04, 0.56, 1.04, px, 0.14, 0.8, ST, 1).box(1.2, 0.1, 1.2, px, 0.7, 0.8, ST, 1.12);
      for (let f = 0; f < 4; f++) sub(k, { x: px, z: 0.8, ry: f * Math.PI / 2 }, (t) => t.box(0.74, 0.34, 0.012, 0, 0.25, 0.521, ST, 0.7));
      sub(k, { x: px, y: 0.8, z: 0.75, ry: -sx * 0.6, s: 1.05 }, (t) => dolphin(t));
      arc(kg, [px - sx * 0.3, 1.02, 1.3], [px - sx * 0.75, 0.05, 1.9], 0.12, 0.022, 4);
    }
    // ivy getting a hold on the stone
    ivy(tk, 1.9, 3.4, -hw + 0.9, 0.2, zf + 0.012); ivy(tk, 1.5, 2.6, hw - 1.3, 2.0, zf + 0.012); ivy(tk, 1.3, 2.2, 6.5, 0.1, 0.07);
    moss(k, -3.4, 0.98, 0.05, 0.16, 0.3).add(ico(0.14, 0, 5.3, 0.96, 0.1, 1.5, 0.3, 1), MOSS, 0.7).add(ico(0.12, 0, -hw + 0.2, 0.84, 1.3, 1, 0.35, 1.4), MOSS, 0.9);
  });

  // the estate gate: rusticated piers under ball finials, a pair of leaves with spear-headed bars, dog bars and scrollwork,
  // and over them a gilded overthrow bearing the family's D in a crowned ring
  out.drEstateGate = (def, w, h) => piece(`f:estategate:${w}`, (k, kg, tk) => {
    const PS = 0x6a6460, PL = 0x7a746c, I = (g, kk = 1.7) => k.add(g, IRON, kk), G = (g, kk = 0.85) => k.add(g, GILT, kk), hw = w / 2, gw = hw - 0.25;
    for (const sx of [-1, 1]) {
      const x = sx * (hw + 0.1);
      k.box(0.8, 0.3, 0.8, x, 0, 0, PS, 0.85).box(0.74, 0.05, 0.74, x, 0.3, 0, PL, 1.05);
      for (let c = 0; c < 6; c++) k.box(c % 2 ? 0.64 : 0.7, 0.4, c % 2 ? 0.64 : 0.7, x, 0.35 + c * 0.43, 0, c % 2 ? PS : PL, c % 2 ? 0.8 : 0.96 + (c % 3) * 0.05).box(0.6, 0.03, 0.6, x, 0.75 + c * 0.43, 0, PS, 0.6);
      k.box(0.76, 0.07, 0.76, x, 2.93, 0, PL, 1.1).box(0.8, 0.12, 0.8, x, 3.0, 0, PL, 0.98).box(0.7, 0.07, 0.7, x, 3.12, 0, PL, 1.12);
      k.cyl(0.14, 0.22, 0.12, x, 3.19, 0, PL, 0.9, 8).add(ico(0.26, 1, x, 3.53, 0), PL, 1.05).cyl(0.2, 0.2, 0.03, x, 3.515, 0, PS, 0.9, 10);
      for (const y of [0.7, 2.1]) k.box(0.14, 0.1, 0.12, sx * (gw + 0.06), y, 0, IRON, 2);
      moss(k, x + 0.2, 0.32, 0.36, 0.1, 0.5).add(ico(0.1, 0, x - 0.3, 3.2, 0.2, 1.3, 0.4, 1), MOSS, 0.75);
      k.add(xb(0.2, 0.14, 0.006, x + 0.1, 1.5 + sx * 0.4, 0.352, 0, 0, 0.6), 0xa8a878, 0.7);
    }
    ivy(tk, 0.8, 2.4, -(hw + 0.1) - 0.05, 0, 0.36); ivy(tk, 0.7, 1.6, hw + 0.2, 0, -0.36, Math.PI);
    const yt = (u) => 2.22 + 0.6 * Math.cos((Math.abs(u) / hw) * Math.PI / 2);
    for (const sx of [-1, 1]) {
      // the frame of the leaf: hinge stile, meeting stile, three rails, the swept top rail
      k.box(0.07, 2.4, 0.07, sx * (gw - 0.035), 0.06, 0, IRON, 1.5).box(0.06, 3.0, 0.07, sx * 0.04, 0.06, 0, IRON, 1.5);
      for (const y of [0.1, 1.05, 1.25]) k.box(gw - 0.06, 0.05, 0.05, sx * (gw / 2 + 0.01), y, 0, IRON, 1.6);
      const tp = []; for (let i = 0; i <= 8; i++) { const u = 0.05 + (gw - 0.09) * i / 8; tp.push([sx * u, yt(u) - 0.1, 0]); }
      I(tube(tp, 0.026, 4, false, 10), 1.6);
      for (let j = 0; j < 12; j++) {
        const u = 0.25 + j * 0.2, x = sx * u, top = yt(u);
        I(rod([x, 0.12, 0], [x, top, 0], 0.019, 4), j % 2 ? 1.5 : 1.8); k.cone(0.045, 0.17, x, top, 0, GILT, 0.8, 4).cyl(0.034, 0.034, 0.035, x, top - 0.04, 0, IRON, 2.4, 4);
        // a dog bar between each pair, and a ring in the band above the lock rail
        if (j < 11) { const xd = sx * (u + 0.1); I(rod([xd, 0.12, 0], [xd, 0.72, 0], 0.014, 3), 2); k.cone(0.03, 0.1, xd, 0.72, 0, IRON, 2.4, 4); }
        I(torus(0.068, 0.012, sx * (u - 0.1), 1.175, 0, 0, 0, 8, Math.PI * 2, 3), 2.2);
      }
      // a roundel in the upper panel: a ring, four scrolls and a gilt rose
      const cx = sx * 1.45, cy = 1.82;
      I(torus(0.4, 0.028, cx, cy, 0, 0, 0, 16), 2); I(torus(0.44, 0.012, cx, cy, 0, 0, 0, 16, Math.PI * 2, 3), 2.3);
      for (let q = 0; q < 4; q++) { const a = q * Math.PI / 2 + Math.PI / 4; I(tube(spiral(cx + Math.cos(a) * 0.2, cy + Math.sin(a) * 0.2, 0.012, 0.17, 0.04, a + Math.PI, a + Math.PI + 5, 7), 0.014, 3, false, 10), 2.3); }
      G(ico(0.07, 0, cx, cy, 0, 1, 1, 0.8), 0.9);
      // scrolls under the top rail by the hinge and by the meeting stile
      I(tube(spiral(sx * (gw - 0.3), 2.02, 0.01, 0.16, 0.04, sx > 0 ? 0 : Math.PI, (sx > 0 ? 0 : Math.PI) + sx * 5, 7), 0.014, 3, false, 10), 2.2);
      I(tube(spiral(sx * 0.3, 2.5, 0.01, 0.16, 0.04, sx > 0 ? Math.PI : 0, (sx > 0 ? Math.PI : 0) - sx * 5, 7), 0.014, 3, false, 10), 2.2);
    }
    // the lock: a box on the meeting stiles, brass plates, a ring to turn
    k.box(0.26, 0.28, 0.11, 0.05, 0.98, 0, IRON, 2.1).box(0.1, 0.14, 0.13, 0.08, 1.05, 0, BRASS, 0.75).box(0.02, 0.06, 0.14, 0.08, 1.08, 0, 0x040404);
    for (const s of [-1, 1]) I(torus(0.06, 0.012, -0.03, 1.02, s * 0.075, 0.2 * s, 0, 8), 2.6);
    // the overthrow: an arched bar from pier to pier, scrolls rising along it, spikes between, and the crowned monogram
    const oy = (u) => 2.78 + 0.5 * Math.cos((Math.abs(u) / gw) * Math.PI / 2);
    { const p = []; for (let i = 0; i <= 12; i++) { const u = -gw + 2 * gw * i / 12; p.push([u, oy(u), 0]); } I(tube(p, 0.03, 4, false, 16), 1.6); G(tube(p.map(([x, y]) => [x * 0.985, y + 0.09, 0]), 0.014, 3, false, 16), 0.8); }
    for (const sx of [-1, 1]) {
      I(tube(spiral(sx * 0.62, oy(0.62) + 0.3, 0, 0.21, 0.05, -Math.PI / 2, -Math.PI / 2 + sx * 5.2, 9), 0.018, 3, false, 12), 2.1);
      I(tube(spiral(sx * 1.22, oy(1.22) + 0.24, 0, 0.15, 0.04, -Math.PI / 2, -Math.PI / 2 - sx * 5.2, 8), 0.016, 3, false, 11), 2.1);
      I(tube(spiral(sx * 1.74, oy(1.74) + 0.2, 0, 0.11, 0.03, -Math.PI / 2, -Math.PI / 2 + sx * 5.2, 7), 0.014, 3, false, 10), 2.1);
      for (const u of [0.92, 1.48, 2.0, 2.4]) { I(rod([sx * u, oy(u), 0], [sx * u, oy(u) + 0.24, 0], 0.012, 3), 2); k.cone(0.03, 0.1, sx * u, oy(u) + 0.24, 0, GILT, 0.85, 4); }
      G(ico(0.04, 0, sx * 0.62, oy(0.62) + 0.3, 0), 0.9); G(ico(0.035, 0, sx * 1.22, oy(1.22) + 0.24, 0), 0.9);
    }
    const my = oy(0) + 0.36;
    G(torus(0.26, 0.026, 0, my, 0, 0, 0, 16), 0.9); G(torus(0.3, 0.01, 0, my, 0, 0, 0, 16, Math.PI * 2, 3), 0.7);
    { G(at(new THREE.BoxGeometry(0.05, 0.3, 0.04), -0.08, my, 0), 1); const d = new THREE.TorusGeometry(0.15, 0.024, 4, 8, Math.PI); d.rotateZ(-Math.PI / 2); G(at(d, -0.08, my, 0), 1); }
    I(rod([0, oy(0), 0], [0, my - 0.26, 0], 0.02, 4), 2);
    // the crown: a band, five points with pearls
    G(xb(0.3, 0.04, 0.04, 0, my + 0.3, 0), 0.9); for (let i = -2; i <= 2; i++) { k.cone(0.03, 0.1 + (i % 2 ? 0 : 0.04), i * 0.07, my + 0.32, 0, GILT, 0.9, 4); G(ico(0.018, 0, i * 0.07, my + 0.44 + (i % 2 ? 0 : 0.04), 0), 1.1); }
  });

  return out;
}
