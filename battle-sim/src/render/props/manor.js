// Morgrain Manor's own pieces (src/data/manor.js MANOR_STRUCTURES): hedges, balustrades, iron fences, galleries,
// the solid tiers that make its upper floors, the piers over its tanks, glass domes, and the furniture.
//
//   structures[def.model](def, w, h, place) -> Object3D centred on its footprint, resting on y = 0
//
// Each piece is one merged, vertex-coloured mesh (glass is a second, transparent one). Geometry is built once per
// kind and size, so repeated pieces share it and the land view can draw them as instances.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const LEVEL_H = 0.8; // as in models.js
const MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.05 });
const GLASS = new THREE.MeshStandardMaterial({ color: 0xa8dce4, transparent: true, opacity: 0.22, roughness: 0.15, metalness: 0.1, side: THREE.DoubleSide, depthWrite: false });
const cache = new Map();

function hash(a, b = 0, c = 0) {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const tmp = new THREE.Color();
function paint(g, hex, k = 1) {
  tmp.setHex(hex).multiplyScalar(k);
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = tmp.r; a[i * 3 + 1] = tmp.g; a[i * 3 + 2] = tmp.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
/** a list of parts that becomes one mesh */
class Kit {
  constructor() { this.parts = []; }
  box(w, h, d, x, y, z, hex, k = 1) { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y + h / 2, z); this.parts.push(paint(g, hex, k)); return this; }
  cyl(r0, r1, h, x, y, z, hex, k = 1, seg = 10) { const g = new THREE.CylinderGeometry(r0, r1, h, seg); g.translate(x, y + h / 2, z); this.parts.push(paint(g, hex, k)); return this; }
  ball(r, x, y, z, hex, k = 1) { const g = new THREE.SphereGeometry(r, 10, 8); g.translate(x, y, z); this.parts.push(paint(g, hex, k)); return this; }
  ring(r, tube, x, y, z, rx, rz, hex, k = 1) { const g = new THREE.TorusGeometry(r, tube, 6, 24); g.rotateX(rx); g.rotateZ(rz); g.translate(x, y, z); this.parts.push(paint(g, hex, k)); return this; }
  add(g, hex, k = 1) { this.parts.push(paint(g, hex, k)); return this; }
  geo() { const g = mergeGeometries(this.parts.map((p) => (p.index ? p.toNonIndexed() : p)), false); for (const p of this.parts) p.dispose(); return g; }
}
const GLOW = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
/** build (or fetch) the geometry for a key, and wrap it in a group. make(kit, glowKit): what goes in the glow kit
 *  is drawn unlit (eyes, flames, the fire of a gate). */
function piece(key, make, glass = null) {
  let c = cache.get(key);
  if (!c) {
    const k = new Kit(), kg = new Kit();
    make(k, kg);
    c = { geo: k.geo(), glow: kg.parts.length ? kg.geo() : null, glass: glass ? glass() : null }; cache.set(key, c);
  }
  const g = new THREE.Group();
  g.add(new THREE.Mesh(c.geo, MAT));
  if (c.glow) { const m = new THREE.Mesh(c.glow, GLOW); Object.defineProperty(m, 'castShadow', { get: () => false, set() {} }); g.add(m); }
  if (c.glass) {
    const m = new THREE.Mesh(c.glass, GLASS);
    Object.defineProperty(m, 'castShadow', { get: () => false, set() {} }); // glass throws no shadow
    m.renderOrder = 3;
    g.add(m);
    g.userData.noInstance = true;
  }
  return g;
}

const STONE = 0x4a4850, WOOD = 0x2a1c14, IRON = 0x16161a, BRASS = 0x8a6a2a, LEAF = 0x16301a, MARBLE = 0x8a8890, BONE = 0xd8d0b8, BLOOD = 0x5a0a1a, EYE = 0xd8ff3a, FLAME = 0xffb040, HELL = 0xff2a4a;
const BOOKS = [0x7a2a2a, 0x2a4a7a, 0x3a6a3a, 0x8a6a2a, 0x5a2a6a, 0x2a2a2a];

function bookcase(k, w, h, hex) {
  const long = Math.max(w, h), alongX = w >= h, T = 0.5, Hh = 1.5;
  const bx = (a, b, c, x, y, z, col, kk) => (alongX ? k.box(a, b, c, x, y, z, col, kk) : k.box(c, b, a, z, y, x, col, kk));
  bx(long - 0.1, Hh, T, 0, 0, 0, hex, 0.8);
  for (let s = 0; s < 3; s++) for (let i = 0; i < Math.round(long * 5); i++) {
    const u = -long / 2 + 0.12 + (i + 0.5) * ((long - 0.24) / Math.round(long * 5));
    const hh = 0.26 + 0.1 * hash(i, s, long * 7);
    bx((long - 0.24) / Math.round(long * 5) * 0.86, hh, T + 0.04, u, 0.14 + s * 0.44, 0, BOOKS[Math.floor(hash(i, s, 3) * BOOKS.length)], 0.9);
  }
  bx(long, 0.08, T + 0.1, 0, Hh, 0, hex, 1.1);
  return k;
}

function tierGeo(k, def, w, h) {
  const top = (def.level || 1) * LEVEL_H, skin = def.skin, hex = def.color;
  if (skin === 'pier') {
    k.box(w, 0.14, h, 0, top - 0.14, 0, hex, 1);
    for (let x = 0; x < w; x++) k.box(0.04, 0.02, h, -w / 2 + x + 0.5, top, 0, hex, 0.7);
    const nx = Math.max(2, Math.round(w / 3) + 1), nz = Math.max(2, Math.round(h / 3) + 1);
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      if (i > 0 && i < nx - 1 && j > 0 && j < nz - 1) continue;
      k.cyl(0.11, 0.13, top + 1.6, -w / 2 + 0.2 + (i * (w - 0.4)) / (nx - 1), -1.6, -h / 2 + 0.2 + (j * (h - 0.4)) / (nz - 1), hex, 0.6, 6);
    }
    return k;
  }
  if (skin === 'wood') {
    k.box(w, top - 0.12, h, 0, 0, 0, hex, 0.62);
    k.box(w + 0.06, 0.12, h + 0.06, 0, top - 0.12, 0, hex, 1);
    for (let x = 1; x < w; x++) k.box(0.03, 0.015, h, -w / 2 + x, top, 0, hex, 0.7);
    return k;
  }
  if (skin === 'rock') {
    k.box(w, top, h, 0, 0, 0, hex, 0.9);
    const n = Math.max(3, Math.round((w + h) * 0.8));
    for (let i = 0; i < n; i++) {
      const a = hash(i, w, h), b2 = hash(i, h, w + 9), side = Math.floor(hash(i, 5, w * h) * 4), r = 0.35 + 0.4 * hash(i, 11, w);
      const x = side < 2 ? (a - 0.5) * w : (side === 2 ? -w / 2 : w / 2), z = side < 2 ? (side === 0 ? -h / 2 : h / 2) : (b2 - 0.5) * h;
      const g = new THREE.DodecahedronGeometry(r, 0); g.scale(1, 0.6 + top * 0.5 * b2, 1); g.translate(x * 0.98, top * (0.2 + 0.6 * b2), z * 0.98);
      k.add(g, hex, 0.8 + 0.3 * a);
    }
    return k;
  }
  if (skin === 'vault') {
    // the living rock a vault is cut from, faced with dressed black stone: a plinth, pilasters, a brass course
    k.box(w, top, h, 0, 0, 0, hex, 0.85).box(w + 0.1, 0.24, h + 0.1, 0, 0, 0, hex, 0.6).box(w + 0.06, 0.07, h + 0.06, 0, top * 0.62, 0, BRASS, 0.9).box(w + 0.08, 0.12, h + 0.08, 0, top - 0.12, 0, hex, 1.3);
    if (w * h < 400) {
      for (let x = 2; x < w; x += 4) for (const sd of [-1, 1]) k.box(0.5, top - 0.12, 0.14, -w / 2 + x, 0, sd * (h / 2 + 0.03), hex, 1.12);
      for (let z = 2; z < h; z += 4) for (const sd of [-1, 1]) k.box(0.14, top - 0.12, 0.5, sd * (w / 2 + 0.03), 0, -h / 2 + z, hex, 1.12);
    }
    return k;
  }
  if (skin === 'basalt') {
    // black basalt: a solid step whose rim is a palisade of six-sided columns
    k.box(w, top - 0.06, h, 0, 0, 0, hex, 0.8).box(w - 0.3, 0.06, h - 0.3, 0, top - 0.06, 0, hex, 1.25);
    const col = (x, z, i) => k.cyl(0.27, 0.29, top + 0.05 + 0.22 * hash(i, w * 3, h), x, 0, z, hex, 0.75 + 0.5 * hash(i, 3, w + h), 6);
    for (let i = 0; i < w * 2; i++) { const x = -w / 2 + 0.25 + i * 0.5; col(x, -h / 2 + 0.05, i); col(x, h / 2 - 0.05, i + 97); }
    for (let i = 0; i < h * 2; i++) { const z = -h / 2 + 0.25 + i * 0.5; col(-w / 2 + 0.05, z, i + 211); col(w / 2 - 0.05, z, i + 331); }
    for (let i = 0; i < Math.max(1, (w * h) / 6); i++) k.box(0.05, 0.012, 0.5 + hash(i, w, 5), (hash(i, 7, w) - 0.5) * (w - 1), top, (hash(i, 9, h) - 0.5) * (h - 1), 0xff5a1a, 1.2);
    return k;
  }
  if (skin === 'lime') {
    // travertine: rounded lips stepping out at the foot, and a sheet of mineral water lying on the step
    k.box(w, top - 0.1, h, 0, 0, 0, hex, 0.92);
    for (let s = 0; s < 3; s++) k.box(w + 0.1 + s * 0.16, 0.1, h + 0.1 + s * 0.16, 0, top - 0.12 - s * (top / 3.2), 0, hex, 1.12 - s * 0.1);
    k.box(Math.max(0.3, w - 0.5), 0.03, Math.max(0.3, h - 0.5), 0, top, 0, 0x3ac8d0, 0.85);
    const n = Math.max(2, Math.round((w + h) * 0.5));
    for (let i = 0; i < n; i++) {
      const a = hash(i, w, h), side = Math.floor(hash(i, 5, w * h) * 4), r = 0.22 + 0.25 * hash(i, 11, w);
      const x = side < 2 ? (a - 0.5) * w : (side === 2 ? -w / 2 : w / 2), z = side < 2 ? (side === 0 ? -h / 2 : h / 2) : (hash(i, h, w + 9) - 0.5) * h;
      const g = new THREE.SphereGeometry(r, 7, 5); g.scale(1, 0.7, 1); g.translate(x, top - 0.02, z); k.add(g, hex, 1.05 + 0.15 * a);
    }
    return k;
  }
  if (skin === 'obsidian') {
    // polished black marble, veined and inlaid with brass
    k.box(w, top - 0.1, h, 0, 0, 0, hex, 0.8).box(w + 0.1, 0.18, h + 0.1, 0, 0, 0, hex, 0.6).box(w + 0.08, 0.1, h + 0.08, 0, top - 0.1, 0, hex, 1.2);
    k.box(w - 0.5, 0.012, 0.06, 0, top, -h / 2 + 0.35, BRASS, 1.3).box(w - 0.5, 0.012, 0.06, 0, top, h / 2 - 0.35, BRASS, 1.3).box(0.06, 0.012, h - 0.5, -w / 2 + 0.35, top, 0, BRASS, 1.3).box(0.06, 0.012, h - 0.5, w / 2 - 0.35, top, 0, BRASS, 1.3);
    for (let x = 1; x < w; x += 2) for (let z = 1; z < h; z += 2) if ((x + z) % 4 === 2) k.box(1.9, 0.01, 1.9, -w / 2 + x, top, -h / 2 + z, hex, 1.7);
    for (let x = 3; x < w - 1; x += 6) for (let z = 3; z < h - 1; z += 6) { const g = new THREE.CylinderGeometry(0.7, 0.7, 0.014, 8); g.translate(-w / 2 + x, top + 0.008, -h / 2 + z); k.add(g, BRASS, 1.2); const g2 = new THREE.CylinderGeometry(0.45, 0.45, 0.016, 8); g2.translate(-w / 2 + x, top + 0.012, -h / 2 + z); k.add(g2, 0x3a1a5a, 1.2); }
    return k;
  }
  // dressed stone, marble, and the chessboard
  k.box(w, top - 0.1, h, 0, 0, 0, hex, 0.86);
  k.box(w + 0.08, 0.16, h + 0.08, 0, 0, 0, hex, 0.7);
  k.box(w + 0.06, 0.1, h + 0.06, 0, top - 0.1, 0, hex, skin === 'marble' ? 1.05 : 1);
  if (skin === 'chess') {
    for (let x = 0; x < w; x++) for (let z = 0; z < h; z++) if ((x + z) % 2 === 0) k.box(0.98, 0.02, 0.98, -w / 2 + x + 0.5, top, -h / 2 + z + 0.5, 0x1c1c20);
  } else if (skin === 'marble') {
    for (let x = 2; x < w; x += 4) for (let z = 2; z < h; z += 4) k.box(1.2, 0.012, 1.2, -w / 2 + x, top, -h / 2 + z, 0x8a8478);
  }
  return k;
}

function domeGlass(w, h) {
  const g = new THREE.SphereGeometry(0.5, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  g.scale(w, Math.min(w, h) * 0.9, h);
  return g;
}

export const structures = {
  manorBlock: (def) => piece('block', (k) => k.box(1, 1.5, 1, 0, 0, 0, def.color, 0.9).box(1.06, 0.14, 1.06, 0, 1.5, 0, def.color, 1.08).box(1.04, 0.12, 1.04, 0, 0, 0, def.color, 0.7)),
  manorBookcase: (def, w, h) => piece(`case:${w}x${h}`, (k) => bookcase(k, w, h, def.color)),
  manorShelf: (def, w, h) => piece(`case:${w}x${h}`, (k) => bookcase(k, w, h, def.color)),
  manorHedge: (def, w, h) => piece(`hedge:${w}x${h}`, (k) => {
    k.box(w, 0.95, h, 0, 0, 0, LEAF, 0.85).box(Math.max(0.5, w - 0.16), 0.2, Math.max(0.5, h - 0.16), 0, 0.95, 0, LEAF, 1.1);
    const n = Math.max(w, h) * 2;
    for (let i = 0; i < n; i++) { const u = (i + 0.5) / n - 0.5, s = i % 2 ? 0.46 : -0.46; k.ball(0.2, w >= h ? u * w : s, 0.3 + 0.5 * hash(i, w, h), w >= h ? s : u * h, LEAF, 0.9 + 0.3 * hash(i, 7)); }
    return k;
  }),
  manorBalustrade: (def, w, h) => piece(`bal:${def.blocksMove ? 1 : 0}:${w}x${h}`, (k) => {
    const long = Math.max(w, h), ax = w >= h, top = def.blocksMove ? 0.95 : 0.62;
    const bx = (a, b, c, x, y, z, kk) => (ax ? k.box(a, b, c, x, y, z, def.color, kk) : k.box(c, b, a, z, y, x, def.color, kk));
    bx(long, 0.14, 0.42, 0, 0, 0, 0.8); bx(long, 0.12, 0.4, 0, top, 0, 1.05);
    if (def.blocksMove) bx(long, top - 0.14, 0.28, 0, 0.14, 0, 0.92);
    else for (let i = 0; i < long * 2; i++) { const u = -long / 2 + 0.25 + i * 0.5; if (ax) k.cyl(0.07, 0.1, top - 0.14, u, 0.14, 0, def.color, 0.95, 6); else k.cyl(0.07, 0.1, top - 0.14, 0, 0.14, u, def.color, 0.95, 6); }
    for (const e of [-long / 2 + 0.2, long / 2 - 0.2]) bx(0.36, top + 0.2, 0.46, e, 0, 0, 1);
    return k;
  }),
  manorFence: (def, w, h) => piece(`fence:${w}x${h}`, (k) => {
    const long = Math.max(w, h), ax = w >= h;
    const bx = (a, b, c, x, y, z, col = IRON, kk = 1) => (ax ? k.box(a, b, c, x, y, z, col, kk) : k.box(c, b, a, z, y, x, col, kk));
    bx(long, 0.05, 0.05, 0, 0.3, 0); bx(long, 0.05, 0.05, 0, 1.15, 0);
    for (let i = 0; i < long * 4; i++) bx(0.035, 1.4, 0.035, -long / 2 + 0.125 + i * 0.25, 0, 0);
    for (const e of [-long / 2 + 0.1, long / 2 - 0.1]) { bx(0.2, 1.55, 0.2, e, 0, 0, STONE, 0.9); bx(0.26, 0.08, 0.26, e, 1.55, 0, STONE, 1.1); }
    return k;
  }),
  manorGallery: (def, w, h) => piece(`gal:${w}x${h}`, (k) => {
    const long = Math.max(w, h), ax = w >= h, top = (def.level || 2) * LEVEL_H;
    const bx = (a, b, c, x, y, z, kk = 1) => (ax ? k.box(a, b, c, x, y, z, def.color, kk) : k.box(c, b, a, z, y, x, def.color, kk));
    bx(long, 0.1, 1, 0, top - 0.1, 0, 1);
    for (let i = 1; i < long; i++) bx(0.03, 0.012, 1, -long / 2 + i, top, 0, 0.65);
    bx(long, 0.16, 0.14, 0, top - 0.26, -0.4, 0.7); bx(long, 0.16, 0.14, 0, top - 0.26, 0.4, 0.7);
    for (const e of [-long / 2 + 0.12, long / 2 - 0.12]) for (const s of [-0.4, 0.4]) bx(0.12, top - 0.26, 0.12, e, 0, s, 0.75);
    return k;
  }),
  manorTier: (def, w, h) => piece(`tier:${def.skin}:${def.level}:${w}x${h}`, (k) => tierGeo(k, def, w, h)),
  manorTable: (def, w, h) => piece(`table:${w}x${h}`, (k) => {
    k.box(w - 0.3, 0.1, h - 0.5, 0, 0.55, 0, def.color, 1).box(w - 0.5, 0.012, h - 0.9, 0, 0.65, 0, 0xe8e2d4);
    for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(0.14, 0.55, 0.14, x * (w / 2 - 0.35), 0, z * (h / 2 - 0.45), def.color, 0.7);
    const long = Math.max(w, h), ax = w >= h;
    for (let i = 0; i < long - 1; i++) { const u = -long / 2 + 1 + i; k.cyl(0.14, 0.14, 0.02, ax ? u : 0, 0.665, ax ? 0 : u, 0xd8d8e0, 1, 8); if (i % 2 === 0) k.cyl(0.03, 0.05, 0.3, ax ? u + 0.4 : 0.3, 0.665, ax ? 0.3 : u + 0.4, BRASS, 1, 6); }
    return k;
  }),
  manorCar: (def, w, h) => piece(`car:${w}x${h}`, (k) => {
    const ax = w >= h, L = Math.max(w, h) - 0.4;
    const bx = (a, b, c, x, y, z, col, kk = 1) => (ax ? k.box(a, b, c, x, y, z, col, kk) : k.box(c, b, a, z, y, x, col, kk));
    bx(L, 0.4, 1.2, 0, 0.3, 0, def.color); bx(L * 0.4, 0.3, 1.0, L * 0.28, 0.7, 0, def.color, 0.9);
    bx(L * 0.42, 0.55, 1.15, -L * 0.2, 0.7, 0, 0x1a1a1c); bx(L * 0.46, 0.06, 1.25, -L * 0.2, 1.25, 0, def.color, 0.7);
    bx(0.08, 0.3, 1.0, L * 0.5, 0.45, 0, BRASS);
    for (const x of [-1, 1]) for (const z of [-1, 1]) { const g = new THREE.CylinderGeometry(0.32, 0.32, 0.16, 12); g.rotateX(Math.PI / 2); if (!ax) g.rotateY(Math.PI / 2); g.translate(ax ? x * L * 0.33 : z * 0.66, 0.32, ax ? z * 0.66 : x * L * 0.33); k.add(g, 0x18181a); }
    return k;
  }),
  manorOrrery: (def, w) => piece('orrery', (k) => {
    k.cyl(0.9, 1.1, 0.3, 0, 0, 0, STONE).cyl(0.12, 0.2, 1.3, 0, 0.3, 0, BRASS).ball(0.34, 0, 1.75, 0, 0xe8c040);
    k.ring(1.15, 0.035, 0, 1.75, 0, Math.PI / 2, 0, BRASS).ring(0.9, 0.03, 0, 1.75, 0, Math.PI / 2.6, 0.5, BRASS).ring(0.65, 0.03, 0, 1.75, 0, Math.PI / 1.7, -0.6, BRASS);
    k.ball(0.14, 1.15, 1.75, 0, 0x4a7ac8).ball(0.1, -0.6, 2.05, 0.6, 0xc85a3a).ball(0.08, 0.2, 1.5, -0.6, 0xd8d8d8);
    return k;
  }),
  manorSundial: (def, w, h) => piece(`sundial:${w}x${h}`, (k) => {
    const r = Math.min(w, h) / 2;
    k.cyl(r, r + 0.15, 0.12, 0, 0, 0, MARBLE, 0.9, 32).cyl(r * 0.82, r * 0.82, 0.05, 0, 0.12, 0, MARBLE, 1.08, 32);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; k.box(0.14, 0.03, 0.4, Math.cos(a) * r * 0.7, 0.17, Math.sin(a) * r * 0.7, 0x3a3a40); }
    const g = new THREE.ConeGeometry(0.5, 1.5, 4); g.scale(0.25, 1, 1); g.translate(0, 0.9, 0);
    return k.add(g, BRASS);
  }),
  manorDome: (def, w, h) => piece(`dome:${w}x${h}`, (k) => {
    const top = Math.min(w, h) * 0.45;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const g = new THREE.TorusGeometry(0.5, 0.012, 4, 16, Math.PI / 2); g.rotateY(-a); g.scale(w, Math.min(w, h) * 0.9, h);
      k.add(g, IRON);
    }
    k.cyl(0.25, 0.25, 0.3, 0, top - 0.05, 0, BRASS, 1, 8);
    return k;
  }, () => domeGlass(w, h)),
  manorGlassHouse: (def, w, h) => piece(`glasshouse:${w}x${h}`, (k) => {
    const H = 3.2;
    for (const x of [-w / 2, w / 2]) for (let z = -h / 2; z <= h / 2 + 0.01; z += h / 4) k.box(0.1, H, 0.1, x, 0, z, IRON);
    for (const z of [-h / 2, h / 2]) for (let x = -w / 2; x <= w / 2 + 0.01; x += w / 5) k.box(0.1, H, 0.1, x, 0, z, IRON);
    k.box(w, 0.1, 0.1, 0, H, -h / 2, IRON).box(w, 0.1, 0.1, 0, H, h / 2, IRON).box(0.1, 0.1, h, -w / 2, H, 0, IRON).box(0.1, 0.1, h, w / 2, H, 0, IRON).box(w, 0.1, 0.1, 0, H + 1.4, 0, IRON);
    return k;
  }, () => {
    const H = 3.2, parts = [];
    const wall = (a, b, x, z, ry) => { const g = new THREE.PlaneGeometry(a, b); g.rotateY(ry); g.translate(x, H / 2, z); parts.push(g); };
    wall(w, H, 0, -h / 2, 0); wall(w, H, 0, h / 2, 0); wall(h, H, -w / 2, 0, Math.PI / 2); wall(h, H, w / 2, 0, Math.PI / 2);
    for (const s of [-1, 1]) { const run = Math.hypot(h / 2, 1.4); const g = new THREE.PlaneGeometry(w, run); g.rotateX(-Math.PI / 2 + s * Math.atan2(1.4, h / 2)); g.translate(0, H + 0.7, (s * h) / 4); parts.push(g); }
    return mergeGeometries(parts.map((p) => p.toNonIndexed()), false);
  }),
};

// =====================================================================================================
// The gothic estate: the dead woods, the furniture of each room, the demon gate
// =====================================================================================================
function rnd(seed) { let s2 = seed | 0; return () => { s2 = (s2 + 0x6d2b79f5) | 0; let t = Math.imul(s2 ^ (s2 >>> 15), 1 | s2); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const UP = new THREE.Vector3(0, 1, 0);
/** a tapering limb from a to b */
function limb(k, a, b, r0, r1, hex, kk = 1) {
  const d = new THREE.Vector3().subVectors(b, a), len = d.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, 5, 1);
  g.translate(0, len / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()));
  g.translate(a.x, a.y, a.z);
  k.add(g, hex, kk);
}
function grow(k, R, a, dir, len, rad, depth, hex) {
  const b = a.clone().addScaledVector(dir, len);
  limb(k, a, b, rad, rad * 0.62, hex, 0.8 + R() * 0.4);
  if (depth <= 0) return;
  const n = depth > 2 ? 2 : 2 + (R() < 0.4 ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const nd = dir.clone().add(new THREE.Vector3((R() - 0.5) * 1.5, (R() - 0.35) * 0.9, (R() - 0.5) * 1.5)).normalize();
    if (nd.y < -0.15) nd.y = 0.1;
    grow(k, R, b, nd, len * (0.62 + R() * 0.2), rad * 0.6, depth - 1, hex);
  }
}
function deadTree(k, kg, variant, haunted, hex) {
  const R = rnd(1000 + variant * 77 + (haunted ? 5 : 0));
  const H = haunted ? 1.9 : 1.4 + R() * 0.5, r = haunted ? 0.3 : 0.2;
  // roots, a leaning trunk, then the bare crown
  for (let i = 0; i < 5; i++) { const an = (i / 5) * Math.PI * 2 + R(); limb(k, new THREE.Vector3(0, 0.25, 0), new THREE.Vector3(Math.cos(an) * (0.5 + R() * 0.3), 0, Math.sin(an) * (0.5 + R() * 0.3)), r * 0.6, r * 0.2, hex, 0.8); }
  const lean = new THREE.Vector3((R() - 0.5) * 0.35, 1, (R() - 0.5) * 0.35).normalize();
  const top = new THREE.Vector3().addScaledVector(lean, H);
  limb(k, new THREE.Vector3(0, 0, 0), top, r * 1.25, r * 0.8, hex, 0.95);
  for (let i = 0; i < 3; i++) {
    const an = (i / 3) * Math.PI * 2 + R() * 1.5;
    grow(k, R, top.clone().addScaledVector(lean, -R() * 0.4), new THREE.Vector3(Math.cos(an) * 0.8, 0.55 + R() * 0.4, Math.sin(an) * 0.8).normalize(), 0.9 + R() * 0.5, r * 0.55, haunted ? 3 : 2, hex);
  }
  if (haunted) {
    // the face: two lit eyes and a torn mouth, looking the same way on every tree (the land view turns nothing)
    const y = H * 0.62, f = r * 1.02;
    for (const sx of [-1, 1]) { kg.ball(0.075, sx * 0.13 + lean.x * y, y, f + lean.z * y, EYE); k.ball(0.12, sx * 0.13 + lean.x * y, y + 0.02, f - 0.05 + lean.z * y, 0x050505); }
    k.box(0.2, 0.16, 0.08, lean.x * (y - 0.32), y - 0.4, f - 0.03 + lean.z * (y - 0.32), 0x050505);
    for (const sx of [-0.06, 0.02, 0.07]) k.box(0.025, 0.07, 0.03, sx + lean.x * (y - 0.3), y - 0.3, f + lean.z * (y - 0.3), 0x2a241c);
  }
}
const vOf = (place, n) => (place ? ((((place.x | 0) * 73856093) ^ ((place.y | 0) * 19349663)) >>> 0) % n : 0);
function candle(k, kg, x, y, z) { k.cyl(0.03, 0.035, 0.18, x, y, z, BONE, 1, 5); kg.ball(0.045, x, y + 0.23, z, FLAME); }

Object.assign(structures, {
  manorHauntedTree: (def, w, h, place) => { const v = vOf(place, 3); return piece(`haunt:${v}`, (k, kg) => deadTree(k, kg, v, true, def.color)); },
  manorDeadTree: (def, w, h, place) => { const v = vOf(place, 4); return piece(`dead:${v}`, (k, kg) => deadTree(k, kg, v, false, def.color)); },
  manorThorn: (def, w, h, place) => { const v = vOf(place, 3); return piece(`thorn:${v}`, (k, kg) => {
    const R = rnd(50 + v);
    for (let i = 0; i < 7; i++) { const an = R() * Math.PI * 2, a = new THREE.Vector3((R() - 0.5) * 0.3, 0, (R() - 0.5) * 0.3); grow(k, R, a, new THREE.Vector3(Math.cos(an) * 0.6, 0.8, Math.sin(an) * 0.6).normalize(), 0.35 + R() * 0.25, 0.035, 1, def.color); }
    for (let i = 0; i < 4; i++) k.ball(0.07, (R() - 0.5) * 0.7, 0.3 + R() * 0.4, (R() - 0.5) * 0.7, BLOOD, 1.4);
    if (v === 0) kg.ball(0.04, 0.1, 0.5, 0.1, HELL);
  }); },
  manorGate: (def) => piece('gate', (k, kg) => {
    // two horned pylons of black stone, a ring of runes, and the fire between
    k.cyl(1.15, 1.25, 0.12, 0, 0, 0, 0x121014, 1, 16);
    for (const sx of [-1, 1]) {
      k.box(0.34, 2.6, 0.4, sx * 0.85, 0.1, 0, 0x15121a).box(0.42, 0.2, 0.48, sx * 0.85, 0.1, 0, 0x0c0a10).box(0.28, 0.5, 0.3, sx * 0.72, 2.7, 0, 0x15121a);
      const horn = new THREE.ConeGeometry(0.12, 0.8, 5); horn.rotateZ(-sx * 0.5); horn.translate(sx * 0.98, 3.2, 0); k.add(horn, BONE, 0.8);
      for (let i = 0; i < 4; i++) kg.box(0.08, 0.1, 0.02, sx * 0.85, 0.5 + i * 0.5, 0.21, HELL);
      k.ball(0.14, sx * 0.85, 2.84, 0.16, BONE, 0.9);
    }
    k.box(1.3, 0.3, 0.36, 0, 2.95, 0, 0x15121a);
    const disc = new THREE.CircleGeometry(1, 20); disc.scale(0.62, 1.32, 1); disc.translate(0, 1.5, 0); kg.add(disc, 0xa0102a);
    const core = new THREE.CircleGeometry(1, 16); core.scale(0.34, 0.9, 1); core.translate(0, 1.45, 0.02); kg.add(core, 0xff5a3a);
    const back = new THREE.CircleGeometry(1, 20); back.scale(0.62, 1.32, 1); back.rotateY(Math.PI); back.translate(0, 1.5, -0.01); kg.add(back, 0xa0102a);
    for (let i = 0; i < 8; i++) { const an = (i / 8) * Math.PI * 2; kg.box(0.12, 0.012, 0.05, Math.cos(an) * 1.0, 0.125, Math.sin(an) * 1.0, HELL); }
  }),
  manorBed: (def, w, h) => piece(`bed:${w}x${h}`, (k, kg) => {
    const ax = w >= h, L = Math.max(w, h) - 0.3, Wd = Math.min(w, h) - 0.3;
    const bx = (a, b, c, x, y, z, col, kk = 1) => (ax ? k.box(a, b, c, x, y, z, col, kk) : k.box(c, b, a, z, y, x, col, kk));
    bx(L, 0.35, Wd, 0, 0.15, 0, WOOD); bx(L - 0.2, 0.14, Wd - 0.12, 0, 0.5, 0, def.color); bx(0.5, 0.1, Wd - 0.4, -L / 2 + 0.45, 0.64, 0, BONE, 0.95);
    bx(0.14, 1.5, Wd, -L / 2 + 0.07, 0, 0, WOOD, 0.8);
    for (const x of [-1, 1]) for (const z of [-1, 1]) bx(0.1, 2.1, 0.1, x * (L / 2 - 0.05), 0, z * (Wd / 2 - 0.05), WOOD, 0.7);
    bx(L, 0.08, Wd, 0, 2.1, 0, def.color, 0.6);
    for (const z of [-1, 1]) bx(L, 0.5, 0.04, 0, 1.6, z * (Wd / 2), def.color, 0.75);
  }),
  manorBunk: (def, w, h) => piece(`bunk:${w}x${h}`, (k) => {
    const ax = w >= h, L = Math.max(w, h) - 0.2;
    const bx = (a, b, c, x, y, z, col, kk = 1) => (ax ? k.box(a, b, c, x, y, z, col, kk) : k.box(c, b, a, z, y, x, col, kk));
    bx(L, 0.12, 0.7, 0, 0.3, 0, WOOD); bx(L - 0.1, 0.1, 0.62, 0, 0.42, 0, def.color); bx(0.3, 0.07, 0.4, -L / 2 + 0.25, 0.52, 0, BONE, 0.8);
    for (const x of [-1, 1]) for (const z of [-1, 1]) bx(0.07, 0.3, 0.07, x * (L / 2 - 0.05), 0, z * 0.3, WOOD, 0.7);
    return k;
  }),
  manorHearth: (def, w, h) => piece(`hearth:${w}x${h}`, (k, kg) => {
    k.box(w, 1.7, h - 0.3, 0, 0, -0.15, def.color).box(w + 0.1, 0.16, h - 0.1, 0, 1.7, -0.1, def.color, 1.2).box(1.1, 1.6, 0.9, 0, 1.86, -0.3, def.color, 0.8);
    k.box(w - 1.2, 1.0, 0.1, 0, 0.1, h / 2 - 0.3, 0x050505);
    for (let i = 0; i < 5; i++) kg.ball(0.14 + (i % 2) * 0.05, -0.6 + i * 0.3, 0.3 + (i % 3) * 0.12, h / 2 - 0.25, i % 2 ? FLAME : 0xff5a1a);
    k.cyl(0.3, 0.24, 0.35, -w / 2 + 0.6, 1.86, 0.3, IRON).cyl(0.22, 0.2, 0.25, w / 2 - 0.6, 1.86, 0.3, 0x7a4a2a);
    for (let i = 0; i < 4; i++) k.box(0.04, 0.5, 0.04, -0.6 + i * 0.4, 1.2, h / 2 - 0.22, IRON);
  }),
  manorCauldron: (def, w) => piece('cauldron', (k, kg) => {
    const g = new THREE.SphereGeometry(0.72, 12, 8, 0, Math.PI * 2, Math.PI * 0.28, Math.PI * 0.72); g.translate(0, 0.78, 0); k.add(g, def.color);
    k.ring(0.62, 0.06, 0, 1.2, 0, Math.PI / 2, 0, def.color, 1.3);
    for (let i = 0; i < 3; i++) { const an = (i / 3) * Math.PI * 2; k.cyl(0.05, 0.07, 0.3, Math.cos(an) * 0.5, 0, Math.sin(an) * 0.5, def.color, 1, 5); }
    kg.cyl(0.58, 0.58, 0.02, 0, 1.17, 0, 0x4ae84a, 1, 12).ball(0.1, 0.2, 1.3, 0.1, 0x8aff6a).ball(0.07, -0.25, 1.26, -0.1, 0x8aff6a);
    for (let i = 0; i < 4; i++) kg.ball(0.08, Math.cos(i * 1.6) * 0.3, 0.06, Math.sin(i * 1.6) * 0.3, FLAME);
  }),
  manorAlchemy: (def, w, h) => piece(`alch:${w}x${h}`, (k, kg) => {
    const ax = w >= h, L = Math.max(w, h) - 0.1;
    const P = (u, y, z) => (ax ? [u, y, z] : [z, y, u]);
    if (ax) k.box(L, 0.08, 0.7, 0, 0.7, 0, def.color).box(L - 0.2, 0.7, 0.5, 0, 0, 0, def.color, 0.6); else k.box(0.7, 0.08, L, 0, 0.7, 0, def.color).box(0.5, 0.7, L - 0.2, 0, 0, 0, def.color, 0.6);
    const cols = [0x4ae84a, 0xb04ae8, 0xff5a8a, 0x3ad8e8, 0xe8c040];
    for (let i = 0; i < 6; i++) { const u = -L / 2 + 0.3 + i * ((L - 0.6) / 5), z = (i % 2 ? 0.14 : -0.14); k.cyl(0.03, 0.03, 0.14, ...P(u, 0.94, z), 0xc8d8d8, 1, 5); kg.ball(0.09, ...P(u, 0.87, z), cols[i % cols.length]); }
    candle(k, kg, ...P(L / 2 - 0.15, 0.78, 0.2));
    k.ball(0.11, ...P(-L / 2 + 0.14, 0.89, 0.2), BONE);
  }),
  manorTreasure: (def) => piece('treasure', (k, kg) => {
    const R = rnd(9);
    const g = new THREE.ConeGeometry(0.95, 0.9, 9); g.translate(0, 0.45, 0); k.add(g, def.color);
    const g2 = new THREE.ConeGeometry(0.5, 0.5, 7); g2.translate(0.45, 0.25, 0.4); k.add(g2, def.color, 0.85);
    k.box(0.7, 0.4, 0.45, -0.45, 0, 0.5, WOOD).box(0.72, 0.1, 0.47, -0.45, 0.4, 0.5, BRASS);
    const gems = [0xff2a4a, 0x3ad8a8, 0x4a7aff, 0xb04ae8, 0xffffff];
    for (let i = 0; i < 14; i++) { const an = R() * Math.PI * 2, rr = R() * 0.75, y = (1 - rr / 0.95) * 0.85; const d = new THREE.OctahedronGeometry(0.06 + R() * 0.04); d.translate(Math.cos(an) * rr, y + 0.03, Math.sin(an) * rr); kg.add(d, gems[i % gems.length]); }
    k.ring(0.16, 0.035, 0.1, 0.95, 0, Math.PI / 2, 0, BRASS, 1.5);
  }),
  manorCurio: (def, w, h) => piece(`curio:${w}x${h}`, (k, kg) => {
    const ax = w >= h, L = Math.max(w, h) - 0.1;
    const bx = (a, b, c, x, y, z, col, kk = 1) => (ax ? k.box(a, b, c, x, y, z, col, kk) : k.box(c, b, a, z, y, x, col, kk));
    const P = (u, y, z) => (ax ? [u, y, z] : [z, y, u]);
    bx(L, 0.6, 0.5, 0, 0, 0, def.color); bx(L, 0.06, 0.52, 0, 1.6, 0, def.color, 1.2);
    for (const e of [-L / 2 + 0.04, L / 2 - 0.04]) bx(0.07, 1.0, 0.5, e, 0.6, 0, def.color, 0.8);
    bx(L - 0.1, 0.03, 0.44, 0, 1.1, 0, def.color, 0.9);
    k.ball(0.13, ...P(-L / 4, 0.75, 0), BONE); k.cyl(0.07, 0.1, 0.3, ...P(L / 4, 0.6, 0), 0x3a5a6a, 1, 6);
    kg.ball(0.09, ...P(0, 1.22, 0), 0xb04ae8); kg.ball(0.06, ...P(L / 4, 1.2, 0.05), 0x3ad8a8); k.box(0.2, 0.26, 0.05, ...P(-L / 4, 1.13, 0), 0x5a0a1a);
  }),
  manorBilliards: (def, w, h) => piece(`bill:${w}x${h}`, (k, kg) => {
    k.box(w - 0.3, 0.2, h - 0.4, 0, 0.6, 0, WOOD).box(w - 0.5, 0.03, h - 0.6, 0, 0.8, 0, def.color);
    for (const x of [-1, 1]) for (const z of [-1, 1]) k.cyl(0.1, 0.07, 0.6, x * (w / 2 - 0.4), 0, z * (h / 2 - 0.45), WOOD, 0.7, 6);
    const balls = [0xffffff, 0xff2a2a, 0xe8c040, 0x101010, 0x4a7aff];
    balls.forEach((c, i) => k.ball(0.06, -0.6 + i * 0.3, 0.88, (i % 2 ? 0.2 : -0.15), c));
    const cue = new THREE.CylinderGeometry(0.015, 0.025, 1.6, 4); cue.rotateZ(Math.PI / 2); cue.rotateY(0.4); cue.translate(0.2, 0.86, 0.1); k.add(cue, 0xc8a878);
  }),
  manorKennel: (def) => piece('kennel', (k) => {
    k.box(1.5, 0.9, 1.5, 0, 0, 0, def.color).box(0.6, 0.6, 0.06, 0, 0, 0.74, 0x050505);
    for (const s of [-1, 1]) { const g = new THREE.BoxGeometry(1.7, 0.08, 1.0); g.rotateZ(s * 0.6); g.translate(s * 0.4, 1.12, 0); k.add(g, IRON, 1.4); }
    k.cyl(0.05, 0.05, 0.4, 0.9, 0, 0.8, IRON, 1, 5).ball(0.1, 0.5, 0.06, 0.95, BONE);
  }),
  manorSarcophagus: (def, w, h) => piece(`sarc:${w}x${h}`, (k, kg) => {
    const ax = w >= h, L = Math.max(w, h) - 0.2;
    const bx = (a, b, c, x, y, z, col, kk = 1) => (ax ? k.box(a, b, c, x, y, z, col, kk) : k.box(c, b, a, z, y, x, col, kk));
    bx(L, 0.2, 0.86, 0, 0, 0, def.color, 0.7); bx(L - 0.1, 0.5, 0.74, 0, 0.2, 0, def.color); bx(L, 0.12, 0.84, 0, 0.7, 0, def.color, 1.15);
    bx(L - 0.5, 0.1, 0.34, 0, 0.82, 0, def.color, 1.05); bx(0.26, 0.14, 0.26, -L / 2 + 0.3, 0.86, 0, def.color, 1.1);
    bx(0.5, 0.02, 0.08, 0.1, 0.93, 0, IRON); bx(0.08, 0.02, 0.3, 0.2, 0.93, 0, IRON);
  }),
  manorRack: (def, w, h) => piece(`rack:${w}x${h}`, (k) => {
    const ax = w >= h, L = Math.max(w, h) - 0.1;
    const bx = (a, b, c, x, y, z, col, kk = 1) => (ax ? k.box(a, b, c, x, y, z, col, kk) : k.box(c, b, a, z, y, x, col, kk));
    bx(L, 0.08, 0.3, 0, 0.1, 0, def.color); bx(L, 0.08, 0.12, 0, 1.2, 0, def.color);
    for (const e of [-L / 2 + 0.05, L / 2 - 0.05]) bx(0.09, 1.5, 0.2, e, 0, 0, def.color, 0.8);
    for (let i = 0; i < 6; i++) { const u = -L / 2 + 0.25 + i * ((L - 0.5) / 5); bx(0.03, 1.7, 0.03, u, 0.15, 0.05, 0x5a4a3a); bx(i % 2 ? 0.16 : 0.05, i % 2 ? 0.2 : 0.4, 0.03, u, 1.75, 0.05, 0x9aa0a8); }
  }),
  manorDivan: (def) => piece('divan', (k, kg) => {
    k.cyl(0.95, 0.95, 0.06, 0, 0, 0, 0x2a0a3a, 1, 14);
    for (let i = 0; i < 5; i++) { const an = (i / 5) * Math.PI * 2; k.box(0.5, 0.18, 0.4, Math.cos(an) * 0.62, 0.06, Math.sin(an) * 0.62, i % 2 ? def.color : 0x7a2a6a); }
    k.cyl(0.14, 0.2, 0.3, 0, 0.06, 0, BRASS).cyl(0.03, 0.03, 0.5, 0, 0.36, 0, BRASS, 1, 5).cyl(0.1, 0.06, 0.1, 0, 0.86, 0, BRASS);
    kg.ball(0.07, 0, 0.98, 0, 0xb04ae8).ball(0.12, 0.05, 1.3, 0, 0x6a3a8a).ball(0.16, -0.05, 1.7, 0.05, 0x4a2a6a);
  }),
  manorThrone: (def) => piece('throne', (k, kg) => {
    k.box(1.5, 0.2, 1.3, 0, 0, 0, def.color, 0.8).box(1.0, 0.5, 0.9, 0, 0.2, 0, def.color).box(0.9, 0.08, 0.8, 0, 0.7, 0.03, BLOOD);
    k.box(1.0, 2.4, 0.18, 0, 0.2, -0.42, def.color).box(0.7, 1.2, 0.05, 0, 0.9, -0.31, BLOOD);
    for (const s of [-1, 1]) { k.box(0.16, 0.7, 0.9, s * 0.5, 0.2, 0, def.color, 1.1); const sp = new THREE.ConeGeometry(0.09, 0.9, 4); sp.translate(s * 0.42, 3.05, -0.42); k.add(sp, def.color, 1.2); k.ball(0.11, s * 0.5, 0.98, 0.4, BONE); }
    const sp = new THREE.ConeGeometry(0.12, 1.3, 4); sp.translate(0, 3.25, -0.42); k.add(sp, def.color, 1.2);
    kg.ball(0.07, 0, 2.3, -0.3, HELL);
  }),
  manorCandelabra: (def) => piece('candelabra', (k, kg) => {
    k.cyl(0.2, 0.26, 0.08, 0, 0, 0, def.color, 1, 8).cyl(0.035, 0.05, 1.5, 0, 0.08, 0, def.color, 1, 6).box(0.8, 0.04, 0.04, 0, 1.4, 0, def.color).box(0.04, 0.04, 0.8, 0, 1.4, 0, def.color);
    for (const [x, z] of [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]]) candle(k, kg, x, x || z ? 1.44 : 1.58, z);
  }),
  // ---- the bathhouse ----
  // a brass astrolabe hung from the vault: three nested rings, a ring of candles, a lit star at its heart
  manorChandelier: (def) => piece('chandelier', (k, kg) => {
    const Y = 4.4;
    k.cyl(0.02, 0.02, 3.4, 0, Y + 0.9, 0, IRON, 1, 4);
    k.ring(0.85, 0.035, 0, Y, 0, Math.PI / 2, 0, def.color, 1.1).ring(0.7, 0.03, 0, Y, 0, 0.5, 0.3, def.color, 1.25).ring(0.56, 0.03, 0, Y, 0, 1.2, -0.6, def.color, 0.9).ring(0.42, 0.025, 0, Y, 0, 0, 0.9, def.color, 1.2);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; candle(k, kg, Math.cos(a) * 0.85, Y + 0.03, Math.sin(a) * 0.85); }
    kg.ball(0.14, 0, Y, 0, 0xfff0b0).ball(0.05, 0.3, Y + 0.2, 0.1, 0xb8c8ff).ball(0.05, -0.25, Y - 0.15, -0.2, 0xb8c8ff);
  }),
  // a stained-glass lancet: a pointed stone frame and lit panes
  manorLancet: (def) => piece('lancet', (k, kg) => {
    const Hh = 3.0, PANES = [0x6a3aff, 0x2a6aff, 0xc81a4a, 0xe8b040, 0x3ad8a8];
    k.box(0.14, Hh, 0.3, -0.42, 0, 0, def.color).box(0.14, Hh, 0.3, 0.42, 0, 0, def.color).box(0.98, 0.2, 0.34, 0, 0, 0, def.color, 0.8).box(0.05, Hh, 0.12, 0, 0, 0, IRON);
    const top = new THREE.ConeGeometry(0.62, 1.1, 4); top.rotateY(Math.PI / 4); top.scale(1, 1, 0.35); top.translate(0, Hh + 0.55, 0); k.add(top, def.color, 0.9);
    for (let j = 0; j < 6; j++) for (const sx of [-1, 1]) kg.box(0.3, 0.42, 0.06, sx * 0.2, 0.3 + j * 0.45, 0.02, PANES[(j * 2 + (sx > 0 ? 1 : 0) + (j % 3)) % PANES.length], 0.85);
    const rose = new THREE.CylinderGeometry(0.24, 0.24, 0.06, 8); rose.rotateX(Math.PI / 2); rose.translate(0, Hh + 0.3, 0.14); kg.add(rose, 0x8a5aff);
    for (let j = 1; j < 6; j++) k.box(0.74, 0.03, 0.1, 0, 0.28 + j * 0.45, 0.02, IRON);
  }),
  // a fall of mineral water over a lip of limestone
  manorWaterfall: (def) => piece('waterfall', (k, kg) => {
    k.box(0.9, 0.16, 0.5, 0, 0, 0, def.color, 1.1);
    const g = new THREE.DodecahedronGeometry(0.3, 0); g.translate(-0.36, 0.2, 0.1); k.add(g, def.color, 0.9);
    const g2 = new THREE.DodecahedronGeometry(0.24, 0); g2.translate(0.38, 0.16, -0.05); k.add(g2, def.color, 1.05);
    kg.box(0.5, 0.05, 0.6, 0, 0.14, 0.2, 0x9adff0).box(0.46, 0.9, 0.05, 0, -0.74, 0.52, 0x7ad0ec, 0.9).box(0.3, 0.9, 0.04, 0.05, -0.74, 0.56, 0xd8f4ff);
    for (let i = 0; i < 4; i++) kg.ball(0.1 + 0.03 * (i % 2), -0.24 + i * 0.16, -0.72, 0.62 + 0.06 * (i % 3), 0xe8fbff);
  }),
  // a grate in the floor with heated stones and a curl of steam
  manorSteamVent: (def) => piece('steamvent', (k, kg) => {
    k.cyl(0.36, 0.42, 0.14, 0, 0, 0, def.color, 1, 8);
    for (let i = 0; i < 5; i++) { const a = i * 1.3; const g = new THREE.DodecahedronGeometry(0.11, 0); g.translate(Math.cos(a) * 0.17, 0.2, Math.sin(a) * 0.17); k.add(g, 0x3a3034); }
    kg.ball(0.07, 0, 0.17, 0, 0xff6a2a).ball(0.05, 0.14, 0.17, 0.08, 0xff9a3a);
    for (let i = 0; i < 4; i++) kg.ball(0.1 + i * 0.045, 0.05 * Math.sin(i * 2), 0.5 + i * 0.36, 0.05 * Math.cos(i * 2.3), 0x8a94a8, 0.55 - i * 0.08);
  }),
  // ---- dark gothic masonry (the bathhouse's walls) ----
  // a rampart: black stone, a blind arcade of lancets lit violet from within, buttresses under pinnacles, a walk above
  manorRampart: (def, w, h) => piece(`rampart:${w}x${h}`, (k, kg) => {
    const top = LEVEL_H * 2, along = w >= h, L = Math.max(w, h), c = def.color;
    const B = (lu, hh, dv, u, y, v, col, kk) => (along ? k.box(lu, hh, dv, u, y, v, col, kk) : k.box(dv, hh, lu, v, y, u, col, kk));
    const G = (lu, hh, dv, u, y, v, col, kk) => (along ? kg.box(lu, hh, dv, u, y, v, col, kk) : kg.box(dv, hh, lu, v, y, u, col, kk));
    B(L, top, 0.9, 0, 0, 0, c, 0.9); B(L, 0.22, 1.04, 0, 0, 0, c, 0.6); B(L, 0.08, 1.0, 0, top * 0.62, 0, c, 1.25); B(L, 0.1, 1.06, 0, top - 0.1, 0, c, 1.15);
    for (let i = 0; i < L; i++) {
      const u = -L / 2 + i + 0.5;
      for (const sd of [-1, 1]) {
        B(0.46, 0.34, 0.14, u, top, sd * 0.45, c, 1.0);                                            // merlon
        const cap = new THREE.ConeGeometry(0.2, 0.22, 4); cap.rotateY(Math.PI / 4); cap.translate(along ? u : sd * 0.45, top + 0.45, along ? sd * 0.45 : u); k.add(cap, c, 1.2);
        B(0.3, 0.86, 0.04, u, 0.26, sd * 0.46, 0x0c0b10, 1);                                       // the lancet's recess
        const ar = new THREE.ConeGeometry(0.21, 0.26, 4); ar.rotateY(Math.PI / 4); ar.scale(along ? 1 : 0.2, 1, along ? 0.2 : 1); ar.translate(along ? u : sd * 0.46, 1.25, along ? sd * 0.46 : u); k.add(ar, 0x0c0b10);
        G(0.1, 0.6, 0.02, u, 0.4, sd * 0.485, i % 3 === 1 ? 0xc8305a : 0x7a4aff, 0.8);
      }
      if (i % 2 === 0) for (const sd of [-1, 1]) {
        B(0.28, top + 0.15, 0.3, u - 0.5 + 0.14, 0, sd * 0.58, c, 0.78); B(0.34, 0.3, 0.4, u - 0.5 + 0.14, 0, sd * 0.6, c, 0.6);
        const pin = new THREE.ConeGeometry(0.16, 0.7, 4); pin.rotateY(Math.PI / 4); pin.translate(along ? u - 0.36 : sd * 0.58, top + 0.5, along ? sd * 0.58 : u - 0.36); k.add(pin, c, 1.1);
      }
    }
  }),
  // an inner wall: thinner, with pointed niches and an iron cresting
  manorGothicWall: (def, w, h) => piece(`gwall:${w}x${h}`, (k, kg) => {
    const Hh = 1.9, along = w >= h, L = Math.max(w, h), c = def.color;
    const B = (lu, hh, dv, u, y, v, col, kk) => (along ? k.box(lu, hh, dv, u, y, v, col, kk) : k.box(dv, hh, lu, v, y, u, col, kk));
    B(L, Hh, 0.6, 0, 0, 0, c, 0.92); B(L, 0.2, 0.74, 0, 0, 0, c, 0.6); B(L, 0.1, 0.72, 0, Hh, 0, c, 1.25); B(L, 0.06, 0.66, 0, 1.2, 0, c, 1.2);
    for (let i = 0; i < L; i++) {
      const u = -L / 2 + i + 0.5;
      for (const sd of [-1, 1]) {
        B(0.5, 0.8, 0.04, u, 0.3, sd * 0.3, 0x100e14, 1);
        const ar = new THREE.ConeGeometry(0.35, 0.34, 4); ar.rotateY(Math.PI / 4); ar.scale(along ? 1 : 0.16, 1, along ? 0.16 : 1); ar.translate(along ? u : sd * 0.3, 1.27, along ? sd * 0.3 : u); k.add(ar, 0x100e14);
      }
      const sp = new THREE.ConeGeometry(0.06, 0.32, 4); sp.translate(along ? u : 0, Hh + 0.26, along ? 0 : u); k.add(sp, IRON, 1.4);
      const sp2 = new THREE.ConeGeometry(0.04, 0.2, 4); sp2.translate(along ? u + 0.5 : 0, Hh + 0.2, along ? 0 : u + 0.5); k.add(sp2, IRON, 1.4);
      if (i % 4 === 1) for (const sd of [-1, 1]) { B(0.06, 0.06, 0.16, u, 1.45, sd * 0.38, BRASS, 1); (along ? kg.ball(0.06, u, 1.6, sd * 0.44, FLAME) : kg.ball(0.06, sd * 0.44, 1.6, u, FLAME)); }
    }
  }),
  // a corner tower: buttressed, crowned with four spires round an open fighting top
  manorGothicTower: (def, w, h) => piece(`gtower:${w}x${h}`, (k, kg) => {
    const top = LEVEL_H * 3, c = def.color;
    k.box(w, top, h, 0, 0, 0, c, 0.9).box(w + 0.16, 0.3, h + 0.16, 0, 0, 0, c, 0.6).box(w + 0.12, 0.12, h + 0.12, 0, top - 0.12, 0, c, 1.2).box(w + 0.06, 0.08, h + 0.06, 0, top * 0.5, 0, c, 1.25);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x = sx * (w / 2 - 0.1), z = sz * (h / 2 - 0.1);
      k.box(0.5, top + 0.5, 0.5, x, 0, z, c, 0.75);
      const sp = new THREE.ConeGeometry(0.34, 1.9, 6); sp.translate(x, top + 1.45, z); k.add(sp, 0x1a1a24, 1.1);
      k.cyl(0.02, 0.02, 0.4, x, top + 2.3, z, IRON, 1.5, 4);
      kg.ball(0.05, x, top + 2.72, z, 0x9a6aff);
    }
    for (let i = -1; i <= 1; i++) for (const sd of [-1, 1]) {
      k.box(0.5, 0.36, 0.16, i * 0.8, top, sd * (h / 2 - 0.08), c, 1).box(0.16, 0.36, 0.5, sd * (w / 2 - 0.08), top, i * 0.8, c, 1);
      k.box(0.34, 1.3, 0.04, i * 0.8, top * 0.55 - 0.65, sd * (h / 2 + 0.01), 0x0c0b10).box(0.04, 1.3, 0.34, sd * (w / 2 + 0.01), top * 0.55 - 0.65, i * 0.8, 0x0c0b10);
      kg.box(0.12, 1.0, 0.02, i * 0.8, top * 0.55 - 0.5, sd * (h / 2 + 0.03), i ? 0x7a4aff : 0xc8305a, 0.85).box(0.02, 1.0, 0.12, sd * (w / 2 + 0.03), top * 0.55 - 0.5, i * 0.8, i ? 0x7a4aff : 0xc8305a, 0.85);
    }
  }),
  // the great door: iron-bound oak between piers, a rose window over a pointed arch
  manorGothicGate: (def, w, h) => piece(`ggate:${w}x${h}`, (k, kg) => {
    const top = LEVEL_H * 2, along = w >= h, L = Math.max(w, h), c = 0x26242c;
    const B = (lu, hh, dv, u, y, v, col, kk) => (along ? k.box(lu, hh, dv, u, y, v, col, kk) : k.box(dv, hh, lu, v, y, u, col, kk));
    for (const sd of [-1, 1]) {
      B(0.4, top + 1.3, 1.1, sd * (L / 2 - 0.2), 0, 0, c, 0.85);
      const pin = new THREE.ConeGeometry(0.3, 1.1, 4); pin.rotateY(Math.PI / 4); pin.translate(along ? sd * (L / 2 - 0.2) : 0, top + 1.85, along ? 0 : sd * (L / 2 - 0.2)); k.add(pin, c, 1.15);
    }
    B(L, 1.2, 0.9, 0, top, 0, c, 0.95); B(L - 0.8, top - 0.05, 0.16, 0, 0, 0, def.color, 0.55);
    for (let i = 0; i < 5; i++) B(0.05, top - 0.15, 0.2, -L / 2 + 0.6 + (i * (L - 1.2)) / 4, 0, 0, IRON, 1.3);
    B(L - 0.8, 0.07, 0.2, 0, 0.5, 0, IRON, 1.3); B(L - 0.8, 0.07, 0.2, 0, 1.15, 0, IRON, 1.3);
    const gab = new THREE.ConeGeometry(L * 0.55, 0.9, 4); gab.rotateY(Math.PI / 4); gab.scale(along ? 1 : 0.6, 1, along ? 0.6 : 1); gab.translate(0, top + 1.65, 0); k.add(gab, c, 1.05);
    for (const sd of [-1, 1]) { const g = new THREE.CylinderGeometry(0.36, 0.36, 0.06, 10); if (along) g.rotateX(Math.PI / 2); else g.rotateZ(Math.PI / 2); g.translate(along ? 0 : sd * 0.47, top + 0.6, along ? sd * 0.47 : 0); kg.add(g, 0x8a4aff); }
    for (const sd of [-1, 1]) for (const sv of [-1, 1]) (along ? kg.ball(0.07, sd * (L / 2 - 0.2), 1.3, sv * 0.6, FLAME) : kg.ball(0.07, sv * 0.6, 1.3, sd * (L / 2 - 0.2), FLAME));
  }),
  // ---- the bathhouse's finer pieces ----
  // a great fountain: an eight-sided basin, two bowls on a stem, a figure with a ewer, jets and falling veils
  manorGrandFountain: (def, w, h) => piece(`gfount:${w}`, (k, kg) => {
    const R = Math.min(w, h) / 2 - 0.08, c = def.color;
    k.cyl(R, R + 0.1, 0.5, 0, 0, 0, c, 0.9, 8).cyl(R + 0.06, R + 0.06, 0.08, 0, 0.5, 0, c, 1.3, 8).cyl(0.36, 0.5, 0.7, 0, 0, 0, c, 1.0, 8).cyl(0.2, 0.3, 0.9, 0, 0.7, 0, c, 1.1, 8);
    kg.cyl(R - 0.12, R - 0.12, 0.02, 0, 0.44, 0, 0x2aa8c0, 1, 8);
    const bowl = (r, y) => { const g = new THREE.SphereGeometry(r, 14, 6, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45); g.translate(0, y + r * 0.9, 0); k.add(g, c, 1.15); kg.cyl(r * 0.8, r * 0.8, 0.02, 0, y + r * 0.72, 0, 0x3ac8d8, 1, 12); };
    bowl(0.95, 0.7); bowl(0.55, 1.5);
    k.cyl(0.1, 0.16, 0.6, 0, 1.9, 0, c, 1.1, 6).cyl(0.11, 0.09, 0.5, 0, 2.5, 0, 0xb8b4bc, 1, 6).ball(0.1, 0, 3.1, 0, 0xb8b4bc).cyl(0.06, 0.09, 0.2, 0.16, 2.85, 0, BRASS, 1.2, 6);
    const dr = new THREE.ConeGeometry(0.2, 0.55, 7); dr.translate(0, 2.3, 0); k.add(dr, 0xb8b4bc, 0.9);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, cx = Math.cos(a), cz = Math.sin(a);
      kg.cyl(0.03, 0.05, 0.75, cx * 0.5, 1.1, cz * 0.5, 0xbfefff, 0.9, 4).cyl(0.04, 0.07, 0.7, cx * 0.88, 0.46, cz * 0.88, 0xbfefff, 0.9, 4);
      for (let j = 0; j < 4; j++) kg.ball(0.04, cx * (R - 0.3 - j * 0.12), 0.5 + Math.sin((j + 1) * 0.7) * 0.5, cz * (R - 0.3 - j * 0.12), 0xe8fbff);
      const g = new THREE.DodecahedronGeometry(0.13, 0); g.translate(cx * (R + 0.02), 0.62, cz * (R + 0.02)); k.add(g, i % 2 ? c : BRASS, 1.2);
    }
    kg.ball(0.07, 0.22, 2.8, 0, 0xe8fbff).ball(0.05, 0.27, 2.62, 0, 0xbfefff);
  }),
  // a wall fountain: a horned mask spilling into a shell basin
  manorWallFountain: (def) => piece('wfount', (k, kg) => {
    const c = def.color;
    k.box(0.9, 2.1, 0.22, 0, 0, -0.36, c, 0.9).box(1.0, 0.14, 0.3, 0, 2.1, -0.36, c, 1.2);
    const ar = new THREE.ConeGeometry(0.5, 0.5, 4); ar.rotateY(Math.PI / 4); ar.scale(1, 1, 0.3); ar.translate(0, 2.48, -0.36); k.add(ar, c, 1.1);
    k.ball(0.2, 0, 1.4, -0.22, 0x8a8890);
    for (const sx of [-1, 1]) { const hn = new THREE.ConeGeometry(0.06, 0.3, 5); hn.rotateZ(-sx * 0.7); hn.translate(sx * 0.2, 1.62, -0.22); k.add(hn, 0x8a8890, 0.8); kg.ball(0.03, sx * 0.08, 1.45, -0.04, EYE); }
    const g = new THREE.SphereGeometry(0.46, 12, 6, 0, Math.PI, Math.PI * 0.5, Math.PI * 0.5); g.translate(0, 0.72, -0.24); k.add(g, c, 1.2);
    k.cyl(0.14, 0.2, 0.3, 0, 0, -0.1, c, 0.8, 6);
    kg.box(0.1, 0.62, 0.05, 0, 0.7, -0.08, 0xbfefff, 0.9).cyl(0.36, 0.36, 0.02, 0, 0.68, 0.0, 0x3ac8d8, 1, 10).ball(0.06, 0.1, 0.72, 0.1, 0xe8fbff).ball(0.05, -0.12, 0.72, 0.05, 0xe8fbff);
  }),
  // statuary: a gargoyle, a veiled nymph with an urn, a winged mourner, an obelisk with a star
  manorStatuary: (def, w, h, place) => { const v = vOf(place, 4); return piece(`statuary:${v}`, (k, kg) => {
    const c = def.color, M = 0x9a98a2;
    k.box(0.8, 0.16, 0.8, 0, 0, 0, c, 0.7).box(0.62, 0.6, 0.62, 0, 0.16, 0, c, 0.95).box(0.74, 0.1, 0.74, 0, 0.76, 0, c, 1.25).box(0.3, 0.02, 0.012, 0, 0.5, 0.315, BRASS, 1.2);
    if (v === 0) {
      k.box(0.36, 0.42, 0.5, 0, 0.86, -0.04, M, 0.75).ball(0.17, 0, 1.32, 0.2, M, 0.8);
      for (const sx of [-1, 1]) { const wg = new THREE.ConeGeometry(0.3, 0.9, 3); wg.rotateZ(-sx * 0.5); wg.scale(0.25, 1, 1); wg.translate(sx * 0.3, 1.5, -0.2); k.add(wg, M, 0.65); const hn = new THREE.ConeGeometry(0.04, 0.2, 4); hn.translate(sx * 0.1, 1.52, 0.18); k.add(hn, M, 0.6); kg.ball(0.03, sx * 0.07, 1.35, 0.35, EYE); k.box(0.1, 0.3, 0.12, sx * 0.16, 0.86, 0.26, M, 0.7); }
    } else if (v === 1) {
      const dr = new THREE.ConeGeometry(0.3, 1.25, 9); dr.translate(0, 1.48, 0); k.add(dr, M, 0.95);
      k.cyl(0.13, 0.17, 0.4, 0, 1.75, 0, M, 1, 8).ball(0.13, 0, 2.28, 0, M, 1.05);
      const veil = new THREE.SphereGeometry(0.17, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.6); veil.translate(0, 2.3, -0.02); k.add(veil, M, 0.85);
      k.cyl(0.1, 0.06, 0.24, 0.24, 1.75, 0.1, BRASS, 1.2, 7); kg.box(0.04, 0.9, 0.04, 0.3, 0.86, 0.14, 0xbfefff, 0.85);
    } else if (v === 2) {
      const dr = new THREE.ConeGeometry(0.28, 1.2, 8); dr.translate(0, 1.46, 0); k.add(dr, M, 0.9);
      k.ball(0.13, 0, 2.16, 0.05, M, 1);
      for (const sx of [-1, 1]) { const wg = new THREE.ConeGeometry(0.34, 1.5, 3); wg.rotateZ(sx * 2.7); wg.scale(0.22, 1, 1); wg.translate(sx * 0.3, 1.75, -0.18); k.add(wg, M, 0.8); }
      k.box(0.3, 0.08, 0.1, 0, 1.75, 0.2, M, 0.9);
    } else {
      const ob = new THREE.CylinderGeometry(0.1, 0.24, 1.7, 4); ob.rotateY(Math.PI / 4); ob.translate(0, 1.71, 0); k.add(ob, c, 1.1);
      const tip = new THREE.ConeGeometry(0.14, 0.26, 4); tip.rotateY(Math.PI / 4); tip.translate(0, 2.69, 0); k.add(tip, BRASS, 1.3);
      kg.ball(0.09, 0, 2.98, 0, 0xb8c8ff); k.ring(0.17, 0.014, 0, 2.98, 0, 0.5, 0.3, BRASS, 1.3);
    }
  }); },
  // a steaming urn of scented water on a pedestal
  manorUrn: (def) => piece('urn', (k, kg) => {
    k.cyl(0.3, 0.36, 0.3, 0, 0, 0, def.color, 0.8, 8).cyl(0.12, 0.2, 0.2, 0, 0.3, 0, BRASS, 1, 8);
    const g = new THREE.SphereGeometry(0.36, 12, 8); g.scale(1, 1.15, 1); g.translate(0, 0.86, 0); k.add(g, BRASS, 0.9);
    k.cyl(0.26, 0.2, 0.16, 0, 1.2, 0, BRASS, 1.2, 10).ring(0.2, 0.03, 0.4, 0.95, 0, 0, 0, BRASS, 1.2).ring(0.2, 0.03, -0.4, 0.95, 0, 0, 0, BRASS, 1.2);
    kg.cyl(0.22, 0.22, 0.02, 0, 1.35, 0, 0xb04ae8, 1, 10);
  }),
  // a floor mosaic: a bordered field of small tiles round a many-pointed star
  manorMosaic: (def, w, h) => piece(`mosaic:${w}x${h}`, (k) => {
    const T = [0x1a1a2e, 0x2a1a4a, 0x14303a, 0x3a1424, 0x24242c];
    k.box(w, 0.03, h, 0, 0, 0, def.color, 0.9);
    k.box(w - 0.2, 0.012, 0.1, 0, 0.03, -h / 2 + 0.15, BRASS, 1.2).box(w - 0.2, 0.012, 0.1, 0, 0.03, h / 2 - 0.15, BRASS, 1.2).box(0.1, 0.012, h - 0.2, -w / 2 + 0.15, 0.03, 0, BRASS, 1.2).box(0.1, 0.012, h - 0.2, w / 2 - 0.15, 0.03, 0, BRASS, 1.2);
    const nx = Math.round((w - 0.6) * 2), nz = Math.round((h - 0.6) * 2);
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) k.box(0.44, 0.012, 0.44, -(w - 0.6) / 2 + (i + 0.5) * 0.5, 0.03, -(h - 0.6) / 2 + (j + 0.5) * 0.5, T[Math.floor(hash(i, j, w * 7 + h) * T.length)], 1.5);
    const r = Math.min(w, h) * 0.34;
    for (let i = 0; i < 4; i++) { const g = new THREE.BoxGeometry(r * 1.4, 0.014, r * 1.4); g.rotateY((i * Math.PI) / 8); g.translate(0, 0.05 + i * 0.002, 0); k.add(g, i % 2 ? BRASS : 0x6a3aa8, 1.1 + i * 0.1); }
    const g = new THREE.CylinderGeometry(r * 0.42, r * 0.42, 0.02, 16); g.translate(0, 0.07, 0); k.add(g, 0xd8dcf0, 0.9);
  }),
  // where the spring comes up: a boil of bubbles on the water
  manorBubbler: () => piece('bubbler', (k, kg) => {
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.1 + 0.05 * (i % 4); kg.ball(0.05 + 0.03 * (i % 3), Math.cos(a) * r * 2.2, 0.03 + 0.02 * (i % 2), Math.sin(a) * r * 2.2, i % 2 ? 0xd8fbff : 0x9ae8f0, 0.9); }
    const g = new THREE.TorusGeometry(0.42, 0.02, 4, 18); g.rotateX(Math.PI / 2); g.translate(0, 0.02, 0); kg.add(g, 0x9ae8f0, 0.7);
    k.box(0.02, 0.02, 0.02, 0, -0.3, 0, 0x101014);
  }),
  // a water wall: a tall slab of black stone with a veil of water down both faces into a trough
  manorCascade: (def, w, h) => piece(`cascade:${w}x${h}`, (k, kg) => {
    const along = w >= h, L = Math.max(w, h), Hh = 2.8, c = def.color;
    const B = (K2, lu, hh, dv, u, y, v, col, kk) => (along ? K2.box(lu, hh, dv, u, y, v, col, kk) : K2.box(dv, hh, lu, v, y, u, col, kk));
    B(k, L - 0.1, Hh, 0.4, 0, 0, 0, c, 0.9); B(k, L, 0.16, 0.56, 0, Hh, 0, c, 1.25); B(k, L, 0.3, 0.96, 0, 0, 0, c, 0.75);
    for (const sd of [-1, 1]) {
      B(kg, L - 0.5, Hh - 0.3, 0.03, 0, 0.3, sd * 0.22, 0x5ac0dc, 0.75);
      for (let i = 0; i < L * 3; i++) B(kg, 0.06, Hh - 0.4 - 0.5 * hash(i, sd + 2, L), 0.02, -L / 2 + 0.3 + (i + 0.5) * ((L - 0.6) / (L * 3)), 0.3, sd * 0.24, 0xd8f6ff, 0.9);
      B(kg, L - 0.3, 0.03, 0.22, 0, 0.3, sd * 0.34, 0x3ac8d8, 0.9);
      for (let i = 0; i < L * 2; i++) (along ? kg.ball(0.09, -L / 2 + 0.3 + i * 0.5, 0.36, sd * 0.3, 0xe8fbff) : kg.ball(0.09, sd * 0.3, 0.36, -L / 2 + 0.3 + i * 0.5, 0xe8fbff));
    }
    for (const sd of [-1, 1]) { const pin = new THREE.ConeGeometry(0.18, 0.6, 4); pin.rotateY(Math.PI / 4); pin.translate(along ? sd * (L / 2 - 0.2) : 0, Hh + 0.46, along ? 0 : sd * (L / 2 - 0.2)); k.add(pin, c, 1.2); }
  }),
  // a brazier of scented coals on a tripod
  manorBrazier: (def) => piece('brazier', (k, kg) => {
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; const g = new THREE.CylinderGeometry(0.025, 0.035, 1.0, 5); g.rotateZ(Math.cos(a) * 0.22); g.rotateX(-Math.sin(a) * 0.22); g.translate(Math.cos(a) * 0.2, 0.5, Math.sin(a) * 0.2); k.add(g, IRON, 1.4); }
    const g = new THREE.SphereGeometry(0.34, 10, 6, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5); g.translate(0, 1.2, 0); k.add(g, def.color, 1.2);
    k.ring(0.33, 0.03, 0, 1.2, 0, Math.PI / 2, 0, BRASS, 1.2);
    for (let i = 0; i < 6; i++) kg.ball(0.09, Math.cos(i * 1.1) * 0.16, 1.2 + (i % 2) * 0.05, Math.sin(i * 1.1) * 0.16, i % 2 ? 0xff5a1a : FLAME);
    kg.ball(0.07, 0, 1.4, 0, 0xfff0b0);
  }),
  // a clustered column of dark marble: four shafts round a core, banded in brass, a carved capital
  manorPillar: (def) => piece('gpillar', (k) => {
    const c = def.color;
    k.box(0.9, 0.18, 0.9, 0, 0, 0, c, 0.7).cyl(0.36, 0.42, 0.2, 0, 0.18, 0, c, 1.0, 8).cyl(0.22, 0.24, 2.7, 0, 0.38, 0, c, 1.15, 8);
    for (let i = 0; i < 4; i++) { const a = i * (Math.PI / 2) + Math.PI / 4; k.cyl(0.09, 0.1, 2.7, Math.cos(a) * 0.24, 0.38, Math.sin(a) * 0.24, c, 0.9, 6); }
    k.cyl(0.33, 0.33, 0.07, 0, 1.2, 0, BRASS, 1.2, 10).cyl(0.33, 0.33, 0.07, 0, 2.2, 0, BRASS, 1.2, 10);
    k.cyl(0.5, 0.3, 0.34, 0, 3.08, 0, c, 1.25, 8).box(0.98, 0.14, 0.98, 0, 3.42, 0, c, 0.95);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const g = new THREE.ConeGeometry(0.07, 0.22, 4); g.translate(Math.cos(a) * 0.42, 3.2, Math.sin(a) * 0.42); k.add(g, c, 1.4); }
  }),
  // ---- the Subterranean Vault ----
  // the Circular Astrolabe Vault Door: a great brass wheel of rings and gear teeth set in a stone frame
  manorVaultDoor: (def, w, h) => piece(`vdoor:${w}x${h}`, (k, kg) => {
    const along = w >= h, L = Math.max(w, h), R = 1.75, CY = 1.85, c = 0x26242c;
    const B = (lu, hh, dv, u, y, v, col, kk) => (along ? k.box(lu, hh, dv, u, y, v, col, kk) : k.box(dv, hh, lu, v, y, u, col, kk));
    const disc = (K2, r0, th, off, col, kk, seg = 28) => { const g = new THREE.CylinderGeometry(r0, r0, th, seg); if (along) g.rotateX(Math.PI / 2); else g.rotateZ(Math.PI / 2); g.translate(along ? 0 : off, CY, along ? off : 0); K2.add(g, col, kk); };
    for (const sd of [-1, 1]) B(0.5, 4.1, 1.2, sd * (L / 2 + 0.2), 0, 0, c, 0.85);
    B(L + 0.9, 0.5, 1.2, 0, 3.75, 0, c, 1.0); B(L + 0.9, 0.12, 1.3, 0, 0, 0, c, 0.6);
    disc(k, R, 0.34, 0, def.color, 0.75); disc(k, R * 0.86, 0.44, 0, def.color, 1.05); disc(k, R * 0.55, 0.54, 0, 0x3a3842, 1.1); disc(k, R * 0.3, 0.66, 0, def.color, 1.25, 12);
    for (const sd of [-1, 1]) { disc(kg, R * 0.7, 0.02, sd * 0.235, 0x6a3aff, 0.55); disc(k, R * 0.66, 0.03, sd * 0.24, def.color, 0.9); disc(kg, 0.16, 0.04, sd * 0.35, 0xb8c8ff, 1, 8); }
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2, u = Math.cos(a) * (R + 0.08), y = CY + Math.sin(a) * (R + 0.08);
      const g = new THREE.BoxGeometry(0.2, 0.26, 0.3); g.rotateZ(a - Math.PI / 2); if (!along) g.rotateY(Math.PI / 2); g.translate(along ? u : 0, y, along ? 0 : u); k.add(g, def.color, 0.9);
      if (i % 5 === 0) for (const sd of [-1, 1]) { const uu = Math.cos(a + 0.3) * R * 0.7, yy = CY + Math.sin(a + 0.3) * R * 0.7; (along ? kg.ball(0.07, uu, yy, sd * 0.3, 0xc8a0ff) : kg.ball(0.07, sd * 0.3, yy, uu, 0xc8a0ff)); }
    }
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI; const g = new THREE.BoxGeometry(R * 1.7, 0.09, 0.5); g.rotateZ(a); if (!along) g.rotateY(Math.PI / 2); g.translate(0, CY, 0); k.add(g, IRON, 1.6); }
  }),
  // the Private Brass Elevator: a cage on its platform, the winding gear above
  manorElevator: (def, w, h) => piece(`lift:${w}x${h}`, (k, kg) => {
    const c = def.color, Hh = 3.4;
    k.box(w - 0.2, 0.2, h - 0.2, 0, 0, 0, 0x2a2428, 1).box(w - 0.5, 0.05, h - 0.5, 0, 0.2, 0, c, 0.6).box(w - 0.1, 0.16, h - 0.1, 0, Hh, 0, c, 0.9);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.cyl(0.1, 0.12, Hh, sx * (w / 2 - 0.25), 0.2, sz * (h / 2 - 0.25), c, 1.1, 8);
    for (let i = 1; i < w * 2; i++) { const x = -w / 2 + 0.25 + i * ((w - 0.5) / (w * 2)); k.box(0.04, Hh - 0.3, 0.04, x, 0.3, -h / 2 + 0.25, c, 1.2); if (Math.abs(x) > 0.8) k.box(0.04, Hh - 0.3, 0.04, x, 0.3, h / 2 - 0.25, c, 1.2); }
    for (let i = 1; i < h * 2; i++) for (const sx of [-1, 1]) k.box(0.04, Hh - 0.3, 0.04, sx * (w / 2 - 0.25), 0.3, -h / 2 + 0.25 + i * ((h - 0.5) / (h * 2)), c, 1.2);
    for (const y of [1.2, 2.4]) k.ring(Math.min(w, h) / 2 - 0.3, 0.03, 0, y, 0, Math.PI / 2, 0, c, 1.3);
    k.ring(0.7, 0.09, -0.5, Hh + 0.75, 0, 0, 0, c, 0.9).ring(0.45, 0.07, 0.6, Hh + 0.6, 0, 0, 0, c, 1.1).cyl(0.03, 0.03, 4, 0, Hh + 0.2, 0, IRON, 1.5, 4);
    kg.ball(0.14, 0, Hh - 0.25, 0, 0xfff0b0).ball(0.06, -0.5, Hh + 0.75, 0.1, 0xb8c8ff);
  }),
  manorBullion: (def, w, h) => piece(`bullion:${w}x${h}`, (k) => {
    const ax = w >= h;
    for (let l = 0; l < 4; l++) for (let i = 0; i < 5 - l; i++) for (let j = 0; j < 2; j++) { const u = -0.72 + l * 0.18 + i * 0.36, v = -0.2 + j * 0.4; k.box(ax ? 0.32 : 0.36, 0.13, ax ? 0.36 : 0.32, ax ? u : v, l * 0.14, ax ? v : u, def.color, 0.85 + 0.25 * hash(l, i, j)); }
    k.box(ax ? 1.9 : 0.9, 0.05, ax ? 0.9 : 1.9, 0, -0.02, 0, 0x2a1c14);
  }),
  manorGemChest: (def) => piece('gemchest', (k, kg) => {
    k.box(0.8, 0.42, 0.56, 0, 0, 0, 0x3a2418, 1).box(0.84, 0.06, 0.6, 0, 0.16, 0, BRASS, 1.1).box(0.1, 0.42, 0.6, -0.3, 0, 0, BRASS, 1).box(0.1, 0.42, 0.6, 0.3, 0, 0, BRASS, 1);
    const lid = new THREE.CylinderGeometry(0.28, 0.28, 0.8, 10, 1, false, 0, Math.PI); lid.rotateZ(Math.PI / 2); lid.rotateX(-1.9); lid.translate(0, 0.55, -0.34); k.add(lid, 0x3a2418, 0.9);
    const G = [0xff3a5a, 0x3ad8a8, 0x4a8aff, 0xe8c040, 0xc86aff, 0xffffff];
    for (let i = 0; i < 12; i++) { const g = new THREE.OctahedronGeometry(0.07 + 0.03 * hash(i, 3)); g.translate((hash(i, 1) - 0.5) * 0.6, 0.44 + 0.08 * hash(i, 7), (hash(i, 2) - 0.5) * 0.4); kg.add(g, G[i % G.length], 0.9); }
    for (let i = 0; i < 5; i++) k.cyl(0.05, 0.05, 0.015, 0.5 + 0.08 * hash(i, 4), 0.01, (hash(i, 5) - 0.5) * 0.6, 0xe8c040, 1, 8);
  }),
  manorStrongbox: (def, w, h) => piece('strongbox', (k, kg) => {
    k.box(1.7, 2.0, 1.5, 0, 0, 0, def.color, 0.9).box(1.8, 0.14, 1.6, 0, 0, 0, def.color, 0.6).box(1.8, 0.12, 1.6, 0, 2.0, 0, def.color, 1.2).box(1.4, 1.7, 0.06, 0, 0.16, 0.76, def.color, 1.25);
    for (const x of [-0.75, 0.75]) for (const y of [0.2, 1.0, 1.8]) for (const z of [-0.7, 0.7]) k.ball(0.06, x, y, z, BRASS, 1.2);
    const d = new THREE.CylinderGeometry(0.3, 0.3, 0.08, 16); d.rotateX(Math.PI / 2); d.translate(0, 1.1, 0.83); k.add(d, BRASS, 1.1);
    for (let i = 0; i < 4; i++) { const g = new THREE.BoxGeometry(0.75, 0.05, 0.05); g.rotateZ((i * Math.PI) / 4); g.translate(0, 1.1, 0.88); k.add(g, BRASS, 1.3); }
    kg.ball(0.05, 0, 1.1, 0.92, 0x8a5aff);
  }),
  // a relic under glass on a plinth
  manorDisplay: (def, w, h, place) => { const v = vOf(place, 5); return piece(`display:${v}`, (k, kg) => {
    k.box(0.8, 0.9, 0.8, 0, 0, 0, def.color, 0.9).box(0.9, 0.08, 0.9, 0, 0.9, 0, BRASS, 1.1).box(0.9, 0.06, 0.9, 0, 1.75, 0, BRASS, 1.1);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(0.04, 0.8, 0.04, sx * 0.41, 0.97, sz * 0.41, BRASS, 1.2);
    k.box(0.5, 0.05, 0.5, 0, 0.98, 0, BLOOD, 1.3);
    const col = [0xe8c040, 0x3ad8a8, 0xc86aff, 0xff5a6a, 0xb8c8ff][v];
    if (v === 0) { k.ring(0.16, 0.035, 0, 1.22, 0, Math.PI / 2, 0, 0xe8c040, 1.2); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; const g = new THREE.ConeGeometry(0.03, 0.14, 4); g.translate(Math.cos(a) * 0.16, 1.32, Math.sin(a) * 0.16); k.add(g, 0xe8c040, 1.2); } kg.ball(0.04, 0.16, 1.24, 0, 0xff3a5a); }
    else if (v === 1) { const g = new THREE.OctahedronGeometry(0.2); g.scale(1, 1.4, 1); g.translate(0, 1.36, 0); kg.add(g, col, 0.9); }
    else if (v === 2) { k.cyl(0.04, 0.1, 0.08, 0, 1.03, 0, BRASS, 1, 6).cyl(0.02, 0.02, 0.22, 0, 1.1, 0, BRASS, 1, 5); const g = new THREE.SphereGeometry(0.16, 10, 8); g.translate(0, 1.44, 0); kg.add(g, col, 0.8); }
    else if (v === 3) { k.box(0.06, 0.5, 0.02, 0, 1.05, 0, 0xd8dce4, 1.2).box(0.22, 0.04, 0.04, 0, 1.12, 0, 0xe8c040, 1).cyl(0.02, 0.02, 0.1, 0, 1.0, 0, BLOOD, 1, 5); kg.ball(0.03, 0, 1.14, 0.03, col); }
    else { k.ball(0.15, 0, 1.2, 0, BONE, 1).box(0.16, 0.1, 0.16, 0, 1.02, 0.02, BONE, 0.9); kg.ball(0.03, -0.05, 1.22, 0.13, 0x8aff6a).ball(0.03, 0.05, 1.22, 0.13, 0x8aff6a); }
    kg.box(0.78, 0.02, 0.78, 0, 1.74, 0, 0xb8dce8, 0.35);
  }); },
  manorReliquary: (def) => piece('reliquary', (k, kg) => {
    const g0 = 0xe8c040;
    k.box(1.6, 0.5, 1.2, 0, 0, 0, 0x26242c, 1).box(1.3, 0.9, 0.8, 0, 0.5, 0, g0, 0.8).box(1.4, 0.08, 0.9, 0, 1.4, 0, g0, 1.1);
    const roof = new THREE.ConeGeometry(0.85, 0.7, 4); roof.rotateY(Math.PI / 4); roof.scale(1, 1, 0.62); roof.translate(0, 1.83, 0); k.add(roof, g0, 0.95);
    for (const sx of [-1, 1]) { const pin = new THREE.ConeGeometry(0.08, 0.6, 4); pin.translate(sx * 0.62, 1.75, 0); k.add(pin, g0, 1.2); }
    k.box(0.04, 0.4, 0.04, 0, 2.15, 0, g0, 1.2).box(0.24, 0.04, 0.04, 0, 2.4, 0, g0, 1.2);
    for (let i = 0; i < 4; i++) { kg.box(0.16, 0.5, 0.02, -0.45 + i * 0.3, 0.7, 0.41, [0xff3a5a, 0x3ad8a8, 0x4a8aff, 0xc86aff][i], 0.8); kg.box(0.16, 0.5, 0.02, -0.45 + i * 0.3, 0.7, -0.41, [0xc86aff, 0x4a8aff, 0x3ad8a8, 0xff3a5a][i], 0.8); }
    candle(k, kg, -0.7, 0.5, 0.45); candle(k, kg, 0.7, 0.5, 0.45);
  }),
  // a framed painting on a stand, lit by its own lamp
  manorPainting: (def, w, h, place) => { const v = vOf(place, 4); return piece(`painting:${v}:${w}x${h}`, (k, kg) => {
    const ax = w >= h, P = [[0x1a2a4a, 0xc8a040, 0x6a1a2a], [0x2a1a3a, 0xd8d0c0, 0x1a3a2a], [0x3a1414, 0xe8c040, 0x14141c], [0x14303a, 0xb8c8ff, 0x3a2a1a]][v];
    const B = (K2, lu, hh, dv, u, y, v2, col, kk) => (ax ? K2.box(lu, hh, dv, u, y, v2, col, kk) : K2.box(dv, hh, lu, v2, y, u, col, kk));
    B(k, 1.8, 1.5, 0.1, 0, 0.7, 0, 0xb08a3a, 1.0); B(k, 1.56, 1.26, 0.12, 0, 0.82, 0, P[0], 1.2);
    for (const sd of [-1, 1]) { B(k, 1.0, 0.5, 0.02, -0.2, 0.86, sd * 0.065, P[2], 1.3); B(k, 0.4, 0.9, 0.02, 0.4, 0.95, sd * 0.07, P[1], 0.9); B(kg, 0.14, 0.14, 0.02, -0.5, 1.7, sd * 0.075, P[1], 0.9); }
    B(k, 0.08, 0.7, 0.3, -0.7, 0, 0, 0x2a1c14, 1); B(k, 0.08, 0.7, 0.3, 0.7, 0, 0, 0x2a1c14, 1); B(k, 0.5, 0.05, 0.3, 0, 2.3, 0, BRASS, 1); (ax ? kg.ball(0.06, 0, 2.26, 0, FLAME) : kg.ball(0.06, 0, 2.26, 0, FLAME));
  }); },
  // pigeonholes of scrolls and codices
  manorScrollRack: (def, w, h) => piece(`scrolls:${w}x${h}`, (k, kg) => {
    const ax = w >= h, L = Math.max(w, h) - 0.1;
    const B = (lu, hh, dv, u, y, v, col, kk) => (ax ? k.box(lu, hh, dv, u, y, v, col, kk) : k.box(dv, hh, lu, v, y, u, col, kk));
    B(L, 1.9, 0.6, 0, 0, 0, def.color, 0.75); B(L + 0.08, 0.08, 0.68, 0, 1.9, 0, def.color, 1.2);
    for (let r = 0; r < 5; r++) for (let i = 0; i < Math.round(L * 3); i++) {
      const u = -L / 2 + 0.17 + i * ((L - 0.34) / (Math.round(L * 3) - 1)), y = 0.16 + r * 0.36;
      for (const sd of [-1, 1]) { const g = new THREE.CylinderGeometry(0.07, 0.07, 0.1, 7); if (ax) g.rotateX(Math.PI / 2); else g.rotateZ(Math.PI / 2); g.translate(ax ? u : sd * 0.3, y + 0.08, ax ? sd * 0.3 : u); k.add(g, hash(i, r, sd + 2) > 0.3 ? 0xd8cfb0 : BOOKS[(i + r) % BOOKS.length], 0.9 + 0.2 * hash(i, r)); }
    }
    (ax ? kg.ball(0.05, L / 2 - 0.2, 2.06, 0, 0x8a5aff) : kg.ball(0.05, 0, 2.06, L / 2 - 0.2, 0x8a5aff));
  }),
  manorLectern: (def) => piece('lectern', (k, kg) => {
    k.box(0.5, 0.1, 0.5, 0, 0, 0, def.color, 0.8).cyl(0.07, 0.1, 1.0, 0, 0.1, 0, def.color, 1, 6);
    const top = new THREE.BoxGeometry(0.7, 0.06, 0.5); top.rotateX(0.5); top.translate(0, 1.2, 0); k.add(top, def.color, 1.1);
    for (const sx of [-1, 1]) { const pg = new THREE.BoxGeometry(0.28, 0.03, 0.4); pg.rotateX(0.5); pg.translate(sx * 0.15, 1.25, 0.01); k.add(pg, 0xe8e2d0, 1); }
    kg.ball(0.05, 0, 1.5, 0, 0xb8a0ff).ball(0.03, 0.12, 1.42, 0.05, 0xb8a0ff).ball(0.03, -0.1, 1.6, -0.03, 0xb8a0ff);
    candle(k, kg, 0.3, 1.3, -0.2);
  }),
  // a ward cut into the floor: rings and sigils that glow
  manorWard: (def, w, h) => piece(`ward:${w}x${h}`, (k, kg) => {
    const R = Math.min(w, h) / 2 - 0.1, col = def.color;
    for (const [r, t] of [[R, 0.035], [R * 0.72, 0.025], [R * 0.4, 0.02]]) { const g = new THREE.TorusGeometry(r, t, 4, 40); g.rotateX(Math.PI / 2); g.translate(0, 0.03, 0); kg.add(g, col, 0.9); }
    const n = R > 2 ? 12 : 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const g = new THREE.BoxGeometry(R * 0.26, 0.012, 0.035); g.rotateY(-a + (i % 2 ? 0.6 : -0.6)); g.translate(Math.cos(a) * R * 0.86, 0.03, Math.sin(a) * R * 0.86); kg.add(g, col, 1);
      const g2 = new THREE.BoxGeometry(R * 1.3, 0.01, 0.025); g2.rotateY(a); g2.translate(0, 0.03, 0); if (i < n / 2) kg.add(g2, col, 0.6);
      if (R > 2 && i % 3 === 0) { k.cyl(0.14, 0.2, 1.5, Math.cos(a) * R, 0, Math.sin(a) * R, 0x26242c, 1, 6); const cr = new THREE.OctahedronGeometry(0.16); cr.scale(1, 1.6, 1); cr.translate(Math.cos(a) * R, 1.85, Math.sin(a) * R); kg.add(cr, col, 1); }
    }
    k.box(0.02, 0.01, 0.02, 0, 0, 0, 0x101014);
  }),
});
