// Finer versions of some Draynor pieces: see the end of draynor.js.
// The hall, the lights, the dining room and the kitchen: stairs, arches, chandeliers, clocks, bookcases, the banquet
// table, the fireplace, the range and the pantry. Each builder keeps the footprint and facing of the plainer one.
export default function fine(K, base) {
  const { THREE, piece, hash, vOf, faceOf, archGeo, archShape, planarUV, H } = K;
  const { MAHOG, WOOD, OAKL, GOLD, BRASS, IRON, CRIMSON, MARBLE, BLACKM, COPPER, STONE, HONEY, BONE, CREAM, FLAME, BLUEFIRE, ARC, BOOKS } = K.C;
  const PI = Math.PI, SILVER = 0xc8c8d0, WEB = 0xb8b8b0, CRYSTAL = 0xc8e0ff, EMBER = 0xff5a1a;
  void base;

  // ---------- small parts ----------
  const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
  const UP = new THREE.Vector3(0, 1, 0);
  const lay = (g, a, b) => { const A = V(a), B = V(b), d = B.clone().sub(A); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize())); g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); return g; };
  const span = (a, b) => V(a).distanceTo(V(b));
  /** a round bar from a to b */
  const rod = (k, a, b, r, hex, sh = 1, seg = 4, r2 = r) => k.add(lay(new THREE.CylinderGeometry(r2, r, span(a, b), seg), a, b), hex, sh);
  /** a square bar from a to b */
  const beam = (k, a, b, w, d, hex, sh = 1) => k.add(lay(new THREE.BoxGeometry(w, span(a, b), d), a, b), hex, sh);
  /** bars through a run of points: scrolls, cabriole legs, chains */
  const run = (k, pts, r, hex, sh = 1, seg = 4) => { for (let i = 1; i < pts.length; i++) rod(k, pts[i - 1], pts[i], r, hex, sh, seg); return k; };
  /** a turned profile: [radius, height] pairs from the foot up */
  const lathe = (k, pts, x, y, z, hex, sh = 1, seg = 8) => { const g = new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(Math.max(r, 0.0005), h)), seg); g.translate(x, y, z); return k.add(g, hex, sh); };
  const ico = (k, r, x, y, z, hex, sh = 1, d = 0, sx = 1, sy = 1, sz = 1) => { const g = new THREE.IcosahedronGeometry(r, d); g.scale(sx, sy, sz); g.translate(x, y, z); return k.add(g, hex, sh); };
  /** a cut crystal drop */
  const gem = (k, r, x, y, z, hex = CRYSTAL, sh = 1, sy = 1.7) => { const g = new THREE.OctahedronGeometry(r, 0); g.scale(1, sy, 1); g.translate(x, y, z); return k.add(g, hex, sh); };
  const torus = (k, r, t, x, y, z, hex, sh = 1, rx = PI / 2, ry = 0, n = 16, m = 4, arc = PI * 2) => { const g = new THREE.TorusGeometry(r, t, m, n, arc); g.rotateX(rx); g.rotateY(ry); g.translate(x, y, z); return k.add(g, hex, sh); };
  /** a disc standing on a wall face, looking +z */
  const disc = (k, r, t, x, y, z, hex, sh = 1, seg = 10, sx = 1, sy = 1) => { const g = new THREE.CylinderGeometry(r, r, t, seg); g.rotateX(PI / 2); g.scale(sx, sy, 1); g.translate(x, y, z); return k.add(g, hex, sh); };
  /** a bar lying along x */
  const barX = (k, r, len, x, y, z, hex, sh = 1, seg = 6) => { const g = new THREE.CylinderGeometry(r, r, len, seg); g.rotateZ(PI / 2); g.translate(x, y, z); return k.add(g, hex, sh); };
  const fl = (kg, x, y, z, s = 1, col = FLAME) => { kg.cone(0.03 * s, 0.11 * s, x, y, z, col, 1, 5); ico(kg, 0.022 * s, x, y + 0.03 * s, z, 0xfff0c0); };
  /** a candle with runs of wax down it */
  const cdl = (k, kg, x, y, z, h = 0.12, r = 0.018, lit = true) => {
    k.cyl(r, r * 1.1, h, x, y, z, CREAM, 1, 6).box(r * 0.7, h * 0.45, r * 0.7, x + r * 0.9, y + h * 0.5, z + r * 0.2, CREAM, 0.9).box(r * 0.6, h * 0.25, r * 0.6, x - r * 0.5, y + h * 0.7, z - r * 0.85, CREAM, 0.86);
    k.box(0.004, 0.015, 0.004, x, y + h, z, 0x101010);
    if (lit) fl(kg, x, y + h + 0.008, z, 0.7);
  };
  /** a raised and fielded panel on a face looking +z */
  const panel = (k, w, h, x, y, z, hex, sh = 1.1) => k.box(w, h, 0.012, x, y, z, hex, sh * 0.62).box(w - 0.07, h - 0.07, 0.014, x, y + 0.035, z + 0.008, hex, sh).box(w - 0.15, h - 0.15, 0.012, x, y + 0.075, z + 0.018, hex, sh * 1.12);
  /** a turned baluster h high standing at y */
  const BAL = [[0.9, 0], [0.9, 0.05], [0.5, 0.09], [0.95, 0.24], [1, 0.34], [0.55, 0.5], [0.42, 0.72], [0.68, 0.8], [0.5, 0.88], [0.8, 0.95], [0.8, 1]];
  const baluster = (k, x, y, z, h, r, hex, sh = 1, seg = 6) => lathe(k, BAL.map(([a, b]) => [a * r, b * h]), x, y, z, hex, sh, seg);
  /** a turned table leg h high */
  const LEG = [[0.55, 0], [0.75, 0.03], [0.5, 0.08], [0.62, 0.14], [1, 0.3], [0.95, 0.4], [0.5, 0.62], [0.45, 0.76], [0.8, 0.8], [0.8, 0.83], [0.55, 0.86]];
  const leg = (k, x, y, z, h, r, hex, sh = 1, seg = 6, sq = 0.17) => { lathe(k, LEG.map(([a, b]) => [a * r, b * h]), x, y, z, hex, sh, seg); return k.box(r * 1.7, h * sq, r * 1.7, x, y + h * (1 - sq), z, hex, sh * 0.95); };
  /** a ball-and-acorn finial */
  const finial = (k, x, y, z, s, hex, sh = 1, seg = 6) => lathe(k, [[0.5, 0], [0.5, 0.15], [0.25, 0.25], [0.7, 0.5], [1, 0.9], [0.8, 1.3], [0.3, 1.6], [0.12, 1.8], [0, 2]].map(([a, b]) => [a * s, b * s]), x, y, z, hex, sh, seg);
  /** a cobweb: a fan of threads from a corner, with cross threads */
  const web = (k, o, a, b, n = 4) => {
    const O = V(o), A = V(a), B = V(b), P = [];
    for (let i = 0; i <= n; i++) { const p = A.clone().lerp(B, i / n); P.push(p); beam(k, o, [p.x, p.y, p.z], 0.004, 0.004, WEB, 0.8); }
    for (const t of [0.45, 0.75]) for (let i = 1; i <= n; i++) { const p = O.clone().lerp(P[i - 1], t), q = O.clone().lerp(P[i], t); beam(k, [p.x, p.y, p.z], [q.x, q.y, q.z], 0.004, 0.004, WEB, 0.75); }
    return k;
  };
  /** a wall of an open gothic arch, as a ring to extrude */
  const archRing = (wo, ho, so, wi, hi, si, depth) => {
    const s = archShape(wo, ho, so), hole = new THREE.Path();
    hole.moveTo(-wi / 2, 0); hole.lineTo(-wi / 2, si); hole.quadraticCurveTo(-wi / 2, hi, 0, hi); hole.quadraticCurveTo(wi / 2, hi, wi / 2, si); hole.lineTo(wi / 2, 0); s.holes.push(hole);
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 8 }); g.translate(0, 0, -depth / 2); return g;
  };
  /** a newel post: panelled, capped and crowned */
  const newel = (k, x, y, z, h = 1.0, s = 0.16) => {
    k.box(s + 0.05, 0.1, s + 0.05, x, y, z, MAHOG, 0.8).box(s, h - 0.1, s, x, y + 0.1, z, MAHOG, 1.05).box(s + 0.06, 0.035, s + 0.06, x, y + h - 0.14, z, WOOD, 1.2).box(s + 0.03, 0.05, s + 0.03, x, y + h - 0.03, z, WOOD, 1.3).box(s + 0.09, 0.03, s + 0.09, x, y + h, z, MAHOG, 1.2);
    for (const [dx, dz, w, d] of [[0, 1, s - 0.06, 0.012], [0, -1, s - 0.06, 0.012], [1, 0, 0.012, s - 0.06], [-1, 0, 0.012, s - 0.06]]) k.box(w, h - 0.44, d, x + dx * (s / 2 + 0.002), y + 0.18, z + dz * (s / 2 + 0.002), WOOD, 1.25);
    finial(k, x, y + h + 0.03, z, 0.075, GOLD, 0.95);
  };

  return {
    // ---------- the hall ----------
    // the stairs between the floors (and the broken stair whose steps float in violet mist)
    drStair: (def, w, h, place) => {
      const skin = (place && place.skin) || 'up', f = faceOf(place);
      return piece(`f:stair:${skin}`, (k, kg, tk) => {
        if (skin === 'up' || skin === 'broken') {
          const bk = skin === 'broken';
          for (let i = 0; i < 9; i++) {
            const y = i * 0.22, z = 1.3 - i * 0.3, broken = bk && i > 4;
            const lift = broken ? (i - 4) * 0.18 : 0, sx = broken ? (hash(i, 9) - 0.5) * 0.4 : 0, wd = 2.6 - (broken ? hash(i) * 0.6 : 0);
            tk.box(bk ? 'flag' : 'timber', wd, 0.18, 0.3, sx, y + lift, z, 1.2);
            if (!bk) {
              // tread with a rounded nosing, a carpet runner held by a brass rod
              k.box(2.7, 0.04, 0.36, 0, y + 0.18, z + 0.02, MAHOG, 1.1).box(2.7, 0.022, 0.02, 0, y + 0.158, z + 0.16, MAHOG, 0.7);
              k.box(1.3, 0.012, 0.35, 0, y + 0.22, z + 0.02, CRIMSON, 1).box(1.3, 0.16, 0.012, 0, y, z + 0.152, CRIMSON, 0.75);
              for (const s of [-1, 1]) k.box(0.05, 0.014, 0.352, s * 0.6, y + 0.22, z + 0.02, GOLD, 0.8).box(0.05, 0.16, 0.014, s * 0.6, y, z + 0.152, GOLD, 0.6);
              barX(k, 0.012, 1.5, 0, y + 0.243, z - 0.135, BRASS, 1.2, 5);
              for (const s of [-1, 1]) { ico(k, 0.02, s * 0.76, y + 0.243, z - 0.135, BRASS, 1.3); baluster(k, s * 1.35, y + 0.22, z, 0.5, 0.04, MAHOG, 1.15); }
            } else {
              // worn stone: a chipped lip, rubble, and stumps where the rail stood
              k.box(wd * 0.5, 0.03, 0.05, sx - wd * 0.2, y + lift + 0.18, z + 0.14, STONE, 0.9).box(wd * 0.3, 0.03, 0.05, sx + wd * 0.28, y + lift + 0.18, z + 0.13, STONE, 0.75);
              if (broken) { ico(kg, 0.06, sx + 0.9, y + lift - 0.05, z, ARC, 0.9, 1); ico(kg, 0.04, sx - 0.7, y + lift - 0.08, z + 0.05, ARC, 0.7); ico(k, 0.07, sx - wd / 2 - 0.1, y + lift - 0.12, z + 0.1, STONE, 0.8); ico(k, 0.045, sx + wd / 2 + 0.12, y + lift + 0.25, z - 0.05, STONE, 0.7); } else { ico(k, 0.05 + hash(i, 3) * 0.03, (hash(i, 5) - 0.5) * 2, y + 0.21, z + 0.02, STONE, 0.8); k.box(0.12, 0.03, 0.09, (hash(i, 6) - 0.5) * 1.8, y + 0.18, z, STONE, 0.7); }
              if (i < 6) for (const s of [-1, 1]) k.cyl(0.03, 0.04, 0.12 + hash(i, s + 2) * 0.4, s * 1.35 + sx, y + lift + 0.18, z, MAHOG, 0.9, 5);
            }
          }
          if (!bk) for (const s of [-1, 1]) {
            // the string under the steps, the handrail and its cap
            beam(k, [s * 1.385, 0.02, 1.5], [s * 1.385, 1.86, -1.01], 0.05, 0.3, MAHOG, 0.9); beam(k, [s * 1.415, 0.06, 1.5], [s * 1.415, 1.9, -1.01], 0.02, 0.1, WOOD, 1.2);
            beam(k, [s * 1.35, 0.68, 1.4], [s * 1.35, 2.44, -1.0], 0.1, 0.05, WOOD, 1.15); beam(k, [s * 1.35, 0.715, 1.4], [s * 1.35, 2.475, -1.0], 0.06, 0.035, WOOD, 1.4);
            k.box(0.14, 0.34, 0.14, s * 1.35, 2.14, -1.2, MAHOG, 1.05).box(0.18, 0.03, 0.18, s * 1.35, 2.48, -1.2, WOOD, 1.25);
          } else { beam(k, [-1.35, 0.6, 1.4], [-1.35, 1.2, 0.58], 0.08, 0.05, WOOD, 0.9); web(k, [1.35, 1.0, 1.4], [1.35, 0.45, 1.0], [0.75, 0.24, 1.3], 4); }
          for (const s of [-1, 1]) newel(k, s * 1.35, 0, 1.4, 1.02, 0.17);
          if (bk) for (let i = 0; i < 6; i++) ico(kg, 0.18 + hash(i, 4) * 0.15, (hash(i, 1) - 0.5) * 2.4, 1.6 + hash(i, 2) * 0.4, -1 + hash(i, 3) * 1.2, ARC, 0.35 + hash(i, 5) * 0.3, 1);
        } else if (skin === 'down' || skin === 'landing') {
          k.box(2.8, 0.03, 2.8, 0, -0.02, 0, 0x060406, 1);
          for (let i = 0; i < 6; i++) { tk.box('flag', 2.4, 0.06, 0.32, 0, 0.0 - i * 0.002, -1 + i * 0.34, 1.2); k.box(2.4, 0.02, 0.32, 0, 0.065, -1 + i * 0.34, 0x000000, 0.2 + i * 0.12).box(2.4, 0.024, 0.03, 0, 0.066, -1 + i * 0.34 + 0.15, MAHOG, 0.5 + i * 0.12); }
          k.box(2.5, 0.07, 0.06, 0, 0, 1.06, WOOD, 1.1);
          // a rail round three sides of the well
          for (const [x, z, l, rot] of [[-1.4, 0, 2.8, 1], [1.4, 0, 2.8, 1], [0, -1.4, 2.8, 0]]) {
            for (let u = -l / 2 + 0.275; u < l / 2 - 0.2; u += 0.25) baluster(k, rot ? x : x + u, 0.06, rot ? z + u : z, 0.76, 0.04, MAHOG, 1.1, 5);
            k.box(rot ? 0.12 : l, 0.06, rot ? l : 0.12, x, 0, z, MAHOG, 0.8).box(rot ? 0.11 : l, 0.05, rot ? l : 0.11, x, 0.82, z, WOOD, 1.15).box(rot ? 0.07 : l, 0.03, rot ? l : 0.07, x, 0.87, z, WOOD, 1.4);
          }
          for (const [x, z] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]]) newel(k, x, 0, z, 1.0, 0.16);
          if (skin === 'landing') for (let i = 0; i < 5; i++) ico(kg, 0.12 + hash(i, 8) * 0.1, (hash(i, 6) - 0.5) * 2.2, 0.15, 1.0 + hash(i, 7) * 0.3, ARC, 0.5, 1);
        } else if (skin === 'spiral') {
          // a turned post, wedge treads on brackets, an iron rail winding up
          lathe(k, [[0.2, 0], [0.2, 0.06], [0.13, 0.1], [0.12, 0.6], [0.15, 0.64], [0.12, 0.68], [0.12, 1.3], [0.15, 1.34], [0.12, 1.38], [0.12, H - 0.08], [0.17, H - 0.04], [0.17, H]], 0, 0, 0, MAHOG, 1, 8);
          finial(k, 0, H, 0, 0.08, GOLD, 0.95, 8);
          let prev = null;
          for (let i = 0; i < 12; i++) {
            const a = i * 0.55, y = i * 0.16, c = Math.cos(a), s = Math.sin(a), top = [c * 1.3, y + 0.7, s * 1.3];
            k.tilt(1.3, 0.05, 0.38, c * 0.7, y, s * 0.7, 0, -a, WOOD, 1.1).tilt(1.32, 0.02, 0.05, c * 0.7 - s * 0.19, y + 0.035, s * 0.7 + c * 0.19, 0, -a, MAHOG, 1.3).tilt(0.5, 0.1, 0.05, c * 0.4, y - 0.1, s * 0.4, 0, -a, MAHOG, 0.8);
            rod(k, [c * 1.3, y + 0.05, s * 1.3], top, 0.016, IRON, 1.2, 5); ico(k, 0.03, c * 1.3, y + 0.4, s * 1.3, IRON, 1.5); k.tilt(0.08, 0.012, 0.3, c * 1.0, y + 0.051, s * 1.0, 0, -a, CRIMSON, 0.9);
            if (prev) { rod(k, prev, top, 0.022, BRASS, 1.1, 5); rod(k, [prev[0], prev[1] - 0.4, prev[2]], [top[0], top[1] - 0.4, top[2]], 0.01, IRON, 1.3); }
            prev = top;
          }
        } else if (skin === 'trap') {
          k.box(1.2, 0.03, 1.2, 0, -0.02, 0, 0x020202, 1).box(1.3, 0.06, 0.08, 0, 0, -0.64, WOOD).box(1.3, 0.06, 0.08, 0, 0, 0.64, WOOD).box(0.08, 0.06, 1.2, -0.64, 0, 0, WOOD, 0.9).box(0.08, 0.06, 1.2, 0.64, 0, 0, WOOD, 0.9);
          // the hatch leaned open: planks, ledges, strap hinges and a ring
          for (let i = 0; i < 5; i++) k.tilt(0.232, 1.2, 0.05, -0.48 + i * 0.24, 0.03, -0.66, -0.2, 0, WOOD, 1.0 + (i % 2) * 0.15);
          for (const yy of [0.25, 0.95]) k.tilt(1.16, 0.09, 0.03, 0, 0.03 + yy * 0.98, -0.62 - yy * 0.2, -0.2, 0, MAHOG, 1.2);
          for (const sx of [-0.4, 0.4]) k.tilt(0.05, 0.36, 0.012, sx, 0.05, -0.625, -0.2, 0, IRON, 1.2).cyl(0.02, 0.02, 0.07, sx, 0.02, -0.63, IRON, 1.4, 5);
          torus(k, 0.05, 0.01, 0, 0.62, -0.72, IRON, 1.5, 0.2, 0, 8); k.box(0.12, 0.1, 0.12, 0.3, 0.6, -0.66, IRON);
          for (const sx of [-0.4, 0.4]) k.cyl(0.03, 0.03, 0.9, sx, -0.3, 0, OAKL, 1, 5);
          for (let r = 0; r < 4; r++) barX(k, 0.02, 0.8, 0, -0.2 + r * 0.24, 0, OAKL, 0.85, 5);
          k.box(1.5, 0.08, 0.1, 0, 0, 0.75, MAHOG);
        }
      }, f);
    },
    // a stone arch across a passage: two orders of moulding, shafts with caps and bases, a boss at the point
    drArch: (def, w, h) => piece(`f:arch:${Math.max(w, h)}`, (k, kg, tk) => {
      const len = Math.max(w, h), wi = len - 0.4;
      tk.geo(planarUV(archRing(len + 0.2, H + 0.05, H - 0.55, wi, H - 0.12, H - 0.75, 0.5), 1.4), 'stone');
      k.add(archRing(wi + 0.02, H - 0.11, H - 0.74, wi - 0.1, H - 0.17, H - 0.78, 0.36), HONEY, 0.8);
      k.add(archRing(wi - 0.08, H - 0.16, H - 0.78, wi - 0.16, H - 0.2, H - 0.8, 0.2), HONEY, 0.62);
      for (const s of [-1, 1]) {
        const x = s * (len / 2 - 0.05);
        k.box(0.36, 0.22, 0.6, x - s * 0.02, 0, 0, HONEY, 0.7).box(0.33, 0.05, 0.56, x - s * 0.02, 0.22, 0, HONEY, 0.85);
        k.box(0.34, 0.05, 0.58, x - s * 0.02, H - 0.86, 0, HONEY, 0.9).box(0.36, 0.07, 0.62, x - s * 0.02, H - 0.81, 0, HONEY, 0.75);
        for (const z of [-0.27, 0.27]) { k.cyl(0.035, 0.035, H - 1.13, x - s * 0.1, 0.27, z, HONEY, 0.68, 6).cyl(0.05, 0.035, 0.06, x - s * 0.1, H - 0.92, z, HONEY, 0.8, 6); for (let j = 0; j < 4; j++) k.box(0.31, 0.012, 0.012, x + s * 0.02, 0.5 + j * 0.3, z * 0.93, 0x000000, 1); }
      }
      for (const z of [-0.26, 0.26]) { ico(k, 0.09, 0, H - 0.08, z, HONEY, 0.85, 0, 1, 1.2, 0.5); k.box(0.05, 0.16, 0.03, 0, H - 0.3, z * 1.02, HONEY, 0.7); }
    }, w >= h ? 0 : 1),
    // a carved rail: turned balusters between a plinth and a moulded handrail, panelled posts at the ends
    drBalustrade: (def, w, h) => piece(`f:bal:${Math.max(w, h)}`, (k) => {
      const len = Math.max(w, h);
      k.box(len, 0.07, 0.28, 0, 0, 0, MAHOG, 0.8).box(len, 0.035, 0.22, 0, 0.07, 0, MAHOG, 1.1);
      k.box(len, 0.03, 0.2, 0, 0.79, 0, MAHOG, 0.9).box(len, 0.06, 0.3, 0, 0.82, 0, WOOD, 1.15).box(len, 0.03, 0.2, 0, 0.88, 0, WOOD, 1.4);
      const n = Math.round((len - 0.4) / 0.24), st = (len - 0.4) / n;
      for (let i = 0; i < n; i++) baluster(k, -len / 2 + 0.2 + st * (i + 0.5), 0.105, 0, 0.685, 0.05, MAHOG, i % 2 ? 1.1 : 1.25);
      for (const u of [-len / 2 + 0.1, len / 2 - 0.1]) newel(k, u, 0, 0, 1.0, 0.18);
    }, w >= h ? 0 : 1),

    // ---------- light ----------
    // a two-tier chandelier on a chain: scrolled arms, drip pans, candles, and cut-glass drops strung between
    drChandelier: () => piece('f:chandelier', (k, kg) => {
      const y = 1.85;
      k.cyl(0.11, 0.13, 0.03, 0, y + 0.27, 0, GOLD, 0.6, 10).cyl(0.06, 0.1, 0.04, 0, y + 0.23, 0, GOLD, 0.8, 8);
      for (let i = 0; i < 7; i++) torus(k, 0.022, 0.006, 0, y + 0.2 - i * 0.04, 0, IRON, 1.6, 0, (i % 2) * PI / 2, 6, 4);
      lathe(k, [[0, 0], [0.03, 0.02], [0.055, 0.07], [0.03, 0.13], [0.025, 0.2], [0.07, 0.26], [0.09, 0.34], [0.04, 0.42], [0.03, 0.5], [0.06, 0.54], [0.03, 0.6], [0.02, 0.7], [0.035, 0.73], [0, 0.76]], 0, y - 0.72, 0, GOLD, 0.85, 8);
      for (const [r, yy, n, off] of [[0.55, y - 0.55, 10, 0], [0.32, y - 0.32, 6, 0.3]]) {
        torus(k, r, 0.018, 0, yy - 0.03, 0, IRON, 1.3, PI / 2, 0, 20, 5); torus(k, r + 0.04, 0.008, 0, yy - 0.06, 0, GOLD, 0.8, PI / 2, 0, 20, 4);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * PI * 2 + off, c = Math.cos(a), s = Math.sin(a), a2 = a + PI / n, mr = r * Math.cos(PI / n) + 0.02;
          run(k, [[c * 0.04, yy + 0.02, s * 0.04], [c * r * 0.45, yy + 0.07, s * r * 0.45], [c * r * 0.8, yy - 0.09, s * r * 0.8], [c * r, yy - 0.03, s * r]], 0.012, GOLD, 0.75);
          k.cyl(0.05, 0.02, 0.02, c * r, yy, s * r, GOLD, 0.9, 7).cyl(0.022, 0.026, 0.035, c * r, yy + 0.02, s * r, GOLD, 0.7, 6);
          cdl(k, kg, c * r, yy + 0.05, s * r, 0.09 - hash(i, n) * 0.03, 0.016);
          k.box(0.003, 0.05, 0.003, c * (r + 0.04), yy - 0.11, s * (r + 0.04), SILVER); gem(k, 0.022, c * (r + 0.04), yy - 0.14, s * (r + 0.04), CRYSTAL, 0.95);
          // a swag of beads to the next arm
          gem(k, 0.014, Math.cos(a2) * mr, yy - 0.12, Math.sin(a2) * mr, CRYSTAL, 0.85, 1.3);
          for (const t of [0.3, 0.7]) { const b = a + (PI * 2 / n) * t; gem(k, 0.011, Math.cos(b) * (mr + 0.015), yy - 0.095, Math.sin(b) * (mr + 0.015), CRYSTAL, 1, 1.2); }
        }
      }
      // strings of drops from the crown down to the upper ring, and the great drop beneath
      for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2; for (let j = 1; j < 4; j++) gem(k, 0.012, Math.cos(a) * (0.05 + j * 0.07), y - 0.02 - j * 0.085, Math.sin(a) * (0.05 + j * 0.07), CRYSTAL, 0.8 + j * 0.07, 1.4); }
      gem(k, 0.035, 0, y - 0.74, 0, CRYSTAL, 1, 1.6); for (let i = 0; i < 5; i++) { const a = i * 1.257; gem(k, 0.014, Math.cos(a) * 0.055, y - 0.69, Math.sin(a) * 0.055, CRYSTAL, 0.85, 1.5); }
    }),
    // a wall sconce: a brass backplate, a scrolled arm, a drip pan and a candle
    drSconce: () => piece('f:sconce', (k, kg) => {
      const z = -0.45;
      disc(k, 0.08, 0.016, 0, 1.2, z, BRASS, 0.75, 8, 1, 2.1); disc(k, 0.055, 0.012, 0, 1.2, z + 0.012, BRASS, 1.25, 8, 1, 2.2); ico(k, 0.028, 0, 1.2, z + 0.03, BRASS, 1.4);
      gem(k, 0.03, 0, 1.39, z + 0.006, BRASS, 1, 1.4); gem(k, 0.024, 0, 1.01, z + 0.006, BRASS, 0.9, 1.6);
      run(k, [[0, 1.16, z + 0.02], [0, 1.09, z + 0.08], [0, 1.1, z + 0.14], [0, 1.2, z + 0.17], [0, 1.27, z + 0.15]], 0.011, IRON, 1.5);
      rod(k, [0, 1.13, z + 0.02], [0, 1.24, z + 0.15], 0.008, BRASS, 0.9);
      k.cyl(0.06, 0.025, 0.02, 0, 1.27, -0.3, BRASS, 1.1, 7).cyl(0.026, 0.03, 0.04, 0, 1.29, -0.3, BRASS, 0.8, 6);
      cdl(k, kg, 0, 1.32, -0.3, 0.1, 0.02, false); fl(kg, 0, 1.44, -0.3, 1.6);
      k.box(0.003, 0.04, 0.003, 0, 1.225, -0.3, SILVER); gem(k, 0.018, 0, 1.2, -0.3, CRYSTAL, 0.95);
    }),
    // a standing iron candelabrum: scrolled feet, a knopped stem, four arms round a tall middle light
    drCandelabra: () => piece('f:dcandelabra', (k, kg) => {
      for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5, c = Math.cos(a), s = Math.sin(a); run(k, [[c * 0.03, 0.2, s * 0.03], [c * 0.12, 0.1, s * 0.12], [c * 0.22, 0.03, s * 0.22], [c * 0.25, 0.06, s * 0.25]], 0.014, IRON, 1.4); ico(k, 0.024, c * 0.25, 0.03, s * 0.25, IRON, 1.2); }
      lathe(k, [[0.04, 0.14], [0.05, 0.2], [0.02, 0.26], [0.018, 0.5], [0.04, 0.54], [0.018, 0.58], [0.018, 0.86], [0.045, 0.9], [0.055, 0.96], [0.02, 1.02], [0.018, 1.2], [0.035, 1.24], [0.02, 1.28], [0.02, 1.36]], 0, 0, 0, IRON, 1.5, 6);
      torus(k, 0.2, 0.008, 0, 1.2, 0, IRON, 1.2, PI / 2, 0, 16, 4);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * PI * 2, r = i ? 0.2 : 0, c = Math.cos(a) * r, s = Math.sin(a) * r, cy = i ? 1.3 : 1.38;
        if (i) run(k, [[c * 0.1, 1.06, s * 0.1], [c * 0.6, 1.02, s * 0.6], [c, 1.1, s], [c, cy - 0.02, s]], 0.011, IRON, 1.5);
        k.cyl(0.045, 0.02, 0.018, c, cy - 0.02, s, GOLD, 0.8, 7).cyl(0.026, 0.022, 0.04, c, cy, s, GOLD, 1, 6);
        cdl(k, kg, c, cy + 0.03, s, i ? 0.08 + hash(i, 3) * 0.08 : 0.16);
      }
      web(k, [0, 1.0, 0], [0.2, 1.24, 0.03], [0.07, 1.26, 0.2], 3);
    }),
    // the floating orb: a violet heart in rings of gold, sparks circling it
    drOrb: () => piece('f:orb', (k, kg) => {
      ico(kg, 0.18, 0, 1.4, 0, ARC, 1, 1);
      for (let i = 0; i < 8; i++) { const a = i * 2.4, b = (hash(i, 11) - 0.5) * 2.4, c = Math.cos(b); gem(kg, 0.05, Math.cos(a) * c * 0.15, 1.4 + Math.sin(b) * 0.15, Math.sin(a) * c * 0.15, 0xe8d0ff, 1, 1); ico(kg, 0.07, Math.cos(a + 1.2) * c * 0.2, 1.4 - Math.sin(b) * 0.2, Math.sin(a + 1.2) * c * 0.2, 0x4a2a8a, 0.5 + hash(i, 12) * 0.4, 0, 1, 0.5, 1); }
      const ringAt = (r, t, rx, rz, sh) => { const g = new THREE.TorusGeometry(r, t, 4, 20); g.rotateX(rx); g.rotateZ(rz); g.translate(0, 1.4, 0); k.add(g, GOLD, sh); };
      ringAt(0.28, 0.012, 0.5, 0.3, 1); ringAt(0.31, 0.008, PI / 2 - 0.3, -0.5, 0.8); ringAt(0.34, 0.006, 1.2, 1.2, 1.2);
      for (let i = 0; i < 6; i++) { const a = i * 1.047; const g = new THREE.OctahedronGeometry(0.018, 0); g.translate(Math.cos(a) * 0.28, 0, Math.sin(a) * 0.28); g.rotateX(0.5 - PI / 2); g.rotateZ(0.3); g.translate(0, 1.4, 0); k.add(g, GOLD, 1.4); }
      for (let i = 0; i < 7; i++) { const a = i * 2.4, r = 0.3 + hash(i, 2) * 0.12; gem(kg, 0.012 + hash(i, 4) * 0.01, Math.cos(a) * r, 1.4 + (hash(i, 6) - 0.5) * 0.5, Math.sin(a) * r, i % 2 ? 0xe8d0ff : ARC, 1, 1.6); }
    }),
    // candles stood on the floor in their own wax
    drCandles: () => piece('f:candles', (k, kg) => {
      for (let i = 0; i < 4; i++) {
        const a = i * 1.7, x = Math.cos(a) * 0.25, z = Math.sin(a) * 0.25, hh = 0.08 + hash(i) * 0.12, r = 0.018 + hash(i, 2) * 0.01;
        k.cyl(r * 2.2, r * 3, 0.008, x, 0, z, CREAM, 0.8, 7).cyl(r * 1.4, r * 1.9, 0.012, x + r * 0.5, 0.006, z, CREAM, 0.9, 6);
        cdl(k, kg, x, 0.01, z, hh, r);
      }
      k.cyl(0.02, 0.026, 0.03, 0.02, 0, -0.04, CREAM, 0.85, 6).cyl(0.05, 0.065, 0.006, 0.02, 0, -0.04, CREAM, 0.75, 7).box(0.004, 0.012, 0.004, 0.02, 0.03, -0.04, 0x101010);
    }),

    // ---------- the hall ----------
    // a longcase clock: bracket feet, a panelled plinth, a glazed trunk with pendulum and weights, a pillared hood
    drClock: (def, w, h, place) => piece('f:clock', (k, kg) => {
      for (const sx of [-0.2, 0.2]) for (const z of [-0.13, 0.13]) k.box(0.09, 0.05, 0.09, sx, 0, z, MAHOG, 0.7);
      k.box(0.54, 0.05, 0.4, 0, 0.04, 0, MAHOG, 0.85).box(0.48, 0.25, 0.34, 0, 0.09, 0, MAHOG, 1.05).box(0.52, 0.03, 0.38, 0, 0.34, 0, WOOD, 1.2);
      panel(k, 0.36, 0.2, 0, 0.115, 0.171, WOOD, 1.15);
      k.box(0.38, 1.13, 0.28, 0, 0.37, 0, MAHOG, 1.1);
      for (const sx of [-0.19, 0.19]) k.cyl(0.02, 0.02, 1.05, sx, 0.41, 0.14, WOOD, 1.3, 5);
      // the trunk door: dark glass in a moulded frame, the works behind it
      k.box(0.24, 0.9, 0.012, 0, 0.47, 0.14, 0x08080a).box(0.03, 0.96, 0.02, -0.135, 0.44, 0.142, WOOD, 1.25).box(0.03, 0.96, 0.02, 0.135, 0.44, 0.142, WOOD, 1.25).box(0.3, 0.03, 0.02, 0, 0.44, 0.142, WOOD, 1.25).box(0.3, 0.03, 0.02, 0, 1.37, 0.142, WOOD, 1.25);
      k.box(0.008, 0.62, 0.006, 0.02, 0.66, 0.15, GOLD, 1.1); disc(k, 0.065, 0.014, 0.02, 0.62, 0.153, GOLD, 1.15, 10); disc(k, 0.035, 0.016, 0.02, 0.62, 0.155, GOLD, 1.5, 8);
      for (const [sx, yy] of [[-0.07, 0.98], [0.075, 1.1]]) { k.cyl(0.022, 0.022, 0.13, sx, yy, 0.152, BRASS, 1.2, 6).box(0.004, 1.37 - yy - 0.13, 0.004, sx, yy + 0.13, 0.152, SILVER, 0.8); }
      k.box(0.015, 0.03, 0.012, 0.13, 0.9, 0.156, BRASS, 1.4);
      // the hood: a brass dial with its chapter ring, columns at the corners
      k.box(0.5, 0.035, 0.36, 0, 1.5, 0, WOOD, 1.2).box(0.46, 0.47, 0.32, 0, 1.535, 0, MAHOG, 1).box(0.54, 0.035, 0.4, 0, 2.0, 0, WOOD, 1.2).box(0.5, 0.025, 0.36, 0, 2.035, 0, MAHOG, 1.2);
      for (const sx of [-0.225, 0.225]) k.cyl(0.02, 0.02, 0.4, sx, 1.57, 0.165, MAHOG, 1.4, 6).box(0.05, 0.03, 0.05, sx, 1.54, 0.165, BRASS, 0.9).box(0.05, 0.03, 0.05, sx, 1.97, 0.165, BRASS, 0.9);
      k.box(0.36, 0.36, 0.01, 0, 1.59, 0.161, BRASS, 0.8); disc(k, 0.165, 0.008, 0, 1.77, 0.168, CREAM, 1, 16); disc(k, 0.105, 0.008, 0, 1.77, 0.171, BRASS, 1.1, 12);
      for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2; const g = new THREE.BoxGeometry(0.012, i % 3 ? 0.03 : 0.045, 0.004); g.translate(0, 0.133, 0); g.rotateZ(a); g.translate(0, 1.77, 0.174); k.add(g, IRON); }
      for (const [len, a, wd] of [[0.1, 0.9, 0.016], [0.14, -2.2, 0.011]]) { const g = new THREE.BoxGeometry(wd, len, 0.004); g.translate(0, len / 2 - 0.01, 0); g.rotateZ(a); g.translate(0, 1.77, 0.178); k.add(g, IRON, 0.6); }
      disc(k, 0.014, 0.012, 0, 1.77, 0.178, GOLD, 1.3, 6);
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) gem(k, 0.028, sx * 0.15, 1.77 + sy * 0.15, 0.166, GOLD, 1.2, 1);
      // a swan-neck pediment and three brass finials
      for (const s of [-1, 1]) { beam(k, [s * 0.25, 2.06, 0.15], [s * 0.07, 2.14, 0.15], 0.04, 0.05, MAHOG, 1.25); disc(k, 0.03, 0.05, s * 0.065, 2.135, 0.15, GOLD, 1, 8); finial(k, s * 0.23, 2.06, 0, 0.03, GOLD, 0.9, 5); }
      k.box(0.5, 0.05, 0.03, 0, 2.06, 0.13, MAHOG, 0.9).box(0.06, 0.06, 0.06, 0, 2.06, 0.1, MAHOG, 1.1); finial(k, 0, 2.12, 0.1, 0.04, GOLD, 1, 6);
    }, faceOf(place)),
    // a marble bust on a turned pedestal: one laurelled, one bearded, one helmed
    drBust: (def, w, h, place) => { const v = vOf(place, 3); return piece(`f:bust:${v}`, (k) => {
      const P = v === 1 ? BLACKM : MAHOG;
      k.box(0.44, 0.06, 0.44, 0, 0, 0, P, 0.8);
      lathe(k, [[0.2, 0.06], [0.2, 0.1], [0.15, 0.14], [0.17, 0.18], [0.14, 0.22], [0.13, 0.86], [0.15, 0.9], [0.14, 0.93], [0.18, 0.98]], 0, 0, 0, P, v === 1 ? 1.5 : 1.1, 8);
      for (let i = 0; i < 8; i++) { const a = (i + 0.5) * PI / 4; k.tilt(0.035, 0.58, 0.01, Math.cos(a) * 0.122, 0.25, Math.sin(a) * 0.122, 0, PI / 2 - a, P, v === 1 ? 0.9 : 0.75); }
      k.box(0.34, 0.035, 0.34, 0, 0.98, 0, GOLD, 0.8).box(0.3, 0.03, 0.3, 0, 1.015, 0, P, 1.2);
      lathe(k, [[0.1, 0], [0.1, 0.02], [0.06, 0.04], [0.07, 0.08]], 0, 1.045, 0, MARBLE, 0.9, 8);
      // shoulders cut off square below, the drape across the chest
      const sh = new THREE.LatheGeometry([[0.07, 0], [0.16, 0.03], [0.19, 0.1], [0.17, 0.16], [0.08, 0.2], [0.06, 0.22]].map(([a, b]) => new THREE.Vector2(a, b)), 8); sh.scale(1, 1, 0.62); sh.translate(0, 1.12, 0); k.add(sh, MARBLE, 1);
      beam(k, [-0.1, 1.265, 0.092], [0.06, 1.17, 0.106], 0.045, 0.02, MARBLE, 0.88); beam(k, [-0.07, 1.285, 0.085], [0.1, 1.2, 0.096], 0.035, 0.02, MARBLE, 1.08); k.box(0.012, 0.1, 0.01, 0.06, 1.14, 0.1, MARBLE, 0.7);
      k.cyl(0.055, 0.065, 0.1, 0, 1.3, 0, MARBLE, 0.95, 8);
      ico(k, 0.115, 0, 1.47, 0.005, MARBLE, 1, 1, 0.88, 1.15, 0.98);
      // brow, eyes, nose, mouth and chin, ears
      k.tilt(0.026, 0.06, 0.03, 0, 1.435, 0.103, -0.3, 0, MARBLE, 1.08).box(0.085, 0.014, 0.02, 0, 1.497, 0.094, MARBLE, 0.82).box(0.026, 0.01, 0.01, -0.032, 1.482, 0.1, MARBLE, 0.55).box(0.026, 0.01, 0.01, 0.032, 1.482, 0.1, MARBLE, 0.55).box(0.04, 0.007, 0.01, 0, 1.412, 0.1, MARBLE, 0.6);
      ico(k, 0.035, 0, 1.385, 0.075, MARBLE, 0.97, 0, 1.1, 0.8, 0.8);
      for (const s of [-1, 1]) k.box(0.014, 0.045, 0.03, s * 0.099, 1.45, -0.005, MARBLE, 0.88);
      if (v === 0) { for (let i = 0; i < 10; i++) { const a = (i / 10) * PI * 2; gem(k, 0.026, Math.cos(a) * 0.098, 1.535 + Math.sin(a) * 0.012, Math.sin(a) * 0.108, MARBLE, 0.8 + (i % 2) * 0.2, 0.7); } }
      if (v === 1) { for (let i = 0; i < 7; i++) { const a = -0.2 + i * 0.6; ico(k, 0.04, Math.cos(a) * 0.07, 1.545 + hash(i, 4) * 0.012, -Math.sin(a) * 0.065 - 0.015, MARBLE, 0.85 + (i % 2) * 0.15); } ico(k, 0.05, 0, 1.36, 0.07, MARBLE, 0.88, 0, 1.2, 1.3, 0.8); ico(k, 0.035, 0, 1.31, 0.08, MARBLE, 0.95, 0, 0.9, 1.3, 0.7); }
      if (v === 2) { lathe(k, [[0.15, -0.012], [0.118, 0], [0.115, 0.03], [0.1, 0.08], [0.05, 0.13], [0.014, 0.16], [0.03, 0.19], [0, 0.22]], 0, 1.5, 0, MARBLE, 1.04, 8); k.box(0.016, 0.09, 0.016, 0, 1.44, 0.108, MARBLE, 1.1); }
    }, faceOf(place)); },
    // a stone lion couchant on a moulded plinth: maned head up, paws out, the tail curled along its flank
    drLion: (def, w, h, place) => piece('f:lion', (k) => {
      const s = 0x7a7470;
      k.box(0.7, 0.1, 1.7, 0, 0, 0, STONE, 0.85).box(0.62, 0.18, 1.62, 0, 0.1, 0, STONE, 1).box(0.66, 0.03, 1.66, 0, 0.27, 0, STONE, 0.8).box(0.7, 0.06, 1.7, 0, 0.3, 0, STONE, 1.12);
      k.box(0.4, 0.1, 0.008, 0, 0.14, 0.812, STONE, 0.7);
      // haunches, barrel and chest
      ico(k, 0.27, 0, 0.6, -0.45, s, 0.95, 1, 0.95, 0.9, 1.2);
      { const g = new THREE.CylinderGeometry(0.2, 0.22, 0.7, 8); g.rotateX(PI / 2); g.scale(1, 1.05, 1); g.translate(0, 0.6, -0.05); k.add(g, s, 1); }
      ico(k, 0.24, 0, 0.7, 0.3, s, 1.04, 1, 1, 1.25, 0.95);
      for (const sx of [-1, 1]) {
        ico(k, 0.17, sx * 0.21, 0.52, -0.42, s, 0.88, 0, 0.6, 1, 1.3); k.box(0.11, 0.09, 0.34, sx * 0.27, 0.36, -0.2, s, 0.95).box(0.13, 0.08, 0.12, sx * 0.27, 0.36, 0.0, s, 1.08);
        k.box(0.12, 0.13, 0.46, sx * 0.16, 0.36, 0.5, s, 1).box(0.15, 0.1, 0.14, sx * 0.16, 0.36, 0.76, s, 1.1); ico(k, 0.09, sx * 0.17, 0.52, 0.32, s, 0.92, 0, 0.8, 1.3, 1);
        for (const t of [-0.045, 0, 0.045]) k.box(0.008, 0.06, 0.05, sx * 0.16 + t, 0.38, 0.81, s, 0.6);
        for (const t of [-0.035, 0.035]) k.box(0.008, 0.05, 0.04, sx * 0.27 + t, 0.38, 0.045, s, 0.6);
        ico(k, 0.045, sx * 0.14, 1.19, 0.42, s, 0.95, 0, 0.8, 1.1, 0.6); k.box(0.035, 0.022, 0.02, sx * 0.075, 1.045, 0.655, 0x000000, 1).box(0.07, 0.02, 0.05, sx * 0.075, 1.07, 0.64, s, 0.85);
      }
      // the mane in locks round the face and down the chest
      for (let i = 0; i < 11; i++) { const a = -0.5 + i * (PI + 1.0) / 10, r = 0.2; ico(k, 0.1 + hash(i, 3) * 0.03, Math.cos(a) * r, 1.0 + Math.sin(a) * r, 0.42 - Math.abs(Math.cos(a)) * 0.03, s, 0.78 + (i % 3) * 0.1, 0, 1, 1, 0.9); }
      for (let i = 0; i < 6; i++) ico(k, 0.1, (hash(i, 7) - 0.5) * 0.3, 0.62 + i * 0.05, 0.44 + hash(i, 8) * 0.06, s, 0.8 + (i % 2) * 0.14, 0, 1, 1.3, 0.7);
      for (let i = 0; i < 5; i++) ico(k, 0.11, (hash(i, 9) - 0.5) * 0.26, 1.08 - i * 0.08, 0.26 - i * 0.03, s, 0.82 + (i % 2) * 0.12);
      ico(k, 0.19, 0, 1.0, 0.5, s, 1.02, 1, 0.95, 1, 1);
      k.box(0.17, 0.12, 0.16, 0, 0.88, 0.66, s, 1.08).box(0.13, 0.05, 0.14, 0, 0.84, 0.65, s, 0.9).box(0.075, 0.05, 0.03, 0, 0.955, 0.735, s, 0.55).box(0.01, 0.05, 0.01, 0, 0.905, 0.742, s, 0.5).box(0.12, 0.012, 0.01, 0, 0.888, 0.742, s, 0.5).box(0.09, 0.07, 0.12, 0, 1.0, 0.62, s, 1.05);
      run(k, [[0.1, 0.55, -0.72], [0.26, 0.4, -0.78], [0.33, 0.38, -0.55], [0.34, 0.38, -0.3]], 0.03, s, 0.9, 5); ico(k, 0.06, 0.34, 0.39, -0.25, s, 0.75, 0, 0.8, 0.8, 1.5);
    }, faceOf(place) ^ ((w > h) ? 1 : 0)),
    // a tall gothic bookcase: three bays under traceried heads, the books of every height, some gilt, some fallen
    drBookcase: (def, w, h, place) => piece('f:bookcase', (k) => {
      k.box(2.0, 0.035, 0.48, 0, 0, -0.03, MAHOG, 0.7).box(1.95, 0.07, 0.44, 0, 0.035, -0.03, MAHOG, 0.9);
      k.box(1.9, 1.86, 0.03, 0, 0.1, -0.235, MAHOG, 0.55);
      for (const sx of [-0.95, 0.95]) k.box(0.05, 1.86, 0.44, sx, 0.1, -0.03, MAHOG, 1);
      for (const sx of [-0.32, 0.32]) k.box(0.03, 1.56, 0.38, sx, 0.1, -0.03, MAHOG, 0.85);
      for (let s = 0; s < 5; s++) {
        const y = 0.1 + s * 0.38;
        k.box(1.86, 0.04, 0.4, 0, y, -0.02, WOOD, 1.0).box(1.86, 0.045, 0.012, 0, y - 0.002, 0.186, WOOD, 1.3);
        for (let b = 0; b < 3; b++) {
          const x0 = -0.92 + b * 0.635 + (b ? 0.02 : 0), x1 = x0 + 0.585, seed = s * 7 + b * 13 + 1, yy = y + 0.04, odd = hash(seed, 21);
          let x = x0, i = 0;
          const stop = odd < 0.3 ? x1 - 0.2 : x1;
          while (x < stop - 0.035) {
            const bw = Math.min(0.036 + hash(i, seed) * 0.042, stop - x), bh = 0.3 * (0.62 + hash(seed, i) * 0.36), d = 0.2 + hash(i, seed + 3) * 0.06, col = BOOKS[Math.floor(hash(i * 3, seed) * BOOKS.length)], shd = 0.8 + hash(i, 7 + seed) * 0.5, zf = 0.165 - hash(i, seed + 5) * 0.03;
            k.box(bw * 0.92, bh, d, x + bw / 2, yy, zf - d / 2, col, shd);
            if (hash(i, seed + 9) < 0.4) k.box(bw * 0.94, 0.012, 0.006, x + bw / 2, yy + bh * 0.78, zf, GOLD, 0.9).box(bw * 0.94, 0.008, 0.006, x + bw / 2, yy + bh * 0.2, zf, GOLD, 0.8);
            else if (hash(i, seed + 9) < 0.55) k.box(bw * 0.6, bh * 0.2, 0.006, x + bw / 2, yy + bh * 0.55, zf, CREAM, 0.8);
            x += bw; i++;
          }
          if (odd < 0.12) { ico(k, 0.06, x1 - 0.1, yy + 0.06, 0.08, BONE, 0.95, 1, 0.9, 1, 1.1); k.box(0.07, 0.035, 0.06, x1 - 0.1, yy, 0.11, BONE, 0.85).box(0.022, 0.022, 0.01, x1 - 0.12, yy + 0.06, 0.14, 0x000000).box(0.022, 0.022, 0.01, x1 - 0.078, yy + 0.06, 0.14, 0x000000); }
          else if (odd < 0.22) { for (let j = 0; j < 3; j++) k.tilt(0.17 - j * 0.015, 0.035, 0.2, x1 - 0.1, yy + j * 0.035, 0.06, 0, (hash(j, seed) - 0.5) * 0.5, BOOKS[(seed + j * 2) % BOOKS.length], 0.9 + j * 0.15); }
          else if (odd < 0.3) { const g = new THREE.BoxGeometry(0.045, 0.24, 0.2); g.translate(0.0225, 0.12, 0); g.rotateZ(0.5); g.translate(x1 - 0.06, yy, 0.06); k.add(g, BOOKS[seed % BOOKS.length], 1.1); }
        }
      }
      // pilasters with caps and bases, traceried heads to the bays
      for (const sx of [-0.955, 0.955]) { k.box(0.1, 1.5, 0.03, sx, 0.2, 0.19, WOOD, 1.1).box(0.02, 1.4, 0.012, sx - 0.022, 0.25, 0.206, MAHOG, 0.6).box(0.02, 1.4, 0.012, sx + 0.022, 0.25, 0.206, MAHOG, 0.6).box(0.12, 0.1, 0.05, sx, 0.1, 0.19, WOOD, 0.9).box(0.13, 0.05, 0.06, sx, 1.7, 0.19, WOOD, 1.3).box(0.1, 0.2, 0.03, sx, 1.75, 0.19, WOOD, 1); }
      for (const sx of [-0.635, 0, 0.635]) { const a = archRing(0.635, 0.33, 0.1, 0.5, 0.25, 0.07, 0.04); a.translate(sx, 1.65, 0.19); k.add(a, WOOD, 1.2); gem(k, 0.03, sx, 1.93, 0.215, GOLD, 0.9, 1); }
      for (const sx of [-0.32, 0.32]) k.box(0.05, 1.56, 0.03, sx, 0.1, 0.185, WOOD, 1.1);
      k.box(1.98, 0.03, 0.45, 0, 1.95, -0.04, WOOD, 1.0).box(2.05, 0.09, 0.48, 0, 1.98, -0.04, MAHOG, 1.25).box(2.0, 0.012, 0.5, 0, 2.0, -0.04, GOLD, 0.7);
      for (let i = 0; i < 16; i++) k.box(0.05, 0.03, 0.02, -0.9 + i * 0.12, 1.95, 0.195, MAHOG, 1.4);
      web(k, [0.93, 1.6, 0.2], [0.55, 1.6, 0.2], [0.93, 1.25, 0.2], 3);
    }, faceOf(place)),
    // a portrait in a heavy gilt frame; whoever sat for it, the eyes follow you
    drPortrait: (def, w, h, place) => { const v = vOf(place, 4); return piece(`f:portrait:${v}`, (k, kg) => {
      const BG = [0x1a1410, 0x241a14, 0x14181a, 0x1a1418][v], COAT = [0x2a1a2a, 0x3a1a14, 0x1a2a3a, 0x3a2a1a][v], SKIN = 0xc8a890, z = -0.44;
      k.box(0.86, 1.1, 0.02, 0, 0.82, z + 0.01, BG, 1).box(0.5, 0.7, 0.004, 0, 1.0, z + 0.021, BG, 1.5);
      // the frame: an outer moulding, a cove, a bright inner slip, shells at the corners and a crest
      for (const s of [-1, 1]) { k.box(0.1, 1.25, 0.07, s * 0.45, 0.75, z, GOLD, 0.85).box(0.05, 1.12, 0.05, s * 0.4, 0.815, z + 0.005, GOLD, 0.6).box(0.025, 1.06, 0.04, s * 0.385, 0.845, z + 0.02, GOLD, 1.25); }
      for (const [yy, yi, ys] of [[0.75, 0.83, 0.87], [1.9, 1.87, 1.855]]) k.box(1.0, 0.1, 0.07, 0, yy, z, GOLD, 0.9).box(0.82, 0.05, 0.05, 0, yi, z + 0.005, GOLD, 0.62).box(0.79, 0.025, 0.04, 0, ys, z + 0.02, GOLD, 1.25);
      for (const sx of [-0.45, 0.45]) for (const yy of [0.8, 1.95]) ico(k, 0.06, sx, yy, z + 0.03, GOLD, 1.15, 0, 1, 1, 0.5);
      ico(k, 0.07, 0, 1.97, z + 0.03, GOLD, 1.2, 0, 1.5, 0.8, 0.5); for (const s of [-1, 1]) { beam(k, [s * 0.1, 1.98, z + 0.04], [s * 0.3, 1.96, z + 0.04], 0.03, 0.02, GOLD, 1.1); ico(k, 0.03, 0, 1.375 + s * 0.52, z + 0.04, GOLD, 1.1, 0, 2.2, 0.7, 0.5); ico(k, 0.03, s * 0.455, 1.375, z + 0.04, GOLD, 1.1, 0, 0.7, 2.2, 0.5); }
      k.box(0.24, 0.045, 0.012, 0, 0.775, z + 0.036, BRASS, 1.3).box(0.16, 0.008, 0.004, 0, 0.795, z + 0.043, IRON);
      // the sitter, painted flat: coat and lapels, a stock at the throat, the long pale face
      const flat = (g, x, y, hex, sh) => { g.scale(1, 1, 0.12); g.translate(x, y, z + 0.022); k.add(g, hex, sh); };
      flat(new THREE.LatheGeometry([[0.21, 0], [0.22, 0.14], [0.19, 0.26], [0.1, 0.33], [0.05, 0.36]].map(([a, b]) => new THREE.Vector2(a, b)), 8), 0, 0.88, COAT, 1.1);
      for (const s of [-1, 1]) { const g = new THREE.BoxGeometry(0.06, 0.26, 0.006); g.rotateZ(s * 0.35); g.translate(s * 0.07, 1.06, z + 0.05); k.add(g, COAT, 1.6); k.box(0.02, 0.02, 0.006, s * 0.02 + 0.03, 0.93 + (s + 1) * 0.03, z + 0.05, GOLD, 1); }
      k.box(0.08, 0.1, 0.008, 0, 1.15, z + 0.05, CREAM, 0.85).box(0.11, 0.035, 0.01, 0, 1.225, z + 0.052, CREAM, 1); k.box(0.06, 0.06, 0.006, 0, 1.25, z + 0.046, SKIN, 0.6);
      flat(new THREE.IcosahedronGeometry(0.12, 1), 0, 1.4, SKIN, 0.8); { const g = new THREE.IcosahedronGeometry(0.12, 1); g.scale(0.84, 1.18, 0.14); g.translate(0, 1.4, z + 0.03); k.add(g, SKIN, 0.8); }
      k.box(0.018, 0.06, 0.012, 0, 1.37, z + 0.048, SKIN, 0.95).box(0.05, 0.008, 0.008, 0, 1.335, z + 0.048, 0x3a1410).box(0.045, 0.01, 0.008, -0.042, 1.445, z + 0.048, 0x1a1008).box(0.045, 0.01, 0.008, 0.042, 1.445, z + 0.048, 0x1a1008);
      if (v === 0) { for (const s of [-1, 1]) for (let j = 0; j < 3; j++) ico(k, 0.045, s * (0.1 + j * 0.01), 1.46 - j * 0.07, z + 0.04, CREAM, 0.8 + j * 0.08, 0, 1, 1, 0.3); ico(k, 0.09, 0, 1.52, z + 0.04, CREAM, 0.9, 0, 1.2, 0.6, 0.25); }
      if (v === 1) { ico(k, 0.1, 0, 1.5, z + 0.036, 0x1a1008, 1, 0, 1.1, 0.7, 0.25); ico(k, 0.07, 0, 1.3, z + 0.045, 0x1a1008, 1.2, 0, 1.1, 1.1, 0.2); for (const s of [-1, 1]) k.box(0.025, 0.13, 0.008, s * 0.095, 1.34, z + 0.044, 0x1a1008, 1.2); }
      if (v === 2) { k.box(0.34, 0.025, 0.01, 0, 1.5, z + 0.05, 0x08080a).box(0.2, 0.16, 0.01, 0, 1.52, z + 0.048, 0x0c0c10).box(0.2, 0.025, 0.012, 0, 1.53, z + 0.05, CRIMSON, 0.9); }
      if (v === 3) { ico(k, 0.11, 0, 1.55, z + 0.036, 0x3a2414, 1, 0, 1, 1.1, 0.25); for (const s of [-1, 1]) ico(k, 0.05, s * 0.11, 1.4, z + 0.036, 0x3a2414, 0.9, 0, 0.8, 1.8, 0.3); for (let j = -2; j <= 2; j++) gem(k, 0.012, j * 0.03, 1.26 - (4 - j * j) * 0.006, z + 0.056, CREAM, 1.1, 1); gem(k, 0.018, 0, 1.215, z + 0.058, CRIMSON, 1.6, 1.3); }
      ico(kg, 0.014, -0.04, 1.42, z + 0.055, 0xd8ff6a, 1); ico(kg, 0.014, 0.04, 1.42, z + 0.055, 0xd8ff6a, 1); // the eyes follow you
    }, faceOf(place)); },
    // velvet curtains on a brass pole: swagged pelmet, fringe and tassels, the falls caught back by cords
    drDrape: (def, w, h, place) => piece('f:drape', (k) => {
      barX(k, 0.025, 1.92, 0, 1.87, -0.36, GOLD, 1, 6);
      for (const s of [-1, 1]) { ico(k, 0.045, s * 0.965, 1.87, -0.36, GOLD, 1.15, 0, 1, 1, 1); k.box(0.03, 0.03, 0.12, s * 0.9, 1.855, -0.42, BRASS, 0.8); }
      for (let i = 0; i < 9; i++) torus(k, 0.035, 0.007, -0.84 + i * 0.21, 1.86, -0.36, BRASS, 1.3, 0, PI / 2, 8, 4);
      for (const s of [-1, 1]) {
        // each fall: pleats gathered at the cord and spreading to the floor
        for (let i = 0; i < 5; i++) {
          const t = i - 2, zz = -0.34 + (i % 2) * 0.04, sh = 0.75 + (i % 2) * 0.32, xt = s * 0.76 + t * 0.105, xm = s * 0.84 + t * 0.045, xb = s * 0.8 + t * 0.095;
          beam(k, [xt, 1.84, zz], [xm, 0.92, zz], 0.115, 0.09, CRIMSON, sh); beam(k, [xm, 0.94, zz], [xb, 0.03, zz], 0.115, 0.09, CRIMSON, sh * 0.94);
          k.box(0.115, 0.03, 0.094, xb, 0.02, zz, GOLD, 0.7 + (i % 2) * 0.2);
        }
        torus(k, 0.13, 0.022, s * 0.84, 0.93, -0.32, GOLD, 1, PI / 2, 0, 10, 4); k.box(0.03, 0.03, 0.08, s * 0.98, 0.92, -0.4, BRASS, 0.8);
        k.box(0.008, 0.16, 0.008, s * 0.72, 0.76, -0.22, GOLD, 0.9); ico(k, 0.028, s * 0.72, 0.76, -0.22, GOLD, 1.2); k.cone(0.03, 0.12, s * 0.72, 0.62, -0.22, GOLD, 0.85, 5);
        // the tail of the pelmet at each end
        for (let j = 0; j < 3; j++) k.box(0.09, 0.42 - j * 0.1, 0.05, s * (0.93 - j * 0.085), 1.38 + j * 0.1, -0.27 + (j % 2) * 0.02, CRIMSON, 0.85 + (j % 2) * 0.3);
      }
      // three swags, each a nest of folds, fringed in gold
      for (let c = -1; c <= 1; c++) {
        for (let j = 0; j < 5; j++) k.box(0.6 - j * 0.11, 0.052, 0.07 + j * 0.006, c * 0.6, 1.75 - j * 0.05, -0.27 + j * 0.004, CRIMSON, 0.78 + (j % 2) * 0.3);
        k.box(0.18, 0.02, 0.1, c * 0.6, 1.535, -0.253, GOLD, 0.9); for (let j = -1; j <= 1; j++) k.cone(0.014, 0.07, c * 0.6 + j * 0.06, 1.465, -0.25, GOLD, 0.8, 4);
        for (const s of [-1, 1]) for (let j = 1; j < 4; j++) k.box(0.05, 0.016, 0.08, c * 0.6 + s * (0.105 + j * 0.055), 1.535 + j * 0.05, -0.262, GOLD, 0.8);
      }
      k.box(1.92, 0.06, 0.09, 0, 1.79, -0.3, CRIMSON, 1.05).box(1.92, 0.014, 0.1, 0, 1.79, -0.3, GOLD, 0.8);
      for (const sx of [-0.3, 0.3]) { ico(k, 0.035, sx, 1.74, -0.22, GOLD, 1.1); k.cone(0.03, 0.12, sx, 1.58, -0.22, GOLD, 0.85, 5); }
    }, faceOf(place)),

    // ---------- dining and kitchen ----------
    // the banquet table laid for a dinner nobody came to: turned legs, a runner, places set, candelabra, dishes and wine
    drBanquet: (def, w, h, place) => piece(`f:banquet:${Math.max(w, h)}`, (k, kg) => {
      const L = Math.max(w, h) - 0.2, WINE = 0x4a0a14, T = 0.8;
      k.box(L, 0.06, 1.4, 0, 0.74, 0, MAHOG, 1.1).box(L + 0.04, 0.03, 1.44, 0, 0.71, 0, GOLD, 0.6).box(L - 0.06, 0.02, 1.34, 0, 0.69, 0, MAHOG, 0.8);
      for (const z of [-0.6, 0.6]) k.box(L - 0.3, 0.1, 0.03, 0, 0.59, z, MAHOG, 0.95).box(L - 0.4, 0.015, 0.034, 0, 0.6, z, WOOD, 1.3);
      for (const s of [-1, 1]) k.box(0.03, 0.1, 1.2, s * (L / 2 - 0.15), 0.59, 0, MAHOG, 0.95);
      const st = (L - 0.8) / 3;
      for (let j = 0; j < 4; j++) { const u = -L / 2 + 0.4 + j * st; for (const z of [-0.5, 0.5]) leg(k, u, 0, z, 0.69, 0.075, MAHOG, 1.15, 6, 0.15); k.box(0.05, 0.05, 1.0, u, 0.12, 0, MAHOG, 0.9); }
      k.box(L - 0.8, 0.05, 0.06, 0, 0.13, 0, MAHOG, 1); for (let j = 0; j < 3; j++) ico(k, 0.05, -L / 2 + 0.4 + (j + 0.5) * st, 0.16, 0, MAHOG, 1.3, 0, 1, 0.7, 1);
      // the runner, edged and tasselled
      k.box(L - 0.1, 0.012, 0.5, 0, T, 0, CRIMSON, 1);
      for (const z of [-0.22, 0.22]) k.box(L - 0.1, 0.014, 0.03, 0, T, z, GOLD, 0.8);
      for (const s of [-1, 1]) { k.box(0.03, 0.014, 0.5, s * (L / 2 - 0.08), T, 0, GOLD, 0.8); for (let j = -3; j <= 3; j++) k.cone(0.012, 0.05, s * (L / 2 - 0.035), T - 0.012, j * 0.075, GOLD, 0.9, 4); }
      // each place: plate, knife and fork, a glass, a folded napkin (or what was left on the plate)
      let n = 0;
      for (let u = -L / 2 + 0.8; u < L / 2 - 0.5; u += 0.55) for (const z of [-0.47, 0.47]) {
        const sg = Math.sign(z), r = hash(n++, 31);
        k.cyl(0.115, 0.08, 0.014, u, T, z, CREAM, 1, 10).cyl(0.082, 0.082, 0.004, u, T + 0.013, z, CREAM, 0.88, 8).box(0.012, 0.005, 0.14, u - sg * 0.15, T, z, SILVER, 1).box(0.02, 0.006, 0.04, u - sg * 0.15, T, z - sg * 0.06, SILVER, 1.1).box(0.012, 0.005, 0.15, u + sg * 0.15, T, z, SILVER, 0.9).box(0.01, 0.005, 0.12, u + sg * 0.175, T, z, SILVER, 1);
        lathe(k, [[0.024, 0], [0.005, 0.008], [0.005, 0.06], [0.028, 0.08], [0.026, 0.135]], u + sg * 0.14, T, z - sg * 0.14, 0xb8d0d8, 0.9, 5);
        if (r < 0.25) { k.cyl(0.02, 0.02, 0.004, u + sg * 0.14, T + 0.1, z - sg * 0.14, WINE, 1.4, 5); ico(k, 0.035, u + 0.01, T + 0.03, z, 0x6a3a1a, 1, 0, 1.3, 0.6, 1); k.box(0.05, 0.012, 0.012, u - 0.04, T + 0.02, z + 0.03, BONE, 1); }
        else if (r < 0.9) k.cone(0.04, 0.09, u, T + 0.015, z, CREAM, 1.08, 4);
        else { const g = new THREE.LatheGeometry([[0.024, 0], [0.005, 0.008], [0.005, 0.06], [0.028, 0.08], [0.026, 0.135]].map(([a, b]) => new THREE.Vector2(a, b)), 5); g.rotateZ(PI / 2); g.translate(u + 0.06, T + 0.028, z - sg * 0.02); k.add(g, 0xb8d0d8, 0.9); k.cyl(0.05, 0.06, 0.003, u - 0.1, T + 0.012, z - sg * 0.02, WINE, 1.2, 7); }
      }
      // two silver candelabra, three lights each
      for (const u of [-L / 4, L / 4]) {
        lathe(k, [[0.09, 0], [0.09, 0.015], [0.04, 0.04], [0.018, 0.06], [0.018, 0.14], [0.035, 0.17], [0.018, 0.2], [0.018, 0.3], [0.03, 0.32]], u, T, 0, SILVER, 1, 7);
        for (const s of [-1, 0, 1]) { if (s) run(k, [[u, T + 0.22, 0], [u + s * 0.07, T + 0.2, 0], [u + s * 0.13, T + 0.24, 0], [u + s * 0.13, T + 0.3, 0]], 0.01, SILVER, 0.85); k.cyl(0.035, 0.015, 0.014, u + s * 0.13, T + (s ? 0.3 : 0.32), 0, SILVER, 1.1, 6); cdl(k, kg, u + s * 0.13, T + (s ? 0.314 : 0.334), 0, s ? 0.11 : 0.14); }
        web(k, [u, T + 0.2, 0], [u + 0.13, T + 0.36, 0.01], [u + 0.3, T + 0.01, 0.12], 3);
      }
      // the roast on its platter, a covered dish, fruit in a footed bowl, decanters, bread and cheese
      { const g = new THREE.CylinderGeometry(0.2, 0.17, 0.02, 12); g.scale(1.5, 1, 1); g.translate(0, T + 0.02, 0); k.add(g, SILVER, 0.95); }
      ico(k, 0.13, 0, T + 0.11, 0, 0x6a2a1a, 1, 1, 1.5, 0.75, 1); for (const s of [-1, 1]) { rod(k, [s * 0.1, T + 0.13, 0.08], [s * 0.2, T + 0.2, 0.14], 0.022, 0x6a2a1a, 1.15, 5, 0.012); ico(k, 0.016, s * 0.21, T + 0.21, 0.145, BONE, 1); ico(k, 0.022, s * 0.24, T + 0.045, (s + 0.4) * 0.07, 0x7a8a2a, 1); ico(k, 0.02, s * 0.2, T + 0.045, -0.1, 0xb04a1a, 1); }
      const ux = L * 0.12, vx = L * 0.37;
      k.cyl(0.16, 0.13, 0.016, ux, T + 0.012, 0, SILVER, 0.9, 10); lathe(k, [[0.14, 0], [0.14, 0.02], [0.12, 0.08], [0.07, 0.12], [0.02, 0.135], [0.012, 0.15], [0.025, 0.17], [0, 0.18]], ux, T + 0.028, 0, SILVER, 1.1, 8);
      lathe(k, [[0.07, 0], [0.07, 0.01], [0.02, 0.03], [0.02, 0.07], [0.1, 0.1], [0.15, 0.15], [0.16, 0.16]], -ux, T + 0.012, 0, GOLD, 0.9, 8);
      [[0xa01a1a, 0.05, 0.03], [0x9aa02a, -0.05, 0.04], [0xb0501a, 0, -0.06], [0xa01a1a, -0.03, -0.01], [0x3a1a4a, 0.07, -0.04]].forEach(([c, dx, dz], i) => ico(k, 0.045, -ux + dx, T + 0.18 + (i === 3 ? 0.05 : 0), dz, c, 1, i === 3 ? 1 : 0));
      for (let i = 0; i < 6; i++) ico(k, 0.02, -ux + 0.13 + (i % 2) * 0.025, T + 0.16 - (i >> 1) * 0.03, 0.06 + (i % 3) * 0.012, 0x3a1a4a, 1.2 + (i % 2) * 0.3);
      for (const [x, z, c] of [[vx, 0.1, WINE], [vx + 0.17, -0.06, 0x8a5a1a], [-vx, -0.08, WINE]]) { lathe(k, [[0.05, 0], [0.065, 0.02], [0.06, 0.1], [0.02, 0.15], [0.016, 0.21], [0.024, 0.22]], x, T + 0.012, z, c, 1.2, 7); gem(k, 0.022, x, T + 0.255, z, 0xb8d0d8, 1, 1.3); }
      { const g = new THREE.IcosahedronGeometry(0.08, 1); g.scale(1.7, 0.7, 1); g.rotateY(0.5); g.translate(-vx + 0.25, T + 0.06, 0.05); k.add(g, 0x9a6a3a, 1); for (let j = -1; j <= 1; j++) k.tilt(0.07, 0.006, 0.012, -vx + 0.25 + j * 0.06, T + 0.112, 0.05 - j * 0.03, 0, 1.2, 0x5a3a1a, 1); }
      k.cyl(0.11, 0.11, 0.012, -vx - 0.25, T + 0.012, 0.02, OAKL, 1, 8); { const g = new THREE.CylinderGeometry(0.09, 0.09, 0.06, 8, 1, false, 0, PI * 1.5); g.translate(-vx - 0.25, T + 0.054, 0.02); k.add(g, 0xc8a040, 1.2); } k.box(0.01, 0.006, 0.12, -vx - 0.18, T + 0.025, 0.1, SILVER);
      // a tureen at the far end with its ladle
      lathe(k, [[0.06, 0], [0.07, 0.015], [0.04, 0.03], [0.1, 0.07], [0.13, 0.12], [0.12, 0.15], [0.1, 0.17], [0.03, 0.2], [0.03, 0.22], [0, 0.225]], vx - 0.3, T + 0.012, 0, CREAM, 0.95, 8); torus(k, 0.125, 0.008, vx - 0.3, T + 0.135, 0, GOLD, 0.9, PI / 2, 0, 10, 4); rod(k, [vx - 0.25, T + 0.17, 0.05], [vx - 0.1, T + 0.26, 0.14], 0.007, SILVER, 1);
    }, w >= h ? 0 : 1),
    // a dining chair: turned front legs, a stuffed seat with brass nails, a buttoned back under a carved crest
    drChair: (def, w, h, place) => piece('f:chair', (k) => {
      for (const sx of [-0.19, 0.19]) {
        leg(k, sx, 0, 0.18, 0.4, 0.03, MAHOG, 1.2, 5, 0.2);
        beam(k, [sx, 0, -0.23], [sx, 0.42, -0.2], 0.045, 0.045, MAHOG, 1); k.box(0.05, 0.9, 0.05, sx, 0.42, -0.2, MAHOG, 1.05); k.cone(0.03, 0.06, sx, 1.32, -0.2, MAHOG, 1.3, 4);
        k.box(0.025, 0.03, 0.36, sx, 0.14, -0.01, MAHOG, 0.9);
      }
      k.box(0.36, 0.03, 0.025, 0, 0.14, 0, MAHOG, 0.95);
      k.box(0.46, 0.07, 0.44, 0, 0.38, 0, MAHOG, 1).box(0.43, 0.045, 0.41, 0, 0.45, 0.005, CRIMSON, 0.85).box(0.36, 0.025, 0.34, 0, 0.495, 0.005, CRIMSON, 1.05).box(0.435, 0.01, 0.01, 0, 0.45, 0.21, GOLD, 0.9);
      for (let i = 0; i < 6; i++) k.box(0.014, 0.014, 0.008, -0.18 + i * 0.072, 0.42, 0.221, BRASS, 1.4);
      // the back: rails, a pad with five buttons, the crest
      k.box(0.34, 0.05, 0.04, 0, 0.6, -0.2, MAHOG, 0.95).box(0.34, 0.6, 0.02, 0, 0.67, -0.195, CRIMSON, 0.78).box(0.28, 0.52, 0.02, 0, 0.71, -0.183, CRIMSON, 1);
      for (const [bx2, by] of [[0, 0.97], [-0.08, 1.1], [0.08, 1.1], [-0.08, 0.84], [0.08, 0.84]]) k.box(0.02, 0.02, 0.008, bx2, by, -0.171, CRIMSON, 0.4);
      k.box(0.34, 0.04, 0.045, 0, 1.27, -0.2, MAHOG, 1.1);
      const a = archGeo(0.46, 0.2, 0.04, 0.05); a.translate(0, 1.32, -0.2); k.add(a, MAHOG, 1); const a2 = archGeo(0.3, 0.12, 0.02, 0.02); a2.translate(0, 1.345, -0.17); k.add(a2, WOOD, 1.3);
      gem(k, 0.035, 0, 1.55, -0.2, GOLD, 1, 1.3); gem(k, 0.022, 0, 1.4, -0.155, GOLD, 0.9, 1);
    }, faceOf(place)),
    // a marble chimneypiece: fluted jambs on plinths, a carved frieze, a dentilled shelf; a grate of burning logs between
    // brass andirons, a fender and fire irons; a clock, vases and candlesticks on the shelf and a gilt glass above
    drFireplace: (def, w, h, place) => piece('f:fireplace', (k, kg, tk) => {
      const vein = (a, b, sh = 0.82) => beam(k, a, b, 0.012, 0.006, MARBLE, sh);
      k.box(1.9, 0.06, 0.62, 0, 0, 0, BLACKM, 1).box(1.82, 0.06, 0.56, 0, 0.06, 0, BLACKM, 1.5);
      for (const [x0, z0, x1, z1] of [[-0.8, 0.2, -0.5, 0.05], [-0.5, 0.05, -0.42, -0.1], [0.3, 0.25, 0.62, 0.1], [0.1, 0.22, 0.3, 0.25]]) beam(k, [x0, 0.121, z0], [x1, 0.121, z1], 0.006, 0.01, 0x8a8890, 0.8);
      for (const s of [-1, 1]) {
        const x = s * 0.75;
        k.box(0.34, 0.16, 0.49, x, 0.12, -0.05, MARBLE, 0.9).box(0.28, 0.82, 0.43, x, 0.28, -0.05, MARBLE, 1).box(0.3, 0.035, 0.45, x, 0.28, -0.05, MARBLE, 1.08).box(0.32, 0.04, 0.47, x, 1.06, -0.05, MARBLE, 1.08).box(0.34, 0.05, 0.49, x, 1.1, -0.05, MARBLE, 0.92);
        for (const t of [-0.07, 0, 0.07]) k.box(0.028, 0.62, 0.01, x + t, 0.38, 0.166, MARBLE, 0.74);
        // a scrolled console under the shelf
        k.box(0.16, 0.22, 0.08, x, 1.17, 0.2, MARBLE, 1.05).box(0.16, 0.08, 0.06, x, 1.31, 0.25, MARBLE, 1.1); ico(k, 0.06, x, 1.2, 0.24, MARBLE, 0.9, 0, 1.3, 1, 1);
        vein([x - 0.1, 0.5, 0.167], [x + 0.08, 0.78, 0.167]); vein([x + 0.08, 0.78, 0.167], [x + 0.03, 0.98, 0.167], 0.86); vein([x - 0.12, 0.2, 0.196], [x + 0.1, 0.24, 0.196], 0.75);
      }
      k.box(1.9, 0.26, 0.48, 0, 1.15, -0.05, MARBLE, 0.97).box(1.92, 0.025, 0.5, 0, 1.17, -0.05, GOLD, 0.7).box(0.64, 0.2, 0.02, 0, 1.2, 0.19, MARBLE, 1.1);
      { const g = new THREE.PlaneGeometry(0.2, 0.19); g.translate(0, 1.3, 0.202); tk.geo(g, 'carve'); }
      for (const s of [-1, 1]) { run(k, [[s * 0.13, 1.35, 0.205], [s * 0.2, 1.28, 0.205], [s * 0.27, 1.35, 0.205]], 0.014, MARBLE, 0.85); ico(k, 0.022, s * 0.29, 1.36, 0.205, MARBLE, 0.8); k.box(0.2, 0.14, 0.012, s * 0.48, 1.23, 0.19, MARBLE, 0.86); vein([s * 0.3, 1.2, 0.191], [s * 0.6, 1.36, 0.191], 0.8); }
      k.box(1.98, 0.04, 0.54, 0, 1.41, -0.03, MARBLE, 0.9).box(2.1, 0.06, 0.6, 0, 1.45, 0, MARBLE, 1.06).box(2.04, 0.012, 0.57, 0, 1.44, -0.01, MARBLE, 0.8);
      for (let i = 0; i < 19; i++) if (Math.abs(i - 9) !== 7) k.box(0.05, 0.035, 0.03, -0.9 + i * 0.1, 1.375, 0.225, MARBLE, 1.08);
      // the firebox: sooty brick, an iron frame, a basket grate
      k.box(1.2, 0.95, 0.12, 0, 0.12, -0.25, 0x0a0806).box(0.03, 0.95, 0.4, -0.59, 0.12, -0.05, 0x120e0c).box(0.03, 0.95, 0.4, 0.59, 0.12, -0.05, 0x120e0c);
      for (let r = 0; r < 6; r++) for (let c = 0; c < 4; c++) k.box(0.24, 0.1, 0.008, -0.42 + c * 0.28 + (r % 2) * 0.1 - 0.05, 0.16 + r * 0.14, -0.187, 0x2a1810, 0.6 + hash(r, c) * 0.5);
      k.box(1.24, 0.07, 0.04, 0, 1.03, 0.16, IRON, 1.3).box(0.05, 0.95, 0.04, -0.6, 0.12, 0.16, IRON, 1.3).box(0.05, 0.95, 0.04, 0.6, 0.12, 0.16, IRON, 1.3);
      for (let i = 0; i < 3; i++) barX(k, 0.012, 0.6, 0, 0.2 + i * 0.06, 0.1, IRON, 1.6, 4); for (const sx of [-0.3, 0.3]) k.box(0.025, 0.24, 0.025, sx, 0.12, 0.1, IRON, 1.5).box(0.02, 0.02, 0.3, sx, 0.18, -0.04, IRON, 1.3);
      for (let i = 0; i < 4; i++) { const g = new THREE.CylinderGeometry(0.05, 0.055, 0.56, 6); g.rotateZ(PI / 2); g.rotateY((i - 1.5) * 0.25); g.translate((i - 1.5) * 0.04, 0.25 + (i % 2) * 0.07 + (i === 3 ? 0.05 : 0), -0.08 + (i % 3) * 0.06); k.add(g, 0x2a1a10, 0.8 + (i % 2) * 0.4); }
      for (let i = 0; i < 9; i++) ico(kg, 0.03 + hash(i, 41) * 0.025, -0.24 + i * 0.06, 0.2 + hash(i, 42) * 0.04, -0.05 + hash(i, 43) * 0.12, i % 3 ? EMBER : 0xffa030, 0.7 + hash(i, 44) * 0.3);
      for (const [x, z, r, hh, c] of [[-0.12, -0.1, 0.11, 0.42, FLAME], [0.14, -0.06, 0.09, 0.34, 0xff7a2a], [0.02, -0.02, 0.07, 0.5, 0xffc860], [-0.22, -0.03, 0.05, 0.24, 0xff7a2a], [0.24, -0.1, 0.05, 0.22, FLAME], [0.05, -0.12, 0.05, 0.3, 0xffe090]]) kg.cone(r, hh, x, 0.3, z, c, 1, 6);
      // andirons, a pierced fender, the irons on their stand, a scuttle of coal
      for (const s of [-1, 1]) { lathe(k, [[0.03, 0], [0.04, 0.02], [0.018, 0.06], [0.03, 0.14], [0.04, 0.2], [0.018, 0.27], [0.018, 0.3], [0.04, 0.34], [0.045, 0.38], [0.02, 0.42], [0, 0.44]], s * 0.42, 0.14, 0.2, BRASS, 1.2, 6); for (const t of [-1, 1]) rod(k, [s * 0.42, 0.2, 0.2], [s * 0.42 + t * 0.06, 0.12, 0.24], 0.012, BRASS, 1); rod(k, [s * 0.42, 0.18, 0.2], [s * 0.42, 0.16, -0.1], 0.012, IRON, 1.4); }
      k.box(1.5, 0.02, 0.02, 0, 0.12, 0.29, BRASS, 0.9); barX(k, 0.013, 1.5, 0, 0.215, 0.29, BRASS, 1.3, 5);
      for (let i = 0; i <= 12; i++) k.box(0.012, 0.08, 0.012, -0.72 + i * 0.12, 0.14, 0.29, BRASS, 1.1);
      for (const s of [-1, 1]) { k.box(0.02, 0.1, 0.14, s * 0.75, 0.12, 0.23, BRASS, 1); ico(k, 0.022, s * 0.75, 0.23, 0.29, BRASS, 1.4); }
      k.cyl(0.07, 0.085, 0.02, 0.93, 0, 0.22, IRON, 1.4, 7).cyl(0.012, 0.012, 0.72, 0.93, 0.02, 0.22, IRON, 1.5, 4); barX(k, 0.008, 0.16, 0.93, 0.66, 0.22, IRON, 1.5, 4); ico(k, 0.025, 0.93, 0.76, 0.22, BRASS, 1.3);
      rod(k, [0.86, 0.66, 0.22], [0.84, 0.08, 0.26], 0.008, IRON, 1.6); k.box(0.012, 0.012, 0.05, 0.84, 0.09, 0.28, IRON, 1.6); ico(k, 0.018, 0.86, 0.68, 0.22, BRASS, 1.2);
      rod(k, [1.0, 0.66, 0.22], [1.01, 0.16, 0.25], 0.008, IRON, 1.6); k.tilt(0.07, 0.11, 0.012, 1.01, 0.05, 0.255, 0.1, 0, IRON, 1.8); ico(k, 0.018, 1.0, 0.68, 0.22, BRASS, 1.2);
      rod(k, [0.93, 0.6, 0.26], [0.93, 0.18, 0.3], 0.007, IRON, 1.6); k.cyl(0.02, 0.03, 0.1, 0.93, 0.07, 0.305, 0x3a2a1a, 1, 5);
      lathe(k, [[0.06, 0], [0.07, 0.01], [0.05, 0.04], [0.09, 0.14], [0.11, 0.22], [0.1, 0.23]], -0.93, 0, 0.24, COPPER, 0.9, 8); torus(k, 0.09, 0.006, -0.93, 0.25, 0.24, BRASS, 1, 0, 0, 8, 4, PI); for (let i = 0; i < 5; i++) ico(k, 0.035, -0.93 + (hash(i, 51) - 0.5) * 0.1, 0.22 + hash(i, 52) * 0.03, 0.24 + (hash(i, 53) - 0.5) * 0.1, 0x0c0c10, 1 + hash(i, 54));
      // on the shelf: a black marble clock, two vases, two candlesticks
      k.box(0.34, 0.03, 0.16, 0, 1.51, -0.08, BLACKM, 1.6).box(0.28, 0.14, 0.13, 0, 1.54, -0.08, BLACKM, 1.1); { const a = archGeo(0.22, 0.2, 0.09, 0.12); a.translate(0, 1.68, -0.08); k.add(a, BLACKM, 1.3); }
      disc(k, 0.075, 0.01, 0, 1.76, -0.016, BRASS, 1, 10); disc(k, 0.06, 0.01, 0, 1.76, -0.012, CREAM, 1, 10); k.box(0.008, 0.045, 0.004, 0, 1.76, -0.004, IRON).box(0.035, 0.008, 0.004, 0.015, 1.757, -0.004, IRON);
      for (const sx of [-0.12, 0.12]) k.cyl(0.012, 0.012, 0.14, sx, 1.54, -0.01, BRASS, 1.2, 5); for (const sx of [-0.14, 0.14]) for (const z of [-0.14, -0.02]) ico(k, 0.016, sx, 1.515, z, BRASS, 1.2); gem(k, 0.025, 0, 1.9, -0.08, BRASS, 1.2, 1.3);
      for (const s of [-1, 1]) {
        lathe(k, [[0.035, 0], [0.04, 0.01], [0.022, 0.035], [0.05, 0.08], [0.07, 0.14], [0.06, 0.2], [0.028, 0.25], [0.025, 0.28], [0.04, 0.3]], s * 0.55, 1.51, -0.08, 0x2a4a6a, 1.1, 8); torus(k, 0.07, 0.006, s * 0.55, 1.65, -0.08, GOLD, 1, PI / 2, 0, 8, 4); torus(k, 0.03, 0.005, s * 0.55, 1.765, -0.08, GOLD, 1, PI / 2, 0, 8, 4);
        lathe(k, [[0.04, 0], [0.045, 0.01], [0.015, 0.03], [0.012, 0.1], [0.022, 0.12], [0.012, 0.14], [0.012, 0.18], [0.03, 0.2]], s * 0.88, 1.51, -0.05, BRASS, 1.2, 6); cdl(k, kg, s * 0.88, 1.71, -0.05, 0.13 - (s + 1) * 0.02);
      }
      // the chimney breast, and a glass in a gilt frame
      k.box(1.0, 1.5, 0.1, 0, 1.53, -0.25, MARBLE, 0.8).box(1.06, 0.06, 0.12, 0, 1.51, -0.25, MARBLE, 0.9);
      k.box(0.6, 0.86, 0.012, 0, 1.98, -0.194, 0x26323a, 1).box(0.2, 0.5, 0.004, -0.1, 2.2, -0.187, 0x3a4a54, 1);
      for (const s of [-1, 1]) k.box(0.06, 0.94, 0.04, s * 0.32, 1.94, -0.19, GOLD, 0.9).box(0.02, 0.88, 0.05, s * 0.3, 1.97, -0.19, GOLD, 1.25);
      k.box(0.7, 0.06, 0.04, 0, 1.94, -0.19, GOLD, 0.85).box(0.7, 0.06, 0.04, 0, 2.84, -0.19, GOLD, 0.95).box(0.62, 0.02, 0.05, 0, 1.99, -0.19, GOLD, 1.25).box(0.62, 0.02, 0.05, 0, 2.83, -0.19, GOLD, 1.25);
      ico(k, 0.07, 0, 2.93, -0.18, GOLD, 1.15, 0, 1.6, 0.9, 0.4); for (const s of [-1, 1]) { ico(k, 0.04, s * 0.2, 2.91, -0.18, GOLD, 1, 0, 1.6, 0.7, 0.4); ico(k, 0.04, s * 0.33, 1.96, -0.17, GOLD, 1.2, 0, 1, 1, 0.5); ico(k, 0.04, s * 0.33, 2.86, -0.17, GOLD, 1.2, 0, 1, 1, 0.5); }
      vein([-0.45, 1.7, -0.199], [-0.38, 2.4, -0.199], 0.7); vein([0.42, 2.0, -0.199], [0.46, 2.9, -0.199], 0.7); vein([-0.38, 2.4, -0.199], [-0.46, 2.8, -0.199], 0.72);
    }, faceOf(place)),
    // a brass standard lamp arched over a chair: a weighted foot, a knopped stem, a fringed silk shade and its pull
    drLamp: (def, w, h, place) => piece('f:lamp', (k, kg) => {
      lathe(k, [[0.22, 0], [0.22, 0.02], [0.18, 0.045], [0.1, 0.06], [0.05, 0.09], [0.03, 0.16]], 0, 0, 0, GOLD, 0.8, 10);
      for (let i = 0; i < 3; i++) ico(k, 0.035, Math.cos(i * 2.094) * 0.19, 0.02, Math.sin(i * 2.094) * 0.19, GOLD, 0.6);
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0.06, 0), new THREE.Vector3(0, 1.9, 0), new THREE.Vector3(0, 1.6, 0.6));
      k.add(new THREE.TubeGeometry(curve, 14, 0.02, 6), GOLD, 0.9);
      for (const t of [0.1, 0.24, 0.5]) { const p = curve.getPoint(t); lathe(k, [[0.02, -0.04], [0.036, -0.015], [0.04, 0], [0.036, 0.015], [0.02, 0.04]], p.x, p.y, p.z, GOLD, 1.15, 6); }
      ico(k, 0.035, 0, 1.6, 0.6, GOLD, 1.1); k.cyl(0.012, 0.012, 0.06, 0, 1.54, 0.6, GOLD, 0.8, 4);
      // the shade: gored silk between gilt ribs, trimmed above and below
      lathe(k, [[0.225, 0], [0.2, 0.08], [0.15, 0.18], [0.09, 0.24], [0.07, 0.25]], 0, 1.3, 0.6, CREAM, 0.95, 12);
      for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2, c = Math.cos(a), s = Math.sin(a); run(k, [[c * 0.228, 1.3, 0.6 + s * 0.228], [c * 0.203, 1.38, 0.6 + s * 0.203], [c * 0.153, 1.48, 0.6 + s * 0.153], [c * 0.092, 1.54, 0.6 + s * 0.092]], 0.005, GOLD, 0.9, 3); }
      torus(k, 0.226, 0.008, 0, 1.3, 0.6, GOLD, 0.85, PI / 2, 0, 12, 4); torus(k, 0.075, 0.008, 0, 1.55, 0.6, GOLD, 0.85, PI / 2, 0, 8, 4);
      for (let i = 0; i < 24; i++) { const a = (i / 24) * PI * 2; k.cyl(0.005, 0.005, 0.07 + (i % 2) * 0.012, Math.cos(a) * 0.225, 1.3 - 0.07 - (i % 2) * 0.012, 0.6 + Math.sin(a) * 0.225, i % 2 ? GOLD : CREAM, 1, 3); }
      ico(kg, 0.07, 0, 1.4, 0.6, 0xffe0a0, 1, 1); k.cyl(0.02, 0.025, 0.08, 0, 1.46, 0.6, BRASS, 0.8, 5);
      k.box(0.003, 0.2, 0.003, 0.06, 1.16, 0.64, GOLD, 1.2); ico(k, 0.014, 0.06, 1.15, 0.64, GOLD, 1.3); k.cone(0.014, 0.05, 0.06, 1.09, 0.64, CRIMSON, 1.4, 4);
    }, faceOf(place)),
    // the kitchen range: cast-iron ovens in a stone base, pots on the hob over witch-blue fire, pans hung from a rail
    drRange: (def, w, h, place) => piece('f:range', (k, kg, tk) => {
      tk.box('stone', 2.9, 1.0, 0.8, 0, 0, -0.05, 1.2);
      k.box(2.95, 0.05, 0.85, 0, 1.0, -0.05, IRON, 1.2).box(2.99, 0.03, 0.89, 0, 1.05, -0.05, IRON, 1.7);
      k.box(2.8, 0.82, 0.02, 0, 0.1, 0.355, IRON, 1.3);
      for (const sx of [-0.9, 0, 0.9]) {
        // an oven door: framed, strap-hinged, a brass latch bar; the fire shows in the slot below
        k.box(0.62, 0.46, 0.03, sx, 0.34, 0.37, IRON, 1.8).box(0.5, 0.34, 0.012, sx, 0.4, 0.388, IRON, 1.2).box(0.4, 0.24, 0.012, sx, 0.45, 0.396, IRON, 2.1);
        for (const yy of [0.42, 0.7]) k.box(0.2, 0.03, 0.012, sx - 0.22, yy, 0.392, BRASS, 0.9).cyl(0.016, 0.016, 0.06, sx - 0.315, yy - 0.015, 0.392, BRASS, 1.2, 5);
        barX(k, 0.012, 0.2, sx + 0.16, 0.6, 0.425, BRASS, 1.3, 5); for (const t of [-0.08, 0.08]) k.box(0.016, 0.016, 0.04, sx + 0.16 + t, 0.592, 0.4, BRASS, 0.9);
        k.box(0.5, 0.12, 0.02, sx, 0.16, 0.37, IRON, 0.7); kg.box(0.42, 0.07, 0.01, sx, 0.185, 0.378, BLUEFIRE, 0.9); for (let j = 0; j < 6; j++) k.box(0.014, 0.09, 0.012, sx - 0.175 + j * 0.07, 0.175, 0.386, IRON, 1.8);
        k.box(0.5, 0.05, 0.02, sx, 0.84, 0.37, IRON, 1.9); for (const t of [-0.15, 0, 0.15]) ico(k, 0.014, sx + t, 0.865, 0.385, BRASS, 1.1);
      }
      barX(k, 0.014, 2.7, 0, 0.96, 0.46, BRASS, 1.3, 6); for (const sx of [-1.3, -0.45, 0.45, 1.3]) k.box(0.02, 0.02, 0.1, sx, 0.95, 0.41, BRASS, 0.9);
      // the hob: ring plates, a stockpot, a saucepan, a kettle and a skillet
      for (const sx of [-1, -0.3, 0.6, 1.15]) { k.cyl(0.21, 0.21, 0.012, sx, 1.08, 0.05, IRON, 2.2, 10).cyl(0.13, 0.13, 0.014, sx, 1.08, 0.05, IRON, 1.2, 8); if (sx < 1) for (let j = 0; j < 5; j++) kg.cone(0.03, 0.07, sx + Math.cos(j * 1.257) * 0.15, 1.09, 0.05 + Math.sin(j * 1.257) * 0.15, BLUEFIRE, 0.9, 4); }
      lathe(k, [[0.17, 0], [0.19, 0.02], [0.2, 0.26], [0.21, 0.27]], -1, 1.11, 0.05, COPPER, 0.9, 10); k.cyl(0.21, 0.215, 0.02, -1, 1.38, 0.05, COPPER, 1.15, 10).cyl(0.1, 0.19, 0.03, -1, 1.4, 0.05, COPPER, 1, 10); ico(k, 0.025, -1, 1.445, 0.05, BRASS, 1.2); for (const s of [-1, 1]) torus(k, 0.04, 0.01, -1 + s * 0.22, 1.32, 0.05, BRASS, 1, 0, PI / 2, 6, 4);
      lathe(k, [[0.13, 0], [0.15, 0.02], [0.15, 0.16], [0.16, 0.17]], -0.3, 1.11, 0.05, COPPER, 1.05, 9); k.cyl(0.14, 0.14, 0.01, -0.3, 1.25, 0.05, 0x6a3a1a, 1, 8); rod(k, [-0.16, 1.26, 0.1], [0.08, 1.3, 0.24], 0.014, IRON, 1.6); rod(k, [-0.34, 1.26, 0.05], [-0.2, 1.46, -0.08], 0.008, OAKL, 1);
      lathe(k, [[0.1, 0], [0.15, 0.03], [0.16, 0.1], [0.12, 0.18], [0.06, 0.21], [0.05, 0.23], [0, 0.235]], 0.6, 1.11, 0.05, IRON, 1.9, 9); run(k, [[0.74, 1.2, 0.05], [0.84, 1.24, 0.05], [0.88, 1.33, 0.05]], 0.016, IRON, 1.9); torus(k, 0.11, 0.01, 0.6, 1.3, 0.05, IRON, 2.2, 0, 0, 8, 4, PI); ico(k, 0.018, 0.6, 1.35, 0.05, BRASS, 1.2);
      k.cyl(0.17, 0.14, 0.04, 1.15, 1.1, 0.05, IRON, 1.6, 10).cyl(0.14, 0.14, 0.005, 1.15, 1.125, 0.05, 0x3a2a1a, 1, 8); rod(k, [1.26, 1.13, 0.16], [1.38, 1.15, 0.36], 0.013, IRON, 1.7); ico(k, 0.04, 1.12, 1.14, 0.03, 0xc8a040, 1.2, 0, 1, 0.4, 1); ico(k, 0.035, 1.2, 1.14, 0.09, CREAM, 1, 0, 1, 0.4, 1);
      // the iron back, a shelf on brackets, the flue
      k.box(2.7, 1.0, 0.3, 0, 1.08, -0.35, 0x1a1616).box(2.8, 0.06, 0.36, 0, 2.02, -0.33, IRON, 1.6);
      for (let i = 0; i < 9; i++) k.box(0.012, 0.9, 0.008, -1.2 + i * 0.3, 1.1, -0.197, IRON, 2);
      k.box(2.5, 0.04, 0.012, 0, 1.3, -0.196, IRON, 2).cyl(0.12, 0.14, 0.9, 1.15, 1.08, -0.3, IRON, 1.5, 8); torus(k, 0.135, 0.012, 1.15, 1.6, -0.3, IRON, 2.2, PI / 2, 0, 8, 4);
      // the rail: copper pans, a ladle, a skimmer and a colander on hooks
      barX(k, 0.02, 2.9, 0, 1.76, 0.1, IRON, 1.5, 6); for (const sx of [-1.4, 0, 1.4]) { beam(k, [sx, 1.77, 0.1], [sx, 1.9, -0.2], 0.03, 0.03, IRON, 1.4); ico(k, 0.03, sx, 1.77, 0.1, IRON, 1.8); }
      [[-1.15, 0.13, COPPER], [-0.72, 0.1, COPPER], [-0.36, 0.075, COPPER], [0.5, 0.11, IRON]].forEach(([x, r, c], i) => {
        const yy = 1.76 - 0.32 - r; k.box(0.008, 0.035, 0.008, x, 1.72, 0.1, IRON, 2).box(0.024, 0.3, 0.012, x, yy + r, 0.1, c === IRON ? IRON : BRASS, c === IRON ? 1.8 : 0.8);
        disc(k, r, 0.045, x, yy, 0.1, c, c === IRON ? 1.6 : 1, 10); disc(k, r * 0.86, 0.01, x, yy, 0.125, c, c === IRON ? 1 : 0.7 + i * 0.05, 10);
      });
      for (const [x, c] of [[0.12, SILVER], [0.9, SILVER]]) { k.box(0.008, 0.035, 0.008, x, 1.72, 0.1, IRON, 2).box(0.012, 0.3, 0.008, x, 1.42, 0.1, c, 0.8); }
      ico(k, 0.045, 0.12, 1.39, 0.1, SILVER, 0.9, 0, 1, 1, 0.8); disc(k, 0.06, 0.008, 0.9, 1.37, 0.1, SILVER, 0.75, 8);
      lathe(k, [[0.03, 0], [0.09, 0.03], [0.13, 0.11], [0.14, 0.12]], 1.25, 1.36, 0.1, COPPER, 1.2, 8); k.box(0.008, 0.035, 0.008, 1.25, 1.72, 0.1, IRON, 2); for (const s of [-1, 1]) rod(k, [1.25, 1.73, 0.1], [1.25 + s * 0.13, 1.48, 0.1], 0.005, IRON, 2, 3);
    }, faceOf(place)),
    // the cauldron slung from an iron tripod over blue flame: riveted, sooted, the green brew seething and slopping over
    drCauldron: () => piece('f:dcauldron', (k, kg) => {
      for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5, c = Math.cos(a), s = Math.sin(a); rod(k, [c * 0.7, 0, s * 0.7], [c * 0.65, 0.98, s * 0.65], 0.026, IRON, 1.3, 5); rod(k, [c * 0.65, 0.98, s * 0.65], [c * 0.05, 1.27, s * 0.05], 0.022, IRON, 1.5, 5); ico(k, 0.04, c * 0.65, 0.98, s * 0.65, IRON, 1.8); k.cyl(0.05, 0.07, 0.03, c * 0.7, 0, s * 0.7, IRON, 1.1, 6); }
      torus(k, 0.06, 0.014, 0, 1.24, 0, IRON, 1.8, PI / 2, 0, 8, 4); ico(k, 0.04, 0, 1.3, 0, IRON, 1.6);
      for (const s of [-1, 1]) { for (let j = 0; j < 5; j++) torus(k, 0.024, 0.007, s * (0.08 + j * 0.09), 1.2 - j * 0.052, 0, IRON, 2, PI / 2 * (j % 2), s * 0.5, 6, 4); torus(k, 0.05, 0.014, s * 0.56, 0.95, 0, IRON, 1.8, 0, 0, 8, 4); }
      lathe(k, [[0, 0.14], [0.22, 0.16], [0.42, 0.26], [0.56, 0.42], [0.6, 0.58], [0.57, 0.74], [0.5, 0.86], [0.53, 0.9], [0.58, 0.92], [0.58, 0.95], [0.5, 0.95], [0.48, 0.9]], 0, 0, 0, IRON, 1.1, 12);
      torus(k, 0.585, 0.02, 0, 0.74, 0, IRON, 1.6, PI / 2, 0, 16, 4);
      for (let i = 0; i < 12; i++) { const a = i * PI / 6; ico(k, 0.02, Math.cos(a) * 0.595, 0.8, Math.sin(a) * 0.595, IRON, 2.2); }
      for (let i = 0; i < 3; i++) { const a = i * 2.094 + 1.55; lathe(k, [[0.03, 0], [0.045, 0.02], [0.05, 0.14], [0.07, 0.22]], Math.cos(a) * 0.33, 0, Math.sin(a) * 0.33, IRON, 1.4, 5); }
      // the brew: bubbles, runs down the side, a ladle left in it
      kg.cyl(0.5, 0.5, 0.02, 0, 0.9, 0, 0x5aff8a, 0.6, 14);
      for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.1 + hash(i, 61) * 0.32; ico(kg, 0.03 + hash(i, 62) * 0.04, Math.cos(a) * r, 0.92, Math.sin(a) * r, 0x5aff8a, 0.75 + hash(i, 63) * 0.25, i % 3 ? 0 : 1, 1, 0.6, 1); }
      for (const [a, len] of [[0.4, 0.3], [2.5, 0.2], [4.3, 0.36]]) { kg.tilt(0.035, len, 0.012, Math.cos(a) * 0.592, 0.95 - len, Math.sin(a) * 0.592, 0, PI / 2 - a, 0x5aff8a, 0.55); ico(kg, 0.025, Math.cos(a) * 0.6, 0.95 - len, Math.sin(a) * 0.6, 0x5aff8a, 0.6); }
      rod(k, [0.2, 0.9, -0.2], [0.52, 1.22, -0.5], 0.014, OAKL, 0.9, 5);
      // logs and fire beneath
      for (let i = 0; i < 4; i++) { const g = new THREE.CylinderGeometry(0.05, 0.06, 0.7, 6); g.rotateZ(PI / 2); g.rotateY(i * 0.8); g.translate(0, 0.05 + (i % 2) * 0.04, 0); k.add(g, 0x2a1a10, 0.8 + (i % 2) * 0.4); }
      kg.cone(0.3, 0.3, 0, 0.02, 0, BLUEFIRE, 0.8, 7); for (let i = 0; i < 6; i++) { const a = i * 1.047; kg.cone(0.07, 0.16 + hash(i, 64) * 0.12, Math.cos(a) * 0.26, 0.06, Math.sin(a) * 0.26, i % 2 ? BLUEFIRE : 0xa8c0ff, 0.9, 5); ico(kg, 0.03, Math.cos(a + 0.5) * 0.36, 0.04, Math.sin(a + 0.5) * 0.36, EMBER, 0.8); }
    }),
    // a kitchen dresser-counter: panelled doors under a row of drawers, an oak top with bread board, bowl, jug and scales
    drCounter: (def, w, h, place) => piece('f:counter', (k) => {
      k.box(1.84, 0.1, 0.62, 0, 0, -0.02, MAHOG, 0.6).box(1.9, 0.75, 0.7, 0, 0.1, 0, MAHOG, 1).box(1.93, 0.04, 0.73, 0, 0.85, 0, OAKL, 0.8).box(1.97, 0.08, 0.77, 0, 0.89, 0, OAKL, 1.1);
      for (const sx of [-0.47, 0.47]) { panel(k, 0.84, 0.46, sx, 0.14, 0.352, WOOD, 1.1); ico(k, 0.022, sx - Math.sign(sx) * 0.34, 0.4, 0.385, BRASS, 1.3); k.box(0.03, 0.06, 0.012, sx + Math.sign(sx) * 0.4, 0.2, 0.36, BRASS, 0.8).box(0.03, 0.06, 0.012, sx + Math.sign(sx) * 0.4, 0.5, 0.36, BRASS, 0.8); }
      for (const sx of [-0.63, 0, 0.63]) { k.box(0.56, 0.16, 0.014, sx, 0.65, 0.352, WOOD, 0.7).box(0.52, 0.12, 0.016, sx, 0.67, 0.358, WOOD, 1.2); k.box(0.12, 0.03, 0.02, sx, 0.72, 0.372, BRASS, 1.2).box(0.14, 0.012, 0.012, sx, 0.745, 0.368, BRASS, 0.8); }
      k.box(1.9, 0.02, 0.012, 0, 0.615, 0.352, MAHOG, 1.5);
      // the bread board: a cut loaf, slices, the knife
      k.box(0.44, 0.03, 0.3, -0.45, 0.97, 0, 0x8a6a4a, 1).box(0.05, 0.03, 0.08, -0.7, 0.97, 0, 0x8a6a4a, 0.9);
      { const g = new THREE.IcosahedronGeometry(0.09, 1); g.scale(1.5, 0.8, 1); g.translate(-0.5, 1.06, -0.03); k.add(g, 0x9a6a3a, 1); } k.box(0.012, 0.11, 0.14, -0.365, 1.0, -0.03, CREAM, 0.95);
      for (let j = 0; j < 2; j++) k.tilt(0.12, 0.016, 0.13, -0.3 + j * 0.03, 1.0 + j * 0.016, 0.07, 0, 0.3 + j * 0.4, CREAM, 0.9 - j * 0.08);
      k.box(0.18, 0.006, 0.025, -0.45, 1.0, 0.11, SILVER, 1).box(0.09, 0.016, 0.022, -0.6, 1.0, 0.11, 0x2a1a10, 1);
      lathe(k, [[0.06, 0], [0.07, 0.01], [0.13, 0.07], [0.15, 0.1], [0.14, 0.1], [0.12, 0.07]], 0.12, 0.97, -0.08, CREAM, 0.9, 9); for (let j = 0; j < 4; j++) ico(k, 0.035, 0.12 + Math.cos(j * 1.6) * 0.05, 1.06, -0.08 + Math.sin(j * 1.6) * 0.05, j % 2 ? 0x8a4a2a : BONE, 1, 0, 1, 1.2, 1);
      lathe(k, [[0.05, 0], [0.07, 0.02], [0.08, 0.1], [0.05, 0.17], [0.045, 0.21], [0.06, 0.23]], 0.42, 0.97, 0.12, 0x4a6a8a, 1, 7); torus(k, 0.045, 0.01, 0.49, 1.1, 0.12, 0x4a6a8a, 0.9, 0, 0, 6, 4, PI);
      // brass scales
      k.box(0.22, 0.03, 0.1, 0.72, 0.97, -0.08, IRON, 1.6).cyl(0.012, 0.016, 0.22, 0.72, 1.0, -0.08, BRASS, 1.1, 5); beam(k, [0.58, 1.2, -0.08], [0.86, 1.23, -0.08], 0.012, 0.012, BRASS, 1.2); ico(k, 0.018, 0.72, 1.225, -0.08, BRASS, 1.4);
      for (const [x, yy] of [[0.58, 1.2], [0.86, 1.23]]) { for (const t of [-1, 1]) rod(k, [x, yy, -0.08], [x + t * 0.05, yy - 0.13, -0.08], 0.003, BRASS, 0.9, 3); k.cyl(0.06, 0.035, 0.016, x, yy - 0.145, -0.08, BRASS, 1.2, 8); }
      k.cyl(0.02, 0.025, 0.04, 0.58, 1.07, -0.08, IRON, 1.4, 6);
    }, faceOf(place)),
    // a great mahogany wardrobe: arched and fielded doors, a long drawer in the plinth, a broken pediment with an urn
    drWardrobe: (def, w, h, place) => piece('f:wardrobe', (k) => {
      for (const sx of [-0.82, 0.82]) for (const z of [-0.24, 0.26]) k.box(0.14, 0.06, 0.12, sx, 0, z, MAHOG, 0.7);
      k.box(1.86, 0.3, 0.64, 0, 0.05, 0, MAHOG, 0.9).box(1.9, 0.03, 0.66, 0, 0.35, 0, WOOD, 1.2).box(1.8, 1.52, 0.6, 0, 0.38, 0, MAHOG, 1);
      k.box(1.6, 0.2, 0.014, 0, 0.1, 0.322, WOOD, 0.7).box(1.54, 0.15, 0.016, 0, 0.125, 0.328, WOOD, 1.15);
      for (const sx of [-0.45, 0.45]) { k.box(0.1, 0.035, 0.012, sx, 0.19, 0.34, BRASS, 0.85); torus(k, 0.035, 0.007, sx, 0.185, 0.352, BRASS, 1.3, 0, 0, 8, 4, PI); }
      for (const s of [-1, 1]) {
        const sx = s * 0.42;
        const a = archGeo(0.78, 1.34, 1.02, 0.03); a.translate(sx, 0.46, 0.305); k.add(a, WOOD, 1.15);
        const b = archGeo(0.62, 1.18, 0.92, 0.02); b.translate(sx, 0.54, 0.322); k.add(b, MAHOG, 0.8);
        const c = archGeo(0.5, 1.06, 0.84, 0.02); c.translate(sx, 0.6, 0.334); k.add(c, WOOD, 1.3);
        const d = archGeo(0.34, 0.9, 0.74, 0.012); d.translate(sx, 0.68, 0.348); k.add(d, WOOD, 1.05);
        k.box(0.03, 0.1, 0.014, s * 0.07, 1.02, 0.325, BRASS, 0.85); gem(k, 0.016, s * 0.07, 1.1, 0.335, BRASS, 1.3, 1); torus(k, 0.028, 0.006, s * 0.07, 1.04, 0.34, BRASS, 1.3, 0, 0, 8, 4);
        for (const yy of [0.56, 1.05, 1.56]) k.cyl(0.012, 0.012, 0.09, s * 0.83, yy, 0.31, BRASS, 1.1, 5);
        // reeded quarter pilaster at the corner
        k.box(0.07, 1.4, 0.02, s * 0.865, 0.44, 0.305, WOOD, 1).box(0.012, 1.3, 0.012, s * 0.85, 0.49, 0.315, MAHOG, 0.6).box(0.012, 1.3, 0.012, s * 0.88, 0.49, 0.315, MAHOG, 0.6).box(0.09, 0.05, 0.03, s * 0.865, 1.84, 0.305, WOOD, 1.3).box(0.09, 0.06, 0.03, s * 0.865, 0.38, 0.305, WOOD, 0.9);
        // half of the pediment
        beam(k, [s * 0.92, 2.04, 0.26], [s * 0.2, 2.17, 0.26], 0.07, 0.1, MAHOG, 1.25); beam(k, [s * 0.92, 2.02, 0.2], [s * 0.2, 2.13, 0.2], 0.1, 0.06, MAHOG, 0.9); disc(k, 0.05, 0.1, s * 0.2, 2.16, 0.26, GOLD, 0.9, 8);
      }
      k.box(0.012, 1.36, 0.01, 0, 0.46, 0.322, 0x000000).box(0.03, 0.05, 0.012, 0.035, 0.92, 0.324, BRASS, 0.7);
      k.box(1.86, 0.04, 0.64, 0, 1.9, 0, WOOD, 1.1).box(1.92, 0.08, 0.68, 0, 1.94, 0, MAHOG, 1.25).box(1.88, 0.012, 0.69, 0, 1.955, 0, GOLD, 0.7);
      for (let i = 0; i < 15; i++) k.box(0.05, 0.03, 0.02, -0.84 + i * 0.12, 1.905, 0.325, MAHOG, 1.45);
      k.box(0.14, 0.08, 0.14, 0, 2.02, 0.24, MAHOG, 1.1); lathe(k, [[0.03, 0], [0.035, 0.01], [0.018, 0.03], [0.045, 0.06], [0.05, 0.08], [0.025, 0.1], [0.012, 0.11], [0, 0.12]], 0, 2.1, 0.24, GOLD, 0.95, 6);
      web(k, [-0.9, 2.02, 0.33], [-0.5, 2.1, 0.3], [-0.9, 1.7, 0.33], 3);
    }, faceOf(place)),
    // the pantry shelves: flour sacks, bottles, crates and cheeses, crocks with cloth caps; onions and herbs hung to dry
    drShelves: (def, w, h, place) => piece('f:shelves', (k) => {
      k.box(2.9, 2.0, 0.04, 0, 0, -0.275, WOOD, 0.9);
      for (let i = 1; i < 10; i++) k.box(0.012, 1.96, 0.008, -1.45 + i * 0.29, 0.02, -0.253, WOOD, 0.45);
      for (let s = 0; s < 5; s++) { k.box(2.9, 0.05, 0.55, 0, 0.05 + s * 0.45, 0, OAKL, 1).box(2.9, 0.06, 0.02, 0, 0.045 + s * 0.45, 0.27, OAKL, 0.75); if (s) for (const sx of [-0.7, 0.7]) k.tilt(0.03, 0.22, 0.03, sx, 0.05 + s * 0.45, -0.24, 2.2, 0, WOOD, 1.2); }
      for (const sx of [-1.43, 1.43]) k.box(0.06, 2.0, 0.55, sx, 0, 0, WOOD, 1.05).box(0.07, 2.0, 0.03, sx, 0, 0.27, WOOD, 1.3);
      // flour sacks, tied at the neck
      for (let i = 0; i < 6; i++) {
        const x = -1.1 + i * 0.44, sh = 0.9 + hash(i) * 0.2, lean = (hash(i, 71) - 0.5) * 0.12;
        ico(k, 0.2, x, 0.23, 0, 0xc8b898, sh, 1, 0.95, 0.7, 0.85); k.cyl(0.045, 0.08, 0.06, x + lean, 0.35, 0.04, 0xc8b898, sh * 0.9, 6); ico(k, 0.055, x + lean * 1.5, 0.42, 0.04, 0xc8b898, sh * 1.05, 0, 1.2, 0.6, 1.1); k.cyl(0.05, 0.05, 0.015, x + lean, 0.385, 0.04, 0x6a4a2a, 1, 6);
        if (i % 2) k.box(0.14, 0.09, 0.006, x, 0.18, 0.168, 0x6a1a1a, 0.9);
      }
      ico(k, 0.035, 1.28, 0.125, 0.2, 0x5a5650, 1, 0, 1, 0.9, 1.6); k.box(0.006, 0.006, 0.1, 1.3, 0.105, 0.3, 0x8a6a6a); ico(k, 0.012, 1.265, 0.15, 0.17, 0x5a5650, 1.3); ico(k, 0.012, 1.295, 0.15, 0.17, 0x5a5650, 1.3);
      // bottles, corked; one on its side
      for (let i = 0; i < 9; i++) {
        const x = -1.2 + i * 0.3, c = [0x1a3a1a, 0x1a3a1a, 0x3a2410, 0x1a3a1a, 0x4a0a14][i % 5], sh = 0.8 + hash(i, 72) * 0.5, hh = 0.9 + hash(i, 73) * 0.25;
        const g = new THREE.LatheGeometry([[0.05, 0], [0.055, 0.02], [0.055, 0.2 * hh], [0.022, 0.27 * hh], [0.02, 0.35 * hh], [0.026, 0.36 * hh]].map(([a, b]) => new THREE.Vector2(a, b)), 6);
        if (i === 6) { g.rotateZ(PI / 2); g.rotateY(0.4); g.translate(x + 0.1, 0.605, 0.08); k.add(g, c, sh); continue; }
        g.translate(x, 0.55, 0.05 + (i % 2) * 0.06); k.add(g, c, sh); k.box(0.02, 0.025, 0.02, x, 0.55 + 0.36 * hh, 0.05 + (i % 2) * 0.06, 0x8a6a4a, 1); if (i % 3 === 0) k.box(0.06, 0.07, 0.006, x, 0.6, 0.107 + (i % 2) * 0.06, CREAM, 0.85);
      }
      // slatted crates of apples and straw, two cheeses and a basket
      for (let i = 0; i < 3; i++) {
        const x = -1.05 + i * 0.52, sh = 0.9 + hash(i, 2) * 0.2;
        k.box(0.44, 0.3, 0.38, x, 1.0, 0, 0x2a1c10, 1);
        for (let j = 0; j < 3; j++) k.box(0.47, 0.075, 0.02, x, 1.01 + j * 0.105, 0.195, 0x5a4028, sh + j * 0.08);
        for (const t of [-0.21, 0.21]) k.box(0.03, 0.31, 0.03, x + t, 1.0, 0.2, 0x5a4028, sh * 1.2);
        for (let j = 0; j < 5; j++) ico(k, 0.055, x - 0.14 + (j % 3) * 0.14, 1.3 + (j % 2) * 0.02, -0.08 + (j >> 1) * 0.1, i === 1 ? 0xb8a060 : [0xa01a1a, 0x7a8a2a][j % 2], 0.9 + hash(j, i) * 0.3);
      }
      k.cyl(0.19, 0.19, 0.11, 0.62, 1.0, 0, 0xc8a040, 1, 10).cyl(0.17, 0.17, 0.1, 0.64, 1.11, 0.01, 0xb08a3a, 1.1, 10, 1); { const g = new THREE.CylinderGeometry(0.16, 0.16, 0.1, 10, 1, false, 0.6, PI * 1.6); g.translate(0.64, 1.26, 0.01); k.add(g, 0xc8a040, 1.15); }
      lathe(k, [[0.12, 0], [0.14, 0.02], [0.17, 0.16], [0.18, 0.17]], 1.14, 1.0, 0, 0x8a6a3a, 0.9, 8); torus(k, 0.175, 0.012, 1.14, 1.17, 0, 0x8a6a3a, 1.2, PI / 2, 0, 8, 4); torus(k, 0.15, 0.012, 1.14, 1.17, 0, 0x8a6a3a, 1.1, 0, 0, 8, 4, PI); for (let j = 0; j < 4; j++) ico(k, 0.05, 1.14 + Math.cos(j * 1.6) * 0.07, 1.17, Math.sin(j * 1.6) * 0.07, BONE, 0.95, 0, 1, 1.25, 1);
      // crocks and jars under cloth caps
      for (let i = 0; i < 8; i++) {
        const x = -1.2 + i * 0.34, c = [0x8a6a3a, 0x6a2a1a, 0xc8b898, 0x4a6a8a][i % 4], hh = 0.18 + hash(i, 74) * 0.08, r = 0.075 + hash(i, 75) * 0.02;
        lathe(k, [[r * 0.8, 0], [r, 0.02], [r * 1.05, hh * 0.6], [r * 0.8, hh], [r * 0.85, hh + 0.02]], x, 1.45, 0.05, c, 1, 7); k.cyl(r * 0.6, r * 0.95, 0.03, x, 1.45 + hh + 0.01, 0.05, CREAM, 0.9, 7); k.cyl(r * 0.87, r * 0.87, 0.01, x, 1.45 + hh + 0.006, 0.05, 0x6a4a2a, 1, 7);
        if (i % 2 === 0) k.box(0.07, 0.06, 0.006, x, 1.5, 0.05 + r * 1.02, CREAM, 0.9);
      }
      // strings of onions and bunches of herbs hung from the top shelf
      for (const x of [-0.95, 1.05]) { k.box(0.006, 0.34, 0.006, x, 1.5, 0.3, 0x8a7a5a); for (let j = 0; j < 6; j++) ico(k, 0.04, x + (j % 2 ? 0.03 : -0.03), 1.8 - j * 0.055, 0.3 + (j % 3) * 0.012, x < 0 ? 0xb07a3a : BONE, 0.85 + (j % 2) * 0.25, 0, 1, 1.15, 1); }
      for (const x of [-0.2, 0.25]) { k.box(0.006, 0.08, 0.006, x, 1.77, 0.3, 0x8a7a5a); for (let j = 0; j < 5; j++) rod(k, [x, 1.78, 0.3], [x + (j - 2) * 0.035, 1.56 + (j % 2) * 0.03, 0.3 + (j % 3 - 1) * 0.02], 0.012, 0x3a4a1a, 0.8 + j * 0.1, 3, 0.004); }
      web(k, [1.4, 1.84, 0.26], [1.0, 1.84, 0.26], [1.4, 1.5, 0.26], 4);
    }, faceOf(place)),
    // three casks on a cradle: bellied staves under iron hoops, bunged, the lower two tapped; a tankard and a puddle
    drCasks: () => piece('f:casks', (k) => {
      for (const z of [-0.18, 0.18]) { k.box(1.1, 0.06, 0.08, 0, 0, z, WOOD, 0.9); for (const s of [-1, 1]) k.tilt(0.1, 0.12, 0.08, s * 0.5, 0.05, z, 0, 0, WOOD, 1.1).tilt(0.1, 0.07, 0.08, 0, 0.05, z, 0, 0, WOOD, 1); }
      [[-0.265, 0.3, 0], [0.265, 0.3, 0], [0, 0.755, 0]].forEach(([x, y, z], n) => {
        const g = new THREE.LatheGeometry([[0.2, -0.31], [0.24, -0.2], [0.26, -0.07], [0.26, 0.07], [0.24, 0.2], [0.2, 0.31]].map(([a, b]) => new THREE.Vector2(a, b)), 12); g.rotateX(PI / 2); g.rotateZ(n * 0.4); g.translate(x, y, z); k.add(g, 0x5a3a20, 0.95 + n * 0.08);
        for (const [dz, r] of [[-0.27, 0.218], [-0.14, 0.252], [0.14, 0.252], [0.27, 0.218]]) torus(k, r, 0.012, x, y, z + dz, IRON, 1.5, 0, 0, 12, 4);
        for (const s of [-1, 1]) { disc(k, 0.195, 0.02, x, y, z + s * 0.285, 0x6a4a2a, 1.05 - n * 0.06, 12); for (const t of [-0.09, 0, 0.09]) k.box(0.006, Math.sqrt(0.036 - t * t) * 1.9, 0.004, x + t, y - Math.sqrt(0.036 - t * t) * 0.95, z + s * 0.296, 0x2a1a10, 1); }
        for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2 + n * 0.4; k.box(0.006, 0.006, 0.24, x + Math.cos(a) * 0.259, y + Math.sin(a) * 0.259, z, 0x2a1a10, 1); }
        if (n < 2) { rod(k, [x, y - 0.1, z + 0.29], [x, y - 0.1, z + 0.4], 0.016, BRASS, 1.2, 5); k.box(0.016, 0.06, 0.016, x, y - 0.1, z + 0.36, BRASS, 0.9).box(0.05, 0.014, 0.014, x, y - 0.04, z + 0.36, BRASS, 1.3).cyl(0.012, 0.012, 0.04, x, y - 0.14, z + 0.39, BRASS, 1, 4); }
        else { k.cyl(0.03, 0.035, 0.03, x, y + 0.255, z, 0x8a6a4a, 1, 6); k.box(0.1, 0.05, 0.004, x, y + 0.04, z + 0.297, CREAM, 0.8); }
        k.box(0.07, 0.008, 0.004, x - 0.02, y + 0.08, z + 0.297, CREAM, 0.9).box(0.008, 0.06, 0.004, x - 0.03, y + 0.05, z + 0.297, CREAM, 0.9);
      });
      k.cyl(0.09, 0.11, 0.004, -0.265, 0, 0.4, 0x3a0a10, 1, 8).box(0.006, 0.12, 0.006, -0.265, 0.02, 0.39, 0x3a0a10, 1.2);
      lathe(k, [[0.045, 0], [0.05, 0.01], [0.042, 0.1], [0.046, 0.11], [0.04, 0.11], [0.036, 0.02]], 0.3, 0, 0.42, 0x8a8a90, 1, 7); torus(k, 0.03, 0.007, 0.345, 0.06, 0.42, 0x8a8a90, 0.9, 0, 0, 6, 4, PI);
    }),
    // the kitchen table: turned legs, a drawer, a slatted shelf below; the green bottle among the chopping and baking
    drPrepTable: (def, w, h, place) => piece('f:prep', (k) => {
      k.box(1.8, 0.05, 0.7, 0, 0.81, 0, OAKL, 1.05).box(1.74, 0.03, 0.64, 0, 0.78, 0, OAKL, 0.8);
      for (const [x, z] of [[-0.8, -0.28], [0.8, -0.28], [-0.8, 0.28], [0.8, 0.28]]) leg(k, x, 0, z, 0.78, 0.048, WOOD, 1.1, 6, 0.2);
      for (const z of [-0.28, 0.28]) k.box(1.52, 0.1, 0.03, 0, 0.67, z, WOOD, 0.95); for (const x of [-0.8, 0.8]) k.box(0.03, 0.1, 0.48, x, 0.67, 0, WOOD, 0.95);
      k.box(0.5, 0.08, 0.02, 0.3, 0.68, 0.29, WOOD, 1.25); ico(k, 0.022, 0.3, 0.72, 0.31, BRASS, 1.2);
      for (let i = 0; i < 4; i++) k.box(1.56, 0.02, 0.1, 0, 0.2, -0.21 + i * 0.14, OAKL, 0.75 + (i % 2) * 0.12); for (const x of [-0.8, 0.8]) k.box(0.03, 0.04, 0.5, x, 0.17, 0, WOOD, 0.9);
      lathe(k, [[0.12, 0], [0.14, 0.02], [0.15, 0.16], [0.16, 0.17]], -0.35, 0.22, 0, COPPER, 0.9, 9); for (const s of [-1, 1]) torus(k, 0.03, 0.008, -0.35 + s * 0.16, 0.34, 0, BRASS, 1, 0, PI / 2, 6, 4);
      lathe(k, [[0.1, 0], [0.13, 0.03], [0.15, 0.12], [0.16, 0.13]], 0.3, 0.22, 0.02, 0x8a6a3a, 0.85, 8); for (let j = 0; j < 4; j++) ico(k, 0.05, 0.3 + Math.cos(j * 1.6) * 0.06, 0.36, 0.02 + Math.sin(j * 1.6) * 0.06, 0x7a5a3a, 0.9 + j * 0.08);
      // the green bottle
      const T = 0.86;
      k.cyl(0.06, 0.07, 0.22, 0.2, T, 0, 0x2aff6a, 0.45, 8).cyl(0.03, 0.06, 0.04, 0.2, T + 0.22, 0, 0x2aff6a, 0.42, 8).cyl(0.025, 0.03, 0.08, 0.2, T + 0.24, 0, 0x2aff6a, 0.45, 6).box(0.03, 0.035, 0.03, 0.2, T + 0.32, 0, 0x8a6a4a, 1).box(0.08, 0.09, 0.006, 0.2, T + 0.06, 0.066, CREAM, 0.85);
      // a chopping board: cleaver, carrots, a cut cabbage, an onion
      k.box(0.46, 0.035, 0.32, -0.5, T, 0, 0x8a6a4a, 1).box(0.46, 0.006, 0.01, -0.5, T + 0.032, 0.05, 0x5a4028, 1).box(0.2, 0.006, 0.01, -0.45, T + 0.032, -0.06, 0x5a4028, 1);
      k.tilt(0.004, 0.13, 0.2, -0.66, T + 0.03, 0.02, 0, 0.3, SILVER, 1).tilt(0.02, 0.025, 0.14, -0.63, T + 0.12, 0.17, 0, 0.3, 0x2a1a10, 1.2);
      for (let j = 0; j < 3; j++) { const g = new THREE.ConeGeometry(0.02, 0.17, 5); g.rotateZ(PI / 2); g.rotateY(0.3 + j * 0.2); g.translate(-0.5 + j * 0.02, T + 0.055, 0.09 - j * 0.045); k.add(g, 0xd0641a, 1); ico(k, 0.02, -0.58 + j * 0.01, T + 0.06, 0.12 - j * 0.03, 0x3a6a1a, 1); }
      ico(k, 0.1, -0.1, T + 0.075, 0.12, 0x5a8a3a, 1, 1, 1, 0.8, 1); ico(k, 0.07, -0.12, T + 0.09, 0.14, 0x8ab05a, 1, 0, 1, 0.8, 1); ico(k, 0.04, -0.33, T + 0.065, -0.07, 0x8a3a1a, 1, 0, 1, 1.1, 1);
      // a mixing bowl and spoon, a rolling pin in spilt flour, mortar and pestle
      lathe(k, [[0.07, 0], [0.08, 0.012], [0.15, 0.09], [0.17, 0.12], [0.155, 0.12], [0.13, 0.09]], 0.58, T, -0.06, CREAM, 0.9, 9); k.cyl(0.13, 0.13, 0.004, 0.58, T + 0.09, -0.06, 0xd8c8a0, 1, 8); rod(k, [0.56, T + 0.1, -0.06], [0.76, T + 0.24, 0.1], 0.01, OAKL, 1.1, 4);
      k.cyl(0.2, 0.22, 0.004, 0.6, T, 0.2, CREAM, 1.05, 9); barX(k, 0.03, 0.26, 0.6, T + 0.034, 0.2, OAKL, 1.2, 7); barX(k, 0.012, 0.42, 0.6, T + 0.034, 0.2, OAKL, 0.9, 5);
      lathe(k, [[0.04, 0], [0.05, 0.01], [0.065, 0.07], [0.07, 0.08], [0.055, 0.08], [0.04, 0.03]], -0.05, T, -0.18, STONE, 1.2, 7); rod(k, [-0.05, T + 0.04, -0.18], [0.02, T + 0.15, -0.14], 0.014, STONE, 1.5, 5);
      k.box(0.2, 0.3, 0.012, -0.905, 0.5, 0.05, CREAM, 0.85).box(0.2, 0.02, 0.014, -0.906, 0.56, 0.05, CRIMSON, 1.2);
    }, faceOf(place)),
  };
}
