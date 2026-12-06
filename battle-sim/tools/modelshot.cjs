#!/usr/bin/env node
// Builds Draynor pieces on their own and photographs them: a quick look at a model without loading a battle.
//   node tools/modelshot.cjs --models drBed,drDesk,drSofa --out /tmp/shot.png [--dist 6] [--high 4] [--skin crimson] [--size 25x38]
// Prints each model's triangle count and any error thrown while it was built. Exit code 1 on errors.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const args = {};
for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
const root = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const PAGE = `<!doctype html><html><head><script type="importmap">{ "imports": { "three": "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js", "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/" } }</script></head>
<body style="margin:0;background:#222"><script type="module">
import * as THREE from 'three';
import { structures } from './src/render/props/draynor.js';
import { DRAYNOR_STRUCTURES } from './src/data/draynor.js';
const q = new URLSearchParams(location.search), names = q.get('models').split(','), dist = +q.get('dist') || 0, high = +q.get('high') || 0, skin = q.get('skin') || undefined;
const r = new THREE.WebGLRenderer({ antialias: true }); r.setSize(1500, 900); r.shadowMap.enabled = true; document.body.appendChild(r.domElement);
const sc = new THREE.Scene(); sc.background = new THREE.Color(0x30343a);
sc.add(new THREE.HemisphereLight(0xe6eeff, 0x504030, 0.9)); const sun = new THREE.DirectionalLight(0xfff0d8, 2.6); sun.position.set(-8, 14, 10); sc.add(sun);
const gnd = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: 0x4a4e48, roughness: 1 })); gnd.rotation.x = -Math.PI / 2; sc.add(gnd);
const out = { models: [], errors: [] }; let x = 0, maxH = 0;
for (const n of names) {
  try {
    const def = Object.values(DRAYNOR_STRUCTURES).find((d) => d.model === n) || DRAYNOR_STRUCTURES[n] || { w: 1, h: 1 };
    const fn = structures[n] || structures[def.model]; if (!fn) throw new Error('no model ' + n);
    const [sw, sh] = (q.get('size') || '').split('x').map(Number), W = sw || def.w, Hh = sh || def.h;
    const m = fn(def, W, Hh, { x: 3, y: 5, skin, len: W, wid: Hh });
    let tris = 0; m.traverse((o) => { if (o.isMesh) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
    const box = new THREE.Box3().setFromObject(m), sz = box.getSize(new THREE.Vector3());
    m.position.x = x + sz.x / 2 - (box.min.x + sz.x / 2); x += sz.x + 0.6; maxH = Math.max(maxH, sz.y); sc.add(m);
    out.models.push({ name: n, tris: Math.round(tris), size: [sz.x, sz.y, sz.z].map((v) => +v.toFixed(2)) });
  } catch (e) { out.errors.push(n + ': ' + (e.stack || e)); }
}
const cam = new THREE.PerspectiveCamera(40, 1500 / 900, 0.1, 500), w = Math.max(x, 2), d = dist || Math.max(w * 0.75, maxH * 1.6, 3);
cam.position.set(w / 2 + d * 0.35, high || Math.max(maxH * 0.9, d * 0.55), d); cam.lookAt(w / 2, q.get('ty') ? +q.get('ty') : maxH * 0.4, 0);
r.render(sc, cam); window.__out = out;
</script></body></html>`;
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  if (u === '/__shot.html') { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(PAGE); return; }
  const file = path.join(root, u);
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(file).pipe(res);
});
server.listen(0, async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const errors = []; let code = 0;
  try {
    const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
    page.on('pageerror', (e) => errors.push(String(e.stack || e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    const qs = new URLSearchParams({ models: args.models || 'drBed', dist: args.dist || '', high: args.high || '', skin: args.skin || '', size: args.size || '', ty: args.ty || '' });
    await page.goto(`http://localhost:${server.address().port}/__shot.html?${qs}`);
    await page.waitForFunction(() => window.__out, null, { timeout: 120000 });
    const out = await page.evaluate(() => window.__out);
    if (args.out) await page.screenshot({ path: args.out });
    console.log(JSON.stringify({ ...out, errors: [...out.errors, ...errors], out: args.out }, null, 1));
    if (out.errors.length || errors.length) code = 1;
  } catch (e) { console.error(String(e), errors); code = 1; }
  await browser.close(); server.close(); process.exit(code);
});
