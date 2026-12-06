// Finer versions of some Draynor garden pieces: see the end of draynor.js.
// Here: the gate towers and their bronze beasts, the gate piers, the gilded figures, group and bust, the garden
// statues, the domed pavilion, the lantern pier and the tall obelisk. The sculpture is built from rounded forms:
// swept limbs, turned bodies, lofted membranes; then weathered (verdigris, lichen, tarnish) over the whole figure.
export default function fine(K, base) {
  const { THREE, mergeGeometries, piece, hash, vOf, faceOf, archGeo, planarUV, bx, ogee, mullion, C } = K;
  const { HONEY, IRON, GILT } = C;
  void base;

  // ---------- helpers ----------
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const at = (g, x, y, z) => { g.translate(x, y, z); return g; };
  const zuv = (g) => { if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; };
  const flat = (g) => { const f = g.index ? g.toNonIndexed() : g; f.computeVertexNormals(); return f; };
  /** smooth normals over a shape whatever its seams: every vertex at one place shares one normal */
  const smooth = (g) => {
    g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals();
    const p = g.attributes.position, n = g.attributes.normal, m = new Map(), key = (i) => `${Math.round(p.getX(i) * 2e3)},${Math.round(p.getY(i) * 2e3)},${Math.round(p.getZ(i) * 2e3)}`;
    for (let i = 0; i < p.count; i++) { const kk = key(i); let a = m.get(kk); if (!a) m.set(kk, (a = [0, 0, 0])); a[0] += n.getX(i); a[1] += n.getY(i); a[2] += n.getZ(i); }
    for (let i = 0; i < p.count; i++) { const a = m.get(key(i)), l = Math.hypot(a[0], a[1], a[2]) || 1; n.setXYZ(i, a[0] / l, a[1] / l, a[2] / l); }
    return g;
  };
  /** a turned profile: [radius, height] pairs from the bottom up */
  const lathe = (pts, seg = 14) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(r, 0.0005), y)), seg);
  /** a ball, stretched and placed */
  const orb = (r, x, y, z, sx = 1, sy = 1, sz = 1, ws = 12, hs = 9) => { const g = new THREE.SphereGeometry(r, ws, hs); g.scale(sx, sy, sz); return at(g, x, y, z); };
  /** push a turned shape in and out round its axis: folds of cloth, flutes, gadroons. amt may be a function of height */
  const wave = (n, th, ph, n2, amt2, y) => 2 * Math.pow(0.5 + 0.5 * Math.cos(n * th + ph), 0.6) - 1 + (n2 ? amt2 * Math.cos(n2 * th + ph * 2.3 + y * 2) : 0);
  const ripple = (g, n, amt, ph = 0, n2 = 0, amt2 = 0) => {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z); if (r < 1e-4) continue;
      const th = Math.atan2(z, x), a = typeof amt === 'function' ? amt(p.getY(i), th) : amt;
      const f = 1 + a * wave(n, th, ph, n2, amt2, p.getY(i));
      p.setX(i, x * f); p.setZ(i, z * f);
    }
    return smooth(g);
  };
  /** cloth: a turned shape rippled into folds and added to the kit, the hollows of the folds darkened */
  const drape = (t, g, hex, kk, n, amt, ph = 0, n2 = 0, amt2 = 0, dark = 0.85) => {
    t.add(ripple(g, n, amt, ph, n2, amt2), hex, kk);
    const part = t.parts[t.parts.length - 1], p = part.attributes.position, c = part.attributes.color;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), th = Math.atan2(p.getZ(i), p.getX(i)), a = typeof amt === 'function' ? amt(y, th) : amt, w = wave(n, th, ph, n2, amt2, y) / (1 + amt2);
      const f = 1 - dark * Math.min(1, a / 0.08) * (0.5 - 0.5 * Math.max(-1, Math.min(1, w)));
      c.setXYZ(i, c.getX(i) * f, c.getY(i) * f, c.getZ(i) * f);
    }
    return t;
  };
  /** the inside of a shape: turned to face inward */
  const inner = (g) => { g = swap(g.index ? g.toNonIndexed() : g); const n = g.attributes.normal.array; for (let i = 0; i < n.length; i++) n[i] = -n[i]; return g; };
  /**
   * a limb: a round (or oval) body swept through points, swelling and thinning by `rad` (one radius, a list, or a list
   * of [across, deep] pairs), its ends rounded off. o.c0 / o.c1: how far each end's cap bulges (0 leaves it open).
   */
  const sweep = (pts, rad, seg = 8, o = {}) => {
    const m = pts.length, n = o.n ?? (m - 1) * (o.per ?? 3), P = pts.map((p) => V(p[0], p[1], p[2]));
    const cur = m > 2 ? new THREE.CatmullRomCurve3(P, false, 'catmullrom', 0.5) : null;
    const rr = (Array.isArray(rad) ? rad : pts.map(() => rad)).map((r) => (Array.isArray(r) ? r : [r, r]));
    const ref = o.ref ? V(o.ref[0], o.ref[1], o.ref[2]) : V(0, 0, 1), rings = [];
    let side = null;
    for (let j = 0; j <= n; j++) {
      const t = j / n, c = V(), tn = V();
      if (cur) { cur.getPoint(t, c); cur.getTangent(t, tn); } else { c.lerpVectors(P[0], P[1], t); tn.subVectors(P[1], P[0]).normalize(); }
      if (!side) { side = V().crossVectors(ref, tn); if (side.lengthSq() < 1e-4) side.crossVectors(V(1, 0, 0), tn); side.normalize(); } else side = side.clone().addScaledVector(tn, -side.dot(tn)).normalize();
      const f = t * (m - 1), i = Math.min(m - 2, Math.floor(f)), u = f - i, s = u * u * (3 - 2 * u);
      rings.push({ c, tn, side, up: V().crossVectors(tn, side), a: rr[i][0] + (rr[i + 1][0] - rr[i][0]) * s, b: rr[i][1] + (rr[i + 1][1] - rr[i][1]) * s });
    }
    const cap = (r, dir, sc) => [30, 62].map((d) => { const ph = d * Math.PI / 180, rc = Math.min(r.a, r.b) * sc; return { ...r, c: r.c.clone().addScaledVector(r.tn, dir * rc * Math.sin(ph)), a: r.a * Math.cos(ph), b: r.b * Math.cos(ph) }; });
    const c0 = o.c0 ?? 1, c1 = o.c1 ?? 1, all = [...(c0 ? cap(rings[0], -1, c0).reverse() : []), ...rings, ...(c1 ? cap(rings[n], 1, c1) : [])];
    const pos = [], idx = [];
    for (const r of all) for (let q = 0; q < seg; q++) { const a = (q / seg) * Math.PI * 2, ca = Math.cos(a) * r.a, sa = Math.sin(a) * r.b; pos.push(r.c.x + r.side.x * ca + r.up.x * sa, r.c.y + r.side.y * ca + r.up.y * sa, r.c.z + r.side.z * ca + r.up.z * sa); }
    for (let r = 0; r + 1 < all.length; r++) for (let q = 0; q < seg; q++) { const A = r * seg + q, B = r * seg + (q + 1) % seg, Cc = (r + 1) * seg + (q + 1) % seg, D = (r + 1) * seg + q; idx.push(A, B, Cc, A, Cc, D); }
    const pole = (r, dir, sc, ring) => { const rc = Math.min(r.a, r.b) * sc, i = pos.length / 3; pos.push(r.c.x + r.tn.x * dir * rc, r.c.y + r.tn.y * dir * rc, r.c.z + r.tn.z * dir * rc); for (let q = 0; q < seg; q++) { const A = ring * seg + q, B = ring * seg + (q + 1) % seg; if (dir < 0) idx.push(i, B, A); else idx.push(i, A, B); } };
    if (c0) pole(rings[0], -1, c0, 0);
    if (c1) pole(rings[n], 1, c1, all.length - 1);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    return zuv(g);
  };
  /** a sheet: fn(u, v) -> [x, y, z] over a grid; `two` gives it a back */
  const grid = (nu, nv, fn, two = true, flip = false) => {
    const pos = [], idx = [], w = nv + 1;
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const p = fn(i / nu, j / nv); pos.push(p[0], p[1], p[2]); }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * w + j, b = a + w, c = b + 1, d = a + 1; if (flip) idx.push(a, d, c, a, c, b); else idx.push(a, b, c, a, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); zuv(g);
    if (!two) return g;
    const h = g.clone(), ix = h.index.array, nn = h.attributes.normal.array;
    for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; }
    for (let i = 0; i < nn.length; i++) nn[i] = -nn[i];
    return mergeGeometries([g.toNonIndexed(), h.toNonIndexed()], false);
  };
  const L3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const swap = (g) => { for (const a of Object.values(g.attributes)) { const n = a.itemSize, arr = a.array; for (let i = 0; i < a.count; i += 3) for (let j = 0; j < n; j++) { const p = (i + 1) * n + j, q = (i + 2) * n + j, v = arr[p]; arr[p] = arr[q]; arr[q] = v; } } return g; };
  // a soft noise over space, for weathering
  const h3 = (x, y, z) => hash(x * 157 + z * 311, y * 113 + z * 7);
  const n3 = (x, y, z) => {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), s = (t) => t * t * (3 - 2 * t), fx = s(x - xi), fy = s(y - yi), fz = s(z - zi);
    const l = (a, b, t) => a + (b - a) * t;
    return l(l(l(h3(xi, yi, zi), h3(xi + 1, yi, zi), fx), l(h3(xi, yi + 1, zi), h3(xi + 1, yi + 1, zi), fx), fy), l(l(h3(xi, yi, zi + 1), h3(xi + 1, yi, zi + 1), fx), l(h3(xi, yi + 1, zi + 1), h3(xi + 1, yi + 1, zi + 1), fx), fy), fz);
  };
  const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  /**
   * weather finished parts where they stand: blotches of `alt` (verdigris, lichen, tarnish) over `amt` of the surface,
   * `up` gathering on what faces the sky, and the undersides darkened so the modelling reads
   */
  const finish = (parts, o) => {
    const A = o.alt != null ? new THREE.Color(o.alt) : null, U = o.up != null ? new THREE.Color(o.up) : null, sc = o.sc ?? 3, amt = o.amt ?? 0.4, ao = o.ao ?? 0.35, sd = o.seed ?? 0, mx = o.max ?? 0.8, ua = o.upAmt ?? 0.5, hi = o.hi ?? 0;
    for (const g of parts) {
      const p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ny = n.getY(i);
        let r = c.getX(i), gg = c.getY(i), b = c.getZ(i);
        if (A) { const m = sstep(0.95 - amt, 1.2 - amt, n3(x * sc + sd, y * sc, z * sc) * 0.65 + n3(x * sc * 2.7, y * sc * 2.7 + sd, z * sc * 2.7) * 0.35) * mx; r += (A.r - r) * m; gg += (A.g - gg) * m; b += (A.b - b) * m; }
        if (U) { const m = Math.pow(Math.max(0, ny), 1.5) * ua * (0.35 + 0.65 * n3(x * 5 + 9 + sd, y * 5, z * 5)); r += (U.r - r) * m; gg += (U.g - gg) * m; b += (U.b - b) * m; }
        const sh = 1 - ao * (0.5 - 0.5 * ny) + hi * Math.max(0, ny);
        c.setXYZ(i, r * sh, gg * sh, b * sh);
      }
    }
  };
  /** build parts in their own frame, then lean, turn, scale (or mirror) and place them all; o.fin weathers them after */
  const sub = (k, o, fn) => {
    const t = new k.constructor(); fn(t);
    const s = o.s ?? 1, sc = V((o.sx ?? 1) * s, (o.sy ?? 1) * s, (o.sz ?? 1) * s);
    const m = new THREE.Matrix4().compose(V(o.x || 0, o.y || 0, o.z || 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')), sc);
    const mirror = sc.x * sc.y * sc.z < 0;
    for (const p of t.parts) { p.applyMatrix4(m); if (mirror) swap(p); }
    if (o.fin) finish(t.parts, o.fin);
    for (const p of t.parts) k.parts.push(p);
    t.parts = []; return k;
  };
  /** a cone from a to b, pointed at b: claws, fangs, spines */
  const spike = (a, b, r, seg = 6) => {
    const d = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length() || 0.001, g = new THREE.ConeGeometry(r, L, seg, 1, true); g.translate(0, L / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())); return at(g, a[0], a[1], a[2]);
  };
  /** a square block that tapers: w0 at the foot, w1 at the head */
  const frus = (w0, w1, h, x, y, z) => { const g = new THREE.CylinderGeometry(w1 * 0.7071, w0 * 0.7071, h, 4); g.rotateY(Math.PI / 4); return flat(at(g, x, y + h / 2, z)); };
  const SS = 'sandstone', HN = 'honey';
  /** a row of dentils round a square of half-width hw */
  /** a box without some of its faces (0 +x, 1 -x, 2 +y, 3 -y, 4 +z, 5 -z): the ones that are never seen */
  const obox = (w, h, d, x, y, z, drop) => { const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(), o = new THREE.BufferGeometry(); for (const nm of ['position', 'normal', 'uv']) { const a = g.attributes[nm], n = a.itemSize, arr = []; for (let f = 0; f < 6; f++) if (!drop.includes(f)) for (let i = f * 6 * n; i < (f + 1) * 6 * n; i++) arr.push(a.array[i]); o.setAttribute(nm, new THREE.Float32BufferAttribute(arr, n)); } return at(o, x, y + h / 2, z); };
  const dentils = (k, hw, y, n, sz = 0.1, kk = 0.96) => { for (let f = 0; f < 4; f++) for (let i = 0; i < n; i++) { const u = -hw + sz / 2 + (i * (2 * hw - sz)) / (n - 1), g = obox(sz, sz, sz, u, y, hw, [2, 5]); g.rotateY(f * Math.PI / 2); k.add(g, HONEY, kk + (i % 2) * 0.05); } };
  /** a cornice round a square block of width w, its foot at y: bed mould, dentils, corona, fillet. returns the top */
  const cornice = (k, tk, w, y, n = 12, p = 1) => {
    tk.box(HN, w + 0.12 * p, 0.08, w + 0.12 * p, 0, y, 0, 1.4); tk.box(HN, w + 0.1 * p, 0.11, w + 0.1 * p, 0, y + 0.08, 0, 1.4);
    dentils(k, w / 2 + 0.05 * p + 0.05, y + 0.085, n);
    tk.box(HN, w + 0.44 * p, 0.12, w + 0.44 * p, 0, y + 0.19, 0, 1.4); tk.box(HN, w + 0.54 * p, 0.05, w + 0.54 * p, 0, y + 0.31, 0, 1.4);
    return y + 0.36;
  };
  /** a pinnacle: a moulded die, an obelisk, a ball */
  const pinn = (k, x, y, z, hh = 0.6, r = 0.1, hex = HONEY) => {
    k.add(obox(r * 2.6, r * 1.4, r * 2.6, x, y, z, [3]), hex, 0.92).add(obox(r * 3.0, r * 0.4, r * 3.0, x, y + r * 1.4, z, []), hex, 1.06);
    k.add(frus(r * 2, r * 0.5, hh, x, y + r * 1.8, z), hex, 1.02).add(orb(r * 0.62, x, y + r * 1.8 + hh + r * 0.4, z, 1, 1, 1, 6, 4), hex, 1.1);
  };
  /** a baluster, turned */
  const baluster = (k, x, y, z, h, r, hex = HONEY, kk = 0.98, put = null) => {
    const g = lathe([[r * 0.7, 0], [r, h * 0.3], [r * 0.42, h * 0.74], [r * 0.7, h]], 4); at(g, x, y, z); k.add(put ? put(g) : g, hex, kk);
  };

  const out = {};

  // ---------- the bronze beasts ----------
  const BRZ = 0x504a36, BRZ_D = 0x3c3e30, VERD = 0x4f9478, BRZ_HI = 0x9a8650;
  const patina = (seed = 0) => ({ alt: VERD, amt: 0.4, sc: 2.4, up: 0x68a88c, upAmt: 0.45, ao: 0.5, seed, max: 0.8 });
  /** a membrane stretched from a point between two bones, its free edge scalloped */
  const web = (A, B, Cc, n, sc = 0.22, bil = 0.06, nu = 5, nv = 6) => grid(nu, nv, (u, v) => {
    const e = L3(B, Cc, v), f = u * (1 - sc * Math.sin(Math.PI * v) * u), b = bil * Math.sin(Math.PI * v) * Math.sin(Math.PI * Math.min(1, u * 1.1) * 0.75);
    return [A[0] + (e[0] - A[0]) * f + n[0] * b, A[1] + (e[1] - A[1]) * f + n[1] * b, A[2] + (e[2] - A[2]) * f + n[2] * b];
  });
  /** a bat's ear: a tall cupped leaf, ribbed, on its base at the origin, opening to +z */
  const ear = (hh, w) => grid(6, 4, (v, u) => {
    const s = u * 2 - 1, ww = w * Math.pow(Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.1)), 0.7) * (1 - 0.25 * v);
    return [s * ww, v * hh, -0.55 * w * (1 - s * s) * Math.sin(Math.PI * Math.min(1, v + 0.15)) + 0.07 * w * Math.cos(s * 9) + v * v * hh * 0.12];
  });
  /** the great beast of the gate: crouched on the cap with its claws over the edge, the wings half spread. Its feet stand at y = 0, the edge at z = edge */
  const beast = (k, kg) => sub(k, { fin: patina(3) }, (t) => {
    const B = (g, kk = 1, hex = BRZ) => t.add(g, hex, kk);
    // haunches, the hunched back, the chest
    B(orb(0.5, 0, 0.55, -0.25, 1.12, 0.92, 1.05, 12, 8));
    B(sweep([[0, 0.5, -0.3], [0, 0.95, -0.02], [0, 1.3, 0.26], [0, 1.52, 0.42]], [[0.5, 0.44], [0.5, 0.43], [0.42, 0.35], [0.25, 0.23]], 10, { c0: 0, c1: 0, per: 2 }));
    for (const sx of [-1, 1]) B(orb(0.25, sx * 0.19, 1.2, 0.47, 1, 0.9, 0.72, 8, 6), 1.06);
    B(orb(0.3, 0, 0.72, 0.2, 1.1, 1.0, 0.8, 10, 6), 0.94); // the belly
    for (let i = 0; i < 4; i++) B(orb(0.08, 0, 0.78 + i * 0.24, -0.66 + i * 0.19 + (i > 1 ? (i - 1) * 0.08 : 0), 0.8, 1, 1, 6, 4), 1.1); // the spine
    // the neck and its ruff
    B(sweep([[0, 1.42, 0.34], [0, 1.6, 0.52]], [0.25, 0.21], 8, { c0: 0, c1: 0, n: 2 }));
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); B(spike([c * 0.19, 1.5 + s * 0.14, 0.44 - s * 0.14], [c * 0.4, 1.36 + s * 0.3 - 0.06, 0.4 - s * 0.26], 0.08, 4), 0.92 + (i % 2) * 0.16); }
    // the head: skull, a scowling brow, cheeks, the snout wrinkled back from open jaws
    B(orb(0.3, 0, 1.72, 0.66, 1, 0.92, 1.05, 12, 8));
    B(sweep([[-0.28, 1.94, 0.74], [-0.15, 1.9, 0.87], [0, 1.84, 0.93], [0.15, 1.9, 0.87], [0.28, 1.94, 0.74]], [0.04, 0.05, 0.042, 0.05, 0.04], 5, { per: 2, c0: 0.6, c1: 0.6 }), 1.12);
    for (const sx of [-1, 1]) { B(orb(0.13, sx * 0.18, 1.64, 0.84, 1, 0.9, 1, 8, 5), 1.04); t.add(orb(0.09, sx * 0.145, 1.775, 0.9, 1, 0.85, 0.6, 6, 4), BRZ_D, 0.45); }
    B(sweep([[0, 1.7, 0.86], [0, 1.67, 1.08], [0, 1.66, 1.24]], [[0.2, 0.15], [0.16, 0.115], [0.115, 0.085]], 8, { c0: 0, per: 2 }));
    for (let i = 0; i < 2; i++) B(sweep([[-0.15 + i * 0.02, 1.7, 1.0 + i * 0.09], [0, 1.795 - i * 0.015, 1.02 + i * 0.09], [0.15 - i * 0.02, 1.7, 1.0 + i * 0.09]], 0.022, 4, { per: 2, c0: 0, c1: 0 }), 1.15); // wrinkles
    B(grid(3, 4, (u, v) => { const s = v * 2 - 1, w = 0.08 * Math.sin(Math.PI * (u * 0.8 + 0.2)); return [s * w, 1.7 + u * 0.2, 1.3 + u * 0.03 - (1 - s * s) * 0.03]; }), 1.1); // the nose leaf
    B(sweep([[0, 1.53, 0.76], [0, 1.4, 0.98], [0, 1.33, 1.17]], [[0.18, 0.09], [0.135, 0.07], [0.085, 0.05]], 7, { c0: 0, per: 2 }));
    t.add(orb(0.12, 0, 1.53, 0.95, 1, 0.75, 1.5, 6, 4), 0x2a0c0a, 0.8);
    t.add(sweep([[0, 1.46, 0.9], [0, 1.44, 1.06], [0, 1.47, 1.15]], [[0.06, 0.03], [0.055, 0.028], [0.035, 0.02]], 5, { per: 2, c0: 0, c1: 0.6 }), 0x5a2018, 1);
    for (const sx of [-1, 1]) {
      t.add(spike([sx * 0.078, 1.6, 1.2], [sx * 0.07, 1.42, 1.22], 0.032, 5), BRZ_HI, 1.15).add(spike([sx * 0.058, 1.37, 1.12], [sx * 0.06, 1.5, 1.14], 0.026, 5), BRZ_HI, 1.15);
      for (let i = 0; i < 2; i++) t.add(spike([sx * (0.125 + i * 0.015), 1.59, 1.08 - i * 0.09], [sx * (0.125 + i * 0.015), 1.52, 1.08 - i * 0.09], 0.02, 4), BRZ_HI, 1).add(spike([sx * (0.1 + i * 0.016), 1.41 + i * 0.035, 1.02 - i * 0.09], [sx * (0.1 + i * 0.016), 1.47 + i * 0.035, 1.02 - i * 0.09], 0.018, 4), BRZ_HI, 1);
      kg.add(orb(0.05, sx * 0.145, 1.775, 0.94, 1, 1, 1, 8, 5), 0xe01808, 1).add(orb(0.024, sx * 0.14, 1.78, 0.975, 1, 1, 1, 6, 4), 0xff8a50, 1);
      // the ears: tall, ribbed, turned a little out
      sub(t, { x: sx * 0.2, y: 1.9, z: 0.62, rz: -sx * 0.32, rx: -0.12, ry: sx * 0.35 }, (e) => { e.add(ear(0.62, 0.17), BRZ, 1.05); });
      // the hind legs, folded: thigh, knee, shank, and a foot of three clawed toes hooked over the edge of the cap
      B(sweep([[sx * 0.4, 0.6, -0.2], [sx * 0.62, 0.74, 0.3], [sx * 0.66, 0.64, 0.6]], [0.31, 0.25, 0.17], 8, { c0: 0, per: 3 }));
      B(sweep([[sx * 0.66, 0.64, 0.6], [sx * 0.63, 0.32, 0.68], [sx * 0.6, 0.1, 0.76]], [0.16, 0.115, 0.09], 7, { c1: 0, per: 2 }));
      B(orb(0.13, sx * 0.6, 0.09, 0.84, 1.15, 0.7, 1.4, 8, 5)); B(orb(0.19, sx * 0.66, 0.66, 0.58, 1, 1, 1, 8, 5), 1.05);
      for (let i = -1; i <= 1; i++) {
        const x = sx * 0.6 + i * 0.11;
        B(sweep([[x, 0.09, 0.9], [x + i * 0.03, 0.115, 1.06], [x + i * 0.04, 0.03, 1.19], [x + i * 0.04, -0.07, 1.2]], [0.055, 0.05, 0.045, 0.036], 5, { n: 4, c0: 0 }));
        t.add(sweep([[x + i * 0.04, -0.06, 1.2], [x + i * 0.04, -0.17, 1.2], [x + i * 0.04, -0.26, 1.16]], [0.034, 0.024, 0.004], 4, { n: 3, c0: 0, c1: 0 }), BRZ_HI, 1.1);
      }
    }
    // the tail, laid round the cap
    B(sweep([[0, 0.42, -0.62], [0.3, 0.16, -0.9], [0.72, 0.08, -0.82], [0.95, 0.09, -0.45], [0.9, 0.12, -0.2]], [0.15, 0.1, 0.07, 0.04, 0.012], 6, { c0: 0, c1: 0, per: 2 }));
    // the wings: arm, forearm, a hooked thumb, four long fingers and the membrane between them and down to the flank
    for (const sx of [-1, 1]) sub(t, { sx }, (m) => {
      const ph = 0.42, ps = 0.1, S = [0.4, 1.32, 0.02], pa = [Math.cos(ph), 0, -Math.sin(ph)], qa = [0, Math.cos(ps), -Math.sin(ps)], nr = [Math.sin(ph), 0, Math.cos(ph)];
      const W3 = (p, q, d = 0) => [S[0] + pa[0] * p + qa[0] * q + nr[0] * d, S[1] + pa[1] * p + qa[1] * q + nr[1] * d, S[2] + pa[2] * p + qa[2] * q + nr[2] * d];
      const E = W3(0.52, 0.4, -0.06), Wr = W3(0.9, 1.02, 0.05), T = [W3(1.55, 1.3, 0.1), W3(1.85, 0.66, 0.02), W3(1.7, 0.0, -0.02), W3(1.24, -0.46, 0)], Hp = [0.5, 0.62, -0.22], back = [-nr[0], 0, -nr[2]];
      m.add(orb(0.17, S[0] - 0.04, S[1], S[2], 1, 1, 1, 8, 5), BRZ, 1.05);
      m.add(sweep([S, E], [0.14, 0.09], 7, { c0: 0, c1: 0, n: 3 }), BRZ, 1.03).add(sweep([E, Wr], [0.085, 0.055], 6, { c0: 0, c1: 0, n: 3 }), BRZ, 1.03).add(orb(0.1, E[0], E[1], E[2], 1, 1, 1, 6, 4), BRZ, 1.08).add(orb(0.075, Wr[0], Wr[1], Wr[2], 1, 1, 1, 6, 4), BRZ, 1.08);
      m.add(sweep([Wr, W3(0.96, 1.2, 0.12), W3(0.9, 1.33, 0.2)], [0.04, 0.032, 0.006], 4, { per: 2, c0: 0, c1: 0 }), BRZ_HI, 1);
      T.forEach((tp, i) => { const mid = L3(Wr, tp, 0.5); mid[1] += i < 2 ? 0.05 : -0.02; m.add(sweep([Wr, mid, tp], [0.045, 0.032, 0.008], 4, { per: 2, c0: 0, c1: 0 }), BRZ, 1.1).add(orb(0.042, mid[0], mid[1], mid[2], 1, 1, 1, 5, 3), BRZ, 1.14); });
      const MB = (g) => m.add(g, BRZ_D, 1.25);
      for (let i = 0; i < 3; i++) MB(web(Wr, T[i], T[i + 1], back, 0.24, 0.1, 4, 4));
      MB(web(E, S, Wr, back, 0.3, 0.03, 3, 3));
      // from the last finger down to the flank
      MB(grid(4, 5, (u, v) => {
        const top = v < 0.5 ? L3(Wr, E, v * 2) : L3(E, S, v * 2 - 1), bot = L3(T[3], Hp, v), sc2 = 0.3 * Math.sin(Math.PI * v), p = L3(top, L3(bot, top, sc2), u), b = 0.08 * Math.sin(Math.PI * v) * Math.sin(Math.PI * u * 0.8);
        return [p[0] + back[0] * b, p[1], p[2] + back[2] * b];
      }));
    });
  });

  // the gate tower: a plinth, a buttressed stage with arrow slits and a mullioned window, a strap frieze and a dentil
  // cornice, an upper stage with an oculus in each face, a pierced parapet with pinnacles, and on its cap the beast
  out.drGateTower = () => piece('f4:gatetower', (k, kg, tk) => {
    tk.box(SS, 4.4, 0.62, 4.4, 0, 0, 0, 2.2); tk.box(HN, 4.32, 0.1, 4.32, 0, 0.62, 0, 1.4); tk.box(HN, 4.16, 0.1, 4.16, 0, 0.72, 0, 1.4); tk.box(SS, 4.0, 0.18, 4.0, 0, 0.82, 0, 2.2);
    tk.box(SS, 3.8, 3.2, 3.8, 0, 1.0, 0, 2.2);
    tk.box(HN, 3.9, 0.1, 3.9, 0, 2.08, 0, 1.4);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const x = sx * 1.9, z = sz * 1.9;
      tk.box(HN, 0.66, 0.9, 0.66, x, 0, z, 1.4); k.add(frus(0.66, 0.58, 0.1, x, 0.9, z), HONEY, 1.05); tk.box(HN, 0.58, 1.4, 0.58, x, 1.0, z, 1.4); k.add(frus(0.58, 0.48, 0.14, x, 2.4, z), HONEY, 1.05); tk.box(HN, 0.48, 1.66, 0.48, x, 2.54, z, 1.4);
      pinn(k, sx * 1.86, 4.56, sz * 1.86, 0.62, 0.11);
    }
    for (let f = 0; f < 4; f++) {
      const a = f * Math.PI / 2, put = (g) => g.rotateY(a), S = (g, kk = 1, hex = HONEY) => k.add(put(g), hex, kk);
      // an arrow slit in the lower stage
      S(obox(0.09, 0.72, 0.03, 0, 1.2, 1.9, [5]), 1, 0x08090c); S(obox(0.3, 0.08, 0.03, 0, 1.6, 1.9, [5]), 1, 0x08090c);
      for (const sx of [-1, 1]) S(obox(0.07, 0.86, 0.06, sx * 0.11, 1.13, 1.9, [5]), 1.05);
      S(obox(0.36, 0.07, 0.07, 0, 1.94, 1.9, [5]), 1.1); S(obox(0.4, 0.07, 0.08, 0, 1.08, 1.9, [5]), 1.1);
      // the window of the middle stage
      mullion(k, tk, 0, 2.5, 1.1, 1.12, 1.9, 2, 2, f === 0 ? 1 : 0, put, true);
      // the strap frieze under the cornice
      tk.geo(planarUV(obox(3.3, 0.3, 0.05, 0, 3.86, 1.89, [0, 1, 2, 5]), 0.3).rotateY(a), 'strap');
      // the upper stage: a strip at each corner, an oculus with a cross of tracery, a frieze
      for (const sx of [-1, 1]) S(obox(0.3, 1.56, 0.06, sx * 1.47, 4.54, 1.6, [2, 3, 5]), 1.04);
      { const d = new THREE.CircleGeometry(0.4, 14); d.translate(0, 5.22, 1.612); S(d, 1, 0x08090c); const r = new THREE.TorusGeometry(0.43, 0.075, 4, 14); r.rotateZ(Math.PI / 14); r.translate(0, 5.22, 1.6); S(flat(r), 1.06); }
      for (let i = 0; i < 2; i++) { const b = obox(0.045, 0.8, 0.04, 0, -0.4, 0, [2, 3, 5]); b.rotateZ(i * Math.PI / 2); S(at(b, 0, 5.22, 1.63), 0.95); }
      for (let i = 0; i < 4; i++) { const ks = obox(0.14, 0.17, 0.12, 0, 0.385, 0, [5]); ks.rotateZ(i * Math.PI / 2); S(at(ks, 0, 5.22, 1.62), 1.12); }
      tk.geo(planarUV(obox(2.64, 0.26, 0.05, 0, 5.8, 1.59, [0, 1, 2, 5]), 0.26).rotateY(a), 'strap');
      // the parapet: rails, turned balusters
      S(obox(3.2, 0.08, 0.2, 0, 6.46, 1.7, [0, 1, 3]), 1.05); S(obox(3.2, 0.09, 0.22, 0, 6.92, 1.7, [0, 1]), 1.08);
      for (let i = 0; i < 6; i++) baluster(k, -1.15 + i * 0.46, 6.54, 1.7, 0.38, 0.08, HONEY, 0.94 + (i % 2) * 0.07, put);
    }
    tk.box(HN, 3.86, 0.08, 3.86, 0, 4.12, 0, 1.4);
    cornice(k, tk, 3.8, 4.2, 10);
    tk.box(SS, 3.2, 1.56, 3.2, 0, 4.54, 0, 2.2);
    const top = cornice(k, tk, 3.2, 6.1, 8); // 6.46
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { tk.box(HN, 0.34, 0.58, 0.34, sx * 1.7, top, sz * 1.7, 1.4); pinn(k, sx * 1.7, top + 0.58, sz * 1.7, 0.5, 0.1); }
    // the cap the beast sits on
    tk.box(SS, 2.2, 0.58, 2.2, 0, top, 0, 2.2); tk.box(HN, 2.36, 0.1, 2.36, 0, top + 0.58, 0, 1.4); tk.box(HN, 2.5, 0.09, 2.5, 0, top + 0.68, 0, 1.4); tk.box(HN, 2.36, 0.07, 2.36, 0, top + 0.77, 0, 1.4);
    sub(k, { y: top + 0.84, z: -0.02 }, (t) => beast(t, kg));
  });

  /** a little bat at roost: hunched, the wings folded round it like a cloak, the ears up. It stands on y = 0 and looks to +z */
  const batlet = (k, kg, o) => sub(k, { ...o, fin: patina(7) }, (t) => {
    const B = (g, kk = 1, hex = BRZ) => t.add(g, hex, kk);
    B(sweep([[0, 0.12, -0.04], [0, 0.3, -0.02], [0, 0.46, 0.04]], [[0.15, 0.13], [0.17, 0.15], [0.1, 0.1]], 8, { per: 2 }));
    B(orb(0.12, 0, 0.56, 0.1, 1, 0.92, 1.05, 10, 7));
    B(sweep([[0, 0.54, 0.17], [0, 0.52, 0.27]], [[0.07, 0.055], [0.04, 0.035]], 6, { n: 2, c0: 0 }));
    t.add(orb(0.04, 0, 0.49, 0.2, 1, 0.5, 1.4, 6, 4), 0x2a0c0a, 1);
    for (const sx of [-1, 1]) {
      sub(t, { x: sx * 0.08, y: 0.63, z: 0.08, rz: -sx * 0.3, ry: sx * 0.3 }, (e) => e.add(ear(0.26, 0.075), BRZ, 1.08));
      kg.add(orb(0.02, sx * 0.055, 0.585, 0.2, 1, 1, 1, 6, 4), 0xe01808, 1);
      t.add(spike([sx * 0.025, 0.5, 0.26], [sx * 0.025, 0.45, 0.265], 0.01, 4), BRZ_HI, 1.1);
      for (let i = -1; i <= 1; i++) B(sweep([[sx * 0.08 + i * 0.035, 0.05, 0.06], [sx * 0.08 + i * 0.045, 0.03, 0.16], [sx * 0.08 + i * 0.045, -0.05, 0.19]], [0.022, 0.02, 0.006], 4, { n: 3, c0: 0, c1: 0 }), 1.1);
      // the folded wing: the arm up to the wrist at the shoulder, the fingers hanging, the membrane in folds between
      const Sh = [sx * 0.15, 0.44, 0.0], Wr = [sx * 0.2, 0.62, -0.06], T = [[sx * 0.1, 0.04, 0.14], [sx * 0.24, 0.02, 0.02], [sx * 0.2, 0.06, -0.14], [sx * 0.04, 0.1, -0.2]];
      B(sweep([Sh, [sx * 0.25, 0.4, -0.02], Wr], [0.04, 0.035, 0.025], 5, { per: 2 }), 1.05);
      B(spike(Wr, [sx * 0.17, 0.72, 0.0], 0.015, 4), 1.1, BRZ_HI);
      T.forEach((tp) => B(sweep([Wr, tp], [0.018, 0.006], 4, { n: 2, c0: 0, c1: 0 }), 1.12));
      for (let i = 0; i < 3; i++) t.add(web(Wr, T[i], T[i + 1], [sx * (i === 0 ? 0.6 : 0.9), 0, i === 0 ? 0.8 : -0.3], 0.12, -0.035, 3, 3), BRZ_D, 1.2);
    }
  });

  // the lesser pier beside the gate: banded ashlar, a blind arch in a moulded surround front and back, the arms on its
  // flanks, a dentil cornice and a stepped cap; on it a gadrooned urn where a bronze bat has come to roost
  out.drGatePier = () => piece('f4:gatepier', (k, kg, tk) => {
    tk.box(SS, 1.9, 0.38, 1.9, 0, 0, 0, 2.2); tk.box(HN, 1.84, 0.07, 1.84, 0, 0.38, 0, 1.4); k.add(frus(1.84, 1.72, 0.07, 0, 0.45, 0), HONEY, 1.05);
    tk.box(SS, 1.66, 2.48, 1.66, 0, 0.52, 0, 2.2);
    // the bands of rustication, broken by the arch on the two faces
    for (let i = 0; i < 6; i++) { const y = 0.55 + i * 0.41; for (const sx of [-1, 1]) { tk.geo(planarUV(obox(0.36, 0.35, 1.76, sx * 0.7, y, 0, []), 2.2), SS); } for (const sz of [-1, 1]) if (i > 4) tk.geo(planarUV(obox(1.04, 0.35, 0.05, 0, y, sz * 0.855, [5]), 2.2), SS); }
    for (const sz of [1, -1]) {
      const put = (g) => { if (sz < 0) g.rotateY(Math.PI); return g; };
      const a = archGeo(0.86, 2.0, 1.52, 0.04); a.translate(0, 0.52, 0.845); k.add(put(a), 0x2c2a26);
      const sh = K.archShape(1.04, 2.1, 1.56); sh.holes.push(K.archShape(0.86, 2.0, 1.52)); const fr = new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: false, curveSegments: 6 }); fr.translate(0, 0.52, 0.82); k.add(put(fr), HONEY, 1.05);
      k.add(put(obox(0.2, 0.26, 0.14, 0, 2.42, 0.86, [5])), HONEY, 1.15);
      for (const sx of [-1, 1]) k.add(put(obox(0.16, 0.08, 0.13, sx * 0.48, 2.02, 0.85, [5])), HONEY, 1.12).add(put(obox(0.14, 0.14, 0.12, sx * 0.47, 0.52, 0.85, [5])), HONEY, 1.0);
      // a little shield hung in the arch
      const cg = new THREE.PlaneGeometry(0.62, 0.62); cg.translate(0, 1.5, 0.87); tk.geo(put(cg), 'carve');
    }
    for (const sx of [-1, 1]) { const cg = new THREE.PlaneGeometry(0.7, 0.7); cg.translate(0, 2.3, 0.89); cg.rotateY(sx * Math.PI / 2); tk.geo(cg, 'carve'); }
    const top = cornice(k, tk, 1.66, 3.0, 6, 0.62); // 3.36
    tk.box(SS, 1.36, 0.26, 1.36, 0, top, 0, 2.2); tk.box(HN, 1.46, 0.06, 1.46, 0, top + 0.26, 0, 1.4);
    k.add(frus(1.4, 0.92, 0.26, 0, top + 0.32, 0), HONEY, 1.0); tk.box(HN, 0.92, 0.12, 0.92, 0, top + 0.58, 0, 1.4); tk.box(HN, 1.0, 0.05, 1.0, 0, top + 0.7, 0, 1.4);
        // the urn
    const y = top + 0.75, amt = (yy) => (yy > 0.12 && yy < 0.3 ? 0.08 : 0);
    k.add(ripple(lathe([[0.22, 0], [0.23, 0.035], [0.11, 0.07], [0.09, 0.12], [0.2, 0.16], [0.3, 0.26], [0.31, 0.32], [0.24, 0.37], [0.25, 0.4], [0.2, 0.42]], 12), 6, amt).translate(0, y, 0), HONEY, 1.06);
    k.cyl(0.2, 0.2, 0.02, 0, y + 0.41, 0, HONEY, 0.9, 12);
    batlet(k, kg, { y: y + 0.42, s: 1.15 });
  });

  // a lantern pier: a moulded base, a die with a sunk panel and a boss on each face, a cap, and a six-sided iron lantern, lit
  out.drLanternPier = () => piece('f4:lanternpier', (k, kg, tk) => {
    tk.box(HN, 0.72, 0.13, 0.72, 0, 0, 0, 1.4); k.add(frus(0.68, 0.56, 0.08, 0, 0.13, 0), HONEY, 1.05).add(obox(0.58, 0.04, 0.58, 0, 0.21, 0, [2, 3]), HONEY, 0.92);
    tk.box(SS, 0.5, 0.95, 0.5, 0, 0.25, 0, 2.6);
    for (let f = 0; f < 4; f++) {
      const put = (g) => g.rotateY(f * Math.PI / 2), S = (g, kk, hex = HONEY) => k.add(put(g), hex, kk);
      for (const sx of [-1, 1]) S(obox(0.05, 0.74, 0.02, sx * 0.165, 0.36, 0.255, [5]), 1.06);
      S(obox(0.28, 0.05, 0.02, 0, 0.36, 0.255, [0, 1, 5]), 1.06); S(obox(0.28, 0.05, 0.02, 0, 1.05, 0.255, [0, 1, 5]), 1.06);
      S(orb(0.07, 0, 0.73, 0.25, 1, 1, 0.45, 8, 5), 1.1); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; S(orb(0.04, Math.cos(a) * 0.075, 0.73 + Math.sin(a) * 0.075, 0.25, 1, 1, 0.4, 5, 3), 0.98); }
    }
    k.add(obox(0.56, 0.05, 0.56, 0, 1.2, 0, [2, 3]), HONEY, 0.95); k.add(frus(0.56, 0.68, 0.07, 0, 1.25, 0), HONEY, 1.08).add(obox(0.7, 0.05, 0.7, 0, 1.32, 0, [3]), HONEY, 1.1);
    k.add(frus(0.6, 0.3, 0.08, 0, 1.37, 0), HONEY, 1.0);
    // the lantern
    const hexa = (r0, r1, h, y) => flat(at(new THREE.CylinderGeometry(r1, r0, h, 6), 0, y + h / 2, 0));
    k.add(hexa(0.13, 0.17, 0.06, 1.45), IRON, 1.4).add(hexa(0.18, 0.18, 0.025, 1.51), IRON, 1.8);
    kg.add(hexa(0.135, 0.155, 0.46, 1.535), 0xffcf80, 0.95); kg.add(orb(0.05, 0, 1.7, 0, 1, 1.5, 1, 6, 4), 0xfff2c8, 1);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); k.add(sweep([[c * 0.15, 1.53, s * 0.15], [c * 0.172, 2.0, s * 0.172]], 0.012, 3, { n: 1, c0: 0, c1: 0 }), IRON, 1.8); k.add(orb(0.02, c * 0.185, 2.03, s * 0.185, 1, 1, 1, 4, 3), GILT, 0.9); }
    k.add(hexa(0.19, 0.19, 0.03, 1.99), IRON, 1.8).add(hexa(0.165, 0.165, 0.014, 1.75), IRON, 1.6);
    k.add(flat(lathe([[0.21, 2.02], [0.15, 2.08], [0.08, 2.2], [0.05, 2.3], [0.06, 2.33], [0.02, 2.36]], 6)), IRON, 1.6);
    k.add(orb(0.04, 0, 2.39, 0, 1, 1, 1, 8, 5), GILT, 1).add(spike([0, 2.42, 0], [0, 2.56, 0], 0.014, 5), GILT, 1.1);
  });

  // the tall obelisk: a stepped plinth, a panelled die with the arms, four balls carrying a banded needle, a gilt ball and spike
  out.drObeliskTall = () => piece('f4:obelisktall', (k, kg, tk) => {
    const s = 0x8e8a80, d = 0x7a766c;
    sub(k, { fin: { alt: 0xa8a47a, amt: 0.3, sc: 4, up: 0x4a5a3a, upAmt: 0.5, ao: 0.3, seed: 5 } }, (t) => {
      t.box(0.9, 0.14, 0.9, 0, 0, 0, d, 0.9).add(frus(0.86, 0.74, 0.08, 0, 0.14, 0), s, 1).box(0.7, 0.56, 0.7, 0, 0.22, 0, d, 1.02);
      for (let f = 0; f < 4; f++) { const put = (g) => g.rotateY(f * Math.PI / 2); for (const sx of [-1, 1]) t.add(put(obox(0.05, 0.44, 0.02, sx * 0.25, 0.28, 0.355, [5])), s, 1.08); for (const y of [0.28, 0.67]) t.add(put(obox(0.45, 0.05, 0.02, 0, y, 0.355, [0, 1, 5])), s, 1.08); }
      t.add(frus(0.7, 0.84, 0.07, 0, 0.78, 0), s, 1.08).box(0.88, 0.06, 0.88, 0, 0.85, 0, s, 1.1).add(frus(0.8, 0.6, 0.05, 0, 0.91, 0), d, 1);
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) t.add(orb(0.085, sx * 0.19, 1.03, sz * 0.19, 1, 1, 1, 8, 6), s, 1.1);
      // the needle, in three drums with bands between, and a pyramid point
      const W = (y) => 0.56 - ((y - 1.1) / 4.9) * 0.4;
      t.box(0.6, 0.05, 0.6, 0, 1.09, 0, s, 1.05);
      for (const [y0, y1] of [[1.14, 2.5], [2.6, 4.0], [4.1, 5.6]]) { t.add(frus(W(y0), W(y1), y1 - y0, 0, y0, 0), s, 1); if (y1 < 5) t.add(frus(W(y1) + 0.07, W(y1 + 0.1) + 0.07, 0.1, 0, y1, 0), d, 1.12); }
      for (let f = 0; f < 4; f++) { const g = orb(0.09, 0, 2.55, W(2.55) / 2 + 0.035, 1, 1, 0.4, 6, 4); t.add(g.rotateY(f * Math.PI / 2), s, 1.12); const g2 = orb(0.07, 0, 4.05, W(4.05) / 2 + 0.035, 1, 1, 0.4, 6, 4); t.add(g2.rotateY(f * Math.PI / 2), s, 1.12); }
      t.add(frus(W(5.6), 0.02, 0.5, 0, 5.6, 0), s, 1.05);
    });
    { const cg = new THREE.PlaneGeometry(0.4, 0.4); cg.translate(0, 0.5, 0.356); tk.geo(cg, 'carve'); }
    k.add(orb(0.085, 0, 6.14, 0, 1, 1, 1, 10, 7), GILT, 1).add(spike([0, 6.2, 0], [0, 6.5, 0], 0.025, 6), GILT, 1.1);
  });

  // the garden pavilion: a square of ashlar with pilasters at its corners, two tall mullioned windows to a face (one lit),
  // a strap frieze and dentil cornice, a balustraded parapet with pinnacles, a ribbed ogee dome of lead and a lit lantern
  out.drPavilion = () => piece('f4:pavilion', (k, kg, tk) => {
    tk.box(HN, 5.5, 0.35, 5.5, 0, 0, 0, 1.4); k.add(frus(5.44, 5.26, 0.1, 0, 0.35, 0), HONEY, 1.05);
    tk.box(SS, 5.2, 4.55, 5.2, 0, 0.45, 0, 2.2);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const x = sx * 2.6, z = sz * 2.6;
      tk.box(HN, 0.72, 0.5, 0.72, x, 0, z, 1.4); k.add(frus(0.72, 0.6, 0.1, x, 0.5, z), HONEY, 1.06); tk.box(HN, 0.58, 3.9, 0.58, x, 0.6, z, 1.4);
      k.add(frus(0.58, 0.7, 0.1, x, 4.5, z), HONEY, 1.08).add(obox(0.7, 0.4, 0.7, x, 4.6, z, [2, 3]), HONEY, 1.0);
    }
    for (let f = 0; f < 4; f++) {
      const a = f * Math.PI / 2, put = (g) => g.rotateY(a), S = (g, kk = 1, hex = HONEY) => k.add(put(g), hex, kk);
      for (const dx of [-1.1, 1.1]) {
        mullion(k, tk, dx, 1.35, 1.2, 2.5, 2.6, 2, 3, f === 0 && dx > 0 ? 1 : 0, put, true);
        S(obox(0.9, 0.5, 0.03, dx, 0.6, 2.6, [5]), 0.9); // an apron under the sill
      }
      S(obox(0.34, 3.4, 0.07, 0, 0.6, 2.6, [3, 5]), 1.02); S(obox(0.44, 0.1, 0.1, 0, 4.0, 2.6, [5]), 1.1); // a strip between the windows
      S(obox(4.62, 0.07, 0.08, 0, 4.42, 2.6, [0, 1, 5]), 1.08);
      tk.geo(planarUV(obox(4.62, 0.4, 0.05, 0, 4.56, 2.59, [0, 1, 2, 5]), 0.4).rotateY(a), 'strap');
      { const cg = new THREE.PlaneGeometry(0.5, 0.5); cg.translate(0, 4.26, 2.64); tk.geo(put(cg), 'carve'); }
      // the parapet
      S(obox(4.5, 0.08, 0.22, 0, 5.36, 2.62, [0, 1, 3]), 1.05); S(obox(4.5, 0.1, 0.26, 0, 5.82, 2.62, [0, 1]), 1.08);
      for (let i = 0; i < 10; i++) baluster(k, -2.07 + i * 0.46, 5.44, 2.62, 0.38, 0.085, HONEY, 0.94 + (i % 2) * 0.07, put);
      S(obox(0.24, 0.5, 0.24, 0, 5.4, 2.62, [3]), 1.0);
    }
    const top = cornice(k, tk, 5.2, 5.0, 16); // 5.36
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { tk.box(HN, 0.44, 0.62, 0.44, sx * 2.62, top, sz * 2.62, 1.4); pinn(k, sx * 2.62, top + 0.62, sz * 2.62, 0.75, 0.13); }
    // the leads behind the parapet, an eight-sided drum, the dome and its ribs
    tk.geo(planarUV(obox(5.1, 0.06, 5.1, 0, top, 0, [0, 1, 3, 4, 5]), 1.4), 'roof', { rough: 0.6 });
    { const dr = new THREE.CylinderGeometry(2.36, 2.42, 0.34, 8, 1, true); dr.rotateY(Math.PI / 8); dr.translate(0, top + 0.2, 0); tk.geo(planarUV(flat(dr), 1.4), HN); const r2 = new THREE.CylinderGeometry(2.46, 2.46, 0.08, 16, 1, false); r2.translate(0, top + 0.4, 0); k.add(r2, HONEY, 1.08); }
    const R = 2.34, Hh = 3.3, y0 = top + 0.44, prof = [[R, 0], [R * 1.05, Hh * 0.12], [R * 0.92, Hh * 0.36], [R * 0.5, Hh * 0.6], [R * 0.2, Hh * 0.8], [0.1, Hh]];
    { const cap = ogee(R, Hh, 16); cap.translate(0, y0, 0); tk.geo(planarUV(cap, 1.4), 'roof', { rough: 0.6 }); }
    for (let i = 0; i < 8; i++) { const an = (i / 8) * Math.PI * 2 + Math.PI / 8, c = Math.cos(an), s = Math.sin(an); k.add(sweep(prof.map(([r, y]) => [c * (r + 0.02), y0 + y, s * (r + 0.02)]), [0.07, 0.07, 0.065, 0.055, 0.045, 0.04], 4, { n: 10, c0: 0, c1: 0 }), 0x5a5e68, 1.05); }
    // the lantern on the crown
    const ly = y0 + Hh - 0.12;
    k.add(lathe([[0.3, 0], [0.32, 0.05], [0.22, 0.1], [0.24, 0.14]], 8).translate(0, ly, 0), 0x5a5e68, 1.1);
    kg.add(at(new THREE.CylinderGeometry(0.15, 0.15, 0.42, 6, 1, true), 0, ly + 0.35, 0), 0xffb860, 0.95);
    for (let i = 0; i < 6; i++) { const an = (i / 6) * Math.PI * 2; k.cyl(0.022, 0.026, 0.42, Math.cos(an) * 0.19, ly + 0.14, Math.sin(an) * 0.19, HONEY, 1.05, 4); }
    k.add(lathe([[0.27, 0], [0.28, 0.04], [0.22, 0.1], [0.11, 0.2], [0.05, 0.3], [0.03, 0.4]], 8).translate(0, ly + 0.56, 0), 0x5a5e68, 1.1);
    k.add(orb(0.07, 0, ly + 1.0, 0, 1, 1, 1, 8, 6), GILT, 1).add(spike([0, ly + 1.04, 0], [0, ly + 1.34, 0], 0.02, 5), GILT, 1.1);
  });

  // ---------- figures ----------
  /**
   * a head, about one unit in radius, looking to +z, its centre at the origin: skull, jaw and chin, brow, nose, shaded
   * eyes under lids, cheeks, lips, ears, the neck; hair 'bun', 'long', 'curls', 'laurel' or none. hi: finer, for a colossus
   */
  const head = (k, o, hex, hair = 'bun', hi = false) => sub(k, o, (t) => {
    const ws = hi ? 18 : 10, hs = hi ? 12 : 8, f = hi ? 1 : 0, B = (g, kk = 1) => t.add(g, hex, kk);
    B(orb(1, 0, 0.12, -0.08, 0.84, 0.98, 1.0, ws, hs));
    B(orb(0.78, 0, -0.32, 0.14, 0.86, 1.0, 0.92, ws, hs));
    B(orb(0.3, 0, -0.9, 0.5, 1.1, 0.8, 0.9, 6 + f * 4, 4 + f * 2), 1.02);
    B(sweep([[-0.6, 0.14, 0.6], [-0.3, 0.22, 0.83], [0, 0.18, 0.9], [0.3, 0.22, 0.83], [0.6, 0.14, 0.6]], 0.1, 5 + f, { per: 2, c0: 0.5, c1: 0.5 }), 1.04);
    B(sweep([[0, 0.2, 0.84], [0, -0.08, 0.98], [0, -0.3, 1.05]], [[0.09, 0.1], [0.1, 0.12], [0.15, 0.13]], 5 + f * 3, { per: 2, c0: 0 }), 1.05);
    for (const sx of [-1, 1]) {
      B(orb(0.085, sx * 0.13, -0.33, 0.98, 1, 0.8, 1, 5, 3), 1.0);
      t.add(orb(0.16, sx * 0.34, 0.0, 0.8, 1.15, 0.55, 0.5, 6 + f * 2, 4), hex, 0.66); B(orb(0.11, sx * 0.34, -0.01, 0.84, 1.2, 0.6, 0.6, 6 + f * 2, 4), 0.98);
      if (hi) B(orb(0.26, sx * 0.42, -0.3, 0.46, 1, 1.1, 0.9, 8, 5), 1.0);
      B(orb(0.22, sx * 0.82, -0.12, -0.02, 0.35, 1, 0.7, 6, 4), 0.96);
    }
    B(orb(0.2, 0, -0.55, 0.77, 1.25, 0.34, 0.6, 6 + f * 2, 4), 0.8); B(orb(0.18, 0, -0.67, 0.75, 1.1, 0.42, 0.6, 6 + f * 2, 4), 0.94);
    B(sweep([[0, -0.7, -0.12], [0, -1.75, -0.24]], [0.44, 0.52], 8 + f * 4, { n: 2, c0: 0, c1: 0 }));
    if (!hair) return;
    const H = (g, kk = 0.86) => t.add(g, hex, kk);
    H(orb(1.07, 0, 0.2, -0.27, 0.86, 0.96, 1.0, ws, hs));
    if (hair === 'bun') {
      H(orb(0.42, 0, 0.55, -1.12, 1, 1, 1, 8, 6), 0.92);
      for (const sx of [-1, 1]) H(sweep([[sx * 0.5, 0.75, 0.5], [sx * 0.86, 0.2, 0.25], [sx * 0.8, -0.35, -0.3], [sx * 0.3, 0.2, -1.1]], [0.16, 0.2, 0.2, 0.16], 5, { per: 2 }), 0.92);
    } else if (hair === 'long') {
      H(sweep([[0, 0.3, -0.95], [0, -1.0, -1.05], [0, -2.5, -0.9]], [[0.72, 0.4], [0.78, 0.36], [0.5, 0.18]], 8, { per: 3 }), 0.9);
      for (const sx of [-1, 1]) H(sweep([[sx * 0.55, 0.7, 0.45], [sx * 0.9, 0.0, 0.2], [sx * 0.9, -1.0, 0.1], [sx * 0.75, -2.1, 0.4]], [0.2, 0.26, 0.26, 0.1], 6, { per: 2 }), 0.94);
    } else {
      // curls: knobs over the skull, clear of the face
      const n = hi ? 46 : 26;
      for (let i = 0; i < n; i++) { const y = 1 - (i + 0.5) / n * 1.55, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996, x = Math.cos(a) * r, z = Math.sin(a) * r; if (z > 0.35 && y < 0.62) continue; H(orb(hi ? 0.24 : 0.28, x * 0.9, 0.2 + y * 1.0, -0.27 + z * 1.04, 1, 1, 1, hi ? 6 : 5, hi ? 4 : 3), 0.84 + hash(i, 3) * 0.2); }
      if (hair === 'laurel') for (let r = 0; r < 2; r++) for (let i = 0; i < 16; i++) {
        const a = ((i + r * 0.5) / 16) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); if (s > 0.93) continue;
        const lf = orb(0.3, 0, 0, 0, 0.36, 0.2, 1, 5, 3); lf.rotateX(r ? 0.5 : -0.5); lf.rotateY(-a + (c > 0 ? -1.2 : 1.2) + Math.PI / 2); lf.rotateX(-0.35); t.add(at(lf, c * 0.98, 0.52 + s * 0.38 + (r ? 0.12 : 0), -0.2 + s * 1.12), hex, 1.12);
      }
    }
  });
  /** an arm: shoulder, elbow, wrist and a hand; r its thickness */
  const arm = (t, hex, sh, el, wr, r = 0.05, kk = 1) => {
    t.add(sweep([sh, el, wr], [r * 1.2, r, r * 0.72], 7, { per: 3 }), hex, kk).add(orb(r * 1.3, sh[0], sh[1], sh[2], 1, 1, 1, 6, 4), hex, kk);
    const d = V(wr[0] - el[0], wr[1] - el[1], wr[2] - el[2]).normalize(); t.add(orb(r * 1.0, wr[0] + d.x * r, wr[1] + d.y * r, wr[2] + d.z * r, 1, 1.25, 0.8, 6, 4), hex, kk * 1.04);
  };
  /** a full sleeve hanging open from the forearm */
  const sleeve = (t, hex, el, wr, r = 0.05, kk = 0.94) => t.add(sweep([el, L3(el, wr, 0.5), wr], [[r * 1.2, r * 1.2], [r * 1.4, r * 1.7], [r * 1.5, r * 2.3]], 7, { per: 2, c0: 0, c1: 0.2, ref: [1, 0, 0] }), hex, kk);
  /** a skirt to the ground in deep folds; its hem r0 wide, its waist at y1 */
  const skirt = (t, hex, r0 = 0.33, y1 = 1.0, folds = 7, ph = 0.6, kk = 1.02, seg = folds * 6) => drape(t, lathe([[r0, 0], [r0 * 0.97, 0.03], [r0 * 0.82, y1 * 0.3], [r0 * 0.65, y1 * 0.62], [r0 * 0.5, y1 * 0.9], [r0 * 0.46, y1]], seg), hex, kk, folds, (y) => 0.26 * Math.max(0.2, 1 - y / (y1 * 1.1)) * Math.min(1, (y1 - y) / (y1 * 0.12)), ph, folds + 3, 0.25);
  /** the trunk above a skirt: waist, chest, shoulders, the root of the neck */
  const trunk = (t, hex, kk = 1.02) => t.add(sweep([[0, 0.9, 0], [0, 1.1, 0.01], [0, 1.26, 0], [0, 1.37, -0.01]], [[0.155, 0.12], [0.185, 0.135], [0.2, 0.115], [0.07, 0.065]], 10, { c0: 0, c1: 0 }), hex, kk);
  /** one feather: a flat tapering blade with a ridge down it, from a to b */
  const feather = (a, b, w, th = 0.012) => sweep([a, L3(a, b, 0.55), b], [[w * 0.7, th], [w, th], [w * 0.15, th * 0.4]], 4, { n: 2, c0: 0, c1: 0, ref: [0, 0, 1] });
  /**
   * a wing in the x-y plane, its root at the origin, arching up and out and its feathers hanging: a row of long
   * primaries and two rows of shorter coverts laid over them on both faces. open: 0 folded, 1 half spread
   */
  const fwing = (t, hex, open = 0) => {
    const arc = [[0, 0], [0.14, 0.3], [0.3, 0.4], [0.46, 0.3 + open * 0.14], [0.56 + open * 0.14, 0.08 + open * 0.3]];
    const P = (s) => { const f = s * (arc.length - 1), i = Math.min(arc.length - 2, Math.floor(f)), u = f - i; return [arc[i][0] + (arc[i + 1][0] - arc[i][0]) * u, arc[i][1] + (arc[i + 1][1] - arc[i][1]) * u]; };
    t.add(sweep(arc.map(([x, y]) => [x, y, 0]), [0.06, 0.055, 0.05, 0.04, 0.025], 6, { per: 2 }), hex, 1.08);
    for (let i = 0; i < 9; i++) { const s = 0.1 + i * 0.11, [x, y] = P(s), L = 0.62 + 0.5 * s + open * 0.2 * s, dx = 0.04 + (0.12 + open * 0.9) * s * s; t.add(feather([x, y - 0.02, 0], [x + dx * L, y - L, 0], 0.062), hex, i % 2 ? 0.86 : 0.96); }
    for (let i = 0; i < 8; i++) { const s = 0.08 + i * 0.12, [x, y] = P(s), L = 0.4 + 0.12 * s, dx = 0.04 + (0.1 + open * 0.6) * s * s; for (const z of [0.022, -0.022]) t.add(feather([x, y, z], [x + dx * L, y - L, z * 1.2], 0.055, 0.01), hex, 1.0 + (i % 2) * 0.08); }
    for (let i = 0; i < 6; i++) { const s = 0.06 + i * 0.16, [x, y] = P(s), L = 0.2 + 0.04 * s, dx = 0.03 + 0.12 * s; for (const z of [0.04, -0.04]) t.add(feather([x, y + 0.02, z], [x + dx * L, y - L, z], 0.05, 0.01), hex, 1.14); }
  };

  // ---------- the garden statues ----------
  const STONE_L = 0x9a968c, STONE_D = 0x7a766c;
  const lichen = (seed) => ({ alt: 0xa6a68a, amt: 0.3, sc: 4, up: 0x46543c, upAmt: 0.5, ao: 0.55, seed, max: 0.7 });
  /** a statue's plinth, 1.0 high: a stepped base, a die with a sunk panel on each face, a cornice, the upper block */
  const plinth = (k, tk, v) => {
    const s = STONE_L, d = STONE_D;
    sub(k, { fin: { ...lichen(v * 7 + 1), ao: 0.3 } }, (t) => {
      t.box(0.86, 0.13, 0.86, 0, 0, 0, d, 0.85).add(frus(0.82, 0.72, 0.06, 0, 0.13, 0), s, 0.95).box(0.7, 0.28, 0.7, 0, 0.19, 0, d, 1).add(frus(0.7, 0.86, 0.06, 0, 0.47, 0), d, 1.12).add(obox(0.9, 0.06, 0.9, 0, 0.53, 0, []), s, 1).add(frus(0.86, 0.66, 0.04, 0, 0.59, 0), s, 0.92);
      t.box(0.64, 0.3, 0.64, 0, 0.63, 0, d, 1.06).add(obox(0.72, 0.07, 0.72, 0, 0.93, 0, []), s, 0.98);
      for (let f = 0; f < 4; f++) { const put = (g) => g.rotateY(f * Math.PI / 2); for (const sx of [-1, 1]) t.add(put(obox(0.04, 0.2, 0.015, sx * 0.25, 0.23, 0.35, [5])), s, 1.05); for (const y of [0.23, 0.4]) t.add(put(obox(0.46, 0.035, 0.015, 0, y, 0.35, [0, 1, 5])), s, 1.05); }
      for (let i = 0; i < 3; i++) t.add(obox(0.34 - i * 0.07 - hash(v, i) * 0.05, 0.014, 0.008, 0, 0.375 - i * 0.045, 0.352, [5]), 0x2a2826, 1);
    });
    for (const [x, y, z, r] of [[0.24, 0.6, 0.33, 0.1], [-0.36, 0.14, 0.34, 0.09], [0.38, 0.03, -0.3, 0.08]]) k.add(orb(r, x, y, z, 1.2, 0.45, 1, 6, 4), 0x2a4a2a, 0.8);
    { const g = new THREE.PlaneGeometry(0.8, 1.0); g.rotateY(-Math.PI / 2); tk.geo(at(g, -0.447, 0.5, 0.05), 'ivy', { cut: true }); if (v % 2) { const g2 = new THREE.PlaneGeometry(0.7, 0.8); g2.rotateY(Math.PI); tk.geo(at(g2, 0.1, 0.4, -0.447), 'ivy', { cut: true }); } }
  };
  // garden statues: a weeping angel, a hooded mourner, a knight on his sword, a veiled urn, a lady with a lamp
  const statue = (v, f) => piece(`f4:dstatue:${v}`, (k, kg, tk) => {
    const s = STONE_L, d = STONE_D;
    plinth(k, tk, v);
    sub(k, { y: 1.0, fin: lichen(v * 5 + 2) }, (t) => {
      if (v === 0) { // the angel: head bowed into her hands, the wings folded behind her
        skirt(t, s, 0.33, 1.0, 7, 0.6);
        sub(t, { y: 0.9, rx: 0.2 }, (m) => sub(m, { y: -0.9 }, (u) => {
          trunk(u, s);
          for (const sx of [-1, 1]) arm(u, s, [sx * 0.17, 1.26, 0.0], [sx * 0.2, 1.02, 0.17], [sx * 0.07, 1.36, 0.2], 0.052);
          head(u, { y: 1.5, z: 0.05, s: 0.115, rx: 0.5 }, s, 'long');
          u.add(lathe([[0.17, 0.92], [0.185, 0.97], [0.165, 1.02]], 12), d, 1.1); // a girdle
        }));
        for (const sx of [-1, 1]) sub(t, { sx }, (m) => sub(m, { x: 0.05, y: 1.1, z: -0.12, ry: 0.8, rx: -0.08, s: 0.95 }, (wg) => fwing(wg, s, 0)));
      } else if (v === 1) { // the mourner: a cloak to the ground, the face lost in the hood, a wreath in the hands
        sub(t, { rx: 0.06 }, (m) => {
          drape(m, lathe([[0.37, 0], [0.36, 0.05], [0.31, 0.4], [0.26, 0.8], [0.235, 1.1], [0.22, 1.24], [0.14, 1.33]], 42), d, 1.05, 7, (y) => 0.24 * Math.max(0.2, 1 - y / 1.3) * Math.min(1, (1.33 - y) / 0.2), 0.4, 10, 0.25);
          sub(m, { y: 1.27, rx: 0.42 }, (hd) => {
            const hood = lathe([[0.17, -0.06], [0.205, 0.08], [0.2, 0.2], [0.15, 0.3], [0.07, 0.36], [0.0, 0.375]], 14); hood.scale(1, 1, 1.15); hd.add(hood, d, 1.12);
            hd.add(orb(0.14, 0, 0.12, 0.19, 0.8, 1.15, 0.42, 10, 6), 0x141210, 1);
            const rim = new THREE.TorusGeometry(0.125, 0.036, 6, 14); rim.scale(1, 1.3, 1.3); rim.rotateX(0.1); hd.add(at(rim, 0, 0.125, 0.2), d, 1.25);
            hd.add(sweep([[0, 0.3, -0.12], [0, 0.1, -0.24], [0, -0.14, -0.2]], [[0.12, 0.08], [0.15, 0.08], [0.2, 0.06]], 6, { per: 2 }), d, 0.95); // the point of the hood, fallen back
          });
          for (const sx of [-1, 1]) { m.add(orb(0.1, sx * 0.2, 1.17, 0.0, 1, 0.8, 1, 8, 5), d, 1.08); m.add(sweep([[sx * 0.21, 1.15, 0.03], [sx * 0.26, 0.93, 0.17], [sx * 0.09, 0.86, 0.33]], [0.075, 0.07, 0.06], 7, { per: 3 }), d, 1.1); sleeve(m, d, [sx * 0.24, 0.92, 0.2], [sx * 0.1, 0.8, 0.33], 0.05, 0.9); m.add(orb(0.045, sx * 0.07, 0.83, 0.37, 1, 1.2, 0.9, 6, 4), s, 1.1); }
          const wr = new THREE.TorusGeometry(0.13, 0.032, 6, 14); wr.rotateX(0.2); m.add(at(wr, 0, 0.72, 0.4), s, 0.85);
          for (let i = 0; i < 9; i++) { const a = i * 0.7; m.add(orb(0.04, Math.cos(a) * 0.13, 0.72 + Math.sin(a) * 0.13, 0.425 - Math.sin(a) * 0.026, 1, 1, 0.7, 5, 3), s, 1.0 + (i % 2) * 0.1); }
        });
      } else if (v === 2) { // the knight: helm, surcoat and cloak, both gauntlets on the pommel of a sword set point down
        for (const sx of [-1, 1]) {
          t.add(sweep([[sx * 0.1, 0.62, 0], [sx * 0.105, 0.36, 0.015], [sx * 0.1, 0.06, 0]], [0.085, 0.07, 0.055], 8, { per: 2, c0: 0 }), s, 0.92).add(orb(0.075, sx * 0.105, 0.4, 0.04, 1, 1.1, 1, 6, 4), s, 1.1);
          t.add(sweep([[sx * 0.1, 0.045, -0.04], [sx * 0.105, 0.045, 0.1], [sx * 0.11, 0.03, 0.2]], [[0.06, 0.05], [0.06, 0.045], [0.035, 0.025]], 6, { per: 2 }), s, 0.85);
        }
        drape(t, lathe([[0.25, 0.36], [0.22, 0.6], [0.19, 0.88]], 30), s, 1.02, 6, (y) => 0.16 * Math.min(1, (0.9 - y) / 0.3), 0.3, 9, 0.25); // the surcoat's skirt
        t.add(sweep([[0, 0.84, 0], [0, 1.02, 0.01], [0, 1.2, 0], [0, 1.32, 0]], [[0.185, 0.14], [0.22, 0.16], [0.235, 0.15], [0.09, 0.08]], 10, { c0: 0, c1: 0 }), s, 1.05);
        t.add(ripple(lathe([[0.2, 0.84], [0.215, 0.88], [0.2, 0.92]], 12), 12, 0.03), d, 0.8).add(orb(0.04, 0, 0.88, 0.16, 1, 1, 0.6, 6, 4), s, 1.2); // the belt
        { const cr = grid(1, 1, (u, vv) => [(u - 0.5) * 0.05, 0.98 + vv * 0.24, 0.166 - vv * 0.012], false); t.add(cr, d, 0.6); const cb = grid(1, 1, (u, vv) => [(u - 0.5) * 0.16, 1.1 + vv * 0.05, 0.162], false); t.add(cb, d, 0.6); } // the cross on his breast
        for (const sx of [-1, 1]) { t.add(orb(0.11, sx * 0.25, 1.24, 0, 1, 0.8, 1, 8, 5), s, 1.12); arm(t, s, [sx * 0.25, 1.2, 0.02], [sx * 0.29, 0.98, 0.13], [sx * 0.06, 1.06, 0.28], 0.055, 0.98); t.add(orb(0.065, sx * 0.29, 0.98, 0.13, 1, 1, 1, 6, 4), s, 1.12); }
        // the great helm: a slit for the eyes, a rib down the face, breathing holes
        t.add(lathe([[0.125, 1.3], [0.13, 1.42], [0.125, 1.53], [0.1, 1.57], [0.04, 1.6], [0, 1.605]], 12), s, 1.06).add(lathe([[0.11, 1.26], [0.15, 1.3], [0.125, 1.33]], 12), s, 0.95);
        t.add(obox(0.2, 0.022, 0.03, 0, 1.455, 0.106, [5]), 0x161412, 1).add(obox(0.028, 0.24, 0.03, 0, 1.31, 0.112, [5]), s, 1.2).add(obox(0.16, 0.025, 0.03, 0, 1.49, 0.106, [5]), s, 1.2);
        for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) t.add(obox(0.014, 0.014, 0.02, sx * (0.04 + i * 0.022), 1.37, 0.108, [5]), 0x161412, 1);
        // the cloak behind, in folds, clasped at the shoulders
        const ck = new THREE.LatheGeometry([[0.33, 0.04], [0.3, 0.5], [0.26, 0.95], [0.235, 1.26]].map(([x, y]) => new THREE.Vector2(x, y)), 24, Math.PI * 0.5, Math.PI); ck.scale(1, 1, 0.8); drape(t, ck, d, 1.0, 8, 0.12); t.add(inner(t.parts[t.parts.length - 1].clone()), d, 0.6);
        // the sword
        t.add(sweep([[0, 0.92, 0.28], [0, 0.5, 0.28], [0, 0.0, 0.28]], [[0.03, 0.01], [0.027, 0.01], [0.008, 0.004]], 4, { n: 3, c0: 0, c1: 0, ref: [0, 0, 1] }), s, 1.15);
        t.add(sweep([[-0.18, 0.93, 0.28], [0, 0.92, 0.28], [0.18, 0.93, 0.28]], [0.018, 0.026, 0.018], 5, { per: 1 }), s, 1.0).add(sweep([[0, 0.93, 0.28], [0, 1.08, 0.28]], 0.02, 5, { n: 1 }), d, 0.9).add(orb(0.042, 0, 1.11, 0.28, 1, 1, 1, 8, 5), s, 1.15);
        // his shield, leant against his leg
        sub(t, { x: -0.31, y: 0, z: 0.14, ry: -0.5, rx: -0.2 }, (m) => {
          const sh = (u, vv) => { const yy = vv * 0.52, w = yy > 0.26 ? 0.17 : 0.17 * Math.sin((yy / 0.26) * Math.PI / 2), x = (u * 2 - 1) * w; return [x, yy, 0.02 - x * x * 0.9]; };
          m.add(grid(6, 6, sh), d, 1.1); m.add(grid(1, 1, (u, vv) => [(u - 0.5) * 0.045, 0.06 + vv * 0.44, 0.024], false), s, 1.15).add(grid(1, 1, (u, vv) => [(u - 0.5) * 0.3, 0.36 + vv * 0.045, 0.024 - (u - 0.5) * (u - 0.5) * 0.08], false), s, 1.15);
        });
      } else if (v === 3) { // the urn, gadrooned, with a cloth thrown over it and falling down one side
        const amt = (y) => (y > 0.26 && y < 0.52 ? 0.07 : 0);
        t.add(ripple(lathe([[0, 0], [0.2, 0], [0.215, 0.03], [0.2, 0.06], [0.11, 0.1], [0.08, 0.2], [0.13, 0.26], [0.24, 0.36], [0.31, 0.5], [0.33, 0.64], [0.28, 0.8], [0.17, 0.88], [0.16, 0.94], [0.21, 0.98], [0.21, 1.01], [0.13, 1.05], [0.05, 1.13], [0.075, 1.18], [0, 1.22]], 20), 10, amt), s, 1);
        t.add(lathe([[0.332, 0.59], [0.345, 0.615], [0.332, 0.64]], 20), d, 0.9);
        for (const sx of [-1, 1]) t.add(sweep([[sx * 0.3, 0.72, 0], [sx * 0.41, 0.8, 0], [sx * 0.4, 0.93, 0], [sx * 0.2, 0.96, 0]], 0.024, 5, { per: 3 }), s, 0.9);
        const vl = new THREE.LatheGeometry([[0.365, 0.3], [0.36, 0.6], [0.315, 0.84], [0.25, 0.99], [0.16, 1.1], [0.001, 1.215]].map(([x, y]) => new THREE.Vector2(x, y)), 26, -0.8, Math.PI * 0.95);
        { const p = vl.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < 0.31) { const a = Math.atan2(p.getZ(i), p.getX(i)); p.setY(i, 0.3 + Math.sin(a * 2.3 + 1) * 0.22 - 0.1); } }
        drape(t, vl, d, 1.02, 9, (y) => 0.2 * Math.max(0, 1 - y / 1.15)); t.add(inner(t.parts[t.parts.length - 1].clone()), d, 0.6);
        // a wreath of roses at its foot
        for (let i = 0; i < 7; i++) { const a = -1.0 + i * 0.33; t.add(orb(0.05, Math.sin(a) * 0.3, 0.04, Math.cos(a) * 0.3, 1, 0.75, 1, 6, 4), s, 0.8 + (i % 2) * 0.25); t.add(orb(0.025, Math.sin(a) * 0.3, 0.075, Math.cos(a) * 0.3, 1, 0.7, 1, 5, 3), s, 1.15); }
      } else { // the lady: one hand lifting a lantern, the other gathering her skirt; her hair bound up, a shawl on her shoulders
        skirt(t, s, 0.34, 1.0, 7, 1.0);
        trunk(t, s);
        t.add(lathe([[0.17, 0.92], [0.185, 0.96], [0.165, 1.0]], 12), d, 1.1);
        head(t, { y: 1.52, z: 0.01, s: 0.115, rx: 0.1, ry: 0.3 }, s, 'bun');
        arm(t, s, [0.17, 1.26, 0.0], [0.3, 1.2, 0.14], [0.36, 1.5, 0.17], 0.048);
        arm(t, s, [-0.17, 1.26, 0.0], [-0.27, 1.0, 0.03], [-0.12, 0.93, 0.2], 0.048);
        t.add(orb(0.026, 0, 1.21, 0.155, 1, 1.2, 0.6, 6, 4), s, 1.18);
        const lx = 0.37, lz = 0.19, hexa = (r0, r1, h, y) => flat(at(new THREE.CylinderGeometry(r1, r0, h, 6), lx, y + h / 2, lz));
        t.add(sweep([[lx, 1.56, lz], [lx, 1.47, lz]], 0.008, 4, { n: 1 }), IRON, 2).add(hexa(0.07, 0.03, 0.06, 1.41), IRON, 1.9).add(hexa(0.06, 0.06, 0.015, 1.27), IRON, 1.9);
        for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; t.add(sweep([[lx + Math.cos(a) * 0.055, 1.28, lz + Math.sin(a) * 0.055], [lx + Math.cos(a) * 0.06, 1.41, lz + Math.sin(a) * 0.06]], 0.006, 3, { n: 1, c0: 0, c1: 0 }), IRON, 2); }
      }
    });
    if (v === 4) kg.add(flat(at(new THREE.CylinderGeometry(0.05, 0.046, 0.12, 6), 0.37, 2.345, 0.19)), 0xffc870, 0.95);
  }, f);
  out.drStatue = (def, w, h, place) => statue(vOf(place, 5), faceOf(place));
  for (let v = 0; v < 5; v++) out['f4Statue' + v] = () => statue(v, 0);

  // ---------- the gilded sculpture ----------
  const GILT_D = 0xa88430;
  const gilding = (seed = 0) => ({ alt: 0x86621e, amt: 0.3, sc: 3.2, ao: 0.6, hi: 0.22, seed, max: 0.6 });
  /** a panelled stone pedestal, w wide, its die from y0 up hd, the arms carved on each face; returns the top */
  const pedestal = (k, tk, w, hd, arms = 4) => {
    tk.box(HN, w + 0.4, 0.2, w + 0.4, 0, 0, 0, 1.4); k.add(frus(w + 0.34, w + 0.08, 0.1, 0, 0.2, 0), HONEY, 1.05);
    tk.box(SS, w, hd, w, 0, 0.3, 0, 2.6);
    for (let f = 0; f < 4; f++) {
      const put = (g) => g.rotateY(f * Math.PI / 2), ps = Math.min(w - 0.4, hd - 0.3);
      for (const sx of [-1, 1]) k.add(put(obox(0.07, hd - 0.16, 0.03, sx * (w / 2 - 0.12), 0.38, w / 2, [5])), HONEY, 1.06);
      for (const y of [0.38, 0.3 + hd - 0.15]) k.add(put(obox(w - 0.3, 0.07, 0.03, 0, y, w / 2, [0, 1, 5])), HONEY, 1.06);
      if (f < arms) { const cg = new THREE.PlaneGeometry(ps, ps); cg.translate(0, 0.3 + hd / 2, w / 2 + 0.012); tk.geo(put(cg), 'carve'); }
    }
    const y = 0.3 + hd; k.add(frus(w, w + 0.22, 0.08, 0, y, 0), HONEY, 1.08); tk.box(HN, w + 0.3, 0.1, w + 0.3, 0, y + 0.08, 0, 1.4); k.add(frus(w + 0.24, w - 0.1, 0.07, 0, y + 0.18, 0), HONEY, 0.98);
    return y + 0.25;
  };
  // a gilded herald on a carved pedestal: winged Fame in a long robe, her head thrown back to a long trumpet hung with a
  // banner, a wreath held out in her other hand
  out.drGiltFigure = (def, w, h, place) => { const v = vOf(place, 2); return piece(`f4:giltfig:${v}`, (k, kg, tk) => {
    const top = pedestal(k, tk, 1.3, 1.2); // 1.75
    sub(k, { y: top, fin: gilding(v) }, (b) => { drape(b, lathe([[0.56, 0], [0.58, 0.05], [0.5, 0.1], [0.42, 0.16], [0.001, 0.17]], 20), GILT, 0.9, 10, 0.05); });
    sub(k, { y: top + 0.15, s: 1.5, sx: v ? -1 : 1, ry: v ? 0.3 : -0.3, fin: gilding(v + 3) }, (t) => {
      const G = GILT, D = GILT_D;
      skirt(t, G, 0.33, 1.0, 7, 0.9);
      t.add(sweep([[0.02, 0.02, 0.2], [0.03, 0.03, 0.34]], [[0.05, 0.035], [0.035, 0.02]], 6, { n: 2 }), G, 1.05); // a foot under the hem
      trunk(t, G);
      for (const sx of [-1, 1]) t.add(orb(0.062, sx * 0.075, 1.15, 0.095, 1, 0.9, 0.8, 8, 5), G, 1.04);
      t.add(lathe([[0.17, 0.92], [0.185, 0.96], [0.165, 1.0]], 14), D, 1.1);
      { const sa = lathe([[0.2, 0.98], [0.22, 1.1], [0.2, 1.24], [0.1, 1.32]], 20); sa.scale(1, 1, 0.72); drape(t, sa, G, 0.96, 5, 0.06, 0.4); } // the fold of her mantle on the breast
      head(t, { y: 1.52, z: 0.0, s: 0.115, rx: -0.3, ry: 0.15 }, G, 'curls');
      { const tr = new THREE.TorusGeometry(0.105, 0.016, 5, 16); tr.rotateX(Math.PI / 2 - 0.3 - 0.2); t.add(at(tr, 0, 1.585, -0.035), D, 1.25); } // her fillet
      // the trumpet, from her lips up and out
      const m0 = V(0.01, 1.475, 0.105), d = V(0.22, 0.52, 0.82).normalize(), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d), Pt = (s) => [m0.x + d.x * s, m0.y + d.y * s, m0.z + d.z * s];
      const tg = lathe([[0.02, 0], [0.024, 0.015], [0.011, 0.04], [0.012, 0.3], [0.014, 0.62], [0.02, 0.8], [0.036, 0.9], [0.065, 0.96], [0.1, 0.99]], 10); tg.applyQuaternion(q); t.add(at(tg, m0.x, m0.y, m0.z), G, 1.1);
      { const bell = new THREE.CircleGeometry(0.07, 10); bell.rotateX(-Math.PI / 2); bell.translate(0, 0.965, 0); bell.applyQuaternion(q); t.add(at(bell, m0.x, m0.y, m0.z), 0x3a2808, 1); }
      for (const s of [0.3, 0.62]) { const kn = orb(0.022, 0, s, 0, 1, 0.7, 1, 6, 4); kn.applyQuaternion(q); t.add(at(kn, m0.x, m0.y, m0.z), D, 1.2); }
      arm(t, G, [0.17, 1.26, 0.0], [0.3, 1.28, 0.2], Pt(0.3), 0.046);
      // the banner hung from it
      { const A = Pt(0.42), Bb = Pt(0.8); t.add(grid(5, 5, (u, vv) => { const p = L3(A, Bb, u); return [p[0] + Math.sin(u * 5 + vv * 3) * 0.03 * vv, p[1] - vv * 0.34, p[2] + Math.cos(u * 6 + vv * 2) * 0.03 * vv - vv * 0.04]; }), D, 1.12); for (let i = 0; i < 4; i++) { const p = L3(A, Bb, (i + 0.5) / 4); t.add(spike([p[0], p[1] - 0.33, p[2] - 0.04], [p[0], p[1] - 0.4, p[2] - 0.05], 0.015, 4), G, 1.1); } }
      // the wreath held out
      arm(t, G, [-0.17, 1.26, 0.0], [-0.33, 1.08, 0.06], [-0.44, 0.94, 0.26], 0.046);
      sub(t, { x: -0.47, y: 0.82, z: 0.3, rx: 0.3, ry: 0.5 }, (wr) => { wr.add(new THREE.TorusGeometry(0.1, 0.02, 5, 14), D, 1.1); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, lf = orb(0.045, 0, 0, 0, 0.45, 1, 0.3, 5, 3); lf.rotateZ(a + 0.6); wr.add(at(lf, Math.cos(a) * 0.105, Math.sin(a) * 0.105, i % 2 ? 0.015 : -0.015), G, 1.1); } });
      // the wings, half spread
      for (const sx of [-1, 1]) sub(t, { sx }, (m) => sub(m, { x: 0.05, y: 1.13, z: -0.11, ry: 0.5, rx: -0.12, rz: 0.2, s: 1.0 }, (wg) => fwing(wg, G, 1)));
    });
  }, faceOf(place)); };
  for (let v = 0; v < 2; v++) out['f4Fig' + v] = () => out.drGiltFigure(null, 2, 2, { x: v ? 0 : 3, y: v ? 0 : 5 });

  // a gilded colossal head and shoulders on a panelled plinth: laurelled, draped, on a turned socle
  out.drGiltBust = () => piece('f4:giltbust', (k, kg, tk) => {
    const top = pedestal(k, tk, 1.2, 0.66, 4); // 1.21
    sub(k, { y: top, fin: gilding(2) }, (t) => {
      const G = GILT, D = GILT_D;
      t.add(lathe([[0.44, 0], [0.46, 0.04], [0.32, 0.1], [0.27, 0.2], [0.36, 0.3], [0.4, 0.33], [0.3, 0.37]], 16), G, 0.95);
      // the breast and shoulders, cut off in a curve, the mantle laid over them in folds and knotted on one shoulder
      t.add(orb(0.72, 0, 0.8, -0.02, 1, 0.64, 0.56, 18, 10), G, 1);
      for (const sx of [-1, 1]) t.add(orb(0.3, sx * 0.5, 0.98, -0.02, 1.1, 0.8, 0.95, 10, 6), G, 1.03);
      for (let i = 0; i < 6; i++) { const o = i * 0.085; t.add(sweep([[-0.56 + o * 0.5, 1.12 - o * 0.6, 0.16 + o * 0.2], [-0.2 + o, 0.98 - o * 1.3, 0.38], [0.3 + o * 0.6, 0.72 - o * 1.2, 0.36 - o * 0.3], [0.62, 0.62 - o * 0.6, 0.12 - o * 0.4]], [0.05, 0.06, 0.055, 0.04], 5, { per: 2 }), i % 2 ? G : D, 1.08); }
      for (let i = 0; i < 4; i++) { const o = i * 0.09; t.add(sweep([[-0.55 + o * 0.4, 1.1 - o * 0.5, -0.2 - o * 0.2], [-0.1 + o, 0.95 - o * 1.2, -0.4], [0.5, 0.75 - o, -0.3]], [0.05, 0.06, 0.04], 5, { per: 2 }), i % 2 ? D : G, 1.04); }
      t.add(orb(0.1, -0.5, 1.14, 0.12, 1, 0.8, 1, 8, 5), D, 1.2).add(orb(0.05, -0.5, 1.2, 0.14, 1, 1, 1, 6, 4), G, 1.2);
      head(t, { y: 1.76, z: 0.02, s: 0.36, ry: 0.22, rx: -0.04 }, G, 'laurel', true);
      for (const sx of [-1, 1]) t.add(sweep([[sx * 0.1, 1.24, 0.14], [sx * 0.07, 1.34, 0.17], [sx * 0.11, 1.5, 0.1]], [0.03, 0.04, 0.02], 5, { per: 2 }), G, 1.05); // the cords of the neck
    });
  });

  /** a scallop shell: a ribbed fan r long, cupped, in the x-z plane opening to +z */
  const scallop = (r, cup = 0.25, n = 9) => grid(4, n * 2, (u, vv) => { const a = (vv - 0.5) * 2.5, rr = r * u * (1 + 0.06 * Math.cos(vv * n * 2 * Math.PI)); return [Math.sin(a) * rr, cup * r * u * u + 0.035 * r * u * Math.cos(vv * n * 2 * Math.PI), Math.cos(a) * rr]; });
  /** a sea-horse: a horse to the shoulder, rearing out of the rock with its forelegs pawing, and a fish's tail coiled behind. Looks to +z */
  const seahorse = (t, hex, dk) => {
    t.add(sweep([[0, 0.12, -0.22], [0, 0.5, 0.05], [0, 0.78, 0.22]], [[0.2, 0.25], [0.2, 0.23], [0.14, 0.17]], 7, { per: 2, c0: 0 }), hex, 1);
    t.add(sweep([[0, 0.74, 0.2], [0, 1.02, 0.3], [0, 1.2, 0.44]], [[0.13, 0.17], [0.1, 0.13], [0.085, 0.1]], 7, { per: 2, c0: 0 }), hex, 1.02);
    t.add(sweep([[0, 1.22, 0.4], [0, 1.14, 0.62], [0, 1.05, 0.8]], [[0.09, 0.105], [0.07, 0.08], [0.052, 0.055]], 7, { n: 3 }), hex, 1.04);
    for (const sx of [-1, 1]) {
      t.add(orb(0.085, sx * 0.045, 1.13, 0.48, 1, 1.1, 1, 6, 4), hex, 1.02).add(orb(0.022, sx * 0.082, 1.2, 0.55, 1, 1, 1, 5, 3), dk, 0.5);
      t.add(spike([sx * 0.06, 1.28, 0.38], [sx * 0.09, 1.42, 0.36], 0.035, 4), hex, 1.06);
      t.add(sweep([[sx * 0.13, 0.55, 0.12], [sx * 0.16, 0.64, 0.45], [sx * 0.15, 0.38, 0.56]], [0.08, 0.05, 0.035], 5, { n: 4, c0: 0, c1: 0 }), hex, 1).add(orb(0.05, sx * 0.15, 0.35, 0.57, 1, 0.9, 1.1, 5, 3), dk, 1);
    }
    // the mane, a ragged crest
    t.add(grid(5, 2, (u, vv) => { const p = L3([0, 0.8, 0.06], [0, 1.3, 0.34], u); return [Math.sin(u * 9) * 0.03 * vv, p[1] + vv * 0.03, p[2] - vv * (0.1 + 0.06 * Math.abs(Math.sin(u * 8)))]; }), dk, 1.05);
    t.add(sweep([[0, 0.2, -0.2], [0.22, 0.1, -0.5], [0.5, 0.2, -0.62], [0.64, 0.48, -0.46], [0.52, 0.68, -0.3]], [0.2, 0.15, 0.1, 0.06, 0.03], 5, { n: 6, c0: 0, c1: 0 }), hex, 0.96);
    t.add(grid(3, 4, (u, vv) => { const a = (vv - 0.5) * 2.0, r = 0.26 * u * (1 - 0.35 * Math.cos(a * 1.5)); return [0.52 - Math.cos(a) * r * 0.3 - u * 0.05, 0.68 + Math.cos(a) * r * 0.9, -0.3 + Math.sin(a) * r]; }), dk, 1.08);
  };
  /** a dolphin of the old sort: head down, a bulging brow, the tail thrown up over its back. Looks to +z */
  const dolphin = (t, hex, dk) => {
    t.add(sweep([[0, 0.86, -0.02], [0, 0.72, -0.2], [0, 0.42, -0.12], [0, 0.2, 0.1], [0, 0.1, 0.34]], [0.03, 0.07, 0.12, 0.14, 0.07], 6, { n: 8, c0: 0 }), hex, 1);
    t.add(orb(0.11, 0, 0.24, 0.18, 1, 0.9, 1, 6, 4), hex, 1.05);
    t.add(grid(2, 4, (u, vv) => { const a = (vv - 0.5) * 2.2, r = 0.22 * u * (1 - 0.4 * Math.cos(a * 1.6)); return [Math.sin(a) * r, 0.86 + Math.cos(a) * r * 0.8, -0.02 + u * 0.06 + Math.cos(a) * r * 0.4]; }), dk, 1.08);
    t.add(spike([0, 0.5, -0.2], [0, 0.56, -0.42], 0.06, 4), dk, 1.05);
    for (const sx of [-1, 1]) t.add(spike([sx * 0.1, 0.22, 0.06], [sx * 0.26, 0.12, -0.02], 0.05, 4), dk, 1.05).add(orb(0.022, sx * 0.09, 0.26, 0.26, 1, 1, 1, 5, 3), dk, 0.45);
  };
  // the gilded fountain: a stone drum standing in the pool, rockwork on it with four sea-horses plunging out between four
  // dolphins, a gadrooned shell-bowl above brimming over, and in it a nymph lifting a scallop from which the jet springs
  out.drGiltGroup = () => piece('f4:giltgroup', (k, kg, tk) => {
    const G = GILT, D = GILT_D, WAT = 0xd8ecf4;
    sub(k, { fin: { ...lichen(4), ao: 0.35 } }, (t) => {
      t.add(lathe([[1.4, -0.3], [1.46, -0.26], [1.44, 0.16], [1.52, 0.22], [1.52, 0.31], [1.45, 0.36], [0.001, 0.38]], 20), 0x7e7a70, 1);
      // the rockwork
      for (const [x, y, z, r, sy] of [[0, 0.7, 0, 0.62, 1.2], [0.42, 0.52, 0.3, 0.42, 0.9], [-0.4, 0.5, 0.36, 0.44, 0.8], [-0.36, 0.52, -0.4, 0.46, 0.9], [0.4, 0.5, -0.38, 0.42, 0.85], [0, 1.1, 0, 0.36, 1.0]]) { const g = new THREE.IcosahedronGeometry(r, 1); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const f = 0.82 + 0.36 * n3(p.getX(i) * 4 + x * 9, p.getY(i) * 4 + r * 20, p.getZ(i) * 4 + z * 9); p.setXYZ(i, p.getX(i) * f, p.getY(i) * f * sy, p.getZ(i) * f); } t.add(flat(at(g, x, y, z)), 0x6a665c, 0.9 + r * 0.2); }
    });
    sub(k, { fin: gilding(6) }, (t) => {
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        sub(t, { x: Math.sin(a) * 0.78, y: 0.34, z: Math.cos(a) * 0.78, ry: a, rx: 0.12, s: 0.92 }, (m) => seahorse(m, G, D));
        const b = (i / 4) * Math.PI * 2;
        sub(t, { x: Math.sin(b) * 1.05, y: 0.36, z: Math.cos(b) * 1.05, ry: b, s: 0.95 }, (m) => dolphin(m, G, D));
      }
      // the stem and the shell-bowl
      t.add(lathe([[0.3, 1.2], [0.2, 1.32], [0.16, 1.44], [0.24, 1.52]], 12), G, 0.95);
      drape(t, lathe([[0.2, 1.5], [0.5, 1.56], [0.82, 1.68], [0.98, 1.82], [1.0, 1.87], [0.94, 1.86], [0.8, 1.76]], 36), G, 1, 12, (y) => 0.05 * Math.min(1, (y - 1.5) / 0.15), 0, 0, 0, 0.4);
      // the nymph in the bowl
      sub(t, { y: 1.8, s: 0.78 }, (f) => {
        f.add(orb(0.3, 0, 0.0, 0, 1, 0.5, 1, 10, 5), D, 0.95);
        skirt(f, G, 0.27, 1.0, 6, 0.3);
        trunk(f, G);
        for (const sx of [-1, 1]) f.add(orb(0.06, sx * 0.075, 1.15, 0.095, 1, 0.9, 0.8, 6, 4), G, 1.04);
        f.add(lathe([[0.17, 0.92], [0.185, 0.96], [0.165, 1.0]], 12), D, 1.1);
        head(f, { y: 1.52, s: 0.115, rx: -0.12 }, G, 'bun');
        for (const sx of [-1, 1]) arm(f, G, [sx * 0.17, 1.26, 0], [sx * 0.3, 1.46, 0.05], [sx * 0.13, 1.74, 0.04], 0.045);
        sub(f, { y: 1.74, z: -0.16, rx: -0.1 }, (sh) => sh.add(scallop(0.36, 0.3, 7), G, 1.1));
      });
    });
    // water: brimming in the bowl, falling from its lip in threads, spouting from the dolphins, and the jet
    { const wtr = new THREE.CircleGeometry(0.95, 20); wtr.rotateX(-Math.PI / 2); wtr.translate(0, 1.845, 0); kg.add(wtr, 0x3a6a70, 0.6); }
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 + 0.26, c = Math.sin(a), s = Math.cos(a); kg.add(sweep([[c * 0.99, 1.86, s * 0.99], [c * 1.1, 1.6, s * 1.1], [c * 1.16, 0.4, s * 1.16]], [0.02, 0.016, 0.01], 3, { n: 4, c0: 0, c1: 0 }), WAT, 0.55); }
    for (let i = 0; i < 4; i++) { const b = (i / 4) * Math.PI * 2, c = Math.sin(b), s = Math.cos(b); kg.add(sweep([[c * 1.38, 0.46, s * 1.38], [c * 1.62, 0.6, s * 1.62], [c * 1.85, 0.3, s * 1.85], [c * 1.95, -0.25, s * 1.95]], [0.03, 0.026, 0.02, 0.012], 4, { n: 6, c0: 0, c1: 0 }), WAT, 0.55); }
    kg.add(sweep([[0, 3.25, -0.06], [0, 4.0, -0.02], [0, 4.7, 0]], [0.06, 0.04, 0.012], 5, { n: 4, c0: 0 }), WAT, 0.55);
  });

  out.f4Beast = () => piece('f4:beastonly', (k, kg) => beast(k, kg));
  return out;
}
