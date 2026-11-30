// The Carnival of Chaos: the rides in the 3D view (owned by the RIDES agent). landView.js calls three hooks:
//   rideFrame(view, alpha, t)        every frame: spin the borrowed ride models, move the cars
//   rideUnitPos(view, u, alpha, out) where a unit being carried by a ride is (u.ride, see engine/rides.js)
//   rideEvent(view, e, msgs)         a ride event: puffs and rings, illusions shown and shattered, the ticker line
// The ride models are sculpted in props/carnivalRides.js (registry RIDES): a prop whose model carries
// userData.ridePose is posed from its item each frame, and rigs[kind] draws what a ride has beside its props (its
// cars, cables, tracks and water). Without that module the borrowed models turn and placeholder cars stand in.
// The engine state they read is documented in the RIDES report (item.angle / spin / open / phase / cars / fired /
// aim / weather, u.ride).
import * as THREE from 'three';
import { rideLine } from '../engine/rides.js';
import { LEVEL_H } from './models.js';
import { RIDES } from './registry.js';

// the props that turn with their ride's item.angle (about their own centre)
const SPIN = new Set(['teacups', 'merryGoMaggot', 'scrambler', 'tiltAWhirl', 'yeastCentrifuge', 'boneGrinder', 'turnstile']);
// placeholder cars: [geometry maker, colour, height above the ground it runs on]
const CAR = {
  bumperTrack: [() => new THREE.BoxGeometry(1.1, 0.5, 0.9), 0xd8b84a, 0.25],
  merryGoMaggot: [() => new THREE.CapsuleGeometry(0.28, 0.9, 4, 8).rotateZ(Math.PI / 2), 0xb8742a, 0.6],
  scrambler: [() => new THREE.SphereGeometry(0.45, 10, 8), 0x9a5a7a, 0.5],
  tiltAWhirl: [() => new THREE.CylinderGeometry(0.55, 0.45, 0.5, 10), 0xb85a3a, 0.3],
  gravyFlume: [() => new THREE.BoxGeometry(0.6, 0.35, 1.2), 0x8a6a3a, 0.1],
  barrelRapids: [() => new THREE.CylinderGeometry(0.3, 0.3, 0.7, 10).rotateZ(Math.PI / 2), 0x6a4a2a, 0.05],
  rollercoaster: [() => new THREE.BoxGeometry(1.4, 0.55, 0.8), 0x8a3a3a, 0.3],
  galleryGondolas: [() => new THREE.BoxGeometry(1.2, 0.8, 0.9), 0x7a6248, 0],
  flyGondola: [() => new THREE.BoxGeometry(1.0, 0.7, 0.8), 0x6a7a48, 0],
  centipedeExpress: [() => new THREE.SphereGeometry(0.5, 10, 8), 0x6a5a3a, 0.2],
  pendulum: [() => new THREE.SphereGeometry(0.7, 12, 10), 0x9ab04a, 0],
  dropTower: [() => new THREE.BoxGeometry(1.6, 0.4, 1.6), 0x7a6a5a, 0.1],
  trapezeWheel: [() => new THREE.BoxGeometry(1.6, 0.12, 0.12), 0xb8742a, 0],
};
const LEVEL = LEVEL_H;

function items(b) { const out = []; if (b.carnival) for (const z of b.carnival.zones) for (const it of z.rides) out.push(it); return out; }

/** every frame: the borrowed models turn, the cars move */
export function rideFrame(view, alpha, t) {
  const b = view.b;
  if (!b || !b.carnival || !b.carnival.rides) return;
  if (view.rideFor !== b) {
    if (view.rideGroup) view.root.remove(view.rideGroup);
    view.rideGroup = new THREE.Group(); view.root.add(view.rideGroup);
    view.rideFor = b; view.rideCars = new Map(); view.rideRigs = new Map();
  }
  // the sculpted rides pick their detail from the camera and read the tick from the battle
  if (RIDES.rideCamera) RIDES.rideCamera(view.stage.camera);
  if (RIDES.rideBattle) RIDES.rideBattle(b);
  const ctx = view.rideCtx || (view.rideCtx = { ground: (x, z) => view.groundY(Math.floor(x), Math.floor(z)) });
  ctx.b = b;
  for (const it of items(b)) {
    const ang = (it.angle || 0) + (it.spin || 0) * alpha;
    let posed = false;
    for (const si of it.sis || []) { const m = view.structModels && view.structModels[si]; if (m && m.userData.ridePose) { m.userData.ridePose(it, alpha, t); posed = true; } }
    if (!posed && SPIN.has(it.kind)) for (const si of it.sis || []) { const m = view.structModels && view.structModels[si]; if (m) m.rotation.y = -ang; }
    if (!posed && it.kind === 'cannonball') for (const si of it.sis || []) {
      const m = view.structModels && view.structModels[si];
      if (!m) continue;
      m.rotation.y = -(it.aim || 0);
      const k = (b.tick + alpha - (it.fired ?? -99)) * 0.6;
      m.rotation.z = k >= 0 && k < 0.6 ? -0.25 * (1 - k / 0.6) : 0; // the recoil
    }
    // the sculpted rig: cars, cables, tracks, water
    const make = RIDES.rigs && RIDES.rigs[it.kind];
    if (make) {
      let rig = view.rideRigs.get(it.id);
      if (rig === undefined) {
        try { rig = make(it, ctx); view.rideGroup.add(rig.root); } catch (err) { console.info(`ride rig ${it.kind} failed; placeholder cars stand in`, err?.message || err); rig = null; }
        view.rideRigs.set(it.id, rig);
      }
      if (rig) { rig.frame(it, alpha, t, ctx); continue; }
    }
    if (posed || !it.cars || !CAR[it.kind]) continue;
    let marks = view.rideCars.get(it.id);
    if (!marks) {
      const [geo, col] = CAR[it.kind], g = geo(), mtl = new THREE.MeshStandardMaterial({ color: col, roughness: 0.7 });
      marks = it.cars.map(() => { const m = new THREE.Mesh(g, mtl); m.castShadow = true; view.rideGroup.add(m); return m; });
      if (it.kind === 'pendulum' || it.kind === 'galleryGondolas' || it.kind === 'flyGondola') {
        // the rod or the cable it hangs from
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1, 6), new THREE.MeshStandardMaterial({ color: 0x3a3a3a }));
        view.rideGroup.add(rod); marks.rod = rod;
      }
      view.rideCars.set(it.id, marks);
    }
    const lift = CAR[it.kind][2];
    it.cars.forEach((c, k) => {
      const m = marks[k];
      if (!m) return;
      const x = (c.px ?? c.x) + (c.x - (c.px ?? c.x)) * alpha, y = (c.py ?? c.y) + (c.y - (c.py ?? c.y)) * alpha;
      const gy = view.groundY(Math.round(x), Math.round(y));
      const h = it.kind === 'dropTower' || it.kind === 'rollercoaster' ? (c.h || 0) * LEVEL : (c.h || 0) * LEVEL + (c.h >= 4 ? 1.5 : 0);
      m.visible = !c.under;
      m.position.set(x + 0.5, (it.kind === 'dropTower' || it.kind === 'rollercoaster' ? 0 : Math.max(0, gy)) + h + lift, y + 0.5);
      m.rotation.y = -(c.a || 0);
    });
    if (marks.rod && marks[0]) {
      const p = marks[0].position, top = it.kind === 'pendulum' ? new THREE.Vector3(it.x + 0.5, 6, it.y + 0.5) : new THREE.Vector3(p.x, p.y + 1.2, p.z);
      if (it.kind === 'pendulum') { marks.rod.position.copy(top).add(p).multiplyScalar(0.5); marks.rod.scale.y = top.distanceTo(p); marks.rod.lookAt(top); marks.rod.rotateX(Math.PI / 2); }
      else { marks.rod.position.copy(top); marks.rod.scale.y = 1.2; }
    }
  }
}

/** where a unit carried by a ride is: out along an arc (the cannon), a cable, up the tower, under ground, or in the water */
export function rideUnitPos(view, u, alpha, out) {
  const r = u.ride, b = view.b, s = (u.def.size || 1) / 2;
  const k = Math.max(0, Math.min(1, (b.tick + alpha - r.t0) / Math.max(1, r.t1 - r.t0)));
  // riding a sculpted car (the coaster, the gondolas, the drop tower's ring and zip line): its seat
  const rig = view.rideRigs && view.rideRigs.get(r.item);
  if (rig && rig.seat && (r.mode === 'cable' || r.mode === 'tower')) { const p = rig.seat(u, k); if (p) return out.set(p[0], p[1], p[2]); }
  const x = r.x0 + (r.x1 - r.x0) * k, y = r.y0 + (r.y1 - r.y0) * k;
  const g0 = Math.max(0, view.groundY(Math.round(r.x0), Math.round(r.y0))), g1 = Math.max(0, view.groundY(Math.round(r.x1), Math.round(r.y1)));
  let gy = g0 + (g1 - g0) * k;
  if (r.mode === 'arc') gy += Math.sin(Math.PI * k) * (r.h || 6);
  else if (r.mode === 'cable') gy = Math.max(gy, 2.4) + Math.sin(Math.PI * k) * 0.6 + (r.h || 0) * LEVEL * 0.3;
  else if (r.mode === 'tower') gy = g0 + (g1 - g0) * k;
  else if (r.mode === 'tunnel') gy = -3; // under the ground: out of sight
  else if (r.mode === 'swim') gy = -0.35 + Math.sin((b.tick + alpha) * 2 + u.id) * 0.05;
  return out.set(x + s, gy, y + s);
}

/** a ride's event: something to see where it happened, the illusions' look, and the ticker line */
export function rideEvent(view, e, msgs) {
  const b = view.b, st = view.stage, v = new THREE.Vector3();
  if (e.type === 'illusion') {
    for (const id of e.ids) {
      const m = view.models[id];
      if (!m) continue;
      if (e.pop) {
        view.noBody.add(id);
        const u = b.units[id];
        st.puff(v.set(u.x + 0.5, 0.8, u.y + 0.5).clone(), 0xc8e0f0, 0.5, 0.6);
      } else {
        // a phantom: glassy and pale
        m.traverse((c) => { if (c.isMesh && c.material && !c.userData.ghosted) { c.material = c.material.clone(); c.material.transparent = true; c.material.opacity = 0.45; c.userData.ghosted = true; } });
      }
    }
  } else if (e.type === 'launched' && e.x !== undefined) {
    st.puff(v.set(e.x + 0.5, 1, e.y + 0.5).clone(), e.kind === 'cannonball' ? 0xeeeeee : 0xb0a898, e.kind === 'cannonball' ? 0.8 : 0.4, 0.9);
    if (e.kind === 'cannonball') st.ring(v.set(e.tx + 0.5, 0.06, e.ty + 0.5).clone(), 2, 0xffb060, 1.2);
  } else if (e.type === 'rideHit' && e.x !== undefined) {
    st.ring(v.set(e.x + 0.5, 0.06, e.y + 0.5).clone(), e.kind === 'pendulum' ? 1.6 : 0.8, e.kind === 'pendulum' ? 0xffffff : 0xffd24a, 0.5);
    if (e.kind === 'pendulum') for (const id of e.drowned || []) { const u = b.units[id]; if (u) st.puff(v.set(u.x + 0.5, 0.1, u.y + 0.5).clone(), 0xffffff, 0.4, 0.8); }
  } else if (e.type === 'weather') {
    const col = { acidRain: 0x9ab04a, healingMist: 0x8ff0a0, blindFog: 0xc8c8c0 }[e.key] || 0xffffff;
    for (let k = 0; k < 3; k++) st.ring(v.set(e.x + 0.5, 0.08, e.y + 0.5).clone(), 2 + k * 1.5, col, 1 + k * 0.4);
  }
  const line = rideLine(b, e);
  if (line) msgs.push(line);
}
