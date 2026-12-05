// The Morgrain Bathhouse: the second map of the Morgrain Manor mode. "The Grand Karazhan Bathhouse and Thermal
// Sanctum", drawn from its plan, north up:
//
//                        Astral Relaxation Lounge (tea and tonic bar, astronomy alcove)
//   Obsidian Thermal  --  Central Reflecting Atrium (the dark pool, iron walkways)  --  Starlight Cold Plunge
//   Caldarium                 Cedar and Slate Sauna Wing                                 Rotunda
//   Arcane Steam and          Massage and Alchemical Mud Suites                          Cascading Mineral
//   Aromatherapy Chambers          (the main door, south)                                Grotto
//        Shadow-Hound Walk                                                    Westwind Cellar Court
//                                    the host forms up in the south
//
// It is built with the estate's kit (manorKit in data/manor.js) and run by the same engine (engine/manor.js):
// most rally points start unclaimed, and the retainers of each room side with whoever takes it.
import { manorKit } from './manor.js';

export const BATH_SIZE = 160;
const GRASS = 0, DEEP = 3, FORD = 4; // as in terrain.js
const DEPLOY = { x: 48, y: 136, w: 64, h: 20 };
const POOL = { x: 70, y: 50, w: 22, h: 14 };                 // the reflecting pool
const CALD = { cx: 31, cy: 57, r: 17 };                      // the octagon of the Caldarium
const PLUNGE = { cx: 131, cy: 57, r: 14 };                   // the Cold Plunge Rotunda
const GROT = { cx: 130.5, cy: 98.5 };                        // the grotto's plunge pool
const GBOX = { x0: 113, y0: 73, x1: 150, y1: 108 };
const DIP = { x: 69, y: 80, w: 5, h: 5 };                    // the sauna's cold dip
const MID = [{ cx: 123.5, cy: 93, r: 2.3 }, { cx: 138, cy: 92.5, r: 2 }]; // the grotto's middle basins

const oct = (c, x, y, R) => { const dx = Math.abs(x + 0.5 - c.cx), dy = Math.abs(y + 0.5 - c.cy); return Math.max(dx, dy) <= R && dx + dy <= R * 1.414; };
const dist = (c, x, y) => Math.hypot(x + 0.5 - c.cx, y + 0.5 - c.cy);
/** the three door lanes of a round room: east, south and west of its centre */
const lane = (c, x, y, w = 3) => { const dx = x + 0.5 - c.cx, dy = y + 0.5 - c.cy; return Math.abs(dy) < w || (Math.abs(dx) < w && dy > 0); };
/** the grotto's steps: 0 on its floor, 1..3 on the terraces that climb to the north and east */
function grotLevel(x, y) {
  if (x < GBOX.x0 || x >= GBOX.x1 || y < GBOX.y0 || y >= GBOX.y1) return 0;
  const dx = x + 0.5 - GROT.cx, dy = y + 0.5 - GROT.cy, d = Math.hypot(dx, dy);
  if (Math.abs(dx) < 3 && dy < 0) return 0;          // the gorge down from the rotunda
  if (Math.abs(dy - 1.5) < 3 && dx < 0) return 0;    // the passage from the mud suites
  return d > 20 ? 3 : d > 16 ? 2 : d > 12 ? 1 : 0;
}

export function bathTerrain(S) {
  const t = new Uint8Array(S * S).fill(GRASS);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let v = GRASS;
    if (x >= POOL.x && x < POOL.x + POOL.w && y >= POOL.y && y < POOL.y + POOL.h) v = DEEP;
    else if (dist(CALD, x, y) <= 6.5) v = FORD;
    else if (dist(PLUNGE, x, y) <= 4.2) v = DEEP;
    else if (dist(PLUNGE, x, y) <= 6.4) v = FORD;
    else if (dist(GROT, x, y) <= 4.2) v = DEEP;
    else if (dist(GROT, x, y) <= 6) v = FORD;
    else if (MID.some((m) => dist(m, x, y) <= m.r)) v = FORD;
    else if (x >= DIP.x && x < DIP.x + DIP.w && y >= DIP.y && y < DIP.y + DIP.h) v = FORD;
    t[y * S + x] = v;
  }
  return t;
}

export function generateBathhouse(ctx) {
  const { r, seed, defId, attId, D, A, site, muster, leaderOf, encodeMask } = ctx;
  const S = BATH_SIZE, T = bathTerrain(S);
  const { occ, paths, out, points, perks, residents, place, floor, road, run, P, perk, folk } = manorKit(ctx, S, T);
  /** an inner wall of dark gothic masonry */
  const wall = (horiz, fixed, from, to, gaps = []) => run('gothicWall', horiz, fixed, from, to, gaps, 8);
  const pets = [];
  const pet = (unit, spots, rad = 7) => { for (const [x, y] of spots) pets.push({ unit, x, y, r: rad }); };
  /** every tile of a box that `pred` picks, laid as the fewest rectangles of a stretching piece */
  const area = (type, x0, y0, x1, y1, pred) => {
    const open = new Map();
    for (let y = y0; y < y1; y++) {
      const seen = new Set();
      for (let x = x0, start = -1; x <= x1; x++) {
        const inside = x < x1 && pred(x, y);
        if (inside && start < 0) start = x;
        if (!inside && start >= 0) {
          const key = `${start}:${x - start}`; seen.add(key);
          if (open.has(key)) open.get(key).wid++; else open.set(key, { x: start, y, len: x - start, wid: 1 });
          start = -1;
        }
      }
      for (const [key, q] of [...open]) if (!seen.has(key)) { place(type, q.x, q.y, { len: q.len, wid: q.wid }, true); open.delete(key); }
    }
    for (const q of open.values()) place(type, q.x, q.y, { len: q.len, wid: q.wid }, true);
  };
  const blocks = (x0, y0, x1, y1, pred) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (pred(x, y)) place('manorBlock', x, y, {}, true); };
  const put = (type, x, y, extra) => place(type, x, y, extra, true);
  const cw = (horiz, fixed, from, to, gaps) => run('gothicRampart', horiz, fixed, from, to, gaps);

  // =====================================================================================================
  // THE MAIN RANGE: lounge, atrium, sauna wing and suites, inside castle walls whose tops are a roof walk
  // =====================================================================================================
  cw(true, 20, 52, 110);
  cw(false, 52, 21, 111, [[54, 60], [82, 86]]);
  cw(false, 109, 21, 111, [[54, 60], [98, 102]]);
  cw(true, 111, 52, 110, [[80, 83]]);
  put('gothicGate', 80, 111, { side: 1 });
  for (const [tx, ty] of [[50, 18], [109, 18], [50, 111], [109, 111]]) put('gothicTower', tx, ty);
  for (const [sx, sy] of [[54, 109], [106, 109], [54, 74], [106, 74]]) place('stairs', sx, sy);
  floor(53, 21, 56, 90);

  // ---- the Astral Relaxation Lounge: two raised wings of dark marble either side of the aisle ----
  place('tierObsidian1', 56, 23, { len: 21, wid: 13 });
  place('tierObsidian1', 86, 23, { len: 20, wid: 13 });
  for (let x = 55; x <= 106; x += 4) if (x < 77 || x > 85) put('lancet', x, 21);
  put('lancet', 79, 21); put('lancet', 83, 21);
  for (const [a, b] of [[56, 77], [86, 106]]) run('balustrade', true, 35, a, b, [[a + 8, a + 12]], 6);
  for (let x = 58; x <= 104; x += 6) if (Math.abs(x - 81) > 3) place('gothicPillar', x, 37);
  // the tea and tonic bar (west wing)
  for (const bx of [59, 63, 67]) { put('tonicBar', bx, 26); put('manorShelf', bx, 23); }
  put('hookahLounge', 60, 30); put('hookahLounge', 66, 31); put('hookahLounge', 72, 29); put('candelabra', 57, 33); put('candelabra', 75, 24);
  // the astronomy alcove (east wing)
  put('orrery', 94, 26); put('astrolabe', 95, 31); put('curioCabinet', 89, 23); put('curioCabinet', 100, 23); put('bookcase', 104, 25); put('bookcase', 104, 29); put('bookcase', 87, 31);
  put('hookahLounge', 100, 30); put('candelabra', 87, 24); put('candelabra', 104, 33);
  place('manorThrone', 80, 23); place('candelabra', 78, 25); place('candelabra', 83, 25);
  for (const [bx, by] of [[77, 22], [85, 22], [77, 34], [85, 34], [56, 22], [106, 22]]) place('brazier', bx, by);
  put('steamUrn', 57, 30); put('steamUrn', 75, 33); put('steamUrn', 87, 34); put('steamUrn', 105, 24);
  place('cascade', 71, 37, { len: 4 }); place('cascade', 89, 37, { len: 4 });       // water walls falling toward the atrium
  pet('manor_whitePeacock', [[70, 33], [92, 34]], 6); pet('manor_whiteTiger', [[100, 32], [62, 32]], 5);
  P(81, 29, 1, 'hq', 'Astral Relaxation Lounge');
  P(66, 36, 2, 'post', 'Tea & Tonic Bar');
  P(96, 36, 2, 'post', 'Astronomy Alcove');
  folk('manor_muse', 'bar', [[60, 28], [64, 28], [68, 28], [72, 32], [62, 31], [70, 25]]);
  folk('manor_vintner', 'bar', [[58, 25], [62, 25], [66, 25]]);
  folk('manor_courtesan', 'astral', [[90, 28], [98, 28], [102, 31], [92, 32], [98, 30], [90, 25], [101, 26]], 'manor_starWeaver');
  folk('manor_archivist', 'astral', [[88, 29], [103, 27], [97, 24]]);
  perk('Tea & Tonic Bar', { supply: 25, residents: 'bar', lore: 'feast', text: 'The tea and tonic bar: its cellar, the Lyric Muses of the Velvet Opera and the vintners' });
  perk('Astronomy Alcove', { residents: 'astral', lore: 'storm', mage: 'manor_magus', text: 'The astronomy alcove: the Astral Courtesans become Star-Weavers, and the Astral Magus and his archivists join them' });

  // ---- the Central Reflecting Atrium: the dark pool, the iron walkways across it, the colonnade above ----
  place('ironWalk1', 80, 47, { len: 2, wid: 20 });
  put('ironWalk1', 67, 56, { len: 28, wid: 2 });
  for (const py of [48, 65]) for (const px of [70, 75, 86, 91]) place('gothicPillar', px, py);
  for (const px of [68, 93]) for (const py of [50, 53, 60, 63]) place('gothicPillar', px, py);
  for (const [ax, ay] of [[75, 53], [86, 53], [75, 60], [86, 60]]) put('astrolabe', ax, ay);
  for (const gx of [54, 55, 106, 107]) run('manorGallery', false, gx, 39, 75);
  for (const [cx, cy] of [[58, 40], [103, 40], [58, 73], [103, 73], [64, 57], [97, 57]]) place('candelabra', cx, cy);
  for (const [sx, sy] of [[62, 44], [99, 44], [62, 69], [99, 69]]) place('statuary', sx, sy);
  for (const [fx, fy] of [[59, 46], [100, 46], [59, 64], [100, 64]]) place('grandFountain', fx, fy);
  for (const [bx, by] of [[73, 52], [88, 52], [73, 61], [88, 61], [78, 54], [83, 59], [77, 62], [84, 51]]) put('bubbler', bx, by);
  for (const wy of [42, 51, 62, 71]) { place('wallFountain', 57, wy); place('wallFountain', 104, wy); }
  for (const [ux, uy] of [[66, 39], [95, 39], [66, 74], [95, 74], [68, 57], [93, 56]]) place('steamUrn', ux, uy);
  for (const [bx, by] of [[72, 48], [89, 48], [72, 65], [89, 65]]) place('brazier', bx, by);
  pet('manor_peacock', [[64, 42], [97, 42], [64, 70], [97, 70], [76, 45]], 8); pet('manor_panther', [[60, 60], [101, 52]], 6);
  P(81, 42, 1, 'post', 'Upper Colonnade');
  P(81, 70, 2, 'post', 'Central Reflecting Atrium');
  folk('manor_automaton', 'atrium', [[66, 48], [95, 48], [66, 65], [95, 65]]);
  folk('manor_mirror', 'atrium', [[72, 67], [89, 67], [60, 57], [101, 57], [70, 46], [91, 46]]);
  perk('Central Reflecting Atrium', { residents: 'atrium', lore: 'storm', assets: 'poolBeast', text: 'The atrium: the Clockwork and Mirror Automata wake, and the thing in the reflecting pool obeys' });

  // ---- the Cedar and Slate Sauna Wing ----
  wall(true, 76, 53, 109, [[78, 85], [57, 61], [100, 104]]);
  for (const wx of [66, 76, 86, 96]) wall(false, wx, 77, 93, [[83, 87]]);
  wall(true, 93, 53, 109, [[78, 85], [57, 61], [100, 104]]);
  for (const [bx, by] of [[54, 78], [54, 91], [62, 91], [88, 78], [88, 91], [98, 78], [104, 78], [98, 91], [104, 91]]) place('theatreBench', bx, by);
  for (const [vx, vy] of [[59, 84], [91, 81], [91, 89], [102, 82], [102, 88], [71, 88]]) place('steamVent', vx, vy);
  place('candelabra', 77, 78); place('candelabra', 85, 91);
  for (const [ux, uy] of [[54, 85], [64, 78], [87, 79], [94, 91], [107, 85], [77, 91]]) place('steamUrn', ux, uy);
  for (const [bx, by] of [[70, 81], [72, 83], [71, 82]]) put('bubbler', bx, by);
  place('wallFountain', 71, 78); place('brazier', 85, 78); place('brazier', 77, 79);
  P(81, 85, 2, 'post', 'Cedar & Slate Sauna Wing');
  folk('manor_warden', 'sauna', [[56, 80], [62, 80], [56, 88], [62, 88], [89, 85], [93, 85], [99, 85], [105, 85], [70, 90], [73, 90]]);
  perk('Cedar & Slate Sauna Wing', { residents: 'sauna', lore: 'death', supply: 10, text: 'The sauna wing: the Obsidian Wardens ground their halberds for a new master' });

  // ---- the Private Massage and Alchemical Mud Suites, and the reception hall behind the main door ----
  wall(false, 71, 94, 111, [[100, 104]]);
  wall(false, 91, 94, 111, [[100, 104]]);
  wall(true, 102, 53, 71, [[60, 64]]);
  wall(true, 102, 92, 109, [[98, 102]]);
  for (const mx of [55, 59, 63, 67]) place('massageTable', mx, 95);
  for (const mx of [94, 98, 102, 106]) place('massageTable', mx, 95);
  for (const [cx, cy] of [[55, 105], [61, 107], [67, 105], [94, 105], [100, 107], [105, 104]]) place('manorCauldron', cx, cy);
  place('alchemyBench', 56, 109); place('alchemyBench', 96, 109); place('candelabra', 69, 100); place('candelabra', 93, 97);
  place('tonicBar', 73, 97); place('statuary', 73, 108); place('statuary', 89, 108); place('candelabra', 88, 96);
  place('grandFountain', 80, 97);
  for (const [ux, uy] of [[54, 100], [69, 95], [93, 100], [107, 101], [54, 109], [107, 109]]) place('steamUrn', ux, uy);
  for (const [bx, by] of [[73, 95], [89, 95], [76, 109], [86, 109]]) place('brazier', bx, by);
  place('wallFountain', 72, 104); place('wallFountain', 90, 104);
  pet('manor_peacock', [[76, 100], [86, 106]], 5);
  P(81, 104, 1, 'post', 'Thermal Reception');
  P(62, 99, 2, 'post', 'Massage & Mud Suites');
  folk('manor_dancer', 'suites', [[56, 106], [64, 109], [68, 108], [95, 99], [100, 99], [105, 99], [96, 107], [104, 108]]);
  perk('Massage & Mud Suites', { residents: 'suites', lore: 'earth', mage: 'manor_mudMage', text: 'The mud suites: the Shadow-Veiled Dancers, and the Mud-Alchemist with her elementals of clay' });

  // =====================================================================================================
  // THE OBSIDIAN THERMAL CALDARIUM (west): an octagon of black basalt, its tiers stepping down to the spring
  // =====================================================================================================
  {
    const c = CALD, x0 = 13, y0 = 39, x1 = 49, y1 = 75;
    blocks(x0, y0, x1, y1, (x, y) => oct(c, x, y, 17) && !oct(c, x, y, 15.6) && !lane(c, x, y));
    area('tierBasalt2', x0, y0, x1, y1, (x, y) => oct(c, x, y, 15.6) && !oct(c, x, y, 12.5) && !lane(c, x, y));
    area('tierBasalt1', x0, y0, x1, y1, (x, y) => oct(c, x, y, 12.5) && !oct(c, x, y, 9.5) && !lane(c, x, y));
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (oct(c, x, y, 17)) floor(x, y, 1, 1);
    for (let k = 0; k < 8; k++) {
      const a = (k + 0.5) * (Math.PI / 4);
      put('steamVent', Math.floor(c.cx + Math.cos(a) * 14), Math.floor(c.cy + Math.sin(a) * 14));
      put('candelabra', Math.floor(c.cx + Math.cos(a) * 10.8), Math.floor(c.cy + Math.sin(a) * 10.8));
    }
    for (const [sx, sy] of [[25, 51], [36, 51], [25, 62], [36, 62]]) place('gothicPillar', sx, sy);
    for (let k = 0; k < 14; k++) { const a = k * 2.4, rad = 1 + (k % 5) * 1.15; put('bubbler', Math.floor(c.cx + Math.cos(a) * rad), Math.floor(c.cy + Math.sin(a) * rad)); }
    for (let k = 0; k < 8; k++) { const a = k * (Math.PI / 4) + 0.2; if (k % 2) put('statuary', Math.floor(c.cx + Math.cos(a) * 11.2), Math.floor(c.cy + Math.sin(a) * 11.2)); else put('brazier', Math.floor(c.cx + Math.cos(a) * 8.4), Math.floor(c.cy + Math.sin(a) * 8.4)); }
    for (const [wx, wy] of [[22, 44], [39, 44], [22, 69], [39, 69]]) put('waterfall', wx, wy);
    wall(true, 53, 48, 52); wall(true, 60, 48, 52); floor(47, 54, 6, 6);          // the passage to the atrium
    P(31, 48, 2, 'post', 'Obsidian Thermal Caldarium');
    perk('Obsidian Thermal Caldarium', { mage: 'manor_emberMatron', supply: 10, text: 'The caldarium: the Ember-Matron and her elementals of the hot spring' });
  }

  // ---- the Arcane Steam and Aromatherapy Chambers (south-west), under the Caldarium ----
  wall(false, 27, 75, 78); wall(false, 34, 75, 78); floor(28, 74, 6, 5);
  wall(true, 78, 14, 49, [[28, 34]]); wall(true, 97, 14, 49, [[28, 34]]);
  wall(false, 14, 79, 97); wall(false, 48, 79, 97, [[82, 86]]);
  wall(false, 26, 79, 97, [[82, 85], [91, 94]]); wall(false, 36, 79, 97, [[82, 85], [91, 94]]);
  wall(true, 88, 15, 26); wall(true, 88, 37, 48);
  wall(true, 81, 49, 52); wall(true, 86, 49, 52); floor(48, 82, 5, 4);            // the passage to the sauna wing
  floor(14, 78, 35, 20);
  for (const [cx, cy] of [[19, 82], [19, 91], [41, 91], [42, 80]]) place('manorCauldron', cx, cy);
  for (const [vx, vy] of [[16, 80], [24, 86], [16, 95], [24, 90], [38, 95], [46, 90], [38, 80], [46, 87]]) place('steamVent', vx, vy);
  for (const [bx, by] of [[16, 86], [21, 95], [42, 95]]) place('alchemyBench', bx, by);
  place('theatreBench', 16, 79); place('theatreBench', 40, 89); place('candelabra', 30, 80); place('candelabra', 31, 95);
  for (const [ux, uy] of [[15, 79], [25, 79], [15, 96], [25, 89], [37, 79], [47, 96], [37, 89], [47, 79], [28, 86], [34, 86]]) place('steamUrn', ux, uy);
  place('wallFountain', 20, 89); place('wallFountain', 42, 79); place('brazier', 28, 79); place('brazier', 33, 96);
  P(31, 91, 2, 'post', 'Arcane Steam Chambers');
  folk('manor_lotus', 'steam', [[17, 84], [22, 81], [23, 84], [17, 93], [22, 93], [39, 93], [45, 93], [39, 83], [44, 84]]);
  perk('Arcane Steam Chambers', { supply: 20, residents: 'steam', lore: 'nature', text: 'The steam chambers: their oils and salts, and the Lotus Attendants, who mend the wounded' });

  // =====================================================================================================
  // THE STARLIGHT COLD PLUNGE ROTUNDA (east): the glacial pool under its dome, ringed by changing alcoves
  // =====================================================================================================
  {
    const c = PLUNGE, x0 = 116, y0 = 42, x1 = 146, y1 = 72;
    blocks(x0, y0, x1, y1, (x, y) => dist(c, x, y) <= 14 && dist(c, x, y) > 12.7 && !lane(c, x, y));
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (dist(c, x, y) <= 14) floor(x, y, 1, 1);
    for (let k = 0; k < 8; k++) {
      const a = (k + 0.5) * (Math.PI / 4);
      for (const rad of [9.6, 10.6, 11.6, 12.4]) put('manorBlock', Math.floor(c.cx + Math.cos(a) * rad), Math.floor(c.cy + Math.sin(a) * rad));
      put('candelabra', Math.floor(c.cx + Math.cos(a) * 7.6), Math.floor(c.cy + Math.sin(a) * 7.6));
    }
    for (const [deg, type] of [[45, 'statuary'], [135, 'statuary'], [225, 'wallFountain'], [315, 'wallFountain'], [270, 'wallFountain']]) { const a = (deg * Math.PI) / 180; put(type, Math.floor(c.cx + Math.cos(a) * 11.4), Math.floor(c.cy + Math.sin(a) * 11.4)); }
    for (let k = 0; k < 6; k++) { const a = k * 1.05; put('bubbler', Math.floor(c.cx + Math.cos(a) * 2.6), Math.floor(c.cy + Math.sin(a) * 2.6)); }
    for (let k = 0; k < 4; k++) { const a = k * (Math.PI / 2) + Math.PI / 4; put('brazier', Math.floor(c.cx + Math.cos(a) * 8.6), Math.floor(c.cy + Math.sin(a) * 8.6)); }
    put('glassDome', 124, 50, { len: 14, wid: 14 });
    wall(true, 53, 110, 118); wall(true, 60, 110, 118); floor(110, 54, 8, 6);      // the passage from the atrium
    floor(128, 71, 6, 3);
    P(131, 48, 2, 'post', 'Starlight Cold Plunge');
    perk('Starlight Cold Plunge', { mage: 'manor_frostMage', assets: 'plungeBeast', text: 'The cold plunge: the Rime-Seer, his rime elementals and the horned whale of the glacial pool' });
  }

  // ---- the Cascading Mineral Grotto (south-east): limestone steps, waterfalls, basins and the grotto plunge ----
  {
    const g = GBOX;
    for (const [type, lv] of [['tierLime3', 3], ['tierLime2', 2], ['tierLime1', 1]]) area(type, g.x0, g.y0, g.x1, g.y1, (x, y) => grotLevel(x, y) === lv);
    for (const a of [-2.9, -2.6, -2.3, -2.0, -1.2, -0.95, -0.7, -0.45, -0.2, 0.05, 0.3]) for (const rad of [12.6, 16.6, 20.6]) {
      const x = Math.floor(GROT.cx + Math.cos(a) * rad), y = Math.floor(GROT.cy + Math.sin(a) * rad);
      if (grotLevel(x, y) > 0) put('waterfall', x, y);
    }
    floor(g.x0, g.y0, g.x1 - g.x0, g.y1 - g.y0); floor(110, 97, 4, 6);
    for (const [sx, sy] of [[119, 104], [141, 104], [124, 86], [137, 86]]) place('candelabra', sx, sy);
    for (const [bx, by] of [[129, 96], [132, 99], [128, 100], [131, 101], [123, 93], [138, 92], [130, 94]]) put('bubbler', bx, by);
    for (const [sx, sy] of [[116, 103], [144, 106], [126, 108], [135, 108]]) place('statuary', sx, sy);
    place('steamUrn', 122, 97); place('steamUrn', 139, 97);
    pet('manor_silverFox', [[120, 106], [141, 102]], 6); pet('manor_whitePeacock', [[125, 104]], 5);
    P(130, 106, 2, 'post', 'Cascading Mineral Grotto');
    folk('manor_diver', 'grotto', [[119, 99], [121, 103], [140, 100], [142, 96], [118, 95], [139, 104], [124, 89], [136, 90]]);
    perk('Cascading Mineral Grotto', { mage: 'manor_waterMage', residents: 'grotto', lore: 'water', assets: 'grottoBeast', text: 'The grotto: the Tide-Witch, the Abyssal Divers and the many-armed thing of the plunge' });
  }

  // =====================================================================================================
  // OUTSIDE: the hound walk and the cellar court either side of the approach, the host in the south
  // =====================================================================================================
  run('ironFence', true, 104, 18, 47, [[30, 35]], 6); run('ironFence', true, 124, 18, 47, [[30, 35]], 6);
  run('ironFence', false, 18, 105, 124, [], 6); run('ironFence', false, 46, 105, 124, [[112, 117]], 6);
  for (const [kx, ky] of [[21, 107], [21, 112], [21, 118], [41, 107], [41, 119], [27, 120]]) place('kennel', kx, ky);
  place('theatreBench', 36, 106); place('weaponRack', 30, 121); place('candelabra', 32, 110);
  P(32, 114, 2, 'post', 'Shadow-Hound Walk');
  folk('manor_mastiff', 'hounds', [[24, 108], [24, 113], [24, 119], [39, 108], [39, 120], [30, 119], [26, 110], [38, 111]]);
  folk('manor_handler', 'hounds', [[22, 110], [43, 110], [43, 121], [23, 122]]);
  folk('manor_owl', 'hounds', [[19, 105], [45, 105], [45, 123]]);
  perk('Shadow-Hound Walk', { residents: 'hounds', lore: 'death', text: 'The hound walk: the Shadow-Hound Handlers, their black mastiffs and their owls' });

  run('gardenWall', true, 114, 114, 147, [[127, 133]], 6); run('gardenWall', true, 132, 114, 147, [[127, 133]], 6);
  run('gardenWall', false, 114, 115, 132, [[121, 125]], 6); run('gardenWall', false, 146, 115, 132, [], 6);
  for (const [cx, cy] of [[116, 116], [117, 116], [116, 117], [143, 116], [144, 116], [144, 117], [116, 130], [117, 130], [143, 130], [144, 130], [144, 129]]) place('crates', cx, cy);
  place('feastTable', 119, 127); place('feastTable', 136, 117); place('manorShelf', 138, 129); place('manorShelf', 121, 116); place('weaponRack', 141, 124, { rot: 1 });
  place('tent', 137, 126);
  floor(115, 115, 31, 17);
  P(130, 123, 2, 'post', 'Westwind Cellar Court');
  folk('manor_mariner', 'court', [[118, 119], [121, 119], [118, 122], [141, 120], [141, 123], [138, 121]]);
  folk('manor_vintner', 'court', [[120, 129], [125, 129], [135, 119], [139, 119]]);
  perk('Westwind Cellar Court', { supply: 35, residents: 'court', lore: 'feast', text: 'The cellar court: the Westwind vintage, the guild artisans who build defences, and the Sable Mariners' });

  // the approach and the host's ground
  floor(79, 112, 5, 26);
  road(81, 124, 46, 114, 3); road(81, 124, 114, 123, 3);
  road(31, 98, 32, 104, 3); road(130, 108, 130, 114, 3);
  for (const [sx, sy] of [[77, 114], [85, 114], [77, 124], [85, 124]]) place('statuary', sx, sy);
  place('grandFountain', 72, 117); place('grandFountain', 87, 117); place('grandFountain', 123, 120);
  for (const [bx, by] of [[77, 112], [85, 112], [78, 130], [84, 130]]) place('brazier', bx, by);
  for (const [sx, sy] of [[70, 126], [92, 126], [64, 114], [98, 114], [50, 100], [112, 108]]) place('statuary', sx, sy);
  pet('manor_peacock', [[70, 122], [92, 121], [66, 128], [128, 127]], 8); pet('manor_whiteStag', [[58, 124], [102, 128]], 9); pet('manor_panther', [[136, 124]], 5);
  // floor mosaics, laid last under whatever stands on them
  for (const [mx, my] of [[78, 30], [78, 39], [78, 68], [78, 80], [78, 103]]) put('mosaicGreat', mx, my);
  for (const [mx, my] of [[58, 52], [100, 52], [58, 58], [100, 58], [29, 82], [29, 90], [58, 82], [90, 83], [100, 83], [60, 96], [98, 96], [129, 109], [30, 111]]) put('mosaic', mx, my);
  P(80, 150, 0, 'hq', 'South approach');
  P(60, 146, 0, 'camp', 'West camp');
  P(100, 146, 0, 'camp', 'East camp');

  // ---- the woods: everywhere that is not a place, a path or the host's ground ----
  const KEEP = [[48, 16, 66, 100], [11, 37, 42, 64], [110, 40, 42, 72], [15, 101, 35, 27], [111, 111, 39, 25], [DEPLOY.x - 6, DEPLOY.y - 4, DEPLOY.w + 12, DEPLOY.h + 8]];
  const clear = (x, y) => KEEP.some(([kx, ky, kw, kh]) => x >= kx && y >= ky && x < kx + kw && y < ky + kh);
  const pathNear = (x, y) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (paths[(y + j) * S + x + i]) return true; return false; };
  for (let k = 0, n = 0; k < 5000 && n < 520; k++) {
    const x = r.int(2, S - 3), y = r.int(2, S - 3);
    if (clear(x, y) || pathNear(x, y) || occ[y * S + x]) continue;
    if (place(r.chance(0.3) ? 'pine' : 'tree', x, y)) n++;
  }

  // ---- what lives in the pools (src/engine/deep.js): each obeys whoever holds its room ----
  const CR = ctx.creatures || {}, deep = [];
  const lurk = (unit, x, y, rad, name, tag) => { if (CR[unit]) deep.push({ unit, side: 2, x, y, home: { x, y, r: rad }, name, tag }); };
  lurk('glassAngler', 75, 60, 9, 'The Reflecting Pool', 'poolBeast');
  lurk('narwhal', 131, 57, 4, 'The Glacial Plunge', 'plungeBeast');
  lurk('lagoonSquid', 130, 98, 4, 'The Grotto Plunge', 'grottoBeast');

  // ---- the armies ----
  const pts = site.points;
  const garrison = muster(D.army, (pts * 0.95) / (D.cost || 1), r); // a full household: this house is small and the host is at its door
  const host = muster({ ...A.army, ...A.assault }, (pts * site.edge) / (A.cost || 1), r);
  const sides = [
    { name: `${A.adj} host`, posture: 'attack', groups: host, placed: [], leader: leaderOf(attId), faction: attId, ships: [] },
    { name: 'Morgrain bath-wardens', posture: 'defend', groups: garrison, placed: [], leader: leaderOf(defId), faction: defId, ships: [] },
  ];
  return {
    name: `Morgrain Bathhouse: ${A.adj} assault on the ${D.adj.toLowerCase()} household`,
    mode: 'field', seed, site: 'bathhouse', defender: defId, attacker: attId,
    scn: {
      size: S, shape: 'bathhouse', biome: 'gothic', terrainSeed: 1 + r.int(0, 9998),
      roads: encodeMask(paths), relief: { hills: 0, cliffs: 0 },
      structures: out.map((st) => {
        let type = st.type;
        if (type === 'tree' || type === 'pine') { const h = ((st.x * 73856093) ^ (st.y * 19349663)) >>> 0; type = h % 5 === 0 ? 'hauntedTree' : h % 5 === 4 ? 'graveThorn' : 'deadTree'; }
        return { ...st, type, style: 'kingdom', look: 'kingdom' };
      }),
      sides, points, neutrals: { camps: [], lairs: [] },
      manor: {
        deploy: DEPLOY, perks, residents, pets, map: 'bathhouse',
        rooms: [{ x: 56, y: 38, w: 50, h: 38 }, { x: 53, y: 77, w: 56, h: 16 }, { x: 72, y: 94, w: 19, h: 17 }, { x: 77, y: 21, w: 9, h: 16 }], muster: { x: 81, y: 44 },
      },
      berths: [[], []], moored: [], deep: { ents: deep }, clearWater: true, gothic: true,
      style: defId, look: D.look || defId, maxTicks: site.maxTicks || 7000,
      transit: false,
    },
  };
}
