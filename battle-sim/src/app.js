import { Stage } from './render/stage.js';
import { resetModelCache, beginModelGen, pruneModelCache, cacheReport } from './render/models.js';
import { LandView } from './render/landView.js';
import { NavalView } from './render/navalView.js';
import { createBattle, stepBattle, prepareDef, canStand, structureFootprint } from './engine/battle.js';
import { carnivalReady } from './engine/carnival.js';
import { createNaval, stepNaval } from './engine/naval.js';
import { runBatch } from './engine/batch.js';
import { TICK_MS } from './engine/combat.js';
import { UNITS } from './data/units.js';
import { SHIPS, CREATURES, FORTS } from './data/naval.js';
import { STRUCTURES } from './data/structures.js';
import { MAP_SHAPES, BIOMES } from './engine/terrain.js';
import { addCustomModel, removeCustomModel, customModelList, restoreCustomModels, libraryAdd, libraryList, librarySearch, libraryAssign, libraryAutoMatch, libraryClear, libraryRemove } from './render/customModels.js';
import { PRESETS, DEFAULT_SCENARIOS } from './data/presets.js';
import { castleKit } from './data/castle.js';
import { generateScenario, SITES, FACTIONS, SEA_THEMES } from './data/worldgen.js';
import { AIRSHIPS } from './data/airships.js';

const $ = (id) => document.getElementById(id);
const clone = (o) => JSON.parse(JSON.stringify(o));
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } },
};

// ---------- state ----------
const custom = store.get('tb.custom') || { units: {}, ships: {}, creatures: {} };
const roster = () => ({ ...UNITS, ...custom.units });
const navalDefs = () => ({ SHIPS: { ...SHIPS, ...custom.ships }, CREATURES: { ...CREATURES, ...custom.creatures }, FORTS });

const state = {
  mode: 'field',
  scn: clone(DEFAULT_SCENARIOS),
  tool: null,
  rot: 0,
  speed: 2,
};
const saved = store.get('tb.state');
if (saved?.scn) { Object.assign(state.scn, saved.scn); state.mode = saved.mode || 'field'; }
for (const k of ['field', 'amphibious']) state.scn[k].mode = k;

const stage = new Stage($('view'));
let view = null;
const sim = { b: null, playing: false, acc: 0, seed: 1, started: false, ended: false };

// ---------- helpers ----------
const isNaval = () => state.mode === 'naval';
// a phone or small tablet: touch-first, small screen or little memory. Phones get a cap on army size and keep fewer
// models cached, because the browser kills the page when it runs out of memory.
const PHONE = (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820) || (navigator.deviceMemory && navigator.deviceMemory <= 4);
// On a phone a battle holds at most this many units, both sides and every wave together. Generated borderland wars
// and island campaigns muster 3,000+, which is more than a phone's memory can draw.
const PHONE_CAP = 500;
const armySize = (s) => (s?.sides || []).reduce((a, sd) => a + (sd.groups || []).reduce((b, g) => b + g.count, 0) + (sd.placed?.length || 0), 0);
/** scale every group down in proportion so the battle fits a phone; returns the size it was, or 0 if it already fit */
function fitToPhone(s) {
  if (!PHONE || !s?.sides) return 0;
  const was = armySize(s);
  if (was <= PHONE_CAP) return 0;
  const placed = s.sides.reduce((a, sd) => a + (sd.placed?.length || 0), 0), k = Math.max(0, PHONE_CAP - placed) / Math.max(1, was - placed);
  for (const sd of s.sides) for (const g of sd.groups || []) g.count = Math.max(1, Math.floor(g.count * k));
  return was;
}
const scn = () => state.scn[state.mode];
const defFor = (id) => {
  if (id?.startsWith?.('ship:')) return navalDefs().SHIPS[id.slice(5)];
  if (id?.startsWith?.('air:')) return AIRSHIPS[id.slice(4)];
  return isNaval() ? (navalDefs().SHIPS[id] || navalDefs().CREATURES[id]) : roster()[id];
};
const fmtTime = (ticks) => { const s = Math.floor((ticks * TICK_MS) / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const levelOf = (def) => (isNaval() || def.hull) ? def.level : prepareDef(def).level;

function persist() { store.set('tb.state', { mode: state.mode, scn: state.scn }); }

function matchup() {
  return scn().sides.map((s) => {
    const parts = (s.groups || []).filter((g) => g.count > 0).map((g) => `${g.count} ${defFor(g.unit)?.name || g.unit}`);
    if (!isNaval()) for (const g of s.ships || []) if (g.count > 0) parts.push(`${g.count} ${navalDefs().SHIPS[g.unit]?.name || g.unit}`);
    if (!isNaval()) for (const g of s.airships || []) if (g.count > 0) parts.push(`${g.count} ${AIRSHIPS[g.unit]?.name || g.unit}`);
    const placed = (s.placed || []).length;
    if (placed) parts.push(`${placed} placed`);
    return parts.join(', ') || 'nobody';
  }).join('  vs  ');
}

// ---------- building battles ----------
// Detailed models take a moment to sculpt the first time each is needed. Whatever fits in a short
// budget is built at once; past that a progress card goes up and one model is built per frame.
let buildGen = 0;
function showLoading(label, i = 0, n = 1) {
  $('loading').hidden = label === null;
  if (label === null) return;
  $('loadingWhat').textContent = `${label} (${i + 1} of ${n})`;
  $('loadingBar').style.width = `${Math.round((i / n) * 100)}%`;
}
function buildSim(seed) {
  sim.seed = seed;
  const was = isNaval() ? 0 : fitToPhone(scn());
  if (was) { renderSides(); pushTicker([{ side: 0, text: `Armies scaled from ${was} to ${armySize(scn())} units to fit a phone's memory` }]); }
  beginModelGen(); // models this build uses are stamped; the rest are freed once it has loaded
  sim.acc = 0; sim.ended = false;
  if (isNaval()) {
    sim.b = createNaval(scn(), seed, navalDefs());
    if (!(view instanceof NavalView)) { view?.dispose(); view = new NavalView(stage); }
  } else {
    sim.b = createBattle({ ...scn(), mode: state.mode }, roster(), seed, navalDefs().SHIPS);
    if (!(view instanceof LandView)) { view?.dispose(); view = new LandView(stage); }
  }
  const b = sim.b, gen = ++buildGen;
  const finish = () => {
    view.speed = state.speed;
    view.roofMode = $('roofs').value; view.floorPlane = $('floor').value; view.tod = $('tod').value; view.weatherSel = $('weather').value;
    view.time = performance.now() / 1000;
    view.load(b);
    // free the models of battles that are gone: keep one build back on a computer (quick to flip between two
    // armies), none on a phone, where memory is short
    pruneModelCache(PHONE ? 0 : 1);
    sim.loading = false;
    showLoading(null);
    updateHud();
  };
  const steps = view.warmList(b);
  const run = (st) => { try { st.run(); } catch (err) { console.error(err); } };
  let i = 0;
  const t0 = performance.now();
  while (i < steps.length && performance.now() - t0 < 45) run(steps[i++]);
  if (i >= steps.length) { finish(); return; }
  sim.loading = true;
  const next = () => {
    if (gen !== buildGen) return; // a newer build has replaced this one
    showLoading(steps[i].label, i, steps.length);
    requestAnimationFrame(() => setTimeout(() => { // let the card paint before the next model blocks the page
      if (gen !== buildGen) return;
      run(steps[i++]);
      if (i < steps.length) next(); else finish();
    }, 0));
  };
  next();
  updateHud();
}

let rebuildTimer = 0;
function rebuildPreview() {
  clearTimeout(rebuildTimer);
  rebuildTimer = setTimeout(() => { if (!sim.started) buildSim(sim.seed); }, 60);
  persist();
}

// ---------- HUD ----------
function sideStats(side) {
  const b = sim.b;
  if (!b) return { alive: 0, total: 0, hp: 0, max: 1 };
  const list = isNaval() ? b.ents : b.units;
  let alive = 0, hp = 0, max = 0, total = 0;
  for (const u of list) {
    const orig = isNaval() ? (u.origSide ??= u.side) : u.side;
    if (orig === side) { total++; max += isNaval() ? u.maxHp : u.def.hp; }
    if (u.alive && u.side === side) { alive++; hp += u.hp; }
  }
  return { alive, total, hp, max: max || 1 };
}
function updateHud() {
  const b = sim.b;
  const names = scn().sides.map((s, i) => s.name || `Side ${'AB'[i]}`);
  $('hudNameA').textContent = names[0]; $('hudNameB').textContent = names[1];
  const a = sideStats(0), c = sideStats(1);
  $('hudCountA').textContent = `${a.alive} / ${a.total}`;
  $('hudCountB').textContent = `${c.alive} / ${c.total}`;
  $('hudBarA').style.width = `${Math.min(100, (a.hp / a.max) * 100)}%`;
  $('hudBarB').style.width = `${Math.min(100, (c.hp / c.max) * 100)}%`;
  $('hudTime').textContent = fmtTime(b?.tick || 0);
  let st = 'Deployment';
  if (b && b.winner !== null) st = b.winner === -1 ? 'Stalemate' : `${names[b.winner]} wins!`;
  else if (sim.loading) st = 'Sculpting models';
  else if (sim.started) st = sim.playing ? 'Battle in progress' : 'Paused';
  // fixed rally points: how many each side holds, and whether its general still stands
  if (b && b.fronts && sim.started) {
    const pts = b.fronts.points.map((id) => b.cmd.points[id]), gen = (i) => { const u = b.units[b.fronts.leader[i]]; return u ? (u.alive ? '' : ' †') : ''; };
    st = `${st === 'Battle in progress' ? 'Rally points' : st + ' · points'} ${pts.filter((q) => q.side === 0).length}${gen(0)} – ${pts.filter((q) => q.side === 1).length}${gen(1)}`;
  }
  // waves still to come: when the next one is due
  if (b && b.reserve && sim.started && b.winner === null) {
    const next = Math.min(...[0, 1].map((i) => (b.reserve[i] && b.reserve[i][0] ? b.reserve[i][0].at : Infinity)));
    if (next < Infinity) { const secs = Math.max(0, Math.round(((next - b.tick) * TICK_MS) / 1000)); st += ` · next wave ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`; }
  }
  // capture the flag: the score is the story
  if (b && b.ctf && sim.started) st = `${st === 'Battle in progress' ? 'Flags' : st + ' · flags'} ${b.ctf.score[0]} – ${b.ctf.score[1]} (first to ${b.ctf.toWin})`;
  // the carnival: banners, bosses and tickets
  if (b && b.carnival && sim.started) { const C = b.carnival; st += ` · carnival score ${C.score[0]} – ${C.score[1]} · bosses ${C.kills[0]} – ${C.kills[1]} · tickets ${C.tickets[0]} – ${C.tickets[1]}`; }
  $('hudState').textContent = st;
  $('play').textContent = sim.playing ? 'Pause' : sim.started && b?.winner === null ? 'Resume' : 'Start battle';
}

const ticker = $('ticker');
function pushTicker(msgs) {
  for (const m of msgs) {
    const li = document.createElement('li');
    li.textContent = m.text;
    if (m.side === 1) li.className = 'b';
    ticker.prepend(li);
  }
  while (ticker.children.length > 5) ticker.lastChild.remove();
}

// ---------- main loop ----------
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  try { tickFrame(now); } catch (err) { console.error(err); sim.playing = false; }
}
function tickFrame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const b = sim.b;
  if (b && sim.playing && !sim.loading && b.winner === null) {
    sim.acc += dt * 1000 * state.speed;
    let steps = 0;
    while (sim.acc >= TICK_MS && b.winner === null && steps < 8) {
      if (isNaval()) stepNaval(b); else stepBattle(b);
      pushTicker(view.onEvents(b.events));
      sim.acc -= TICK_MS; steps++;
    }
    if (b.winner !== null) { sim.playing = false; sim.acc = 0; onBattleEnd(); }
    updateHud();
  }
  if (view && view.b) view.update(sim.playing && !sim.loading ? sim.acc / TICK_MS : 1, now / 1000, dt, state.speed);
  stage.updateFx(dt);
  stage.render();
}

function onBattleEnd() {
  const b = sim.b, names = scn().sides.map((s) => s.name);
  pushTicker([{ side: b.winner, text: b.winner === -1 ? 'The battle ends in a stalemate' : `${names[b.winner]} hold the field after ${fmtTime(b.tick)}` }]);
}

// ---------- controls ----------
$('play').onclick = () => {
  if (!sim.started || sim.b.winner !== null) {
    if (sim.b?.winner !== null && sim.started) buildSim((Math.random() * 1e9) | 0);
    sim.started = true;
    setTool(null);
    lockEditing(true);
  }
  sim.playing = !sim.playing;
  closePanelOnPhone();
  updateHud();
};
$('reset').onclick = () => {
  sim.playing = false; sim.started = false;
  lockEditing(false);
  ticker.replaceChildren();
  buildSim((Math.random() * 1e9) | 0);
};
$('speed').onchange = (e) => { state.speed = +e.target.value; };
$('speed').value = String(state.speed);
$('quality').value = store.get('tb.quality') || 'auto';
stage.setQuality($('quality').value);
stage.onDetailChange = () => { resetModelCache(); if (sim.b && !sim.started) buildSim(sim.seed); };
$('quality').onchange = (e) => { stage.setQuality(e.target.value); store.set('tb.quality', e.target.value); };
// roofs off round the camera's focus or everywhere, and which floor of the buildings is in view (roofCut.js)
$('roofs').value = store.get('tb.roofs') || 'selective';
$('floor').value = store.get('tb.floor') || 'auto';
$('roofs').onchange = (e) => { store.set('tb.roofs', e.target.value); if (view) view.roofMode = e.target.value; };
$('tod').value = store.get('tb.tod') || 'day';
$('weather').value = store.get('tb.weather') || 'auto';
$('tod').onchange = (e) => { store.set('tb.tod', e.target.value); if (view) { view.tod = e.target.value; view.atmosphere?.(); } };
$('weather').onchange = (e) => { store.set('tb.weather', e.target.value); if (view) { view.weatherSel = e.target.value; view.atmosphere?.(); } };
$('floor').onchange = (e) => { store.set('tb.floor', e.target.value); if (view) view.floorPlane = e.target.value; };

function lockEditing(on) {
  document.querySelectorAll('#panel input, #panel select, #panel button, #panel textarea').forEach((el) => {
    if (el.closest('details') || el.id === 'preset' || el.id === 'loadPreset' || el.id === 'generate' || el.id.startsWith('gen') || el.id.startsWith('batch')) return;
    el.disabled = on;
  });
  $('modeHint').textContent = on ? 'Battle running. Press Reset to edit the armies and map.' : modeHint();
  // say so where the eye is, under each Add button, not only at the top of the panel
  document.querySelectorAll('#panel .add-note').forEach((n) => { n.textContent = on ? 'Battle running: press Reset to add or change units.' : ''; n.classList.toggle('locked', on); });
}
function modeHint() {
  if (scn().carnival) return 'Carnival of Chaos. Each army forms up in its gate; the carnival between them is hostile to both. Twelve zones, each with a Carnival Banner guarded by a boss: kill the boss, then stand on the banner to take the zone and its perk. Rides shove and carry, mini-games pay out Rancid Tickets (spent on engineers and supply wagons). Win as in a field battle, or on points at the time limit: banners held, +2 a boss, +6 the Leechlord.';
  if (scn().manor?.map === 'zoo') return 'The Draynor Zoological Gardens: eight paddocks of loose beasts round the walled Menagerie, and east of them the Abyssal Aquarium over its tanks and the tidal lagoon. The keepers hold the Menagerie; the host comes up the gaslit drive from the south. Bring five soldiers to a place to take what it keeps: the handlers and mastiffs of the Menagerie, the keepers\' stores of the paddocks, the Abyssal Divers and the sea beasts of the aquarium, the Rime-Seer of the Polar Grotto. The beasts of the paddocks attack anyone who comes near. Press Draynor Manor again for the Yacht Harbour.';
  if (scn().manor?.map === 'harbour') return 'The Draynor Yacht Harbour: the black lake, the domed rotunda of the yacht dock on its round quay, the colonnades along the bank, the long pier and the yachts at their moorings, the Yacht Club on the north shore, the promenade and its pavilions, the submarine pen and the Isle of the Shrine. The boatmen hold the rotunda; take it and the yachts sail for you. Take the pen for the diving boats, the isle for the Tide-Witch, the club for its cellar and guests, and the lake itself for the thing that lives in it. Press Draynor Manor again for the Bathhouse.';
  if (scn().manor?.map === 'opera') return 'The Draynor Grand Opera: the forecourt and its fountains, the marble foyer, the stalls under two chandeliers, two tiers of boxes, the stage and its fly galleries, the dressing rooms behind. The company holds the foyer; the host comes through the great doors or the side doors. Each room gives its retainers to the first side to bring five soldiers to it: the Lyric Muses of the auditorium, the Astral Courtesans of the boxes, the Shadow-Veiled Dancers and Astral Magus of the stage, the attendants of the dressing rooms, the Pyromancer of the forecourt. Press Draynor Manor again for Morgan\'s Plot.';
  if (scn().manor?.map === 'plot') return 'Morgan\'s Plot: the Draynor cemetery and its crypts, the ruined chapel, the livery stables, the hounds\' kennels and the Observatory with the Gamesman\'s chessboard. The sextons hold the stables. Take the crypts to raise their dead and the Crypt Necromancer, the stables for the skeleton and ghost horses, the kennels for the war hounds and werewolves, the chapel for the Stone-Speaker, the Observatory for the Storm-Caller and the Astrolabe Sentinels. Press Draynor Manor again for the Vault.';
  if (scn().manor?.map === 'vault') return 'The Draynor Vault: the Guardian\'s Repository, cut from the rock under the manor. The host comes down by the Brass Elevator; the wardens hold the Central Rotunda, the corridor round it and the hall behind the Astrolabe Vault Door. There are three ways in: break the great door, squeeze through the service passage beside it, or take the sappers\' tunnel to the Private Viewing Salon. The first side to bring five soldiers to a room wins what it keeps: the Astrolabe Sentinels of the guardroom, the Astral Magus of the Rare Manuscripts, the Reliquary Guardians of the art wing, the dancers and Star-Weavers of the salon, the Warlock of the Containment Alcove, and in the treasury the Gem-Clad Hoard Dragon, the Gilded Knights and the Gemstone Golems. The containment circle has failed: demons come through its gate until someone breaks it. Press Draynor Manor again for the next map.';
  if (scn().manor?.map === 'bathhouse') return 'The Draynor Bathhouse by night: the Grand Karazhan Bathhouse and Thermal Sanctum. The household holds the Astral Lounge, the Upper Colonnade and the reception hall; the host comes up from the south to the main door, the Caldarium\'s west door, the steam chambers, the rotunda and the open mouth of the grotto. Each unclaimed room gives its retainers to the first side to bring five soldiers to it: the Clockwork and Mirror Automata of the Reflecting Atrium (and the thing in its pool), the Ember-Matron of the Obsidian Caldarium, the Lotus Attendants of the steam chambers, the Rime-Seer of the Cold Plunge, the Tide-Witch and Abyssal Divers of the Mineral Grotto, the Obsidian Wardens of the sauna wing, the Shadow-Veiled Dancers and Mud-Alchemist of the suites, the Lyric Muses of the tonic bar, the Star-Weavers and Astral Magus of the astronomy alcove, the Shadow-Hound Handlers and the Sable Mariners outside. Peacocks, white tigers, panthers and stags wander the halls and harm no one. Press Draynor Manor again for the Grand Opera.';
  if (scn().manor?.map === 'manor') return 'Draynor Manor by night: the Main House and its wings, all on the ground. The host comes in by the gatehouse, between the two gate towers and their bronze beasts, into the garden: the carriage sweep round the Great Fountain, the unicorn terrace to the west, the hedge maze and the orangery to the east, the Water Organ over its long pool. The household holds the Grand Foyer in the main block, with the Scullery, the Banquet Hall, the Guardian\'s Study, the Secret Bedchamber behind its bookcase and the Eastern Gallery round it. Doorways lead on into the wings: west to the Repository Library, the Celestial Laboratory north of it and the Menagerie wing at the far end; east to the Guest Chambers and Haunted Washroom, the Opera Hall, the Gamesman\'s Watchroom and the Netherspace Rift (where a demon gate stands open), and the domed rotunda of the Count\'s Crypt. Every room is a rally point that gives its retainers to the first side to bring five soldiers to it. The menagerie, the opera and the crypt have doors of their own on the terrace. Behind the house are the gallows hill and the herb garden. The manor stands deep in a haunted wood: black firs and hanging oaks press on every side and run on past the edge of the map into the fog, with mist between the trunks and eyes in the dark. Press Draynor Manor again for the next part of the estate.';
  if (scn().ctf) return 'Capture the flag. Each fort keeps a flag at its heart: take the enemy flag and carry it to your own stand to score. Kill the carrier and the flag falls. The fallen return at their fort. First to three, or the higher score when time runs out.';
  return {
    field: 'Two armies deploy on opposite edges. Each holds rally points (the tall banners): take a point by standing on it unopposed. To win, hold them all and kill the enemy general, or destroy his army. Medics carry the wounded to aid tents.',
    amphibious: 'Side A rides landing craft from the sea onto the island. Defenders shoot at boats before they beach; a sunk boat drowns everyone aboard.',
    naval: 'Ships fire broadsides at targets abeam, board weaker crews to capture them, and fight sea creatures. Levels are the sailing level needed for each hull.',
  }[state.mode];
}

document.querySelectorAll('.modes button').forEach((btn) => {
  btn.onclick = () => setMode(btn.dataset.mode);
});
function setMode(mode) {
  state.mode = mode;
  const flags = !!state.scn[mode]?.ctf, carn = !!state.scn[mode]?.carnival, manor = !!state.scn[mode]?.manor; // a flag match, the carnival or the manor is a field battle with its own button lit
  document.querySelectorAll('.modes button').forEach((b) => b.classList.toggle('on', b.id === 'ctfBtn' ? flags : b.id === 'carnivalBtn' ? carn : b.id === 'manorBtn' ? manor : b.dataset.mode === mode && !flags && !carn && !manor));
  sim.playing = false; sim.started = false;
  lockEditing(false);
  ticker.replaceChildren();
  setTool(null);
  $('mapBlock').hidden = isNaval();
  $('seaBlock').hidden = !isNaval();
  if (!isNaval()) {
    unitOptions($('placeUnit'), false);
    $('mapShape').value = scn().shape || (mode === 'amphibious' ? 'island' : 'plains');
    $('mapBiome').value = scn().biome || 'temperate';
    $('mapSize').value = String(scn().size);
  }
  renderSides();
  renderPresets();
  buildSim(sim.seed);
  persist();
}

// ---------- presets ----------
function renderPresets() {
  const sel = $('preset');
  sel.replaceChildren(...PRESETS.map((p) => {
    const o = document.createElement('option');
    o.value = p.id; o.textContent = p.name + (p.mode !== state.mode ? `  (${p.mode === 'naval' ? 'Naval' : p.mode === 'amphibious' ? 'Island assault' : 'Field'})` : '');
    return o;
  }));
  const first = PRESETS.find((p) => p.mode === state.mode);
  if (first) sel.value = first.id;
}
$('loadPreset').onclick = () => {
  const p = PRESETS.find((x) => x.id === $('preset').value);
  if (!p) return;
  state.scn[p.mode] = clone({ ...p.scn, mode: p.mode === 'naval' ? undefined : p.mode });
  setMode(p.mode);
  $('preset').value = p.id;
};

// ---------- generated scenarios ----------
{
  // the big maps first; the single settlements are kept for smaller fights
  const big = document.createElement('optgroup'), small = document.createElement('optgroup');
  big.label = 'Campaigns (the big maps)'; small.label = 'One settlement (smaller fights)';
  for (const [k, v] of Object.entries(SITES)) (v.big ? big : small).append(new Option(v.name, k));
  $('genSite').replaceChildren(new Option('Any place', ''), big, small);
}
$('genSite').value = '';
$('genSea').append(...Object.entries(SEA_THEMES).map(([k, v]) => new Option(v, k)));
for (const id of ['genDef', 'genAtt']) {
  // factions grouped the way the realms are: the first seven, then order, destruction, the undead and distant lands
  const groups = new Map();
  for (const [k, v] of Object.entries(FACTIONS)) { const gname = v.group || 'The First Factions'; if (!groups.has(gname)) groups.set(gname, []); groups.get(gname).push(new Option(v.name, k)); }
  $(id).replaceChildren(new Option('Any faction', ''), ...[...groups].map(([gname, opts]) => { const og = document.createElement('optgroup'); og.label = gname; og.append(...opts); return og; }));
}
$('genDef').value = 'crimson'; // the Crimson Aristocracy hold every generated map unless another defender is chosen
$('generate').onclick = () => {
  const sites = Object.keys(SITES);
  // on the sea, Generate makes a sea battle unless a place on land was asked for by name
  void sites; // with no place named, a land battle is a borderland war and an island assault an island campaign
  const g = generateScenario({ site: $('genSite').value || (isNaval() ? 'sea' : state.mode === 'amphibious' ? 'isles' : 'region'), defender: $('genDef').value, attacker: $('genAtt').value, theme: $('genSea').value, size: +$('genSize').value, seed: 1 + Math.floor(Math.random() * 1e9) });
  state.scn[g.mode] = clone({ ...g.scn, mode: g.mode });
  setMode(g.mode);
  $('genName').textContent = g.name;
  pushTicker([{ side: 1, text: g.name }]);
};
// capture the flag: two forts in the chosen factions' styles (or any two), each with a flag to steal
$('ctfBtn').onclick = () => {
  if (sim.started) $('reset').click();
  const was = $('genSite').value;
  $('genSite').value = 'ctf'; $('generate').click(); $('genSite').value = was;
  closePanelOnPhone();
};
// the Carnival of Chaos: the chosen armies (or any two) fight through the plague carnival
$('carnivalBtn').onclick = () => {
  if (sim.started) $('reset').click();
  const was = $('genSite').value;
  $('genSite').value = 'carnival'; $('generate').click(); $('genSite').value = was;
  closePanelOnPhone();
};
// Draynor Manor: the house of Draynor, the garrison inside and the host in the forecourt
$('manorBtn').onclick = () => {
  if (sim.started) $('reset').click();
  const was = $('genSite').value;
  // the mode has several maps: each press of the button while one is up brings the next
  const maps = ['manor', 'zoo', 'harbour', 'bathhouse', 'opera', 'plot', 'vault'], now = scn().manor ? (scn().manor.map || 'manor') : null;
  $('genSite').value = now ? maps[(maps.indexOf(now) + 1) % maps.length] : maps[0]; $('generate').click(); $('genSite').value = was;
  closePanelOnPhone();
};
// the button in the run bar: one press, a new map
$('genMap').onclick = () => { if (sim.started) $('reset').click(); $('generate').click(); closePanelOnPhone(); };

// ---------- armies ----------
const addMemory = {}; // per mode and side: the unit and count last added
let addedNote = null; // what the last press of Add did, shown under the button after the panel redraws
/**
 * a button that answers a tap reliably on phones as well as a click: on a touch screen the press fires when the
 * finger lifts without having moved (so a tap that also closes the on-screen keyboard is not lost), and the
 * click that follows is ignored
 */
let touchPresses = 0; // touches that already pressed a button: the clicks the browser sends after them (however late) are not second presses
function tapped(el, fn) {
  let downAt = null;
  el.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') touchPresses = 0; downAt = e.pointerType === 'mouse' ? null : { x: e.clientX, y: e.clientY }; });
  el.addEventListener('pointerup', (e) => {
    if (downAt && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) < 12) { e.preventDefault(); touchPresses++; fn(); }
    downAt = null;
  });
  el.addEventListener('pointercancel', () => { downAt = null; });
  el.addEventListener('click', () => { if (touchPresses > 0) { touchPresses--; return; } fn(); });
}
// a touch that lifts anywhere else and sends no click must not swallow the next real click
document.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') touchPresses = 0; }, true);
function unitOptions(sel, withLevels = true, withShips = false) {
  sel.replaceChildren();
  const groups = new Map();
  if (isNaval()) {
    const d = navalDefs();
    groups.set('Ships', Object.values(d.SHIPS));
    groups.set('Sea creatures', Object.values(d.CREATURES));
  } else {
    for (const u of Object.values(roster())) {
      const c = u.category || 'Imported';
      if (!groups.has(c)) groups.set(c, []);
      groups.get(c).push(u);
    }
    if (withShips) groups.set('Fire-support ships', Object.values(navalDefs().SHIPS).map((x) => ({ ...x, id: `ship:${x.id}` })));
    if (withShips) groups.set('Zeppelins', Object.values(AIRSHIPS).map((x) => ({ ...x, id: `air:${x.id}` })));
  }
  for (const [name, list] of groups) {
    const og = document.createElement('optgroup'); og.label = name;
    for (const u of list) {
      const o = document.createElement('option');
      o.value = u.id;
      o.textContent = withLevels ? `${u.name} (lvl ${levelOf(u)})` : u.name;
      if (u.note) o.title = u.note;
      og.append(o);
    }
    sel.append(og);
  }
}

function unitCard(def) {
  const card = document.createElement('div');
  card.className = 'unitcard';
  if (!def) return card;
  const chips = (list) => `<div class="chips">${list.map((t) => `<span class="chip">${t}</span>`).join('')}</div>`;
  if (def.hangar) {
    const c = def.cannons, u = roster();
    card.innerHTML = `<div><b>${def.name}</b> · war zeppelin</div>
      <div class="stats"><span>Hull ${def.hull}</span><span>Armour ${def.armour}</span><span>Crew ${def.crew}</span><span>Speed ${def.speed}</span>
      <span>Guns ${c.perSide}×2</span><span>Dmg ${c.dmg[0]}–${c.dmg[1]}</span><span>Range ${c.range}</span><span>Bombs ${def.bombs.maxHit}</span></div>
      ${chips([`hangar: ${def.hangar.count} ${u[def.hangar.unit]?.name || def.hangar.unit}s`, `${def.pods.pods} pods of ${def.pods.perPod} ${u[def.pods.unit]?.name || def.pods.unit}`, `ladders lift ${def.ladders.capacity}`, 'boards and can be boarded'])}`;
  } else if (def.hull) {
    const c = def.cannons;
    card.innerHTML = `<div><b>${def.name}</b> · sailing level ${def.level}</div>
      <div class="stats"><span>Hull ${def.hull}</span><span>Armour ${def.armour}</span><span>Crew ${def.crew}</span><span>Speed ${def.speed}</span>
      <span>Guns ${c.perSide}×2</span><span>Dmg ${c.dmg[0]}–${c.dmg[1]}</span><span>Range ${c.range || def.musket?.range}</span><span>Reload ${c.reload}t</span></div>`;
  } else if (def.attack) {
    const a = def.attack;
    card.innerHTML = `<div><b>${def.name}</b> · level ${def.level}</div>
      <div class="stats"><span>HP ${def.hp}</span><span>Armour ${def.armour}</span><span>Speed ${def.speed}</span><span>Size ${def.size}</span>
      <span>Max hit ${a.maxHit}</span><span>Range ${a.range}</span><span>Every ${a.speed}t</span><span>Acc ${Math.round(a.acc * 100)}%</span></div>
      ${def.abilities.length ? chips(def.abilities.map((x) => x.type)) : ''}`;
  } else {
    const d = prepareDef(def);
    card.innerHTML = `<div><b>${d.name}</b> · combat level ${d.level} · ${d.style}, ${d.role}</div>
      <div class="stats"><span>HP ${d.hp}</span><span>Att ${d.att}</span><span>Str ${d.str}</span><span>Def ${d.def}</span>
      <span>Rng ${d.rng}</span><span>Mag ${d.mag}</span><span>Max ${d.max}</span><span>Spd ${d.speed}t</span>
      <span>Range ${d.range}</span><span>Move ${d.move}</span><span>Size ${d.size}</span><span>${(d.speed * 0.6).toFixed(1)}s/hit</span></div>
      ${d.abilities.length ? chips(d.abilities.map((x) => x.type + (x.style ? ` vs ${x.style}` : ''))) : ''}`;
  }
  return card;
}

function renderSides() {
  const wrap = $('sides');
  wrap.replaceChildren();
  scn().sides.forEach((side, si) => {
    side.groups ||= []; side.placed ||= [];
    const el = document.createElement('div');
    el.className = `side ${si ? 'b' : 'a'}`;
    const head = document.createElement('div'); head.className = 'side-head';
    head.innerHTML = `<span class="tag">${'AB'[si]}</span>`;
    const name = document.createElement('input');
    name.id = `sideName${si}`; name.value = side.name || ''; name.setAttribute('aria-label', `Side ${'AB'[si]} name`);
    name.oninput = () => { side.name = name.value; updateHud(); persist(); };
    head.append(name);
    if (!isNaval()) {
      const post = document.createElement('select');
      post.id = `posture${si}`; post.setAttribute('aria-label', 'Posture');
      post.innerHTML = '<option value="attack">Attack</option><option value="defend">Defend</option>';
      post.value = side.posture || 'attack';
      post.onchange = () => { side.posture = post.value; rebuildPreview(); };
      head.append(post);
    }
    el.append(head);

    const ul = document.createElement('ul'); ul.className = 'groups';
    side.ships ||= []; side.airships ||= []; side.crafts ||= [];
    const rows = [...side.groups.map((g, gi) => ({ g, gi, arr: side.groups, ship: false })),
      ...(isNaval() ? [] : side.ships.map((g, gi) => ({ g, gi, arr: side.ships, ship: true }))),
      ...(isNaval() ? [] : side.airships.map((g, gi) => ({ g, gi, arr: side.airships, ship: true, air: true })))];
    rows.forEach(({ g, gi, arr, ship, air }) => {
      const def = air ? AIRSHIPS[g.unit] : ship ? navalDefs().SHIPS[g.unit] : defFor(g.unit);
      const li = document.createElement('li'); li.dataset.unit = g.unit;
      if (ship) li.className = air ? 'ship air' : 'ship';
      const nm = document.createElement('span'); nm.className = 'nm';
      nm.innerHTML = `${def?.name || g.unit} <span class="lv">lvl ${def ? levelOf(def) : '?'}</span>`;
      if (def?.note) nm.title = def.note; // a designed ship or sky-beast says what it does
      nm.onclick = () => { const old = el.querySelector('.unitcard'); old?.replaceWith(unitCard(def)); };
      const qty = document.createElement('input');
      qty.type = 'number'; qty.min = 0; qty.max = air ? 6 : isNaval() || ship ? (ship ? 30 : 60) : 500; qty.value = g.count;
      qty.id = `qty${si}_${air ? 'a' : ship ? 's' : ''}${gi}`; qty.setAttribute('aria-label', `${def?.name} count`);
      qty.onchange = () => { g.count = Math.max(0, Math.min(+qty.max, +qty.value || 0)); qty.value = g.count; renderTotals(); rebuildPreview(); };
      const rm = document.createElement('button'); rm.type = 'button'; rm.textContent = 'Remove'; rm.setAttribute('aria-label', `Remove ${def?.name}`);
      rm.onclick = () => { arr.splice(gi, 1); renderSides(); rebuildPreview(); };
      li.append(nm, qty, rm);
      ul.append(li);
    });
    el.append(ul);

    // adding units: search by name, faction or level, pick from the results, set how many, and add
    const add = document.createElement('div'); add.className = 'adder';
    const sel = document.createElement('select'); sel.id = `addUnit${si}`; sel.setAttribute('aria-label', 'Unit to add'); sel.className = 'adder-all';
    unitOptions(sel, true, true);
    const search = document.createElement('input'); search.type = 'search'; search.id = `addSearch${si}`; search.className = 'adder-search';
    search.placeholder = 'Search units to add…'; search.setAttribute('aria-label', `Search units to add to ${side.name || `side ${'AB'[si]}`}`); search.autocomplete = 'off';
    const picks = document.createElement('div'); picks.className = 'picks'; picks.setAttribute('role', 'listbox'); picks.hidden = true;
    const opts = [...sel.options].map((o) => ({ value: o.value, text: o.textContent, group: o.parentElement?.label || '', hay: `${o.textContent} ${o.parentElement?.label || ''} ${o.value}`.toLowerCase() }));
    const showPicks = () => {
      const words = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      picks.replaceChildren();
      if (!words.length) { picks.hidden = true; return; }
      const hits = opts.filter((o) => words.every((w) => o.hay.includes(w)));
      for (const o of hits.slice(0, 60)) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'pick'; b.setAttribute('role', 'option');
        b.setAttribute('aria-selected', o.value === sel.value ? 'true' : 'false');
        b.innerHTML = `<span class="pn"></span><span class="pg"></span>`;
        b.querySelector('.pn').textContent = o.text; b.querySelector('.pg').textContent = o.group;
        tapped(b, () => { sel.value = o.value; sel.dispatchEvent(new Event('change')); search.value = ''; search.blur(); picks.hidden = true; });
        picks.append(b);
      }
      if (!hits.length) { const p = document.createElement('p'); p.className = 'hint'; p.textContent = 'No units match.'; picks.append(p); }
      else if (hits.length > 60) { const p = document.createElement('p'); p.className = 'hint'; p.textContent = `${hits.length - 60} more: type more to narrow it down.`; picks.append(p); }
      picks.hidden = false;
    };
    search.oninput = showPicks;
    search.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); picks.querySelector('.pick')?.click(); } if (e.key === 'Escape') { search.value = ''; showPicks(); } };
    const bar = document.createElement('div'); bar.className = 'addbar';
    const minus = document.createElement('button'); minus.type = 'button'; minus.className = 'step'; minus.textContent = '−'; minus.setAttribute('aria-label', 'Fewer');
    const plus = document.createElement('button'); plus.type = 'button'; plus.className = 'step'; plus.textContent = '+'; plus.setAttribute('aria-label', 'More');
    const qty = document.createElement('input'); qty.type = 'number'; qty.min = 1; qty.value = isNaval() ? 1 : 10; qty.id = `addQty${si}`; qty.setAttribute('aria-label', 'Quantity'); qty.inputMode = 'numeric';
    const stepBy = () => (isNaval() ? 1 : +qty.value >= 20 ? 10 : +qty.value >= 5 ? 5 : 1);
    tapped(minus, () => { qty.value = Math.max(1, (+qty.value || 1) - stepBy()); label(); });
    tapped(plus, () => { qty.value = Math.min(500, (+qty.value || 0) + stepBy()); label(); });
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'primary add-btn';
    const label = () => { const o = sel.selectedOptions[0]; btn.textContent = `Add ${sel.value.startsWith('air:') ? 1 : Math.max(1, +qty.value || 1)} × ${(o?.textContent || 'unit').replace(/ \(lvl \d+\)$/, '')}`; };
    qty.oninput = label;
    tapped(btn, () => {
      const n = Math.max(1, +qty.value || 1);
      const isShip = sel.value.startsWith('ship:'), isAir = sel.value.startsWith('air:');
      const arr = isAir ? side.airships : isShip ? side.ships : side.groups, id = isAir ? sel.value.slice(4) : isShip ? sel.value.slice(5) : sel.value;
      let cap = isAir ? 6 : isShip ? 30 : 500;
      const ex = arr.find((g) => g.unit === id);
      // on a phone the whole battle is capped (see PHONE_CAP): add only what still fits
      let room = Infinity;
      if (PHONE && !isAir && !isShip && !isNaval()) {
        room = PHONE_CAP - armySize(scn());
        if (room <= 0) { addedNote = { si, unit: id, text: `Phone limit reached (${PHONE_CAP} units in all): nothing added` }; const top = $('panel').scrollTop; renderSides(); $('panel').scrollTop = top; return; }
      }
      const want = Math.min(isAir ? 1 : n, room);
      if (ex) ex.count = Math.min(cap, ex.count + want); else arr.push({ unit: id, count: Math.min(want, cap) });
      (addMemory[isNaval() ? 'n' : 'l'] ||= [])[si] = { unit: sel.value, n };
      const panel = $('panel'), top = panel.scrollTop;
      addedNote = { si, unit: id, text: `Added ${want} × ${(sel.selectedOptions[0]?.textContent || id).replace(/ \(lvl \d+\)$/, '')}${want < n ? ` (the phone limit is ${PHONE_CAP} units)` : ''}` };
      renderSides(); rebuildPreview();
      panel.scrollTop = top; // stay where you were in the list
    });
    // remember what was last added on this side, so adding more of it is one tap
    const last = (addMemory[isNaval() ? 'n' : 'l'] ||= [])[si];
    if (last && [...sel.options].some((o) => o.value === last.unit)) { sel.value = last.unit; qty.value = last.n; }
    bar.append(minus, qty, plus);
    const note = document.createElement('p'); note.className = 'add-note'; note.setAttribute('role', 'status');
    if (addedNote && addedNote.si === si) {
      note.textContent = `${addedNote.text} to ${side.name || `side ${'AB'[si]}`}`;
      // light up the row that grew
      const unitRow = [...ul.children].find((li) => li.dataset.unit === addedNote.unit);
      if (unitRow) unitRow.classList.add('just-added');
      addedNote = null;
    }
    add.append(search, picks, sel, bar, btn, note);
    el.append(add);
    label();
    const card = unitCard(defFor(sel.value));
    sel.onchange = () => { el.querySelector('.unitcard').replaceWith(unitCard(defFor(sel.value))); label(); };
    el.append(card);
    const tot = document.createElement('div'); tot.className = 'side-total'; tot.dataset.side = si;
    el.append(tot);
    wrap.append(el);
  });
  renderTotals();
  const ps = $('placeSide');
  ps.options[0].textContent = scn().sides[0].name || 'Side A';
  ps.options[1].textContent = scn().sides[1].name || 'Side B';
}
function renderTotals() {
  document.querySelectorAll('.side-total').forEach((el) => {
    const side = scn().sides[+el.dataset.side];
    const n = side.groups.reduce((a, g) => a + g.count, 0) + (side.placed?.length || 0);
    const ships = isNaval() ? 0 : (side.ships || []).reduce((a, g) => a + g.count, 0);
    const placed = side.placed?.length ? `, ${side.placed.length} hand-placed` : '';
    const zeps = isNaval() ? 0 : (side.airships || []).reduce((a, g) => a + g.count, 0), boats = isNaval() ? 0 : (side.crafts || []).length;
    el.textContent = `${n} ${isNaval() ? 'vessels and creatures' : 'units'}${placed}${ships ? `, ${ships} ship${ships > 1 ? 's' : ''} offshore` : ''}${zeps ? `, ${zeps} zeppelin${zeps > 1 ? 's' : ''}` : ''}${boats ? `, ${boats} landing craft` : ''}`;
  });
}

// ---------- map editor ----------
function renderPalette() {
  const pal = $('palette'), guns = $('gunPalette');
  pal.replaceChildren(); guns.replaceChildren();
  for (const [id, s] of Object.entries(STRUCTURES)) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = s.name; b.dataset.tool = id;
    const flags = [s.blocksMove && 'blocks movement', s.blocksLos && 'blocks sight', s.cover && 'gives cover', s.elevated && 'raised: +2 range'].filter(Boolean).join(', ');
    const w = s.weapon;
    b.title = w ? `range ${w.range}${w.minRange ? ` (min ${w.minRange})` : ''}, max hit ${w.maxHit}, every ${w.speed} ticks${w.splash ? `, blast ${w.splash}` : ''}, ×${w.antiShip} vs ships${w.indirect ? ', fires over walls' : ''}` : `${s.w}×${s.h}, ${flags}`;
    b.onclick = () => setTool(state.tool?.id === id ? null : { kind: 'structure', id });
    (w ? guns : pal).append(b);
  }
  const fp = $('fortPalette');
  fp.replaceChildren();
  for (const [id, f] of Object.entries(FORTS)) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = f.name; b.dataset.tool = `fort:${id}`;
    const w = f.weapon;
    b.title = `${f.hp} hp, garrison ${f.garrison}, ${w.shots} shots of ${w.dmg[0]}–${w.dmg[1]}, range ${w.range}${w.vsCreature ? `, ×${w.vsCreature} vs creatures` : ''}${w.splash ? `, blast ${w.splash}` : ''}`;
    b.onclick = () => setTool(state.tool?.id === `fort:${id}` ? null : { kind: 'fort', id: `fort:${id}`, type: id });
    fp.append(b);
  }
  const er = document.createElement('button');
  er.type = 'button'; er.textContent = 'Erase'; er.dataset.tool = 'erase';
  er.onclick = () => setTool(state.tool?.kind === 'erase' ? null : { kind: 'erase', id: 'erase' });
  pal.append(er);
}
function setTool(t) {
  state.tool = t;
  document.querySelectorAll('#palette button, #gunPalette button, #fortPalette button').forEach((b) => b.classList.toggle('on', !!t && b.dataset.tool === t.id));
  $('islandTool').classList.toggle('on', t?.kind === 'island');
  $('kitSmall').classList.toggle('on', t?.id === 'kit16');
  $('kitLarge').classList.toggle('on', t?.id === 'kit24');
  $('seaErase').classList.toggle('on', t?.kind === 'seaErase');
  $('placeTool').classList.toggle('on', t?.kind === 'unit');
  $('moveTool').classList.toggle('on', t?.kind === 'move');
  $('deleteTool').classList.toggle('on', t?.kind === 'delUnit');
  $('craftTool').classList.toggle('on', t?.kind === 'craft');
  view?.showGhost?.(null);
}
$('rotate').onclick = () => { state.rot = (state.rot + 1) % 2; };
$('kitSmall').onclick = () => setTool(state.tool?.id === 'kit16' ? null : { kind: 'kit', id: 'kit16', size: 16 });
$('kitLarge').onclick = () => setTool(state.tool?.id === 'kit24' ? null : { kind: 'kit', id: 'kit24', size: 24 });
window.addEventListener('keydown', (e) => { if (e.key === 'r' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) state.rot = (state.rot + 1) % 2; if (e.key === 'Escape') setTool(null); });
$('clearMap').onclick = () => { scn().structures = []; scn().sides.forEach((s) => { s.placed = []; s.crafts = []; }); renderTotals(); rebuildPreview(); };
$('mapSize').onchange = (e) => {
  const n = +e.target.value;
  scn().size = n;
  scn().structures = scn().structures.filter((s) => s.x < n && s.y < n);
  scn().sides.forEach((s) => (s.placed = s.placed.filter((p) => p.x < n && p.y < n)));
  rebuildPreview();
};
$('placeTool').onclick = () => {
  if (state.tool?.kind === 'unit') return setTool(null);
  setTool({ kind: 'unit', id: 'unit', side: +$('placeSide').value, unit: $('placeUnit').value, brush: Math.max(1, Math.min(200, +$('placeBrush').value || 1)), form: $('placeForm').value });
};
const brushRadius = () => Math.max(1, Math.ceil(Math.sqrt(Math.max(1, +$('placeBrush').value || 1)) / 2) + 1);
$('moveTool').onclick = () => setTool(state.tool?.kind === 'move' ? null : { kind: 'move', id: 'move', brush: +$('placeBrush').value || 1, held: null });
$('deleteTool').onclick = () => setTool(state.tool?.kind === 'delUnit' ? null : { kind: 'delUnit', id: 'delUnit', brush: +$('placeBrush').value || 1 });
$('craftTool').onclick = () => setTool(state.tool?.kind === 'craft' ? null : { kind: 'craft', id: 'craft', side: +$('placeSide').value });

// Troops that deployed automatically become hand-placed where they stand, so they can be moved or removed one by one.
function pinSide(si) {
  const side = scn().sides[si], b = sim.b;
  if (!b || !side.groups.some((g) => g.count > 0)) return;
  const mine = b.units.filter((u) => u.side === si);
  if (mine.some((u) => u.aboard >= 0)) return; // boat-borne troops stay with their boats
  side.placed = mine.map((u) => ({ unit: u.def.id, x: u.x, y: u.y }));
  side.groups = [];
  renderSides();
}
// offsets for n soldiers in a formation facing the enemy (side A faces east)
function formation(form, n, size, side) {
  const f = side === 0 ? 1 : -1, out = [];
  if (form === 'line') { const ranks = n > 24 ? 3 : n > 8 ? 2 : 1, w = Math.ceil(n / ranks); for (let i = 0; i < n; i++) out.push([-(Math.floor(i / w)) * f, (i % w) - Math.floor(w / 2)]); }
  else if (form === 'column') { const files = n > 20 ? 3 : 2; for (let i = 0; i < n; i++) out.push([-Math.floor(i / files) * f, (i % files) - Math.floor(files / 2)]); }
  else if (form === 'wedge') { for (let r = 0, i = 0; i < n; r++) for (let k = -r; k <= r && i < n; k++, i++) out.push([-r * f, k]); }
  else if (form === 'circle') { const R = Math.max(1.5, (n * 1.15) / (2 * Math.PI)); for (let i = 0; i < n; i++) out.push([Math.round(Math.cos((i / n) * 2 * Math.PI) * R), Math.round(Math.sin((i / n) * 2 * Math.PI) * R)]); }
  else if (form === 'square') { const w = Math.ceil(Math.sqrt(n)), h = Math.ceil(n / w); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x === 0 || y === 0 || x === w - 1 || y === h - 1 || out.length + (w - 2) * (h - 2) < n) out.push([x - (w >> 1), y - (h >> 1)]); out.length = Math.min(out.length, n); }
  else return null; // 'block': fill outward from the tile
  return out.map(([x, y]) => [x * size, y * size]);
}
['placeSide', 'placeUnit', 'placeBrush', 'placeForm'].forEach((id) => $(id).addEventListener('change', () => { if (state.tool?.kind === 'unit') { setTool(null); $('placeTool').click(); } }));

function applyTool(tile) {
  const s = scn(), t = state.tool;
  if (!t || !tile || tile.x < 0 || tile.y < 0 || tile.x >= s.size || tile.y >= s.size) return;
  if (t.kind === 'structure') {
    const st = { type: t.id, x: tile.x, y: tile.y, rot: state.rot };
    if (STRUCTURES[t.id].stretch) st.len = Math.max(1, Math.min(40, +$('wallLen').value || 4));
    if (STRUCTURES[t.id].weapon && $('gunSide').value !== '') st.side = +$('gunSide').value;
    s.structures.push(st);
  } else if (t.kind === 'kit') {
    const side = $('gunSide').value === '' ? 1 : +$('gunSide').value;
    s.structures.push(...castleKit(tile.x, tile.y, Math.min(t.size, s.size - tile.x, s.size - tile.y), side, $('kitFacing').value));
  } else if (t.kind === 'erase') {
    const i = s.structures.findIndex((st) => { const { w, h } = structureFootprint(st); return tile.x >= st.x && tile.y >= st.y && tile.x < st.x + w && tile.y < st.y + h; });
    if (i >= 0) s.structures.splice(i, 1);
    else for (const side of s.sides) side.placed = side.placed.filter((p) => Math.abs(p.x - tile.x) > 1 || Math.abs(p.y - tile.y) > 1);
  } else if (t.kind === 'craft') {
    if (sim.b.terrain[tile.y * sim.b.W + tile.x] !== 3) { $('placeHint').textContent = 'Landing craft go on open water.'; return; }
    (s.sides[t.side].crafts ||= []).push({ x: tile.x, y: tile.y });
    $('placeHint').textContent = 'Each craft carries the next six foot soldiers from that side\'s army list to the nearest enemy shore.';
    renderTotals();
  } else if (t.kind === 'delUnit') {
    const r = brushRadius() - 1;
    let hit = false;
    s.sides.forEach((side, si) => {
      if (sim.b.units.some((u) => u.side === si && u.aboard < 0 && Math.abs(u.x - tile.x) <= r && Math.abs(u.y - tile.y) <= r) && !side.placed.some((p) => Math.abs(p.x - tile.x) <= r && Math.abs(p.y - tile.y) <= r)) pinSide(si);
      const n = side.placed.length + (side.crafts || []).length;
      side.placed = side.placed.filter((p) => Math.abs(p.x - tile.x) > r || Math.abs(p.y - tile.y) > r);
      side.crafts = (side.crafts || []).filter((c) => Math.abs(c.x - tile.x) > 1 || Math.abs(c.y - tile.y) > 1);
      if (side.placed.length + side.crafts.length !== n) hit = true;
    });
    if (hit) renderSides();
  } else if (t.kind === 'move') {
    if (!t.held) {
      const r = brushRadius() - 1;
      s.sides.forEach((side, si) => { if (sim.b.units.some((u) => u.side === si && u.aboard < 0 && Math.abs(u.x - tile.x) <= r && Math.abs(u.y - tile.y) <= r)) pinSide(si); });
      const held = [];
      s.sides.forEach((side, si) => {
        side.placed.forEach((p) => { if (Math.abs(p.x - tile.x) <= r && Math.abs(p.y - tile.y) <= r) held.push({ p, si }); });
        (side.crafts || []).forEach((c) => { if (Math.abs(c.x - tile.x) <= 1 && Math.abs(c.y - tile.y) <= 1) held.push({ p: c, si, craft: true }); });
      });
      if (!held.length) { $('placeHint').textContent = 'Nothing to move there. Tap a group of troops, then tap where they should go.'; return; }
      t.held = held; t.from = tile;
      $('placeHint').textContent = `${held.length} picked up. Tap where they should go.`;
      return;
    }
    const dx = tile.x - t.from.x, dy = tile.y - t.from.y;
    for (const { p } of t.held) { p.x = Math.max(1, Math.min(s.size - 2, p.x + dx)); p.y = Math.max(1, Math.min(s.size - 2, p.y + dy)); }
    $('placeHint').textContent = `${t.held.length} moved. Tap another group to move it.`;
    t.held = null;
  } else if (t.kind === 'unit') {
    const def = prepareDef(roster()[t.unit]);
    const b = sim.b, taken = new Set();
    let placed = 0;
    const spots = formation(t.form, t.brush, def.size, t.side);
    if (spots) {
      for (const [dx, dy] of spots) {
        const x = tile.x + dx, y = tile.y + dy;
        if (taken.has(`${x},${y}`) || !canStand(b, x, y, def.size, -1)) continue;
        taken.add(`${x},${y}`);
        s.sides[t.side].placed.push({ unit: t.unit, x, y });
        placed++;
      }
    }
    for (let r = 0; !spots && r < 12 && placed < t.brush; r++) {
      for (let dy = -r; dy <= r && placed < t.brush; dy++) for (let dx = -r; dx <= r && placed < t.brush; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = tile.x + dx * def.size, y = tile.y + dy * def.size;
        if (taken.has(`${x},${y}`) || !canStand(b, x, y, def.size, -1)) continue;
        taken.add(`${x},${y}`);
        s.sides[t.side].placed.push({ unit: t.unit, x, y });
        placed++;
      }
    }
    renderTotals();
  }
  rebuildPreview();
}

// pointer handling: tap to apply, drag to orbit
const canvas = stage.renderer.domElement;
let down = null;
canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
let lastTap = null;
canvas.addEventListener('pointerup', (e) => {
  if (!down) return;
  const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
  down = null;
  // double-tap on a touch screen: close in on that spot
  if (e.pointerType !== 'mouse' && moved <= 12) {
    const now = performance.now();
    if (lastTap && now - lastTap.t < 320 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 40) {
      lastTap = null;
      const p = isNaval() ? view.pickPoint?.(e.clientX, e.clientY) : view.pickTile?.(e.clientX, e.clientY);
      if (p) stage.focusOn(p.x + (isNaval() ? 0 : 0.5), p.y + (isNaval() ? 0 : 0.5));
      return;
    }
    lastTap = { t: now, x: e.clientX, y: e.clientY };
  }
  if (moved > (e.pointerType === 'mouse' ? 8 : 14) || sim.started || !state.tool) return;
  if (isNaval()) applySeaTool(view.pickPoint(e.clientX, e.clientY));
  else applyTool(view.pickTile(e.clientX, e.clientY));
});
canvas.addEventListener('pointermove', (e) => {
  if (isNaval() || !(view instanceof LandView)) return;
  const tile = view.pickTile(e.clientX, e.clientY);
  if (state.tool && !sim.started && e.pointerType === 'mouse') view.showGhost(state.tool, tile, state.rot);
  showTip(e, tile);
});
canvas.addEventListener('pointerleave', () => { $('tip').hidden = true; view?.showGhost?.(null); });

function showTip(e, tile) {
  const tip = $('tip');
  const b = sim.b;
  if (!tile || !b || !b.occ || e.pointerType !== 'mouse') { tip.hidden = true; return; }
  const o = tile.x >= 0 && tile.y >= 0 && tile.x < b.W && tile.y < b.H ? b.occ[tile.y * b.W + tile.x] : 0;
  if (!o) { tip.hidden = true; return; }
  const u = b.units[o - 1];
  const r = $('view').getBoundingClientRect();
  tip.textContent = `${u.def.name}${u.def.tradeName ? `, ${u.def.tradeName}` : ''}${u.spec && u.spec !== 'line' ? ` (${u.spec})` : ''} · ${u.hp}/${u.def.hp} hp · ${u.kills} kills${u.carry ? ' · carrying supplies' : ''}${u.ammo !== undefined ? ` · ${u.ammo} shots left` : ''}`;
  tip.style.left = `${e.clientX - r.left + 14}px`; tip.style.top = `${e.clientY - r.top + 14}px`;
  tip.hidden = false;
}

// ---------- batch simulations ----------
let batch = null;
$('batchBtn').onclick = async () => {
  if (batch) return;
  const count = +$('batchCount').value;
  sim.playing = false; updateHud();
  $('progress').hidden = false; $('result').hidden = true;
  $('progressBar').style.width = '0%';
  $('progressText').textContent = `Running ${count.toLocaleString()} battles…`;
  const t0 = performance.now();
  batch = runBatch({
    kind: isNaval() ? 'naval' : 'land',
    scn: isNaval() ? clone(scn()) : { ...clone(scn()), mode: state.mode },
    roster: isNaval() ? navalDefs() : { units: roster(), ships: navalDefs().SHIPS },
    count,
    onProgress: (p) => { $('progressBar').style.width = `${Math.round(p * 100)}%`; $('progressText').textContent = `Running ${count.toLocaleString()} battles… ${Math.round(p * count).toLocaleString()} done`; },
  });
  try {
    const agg = await batch.promise;
    showResult(agg, (performance.now() - t0) / 1000);
  } catch { /* cancelled */ }
  batch = null;
  $('progress').hidden = true;
};
$('cancelBatch').onclick = () => { batch?.cancel(); batch = null; $('progress').hidden = true; };
$('closeResult').onclick = () => { $('result').hidden = true; };

function showResult(agg, secs) {
  const names = scn().sides.map((s, i) => s.name || `Side ${'AB'[i]}`);
  const top = agg.top;
  $('resMatchup').textContent = matchup();
  $('resWinner').textContent = agg.wins[top] ? names[top] : 'No winner';
  $('resWinner').style.color = top === 0 ? '#9cc0ff' : '#ff9a8e';
  $('resWon').textContent = `Won ${agg.wins[top].toLocaleString()} of ${agg.n.toLocaleString()} battles`;
  $('resAvgLabel').textContent = isNaval() ? 'Average afloat, captures included' : 'Average survivors left';
  $('resAvg').textContent = `${Math.round(agg.avgSurvivors)} / ${agg.initial[top]}`;
  $('resChartTitle').textContent = `${names[top]} left standing in ${agg.wins[top].toLocaleString()} wins`;
  const chart = $('resChart');
  chart.replaceChildren();
  const maxPct = Math.max(1, ...agg.hist.map(([, c]) => c / agg.n));
  let hist = agg.hist;
  if (hist.length > 24) {
    // bucket wide ranges so the chart stays readable
    const lo = hist[0][0], hi = hist[hist.length - 1][0], step = Math.ceil((hi - lo + 1) / 20);
    const m = new Map();
    for (const [k, c] of hist) { const b = lo + Math.floor((k - lo) / step) * step; m.set(b, (m.get(b) || 0) + c); }
    hist = [...m.entries()].map(([k, c]) => [`${k}–${k + step - 1}`, c]);
  }
  const maxC = Math.max(1, ...hist.map(([, c]) => c));
  for (const [k, c] of hist) {
    const pct = (c / agg.n) * 100;
    const col = document.createElement('div'); col.className = 'col';
    col.innerHTML = `<span class="pct">${pct < 1 ? '<1' : Math.round(pct)}%</span><i style="height:${(c / maxC) * 100}%"></i><span class="x">${k}</span>`;
    chart.append(col);
  }
  void maxPct;
  const other = 1 - top;
  $('resFoot').textContent = `${names[other]} won ${agg.wins[other].toLocaleString()}, ${agg.draws.toLocaleString()} stalemates. Average battle length ${fmtTime(agg.avgTicks)} of game time. Simulated in ${secs.toFixed(1)}s.`;
  $('result').hidden = false;
}

// ---------- import / export ----------
const NUM = ['hp', 'att', 'str', 'def', 'rng', 'mag'];
function normaliseUnit(id, u) {
  if (typeof u !== 'object' || !u) throw new Error(`${id} is not an object`);
  const out = { id, name: u.name || id, category: u.category || 'Imported', style: u.style || 'melee', speed: 4, range: 1, move: 1, size: 1, bonus: {}, abilities: [], ...u };
  out.id = id;
  for (const k of NUM) { out[k] = Number(out[k] ?? 1); if (!Number.isFinite(out[k])) throw new Error(`${id}.${k} must be a number`); }
  if (!['melee', 'ranged', 'magic'].includes(out.style)) throw new Error(`${id}.style must be melee, ranged or magic`);
  if (out.style !== 'melee' && out.range === 1) out.range = 7;
  out.model ||= { body: 'humanoid', skin: 0xb0a090, cloth: 0x6a6a7a, weapon: out.style === 'ranged' ? 'longbow' : out.style === 'magic' ? 'staff' : 'sword', scale: Math.min(2.4, 0.8 + out.size * 0.3) };
  return out;
}
$('importBtn').onclick = () => {
  const msg = $('importMsg');
  try {
    const data = JSON.parse($('importText').value);
    const sets = data.units || data.ships || data.creatures ? data : { units: data };
    let n = 0;
    for (const [id, u] of Object.entries(sets.units || {})) { custom.units[id] = normaliseUnit(id, u); n++; }
    for (const [id, s] of Object.entries(sets.ships || {})) {
      if (!s.hull || !s.cannons) throw new Error(`ship ${id} needs hull and cannons`);
      custom.ships[id] = { id, name: id, level: 1, armour: 0, speed: 0.5, turn: 6, crew: 10, len: 5, beam: 2, sails: 1, color: 0x6b4a2e, sail: 0xe8e2d0, ...s }; n++;
    }
    for (const [id, c] of Object.entries(sets.creatures || {})) {
      if (!c.hp || !c.attack) throw new Error(`creature ${id} needs hp and attack`);
      custom.creatures[id] = { id, name: id, level: 1, armour: 0, speed: 0.5, size: 1.5, abilities: [], model: 'serpent', color: 0x4a6a5a, ...c }; n++;
    }
    store.set('tb.custom', custom);
    msg.textContent = `Imported ${n} ${n === 1 ? 'entry' : 'entries'}. They appear under "Imported" in the unit lists.`;
    renderSides(); unitOptions($('placeUnit'), false);
  } catch (err) {
    msg.textContent = `Could not import: ${err.message}. Check the JSON and try again.`;
  }
};
$('exportBtn').onclick = async () => {
  const text = JSON.stringify({ mode: state.mode, scenario: scn(), custom }, null, 1);
  $('importText').value = text;
  try { await navigator.clipboard.writeText(text); $('importMsg').textContent = 'Scenario copied to the clipboard and shown above.'; }
  catch { $('importText').select(); $('importMsg').textContent = 'Scenario shown above and selected. Copy it from there.'; }
};
$('importText').placeholder = `{
  "sentinel": {
    "name": "Tower Sentinel", "hp": 90, "att": 70, "str": 75,
    "def": 80, "rng": 1, "mag": 1, "style": "melee", "speed": 5,
    "size": 2, "bonus": { "att": 40, "str": 50, "defMelee": 120 },
    "abilities": [{ "type": "cleave", "radius": 1, "mult": 0.5 }]
  }
}`;

// ---------- terrain ----------
$('mapShape').replaceChildren(...Object.entries(MAP_SHAPES).map(([k, v]) => new Option(v, k)));
$('mapBiome').replaceChildren(...Object.entries(BIOMES).map(([k, v]) => new Option(v.name, k)));
$('mapShape').onchange = (e) => { scn().shape = e.target.value; rebuildPreview(); };
$('mapBiome').onchange = (e) => { scn().biome = e.target.value; rebuildPreview(); };
$('reshape').onclick = () => { scn().terrainSeed = 1 + Math.floor(Math.random() * 9999); rebuildPreview(); };

// ---------- sea map editor ----------
$('islandTool').onclick = () => setTool(state.tool?.kind === 'island' ? null : { kind: 'island', id: 'island' });
$('seaErase').onclick = () => setTool(state.tool?.kind === 'seaErase' ? null : { kind: 'seaErase', id: 'seaErase' });
$('clearSea').onclick = () => { scn().islands = []; scn().forts = []; rebuildPreview(); };
function applySeaTool(pt) {
  const s = scn(), t = state.tool;
  if (!pt || !t) return;
  s.islands ||= []; s.forts ||= [];
  const x = Math.round(pt.x * 2) / 2, y = Math.round(pt.y * 2) / 2;
  if (t.kind === 'island') s.islands.push({ x, y, r: +$('islandSize').value });
  else if (t.kind === 'fort') s.forts.push({ type: t.type, x, y, side: +$('fortSide').value });
  else if (t.kind === 'seaErase') {
    const fi = s.forts.findIndex((f) => Math.hypot(f.x - x, f.y - y) < 4);
    if (fi >= 0) s.forts.splice(fi, 1);
    else {
      const ii = s.islands.findIndex((i) => Math.hypot(i.x - x, i.y - y) < i.r + 1);
      if (ii >= 0) s.islands.splice(ii, 1);
    }
  }
  rebuildPreview();
}

// ---------- custom 3D models ----------
function renderModelPanel() {
  const sel = $('modelTarget'), keep = sel.value;
  sel.replaceChildren();
  const add = (label, entries) => {
    const og = document.createElement('optgroup'); og.label = label;
    for (const [id, d] of entries) og.append(new Option(d.name, id));
    sel.append(og);
  };
  add('Land units', Object.entries(roster()));
  add('Ships', Object.entries(navalDefs().SHIPS));
  add('Sea creatures', Object.entries(navalDefs().CREATURES));
  add('Buildings and guns', Object.entries(STRUCTURES).map(([id, d]) => [`struct:${id}`, d]));
  if (keep) sel.value = keep;
  const names = { ...roster(), ...navalDefs().SHIPS, ...navalDefs().CREATURES, ...Object.fromEntries(Object.entries(STRUCTURES).map(([id, d]) => [`struct:${id}`, d])) };
  const list = $('modelList');
  list.replaceChildren(...customModelList().map((m) => {
    const li = document.createElement('li');
    const nm = document.createElement('span'); nm.className = 'nm';
    nm.textContent = `${names[m.id]?.name || m.id}: ${m.name}`;
    nm.title = m.clips.length ? `Clips: ${m.clips.join(', ')}` : 'No animation clips';
    const info = document.createElement('span'); info.className = 'lv'; info.textContent = `${m.clips.length} clips`;
    const rm = document.createElement('button'); rm.type = 'button'; rm.textContent = 'Remove';
    rm.onclick = async () => { await removeCustomModel(m.id); renderModelPanel(); if (!sim.started) buildSim(sim.seed); };
    li.append(nm, info, rm);
    return li;
  }));
}
$('modelApply').onclick = async () => {
  const list = [...$('modelFile').files], msg = $('modelMsg');
  if (!list.length) { msg.textContent = 'Choose a model file first, plus any .bin, .mtl or texture files it uses.'; return; }
  const main = list.find((f) => /\.(glb|gltf|fbx|obj|ply)$/i.test(f.name));
  if (!main) { msg.textContent = 'The selection has no .glb, .gltf, .fbx, .obj or .ply file.'; return; }
  msg.textContent = `Loading ${main.name}…`;
  try {
    const files = await Promise.all(list.map(async (f) => ({ name: f.name, buffer: await f.arrayBuffer() })));
    const entry = await addCustomModel($('modelTarget').value, files, { name: main.name, scale: +$('modelScale').value || 1, yaw: +$('modelYaw').value || 0, up: $('modelUp').value });
    const extra = list.length > 1 ? ` with ${list.length - 1} supporting file${list.length > 2 ? 's' : ''}` : '';
    msg.textContent = `${main.name}${extra} assigned. ${entry.clips.length ? `Found ${entry.clips.length} animation clips.` : 'No animation clips, so it moves with a simple bob.'} If it is lying down or facing backwards, change Up axis or Turn and load it again.`;
    renderModelPanel();
    if (!sim.started) buildSim(sim.seed);
  } catch (err) {
    msg.textContent = `Could not read ${main.name}: ${err.message}. If it references other files (.bin, .mtl, textures), select them together with it.`;
  }
};

// ---------- model library ----------
const modelOpts = () => ({ scale: +$('modelScale').value || 1, yaw: +$('modelYaw').value || 0, up: $('modelUp').value });
const modelTargets = () => [
  ...Object.values(roster()).map((d) => ({ id: d.id, name: d.name })),
  ...Object.values(navalDefs().SHIPS).map((d) => ({ id: d.id, name: d.name })),
  ...Object.values(navalDefs().CREATURES).map((d) => ({ id: d.id, name: d.name })),
  ...Object.entries(STRUCTURES).map(([id, d]) => ({ id: `struct:${id}`, name: d.name })),
];
const fmtBytes = (n) => n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} kB`;
async function renderLibrary() {
  const all = await libraryList();
  const q = $('libSearch').value.trim();
  const hits = await librarySearch(q);
  $('libResults').replaceChildren(...hits.map((e) => {
    const li = document.createElement('li');
    const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = e.name; nm.title = e.path;
    const info = document.createElement('span'); info.className = 'lv'; info.textContent = fmtBytes(e.bytes);
    const row = document.createElement('span'); row.className = 'row';
    const use = document.createElement('button'); use.type = 'button'; use.textContent = 'Assign';
    use.onclick = async () => {
      const target = $('modelTarget').value, label = $('modelTarget').selectedOptions[0]?.textContent;
      $('libMsg').textContent = `Loading ${e.name}…`;
      try { await libraryAssign(e.key, target, modelOpts()); $('libMsg').textContent = `${e.name} now stands in for ${label}.`; renderModelPanel(); if (!sim.started) buildSim(sim.seed); }
      catch (err) { $('libMsg').textContent = `Could not load ${e.name}: ${err.message}`; }
    };
    const rm = document.createElement('button'); rm.type = 'button'; rm.textContent = '×'; rm.setAttribute('aria-label', `Remove ${e.name} from the library`);
    rm.onclick = async () => { await libraryRemove(e.key); renderLibrary(); };
    row.append(use, rm);
    li.append(nm, info, row);
    return li;
  }));
  if (!$('libMsg').textContent || /in your library/.test($('libMsg').textContent)) {
    $('libMsg').textContent = all.length ? `${all.length} model${all.length > 1 ? 's' : ''} in your library${q ? `, ${hits.length} matching "${q}"` : hits.length < all.length ? `, showing the first ${hits.length}` : ''}.` : 'Your library is empty. Add a folder or files to start.';
  }
}
async function addToLibrary(input) {
  const files = [...input.files];
  if (!files.length) return;
  $('libMsg').textContent = `Reading ${files.length} files…`;
  const mapFile = files.find((f) => /^mapping\.json$/i.test(f.name));
  if (mapFile) { try { store.set('tb.modelMap', JSON.parse(await mapFile.text())); } catch { /* ignore a broken mapping file */ } }
  const n = await libraryAdd(files);
  input.value = '';
  $('libMsg').textContent = n ? `Added ${n} model${n > 1 ? 's' : ''} to your library${mapFile ? ' and saved the mapping file' : ''}.` : 'No model files found in that selection (.glb, .gltf, .fbx, .obj, .ply).';
  renderLibrary();
}
$('libFolder').onchange = (e) => addToLibrary(e.target);
$('libFiles').onchange = (e) => addToLibrary(e.target);
$('libSearch').oninput = () => { $('libMsg').textContent = ''; renderLibrary(); };
$('libClear').onclick = async () => { await libraryClear(); $('libMsg').textContent = ''; renderLibrary(); };
$('libAuto').onclick = async () => {
  $('libMsg').textContent = 'Matching names…';
  const done = await libraryAutoMatch(modelTargets(), store.get('tb.modelMap') || {}, modelOpts());
  const names = Object.fromEntries(modelTargets().map((t) => [t.id, t.name]));
  $('libMsg').textContent = done.length
    ? `Replaced ${done.length}: ${done.slice(0, 8).map((d) => `${names[d.target] || d.target} ← ${d.file}`).join(', ')}${done.length > 8 ? ', …' : ''}.`
    : 'No file names matched a unit or building. Rename files to match, or add a mapping.json.';
  renderModelPanel();
  if (!sim.started) buildSim(sim.seed);
};

// ---------- phone sheet ----------
$('sheetToggle').onclick = () => $('panel').classList.toggle('open');
function closePanelOnPhone() { $('panel').classList.remove('open'); }

// ---------- boot ----------
renderPalette();
unitOptions($('placeUnit'), false);
renderModelPanel();
renderLibrary();
restoreCustomModels().then((n) => { if (n) { renderModelPanel(); if (!sim.started) buildSim(sim.seed); } });
$('mapSize').value = String(state.scn.field.size);
const syncSize = () => { if (!isNaval()) $('mapSize').value = String(scn().size); };
new MutationObserver(syncSize).observe($('sides'), { childList: true });
setMode(state.mode);
requestAnimationFrame(frame);
window.__tb = { state, sim, stage, get view() { return view; } };
// a carnival restored on load was built before its rides, games and bosses had loaded: build it again once they have
carnivalReady.then(() => { if (sim.b && sim.b.carnival && !sim.b.carnival.inited && !sim.started) buildSim(sim.seed); });
window.__tbCaches = cacheReport; // model cache sizes, for memory checks
