// Roofs and upper floors lift away so the fighting inside buildings can be seen.
//
// Every material on the field's buildings gets a small shader patch: whatever lies above the cut height and
// within the cut circle is not drawn, and the inner faces of the walls just under the cut are shaded a flat
// timber-dark, so a wall seen from above reads as a capped top rather than a hollow shell.
//
// Modes (the Roofs selector):
//   never     - nothing is cut
//   selective - looking down on the action from close by, roofs, upper floors and tall things come off round
//               the point the camera looks at; tipped toward the horizon or zoomed out, the roofs are whole
//   always    - every roof on the field is off
// Floor plane (the Floor selector, 0..3, or auto): the cut height rises one storey per plane, so the floors above
// the one being looked at are hidden and the rooms on it are open to view.
import * as THREE from 'three';

export const ROOF_MODES = ['never', 'selective', 'always'];
const STOREY = 2.2; // world height of one storey of a building at the scale of the soldiers
const AUTO_CUT = 2.05; // eaves of the common one-storey house, just under its roof

const U = {
  uCut: { value: new THREE.Vector4(0, 0, 0, 999) }, // focus x, focus z, radius, cut height (999 = off)
  uCutCap: { value: new THREE.Color(0x3a2c20) },
};

let shown = 0; // how far the selective opening is open, 0..1
const cache = new WeakMap();
function cutMaterial(m) {
  if (!m || m.userData.cutPatched) return m;
  let c = cache.get(m);
  if (c) return c;
  c = m.clone();
  c.userData = { ...m.userData, cutPatched: true };
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : () => '';
  c.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(c, sh, r);
    sh.uniforms.uCut = U.uCut; sh.uniforms.uCutCap = U.uCutCap;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCutW;')
      .replace('#include <project_vertex>', `#include <project_vertex>
  { vec4 cw = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    cw = instanceMatrix * cw;
  #endif
    vCutW = (modelMatrix * cw).xyz; }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCutW;\nuniform vec4 uCut;\nuniform vec3 uCutCap;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
  float cutIn = uCut.w < 900.0 ? step(distance(vCutW.xz, uCut.xy), uCut.z) : 0.0;
  if (cutIn > 0.5 && vCutW.y > uCut.w) discard;`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
  if (cutIn > 0.5 && !gl_FrontFacing && vCutW.y > uCut.w - 0.5) gl_FragColor.rgb = uCutCap * (0.8 + 0.2 * fract(vCutW.x * 3.7 + vCutW.z * 2.3));`);
  };
  c.customProgramCacheKey = () => 'roofcut:' + prevKey();
  c.side = THREE.DoubleSide; // the far wall's inside shows through the opened top
  cache.set(m, c);
  return c;
}

/** give every mesh under root the cut patch (meshes already patched are left alone) */
export function applyCut(root) {
  if (!root) return;
  root.traverse((o) => {
    if (!o.isMesh || o.userData.noCut) return;
    if (Array.isArray(o.material)) o.material = o.material.map(cutMaterial);
    else o.material = cutMaterial(o.material);
  });
}

/** set the cut for this frame */
export function setCut(mode, plane, focus, camDist, elev) {
  if (mode === 'never' || !mode) { U.uCut.value.w = 999; shown = 0; return; }
  const y = plane === 'auto' || plane === undefined ? AUTO_CUT : AUTO_CUT + Number(plane) * STOREY;
  if (mode === 'always') { U.uCut.value.set(focus.x, focus.z, 1e5, y); return; }
  // selective: the opening follows the camera. Looking down on the action from close by, everything above the
  // floor in view comes off across the whole screen; as the camera tips toward the horizon or pulls back, the
  // opening closes and the roofs stand whole again. It opens and closes over a few frames, not at a stroke.
  const d = camDist || 20, e = elev === undefined ? 1.2 : elev;
  const ramp = (v, a, b2) => Math.max(0, Math.min(1, (v - a) / (b2 - a)));
  const want = ramp(e, 0.78, 1.0) * (1 - ramp(d, 58, 82)); // 45 to 57 degrees of elevation; 58 to 82 tiles away
  shown += (want - shown) * 0.18;
  const r = Math.max(6, Math.min(46, d * 0.6)) * shown;
  if (r < 1) { U.uCut.value.w = 999; return; }
  U.uCut.value.set(focus.x, focus.z, r, y);
}

/** the height above which a point at (x, z) is cut away now, or Infinity */
export function cutAbove(x, z) {
  const c = U.uCut.value;
  if (c.w > 900 || Math.hypot(x - c.x, z - c.y) > c.z) return Infinity;
  return c.w;
}
