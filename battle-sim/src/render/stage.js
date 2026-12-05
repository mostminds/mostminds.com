// Shared Three.js stage: renderer, camera, controls, lights and pooled FX.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { skyTexture } from './textures.js';
import { setDetail } from './rigkit.js';

// pixel density and shadow resolution per quality level
const QUALITY = { low: { px: 1, shadow: 0, detail: 'low' }, medium: { px: 1.5, shadow: 2048, detail: 'medium' }, high: { px: 2, shadow: 4096, detail: 'high' }, ultra: { px: 3, shadow: 4096, detail: 'ultra' } };

export class Stage {
  constructor(container) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.appendChild(this.renderer.domElement);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9fb8c8);
    this.skyColor = null;
    this.scene.fog = new THREE.Fog(0x9fb8c8, 80, 220);
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 600);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.09; // a flick of the finger glides on a little
    this.controls.maxPolarAngle = Math.PI * 0.47;
    this.controls.screenSpacePanning = false;
    // touch: one finger scrolls the map across the ground, two fingers pinch to zoom and twist to turn
    this.controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
    this.controls.zoomToCursor = true; // pinch and wheel zoom towards the fingers / pointer, not the middle
    this.bounds = null;
    const hemi = new THREE.HemisphereLight(0xe6eeff, 0x7a6040, 0.4);
    const sun = new THREE.DirectionalLight(0xffe8c4, 3.4);
    sun.castShadow = true;
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3;
    const fill = new THREE.DirectionalLight(0xbcd0ff, 0.5);
    fill.position.set(-1, 0.6, -0.8);
    this.sun = sun; this.hemi = hemi; this.fill = fill;
    this.scene.add(hemi, sun, sun.target, fill);
    this.setQuality('auto');
    this.buildEnvironment();
    this.fx = [];
    this.splatTex = new Map();
    window.addEventListener('resize', () => this.resize());
    this.resize();
  }
  setQuality(q) {
    if (q === 'auto' || !QUALITY[q]) q = window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth < 820 ? 'medium' : 'high';
    const changed = this.quality && this.quality !== q;
    this.quality = q;
    const cfg = QUALITY[q];
    setDetail(cfg.detail);
    if (changed) this.onDetailChange?.();
    this.renderer.setPixelRatio(Math.min(cfg.px, window.devicePixelRatio || 1));
    this.sun.castShadow = cfg.shadow > 0;
    if (cfg.shadow && this.sun.shadow.mapSize.x !== cfg.shadow) {
      this.sun.shadow.mapSize.set(cfg.shadow, cfg.shadow);
      this.sun.shadow.map?.dispose(); this.sun.shadow.map = null;
    }
    this.resize?.();
  }
  // Image-based light so metal has something to reflect: a sky dome, a ground and a bright sun patch
  buildEnvironment() {
    const env = new THREE.Scene();
    const sky = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.MeshBasicMaterial({ map: skyTexture(0xa9c4dc), side: THREE.BackSide }));
    const ground = new THREE.Mesh(new THREE.CircleGeometry(50, 24), new THREE.MeshBasicMaterial({ color: 0x6a6450 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -2;
    const sun = new THREE.Mesh(new THREE.SphereGeometry(6, 16, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(14, 13, 11) }));
    sun.position.set(-18, 34, 20);
    env.add(sky, ground, sun);
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pm.fromScene(env, 0.03).texture;
    pm.dispose();
  }
  /** the light of the place: null for daylight, 'gothic' for a green-lit night under fog */
  setMood(mood) {
    if (this.mood === mood) return;
    this.mood = mood;
    this.applyLight();
  }
  /** time of day ('day' | 'dusk' | 'night') and whether it is raining or snowing; the gothic mood keeps its own light */
  setTime(tod, wet) {
    if (this.tod === tod && this.wet === !!wet) return;
    this.tod = tod; this.wet = !!wet;
    this.applyLight();
  }
  applyLight() {
    const mood = this.mood, g = mood === 'gothic';
    if (!g && this.tod && this.tod !== 'day' || !g && this.wet) { this.timeLight(); return; }
    this.timed = false;
    this.renderer.toneMappingExposure = 1.05;
    if (this.skyColor !== undefined && this.shownSky !== this.skyColor) { this.shownSky = this.skyColor; this.scene.background = skyTexture(this.skyColor); }
    if (this.sunBase) this.sun.position.copy(this.sunBase);
    this.sun.color.set(g ? 0x8fe8c0 : 0xffe8c4); this.sun.intensity = g ? 1.5 : 3.4;
    this.hemi.color.set(g ? 0x3a8a6a : 0xe6eeff); this.hemi.groundColor.set(g ? 0x06120c : 0x7a6040); this.hemi.intensity = g ? 0.55 : 0.4;
    this.fill.color.set(g ? 0x2a6a8a : 0xbcd0ff); this.fill.intensity = g ? 0.35 : 0.5;
    if (this.skyColor !== undefined) this.scene.fog.color.set(this.skyColor).lerp(new THREE.Color(g ? 0x2aa878 : 0xffffff), g ? 0.25 : 0.2);
    if (this.bounds) { const s = Math.max(this.bounds.w, this.bounds.h); this.scene.fog.near = s * (g ? 0.35 : 1.2); this.scene.fog.far = s * (g ? 2.0 : 3.5); }
  }
  setSky(color) {
    if (this.skyColor === color) return;
    this.skyColor = color;
    this.applyLight();
  }
  // dusk: a low orange sun under a rose sky; night: a pale blue moon over a deep blue sky; rain or snow greys and
  // dims either, and pulls the fog in
  timeLight() {
    this.timed = true;
    const P = {
      day: { sun: 0xffe8c4, si: 3.4, hemi: 0xe6eeff, hg: 0x7a6040, hi: 0.4, fill: 0xbcd0ff, fi: 0.5, sky: null, k: 0, up: 1 },
      dusk: { sun: 0xff9050, si: 2.4, hemi: 0xd0a0b0, hg: 0x5a4030, hi: 0.42, fill: 0x8a80c8, fi: 0.45, sky: 0xe89870, k: 0.6, up: 0.3 },
      night: { sun: 0x9ab4ff, si: 0.8, hemi: 0x4a5a8a, hg: 0x1a1a28, hi: 0.4, fill: 0x5a70b0, fi: 0.3, sky: 0x0e1830, k: 0.88, up: 0.8 },
    }[this.tod || 'day'] || {};
    const wet = this.wet ? 0.55 : 1;
    // the image-based fill from the sky dome lights everything, so the dark comes from the exposure
    this.renderer.toneMappingExposure = { day: 1.05, dusk: 0.88, night: 0.5 }[this.tod || 'day'] * (this.wet ? 0.9 : 1);
    this.sun.color.set(P.sun); this.sun.intensity = P.si * wet;
    this.hemi.color.set(P.hemi); this.hemi.groundColor.set(P.hg); this.hemi.intensity = P.hi * (this.wet ? 1.15 : 1);
    this.fill.color.set(P.fill); this.fill.intensity = P.fi;
    if (this.sunBase) { const t = this.sun.target.position; this.sun.position.set(t.x + (this.sunBase.x - t.x) * 1.4, this.sunBase.y * P.up, t.z + (this.sunBase.z - t.z) * 1.4); }
    const sky = new THREE.Color(this.skyColor ?? 0x9fb8c8);
    if (P.sky) sky.lerp(new THREE.Color(P.sky), P.k);
    if (this.wet) sky.lerp(new THREE.Color(this.tod === 'night' ? 0x1a2028 : 0x8a9098), 0.45);
    const hex = sky.getHex();
    if (this.shownSky !== hex) { this.shownSky = hex; this.scene.background = skyTexture(hex); }
    this.scene.fog.color.copy(sky).lerp(new THREE.Color(0xffffff), this.tod === 'night' ? 0.03 : 0.15);
    if (this.bounds) { const s = Math.max(this.bounds.w, this.bounds.h); this.scene.fog.near = s * (this.wet ? 0.5 : this.tod === 'night' ? 0.8 : 1.2); this.scene.fog.far = s * (this.wet ? 2.2 : 3.2); }
  }
  setBounds(w, h) {
    const s = Math.max(w, h);
    const cam = this.sun.shadow.camera;
    cam.left = -s * 0.75; cam.right = s * 0.75; cam.top = s * 0.75; cam.bottom = -s * 0.75; cam.far = s * 4;
    cam.updateProjectionMatrix();
    this.sun.position.set(w / 2 - s * 0.4, s * 1.2, h / 2 + s * 0.5);
    this.sun.target.position.set(w / 2, 0, h / 2);
    this.sunBase = this.sun.position.clone();
    this.controls.target.set(w / 2, 0, h / 2);
    this.camera.position.set(w * 0.3, s * 0.42, h / 2 + s * 0.62);
    this.controls.maxDistance = s * 2.2;
    this.controls.minDistance = 3;
    this.bounds = { w, h };
    const g = this.mood === 'gothic';
    this.scene.fog.near = s * (g ? 0.35 : 1.2); this.scene.fog.far = s * (g ? 2.0 : 3.5);
    if (this.timed) this.timeLight();
  }
  resize() {
    const w = this.container.clientWidth || 1, h = this.container.clientHeight || 1;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
  clear(group) { while (group.children.length) group.remove(group.children[0]); }
  /** empty a group of models for good: their own geometry is freed; geometry shared through a template cache is kept */
  clearAndFree(group) { const old = [...group.children]; this.clear(group); for (const o of old) disposeDeep(o, { shared: false, materials: false }); }

  // ---- hitsplats: damage numbers in a coloured badge ----
  splat(pos, dmg, kind = 'hit') {
    const key = `${kind}:${dmg}`;
    let tex = this.splatTex.get(key);
    if (!tex) {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const x = c.getContext('2d');
      x.scale(2, 2);
      x.fillStyle = kind === 'heal' ? '#2f8f3a' : kind === 'poison' ? '#3a7a2a' : dmg > 0 ? '#b3261e' : '#2f5aa8';
      x.beginPath(); x.arc(32, 32, 26, 0, Math.PI * 2); x.fill();
      x.lineWidth = 4; x.strokeStyle = 'rgba(0,0,0,.55)'; x.stroke();
      x.fillStyle = '#fff'; x.font = 'bold 30px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(String(dmg), 32, 34);
      tex = new THREE.CanvasTexture(c); this.splatTex.set(key, tex);
    }
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    s.position.copy(pos);
    s.scale.setScalar(0.55);
    s.renderOrder = 10;
    this.scene.add(s);
    this.fx.push({ obj: s, t: 0, life: 1.0, update: (f, dt) => { f.obj.position.y += dt * 0.4; f.obj.material.opacity = 1 - Math.max(0, f.t - 0.6) / 0.4; } });
  }

  projectile(from, to, kind, duration, arc = 0.6) {
    const colors = { fire: 0xff7a1a, ice: 0x9fe0ff, shadow: 0x6a3aa0, poison: 0x6ad040, holy: 0xfff0a0, magic: 0x8ab4ff };
    let obj;
    if (kind === 'arrow' || kind === 'bolt' || kind === 'ranged' || kind === 'harpoon') {
      obj = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.5, 3), new THREE.MeshBasicMaterial({ color: 0x3a2a1a }));
      obj.geometry.rotateX(Math.PI / 2);
    } else if (kind === 'rock' || kind === 'cannon' || kind === 'musket' || kind === 'shell' || kind === 'heavy' || kind === 'mortar' || kind === 'swivel') {
      const r = kind === 'musket' || kind === 'swivel' ? 0.06 : kind === 'shell' || kind === 'mortar' ? 0.2 : kind === 'heavy' ? 0.22 : 0.14;
      obj = new THREE.Mesh(new THREE.SphereGeometry(r, 6, 4), new THREE.MeshBasicMaterial({ color: kind === 'mortar' ? 0x3a2a1a : 0x222222 }));
    } else if (kind === 'chain') {
      // two balls on a length of chain, tumbling end over end
      obj = new THREE.Group();
      const bm = new THREE.MeshBasicMaterial({ color: 0x222222 });
      for (const s of [-1, 1]) { const b0 = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 4), bm); b0.position.x = s * 0.3; obj.add(b0); }
      obj.add(new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.025, 0.025), bm));
      obj.userData.spin = true;
    } else if (kind === 'flak') {
      obj = new THREE.Mesh(new THREE.SphereGeometry(0.07, 5, 3), new THREE.MeshBasicMaterial({ color: 0xffd060 }));
    } else if (kind === 'depth') {
      obj = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.32, 8), new THREE.MeshBasicMaterial({ color: 0x3a2a1a }));
    } else {
      obj = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 0), new THREE.MeshBasicMaterial({ color: colors[kind] || colors.magic }));
    }
    this.scene.add(obj);
    const a = from.clone(), b = to.clone();
    const prev = new THREE.Vector3();
    this.fx.push({
      obj, t: 0, life: Math.max(0.15, duration),
      update: (f) => {
        const k = Math.min(1, f.t / f.life);
        prev.copy(f.obj.position);
        f.obj.position.lerpVectors(a, b, k);
        f.obj.position.y += Math.sin(k * Math.PI) * arc * a.distanceTo(b) * 0.15;
        if (k > 0.02) f.obj.lookAt(prev.lerp(f.obj.position, 2));
        else f.obj.lookAt(b);
        if (f.obj.userData.spin) f.obj.rotateY(k * 40);
      },
    });
  }

  ring(pos, radius, color, life = 0.6) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.3, 24), new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2; m.position.copy(pos); m.position.y += 0.05;
    this.scene.add(m);
    this.fx.push({ obj: m, t: 0, life, update: (f) => { const k = f.t / f.life; f.obj.scale.setScalar(1 + k * radius * 3.5); f.obj.material.opacity = 1 - k; } });
  }

  puff(pos, color = 0xdddddd, size = 0.5, life = 1) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(size, 6, 4), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8 }));
    m.position.copy(pos);
    this.scene.add(m);
    this.fx.push({ obj: m, t: 0, life, update: (f, dt) => { const k = f.t / f.life; f.obj.scale.setScalar(1 + k * 1.5); f.obj.position.y += dt * 0.6; f.obj.material.opacity = 0.8 * (1 - k); } });
  }

  updateFx(dt) {
    for (const f of this.fx) { f.t += dt; f.update(f, dt); }
    const dead = this.fx.filter((f) => f.t >= f.life);
    for (const f of dead) { this.scene.remove(f.obj); f.obj.geometry?.dispose?.(); if (f.obj.material && !f.obj.material.map) f.obj.material.dispose(); }
    this.fx = this.fx.filter((f) => f.t < f.life);
  }
  clearFx() { for (const f of this.fx) this.scene.remove(f.obj); this.fx = []; }
  render() {
    this.controls.update();
    // keep the view over the battlefield: scrolling stops a little past the edge of the map
    const B = this.bounds, t = this.controls.target;
    if (B) {
      const m = 4, x = Math.max(-m, Math.min(B.w + m, t.x)), z = Math.max(-m, Math.min(B.h + m, t.z));
      if (x !== t.x || z !== t.z) { this.camera.position.x += x - t.x; this.camera.position.z += z - t.z; t.x = x; t.z = z; }
    }
    this.renderer.render(this.scene, this.camera);
  }
  /** glide the view to look at a ground point, closing in by `zoom` (0..1) */
  focusOn(x, z, zoom = 0.45) {
    const t = this.controls.target, c = this.camera.position;
    const off = c.clone().sub(t), from = t.clone(), fromOff = off.clone();
    const toOff = off.multiplyScalar(1 - zoom); if (toOff.length() < this.controls.minDistance + 1) toOff.setLength(this.controls.minDistance + 1);
    const to = new THREE.Vector3(x, t.y, z), t0 = performance.now(), dur = 380;
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / dur), e = k * k * (3 - 2 * k);
      t.lerpVectors(from, to, e); c.copy(t).add(fromOff.clone().lerp(toOff, e));
      if (k < 1) requestAnimationFrame(step);
    };
    step();
  }
}

// Health bar: two sprites (background + fill) in a group
const barBg = new THREE.SpriteMaterial({ color: 0x5a0d0d, depthTest: false });
const barMats = new Map();
export function makeBar(color) {
  if (!barMats.has(color)) barMats.set(color, new THREE.SpriteMaterial({ color, depthTest: false }));
  const g = new THREE.Group();
  const bg = new THREE.Sprite(barBg), fg = new THREE.Sprite(barMats.get(color));
  bg.center.set(0, 0.5); fg.center.set(0, 0.5);
  bg.scale.set(0.7, 0.08, 1); fg.scale.set(0.7, 0.08, 1);
  bg.position.x = -0.35; fg.position.x = -0.35;
  bg.renderOrder = 8; fg.renderOrder = 9;
  g.add(bg, fg);
  g.userData.fg = fg; g.userData.w = 0.7;
  return g;
}
export function setBar(bar, ratio, width) {
  const w = width || bar.userData.w;
  bar.children[0].scale.x = w; bar.children[0].position.x = -w / 2;
  bar.userData.fg.scale.x = Math.max(0.001, w * ratio); bar.userData.fg.position.x = -w / 2;
}

// Frees the GPU buffers (and texture uploads) behind an object that has left the scene for good. Geometry and
// textures that other live objects share are safe to free too: three.js uploads them again the next time they are
// drawn. Without this, each new battle's terrain, buildings and scenery stayed in video memory after the battle
// was gone, and phones ran out after a few Generates.
const TEX_KEYS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap', 'displacementMap', 'lightMap', 'envMap'];
// With { shared: false } geometry marked userData.shared (template and cache geometry, still wanted) is left alone;
// with { materials: false } materials are left alone (they are mostly shared, and freeing one costs a shader rebuild).
export function disposeDeep(obj, { shared = true, materials = true } = {}) {
  if (!obj) return;
  const seen = new Set();
  obj.traverse((o) => {
    if (o.geometry && !seen.has(o.geometry) && (shared || !o.geometry.userData.shared)) { seen.add(o.geometry); o.geometry.dispose(); }
    if (!materials) return;
    for (const m of [o.material].flat()) {
      if (!m || seen.has(m)) continue;
      seen.add(m);
      for (const k of TEX_KEYS) if (m[k] && m[k].isTexture && !seen.has(m[k])) { seen.add(m[k]); m[k].dispose(); }
      m.dispose();
    }
  });
}
