// The Draynor Main House's own pieces (src/data/draynor.js DRAYNOR_STRUCTURES): its walls, papers and floors, the
// sandstone shell, slate roofs and bay towers, its stairs, and the furniture of its rooms; the gallows, statues and
// fountains of its gardens. A dark gothic Victorian house: red sandstone with honey dressings outside; damask,
// mahogany, brass and velvet inside.
//
//   structures[def.model](def, w, h, place) -> Object3D centred on its footprint, resting on y = 0
//
// place.face turns a piece (0: its front to the south, 1 east, 2 north, 3 west); place.skin picks a paper, a floor
// or a look. Each piece is merged into one vertex-coloured mesh, one unlit mesh for flames and lit glass, and one
// mesh per patterned surface (papers, floors, slates, sandstone), each built once per kind, size and turn.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import fine1 from './draynorFine1.js'; // finer furniture, laid over the pieces below (see the end of this file)
import fine2 from './draynorFine2.js';
import fine3 from './draynorFine3.js';
import fine4 from './draynorFine4.js'; // the gate beasts, gilded figures, statues and garden buildings, finer still
import fine5 from './draynorFine5.js'; // the unicorn grotto, the blood pools and the smaller garden pieces

const MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.06 });
const GLOW = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
const GLASS = new THREE.MeshStandardMaterial({ color: 0x9ab8c8, transparent: true, opacity: 0.25, roughness: 0.1, metalness: 0.2, side: THREE.DoubleSide, depthWrite: false });
const cache = new Map();
const H = 2.0; // a room's height, under the roof cut (render/roofCut.js) so a storey shows whole
const STOREY = 2.2;
const FLOORS = 4; // the house stands four storeys to the parapet: a low ground floor, two tall floors, an attic
// fine grain on every vertex-coloured surface: streaks along the height and a speckle, fading with distance
MAT.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGrP;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vGrP = position;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGrP;\nfloat grH(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }')
    .replace('#include <color_fragment>', `#include <color_fragment>
  { float gf = clamp(1.0 - length(fwidth(vGrP)) * 14.0, 0.0, 1.0);
    float g1 = grH(floor(vGrP * vec3(70.0, 7.0, 70.0))), g2 = grH(floor(vGrP * 46.0)), g3 = grH(floor(vGrP * vec3(9.0, 60.0, 9.0)));
    diffuseColor.rgb *= 1.0 + gf * (0.16 * (g1 - 0.5) + 0.10 * (g2 - 0.5) + 0.06 * (g3 - 0.5)); }`);
};
MAT.customProgramCacheKey = () => 'drgrain';

// ---------- painted surfaces ----------
const hasDoc = typeof document !== 'undefined';
function canvasTex(size, draw, repeat = true) {
  if (!hasDoc) return null;
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const rnd = (() => { let s = 1234567; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
/** a damask medallion, mirrored, on a ground: the papers of the house */
function damask(g, n, ground, ink, hi) {
  g.fillStyle = ground; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 600; i++) { g.fillStyle = `rgba(0,0,0,${0.03 + rnd() * 0.05})`; g.fillRect(rnd() * n, rnd() * n, 2, 2 + rnd() * 6); }
  const motif = (cx, cy, s) => {
    g.save(); g.translate(cx, cy); g.scale(s, s);
    for (const m of [1, -1]) {
      g.save(); g.scale(m, 1);
      g.beginPath(); g.moveTo(0, -46); g.bezierCurveTo(18, -36, 26, -14, 10, -4); g.bezierCurveTo(30, -2, 34, 18, 16, 22); g.bezierCurveTo(22, 34, 10, 46, 0, 50);
      g.bezierCurveTo(4, 38, 8, 30, 2, 26); g.bezierCurveTo(10, 16, 14, 6, 2, 4); g.bezierCurveTo(10, -10, 8, -28, 0, -32); g.closePath();
      g.fillStyle = ink; g.fill();
      g.beginPath(); g.arc(20, -22, 5, 0, Math.PI * 2); g.arc(24, 8, 4, 0, Math.PI * 2); g.fill();
      g.strokeStyle = hi; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, -40); g.bezierCurveTo(12, -30, 16, -16, 6, -8); g.stroke();
      g.restore();
    }
    g.fillStyle = hi; g.beginPath(); g.arc(0, 0, 4, 0, Math.PI * 2); g.fill();
    g.restore();
  };
  motif(n / 2, n / 2, n / 128); motif(0, 0, n / 256); motif(n, 0, n / 256); motif(0, n, n / 256); motif(n, n, n / 256);
}
function blocks(g, n, base, line, rows, cols, jitter, quoin = null) {
  g.fillStyle = base; g.fillRect(0, 0, n, n);
  const bh = n / rows;
  for (let r = 0; r < rows; r++) {
    const bw = n / cols, off = r % 2 ? bw / 2 : 0;
    for (let c = -1; c <= cols; c++) {
      const v = (rnd() - 0.5) * jitter;
      g.fillStyle = quoin && c % 3 === 0 ? quoin : base;
      g.globalAlpha = 1; g.fillRect(off + c * bw, r * bh, bw, bh);
      g.fillStyle = v > 0 ? `rgba(255,240,220,${v})` : `rgba(0,0,0,${-v})`; g.fillRect(off + c * bw, r * bh, bw, bh);
      g.strokeStyle = line; g.lineWidth = 2; g.strokeRect(off + c * bw + 1, r * bh + 1, bw - 2, bh - 2);
    }
  }
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(0,0,0,${rnd() * 0.08})`; g.fillRect(rnd() * n, rnd() * n, 1 + rnd() * 3, 1 + rnd() * 3); }
}
function boards(g, n, base, line, rows, herring = false) {
  g.fillStyle = base; g.fillRect(0, 0, n, n);
  if (herring) {
    const s = n / 8;
    for (let y = -1; y < 9; y++) for (let x = -1; x < 9; x++) {
      const v = (rnd() - 0.5) * 0.25; g.fillStyle = v > 0 ? `rgba(255,220,180,${v * 0.6})` : `rgba(0,0,0,${-v})`;
      g.save(); g.translate(x * s, y * s); g.rotate((x + y) % 2 ? Math.PI / 4 : -Math.PI / 4); g.fillRect(-s * 0.7, -s * 0.18, s * 1.4, s * 0.36);
      g.strokeStyle = line; g.lineWidth = 1.2; g.strokeRect(-s * 0.7, -s * 0.18, s * 1.4, s * 0.36); g.restore();
    }
  } else {
    const bh = n / rows;
    for (let r = 0; r < rows; r++) {
      let x = -rnd() * n * 0.5;
      while (x < n) { const len = n * (0.3 + rnd() * 0.5), v = (rnd() - 0.5) * 0.3; g.fillStyle = v > 0 ? `rgba(255,220,180,${v * 0.5})` : `rgba(0,0,0,${-v})`; g.fillRect(x, r * bh, len, bh); g.strokeStyle = line; g.lineWidth = 1.5; g.strokeRect(x, r * bh, len, bh); x += len; }
    }
  }
  for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(0,0,0,${rnd() * 0.12})`; g.fillRect(rnd() * n, rnd() * n, 1 + rnd() * 8, 1); }
}
/** a runner or a rug: a field with a border, drawn to fill the whole piece */
function runner(g, n, field, border, ink, kind) {
  g.fillStyle = border; g.fillRect(0, 0, n, n);
  const b = n * 0.1; g.fillStyle = field; g.fillRect(b, b, n - 2 * b, n - 2 * b);
  g.strokeStyle = ink; g.lineWidth = n / 64; g.strokeRect(b * 0.45, b * 0.45, n - b * 0.9, n - b * 0.9); g.strokeRect(b * 1.2, b * 1.2, n - b * 2.4, n - b * 2.4);
  g.fillStyle = ink;
  for (let k = 0; k < 16; k++) { const t = (k + 0.5) / 16 * n; for (const [x, y] of [[t, b * 0.5], [t, n - b * 0.5], [b * 0.5, t], [n - b * 0.5, t]]) { g.beginPath(); g.arc(x, y, n / 90, 0, Math.PI * 2); g.fill(); } }
  if (kind === 'rug') for (let k = 0; k < 5; k++) { g.beginPath(); g.ellipse(n / 2, n / 2, n * (0.08 + k * 0.07), n * (0.05 + k * 0.05), 0, 0, Math.PI * 2); g.strokeStyle = k % 2 ? ink : border; g.lineWidth = n / 50; g.stroke(); }
}
/** coursed ashlar: blocks of uneven length, weather runs down the face, lichen and soot */
function ashlar(g, n, base, line, rows, jitter, weather) {
  g.fillStyle = base; g.fillRect(0, 0, n, n);
  const bh = n / rows;
  for (let r = 0; r < rows; r++) {
    let x = -rnd() * n * 0.2;
    while (x < n) {
      const bw = n * (0.1 + rnd() * 0.16), v = (rnd() - 0.5) * jitter * 2;
      g.fillStyle = v > 0 ? `rgba(255,246,226,${v})` : `rgba(10,8,6,${-v})`; g.fillRect(x, r * bh, bw, bh);
      g.fillStyle = 'rgba(255,255,240,0.10)'; g.fillRect(x + 1, r * bh + 1, bw - 2, 2);       // a lit top arris
      g.fillStyle = 'rgba(0,0,0,0.20)'; g.fillRect(x + 1, (r + 1) * bh - 3, bw - 2, 2);       // a shadowed bed
      g.strokeStyle = line; g.lineWidth = 1.6; g.strokeRect(x + 0.8, r * bh + 0.8, bw - 1.6, bh - 1.6);
      if (weather && rnd() < 0.12) { g.strokeStyle = 'rgba(20,18,16,0.5)'; g.lineWidth = 1; g.beginPath(); let cx = x + rnd() * bw, cy = r * bh; g.moveTo(cx, cy); for (let k = 0; k < 4; k++) { cx += (rnd() - 0.5) * 10; cy += bh / 4; g.lineTo(cx, cy); } g.stroke(); } // a crack
      x += bw;
    }
  }
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,250,235'},${rnd() * 0.07})`; g.fillRect(rnd() * n, rnd() * n, 1 + rnd() * 2, 1 + rnd() * 2); }
  if (weather) {
    for (let i = 0; i < 34; i++) { const x = rnd() * n, w = 3 + rnd() * 14, y = rnd() * n * 0.5, h = n * (0.2 + rnd() * 0.6), q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, 'rgba(12,14,12,0.34)'); q.addColorStop(1, 'rgba(12,14,12,0)'); g.fillStyle = q; g.fillRect(x, y, w, h); } // rain runs
    for (let i = 0; i < 46; i++) { const x = rnd() * n, y = rnd() * n, r = 5 + rnd() * 16, q = g.createRadialGradient(x, y, 0, x, y, r), c = rnd() < 0.5 ? '120,128,88' : rnd() < 0.5 ? '70,90,60' : '170,150,90'; q.addColorStop(0, `rgba(${c},0.45)`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); } // lichen
  }
}
/** leaded glass: diamond quarries in lead cames; lit, the panes glow unevenly and one or two are broken dark */
function leaded(g, n, pane, lead, lit) {
  g.fillStyle = pane; g.fillRect(0, 0, n, n);
  const s = n / 8;
  for (let y = -1; y < 17; y++) for (let x = -1; x < 9; x++) {
    const cx = x * s + (y % 2 ? s / 2 : 0), cy = y * s / 2, v = rnd();
    g.fillStyle = lit ? (v < 0.07 ? 'rgba(0,0,0,0.75)' : `rgba(255,240,190,${v * 0.32})`) : (v < 0.12 ? 'rgba(120,150,170,0.22)' : `rgba(60,80,100,${v * 0.14})`);
    g.beginPath(); g.moveTo(cx, cy - s / 2); g.lineTo(cx + s / 2, cy); g.lineTo(cx, cy + s / 2); g.lineTo(cx - s / 2, cy); g.closePath(); g.fill();
  }
  g.strokeStyle = lead; g.lineWidth = 2.2;
  for (let k = -9; k < 18; k++) { g.beginPath(); g.moveTo(k * s, 0); g.lineTo(k * s + n, n); g.stroke(); g.beginPath(); g.moveTo(k * s, 0); g.lineTo(k * s - n, n); g.stroke(); }
  if (lit) { const q = g.createRadialGradient(n / 2, n * 0.6, 0, n / 2, n * 0.6, n * 0.7); q.addColorStop(0, 'rgba(255,230,160,0.35)'); q.addColorStop(1, 'rgba(0,0,0,0.25)'); g.fillStyle = q; g.fillRect(0, 0, n, n); }
}
/** a carved frieze of strapwork: linked rings and lozenges cut in relief */
function strapwork(g, n) {
  g.fillStyle = '#9a968a'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(0,0,0,${rnd() * 0.08})`; g.fillRect(rnd() * n, rnd() * n, 2, 2); }
  const cut = (dx, dy, col, lw) => {
    g.strokeStyle = col; g.lineWidth = lw; g.lineJoin = 'round';
    for (let k = 0; k < 2; k++) {
      const cx = n / 4 + k * n / 2 + dx, cy = n / 2 + dy;
      g.beginPath(); g.arc(cx, cy, n * 0.17, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.moveTo(cx + n / 4, cy - n * 0.26); g.lineTo(cx + n / 4 + n * 0.1, cy); g.lineTo(cx + n / 4, cy + n * 0.26); g.lineTo(cx + n / 4 - n * 0.1, cy); g.closePath(); g.stroke();
      g.beginPath(); g.moveTo(cx - n * 0.17, cy); g.lineTo(cx - n / 4 + n * 0.1, cy); g.moveTo(cx + n * 0.17, cy); g.lineTo(cx + n / 4 - n * 0.1, cy); g.stroke();
      g.beginPath(); g.arc(cx, cy, n * 0.05, 0, Math.PI * 2); g.stroke();
    }
    g.beginPath(); g.moveTo(0, n * 0.1 + dy); g.lineTo(n, n * 0.1 + dy); g.moveTo(0, n * 0.9 + dy); g.lineTo(n, n * 0.9 + dy); g.stroke();
  };
  cut(2, 3, 'rgba(20,18,14,0.75)', 9); cut(-1, -1.5, '#c2beb0', 7); cut(0, 0, '#aeaa9c', 4);
}
/** a carved panel: a shield in a scrolled cartouche, the family's device on it */
function cartouche(g, n) {
  g.fillStyle = '#928e82'; g.fillRect(0, 0, n, n);
  g.strokeStyle = '#3a3832'; g.lineWidth = 6; g.strokeRect(8, 8, n - 16, n - 16); g.strokeStyle = '#c0bcae'; g.lineWidth = 2; g.strokeRect(13, 13, n - 26, n - 26);
  const sc = (m, col, lw, o) => { g.save(); g.translate(n / 2 + o, n / 2 + o); g.scale(m, 1); g.strokeStyle = col; g.lineWidth = lw; g.lineCap = 'round'; g.beginPath(); g.moveTo(40, -84); g.bezierCurveTo(96, -90, 108, -30, 74, -26); g.bezierCurveTo(54, -24, 52, -50, 70, -50); g.moveTo(74, -26); g.bezierCurveTo(104, 0, 100, 60, 50, 88); g.bezierCurveTo(30, 98, 14, 86, 22, 74); g.stroke(); g.restore(); };
  for (const m of [1, -1]) { sc(m, 'rgba(20,18,14,0.7)', 12, 3); sc(m, '#bcb8aa', 8, 0); }
  g.fillStyle = '#2a2824'; g.beginPath(); g.moveTo(n / 2 - 44, n / 2 - 56); g.lineTo(n / 2 + 44, n / 2 - 56); g.lineTo(n / 2 + 44, n / 2 + 6); g.quadraticCurveTo(n / 2 + 40, n / 2 + 52, n / 2, n / 2 + 72); g.quadraticCurveTo(n / 2 - 40, n / 2 + 52, n / 2 - 44, n / 2 + 6); g.closePath(); g.fill();
  g.fillStyle = '#6a1420'; g.beginPath(); g.moveTo(n / 2 - 36, n / 2 - 48); g.lineTo(n / 2 + 36, n / 2 - 48); g.lineTo(n / 2 + 36, n / 2 + 4); g.quadraticCurveTo(n / 2 + 32, n / 2 + 44, n / 2, n / 2 + 62); g.quadraticCurveTo(n / 2 - 32, n / 2 + 44, n / 2 - 36, n / 2 + 4); g.closePath(); g.fill();
  g.strokeStyle = '#c8a040'; g.lineWidth = 5; g.beginPath(); g.moveTo(n / 2 - 30, n / 2 - 40); g.lineTo(n / 2 + 30, n / 2 + 30); g.moveTo(n / 2 + 30, n / 2 - 40); g.lineTo(n / 2 - 30, n / 2 + 30); g.stroke();
  g.fillStyle = '#c8a040'; g.beginPath(); g.arc(n / 2, n / 2 - 6, 9, 0, Math.PI * 2); g.fill();
}
/** ivy: a spray of dark leaves climbing from the foot, cut out of nothing */
function ivyLeaves(g, n) {
  g.clearRect(0, 0, n, n);
  const stems = [];
  for (let k = 0; k < 9; k++) { let x = n * (0.1 + rnd() * 0.8), y = n; const pts = [[x, y]]; const top = n * (0.05 + rnd() * 0.5); while (y > top) { x += (rnd() - 0.5) * 50; y -= 22 + rnd() * 20; pts.push([x, y]); } stems.push(pts); }
  g.strokeStyle = '#1a140c'; g.lineWidth = 3;
  for (const pts of stems) { g.beginPath(); g.moveTo(...pts[0]); for (const p of pts) g.lineTo(...p); g.stroke(); }
  for (const pts of stems) for (const [px, py] of pts) for (let j = 0; j < 9; j++) {
    const x = px + (rnd() - 0.5) * 70, y = py + (rnd() - 0.5) * 50, r = 7 + rnd() * 8, a = rnd() * 6.3, v = rnd();
    g.fillStyle = v < 0.1 ? '#5a2a1a' : `rgb(${14 + v * 30},${40 + v * 46},${18 + v * 22})`;
    g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, -r); g.lineTo(r * 0.5, -r * 0.3); g.lineTo(r, -r * 0.4); g.lineTo(r * 0.6, r * 0.3); g.lineTo(0, r); g.lineTo(-r * 0.6, r * 0.3); g.lineTo(-r, -r * 0.4); g.lineTo(-r * 0.5, -r * 0.3); g.closePath(); g.fill(); g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, -r * 0.7); g.lineTo(0, r * 0.8); g.stroke(); g.restore();
  }
}
const PAPERS = {
  crimson: ['#4a0810', '#6e1420', '#a07a3a'], gold: ['#b89a5c', '#8a6a34', '#d8c088'], grey: ['#34343a', '#4a4a52', '#6a6a74'],
  violet: ['#24162e', '#3a2448', '#6a4a7a'], green: ['#16281c', '#24402c', '#5a6a3a'],
};
const TEX = {};
function tex(name) {
  if (name in TEX) return TEX[name];
  let t = null;
  if (PAPERS[name]) t = canvasTex(256, (g, n) => damask(g, n, ...PAPERS[name]));
  else if (name === 'stone' || name === 'check') t = canvasTex(256, (g, n) => blocks(g, n, '#5a5660', '#2a282e', 6, 3, 0.18));
  else if (name === 'slate') t = canvasTex(256, (g, n) => blocks(g, n, '#2e2c34', '#141218', 5, 2, 0.2));
  else if (name === 'timber') t = canvasTex(256, (g, n) => boards(g, n, '#3a2618', '#1a0e08', 10));
  else if (name === 'sandstone') t = canvasTex(512, (g, n) => ashlar(g, n, '#6a6252', '#221e18', 14, 0.24, true));
  else if (name === 'honey') t = canvasTex(512, (g, n) => ashlar(g, n, '#82775f', '#38322a', 12, 0.16, false));
  else if (name === 'leadD') t = canvasTex(256, (g, n) => leaded(g, n, '#0c1016', '#05070a', 0));
  else if (name === 'leadL') t = canvasTex(256, (g, n) => leaded(g, n, '#c8862a', '#2a1808', 1));
  else if (name === 'leadG') t = canvasTex(256, (g, n) => leaded(g, n, '#3aa85a', '#06200e', 1));
  else if (name === 'strap') t = canvasTex(256, (g, n) => strapwork(g, n));
  else if (name === 'carve') t = canvasTex(256, (g, n) => cartouche(g, n), false);
  else if (name === 'ivy') t = canvasTex(512, (g, n) => ivyLeaves(g, n), false);
  else if (name === 'mist') t = canvasTex(256, (g, n) => { const gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); gr.addColorStop(0, 'rgba(190,230,210,0.55)'); gr.addColorStop(0.5, 'rgba(160,210,190,0.22)'); gr.addColorStop(1, 'rgba(150,200,180,0)'); g.fillStyle = gr; g.fillRect(0, 0, n, n); for (let i = 0; i < 40; i++) { const x = rnd() * n, y = rnd() * n, r = 10 + rnd() * 30, d = Math.hypot(x - n / 2, y - n / 2) / (n / 2); if (d > 0.75) continue; const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(210,240,225,0.18)'); q.addColorStop(1, 'rgba(210,240,225,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); } }, false);
  else if (name === 'roof') t = canvasTex(256, (g, n) => { g.fillStyle = '#4c5059'; g.fillRect(0, 0, n, n); for (let r = 0; r < 12; r++) for (let c = -1; c < 9; c++) { const w = n / 8, x = c * w + (r % 2 ? w / 2 : 0), y = r * (n / 12), v = (rnd() - 0.5) * 0.3; g.fillStyle = v > 0 ? `rgba(200,200,230,${v * 0.4})` : `rgba(0,0,0,${-v})`; g.beginPath(); g.moveTo(x + 1, y); g.lineTo(x + w - 1, y); g.lineTo(x + w - 1, y + n / 12 - 4); g.arc(x + w / 2, y + n / 12 - 4, w / 2 - 1, 0, Math.PI); g.closePath(); g.fill(); g.strokeStyle = '#18181e'; g.lineWidth = 1.5; g.stroke(); } for (let i = 0; i < 26; i++) { const x = rnd() * n, y = rnd() * n, r = 8 + rnd() * 22, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${60 + rnd() * 30},${90 + rnd() * 30},50,0.5)`); q.addColorStop(1, 'rgba(60,90,50,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); } for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(0,0,0,${0.05 + rnd() * 0.12})`; g.fillRect(rnd() * n, 0, 2 + rnd() * 5, n); } });
  else if (name === 'parquet') t = canvasTex(256, (g, n) => boards(g, n, '#3a2010', '#160a04', 0, true));
  else if (name === 'boards') t = canvasTex(256, (g, n) => boards(g, n, '#4a3420', '#1c1208', 8));
  else if (name === 'flag') t = canvasTex(256, (g, n) => blocks(g, n, '#4e4c52', '#222026', 3, 2, 0.24));
  else if (name === 'cobble') t = canvasTex(256, (g, n) => { g.fillStyle = '#26242a'; g.fillRect(0, 0, n, n); for (let i = 0; i < 90; i++) { const x = rnd() * n, y = rnd() * n, r = 8 + rnd() * 12, v = 60 + rnd() * 40; g.fillStyle = `rgb(${v},${v - 4},${v + 6})`; g.beginPath(); g.ellipse(x, y, r, r * 0.8, rnd() * 3, 0, Math.PI * 2); g.fill(); } });
  else if (name === 'tiles') t = canvasTex(256, (g, n) => { for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? '#e4e0d8' : '#141416'; g.fillRect(x * n / 4, y * n / 4, n / 4, n / 4); } for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(40,30,20,${rnd() * 0.12})`; g.fillRect(rnd() * n, rnd() * n, 2 + rnd() * 10, 2 + rnd() * 6); } });
  else if (name === 'weave') t = canvasTex(256, (g, n) => { g.fillStyle = '#4a3428'; g.fillRect(0, 0, n, n); for (let y = 0; y < n; y += 4) { g.fillStyle = `rgba(${y % 8 ? 90 : 60},40,30,0.5)`; g.fillRect(0, y, n, 2); } for (let i = 0; i < 30; i++) { g.strokeStyle = 'rgba(140,100,60,0.4)'; g.lineWidth = 3; g.strokeRect(rnd() * n, rnd() * n, 20, 20); } });
  else if (name === 'crimsonRun') t = canvasTex(256, (g, n) => runner(g, n, '#6a0a16', '#b08a3a', '#3a0408', 'runner'), false);
  else if (name === 'emeraldRun') t = canvasTex(256, (g, n) => runner(g, n, '#0e4a2a', '#b08a3a', '#062a16', 'runner'), false);
  else if (name === 'rugTex') t = canvasTex(256, (g, n) => runner(g, n, '#7a1420', '#c8a050', '#3a0610', 'rug'), false);
  else if (name === 'hideTex') t = canvasTex(256, (g, n) => { g.fillStyle = '#5a3c24'; g.beginPath(); g.ellipse(n / 2, n / 2, n * 0.42, n * 0.36, 0, 0, Math.PI * 2); g.fill(); for (const [x, y] of [[0.14, 0.2], [0.86, 0.2], [0.14, 0.8], [0.86, 0.8]]) { g.beginPath(); g.ellipse(x * n, y * n, n * 0.1, n * 0.07, 0.6, 0, Math.PI * 2); g.fill(); } for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(20,10,4,${rnd() * 0.3})`; g.fillRect(n * 0.2 + rnd() * n * 0.6, n * 0.2 + rnd() * n * 0.6, 6, 2); } }, false);
  else if (name === 'furTex') t = canvasTex(256, (g, n) => { for (let i = 0; i < 2600; i++) { const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * n * 0.46; g.strokeStyle = `rgba(${230 + rnd() * 25},${226 + rnd() * 25},${215 + rnd() * 25},0.9)`; g.lineWidth = 2; g.beginPath(); g.moveTo(n / 2 + Math.cos(a) * d, n / 2 + Math.sin(a) * d); g.lineTo(n / 2 + Math.cos(a) * (d + 6), n / 2 + Math.sin(a) * (d + 6) + 3); g.stroke(); } }, false);
  else if (name === 'parterre') t = canvasTex(512, (g, n) => {
    g.fillStyle = '#8a8274'; g.fillRect(0, 0, n, n);
    for (let i = 0; i < 3000; i++) { const v = 100 + rnd() * 60; g.fillStyle = `rgba(${v},${v - 6},${v - 18},0.6)`; g.fillRect(rnd() * n, rnd() * n, 2, 2); }
    g.strokeStyle = '#1c3a1e'; g.lineCap = 'round';
    const scroll = (cx, cy, s, flip) => { g.save(); g.translate(cx, cy); g.scale(flip * s, s); g.lineWidth = 10 / s; g.beginPath(); g.moveTo(-90, 0); g.bezierCurveTo(-60, -60, 0, -60, 10, -10); g.bezierCurveTo(16, 20, -20, 30, -26, 6); g.bezierCurveTo(-30, -10, -10, -16, -4, -6); g.stroke(); g.beginPath(); g.moveTo(-90, 0); g.bezierCurveTo(-60, 50, 40, 60, 90, 10); g.stroke(); g.restore(); };
    g.lineWidth = 12; g.strokeRect(14, 14, n - 28, n - 28);
    scroll(n * 0.3, n * 0.35, 1.3, 1); scroll(n * 0.7, n * 0.35, 1.3, -1); scroll(n * 0.3, n * 0.68, -1.3, 1); scroll(n * 0.7, n * 0.68, -1.3, -1);
    g.lineWidth = 7; g.strokeRect(40, 40, n - 80, n - 80); for (const [cx, cy] of [[70, 70], [n - 70, 70], [70, n - 70], [n - 70, n - 70]]) { g.beginPath(); g.arc(cx, cy, 22, 0, Math.PI * 2); g.stroke(); }
    for (let i = 0; i < 520; i++) { const t = rnd() * 4, e = 27 + rnd() * 6, u = e + rnd() * (n - 2 * e), [x, y] = t < 1 ? [u, e] : t < 2 ? [u, n - e] : t < 3 ? [e, u] : [n - e, u]; g.fillStyle = ['#b01830', '#d84a6a', '#e8d8d0', '#d8a030'][i % 4]; g.beginPath(); g.arc(x, y, 3, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = '#6a1a3a'; for (let i = 0; i < 160; i++) { const a = rnd() * Math.PI * 2, d = 60 + rnd() * 30; g.beginPath(); g.arc(n / 2 + Math.cos(a) * d, n / 2 + Math.sin(a) * d * 0.7, 3, 0, Math.PI * 2); g.fill(); }
    g.beginPath(); g.arc(n / 2, n / 2, 30, 0, Math.PI * 2); g.lineWidth = 10; g.stroke();
  }, false);
  TEX[name] = t;
  return t;
}
const TMATS = {};
function tmat(name, opts = {}) {
  const key = name + JSON.stringify(opts);
  if (TMATS[key]) return TMATS[key];
  const t = tex(name);
  if (opts.glow) return (TMATS[key] = new THREE.MeshBasicMaterial({ map: t, color: t ? 0xffffff : 0xc8862a, fog: false }));
  if (opts.mist) return (TMATS[key] = new THREE.MeshBasicMaterial({ map: t, color: 0xffffff, transparent: true, opacity: t ? 0.8 : 0, depthWrite: false, fog: false }));
  return (TMATS[key] = new THREE.MeshStandardMaterial({ side: opts.cut ? THREE.DoubleSide : THREE.FrontSide, map: t, color: t ? 0xffffff : 0x5a4040, roughness: opts.rough ?? 0.85, metalness: 0.02, transparent: !!opts.cut, alphaTest: opts.cut ? 0.4 : 0, polygonOffset: !!opts.lift, polygonOffsetFactor: opts.lift ? -2 : 0, polygonOffsetUnits: opts.lift ? -2 : 0 }));
}
/** texture coordinates from position: one repeat per `per` world units, laid on whichever plane a face faces */
function planarUV(g, per = 1) {
  g = g.index ? g.toNonIndexed() : g;
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (ay >= ax && ay >= az) { uv[i * 2] = x / per; uv[i * 2 + 1] = z / per; } else if (ax >= az) { uv[i * 2] = z / per; uv[i * 2 + 1] = y / per; } else { uv[i * 2] = x / per; uv[i * 2 + 1] = y / per; }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

// flat-shaded faces from polygons given as lists of [x, y, z]; each is turned to face upward
function faces(polys) {
  const pos = [];
  for (let p of polys) {
    const [a, b, c] = p, nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    if (ny < 0 || (ny === 0 && nx < 0)) p = p.slice().reverse();
    for (let i = 1; i + 1 < p.length; i++) pos.push(...p[0], ...p[i], ...p[i + 1]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  return g;
}

// ---------- the kit ----------
const tmp = new THREE.Color();
function paint(g, hex, k = 1) {
  tmp.setHex(hex).multiplyScalar(k);
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = tmp.r; a[i * 3 + 1] = tmp.g; a[i * 3 + 2] = tmp.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
class Kit {
  constructor() { this.parts = []; }
  _p(g, hex, k) { this.parts.push(paint(g.index ? g.toNonIndexed() : g, hex, k)); return this; }
  box(w, h, d, x, y, z, hex, k = 1) { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y + h / 2, z); return this._p(g, hex, k); }
  cyl(r0, r1, h, x, y, z, hex, k = 1, seg = 10) { const g = new THREE.CylinderGeometry(r0, r1, h, seg); g.translate(x, y + h / 2, z); return this._p(g, hex, k); }
  ball(r, x, y, z, hex, k = 1, sy = 1) { const g = new THREE.SphereGeometry(r, 10, 8); g.scale(1, sy, 1); g.translate(x, y, z); return this._p(g, hex, k); }
  cone(r, h, x, y, z, hex, k = 1, seg = 8) { const g = new THREE.ConeGeometry(r, h, seg); g.translate(x, y + h / 2, z); return this._p(g, hex, k); }
  ring(r, tube, x, y, z, rx, rz, hex, k = 1, arc = Math.PI * 2) { const g = new THREE.TorusGeometry(r, tube, 6, 24, arc); g.rotateX(rx); g.rotateZ(rz); g.translate(x, y, z); return this._p(g, hex, k); }
  /** a box leaned: rotated about x (lean forward) then y */
  tilt(w, h, d, x, y, z, rx, ry, hex, k = 1) { const g = new THREE.BoxGeometry(w, h, d); g.translate(0, h / 2, 0); g.rotateX(rx); g.rotateY(ry); g.translate(x, y, z); return this._p(g, hex, k); }
  add(g, hex, k = 1) { return this._p(g, hex, k); }
  geo() { if (!this.parts.length) return null; const g = mergeGeometries(this.parts, false); for (const p of this.parts) p.dispose(); this.parts = []; return g; }
}
/** surfaces with a pattern: kit.tex(name).box(...) with texture coordinates laid on by position */
class TexKit {
  constructor() { this.by = new Map(); }
  of(name, opts) { const key = name + '|' + JSON.stringify(opts || {}); if (!this.by.has(key)) this.by.set(key, { name, opts, parts: [] }); return this.by.get(key); }
  box(name, w, h, d, x, y, z, per = 1, opts) { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y + h / 2, z); this.of(name, opts).parts.push(planarUV(g, per)); return this; }
  geo(g, name, opts) { this.of(name, opts).parts.push(g.index ? g.toNonIndexed() : g); return this; }
  /** a flat plane over x by z at height y, its texture stretched over it once (rugs, runners) or laid by `per` */
  plane(name, w, d, x, y, z, per = 0, opts) { const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); g.translate(x, y, z); if (per) planarUV(g, per); this.of(name, opts).parts.push(g.index ? g.toNonIndexed() : g); return this; }
}
/** an ogee cap: the swelling, pointed lead dome of the turrets and pavilions */
function ogee(R, Hh, seg = 12) { return new THREE.LatheGeometry([[R, 0], [R * 1.05, Hh * 0.12], [R * 0.92, Hh * 0.36], [R * 0.5, Hh * 0.6], [R * 0.2, Hh * 0.8], [0.04, Hh]].map(([x, y]) => new THREE.Vector2(x, y)), seg); }
const GHOST = 0x3a9a4a, BRONZE = 0x1e2c2a, GILT = 0xc8a040, PORPHYRY = 0x5a2622;
const noShadow = (m) => Object.defineProperty(m, 'castShadow', { get: () => false, set() {} });
/** build (or fetch) a piece: make(k, glow, tk, glass); turned by `face` quarter-turns about y */
function piece(key, make, face = 0) {
  const ck = `${key}@${face}`;
  let c = cache.get(ck);
  if (!c) {
    const k = new Kit(), kg = new Kit(), tk = new TexKit(), kgl = new Kit();
    make(k, kg, tk, kgl);
    const rot = (g) => { if (g && face) g.rotateY(face * Math.PI / 2); return g; };
    c = { geo: rot(k.geo()), glow: rot(kg.geo()), glass: rot(kgl.geo()), tex: [...tk.by.values()].map((v) => ({ mat: tmat(v.name, v.opts), geo: rot(mergeGeometries(v.parts.map((p) => { if (!p.attributes.uv) planarUV(p); return p; }), false)) })) };
    cache.set(ck, c);
  }
  const g = new THREE.Group();
  if (c.geo) g.add(new THREE.Mesh(c.geo, MAT));
  for (const t of c.tex) { const m = new THREE.Mesh(t.geo, t.mat); if (t.mat.isMeshBasicMaterial || t.mat.alphaTest) noShadow(m); else m.receiveShadow = true; g.add(m); }
  if (c.glow) g.add(noShadow(new THREE.Mesh(c.glow, GLOW)));
  if (c.glass) { const m = noShadow(new THREE.Mesh(c.glass, GLASS)); m.renderOrder = 3; g.add(m); g.userData.noInstance = true; }
  return g;
}
const faceOf = (place) => ((place && place.face) | 0) & 3;
/** the footprint as built before the turn: a piece turned east or west was laid across */
const across = (w, h, f) => (f % 2 ? [h, w] : [w, h]);
const hash = (a, b = 0) => { let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const vOf = (place, n) => Math.floor(hash(place ? place.x : 0, place ? place.y : 0) * n);

// colours
const MAHOG = 0x2a140a, WOOD = 0x3e2414, OAKL = 0x6a4a2a, GOLD = 0xb08a3a, BRASS = 0x9a7a3a, IRON = 0x18181c, CRIMSON = 0x6a0a1a, MIDNIGHT = 0x14183a,
  MARBLE = 0xd8d4cc, BLACKM = 0x1c1a1e, COPPER = 0xb0602a, STONE = 0x6a6670, SAND = 0x7a463a, HONEY = 0x82775f, SLATE = 0x34323a, OLIVE = 0x6a6a2a,
  SAGE = 0x4a5a2a, BONE = 0xd8d0b8, CREAM = 0xe0d8c4, FLAME = 0xffb24a, BLUEFIRE = 0x6a8aff, ARC = 0xa86aff, AMBER = 0x9a6420, YEW = 0x14301a;
const BOOKS = [0x6a1a1a, 0x1a3a6a, 0x2a5a2a, 0x8a6a2a, 0x4a1a5a, 0x2a2a2a, 0x7a4a1a];

function flame(kg, x, y, z, s = 1, col = FLAME) { kg.cone(0.035 * s, 0.11 * s, x, y, z, col, 1, 6); kg.ball(0.03 * s, x, y + 0.02 * s, z, 0xfff0c0, 1); }
function candle(k, kg, x, y, z, h = 0.12) { k.cyl(0.018, 0.02, h, x, y, z, CREAM, 1, 6); flame(kg, x, y + h, z, 0.7); }
function books(k, x0, x1, y, z, d, hh = 0.24, seed = 1) {
  let x = x0, i = 0;
  while (x < x1 - 0.03) { const w = 0.04 + hash(i, seed) * 0.04, h = hh * (0.8 + hash(seed, i) * 0.3); k.box(w * 0.92, h, d, x + w / 2, y, z, BOOKS[Math.floor(hash(i * 3, seed) * BOOKS.length)], 0.8 + hash(i, 7) * 0.4); x += w; i++; }
}
/** the profile of a gothic arch, as a flat shape w wide and h high to the point */
function archShape(w, h, spring) {
  const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(-w / 2, spring);
  s.quadraticCurveTo(-w / 2, h, 0, h); s.quadraticCurveTo(w / 2, h, w / 2, spring); s.lineTo(w / 2, 0); s.closePath(); return s;
}
function archGeo(w, h, spring, depth) { const g = new THREE.ExtrudeGeometry(archShape(w, h, spring), { depth, bevelEnabled: false, curveSegments: 6 }); g.translate(0, 0, -depth / 2); return g; }

// ---------- stonework ----------
const idt = (g) => g;
function bx(w, h, d, x, y, z) { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y + h / 2, z); return g; }
/**
 * a mullioned window on a wall face at z, looking +z: leaded lights in a stone frame, mullions and transoms, a sill
 * on brackets and a label-mould over it. lit: 0 dark, 1 lamplit, 2 the green light. `put` turns and places each part.
 */
function mullion(k, tk, u, y0, w, h, z, cols, rows, lit, put = idt, label = true) {
  const gl = new THREE.PlaneGeometry(w, h); gl.translate(u, y0 + h / 2, z + 0.015);
  tk.geo(put(planarUV(gl, 0.8)), lit === 2 ? 'leadG' : lit ? 'leadL' : 'leadD', lit ? { glow: true } : { rough: 0.25 });
  const S = (g, kk = 1) => k.add(put(g), HONEY, kk);
  for (const sx of [-1, 1]) S(bx(0.07, h + 0.08, 0.1, u + sx * (w / 2 + 0.035), y0 - 0.04, z + 0.04));
  S(bx(w + 0.14, 0.07, 0.1, u, y0 + h, z + 0.04)); S(bx(w + 0.26, 0.08, 0.16, u, y0 - 0.1, z + 0.06), 1.08);
  for (let c = 1; c < cols; c++) S(bx(0.05, h, 0.07, u - w / 2 + (c * w) / cols, y0, z + 0.035), 0.92);
  for (let r = 1; r < rows; r++) S(bx(w, 0.045, 0.07, u, y0 + (r * h) / rows - 0.02, z + 0.035), 0.92);
  if (label) { S(bx(w + 0.34, 0.06, 0.16, u, y0 + h + 0.1, z + 0.07), 1.1); for (const sx of [-1, 1]) S(bx(0.06, 0.2, 0.14, u + sx * (w / 2 + 0.14), y0 + h - 0.08, z + 0.06), 1.1); }
  for (const sx of [-1, 1]) S(bx(0.08, 0.1, 0.1, u + sx * (w / 2 - 0.05), y0 - 0.2, z + 0.05), 0.85);
}
/** a shaped gable: straight shoulders, a concave sweep, a step, an ogee sweep and a pediment; hw its half width */
function shapedGable(hw, rise, depth) {
  const s = new THREE.Shape();
  s.moveTo(-hw, 0); s.lineTo(-hw, rise * 0.16);
  s.quadraticCurveTo(-hw * 0.98, rise * 0.42, -hw * 0.66, rise * 0.44); s.lineTo(-hw * 0.66, rise * 0.54);
  s.quadraticCurveTo(-hw * 0.34, rise * 0.58, -hw * 0.3, rise * 0.86); s.lineTo(-hw * 0.3, rise * 0.94); s.lineTo(0, rise * 1.14);
  s.lineTo(hw * 0.3, rise * 0.94); s.lineTo(hw * 0.3, rise * 0.86); s.quadraticCurveTo(hw * 0.34, rise * 0.58, hw * 0.66, rise * 0.54);
  s.lineTo(hw * 0.66, rise * 0.44); s.quadraticCurveTo(hw * 0.98, rise * 0.42, hw, rise * 0.16); s.lineTo(hw, 0); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 5 }); g.translate(0, 0, -depth / 2); return g;
}
const len2 = (w) => (w - 2) / 2 - 0.3;
/** an obelisk pinnacle on a small die */
function pinnacle(k, x, y, z, hh = 0.6, r = 0.09, put = null) {
  if (put) { k.add(put(bx(r * 2.6, r * 1.6, r * 2.6, x, y, z)), HONEY, 0.95); const c = new THREE.CylinderGeometry(0.015, r, hh, 4); c.translate(x, y + r * 1.6 + hh / 2, z); k.add(put(c), HONEY, 1.05); return; }
  k.box(r * 2.6, r * 1.6, r * 2.6, x, y, z, HONEY, 0.95).cyl(0.015, r, hh, x, y + r * 1.6, z, HONEY, 1.05, 4);
}
/** a wall lantern on an iron bracket, looking +z from the face at z */
function lantern(k, kg, x, y, z) {
  k.box(0.04, 0.04, 0.3, x, y + 0.34, z + 0.15, IRON).box(0.03, 0.12, 0.03, x, y + 0.24, z + 0.28, IRON).box(0.2, 0.03, 0.2, x, y + 0.22, z + 0.28, IRON).box(0.16, 0.03, 0.16, x, y - 0.04, z + 0.28, IRON).cone(0.12, 0.1, x, y + 0.25, z + 0.28, IRON, 1, 4);
  kg.box(0.13, 0.24, 0.13, x, y - 0.01, z + 0.28, 0xffc870, 0.95);
}

// ---------- walls ----------
/** the inner face of a wall: wainscot and chair rail, the paper above, a cornice; along x, facing +z from z0 */
function papered(k, tk, len, skin, z0, dir) {
  const plain = skin === 'stone' || skin === 'slate' || skin === 'timber' || skin === 'check';
  const zc = z0 + dir * 0.04;
  if (plain) { tk.box(skin === 'check' ? 'stone' : skin, len, H, 0.08, 0, 0, zc, 1); return; }
  tk.box(skin, len, H - 0.62 - 0.16, 0.06, 0, 0.62, zc, 1.1);
  k.box(len, 0.56, 0.08, 0, 0, zc, MAHOG, 1).box(len, 0.06, 0.12, 0, 0.56, z0 + dir * 0.06, WOOD, 1.2).box(len, 0.06, 0.1, 0, 0, z0 + dir * 0.05, MAHOG, 0.7);
  for (let u = -len / 2 + 0.25; u < len / 2 - 0.1; u += 0.5) k.box(0.36, 0.32, 0.03, u, 0.12, z0 + dir * 0.095, WOOD, 1.1);
  k.box(len, 0.16, 0.14, 0, H - 0.16, z0 + dir * 0.07, MAHOG, 1.1).box(len, 0.04, 0.17, 0, H - 0.2, z0 + dir * 0.085, GOLD, 0.7);
}

// ---------- garden figures ----------
/** a standing figure in few faces: robe, shoulders, head, two arms; pose 0 arms down, 1 one raised, 2 both raised, 3 dancing */
function figure(k, x, y, z, hex, s = 1, pose = 0, ry = 0) {
  const P = (g, kk = 1) => { g.scale(s, s, s); g.rotateY(ry); g.translate(x, y, z); k.add(g, hex, kk); };
  const cy = (r0, r1, h, px, py, pz, seg = 7) => { const g = new THREE.CylinderGeometry(r0, r1, h, seg); g.translate(px, py + h / 2, pz); return g; };
  const arm = (sx, rx, rz) => { const g = new THREE.BoxGeometry(0.09, 0.55, 0.09); g.translate(0, -0.27, 0); g.rotateX(rx); g.rotateZ(rz); g.translate(sx * 0.21, 1.22, 0); return g; };
  P(cy(0.15, 0.3, 0.85, 0, 0, 0), 0.95); P(cy(0.2, 0.15, 0.42, 0, 0.85, 0)); P(cy(0.06, 0.07, 0.1, 0, 1.27, 0, 6));
  const hd = new THREE.IcosahedronGeometry(0.13, 1); hd.translate(0, 1.47, 0); P(hd, 1.05);
  const A = [[[-0.5, 0.15], [-0.5, -0.15]], [[-0.4, 0.15], [-2.7, -0.4]], [[-2.6, 0.5], [-2.6, -0.5]], [[-2.2, 0.9], [-0.9, -1.0]]][pose];
  P(arm(-1, A[0][0], A[0][1])); P(arm(1, A[1][0], A[1][1]));
  if (pose === 3) { const d = new THREE.BoxGeometry(0.5, 0.9, 0.05); d.translate(0.3, 0.5, -0.2); d.rotateZ(-0.4); P(d, 0.9); }
}
/** a clipped ball of box in a terracotta pot */
function potBall(k, x, y, z, s = 1) {
  k.cyl(0.24 * s, 0.17 * s, 0.34 * s, x, y, z, 0x9a4a2a, 1, 8).cyl(0.26 * s, 0.26 * s, 0.05 * s, x, y + 0.32 * s, z, 0xa8562e, 1, 8).cyl(0.03 * s, 0.03 * s, 0.2 * s, x, y + 0.34 * s, z, 0x2a1a10, 1, 4);
  const b = new THREE.IcosahedronGeometry(0.34 * s, 1); b.translate(x, y + 0.82 * s, z); k.add(b, 0x1c4a22, 1.05);
}
/** a drift of flowers: small bright heads over leaves */
function flowers(k, x0, x1, y, z0, z1, n, seed, cols = [0xb01830, 0xd84a6a, 0xe8d8d0, 0xc02848]) {
  k.box(x1 - x0, 0.14, z1 - z0, (x0 + x1) / 2, y, (z0 + z1) / 2, 0x1c3a1c, 1);
  for (let i = 0; i < n; i++) k.box(0.11, 0.09, 0.11, x0 + hash(i, seed) * (x1 - x0), y + 0.12 + hash(i, seed + 1) * 0.06, z0 + hash(i, seed + 2) * (z1 - z0), cols[i % cols.length], 0.9 + hash(i, seed + 3) * 0.3);
}

// ---------- the deep wood ----------
const BARK = 0x15110d, NEEDLE = [0x0a1a12, 0x0c2016, 0x08160e, 0x10261a], LEAF = [0x0c1a10, 0x101e12, 0x0a140c, 0x16241a];
/** a tall black fir: a bare lower trunk with dead snags, then tier on tier of drooping boughs */
function gloomFir(k, kg, v) {
  const R = (a) => hash(v * 31 + a, 77), Hh = 6.2 + R(1) * 2.6, tiers = 6, lean = (R(2) - 0.5) * 0.3;
  k.cyl(0.07, 0.24, Hh * 0.9, 0, 0, 0, BARK, 1, 6);
  for (let i = 0; i < 4; i++) k.tilt(0.05, 0.5 + R(10 + i) * 0.5, 0.05, 0, 0.9 + i * 0.45, 0, 1.2 + R(20 + i) * 0.4, i * 1.9 + R(30 + i), BARK, 1.2);
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1), y = Hh * (0.3 + t * 0.52), r = (1.55 - t * 1.15) * (0.9 + R(40 + i) * 0.25), hh = Hh * 0.24 * (1 - t * 0.35);
    const g = new THREE.ConeGeometry(r, hh, 7, 1, true); g.rotateY(R(50 + i) * 6); g.translate(lean * t + (R(60 + i) - 0.5) * 0.14, y + hh / 2, lean * t * 0.6); k.add(g, NEEDLE[(i + v) % 4], 0.85 + R(70 + i) * 0.4);
  }
  if (v === 0) for (const sx of [-0.09, 0.09]) kg.box(0.05, 0.035, 0.02, sx, 2.2, 0.7, 0xb8ffb0, 1);
}
/** a gnarled oak: a thick leaning bole, crooked limbs, a low dark crown hung with moss */
function gloomOak(k, kg, v) {
  const R = (a) => hash(v * 53 + a, 91), Hh = 3.0 + R(1) * 0.9;
  k.cyl(0.26, 0.5, Hh, 0, 0, 0, BARK, 1.1, 7);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283 + R(i); k.tilt(0.16, 0.7, 0.16, Math.sin(a) * 0.3, 0, Math.cos(a) * 0.3, 1.25, a, BARK, 0.9); }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.283 + R(10 + i) * 0.8, rx = 0.75 + R(20 + i) * 0.5, ln = 1.7 + R(30 + i) * 1.3, y = Hh - 0.5 + R(40 + i) * 0.5;
    k.tilt(0.15, ln, 0.15, 0, y, 0, rx, a, BARK, 1.05);
    const ex = Math.sin(a) * Math.sin(rx) * ln, ey = y + Math.cos(rx) * ln, ez = Math.cos(a) * Math.sin(rx) * ln;
    k.tilt(0.08, ln * 0.6, 0.08, ex, ey, ez, rx * 0.5, a + 0.7, BARK, 1.1);
    if (v !== 3 || i % 2) { const b = new THREE.IcosahedronGeometry(0.95 + R(50 + i) * 0.6, 0); b.scale(1.2, 0.62, 1.2); b.rotateY(R(60 + i) * 6); b.translate(ex * 1.05, ey + 0.5, ez * 1.05); k.add(b, LEAF[(i + v) % 4], 0.8 + R(70 + i) * 0.45); }
    if (R(80 + i) < 0.6) k.box(0.03, 0.5 + R(90 + i) * 0.7, 0.03, ex, ey - 0.75, ez, 0x2a3626, 1);
  }
  const c = new THREE.IcosahedronGeometry(1.3, 0); c.scale(1.2, 0.7, 1.2); c.translate(0, Hh + 1.5, 0); k.add(c, LEAF[v % 4], 0.9);
  if (v === 1) { for (const sx of [-0.11, 0.11]) kg.box(0.06, 0.04, 0.02, sx, 1.7, 0.36, 0xffd060, 1); k.box(0.2, 0.1, 0.03, 0, 1.38, 0.38, 0x040404, 1); }
}
/** a bare snag for the wood beyond */
function snag(k, v) {
  const R = (a) => hash(v * 17 + a, 13);
  k.cyl(0.06, 0.2, 4.2, 0, 0, 0, BARK, 1.1, 5);
  for (let i = 0; i < 6; i++) k.tilt(0.06, 1.0 + R(i) * 1.2, 0.06, 0, 1.8 + i * 0.4, 0, 0.6 + R(10 + i) * 0.7, i * 2.1 + R(20 + i), BARK, 1.15);
}
/**
 * The wood the manor stands in, drawn beyond the edge of the map: a floor of dead leaves out to the fog, rank on rank
 * of firs, oaks and snags, and ground mist lying between the trunks and across the gardens. It is scenery only.
 */
export function deepWood(S, grass = [0.1, 0.15, 0.12]) {
  const grp = new THREE.Group();
  const floorMat = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(grass[0] * 0.62, grass[1] * 0.62, grass[2] * 0.62, THREE.SRGBColorSpace), roughness: 1 });
  const far = S * 2.4;
  for (const [x0, z0, x1, z1] of [[-far, -far, S + far, 0], [-far, S, S + far, S + far], [-far, 0, 0, S], [S, 0, S + far, S]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), floorMat); m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, -0.03, (z0 + z1) / 2); m.receiveShadow = true; grp.add(m);
  }
  const kinds = [];
  for (let v = 0; v < 3; v++) { const k = new Kit(), kg = new Kit(); gloomFir(k, kg, v + 1); kinds.push({ geo: k.geo(), share: 5 }); }
  for (let v = 0; v < 2; v++) { const k = new Kit(), kg = new Kit(); gloomOak(k, kg, v + 2); kinds.push({ geo: k.geo(), share: 3 }); }
  { const k = new Kit(); snag(k, 1); kinds.push({ geo: k.geo(), share: 2 }); }
  const B = Math.min(110, S * 0.55), N = 3600, tot = kinds.reduce((a, c) => a + c.share, 0), lists = kinds.map(() => []);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), Sc = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  for (let i = 0, n = 0; n < N && i < N * 6; i++) {
    const x = -B + hash(i, 1) * (S + 2 * B), z = -B + hash(i, 2) * (S + 2 * B);
    const d = Math.max(-x, x - S, -z, z - S);
    if (d < 1.2 || hash(i, 3) < (d / B) * 0.55) continue;
    let pick = hash(i, 4) * tot, ki = 0; while (pick > kinds[ki].share) { pick -= kinds[ki].share; ki++; }
    const sc = (0.95 + hash(i, 5) * 0.75) * (1 + Math.min(1, d / 40) * 0.35);
    Q.setFromAxisAngle(UP, hash(i, 6) * 6.283); P.set(x, -0.03, z); Sc.set(sc * (0.9 + hash(i, 7) * 0.25), sc, sc * (0.9 + hash(i, 8) * 0.25));
    lists[ki].push(M.compose(P, Q, Sc).clone()); n++;
  }
  kinds.forEach((kd, ki) => {
    const im = new THREE.InstancedMesh(kd.geo, MAT, lists[ki].length); lists[ki].forEach((m, j) => im.setMatrixAt(j, m)); im.instanceMatrix.needsUpdate = true;
    im.frustumCulled = false; im.castShadow = false; im.receiveShadow = false; grp.add(im);
  });
  // eyes in the dark, will-o'-the-wisps, and the mist
  const kg = new Kit();
  for (let i = 0; i < 90; i++) {
    const side = Math.floor(hash(i, 21) * 4), t = hash(i, 22) * S, d = 3 + hash(i, 23) * 26, x = side === 0 ? -d : side === 1 ? S + d : t, z = side === 2 ? -d : side === 3 ? S + d : t;
    if (i % 3 === 0) kg.ball(0.14, x, 0.8 + hash(i, 24) * 1.6, z, i % 2 ? 0x7affc0 : 0x9ad0ff, 0.9);
    else { const dx = side < 2 ? 0 : 0.11, dz = side < 2 ? 0.11 : 0, y = 1 + hash(i, 25) * 2.2, col = i % 5 === 0 ? 0xff5030 : 0xd8ff90; kg.box(0.07, 0.05, 0.07, x - dx, y, z - dz, col, 1).box(0.07, 0.05, 0.07, x + dx, y, z + dz, col, 1); }
  }
  grp.add(new THREE.Mesh(kg.geo(), GLOW));
  const mm = tmat('mist', { mist: true }), parts = [];
  const patch = (x, z, r, y) => { const g = new THREE.PlaneGeometry(r * 2, r * 2); g.rotateX(-Math.PI / 2); g.rotateY(hash(x, z) * 6); g.translate(x, y, z); parts.push(g); };
  for (let i = 0; i < 150; i++) { const x = -B * 0.8 + hash(i, 31) * (S + 1.6 * B), z = -B * 0.8 + hash(i, 32) * (S + 1.6 * B), d = Math.max(-x, x - S, -z, z - S); if (d < 0) continue; patch(x, z, 9 + hash(i, 33) * 16, 0.5 + hash(i, 34) * 1.6); }
  for (let i = 0; i < 70; i++) { const x = hash(i, 41) * S, z = hash(i, 42) * S; if (z > S * 0.2 && z < S * 0.57) continue; patch(x, z, 3.5 + hash(i, 43) * 6, 0.3 + hash(i, 44) * 0.5); }
  const mist = new THREE.Mesh(mergeGeometries(parts, false), mm); mist.renderOrder = 4; mist.frustumCulled = false; grp.add(mist);
  grp.userData.mist = mist;
  return grp;
}

export const structures = {
  // an inner wall: the same paper both sides, a doorway's jambs where it ends
  drWall: (def, w, h, place) => {
    const len = Math.max(w, h), skin = (place && place.skin) || 'crimson';
    return piece(`wall:${len}:${skin}`, (k, kg, tk) => {
      k.box(len, H, 0.18, 0, 0, 0, 0x2a2420, 1);
      papered(k, tk, len, skin, 0.09, 1); papered(k, tk, len, skin, -0.09, -1);
      k.box(len, 0.06, 0.38, 0, H - 0.03, 0, MAHOG, 0.8);
    }, w >= h ? 0 : 1);
  },
  // the outer wall: pale ashlar in three storeys. Bays of mullioned, leaded windows under label-moulds stand between
  // pilaster strips; a plinth, string courses, a carved frieze and a dentilled cornice run its length, and a pierced
  // parapet with obelisk pinnacles tops it. Ivy, downpipes, lanterns and gargoyles come by chance. Inside, the room's paper.
  drOuter: (def, w, h, place) => {
    const len = Math.max(w, h), skin = (place && place.skin) || 'crimson', f = faceOf(place), tall = place && place.tall ? FLOORS : 1, ph = place ? (place.x + place.y) & 1 : 0, vr = vOf(place, 3);
    return piece(`outer:${len}:${skin}:${tall}:${ph}:${vr}`, (k, kg, tk) => {
      const top = tall * STOREY - 0.2, Z = 0.23;
      k.box(len, top, 0.3, 0, 0, 0.03, 0x3a3834, 1);
      tk.box('sandstone', len, top, 0.06, 0, 0, 0.2, 2.6);
      papered(k, tk, len, skin, -0.12, -1);
      if (tall > 1) tk.box('stone', len, top - H, 0.05, 0, H, -0.14, 2);
      // the plinth with its chamfer, the string courses with a shadow under each
      tk.box('honey', len + 0.02, 0.3, 0.16, 0, 0, 0.26, 1.4); k.box(len + 0.02, 0.06, 0.1, 0, 0.3, 0.25, HONEY, 1.1);
      for (let s = 1; s < tall; s++) { tk.box('honey', len + 0.02, 0.1, 0.13, 0, s * STOREY - 0.12, 0.25, 1.4); k.box(len, 0.03, 0.08, 0, s * STOREY - 0.15, 0.25, 0x2c2a26, 1); }
      // the frieze of strapwork, the dentils, the cornice
      { const fr = bx(len, 0.3, 0.05, 0, top - 0.56, 0.235); tk.geo(planarUV(fr, 0.3), 'strap'); }
      for (let u = -len / 2 + 0.125; u < len / 2; u += 0.25) k.box(0.1, 0.08, 0.1, u, top - 0.26, 0.27, HONEY, 0.9);
      tk.box('honey', len + 0.04, 0.18, 0.26, 0, top - 0.18, 0.24, 1.4); k.box(len + 0.04, 0.04, 0.3, 0, top, 0.25, HONEY, 1.12);
      // the pierced parapet
      k.box(len, 0.05, 0.14, 0, top + 0.42, 0.18, HONEY, 1.05);
      for (let u = -len / 2 + 0.1; u < len / 2; u += 0.2) k.cyl(0.03, 0.05, 0.38, u, top + 0.04, 0.18, HONEY, 0.92, 5);
      for (let i = 0; i < len; i++) {
        const u = -len / 2 + i + 0.5, hv = (a) => hash(i * 7 + a * 13 + ph * 31 + vr * 57, len);
        if ((i + ph) % 2) {
          // a pier: the pilaster strip with a cap at each floor, a pedestal and pinnacle on the parapet
          tk.box('honey', 0.34, top - 0.6, 0.07, u, 0.3, Z + 0.02, 1.4);
          for (let s = 1; s <= tall; s++) k.box(0.44, 0.07, 0.13, u, s * STOREY - (s === tall ? 0.72 : 0.24), Z + 0.03, HONEY, 1.08);
          k.box(0.3, 0.5, 0.24, u, top + 0.04, 0.18, HONEY, 0.98); pinnacle(k, u, top + 0.54, 0.18, 0.55, 0.08);
          if (tall > 1 && hv(1) < 0.55) { const cg = new THREE.PlaneGeometry(0.5, 0.5); cg.translate(u, STOREY + 0.9, Z + 0.062); const uv = cg.attributes.uv; tk.geo(cg, 'carve'); void uv; }
          if (tall > 1 && hv(2) < 0.22) { const hh = 2.6 + hv(3) * 3.4, ig = new THREE.PlaneGeometry(1.9, hh); ig.translate(u + (hv(4) - 0.5) * 0.5, hh / 2, Z + 0.1); tk.geo(ig, 'ivy', { cut: true }); }
          else if (hv(5) < 0.2) { k.cyl(0.035, 0.035, top - 0.5, u + 0.27, 0.1, Z + 0.07, 0x20201e, 1, 5).box(0.16, 0.14, 0.14, u + 0.27, top - 0.5, Z + 0.09, 0x2a2a26).box(0.1, 0.1, 0.16, u + 0.27, 0, Z + 0.1, 0x20201e); for (let y = 1; y < top - 0.6; y += 1.1) k.box(0.1, 0.03, 0.06, u + 0.27, y, Z + 0.05, IRON); }
          if (hv(6) < 0.2) lantern(k, kg, u, 1.25, Z + 0.05);
          if (tall > 1 && hv(7) < 0.3) { k.tilt(0.12, 0.5, 0.12, u, top - 0.2, Z + 0.1, 1.25, 0, 0x6e6a60).box(0.16, 0.14, 0.16, u, top - 0.1, Z + 0.56, 0x646056).box(0.03, 0.1, 0.03, u - 0.06, top + 0.03, Z + 0.52, 0x646056).box(0.03, 0.1, 0.03, u + 0.06, top + 0.03, Z + 0.52, 0x646056); }
          continue;
        }
        // a window bay: three lights wide, the tallest on the first floor
        for (let s = 0; s < tall; s++) {
          const attic = tall > 1 && s === tall - 1, low = tall > 1 && s === 0;
          const y0 = s * STOREY + (low ? 0.74 : s === 0 ? 0.62 : 0.34), wh = tall === 1 ? 1.22 : low ? 0.92 : attic ? 0.98 : 1.46, v = hv(20 + s);
          mullion(k, tk, u, y0, 0.8, wh, Z, 3, low || attic ? 2 : 3, v < 0.2 ? 1 : v < 0.26 ? 2 : 0);
          if (s === 1) k.box(0.5, 0.12, 0.05, u, y0 - 0.42, Z + 0.02, HONEY, 0.9).box(0.3, 0.06, 0.07, u, y0 - 0.39, Z + 0.03, 0x6e6a60);
        }
      }
    }, f);
  },
  // the bay towers where the wings meet: an octagon of ashlar with a mullioned window in every face of every floor,
  // shafts up its angles, a carved parapet with pinnacles, an ogee cap of lead, an open lantern and a gilt vane
  drTurret: (def, w, h, place) => { const vr = vOf(place, 2); return piece(`turret:${w}:${vr}`, (k, kg, tk) => {
    const R = w / 2 - 0.2, top = FLOORS * STOREY + 0.5, ap = R * Math.cos(Math.PI / 8);
    const oct = new THREE.CylinderGeometry(R, R, top, 8, 1, false); oct.rotateY(Math.PI / 8); oct.translate(0, top / 2, 0); tk.geo(planarUV(oct, 2.6), 'sandstone');
    const base = new THREE.CylinderGeometry(R + 0.1, R + 0.16, 0.34, 8); base.rotateY(Math.PI / 8); base.translate(0, 0.17, 0); tk.geo(planarUV(base, 1.4), 'honey');
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, put = (g) => g.rotateY(a);
      for (let s = 0; s < FLOORS; s++) { const v = hash(s * 8 + i + vr * 40, 5); mullion(k, tk, 0, s * STOREY + (s ? 0.36 : 0.74), 0.9, s === 0 ? 0.92 : s === FLOORS - 1 ? 1.1 : 1.46, ap + 0.01, 2, s === 0 || s === FLOORS - 1 ? 2 : 3, v < 0.26 ? 1 : v < 0.33 ? 2 : 0, put); }
      const ca = a + Math.PI / 8; k.cyl(0.07, 0.08, top, Math.sin(ca) * (R + 0.02), 0, Math.cos(ca) * (R + 0.02), HONEY, 1.05, 5);
      pinnacle(k, Math.sin(ca) * (R + 0.02), top + 0.5, Math.cos(ca) * (R + 0.02), 0.7, 0.1);
      { const g = bx(R * 0.765, 0.3, 0.05, 0, top - 0.42, ap + 0.03); tk.geo(planarUV(g, 0.3).rotateY(a), 'strap'); }
      for (let u = -0.6; u <= 0.61; u += 0.2) { const b = new THREE.CylinderGeometry(0.03, 0.05, 0.4, 5); b.translate(u, top + 0.26, ap - 0.02); k.add(b.rotateY(a), HONEY, 0.92); }
      k.add(bx(R * 0.8, 0.05, 0.14, 0, top + 0.46, ap - 0.02).rotateY(a), HONEY, 1.05);
    }
    for (let s = 1; s <= FLOORS; s++) { const y = s < FLOORS ? s * STOREY - 0.1 : top - 0.06, band = new THREE.CylinderGeometry(R + 0.12, R + 0.12, 0.13, 8); band.rotateY(Math.PI / 8); band.translate(0, y, 0); tk.geo(planarUV(band, 1.4), 'honey'); }
    const spire = ogee(R - 0.1, 3.6, 8); spire.rotateY(Math.PI / 8); spire.translate(0, top + 0.06, 0); tk.geo(planarUV(spire, 1.4), 'roof', { rough: 0.6 });
    const y1 = top + 3.2;
    k.cyl(0.62, 0.7, 0.16, 0, y1, 0, HONEY, 1, 8);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; k.cyl(0.04, 0.05, 0.85, Math.cos(a) * 0.5, y1 + 0.16, Math.sin(a) * 0.5, HONEY, 1, 5); }
    k.cyl(0.66, 0.6, 0.12, 0, y1 + 1.0, 0, HONEY, 1.05, 8);
    kg.ball(0.16, 0, y1 + 0.55, 0, vr ? GHOST : 0xffc060, 0.85);
    const cap = ogee(0.62, 1.3, 8); cap.translate(0, y1 + 1.12, 0); tk.geo(planarUV(cap, 1.4), 'roof', { rough: 0.6 });
    k.cyl(0.025, 0.025, 0.9, 0, y1 + 2.4, 0, IRON, 1, 5).box(0.5, 0.04, 0.04, 0, y1 + 2.95, 0, IRON).box(0.04, 0.04, 0.5, 0, y1 + 2.95, 0, IRON).tilt(0.34, 0.16, 0.02, 0, y1 + 3.08, 0, 0, 0.6, GILT).cone(0.05, 0.14, 0, y1 + 3.3, 0, GILT, 1, 4);
  }); },
  // the slate roof over a range: shaped gables at its ends with a window and a finial, stone gablets along both eaves,
  // arcaded chimney stacks (separate flues under one cap), a lead ridge with iron cresting
  // the roofscape, after the house's own: a ring of steep slate ranges round the block with hipped corners, cross
  // gables breaking out to the eaves on every side, a lead flat in the middle crossed by lesser ranges, glazed
  // lantern lights on the flat, arcaded chimney stacks on the ridges, iron cresting
  drRoof: (def, w, h) => {
    const alongZ = h >= w, L = alongZ ? h : w, Wd = alongZ ? w : h;
    return piece(`roof2:${L}x${Wd}`, (k, kg, tk) => {
      const base = FLOORS * STOREY - 0.2, A = L / 2 + 0.35, B = Wd / 2 + 0.35;
      const rw = Wd >= 12 ? Math.min(7, Wd / 3) : B, hh = rw / 2, r = Math.min(4.4, rw * 0.62), yr = base + r, yd = base + 0.45;
      const slate = (polys, put) => { let g = faces(polys); if (put) g = put(g); tk.geo(planarUV(g, 1.6), 'roof', { rough: 0.6 }); };
      const ring = [];
      for (const sg of [1, -1]) {
        ring.push([[-A, base, sg * B], [A, base, sg * B], [A - hh, yr, sg * (B - hh)], [-A + hh, yr, sg * (B - hh)]]);
        ring.push([[sg * A, base, -B], [sg * A, base, B], [sg * (A - hh), yr, B - hh], [sg * (A - hh), yr, -B + hh]]);
        if (rw < B) {
          ring.push([[-A + hh, yr, sg * (B - hh)], [A - hh, yr, sg * (B - hh)], [A - rw, yd, sg * (B - rw)], [-A + rw, yd, sg * (B - rw)]]);
          ring.push([[sg * (A - hh), yr, -B + hh], [sg * (A - hh), yr, B - hh], [sg * (A - rw), yd, B - rw], [sg * (A - rw), yd, -B + rw]]);
        }
      }
      slate(ring);
      // ridges and hips in lead, iron cresting on the long ridges
      for (const sg of [1, -1]) {
        k.box(2 * (A - hh) + 0.2, 0.1, 0.22, 0, yr - 0.04, sg * (B - hh), 0x50545e, 1.25);
        if (rw < B) k.box(0.22, 0.1, 2 * (B - hh) + 0.2, sg * (A - hh), yr - 0.04, 0, 0x50545e, 1.25);
        for (let u = -A + hh + 0.3; u < A - hh; u += 0.5) k.box(0.03, 0.18, 0.03, u, yr + 0.04, sg * (B - hh), IRON).cone(0.05, 0.12, u, yr + 0.22, sg * (B - hh), IRON, 1, 4);
        k.box(2 * (A - hh), 0.025, 0.025, 0, yr + 0.13, sg * (B - hh), IRON);
        for (const sx of [1, -1]) {
          const hl = Math.hypot(hh * Math.SQRT2, r), g = bx(0.16, 0.08, hl, 0, 0, 0); g.translate(0, 0.02, hl / 2); g.rotateX(-Math.atan2(r, hh * Math.SQRT2)); g.rotateY(Math.atan2(-sx, -sg)); g.translate(sx * A, base, sg * B); k.add(g, 0x50545e, 1.25);
          pinnacle(k, sx * (A - hh), yr, sg * (B - hh), 0.8, 0.1);
        }
      }
      // cross gables breaking out of the ring on every side
      const dormer = (u, side, i) => {
        const gw = 1.7, gr = Math.min(2.9, r * 0.8), len = hh + 0.3, ang = [0, Math.PI, Math.PI / 2, -Math.PI / 2][side];
        const put = (g) => { g.rotateY(ang); if (side < 2) g.translate(u, base + 0.3, (side ? -1 : 1) * (B - 0.5)); else g.translate((side === 2 ? 1 : -1) * (A - 0.5), base + 0.3, u); return g; };
        tk.geo(planarUV(put(shapedGable(gw, gr, 0.3)), 2.6), 'sandstone');
        mullion(k, tk, 0, 0.3, 1.5, gr * 0.42, 0.15, 3, 2, hash(i + side * 9, L * 3 + Wd) < 0.3 ? 1 : 0, put, false);
        pinnacle(k, 0, gr * 1.14, 0, 0.6, 0.08, put);
        for (const sx of [-1, 1]) pinnacle(k, sx * gw, gr * 0.16, 0, 0.45, 0.07, put);
        slate([[[-gw, 0, -0.1], [0, gr * 0.98, -0.1], [0, gr * 0.98, -len], [-gw, 0, -len]], [[gw, 0, -0.1], [0, gr * 0.98, -0.1], [0, gr * 0.98, -len], [gw, 0, -len]]], put);
        k.add(put(bx(0.14, 0.07, len, 0, gr * 0.98, -len / 2 - 0.1)), 0x50545e, 1.25);
      };
      const mL = Math.max(1, Math.round((L - 5) / 6.5)), mW = Math.max(1, Math.round((Wd - 5) / 6.5));
      for (let i = 0; i < mL; i++) { const u = -L / 2 + (i + 0.5) * (L / mL); if (Math.abs(u) < A - 2.4) { dormer(u, 0, i); dormer(u + (mL > 1 ? 0.0 : 0), 1, i + 20); } }
      for (let i = 0; i < mW; i++) { const u = -Wd / 2 + (i + 0.5) * (Wd / mW); if (Math.abs(u) < B - 2.4 || mW === 1) { dormer(u, 2, i + 40); dormer(u, 3, i + 60); } }
      // the lead flat in the middle, its rolls, the lesser ranges across it and the lantern lights between them
      const ia = A - rw, ib = B - rw;
      if (ib > 1.2) {
        k.box(2 * ia + 0.3, 0.14, 2 * ib + 0.3, 0, yd - 0.1, 0, 0x8c9099, 1.0);
        for (let u = -ia + 0.5; u < ia; u += 0.9) k.box(0.07, 0.05, 2 * ib, u, yd + 0.04, 0, 0x9a9ea8, 1.05);
        const n = Math.max(1, Math.round(2 * ia / 11)), cw = Math.min(2.6, ib * 0.9), yc = yr - 0.3, zi = B - hh;
        const xs = []; for (let i = 0; i < n; i++) xs.push(-ia + (i + 1) * (2 * ia / (n + 1)));
        for (const u of xs) {
          slate([[[u - cw, yd, -zi], [u, yc, -zi], [u, yc, zi], [u - cw, yd, zi]], [[u + cw, yd, -zi], [u, yc, -zi], [u, yc, zi], [u + cw, yd, zi]]]);
          k.box(0.2, 0.09, 2 * zi, u, yc - 0.03, 0, 0x50545e, 1.25);
          for (const sg of [1, -1]) { tk.box('sandstone', 1.5, yc - yd + 0.7, 0.7, u, yd, sg * ib * 0.45, 2.6); k.box(1.64, 0.1, 0.84, u, yc + 0.7, sg * ib * 0.45, HONEY, 1.08); for (const j of [-1, 0, 1]) k.box(0.3, 1.2, 0.3, u + j * 0.46, yc + 0.8, sg * ib * 0.45, HONEY, 0.96).cyl(0.09, 0.11, 0.26, u + j * 0.46, yc + 2.0, sg * ib * 0.45, 0x4e4a44, 1, 6); k.box(1.56, 0.12, 0.5, u, yc + 1.86, sg * ib * 0.45, HONEY, 1.1); }
        }
        const bays = [-ia, ...xs, ia];
        for (let i = 0; i + 1 < bays.length; i++) {
          const cx = (bays[i] + bays[i + 1]) / 2, span = bays[i + 1] - bays[i] - 2 * cw; if (span < 2.2) continue;
          const lw = Math.min(4.4, span * 0.7) / 2, lz = Math.min(ib * 0.6, 3.4), gy = yd + 0.5, gh = Math.min(1.5, lz * 0.6), rz = Math.max(0, lz - lw);
          k.box(2 * lw + 0.3, 0.5, 2 * lz + 0.3, cx, yd, 0, 0x767a84, 1.0);
          const glass = faces([[[cx - lw, gy, lz], [cx + lw, gy, lz], [cx, gy + gh, rz], [cx, gy + gh, rz]].slice(0, rz > 0 ? 4 : 3), [[cx - lw, gy, -lz], [cx + lw, gy, -lz], [cx, gy + gh, -rz]],
            [[cx + lw, gy, -lz], [cx + lw, gy, lz], [cx, gy + gh, rz], [cx, gy + gh, -rz]], [[cx - lw, gy, -lz], [cx - lw, gy, lz], [cx, gy + gh, rz], [cx, gy + gh, -rz]]]);
          if (hash(i, L + Wd * 7) < 0.4) kg.add(glass, 0xd8a860); else k.add(glass, 0x8ea4ae, 1.1);
          for (let z = -lz; z <= lz + 0.01; z += 2 * lz / 6) for (const sx of [-1, 1]) { const zz = Math.sign(z) * Math.min(Math.abs(z), rz), bl = Math.hypot(lw, gh, Math.abs(z) - Math.abs(zz)); const g = bx(0.05, 0.05, bl, 0, 0, bl / 2); g.lookAt(new THREE.Vector3(-sx * lw, gh, zz - z)); g.translate(cx + sx * lw, gy, z); k.add(g, 0x50545e, 1.2); }
          k.box(0.08, 0.08, 2 * rz + 0.1, cx, gy + gh, 0, 0x50545e, 1.2).cone(0.07, 0.4, cx, gy + gh + 0.04, rz, IRON, 1, 4).cone(0.07, 0.4, cx, gy + gh + 0.04, -rz, IRON, 1, 4);
        }
        // a roof-walk rail round the flat
        for (const sg of [1, -1]) k.box(2 * ia - 0.6, 0.03, 0.03, 0, yd + 0.6, sg * (ib - 0.3), IRON).box(0.03, 0.03, 2 * ib - 0.6, sg * (ia - 0.3), yd + 0.6, 0, IRON);
        for (let u = -ia + 0.3; u <= ia - 0.29; u += 1.2) for (const sg of [1, -1]) k.box(0.03, 0.6, 0.03, u, yd, sg * (ib - 0.3), IRON);
      }
      // arcaded chimney stacks on the long ridges
      const nst = Math.max(2, Math.round(L / 9));
      for (let c = 0; c < nst; c++) for (const sg of rw < B ? [1, -1] : [1]) {
        const u = -L / 2 + (c + 0.5) * (L / nst) + (sg > 0 ? 1.6 : -1.6), z = rw < B ? sg * (B - hh) : 0, y = yr - 0.9, ch = 1.6, nn = 3 + ((c + (sg > 0 ? 1 : 0)) % 2);
        if (Math.abs(u) > A - hh - 1) continue;
        tk.box('sandstone', 0.44 * nn + 0.3, ch, 0.74, u, y, z, 2.6); k.box(0.44 * nn + 0.42, 0.1, 0.86, u, y + ch, z, HONEY, 1.08);
        for (let j = 0; j < nn; j++) { const fx = u + (j - (nn - 1) / 2) * 0.44; k.box(0.3, 1.5, 0.3, fx, y + ch + 0.1, z, HONEY, 0.96).box(0.36, 0.06, 0.36, fx, y + ch + 0.5, z, HONEY, 1.06); k.cyl(0.09, 0.11, 0.3, fx, y + ch + 1.82, z, 0x4e4a44, 1, 6); }
        k.box(0.44 * nn + 0.2, 0.14, 0.5, u, y + ch + 1.6, z, HONEY, 1.1).box(0.44 * nn + 0.3, 0.06, 0.6, u, y + ch + 1.74, z, HONEY, 1.0);
      }
    }, alongZ ? 1 : 0);
  },
  // the conservatory against the garden front: a stone plinth, a white iron frame of arched lights, three hipped
  // glass roofs side by side with the middle one raised under a lantern, iron cresting; palms and ferns in tubs inside
  drConservatory: (def, w, h) => piece(`conservatory:${w}x${h}`, (k, kg, tk, gl) => {
    const FR = 0xd8dcd6, GL = 0xa8c8cc, a = w / 2 - 0.15, b = h / 2 - 0.15, He = 3.5;
    // the floor and the plinth
    for (let x = -w / 2; x < w / 2; x++) for (let z = -h / 2; z < h / 2; z++) k.box(0.98, 0.05, 0.98, x + 0.5, 0, z + 0.5, (x + z) & 1 ? 0x8e8a80 : 0x4a4640);
    const wallRun = (x0, z0, x1, z1, door) => {
      const len = Math.hypot(x1 - x0, z1 - z0), n = Math.round(len / 1.5), ry = Math.atan2(-(z1 - z0), x1 - x0);
      const put = (g) => { g.rotateY(ry); g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2); return g; };
      for (let i = 0; i <= n; i++) { const u = -len / 2 + i * len / n; k.add(put(bx(0.12, He, 0.12, u, 0, 0)), FR); k.add(put(bx(0.2, 0.12, 0.2, u, He - 0.5, 0)), FR, 0.94); }
      for (let i = 0; i < n; i++) {
        const u = -len / 2 + (i + 0.5) * len / n, pw = len / n - 0.12, dr = door && Math.abs(u) < 1.6;
        if (!dr) { const pl = bx(pw + 0.12, 0.6, 0.3, u, 0, 0); tk.geo(put(planarUV(pl, 1.4)), 'honey'); k.add(put(bx(pw + 0.16, 0.06, 0.36, u, 0.6, 0)), HONEY, 1.08); }
        const y0 = dr ? 0.05 : 0.66;
        if (!dr) gl.add(put(bx(pw, He - 0.9 - y0, 0.03, u, y0, 0)), GL);
        k.add(put(bx(0.04, He - 0.9 - y0, 0.05, u, y0, 0)), FR); for (const y of [y0 + (He - 0.9 - y0) / 3, y0 + 2 * (He - 0.9 - y0) / 3]) if (!dr) k.add(put(bx(pw, 0.04, 0.05, u, y, 0)), FR);
        // the arched head of each light
        const ar = archGeo(pw, 0.2, pw / 2, 0.07); ar.translate(0, He - 0.9, -0.035); ar.translate(u, 0, 0); k.add(put(ar), FR);
        gl.add(put(bx(pw, 0.5, 0.03, u, He - 0.9, 0)), GL);
      }
      k.add(put(bx(len + 0.2, 0.14, 0.22, 0, He - 0.3, 0)), FR); k.add(put(bx(len + 0.3, 0.08, 0.3, 0, He - 0.04, 0)), FR, 0.94);
      for (let i = 0; i < n * 3; i++) k.add(put(bx(0.06, 0.1, 0.06, -len / 2 + (i + 0.5) * len / (n * 3), He - 0.16, 0.14)), FR, 0.88);
    };
    wallRun(-a, b, a, b, true); wallRun(a, b, a, -b); wallRun(-a, -b, -a, b); wallRun(a, -b, -a, -b);
    // the three hipped roofs
    const bw = (2 * a) / 3;
    for (let i = 0; i < 3; i++) {
      const cx = -a + (i + 0.5) * bw, mid = i === 1, y0 = He + (mid ? 0.9 : 0), hx = bw / 2, rise = mid ? 2.3 : 1.9, rz = Math.max(0.4, b - hx), yt = y0 + rise;
      if (mid) for (const [x0, z0, x1, z1] of [[-hx, b, hx, b], [hx, b, hx, -b], [-hx, -b, -hx, b], [hx, -b, -hx, -b]]) {
        const len = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(-(z1 - z0), x1 - x0), put = (g) => { g.rotateY(ry); g.translate(cx + (x0 + x1) / 2, 0, (z0 + z1) / 2); return g; };
        gl.add(put(bx(len, 0.9, 0.03, 0, He, 0)), GL); for (let u = -len / 2; u <= len / 2 + 0.01; u += len / Math.round(len / 0.75)) k.add(put(bx(0.06, 0.9, 0.06, u, He, 0)), FR); k.add(put(bx(len + 0.16, 0.08, 0.16, 0, y0 - 0.04, 0)), FR);
      }
      gl.add(faces([[[cx - hx, y0, b], [cx + hx, y0, b], [cx, yt, rz]], [[cx - hx, y0, -b], [cx + hx, y0, -b], [cx, yt, -rz]],
        [[cx + hx, y0, -b], [cx + hx, y0, b], [cx, yt, rz], [cx, yt, -rz]], [[cx - hx, y0, -b], [cx - hx, y0, b], [cx, yt, rz], [cx, yt, -rz]]]), GL);
      const bar = (x0, z0, x1, z1) => { const d = new THREE.Vector3(x1 - x0, rise, z1 - z0), bl = d.length(), g = bx(0.05, 0.05, bl, 0, 0, bl / 2); g.lookAt(d); g.translate(cx + x0, y0, z0); k.add(g, FR); };
      for (const sx of [-1, 1]) { for (let z = -b; z <= b + 0.01; z += (2 * b) / 8) bar(sx * hx, z, 0, Math.sign(z) * Math.min(Math.abs(z), rz)); for (const sz of [-1, 1]) bar(sx * hx * 0.5, sz * b, 0, sz * rz); }
      for (const sz of [-1, 1]) bar(0, sz * b, 0, sz * rz);
      k.box(0.1, 0.1, 2 * rz + 0.1, cx, yt - 0.03, 0, FR);
      for (let z = -rz; z <= rz + 0.01; z += 0.4) k.box(0.03, 0.2, 0.03, cx, yt + 0.05, z, FR).cone(0.05, 0.12, cx, yt + 0.25, z, FR, 1, 4);
      for (const sz of [-1, 1]) k.cyl(0.03, 0.05, 0.8, cx, yt, sz * rz, FR, 1, 5).ball(0.08, cx, yt + 0.85, sz * rz, GILT);
      if (i < 2) k.box(0.24, 0.1, 2 * b, cx + hx, He + 0.02, 0, 0x8c9099);   // the lead gutter between two roofs
      // a hanging lamp under each roof
      k.box(0.02, 1.2, 0.02, cx, He - 0.2, 0, IRON).box(0.22, 0.26, 0.22, cx, He - 0.5, 0, IRON); kg.box(0.16, 0.2, 0.16, cx, He - 0.47, 0, 0xffc070);
    }
    // palms and ferns in tubs, a bench between
    const tub = (x, z, kind) => {
      k.box(0.7, 0.5, 0.7, x, 0.05, z, 0x5a4630).box(0.76, 0.06, 0.76, x, 0.5, z, 0x3c2e20).box(0.76, 0.06, 0.76, x, 0.14, z, 0x3c2e20);
      if (kind) { k.cyl(0.07, 0.11, 2.0, x, 0.55, z, 0x5c4a34, 1, 6); for (let j = 0; j < 9; j++) { const an = j * 0.7 + x, g = bx(0.24, 0.03, 1.3, 0, 0, 0.65); g.rotateX(0.35 + (j % 3) * 0.22); g.rotateY(an); g.translate(x, 2.5, z); k.add(g, j % 2 ? 0x2e6a34 : 0x24562c); } }
      else for (let j = 0; j < 10; j++) { const an = j * 0.63 + z, g = bx(0.16, 0.03, 0.8, 0, 0, 0.4); g.rotateX(-0.5 - (j % 3) * 0.2); g.rotateY(an); g.translate(x, 0.56, z); k.add(g, j % 2 ? 0x3a7a3c : 0x2c6230); }
    };
    for (let i = 0; i < 3; i++) { const cx = -a + (i + 0.5) * bw; tub(cx - bw * 0.3, -b + 0.9, 1); tub(cx + bw * 0.3, -b + 0.9, i !== 1); tub(cx - bw * 0.36, b - 0.9, 0); if (i !== 1) tub(cx + bw * 0.36, b - 0.9, 0); }
    k.box(1.8, 0.07, 0.5, 0, 0.45, -b + 0.8, 0x4a3420).box(1.8, 0.5, 0.06, 0, 0.5, -b + 0.56, 0x4a3420); for (const sx of [-1, 1]) k.box(0.08, 0.45, 0.5, sx * 0.85, 0, -b + 0.8, IRON);
    k.box(3.4, 0.07, 1.0, 0, 0, b + 0.6, 0x6e6a62).box(3.0, 0.07, 0.6, 0, 0.07, b + 0.4, 0x7a766c);
  }),
  // the dome over the Count's crypt, in the house's own manner: a sixteen-sided drum of ashlar with a tall
  // mullioned light in every face between pinnacled buttresses, a strapwork frieze, a dentilled cornice and a
  // pierced parapet; on it a ribbed lead dome with lucarnes, a balustraded gallery and a columned lantern under
  // an ogee cap. Arched portals stand at the mourners' door and the passage from the opera wing.
  drCryptDome: (def, w, h) => piece(`cryptdome:${w}`, (k, kg, tk) => {
    const N = 16, ap = w / 2 + 0.3, R = ap / Math.cos(Math.PI / N), fw = 2 * ap * Math.tan(Math.PI / N), Hd = 8.2, OFF = -0.5;
    const at = (th) => (g) => { g.rotateY(Math.PI / 2 - th); g.translate(OFF, 0, OFF); return g; };
    const LEAD = 0x50545e;
    for (let i = 0; i < N; i++) {
      const th = i * 2 * Math.PI / N, put = at(th), portal = i === 2 || i === 8;
      // the wall of this face, its plinth and string courses
      if (portal) { tk.geo(planarUV(put(bx(fw, Hd - 4.2, 0.5, 0, 4.2, ap)), 2.6), 'sandstone'); for (const sx of [-1, 1]) tk.geo(planarUV(put(bx((fw - 3.2) / 2, 4.2, 0.5, sx * (fw + 3.2) / 4, 0, ap)), 2.6), 'sandstone'); }
      else tk.geo(planarUV(put(bx(fw, Hd, 0.5, 0, 0, ap)), 2.6), 'sandstone');
      if (!portal) tk.geo(planarUV(put(bx(fw, 0.5, 0.7, 0, 0, ap)), 1.4), 'honey');
      for (const y of [2.9, 5.6]) k.add(put(bx(fw, 0.12, 0.66, 0, y, ap)), HONEY, 1.06);
      if (portal) {
        const ar = archGeo(3.9, 4.6, 3.0, 0.3); ar.translate(0, 0, ap + 0.3); tk.geo(planarUV(put(ar), 1.4), 'honey'); k.add(put(archGeo(3.1, 4.1, 2.7, 0.34).translate(0, 0, ap + 0.3)), 0x0c0c10);
        for (let j = 0; j < 9; j++) { const a = Math.PI * (j + 0.5) / 9, vs = bx(0.16, 0.34, 0.12, 0, 0, 0); vs.rotateZ(a - Math.PI / 2); vs.translate(Math.cos(a) * 1.85, 3.0 + Math.sin(a) * 1.5, ap + 0.5); k.add(put(vs), HONEY, j % 2 ? 1.1 : 0.9); }
        { const cg = new THREE.PlaneGeometry(1.1, 1.1); cg.translate(0, 5.0, ap + 0.27); tk.geo(put(cg), 'carve'); }
        for (const sx of [-1, 1]) { const kk = new Kit(), gg = new Kit(); lantern(kk, gg, sx * 2.25, 2.6, ap + 0.3); const g1 = kk.geo(), g2 = gg.geo(); if (g1) k.add(put(g1), 0xffffff); if (g2) kg.add(put(g2), 0xffffff); }
      } else {
        mullion(k, tk, 0, 0.9, 2.6, 1.7, ap + 0.25, 4, 3, hash(i, 91) < 0.3 ? 1 : 0, put);
        mullion(k, tk, 0, 3.25, 2.6, 2.1, ap + 0.25, 4, 4, i % 4 === 0 ? 2 : hash(i, 17) < 0.35 ? 1 : 0, put);
        // a traceried rose over the tall light
        { const rg = new THREE.TorusGeometry(0.62, 0.08, 5, 14); rg.translate(0, 6.55, ap + 0.27); k.add(put(rg), HONEY, 1.08); const dg = new THREE.CircleGeometry(0.6, 14); dg.translate(0, 6.55, ap + 0.26); if (i % 4 === 0) kg.add(put(dg), 0x58c878); else k.add(put(dg), 0x0e1016);
          for (let j = 0; j < 4; j++) { const sp = bx(1.2, 0.05, 0.05, 0, -0.025, 0); sp.rotateZ(j * Math.PI / 4); sp.translate(0, 6.55, ap + 0.29); k.add(put(sp), HONEY, 1.0); } }
      }
      // the frieze, the cornice on its dentils, the pierced parapet
      { const fr = bx(fw, 0.5, 0.06, 0, Hd - 1.05, ap + 0.26); tk.geo(put(planarUV(fr, 0.5)), 'strap'); }
      for (let u = -fw / 2 + 0.15; u < fw / 2; u += 0.3) k.add(put(bx(0.12, 0.1, 0.12, u, Hd - 0.5, ap + 0.32)), HONEY, 0.9);
      k.add(put(bx(fw + 0.1, 0.16, 0.9, 0, Hd - 0.4, ap + 0.1)), HONEY, 1.08);
      for (let u = -fw / 2 + 0.2; u < fw / 2; u += 0.36) { const bl = new THREE.CylinderGeometry(0.06, 0.1, 0.6, 5); bl.translate(u, Hd + 0.06, ap + 0.2); k.add(put(bl), HONEY, 0.94); }
      k.add(put(bx(fw + 0.06, 0.1, 0.34, 0, Hd + 0.36, ap + 0.2)), HONEY, 1.08);
      // the buttress on the angle, stepped, with a gargoyle and a tall pinnacle
      const pb = at(th + Math.PI / N), Rr = R + 0.1;
      tk.geo(planarUV(pb(bx(0.9, 3.0, 1.3, 0, 0, Rr + 0.25)), 1.4), 'honey'); tk.geo(planarUV(pb(bx(0.8, 2.7, 1.0, 0, 3.0, Rr + 0.12)), 1.4), 'honey'); tk.geo(planarUV(pb(bx(0.7, Hd - 5.2, 0.7, 0, 5.7, Rr)), 1.4), 'honey');
      for (const [y, d, zz] of [[3.0, 1.44, 0.25], [5.7, 1.14, 0.12], [Hd + 0.5, 0.9, 0]]) k.add(pb(bx(1.0, 0.1, d, 0, y - 0.05, Rr + zz)), HONEY, 1.1);
      pinnacle(k, 0, Hd + 0.55, Rr, 1.9, 0.26, pb);
      if (i % 2) { k.add(pb(bx(0.2, 0.2, 0.8, 0, Hd - 0.75, Rr + 0.7)), 0x5a564c); k.add(pb(bx(0.3, 0.26, 0.3, 0, Hd - 0.7, Rr + 1.15)), 0x5a564c, 1.1); }
    }
    // the dome: lead, ribbed on every angle, a moulded foot
    const yb = Hd + 0.2, Rd = ap - 0.6, Dh = 8.6, prof = (t) => [Rd * Math.pow(Math.cos(t * Math.PI / 2), 0.86) + 0.0, yb + Dh * Math.sin(t * Math.PI / 2)];
    const pts = []; for (let j = 0; j <= 12; j++) { const [r, y] = prof(j / 12 * 0.9); pts.push(new THREE.Vector2(r, y)); }
    const dome = new THREE.LatheGeometry(pts, 32); dome.translate(OFF, 0, OFF); tk.geo(planarUV(dome, 1.6), 'roof', { rough: 0.6 });
    { const ft = new THREE.CylinderGeometry(Rd + 0.25, Rd + 0.45, 0.36, 32); ft.translate(OFF, yb, OFF); k.add(ft, LEAD, 1.15); }
    for (let i = 0; i < N; i++) {
      const pb = at(i * 2 * Math.PI / N + Math.PI / N);
      for (let j = 0; j < 12; j++) { const [r0, y0] = prof(j / 12 * 0.9), [r1, y1] = prof((j + 1) / 12 * 0.9), len = Math.hypot(r1 - r0, y1 - y0), g = bx(0.26, 0.2, len + 0.04, 0, -0.1, 0); g.rotateX(Math.atan2(y1 - y0, r0 - r1)); g.translate(0, (y0 + y1) / 2, (r0 + r1) / 2 + 0.08); k.add(pb(g), LEAD, 1.3); }
      { const [r0, y0] = prof(0.02); const g = new THREE.SphereGeometry(0.22, 6, 5); g.translate(0, y0 + 0.2, r0 + 0.2); k.add(pb(g), GILT); }
      // a lucarne in every other bay
      if (i % 2 === 0) { const [r0, y0] = prof(0.2), put = at(i * 2 * Math.PI / N), pl = (g) => put(g.translate(0, y0 - 0.5, r0 + 0.1));
        tk.geo(planarUV(pl(shapedGable(0.95, 2.1, 0.3)), 2.6), 'sandstone'); mullion(k, tk, 0, y0 - 0.2, 0.8, 0.9, r0 + 0.26, 2, 2, hash(i, 5) < 0.6 ? 1 : 0, put, false);
        pinnacle(k, 0, y0 - 0.5 + 2.1 * 1.14, r0 + 0.1, 0.5, 0.07, put);
        const rg = faces([[[-0.95, 0, 0], [0, 2.0, 0], [0, 2.0, -2.2], [-0.95, 0, -2.2]], [[0.95, 0, 0], [0, 2.0, 0], [0, 2.0, -2.2], [0.95, 0, -2.2]]]); tk.geo(planarUV(pl(rg), 1.6), 'roof', { rough: 0.6 }); }
    }
    // the gallery and the lantern
    const [rt, yt] = prof(0.9), put0 = (g) => g.translate(OFF, 0, OFF);
    k.add(put0(new THREE.CylinderGeometry(rt + 0.7, rt + 0.3, 0.3, 16).translate(0, yt, 0)), HONEY, 1.06);
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; k.cyl(0.05, 0.08, 0.6, OFF + Math.cos(a) * (rt + 0.55), yt + 0.15, OFF + Math.sin(a) * (rt + 0.55), HONEY, 0.94, 5); }
    k.add(put0(new THREE.TorusGeometry(rt + 0.55, 0.06, 4, 24).rotateX(Math.PI / 2).translate(0, yt + 0.78, 0)), HONEY, 1.08);
    const lr = rt * 0.72, lh = 3.2, ly = yt + 0.15;
    tk.geo(planarUV(put0(new THREE.CylinderGeometry(lr + 0.2, lr + 0.3, 0.7, 8).translate(0, ly + 0.35, 0)), 2.6), 'sandstone');
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + Math.PI / 8, x = OFF + Math.cos(a) * lr, z = OFF + Math.sin(a) * lr; k.cyl(0.13, 0.16, lh - 0.7, x, ly + 0.7, z, HONEY, 1, 8).box(0.4, 0.12, 0.4, x, ly + lh - 0.1, z, HONEY, 1.08).box(0.36, 0.1, 0.36, x, ly + 0.7, z, HONEY, 1.08);
      const pa = at(i / 8 * Math.PI * 2), apl = lr * Math.cos(Math.PI / 8), aw = 2 * lr * Math.sin(Math.PI / 8) - 0.3; const ar = archGeo(aw + 0.3, 0.7, 0.1, 0.2); ar.translate(0, ly + lh - 0.75, apl); k.add(pa(ar), HONEY, 1.02); k.add(pa(archGeo(aw, 0.56, 0.05, 0.24).translate(0, ly + lh - 0.76, apl)), 0x0e1014); }
    kg.add(put0(new THREE.SphereGeometry(0.55, 10, 8).translate(0, ly + 1.7, 0)), 0x7cf0a0); k.cyl(0.04, 0.04, 1.2, OFF, ly + lh - 1.1, OFF, IRON, 1, 5);
    k.add(put0(new THREE.CylinderGeometry(lr + 0.5, lr + 0.4, 0.22, 8).translate(0, ly + lh + 0.1, 0)), HONEY, 1.08);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + Math.PI / 8; pinnacle(k, OFF + Math.cos(a) * (lr + 0.3), ly + lh + 0.2, OFF + Math.sin(a) * (lr + 0.3), 0.7, 0.09); }
    const cap = ogee(lr + 0.25, 3.4, 8); cap.translate(OFF, ly + lh + 0.2, OFF); tk.geo(planarUV(cap, 1.4), 'roof', { rough: 0.6 });
    k.cyl(0.04, 0.09, 1.8, OFF, ly + lh + 3.5, OFF, IRON, 1, 6).ball(0.2, OFF, ly + lh + 5.2, OFF, GILT).box(0.9, 0.06, 0.06, OFF, ly + lh + 4.6, OFF, IRON).box(0.06, 0.06, 0.9, OFF, ly + lh + 4.6, OFF, IRON).cone(0.1, 0.4, OFF, ly + lh + 5.4, OFF, GILT, 1, 4);
  }),
  // the frontispiece: the arched door between two slim octagonal turrets with ogee caps and spikes, a canted oriel
  // of three tiers rising over the door to a lettered parapet, the family's arms on its corbel, lanterns, steps.
  // The clock tower rises behind it.
  drGable: (def, w, h) => piece(`gable:${w}x${h}`, (k, kg, tk) => {
    const top = FLOORS * STOREY, z = 0.4, hw = (w - 2) / 2;
    tk.box('sandstone', w - 2, top, 0.5, 0, 0, z, 2.6);
    const door = archGeo(4.0, 3.0, 2.0, 0.6); door.translate(0, 0, z + 0.05); tk.geo(planarUV(door, 1.4), 'honey');
    // the great door in the arch: two leaves of dark oak, planked and studded, strap hinges, ring pulls, a lit fanlight
    { const dz = z + 0.36, lf = archGeo(3.3, 2.75, 1.9, 0.1); lf.translate(0, 0, dz); k.add(lf, 0x2e1c10);
      for (let u = -1.5; u <= 1.51; u += 0.3) k.box(0.025, Math.abs(u) > 1.2 ? 2.0 : 2.5, 0.03, u, 0.04, dz + 0.05, 0x1a0e08);
      k.box(0.07, 2.7, 0.06, 0, 0, dz + 0.06, 0x1a0e08).box(3.3, 0.16, 0.05, 0, 0, dz + 0.06, 0x20140c).box(3.3, 0.08, 0.06, 0, 1.9, dz + 0.06, 0x1a0e08);
      for (const sx of [-1, 1]) {
        for (const y of [0.45, 1.05, 1.65]) { k.box(1.2, 0.07, 0.03, sx * 1.0, y, dz + 0.07, IRON); k.cone(0.06, 0.16, sx * 0.36, y + 0.035, dz + 0.07, IRON, 1, 4); for (let j = 0; j < 4; j++) k.ball(0.028, sx * (0.5 + j * 0.32), y + 0.035, dz + 0.09, 0x6a6a70); }
        k.cyl(0.11, 0.11, 0.03, sx * 0.22, 1.0, dz + 0.08, IRON, 1, 10); k.box(0.05, 0.2, 0.04, sx * 0.22, 0.86, dz + 0.1, GILT);
        k.box(0.5, 0.5, 0.02, sx * 0.55, 2.02, dz + 0.07, 0x101216);
      }
      kg.box(0.9, 0.42, 0.02, 0, 2.06, dz + 0.075, 0xe0a850); for (const u of [-0.3, 0, 0.3]) k.box(0.03, 0.44, 0.03, u, 2.05, dz + 0.09, 0x1a0e08); }
    for (let i = 0; i < 9; i++) { const a = Math.PI * (i + 0.5) / 9, vs = bx(0.14, 0.3, 0.1, 0, 0, 0); vs.rotateZ(a - Math.PI / 2); vs.translate(Math.cos(a) * 1.75, 2.0 + Math.sin(a) * 0.95, z + 0.4); k.add(vs, HONEY, i % 2 ? 1.1 : 0.9); }
    { const en = bx(4.3, 0.34, 0.5, 0, 3.06, z + 0.35); tk.geo(planarUV(en, 0.34), 'strap'); }
    k.box(4.5, 0.08, 0.7, 0, 3.4, z + 0.4, HONEY, 1.1).box(w - 3, 0.07, 1.5, 0, 0, z + 1.0, 0x6e6a62).box(w - 4, 0.07, 1.1, 0, 0.07, z + 0.8, 0x7a766c);
    // the turrets either side of the door
    for (const sx of [-1, 1]) {
      const tx = sx * 2.75, tz = z + 0.4, R = 0.72, th = top + 2.3, ap = R * Math.cos(Math.PI / 8);
      const oct = new THREE.CylinderGeometry(R, R * 1.06, th, 8, 1, false); oct.rotateY(Math.PI / 8); oct.translate(tx, th / 2, tz); tk.geo(planarUV(oct, 2.6), 'sandstone');
      const ft = new THREE.CylinderGeometry(R + 0.12, R + 0.2, 0.4, 8); ft.rotateY(Math.PI / 8); ft.translate(tx, 0.2, tz); tk.geo(planarUV(ft, 1.4), 'honey');
      for (let s = 1; s <= FLOORS; s++) { const b = new THREE.CylinderGeometry(R + 0.09, R + 0.09, 0.12, 8); b.rotateY(Math.PI / 8); b.translate(tx, s * STOREY - 0.1, tz); tk.geo(planarUV(b, 1.4), 'honey'); }
      for (const a of [-Math.PI / 4, 0, Math.PI / 4, sx * Math.PI / 2]) {
        const put = (g) => { g.rotateY(a); g.translate(tx, 0, tz); return g; };
        for (let s = 0; s < FLOORS; s++) { k.add(put(bx(0.2, s === 0 ? 0.6 : 1.1, 0.03, 0, s * STOREY + (s === 0 ? 1.0 : 0.5), ap + 0.01)), 0x101216); k.add(put(bx(0.3, 0.06, 0.08, 0, s * STOREY + (s === 0 ? 1.62 : 1.62), ap + 0.03)), HONEY, 1.1); k.add(put(bx(0.3, 0.05, 0.08, 0, s * STOREY + (s === 0 ? 0.94 : 0.44), ap + 0.03)), HONEY, 1.05); }
        { const g = bx(R * 0.765, 0.3, 0.04, 0, top + 1.5, ap + 0.02); tk.geo(put(planarUV(g, 0.3)), 'strap'); }
      }
      for (const y of [top + 1.35, top + 1.86]) { const b = new THREE.CylinderGeometry(R + 0.12, R + 0.12, 0.1, 8); b.rotateY(Math.PI / 8); b.translate(tx, y, tz); tk.geo(planarUV(b, 1.4), 'honey'); }
      for (let i = 0; i < 8; i++) { const ca = (i / 8) * Math.PI * 2 + Math.PI / 8; pinnacle(k, tx + Math.sin(ca) * (R + 0.04), th, tz + Math.cos(ca) * (R + 0.04), 0.36, 0.06); }
      const cap = ogee(R + 0.04, 1.9, 8); cap.rotateY(Math.PI / 8); cap.translate(tx, th, tz); tk.geo(planarUV(cap, 1.4), 'roof', { rough: 0.6 });
      k.cyl(0.02, 0.07, 1.3, tx, th + 1.85, tz, IRON, 1, 5).cone(0.07, 0.2, tx, th + 3.1, tz, GILT, 1, 4);
      lantern(k, kg, tx - sx * 0.2, 1.9, tz + ap * 0.92);
      k.box(0.5, 0.5, 0.5, sx * 4.0, 0, z + 1.2, 0x7e7a70).cyl(0.2, 0.12, 0.3, sx * 4.0, 0.5, z + 1.2, 0x8e8a80, 1, 8); potBall(k, sx * 4.0, 0.78, z + 1.2, 0.8);
    }
    // the oriel over the door
    const oc = z + 0.2, R = 1.5, ap = R * Math.cos(Math.PI / 8), oy = 3.48, oh = top - oy + 0.1;
    const bay = new THREE.CylinderGeometry(R, R, oh, 8, 1, false); bay.rotateY(Math.PI / 8); bay.translate(0, oy + oh / 2, oc); tk.geo(planarUV(bay, 2.6), 'sandstone');
    const cb = new THREE.CylinderGeometry(R + 0.1, 0.5, 0.6, 8); cb.rotateY(Math.PI / 8); cb.translate(0, oy - 0.3, oc); tk.geo(planarUV(cb, 1.4), 'honey');
    { const cg = new THREE.PlaneGeometry(0.8, 0.8); cg.translate(0, oy - 0.02, oc + R + 0.02); tk.geo(cg, 'carve'); }
    const tiers = [[oy + 0.3, 0.62, 2, 0], [2 * STOREY + 0.3, 1.5, 3, 1], [3 * STOREY + 0.3, 1.3, 3, 2]];
    for (const a of [-Math.PI / 4, 0, Math.PI / 4]) {
      const put = (g) => { g.rotateY(a); g.translate(0, 0, oc); return g; };
      for (const [y0, wh, rows, lit] of tiers) mullion(k, tk, 0, y0, 0.9, wh, ap + 0.01, 2, rows, a === 0 ? lit : lit === 1 ? 1 : 0, put);
      { const g = bx(R * 0.765, 0.46, 0.05, 0, top + 0.16, ap + 0.03); tk.geo(put(planarUV(g, 0.46)), 'strap'); }
      k.add(put(bx(R * 0.8, 0.07, 0.16, 0, top + 0.62, ap + 0.02)), HONEY, 1.08);
    }
    for (const y of [oy, 2 * STOREY - 0.08, 3 * STOREY - 0.08, top, top + 0.1]) { const b = new THREE.CylinderGeometry(R + 0.1, R + 0.1, 0.1, 8); b.rotateY(Math.PI / 8); b.translate(0, y, oc); tk.geo(planarUV(b, 1.4), 'honey'); }
    for (let i = 0; i < 4; i++) { const ca = -3 * Math.PI / 8 + i * Math.PI / 4; pinnacle(k, Math.sin(ca) * (R + 0.02), top + 0.66, oc + Math.cos(ca) * (R + 0.02), 0.5, 0.08); }
    // the lettered parapet across the front, the outer piers
    for (const sx of [-1, 1]) { const g = bx(hw - 1.4, 0.46, 0.05, sx * (hw + 1.5) / 2 + sx * 0.0, top + 0.16, z + 0.3); tk.geo(planarUV(g, 0.46), 'strap'); k.box(hw - 1.3, 0.07, 0.3, sx * (hw + 1.5) / 2, top + 0.62, z + 0.2, HONEY, 1.08); }
    for (const sx of [-1, 1]) {
      tk.box('honey', 0.5, top + 0.7, 0.5, sx * hw, 0, z + 0.02, 1.4);
      for (let s = 1; s <= FLOORS; s++) k.box(0.62, 0.1, 0.62, sx * hw, s * STOREY - 0.1, z + 0.02, HONEY, 1.08);
      pinnacle(k, sx * hw, top + 0.7, z + 0.02, 1.2, 0.18);
    }
    for (let u = -hw + 0.3; u <= hw - 0.29; u += 0.25) k.box(0.1, 0.08, 0.1, u, top - 0.14, z + 0.3, HONEY, 0.9);
    k.box(w - 1.9, 0.12, 0.62, 0, top - 0.06, z + 0.02, HONEY, 1.08);
  }),
  // an end pavilion of the south front: a projecting bay with great grids of leaded lights on the two tall floors,
  // an octagonal turret with an ogee cap at each corner, a carved cresting and a shaped gable over it
  drEndBay: (def, w, h) => piece(`endbay:${w}x${h}`, (k, kg, tk) => {
    const top = FLOORS * STOREY, d = h - 0.4, Z = d / 2, bw = w - 2.6;
    tk.box('sandstone', bw, top, d, 0, 0, 0, 2.6);
    tk.box('honey', bw + 0.1, 0.34, d + 0.1, 0, 0, 0, 1.4);
    for (let s = 1; s < FLOORS; s++) tk.box('honey', bw + 0.06, 0.1, d + 0.06, 0, s * STOREY - 0.12, 0, 1.4);
    mullion(k, tk, 0, 0.74, 3.6, 0.92, Z, 6, 2, 0);
    mullion(k, tk, 0, STOREY + 0.3, bw - 2.6, 1.6, Z, 8, 3, 1); mullion(k, tk, 0, 2 * STOREY + 0.3, bw - 2.6, 1.56, Z, 8, 3, 0); mullion(k, tk, 0, 3 * STOREY + 0.3, bw - 4.2, 1.0, Z, 6, 2, 2);
    for (const sx of [-1, 1]) { tk.box('honey', 0.4, top - 0.6, 0.08, sx * (bw / 2 - 0.75), 0.3, Z + 0.02, 1.4); for (let s = 1; s <= FLOORS; s++) k.box(0.5, 0.07, 0.14, sx * (bw / 2 - 0.75), s * STOREY - (s === FLOORS ? 0.72 : 0.24), Z + 0.03, HONEY, 1.08); }
    for (const sx of [-1, 1]) for (const s of [1, 2]) { const cg = new THREE.PlaneGeometry(0.44, 0.44); cg.translate(sx * (bw / 2 - 0.75), s * STOREY + 1.1, Z + 0.07); tk.geo(cg, 'carve'); }
    { const fr = bx(bw, 0.34, 0.05, 0, top - 0.58, Z + 0.01); tk.geo(planarUV(fr, 0.34), 'strap'); }
    for (let u = -bw / 2 + 0.125; u < bw / 2; u += 0.25) k.box(0.1, 0.08, 0.1, u, top - 0.24, Z + 0.05, HONEY, 0.9);
    tk.box('honey', bw + 0.1, 0.18, d + 0.3, 0, top - 0.16, 0, 1.4);
    // the cresting and the gable
    { const fr = bx(bw, 0.5, 0.06, 0, top + 0.02, Z - 0.1); tk.geo(planarUV(fr, 0.5), 'strap'); }
    tk.geo(planarUV(shapedGable(bw * 0.36, 3.2, 0.4).translate(0, top + 0.5, Z - 0.25), 2.6), 'sandstone');
    mullion(k, tk, 0, top + 0.9, 1.5, 0.9, Z - 0.05, 3, 2, 0);
    { const cg = new THREE.PlaneGeometry(0.8, 0.8); cg.translate(0, top + 2.5, Z - 0.04); tk.geo(cg, 'carve'); }
    pinnacle(k, 0, top + 0.5 + 3.2 * 1.14, Z - 0.25, 1.0, 0.13); for (const sx of [-1, 1]) { pinnacle(k, sx * bw * 0.36, top + 0.5 + 3.2 * 0.16, Z - 0.25, 0.7, 0.11); pinnacle(k, sx * bw * 0.36 * 0.66, top + 0.5 + 3.2 * 0.54, Z - 0.25, 0.55, 0.09); pinnacle(k, sx * (bw / 2 - 0.75), top + 0.52, Z - 0.1, 0.7, 0.1); }
    const rg = new THREE.CylinderGeometry(2.6, 2.6, d + 2, 3, 1); rg.rotateX(Math.PI / 2); rg.rotateZ(Math.PI); rg.scale(1, 0.8, 1); rg.translate(0, top + 1.4, -1.2); tk.geo(planarUV(rg, 1.6), 'roof', { rough: 0.6 });
    // the corner turrets
    for (const sx of [-1, 1]) {
      const tx = sx * (w / 2 - 0.85), tz = Z - 0.5, R = 0.82, th = top + 1.9, ap = R * Math.cos(Math.PI / 8);
      const oct = new THREE.CylinderGeometry(R, R * 1.05, th, 8, 1, false); oct.rotateY(Math.PI / 8); oct.translate(tx, th / 2, tz); tk.geo(planarUV(oct, 2.6), 'sandstone');
      const ft = new THREE.CylinderGeometry(R + 0.12, R + 0.2, 0.4, 8); ft.rotateY(Math.PI / 8); ft.translate(tx, 0.2, tz); tk.geo(planarUV(ft, 1.4), 'honey');
      for (let s = 1; s <= FLOORS; s++) { const b = new THREE.CylinderGeometry(R + 0.09, R + 0.09, 0.12, 8); b.rotateY(Math.PI / 8); b.translate(tx, s * STOREY - 0.1, tz); tk.geo(planarUV(b, 1.4), 'honey'); }
      for (const a of [0, sx * Math.PI / 4, sx * Math.PI / 2]) {
        const put = (g) => { g.rotateY(a); g.translate(tx, 0, tz); return g; };
        for (let s = 0; s < FLOORS; s++) { k.add(put(bx(0.22, s === 0 ? 0.6 : 1.1, 0.03, 0, s * STOREY + (s === 0 ? 1.0 : 0.5), ap + 0.01)), 0x101216); k.add(put(bx(0.32, 0.06, 0.08, 0, s * STOREY + 1.62, ap + 0.03)), HONEY, 1.1); }
        { const g = bx(R * 0.765, 0.3, 0.04, 0, top + 1.1, ap + 0.02); tk.geo(put(planarUV(g, 0.3)), 'strap'); }
      }
      for (const y of [top + 0.95, top + 1.46]) { const b = new THREE.CylinderGeometry(R + 0.12, R + 0.12, 0.1, 8); b.rotateY(Math.PI / 8); b.translate(tx, y, tz); tk.geo(planarUV(b, 1.4), 'honey'); }
      for (let i = 0; i < 8; i++) { const ca = (i / 8) * Math.PI * 2 + Math.PI / 8; pinnacle(k, tx + Math.sin(ca) * (R + 0.04), th, tz + Math.cos(ca) * (R + 0.04), 0.36, 0.06); }
      const cap = ogee(R + 0.04, 2.1, 8); cap.rotateY(Math.PI / 8); cap.translate(tx, th, tz); tk.geo(planarUV(cap, 1.4), 'roof', { rough: 0.6 });
      k.cyl(0.02, 0.07, 1.2, tx, th + 2.05, tz, IRON, 1, 5).cone(0.07, 0.2, tx, th + 3.2, tz, GILT, 1, 4);
    }
  }),
  // floors: a patterned surface laid flat; runners and rugs are stretched over their piece
  drFloor: (def, w, h, place) => {
    const skin = (place && place.skin) || 'parquet';
    const STRETCH = { crimson: 'crimsonRun', emerald: 'emeraldRun', rug: 'rugTex', hide: 'hideTex', fur: 'furTex' };
    const lay = { check: 'tiles' }[skin] || skin;
    return piece(`floor:${w}x${h}:${skin}`, (k, kg, tk) => {
      if (STRETCH[skin]) {
        const along = w >= h;
        const g = new THREE.PlaneGeometry(along ? w : h, along ? h : w); g.rotateX(-Math.PI / 2); if (!along) g.rotateY(Math.PI / 2); g.translate(0, 0.045, 0);
        tk.geo(g, STRETCH[skin], { cut: skin === 'hide' || skin === 'fur', lift: true });
      } else tk.plane(lay, w, h, 0, 0.025, 0, { parquet: 1.5, flag: 2, check: 1.2, boards: 2, weave: 2, slate: 1.6, cobble: 2.5 }[skin] || 1.5, { lift: true });
    });
  },
  // the void between the floors: nothing, with a little starlight in it
  drVoid: (def, w, h) => piece(`void:${w}x${h}`, (k, kg) => {
    k.box(w, 0.06, h, 0, 0, 0, 0x040306, 1);
    for (let i = 0; i < Math.min(30, w * h / 6); i++) kg.ball(0.03, (hash(i, w) - 0.5) * w * 0.95, 0.07, (hash(h, i) - 0.5) * h * 0.95, hash(i, i) > 0.5 ? 0x8a6aff : 0x6a6a9a, 0.6 + hash(i, 3) * 0.4);
  }),
  // doors: iron-banded oak under a pointed head; the great door is a pair
  drDoor: (def, w, h, place) => {
    const len = Math.max(w, h), f = faceOf(place) | (w >= h ? 0 : 1);
    return piece(`door:${len}`, (k, kg, tk) => {
      const dh = len >= 5 ? 2.0 : 1.9;
      const frame = archGeo(len - 0.05, dh, dh - 0.4, 0.4); tk.geo(planarUV(frame, 1.4), 'honey');
      const leaf = archGeo(len - 0.35, dh - 0.12, dh - 0.55, 0.16); leaf.translate(0, 0, 0.12); k.add(leaf, def.color, 1);
      for (const y of [0.3, 0.9, 1.5]) k.box(len - 0.4, 0.06, 0.05, 0, y, 0.22, IRON, 1);
      for (let u = -len / 2 + 0.4; u < len / 2 - 0.3; u += 0.35) k.box(0.04, dh - 0.7, 0.05, u, 0.15, 0.21, 0x1a0e08, 1);
      if (len >= 4) k.box(0.06, dh - 0.4, 0.05, 0, 0.1, 0.23, IRON, 1);
      k.ring(0.08, 0.02, len >= 4 ? -0.25 : 0.3, 1.0, 0.25, 0, 0, BRASS).ring(0.08, 0.02, len >= 4 ? 0.25 : 0.3, 1.0, -0.05, 0, 0, BRASS);
    }, f);
  },
  // the bookcase that is a door
  drSecret: (def, w, h, place) => piece('secret', (k) => {
    k.box(1.9, 1.95, 0.4, 0, 0, 0, MAHOG, 1);
    for (let s = 0; s < 4; s++) { k.box(1.8, 0.04, 0.42, 0, 0.12 + s * 0.46, 0, WOOD, 1.1); books(k, -0.85, 0.85, 0.16 + s * 0.46, 0.02, 0.32, 0.3, s * 11 + 3); }
    k.box(0.04, 0.4, 0.06, 0.88, 0.9, 0.22, BRASS, 1);
  }, faceOf(place)),
  drIronDoor: (def, w, h, place) => piece('irondoor', (k) => {
    k.box(1, 1.95, 0.24, 0, 0, 0, 0x2a2420, 1).box(0.84, 1.8, 0.1, 0, 0, 0.1, 0x4a2a1e, 1);
    for (let y = 0.2; y < 1.8; y += 0.3) k.box(0.84, 0.03, 0.04, 0, y, 0.16, 0x6a3a22, 1);
    k.box(0.12, 0.12, 0.06, 0.3, 0.95, 0.17, 0x8a5a2a, 1);
  }, faceOf(place)),
  // a barred gate in the vault
  drBars: (def, w, h) => piece(`bars:${Math.max(w, h)}`, (k) => {
    const len = Math.max(w, h);
    k.box(len, 0.1, 0.12, 0, 0, 0, IRON).box(len, 0.1, 0.12, 0, 1.85, 0, IRON).box(len, 0.06, 0.08, 0, 1.0, 0, IRON);
    for (let u = -len / 2 + 0.12; u < len / 2; u += 0.18) k.cyl(0.022, 0.022, 1.9, u, 0, 0, IRON, 1, 5).cone(0.04, 0.12, u, 1.9, 0, IRON, 1, 4);
  }, w >= h ? 0 : 1),
  // the stairs between the floors (and the broken stair whose steps float in violet mist)
  drStair: (def, w, h, place) => {
    const skin = (place && place.skin) || 'up', f = faceOf(place);
    return piece(`stair:${skin}`, (k, kg, tk) => {
      if (skin === 'up' || skin === 'broken') {
        for (let i = 0; i < 9; i++) {
          const y = i * 0.22, z = 1.3 - i * 0.3, broken = skin === 'broken' && i > 4;
          const lift = broken ? (i - 4) * 0.18 : 0, sx = broken ? (hash(i, 9) - 0.5) * 0.4 : 0;
          tk.box(skin === 'broken' ? 'flag' : 'timber', 2.6 - (broken ? hash(i) * 0.6 : 0), 0.18, 0.3, sx, y + lift, z, 1.2);
          if (!broken) k.box(2.7, 0.04, 0.34, 0, y + 0.18, z, MAHOG, 1); else kg.ball(0.06, sx + 0.9, y + lift - 0.05, z, ARC, 0.9);
          if (!broken || i < 6) for (const sx2 of [-1.35, 1.35]) k.cyl(0.035, 0.035, 0.6, sx2, y + 0.18, z, MAHOG, 1, 6);
        }
        if (skin !== 'broken') for (const sx2 of [-1.35, 1.35]) k.tilt(0.07, 3.0, 0.07, sx2, 0.78, 1.4, -1.0, 0, WOOD, 1.2);
        k.cyl(0.08, 0.08, 1.1, -1.35, 0, 1.4, MAHOG).ball(0.11, -1.35, 1.15, 1.4, GOLD).cyl(0.08, 0.08, 1.1, 1.35, 0, 1.4, MAHOG).ball(0.11, 1.35, 1.15, 1.4, GOLD);
        if (skin === 'broken') for (let i = 0; i < 6; i++) kg.ball(0.18 + hash(i, 4) * 0.15, (hash(i, 1) - 0.5) * 2.4, 1.6 + hash(i, 2) * 0.4, -1 + hash(i, 3) * 1.2, ARC, 0.35 + hash(i, 5) * 0.3);
      } else if (skin === 'down' || skin === 'landing') {
        k.box(2.8, 0.03, 2.8, 0, -0.02, 0, 0x060406, 1);
        for (let i = 0; i < 6; i++) tk.box('flag', 2.4, 0.06, 0.32, 0, 0.0 - i * 0.002, -1 + i * 0.34, 1.2);
        for (let i = 0; i < 6; i++) k.box(2.4, 0.02, 0.32, 0, 0.065, -1 + i * 0.34, 0x000000, 0.2 + i * 0.12);
        for (const [x, z, l, rot] of [[-1.4, 0, 2.8, 1], [1.4, 0, 2.8, 1], [0, -1.4, 2.8, 0]]) {
          for (let u = -l / 2 + 0.15; u < l / 2; u += 0.25) k.cyl(0.03, 0.04, 0.85, rot ? x : x + u, 0, rot ? z + u : z, MAHOG, 1, 6);
          k.box(rot ? 0.1 : l, 0.08, rot ? l : 0.1, x, 0.85, z, WOOD, 1.2);
        }
        if (skin === 'landing') for (let i = 0; i < 5; i++) kg.ball(0.12 + hash(i, 8) * 0.1, (hash(i, 6) - 0.5) * 2.2, 0.15, 1.0 + hash(i, 7) * 0.3, ARC, 0.5);
      } else if (skin === 'spiral') {
        k.cyl(0.12, 0.12, H, 0, 0, 0, MAHOG, 1, 10).ball(0.16, 0, H, 0, GOLD);
        for (let i = 0; i < 12; i++) { const a = i * 0.55, y = i * 0.16; k.tilt(1.3, 0.06, 0.38, Math.cos(a) * 0.7, y, Math.sin(a) * 0.7, 0, -a, WOOD, 1.1); k.cyl(0.025, 0.025, 0.7, Math.cos(a) * 1.3, y, Math.sin(a) * 1.3, IRON, 1, 5); }
      } else if (skin === 'trap') {
        k.box(1.2, 0.03, 1.2, 0, -0.02, 0, 0x020202, 1).box(1.3, 0.06, 0.08, 0, 0, -0.64, WOOD).box(1.3, 0.06, 0.08, 0, 0, 0.64, WOOD);
        k.tilt(1.2, 1.2, 0.06, 0, 0.03, -0.66, -0.2, 0, WOOD, 1.1);
        for (const sx of [-0.4, 0.4]) k.cyl(0.03, 0.03, 0.9, sx, -0.3, 0, OAKL, 1, 5);
        k.box(1.5, 0.08, 0.1, 0, 0, 0.75, MAHOG); k.box(0.12, 0.1, 0.12, 0.3, 0.6, -0.66, IRON);
      }
    }, f);
  },
  drArch: (def, w, h) => piece(`arch:${Math.max(w, h)}`, (k, kg, tk) => {
    const len = Math.max(w, h), g = archGeo(len + 0.2, H, H - 0.6, 0.5), cut = archGeo(len - 0.4, H - 0.15, H - 0.75, 0.6);
    void cut;
    const s = archShape(len + 0.2, H + 0.05, H - 0.55); const hole = new THREE.Path(); hole.moveTo(-len / 2 + 0.2, 0); hole.lineTo(-len / 2 + 0.2, H - 0.75); hole.quadraticCurveTo(-len / 2 + 0.2, H - 0.12, 0, H - 0.12); hole.quadraticCurveTo(len / 2 - 0.2, H - 0.12, len / 2 - 0.2, H - 0.75); hole.lineTo(len / 2 - 0.2, 0); s.holes.push(hole);
    const ag = new THREE.ExtrudeGeometry(s, { depth: 0.5, bevelEnabled: false, curveSegments: 6 }); ag.translate(0, 0, -0.25); tk.geo(planarUV(ag, 1.4), 'stone'); void g;
  }, w >= h ? 0 : 1),
  drBalustrade: (def, w, h) => piece(`bal:${Math.max(w, h)}`, (k) => {
    const len = Math.max(w, h);
    k.box(len, 0.1, 0.28, 0, 0, 0, MAHOG).box(len, 0.1, 0.3, 0, 0.82, 0, WOOD, 1.2);
    for (let u = -len / 2 + 0.12; u < len / 2; u += 0.24) { k.cyl(0.035, 0.05, 0.36, u, 0.1, 0, MAHOG, 1, 6).ball(0.055, u, 0.5, 0, MAHOG, 1).cyl(0.05, 0.035, 0.3, u, 0.52, 0, MAHOG, 1, 6); }
    for (const u of [-len / 2 + 0.1, len / 2 - 0.1]) k.box(0.18, 1.0, 0.18, u, 0, 0, WOOD, 1).ball(0.1, u, 1.08, 0, GOLD);
  }, w >= h ? 0 : 1),

  // ---------- light ----------
  drChandelier: () => piece('chandelier', (k, kg) => {
    const y = 1.85;
    k.cyl(0.015, 0.015, 0.5, 0, y - 0.2, 0, IRON, 1, 4);
    for (const [r, yy, n] of [[0.55, y - 0.55, 10], [0.32, y - 0.32, 6]]) {
      k.ring(r, 0.025, 0, yy, 0, Math.PI / 2, 0, IRON).ring(r + 0.04, 0.012, 0, yy - 0.04, 0, Math.PI / 2, 0, GOLD);
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; candle(k, kg, Math.cos(a) * r, yy + 0.02, Math.sin(a) * r, 0.08); k.ball(0.03, Math.cos(a) * r, yy - 0.06, Math.sin(a) * r, 0xc8e0ff, 0.9); }
    }
    k.cone(0.08, 0.25, 0, y - 0.78, 0, GOLD, 1, 8);
  }),
  drSconce: () => piece('sconce', (k, kg) => { k.box(0.14, 0.3, 0.06, 0, 1.1, -0.45, IRON).tilt(0.04, 0.24, 0.04, 0, 1.2, -0.42, 0.7, 0, IRON); k.cone(0.06, 0.08, 0, 1.36, -0.3, IRON, 1, 6); flame(kg, 0, 1.44, -0.3, 1.6); }),
  drCandelabra: () => piece('dcandelabra', (k, kg) => {
    k.cyl(0.16, 0.2, 0.06, 0, 0, 0, IRON).cyl(0.025, 0.03, 1.3, 0, 0.06, 0, IRON, 1, 6).ring(0.2, 0.015, 0, 1.25, 0, Math.PI / 2, 0, IRON);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2, r = i ? 0.2 : 0; k.cyl(0.03, 0.025, 0.04, Math.cos(a) * r, 1.3, Math.sin(a) * r, GOLD, 1, 6); candle(k, kg, Math.cos(a) * r, 1.34, Math.sin(a) * r, 0.14); }
  }),
  drOrb: () => piece('orb', (k, kg) => { kg.ball(0.16, 0, 1.4, 0, ARC, 1); kg.ball(0.24, 0, 1.4, 0, 0x4a2a8a, 0.35); k.ring(0.28, 0.012, 0, 1.4, 0, 0.5, 0.3, GOLD); }),
  drCandles: () => piece('candles', (k, kg) => { for (let i = 0; i < 4; i++) { const a = i * 1.7; candle(k, kg, Math.cos(a) * 0.25, 0, Math.sin(a) * 0.25, 0.08 + hash(i) * 0.12); } }),

  // ---------- the hall ----------
  drClock: (def, w, h, place) => piece('clock', (k, kg) => {
    k.box(0.5, 0.3, 0.36, 0, 0, 0, MAHOG).box(0.4, 1.2, 0.3, 0, 0.3, 0, MAHOG, 1.1).box(0.52, 0.5, 0.36, 0, 1.5, 0, MAHOG).cone(0.32, 0.2, 0, 2.0, 0, MAHOG, 1, 4);
    k.cyl(0.17, 0.17, 0.02, 0, 1.75, 0.18, CREAM, 1, 16).box(0.02, 0.12, 0.01, 0, 1.75, 0.2, IRON).box(0.08, 0.02, 0.01, 0.03, 1.75, 0.2, IRON);
    k.box(0.24, 0.9, 0.02, 0, 0.45, 0.16, 0x0a0a0a).cyl(0.01, 0.01, 0.6, 0, 0.6, 0.17, GOLD, 1, 4).cyl(0.07, 0.07, 0.02, 0, 0.6, 0.17, GOLD, 1, 12);
  }, faceOf(place)),
  drBust: (def, w, h, place) => { const v = vOf(place, 3); return piece(`bust:${v}`, (k) => {
    k.cyl(0.2, 0.24, 0.08, 0, 0, 0, MAHOG).cyl(0.13, 0.16, 0.9, 0, 0.08, 0, v === 1 ? BLACKM : MAHOG, 1, 8).box(0.32, 0.08, 0.32, 0, 0.98, 0, GOLD, 0.8);
    k.box(0.34, 0.16, 0.18, 0, 1.06, 0, MARBLE).cyl(0.06, 0.07, 0.1, 0, 1.22, 0, MARBLE, 1, 8).ball(0.12, 0, 1.4, 0, MARBLE, 1, 1.2);
    if (v === 2) k.cone(0.13, 0.14, 0, 1.5, 0, MARBLE, 1, 8);
  }, faceOf(place)); },
  drLion: (def, w, h, place) => piece('lion', (k) => {
    const s = 0x7a7470;
    k.box(0.7, 0.35, 1.7, 0, 0, 0, STONE).box(0.5, 0.45, 1.0, 0, 0.35, -0.15, s).box(0.46, 0.5, 0.4, 0, 0.6, 0.45, s, 1.05);
    k.ball(0.32, 0, 0.95, 0.5, s, 0.9).box(0.3, 0.26, 0.3, 0, 0.78, 0.72, s, 1.05).box(0.18, 0.12, 0.12, 0, 0.82, 0.88, s);
    for (const sx of [-0.15, 0.15]) k.box(0.13, 0.4, 0.16, sx, 0.35, 0.68, s);
    k.tilt(0.06, 0.6, 0.06, 0, 0.45, -0.7, -1.2, 0, s);
  }, faceOf(place) ^ ((w > h) ? 1 : 0)),
  drBookcase: (def, w, h, place) => piece('bookcase', (k) => {
    k.box(1.95, 2.0, 0.42, 0, 0, -0.04, MAHOG, 1);
    for (let s = 0; s < 5; s++) { k.box(1.85, 0.04, 0.4, 0, 0.1 + s * 0.38, 0, WOOD, 1.15); books(k, -0.88, 0.88, 0.14 + s * 0.38, 0.03, 0.3, 0.28, s * 7 + 1); }
    for (const sx of [-0.66, 0, 0.66]) { const a = archGeo(0.6, 0.3, 0.12, 0.04); a.translate(sx, 1.7, 0.2); k.add(a, WOOD, 1.2); }
    k.box(2.05, 0.12, 0.48, 0, 1.95, -0.04, MAHOG, 1.2);
    for (const sx of [-0.97, 0.97]) k.cyl(0.04, 0.04, 2.0, sx, 0, 0.2, WOOD, 1.2, 6);
  }, faceOf(place)),
  drPortrait: (def, w, h, place) => { const v = vOf(place, 4); return piece(`portrait:${v}`, (k, kg) => {
    const BG = [0x1a1410, 0x241a14, 0x14181a, 0x1a1418][v];
    k.box(1.0, 1.25, 0.06, 0, 0.75, -0.44, GOLD, 0.9).box(0.82, 1.06, 0.03, 0, 0.84, -0.41, BG);
    k.box(0.4, 0.34, 0.01, 0, 0.92, -0.395, [0x2a1a2a, 0x3a1a14, 0x1a2a3a, 0x3a2a1a][v]).ball(0.12, 0, 1.4, -0.395, 0xc8a890, 0.8, 1.2);
    kg.ball(0.016, -0.04, 1.42, -0.37, 0xd8ff6a, 1); kg.ball(0.016, 0.04, 1.42, -0.37, 0xd8ff6a, 1); // the eyes follow you
  }, faceOf(place)); },
  drDrape: (def, w, h, place) => piece('drape', (k) => {
    k.cyl(0.03, 0.03, 2.0, -1.0, 1.85, -0.38, GOLD, 1, 6);
    for (const sx of [-0.78, 0.78]) for (let i = 0; i < 4; i++) k.box(0.13, 1.8, 0.1, sx + (i - 1.5) * 0.1, 0.02, -0.33 + (i % 2) * 0.04, CRIMSON, 0.8 + (i % 2) * 0.3);
    for (let i = 0; i < 8; i++) k.ball(0.14, -0.85 + i * 0.24, 1.72, -0.32, CRIMSON, 0.9, 0.6);
    for (let i = 0; i < 12; i++) k.cyl(0.012, 0.02, 0.14, -0.9 + i * 0.165, 1.52, -0.25, GOLD, 1, 4);
    for (const sx of [-0.78, 0.78]) k.ring(0.12, 0.025, sx, 0.9, -0.28, 0, 0, GOLD);
  }, faceOf(place)),

  // ---------- dining and kitchen ----------
  drBanquet: (def, w, h, place) => piece(`banquet:${Math.max(w, h)}`, (k, kg) => {
    const L = Math.max(w, h) - 0.2;
    k.box(L, 0.08, 1.4, 0, 0.72, 0, MAHOG, 1.1).box(L - 0.1, 0.012, 0.5, 0, 0.8, 0, CRIMSON, 1).box(L + 0.04, 0.04, 1.44, 0, 0.7, 0, GOLD, 0.6);
    for (let u = -L / 2 + 0.4; u < L / 2; u += (L - 0.8) / 3) for (const z of [-0.5, 0.5]) { k.cyl(0.06, 0.04, 0.72, u, 0, z, MAHOG, 1, 8).ball(0.08, u, 0.25, z, MAHOG, 1.1); }
    for (let u = -L / 2 + 0.8; u < L / 2 - 0.5; u += 0.55) for (const z of [-0.42, 0.42]) { k.cyl(0.11, 0.11, 0.015, u, 0.8, z, CREAM, 1, 12).cyl(0.02, 0.025, 0.12, u + 0.15, 0.8, z * 0.7, 0xc8c8d0, 1, 6); }
    for (const u of [-L / 4, L / 4]) { k.cyl(0.08, 0.1, 0.04, u, 0.8, 0, 0xc8c8d0).cyl(0.02, 0.02, 0.3, u, 0.84, 0, 0xc8c8d0, 1, 6); for (let i = 0; i < 3; i++) candle(k, kg, u + (i - 1) * 0.12, 1.14, 0, 0.12); }
    k.ball(0.18, 0, 0.88, 0, 0x6a2a1a, 1, 0.6).cyl(0.22, 0.26, 0.04, 0, 0.8, 0, 0xc8c8d0, 1, 12);
  }, w >= h ? 0 : 1),
  drChair: (def, w, h, place) => piece('chair', (k) => {
    k.box(0.46, 0.08, 0.44, 0, 0.42, 0, MAHOG).box(0.4, 0.06, 0.38, 0, 0.5, 0, CRIMSON, 0.9);
    for (const [x, z] of [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]]) k.cyl(0.025, 0.02, 0.42, x, 0, z, MAHOG, 1, 6);
    k.box(0.46, 0.85, 0.05, 0, 0.5, -0.2, MAHOG).box(0.34, 0.6, 0.02, 0, 0.62, -0.17, CRIMSON, 0.8);
    const a = archGeo(0.46, 0.2, 0.04, 0.05); a.translate(0, 1.35, -0.2); k.add(a, MAHOG, 1); k.ball(0.04, 0, 1.56, -0.2, GOLD);
  }, faceOf(place)),
  drFireplace: (def, w, h, place) => piece('fireplace', (k, kg) => {
    k.box(1.9, 0.12, 0.6, 0, 0, 0, BLACKM).box(0.3, 1.1, 0.45, -0.75, 0.12, -0.05, MARBLE).box(0.3, 1.1, 0.45, 0.75, 0.12, -0.05, MARBLE);
    k.box(1.9, 0.3, 0.5, 0, 1.15, -0.05, MARBLE).box(2.1, 0.08, 0.6, 0, 1.45, 0, MARBLE, 1.05).box(2.0, 0.05, 0.62, 0, 1.18, 0, GOLD, 0.7);
    k.box(1.2, 0.95, 0.12, 0, 0.12, -0.25, 0x0a0806).box(1.0, 1.5, 0.1, 0, 1.53, -0.25, MARBLE, 0.8);
    for (const sx of [-0.6, 0.6]) k.ball(0.07, sx, 1.62, -0.05, GOLD); k.box(0.5, 0.26, 0.2, 0, 1.53, -0.1, 0x8ab8a0, 0.7);
    for (let i = 0; i < 3; i++) k.tilt(0.1, 0.1, 0.7, (i - 1) * 0.15, 0.2, -0.1, 0, i * 0.3, 0x2a1a10);
    kg.cone(0.2, 0.42, -0.12, 0.25, -0.1, FLAME, 1, 6); kg.cone(0.15, 0.34, 0.15, 0.25, -0.06, 0xff7a2a, 1, 6); kg.ball(0.15, 0, 0.28, -0.1, 0xff5a1a, 0.9);
    k.cyl(0.015, 0.015, 0.7, 0.9, 0.12, 0.25, IRON, 1, 4).cyl(0.015, 0.015, 0.7, 0.95, 0.12, 0.2, IRON, 1, 4);
  }, faceOf(place)),
  drLamp: (def, w, h, place) => piece('lamp', (k, kg) => {
    k.cyl(0.18, 0.22, 0.06, 0, 0, 0, GOLD, 0.8);
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0.06, 0), new THREE.Vector3(0, 1.9, 0), new THREE.Vector3(0, 1.6, 0.6));
    k.add(new THREE.TubeGeometry(curve, 12, 0.02, 5), GOLD, 0.9);
    k.cyl(0.22, 0.12, 0.26, 0, 1.3, 0.6, CREAM, 0.95, 12); kg.ball(0.08, 0, 1.38, 0.6, 0xffe0a0, 1);
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; k.cyl(0.006, 0.006, 0.08, Math.cos(a) * 0.22, 1.22, 0.6 + Math.sin(a) * 0.22, CREAM, 1, 3); }
  }, faceOf(place)),
  drRange: (def, w, h, place) => piece('range', (k, kg, tk) => {
    tk.box('stone', 2.9, 1.0, 0.8, 0, 0, -0.05, 1.2);
    k.box(2.95, 0.08, 0.85, 0, 1.0, -0.05, IRON).box(2.7, 1.0, 0.3, 0, 1.08, -0.35, 0x1a1616);
    for (const sx of [-0.9, 0, 0.9]) { k.box(0.6, 0.45, 0.04, sx, 0.25, 0.36, IRON).ring(0.04, 0.012, sx + 0.2, 0.5, 0.39, 0, 0, BRASS); kg.box(0.4, 0.06, 0.02, sx, 0.3, 0.37, BLUEFIRE, 0.9); }
    for (const sx of [-1, -0.3, 0.6]) { k.cyl(0.2, 0.17, 0.25, sx, 1.08, 0.05, COPPER, 0.9, 10); kg.cone(0.12, 0.12, sx, 1.03, 0.05, BLUEFIRE, 0.8, 6); }
    k.box(2.9, 0.06, 0.06, 0, 1.75, 0.1, IRON);
    for (let i = 0; i < 5; i++) k.cyl(0.11, 0.09, 0.14, -1.1 + i * 0.55, 1.45, 0.1, COPPER, 1, 10).cyl(0.006, 0.006, 0.18, -1.1 + i * 0.55, 1.59, 0.1, IRON, 1, 3);
  }, faceOf(place)),
  drCauldron: () => piece('dcauldron', (k, kg) => {
    for (let i = 0; i < 3; i++) { const a = i * 2.1; k.tilt(0.05, 1.3, 0.05, Math.cos(a) * 0.7, 0, Math.sin(a) * 0.7, -0.3, -a + Math.PI / 2, IRON); }
    k.ball(0.6, 0, 0.6, 0, IRON, 1, 0.8).ring(0.55, 0.05, 0, 0.92, 0, Math.PI / 2, 0, IRON, 1.3);
    kg.cyl(0.52, 0.52, 0.02, 0, 0.9, 0, 0x5aff8a, 0.6, 14); kg.cone(0.35, 0.3, 0, 0, 0, BLUEFIRE, 0.8, 7);
  }),
  drCounter: (def, w, h, place) => piece('counter', (k) => {
    k.box(1.9, 0.85, 0.7, 0, 0, 0, MAHOG).box(1.95, 0.12, 0.75, 0, 0.85, 0, OAKL, 1.1);
    for (const sx of [-0.5, 0.5]) k.box(0.8, 0.6, 0.02, sx, 0.12, 0.36, WOOD, 1.1);
    k.box(0.4, 0.04, 0.3, -0.4, 0.97, 0, 0x8a6a4a).box(0.16, 0.02, 0.06, 0.3, 0.97, 0.1, 0xc8c8d0).ball(0.12, 0.6, 1.05, -0.1, 0x8a4a2a, 1, 0.7);
  }, faceOf(place)),
  drWardrobe: (def, w, h, place) => piece('wardrobe', (k) => {
    k.box(1.8, 1.9, 0.6, 0, 0, 0, MAHOG).box(1.9, 0.12, 0.66, 0, 1.9, 0, MAHOG, 1.2).cone(0.3, 0.2, 0, 2.02, 0, MAHOG, 1, 4);
    for (const sx of [-0.44, 0.44]) { const a = archGeo(0.76, 1.5, 1.2, 0.04); a.translate(sx, 0.2, 0.31); k.add(a, WOOD, 1.2); k.ball(0.035, sx * 0.15, 1.0, 0.34, BRASS); }
  }, faceOf(place)),
  drShelves: (def, w, h, place) => piece('shelves', (k) => {
    k.box(2.9, 2.0, 0.06, 0, 0, -0.27, WOOD);
    for (let s = 0; s < 5; s++) k.box(2.9, 0.05, 0.55, 0, 0.05 + s * 0.45, 0, OAKL);
    for (const sx of [-1.43, 1.43]) k.box(0.06, 2.0, 0.55, sx, 0, 0, WOOD);
    for (let i = 0; i < 6; i++) k.box(0.4, 0.32, 0.32, -1.1 + i * 0.44, 0.1, 0, 0xc8b898, 0.9 + hash(i) * 0.2);   // flour sacks
    for (let i = 0; i < 9; i++) k.cyl(0.05, 0.05, 0.3, -1.2 + i * 0.3, 0.55, 0.05, 0x1a3a1a, 0.8, 8).cyl(0.02, 0.02, 0.08, -1.2 + i * 0.3, 0.85, 0.05, 0x1a3a1a, 0.8, 5);
    for (let i = 0; i < 5; i++) k.box(0.45, 0.32, 0.4, -1.0 + i * 0.5, 1.0, 0, 0x5a4028, 0.9 + hash(i, 2) * 0.2);
    for (let i = 0; i < 8; i++) k.cyl(0.08, 0.08, 0.2, -1.2 + i * 0.34, 1.45, 0.05, [0x8a6a3a, 0x6a2a1a, 0xc8b898][i % 3], 1, 8);
  }, faceOf(place)),
  drCasks: () => piece('casks', (k) => {
    for (const [x, y, z] of [[-0.2, 0.28, 0], [0.22, 0.28, 0.05], [0, 0.76, 0.02]]) { const g = new THREE.CylinderGeometry(0.26, 0.26, 0.6, 12); g.rotateZ(Math.PI / 2); g.rotateY(0.3); g.translate(x, y, z); k.add(g, 0x5a3a20, 1); for (const dx of [-0.2, 0.2]) { const r = new THREE.TorusGeometry(0.27, 0.02, 4, 14); r.rotateY(Math.PI / 2 + 0.3); r.translate(x + dx * Math.cos(0.3), y, z - dx * Math.sin(0.3)); k.add(r, IRON); } }
  }),
  drPrepTable: (def, w, h, place) => piece('prep', (k) => {
    k.box(1.8, 0.08, 0.7, 0, 0.78, 0, OAKL); for (const [x, z] of [[-0.8, -0.28], [0.8, -0.28], [-0.8, 0.28], [0.8, 0.28]]) k.box(0.08, 0.78, 0.08, x, 0, z, WOOD);
    k.cyl(0.06, 0.07, 0.22, 0.2, 0.86, 0, 0x2aff6a, 0.45, 8).cyl(0.025, 0.03, 0.08, 0.2, 1.08, 0, 0x2aff6a, 0.45, 6); // the green bottle
    k.box(0.4, 0.1, 0.3, -0.5, 0.86, 0, 0x8a6a4a).ball(0.1, -0.1, 0.92, 0.1, 0x8a3a1a, 1, 0.7);
  }, faceOf(place)),

  // ---------- the study and the bedchamber ----------
  drReadTable: () => piece('readtable', (k, kg) => {
    k.cyl(0.9, 0.9, 0.06, 0, 0.74, 0, MAHOG, 1.1, 20).cyl(0.95, 0.85, 0.2, 0, 0.6, 0, CRIMSON, 0.9, 20);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; k.ball(0.08, Math.cos(a) * 0.93, 0.58, Math.sin(a) * 0.93, CRIMSON, 0.8, 0.8); }
    k.cyl(0.1, 0.14, 0.6, 0, 0.12, 0, MAHOG, 1, 8); for (let i = 0; i < 3; i++) { const a = i * 2.1; k.tilt(0.08, 0.06, 0.5, Math.cos(a) * 0.25, 0.02, Math.sin(a) * 0.25, 0, -a, MAHOG); }
    k.box(0.5, 0.05, 0.36, -0.2, 0.8, 0.1, 0xe0d4b0).box(0.02, 0.06, 0.37, -0.2, 0.8, 0.1, 0x3a1a10);  // the open spellbook
    k.cyl(0.06, 0.09, 0.26, 0.35, 0.8, -0.25, 0xe0e0e8, 1, 10); // the decanter
    k.cyl(0.08, 0.1, 0.04, 0.2, 0.8, 0.35, GOLD).cyl(0.02, 0.02, 0.3, 0.2, 0.84, 0.35, GOLD, 1, 6).box(0.3, 0.02, 0.02, 0.2, 1.1, 0.35, GOLD);
    for (const dx of [-0.14, 0, 0.14]) candle(k, kg, 0.2 + dx, 1.12, 0.35, 0.1);
  }),
  drArmchair: (def, w, h, place) => piece(`armchair:${def.color}`, (k) => {
    const c = def.color;
    k.box(0.7, 0.4, 0.66, 0, 0.12, 0, c).box(0.7, 0.75, 0.16, 0, 0.45, -0.26, c, 1.05);
    for (const sx of [-0.32, 0.32]) k.box(0.12, 0.25, 0.62, sx, 0.52, 0, c, 0.95).ball(0.08, sx, 0.78, 0.28, c);
    for (let i = 0; i < 9; i++) k.ball(0.018, -0.2 + (i % 3) * 0.2, 0.62 + Math.floor(i / 3) * 0.2, -0.17, GOLD);
    for (const [x, z] of [[-0.28, -0.25], [0.28, -0.25], [-0.28, 0.25], [0.28, 0.25]]) k.cyl(0.035, 0.025, 0.12, x, 0, z, MAHOG, 1, 6);
    k.ball(0.3, 0, 1.15, -0.28, c, 1.05, 0.5);
  }, faceOf(place)),
  drDesk: (def, w, h, place) => piece('desk', (k, kg) => {
    k.box(1.8, 0.07, 0.75, 0, 0.74, 0, MAHOG, 1.1).box(0.5, 0.74, 0.7, -0.62, 0, 0, MAHOG).box(0.5, 0.74, 0.7, 0.62, 0, 0, MAHOG);
    for (const sx of [-0.62, 0.62]) for (const y of [0.15, 0.45]) k.box(0.4, 0.22, 0.02, sx, y, 0.36, WOOD, 1.2).ball(0.025, sx, y + 0.11, 0.38, BRASS);
    k.tilt(0.9, 0.6, 0.04, 0, 0.8, -0.3, -0.25, 0, GOLD, 0.8); k.tilt(0.8, 0.5, 0.02, 0, 0.85, -0.27, -0.25, 0, 0x8aa0b0, 0.8);
    k.box(0.36, 0.03, 0.26, 0.4, 0.81, 0.1, 0xe0d4b0).cyl(0.04, 0.04, 0.06, -0.4, 0.81, 0.15, 0x101010, 1, 8).tilt(0.01, 0.22, 0.01, -0.38, 0.84, 0.15, 0.4, 0, CREAM);
    candle(k, kg, 0.75, 0.81, -0.2, 0.15);
  }, faceOf(place)),
  drSkeleton: (def, w, h, place) => piece('skeleton', (k) => {
    k.box(0.22, 0.3, 0.12, 0, 0.1, -0.3, BONE, 0.9); for (let i = 0; i < 5; i++) k.box(0.26, 0.02, 0.14, 0, 0.14 + i * 0.05, -0.28, BONE);
    k.ball(0.1, 0.05, 0.5, -0.27, BONE, 1, 1.1).box(0.08, 0.03, 0.03, 0.05, 0.45, -0.18, 0x1a1a1a);
    k.tilt(0.04, 0.5, 0.04, -0.12, 0.05, -0.2, 1.4, 0.2, BONE).tilt(0.04, 0.5, 0.04, 0.12, 0.05, -0.2, 1.3, -0.3, BONE);
    k.tilt(0.03, 0.4, 0.03, -0.18, 0.38, -0.25, 2.3, 0.4, BONE).tilt(0.03, 0.4, 0.03, 0.16, 0.38, -0.25, 2.6, -0.2, BONE);
    const tube = new THREE.TorusGeometry(0.18, 0.025, 6, 18); tube.rotateX(Math.PI / 2); tube.translate(0.25, 0.03, 0.2); k.add(tube, 0x2a2a2a); // the coiled rubber tube
  }, faceOf(place)),
  drBed: (def, w, h, place) => piece(`dbed:${def.color}`, (k) => {
    const c = def.color;
    k.box(1.8, 0.35, 2.7, 0, 0.12, 0, MAHOG).box(1.7, 0.2, 2.5, 0, 0.47, 0.05, CREAM, 0.95).box(1.74, 0.12, 1.7, 0, 0.6, 0.45, c, 0.9);
    k.box(0.6, 0.14, 0.32, -0.42, 0.62, -1.0, CREAM).box(0.6, 0.14, 0.32, 0.42, 0.62, -1.0, CREAM);
    k.box(1.8, 1.0, 0.1, 0, 0.3, -1.33, MAHOG, 1.1); const hb = archGeo(1.6, 0.4, 0.05, 0.08); hb.translate(0, 1.3, -1.33); k.add(hb, MAHOG, 1.1);
    for (const [x, z] of [[-0.85, -1.3], [0.85, -1.3], [-0.85, 1.3], [0.85, 1.3]]) k.cyl(0.05, 0.05, 2.1, x, 0, z, MAHOG, 1, 8).ball(0.07, x, 2.1, z, GOLD);
    k.box(1.8, 0.12, 2.7, 0, 2.0, 0, MAHOG).box(1.9, 0.3, 0.05, 0, 1.75, 1.33, c, 0.8).box(0.05, 0.3, 2.7, -0.92, 1.75, 0, c, 0.8).box(0.05, 0.3, 2.7, 0.92, 1.75, 0, c, 0.8);
    for (const [x, z] of [[-0.82, 1.25], [0.82, 1.25], [-0.82, -1.2], [0.82, -1.2]]) k.box(0.18, 1.6, 0.14, x, 0.2, z, c, 0.75);
    k.box(1.4, 0.4, 0.4, 0, 0, 1.6, c, 0.85).box(1.5, 0.05, 0.45, 0, 0.4, 1.6, MAHOG);
  }, faceOf(place)),
  drVanity: (def, w, h, place) => piece('vanity', (k, kg) => {
    k.box(1.5, 0.06, 0.55, 0, 0.74, 0, MAHOG).box(0.35, 0.74, 0.5, -0.55, 0, 0, MAHOG).box(0.35, 0.74, 0.5, 0.55, 0, 0, MAHOG);
    k.box(0.7, 0.9, 0.04, 0, 0.8, -0.22, MAHOG).box(0.6, 0.8, 0.02, 0, 0.85, -0.2, 0x9ab0c0, 0.9);
    for (const s of [-1, 1]) { k.tilt(0.42, 0.7, 0.04, s * 0.55, 0.8, -0.16, 0, -s * 0.5, MAHOG); k.tilt(0.34, 0.6, 0.02, s * 0.55, 0.85, -0.14, 0, -s * 0.5, 0x9ab0c0, 0.85); }
    for (let i = 0; i < 6; i++) k.cyl(0.03, 0.035, 0.08 + hash(i) * 0.1, -0.5 + i * 0.2, 0.8, 0.1, [0x8a2a5a, 0x2a6a8a, GOLD, 0x5aff8a][i % 4], 0.8, 6);
    k.ring(0.06, 0.02, 0.3, 0.86, 0.15, Math.PI / 2, 0, 0xc8c8d0); // the magnet
    candle(k, kg, -0.6, 0.8, -0.1, 0.14);
    k.box(0.5, 0.06, 0.4, 0, 0.45, 0.45, MAHOG).box(0.42, 0.05, 0.34, 0, 0.5, 0.45, CRIMSON, 0.9);
  }, faceOf(place)),
  drDrawers: (def, w, h, place) => piece('drawers', (k) => {
    k.box(0.8, 1.2, 0.5, 0, 0, 0, MAHOG).box(0.86, 0.06, 0.54, 0, 1.2, 0, MAHOG, 1.2);
    for (let i = 0; i < 4; i++) { k.box(0.7, 0.24, 0.02, 0, 0.1 + i * 0.27, 0.26, WOOD, 1.2); for (const sx of [-0.2, 0.2]) k.ball(0.025, sx, 0.22 + i * 0.27, 0.28, BRASS); }
  }, faceOf(place)),
  drPlant: () => piece('plant', (k) => {
    k.cyl(0.2, 0.15, 0.35, 0, 0, 0, 0x8a4a2a, 1, 10).cyl(0.22, 0.22, 0.04, 0, 0.35, 0, GOLD, 0.8, 10);
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; k.tilt(0.14, 0.75, 0.02, Math.cos(a) * 0.05, 0.38, Math.sin(a) * 0.05, -0.6 - hash(i) * 0.3, -a, 0x2a5a2a, 0.8 + hash(i, 1) * 0.4); }
  }),
  drLever: () => piece('lever', (k) => {
    k.box(0.4, 0.5, 0.12, 0, 0.6, -0.4, IRON).box(0.25, 0.25, 0.06, 0, 0.72, -0.32, 0x3a3a40);
    k.tilt(0.05, 0.55, 0.05, 0, 0.85, -0.3, 0.5, 0, IRON).ball(0.07, 0, 1.33, -0.05, 0x8a1a1a);
  }),
  drChaise: (def, w, h, place) => piece(`chaise:${def.color}`, (k) => {
    const c = def.color;
    k.box(1.9, 0.3, 0.62, 0, 0.14, 0, c).box(0.4, 0.55, 0.62, -0.75, 0.3, 0, c, 1.05).ball(0.28, -0.8, 0.85, 0, c, 1, 0.6);
    k.box(1.4, 0.4, 0.12, -0.2, 0.44, -0.26, c, 1.05);
    for (const x of [-0.85, 0.85]) for (const z of [-0.25, 0.25]) k.cyl(0.04, 0.025, 0.14, x, 0, z, MAHOG, 1, 6);
    k.box(1.94, 0.04, 0.66, 0, 0.12, 0, MAHOG, 1.1);
  }, faceOf(place)),
  drOttoman: () => piece('ottoman', (k) => {
    k.cyl(0.32, 0.32, 0.32, 0, 0.08, 0, CRIMSON, 1, 14).cyl(0.3, 0.3, 0.04, 0, 0.4, 0, CRIMSON, 1.15, 14);
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; k.ball(0.02, Math.cos(a) * 0.32, 0.36, Math.sin(a) * 0.32, GOLD); k.cyl(0.04, 0.04, 0.08, Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3, IRON, 1, 4); }
  }),
  drSideTable: (def, w, h, place) => { const v = vOf(place, 2); return piece(`sidetable:${v}`, (k) => {
    k.cyl(0.32, 0.32, 0.04, 0, 0.66, 0, MAHOG, 1.1, 14).ring(0.32, 0.015, 0, 0.66, 0, Math.PI / 2, 0, 0xc8c8d0);
    k.cyl(0.04, 0.06, 0.62, 0, 0.04, 0, MAHOG, 1, 8); for (let i = 0; i < 3; i++) { const a = i * 2.1; k.tilt(0.05, 0.04, 0.3, Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12, 0, -a, MAHOG); }
    if (v) { k.box(0.24, 0.14, 0.18, 0.05, 0.7, 0, 0x8a6a3a, 0.9); } // the box of fish food
    else { k.cyl(0.06, 0.1, 0.26, 0, 0.7, 0, 0x101012, 1, 10); for (let i = 0; i < 6; i++) k.tilt(0.01, 0.3, 0.01, 0, 0.94, 0, 0.3 * (i % 3 - 1), i, 0x6a5a3a); }
  }); },
  drCabinet: (def, w, h, place) => piece('cabinet', (k, kg, tk, gl) => {
    k.box(0.9, 0.5, 0.45, 0, 0, 0, MAHOG).box(0.9, 1.3, 0.04, 0, 0.5, -0.2, MAHOG).box(0.06, 1.3, 0.45, -0.42, 0.5, 0, MAHOG).box(0.06, 1.3, 0.45, 0.42, 0.5, 0, MAHOG);
    k.box(0.96, 0.12, 0.5, 0, 1.8, 0, MAHOG, 1.2); const a = archGeo(0.9, 0.25, 0.02, 0.05); a.translate(0, 1.92, 0); k.add(a, MAHOG, 1.2);
    for (let s = 0; s < 3; s++) { k.box(0.8, 0.03, 0.38, 0, 0.9 + s * 0.4, 0, WOOD, 1.2); for (let i = 0; i < 3; i++) k.cyl(0.05, 0.07, 0.15, -0.25 + i * 0.25, 0.93 + s * 0.4, 0, [0xe0e0e8, 0x8ab0c8, GOLD][(i + s) % 3], 0.9, 8); }
    gl.box(0.8, 1.25, 0.02, 0, 0.52, 0.22, 0x9ab8c8);
  }, faceOf(place)),
  drCocktail: () => piece('cocktail', (k) => { k.cyl(0.28, 0.28, 0.03, 0, 0.66, 0, 0x101012, 1, 14).ring(0.28, 0.02, 0, 0.67, 0, Math.PI / 2, 0, BRASS).cyl(0.03, 0.03, 0.66, 0, 0, 0, BRASS, 1, 6).cyl(0.16, 0.18, 0.03, 0, 0, 0, BRASS, 1, 10).cyl(0.03, 0.02, 0.12, 0.08, 0.69, 0, 0xc8e0e8, 1, 6); }),
  // ---------- the washroom ----------
  drBasin: (def, w, h, place) => piece('basin', (k) => {
    k.cyl(0.12, 0.18, 0.75, 0, 0, -0.1, 0x8a8890, 1, 8).cyl(0.35, 0.2, 0.18, 0, 0.75, -0.1, 0x9a98a0, 1, 12).cyl(0.3, 0.3, 0.02, 0, 0.9, -0.1, 0x3a5a6a, 1, 12);
    k.tilt(0.03, 0.18, 0.03, 0, 0.92, -0.38, 0.9, 0, BRASS).ball(0.035, 0, 1.0, -0.42, BRASS);
    k.box(0.6, 0.8, 0.04, 0, 1.1, -0.46, GOLD, 0.7).box(0.5, 0.7, 0.02, 0, 1.15, -0.44, 0x8a9aa8, 0.85).tilt(0.012, 0.6, 0.01, 0.05, 1.2, -0.43, 0, 0.5, 0x1a1a1a);
  }, faceOf(place)),
  drScreen: (def, w, h, place) => piece('screen', (k) => { for (let i = 0; i < 3; i++) { k.tilt(0.6, 1.7, 0.04, (i - 1) * 0.58, 0, (i % 2) * 0.12, 0, (i % 2 ? 0.3 : -0.3), MAHOG); k.tilt(0.46, 1.2, 0.02, (i - 1) * 0.58, 0.3, (i % 2) * 0.12 + 0.02, 0, (i % 2 ? 0.3 : -0.3), 0x5a4a3a); } }, faceOf(place)),
  drCommode: (def, w, h, place) => piece('commode', (k) => { k.box(0.6, 0.45, 0.55, 0, 0, 0, MAHOG).box(0.62, 0.05, 0.57, 0, 0.45, 0, WOOD, 1.2).box(0.6, 0.55, 0.08, 0, 0.45, -0.25, MAHOG).cyl(0.2, 0.15, 0.1, 0, 0.5, 0.05, CREAM, 1, 12); }, faceOf(place)),

  // ---------- the attic ----------
  drMachine: () => piece('machine', (k, kg, tk, gl) => {
    k.box(3.6, 0.4, 3.6, 0, 0, 0, 0x2a2628).box(3.2, 0.1, 3.2, 0, 0.4, 0, BRASS, 0.8);
    k.cyl(1.0, 1.2, 1.4, 0, 0.5, 0, COPPER, 0.85, 16).cyl(1.05, 1.05, 0.08, 0, 1.3, 0, BRASS).cyl(0.7, 1.0, 0.5, 0, 1.9, 0, COPPER, 0.9, 16);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; k.cyl(0.11, 0.11, 0.02, Math.cos(a) * 1.21, 1.0, Math.sin(a) * 1.21, CREAM, 1, 10); k.box(0.01, 0.08, 0.01, Math.cos(a) * 1.23, 1.0, Math.sin(a) * 1.23, IRON); }
    for (const [x, z] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]]) { k.cyl(0.12, 0.12, 0.35, x, 0.5, z, BRASS, 1, 8); gl.cyl(0.1, 0.1, 0.7, x, 0.85, z, 0x9ab8c8); kg.cyl(0.03, 0.03, 0.6, x, 0.9, z, 0xc8a0ff, 1, 6); kg.ball(0.06, x, 1.55, z, 0xffd080, 1); }
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4; const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(Math.cos(a) * 1.4, 0.9, Math.sin(a) * 1.4), new THREE.Vector3(Math.cos(a) * 1.8, 2.4, Math.sin(a) * 1.8), new THREE.Vector3(Math.cos(a) * 0.5, 2.4, Math.sin(a) * 0.5)); k.add(new THREE.TubeGeometry(c, 10, 0.05, 5), COPPER, 1.1); }
    // the armillary sphere over it
    for (const [rx, rz] of [[Math.PI / 2, 0], [0, 0], [0.5, 0.9], [-0.7, 0.4]]) k.ring(0.75, 0.035, 0, 3.1, 0, rx, rz, GOLD);
    kg.ball(0.26, 0, 3.1, 0, 0xffe08a, 1); kg.ball(0.4, 0, 3.1, 0, 0xa06aff, 0.3);
    k.cyl(0.05, 0.05, 0.8, 0, 2.3, 0, BRASS, 1, 6);
  }),
  drBench: (def, w, h, place) => piece('bench', (k, kg) => {
    k.box(2.8, 0.08, 0.8, 0, 0.82, 0, OAKL, 0.9); for (const [x, z] of [[-1.3, -0.33], [1.3, -0.33], [-1.3, 0.33], [1.3, 0.33]]) k.box(0.08, 0.82, 0.08, x, 0, z, WOOD);
    k.box(2.7, 0.04, 0.7, 0, 0.3, 0, WOOD);
    k.box(0.6, 0.01, 0.45, -0.8, 0.9, 0, 0x1a2a4a).box(0.5, 0.01, 0.4, 0.4, 0.9, 0.1, 0xe0d4b0); // star charts
    k.ring(0.14, 0.012, -0.8, 0.95, 0, 0, 0, BRASS).ring(0.14, 0.012, -0.8, 0.95, 0, Math.PI / 2, 0, BRASS); // an astrolabe
    k.cone(0.16, 0.12, 1.0, 0.9, -0.1, 0x5a5a5a, 1, 8).cone(0.1, 0.07, 1.2, 0.9, 0.15, 0x6a6a6a, 1, 8); // the grey ashes
    for (let i = 0; i < 3; i++) kg.ball(0.008, -0.9 + hash(i) * 0.25, 0.92, -0.1 + hash(i, 2) * 0.2, 0xffffff, 1);
    candle(k, kg, 0.1, 0.9, -0.25, 0.12);
  }, faceOf(place)),
  drTelescope: (def, w, h, place) => piece('telescope', (k) => {
    for (let i = 0; i < 3; i++) { const a = i * 2.1; k.tilt(0.05, 1.2, 0.05, Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5, -0.4, -a + Math.PI / 2, MAHOG); }
    k.ball(0.1, 0, 1.15, 0, BRASS);
    const tube = new THREE.CylinderGeometry(0.16, 0.22, 2.2, 14); tube.rotateX(-1.0); tube.translate(0, 1.6, -0.6); k.add(tube, BRASS, 1);
    const lens = new THREE.CylinderGeometry(0.17, 0.17, 0.04, 14); lens.rotateX(-1.0); lens.translate(0, 2.1, -1.5); k.add(lens, 0x8ab8ff, 0.9);
    for (const t of [0.2, 0.6]) { const ring = new THREE.TorusGeometry(0.2, 0.03, 4, 14); ring.rotateX(Math.PI / 2 - 1.0); ring.translate(0, 1.6 + (t - 0.4) * 1.9, -0.6 - (t - 0.4) * 1.2); k.add(ring, GOLD); }
  }, faceOf(place)),
  drPortal: () => piece('portal', (k, kg) => {
    const ring = new THREE.TorusGeometry(1.25, 0.12, 8, 32); ring.translate(0, 1.55, 0); k.add(ring, 0x2a2a3a, 1);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; k.box(0.18, 0.3, 0.3, Math.cos(a) * 1.35, 1.55 + Math.sin(a) * 1.35, 0, 0x4a4048, 1); }
    const disc = new THREE.CircleGeometry(1.15, 32); disc.translate(0, 1.55, 0); kg.add(disc, 0x4a2aaa, 0.85);
    const back = disc.clone(); back.rotateY(Math.PI); kg.add(back, 0x2a8aff, 0.7);
    for (let i = 0; i < 4; i++) { const sw = new THREE.TorusGeometry(0.3 + i * 0.22, 0.03, 4, 24, 4.5); sw.rotateZ(i * 1.3); sw.translate(0, 1.55, 0.03); kg.add(sw, i % 2 ? 0x8af0ff : 0xc86aff, 1); }
    for (let i = 0; i < 6; i++) k.box(0.3 + hash(i) * 0.3, 0.2, 0.3, (hash(i, 1) - 0.5) * 2.6, 0.3 + hash(i, 2) * 2.4, (hash(i, 3) - 0.5) * 1.6, 0x4a4048, 0.9);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; k.cyl(0.06, 0.06, 0.6, Math.cos(a) * 1.4, 0, Math.sin(a) * 1.4, COPPER, 1, 6); kg.ball(0.07, Math.cos(a) * 1.4, 0.65, Math.sin(a) * 1.4, 0x8af0ff, 1); }
  }),
  drCoil: () => piece('coil', (k, kg) => {
    k.cyl(0.22, 0.26, 0.2, 0, 0, 0, 0x2a2628).cyl(0.1, 0.1, 1.0, 0, 0.2, 0, 0x1a1a1e, 1, 8);
    for (let i = 0; i < 12; i++) k.ring(0.13, 0.02, 0, 0.3 + i * 0.065, 0, Math.PI / 2, 0, COPPER, 1.1);
    k.ring(0.22, 0.06, 0, 1.3, 0, Math.PI / 2, 0, 0xc8c8d0); kg.ball(0.06, 0, 1.3, 0, 0x8af0ff, 1);
  }),
  drDebris: (def, w, h, place) => { const v = vOf(place, 3); return piece(`debris:${v}`, (k, kg) => {
    for (let i = 0; i < 5; i++) { const s = 0.3 + hash(i, v) * 0.5; k.tilt(s, s * 0.6, s * 0.8, (hash(i, 1 + v) - 0.5) * 1.6, 0.4 + hash(i, 2 + v) * 2.2, (hash(i, 3 + v) - 0.5) * 1.6, hash(i, 4) * 2, hash(i, 5) * 3, i % 2 ? 0x4a4048 : WOOD, 1); }
    kg.ball(0.08, 0, 1.2, 0, 0x8af0ff, 0.8);
  }); },
  drSofa: (def, w, h, place) => piece('sofa', (k) => {
    const c = def.color;
    k.box(2.6, 0.38, 0.8, 0, 0.12, 0, c).box(2.6, 0.75, 0.18, 0, 0.42, -0.32, c, 1.05).ball(0.5, 0, 1.08, -0.32, c, 1, 0.4);
    for (const sx of [-1.25, 1.25]) k.box(0.2, 0.35, 0.78, sx, 0.4, 0, c, 0.95).ball(0.14, sx, 0.78, 0.3, c);
    for (let i = 0; i < 12; i++) k.ball(0.018, -1.0 + (i % 6) * 0.4, 0.65 + Math.floor(i / 6) * 0.22, -0.22, 0x2a2a1a);
    for (const x of [-1.2, 1.2]) for (const z of [-0.3, 0.3]) k.cyl(0.04, 0.025, 0.12, x, 0, z, MAHOG, 1, 6);
    k.box(0.4, 0.3, 0.12, -0.7, 0.5, -0.15, 0xb08a4a, 0.9).box(0.4, 0.3, 0.12, 0.7, 0.5, -0.15, 0xd8a04a, 0.9);
  }, faceOf(place)),
  drCoffee: (def, w, h, place) => piece('coffee', (k) => {
    k.box(1.5, 0.06, 0.7, 0, 0.42, 0, MAHOG, 1.1); for (const [x, z] of [[-0.65, -0.28], [0.65, -0.28], [-0.65, 0.28], [0.65, 0.28]]) k.tilt(0.06, 0.42, 0.06, x, 0, z, 0.1 * Math.sign(z), 0, MAHOG);
    for (let i = 0; i < 64; i++) k.box(0.05, 0.005, 0.05, -0.2 + (i % 8) * 0.05, 0.48, -0.2 + Math.floor(i / 8) * 0.05, ((i % 8) + Math.floor(i / 8)) % 2 ? CREAM : 0x1a1a1a);
    for (let i = 0; i < 6; i++) k.cyl(0.015, 0.018, 0.05, -0.18 + i * 0.07, 0.485, -0.18 + (i % 2) * 0.35, i < 3 ? CREAM : 0x101010, 1, 6);
    for (const [x, z, c] of [[-0.55, 0.15, 0xc83a5a], [0.55, -0.15, 0xe0c04a], [0.6, 0.2, 0x5aa05a]]) k.ball(0.05, x, 0.47, z, c, 1, 0.3); // painted flowers
  }, faceOf(place)),
  drCredenza: (def, w, h, place) => piece('credenza', (k, kg) => {
    k.box(1.8, 0.85, 0.5, 0, 0.1, 0, MAHOG).box(1.88, 0.05, 0.56, 0, 0.95, 0, MAHOG, 1.2); for (const x of [-0.8, 0.8]) k.cyl(0.04, 0.03, 0.1, x, 0, 0, MAHOG, 1, 6);
    for (const sx of [-0.45, 0.45]) { const a = archGeo(0.7, 0.65, 0.5, 0.03); a.translate(sx, 0.18, 0.26); k.add(a, WOOD, 1.2); }
    k.box(0.5, 0.36, 0.3, -0.35, 1.0, -0.05, 0x2a2018); kg.box(0.4, 0.26, 0.01, -0.35, 1.05, 0.11, 0x6ac8ff, 0.8); // the scrying box
    k.cyl(0.12, 0.09, 0.22, 0.55, 1.0, 0, 0x8a4a2a, 1, 8); for (let i = 0; i < 6; i++) k.tilt(0.1, 0.35, 0.02, 0.55, 1.2, 0, -0.5, i, 0x2a5a2a);
  }, faceOf(place)),
  drCrate: (def, w, h, place) => { const v = vOf(place, 3); return piece(`dcrate:${v}`, (k) => {
    if (v === 0) { k.box(0.7, 0.6, 0.7, 0, 0, 0, 0x5a4028).box(0.72, 0.06, 0.72, 0, 0.3, 0, 0x3a2818).box(0.5, 0.45, 0.5, 0.05, 0.6, 0, 0x6a4a2e); }
    else if (v === 1) { k.box(0.8, 0.5, 0.5, 0, 0, 0, 0x4a3420).box(0.3, 0.7, 0.3, 0.2, 0.5, 0, 0x5a4028).tilt(0.08, 1.1, 0.08, -0.2, 0.45, 0, 0.4, 0, WOOD); }
    else { k.cyl(0.26, 0.26, 0.7, 0, 0, 0, 0x5a3a20, 1, 10).box(0.6, 0.3, 0.4, 0, 0.7, 0, 0x5a4028); }
  }); },
  drRafter: (def, w, h) => piece(`rafter:${Math.max(w, h)}`, (k) => {
    const L = Math.max(w, h);
    k.box(L, 0.2, 0.2, 0, 2.0, 0, WOOD, 0.9);
    for (const s of [-1, 1]) k.tilt(0.18, L * 0.62, 0.18, s * L * 0.48, 0.1, 0, 0, 0, WOOD, 0.85).box(0.24, 0.24, 0.24, s * (L / 2 - 0.1), 0, 0, MAHOG);
    k.box(0.16, 1.0, 0.16, 0, 2.0, 0, WOOD, 0.9);
  }, w >= h ? 0 : 1),

  // ---------- the basements ----------
  drDais: (def, w, h) => piece(`dais:${w}x${h}`, (k, kg, tk) => {
    const R = Math.min(w, h) / 2;
    const g1 = new THREE.CylinderGeometry(R, R + 0.1, 0.4, 6); g1.translate(0, 0.2, 0); tk.geo(planarUV(g1, 1.5), 'slate');
    const g2 = new THREE.CylinderGeometry(R * 0.72, R * 0.74, 0.4, 6); g2.translate(0, 0.6, 0); tk.geo(planarUV(g2, 1.5), 'slate');
    k.cyl(R + 0.12, R + 0.12, 0.05, 0, 0.38, 0, GOLD, 0.8, 6).cyl(R * 0.74 + 0.04, R * 0.74 + 0.04, 0.05, 0, 0.78, 0, GOLD, 0.8, 6);
    k.tilt(1.2, 0.08, 1.6, -R - 0.4, 0.0, 0, 0, 0, SLATE).tilt(1.3, 0.06, 1.2, -R - 0.2, 0.25, 0, 0, 0, SLATE, 1.1); // the ramp on the west
    k.box(1.0, 0.012, R * 1.8, -R * 0.4, 0.81, 0, 0x6a0a1a, 1).box(1.04, 0.01, R * 1.82, -R * 0.4, 0.805, 0, GOLD, 0.8);
  }),
  drCanopy: () => piece('canopy', (k, kg) => {
    k.box(1.2, 0.7, 2.2, 0, 0, 0, 0x4a4850).box(1.3, 0.12, 2.3, 0, 0.7, 0, 0x5a5860).box(1.0, 0.15, 2.0, 0, 0.82, 0, 0x3a3840).box(0.8, 0.05, 1.7, 0, 0.97, 0, GOLD, 0.7);
    k.ball(0.18, 0, 1.0, -0.65, 0x4a4850, 1, 0.6);
    for (const [x, z] of [[-1.1, -1.3], [1.1, -1.3], [-1.1, 1.3], [1.1, 1.3]]) k.cyl(0.07, 0.07, 2.4, x, 0, z, 0x1a1a1e, 1, 8).ball(0.1, x, 2.45, z, GOLD);
    k.box(2.4, 0.1, 2.8, 0, 2.35, 0, 0x1a1a1e).box(2.5, 0.35, 0.05, 0, 2.05, 1.4, MIDNIGHT).box(2.5, 0.35, 0.05, 0, 2.05, -1.4, MIDNIGHT).box(0.05, 0.35, 2.8, -1.2, 2.05, 0, MIDNIGHT).box(0.05, 0.35, 2.8, 1.2, 2.05, 0, MIDNIGHT);
    for (const [x, z] of [[-1.05, -1.2], [1.05, -1.2], [-1.05, 1.2], [1.05, 1.2]]) k.box(0.3, 1.9, 0.26, x, 0.2, z, MIDNIGHT, 1.1).box(0.32, 0.05, 0.28, x, 0.2, z, GOLD, 0.8);
    for (let i = 0; i < 20; i++) k.cyl(0.01, 0.015, 0.12, -1.2 + (i % 10) * 0.27, 1.82, i < 10 ? 1.42 : -1.42, GOLD, 1, 3);
    kg.ball(0.05, 0, 1.06, -0.6, 0xff2a3a, 0.8);
  }),
  drObelisk: () => piece('obelisk', (k, kg) => { k.box(0.6, 0.2, 0.6, 0, 0, 0, 0x5a5860).box(0.42, 2.0, 0.42, 0, 0.2, 0, 0x6a6870, 0.9).cone(0.3, 0.35, 0, 2.2, 0, 0x6a6870, 0.9, 4); kg.box(0.05, 0.9, 0.01, 0, 0.8, 0.22, 0x6a8aff, 0.6); }),
  drColumn: () => piece('bluecol', (k) => {
    k.box(0.7, 0.3, 0.7, 0, 0, 0, 0x2a2830).cyl(0.26, 0.28, 2.6, 0, 0.3, 0, 0x2a3a6a, 1, 12).box(0.7, 0.35, 0.7, 0, 2.9, 0, GOLD, 0.75);
    for (let i = 0; i < 6; i++) k.ring(0.26, 0.02, 0, 0.6 + i * 0.4, 0, Math.PI / 2, 0, 0x8a9ac8, 0.6);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; k.ball(0.1, Math.cos(a) * 0.3, 2.85, Math.sin(a) * 0.3, GOLD, 0.8); }
  }),
  drCage: () => piece('cage', (k, kg) => {
    k.box(1.7, 0.1, 1.7, 0, 0, 0, IRON).box(1.7, 0.08, 1.7, 0, 1.6, 0, IRON);
    for (let i = 0; i < 8; i++) { const u = -0.8 + i * 0.23; for (const [x, z] of [[u, -0.82], [u, 0.82], [-0.82, u], [0.82, u]]) k.cyl(0.02, 0.02, 1.6, x, 0, z, IRON, 1, 4); }
    k.ring(0.15, 0.03, 0, 1.75, 0, 0, 0, IRON); for (let i = 0; i < 4; i++) kg.box(0.08, 0.08, 0.01, -0.6 + i * 0.4, 1.0, 0.84, 0xb06aff, 0.9);
    k.ball(0.3, 0.1, 0.3, 0, 0x2a2420, 1, 0.6).ball(0.12, 0.35, 0.4, 0.1, 0x2a2420); kg.ball(0.025, 0.42, 0.45, 0.18, 0xff3a2a, 1);
  }),
  drJars: () => piece('jars', (k, kg, tk, gl) => {
    k.box(0.8, 0.5, 0.7, 0, 0, 0, 0x5a4028);
    for (const [x, z, c] of [[-0.2, -0.15, 0x5aff8a], [0.2, -0.1, 0xc8ff6a], [0, 0.18, 0x6ac8ff]]) { gl.cyl(0.13, 0.13, 0.4, x, 0.5, z, 0x9ab8c8); kg.cyl(0.11, 0.11, 0.3, x, 0.52, z, c, 0.45); k.cyl(0.14, 0.14, 0.05, x, 0.9, z, IRON, 1, 10); k.ball(0.06, x, 0.65, z, 0xd8c8b0, 0.8); }
  }),
  drOilcan: () => piece('oilcan', (k) => { k.cyl(0.3, 0.35, 0.9, 0, 0, 0, 0x5a5860, 1, 8).cyl(0.36, 0.36, 0.06, 0, 0.9, 0, 0x6a6870, 1, 8).cyl(0.12, 0.14, 0.2, 0, 0.96, 0, BRASS, 1, 10).tilt(0.025, 0.3, 0.025, 0.08, 1.12, 0, 0, 0, BRASS).tilt(0.02, 0.25, 0.02, 0.1, 1.12, 0, 0, 0.8, BRASS); }),
  drWeb: (def, w, h, place) => piece('web', (k) => {
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; k.tilt(0.008, 1.2, 0.008, 0, 1.9, 0, Math.PI / 2 - 0.2, a, 0xd8d8d8, 0.7); }
    for (let r = 0.25; r < 1.2; r += 0.22) k.ring(r, 0.006, 0, 1.9 - r * 0.2, 0, Math.PI / 2, 0, 0xd8d8d8, 0.6);
  }),

  // ---------- the grounds ----------
  drGallows: () => piece('gallows', (k) => {
    k.box(3.8, 0.12, 2.6, 0, 1.0, 0, 0x2a1c14);
    for (const [x, z] of [[-1.8, -1.2], [1.8, -1.2], [-1.8, 1.2], [1.8, 1.2]]) k.box(0.16, 1.0, 0.16, x, 0, z, 0x2a1c14);
    for (let i = 0; i < 6; i++) k.box(0.9, 0.1, 0.3, -1.4 + 0.1 * i, i * 0.17, 1.6 + i * -0.08, 0x2a1c14).box(0.9, 0.05, 0.3, -1.4, i * 0.17, 1.6, 0x2a1c14);
    for (const x of [-1.5, 1.5]) k.box(0.2, 3.2, 0.2, x, 1.1, -0.3, 0x2a1c14);
    k.box(3.4, 0.2, 0.22, 0, 4.2, -0.3, 0x2a1c14); for (const s of [-1, 1]) k.tilt(0.12, 0.9, 0.12, s * 1.5, 3.4, -0.3, 0, 0, 0x2a1c14);
    for (const x of [-0.8, 0, 0.8]) { k.cyl(0.015, 0.015, 1.2, x, 3.0, -0.3, 0x8a7a5a, 1, 4); k.ring(0.1, 0.02, x, 2.95, -0.3, 0, 0, 0x8a7a5a); }
    k.box(1.0, 0.04, 0.6, 0, 1.08, -0.3, 0x1a1008); k.tilt(0.06, 0.9, 0.06, 1.3, 1.12, 0.6, 0.6, 0, IRON);
  }),
  drGibbet: () => piece('gibbet', (k) => {
    k.box(0.2, 3.0, 0.2, 0, 0, -0.35, 0x2a1c14).box(0.9, 0.16, 0.16, 0.3, 2.9, -0.35, 0x2a1c14).cyl(0.01, 0.01, 0.6, 0.65, 2.3, -0.35, IRON, 1, 3);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; k.cyl(0.012, 0.012, 1.0, 0.65 + Math.cos(a) * 0.25, 1.3, -0.35 + Math.sin(a) * 0.25, IRON, 1, 3); }
    k.ring(0.25, 0.02, 0.65, 1.3, -0.35, Math.PI / 2, 0, IRON).ring(0.25, 0.02, 0.65, 2.3, -0.35, Math.PI / 2, 0, IRON).ball(0.1, 0.65, 1.9, -0.35, BONE, 0.8);
  }),
  drGrave: (def, w, h, place) => { const v = vOf(place, 4); return piece(`grave:${v}`, (k) => {
    const s = 0x6a6870, lean = (hash(v, 9) - 0.5) * 0.3;
    if (v === 0) { k.tilt(0.6, 0.8, 0.14, 0, 0, -0.2, lean, 0, s); k.cyl(0.3, 0.3, 0.14, 0, 0.75, -0.2, s, 1, 12); }
    else if (v === 1) { k.tilt(0.14, 1.2, 0.14, 0, 0, -0.2, lean, 0, s).box(0.6, 0.14, 0.14, 0, 0.8, -0.2, s); }
    else if (v === 2) { k.box(0.5, 0.25, 1.0, 0, 0, 0.1, s, 0.9).box(0.4, 0.5, 0.12, 0, 0.2, -0.38, s); k.ball(0.14, 0, 0.75, -0.38, s); }
    else { k.tilt(0.5, 0.7, 0.12, 0, 0, -0.2, lean, 0.2, s); const a = archGeo(0.5, 0.2, 0.02, 0.12); a.translate(0, 0.7, -0.2); k.add(a, s); }
    k.box(0.6, 0.06, 1.0, 0, 0, 0.15, 0x2a2418, 1);
  }, faceOf(place)); },
  drFountain: (def, w) => piece(`dfountain:${w}`, (k, kg, tk) => {
    const R = w / 2 - 0.2, big = w >= 5;
    const rim = new THREE.CylinderGeometry(R, R + 0.1, 0.55, 24); rim.translate(0, 0.27, 0); tk.geo(planarUV(rim, 1.2), 'honey');
    k.cyl(R - 0.25, R - 0.25, 0.02, 0, 0.5, 0, 0x2a4a4a, 1, 24); kg.cyl(R - 0.3, R - 0.3, 0.01, 0, 0.51, 0, 0x5a8a9a, 0.35, 24);
    k.cyl(0.25, 0.35, big ? 1.4 : 0.8, 0, 0.5, 0, 0x8a8478, 1, 10).cyl(big ? 1.3 : 0.7, big ? 0.9 : 0.5, 0.25, 0, big ? 1.9 : 1.3, 0, 0x8a8478, 1, 16);
    kg.cyl(big ? 1.2 : 0.6, big ? 1.2 : 0.6, 0.01, 0, big ? 2.14 : 1.54, 0, 0x7aaaba, 0.4, 16);
    if (big) { k.cyl(0.15, 0.2, 0.7, 0, 2.15, 0, 0x8a8478, 1, 8).cyl(0.55, 0.35, 0.15, 0, 2.85, 0, 0x8a8478, 1, 12); }
    // the weeping figure on top, veiled, arms raised
    const fy = big ? 3.0 : 1.55;
    k.cyl(0.12, 0.28, 1.0, 0, fy, 0, 0x9a968c, 1, 10).ball(0.13, 0, fy + 1.1, 0, 0x9a968c, 1, 1.15).cone(0.2, 0.5, 0, fy + 0.95, 0, 0x8a867c, 1, 10);
    k.tilt(0.06, 0.55, 0.06, -0.15, fy + 0.85, 0, 0, 0, 0x9a968c).tilt(0.06, 0.55, 0.06, 0.15, fy + 0.85, 0, 0, 0, 0x9a968c);
    if (big) for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; k.ball(0.25, Math.cos(a) * (R - 0.4), 0.85, Math.sin(a) * (R - 0.4), 0x6a8a7a, 0.8, 0.8).cone(0.08, 0.3, Math.cos(a) * (R - 0.6), 0.9, Math.sin(a) * (R - 0.6), 0x6a8a7a, 0.8, 6); }
    for (let i = 0; i < (big ? 16 : 8); i++) { const a = (i / (big ? 16 : 8)) * Math.PI * 2; k.box(0.12, 0.2, 0.12, Math.cos(a) * R, 0.55, Math.sin(a) * R, HONEY, 0.85); }
  }),
  drOrgan: (def, w, h) => piece(`organ:${w}x${h}`, (k, kg, tk) => {
    // an arcaded screen of honey stone, its niches full of figures, the cascade spilling down its middle into the pool
    tk.box('honey', w, 4.6, 1.2, 0, 0, -0.9, 1.4);
    for (let i = -2; i <= 2; i++) {
      const x = i * 2.6, a = archGeo(1.6, 2.6, 1.9, 0.4); a.translate(x, 0.9, -0.2); k.add(a, 0x2a2420, 1);
      if (i) { k.cyl(0.18, 0.22, 1.5, x, 1.0, -0.2, 0x9a968c, 1, 8).ball(0.18, x, 2.7, -0.2, 0x9a968c, 1, 1.2); }
      tk.box('honey', 0.5, 4.6, 0.5, x + 1.3, 0, -0.2, 1.4); k.cone(0.3, 0.8, x + 1.3, 4.6, -0.2, HONEY, 1, 4);
    }
    const ped = new THREE.Shape(); ped.moveTo(-3, 0); ped.lineTo(0, 1.4); ped.lineTo(3, 0); ped.closePath();
    const pg = new THREE.ExtrudeGeometry(ped, { depth: 1.0, bevelEnabled: false }); pg.translate(0, 4.6, -1.2); tk.geo(planarUV(pg, 1.4), 'honey');
    k.ball(0.5, 0, 5.3, -0.6, 0x2a2420, 1, 0.5).box(0.9, 0.9, 0.2, 0, 4.8, -0.25, 0x8a8478);
    // the cascade: three falls stepping down to the pool
    for (let s = 0; s < 3; s++) { k.box(2.4 + s * 0.8, 0.25, 0.8, 0, 1.2 - s * 0.4, 0.2 + s * 0.6, 0x8a8478); kg.box(2.0 + s * 0.8, 1.2 - s * 0.4, 0.05, 0, 0.05, 0.6 + s * 0.6, 0xbad8e8, 0.55); }
    kg.box(1.2, 2.4, 0.05, 0, 1.2, -0.1, 0xbad8e8, 0.6);
    for (const sx of [-w / 2 + 0.6, w / 2 - 0.6]) { k.box(1.2, 0.8, 1.2, sx, 0, 0.8, 0x8a8478).ball(0.35, sx, 1.05, 0.8, 0x6a8a7a, 0.9).cone(0.08, 0.35, sx, 1.1, 1.1, 0x6a8a7a, 0.9, 6); }
  }),
  drJet: () => piece('jet', (k, kg) => { k.cyl(0.1, 0.14, 0.12, 0, -0.05, 0, 0x6a6a60, 1, 8); kg.cone(0.06, 1.4, 0, 0.05, 0, 0xd8ecf4, 0.55, 6); kg.ball(0.14, 0, 1.4, 0, 0xd8ecf4, 0.35); }),
  drStatue: (def, w, h, place) => { const v = vOf(place, 5); return piece(`dstatue:${v}`, (k) => {
    const s = 0x9a968c, d = 0x7a766c;
    k.box(0.8, 0.5, 0.8, 0, 0, 0, d).box(0.9, 0.1, 0.9, 0, 0.5, 0, s).box(0.66, 0.4, 0.66, 0, 0.6, 0, d, 1.05);
    const y = 1.0;
    if (v === 0) { // a weeping angel: wings, the face in the hands
      k.cyl(0.14, 0.3, 1.2, 0, y, 0, s, 1, 10).ball(0.14, 0, y + 1.32, 0.05, s, 1, 1.1).tilt(0.07, 0.45, 0.07, -0.1, y + 0.95, 0.12, -0.9, 0, s).tilt(0.07, 0.45, 0.07, 0.1, y + 0.95, 0.12, -0.9, 0, s);
      for (const sx of [-1, 1]) k.tilt(0.5, 1.3, 0.06, sx * 0.3, y + 0.3, -0.15, 0.2, sx * 0.5, s, 0.95);
    } else if (v === 1) { // a hooded mourner
      k.cyl(0.18, 0.34, 1.35, 0, y, 0, d, 1, 10).cone(0.22, 0.55, 0, y + 1.2, 0.02, d, 1, 10).ball(0.11, 0, y + 1.3, 0.08, 0x2a2826, 1);
    } else if (v === 2) { // a knight on his sword
      k.cyl(0.16, 0.22, 1.2, 0, y, 0, s, 1, 8).ball(0.15, 0, y + 1.35, 0, s).box(0.5, 0.14, 0.22, 0, y + 1.05, 0, s).box(0.05, 1.0, 0.03, 0, y, 0.3, s).box(0.3, 0.04, 0.05, 0, y + 0.95, 0.3, s);
    } else if (v === 3) { // an urn with a veil over it
      k.cyl(0.2, 0.3, 0.3, 0, y, 0, s, 1, 12).ball(0.34, 0, y + 0.55, 0, s, 1, 1.1).cyl(0.18, 0.2, 0.25, 0, y + 0.85, 0, s, 1, 12).cone(0.38, 0.6, 0, y + 0.55, 0, d, 0.9, 12);
    } else { // a lady with a lamp
      k.cyl(0.14, 0.36, 1.3, 0, y, 0, s, 1, 12).ball(0.13, 0, y + 1.43, 0, s, 1, 1.15).tilt(0.06, 0.6, 0.06, 0.15, y + 1.0, 0, 0, 0.3, s).cyl(0.07, 0.05, 0.14, 0.32, y + 1.55, 0, IRON, 1, 6);
    }
    k.ball(0.12, 0.2, 0.62, 0.3, 0x2a4a2a, 0.8, 0.5);
  }, faceOf(place)); },
  drTopiary: (def, w, h, place) => { const v = vOf(place, 2); return piece(`topiary:${v}`, (k) => {
    k.box(1.7, 1.0, 1.7, 0, 0, 0, YEW, 1).box(1.75, 0.1, 1.75, 0, 1.0, 0, YEW, 1.2);
    if (v) k.ball(0.75, 0, 1.75, 0, YEW, 1.1, 0.9); else k.cone(0.7, 2.2, 0, 1.0, 0, YEW, 1.1, 10);
  }); },
  drUrn: () => piece('durn', (k) => { k.box(0.6, 0.5, 0.6, 0, 0, 0, 0x7a766c).cyl(0.16, 0.24, 0.2, 0, 0.5, 0, 0x8a8478, 1, 10).cyl(0.36, 0.18, 0.4, 0, 0.7, 0, 0x8a8478, 1, 12).ring(0.36, 0.04, 0, 1.1, 0, Math.PI / 2, 0, 0x8a8478).ball(0.3, 0, 1.15, 0, 0x2a1a2a, 1, 0.6); for (let i = 0; i < 5; i++) k.tilt(0.03, 0.5, 0.03, (hash(i) - 0.5) * 0.4, 1.1, (hash(i, 1) - 0.5) * 0.4, 1.0 + hash(i, 2), i * 1.3, 0x2a3a1a); }),
  drParterre: (def, w, h) => piece(`parterre:${w}x${h}`, (k, kg, tk) => {
    tk.plane('parterre', w, h, 0, 0.03, 0, 0, { lift: true });
    for (const [x, z, l, d] of [[0, -h / 2 + 0.2, w, 0.4], [0, h / 2 - 0.2, w, 0.4], [-w / 2 + 0.2, 0, 0.4, h], [w / 2 - 0.2, 0, 0.4, h]]) k.box(l, 0.35, d, x, 0, z, YEW, 1.1);
    for (const [x, z] of [[-w / 2 + 0.4, -h / 2 + 0.4], [w / 2 - 0.4, -h / 2 + 0.4], [-w / 2 + 0.4, h / 2 - 0.4], [w / 2 - 0.4, h / 2 - 0.4]]) k.cone(0.35, 1.3, x, 0.3, z, YEW, 1.2, 8);
  }),
  drLamppost: () => piece('lamppost', (k, kg) => {
    k.cyl(0.14, 0.2, 0.4, 0, 0, 0, IRON).cyl(0.05, 0.07, 2.4, 0, 0.4, 0, IRON, 1, 8).box(0.36, 0.04, 0.04, 0, 2.5, 0, IRON);
    k.cone(0.24, 0.25, 0, 2.95, 0, IRON, 1, 6).cyl(0.17, 0.12, 0.38, 0, 2.6, 0, IRON, 1, 6); kg.cyl(0.13, 0.1, 0.34, 0, 2.61, 0, 0xffd890, 0.95, 6);
    k.ball(0.04, 0, 3.22, 0, IRON);
  }),
  drEstateGate: (def, w, h) => piece(`estategate:${w}`, (k) => {
    for (const sx of [-w / 2 - 0.1, w / 2 + 0.1]) k.box(0.7, 3.0, 0.7, sx, 0, 0, 0x6a6460).box(0.8, 0.2, 0.8, sx, 3.0, 0, 0x7a746c).ball(0.3, sx, 3.4, 0, 0x7a746c);
    for (let u = -w / 2 + 0.2; u < w / 2; u += 0.2) k.cyl(0.025, 0.025, 2.5 + Math.cos((u / w) * Math.PI) * 0.6, u, 0, 0, IRON, 1, 4).cone(0.05, 0.15, u, 2.5 + Math.cos((u / w) * Math.PI) * 0.6, 0, IRON, 1, 4);
    for (const y of [0.3, 1.2, 2.2]) k.box(w, 0.06, 0.06, 0, y, 0, IRON);
    for (const sx of [-1.4, 1.4]) { k.ring(0.45, 0.03, sx, 1.7, 0, 0, 0, IRON); k.ring(0.25, 0.025, sx, 1.7, 0, 0, 0, IRON); }
    k.ring(0.6, 0.04, 0, 2.6, 0, 0, 0, GOLD, 0.7);
  }),

  // ---- after the family's pictures: the clock tower, the gatehouse, the pavilions, the grotto, the dock ----
  // the clock tower over the entrance: it springs from the roof line, four faces, an open belfry, an ogee cap
  drClockTower: () => piece('clocktower', (k, kg, tk) => {
    const b = FLOORS * STOREY - 0.2;
    tk.box('sandstone', 4.4, 5.2, 4.4, 0, b, 0, 2.2);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { tk.box('honey', 0.7, 6.0, 0.7, sx * 2.2, b, sz * 2.2, 1.4); const c = ogee(0.5, 1.3, 8); c.translate(sx * 2.2, b + 6.0, sz * 2.2); tk.geo(planarUV(c, 1.4), 'roof', { rough: 0.6 }); k.ball(0.08, sx * 2.2, b + 7.4, sz * 2.2, GOLD); }
    tk.box('honey', 4.8, 0.25, 4.8, 0, b + 5.2, 0, 1.4);
    for (let f = 0; f < 4; f++) {
      const a = f * Math.PI / 2, put = (g, y) => { g.translate(0, 0, 2.23); g.rotateY(a); g.translate(0, y, 0); return g; };
      kg.add(put(new THREE.CircleGeometry(1.2, 20), b + 3.4), 0xd8d0b0, 0.85);
      k.add(put(new THREE.TorusGeometry(1.25, 0.08, 6, 24), b + 3.4), HONEY);
      const h1 = new THREE.BoxGeometry(0.08, 0.95, 0.03); h1.translate(0, 0.42, 0.03); h1.rotateZ(-0.7); k.add(put(h1, b + 3.4), IRON);
      const h2 = new THREE.BoxGeometry(0.1, 0.6, 0.03); h2.translate(0, 0.26, 0.03); h2.rotateZ(1.9); k.add(put(h2, b + 3.4), IRON);
      const lg = archGeo(0.6, 1.3, 1.0, 0.03); k.add(put(lg, b + 0.5), 0x12141a);
    }
    const y1 = b + 5.45;
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; k.cyl(0.16, 0.18, 2.4, Math.cos(a) * 1.6, y1, Math.sin(a) * 1.6, HONEY, 1, 8); }
    const ent = new THREE.CylinderGeometry(1.95, 1.95, 0.3, 8); ent.translate(0, y1 + 2.55, 0); tk.geo(planarUV(ent, 1.4), 'honey');
    kg.ball(0.3, 0, y1 + 1.2, 0, GHOST, 0.7);
    k.cyl(0.2, 0.62, 0.9, 0, y1 + 1.2, 0, BRONZE, 1.6, 10).cyl(0.03, 0.03, 0.4, 0, y1 + 2.1, 0, IRON, 1, 5);
    for (let f2 = 0; f2 < 4; f2++) {
      const a = f2 * Math.PI / 2, put = (g) => g.rotateY(a);
      tk.geo(planarUV(bx(4.4, 0.4, 0.05, 0, b + 4.7, 2.23), 0.4).rotateY(a), 'strap');
      tk.geo(planarUV(bx(4.4, 0.4, 0.05, 0, b + 1.75, 2.23), 0.4).rotateY(a), 'strap');
      for (let u = -2.1; u <= 2.11; u += 0.3) k.add(put(bx(0.12, 0.1, 0.12, u, b + 5.08, 2.3)), HONEY, 0.9);
      k.add(put(bx(3.0, 0.1, 0.2, 0, b + 2.05, 2.3)), HONEY, 1.1);
      mullion(k, tk, 0, b + 0.3, 1.5, 1.2, 2.21, 3, 2, f2 === 0 ? 2 : 0, put);
      for (let i = 0; i < 12; i++) { const t = (i / 12) * Math.PI * 2, g = bx(0.05, 0.16, 0.02, 0, 0.98, 0.02); g.rotateZ(t); g.translate(0, b + 3.4, 2.23); k.add(put(g), IRON); }
    }
    // arches between the belfry columns, a balustrade at their feet, an urn on each angle
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8, put = (g) => { g.translate(0, 0, 1.48); g.rotateY(a); return g; };
      const ar = archGeo(1.25, 0.75, 0.1, 0.22); ar.translate(0, y1 + 1.85, 0); tk.geo(planarUV(put(ar), 1.4), 'honey'); k.add(put(archGeo(0.95, 0.56, 0.05, 0.26).translate(0, y1 + 1.84, 0)), 0x0e1014);
      for (let u = -0.4; u <= 0.41; u += 0.2) { const bl = new THREE.CylinderGeometry(0.025, 0.04, 0.34, 5); bl.translate(u, y1 + 0.17, 0.12); k.add(put(bl), HONEY, 0.92); }
      k.add(put(bx(1.2, 0.05, 0.1, 0, y1 + 0.34, 0.12)), HONEY, 1.05);
      const ca = (i / 8) * Math.PI * 2; k.cyl(0.07, 0.11, 0.3, Math.cos(ca) * 1.95, y1 + 2.85, Math.sin(ca) * 1.95, HONEY, 1, 6).cone(0.09, 0.3, Math.cos(ca) * 1.95, y1 + 3.15, Math.sin(ca) * 1.95, HONEY, 1.05, 6);
    }
    const drum = new THREE.CylinderGeometry(1.5, 1.7, 0.7, 8); drum.translate(0, y1 + 3.05, 0); tk.geo(planarUV(drum, 2.6), 'sandstone');
    const cap = ogee(1.75, 3.2, 8); cap.translate(0, y1 + 3.4, 0); tk.geo(planarUV(cap, 1.4), 'roof', { rough: 0.6 });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8; for (let j = 0; j < 5; j++) { const t = j / 5, pr = [1.82, 1.66, 1.2, 0.72, 0.42][j]; k.box(0.09, 0.09, 0.09, Math.cos(a) * pr, y1 + 3.45 + t * 2.6, Math.sin(a) * pr, 0x50525a, 1.1); } }
    // the cupola on the dome, the vane
    const y2 = y1 + 6.45;
    k.cyl(0.42, 0.5, 0.14, 0, y2, 0, HONEY, 1, 8); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; k.cyl(0.03, 0.04, 0.6, Math.cos(a) * 0.34, y2 + 0.14, Math.sin(a) * 0.34, HONEY, 1, 5); }
    k.cyl(0.46, 0.42, 0.1, 0, y2 + 0.74, 0, HONEY, 1.05, 8); const cp = ogee(0.44, 0.9, 8); cp.translate(0, y2 + 0.84, 0); tk.geo(planarUV(cp, 1.4), 'roof', { rough: 0.6 });
    k.cyl(0.025, 0.035, 1.3, 0, y2 + 1.7, 0, IRON, 1, 5).box(0.6, 0.04, 0.04, 0, y2 + 2.5, 0, IRON).box(0.04, 0.04, 0.6, 0, y2 + 2.5, 0, IRON).tilt(0.5, 0.2, 0.02, 0, y2 + 2.7, 0, 0, 0.5, GILT).cone(0.06, 0.18, 0, y2 + 3.0, 0, GILT, 1, 4);
  }),
  // a gate tower: a rusticated pier in three diminishing stages, an oculus in each face, a bronze beast crouched on top
  drGateTower: () => piece('gatetower', (k, kg, tk) => {
    tk.box('sandstone', 4.4, 1.0, 4.4, 0, 0, 0, 2.2); tk.box('sandstone', 3.8, 3.2, 3.8, 0, 1.0, 0, 2.2); tk.box('honey', 4.3, 0.3, 4.3, 0, 4.2, 0, 1.4);
    tk.box('sandstone', 3.2, 1.6, 3.2, 0, 4.5, 0, 2.2); tk.box('honey', 3.7, 0.3, 3.7, 0, 6.1, 0, 1.4); tk.box('sandstone', 2.4, 0.7, 2.4, 0, 6.4, 0, 2.2); tk.box('honey', 2.8, 0.2, 2.8, 0, 7.1, 0, 1.4);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { tk.box('honey', 0.6, 4.2, 0.6, sx * 1.9, 0, sz * 1.9, 1.4); k.ball(0.26, sx * 1.9, 4.75, sz * 1.9, HONEY); }
    for (let f = 0; f < 4; f++) { const a = f * Math.PI / 2, put = (g) => { g.translate(0, 2.7, 1.92); g.rotateY(a); return g; }; k.add(put(new THREE.CircleGeometry(0.42, 14)), 0x101216); k.add(put(new THREE.TorusGeometry(0.46, 0.08, 6, 18)), HONEY); }
    k.ball(0.75, 0, 7.9, -0.1, BRONZE, 1, 0.8).ball(0.4, 0, 8.6, 0.55, BRONZE).cone(0.1, 0.4, -0.22, 8.85, 0.5, BRONZE, 1, 5).cone(0.1, 0.4, 0.22, 8.85, 0.5, BRONZE, 1, 5);
    k.tilt(0.24, 0.9, 0.24, -0.5, 7.3, 0.55, 0, 0, BRONZE).tilt(0.24, 0.9, 0.24, 0.5, 7.3, 0.55, 0, 0, BRONZE).tilt(0.08, 1.3, 0.9, -0.62, 7.8, -0.4, -0.3, 0.5, BRONZE).tilt(0.08, 1.3, 0.9, 0.62, 7.8, -0.4, -0.3, -0.5, BRONZE);
    kg.ball(0.05, -0.14, 8.68, 0.92, GHOST, 1).ball(0.05, 0.14, 8.68, 0.92, GHOST, 1);
  }),
  // the lesser pier beside the gate: a blind arch, a stepped cap
  drGatePier: () => piece('gatepier', (k, kg, tk) => {
    tk.box('sandstone', 1.8, 3.0, 1.8, 0, 0, 0, 2.2); tk.box('honey', 2.1, 0.25, 2.1, 0, 3.0, 0, 1.4); tk.box('sandstone', 1.4, 0.6, 1.4, 0, 3.25, 0, 2.2); tk.box('honey', 1.0, 0.4, 1.0, 0, 3.85, 0, 1.4);
    for (const sz of [1, -1]) { const a = archGeo(0.9, 2.1, 1.6, 0.06); if (sz < 0) a.rotateY(Math.PI); a.translate(0, 0.2, sz * 0.9); k.add(a, 0x101216); }
  }),
  // the screen wall: a plinth, a row of balusters, a coping
  drScreenWall: (def, w, h, place) => {
    // a link of the curved screen: a pier on its own tile and the wall run on to the next tile's pier (jx, jy)
    if (place && (place.jx || place.jy)) return piece(`screenlink:${place.jx},${place.jy}`, (k, kg, tk) => {
      const L = Math.hypot(place.jx, place.jy), ry = -Math.atan2(place.jy, place.jx), put = (g) => { g.translate(L / 2, 0, 0); g.rotateY(ry); return g; };
      tk.geo(planarUV(put(bx(L, 1.0, 0.7, 0, 0, 0)), 2.2), 'sandstone'); tk.geo(planarUV(put(bx(L, 0.14, 0.6, 0, 1.7, 0)), 1.4), 'honey');
      for (let u = -L / 2 + 0.3; u < L / 2 - 0.2; u += 0.34) { const c = new THREE.CylinderGeometry(0.07, 0.11, 0.7, 6); c.translate(u, 1.35, 0); k.add(put(c), HONEY, 0.95); }
      tk.box('sandstone', 0.84, 2.0, 0.84, 0, 0, 0, 2.2); tk.box('honey', 1.0, 0.14, 1.0, 0, 2.0, 0, 1.4); k.cone(0.34, 0.5, 0, 2.14, 0, HONEY, 1, 4).ball(0.1, 0, 2.68, 0, HONEY, 0.95);
    });
    return piece(`screen:${Math.max(w, h)}`, (k, kg, tk) => {
      const len = Math.max(w, h);
      tk.box('sandstone', len, 1.0, 0.7, 0, 0, 0, 2.2); tk.box('honey', len, 0.14, 0.6, 0, 1.7, 0, 1.4);
      for (let u = -len / 2 + 0.17; u < len / 2; u += 0.34) k.cyl(0.07, 0.11, 0.7, u, 1.0, 0, HONEY, 0.95, 6);
    });
  },
  // a garden pavilion: a square of stone and tall dark windows under an ogee dome of lead
  drPavilion: () => piece('pavilion', (k, kg, tk) => {
    tk.box('sandstone', 5.2, 5.0, 5.2, 0, 0, 0, 2.2); tk.box('honey', 5.6, 0.3, 5.6, 0, 5.0, 0, 1.4); tk.box('honey', 5.5, 0.35, 5.5, 0, 0, 0, 1.4);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { tk.box('honey', 0.6, 5.3, 0.6, sx * 2.6, 0, sz * 2.6, 1.4); k.cone(0.3, 1.1, sx * 2.6, 5.3, sz * 2.6, HONEY, 1, 4).ball(0.09, sx * 2.6, 6.45, sz * 2.6, HONEY); }
    for (let f = 0; f < 4; f++) for (const dx of [-1.1, 1.1]) { const a = f * Math.PI / 2, g = new THREE.PlaneGeometry(1.2, 2.6); g.translate(dx, 2.6, 2.62); g.rotateY(a); if (f === 0 && dx > 0) kg.add(g, AMBER, 0.9); else k.add(g, 0x12141a); const m = new THREE.BoxGeometry(0.06, 2.6, 0.05); m.translate(dx, 2.6, 2.65); m.rotateY(a); k.add(m, HONEY); }
    const cap = ogee(2.9, 3.8, 12); cap.translate(0, 5.3, 0); tk.geo(planarUV(cap, 1.4), 'roof', { rough: 0.6 });
    k.cyl(0.05, 0.05, 1.0, 0, 9.0, 0, IRON, 1, 6).ball(0.1, 0, 10.05, 0, GOLD);
  }),
  // the rotunda of the yacht dock: eight piers of paired porphyry columns, a heavy drum, a dome; something green inside
  drRotunda: () => piece('rotunda', (k, kg, tk) => {
    const R = 6.5, colH = 6.4;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8, c = Math.cos(a), sn = Math.sin(a), x = c * R, z = sn * R;
      const pl = new THREE.BoxGeometry(1.7, 1.3, 2.4); pl.rotateY(-a); pl.translate(x, 0.65, z); tk.geo(planarUV(pl, 2.2), 'sandstone');
      for (const t of [-0.75, 0.75]) { k.cyl(0.36, 0.4, colH - 1.3, x - sn * t, 1.3, z + c * t, PORPHYRY, 1, 12).cyl(0.5, 0.38, 0.35, x - sn * t, colH, z + c * t, HONEY, 1, 12); }
      k.cyl(0.3, 0.2, 0.5, c * (R + 0.6), colH + 2.5, sn * (R + 0.6), HONEY, 1, 8).ball(0.34, c * (R + 0.6), colH + 3.25, sn * (R + 0.6), HONEY, 1, 1.2);
      flame(kg, c * (R - 1.0), 2.6, sn * (R - 1.0), 3); k.cyl(0.05, 0.05, 0.5, c * (R - 1.0), 2.1, sn * (R - 1.0), IRON, 1, 6);
    }
    const drum = new THREE.CylinderGeometry(R + 1.2, R + 1.2, 1.9, 8); drum.rotateY(Math.PI / 8); drum.translate(0, colH + 0.35 + 0.95, 0); tk.geo(planarUV(drum, 2.2), 'sandstone');
    for (const y of [colH + 0.35, colH + 2.25]) { const b = new THREE.CylinderGeometry(R + 1.45, R + 1.45, 0.28, 8); b.rotateY(Math.PI / 8); b.translate(0, y, 0); tk.geo(planarUV(b, 1.4), 'honey'); }
    const att = new THREE.CylinderGeometry(R + 0.2, R + 0.5, 1.3, 16); att.translate(0, colH + 3.0, 0); tk.geo(planarUV(att, 2.2), 'sandstone');
    const dm = new THREE.SphereGeometry(R + 0.2, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2); dm.scale(1, 0.75, 1); dm.translate(0, colH + 3.65, 0); tk.geo(planarUV(dm, 1.6), 'roof', { rough: 0.55 });
    for (const [dx, dz, hh] of [[0, 0, 4.6], [0.7, 0.4, 3.2], [-0.6, 0.5, 3.6], [0.1, -0.8, 2.8]]) kg.cone(0.28, hh, dx, 0.6, dz, 0x1e7a5c, 0.55, 6);
    kg.ball(0.45, 0, 3.4, 0, 0x48c898, 0.6);
  }),
  drBlank: () => new THREE.Group(),
  // ---- the front garden's finer pieces ----
  // the water pavilion: an eight-sided summer house of pale stone and tall arched lights, standing in its pond
  drTeaHouse: () => piece('teahouse', (k, kg, tk) => {
    const R = 2.2, ap = R * Math.cos(Math.PI / 8), hh = 2.9;
    k.cyl(2.75, 2.85, 0.5, 0, -0.25, 0, 0x7e7a70, 1, 16).cyl(2.9, 2.9, 0.07, 0, 0.25, 0, HONEY, 1.05, 16);
    const oct = new THREE.CylinderGeometry(R, R, hh, 8, 1, false); oct.rotateY(Math.PI / 8); oct.translate(0, 0.3 + hh / 2, 0); tk.geo(planarUV(oct, 2.6), 'honey');
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, put = (g) => g.rotateY(a), ca = a + Math.PI / 8;
      const lg = archGeo(0.95, 2.0, 1.5, 0.03); lg.translate(0, 0.62, ap + 0.02); tk.geo(planarUV(lg, 0.8).rotateY(a), i % 3 === 0 ? 'leadL' : 'leadD', i % 3 === 0 ? { glow: true } : { rough: 0.25 });
      k.add(put(bx(0.05, 1.9, 0.05, 0, 0.62, ap + 0.04)), CREAM, 0.9); k.add(put(bx(0.95, 0.05, 0.05, 0, 1.5, ap + 0.04)), CREAM, 0.9); k.add(put(bx(1.2, 0.08, 0.14, 0, 0.52, ap + 0.05)), HONEY, 1.1);
      k.cyl(0.08, 0.09, hh, Math.sin(ca) * R, 0.3, Math.cos(ca) * R, HONEY, 1.08, 6);
      for (let u = -0.8; u <= 0.81; u += 0.2) { const b = new THREE.CylinderGeometry(0.025, 0.04, 0.3, 5); b.translate(u, 0.44, 2.6); k.add(b.rotateY(a), HONEY, 0.95); }
      k.add(put(bx(2.1, 0.04, 0.1, 0, 0.6, 2.6)), HONEY, 1.05);
      pinnacle(k, Math.sin(ca) * (R + 0.05), 0.3 + hh + 0.15, Math.cos(ca) * (R + 0.05), 0.4, 0.07);
    }
    const cor = new THREE.CylinderGeometry(R + 0.3, R + 0.15, 0.2, 8); cor.rotateY(Math.PI / 8); cor.translate(0, 0.3 + hh + 0.05, 0); tk.geo(planarUV(cor, 1.4), 'honey');
    const roof = new THREE.ConeGeometry(R + 0.45, 1.5, 8); roof.rotateY(Math.PI / 8); roof.translate(0, 0.3 + hh + 0.9, 0); tk.geo(planarUV(roof, 1.4), 'roof', { rough: 0.6 });
    k.cyl(0.2, 0.26, 0.3, 0, 0.3 + hh + 1.6, 0, HONEY, 1, 8).cone(0.07, 0.6, 0, 0.3 + hh + 1.9, 0, GILT, 1, 6);
  }),
  // a gilded figure dancing on a carved pedestal
  drGiltFigure: (def, w, h, place) => { const v = vOf(place, 2); return piece(`giltfig:${v}`, (k, kg, tk) => {
    tk.box('honey', 1.7, 0.3, 1.7, 0, 0, 0, 1.4); tk.box('sandstone', 1.3, 1.3, 1.3, 0, 0.3, 0, 2.6); tk.box('honey', 1.6, 0.16, 1.6, 0, 1.6, 0, 1.4);
    for (let f2 = 0; f2 < 4; f2++) { const g = new THREE.PlaneGeometry(0.8, 0.8); g.translate(0, 0.95, 0.66); g.rotateY(f2 * Math.PI / 2); tk.geo(g, 'carve'); }
    k.box(1.1, 0.16, 1.1, 0, 1.76, 0, GILT, 0.8);
    figure(k, 0, 1.92, 0, GILT, 1.5, v ? 3 : 1, v ? 0.5 : -0.4);
    k.tilt(0.6, 1.5, 0.06, v ? 0.3 : -0.3, 2.0, -0.25, 0.25, v ? -0.5 : 0.5, 0xa88430, 1);
  }, faceOf(place)); },
  // the gilded fountain of the round basin: a bowl on a stem, four gilt figures round it, a crowning jet
  drGiltGroup: () => piece('giltgroup', (k, kg, tk) => {
    k.cyl(1.35, 1.45, 0.6, 0, -0.3, 0, 0x7e7a70, 1, 14).cyl(1.5, 1.5, 0.08, 0, 0.3, 0, HONEY, 1.05, 14).cyl(0.35, 0.5, 1.2, 0, 0.38, 0, 0x8e8a80, 1, 10).cyl(1.0, 0.3, 0.3, 0, 1.58, 0, 0x9a968a, 1, 14).cyl(1.05, 1.05, 0.06, 0, 1.88, 0, HONEY, 1.05, 14);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.78; figure(k, Math.sin(a) * 0.95, 0.38, Math.cos(a) * 0.95, GILT, 0.8, 1 + (i % 2) * 2, a); kg.cone(0.04, 0.9, Math.sin(a) * 0.6, 1.94, Math.cos(a) * 0.6, 0xd8ecf4, 0.55, 5); }
    figure(k, 0, 1.94, 0, GILT, 0.7, 2);
    kg.cone(0.07, 1.8, 0, 3.0, 0, 0xd8ecf4, 0.55, 6);
    const wtr = new THREE.CircleGeometry(0.98, 14); wtr.rotateX(-Math.PI / 2); wtr.translate(0, 1.86, 0); kg.add(wtr, 0x3a6a70, 0.6);
  }),
  drPotBall: (def, w, h, place) => { const v = vOf(place, 3); return piece(`potball:${v}`, (k) => { potBall(k, 0, 0, 0, 1.15 + v * 0.12); if (v === 2) { const b = new THREE.IcosahedronGeometry(0.22, 1); b.translate(0, 1.75, 0); k.add(b, 0x1c4a22, 1.1); k.cyl(0.03, 0.03, 0.3, 0, 1.3, 0, 0x2a1a10, 1, 4); } }); },
  drCypress: (def, w, h, place) => { const v = vOf(place, 3); return piece(`cypress:${v}`, (k) => {
    const hh = 4.2 + v * 0.7; k.cyl(0.07, 0.1, 0.5, 0, 0, 0, 0x2a1a10, 1, 5);
    const g = new THREE.LatheGeometry([[0.02, 0], [0.42, 0.25], [0.5, hh * 0.3], [0.4, hh * 0.65], [0.2, hh * 0.9], [0.02, hh]].map(([x, y]) => new THREE.Vector2(x, y)), 7); g.translate(0, 0.35, 0); k.add(g, 0x0e2a18, 1);
    for (let i = 0; i < 6; i++) { const b = new THREE.IcosahedronGeometry(0.2, 0); b.translate(Math.cos(i * 2.3) * 0.36, 0.8 + i * hh * 0.13, Math.sin(i * 2.3) * 0.36); k.add(b, 0x123420, 1.1); }
  }); },
  drFlowerUrn: (def, w, h, place) => { const v = vOf(place, 3); return piece(`flowerurn:${v}`, (k) => {
    k.box(0.62, 0.55, 0.62, 0, 0, 0, 0x7a766c).box(0.7, 0.07, 0.7, 0, 0.55, 0, 0x8e8a80).cyl(0.14, 0.22, 0.18, 0, 0.62, 0, 0x8a8478, 1, 8).cyl(0.36, 0.16, 0.36, 0, 0.8, 0, 0x8a8478, 1, 10).cyl(0.4, 0.38, 0.06, 0, 1.16, 0, 0x9a9488, 1, 10);
    const cols = [[0xd84a6a, 0xe8d8d0], [0xb01830, 0xd8a0b0], [0xe8e0d0, 0x9a6ac8]][v];
    const b = new THREE.IcosahedronGeometry(0.4, 1); b.scale(1, 0.6, 1); b.translate(0, 1.3, 0); k.add(b, 0x1e4a22, 1);
    for (let i = 0; i < 16; i++) { const a = hash(i, v) * 6.283, d = hash(i, v + 5) * 0.38; k.box(0.1, 0.08, 0.1, Math.cos(a) * d, 1.42 + (0.38 - d) * 0.35, Math.sin(a) * d, cols[i % 2], 1); }
    for (let i = 0; i < 4; i++) k.tilt(0.04, 0.4, 0.04, Math.cos(i * 1.6) * 0.36, 1.2, Math.sin(i * 1.6) * 0.36, 2.4, i * 1.6, 0x245226);
  }); },
  drLanternPier: () => piece('lanternpier', (k, kg, tk) => {
    tk.box('honey', 0.7, 0.2, 0.7, 0, 0, 0, 1.4); tk.box('sandstone', 0.52, 1.25, 0.52, 0, 0.2, 0, 2.6); k.box(0.68, 0.1, 0.68, 0, 1.45, 0, HONEY, 1.08).box(0.3, 0.1, 0.3, 0, 1.55, 0, IRON);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box(0.03, 0.55, 0.03, sx * 0.15, 1.65, sz * 0.15, IRON);
    kg.box(0.26, 0.5, 0.26, 0, 1.67, 0, 0xffd080, 0.95);
    k.cone(0.3, 0.26, 0, 2.2, 0, IRON, 1, 4).box(0.36, 0.03, 0.36, 0, 2.19, 0, IRON).ball(0.05, 0, 2.5, 0, GILT);
  }),
  drFlowerBed: (def, w, h, place) => { const len = Math.max(w, h); return piece(`flowerbed:${len}`, (k) => {
    k.box(len, 0.2, 0.9, 0, 0, 0, 0x1a3a1c, 1);
    flowers(k, -len / 2 + 0.1, len / 2 - 0.1, 0.16, -0.32, 0.32, len * 9, len);
  }, w >= h ? 0 : 1); },
  // the trees of the deep wood
  drGloomFir: (def, w, h, place) => { const v = vOf(place, 4); return piece(`gfir:${v}`, (k, kg) => gloomFir(k, kg, v)); },
  drGloomOak: (def, w, h, place) => { const v = vOf(place, 4); return piece(`goak:${v}`, (k, kg) => gloomOak(k, kg, v)); },
  // a colonnade: columns under a deep entablature, open between
  drColonnade: (def, w, h) => piece(`colonnade:${Math.max(w, h)}`, (k, kg, tk) => {
    const len = Math.max(w, h);
    for (let u = -len / 2 + 1; u < len / 2; u += 2) { k.cyl(0.3, 0.34, 4.6, u, 0.4, 0, 0x8e8a80, 1, 10).box(0.9, 0.4, 0.9, u, 0, 0, 0x7a766c).box(0.8, 0.25, 0.8, u, 5.0, 0, HONEY); }
    tk.box('sandstone', len, 1.0, 1.0, 0, 5.25, 0, 2.2); tk.box('honey', len, 0.2, 1.3, 0, 6.25, 0, 1.4);
  }),
  // the square block that ends a colonnade: a blind box of stone with a planter of dead ivy on top
  drColBlock: () => piece('colblock', (k, kg, tk) => {
    tk.box('sandstone', 2.6, 5.25, 2.6, 0, 0, 0, 2.2); tk.box('honey', 2.9, 0.25, 2.9, 0, 5.25, 0, 1.4); tk.box('sandstone', 2.2, 1.2, 2.2, 0, 5.5, 0, 2.2); tk.box('honey', 2.5, 0.2, 2.5, 0, 6.7, 0, 1.4);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.cyl(0.14, 0.1, 0.4, sx * 1.0, 6.9, sz * 1.0, HONEY, 1, 8).ball(0.18, sx * 1.0, 7.4, sz * 1.0, HONEY, 1, 1.2);
    k.ball(0.7, 0, 7.0, 0, YEW, 0.8, 0.6);
  }),
  drTorch: () => piece('dtorch', (k, kg) => { k.cyl(0.05, 0.07, 1.7, 0, 0, 0, IRON, 1, 6).cyl(0.2, 0.1, 0.2, 0, 1.7, 0, IRON, 1, 8); flame(kg, 0, 1.9, 0, 2.6); }),
  // the unicorn grotto: three tiers of rockwork and carved stone. Each tier is an arcade of dark niches between
  // piers; a statue stands on every pier, flowers run along every ledge, stairs lined with clipped box climb both
  // sides, obelisks stand at the ends, and the rearing unicorn and its rider crown the rock at the top.
  drGrotto: (def, w, h) => piece('grotto', (k, kg, tk) => {
    const T = [[9.6, 2.2, 5.0, 0], [6.6, 2.0, 3.6, -0.5], [3.6, 1.7, 2.2, -1.0]]; let y = 0;
    T.forEach(([tw, th, td, tz], ti) => {
      tk.box('sandstone', tw, th, td, 0, y, tz, 2.6); tk.box('honey', tw + 0.3, 0.16, td + 0.3, 0, y + th, tz, 1.4);
      const fz = tz + td / 2, n = 3 - ti, pw = tw / (n + 0.5);
      for (let i = 0; i <= n; i++) {
        const px = -tw / 2 + 0.25 + i * ((tw - 0.5) / n);
        tk.geo(planarUV(bx(0.5, th + 0.16, 0.34, px, y, fz + 0.12), 0.5), 'strap'); k.box(0.62, 0.1, 0.46, px, y + th + 0.16, fz + 0.12, HONEY, 1.1);
        figure(k, px, y + th + 0.26, fz + 0.12, i % 2 ? 0xc8c4b8 : 0xb4b0a4, 0.62, (i + ti) % 3);
        if (i < n) {
          const ax = px + (tw - 0.5) / n / 2, aw = Math.min(1.7, pw * 0.62);
          const a = archGeo(aw, th * 0.78, th * 0.5, 0.08); a.translate(ax, y + 0.12, fz + 0.01); k.add(a, 0x0c0e12);
          const hood = archGeo(aw + 0.24, th * 0.78 + 0.14, th * 0.5, 0.05); hood.translate(ax, y + 0.1, fz - 0.02); tk.geo(planarUV(hood, 1.4), 'honey');
          if ((i + ti) % 2 === 0) figure(k, ax, y + 0.22, fz - 0.05, 0x8e8a80, 0.55, 0); else { k.cyl(0.22, 0.12, 0.3, ax, y + 0.12, fz + 0.02, 0x8e8a80, 1, 8); for (let q = -3; q <= 3; q++) k.tilt(0.07, 0.5, 0.03, ax, y + 0.42, fz, 0, 0, MARBLE, 0.9 - Math.abs(q) * 0.04).tilt(0.06, 0.46, 0.03, ax + q * 0.07, y + 0.42, fz + 0.01, 0, 0, MARBLE, 0.95); }
          flowers(k, ax - aw / 2, ax + aw / 2, y + th + 0.16, fz - 0.05, fz + 0.3, 14, ti * 10 + i);
        }
      }
      for (const sx of [-1, 1]) flowers(k, sx * (tw / 2 - 0.2) - 0.15, sx * (tw / 2 - 0.2) + 0.15, y + th + 0.16, tz - td / 2 + 0.3, fz - 0.3, 10, 50 + ti);
      y += th + 0.16;
    });
    // the stairs up each side of the first tier, lined with clipped box in pots
    for (const sx of [-1, 1]) for (let i = 0; i < 6; i++) { k.box(0.9, 0.37 * (i + 1), 0.42, sx * 4.35, 0, 2.95 - i * 0.42, 0x7e7a70, 0.95 + (i % 2) * 0.08); if (i % 2) potBall(k, sx * 4.65, 0.37 * (i + 1), 2.95 - i * 0.42, 0.7); }
    for (const sx of [-1, 1]) for (let u = 0; u < 4; u++) potBall(k, sx * (1.0 + u * 0.95), 2.36, 2.2, 0.75);
    // the rock, the unicorn
    for (let i = 0; i < 11; i++) { const b = new THREE.IcosahedronGeometry(0.6 + rnd() * 0.5, 0); b.scale(1, 0.8, 1); b.translate(-1.4 + rnd() * 2.8, y + 0.1 + rnd() * 0.7, -1.0 + (rnd() - 0.5) * 1.4); k.add(b, 0x4a4a48, 0.8 + rnd() * 0.35); }
    for (const sx of [-1, 1]) { figure(k, sx * 1.5, y + 0.5, -0.7, 0xc8c4b8, 0.8, 1, sx * 0.6); k.box(0.8, 0.5, 0.8, sx * 4.3, 2.36, 1.3, 0x7a766c).cyl(0.06, 0.34, 5.4, sx * 4.3, 2.86, 1.3, 0x8e8a80, 1, 4).ball(0.1, sx * 4.3, 8.3, 1.3, GOLD); k.box(0.6, 0.4, 0.6, sx * 2.9, 4.52, 0.5, 0x7a766c).cyl(0.04, 0.22, 3.2, sx * 2.9, 4.92, 0.5, 0x8e8a80, 1, 4); }
    const U = 0xd8d4c8; y += 0.9;
    k.ball(0.6, 0, y + 0.6, -1.2, U, 1, 0.75).tilt(0.3, 1.1, 0.3, 0, y + 0.8, -0.8, 0.7, 0, U).ball(0.26, 0, y + 1.75, 0.05, U, 1, 0.9).cone(0.05, 0.7, 0, y + 1.95, 0.15, GILT, 1, 6);
    k.tilt(0.14, 0.9, 0.14, -0.25, y - 0.2, -1.6, 0, 0, U).tilt(0.14, 0.9, 0.14, 0.25, y - 0.2, -1.6, 0, 0, U).tilt(0.12, 0.8, 0.12, -0.22, y + 0.6, -0.5, 1.3, 0, U).tilt(0.12, 0.8, 0.12, 0.22, y + 0.5, -0.5, 1.0, 0, U);
    figure(k, 0, y + 1.0, -1.25, 0x9a968c, 0.7, 1);
  }),
  drGiltBust: () => piece('giltbust', (k) => {
    k.box(1.6, 0.6, 1.6, 0, 0, 0, 0x7a766c).box(1.3, 0.5, 1.3, 0, 0.6, 0, 0x8e8a80);
    k.ball(0.75, 0, 1.6, 0, GILT, 0.9, 0.8).cyl(0.2, 0.3, 0.5, 0, 2.0, 0, GILT, 0.9, 8).ball(0.38, 0, 2.8, 0, GILT, 1, 1.15).ball(0.4, 0, 3.0, -0.08, 0xa88430, 1, 0.8);
  }),
  drObeliskTall: () => piece('obelisktall', (k) => { k.box(0.9, 0.7, 0.9, 0, 0, 0, 0x7a766c).cyl(0.07, 0.36, 5.6, 0, 0.7, 0, 0x8e8a80, 1, 4).ball(0.1, 0, 6.4, 0, GOLD); }),
  drGardenBench: (def, w, h, place) => piece('gbench', (k) => {
    k.box(1.6, 0.06, 0.5, 0, 0.42, 0, IRON).box(1.6, 0.5, 0.05, 0, 0.46, -0.24, IRON);
    for (const sx of [-0.7, 0.7]) { k.box(0.06, 0.42, 0.5, sx, 0, 0, IRON); k.ring(0.18, 0.02, sx, 0.6, 0, 0, Math.PI / 2, IRON); }
    for (let i = 0; i < 7; i++) k.ring(0.08, 0.012, -0.6 + i * 0.2, 0.75, -0.24, 0, 0, IRON);
  }, faceOf(place)),
  drStep: (def, w, h) => piece(`dstep:${w}x${h}`, (k, kg, tk) => {
    tk.box('flag', w, 0.8, h, 0, 0, 0, 2);
    tk.box('honey', w + 0.1, 0.12, h + 0.1, 0, 0.72, 0, 1.4);
  }),
};

// ---------- the finer pieces ----------
// The furniture and garden pieces are redrawn in finer detail in draynorFine1..3.js. Each of those files exports a
// function that is handed this kit and returns builders keyed like `structures`; they replace the plainer ones above.
export const KIT = {
  THREE, mergeGeometries, piece, hash, vOf, faceOf, across, rnd, H, STOREY,
  archGeo, archShape, planarUV, bx, ogee, flame, candle, books, figure, potBall, flowers, mullion, pinnacle, lantern, shapedGable, faces, Kit, FLOORS,
  C: { MAHOG, WOOD, OAKL, GOLD, BRASS, IRON, CRIMSON, MIDNIGHT, MARBLE, BLACKM, COPPER, STONE, SAND, HONEY, SLATE, OLIVE, SAGE, BONE, CREAM, FLAME, BLUEFIRE, ARC, AMBER, YEW, GHOST, BRONZE, GILT, PORPHYRY, BOOKS },
};
for (const fine of [fine1, fine2, fine3, fine4, fine5]) Object.assign(structures, fine(KIT, structures));
