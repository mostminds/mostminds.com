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
/** build (or fetch) the geometry for a key, and wrap it in a group */
function piece(key, make, glass = null) {
  let c = cache.get(key);
  if (!c) { c = { geo: make(new Kit()).geo(), glass: glass ? glass() : null }; cache.set(key, c); }
  const g = new THREE.Group();
  g.add(new THREE.Mesh(c.geo, MAT));
  if (c.glass) {
    const m = new THREE.Mesh(c.glass, GLASS);
    Object.defineProperty(m, 'castShadow', { get: () => false, set() {} }); // glass throws no shadow
    m.renderOrder = 3;
    g.add(m);
    g.userData.noInstance = true;
  }
  return g;
}

const STONE = 0x8f8a80, WOOD = 0x6a4a2c, IRON = 0x2c2c30, BRASS = 0xb08a3a, LEAF = 0x2f5a2c, MARBLE = 0xd8d2c4;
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
