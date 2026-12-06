// Draynor Manor, the Main House: the house and its wings, the dead wood round it, the gallows garden behind it and
// the fountain garden before it. The other parts of the old estate are maps of their own (data/draynorZones.js).
//
// One map, 200 tiles square, north up, everything on the ground: the house is a long range of wings joined by
// doorways, after the great Jacobethan houses (a central block, wings running out either side, pavilions and
// turrets at the joints).
//
//   main block      the Grand Foyer, the Central Spine, the Banquet Hall and Scullery, the Pantry, the Guardian's
//                   Study and its locked closet, the Secret Bedchamber behind the bookcase, the Eastern Gallery
//   library wing    (west) the Repository Library; a pivoting bookcase joins it to the Secret Bedchamber
//   menagerie wing  (far west) the Menagerie and Lever Vault: barred cells on a grid of narrow ways
//   laboratory wing (north-west) the Celestial Laboratory
//   east wing       the Guest Chambers and the Haunted Washroom
//   opera wing      (east) the Opera Hall
//   tower wing      (north-east) the Netherspace Rift and the Gamesman's Watchroom
//   the rotunda     (far east) the Count's Arcane Crypt under its dome
//
// The house is drawn after the family's plan in a dark gothic Victorian manner: red sandstone with honey-coloured
// dressings outside, damask and dark panelling inside. Built with the estate's kit (manorKit in data/manor.js) and
// run by the same engine (engine/manor.js): rooms start unclaimed and their retainers join whoever takes them.
import { manorKit } from './manor.js';

export const HOUSE_SIZE = 200;
const GRASS = 0, SHALLOW = 2, DEEP = 3; // as in terrain.js
const HX = 37, HY = 70, HW = 58, HD = 38;         // the main block as the grounds were first drawn, its width and depth
const OX = 32, MX = HX + OX;                      // the grounds were then moved 32 tiles east to make room for the wings: the main block's real west edge
const DEPLOY = { x: 30, y: 178, w: 76, h: 16 };
const CANAL = { x: 66, y: 136, w: 9, h: 25 };     // the long canal on the axis of the great door, below the water organ
const BASIN = { cx: 70.5, cy: 148.5, r: 6 };      // the round basin half way down it
const POND = { cx: 109.5, cy: 153.5, r: 5.5 };    // the pond of the water pavilion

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
  drEndBay:    F('End pavilion', 'drEndBay', 12, 2, { blocksMove: true, blocksLos: true, losHeight: 3, hp: 4000, instanced: false, color: 0x9c9078 }),
  drCryptDome: F('Crypt dome', 'drCryptDome', 26, 26, { floor: true, instanced: false, hp: 4000, color: 0x50545e }),
  drConservatory: F('Conservatory', 'drConservatory', 18, 10, { floor: true, instanced: false, hp: 1500, color: 0xa8c8cc, noCut: true, instanced: false }),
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
  drGallows:   F('Gallows', 'drGallows', 4, 3, { ...solid, hp: 600, instanced: false, color: 0x2a1c14, noCut: true, instanced: false }),
  drGibbet:    F('Gibbet cage', 'drGibbet', 1, 1, { ...solid, color: 0x1a1a1e, noCut: true, instanced: false }),
  drGrave:     F('Headstone', 'drGrave', 1, 1, { cover: true, color: 0x6a6870 }),
  drFountain:  F('Great fountain', 'drFountain', 6, 6, { ...solid, hp: 1400, instanced: false, fx: ['spray', 'mist'], fxY: 2.6, fxR: 1.4, color: 0x8a8478, noCut: true, instanced: false }),
  drFountainS: F('Fountain', 'drFountain', 3, 3, { ...solid, hp: 600, fx: ['spray', 'mist'], fxY: 1.5, fxR: 0.7, color: 0x8a8478 }),
  drOrgan:     F('The Water Organ', 'drOrgan', 14, 4, { blocksMove: true, blocksLos: true, losHeight: 3, hp: 3000, instanced: false, fx: ['mist', 'spray'], fxY: 1.2, fxR: 3.5, color: 0x9a9078, noCut: true, instanced: false }),
  drBloodFont: F('Blood font', 'drBloodFont', 2, 2, { ...solid, blocksLos: true, losHeight: 2, hp: 900, overWater: true, noCut: true, instanced: false, color: 0x7a0c14 }),
  drJet:       F('Fountain jet', 'drJet', 1, 1, { overWater: true, fx: 'spray', fxY: 0.2, fxR: 0.15, color: 0xc8e0e8, noCut: true, instanced: false }),
  drStatue:    F('Statue', 'drStatue', 1, 1, { ...solid, blocksLos: true, losHeight: 2, color: 0x9a968c, noCut: true, instanced: false }),
  drTopiary:   F('Clipped yew', 'drTopiary', 2, 2, { ...solid, color: 0x1a3a1c, noCut: true, instanced: false }),
  drUrn:       F('Stone urn', 'drUrn', 1, 1, { ...solid, color: 0x8a8478, noCut: true, instanced: false }),
  drParterre:  F('Blood pool', 'drParterre', 4, 4, { stretch: true, stretch2: true, floor: true, color: 0x1a3a1c }),
  drLamppost:  F('Gas lamp', 'drLamppost', 1, 1, { cover: true, color: 0x1a1a1e, noCut: true, instanced: false }),
  drEstateGate: F('Estate gate', 'drEstateGate', 6, 1, { door: true, hp: 1400, instanced: false, color: 0x16161a, noCut: true, instanced: false }),
  drBench2:    F('Garden bench', 'drGardenBench', 2, 1, { cover: true, color: 0x1a1a1e }),
  drClockTower: F('Clock tower', 'drClockTower', 7, 7, { floor: true, instanced: false, color: 0x8a8880 }),
  drGateTower: F('Gate tower', 'drGateTower', 5, 5, { ...solid, blocksLos: true, losHeight: 3, hp: 3000, instanced: false, color: 0x8a8880, noCut: true, instanced: false }),
  drGatePier:  F('Gate pier', 'drGatePier', 2, 2, { ...solid, blocksLos: true, losHeight: 2, hp: 1200, color: 0x8a8880, noCut: true, instanced: false }),
  drScreenWall: F('Balustraded screen', 'drScreenWall', 4, 1, { stretch: true, ...solid, instanced: false, hp: 500, color: 0x8a8880, noCut: true, instanced: false }),
  drPavilion:  F('Domed pavilion', 'drPavilion', 6, 6, { ...solid, blocksLos: true, losHeight: 3, hp: 2600, instanced: false, color: 0x8a8880, noCut: true, instanced: false }),
  drRotunda:   F('The rotunda', 'drRotunda', 16, 16, { floor: true, overWater: true, instanced: false, color: 0x8a8880 }),
  drBlank:     F('Rotunda pier', 'drBlank', 2, 2, { floor: true, overWater: true, blocksMove: true, blocksLos: true, losHeight: 3, instanced: false, color: 0x8a8880 }),
  drColonnade: F('Colonnade', 'drColonnade', 4, 1, { stretch: true, cover: true, color: 0x8a8880 }),
  drColBlock:  F('Colonnade block', 'drColBlock', 3, 3, { ...solid, blocksLos: true, losHeight: 3, hp: 2000, color: 0x8a8880 }),
  drTorch:     F('Torch', 'drTorch', 1, 1, { cover: true, color: 0xffb24a }),
  drGrotto:    F('The unicorn grotto', 'drGrotto', 10, 6, { ...solid, blocksLos: true, losHeight: 3, hp: 3000, instanced: false, color: 0x6a6670, noCut: true, instanced: false }),
  drGiltBust:  F('Gilded colossus', 'drGiltBust', 2, 2, { ...solid, color: 0xc8a040 }),
  drGloomFir:  { instanced: true, name: 'Black fir', w: 1, h: 1, blocksMove: true, blocksLos: true, losHeight: 3, model: 'drGloomFir', color: 0x0c2016 },
  drGloomOak:  { instanced: true, name: 'Hanging oak', w: 1, h: 1, blocksMove: true, blocksLos: true, losHeight: 3, model: 'drGloomOak', color: 0x101e12 },
  drTeaHouse:  F('Water pavilion', 'drTeaHouse', 5, 5, { blocksMove: true, blocksLos: true, losHeight: 3, overWater: true, instanced: false, color: 0xc8c0a8 }),
  drGiltFigure: F('Gilded figure', 'drGiltFigure', 2, 2, { ...solid, blocksLos: true, losHeight: 3, color: 0xc8a040, noCut: true, instanced: false }),
  drGiltGroup: F('Gilded fountain', 'drGiltGroup', 3, 3, { blocksMove: true, overWater: true, instanced: false, fx: ['spray', 'mist'], fxY: 2.4, fxR: 1.0, color: 0xc8a040, noCut: true, instanced: false }),
  drPotBall:   F('Clipped box in a pot', 'drPotBall', 1, 1, { ...solid, color: 0x1a3a1c, noCut: true, instanced: false }),
  drCypress:   F('Cypress', 'drCypress', 1, 1, { ...solid, blocksLos: true, losHeight: 3, color: 0x10261a }),
  drFlowerUrn: F('Urn of flowers', 'drFlowerUrn', 1, 1, { ...solid, color: 0x8a8478, noCut: true, instanced: false }),
  drLanternPier: F('Lantern pier', 'drLanternPier', 1, 1, { ...solid, color: 0x8a8478, noCut: true, instanced: false }),
  drFlowerBed: F('Flower bed', 'drFlowerBed', 4, 1, { stretch: true, floor: true, color: 0x8a1830 }),
  drObeliskTall: F('Garden obelisk', 'drObeliskTall', 1, 1, { ...solid, blocksLos: true, losHeight: 3, color: 0x8a8880 }),
  drStep:      F('Terrace', 'drStep', 4, 4, { stretch: true, stretch2: true, level: 1, ladder: true, color: 0x8a8478 }),
};

// ---------- the ground ----------
export function houseTerrain(S) {
  const t = new Uint8Array(S * S).fill(GRASS);
  if (S !== HOUSE_SIZE) return t;
  const box = (x0, y0, w, h, v) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) t[y * S + x] = v; };
  box(CANAL.x + OX, CANAL.y, CANAL.w, CANAL.h, SHALLOW);                      // the canal
  box(CANAL.x + OX + 2, CANAL.y + 2, CANAL.w - 4, CANAL.h - 4, DEEP);
  for (const [cx, cy, r] of [[22, 30, 4.5], [178, 128, 3.5], [BASIN.cx + OX, BASIN.cy, BASIN.r], [POND.cx + OX, POND.cy, POND.r]]) for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++) for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) { const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy); if (d < r) t[y * S + x] = d < r - 1.5 ? DEEP : SHALLOW; } // the black tarn and the drowned well
  return t;
}

// ---------- the generator ----------
export function generateDraynorHouse(ctx) {
  const { r, seed, defId, attId, D, A, site, muster, leaderOf, encodeMask } = ctx;
  const S = HOUSE_SIZE, T = houseTerrain(S);
  const { occ, paths, out, points, perks, residents, place, floor, road, run, P, perk, folk } = manorKit(ctx, S, T);
  const lairs = [], rooms = [], pets = [];
  const pet = (unit, spots, rad = 7) => { for (const [x, y] of spots) pets.push({ unit, x, y, r: rad }); };
  const SK = (o) => ({ style: 'kingdom', look: 'kingdom', ...o });
  // a wing of the house: its origin on the map, and helpers in its own local tiles
  const block = (ox, oy) => {
    const ground = true;
    const at = (lx, ly) => [ox + lx, oy + ly];
    /** a piece; a piece turned east or west lies across (rot 1) */
    const put = (type, lx, ly, o = {}, force = true) => { const rot = o.rot ?? ((o.face === 1 || o.face === 3) ? 1 : 0); return place(type, ox + lx, oy + ly, SK({ ...o, rot }), force); };
    /** a run of wall along a row (horiz) or a column, with openings [a, b) in local tiles */
    const wallRun = (horiz, fixed, from, to, gaps = [], skin = 'crimson', type = 'drWall', more = {}) => run(type, horiz, (horiz ? oy : ox) + fixed, (horiz ? ox : oy) + from, (horiz ? ox : oy) + to, gaps.map(([a, b]) => [a + (horiz ? ox : oy), b + (horiz ? ox : oy)]), 4, SK({ skin, ...more }));
    const outer = (horiz, fixed, from, to, gaps, face, skin) => wallRun(horiz, fixed, from, to, gaps, skin, 'drOuter', { face, tall: ground ? 1 : 0 });
    const flr = (skin, lx, ly, w, h) => { place('drFloor', ox + lx, oy + ly, SK({ len: w, wid: h, skin }), true); floor(ox + lx, oy + ly, w, h); };
    const room = (lx, ly, w, h) => rooms.push({ x: ox + lx, y: oy + ly, w, h });
    return { ox, oy, at, put, wallRun, outer, flr, room, ground };
  };
  /** the outer walls of a rectangular wing, with openings on each side ({ n, s, w, e }) floored through */
  const rect = (st, lx, ly, w, h, g = {}, paper = 'crimson', fl = 'parquet') => {
    st.outer(true, ly + h - 1, lx, lx + w, g.s || [], 0, paper); st.outer(true, ly, lx, lx + w, g.n || [], 2, paper);
    st.outer(false, lx, ly, ly + h, g.w || [], 3, paper); st.outer(false, lx + w - 1, ly, ly + h, g.e || [], 1, paper);
    for (const [a, b] of g.s || []) st.flr(fl, a, ly + h - 1, b - a, 1);
    for (const [a, b] of g.n || []) st.flr(fl, a, ly, b - a, 1);
    for (const [a, b] of g.w || []) st.flr(fl, lx, a, 1, b - a);
    for (const [a, b] of g.e || []) st.flr(fl, lx + w - 1, a, 1, b - a);
  };
  /** the shell of the main block: sandstone outside, its rooms' papers inside; the U opens to the north */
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
  // =====================================================================================================
  // THE MAIN BLOCK
  // =====================================================================================================
  const G = block(MX, HY);
  {
    const { put, wallRun, flr, room } = G;
    shell(G, { south: [[31, 36]], nw: [[10, 13]], ce: [[6, 9]], west: [[14, 17], [32, 34]], east: [[16, 19], [26, 29]] });
    flr('parquet', 0, 14, 1, 3); flr('parquet', 0, 32, 1, 2); flr('parquet', 57, 16, 1, 3); flr('flag', 57, 26, 1, 3); // the ways through to the wings
    put('drSecret', 0, 32, { side: 1, face: 3 });                                 // the bedchamber's second bookcase, to the library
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
    P(G.ox + 12, G.oy + 3, 2, 'post', 'Scullery');
    perk('Scullery', { supply: 25, units: [['manor_cook', 6], ['manor_teapot', 2]], mage: 'manor_chef', text: 'The scullery: stores, kitchen hands who build defences, the scalding teapots and the Culinary Wizard' });
    folk('manor_cook', 'scullery', [[G.ox + 5, G.oy + 4], [G.ox + 16, G.oy + 5]]);
    // the Banquet Hall: crimson damask, the long mahogany table, the fireplace by the west windows
    flr('parquet', 1, 8, 23, 10); flr('crimson', 4, 12, 17, 2); room(1, 8, 23, 10);
    put('drBanquet', 6, 12);
    for (let cx = 6; cx < 14; cx += 2) { put('drChair', cx, 11, { face: 0 }); put('drChair', cx, 14, { face: 2 }); }
    put('drChair', 5, 12, { face: 1, rot: 0 }); put('drChair', 14, 13, { face: 3, rot: 0 });
    put('drFireplace', 1, 12, { face: 1 }); put('drLamp', 2, 9); put('drChandelier', 8, 12); put('drChandelier', 12, 12);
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
  // THE WINGS
  // =====================================================================================================
  // ---- the library wing, west of the main block: towering cases, floating tomes, the hide rug and reading chairs ----
  const LW = block(MX - 25, HY);
  {
    const { put, flr, room } = LW;
    rect(LW, 0, 0, 25, HD, { e: [[14, 17], [32, 34]], n: [[2, 5]], w: [[19, 22]] }, 'slate', 'slate');
    flr('slate', 1, 1, 23, 36); flr('hide', 7, 12, 10, 10); room(1, 1, 23, 36);
    for (let by = 6; by < 34; by += 4) { if (by !== 18) put('drBookcase', 1, by, { face: 1 }); if (by !== 14) put('drBookcase', 22, by, { face: 3 }); }
    for (let bx = 6; bx < 20; bx += 3) put('drBookcase', bx, 35, { face: 2 });
    for (const [bx, by] of [[6, 26], [10, 26], [14, 26], [18, 26], [6, 30], [10, 30], [14, 30], [18, 30]]) put('drBookcase', bx, by);
    put('drOttoman', 10, 16); put('drOttoman', 12, 16); put('drSideTable', 11, 14); put('drArmchair', 9, 13, { face: 1 }); put('drArmchair', 14, 13, { face: 3 });
    put('drChaise', 3, 16, { face: 1 }); put('drOrb', 8, 9); put('drOrb', 16, 20); put('drOrb', 12, 31); put('drCandelabra', 20, 12);
    P(LW.ox + 12, LW.oy + 20, 2, 'post', 'Repository Library');
    perk('Repository Library', { mage: 'manor_warlock', units: [['manor_archivist', 2]], text: 'The library wing: the Warlock of the Forbidden Stacks and the Astral Archivists' });
    place('drRoof', LW.ox, LW.oy, SK({ len: 25, wid: HD }), true);
  }
  // ---- the east wing: the Guest Chambers and the Haunted Washroom ----
  const EW = block(MX + HW - 42, HY);
  {
    const { put, wallRun, flr, room } = EW;
    rect(EW, 42, 0, 16, HD, { w: [[16, 19], [26, 29]], e: [[31, 34]] }, 'grey', 'parquet');
    wallRun(true, 21, 43, HW - 1, [[47, 50]], 'grey');
    // the Guest Chambers: grey damask, crimson tassels, the white-and-gold hearth, the fish food on the side table
    flr('parquet', 43, 1, 14, 20); flr('rug', 46, 6, 8, 8); room(43, 1, 14, 20);
    put('drSideTable', 49, 9); for (const [cx, cy, f] of [[48, 8, 0], [51, 8, 0], [48, 11, 2], [51, 11, 2]]) put('drChair', cx, cy, { face: f });
    put('drCabinet', 55, 18); put('drFireplace', 43, 10, { face: 1 }); put('drArmchair', 45, 13, { face: 1 });
    put('drPortrait', 50, 1, { face: 0 }); put('drDrape', 46, 1, { face: 0 }); put('drDrape', 53, 1, { face: 0 }); put('drSideTable', 44, 20);
    put('drBed', 54, 6, { face: 3 }); put('drChandelier', 49, 14);
    P(EW.ox + 50, EW.oy + 16, 2, 'post', 'Guest Chambers');
    perk('Guest Chambers', { units: [['manor_courtesan', 3]], supply: 15, text: 'The guest chambers: the Astral Courtesans, and the stores of the house' });
    // the Haunted Washroom: slate, damp stone, spectral blue, the chair too close to the door
    flr('slate', 43, 22, 14, 15); room(43, 22, 14, 15);
    put('drBasin', 56, 24); put('drBasin', 56, 28); put('drScreen', 49, 33, { face: 2 }); put('drCommode', 51, 35); put('drChair', 44, 32, { face: 1 }); put('drOrb', 50, 26);
    P(EW.ox + 48, EW.oy + 28, 2, 'post', 'Haunted Washroom');
    perk('Haunted Washroom', { mage: 'manor_waterMage', text: 'The washroom: the Tide-Witch, and the water that will not stay in the basin' });
    place('drRoof', EW.ox + 42, EW.oy, SK({ len: 16, wid: HD }), true);
  }
  // ---- the opera wing, beyond the east wing: crimson paper, stage curtains, the box seats round the sunken floor ----
  const OW = block(EW.ox + 34, HY);
  {
    const { put, flr, room } = OW;
    rect(OW, 24, 15, 19, 23, { w: [[31, 34]], e: [[22, 25]], n: [[31, 34]], s: [[32, 35]] }, 'crimson', 'parquet');
    put('drDoor', 32, 37, { side: 1 });                                            // the stage door, to the terrace
    flr('parquet', 25, 16, 17, 21); flr('crimson', 29, 25, 9, 8); room(25, 16, 17, 21);
    put('drBalustrade', 29, 24, { len: 3 }); put('drBalustrade', 35, 24, { len: 3 }); put('drBalustrade', 29, 33, { len: 3 }); put('drBalustrade', 35, 33, { len: 3 });
    for (const bx of [26, 39]) for (const by of [26, 29]) put('drArmchair', bx, by, { face: bx < 30 ? 1 : 3 });
    put('drCocktail', 26, 28); put('drCocktail', 40, 28); put('drCandelabra', 26, 35); put('drCandelabra', 40, 35);
    put('drDrape', 29, 36, { face: 2 }); put('drDrape', 36, 36, { face: 2 }); put('drSconce', 26, 16); put('drSconce', 40, 16);
    put('drChandelier', 32, 28);
    P(OW.ox + 33, OW.oy + 20, 2, 'post', 'Opera Hall');
    perk('Opera Hall', { units: [['manor_muse', 3]], text: 'The opera wing: the Lyric Muses of the Velvet Opera sing for whoever holds it' });
    place('drRoof', OW.ox + 24, OW.oy + 15, SK({ len: 19, wid: 23 }), true);
  }
  // ---- the laboratory wing, north of the library: rafters open to the stars, the engine, the telescope ----
  const AW = block(LW.ox - 8, HY - 26);
  {
    const { put, flr, room } = AW;
    rect(AW, 0, 0, 25, 26, { s: [[10, 13]] }, 'timber', 'boards');
    for (let ry = 3; ry < 24; ry += 5) put('drRafter', 1, ry, { len: 23 });
    flr('boards', 1, 1, 23, 24); room(1, 1, 23, 24);
    put('drMachine', 9, 9); put('drTelescope', 11, 1); put('drBench', 1, 14, { face: 1 }); put('drBench', 21, 6, { face: 3 }); put('drBench', 15, 23, { face: 2 }); put('drBench', 4, 23, { face: 2 });
    put('drCoil', 7, 7); put('drCoil', 14, 7); put('drCoil', 7, 14); put('drCoil', 14, 14); put('drOrb', 18, 18);
    P(AW.ox + 12, AW.oy + 19, 2, 'post', 'Celestial Laboratory');
    perk('Celestial Laboratory', { mage: 'manor_stormMage', units: [['manor_automaton', 3]], text: 'The laboratory wing: the Storm-Caller and the clockwork automata' });
    place('drRoof', AW.ox, AW.oy, SK({ len: 25, wid: 26 }), true);
  }
  // ---- the tower wing, north of the opera: the Netherspace Rift, and the Gamesman's Watchroom before it ----
  const TW = block(OW.ox, HY - 23);
  {
    const { put, wallRun, flr, room } = TW;
    rect(TW, 24, 15, 19, 23, { s: [[31, 34]] }, 'timber', 'boards');
    wallRun(true, 25, 25, 42, [[31, 35]], 'timber');
    // the Netherspace Rift: the roof and the floor broken open, the portal hanging over the hole
    flr('boards', 25, 16, 17, 9); room(25, 16, 17, 9);
    put('demonGate', 32, 20); put('drPortal', 28, 19); put('drDebris', 26, 16); put('drDebris', 38, 17); put('drDebris', 35, 22); put('drCoil', 27, 23); put('drCoil', 30, 23); put('drCrate', 40, 23);
    P(TW.ox + 37, TW.oy + 20, 2, 'post', 'Netherspace Rift');
    perk('Netherspace Rift', { units: [['manor_starWeaver', 2]], text: 'The rift: the Star-Weavers, who keep it from widening' });
    // the Gamesman's Watchroom: the white fur rug, the chess table, the olive sofa, the scrying box
    flr('boards', 25, 26, 17, 11); flr('fur', 30, 29, 6, 5); room(25, 26, 17, 11);
    put('drCoffee', 32, 31); put('drSofa', 36, 30, { face: 3 }); put('drLamp', 37, 28); put('drCredenza', 25, 29, { face: 1 }); put('drSideTable', 29, 34); put('drPlant', 25, 32);
    put('drDrape', 27, 36, { face: 2 }); put('drDrape', 36, 36, { face: 2 });
    P(TW.ox + 28, TW.oy + 31, 2, 'post', "Gamesman's Watchroom");
    perk("Gamesman's Watchroom", { units: [['manor_sentinel', 2]], text: "The watchroom: the Gamesman's Astrolabe Sentinels, who play for whoever holds the board" });
    place('drRoof', TW.ox + 24, TW.oy + 15, SK({ len: 19, wid: 23 }), true);
  }
  // ---- the rotunda, at the east end: the Count's Arcane Crypt, a round vault under a dome ----
  const B1 = block(OW.ox + 12, HY);
  {
    const { put, flr, room, ox, oy } = B1, cx = 44.5, cy = 23.5, R = 12;
    const ringTiles = new Set();
    for (let k = 0; k < 140; k++) { const a = (k / 140) * Math.PI * 2, x = Math.floor(cx + Math.cos(a) * R), y = Math.floor(cy + Math.sin(a) * R); ringTiles.add(y * 100 + x); }
    for (const key of ringTiles) { const x = key % 100, y = (key - x) / 100; if (Math.abs(x - 53) <= 1 && y > 29) continue; if (x <= 33 && y >= 22 && y <= 24) continue; put('drWall', x, y, { len: 1, skin: 'slate' }); }
    for (let y = Math.floor(cy - R); y <= cy + R; y++) { let x0 = 99, x1 = -1; for (let x = Math.floor(cx - R); x <= cx + R; x++) if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) < R - 0.4) { x0 = Math.min(x0, x); x1 = x; } if (x1 >= x0) flr('flag', x0, y, x1 - x0 + 1, 1); }
    room(36, 15, 18, 18);
    flr('crimson', 52, 30, 3, 8); put('drWall', 51, 33, { len: 5, rot: 1, skin: 'slate' }); put('drWall', 55, 33, { len: 5, rot: 1, skin: 'slate' });
    put('drDoor', 52, 37, { side: 1 });                                            // the mourners' door, to the garden
    flr('flag', 31, 22, 3, 3);                                                     // the passage from the opera wing
    place('drCryptDome', ox + 32, oy + 11, SK({}), true);
    put('drDais', 41, 20, { len: 7, wid: 7 }); put('drCanopy', 43, 22);
    for (const [px, py] of [[55, 23], [44, 12], [44, 35]]) put('drColumn', px, py);
    for (const [px, py] of [[37, 17], [51, 17], [37, 30], [50, 30]]) put('drObelisk', px, py);
    for (const [px, py] of [[40, 19], [48, 19], [40, 27], [48, 27]]) put('drCandelabra', px, py);
    for (const [px, py] of [[42, 20], [46, 20], [41, 23], [47, 24], [42, 27], [46, 27]]) put('drCandles', px, py);
    for (const [px, py] of [[35, 19], [35, 28], [53, 19], [53, 27], [40, 13], [49, 13]]) put('drSconce', px, py);
    P(ox + 44, oy + 30, 2, 'post', "The Count's Crypt");
    perk("The Count's Crypt", { units: [['manor_zombie', 8], ['manor_ghoul', 4], ['manor_abomination', 1]], mage: 'manor_necromancer', text: "The crypt: the Count's dead rise for whoever holds his tomb, and the Crypt Necromancer with them" });
  }
  // ---- the menagerie wing, at the west end: the Lever Vault, a grid of narrow ways and barred cells ----
  const B2 = block(LW.ox - 31, HY);
  {
    const { put, wallRun, flr, room, ox, oy } = B2;
    // the outer wall of the vault and its cobbled ways: corridors 3 wide every 9 tiles each way
    rect(B2, 0, 0, 31, 37, { e: [[19, 22]], s: [[10, 13]] }, 'stone', 'cobble');
    put('drDoor', 10, 36, { side: 1 });                                            // the keepers' door, to the terrace
    place('drRoof', ox, oy, SK({ len: 31, wid: 37 }), true);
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
    put('drOilcan', 2, 2); put('drWeb', 27, 2); put('drWeb', 2, 27); for (const [sx, sy] of [[11, 1], [20, 1], [1, 12], [1, 21], [29, 12]]) put('drSconce', sx, sy);
    // the spiders' nest: a beast lair in the far cell block
    const nx = ox + 20, ny = oy + 30;
    if (ctx.units?.spider && place('beastLair', nx, ny, SK({ lair: lairs.length, biome: 'temperate' }), true)) lairs.push({ biome: 'temperate', name: 'The Menagerie Vault', x: ox + 14, y: oy + 27, w: 16, h: 9, beasts: [['spider', 4]] });
    P(ox + 11, oy + 11, 2, 'post', 'Menagerie Vault');
    perk('Menagerie Vault', { units: [['manor_gateHound', 3]], mage: 'manor_frostMage', text: 'The menagerie wing: the gate hounds in its cages, and the Rime-Seer who kept them' });
  }

  // =====================================================================================================
  // THE GROUNDS (drawn with the main block at x 37, and set down 32 tiles east of that)
  // =====================================================================================================
  const place0 = place, floor0 = floor, road0 = road, run0 = run, P0 = P, folk0 = folk, pet0 = pet;
  {
  const X = OX;
  const place = (t, x, y, e, f) => place0(t, x + X, y, e, f);
  const floor = (x, y, w, h) => floor0(x + X, y, w, h);
  const road = (x0, y0, x1, y1, w) => road0(x0 + X, y0, x1 + X, y1, w);
  const run = (t, horiz, fixed, from, to, gaps = [], max, extra) => horiz ? run0(t, true, fixed, from + X, to + X, gaps.map(([a, b]) => [a + X, b + X]), max, extra) : run0(t, false, fixed + X, from, to, gaps, max, extra);
  const P = (x, ...rest) => P0(x + X, ...rest);
  const folk = (u, tag, spots, b) => folk0(u, tag, spots.map(([x, y]) => [x + X, y]), b);
  const pet = (u, spots, rad) => pet0(u, spots.map(([x, y]) => [x + X, y]), rad);
  // the roof and the turrets: seen from outside, the house stands three storeys high
  const roofAt = (lx, ly, w, h) => place('drRoof', HX + lx, HY + ly, SK({ len: w, wid: h }), true);
  roofAt(0, 0, 25, HD); roofAt(42, 0, 16, HD); roofAt(25, 15, 17, HD - 15);
  for (const tx of [B2.ox - 2, MX - 3, MX + HW - 2, OW.ox + 41]) place0('drTurret', tx, HY + HD - 2, SK({}), true); // bay towers where the wings meet
  place('drGable', HX + 29, HY + HD - 1, SK({}), true);
  for (const bx of [HX + 4, HX + HW - 16]) place('drEndBay', bx, HY + HD, SK({}), true);   // the end pavilions of the south front
  place0('drConservatory', 117, HY - 11, SK({}), true);   // the conservatory in the back yard, north of the house
  place('drClockTower', HX + 30, HY + HD - 8, SK({}), true);            // the clock tower over the entrance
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
    // gilded figures and lantern piers at the foot of the stair, urns of flowers along the terrace
    place('drGiltFigure', ax - 4, HY + HD + 5, SK({}), true); place('drGiltFigure', ax + 7, HY + HD + 5, SK({ face: 1 }), true);
    place('drLanternPier', ax - 1, HY + HD + 5, SK({}), true); place('drLanternPier', ax + 5, HY + HD + 5, SK({}), true);
    for (let ux = HX - 2; ux <= HX + HW + 2; ux += 5) if (ux < ax - 6 || ux > ax + 9) place(ux % 2 ? 'drFlowerUrn' : 'drPotBall', ux, HY + HD + 5, SK({}));
    floor(ax, HY + HD, 5, 25); floor(ax, 161, 5, 17);
    // the great fountain on the upper lawn
    place('drFountain', ax - 1, 120, SK({}), true);
    for (let k = 0; k < 360; k += 2) { const a = (k / 180) * Math.PI; floor(Math.round(ax + 2 + Math.cos(a) * 15) - 1, Math.round(123 + Math.sin(a) * 8) - 1, 3, 3); } // the carriage sweep: an oval drive round the lawn
    // the parterres below the sweep: scrolls of box in gravel
    for (const px of [50, 83]) for (const py of [134, 147]) {
      place('drParterre', px, py, SK({ len: 8, wid: 10 }), true); place('drBloodFont', px + 3, py + 4, SK({}), true);   // the blood pools and their fonts
      for (const [cx, cy] of [[px - 1, py - 1], [px + 8, py - 1], [px - 1, py + 10], [px + 8, py + 10]]) place('drCypress', cx, cy, SK({}));
    }
    for (const px of [50, 83]) place('drFlowerBed', px, 145, SK({ len: 8 }), true);
    // west of the sweep, the unicorn terrace: a raised court, the grotto at its head, obelisks, gilded colossi, clipped yews
    place('drStep', 14, 116, SK({ len: 22, wid: 28 }), true);
    place('drGrotto', 20, 118, SK({}), true);
    for (const [ox, oy] of [[15, 117], [34, 117], [15, 142], [34, 142]]) place('drObeliskTall', ox, oy, SK({}), true);
    for (const [gx, gy] of [[16, 137], [32, 137]]) place('drGiltBust', gx, gy, SK({}), true);
    for (const [tx, ty] of [[17, 126], [17, 131], [32, 126], [32, 131], [21, 139], [28, 139]]) place('drTopiary', tx, ty, SK({}), true);
    for (let py = 117; py <= 143; py += 2) place(py % 3 === 0 ? 'drFlowerUrn' : 'drPotBall', 37, py, SK({}));
    for (let px = 16; px <= 34; px += 2) place('drPotBall', px, 145, SK({}));
    place('drFlowerBed', 20, 124, SK({ len: 10 }), true);
    for (const [sx, sy] of [[20, 125], [30, 125], [25, 141]]) place('drStatue', sx, sy, SK({}), true);
    // east of it, the hedge maze: corridors two tiles wide, a clearing at its heart, ways in from the west and the south
    {
      const x0 = 92, y0 = 114, CW = 8, CH = 9, cell = (cx, cy) => cy * CW + cx;
      const open = new Set(), seen = new Uint8Array(CW * CH), stack = [[4, 4]]; seen[cell(4, 4)] = 1;
      while (stack.length) {
        const [cx, cy] = stack[stack.length - 1];
        const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [cx + dx, cy + dy]).filter(([nx, ny]) => nx >= 0 && ny >= 0 && nx < CW && ny < CH && !seen[cell(nx, ny)]);
        if (!nb.length) { stack.pop(); continue; }
        const [nx, ny] = r.pick(nb); seen[cell(nx, ny)] = 1; open.add(`${Math.min(cx, nx)},${Math.min(cy, ny)},${nx !== cx ? 'v' : 'h'}`); stack.push([nx, ny]);
      }
      open.add('3,4,v');                                                           // the clearing
      const W = CW * 3 + 1, Hh = CH * 3 + 1, hedge = new Uint8Array(W * Hh);
      for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
        const onV = x % 3 === 0, onH = y % 3 === 0;
        if (!onV && !onH) continue;
        let wall = true;
        if (onV && !onH) wall = x === 0 || x === W - 1 || !open.has(`${x / 3 - 1},${Math.floor(y / 3)},v`);
        if (onH && !onV) wall = y === 0 || y === Hh - 1 || !open.has(`${Math.floor(x / 3)},${y / 3 - 1},h`);
        if (x === 0 && Math.floor(y / 3) === 4 && !onH) wall = false;              // the west way in
        if (y === Hh - 1 && Math.floor(x / 3) === 4 && !onV) wall = false;         // the south way in
        hedge[y * W + x] = wall ? 1 : 0;
      }
      for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) { if (!hedge[y * W + x]) continue; let n = 0; while (n < 8 && x + n < W && hedge[y * W + x + n]) n++; if (n >= 2) { for (let k = 0; k < n; k++) hedge[y * W + x + k] = 0; place('hedge', x0 + x, y0 + y, { rot: 0, len: n }, true); } }
      for (let x = 0; x < W; x++) for (let y = 0; y < Hh; y++) { if (!hedge[y * W + x]) continue; let n = 0; while (n < 8 && y + n < Hh && hedge[(y + n) * W + x]) n++; for (let k = 0; k < n; k++) hedge[(y + k) * W + x] = 0; place('hedge', x0 + x, y0 + y, { rot: 1, len: n }, true); }
      place('drStatue', x0 + 12, y0 + 13, SK({}), true);
      P(x0 + 14, y0 + 14, 2, 'post', 'Hedge Maze');
      place('drGallows', 98, 145, SK({}), true);                                    // and the garden gallows below it
    }
    // the Water Organ at the head of the canal; jets down its length, a gilded fountain in the round basin
    place('drOrgan', ax - 5, CANAL.y - 4, SK({}), true);
    for (let jy = CANAL.y + 2; jy < CANAL.y + CANAL.h - 1; jy += 3) if (Math.abs(jy - BASIN.cy) > 3) place('drJet', 70, jy, SK({}), true);
    place('drGiltGroup', 69, 147, SK({}), true);
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + 0.39; place('drJet', Math.round(BASIN.cx - 0.5 + Math.cos(a) * 4), Math.round(BASIN.cy - 0.5 + Math.sin(a) * 4), SK({}), true); }
    // a walk down each side, a verge of cypress, clipped box in pots, urns and statues between walk and water
    road(60, 128, 60, 162, 3); road(80, 128, 80, 162, 3);
    for (let vy = 137; vy <= 160; vy += 3) for (const vx of [63, 77]) place((vy - 137) % 6 ? 'drPotBall' : 'drCypress', vx, vy, SK({}));
    for (let vy = 138; vy <= 159; vy += 4) if (Math.abs(vy - BASIN.cy) > 7) for (const vx of [64, 76]) place(vy % 8 < 4 ? 'drFlowerUrn' : 'drStatue', vx, vy, SK({}));
    for (const [lx, ly] of [[58, 134], [82, 134], [58, 160], [82, 160], [64, 162], [76, 162]]) place('drLanternPier', lx, ly, SK({}));
    // east of the walks, beyond the maze: the water pavilion in its pond
    place('drTeaHouse', 107, 151, SK({}), true);
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; place(k % 2 ? 'drFlowerUrn' : 'drCypress', Math.round(POND.cx - 0.5 + Math.cos(a) * 7.5), Math.round(POND.cy - 0.5 + Math.sin(a) * 7.5), SK({})); }
    // the side fountains, the avenues of weeping figures and yew, the lamps
    place('drFountainS', 22, 150, SK({}), true);
    for (let ay = 112; ay < 170; ay += 6) for (const sx of [ax - 3, ax + 7]) if (ay < 130 || ay > 162) place('drStatue', sx, ay, SK({}));
    for (let ay = 110; ay < 170; ay += 8) for (const sx of [8, 124]) place('drTopiary', sx, ay, SK({}), true);
    for (const [lx, ly] of [[ax - 2, 166], [ax + 6, 166], [30, 112], [104, 112]]) place('drLamppost', lx, ly, SK({}));
    for (const [bx, by] of [[30, 142], [96, 142], [44, 164], [88, 164]]) place('drBench2', bx, by, SK({}), true);
    road(12, 110, 124, 110, 3); road(22, 144, 22, 162, 3); road(120, 110, 120, 162, 3); road(12, 162, 124, 162, 3);
    // the gatehouse across the south: the iron gates between two piers and two gate towers with their bronze beasts,
    // and from each tower a balustraded screen sweeping out and back to a domed pavilion
    place('drEstateGate', ax, 172, SK({ side: 1 }), true);
    for (const sg of [-1, 1]) {
      const e = sg < 0 ? ax : ax + 6;
      place('drGatePier', sg < 0 ? e - 2 : e, 171, SK({}), true);
      place('drScreenWall', sg < 0 ? e - 4 : e + 2, 172, SK({ len: 2 }), true);
      place('drGateTower', sg < 0 ? e - 9 : e + 4, 170, SK({}), true);
      const done = new Set(), sx0 = sg < 0 ? e - 10 : e + 9;
      // the sweep keeps its curve; each tile carries a pier and the wall run on to the next, so the screen is unbroken
      const sweep = [];
      for (let t = 0; t <= 80; t++) { const a = (t / 80) * Math.PI / 2, x = Math.round(sx0 + sg * 22 * Math.sin(a)), y = Math.round(172 - 9 * (1 - Math.cos(a))), key = x + ',' + y; if (done.has(key)) continue; done.add(key); sweep.push([x, y]); }
      sweep.forEach(([x, y], i) => { const [nx, ny] = sweep[i + 1] || [x + sg, y]; place('drScreenWall', x, y, SK({ len: 1, jx: nx - x, jy: ny - y }), true); });
      const pvx = sg < 0 ? e - 38 : e + 32;
      place('drPavilion', pvx, 160, SK({}), true);
      if (sg < 0) run0('ironFence', true, 163, 4, pvx + OX, [], 8, SK({})); else run0('ironFence', true, 163, pvx + OX + 6, S - 4, [], 8, SK({}));
    }
    P(ax + 2, 128, 2, 'post', 'Great Fountain');
    perk('Great Fountain', { mage: 'manor_waterMage', text: 'The great fountain: the Tide-Witch and her water elementals' });
    P(80, 140, 2, 'post', 'Water Organ');
    perk('Water Organ', { units: [['manor_muse', 2]], text: 'The water organ: its music calls the Lyric Muses' });
    P(25, 130, 2, 'post', 'Unicorn Terrace');
    perk('Unicorn Terrace', { supply: 10, units: [['manor_sentinel', 2]], text: 'The unicorn terrace: its stores, and the sentinels that stand among the statues' });
    perk('Hedge Maze', { supply: 10, text: 'The hedge maze: what the gardeners hid at its heart' });
    pet('manor_whitePeacock', [[44, 124], [88, 126], [60, 160]], 8); pet('manor_peacock', [[30, 150], [100, 150]], 8); pet0('manor_panther', [[24, 60]], 6); pet0('manor_silverFox', [[176, 56]], 6);
  }
  // the host's ground beyond the gate
  floor(DEPLOY.x, DEPLOY.y - 4, DEPLOY.w, DEPLOY.h + 4); road(70, 172, 70, 196, 5);
  P(70, 190, 0, 'hq', 'The drive');
  P(42, 186, 0, 'camp', 'West camp'); P(98, 186, 0, 'camp', 'East camp');
  }

  // ---- east of the garden, the orangery: a long glass house behind a colonnade, a domed pavilion at its head ----
  {
    const ox = 168, oy = 112;
    place('drPavilion', ox + 2, oy, SK({}), true);
    place('glassHouse', ox + 2, oy + 8, { len: 8, wid: 26 }, true);
    run('drColonnade', false, ox, oy + 8, oy + 34, [], 4, SK({}));
    place('drColBlock', ox - 1, oy + 35, SK({}), true);
    floor(ox - 5, oy + 6, 5, 32); road(160, 130, ox - 3, 130, 3);
    for (const ty of [oy + 10, oy + 18, oy + 26]) place('drTopiary', ox - 4, ty, SK({}), true);
    P(ox - 3, oy + 22, 2, 'post', 'Orangery');
    perk('Orangery', { supply: 10, units: [['manor_gardener', 3]], text: 'The orangery: the gardeners and their stores' });
  }

  // ---- the dead wood round it all ----
  {
    const KEEP = [[B2.ox - 3, HY - 3, 186, HD + 12], [AW.ox - 2, AW.oy - 2, 29, 28], [TW.ox + 21, TW.oy + 12, 25, 28], [29 + OX, 12, 76, 60], [9 + OX, 100, 118, 72], [160, 108, 36, 44], [DEPLOY.x + OX - 6, DEPLOY.y - 6, DEPLOY.w + 12, DEPLOY.h + 10]];
    const clear = (x, y) => KEEP.some(([kx, ky, kw, kh]) => x >= kx && y >= ky && x < kx + kw && y < ky + kh);
    const pathNear = (x, y) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (paths[(y + j) * S + x + i]) return true; return false; };
    for (let k = 0, n = 0; k < 40000 && n < 1800; k++) {
      const x = r.int(2, S - 3), y = r.int(2, S - 3);
      if (clear(x, y) || pathNear(x, y)) continue;
      if (place(r.chance(0.25) ? 'pine' : 'tree', x, y)) n++;
    }
    for (const [hx, hy] of [[8, 60], [192, 64], [20, 24], [180, 30]]) place('drGrave', hx, hy, SK({})); // lost graves in the wood
    P(24, 48, 2, 'post', 'The Dead Wood');
    folk('manor_hound', 'wood', [[20, 44], [28, 54], [18, 36]], 'manor_warHound');
    folk('manor_keeper', 'wood', [[26, 46]], 'manor_werewolf');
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
  return {
    name: `Draynor Manor: ${A.adj} assault on the ${D.adj.toLowerCase()} household`,
    mode: 'field', seed, site: 'manor', defender: defId, attacker: attId,
    scn: {
      size: S, shape: 'manorHouse', biome: 'gothic', terrainSeed: 1 + r.int(0, 9998),
      roads: encodeMask(paths), relief: { hills: 0, cliffs: 0 },
      structures: out.map((st) => {
        let type = st.type;
        if (type === 'tree' || type === 'pine') { const h = ((st.x * 73856093) ^ (st.y * 19349663)) >>> 0; const q = h % 20; type = q < 7 ? 'drGloomFir' : q < 12 ? 'drGloomOak' : q < 14 ? 'hauntedTree' : q < 16 ? 'graveThorn' : 'deadTree'; }
        return { style: 'kingdom', look: 'kingdom', ...st, type };
      }),
      sides, points, neutrals: { camps: [], lairs },
      manor: { deploy: { ...DEPLOY, x: DEPLOY.x + OX }, perks, residents, pets, map: 'manor', rooms, muster: { x: MX + 33, y: HY + 30 } },
      berths: [[], []], moored: [], deep: { ents: [] }, clearWater: true, gothic: true,
      style: defId, look: D.look || defId, maxTicks: site.maxTicks || 8000,
      transit: false,
    },
  };
}
