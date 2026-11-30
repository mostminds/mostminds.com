// Model preview used while authoring models (see docs/MODELING.md).
//   viewer.html?kind=unit&id=knight&pose=attack&lod=0&detail=high
//   kind: unit | struct | ship | creature | fort | craft | weapon     id: one id, or several separated by commas (shown side by side)
//   an id may carry its own pose and time, e.g. id=knight@idle,knight@attack:0.38,knight@attack:0.55,knight@death
//   pose: idle | walk | attack | death | fly           t: animation time in seconds (default picks a telling frame)
//   combat poses (render/combat.js), each with :t for its progress 0..1:
//     attack-stab | attack-slash | attack-crush, or a named blow: attack-cut, -rise, -smash, -hook, -lunge, -overstab,
//       -sweep, -bash, -slam, -swing, -thrust, -punchR, -punchL          var-<n>: the n-th blow the unit would throw
//     throw (javelins, axes, knives)     reload (crossbows and guns, after the shot)
//     cast-channel | cast-thrust | cast-summon | cast-heal
//     block | parry | dodge | flinch | stagger
//     special-spin | special-leap | special-flurry
//     emote-cheer | emote-taunt | emote-fear | emote-hammer | emote-saw | emote-bandage | emote-heal | emote-haul
//     fidget-0 .. fidget-4 (idle life)
//     death-back | -front | -side | -kneel | -blast | -spin | -crumple | -clutch (the bare style names work too)
//   lod: detail level to force (0 = closest)            detail: low | medium | high | ultra
//   view: quad (default: front, side, back three-quarter, close-up) | single | sheet (with wrap: one strip per row; az, el in degrees)
//   ref=1 stands a footman beside buildings and ships for scale
//   cam=az,el,dist[,tx,ty,tz][;...] free cameras (degrees; dist x the fitted distance)   water=<y> sea surface instead of ground
//   wrap=<n> lays the models out n to a row (pose sheets)   ground=0 hides the ground   opts=<json> options for kind=weapon   bbox=1 reports each model's bounds in stats
import * as THREE from 'three';
import { Stage } from './render/stage.js';
import { buildUnitModel, animateUnit, buildStructure, buildShip, buildCreature, animateCreature, buildCraft, setLod } from './render/models.js';
import { setDetail, triangleStats, assemble, cloneRigged } from './render/rigkit.js';
import { weapon as makeWeapon, shield as makeShield } from './render/bodies/weapons.js';
import { prepareDef } from './engine/battle.js';
import { specialAtk, DEATH_STYLES } from './render/combat.js';
import { UNITS as GAME_UNITS, EXAMPLE_UNIT } from './data/units.js';
const UNITS = { ...GAME_UNITS, _example: EXAMPLE_UNIT };
// (raw specs from kind=spec / kind=wing are added to this table below)
import { STRUCTURES } from './data/structures.js';
import { SHIPS, CREATURES, FORTS } from './data/naval.js';

const q = new URLSearchParams(location.search);
const kind0 = q.get('kind') || 'unit';
// dev: kind=spec&spec=<json> previews raw unit model specs (an object, or an array of objects / { model, pose, t, id }),
// e.g. spec=[{"body":"aircraft","kind":"gyro","style":"grom"},{"model":{"body":"rider","mountType":"eagle"},"pose":"fly"}];
// kind=wing&id=<faction>_<role>[@pose],... previews the aircraft designed in src/data/air (built as flying units)
const SPECS = {};
let ids = (q.get('id') || 'footman').split(',');
if (kind0 === 'spec') {
  const raw = JSON.parse(q.get('spec') || '[]'), list = Array.isArray(raw) ? raw : [raw];
  ids = list.map((e, i) => {
    const model = e.model || e, id = e.id || `spec${i}`;
    SPECS[id] = { name: id, hp: 10, size: e.size || 1, fly: true, airRole: e.role || 'fighter', faction: e.faction || model.style, model };
    return e.pose ? `${id}@${e.pose}${e.t !== undefined ? ':' + e.t : ''}` : id;
  });
} else if (kind0 === 'wing') {
  const { AIRWINGS } = await import('./data/air/index.js');
  for (const spec of ids) {
    const id = spec.split('@')[0], cut = id.lastIndexOf('_'), f = id.slice(0, cut), r = id.slice(cut + 1), w = AIRWINGS[f]?.[r];
    if (w) SPECS[id] = { name: w.name, hp: 10, size: w.tier === 'heavy' ? 2 : 1, fly: true, airRole: r, faction: f, model: w.model };
  }
}
const kind = kind0 === 'spec' || kind0 === 'wing' ? 'unit' : kind0;
const view = q.get('view') || 'quad';
const stats = { kind, ids, errors: [], models: {} };
window.__stats = stats;
window.addEventListener('error', (e) => stats.errors.push(String(e.message)));
const warn = console.warn;
console.warn = (...a) => { stats.errors.push(a.map((x) => (x && x.stack) || String(x)).join(' ')); warn(...a); };

const stage = new Stage(document.getElementById('v'));
stage.setQuality('high');
setDetail(q.get('detail') || 'high');
stage.setSky(0xa9c4dc);
stage.scene.fog.near = 500; stage.scene.fog.far = 900;
const ground = new THREE.Mesh(new THREE.CircleGeometry(60, 48), new THREE.MeshStandardMaterial({ color: 0x6f8a5a, roughness: 1 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
stage.scene.add(ground);
// water=<y> swaps the ground for a see-through sea surface at that height (sea creatures, forts, ships)
if (q.has('water')) {
  ground.visible = false;
  const sea = new THREE.Mesh(new THREE.CircleGeometry(60, 48), new THREE.MeshStandardMaterial({ color: 0x2f6f96, roughness: 0.25, transparent: true, opacity: 0.55 }));
  sea.rotation.x = -Math.PI / 2; sea.position.y = +q.get('water') || 0; stage.scene.add(sea);
  const bed = new THREE.Mesh(new THREE.CircleGeometry(60, 48), new THREE.MeshStandardMaterial({ color: 0x35586a, roughness: 1 }));
  bed.rotation.x = -Math.PI / 2; bed.position.y = sea.position.y - 4; stage.scene.add(bed);
}
if (q.get('ground') === '0') ground.visible = false;

const box = new THREE.Box3();
const items = [];
let x = 0, rowZ = 0, rowDepth = 0, placed = 0;
const wrap = +(q.get('wrap') || 0);
// an id may carry its own pose and time: knight@attack:0.38 (so one sheet can show several poses of one unit)
const DEFAULT_T = { idle: 0.4, walk: 0.165, attack: 0.5, death: 0.5, fly: 0.3, throw: 0.4, reload: 0.5, block: 0.4, parry: 0.3, dodge: 0.4, flinch: 0.2, stagger: 0.25 };
const CASTS = { channel: 'castChannel', thrust: 'castThrust', summon: 'castSummon' };
const defaultT = (pose) => DEFAULT_T[pose] ?? (pose.startsWith('attack-') || pose.startsWith('var-') ? 0.55 : pose.startsWith('cast-') ? 0.55 : pose.startsWith('special-') ? 0.5 : pose.startsWith('death-') ? 0.5 : 0.4);
for (const spec of ids) {
  const t0 = performance.now();
  const [id, own] = spec.split('@');
  const pose = own ? own.split(':')[0] : q.get('pose') || 'idle';
  const T = own && own.includes(':') ? +own.split(':')[1] : !own && q.has('t') ? +q.get('t') : defaultT(pose);
  let m = null, width = 1.2, anim = null, late = null;
  try {
    if (kind === 'unit') {
      const def = SPECS[id] ? { id: SPECS[id].faction ? `${SPECS[id].faction}_air_${SPECS[id].airRole}` : id, ...SPECS[id] } : prepareDef(UNITS[id]);
      m = buildUnitModel(def);
      width = Math.max(1.2, def.size * 1.3 * (def.model?.scale || 1));
      anim = () => {
        if (pose === 'walk') animateUnit(m, T, true, -1, 0, 0, false);
        else if (pose === 'attack') animateUnit(m, 0.4, false, T, 0, 0, false);
        else if (pose === 'death') animateUnit(m, 0.4, false, -1, T, 0, false);
        else if (pose.startsWith('death-') && DEATH_STYLES.includes(pose.slice(6))) animateUnit(m, 0.4, false, -1, T, 0, false, { death: { style: pose.slice(6), seed: (id.length * 7919 + Math.round(T * 100) * 31) >>> 0 } });
        else if (DEATH_STYLES.includes(pose)) animateUnit(m, 0.4, false, -1, T, 0, false, { death: { style: pose, seed: (id.length * 7919 + Math.round(T * 100) * 31) >>> 0 } });
        else if (pose.startsWith('attack-')) animateUnit(m, 0.4, false, T, 0, 0, false, { id: 0, n: 0, force: pose.slice(7), idle: false });
        else if (pose.startsWith('var-')) animateUnit(m, 0.4, false, T, 0, 0, false, { id: 0, n: +pose.slice(4) || 0, idle: false });
        else if (pose === 'throw') animateUnit(m, 0.4, false, T, 0, 0, false, { id: 0, n: 0, idle: false });
        else if (pose === 'reload') animateUnit(m, 0.4, false, -1, 0, 0, false, { id: 0, n: 0, re: T, idle: false });
        else if (pose === 'cast-heal') animateUnit(m, 0.4, false, -1, 0, 0, false, { id: 0, n: 0, emote: { name: 'heal', k: 0.5 }, idle: false });
        else if (pose.startsWith('cast-')) animateUnit(m, 0.4, false, T, 0, 0, false, { id: 0, n: 0, force: CASTS[pose.slice(5)] || 'cast', idle: false });
        else if (['block', 'parry', 'dodge', 'flinch', 'stagger'].includes(pose)) animateUnit(m, 0.4, false, -1, 0, 0, false, { id: 0, n: 0, react: { kind: pose, k: T, s: 1 }, idle: false });
        else if (pose.startsWith('special-')) animateUnit(m, 0.4, false, specialAtk(pose.slice(8), T), 0, 0, false, { id: 0, n: 0, special: pose.slice(8), idle: false });
        else if (pose.startsWith('emote-')) animateUnit(m, T * 2, false, -1, 0, 0, false, { id: 0, n: 0, emote: { name: pose.slice(6), k: 0.5 }, idle: false });
        else if (pose.startsWith('fidget-')) animateUnit(m, 0.4, false, -1, 0, 0, false, { id: 0, n: 0, fidget: +pose.slice(7) || 0 });
        else if (pose.startsWith('duel')) { const [, role, kind] = pose.split('-'); animateUnit(m, 0.4, false, role === 'a' ? T : -1, 0, 0, false, { duel: { role, kind, k: T } }); } // knight@duel-a-kill:0.5
        else if (pose === 'fly') animateUnit(m, T, true, -1, 0, 0, true);
        else if (pose.startsWith('sig') && m.userData.rig) { const r = m.userData.rig; r.sig = pose.split('-')[1] || 'sig'; r.sigAt = 0; animateUnit(m, T * 2.4, false, -1, 0, 0, !!def.fly); } // a boss's signature action at progress T (carnivalBosses.js), e.g. carn_gutrot@sig:0.5
        else animateUnit(m, T, false, -1, 0, 0, false);
      };
      stats.models[spec] = { triangles: triangleStats(m), sculpted: !!m.userData.rig?.v2, height: m.userData.rig?.height };
    } else if (kind === 'struct') {
      const def = STRUCTURES[id];
      const w = def.stretch ? +(q.get('len') || 6) : def.w, h = def.h;
      m = buildStructure(def, w, h); width = Math.max(w, h) + 1;
    } else if (kind === 'ship') {
      const def = SHIPS[id]; m = buildShip(def, 0x3d7bd9); width = def.len + 1;
      if (def.dress) { const sp = await import('./render/shipParts.js'); sp.dressDesign(m, def, 0x3d7bd9); if (m.userData.designAnim) anim = () => sp.animateDesign(m, T); }
      // triangles per detail tier (each is built on first use, so count them after the build time is taken)
      const tiers = m.userData.lod?.meshes?.[0]?.geos;
      if (tiers) late = () => { stats.models[spec].triangles = [0, 1, 2, 3, 4, 5].map((n) => { const g = tiers[Math.min(n, tiers.length - 1)]; return g ? Math.round((g.index ? g.index.count : g.attributes.position.count) / 3) : 0; }); };
    }
    else if (kind === 'creature') { const def = CREATURES[id]; m = buildCreature(def); width = (def.size || 1) * 2.4 + 1; anim = () => animateCreature(m, T, 0); stats.models[spec] = { triangles: triangleStats(m) }; }
    else if (kind === 'fort') { const def = FORTS[id]; const mod = await import('./render/models.js'); m = mod.buildFortModel(def); width = def.size * 2.6 + 1; }
    else if (kind === 'craft') { m = buildCraft(0x3d7bd9); width = 3; }
    else if (kind === 'air') {
      // an airship or sky-beast from AIRSHIPS, e.g. ?kind=air&id=gromZeppelin
      const { AIRSHIPS } = await import('./data/airships.js'); const mod = await import('./render/models.js'); const sp = await import('./render/skyParts.js');
      const def = AIRSHIPS[id]; m = sp.buildSkyModel(def, 0x3d7bd9) || mod.buildAirship(def, 0x3d7bd9); width = def.len * 1.2 + 2;
      if (m.userData.skyAnim) anim = () => sp.animateSky(m, T);
    }
    else if (kind === 'behemoth') {
      // a faction's sky-behemoth, e.g. ?kind=behemoth&id=crimson (or crimsonBehemoth); opts {"dmg":2,"act":"beam","k":0.4,"side":1}
      const { AIRSHIPS } = await import('./data/airships.js'); const bh = await import('./render/behemoth/index.js');
      const def = AIRSHIPS[id.endsWith('Behemoth') ? id : `${id}Behemoth`];
      m = bh.buildBehemoth(def, 0x3d7bd9); width = def.len * 1.25 + 2; m.position.y = +(q.get('alt') ?? 7);
      const bo = q.get('opts') ? JSON.parse(q.get('opts')) : {};
      if (bo.dmg) m.userData.setDamage(bo.dmg, { side: bo.side || 1, fire: !!bo.fire });
      anim = () => { bh.animateBehemoth(m, T); if (bo.act && m.userData.actions[bo.act]) m.userData.actions[bo.act](bo.k ?? 0.4); };
      stats.models[spec] = { triangles: [0, 1, 2, 3, 4, 5].map((l) => m.userData.triangles(l)), build: m.userData.buildStats, abilities: m.userData.abilities, anchors: Object.keys(m.userData.anchors) };
    }
    else if (kind === 'weapon') {
      // id "sword", or "shield" / "shield:round" / "shield:tower"; shown standing on its grip, +Y up
      const [name, variant] = id.split(':');
      const wo = q.get('opts') ? JSON.parse(q.get('opts')) : {};
      const part = name === 'shield' ? makeShield({ shape: variant || 'kite', color: 0x2f5aa8, ...wo }) : makeWeapon(name, wo);
      m = cloneRigged(assemble({ kind: 'float', nodes: [{ name: 'root', pos: [0, name === 'shield' ? 0.35 : 0.5, 0], prims: part.prims, hard: part.hard }] }));
      width = 0.6; stats.models[spec] = { triangles: triangleStats(m), hold: part.hold, attack: part.attack, length: part.length };
    }
  } catch (err) { stats.errors.push(`${id}: ${err.stack || err}`); }
  if (!m) continue;
  // wrap=<n> lays the models out n to a row, each row behind the last (pose sheets)
  if (wrap && placed && placed % wrap === 0) { x = 0; rowZ -= view === 'sheet' ? 7 : rowDepth; rowDepth = 0; }
  rowDepth = Math.max(rowDepth, width * 2.4); placed++;
  m.position.x = x + width / 2; m.position.z = rowZ; x += width;
  m.userData.row = wrap ? Math.floor((placed - 1) / wrap) : 0;
  m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  stage.scene.add(m);
  if (q.has('lod')) setLod(m, +q.get('lod'));
  anim?.();
  let tris = 0;
  m.traverse((o) => { if (o.isMesh && o.visible) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
  (stats.models[spec] ||= {}).visibleTriangles = Math.round(tris);
  stats.models[spec].buildMs = Math.round(performance.now() - t0);
  late?.();
  if (q.get('bbox')) { m.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(m); stats.models[spec].bounds = { min: bb.min.toArray().map((v) => +v.toFixed(3)), max: bb.max.toArray().map((v) => +v.toFixed(3)), at: +m.position.x.toFixed(3) }; }
  items.push(m);
}
if (q.get('ref') && items.length) {
  const r = buildUnitModel(prepareDef(UNITS.footman));
  animateUnit(r, 0.4, false, -1, 0, 0, false);
  r.position.set(x + 0.6, 0, 0); stage.scene.add(r); items.push(r);
}
stage.scene.updateMatrixWorld(true);
for (const m of items) box.expandByObject(m);
if (box.isEmpty()) box.set(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 1, 1));
const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
const R = Math.max(size.x, size.y, size.z) * 0.5 + 0.08;
stage.sun.position.set(c.x - R * 2, R * 4 + 2, c.z + R * 3); stage.sun.target.position.copy(c);
const sc = stage.sun.shadow.camera; sc.left = sc.bottom = -R * 2.2; sc.right = sc.top = R * 2.2; sc.far = R * 14 + 10; sc.updateProjectionMatrix();
stage.controls.enabled = false;

const cam = (ax, ay, dist, target = c) => {
  const k = new THREE.PerspectiveCamera(30, 1, 0.05, 2000);
  k.position.set(target.x + Math.sin(ax) * Math.cos(ay) * dist, target.y + Math.sin(ay) * dist, target.z + Math.cos(ax) * Math.cos(ay) * dist);
  k.lookAt(target);
  return k;
};
const D = R / Math.tan((15 * Math.PI) / 180) * 1.12;
const upper = new THREE.Vector3(c.x, box.min.y + size.y * 0.78, c.z);
// cam=azimuth,elevation,distance[,tx,ty,tz]: one free camera. Angles in degrees (azimuth 0 looks from +Z),
// distance as a multiple of the fitted distance, target in scene units (default: centre of everything shown).
// Several cameras separated by ';' are laid out in a grid.
const free = q.get('cam') ? q.get('cam').split(';').map((spec) => {
  const [az = 35, el = 17, dist = 1, tx, ty, tz] = spec.split(',').map(Number);
  return cam((az * Math.PI) / 180, (el * Math.PI) / 180, D * dist, tx === undefined || Number.isNaN(tx) ? c : new THREE.Vector3(tx, ty, tz));
}) : null;
// view=sheet (with wrap=<n>): one strip per row of models, each fitted to its row, for pose sheets
const strips = [];
if (view === 'sheet' && !free) {
  const nRows = 1 + Math.max(0, ...items.map((m) => m.userData.row || 0)), az = (+(q.get('az') ?? 24) * Math.PI) / 180, el = (+(q.get('el') ?? 13) * Math.PI) / 180;
  const aspect = window.innerWidth / (window.innerHeight / nRows), tv = Math.tan((15 * Math.PI) / 180);
  for (let r = 0; r < nRows; r++) {
    const bb = new THREE.Box3();
    for (const m of items) if ((m.userData.row || 0) === r) bb.expandByObject(m);
    if (bb.isEmpty()) continue;
    const bc = bb.getCenter(new THREE.Vector3()), bs = bb.getSize(new THREE.Vector3());
    strips.push(Object.assign(cam(az, el, Math.max((bs.y * 0.5 + 0.15) / tv, (bs.x * 0.5 + bs.z * 0.5 + 0.5) / (tv * aspect)) * 1.16, bc), { row: r }));
  }
}
const cams = strips.length ? strips : free ? free : view === 'single'
  ? [cam(0.6, 0.3, D)]
  : [cam(0, 0.12, D), cam(Math.PI / 2, 0.12, D), cam(Math.PI + 0.7, 0.3, D), ids.length === 1 && kind === 'unit' ? cam(0.45, 0.1, D * 0.42, upper) : cam(0.7, 0.75, D)];
const names = strips.length ? strips.map((_, i) => `row ${i + 1}`) : free ? free.map((_, i) => `cam ${i + 1}`) : view === 'single' ? ['three-quarter'] : ['front (+Z)', 'side (+X)', 'back three-quarter', ids.length === 1 && kind === 'unit' ? 'close-up' : 'high three-quarter'];

function draw() {
  const r = stage.renderer, w = window.innerWidth, h = window.innerHeight;
  r.setPixelRatio(1); r.setSize(w, h); r.setScissorTest(true);
  const cols = strips.length ? 1 : cams.length > 4 ? 3 : cams.length > 1 ? 2 : 1, rows = Math.ceil(cams.length / cols);
  cams.forEach((k, i) => {
    const vw = w / cols, vh = h / rows, vx = (i % cols) * vw, vy = (rows - 1 - Math.floor(i / cols)) * vh;
    r.setViewport(vx, vy, vw, vh); r.setScissor(vx, vy, vw, vh);
    k.aspect = vw / vh; k.updateProjectionMatrix();
    if (k.row !== undefined) for (const m of items) m.visible = (m.userData.row || 0) === k.row;
    r.render(stage.scene, k);
  });
}
draw(); draw();
if (q.get('label') === '0') document.getElementById('label').style.display = 'none';
document.getElementById('label').textContent = `${kind}: ${ids.join(', ')}  pose ${q.get('pose') || 'idle'}\n${names.join('  |  ')}\n${Object.entries(stats.models).map(([k, v]) => `${k}: ${v.visibleTriangles} tris${v.triangles ? ` (levels ${v.triangles.join(' / ')})` : ''}`).join('\n')}`;
stats.drawCalls = stage.renderer.info.render.calls;
window.__ready = true;
