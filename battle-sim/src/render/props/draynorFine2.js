// Finer versions of some Draynor pieces: see the end of draynor.js.
// The study, the bedchambers, the parlours, the washroom and the attic laboratory: the same footprints and
// heights as the plainer builders in draynor.js, drawn with turned legs, mouldings, drawers, upholstery and fittings.
export default function fine(K, base) {
  const { THREE, piece, hash, vOf, faceOf, archGeo, planarUV, bx, flame, candle } = K;
  const { MAHOG, WOOD, OAKL, GOLD, BRASS, IRON, CRIMSON, COPPER, BONE, CREAM, ARC, GILT, BOOKS } = K.C;
  const PI = Math.PI, TAU = PI * 2;
  const SILVER = 0xc8c8d0, GLASSY = 0xd0dce4, INK = 0x101012, PAPER = 0xe0d4b0, STEEL = 0x4a4a52, WEB = 0x9a9aa0;

  // ---------- small makers ----------
  const UP = new THREE.Vector3(0, 1, 0), QQ = new THREE.Quaternion(), DD = new THREE.Vector3();
  /** turn a geometry (about x, then z, then y) and set it down */
  const at = (g, x, y, z, ry = 0, rx = 0, rz = 0) => { if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry); g.translate(x, y, z); return g; };
  /** a group of parts built about the origin, then turned and set down together */
  const grp = (k, x, y, z, ry, rx, rz, fn) => { const s = new k.constructor(); fn(s); for (const p of s.parts) k.parts.push(at(p, x, y, z, ry, rx, rz)); return k; };
  /** a round bar from a to b, r0 thick at a and r1 at b */
  const rod = (k, a, b, r0, r1, hex, s = 1, seg = 6) => {
    DD.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const L = DD.length() || 0.001;
    const g = new THREE.CylinderGeometry(r1, r0, L, seg); g.translate(0, L / 2, 0); g.applyQuaternion(QQ.setFromUnitVectors(UP, DD.normalize())); g.translate(a[0], a[1], a[2]);
    return k.add(g, hex, s);
  };
  /** bars through a run of points */
  const wire = (k, pts, r, hex, s = 1, seg = 5) => { for (let i = 0; i < pts.length - 1; i++) rod(k, pts[i], pts[i + 1], r, r, hex, s, seg); return k; };
  /** a turned shape from a profile of [radius, height] */
  const lathe = (k, pts, x, y, z, hex, s = 1, seg = 8) => { const g = new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(Math.max(r, 0.0005), h)), seg); g.translate(x, y, z); return k.add(g, hex, s); };
  const turn = (k, prof, x, y, z, h, r, hex, s = 1, seg = 8) => lathe(k, prof.map(([a, b]) => [a * r, b * h]), x, y, z, hex, s, seg);
  /** a faceted knob */
  const ico = (k, r, x, y, z, hex, s = 1, det = 0, sy = 1, sx = 1, sz = 1) => { const g = new THREE.IcosahedronGeometry(r, det); g.scale(sx, sy, sz); g.translate(x, y, z); return k.add(g, hex, s); };
  /** a light ring: rs sides to the tube, ts steps round */
  const tor = (k, R, t, x, y, z, rx, rz, hex, s = 1, rs = 4, ts = 12, arc = TAU, ry = 0) => { const g = new THREE.TorusGeometry(R, t, rs, ts, arc); if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry); g.translate(x, y, z); return k.add(g, hex, s); };
  /** a stuffed cushion: a box with its corners rounded off, w by h by d, sitting on y */
  const softG = (w, h, d, p = 0.5, ws = 10, hs = 6) => {
    const g = new THREE.SphereGeometry(1, ws, hs), a = g.attributes.position, f = (v) => Math.sign(v) * Math.pow(Math.abs(v), p);
    for (let i = 0; i < a.count; i++) a.setXYZ(i, f(a.getX(i)) * w / 2, f(a.getY(i)) * h / 2 + h / 2, f(a.getZ(i)) * d / 2);
    g.computeVertexNormals(); return g;
  };
  const soft = (k, w, h, d, x, y, z, hex, s = 1, p = 0.5, ry = 0, rx = 0, rz = 0) => k.add(at(softG(w, h, d, p), x, y, z, ry, rx, rz), hex, s);
  /** an upholstery button in its dimple */
  const tuft = (k, x, y, z, hex = 0x140806, s = 1, r = 0.018) => ico(k, r, x, y, z, hex, s, 0, 0.7);
  /** a leaf: a folded blade that leans and bends over, seen from both sides */
  const leaf = (k, x, y, z, len, wid, lean, bend, ang, hex, s = 1, n = 4) => {
    const W = [0.25, 0.8, 1, 0.7, 0.06], pos = [], sec = [], ca = Math.cos(ang), sa = Math.sin(ang); let r = 0, yy = 0, a = lean;
    for (let i = 0; i <= n; i++) {
      const hw = (wid / 2) * W[Math.min(4, Math.round((i * 4) / n))], cx = x + ca * r, cz = z + sa * r, cy = y + yy;
      sec.push([[cx - sa * hw, cy + hw * 0.3, cz + ca * hw], [cx, cy, cz], [cx + sa * hw, cy + hw * 0.3, cz - ca * hw]]);
      r += (Math.sin(a) * len) / n; yy += (Math.cos(a) * len) / n; a += bend;
    }
    const tri = (p, q, t) => pos.push(...p, ...q, ...t, ...p, ...t, ...q);
    for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { tri(sec[i][j], sec[i][j + 1], sec[i + 1][j + 1]); tri(sec[i][j], sec[i + 1][j + 1], sec[i + 1][j]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
    return k.add(g, hex, s);
  };
  /** a cabriole leg h high: a knee thrown out the way (ox, oz) points, a slim ankle and a pad foot */
  const cabriole = (k, x, y, z, h, ox, oz, r, hex, s = 1) => {
    const n = Math.hypot(ox, oz) || 1; ox /= n; oz /= n;
    const P = (t, o) => [x + ox * o * h, y + h * t, z + oz * o * h];
    rod(k, P(1, 0), P(0.74, 0.13), r * 1.15, r * 1.35, hex, s, 6); rod(k, P(0.74, 0.13), P(0.34, 0), r * 1.35, r * 0.75, hex, s * 0.92, 6); rod(k, P(0.34, 0), P(0.07, -0.03), r * 0.75, r * 0.6, hex, s, 6);
    const f = P(0.05, 0.06); return ico(k, r * 1.15, f[0], f[1], f[2], hex, s * 1.15, 0, 0.55);
  };
  // turned profiles, as [radius, height] in parts of the whole
  const LEG = [[0.55, 0], [0.95, 0.05], [0.6, 0.11], [0.42, 0.15], [0.62, 0.3], [1, 0.52], [0.85, 0.68], [0.5, 0.76], [0.95, 0.8], [0.5, 0.84], [0.85, 0.88], [0.85, 1]];
  const PEG = [[0.5, 0], [0.9, 0.1], [0.45, 0.22], [1, 0.6], [0.6, 0.82], [0.9, 0.9], [0.9, 1]];
  const VASE = [[1, 0], [1, 0.04], [0.55, 0.1], [0.45, 0.2], [0.9, 0.36], [1, 0.46], [0.7, 0.62], [0.4, 0.74], [0.62, 0.78], [0.4, 0.82], [0.5, 0.94], [0.85, 1]];
  const FINIAL = [[0.5, 0], [0.9, 0.12], [0.4, 0.24], [1, 0.5], [0.8, 0.72], [0.3, 0.9], [0, 1]];
  const BOTTLE = [[0.8, 0], [1, 0.05], [1, 0.5], [0.6, 0.66], [0.3, 0.74], [0.3, 0.92], [0.42, 0.94], [0.42, 1]];
  const STICK = [[1, 0], [1, 0.1], [0.45, 0.2], [0.3, 0.5], [0.5, 0.6], [0.25, 0.7], [0.25, 0.92], [0.5, 0.95], [0.5, 1]];
  /** a decanter with its drink showing, a stopper in the neck */
  const decanter = (k, x, y, z, h, r, drink = 0x9a4a1a) => {
    lathe(k, [[0.6 * r, 0], [r, 0.08 * h], [0.95 * r, 0.36 * h]], x, y, z, drink, 0.9, 8);
    lathe(k, [[0.95 * r, 0.36 * h], [0.4 * r, 0.6 * h], [0.28 * r, 0.85 * h], [0.45 * r, 0.9 * h]], x, y, z, GLASSY, 0.95, 8);
    return ico(k, 0.34 * r, x, y + h * 0.96, z, GLASSY, 1.1, 0, 1.3);
  };
  /** a bottle with a stopper */
  const bottle = (k, x, y, z, h, r, hex, s = 0.85, stop = GOLD) => { turn(k, BOTTLE, x, y, z, h, r, hex, s, 6); return ico(k, r * 0.5, x, y + h * 1.04, z, stop, 1, 0); };
  /** a candlestick with its candle */
  const stick = (k, kg, x, y, z, h = 0.1, ch = 0.12, hex = BRASS) => { turn(k, STICK, x, y, z, h, 0.045, hex, 1, 6); k.box(0.006, 0.04, 0.006, x + 0.018, y + h + ch - 0.05, z, CREAM, 0.9); candle(k, kg, x, y + h, z, ch); };
  // cabinet-work on a face that looks +z
  const bail = (k, x, y, z, w = 0.07) => { k.box(w + 0.03, 0.026, 0.006, x, y - 0.013, z, BRASS, 0.7); return tor(k, w / 2, 0.006, x, y, z + 0.012, 0, PI, BRASS, 1.25, 3, 6, PI); };
  const knob = (k, x, y, z, hex = BRASS) => { k.box(0.012, 0.012, 0.016, x, y - 0.006, z + 0.006, hex, 0.7); return ico(k, 0.017, x, y, z + 0.022, hex, 1.2, 0); };
  const keyhole = (k, x, y, z) => k.box(0.022, 0.034, 0.005, x, y - 0.017, z, BRASS, 0.85).box(0.008, 0.016, 0.007, x, y - 0.01, z, 0x050505);
  /** a drawer front w by h with its bottom at y: a framed, raised field and its brasses ('b' bails, 'k' knobs, then how many) */
  const drawer = (k, x, y, z, w, h, pulls = 'b2', lock = false, hex = WOOD) => {
    k.box(w, h, 0.014, x, y, z, hex, 1.05).box(w - 0.06, h - 0.06, 0.012, x, y + 0.03, z + 0.008, hex, 1.4);
    const n = +pulls[1], f = pulls[0] === 'b' ? bail : knob;
    for (let i = 0; i < n; i++) f(k, x + (n === 1 ? 0 : (i ? 1 : -1) * w * 0.28), y + h / 2 + (pulls[0] === 'b' ? 0.01 : 0), z + 0.014);
    if (lock) keyhole(k, x, y + h / 2 + 0.02, z + 0.015);
    return k;
  };
  /** a door or side panel: a frame with a raised field */
  const panel = (k, x, y, z, w, h, hex = WOOD, s = 1) => k.box(w, h, 0.012, x, y, z, hex, s).box(w - 0.09, h - 0.09, 0.012, x, y + 0.045, z + 0.008, hex, s * 1.3).box(w - 0.17, h - 0.17, 0.01, x, y + 0.085, z + 0.014, hex, s * 1.1);
  /** written lines on a page lying flat */
  const lines = (k, x, y, z, w, n, gap, hex = 0x3a2a1a) => { for (let i = 0; i < n; i++) k.box(w * (0.7 + hash(i, n) * 0.3), 0.002, 0.008, x, y, z + (i - (n - 1) / 2) * gap, hex, 0.9); return k; };
  /** a book lying flat, turned by ry */
  const tome = (k, x, y, z, w, d, t, hex, ry = 0) => grp(k, x, y, z, ry, 0, 0, (s) => s.box(w, t, d, 0, 0, 0, hex, 0.9).box(w - 0.02, t - 0.012, d + 0.004, 0.012, 0.006, 0, PAPER, 0.9).box(0.012, t + 0.004, d + 0.004, -w / 2 + 0.006, -0.002, 0, hex, 1.3));
  /** a skull about the origin, looking +z */
  const skull = (s, r = 0.085) => {
    const u = r / 0.085;
    ico(s, r, 0, 0, 0, BONE, 1.05, 1, 1.05, 1, 1.15);
    s.box(0.1 * u, 0.07 * u, 0.05 * u, 0, -0.105 * u, 0.05 * u, BONE, 0.95).box(0.085 * u, 0.025 * u, 0.07 * u, 0, -0.135 * u, 0.035 * u, BONE, 0.8);
    for (const sx of [-1, 1]) s.box(0.034 * u, 0.03 * u, 0.02 * u, sx * 0.032 * u, -0.035 * u, 0.086 * u, 0x070707);
    s.box(0.014 * u, 0.024 * u, 0.02 * u, 0, -0.07 * u, 0.072 * u, 0x070707);
    for (let i = 0; i < 5; i++) s.box(0.012 * u, 0.014 * u, 0.01 * u, (i - 2) * 0.016 * u, -0.108 * u, 0.074 * u, CREAM, 1.05);
    return s;
  };
  /** a thread of cobweb through some points */
  const web = (k, ...pts) => wire(k, pts, 0.0025, WEB, 0.9, 3);

  return {
    // ---------- the study and the bedchamber ----------
    // the round reading table: a pleated valance under a leather-set top, the open spellbook, decanter and candelabrum
    drReadTable: () => piece('f:readtable', (k, kg) => {
      k.cyl(0.9, 0.9, 0.035, 0, 0.765, 0, MAHOG, 1.3, 24).cyl(0.87, 0.84, 0.03, 0, 0.735, 0, MAHOG, 0.85, 24);
      k.cyl(0.66, 0.66, 0.006, 0, 0.8, 0, 0x4a0a14, 1, 20); tor(k, 0.62, 0.006, 0, 0.806, 0, PI / 2, 0, GOLD, 0.9, 3, 24);
      // the valance, in soft folds, with a gold fringe and tassels
      const cl = new THREE.CylinderGeometry(0.915, 0.94, 0.2, 48, 2, true), cp = cl.attributes.position;
      for (let i = 0; i < cp.count; i++) { const t = (0.1 - cp.getY(i)) / 0.2, a = Math.atan2(cp.getZ(i), cp.getX(i)), m = 1 + 0.04 * t * Math.sin(a * 12); cp.setX(i, cp.getX(i) * m); cp.setZ(i, cp.getZ(i) * m); }
      cl.computeVertexNormals(); cl.translate(0, 0.665, 0); k.add(cl, CRIMSON, 0.95);
      k.cyl(0.9, 0.9, 0.2, 0, 0.565, 0, 0x2a0408, 1, 16);
      tor(k, 0.945, 0.01, 0, 0.568, 0, PI / 2, 0, GOLD, 0.85, 3, 24);
      for (let i = 0; i < 12; i++) { const a = ((i + 0.37) / 12) * TAU; k.cyl(0.006, 0.02, 0.06, Math.cos(a) * 0.975, 0.505, Math.sin(a) * 0.975, GOLD, 0.9, 4); }
      // the pedestal and its three sweeping feet on brass claws
      turn(k, VASE, 0, 0.16, 0, 0.58, 0.14, MAHOG, 1.1, 10); k.cyl(0.11, 0.13, 0.1, 0, 0.1, 0, MAHOG, 0.9, 8);
      for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5, c = Math.cos(a), s = Math.sin(a); rod(k, [c * 0.07, 0.19, s * 0.07], [c * 0.3, 0.12, s * 0.3], 0.05, 0.042, MAHOG, 1.1, 6); rod(k, [c * 0.3, 0.12, s * 0.3], [c * 0.52, 0.045, s * 0.52], 0.042, 0.03, MAHOG, 1, 6); ico(k, 0.045, c * 0.54, 0.04, s * 0.54, BRASS, 1, 0, 0.85); }
      // the open spellbook, a ribbon in the gutter and a sigil on the page
      k.box(0.54, 0.014, 0.38, -0.2, 0.806, 0.1, 0x3a1a10).box(0.25, 0.034, 0.34, -0.33, 0.82, 0.1, PAPER).box(0.25, 0.026, 0.34, -0.07, 0.82, 0.1, PAPER, 0.95).box(0.012, 0.03, 0.34, -0.2, 0.82, 0.1, 0x8a8068);
      lines(k, -0.33, 0.854, 0.1, 0.19, 7, 0.04); lines(k, -0.07, 0.846, 0.02, 0.19, 3, 0.04); k.box(0.016, 0.003, 0.44, -0.19, 0.852, 0.14, 0xa01020);
      tor(kg, 0.045, 0.005, -0.07, 0.85, 0.18, PI / 2, 0, ARC, 0.9, 3, 8); kg.box(0.05, 0.002, 0.006, -0.07, 0.848, 0.18, ARC, 0.9).box(0.006, 0.002, 0.05, -0.07, 0.848, 0.18, ARC, 0.9);
      // decanter and glasses on a silver tray
      k.cyl(0.2, 0.19, 0.012, 0.38, 0.8, -0.3, SILVER, 0.9, 12); tor(k, 0.2, 0.007, 0.38, 0.813, -0.3, PI / 2, 0, SILVER, 1.1, 3, 12);
      decanter(k, 0.4, 0.812, -0.34, 0.27, 0.085);
      for (const [x, z] of [[0.27, -0.24], [0.45, -0.18]]) k.cyl(0.03, 0.024, 0.028, x, 0.812, z, 0x9a4a1a, 0.9, 6).cyl(0.032, 0.03, 0.045, x, 0.84, z, GLASSY, 0.95, 6);
      // the three-branched candelabrum
      turn(k, STICK, 0.2, 0.8, 0.38, 0.22, 0.09, GOLD, 1, 8); k.cyl(0.013, 0.013, 0.12, 0.2, 1.0, 0.38, GOLD, 0.9, 5); ico(k, 0.028, 0.2, 1.03, 0.38, GOLD, 1.15, 0);
      for (const sx of [-1, 1]) wire(k, [[0.2, 1.0, 0.38], [0.2 + sx * 0.08, 0.975, 0.38], [0.2 + sx * 0.15, 1.02, 0.38], [0.2 + sx * 0.15, 1.1, 0.38]], 0.011, GOLD, 1, 5);
      [-0.15, 0, 0.15].forEach((dx, i) => { k.cyl(0.036, 0.02, 0.014, 0.2 + dx, 1.105, 0.38, GOLD, 1.1, 6); k.box(0.006, 0.05, 0.006, 0.2 + dx + 0.017, 1.13, 0.38, CREAM, 0.9); candle(k, kg, 0.2 + dx, 1.118, 0.38, [0.09, 0.13, 0.07][i]); });
      // inkwell and quill, a pile of books, a scroll and a skull for a paperweight
      k.cyl(0.04, 0.045, 0.05, -0.55, 0.8, -0.32, INK, 1, 6).cyl(0.03, 0.03, 0.008, -0.55, 0.85, -0.32, BRASS, 1, 6);
      rod(k, [-0.55, 0.85, -0.32], [-0.5, 0.96, -0.36], 0.004, 0.006, CREAM, 0.9, 4); rod(k, [-0.5, 0.96, -0.36], [-0.44, 1.1, -0.41], 0.02, 0.006, CREAM, 1.05, 4);
      tome(k, 0.6, 0.8, 0.12, 0.3, 0.22, 0.05, BOOKS[0], 0.3); tome(k, 0.6, 0.85, 0.12, 0.26, 0.2, 0.04, BOOKS[1], -0.2); tome(k, 0.61, 0.89, 0.12, 0.22, 0.17, 0.035, BOOKS[4], 0.6);
      rod(k, [-0.3, 0.826, -0.52], [0.0, 0.826, -0.62], 0.026, 0.026, PAPER, 1, 6); rod(k, [-0.17, 0.826, -0.563], [-0.13, 0.826, -0.577], 0.029, 0.029, 0xa01020, 1, 6);
      grp(k, -0.52, 0.895, 0.42, -0.7, 0, 0, (s) => skull(s, 0.07));
    }),

    // a winged velvet armchair: buttoned back, rolled arms with scrolled fronts, cabriole legs on brass casters
    drArmchair: (def, w, h, place) => piece(`f:armchair:${def.color}`, (k) => {
      const c = def.color;
      for (const sx of [-1, 1]) { cabriole(k, sx * 0.28, 0.02, 0.26, 0.13, sx, 1, 0.03, MAHOG, 1.2); ico(k, 0.02, sx * 0.29, 0.02, 0.27, BRASS, 1, 0); rod(k, [sx * 0.28, 0.15, -0.25], [sx * 0.3, 0, -0.32], 0.032, 0.02, MAHOG, 1.1, 5); }
      k.box(0.72, 0.045, 0.68, 0, 0.13, 0, MAHOG, 1.25).box(0.7, 0.2, 0.66, 0, 0.175, 0, c, 0.85);
      for (let i = 0; i < 9; i++) k.box(0.014, 0.014, 0.008, -0.2 + i * 0.05, 0.2, 0.332, BRASS, 1.1);
      soft(k, 0.5, 0.15, 0.52, 0, 0.36, 0.06, c, 1.1, 0.42); k.box(0.5, 0.012, 0.012, 0, 0.44, 0.31, c, 0.6);
      // the back, leaning, with its buttoned pad and a lace antimacassar
      grp(k, 0, 0.36, -0.25, 0, -0.1, 0, (s) => {
        s.box(0.6, 0.78, 0.13, 0, 0, 0, c, 0.92); s.add(softG(0.5, 0.66, 0.09, 0.4), c, 1.08).parts.at(-1).translate(0, 0.1, 0.07);
        for (let i = 0; i < 9; i++) tuft(s, -0.15 + (i % 3) * 0.15, 0.24 + Math.floor(i / 3) * 0.17, 0.112, GOLD, 0.8, 0.016);
        s.box(0.26, 0.15, 0.006, 0, 0.61, 0.116, CREAM, 0.95).box(0.26, 0.006, 0.07, 0, 0.76, 0.085, CREAM, 0.9);
        const cr = archGeo(0.62, 0.13, 0.03, 0.1); cr.translate(0, 0.78, 0); s.add(cr, MAHOG, 1.3); ico(s, 0.03, 0, 0.9, 0.03, GILT, 0.9, 0);
      });
      for (const sx of [-1, 1]) {
        k.box(0.09, 0.5, 0.26, sx * 0.3, 0.62, -0.12, c, 0.88).cyl(0.045, 0.045, 0.5, sx * 0.3, 0.62, 0.01, c, 1, 6);   // the wing
        k.box(0.12, 0.24, 0.6, sx * 0.31, 0.37, 0.02, c, 0.9);
        rod(k, [sx * 0.31, 0.61, -0.28], [sx * 0.31, 0.61, 0.32], 0.075, 0.075, c, 1.05, 8);                              // the rolled arm
        rod(k, [sx * 0.31, 0.61, 0.32], [sx * 0.31, 0.61, 0.335], 0.058, 0.058, MAHOG, 1.3, 8); ico(k, 0.02, sx * 0.31, 0.61, 0.34, GILT, 0.9, 0);
      }
    }, faceOf(place)),

    // the pedestal writing desk: banks of drawers with brasses, a tooled leather top, a framed chart and the clutter of study
    drDesk: (def, w, h, place) => piece('f:desk', (k, kg) => {
      k.box(1.84, 0.03, 0.79, 0, 0.78, 0, MAHOG, 1.3).box(1.8, 0.03, 0.75, 0, 0.75, 0, MAHOG, 0.85).box(1.8, 0.05, 0.72, 0, 0.7, 0, MAHOG, 1.05);
      k.box(1.5, 0.004, 0.5, 0, 0.81, 0.04, 0x16321e, 1);
      for (const sz of [-1, 1]) k.box(1.42, 0.002, 0.008, 0, 0.814, 0.04 + sz * 0.21, GOLD, 0.8); for (const sx of [-1, 1]) k.box(0.008, 0.002, 0.42, sx * 0.71, 0.814, 0.04, GOLD, 0.8);
      for (const sx of [-1, 1]) {
        k.box(0.53, 0.06, 0.73, sx * 0.62, 0, 0, MAHOG, 0.75).box(0.5, 0.64, 0.7, sx * 0.62, 0.06, 0, MAHOG, 1);
        [0.08, 0.28, 0.48].forEach((y, i) => drawer(k, sx * 0.62, y, 0.352, 0.44, 0.19, 'b1', i === 2));
        k.box(0.012, 0.52, 0.56, sx * 0.876, 0.12, 0, WOOD, 1.1).box(0.012, 0.42, 0.46, sx * 0.884, 0.17, 0, WOOD, 1.35);
      }
      drawer(k, 0, 0.6, 0.352, 0.7, 0.1, 'k2', true); k.box(0.74, 0.5, 0.03, 0, 0.2, -0.3, MAHOG, 0.8);
      for (const sx of [-1, 1]) k.tilt(0.03, 0.14, 0.03, sx * 0.36, 0.5, 0.33, 0, 0, MAHOG, 1.1);
      // the framed chart leaning at the back
      grp(k, 0, 0.81, -0.3, 0, -0.25, 0, (s) => {
        s.box(0.9, 0.6, 0.02, 0, 0, -0.01, 0x1a120c).box(0.8, 0.5, 0.012, 0, 0.05, 0.005, 0x8aa0b0, 0.8);
        for (const sx of [-1, 1]) s.box(0.05, 0.6, 0.04, sx * 0.425, 0, 0.005, GOLD, 0.85); for (const y of [0, 0.55]) s.box(0.9, 0.05, 0.04, 0, y, 0.005, GOLD, 0.95);
        tor(s, 0.15, 0.005, -0.12, 0.3, 0.013, 0, 0, 0x1a2a3a, 1, 3, 14); tor(s, 0.08, 0.005, 0.2, 0.34, 0.013, 0, 0, 0x1a2a3a, 1, 3, 10);
        s.box(0.6, 0.004, 0.004, 0, 0.3, 0.012, 0x1a2a3a).box(0.004, 0.36, 0.004, -0.12, 0.12, 0.012, 0x1a2a3a); for (let i = 0; i < 5; i++) s.box(0.012, 0.012, 0.004, -0.3 + hash(i, 3) * 0.6, 0.12 + hash(i, 4) * 0.34, 0.013, CREAM);
      });
      // papers, quill and inkstand, a magnifying glass, books, a globe and a chamberstick
      for (let i = 0; i < 3; i++) grp(k, 0.38 + i * 0.01, 0.814 + i * 0.004, 0.1, (i - 1) * 0.18, 0, 0, (s) => { s.box(0.3, 0.004, 0.22, 0, 0, 0, PAPER, 0.9 + i * 0.06); if (i === 2) lines(s, 0, 0.004, 0, 0.24, 6, 0.03); });
      tor(k, 0.04, 0.006, 0.2, 0.83, 0.26, PI / 2, 0, BRASS, 1.1, 3, 10); rod(k, [0.24, 0.83, 0.26], [0.34, 0.83, 0.3], 0.008, 0.01, MAHOG, 1.3, 4);
      k.box(0.18, 0.015, 0.1, -0.42, 0.814, 0.15, BRASS, 0.8); for (const dx of [-0.045, 0.045]) k.cyl(0.026, 0.03, 0.045, -0.42 + dx, 0.829, 0.15, INK, 1, 6).cyl(0.02, 0.02, 0.006, -0.42 + dx, 0.874, 0.15, BRASS, 1.1, 6);
      rod(k, [-0.375, 0.875, 0.15], [-0.34, 0.97, 0.1], 0.004, 0.006, CREAM, 0.9, 4); rod(k, [-0.34, 0.97, 0.1], [-0.3, 1.1, 0.04], 0.02, 0.005, CREAM, 1.05, 4);
      tome(k, -0.7, 0.814, -0.12, 0.3, 0.22, 0.05, BOOKS[2], 0.15); tome(k, -0.7, 0.864, -0.12, 0.26, 0.19, 0.04, BOOKS[0], -0.25); tome(k, -0.69, 0.904, -0.12, 0.2, 0.15, 0.03, BOOKS[3], 0.4);
      turn(k, STICK, -0.2, 0.814, 0.22, 0.07, 0.05, BRASS, 1, 6); ico(k, 0.065, -0.2, 0.95, 0.22, 0x2a5060, 1, 1); tor(k, 0.072, 0.005, -0.2, 0.95, 0.22, 0, 0.4, BRASS, 1.1, 3, 12);
      k.cyl(0.07, 0.055, 0.014, 0.76, 0.814, -0.2, BRASS, 1, 8).cyl(0.024, 0.028, 0.03, 0.76, 0.828, -0.2, BRASS, 1.15, 6); tor(k, 0.022, 0.005, 0.84, 0.83, -0.2, PI / 2, 0, BRASS, 1.1, 3, 8);
      k.box(0.006, 0.05, 0.006, 0.778, 0.95, -0.2, CREAM, 0.9); candle(k, kg, 0.76, 0.855, -0.2, 0.14);
      rod(k, [0.55, 0.822, -0.14], [0.68, 0.822, -0.1], 0.012, 0.012, 0xa01020, 1, 5); k.cyl(0.02, 0.02, 0.006, 0.5, 0.814, -0.1, 0xa01020, 1, 6);
    }, faceOf(place)),

    // the closet's tenant: a skeleton slumped against the wall in an iron cuff, the rubber tube coiled beside it
    drSkeleton: (def, w, h, place) => piece('f:skeleton', (k) => {
      const B = BONE, sp = (t) => [0, 0.1 + t * 0.33, -0.2 - t * 0.09];
      k.box(0.08, 0.07, 0.06, 0, 0.04, -0.2, B, 0.85); for (const sx of [-1, 1]) grp(k, sx * 0.075, 0.04, -0.19, sx * 0.6, -0.3, 0, (s) => { s.box(0.11, 0.12, 0.022, 0, 0, 0, B, 0.9); ico(s, 0.03, sx * 0.02, 0.02, 0.02, B, 0.8, 0); });
      for (let i = 0; i < 9; i++) { const p = sp(i / 8); k.box(0.042, 0.026, 0.042, p[0], p[1] - 0.013, p[2], B, i % 2 ? 0.9 : 1).box(0.012, 0.014, 0.03, p[0], p[1] - 0.007, p[2] - 0.03, B, 0.8); }
      // the ribs, the breastbone and the collar bones
      [0.085, 0.105, 0.115, 0.11, 0.095].forEach((R, i) => { const p = sp(0.42 + i * 0.13); tor(k, R, 0.01, 0, p[1] - 0.02, p[2] + R * 0.82, PI / 2 + 0.25, 0, B, 0.92 + (i % 2) * 0.1, 3, 10, PI * 1.5, -PI * 0.75 + PI / 2); });
      grp(k, 0, 0.21, -0.06, 0, -0.27, 0, (s) => s.box(0.034, 0.17, 0.014, 0, 0, 0, B, 1.05));
      for (const sx of [-1, 1]) { rod(k, [0, 0.4, -0.13], [sx * 0.15, 0.43, -0.26], 0.009, 0.009, B, 1, 4); ico(k, 0.022, sx * 0.15, 0.43, -0.26, B, 0.9, 0); }
      grp(k, 0.03, 0.535, -0.25, 0.25, 0.08, 0.3, (s) => skull(s));
      // the arms: one hand in the lap, the other on the floor in its cuff
      const limb = (a, b, r = 0.014) => { rod(k, a, b, r, r * 0.8, B, 1, 5); ico(k, r * 1.5, a[0], a[1], a[2], B, 0.9, 0); ico(k, r * 1.4, b[0], b[1], b[2], B, 0.9, 0); };
      const hand = (p, ry) => grp(k, p[0], p[1], p[2], ry, 0, 0, (s) => { s.box(0.04, 0.012, 0.04, 0, 0, 0.02, B, 0.95); for (let f = 0; f < 4; f++) { rod(s, [-0.018 + f * 0.012, 0.006, 0.04], [-0.024 + f * 0.016, 0.006, 0.075], 0.005, 0.004, B, 1, 4); rod(s, [-0.024 + f * 0.016, 0.006, 0.075], [-0.026 + f * 0.018, 0.002, 0.1], 0.004, 0.003, B, 0.9, 4); } rod(s, [0.02, 0.006, 0.015], [0.045, 0.006, 0.04], 0.005, 0.004, B, 1, 4); });
      limb([-0.15, 0.43, -0.26], [-0.21, 0.2, -0.17]); rod(k, [-0.21, 0.2, -0.17], [-0.25, 0.03, 0.0], 0.01, 0.008, B, 1, 4); rod(k, [-0.2, 0.2, -0.16], [-0.23, 0.03, 0.01], 0.008, 0.007, B, 0.9, 4); hand([-0.245, 0.012, 0.0], -0.3);
      limb([0.15, 0.43, -0.26], [0.2, 0.2, -0.16]); rod(k, [0.2, 0.2, -0.16], [0.08, 0.12, 0.0], 0.01, 0.008, B, 1, 4); rod(k, [0.21, 0.2, -0.15], [0.09, 0.11, 0.015], 0.008, 0.007, B, 0.9, 4); hand([0.075, 0.1, 0.0], -1.0);
      // the legs: one straight along the floor, one drawn up
      limb([-0.08, 0.06, -0.17], [-0.14, 0.05, 0.14], 0.02); rod(k, [-0.14, 0.05, 0.14], [-0.19, 0.035, 0.4], 0.014, 0.011, B, 1, 5); rod(k, [-0.12, 0.045, 0.14], [-0.17, 0.03, 0.4], 0.008, 0.007, B, 0.9, 4);
      limb([0.08, 0.06, -0.17], [0.17, 0.27, 0.06], 0.02); rod(k, [0.17, 0.27, 0.06], [0.2, 0.04, 0.3], 0.014, 0.011, B, 1, 5); rod(k, [0.19, 0.27, 0.07], [0.22, 0.04, 0.3], 0.008, 0.007, B, 0.9, 4);
      grp(k, -0.185, 0.02, 0.4, 0.2, -0.9, 0, (s) => { s.box(0.045, 0.02, 0.08, 0, 0, 0.03, B, 0.95); for (let f = 0; f < 4; f++) rod(s, [-0.018 + f * 0.012, 0.01, 0.07], [-0.022 + f * 0.015, 0.01, 0.105], 0.005, 0.004, B, 0.9, 4); });
      grp(k, 0.21, 0.0, 0.3, -0.3, 0, 0, (s) => { s.box(0.045, 0.02, 0.08, 0, 0, 0.03, B, 0.95); for (let f = 0; f < 4; f++) rod(s, [-0.018 + f * 0.012, 0.01, 0.07], [-0.022 + f * 0.015, 0.008, 0.105], 0.005, 0.004, B, 0.9, 4); });
      // the cuff and its chain to a staple in the wall, a rag, cobweb
      tor(k, 0.022, 0.007, -0.245, 0.045, -0.03, 0.3, 0, IRON, 1.6, 3, 8);
      for (let i = 0; i < 8; i++) { const t = i / 7; tor(k, 0.024, 0.006, -0.25 - t * 0.04, 0.06 + t * 0.4 - Math.sin(t * PI) * 0.1, -0.05 - t * 0.28, i % 2 ? 0 : PI / 2, 0.5, STEEL, 1, 3, 6); }
      k.box(0.05, 0.05, 0.03, -0.29, 0.44, -0.345, IRON, 1.3);
      k.tilt(0.16, 0.012, 0.14, 0, 0.075, -0.14, 0.2, 0.3, 0x2a2018, 1).tilt(0.08, 0.1, 0.01, 0.06, 0.0, -0.06, 0.5, 0.3, 0x2a2018, 0.8);
      web(k, [0.05, 0.62, -0.3], [0.17, 0.44, -0.27], [0.3, 0.3, -0.36]); web(k, [0.05, 0.62, -0.3], [0.3, 0.55, -0.36]); web(k, [0.17, 0.44, -0.27], [0.3, 0.55, -0.36]);
      // the coiled rubber tube
      tor(k, 0.17, 0.022, 0.25, 0.025, 0.2, PI / 2, 0, 0x2a2a2a, 1, 5, 16); tor(k, 0.14, 0.022, 0.24, 0.06, 0.21, PI / 2 + 0.1, 0, 0x2a2a2a, 1.3, 5, 14, 4.6);
      rod(k, [0.38, 0.065, 0.2], [0.4, 0.03, 0.3], 0.022, 0.016, BRASS, 1, 5);
    }, faceOf(place)),

    // the four-poster: turned posts, a tester with a tabbed and tasselled valance, tied-back hangings, a quilted
    // counterpane with the sheet turned down, pillows, and a blanket chest at the foot
    drBed: (def, w, h, place) => piece(`f:dbed:${def.color}`, (k, kg, tk) => {
      const c = def.color;
      k.box(1.7, 0.2, 2.56, 0, 0.12, 0, MAHOG, 0.6);
      for (const sx of [-1, 1]) k.box(0.08, 0.2, 2.6, sx * 0.86, 0.22, 0, MAHOG, 1.1).box(0.09, 0.03, 2.6, sx * 0.86, 0.19, 0, MAHOG, 0.8);
      k.box(1.66, 0.16, 2.5, 0, 0.42, 0.03, CREAM, 0.85);
      // the sheet at the head, the counterpane over the rest and hanging at the sides
      k.box(1.68, 0.1, 0.87, 0, 0.57, -0.87, CREAM, 1).box(1.7, 0.105, 1.75, 0, 0.57, 0.42, c, 0.95).box(1.7, 0.035, 0.16, 0, 0.675, -0.37, c, 0.7).box(1.7, 0.03, 0.2, 0, 0.675, -0.55, CREAM, 1.08);
      for (const sx of [-1, 1]) k.box(0.03, 0.27, 1.75, sx * 0.905, 0.35, 0.42, c, 0.8).box(0.034, 0.02, 1.75, sx * 0.905, 0.37, 0.42, GOLD, 0.75);
      for (const sx of [-1, 1]) k.box(0.012, 0.004, 1.3, sx * 0.68, 0.675, 0.55, GOLD, 0.75); for (const z of [-0.1, 1.2]) k.box(1.37, 0.004, 0.012, 0, 0.675, z, GOLD, 0.75);
      for (let i = 0; i < 20; i++) tuft(k, -0.45 + (i % 4) * 0.3 + (Math.floor(i / 4) % 2) * 0.0, 0.676, 0.03 + Math.floor(i / 4) * 0.26, c, 0.5, 0.022);
      // pillows and cushions
      for (const sx of [-1, 1]) { soft(k, 0.66, 0.17, 0.4, sx * 0.4, 0.68, -1.1, CREAM, 1.08, 0.5, 0, 0.5); k.box(0.66, 0.012, 0.012, sx * 0.4, 0.84, -1.0, CREAM, 0.85); }
      soft(k, 0.38, 0.13, 0.32, -0.3, 0.67, -0.78, CRIMSON, 1.1, 0.5, 0.2, 0.3); tuft(k, -0.29, 0.77, -0.72, GOLD, 0.9); soft(k, 0.36, 0.12, 0.3, 0.32, 0.67, -0.76, 0xb08a4a, 0.9, 0.5, -0.25, 0.3); tuft(k, 0.31, 0.765, -0.71, CRIMSON, 1.2);
      // the headboard with its arched and carved crest, the low panelled footboard
      k.box(1.72, 0.95, 0.07, 0, 0.3, -1.33, MAHOG, 1.05); for (const sx of [-1, 1]) panel(k, sx * 0.42, 0.72, -1.29, 0.76, 0.5);
      const hb = archGeo(1.62, 0.4, 0.05, 0.08); hb.translate(0, 1.25, -1.33); k.add(hb, MAHOG, 1.2); const hb2 = archGeo(1.3, 0.3, 0.03, 0.03); hb2.translate(0, 1.27, -1.285); k.add(hb2, WOOD, 1.25);
      const cv = new THREE.PlaneGeometry(0.46, 0.27); cv.translate(0, 1.415, -1.268); tk.geo(cv, 'carve'); ico(k, 0.04, 0, 1.67, -1.33, GILT, 0.9, 0, 1.3);
      k.box(1.66, 0.42, 0.06, 0, 0.2, 1.3, MAHOG, 1.05).box(1.7, 0.04, 0.09, 0, 0.62, 1.3, MAHOG, 1.3); for (let i = -1; i <= 1; i++) panel(k, i * 0.54, 0.23, 1.334, 0.5, 0.36);
      // the posts and their gilt finials
      const POST = [[1, 0], [1, 0.02], [0.6, 0.05], [0.9, 0.12], [1, 0.2], [0.7, 0.3], [0.5, 0.34], [0.85, 0.36], [0.5, 0.38], [0.58, 0.7], [0.45, 0.96], [0.75, 0.97], [0.75, 1]];
      for (const [x, z] of [[-0.85, -1.3], [0.85, -1.3], [-0.85, 1.3], [0.85, 1.3]]) {
        k.cyl(0.05, 0.06, 0.05, x, 0, z, MAHOG, 0.8, 6).box(0.11, 0.62, 0.11, x, 0.05, z, MAHOG, 1).box(0.125, 0.03, 0.125, x, 0.65, z, MAHOG, 1.3);
        turn(k, POST, x, 0.68, z, 1.31, 0.055, MAHOG, 1.15, 8); turn(k, FINIAL, x, 2.11, z, 0.06, 0.06, GILT, 0.9, 6);
      }
      // the tester and its valance
      k.box(1.8, 0.07, 2.7, 0, 1.99, 0, MAHOG, 1).box(1.86, 0.05, 2.76, 0, 2.06, 0, MAHOG, 1.25).box(1.83, 0.012, 2.73, 0, 2.048, 0, GOLD, 0.75).box(1.7, 0.01, 2.6, 0, 1.98, 0, c, 0.5);
      const val = (len, x, z, ry) => grp(k, x, 0, z, ry, 0, 0, (s) => {
        s.box(len, 0.2, 0.04, 0, 1.79, 0, c, 0.82).box(len, 0.02, 0.046, 0, 1.8, 0, GOLD, 0.75);
        const n = Math.round(len / 0.3); for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * (len / n); s.box(len / n * 0.62, 0.1, 0.042, u, 1.7, 0, c, 0.7).box(len / n * 0.62, 0.014, 0.046, u, 1.7, 0, GOLD, 0.75).cyl(0.005, 0.016, 0.05, u, 1.65, 0, GOLD, 0.9, 4); }
      });
      val(1.9, 0, 1.33, 0); val(2.7, -0.92, 0, PI / 2); val(2.7, 0.92, 0, PI / 2); k.box(1.7, 0.78, 0.02, 0, 1.2, -1.375, c, 0.6);
      for (let i = 0; i < 9; i++) k.box(0.05, 0.3, 0.012, -0.72 + i * 0.18, 1.68, -1.362, c, 0.75);
      // the hangings, gathered to each post with a gold cord and tassel
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const x = sx * 0.94, z0 = sz * 1.27;
        for (let f = 0; f < 4; f++) { const top = [x, 1.82, z0 - sz * f * 0.11], tie = [x + sx * 0.01, 1.02, z0 - sz * f * 0.025], bot = [x, 0.14, z0 - sz * f * 0.07]; rod(k, top, tie, 0.06, 0.04, c, f % 2 ? 0.62 : 0.78, 5); rod(k, tie, bot, 0.04, 0.055, c, f % 2 ? 0.62 : 0.78, 5); }
        tor(k, 0.075, 0.012, x, 1.02, z0 - sz * 0.04, PI / 2, 0, GOLD, 0.9, 3, 8); k.cyl(0.006, 0.006, 0.1, x + sx * 0.07, 0.9, z0 - sz * 0.04, GOLD, 0.8, 4).cyl(0.008, 0.022, 0.07, x + sx * 0.07, 0.83, z0 - sz * 0.04, GOLD, 0.95, 5);
      }
      // the blanket chest at the foot, a buttoned pad on its lid
      k.box(1.44, 0.06, 0.44, 0, 0, 1.6, MAHOG, 0.8).box(1.4, 0.3, 0.4, 0, 0.06, 1.6, MAHOG, 1).box(1.46, 0.04, 0.46, 0, 0.36, 1.6, MAHOG, 1.3);
      for (let i = -1; i <= 1; i++) panel(k, i * 0.44, 0.09, 1.806, 0.4, 0.24); keyhole(k, 0, 0.34, 1.822); for (const sx of [-1, 1]) k.box(0.03, 0.3, 0.012, sx * 0.67, 0.06, 1.806, BRASS, 0.7);
      k.box(1.3, 0.05, 0.36, 0, 0.4, 1.6, c, 0.9); for (let i = 0; i < 5; i++) tuft(k, -0.48 + i * 0.24, 0.452, 1.6, GOLD, 0.8, 0.016);
      k.box(0.5, 0.05, 0.38, 0.32, 0.45, 1.6, CRIMSON, 0.9).box(0.5, 0.012, 0.39, 0.32, 0.5, 1.6, CRIMSON, 1.2);
    }, faceOf(place)),

    // the dressing table: a triple looking-glass, drawers either side of the kneehole, scent bottles, brushes and a jewel box; a stool before it
    drVanity: (def, w, h, place) => piece('f:vanity', (k, kg) => {
      k.box(1.54, 0.035, 0.58, 0, 0.745, 0, MAHOG, 1.3).box(1.5, 0.02, 0.55, 0, 0.725, 0, MAHOG, 0.85).box(1.1, 0.004, 0.32, 0, 0.78, 0.04, CREAM, 0.95);
      for (let i = 0; i < 9; i++) k.box(0.07, 0.004, 0.03, -0.48 + i * 0.12, 0.78, 0.21, CREAM, 0.9);
      for (const sx of [-1, 1]) {
        k.box(0.37, 0.04, 0.52, sx * 0.55, 0, 0, MAHOG, 0.75).box(0.35, 0.69, 0.5, sx * 0.55, 0.04, 0, MAHOG, 1);
        [0.07, 0.29, 0.51].forEach((y) => drawer(k, sx * 0.55, y, 0.252, 0.29, 0.19, 'k1'));
        k.box(0.012, 0.56, 0.4, sx * 0.731, 0.1, 0, WOOD, 1.2);
      }
      drawer(k, 0, 0.62, 0.23, 0.72, 0.1, 'k2'); k.box(0.74, 0.4, 0.02, 0, 0.32, -0.24, MAHOG, 0.8);
      // the centre glass under an arched crest, and the two hinged wings
      k.box(0.6, 0.72, 0.014, 0, 0.83, -0.215, 0x9ab0c0, 0.92); for (const sx of [-1, 1]) k.box(0.05, 0.78, 0.04, sx * 0.325, 0.8, -0.22, MAHOG, 1.15).box(0.012, 0.72, 0.03, sx * 0.296, 0.83, -0.208, GOLD, 0.8);
      k.box(0.7, 0.05, 0.04, 0, 0.78, -0.22, MAHOG, 1.15).box(0.7, 0.05, 0.04, 0, 1.54, -0.22, MAHOG, 1.15);
      const cr = archGeo(0.7, 0.11, 0.01, 0.04); cr.translate(0, 1.59, -0.22); k.add(cr, MAHOG, 1.3); ico(k, 0.03, 0, 1.63, -0.19, GILT, 0.9, 0);
      grp(k, -0.1, 1.0, -0.206, 0, 0, 0.6, (s) => s.box(0.03, 0.42, 0.003, 0, 0, 0, 0xd8e8f0, 0.95).box(0.012, 0.3, 0.003, 0.05, 0.08, 0, 0xd8e8f0, 0.95));
      for (const s0 of [-1, 1]) grp(k, s0 * 0.55, 0.8, -0.16, -s0 * 0.5, 0, 0, (s) => {
        s.box(0.42, 0.7, 0.03, 0, 0, 0, MAHOG, 1.1).box(0.34, 0.6, 0.012, 0, 0.05, 0.016, 0x9ab0c0, 0.85).box(0.36, 0.012, 0.014, 0, 0.045, 0.018, GOLD, 0.8).box(0.36, 0.012, 0.014, 0, 0.645, 0.018, GOLD, 0.8);
        for (const y of [0.12, 0.52]) s.box(0.02, 0.07, 0.04, -s0 * 0.215, y, 0, BRASS, 0.9);
      });
      // scent bottles, an atomiser, the magnet, brushes, a hand glass, an open jewel box and a candle
      [0x8a2a5a, 0x2a6a8a, GOLD, 0x5aff8a, 0x8a2a5a, 0x6a3a9a].forEach((c, i) => bottle(k, -0.5 + i * 0.13 + (i > 2 ? 0.36 : 0), 0.782, 0.12 - (i % 2) * 0.1, 0.08 + hash(i) * 0.1, 0.028 + hash(i, 2) * 0.012, c, 0.85, i % 2 ? GOLD : GLASSY));
      rod(k, [-0.3, 0.9, 0.02], [-0.22, 0.92, 0.02], 0.005, 0.005, GOLD, 1, 4); ico(k, 0.024, -0.2, 0.92, 0.02, 0x8a2a5a, 1, 0);
      tor(k, 0.06, 0.018, 0.3, 0.8, 0.15, PI / 2, 0, SILVER, 1, 5, 10, PI * 1.25); k.box(0.036, 0.036, 0.03, 0.36, 0.782, 0.165, 0xa01818).box(0.036, 0.036, 0.03, 0.258, 0.782, 0.107, 0xa01818);
      grp(k, 0.0, 0.784, 0.14, 0.5, 0, 0, (s) => { s.box(0.1, 0.014, 0.05, 0, 0, 0, SILVER, 0.9).box(0.09, 0.016, 0.04, 0, 0.014, 0, 0x5a4a3a, 1); rod(s, [0.05, 0.008, 0], [0.14, 0.008, 0], 0.01, 0.007, SILVER, 1, 4); });
      grp(k, -0.02, 0.784, -0.02, -0.4, 0, 0, (s) => { s.cyl(0.05, 0.05, 0.01, 0, 0, 0, SILVER, 0.9, 8).cyl(0.04, 0.04, 0.004, 0, 0.01, 0, 0x9ab0c0, 1, 8); rod(s, [0.05, 0.005, 0], [0.14, 0.005, 0], 0.01, 0.007, SILVER, 1, 4); });
      k.box(0.15, 0.06, 0.1, 0.56, 0.78, -0.04, 0x4a0a14, 1).box(0.13, 0.004, 0.08, 0.56, 0.84, -0.04, 0x1a0406); k.tilt(0.15, 0.1, 0.012, 0.56, 0.84, -0.09, -0.3, 0, 0x4a0a14, 1.2); keyhole(k, 0.56, 0.83, 0.012);
      for (let i = 0; i < 7; i++) ico(k, 0.009, 0.5 + i * 0.012 - (i > 3 ? (i - 3) * 0.02 : 0), i > 3 ? 0.79 : 0.85 - (i === 3 ? 0.03 : 0), 0.0 + (i > 2 ? 0.02 + (i - 3) * 0.015 : 0), CREAM, 1.1, 0);
      k.cyl(0.04, 0.03, 0.03, 0.2, 0.782, -0.04, 0xd8a0b0, 0.9, 8); ico(k, 0.03, 0.2, 0.83, -0.04, 0xf0d0d8, 1, 0, 0.6);
      stick(k, kg, -0.62, 0.78, -0.06, 0.09, 0.14);
      // the stool: turned legs, a fringed and buttoned crimson seat
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) turn(k, PEG, sx * 0.2, 0, 0.45 + sz * 0.14, 0.38, 0.028, MAHOG, 1.15, 6);
      k.box(0.5, 0.05, 0.38, 0, 0.38, 0.45, MAHOG, 1.1).box(0.4, 0.02, 0.02, 0, 0.14, 0.45, MAHOG, 0.9); for (const sx of [-1, 1]) k.box(0.02, 0.02, 0.28, sx * 0.2, 0.14, 0.45, MAHOG, 0.9);
      soft(k, 0.48, 0.11, 0.36, 0, 0.42, 0.45, CRIMSON, 1, 0.45); for (const sx of [-1, 1]) for (const sz of [-1, 1]) tuft(k, sx * 0.1, 0.527, 0.45 + sz * 0.07, GOLD, 0.8, 0.014);
      for (let i = 0; i < 8; i++) k.box(0.03, 0.035, 0.006, -0.21 + i * 0.06, 0.39, 0.642, GOLD, 0.7 + (i % 2) * 0.2);
    }, faceOf(place)),

    // a tall chest of drawers on bracket feet: graduated drawers with brass bails, one left open with linen spilling, a lamp and a miniature on top
    drDrawers: (def, w, h, place) => piece('f:drawers', (k) => {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(0.1, 0.07, 0.1, sx * 0.36, 0, sz * 0.2, MAHOG, 0.75);
      k.box(0.84, 0.05, 0.53, 0, 0.06, 0, MAHOG, 0.9).box(0.8, 1.06, 0.5, 0, 0.11, 0, MAHOG, 1).box(0.83, 0.025, 0.52, 0, 1.165, 0, MAHOG, 0.85).box(0.87, 0.035, 0.55, 0, 1.19, 0, MAHOG, 1.3);
      drawer(k, 0, 0.14, 0.252, 0.7, 0.27, 'b2', true); drawer(k, 0, 0.44, 0.292, 0.7, 0.24, 'b2', true); drawer(k, 0, 0.71, 0.252, 0.7, 0.2, 'b2', true);
      for (const sx of [-1, 1]) drawer(k, sx * 0.18, 0.94, 0.252, 0.34, 0.19, 'k1', true);
      // the open drawer and what hangs out of it
      k.box(0.7, 0.02, 0.05, 0, 0.66, 0.27, MAHOG, 0.7); for (const sx of [-1, 1]) k.box(0.014, 0.22, 0.05, sx * 0.343, 0.45, 0.27, MAHOG, 0.8);
      k.box(0.3, 0.03, 0.06, -0.1, 0.665, 0.275, CREAM, 1).box(0.22, 0.14, 0.012, -0.12, 0.535, 0.31, CREAM, 0.92).box(0.08, 0.08, 0.012, 0.0, 0.59, 0.312, CREAM, 0.85).box(0.1, 0.02, 0.05, 0.2, 0.67, 0.28, 0x6a2a3a, 1);
      for (const sx of [-1, 1]) { k.box(0.04, 1.04, 0.02, sx * 0.385, 0.12, 0.25, WOOD, 0.9); for (const dx of [-0.008, 0.008]) k.box(0.005, 0.9, 0.006, sx * 0.385 + dx, 0.19, 0.261, MAHOG, 0.6); k.box(0.012, 0.9, 0.36, sx * 0.406, 0.19, 0, WOOD, 1.1).box(0.012, 0.8, 0.26, sx * 0.414, 0.24, 0, WOOD, 1.35); }
      // on top: a lace mat and an oil lamp, a framed miniature, a book
      k.cyl(0.15, 0.15, 0.004, -0.18, 1.225, 0, CREAM, 0.95, 10);
      lathe(k, [[0.07, 0], [0.075, 0.01], [0.03, 0.03], [0.05, 0.06], [0.06, 0.09], [0.03, 0.12], [0.03, 0.14]], -0.18, 1.229, 0, BRASS, 1, 8); lathe(k, [[0.03, 0.14], [0.045, 0.17], [0.03, 0.23], [0.022, 0.3]], -0.18, 1.229, 0, 0xd8d0b0, 0.9, 6);
      grp(k, 0.2, 1.225, -0.12, -0.3, -0.2, 0, (s) => { s.box(0.13, 0.17, 0.014, 0, 0, 0, GILT, 0.85).box(0.09, 0.13, 0.006, 0, 0.02, 0.008, 0x2a2a30).box(0.04, 0.05, 0.004, 0, 0.07, 0.012, 0xc8a890).box(0.012, 0.12, 0.012, 0, 0, -0.04, GILT, 0.6); });
      tome(k, 0.2, 1.225, 0.1, 0.22, 0.16, 0.04, BOOKS[4], 0.4);
    }, faceOf(place)),

    // an aspidistra in a glazed jardiniere: broad leaves arching over, some new shoots, a few gone brown
    drPlant: () => piece('f:plant', (k) => {
      k.cyl(0.19, 0.17, 0.02, 0, 0, 0, 0x2a1a12, 1, 10);
      lathe(k, [[0.13, 0.02], [0.16, 0.03], [0.15, 0.06], [0.19, 0.2], [0.215, 0.31], [0.225, 0.345], [0.2, 0.36], [0.19, 0.35]], 0, 0, 0, 0x8a4a2a, 1, 10);
      k.cyl(0.208, 0.196, 0.05, 0, 0.215, 0, 0x1e4a3a, 1, 10).cyl(0.228, 0.228, 0.02, 0, 0.335, 0, GOLD, 0.8, 10).cyl(0.19, 0.19, 0.01, 0, 0.335, 0, 0x16100a, 1, 10);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; k.box(0.03, 0.03, 0.006, Math.cos(a) * 0.205, 0.225, Math.sin(a) * 0.205, GOLD, 0.8); }
      for (let i = 0; i < 15; i++) {
        const a = i * 2.4 + hash(i, 5) * 0.5, inner = i < 5, dead = i === 9 || i === 13;
        leaf(k, Math.cos(a) * 0.05, 0.34, Math.sin(a) * 0.05, inner ? 0.62 + hash(i) * 0.1 : 0.5 + hash(i) * 0.22, 0.11 + hash(i, 2) * 0.06, inner ? 0.08 + hash(i, 3) * 0.2 : dead ? 1.0 : 0.4 + hash(i, 3) * 0.3, inner ? 0.14 : dead ? 0.5 : 0.24 + hash(i, 4) * 0.12, a, dead ? 0x5a4a1e : [0x2a5a2a, 0x1e4a24, 0x346a30][i % 3], dead ? 0.9 : 0.75 + hash(i, 1) * 0.5);
      }
      for (let i = 0; i < 3; i++) { const a = i * 2.2 + 1; rod(k, [Math.cos(a) * 0.08, 0.34, Math.sin(a) * 0.08], [Math.cos(a) * 0.1, 0.55 + i * 0.05, Math.sin(a) * 0.1], 0.008, 0.012, 0x4a7a3a, 1.1, 4); }
    }),

    // the wall lever: a riveted iron plate, a slotted housing, the arm with its sprung latch and red grip, a conduit to the floor
    drLever: () => piece('f:lever', (k, kg) => {
      k.box(0.4, 0.5, 0.06, 0, 0.6, -0.43, IRON, 1.1);
      for (const sx of [-1, 1]) k.box(0.03, 0.5, 0.012, sx * 0.185, 0.6, -0.398, IRON, 1.7); for (const y of [0.6, 1.07]) k.box(0.4, 0.03, 0.012, 0, y, -0.398, IRON, 1.7);
      for (const sx of [-1, 1]) for (const y of [0.615, 0.85, 1.085]) ico(k, 0.014, sx * 0.185, y, -0.39, STEEL, 1.1, 0);
      k.box(0.2, 0.28, 0.1, 0, 0.68, -0.35, 0x3a3a40, 1).box(0.22, 0.02, 0.11, 0, 0.96, -0.35, STEEL, 1).box(0.045, 0.22, 0.006, 0, 0.72, -0.298, 0x050505);
      for (let i = 0; i < 5; i++) k.box(0.012, 0.012, 0.01, 0.036, 0.74 + i * 0.045, -0.296, BRASS, 1);
      rod(k, [-0.13, 0.84, -0.33], [0.13, 0.84, -0.33], 0.045, 0.045, BRASS, 0.9, 8); for (const sx of [-1, 1]) ico(k, 0.022, sx * 0.135, 0.84, -0.33, STEEL, 1.2, 0);
      grp(k, 0, 0.85, -0.3, 0, 0.5, 0, (s) => {
        s.box(0.036, 0.42, 0.026, 0, 0, 0, IRON, 1.8).cyl(0.03, 0.03, 0.03, 0, 0.41, 0, BRASS, 1, 6);
        lathe(s, [[0.022, 0], [0.036, 0.03], [0.03, 0.1], [0.04, 0.14], [0.03, 0.17], [0, 0.18]], 0, 0.44, 0, 0x8a1a1a, 1, 8);
        s.box(0.012, 0.16, 0.012, 0, 0.26, 0.03, BRASS, 1).box(0.012, 0.012, 0.03, 0, 0.26, 0.015, BRASS, 0.8); rod(s, [0, 0.04, 0.02], [0, 0.26, 0.03], 0.004, 0.004, STEEL, 1.2, 3);
      });
      k.box(0.16, 0.05, 0.006, 0, 1.0, -0.397, BRASS, 0.95).box(0.11, 0.006, 0.003, 0, 1.032, -0.393, INK).box(0.08, 0.006, 0.003, 0, 1.016, -0.393, INK);
      ico(kg, 0.018, -0.13, 0.7, -0.39, 0xff3a2a, 0.95, 0); ico(k, 0.018, -0.13, 0.76, -0.39, 0x1a4a22, 1, 0); for (const y of [0.7, 0.76]) k.cyl(0.024, 0.024, 0.01, -0.13, y - 0.005, -0.396, BRASS, 0.8, 6);
      // the conduit down the wall, clipped, and a cable looping away
      k.cyl(0.024, 0.024, 0.6, 0.12, 0, -0.43, IRON, 1.6, 6).cyl(0.032, 0.032, 0.03, 0.12, 0.3, -0.43, BRASS, 0.9, 6).cyl(0.036, 0.04, 0.03, 0.12, 0, -0.43, STEEL, 1, 6).box(0.09, 0.03, 0.02, 0.12, 0.45, -0.45, STEEL, 0.9);
      wire(k, [[-0.1, 0.6, -0.42], [-0.12, 0.5, -0.4], [-0.16, 0.44, -0.42], [-0.19, 0.5, -0.44], [-0.2, 0.6, -0.45]], 0.008, 0x2a1a12, 1, 4);
      web(k, [0.2, 1.1, -0.4], [0.03, 1.2, -0.2], [-0.2, 1.1, -0.4]);
    }),

    // ---------- the parlours ----------
    // the chaise longue: a scrolled and buttoned head, a swept back under a mahogany rail, turned legs on casters, a throw over the foot
    drChaise: (def, w, h, place) => piece(`f:chaise:${def.color}`, (k) => {
      const c = def.color;
      for (const x of [-0.86, 0.86]) for (const z of [-0.25, 0.25]) { turn(k, PEG, x, 0.03, z, 0.11, 0.04, MAHOG, 1.2, 6); ico(k, 0.02, x, 0.02, z, BRASS, 1, 0); }
      k.box(1.94, 0.05, 0.66, 0, 0.12, 0, MAHOG, 1.3).box(1.9, 0.13, 0.62, 0, 0.17, 0, c, 0.82); ico(k, 0.035, 0, 0.145, 0.335, GILT, 0.85, 0, 1, 1.6, 0.5);
      for (let i = 0; i < 19; i++) k.box(0.014, 0.014, 0.008, -0.9 + i * 0.1, 0.19, 0.312, BRASS, 1.1);
      soft(k, 1.52, 0.16, 0.58, 0.17, 0.29, 0, c, 1.08, 0.35); for (let i = 0; i < 10; i++) tuft(k, -0.36 + (i % 5) * 0.26, 0.448, i < 5 ? -0.12 : 0.12, c, 0.45, 0.02);
      // the head: a sloped, buttoned rest rolled over at the top, a bolster below it
      k.box(0.36, 0.42, 0.6, -0.76, 0.3, 0, c, 0.9);
      grp(k, -0.5, 0.4, 0, 0, 0, 0.45, (s) => { soft(s, 0.16, 0.52, 0.58, 0, 0, 0, c, 1.1, 0.4); for (let i = 0; i < 6; i++) tuft(s, 0.078, 0.14 + Math.floor(i / 3) * 0.2, (i % 3 - 1) * 0.17, c, 0.45, 0.02); });
      rod(k, [-0.8, 0.84, -0.31], [-0.8, 0.84, 0.31], 0.15, 0.15, c, 1.02, 10);
      for (const sz of [-1, 1]) { rod(k, [-0.8, 0.84, sz * 0.31], [-0.8, 0.84, sz * 0.325], 0.11, 0.11, MAHOG, 1.3, 10); tor(k, 0.07, 0.012, -0.8, 0.84, sz * 0.327, 0, 0, MAHOG, 0.8, 3, 10); ico(k, 0.025, -0.8, 0.84, sz * 0.335, GILT, 0.9, 0); }
      rod(k, [-0.33, 0.52, -0.25], [-0.33, 0.52, 0.25], 0.075, 0.075, c, 0.78, 8); for (const sz of [-1, 1]) { ico(k, 0.022, -0.33, 0.52, sz * 0.26, GOLD, 0.9, 0); k.cyl(0.006, 0.018, 0.06, -0.33, 0.45, sz * 0.275, GOLD, 0.9, 4); }
      // the back, sweeping down from the head
      const sh = new THREE.Shape(); sh.moveTo(-0.9, 0); sh.lineTo(0.5, 0); sh.lineTo(0.5, 0.07); sh.quadraticCurveTo(0.05, 0.1, -0.3, 0.32); sh.lineTo(-0.9, 0.42); sh.closePath();
      const bk = new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: false, curveSegments: 5 }); bk.translate(0, 0.42, -0.31); k.add(bk, c, 1);
      wire(k, [[-0.92, 0.855, -0.26], [-0.3, 0.755, -0.26], [-0.08, 0.63, -0.26], [0.2, 0.535, -0.26], [0.5, 0.5, -0.26]], 0.024, MAHOG, 1.35, 5); ico(k, 0.04, 0.52, 0.49, -0.26, MAHOG, 1.2, 0);
      for (const [x, y] of [[-0.7, 0.66], [-0.45, 0.64], [-0.2, 0.58], [0.05, 0.52]]) tuft(k, x, y, -0.208, c, 0.45, 0.02);
      // a fringed throw across the foot
      k.box(0.36, 0.012, 0.64, 0.62, 0.447, 0, 0xb08a4a, 0.9).box(0.36, 0.2, 0.012, 0.62, 0.26, 0.325, 0xb08a4a, 0.8).box(0.36, 0.12, 0.012, 0.62, 0.34, -0.325, 0xb08a4a, 0.8);
      for (let i = 0; i < 6; i++) k.box(0.03, 0.04, 0.008, 0.47 + i * 0.06, 0.22, 0.327, CREAM, 0.8 + (i % 2) * 0.15); for (const dx of [-0.1, 0.1]) k.box(0.03, 0.012, 0.64, 0.62 + dx, 0.449, 0, CRIMSON, 1.1);
    }, faceOf(place)),

    // a round pouffe: pleated sides between gold cords, a buttoned crown, a fringe, bun feet
    drOttoman: () => piece('f:ottoman', (k) => {
      for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; turn(k, PEG, Math.cos(a) * 0.22, 0, Math.sin(a) * 0.22, 0.09, 0.04, MAHOG, 1.2, 6); }
      const sd = new THREE.CylinderGeometry(0.32, 0.32, 0.27, 32, 1, true), sp = sd.attributes.position;
      for (let i = 0; i < sp.count; i++) { const a = Math.atan2(sp.getZ(i), sp.getX(i)), m = 1 + 0.035 * Math.sin(a * 16); sp.setX(i, sp.getX(i) * m); sp.setZ(i, sp.getZ(i) * m); }
      sd.computeVertexNormals(); sd.translate(0, 0.215, 0); k.add(sd, CRIMSON, 0.9); k.cyl(0.3, 0.3, 0.02, 0, 0.07, 0, 0x1a0406, 1, 12);
      tor(k, 0.328, 0.012, 0, 0.09, 0, PI / 2, 0, GOLD, 0.85, 3, 20); tor(k, 0.328, 0.012, 0, 0.345, 0, PI / 2, 0, GOLD, 0.95, 3, 20);
      lathe(k, [[0.325, 0.34], [0.33, 0.37], [0.3, 0.41], [0.2, 0.435], [0.06, 0.43], [0, 0.42]], 0, 0, 0, CRIMSON, 1.15, 14);
      tuft(k, 0, 0.428, 0, GOLD, 0.9, 0.022); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; tuft(k, Math.cos(a) * 0.19, 0.432, Math.sin(a) * 0.19, GOLD, 0.8, 0.016); rod(k, [Math.cos(a) * 0.03, 0.431, Math.sin(a) * 0.03], [Math.cos(a) * 0.17, 0.437, Math.sin(a) * 0.17], 0.004, 0.004, CRIMSON, 0.6, 3); }
      for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU; k.tilt(0.05, 0.06, 0.008, Math.cos(a) * 0.335, 0.02, Math.sin(a) * 0.335, 0, -a + PI / 2, GOLD, i % 2 ? 0.7 : 0.9); }
    }),

    // a tripod wine table with a silver gallery: a black vase of dried stems on it, or the box of fish food
    drSideTable: (def, w, h, place) => { const v = vOf(place, 2); return piece(`f:sidetable:${v}`, (k) => {
      k.cyl(0.32, 0.32, 0.028, 0, 0.666, 0, MAHOG, 1.25, 14).cyl(0.29, 0.26, 0.016, 0, 0.65, 0, MAHOG, 0.85, 14).cyl(0.1, 0.06, 0.03, 0, 0.62, 0, MAHOG, 1, 8);
      tor(k, 0.318, 0.01, 0, 0.716, 0, PI / 2, 0, SILVER, 1, 3, 14); for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; k.cyl(0.005, 0.005, 0.03, Math.cos(a) * 0.318, 0.69, Math.sin(a) * 0.318, SILVER, 0.85, 4); }
      turn(k, VASE, 0, 0.14, 0, 0.48, 0.075, MAHOG, 1.1, 8); k.cyl(0.06, 0.07, 0.08, 0, 0.1, 0, MAHOG, 0.9, 6);
      for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.3, c = Math.cos(a), s = Math.sin(a); rod(k, [c * 0.04, 0.17, s * 0.04], [c * 0.17, 0.1, s * 0.17], 0.032, 0.026, MAHOG, 1.15, 5); rod(k, [c * 0.17, 0.1, s * 0.17], [c * 0.29, 0.03, s * 0.29], 0.026, 0.018, MAHOG, 1, 5); ico(k, 0.028, c * 0.3, 0.02, s * 0.3, MAHOG, 1.3, 0, 0.6); }
      k.cyl(0.2, 0.2, 0.004, 0, 0.694, 0, CREAM, 0.95, 12);
      if (v) { // the box of fish food, its lid ajar, flakes spilt beside a scoop
        k.box(0.24, 0.13, 0.18, 0.05, 0.698, 0, 0x8a6a3a, 0.9).box(0.15, 0.07, 0.004, 0.05, 0.73, 0.091, CREAM, 0.95).box(0.1, 0.012, 0.005, 0.05, 0.775, 0.092, 0x2a4a8a).box(0.07, 0.008, 0.005, 0.05, 0.75, 0.092, INK);
        k.tilt(0.25, 0.012, 0.19, 0.05, 0.83, -0.02, 0.35, 0, 0x8a6a3a, 1.1); for (let i = 0; i < 7; i++) k.box(0.012, 0.004, 0.012, -0.16 + hash(i, 2) * 0.1, 0.698, 0.02 + hash(i, 3) * 0.14, i % 2 ? 0xc87a2a : 0xa04a1a);
        k.cyl(0.02, 0.016, 0.02, -0.15, 0.698, -0.08, BRASS, 1, 6); rod(k, [-0.15, 0.71, -0.08], [-0.2, 0.715, 0.0], 0.005, 0.005, BRASS, 0.9, 4);
      } else { // a black vase of dried stems and seed heads
        lathe(k, [[0.045, 0], [0.085, 0.04], [0.1, 0.12], [0.06, 0.2], [0.04, 0.24], [0.06, 0.265]], 0, 0.698, 0, 0x16161a, 1.4, 8); tor(k, 0.096, 0.006, 0, 0.82, 0, PI / 2, 0, GOLD, 0.8, 3, 10);
        for (let i = 0; i < 7; i++) { const a = i * 2.4, l = 0.1 + hash(i, 2) * 0.1, tx = Math.cos(a) * l, tz = Math.sin(a) * l, ty = 1.1 + hash(i, 3) * 0.13; rod(k, [0, 0.95, 0], [tx, ty, tz], 0.005, 0.003, 0x6a5a3a, 0.8 + hash(i) * 0.4, 3); ico(k, 0.016, tx, ty, tz, i % 2 ? 0x8a6a3a : 0x5a3a1a, 1, 0, 1.6); }
        leaf(k, 0, 0.95, 0, 0.26, 0.05, 0.7, 0.25, 1, 0x6a5a2a, 0.9, 3); leaf(k, 0, 0.95, 0, 0.22, 0.05, 0.9, 0.3, 4, 0x5a4a1e, 0.9, 3);
      }
    }); },

    // the display cabinet: a panelled cupboard under glazed doors, shelves of decanters, jars and curios, a dentilled cornice and an arched pediment
    drCabinet: (def, w, h, place) => piece('f:cabinet', (k, kg, tk, gl) => {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) turn(k, PEG, sx * 0.4, 0, sz * 0.18, 0.06, 0.04, MAHOG, 1.1, 6);
      k.box(0.92, 0.05, 0.47, 0, 0.05, 0, MAHOG, 0.8).box(0.9, 0.4, 0.45, 0, 0.1, 0, MAHOG, 1).box(0.94, 0.03, 0.48, 0, 0.5, 0, MAHOG, 1.3);
      for (const sx of [-1, 1]) { panel(k, sx * 0.215, 0.12, 0.226, 0.41, 0.36); knob(k, sx * 0.04, 0.32, 0.232); k.box(0.02, 0.06, 0.02, sx * 0.43, 0.2, 0.226, BRASS, 0.9).box(0.02, 0.06, 0.02, sx * 0.43, 0.38, 0.226, BRASS, 0.9); }
      keyhole(k, 0.04, 0.27, 0.236);
      // the glazed upper case, lined with dark velvet
      k.box(0.9, 1.27, 0.03, 0, 0.53, -0.21, MAHOG, 0.8).box(0.8, 1.22, 0.005, 0, 0.55, -0.192, 0x3a0a10, 1);
      for (const sx of [-1, 1]) k.box(0.05, 1.27, 0.45, sx * 0.425, 0.53, 0, MAHOG, 1).box(0.012, 1.1, 0.3, sx * 0.452, 0.62, 0, WOOD, 1.25);
      for (const y of [0.94, 1.36]) k.box(0.8, 0.02, 0.38, 0, y, 0, WOOD, 1.2);
      for (const x of [-0.4, 0.4]) k.box(0.05, 1.27, 0.03, x, 0.53, 0.215, MAHOG, 1.15); k.box(0.04, 1.27, 0.03, 0, 0.53, 0.215, MAHOG, 1.15);
      for (const y of [0.53, 1.75]) k.box(0.9, 0.05, 0.03, 0, y, 0.215, MAHOG, 1.15); for (const y of [0.94, 1.36]) k.box(0.8, 0.016, 0.02, 0, y, 0.218, MAHOG, 1.3);
      for (const sx of [-1, 1]) { knob(k, sx * 0.045, 1.15, 0.23); for (const y of [0.7, 1.55]) k.box(0.02, 0.07, 0.02, sx * 0.43, y, 0.226, BRASS, 0.9); const a = archGeo(0.36, 0.1, 0.01, 0.016); a.rotateZ(PI); a.translate(sx * 0.2, 1.75, 0.218); k.add(a, MAHOG, 1.3); }
      gl.box(0.8, 1.25, 0.01, 0, 0.52, 0.2, 0x9ab8c8);
      // what it holds
      decanter(k, -0.26, 0.58, 0.02, 0.26, 0.075); decanter(k, -0.06, 0.58, -0.04, 0.22, 0.07, 0x2a6a3a);
      for (const x of [0.14, 0.28]) lathe(k, [[0.03, 0], [0.008, 0.02], [0.008, 0.07], [0.03, 0.1], [0.036, 0.15]], x, 0.58, 0.03, SILVER, 1, 6);
      [0xe0e0e8, 0x8ab0c8, GOLD].forEach((c, i) => bottle(k, -0.28 + i * 0.15, 0.96, -0.02 + (i % 2) * 0.06, 0.2 - i * 0.03, 0.05, c, 0.9, i === 1 ? 0x5a3a1a : GLASSY));
      grp(k, 0.24, 1.035, 0.02, -0.3, 0, 0, (s) => skull(s, 0.065)); k.box(0.2, 0.012, 0.16, 0.24, 0.96, 0.02, 0x4a0a14);
      turn(k, STICK, -0.24, 1.38, 0, 0.07, 0.05, BRASS, 1, 6); ico(k, 0.075, -0.24, 1.51, 0, 0x8ab0c8, 1.1, 1); ico(kg, 0.03, -0.24, 1.51, 0, 0xc8a0ff, 0.8, 0);
      tome(k, 0.2, 1.38, 0, 0.26, 0.2, 0.05, BOOKS[0], 0.2); tome(k, 0.2, 1.43, 0, 0.22, 0.17, 0.04, BOOKS[5], -0.2); turn(k, STICK, 0.02, 1.38, 0.06, 0.16, 0.04, SILVER, 1, 6);
      // cornice, dentils and the pediment with its finials
      k.box(0.94, 0.05, 0.48, 0, 1.8, 0, MAHOG, 1).box(0.98, 0.04, 0.51, 0, 1.88, 0, MAHOG, 1.3); for (let i = 0; i < 13; i++) k.box(0.035, 0.03, 0.03, -0.42 + i * 0.07, 1.85, 0.235, MAHOG, 1.6);
      const a = archGeo(0.9, 0.2, 0.02, 0.05); a.translate(0, 1.92, 0.1); k.add(a, MAHOG, 1.2); const a2 = archGeo(0.66, 0.13, 0.02, 0.02); a2.translate(0, 1.94, 0.13); k.add(a2, WOOD, 1.3);
      ico(k, 0.032, 0, 2.135, 0.1, GILT, 0.9, 0, 1.2); for (const sx of [-1, 1]) turn(k, FINIAL, sx * 0.43, 1.92, 0.1, 0.1, 0.035, MAHOG, 1.3, 6);
    }, faceOf(place)),

    // a brass cocktail table with a black top and a gallery: a shaker, a bottle, glasses, a cigar left burning
    drCocktail: () => piece('f:cocktail', (k, kg) => {
      lathe(k, [[0.18, 0], [0.175, 0.02], [0.06, 0.045], [0.03, 0.08], [0.02, 0.1], [0.02, 0.3], [0.04, 0.33], [0.02, 0.36], [0.02, 0.56], [0.05, 0.61], [0.2, 0.655]], 0, 0.02, 0, BRASS, 1, 8);
      for (let i = 0; i < 3; i++) { const a = i * 2.094; ico(k, 0.03, Math.cos(a) * 0.15, 0.022, Math.sin(a) * 0.15, BRASS, 1.2, 0, 0.8); }
      k.cyl(0.28, 0.28, 0.025, 0, 0.67, 0, INK, 1.2, 14); tor(k, 0.28, 0.011, 0, 0.682, 0, PI / 2, 0, BRASS, 1.1, 3, 14); tor(k, 0.275, 0.008, 0, 0.735, 0, PI / 2, 0, BRASS, 1.2, 3, 14);
      for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; k.cyl(0.006, 0.006, 0.045, Math.cos(a) * 0.275, 0.69, Math.sin(a) * 0.275, BRASS, 0.9, 4); }
      // a cocktail glass with its olive, a tumbler, the shaker and a bottle
      k.cyl(0.028, 0.03, 0.004, 0.09, 0.695, 0.06, GLASSY, 1, 6).cyl(0.004, 0.004, 0.06, 0.09, 0.699, 0.06, GLASSY, 1, 4); lathe(k, [[0.004, 0.759], [0.05, 0.82]], 0.09, 0, 0.06, GLASSY, 0.9, 8);
      k.cyl(0.046, 0.046, 0.003, 0.09, 0.815, 0.06, 0xc83a5a, 1, 8); ico(k, 0.012, 0.1, 0.822, 0.06, 0x5a7a2a, 1, 0); rod(k, [0.1, 0.822, 0.06], [0.14, 0.85, 0.08], 0.002, 0.002, CREAM, 1, 3);
      k.cyl(0.03, 0.026, 0.03, -0.02, 0.695, 0.15, 0x9a5a1a, 0.95, 6).cyl(0.032, 0.03, 0.04, -0.02, 0.725, 0.15, GLASSY, 0.95, 6);
      lathe(k, [[0.035, 0], [0.042, 0.09], [0.03, 0.12], [0.02, 0.135], [0.022, 0.17], [0, 0.175]], -0.12, 0.695, -0.04, SILVER, 1, 8);
      bottle(k, 0.06, 0.695, -0.13, 0.24, 0.04, 0x16321e, 1, 0x5a3a1a); k.box(0.05, 0.05, 0.004, 0.06, 0.74, -0.09, CREAM, 0.95);
      // the ashtray and cigar
      k.cyl(0.05, 0.04, 0.016, -0.13, 0.695, 0.1, 0x3a3a40, 1, 8); rod(k, [-0.16, 0.716, 0.08], [-0.08, 0.72, 0.13], 0.008, 0.008, 0x4a2a14, 1, 5); ico(kg, 0.009, -0.165, 0.716, 0.077, 0xff6a2a, 1, 0); k.box(0.014, 0.004, 0.014, 0.17, 0.695, -0.02, 0xe0c84a);
    }),

    // ---------- the washroom ----------
    // a pedestal wash basin: fluted column, brass cross-head taps, plug and chain, soap, a towel; over it tiles and a cracked gilt glass
    drBasin: (def, w, h, place) => piece('f:basin', (k, kg, tk) => {
      const PORC = 0xd8d8d0;
      lathe(k, [[0.2, 0], [0.2, 0.04], [0.15, 0.08], [0.115, 0.14], [0.105, 0.52], [0.13, 0.66], [0.17, 0.73], [0.15, 0.76]], 0, 0, -0.1, PORC, 0.82, 10);
      for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU + 0.3; k.tilt(0.022, 0.36, 0.01, Math.cos(a) * 0.108, 0.15, -0.1 + Math.sin(a) * 0.108, 0, -a + PI / 2, PORC, 0.6); }
      lathe(k, [[0.15, 0.76], [0.3, 0.8], [0.365, 0.9], [0.37, 0.93]], 0, 0, -0.1, PORC, 0.92, 14); lathe(k, [[0.345, 0.93], [0.3, 0.87], [0.12, 0.83], [0.02, 0.825]], 0, 0, -0.1, PORC, 1.05, 14);
      tor(k, 0.358, 0.016, 0, 0.93, -0.1, PI / 2, 0, PORC, 1.1, 4, 14); k.cyl(0.275, 0.275, 0.004, 0, 0.868, -0.1, 0x3a5a6a, 1, 14).cyl(0.025, 0.025, 0.004, 0, 0.83, -0.1, BRASS, 1, 6);
      k.box(0.56, 0.05, 0.14, 0, 0.895, -0.39, PORC, 1);
      // the taps and their supply pipes, the plug on its chain, soap in a dish, a shaving mug and brush
      for (const sx of [-1, 1]) {
        const x = sx * 0.13; k.cyl(0.018, 0.022, 0.07, x, 0.945, -0.38, BRASS, 1, 6).cyl(0.012, 0.012, 0.03, x, 1.015, -0.38, BRASS, 0.85, 5); wire(k, [[x, 0.99, -0.38], [x, 1.0, -0.29], [x, 0.97, -0.265]], 0.013, BRASS, 1.1, 5);
        k.box(0.07, 0.012, 0.012, x, 1.04, -0.38, BRASS, 1.15).box(0.012, 0.012, 0.07, x, 1.04, -0.38, BRASS, 1.15); ico(k, 0.012, x, 1.058, -0.38, sx < 0 ? 0xa01818 : 0x2a4a8a, 1.1, 0);
        k.cyl(0.011, 0.011, 0.9, x, 0, -0.43, COPPER, 0.9, 5).cyl(0.016, 0.016, 0.02, x, 0.4, -0.43, BRASS, 1, 5);
      }
      for (let i = 0; i < 6; i++) ico(k, 0.006, 0.02 + i * 0.012, 0.95 - Math.sin((i / 5) * PI) * 0.012 + i * 0.002, -0.33 + i * 0.012, BRASS, 1.1, 0); k.cyl(0.022, 0.018, 0.016, 0.09, 0.945, -0.27, INK, 1.3, 6);
      k.box(0.1, 0.012, 0.07, 0, 0.945, -0.4, SILVER, 0.9); ico(k, 0.03, 0, 0.967, -0.4, 0xe0a8b8, 1, 0, 0.5, 1.3);
      k.cyl(0.035, 0.03, 0.06, -0.23, 0.945, -0.4, CREAM, 1, 8).cyl(0.036, 0.036, 0.01, -0.23, 0.975, -0.4, 0x2a4a8a, 1, 8); rod(k, [-0.23, 0.99, -0.4], [-0.2, 1.06, -0.39], 0.008, 0.01, 0x1a1a1a, 1.4, 4); ico(k, 0.018, -0.195, 1.075, -0.388, 0x8a7a5a, 1, 0, 1.3);
      grp(k, 0, 0, -0.1, 0.7, 0, 0, (s) => { s.box(0.2, 0.014, 0.1, 0, 0.94, 0.33, CREAM, 1).box(0.2, 0.3, 0.014, 0, 0.65, 0.382, CREAM, 0.92).box(0.2, 0.025, 0.016, 0, 0.7, 0.382, 0x8a2a2a, 1).box(0.2, 0.012, 0.016, 0, 0.74, 0.382, 0x8a2a2a, 1); for (let i = 0; i < 5; i++) s.box(0.02, 0.03, 0.01, -0.08 + i * 0.04, 0.62, 0.382, CREAM, 0.8); });
      // the tiled splashback and the looking glass, cracked across
      tk.box('tiles', 0.7, 0.32, 0.02, 0, 0.93, -0.475, 0.35); k.box(0.72, 0.025, 0.035, 0, 1.25, -0.47, PORC, 0.9);
      k.box(0.6, 0.62, 0.02, 0, 1.28, -0.475, 0x1a120c).box(0.5, 0.52, 0.012, 0, 1.33, -0.462, 0x8a9aa8, 0.85);
      for (const sx of [-1, 1]) k.box(0.055, 0.62, 0.04, sx * 0.275, 1.28, -0.465, GILT, 0.8).box(0.012, 0.52, 0.03, sx * 0.246, 1.33, -0.455, GILT, 1.05); for (const y of [1.28, 1.845]) k.box(0.6, 0.055, 0.04, 0, y, -0.465, GILT, 0.9);
      for (const [sx, y] of [[-1, 1.3], [1, 1.3], [-1, 1.87], [1, 1.87]]) ico(k, 0.03, sx * 0.275, y, -0.44, GILT, 1, 0, 1, 1, 0.6);
      for (const [l, rz, dx] of [[0.3, 0.5, 0], [0.24, -0.9, 0], [0.2, 2.2, 0], [0.14, -2.4, 0], [0.1, 1.3, 0.05]]) grp(k, 0.05 + dx, 1.56, -0.454, 0, 0, rz, (s) => s.box(0.008, l, 0.003, 0, 0, 0, 0x16161a));
      k.box(0.14, 0.1, 0.003, -0.16, 1.34, -0.455, 0x5a6a70, 0.9).box(0.08, 0.06, 0.003, 0.19, 1.76, -0.455, 0x5a6a70, 0.9);
    }, faceOf(place)),

    // a three-fold dressing screen: mahogany frames with arched crests, damask panels painted with a blossoming branch, brass hinges, a shawl thrown over
    drScreen: (def, w, h, place) => piece('f:screen', (k, kg, tk) => {
      for (let i = 0; i < 3; i++) {
        const x = (i - 1) * 0.58, z = (i % 2) * 0.12, ry = i % 2 ? 0.3 : -0.3;
        tk.geo(at(planarUV(bx(0.5, 0.94, 0.014, 0, 0.56, 0), 0.7), x, 0, z, ry), 'green');
        grp(k, x, 0, z, ry, 0, 0, (s) => {
          for (const sx of [-1, 1]) s.box(0.05, 1.5, 0.04, sx * 0.275, 0.06, 0, MAHOG, 1.15).box(0.07, 0.06, 0.06, sx * 0.275, 0, 0, MAHOG, 0.8).box(0.012, 0.94, 0.026, sx * 0.247, 0.56, 0, GOLD, 0.75);
          s.box(0.5, 0.07, 0.034, 0, 0.1, 0, MAHOG, 1.1).box(0.5, 0.05, 0.034, 0, 0.52, 0, MAHOG, 1.1).box(0.5, 0.06, 0.034, 0, 1.5, 0, MAHOG, 1.1).box(0.5, 0.36, 0.016, 0, 0.17, 0, WOOD, 0.95).box(0.4, 0.26, 0.03, 0, 0.22, 0, WOOD, 1.3).box(0.3, 0.16, 0.038, 0, 0.27, 0, WOOD, 1.05);
          const cr = archGeo(0.6, 0.14, 0.02, 0.04); cr.translate(0, 1.56, 0); s.add(cr, MAHOG, 1.3); ico(s, 0.022, 0, 1.6, 0.022, GILT, 0.9, 0); ico(s, 0.022, 0, 1.6, -0.022, GILT, 0.9, 0);
          // the painting: a branch climbing across the leaves of the screen, blossom on it, a gilt moon on the middle leaf
          let p = [-0.24, 0.62 + i * 0.22, 0.011];
          for (let j = 0; j < 5; j++) {
            const q = [-0.24 + (j + 1) * 0.096, p[1] + 0.05 + hash(i, j) * 0.09 - (j === 2 ? 0.08 : 0), 0.011]; rod(s, p, q, 0.009, 0.008, 0x1a100a, 1, 3);
            if (j % 2 === 0) { const t = [q[0] - 0.03 + hash(j, i) * 0.06, q[1] + 0.1 + hash(j, i + 3) * 0.08, 0.011]; rod(s, q, t, 0.006, 0.004, 0x1a100a, 1, 3); ico(s, 0.018, t[0], t[1], 0.012, 0xe8c8d0, 1, 0, 1, 1, 0.3); ico(s, 0.014, t[0] + 0.03, t[1] - 0.02, 0.012, 0xd88aa0, 1, 0, 1, 1, 0.3); }
            ico(s, 0.016, q[0], q[1] + 0.02, 0.012, j % 2 ? 0xe8c8d0 : 0xd88aa0, 1, 0, 1, 1, 0.3); p = q;
          }
          if (i === 1) { const m = new THREE.CylinderGeometry(0.07, 0.07, 0.004, 12); m.rotateX(PI / 2); m.translate(0.1, 1.3, 0.009); s.add(m, GILT, 0.95); }
          if (i === 2) { s.box(0.26, 0.02, 0.09, 0.08, 1.6, 0, CRIMSON, 1.1).box(0.26, 0.5, 0.012, 0.08, 1.11, 0.034, CRIMSON, 1).box(0.26, 0.3, 0.012, 0.08, 1.31, -0.034, CRIMSON, 0.85).box(0.26, 0.02, 0.014, 0.08, 1.14, 0.035, GOLD, 0.8); for (let j = 0; j < 6; j++) s.box(0.02, 0.04, 0.008, -0.03 + j * 0.044, 1.07, 0.034, GOLD, 0.7 + (j % 2) * 0.2); }
        });
        if (i < 2) for (const y of [0.3, 0.85, 1.4]) k.box(0.03, 0.08, 0.03, (i - 0.5) * 0.58, y, 0.06, BRASS, 0.9);
      }
    }, faceOf(place)),

    // the close stool: a panelled mahogany box with a porcelain pan, its lid thrown back, arms, a brass pull and squares of paper on a nail
    drCommode: (def, w, h, place) => piece('f:commode', (k) => {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) turn(k, PEG, sx * 0.26, 0, sz * 0.23, 0.05, 0.035, MAHOG, 1.1, 6);
      k.box(0.62, 0.04, 0.57, 0, 0.04, 0, MAHOG, 0.8).box(0.6, 0.36, 0.55, 0, 0.08, 0, MAHOG, 1).box(0.62, 0.03, 0.57, 0, 0.44, 0, WOOD, 1.25);
      panel(k, 0, 0.1, 0.276, 0.52, 0.32); for (const sx of [-1, 1]) k.box(0.012, 0.3, 0.44, sx * 0.301, 0.11, 0, WOOD, 1.2).box(0.012, 0.2, 0.34, sx * 0.308, 0.16, 0, WOOD, 1.4);
      tor(k, 0.15, 0.022, 0, 0.475, 0.06, PI / 2, 0, CREAM, 1.05, 4, 14); lathe(k, [[0.14, 0.47], [0.11, 0.4], [0.02, 0.37]], 0, 0, 0.06, CREAM, 0.85, 12); tor(k, 0.125, 0.006, 0, 0.44, 0.06, PI / 2, 0, 0x2a4a8a, 1, 3, 12);
      k.cyl(0.03, 0.03, 0.008, 0.24, 0.47, 0.18, BRASS, 0.8, 6).cyl(0.006, 0.006, 0.04, 0.24, 0.478, 0.18, BRASS, 1, 4); ico(k, 0.016, 0.24, 0.525, 0.18, BRASS, 1.2, 0);
      // the back, and the lid leaning against it
      k.box(0.6, 0.52, 0.06, 0, 0.45, -0.25, MAHOG, 1).box(0.64, 0.03, 0.09, 0, 0.97, -0.25, MAHOG, 1.3); panel(k, 0, 0.55, -0.218, 0.5, 0.38);
      grp(k, 0, 0.475, -0.19, 0, -0.13, 0, (s) => { s.box(0.52, 0.46, 0.024, 0, 0, 0, WOOD, 1.3).box(0.42, 0.36, 0.006, 0, 0.05, 0.014, WOOD, 1); tor(s, 0.15, 0.012, 0, 0.23, 0.016, 0, 0, WOOD, 0.8, 3, 12); for (const sx of [-1, 1]) s.box(0.06, 0.03, 0.03, sx * 0.16, 0, 0.005, BRASS, 0.9); });
      for (const sx of [-1, 1]) { k.box(0.04, 0.03, 0.42, sx * 0.29, 0.64, -0.02, MAHOG, 1.3); turn(k, PEG, sx * 0.29, 0.47, 0.16, 0.17, 0.022, MAHOG, 1.15, 6); ico(k, 0.026, sx * 0.29, 0.655, 0.2, MAHOG, 1.4, 0); }
      for (let i = 0; i < 3; i++) k.tilt(0.012 - i * 0.002, 0.14, 0.11, -0.318 - i * 0.004, 0.2, 0.1, 0, 0, PAPER, 0.85 + i * 0.07); ico(k, 0.008, -0.33, 0.325, 0.1, IRON, 2, 0);
    }, faceOf(place)),

    // @@MORE@@
  };
}
