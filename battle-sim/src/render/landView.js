// Renders a land/amphibious battle state produced by engine/battle.js.
import { makeAmbientFx } from './ambientFx.js';
import { SpellFx } from './spellFx.js';
import * as THREE from 'three';
import { Crews } from './crews.js';
import { buildSkyModel, animateSky } from './skyParts.js';
import { animateCreature, buildCreature, buildUnitModel, animateUnit, buildStructure, buildCraft, buildShip, buildRubble, buildAirship, buildDropPod, buildCableCar, buildBalloon, buildTrain, buildHalt, shipMuzzle, setLod, mat, LEVEL_H } from './models.js';
import { bakePose } from './rigkit.js';
import { sculptMaterial } from './sculpt.js';
import { LIFTED } from '../engine/airship.js';
import { RIDE, sideFaction } from '../engine/transit.js';
import { BOSS_EVENTS, bossLine } from '../engine/bosses.js';
import { CARNIVAL_EVENTS, carnivalLine } from '../engine/carnival.js';
import { RIDE_EVENTS } from '../engine/rides.js';
import { rideFrame, rideUnitPos, rideEvent } from './rideView.js'; // the carnival's rides: spinning props, cars, riders, their ticker lines
import { GAME_EVENTS, gameLine } from '../engine/minigames.js';
import { transitLook, buildConsist, buildGondola, buildBalloonFor, buildVessel, trackLook } from './props/transit.js';
import { loadFracture, fractureModel } from './fracture.js';
import { makeBar, setBar, disposeDeep } from './stage.js';
import { STRUCTURES } from '../data/structures.js';
import { structureFootprint } from '../engine/battle.js';
import { GRASS, DEEP, SHALLOW, SAND, BIOMES } from '../engine/terrain.js';
import { LORE_COLOR } from '../engine/manor.js';
import { buildGround, buildCover } from './groundcover.js';
import { deepWood } from './props/draynor.js'; // the wood beyond the Main House's map
import { SCENERY, animateScenery, BOOTHS } from './registry.js';
import { REALMS } from '../data/realms.js';
import { getDetail } from './rigkit.js';
import { TICK_MS } from '../engine/combat.js';
import { FleetFx, P, G, toWorld } from './fleetFx.js';
import { AirFx } from './airFx.js';
import { combatCue, unitMotion, releaseDelay } from './combatView.js';

export const SIDE_COLORS = [0x3d7bd9, 0xd9463d, 0xc9a640]; // the third: the neutrals (mercenary guards and lair beasts)
// camera distance (in unit sizes) beyond which a model drops to the next detail level
const LOD_STEPS = [9, 20, 40, 75, 130];
// camera distance (in tiles) beyond which a structure model with LOD tiers drops to the next one
const STRUCT_LOD = [34, 80, 150];
const NOTHING = new THREE.BufferGeometry();
NOTHING.setAttribute('position', new THREE.BufferAttribute(new Float32Array(0), 3));

import { applyCut, setCut, cutAbove } from './roofCut.js';
import { WIND_T } from './groundcover.js';
import { makeWeather, autoWeather } from './weather.js';
import { buildInterior, interiorKind } from './interior.js';
// Water that knows where the land is: turquoise and clearer over the shallows, deeper blue offshore, and bands
// of foam that wash in and out along every shore. The distance to land is baked once into a small texture.
const WATER_T = { value: 0 };
function shoreWater(b, bio) {
  const W = b.W, H = b.H, T = b.terrain, R = 5, dist = new Float32Array(W * H).fill(R + 1), q = [];
  for (let i = 0; i < W * H; i++) if (T[i] !== DEEP && T[i] !== SHALLOW) { dist[i] = 0; q.push(i); }
  for (let h = 0; h < q.length; h++) {
    const i = q[h], x = i % W, y = (i / W) | 0, d = dist[i] + 1;
    if (d > R) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const j = yy * W + xx; if (dist[j] > d) { dist[j] = d; q.push(j); } }
  }
  const data = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) { const v = Math.max(0, 1 - dist[i] / R); data[i * 4] = Math.round(v * 255); data[i * 4 + 3] = 255; }
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  const m = new THREE.MeshStandardMaterial({ color: bio.water, transparent: true, opacity: b.clearWater ? 0.5 : 0.8, roughness: 0.18, metalness: 0.25 });
  const shallowCol = new THREE.Color(bio.water).lerp(new THREE.Color(0x6ad8c8), 0.55);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uShore = { value: tex }; sh.uniforms.uMap = { value: new THREE.Vector2(W, H) }; sh.uniforms.uT = WATER_T; sh.uniforms.uShallow = { value: shallowCol };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWW;').replace('#include <project_vertex>', '#include <project_vertex>\nvWW = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vWW;\nuniform sampler2D uShore;\nuniform vec2 uMap;\nuniform float uT;\nuniform vec3 uShallow;')
      .replace('#include <color_fragment>', `#include <color_fragment>
  float sh = (vWW.x < 0.0 || vWW.y < 0.0 || vWW.x > uMap.x || vWW.y > uMap.y) ? 0.0 : texture2D(uShore, vWW / uMap).r;
  diffuseColor.rgb = mix(diffuseColor.rgb, uShallow, smoothstep(0.1, 0.85, sh));
  float wob = sin(vWW.x * 1.7 + uT * 0.9) * 0.04 + sin(vWW.y * 2.3 - uT * 0.7) * 0.04;
  float band = fract(sh * 2.2 - uT * 0.22 + wob);
  float foam = smoothstep(0.55, 0.95, sh) * 0.85 + smoothstep(0.08, 0.0, abs(band - 0.5) - 0.03) * smoothstep(0.25, 0.7, sh) * 0.7;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.98, 1.0), clamp(foam, 0.0, 0.9));
  diffuseColor.a = mix(diffuseColor.a, 1.0, clamp(foam, 0.0, 0.6));`);
  };
  m.customProgramCacheKey = () => 'shoreWater';
  return m;
}

// a lantern on a bracket by the door (it glows) and a window box of flowers, on the door (+Z) face
let DRESS = null;
function dressing(w, h, seed) {
  DRESS ||= { iron: new THREE.MeshStandardMaterial({ color: 0x2a2622, roughness: 0.6, metalness: 0.6 }), glow: new THREE.MeshStandardMaterial({ color: 0xffd890, emissive: 0xffb050, emissiveIntensity: 1.6 }),
    box: new THREE.MeshStandardMaterial({ color: 0x6a4424, roughness: 0.9 }), leaf: new THREE.MeshStandardMaterial({ color: 0x3f7a2a, roughness: 0.9 }),
    bloom: [0xd84a6a, 0xf0c040, 0xe86a2a, 0xb06ad8, 0xf4f0e8].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 })),
    geo: { arm: new THREE.BoxGeometry(0.03, 0.03, 0.16), cage: new THREE.CylinderGeometry(0.055, 0.045, 0.13, 6), cap: new THREE.ConeGeometry(0.07, 0.06, 6), box: new THREE.BoxGeometry(0.5, 0.1, 0.12), bush: new THREE.SphereGeometry(0.05, 6, 4), flower: new THREE.SphereGeometry(0.03, 5, 4) } };
  const D = DRESS, G = D.geo, g = new THREE.Group(), z = h / 2 + 0.02, k = ((seed % 97) + 97) % 97;
  const lx = (k % 2 ? 1 : -1) * Math.min(w / 2 - 0.35, 0.35 + (k % 3) * 0.1);
  const arm = new THREE.Mesh(G.arm, D.iron); arm.position.set(lx, 1.05, z + 0.08);
  const cage = new THREE.Mesh(G.cage, D.glow); cage.position.set(lx, 0.97, z + 0.15);
  const cap = new THREE.Mesh(G.cap, D.iron); cap.position.set(lx, 1.06, z + 0.15);
  g.add(arm, cage, cap);
  const bx = -lx * 0.9;
  const box = new THREE.Mesh(G.box, D.box); box.position.set(bx, 0.62, z + 0.06); g.add(box);
  for (let i = 0; i < 6; i++) {
    const x = bx - 0.21 + i * 0.084;
    const b = new THREE.Mesh(G.bush, D.leaf); b.position.set(x, 0.7, z + 0.06); g.add(b);
    const f = new THREE.Mesh(G.flower, D.bloom[(k + i * 3) % D.bloom.length]); f.position.set(x + 0.02, 0.74 + (i % 2) * 0.02, z + 0.09); g.add(f);
  }
  g.userData.noCut = true;
  return g;
}

const TREEY = (d) => /tree|pine|oak|thorn/i.test(d.model || '') || /tree|pine|thorn/i.test(d.id || '');

export class LandView {
  constructor(stage) {
    this.stage = stage;
    this.root = new THREE.Group();
    this.dynamic = new THREE.Group();
    this.root.add(this.dynamic);
    stage.scene.add(this.root);
    this.models = []; this.crafts = [];
    this.ghost = null;
    this.ray = new THREE.Raycaster();
    this.ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.discGeo = new THREE.CircleGeometry(0.42, 12).rotateX(-Math.PI / 2);
    this.tumbling = [];
    loadFracture();
  }

  // the hour and the weather (Time and Weather in the top bar): the light, the sky, falling rain or snow, and
  // lanterns that burn brighter as it gets dark
  atmosphere() {
    const b = this.b;
    if (!b) return;
    const want = (this.weatherSel || 'auto') === 'auto' ? autoWeather(b) : this.weatherSel;
    if (!this.weatherNow || this.weatherNow.kind !== want) {
      if (this.weatherNow) { this.stage.scene.remove(this.weatherNow.obj); this.weatherNow.dispose(); }
      this.weatherNow = want === 'rain' || want === 'snow' ? makeWeather(want) : null;
      if (this.weatherNow) this.stage.scene.add(this.weatherNow.obj);
    }
    this.stage.setTime(b.gothic ? 'day' : this.tod || 'day', !b.gothic && !!this.weatherNow);
    // rain soaks the ground: darker, and glossy enough to catch the sky
    const ground = this.terrain && this.terrain.children[0], gm = ground && ground.material;
    if (gm && gm.isMeshStandardMaterial) {
      const rain = !!this.weatherNow && this.weatherNow.kind === 'rain';
      gm.roughness = rain ? 0.42 : 0.96; gm.color.setScalar(rain ? 0.8 : 1); gm.envMapIntensity = rain ? 1.6 : 1;
    }
    if (DRESS) DRESS.glow.emissiveIntensity = { day: 1.6, dusk: 3, night: 4.5 }[this.tod || 'day'];
  }
  dispose() { if (this.weatherNow) { this.stage.scene.remove(this.weatherNow.obj); this.weatherNow.dispose(); this.weatherNow = null; } this.stage.setTime('day', false); this.stage.scene.remove(this.root); this.crews?.dispose(); this.spells?.dispose(); this.spells = null; this.fx?.dispose(); this.fx = null; this.airFx = null; disposeDeep(this.terrain); disposeDeep(this.structGroup); disposeDeep(this.cover); disposeDeep(this.sceneryGroup); this.terrain = this.structGroup = this.cover = this.sceneryGroup = null; }

  buildTerrain(b) {
    const key = `${b.mode}:${b.W}:${b.shape}:${b.biome}:${hashTerrain(b.terrain)}:${b.height ? hashRelief(b.height, b.cliff) : 0}`;
    if (this.terrainKey === key) return;
    this.terrainKey = key;
    const bio = BIOMES[b.biome] || BIOMES.temperate;
    if (this.terrain) { this.root.remove(this.terrain); disposeDeep(this.terrain); }
    const g = new THREE.Group();
    const W = b.W;
    // the ground follows the battle's hills and cliffs, with soil, meadow and rock painted in (see groundcover.js)
    const gr = buildGround(b, bio, b.biome);
    this.hCorner = gr.hCorner; this.heightAt = gr.heightAt;
    g.add(gr.mesh);

    const S = W;
    const wet = b.terrain.some((t) => t === DEEP || t === SHALLOW);
    if (wet) {
      const wg = new THREE.PlaneGeometry(S * 4, S * 4, 96, 96);
      wg.rotateX(-Math.PI / 2);
      this.waterBase = Float32Array.from(wg.attributes.position.array);
      this.water = new THREE.Mesh(wg, shoreWater(b, bio));
      this.water.position.set(S / 2, -0.12, S / 2);
      this.water.receiveShadow = true;
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(S * 4, S * 4), mat(bio.floor));
      floor.rotation.x = -Math.PI / 2; floor.position.set(S / 2, -1.5, S / 2);
      g.add(this.water, floor);
    } else {
      this.water = null;
      const outer = new THREE.Mesh(new THREE.PlaneGeometry(S * 5, S * 5), new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(...bio.grass, THREE.SRGBColorSpace).multiplyScalar(0.9), roughness: 1 }));
      outer.rotation.x = -Math.PI / 2; outer.position.set(S / 2, -0.12, S / 2); outer.receiveShadow = true;
      g.add(outer);
    }
    if (b.shape === 'manorHouse') g.add(deepWood(S, bio.grass)); // the manor stands deep in a haunted wood
    this.stage.setMood(b.gothic ? 'gothic' : null);
    this.stage.setSky(bio.sky);
    // faint tile grid for placement, only while editing
    const grid = new THREE.GridHelper(S, S, 0x000000, 0x000000);
    grid.material.opacity = 0.05; grid.material.transparent = true; grid.material.depthWrite = false;
    grid.position.set(S / 2, 0.12, S / 2);
    this.grid = grid;
    g.add(grid);
    this.terrain = g;
    this.root.add(g);
    if (this.boundsKey !== b.W) { this.boundsKey = b.W; this.stage.setBounds(b.W, b.H); }
  }

  buildStructures(list) {
    if (this.structGroup) { this.root.remove(this.structGroup); disposeDeep(this.structGroup); }
    this.structGroup = new THREE.Group();
    this.structModels = [];
    // terraces raise whatever is built on them
    const W = this.b.W;
    this.podium = new Uint8Array(W * this.b.H);
    for (const s of list) { const { w, h, def } = structureFootprint(s); if (def.stretch2 && !s.destroyed) for (let y = s.y; y < s.y + h; y++) for (let x = s.x; x < s.x + w; x++) if (x >= 0 && y >= 0 && x < W && y < this.b.H) this.podium[y * W + x] = Math.max(this.podium[y * W + x], def.level); }
    // small repeated kinds (structures.js `instanced: true`) are gathered as they are built and drawn instanced
    this.instBatches = new Map(); this.instOpen = true; this.instRecs = [];
    this.fxSpots = []; this.ambient = null; this.swaying = [];
    for (const s of list) this.makeStruct(s);
    // props that steam, bubble, spray or mist (structures.js `fx`)
    this.ambient = makeAmbientFx(this.fxSpots);
    if (this.ambient) this.structGroup.add(this.ambient.obj);
    this.instOpen = false; this.flushInstances();
    this.root.add(this.structGroup);
  }

  makeStruct(s) {
    {
      const { w, h, def } = structureFootprint(s);
      // a railway laid for a line of supply is drawn as one curving track with the line (see load)
      // a camp's works know their rally point: tents turn their doors to it, ring works face out from it and
      // are built as stoutly as the ring they belong to (campPlace)
      const m = s.type === 'rail' && s.line !== undefined ? new THREE.Group() : buildStructure(def, w, h, { x: s.x, y: s.y, side: s.side ?? s.owner ?? null, style: s.style || this.b.style || null, look: s.look || this.b.look || null, biome: s.biome || this.b.biome || null, face: s.face, skin: s.skin, tall: s.tall, jx: s.jx, jy: s.jy, ...this.campPlace(s, w, h) });
      if (s.point !== undefined) m.userData.out = this.campPlace(s, w, h).out;
      // a building enlarged to the scale of the soldiers (structures.js BUILD_K): its model was made for the old footprint
      const grow = def.w0 && !def.weapon ? Math.min(Math.max(w, h) / Math.max(def.w0, def.h0), Math.min(w, h) / Math.min(def.w0, def.h0)) : 1;
      if (grow !== 1) m.scale.multiplyScalar(grow);
      m.userData.grow = grow;
      // weapons sitting on a bastion or deck are raised to its top
      const onTop = def.stretch2 ? 0 : this.podium[Math.min(this.b.H - 1, s.y + (h >> 1)) * this.b.W + Math.min(this.b.W - 1, s.x + (w >> 1))];
      const base = def.level ? (def.model === 'stairs' && onTop ? onTop * LEVEL_H : 0) : onTop ? onTop * LEVEL_H : Math.max(0, this.groundY(s.x + (w >> 1), s.y + (h >> 1)));
      m.position.set(s.x + w / 2, base, s.y + h / 2);
      // trees bend with the wind (those not drawn instanced); see update
      if (TREEY(def) && !def.instanced && !s.destroyed) { m.userData.sway = { ph: (s.x * 0.18 + s.y * 0.11), k: 0.6 + ((s.x * 7 + s.y * 13) % 5) / 10 }; (this.swaying ||= []).push(m); }
      // homes and inns hang a lantern by the door and keep a box of flowers under the window
      if (!s.destroyed && /^(home|inn)$/.test(interiorKind(s.type) || '')) m.add(dressing(w / grow, h / grow, s.x * 31 + s.y));
      // a lived-in building has a fire going: smoke from its roof
      if (this.fxSpots && !s.destroyed && !def.fx && /^(home|inn|forge|barracks)$/.test(interiorKind(s.type) || '')) {
        const tall = new THREE.Box3().setFromObject(m).max.y - base;
        if (tall > 1) this.fxSpots.push({ kind: 'chimney', x: s.x + w * 0.3, y: base + tall * 0.92, z: s.y + h * 0.35, r: 0.08 });
      }
      if (def.fx && this.fxSpots && !s.destroyed) for (const kind of [].concat(def.fx)) this.fxSpots.push({ kind, x: s.x + w / 2, y: base + (def.fxY ?? 0.3), z: s.y + h / 2, r: def.fxR ?? Math.min(w, h) * 0.3 });
      if ((s.rot || 0) % 2 && def.weapon) m.rotation.y = Math.PI / 2;
      this.structModels.push(m);
      m.userData.meshes = [];
      m.traverse((c) => { if (c.isMesh) m.userData.meshes.push(c); });
      m.userData.tall = new THREE.Box3().setFromObject(m).max.y - base;
      if (def.hp && !def.weapon && !def.prop) {
        const bar = makeBar(0xd8b04a);
        bar.position.y = (def.level || def.losHeight || 1) * LEVEL_H + 0.7;
        setBar(bar, s.hp / (s.maxHp || def.hp), Math.min(3, 0.6 + Math.max(w, h) * 0.3));
        bar.visible = s.hp < (s.maxHp || def.hp);
        m.add(bar); m.userData.bar = bar;
      }
      if (s.destroyed) { m.visible = false; this.addRubble(s); }
      else if (s.maxHp && s.hp < s.maxHp) this.pendingStages = (this.pendingStages || []).concat(this.structModels.length - 1);
      m.traverse((c) => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
      // whatever wears the holder's colours is retinted when the work changes hands (see syncCamp)
      const colours = []; m.traverse((c) => { if (c.isMesh && c.name === 'colours') colours.push(c); });
      if (colours.length) { m.userData.colours = colours; m.userData.side = s.side ?? s.owner ?? null; (this.colourStructs ||= []).push(this.structModels.length - 1); }
      if (def.instanced && this.instOpen && !s.destroyed && !colours.length && !m.userData.animated && !m.userData.noInstance && !m.userData.turret) this.instanceStruct(m, this.structModels.length - 1);
      this.structGroup.add(m);
      return m;
    }
  }

  // ---- instancing for small repeated kinds: each mesh of an instanced piece becomes one instance of a batch that
  // shares its geometry and material; the piece itself stays in the scene (its bar, its rubble, the events) with its
  // own meshes hidden. Anything that changes it (a wound, a fracture) hands it back its own meshes (uninstance).
  instanceStruct(m, si) {
    m.updateMatrixWorld(true);
    const parts = [];
    m.traverse((c) => {
      if (!c.isMesh || c.isInstancedMesh || !c.visible || Array.isArray(c.material) || c === m.userData.bar || (m.userData.bar && m.userData.bar.children.includes(c))) return;
      const key = `${c.geometry.uuid}|${c.material.uuid}`;
      let bt = this.instBatches.get(key);
      if (!bt) this.instBatches.set(key, (bt = { geo: c.geometry, mat: c.material, mats: [], recs: [] }));
      parts.push({ c, bt, k: bt.mats.length });
      bt.mats.push(c.matrixWorld.clone()); bt.recs.push(si);
    });
    if (!parts.length) return;
    for (const p of parts) p.c.visible = false;
    m.userData.inst = { parts, shown: true };
    this.instRecs.push(si);
  }
  flushInstances() {
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const bt of this.instBatches.values()) {
      if (bt.mats.length < 2) { // one of a kind: it keeps its own mesh
        const si = bt.recs[0], m = this.structModels[si], inst = m.userData.inst;
        for (const p of inst.parts) if (p.bt === bt) { p.c.visible = true; p.solo = true; }
        continue;
      }
      const im = new THREE.InstancedMesh(bt.geo, bt.mat, bt.mats.length);
      bt.mats.forEach((mt, k) => im.setMatrixAt(k, mt));
      im.instanceMatrix.needsUpdate = true; im.castShadow = true; im.receiveShadow = true;
      im.computeBoundingSphere();
      bt.im = im; bt.zero = zero;
      im.userData.level = !!STRUCTURES[this.b.structures[bt.recs[0]].type].level;
      this.structGroup.add(im);
    }
  }
  /** a piece leaves its batches for good and shows its own meshes */
  uninstance(si) {
    const m = this.structModels[si], inst = m && m.userData.inst;
    if (!inst) return;
    for (const p of inst.parts) { if (p.bt.im) { p.bt.im.setMatrixAt(p.k, p.bt.zero); p.bt.im.instanceMatrix.needsUpdate = true; } p.c.visible = true; }
    m.userData.inst = null;
  }
  /** every frame: instanced pieces follow their own visibility; big pieces drop detail with distance */
  structFrame() {
    const ms = this.structModels;
    if (!ms) return;
    for (const si of this.instRecs || []) {
      const m = ms[si], inst = m && m.userData.inst;
      if (!inst) continue;
      let vis = m.visible;
      for (let o = m.parent; vis && o && o !== this.structGroup; o = o.parent) vis = o.visible;
      if (vis === inst.shown) continue;
      inst.shown = vis;
      for (const p of inst.parts) if (p.bt.im) { p.bt.im.setMatrixAt(p.k, vis ? p.bt.mats[p.k] : p.bt.zero); p.bt.im.instanceMatrix.needsUpdate = true; }
    }
    // structure LOD (a model's userData.lod in rigkit's format with struct: true, as carnivalBooths.js sets it; models
    // that pick their own level, like the rides, are left alone): a few tiers by camera distance, a slice a frame
    const cam = this.stage.camera.position, n = ms.length, step = 4;
    this.lodTurn = ((this.lodTurn || 0) + 1) % step;
    for (let i = this.lodTurn; i < n; i += step) {
      const m = ms[i], L = m && m.userData.lod;
      if (!L || !L.struct || m.userData.frac || !m.visible) continue;
      const d = cam.distanceTo(m.position), st = L.steps || STRUCT_LOD;
      let lv = 0; while (lv < L.levels - 1 && d > st[lv]) lv++;
      setLod(m, lv);
    }
  }

  /** where a camp work stands against its rally point: { out: [dx, dz] from the point to it, tier: its ring } */
  /** move the camera to the plate of the floor the Floor selector names, keeping its place over the house */
  toPlate(plates) {
    const want = { auto: null, 0: '0', 1: '1', 2: '2', 3: '2', b1: 'b1', b2: 'b2' }[this.floorPlane] ?? null;
    if (want === this.plateWant) return;
    this.plateWant = want;
    const st = this.stage, tg = st.controls ? st.controls.target : null;
    const to = plates.find((p) => p.key === want);
    if (!tg || !to) { this.plateKey = want; return; }
    const from = plates.find((p) => tg.x >= p.x && tg.z >= p.y && tg.x < p.x + p.w && tg.z < p.y + p.h);
    const d = from ? new THREE.Vector3(to.x - from.x, 0, to.y - from.y) : new THREE.Vector3(to.x + to.w / 2 - tg.x, 0, to.y + to.h / 2 - tg.z);
    tg.add(d); st.camera.position.add(d); st.controls.update?.();
    this.plateKey = want;
    this.say?.(`${to.name}`);
  }

  campPlace(s, w, h) {
    const p = s.point !== undefined && this.b.cmd ? this.b.cmd.points[s.point] : null;
    if (!p) return {};
    const si = this.structModels.length, ring = (p.rings || []).findIndex((r) => r.structs.includes(si));
    return { out: [s.x + w / 2 - (p.x + 0.5), s.y + h / 2 - (p.y + 0.5)], tier: ring >= 0 ? ring + 1 : p.tier || 0 };
  }

  addRubble(s) {
    const r = buildRubble(s.w, s.h, STRUCTURES[s.type].color, STRUCTURES[s.type].model);
    r.position.set(s.x + s.w / 2, 0, s.y + s.h / 2);
    this.structGroup.add(r);
  }

  /** every distinct model this battle needs, as { label, run } steps, so the page can build them one per frame */
  warmList(b) {
    const out = [], seen = new Set();
    const add = (key, label, run) => { if (!seen.has(key)) { seen.add(key); out.push({ label, run }); } };
    for (const u of b.units) add(`u:${u.def.id}`, u.def.name || u.def.id, () => buildUnitModel(u.def));
    for (const R of b.reserve || []) for (const w of R) for (const d of w.defs) add(`u:${d.id}`, d.name || d.id, () => buildUnitModel(d));
    for (const s of b.structures) {
      const { w, h, def } = structureFootprint(s);
      add(`s:${def.id}:${w}x${h}:${s.style || b.style || ''}`, def.name || def.id, () => buildStructure(def, w, h, { x: s.x, y: s.y, side: s.side ?? s.owner ?? null, style: s.style || b.style || null, look: s.look || b.look || null, biome: s.biome || b.biome || null }));
    }
    for (const sh of b.ships) add(`h:${sh.def.id}:${sh.side}`, sh.def.name || sh.def.id, () => buildShip(sh.def, SIDE_COLORS[sh.side]));
    for (const c of b.crafts) add(`c:${c.side}`, 'Landing craft', () => buildCraft(SIDE_COLORS[c.side]));
    for (const a of [...b.airships, ...(b.citadels || [])]) { // (citadels held back until late are drawn ahead too)
      add(`a:${a.def.id}`, a.def.name, () => buildAirship(a.def, SIDE_COLORS[a.side]));
      add(`p:${a.def.style}`, 'Drop pod', () => buildDropPod(a.def.style, SIDE_COLORS[a.side]));
      for (const id of [a.def.hangar.unit, a.def.pods.unit]) { const d = b.getDef(id); if (d) add(`u:${d.id}`, d.name, () => buildUnitModel(d)); }
    }
    return out;
  }

  // one unit's model with its side disc and health bar (also used for units that arrive mid-battle)
  addUnitModel(u) {
    const m = buildUnitModel(u.def);
    const disc = new THREE.Mesh(this.discGeo, new THREE.MeshBasicMaterial({ color: SIDE_COLORS[u.side], transparent: true, opacity: 0.55 }));
    disc.scale.setScalar(u.def.size);
    disc.position.y = 0.02;
    m.add(disc);
    const bar = makeBar(SIDE_COLORS[u.side] === SIDE_COLORS[0] ? 0x4fd36a : 0x4fd36a);
    const top = m.userData.rig?.height ? m.userData.rig.height + 0.12 : 1.05 * (u.def.model?.scale || 1) + (u.def.model?.body === 'dragon' ? 0.4 : 0);
    bar.position.y = top;
    m.add(bar);
    setBar(bar, 1, 0.5 + 0.3 * u.def.size);
    m.userData.bar = bar; m.userData.disc = disc; m.userData.top = top; m.userData.side = u.side;
    if (u.side === 2) { m.userData.side = undefined; this.unitSide(m, u); } // a neutral's bar is gold
    m.userData.phase = (u.id * 1.7) % 6.28;
    m.userData.rotY = Math.PI / 2 - u.face;
    if (u.def.leader) {
      // the general: a crown of gold over his head and a gold ring at his feet, though he stands no taller than his men
      const gold = new THREE.MeshBasicMaterial({ color: 0xffd24a });
      const crown = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 6, 14).rotateX(Math.PI / 2), gold);
      crown.position.y = top + 0.32; m.add(crown);
      for (let k = 0; k < 5; k++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.12, 4), gold); sp.position.set(Math.cos(k * 1.2566) * 0.2, top + 0.4, Math.sin(k * 1.2566) * 0.2); m.add(sp); }
      const halo = new THREE.Mesh(new THREE.RingGeometry(0.62 * u.def.size, 0.74 * u.def.size, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.8 }));
      halo.position.y = 0.03; m.add(halo);
      m.userData.crown = crown;
    }
    if (u.spec === 'commander') {
      // commanders carry the standard their squads rally on
      const st = new THREE.Group();
      st.add(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, top + 1.0, 6).translate(0, (top + 1.0) / 2, 0), mat(0x4a3a26)));
      const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.42, 4, 1), new THREE.MeshStandardMaterial({ color: SIDE_COLORS[u.side], side: THREE.DoubleSide, roughness: 0.9 }));
      cloth.position.set(0.33, top + 0.72, 0); st.add(cloth);
      st.add(new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), mat(0xd8b04a, { metalness: 0.9, roughness: 0.3 })).translateY(top + 1.03));
      st.position.set(-0.28 * u.def.size, 0, -0.2); m.add(st); m.userData.standard = st;
    }
    this.dynamic.add(m);
    return m;
  }

  makeGunMark(g) {
    const m = this.structModels[g.si];
    m.rotation.y = 0;
    const flag = new THREE.Group();
    flag.add(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.1, 4), mat(0x3a2a1a)));
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.26), new THREE.MeshBasicMaterial({ color: 0xbbbbbb, side: THREE.DoubleSide }));
    cloth.position.set(0.2, 0.4, 0);
    flag.add(cloth);
    flag.position.set(-g.w / 2 + 0.1, 0.55 + (g.w > 1 ? 0.5 : 0), -g.h / 2 + 0.1);
    m.add(flag);
    const bar = makeBar(0xd8b04a); bar.position.y = g.w > 1 ? 1.6 : 1.15; setBar(bar, 1, 0.5 + g.w * 0.3);
    m.add(bar);
    return { model: m, cloth, bar, aim: g.aim, owner: undefined };
  }

  // Full rebuild for a fresh battle object
  load(b) {
    this.b = b;
    this.buildTerrain(b);
    this.atmosphere();
    this.colourStructs = []; this.transients = []; this.campSync = -1;
    this.buildStructures(b.structures);
    this.gunMarks = b.guns.map((g) => this.makeGunMark(g));
    this.stage.clearAndFree(this.dynamic);
    this.stage.clearFx();
    this.models = b.units.map((u) => this.addUnitModel(u));
    this.crews?.dispose();
    this.crews = new Crews(this.stage.scene);
    // the effects of airship fights: smoke, shot, boarders, breath, struck colours
    this.fx ||= new FleetFx(this.stage, {
      sea: false, floor: (x, z) => Math.max(0, this.groundY(Math.floor(x), Math.floor(z))),
      water: (x, z) => { const bb = this.b, X = Math.floor(x), Y = Math.floor(z); if (X < 0 || Y < 0 || X >= bb.W || Y >= bb.H) return false; const tt = bb.terrain[Y * bb.W + X]; return tt === DEEP || tt === SHALLOW; },
    });
    this.fx.reset(); this.fx.colors = SIDE_COLORS;
    if (this.spells) this.spells.clear(); else this.spells = new SpellFx(this);
    // what the air wings and the sky-behemoths are seen to do (airFx.js)
    this.airFx ||= new AirFx(this);
    this.airFx.reset();
    this.shipModels = b.ships.map((sh) => {
      const m = buildShip(sh.def, SIDE_COLORS[sh.side]);
      if (!sh.def.beast) this.crews.track(m, `ship:${sh.def.id}`);
      const bar = makeBar(0x4fd36a); bar.position.y = (m.userData.top ?? 1.7 + sh.def.len * 0.35) + 0.3; setBar(bar, 1, Math.min(3, sh.def.len * 0.4));
      m.add(bar); m.userData.bar = bar;
      const ring = new THREE.Mesh(new THREE.RingGeometry(sh.radius + 0.3, sh.radius + 0.5, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: SIDE_COLORS[sh.side], transparent: true, opacity: 0.6 }));
      ring.position.y = 0.05; m.add(ring); m.userData.ring = ring;
      this.dynamic.add(m);
      return m;
    });
    // what swims under the water (engine/deep.js): the diving boats and the sea beasts, drawn below the surface
    this.deepSunkAt = new Map();
    this.deepModels = (b.deep?.ents || []).map((e) => {
      const m = e.kind === 'sub' ? buildShip(e.def, SIDE_COLORS[e.side]) : buildCreature(e.def);
      m.rotation.order = 'YXZ';
      const bar = makeBar(0x4fd36a); bar.position.y = e.kind === 'sub' ? (m.userData.top ?? 1.7 + e.def.len * 0.35) + 0.3 : Math.max(1 + (e.def.size || 1) * 0.5, (m.userData.rig?.height || 0) + 0.3);
      setBar(bar, 1, Math.min(3, e.radius * 0.8)); bar.visible = false;
      m.add(bar); m.userData.bar = bar;
      const ring = new THREE.Mesh(new THREE.RingGeometry(e.radius + 0.3, e.radius + 0.5, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: SIDE_COLORS[e.side], transparent: true, opacity: 0.5, depthWrite: false }));
      ring.userData.surface = true; this.dynamic.add(ring); m.userData.ring = ring; // the ring stays on the surface, over the swimmer
      this.dynamic.add(m);
      return m;
    });
    this.crafts = b.crafts.map((c) => this.craftModel(c));
    const airModel = (a) => { // (also for the floating citadels that arrive late: addAirModels)
      const m = buildSkyModel(a.def, SIDE_COLORS[a.side]) || buildAirship(a.def, SIDE_COLORS[a.side]);
      m.userData.setSide?.(SIDE_COLORS[a.side]);
      // hands in the gondola (or riders on the beast's back): find where they stand before the bars go on, then draw her big enough to see them
      if (!m.userData.crewSlots) this.crews.track(m, `air:${a.def.id}`, { airship: true });
      const sc = a.def.behemoth ? 1 : AIR_SCALE; // a behemoth is drawn to its own size
      m.scale.multiplyScalar(sc); m.userData.airScale = sc;
      const top = (m.userData.top ?? 4.2) + 0.5 / sc;
      const bar = makeBar(0x4fd36a); bar.position.y = top; setBar(bar, 1, 3.2); bar.scale.setScalar(1 / sc); m.add(bar);
      const crew = makeBar(0xe8d8a0); crew.position.y = top - 0.24 / sc; setBar(crew, 1, 2.2); crew.scale.setScalar(1 / sc); m.add(crew);
      const lp = (m.userData.ladders || [[0, 0, 0.7]])[0];
      const ladder = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 5).translate(0, -0.5, 0), mat(0xc8b48a));
      ladder.position.set(lp[0], lp[1], lp[2]); ladder.visible = false; ladder.scale.set(1 / sc, 1, 1 / sc); m.add(ladder);
      const mark = new THREE.Mesh(new THREE.RingGeometry(a.radius * 0.5, a.radius * 0.5 + 0.25, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: SIDE_COLORS[a.side], transparent: true, opacity: 0.5 }));
      this.dynamic.add(m, mark);
      return { m, bar, crew, ladder, mark, side: a.side, dmg: 0, downAt: undefined, smoke: 0 };
    };
    this.airModels = [];
    this.addAirModels = () => { while (this.airModels.length < this.b.airships.length) this.airModels.push(airModel(this.b.airships[this.airModels.length])); };
    this.addAirModels();
    this.falling = [];
    // trains, cable cars and balloons: each line's vehicle, and what it runs on
    this.cableMarks = [];
    this.transitMarks = ((b.transit && b.transit.lines) || []).map((L) => {
      const col = SIDE_COLORS[L.side], tm = { L, tops: null, line: null, car: null, fell: false, smoke: 0 };
      const look = transitLook(L.faction || sideFaction(b, L.side));
      if (L.kind === 'boat') {
        // the boat follows the waterway, its corners rounded off
        const P = L.path, n = P.length;
        tm.pts = P.map((_, k) => { let x = 0, y = 0; for (let j = -2; j <= 2; j++) { const q = P[Math.max(0, Math.min(n - 1, k + j))]; x += q[0]; y += q[1]; } return [x / 5 + 0.5, y / 5 + 0.5]; });
        tm.car = buildVessel(look, col, L.vessel || 'riverboat');
        tm.car.visible = !L.idle;
      } else if (L.kind === 'rail') {
        // the line the cars follow: the tile path with its corners rounded off
        const P = L.path, n = P.length;
        tm.pts = P.map((_, k) => { let x = 0, y = 0; for (let j = -2; j <= 2; j++) { const q = P[Math.max(0, Math.min(n - 1, k + j))]; x += q[0]; y += q[1]; } return [x / 5 + 0.5, y / 5 + 0.5]; });
        this.layTrack(tm.pts, trackLook(look));
        tm.cars = buildConsist(look, col);
        tm.beasts = look.savage;
        for (const c of tm.cars) this.dynamic.add(c);
        // offsets of each car's middle behind the head of the train, in tiles
        let off = 0; tm.offs = tm.cars.map((c) => { const o = off + c.userData.len / 2; off += c.userData.len + 0.25; return o; }); tm.total = off;
        for (const s of L.stops) {
          if (s.depot) continue;
          // the halt stands beside the track, on the side the rally point is
          const k = s.k, a = L.path[Math.max(0, k - 1)], z = L.path[k], dx = z[0] - a[0], dy = z[1] - a[1];
          const p = s.point >= 0 ? b.cmd.points[s.point] : null, sgn = p && (dx ? p.y < s.y : p.x < s.x) ? -1 : 1;
          const h = buildHalt(col);
          h.position.set(s.x + 0.5 + (dx ? -dx * 1.5 : sgn * 1.1), Math.max(0, this.groundY(s.x, s.y)), s.y + 0.5 + (dx ? sgn * 1.1 : -dy * 1.5));
          h.rotation.y = dx ? (sgn > 0 ? 0 : Math.PI) : (sgn > 0 ? -Math.PI / 2 : Math.PI / 2);
          this.dynamic.add(h);
        }
      } else {
        const top = (m) => (L.kind === 'balloon' ? (m.userData.tall || 3.3) + 0.25 : m.userData.cableAt ? m.userData.cableAt[1] : (m.userData.tall || 4) - 0.2);
        tm.tops = L.stops.map((s) => { const m = this.structModels[s.st]; return new THREE.Vector3(s.x, m.position.y + top(m), s.y); });
        if (L.kind === 'cable') {
          tm.line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(tm.tops), new THREE.LineBasicMaterial({ color: 0x2a2620 }));
          this.dynamic.add(tm.line);
          tm.car = buildGondola(look, col);
        } else tm.car = buildBalloonFor(look, col);
      }
      if (tm.car) this.dynamic.add(tm.car);
      return tm;
    });
    this.pointMarks = new Map(); this.crateMarks = new Map(); this.siteMarks = new Map();
    // grasses, flowers, stones and the rest of what lies underfoot, thicker at higher graphics settings
    if (this.cover) { this.root.remove(this.cover); disposeDeep(this.cover); }
    this.cover = buildCover(b, b.biome, this.heightAt, { low: 0.45, medium: 1, high: 1.5, ultra: 2 }[getDetail()] ?? 1);
    this.root.add(this.cover);
    this.buildScenery(b);
    this.makeFlags(b);
    for (const p of b.cmd.points) this.markPoint(p);
    for (const c of b.cmd.crates) this.markCrate(c);
    this.corpseGeo = new Map();
    this.noBody = new Set();
    this.smokeT = 0;
    this.stage.renderer.localClippingEnabled = true;
    for (const i of this.pendingStages || []) this.structStage(i);
    this.pendingStages = [];
    this.deathAt = new Map();
    this.shipSunkAt = new Map(); this.shipFrom = [];
    this.timers = [];
    this.lastTickTime = performance.now();
  }

  groundY(x, y) {
    const b = this.b;
    if (x < 0 || y < 0 || x >= b.W || y >= b.H) return 0;
    const i = y * b.W + x;
    if (b.level[i]) {
      // the first and last tile of a stone bridge are its ramps
      const st = b.sid[i] ? b.structures[b.sid[i] - 1] : null;
      if (st && st.type === 'stoneBridge' && (st.w >= st.h ? x === st.x || x === st.x + st.w - 1 : y === st.y || y === st.y + st.h - 1)) return b.level[i] * LEVEL_H * 0.5;
      return b.level[i] * LEVEL_H;
    }
    const hc = this.hCorner, V = b.W + 1;
    if (!hc) return 0;
    const h = (hc[y * V + x] + hc[y * V + x + 1] + hc[(y + 1) * V + x] + hc[(y + 1) * V + x + 1]) / 4;
    return Math.max(h, -0.22); // wade, don't sink
  }

  // a rally point, beachhead or fort: a pennant on a pole, with the stores stacked beside it
  /** capture the flag: a stand at each fort's heart and the flag that lives on it */
  makeFlags(b) {
    this.flags = [];
    if (!b.ctf) return;
    const stone = mat(0x8a8a86), wood = mat(0x4a3a26), gold = mat(0xd8b04a, { metalness: 0.9, roughness: 0.3 });
    for (const f of b.ctf.flags) {
      const col = SIDE_COLORS[f.side], gy = this.groundY(f.hx, f.hy);
      // the stand: a stepped plinth with a ring in the side's colour
      const stand = new THREE.Group();
      stand.add(new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.7, 0.16, 8).translate(0, 0.08, 0), stone));
      stand.add(new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.46, 0.14, 8).translate(0, 0.23, 0), stone));
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.02, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.7 }));
      ring.position.y = 0.04; stand.add(ring);
      stand.position.set(f.hx + 0.5, gy, f.hy + 0.5);
      stand.traverse((o) => { if (o.isMesh && o !== ring) { o.castShadow = true; o.receiveShadow = true; } });
      this.dynamic.add(stand);
      // the flag: a tall pole, a long swallow-tailed banner, a gilt finial
      const flag = new THREE.Group(), H = 3.6;
      flag.add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, H, 6).translate(0, H / 2, 0), wood));
      flag.add(new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6).translate(0, H + 0.05, 0), gold));
      const geo = new THREE.PlaneGeometry(1.7, 1.05, 8, 2);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) if (pos.getX(i) > 0.75) pos.setY(i, pos.getY(i) * (1.25 - Math.abs(pos.getY(i)) * 1.1)); // swallow tail
      const cloth = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: col, side: THREE.DoubleSide, roughness: 0.85, emissive: col, emissiveIntensity: 0.18 }));
      cloth.position.set(0.88, H - 0.6, 0); cloth.castShadow = true;
      flag.add(cloth);
      // a shaft of light so the flag can be found from across the field
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.34, 9, 10, 1, true).translate(0, 4.5, 0), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
      flag.add(beam);
      flag.userData = { cloth, base: geo.attributes.position.array.slice(), ring };
      this.dynamic.add(flag);
      this.flags.push({ flag, stand, pos: new THREE.Vector3(f.hx + 0.5, gy + 0.3, f.hy + 0.5), lean: 0 });
    }
  }
  updateFlags(alpha, t, dt) {
    const b = this.b;
    if (!b.ctf || !this.flags.length) return;
    const v = new THREE.Vector3();
    b.ctf.flags.forEach((f, i) => {
      const o = this.flags[i];
      let lean = 0;
      if (f.state === 'carried' && b.units[f.carrier]) {
        const u = b.units[f.carrier], m = this.models[u.id];
        this.unitPos(u, alpha, v);
        v.y += 0.15; v.x -= 0.18;
        if (m) m.userData.carrying = t;
        lean = 0.22;
      } else if (f.state === 'dropped') { v.set(f.x + 0.5, this.groundY(f.x, f.y) + 0.02, f.y + 0.5); lean = 1.05; }
      else v.set(f.hx + 0.5, this.groundY(f.hx, f.hy) + 0.3, f.hy + 0.5);
      o.pos.lerp(v, Math.min(1, dt * 10));
      o.lean += (lean - o.lean) * Math.min(1, dt * 6);
      o.flag.position.copy(o.pos);
      o.flag.rotation.z = -o.lean;
      // the cloth flies
      const { cloth, base } = o.flag.userData, p = cloth.geometry.attributes.position;
      for (let k = 0; k < p.count; k++) { const x = base[k * 3] + 0.85; p.setZ(k, Math.sin(t * 5 + x * 4 + i) * 0.09 * x); }
      p.needsUpdate = true;
      o.stand.children[2].material.opacity = f.state === 'home' ? 0.7 : 0.3 + 0.3 * Math.abs(Math.sin(t * 4)); // the empty stand pulses
    });
  }
  /** a fallen soldier comes back at his fort: his body is cleared away and he stands whole again */
  /** a landing craft: the boat, its bow gun, its crew and a bar for its hull */
  craftModel(c) {
    const m = buildCraft(SIDE_COLORS[c.side]);
    const bar = makeBar(0xd8b04a); bar.position.y = 1.1; setBar(bar, 1, 1.2);
    m.add(bar); m.userData.bar = bar;
    // the bow gun and the boat's own crew
    const gun = new THREE.Group();
    gun.add(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.55, 8).rotateZ(-Math.PI / 2).translate(0.2, 0, 0), mat(0x2b2b2e, { metalness: 0.8, roughness: 0.4 })));
    gun.add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 6).translate(0, -0.15, 0), mat(0x5a4630)));
    gun.position.set(0.8, 0.62, 0); m.add(gun); m.userData.gun = gun;
    m.userData.pips = [-0.28, 0, 0.28].map((z) => {
      const p = new THREE.Group();
      p.add(new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), mat(0xd9a77c)));
      p.add(new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat(SIDE_COLORS[c.side])));
      p.add(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.26, 8).translate(0, -0.2, 0), mat(0x6b4a2e)));
      p.position.set(-0.85, 0.62, z); m.add(p);
      return p;
    });
    m.rotation.y = -Math.atan2(c.ty - c.y, c.tx - c.x);
    this.dynamic.add(m);
    return m;
  }
  reviveUnit(id) {
    const old = this.models[id];
    if (old) this.dynamic.remove(old);
    this.deathAt.delete(id); this.noBody.delete(id);
    this.models[id] = this.addUnitModel(this.b.units[id]);
  }
  /** a fixed rally point: a tall banner in its holder's colour over a ring marking the ground that must be held */
  markFixed(p) {
    const g = new THREE.Group(), y = Math.max(0, this.groundY(p.x, p.y)), col = SIDE_COLORS[p.side], H = p.role === 'hq' ? 5 : 4;
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, H, 6).translate(0, H / 2, 0), mat(0x4a3a26)));
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6).translate(0, H + 0.08, 0), mat(0xd8b04a, { metalness: 0.9, roughness: 0.3 })));
    const geo = new THREE.PlaneGeometry(p.role === 'hq' ? 2.2 : 1.7, p.role === 'hq' ? 1.3 : 1.0, 6, 2);
    const pennant = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: col, side: THREE.DoubleSide, roughness: 0.85, emissive: col, emissiveIntensity: 0.15 }));
    pennant.position.set((p.role === 'hq' ? 1.1 : 0.85) + 0.06, H - (p.role === 'hq' ? 0.75 : 0.6), 0); pennant.castShadow = true;
    g.add(pennant);
    const ring = new THREE.Mesh(new THREE.RingGeometry(3.7, 4.0, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.5 }));
    ring.position.y = 0.06; g.add(ring);
    // a headquarters wears a second, gold ring
    if (p.role === 'hq') { const r2 = new THREE.Mesh(new THREE.RingGeometry(4.15, 4.3, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.6 })); r2.position.y = 0.06; g.add(r2); }
    const stores = this.makePile();
    stores.position.set(1.0, 0, 0.8); g.add(stores);
    // the point's standing: a gold star under the finial for each tier it has risen (camp, fort, stronghold)
    const badge = new THREE.Group(), gold = new THREE.MeshStandardMaterial({ color: 0xffd24a, emissive: 0x8a6a10, emissiveIntensity: 0.5, metalness: 0.7, roughness: 0.35 });
    for (let k = 0; k < 3; k++) { const st = new THREE.Mesh(new THREE.OctahedronGeometry(0.17, 0), gold); st.scale.set(1, 1.3, 0.45); st.position.y = H - 0.25 - k * 0.42; st.visible = false; badge.add(st); }
    badge.position.x = -0.02; g.add(badge);
    g.position.set(p.x + 0.5, y, p.y + 0.5);
    this.dynamic.add(g);
    const pm = { g, stores, pennant, ring, badge, base: geo.attributes.position.array.slice(), fixed: true, H, pw: p.role === 'hq' ? 2.2 : 1.7, ph: p.role === 'hq' ? 1.3 : 1.0, tier: -1, line: 0 };
    this.pointMarks.set(p.id, pm);
    this.setPile(pm, p.stock); this.setTier(pm, p.tier || 0, p.line || 0);
  }
  /** one curving line of track along these points: ballast, sleepers and two rails, or for a pack trail a beaten path with marker stakes */
  layTrack(pts, T) {
    const seen = new Set(), segs = [];
    for (let k = 0; k < pts.length - 1; k++) {
      const a = pts[k], c = pts[k + 1], key = `${Math.round((a[0] + c[0]) * 2)},${Math.round((a[1] + c[1]) * 2)}`;
      const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
      if (len < 0.02 || seen.has(key)) continue;
      seen.add(key);
      const mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2;
      segs.push({ mx, mz, len, ang: Math.atan2(-(c[1] - a[1]), c[0] - a[0]), y: Math.max(0, this.groundY(Math.floor(mx), Math.floor(mz))) });
    }
    if (!segs.length) return;
    const dummy = new THREE.Object3D();
    const strip = (geo, material, per, place) => {
      const im = new THREE.InstancedMesh(geo, material, segs.length * per);
      let n = 0;
      for (const [i, s] of segs.entries()) for (let j = 0; j < per; j++) if (place(dummy, s, j, i) !== false) { dummy.updateMatrix(); im.setMatrixAt(n++, dummy.matrix); }
      im.count = n; im.receiveShadow = true; im.instanceMatrix.needsUpdate = true;
      this.dynamic.add(im);
    };
    const along = (o, s, y, side = 0, fwd = 0, sx = 1) => { o.position.set(s.mx + Math.cos(s.ang) * fwd - Math.sin(s.ang) * side * -1 * 0 + Math.sin(s.ang) * side, s.y + y, s.mz - Math.sin(s.ang) * fwd + Math.cos(s.ang) * side); o.rotation.set(0, s.ang, 0); o.scale.set(sx, 1, 1); };
    strip(new THREE.BoxGeometry(1, 0.05, T.trail ? 1.1 : 0.95), mat(T.bed, { roughness: 1 }), 1, (o, s) => along(o, s, 0.03, 0, 0, s.len + 0.12));
    if (T.trail) {
      // marker stakes with a scrap of hide, now on one side and now on the other
      strip(new THREE.CylinderGeometry(0.04, 0.05, 0.9, 5).translate(0, 0.45, 0), mat(0x5a4026), 1, (o, s, j, i) => (i % 5 === 2 ? along(o, s, 0, i % 10 === 2 ? 0.75 : -0.75) : false));
      strip(new THREE.BoxGeometry(0.3, 0.2, 0.03).translate(0.15, 0.8, 0), mat(T.stake), 1, (o, s, j, i) => (i % 5 === 2 ? along(o, s, 0, i % 10 === 2 ? 0.75 : -0.75) : false));
      return;
    }
    strip(new THREE.BoxGeometry(0.16, 0.06, 0.8), mat(T.sleeper), 2, (o, s, j) => along(o, s, 0.07, 0, (j - 0.5) * s.len * 0.5));
    const iron = T.glow ? new THREE.MeshStandardMaterial({ color: T.rail, emissive: T.glow, emissiveIntensity: 0.35, metalness: 0.6, roughness: 0.45 }) : mat(T.rail, { metalness: 0.6, roughness: 0.45 });
    strip(new THREE.BoxGeometry(1, 0.07, 0.06), iron, 2, (o, s, j) => along(o, s, 0.13, j ? 0.26 : -0.26, 0, s.len + 0.06));
  }
  /** what a faction's stretchers are made of: its own cloth on poles of its own kind */
  stretcherFor(side) {
    const fac = this.b.sides[side]?.faction, realm = REALMS.find((r) => r.id === fac);
    const cloth = realm ? realm.P.cloth : { kingdom: 0xe8e0d0, goblin: 0x7a6a4a, undead: 0x5a5a66, infernal: 0x6a1a14, beasts: 0x8a6a4a, elemental: 0x9ab0c8, dragons: 0x8a3a2a }[fac] ?? 0xe8e0d0;
    const poles = ['undead', 'crimson', 'khemet', 'drowned'].includes(fac) ? 0xe8e0c8 : ['grom', 'ashur', 'ironbound', 'infernal'].includes(fac) ? 0x4a4a50 : ['tianlong', 'shogunate', 'xibalba', 'thousandgods', 'verdant'].includes(fac) ? 0xa8a04a : 0x5a4026;
    const g = new THREE.Group();
    for (const z of [-0.2, 0.2]) g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.7, 5).rotateZ(Math.PI / 2).translate(0, 0, z), mat(poles)));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.03, 0.4), new THREE.MeshStandardMaterial({ color: cloth, roughness: 0.9 })));
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.7, 3, 8).rotateZ(Math.PI / 2).translate(0, 0.12, 0), mat(SIDE_COLORS[side]));
    g.add(body, new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6).translate(0.5, 0.14, 0), mat(0xd9a77c)));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, 0.42).translate(-0.2, 0.2, 0), new THREE.MeshStandardMaterial({ color: side === 0 ? 0xf4f4f0 : 0xf4f4f0, roughness: 0.9 }))); // a blanket
    g.position.set(0, 0.55, -0.75); g.rotation.y = Math.PI / 2;
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    return g;
  }
  /** plants, beasts and oddments of the land, by its climate: decoration only, thinner at lower graphics settings */
  buildScenery(b) {
    if (this.sceneryGroup) { this.root.remove(this.sceneryGroup); disposeDeep(this.sceneryGroup); }
    const g = (this.sceneryGroup = new THREE.Group()); this.scenery = []; this.sceneryAt = new Map();
    this.root.add(g);
    const plan = LAND_SCENERY[b.biome];
    if (!plan) return;
    const W = b.W, H = b.H, T = b.terrain, budget = { low: 80, medium: 170, high: 290, ultra: 420 }[getDetail()] ?? 170;
    const tiles = { open: [], sand: [], shallow: [], cliff: [], air: [] };
    const h2 = (x, y, k) => { let h = (x * 374761393 + y * 668265263 + k * 1274126177 + (b.seed | 0)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    const nearBuilt = (x, y) => { for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const i = (y + dy) * W + x + dx; if (b.sid[i] || b.level[i] || b.door[i] >= 0) return true; } return false; };
    const nearLand = (x, y) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const t = T[(y + dy) * W + x + dx]; if (t === GRASS || t === SAND) return true; } return false; };
    for (let y = 3; y < H - 3; y += 1) for (let x = 3; x < W - 3; x += 1) {
      if (h2(x, y, 1) > 0.34) continue; // a third of the tiles are candidates
      const i = y * W + x, t = T[i];
      if (b.cliff && b.cliff[i]) { tiles.cliff.push(i); continue; }
      if (t === SHALLOW) { if (nearLand(x, y)) tiles.shallow.push(i); continue; }
      if (t === DEEP || nearBuilt(x, y) || b.blockMove[i]) continue;
      if (t === SAND) tiles.sand.push(i); else if (t === GRASS) { tiles.open.push(i); if (h2(x, y, 2) < 0.3) tiles.air.push(i); }
    }
    const land = tiles.open.length + tiles.sand.length + 1;
    let made = 0;
    plan.forEach(([key, per, where, [s0, s1]], li) => {
      const make = SCENERY[key], list = tiles[where];
      if (!make || !list || !list.length) return;
      const n = Math.min(list.length, Math.max(per >= 1 ? 1 : 0, Math.round(per * (land * 5) / 1000 * (budget / 170))));
      for (let k = 0; k < n && made < budget; k++) {
        const i = list[Math.floor(h2(li, k, 7) * list.length)], x = i % W, y = (i / W) | 0, r = h2(x, y, li + 9);
        let o; try { o = make(Math.floor(r * 1000) + li); } catch { o = null; }
        if (!o) continue;
        const px = x + 0.5, pz = y + 0.5, wet = where === 'shallow';
        o.position.set(px, wet ? -0.11 : this.heightAt ? this.heightAt(px, pz) : 0, pz);
        o.rotation.y = r * Math.PI * 2; o.scale.multiplyScalar(s0 + (s1 - s0) * h2(x, y, li + 21));
        g.add(o); this.scenery.push(o); made++;
        const key = (x >> 1) * 4096 + (y >> 1); (this.sceneryAt ||= new Map()).has(key) ? this.sceneryAt.get(key).push(o) : this.sceneryAt.set(key, [o]);
      }
    });
  }
  markPoint(p) {
    if (this.pointMarks.has(p.id)) return;
    if (p.fixed) { this.markFixed(p); return; }
    const g = new THREE.Group(), y = Math.max(0, this.groundY(p.x, p.y));
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.6, 6).translate(0, 1.3, 0), mat(0x4a3a26)));
    const pennant = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 2.55, 0), new THREE.Vector3(0, 1.95, 0), new THREE.Vector3(1.0, 2.25, 0)]), new THREE.MeshBasicMaterial({ color: SIDE_COLORS[p.side], side: THREE.DoubleSide }));
    g.add(pennant);
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.68, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: p.kind === 'beachhead' ? 0xf0d060 : p.kind === 'fort' || p.kind === 'hold' ? 0xffffff : SIDE_COLORS[p.side], transparent: true, opacity: 0.55 }));
    ring.position.y = 0.05; g.add(ring);
    const stores = this.makePile();
    stores.position.set(0.8, 0, 0.6); g.add(stores);
    g.position.set(p.x + 0.5, y, p.y + 0.5);
    this.dynamic.add(g);
    const pm = { g, stores, pennant };
    this.pointMarks.set(p.id, pm);
    this.setPile(pm, p.stock);
  }
  /** a hero or champion: a gold aura at his feet and a gold-fringed banner of his side over his shoulder */
  heroMark(m, u) {
    if (m.userData.heroMark) return;
    const g = new THREE.Group(), size = u.def.size || 1, champ = u.hero === 'champion', top = m.userData.top || 1.05;
    const gold = new THREE.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.85 });
    for (let k = 0; k < (champ ? 2 : 1); k++) { const r = new THREE.Mesh(new THREE.RingGeometry((0.66 + k * 0.2) * size, (0.76 + k * 0.2) * size, 28).rotateX(-Math.PI / 2), gold); r.position.y = 0.035; g.add(r); }
    const glow = new THREE.Mesh(new THREE.CircleGeometry(0.66 * size, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffe080, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.position.y = 0.03; g.add(glow);
    const st = new THREE.Group(), hgt = top + (champ ? 1.25 : 1.0);
    st.add(new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, hgt, 6).translate(0, hgt / 2, 0), mat(0x6a5020)));
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.5), new THREE.MeshStandardMaterial({ color: SIDE_COLORS[u.side] ?? 0xffffff, side: THREE.DoubleSide, roughness: 0.8 }));
    cloth.position.set(0.21, hgt - 0.3, 0); st.add(cloth);
    const trim = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.08), new THREE.MeshStandardMaterial({ color: 0xffd24a, side: THREE.DoubleSide, metalness: 0.6, roughness: 0.4 }));
    trim.position.set(0.21, hgt - 0.58, 0.001); st.add(trim);
    st.add(new THREE.Mesh(new THREE.OctahedronGeometry(champ ? 0.1 : 0.075, 0), new THREE.MeshStandardMaterial({ color: 0xffd24a, emissive: 0x8a6a10, metalness: 0.8, roughness: 0.3 })).translateY(hgt + 0.06));
    st.position.set(0.24 * size, 0, -0.22 * size); g.add(st);
    m.add(g); m.userData.heroMark = g; m.userData.heroCloth = cloth;
  }
  /** a unit has changed sides (hired, bought over, deserted): its disc, bar and colours go with it */
  unitSide(m, u) {
    const ud = m.userData, was = ud.side;
    ud.side = u.side;
    const col = SIDE_COLORS[u.side] ?? 0xffffff;
    ud.disc.material.color.set(col);
    const barCol = u.side === 2 ? 0xe0c050 : 0x4fd36a;
    this.barMats ||= new Map();
    if (!this.barMats.has(barCol)) this.barMats.set(barCol, new THREE.SpriteMaterial({ color: barCol, depthTest: false }));
    ud.bar.userData.fg.material = this.barMats.get(barCol);
    ud.heroCloth?.material.color.set(col);
    ud.standard?.traverse((c) => { if (c.isMesh && c.geometry.type === 'PlaneGeometry') c.material.color.set(col); });
    if (was !== undefined && u.alive) { const v = new THREE.Vector3(); this.unitPos(u, 1, v); this.stage.ring(v.setY(0.05), 0.8 * (u.def.size || 1), col, 0.8); }
  }
  /** the specialists' small signs: pikes levelled, saboteurs' smoke, stolen stores carried off, riders cut off */
  roleMark(e, u) {
    const b = this.b, st = this.stage, v = new THREE.Vector3();
    if (e.type === 'brace' && u) {
      const key = `br${u.id}`;
      if ((this[key] || -9) + 1.2 > this.time) return;
      this[key] = this.time;
      const foe = b.units[e.against], ang = foe ? Math.atan2(foe.y - u.y, foe.x - u.x) : u.face;
      this.unitPos(u, 1, v);
      const g = new THREE.Group(), wood = mat(0x6a5236), iron = mat(0xb8bcc4, { metalness: 0.8, roughness: 0.35 });
      for (let k = -1; k <= 1; k++) {
        const pk = new THREE.Group();
        pk.add(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.5, 5).rotateZ(Math.PI / 2).translate(0.55, 0, 0), wood));
        pk.add(new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.2, 4).rotateZ(-Math.PI / 2).translate(1.38, 0, 0), iron));
        pk.position.set(0, 0.75, k * 0.22); pk.rotation.z = -0.22; g.add(pk);
      }
      g.position.copy(v); g.rotation.y = -ang;
      this.transient(g, 1.4);
      st.ring(v.clone().setY(0.05), 0.75, 0xd8dde8, 0.6);
    } else if (e.type === 'intercept' && u) {
      this.unitPos(u, 1, v); st.ring(v.clone().setY(0.05), 0.5, 0x9ad0ff, 0.5);
      const t = b.units[e.to]; if (t && t.alive) { this.unitPos(t, 1, v); st.ring(v.setY(0.05), 0.9, 0xffb040, 0.5); }
    } else if (e.type === 'sabotage') {
      const sx = b.structures[e.si]; if (!sx) return;
      const x = sx.x + sx.w / 2, z = sx.y + sx.h / 2;
      if (e.wrecked) this.burn(x, z, 3, `sab${e.si}`, 1.4);
      else if ((this[`sb${e.si}`] || -9) + 1.5 < this.time) { this[`sb${e.si}`] = this.time; this.burn(x, z, 0.9, `sab${e.si}`, 0.5); }
    } else if (e.type === 'stolen' && u) {
      const pm = this.pointMarks.get(e.point); if (!pm) return;
      pm.stores.getWorldPosition(v); const to = new THREE.Vector3(); this.unitPos(u, 1, to); to.y += 0.6;
      st.projectile(v.clone().setY(v.y + 0.4), to, 'rock', 0.5 / Math.max(0.25, this.speed || 1), 0.8);
      st.splat(v.clone().setY(v.y + 1.2), `-${Math.max(1, Math.round(e.n))}`, 'hit');
      const p = b.cmd.points[e.point]; if (p) this.setPile(pm, p.stock);
    } else if (e.type === 'chargeBroken' && u) {
      this.unitPos(u, 1, v); st.puff(v.setY(0.6), 0xc8b090, 0.45, 0.6);
    } else if (e.type === 'feint' && u) {
      this.unitPos(u, 1, v); st.puff(v.setY(0.2), 0xb8a888, 0.4, 0.7);
    }
  }
  /** a short-lived mark: shown for `life` seconds of animation time, then removed */
  transient(obj, life) { obj.traverse((c) => { if (c.isMesh) c.castShadow = true; }); this.dynamic.add(obj); this.transients.push({ obj, until: this.time + life }); }
  /** flames and smoke at (x, z) for dur seconds; once a second per key */
  burn(x, z, dur, key, k = 1) {
    const fx = this.fx; if (!fx) return;
    this.burning ||= new Map();
    if ((this.burning.get(key) ?? -9) + 1 > this.time) return;
    this.burning.set(key, this.time);
    const q = new THREE.Vector3(x, Math.max(0, this.groundY(Math.floor(x), Math.floor(z))) + 0.25, z), o = {};
    fx.emitter(dur, (kk, dt) => {
      const nk = fx.near(q);
      const nf = fx.rate(o, 'f', 22 * k * (1 - kk * 0.6) * nk, dt); if (nf) fx.emit(P.FIRE, q.x + (Math.random() - 0.5) * 0.6, q.y, q.z + (Math.random() - 0.5) * 0.6, nf, 0, 1, 0, 0.5, 0.9 * Math.max(0.6, k));
      const ns = fx.rate(o, 's', 6 * k * nk, dt); if (ns) fx.emit(P.SMOKE, q.x, q.y + 0.5, q.z, ns, 0, 1, 0, 0.35, 0.8);
      if (Math.random() < dt * 4 * k) fx.emit(P.EMBER, q.x, q.y + 0.2, q.z, 1, 0, 1, 0, 1.2);
    });
  }
  /** every few ticks: the camps' colours, the Supply piles, the tiers and fallen-back lines, the medical stores */
  syncCamp() {
    const b = this.b;
    if (this.transients.length) this.transients = this.transients.filter((x) => { if (x.until > this.time) return true; this.dynamic.remove(x.obj); return false; });
    if (b.tick === this.campSync || b.tick % 5) return;
    this.campSync = b.tick;
    for (const i of this.colourStructs) {
      const m = this.structModels[i], s = b.structures[i], side = s ? s.side ?? s.owner ?? null : null;
      if (!m || m.userData.side === side) continue;
      m.userData.side = side;
      this.campMats ||= new Map();
      const hex = SIDE_COLORS[side] ?? 0xcdbf9a;
      for (const c of m.userData.colours) {
        const src = c.userData.mat00 || (c.userData.mat00 = c.userData.mat0 || c.material);
        if (!this.campMats.has(`${src.uuid}|${hex}`)) { const mt = src.clone(); mt.color.setHex(hex); this.campMats.set(`${src.uuid}|${hex}`, mt); }
        c.material = c.userData.mat0 = this.campMats.get(`${src.uuid}|${hex}`);
      }
      if (m.userData.stage) { m.userData.stage = undefined; this.structStage(i); } // a scorched work stays scorched in its new colours
    }
    if (b.cmd) for (const p of b.cmd.points) { const pm = this.pointMarks.get(p.id); if (!pm) continue; this.setPile(pm, p.stock); if (pm.fixed) this.setTier(pm, p.tier || 0, p.line || 0); }
    if (b.supply && b.supply.med) for (const si of b.supply.med) { const sx = b.structures[si]; if (sx) this.setMedStore(si, sx.destroyed ? 0 : sx.stock); }
  }

  /** the Supply at a rally point: a pile of up to seven crates that grows with the stock */
  makePile() {
    const g = new THREE.Group();
    const SLOTS = [[0, 0, 0, 0], [0.62, 0, 0.05, 0.4], [0.3, 0, 0.55, -0.3], [0.32, 0.34, 0.22, 0.2], [-0.05, 0, 0.62, 0.7], [0.9, 0, 0.6, -0.5], [0.05, 0.34, 0.1, -0.6]];
    for (const [x, y, z, r] of SLOTS) { const c = buildStructure(STRUCTURES.crates, 1, 1, null); c.scale.setScalar(0.62); c.position.set(x, y, z); c.rotation.y = r; c.visible = false; g.add(c); }
    g.userData.n = -1;
    return g;
  }
  setPile(pm, stock) {
    const n = !(stock > 0) ? 0 : Math.min(7, 1 + Math.floor(stock / 2));
    if (!pm || pm.stores.userData.n === n) return;
    pm.stores.userData.n = n;
    pm.stores.children.forEach((c, k) => { c.visible = k < n; });
  }
  /** a fixed point's tier: stars under the finial and a larger pennant; while the garrison has fallen back, the pennant flies lower */
  setTier(pm, tier, line) {
    if (!pm || !pm.fixed || (pm.tier === tier && pm.line === line)) return;
    pm.tier = tier; pm.line = line;
    pm.badge.children.forEach((c, k) => { c.visible = k < tier; });
    const k = 1 + 0.2 * tier;
    pm.pennant.scale.setScalar(k);
    pm.pennant.position.set(pm.pw * k / 2 + 0.06, pm.H - pm.ph * k / 2 - 0.1 - (line ? Math.min(0.5, 0.2 * line) * pm.H : 0), 0);
  }
  /** the store of a medical tent, stacked by its door: up to four white chests with the red mark */
  setMedStore(si, stock) {
    const m = this.structModels[si];
    if (!m) return;
    let pile = m.userData.medPile;
    if (!pile) {
      pile = m.userData.medPile = new THREE.Group();
      const white = new THREE.MeshStandardMaterial({ color: 0xeeeae0, roughness: 0.8 }), red = new THREE.MeshBasicMaterial({ color: 0xc0201a });
      const box = new THREE.BoxGeometry(0.26, 0.16, 0.18), bar1 = new THREE.PlaneGeometry(0.14, 0.04).rotateX(-Math.PI / 2), bar2 = new THREE.PlaneGeometry(0.04, 0.12).rotateX(-Math.PI / 2);
      [[0, 0, 0], [0.28, 0, 0.02], [0.14, 0.16, 0.01], [0.42, 0, -0.18]].forEach(([x, y, z], k) => {
        const c = new THREE.Group(); c.add(new THREE.Mesh(box, white)); c.add(new THREE.Mesh(bar1, red).translateY(0.082)); c.add(new THREE.Mesh(bar2, red).translateY(0.083));
        c.position.set(x, y + 0.08, z); c.rotation.y = k * 0.3; c.visible = false; pile.add(c);
      });
      const o = m.userData.out || [0, 1], l = Math.hypot(o[0], o[1]) || 1;
      pile.position.set(-o[0] / l * 0.95 - 0.2, 0, -o[1] / l * 0.95);
      pile.traverse((c) => { if (c.isMesh) c.castShadow = true; });
      m.add(pile);
    }
    const n = !(stock > 0) ? 0 : Math.min(4, Math.ceil(stock));
    pile.children.forEach((c, k) => { c.visible = k < n; });
  }

  markCrate(c) {
    if (this.crateMarks.has(c.id)) return;
    const m = buildStructure(STRUCTURES.crates, 1, 1, null);
    m.scale.setScalar(0.85);
    m.position.set(c.x + 0.5, Math.max(0, this.groundY(c.x, c.y)), c.y + 0.5);
    this.dynamic.add(m);
    this.crateMarks.set(c.id, m);
  }

  airPos(a, alpha, out) {
    const m = this.airModels[a.id];
    const x = a.px + (a.x - a.px) * alpha, y = a.py + (a.y - a.py) * alpha;
    return out.set(x, m && m.m.position.y ? m.m.position.y : a.def.altitude, y);
  }

  // Buildings show their wounds: scorched and crumbling at two thirds, broken open and burning at one third.
  structStage(i) {
    const b = this.b, s = b.structures[i], m = this.structModels[i], def = STRUCTURES[s.type];
    if (!m || !s.maxHp) return;
    if (TREEY(def)) return; // a tree stands whole until it falls
    const g = def.weapon ? b.guns.find((x) => x.si === i) : null;
    const r = g ? g.hp / g.maxHp : s.hp / s.maxHp;
    const stage = r > 0.66 ? 0 : r > 0.33 ? 1 : 2;
    if (m.userData.stage === stage || (!stage && m.userData.stage === undefined)) return;
    this.uninstance(i);
    m.userData.stage = stage;
    if (m.userData.debris) { m.remove(m.userData.debris); m.userData.debris = null; }
    // real masonry and timber break into chunks; anything that cannot be split is darkened and gets rubble at its foot
    const fr = def.weapon ? null : this.fracture(i);
    if (fr) {
      fr.mat.color.setScalar(1).multiplyScalar(stage === 0 ? 1 : stage === 1 ? 0.85 : 0.62);
      // walls and decks people stand on lose pieces of their faces; everything else loses its top first
      const share = def.level ? [0, 0.12, 0.28][stage] : [0, 0.22, 0.5][stage];
      this.dropChunks(fr, Math.round(fr.chunks.length * share));
      return;
    }
    for (const mesh of m.userData.meshes) {
      mesh.userData.mat0 ||= mesh.material;
      if (!stage) { mesh.material = mesh.userData.mat0; continue; }
      const mt = mesh.userData.mat0.clone();
      if (mt.color) mt.color.multiplyScalar(stage === 1 ? 0.78 : 0.5).multiply(new THREE.Color(1, 0.93, 0.86));
      mesh.material = mt;
    }
    if (stage && !def.weapon) {
      const d = buildRubble(Math.max(1, s.w), Math.max(1, s.h), def.color, def.model);
      d.scale.set(1.12, 0.4 + stage * 0.25, 1.12);
      m.add(d); m.userData.debris = d;
    }
  }

  // Split a structure's model into chunks the first time it is hurt. Returns null if it cannot be split.
  fracture(i) {
    const m = this.structModels[i], s = this.b.structures[i], def = STRUCTURES[s.type];
    if (m.userData.frac !== undefined) return m.userData.frac;
    m.userData.frac = null;
    // an instanced piece takes back its own meshes; a piece with LOD tiers breaks from its nearest one, for good
    this.uninstance(i);
    if (m.userData.lod) { setLod(m, 0); m.userData.lod = null; }
    const count = Math.max(8, Math.min(26, Math.round(6 + s.w * s.h * 1.4 + (m.userData.tall || 1) * 2)));
    const parts = fractureModel(m, m.userData.meshes, count, 1 + i * 7919);
    if (!parts) return null;
    const mat = sculptMaterial().clone();
    const coreMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(def.color).multiplyScalar(0.7), roughness: 1, flatShading: true });
    const group = new THREE.Group();
    const chunks = parts.map((p, k) => {
      const g = new THREE.Group();
      const shell = new THREE.Mesh(p.shell, mat); shell.castShadow = true; shell.receiveShadow = true; g.add(shell);
      let core = null;
      if (p.core) { core = new THREE.Mesh(p.core, coreMat); core.visible = false; core.castShadow = true; g.add(core); }
      g.position.copy(p.c);
      group.add(g);
      return { g, core, home: p.c.clone(), fallen: false, k };
    });
    // which go first: the highest, or for walkable works the outer faces low down
    const order = chunks.slice().sort(def.level ? (a, c) => (a.home.y - c.home.y) + (((a.k * 37) % 7) - ((c.k * 37) % 7)) * 0.2 : (a, c) => c.home.y - a.home.y);
    // the whole model gives way to its chunks (a model may itself be the mesh, so it is emptied, not hidden)
    for (const mesh of m.userData.meshes) { mesh.userData.geo0 = mesh.geometry; mesh.geometry = NOTHING; }
    m.add(group);
    m.userData.frac = { chunks, order, mat, group };
    return m.userData.frac;
  }

  // the works of the field take the roof cut; walkable ground (tiers, piers, stages) is never cut
  cutWorks() {
    const b = this.b;
    if (!b || !this.structModels) return;
    this.structModels.forEach((m, i) => {
      const s = b.structures[i];
      if (!m || !s || m.userData.cutDone === m.children.length) return;
      if (STRUCTURES[s.type].level || STRUCTURES[s.type].noCut) { m.userData.cutDone = m.children.length; return; } // noCut: garden ornaments stand whole
      // a building's rooms are furnished the first time its roof can come off
      if (m.userData.inside === undefined) {
        const k = interiorKind(s.type);
        const gr = m.userData.grow || 1;
        m.userData.inside = k && !s.destroyed ? buildInterior(k, s.w / gr, s.h / gr, i + 1) : null;
        if (m.userData.inside) m.add(m.userData.inside);
      }
      applyCut(m); m.userData.cutDone = m.children.length;
    });
    for (const c of this.structGroup.children) if (c.isInstancedMesh && !c.userData.cutDone) { const lv = c.userData.level; if (!lv) applyCut(c); c.userData.cutDone = 1; }
  }

  // Set dressing caught in a blast is wrecked: flattened, knocked askew and darkened, with splinters thrown up.
  wreckScenery(x, y, r) {
    if (!this.sceneryAt) return;
    for (let gy = (Math.floor(y - r)) >> 1; gy <= (Math.ceil(y + r)) >> 1; gy++) for (let gx = (Math.floor(x - r)) >> 1; gx <= (Math.ceil(x + r)) >> 1; gx++) {
      const list = this.sceneryAt.get(gx * 4096 + gy);
      if (!list) continue;
      for (const o of list) {
        if (o.userData.wrecked || Math.hypot(o.position.x - x, o.position.z - y) > r) continue;
        o.userData.wrecked = true;
        const k = o.id;
        o.scale.y *= 0.3; o.rotation.x += ((k % 7) - 3) * 0.12; o.rotation.z += ((k % 5) - 2) * 0.15;
        o.traverse((c) => { if (c.isMesh && c.material && c.material.color && !c.userData.charred) { c.material = c.material.clone(); c.material.color.multiplyScalar(0.45); c.userData.charred = true; } });
        this.fx?.splinters?.(o.position.clone().setY(o.position.y + 0.4), new THREE.Vector3(o.position.x - x, 1, o.position.z - y).normalize(), 5, 0.8, 0x5a4a32);
      }
    }
  }

  // A tree comes down: it leans away from the blow, then crashes over, throwing leaves and splinters.
  fell(i, e) {
    const m = this.structModels[i], s = this.b.structures[i];
    this.uninstance(i);
    if (m.userData.lod) { setLod(m, 0); m.userData.lod = null; }
    const cx = s.x + s.w / 2, cz = s.y + s.h / 2;
    let ax = Math.sin(i * 2.17), az = Math.cos(i * 2.17);
    const src = e && e.from !== undefined && e.from !== null ? this.b.units[e.from] : null;
    if (src) { const dx = cx - src.x, dz = cz - src.y, l = Math.hypot(dx, dz); if (l > 0.1) { ax = dx / l; az = dz / l; } }
    this.toppling ||= [];
    this.toppling.push({ m, ax, az, a: 0, w: 0.15, rx: m.rotation.x, rz: m.rotation.z, done: false, x: cx, z: cz, h: m.userData.tall || 3 });
    this.fx?.splinters?.(new THREE.Vector3(cx, 0.5, cz), new THREE.Vector3(ax, 0.6, az), 8, 1, 0x6a4a2a);
  }

  // The first n chunks in falling order come down (or go back up, when repairs have been made).
  dropChunks(fr, n) {
    fr.order.forEach((c, idx) => {
      if (idx < n && !c.fallen) {
        c.fallen = true;
        if (c.core) c.core.visible = true;
        const out = new THREE.Vector3(c.home.x, 0, c.home.z);
        if (out.lengthSq() < 0.01) out.set(Math.sin(c.k * 2.4), 0, Math.cos(c.k * 2.4));
        out.normalize().multiplyScalar(0.6 + ((c.k * 53) % 10) / 9);
        this.tumbling.push({ c, v: new THREE.Vector3(out.x, 0.6 + ((c.k * 31) % 10) / 8, out.z), w: new THREE.Vector3(((c.k * 17) % 9) - 4, ((c.k * 29) % 7) - 3, ((c.k * 13) % 9) - 4).multiplyScalar(0.7), wait: idx * 0.05, rest: 0.12 + ((c.k * 41) % 10) / 34 });
      } else if (idx >= n && c.fallen) {
        // mended: the piece is set back in place
        c.fallen = false; if (c.core) c.core.visible = false;
        c.g.position.copy(c.home); c.g.rotation.set(0, 0, 0);
        this.tumbling = this.tumbling.filter((t) => t.c !== c);
      }
    });
  }

  unitPos(u, alpha, out) {
    // carried by a carnival ride (rides.js). The transit lines keep a soldier's booking for a balloon or cable car in
    // the same field ({ line, from, to, until }, transit.js): that one is still on his own feet, and reading it as a
    // ride gave a position that was not a number, which then stayed with him for good
    if (u.ride && u.ride.t1 !== undefined) return rideUnitPos(this, u, alpha, out);
    const s = u.def.size / 2;
    if (u.aboard >= RIDE) {
      const L = this.b.transit.lines[u.aboard - RIDE], tm = this.transitMarks && this.transitMarks[L.id], k = L.crew ? L.crew.indexOf(u.id) : -1;
      if (k >= 0 && tm && tm.cars && tm.cars[k >> 1]) {
        // a hand at the pump: one at each end of the beam, facing the other
        const c = tm.cars[k >> 1], o = k % 2 ? -0.62 : 0.62;
        out.set(c.position.x + Math.cos(c.rotation.y) * o, c.position.y + (c.userData.deck || 0.58), c.position.z - Math.sin(c.rotation.y) * o);
        return out;
      }
      const car = tm && tm.car, seats = car && car.userData.seats;
      if (car && seats && seats.length > 1) { const i = Math.max(0, L.riders.indexOf(u.id)); out.copy(seats[1 + (i % (seats.length - 1))]); car.localToWorld(out); return out; }
      if (car) out.set(car.position.x + ((u.id % 3) - 1) * 0.25, car.position.y + 0.1, car.position.z + ((u.id % 2) - 0.5) * 0.4); else out.set(L.px + (L.x - L.px) * alpha, 4, L.py + (L.y - L.py) * alpha);
      return out;
    }
    if (u.aboard >= LIFTED) {
      const a = this.b.airships[u.aboard - LIFTED], k = Math.max(0, a.cargo.indexOf(u.id));
      this.airPos(a, alpha, out);
      out.x += ((k % 4) - 1.5) * 0.42; out.z += (Math.floor(k / 4) % 2 - 0.5) * 0.5; out.y += 0.04;
      return out;
    }
    if (u.aboard >= 0) {
      const c = this.b.crafts[u.aboard];
      const k = c.passengers.indexOf(u.id);
      const cx = c.px + (c.x - c.px) * alpha, cy = c.py + (c.y - c.py) * alpha;
      out.set(cx + 0.5 - 0.6 + (k % 3) * 0.55, 0.1 + this.waveY(cx, cy), cy + 0.5 - 0.35 + Math.floor(k / 3) * 0.7);
      return out;
    }
    const x = u.px + (u.x - u.px) * alpha, y = u.py + (u.y - u.py) * alpha;
    let gy = this.groundY(Math.round(x), Math.round(y));
    if (u.under) gy = 0; // passing beneath a walkway or viaduct
    if (u.def.fly) {
      const m = this.models[u.id];
      const want = u.alive && !(u.landedUntil > this.b.tick) ? 2.6 + Math.sin((this.time || 0) * 2 + u.id) * 0.15 : 0; // landed and fallen fliers are on the ground
      if (m) {
        const ud = m.userData, now = this.time || 0, dt = Math.min(0.1, Math.max(0, now - (ud.airT ?? now))) * (this.speed || 1);
        ud.airT = now;
        if (ud.air === undefined) ud.air = want;
        if (u.alive) { ud.airV = 0; ud.air += (want - ud.air) * (1 - Math.exp(-dt * 9)); }
        else { ud.airV = (ud.airV || 0) + 14 * dt; ud.air = Math.max(0, ud.air - ud.airV * dt); } // a slain flier drops like a stone
        gy = Math.max(0, gy) + ud.air;
      }
      else gy += want;
    }
    return out.set(x + s, gy, y + s);
  }
  waveY(x, y) { return Math.sin(this.time * 1.6 + x * 0.4 + y * 0.3) * 0.06; }

  onEvents(events) {
    const b = this.b, st = this.stage;
    while (this.models.length < b.units.length) this.models.push(this.addUnitModel(b.units[this.models.length])); // launched aircraft, pod troops
    this.addAirModels?.(); // floating citadels arriving late (waves: airship.js citadelTick)
    const v = new THREE.Vector3(), w = new THREE.Vector3();
    const msgs = [];
    for (const e of events) {
      if (e.type === 'airRole' || e.type === 'behemoth') { this.airFx?.onEvent(e, msgs); continue; }
      combatCue(this, e); // flinches, blocks, cheers and the rest of the fighters' body language (combatView.js)
      if (e.type === 'attack') {
        const u = b.units[e.from];
        if (e.style === 'melee') { if (e.air !== undefined) { this.airPos(b.airships[e.air], 1, w); st.puff(w.clone(), 0xd8d0c0, 0.25, 0.5); } continue; }
        this.unitPos(u, 0, v); v.y += 0.6 * (u.def.model?.scale || 1);
        if (e.struct !== undefined) {
          if (e.style === 'melee') continue;
          const st = b.structures[e.struct]; w.set(st.x + st.w / 2, 1, st.y + st.h / 2);
        } else if (e.craft !== undefined) { const c = b.crafts[e.craft]; w.set(c.x + 0.5, 0.3, c.y + 0.5); }
        else if (e.ship !== undefined) { const sh = b.ships[e.ship]; w.set(sh.x, 0.8, sh.y); this.shipFrom[e.ship] = { x: v.x, z: v.z }; }
        else if (e.air !== undefined) { this.airPos(b.airships[e.air], 1, w); this.airModels[e.air].from = { x: v.x, z: v.z }; }
        else if (e.deep !== undefined) w.set(e.x1, 0.1, e.y1);
        else { this.unitPos(b.units[e.to], 1, w); w.y += 0.5; }
        // the missile leaves at the loose or the top of the throw, not as the draw begins
        const rel = releaseDelay(this, u, e.delay), from = v.clone(), to = w.clone(), arc = e.proj === 'arrow' || e.proj === 'ranged' ? 0.8 : 0.2;
        if (e.style === 'magic' && e.to !== undefined && this.spells && this.spells.attack(e, u, b.units[e.to], from, to, rel, e.delay)) continue;
        if (rel > 0) this.later(rel, () => st.projectile(from, to, e.proj, ((e.delay - rel) * TICK_MS) / 1000 / this.speed, arc));
        else st.projectile(from, to, e.proj, (e.delay * TICK_MS) / 1000 / this.speed, arc);
      } else if (e.type === 'gunFire') {
        const g = b.guns[e.gun];
        // a model may say where its muzzle is: userData.muzzle = [distance out along the barrel, height]
        const gmod = this.structModels[g.si], mz = gmod.userData.muzzle || [0.6, g.w > 1 ? 0.9 : 0.5], gs = gmod.scale.x;
        v.set(g.cx, gmod.position.y + mz[1] * gs, g.cy);
        w.set(e.x1, e.h1 ?? 0.3, e.y1);
        st.puff(v.clone().add(new THREE.Vector3(Math.cos(g.aim) * mz[0] * gs, 0, Math.sin(g.aim) * mz[0] * gs)), 0xeeeeee, g.w > 1 ? 0.45 : 0.3, 0.9);
        st.projectile(v.clone(), w.clone(), e.shot, (e.delay * TICK_MS) / 1000 / this.speed, e.shot === 'shell' ? 2.4 : 0.4);
        b.ships.forEach((sh, si) => { if (Math.hypot(sh.x - e.x1, sh.y - e.y1) < sh.radius + 1.5) this.shipFrom[si] = { x: g.cx, z: g.cy, kind: e.shot }; });
        if (e.shot !== 'bolt') this.later(e.delay, () => { st.puff(w.clone(), 0x8a7a6a, 0.4, 0.8); st.ring(w.clone().setY(0.05), b.guns[e.gun].wpn.splash || 0.4, 0xffb060, 0.5); });
      } else if (e.type === 'shipFire') {
        const sh = b.ships[e.ship];
        for (let i = 0; i < e.guns; i++) {
          const off = (i / Math.max(1, e.guns - 1) - 0.5) * sh.def.len * 0.6;
          if (!shipMuzzle(this.shipModels[e.ship], e.x1, e.y1, i * 2 + (b.tick % 2), v)) v.set(sh.x + Math.cos(sh.heading) * off, 0.7, sh.y + Math.sin(sh.heading) * off);
          w.set(e.x1 + (Math.random() - 0.5) * 1.5, 0.2, e.y1 + (Math.random() - 0.5) * 1.5);
          st.projectile(v.clone(), w.clone(), 'cannon', (e.delay * TICK_MS) / 1000 / this.speed, 0.5);
          if (i % 2 === 0) st.puff(v.clone(), 0xeeeeee, 0.35, 0.9);
        }
        const target = new THREE.Vector3(e.x1, 0.2, e.y1);
        this.later(e.delay, () => st.puff(target, 0x8a7a6a, 0.5, 0.8));
      } else if (e.type === 'shipHit') {
        const sh = b.ships[e.ship]; st.splat(v.set(sh.x, 2.4, sh.y), e.dmg);
        const m = this.shipModels[e.ship], fx = this.fx;
        if (m && e.dmg > 0) {
          // it strikes her on the beam facing whoever fired it, and the hole stays
          const f = this.shipFrom[e.ship] || { x: sh.x + Math.random() * 6 - 3, z: sh.y + 6 }, kind = f.kind === 'shell' ? 'mortar' : 'cannon';
          fx.wound(m, fx.impactPoint(m, fx.dims(m, sh), f.x, f.z, kind), Math.min(2, 0.6 + e.dmg / 25), { flesh: !!sh.def.beast });
        }
      } else if (e.type === 'manorPerk') {
        st.ring(v.set(e.x ?? b.cmd.points[e.point].x, 0.05, e.y ?? b.cmd.points[e.point].y), 4, SIDE_COLORS[e.side], 1.6);
        msgs.push({ side: e.side, text: `${e.text || e.name}${e.got && e.got.length ? ` (${e.got.join(', ')})` : ''}` });
      } else if (e.type === 'manorSpell') {
        const col = LORE_COLOR[e.lore] || 0xffffff, at = new THREE.Vector3(e.x, 0.08, e.y);
        const mu = e.from !== undefined ? b.units[e.from] : null;
        if (mu) { this.unitPos(mu, 0, v); v.y += 0.6; }
        if (this.spells && this.spells.manor(e, mu, mu ? v.clone() : null)) { st.ring(at, e.r, col, 0.8); continue; }
        if (e.from !== undefined && !e.quiet && b.units[e.from]) {
          this.unitPos(b.units[e.from], 0, v); v.y += 1.1;
          st.puff(v.clone(), col, 0.35, 0.5);
          st.projectile(v.clone(), at.clone().setY(0.4), e.lore === 'fire' ? 'fire' : e.lore === 'death' || e.lore === 'demon' ? 'shadow' : e.lore === 'frost' || e.lore === 'water' ? 'ice' : e.lore === 'nature' ? 'poison' : e.lore === 'earth' || e.lore === 'feast' ? 'rock' : 'magic', 0.28 / this.speed, e.lore === 'earth' || e.lore === 'feast' ? 1.2 : 0.15);
        }
        const land = () => {
          st.ring(at, e.r, col, e.kind === 'frost' || e.kind === 'wave' ? 1.3 : 0.8);
          if (e.kind === 'burst' || e.kind === 'shadow' || e.kind === 'summon' || e.kind === 'raise') for (let k = 0; k < 4; k++) st.puff(at.clone().add(new THREE.Vector3((Math.random() - 0.5) * e.r, 0.3 + Math.random() * 0.8, (Math.random() - 0.5) * e.r)), col, 0.5, 0.9);
          if (e.kind === 'quake' || e.kind === 'thorns') { st.ring(at, e.r * 0.5, col, 1.1); st.puff(at.clone().setY(0.3), 0x6a5a40, 0.8, 0.8); }
          if (e.kind === 'frost' || e.kind === 'wave' || e.kind === 'heal') { st.ring(at, e.r * 0.6, 0xffffff, 0.9); st.puff(at.clone().setY(0.5), col, 0.6, 1.2); }
          if (e.kind === 'chain' && e.chain) for (let k = 0; k < e.chain.length; k++) {
            const a = new THREE.Vector3(e.chain[k][0], 0.8, e.chain[k][1]);
            st.puff(a.clone(), 0xffffff, 0.3, 0.3); st.ring(a.clone().setY(0.05), 0.6, col, 0.4);
            if (k) st.projectile(new THREE.Vector3(e.chain[k - 1][0], 0.8, e.chain[k - 1][1]), a, 'magic', 0.08, 0);
            else st.projectile(a.clone().setY(9), a, 'magic', 0.1, 0);
          }
        };
        if (e.from !== undefined && !e.quiet) this.later(1, land); else land();
      } else if (e.type === 'manorGate') {
        const at = new THREE.Vector3(e.x, 0.06, e.y);
        st.ring(at, e.spawn ? 2 : 3.5, 0xff2a4a, e.spawn ? 0.9 : 1.8);
        for (let k = 0; k < (e.spawn ? 3 : 8); k++) st.puff(at.clone().add(new THREE.Vector3(Math.random() - 0.5, 0.4 + Math.random() * 1.6, Math.random() - 0.5)), e.open === false ? 0xdddddd : 0xb01a3a, 0.6, 1.2);
        if (e.open === true) msgs.push({ side: 2, text: 'The demons tear a new gate open' });
        if (e.open === false) msgs.push({ side: 2, text: 'A demon gate is broken shut' });
        if (e.spawn && e.tier >= 2) msgs.push({ side: 2, text: e.tier === 3 ? 'A Demon Lord steps through the gate' : 'A Greater Demon comes through the gate' });
      } else if (e.type === 'manorTamed') {
        msgs.push({ side: e.side, text: `${e.by} binds a ${e.name}` });
      } else if (e.type === 'shipSide') {
        const m = this.shipModels[e.ship]; if (m) { m.userData.setSide?.(SIDE_COLORS[e.side]); m.userData.ring?.material.color.setHex(SIDE_COLORS[e.side]); }
      } else if (e.type === 'deepSide') {
        const m = this.deepModels[e.ent]; if (m) { m.userData.setSide?.(SIDE_COLORS[e.side]); m.userData.ring?.material.color.setHex(SIDE_COLORS[e.side]); }
      } else if (e.type === 'deepFire') {
        const en = b.deep.ents[e.ent], under = e.at === 'deep';
        v.set(en.x, under ? -0.9 : 0.2, en.y); w.set(e.x1, under ? -0.9 : 0.3, e.y1);
        if (e.shot === 'torpedo') { st.projectile(v.clone(), w.clone(), 'bolt', (e.delay * TICK_MS) / 1000 / this.speed, 0.02); st.ring(v.clone().setY(0.02), 0.6, 0xffffff, 0.6); }
        const at = w.clone().setY(0.03);
        this.later(e.delay, () => { st.ring(at, e.shot === 'torpedo' ? 1.4 : 1, 0xffffff, 0.8); if (!under || e.shot === 'torpedo') st.puff(at.clone().setY(0.3), 0xdfeaf0, 0.5, 0.8); });
      } else if (e.type === 'depthCharge') {
        const at = new THREE.Vector3(e.x, 0.03, e.y);
        this.later(e.delay, () => { st.ring(at, 2.2, 0xffffff, 1); st.puff(at.clone().setY(0.5), 0xdfeaf0, 0.9, 1.1); });
      } else if (e.type === 'deepHit') {
        if (e.dmg > 0) st.splat(v.set(e.x, 0.6, e.y), e.dmg);
      } else if (e.type === 'deepSunk') {
        const en = b.deep.ents[e.ent]; this.deepSunkAt.set(e.ent, this.time);
        st.ring(v.set(e.x, 0.02, e.y), 2.4, 0xffffff, 1.4);
        msgs.push({ side: en.side, text: `${en.name} is destroyed beneath the water` });
      } else if (e.type === 'gunHit') {
        const g = b.guns[e.gun]; st.splat(v.set(g.cx, 1.6, g.cy), e.dmg);
        this.structStage(g.si);
      } else if (e.type === 'shipSunk') {
        const sh = b.ships[e.ship], m = this.shipModels[e.ship]; this.shipSunkAt.set(e.ship, this.time);
        st.ring(v.set(sh.x, 0, sh.y), 2, 0xffffff, 1.2);
        if (m && !m.userData.beast) this.fx.breakUp(m, sh, { boom: sh.def.role === 'siege' || !!sh.def.mortar, color: SIDE_COLORS[sh.side] });
        else if (m) this.fx.beastDeath(m, sh);
        msgs.push({ side: sh.side, text: `${sh.def.name} goes down` });
      } else if (e.type === 'gunCaptured') {
        const g = b.guns[e.gun];
        msgs.push({ side: e.side, text: `${STRUCTURES[g.type].name} captured` });
      } else if (e.type === 'gunDestroyed') {
        const g = b.guns[e.gun];
        st.puff(v.set(g.cx, 0.5, g.cy), 0x444444, 0.9, 1.6);
        msgs.push({ side: g.owner ?? 0, text: `${STRUCTURES[g.type].name} knocked out` });
      } else if (e.type === 'structHit') {
        const st = b.structures[e.s], m = this.structModels[e.s];
        if (m?.userData.bar) { m.userData.bar.visible = true; setBar(m.userData.bar, st.hp / st.maxHp); }
        this.structStage(e.s);
        if (e.dmg > 0) st && this.stage.splat(v.set(st.x + st.w / 2, (STRUCTURES[st.type].level || 1) * LEVEL_H + 0.9, st.y + st.h / 2), e.dmg);
        if (st && e.dmg >= 20) st && this.stage.puff(v.set(st.x + st.w / 2, 0.6, st.y + st.h / 2), 0xb0a898, 0.4, 0.7);
      } else if (e.type === 'structDestroyed') {
        const st = b.structures[e.s], m = this.structModels[e.s], sd = STRUCTURES[st.type];
        if (m && TREEY(sd)) { this.fell(e.s, e); continue; }
        const fr = m && !sd.weapon ? this.fracture(e.s) : null;
        if (fr) { fr.mat.color.setScalar(0.55); this.dropChunks(fr, fr.chunks.length); if (m.userData.bar) m.userData.bar.visible = false; m.userData.stage = 3; } // it comes down in pieces and lies there
        else { if (m) m.visible = false; this.addRubble(st); }
        for (let k = 0; k < 4; k++) st && this.stage.puff(v.set(st.x + Math.random() * st.w, 0.5 + Math.random(), st.y + Math.random() * st.h).clone(), 0xb0a898, 0.8, 1.6);
        if (!sd.prop) msgs.push({ side: e.side >= 0 ? e.side : 0, text: `${sd.name} ${sd.door ? 'is broken open' : 'collapses'}` });
      } else if (e.type === 'hit') {
        const u = b.units[e.id];
        this.unitPos(u, 1, v); v.y += this.models[u.id].userData.top + 0.25;
        st.splat(v, e.dmg, e.style === 'poison' ? 'poison' : 'hit');
        if (e.style === 'fall') msgs.push({ side: u.side, text: `${u.def.name} falls from the walls` });
      } else if (e.type === 'heal') {
        this.unitPos(b.units[e.to], 1, v); v.y += this.models[e.to].userData.top + 0.25;
        st.splat(v, e.amount, 'heal');
        st.ring(v.setY(0.05), 0.4, 0x8ff0a0);
        if (this.spells && b.units[e.from]) { this.unitPos(b.units[e.from], 1, w); this.unitPos(b.units[e.to], 1, v); this.spells.heal(b.units[e.from], b.units[e.to], w, v, this.models[e.to].userData.top || 1); }
      } else if (e.type === 'death') {
        this.deathAt.set(e.id, this.time);
        this.howDied(e);
        if (e.drowned) { this.unitPos(b.units[e.id], 1, v); st.puff(v, 0xffffff, 0.3); this.noBody.add(e.id); }
        else if (b.units[e.id].aboard >= 0) this.noBody.add(e.id);
      } else if (e.type === 'beastLanding') {
        const sh = b.ships[e.ship];
        st.ring(v.set(e.x + 0.5, 0.05, e.y + 0.5), 2, 0xffffff, 0.8);
        msgs.push({ side: sh.side, text: `${sh.def.name} comes ashore: ${e.n} troops${e.gun ? ' and a siege weapon' : ''} landed` });
      } else if (e.type === 'fire') {
        const st = b.structures[e.s];
        if (e.on) { (this.burning ||= new Set()).add(e.s); if (st && !STRUCTURES[st.type].prop) msgs.push({ side: 0, text: `The ${STRUCTURES[st.type].name.toLowerCase()} is on fire` }); }
        else if (this.burning) this.burning.delete(e.s);
      } else if (e.type === 'blastAt') {
        this.wreckScenery(e.x, e.y, e.r + 0.4);
      } else if (e.type === 'explode') {
        this.wreckScenery(e.x, e.y, e.r);
        v.set(e.x, 0.6, e.y);
        st.ring(v.clone().setY(0.05), e.r, 0x9a6aff, 0.8);
        for (let k = 0; k < 7; k++) st.puff(v.clone().add(new THREE.Vector3((Math.random() - 0.5) * e.r, Math.random() * 2, (Math.random() - 0.5) * e.r)), [0x9a6aff, 0x6aff9a, 0xffb040][k % 3], 0.8, 1.4);
        msgs.push({ side: 0, text: "An alchemist's laboratory goes up" });
      } else if (e.type === 'transit') {
        if (e.kind === 'balloon' && e.men) msgs.push({ side: e.side, text: `A balloon ${e.stop && !e.stores ? 'sets down' : 'takes up'} ${e.men} at the mast` });
        else if (e.stores && (this.transitSaid || 0) + 40 < b.tick) { this.transitSaid = b.tick; msgs.push({ side: e.side, text: e.kind === 'rail' ? 'The supply train unloads at the halt' : e.kind === 'cable' ? 'The cable car sets stores down in the district' : 'A balloon brings stores to the outpost' }); }
      } else if (e.type === 'transitHit') {
        const tm = this.transitMarks[e.line];
        if (tm && tm.cars) { const c = tm.cars[0].position; st.puff(new THREE.Vector3(c.x, c.y + 1, c.z), 0xd8c8a0, 0.3, 0.6); }
        if ((this.trainCry || 0) + 80 < b.tick) { this.trainCry = b.tick; msgs.push({ side: e.side, text: tm && tm.beasts ? 'The pack caravan is under attack' : 'The handcars are under attack' }); }
      } else if (e.type === 'transitDown') {
        msgs.push({ side: e.side, text: e.kind === 'rail' ? (e.beasts ? 'The pack beasts are slain: their loads lie on the trail' : 'The handcars are wrecked: their stores lie by the track') : e.kind === 'cable' ? 'The cable falls: the car goes with it' : e.kind === 'boat' ? 'A supply boat is holed and goes down' : 'The balloon has no mast left to fly to' });
      } else if (e.type === 'duel') {
        // a matched exchange: both fighters play the same blow, facing one another
        const dur = 0.62;
        for (const [id, role] of [[e.a, 'a'], [e.d, 'd']]) { const m = this.models[id]; if (m) m.userData.duel = { role, kind: e.kind, t0: this.time + (role === 'd' ? 0.12 : 0), dur, other: role === 'a' ? e.d : e.a }; }
      } else if (e.type === 'craftHit') {
        const c = b.crafts[e.craft]; v.set(c.x + 0.5, 1.1, c.y + 0.5);
        st.splat(v, e.dmg, 'hit');
      } else if (e.type === 'sunk') {
        const c = b.crafts[e.craft]; v.set(c.x + 0.5, 0, c.y + 0.5);
        st.puff(v, 0xffffff, 1, 1.5); st.ring(v, 1.5, 0xffffff, 1);
        msgs.push({ side: c.side, text: 'Landing craft sunk with all hands' });
      } else if (e.type === 'land') {
        const c = b.crafts[e.craft];
        msgs.push({ side: c.side, text: 'Landing craft hits the beach' });
      } else if (e.type === 'ability') {
        const u = b.units[e.id];
        this.unitPos(u, 1, v);
        if (e.name === 'stomp') st.ring(v, e.radius, 0xc8a070, 0.7);
        if (e.name === 'breath') {
          const t = b.units[e.to]; this.unitPos(t, 1, w);
          for (let i = 0; i < 6; i++) st.projectile(v.clone().setY(1), w.clone().add(new THREE.Vector3((Math.random() - 0.5) * e.radius * 2, 0.2, (Math.random() - 0.5) * e.radius * 2)), 'fire', 0.5 / this.speed, 0.1);
          msgs.push({ side: u.side, text: `${u.def.name} breathes fire` });
        }
        if (e.name === 'charge') st.ring(v, 0.6, 0xffffff, 0.4);
        // auras: a miasma rolling out, spores, a frenzy, a grim resolve, wounds closing; a toad's gulp
        const AURA = { miasma: [0x8a9a3a, 0x5a6a2a, 'breathes a choking miasma'], spores: [0xb8b070, 0x8a8a5a, 'looses a cloud of blinding spores'], frenzy: [0xd86a3a, 0xe8c070, 'pipes its kin into a laughing frenzy'], inspire: [0xc8a03a, 0xe8d8a0, 'tallies the dead and drives its kin on'], mend: [0x8ad86a, 0xc8f0a0, 'mends the wounds of its kin'] }[e.name];
        if (AURA) {
          st.ring(v.clone().setY(0.08), e.radius, AURA[0], 0.9);
          for (let i = 0; i < (e.name === 'miasma' || e.name === 'spores' ? 6 : 3); i++) st.puff(v.clone().add(new THREE.Vector3((Math.random() - 0.5) * e.radius * 1.6, 0.3 + Math.random() * 0.8, (Math.random() - 0.5) * e.radius * 1.6)), Math.random() < 0.5 ? AURA[0] : AURA[1], 0.45, 1.3);
          const key = `aura:${e.name}`;
          if ((this[key] || -99) + 40 < b.tick) { this[key] = b.tick; msgs.push({ side: u.side, text: `${u.def.name} ${AURA[2]}` }); }
        }
        if (e.name === 'swallow') {
          const t = b.units[e.to]; if (t) { this.unitPos(t, 1, w); st.puff(w.clone().setY(0.6), 0x8a9a3a, 0.5, 0.8); }
          if ((this.gulpSaid || -99) + 30 < b.tick) { this.gulpSaid = b.tick; msgs.push({ side: u.side, text: `${u.def.name} swallows a soldier whole` }); }
        }
      } else if (e.type === 'reinforce') {
        for (const id of e.ids) this.reviveUnit(id);
        if (e.wave) {
          const SQ = { line: 'line', shieldwall: 'shield wall', archers: 'archers', shock: 'shock cavalry', battlemages: 'battle mages', antiair: 'anti-air', siege: 'siege team', medics: 'medics', heavy: 'heavy', wing: 'air wing', skirmish: 'skirmishers', levy: 'levy' };
          const kinds = [...new Set(e.squads || [])].map((k) => SQ[k] || k).join(', ');
          msgs.push({ side: e.side, text: e.landing ? `Wave ${e.wave}: ${e.ids.length} put out in the landing craft` : `Wave ${e.wave}: ${(e.squads || []).length || ''} squad${(e.squads || []).length === 1 ? '' : 's'} march in${kinds ? ` (${kinds})` : ''}${e.need ? `: ${e.need}` : ''}` });
        }
        else if (e.ids.length >= 6 && e.merc === undefined) msgs.push({ side: e.side, text: `${e.ids.length} return to the fight` });
      } else if (['tribute', 'mercsHired', 'campHostile', 'mercRaid', 'lairRaid', 'hoardTaken', 'beastHaul'].includes(e.type) && b.neutrals) { // neutrals.js: mercenary camps and beast lairs
        const N = b.neutrals, camp = N.camps[e.camp], who = b.sides[e.side]?.name || 'Someone', key = `nt:${e.type}:${e.camp ?? e.lair}`;
        const once = (gap) => { if ((this[key] || -999) + gap > b.tick) return false; this[key] = b.tick; return true; };
        if (e.type === 'tribute' && camp && once(30)) msgs.push({ side: e.side, text: `Scouts pay ${e.n} Supply to ${camp.name} (${e.total} in all)` });
        if (e.type === 'mercsHired' && e.x !== undefined) { const at = new THREE.Vector3(e.x + 0.5, 0.08, e.y + 0.5); for (let k = 0; k < 3; k++) st.ring(at.clone(), 2 + k * 1.5, k === 1 ? SIDE_COLORS[e.side] : 0xffd24a, 0.9 + k * 0.3); } // the company's side discs turn with them (see update)
        if (e.type === 'mercsHired' && camp) msgs.push({ side: e.side, text: e.prev >= 0 ? `${camp.name} turn their coats: outbid, they now fight for the ${who}` : `${camp.name} take the pay of the ${who}` });
        else if (e.type === 'campHostile' && camp) msgs.push({ side: 1 - e.side, text: `${camp.name} swear vengeance on the ${who} for raiding their hoard` });
        else if (e.type === 'mercRaid' && camp) msgs.push({ side: e.side, text: `Short of Supply, the ${who} raid the hoard of ${camp.name}` });
        else if (e.type === 'lairRaid' && once(120)) msgs.push({ side: e.side, text: `Hunters close in on a beast lair` });
        else if (e.type === 'hoardTaken' && once(40)) msgs.push({ side: e.side, text: camp ? `Raiders make off with Supply from ${camp.name}'s hoard` : `Hunters carry off the hoard of a beast lair` });
        else if (e.type === 'beastHaul' && once(60)) { const v = b.units[e.id], p = b.cmd && b.cmd.points[e.point]; msgs.push({ side: p ? p.side : 0, text: `${v ? v.def.name : 'A beast'} carries off ${e.n} Supply from a ${e.from || 'store'}` }); }
      } else if (RIDE_EVENTS.has(e.type) && b.carnival) { // the carnival's rides (rides.js): knocks, launches, the weather wheel, illusions
        rideEvent(this, e, msgs);
      } else if (CARNIVAL_EVENTS.has(e.type) && b.carnival) { // the Carnival of Chaos core (carnival.js): banners, tickets, the kidnapped
        if (e.type === 'captured') for (const id of e.ids) this.noBody.add(id); // shut in a booth: off the field
        if (e.type === 'rescued') for (const id of e.ids) this.reviveUnit(id);
        if (e.type === 'zoneTaken' && e.x !== undefined) for (let k = 0; k < 3; k++) st.ring(v.set(e.x + 0.5, 0.07, e.y + 0.5), 2.5 + k * 1.4, k === 1 ? 0xffd24a : SIDE_COLORS[e.side], 0.9 + k * 0.3);
        const line = carnivalLine(b, e) || gameLine(b, e); if (line) msgs.push(line); // (the mini-games' own buffs and small ticket wins: minigames.js)
      } else if (GAME_EVENTS.has(e.type) && b.carnival) { // the carnival's mini-games (minigames.js): who vanished, who rose, works raised, and a ticker line
        if (e.gone) for (const id of e.gone) this.noBody.add(id);
        if (e.outcome === 'revived' || e.outcome === 'strike') for (const id of e.ids || []) this.reviveUnit(id);
        while (this.structModels.length < b.structures.length) this.makeStruct(b.structures[this.structModels.length]);
        if (e.x !== undefined && e.side >= 0 && e.side <= 1 && e.outcome !== 'pop' && e.outcome !== 'caught' && e.outcome !== 'ignite') st.ring(v.set(e.x + 0.5, 0.07, e.y + 0.5), 1.8, SIDE_COLORS[e.side], 0.9);
        const line = gameLine(b, e); if (line) msgs.push(line);
      } else if (BOSS_EVENTS.has(e.type)) { // carnival bosses (bosses.js): the vats and tent-poles they raise, and a ticker line
        while (this.structModels.length < b.structures.length) this.makeStruct(b.structures[this.structModels.length]);
        if (e.x !== undefined && (e.type === 'bossDown' || e.type === 'bossPhase' || e.type === 'bloatBurst' || e.type === 'bellToll')) { const at = new THREE.Vector3(e.x + 0.5, 0.08, e.y + 0.5); for (let k = 0; k < 3; k++) st.ring(at.clone(), 1.5 + k * (e.radius || 1.5), k === 1 ? 0x9ab04a : 0xffd24a, 0.8 + k * 0.3); }
        // the boss plays its signature action (carnivalBosses.js reads rig.sig and stamps rig.sigAt with its own clock)
        if (e.type !== 'bossDown' && e.type !== 'miteRout' && e.type !== 'poleWall') {
          const recs = (b.bosses && b.bosses.list) || [], cand = [e.by, e.id, ...recs.filter((r) => r.zone === e.zone && r.kind === e.kind).map((r) => r.unit)];
          const bid = cand.find((i) => typeof i === 'number' && i >= 0 && b.units[i] && b.units[i].def.boss), bm = bid !== undefined ? this.models[bid] : null;
          if (bm && bm.userData.rig) { bm.userData.rig.sig = e.type; bm.userData.rig.sigAt = null; }
        }
        const line = bossLine(b, e); if (line) msgs.push(line);
      } else if (e.type === 'hero') { // waves.js: a hero or champion comes with a wave
        const m = this.models[e.id], u = b.units[e.id];
        if (m && u) { this.heroMark(m, u); this.unitPos(u, 1, v); st.ring(v.setY(0.06), 1.6, 0xffd24a, 1.2); }
        msgs.push({ side: e.side, text: e.champion ? `A champion takes the field: ${e.name}` : `A hero joins the fight: ${e.name}` });
      } else if (e.type === 'citadelArrives') { // airship.js: a floating citadel, held back until both sides had fortified
        const a = b.airships[e.air];
        if (a) msgs.push({ side: a.side, text: `${a.def.name} looms over the field` });
      } else if (e.type === 'airDuel') { // airship.js: citadels and airships seek each other out
        const a = b.airships[e.a], c = b.airships[e.c];
        if (a && c) msgs.push({ side: a.side, text: e.phase === 'won' ? `${a.def.name} wins the duel in the sky: ${c.def.name} falls` : `${a.def.name} and ${c.def.name} close for a duel in the clouds` });
      } else if (e.type === 'fell') {
        if ((this.fellSaid || 0) + 20 < b.tick) { this.fellSaid = b.tick; msgs.push({ side: b.units[e.id].side, text: 'The walkway gives way: those on it fall to their deaths' }); }
      } else if (e.type === 'transitOut') {
        if (b.tick > 20) msgs.push({ side: e.side, text: 'Holding two landings, they put their own boat on the water' });
      } else if (e.type === 'flagTaken') {
        const u = b.units[e.by]; this.unitPos(u, 1, v);
        st.ring(v.clone().setY(0.05), 1.4, SIDE_COLORS[u.side], 0.9);
        msgs.push({ side: u.side, text: `${u.def.name} takes the enemy flag` });
      } else if (e.type === 'flagDropped') {
        st.ring(v.set(e.x + 0.5, 0.05, e.y + 0.5), 1.2, 0xffffff, 0.7);
        msgs.push({ side: e.flag, text: e.why === 'lifted' ? 'The flag is left behind' : 'The flag carrier is down' });
      } else if (e.type === 'flagReturned') {
        const f = b.ctf.flags[e.flag];
        st.ring(v.set(f.hx + 0.5, 0.05, f.hy + 0.5), 1.6, SIDE_COLORS[e.flag], 0.9);
        msgs.push({ side: e.flag, text: e.by >= 0 ? 'The flag is carried home' : 'The flag returns to its stand' });
      } else if (e.type === 'flagCaptured') {
        const f = b.ctf.flags[e.side];
        v.set(f.hx + 0.5, 0.05, f.hy + 0.5);
        for (let k = 0; k < 3; k++) st.ring(v.clone(), 1.2 + k * 0.9, SIDE_COLORS[e.side], 0.8 + k * 0.3);
        for (let k = 0; k < 10; k++) st.puff(v.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2, 0.5 + Math.random() * 2.5, (Math.random() - 0.5) * 2)), [SIDE_COLORS[e.side], 0xffd24a, 0xffffff][k % 3], 0.35);
        msgs.push({ side: e.side, text: `Flag captured! ${e.score[0]} – ${e.score[1]}` });
      } else if (e.type === 'pointTaken') {
        const pm = this.pointMarks.get(e.point), col = SIDE_COLORS[e.side];
        if (pm) { pm.pennant.material.color.set(col); if (pm.pennant.material.emissive) pm.pennant.material.emissive.set(col); if (pm.ring) pm.ring.material.color.set(col); }
        for (let k = 0; k < 3; k++) st.ring(v.set(e.x + 0.5, 0.06, e.y + 0.5), 2 + k * 1.2, col, 0.8 + k * 0.3);
        msgs.push({ side: e.side, text: e.hq ? 'The enemy headquarters is taken' : 'A rally point changes hands' });
      } else if (e.type === 'stretcherUp') {
        // the wounded man is lifted: his medic carries the stretcher now
        const body = this.models[e.id], med = this.models[e.medic];
        if (body) { body.visible = false; this.noBody.add(e.id); }
        if (med && !med.userData.stretcher) { const sg = this.stretcherFor(b.units[e.medic].side); med.add(sg); med.userData.stretcher = sg; med.userData.stretcherOf = e.id; }
      } else if (e.type === 'stretcherDown') {
        for (const m of this.models) if (m && m.userData.stretcherOf === e.id) { m.remove(m.userData.stretcher); m.userData.stretcher = null; m.userData.stretcherOf = undefined; }
        if (e.dropped) { const body = this.models[e.id]; if (body) { this.noBody.delete(e.id); body.visible = true; body.position.set(e.x + 0.5, Math.max(0, this.groundY(e.x, e.y)), e.y + 0.5); } }
        else { st.ring(v.set(b.units[e.id].x + 0.5, 0.06, b.units[e.id].y + 0.5), 1.2, 0xffffff, 0.7); if (b.tick !== this.aidSaid) { this.aidSaid = b.tick; msgs.push({ side: b.units[e.id].side, text: 'A wounded soldier is carried to the aid tent' }); } }
      } else if (e.type === 'point') {
        this.markPoint(b.cmd.points[e.point]);
        msgs.push({ side: e.side, text: e.kind === 'beachhead' ? 'A beachhead is marked: stores come ashore' : e.kind === 'fort' ? 'The garrison holds its works' : e.kind === 'hold' ? 'A squad marks the ground it will hold' : 'A squad sets its rally point behind the line' });
      } else if (e.type === 'crate') {
        this.markCrate({ id: e.crate, x: e.x, y: e.y });
      } else if (e.type === 'crateGone') {
        const m = this.crateMarks.get(e.crate); if (m) { this.dynamic.remove(m); this.crateMarks.delete(e.crate); }
      } else if (e.type === 'supplyIn' || (e.type === 'raid' && e.point !== undefined)) {
        this.setPile(this.pointMarks.get(e.point), e.stock);
        if (e.type === 'raid') msgs.push({ side: e.side, text: 'Vanguard raiders burn enemy stores' });
      } else if (e.type === 'raid') {
        msgs.push({ side: e.side, text: e.what === 'crate' ? 'Vanguard raiders carry off enemy supplies' : 'Vanguard raiders wreck a supply wagon' });
      } else if (e.type === 'airSupply' || e.type === 'shipSupply') {
        if (e.air !== undefined) this.airPos(b.airships[e.air], 1, v); else { const sh = b.ships[e.ship]; v.set(sh.x, 0.8, sh.y); }
        st.projectile(v.clone(), w.set(e.x + 0.5, 0.3, e.y + 0.5).clone(), 'rock', 1.2 / this.speed, e.air !== undefined ? 0 : 1.2);
      } else if (e.type === 'buildStart') {
        const gm = new THREE.Mesh(new THREE.BoxGeometry(e.w, 0.5, e.h), new THREE.MeshBasicMaterial({ color: SIDE_COLORS[e.side], transparent: true, opacity: 0.25 }));
        gm.position.set(e.x + e.w / 2, Math.max(0, this.groundY(e.x, e.y)) + 0.25, e.y + e.h / 2);
        this.dynamic.add(gm); this.siteMarks.set(e.site, gm);
      } else if (e.type === 'built') {
        const gm = this.siteMarks.get(e.site); if (gm) { this.dynamic.remove(gm); this.siteMarks.delete(e.site); }
        while (this.structModels.length < b.structures.length) this.makeStruct(b.structures[this.structModels.length]);
        while (this.gunMarks.length < b.guns.length) this.gunMarks.push(this.makeGunMark(b.guns[this.gunMarks.length]));
        const sx = b.structures[e.s];
        st.ring(v.set(sx.x + sx.w / 2, 0.05, sx.y + sx.h / 2), 1, 0xe8d070, 0.6);
        msgs.push({ side: e.side, text: `Engineers finish a ${STRUCTURES[e.kind].name.toLowerCase()}` });
      } else if (e.type === 'infraBuilt' || e.type === 'ringBuilt' || e.type === 'siegeBuilt') {
        // supply.js: a camp tent or a ring of works goes up by itself; a siege engine rolls out of its yard
        const gm = e.site !== undefined && this.siteMarks.get(e.site); if (gm) { this.dynamic.remove(gm); this.siteMarks.delete(e.site); }
        while (this.structModels.length < b.structures.length) this.makeStruct(b.structures[this.structModels.length]);
        while (this.gunMarks.length < b.guns.length) this.gunMarks.push(this.makeGunMark(b.guns[this.gunMarks.length]));
        if (e.type === 'infraBuilt') { const sx = b.structures[e.si]; st.ring(v.set(sx.x + sx.w / 2, 0.05, sx.y + sx.h / 2), 1, 0xe8d070, 0.6); msgs.push({ side: e.side, text: `${e.rebuilt ? 'The camp rebuilds its' : 'The camp raises a'} ${STRUCTURES[e.kind].name.toLowerCase()}` }); }
        else if (e.type === 'siegeBuilt') msgs.push({ side: e.side, text: 'Engineers roll out a battering ram' });
      } else if (['brace', 'chargeBroken', 'intercept', 'feint', 'shove', 'sabotage', 'stolen', 'scoutHunt', 'hunt', 'cover', 'watchtower'].includes(e.type)) { // roles.js: the specialists at work
        const u = b.units[e.type === 'chargeBroken' ? e.id : e.by ?? e.id], nm = u ? (u.baseDef || u.def).name : 'Soldier', key = `rl:${e.type}:${e.side}`;
        const once = (gap) => { if ((this[key] || -999) + gap > b.tick) return false; this[key] = b.tick; return true; };
        if (u && (e.type === 'brace' || e.type === 'chargeBroken' || e.type === 'feint')) { this.unitPos(u, 1, v); st.ring(v.setY(0.05), 0.45, e.type === 'feint' ? 0xc8a050 : 0xd8dde8, 0.4); }
        this.roleMark(e, u);
        if (e.type === 'brace' && once(50)) msgs.push({ side: e.side, text: `${nm}s level their pikes and brace for the charge` });
        else if (e.type === 'chargeBroken' && once(40)) msgs.push({ side: e.side, text: `A charge breaks on the braced ${nm}s` });
        else if (e.type === 'intercept' && once(80)) msgs.push({ side: e.side, text: `${nm}s move to cut off riders bearing down on the archers` });
        else if (e.type === 'feint' && once(80)) msgs.push({ side: e.side, text: `${nm}s wheel away in a feigned retreat, then turn and loose` });
        else if (e.type === 'shove' && once(120)) msgs.push({ side: e.side, text: `${nm} shoulders lesser troops out of its path` });
        else if (e.type === 'sabotage' && e.wrecked) msgs.push({ side: e.side, text: `Saboteurs wreck an enemy ${(STRUCTURES[e.kind]?.name || 'work').toLowerCase()}` });
        else if (e.type === 'sabotage' && once(150)) msgs.push({ side: e.side, text: 'Saboteurs slip in among the enemy works' });
        else if (e.type === 'stolen' && once(30)) msgs.push({ side: e.side, text: `Scouts steal ${Math.round(e.n * 10) / 10} Supply from an enemy stockpile` });
        else if (e.type === 'scoutHunt' && once(120)) msgs.push({ side: e.side, text: 'Scouts hunt down the enemy scouts' });
        else if (e.type === 'hunt' && once(120)) { const t = b.units[e.to]; msgs.push({ side: e.side, text: `${nm}s go after the ${t ? (t.baseDef || t.def).name : 'beast'}` }); }
        else if (e.type === 'cover' && once(90)) msgs.push({ side: e.side, text: `${nm}s dig in round their rally point: ${(STRUCTURES[e.kind]?.name || 'cover').toLowerCase()}` });
        else if (e.type === 'watchtower') msgs.push({ side: e.side, text: 'Marksmen and engineers raise a watchtower' });
      } else if (e.type === 'pointTier') {
        // the new ring is paced out in gold, and the point's pennant and stars grow
        const p = b.cmd.points[e.point], R = [0, 6, 9, 12][e.tier] || 6;
        if (p) { v.set(p.x + 0.5, 0.08, p.y + 0.5); st.ring(v.clone(), R, 0xffd24a, 1.6); st.ring(v.clone(), 2.2, SIDE_COLORS[e.side] ?? 0xffffff, 1); this.setTier(this.pointMarks.get(e.point), p.tier || e.tier, p.line || 0); }
        msgs.push({ side: e.side, text: `A rally point grows into a ${e.name}: a new ring of works goes up` });
      } else if (e.type === 'fallbackLine' || e.type === 'lineRetaken') {
        // a horn: rings sound out from the point, and its pennant drops while the garrison holds an inner line
        const p = b.cmd.points[e.point], col = SIDE_COLORS[e.side] ?? 0xffffff;
        if (p) {
          const at = new THREE.Vector3(p.x + 0.5, 0.08, p.y + 0.5);
          for (let k = 0; k < 3; k++) this.later(k * 2, () => st.ring(at.clone(), 1.5 + k * 1.4, e.type === 'fallbackLine' ? 0xffb040 : col, 0.9));
          st.puff(at.clone().setY(3.2), col, 0.5, 0.8);
          this.setTier(this.pointMarks.get(e.point), p.tier || 0, e.type === 'fallbackLine' ? (p.line || e.ring + 1) : 0);
        }
        if (e.type === 'fallbackLine') msgs.push({ side: e.side, text: `The outer ring is breached: the garrison falls back to the ${['second', 'third', 'last'][Math.min(2, e.ring)]} line` });
        else if (b.tick - (this.retakeSaid || -999) > 60) { this.retakeSaid = b.tick; msgs.push({ side: e.side, text: 'The enemy is thrown back: the garrison retakes its outer line' }); }
      } else if (e.type === 'supplyLost') {
        // the stores burn: flames and smoke over the pile (or the lone crate), which shrinks to what is left
        const pm = e.point >= 0 ? this.pointMarks.get(e.point) : null;
        if (pm) { this.setPile(pm, e.stock); pm.stores.getWorldPosition(v); this.burn(v.x + 0.3, v.z + 0.3, 2.5, `p${e.point}`); }
        else if (e.x !== undefined) this.burn(e.x + 0.5, e.y + 0.5, 1.8, `c${e.crate ?? `${e.x},${e.y}`}`);
        if (!this.saidBurn || this.time - this.saidBurn > 4) { this.saidBurn = this.time; msgs.push({ side: -1, text: e.point >= 0 ? 'Fire takes hold of a supply stockpile' : 'A supply crate goes up in flames' }); }
      } else if (e.type === 'commanderRaised') {
        msgs.push({ side: e.side, text: `The commander's tent names a new commander: ${(b.units[e.id].baseDef || b.units[e.id].def).name}` });
      } else if (e.type === 'outOfAmmo') {
        const u = b.units[e.id];
        if (!this.saidOut || this.time - this.saidOut > 3) { this.saidOut = this.time; msgs.push({ side: e.side, text: e.medic ? `${(u.baseDef || u.def).name}s have run out of dressings` : `${(u.baseDef || u.def).name}s are out of ammunition and no stores are in reach` }); }
      } else if (e.type === 'resupplied') {
        this.unitPos(b.units[e.id], 1, v); st.ring(v.setY(0.05), 0.4, 0xe8d070, 0.4);
      } else if (e.type === 'airSupplyRun') {
        msgs.push({ side: b.airships[e.air].side, text: `${b.airships[e.air].def.name} turns away on a supply run` });
      } else if (e.type === 'fallback') {
        msgs.push({ side: e.side, text: e.panic ? `${e.name} squad breaks and flees to ${e.to} for ${Math.round(e.ticks * 0.6)} s` : `${e.name} squad breaks and falls back to ${e.to}` });
      } else if (e.type === 'rallied') {
        if (b.tick % 2 === 0) msgs.push({ side: e.side, text: `${e.name} squad rallies and re-forms` });
      } else if (e.type === 'rout') {
        msgs.push({ side: 1 - e.side, text: `${b.sides[e.side].name} is routed: too few left to fight on` });
      } else if (e.type === 'lull' || (e.type === 'timeUp' && !e.carnival)) {
        msgs.push({ side: e.winner >= 0 ? e.winner : 0, text: `${e.type === 'lull' ? 'The fighting has died away' : 'Time is up'}: ${e.winner >= 0 ? `${b.sides[e.winner].name} carry the day on ground held and strength left` : 'neither side can claim the field'}` });
      } else if (e.type === 'mercDesert') {
        msgs.push({ side: e.side ?? 0, text: 'Unpaid, a mercenary deserts back to his camp' });
      } else if (e.type === 'commanderDown') {
        const u = b.units[e.id];
        msgs.push({ side: 1 - e.side, text: b.carnival ? `${(u.baseDef || u.def).name} commander has fallen: every squad within 14 tiles breaks and flees to the Carnival Banner` : `${(u.baseDef || u.def).name} commander has fallen: nearby squads waver` });
      } else if (e.type === 'promoted') {
        this.unitPos(b.units[e.id], 1, v); st.ring(v.setY(0.05), 0.5, 0xf0d060, 0.6);
      } else if (e.type === 'repair') {
        const si = e.gun !== undefined ? b.guns[e.gun].si : e.s, sm = this.structModels[si], sx = b.structures[si];
        st.splat(v.set(sx.x + sx.w / 2, (sm?.userData.tall || 1) + 0.6, sx.y + sx.h / 2), '+', 'heal');
        st.ring(v.set(sx.x + sx.w / 2, 0.05, sx.y + sx.h / 2), Math.max(sx.w, sx.h) * 0.3, 0xe8d070, 0.5);
        if (sm?.userData.bar) { setBar(sm.userData.bar, sx.hp / sx.maxHp); sm.userData.bar.visible = sx.hp < sx.maxHp; }
        this.structStage(si);
      } else if (e.type === 'craftFire') {
        const c = b.crafts[e.craft]; v.set(c.x + 0.5, 0.7, c.y + 0.5);
        this.unitPos(b.units[e.to], 1, w); w.y += 0.5;
        st.projectile(v.clone(), w.clone(), 'musket', (e.delay * TICK_MS) / 1000 / this.speed, 0.2);
        st.puff(v.clone(), 0xeeeeee, 0.16, 0.5);
      } else if (e.type === 'craftCrew') {
        if (e.crew === 0) msgs.push({ side: b.crafts[e.craft].side, text: 'A landing craft loses its last crewman' });
      } else if (e.type === 'airFire' && e.breath) {
        // a great beast breathes on what lies below: from its mouth, a stream that rolls out over the mark
        const a = b.airships[e.air], am = this.airModels[e.air].m, fx = this.fx;
        const col = { fire: [0xffe0a0, 0xc02a08], acid: [0xc8f060, 0x5a8a20], frost: [0xffffff, 0x8ac8f0], warp: [0xc080ff, 0x30d0a0], plague: [0xb0b060, 0x4a5a2a], light: [0xfff8c0, 0xffc040], sound: [0xf0e0ff, 0xb090e0] }[e.breath] || [0xffe0a0, 0xc02a08];
        fx.act(am, 'breath', 1.1);
        const D = fx.dims(am, a), mo = D.mouth;
        const from = mo ? toWorld(am, mo[0], mo[1], mo[2], new THREE.Vector3()) : toWorld(am, D.hx * 1.05, D.deckY + 0.3, 0, new THREE.Vector3());
        const to = new THREE.Vector3(e.x1 + 0.5, e.h1 ?? 0.3, e.y1 + 0.5), d = to.clone().sub(from), len = d.length(); d.normalize();
        const kind = e.breath === 'fire' ? 'fire' : e.breath === 'frost' ? 'frost' : e.breath === 'acid' || e.breath === 'plague' ? 'gas' : e.breath === 'sound' ? 'sound' : 'light';
        fx.emitter(0.9, (k, dt) => {
          // the mouth moves with the beast: follow it
          if (mo) toWorld(am, mo[0], mo[1], mo[2], from); else toWorld(am, D.hx * 1.05, D.deckY + 0.3, 0, from);
          d.subVectors(to, from).normalize();
          const n = Math.ceil(dt * 80);
          if (kind === 'fire') { fx.emit(P.FIRE, from.x, from.y, from.z, n, d.x, d.y, d.z, len * 1.5, 1.6, col[0], col[1]); if (Math.random() < 0.4) fx.emit(P.BLACK, from.x, from.y, from.z, 1, d.x, d.y, d.z, len * 0.8, 0.8); }
          else if (kind === 'frost') { fx.emit(P.MIST, from.x, from.y, from.z, n, d.x, d.y, d.z, len * 1.3, 1, col[0], col[1]); if (Math.random() < 0.5) fx.emit(P.GLYPH, from.x, from.y, from.z, 1, d.x, d.y, d.z, len, 0.7, 0xffffff, 0xd8f0ff, G.snow); }
          else if (kind === 'gas') { fx.emit(P.POISON, from.x, from.y, from.z, Math.ceil(n * 0.8), d.x, d.y, d.z, len * 1.1, 1.6, col[0], col[1]); fx.emit(P.MOTE, from.x, from.y, from.z, Math.ceil(n * 0.6), d.x, d.y, d.z, len * 1.4, 2.2, col[0], col[1]); }
          else if (kind === 'sound') { if (Math.random() < dt * 12) fx.ring(from.clone().addScaledVector(d, len * k), d.clone(), 0.2, 1.2, col[0], 0.5); }
          else fx.emit(P.MOTE, from.x, from.y, from.z, n, d.x, d.y, d.z, len * 1.4, 1.4, col[0], col[1]);
        });
        this.later(e.delay ?? 1, () => { fx.emit(kind === 'gas' ? P.POISON : kind === 'frost' ? P.MIST : P.FIREBALL, to.x, to.y + 0.2, to.z, 10, 0, 0.5, 0, 1.5, 1.4, col[0], col[1]); fx.ring(to.clone().setY(this.fx.floor(to.x, to.z) + 0.06), null, 0.3, 2.4, col[0], 0.8); });
      } else if (e.type === 'airArt') {
        const a = b.airships[e.air], am = this.airModels[e.air]?.m, fx = this.fx;
        const p = new THREE.Vector3(e.x, (am?.position.y) || 4, e.y);
        if (e.name === 'volatile') {
          fx.explode(p, 2.8, { c0: 0xe8ffa0, c1: 0xff4a10, debris: 22, ring: 0x9aff6a });
          fx.emit(P.BLACK, p.x, p.y, p.z, 14, 0, 1, 0, 2, 2.4);
          msgs.push({ side: 1 - a.side, text: `${a.def.name} goes up in a ball of fire` });
        } else if (e.name === 'shriek') {
          // waves of sound roll out from its throat
          if (am) fx.act(am, 'shriek', 1);
          const D = am ? fx.dims(am, a) : null, src = D && D.mouth ? toWorld(am, D.mouth[0], D.mouth[1], D.mouth[2], new THREE.Vector3()) : p.clone();
          for (let k = 0; k < 5; k++) fx.after(k * 0.12, () => { fx.ring(src, null, 0.3, 4 + k * 1.2, k % 2 ? 0xffffff : 0xe0d0ff, 0.8); fx.ring(src, new THREE.Vector3(0, 0.3, 1).normalize(), 0.3, 2 + k, 0xe0d0ff, 0.6); });
          fx.emit(P.GLYPH, src.x, src.y, src.z, 4, 0, 0.3, 0, 2, 1.1, 0xf0e0ff, 0xb090e0, G.notes);
          if (b.tick - (this.shriekSaid || -99) > 30) { this.shriekSaid = b.tick; msgs.push({ side: a.side, text: `${a.def.name} shrieks: crews and fliers reel` }); }
        } else if (e.name === 'snatch') {
          // it stoops, takes a soldier in its talons, climbs and lets go
          if (am) {
            const am2 = this.airModels[e.air];
            fx.act(am, 'dive', 1.4); fx.act(am, 'snatch', 1.4); am2.dive = { t0: fx.time, dur: 1.4 };
            const D = fx.dims(am, a), tl = D.talons || [0, D.box.min.y + 0.1, 0];
            const g = new THREE.Object3D(); g.position.set(e.x + 0.5, fx.floor(e.x + 0.5, e.y + 0.5), e.y + 0.5);
            fx.boarder(g, new THREE.Vector3(), am, new THREE.Vector3(tl[0], tl[1] - 0.6, tl[2]), SIDE_COLORS[1 - a.side], { style: 'climb', delay: 0.5, dur: 0.35, fight: 1.5, lose: true });
            fx.after(0.5, () => fx.dust(g.position, 0.8));
          }
          if (b.tick - (this.snatchSaid || -99) > 30) { this.snatchSaid = b.tick; msgs.push({ side: a.side, text: `${a.def.name} plucks soldiers from the ranks and drops them from on high` }); }
        } else if (e.name === 'petrify') {
          // the flier goes grey and falls to pieces
          const q = new THREE.Vector3(e.x + 0.5, 3, e.y + 0.5);
          fx.emit(P.DUST, q.x, q.y, q.z, 10, 0, 0.3, 0, 1, 1, 0x8a8a84, 0xb8b8b0); fx.splinters(q, new THREE.Vector3(0, 0.2, 0), 14, 1, 0x9a9a92); fx.emit(P.GLINT, q.x, q.y, q.z, 2);
          if (am) { const D = fx.dims(am, a), eye = D.mouth ? toWorld(am, D.mouth[0], D.mouth[1], D.mouth[2], new THREE.Vector3()) : am.position.clone(); fx.beam(eye, q, 0xd8d0a0, 0.03, 0.4); }
          msgs.push({ side: a.side, text: `${a.def.name}'s gaze turns a flier to stone` });
        }
      } else if (e.type === 'airWild') {
        const a = b.airships[e.air], am = this.airModels[e.air];
        am.wild = true;
        if (am.m) { this.fx.act(am.m, 'shriek', 1.2); this.fx.emit(P.EMBER, am.m.position.x, am.m.position.y, am.m.position.z, 30, 0, 1, 0, 3, 1.5, 0xff5030, 0x801010); }
        msgs.push({ side: 1 - a.side, text: `${a.def.name}'s riders are all slain: the beast fights on alone` });
      } else if (e.type === 'bomb' && e.rocket) {
        const a = b.airships[e.air], am = this.airModels[e.air].m, fx = this.fx;
        fx.act(am, 'mortar', 0.8);
        const from = am.position.clone(); from.y -= 0.6;
        fx.emit(P.FIRE, from.x, from.y, from.z, 4, 0, -0.5, 0, 1.5, 0.8);
        fx.shot('rocket', from, new THREE.Vector3(e.x + 0.5, fx.floor(e.x + 0.5, e.y + 0.5) + 0.1, e.y + 0.5), (e.delay * TICK_MS) / 1000 / this.speed, { arc: 0.2 });
        void a;
      } else if (e.type === 'airFire') {
        const a = b.airships[e.air], am = this.airModels[e.air].m, fx = this.fx;
        if (!fx.act(am, 'fire', 0.7)) fx.rock(am, 0.03);
        this.crews.pulse?.(am, 'fire');
        b.airships.forEach((o, oi) => { if (oi !== e.air && Math.hypot(o.x - e.x1, o.y - e.y1) < 2.5) this.airModels[oi].from = { x: a.x, z: a.y }; });
        w.set(e.x1 + 0.5, e.h1 ?? 0.3, e.y1 + 0.5);
        const high = (e.h1 ?? 0) > 1.5, dur = (e.delay * TICK_MS) / 1000 / this.speed;
        for (let i = 0; i < e.guns; i++) {
          if (!shipMuzzle(am, e.x1, e.y1, i, v)) this.airPos(a, 1, v);
          const to = w.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.4, high ? (Math.random() - 0.5) * 0.8 : 0, (Math.random() - 0.5) * 1.4));
          const dir = to.clone().sub(v).normalize();
          fx.shot('cannon', v.clone(), to, dur, { arc: 0.15, hit: high });
          fx.muzzle(v.clone(), dir, 0.8);
        }
      } else if (e.type === 'bomb') {
        // the bay opens and the bomb tumbles out; a beast that dives drops on its mark first
        const a = b.airships[e.air], am2 = this.airModels[e.air], am = am2.m, fx = this.fx;
        fx.act(am, 'bomb', 1.4); fx.act(am, 'mortar', 0.9);
        if (a.def.beast || a.def.arts?.dive) { fx.act(am, 'dive', 1.4); am2.dive = { t0: fx.time, dur: 1.3 }; }
        const D = fx.dims(am, a);
        toWorld(am, 0, D.box.min.y, 0, v);
        const to = new THREE.Vector3(e.x + 0.5, fx.floor(e.x + 0.5, e.y + 0.5) + 0.1, e.y + 0.5), R0 = e.radius;
        fx.shot('bomb', v.clone(), to, (e.delay * TICK_MS) / 1000 / this.speed, { arc: 0, onLand: (p) => fx.ring(p.clone().setY(p.y + 0.05), null, 0.3, R0 * 1.2, 0xffa040, 0.8) });
      } else if (e.type === 'podDrop') {
        const a = b.airships[e.air];
        const pod = buildDropPod(a.def.style, SIDE_COLORS[a.side]);
        this.airPos(a, 1, v); v.y -= 0.6;
        this.dynamic.add(pod);
        this.falling.push({ obj: pod, from: v.clone(), to: new THREE.Vector3(e.x + 0.5, Math.max(0, this.groundY(e.x, e.y)), e.y + 0.5), t0: this.time, dur: (e.delay * TICK_MS) / 1000 / this.speed, stay: 30 });
        this.airFx?.podTrail(pod, (e.delay * TICK_MS) / 1000 / this.speed);
      } else if (e.type === 'podLand') {
        v.set(e.x + 0.5, 0.1, e.y + 0.5);
        st.ring(v.clone(), 1.4, 0xd8c8a0, 0.6); st.puff(v.clone().setY(0.4), 0xb0a898, 0.8, 1.1);
        this.airFx?.podImpact(v.clone().setY(this.fx.floor(v.x, v.z) + 0.1));
        msgs.push({ side: e.side, text: `Drop pod lands: ${e.n} shock troops storm out` });
      } else if (e.type === 'airLaunch') {
        const a = b.airships[e.air], am = this.airModels[e.air].m;
        if (!this.fx.act(am, 'launch', 1.2)) { this.airPos(a, 1, v); this.fx.emit(P.GUN, v.x, v.y, v.z, 5, 0, 0.3, 0, 1, 0.8); }
        if (b.tick % 3 === 0) msgs.push({ side: a.side, text: `${a.def.name} launches ${b.units[e.ids[0]].def.name}s` });
      } else if (e.type === 'airHit') {
        if (e.dmg > 0) {
          const a = b.airships[e.air], am = this.airModels[e.air].m, fx = this.fx;
          this.airPos(a, 1, v); v.x += (Math.random() - 0.5) * 3; st.splat(v.clone(), e.dmg);
          // the shot lands on the side facing whoever fired it: gondola timbers, a rent in the bag, or a beast's flesh
          const f = this.airModels[e.air].from || { x: a.x + (Math.random() - 0.5) * 8, z: a.y + (Math.random() < 0.5 ? -6 : 6) };
          fx.wound(am, fx.impactPoint(am, fx.dims(am, a), f.x, f.z, 'cannon', true), Math.min(1.8, 0.6 + e.dmg / 25), { flesh: isSkyBeast(a, am) });
        }
      } else if (e.type === 'airCaptured') {
        const a = b.airships[e.air], am = this.airModels[e.air].m;
        // her colours are struck and the boarders' run up over the gondola
        this.fx.strike(am, SIDE_COLORS[1 - e.side], SIDE_COLORS[e.side]);
        this.fx.emit(P.MOTE, am.position.x, am.position.y + 2, am.position.z, 16, 0, 1, 0, 1.6, 1, SIDE_COLORS[e.side], 0xffffff);
        msgs.push({ side: e.side, text: `${a.def.name} is boarded and taken!` });
      } else if (e.type === 'airGrapple') {
        const am = this.airModels[e.air].m;
        this.fx.act(am, 'grapple', 1);
        this.airModels[e.air].grabAt = this.fx.time;
        msgs.push({ side: b.airships[e.air].side, text: `${b.airships[e.air].def.name} grapples ${b.airships[e.other].def.name}` });
      } else if (e.type === 'airBoard') {
        // boarders swing across on lines between the gondolas; those cut down fall to the ground
        const a = b.airships[e.air], o = b.airships[e.other], ma = this.airModels[e.air].m, mo = this.airModels[e.other].m, fx = this.fx;
        fx.act(ma, 'board', 1.2); this.crews.pulse?.(ma, 'board'); this.crews.pulse?.(mo, 'board');
        const Da = fx.dims(ma, a), Do = fx.dims(mo, o);
        let lost = e.lost || 0;
        const n = 1 + Math.floor(Math.random() * 3);
        for (let k = 0; k < n; k++) {
          const u = (Math.random() - 0.5) * 1.2;
          const pa = fx.railToward(ma, Da, mo.position, u, new THREE.Vector3()), pb = fx.railToward(mo, Do, ma.position, u * 0.8, new THREE.Vector3());
          const foeLose = lost > 0; if (foeLose) lost--;
          fx.boarder(ma, pa, mo, pb, SIDE_COLORS[a.side], { style: Math.random() < 0.7 ? 'swing' : 'leap', delay: k * 0.2, dur: 0.9, fight: 0.5 + Math.random() * 0.5, lose: !foeLose && Math.random() < 0.3, foeColor: SIDE_COLORS[o.side], foeLose });
        }
      } else if (e.type === 'airAdrift') {
        msgs.push({ side: b.airships[e.air].side, text: `${b.airships[e.air].def.name} drifts with no crew` });
      } else if (e.type === 'airRescue') {
        msgs.push({ side: b.airships[e.air].side, text: `${b.airships[e.air].def.name} goes in to lift troops out` });
      } else if (e.type === 'airLift') {
        msgs.push({ side: b.airships[e.air].side, text: `${e.n} troops climb the ladders` });
      } else if (e.type === 'airUnload') {
        if (e.n) msgs.push({ side: b.airships[e.air].side, text: `${e.n} rescued troops set down behind the lines` });
      } else if (e.type === 'airRefit') {
        msgs.push({ side: b.airships[e.air].side, text: `${b.airships[e.air].def.name} runs for a mooring tower` });
      } else if (e.type === 'airDown') {
        const a = b.airships[e.air], am = this.airModels[e.air];
        am.downAt = this.time;
        // wrecked where she is: burning, the bag giving way, parts and hands torn off; updateAir drops her
        if (!am.m.userData._wk) this.fx.airWreck(am.m, a, { beast: isSkyBeast(a, am.m), color: SIDE_COLORS[a.side] });
        msgs.push({ side: 1 - a.side, text: `${a.def.name} is shot down!` });
      } else if (e.type === 'flank') {
        msgs.push({ side: e.side, text: `${e.name} squad swings wide to flank` });
      } else if (e.type === 'regroup') {
        msgs.push({ side: e.side, text: `Broken ${e.name} squad falls back to regroup` });
      }
    }
    return msgs;
  }

  // run fn after `ticks` game ticks of animation time
  later(ticks, fn) { this.timers.push({ at: this.time + (ticks * TICK_MS) / 1000 / this.speed, fn }); }

  update(alpha, t, dt, speed = 1) {
    const b = this.b;
    if (!b) return;
    this.time = t; this.speed = speed; WIND_T.value = t;
    // roofs and upper floors off round the camera's focus (roofCut.js); new and broken pieces pick up the patch
    // a house of many floors (data/draynor.js): the Floor selector carries the camera to that floor's plate
    const plates = b.plates;
    if (plates) this.toPlate(plates);
    const fp = plates || isNaN(Number(this.floorPlane)) ? 'auto' : this.floorPlane;
    const rm = plates && (this.roofMode || 'never') === 'never' && this.plateKey === '0' ? 'selective' : this.roofMode || 'never';
    if (rm !== 'never') {
      const st = this.stage, tg = st.controls ? st.controls.target : null;
      if (tg) { const cd = st.camera.position.distanceTo(tg); setCut(rm, fp, tg, cd, 0, st.camera.position); }
      if (((this.cutTurn = (this.cutTurn || 0) + 1) % 30) === 1) this.cutWorks();
      if (!this.insideOn) { this.insideOn = true; for (const m of this.structModels || []) if (m && m.userData.inside) m.userData.inside.visible = true; }
    } else {
      setCut('never');
      if (this.insideOn) { this.insideOn = false; for (const m of this.structModels || []) if (m && m.userData.inside) m.userData.inside.visible = false; }
    }
    if (this.timers.length) {
      const due = this.timers.filter((x) => x.at <= t);
      this.timers = this.timers.filter((x) => x.at > t);
      for (const x of due) x.fn();
    }
    b.guns.forEach((g, i) => {
      const gm = this.gunMarks[i];
      const turret = gm.model.userData.turret;
      let d = g.aim - gm.aim; d = Math.atan2(Math.sin(d), Math.cos(d));
      gm.aim += d * Math.min(1, dt * 6);
      if (turret) {
        turret.rotation.y = -gm.aim;
        const kick = (b.tick + alpha - g.lastFire) * 0.6 * speed;
        turret.position.x = kick >= 0 && kick < 0.4 ? -Math.cos(gm.aim) * 0.12 * (1 - kick / 0.4) : 0;
        turret.position.z = kick >= 0 && kick < 0.4 ? -Math.sin(gm.aim) * 0.12 * (1 - kick / 0.4) : 0;
      }
      if (gm.owner !== g.owner) {
        gm.owner = g.owner;
        gm.cloth.material.color.set(g.owner === null ? 0xbbbbbb : SIDE_COLORS[g.owner]);
      }
      setBar(gm.bar, g.hp / g.maxHp);
      if (g.destroyed && !gm.wrecked) {
        gm.wrecked = true;
        gm.model.rotation.z = 0.35; gm.model.position.y -= 0.15; gm.bar.visible = false;
        gm.model.traverse((c) => { if (c.isMesh && c.material.color) { c.material = c.material.clone(); c.material.color.multiplyScalar(0.35); } });
      }
    });
    (b.deep?.ents || []).forEach((en, i) => {
      const m = this.deepModels[i], ring = m.userData.ring;
      const sunk = this.deepSunkAt.get(i);
      if (!en.alive && (sunk === undefined || this.time - sunk > 4)) { m.visible = false; ring.visible = false; return; }
      const x = en.px + (en.x - en.px) * alpha, y = en.py + (en.y - en.py) * alpha;
      let dh = en.heading - en.ph; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      // under water it rides near the bed; it rises to the surface to strike at ships and the banks
      const down = en.kind === 'sub' ? 1.05 : 0.75 + Math.min(0.5, en.radius * 0.12);
      const sink = sunk !== undefined ? Math.min(1.2, (this.time - sunk) * 0.4) : 0;
      m.position.set(x, this.waveY(x, y) - 0.1 - en.depth * down - sink, y);
      m.rotation.y = -(en.ph + dh * alpha);
      m.rotation.z = sunk !== undefined ? Math.min(1.2, (this.time - sunk) * 0.5) : Math.sin(t * 0.8 + i) * 0.03;
      ring.position.set(x, 0.04, y); ring.visible = en.alive; ring.material.opacity = 0.25 + 0.35 * (1 - en.depth);
      const bar = m.userData.bar;
      bar.visible = en.alive && en.hp < en.maxHp; if (bar.visible) { setBar(bar, en.hp / en.maxHp, Math.min(3, en.radius * 0.8)); bar.position.y = 1.1 - m.position.y; }
      if (en.kind === 'beast' && en.alive) animateCreature(m, t, i * 1.3);
    });
    b.ships.forEach((sh, i) => {
      const m = this.shipModels[i];
      const sunk = this.shipSunkAt.get(i);
      if (!sh.alive && sunk === undefined) { m.visible = false; return; }
      const x = sh.px + (sh.x - sh.px) * alpha, y = sh.py + (sh.y - sh.py) * alpha;
      let dh = sh.heading - sh.ph; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      if (m.rotation.order !== 'YXZ') m.rotation.order = 'YXZ'; // a jolt rolls her about her own keel
      m.position.set(x, this.waveY(x, y) - 0.1, y);
      m.rotation.y = -(sh.ph + dh * alpha);
      m.rotation.z = Math.sin(t * 1.1 + i) * 0.04;
      m.rotation.x = 0;
      if (sunk === undefined) {
        // her damage by level; she lists toward the beam that took it and settles as she takes water
        const fx = this.fx, d = fx.dm(m);
        fx.damage(m, sh.hp / Math.max(1, sh.maxHp), false, !!sh.def.beast);
        const lv = d.lv, tl = m.userData.list !== undefined ? 0 : (lv >= 3 ? 0.13 : lv >= 2 ? 0.06 : 0) * d.side, ts = (lv >= 3 ? 0.22 : lv >= 2 ? 0.1 : lv ? 0.03 : 0);
        const k = Math.min(1, dt * speed * 0.7);
        d.list += (tl - d.list) * k; d.settle += (ts - d.settle) * k;
        m.rotation.x += d.list; m.position.y -= d.settle;
        fx.pose(m);
      }
      if (m.userData.beast && sunk === undefined) animateCreature(m.userData.beast, t, i * 1.3);
      if (m.userData.lod) {
        const ratio = this.stage.camera.position.distanceTo(m.position) / 1.5;
        let lv = 0; while (lv < 5 && ratio > [14, 30, 60, 110, 200][lv]) lv++;
        setLod(m, lv);
      }
      if (sunk !== undefined) {
        // she breaks up and goes down (a beast rolls over and sinks in its blood)
        m.userData.bar.visible = false; m.userData.ring.visible = false;
        const fx = this.fx;
        if (!m.userData._wk) { if (m.userData.beast) fx.beastDeath(m, sh); else fx.breakUp(m, sh, { color: SIDE_COLORS[sh.side] }); }
        const wd = fx.wallDt(m, t, speed);
        if (m.userData._wk.beast ? fx.beastPose(m, wd) : fx.sinkPose(m, wd)) m.visible = false;
      } else setBar(m.userData.bar, sh.hp / sh.maxHp);
    });
    if (this.water) {
      WATER_T.value = t;
      const p = this.water.geometry.attributes.position, base = this.waterBase;
      for (let k = 0; k < p.count; k++) p.array[k * 3 + 1] = Math.sin(base[k * 3] * 0.35 + t * 1.3) * 0.045 + Math.cos(base[k * 3 + 2] * 0.3 + t * 1.0) * 0.04;
      p.needsUpdate = true;
      if ((this.waterTick = (this.waterTick || 0) + 1) % 3 === 0) this.water.geometry.computeVertexNormals();
    }
    if (this.grid) this.grid.visible = b.tick === 0;
    this.updateFlags(alpha, t, dt);
    if (b.carnival) rideFrame(this, alpha, t); // the carnival's rides turn and their cars run (rideView.js)
    BOOTHS.frame?.(this, alpha, t); // the carnival's mini-game nodes follow their item state (props/carnivalBooths.js)
    this.structFrame(); // instanced pieces' visibility, structure LOD
    this.syncCamp();
    // the land's own life stirs: a few pieces a frame
    if (this.scenery && this.scenery.length) {
      const n = this.scenery.length, step = Math.max(1, Math.ceil(n / 60));
      this.sceneTurn = ((this.sceneTurn || 0) + 1) % step;
      for (let k = this.sceneTurn; k < n; k += step) animateScenery(this.scenery[k], t);
    }
    // rally banners fly
    for (const pm of this.pointMarks.values()) if (pm.fixed) {
      const pp = pm.pennant.geometry.attributes.position, w = pm.base;
      for (let k = 0; k < pp.count; k++) { const x = w[k * 3] + 1.1; pp.setZ(k, Math.sin(t * 4 + x * 3) * 0.08 * x); }
      pp.needsUpdate = true;
    }
    const v = new THREE.Vector3();
    const tickNow = b.tick + alpha;
    this.frameNo = (this.frameNo || 0) + 1;
    const cam = this.stage.camera.position;
    while (this.models.length < b.units.length) this.models.push(this.addUnitModel(b.units[this.models.length]));
    this.addAirModels?.();
    b.units.forEach((u, i) => {
      const m = this.models[i];
      if (!m) return;
      let died = this.deathAt.get(i);
      if (!u.alive && died === undefined) {
        // already dead when this view first saw it: lay the body straight away
        if (u.aboard >= 0) { m.visible = false; return; }
        this.deathAt.set(i, -1e6); died = -1e6;
      }
      let dead = 0;
      if (died !== undefined) {
        if (this.noBody.has(i)) { m.visible = false; return; }
        if (m.userData.corpse) return; // lying where it fell
        // the pose is complete at 0.5; past that the family animators sink the body, which we no longer want
        const dd = m.userData.death;
        dead = Math.min(0.5, ((t - died) * speed) / (dd ? dd.dur : 1.2) / 2);
        m.userData.bar.visible = false; m.userData.disc.visible = false;
      }
      m.visible = true;
      this.unitPos(u, died !== undefined ? 1 : alpha, m.position);
      // Natural movement: the engine steps tile to tile, but a soldier glides after his place in the
      // grid, cuts corners, keeps his own spot within the tile, and turns the way he is really going.
      let walkDir = null, walked = 0;
      const ud = m.userData;
      if (ud.side !== u.side) this.unitSide(m, u);
      if (u.hero && !ud.heroMark && u.alive) this.heroMark(m, u);
      if (ud.heroMark) ud.heroMark.visible = u.alive;
      if (u.aboard < 0) {
        if (u.def.size === 1) { m.position.x += (((u.id * 73) % 17) / 17 - 0.5) * 0.3; m.position.z += (((u.id * 137) % 19) / 19 - 0.5) * 0.3; } // not ruler-straight ranks
        if (died !== undefined) { if (ud.sp) { m.position.x = ud.sp.x; m.position.z = ud.sp.z; } } // he lies where he actually was (but a flier falls out of the sky)
        else if (!ud.sp || !(ud.sp.distanceToSquared(m.position) <= 16)) ud.sp = m.position.clone(); // (also when either is not a number)
        else {
          const k = 1 - Math.exp(-dt * speed * (6.5 + (u.id % 5) * 0.5));
          const ox = ud.sp.x, oz = ud.sp.z;
          ud.sp.lerp(m.position, k);
          const dx = ud.sp.x - ox, dz = ud.sp.z - oz;
          walked = Math.hypot(dx, dz);
          const v = walked / Math.max(1e-4, dt * speed);
          ud.vel = (ud.vel || 0) + (v - (ud.vel || 0)) * Math.min(1, dt * 8);
          if (ud.vel > 0.5) walkDir = Math.atan2(dz, dx);
          m.position.copy(ud.sp);
        }
      } else { ud.sp = null; ud.vel = 0; }
      if (!u.def.fly && cutAbove(m.position.x, m.position.z) < m.position.y - 0.1) { m.visible = false; return; } // on a floor above the one in view
      const dth = m.userData.death;
      if (dth && dth.fling && dead > 0) {
        // thrown by the blast: out along its line, up and down again
        const k = Math.min(1, dead * 2);
        m.position.x += dth.fling.x * k; m.position.z += dth.fling.z * k; m.position.y += Math.sin(k * Math.PI) * dth.fling.h;
      }
      let duel = m.userData.duel;
      if (duel) { const k = (t - duel.t0) * speed / duel.dur; if (k >= 1 || !u.alive) { m.userData.duel = null; duel = null; } else duel.k = Math.max(0, k); }
      // the swing, and everything else the body says about the fight (combatView.js); each unit keeps its own time
      const cfx = unitMotion(this, u, m, tickNow, t, speed, (ud.vel || 0) > 0.35, m.userData.lod ? m.userData.lod.level : 0);
      const atk = cfx.atk;
      const facing = dth ? dth.face : duel && b.units[duel.other] ? Math.atan2(b.units[duel.other].y - u.y, b.units[duel.other].x - u.x) : walkDir !== null && atk < 0 ? walkDir : u.face;
      const want = Math.PI / 2 - facing;
      let d = want - m.userData.rotY; d = Math.atan2(Math.sin(d), Math.cos(d));
      m.userData.rotY += d * Math.min(1, dt * 7 * Math.max(1, speed * 0.6));
      m.rotation.y = m.userData.rotY;
      const moving = u.alive && u.aboard < 0 && ((ud.vel || 0) > 0.35 || (!ud.sp && (u.x !== u.px || u.y !== u.py)));
      // the stride follows the ground covered, so feet do not skate; standing still, the clock runs on time
      ud.clock = (ud.clock ?? t) + (moving ? walked * 0.64 : dt);
      const airborne = !!u.def.fly && u.alive && !(u.landedUntil > b.tick);
      if (m.userData.lod) {
        // detail follows how large the unit is on screen
        const ratio = cam.distanceTo(m.position) / Math.max(1, u.def.size * 0.8);
        let lv = 0; while (lv < LOD_STEPS.length && ratio > LOD_STEPS[lv]) lv++;
        if (dead > 0 || duel) lv = Math.min(lv, m.userData.lod.levels - 2); // the far level cannot bend, and these must
        setLod(m, lv);
      }
      cfx.death = dth || null; cfx.duel = duel || null;
      // the farthest level is one rigid mesh: nothing on it can bend, so it is stood at rest once and left
      const rigid = !!m.userData.lod && m.userData.lod.far && m.userData.lod.level === m.userData.lod.levels - 1 && !u.def.fly && dead <= 0;
      if (!rigid) { ud.atRest = false; animateUnit(m, airborne ? t : ud.clock, moving || airborne, duel && duel.role === 'a' && atk < 0 ? duel.k : atk, dead, m.userData.phase, airborne, cfx); }
      else if (!ud.atRest) { ud.atRest = true; animateUnit(m, 0.4, false, -1, 0, m.userData.phase, false, null); }
      if (u.def.fly) m.userData.disc.position.y = -(m.position.y - Math.max(0, this.groundY(u.x, u.y))) + 0.02;
      m.userData.rig?.mixer?.update(dt * speed);
      if (u.alive) { m.userData.bar.visible = u.hp < u.def.hp; if (u.hp < u.def.hp) setBar(m.userData.bar, u.hp / u.def.hp); }
      if (u.aboard >= 0) m.scale.setScalar(Math.min(0.75, 1 / u.def.size)); else m.scale.setScalar(1);
      if (u.carry || m.userData.load) {
        if (!m.userData.load) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.26, 0.26), mat(0xa07a48)); l.position.set(0, m.userData.top - 0.02, 0.05); m.add(l); m.userData.load = l; }
        m.userData.load.visible = !!u.carry && u.alive;
      }
      if (dead >= 0.5 && !(u.def.fly && m.userData.air > 0.01)) this.layBody(u, m); // a flier is laid out only once it is down
    });
    this.updateAir(alpha, t, dt, speed);
    // the hands aboard every ship and airship: fewer as she takes damage or loses crew
    const cl = this.crewList || (this.crewList = []);
    cl.length = 0;
    b.ships.forEach((sh, i) => { const m = this.shipModels[i]; if (m.userData.crewSlots) cl.push({ model: m, frac: 0.35 + 0.65 * sh.hp / Math.max(1, sh.maxHp), color: SIDE_COLORS[sh.side], def: sh.def, alive: sh.alive && !this.shipSunkAt.has(i) }); });
    b.airships.forEach((a, i) => { const am = this.airModels[i]; cl.push({ model: am.m, frac: a.crew / Math.max(1, a.def.crew), color: SIDE_COLORS[a.side], def: a.def, alive: a.alive && am.downAt === undefined }); });
    this.crews.update(cl, t);
    for (const tm of this.transitMarks || []) {
      const L = tm.L, x = L.px + (L.x - L.px) * alpha, z = L.py + (L.y - L.py) * alpha, car = tm.car;
      if (!L.live) {
        // the cable drops and the car with it; a balloon with nowhere to go settles where it is
        if (!tm.fell) { tm.fell = true; if (tm.line) tm.line.visible = false; if (L.kind === 'cable') this.tumbling.push({ c: { g: car, k: 3 }, v: new THREE.Vector3(0.3, 0, 0.2), w: new THREE.Vector3(1, 0.5, 2), wait: 0, rest: 0.4 }); }
        if (L.kind === 'balloon') car.position.y = Math.max(this.groundY(Math.round(L.x), Math.round(L.y)), car.position.y - dt * 1.5);
        if (L.kind === 'boat') { car.position.y -= dt * 0.4 * speed; car.rotation.z += dt * 0.15; if (car.position.y < -2.5) car.visible = false; } // she settles and goes down
        // a wrecked handcar lies off the rails on its side; a dead beast lies where it dropped
        if (L.kind === 'rail') tm.cars.forEach((c, ci) => { const want = (ci % 2 ? -1 : 1) * (tm.beasts ? Math.PI / 2 : 1.25); c.rotation.x += (want - c.rotation.x) * Math.min(1, dt * 4); if (tm.beasts) for (const lg of c.userData.legs) lg.piv.rotation.z = 0.5; });
        continue;
      }
      const moving = L.x !== L.px || L.y !== L.py;
      if (L.kind === 'boat') {
        car.visible = !L.idle;
        if (L.idle) continue;
        const pts = tm.pts, last = pts.length - 1, q = Math.max(0, Math.min(last, moving ? L.k - L.dir * (1 - alpha) : L.k));
        const f = Math.floor(q), r = q - f, a = pts[f], c = pts[Math.min(last, f + 1)];
        const bx = a[0] + (c[0] - a[0]) * r, bz = a[1] + (c[1] - a[1]) * r;
        car.position.set(bx, this.waveY(bx, bz) + 0.02, bz);
        const ahead = pts[Math.max(0, Math.min(last, Math.round(q + 2 * L.dir)))], behind = pts[Math.max(0, Math.min(last, Math.round(q - 2 * L.dir)))];
        if (ahead !== behind) {
          let d = Math.atan2(-(ahead[1] - behind[1]), ahead[0] - behind[0]) - car.rotation.y; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
          car.rotation.y += d * Math.min(1, dt * 3);
        }
        car.rotation.x = Math.sin(t * 1.2 + L.id) * 0.03;
        if (car.userData.wheel) car.userData.wheel.rotation.z -= moving ? dt * 3 * speed : 0;
        for (const o of car.userData.sweep || []) o.rotation.z = moving ? Math.sin(t * 3 * speed ** 0.5 + L.id) * 0.4 : 0;
        continue;
      }
      if (L.kind === 'rail') {
        // each car rides the curve by itself: its place is so far back along the line, its heading the line's there
        const pts = tm.pts, last = pts.length - 1;
        const at = (q, out) => { // a point at (fractional) index q, carried on straight past either end
          if (q <= 0) { out[0] = pts[0][0] + (pts[0][0] - pts[1][0]) * -q; out[1] = pts[0][1] + (pts[0][1] - pts[1][1]) * -q; return out; }
          if (q >= last) { out[0] = pts[last][0] + (pts[last][0] - pts[last - 1][0]) * (q - last); out[1] = pts[last][1] + (pts[last][1] - pts[last - 1][1]) * (q - last); return out; }
          const f = Math.floor(q), r = q - f; out[0] = pts[f][0] + (pts[f + 1][0] - pts[f][0]) * r; out[1] = pts[f][1] + (pts[f + 1][1] - pts[f][1]) * r; return out;
        };
        const sHead = (moving ? L.k - L.dir * (1 - alpha) : L.k) + (tm.beasts ? 0 : 0);
        const A = [0, 0], B = [0, 0], C = [0, 0];
        tm.cars.forEach((c, ci) => {
          // an engine keeps the outward end of its train and runs tender-first on the way home; beasts turn about and walk
          const q = tm.beasts ? sHead - L.dir * (tm.offs[ci] - tm.total / 2) : sHead + tm.total / 2 - tm.offs[ci];
          at(q, A); at(q + 0.7, B); at(q - 0.7, C);
          const gy = Math.max(0, this.groundY(Math.max(0, Math.min(b.W - 1, Math.floor(A[0]))), Math.max(0, Math.min(b.H - 1, Math.floor(A[1])))));
          c.position.set(A[0], gy + (tm.beasts ? 0.03 : 0.1), A[1]);
          let want = Math.atan2(-(B[1] - C[1]), B[0] - C[0]);
          if (tm.beasts && L.dir < 0) want += Math.PI;
          let d = want - c.rotation.y; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
          c.rotation.y += tm.beasts ? d * Math.min(1, dt * 5) : d;
          // the beasts fall one by one as the caravan is cut down
          const dead = tm.beasts && ci >= Math.ceil(L.hp / (L.maxHp / tm.cars.length));
          if (tm.beasts && dead) { c.rotation.x += (Math.PI / 2 - c.rotation.x) * Math.min(1, dt * 4); for (const lg of c.userData.legs) lg.piv.rotation.z = 0.5; return; }
          if (c.userData.beam) c.userData.beam.rotation.z = moving ? Math.sin(t * 6 * speed ** 0.5 + c.userData.phase) * 0.32 : 0.12;
          if (tm.beasts) {
            const sw = moving ? 0.5 : 0;
            for (const lg of c.userData.legs) lg.piv.rotation.z = Math.sin(t * 7 * speed ** 0.5 + lg.ph + ci) * sw;
            c.userData.body.position.y = moving ? Math.abs(Math.sin(t * 7 * speed ** 0.5 + ci)) * 0.04 : 0;
          } else if (moving && c.userData.stack) {
            tm.smoke -= dt;
            if (tm.smoke <= 0) { tm.smoke = 0.22; c.updateMatrixWorld(); this.stage.puff(c.userData.stack.clone().applyMatrix4(c.matrixWorld), c.userData.smoke ?? 0xd8d4cc, 0.35, 1.3); }
          }
        });
      } else {
        const pt = L.path[L.k], pp = L.path[Math.max(0, Math.min(L.path.length - 1, L.k - (moving ? L.dir : 0)))];
        // height along the leg: a cable sags, a balloon climbs away from the mast and comes down on the next
        const at = (q) => { const a = tm.tops[q[2]], c = tm.tops[q[2] + 1], f = q[3]; return a.y + (c.y - a.y) * f + (L.kind === 'cable' ? -Math.sin(f * Math.PI) * 0.35 : Math.sin(f * Math.PI) ** 0.6 * 7); };
        const y = at(pp) + (at(pt) - at(pp)) * alpha;
        if (L.kind === 'cable') { car.position.set(x, y, z); if (moving) car.rotation.y = Math.atan2(L.px - L.x, L.py - L.y) + Math.PI / 2; }
        else {
          car.position.set(x + Math.sin(t * 0.7 + L.id) * 0.12, y + Math.sin(t * 1.1 + L.id * 2) * 0.1, z);
          car.rotation.y += dt * 0.08; car.rotation.z = Math.sin(t * 0.6 + L.id) * 0.03;
          if (car.userData.fire) car.userData.fire.scale.setScalar(moving ? 0.8 + Math.sin(t * 11) * 0.3 : 0.4);
        }
      }
    }
    // trees lean with the same gusts that sweep the grass (groundcover.js windy), tops most of all
    if (this.swaying && this.swaying.length) for (const m of this.swaying) {
      const sw = m.userData.sway;
      if (!sw || m.userData.frac || (this.toppling && this.toppling.some((q) => q.m === m))) continue;
      const gust = Math.sin(m.position.x * 0.18 + m.position.z * 0.11 - t * 1.3) * 0.5 + 0.5;
      const a = (0.012 + 0.03 * gust) * sw.k + Math.sin(t * 2.3 + sw.ph * 9) * 0.006;
      m.rotation.z = -a; m.rotation.x = a * 0.35 * Math.sin(t * 0.7 + sw.ph);
    }
    // trees coming down: they pick up speed as they go, strike the ground, bounce a little, then lie there
    if (this.toppling && this.toppling.length) {
      const h = Math.min(0.05, dt) * Math.max(1, Math.min(3, speed));
      this.toppling = this.toppling.filter((q) => {
        if (q.done) return false;
        q.w += 3.2 * h; q.a += q.w * h;
        if (q.a >= Math.PI / 2 - 0.08) {
          q.a = Math.PI / 2 - 0.08; q.done = true;
          const tip = new THREE.Vector3(q.x + q.ax * q.h * 0.7, 0.3, q.z + q.az * q.h * 0.7);
          for (let k = 0; k < 3; k++) this.stage.puff(tip.clone().add(new THREE.Vector3((k - 1) * 0.5, 0, (k - 1) * 0.3)), 0x8a7a5a, 0.6, 1.2);
          this.fx?.splinters?.(tip, new THREE.Vector3(0, 1, 0), 10, 1, 0x4a6a2a);
        }
        // lean about the horizontal axis at right angles to the fall
        q.m.rotation.set(0, 0, 0);
        q.m.rotateOnWorldAxis(new THREE.Vector3(q.az, 0, -q.ax), q.a);
        return true;
      });
    }
    // masonry in the air
    if (this.tumbling.length) {
      const h = Math.min(0.05, dt) * Math.max(1, Math.min(3, speed));
      this.tumbling = this.tumbling.filter((q) => {
        if (q.wait > 0) { q.wait -= h; return true; }
        q.v.y -= 9.8 * h;
        q.c.g.position.addScaledVector(q.v, h);
        q.c.g.rotation.x += q.w.x * h; q.c.g.rotation.y += q.w.y * h; q.c.g.rotation.z += q.w.z * h;
        if (q.c.g.position.y <= q.rest) {
          q.c.g.position.y = q.rest;
          if (Math.abs(q.v.y) < 1.2) return false; // settled
          q.v.y *= -0.25; q.v.x *= 0.5; q.v.z *= 0.5; q.w.multiplyScalar(0.4);
          if (Math.random() < 0.3) { const wp = q.c.g.getWorldPosition(new THREE.Vector3()); this.stage.puff(wp, 0xb0a898, 0.3, 0.8); }
        }
        return true;
      });
    }
    // buildings on fire: flames along the roof, black smoke above, embers on the wind
    if (this.burning && this.burning.size && this.fx) {
      this.fireT = (this.fireT || 0) + dt;
      if (this.fireT > 0.12) {
        this.fireT = 0;
        for (const i of this.burning) {
          const s = b.structures[i], m = this.structModels[i];
          if (!s || s.destroyed || !m || !m.visible) { this.burning.delete(i); continue; }
          const top = Math.max(0.6, (m.userData.tall || 1) * 0.8), F = this.fx, PP = P;
          const x = s.x + Math.random() * s.w, z = s.y + Math.random() * s.h;
          F.emit(PP.FIRE, x, top * (0.45 + Math.random() * 0.5), z, 4, 0, 1, 0, 1.4, 1.6 + Math.min(1.6, s.w * 0.35));
          if (Math.random() < 0.5) F.emit(PP.BLACK, x, top + 0.3, z, 1, 0.3, 1, 0.1, 1.4, 1 + s.w * 0.15);
          if (Math.random() < 0.6) F.emit(PP.EMBER, x, top, z, 2, 0.5, 1, 0.2, 2.2, 1);
        }
      }
    }
    // wounded buildings and guns smoke
    if ((this.smokeT += dt) > 0.25) {
      this.smokeT = 0;
      for (let k = 0; k < 3; k++) {
        const i = Math.floor(Math.random() * this.structModels.length), m = this.structModels[i];
        if (!m || !m.userData.stage || m.userData.stage > 2 || !m.visible) continue;
        const s = b.structures[i];
        v.set(s.x + Math.random() * s.w, (m.userData.tall || 1) * (m.userData.stage === 2 ? 0.55 : 0.85), s.y + Math.random() * s.h);
        this.stage.puff(v.clone(), m.userData.stage === 2 && Math.random() < 0.4 ? 0xff7a28 : 0x3e3a36, 0.3 + m.userData.stage * 0.12, 1.6);
      }
    }
    b.crafts.forEach((c, i) => {
      const m = this.crafts[i] || (this.crafts[i] = this.craftModel(c));
      if (c.sunk) { m.position.y -= dt * 0.5 * speed; if (m.position.y < -2) m.visible = false; return; }
      const x = c.px + (c.x - c.px) * alpha, y = c.py + (c.y - c.py) * alpha;
      m.position.set(x + 0.5, c.landed ? -0.12 : this.waveY(x, y) - 0.05, y + 0.5);
      m.userData.gun.rotation.y = -c.aim - m.rotation.y; m.userData.gun.visible = c.crew > 0;
      m.userData.pips.forEach((p, k) => { p.visible = k < c.crew; });
      if (c.wrecked && !m.userData.wrecked) { m.userData.wrecked = true; m.traverse((o) => { if (o.isMesh && o.material.color) { o.material = o.material.clone(); o.material.color.multiplyScalar(0.4); } }); }
      m.rotation.z = c.landed ? 0 : Math.sin(t * 1.3 + i) * 0.04;
      if (!c.landed && (c.x !== c.px || c.y !== c.py)) { let d = -Math.atan2(c.y - c.py, c.x - c.px) - m.rotation.y; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; m.rotation.y += d * Math.min(1, dt * 4); }
      m.userData.ramp.rotation.z = c.landed ? -Math.min(1.4, (m.userData.rampT = (m.userData.rampT || 0) + dt * 2 * speed)) : 0;
      setBar(m.userData.bar, c.hp / c.maxHp);
      m.userData.bar.visible = !c.landed;
    });
  }

  // How a soldier falls depends on what killed him and from where.
  howDied(e) {
    const u = this.b.units[e.id], m = this.models[e.id];
    if (!m) return;
    const seed = (e.id * 2654435761) >>> 8;
    const pick = (seed % 100) / 100;
    const from = e.ax !== undefined ? Math.atan2(e.ay - u.y, e.ax - u.x) : u.face; // bearing to whatever struck him
    let rel = from - u.face; rel = Math.abs(Math.atan2(Math.sin(rel), Math.cos(rel)));
    let style, face = u.face, fling = null;
    if (e.blast) {
      style = 'blast'; face = from;
      const d = 0.9 + pick * 1.6;
      fling = { x: -Math.cos(from) * d, z: -Math.sin(from) * d, h: 0.5 + pick * 0.6 };
    } else if (m.userData.duel && m.userData.duel.kind === 'kill') { style = 'kneel'; face = from; }
    else if (e.style === 'fall' || e.style === 'poison') style = pick < 0.3 ? 'front' : pick < 0.55 ? 'kneel' : pick < 0.8 ? 'crumple' : 'clutch';
    else if (e.style === 'melee' || e.style === 'stomp') {
      if (rel > 2.0) style = pick < 0.7 ? 'front' : 'crumple'; // cut down from behind: pitches forward, or simply folds
      else if (rel > 0.9) style = pick < 0.65 ? 'side' : 'spin'; // taken in the flank: the blow may turn him round
      else { style = pick < 0.2 ? 'kneel' : pick < 0.36 ? 'crumple' : pick < 0.52 ? 'spin' : pick < 0.64 ? 'clutch' : 'back'; face = from; }
    } else { style = pick < 0.4 ? 'back' : pick < 0.58 ? 'side' : pick < 0.7 ? 'kneel' : pick < 0.86 ? 'clutch' : 'spin'; if (style !== 'side') face = from; } // shot or blasted by magic
    m.userData.death = { style, seed, face, fling, dur: 1.0 + pick * 0.5 };
    m.userData.duel = null;
  }

  // A fallen unit becomes one static mesh in its last pose; every body of that type shares the geometry.
  layBody(u, m) {
    m.userData.corpse = true;
    const dd = m.userData.death;
    const key = `${u.def.id}:${dd ? `${dd.style}:${dd.seed & 7}` : ''}`; // a few shared poses per kind of fall
    if (m.userData.lod && m.userData.rig?.v2) {
      if (!this.corpseGeo.has(key)) {
        setLod(m, 0); setLod(m, 2);
        let baked = bakePose(m, 2);
        // a pose that came out with broken numbers is not kept: the body simply stays as the model left it
        const pa = baked && baked.attributes.position.array;
        if (pa) for (let i = 0; i < pa.length; i++) if (pa[i] !== pa[i]) { console.info('corpse pose skipped (bad numbers):', key); baked.dispose(); baked = null; break; }
        this.corpseGeo.set(key, baked);
      }
      const geo = this.corpseGeo.get(key);
      if (geo) {
        const body = new THREE.Mesh(geo, sculptMaterial());
        body.receiveShadow = true;
        for (const c of [...m.children]) if (c !== m.userData.bar && c !== m.userData.disc) c.visible = false;
        m.add(body);
      }
    }
    m.updateMatrixWorld(true);
  }

  updateAir(alpha, t, dt, speed) {
    const b = this.b, v = new THREE.Vector3(), fx = this.fx, ga = (this._ga ||= new THREE.Vector3()), gb = (this._gb ||= new THREE.Vector3());
    b.airships.forEach((a, i) => {
      const am = this.airModels[i], m = am.m;
      const x = a.px + (a.x - a.px) * alpha, y = a.py + (a.y - a.py) * alpha;
      let dh = a.heading - a.ph; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      const ground = Math.max(0, this.groundY(Math.round(x), Math.round(y)));
      const lv0 = m.userData._dm?.lv || 0; // badly hit she cannot hold her height
      let alt = a.def.altitude + Math.sin(t * 0.9 + i * 2) * 0.12 - (lv0 >= 3 ? 0.9 : lv0 >= 2 ? 0.45 : 0);
      if (a.mode === 'rescue' || a.mode === 'ferry' || a.ladder > 0) alt -= 0.8;
      am.alt = am.alt === undefined ? alt : am.alt + (alt - am.alt) * Math.min(1, dt * 1.5);
      if (m.rotation.order !== 'YXZ') m.rotation.order = 'YXZ'; // a jolt rolls her about her own length
      if (am.side !== a.side) { am.side = a.side; m.userData.setSide?.(SIDE_COLORS[a.side]); am.mark.material.color.set(SIDE_COLORS[a.side]); }
      const beast = isSkyBeast(a, m);
      if (am.downAt !== undefined) {
        // she falls, tumbling and burning (a beast limp, its wings trailing), crashes, and lies where she fell
        am.bar.visible = am.crew.visible = am.ladder.visible = false; am.mark.visible = false;
        if (!m.userData._wk) fx.airWreck(m, a, { beast, color: SIDE_COLORS[a.side] });
        fx.airFall(m, fx.wallDt(m, t, speed));
        if (m.userData.skyAnim) { const A = m.userData.anim; if (A && beast) A.act = {}; animateSky(m, beast ? am.downAt : t); } // limp: no more actions
        return;
      }
      // her damage by level: the model shows it; she trails smoke and fire and sinks lower, a beast bleeds and labours
      const level = fx.damage(m, a.hp / Math.max(1, a.maxHp), !!(a.dot && a.dot.until > b.tick), beast);
      m.rotation.set(0, -(a.ph + dh * alpha), Math.sin(t * 0.7 + i) * 0.015 - (beast && level >= 2 ? 0.07 * (level - 1) : 0));
      m.position.set(x, ground * 0.3 + am.alt - (beast && level >= 2 ? 0.12 * Math.abs(Math.sin(t * 1.7 + i)) : 0), y);
      // a stoop on its mark: down, nose first, and up again
      if (am.dive) { const u = (fx.time - am.dive.t0) / am.dive.dur; if (u >= 1) am.dive = null; else { m.position.y -= 2.2 * Math.sin(u * Math.PI); m.rotation.z -= 0.45 * Math.sin(u * Math.PI * 2); } }
      fx.pose(m);
      am.mark.position.set(x, ground + 0.06, y);
      for (const p of m.userData.props || []) p.rotation.x = t * (a.crew > 0 ? 22 : 2);
      if (m.userData.skyAnim) animateSky(m, t);
      setBar(am.bar, a.hp / a.maxHp); setBar(am.crew, a.crew / a.def.crew);
      const down = a.ladder > 0 || ((a.mode === 'rescue' || a.mode === 'ferry') && Math.hypot((a.pick || a.drop || a).x - a.x, (a.pick || a.drop || a).y - a.y) < 3);
      am.ladder.visible = down; if (down) am.ladder.scale.y = Math.max(0.5, m.position.y - ground - 0.2) / (m.userData.airScale || AIR_SCALE);
      if (m.userData.lod) { const ratio = this.stage.camera.position.distanceTo(m.position) / 2.5; let lv = 0; while (lv < 5 && ratio > [14, 30, 60, 110, 200][lv]) lv++; setLod(m, lv); }
      // the worse the damage, the more she smokes: from the bag of a ship, blood dripping from a beast, whose wingbeat slows
      if (level) {
        const nk = fx.near(m.position), D = fx.dims(m, a);
        if (beast) {
          const A = m.userData.anim, slow = level >= 3 ? 0.62 : level >= 2 ? 0.78 : 1;
          if (A && A.speed !== undefined) { A.speed0 ??= A.speed; A.speed = A.speed0 * slow; }
          if (A && A.tk !== undefined) { A.tk0 ??= A.tk; A.tk = A.tk0 * slow; }
          if (level >= 2 && fx.rate(am, 'bl', (level >= 3 ? 10 : 5) * nk, dt)) { toWorld(m, (Math.random() - 0.5) * D.hx, D.deckY * 0.4, (Math.random() - 0.5) * D.hz, v); fx.emit(P.SPRAY, v.x, v.y, v.z, 1, 0, -0.5, 0, 0.5, 0.45, 0xc0302a, 0x6a1410); }
        } else {
          const env = m.userData.anchors?.envelope;
          toWorld(m, (Math.random() - 0.5) * D.hx * 1.2, env ? env[1] : D.top * 0.7, (Math.random() - 0.5) * D.hz, v);
          if (fx.rate(am, 'sm', (level >= 2 ? 6 : 1.4) * nk, dt)) fx.emit(level >= 2 ? P.BLACK : P.SMOKE, v.x, v.y, v.z, 1, 0, 1, 0, 0.5, level >= 2 ? 1.1 : 0.7);
          if (level >= 2 && fx.rate(am, 'fl', (level >= 3 ? 14 : 5) * nk, dt)) fx.emit(P.FIRE, v.x, v.y, v.z, 1, 0, 1, 0, 0.6, 1.1);
        }
      }
      // grapnel lines thrown across to the ship she has grappled, hauled taut
      const o = a.grapple >= 0 ? b.airships[a.grapple] : null;
      if (o && o.alive && a.alive && this.airModels[a.grapple]?.downAt === undefined) {
        const mo = this.airModels[a.grapple].m, Da = fx.dims(m, a), Do = fx.dims(mo, o), age = fx.time - (am.grabAt ?? -9);
        for (let k = 0; k < 3; k++) {
          const u = -0.5 + k * 0.5, th = Math.min(1, Math.max(0, (age - k * 0.12) / 0.5));
          if (th <= 0) continue;
          fx.railToward(m, Da, mo.position, u, ga); toWorld(m, ga.x, ga.y, ga.z, ga);
          fx.railToward(mo, Do, m.position, u * 0.8, gb); toWorld(mo, gb.x, gb.y, gb.z, gb);
          if (th < 1) { gb.lerpVectors(ga, gb, th); gb.y += Math.sin(th * Math.PI) * 0.9; }
          fx.lay(fx.rope(`ag${k}:${i}`, 'rope', 7), ga, gb, th < 1 ? 0.3 : 0.12 + Math.sin(t * 2 + k) * 0.03, 0xc8b48a, 0.025);
        }
      }
      // a beast whose riders are gone fights on in a red fury
      if (am.wild && a.alive && Math.random() < dt * 8 * fx.near(m.position)) { const D = fx.dims(m, a), mo2 = D.mouth; if (mo2) toWorld(m, mo2[0], mo2[1], mo2[2], ga); else ga.copy(m.position); fx.emit(P.EMBER, ga.x, ga.y, ga.z, 2, 0, 1, 0, 1, 1.4, 0xff5030, 0x801010); }
    });
    // drop pods on their way down, then standing where they landed
    this.falling = this.falling.filter((f) => {
      const k = Math.min(1, (t - f.t0) / f.dur);
      f.obj.position.lerpVectors(f.from, f.to, k * k);
      f.obj.rotation.y = k * 2;
      return true;
    });
    this.airFx?.update(dt);
    this.ambient?.update(t, this.stage.renderer.domElement.height * 0.9);
    if (this.weatherNow && this.stage.controls) { const tg = this.stage.controls.target; this.weatherNow.update(t, tg, this.stage.renderer.domElement.height * 0.9, this.stage.camera.position.distanceTo(tg)); }
    fx.update(dt);
    this.spells?.update(dt);
  }

  // ---- editor helpers ----
  pickTile(clientX, clientY) {
    const r = this.stage.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(ndc, this.stage.camera);
    const p = new THREE.Vector3();
    if (!this.ray.ray.intersectPlane(this.ground, p)) return null;
    return { x: Math.floor(p.x), y: Math.floor(p.z) };
  }

  showGhost(tool, tile, rot) {
    if (this.ghost) { this.root.remove(this.ghost); this.ghost = null; }
    if (!tool || !tile) return;
    let w = 1, h = 1, color = 0xffffff;
    if (tool.kind === 'structure') ({ w, h } = structureFootprint({ type: tool.id, rot }));
    if (tool.kind === 'erase' || tool.kind === 'delUnit') color = 0xff4040;
    if (tool.kind === 'move') color = tool.held ? 0x60e080 : 0xf0d060;
    if (tool.kind === 'craft') color = SIDE_COLORS[tool.side];
    if (tool.kind === 'unit') color = SIDE_COLORS[tool.side];
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, h), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45, depthTest: false }));
    m.position.set(tile.x + w / 2, 0.08, tile.y + h / 2);
    m.renderOrder = 20;
    if ((tool.kind === 'unit' || tool.kind === 'move' || tool.kind === 'delUnit') && tool.brush > 1) { const r = Math.ceil(Math.sqrt(tool.brush)); m.scale.set(r, 1, r); }
    this.ghost = m;
    this.root.add(m);
  }
}

// What the open country holds besides its trees, by climate: [piece, how many per thousand tiles of land, where, scale range]
//   where: open ground, sand, the shallows beside land, cliff tiles, or in the air over open ground
const LAND_SCENERY = {
  temperate: [['mossBoulders', 2, 'open', [0.8, 1.4]], ['rockPool', 0.35, 'cliff', [0.9, 1.2]], ['wildflowers', 5, 'open', [0.9, 1.4]], ['deer', 0.6, 'open', [1, 1.2]], ['sheepFlock', 0.4, 'open', [1, 1.1]], ['haystacks', 0.4, 'open', [1, 1.1]], ['stoneWall', 0.8, 'open', [1, 1]], ['gullFlock', 0.4, 'air', [1, 1.3]],
    ['rowboat', 0.6, 'sand', [1, 1.1]], ['fishingHut', 0.3, 'sand', [1, 1]], ['oak', 2, 'cliff', [0.8, 1.2]], ['pineStand', 2, 'cliff', [0.8, 1.2]], ['reedBed', 2.5, 'shallow', [0.9, 1.2]], ['lilyPatch', 1.5, 'shallow', [1, 1.4]], ['heronGroup', 0.4, 'shallow', [1, 1.2]]],
  snow: [['frostRocks', 2, 'open', [0.8, 1.5]], ['frostRocks', 1.5, 'cliff', [1, 1.7]], ['penguinGroup', 1.4, 'sand', [1.3, 1.7]], ['floe', 7, 'shallow', [0.7, 1.3]], ['pineStand', 2.5, 'cliff', [0.8, 1.2]], ['deer', 0.5, 'open', [1, 1.2]], ['deadTree', 0.8, 'open', [0.8, 1.1]], ['gullFlock', 0.3, 'air', [1, 1.3]]],
  desert: [['sandRocks', 2.5, 'open', [0.8, 1.6]], ['sandRocks', 1.5, 'cliff', [1, 1.8]], ['saguaro', 3, 'open', [0.8, 1.3]], ['dune', 1.2, 'open', [0.8, 1.2]], ['ruinColumns', 0.25, 'open', [0.9, 1.1]], ['rockArch', 0.5, 'cliff', [0.9, 1.3]], ['camelGroup', 0.3, 'open', [1, 1.1]], ['vultureFlock', 0.5, 'air', [1, 1.3]],
    ['scorpion', 1.2, 'open', [1, 1.6]], ['lizard', 1.2, 'open', [1, 1.5]], ['wreck', 0.3, 'sand', [0.9, 1.1]], ['datePalm', 2, 'sand', [0.8, 1.2]], ['oasisPool', 0.12, 'open', [1, 1.3]], ['reedBed', 1.5, 'shallow', [0.9, 1.2]]],
  swamp: [['rockPool', 0.2, 'cliff', [0.9, 1.1]], ['mossBoulders', 1.5, 'open', [0.8, 1.3]], ['reedBed', 5, 'sand', [0.9, 1.3]], ['reedBed', 4, 'shallow', [0.9, 1.3]], ['cypress', 3.5, 'shallow', [0.8, 1.2]], ['deadTree', 1.5, 'open', [0.8, 1.2]], ['heronGroup', 0.8, 'shallow', [1, 1.3]], ['alligator', 0.9, 'shallow', [1, 1.3]],
    ['lilyPatch', 3, 'shallow', [1, 1.5]], ['fireflies', 0.3, 'open', [1, 1.4]], ['bogMound', 1, 'open', [0.9, 1.3]], ['giantToad', 1, 'open', [1, 1.5]], ['punt', 0.3, 'shallow', [1, 1.1]]],
  volcanic: [['basaltRocks', 2.5, 'open', [0.8, 1.6]], ['basaltRocks', 1.5, 'cliff', [1, 1.8]], ['charredTree', 2.5, 'open', [0.8, 1.2]], ['obsidianSpire', 1.2, 'open', [0.8, 1.3]], ['basaltColumns', 2, 'cliff', [0.9, 1.4]], ['basaltColumns', 0.6, 'open', [0.8, 1.1]], ['smokeVent', 0.8, 'open', [1, 1.4]], ['ashDune', 1, 'open', [0.9, 1.3]],
    ['fireLizard', 1.2, 'open', [1, 1.6]], ['emberBats', 0.5, 'air', [1, 1.3]]],
  jungle: [['mossBoulders', 2.5, 'open', [0.8, 1.5]], ['rockPool', 0.8, 'cliff', [0.9, 1.3]], ['rockPool', 0.2, 'open', [0.9, 1.2]], ['coconutPalm', 3.5, 'sand', [0.8, 1.2]], ['bananaTree', 1.5, 'open', [0.9, 1.2]], ['bambooThicket', 1.5, 'cliff', [0.9, 1.2]], ['fernClump', 5, 'open', [0.9, 1.5]], ['elephantEar', 3, 'open', [0.9, 1.4]], ['bromeliad', 3, 'open', [1, 1.5]],
    ['mossLog', 1, 'open', [0.9, 1.2]], ['mangrove', 3.5, 'shallow', [0.8, 1.2]], ['crocodile', 0.9, 'shallow', [1, 1.3]], ['macaw', 1, 'open', [1.4, 2]], ['monkey', 0.8, 'open', [1.3, 1.8]], ['treeFrog', 0.8, 'open', [1.4, 2]],
    ['dartFrog', 0.8, 'open', [1.5, 2.2]], ['treeSnake', 0.5, 'open', [1, 1.3]], ['giantSpider', 0.4, 'open', [1, 1.4]], ['boar', 0.5, 'open', [1, 1.3]], ['lilyPatch', 1.5, 'shallow', [1, 1.4]]],
};
function hashRelief(h, c) { let v = 0; for (let i = 0; i < h.length; i += 5) v = (v * 31 + Math.round(h[i] * 50) + (c[i] ? 7 : 0)) | 0; return v; }
function hashTerrain(t) { let h = 0; for (let i = 0; i < t.length; i += 7) h = (h * 31 + t[i]) | 0; return h; }

/** a great flying beast rather than an airship */
function isSkyBeast(a, m) { return !!(a.def.beast || a.def.sky?.kind === 'beast' || m?.userData.beast || m?.userData.anim?.rigMode); }

const AIR_SCALE = 1.5; // airships are drawn half again as big as their footprint so their crews show
