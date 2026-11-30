// The Carnival of Chaos: the zone catalogue, the war-map and its generator.
//
// A new mode: two armies (side 0 from the west gate, side 1 from the east gate) fight their way through a
// plague carnival that belongs to neither (side 2: its rides, booths, bosses and denizens). Twelve zones, laid
// out mirror-symmetric about the map's north-south centre line:
//
//   x:  0        34|35      76|77        114|115     157|158      191
//   y 0 +----------+---------+-------------+---------+-----------+
//       | 2 Midway of Maladies| 11 Bell-    | 7 Marionette Theatre|
//       |  (flanking boulevard)  Tower     |  (stage, rafters)   |
//    46 +--D1------+---D2----+---D14-------+---D2----+------D1---+
//       |          | 1 lane  | 1 Wheel     | 1 lane  |           |
//       | 1 WEST   +---D6----+---D15-------+---D6----+ 1 EAST    |
//       |   GATE   | 3 Food  | 12 GRAND    | 5 Brew- |   GATE    |
//       | (side 0) D7 Court  D8  BIG TOP   D8 ery    D7 (side 1) |
//       |          |         |  3 rings    |         |           |
//   141 +--D10-----+---D9----+---D16-------+---D9----+-----D10---+
//       | 9 Apoth- | 6 Amphi-| 10 Sump-    | 4 Freak-| 8 Petting |
//       |   ecary  D11 theatre D12 Swamp   D12 show  D11  Zoo    |
//       |  wagons  |  (rim)  |  Boardwalk  | (maze)  |           |
//   191 +----------+---------+-------------+---------+-----------+
//
// Zone boundaries are painted hoardings and canvas walls (unbreakable, so the lanes stay lanes); the D* gaps
// are the choke points. Each zone has a Carnival Banner (a fixed rally point, scn.points), a boss who guards it
// (the banner cannot be taken while he lives) and its rides and mini-games, placed where their mechanics need
// them. The geometry does not depend on the seed (the terrain is worked out from the size alone, so a saved
// scenario redraws exactly); the seed only varies the scenery.
//
// This module imports only the troupe's data (src/data/carnivalTroupe.js, which imports nothing): src/engine/terrain.js
// calls carnivalTerrain, and worldgen.js passes in what the generator needs (footprints, muster, leaders, the road
// mask encoder).
import { TROUPE_GARRISONS, TROUPE_HIRE, TROUPE_HIRE_SHARE } from './carnivalTroupe.js';

const GRASS = 0, SAND = 1, SHALLOW = 2, DEEP = 3, FORD = 4;
export const CARNIVAL_SIZE = 192;

// ---------- the zone catalogue ----------
// kinds: exactly the plan's ride, game and boss kind strings (src/engine/rides.js, minigames.js, bosses.js).
// perk: what the side holding the zone's banner gets while it holds it (src/engine/carnival.js PERKS).
export const CARNIVAL_ZONES = [
  { n: 1, key: 'turnstiles', name: 'The Soggy Turnstiles', theme: 'deployment and supply gate', perk: 'wheelPlaza',
    rides: ['teacups', 'turnstile', 'bumperTrack'], games: ['wheel', 'toadWeight'], bosses: ['gutrot'] },
  { n: 2, key: 'midway', name: 'The Midway of Maladies', theme: 'flanking boulevard', perk: 'barkers',
    rides: ['merryGoMaggot', 'scrambler'], games: ['shootingGallery', 'dunk'], bosses: ['mucus'] },
  { n: 3, key: 'foodCourt', name: 'The Tallow-Grease Food Court', theme: 'supply and attrition arena', perk: 'troughs',
    rides: ['tiltAWhirl', 'gravyFlume'], games: ['mysteryMeat', 'lasso'], bosses: ['chef'] },
  { n: 4, key: 'freakshow', name: 'The Freakshow Pavilions', theme: 'line-of-sight and allegiance maze', perk: 'mirrors',
    rides: ['mirrorHall'], games: ['fortuneTent', 'spotTheSpy'], bosses: ['choir'] },
  { n: 5, key: 'brewery', name: 'The Blight-Brewery and Fermentarium', theme: 'fuel and fire', perk: 'aleCasks',
    rides: ['barrelRapids', 'yeastCentrifuge'], games: ['schnapps', 'kegStand'], bosses: ['sloshbelly'] },
  { n: 6, key: 'amphitheatre', name: 'The Mud-Wrestle and Pit-Fight Amphitheatre', theme: 'vertical and aerial', perk: 'pitFighters',
    rides: ['rollercoaster', 'boneGrinder'], games: ['acrobats', 'miteCatch'], bosses: ['pussknuckle'] },
  { n: 7, key: 'marionette', name: "The Puppeteer's Marionette Theatre", theme: 'command and morale trap', perk: 'strings',
    rides: ['tunnelOfLumps', 'galleryGondolas'], games: ['pullStrings', 'dummyDuel'], bosses: ['stitchwright'] },
  { n: 8, key: 'pettingZoo', name: 'The Petting Zoo of Pestilence', theme: 'beast swarm and siege pens', perk: 'beastPens',
    rides: ['flyGondola', 'centipedeExpress'], games: ['groomBeast', 'milkToad'], bosses: ['mamamange'] },
  { n: 9, key: 'apothecary', name: "The Apothecary's Travelling Wagon-Slum", theme: 'attrition and supply', perk: 'apothecary',
    rides: ['ferrisWheel'], games: ['leechCraft', 'candiedGrub'], bosses: ['sawbones', 'gangrene'] },
  { n: 10, key: 'boardwalk', name: 'The Sump-Swamp Boardwalk', theme: 'amphibious chokepoints', perk: 'harpooners',
    rides: ['piers', 'pendulum'], games: ['goldfishToss', 'harpoonWhale'], bosses: ['barnacle'] },
  { n: 11, key: 'bellTower', name: 'The Bell-Tower of Blight', theme: 'vertical siege and high ground', perk: 'bellTower',
    rides: ['dropTower'], games: ['strengthTest', 'silkWalk'], bosses: ['campanologist'] },
  { n: 12, key: 'bigTop', name: 'The Grand Moldering Big Top', theme: 'final multi-ring siege', perk: 'ringmaster',
    rides: ['cannonball', 'trapezeWheel'], games: ['cannonCatch', 'popcorn'], bosses: ['giggles', 'bobo', 'morbidus', 'festerglut'] },
];

// ---------- the layout (tiles, for the 192-tile map; the east half mirrors the west) ----------
// slot rects are inclusive-exclusive {x, y, w, h}; boundary lines are one tile thick
const R = (x, y, w, h) => ({ x, y, w, h });
export const LAYOUT = {
  gate: R(2, 47, 32, 94),       // x 2..33,  y 47..140   zone 1 (west); the east gate mirrors it
  lane: R(35, 47, 41, 18),      // x 35..75, y 47..64    zone 1: the centre lane from the gate to the Wheel
  midway: R(2, 2, 74, 44),      // x 2..75,  y 2..45     zone 2 (west) / 7 (east)
  food: R(35, 66, 41, 58),      // x 35..75, y 66..123   zone 3 (west) / 5 (east)
  amph: R(35, 125, 41, 65),     // x 35..75, y 125..189  zone 6 (west) / 4 (east)
  apoth: R(2, 142, 32, 48),     // x 2..33,  y 142..189  zone 9 (west) / 8 (east)
  bell: R(77, 2, 38, 44),       // x 77..114 (the centre column), y 2..45     zone 11
  plaza: R(77, 47, 38, 20),     //                               y 47..66    zone 1 (the Wheel of Misfortune)
  bigtop: R(77, 68, 38, 62),    //                               y 68..129   zone 12
  board: R(77, 131, 38, 59),    //                               y 131..189  zone 10
};
// which zone stands in each mirrored slot: [west, east]
const SLOTS = { midway: [2, 7], food: [3, 5], amph: [6, 4], apoth: [9, 8] };
// the gaps in the boundary lines (west half and centre; mirrored east): [axis, line, from, to]
// 'h' lines run along x at row `line`; 'v' lines run along y at column `line`
export const DOORS = [
  ['h', 46, 10, 15, 'D1 gate-midway'], ['h', 46, 52, 57, 'D2 midway-lane'], ['v', 76, 30, 35, 'D3 midway-bell'],
  ['v', 34, 52, 59, 'D4 gate-lane'], ['v', 76, 53, 58, 'D5 lane-plaza'], ['h', 65, 46, 51, 'D6 lane-food'],
  ['v', 34, 92, 97, 'D7 gate-food'], ['v', 76, 95, 100, 'D8 food-bigtop'], ['h', 124, 52, 57, 'D9 food-amph'],
  ['h', 141, 10, 15, 'D10 gate-apoth'], ['v', 34, 160, 165, 'D11 apoth-amph'], ['v', 76, 165, 170, 'D12 amph-board'],
  ['h', 46, 93, 98, 'D14 bell-plaza'], ['h', 67, 93, 98, 'D15 plaza-bigtop'], ['h', 130, 93, 98, 'D16 bigtop-board'],
];
// boundary lines: [axis, line, from, to] (west half and centre; mirrored east)
const LINES = [
  ['h', 46, 0, 95],                                   // north band | the rest (runs to the centre; mirrored)
  ['v', 34, 47, 191], ['v', 76, 0, 191],              // gate | inner, inner | centre column
  ['h', 141, 0, 33], ['h', 65, 35, 75], ['h', 124, 35, 75], // gate | apothecary, lane | food, food | amphitheatre
  ['h', 67, 77, 95], ['h', 130, 77, 95],              // plaza | big top, big top | boardwalk (centre, mirrored)
];

const mxr = (S, r) => ({ x: S - r.x - r.w, y: r.y, w: r.w, h: r.h });
const inRect = (r, x, y) => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;

// the swamp, the river lanes, the grease and the mud: the ground the zones need (seed-independent)
export function carnivalTerrain(S) {
  const t = new Uint8Array(S * S); // all firm ground
  const set = (x, y, v) => { if (x >= 0 && y >= 0 && x < S && y < S) t[y * S + x] = v; };
  const disc = (cx, cy, r, v, only = null) => { for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) if (Math.hypot(x - cx, y - cy) <= r && (only === null || t[y * S + x] === only)) set(x, y, v); };
  const box = (r, v) => { for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) set(x, y, v); };
  const both = (r, v) => { box(r, v); box(mxr(S, r), v); };
  // zone 10, the Sump-Swamp Boardwalk: a black mere with a firm rim, an island in the middle
  const B = LAYOUT.board;
  for (let y = B.y + 2; y < B.y + B.h - 2; y++) for (let x = B.x + 2; x < B.x + B.w - 2; x++) {
    const edge = Math.min(x - (B.x + 2), B.x + B.w - 3 - x, y - (B.y + 2), B.y + B.h - 3 - y);
    set(x, y, edge < 1 ? SHALLOW : DEEP);
  }
  disc(95.5, 160, 6.2, SHALLOW); disc(95.5, 160, 5.4, SAND); disc(95.5, 160, 4.4, GRASS);
  // zone 5, the Brewery (east inner-middle slot): the Barrel-Roll Rapids, a river lane troops can wade, and
  // the Yeast-Vat Centrifuge's swirl; fermenting pools that nobody wades
  const F = mxr(S, LAYOUT.food);
  box(R(F.x + 9, F.y + 1, 3, F.h - 2), FORD);
  disc(F.x + 30.5, F.y + 14.5, 3.2, FORD);
  box(R(F.x + 33, F.y + 3, 3, 3), SHALLOW); box(R(F.x + 33, F.y + F.h - 6, 3, 3), SHALLOW);
  // zone 3, the Food Court (west inner-middle): slick grease round the Tilt-a-Whirl and down the Gravy-Boat Flume
  const C = LAYOUT.food;
  disc(C.x + 18, C.y + 11, 5, SAND);
  box(R(C.x + 31, C.y + 4, 2, C.h - 8), SAND);
  // zone 6, the Amphitheatre (west south-inner): the mud pit
  box(R(43, 148, 24, 24), SAND);
  // the mite pens beside it, and the petting zoo's wallows (east south-outer)
  box(R(37, 128, 6, 5), SAND); box(R(68, 178, 6, 5), SAND);
  const Z = mxr(S, LAYOUT.apoth);
  box(R(Z.x + 17, Z.y + 33, 10, 8), SAND); box(R(Z.x + 3, Z.y + 6, 5, 4), SAND); box(R(Z.x + 24, Z.y + 6, 5, 4), SAND);
  // trodden ground in the gates (where the armies form up) and in the Wheel's plaza
  both(R(26, 52, 8, 8), SAND);
  box(R(91, 52, 10, 10), SAND);
  return t;
}

// ---------- the generator ----------
// ctx: { r (rng with int/pick/chance), seed, defId, attId, D, A, site, fp (footprint fn), structures (STRUCTURES),
//        muster, leaderOf, encodeMask, names: [NAME_A, NAME_B] }
export function generateCarnival(ctx) {
  const { r, seed, defId, attId, D, A, site, fp, structures: ST, muster, leaderOf, encodeMask } = ctx;
  const S = CARNIVAL_SIZE, terrain = carnivalTerrain(S), N = S * S;
  const occ = new Uint8Array(N);   // 1 built, 2 kept clear (lanes, doors, deployment)
  const paths = new Uint8Array(N); // painted lanes, for drawing
  const out = [];
  const tAt = (x, y) => terrain[y * S + x];
  const okGround = (x, y, wet) => { const v = tAt(x, y); return wet ? true : v === GRASS || v === SAND || v === FORD; };
  // place a structure if its footprint is free (force: over anything but another solid piece, for works on terraces)
  const put = (type, x, y, extra = {}, force = false) => {
    if (!ST[type]) return false;
    const [w, h] = fp(type, extra.rot || 0, extra.len || 0, extra.wid || 0);
    if (x < 0 || y < 0 || x + w > S || y + h > S) return false;
    const wet = !!ST[type].overWater;
    if (!force) for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (occ[j * S + i] || !okGround(i, j, wet)) return false;
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) occ[j * S + i] = 1;
    out.push({ type, x, y, rot: 0, ...extra });
    return true;
  };
  const keep = (rr) => { for (let j = rr.y; j < rr.y + rr.h; j++) for (let i = rr.x; i < rr.x + rr.w; i++) if (i >= 0 && j >= 0 && i < S && j < S && !occ[j * S + i]) occ[j * S + i] = 2; };
  const road = (x0, y0, x1, y1, wd = 3) => {
    const o = wd >> 1;
    for (let y = Math.min(y0, y1) - o; y <= Math.max(y0, y1) + o; y++) for (let x = Math.min(x0, x1) - o; x <= Math.max(x0, x1) + o; x++) {
      if (x < 0 || y < 0 || x >= S || y >= S) continue;
      const v = tAt(x, y); if (v === GRASS || v === SAND) paths[y * S + x] = 1;
      if (!occ[y * S + x]) occ[y * S + x] = 2;
    }
  };
  const roadL = (a, c, wd = 3) => { road(a[0], a[1], c[0], a[1], wd); road(c[0], a[1], c[0], c[1], wd); };
  const mx = (x, w = 1) => S - x - w;                  // mirror a piece's x
  const MR = (rr) => mxr(S, rr);
  // a scatter of one type inside a rect, at most `n`, gap tiles kept clear round each
  const scatter = (type, rr, n, gap = 1, extra = () => ({}), tries = 20) => {
    let done = 0;
    for (let k = 0; k < n * tries && done < n; k++) {
      const ex = extra(), [w, h] = fp(type, ex.rot || 0);
      const x = r.int(rr.x, Math.max(rr.x, rr.x + rr.w - w)), y = r.int(rr.y, Math.max(rr.y, rr.y + rr.h - h));
      let clear = true;
      for (let j = y - gap; j < y + h + gap && clear; j++) for (let i = x - gap; i < x + w + gap; i++) { if (i < 0 || j < 0 || i >= S || j >= S) { clear = false; break; } if (occ[j * S + i] === 1) { clear = false; break; } }
      if (clear && put(type, x, y, ex)) done++;
    }
    return done;
  };

  // ---- the zones, their items and their banners ----
  const zones = CARNIVAL_ZONES.map((z) => ({ n: z.n, key: z.key, name: z.name, theme: z.theme, perk: z.perk, rect: null, rects: [], point: -1, rides: [], games: [], bosses: [] }));
  const Z = (n) => zones[n - 1];
  const points = [];
  const point = (zn, x, y, side, role, stock) => { points.push({ x, y, side, role, stock, name: zn ? Z(zn).name : null, zone: zn || 1, banner: true }); return points.length - 1; };
  let itemSeq = 0;
  const item = (zn, list, kind, x, y, extra = {}) => { const it = { id: `z${zn}:${kind}:${itemSeq++}`, kind, x, y, ...extra }; Z(zn)[list].push(it); return it; };
  const ride = (zn, kind, x, y, extra) => item(zn, 'rides', kind, x, y, extra);
  const game = (zn, kind, x, y, extra) => item(zn, 'games', kind, x, y, extra);
  const boss = (zn, kind, x, y, extra) => item(zn, 'bosses', kind, x, y, extra);
  // a structure that belongs to an item (its runtime finds it by the tag)
  const prop = (it, type, x, y, extra = {}, force = false) => { const ok = put(type, x, y, { ...extra, item: it.id }, force); if (ok) (it.props ||= []).push(type); return ok; };

  const L = LAYOUT;
  const slotRect = (slot, east) => (east ? MR(L[slot]) : L[slot]);
  for (const [slot, [w, e]] of Object.entries(SLOTS)) { Z(w).rect = slotRect(slot, false); Z(w).rects = [Z(w).rect]; Z(e).rect = slotRect(slot, true); Z(e).rects = [Z(e).rect]; }
  for (const [zn, slot] of [[11, 'bell'], [12, 'bigtop'], [10, 'board']]) { Z(zn).rect = L[slot]; Z(zn).rects = [L[slot]]; }
  Z(1).rect = L.plaza; Z(1).rects = [L.gate, L.lane, L.plaza, MR(L.lane), MR(L.gate)];

  // ---- keep the doors and their aprons clear ----
  const doorRects = [];
  for (const [ax, line, a, c] of DOORS) {
    const dr = ax === 'h' ? R(a, line, c - a + 1, 1) : R(line, a, 1, c - a + 1);
    doorRects.push(dr); if (dr.x + dr.w <= 96) doorRects.push(MR(dr));
  }
  for (const dr of doorRects) keep(dr.w === 1 ? R(dr.x - 3, dr.y, 7, dr.h) : R(dr.x, dr.y - 3, dr.w, 7));

  // ---- zone 10's piers and decks first (they stand on the water) ----
  const B = L.board;
  {
    const z = 10, cx = 95;
    const piers = ride(z, 'piers', cx, 143, { list: [] });
    const pier = (x, y, rot, len) => { if (put('carnPier', x, y, { rot, len, item: piers.id }, true)) piers.list.push({ x, y, w: rot ? 1 : len, h: rot ? len : 1 }); };
    pier(cx, B.y + 2, 1, 155 - (B.y + 2)); pier(cx + 1, B.y + 2, 1, 155 - (B.y + 2));       // the main pier, two planks wide, down from the big top
    pier(B.x + 2, 160, 0, 91 - (B.x + 2)); pier(101, 160, 0, B.x + B.w - 2 - 101);          // single-file piers in from the amphitheatre and the freakshow
    pier(cx, 166, 1, 9);                                                                   // a plank south to the wreck
    put('boardwalkDeck', 87, 175, { len: 18, wid: 6, item: piers.id }, true);               // the wreck's deck (x 87..104)
    // side decks with the harpoon guns, joined to the north rim by single planks
    const whale = game(z, 'harpoonWhale', 95, 150, { guns: [] });
    for (const east of [false, true]) {
      const dx = east ? mx(81, 4) : 81;
      put('boardwalkDeck', dx, 139, { len: 4, wid: 4, item: whale.id }, true);
      pier(east ? dx + 1 : dx + 2, B.y + 2, 1, 139 - (B.y + 2));
      const gx = east ? mx(82) : 82;
      if (put('harpoonGun', gx, 140, { item: whale.id }, true)) whale.guns.push({ x: gx, y: 140 });
    }
    const pend = ride(z, 'pendulum', 95.5, 143, { axis: 'x', span: 7, pier: { x: cx, y: B.y + 2, w: 2, h: 155 - (B.y + 2) } });
    prop(pend, 'pendulumFrame', 92, 143, {}, true); prop(pend, 'pendulumFrame', 99, 143, {}, true);
    const gold = game(z, 'goldfishToss', 95.5, 158, { bowls: [] });
    for (const [bx, by, kind] of [[92, 157, 'small'], [98, 157, 'cracked'], [95, 163, 'deep']]) if (prop(gold, 'goldfishBowl', bx, by, { bowl: kind })) gold.bowls.push({ x: bx, y: by, w: 2, h: 2, kind });
    const wreck = boss(z, 'barnacle', 95, 177);
    prop(wreck, 'shipwreck', 92, 180, {}, true);
    Z(z).point = point(z, 95, 160, 2, 'post', 3);
  }

  // ---- the boundary hoardings (unbreakable; the doors are the only ways through) ----
  const doorAt = (ax, line, i) => DOORS.some(([a2, l2, f, t]) => a2 === ax && (ax === 'h' ? l2 === line && ((i >= f && i <= t) || (i >= S - 1 - t && i <= S - 1 - f)) : (l2 === line || S - 1 - l2 === line) && i >= f && i <= t));
  const lineRun = (ax, line, from, to, canvas = false) => {
    const type4 = canvas ? 'bigTopCanvas' : 'carnHoarding', type2 = canvas ? 'bigTopCanvasShort' : 'carnHoardingShort';
    let i = from;
    while (i <= to) {
      const tx = ax === 'h' ? i : line, ty = ax === 'h' ? line : i;
      if (occ[ty * S + tx] === 1 || doorAt(ax, line, i) || isWet(tx, ty)) { i++; continue; }
      let n = 0;
      while (i + n <= to && n < 4) { const ux = ax === 'h' ? i + n : line, uy = ax === 'h' ? line : i + n; if (occ[uy * S + ux] === 1 || doorAt(ax, line, i + n) || isWet(ux, uy)) break; n++; }
      const rot = ax === 'h' ? 0 : 1;
      if (n === 4) put(type4, tx, ty, { rot }, true);
      else if (n >= 2) { put(type2, tx, ty, { rot }, true); n = 2; }
      else put('carnPost', tx, ty, {}, true);
      i += Math.max(1, n);
    }
  };
  function isWet(x, y) { const v = tAt(x, y); return v === SHALLOW || v === DEEP; }
  for (const [ax, line, a, c] of LINES) {
    if (ax === 'h' && c === 95) { lineRun('h', line, a, S - 1 - a); continue; } // a line across the centre: lay it whole
    lineRun(ax, line, a, c);
    if (ax === 'v') lineRun('v', S - 1 - line, a, c); else lineRun('h', line, S - 1 - c, S - 1 - a);
  }

  // ---- zone 1: the gates, the lanes and the Wheel's plaza ----
  const gates = [];
  for (const side of [0, 1]) {
    const east = side === 1, G = slotRect('gate', east), X = (x, w = 1) => (east ? mx(x, w) : x), lane = slotRect('lane', east);
    const hq = point(1, X(10), 94, side, 'hq', 6);
    gates.push({ side, x: X(10), y: 94, point: hq, rect: G });
    // supply wagons at the back (cargo: guards defend them, raiders smash them), a ticket booth at each way out
    put('carnSupplyWagon', X(3), 62, { rot: 1 }); put('carnSupplyWagon', X(3), 123, { rot: 1 });
    put('carnivalTent', X(3, 2), 49); put('carnivalTent', X(3, 2), 137); put('carnivalBalloon', X(4, 2), 104);
    for (const [bx, by] of [[30, 49], [30, 62], [30, 89], [30, 100]]) put('ticketBooth', X(bx, 2), by);
    // Guess the Weight of the Bloated Toad: a pen at the front of the deployment, beside the frontline
    const toad = game(1, 'toadWeight', X(28) + (east ? -1 : 1), 108, { side });
    prop(toad, 'bloatedToadPen', X(27, 3), 107);
    // the centre lane: bumper-tub tracks on the wide flanks, the Teacup Trough in the middle, the Turnstile
    // Turnpike at the door onto the plaza
    const ly0 = lane.y, lx0 = lane.x;
    for (const [ty, ry] of [[ly0, ly0 + 3], [ly0 + 15, ly0 + 14]]) {
      const tr = ride(1, 'bumperTrack', lx0 + 20, ty + 1, { side, rect: R(lx0 + 1, ty, lane.w - 2, 3) });
      for (const rx of [3, 9, 15, 24, 30]) prop(tr, 'bumperRail', X(35 + rx, 3), ry);
    }
    const cups = ride(1, 'teacups', X(62), 56, { side, cups: [] });
    for (const [cx0, cy0] of [[55, 51], [64, 57]]) if (prop(cups, 'teacupRide', X(cx0, 4), cy0)) cups.cups.push({ x: X(cx0, 4), y: cy0, w: 4, h: 4 });
    const turn = ride(1, 'turnstile', X(76), 53, { side, w: 1, h: 6, door: R(X(76), 53, 1, 6) });
    prop(turn, 'turnstileGate', X(76), 53, { rot: 1 }, true);
    roadL([X(12), 94], [X(33), 56]); road(X(34), 56, X(76), 56, 4);
    road(X(12), 94, X(76), 97); roadL([X(12), 94], [X(12), 46]); roadL([X(12), 94], [X(12), 141]);
    // the rest of the gate is the army's to form up on
    keep(R(G.x + 6, G.y + 2, G.w - 8, G.h - 4));
  }
  {
    const P = L.plaza;
    const wheel = game(1, 'wheel', 95.5, 55.5);
    prop(wheel, 'misfortuneWheel', 95, 55);
    Z(1).point = point(1, 95, 60, 2, 'post', 3);
    boss(1, 'gutrot', 94, 58);
    for (const [bx, by] of [[80, 49], [80, 63]]) { put('ticketBooth', bx, by); put('ticketBooth', mx(bx, 2), by); }
    for (const [bx, by] of [[86, 49], [86, 63]]) { put('sideshowBooth', bx, by); put('sideshowBooth', mx(bx, 2), by); }
    road(77, 56, 114, 56, 4); road(95, 46, 96, 67, 4); void P;
  }

  // ---- zone 2: the Midway of Maladies (west north band) ----
  {
    const z = 2, M = L.midway, by = 32;
    road(M.x + 1, by, M.x + M.w - 1, by, 9); road(12, by, 12, 46, 5); road(54, by, 54, 46, 5); // the boulevard, and the ways down to the gate and the lane
    Z(z).point = point(z, 40, by, 2, 'post', 3);
    const merry = ride(z, 'merryGoMaggot', 21, by, { r: 4 });
    prop(merry, 'maggotCarousel', 20, by - 1, {}, true);
    const scr = ride(z, 'scrambler', 63, by, { r: 4 });
    prop(scr, 'scramblerRide', 62, by - 1, {}, true);
    // booth rows lining the boulevard, broken where the side alleys come in
    for (const [row, gaps] of [[by - 7, [[18, 24], [34, 44], [48, 52]]], [by + 7, [[9, 16], [51, 58]]]]) {
      for (let x = 4; x < 74; x += 3) { if (gaps.some(([a, c]) => x + 2 > a && x < c)) continue; put(r.chance(0.5) ? 'sideshowBooth' : 'stall', x, row); }
    }
    // the Gallery of the Damned fires down the midway; its conveyor of captives runs behind it
    const gal = game(z, 'shootingGallery', 38, by - 9, { turret: { x: 39, y: by - 6 }, conveyor: R(36, by - 14, 8, 1), back: { x: 40, y: by - 15 } });
    prop(gal, 'galleryBooth', 36, by - 12, {}, true); prop(gal, 'galleryTurret', 39, by - 6, {}, true); prop(gal, 'galleryConveyor', 36, by - 14, { len: 8 }, true);
    const dunk = game(z, 'dunk', 67, by + 10);
    prop(dunk, 'dunkTank', 66, by + 9, {}, true);
    boss(z, 'mucus', 44, by + 1);
    // the back alleys: tents, cage wagons and a balloon among the stalls
    const back = R(M.x + 1, M.y + 1, M.w - 2, by - 10 - M.y - 2), front = R(M.x + 1, by + 9, M.w - 2, 45 - (by + 9));
    scatter('carnivalTent', back, 7, 1); scatter('cageWagon', back, 4, 1, () => ({ rot: r.int(0, 1) })); scatter('carnivalBalloon', back, 1, 2);
    scatter('carnivalTent', front, 2, 1);
  }

  // ---- zone 7: the Marionette Theatre (east north band) ----
  {
    const z = 7, M = MR(L.midway), by = 32;
    road(M.x + 1, by, M.x + M.w - 1, by, 7); road(mx(12), by, mx(12), 46, 5); road(mx(54), by, mx(54), 46, 5);
    Z(z).point = point(z, mx(40), 24, 2, 'post', 3);
    // the stage at the back, under the rafters; benches before it
    const pulls = game(z, 'pullStrings', mx(40), 13, { stage: R(mx(34, 13), 6, 13, 6) });
    put('theatreStage', mx(34, 13), 6, { len: 13, wid: 6, hp: 0, item: pulls.id }, true);
    prop(pulls, 'stageControls', mx(40, 2), 12);
    const duel = game(z, 'dummyDuel', mx(40), 9, { boxes: [] });
    for (const bx of [48, 31]) if (prop(duel, 'dummyBox', mx(bx, 2), 8)) duel.boxes.push({ x: mx(bx, 2), y: 8 });
    for (let row = 15; row <= 27; row += 3) for (const [x0, x1] of [[28, 38], [42, 52]]) for (let x = x0; x <= x1 - 3; x += 4) put('theatreBench', mx(x, 4), row);
    boss(z, 'stitchwright', mx(40), 9, { rafters: R(mx(34, 13), 4, 13, 8) });
    // the Tunnel of Lumps runs under the line to the backlines; the Gallery Gondolas ride a cable over it
    const tun = ride(z, 'tunnelOfLumps', mx(20), 14, { exits: [{ side: 0, x: 6, y: 52 }, { side: 1, x: mx(6), y: 52 }] });
    prop(tun, 'tunnelMouth', mx(21, 3), 12);
    const gond = ride(z, 'galleryGondolas', mx(60), 20, { a: { x: mx(64), y: 8 }, b: { x: mx(8), y: 40 } });
    prop(gond, 'gondolaPylon', mx(64, 2), 7); prop(gond, 'gondolaPylon', mx(8, 2), 39);
    scatter('carnivalTent', R(mx(26, 22), 3, 22, 10), 3, 1); scatter('cageWagon', R(mx(74, 14), 36, 14, 8), 2, 1);
  }

  // ---- zone 3: the Tallow-Grease Food Court (west inner middle) ----
  {
    const z = 3, C = L.food, cx = 55, cy = 95;
    roadL([C.x, cy], [C.x + C.w, cy]); road(48, C.y, 48, cy, 3); road(54, cy, 54, C.y + C.h, 3);
    Z(z).point = point(z, cx, cy, 2, 'post', 3);
    const tilt = ride(z, 'tiltAWhirl', C.x + 18, C.y + 11, { r: 5, grease: { x: C.x + 18, y: C.y + 11, r: 5 } });
    prop(tilt, 'tiltAWhirl', C.x + 17, C.y + 10, {}, true);
    const flume = ride(z, 'gravyFlume', C.x + 31, C.y + 4, { rect: R(C.x + 31, C.y + 4, 2, C.h - 8), dir: 's' });
    prop(flume, 'gravyChute', C.x + 31, C.y + 1, {}, true);
    // a ring of food stalls round the dining square: three of them sell the mystery meat
    const meat = game(z, 'mysteryMeat', cx, cy, { stalls: [] });
    let k = 0;
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 6) {
      const sx = Math.round(cx + Math.cos(a) * 9) - 1, sy = Math.round(cy + Math.sin(a) * 8);
      if (Math.abs(sy - cy) <= 1 || Math.abs(sx + 1 - cx) <= 1) continue; // the cross-paths stay open
      if (k % 2 === 0 ? prop(meat, 'mysteryMeatStall', sx, sy) && meat.stalls.push({ x: sx, y: sy }) : put('carnFoodStall', sx, sy)) k++;
    }
    const lasso = game(z, 'lasso', C.x + 6, C.y + C.h - 8, { vats: [] });
    for (const [vx, vy] of [[C.x + 4, C.y + 40], [C.x + 4, C.y + 48], [C.x + 22, C.y + 48]]) if (prop(lasso, 'boilingVat', vx, vy)) lasso.vats.push({ x: vx, y: vy, w: 2, h: 2 });
    boss(z, 'chef', cx, cy - 3);
    scatter('carnFoodStall', R(C.x + 2, C.y + 20, 12, 16), 3, 1); scatter('carnivalTent', R(C.x + 20, C.y + 36, 16, 16), 2, 1);
  }

  // ---- zone 5: the Blight-Brewery (east inner middle) ----
  {
    const z = 5, C = MR(L.food), cx = mx(55), cy = 95;
    roadL([C.x, cy], [C.x + C.w, cy]); road(mx(48), C.y, mx(48), cy, 3); road(mx(54), cy, mx(54), C.y + C.h, 3);
    Z(z).point = point(z, cx, cy, 2, 'post', 3);
    const rap = ride(z, 'barrelRapids', C.x + 10, C.y + 1, { rect: R(C.x + 9, C.y + 1, 3, C.h - 2), dir: 's' });
    prop(rap, 'rapidsWeir', C.x + 9, C.y + 1, {}, true);
    const yc = ride(z, 'yeastCentrifuge', C.x + 30.5, C.y + 14.5, { r: 3 });
    prop(yc, 'yeastCentrifuge', C.x + 30, C.y + 14, {}, true);
    const still = game(z, 'schnapps', C.x + 26, C.y + 41, { still: { x: C.x + 25, y: C.y + 40, w: 3, h: 3 } });
    prop(still, 'copperStill', C.x + 25, C.y + 40);
    const keg = game(z, 'kegStand', C.x + 33, C.y + 36, { taps: [] });
    for (const [tx, ty] of [[C.x + 32, C.y + 34], [C.x + 32, C.y + 44]]) if (prop(keg, 'aleTaps', tx, ty)) keg.taps.push({ x: tx, y: ty });
    for (let i = 0; i < 6; i++) scatter('bileKegStack', R(C.x + 14, C.y + 4, 22, 12), 1, 1);
    boss(z, 'sloshbelly', cx, cy - 3);
    scatter('cageWagon', R(C.x + 14, C.y + 46, 20, 8), 2, 1, () => ({ rot: 0 }));
  }

  // ---- zone 9: the Apothecary's Wagon-Slum (west south outer) ----
  {
    const z = 9, A9 = L.apoth, cx = 17, cy = 166;
    road(12, A9.y, 12, cy, 3); road(12, cy, 34, 162, 3);
    Z(z).point = point(z, cx, cy, 2, 'post', 3);
    const fw = ride(z, 'ferrisWheel', 23.5, 177.5, { every: 50 });
    prop(fw, 'carnFerrisWheel', 22, 176);
    const leech = game(z, 'leechCraft', 9, 172, { wagons: [] });
    for (const [wx, wy] of [[5, 170], [5, 180], [14, 184]]) if (prop(leech, 'apothecaryWagon', wx, wy)) leech.wagons.push({ x: wx, y: wy, w: 3, h: 1 });
    const grub = game(z, 'candiedGrub', 9, 152);
    prop(grub, 'candiedGrubStall', 8, 151);
    boss(z, 'sawbones', cx - 2, cy - 2); boss(z, 'gangrene', cx + 2, cy + 2);
    // the slum: wagons parked every which way, with crooked lanes between them (cover and blind corners)
    scatter('cageWagon', R(A9.x + 1, A9.y + 2, A9.w - 2, 16), 7, 1, () => ({ rot: r.int(0, 1) }));
    scatter('apothecaryWagon', R(A9.x + 16, A9.y + 2, 15, 18), 3, 1, () => ({ rot: r.int(0, 1) }));
    scatter('cageWagon', R(A9.x + 18, A9.y + 20, 13, 12), 3, 1, () => ({ rot: r.int(0, 1) }));
    scatter('carnivalTent', R(A9.x + 1, A9.y + 30, 12, 16), 3, 1); scatter('sideshowBooth', R(A9.x + 1, A9.y + 18, 12, 10), 3, 1);
  }

  // ---- zone 8: the Petting Zoo of Pestilence (east south outer) ----
  {
    const z = 8, A8 = MR(L.apoth), cx = mx(17), cy = 166;
    road(mx(12), A8.y, mx(12), cy, 3); road(cx, cy, mx(34), 162, 3);
    Z(z).point = point(z, cx, cy, 2, 'post', 3);
    // the bog-beast's pen with its trough; the toad pens
    const pen = R(A8.x + 17, A8.y + 33, 10, 8);
    const groom = game(z, 'groomBeast', pen.x + 5, pen.y + 4, { pen, trough: { x: pen.x + 4, y: pen.y - 2 } });
    for (let x = pen.x; x < pen.x + pen.w; x += 2) { if (x !== pen.x + 4) prop(groom, 'penFence', x, pen.y - 1, {}, true); prop(groom, 'penFence', x, pen.y + pen.h, {}, true); }
    for (let y = pen.y; y < pen.y + pen.h; y += 2) { prop(groom, 'penFence', pen.x - 1, y, { rot: 1 }, true); prop(groom, 'penFence', pen.x + pen.w, y, { rot: 1 }, true); }
    prop(groom, 'feedTrough', pen.x + 4, pen.y - 3);
    const milk = game(z, 'milkToad', cx, A8.y + 8, { pens: [] });
    for (const px of [A8.x + 3, A8.x + 24]) if (prop(milk, 'plagueToadPen', px, A8.y + 7)) milk.pens.push({ x: px, y: A8.y + 7, w: 3, h: 2 });
    const fly = ride(z, 'flyGondola', cx, cy, { a: { x: A8.x + 2, y: A8.y + 44 }, b: { x: A8.x + 28, y: A8.y + 3 } });
    prop(fly, 'flyGondolaPylon', A8.x + 1, A8.y + 43); prop(fly, 'flyGondolaPylon', A8.x + 28, A8.y + 2);
    const cen = ride(z, 'centipedeExpress', A8.x + 6, A8.y + 40, { burrows: [{ x: A8.x + 6, y: A8.y + 40 }, { x: A8.x + 6, y: A8.y + 2 }] });
    prop(cen, 'centipedeBurrow', A8.x + 5, A8.y + 39); prop(cen, 'centipedeBurrow', A8.x + 5, A8.y + 3);
    boss(z, 'mamamange', cx, cy - 3);
    scatter('cageWagon', R(A8.x + 1, A8.y + 14, A8.w - 2, 12), 3, 1, () => ({ rot: r.int(0, 1) }));
  }

  // ---- zone 6: the Amphitheatre (west south inner): a pit ringed by a high rim ----
  {
    const z = 6, x0 = 40, y0 = 145, W = 30, T = 3;
    road(54, 124, 54, y0 - 1, 3); road(34, 162, x0 + T, 160, 3); road(x0 + W - T, 160, 76, 167, 3);
    const rim = (x, y, len, wid) => put('terraceHigh', x, y, { len, wid, hp: 0, rim: true }, true);
    rim(x0, y0, W, T); rim(x0, y0 + W - T, W, T);
    // the side bands are broken by the arena gates (ground level, into the pit)
    rim(x0, y0 + T, T, 10); rim(x0, y0 + T + 14, T, W - 2 * T - 14);
    rim(x0 + W - T, y0 + T, T, 10); rim(x0 + W - T, y0 + T + 14, T, W - 2 * T - 14);
    for (const [sx, sy, rot] of [[54, y0 - 1, 0], [54, y0 + T, 0], [54, y0 + W, 0], [54, y0 + W - T - 1, 0], [x0 - 1, y0 + 4, 1], [x0 + W, y0 + 4, 1]]) put('stairs', sx, sy, { rot, hp: 0 }, true);
    Z(z).point = point(z, 55, 153, 2, 'post', 3);
    const coaster = ride(z, 'rollercoaster', 55, y0 + 1, { loop: R(x0 + 1, y0 + 1, W - 2, W - 2), level: 2, station: { x: 46, y: y0 + 1 } });
    prop(coaster, 'coasterStation', 46, y0 + 1, {}, true);
    const grind = ride(z, 'boneGrinder', 55, 160, { r: 3 });
    prop(grind, 'boneGrinder', 54, 159, {}, true);
    const acro = game(z, 'acrobats', 55, 160, { anchors: [] });
    for (const [ax, ay] of [[44, 149], [65, 149], [44, 170], [65, 170]]) if (prop(acro, 'riggingAnchor', ax, ay, {}, true)) acro.anchors.push({ x: ax, y: ay });
    const mites = game(z, 'miteCatch', 40, 130, { pens: [R(37, 128, 6, 5), R(68, 178, 6, 5)] });
    for (const pr of mites.pens) for (let x = pr.x; x < pr.x + pr.w; x += 2) { prop(mites, 'penFence', x, pr.y - 1, {}, true); if (x !== pr.x + 2) prop(mites, 'penFence', x, pr.y + pr.h, {}, true); }
    boss(z, 'pussknuckle', 55, 162);
    scatter('carnivalTent', R(36, 177, 14, 11), 2, 1); scatter('sideshowBooth', R(60, 127, 14, 14), 2, 1);
  }

  // ---- zone 4: the Freakshow Pavilions (east south inner): a maze of pavilions and the mirror hall ----
  {
    const z = 4, F4 = MR(L.amph), cx = mx(55), cy = 160;
    road(mx(54), 124, mx(54), cy, 3); road(mx(34), 162, cx, 162, 3); road(cx, 166, mx(76), 167, 3);
    Z(z).point = point(z, cx, cy + 2, 2, 'post', 3);
    const tent = game(z, 'fortuneTent', cx + 5, cy - 3, { tent: { x: cx + 4, y: cy - 4, w: 3, h: 3 } });
    prop(tent, 'zoltanTent', cx + 4, cy - 4);
    const hall = ride(z, 'mirrorHall', F4.x + 8, cy, { rect: R(F4.x + 4, cy - 2, 9, 5) });
    prop(hall, 'mirrorHall', F4.x + 4, cy - 2, { len: 9, wid: 5 }, true);
    const spy = game(z, 'spotTheSpy', cx, cy, { pavilions: [] });
    // the maze: pavilions on a grid with three-tile alleys, the middle left open for the tent and the banner
    for (let gy = F4.y + 3; gy < F4.y + F4.h - 4; gy += 6) for (let gx = F4.x + 2; gx < F4.x + F4.w - 3; gx += 6) {
      if (Math.abs(gx + 1 - cx) < 6 && Math.abs(gy + 1 - cy) < 7) continue;
      if (inRect(R(F4.x + 3, cy - 3, 11, 7), gx + 1, gy + 1)) continue;
      const type = r.chance(0.2) ? 'carnivalBigTop' : r.chance(0.3) ? 'carnivalTent' : 'freakPavilion';
      if (put(type, gx, gy) && type === 'freakPavilion' && spy.pavilions.length < 6) spy.pavilions.push({ x: gx, y: gy, w: 3, h: 3 });
    }
    boss(z, 'choir', cx, cy + 5);
  }

  // ---- zone 11: the Bell-Tower of Blight: a ziggurat whose spiral ramp climbs to the bell ----
  {
    const z = 11, cx = 95.5;
    road(76, 33, 80, 33, 3); road(111, 33, 115, 33, 3); road(79, 33, 79, 41, 3); road(112, 33, 112, 41, 3); road(79, 41, 112, 41, 3); road(95, 36, 96, 46, 4);
    // three tiers, each inside the last, round the tower; a rail walls each tier's edge but for one gap, the gaps
    // turning round the tower (south, east, north) so the way up winds about it
    const tiers = [[R(81, 6, 30, 30), 'terrace', 's'], [R(85, 10, 22, 22), 'terraceHigh', 'e'], [R(89, 14, 14, 14), 'bellTier', 'n']];
    for (const [tr, type] of tiers) put(type, tr.x, tr.y, { len: tr.w, wid: tr.h, hp: 0 }, true);
    const railRun = (x, y, rot, len) => { let k = 0; while (k < len) { const n = Math.min(4, len - k); put(n >= 4 ? 'bellRail' : n >= 2 ? 'bellRailShort' : 'bellRailPost', rot ? x : x + k, rot ? y + k : y, { rot }, true); k += n >= 4 ? 4 : n >= 2 ? 2 : 1; } };
    for (const [tr, , gap] of tiers) {
      const x1 = tr.x + tr.w - 1, y1 = tr.y + tr.h - 1;
      // north and south edges: the gap (6 wide, centred) on the named side
      if (gap === 'n') { railRun(tr.x, tr.y, 0, 93 - tr.x); railRun(99, tr.y, 0, x1 - 98); } else railRun(tr.x, tr.y, 0, tr.w);
      if (gap === 's') { railRun(tr.x, y1, 0, 93 - tr.x); railRun(99, y1, 0, x1 - 98); } else railRun(tr.x, y1, 0, tr.w);
      if (gap === 'e') { railRun(x1, tr.y + 1, 1, 18 - tr.y - 1); railRun(x1, 24, 1, y1 - 24); } else railRun(x1, tr.y + 1, 1, tr.h - 2);
      railRun(tr.x, tr.y + 1, 1, tr.h - 2);
    }
    const bell = boss(z, 'campanologist', 94, 24, { tiers: tiers.map(([tr, , gap], k) => ({ level: k + 1, rect: tr, gap })) });
    prop(bell, 'bellTowerKeep', 93, 18, {}, true);
    Z(z).point = point(z, 95, 25, 2, 'post', 3);
    const drop = ride(z, 'dropTower', 88.5, 38.5, { top: { x: 91, y: 16, level: 3 }, base: { x: 88, y: 40 } });
    prop(drop, 'dropTower', 88, 38);
    const st = game(z, 'strengthTest', 103, 40, { bell: { x: 95, y: 20 } });
    prop(st, 'poxStriker', 102, 39);
    const silk = game(z, 'silkWalk', 95.5, 21, { landings: [] });
    for (const [px, py] of [[86, 11], [105, 11], [86, 30], [105, 30]]) if (prop(silk, 'silkRafter', px, py, {}, true)) silk.landings.push({ x: px, y: py, level: 2 });
    for (const [bx, by] of [[79, 40], [110, 40]]) put('carnivalTent', bx, by);
  }

  // ---- zone 12: the Grand Moldering Big Top: three rings inside a canvas wall ----
  {
    const z = 12, x0 = 80, y0 = 71, W = 32, H = 56, cx = 95.5;
    // the canvas wall, with a way in from each side
    const canvasGap = (ax, i) => (ax === 'h' ? i >= 93 && i <= 98 : i >= 95 && i <= 100);
    const canvasRun = (ax, line, from, to) => { let i = from; while (i <= to) { if (canvasGap(ax, i)) { i++; continue; } let n = 0; while (i + n <= to && n < 4 && !canvasGap(ax, i + n)) n++; const tx = ax === 'h' ? i : line, ty = ax === 'h' ? line : i; put(n === 4 ? 'bigTopCanvas' : n >= 2 ? 'bigTopCanvasShort' : 'carnPost', tx, ty, { rot: ax === 'h' ? 0 : 1 }, true); i += n === 4 ? 4 : n >= 2 ? 2 : 1; } };
    canvasRun('h', y0, x0, x0 + W - 1); canvasRun('h', y0 + H - 1, x0, x0 + W - 1);
    canvasRun('v', x0, y0 + 1, y0 + H - 2); canvasRun('v', x0 + W - 1, y0 + 1, y0 + H - 2);
    road(95, 67, 96, 130, 4); road(76, 97, 115, 97, 4);
    // the three rings, north, centre and south, each a kerb of low cover with ways in
    const rings = [{ x: cx, y: 81 }, { x: cx, y: 98.5 }, { x: cx, y: 116 }];
    const trap = ride(z, 'trapezeWheel', cx, 98.5, { r: 10, rigs: [] });
    const cannon = ride(z, 'cannonball', 95.5, 92.5, { mortar: { x: 95, y: 92, w: 2, h: 2 }, rings, land: [{ side: 0, x: 108, y: 98 }, { side: 1, x: 83, y: 98 }] });
    for (const [k, rg] of rings.entries()) {
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
        if (Math.abs(Math.cos(a)) < 0.2 || Math.abs(Math.sin(a)) < 0.2) continue; // gaps at north, south, east and west
        const kx = Math.round(rg.x + Math.cos(a) * 6.5 - 0.5), ky = Math.round(rg.y + Math.sin(a) * 6.5 - 0.5);
        put('ringKerb', kx, ky, { ring: k, item: cannon.id });
      }
    }
    prop(cannon, 'humanCannon', 95, 92, {}, true);
    const fest = boss(z, 'festerglut', 95.5, 98.5, { cauldron: { x: 95, y: 98, w: 2, h: 2 }, vats: [], phase: 2, after: 'morbidus' });
    prop(fest, 'soupCauldron', 95, 98, {}, true);
    for (const [vx, vy] of [[83, 75], [83, 104], [83, 121]]) for (const vxx of [vx, mx(vx, 2)]) if (prop(fest, 'festerVat', vxx, vy, {}, true)) fest.vats.push({ x: vxx, y: vy, w: 2, h: 2 });
    for (const [tx, ty] of [[88, 90], [103, 90], [88, 107], [103, 107]]) if (prop(trap, 'trapezeRig', tx, ty, {}, true)) trap.rigs.push({ x: tx, y: ty });
    const pop = game(z, 'popcorn', 88, 86, { stands: [] });
    for (const px of [86, mx(86, 2)]) if (prop(pop, 'popcornStand', px, 86)) pop.stands.push({ x: px, y: 86 });
    const net = game(z, 'cannonCatch', 95.5, 109, { nets: [] });
    for (const nx of [84, mx(84, 3)]) if (prop(net, 'catchNet', nx, 109)) net.nets.push({ x: nx, y: 109, w: 3, h: 2 });
    boss(z, 'giggles', 95, 81); boss(z, 'bobo', 95, 116); boss(z, 'morbidus', 95, 102, { phase: 1, rings });
    Z(z).point = point(z, 95, 106, 2, 'post', 3);
  }

  // ---- the troupe's scenery: crowd every zone with rides, attractions, stalls and dressing (src/data/carnivalTroupe.js) ----
  // Pieces only go on free ground (never on the lanes, the door aprons, the deployment ground or the rides' own
  // lanes kept below), each with a ring of free tiles round it, so every zone stays open and reachable.
  {
    // the rides' working ground stays clear: the grease, the flume, the rapids and the swirl, the rings, the pit
    for (const rr of [R(46, 69, 15, 15), R(64, 69, 5, 52), R(123, 66, 7, 58), R(141, 75, 11, 11), R(42, 147, 26, 26), R(87, 73, 18, 16), R(87, 90, 18, 18), R(87, 108, 18, 16)]) keep(rr);
    const D = (type, rr, n, gap = 1, ex) => scatter(type, rr, n, gap, ex || (() => ({})));
    const rot = () => ({ rot: r.int(0, 1) });
    // an arch over a lane: walk-through, so it may stand on the kept ground, never on anything built
    const arch = (type, x, y, ro) => {
      const [w, h] = fp(type, ro);
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (i < 0 || j < 0 || i >= S || j >= S || occ[j * S + i] === 1) return false;
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) occ[j * S + i] = 1;
      out.push({ type, x, y, rot: ro });
      return true;
    };
    // zone 1: the gates' back rows (wagons, cages, the calliope), arches at the ways out, the lanes and the plaza
    for (const east of [false, true]) {
      const X = (x, w = 1) => (east ? mx(x, w) : x), G = slotRect('gate', east), back = R(east ? G.x + G.w - 6 : G.x, G.y + 1, 6, G.h - 2);
      D('troupeCaravan', back, 4, 1, () => ({ rot: 1 })); D('menagerieCage', back, 2, 1, () => ({ rot: 1 })); D('calliopeOrgan', back, 1, 1);
      D('carnBarrels', back, 6, 1); D('carnCrates', back, 5, 1); D('lightPole', back, 6, 2); D('pennantMast', back, 4, 2); D('balloonSeller', back, 1, 1);
      arch('entranceArch', X(35, 2), 54, 1); arch('entranceArch', X(35, 2), 93, 1); arch('ticketArch', X(10, 4), 43, 0); arch('ticketArch', X(10, 4), 141, 0);
      const lane = slotRect('lane', east);
      for (const ry of [lane.y + 3, lane.y + 12]) { const band = R(lane.x + 1, ry, lane.w - 2, 3); D('popcornCart', band, 1, 1); D('candyFlossStall', band, 1, 1); D('lightPole', band, 3, 2); D('pennantMast', band, 2, 2); }
    }
    for (const q of [R(77, 47, 16, 8), R(99, 47, 16, 8), R(77, 59, 16, 8), R(99, 59, 16, 8)]) { D('candyFlossStall', q, 1, 1); D('toffeeAppleStall', q, 1, 1); D('pennantMast', q, 2, 2); D('lightPole', q, 2, 2); D('carnBarrels', q, 1, 1); }
    // zone 2, the Midway: a swing ride, a haunted house, a chair-o-plane and the game booths among the back alleys
    {
      const back = R(3, 3, 72, 18), front = R(3, 40, 72, 5);
      D('swingRide', back, 1, 2); D('hauntedHouse', back, 1, 2); D('chairOPlane', back, 1, 2); D('teacupSpinner', back, 1, 2); D('bumperTubs', back, 1, 2); D('freakTent', back, 2, 2);
      D('ringToss', back, 3, 1); D('coconutShy', back, 2, 1); D('duckPond', back, 2, 1); D('popGunGallery', back, 2, 1);
      D('sausageStall', back, 2, 1); D('toffeeAppleStall', back, 1, 1); D('lightPole', back, 6, 2); D('pennantMast', back, 4, 2); D('trashHeap', back, 2, 1); D('carnBarrels', back, 4, 1);
      D('ringToss', front, 2, 1); D('popcornCart', front, 2, 1); D('lightPole', front, 4, 2); D('balloonSeller', front, 2, 1);
    }
    // zone 7, the Marionette Theatre: a carousel and the sideshow stage before the benches, caravans and tents behind
    {
      const M = MR(L.midway), w1 = R(M.x + 1, 3, 26, 24), e1 = R(M.x + M.w - 28, 3, 27, 24), front = R(M.x + 1, 37, M.w - 2, 8);
      D('carousel', front, 1, 2); D('sideStage', w1, 1, 2); D('mirrorBooth', w1, 1, 2); D('freakTent', w1, 1, 2); D('fortuneBooth', w1, 1, 1); D('calliopeOrgan', e1, 1, 1);
      D('troupeCaravan', e1, 3, 1, rot); D('menagerieCage', e1, 1, 1, rot); D('freakTent', e1, 1, 2);
      for (const q of [w1, e1]) { D('lightPole', q, 3, 2); D('pennantMast', q, 2, 2); D('carnBarrels', q, 3, 1); D('carnCrates', q, 2, 1); D('trashHeap', q, 1, 1); }
      D('popcornCart', front, 2, 1); D('candyFlossStall', front, 1, 1); D('lightPole', front, 4, 2); D('balloonSeller', front, 2, 1);
    }
    // zone 3, the Food Court: every kind of stall, the trestle benches, bumper tubs by the south door
    {
      const C = L.food, n = R(C.x + 2, C.y + 1, 30, 20), mid = R(C.x + 1, C.y + 20, 28, 20), s = R(C.x + 1, C.y + 40, C.w - 2, 16);
      for (const q of [n, mid, s]) { D('sausageStall', q, 1, 1); D('toffeeAppleStall', q, 1, 1); D('candyFlossStall', q, 1, 1); D('popcornCart', q, 1, 1); D('trestleBenches', q, 3, 1); D('lightPole', q, 2, 2); D('carnBarrels', q, 2, 1); }
      D('bumperTubs', s, 1, 2); D('trashHeap', mid, 2, 1); D('trashHeap', s, 1, 1); D('pennantMast', n, 3, 2);
    }
    // zone 5, the Brewery: barrel stacks and crates in rows, caravans, a helter-skelter, benches by the taps
    {
      const C = MR(L.food), w = R(C.x + 1, C.y + 1, 7, C.h - 2), e = R(C.x + 15, C.y + 20, C.w - 16, 16), s = R(C.x + 13, C.y + 44, C.w - 14, 12);
      D('carnBarrels', w, 5, 1); D('carnCrates', w, 3, 1); D('carnBarrels', e, 6, 1); D('carnCrates', e, 3, 1); D('trestleBenches', e, 3, 1);
      D('troupeCaravan', s, 2, 1, rot); D('helterSkelter', e, 1, 2); D('sausageStall', e, 1, 1); D('trashHeap', s, 2, 1); D('lightPole', e, 3, 2); D('lightPole', s, 2, 2); D('pennantMast', w, 2, 2);
    }
    // zone 9, the Apothecary's wagon-slum: more caravans and cages, heaps of rubbish, a fortune booth
    {
      const A9 = L.apoth, q = R(A9.x + 1, A9.y + 1, A9.w - 2, A9.h - 2);
      D('troupeCaravan', q, 3, 1, rot); D('menagerieCage', q, 2, 1, rot); D('trashHeap', q, 3, 1); D('carnCrates', q, 4, 1); D('carnBarrels', q, 4, 1);
      D('fortuneBooth', q, 1, 1); D('lightPole', q, 3, 2); D('balloonSeller', q, 1, 1);
    }
    // zone 8, the Petting Zoo: menagerie cages, a pony carousel, the duck pond
    {
      const A8 = MR(L.apoth), q = R(A8.x + 1, A8.y + 1, A8.w - 2, A8.h - 2);
      D('carousel', q, 1, 2); D('teacupSpinner', q, 1, 2); D('menagerieCage', q, 4, 1, rot); D('duckPond', q, 1, 1); D('candyFlossStall', q, 1, 1); D('trashHeap', q, 2, 1);
      D('carnBarrels', q, 3, 1); D('lightPole', q, 3, 2); D('pennantMast', q, 2, 2);
    }
    // zone 6, the Amphitheatre: round the rim, the coaster's trestles, a plummet tower, a helter-skelter, fight-night stalls
    {
      const nb = R(36, 126, 39, 17), sb = R(36, 176, 39, 13), wb = R(35, 143, 4, 33), eb = R(71, 143, 5, 33);
      for (const x0 of [40, 50, 60]) put('coasterTrack', x0, 143, { len: 4 });
      for (const x0 of [40, 50, 60]) put('coasterTrack', x0, 175, { len: 4 });
      D('plummetTower', nb, 1, 2); D('helterSkelter', sb, 1, 2); D('weightRack', nb, 2, 1); D('sausageStall', nb, 1, 1); D('popcornCart', sb, 1, 1);
      D('trestleBenches', nb, 2, 1); D('trestleBenches', sb, 2, 1); D('pennantMast', nb, 2, 2); D('pennantMast', sb, 2, 2);
      D('lightPole', wb, 2, 2); D('lightPole', eb, 2, 2); D('trashHeap', sb, 1, 1); D('carnBarrels', nb, 2, 1);
    }
    // zone 11, the Bell-Tower: stalls and pennants round the foot of the ziggurat
    {
      const s = R(81, 36, 30, 10), wb = R(77, 2, 4, 44), eb = R(111, 2, 4, 44);
      D('popcornCart', s, 1, 1); D('candyFlossStall', s, 1, 1); D('ringToss', s, 1, 1); D('pennantMast', s, 3, 2); D('lightPole', s, 2, 2);
      D('lightPole', wb, 3, 2); D('lightPole', eb, 3, 2); D('carnBarrels', wb, 2, 1); D('carnCrates', eb, 2, 1);
    }
    // zone 12, the Big Top: ring-side benches, a calliope, the strongman's weights, pennants along the canvas
    {
      const inner = R(81, 72, 30, 54);
      D('trestleBenches', inner, 6, 1); D('calliopeOrgan', inner, 1, 1); D('weightRack', inner, 1, 1); D('popcornCart', inner, 1, 1);
      D('pennantMast', inner, 4, 2); D('carnBarrels', inner, 3, 1);
      for (const q of [R(77, 68, 3, 62), R(112, 68, 3, 62)]) D('lightPole', q, 4, 2);
    }
    // zone 4, the Freakshow: mirror booths and fortune kiosks at the maze's edges
    {
      const F4 = MR(L.amph), edge = R(F4.x + 1, F4.y + F4.h - 5, F4.w - 2, 4);
      D('mirrorBooth', R(F4.x + 1, 126, F4.w - 2, 16), 1, 1); D('fortuneBooth', edge, 1, 1); D('pennantMast', edge, 3, 2); D('lightPole', edge, 3, 2);
    }
    // zone 10, the Boardwalk: lamp posts on the firm rim
    for (const q of [R(77, 131, 38, 2), R(77, 188, 38, 2)]) D('lightPole', q, 4, 3);
    // then crowd each zone's free ground with its own kind of clutter, up to a share of what was free: every piece
    // keeps two clear tiles round it (room for the big beasts to pass), the banners and the items keep their ground
    const PAL = {
      turnstiles: [['popcornCart', 2], ['candyFlossStall', 2], ['toffeeAppleStall', 1], ['lightPole', 2], ['pennantMast', 2], ['carnBarrels', 1], ['balloonSeller', 1]],
      midway: [['ringToss', 3], ['coconutShy', 2], ['duckPond', 1], ['popGunGallery', 2], ['freakTent', 1], ['sausageStall', 1], ['toffeeAppleStall', 1], ['popcornCart', 1], ['lightPole', 2], ['pennantMast', 2], ['balloonSeller', 1], ['trashHeap', 1]],
      marionette: [['freakTent', 1], ['troupeCaravan', 2], ['carnCrates', 2], ['carnBarrels', 2], ['theatreBench', 1], ['lightPole', 2], ['pennantMast', 2], ['calliopeOrgan', 1], ['trashHeap', 1], ['fortuneBooth', 1]],
      foodCourt: [['sausageStall', 3], ['toffeeAppleStall', 2], ['candyFlossStall', 2], ['popcornCart', 2], ['trestleBenches', 4], ['carnBarrels', 2], ['trashHeap', 1], ['lightPole', 2]],
      brewery: [['carnBarrels', 5], ['carnCrates', 3], ['troupeCaravan', 1], ['trestleBenches', 2], ['trashHeap', 1], ['lightPole', 1], ['sausageStall', 1]],
      amphitheatre: [['weightRack', 1], ['sausageStall', 1], ['trestleBenches', 2], ['pennantMast', 2], ['trashHeap', 1], ['carnBarrels', 2], ['lightPole', 2], ['popcornCart', 1]],
      pettingZoo: [['menagerieCage', 3], ['duckPond', 1], ['trashHeap', 2], ['carnBarrels', 1], ['candyFlossStall', 1], ['balloonSeller', 1], ['lightPole', 1]],
      apothecary: [['troupeCaravan', 3], ['menagerieCage', 1], ['carnCrates', 2], ['trashHeap', 2], ['carnBarrels', 1], ['fortuneBooth', 1], ['lightPole', 1]],
      bellTower: [['pennantMast', 2], ['lightPole', 2], ['carnBarrels', 1], ['carnCrates', 1], ['popcornCart', 1]],
      bigTop: [['trestleBenches', 3], ['carnBarrels', 1], ['pennantMast', 1], ['popcornCart', 1]],
    };
    const SHARE = { turnstiles: 0.07, midway: 0.16, marionette: 0.15, foodCourt: 0.18, brewery: 0.18, amphitheatre: 0.14, pettingZoo: 0.14, apothecary: 0.15, bellTower: 0.1, bigTop: 0.08 };
    // the lanes are lined first: stalls, booths and stacks with their fronts on the painted lanes (a lane stays its
    // full width, and two clear tiles part each piece from the next)
    const FRONT = {
      turnstiles: ['popcornCart', 'candyFlossStall', 'toffeeAppleStall', 'pennantMast', 'lightPole'],
      midway: ['ringToss', 'coconutShy', 'popGunGallery', 'sausageStall', 'toffeeAppleStall', 'popcornCart', 'lightPole', 'pennantMast'],
      marionette: ['lightPole', 'pennantMast', 'troupeCaravan', 'carnCrates', 'popcornCart', 'candyFlossStall'],
      foodCourt: ['sausageStall', 'toffeeAppleStall', 'candyFlossStall', 'popcornCart', 'trestleBenches', 'lightPole'],
      brewery: ['carnBarrels', 'carnBarrels', 'carnCrates', 'trestleBenches', 'lightPole'],
      amphitheatre: ['sausageStall', 'popcornCart', 'weightRack', 'pennantMast', 'lightPole'],
      pettingZoo: ['menagerieCage', 'lightPole', 'candyFlossStall', 'pennantMast'],
      apothecary: ['troupeCaravan', 'carnCrates', 'lightPole', 'trashHeap'],
      bellTower: ['pennantMast', 'lightPole', 'popcornCart'],
      bigTop: ['trestleBenches', 'pennantMast'],
    };
    for (const z of zones) {
      const pal = FRONT[z.key];
      if (!pal) continue;
      const rects = z.n === 1 ? [L.lane, L.plaza, MR(L.lane)] : z.rects, bp = points[z.point];
      const items = [...z.rides, ...z.games, ...z.bosses], cand = [];
      for (const rr of rects) for (let y = rr.y + 1; y < rr.y + rr.h - 1; y++) for (let x = rr.x + 1; x < rr.x + rr.w - 1; x++) {
        const i = y * S + x;
        if (occ[i] || paths[i]) continue;
        if (paths[i - 1] || paths[i + 1] || paths[i - S] || paths[i + S]) cand.push([x, y]);
      }
      for (let i = cand.length - 1; i > 0; i--) { const j = r.int(0, i); [cand[i], cand[j]] = [cand[j], cand[i]]; }
      for (const [x0, y0] of cand) {
        const type = pal[r.int(0, pal.length - 1)];
        // turn a long piece to run along the lane
        const alongX = paths[(y0 - 1) * S + x0] || paths[(y0 + 1) * S + x0];
        const ro = (type === 'troupeCaravan' || type === 'trestleBenches' || type === 'menagerieCage' || type === 'sausageStall' || type === 'toffeeAppleStall' || type === 'candyFlossStall' || type === 'popcornCart' || type === 'ringToss' || type === 'coconutShy' || type === 'popGunGallery') && !alongX ? 1 : 0;
        const [w, h] = fp(type, ro);
        // the piece grows away from the lane
        const x = paths[y0 * S + x0 - 1] || alongX ? x0 : x0 - w + 1, y = paths[(y0 - 1) * S + x0] ? y0 : paths[(y0 + 1) * S + x0] ? y0 - h + 1 : y0;
        const cx = x + w / 2, cy = y + h / 2;
        if (Math.hypot(cx - bp.x, cy - bp.y) < 7 || items.some((it) => Math.hypot(cx - it.x, cy - it.y) < 3.5)) continue;
        if (!rects.some((rr) => x >= rr.x && y >= rr.y && x + w <= rr.x + rr.w && y + h <= rr.y + rr.h)) continue;
        let clear = true;
        for (let j = y - 2; j < y + h + 2 && clear; j++) for (let i = x - 2; i < x + w + 2; i++) { if (i < 0 || j < 0 || i >= S || j >= S || occ[j * S + i] === 1) { clear = false; break; } }
        for (let j = y; j < y + h && clear; j++) for (let i = x; i < x + w; i++) if (paths[j * S + i]) { clear = false; break; }
        if (clear) put(type, x, y, { rot: ro });
      }
    }
    for (const z of zones) {
      const pal = PAL[z.key];
      if (!pal) continue;
      const rects = z.n === 1 ? [L.lane, L.plaza, MR(L.lane)] : z.rects, bp = points[z.point];
      const items = [...z.rides, ...z.games, ...z.bosses];
      let free = 0;
      for (const rr of rects) for (let y = rr.y; y < rr.y + rr.h; y++) for (let x = rr.x; x < rr.x + rr.w; x++) if (!occ[y * S + x] && okGround(x, y, false)) free++;
      const total = pal.reduce((a, p) => a + p[1], 0), want = free * SHARE[z.key];
      let built = 0;
      for (let k = 0; k < 6000 && built < want; k++) {
        let pick = r() * total, type = pal[0][0];
        for (const [t, w] of pal) { pick -= w; if (pick <= 0) { type = t; break; } }
        const ro = type === 'troupeCaravan' || type === 'menagerieCage' || type === 'trestleBenches' ? r.int(0, 1) : 0;
        const [w, h] = fp(type, ro), rr = rects[r.int(0, rects.length - 1)];
        // a block of one to three of a kind side by side (a row of stalls, a stack of barrels), parted from the
        // next block by two clear tiles
        const n = w * h <= 2 ? r.int(1, 3) : w * h <= 4 ? r.int(1, 2) : 1, alongX = w >= h;
        const bw = alongX ? w * n : w, bh = alongX ? h : h * n;
        const x = r.int(rr.x + 1, Math.max(rr.x + 1, rr.x + rr.w - bw - 1)), y = r.int(rr.y + 1, Math.max(rr.y + 1, rr.y + rr.h - bh - 1));
        const cx = x + bw / 2, cy = y + bh / 2;
        if (Math.hypot(cx - bp.x, cy - bp.y) < 7 || items.some((it) => Math.hypot(cx - it.x, cy - it.y) < 3.5)) continue;
        let clear = true;
        for (let j = y - 2; j < y + bh + 2 && clear; j++) for (let i = x - 2; i < x + bw + 2; i++) { if (i < 0 || j < 0 || i >= S || j >= S || occ[j * S + i] === 1) { clear = false; break; } }
        for (let j = y; j < y + bh && clear; j++) for (let i = x; i < x + bw; i++) if (occ[j * S + i] || !okGround(i, j, false)) { clear = false; break; }
        if (clear) for (let m = 0; m < n; m++) if (put(type, alongX ? x + m * w : x, alongX ? y : y + m * h, { rot: ro })) built += w * h;
      }
    }
  }

  // ---- the troupe's garrisons: denizens posted about each zone, clear of its banner, doors and items ----
  {
    const used = [];
    const spots = (zn, rects) => {
      const z = Z(zn), bp = points[z.point], c = [];
      const items = [...z.rides, ...z.games, ...z.bosses];
      for (const rr of rects) for (let y = rr.y + 2; y < rr.y + rr.h - 2; y++) for (let x = rr.x + 2; x < rr.x + rr.w - 2; x++) {
        let ok = true;
        for (let j = y - 1; j <= y + 1 && ok; j++) for (let i = x - 1; i <= x + 1; i++) if (occ[j * S + i] === 1 || !okGround(i, j, false)) { ok = false; break; }
        if (!ok || Math.hypot(x - bp.x, y - bp.y) < 6) continue;
        if (doorRects.some((dr) => x >= dr.x - 3 && x < dr.x + dr.w + 3 && y >= dr.y - 3 && y < dr.y + dr.h + 3)) continue;
        if (z.bosses.some((it) => Math.hypot(x - it.x, y - it.y) < 4) || items.some((it) => Math.hypot(x - it.x, y - it.y) < 2)) continue;
        c.push([x, y]);
      }
      return c;
    };
    const post = (zn, rects, list) => {
      const z = Z(zn), cand = spots(zn, rects), mine = [];
      z.troupe = [];
      if (!cand.length) return;
      for (const [unit, n] of list) {
        // the farthest of a few random picks from the posts already taken: the garrison spreads over the zone
        let best = null, bd = -1;
        for (let k = 0; k < 24; k++) {
          const p = cand[r.int(0, cand.length - 1)];
          const d = Math.min(Infinity, ...mine.map((q) => Math.hypot(q[0] - p[0], q[1] - p[1])), ...used.map((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) + 4));
          if (d > bd) { bd = d; best = p; }
        }
        mine.push(best); used.push(best);
        for (let k = 0; k < n; k++) z.troupe.push({ unit, x: best[0] + (k % 2) * 2, y: best[1] + (k >> 1) * 2, leash: 7 });
      }
    };
    const slot = (zn) => Z(zn).rects;
    for (const z of zones) {
      const list = TROUPE_GARRISONS[z.key];
      if (!list) continue;
      if (z.n === 1) post(1, [L.lane, L.plaza, MR(L.lane)], list);
      else if (z.n === 10) {
        // the boardwalk is a mere: its guards stand on the decks
        z.troupe = [];
        for (const [unit, n] of list) for (let k = 0; k < n; k++) {
          const at = unit === 'troupe_fishRider' ? [90 + k * 2, 177] : [k % 2 ? mx(84) : 84, 141];
          z.troupe.push({ unit, x: at[0], y: at[1], leash: 7 });
        }
      } else post(z.n, slot(z.n), list);
    }
  }

  // every banner a zone holds, by index; the gates' too
  Z(1).gates = gates.map((g) => g.point);

  // ---- the armies: both attack; a cap on numbers so the gates can hold them ----
  const BUDGET = 30000, CAP = 240;
  const army = (F) => {
    let pts = BUDGET / (F.cost || 1), groups = muster(F.army, pts, r);
    for (let k = 0; k < 4; k++) { const n = groups.reduce((a, g) => a + g.count, 0); if (n <= CAP) break; pts *= CAP / n; groups = muster(F.army, pts, r); }
    return groups;
  };
  // a hired troupe for each army (carnivalTroupe.js): the same acts for both, from the same share of the points
  const hired = muster(TROUPE_HIRE, BUDGET * TROUPE_HIRE_SHARE, r);
  const withTroupe = (groups) => [...groups, ...hired.map((g) => ({ ...g }))];
  const sides = [
    { name: `${A.adj} host`, posture: 'attack', groups: withTroupe(army(A)), placed: [], leader: leaderOf(attId), faction: attId },
    { name: `${D.adj} host`, posture: 'attack', groups: withTroupe(army(D)), placed: [], leader: leaderOf(defId), faction: defId },
  ];
  const carnival = {
    zones, gates: gates.map((g) => ({ side: g.side, x: g.x, y: g.y, point: g.point, rect: g.rect })),
    doors: doorRects, size: S, version: 1,
  };
  const [NA, NB] = ctx.names || [['Rot'], ['wick']];
  return {
    name: `The Carnival of Chaos at ${r.pick(NA)}${r.pick(NB)}: ${A.adj} and ${D.adj} hosts fight through the plague carnival`,
    mode: 'field', seed, site: 'carnival', defender: defId, attacker: attId,
    scn: {
      size: S, shape: 'carnival', biome: 'swamp', terrainSeed: 1 + r.int(0, 9998), roads: encodeMask(paths), relief: { hills: 0, cliffs: 0 },
      structures: out, sides, points, carnival, style: 'morbus', look: 'morbus', maxTicks: site.maxTicks || 5000, transit: false, // no railway or balloon masts: the carnival's lanes are the way
    },
  };
}
