# Thousand Battles

A browser battle simulator in the style of "1,000 simulations" videos. Pick units
and quantities for two sides, build a map, watch one battle in 3D, or run 100 or
1,000 seeded battles in Web Workers and get a result card with win rate, average
survivors and a survivors histogram.

Everything is plain ES modules plus Three.js from a CDN. There is no build step.

```sh
cd battle-sim
python3 -m http.server 8000   # any static server works
# open http://localhost:8000
```

## Modes

| Mode | What happens |
| --- | --- |
| Field battle | Two armies deploy on opposite edges. A side set to *Defend* holds until the enemy closes in. |
| Island assault | Side A starts on landing craft (6 per boat) and sails for the beach. Defenders' archers and mages fire on the boats; a boat sunk before landing drowns everyone aboard. Ranged passengers can fire back from the boat. The ramp drops on landing and troops disembark onto free tiles. |
| Naval | Ships fire broadsides only at targets within ±35° of the beam, reload each side separately, lose crew as hull takes damage (fewer crew means slower sailing and fewer guns), and board ships with a much weaker crew to capture them. Sea creatures bite, ram, grapple, ink, charm and submerge. Island forts (shore battery, mortar battery, harpoon tower, sea fort) fire in every direction and can be stormed by a ship whose crew outnumbers the garrison. |

Land maps come in eight shapes (plains, island, coastline, harbor bay, archipelago, river with fords, lake, strait)
and six kinds of land (temperate, frozen north, desert, swamp, volcanic, jungle). In land battles either side can
bring **fire-support ships** that sail the deep water, bombard guns, troops, landing craft and enemy walls, and duel
with shore guns.

## Guns, castles and flight

- **Crewed guns**: cannon, ballista, mortar, shore battery and harpoon gun fire for whichever side has troops next to
  them and no enemies there. Kill the crew and step up to capture the gun. Mortars fire over walls with a dead zone up
  close; ballistae and harpoons can hit flying units; cannons, mortars and batteries batter nearby buildings.
- **Levels**: every tile has a height. Units step up or down one level at a time (ladders on watchtowers and bastions
  allow any). Castle stairs are level 1, wall-walks level 2, towers level 3. Melee can't reach more than one level
  up or down; shooters gain a tile of range per level and see over anything lower than themselves.
- **Destructible buildings**: anything with hit points can be broken. Pathfinding prices each breakable tile by how long
  it takes to break, so troops go around when that is faster and smash through when it is not. Rams and sappers
  (siege role) head straight for gates and walls; big brutes carry a siege multiplier. Rubble gives cover, and units
  standing on a collapsing wall fall and take damage. Gates open only for their owner.
- **Castle builder**: one tap places a whole castle (corner towers, wall-walks, gate, stairs, and a keep in the large size).
  Defending shooters climb onto the walls and towers and stay there.
- **Flying units** (griffon riders, harpies, gargoyles, vampire bats, imps, dragons) ignore terrain. Ground melee can
  only hit them in the moment they swoop down to strike, and after about two and a half minutes aloft they must land
  and rest.
- Healers carry 20 heals by default (`charges`), so healing duels can't stall a battle forever.

## Combat model (land)

The game runs on 0.6 s ticks and uses the classic MMO formulas:

- Attack roll `(level + 9) × (attack bonus + 64)` for the unit's style (melee, ranged or magic).
- Defence roll `(defence + 9) × (style defence bonus + 64)`; magic is defended with the target's magic level.
- Hit chance `1 − (D + 2) / (2(A + 1))` when A > D, otherwise `A / (2(D + 1))`.
- Melee and ranged max hit `⌊0.5 + (str + 9) × (str bonus + 64) / 640⌋`; magic units use `maxHit`.
- Damage is uniform from 0 to max hit. Projectiles land after a distance-based delay, and units avoid
  overkill by tracking damage already in flight.
- Terrain: walls block movement and sight, barricades/sandbags/boulders give +35% defence against
  shots that cross them, towers and gatehouses give shooters +2 range and +10% defence.

## Squad tactics

Units are grouped into squads of up to 8 of the same type. Each squad picks a role from its stats:

- **Frontline** melee advances on the nearest enemy squad.
- **Skirmishers** (fast melee: cavalry, wolves, ghouls) swing around the map edge to hit enemy archers and casters behind their line.
- **Artillery** (ranged and magic) advances to range, holds, and steps back from melee between shots.
- **Support** (healers) follows the most battered friendly squad and heals the weakest ally in range.
- Each squad picks a focus target (lowest effective HP) so its members concentrate fire.
- A squad reduced to a third of its strength while its side is losing falls back and merges into a healthier squad of the same role.

Pathing uses breadth-first flow fields over the grid, shared per target squad and refreshed every few ticks.

## Your own 3D models

**Your 3D models** in the app assigns a model file to any unit, ship, creature or building. Select the model file
together with every file it references:

| Format | Select together |
| --- | --- |
| `.glb` | just the file |
| `.gltf` | the `.gltf`, its `.bin` files and textures |
| `.obj` | the `.obj`, its `.mtl` and textures |
| `.ply` | just the file (vertex colours are used) |
| `.fbx` | the file and any textures |

These are the formats common model exporters write, so models you export with your own tools can be loaded as long as
you have the rights to use them. Nothing reads game files directly. Models are scaled to the unit (by height) or to the
footprint (ships, creatures, buildings). **Up axis** fixes exports that are Z-up or upside down, and **Turn** fixes facing.
Animation clips whose names contain walk/run, attack/hit/cast, death/die and idle/stand play automatically.
Models are stored in the browser's IndexedDB and never leave the device.

### Model library

Under **Your 3D models**, **Add folder** reads a whole folder of exported models (each model keeps the `.bin`, `.mtl`
and texture files it references), and the search box filters the library by file name or path. **Assign** puts a model
on the selected target. **Auto-match** replaces every unit, ship, creature and building whose name matches a file name;
a `mapping.json` in the folder sets the pairing explicitly:

```json
{ "my_knight.glb": "knight", "big_wall.obj": "struct:castleWall", "war_galley.glb": "galleon" }
```

Target ids are the keys in `src/data/units.js`, `src/data/naval.js`, and `struct:` plus a key from `src/data/structures.js`.

## Zeppelins, command and supply

- **War zeppelins**, one per faction (add them from the army list under *Zeppelins*): broadsides and bombs,
  a hangar that launches gliders, gyrocopters or the faction's own fliers, drop pods of shock troops, and
  ladders that lift hard-pressed troops out and set them down behind the lines. Each needs a crew. Enemy
  airships close, grapple and board; fliers can kill the crew and take the ship. Damage shows on the hull,
  and a wreck stays where it falls. A friendly **zeppelin tower** repairs and re-crews ships moored near it.
- **Command.** Units have ranks (Recruit, Veteran, Sergeant, Captain) and are promoted for kills. Each side
  has commanders who carry a standard. A squad that breaks, or loses its commander, falls back to the nearest
  rally point or commander, re-forms and returns.
- **Supply and engineers.** Stores come ashore from landing craft and ships, are flown in on zeppelin supply
  runs, or stand in rail wagons (every preset army on land has a supply line). Archers, crossbowmen and
  slingers carry 40 shots and medics a set number of dressings; both refill at a stocked point, and fight at
  half strength when they cannot. Each squad sets its own rally point. Engineers haul them to beachheads, rally points and forts and build what the situation calls for
  (breastworks, ballistae against fliers, cannon, aid tents, watchtowers), and repair damaged buildings and
  guns. Vanguards guard the supply chain and raid the enemy's; medics go to the wounded of their own squad first.
- **Damage and the dead.** Buildings and guns show two stages of damage before they fall; bodies stay on the field.
- **Landing craft** have a crew of three and a bow gun, and can be placed on any open water.
- **Editing.** Place troops in formation (block, line, column, wedge, hollow square, circle), and move or
  delete any group, including troops from the army list.
- **Generated scenarios** (Scenario → Generate): a village, fort, castle, city, coastal town, harbour city or
  island stronghold laid out in the defending faction's own building style, on maps up to 128 tiles, with docks,
  mooring towers, hangars, workshops and a rail supply line.

- **Deaths and matched combat.** How a soldier falls depends on what killed him and from where: thrown back by
  a blow from the front, pitched forward when cut down from behind, sideways when taken in the flank, to his
  knees, or flung by a blast. Bodies lie where and how they fell. Two evenly sized melee fighters toe to toe
  play parries, hits and killing blows together.
- **Fracture.** Damaged buildings break into chunks (cell pattern from the three-pinata library, loaded from
  the CDN) that fall as damage mounts and stay as rubble; repairs set them back.
- **Sailing.** Naval battles have a wind (arrow and streaks on the sea). Ships are slow close-hauled, cannot
  sail into the wind's eye and tack instead, shoot better from windward, rake for extra damage through bow
  or stern, and lose way as their rigging is shot up. Oared craft and beasts ignore the wind.
- **War beasts** (Siege Crab, War Serpent, Leviathan Ark, in the ship lists): crewed sea creatures with a
  fighting tower. They fight as ships at sea; in land battles they swim to the enemy shore and land troops,
  stores and, for the crab and the ark, a siege weapon.

- **Bigger maps, drier feet.** Preset land maps are 72 to 128 tiles across and sea battles 210 by 135; generated
  sites run from 96 to 160. Soldiers on foot keep out of all water: rivers are crossed at gravel fords, and
  straits and island chains are joined by tidal sandbars. Rally points are never set in water. Units glide
  between tiles, cut corners, keep their own spot in the rank and stride by the ground they cover.

- **Generate map** (the button in the run bar) builds a new map in one press. Towns have districts: a market
  square with hall and stalls, bank, inns, gardens, fountain, barracks, a temple quarter with its graveyard,
  shrines, an alchemist's laboratory (which explodes when destroyed), dock houses and a palace. Inns and temples
  heal troops of the side that holds them; market halls and dock houses hold stores.
- **Cities on levels.** Cities and castles have an upper town on a terrace and a higher terrace for the palace,
  reached by elevated timber walkways from the wall-walk, a rail viaduct with supply wagons, stone bridges over
  rivers, and a cable car that carries stores up from the square. All of them can be destroyed.

- **Faction towns.** Every faction builds in its own look: goblin scrap and hide, undead bone and black stone,
  demon basalt and brass, beastfolk timber and bone, elemental crystal, dragon-roost rock. Each also has
  buildings only it raises (goblin scrap huts, war drums and breweries; undead crypts, bone spires and charnel
  houses; demon forges, obelisks and pit gates; beast yurts, totems and bone pits; elemental crystal spires,
  monoliths and stone rings; dragon nests, perches and hoards).
- **More troops.** 21 further unit types (pikemen, scouts, grenadiers, war priests, goblin spearmen and bombers,
  troll shamans, wights, banshees, plague bearers, alpha wolves, broodmothers, ogre magi, frost golems, storm
  elementals, hellhounds, cultists, hell knights, kobolds, dragon knights, whelps).
- **Specialisations.** On reaching Veteran a soldier takes one of his kind's trades (an archer becomes a
  Sharpshooter, Fire archer or Quickshot; a wraith a Restless or Soul-leech, and so on), which shifts his
  stats and shows in the tooltip.
- **Under the walkways.** Troops arriving at ground level pass beneath walkways and viaducts; those coming off
  a wall or terrace cross on top.

## Lords of the deep

Nine great sea monsters that any fleet may bind or ally with (add them from the ship list in a naval battle):

- **Triton**, a giant sea-god with a trident: calls up tidal waves that batter, throw back and slow ships, and
  sweeps hands off their decks. He will not sail with the Shadow-Kin, the Ironbound, the Endless Screaming or
  the Greenhide Hordes, and leaves a fleet that includes their ships.
- **Sea Elemental**, a living waterspout: washes crews overboard and takes about an eighth of the harm from
  cannon; other monsters and magic hurt it normally.
- **Kraken**: wraps a ship, crushes her and drags her under when she is nearly broken; ink and sweeping arms.
- **Sea Dragon**, finned and wingless: a cone of scalding fire that burns hulls and rigging.
- **Megalodon**: goes into a frenzy against a wounded ship and snatches sailors.
- **Ironshell Colossus**, an armoured giant crab: shrugs off much of a broadside and shears weakened hulls in two.
- **Abyssal Maw**, a deep-sea fish that is mostly jaw: swallows small damaged craft whole and drags larger ones down.
- **Great Coil Serpent**: constricts and batters.
- **Horned Behemoth**, a whale with a spiral horn: devastating rams that leave a ship taking water.

### Beasts of the ancient seas

Ten prehistoric hunters, also in the ship list of a naval battle:

- **Dunkleosteus**, the armoured bone-shearer: armour does not count against its bite, and ironclad plate only
  makes it bite harder.
- **Leedsichthys**, the gilded giant: slow, with by far the most hit points in the sea; enemy ships near it
  shoot at it before anything behind it.
- **Tylosaurus**, the mottled mosasaur: fast, sweeps decks with its tail and drags crew overboard.
- **Shonisaurus**, the red-backed ichthyosaur: its ram grows with every tile of straight run before impact.
- **Kronosaurus**, the pliosaur: the heaviest bite in the sea, and a chance to break a weakened ship's back outright.
- **Elasmosaurus**, the serpent-neck: strikes from seven tiles away, taking crew rather than hull.
- **Tusoteuthis**, the scarlet squid: fouls a ship's rudder from medium range so she cannot turn, then closes to crush.
- **Orthoceras**, the cone-shelled lancer: moves only in straight jet bursts and punches through armour.
- **Xiphactinus**, the fang-fish: weak alone; bites harder for each of its kind nearby, goes for damaged ships
  and cripples oared ones. Add two or three.
- **Styxosaurus**, the stinger-neck: fast, rears up to snatch topmen from the rigging. (There are no fliers in
  sea battles yet, so its anti-flier role is not in the game.)

### Generated sea battles, the frozen sea and diving boats

- **Generate on the sea.** In Naval mode, *Generate* (or *Generate map*, or the place "Sea battle") builds a sea
  battle: islands large and small, the defender's islands fortified with shore batteries, mortars, harpoon
  towers or a sea fort (the attacker sometimes holds one too), two fleets drawn from the chosen factions' own
  hulls, a diving boat or two each, and sea monsters bound to each fleet. The attacker gets a larger fleet to
  pay for the forts it must face.
- **The frozen sea.** Northern factions usually fight in it, others sometimes: fields of pack ice and drifting
  bergs that ships must steer round (ice-breaking hulls go through, sea creatures swim beneath, a submerged
  boat passes under), snow-covered islands, penguin colonies on the ice and shores, and the hunters of cold
  water: the **Tusk-Lord Walrus**, **Killer Whales** and **Narwhals** in pods, the **Rime Kraken**, the
  **Polar Serpent** whose frost breath slows ships and their gun crews, and the **Berg Titan**, a living iceberg.
- **Diving boats.** Every faction has an undersea unit. Boat-building peoples have a submersible in their own
  colours: it goes under as it closes (nothing can aim at it then), comes up within range and looses a torpedo
  ahead, which counts well under half the target's armour and leaves her taking water. Peoples who build no
  such thing send a beast instead: the Cloven a Tylosaurus, the Gorge-Tribes a Kronosaurus, the Mist-Cloaked
  Isles an Elasmosaurus, the Fimbulwinter Raiders a Polar Serpent, the Verdant Host a Great Coil Serpent, the
  Xibalbans a Shonisaurus, the Endless Screaming an Abyssal Maw, and Beasts, Elementals and Dragons a
  Megalodon, a Sea Elemental and a Sea Dragon.

### Six seas

A generated sea battle takes its sea from the lands of the two factions, or from the **Sea** picker beside
*Place*: the grey sea (temperate), the frozen sea, the burning coast (desert), the drowned marshes (swamp), the
sea of fire (volcanic) or the green lagoons (jungle). Each has its own water and sky, its own islands, its own
hunters in the water, and its own life and buildings ashore.

- **Hunters by sea.** Besides the monsters above: Cinder Serpents and Magma Crabs in volcanic water, Bog
  Lurkers and Mire Eels in the marshes, Coral Drakes and Dune Crabs on desert reefs, River Tyrants and Lagoon
  Stranglers in the lagoons.
- **The sea of fire.** One or two islands are live volcanoes. Each rumbles, then erupts for a spell, throwing
  molten rock up to thirty tiles: it damages whatever it lands on, of either fleet, and sets ships alight.
- **Islands.** Every island is dressed for its sea, and the largest carries a settlement: a jungle village on
  stilts (tribal hall, shaman's hut, market, cookhouse, barracks, boar pen, watch towers, gatehouse and
  boardwalk) among palms, banana trees, banyans and mangroves, with boars, macaws, monkeys, crocodiles, frogs
  and snakes; a lighthouse, windmill and cottages on the grey sea; an oasis camp with camels on the burning
  coast; stilt shacks and fireflies in the marshes; ash-buried ruins under the volcano. (`src/render/seaset.js`
  lays them out; the pieces are in `src/render/props/jungleset.js`, `seascapes.js` and `arctic.js`.)

### Fleet roles

Every realm's fleet now sails six kinds of working ship beside its line of battle, each in the realm's own
hulls and colours (`src/engine/fleetroles.js`, hulls in `src/data/naval.js`). A generated fleet spends about
half its money on the line and the rest on the supporting roles, with more mortars and landing barges when the
enemy holds forts.

**How a sea fight goes.**
- **Formation.** Ships of the line close in column, each in the wake of the one ahead. Once in range the whole fleet wheels
  round the enemy the same way, guns run out on the inboard side, and it concentrates on its leader's mark.
- **Masts and chain shot.** Every sailing ship carries one to four masts. Chain shot and plunging deck-mortar shells
  cut her rig away, and her masts fall one by one.
- **Boarding.** A ship still fit to fight sheers off from enemy hulls; nobody boards her. Once she is dismasted, shot to
  a wreck, or has lost her oars or engines, she lies helpless and the boarders and troop ships go for her.
- **Ramming.** The ram is a finishing stroke. It is used on a crippled or grappled hull, a badly wrecked one, or one
  caught beam-on while reloading, after a long straight run.

- **Line-breakers** (cutters to men-o'-war). Round shot from mid range, heavy shot at close range (a short
  supply that ignores much of the armour), chain shot at a fleeing or full-rigged target to strip her sails,
  swivel guns against boarders and beasts. Frigates and men-o'-war ram: the blow builds over a straight run in
  open deep water. Shoals, reefs and narrow water slow their turns and can run them aground.
- **Leviathan hunters.** Harpoons that tether a beast so it cannot dive, depth charges that force a submerged
  one up, swivel guns aimed at weak points, fire barrels dropped astern on a pursuer. They picket the flanks
  and fall back behind the line when enemy warships close.
- **Bomb-ketches.** Long-range mortars that lob shells over islands and masts. Calm water, an anchorage, a
  flier spotting overhead or a fixed target (a fort) steady their aim; a rough sea throws it off. They keep to
  the rear, flee anything that comes close, and drop fire barrels astern.
- **Sky-carriers and flak ships.** Carriers stay far back and launch squadrons of fliers (gliders or gyros
  for realms that build airships, tamed winged beasts for the rest). Squadrons strafe crews, set rigging alight,
  hunt bomb-ketches and carriers, and spot for the mortars. Flak ships hold the fleet's centre over the flagships
  and shred squadrons and flying beasts with rapid fire. Islands block direct fire; mortars arc over them.
- **Supply flagships.** Sail just behind the line inside a ring of escorts. They repair hulls, pass across
  heavy shot, shells and fresh hands, steady nearby crews (faster reloads), and lay alongside crippled enemy
  ships to board and take them.
- **Landing barges.** Flat-bottomed, so shoals do not stop them. They hold back until the enemy line is
  broken, then run for the nearest fort under their swivel guns, beach and storm it.

Battles move through phases: opening (hunters sweep, scouts and mortars range in), closing (chain shot,
broadsides, flak against the first squadrons), brawl and capture (rams, heavy shot, boarding) and, once
the sea is won, the coastal assault. When a side's line is gone, its support ships fight for themselves.

**Ships you can see the crews of.** Every hull is drawn half again as large as before, and airships too, so
the hands on deck show: small sailors in the side's colour, fewer as the crew is killed. Each role carries its
fittings on deck (mortars, a flight deck with parked fliers, flak mounts, a bow harpoon gun, stores and a
command banner, a bow ramp, a bronze ram). Tethers, fire barrels, depth charges, chain shot, flak bursts and
squadrons in the air all show in the battle.

### Every realm's own fleet and sky

Each realm sails seven ships of its own design, one for each role: a ship of the line plus the six
supporting roles above, with their own names, looks and arts (`src/data/fleets/`; hover a ship in the army
list to read what it does). The arts include:

- **Gunnery:** shot that punches through one hull into the next, beams, turrets that bear all round,
  fire, plague, overcharged broadsides that sometimes burst a gun, and a wedge that grows stronger with
  each friend beside her.
- **Ramming:** drills, prow blades that take no harm, grapnels and maws that lock both ships for a
  boarding fight, rudder-fouling rams, and hulls towed by harnessed sea-beasts.
- **Hulls:** low hulls that enemy guns overshoot, hulls hard to board, oars, wind-runners, magic wards,
  and hulls that hover over the shoals.
- **Hunters:** harpoon lines with powder kegs, wounds that will not close, beasts scared off, held fast or
  frozen, poison, lures, sludge, swarming skiffs, beasts turned on their own side, and crews that haul a
  beast alongside to hack at it.
- **Siege:** incendiary shells, rocket salvoes, fort-breakers, terror, briars, acid, stunning blasts,
  quick or colossal guns, anchor-claws, and fire-ships that run at the biggest enemy and burst.
- **Sky:** sky guns with nets, snipers or poison, and interceptor screens; squadrons of the realm's own
  fliers (griffons, pegasi, gyros, carpets, kites, bats, dragons...).
- **Supply:** auras of wards, fog, mending, fresh hands, faster reloads, dispelling, a lulling song that
  slows the enemy, wind, boarding fury, the slain rising to crew the fleet, and hulks that explode as
  they sink.
- **Landing:** craft that pass through reefs, slip in unseen, charge the walls or strike the garrison
  the moment they beach.

In the sky, realms that build airships fly their own:

- iron sky-dreadnoughts, comet-galleons and lantern-pagodas;
- rat-hide gunships whose gasbags burst into fireballs;
- sail-and-rune-ring skycutters, crystal spires, lamp-borne dhows and ornithopter arks.

Realms that will not build them send a great beast into the same slot instead: griffons, wyverns,
sky-serpents, giant bats and flies, rocs, vultures, a winged sphinx, a manticore, crows that bring fog,
dragons and more, ridden by their crews. Sky arts include:

- iron bulwarks and fog round the airship;
- volatile gasbags;
- breath of fire, acid, frost, plague, warp, light or sound;
- shrieks that unnerve crews and fliers;
- regeneration and a petrifying gaze;
- rocket racks and blinding flares, and gyroscopes or wizards that steady the guns;
- dives, and talons that pluck soldiers from the ranks;
- swarms of carpets or harpies;
- beasts that fight on alone when their riders fall (`src/data/fleets/sky.js`).

### Ships, airships and crews at the quality of the ground units

**Sculpted models.** The realm fleets, sky units, fliers and crews are built with the same sculpting pipeline
as the ground soldiers:

- figureheads and towed sea-beasts are full sculpts, and deck machines and buildings have finished timber,
  stone and metal;
- sky-beasts are the game's own sculpted monsters with the realm's pilot and tack;
- airships have stitched, gored envelopes, lapstrake gondolas and sculpted engines;
- every crew is made of the realm's real soldiers, baked in fourteen deck poses (stand, haul, man the gun,
  brace, attack, cheer...) at three distances.

**Damage.** Damage builds up where the shots land:

- shot holes, scorch and smoke;
- then ragged breaches showing the ribs, a mast down over the side, charred and smashed deck work, a list
  and fire spreading along the deck;
- then a dismasted, burning wreck.

**Ships going down.** A ship that goes down:

- loses her masts and loose pieces as floating wreckage;
- scatters planks, barrels and swimmers;
- blows her magazine if she carried powder or fire;
- lists and goes under by the bow or stern into a whirlpool, leaving an oil slick.

**Airships and sky-beasts.** Airships burn with their bags collapsing and fall nose-down, shedding pieces,
to crash in fire and dust (or a splash and a floating wreck). Sky-beasts fall limp and lie where they land.

### High-detail ships, fliers and crews, and their animations

Every designed ship, sky unit, carrier flier and deck crew is modelled in detail: planked and plated hulls,
rigged and seamed sails, sculpted figureheads and towed beasts, deck machines that move, sculpted sky-beasts
with saddles and howdahs, and crews of the realm's own folk at work on deck. Each realm's style (materials,
carved motifs, emblem, figurehead, lanterns, banners, roofs) runs through all of them (`src/render/parts/
realmStyle.js`, `src/render/sky/style.js`). Six levels of detail keep big battles smooth.

Battles animate what the engine does:

- **Boarding.** Grapnels are thrown and hauled taut and planks dropped across. Boarders leap, swing or run
  over and fight at the rail; the fallen drop into the sea. A taken ship strikes her colours.
- **Grapples and rams.** Grapples bring chains and closing maws; rams bring splinter bursts and rocking hulls.
- **Shots and arts.** Each kind of shot and each ship art has its own effect.
- **Lasting states.** Fire, plague, wards, fog, lulls, wind, ice, briars, fouled rudders, anchors and hovering
  glows show for as long as they last.
- **Squadrons** dive on their strafing runs.
- **Sky units** breathe, shriek, dive and snatch, drop bombs from opened bays and board each other.

Models react to what happens to them through their own action hooks (`userData.actions`). The effects are in
`src/render/fleetFx.js`.

### Air arms and sky-behemoths

Every faction (all 44 realms and the seven original factions) has eight kinds of aircraft and one colossal
sky-behemoth (`src/data/air/`).

**The eight aircraft roles** (`src/engine/airwing.js`):

- **transports** drop troops and supply crates at the front and lift out surrounded soldiers;
- **bombers** lay sticks of bombs on walls, guns, ships and massed troops;
- **fighters** hunt enemy fliers;
- **close-support aircraft** strafe and rocket the ranks;
- **monster-hunters** harpoon and pin dragons and giants;
- **anti-ship aircraft** torpedo and dive-bomb ships and sea-beasts;
- **assault wings** dive into formations or drop shock troops;
- **escorts** guard their airships, intercepting fliers and shooting down bombs.

**What they look like.** They are sculpted to the quality of the ground units: 26 flying mounts with riders,
and machines crewed by the faction's own soldiers (gyros, gyrobombers, gliders, ornithopters, kites, balloons,
dirigibles, lanterns, sky-skiffs, chariots, cages, pods, carpets, discs, constructs, spirits and swarms). Each
carries its role's gear: bomb racks, torpedoes, harpoon guns, rocket pods, cages and crates.

**Behemoths** (`src/engine/behemoth.js`, `src/render/behemoth/`) are floating fortresses three to six times
the size of a zeppelin. Their forms are galleons under great envelopes, citadels, torn-up islands, crags,
scrap hulks, pyramids, cathedrals, spires, palaces, and living beasts. Each has eight abilities drawn from
broadsides, beams, barrages, carpet bombing, meteors, hangars, drop pods, teleports, extraction, supply drops,
point defence, snipers, flares, wards, phasing, camouflage, auras, healing, raising the dead, poison clouds,
sonic shocks, gales, lightning, harpoons and swarms, each animated from its own fixtures on the model.

**In battle.** Generated land battles bring an air wing for each side, and city, harbour and great-map battles
bring a behemoth. At sea, carriers launch their faction's anti-ship and fighter aircraft.

### The Festering Gardens of Morbus

**The roster.** The plague realm fields 22 sculpted units in four groups.

- **Lords and leaders:**
  - the colossal Grandsire of Rot, with cleaver, skull flail and spilling entrails;
  - the one-eyed Pox-Herald, wreathed in miasma;
  - the Gut-Piper, whose gut-sac bagpipes whip its kin into a frenzy;
  - the many-mouthed Blight-Tallier, who drives the line on;
  - the antlered Lord of Mould;
  - the Mire-Sorcerer, whose spore-fog blinds.
- **The line:**
  - Rot-Tallymen;
  - giggling Mite-Swarms;
  - mutated Bloat-Kings;
  - Fever-Thralls;
  - the Festering Guard behind slime-coated tower shields;
  - the Warped Forsaken.
- **Riders and beasts:**
  - Rot-Fly Riders and armoured Bloat-Wing Lords;
  - Mire-Knights on swollen steeds;
  - the bounding Bog-Hound;
  - the Pox-Toad, which can swallow a soldier whole;
  - the thrashing Rot-Spawn;
  - the six-legged Mire-Crab Engine;
  - the acid-breathing Fen-Wyrm.
- **Engines and shrines:** the Bile-Thrower and the walking Gnarl-Shrine, which mends its kin.

**New abilities.** The roster brings new abilities to the engine: auras of miasma, spores, frenzy, inspiration and mending, and swallowing whole.

**The look.** Every plague unit was re-sculpted from painted-miniature references:
- **Lords:**
  - the Grandsire's skin hangs like a robe, with antlers and a fanged belly maw of purple tentacles;
  - the herald and piper are carnival jesters with hoods, bells, a banner frame and a three-faced crown;
  - the Mire-Sorcerer rides a giant rot-snail with a dead tree on its shell.
- **Fliers:** the Rot-Fly hovers nose-up on four holed wings, with a fanged belly maw.
- **Beasts:** the Bog-Hound carries orange spore pods, and the Rot-Spawn has a crown of tube tentacles.
- **The Gnarl-Shrine:** it now stalks on root-and-bone stilts.

Every model also fits a strict size budget, so big plague armies stay light enough for phones:
- foot soldiers and characters: at most 35,000 triangles;
- beasts and riders: at most 60,000;
- colossi: at most 80,000.

## The land

- **Hills and cliffs.** Dry land rolls into hills up to about three tiles high, with flat-topped heights
  edged by cliffs. Cliffs cannot be climbed: armies go round them or up the slopes left through every cliff
  line, and a cliff that would cut part of the map off is opened. The ground stays level where anything is
  built and falls away to the shore. Generated maps have hills and cliffs; presets and hand-built maps get
  gentle hills only, so their balance is unchanged. (`generateRelief` in `src/engine/terrain.js`; a scenario
  sets `relief: { hills, cliffs }`.)
- **Ground.** The ground mesh is twice as fine as the tiles and painted by what is there: lush meadow, dry
  stretches, worn soil, paler cover on the heights, banded rock on steep ground and cliff faces, and a fine
  grain over all of it.
- **What grows on it.** Each land has its own cover, scattered in patches the way it grows: grass tufts, tall
  grass, flowers in seven colours, bushes, berry bushes, ferns, reeds along the water, lilies on the shallows,
  mushrooms, pebbles, stones, logs and stumps in temperate country; drifts, ice shards and dead trees in the
  north; cactus, dry shrubs and bones in the desert; reeds, ferns and dead trees in the swamp; obsidian
  shards and glowing lava cracks in volcanic land; broad-leaved plants and ferns in the jungle; and boulders
  along every cliff line. Density follows the graphics setting. (`src/render/groundcover.js`.)

## Rally points and generals

Land battles and island assaults are fought over **rally points at fixed places** (the tall banners, each with
a ring marking the ground that must be held). Rules are in `src/engine/fronts.js`.

- **Whose they are.** An attacking army's points are fortified camps: breastworks, siege pieces and stores for
  the assault (a landing force has only the beaches it comes in on). A defender's are its headquarters in the
  middle of the place and a few lightly held posts, where its engineers raise what the fight calls for: shore
  batteries and harpoon guns while there is anything on the water, cannon and mortars against infantry,
  ballistae against fliers, then breastworks, an aid tent and a watchtower. Generated maps lay the points out;
  a map that names none gets two a side.
- **Taking one.** A point turns when only the other side's soldiers have stood on it for a while. It keeps
  half its stores.
- **Teams.** Part of each army is told off to hold its own points (half of a defender, about a fifth of an
  attacker, shooters first) and the rest to take the enemy's, a named point each. When a battle goes quiet,
  more are sent forward. A broken squad falls back to the nearest point its side still holds.
- **Generals.** Each faction has one (King, Tsar, Shogun, Great Warboss, Lich King and so on): a single soldier
  no bigger than his troops and worth a company of them, marked by a gold crown and ring. He keeps to his
  headquarters and moves to another point if it falls.
- **Winning.** Hold every rally point with the enemy general dead, or leave the enemy with nobody standing. At
  the time limit the side holding more points wins.
- **Medics** heal in the field. They do not carry the fallen: a soldier struck down is dead.

### Supply, camps and fortification
One resource, **Supply**, pays for everything:
- **Ammunition:** a shooter tops up from a stocked point.
- **Healing:** each heal a medic gives costs a little Supply.
- **Building and repairs.**
- **Artillery:** every shot from a crewed gun.

Supply is kept at rally points. Blasts, dragon breath and splash damage burn stockpiles, loose crates and tent stores.

**Camps raise themselves.** A held, quiet point with Supply to spare puts up its own camp, one tent at a time, each paid for from the stock:

| Tent | Effect |
|---|---|
| Commander's tent | The point holds longer, and a fallen commander is replaced |
| Barracks | Resting troops recover |
| Mess | Squads hold firm and the wounded mend faster |
| Medical tent | Makes Supply that any faction's medics can draw on; an engineer or medic rebuilds it |
| Carpenter's tent | Faster building and repairs |
| Stables | Mounted troops recover |

A point that keeps being fed and stays unbroken grows through four tiers: outpost, camp, fort and stronghold. Each tier adds a ring of palisades, breastworks, towers and a gate, with fallback lines inside. Defenders fall back ring by ring.

**Engineers** repair the works and build guns, rams and heavy fortifications. Ranged troops throw up sandbags and palisades. Marksmen and engineers raise watchtowers.

**Garrison and assault.** Vanguards and marksmen garrison the points they hold, manning towers and fallback lines. Everyone else is sent to take the enemy's points.

### Battlefield roles

| Role | Who | What they do |
|---|---|---|
| Marksmen and snipers | Long bows and guns | Longer range and harder hits; they hold the points |
| Anti-cavalry | Pikes and halberds | Brace against charges, break them, and step in front of riders heading for the archers |
| Scouts and saboteurs | Light troops | Wreck enemy works and tents, steal Supply, hunt the other side's scouts, and carry tribute to mercenaries |
| Big-game hunters | Harpoons, lances and slayers | Bonus against large foes; in quiet spells they hunt the beasts of the lairs |
| Medics | Healers | Stay with their squad and heal the worst hurt |
| Horse archers | Mounted shooters | Circle at bow range and draw the enemy on with feigned retreats |
| Heavy units | Size 2 and up | Shoulder lighter troops out of their way |

**Every army has the core trades.** A faction whose roster has no healer, picked shot, pike or beast-hunter of its own details a few ordinary soldiers to the work, as armies without engineers already did:
- field medics with a weaker heal;
- its best shooters as marksmen;
- its sturdiest foot as a wall against riders;
- its hardest hitters as hunters.

Armies with nothing that shoots simply have no marksmen.

### Waves, heroes and floating citadels
- **Waves.** In borderland wars and island campaigns each side has a cap on troops in the field. Below it, fresh mixed squads march in every minute or so, and they get stronger as the day goes on.
- **Support troops.** A steady trickle of engineers and medics reaches the rally points.
- **Heroes and champions.** Some waves are led by a named hero or champion.
- **Floating citadels.** The sky-behemoths arrive only after both sides have had time to fortify. They seek each other out for duels, and the victor gains a decisive edge. Flier squadrons and massed ground fire can still bring one down.

### Mercenaries and beast lairs
**Mercenary camps.** Neutral mercenary camps stand on many land maps.
- **The carnival:** the plague carnival of Morbus is the flagship camp. It has a strongbox ringed by caged wagons, a big top, sideshow booths, a ticket booth, a turning wheel, a balloon, a strength bell and a cannon act. Its company is made up of jesters, imp gangs, a ringmaster, strongmen, stilt-walkers and a cannon crew.
- **Other camps:** a free company, an ogre band and a beast-herd camp.
- **Hiring:** scouts carry Supply to a camp's tribute spot. The camp fights for whichever side has paid more in all, and changes sides only when it is outbid.
- **Raiding:** a side short of Supply may raid a hoard instead. Raiding makes that camp its enemy for good.
- **Guards** come back over time.

**Beast lairs.** Lairs native to the map's land send monsters out to carry off unguarded stockpiles and caches. Hunters track them down and take the hoard home.

### Campaign maps: the borderland and the island chain

With no place chosen, Generate makes a campaign map, 256 tiles a side (`site: 'region'` and `'isles'` in
`src/data/worldgen.js`, terrain from `regionLayout` in `src/engine/terrain.js`):

- **Borderland war.** Three villages, two forts and a walled city with its castle, strung along a river with
  fords and bridges, with a canal from the river to the city's dock quarter. The attackers' camps are on the
  western edge.
- **Island campaign.** Two villages and a fort on three islands joined by low-water causeways, and a fort, a
  village and the city on the mainland. Every wave of the landing force comes ashore in landing craft that steer
  round the islands to the next one the defenders still hold.

Every place has several rally points: its centre and an edge or gate, plus a fortified landing on the water
(a dock with sandbags and a gun). The city has five: the castle (the defenders' headquarters), the upper town,
and three lower districts. Roads join everything and are paved through the towns; walls carry guns on their
towers, and the defenders' shooters man the wall-walks near their posts.

The city is packed with houses. Its lower town is split into three districts by walls with gates (one in the
district and one across the boulevard). The upper town stands two storeys up on a platform reached by stairs and
by walkways from the district walls. A footbridge runs from the upper town to the castle's wall. When a walkway
or bridge is destroyed, everyone standing on it falls to their death.

Both armies come in four waves (`sides[i].waves`, `waveEvery` ticks apart). Each later wave marches in from its
own edge with fresh stores, or puts out in landing craft. The defenders start spread over all their rally
points, more at the headquarters and the landings. Both sides go for the enemy's landings first.

**Boats.** River boats, canal gondolas and (for the savage peoples) rafts run between the landings
(`scn.waterways`). Each side has its own boat on every line, and it runs only between landings that side holds:
take two of the enemy's landings and the line is yours. Boats load stores at the landing nearest their side's
edge, set them down where they are short, and ferry soldiers bound for a distant point. They can be holed and
sunk from the bank; anyone aboard who cannot reach the bank drowns.

### Trains, cable cars and balloons

Supply runs to a timetable on three kinds of line (`src/engine/transit.js`):

- **Railway.** Each army's track comes in from its own edge of the map and passes a halt at every one of
  its rally points. The train loads at the depot on the map edge and sets stores down at each halt it calls
  at. It will not run on to a halt whose rally point the enemy holds. A landing force has no railway.
- **Cable car.** A generated town has a cable tower in each district, strung into one line. The car calls
  at every tower in turn and sets a crate down at each. Knock a tower down and the car turns back there;
  with fewer than two towers standing the cable falls.
- **Balloons.** A mooring mast stands at each rally point (a zeppelin tower already there serves). Each
  side's balloon flies the round of its masts, carrying stores from headquarters to the outposts and lifting
  up to six soldiers at a time who are posted to a point far from where they stand. It passes over a mast
  that has fallen or whose point has changed hands.

Every faction has its own vehicles (`src/render/props/transit*.js`). Peoples with engines run two pump
handcars a line, each worked by two of the army's own soldiers; savage peoples drive a caravan of pack beasts
with pannier baskets along a beaten trail. Cable gondolas and balloons are in each faction's manner too. A
train or caravan can be attacked and destroyed, its crew can be killed (a handcar with no hands stops), and
raiders go for it; what it carried spills where it stops. Preview them with `node tools/transit-shot.cjs`.

The track and masts are laid when the battle is built, so they follow whatever rally points the map has.
Set `fronts: false` or `transit: false` on a scenario to do without them.

### More country

- **Map shapes.** Besides plains, river, lake, coast, harbour, island, strait and archipelago: two rivers, marsh
  and meres, an isthmus, a crescent bay, a peninsula, a fjord coast, an atoll and twin isles. Generated sites
  draw from those that suit them.
- **Life on the land.** Land maps carry the same scenery as the seas, by climate: deer, sheep, haystacks and
  gulls; camels, cactus, ruins and vultures; cypress, herons, alligators and fireflies; charred trees, vents
  and fire lizards; palms, mangroves, crocodiles, macaws and monkeys; penguins and ice floes in the north. It
  is decoration: troops walk through it.

## Capture the flag

The **Capture the flag** button builds two forts facing each other across open ground, each in its own
faction's style (chosen under *Generate a scenario*, or any two), each with a flag on a stand at its heart.

- A soldier on foot who reaches the enemy flag takes it and runs for home. He scores when he brings it to
  his own stand while his own flag is there. First to three wins; at the time limit the higher score wins,
  then whichever side laid hands on the other's flag more often.
- Kill the carrier and the flag falls. The next raider at hand picks it up; its owners send it home by
  holding the spot clear for a few moments, and a flag left lying returns by itself. The carrier takes half
  damage and does not stop to fight.
- About a third of each army (shooters and healers first) holds the fort and runs down anyone who takes the
  flag. The rest raid: each squad has its own way in, by the main gate or round the edges of the field to the
  open posterns north and south. The main gate must be broken.
- The fallen return in waves at their own fort, whole and rearmed, keeping their rank.

The rules are in `src/engine/ctf.js`; the map comes from `generateScenario({ site: 'ctf' })`.

## Carnival of Chaos

A mode of its own (the "Carnival of Chaos" button, or the Carnival place in the generator). Two armies enter a plague carnival from opposite gates and fight each other, and the carnival, across twelve zones. The carnival is a third side, hostile to both.

**The map.** It is square and mirrored, so neither army has the better ground.
- **Centre line:** the Bell-Tower of Blight (a three-tier spiral), the Wheel of Misfortune plaza, the Grand Moldering Big Top, and the Sump-Swamp Boardwalk (narrow piers over swamp water).
- **Mirrored pairs:** Midway and Marionette Theatre; Food Court and Brewery; Amphitheatre and Freakshow; Apothecary's Wagon-Slum and Petting Zoo.
- **Soggy Turnstiles:** the two gates where the armies arrive.

**Zones and bosses.** Each zone has a Carnival Banner (its rally point) guarded by a boss. The banner cannot be taken while the boss lives. The finale runs in phases: an opening act (Giggles the Bile-Piper and Bobo the Bloat-Clown), then Ringmaster Morbidus, then Festerglut the Leechlord, who rises from his cauldron and regenerates until his vats are broken.

**Rides are moving terrain.**
- Spinners (teacups, the Merry-Go-Maggot, the scrambler) shove troops about.
- Turnstiles shut their lanes on a timer.
- Grease speeds fast units and slows heavy foot.
- Rapids carry troops downstream and pull medics off their squads.
- The mirror hall blocks sight and makes illusion copies of skirmishers.
- The rollercoaster, gondolas, tunnel, drop tower and human cannonball carry troops across the map.
- The pendulum sweeps the pier; some of the men it knocks off drown.
- The Ferris Wheel of Fortune rolls acid rain, healing mist or fog every 30 seconds.

Squads path round the hazards: frontline troops anchor the doorways and skirmishers take the bumper tracks.

**Mini-games.** Twenty-four booths reward the right troops for visiting, among them:
- the Wheel of Misfortune;
- the shooting gallery (with kidnapped soldiers on its conveyor);
- the dunk tank;
- Mystery-Meat Roulette;
- the fortune tent;
- the copper still;
- the goldfish toss (its deep bowl swallows a whole squad until the glass is smashed);
- the Pox-Striker bell.

Engineers and commanders, raiders, shooters, medics, strong units and fliers each have their own errands. Captured squads must be rescued before they drown.

**Rancid Tickets** come from games, boss kills and mite catches. They are spent automatically on extra engineers and supply wagons.

**Carnival flavour of supply.** Crates are Bile-Kegs and Rancid Ration Crates. Field works are bone barricades, pus-mortars, harpoon guns, grease-tents and rickety watchtowers. Veterans take carnival trades: Greased Boots, Bile-Glands or Tent-Pole Reach. A commander's death sends squads within 14 tiles fleeing to the banner for 24 seconds.

**The troupe.** Besides the bosses and their creatures, 33 carnival units fight here and in the carnival mercenary camp:
- knife-throwers, fire-eaters, sword-swallowers and jugglers;
- tightrope scouts and ribbon-pole pike-dancers;
- the Iron-Lifter Strongman and the Two-Headed Tattooed Marvel;
- carousel cavalry, a pox-elephant howdah and balloon fliers;
- calliope, cannon and beast-cage wagons;
- imp towers and maggot swarms;
- Blunderbuss Barkers, Harpoon-Gunners and Tent-Pole Pikemen.

Each army also hires a small troupe of its own.

**Winning.** Win as in any land battle. If time runs out or the fighting dies away, the score decides: banners held, plus 2 for each boss slain and 6 for the Leechlord. Slaying the Leechlord also gives the killer's army a decisive boon.

## Draynor Manor

A mode of its own on the button beside the Carnival of Chaos: the Draynor estate, cut into separate close-drawn
maps in a dark gothic Victorian manner (gas lamps, iron railings, honey stone, weeping statuary, dead woods).
Each press of **Draynor Manor** brings the next map: Main House, Zoo, Harbour, Bathhouse, Opera, Morgan's Plot,
Vault. The household defends; the host forms up in the south. No railway or balloon masts (`transit: false`).

- **The Main House** (`src/data/draynor.js`, site `manor`, 200 tiles). One long house on the ground, a main block
  with wings joined to it by doorways (no upper floors or basements: every room is on the one map):
  - *Main block*, a U round the Master's Courtyard: Grand Foyer, Banquet Hall and Scullery, Pantry, Guardian's
    Study, the Secret Bedchamber behind its bookcase, the Central Spine and the Eastern Gallery.
  - *West*: the Library wing, the Laboratory wing north of it, and the Menagerie wing (barred cells, a spider
    lair) at the far end.
  - *East*: the east wing (Guest Chambers, Haunted Washroom), the Opera wing, the tower wing north of it (the
    Gamesman's Watchroom and the Netherspace Rift, a demon gate) and the domed rotunda of the Count's Crypt.
  - Bay towers stand where the wings meet. The menagerie, the opera and the crypt have their own terrace doors.
  - The look follows the family's pictures: pale weathered limestone, mostly dark windows with a few lit amber or
    green, ogee-capped bay towers, and a clock tower with an open belfry over the entrance.
  - The stonework is drawn in fine: bays of mullioned, leaded windows under label-moulds between pilaster strips; a
    plinth, string courses, a carved strapwork frieze, a dentilled cornice and a pierced parapet with obelisk
    pinnacles; carved arms, ivy, downpipes, wall lanterns and gargoyles by chance. The roofs end in shaped gables,
    carry stone gablets along the eaves and arcaded chimney stacks; the bay towers have a window in every face, a
    lead ogee cap and an open lantern.
  - The house stands four storeys to the parapet (`FLOORS` in render/props/draynor.js): a low ground floor, two tall
    floors and an attic, in a dark weathered stone. The frontispiece has the arched door between two slim octagonal
    turrets with ogee caps, and a canted oriel of three tiers over it. An end pavilion (`drEndBay`) projects at each
    end of the south front: great grids of leaded lights, a corner turret either side, a shaped gable above. The clock
    tower has arches and a balustrade in its belfry, a ribbed dome and a cupola.
  - The roofscape follows the house's own from the air: on each block a ring of steep grey slate ranges with hipped
    corners, cross gables breaking out to the eaves, a lead flat in the middle crossed by lesser ranges, glazed
    lantern lights on the flat, a roof-walk rail, arcaded chimney stacks and iron cresting.
  - A glass conservatory (`drConservatory`) stands in the back yard, north of the house: a stone plinth, a white iron
    frame of arched lights, three hipped glass roofs with the middle one raised, palms and ferns in tubs. Units walk
    through it; it is scenery with a floor, not walls.
  - The Count's crypt stands under `drCryptDome`: a sixteen-sided ashlar drum with a mullioned light and a rose in
    every face between pinnacled buttresses, a ribbed lead dome with lucarnes, a balustraded gallery and a columned
    lantern under an ogee cap. The entrance arch of the house holds a great oak door.
  - Garden ornaments, the gate and the front screens are marked `noCut` in data/draynor.js: the roof cutaway leaves
    them whole.
  - The balustraded screens that sweep from the gate towers to the corner pavilions keep their curve and are drawn
    unbroken: each tile of the sweep carries a pier and the wall run on to the next tile (`jx`, `jy` on the piece).
    `tools/smoke.cjs --shots file.json` takes further pictures (`[{post, out}]`) from one run.
  - Furniture, doors, garden pieces and fittings are drawn in fine in `render/props/draynorFine1.js` to
    `draynorFine5.js`, which replace the plainer builders of the same name (`draynorFine4.js`: the bat-beasts on
    the gate towers, gate piers, statues, gilded colossi, pavilions; `draynorFine5.js`: the marble unicorns of the
    grotto, the four coffin-shaped blood pools of the front parterres each with a black marble blood font, tea house,
    colonnade, rotunda and planting). A grain shader on the shared prop material
    gives every surface a fine texture up close. `node tools/modelshot.cjs --models drBed,drDesk --out shot.png`
    renders single models and prints their triangle counts.
  - The manor stands deep in a haunted wood. Black firs, hanging oaks, dead and haunted trees fill the map's edges,
    and the wood runs on past the edge of the map into the fog (scenery only: `deepWood` in render/props/draynor.js),
    with ground mist, will-o'-the-wisps and eyes in the dark.
  - Round it: the dead wood, the gallows hill and graves behind. In front, the gatehouse (iron gates between two
    piers and two gate towers carrying bronze beasts, balustraded screens sweeping back to domed pavilions), the
    oval carriage sweep round the Great Fountain, the unicorn terrace with its grotto, obelisks and gilded
    colossi, the hedge maze (laid out afresh each battle), the orangery behind its colonnade and the Water Organ.
- **The Zoological Gardens** (`src/data/draynorZones.js`, site `zoo`): eight fenced paddocks round the walled
  Menagerie (each a beast lair: the animals attack both armies), the Abyssal Aquarium over its tanks, and the
  tidal lagoon the tanks open into.
- **The Yacht Harbour** (site `harbour`): the black lake, the yacht dock (a domed rotunda of paired red columns
  on a round quay, colonnades along the bank, torches down the long pier), the moored yachts, the Yacht
  Club, the promenade and pavilions, the submarine pen and the Isle of the Shrine.
- **The Grand Bathhouse** (`src/data/bathhouse.js`), below.
- **The Grand Opera** (site `opera`): forecourt and fountains, foyer, the stalls, two tiers of boxes, the stage and
  fly galleries, the dressing rooms.
- **Morgan's Plot** (site `plot`): the cemetery and crypts, the ruined chapel, the livery stables, the hounds'
  kennels and the Observatory with the Gamesman's chessboard.
- **The Vault** (`src/data/vault.js`), below.

The old single 256-tile estate (`generateManor` in `src/data/manor.js`) is kept only for its kit (`manorKit`),
which every map is built with.

**Floors.** A tile has a height from 0 to 3 and a soldier climbs one level per step (any number by a ladder).
Level 1 is terraces, stages, mezzanines, lofts and piers; level 2 is the house's roof walk, upper boxes and the
galleries (which soldiers also pass beneath); level 3 is the towers, the alpine crag and the Observatory's top.
Height adds range and blocks sight as elsewhere in the engine.

**Under the water** (`src/engine/deep.js`). Deep water has a floor below the surface. Each army has diving boats
there and the estate keeps beasts in the lake and the aquarium tanks, which are joined to the lake by a sluice.
They fight one another below while the yacht and boats fight above. One with no enemy left below surfaces to
attack ships and soldiers on banks and piers; while surfaced it can be shot. Ships with depth charges can hit
what is submerged. Wild beasts attack whatever enters their home water. A scenario lists them in `scn.deep.ents`
and may fix ship berths with `scn.berths`.

**What a rally point gives** (`src/engine/manor.js`, units in `src/data/manorUnits.js`). Each map's
household starts with a few of its rooms. The rest
start unclaimed and give a prize to the first side to take them (five or more soldiers on the point, and not in
the first hundred ticks):

| Point | Prize |
| --- | --- |
| Boathouse / Submarine Pen / Abyssal Aquarium | the yachts / the diving boats / the sea beasts (these follow the point's holder) |
| Kitchens | stores, kitchen hands who build, the Culinary Wizard (makes stores and food creatures) |
| Servants' Quarters, Guard House, Armoury | stores; the servants fight |
| Treasure Vault | stores, the Gem-Clad Hoard Dragon, Gilded Knights |
| The Seraglio | concubines become succubi; the Many-Armed Succubus Queen and the Demonic Hookah |
| Hounds Kennels | keepers become werewolves, hounds become war hounds |
| Livery Stables | skeleton and ghost horses, the Pyromancer of the Forge |
| Marble Sundial (gardens) | stores, gardeners, the monstrous plants, the Thorn-Warden (heals, tames zoo beasts) |
| Morgan's Crypts | zombies, ghouls, abominations, the Crypt Necromancer (raises the fallen) |
| Grotto Bathhouse / Polar Ice Grotto / Ruined Folly / Gamesman's Hall | the water / frost / earth / storm wizard, each with its spells and elementals |
| Forbidden Library | the Warlock, who binds demons |

**Demon gates.** One gate stands open in the Forbidden Library from the start. Each gate sends demons of varying
power through; they attack both armies, make for rally points and tear new gates open there (five at most).
Soldiers standing at a gate break it down. Demons keep coming until every gate is shut.

The estate is drawn at night in a dark gothic palette with dead and haunted trees (`scn.gothic`, biome `gothic`).

### The Draynor Bathhouse (the mode's second map)

Pressing **Draynor Manor** while the estate is up brings the next map of the mode, the Grand Karazhan Bathhouse
and Thermal Sanctum (`src/data/bathhouse.js`, site `bathhouse`, 160 by 160 tiles); pressing it again returns to
the estate. It is built with the estate's kit (`manorKit`) and run by the same engine, so the rules are the
same: unclaimed rooms give their prize to the first side to bring five soldiers to them. There are no demon gates.

- **The main range**, inside castle walls with a roof walk: the Astral Relaxation Lounge (two raised wings of dark
  marble, the tea and tonic bar, the astronomy alcove, lancet windows), the Central Reflecting Atrium (a deep dark
  pool crossed by two wrought-iron walkways, astrolabe chandeliers, an upper colonnade either side), the Cedar and
  Slate Sauna Wing, and the Massage and Alchemical Mud Suites round the reception hall behind the main door.
- **West**: the Obsidian Thermal Caldarium, an octagon of black basalt whose tiers step down two levels to the
  hot spring, and under it the Arcane Steam and Aromatherapy Chambers.
- **East**: the Starlight Cold Plunge Rotunda (a glacial pool under a glass dome, ringed by changing alcoves) and
  the Cascading Mineral Grotto, limestone terraces three levels high with waterfalls, basins and a deep plunge.
- **Outside**: the Shadow-Hound Walk, the Westwind Cellar Court, and the host's ground in the south.

The bathhouse keeps only its bathing women and its servants: bathing concubines (who become succubi for whoever
takes their room), bath maids, the Lotus Attendants, the Muses, Courtesans and Dancers, and the mistresses of the rooms.
The hound walk and cellar court are to move to the stables.

| Rally point | Prize |
| --- | --- |
| Central Reflecting Atrium | Bathing concubines (become succubi) and bath maids; the angler of the reflecting pool |
| Obsidian Thermal Caldarium | The Ember-Matron (fire) and stores |
| Arcane Steam Chambers | Lotus Attendants (healers) and stores |
| Starlight Cold Plunge | The Rime-Mistress (frost) and the horned whale of the pool |
| Cascading Mineral Grotto | The Tide-Witch (water), bathing concubines and maids, the squid of the plunge |
| Cedar & Slate Sauna Wing | Bathing concubines (become succubi), bath maids and stores |
| Massage & Mud Suites | Shadow-Veiled Dancers and the Mud-Alchemist (earth) |
| Tea & Tonic Bar | Lyric Muses of the Velvet Opera, bath maids, stores |
| Astronomy Alcove | Astral Courtesans become Star-Weavers; the Star-Mistress (storm) |
| Shadow-Hound Walk | Bath maids (the hounds now belong to the stables) |
| Westwind Cellar Court | Bath maids, stores |

Its walls are the bathhouse's own dark gothic masonry (`gothicRampart`, `gothicWall`, `gothicTower`, `gothicGate`,
`gothicPillar`): black stone, lancet arcades lit from within, buttresses and spires. Its props are bespoke too:
grand and wall fountains, water walls, four kinds of statue, steaming urns, braziers, floor mosaics, springs,
basalt-column and travertine tiers (the travertine carries a sheet of water on each step).

Props marked `fx` in their definition (`steam`, `bubbles`, `spray`, `mist`) get a standing particle effect
(`src/render/ambientFx.js`): one point cloud for the map, animated in the vertex shader.

`scn.manor.pets` lists animals kept for show (peacocks and white peacocks, white tigers, black panthers, white
stags, silver foxes). They are neutral, harmless, cannot be targeted, and stroll near where they were put. The
peacock is a new kind of the `bird` body (`kind: 'peacock'`). Neither they nor the residents count toward holding
a rally point.

The household musters 0.95 times the map's budget and the host 1.1 times; eight headless battles at those odds
split four each.


### The Draynor Vault (the mode's third map)

The Subterranean Vault, "the Guardian's Repository" (`src/data/vault.js`, site `vault`, 144 x 144). Every room is cut
from solid rock: whatever is not floor is a level-3 `bedrock` slab. The host comes down by the Private Brass Elevator
in the north-west; the wardens hold the Central Rotunda Gallery, the Spatial-Loop Security Corridor round it and the
hall behind the Circular Astrolabe Vault Door. Three ways lead in: the great door (it must be broken), the narrow
service passage beside it, and a sappers' tunnel to the Private Viewing Salon.

| Room | What the first side to hold it gains |
| --- | --- |
| Astrolabe Sentinel Guardroom | supply, the Astrolabe Sentinels |
| Rare Manuscripts Chamber | the Astral Magus, the archivists |
| Reliquaries & Fine Art Wing | supply, the Reliquary Guardians |
| Gemstones & Bullion Treasury | supply, the Gem-Clad Hoard Dragon, six Gilded Knights, three Gemstone Golems |
| Private Viewing Salon | supply, the Shadow-Veiled Dancers, the courtesans as Star-Weavers |
| Arcane Containment Alcove | the Warlock; its failed circle is an open demon gate |

New props (`src/render/props/manor.js`): the astrolabe vault door, the brass elevator, bullion stacks, gem chests, the
strongbox, display cases, reliquaries, paintings, scroll racks, lecterns, rune wards and the containment circle. The
treasury's units are the estate's Treasure Vault units, remodelled for both maps: the dragon has gold horns, spines and
claws and jewels set in its plates (`hoard` option in `bodies/monsters.js`), and the knights wear full sun-gold plate.
The wardens start with 0.6 of the points and the host with 1.3, because the wardens reach most rooms first.

## Balance notes
- **Ammunition first.** Three Supply at every rally point are held back for ammunition and medicine; building, repairs and tribute cannot take them.
- **Mercenaries** cost more to hire, come in smaller companies, and draw wages. Unpaid, they desert.
- **Lairs** hold at most 10 Supply. The rest spills out as crates, and a rich lair draws more hunters.
- **Endings.** A side reduced below a quarter of the enemy's strength for a while is routed. A battle that has gone quiet is decided on ground held and strength left.
- **Defenders** keep most of their squads on their points when outmatched, and the attacker's advantage in numbers is tuned per kind of place, so generated battles are won by either side.

## The realms

Fifty-seven further factions, in eight groups, each with its own troops, beasts, ships, airship (where it
flies one) and way of building. They are described in `src/data/realms.js`: one entry per realm, expanded
into units, ship classes and map-generator factions. Pick them under *Generate a scenario* or add their
troops from the army list.

- **The Realms of Order:** the Graalish Kingdoms, the Aurelian Empire, the Aethelian Dominion, the Shadow-Kin
  of Kael'Neth, the Verdant Host of Athel-Vael, the Grom Holds, the Xibalban Temple-Cities, the Tsardom of
  Velikaya, the Celestial Dynasty of Tian-Long.
- **The Forces of Destruction:** the Ironbound Legions, the Endless Screaming, the Cloven Herds, the
  Fimbulwinter Raiders, the Ziggurat Forges of Ashur, the Greenhide Hordes, the Warrens of Skar.
- **The Undead Legions:** the Crimson Aristocracy, the Eternal Dynasties of Khemet, the Drowned Armada.
- **Outcasts and Distant Lands:** the Gorge-Tribes of the Steppe, the Free Republic of Westmark, the Merchant
  Principalities, the Kingdoms of the Sun, the Caliphates of the Great Desert, the Shogunate of the Rising
  Sun, the Mist-Cloaked Isles, the Kingdoms of the Thousand Gods.

What each realm brings beyond its roster: eight further peoples (elf, dwarf, orc, lizardfolk, ratfolk,
goat-headed beastfolk, tigerfolk, mummy); thirty costumes with their headgear; twenty weapons (pike, katana,
khopesh, handgun, repeater and so on); fourteen beast kinds and twelve mounts (pegasus, bear, raptor, rhino,
mammoth, elephant with howdah, clockwork horse); thirteen great beasts (hydra, tree-warden, the saurians,
phoenix, sphinx, djinn, wreck colossus); seven war machines (steam tank, war wagon, balloon, flying carpet);
twenty-six ship hulls; a building style of its own; and two landmark buildings (cathedral, pagoda, pyramid,
longhouse, castle keep and the rest). Generated armies are priced per realm so each is a fair match for the
first factions at equal points.

All designs are original and drawn from history and folklore; none copies another game's factions,
creatures or names. A realm's troops take their statistics from a unit of the first roster scaled by a
factor, so the realms stay in balance with it. Where a body, costume, weapon, hull or building style has
not been sculpted yet, the descriptor names a stand-in (`alt`) and the game uses that.

`docs/TACTICS.md` describes the squad AI and the published frameworks it draws on.


### The Realms of Chaos and the Hidden and Fringe Races

Seventeen more factions, each with troops, beasts, two ship classes, a diving boat (or a beast that does its work),
a general, two landmark buildings and a great sea monster that sails with its fleets. Where a faction was named
after another game's gods or places, it was renamed:

| Faction | Its sea monster |
|---|---|
| The Crimson Brass-Hordes of Kharnak | Brass Leviathan: boils the sea, tail-sweeps, shears weakened hulls |
| The Festering Gardens of Morbus | Sump-Kraken: crushes, rots holes in hulls, snares |
| The Iridescent Labyrinth of Ysh-Keth | Astral Nautilus: gravity waves that hurl ships, whirlpools, hypnosis |
| The Velvet Courts of Vel-Ishara | Siren-Scolopendra: lures ships to a standstill, coils, snares |
| The Forges of Mal-Vash | Ironclad Leviathan: a lure, a swallowing maw, a ram; shrugs off shot |
| The Ash-Hordes of the Riven Abyss | Abyssal Ouroboros: coils and drags flagships under |
| The Bog-Lords of Balor | Balor-Maw: a burning glare from long range |
| The Steppe-Wolves of the Great Kurgan | Steppe-Kraken: smashes through ice, holes hulls, snatches crews |
| The Shire-Wardens of Hearthmoot | Old Man of the River: swallows barges whole |
| The Baobab-Kin of the Sun-Savanna | Nyami-Nyami: flash-flood waves |
| The Blood-Pagodas of Nagavar | Vasuki-Leviathan: crushes whole ships, sweeps, spits fire |
| The Pearl-Fleets of the Coral Reaches | Cetus-Primeval: great waves and a ram |
| The Clockwork Burrows of Glimmer-Hill | Mirage-Leviathan: an illusion; terrifying, nearly harmless, shot passes through it |
| The Khanates of the Eastern Steppes | Wolf-Eel of the Black Gulf: hunts in packs, tears out rudders |
| The Sisterhood of the Emerald River | Matriarch-Caiman: snaps weakened galleons in two |
| The Deep-Root Folk of the Whispering Canopy | Mangrove-Hydra: entangles ships that come near, crushes |
| The Sun-Empires of the Golden Sands | Zaratan, with its Bahamut: a ram and waves; whirlpools |

The Labyrinth's shard-horrors break into two smaller shardlings when they are slain (an ability any unit can
have: `{ type: 'split', into, count }`).

### The Younger Peoples, the Three Cults, the Hidden Thrones and the Last Leagues

Thirteen more factions of our own design, in two groups in the faction lists. Each has a roster with a leader,
signature sculpted units, a fleet, an air wing with a sky-behemoth, two landmark buildings, a town style, an
emblem and a sea monster (its own where one is named below, otherwise one of the older ones).

| Faction | What it is | Signature units | Sea monster |
|---|---|---|---|
| The Windsworn of the Thousand Eyries | winged sky-zealots | storm-roc, six-winged exemplar | - |
| The Glassborn Castes of Emberhollow | living volcanic glass | magma salamander, obsidian colossus | pumice crab |
| The Canopy League of Nettlewick | tree-gnomes | seed-glider, blade whirligig, war-tortoise | - |
| The Wardens of the Brine Vigil | an order sworn against otherworldly vermin | collared rift-skitter and burrow-maw, seal-engine | - |
| The Concordat of the Unbroken Law | the cult of Order | lampwing, marble arbiter, rolling tribunal | - |
| The Sundering Rite of the Ember Vein | the cult of Chaos | riteborn, burning effigy | wreck-wyrm |
| The Equinox Circle of the Even Scale | the cult of Balance | gloam-moth, scale guardian | tide elder |
| The Silverback Throne of the Thousand Atolls | apes and monkeys | mandrill charger, silverback guard, temple idol | palm crab |
| The Gossamer Court of the Ringed Glade | fairies | pixie swarm, cap ancient, thorn champion | - |
| The Lantern Commons of the Lowlight Deeps | pale folk of a deep city | cricket rider, star-mole, tunnel wagon | glass angler |
| The Stonehide Tribes of the Shattered Passes | rock-skinned trolls | scree-ram, boulder-hurler, avalanche elder | - |
| The Saltmere League of the Four Houses | four rival guild-houses | walking orrery, quay-crane walker | - |
| The Umbral Remnant of Vhal-Orrun | the last legions of a sunken empire | legion shade, relic-engine, hollow imperator | sunken titan |

New peoples for foot figures: living glass, apes, monkeys, fey, lantern-folk and stone trolls.

### Fighting animations

Every soldier fights according to the weapon in hand. Blades stab or slash, hammers and clubs crush, and a
shield-bearer sometimes leads with the shield. Each blow has a wind-up, a strike and a recovery, and no two
soldiers swing in step. A soldier who is struck at blocks, parries, dodges, flinches or staggers. Crossbows
are cranked, guns are rammed, and javelins, axes and knives leave the hand. Casters have gestures of their
own, leaders and veterans have special blows, and troops fidget, cheer, taunt and cower. All of it is written
for this game (`src/render/combat.js`).

### Adding units

**Searching.** Each army has a search box: type part of a unit's name, its faction or its level (several words
narrow it down) and tap a result. The full list is still there below it.
**Count and add.** Set the count with the − and + buttons and press the wide **Add** button. It says what it
will add, and it remembers the last unit added to that side, so adding more of the same is one tap.
**Phones.** On a phone the army panel now fits the screen, with larger controls for fingers.

### Touch screens

**Camera.** One finger drags the map. Two fingers pinch to zoom towards them and twist to turn the camera.
**Gestures.** A flick glides on a little, and a double-tap closes in on the spot you tapped.
**Map edge.** Scrolling stops just past the edge of the map.

## Graphics

The look is a chunky classic fantasy MMO style with dense, smooth geometry: nothing is built from boxes and
cones. Every unit, building, siege weapon, ship and sea creature is sculpted in code the first time it is
needed, from smoothly blended volumes (anatomy, cloth, fur, stone) meshed at high resolution plus crisp
hard-surface pieces (blades, plate, rivets, planks, rigging). A soldier is 50,000 to 90,000 triangles up close,
a mounted knight about 170,000, a ship of the line about 87,000.

- **Units** are jointed rigs with knees, elbows, wrists and jaws: faces with eyes and teeth, hands with
  fingers gripping their weapons, layered clothing and armour per unit, mounts with seated riders.
- **Detail levels.** Each model is built at several levels and swaps as the camera moves; the farthest level
  is a single merged mesh of a few thousand triangles, so a 320-unit battle draws about 2,000 meshes and
  0.7 million triangles at a typical view.
- **Loading.** Sculpting a model takes a fraction of a second, so a new battle shows a progress card while
  its models are built one per frame; they are then cached for the session.
- **Graphics menu.** Low, Medium, High and Ultra set pixel density, shadow resolution and sculpt resolution
  (Auto picks Medium on phones and High elsewhere). Changing it rebuilds the models.
- **Scene.** Smooth terrain with colours blended between ground types, soft shadows, tone mapping, an
  environment-lit sky and rippling water.

Models you import yourself (see above) replace the built-in ones unit by unit.

### Authoring models

`docs/MODELING.md` is the guide: the sculpting kit, rig conventions, budgets and per-family contracts.
`viewer.html` previews any model, and two tools render it headlessly:

```sh
node tools/model-shot.cjs --kind unit --id knight@idle,knight@attack:0.38,knight@death --out knight.png
node tools/model-shot.cjs --kind ship --id galleon --water 0 --ref 1 --out galleon.png
node tools/smoke.cjs --preset horde --ticks 40 --zoom 0.55 --out game.png   # the real game, errors reported
```

### Generated maps

The Crimson Aristocracy hold every generated map by default (the Held by selector starts on them); choose another
faction there, or Any faction, to change it.

### Time and weather

**Time** in the top bar sets the hour: Day; Dusk, a low orange sun under a rose sky; or Night, pale blue moonlight
under a deep blue sky, with door lanterns burning bright. **Weather** is Clear, Rain or Snow, or Auto: snow in the
north, rain often in swamp and jungle and sometimes in temperate lands. Rain and snow are one cloud of a few
thousand drops that rides with the camera, moved entirely in a shader (`src/render/weather.js`); either greys the
light and pulls the fog in. Draynor's own haunted light is kept whatever the hour.

### Fire

Timber, thatch and canvas burn (`src/engine/fire.js`). A badly hurt wooden building, or one caught by a heavy
blow, may catch fire; it then burns for a while, losing strength as it goes, while embers carried on the wind can
set light to anything burnable within a couple of tiles. Stone does not burn. Repair crews throw water on a fire
they are mending, and a building that comes down puts out its own fire. Flames, black smoke and embers rise from
whatever is burning. Rain soaks the ground: it turns darker and glossy enough to catch the sky.

### Roofs, floors and interiors

The Roofs selector in the top bar takes roofs off: **Never**, **Selective** (from any angle, roofs, upper floors, trees and other tall things come off round the point the camera looks at and along the whole line of sight back to the camera, so panning round a building keeps the fighting in view; pulled back past about 64 tiles the opening narrows, and by 88 it has closed and the roofs stand whole) or **Always** (every building on the field). The Floor selector picks the height plane in view: Auto
cuts just under the eaves of a one-storey house, and 0 to 3 raise the cut a storey at a time, so the floors above
the one being looked at, and anyone standing on them, are hidden. The walls are cut through cleanly and their
tops are shaded as a capped trim; the cut is a shader patch on the buildings' materials (`src/render/roofCut.js`),
so it costs nothing when it is off. Terraces, piers and other ground that units stand on are never cut. With the
roof off, houses, inns, forges, barracks, temples, banks and studies show furnished rooms (`src/render/interior.js`).
The Draynor Vault is the estate's basement: a separate map of its own.

### Everything breaks

Every structure on the field can be destroyed except the ground itself (tiers, piers, stages, floors). Pieces
that have no strength of their own get one from their size and what they are made of, and are marked `prop`:
blasts and soldiers cutting a way through break them, but repair crews leave them be. Trees topple away from
the blow, and plants, fences and clutter caught in a blast are flattened and charred.

### Buildings at unit scale

Houses, halls, towers, shops and every other building in generated maps are 1.6× their old footprint
(`BUILD_K` in `src/data/structures.js`; the original size is kept as `w0`/`h0`), with strength and line-of-sight
height grown to match, so a cottage now stands well over a soldier's head. The model is scaled to the new
footprint and its lanterns, flower boxes and furnished interior are scaled with it. Walls, gates, fences and
other stretched pieces keep their size, as do the hand-laid carnival, boss, troupe and manor maps. If a
grown building would overlap something already placed, it falls back to its old size (`small`).

Large units (size 2 or more, or 200+ health, and not flyers) no longer walk around buildings in their way:
they treat a building on their route as cheap to go through, stop and smash it, and land blows worth
1.5 + size times a soldier's against structures.

### Maps and land

Generated maps are a size smaller than before (village and fort 80, castle 96, city 128) and much denser:
more plants, beasts and ground cover per tile. The ground is painted: crests catch a warm light, hollows sink
into cool shade, and long brush-like strokes of colour run across it. Temperate, jungle and swamp lands have
moss-capped boulder clusters, and the hills of temperate and jungle lands have rock-pool waterfalls
(`src/render/props/naturekit.js`).
Deserts have wind-worn ochre stone, the north grey rock under snow caps, and volcanic lands black basalt flecked
with embers. Water knows where the land is: it turns turquoise over the shallows, and bands of foam wash in and
out along every shore. Plaster, oak and the light itself are warmer, for a lived-in timber-and-plaster look.
Grass, flowers and fronds lean in gusts of wind that roll across the field (a vertex shader on the ground cover),
and homes, inns, forges and barracks have smoke curling from their roofs while they stand.
Trees bend with the same gusts. Homes and inns hang a glowing lantern by the door and keep a window box of
flowers, and worn footpaths run from every door to the nearest road.

### Spells and prayers

A caster does not throw the same spell twice running. Each magic attack draws one spell from the school its missile
belongs to, by how hard the caster hits (`maxHit`), and the caster takes that spell's pose (`src/render/spellFx.js`;
poses in `combat.js`: `castWave`, `castSurge`, `castAncient`, `castLow`, `castGod`, `castBook`, `castVeil`).

| School (the unit's `projectile`) | Spells |
| --- | --- |
| `fire` | fire strike, bolt, blast, wave, surge; skull blast; hell pillar; solar orb |
| `ice` | water strike to surge; ice rush, burst, blitz, barrage; magic dart; the lock |
| `lightning` | wind strike to surge; sky strike; magic dart; the lock |
| `holy` | magic dart, crumble, wind, spectral claws, sky strike, purging surge, solar orb |
| `shadow` | the six curses; shadow, smoke and blood rush to barrage (blood is drawn back to the caster); the three grasps; demonbane; corruption; the dark mark; the dark lure; revenant bolt; condemn; blood bat |
| `poison` | bind, snare, entangle; smoke; warped bolt; spectral claws; siphon dart |
| other | wind and earth strike to surge, magic dart, the lock, crumble |

Strike, bolt and blast gather an orb in one hand; a wave sweeps both arms; a surge leaps. Divine spells raise the
staff and fall on the target with no missile; the ancient ones cross and throw out the arms; a grasp sweeps low.
The manor's wizards cast the large versions (ice barrage, blood barrage, entangle, chain sky strikes, a summoning
vortex, a reanimation circle), and healers answer with a heal column, a cure spiral, a heal dome, or `Zzz` when they
mend themselves. All of it is for show: no spell changes what the engine does. Far from the camera the plain
missile is drawn instead.

## Adding your own units

The built-in roster is an original fantasy roster. Add your own through
**Import your own units** in the app, using the same fields:

```json
{
  "units": {
    "sentinel": {
      "name": "Tower Sentinel", "category": "My units",
      "hp": 90, "att": 70, "str": 75, "def": 80, "rng": 1, "mag": 1,
      "style": "melee", "speed": 5, "range": 1, "move": 1, "size": 2,
      "bonus": { "att": 40, "str": 50, "defMelee": 120, "defRanged": 100, "defMagic": 10 },
      "abilities": [{ "type": "cleave", "radius": 1, "mult": 0.5 }]
    }
  },
  "ships": {
    "junk": { "name": "War Junk", "level": 55, "hull": 380, "armour": 20, "speed": 0.5, "turn": 6, "crew": 30,
              "len": 6.5, "beam": 2.6, "sails": 2, "cannons": { "perSide": 4, "dmg": [8, 20], "range": 14, "reload": 9, "acc": 0.55 } }
  },
  "creatures": {
    "whale": { "name": "Storm Whale", "level": 70, "hp": 500, "armour": 30, "speed": 0.5, "size": 4, "model": "leviathan",
               "attack": { "range": 3, "maxHit": 30, "speed": 6, "acc": 0.6 }, "abilities": [{ "type": "ram", "damage": 60, "cooldown": 25 }] }
  }
}
```

`speed` is ticks between attacks, `range` and `size` are in tiles, `move` is tiles per tick.
Bonus keys: `att str rngAtt rngStr magAtt defMelee defRanged defMagic`.
Abilities are listed at the top of `src/data/units.js` and `src/data/naval.js`.
Imported units are saved in the browser and can be placed by hand or added to armies.

## Layout

```
src/engine/   battle.js (land + amphibious, levels, breaching, flight), support.js (guns, fire-support ships),
              airship.js (zeppelins), command.js (ranks, rally points, supply, engineers, vanguards),
              naval.js (ships, creatures, forts), combat.js, terrain.js (map shapes, biomes), worker.js, batch.js
src/data/     units.js, structures.js, naval.js, airships.js, presets.js, castle.js (castle builder), worldgen.js (generated scenarios)
src/render/   stage.js, landView.js, navalView.js, textures.js,
              sculpt.js (sculpting kit), rigkit.js (jointed rigs and detail levels), animate.js (poses),
              registry.js + models.js (gathers the model families; falls back to simple shapes if a builder fails),
              bodies/  humanoid.js, anatomy.js, gear.js, weapons.js, undead.js, beasts.js, monsters.js
              props/   buildings.js, civic.js, siege.js, ships.js, seacreatures.js, airships.js
              customModels.js (imports and the model library)
src/app.js    UI wiring          src/viewer.js + viewer.html   model preview page
docs/         MODELING.md (how the models are authored), TACTICS.md (squad AI and its references)
tools/        model-shot.cjs, smoke.cjs (headless previews and game checks),
              build-artifact.mjs (single-page bundle for hosting as a claude.ai artifact)
```

The engine has no DOM dependency; `node` can import it directly for headless batch runs.
