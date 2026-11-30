// Sky powers of the hidden thrones and the last leagues (merged into SKY by ./sky.js).
// Schema, envelopes, creatures, parts and arts: see ./skyschema.js.
export const SKY = {
  silverthrone: {
    kind: 'airship', name: 'Sky-Vine Gondola', envelope: 'patched',
    look: { hull: 0x6a4a2a, envelope: 0xe0a82a, trim: 0x1e5a5a },
    dress: ['crowsNest', 'cages', 'nest', 'banners', 'skulls'],
    mul: { speed: 1.05, hull: 0.9, crew: 1.2 },
    arts: { rockets: 4, snatch: 2 },
    note: 'A woven gondola under a bag of stitched palm-cloth filled with marsh gas, trailing a hundred vine ropes. Monkeys go down the ropes to snatch men off the ground, and husk-bombs go over the rail by the armful.',
  },
  gossamer: {
    kind: 'airship', name: "Queen's Dandelion Barge", envelope: 'lantern', hangar: 'thistleLance',
    look: { hull: 0xe8dcc0, envelope: 0xd85a9a, trim: 0xe8e8f0 },
    dress: ['lanterns', 'wings', 'glow', 'banners', 'crystalRing'],
    mul: { speed: 1.2, hull: 0.8 },
    arts: { fog: 0.3, swarm: true, flares: 0.25 },
    note: 'A petal-hulled barge hung beneath a single giant seed-head that glows from inside. It is never quite where it seems, sprites boil out of it in clouds, and its glamour-lights dazzle whatever flies near.',
  },
  lowlight: {
    kind: 'airship', name: 'Shaft-Lift Lamp-Balloon', envelope: 'balloon', hangar: 'lampBat',
    look: { hull: 0x4a4038, envelope: 0xd8d0b8, trim: 0xffc04a },
    dress: ['lamp', 'turrets', 'crowsNest', 'chains', 'lanterns'],
    mul: { armour: 1.1, speed: 0.9 },
    arts: { steady: true, flares: 0.3, bulwark: 0.3 },
    note: 'The cage of a mine-lift carried under a waxed-linen balloon, with a great lens-lamp slung beneath. The lamp marks targets for the spring-lock crews and blinds whatever comes at it; the cage is plated like a strongbox.',
  },
  stonehide: {
    kind: 'beast', name: 'Peak-Roc', creature: 'roc',
    look: { body: 0x8a8478, wing: 0x4a4640, belly: 0xd8ccb0 }, riders: 2,
    mul: { hull: 1.3, speed: 0.85 },
    arts: { dive: true, wild: true, rockets: 2 },
    note: 'A grey roc of the high passes, big enough to lift a troll and bad-tempered enough to try. Its two riders drop boulders from its claws, and if they fall off it carries on without them.',
  },
  saltmere: {
    kind: 'airship', name: "Star-Reader's Observatory Ship", envelope: 'dirigible',
    look: { hull: 0x5a4632, envelope: 0x26264a, trim: 0xd8b04a },
    dress: ['turrets', 'crowsNest', 'rotors', 'banners', 'lamp'],
    arts: { steady: true, rockets: 3 },
    note: 'A midnight-blue dirigible painted with the constellations, a brass observatory dome in her nose. An Almagest reader lays every gun by instrument, and the Brack-built bomb racks under her keel were paid for by all four houses.',
  },
  umbral: {
    kind: 'airship', name: 'Eclipse Barque', envelope: 'none', hangar: 'legionShade',
    look: { hull: 0x1e1a22, envelope: 0x1e1a2e, trim: 0xe8c86a },
    dress: ['runeRings', 'braziers', 'chains', 'gargoyles', 'glow'],
    mul: { armour: 1.2, speed: 0.9 },
    arts: { breath: 'warp', shriek: 0.2, bulwark: 0.35 },
    note: 'A black bronze galley hull with no sail and no bag, hanging under a slowly turning disc of darkness rimmed with pale fire. What lies in its shadow withers, and the silence around it unnerves every crew that comes close.',
  },
};
