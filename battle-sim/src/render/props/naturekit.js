// Rocks and water for the land: moss-capped boulder clusters, and rock-pool waterfalls (a stack of weathered
// stone with a fall of water pouring off its lip into a clear pool ringed with stones and ferns).
//
//   scenery[key](seed)      -> a THREE.Object3D standing on y = 0, centred on its footprint
//   animateScenery(obj, t)  -> the water runs, the spray breathes (a no-op for anything else)
//
// The stones are lumpy, faceted and painted per face: warm grey sides, lichen flecks, moss on whatever faces
// the sky. Geometry is built once per variant and shared.
import * as THREE from 'three';

const cache = new Map();
const once = (k, make) => { if (!cache.has(k)) cache.set(k, make()); return cache.get(k); };
function rng(seed) { let a = ((seed >>> 0) * 2654435761 + 7) >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

let MATS = null;
function mats() {
  if (MATS) return MATS;
  // water that runs: a striped, soft-edged sheet whose stripes slide down
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128;
  const x = cv.getContext('2d');
  x.fillStyle = '#9fd8e0'; x.fillRect(0, 0, 64, 128);
  for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(255,255,255,${0.15 + Math.random() * 0.45})`; x.fillRect(Math.random() * 64, Math.random() * 128, 2 + Math.random() * 4, 10 + Math.random() * 30); }
  const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace;
  MATS = {
    stone: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }),
    fall: new THREE.MeshStandardMaterial({ map: tex, transparent: true, opacity: 0.82, roughness: 0.2, side: THREE.DoubleSide, depthWrite: false }),
    pool: new THREE.MeshStandardMaterial({ color: 0x3a9aa8, transparent: true, opacity: 0.78, roughness: 0.12, metalness: 0.1 }),
    foam: new THREE.MeshStandardMaterial({ color: 0xf4fbff, transparent: true, opacity: 0.75, roughness: 0.6, depthWrite: false }),
    leaf: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide, flatShading: true }),
    tex,
  };
  return MATS;
}

const C = (h) => new THREE.Color(h);
// what the stones of each land look like: their faces, what caps them, and the flecks on them
const STONES = {
  moss: { side: [C(0x9a8e7c), C(0x8a8070), C(0xa89c86), C(0x7e766a)], cap: [C(0x4f7a2a), C(0x5f8a30), C(0x3e6a24)], capAt: 0.72, capP: 0.7, fleck: C(0xc8c088) },
  sand: { side: [C(0xc89a62), C(0xb5844e), C(0xd4a872), C(0xa87648)], cap: [C(0xe0c08a), C(0xd8b47c)], capAt: 0.8, capP: 0.5, fleck: C(0x8a5a3a) },
  frost: { side: [C(0x8a929c), C(0x7a828e), C(0x9aa2ac), C(0x6a727e)], cap: [C(0xf2f6fa), C(0xe6eef6)], capAt: 0.5, capP: 0.95, fleck: C(0xc8d8e8) },
  basalt: { side: [C(0x2e2a2a), C(0x3a3434), C(0x262222), C(0x443c3a)], cap: [C(0x5a4a44)], capAt: 0.85, capP: 0.3, fleck: C(0xff6a20) },
};

/** one lumpy boulder of radius r, squashed by sy, painted per face */
function boulder(r, sy, R, P = STONES.moss) {
  const g = new THREE.IcosahedronGeometry(r, 1).toNonIndexed(), p = g.attributes.position;
  // push each corner in or out (the same corner in every face it belongs to)
  const bumps = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    if (!bumps.has(k)) bumps.set(k, 0.78 + R() * 0.4);
    const s = bumps.get(k);
    p.setXYZ(i, p.getX(i) * s, Math.max(-0.05, p.getY(i) * s * sy), p.getZ(i) * s);
  }
  g.computeVertexNormals();
  const n = g.attributes.normal, col = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let f = 0; f < p.count; f += 3) {
    const ny = (n.getY(f) + n.getY(f + 1) + n.getY(f + 2)) / 3;
    c.copy(P.side[Math.floor(R() * P.side.length)]);
    if (P.cap && ny > P.capAt && R() < P.capP) c.copy(P.cap[Math.floor(R() * P.cap.length)]);
    else if (P.fleck && R() < 0.12) c.lerp(P.fleck, 0.5);
    c.multiplyScalar(0.88 + R() * 0.2 + ny * 0.06);
    for (let k = 0; k < 3; k++) col.set([c.r, c.g, c.b], (f + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

function merged(list) {
  let n = 0; for (const g of list) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const g of list) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); col.set(g.attributes.color.array, o * 3); o += g.attributes.position.count; g.dispose(); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
const place = (g, x, y, z, ry = 0) => { g.rotateY(ry); g.translate(x, y, z); return g; };

/** fronds of fern round a point */
function fern(R, x, z, s = 1) {
  const pos = [], col = [], c = new THREE.Color();
  const n = 5 + Math.floor(R() * 3);
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + R() * 0.4, l = (0.35 + R() * 0.2) * s, up = (0.18 + R() * 0.1) * s, w = 0.07 * s;
    const ca = Math.cos(a), sa = Math.sin(a), px = -sa * w, pz = ca * w;
    const mid = [x + ca * l * 0.5, up, z + sa * l * 0.5], tip = [x + ca * l, up * 0.4, z + sa * l];
    pos.push(x, 0.02, z, mid[0] + px, mid[1], mid[2] + pz, tip[0], tip[1], tip[2], x, 0.02, z, tip[0], tip[1], tip[2], mid[0] - px, mid[1], mid[2] - pz);
    c.setHex([0x3f7a2a, 0x4f8a34, 0x2f6a24][k % 3]);
    for (let q = 0; q < 6; q++) col.push(c.r, c.g, c.b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

export const scenery = {};

/** three to six boulders huddled together, moss on their backs, a fern or two at their feet */
const boulders = (kind, P, fernOn) => (seed) => {
  const v = Math.abs(seed | 0) % 4;
  const geo = once(`${kind}${v}`, () => {
    const R = rng(v + 11), list = [];
    const n = 3 + Math.floor(R() * 4);
    for (let k = 0; k < n; k++) {
      const r = k === 0 ? 0.55 + R() * 0.25 : 0.2 + R() * 0.3, a = R() * Math.PI * 2, d = k === 0 ? 0 : 0.45 + R() * 0.35;
      list.push(place(boulder(r, 0.62 + R() * 0.25, R, P), Math.cos(a) * d, r * 0.28, Math.sin(a) * d, R() * 6));
    }
    return { stone: merged(list), fern: fernOn ? fern(R, 0.55, 0.3, 1.1) : null };
  });
  const M = mats(), g = new THREE.Group();
  const s = new THREE.Mesh(geo.stone, M.stone); s.castShadow = s.receiveShadow = true;
  g.add(s);
  if (geo.fern) g.add(new THREE.Mesh(geo.fern, M.leaf));
  g.userData.kind = kind;
  return g;
};
scenery.mossBoulders = boulders('mossBoulders', STONES.moss, true);
scenery.sandRocks = boulders('sandRocks', STONES.sand, false); // wind-worn ochre stone of the desert
scenery.frostRocks = boulders('frostRocks', STONES.frost, false); // grey stone under caps of snow
scenery.basaltRocks = boulders('basaltRocks', STONES.basalt, false); // black volcanic rock with ember flecks

/** a rock-pool waterfall: a tumbled stack of stone, water pouring off its lip into a pool ringed with stones */
scenery.rockPool = (seed) => {
  const v = Math.abs(seed | 0) % 3;
  const geo = once(`rp${v}`, () => {
    const R = rng(v + 31), list = [];
    // the stack behind the pool, tallest at the back
    for (let k = 0; k < 7; k++) {
      const r = 0.55 + R() * 0.35, x = (R() - 0.5) * 1.6, z = -1.05 - R() * 0.5, y = (k % 3) * 0.55 + r * 0.2;
      list.push(place(boulder(r, 0.75 + R() * 0.2, R), x, y, z, R() * 6));
    }
    list.push(place(boulder(0.5, 0.5, R), 0, 1.75, -0.95, 1)); // the lip the water pours from
    // the ring of stones round the pool
    for (let k = 0; k < 11; k++) {
      const a = Math.PI * 0.05 + (k / 10) * Math.PI * 0.9, r = 0.16 + R() * 0.16;
      list.push(place(boulder(r, 0.6, R), Math.cos(a) * 1.15 * (k % 2 ? 1 : 0.95), r * 0.2, Math.sin(a) * 0.95 - 0.05, R() * 6));
    }
    const fall = new THREE.PlaneGeometry(0.55, 1.9, 1, 8);
    { const p = fall.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), t = (0.95 - y) / 1.9; p.setZ(i, -0.62 + t * t * 0.35); p.setX(i, p.getX(i) * (1 + t * 0.5)); } fall.translate(0, 1.0, 0); fall.computeVertexNormals(); }
    return { stone: merged(list), fall, ferns: merged([fern(R, -1.0, -0.4, 1.2), fern(R, 1.05, -0.3, 1), fern(R, 0.75, 0.75, 0.9)].map((g) => { g.setAttribute('normal', g.attributes.normal); return g; })) };
  });
  const M = mats(), g = new THREE.Group();
  const s = new THREE.Mesh(geo.stone, M.stone); s.castShadow = s.receiveShadow = true;
  const pool = new THREE.Mesh(once('pool', () => new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2).scale(1.05, 1, 0.82)), M.pool); pool.position.y = 0.06;
  const fall = new THREE.Mesh(geo.fall, M.fall);
  const foam = new THREE.Group();
  for (let k = 0; k < 4; k++) { const f = new THREE.Mesh(once('foam', () => new THREE.SphereGeometry(0.16, 8, 6).scale(1, 0.45, 1)), M.foam); f.position.set((k - 1.5) * 0.17, 0.08, -0.42 + (k % 2) * 0.1); foam.add(f); }
  g.add(s, pool, fall, foam, new THREE.Mesh(geo.ferns, M.leaf));
  g.userData.kind = 'rockPool'; g.userData.foam = foam;
  return g;
};

/** the water runs (one shared texture, so this is cheap however many falls there are) and the foam breathes */
let lastT = -1;
export function animateScenery(obj, t) {
  const k = obj.userData && obj.userData.kind;
  if (k !== 'rockPool') return;
  if (t !== lastT && MATS) { lastT = t; MATS.tex.offset.y = (t * 0.9) % 1; }
  const f = obj.userData.foam;
  if (f) f.children.forEach((m, i) => { const s = 1 + 0.18 * Math.sin(t * 5 + i * 1.7); m.scale.set(s, 1, s); });
}
