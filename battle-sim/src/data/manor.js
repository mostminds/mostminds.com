// Morgrain Manor: a field battle fought over the manor house of Morgrain, laid out from its architectural plan.
//
// The house, in its own tiles (the map adds MANOR_ORIGIN; the north-west corner of the house is (0, 0)):
//
//   x:  0  4        23 24   36 37       58  62
//   y 0 |  porch niche (north terrace gate at 28..32)  |
//   15  ==== north front ====  (the porch opens onto the courtyard)
//       | stairs room | Central   | Doubtful library   |
//       | (spiral     | Courtyard | (crates = shelves) |
//   41  ======== partition: openings at 8..12, 24..30, 46..50 ========
//       | bay  |        BANQUET HALL, two long tables      | bay  |
//       | (W)  |   (barricades = tables, passable cover)   | (E)  |
//   71  ==== bay walls ====
//   88  ======== south front: the main door (a gate) at 28..30 ========
//       the Grand Foyer (23..35, 76..87) lies inside the south front; the forecourt is beyond it, to the south.
//
// The geometry does not depend on the seed: the seed picks the armies and the scenery. Walls are 'wall' pieces
// (four tiles each), the door a 'castleGate'; furniture is what the structure list already has (barricades for
// the banquet tables, crates for the library shelves, a fountain, pillars and statues). The garrison starts spread
// over the rooms' posts; the attackers deploy in the forecourt (engine/manor.js).

export const MANOR_SIZE = 144;
export const MANOR_ORIGIN = { x: 40, y: 16 }; // the house's north-west corner, on the map

// the rooms, in house tiles: { x, y, w, h }
export const ROOMS = {
  stairs: { x: 5, y: 16, w: 15, h: 25 },
  court: { x: 21, y: 16, w: 14, h: 25 },
  library: { x: 36, y: 16, w: 22, h: 25 },
  hall: { x: 5, y: 42, w: 53, h: 46 },
  foyer: { x: 23, y: 76, w: 13, h: 12 },
  porch: { x: 24, y: 1, w: 13, h: 14 },
  bayW: { x: 1, y: 55, w: 3, h: 16 },
  bayE: { x: 59, y: 55, w: 3, h: 16 },
};

/**
 * ctx: { r (rng with int/pick/chance), seed, defId, attId, D, A, site, muster, leaderOf, encodeMask,
 *        structures (STRUCTURES), fp (footprint fn) }
 * returns { name, mode, seed, site, defender, attacker, scn } like the other generators.
 */
export function generateManor(ctx) {
  const { r, seed, defId, attId, D, A, site, muster, leaderOf, encodeMask, fp } = ctx;
  const S = MANOR_SIZE, ox = MANOR_ORIGIN.x, oy = MANOR_ORIGIN.y;
  const occ = new Uint8Array(S * S);   // 1 = built (structures, grounds kept clear)
  const paths = new Uint8Array(S * S); // floors and the drive, for drawing
  const out = [];
  const points = [];

  // place a structure at map tile (x, y); `force` skips the overlap check (for wall pieces that meet)
  const place = (type, x, y, extra = {}, force = false) => {
    const [w, h] = fp(type, extra.rot || 0);
    if (x < 0 || y < 0 || x + w > S || y + h > S) return false;
    if (!force) for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (occ[j * S + i]) return false;
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) occ[j * S + i] = 1;
    out.push({ type, x, y, rot: 0, ...extra });
    return true;
  };
  // the same, in house tiles
  const put = (type, lx, ly, extra = {}, force = false) => place(type, lx + ox, ly + oy, extra, force);

  // a wall along a row (horizontal: row `fixed`, columns from..to) or a column (vertical), with openings
  const wall = (horiz, fixed, from, to, gaps = []) => {
    const cuts = [];
    let cur = from;
    for (const [a, b] of [...gaps].sort((p, q) => p[0] - q[0])) {
      if (a > cur) cuts.push([cur, Math.min(a, to)]);
      cur = Math.max(cur, b);
    }
    if (cur < to) cuts.push([cur, to]);
    for (const [a, b] of cuts) {
      if (b - a < 4) continue;
      const at = (p) => (horiz ? put('wall', p, fixed, { rot: 0 }, true) : put('wall', fixed, p, { rot: 1 }, true));
      for (let p = a; p + 4 <= b; p += 4) at(p);
      if ((b - a) % 4) at(b - 4); // the last piece lies over the one before it, so no gap is left
    }
  };

  // ---- the shell ----
  wall(true, 0, 23, 37, [[28, 33]]);            // the porch's north wall, open to the terrace
  wall(false, 23, 0, 15);                       // the porch's west and east walls
  wall(false, 37, 0, 15);
  wall(true, 15, 4, 58, [[24, 37]]);            // the north front, open onto the porch and courtyard
  wall(false, 4, 15, 88, [[54, 71]]);           // the west front, open to the west bay
  wall(false, 58, 15, 88, [[54, 71]]);          // the east front, open to the east bay
  wall(true, 88, 4, 58, [[28, 31]]);            // the south front: the main door
  put('castleGate', 28, 88, {}, true);
  put('castleTower', 1, 12, {}, true);          // the two round towers at the north corners
  put('castleTower', 59, 12, {}, true);

  // the bays: alcoves cut into the east and west walls
  wall(false, 0, 54, 72); wall(true, 54, 0, 4); wall(true, 71, 0, 4);
  wall(false, 62, 54, 72); wall(true, 54, 59, 63); wall(true, 71, 59, 63);

  // ---- the rooms ----
  wall(true, 41, 4, 58, [[8, 13], [24, 31], [46, 51]]); // the partition: the banquet hall's openings
  wall(false, 20, 16, 41);                              // the courtyard's west wall
  wall(false, 35, 16, 41);                              // and its east wall

  // ---- the furniture ----
  // the banquet hall: two long tables of barricades (passable cover), the crowd can walk between them
  for (const cx of [12, 16, 44, 48]) for (let y = 47; y <= 71; y += 3) put('barricade', cx, y, { rot: 1 });
  put('pillar', 23, 80); put('pillar', 35, 80);                 // the foyer's columns
  put('statue', 25, 90); put('statue', 33, 90);                 // flanking the main door, outside
  put('tower', 9, 24);                                           // the spiral stair, a lookout with a ladder
  put('crates', 6, 18); put('crates', 6, 19); put('crates', 18, 18); put('crates', 18, 19);
  put('fountain', 26, 26);                                       // the courtyard's fountain
  for (const [px, py] of [[22, 18], [33, 18], [22, 38], [33, 38]]) put('pillar', px, py);
  for (const cx of [39, 44, 49, 54]) for (let y = 18; y <= 36; y += 3) put('crates', cx, y); // the library's shelves
  put('statue', 26, 3); put('statue', 34, 3);                    // the porch

  // ---- the grounds: woods to the east and west, the gardens to the north, the forecourt kept open ----
  const trees = ['tree', 'tree', 'pine'];
  const inHouse = (x, y) => x >= ox - 3 && x < ox + 67 && y >= oy - 14 && y < oy + 95;
  const inForecourt = (x, y) => x >= ox - 12 && x < ox + 74 && y >= oy + 90;
  for (let k = 0; k < 2200; k++) {
    const x = r.int(1, S - 2), y = r.int(1, S - 2);
    if (inHouse(x, y) || inForecourt(x, y)) continue;
    place(r.pick(trees), x, y, {});
  }

  // ---- floors (for drawing) and the drive up to the door ----
  const floor = (rr) => { for (let j = rr.y; j < rr.y + rr.h; j++) for (let i = rr.x; i < rr.x + rr.w; i++) paths[(j + oy) * S + i + ox] = 1; };
  for (const k of Object.keys(ROOMS)) floor(ROOMS[k]);
  for (let y = 88; y < 128; y++) for (let x = 27; x < 32; x++) paths[(y + oy) * S + x + ox] = 1;

  // ---- rally points: the garrison's posts and headquarters in the rooms; the host's camps in the forecourt ----
  const P = (lx, ly, side, role, name) => points.push({ x: lx + ox, y: ly + oy, side, role, name });
  P(29, 82, 1, 'post', 'Grand Foyer');
  P(30, 56, 1, 'post', 'Banquet Hall');
  P(27, 33, 1, 'post', 'Central Courtyard');
  P(12, 22, 1, 'post', 'Spiral Stairs');
  P(46, 30, 1, 'post', 'Doubtful Library');
  P(30, 8, 1, 'post', "Master's Terrace");
  P(2, 62, 1, 'post', 'West Bay');
  P(60, 62, 1, 'post', 'East Bay');
  P(30, 66, 1, 'hq', 'Banquet Hall');
  P(16, 102, 0, 'camp', 'Forecourt camp');
  P(44, 102, 0, 'camp', 'Forecourt camp');
  P(30, 116, 0, 'hq', 'Forecourt');

  // ---- the armies: the garrison as in any settlement, the host with the edge the site gives it ----
  const pts = site.points;
  const garrison = muster(D.army, pts / (D.cost || 1), r);
  const host = muster({ ...A.army, ...A.assault }, (pts * site.edge) / (A.cost || 1), r);
  const sides = [
    { name: `${A.adj} host`, posture: 'attack', groups: host, placed: [], leader: leaderOf(attId), faction: attId },
    { name: 'Morgrain garrison', posture: 'defend', groups: garrison, placed: [], leader: leaderOf(defId), faction: defId },
  ];
  const biome = r.pick(D.biomes);
  const look = D.look || defId;
  return {
    name: `Morgrain Manor: ${A.adj} assault on the ${D.adj.toLowerCase()} household`,
    mode: 'field', seed, site: 'manor', defender: defId, attacker: attId,
    scn: {
      size: S, shape: 'plains', biome, terrainSeed: 1 + r.int(0, 9998),
      roads: encodeMask(paths), relief: { hills: 0.25, cliffs: 0.1 },
      structures: out.map((st) => ({ ...st, style: defId, look })),
      sides, points, manor: true, style: defId, look, maxTicks: 4500,
    },
  };
}
