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
              for (const s of [-1, 1]) { ico(k, 0.02, s * 0.76, y + 0.243, z - 0.135, BRASS, 1.3); baluster(k, s * 1.35, y + 0.22, z, 0.56, 0.04, MAHOG, 1.15); }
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
            beam(k, [s * 1.35, 0.74, 1.4], [s * 1.35, 2.5, -1.0], 0.1, 0.05, WOOD, 1.15); beam(k, [s * 1.35, 0.775, 1.4], [s * 1.35, 2.535, -1.0], 0.06, 0.035, WOOD, 1.4);
            k.box(0.14, 0.34, 0.14, s * 1.35, 2.2, -1.2, MAHOG, 1.05).box(0.18, 0.03, 0.18, s * 1.35, 2.5, -1.2, WOOD, 1.25);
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
          finial(k, 0, H, 0, 0.1, GOLD, 0.95, 8);
          let prev = null;
          for (let i = 0; i < 12; i++) {
            const a = i * 0.55, y = i * 0.16, c = Math.cos(a), s = Math.sin(a), top = [c * 1.3, y + 0.76, s * 1.3];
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
        k.box(0.42, 0.22, 0.6, x, 0, 0, HONEY, 0.7).box(0.38, 0.05, 0.56, x, 0.22, 0, HONEY, 0.85);
        k.box(0.4, 0.05, 0.58, x, H - 0.86, 0, HONEY, 0.9).box(0.44, 0.07, 0.62, x, H - 0.81, 0, HONEY, 0.75);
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
      lathe(k, [[0, 0], [0.03, 0.02], [0.055, 0.07], [0.03, 0.13], [0.025, 0.2], [0.07, 0.26], [0.09, 0.34], [0.04, 0.42], [0.03, 0.5], [0.06, 0.54], [0.03, 0.6], [0.02, 0.7], [0.035, 0.73], [0, 0.76]], 0, y - 0.82, 0, GOLD, 0.85, 8);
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
      gem(k, 0.05, 0, y - 0.89, 0, CRYSTAL, 1, 2); for (let i = 0; i < 5; i++) { const a = i * 1.257; gem(k, 0.016, Math.cos(a) * 0.06, y - 0.8, Math.sin(a) * 0.06, CRYSTAL, 0.85, 1.5); }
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
      ico(kg, 0.16, 0, 1.4, 0, ARC, 1, 1); ico(kg, 0.1, 0, 1.4, 0, 0xe8d0ff, 1, 1); ico(kg, 0.24, 0, 1.4, 0, 0x4a2a8a, 0.35, 1);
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
  };
}
