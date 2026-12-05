// Morgrain Manor: a sprawling estate, laid out from the family's plans, fought over on several floors.
//
// The map is 256 tiles square, north at the top. The host comes up the drive from the south edge.
//
//   north-west   the Zoological Gardens: eight paddocks of beasts in a ring round the Menagerie conservatory
//   north        the house: porch, Central Courtyard, Spiral Stairs, Doubtful Library, Banquet Hall, Grand Foyer
//   north-east   the Grand Opera and Theatre wing
//   east         the Abyssal Aquarium (tanks under glass, open to the lake through a sluice) and the lake below it,
//                with the boathouse pier, the yacht, and an island reached by a ford
//   middle       the Master's Terrace and the Astral and Ley-Line Gardens: reflecting pools, the boxwood labyrinth
//                and the marble sundial
//   west         the Twilight Botanical Walk, the Ruined Folly and the guest village
//   south        the Livery Stables and the Hounds Kennels, the Guardian's Library, the estate gate, the
//                Observatory with the Gamesman's chessboard on its top tier, and Morgan's Plot cemetery
//
// Floors. A tile has one height (0 to 3) and a soldier climbs one level at a step, or any number by a ladder:
//   0  the ground floors, the gardens, the paddocks
//   1  terraces, daises, stages, mezzanines, lofts, piers and decks over the water
//   2  the house's roof walk (its outer walls are castle walls), the opera's upper boxes, the high lofts, and the
//      galleries: walkways that soldiers fight along while others pass underneath them
//   3  the corner towers, the folly, the alpine crag and the Observatory's top tier
// Below the water there is one floor more: submarines and sea beasts fight there (src/engine/deep.js) while ships
// fight on the surface. The aquarium's tanks are part of the same water as the lake.
//
// This module imports nothing: terrain.js calls manorTerrain, structures.js merges MANOR_STRUCTURES, and worldgen.js
// passes in what the generator needs.

export const MANOR_SIZE = 256;
const GRASS = 0, SAND = 1, SHALLOW = 2, DEEP = 3, FORD = 4; // as in terrain.js

// ---------- where everything is (map tiles) ----------
export const HOUSE = { x: 98, y: 24 };                      // the house's north-west corner
export const LAKE = { cx: 212, cy: 152, rx: 34, ry: 44 };
export const ISLE = { x: 228, y: 166, r: 6 };
export const DEPLOY = { x: 96, y: 230, w: 64, h: 24 };       // where the host forms up
const TANKS = {
  trench: { x: 196, y: 78, w: 33, h: 19 },                   // the Abyssal Trench Tank
  sluice: { x: 209, y: 96, w: 7, h: 24 },                    // down to the lake
  kelp: { cx: 186, cy: 87, r: 8 }, kelpLink: { x: 190, y: 85, w: 8, h: 5 },
  polar: { cx: 238, cy: 87, r: 8 }, polarLink: { x: 227, y: 85, w: 6, h: 5 },
  jelly: { cx: 212, cy: 69, r: 5 }, jellyLink: { x: 210, y: 72, w: 5, h: 8 },
};
const POOLS = [{ x: 97, y: 137, w: 6, h: 51 }, { x: 154, y: 137, w: 6, h: 51 }]; // the sunken reflecting pools
const ZOO = { cx: 50, cy: 64, rx: 33, ry: 44 };
// the rooms of the house, for the garrison's deployment when it has no posts to stand on (map tiles)
export const ROOMS = [
  { x: HOUSE.x + 5, y: HOUSE.y + 42, w: 53, h: 46 }, { x: HOUSE.x + 21, y: HOUSE.y + 16, w: 14, h: 25 },
  { x: HOUSE.x + 5, y: HOUSE.y + 16, w: 15, h: 25 }, { x: HOUSE.x + 36, y: HOUSE.y + 16, w: 22, h: 25 },
];

// ---------- the pieces only this map has (merged into STRUCTURES) ----------
// `skin` picks the look of a tier in src/render/props/manor.js. Tiers and piers have no hit points: floors stand.
const tier = (name, level, skin, color, more = {}) => ({ name, instanced: true, w: 4, h: 4, stretch: true, stretch2: true, level, model: 'manorTier', skin, color, ...more });
export const MANOR_STRUCTURES = {
  manorBlock:   { name: 'Stone wall',        w: 1, h: 1, blocksMove: true, blocksLos: true, losHeight: 2, hp: 300, instanced: true, model: 'manorBlock', color: 0x4a4850 },
  bookcase:     { name: 'Bookcase',          w: 1, h: 1, blocksMove: true, cover: true, hp: 120, instanced: true, model: 'manorBookcase', color: 0x5a3c24 },
  manorShelf:   { name: 'Bookshelves',       w: 2, h: 1, blocksMove: true, cover: true, hp: 160, instanced: true, model: 'manorShelf', color: 0x5a3c24 },
  hedge:        { name: 'Boxwood hedge',     instanced: true, w: 4, h: 1, stretch: true, blocksMove: true, cover: true, hp: 140, model: 'manorHedge', color: 0x16301a },
  gardenWall:   { name: 'Garden wall',       instanced: true, w: 4, h: 1, stretch: true, blocksMove: true, cover: true, hp: 380, model: 'manorBalustrade', color: 0x5a5860 },
  balustrade:   { name: 'Balustrade',        instanced: true, w: 4, h: 1, stretch: true, cover: true, hp: 160, model: 'manorBalustrade', color: 0x6a6870 },
  ironFence:    { name: 'Iron fence',        instanced: true, w: 4, h: 1, stretch: true, blocksMove: true, hp: 260, model: 'manorFence', color: 0x2c2c30 },
  manorGallery: { name: 'Gallery',           instanced: true, w: 4, h: 1, stretch: true, level: 2, ladder: true, span: true, hp: 520, model: 'manorGallery', color: 0x2e2018 },
  feastTable:   { name: 'Feast table',       instanced: true, w: 6, h: 2, cover: true, hp: 220, model: 'manorTable', color: 0x24160e },
  hauntedTree:  { instanced: true, name: 'Haunted tree',      w: 1, h: 1, blocksMove: true, blocksLos: true, losHeight: 3, model: 'manorHauntedTree', color: 0x14100e },
  deadTree:     { instanced: true, name: 'Dead tree',         w: 1, h: 1, blocksMove: true, blocksLos: true, losHeight: 3, model: 'manorDeadTree', color: 0x1a1512 },
  graveThorn:   { name: 'Grave-thorn',       instanced: true, w: 1, h: 1, cover: true, model: 'manorThorn', color: 0x1c2416 },
  demonGate:    { name: 'Demon gate',        w: 2, h: 2, cover: true, hp: 900, model: 'manorGate', color: 0x2a0a14 },
  manorBed:     { name: 'Four-poster bed',   instanced: true, w: 2, h: 3, blocksMove: true, cover: true, hp: 200, model: 'manorBed', color: 0x4a0a1a },
  manorBunk:    { name: 'Servant\'s cot',    instanced: true, w: 1, h: 2, blocksMove: true, cover: true, hp: 100, model: 'manorBunk', color: 0x3a342c },
  manorHearth:  { name: 'Kitchen hearth',    w: 4, h: 2, blocksMove: true, blocksLos: true, losHeight: 2, hp: 900, model: 'manorHearth', color: 0x3a3438 },
  manorCauldron:{ name: 'Cauldron',          fx: ['steam', 'bubbles'], fxY: 1.2, instanced: true, w: 2, h: 2, blocksMove: true, cover: true, hp: 300, model: 'manorCauldron', color: 0x18181c },
  alchemyBench: { name: 'Alchemy bench',     instanced: true, w: 3, h: 1, blocksMove: true, cover: true, hp: 180, model: 'manorAlchemy', color: 0x3a2a1e },
  treasurePile: { name: 'Treasure hoard',    instanced: true, w: 2, h: 2, blocksMove: true, cover: true, model: 'manorTreasure', color: 0xe8c040 },
  curioCabinet: { name: 'Curio cabinet',     instanced: true, w: 2, h: 1, blocksMove: true, cover: true, hp: 160, model: 'manorCurio', color: 0x2a1c14 },
  billiardTable:{ name: 'Billiard table',    instanced: true, w: 3, h: 2, blocksMove: true, cover: true, hp: 260, model: 'manorBilliards', color: 0x143a22 },
  kennel:       { name: 'Kennel',            instanced: true, w: 2, h: 2, blocksMove: true, cover: true, hp: 220, model: 'manorKennel', color: 0x2a2018 },
  sarcophagus:  { name: 'Sarcophagus',       instanced: true, w: 1, h: 2, blocksMove: true, cover: true, hp: 400, model: 'manorSarcophagus', color: 0x5a585a },
  weaponRack:   { name: 'Weapon rack',       instanced: true, w: 2, h: 1, blocksMove: true, cover: true, hp: 160, model: 'manorRack', color: 0x2a1c14 },
  hookahLounge: { name: 'Hookah divan',      instanced: true, w: 2, h: 2, cover: true, model: 'manorDivan', color: 0x5a0a2a },
  manorThrone:  { name: 'Morgrain throne',   w: 2, h: 2, blocksMove: true, cover: true, hp: 600, model: 'manorThrone', color: 0x1c1a20 },
  candelabra:   { name: 'Candelabra',        instanced: true, w: 1, h: 1, cover: true, model: 'manorCandelabra', color: 0x2a2a30 },
  orrery:       { name: 'Celestial orrery',  w: 3, h: 3, blocksMove: true, cover: true, hp: 600, model: 'manorOrrery', color: 0xb08a3a },
  sundial:      { name: 'Marble sundial',    w: 6, h: 6, cover: true, model: 'manorSundial', color: 0x8a8890 },
  glassDome:    { name: 'Glass dome',        w: 8, h: 8, stretch: true, stretch2: true, overWater: true, model: 'manorDome', color: 0x9fd0d8 },
  glassHouse:   { name: 'Glass atrium',      w: 8, h: 8, stretch: true, stretch2: true, model: 'manorGlassHouse', color: 0x9fd0d8 },
  tierStone1:   tier('Stone terrace', 1, 'stone', 0x4c4a52),
  tierStone2:   tier('Upper terrace', 2, 'stone', 0x46444c),
  tierStone3:   tier('Top tier', 3, 'stone', 0x403e46),
  tierMarble1:  tier("Master's Terrace", 1, 'marble', 0x7a7880),
  tierChess3:   tier("Gamesman's chessboard", 3, 'chess', 0xb8b4bc),
  tierRock1:    tier('Rock ledge', 1, 'rock', 0x3a3838),
  tierRock2:    tier('Rock shelf', 2, 'rock', 0x403e3e),
  tierRock3:    tier('Crag', 3, 'rock', 0x464444),
  tierWood1:    tier('Timber floor', 1, 'wood', 0x33241a),
  tierWood2:    tier('Upper loft', 2, 'wood', 0x2c1f16),
  pierWood1:    tier('Pier', 1, 'pier', 0x33241a, { ladder: true, overWater: true }),
  pierWood2:    tier('Viewing gallery', 2, 'pier', 0x2c1f16, { overWater: true }),
  // ---- the bathhouse (data/bathhouse.js) ----
  tierBasalt1:  tier('Basalt tier', 1, 'basalt', 0x1c1a20),
  tierBasalt2:  tier('Upper basalt tier', 2, 'basalt', 0x16141a),
  tierLime1:    tier('Limestone basin', 1, 'lime', 0x7a7466),
  tierLime2:    tier('Limestone step', 2, 'lime', 0x837d6e),
  tierLime3:    tier('Grotto crag', 3, 'lime', 0x6e695c),
  tierObsidian1: tier('Lounge colonnade', 1, 'obsidian', 0x24222c),
  ironWalk1:    tier('Wrought-iron walkway', 1, 'pier', 0x1c1c22, { ladder: true, overWater: true }),
  astrolabe:    { name: 'Astrolabe chandelier', instanced: true, w: 1, h: 1, overWater: true, model: 'manorChandelier', color: 0xb08a3a },
  lancet:       { name: 'Stained-glass lancet', instanced: true, w: 1, h: 1, blocksMove: true, blocksLos: true, losHeight: 3, hp: 300, model: 'manorLancet', color: 0x2a2830 },
  waterfall:    { name: 'Waterfall',         instanced: true, w: 1, h: 1, cover: true, fx: 'mist', fxY: -0.5, model: 'manorWaterfall', color: 0x7a7466 },
  steamVent:    { name: 'Steam vent',        instanced: true, w: 1, h: 1, cover: true, fx: 'steam', model: 'manorSteamVent', color: 0x2a2a30 },
  massageTable: { name: 'Massage table',     instanced: true, w: 1, h: 2, blocksMove: true, cover: true, hp: 100, model: 'manorBunk', color: 0x4a3a5a },
  gothicRampart: { name: 'Gothic rampart',   instanced: true, w: 4, h: 1, stretch: true, level: 2, hp: 1400, model: 'manorRampart', color: 0x2a2830 },
  gothicTower:  { name: 'Spired tower',      w: 3, h: 3, level: 3, hp: 2200, model: 'manorGothicTower', color: 0x26242c },
  gothicWall:   { name: 'Gothic wall',       instanced: true, w: 4, h: 1, stretch: true, blocksMove: true, blocksLos: true, losHeight: 2, hp: 700, model: 'manorGothicWall', color: 0x2e2c36 },
  // ---- the Subterranean Vault (data/vault.js) ----
  bedrock:      tier('Vault wall', 3, 'vault', 0x24222a),
  vaultDoor:    { name: 'Astrolabe vault door', w: 3, h: 1, door: true, blocksLos: true, losHeight: 3, hp: 2200, model: 'manorVaultDoor', color: 0xb08a3a },
  brassElevator: { name: 'Brass elevator',   w: 4, h: 4, cover: true, model: 'manorElevator', color: 0xb08a3a },
  bullionStack: { name: 'Bullion',           instanced: true, w: 2, h: 1, blocksMove: true, cover: true, model: 'manorBullion', color: 0xe8c040 },
  gemChest:     { name: 'Chest of gemstones', instanced: true, w: 1, h: 1, blocksMove: true, cover: true, model: 'manorGemChest', color: 0x3a2418 },
  strongbox:    { name: 'Strongbox',         w: 2, h: 2, blocksMove: true, blocksLos: true, losHeight: 2, hp: 1200, model: 'manorStrongbox', color: 0x34343c },
  displayCase:  { name: 'Display case',      instanced: true, w: 1, h: 1, blocksMove: true, cover: true, hp: 120, model: 'manorDisplay', color: 0x2a2830 },
  reliquary:    { name: 'Reliquary',         w: 2, h: 2, blocksMove: true, cover: true, hp: 400, model: 'manorReliquary', color: 0xe8c040 },
  painting:     { name: 'Painting',          instanced: true, w: 2, h: 1, blocksMove: true, cover: true, hp: 80, model: 'manorPainting', color: 0xb08a3a },
  scrollRack:   { name: 'Scroll rack',       instanced: true, w: 2, h: 1, blocksMove: true, cover: true, hp: 160, model: 'manorScrollRack', color: 0x2a1c14 },
  lectern:      { name: 'Lectern',           instanced: true, w: 1, h: 1, cover: true, model: 'manorLectern', color: 0x2a1c14 },
  runeWard:     { name: 'Security ward',     instanced: true, w: 2, h: 2, model: 'manorWard', color: 0x9a5aff },
  containCircle: { name: 'Containment circle', w: 8, h: 8, fx: 'mist', fxY: 0.2, fxR: 3, model: 'manorWard', color: 0xc84aff },
  gothicPillar: { name: 'Clustered column',  instanced: true, w: 1, h: 1, blocksMove: true, blocksLos: true, losHeight: 3, hp: 400, model: 'manorPillar', color: 0x2a2830 },
  gothicGate:   { name: 'Bathhouse door',    w: 3, h: 1, door: true, blocksLos: true, losHeight: 2, hp: 900, model: 'manorGothicGate', color: 0x3a2418 },
  grandFountain: { name: 'Grand fountain',   w: 3, h: 3, blocksMove: true, cover: true, hp: 500, fx: ['spray', 'mist'], fxY: 0.5, fxR: 1.1, model: 'manorGrandFountain', color: 0x3a3842 },
  wallFountain: { name: 'Wall fountain',     instanced: true, w: 1, h: 1, blocksMove: true, cover: true, hp: 200, fx: 'spray', fxY: 0.7, fxR: 0.2, model: 'manorWallFountain', color: 0x34323c },
  statuary:     { name: 'Statue',            instanced: true, w: 1, h: 1, blocksMove: true, blocksLos: true, losHeight: 3, hp: 300, model: 'manorStatuary', color: 0x34323c },
  steamUrn:     { name: 'Steaming urn',      instanced: true, w: 1, h: 1, blocksMove: true, cover: true, hp: 120, fx: 'steam', fxY: 1.35, fxR: 0.15, model: 'manorUrn', color: 0x2a2830 },
  mosaic:       { name: 'Floor mosaic',      instanced: true, w: 4, h: 4, model: 'manorMosaic', color: 0x16161c },
  mosaicGreat:  { name: 'Great mosaic',      w: 6, h: 6, model: 'manorMosaic', color: 0x16161c },
  bubbler:      { name: 'Spring',            instanced: true, w: 1, h: 1, overWater: true, fx: 'bubbles', fxY: 0.02, fxR: 0.5, model: 'manorBubbler', color: 0x9ae8f0 },
  cascade:      { name: 'Water wall',        instanced: true, w: 4, h: 1, stretch: true, blocksMove: true, blocksLos: true, losHeight: 3, hp: 600, fx: 'mist', fxY: 0.4, model: 'manorCascade', color: 0x1c1a22 },
  brazier:      { name: 'Brazier',           instanced: true, w: 1, h: 1, cover: true, fx: 'steam', fxY: 1.5, fxR: 0.1, model: 'manorBrazier', color: 0x2a2a30 },
  tonicBar:     { name: 'Tea and tonic bar', instanced: true, w: 3, h: 1, blocksMove: true, cover: true, hp: 180, model: 'manorAlchemy', color: 0x2a1a22 },
};

// ---------- the ground ----------
const inRect = (r, x, y) => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;
const inDisc = (d, x, y, grow = 0) => Math.hypot(x + 0.5 - d.cx, y + 0.5 - d.cy) <= d.r + grow;
/** the estate's ground: the lake and its isle, the aquarium's tanks, the pools, the paddocks' sand and streams */
export function manorTerrain(S) {
  const t = new Uint8Array(S * S);
  if (S !== MANOR_SIZE) return t;
  const set = (x, y, v) => { if (x >= 0 && y >= 0 && x < S && y < S) t[y * S + x] = v; };
  const box = (r, v) => { for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) set(x, y, v); };
  const disc = (d, v, grow = 0) => { for (let y = Math.floor(d.cy - d.r - grow - 1); y <= d.cy + d.r + grow + 1; y++) for (let x = Math.floor(d.cx - d.r - grow - 1); x <= d.cx + d.r + grow + 1; x++) if (inDisc(d, x, y, grow)) set(x, y, v); };
  // the lake: deep in the middle, a shallow rim and a strand
  for (let y = LAKE.cy - LAKE.ry - 4; y <= LAKE.cy + LAKE.ry + 4; y++) for (let x = LAKE.cx - LAKE.rx - 4; x <= LAKE.cx + LAKE.rx + 4; x++) {
    const a = Math.atan2(y - LAKE.cy, x - LAKE.cx), wob = 1 + 0.05 * Math.sin(a * 5) + 0.03 * Math.sin(a * 9 + 1);
    const d = Math.hypot((x + 0.5 - LAKE.cx) / (LAKE.rx * wob), (y + 0.5 - LAKE.cy) / (LAKE.ry * wob));
    if (d < 0.9) set(x, y, DEEP); else if (d < 1) set(x, y, SHALLOW); else if (d < 1.05) set(x, y, SAND);
  }
  // the isle and the ford out to it
  const isle = { cx: ISLE.x + 0.5, cy: ISLE.y + 0.5, r: ISLE.r };
  disc(isle, SHALLOW, 2); disc(isle, SAND, 1); disc(isle, GRASS);
  for (let x = ISLE.x + ISLE.r; x < LAKE.cx + LAKE.rx + 3; x++) for (let y = ISLE.y - 1; y <= ISLE.y + 1; y++) if (t[y * S + x] === DEEP || t[y * S + x] === SHALLOW) set(x, y, FORD);
  // the aquarium: every tank is open water joined to the lake
  box(TANKS.trench, DEEP); box(TANKS.sluice, DEEP);
  disc(TANKS.kelp, DEEP); box(TANKS.kelpLink, DEEP);
  disc(TANKS.polar, DEEP); box(TANKS.polarLink, DEEP);
  disc(TANKS.jelly, DEEP); box(TANKS.jellyLink, DEEP);
  box({ x: 167, y: 105, w: 10, h: 13 }, SHALLOW); // the Grotto Pool
  // the gardens' reflecting pools, the menagerie's pond
  for (const p of POOLS) box(p, SHALLOW);
  disc({ cx: 50.5, cy: 68, r: 2.5 }, SHALLOW);
  // the paddocks: the desert's sand, the rainforest's stream, the reptile house's wallow
  box({ x: 64, y: 87, w: 18, h: 16 }, SAND);
  for (let x = 75; x < 92; x++) { const y = 64 + Math.round(3 * Math.sin(x * 0.55)); set(x, y, FORD); set(x, y + 1, FORD); }
  disc({ cx: 13, cy: 60, r: 3 }, FORD);
  return t;
}

// ---------- the generator ----------
/**
 * ctx: { r (rng with int/pick/chance), seed, defId, attId, D, A, site, muster, leaderOf, encodeMask, fp (footprint fn),
 *        structures (STRUCTURES), units (UNITS), ships (SHIPS), creatures (CREATURES), undersea(id) }
 * returns { name, mode, seed, site, defender, attacker, scn } like the other generators.
 */
/** the building kit a Morgrain map is laid out with (the estate here, the bathhouse in data/bathhouse.js) */
export function manorKit(ctx, S, T) {
  const { r, fp, structures: ST } = ctx;
  const occ = new Uint8Array(S * S);   // 1 = something stands here
  const paths = new Uint8Array(S * S); // floors, paving and drives, for drawing (and kept clear of trees)
  const out = [], points = [];
  const SCENERY = new Set(['tree', 'pine', 'rock']);

  // ---- placing ----
  const size = (type, e) => fp(type, e.rot || 0, e.len, e.wid);
  /** place a piece at a map tile; `force` lets it meet or stand on what is there (walls meeting, tiers stacked) */
  const place = (type, x, y, extra = {}, force = false) => {
    const def = ST[type];
    if (!def) return false;
    const [w, h] = size(type, extra);
    if (x < 1 || y < 1 || x + w > S - 1 || y + h > S - 1) return false;
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) {
      const k = j * S + i;
      if (!force && occ[k]) return false;
      if (!def.overWater && (T[k] === DEEP || (SCENERY.has(type) && T[k] !== GRASS && T[k] !== SAND))) return false;
    }
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) occ[j * S + i] = 1;
    out.push({ type, x, y, rot: 0, ...extra });
    return true;
  };
  const floor = (x, y, w, h) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (i >= 0 && j >= 0 && i < S && j < S) paths[j * S + i] = 1; };
  const road = (x0, y0, x1, y1, wide = 3) => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let k = 0; k <= n; k++) floor(Math.round(x0 + ((x1 - x0) * k) / n) - (wide >> 1), Math.round(y0 + ((y1 - y0) * k) / n) - (wide >> 1), wide, wide);
  };
  /** the stretches of [from, to) left when the openings are cut out */
  const cuts = (from, to, gaps) => {
    const list = [];
    let cur = from;
    for (const [a, b] of [...gaps].sort((p, q) => p[0] - q[0])) { if (a > cur) list.push([cur, Math.min(a, to)]); cur = Math.max(cur, b); }
    if (cur < to) list.push([cur, to]);
    return list.filter(([a, b]) => b > a);
  };
  /** a run of a stretching piece (castle wall, hedge, fence, gallery) along a row or a column, in lengths of at most `max` */
  const run = (type, horiz, fixed, from, to, gaps = [], max = 8, extra = {}) => {
    for (const [a, b] of cuts(from, to, gaps)) for (let p = a; p < b; p += max) {
      const len = Math.min(max, b - p);
      place(type, horiz ? p : fixed, horiz ? fixed : p, { rot: horiz ? 0 : 1, len, ...extra }, true);
    }
  };
  /** an inner wall: four-tile pieces, single blocks for what is left over */
  const wall = (horiz, fixed, from, to, gaps = []) => {
    for (const [a, b] of cuts(from, to, gaps)) {
      let p = a;
      for (; p + 4 <= b; p += 4) place('wall', horiz ? p : fixed, horiz ? fixed : p, { rot: horiz ? 0 : 1 }, true);
      for (; p < b; p++) place('manorBlock', horiz ? p : fixed, horiz ? fixed : p, {}, true);
    }
  };
  /** the rows of a disc (or a ring, with rIn) as rectangles: [x, y, w, h] */
  const discRects = (cx, cy, rOut, rIn = 0) => {
    const rows = [];
    for (let y = Math.floor(cy - rOut); y <= Math.ceil(cy + rOut); y++) {
      const spans = [];
      let start = -1;
      for (let x = Math.floor(cx - rOut) - 1; x <= Math.ceil(cx + rOut) + 1; x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy), inside = d <= rOut && d >= rIn;
        if (inside && start < 0) start = x;
        if (!inside && start >= 0) { spans.push([start, x - start]); start = -1; }
      }
      rows.push({ y, spans });
    }
    const rects = [], open = new Map();
    for (const { y, spans } of rows) {
      const seen = new Set();
      for (const [x, w] of spans) {
        const key = `${x}:${w}`; seen.add(key);
        if (open.has(key)) open.get(key)[3]++; else { const q = [x, y, w, 1]; open.set(key, q); rects.push(q); }
      }
      for (const key of [...open.keys()]) if (!seen.has(key)) open.delete(key);
    }
    return rects;
  };
  const tierDisc = (type, cx, cy, rOut, rIn = 0) => { for (const [x, y, w, h] of discRects(cx, cy, rOut, rIn)) place(type, x, y, { len: w, wid: h }, true); };
  /** single pieces round a circle, leaving out the bearings `skip` says to */
  const ring = (type, cx, cy, rad, skip = () => false) => {
    const seen = new Set();
    for (let k = 0; k < Math.ceil(rad * 8); k++) {
      const a = (k / Math.ceil(rad * 8)) * Math.PI * 2;
      const x = Math.floor(cx + Math.cos(a) * rad), y = Math.floor(cy + Math.sin(a) * rad), key = y * S + x;
      if (seen.has(key) || skip(a)) continue;
      seen.add(key);
      place(type, x, y, {}, true);
    }
  };
  const nearAngle = (a, to, within) => Math.abs(Math.atan2(Math.sin(a - to), Math.cos(a - to))) < within;
  const P = (x, y, side, role, name, more = {}) => points.push({ x, y, side, role, name, ...more });
  // what the first side to take a point gains (engine/manor.js), and the neutral residents waiting on it
  const perks = [], residents = [];
  const perk = (point, o) => perks.push({ point, ...o });
  const folk = (unit, tag, spots, becomes = unit) => { for (const [x, y] of spots) residents.push({ unit, x, y, tag, becomes }); };
  const scatter = (type, x0, y0, w, h, n, tries = n * 6) => { let k = 0; for (let i = 0; i < tries && k < n; i++) if (place(r.pick([].concat(type)), r.int(x0, x0 + w - 1), r.int(y0, y0 + h - 1))) k++; };
  return { occ, paths, out, points, perks, residents, place, floor, road, cuts, run, wall, discRects, tierDisc, ring, nearAngle, P, perk, folk, scatter };
}

export function generateManor(ctx) {
  const { r, seed, defId, attId, D, A, site, muster, leaderOf, encodeMask } = ctx;
  const S = MANOR_SIZE, T = manorTerrain(S);
  const lairs = [];
  const { occ, paths, out, points, perks, residents, place, floor, road, run, wall, tierDisc, ring, nearAngle, P, perk, folk, scatter } = manorKit(ctx, S, T);

  // =====================================================================================================
  // THE HOUSE (from the plan). Local tiles: (0, 0) is its north-west corner; the main door is in the south front.
  // Its outer walls are castle walls: their tops are the roof walk (level 2), the corner towers stand a level higher.
  // =====================================================================================================
  {
    const ox = HOUSE.x, oy = HOUSE.y;
    const cw = (horiz, fixed, from, to, gaps) => run('castleWall', horiz, fixed + (horiz ? oy : ox), from + (horiz ? ox : oy), to + (horiz ? ox : oy), (gaps || []).map(([a, b]) => [a + (horiz ? ox : oy), b + (horiz ? ox : oy)]));
    const pw = (horiz, fixed, from, to, gaps) => wall(horiz, fixed + (horiz ? oy : ox), from + (horiz ? ox : oy), to + (horiz ? ox : oy), (gaps || []).map(([a, b]) => [a + (horiz ? ox : oy), b + (horiz ? ox : oy)]));
    const put = (type, lx, ly, extra, force) => place(type, lx + ox, ly + oy, extra, force);
    // the shell
    cw(true, 0, 23, 38, [[28, 33]]);                 // the porch, open to the north
    cw(false, 23, 1, 15); cw(false, 37, 1, 15);
    cw(true, 15, 4, 59, [[24, 37]]);                 // the north front
    cw(false, 4, 16, 88, [[55, 71]]);                // the west front, open to its bay
    cw(false, 58, 16, 88, [[55, 71]]);               // the east front
    cw(true, 88, 4, 59, [[28, 31]]);                 // the south front, with the main door
    put('castleGate', 28, 88, { side: 1 }, true);
    cw(false, 0, 54, 72); cw(true, 54, 1, 4); cw(true, 71, 1, 4);          // the west bay
    cw(false, 62, 54, 72); cw(true, 54, 59, 62); cw(true, 71, 59, 62);     // the east bay
    for (const [tx, ty] of [[2, 13], [56, 13], [2, 86], [56, 86]]) put('castleTower', tx, ty, {}, true);
    // the rooms
    pw(true, 41, 5, 58, [[8, 13], [24, 31], [46, 51]]);
    pw(false, 20, 16, 41, [[26, 30]]);
    pw(false, 35, 16, 41, [[26, 30]]);
    // stairs to the roof walk, inside every range
    for (const [sx, sy, rot] of [[6, 16, 0], [52, 16, 0], [25, 1, 0], [5, 44, 1], [5, 82, 1], [57, 44, 1], [57, 82, 1], [10, 87, 0], [48, 87, 0]]) put('stairs', sx, sy, { rot });
    // the south range: the Banquet Hall in the middle, a wing of rooms on either side
    pw(false, 20, 42, 88, [[50, 54], [78, 82]]);
    pw(false, 43, 42, 88, [[50, 54], [78, 82]]);
    pw(true, 64, 5, 20, [[11, 15]]);
    pw(true, 64, 44, 58, [[49, 53]]);
    put('tierStone1', 25, 43, { len: 12, wid: 5 });                       // the high table's dais
    for (const tx of [24, 37]) for (const ty of [50, 57, 64]) put('feastTable', tx, ty, { rot: 1 });
    for (const gy of [72, 73]) run('manorGallery', true, gy + oy, 21 + ox, 43 + ox);   // the minstrels' gallery
    // the Bedchambers: a whole upper floor over the Grand Foyer. Soldiers fight in the bedrooms while others
    // fight in the foyer beneath them.
    for (let gy = 76; gy <= 86; gy++) run('manorGallery', true, gy + oy, 21 + ox, 43 + ox, [], 8, { room: 'bed' });
    // the Kitchens (north-west of the hall)
    put('manorHearth', 7, 43); put('feastTable', 9, 50); put('manorCauldron', 6, 58); put('manorCauldron', 16, 51); put('candelabra', 13, 47);
    for (const [cx, cy] of [[16, 44], [17, 44], [16, 60], [6, 62], [18, 56]]) put('crates', cx, cy);
    // the Apothecary and Perfumery (south-west)
    for (const sy of [67, 71, 75]) for (const sx of [6, 11, 16]) put(sy === 71 ? 'manorShelf' : 'alchemyBench', sx, sy);
    put('manorCauldron', 11, 80); put('candelabra', 8, 82); put('candelabra', 15, 82); for (const [cx, cy] of [[6, 85], [17, 85], [17, 66]]) put('bookcase', cx, cy);
    // the Curio Room (north-east)
    put('orrery', 49, 51); for (const [cx, cy] of [[46, 45], [55, 45], [46, 60], [55, 60]]) put('statue', cx, cy);
    for (const cx of [47, 50, 53]) { put('curioCabinet', cx, 43); put('curioCabinet', cx, 62); }
    for (const cy of [47, 51, 55]) { put('curioCabinet', 45, cy, { rot: 1 }); put('curioCabinet', 56, cy, { rot: 1 }); }
    // the Recreation Wing (south-east): the billiard tables and the card room's benches
    put('billiardTable', 47, 68); put('billiardTable', 52, 72); put('billiardTable', 47, 76); put('theatreBench', 46, 82); put('theatreBench', 51, 82); put('candelabra', 50, 85); put('candelabra', 45, 66);
    P(ox + 12, oy + 55, 2, 'post', 'Kitchens');
    perk('Kitchens', { supply: 30, units: [['manor_cook', 6]], mage: 'manor_chef', text: 'The kitchens: stores, kitchen hands who build defences, and the Culinary Wizard' });
    // the Treasure Vault, in the north-west room behind the Spiral Stairs
    for (const [tx, ty] of [[6, 30], [9, 33], [6, 36], [16, 30], [17, 35], [13, 38]]) put('treasurePile', tx, ty);
    P(ox + 12, oy + 34, 2, 'post', 'Treasure Vault');
    perk('Treasure Vault', { supply: 40, units: [['manor_goldDragon', 1], ['manor_goldKnight', 6]], text: 'The treasure vault: its gold, the Gem-Clad Hoard Dragon and the Gilded Knights' });
    // the bedchambers in the bays, and the throne on the dais
    for (const by of [56, 61, 66]) { put('manorBed', 1, by); put('manorBed', 60, by); }
    put('manorThrone', 30, 44, {}, true); put('candelabra', 26, 49); put('candelabra', 35, 49);
    P(ox + 51, oy + 56, 1, 'post', 'Curio Room');
    // the Spiral Stairs: a stair turret to the roof
    put('tower', 11, 26); for (const [cx, cy] of [[6, 19], [6, 20], [18, 19], [18, 38]]) put('crates', cx, cy);
    // the Central Courtyard
    put('fountain', 27, 27); for (const [px, py] of [[22, 18], [33, 18], [22, 38], [33, 38]]) put('pillar', px, py);
    // the Doubtful Library: shelves below, a reading mezzanine above
    put('tierWood1', 50, 17, { len: 7, wid: 23 });
    for (const sx of [38, 42, 46]) for (let sy = 18; sy <= 36; sy += 3) put('manorShelf', sx, sy, { rot: 1 });
    for (let sy = 19; sy <= 36; sy += 4) put('manorShelf', 55, sy, { rot: 1 }, true);
    put('statue', 26, 3); put('statue', 34, 3);
    for (const [fx, fy, fw, fh] of [[5, 16, 53, 72], [24, 1, 13, 14], [1, 55, 3, 16], [59, 55, 3, 16]]) floor(fx + ox, fy + oy, fw, fh);
    P(ox + 30, oy + 66, 1, 'hq', 'Banquet Hall');
    P(ox + 29, oy + 82, 1, 'post', 'Grand Foyer');
    P(ox + 27, oy + 33, 1, 'post', 'Central Courtyard');
  }

  // ---- the Master's Terrace, before the south front ----
  place('tierMarble1', 110, 113, { len: 36, wid: 8 });
  run('balustrade', true, 121, 110, 146, [[122, 134]], 6);
  for (const sx of [109, 146]) { place('statue', sx, 113); place('statue', sx, 120); }
  floor(104, 113, 48, 12);
  P(128, 123, 1, 'post', "Master's Terrace");

  // ---- the Grotto Pool and Bathhouse, east of the terrace ----
  {
    const x0 = 163, x1 = 182, y0 = 100, y1 = 123;
    wall(true, y0, x0, x1); wall(true, y1 - 1, x0, x1, [[170, 174]]);
    wall(false, x0, y0 + 1, y1 - 1, [[110, 114]]); wall(false, x1 - 1, y0 + 1, y1 - 1);
    floor(x0, y0, x1 - x0, y1 - y0);
    place('tierRock1', 164, 101, { len: 17, wid: 3 });                     // the grotto's ledge, with the steam rooms on it
    place('tierRock2', 176, 101, { len: 5, wid: 2 }, true);
    for (const [px, py] of [[165, 105], [178, 105], [165, 118], [178, 118]]) place('pillar', px, py);
    place('fountain', 171, 119); place('statue', 179, 112);
    P(172, 120, 2, 'post', 'Grotto Bathhouse');
    perk('Grotto Bathhouse', { mage: 'manor_waterMage', text: 'The bathhouse: the Tide-Witch and her water elementals' });
    road(152, 118, 163, 112, 3); road(172, 123, 172, 127, 3);
  }

  // =====================================================================================================
  // THE ASTRAL AND LEY-LINE GARDENS
  // =====================================================================================================
  {
    const x0 = 92, x1 = 165, y0 = 126, y1 = 198;
    run('gardenWall', true, y0, x0, x1, [[118, 139]]);
    run('gardenWall', true, y1, x0, x1, [[124, 133]]);
    run('gardenWall', false, x0, y0 + 1, y1, [[158, 165]]);
    run('gardenWall', false, x1 - 1, y0 + 1, y1, [[158, 165]]);
    for (const [sx, sy] of [[123, 199], [133, 199], [117, 125], [139, 125], [99, 134], [99, 190], [156, 134], [156, 190]]) place('statue', sx, sy);
    floor(x0 + 1, y0 + 1, x1 - x0 - 2, y1 - y0 - 1);
    // the boxwood labyrinth: four quarters round the sundial, each two rings of hedge with staggered openings
    const hedge = new Uint8Array(S * S), cx = 128, cy = 161;
    const hset = (x, y) => { if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > 10.5) hedge[y * S + x] = 1; };
    for (const [qx, qy] of [[107, 134], [131, 134], [107, 166], [131, 166]]) {
      const w = 18, h = 22, mx = qx + (w >> 1), my = qy + (h >> 1);
      for (let i = 0; i < w; i++) if (Math.abs(qx + i - mx) > 1) { hset(qx + i, qy); hset(qx + i, qy + h - 1); }      // outer ring: ways in on the north and south
      for (let j = 1; j < h - 1; j++) { hset(qx, qy + j); hset(qx + w - 1, qy + j); }
      for (let i = 4; i < w - 4; i++) { hset(qx + i, qy + 4); hset(qx + i, qy + h - 5); }                              // inner ring: ways in on the west and east
      for (let j = 5; j < h - 5; j++) if (Math.abs(qy + j - my) > 1) { hset(qx + 4, qy + j); hset(qx + w - 5, qy + j); }
      place('statue', mx, my);
    }
    // hedges are laid as runs: along the rows first, then what is left along the columns
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      if (!hedge[y * S + x]) continue;
      let n = 0; while (n < 8 && hedge[y * S + x + n]) n++;
      if (n >= 2) { for (let k = 0; k < n; k++) hedge[y * S + x + k] = 0; place('hedge', x, y, { rot: 0, len: n }, true); }
    }
    for (let x = x0; x < x1; x++) for (let y = y0; y < y1; y++) {
      if (!hedge[y * S + x]) continue;
      let n = 0; while (n < 8 && hedge[(y + n) * S + x]) n++;
      for (let k = 0; k < n; k++) hedge[(y + k) * S + x] = 0;
      place('hedge', x, y, { rot: 1, len: n }, true);
    }
    place('sundial', 125, 158);
    for (const [bx, by] of [[94, 128], [94, 193], [160, 128], [160, 193], [104, 128], [150, 128], [104, 193], [150, 193]]) place('garden', bx, by);
    P(128, 168, 2, 'post', 'Marble Sundial');
    folk('manor_vine', 'garden', [[117, 146], [141, 146], [117, 178], [141, 178], [112, 160], [146, 160], [122, 136], [136, 190]]);
    folk('manor_blossom', 'garden', [[103, 160], [152, 160]]);
    folk('manor_gardener', 'garden', [[120, 130], [136, 130], [120, 194], [136, 194], [106, 150], [150, 172]]);
    perk('Marble Sundial', { supply: 20, residents: 'garden', lore: 'nature', mage: 'manor_natureMage', text: 'The gardens: stores, the gardeners, the monstrous plants and the Thorn-Warden' });
  }

  // =====================================================================================================
  // THE ZOOLOGICAL GARDENS: the Menagerie conservatory, and eight paddocks in a ring round it.
  // Every paddock is a beast lair (src/engine/neutrals.js): the animals are loose, and hostile to both armies.
  // =====================================================================================================
  {
    // the Menagerie: a walled conservatory under a glass atrium, with a catwalk floor round two sides
    const m = { x: 36, y: 52, w: 29, h: 25 };
    wall(true, m.y, m.x, m.x + m.w, [[48, 53]]); wall(true, m.y + m.h - 1, m.x, m.x + m.w, [[48, 53]]);
    wall(false, m.x, m.y + 1, m.y + m.h - 1, [[62, 66]]); wall(false, m.x + m.w - 1, m.y + 1, m.y + m.h - 1, [[62, 66]]);
    floor(m.x, m.y, m.w, m.h);
    place('tower', 61, 72);
    run('manorGallery', true, 74, 38, 61); run('manorGallery', false, 62, 54, 72); run('manorGallery', false, 38, 54, 74);
    place('glassHouse', 43, 53, { len: 15, wid: 10 }, true);
    for (const [px, py] of [[40, 55], [46, 56], [55, 56], [60, 55], [40, 70], [44, 62], [57, 62]]) place('pillar', px, py);
    place('cageWagon', 41, 58); place('cageWagon', 57, 58); place('statue', 50, 62);
    P(50, 72, 1, 'post', 'The Menagerie');
    for (let k = 0; k < 720; k++) { const a = (k / 720) * Math.PI * 2; floor(Math.round(ZOO.cx + Math.cos(a) * 20) - 1, Math.round(ZOO.cy + Math.sin(a) * 26) - 1, 3, 3); } // the ring walk
    const have = (list) => list.filter(([id]) => !ctx.units || ctx.units[id]);
    const PADDOCKS = [
      ['Twilight Nocturnal Cavern', 0, -1, [['bat', 3], ['spider', 2]], 'cavern'],
      ['Boreal Taiga and Predator Ravine', 0.7, -0.7, [['alphaWolf', 1], ['wolf', 3], ['kurgan_caveBear', 1]], 'taiga'],
      ['Equatorial Rainforest and Primate Canopy', 1, 0, [['silverthrone_stakeApe', 3], ['emerald_jaguar', 2]], 'rainforest'],
      ['Arid Desert and Canyon Badlands', 0.7, 0.7, [['westmark_menagerieLion', 2], ['khemet_scorpion', 1]], 'desert'],
      ['Great Beasts Paddock', 0, 1, [['goldsands_elephant', 1], ['verdant_stag', 2]], 'plain'],
      ['Alpine Cliff Sanctuary', -0.7, 0.7, [['gorge_yeti', 1], ['velikaya_snowLeopard', 2]], 'alpine'],
      ['Reptile House', -1, 0, [['nagavar_basilisk', 1], ['deeproot_frog', 3]], 'reptile'],
      ['Cloud-Forest Aviary Dome', -0.7, -0.7, [['aethel_eagle', 2], ['glimmer_owl', 2]], 'aviary'],
    ];
    for (const [name, ux, uy, kinds, theme] of PADDOCKS) {
      const cx = Math.round(ZOO.cx + ux * ZOO.rx), cy = Math.round(ZOO.cy + uy * ZOO.ry), bx = cx - 10, by = cy - 9, w = 20, h = 18;
      // the fence, with a gate toward the Menagerie and one on the far side
      const gx = [cx - 2, cx + 2], gy = [cy - 2, cy + 2];
      run('ironFence', true, by, bx, bx + w, Math.abs(uy) > 0.5 ? [gx] : []);
      run('ironFence', true, by + h - 1, bx, bx + w, Math.abs(uy) > 0.5 ? [gx] : []);
      run('ironFence', false, bx, by + 1, by + h - 1, Math.abs(ux) > 0.5 ? [gy] : []);
      run('ironFence', false, bx + w - 1, by + 1, by + h - 1, Math.abs(ux) > 0.5 ? [gy] : []);
      const beasts = have(kinds);
      if (beasts.length && place('beastLair', cx - 1, cy - 1, { lair: lairs.length, biome: 'temperate' })) {
        lairs.push({ biome: 'temperate', name, x: bx, y: by, w, h, beasts });
        place('lairBones', cx + 3, cy + 2);
      }
      const ix = bx + 1, iy = by + 1, iw = w - 2, ih = h - 2;
      if (theme === 'cavern') scatter('rock', ix, iy, iw, ih, 9);
      if (theme === 'taiga') scatter('pine', ix, iy, iw, ih, 30);
      if (theme === 'rainforest') { place('tower', bx + 2, cy + 4); run('manorGallery', true, cy + 4, bx + 4, bx + w - 2); scatter('tree', ix, iy, iw, ih, 30); } // the canopy walk
      if (theme === 'desert') { place('tierRock1', bx + 2, by + 2, { len: 7, wid: 5 }); place('tierRock2', bx + 3, by + 3, { len: 4, wid: 3 }, true); place('tierRock1', bx + 12, by + 11, { len: 6, wid: 5 }); scatter('rock', ix, iy, iw, ih, 4); }
      if (theme === 'plain') { place('feedTrough', cx - 6, cy + 5); scatter('rock', ix, iy, iw, ih, 2); scatter('tree', ix, iy, iw, ih, 3); }
      if (theme === 'alpine') { place('tierRock1', bx + 2, by + 1, { len: 16, wid: 6 }); place('tierRock2', bx + 5, by + 2, { len: 10, wid: 4 }, true); place('tierRock3', bx + 8, by + 3, { len: 4, wid: 2 }, true); scatter('pine', ix, iy, iw, ih, 5); }
      if (theme === 'reptile') { scatter('rock', ix, iy, iw, ih, 5); scatter('tree', ix, iy, iw, ih, 6); }
      if (theme === 'aviary') { place('glassDome', bx, by, { len: w, wid: h }, true); scatter('tree', ix, iy, iw, ih, 10); }
      road(cx - Math.round(ux * 9), cy - Math.round(uy * 9), ZOO.cx + Math.round(ux * 21), ZOO.cy + Math.round(uy * 27), 3);
    }
    road(64, 64, 98, 64, 3); // to the house's west bay
  }

  // =====================================================================================================
  // THE GRAND OPERA AND THEATRE WING: foyer, auditorium, the boxes in two tiers, the stage and its fly galleries
  // =====================================================================================================
  {
    const x0 = 172, x1 = 240, y0 = 12, y1 = 58;
    wall(true, y0, x0, x1); wall(true, y1 - 1, x0, x1, [[196, 200]]);
    wall(false, x0, y0 + 1, y1 - 1, [[33, 37]]); wall(false, x1 - 1, y0 + 1, y1 - 1, [[33, 36]]);
    wall(false, 184, y0 + 1, y1 - 1, [[31, 39]]); wall(false, 230, y0 + 1, y1 - 1, [[22, 25], [45, 48]]);
    floor(x0, y0, x1 - x0, y1 - y0);
    place('tierStone1', 186, 15, { len: 28, wid: 2 }); place('tierStone2', 186, 13, { len: 28, wid: 2 });   // the gilded boxes, north
    place('tierStone1', 186, 53, { len: 28, wid: 2 }); place('tierStone2', 186, 55, { len: 28, wid: 2 });   // and south
    place('tierWood1', 218, 19, { len: 12, wid: 32 });                                                      // the Grand Stage
    run('manorGallery', true, 21, 218, 230); run('manorGallery', true, 48, 218, 230);                       // the fly galleries over it
    run('balustrade', false, 215, 24, 47, [], 6);                                                           // the orchestra pit's rail
    for (let bx = 188; bx <= 209; bx += 3) for (const by of [21, 26, 40, 45]) place('theatreBench', bx, by, { rot: 1 });
    place('tower', 175, 15); place('tower', 175, 53);                                                       // the foyer's spiral stairs
    for (const [px, py] of [[179, 30], [179, 39], [182, 22], [182, 47]]) place('pillar', px, py);
    scatter('crates', 232, 14, 6, 42, 10);
    P(198, 35, 1, 'post', 'Grand Auditorium');
    road(160, 40, 172, 35, 3);
  }

  // =====================================================================================================
  // THE ABYSSAL AQUARIUM: tanks open to the lake. Piers cross the trench a floor up, a viewing gallery two floors
  // up; under the water the exhibits wait for whatever swims in from the lake.
  // =====================================================================================================
  {
    place('pierWood1', 196, 86, { len: 33, wid: 2 }, true);
    place('pierWood2', 211, 78, { len: 3, wid: 8 }, true);
    place('pierWood1', 209, 102, { len: 7, wid: 2 }, true);        // the bridge over the sluice
    place('glassDome', 177, 78, { len: 18, wid: 18 }, true);       // the Kelp Forest Dome
    place('glassDome', 206, 63, { len: 12, wid: 12 }, true);       // the Bioluminescent Jellyfish Rotunda
    for (let px = 194; px <= 230; px += 4) if (px < 208 || px > 216) place('pillar', px, 99);
    ring('rock', 238.5, 87.5, 10.5, (a) => nearAngle(a, Math.PI, 0.5) || Math.floor(a * 3) % 2 === 0); // the Polar Ice Grotto's rocks
    floor(192, 74, 41, 2); floor(192, 97, 41, 3); floor(192, 74, 3, 26); floor(230, 74, 3, 26);
    P(202, 101, 2, 'post', 'Abyssal Aquarium');
    perk('Abyssal Aquarium', { assets: 'beasts', text: 'The aquarium: the sea beasts of the tanks and the lake' });
    P(240, 103, 2, 'post', 'Polar Ice Grotto');
    perk('Polar Ice Grotto', { mage: 'manor_frostMage', text: 'The polar grotto: the Rime-Seer and his rime elementals' });
    road(202, 101, 198, 58, 3);
  }

  // ---- the lake: the boathouse and its pier, the isle's shrine ----
  place('dockhouse', 170, 146);
  place('pierWood1', 176, 151, { len: 16, wid: 2 }, true);
  place('shrine', ISLE.x - 1, ISLE.y - 2);
  scatter('tree', ISLE.x - 5, ISLE.y - 5, 11, 11, 6);
  P(171, 153, 2, 'post', 'Boathouse');
  perk('Boathouse', { assets: 'yacht', text: 'The boathouse: the Morgrain yachts' });
  // the submarine pen on the lake's south shore
  place('dockhouse', 214, 199); place('pierWood1', 210, 189, { len: 3, wid: 9 }, true);
  floor(206, 197, 14, 6); road(212, 203, 196, 212, 3);
  P(211, 201, 2, 'post', 'Submarine Pen');
  perk('Submarine Pen', { assets: 'subs', text: 'The submarine pen: the diving boats' });
  road(165, 161, 172, 153, 3);

  // =====================================================================================================
  // THE LIVERY STABLES AND MOTOR CARRIAGE HOUSE: stalls and lofts to the west, the cobbled yard, the motor house
  // =====================================================================================================
  {
    const x0 = 46, x1 = 93, y0 = 200, y1 = 227;
    wall(true, y0, x0, x1); wall(true, y1 - 1, x0, x1, [[66, 74]]);
    wall(false, x0, y0 + 1, y1 - 1); wall(false, x1 - 1, y0 + 1, y1 - 1, [[210, 214]]);
    wall(false, 60, y0 + 1, y1 - 1, [[208, 212], [218, 221]]);
    wall(false, 76, y0 + 1, y1 - 1, [[206, 210], [218, 222]]);
    floor(x0, y0, x1 - x0, y1 - y0);
    for (const sy of [203, 206, 209, 212]) place('balustrade', 47, sy, { rot: 0, len: 6 });                 // the horse stalls
    place('tierWood1', 47, 215, { len: 13, wid: 6 }); place('tierWood2', 47, 221, { len: 13, wid: 5 });     // the living quarters and the loft over them
    place('forge', 66, 201); place('feedTrough', 67, 207); place('weaponRack', 71, 202); place('pillar', 65, 225); place('pillar', 74, 225);
    // the carriage house keeps no carriages now: the dead horses of the estate stand in it
    folk('manor_boneSteed', 'stable', [[79, 203], [83, 203], [87, 203], [79, 208], [83, 208]]);
    folk('manor_ghostSteed', 'stable', [[87, 208], [79, 213], [83, 213], [87, 213]]);
    scatter('crates', 78, 219, 12, 6, 6);
    P(68, 216, 2, 'post', 'Livery Stables');
    perk('Livery Stables', { supply: 10, residents: 'stable', lore: 'death', mage: 'manor_fireMage', text: 'The stables: the skeleton and ghost horses, and the Pyromancer of the Forge' });
    // the Hounds Keeper's yard, north of the stables
    run('ironFence', true, 186, 62, 80, [[70, 73]]); run('ironFence', true, 197, 62, 80, [[70, 73]]);
    run('ironFence', false, 62, 187, 197); run('ironFence', false, 79, 187, 197);
    floor(62, 186, 18, 12);
    for (const [kx, ky] of [[64, 188], [64, 191], [64, 194], [76, 188], [76, 191], [76, 194]]) place('kennel', kx, ky);
    P(71, 192, 2, 'post', 'Hounds Kennels');
    folk('manor_hound', 'kennel', [[66, 189], [66, 192], [66, 195], [75, 189], [75, 192], [75, 195], [67, 187], [74, 187]], 'manor_warHound');
    folk('manor_keeper', 'kennel', [[63, 199], [78, 199], [66, 199], [75, 199]], 'manor_werewolf');
    perk('Hounds Kennels', { residents: 'kennel', lore: 'death', text: 'The kennels: the keepers turn werewolf and their hounds become war hounds' });
  }

  // =====================================================================================================
  // THE GUARDIAN'S LIBRARY: a round, two-storey room. The reading gallery is a floor above the shelves.
  // =====================================================================================================
  {
    const cx = 26.5, cy = 232.5;
    ring('manorBlock', cx, cy, 12.5, (a) => nearAngle(a, 0, 0.16) || nearAngle(a, Math.PI, 0.1));
    tierDisc('tierWood1', cx, cy, 11.4, 8.2);
    ring('bookcase', cx, cy, 6, (a) => [0, 1, 2, 3].some((q) => nearAngle(a, (q * Math.PI) / 2, 0.36)));
    place('tower', 26, 232, {}, true);                                                                      // the private brass elevator
    wall(true, 229, 40, 47); wall(true, 236, 40, 47); wall(false, 46, 230, 236, [[231, 235]]);              // the vestibule
    floor(13, 219, 28, 28); floor(40, 229, 7, 8);
    place('demonGate', 29, 226, {}, true);                                                                  // the gate that already stands open in the forbidden stacks
    for (const [bx, by] of [[19, 228], [33, 238], [20, 238]]) place('candelabra', bx, by, {}, true);
    P(26, 237, 2, 'post', 'Forbidden Library');
    perk('Forbidden Library', { mage: 'manor_warlock', text: 'The forbidden library: the Warlock, who binds the demons of the gates' });
    road(47, 233, 66, 228, 3);
  }

  // =====================================================================================================
  // THE OBSERVATORY: three tiers, the Gamesman's chessboard on the top one
  // =====================================================================================================
  {
    const cx = 196.5, cy = 226.5;
    tierDisc('tierStone1', cx, cy, 14); tierDisc('tierStone2', cx, cy, 10); tierDisc('tierChess3', cx, cy, 6);
    for (const [sx, sy] of [[193, 223], [199, 223], [193, 229], [199, 229]]) place('statue', sx, sy, {}, true);   // the chessmen
    place('orrery', 187, 225, {}, true);
    floor(180, 210, 34, 34);
    P(196, 243, 2, 'post', "Gamesman's Hall");
    perk("Gamesman's Hall", { mage: 'manor_stormMage', text: 'The Observatory: the Storm-Caller' });
  }

  // ---- Morgan's Plot and the ruined village, in the south-east corner ----
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) place('graveyard', 220 + i * 6, 208 + j * 6);
  place('crypt', 245, 210); place('crypt', 245, 224);
  for (const [sx, sy] of [[244, 216], [247, 216], [244, 220], [247, 220], [241, 205], [249, 205]]) place('sarcophagus', sx, sy);
  P(238, 226, 2, 'post', "Morgan's Crypts");
  perk("Morgan's Crypts", { units: [['manor_zombie', 12], ['manor_ghoul', 6], ['manor_abomination', 2]], mage: 'manor_necromancer', text: 'The crypts: zombies, ghouls, abominations and the Crypt Necromancer' });
  for (const [hx, hy] of [[222, 232], [229, 237], [237, 232], [231, 244], [242, 240]]) place('hut', hx, hy);
  scatter('rock', 218, 228, 30, 20, 5);

  // ---- the Ruined Folly, the guest village and the Twilight Botanical Walk, in the west ----
  place('castleTower', 38, 146);
  place('tierRock1', 36, 149, { len: 7, wid: 3 }); place('tierRock2', 38, 149, { len: 3, wid: 1 }, true);    // the fallen stair still climbs to it
  scatter('rock', 30, 142, 18, 14, 6);
  for (const [hx, hy] of [[22, 170], [30, 177], [40, 172], [50, 179], [26, 186], [44, 187]]) place('house', hx, hy);
  place('inn', 56, 168);
  P(44, 158, 2, 'post', 'Ruined Folly');
  perk('Ruined Folly', { mage: 'manor_earthMage', text: 'The folly: the Stone-Speaker and his gravestone elementals' });
  { let px = 92, py = 161; for (const [nx, ny] of [[82, 152], [72, 160], [60, 154], [46, 158]]) { road(px, py, nx, ny, 3); px = nx; py = ny; } }
  for (const [bx, by] of [[84, 146], [76, 164], [66, 150], [56, 160], [86, 158], [70, 152]]) place('garden', bx, by);
  road(46, 160, 40, 178, 3);

  // ---- the Servants' Quarters, west of the terrace ----
  {
    const x0 = 84, x1 = 97, y0 = 106, y1 = 122;
    wall(true, y0, x0, x1, [[89, 92]]); wall(true, y1 - 1, x0, x1); wall(false, x0, y0 + 1, y1 - 1); wall(false, x1 - 1, y0 + 1, y1 - 1, [[112, 115]]);
    floor(x0, y0, x1 - x0, y1 - y0);
    for (const by of [108, 111, 114, 117]) { place('manorBunk', 85, by); place('manorBunk', 87, by); }
    place('feastTable', 90, 117, { rot: 0 }); place('candelabra', 94, 108);
    P(92, 112, 2, 'post', "Servants' Quarters");
    folk('manor_servant', 'servants', [[85, 100], [88, 100], [91, 100], [94, 100], [86, 102], [89, 102], [92, 102], [95, 102], [100, 118], [100, 120], [102, 119], [87, 103]]);
    perk("Servants' Quarters", { supply: 20, residents: 'servants', lore: 'feast', text: "The servants' quarters: stores, and the servants take up arms" });
    road(92, 104, 92, 98, 3);
  }
  // ---- the Seraglio (the concubines' quarters), east of the house ----
  {
    const x0 = 163, x1 = 175, y0 = 60, y1 = 77;
    wall(true, y0, x0, x1); wall(true, y1 - 1, x0, x1, [[167, 171]]); wall(false, x0, y0 + 1, y1 - 1, [[66, 69]]); wall(false, x1 - 1, y0 + 1, y1 - 1);
    floor(x0, y0, x1 - x0, y1 - y0);
    place('manorBed', 164, 61); place('manorBed', 168, 61); place('manorBed', 172, 61);
    place('hookahLounge', 164, 72); place('hookahLounge', 172, 72); place('hookahLounge', 172, 66); place('candelabra', 166, 65); place('candelabra', 171, 70);
    P(169, 70, 2, 'post', 'The Seraglio');
    folk('manor_concubine', 'seraglio', [[165, 62], [169, 62], [173, 62], [164, 64], [166, 64], [170, 64], [172, 64], [174, 64], [167, 79], [171, 79]], 'manor_succubus');
    perk('The Seraglio', { residents: 'seraglio', lore: 'demon', units: [['manor_greatSuccubus', 1], ['manor_hookah', 1]], text: 'The seraglio: the concubines become succubi, and their queen and the Demonic Hookah rise' });
  }

  // ---- the Guard House and the Armoury, inside the estate gate ----
  {
    wall(true, 217, 100, 122, [[115, 118]]); wall(true, 225, 100, 122, [[104, 107]]);
    wall(false, 100, 218, 225); wall(false, 111, 218, 225, [[220, 223]]); wall(false, 121, 218, 225, [[220, 223]]);
    floor(100, 217, 22, 9);
    place('tower', 119, 215);                                                                              // the gate's watchtower
    for (const [cx, cy] of [[101, 218], [104, 218], [107, 218], [101, 224], [108, 224]]) place('weaponRack', cx, cy);   // racks of arms
    place('weaponRack', 101, 220, { rot: 1 }); place('weaponRack', 110, 219, { rot: 1 });
    place('manorShelf', 105, 221); place('manorShelf', 105, 223);
    place('feastTable', 113, 219, { rot: 1 }); place('theatreBench', 117, 224);                             // the guards' mess
    P(116, 221, 2, 'post', 'Guard House');
    P(105, 220, 2, 'post', 'Armoury');
    perk('Guard House', { supply: 10, text: 'The guard house: its stores' });
    perk('Armoury', { supply: 25, text: 'The armoury: arms and stores' });
  }

  // ---- the drive, the estate gate, the ways between ----
  floor(126, 199, 4, 57);
  run('gardenWall', true, 226, 110, 146, [[122, 134]]);
  place('pillar', 121, 225); place('pillar', 134, 225);
  road(92, 161, 92, 161, 3); road(165, 161, 176, 161, 3);
  road(126, 214, 93, 212, 3); road(130, 214, 182, 226, 3);
  road(128, 112, 128, 126, 5);
  // the host's camps and headquarters
  P(128, 246, 0, 'hq', 'Estate gate');
  P(108, 240, 0, 'camp', 'West camp');
  P(148, 240, 0, 'camp', 'East camp');

  // ---- the woods: everywhere that is not a place, a path or the host's ground ----
  const KEEP = [
    [94, 20, 72, 104], [90, 124, 78, 76], [4, 6, 92, 116], [170, 10, 72, 50], [174, 60, 76, 46], [44, 198, 50, 30], [98, 213, 26, 14], [12, 218, 36, 28], [180, 210, 34, 36],
    [216, 204, 36, 46], [DEPLOY.x - 6, DEPLOY.y - 4, DEPLOY.w + 12, DEPLOY.h + 6], [18, 140, 50, 56], [161, 98, 23, 28], [82, 96, 18, 28], [161, 58, 16, 22], [60, 184, 22, 16], [204, 195, 18, 10],
  ];
  const clear = (x, y) => KEEP.some(([kx, ky, kw, kh]) => x >= kx && y >= ky && x < kx + kw && y < ky + kh);
  const pathNear = (x, y) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (paths[(y + j) * S + x + i]) return true; return false; };
  for (let k = 0, n = 0; k < 6000 && n < 900; k++) {
    const x = r.int(2, S - 3), y = r.int(2, S - 3);
    if (clear(x, y) || pathNear(x, y)) continue;
    if (place(r.chance(0.3) ? 'pine' : 'tree', x, y)) n++;
  }
  // a thinner scatter inside the grounds, well clear of the buildings
  for (let k = 0, n = 0; k < 2500 && n < 160; k++) {
    const x = r.int(2, S - 3), y = r.int(2, S - 3);
    if (!clear(x, y) || pathNear(x, y) || inRect({ x: DEPLOY.x - 6, y: DEPLOY.y - 4, w: DEPLOY.w + 12, h: DEPLOY.h + 6 }, x, y)) continue;
    let free = true;
    for (let j = -3; j <= 3 && free; j++) for (let i = -3; i <= 3; i++) if (occ[(y + j) * S + x + i]) { free = false; break; }
    if (free && place('tree', x, y)) n++;
  }

  // =====================================================================================================
  // THE WATER: ships on the surface, submarines and beasts beneath it (src/engine/deep.js)
  // =====================================================================================================
  const SH = ctx.ships || {}, CR = ctx.creatures || {};
  const lightest = (F) => (F.ships || []).filter((id) => SH[id] && !SH[id].beast && SH[id].kind !== 'submersible').sort((a, b) => SH[a].len - SH[b].len)[0] || (SH.sloop ? 'sloop' : null);
  const diver = (id) => { const u = ctx.undersea ? ctx.undersea(id) : null; return u && (SH[u] || CR[u]) ? u : ['aurelia_diver', 'skar_sub'].find((q) => SH[q]) || null; };
  const yacht = SH.velvet_yacht ? 'velvet_yacht' : lightest(D);
  const fleets = [[], []];
  const berths = [[], []];
  const aBoat = lightest(A), dBoat = lightest(D);
  if (aBoat) { fleets[0].push({ unit: aBoat, count: 2 }); berths[0].push({ x: 204, y: 184, heading: -Math.PI / 2 }, { x: 220, y: 184, heading: -Math.PI / 2 }); }
  const moored = yacht ? [{ unit: yacht, x: 197, y: 146, heading: Math.PI / 2, tag: 'yacht' }, { unit: yacht, x: 190, y: 160, heading: Math.PI / 2, tag: 'yacht' }] : [];
  if (dBoat) { fleets[1].push({ unit: dBoat, count: 1 }); berths[1].push({ x: 214, y: 126, heading: Math.PI / 2 }); }
  const deep = [];
  const aSub = diver(attId), dSub = diver(defId);
  // the diving boats lie in the pen with no crews until someone takes it
  for (const [u, x] of [[aSub, 207], [dSub || aSub, 217], [aSub || dSub, 212]]) if (u) deep.push({ unit: u, side: 2, x, y: x === 212 ? 180 : 186, tag: 'subs', dormant: true });
  const exhibit = (unit, x, y, rad, name) => { if (CR[unit]) deep.push({ unit, side: 2, x, y, home: { x, y, r: rad }, name, tag: 'beasts' }); };
  exhibit('elasmosaurus', 200, 160, 26, 'The Morgrain lake monster');
  exhibit('glassAngler', 212, 91, 14, 'Abyssal Trench Tank');
  exhibit('lagoonSquid', 186, 87, 9, 'Kelp Forest Dome');
  exhibit('narwhal', 238, 85, 9, 'Polar Ice Grotto'); exhibit('narwhal', 238, 90, 9, 'Polar Ice Grotto');
  exhibit('astralNautilus', 212, 69, 6, 'Jellyfish Rotunda');

  // ---- the armies ----
  const pts = site.points;
  const garrison = muster(D.army, (pts * 0.75) / (D.cost || 1), r); // a small household: the estate itself fights for whoever holds its rooms
  const host = muster({ ...A.army, ...A.assault }, (pts * site.edge) / (A.cost || 1), r);
  const sides = [
    { name: `${A.adj} host`, posture: 'attack', groups: host, placed: [], leader: leaderOf(attId), faction: attId, ships: fleets[0] },
    { name: 'Morgrain household', posture: 'defend', groups: garrison, placed: [], leader: leaderOf(defId), faction: defId, ships: fleets[1] },
  ];
  return {
    name: `Morgrain Manor: ${A.adj} assault on the ${D.adj.toLowerCase()} household`,
    mode: 'field', seed, site: 'manor', defender: defId, attacker: attId,
    scn: {
      size: S, shape: 'manor', biome: 'gothic', terrainSeed: 1 + r.int(0, 9998),
      roads: encodeMask(paths), relief: { hills: 0, cliffs: 0 },
      // the woods are dead: most trees are bare, some watch with lit eyes, and thorns grow between them
      structures: out.map((st) => {
        let type = st.type;
        if (type === 'tree' || type === 'pine') { const h = ((st.x * 73856093) ^ (st.y * 19349663)) >>> 0; type = h % 5 === 0 ? 'hauntedTree' : h % 5 === 4 ? 'graveThorn' : 'deadTree'; }
        return { ...st, type, style: 'kingdom', look: 'kingdom' };
      }),
      sides, points, neutrals: { camps: [], lairs },
      manor: { deploy: DEPLOY, perks, residents }, berths, moored, deep: { ents: deep }, clearWater: true, gothic: true,
      style: defId, look: D.look || defId, maxTicks: site.maxTicks || 8000,
      transit: false, // no railway and no balloon masts on the estate
    },
  };
}
