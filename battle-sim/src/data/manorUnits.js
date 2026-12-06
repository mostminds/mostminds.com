// Draynor Manor's own people, beasts, wizards and demons (src/data/manor.js places them, src/engine/manor.js
// drives them). Each is built on an existing unit's stat block, like the mercenaries: [id, name, base, model, mods].
//   k        strength relative to the base (hit points scale by k, levels and bonuses by its square root)
//   lore     a wizard's lore of magic: the engine gives it that lore's spells and summons (engine/manor.js)
// This module imports nothing.
const H = (o) => ({ body: 'humanoid', ...o });
const Q = (kind, fur, scale = 1, x = {}) => ({ body: 'quadruped', kind, fur, scale, ...x });
const E = (glow, x = {}) => ({ body: 'elemental', glow, ...x });
const PALE = 0xcfc8c0, ASH = 0x8a8f8a;

const ROSTER = [
  // ---- the household ----
  ['manor_servant', 'Manor Servant', 'militia', H({ outfit: 'peasant', skin: PALE, cloth: 0x1c1c22, weapon: 'club' }), { k: 1.3 }],
  ['manor_cook', 'Kitchen Hand', 'engineer', H({ outfit: 'peasant', skin: PALE, cloth: 0xd8d4c8, weapon: 'hammer' }), { k: 1.1 }],
  ['manor_gardener', 'Gravedigger-Gardener', 'militia', H({ outfit: 'peasant', skin: PALE, cloth: 0x2a3a26, weapon: 'spear', hood: true }), { k: 1.5 }],
  ['manor_keeper', 'Hounds Keeper', 'footman', H({ outfit: 'ranger', skin: PALE, cloth: 0x3a2a22, weapon: 'spear', hood: true }), {}],
  ['manor_hound', 'Kennel Hound', 'wolf', Q('hound', 0x3a3028, 0.9), { k: 0.7 }],
  ['manor_concubine', 'Concubine', 'militia', H({ outfit: 'silkRobe', female: true, skin: 0xe0c8c0, cloth: 0x7a1a3a, weapon: 'dagger', bare: true }), { k: 0.8 }],
  // ---- what they become ----
  ['manor_werewolf', 'Werewolf', 'hellknight', H({ species: 'tiger', outfit: 'loincloth', skin: 0x3c3a3a, cloth: 0x2a2018, weapon: 'claws', scale: 1.3, bare: true }), { k: 1.1, move: 2, abilities: [{ type: 'regen', amount: 3, every: 4 }, { type: 'enrage', threshold: 0.5, mult: 1.4 }] }],
  ['manor_warHound', 'War Hound', 'alphaWolf', Q('hound', 0x1e1a1a, 1.25, { armor: 0x4a4a52, glow: 0xb8ff3a }), { k: 1.2 }],
  ['manor_succubus', 'Succubus', 'hellknight', H({ species: 'demon', female: true, outfit: 'silkRobe', skin: 0xc85a7a, cloth: 0x3a0a1a, weapon: 'claws', bare: true }), { k: 0.8, move: 2, abilities: [{ type: 'poison', damage: 3, chance: 0.3 }] }],
  ['manor_greatSuccubus', 'Many-Armed Succubus Queen', 'pitFiend', H({ species: 'demon', female: true, build: 'tall', outfit: 'silkRobe', skin: 0xd06a8a, cloth: 0x4a0a2a, weapon: 'claws', claw: 'crab', arms: 6, scale: 2.1, bare: true }), { k: 1.5, abilities: [{ type: 'cleave', radius: 1, mult: 0.6 }, { type: 'regen', amount: 3, every: 4 }] }],
  ['manor_hookah', 'Demonic Hookah', 'fireElemental', E(0xb04ae8, { hood: true }), { k: 1.6, range: 7, projectile: 'shadow', abilities: [{ type: 'splash', radius: 2, mult: 0.5 }, { type: 'poison', damage: 4, chance: 0.6 }] }],
  // ---- the garden's monstrous plants ----
  ['manor_vine', 'Strangler Thorn', 'ghoul', { body: 'treeman', kind: 'dryad', bark: 0x1c1a16, leaf: 0x3a5a1a, scale: 0.7, alt: H({ species: 'ghoul', outfit: 'none', skin: 0x2a2a1a }) }, { k: 1.1, abilities: [{ type: 'poison', damage: 3, chance: 0.4 }] }],
  ['manor_blossom', 'Corpse-Blossom', 'troll', { body: 'treeman', bark: 0x1a1612, leaf: 0x6a1a3a, scale: 1.7, alt: { body: 'golem', stone: 0x1a1612, scale: 1.6 } }, { k: 1.3, abilities: [{ type: 'cleave', radius: 1, mult: 0.5 }, { type: 'regen', amount: 3, every: 5 }] }],
  // ---- the stables ----
  ['manor_boneSteed', 'Skeleton Horse', 'alphaWolf', Q('horse', 0xd8d0b8, 1.15, { bones: true, rot: true }), { k: 1.1, abilities: [{ type: 'charge', mult: 1.6 }] }],
  ['manor_ghostSteed', 'Ghost Horse', 'alphaWolf', Q('horse', 0x9adfc8, 1.15, { glow: 0x7affc8, ghost: true }), { k: 1.0, abilities: [{ type: 'charge', mult: 1.5 }, { type: 'protect', style: 'melee', reduction: 0.5 }] }],
  // ---- the crypts ----
  ['manor_zombie', 'Crypt Zombie', 'militia', H({ species: 'ghoul', outfit: 'peasant', skin: 0x7a8a6a, cloth: 0x3a342c, weapon: 'club' }), { k: 1.8, speed: 5 }],
  ['manor_ghoul', 'Crypt Ghoul', 'ghoul', H({ species: 'ghoul', outfit: 'none', skin: 0x9a9a8a, weapon: 'claws' }), { k: 1.1 }],
  ['manor_abomination', 'Zombie Abomination', 'troll', H({ species: 'ogre', outfit: 'tatters', skin: 0x6a7a5a, cloth: 0x3a2a2a, weapon: 'cleaver', scale: 2.2, bare: true }), { k: 1.6, abilities: [{ type: 'cleave', radius: 1, mult: 0.6 }, { type: 'poison', damage: 4, chance: 0.4 }] }],
  ['manor_raised', 'Raised Dead', 'skeleton', { body: 'skeleton', weapon: 'sword', glow: 0x8a5aff }, { k: 0.9 }],
  // ---- the treasure room ----
  ['manor_goldKnight', 'Gilded Knight', 'knight', H({ outfit: 'sunGold', skin: PALE, cloth: 0x6a0a1a, cloth2: 0x3a0612, armor: 0xf0c040, trim: 0x3ad8a8, gem: 0xff2a4a, weapon: 'longsword', shield: true, helm: 'full', plume: 0xc81a3a, cloak: true, glow: 0xffe08a, scale: 1.18 }), { k: 1.5, abilities: [{ type: 'protect', style: 'ranged', reduction: 0.3 }] }],
  ['manor_goldDragon', 'Gem-Clad Hoard Dragon', 'drake', { body: 'dragon', scale: 1.7, scales: 0xe8b830, belly: 0x3ad8a8, glow: 0xff4a6a, hoard: true }, { k: 1.2 }],
  ['manor_gemGolem', 'Gemstone Golem', 'golem', { body: 'golem', stone: 0x2ab89a, scale: 1.25, glow: 0xb8fff0 }, { k: 0.8, abilities: [{ type: 'protect', style: 'ranged', reduction: 0.4 }] }],
  ['manor_reliquary', 'Reliquary Guardian', 'knight', H({ outfit: 'knight', skin: 0xd8d0c0, cloth: 0x2a1a4a, armor: 0xd8dce4, trim: 0xe8c040, weapon: 'greatsword', helm: 'full', plume: 0x6a3aff, cloak: true, scale: 1.12 }), { k: 1.3 }],
  ['manor_sentinel', 'Astrolabe Sentinel', 'golem', { body: 'golem', stone: 0x8a6a2a, scale: 1.1, glow: 0x9a6aff }, { k: 0.6 }],
  // ---- the wizards ----
  ['manor_necromancer', 'Crypt Necromancer', 'necromancer', H({ outfit: 'necromancer', skin: 0xb8b8a8, cloth: 0x140f1e, weapon: 'staff', hood: true, robe: true }), { k: 2.2, lore: 'death', projectile: 'shadow' }],
  ['manor_natureMage', 'Thorn-Warden', 'cleric', H({ outfit: 'mage', skin: PALE, cloth: 0x1e3a1a, weapon: 'staff', hood: true, robe: true }), { k: 2.2, lore: 'nature', projectile: 'holy', maxHit: 12 }],
  ['manor_fireMage', 'Pyromancer of the Forge', 'battlemage', H({ outfit: 'mage', skin: PALE, cloth: 0x7a1a0a, weapon: 'staff', hood: true, robe: true }), { k: 2.2, lore: 'fire', projectile: 'fire' }],
  ['manor_waterMage', 'Tide-Witch of the Baths', 'battlemage', H({ outfit: 'mage', female: true, skin: PALE, cloth: 0x0a3a6a, weapon: 'staff', hood: true, robe: true }), { k: 2.2, lore: 'water', projectile: 'holy' }],
  ['manor_frostMage', 'Rime-Seer', 'battlemage', H({ outfit: 'mage', skin: 0xc8d8e0, cloth: 0x9ac8e0, weapon: 'staff', hood: true, robe: true }), { k: 2.2, lore: 'frost', projectile: 'holy' }],
  ['manor_earthMage', 'Stone-Speaker', 'battlemage', H({ outfit: 'mage', skin: ASH, cloth: 0x4a3a26, weapon: 'staff', hood: true, robe: true }), { k: 2.4, lore: 'earth', projectile: 'rock' }],
  ['manor_stormMage', 'Storm-Caller', 'battlemage', H({ outfit: 'mage', skin: PALE, cloth: 0x3a3a6a, weapon: 'staff', hood: true, robe: true }), { k: 2.2, lore: 'storm', projectile: 'holy', range: 10 }],
  ['manor_chef', 'Culinary Wizard', 'battlemage', H({ outfit: 'priest', skin: PALE, cloth: 0xe8e4d8, weapon: 'cleaver', robe: true, build: 'stout' }), { k: 2.4, lore: 'feast', projectile: 'rock' }],
  ['manor_warlock', 'Warlock of the Forbidden Stacks', 'necromancer', H({ outfit: 'necromancer', skin: 0xa8a0b8, cloth: 0x3a0a2a, weapon: 'staff', hood: true, robe: true }), { k: 2.4, lore: 'demon', projectile: 'shadow', abilities: [] }],
  // ---- what the wizards call up ----
  ['manor_fireEl', 'Forge Elemental', 'fireElemental', E(0xff6a1a), { k: 1.2 }],
  ['manor_waterEl', 'Bath-Water Elemental', 'fireElemental', E(0x3a9aff), { k: 1.2, projectile: 'holy', abilities: [{ type: 'heal', amount: 8, range: 4 }] }],
  ['manor_frostEl', 'Rime Elemental', 'frostGolem', { body: 'golem', stone: 0xbfe6ff, scale: 1.3, glow: 0x9ad8ff }, { k: 0.9 }],
  ['manor_earthEl', 'Gravestone Elemental', 'golem', { body: 'golem', stone: 0x4a4a48, scale: 1.4 }, { k: 1.0 }],
  ['manor_stormEl', 'Storm Elemental', 'stormElemental', E(0xb8c8ff), { k: 1.1 }],
  // ---- the Culinary Wizard's creations ----
  ['manor_breadGolem', 'Gingerbread Golem', 'golem', { body: 'golem', stone: 0xa8682a, scale: 1.2, glow: 0xfff0d8 }, { k: 0.6 }],
  ['manor_cutlery', 'Carving-Knife Dancer', 'skeleton', { body: 'skeleton', weapon: 'cleaver', bone: 0xd8dce4, glow: 0xffffff }, { k: 1.4, move: 2, abilities: [{ type: 'cleave', radius: 1, mult: 0.4 }] }],
  ['manor_teapot', 'Scalding Teapot', 'fireElemental', E(0xf0f0ff, { hood: false }), { k: 0.7, range: 5, abilities: [{ type: 'splash', radius: 1, mult: 0.5 }] }],
  ['manor_plate', 'Dinner-Plate Shieldbearer', 'footman', H({ outfit: 'footman', skin: 0xe8e8f0, cloth: 0xe8e8f0, armor: 0xf4f4ff, weapon: 'mace', shield: true, helm: true }), { k: 1.2 }],
  // ---- what comes through the gates (weakest first; the gate rolls which) ----
  ['manor_gateHound', 'Gate Hound', 'hellhound', Q('hound', 0x2a0a0a, 1.1, { glow: 0xff3a1a }), { k: 0.9 }],
  ['manor_demon', 'Lesser Demon', 'hellknight', H({ species: 'demon', outfit: 'loincloth', skin: 0x8a1a1a, cloth: 0x1a0a0a, weapon: 'claws', bare: true }), { k: 0.8 }],
  ['manor_greatDemon', 'Greater Demon', 'pitFiend', H({ species: 'demon', outfit: 'loincloth', skin: 0x6a0a1a, cloth: 0x1a0a0a, weapon: 'greataxe', scale: 1.9, bare: true }), { k: 1.0 }],
  ['manor_demonLord', 'Demon Lord of the Stacks', 'infernalLord', H({ species: 'demon', build: 'tall', outfit: 'loincloth', skin: 0x4a0a2a, cloth: 0x0a0a0a, weapon: 'greataxe', arms: 4, scale: 2.4, bare: true }), { k: 0.9 }],
  // ---- the retainers of the Bathhouse (data/bathhouse.js) ----
  ['manor_courtesan', 'Astral Courtesan', 'militia', H({ outfit: 'silkRobe', female: true, skin: 0xe6d2c8, cloth: 0x1a1a4a, trim: 0xd8dcf0, weapon: 'dagger', bare: true }), { k: 0.8 }],
  ['manor_starWeaver', 'Star-Weaver', 'battlemage', H({ species: 'elf', outfit: 'silkRobe', female: true, skin: 0xe6d2c8, cloth: 0x241a5a, trim: 0xd8dcf0, weapon: 'staff', robe: true }), { k: 1.3, projectile: 'holy', range: 9 }],
  ['manor_muse', 'Lyric Muse of the Velvet Opera', 'velvet_siren', H({ outfit: 'brocade', female: true, skin: 0xead6cc, cloth: 0x5a0a2a, cloth2: 0x1a0a14, trim: 0xe8c040, weapon: 'staff' }), { k: 1.2 }],
  ['manor_lotus', 'Lotus Attendant', 'cleric', H({ outfit: 'silkRobe', female: true, skin: 0xe8d4c4, cloth: 0xd8a8c8, trim: 0x6ad8a8, weapon: 'staff', robe: true }), { k: 1.3 }],
  ['manor_dancer', 'Shadow-Veiled Dancer', 'verdant_wardancer', H({ outfit: 'silkRobe', female: true, skin: 0xd8c4bc, cloth: 0x14101e, trim: 0x8a5aff, weapon: 'dagger', hood: true, bare: true }), { k: 1.4, move: 2, abilities: [{ type: 'charge', mult: 1.5 }, { type: 'poison', damage: 3, chance: 0.35 }] }],
  ['manor_warden', 'Obsidian Warden', 'halberdier', H({ outfit: 'knight', skin: PALE, cloth: 0x1a0a1e, armor: 0x16161c, trim: 0x6a4aff, weapon: 'halberd', helm: 'full', scale: 1.12 }), { k: 1.9, abilities: [{ type: 'cleave', radius: 1, mult: 0.6 }, { type: 'protect', style: 'ranged', reduction: 0.3 }] }],
  ['manor_magus', 'Astral Magus', 'battlemage', H({ outfit: 'mage', skin: PALE, cloth: 0x2a1a6a, trim: 0xd8dcf0, weapon: 'staff', hood: true, robe: true }), { k: 2.3, lore: 'storm', projectile: 'holy', range: 10 }],
  ['manor_archivist', 'Astral Archivist', 'battlemage', H({ outfit: 'mage', skin: PALE, cloth: 0x101a4a, weapon: 'staff', hood: true, robe: true }), { k: 1.1 }],
  ['manor_handler', 'Shadow-Hound Handler', 'footman', H({ outfit: 'ranger', skin: PALE, cloth: 0x121216, weapon: 'spear', hood: true }), { k: 1.4 }],
  ['manor_mastiff', 'Shadow Mastiff', 'alphaWolf', Q('hound', 0x0c0c10, 1.3, { glow: 0x8a5aff }), { k: 1.0 }],
  ['manor_owl', 'Messenger Owl', 'glimmer_owl', { body: 'bird', kind: 'eagle', color: 0x1a1a22, scale: 1.0 }, { k: 1.0 }],
  ['manor_diver', 'Abyssal Diver', 'pearlfleet_harpooner', H({ outfit: 'knight', skin: PALE, cloth: 0x2a2a30, armor: 0xb08a3a, trim: 0x3ad8e8, weapon: 'repeater', helm: 'full' }), { k: 1.4 }],
  ['manor_automaton', 'Clockwork Automaton', 'golem', { body: 'golem', stone: 0xb08a3a, scale: 1.0, glow: 0xffe8a0 }, { k: 0.55 }],
  ['manor_mirror', 'Mirror Automaton', 'footman', H({ outfit: 'knight', skin: 0xf4f0ea, cloth: 0xe8eef4, armor: 0xe8eef4, trim: 0xb08a3a, weapon: 'longsword', shield: true, helm: 'full' }), { k: 1.7, abilities: [{ type: 'protect', style: 'ranged', reduction: 0.5 }] }],
  ['manor_mariner', 'Sable Mariner', 'westmark_marine', H({ outfit: 'doublet', skin: PALE, cloth: 0x101a3a, cloth2: 0x0a0a14, armor: 0x8a8a96, trim: 0xe8c040, weapon: 'cutlass', cuirass: true }), { k: 1.3 }],
  ['manor_vintner', 'Westwind Guild Artisan', 'engineer', H({ outfit: 'peasant', skin: PALE, cloth: 0x5a1a3a, weapon: 'hammer' }), { k: 1.2 }],
  ['manor_emberMatron', 'Ember-Matron of the Caldarium', 'battlemage', H({ outfit: 'mage', female: true, skin: PALE, cloth: 0x6a140a, trim: 0xffb040, weapon: 'staff', hood: true, robe: true }), { k: 2.2, lore: 'fire', projectile: 'fire' }],
  // the bathhouse keeps only its bathing women and its servants: the mistresses of the rooms are its head servants
  ['manor_bather', 'Bathing Concubine', 'militia', H({ outfit: 'silkRobe', female: true, skin: 0xead8cc, cloth: 0xf2ece4, trim: 0xc8162e, weapon: 'dagger', bare: true }), { k: 0.8 }],
  ['manor_bathMaid', 'Bath Maid', 'militia', H({ outfit: 'peasant', female: true, skin: PALE, cloth: 0x2a1a2e, trim: 0xe8e0d0, weapon: 'club' }), { k: 1.3 }],
  ['manor_rimeMistress', 'Rime-Mistress of the Plunge', 'battlemage', H({ outfit: 'mage', female: true, skin: 0xd8e4ea, cloth: 0x9ac8e0, weapon: 'staff', hood: true, robe: true }), { k: 2.2, lore: 'frost', projectile: 'holy' }],
  ['manor_starMistress', 'Star-Mistress of the Alcove', 'battlemage', H({ outfit: 'mage', female: true, skin: PALE, cloth: 0x2a1a6a, trim: 0xd8dcf0, weapon: 'staff', hood: true, robe: true }), { k: 2.3, lore: 'storm', projectile: 'holy', range: 10 }],
  ['manor_mudMage', 'Mud-Alchemist of the Suites', 'battlemage', H({ outfit: 'mage', female: true, skin: ASH, cloth: 0x4a3a2a, trim: 0x6ad84a, weapon: 'staff', hood: true, robe: true }), { k: 2.3, lore: 'earth', projectile: 'rock' }],
  // ---- the animals kept for show: harmless, they wander (engine/manor.js pets) ----
  ['manor_peacock', 'Peacock', 'wolf', { body: 'bird', kind: 'peacock', scale: 0.85, alt: Q('fox', 0x1a4ab8, 0.8) }, { k: 0.4 }],
  ['manor_whitePeacock', 'White Peacock', 'wolf', { body: 'bird', kind: 'peacock', color: 0xf0f0f4, train: 0xf4f4f8, white: true, scale: 0.85, alt: Q('fox', 0xf0f0f4, 0.8) }, { k: 0.4 }],
  ['manor_whiteTiger', 'White Tiger', 'wolf', Q('tiger', 0xe8e8ec, 1.05), { k: 1.2 }],
  ['manor_panther', 'Black Panther', 'wolf', Q('leopard', 0x16161c, 1.0), { k: 1.0 }],
  ['manor_whiteStag', 'White Stag', 'wolf', Q('stag', 0xe8e4dc, 1.0), { k: 0.8 }],
  ['manor_silverFox', 'Silver Fox', 'wolf', Q('fox', 0xb8bcc8, 0.9), { k: 0.4 }],
];

export const MANOR_DEMONS = ['manor_gateHound', 'manor_demon', 'manor_greatDemon', 'manor_demonLord'];
export const MANOR_FOOD = ['manor_breadGolem', 'manor_cutlery', 'manor_teapot', 'manor_plate'];
export const LORE_ELEMENTAL = { fire: 'manor_fireEl', water: 'manor_waterEl', frost: 'manor_frostEl', earth: 'manor_earthEl', storm: 'manor_stormEl' };

export function manorUnits(BASE) {
  const out = {};
  for (const [id, name, baseId, model, mods = {}] of ROSTER) {
    const b = BASE[baseId];
    if (!b) throw new Error(`manor: ${id} is based on an unknown unit "${baseId}"`);
    const { k = 1, ...over } = mods, r = Math.sqrt(k);
    const u = { ...b, name, category: 'Draynor Manor', model, manor: true };
    delete u.id; delete u.trades; delete u.realm; delete u.leader;
    u.hp = Math.max(1, Math.round(b.hp * k));
    for (const s of ['att', 'str', 'def', 'rng', 'mag']) if (b[s] > 1) u[s] = Math.max(1, Math.round(b[s] * r));
    u.bonus = Object.fromEntries(Object.entries(b.bonus || {}).map(([key, v]) => [key, Math.round(v * (v > 0 ? r : 1))]));
    u.abilities = (b.abilities || []).map((a) => ({ ...a }));
    Object.assign(u, over);
    if (u.maxHit && k !== 1 && !over.maxHit) u.maxHit = Math.round(u.maxHit * r);
    out[id] = u;
  }
  return out;
}
