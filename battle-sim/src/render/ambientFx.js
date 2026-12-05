// Standing effects for props that steam, bubble, spray or mist (structures.js `fx`): one Points cloud for the whole
// map, moved entirely in the vertex shader, so it costs nothing per frame but a uniform.
//   steam    grey curls rising and widening          bubbles  bright beads rising through water and popping
//   spray    droplets thrown up and falling back     mist     a low drift of white round falling water
import * as THREE from 'three';

const VS = `
attribute vec3 seed; attribute float kind;
uniform float uTime; uniform float uScale;
varying float vA; varying vec3 vC;
void main() {
  float t = fract(uTime * seed.y + seed.x);
  vec3 p = position; float size = 1.0; float a = sin(3.14159 * t);
  float w = seed.x * 39.7 + uTime * 0.6;
  if (kind < 0.5) {            // steam
    p.y += t * (1.6 + seed.z * 1.6); p.x += sin(w + t * 4.0) * (0.12 + t * 0.45); p.z += cos(w * 1.3 + t * 3.0) * (0.12 + t * 0.45);
    size = 0.35 + t * 1.15; a *= 0.34; vC = vec3(0.72, 0.76, 0.84);
  } else if (kind < 1.5) {     // bubbles
    p.y += t * (0.25 + seed.z * 0.5); p.x += sin(w * 2.0 + t * 9.0) * 0.05; p.z += cos(w * 2.0 + t * 7.0) * 0.05;
    size = 0.10 + seed.z * 0.10; a = t > 0.92 ? 0.0 : 0.85; vC = vec3(0.75, 0.97, 1.0);
  } else if (kind < 2.5) {     // spray
    float u = t * 2.0 - 1.0; p.y += (1.0 - u * u) * (0.5 + seed.z * 0.9); p.x += sin(seed.x * 61.0) * t * 0.8; p.z += cos(seed.x * 61.0) * t * 0.8;
    size = 0.07 + seed.z * 0.06; a = 0.8; vC = vec3(0.80, 0.95, 1.0);
  } else if (kind > 3.5) {     // chimney: woodsmoke climbing slowly, leaning downwind and spreading
    p.y += t * (2.6 + seed.z * 1.4); p.x += t * t * 1.4 + sin(w + t * 3.0) * 0.12 * t; p.z += cos(w * 1.3) * 0.1 * t + t * 0.3;
    size = 0.3 + t * 1.6; a *= 0.42; vC = mix(vec3(0.42, 0.40, 0.38), vec3(0.78, 0.78, 0.8), t);
  } else {                     // mist
    p.y += t * 0.5; p.x += sin(w) * (0.3 + t * 0.6); p.z += cos(w * 1.7) * (0.3 + t * 0.6);
    size = 0.4 + t * 0.7; a *= 0.3; vC = vec3(0.86, 0.95, 1.0);
  }
  vA = a;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = size * uScale / max(0.1, -mv.z);
}`;
const FS = `
varying float vA; varying vec3 vC;
void main() {
  vec2 d = gl_PointCoord - 0.5; float r = length(d) * 2.0;
  if (r > 1.0) discard;
  gl_FragColor = vec4(vC, vA * (1.0 - r * r));
}`;
const KIND = { steam: 0, bubbles: 1, spray: 2, mist: 3, chimney: 4 };
const COUNT = { steam: 9, bubbles: 10, spray: 14, mist: 8, chimney: 10 };

/** spots: [{ kind, x, y, z, r }] in world units. Returns null when there is nothing to draw. */
export function makeAmbientFx(spots, budget = 9000) {
  const list = spots.filter((s) => KIND[s.kind] !== undefined);
  if (!list.length) return null;
  const want = list.reduce((n, s) => n + COUNT[s.kind], 0), thin = Math.min(1, budget / want);
  const pos = [], seed = [], kind = [];
  let h = 1234567;
  const rnd = () => { h = (Math.imul(h, 1664525) + 1013904223) | 0; return (h >>> 0) / 4294967296; };
  for (const s of list) {
    const n = Math.max(2, Math.round(COUNT[s.kind] * thin));
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * (s.r ?? 0.3);
      pos.push(s.x + Math.cos(a) * rr, s.y, s.z + Math.sin(a) * rr);
      seed.push(rnd(), s.kind === 'steam' || s.kind === 'mist' ? 0.16 + rnd() * 0.14 : s.kind === 'chimney' ? 0.08 + rnd() * 0.14 : 0.45 + rnd() * 0.5, rnd());
      kind.push(KIND[s.kind]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 3));
  g.setAttribute('kind', new THREE.Float32BufferAttribute(kind, 1));
  const mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { uTime: { value: 0 }, uScale: { value: 600 } }, transparent: true, depthWrite: false });
  const obj = new THREE.Points(g, mat);
  obj.frustumCulled = false; obj.renderOrder = 5;
  return { obj, update(t, height) { mat.uniforms.uTime.value = t; if (height) mat.uniforms.uScale.value = height; } };
}
