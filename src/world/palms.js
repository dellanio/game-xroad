import * as THREE from 'three';
import { canvasTexture } from '../core/bake.js';
import { rng } from '../core/random.js';
import { NEAR_FADE } from '../core/geo.js';

// Coconut palms: a curved ringed trunk and drooping fronds. The leaflets are cut out of a drawn texture.

function drawFrond(g, w, h) {
  g.clearRect(0, 0, w, h); const r = rng(7), mid = h / 2;
  for (let side = -1; side <= 1; side += 2) for (let i = 0; i < 74; i++) {
    const t = (i + 0.5) / 74, x = 14 + t * (w - 60), len = (h * 0.49) * Math.sin(Math.min(1, t * 4 + 0.32) * Math.PI / 2) * (1 - Math.max(0, t - 0.55) * 1.35) * (0.86 + 0.2 * r()), lean = 34 + t * 46 + r() * 12, wide = 4.6 - t * 1.6;
    const ex = x + lean, ey = mid + side * len, l = 26 + r() * 20, hue = 82 + r() * 16; const grad = g.createLinearGradient(x, mid, ex, ey); grad.addColorStop(0, `hsl(${hue},48%,${l - 8}%)`); grad.addColorStop(0.7, `hsl(${hue - 6},52%,${l + 4}%)`); grad.addColorStop(1, `hsl(${hue - 28},50%,${l + 12}%)`);
    g.fillStyle = grad; g.beginPath(); g.moveTo(x - wide, mid); g.quadraticCurveTo(x + lean * 0.35 - wide, mid + side * len * 0.6, ex, ey); g.quadraticCurveTo(x + lean * 0.35 + wide * 1.7, mid + side * len * 0.55, x + wide, mid); g.fill();
  }
  const s = g.createLinearGradient(0, 0, w, 0); s.addColorStop(0, '#9a8f4a'); s.addColorStop(1, '#6f8a3c'); g.strokeStyle = s; g.lineCap = 'round'; g.lineWidth = 9; g.beginPath(); g.moveTo(0, mid); g.lineTo(w * 0.5, mid); g.stroke(); g.lineWidth = 5; g.beginPath(); g.moveTo(w * 0.4, mid); g.lineTo(w - 30, mid); g.stroke();
}

function buffers() { return { p: [], n: [], u: [], c: [], i: [] }; }
function finish(b, sway) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3)); g.setAttribute('aSway', new THREE.Float32BufferAttribute(sway, 1)); g.setIndex(b.i); g.computeBoundingSphere(); return g;
}

export function palmGeometry(seed, height, lean, fronds) {
  const r = rng(seed), T = buffers(), tSway = [], F = buffers(), fSway = [];
  const spine = (t) => new THREE.Vector3(lean * (t * t * 0.8 + 0.2 * t), t * height, lean * 0.25 * Math.sin(t * 2.4));
  const rows = 14, seg = 9;
  for (let k = 0; k <= rows; k++) { const t = k / rows, c = spine(t), R = 0.125 + 0.12 * Math.exp(-t * 9) - 0.035 * t + 0.035 * Math.max(0, (t - 0.94) / 0.06);
    for (let j = 0; j <= seg; j++) { const a = (j / seg) * Math.PI * 2; T.p.push(c.x + Math.cos(a) * R, c.y - (k ? 0 : 0.3), c.z + Math.sin(a) * R); T.n.push(Math.cos(a), 0.05, Math.sin(a)); T.u.push(j / seg * 2, t * height * 0.55); const s = 0.8 + 0.2 * t; T.c.push(s, s, s); tSway.push(t * t); } }
  for (let k = 0; k < rows; k++) for (let j = 0; j < seg; j++) { const a = k * (seg + 1) + j; T.i.push(a, a + seg + 1, a + 1, a + 1, a + seg + 1, a + seg + 2); }
  const top = spine(1), up = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), D = new THREE.Vector3(), S = new THREE.Vector3(), N = new THREE.Vector3();
  for (let f = 0; f < fronds; f++) {
    // young leaves point up in the middle, old ones hang and turn yellow
    const age = f / (fronds - 1), yaw = f * 2.39996 + r() * 0.4, len = (3.7 + 0.9 * Math.sin(age * 3.1)) * (0.9 + 0.25 * r()), pitch0 = 1.18 - age * 1.42 + (r() - 0.5) * 0.2, bend = 1.35 + 0.75 * age + r() * 0.4, wide = 0.66 + r() * 0.12, n = 8, base = F.p.length / 3, roll = (r() - 0.5) * 0.9;
    P.copy(top); P.y += 0.05; const col = new THREE.Color().setHSL(0.235 - age * 0.05 - r() * 0.02, 0.42 + 0.1 * r(), age > 0.9 ? 0.52 : 0.60 + 0.16 * r());
    for (let k = 0; k <= n; k++) { const t = k / n, pitch = pitch0 - bend * t * t * 0.9 - bend * 0.25 * t; D.set(Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch)); if (k) P.addScaledVector(D, len / n);
      S.crossVectors(D, up).normalize(); S.applyAxisAngle(D, roll * t); N.crossVectors(S, D).normalize(); const w = wide * (0.55 + 0.45 * Math.sin(Math.min(1, t * 1.6 + 0.2) * 1.57)), fold = 0.42 + 0.5 * age;
      for (let e = -1; e <= 1; e++) { F.p.push(P.x + S.x * w * e - Math.abs(e) * N.x * w * fold, P.y + S.y * w * e - Math.abs(e) * N.y * w * fold, P.z + S.z * w * e - Math.abs(e) * N.z * w * fold);
        // normals of a round crown: soft light across the leaves
        const nx = N.x * 0.55 + (P.x - top.x) * 0.16 + S.x * e * 0.35, ny = N.y * 0.55 + 0.45, nz = N.z * 0.55 + (P.z - top.z) * 0.16 + S.z * e * 0.35, l = Math.hypot(nx, ny, nz); F.n.push(nx / l, ny / l, nz / l); F.u.push(t, 0.5 + e * 0.5); const s = 0.55 + 0.5 * t; F.c.push(col.r * s, col.g * s, col.b * s); fSway.push(1 + t * 1.7); } }
    for (let k = 0; k < n; k++) for (let e = 0; e < 2; e++) { const a = base + k * 3 + e; F.i.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); }
  }
  // coconuts, as a few brown triangles at the crown
  for (let k = 0; k < 6; k++) { const a = k * 1.05 + r(), g = new THREE.IcosahedronGeometry(0.13, 1), q = g.attributes.position, b = F.p.length / 3; for (let i = 0; i < q.count; i++) { F.p.push(top.x + Math.cos(a) * 0.26 + q.getX(i), top.y - 0.12 + q.getY(i), top.z + Math.sin(a) * 0.26 + q.getZ(i)); F.n.push(q.getX(i) / 0.13, q.getY(i) / 0.13, q.getZ(i) / 0.13); F.u.push(0.2, 0.5); F.c.push(0.55, 0.42, 0.16); fSway.push(1); F.i.push(b + i); } }
  return { trunk: finish(T, tSway), crown: finish(F, fSway) };
}

const SWAY = `{ vec3 o = vec3(0.);
  #ifdef USE_INSTANCING
    o = instanceMatrix[3].xyz;
  #endif
  float g = .55 + .45 * sin(uTime * .37 + o.z * .021), a = sin(uTime * 1.25 + o.x * .31 + o.z * .23) * .09 + .05; float s = aSway; transformed.x -= min(s, 1.) * a * g * 1.4; if (s > 1.) { float t = (s - 1.) / 1.7; transformed.y += t * t * .16 * sin(uTime * 2.6 + position.x * 1.3 + position.z * 1.7 + o.z) * g; transformed.x -= t * .22 * g * (1. + .4 * sin(uTime * 3.4 + position.z * 2. + o.x)); } }`;
const swayInto = (s, time) => { s.uniforms.uTime = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSway; uniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>\n${SWAY}`); };

export function palmMaterials({ time, renderer }) {
  const an = renderer.capabilities.getMaxAnisotropy();
  const frond = canvasTexture(1024, 256, drawFrond, { anisotropy: an });
  const bark = canvasTexture(128, 256, (g, w, h) => { const r = rng(3); g.fillStyle = '#a79c8c'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 16) { g.fillStyle = `rgba(82,68,52,${0.18 + r() * 0.22})`; g.fillRect(0, y, w, 2 + r() * 3); g.fillStyle = `rgba(235,220,200,${0.12 + r() * 0.2})`; g.fillRect(0, y + 5, w, 4); } for (let i = 0; i < 700; i++) { g.fillStyle = r() < 0.5 ? 'rgba(60,45,32,.22)' : 'rgba(225,210,190,.2)'; g.fillRect(r() * w, r() * h, 1 + r() * 2, 4 + r() * 14); } }, { repeat: true });
  const trunk = new THREE.MeshStandardMaterial({ map: bark, vertexColors: true, roughness: 0.92 }); trunk.onBeforeCompile = (s) => { swayInto(s, time); s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `${NEAR_FADE}\n#include <map_fragment>`); };
  const crown = new THREE.MeshStandardMaterial({ map: frond, vertexColors: true, roughness: 0.52, side: THREE.DoubleSide, alphaTest: 0.42, alphaToCoverage: true });
  crown.onBeforeCompile = (s) => {
    swayInto(s, time);
    // light through the leaves, and mipmaps that keep their coverage
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `${NEAR_FADE} vec4 tx = texture2D(map, vMapUv); vec2 px = fwidth(vMapUv * vec2(1024., 256.)); tx.a *= 1. + .32 * clamp(log2(max(px.x, px.y)), 0., 4.); diffuseColor *= tx; diffuseColor.rgb *= vec3(.80, .80, .84);`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
      .replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * vec3(.95, 1.05, .35) * .26;\n#include <opaque_fragment>');
  };
  const depth = new THREE.MeshDepthMaterial({ map: frond, alphaTest: 0.35, side: THREE.DoubleSide }); depth.onBeforeCompile = (s) => swayInto(s, time);
  return { trunk, crown, depth };
}
