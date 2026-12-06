import { readyLandmarks } from './realms.js';
import { BOSS_STRUCTURES } from './carnivalUnits.js';
import { MANOR_STRUCTURES } from './manor.js';
import { DRAYNOR_STRUCTURES } from './draynor.js';
import { TROUPE_STRUCTURES } from './carnivalTroupe.js';
// Placeable map objects. w/h in tiles. Flags drive the engine:
//  blocksMove: impassable        blocksLos: stops arrows/spells (losHeight: how tall, in levels)
//  cover: low obstacle, +35% defence vs shots crossing it
//  level: walkable top at this height (1 per 0.8 m step); units step at most
//         one level at a time unless the structure is a ladder
//  ladder: climbable from any level (watchtowers, bastions)
//  door: only its owner side may pass; enemies must break it
//  hp: can be destroyed; rubble gives cover. stretch: length set per piece (len)
export const STRUCTURES = {
  wall:        { name: 'Stone wall',   w: 4, h: 1, blocksMove: true, blocksLos: true, losHeight: 2, hp: 700, model: 'wall', color: 0x8a8a86 },
  wallLong:    { name: 'Long wall',    w: 8, h: 1, blocksMove: true, blocksLos: true, losHeight: 2, hp: 1200, model: 'wall', color: 0x8a8a86 },
  palisade:    { name: 'Palisade',     w: 4, h: 1, blocksMove: true, blocksLos: true, losHeight: 2, hp: 350, model: 'palisade', color: 0x7a5a36 },
  barricade:   { name: 'Barricade',    w: 3, h: 1, cover: true, hp: 200, model: 'barricade', color: 0x8b6b42 },
  sandbags:    { name: 'Sandbags',     w: 2, h: 1, cover: true, hp: 250, model: 'sandbags', color: 0xc8b48a },
  tower:       { name: 'Watchtower',   w: 2, h: 2, level: 2, ladder: true, hp: 350, model: 'tower', color: 0x9c7a4c },
  keep:        { name: 'Keep',         w: 5, h: 5, blocksMove: true, blocksLos: true, losHeight: 6, hp: 3000, model: 'keep', color: 0x9b9790 },
  house:       { name: 'House',        w: 3, h: 3, blocksMove: true, blocksLos: true, losHeight: 3, hp: 500, model: 'house', color: 0xe4d0a2 },
  hut:         { name: 'Hut',          w: 2, h: 2, blocksMove: true, blocksLos: true, losHeight: 2, hp: 250, model: 'hut', color: 0x8d6e4a },
  tent:        { name: 'Tent',         w: 2, h: 2, blocksMove: true, hp: 80, model: 'tent', color: 0xd8cfb5 },
  gate:        { name: 'Archway',      w: 4, h: 2, model: 'gate', color: 0x8a8a86 },
  tree:        { name: 'Tree',         w: 1, h: 1, blocksMove: true, blocksLos: true, losHeight: 3, model: 'tree', color: 0x3f7d3a },
  pine:        { name: 'Pine',         w: 1, h: 1, blocksMove: true, blocksLos: true, losHeight: 3, model: 'pine', color: 0x2e6b3a },
  rock:        { name: 'Boulder',      w: 2, h: 2, blocksMove: true, cover: true, model: 'rock', color: 0x7d7a73 },
  crates:      { name: 'Crates',       w: 1, h: 1, blocksMove: true, cover: true, hp: 60, model: 'crates', color: 0xa07a48 },
  statue:      { name: 'Statue',       w: 1, h: 1, blocksMove: true, blocksLos: true, losHeight: 3, hp: 300, model: 'statue', color: 0xb8b4aa },
  pillar:      { name: 'Pillar',       w: 1, h: 1, blocksMove: true, blocksLos: true, losHeight: 3, hp: 400, model: 'pillar', color: 0xcfc9bb },
  bridge:      { name: 'Raised deck',  w: 4, h: 2, level: 1, ladder: true, hp: 300, model: 'deck', color: 0x8b6b42 },
  bastion:     { name: 'Gun bastion',  w: 4, h: 4, level: 1, ladder: true, hp: 1500, model: 'bastion', color: 0x8f8a80 },

  // ---- Multi-level castle pieces ----
  dock:          { name: 'Dock',           w: 6, h: 2, level: 1, ladder: true, overWater: true, hp: 450, model: 'dock', color: 0x8b6b42 },
  zeppelinTower: { name: 'Zeppelin tower', w: 3, h: 3, blocksMove: true, blocksLos: true, losHeight: 6, hp: 1300, mooring: true, model: 'zeppelinTower', color: 0x8f8a80 },
  hangar:        { name: 'Hangar',         w: 5, h: 4, blocksMove: true, blocksLos: true, losHeight: 4, hp: 900, model: 'hangar', color: 0x7a6a52 },
  workshop:      { name: 'Workshop',       w: 3, h: 3, blocksMove: true, blocksLos: true, losHeight: 3, hp: 600, model: 'workshop', color: 0x9a7a52 },
  // ---- Civic buildings and districts ----
  marketHall:  { name: 'Market hall',     w: 4, h: 3, blocksMove: true, blocksLos: true, losHeight: 3, hp: 700, cargo: 4, model: 'marketHall', color: 0xc8955a },
  stall:       { name: 'Market stall',    w: 2, h: 1, blocksMove: true, cover: true, hp: 90, instanced: true, model: 'stall', color: 0xc24a3a },
  bank:        { name: 'Bank',            w: 3, h: 3, blocksMove: true, blocksLos: true, losHeight: 4, hp: 1400, model: 'bank', color: 0xb8b0a0 },
  inn:         { name: 'Inn',             w: 4, h: 3, blocksMove: true, blocksLos: true, losHeight: 4, hp: 650, heals: 1, model: 'inn', color: 0xe0c48e },
  garden:      { name: 'Garden',          w: 3, h: 3, cover: true, model: 'garden', color: 0x4f8a3f },
  fountain:    { name: 'Fountain',        w: 2, h: 2, blocksMove: true, cover: true, hp: 300, model: 'fountain', color: 0xb8b4aa },
  barracks:    { name: 'Barracks',        w: 5, h: 3, blocksMove: true, blocksLos: true, losHeight: 3, hp: 1100, model: 'barracks', color: 0x8a7a66 },
  temple:      { name: 'Temple',          w: 4, h: 5, blocksMove: true, blocksLos: true, losHeight: 6, hp: 1600, heals: 2, model: 'temple', color: 0xd8d0bc },
  shrine:      { name: 'Shrine',          w: 2, h: 2, blocksMove: true, blocksLos: true, losHeight: 3, hp: 350, heals: 1, model: 'shrine', color: 0xcfc9bb },
  alchemist:   { name: "Alchemist's lab", w: 3, h: 3, blocksMove: true, blocksLos: true, losHeight: 4, hp: 500, volatile: 3, model: 'alchemist', color: 0x6a5a8a },
  dockhouse:   { name: 'Dock house',      w: 4, h: 3, blocksMove: true, blocksLos: true, losHeight: 3, hp: 600, cargo: 6, model: 'dockhouse', color: 0x7a6248 },
  palace:      { name: 'Palace',          w: 7, h: 6, blocksMove: true, blocksLos: true, losHeight: 7, hp: 4000, model: 'palace', color: 0xe0d6b8 },
  graveyard:   { name: 'Graveyard',       w: 4, h: 4, cover: true, model: 'graveyard', color: 0x6a7a62 },
  // ---- Faction buildings ----
  scrapHut:     { name: 'Scrap hut',      w: 2, h: 2, blocksMove: true, blocksLos: true, losHeight: 2, hp: 220, model: 'scrapHut', color: 0x7a6a4a },
  warDrum:      { name: 'War drum',       w: 2, h: 2, blocksMove: true, cover: true, hp: 300, heals: 1, model: 'warDrum', color: 0x8a5a3a },
  brewery:      { name: 'Brewery',        w: 3, h: 3, blocksMove: true, blocksLos: true, losHeight: 3, hp: 450, volatile: 2, model: 'brewery', color: 0x6a8a4a },
  crypt:        { name: 'Crypt',          w: 3, h: 3, blocksMove: true, blocksLos: true, losHeight: 3, hp: 1200, model: 'crypt', color: 0x4a4a52 },
  boneSpire:    { name: 'Bone spire',     w: 2, h: 2, blocksMove: true, blocksLos: true, losHeight: 6, hp: 700, heals: 1, model: 'boneSpire', color: 0xd8d0b8 },
  charnel:      { name: 'Charnel house',  w: 3, h: 3, blocksMove: true, blocksLos: true, losHeight: 3, hp: 600, model: 'charnel', color: 0x5a5a4a },
  forge:        { name: 'Brimstone forge', w: 3, h: 3, blocksMove: true, blocksLos: true, losHeight: 5, hp: 1300, cargo: 4, model: 'forge', color: 0x3a2a2a },
  obelisk:      { name: 'Obelisk',        w: 1, h: 1, blocksMove: true, blocksLos: true, losHeight: 5, hp: 600, model: 'obelisk', color: 0x2a2228 },
  pitGate:      { name: 'Pit gate',       w: 3, h: 3, blocksMove: true, blocksLos: true, losHeight: 4, hp: 1500, volatile: 3, model: 'pitGate', color: 0x4a2020 },
  yurt:         { name: 'Hide yurt',      w: 3, h: 3, blocksMove: true, blocksLos: true, losHeight: 3, hp: 350, model: 'yurt', color: 0xa88a5a },
  totem:        { name: 'Totem',          w: 1, h: 1, blocksMove: true, blocksLos: true, losHeight: 4, hp: 300, heals: 1, model: 'totem', color: 0x8a5a3a },
  bonePit:      { name: 'Bone pit',       w: 3, h: 3, blocksMove: true, cover: true, hp: 500, cargo: 3, model: 'bonePit', color: 0xcfc4a8 },
  crystalSpire: { name: 'Crystal spire',  w: 2, h: 2, blocksMove: true, blocksLos: true, losHeight: 6, hp: 900, heals: 1, model: 'crystalSpire', color: 0x7ad0ff },
  monolith:     { name: 'Monolith',       w: 1, h: 1, blocksMove: true, blocksLos: true, losHeight: 4, hp: 800, model: 'monolith', color: 0x8a8a92 },
  stoneRing:    { name: 'Stone ring',     w: 3, h: 3, blocksMove: true, blocksLos: true, losHeight: 3, hp: 1000, volatile: 2, model: 'stoneRing', color: 0x9a9aa2 },
  nest:         { name: 'Dragon nest',    w: 3, h: 3, blocksMove: true, cover: true, hp: 700, model: 'nest', color: 0x4a3a2a },
  perch:        { name: 'Dragon perch',   w: 2, h: 2, blocksMove: true, blocksLos: true, losHeight: 6, hp: 1400, model: 'perch', color: 0x5a524a },
  hoard:        { name: 'Hoard cave',     w: 3, h: 3, blocksMove: true, blocksLos: true, losHeight: 3, hp: 1200, cargo: 5, model: 'hoard', color: 0xd8b04a },
  // ---- A city on levels ----
  // Terraces are walkable stone platforms; buildings placed on them stand at their height.
  terrace:     { name: 'Terrace',         w: 4, h: 4, stretch: true, stretch2: true, level: 1, hp: 3000, model: 'terrace', color: 0x9a958b },
  terraceHigh: { name: 'High terrace',    w: 4, h: 4, stretch: true, stretch2: true, level: 2, hp: 4000, model: 'terraceHigh', color: 0x938e84 },
  walkway:     { name: 'Elevated walkway', w: 4, h: 1, stretch: true, level: 2, ladder: true, span: true, hp: 260, model: 'walkway', color: 0x8b6b42 },
  stoneBridge: { name: 'Stone bridge',    w: 4, h: 2, stretch: true, level: 1, ladder: true, overWater: true, hp: 900, model: 'stoneBridge', color: 0x8f8a80 },
  viaduct:     { name: 'Rail viaduct',    w: 4, h: 1, stretch: true, level: 2, ladder: true, span: true, hp: 700, model: 'viaduct', color: 0x8a857c },
  cableTower:  { name: 'Cable car tower', w: 2, h: 2, blocksMove: true, blocksLos: true, losHeight: 5, hp: 600, cable: true, model: 'cableTower', color: 0x7a6248 },
  balloonMast:   { name: 'Balloon mast',   w: 2, h: 2, blocksMove: true, hp: 500, balloon: true, model: 'balloonMast', color: 0x7a6248 },
  railCar:       { name: 'Supply wagon',   w: 3, h: 1, blocksMove: true, cover: true, hp: 400, cargo: 8, model: 'railCar', color: 0x6b4a2e },
  rail:          { name: 'Rail track',     w: 4, h: 1, stretch: true, model: 'rail', color: 0x5a5148 },
  castleWall:  { name: 'Castle wall',  w: 4, h: 1, stretch: true, level: 2, hp: 1400, model: 'castleWall', color: 0x9a958b },
  castleTower: { name: 'Castle tower', w: 3, h: 3, level: 3, hp: 2200, model: 'castleTower', color: 0x938e84 },
  stairs:      { name: 'Stairs',       w: 2, h: 1, level: 1, hp: 400, model: 'stairs', color: 0x8a857c },
  castleGate:  { name: 'Castle gate',  w: 3, h: 1, door: true, blocksLos: true, losHeight: 2, hp: 900, model: 'castleGate', color: 0x6b4a2e },

  // ---- Crewed weapons ----
  // A weapon fires for whichever side has troops standing next to it and no
  // enemies there; kill the crew and step up to capture it.
  //  level/bonus: accuracy roll like a unit's ranged attack
  //  antiShip: damage multiplier against ships and landing craft
  //  antiAir: can shoot flying units
  //  indirect: lobs over walls (no line of sight needed), minRange: dead zone
  cannon:    { name: 'Cannon',        w: 1, h: 1, blocksMove: true, cover: true, model: 'cannon', color: 0x2e2e2e, hp: 150,
               weapon: { level: 60, bonus: 60, range: 12, maxHit: 28, speed: 8, splash: 1, antiShip: 1.0, siege: 2, shot: 'cannon' } },
  ballista:  { name: 'Ballista',      w: 1, h: 1, blocksMove: true, model: 'ballista', color: 0x7a5a36, hp: 100,
               weapon: { level: 70, bonus: 85, range: 14, maxHit: 36, speed: 7, splash: 0, antiShip: 0.7, antiAir: true, shot: 'bolt' } },
  mortar:    { name: 'Mortar',        w: 1, h: 1, blocksMove: true, model: 'mortar', color: 0x45464a, hp: 140,
               weapon: { level: 50, bonus: 40, range: 22, minRange: 5, maxHit: 24, speed: 12, splash: 2, antiShip: 0.8, indirect: true, siege: 3, shot: 'shell' } },
  battery:   { name: 'Shore battery', w: 2, h: 2, blocksMove: true, cover: true, model: 'battery', color: 0x8a8a86, hp: 400,
               weapon: { level: 70, bonus: 70, range: 20, maxHit: 45, speed: 10, splash: 1, antiShip: 1.8, prefersShips: true, siege: 2, shot: 'cannon' } },
  harpoon:   { name: 'Harpoon gun',   w: 1, h: 1, blocksMove: true, model: 'harpoon', color: 0x6b4a2e, hp: 120,
               weapon: { level: 65, bonus: 75, range: 15, maxHit: 30, speed: 7, splash: 0, antiShip: 1.4, prefersShips: true, antiAir: true, shot: 'bolt' } },

  // ---- The camp a held, fed rally point raises by itself (src/engine/supply.js) ----
  // `kind` names the model wave 2 sculpts for each; until then `model` borrows an existing one.
  campCommand:   { name: "Commander's tent", w: 2, h: 2, blocksMove: true, hp: 260, model: 'commandTent', kind: 'commandTent', camp: true, color: 0xb03a2e },
  campBarracks:  { name: 'Barracks tent',    w: 2, h: 2, blocksMove: true, hp: 200, model: 'barracksTent', kind: 'barracksTent', camp: true, color: 0x8a7a5a },
  campMess:      { name: 'Mess tent',        w: 2, h: 2, blocksMove: true, hp: 160, model: 'messTent', kind: 'messTent', camp: true, color: 0xc8a060 },
  campMedical:   { name: 'Medical tent',     w: 2, h: 2, blocksMove: true, hp: 180, heals: 1, model: 'medicalTent', kind: 'medicalTent', camp: true, color: 0xf0ece0 },
  campCarpenter: { name: "Carpenter's tent", w: 2, h: 2, blocksMove: true, hp: 200, model: 'carpenterTent', kind: 'carpenterTent', camp: true, color: 0x9a6a3a },
  campStables:   { name: 'Makeshift stables', w: 3, h: 2, blocksMove: true, hp: 220, model: 'stables', kind: 'stables', camp: true, color: 0x7a5a3a },
  // the rings of works a point throws round itself as it rises in tier (outpost, camp, fort, stronghold)
  ringPalisade:  { name: 'Ring palisade',    w: 4, h: 1, blocksMove: true, blocksLos: true, losHeight: 2, hp: 420, model: 'ringPalisade', kind: 'ringPalisade', color: 0x7a5a36 },
  ringSandbags:  { name: 'Ring breastwork',  w: 2, h: 1, cover: true, hp: 300, model: 'ringSandbags', kind: 'ringSandbags', color: 0xc8b48a },
  ringTower:     { name: 'Ring tower',       w: 2, h: 2, level: 2, ladder: true, hp: 480, model: 'ringWatchtower', kind: 'ringWatchtower', color: 0x9c7a4c },
  ringGate:      { name: 'Ring gate',        w: 4, h: 2, cover: true, hp: 600, model: 'ringGate', kind: 'ringGate', color: 0x7a5a36 },
  siegeYard:     { name: 'Siege yard',       w: 2, h: 2, model: 'siegeYard', kind: 'siegeYard', color: 0xa07a48 },
};
// ---- Neutrals: mercenary camps and beast lairs (src/data/mercs.js, src/engine/neutrals.js) ----
// `kind` names the model wave 2 sculpts for each; until then `model` borrows an existing one. They belong to
// nobody (no side), carry no cargo and heal no one: the camp's hoard is kept by the engine.
const NEUTRAL_STRUCTURES = {
  // the Morbus carnival
  carnivalHoard:   { name: 'Carnival strongbox',  w: 3, h: 3, blocksMove: true, blocksLos: true, losHeight: 3, hp: 2400, model: 'carnivalStrongbox', kind: 'carnivalStrongbox', color: 0x6a2a6a },
  cageWagon:       { name: 'Caged wagon',         w: 3, h: 1, blocksMove: true, cover: true, hp: 500, instanced: true, model: 'cageWagon', kind: 'cageWagon', color: 0x5a3a5a },
  carnivalBigTop:  { name: 'Big top',             w: 3, h: 3, blocksMove: true, blocksLos: true, losHeight: 4, hp: 500, model: 'bigTop', kind: 'bigTop', color: 0xb8742a },
  carnivalTent:    { name: 'Circus tent',         w: 2, h: 2, blocksMove: true, hp: 150, instanced: true, model: 'circusTent', kind: 'circusTent', color: 0x8a9a5a },
  sideshowBooth:   { name: 'Sideshow booth',      w: 2, h: 1, blocksMove: true, cover: true, hp: 120, instanced: true, model: 'sideshowBooth', kind: 'sideshowBooth', color: 0x6a2a6a },
  ticketBooth:     { name: 'Ticket booth',        w: 2, h: 1, blocksMove: true, cover: true, hp: 300, instanced: true, model: 'ticketBooth', kind: 'ticketBooth', tribute: true, color: 0xd8b84a },
  ferrisWheel:     { name: 'Wheel of wonders',    w: 2, h: 2, blocksMove: true, blocksLos: true, losHeight: 6, hp: 600, model: 'ferrisWheel', kind: 'ferrisWheel', color: 0x6a5a3a },
  strengthBell:    { name: 'Strength-test bell',  w: 1, h: 1, blocksMove: true, hp: 150, model: 'strengthBell', kind: 'strengthBell', color: 0xb07a2a },
  carnivalBalloon: { name: 'Carnival balloon',    w: 2, h: 2, blocksMove: true, hp: 300, model: 'hotAirBalloon', kind: 'hotAirBalloon', color: 0x4a7a3a },
  jesterCannon:    { name: 'Jester cannon',       w: 1, h: 1, blocksMove: true, cover: true, hp: 200, model: 'jesterCannon', kind: 'jesterCannon', color: 0x6a2a6a },
  // the other camps
  mercHoard:       { name: 'Mercenary hoard',     w: 3, h: 3, blocksMove: true, blocksLos: true, losHeight: 3, hp: 2200, model: 'mercHoard', kind: 'mercHoard', color: 0xd8b04a },
  mercStockade:    { name: 'Camp stockade',       w: 3, h: 1, blocksMove: true, blocksLos: true, losHeight: 2, hp: 350, model: 'mercStockade', kind: 'mercStockade', color: 0x7a5a36 },
  mercPavilion:    { name: 'Captain\'s pavilion', w: 3, h: 3, blocksMove: true, blocksLos: true, losHeight: 3, hp: 400, model: 'mercPavilion', kind: 'mercPavilion', color: 0xa88a5a },
  mercYurt:        { name: 'Camp hut',            w: 2, h: 2, blocksMove: true, blocksLos: true, losHeight: 2, hp: 250, model: 'mercYurt', kind: 'mercYurt', color: 0x8d6e4a },
  mercBanner:      { name: 'Company banner',      w: 1, h: 1, blocksMove: true, hp: 150, model: 'mercBanner', kind: 'mercBanner', color: 0x8a2a2a },
  mercTotem:       { name: 'Band totem',          w: 1, h: 1, blocksMove: true, blocksLos: true, losHeight: 4, hp: 300, model: 'mercTotem', kind: 'mercTotem', color: 0x8a5a3a },
  ballistaProp:    { name: 'Camp bolt-thrower',   w: 1, h: 1, blocksMove: true, hp: 120, model: 'campBallista', kind: 'campBallista', color: 0x7a5a36 },
  tributeTable:    { name: 'Pay table',           w: 2, h: 1, blocksMove: true, cover: true, hp: 200, model: 'tributeTable', kind: 'tributeTable', tribute: true, color: 0xd8b04a },
  // a beast lair and its leavings
  beastLair:       { name: 'Beast lair',          w: 3, h: 3, blocksMove: true, blocksLos: true, losHeight: 3, hp: 1800, model: 'beastLair', kind: 'beastLair', color: 0x5a4a3a },
  lairBones:       { name: 'Gnawed bones',        w: 2, h: 2, cover: true, model: 'lairBones', kind: 'lairBones', color: 0xcfc4a8 },
};
// ---- The Carnival of Chaos map (src/data/carnival.js, src/engine/carnival.js) ----
// Every piece has its own `kind` for the model wave to sculpt; until then `model` borrows an existing one.
// Rides, booths and mini-game nodes carry no side; the runtime finds the ones that belong to an item by `s.item`.
const CARNIVAL_STRUCTURES = {
  // the zone boundaries: painted hoardings and the big top's canvas, with no hit points (the doors are the way through)
  carnHoarding:      { name: 'Painted hoarding',     w: 4, h: 1, blocksMove: true, blocksLos: true, losHeight: 2, instanced: true, model: 'cbHoarding', kind: 'carnHoarding', color: 0x8a3a5a },
  carnHoardingShort: { name: 'Painted hoarding',     w: 2, h: 1, blocksMove: true, blocksLos: true, losHeight: 2, instanced: true, model: 'cbHoarding', kind: 'carnHoardingShort', color: 0x8a3a5a },
  carnPost:          { name: 'Hoarding post',        w: 1, h: 1, blocksMove: true, instanced: true, model: 'cbHoardPost', kind: 'carnPost', color: 0x6a2a4a },
  bigTopCanvas:      { name: 'Big top canvas',       w: 4, h: 1, blocksMove: true, blocksLos: true, losHeight: 4, instanced: true, model: 'cbCanvasWall', kind: 'bigTopCanvas', color: 0xb8742a },
  bigTopCanvasShort: { name: 'Big top canvas',       w: 2, h: 1, blocksMove: true, blocksLos: true, losHeight: 4, instanced: true, model: 'cbCanvasWall', kind: 'bigTopCanvasShort', color: 0xb8742a },
  // levels: the amphitheatre rim and the bell tower's tiers reuse terrace/terraceHigh; the top tier is new
  bellTier:          { name: 'Bell-tower top tier',  w: 4, h: 4, stretch: true, stretch2: true, level: 3, model: 'terraceHigh', kind: 'bellTier', color: 0x7a7a6a },
  bellRail:          { name: 'Tier rail',            w: 4, h: 1, blocksMove: true, cover: true, instanced: true, model: 'barricade', kind: 'bellRail', color: 0x5a4a3a },
  bellRailShort:     { name: 'Tier rail',            w: 2, h: 1, blocksMove: true, cover: true, instanced: true, model: 'barricade', kind: 'bellRailShort', color: 0x5a4a3a },
  bellRailPost:      { name: 'Tier rail post',       w: 1, h: 1, blocksMove: true, cover: true, instanced: true, model: 'pillar', kind: 'bellRailPost', color: 0x5a4a3a },
  bellTowerKeep:     { name: 'Bell-Tower of Blight', w: 6, h: 6, blocksMove: true, blocksLos: true, losHeight: 9, model: 'keep', kind: 'bellTowerKeep', color: 0x6a6a5a },
  theatreStage:      { name: 'Marionette stage',     w: 4, h: 4, stretch: true, stretch2: true, level: 1, model: 'terrace', kind: 'marionetteStage', color: 0x6a3a2a },
  // over the water: piers (single file), decks, the wreck
  carnPier:          { name: 'Boardwalk pier',       w: 4, h: 1, stretch: true, level: 1, ladder: true, overWater: true, hp: 420, model: 'ridePier', kind: 'boardwalkPier', color: 0x6b5a3a },
  boardwalkDeck:     { name: 'Boardwalk deck',       w: 4, h: 4, stretch: true, stretch2: true, level: 1, ladder: true, overWater: true, hp: 1400, model: 'rideDeck', kind: 'boardwalkDeck', color: 0x6b5a3a },
  shipwreck:         { name: 'Shipwreck',            w: 8, h: 3, blocksMove: true, blocksLos: true, losHeight: 3, overWater: true, model: 'dockhouse', kind: 'shipwreck', color: 0x4a3a2a },
  pendulumFrame:     { name: 'Pendulum frame',       w: 1, h: 1, blocksMove: true, overWater: true, model: 'ridePendulumFrame', kind: 'pendulumFrame', color: 0x5a4a3a },
  // rides
  teacupRide:        { name: 'Teacup Trough',        w: 4, h: 4, blocksMove: true, cover: true, model: 'rideTeacup', kind: 'teacupRide', color: 0xc87ab0 },
  turnstileGate:     { name: 'Turnstile Turnpike',   w: 6, h: 1, cover: true, model: 'rideTurnstile', kind: 'turnstileGate', color: 0x8a6a2a },
  bumperRail:        { name: 'Bumper-tub rail',      w: 3, h: 1, cover: true, model: 'rideBumperRail', kind: 'bumperRail', color: 0xd8b84a },
  maggotCarousel:    { name: 'Merry-Go-Maggot',      w: 3, h: 3, blocksMove: true, blocksLos: true, losHeight: 3, model: 'rideMaggotGoRound', kind: 'merryGoMaggot', color: 0xb8742a },
  scramblerRide:     { name: 'Scrambler of Scabs',   w: 3, h: 3, blocksMove: true, cover: true, model: 'rideScrambler', kind: 'scramblerRide', color: 0x9a5a7a },
  tiltAWhirl:        { name: 'Stomach-Churner Tilt-a-Whirl', w: 3, h: 3, blocksMove: true, cover: true, model: 'rideTiltAWhirl', kind: 'tiltAWhirl', color: 0xb85a3a },
  gravyChute:        { name: 'Gravy-Boat Flume chute', w: 2, h: 2, blocksMove: true, cover: true, model: 'rideGravyChute', kind: 'gravyChute', color: 0x8a6a3a },
  mirrorHall:        { name: 'Hall of Distorted Mirrors', w: 4, h: 4, stretch: true, stretch2: true, blocksLos: true, losHeight: 4, model: 'rideMirrorHall', kind: 'mirrorHall', color: 0x9ab0c0 },
  rapidsWeir:        { name: 'Barrel-Roll Rapids weir', w: 3, h: 1, cover: true, model: 'rideRapidsWeir', kind: 'rapidsWeir', color: 0x6a4a2a },
  yeastCentrifuge:   { name: 'Yeast-Vat Centrifuge', w: 2, h: 2, blocksMove: true, cover: true, model: 'rideYeastVat', kind: 'yeastCentrifuge', color: 0x8a8a3a },
  coasterStation:    { name: 'Whip-Worm Rollercoaster station', w: 2, h: 1, cover: true, model: 'rideCoasterStation', kind: 'coasterStation', color: 0x8a3a3a },
  boneGrinder:       { name: 'Bone-Grinder Rotor',   w: 2, h: 2, blocksMove: true, model: 'rideBoneGrinder', kind: 'boneGrinder', color: 0xcfc4a8 },
  tunnelMouth:       { name: 'Tunnel of Lumps',      w: 3, h: 2, cover: true, model: 'rideTunnelMouth', kind: 'tunnelOfLumps', color: 0x5a3a4a },
  gondolaPylon:      { name: 'Gallery Gondola pylon', w: 2, h: 2, blocksMove: true, blocksLos: true, losHeight: 5, model: 'rideGondolaPylon', kind: 'galleryGondolaPylon', color: 0x7a6248 },
  flyGondolaPylon:   { name: 'Rot-Fly Gondola pylon', w: 2, h: 2, blocksMove: true, blocksLos: true, losHeight: 5, model: 'rideFlyPylon', kind: 'flyGondolaPylon', color: 0x6a7a48 },
  centipedeBurrow:   { name: 'Centipede Express burrow', w: 2, h: 2, cover: true, model: 'rideCentipedeBurrow', kind: 'centipedeBurrow', color: 0x6a5a3a },
  carnFerrisWheel:   { name: 'Ferris Wheel of Fortune', w: 3, h: 3, blocksMove: true, blocksLos: true, losHeight: 7, model: 'rideWheelOfFortune', kind: 'wheelOfFortune', color: 0x6a5a3a },
  dropTower:         { name: 'Drop-Tower of Despair', w: 2, h: 2, blocksMove: true, blocksLos: true, losHeight: 7, model: 'rideDropTower', kind: 'dropTower', color: 0x7a6a5a },
  humanCannon:       { name: 'Human Cannonball Mortar', w: 2, h: 2, blocksMove: true, cover: true, model: 'rideCannonMortar', kind: 'humanCannonball', color: 0x6a2a6a },
  trapezeRig:        { name: 'Trapeze-Wheel rig',    w: 1, h: 1, blocksMove: true, model: 'rideTrapezeRig', kind: 'trapezeRig', color: 0xb8742a },
  ringKerb:          { name: 'Ring kerb',            w: 1, h: 1, cover: true, instanced: true, model: 'sandbags', kind: 'ringKerb', color: 0xd8c8a0 },
  // mini-game nodes and booths
  misfortuneWheel:   { name: 'Wheel of Misfortune',  w: 2, h: 2, blocksMove: true, blocksLos: true, losHeight: 5, model: 'cbMisfortuneWheel', kind: 'misfortuneWheel', color: 0xb02a26 },
  bloatedToadPen:    { name: 'Bloated Toad pen',     w: 3, h: 2, blocksMove: true, cover: true, hp: 260, model: 'cbToadScale', kind: 'bloatedToadPen', color: 0x6a7a3a },
  galleryBooth:      { name: 'Gallery of the Damned', w: 4, h: 2, blocksMove: true, blocksLos: true, losHeight: 3, hp: 900, model: 'cbGalleryBooth', kind: 'galleryBooth', color: 0x6a2a6a },
  galleryConveyor:   { name: 'Gallery conveyor',     w: 4, h: 1, stretch: true, cover: true, model: 'cbGalleryConveyor', kind: 'galleryConveyor', color: 0x5a5148 },
  galleryTurret:     { name: 'Gallery turret',       w: 1, h: 1, blocksMove: true, cover: true, hp: 160, model: 'cbGalleryTurret', kind: 'galleryTurret', color: 0x6a2a6a,
                       weapon: { level: 62, bonus: 70, range: 16, maxHit: 26, speed: 6, splash: 0, antiShip: 0.5, shot: 'bolt' } },
  dunkTank:          { name: 'Dunk the Witch-Finder', w: 2, h: 2, blocksMove: true, cover: true, hp: 320, model: 'cbDunkTank', kind: 'dunkTank', color: 0x4a6a8a },
  mysteryMeatStall:  { name: 'Mystery-meat stall',   w: 2, h: 1, blocksMove: true, cover: true, hp: 140, model: 'cbMysteryMeat', kind: 'mysteryMeatStall', color: 0xa04a3a },
  carnFoodStall:     { name: 'Food stall',           w: 2, h: 1, blocksMove: true, cover: true, hp: 120, model: 'cbFoodStall', kind: 'foodStall', color: 0xc87a3a },
  boilingVat:        { name: 'Boiling vat',          w: 2, h: 2, blocksMove: true, cover: true, hp: 500, model: 'cbLassoVat', kind: 'boilingVat', color: 0x8a5a2a },
  copperStill:       { name: 'Pox-Schnapps still',   w: 3, h: 3, blocksMove: true, blocksLos: true, losHeight: 3, hp: 900, model: 'cbCopperStill', kind: 'copperStill', color: 0xb8743a },
  aleTaps:           { name: 'Brewery taps',         w: 2, h: 1, blocksMove: true, cover: true, hp: 300, model: 'cbAleTaps', kind: 'aleTaps', color: 0x7a5a2a },
  bileKegStack:      { name: 'Bile-Keg stack',       w: 1, h: 1, blocksMove: true, cover: true, hp: 120, instanced: true, model: 'cbBileKegs', kind: 'bileKegStack', color: 0x6a8a3a },
  riggingAnchor:     { name: 'Rigging anchor',       w: 1, h: 1, blocksMove: true, hp: 150, model: 'cbRiggingAnchor', kind: 'riggingAnchor', color: 0xd8c8a0 },
  penFence:          { name: 'Pen fence',            w: 2, h: 1, cover: true, instanced: true, model: 'cbPenFence', kind: 'penFence', color: 0x7a5a36 },
  stageControls:     { name: 'Stage controls',       w: 2, h: 1, blocksMove: true, cover: true, hp: 300, model: 'cbStageControls', kind: 'stageControls', color: 0x6a3a2a },
  dummyBox:          { name: "Ventriloquist's box",  w: 2, h: 1, blocksMove: true, cover: true, hp: 200, model: 'cbDummyBox', kind: 'dummyBox', color: 0x8a6a4a },
  theatreBench:      { name: 'Theatre bench',        w: 4, h: 1, cover: true, instanced: true, model: 'cbTheatreBench', kind: 'theatreBench', color: 0x6a4a2a },
  feedTrough:        { name: 'Feeding trough',       w: 2, h: 1, blocksMove: true, cover: true, hp: 200, model: 'cbFeedTrough', kind: 'feedTrough', color: 0x7a5a36 },
  plagueToadPen:     { name: 'Plague-Toad pen',      w: 3, h: 2, blocksMove: true, cover: true, hp: 260, model: 'cbPlagueToadPen', kind: 'plagueToadPen', color: 0x6a7a3a },
  apothecaryWagon:   { name: "Apothecary's wagon",   w: 3, h: 1, blocksMove: true, cover: true, hp: 380, model: 'cbLeechWagon', kind: 'apothecaryWagon', color: 0x5a6a5a },
  candiedGrubStall:  { name: 'Candied grub stall',   w: 2, h: 1, blocksMove: true, cover: true, hp: 140, model: 'cbCandiedGrubs', kind: 'candiedGrubStall', color: 0xd8984a },
  goldfishBowl:      { name: 'Goldfish bowl',        w: 2, h: 2, blocksMove: true, cover: true, hp: 420, model: 'cbGoldfishBowl', kind: 'goldfishBowl', color: 0x7ab0c8 },
  zoltanTent:        { name: "Zoltan's Moldering Tent", w: 3, h: 3, blocksMove: true, blocksLos: true, losHeight: 3, hp: 600, model: 'cbZoltanTent', kind: 'zoltanTent', color: 0x5a2a6a },
  freakPavilion:     { name: 'Freakshow pavilion',   w: 3, h: 3, blocksMove: true, blocksLos: true, losHeight: 3, hp: 500, instanced: true, model: 'cbFreakPavilion', kind: 'freakPavilion', color: 0x7a4a6a },
  poxStriker:        { name: 'Pox-Striker',          w: 1, h: 1, blocksMove: true, hp: 300, model: 'cbPoxStriker', kind: 'poxStriker', color: 0xb07a2a },
  silkRafter:        { name: 'Silk rafter',          w: 1, h: 1, blocksMove: true, model: 'cbSilkRafter', kind: 'silkRafter', color: 0xd8d0c0 },
  soupCauldron:      { name: 'Soup cauldron',        w: 2, h: 2, blocksMove: true, cover: true, model: 'bonePit', kind: 'soupCauldron', color: 0x5a6a3a },
  popcornStand:      { name: 'Popcorn-Lung stand',   w: 2, h: 1, blocksMove: true, cover: true, hp: 160, model: 'cbPopcornStand', kind: 'popcornStand', color: 0xe8d070 },
  catchNet:          { name: 'Cannon-catch net',     w: 3, h: 2, cover: true, model: 'cbCatchNet', kind: 'catchNet', color: 0xc8b48a },
  carnSupplyWagon:   { name: 'Carnival supply wagon', w: 3, h: 1, blocksMove: true, cover: true, hp: 400, cargo: 8, model: 'railCar', kind: 'carnSupplyWagon', color: 0x6b4a2e },
  // the engineers' field works in this mode (command.js finishBuild swaps them in); `as` names the work they stand in
  // for, so the engine's checks for towers, tents and guns still find them. Footprints match the originals.
  boneHeap:          { name: 'Bone barricade',       w: 2, h: 1, cover: true, hp: 250, model: 'cbBoneHeap', kind: 'boneHeap', as: 'sandbags', color: 0xd8d0b8 },
  boneBarricade:     { name: 'Bone barricade',       w: 3, h: 1, cover: true, hp: 200, model: 'cbBoneBarricade', kind: 'boneBarricade', as: 'barricade', color: 0xd8d0b8 },
  bonePalisade:      { name: 'Bone palisade',        w: 4, h: 1, blocksMove: true, blocksLos: true, losHeight: 2, hp: 350, model: 'cbBonePalisade', kind: 'bonePalisade', as: 'palisade', color: 0xcfc4a8 },
  ricketyTower:      { name: 'Rickety watchtower',   w: 2, h: 2, level: 2, ladder: true, hp: 300, model: 'cbRicketyTower', kind: 'ricketyWatchtower', as: 'tower', color: 0x8a6a3a },
  greaseTent:        { name: 'Grease-tent',          w: 2, h: 2, blocksMove: true, hp: 80, heals: 1, model: 'cbGreaseTent', kind: 'greaseTent', as: 'tent', color: 0xc8b070 },
  pusMortar:         { name: 'Pus-mortar',           w: 1, h: 1, blocksMove: true, model: 'cbPusMortar', kind: 'pusMortar', as: 'mortar', color: 0x6a8a3a, hp: 140,
                       weapon: { level: 50, bonus: 40, range: 22, minRange: 5, maxHit: 24, speed: 12, splash: 2, antiShip: 0.8, indirect: true, siege: 3, shot: 'shell' } },
  harpoonGun:        { name: 'Harpoon gun',          w: 1, h: 1, blocksMove: true, overWater: true, model: 'cbHarpoonGun', kind: 'carnHarpoonGun', as: 'harpoon', color: 0x6b4a2e, hp: 120,
                       weapon: { level: 65, bonus: 75, range: 15, maxHit: 30, speed: 7, splash: 0, antiShip: 1.4, antiAir: true, shot: 'bolt' } },
  harpoonBolter:     { name: 'Harpoon bolter',       w: 1, h: 1, blocksMove: true, model: 'cbHarpoonBolter', kind: 'harpoonBolter', as: 'ballista', color: 0x7a5a36, hp: 100,
                       weapon: { level: 70, bonus: 85, range: 14, maxHit: 36, speed: 7, splash: 0, antiShip: 0.7, antiAir: true, shot: 'bolt' } },
  barkerCannon:      { name: 'Carnival cannon',      w: 1, h: 1, blocksMove: true, cover: true, model: 'cbBarkerCannon', kind: 'barkerCannon', as: 'cannon', color: 0x6a2a6a, hp: 150,
                       weapon: { level: 60, bonus: 60, range: 12, maxHit: 28, speed: 8, splash: 1, antiShip: 1.0, siege: 2, shot: 'cannon' } },
};
Object.assign(STRUCTURES, NEUTRAL_STRUCTURES);
Object.assign(STRUCTURES, CARNIVAL_STRUCTURES);
Object.assign(STRUCTURES, BOSS_STRUCTURES); // Carnival of Chaos: Festerglut's vats, tent-pole walls (carnivalUnits.js)
Object.assign(STRUCTURES, TROUPE_STRUCTURES); // Carnival of Chaos: rides, attractions, food stalls and set dressing (carnivalTroupe.js)
Object.assign(STRUCTURES, MANOR_STRUCTURES); // Draynor Manor: hedges, galleries, tiers, piers, glass (manor.js)
Object.assign(STRUCTURES, DRAYNOR_STRUCTURES); // the Main House: its walls, floors, roofs and furniture (draynor.js)
Object.assign(STRUCTURES, readyLandmarks()); // the realms' landmark buildings (see realms.js)
for (const [id, d] of Object.entries(STRUCTURES)) d.id = id;
// Buildings at the scale of the people on the field: a soldier stands about a tile tall, so a cottage, an inn, a
// barracks or a temple is drawn and laid out half again as big (and more) as it used to be. w0/h0 keep the size the
// model was made for; the view scales the model up to the footprint (landView makeStruct). The hand-laid maps
// (Draynor and the Carnival) keep their rooms as they were drawn.
export const BUILD_K = 1.6;
const HANDLAID = new Set([...Object.keys(CARNIVAL_STRUCTURES), ...Object.keys(BOSS_STRUCTURES), ...Object.keys(TROUPE_STRUCTURES), ...Object.keys(MANOR_STRUCTURES), ...Object.keys(DRAYNOR_STRUCTURES)]);
const NOT_A_BUILDING = /wall|Wall|gate|Gate|fence|Fence|palisade|Palisade|hedge|Hedge|rail|Rail|barricade|Barricade|sandbag|crates|rock|Rock|statue|Statue|fountain|Fountain|drum|Drum|pit|Pit|ring|Ring|nest|perch|hoard|Hoard|balloon|Balloon|wheel|Wheel|idol|Idol|altar|Altar|herdstone|monolith|Monolith|sphinx|Sphinx|mirror|Mirror|lantern|Lantern|siegeYard|bones|Bones/;
for (const [id, d] of Object.entries(STRUCTURES)) {
  if (HANDLAID.has(id) || !d.blocksMove || d.stretch || d.stretch2 || d.level || d.weapon || d.door || (d.w || 1) < 2 || (d.h || 1) < 2 || NOT_A_BUILDING.test(id)) continue;
  d.w0 = d.w; d.h0 = d.h;
  d.w = Math.round(d.w * BUILD_K); d.h = Math.round(d.h * BUILD_K);
  if (d.hp) d.hp = Math.round(d.hp * BUILD_K);
  if (d.losHeight) d.losHeight = Math.round(d.losHeight * 1.4);
}
// Everything that stands on the field can be broken: a def without its own strength gets one from what it
// is made of and how big it is. Ground that units stand on (tiers, piers, stages, floors, mosaics, wards) and
// set pieces that are part of the land (waterfalls, vents, lifts) stay whole.
const KEEP = /^(tier|pier|bedrock|ironWalk|bellTier|theatreStage|mosaic|runeWard|containCircle|waterfall|steamVent|brassElevator|rail$|sundial|garden|graveyard)/;
const NATURE = { tree: 90, pine: 80, hauntedTree: 120, deadTree: 60, graveThorn: 40, rock: 400 };
for (const [id, d] of Object.entries(STRUCTURES)) {
  if (d.hp || d.level || d.floor || d.walkOn || d.weapon || KEEP.test(id)) continue;
  const area = (d.w || 1) * (d.h || 1);
  d.hp = NATURE[id] ?? Math.round(Math.min(1500, (d.blocksMove ? 80 : 45) * Math.sqrt(area) * (/keep|wreck|Tower|Dome|House/.test(id) ? 3 : 1)));
  d.prop = true; // broke by blasts and by anyone cutting a way through; nobody sets out to tear it down
}
export const isWeapon = (type) => !!STRUCTURES[type]?.weapon;
