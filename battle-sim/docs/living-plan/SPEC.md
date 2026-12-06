# Draynor Living Plan: implementation spec (shared by all agents)

The user asked to execute the "Draynor Living Plan". The plan page source is
`/tmp/claude-0/-home-user-mostminds-com/5335ad75-03bc-5dde-b353-8e40af7bdfde/scratchpad/plan/draynor-life.html`
(read the ROOMTAB, CHORES, BUILD, MILESTONES and RISKS arrays near the end, and SPOTS/FURN arrays near line 160-190).
Project: three.js browser battle sim at `/home/user/mostminds.com/battle-sim` (ES modules, no build step; read README.md
sections about Draynor Manor and the manor engine first). The manor map is `src/data/draynor.js` (built with the kit in
`src/data/manor.js`), the manor engine is `src/engine/manor.js`, the battle engine `src/engine/battle.js`, the unit
animator `src/render/animate.js` + `src/render/combat.js` + `src/render/models.js`, the rig kit `src/render/rigkit.js`.

## The contract between engine and renderer (do not change without telling the other side)
On every unit object of the battle (the same objects the view reads each frame):
- `u.calm` : boolean. True from battle start while the unit is doing its chore and has not heard the alarm.
- `u.chore` : string or null. The chore kind (list below) while calm; null otherwise.
- `u.choreFace` : number, the facing angle (radians, same convention as the unit's normal facing) while calm.
- `u.startle` : number, ticks left of the startle (0 when none). Set when a calm unit hears the alarm; the renderer plays
  a flinch and drops the prop. After it, `u.calm=false`, `u.chore=null` and the normal AI runs.
- `u.choreSeed` : integer, stable per unit, for phase offsets and variety.
- `u.choreGroup` : integer or 0. Units with the same non-zero group play in sync (drill lines, card table, bench talk).
On the battle object: `b.alarm` = null, or `{ x, y, tick, by }` once raised (by = unit id or 'house' or 'gate').

## Chore kinds (renderer must have a clip for each; engine assigns only these)
sweep, washDishes, carryPlates, stirPot, chop, layTable, drink, readTome, mixPotion, benchTalk, writeLetters,
studyMap, dust, lightCandles, doze, cards, playHarp, playPiano, trimHedge, rakeGravel, weed, water, digGrave,
skimPool, drill, fetchThrow (the skeleton who throws its arm), fetchRun (the hound who brings it back), sleep (beasts
curled up), gnawBone, roost (bats hanging), watch (stands guard, looks about), polish, dice, groom, sharpen, feed,
tendCandles, chopWood, shelveBooks, rehearse.
Chores stay in place (the unit's position does not move while calm), except that the renderer may visually offset
a model around its spot for fetchRun (hound running out and back) and carryPlates (a short there-and-back walk of up to
2 tiles); this is cosmetic only and the engine position stays fixed.

## Rules
- Determinism: everything in the engine uses the battle's seeded rng; the 1,000-battle simulator and replays must stay
  deterministic. Nothing in render may affect the simulation.
- Performance: phones matter. Props are built once and instanced or shared; units far from the camera (> ~60 tiles)
  can hold a key pose. Keep per-frame allocations out of the hot loop.
- Original art only.
- Do not run git (the lead commits). Do not publish. Other agents may be editing other files at the same time:
  only edit the files your task names. If you must touch a file outside your list, keep the edit minimal and say so.
- Check your work: `node tools/smoke.cjs --gen manor:crimson:kingdom --ticks 5 --quality medium --out x.png` renders the
  game (takes 5-10 minutes; run it in the background with a long timeout), with `--shots file.json` taking further
  camera pictures (see README). Look at the pictures with the Read tool.
- Report back: what you built, files touched, how you verified it, what is left or imperfect.
