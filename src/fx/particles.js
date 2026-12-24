import * as THREE from 'three';
import { POOL, WATER_Y } from '../config.js';
import { canvasTexture } from '../core/bake.js';
import { rng } from '../core/random.js';
import { heightAt } from '../world/terrain.js';

// Tiles of the 4 x 2 atlas. Red is shading (dark to lit), alpha is cover.
const T = { puff: 0, puff2: 1, spray: 2, foam: 3, clod: 4, spark: 5, paper: 6, leaf: 7 };
const S = 256;

function drawTiles(g) {
  const r = rng(77); g.clearRect(0, 0, S * 4, S * 2); const tile = (i, fn) => { g.save(); g.beginPath(); g.rect((i % 4) * S, (i >> 2) * S, S, S); g.clip(); g.translate((i % 4) * S + S / 2, (i >> 2) * S + S / 2); fn(); g.restore(); };
  const blob = (x, y, d, a, c) => { const q = g.createRadialGradient(x, y, 0, x, y, d); q.addColorStop(0, `rgba(${c},${c},${c},${a})`); q.addColorStop(0.55, `rgba(${c},${c},${c},${a * 0.5})`); q.addColorStop(1, `rgba(${c},${c},${c},0)`); g.fillStyle = q; g.fillRect(x - d, y - d, d * 2, d * 2); };
  for (const [i, n, k] of [[T.puff, 70, 1], [T.puff2, 95, 0.8]]) tile(i, () => { for (let j = 0; j < n; j++) { const a = r() * 6.283, d = Math.sqrt(r()) * 74, x = Math.cos(a) * d, y = Math.sin(a) * d; blob(x, y, (22 + r() * 32) * k, 0.05 + r() * 0.13, Math.round(150 + 80 * (-y + x * 0.4) / 90 + r() * 25)); }
    g.globalCompositeOperation = 'destination-in'; const q = g.createRadialGradient(0, 0, 8, 0, 0, 122); q.addColorStop(0, 'rgba(0,0,0,1)'); q.addColorStop(0.45, 'rgba(0,0,0,.62)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(-S / 2, -S / 2, S, S); });
  tile(T.spray, () => { for (let j = 0; j < 26; j++) { const a = r() * 6.283, d = Math.sqrt(r()) * 60; blob(Math.cos(a) * d, Math.sin(a) * d, 30 + r() * 24, 0.13, 215); } for (let j = 0; j < 520; j++) { const a = r() * 6.283, d = Math.pow(r(), 0.7) * 118, s = 0.8 + r() * r() * 5.5 * (1 - d / 150); g.fillStyle = `rgba(255,255,255,${0.35 + r() * 0.6})`; g.beginPath(); g.ellipse(Math.cos(a) * d, Math.sin(a) * d, s, s * (0.7 + r() * 0.8), r() * 3, 0, 7); g.fill(); } });
  tile(T.foam, () => { for (let j = 0; j < 46; j++) { const a = r() * 6.283, d = Math.sqrt(r()) * 88; blob(Math.cos(a) * d, Math.sin(a) * d, 12 + r() * 26, 0.34, Math.round(205 + r() * 50)); } for (let j = 0; j < 160; j++) { const a = r() * 6.283, d = 60 + r() * 60; g.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.6})`; g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, 0.8 + r() * 3, 0, 7); g.fill(); } });
  tile(T.clod, () => { for (let j = 0; j < 7; j++) { const c = 110 + r() * 120; g.fillStyle = `rgb(${c},${c},${c})`; g.beginPath(); const cx = (r() - 0.5) * 60, cy = (r() - 0.5) * 60; for (let k = 0; k < 8; k++) { const a = (k / 8) * 6.283, d = 18 + r() * 34; g.lineTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d); } g.fill(); } });
  tile(T.spark, () => { const q = g.createLinearGradient(0, -110, 0, 110); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(0.5, 'rgba(255,255,255,1)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(-9, -110, 18, 220); });
  tile(T.paper, () => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-70, -92); g.lineTo(74, -84); g.lineTo(66, 90); g.lineTo(-78, 82); g.fill(); g.fillStyle = 'rgb(140,140,140)'; for (let k = 0; k < 9; k++) g.fillRect(-52, -60 + k * 15, 60 + r() * 44, 4); });
  tile(T.leaf, () => { g.fillStyle = 'rgb(210,210,210)'; g.beginPath(); g.moveTo(0, -112); g.quadraticCurveTo(62, -20, 0, 112); g.quadraticCurveTo(-62, -20, 0, -112); g.fill(); g.strokeStyle = 'rgb(130,130,130)'; g.lineWidth = 6; g.beginPath(); g.moveTo(0, -100); g.lineTo(0, 100); g.stroke(); });
}

// speed limits: g gravity, drag, grow m/s, floor: stays above the ground
const LOOK = {
  smoke: { tile: T.puff, c: [0.86, 0.87, 0.89], a: 0.34, life: [0.9, 1.9], size: [0.55, 0.95], grow: 1.9, g: -0.7, drag: 1.7 }, crash: { tile: T.puff2, c: [0.17, 0.17, 0.18], a: 0.62, life: [1.2, 2.4], size: [0.6, 1.0], grow: 1.5, g: -2.0, drag: 1.2 },
  sand: { tile: T.puff2, c: [0.84, 0.69, 0.48], a: 0.72, life: [0.7, 1.7], size: [0.5, 1.0], grow: 2.6, g: 2.2, drag: 1.5 }, grit: { tile: T.spray, c: [0.70, 0.57, 0.40], a: 0.9, life: [0.45, 0.95], size: [0.55, 1.1], grow: 1.0, g: 9, drag: 0.4 }, dust: { tile: T.puff2, c: [0.62, 0.53, 0.42], a: 0.42, life: [0.7, 1.6], size: [0.5, 0.9], grow: 1.9, g: 0.2, drag: 1.6 },
  spray: { tile: T.spray, c: [1.0, 1.04, 1.07], a: 0.95, life: [0.55, 1.15], size: [0.7, 1.3], grow: 2.3, g: 9.5, drag: 0.55 }, mist: { tile: T.foam, c: [0.95, 0.99, 1.02], a: 0.50, life: [0.8, 1.6], size: [0.9, 1.5], grow: 2.8, g: 4.0, drag: 1.4 },
  clod: { tile: T.clod, c: [0.20, 0.17, 0.08], a: 1, life: [0.7, 1.3], size: [0.10, 0.26], grow: 0, g: 12, drag: 0.2, spin: 9 }, grass: { tile: T.leaf, c: [0.16, 0.30, 0.05], a: 1, life: [0.7, 1.4], size: [0.10, 0.2], grow: 0, g: 9, drag: 0.8, spin: 12 },
  chip: { tile: T.clod, c: [0.72, 0.68, 0.60], a: 1, life: [0.6, 1.2], size: [0.09, 0.3], grow: 0, g: 12, drag: 0.1, spin: 10 }, wood: { tile: T.leaf, c: [0.62, 0.42, 0.22], a: 1, life: [0.7, 1.3], size: [0.14, 0.4], grow: 0, g: 11, drag: 0.3, spin: 12 }, glass: { tile: T.clod, c: [1.1, 1.5, 1.6], a: 0.85, life: [0.5, 1.0], size: [0.05, 0.13], grow: 0, g: 12, drag: 0.1, spin: 14 },
  spark: { tile: T.spark, c: [9, 4.6, 1.3], a: 1, life: [0.2, 0.55], size: [0.06, 0.12], grow: 0, g: 9, drag: 0.4, stretch: 1, glow: 1 }, paper: { tile: T.paper, c: [0.95, 0.94, 0.9], a: 1, life: [3, 6], size: [0.16, 0.26], grow: 0, g: 0.9, drag: 1.4, spin: 4, flutter: 1 }, leaf: { tile: T.leaf, c: [0.42, 0.44, 0.12], a: 1, life: [3, 7], size: [0.13, 0.28], grow: 0, g: 0.8, drag: 1.4, spin: 4, flutter: 1 },
};

/** 600 particles, one draw. Sorted by distance, lit like the scene, moved here so that they shift with the strip. */
export class ParticleSystem {
  constructor({ scene, sun }) {
    const n = POOL.particles; this.n = n; this.x = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.life = new Float32Array(n); this.age = new Float32Array(n).fill(9); this.size = new Float32Array(n); this.rot = new Float32Array(n); this.spin = new Float32Array(n); this.kind = new Array(n).fill(null); this.shade = new Float32Array(n); this.next = 0; this.order = Array.from({ length: n }, (_, i) => i); this.key = new Float32Array(n); this.alive = 0;
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.attributes.position = q.attributes.position; g.attributes.uv = q.attributes.uv; const at = (k) => new THREE.InstancedBufferAttribute(new Float32Array(n * k), k).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aP', at(4)); g.setAttribute('aC', at(4)); g.setAttribute('aR', at(4)); g.setAttribute('aV', at(3)); this.g = g;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, uniforms: { tMap: { value: canvasTexture(S * 4, S * 2, drawTiles, { srgb: false }) }, uSun: { value: sun }, uFog: { value: new THREE.Color(0xb9d7ea) } }, side: THREE.DoubleSide,
      vertexShader: /* glsl */`attribute vec4 aP, aC, aR; attribute vec3 aV; varying vec2 vUv; varying vec4 vC; varying float vGlow, vFog, vLit; uniform vec3 uSun;
        void main(){ vec4 c = viewMatrix * vec4(aP.xyz, 1.); vec2 q = position.xy; float s = sin(aR.x), k = cos(aR.x); vec2 r = vec2(k * q.x - s * q.y, s * q.x + k * q.y); if (aR.z > .5) { vec3 d = mat3(viewMatrix) * aV; vec2 u = normalize(d.xy + 1e-4); r = vec2(u.y, -u.x) * q.x + u * q.y * (1. + length(aV) * 1.4); } else r.x *= 1. - .85 * aR.w * abs(sin(aR.x * 1.7)); c.xy += r * aP.w; gl_Position = projectionMatrix * c; vUv = (vec2(mod(aR.y, 4.), 1. - floor(aR.y / 4.)) + uv * .984 + .008) / vec2(4., 2.); vC = aC; vC.a *= smoothstep(.6, 2.2, -c.z); vGlow = aR.z; vFog = 1. - exp(-pow(-c.z * .00115, 2.)); vLit = r.y; }`,
      fragmentShader: /* glsl */`varying vec2 vUv; varying vec4 vC; varying float vGlow, vFog, vLit; uniform sampler2D tMap; uniform vec3 uFog; void main(){ vec4 t = texture2D(tMap, vUv); float a = t.a * vC.a; if (a < .004) discard; vec3 light = vGlow > .5 ? vec3(1.) : mix(vec3(.62, .74, .90), vec3(1.72, 1.62, 1.46), clamp(t.r * 1.05 + vLit * .25, 0., 1.)); vec3 c = mix(vC.rgb * light, uFog, vFog); gl_FragColor = vec4(c * a, a * (vGlow > .5 ? .2 : 1.)); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 30; this.mesh.name = 'particles'; scene.add(this.mesh);
  }

  /** One particle. `v` in m/s; spread adds a random part to both. */
  emit(kind, x, y, z, vx, vy, vz, spread = 0, k = 1) {
    const l = LOOK[kind], i = this.next; let j = i; for (let t = 0; t < 12; t++) { j = (i + t) % this.n; if (this.age[j] >= this.life[j]) break; } this.next = (j + 1) % this.n; const q = j * 3, r = Math.random; this.x[q] = x + (r() - 0.5) * 0.3 * spread * 0.4; this.x[q + 1] = y; this.x[q + 2] = z + (r() - 0.5) * 0.3 * spread * 0.4; this.v[q] = vx + (r() - 0.5) * spread; this.v[q + 1] = vy + (r() - 0.35) * spread * 0.7; this.v[q + 2] = vz + (r() - 0.5) * spread;
    this.kind[j] = l; this.age[j] = 0; this.life[j] = l.life[0] + r() * (l.life[1] - l.life[0]); this.size[j] = (l.size[0] + r() * (l.size[1] - l.size[0])) * k; this.rot[j] = r() * 6.28; this.spin[j] = (r() - 0.5) * 2 * (l.spin ?? 0.9); this.shade[j] = 0.82 + r() * 0.36;
  }
  burst(kind, n, p, v, spread, k = 1) { for (let i = 0; i < n; i++) this.emit(kind, p.x, p.y, p.z, v.x, v.y, v.z, spread, k); }

  update(dt, eye) {
    const { x, v, age, life, key, order, g } = this, P = g.attributes.aP.array, C = g.attributes.aC.array, R = g.attributes.aR.array, V = g.attributes.aV.array; let alive = 0;
    for (let i = 0; i < this.n; i++) {
      if (age[i] >= life[i]) { key[i] = -1; continue; } age[i] += dt; const l = this.kind[i], q = i * 3, d = Math.exp(-l.drag * dt); v[q] *= d; v[q + 1] = v[q + 1] * d - l.g * dt; v[q + 2] *= d; if (l.flutter) { v[q] += Math.sin(age[i] * 3 + i) * dt * 2.4 - dt * 0.7; v[q + 1] += Math.cos(age[i] * 4.3 + i) * dt * 1.6; } x[q] += v[q] * dt; x[q + 1] += v[q + 1] * dt; x[q + 2] += v[q + 2] * dt; this.rot[i] += this.spin[i] * dt;
      const floor = Math.max(heightAt(x[q], x[q + 2]), x[q] > 112 ? WATER_Y : -9) + 0.05; if (x[q + 1] < floor) { x[q + 1] = floor; if (l.g > 6) { v[q] *= 0.6; v[q + 2] *= 0.6; v[q + 1] = Math.abs(v[q + 1]) * 0.2; } else v[q + 1] = 0; } key[i] = (x[q] - eye.x) ** 2 + (x[q + 1] - eye.y) ** 2 + (x[q + 2] - eye.z) ** 2; alive++;
    }
    order.sort((a, b) => key[b] - key[a]); // far first; dead ones (-1) end up last
    for (let k = 0; k < alive; k++) { const i = order[k], q = i * 3, l = this.kind[i], t = Math.min(1, age[i] / life[i]), a = l.a * Math.min(1, t * 9) * (l.grow ? (1 - t) ** 1.3 : Math.min(1, (1 - t) * 5)), e = k * 4; P[e] = x[q]; P[e + 1] = x[q + 1]; P[e + 2] = x[q + 2]; P[e + 3] = this.size[i] + l.grow * age[i] * (1 - t * 0.35); const s = this.shade[i]; C[e] = l.c[0] * s; C[e + 1] = l.c[1] * s; C[e + 2] = l.c[2] * s; C[e + 3] = a; R[e] = this.rot[i]; R[e + 1] = l.tile; R[e + 2] = l.stretch ?? 0; R[e + 3] = l.spin ? 1 : 0; V[k * 3] = v[q]; V[k * 3 + 1] = v[q + 1]; V[k * 3 + 2] = v[q + 2]; }
    g.instanceCount = alive; this.alive = alive; for (const n of ['aP', 'aC', 'aR', 'aV']) { const b = g.attributes[n]; b.clearUpdateRanges(); b.addUpdateRange(0, alive * b.itemSize); b.needsUpdate = alive > 0; }
  }
  moveZ(d) { for (let i = 0; i < this.n; i++) this.x[i * 3 + 2] += d; }
}

/** Marks behind the wheels: rubber on asphalt, ruts in sand and grass, foam on water. One ring buffer, one draw. */
export class Tracks {
  constructor({ scene, size = 900 }) {
    this.size = size; this.next = 0; this.last = []; const g = new THREE.BufferGeometry(), at = (k) => new THREE.BufferAttribute(new Float32Array(size * 4 * k), k).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', at(3)); g.setAttribute('aT', at(4)); const idx = new Uint32Array(size * 6); for (let i = 0; i < size; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6); g.setIndex(new THREE.BufferAttribute(idx, 1)); this.g = g;
    this.time = { value: 0 }; const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, side: THREE.DoubleSide, uniforms: { uTime: this.time }, vertexShader: 'attribute vec4 aT; varying vec4 vT; varying vec3 vP; void main(){ vT = aT; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec4 vT; varying vec3 vP; uniform float uTime; float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); } void main(){ float age = uTime - vT.w, e = 1. - abs(vT.x), side = smoothstep(0., .22, e); float a; vec3 c; if (vT.y < .5) { c = vec3(.012); a = .72 * vT.z * side * (.75 + .25 * n(vP.xz * 14.)) * smoothstep(26., 14., age); } else if (vT.y < 1.5) { float tread = .5 + .5 * sin(vP.z * 34. + vT.x * 5.); c = mix(vec3(.23, .17, .11), vec3(.42, .34, .24), tread * .6); a = .62 * vT.z * side * smoothstep(40., 22., age); } else { vec2 q = vP.xz * 2.6; q += vec2(n(q * 1.7 + 4.), n(q * 1.7 - 9.)) * 1.4; float f = n(q * 1.5) * .45 + n(q * 3.7 + uTime * .25) * .33 + n(q * 9.1 - uTime * .2) * .22; c = vec3(1.35, 1.42, 1.45); a = vT.z * side * smoothstep(.30 + age * .11, .62 + age * .13, f) * .85; } if (a < .01) discard; gl_FragColor = vec4(c, a); }' });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 21; this.mesh.name = 'tracks'; scene.add(this.mesh);
  }
  /** Adds the next piece of line `id`; amount 0 lifts the pen. */
  mark(id, x, y, z, half, kind, amount) {
    const l = this.last[id]; if (amount < 0.05) { this.last[id] = null; return; } if (l && Math.hypot(x - l.x, z - l.z) < 0.42) return; const dx = l ? x - l.x : 0, dz = l ? z - l.z : 0, d = Math.hypot(dx, dz) || 1, now = { x, y, z, a: amount, kind, lx: x - (dz / d) * half, lz: z + (dx / d) * half, rx: x + (dz / d) * half, rz: z - (dx / d) * half };
    if (l && d < 5 && l.kind === kind) { const f = l.lx === undefined || l.fresh ? { lx: l.x - (dz / d) * half, lz: l.z + (dx / d) * half, rx: l.x + (dz / d) * half, rz: l.z - (dx / d) * half } : l; const i = this.next, P = this.g.attributes.position, A = this.g.attributes.aT; this.next = (i + 1) % this.size; P.array.set([f.lx, l.y, f.lz, f.rx, l.y, f.rz, now.lx, y, now.lz, now.rx, y, now.rz], i * 12); const t = this.time.value; A.array.set([-1, kind, l.a, t, 1, kind, l.a, t, -1, kind, amount, t, 1, kind, amount, t], i * 16); P.addUpdateRange(i * 12, 12); A.addUpdateRange(i * 16, 16); this.touched = true; } else now.fresh = true; this.last[id] = now;
  }
  flush(time) { this.time.value = time; if (this.touched) { this.g.attributes.position.needsUpdate = this.g.attributes.aT.needsUpdate = true; this.touched = false; } }
  after() { this.g.attributes.position.clearUpdateRanges(); this.g.attributes.aT.clearUpdateRanges(); }
  moveZ(d) { const P = this.g.attributes.position; for (let i = 2; i < P.array.length; i += 3) P.array[i] += d; P.clearUpdateRanges(); P.needsUpdate = true; this.last = []; }
}

