// The Carnival of Chaos: its bosses, its denizens and the carnival troops the armies can hire in the mode.
// (The engine side of the bosses is src/engine/bosses.js; the mode itself is src/engine/carnival.js.)
//
// Every unit here is built on an existing unit, the same way src/data/mercs.js builds the carnival
// mercenaries: [id, name, base unit, model, mods]. In mods, `k` scales the base unit's att/str/def/rng/mag
// and its equipment bonuses by sqrt(k) (as realms.js does); `hp` sets hit points outright (otherwise
// they are the base's times k); anything else overrides the base unit's fields.
//
// Models: each names a body of its own for wave 3 to sculpt (`body`); until then `alt` is a body that
// renders today (the carnival.js and plague* sculpts in src/render/bodies, or a plain humanoid/beast).
// The extra fields on a model (apron, cleaver, bell, cauldron...) are hints for that sculpting.

const MORBUS_SKIN = 0x8a9a5a;
const ALT = (body, look = {}) => ({ body, ...look });

// ---------- the bosses (one per zone, the finale has four) ----------
const BOSSES = [
  // 1. The Soggy Turnstiles: a barking brute who keeps the mite hordes in line
  ['carn_gutrot', 'Barker-Brute Gutrot', 'merc_sideshowBrute',
    { body: 'barkerBrute', skin: 0xa09a5a, cloth: 0x8a3026, cloth2: 0xb09038, megaphone: true, scale: 2.7,
      alt: ALT('sideshowBrute', { skin: 0x9aa66a, cloth: 0xb02a26, cloth2: 0xd8b84a, stripe: 0x3a6a8a, chain: true, scale: 1.9 }) },
    { armour: [55, 55, 50], k: 2.4, hp: 1300, size: 2, maxHit: 24, abilities: [{ type: 'aura', effect: 'inspire', radius: 20, every: 4 }, { type: 'cleave', radius: 1, mult: 0.6 }, { type: 'regen', amount: 4, every: 5 }, { type: 'siege', mult: 3 }] }],
  // 2. The Midway of Maladies: a fast assassin of medics and engineers
  ['carn_mucus', 'Madame Mucus', 'merc_plagueJester',
    { body: 'madameMucus', skin: 0xc0b890, cloth: 0x6a2a6a, cloth2: 0x3a8a6a, veil: true, scale: 1.8,
      alt: ALT('plagueJester', { cloth: 0x6a2a6a, cloth2: 0x3a8a6a, cloth3: 0xd8b84a, skin: 0xa8b870, bells: true, scale: 1.15 }) },
    { k: 2.2, hp: 850, move: 3, speed: 3, maxHit: 12, role: 'skirmisher', abilities: [{ type: 'poison', damage: 4, chance: 0.5 }, { type: 'charge', mult: 1.6 }, { type: 'regen', amount: 5, every: 5 }] }],
  // 3. The Tallow-Grease Food Court: a juggernaut kept alive by his cauldron-bearers
  ['carn_chef', 'Chef Boils-in-the-Bag', 'merc_sideshowBrute',
    { body: 'chefBoils', skin: 0xb8a050, apron: 0xb8ac88, hat: 0xc0b494, cleaver: true, scale: 2.75,
      alt: ALT('sideshowBrute', { skin: 0xb0a070, cloth: 0xe8e0c8, cloth2: 0xa04a2a, stripe: 0xf0ece0, scale: 2.4 }) },
    { armour: [60, 70, 60], k: 3, hp: 1800, size: 3, maxHit: 22, abilities: [{ type: 'cleave', radius: 1, mult: 0.4 }, { type: 'protect', style: 'melee', reduction: 0.2 }, { type: 'siege', mult: 3 }] }],
  // 4. The Freakshow Pavilions: a many-headed caster whose song turns heals to harm
  ['carn_choir', 'The Conjoined Choir', 'morbus_sorcerer',
    { body: 'conjoinedChoir', skin: 0xc8bc98, cloth: 0x4a2a5a, heads: 3, scale: 2.2,
      alt: ALT('mireSorcerer', { cloth: 0x4a2a5a, skin: 0xb8b088, snail: 0x9aa868, shell: 0x5a3a6a, scale: 1.6 }) },
    { k: 2.5, hp: 1300, range: 10, maxHit: 18, abilities: [{ type: 'splash', radius: 1.5, mult: 0.6 }, { type: 'poison', damage: 4, chance: 0.5 }] }],
  // 5. The Blight-Brewery: a brewmaster on a motorised still, spraying burning warp-ale
  ['carn_sloshbelly', 'Brewmaster Slosh-Belly', 'morbus_bileThrower',
    { body: 'sloshBelly', metal: 0xa86a3a, flesh: 0x9a9060, still: true, scale: 1.8,
      alt: ALT('mireCrab', { metal: 0xa86a3a, flesh: 0x9aa66a, scale: 1 }) },
    { armour: [55, 55, 50], k: 3, hp: 1400, size: 3, range: 9, speed: 8, maxHit: 20, abilities: [{ type: 'splash', radius: 1.5, mult: 0.6 }, { type: 'siege', mult: 5 }, { type: 'protect', style: 'ranged', reduction: 0.3 }] }],
  // 6. The Mud-Wrestle Amphitheatre: a duellist who hurls the front rank back into its own lines
  ['carn_pussknuckle', 'Champ Puss-Knuckle', 'morbus_bloatKing',
    { body: 'pussKnuckle', skin: 0xb89a4a, trunks: 0x9a2a24, belt: 0xb8983a, scale: 2.8,
      alt: ALT('bloatKing', { armor: 0xb02a26, skin: 0x9aa66a, scale: 1.7 }) },
    { armour: [60, 70, 60], k: 3.5, hp: 1300, size: 2, def: 95, maxHit: 26, bonus: { att: 120, str: 110, defMelee: 90, defRanged: 80, defMagic: 0 }, abilities: [{ type: 'cleave', radius: 1, mult: 0.5 }, { type: 'regen', amount: 3, every: 5 }] }],
  // 7. The Marionette Theatre: the flesh-weaver in the rafters, out of reach of the foot
  ['carn_stitchwright', 'Master Stitchwright', 'banshee',
    { body: 'stitchwright', skin: 0xa8a088, cloth: 0x3a2a1a, strings: true, scale: 2.15,
      alt: ALT('rotFly', { body2: 0x4a3a2a, wing: 0x7a5a36, rider: { body: 'humanoid', species: 'human', skin: MORBUS_SKIN, cloth: 0x3a2a1a, outfit: 'gothicHabit', weapon: 'staff' }, scale: 1.4 }) },
    { k: 2.5, hp: 700, range: 7, maxHit: 16, stamina: 1e9, abilities: [{ type: 'poison', damage: 4, chance: 0.5 }] }],
  // 8. The Petting Zoo: a vast mange-ridden matriarch who smashes walls and barricades
  ['carn_mamamange', 'Matriarch Mama-Mange', 'morbus_poxToad',
    { body: 'mamaMange', skin: 0x7a7048, mange: 0x5a5232, scale: 2.9,
      alt: ALT('poxToad', { skin: 0x7a6a4a, belly: 0xc8a070, scale: 2.6 }) },
    { armour: [60, 70, 60], k: 3.5, hp: 2000, size: 3, maxHit: 28, abilities: [{ type: 'siege', mult: 6 }, { type: 'stomp', every: 6, radius: 2, maxHit: 22 }, { type: 'regen', amount: 3, every: 5 }] }],
  // 9. The Wagon-Slum: the doctor shreds armour, the nurse heals and raises without end
  ['carn_sawbones', 'Doctor Sawbones', 'morbus_mouldLord',
    { body: 'docSawbones', skin: 0xa89a58, coat: 0xb0a484, saw: true, scale: 2.45,
      alt: ALT('mouldLord', { armor: 0xd8d0b8, trim: 0x8a2a2a, skin: MORBUS_SKIN, scale: 1.5 }) },
    { armour: [60, 70, 60], k: 2.2, hp: 1000, size: 2, def: 90, maxHit: 24, bonus: { att: 110, str: 100, defMelee: 80, defRanged: 70, defMagic: 0 }, abilities: [{ type: 'cleave', radius: 1, mult: 0.5 }, { type: 'poison', damage: 4, chance: 0.5 }] }],
  ['carn_gangrene', 'Nurse Gangrene', 'necromancer',
    { body: 'nurseGangrene', skin: 0xb8b498, cloth: 0x8a8a6a, cloth2: 0x5a7a3a, cap: true, scale: 2.0,
      alt: ALT('humanoid', { species: 'human', skin: 0x9aa86a, cloth: 0xe8e0c8, cloth2: 0x6a8a3a, outfit: 'priest', robe: true, weapon: 'staff', scale: 1.1 }) },
    { k: 1.6, hp: 650, range: 6, maxHit: 10, role: 'support', abilities: [{ type: 'heal', amount: 40, range: 7, charges: 1e9 }, { type: 'regen', amount: 3, every: 5 }] }],
  // 10. The Sump-Swamp Boardwalk: a captain fused to a shipwreck cannon
  ['carn_barnacle', 'Captain Barnacle-Bile', 'merc_cannonAct',
    { body: 'barnacleBile', wood: 0x4a3a2a, barrel: 0x3a4a4a, skin: 0x7a9a7a, barnacles: true, scale: 2.6,
      alt: ALT('jesterCannon', { wood: 0x4a3a2a, barrel: 0x3a4a4a, skin: 0x7a9a8a, scale: 1.8 }) },
    { armour: [55, 55, 50], k: 3, hp: 1400, size: 3, range: 12, speed: 9, maxHit: 22, abilities: [{ type: 'splash', radius: 2, mult: 0.6 }, { type: 'siege', mult: 4 }, { type: 'aura', effect: 'inspire', radius: 8, every: 4 }, { type: 'protect', style: 'ranged', reduction: 0.3 }] }],
  // 11. The Bell-Tower of Blight: a bell-ringing giant whose clapper knocks squads down the tiers
  ['carn_campanologist', 'The Campanologist of Decay', 'boneColossus',
    { body: 'campanologist', skin: 0x9a8a78, bronze: 0xa07a3a, clapper: true, scale: 1.9,
      alt: ALT('rotGrandsire', { skin: 0x7a8a4a, belly: 0xa07a3a, scale: 1.1 }) },
    { armour: [60, 70, 60], k: 1.8, hp: 1800, maxHit: 26, bonus: { att: 80, str: 100, defMelee: 90, defRanged: 90, defMagic: 20 }, abilities: [{ type: 'siege', mult: 4 }, { type: 'protect', style: 'ranged', reduction: 0.25 }] }],
  // 12. The Grand Moldering Big Top: the opening act, then the ringmaster, then the leechlord
  ['carn_giggles', 'Giggles the Bile-Piper', 'merc_plagueJester',
    { body: 'gigglesPiper', cloth: 0xa04030, cloth2: 0x5a3a7a, cloth3: 0xc0a040, skin: 0xb8a050, pipes: true, scale: 2.05,
      alt: ALT('plagueJester', { cloth: 0xc8402a, cloth2: 0x3a6a8a, cloth3: 0xd8b84a, skin: 0x9aa86a, bells: true, scale: 1.3 }) },
    { k: 2, hp: 800, move: 2, abilities: [{ type: 'aura', effect: 'frenzy', radius: 6, every: 4 }, { type: 'poison', damage: 4, chance: 0.5 }] }],
  ['carn_bobo', 'Bobo the Bloat-Clown', 'ogre',
    { body: 'boboClown', skin: 0xc8c0a0, rot: 0x9a8a70, nose: 0x8a2a2a, cloth: 0xa89040, stripe: 0x8a3228, scale: 3.0,
      alt: ALT('sideshowBrute', { skin: 0xe8d8c8, cloth: 0xd8b84a, cloth2: 0xc8202a, stripe: 0x3a6a8a, scale: 2.4 }) },
    { armour: [60, 70, 60], k: 2.5, hp: 1200, size: 3, maxHit: 20, abilities: [{ type: 'cleave', radius: 1, mult: 0.5 }, { type: 'poison', damage: 3, chance: 0.4 }] }],
  ['carn_morbidus', 'Ringmaster Morbidus', 'merc_ringmaster',
    { body: 'ringmasterMorbidus', skin: 0x9a8a80, coat: 0x7a1a24, hat: 0x1a1a1a, whip: true, scale: 2.35,
      alt: ALT('ringmaster', { skin: MORBUS_SKIN, coat: 0x7a1a24, hat: 0x1a1a1a, whip: true, scale: 1.8 }) },
    { armour: [60, 70, 60], k: 3, hp: 2400, size: 2, maxHit: 22, abilities: [{ type: 'aura', effect: 'inspire', radius: 10, every: 4 }, { type: 'cleave', radius: 1, mult: 0.6 }, { type: 'regen', amount: 4, every: 5 }, { type: 'protect', style: 'ranged', reduction: 0.25 }] }],
  ['carn_festerglut', 'Festerglut the Leechlord', 'morbus_grandsire',
    { body: 'festerglut', skin: 0x7a8a4a, belly: 0xb8a860, leeches: true, cauldron: true, scale: 2.5,
      alt: ALT('rotGrandsire', { skin: 0x6a7a3a, belly: 0xc8b870, scale: 1.3 }) },
    { armour: [65, 80, 70], k: 1.3, hp: 2500, def: 105, maxHit: 30, bonus: { att: 120, str: 130, defMelee: 80, defRanged: 70, defMagic: 60 }, abilities: [{ type: 'poison', damage: 5, chance: 0.5 }, { type: 'cleave', radius: 1, mult: 0.5 }, { type: 'aura', effect: 'miasma', radius: 3, dmg: 3, every: 4 }, { type: 'protect', style: 'ranged', reduction: 0.3 }] }],
];

// ---------- the carnival's denizens ----------
const DENIZENS = [
  ['carn_acrobat', 'Carnival Acrobat', 'harpy',
    { body: 'carnivalAcrobat', skin: 0xb08a9a, cloth: 0x8a3a6a, cloth2: 0xc0a040, silk: true, scale: 0.95, alt: ALT('plagueJester', { cloth: 0xc8402a, cloth2: 0xd8b84a, cloth3: 0x3a6a8a, skin: 0x9aa86a, scale: 0.95 }) },
    { k: 1.2, move: 3, role: 'skirmisher', stamina: 300, abilities: [{ type: 'charge', mult: 1.5 }] }],
  ['carn_rotHound', 'Rot-Hound', 'wolf',
    { body: 'rotHound', fur: 0x8a7470, sores: 0xa86a72, scale: 1.1, alt: ALT('quadruped', { kind: 'wolf', fur: 0x6a7a3a, scale: 1.1 }) },
    { k: 1.3, abilities: [{ type: 'poison', damage: 3, chance: 0.5 }, { type: 'charge', mult: 1.4 }] }],
  ['carn_gutBurster', 'Gut-Burster Spawn', 'morbus_forsaken',
    { body: 'gutBurster', skin: 0xc8a856, belly: 0xc8b870, scale: 1, alt: ALT('warpedForsaken', { skin: 0xa8a85a, scale: 1 }) },
    { k: 0.7, burst: { radius: 1.5, maxHit: 14 } }],
  ['carn_bogCrab', 'Bog-Crab', 'spider',
    { body: 'bogCrab', shell: 0x5a6a4a, claw: 0xa86a3a, scale: 0.9, alt: ALT('spider', { fur: 0x5a6a4a, scale: 0.9 }) },
    { k: 1.1, move: 2, speed: 4, role: 'skirmisher', abilities: [{ type: 'protect', style: 'melee', reduction: 0.25 }] }],
  ['carn_mawFish', 'Abyssal Maw-Fish', 'morbus_poxToad',
    { body: 'mawFish', skin: 0x2a4a4a, belly: 0x8a9a8a, lure: 0xb8e04a, scale: 1.6, alt: ALT('serpent', { scales: 0x2a4a4a, scale: 1.6 }) },
    { k: 1.5, abilities: [{ type: 'swallow', chance: 0.2 }] }],
  ['carn_leviathan', 'Swamp Leviathan', 'morbus_fenWyrm',
    { body: 'swampLeviathan', skin: 0x4a5a3a, belly: 0x9a9a6a, scale: 1.3, alt: ALT('fenWyrm', { skin: 0x4a5a3a, belly: 0x9a9a6a, scute: 0x6a6a4a, scale: 1.3 }) },
    { k: 1.4, hp: 900, size: 4, def: 80, maxHit: 40, bonus: { att: 100, str: 120, defMelee: 80, defRanged: 80, defMagic: 40 }, abilities: [{ type: 'siege', mult: 4 }, { type: 'stomp', every: 5, radius: 2, maxHit: 20 }] }],
  ['carn_dummy', "Ventriloquist's Dummy", 'militia',
    { body: 'ventDummy', wood: 0x9a7a50, cloth: 0x8a2a24, grin: true, scale: 0.75, alt: ALT('humanoid', { species: 'goblin', skin: 0xc8a070, cloth: 0xb02a26, outfit: 'peasant', weapon: 'club', scale: 0.75 }) },
    { k: 2, move: 2, role: 'skirmisher' }],
  ['carn_mite', 'Loose Mite', 'morbus_mites',
    { body: 'miteSwarm', skin: 0x8aa04a, scale: 0.85, alt: ALT('miteSwarm', { skin: 0x8aa04a, scale: 0.85 }) },
    { k: 0.7, abilities: [{ type: 'poison', damage: 2, chance: 0.35 }] }],
  ['carn_bogBeast', 'Bog-Beast', 'morbus_bogHound',
    { body: 'bogBeast', skin: 0xb4bc5c, spots: 0x5a3a3a, slime: true, scale: 1.9, alt: ALT('bogHound', { skin: 0xb4bc5c, spots: 0x5a3a3a, pod: 0xe8761c, scale: 1.9 }) },
    { k: 2.2, abilities: [{ type: 'poison', damage: 5, chance: 0.5 }, { type: 'charge', mult: 1.5 }, { type: 'regen', amount: 2, every: 5 }] }],
  ['carn_cauldronBearer', 'Cauldron-Bearer', 'morbus_thrall',
    { body: 'cauldronBearer', skin: 0xb0909a, cloth: 0x5a4a2a, cauldron: true, scale: 1, alt: ALT('feverThrall', { skin: 0x9c9868, cloth: 0x5a4a2a, scale: 1 }) },
    { k: 1.4, hp: 60, role: 'support', abilities: [] }],
  ['carn_choirWarden', 'Choir-Warden', 'morbus_festerGuard',
    { body: 'choirWarden', armor: 0x5a3a6a, scale: 1.1, alt: ALT('festerGuard', { armor: 0x5a3a6a, scale: 1.1 }) },
    { k: 1.6 }],
  ['carn_rotPatient', 'Stitched Patient', 'morbus_forsaken',
    { body: 'rotPatient', skin: 0xc8b8a8, stitches: true, scale: 1, alt: ALT('warpedForsaken', { skin: 0x9aa070, scale: 1 }) },
    { k: 0.9 }],
  ['carn_ringhand', 'Ringhand', 'merc_stiltWalker',
    { body: 'ringhand', cloth: 0x7a1a24, cloth2: 0xd8b84a, scale: 1.05, alt: ALT('stiltWalker', { skin: MORBUS_SKIN, cloth: 0x7a1a24, cloth2: 0xd8b84a, stilts: true, scale: 1.05 }) },
    { k: 1.2 }],
  ['carn_popDaemon', 'Pop-Up Plague-Daemon', 'crossbow',
    { body: 'popDaemon', skin: 0x7a8a4a, scale: 1, alt: ALT('rotTallyman', { skin: 0x7a8a4a, scale: 1 }) },
    { k: 1, abilities: [{ type: 'poison', damage: 2, chance: 0.4 }] }],
  ['carn_rotSpawn', 'Elite Rot-Spawn', 'morbus_rotSpawn',
    { body: 'rotSpawn', skin: 0x96a258, flesh: 0xa86a72, crown: 0x8a4a7a, scale: 1.5, alt: ALT('serpent', { scales: 0x9a8a6a, scale: 1.3 }) },
    { k: 1.3 }],
];

// ---------- carnival troops the armies hire in the mode ----------
const TROOPS = [
  // marksmen: role 'artillery', so they crew the carnival cannons and shooting-gallery turrets (support.js gunDuty)
  ['carn_blunderbuss', 'Carnival Blunderbuss Barker', 'crossbow',
    { body: 'blunderbussBarker', skin: 0xd9a77c, cloth: 0xb02a26, cloth2: 0xd8b84a, weapon: 'blunderbuss', hat: true,
      alt: ALT('humanoid', { species: 'human', skin: 0xd9a77c, cloth: 0xb02a26, cloth2: 0xd8b84a, outfit: 'arbalist', weapon: 'blunderbuss', helm: false }) },
    { k: 1.1, range: 6, speed: 6, role: 'artillery', carnTrade: 'marksman!', projectile: 'cannon', abilities: [{ type: 'splash', radius: 1, mult: 0.4 }] }],
  ['carn_harpoonGunner', 'Harpoon-Gunner', 'crossbow',
    { body: 'harpoonGunner', skin: 0xd9a77c, cloth: 0x3a6a8a, cloth2: 0xd8b84a, weapon: 'harpoon',
      alt: ALT('humanoid', { species: 'human', skin: 0xd9a77c, cloth: 0x3a6a8a, cloth2: 0xd8b84a, outfit: 'arbalist', weapon: 'crossbow', hood: true }) },
    { k: 1.2, range: 10, speed: 7, role: 'artillery', carnTrade: 'marksman!', projectile: 'bolt', bonus: { rngAtt: 60, rngStr: 55, defMelee: 40, defRanged: 40, defMagic: 0 } }],
  // a pike wall: braced against flankers, they plant sharpened tent-poles (src/engine/bosses.js poleWalls)
  ['carn_tentPole', 'Tent-Pole Pikeman', 'pikeman',
    { body: 'tentPolePike', skin: 0xd9a77c, cloth: 0xb02a26, cloth2: 0xf0ece0, weapon: 'pike',
      alt: ALT('humanoid', { species: 'human', skin: 0xd9a77c, cloth: 0xb02a26, cloth2: 0xf0ece0, outfit: 'manAtArms', weapon: 'pike', helm: true }) },
    { k: 1.15, poleWall: true, carnTrade: 'antiCav' }],
];

/** every carnival unit, built from the roster: { id: def } */
export function carnivalUnits(BASE) {
  const out = {};
  for (const [list, cat] of [[BOSSES, 'Carnival bosses'], [DENIZENS, 'Carnival'], [TROOPS, 'Carnival troops']]) {
    for (const [id, name, baseId, model, mods = {}] of list) {
      const b = BASE[baseId];
      if (!b) throw new Error(`carnivalUnits: ${id} is based on an unknown unit "${baseId}"`);
      const { k = 1, hp, armour, ...over } = mods, r = Math.sqrt(k);
      const u = { ...b, name, category: cat, model, carnival: true };
      delete u.id; delete u.trades; delete u.realm; delete u.merc;
      u.hp = Math.max(1, Math.round(hp ?? b.hp * k));
      for (const s of ['att', 'str', 'def', 'rng', 'mag']) if (b[s] > 1) u[s] = Math.max(1, Math.round(b[s] * r));
      u.bonus = Object.fromEntries(Object.entries(b.bonus || {}).map(([key, v]) => [key, Math.round(v * (v > 0 ? r : 1))]));
      u.abilities = (b.abilities || []).map((a) => ({ ...a }));
      Object.assign(u, over);
      // a boss is a big bag of hit points in middling armour: ordinary troops can wear it down, elites quickly
      if (armour) { u.def = armour[0]; u.bonus = { ...u.bonus, defMelee: armour[1], defRanged: armour[2] }; }
      if (list === BOSSES) u.boss = true;
      out[id] = u;
    }
  }
  return out;
}
/** ids by group, for tools and tests */
export const CARNIVAL_BOSS_UNITS = BOSSES.map((r) => r[0]);
export const CARNIVAL_DENIZENS = DENIZENS.map((r) => r[0]);
export const CARNIVAL_TROOPS = TROOPS.map((r) => r[0]);

// ---------- structures the bosses raise (registered in src/data/structures.js) ----------
// `kind` names the model wave 3 sculpts; `model` borrows one that renders today.
export const BOSS_STRUCTURES = {
  // Festerglut's perimeter vats: while any stands he brews plague for the carnival (bosses.js)
  festerVat: { name: 'Ingredient vat', w: 2, h: 2, blocksMove: true, cover: true, hp: 650, model: 'cbFesterVat', kind: 'festerVat', color: 0x6a8a3a, volatile: 2 },
  // a sharpened tent-pole planted by Tent-Pole Pikemen: its own side walks through, flankers must cut it down
  poleWall: { name: 'Sharpened tent-poles', w: 1, h: 1, door: true, cover: true, hp: 110, model: 'mercBanner', kind: 'poleWall', color: 0xb02a26 },
};
