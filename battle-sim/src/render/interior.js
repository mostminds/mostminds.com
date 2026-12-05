// What is inside a building, seen when its roof comes off (roofCut.js): a plank floor, a rug, and furniture that
// fits the kind of building (a hearth and tables in an inn, an anvil in a forge, cots in a barracks, pews in a
// temple, chests and a counter in a bank). One merged mesh per building, coloured per vertex, in warm timber,
// plaster and cloth tones.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const KIND = [
  [/inn|tavern|brewery|mess|longhouse|hall/i, 'inn'],
  [/forge|foundry|smith|workshop|steamWorks|furnace|carpenter/i, 'forge'],
  [/barracks|keep|palace|fort|guard/i, 'barracks'],
  [/temple|shrine|chapel|cathedral|crypt|mausoleum/i, 'temple'],
  [/bank|hoard|strongbox|treasury|market/i, 'bank'],
  [/alchemist|tower|lab/i, 'study'],
  [/house|hut|hovel|cottage|manor|dockhouse|yurt/i, 'home'],
];
/** the kind of interior a structure id gets, or null for none */
export function interiorKind(id) {
  if (/tent|Tent|wall|Wall|gate|Gate|fence|Fence|palisade|spire|Spire|statue|idol|pyramid|ziggurat|Ziggurat|monolith|lighthouse/.test(id)) return null;
  for (const [re, k] of KIND) if (re.test(id)) return k;
  return null;
}

let MAT = null;
const mat = () => (MAT ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }));

function rng(seed) { let a = (seed >>> 0) || 1; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** a w x h (tiles) interior centred on the origin, for a building of the given kind */
export function buildInterior(kind, w, h, seed = 1) {
  const R = rng(seed * 7919 + 13), parts = [];
  const box = (sx, sy, sz, x, y, z, hex, ry = 0) => {
    const g = new THREE.BoxGeometry(sx, sy, sz).toNonIndexed();
    if (ry) g.rotateY(ry);
    g.translate(x, y + sy / 2, z);
    const c = new THREE.Color(hex), n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const k = 0.9 + ((i * 13) % 7) / 60; col[i * 3] = c.r * k; col[i * 3 + 1] = c.g * k; col[i * 3 + 2] = c.b * k; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.deleteAttribute('uv');
    parts.push(g);
  };
  const cyl = (r, hh, x, y, z, hex, seg = 8) => {
    const g = new THREE.CylinderGeometry(r, r, hh, seg).toNonIndexed();
    g.translate(x, y + hh / 2, z);
    const c = new THREE.Color(hex), n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const k = 0.88 + ((i * 7) % 5) / 40; col[i * 3] = c.r * k; col[i * 3 + 1] = c.g * k; col[i * 3 + 2] = c.b * k; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.deleteAttribute('uv');
    parts.push(g);
  };
  const iw = Math.max(0.8, w - 0.42), ih = Math.max(0.8, h - 0.42), hx = iw / 2, hz = ih / 2;
  // the floor: boards running the long way, each a slightly different brown, flagstones in a temple
  if (kind === 'temple') {
    for (let x = -hx + 0.2; x < hx; x += 0.4) for (let z = -hz + 0.2; z < hz; z += 0.4) box(0.38, 0.04, 0.38, x, 0.01, z, [0x9a948a, 0x8a857c, 0xa8a196][Math.floor(R() * 3)]);
  } else {
    const along = iw >= ih, n = Math.max(3, Math.round((along ? ih : iw) / 0.22));
    for (let k = 0; k < n; k++) {
      const o = -((along ? hz : hx)) + ((k + 0.5) * (along ? ih : iw)) / n, wood = [0x8a5a32, 0x7a4e2a, 0x946238, 0x6e4626][Math.floor(R() * 4)];
      if (along) box(iw, 0.04, (ih / n) * 0.94, 0, 0.01, o, wood); else box((iw / n) * 0.94, 0.04, ih, o, 0.01, 0, wood);
    }
  }
  const rug = (x, z, sx, sz, hex) => { box(sx, 0.012, sz, x, 0.05, z, hex); box(sx * 0.8, 0.014, sz * 0.8, x, 0.052, z, 0xc8a050); box(sx * 0.7, 0.016, sz * 0.7, x, 0.053, z, hex); };
  const table = (x, z, l = 0.7) => { box(l, 0.05, 0.42, x, 0.42, z, 0x6a4424); for (const a of [-1, 1]) for (const b of [-1, 1]) box(0.05, 0.42, 0.05, x + a * (l / 2 - 0.06), 0.04, z + b * 0.15, 0x5a3a1e); };
  const stool = (x, z) => { cyl(0.09, 0.04, x, 0.27, z, 0x7a5030); cyl(0.025, 0.25, x, 0.04, z, 0x5a3a1e, 5); };
  const barrel = (x, z) => { cyl(0.16, 0.42, x, 0.04, z, 0x7a5030, 10); cyl(0.165, 0.03, x, 0.12, z, 0x3a3a3a, 10); cyl(0.165, 0.03, x, 0.36, z, 0x3a3a3a, 10); };
  const chest = (x, z) => { box(0.42, 0.26, 0.28, x, 0.04, z, 0x6a3e1e); box(0.44, 0.03, 0.3, x, 0.3, z, 0x8a6a2a); };
  const hearth = (x, z) => { box(0.7, 0.5, 0.3, x, 0.04, z, 0x8a8278); box(0.4, 0.28, 0.12, x, 0.06, z + 0.1, 0x2a1a10); box(0.3, 0.12, 0.08, x, 0.07, z + 0.12, 0xff8a30); };
  const bed = (x, z, ry = 0) => { box(0.5, 0.18, 0.9, x, 0.04, z, 0x6a4424, ry); box(0.46, 0.08, 0.6, x, 0.22, z + (ry ? 0 : 0.1), 0xb83a2a, ry); box(0.4, 0.07, 0.18, x, 0.22, z - (ry ? 0 : 0.32), 0xe8dcc0, ry); };
  const shelf = (x, z, l = 0.8) => { box(l, 0.9, 0.18, x, 0.04, z, 0x5a3a1e); for (let k = 0; k < 4; k++) box(0.08, 0.14, 0.12, x - l / 2 + 0.12 + k * (l - 0.24) / 3, 0.5, z, [0x8a2a2a, 0x2a4a8a, 0x2a6a3a, 0xc8a040][k]); };
  const back = -hz + 0.22, front = hz - 0.25;
  switch (kind) {
    case 'inn':
      hearth(0, back);
      rug(0, 0, Math.min(1.4, iw * 0.5), Math.min(1, ih * 0.4), 0x7a2420);
      for (let k = 0; k < Math.max(1, Math.floor(iw / 1.3)); k++) { const x = -hx + 0.65 + k * 1.3; if (x > hx - 0.4) break; table(x, front - 0.35); stool(x - 0.3, front - 0.7); stool(x + 0.3, front - 0.7); }
      barrel(hx - 0.25, back + 0.1); barrel(hx - 0.25, back + 0.45); barrel(-hx + 0.25, back + 0.1);
      break;
    case 'forge':
      hearth(-hx + 0.5, back);
      box(0.32, 0.14, 0.14, 0, 0.3, 0, 0x3a3a3c); box(0.16, 0.26, 0.12, 0, 0.04, 0, 0x2a2a2c); // anvil
      box(0.5, 0.3, 0.3, hx - 0.4, 0.04, back + 0.1, 0x5a3a1e); barrel(hx - 0.25, front - 0.1); chest(-hx + 0.35, front - 0.1);
      break;
    case 'barracks':
      for (let x = -hx + 0.35; x < hx - 0.2; x += 0.62) { bed(x, back + 0.5); if (ih > 1.8) bed(x, front - 0.5); }
      table(0, 0, Math.min(1.2, iw * 0.4)); chest(hx - 0.3, 0);
      break;
    case 'temple':
      box(0.9, 0.35, 0.4, 0, 0.04, back + 0.1, 0xd8d0c0); box(0.2, 0.25, 0.1, 0, 0.39, back + 0.1, 0xc8a040);
      rug(0, 0.1, 0.5, ih * 0.7, 0x6a1a2a);
      for (let z = back + 0.8; z < front; z += 0.5) for (const s of [-1, 1]) box(Math.max(0.3, hx - 0.5), 0.22, 0.14, s * (hx * 0.5 + 0.15), 0.04, z, 0x6a4424);
      break;
    case 'bank':
      box(iw * 0.7, 0.45, 0.22, 0, 0.04, back + 0.6, 0x5a3a1e);
      for (let x = -hx + 0.3; x < hx - 0.1; x += 0.5) chest(x, back + 0.05);
      rug(0, front - 0.4, 0.9, 0.5, 0x2a3a6a);
      break;
    case 'study':
      shelf(-hx + 0.5, back); shelf(hx - 0.5, back); table(0, 0); stool(0, 0.35);
      cyl(0.12, 0.2, 0.15, 0.47, 0, 0x6a8a4a, 8); box(0.3, 0.05, 0.22, -0.15, 0.47, 0, 0xe8dcc0);
      break;
    default: // home
      hearth(-hx + 0.45, back);
      bed(hx - 0.35, back + 0.45);
      table(-0.1, front - 0.45); stool(-0.4, front - 0.45); stool(0.2, front - 0.45);
      rug(0, 0, Math.min(1, iw * 0.45), Math.min(0.7, ih * 0.35), [0x7a2420, 0x2a4a6a, 0x5a6a2a][Math.floor(R() * 3)]);
      if (R() < 0.6) barrel(hx - 0.22, front - 0.1);
  }
  const g = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat());
  m.receiveShadow = true;
  m.userData.noCut = true; m.userData.interior = true;
  return m;
}
