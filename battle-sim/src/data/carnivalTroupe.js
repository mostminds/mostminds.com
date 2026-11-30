// The Carnival of Chaos: the troupe. The carnival's own performers, animal acts, mounted acts, fliers, wagons,
// swarms and shrines (the bosses and the first denizens are in src/data/carnivalUnits.js), and the carnival's
// buildings: rides, attractions, food stalls and set dressing.
//
// Where they go:
//   - units.js registers troupeUnits(UNITS) (category "Carnival troupe"), so every act can be picked in the army
//     lists and hired;
//   - src/data/carnival.js (the map generator) posts them as the denizen garrisons of the twelve zones
//     (TROUPE_GARRISONS -> scn.carnival.troupe, spawned by src/engine/carnival.js), and in this mode musters a
//     hired troupe for each army (TROUPE_HIRE);
//   - src/data/mercs.js puts a few in the plague carnival's mercenary camp;
//   - structures.js registers TROUPE_STRUCTURES; the generator scatters them to crowd each zone.
//
// Units: [id, name, base unit, model, mods, info], built like carnivalUnits.js. In mods, `k` scales the base unit's
// att/str/def/rng/mag and its equipment bonuses by sqrt(k); `hp` sets hit points outright (otherwise the base's
// times k); anything else overrides the base unit's fields. Every unit names a body of its own for the model phase
// to sculpt (`model.body`); `model.alt` is a body that renders today. info: { role (what the engine makes of it),
// act (performer | animal | mounted | flier | wagon | swarm | shrine), desc (what the model phase sculpts) }.
//
// The engine's role checks (src/engine/roles.js classify) look at model.body, and these bodies are new names, so a
// unit that needs a trade says it with `carnTrade`; a mounted act carries `mountType` on its model so that pikes
// brace against it and it counts as a rider.
//
// This module imports nothing.

const MORBUS_SKIN = 0x8a9a5a, PALE = 0xd9a77c, RED = 0xb02a26, GOLD = 0xd8b84a, BLUE = 0x3a6a8a, PURPLE = 0x6a2a6a, CREAM = 0xf0ece0;
const H = (look) => ({ body: 'humanoid', species: 'human', skin: PALE, ...look });

const TROUPE = [
  // ---------------- performers ----------------
  ['troupe_fireEater', 'Fire-Eater', 'footman',
    { body: 'fireEater', skin: 0xcab870, cloth: 0x58285e, cloth2: 0xc8a032, torch: true, alt: H({ cloth: RED, cloth2: GOLD, outfit: 'rags', weapon: 'staff', hood: false }) },
    { k: 1.3, abilities: [{ type: 'breath', every: 3, maxHit: 12, radius: 1 }] },
    { role: 'shock line infantry: every third blow is a gout of flame over the foe and the men round him (and it burns stores)', act: 'performer',
      desc: 'A lean, bare-chested fire-eater with soot-blackened lips and singed eyebrows, a red-and-gold sash and baggy pantaloons, barefoot. A flaming torch in each hand (one raised to his mouth); a cheek bulging with lamp-oil, a tin flask of oil on a cord round his neck. Burn scars over the forearms. Attack: spits a cone of fire from the raised torch.' }],
  ['troupe_swordSwallower', 'Sword-Swallower', 'footman',
    { body: 'swordSwallower', skin: 0xd6ccb8, cloth: 0x3e1c48, cloth2: 0xc0902a, alt: H({ cloth: 0x1a1a2a, cloth2: GOLD, outfit: 'brocade', weapon: 'rapier' }) },
    { k: 1.5, abilities: [{ type: 'cleave', radius: 1, mult: 0.35 }, { type: 'protect', style: 'melee', reduction: 0.15 }] },
    { role: 'line duellist: sweeping blows that catch the next man, and hard to hit in melee', act: 'performer',
      desc: 'A tall, gaunt showman in a black waistcoat with gold frogging and a high collar, a long neck, his head tipped back. A rack of six thin blades in a bandolier across his chest; a long rapier held hilt-up in the right hand (as if to swallow it), a curved sabre in the left. Waxed pointed moustache, slicked hair. Attack: a whirling two-blade cut.' }],
  ['troupe_knifeThrower', 'Knife-Thrower', 'crossbow',
    { body: 'knifeThrower', skin: 0x9ea064, cloth: 0x58285e, cloth2: 0xc0902a, weapon: 'dagger', alt: H({ cloth: BLUE, cloth2: RED, outfit: 'ranger', weapon: 'dagger', hood: false }) },
    { k: 1.1, range: 6, speed: 4, projectile: 'bolt', carnTrade: 'marksman!' },
    { role: 'marksman (a picked shot: +3 reach, hunts officers and crews the carnival guns)', act: 'performer',
      desc: 'A wiry knife-thrower in a blue spangled bolero jacket over a red shirt, black breeches and high boots, a blindfold pushed up on his brow. Two leather bandoliers of throwing knives cross his chest; a fan of three knives in the throwing hand. Behind him, slung on his back, a small painted spinning target board with a woman\'s outline in knife-holes. Attack: a snapping overhand throw.' }],
  ['troupe_poxJuggler', 'Pox-Head Juggler', 'grenadier',
    { body: 'poxJuggler', skin: 0xa8a862, cloth: 0xc8a032, cloth2: 0x58285e, alt: H({ skin: MORBUS_SKIN, cloth: GOLD, cloth2: PURPLE, outfit: 'rags', weapon: 'sling', hood: true }) },
    { k: 1.0, range: 6, projectile: 'rock', abilities: [{ type: 'splash', radius: 1, mult: 0.5 }, { type: 'poison', damage: 3, chance: 0.4 }] },
    { role: 'line skirmish shooter: lobs bursting pox-heads that splash and poison', act: 'performer',
      desc: 'A plump harlequin juggler in yellow-and-purple diamond motley with a ruff, a pot belly, a bald pustuled head. Three to five swollen, grinning pox-heads (severed heads bloated green with boils) arc over his hands in a juggling loop; a sack of more at the hip. Bells on his pointed shoes. Attack: hurls one of the heads underarm; it bursts in a green spray.' }],
  ['troupe_tightrope', 'Tightrope Walker', 'scout',
    { body: 'tightropeWalker', skin: 0xa8868a, cloth: 0xcabd96, cloth2: 0x8e3a26, pole: true, alt: H({ cloth: CREAM, cloth2: RED, outfit: 'ranger', weapon: 'spear', hood: false }) },
    { k: 1.4, move: 3, carnTrade: 'scout!', abilities: [{ type: 'charge', mult: 1.4 }, { type: 'protect', style: 'ranged', reduction: 0.35 }] },
    { role: 'skirmisher acrobat (a scout: raids stores and wagons behind the line, frees captives; hard to shoot)', act: 'performer',
      desc: 'A slight, long-limbed tightrope walker in a white leotard with red piping and a short frilled skirt over tights, soft slippers, hair in a tight bun with a red feather. A long balancing pole across the shoulders, its ends weighted with brass balls and sharpened to points. Poised on the toes of one foot. Attack: a spinning sweep of the pole and a lunge with its point.' }],
  ['troupe_unicyclist', 'Unicycle Harrier', 'scout',
    { body: 'unicyclist', skin: 0xa8868a, cloth: 0x6a2a6e, cloth2: 0xc8a032, wheel: 0x5a3a2a, alt: H({ cloth: RED, cloth2: GOLD, outfit: 'raider', weapon: 'javelin' }) },
    { k: 1.6, move: 3, speed: 4, carnTrade: 'scout?', abilities: [{ type: 'charge', mult: 1.7 }] },
    { role: 'fast flanker: a scout or light line, charging at the gallop pace of a horse', act: 'performer',
      desc: 'A clown on a tall unicycle (the wheel about waist-high, spoked, with a brass hub), pedalling furiously: striped red-and-gold stockings, a short tailcoat, a tiny bowler hat with a feather, white face paint with a red grin. Holds a long jousting stick tipped with a spiked iron ball; a bugle-horn on a cord. Leans forward into the charge.' }],
  ['troupe_ironLifter', 'Iron-Lifter Strongman', 'hobgoblin',
    { body: 'ironLifter', skin: 0xa8868a, singlet: 0xb8963e, spots: 0x3a2a1a, moustache: 0x2a1a12, barbell: true,
      alt: H({ cloth: 0xc89a3a, cloth2: 0x3a2a1a, outfit: 'peasant', weapon: 'maul', build: 'heavy', beard: 'moustache', scale: 1.15 }) },
    { k: 2.2, abilities: [{ type: 'stomp', every: 8, radius: 1, maxHit: 12 }, { type: 'cleave', radius: 1, mult: 0.4 }, { type: 'siege', mult: 2 }] },
    { role: 'heavy line breaker: slams the barbell down (a stomp round him), sweeps the men beside, breaks barricades', act: 'performer',
      desc: 'The second strongman, NOT the Sideshow Brute: a human iron-lifter of the old school, barrel-chested and thick-necked, with a magnificent waxed handlebar moustache curled at the tips, slicked centre-parted hair. A one-shouldered leopard-print singlet (tan with dark rosettes), a wide leather lifting belt, laced boots. Hoists a huge black barbell with two round iron globe-weights (painted "1000") over his head in both hands. Attack: brings the barbell down two-handed.' }],
  ['troupe_twoHeaded', 'The Two-Headed Tattooed Marvel', 'knight',
    { body: 'twoHeadedMarvel', female: true, heads: 2, arms: 6, beard: 'full', beardHead: 1, skin: 0xd6ccb8, ink: 0x2a4a6a, ink2: 0x8a2a2a, cloth: 0x1f4a4a, cloth2: 0xb8902a,
      weapons: ['knife', 'parasol', 'whip', 'cutlass', 'knife', 'fan'],
      alt: H({ female: true, cloth: 0x1a3a3a, cloth2: GOLD, armor: 0x2a4a6a, trim: GOLD, outfit: 'brocade', weapon: 'cutlass', scale: 1.1 }) },
    { k: 1.5, speed: 3, abilities: [{ type: 'cleave', radius: 1, mult: 0.6 }, { type: 'protect', style: 'melee', reduction: 0.25 }, { type: 'aura', effect: 'inspire', radius: 3, every: 4 }] },
    { role: 'elite line fighter: a weapon in every hand (fast, sweeping blows), parries, and the star act inspires those round her', act: 'performer',
      desc: 'The troupe\'s one woman, shown with dignity as a formidable star of the sideshow: a tall, strong woman with two heads on broad shoulders and six arms (three pairs), standing tall and composed. Her skin is covered from neck to wrist in carnival and plague tattoos: ringmaster\'s wheels, dice, roses, serpents, skulls, flies and pox-blossoms in blue-black and red ink. The left head has a full, well-groomed dark beard and a calm stare; the right head is clean-shaven with kohl-lined eyes and pinned-up dark hair with a tortoiseshell comb; both wear small gold earrings. A sleeveless teal-and-gold brocade bodice, a high-waisted full skirt split for movement, a broad belt of knife sheaths, laced boots. A weapon in each hand: two throwing knives, a steel-ribbed parasol (half open, used as a shield and a club), a coiled bullwhip, a cutlass and a folding fan with blade edges. Attack: the arms strike in sequence like a dance; the whip cracks.' }],
  ['troupe_contortionist', 'Rubber-Bone Contortionist', 'ghoul',
    { body: 'contortionist', skin: 0xc8c0ae, cloth: 0x58285e, cloth2: 0xc8a032, alt: H({ skin: 0xc8b898, cloth: PURPLE, cloth2: GOLD, outfit: 'loincloth', weapon: 'dagger' }) },
    { k: 1.0, carnTrade: 'scout!', abilities: [{ type: 'protect', style: 'melee', reduction: 0.3 }, { type: 'poison', damage: 3, chance: 0.3 }] },
    { role: 'raider (a scout: slips behind the lines to smash wagons and pick the locks of captives\' cages)', act: 'performer',
      desc: 'A thin, pale contortionist in a purple and gold harlequin bodysuit, bent impossibly: walking on hands and feet with the spine arched backward, head upside down between the shoulders, grinning. Long fingers, a poisoned bodkin held in the teeth or one hand, a ring of lock-picks at the waist. Animations: scuttles crab-wise; unfolds to stab.' }],
  ['troupe_seltzerClown', 'Seltzer-Clown Medic', 'cleric',
    { body: 'seltzerClown', skin: 0x9ea064, nose: 0xa83a3a, cloth: 0x5e7a36, cloth2: 0xc8a032, alt: H({ skin: 0xf0e8e0, cloth: 0x4a8a6a, cloth2: CREAM, outfit: 'priest', weapon: 'staff', robe: true }) },
    { k: 1.2, abilities: [{ type: 'heal', amount: 12, range: 4, charges: 24 }] },
    { role: 'squad medic: patches up the men round him (24 doses)', act: 'performer',
      desc: 'A round clown-doctor in a baggy green-and-cream polka-dot suit with an oversized white collar and a red bulb nose, a head mirror strapped to his brow, white face paint with a painted frown. Carries a brass seltzer siphon (sprays a mist of healing tonic) and a carpet-bag stuffed with bandages and corks; an enormous fake syringe slung on his back.' }],
  ['troupe_roustabout', 'Roustabout', 'engineer',
    { body: 'roustabout', skin: 0xcab870, cloth: 0x5a4a30, cloth2: 0x86a43a, alt: H({ cloth: 0x6a5a3a, cloth2: RED, outfit: 'peasant', weapon: 'warhammer' }) },
    { k: 1.15 },
    { role: 'engineer: hauls Bile-Kegs, raises bone barricades, pus-mortars and rickety watchtowers, mends works', act: 'performer',
      desc: 'A brawny tent-hand in a sweat-stained collarless shirt with rolled sleeves, braces, canvas trousers and a red neckerchief, a flat cap. A sledgehammer for driving tent-stakes over one shoulder, a coil of guy-rope and a bundle of iron stakes on his back, a mallet on the belt.' }],
  // ---------------- animal acts ----------------
  ['troupe_lionTamer', 'Lion-Tamer', 'footman',
    { body: 'lionTamer', skin: 0xb8b07a, coat: 0x58285e, trim: 0xc0902a, alt: H({ cloth: RED, cloth2: 0xf0f0f0, armor: GOLD, outfit: 'lancer', weapon: 'flail', helm: false }) },
    { k: 1.6, abilities: [{ type: 'aura', effect: 'inspire', radius: 4, every: 4 }] },
    { role: 'line officer of the animal acts: his whip drives on everything round him (an inspire aura)', act: 'animal',
      desc: 'A swaggering lion-tamer in a red hussar jacket with gold braid and epaulettes, white jodhpurs, tall black boots, a pith-helmet-like shako. A long bullwhip in the right hand mid-crack, a bentwood chair held legs-out in the left. Scar-raked cheek, mutton-chop whiskers.' }],
  ['troupe_rotLion', 'Rot-Lion', 'westmark_menagerieLion',
    { body: 'rotLion', fur: 0x8a7c52, mane: 0x3a2a14, sores: 0xa85a5e, collar: 0x58285e,
      alt: { body: 'quadruped', kind: 'lion', fur: 0xa88a4a, scale: 1.3, collar: RED, rot: true } },
    { k: 1.0, abilities: [{ type: 'regen', amount: 2, every: 4 }, { type: 'charge', mult: 1.4 }, { type: 'poison', damage: 3, chance: 0.4 }] },
    { role: 'fast beast: charges at the gallop (braced pikes stop it), poisoned bite', act: 'animal',
      desc: 'A gaunt, mangy circus lion: ribs showing through patchy tawny hide, a matted dark mane with flies in it, weeping sores and a raw pink flank. A studded red collar with a broken chain-end and a tasselled performer\'s saddle-cloth. Yellowed broken fangs, one milky eye.' }],
  ['troupe_mangeBear', 'Mange-Bear in a Fez', 'troll',
    { body: 'mangeBear', fur: 0x5a4a3a, fez: 0x6a2a6e, ruff: 0xcabd96, alt: { body: 'quadruped', kind: 'bear', fur: 0x5a4a3a, scale: 1.5, collar: RED, rot: true } },
    { k: 1.0, abilities: [{ type: 'regen', amount: 2, every: 5 }, { type: 'cleave', radius: 1, mult: 0.4 }, { type: 'enrage', threshold: 0.5, mult: 1.3 }, { type: 'siege', mult: 2 }] },
    { role: 'heavy beast (size 2): shoves lesser troops aside, swipes the men beside its foe, goes berserk when wounded', act: 'animal',
      desc: 'A huge dancing bear walking upright: moth-eaten brown fur in bald patches, a tiny red fez with a tassel strapped under the chin, a frilled clown ruff round the neck, a muzzle-cage hanging broken from one ear. A ball-and-chain shackled to one hind leg, which it swings. Animations: a lumbering dance shuffle; rears and swats.' }],
  // ---------------- mounted acts ----------------
  ['troupe_carouselArcher', 'Carousel Horse-Archer', 'kurgan_horseArcher',
    { body: 'carouselArcher', mountType: 'horse', mount: 0xcabd96, saddle: 0x6a2a6e, pole: 0x8a6a2a, cloth: 0xc0902a, weapon: 'bow',
      alt: { body: 'rider', species: 'human', skin: PALE, cloth: BLUE, cloth2: GOLD, armor: RED, trim: GOLD, outfit: 'lancer', mountType: 'clockHorse', weapon: 'bow', mount: CREAM } },
    { k: 1.1 },
    { role: 'horse archer: circles and shoots from the saddle, never closing', act: 'mounted',
      desc: 'A rider on a carousel horse come to life: a painted wooden steed, white with gilt mane and flowing carved tail, red-and-gold saddle and garlands, glass eyes, a brass barley-sugar pole running up through its body (snapped off above the rider\'s head, with a gilt finial). Its hooves are carved, it moves with the carousel\'s rise-and-fall bob. The rider is a slim showman in a blue spangled jacket with a short recurve bow and a quiver of striped arrows.' }],
  ['troupe_carouselLancer', 'Carousel Lancer', 'lancer',
    { body: 'carouselLancer', mountType: 'horse', mount: 0x2a2a2a, saddle: GOLD, pole: GOLD, cloth: RED, weapon: 'lance',
      alt: { body: 'rider', species: 'human', skin: PALE, cloth: RED, armor: GOLD, outfit: 'lancer', mountType: 'clockHorse', weapon: 'lance', mount: 0x2a2a2a } },
    { k: 1.15 },
    { role: 'shock cavalry: a lance charge (x1.6), good against the big beasts', act: 'mounted',
      desc: 'A knight of the merry-go-round on a black carved carousel charger with a gilded mane, flaring nostrils and rearing pose, its brass pole broken off above the saddle. Red-and-gold barding painted on the wood, chipped and flaking to bare grain. The rider wears a tin breastplate over a ringmaster\'s red coat and a plumed helm, and couches a striped barber-pole lance.' }],
  ['troupe_fishRider', 'Gulper-Fish Rider', 'goldsands_stallion',
    { body: 'fishRider', mountType: 'fish', fish: 0x3a5a5a, belly: 0xa8b8a0, lure: 0xb8e04a, cloth: 0x3a6a5a,
      alt: { body: 'hippoRider', skin: 0x7a9a8a, cloth: 0x3a6a5a } },
    { k: 1.3, abilities: [{ type: 'charge', mult: 1.5 }, { type: 'swallow', chance: 0.06 }] },
    { role: 'flank cavalry: a scout or light horse; its fish now and then gulps a man whole', act: 'mounted',
      desc: 'A swamp mariner riding a huge bloated gulper-fish that hops on stubby fin-legs: a vast underslung jaw of needle teeth, a glowing angler lure on a stalk, slime-green scales and a pale belly, a riding saddle strapped behind the gills with a goldfish-bowl helmet for the rider. The rider, gill-scarred, in an oilskin coat, waves a boathook-spear.' }],
  ['troupe_elephantHowdah', 'Pox-Elephant Howdah', 'goldsands_elephant',
    { body: 'poxElephant', hide: 0x7a7a6a, howdah: RED, tassels: GOLD, sores: 0xa86a72, alt: { body: 'quadruped', kind: 'elephant', fur: 0x7a7a6a, scale: 2.4, howdah: true, rot: true } },
    { k: 1.0, abilities: [{ type: 'siege', mult: 6 }, { type: 'stomp', every: 10, radius: 2, maxHit: 18 }, { type: 'poison', damage: 3, chance: 0.4 }] },
    { role: 'heavy siege beast (size 3): stamps the ranks round it, smashes walls, pushes through', act: 'mounted',
      desc: 'A circus elephant gone to rot: grey hide sagging in folds and blistered with pox, one tusk broken and capped in brass, a tasselled red-and-gold head-dress and a striped circus blanket. On its back a swaying painted howdah like a little gilded bandstand with a fringed canopy, two imps in it banging a drum and waving a pennant. Ankle-chains with bells.' }],
  // ---------------- fliers ----------------
  ['troupe_balloonCluster', 'Balloon-Cluster Imp', 'gyrocopter',
    { body: 'balloonImp', skin: 0x8aa04a, balloons: [RED, GOLD, BLUE, 0x4a8a3a, PURPLE], alt: { body: 'balloon', color: RED, trim: GOLD } },
    { k: 1.0, range: 5, stamina: 300, abilities: [{ type: 'poison', damage: 2, chance: 0.4 }] },
    { role: 'light flier: floats over walls and lines and drops bile on whoever is below', act: 'flier',
      desc: 'A grinning imp dangling from a bunch of six to eight striped party balloons on strings (red, yellow, blue, green, purple), kicking its legs, a pail of bile in one hand and a ladle in the other; a dart-quiver on its back for popping enemy balloons. Some balloons are patched; one is a bloated pustule.' }],
  ['troupe_balloonGunship', 'Hot-Air Gunship', 'tianlong_balloon',
    { body: 'balloonGunship', envelope: RED, stripe: GOLD, basket: 0x8a6a3a, alt: { body: 'balloon', color: RED, trim: GOLD } },
    { k: 2.4, size: 2, range: 7, speed: 7, stamina: 500, projectile: 'cannon', abilities: [{ type: 'splash', radius: 1.5, mult: 0.5 }, { type: 'siege', mult: 3 }] },
    { role: 'flier artillery (size 2): bombards from above with a swivel cannon, splash, hurts works', act: 'flier',
      desc: 'A big striped hot-air balloon (red and gold gores, a scalloped fringe and painted "GRAND AERIAL DISPLAY" banner), patched with sewn hides; a wicker gondola hung with sandbags and bunting, a brass brazier roaring under the envelope. A swivel-mounted cannon at the gondola rail, crewed by two imps in goggles, one dropping bomb-kegs over the side.' }],
  // ---------------- wagons ----------------
  ['troupe_calliope', 'Calliope Organ Wagon', 'principalities_warWagon',
    { body: 'calliopeWagon', wood: RED, brass: 0xc8a040, pipes: 0xc8a040, alt: { body: 'warWagon', color: RED, trim: GOLD } },
    { k: 0.8, role: 'support', range: 4, speed: 8, abilities: [{ type: 'aura', effect: 'inspire', radius: 6, every: 4 }, { type: 'aura', effect: 'steady', radius: 7, every: 4 }, { type: 'protect', style: 'ranged', reduction: 0.4 }] },
    { role: 'support wagon (size 2): its music steadies every squad round it (they do not break) and drives them on (inspire)', act: 'wagon',
      desc: 'A steam calliope on a gaudy four-wheeled wagon: a bank of twenty brass whistle-pipes in a rising row, puffing steam, a red-lacquered and gilt case carved with grinning masks, a keyboard at the back played by a hunched organist imp in a top hat; a copper boiler and firebox under it, a tall smokestack, spoked red wheels. Drawn by a skeletal horse.' }],
  ['troupe_cannonWagon', 'Big-Bore Cannon Wagon', 'principalities_warWagon',
    { body: 'cannonWagon', wood: PURPLE, barrel: 0x3a3a3a, stripe: RED, alt: { body: 'warWagon', color: PURPLE, trim: RED } },
    { k: 1.0, range: 12, speed: 11, projectile: 'cannon', abilities: [{ type: 'splash', radius: 1.5, mult: 0.6 }, { type: 'siege', mult: 6 }, { type: 'protect', style: 'ranged', reduction: 0.4 }] },
    { role: 'siege artillery (size 2): long-range cannon, splash, breaks walls', act: 'wagon',
      desc: 'A circus cannon wagon: an enormous short-barrelled mortar-cannon painted in purple and red spirals, its muzzle flared like a trumpet, on a heavy four-wheeled carriage with gilt scrollwork; ammunition of iron balls and a helmeted imp waiting to be fired. A canvas banner "THE GREAT BOMBARDO". Two roustabout imps turn the elevating wheel.' }],
  ['troupe_beastCage', 'Beast-Cage Wagon', 'khemet_chariot',
    { body: 'beastCageWagon', wood: 0x5a3a5a, bars: 0x3a3a3a, bone: 0xe8e0c8, alt: { body: 'chariot', bone: 0xe8e0c8, trim: GOLD } },
    { k: 1.4, abilities: [{ type: 'charge', mult: 1.5 }, { type: 'split', into: 'carn_rotHound', count: 2 }] },
    { role: 'charging wagon (size 2): runs down the line; when it is smashed, the rot-hounds inside get out', act: 'wagon',
      desc: 'A barred menagerie wagon drawn by two skeletal horses with tattered plumes: a purple-painted wooden box with iron bars, carved gilt corner-posts and a "WILD BEASTS OF THE ROT" signboard; snouts and claws of rot-hounds thrust between the bars. A bone-thin driver in a top hat and a long coat cracks a whip from the box seat.' }],
  // ---------------- swarms and towers ----------------
  ['troupe_maggotSwarm', 'Maggot-Worm Swarm', 'morbus_mites',
    { body: 'maggotSwarm', skin: 0xe8e0b0, slime: 0xb8c070, alt: { body: 'miteSwarm', skin: 0xd8d0a0, scale: 0.9 } },
    { k: 0.9, move: 1, speed: 4, abilities: [{ type: 'poison', damage: 3, chance: 0.5 }, { type: 'protect', style: 'ranged', reduction: 0.5 }] },
    { role: 'swarm screen: slow, hard to shoot, poisons what it touches', act: 'swarm',
      desc: 'A writhing carpet of fat white maggot-worms, each as long as a forearm, heaving in a low mound with slime trails, a few rearing up with ringed mouths of tiny teeth; some wear scraps of carnival costume (a party hat, a bell, a ruff). A buzz of flies above it.' }],
  ['troupe_impTower', 'Bearded Imp-Tower', 'hobgoblin',
    { body: 'impTower', skin: 0x8aa04a, beard: 0xd8d0c0, hat: RED, count: 5, alt: { body: 'humanoid', species: 'goblin', skin: 0x8aa04a, cloth: RED, outfit: 'raider', weapon: 'club', scale: 1.6 } },
    { k: 2.6, size: 2, abilities: [{ type: 'cleave', radius: 1, mult: 0.4 }, { type: 'split', into: 'carn_mite', count: 3 }] },
    { role: 'line brawler (size 2): when it is cut down, the tower falls apart into mites', act: 'swarm',
      desc: 'A wobbling tower of five carnival imps standing on each other\'s shoulders under one long striped coat, a pair of boots at the bottom: the bottom imp has a long white beard to his knees; every imp wears a different hat (party cone, bowler, fez, jester cap, tiny crown on the top one). Arms stick out of the coat at all heights, waving clubs, a rattle and a mallet. Sways as it walks.' }],
  ['troupe_bladderClown', 'Bladder-Belly Clown', 'militia',
    { body: 'bladderClown', skin: 0xe8d8c8, belly: 0xc8c070, nose: RED, cloth: GOLD, alt: H({ skin: 0xe8d8c8, cloth: GOLD, cloth2: RED, outfit: 'peasant', weapon: 'club', build: 'heavy' }) },
    { k: 3.0, move: 2, abilities: [{ type: 'charge', mult: 1.4 }], burst: { radius: 1.5, maxHit: 18 } },
    { role: 'shock runner: rushes the line and, when killed, bursts over everyone round him', act: 'swarm',
      desc: 'A grotesquely swollen clown, his belly blown up like a taut, veined pig\'s-bladder balloon straining the buttons of a yellow polka-dot suit, a painted grin and a red nose, a squeaky horn in one hand and a pin in the other. Thin legs in striped stockings, huge shoes. The belly glows faintly green and sloshes.' }],
  // ---------------- shrines and seers ----------------
  ['troupe_poxBellShrine', 'Pox-Bell Shrine', 'morbus_gnarlShrine',
    { body: 'poxBellShrine', wood: 0x5a3a2a, bronze: 0xa07a3a, moss: 0x6a8a3a, alt: { body: 'gnarlShrine', bark: 0x5a3a2a, skin: 0x7a8a4a, fruit: 0xa07a3a, scale: 1 } },
    { k: 0.9, role: 'support', abilities: [{ type: 'aura', effect: 'mend', radius: 4, amount: 3, every: 5 }, { type: 'aura', effect: 'miasma', radius: 2, dmg: 2, every: 6 }, { type: 'aura', effect: 'inspire', radius: 5, every: 4 }] },
    { role: 'support shrine (size 2): mends friends, chokes foes round it and rings them on', act: 'shrine',
      desc: 'A rolling shrine: a squat wooden belfry on a sledge of bones, its cracked bronze bell green with verdigris and dripping bile, hung with carnival ribbons, tin rattles and votive dolls. Pushed by two hooded plague-monks; a censer of green smoke swings from its eaves, and fungus and moss grow over its roof.' }],
  ['troupe_fortuneSeer', 'Crystal-Ball Seer', 'battlemage',
    { body: 'fortuneSeer', skin: 0xc8a890, cloth: PURPLE, cloth2: GOLD, ball: 0x9ad0c0, alt: H({ skin: 0xc8a890, cloth: PURPLE, cloth2: GOLD, outfit: 'mage', weapon: 'staff', hood: true, robe: true }) },
    { k: 1.1, abilities: [{ type: 'splash', radius: 1, mult: 0.4 }, { type: 'aura', effect: 'spores', radius: 3, every: 6 }] },
    { role: 'battle caster: green-fire bolts that splash; a fog of ill omen blinds foes round him', act: 'performer',
      desc: 'A hunched old fortune-teller in layered purple shawls with gold coins sewn on, a headscarf, many rings and bangles, a long hooked nose. Holds a glowing crystal ball in both hands with a sickly green swirl inside; a deck of tarot cards fans from a sleeve. A smoking incense pot hangs from the belt.' }],
  // ---------------- the pole wall ----------------
  ['troupe_ribbonPole', 'Ribbon-Pole Dancer', 'pikeman',
    { body: 'ribbonPoleDancer', skin: PALE, cloth: CREAM, ribbons: [RED, GOLD, BLUE], weapon: 'pike', alt: H({ cloth: CREAM, cloth2: RED, outfit: 'manAtArms', weapon: 'pike', helm: false }) },
    { k: 1.2, carnTrade: 'antiCav', abilities: [{ type: 'protect', style: 'melee', reduction: 0.2 }, { type: 'cleave', radius: 1, mult: 0.3 }] },
    { role: 'anti-cavalry: braces against riders and charging beasts (and gets a big bonus against them)', act: 'performer',
      desc: 'A dancer in a white smock with a flower garland and ribbons in the hair, wielding a long maypole as a pike: the pole is striped red and white, iron-shod with a leaf-shaped blade, with long streaming ribbons (red, yellow, blue) wound round it and fluttering from a little crown at the top. Bells at the knees. Braces the pole in a low lunge.' }],
  ['troupe_hoopHurler', 'Hoop-Hurler', 'crossbow',
    { body: 'hoopHurler', skin: PALE, cloth: 0x4a7a3a, cloth2: GOLD, hoops: GOLD, alt: H({ cloth: 0x4a7a3a, cloth2: GOLD, outfit: 'ranger', weapon: 'javelin' }) },
    { k: 1.1, range: 5, speed: 5, projectile: 'bolt', carnTrade: 'hunter?' },
    { role: 'big-game hunter: hurls edged iron hoops, best against large beasts and riders', act: 'performer',
      desc: 'A ring-toss champion in a green striped booth-keeper\'s apron and sleeve garters, a straw boater hat. A stack of sharpened iron hoops on one arm (edges glinting) and one hoop spinning on a finger, ready to skim; a pegboard of prizes on his back.' }],
];

/** every troupe unit, built from the roster: { id: def } */
export function troupeUnits(BASE) {
  const out = {};
  for (const [id, name, baseId, model, mods = {}] of TROUPE) {
    const b = BASE[baseId];
    if (!b) throw new Error(`carnivalTroupe: ${id} is based on an unknown unit "${baseId}"`);
    const { k = 1, hp, ...over } = mods, r = Math.sqrt(k);
    const u = { ...b, name, category: 'Carnival troupe', model, carnival: true, troupe: true };
    delete u.id; delete u.trades; delete u.realm; delete u.merc; delete u.airRole;
    u.hp = Math.max(1, Math.round(hp ?? b.hp * k));
    for (const s of ['att', 'str', 'def', 'rng', 'mag']) if (b[s] > 1) u[s] = Math.max(1, Math.round(b[s] * r));
    u.bonus = Object.fromEntries(Object.entries(b.bonus || {}).map(([key, v]) => [key, Math.round(v * (v > 0 ? r : 1))]));
    u.abilities = (b.abilities || []).map((a) => ({ ...a }));
    Object.assign(u, over);
    out[id] = u;
  }
  return out;
}
export const TROUPE_IDS = TROUPE.map((r) => r[0]);
/** per unit: { name, base, body, role, act, desc } (for tools, tests and the model phase) */
export const TROUPE_INFO = Object.fromEntries(TROUPE.map(([id, name, base, model, , info]) => [id, { name, base, body: model.body, alt: model.alt && model.alt.body, ...info }]));

// ---------- the hired troupe an army musters in the Carnival of Chaos (weights for worldgen's muster) ----------
// both armies get the same troupe, from the same share of the points
export const TROUPE_HIRE = {
  troupe_fireEater: 3, troupe_swordSwallower: 3, troupe_knifeThrower: 3, troupe_ribbonPole: 3, troupe_tightrope: 2, troupe_poxJuggler: 2,
  troupe_seltzerClown: 2, troupe_roustabout: 2, troupe_carouselArcher: 2, troupe_carouselLancer: 2, troupe_ironLifter: 2, troupe_hoopHurler: 2,
  troupe_bladderClown: 1, troupe_unicyclist: 1, troupe_rotLion: 1, troupe_twoHeaded: 1, troupe_balloonCluster: 1, troupe_calliope: 1, troupe_cannonWagon: 1,
};
export const TROUPE_HIRE_SHARE = 0.1; // of the army's muster points

// ---------- the denizen garrisons of the zones (side 2, guarding their posts) ----------
// zone key -> [[unit, count], ...]; the generator posts them about the zone, clear of the banner and the lanes
export const TROUPE_GARRISONS = {
  turnstiles: [['troupe_knifeThrower', 2], ['troupe_unicyclist', 1], ['troupe_bladderClown', 1]],
  midway: [['troupe_fireEater', 1], ['troupe_swordSwallower', 1], ['troupe_poxJuggler', 2]],
  foodCourt: [['troupe_bladderClown', 2], ['troupe_maggotSwarm', 1]],
  freakshow: [['troupe_twoHeaded', 1], ['troupe_contortionist', 1], ['troupe_fortuneSeer', 1]],
  brewery: [['troupe_fireEater', 1], ['troupe_bladderClown', 1], ['troupe_cannonWagon', 1]],
  amphitheatre: [['troupe_ironLifter', 1], ['troupe_rotLion', 1], ['troupe_lionTamer', 1], ['troupe_tightrope', 1]],
  marionette: [['troupe_knifeThrower', 1], ['troupe_tightrope', 1], ['troupe_calliope', 1], ['troupe_balloonCluster', 1]],
  pettingZoo: [['troupe_rotLion', 1], ['troupe_mangeBear', 1], ['troupe_carouselLancer', 1], ['troupe_maggotSwarm', 1]],
  apothecary: [['troupe_maggotSwarm', 1], ['troupe_poxBellShrine', 1], ['troupe_seltzerClown', 1]],
  boardwalk: [['troupe_hoopHurler', 2], ['troupe_fishRider', 1]],
  bellTower: [['troupe_knifeThrower', 1], ['troupe_ribbonPole', 2], ['troupe_balloonGunship', 1]],
  bigTop: [['troupe_impTower', 1], ['troupe_poxJuggler', 1], ['troupe_balloonCluster', 1], ['troupe_unicyclist', 1], ['troupe_beastCage', 1]],
};

// ---------- the carnival's buildings (registered in src/data/structures.js) ----------
// Each has its own `kind` for the model phase to sculpt; `model` borrows one that renders today. They belong to
// nobody. Flags as in structures.js: blocksMove, blocksLos (+ losHeight), cover, level, hp (none: it cannot be broken).
// group: ride | attraction | food | dressing. `food: true` marks a stall raiders can loot (for the games).
const T = (name, w, h, model, kind, group, flags, desc) => [kind, { name, w, h, model, kind, group, ...flags }, desc];
const STRUCTS = [
  // ---- rides ----
  T('Grand Carousel', 4, 4, 'rideCarousel', 'carousel', 'ride', { blocksMove: true, blocksLos: true, losHeight: 3, color: 0xc8402a },
    'A round two-tier merry-go-round, 4x4 tiles: a striped red-and-gold conical canopy with a scalloped valance and a gilt crown finial, mirrored rounding boards with painted panels, a central organ drum. Three rings of carved horses, pigs and a sea-serpent on brass barley-sugar poles, mid bob; some horses rotten, one with a skull. Animated: the platform turns and the horses rise and fall.'),
  T('Chain-Swing Ride', 3, 3, 'rideSwings', 'swingRide', 'ride', { blocksMove: true, blocksLos: true, losHeight: 5, color: 0xd8b84a },
    'A wave-swinger: a tall central mast with a tilted umbrella crown painted with a jester face, twelve swing-seats on long chains flung outward. Animated: the crown spins and tilts, the chairs fly out on their chains (one seat holds a skeleton).'),
  T('Bumper-Tub Rink', 4, 3, 'rideBumperRink', 'bumperTubs', 'ride', { cover: true, color: 0x6a8a9a },
    'A low fenced rink (rubber-padded rail at knee height round a steel floor) with an overhead mesh of sparking pickup wire on posts; four round bumper tubs (big wash-tubs with rubber skirts, steering wheels, poles to the wire) scattered at angles. Walkable: low cover.'),
  T('Spinning Teacups', 3, 3, 'rideTeacupSpinner', 'teacupSpinner', 'ride', { blocksMove: true, cover: true, color: 0xc87ab0 },
    'A turntable with three giant chipped porcelain teacups (floral, pink and teal, one cracked with a leaking brown brew), each on its own spinning saucer, a giant teapot in the middle. Animated: the table and cups spin.'),
  T('Coaster trestle', 4, 1, 'rideCoasterTrestle', 'coasterTrack', 'ride', { stretch: true, cover: true, color: 0x8a3a3a },
    'A length of wooden roller-coaster track on a tall criss-cross timber trestle (about 3 m high), twin rails on top, one stretch length per piece; walk-through underneath. Occasionally a little car rattles past on it.'),
  T('Plummet Tower', 2, 2, 'ridePlummet', 'plummetTower', 'ride', { blocksMove: true, blocksLos: true, losHeight: 7, color: 0x7a6a5a },
    'A tall lattice tower (about 12 m) with a ring of seats that climbs and drops, a striped sign "PLUMMET!", light bulbs up the sides, a little cabin at the base. Animated: the seat ring rises slowly, drops fast.'),
  T('House of Weeping Haunts', 4, 3, 'rideHauntedHouse', 'hauntedHouse', 'ride', { blocksMove: true, blocksLos: true, losHeight: 4, hp: 900, color: 0x4a3a4a },
    'A two-storey haunted house facade: crooked gables, boarded windows with glowing green eyes, a giant carved skull over the double doors where a ghost-train track runs in, painted bats and a hand-lettered sign. A rattling ghost-car at the door.'),
  T('Helter-Skelter', 2, 2, 'rideHelterSkelter', 'helterSkelter', 'ride', { blocksMove: true, blocksLos: true, losHeight: 6, color: 0xb8742a },
    'A tall striped lighthouse-shaped tower with a wooden spiral slide winding round it, coconut mats at the bottom, a pennant at the top. Red and cream stripes.'),
  T('Chair-o-Plane', 3, 3, 'rideChairOPlane', 'chairOPlane', 'ride', { blocksMove: true, blocksLos: true, losHeight: 4, color: 0x5a7a9a },
    'A small fairground aeroplane ride: four little biplanes with propellers on arms from a central pillar, painted blue and cream with roundels. Animated: the arms turn and rise.'),
  // ---- attractions ----
  T('Hall of Mirrors booth', 3, 3, 'cbMirrorBooth', 'mirrorBooth', 'attraction', { blocksLos: true, losHeight: 3, color: 0x9ab0c0 },
    'A small walk-through mirror maze: an open-sided pavilion of tall warped mirrors in gilt frames set at angles, a striped awning roof, a sign "SEE YOURSELF AS YOU REALLY ARE". Walkable (it blocks line of sight only).'),
  T('Freak tent', 3, 3, 'cbFreakTent', 'freakTent', 'attraction', { blocksMove: true, blocksLos: true, losHeight: 3, hp: 400, color: 0x7a4a6a },
    'A square sideshow tent of faded purple and mustard canvas, its front painted with a lurid banner-line ("THE LIVING SKELETON", "THE MULE-FACED MAN"), a little stage-step and a curtained door, guy-ropes pegged out.'),
  T('Sideshow stage', 4, 2, 'cbSideStage', 'sideStage', 'attraction', { level: 1, ladder: true, hp: 400, color: 0x6a3a2a },
    'A raised plank stage at knee height (walkable, one step up) with a painted backcloth on poles, footlights of tin reflectors, a barker\'s podium and a striped curtain at each side.'),
  T('Ring-toss booth', 2, 1, 'cbRingToss', 'ringToss', 'attraction', { instanced: true, blocksMove: true, cover: true, hp: 120, color: 0xd8b84a },
    'A striped game booth with a counter, rows of bottles and pegs behind it, a hanging rack of prizes (rag dolls, a stuffed rat, a pickled head in a jar) and a bucket of wooden hoops on the counter.'),
  T('Duck-pond tub', 2, 2, 'cbDuckPond', 'duckPond', 'attraction', { blocksMove: true, cover: true, hp: 160, color: 0x4a8ab0 },
    'A round wooden tub of murky green water on a striped skirt, a ring of yellow tin ducks floating round it on a current (one is a rubber rat), hook-poles in a rack, a tiny sign "HOOK-A-DUCK".'),
  T('Coconut shy', 2, 1, 'cbCoconutShy', 'coconutShy', 'attraction', { instanced: true, blocksMove: true, cover: true, hp: 120, color: 0xa07a48 },
    'A shy: a canvas back-drop, a row of iron cups on posts holding coconuts (and one skull), a rope line, a basket of wooden balls, a sign "THREE SHIES A PENNY".'),
  T('Fortune booth', 2, 2, 'cbFortuneBooth', 'fortuneBooth', 'attraction', { blocksMove: true, blocksLos: true, losHeight: 3, hp: 250, color: 0x5a2a6a },
    'A tiny painted kiosk with a domed roof, a glass front and inside a mechanical fortune-teller automaton (a turbaned head, a crystal ball, a moving hand) that dispenses cards from a slot.'),
  T('Pop-gun gallery', 2, 1, 'cbPopGunGallery', 'popGunGallery', 'attraction', { blocksMove: true, cover: true, hp: 120, color: 0x8a3a3a },
    'A little shooting stall: a counter with chained cork-guns, a back-board of tin ducks and rats sliding on a belt, bells and targets.'),
  T('Strongman\'s weights', 2, 1, 'cbWeightRack', 'weightRack', 'attraction', { blocksMove: true, cover: true, color: 0x3a3a3a },
    'A rack of iron dumbbells and globe-barbells painted with numbers ("500", "1000"), a chalk bowl and a carpet, by a painted board of the Iron-Lifter Strongman.'),
  // ---- food stalls ----
  T('Popcorn cart', 2, 1, 'cbPopcornCart', 'popcornCart', 'food', { instanced: true, blocksMove: true, cover: true, hp: 100, food: true, color: 0xe8d070 },
    'A red-and-white wheeled popcorn cart with a glass case brimming with popcorn, a brass kettle popping inside, a striped awning and paper cones.'),
  T('Candy-floss stall', 2, 1, 'cbFlossStall', 'candyFlossStall', 'food', { instanced: true, blocksMove: true, cover: true, hp: 100, food: true, color: 0xe8a0c0 },
    'A pink-and-white kiosk with a spinning floss pan under a dome, sticks of pink and sickly-green floss in racks, a hand-painted cloud sign.'),
  T('Sausage-griddle stall', 2, 1, 'cbSausageStall', 'sausageStall', 'food', { instanced: true, blocksMove: true, cover: true, hp: 120, food: true, color: 0xa04a3a },
    'A greasy griddle wagon: a smoking black hot-plate of sausages (some suspicious), strings of links hanging from the awning, a grimy tin chimney, a mustard pot and onions.'),
  T('Toffee-apple stall', 2, 1, 'cbToffeeStall', 'toffeeAppleStall', 'food', { instanced: true, blocksMove: true, cover: true, hp: 100, food: true, color: 0xb83a2a },
    'A stall with trays of glossy red toffee apples on sticks (and a few green, wormy ones), a copper pan of bubbling toffee on a brazier, a sign of an apple with a grinning face.'),
  T('Trestle benches', 3, 1, 'cbTrestleBenches', 'trestleBenches', 'food', { instanced: true, cover: true, color: 0x7a5a36 },
    'A long trestle table with two benches, littered with paper cones, cups, gnawed bones and a spilled jug: low cover, walkable round.'),
  // ---- set dressing ----
  T('Entrance arch', 4, 2, 'cbEntranceArch', 'entranceArch', 'dressing', { color: 0xc8402a },
    'A grand carnival entrance arch spanning a lane: two striped pillars with globe finials holding a curved signboard lettered "CARNIVAL OF CHAOS" in light bulbs, a jester\'s grinning face at the keystone, bunting hanging. Walk-through.'),
  T('Light-string pole', 1, 1, 'cbLightPole', 'lightPole', 'dressing', { instanced: true, blocksMove: true, color: 0x5a4a3a },
    'A tall wooden pole with a crosspiece, strings of coloured glass lamps (red, gold, green, some broken) sagging from it to the next pole, a lantern at the top. Thin: it does not block sight.'),
  T('Pennant mast', 1, 1, 'cbPennantMast', 'pennantMast', 'dressing', { instanced: true, blocksMove: true, color: 0xb02a26 },
    'A striped flag-mast with a long swallow-tailed carnival pennant and a string of triangular bunting flags running off it; a gilt ball on top.'),
  T('Menagerie cage', 3, 1, 'cbMenagerieCage', 'menagerieCage', 'dressing', { instanced: true, blocksMove: true, cover: true, hp: 350, color: 0x5a3a5a },
    'A static barred show cage on blocks (no wheels), straw on the floor, a placard "THE FEN-WOLF" and a slumped beast behind the bars, a feed bucket and a padlocked door.'),
  T('Steam calliope', 2, 2, 'cbCalliope', 'calliopeOrgan', 'dressing', { blocksMove: true, blocksLos: true, losHeight: 2, hp: 300, color: 0xc8a040 },
    'A standing steam organ: a bank of brass whistle-pipes in a gilt and red-lacquered case carved with masks and cherubs, puffing little clouds of steam, a drum and cymbals worked by cranks, a brass boiler behind.'),
  T('Ticket arch', 4, 2, 'cbTicketArch', 'ticketArch', 'dressing', { cover: true, color: 0xd8b84a },
    'A low turnstile arch over a path: two little ticket kiosks joined by a painted header "ADMIT ONE", wooden turnstile bars between them, a box of torn tickets. Low cover, walk-through.'),
  T('Rubbish heap', 2, 2, 'cbTrashHeap', 'trashHeap', 'dressing', { instanced: true, cover: true, color: 0x6a5a3a },
    'A heap of carnival rubbish: crushed paper cones, broken balloons, a smashed doll, rotten apples, bones, a split barrel and flies. Walkable low cover.'),
  T('Barrel stack', 1, 1, 'cbCarnBarrels', 'carnBarrels', 'dressing', { instanced: true, blocksMove: true, cover: true, hp: 60, color: 0x7a5a36 },
    'A pyramid of three iron-hooped barrels stamped with a skull and "BILE", one leaking green.'),
  T('Prop crates', 1, 1, 'cbCarnCrates', 'carnCrates', 'dressing', { instanced: true, blocksMove: true, cover: true, hp: 60, color: 0xa07a48 },
    'A stack of painted prop crates stencilled "FRAGILE - LIVE ACT", a coil of rope and a juggling club on top.'),
  T('Troupe caravan', 3, 1, 'cbTroupeCaravan', 'troupeCaravan', 'dressing', { instanced: true, blocksMove: true, cover: true, hp: 350, color: 0x6a2a6a },
    'A gypsy-style living wagon: a curved barrel roof, carved and painted panels (red, green, gold), a little chimney, a door at the back with steps folded down, a lantern; unhitched, shafts on the ground.'),
  T('Balloon seller', 1, 1, 'cbBalloonSeller', 'balloonSeller', 'dressing', { instanced: true, blocksMove: true, color: 0xc8402a },
    'A post with a bunch of a dozen coloured balloons tied to it (one a pustule), a little cart at the base with a pump.'),
];
export const TROUPE_STRUCTURES = Object.fromEntries(STRUCTS.map(([id, def]) => [id, def]));
/** id -> the modelling description (for the model phase) */
export const TROUPE_STRUCTURE_DESC = Object.fromEntries(STRUCTS.map(([id, , desc]) => [id, desc]));
