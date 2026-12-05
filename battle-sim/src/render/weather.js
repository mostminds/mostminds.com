// Rain and snow: one Points cloud of a few thousand drops in a box that rides with the camera's focus. Every drop
// is moved in the vertex shader (falling, drifting with the wind, wrapping round the box), so a frame costs only
// a few uniforms. Rain is drawn as thin slanted streaks, snow as soft flakes that wander as they fall.
import * as THREE from 'three';

const VS = `
attribute vec3 seed;
uniform float uTime; uniform float uScale; uniform vec3 uFocus; uniform float uSnow; uniform vec3 uBox;
varying float vA;
void main() {
  float speed = mix(18.0 + seed.z * 8.0, 1.1 + seed.z * 0.8, uSnow);
  float y = mod(seed.y * uBox.y - uTime * speed, uBox.y);
  float drift = uTime * mix(2.5, 0.6, uSnow);
  vec3 p = vec3(seed.x * uBox.x, y, fract(seed.z * 7.13 + seed.x * 3.1) * uBox.z);
  p.x += drift + (uBox.y - y) * mix(0.12, 0.0, uSnow);
  if (uSnow > 0.5) { p.x += sin(uTime * 0.9 + seed.x * 40.0) * 0.6; p.z += cos(uTime * 0.7 + seed.z * 30.0) * 0.6; }
  // wrap round the focus, so the box never runs out
  p.x = mod(p.x - uFocus.x + uBox.x * 0.5, uBox.x) + uFocus.x - uBox.x * 0.5;
  p.z = mod(p.z - uFocus.z + uBox.z * 0.5, uBox.z) + uFocus.z - uBox.z * 0.5;
  p.y += uFocus.y - 2.0;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = mix(0.42, 0.12 + seed.z * 0.1, uSnow) * uScale / max(0.5, -mv.z);
  vA = smoothstep(0.0, 1.5, y) * smoothstep(uBox.y, uBox.y - 3.0, y);
}`;
const FS = `
uniform float uSnow;
varying float vA;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float a;
  if (uSnow > 0.5) { a = 1.0 - smoothstep(0.2, 0.5, length(d)); gl_FragColor = vec4(0.97, 0.98, 1.0, a * 0.9 * vA); }
  else { float x = d.x + d.y * 0.18; a = (1.0 - smoothstep(0.02, 0.06, abs(x))) * (1.0 - smoothstep(0.3, 0.5, abs(d.y))); gl_FragColor = vec4(0.75, 0.82, 0.9, a * 0.55 * vA); }
  if (gl_FragColor.a < 0.01) discard;
}`;

/** kind: 'rain' | 'snow'. Returns { obj, update(t, focus, height), dispose() } */
export function makeWeather(kind, count = 4000) {
  const n = kind === 'snow' ? Math.round(count * 0.7) : count;
  const pos = new Float32Array(n * 3), seed = new Float32Array(n * 3);
  let h = 987654321;
  const rnd = () => { h = (Math.imul(h, 1664525) + 1013904223) | 0; return (h >>> 0) / 4294967296; };
  for (let i = 0; i < n * 3; i++) seed[i] = rnd();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('seed', new THREE.BufferAttribute(seed, 3));
  const U = { uTime: { value: 0 }, uScale: { value: 600 }, uFocus: { value: new THREE.Vector3() }, uSnow: { value: kind === 'snow' ? 1 : 0 }, uBox: { value: new THREE.Vector3(46, 18, 46) } };
  const mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: U, transparent: true, depthWrite: false });
  const obj = new THREE.Points(g, mat);
  obj.frustumCulled = false; obj.renderOrder = 6;
  return {
    obj, kind,
    update(t, focus, height, camDist) {
      U.uTime.value = t; U.uFocus.value.copy(focus); if (height) U.uScale.value = height;
      const s = Math.max(30, Math.min(110, (camDist || 30) * 1.4)); U.uBox.value.set(s, Math.max(14, s * 0.4), s); // the cloud grows with the view
    },
    dispose() { g.dispose(); mat.dispose(); },
  };
}

/** the weather a battle has when left to choose: snow in the north, rain often in wet lands and sometimes elsewhere */
export function autoWeather(b) {
  if (b.gothic || b.mode === 'naval') return 'clear';
  const r = (((b.seed | 0) * 2654435761) >>> 0) / 4294967296;
  const biome = b.biome || 'temperate';
  if (biome === 'snow') return r < 0.75 ? 'snow' : 'clear';
  if (biome === 'swamp' || biome === 'jungle') return r < 0.5 ? 'rain' : 'clear';
  if (biome === 'temperate') return r < 0.25 ? 'rain' : 'clear';
  return 'clear';
}
