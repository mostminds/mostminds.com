// Draynor Manor, the Main House: the house on five floors, the dead wood round it, the gallows garden behind it and
// the fountain garden before it. The other parts of the old estate are maps of their own (data/draynorZones.js).
//
// One map, 200 tiles square, north up. The grounds fill the west of it (x < 132). The house's upper floors and its
// two basements cannot share tiles with the ground floor, so each is laid out on a plate of its own in the east
// strip, in the same frame as the house (a tile on a plate is directly above or below the same tile of the house),
// and stairs join the plates: soldiers walk up a stair on one plate and step off it on the next (engine: b.links).
// The view moves the camera between the plates with the Floor selector. Everything between the plates is the void.
//
//   ground  the Grand Foyer, the Central Spine and its Broken Stair, the Banquet Hall and Scullery, the Pantry,
//           the Guardian's Study and its locked closet, the Secret Bedchamber behind the bookcase, the Eastern
//           Gallery and the crypt stair
//   1st     the Opera Landing over the foyer, the Guest Chambers, the Haunted Washroom, the Repository Library
//   attic   the Celestial Laboratory, the Netherspace Rift, the Gamesman's Watchroom, the garrets
//   B1      the Count's Arcane Crypt (east), reached by the stair from the Eastern Gallery
//   B2      the Menagerie and Lever Vault (west), reached only by the trapdoor in the Secret Bedchamber
//
// The house is drawn after the family's plan in a dark gothic Victorian manner: red sandstone with honey-coloured
// dressings outside, damask and dark panelling inside. Built with the estate's kit (manorKit in data/manor.js) and
// run by the same engine (engine/manor.js): rooms start unclaimed and their retainers join whoever takes them.
import { manorKit } from './manor.js';

export const HOUSE_SIZE = 200;
const GRASS = 0, SHALLOW = 2, DEEP = 3; // as in terrain.js
export const GROUNDS_W = 132;                   // the grounds: x < 132; the plates and the void east of it
const HX = 37, HY = 70, HW = 58, HD = 38;         // the house on the ground, its width and depth
const PX = 141;                                   // the plates' west edge
export const PLATES = [
  { key: 'b2', name: 'The Menagerie Vault', y: 142, depth: -2 },
  { key: 'b1', name: "The Count's Crypt", y: 96, depth: -1 },
  { key: '0', name: 'Ground floor', y: HY, x: HX, depth: 0 },
  { key: '1', name: 'First floor', y: 4, depth: 1 },
  { key: '2', name: 'The Attic', y: 50, depth: 2 },
];
const plate = (key) => PLATES.find((p) => p.key === key);
const DEPLOY = { x: 30, y: 178, w: 76, h: 16 };
const CANAL = { x: 52, y: 147, w: 32, h: 12 };   // the long pool below the water organ

// ---------- the pieces of the house (merged into STRUCTURES) ----------
// `face` on a placed piece turns it: 0 its front to the south, 1 east, 2 north, 3 west. `skin` picks a wallpaper,
// a floor or a look. Floors, roofs and the void have no strength (`floor`): nothing breaks the ground.
const F = (name, model, w, h, more = {}) => ({ name, model, w, h, instanced: true, ...more });
const solid = { blocksMove: true, cover: true };
export const DRAYNOR_STRUCTURES = {
  // the fabric
  drWall:      F('Panelled wall', 'drWall', 4, 1, { stretch: true, blocksMove: true, blocksLos: true, losHeight: 3, hp: 520, color: 0x3a2418 }),
  drOuter:     F('Sandstone wall', 'drOuter', 4, 1, { stretch: true, blocksMove: true, blocksLos: true, losHeight: 3, hp: 1100, color: 0x7a4a3e }),
  drTurret:    F('Bay tower', 'drTurret', 5, 5, { blocksMove: true, blocksLos: true, losHeight: 3, hp: 2400, instanced: false, color: 0x7a4a3e }),
  drRoof:      F('Slate roof', 'drRoof', 4, 4, { stretch: true, stretch2: true, floor: true, instanced: false, color: 0x3a3438 }),
  drGable:     F('Entrance pavilion', 'drGable', 9, 2, { floor: true, instanced: false, color: 0x7a4a3e }),
  drFloor:     F('Floor', 'drFloor', 4, 4, { stretch: true, stretch2: true, floor: true, color: 0x3a2418 }),
  drVoid:      F('The void', 'drVoid', 4, 4, { stretch: true, stretch2: true, floor: true, blocksMove: true, blocksLos: true, losHeight: 3, color: 0x050408 }),
  drFrontDoor: F('Great door', 'drDoor', 5, 1, { door: true, blocksLos: true, losHeight: 3, hp: 1600, instanced: false, color: 0x2a1a10 }),
  drDoor:      F('Iron-banded door', 'drDoor', 3, 1, { door: true, blocksLos: true, losHeight: 3, hp: 700, color: 0x2a1a10 }),
  drSecret:    F('Pivoting bookcase', 'drSecret', 2, 1, { door: true, blocksLos: true, losHeight: 3, hp: 500, color: 0x2a1a10 }),
  drIronDoor:  F('Rusted iron door', 'drIronDoor', 1, 1, { door: true, blocksLos: true, losHeight: 3, hp: 600, color: 0x3a2a22 }),
  drBars:      F('Iron-barred gate', 'drBars', 3, 1, { blocksMove: true, hp: 380, color: 0x1a1a1e }),
  drStair:     F('Stair', 'drStair', 3, 3, { color: 0x2a1a10 }),
  drArch:      F('Gothic arch', 'drArch', 3, 1, { floor: true, color: 0x4a4048 }),
  drBalustrade: F('Carved balustrade', 'drBalustrade', 4, 1, { stretch: true, cover: true, hp: 220, color: 0x2a1a10 }),
  // light
  drChandelier: F('Chandelier', 'drChandelier', 2, 2, { color: 0x1a1a1e }),
  drSconce:    F('Wall sconce', 'drSconce', 1, 1, { color: 0x1a1a1e }),
  drCandelabra: F('Standing candelabra', 'drCandelabra', 1, 1, { cover: true, color: 0x1a1a1e }),
  drOrb:       F('Arcane orb', 'drOrb', 1, 1, { fx: 'mist', fxY: 1.4, fxR: 0.3, color: 0x9a5aff }),
  drCandles:   F('Ritual candles', 'drCandles', 1, 1, { color: 0xe8e0d0 }),
  // the hall and the foyer
  drClock:     F('Grandfather clock', 'drClock', 1, 1, { ...solid, color: 0x3a1a10 }),
  drBust:      F('Marble bust', 'drBust', 1, 1, { ...solid, color: 0xd8d4cc }),
  drLion:      F('Stone lion', 'drLion', 1, 2, { ...solid, color: 0x7a7470 }),
  drBookcase:  F('Gothic bookcase', 'drBookcase', 2, 1, { ...solid, blocksLos: true, losHeight: 2, color: 0x2a1a10 }),
  drPortrait:  F('Watching portrait', 'drPortrait', 2, 1, { color: 0xb08a3a }),
  drDrape:     F('Velvet curtains', 'drDrape', 2, 1, { color: 0x5a0a14 }),
  // dining and kitchen
  drBanquet:   F('Banquet table', 'drBanquet', 8, 2, { ...solid, color: 0x24120a }),
  drChair:     F('High-backed chair', 'drChair', 1, 1, { cover: true, color: 0x24120a }),
  drFireplace: F('Marble fireplace', 'drFireplace', 2, 1, { ...solid, fx: 'chimney', fxY: 1.9, fxR: 0.1, color: 0xd8d4cc }),
  drLamp:      F('Arched floor lamp', 'drLamp', 1, 1, { color: 0xb08a3a }),
  drRange:     F('Cooking range', 'drRange', 3, 1, { ...solid, fx: 'steam', fxY: 1.2, fxR: 0.4, color: 0x2a2628 }),
  drCauldron:  F('Bubbling cauldron', 'drCauldron', 2, 2, { ...solid, fx: ['steam', 'bubbles'], fxY: 0.95, fxR: 0.4, color: 0x18181c }),
  drCounter:   F('Butcher-block counter', 'drCounter', 2, 1, { ...solid, color: 0x6a4a2a }),
  drWardrobe:  F('Wardrobe', 'drWardrobe', 2, 1, { ...solid, blocksLos: true, losHeight: 2, color: 0x2a1a10 }),
  drShelves:   F('Storage shelves', 'drShelves', 3, 1, { ...solid, color: 0x4a3420 }),
  drCasks:     F('Wine casks', 'drCasks', 1, 1, { ...solid, color: 0x5a3a20 }),
  drPrepTable: F('Prep table', 'drPrepTable', 2, 1, { ...solid, color: 0x4a3420 }),
  // the study and the bedchamber
  drReadTable: F('Reading table', 'drReadTable', 2, 2, { ...solid, color: 0x3a1a10 }),
  drArmchair:  F('Velvet armchair', 'drArmchair', 1, 1, { cover: true, color: 0x6a0a1a }),
  drDesk:      F('Writing desk', 'drDesk', 2, 1, { ...solid, color: 0x2a1a10 }),
  drSkeleton:  F('Slumped skeleton', 'drSkeleton', 1, 1, { color: 0xd8d0b8 }),
  drBed:       F('Canopy bed', 'drBed', 2, 3, { ...solid, color: 0x6a6a2a }),
  drVanity:    F('Tri-fold vanity', 'drVanity', 2, 1, { ...solid, color: 0x2a1a10 }),
  drDrawers:   F('Chest of drawers', 'drDrawers', 1, 1, { ...solid, color: 0x2a1a10 }),
  drPlant:     F('Parlour palm', 'drPlant', 1, 1, { cover: true, color: 0x2a5a2a }),
  drLever:     F('Iron lever', 'drLever', 1, 1, { cover: true, color: 0x2a2a30 }),
  drChaise:    F('Chaise longue', 'drChaise', 2, 1, { cover: true, color: 0x6a0a1a }),
  drOttoman:   F('Studded ottoman', 'drOttoman', 1, 1, { cover: true, color: 0x6a0a1a }),
  drSideTable: F('Side table', 'drSideTable', 1, 1, { cover: true, color: 0x24120a }),
  drCabinet:   F('Display cabinet', 'drCabinet', 1, 1, { ...solid, color: 0x24120a }),
  drCocktail:  F('Cocktail table', 'drCocktail', 1, 1, { cover: true, color: 0xb08a3a }),
  // the washroom
  drBasin:     F('Stone washbasin', 'drBasin', 1, 1, { ...solid, color: 0x8a8890 }),
  drScreen:    F('Privacy screen', 'drScreen', 2, 1, { cover: true, color: 0x2a1a10 }),
  drCommode:   F('Commode', 'drCommode', 1, 1, { cover: true, color: 0x3a2418 }),
  // the attic
  drMachine:   F('Transmogrification engine', 'drMachine', 4, 4, { ...solid, blocksLos: true, losHeight: 3, hp: 1400, instanced: false, fx: 'steam', fxY: 2.4, fxR: 0.3, color: 0x8a6a2a }),
  drBench:     F('Workbench', 'drBench', 3, 1, { ...solid, color: 0x4a3420 }),
  drTelescope: F('Great telescope', 'drTelescope', 2, 2, { ...solid, color: 0x8a6a2a }),
  drPortal:    F('Dimensional rift', 'drPortal', 3, 3, { blocksMove: true, hp: 1200, instanced: false, fx: 'mist', fxY: 1.2, fxR: 1.2, color: 0x6a3aff }),
  drCoil:      F('Copper coil', 'drCoil', 1, 1, { ...solid, color: 0xb0602a }),
  drDebris:    F('Floating masonry', 'drDebris', 2, 2, { color: 0x4a4048 }),
  drSofa:      F('Victorian sofa', 'drSofa', 3, 1, { cover: true, color: 0x4a5a2a }),
  drCoffee:    F('Chess table', 'drCoffee', 2, 1, { cover: true, color: 0x24120a }),
  drCredenza:  F('Credenza', 'drCredenza', 2, 1, { ...solid, color: 0x24120a }),
  drCrate:     F('Lumber', 'drCrate', 1, 1, { ...solid, color: 0x5a4028 }),
  drRafter:    F('Roof truss', 'drRafter', 4, 1, { stretch: true, floor: true, color: 0x2a1a10 }),
  // the basements
  drDais:      F('Hexagonal dais', 'drDais', 6, 6, { stretch: true, stretch2: true, level: 1, ladder: true, color: 0x1c1a22 }),
  drCanopy:    F("The Count's sarcophagus", 'drCanopy', 3, 3, { ...solid, blocksLos: true, losHeight: 2, hp: 1600, instanced: false, color: 0x12142a }),
  drObelisk:   F('Obelisk', 'drObelisk', 1, 1, { ...solid, blocksLos: true, losHeight: 3, color: 0x5a5860 }),
  drColumn:    F('Blue-marble column', 'drColumn', 1, 1, { ...solid, blocksLos: true, losHeight: 3, hp: 600, color: 0x2a3a6a }),
  drCage:      F('Warded cage', 'drCage', 2, 2, { ...solid, color: 0x1a1a1e }),
  drJars:      F('Specimen jars', 'drJars', 1, 1, { ...solid, color: 0x5a4028 }),
  drOilcan:    F('Oil can on a pedestal', 'drOilcan', 1, 1, { ...solid, color: 0x5a5860 }),
  drWeb:       F('Cobwebs', 'drWeb', 2, 2, { color: 0xd8d8d8 }),
  // the grounds
  drGallows:   F('Gallows', 'drGallows', 4, 3, { ...solid, hp: 600, instanced: false, color: 0x2a1c14 }),
  drGibbet:    F('Gibbet cage', 'drGibbet', 1, 1, { ...solid, color: 0x1a1a1e }),
  drGrave:     F('Headstone', 'drGrave', 1, 1, { cover: true, color: 0x6a6870 }),
  drFountain:  F('Great fountain', 'drFountain', 6, 6, { ...solid, hp: 1400, instanced: false, fx: ['spray', 'mist'], fxY: 2.6, fxR: 1.4, color: 0x8a8478 }),
  drFountainS: F('Fountain', 'drFountain', 3, 3, { ...solid, hp: 600, fx: ['spray', 'mist'], fxY: 1.5, fxR: 0.7, color: 0x8a8478 }),
  drOrgan:     F('The Water Organ', 'drOrgan', 14, 4, { blocksMove: true, blocksLos: true, losHeight: 3, hp: 3000, instanced: false, fx: ['mist', 'spray'], fxY: 1.2, fxR: 3.5, color: 0x9a9078 }),
  drJet:       F('Fountain jet', 'drJet', 1, 1, { overWater: true, fx: 'spray', fxY: 0.2, fxR: 0.15, color: 0xc8e0e8 }),
  drStatue:    F('Statue', 'drStatue', 1, 1, { ...solid, blocksLos: true, losHeight: 2, color: 0x9a968c }),
  drTopiary:   F('Clipped yew', 'drTopiary', 2, 2, { ...solid, color: 0x1a3a1c }),
  drUrn:       F('Stone urn', 'drUrn', 1, 1, { ...solid, color: 0x8a8478 }),
  drParterre:  F('Parterre', 'drParterre', 4, 4, { stretch: true, stretch2: true, floor: true, color: 0x1a3a1c }),
  drLamppost:  F('Gas lamp', 'drLamppost', 1, 1, { cover: true, color: 0x1a1a1e }),
  drEstateGate: F('Estate gate', 'drEstateGate', 6, 1, { door: true, hp: 1400, instanced: false, color: 0x16161a }),
  drBench2:    F('Garden bench', 'drGardenBench', 2, 1, { cover: true, color: 0x1a1a1e }),
  drStep:      F('Terrace', 'drStep', 4, 4, { stretch: true, stretch2: true, level: 1, ladder: true, color: 0x8a8478 }),
};

// ---------- the ground ----------
export function houseTerrain(S) {
  const t = new Uint8Array(S * S).fill(GRASS);
  if (S !== HOUSE_SIZE) return t;
  const box = (x0, y0, w, h, v) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) t[y * S + x] = v; };
  box(CANAL.x, CANAL.y, CANAL.w, CANAL.h, SHALLOW);                      // the long pool
  box(CANAL.x + 4, CANAL.y + 3, CANAL.w - 8, CANAL.h - 6, DEEP);
  for (const [cx, cy, r] of [[22, 30, 4.5], [110, 128, 3.5]]) for (let y = cy - 6; y <= cy + 6; y++) for (let x = cx - 6; x <= cx + 6; x++) { const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy); if (d < r) t[y * S + x] = d < r - 1.5 ? DEEP : SHALLOW; } // the black tarn and the drowned well
  return t;
}

// ---------- the generator ----------
export function generateDraynorHouse(ctx) {
  const { r, seed, defId, attId, D, A, site, muster, leaderOf, encodeMask } = ctx;
  const S = HOUSE_SIZE, T = houseTerrain(S);
  const { occ, paths, out, points, perks, residents, place, floor, road, run, P, perk, folk } = manorKit(ctx, S, T);
  const lairs = [], links = [], rooms = [], pets = [];
  const pet = (unit, spots, rad = 7) => { for (const [x, y] of spots) pets.push({ unit, x, y, r: rad }); };
  const SK = (o) => ({ style: 'kingdom', look: 'kingdom', ...o });
  // a floor of the house: its origin on the map, and helpers in house-local tiles
  const storey = (key) => {
    const p = plate(key), ox = p.x ?? PX, oy = p.y, ground = key === '0';
    const at = (lx, ly) => [ox + lx, oy + ly];
    /** a piece; a piece turned east or west lies across (rot 1) */
    const put = (type, lx, ly, o = {}, force = true) => { const rot = o.rot ?? ((o.face === 1 || o.face === 3) ? 1 : 0); return place(type, ox + lx, oy + ly, SK({ ...o, rot }), force); };
    /** a run of wall along a row (horiz) or a column, with openings [a, b) in local tiles */
    const wallRun = (horiz, fixed, from, to, gaps = [], skin = 'crimson', type = 'drWall', more = {}) => run(type, horiz, (horiz ? oy : ox) + fixed, (horiz ? ox : oy) + from, (horiz ? ox : oy) + to, gaps.map(([a, b]) => [a + (horiz ? ox : oy), b + (horiz ? ox : oy)]), 4, SK({ skin, ...more }));
    const outer = (horiz, fixed, from, to, gaps, face, skin) => wallRun(horiz, fixed, from, to, gaps, skin, 'drOuter', { face, tall: ground ? 1 : 0 });
    const flr = (skin, lx, ly, w, h) => { place('drFloor', ox + lx, oy + ly, SK({ len: w, wid: h, skin }), true); floor(ox + lx, oy + ly, w, h); };
    const room = (lx, ly, w, h) => rooms.push({ x: ox + lx, y: oy + ly, w, h });
    return { p, ox, oy, at, put, wallRun, outer, flr, room, ground };
  };
  /** a stair between two floors: three tiles side by side on each, joined pairwise */
  const stair = (ka, kb, lx, ly, horiz = true, skinA = 'up', skinB = 'down') => {
    const A0 = storey(ka), B0 = storey(kb);
    A0.put('drStair', lx, ly, { skin: skinA, face: horiz ? 0 : 1 }); B0.put('drStair', lx, ly, { skin: skinB, face: horiz ? 0 : 1 });
    for (let k = 0; k < 3; k++) { const dx = horiz ? k : 1, dy = horiz ? 1 : k; links.push({ a: A0.at(lx + dx, ly + dy), b: B0.at(lx + dx, ly + dy) }); }
  };
  /** the shell of the house on a floor: sandstone outside, its rooms' papers inside; the U opens to the north */
  const shell = (st, gaps = {}) => {
    const { outer } = st;
    outer(true, HD - 1, 0, HW, gaps.south || [], 0, 'crimson');            // the south front
    outer(false, 0, 0, HD, gaps.west || [], 3, 'gold');                     // the west front
    outer(false, HW - 1, 0, HD, gaps.east || [], 1, 'grey');                // the east front
    outer(true, 0, 0, 25, gaps.nw || [], 2, 'check');                        // the west wing's north end
    outer(true, 0, 42, HW, gaps.ne || [], 2, 'grey');                        // the east wing's north end
    outer(false, 24, 1, 16, gaps.cw || [], 1, 'crimson');                    // the courtyard's sides
    outer(false, 42, 1, 16, gaps.ce || [], 3, 'grey');
    outer(true, 15, 25, 42, gaps.cs || [], 2, 'crimson');                    // the courtyard's south side
  };
  const inHouse = (lx, ly) => lx >= 0 && ly >= 0 && lx < HW && ly < HD && !(lx > 24 && lx < 42 && ly < 15);

  // =====================================================================================================
  // THE GROUND FLOOR
  // =====================================================================================================
  const G = storey('0');
  {
    const { put, wallRun, flr, room } = G;
    shell(G, { south: [[31, 36]], nw: [[10, 13]], ce: [[6, 9]] });
    put('drFrontDoor', 31, HD - 1, { side: 1 });
    put('drDoor', 10, 0, { side: 1, face: 2 });                                   // the scullery's back door
    put('drDoor', 42, 6, { side: 1, face: 1 });                                   // the gallery's garden door
    // ---- the west wing: the Scullery, the Banquet Hall, the Pantry, the Study, the Secret Bedchamber ----
    wallRun(true, 7, 1, 24, [[6, 17]], 'check');                                 // the great arch between the kitchen and the dining room
    put('drArch', 6, 7); put('drArch', 9, 7); put('drArch', 12, 7);
    wallRun(true, 18, 1, 24, [[15, 18]], 'crimson');
    wallRun(true, 23, 9, 24, [[12, 15]], 'grey');
    wallRun(false, 8, 19, 37, [[29, 31]], 'gold');                               // behind the study's west bookcase
    put('drSecret', 8, 29, { side: 1, face: 3 });
    wallRun(false, 19, 24, 31, [[27, 28]], 'slate'); wallRun(true, 30, 20, 24, [], 'slate'); // the locked closet
    put('drIronDoor', 19, 27, { side: 1, face: 3 });
    wallRun(false, 24, 16, 37, [[16, 18], [30, 33]], 'crimson');                 // to the spine, and to the foyer
    // the Scullery: checked tiles, the soot-black range and the cauldron, ghost-blue fires
    flr('check', 1, 1, 23, 6); room(1, 1, 23, 6);
    put('drRange', 3, 1); put('drRange', 14, 1); put('drCauldron', 8, 2); put('drCauldron', 15, 3);
    put('drCounter', 1, 5, { face: 1 }); put('drCounter', 21, 5, { face: 3 }); put('drCounter', 12, 4); put('drWardrobe', 22, 1, { face: 3 });
    put('drSconce', 7, 1); put('drSconce', 18, 1);
    P(G.ox + 12, G.oy + 4, 2, 'post', 'Scullery');
    perk('Scullery', { supply: 25, units: [['manor_cook', 6], ['manor_teapot', 2]], mage: 'manor_chef', text: 'The scullery: stores, kitchen hands who build defences, the scalding teapots and the Culinary Wizard' });
    folk('manor_cook', 'scullery', [[G.ox + 5, G.oy + 4], [G.ox + 16, G.oy + 5]]);
    // the Banquet Hall: crimson damask, the long mahogany table, the fireplace by the west windows
    flr('parquet', 1, 8, 23, 10); flr('crimson', 4, 12, 17, 2); room(1, 8, 23, 10);
    put('drBanquet', 6, 12);
    for (let cx = 6; cx < 14; cx += 2) { put('drChair', cx, 11, { face: 0 }); put('drChair', cx, 14, { face: 2 }); }
    put('drChair', 5, 12, { face: 1, rot: 0 }); put('drChair', 14, 13, { face: 3, rot: 0 });
    put('drFireplace', 1, 12, { face: 1 }); put('drLamp', 2, 9); put('drLamp', 2, 16); put('drChandelier', 8, 12); put('drChandelier', 12, 12);
    put('drCabinet', 21, 9); put('drCabinet', 21, 16); put('drPortrait', 15, 8); put('drPortrait', 18, 17, { face: 2 });
    P(G.ox + 18, G.oy + 13, 1, 'post', 'Banquet Hall');
    perk('Banquet Hall', { supply: 30, units: [['manor_plate', 4], ['manor_cutlery', 4]], text: 'The banquet hall: its plate and silver rise to fight (the chairs move by themselves)' });
    // the Pantry: shelves floor to ceiling, flour, wine, crates; the green bottle of fish poison on the table
    flr('boards', 9, 19, 15, 4); room(9, 19, 15, 4);
    put('drShelves', 9, 19); put('drShelves', 13, 19); put('drShelves', 9, 22, { face: 2 }); put('drCasks', 20, 19); put('drCasks', 21, 19); put('drCasks', 22, 20);
    put('drPrepTable', 17, 22, { face: 2 }); put('drSconce', 16, 19);
    // the Guardian's Study: panelling, dusty carpet, the round reading table and its candelabra
    flr('weave', 9, 24, 10, 13); flr('weave', 19, 31, 5, 6); flr('slate', 20, 24, 4, 6); room(9, 24, 15, 13);
    put('drReadTable', 13, 29); put('drArmchair', 12, 29, { face: 1 }); put('drArmchair', 15, 30, { face: 3 });
    put('drBookcase', 10, 24); put('drBookcase', 14, 24); put('drDesk', 16, 25); put('drChair', 17, 26, { face: 2 });
    put('drBookcase', 9, 33, { face: 1 }); put('drCandelabra', 22, 35); put('drPlant', 9, 36);
    put('drSkeleton', 21, 26); put('drCrate', 22, 28); put('drCrate', 20, 28);                // the closet's sorry tenant
    P(G.ox + 13, G.oy + 33, 2, 'post', "Guardian's Study");
    perk("Guardian's Study", { mage: 'manor_earthMage', text: "The study: the Stone-Speaker, who reads the grimoires" });
    // the Secret Bedchamber: gold damask, the canopy bed, the fireplace with its terrarium, the vanity, the trapdoor
    flr('parquet', 1, 19, 7, 18); room(1, 19, 7, 18);
    put('drBed', 1, 20, { face: 1 }); put('drDrawers', 1, 24); put('drPlant', 1, 25); put('drFireplace', 3, 19, { face: 0 });
    put('drVanity', 5, 25, { face: 3 }); put('drPortrait', 6, 22, { face: 3 }); put('drChaise', 4, 30, { face: 2 });
    put('drLever', 7, 33); put('drBookcase', 6, 35, { face: 2 });
    P(G.ox + 4, G.oy + 28, 2, 'post', 'Secret Bedchamber');
    perk('Secret Bedchamber', { mage: 'manor_magus', text: 'The secret bedchamber: the alchemist-necromancer, the Astral Magus' });
    // ---- the Central Spine and the Broken Stair ----
    wallRun(true, 22, 25, 42, [[30, 37]], 'crimson');
    flr('parquet', 25, 16, 17, 6); flr('crimson', 25, 18, 17, 2); room(25, 16, 17, 6);
    put('drChaise', 33, 16); put('drChair', 36, 16, { face: 0 }); put('drOttoman', 38, 19); put('drOttoman', 39, 20); put('drBookcase', 39, 16);
    put('drSconce', 31, 16); put('drChandelier', 34, 18);
    // ---- the Grand Foyer: a vaulted gallery, two emerald runners, the lions at the eastern arch ----
    flr('flag', 25, 23, 17, 14); flr('emerald', 29, 23, 3, 14); flr('emerald', 35, 23, 3, 14); room(25, 23, 17, 14);
    put('drChandelier', 32, 26); put('drChandelier', 32, 32);
    for (const by of [25, 29, 33]) { put('drBust', 26, by); put('drBust', 40, by); }
    put('drLion', 40, 27); put('drLion', 40, 31);
    put('drClock', 33, 23); put('drBookcase', 38, 35, { face: 2 }); put('drPortrait', 26, 23, { face: 0 }); put('drPortrait', 27, 36, { face: 2 });
    P(G.ox + 33, G.oy + 30, 1, 'hq', 'Grand Foyer');
    // ---- the east wing: the Eastern Gallery, the crypt stair ----
    wallRun(false, 42, 16, 37, [[17, 21], [27, 31]], 'grey');
    wallRun(true, 22, 43, HW - 1, [[48, 52]], 'grey');
    flr('parquet', 43, 1, 14, 21); flr('crimson', 48, 1, 3, 21); room(43, 1, 14, 21);
    for (let gy = 2; gy < 20; gy += 4) { put('drPortrait', 55, gy, { face: 3 }); put('drBust', 44, gy + 1); }
    put('drChandelier', 49, 6); put('drChandelier', 49, 15); put('drCabinet', 55, 19); put('drChaise', 44, 12, { face: 1 });
    P(G.ox + 50, G.oy + 11, 2, 'post', 'Eastern Gallery');
    perk('Eastern Gallery', { units: [['manor_servant', 6]], text: 'The gallery: the servants take up arms' });
    flr('flag', 43, 23, 14, 14); room(43, 23, 14, 9);
    put('drBalustrade', 47, 32, { len: 4 }); put('drSconce', 44, 23); put('drSconce', 55, 30); put('drCrate', 44, 35);
    put('drStatue', 44, 28); put('drClock', 55, 24);
  }

  // =====================================================================================================
  // THE FIRST FLOOR
  // =====================================================================================================
  const F1 = storey('1');
  {
    const { put, wallRun, flr, room } = F1;
    shell(F1);
    wallRun(false, 24, 16, 37, [[18, 21]], 'slate');
    wallRun(false, 42, 16, 37, [[17, 20], [30, 32]], 'grey');
    wallRun(true, 21, 43, HW - 1, [[47, 50]], 'grey');
    // the Opera Landing: crimson paper, the stage curtains at the overlooks, the box seats along the balustrade
    flr('parquet', 25, 16, 17, 21); room(25, 16, 17, 21);
    put('drVoid', 29, 25, { len: 9, wid: 8 });                                      // the well over the foyer
    put('drBalustrade', 29, 24, { len: 9 }); put('drBalustrade', 29, 33, { len: 9 });
    put('drBalustrade', 28, 25, { len: 8, rot: 1 }); put('drBalustrade', 38, 25, { len: 8, rot: 1 });
    for (const bx of [26, 39]) for (const by of [26, 29, 32]) put('drArmchair', bx, by, { face: bx < 30 ? 1 : 3 });
    put('drCocktail', 26, 28); put('drCocktail', 40, 31); put('drCandelabra', 26, 35); put('drCandelabra', 40, 35);
    put('drDrape', 30, 36, { face: 2 }); put('drDrape', 35, 36, { face: 2 }); put('drDrape', 32, 22, { face: 0 }); put('drSconce', 26, 22); put('drSconce', 40, 22);
    P(F1.ox + 33, F1.oy + 19, 1, 'post', 'Opera Landing');
    perk('Opera Landing', { units: [['manor_muse', 3]], text: 'The opera landing: the Lyric Muses of the Velvet Opera sing for whoever holds it' });
    // the Guest Chambers: grey damask, crimson tassels, the white-and-gold hearth, the fish food on the side table
    flr('parquet', 43, 1, 14, 20); flr('rug', 46, 6, 8, 8); room(43, 1, 14, 20);
    put('drSideTable', 49, 9); for (const [cx, cy, f] of [[48, 8, 0], [51, 8, 0], [48, 11, 2], [51, 11, 2]]) put('drChair', cx, cy, { face: f });
    put('drCabinet', 55, 18); put('drFireplace', 43, 10, { face: 1 }); put('drArmchair', 45, 13, { face: 1 });
    put('drPortrait', 50, 1, { face: 0 }); put('drDrape', 46, 1, { face: 0 }); put('drDrape', 53, 1, { face: 0 }); put('drSideTable', 44, 18);
    put('drBed', 54, 6, { face: 3 }); put('drChandelier', 49, 14);
    P(F1.ox + 50, F1.oy + 16, 2, 'post', 'Guest Chambers');
    perk('Guest Chambers', { units: [['manor_courtesan', 3]], supply: 15, text: 'The guest chambers: the Astral Courtesans, and the stores of the house' });
    // the Haunted Washroom: slate, damp stone, spectral blue, the chair too close to the door
    flr('slate', 43, 22, 14, 15); room(43, 22, 14, 15);
    put('drBasin', 56, 26); put('drBasin', 56, 29); put('drScreen', 49, 33, { face: 2 }); put('drCommode', 51, 35); put('drChair', 44, 32, { face: 1 }); put('drOrb', 50, 26);
    P(F1.ox + 48, F1.oy + 28, 2, 'post', 'Haunted Washroom');
    perk('Haunted Washroom', { mage: 'manor_waterMage', text: 'The washroom: the Tide-Witch, and the water that will not stay in the basin' });
    // the Repository Library: towering cases, floating tomes, the hide rug and the reading chairs
    flr('slate', 1, 1, 23, 36); flr('hide', 7, 12, 10, 10); room(1, 1, 23, 36);
    for (let by = 6; by < 34; by += 4) { put('drBookcase', 1, by, { face: 1 }); put('drBookcase', 22, by, { face: 3 }); }
    for (let bx = 6; bx < 20; bx += 3) put('drBookcase', bx, 35, { face: 2 });
    for (const [bx, by] of [[6, 26], [10, 26], [14, 26], [18, 26], [6, 30], [10, 30], [14, 30], [18, 30]]) put('drBookcase', bx, by);
    put('drOttoman', 10, 16); put('drOttoman', 12, 16); put('drSideTable', 11, 14); put('drArmchair', 9, 13, { face: 1 }); put('drArmchair', 14, 13, { face: 3 });
    put('drChaise', 3, 16, { face: 1 }); put('drOrb', 8, 9); put('drOrb', 16, 20); put('drOrb', 12, 31); put('drCandelabra', 20, 12);
    P(F1.ox + 12, F1.oy + 20, 2, 'post', 'Repository Library');
    perk('Repository Library', { mage: 'manor_warlock', units: [['manor_archivist', 2]], text: 'The library: the Warlock of the Forbidden Stacks and the Astral Archivists' });
  }

  // =====================================================================================================
  // THE ATTIC
  // =====================================================================================================
  const F2 = storey('2');
  {
    const { put, wallRun, flr, room } = F2;
    shell(F2);
    wallRun(false, 24, 16, 37, [[19, 22]], 'timber');
    wallRun(true, 25, 1, 24, [[10, 13]], 'timber');
    wallRun(true, 25, 25, 42, [[31, 35]], 'timber');
    wallRun(false, 42, 16, 37, [[28, 31]], 'timber');
    for (let ry = 3; ry < 36; ry += 5) { put('drRafter', 1, ry, { len: 23 }); put('drRafter', 43, ry, { len: 14 }); }
    // Oddenstein's... the Celestial Laboratory: rafters open to the stars, the engine, the telescope at the dormer
    flr('boards', 1, 1, 23, 24); room(1, 1, 23, 24);
    put('drMachine', 9, 9); put('drTelescope', 11, 1); put('drBench', 1, 14, { face: 1 }); put('drBench', 21, 6, { face: 3 }); put('drBench', 14, 22, { face: 2 }); put('drBench', 4, 22, { face: 2 });
    put('drCoil', 7, 7); put('drCoil', 14, 7); put('drCoil', 7, 14); put('drCoil', 14, 14); put('drOrb', 18, 18);
    P(F2.ox + 12, F2.oy + 19, 2, 'post', 'Celestial Laboratory');
    perk('Celestial Laboratory', { mage: 'manor_stormMage', units: [['manor_automaton', 3]], text: 'The laboratory: the Storm-Caller and the clockwork automata' });
    // the Netherspace Rift: the roof and the floor broken open, the portal hanging in the void
    flr('boards', 25, 16, 17, 9); room(25, 16, 17, 9);
    put('drVoid', 31, 17, { len: 4, wid: 2 }); put('drVoid', 37, 21, { len: 3, wid: 2 });
    put('demonGate', 32, 20); put('drPortal', 28, 19); put('drDebris', 26, 16); put('drDebris', 38, 17); put('drDebris', 35, 22); put('drCoil', 27, 23); put('drCoil', 31, 23); put('drCrate', 40, 23);
    P(F2.ox + 30, F2.oy + 23, 2, 'post', 'Netherspace Rift');
    perk('Netherspace Rift', { units: [['manor_starWeaver', 2]], text: 'The rift: the Star-Weavers, who keep it from widening' });
    // the Gamesman's Watchroom: the white fur rug, the chess table, the olive sofa, the scrying box
    flr('boards', 25, 26, 17, 11); flr('fur', 30, 29, 6, 5); room(25, 26, 17, 11);
    put('drCoffee', 32, 31); put('drSofa', 36, 30, { face: 3 }); put('drLamp', 37, 28); put('drCredenza', 25, 29, { face: 1 }); put('drSideTable', 29, 34); put('drPlant', 25, 32);
    put('drDrape', 28, 36, { face: 2 }); put('drDrape', 35, 36, { face: 2 });
    P(F2.ox + 33, F2.oy + 34, 2, 'post', "Gamesman's Watchroom");
    perk("Gamesman's Watchroom", { units: [['manor_sentinel', 2]], text: "The watchroom: the Gamesman's Astrolabe Sentinels, who play for whoever holds the board" });
    // the garrets: the west range's lumber room and the east wing's servants' garret
    flr('boards', 1, 26, 23, 11); flr('boards', 43, 1, 14, 36); room(43, 1, 14, 36);
    for (const [cx, cy] of [[2, 27], [3, 27], [2, 28], [20, 34], [21, 35], [22, 34], [44, 3], [45, 3], [44, 30], [55, 33], [55, 34]]) put('drCrate', cx, cy);
    for (const by of [8, 14, 20]) { put('drBed', 44, by, { face: 1 }); }
    put('drWeb', 10, 33); put('drWeb', 50, 26); put('drWardrobe', 54, 10, { face: 3 });
  }

  // =====================================================================================================
  // THE BASEMENTS
  // =====================================================================================================
  // B1: the Count's Arcane Crypt, a round vault under the east of the house
  const B1 = storey('b1');
  {
    const { put, flr, room, ox, oy } = B1, cx = 44.5, cy = 23.5, R = 12;
    const ringTiles = new Set();
    for (let k = 0; k < 140; k++) { const a = (k / 140) * Math.PI * 2, x = Math.floor(cx + Math.cos(a) * R), y = Math.floor(cy + Math.sin(a) * R); ringTiles.add(y * 100 + x); }
    for (const key of ringTiles) { const x = key % 100, y = (key - x) / 100; if (Math.abs(x - 53) <= 1 && y > 29) continue; put('drWall', x, y, { len: 1, skin: 'slate' }); }
    for (let y = Math.floor(cy - R); y <= cy + R; y++) { let x0 = 99, x1 = -1; for (let x = Math.floor(cx - R); x <= cx + R; x++) if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) < R - 0.4) { x0 = Math.min(x0, x); x1 = x; } if (x1 >= x0) flr('flag', x0, y, x1 - x0 + 1, 1); }
    room(36, 15, 18, 18);
    flr('crimson', 52, 30, 3, 7); put('drWall', 51, 33, { len: 4, rot: 1, skin: 'slate' }); put('drWall', 55, 33, { len: 4, rot: 1, skin: 'slate' });
    put('drDais', 41, 20, { len: 7, wid: 7 }); put('drCanopy', 43, 22);
    for (const [px, py] of [[34, 23], [55, 23], [44, 12], [44, 35]]) put('drColumn', px, py);
    for (const [px, py] of [[37, 17], [51, 17], [37, 30], [50, 30]]) put('drObelisk', px, py);
    for (const [px, py] of [[40, 19], [48, 19], [40, 27], [48, 27]]) put('drCandelabra', px, py);
    for (const [px, py] of [[42, 20], [46, 20], [41, 23], [47, 24], [42, 27], [46, 27]]) put('drCandles', px, py);
    for (const [px, py] of [[35, 19], [35, 28], [53, 19], [53, 27], [40, 13], [49, 13]]) put('drSconce', px, py);
    P(ox + 44, oy + 30, 2, 'post', "The Count's Crypt");
    perk("The Count's Crypt", { units: [['manor_zombie', 8], ['manor_ghoul', 4], ['manor_abomination', 1]], mage: 'manor_necromancer', text: "The crypt: the Count's dead rise for whoever holds his tomb, and the Crypt Necromancer with them" });
  }
  // B2: the Menagerie and Lever Vault, a grid of narrow ways and barred cells under the west wing
  const B2 = storey('b2');
  {
    const { put, wallRun, flr, room, ox, oy } = B2;
    // the outer wall of the vault and its cobbled ways: corridors 3 wide every 9 tiles each way
    wallRun(true, 0, 0, 31, [], 'stone'); wallRun(true, 36, 0, 31, [], 'stone'); wallRun(false, 0, 1, 36, [], 'stone'); wallRun(false, 30, 1, 36, [], 'stone');
    flr('cobble', 1, 1, 29, 35); room(1, 1, 29, 35);
    const LANES = [1, 10, 19, 27]; // corridor starts (3 wide)
    for (let cyc = 0; cyc < 3; cyc++) for (let cxc = 0; cxc < 3; cxc++) {
      const x0 = LANES[cxc] + 3, y0 = LANES[cyc] + 3, w = LANES[cxc + 1] - x0, h = LANES[cyc + 1] - y0; // a cell block between the ways
      if (w < 3 || h < 3) continue;
      wallRun(true, y0, x0, x0 + w, [], 'stone'); wallRun(true, y0 + h - 1, x0, x0 + w, [[x0 + 2, x0 + 5]], 'stone');
      wallRun(false, x0, y0 + 1, y0 + h - 1, [], 'stone'); wallRun(false, x0 + w - 1, y0 + 1, y0 + h - 1, [], 'stone');
      put('drBars', x0 + 2, y0 + h - 1);                                     // nine barred gates
      const kind = (cyc * 3 + cxc) % 4;
      if (kind === 0) { put('drCage', x0 + 1, y0 + 1); put('drJars', x0 + w - 2, y0 + 1); }
      if (kind === 1) { put('drJars', x0 + 1, y0 + 1); put('drJars', x0 + 2, y0 + 1); put('drCasks', x0 + w - 2, y0 + 2); }
      if (kind === 2) { put('drCasks', x0 + 1, y0 + 1); put('drCasks', x0 + 1, y0 + 2); put('drCage', x0 + w - 3, y0 + 1); }
      if (kind === 3) { put('drWeb', x0 + 1, y0 + 1); put('drJars', x0 + w - 2, y0 + 2); }
      put('drOrb', x0 + Math.floor(w / 2), y0 + Math.floor(h / 2));
    }
    const LEVERS = [[3, 11], [12, 11], [21, 11], [3, 20], [12, 20], [21, 20]];          // A to F, on the pillars where the ways cross
    LEVERS.forEach(([lx, ly]) => put('drLever', lx, ly));
    put('drOilcan', 2, 2); put('drWeb', 27, 2); put('drWeb', 2, 27); for (const [sx, sy] of [[11, 1], [20, 1], [1, 12], [1, 21], [29, 12], [29, 21]]) put('drSconce', sx, sy);
    // the spiders' nest: a beast lair in the far cell block
    const nx = ox + 20, ny = oy + 30;
    if (ctx.units?.spider && place('beastLair', nx, ny, SK({ lair: lairs.length, biome: 'temperate' }), true)) lairs.push({ biome: 'temperate', name: 'The Menagerie Vault', x: ox + 14, y: oy + 27, w: 16, h: 9, beasts: [['spider', 4]] });
    P(ox + 15, oy + 15, 2, 'post', 'Menagerie Vault');
    perk('Menagerie Vault', { units: [['manor_gateHound', 3]], mage: 'manor_frostMage', text: 'The menagerie vault: the gate hounds in its cages, and the Rime-Seer who kept them' });
  }

  // ---- the stairs between the floors ----
  stair('0', '1', 26, 17, true, 'broken', 'landing');   // the Broken Stair from the spine to the opera landing
  stair('0', '1', 19, 2, true, 'up', 'down');            // the servants' stair from the scullery to the library
  stair('1', '2', 2, 2, true, 'spiral', 'down');         // the library's spiral stair to the laboratory
  stair('1', '2', 52, 2, true, 'up', 'down');            // the guests' back stair to the east garret
  stair('0', 'b1', 52, 32, true, 'down', 'up');          // the crypt stair
  stair('0', 'b2', 2, 33, true, 'trap', 'up');           // the trapdoor in the secret bedchamber

  // ---- the void round the plates and the attic's open roof: nothing stands or walks there ----
  {
    const used = new Uint8Array(S * S);
    for (const p of PLATES) { if (p.key === '0') continue; for (let ly = 0; ly < HD; ly++) for (let lx = 0; lx < HW; lx++) if (inHouse(lx, ly)) used[(p.y + ly) * S + PX + lx] = 1; }
    // the basements fill less than the house
    for (let ly = 0; ly < HD; ly++) for (let lx = 0; lx < HW; lx++) {
      const b1 = Math.hypot(lx + 0.5 - 44.5, ly + 0.5 - 23.5) < 12.6 || (lx >= 51 && lx <= 55 && ly >= 29), b2 = lx <= 30 && ly <= 36;
      if (!b1) used[(plate('b1').y + ly) * S + PX + lx] = 0;
      if (!b2) used[(plate('b2').y + ly) * S + PX + lx] = 0;
    }
    const seen = new Uint8Array(S * S);
    for (let y = 0; y < S; y++) for (let x = GROUNDS_W; x < S; x++) {
      const i = y * S + x;
      if (used[i] || seen[i]) continue;
      let w = 0; while (x + w < S && w < 24 && !used[i + w] && !seen[i + w]) w++;
      let h = 1; for (; y + h < S && h < 24; h++) { let ok = true; for (let k = 0; k < w; k++) { const j = (y + h) * S + x + k; if (used[j] || seen[j]) { ok = false; break; } } if (!ok) break; }
      for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) seen[yy * S + xx] = 1;
      out.push(SK({ type: 'drVoid', x, y, rot: 0, len: w, wid: h }));
      for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) occ[yy * S + xx] = 1;
    }
  }

  // =====================================================================================================
  // THE GROUNDS
  // =====================================================================================================
  // the roof and the turrets over the ground floor: seen from outside, the house stands three storeys high
  const roofAt = (lx, ly, w, h) => place('drRoof', HX + lx, HY + ly, SK({ len: w, wid: h }), true);
  roofAt(0, 0, 25, HD); roofAt(42, 0, 16, HD); roofAt(25, 15, 17, HD - 15);
  place('drTurret', HX - 3, HY + HD - 6, SK({}), true); place('drTurret', HX + HW - 2, HY + HD - 6, SK({}), true);
  place('drGable', HX + 29, HY + HD - 1, SK({}), true);
  // the Master's Courtyard, in the arms of the U
  {
    const cx = HX + 33, cy = HY + 7;
    floor(HX + 25, HY, 17, 15);
    place('drFountainS', cx - 1, cy - 1, SK({}), true);
    for (const [bx, by] of [[cx - 6, cy - 4], [cx + 5, cy - 4], [cx - 6, cy + 4], [cx + 5, cy + 4]]) place('drBench2', bx, by, SK({}), true);
    for (const [sx, sy] of [[HX + 26, HY + 1], [HX + 40, HY + 1], [HX + 26, HY + 13], [HX + 40, HY + 13]]) place('drUrn', sx, sy, SK({}), true);
    place('deadTree', HX + 30, HY + 11); place('drLamppost', HX + 36, HY + 11, SK({}));
    P(cx, cy + 3, 2, 'post', "Master's Courtyard");
    pet('manor_whitePeacock', [[cx - 3, cy + 2]], 5);
  }
  // ---- behind the house: the gallows garden ----
  {
    const x0 = 30, x1 = 104, y0 = 14, y1 = 66;
    run('ironFence', true, y0, x0, x1, [[64, 70]], 8, SK({})); run('ironFence', false, x0, y0 + 1, y1, [[38, 42]], 8, SK({})); run('ironFence', false, x1 - 1, y0 + 1, y1, [[38, 42]], 8, SK({}));
    floor(64, y0, 6, y1 - y0 + 4); road(34, 40, 100, 40, 3); road(46, 22, 46, 64, 3); road(88, 22, 88, 64, 3);
    // the gallows hill: a raised mound, the scaffold, the gibbets, the hanged men's graves
    place('drStep', 58, 22, SK({ len: 18, wid: 12 }), true);
    place('drGallows', 64, 26, SK({}), true);
    for (const [gx, gy] of [[60, 24], [72, 24], [60, 31], [72, 31]]) place('drGibbet', gx, gy, SK({}), true);
    for (let gx = 50; gx <= 84; gx += 3) for (const gy of [48, 52, 56]) if (gx < 62 || gx > 72) place('drGrave', gx, gy, SK({}));
    for (const [bx, by] of [[34, 18], [34, 46], [94, 18], [94, 46], [40, 58], [92, 58]]) place('garden', bx, by);
    place('glassHouse', 92, 26, { len: 10, wid: 8 }, true);                      // the ruined orangery
    for (const [sx, sy] of [[63, 20], [70, 20], [50, 40], [84, 40]]) place('drStatue', sx, sy, SK({}));
    for (const [lx, ly] of [[62, 36], [72, 36], [46, 30], [88, 30]]) place('drLamppost', lx, ly, SK({}));
    P(67, 34, 2, 'post', 'Gallows Hill');
    perk('Gallows Hill', { units: [['manor_raised', 6]], lore: 'death', text: 'The gallows: the hanged come down from the rope for whoever holds the hill' });
    P(46, 52, 2, 'post', 'Herb Garden');
    folk('manor_vine', 'herbs', [[36, 22], [38, 50], [98, 50], [96, 22]]);
    folk('manor_gardener', 'herbs', [[40, 44], [92, 44], [56, 60]]);
    perk('Herb Garden', { supply: 15, residents: 'herbs', mage: 'manor_natureMage', text: 'The herb garden: stores, the gravedigger-gardeners, the strangler thorns and the Thorn-Warden' });
  }
  // ---- before the house: the fountain garden ----
  {
    const ax = HX + 31;                                                             // the axis from the great door (x 68..72)
    // the terrace before the south front, its steps and its yews
    place('drStep', HX - 4, HY + HD, SK({ len: HW + 8, wid: 5 }), true);
    run('balustrade', true, HY + HD + 4, HX - 4, HX + HW + 4, [[ax - 1, ax + 6]], 6, SK({}));
    place('drTopiary', ax - 4, HY + HD + 6, SK({}), true); place('drTopiary', ax + 7, HY + HD + 6, SK({}), true);
    floor(ax, HY + HD, 5, 70);
    // the great fountain on the upper lawn
    place('drFountain', ax - 1, 120, SK({}), true);
    road(ax - 6, 118, ax + 10, 118, 3); road(ax - 6, 128, ax + 10, 128, 3); road(ax - 6, 118, ax - 6, 128, 3); road(ax + 10, 118, ax + 10, 128, 3);
    // the parterres either side: scrolls of box in gravel, statues at their corners
    for (const [px, py] of [[14, 116], [94, 116], [14, 132], [94, 132]]) {
      place('drParterre', px, py, SK({ len: 22, wid: 12 }), true);
      for (const [sx, sy] of [[px - 1, py - 1], [px + 22, py - 1], [px - 1, py + 12], [px + 22, py + 12]]) place('drStatue', sx, sy, SK({}));
    }
    for (const [px, py] of [[40, 116], [78, 116], [40, 132], [78, 132]]) place('drParterre', px, py, SK({ len: 14, wid: 10 }), true);
    // the Water Organ: a cascade and its arcaded screen at the head of the long pool, jets down its length
    place('drOrgan', ax - 5, CANAL.y - 4, SK({}), true);
    for (let jx = CANAL.x + 2; jx < CANAL.x + CANAL.w - 2; jx += 4) { place('drJet', jx, CANAL.y + 1, SK({}), true); place('drJet', jx, CANAL.y + CANAL.h - 2, SK({}), true); }
    place('drJet', CANAL.x + 8, CANAL.y + 6, SK({}), true); place('drJet', CANAL.x + 16, CANAL.y + 5, SK({}), true); place('drJet', CANAL.x + 24, CANAL.y + 6, SK({}), true);
    road(CANAL.x - 3, CANAL.y - 2, CANAL.x - 3, CANAL.y + CANAL.h + 3, 3); road(CANAL.x + CANAL.w + 2, CANAL.y - 2, CANAL.x + CANAL.w + 2, CANAL.y + CANAL.h + 3, 3);
    road(CANAL.x - 3, CANAL.y + CANAL.h + 3, CANAL.x + CANAL.w + 2, CANAL.y + CANAL.h + 3, 3);
    for (let sx = CANAL.x - 1; sx <= CANAL.x + CANAL.w; sx += 4) { place('drUrn', sx, CANAL.y - 1, SK({})); place('drStatue', sx, CANAL.y + CANAL.h, SK({})); }
    // the side fountains, the avenues of weeping figures and yew, the lamps
    for (const [fx, fy] of [[22, 150], [104, 150], [22, 104], [104, 104]]) place('drFountainS', fx, fy, SK({}), true);
    for (let ay = 112; ay < 170; ay += 6) for (const sx of [ax - 3, ax + 7]) if (ay < CANAL.y - 6 || ay > CANAL.y + CANAL.h + 2) place('drStatue', sx, ay, SK({}));
    for (let ay = 110; ay < 170; ay += 8) for (const sx of [8, 124]) place('drTopiary', sx, ay, SK({}), true);
    for (const [lx, ly] of [[ax - 2, 136], [ax + 6, 136], [ax - 2, 164], [ax + 6, 164], [30, 112], [104, 112]]) place('drLamppost', lx, ly, SK({}));
    for (const [bx, by] of [[30, 142], [96, 142], [44, 164], [88, 164]]) place('drBench2', bx, by, SK({}), true);
    road(12, 110, 124, 110, 3); road(22, 110, 22, 168, 3); road(110, 110, 110, 168, 3); road(12, 168, 124, 168, 3);
    // the iron fence and the estate gate across the south
    run('ironFence', true, 172, 4, 128, [[ax, ax + 6]], 8, SK({}));
    place('drEstateGate', ax, 172, SK({ side: 1 }), true);
    place('drStatue', ax - 2, 171, SK({})); place('drStatue', ax + 6, 171, SK({}));
    P(ax + 2, 124, 2, 'post', 'Great Fountain');
    perk('Great Fountain', { mage: 'manor_waterMage', text: 'The great fountain: the Tide-Witch and her water elementals' });
    P(ax + 2, 141, 2, 'post', 'Water Organ');
    perk('Water Organ', { units: [['manor_muse', 2]], text: 'The water organ: its music calls the Lyric Muses' });
    P(26, 124, 2, 'post', 'West Parterre'); P(106, 124, 2, 'post', 'East Parterre');
    perk('West Parterre', { supply: 10, text: 'The west parterre: the gardeners\' stores' });
    perk('East Parterre', { supply: 10, text: 'The east parterre: the gardeners\' stores' });
    pet('manor_whitePeacock', [[40, 124], [96, 124], [60, 160]], 8); pet('manor_peacock', [[30, 150], [100, 150]], 8); pet('manor_panther', [[16, 100]], 6); pet('manor_silverFox', [[118, 98]], 6);
  }
  // the host's ground beyond the gate
  floor(DEPLOY.x, DEPLOY.y - 4, DEPLOY.w, DEPLOY.h + 4); road(70, 172, 70, 196, 5);
  P(70, 190, 0, 'hq', 'The drive');
  P(42, 186, 0, 'camp', 'West camp'); P(98, 186, 0, 'camp', 'East camp');

  // ---- the dead wood round it all ----
  {
    const KEEP = [[HX - 8, HY - 4, HW + 16, HD + 12], [26, 10, 82, 62], [6, 100, 124, 74], [DEPLOY.x - 6, DEPLOY.y - 6, DEPLOY.w + 12, DEPLOY.h + 10]];
    const clear = (x, y) => x >= GROUNDS_W - 2 || KEEP.some(([kx, ky, kw, kh]) => x >= kx && y >= ky && x < kx + kw && y < ky + kh);
    const pathNear = (x, y) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (paths[(y + j) * S + x + i]) return true; return false; };
    for (let k = 0, n = 0; k < 7000 && n < 700; k++) {
      const x = r.int(2, GROUNDS_W - 3), y = r.int(2, S - 3);
      if (clear(x, y) || pathNear(x, y)) continue;
      if (place(r.chance(0.25) ? 'pine' : 'tree', x, y)) n++;
    }
    for (const [hx, hy] of [[14, 70], [118, 70], [16, 40], [118, 30]]) place('drGrave', hx, hy, SK({})); // lost graves in the wood
    P(16, 76, 2, 'post', 'The Dead Wood');
    folk('manor_hound', 'wood', [[12, 72], [20, 80], [10, 64]], 'manor_warHound');
    folk('manor_keeper', 'wood', [[18, 74]], 'manor_werewolf');
    perk('The Dead Wood', { residents: 'wood', lore: 'death', text: 'The dead wood: its keeper turns werewolf, its hounds become war hounds' });
  }

  // ---- the armies ----
  const pts = site.points;
  const garrison = muster(D.army, (pts * 0.8) / (D.cost || 1), r);
  const host = muster({ ...A.army, ...A.assault }, (pts * site.edge) / (A.cost || 1), r);
  const sides = [
    { name: `${A.adj} host`, posture: 'attack', groups: host, placed: [], leader: leaderOf(attId), faction: attId, ships: [] },
    { name: 'Draynor household', posture: 'defend', groups: garrison, placed: [], leader: leaderOf(defId), faction: defId, ships: [] },
  ];
  const platesOut = PLATES.map((p) => ({ key: p.key, name: p.name, depth: p.depth, x: p.x ?? PX, y: p.y, w: HW, h: HD }));
  return {
    name: `Draynor Manor: ${A.adj} assault on the ${D.adj.toLowerCase()} household`,
    mode: 'field', seed, site: 'manor', defender: defId, attacker: attId,
    scn: {
      size: S, shape: 'manorHouse', biome: 'gothic', terrainSeed: 1 + r.int(0, 9998),
      roads: encodeMask(paths), relief: { hills: 0, cliffs: 0 },
      structures: out.map((st) => {
        let type = st.type;
        if (type === 'tree' || type === 'pine') { const h = ((st.x * 73856093) ^ (st.y * 19349663)) >>> 0; type = h % 5 === 0 ? 'hauntedTree' : h % 5 === 4 ? 'graveThorn' : 'deadTree'; }
        return { style: 'kingdom', look: 'kingdom', ...st, type };
      }),
      sides, points, neutrals: { camps: [], lairs },
      links, plates: platesOut,
      manor: { deploy: DEPLOY, perks, residents, pets, map: 'manor', rooms, muster: { x: HX + 33, y: HY + 30 } },
      berths: [[], []], moored: [], deep: { ents: [] }, clearWater: true, gothic: true,
      style: defId, look: D.look || defId, maxTicks: site.maxTicks || 8000,
      transit: false,
    },
  };
}
