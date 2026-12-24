import * as THREE from 'three';
import { CURB, WATER_Y, clamp, damp, loopDelta } from '../config.js';
import { NEAR_FADE, Shape } from '../core/geo.js';
import { heightAt, promenadeX } from '../world/terrain.js';

// People of the town: two bodies (two draws), limbs moved in the vertex shader. Bones: 0 trunk, 1 head, 2/3 left arm, 4/5 right arm, 6/7 left leg, 8/9 right leg.
const SKIN = 0, TOP = 1, LOW = 2, HAIR = 3, SHOE = 4;

function personGeometry(woman) {
  const s = new Shape(), part = (zone, bone) => { s.color = [zone, bone, 0]; s.mat = [0, 0, 0, 0]; }, limb = (zone, bone, a, b, r0, r1) => { part(zone, bone); const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), l = A.distanceTo(B), g = new THREE.CylinderGeometry(r1, r0, l, 7, 1, false); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize())); g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); s.add(g); };
  const w = woman ? 0.92 : 1; const trunk = (zone, pts) => { part(zone, 0); s.add(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 10).scale(1, 1, 0.62)); };
  if (woman) { trunk(LOW, [[0, 0.80], [0.165, 0.82], [0.185, 0.92], [0.15, 1.02]]); trunk(TOP, [[0.148, 1.02], [0.125, 1.12], [0.16, 1.28], [0.15, 1.38], [0.06, 1.46], [0, 1.47]]); part(LOW, 0); s.add(new THREE.CylinderGeometry(0.15, 0.24, 0.30, 10, 1, true).scale(1, 1, 0.75), 0, 0.84, 0); }
  else { trunk(LOW, [[0, 0.80], [0.165, 0.82], [0.17, 0.92], [0.16, 1.0]]); trunk(TOP, [[0.17, 0.96], [0.165, 1.08], [0.205, 1.30], [0.19, 1.40], [0.07, 1.48], [0, 1.49]]); }
  part(SKIN, 1); s.cyl(0.05, 0.048, 0.1, 0, 1.51, 0, 7); s.add(new THREE.SphereGeometry(0.105, 10, 8).scale(0.92, 1.15, 1), 0, 1.64, -0.005); s.box(0.022, 0.035, 0.03, 0, 1.625, -0.11); part(HAIR, 1);
  if (woman) { s.add(new THREE.SphereGeometry(0.118, 10, 8, 0, 6.3, 0, 1.75).scale(0.95, 1.12, 1), 0, 1.655, 0.018); s.add(new THREE.CapsuleGeometry(0.07, 0.16, 3, 7).scale(1.2, 1, 0.6), 0, 1.53, 0.085); } else s.add(new THREE.SphereGeometry(0.118, 12, 8, 0, 6.3, 0, 1.62).scale(0.95, 1.12, 1.02).rotateX(0.52), 0, 1.65, 0.014);
  part(SHOE, 1); s.box(0.17, 0.035, 0.02, 0, 1.655, -0.103); // sunglasses
  for (const [k, u] of [[-1, 2], [1, 4]]) { part(TOP, u); s.ball(0.066 * w, k * 0.18 * w, 1.395, 0, 8, 6); limb(TOP, u, [k * 0.18 * w, 1.40, 0], [k * 0.215 * w, 1.24, 0], 0.056 * w, 0.050 * w); limb(SKIN, u, [k * 0.21 * w, 1.27, 0], [k * 0.235 * w, 1.12, 0], 0.040 * w, 0.036 * w); limb(SKIN, u + 1, [k * 0.235 * w, 1.13, 0], [k * 0.245 * w, 0.88, -0.02], 0.036 * w, 0.028 * w); part(SKIN, u + 1); s.ball(0.042, k * 0.247 * w, 0.84, -0.025, 6, 5, 1.3); }
  for (const [k, u] of [[-1, 6], [1, 8]]) { limb(LOW, u, [k * 0.09, 0.88, 0], [k * 0.095, 0.60, 0], 0.088, 0.075 * (woman ? 0.9 : 1.05)); limb(SKIN, u, [k * 0.095, 0.62, 0], [k * 0.097, 0.47, 0], 0.062, 0.050); limb(SKIN, u + 1, [k * 0.097, 0.48, 0], [k * 0.10, 0.08, 0.01], 0.050, 0.034); part(SHOE, u + 1); s.slab(0.09, 0.07, 0.25, 0.025, k * 0.10, 0.04, -0.04); }
  const g = s.build(), c = g.attributes.color, a = new Float32Array(c.count * 2); for (let i = 0; i < c.count; i++) { a[i * 2] = c.getX(i); a[i * 2 + 1] = c.getY(i); } g.setAttribute('aPart', new THREE.BufferAttribute(a, 2)); g.deleteAttribute('color'); g.deleteAttribute('aMat'); g.deleteAttribute('uv'); return g;
}
// iMove: x phase, y stride 0..1, z arms up 0..1, w sitting 0..1
const BONES = /* glsl */`attribute vec2 aPart; attribute vec4 iMove; attribute vec3 iTop, iLow, iSkin;
  mat2 turn(float a){ float s = sin(a), c = cos(a); return mat2(c, s, -s, c); }
  void bone(inout vec3 p, inout vec3 q){ float b = aPart.y, side = (b < 4. && b > 1.5) || (b > 5.5 && b < 8.) ? -1. : 1., ph = iMove.x + (side < 0. ? 3.14159 : 0.), st = iMove.y, sit = iMove.w, up = iMove.z; mat2 m;
    if (b > 5.5) { bool low = b == 7. || b == 9.; if (low) { m = turn(-(max(0., sin(ph + 1.9)) * 1.25 * st + .06 + .25 * sit)); p.yz = m * (p.yz - vec2(.475, 0.)) + vec2(.475, 0.); q.yz = m * q.yz; } m = turn(sin(ph) * .62 * st + 1.45 * sit); p.yz = m * (p.yz - vec2(.88, 0.)) + vec2(.88, 0.); q.yz = m * q.yz; }
    else if (b > 1.5) { bool low = b == 3. || b == 5.; if (low) { m = turn(.22 + .75 * st + .35 * up + .5 * sit); p.yz = m * (p.yz - vec2(1.125, 0.)) + vec2(1.125, 0.); q.yz = m * q.yz; } m = turn(-sin(ph) * .6 * st * (1. - up) + up * (2.75 + .25 * sin(iMove.x * 1.3 + side)) + sit * 2.4); p.yz = m * (p.yz - vec2(1.40, 0.)) + vec2(1.40, 0.); q.yz = m * q.yz; m = turn(side * (.06 + up * -.35 + sit * .3)); p.xy = m * (p.xy - vec2(side * .19, 1.40)) + vec2(side * .19, 1.40); q.xy = m * q.xy; }
    if (b < 5.5) { m = turn(.10 * st - .82 * sit); m = mat2(m[0][0], -m[0][1], -m[1][0], m[1][1]); p.yz = m * (p.yz - vec2(.88, 0.)) + vec2(.88, 0.); q.yz = m * q.yz; }
    p.y += abs(sin(ph)) * .035 * st; }`;

const SKINS = ['#f0c6a2', '#dca57d', '#c68a5f', '#a56c45', '#7d4c2e', '#5a3522'], HAIRS = ['#1c1512', '#3a2417', '#6b4426', '#b98a4a', '#d9b46c', '#2a2a2c'], TOPS = ['#ffffff', '#f7d046', '#ef4f45', '#1fa6a0', '#ff8fb4', '#3f7fd1', '#ff9a3d', '#8bd17c', '#b79af0', '#f4efe2'], LOWS = ['#2f4a6d', '#f2ece0', '#e6574a', '#23a394', '#2b2f33', '#f4c542', '#5f9bd8', '#c98f5a'];
const N = 150, REACH = 165, _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _c = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0), _ax = new THREE.Vector3();

export class PedestrianAI {
  constructor({ scene, field, events, random }) {
    this.field = field; this.events = events; this.r = random; this.people = []; this.meshes = []; this.onCrosswalk = new Map(); this.tick = 0; this.clock = 0;
    for (const woman of [false, true]) {
      const g = personGeometry(woman), n = N / 2, at = (k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; }; g.setAttribute('iMove', at(4)); g.setAttribute('iTop', at(3)); g.setAttribute('iLow', at(3)); g.setAttribute('iSkin', at(3)); g.setAttribute('iHair', at(3));
      const m = new THREE.MeshStandardMaterial({ roughness: 0.8 }); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${BONES} attribute vec3 iHair; varying vec3 vTint; varying float vZone;`).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal; vec3 bent = position; bone(bent, objectNormal);').replace('#include <begin_vertex>', 'vec3 transformed = bent; vZone = aPart.x; vTint = vZone < .5 ? iSkin : vZone < 1.5 ? iTop : vZone < 2.5 ? iLow : vZone < 3.5 ? iHair : vec3(.05, .05, .055);'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTint; varying float vZone;').replace('#include <color_fragment>', `${NEAR_FADE} diffuseColor.rgb = vTint;`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vZone < .5 ? .55 : vZone > 3.5 ? .3 : .85;'); }; m.customProgramCacheKey = () => 'people';
      const d = new THREE.MeshDepthMaterial(); d.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${BONES}`).replace('#include <begin_vertex>', 'vec3 transformed = position, qn = normal; bone(transformed, qn);'); }; d.customProgramCacheKey = () => 'people-depth';
      const mesh = new THREE.InstancedMesh(g, m, n); mesh.customDepthMaterial = d; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.name = 'people'; scene.add(mesh); this.meshes.push(mesh);
      for (let i = 0; i < n; i++) this.people.push({ mesh, i, woman, tint: new Float32Array(12), p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(), yaw: 0, phase: this.r() * 6, stride: 0, arms: 0, sit: 0, state: 'walk', t: 0, size: woman ? 0.94 + this.r() * 0.08 : 0.99 + this.r() * 0.1 });
    }
  }
  reset(z) { for (const p of this.people) this.enter(p, z + (this.r() - 0.5) * 2 * REACH); }

  /** Gives somebody a place and something to do near z. */
  enter(p, z) {
    const r = this.r, k = r(); Object.assign(p, { state: 'walk', t: 0, arms: 0, sit: 0, stride: 1, lift: 0, along: r() < 0.5 ? 1 : -1, pace: 1.1 + r() * 0.6, lane: null }); let x, beach = false;
    if (k < 0.20) { x = -13.2 + r() * 2; p.home = 'walk'; } else if (k < 0.27) { x = -21 - r() * 3; p.home = 'walk'; } else if (k < 0.38) { x = 10.9 + r() * 1.5; p.home = 'walk'; }
    else if (k < 0.46) { p.home = 'cross'; z = Math.round((z - 60) / 120) * 120 + 60 + (r() - 0.5) * 2.6; x = (r() < 0.5 ? -1 : 1) * (10.4 + r() * 1.5); p.along = x < 0 ? 1 : -1; p.wait = r() * 7; }
    else if (k < 0.55) { p.home = 'prom'; p.lane = (r() - 0.5) * 3.2; x = promenadeX(z) + p.lane; } else if (k < 0.62) { p.home = 'stand'; x = 19 + r() * 20; }
    else if (k < 0.74) { beach = true; p.home = 'lounge'; x = 0; let best = null; const near = 74 + r() * 24; this.field.near(near, z, 9, (it) => { if (it.name === 'lounger' && !it.taken && (!best || r() < 0.3)) best = it; }); if (best) { x = best.x; z = z + loopDelta(best.z, z); p.bed = best; best.taken = true; p.sit = 1; p.stride = 0; p.yaw = best.ry; p.lift = -0.41; } else { p.home = 'stand'; x = near; } }
    else if (k < 0.86) { beach = true; p.home = 'shore'; x = 108 + r() * 8.5; p.lane = x; } else if (k < 0.93) { beach = true; p.home = 'wade'; x = 119 + r() * 12; p.stride = 0.2; p.pace = 0.35; } else { beach = true; p.home = 'stand'; x = 60 + r() * 45; }
    if (p.home === 'stand') { p.stride = 0; p.yaw = r() * 6.28; } p.p.set(x, heightAt(x, z), z); p.homeX = x; const skin = SKINS[Math.floor(r() * SKINS.length)]; const put = (k, c) => _c.set(c).toArray(p.tint, k * 3); put(0, skin); put(1, HAIRS[Math.floor(r() * HAIRS.length)]); put(2, beach && (!p.woman || r() < 0.2) && r() < 0.8 ? skin : TOPS[Math.floor(r() * TOPS.length)]); put(3, LOWS[Math.floor(r() * LOWS.length)]);
  }
  leaveBed(p) { if (p.bed) { p.bed.taken = false; p.bed = null; } p.sit = 0; p.lift = 0; }

  step(dt, hero) {
    this.tick++; this.clock += dt; const hp = hero.now.p, hv = hero.velocity, fast = Math.hypot(hv.x, hv.z); this.onCrosswalk.clear(); _q2.copy(hero.now.q).invert();
    for (const p of this.people) {
      const dz = p.p.z - hp.z; if (Math.abs(dz) > REACH + 8) { this.leaveBed(p); this.enter(p, hp.z - Math.sign(dz) * (REACH - this.r() * 6)); continue; } const dx = p.p.x - hp.x, d = Math.hypot(dx, dz);
      if (p.state === 'fly') { this.tumble(p, dt); continue; }
      if (p.bed && !p.bed.alive) { this.leaveBed(p); p.state = 'flee'; p.t = 3; }
      // hit by the car: thrown, rolls, sits up, runs away
      if (d < 4 && fast > 2.2 && Math.abs(hp.y - 0.4 - p.p.y) < 1.5) { _v.set(dx, 0, dz).applyQuaternion(_q2); if (Math.abs(_v.x) < 1.2 && _v.z > -2.45 - fast * 0.018 && _v.z < 2.2) { this.leaveBed(p); p.state = 'fly'; p.t = 0; p.rest = 0; p.v.set(hv.x * 0.52 + (dx / (d + 0.1)) * fast * 0.22, 3.4 + fast * 0.17, hv.z * 0.52 + (dz / (d + 0.1)) * fast * 0.12); p.w.set(this.r() - 0.5, this.r() - 0.5, this.r() - 0.5).normalize().multiplyScalar(4 + fast * 0.24); p.q.setFromAxisAngle(UP, p.yaw); this.events.bump?.(p, fast); continue; } }
      if (d < 12 && fast > 4 && p.state !== 'flee') { const closing = -(dx * hv.x + dz * hv.z) / (d * fast + 1e-3); if (closing < 0.2 || d < 8) { if (p.state !== 'flee' && this.r() < 0.35) this.events.shout?.(p); this.leaveBed(p); p.state = 'flee'; p.t = 2.2 + this.r() * 1.6; const s = dx * hv.z - dz * hv.x > 0 ? 1 : -1; _v.set(hv.z * s, 0, -hv.x * s).normalize().multiplyScalar(0.85).add(_s.set(dx / d, 0, dz / d).multiplyScalar(0.6)).normalize(); p.v.copy(_v); } }
      let sp = 0, aim = p.yaw, st = 0, arms = 0;
      if (p.state === 'flee') { p.t -= dt; sp = 5.4; aim = Math.atan2(-p.v.x, -p.v.z); st = 1; arms = p.i % 3 ? 1 : 0.2; if (p.t <= 0) { p.state = 'walk'; if (['lounge', 'stand'].includes(p.home)) p.home = 'stand'; p.lane = p.home === 'shore' ? 108 + this.r() * 8 : p.lane; } }
      else if (p.home === 'walk') { sp = p.pace; st = 0.62; aim = p.along > 0 ? Math.PI : 0; const off = p.homeX - p.p.x; if (Math.abs(off) > 0.3) aim = Math.atan2(-off * 0.6, -p.along); }
      else if (p.home === 'prom') { sp = p.pace; st = 0.62; const x = promenadeX(p.p.z + p.along * 2) + p.lane; aim = Math.atan2(-(x - p.p.x), -p.along * 2); } else if (p.home === 'shore' || p.home === 'wade') { sp = p.pace; st = p.home === 'wade' ? 0.28 : 0.6; aim = Math.atan2(-(p.homeX - p.p.x) * 0.3, -p.along); }
      else if (p.home === 'cross') { if (p.wait > 0 || (p.p.x * p.along < -CURB && !this.walkSign(p.p.z))) { p.wait -= dt; aim = p.along > 0 ? -Math.PI / 2 : Math.PI / 2; } else { sp = 1.7; st = 0.72; aim = p.along > 0 ? -Math.PI / 2 : Math.PI / 2; if (Math.abs(p.p.x) < CURB + 0.6) { const k = Math.round((p.p.z - 60) / 120); this.onCrosswalk.set(k, 1); } if (p.p.x * p.along > 11.4) { p.along *= -1; p.wait = 3 + this.r() * 8; } } }
      let turn = (aim - p.yaw) % 6.28319; if (turn > Math.PI) turn -= 6.28319; else if (turn < -Math.PI) turn += 6.28319; p.yaw += turn * (1 - Math.exp(-9 * dt)); if (sp) { let nx = p.p.x - Math.sin(p.yaw) * sp * dt, nz = p.p.z - Math.cos(p.yaw) * sp * dt; if (nx < -25.4) { nx = -25.4; p.v.x = Math.abs(p.v.x) + 0.2; } if (nx > 134) nx = 134; p.p.x = nx; p.p.z = nz; }
      p.stride = damp(p.stride, st, 8, dt); p.arms = damp(p.arms, arms, 8, dt); p.phase += dt * (sp ? 2.6 + sp * 1.9 : 0.8); p.p.y = Math.max(heightAt(p.p.x, p.p.z), WATER_Y - 0.62); if (!p.bed) p.q.setFromAxisAngle(UP, p.yaw);
      else { const b = p.bed; p.p.x = b.x; p.q.setFromAxisAngle(UP, b.ry); }
    }
  }
  /** One rolling body without Rapier: it only has to look right for two seconds. */
  tumble(p, dt) {
    p.t += dt; const g = heightAt(p.p.x, p.p.z), floor = Math.max(g, WATER_Y - 0.4) + 0.16; p.stride = 0.9; p.arms = 0.6; p.phase += dt * 9;
    if (p.rest > 0) { p.rest += dt; p.stride = damp(p.stride, 0, 4, dt); p.phase -= dt * 9; if (p.rest > 1.3) { const k = clamp((p.rest - 1.3) / 0.5, 0, 1); _q.setFromAxisAngle(UP, p.yaw); p.q.slerp(_q, k * 0.4); p.p.y = floor - 0.16 + (1 - k) * 0.16; if (k === 1) { p.state = 'flee'; p.t = 3.5; p.v.set(this.r() - 0.5, 0, this.r() - 0.5).normalize(); p.home = p.p.x > 57 ? 'shore' : p.p.x > 14 ? 'prom' : 'walk'; p.homeX = p.home === 'walk' ? (p.p.x < 0 ? -12.6 : 11.5) : 112; p.lane = 0; this.events.up?.(p); } } return; }
    p.v.y -= 13 * dt; p.p.addScaledVector(p.v, dt); if (p.p.x < -25.3) { p.p.x = -25.3; p.v.x = Math.abs(p.v.x) * 0.4; } const w = p.w.length(); if (w > 0.01) { _q.setFromAxisAngle(_ax.copy(p.w).divideScalar(w), w * dt); p.q.premultiply(_q); }
    if (p.p.y < floor) { p.p.y = floor; const wet = g < WATER_Y - 0.1; if (p.v.y < -3) this.events.flop?.(p, -p.v.y, wet); p.v.y = p.v.y < -2.5 ? -p.v.y * 0.32 : 0; p.v.x *= wet ? 0.5 : 0.72; p.v.z *= wet ? 0.5 : 0.72; p.w.multiplyScalar(0.62); if (Math.hypot(p.v.x, p.v.z) < 0.6 && p.v.y === 0) { p.rest = 0.001; p.yaw = this.r() * 6.28; _v.set(0, 1, 0).applyQuaternion(p.q); _ax.crossVectors(_v, _s.set(_v.x, 0, _v.z).normalize()); if (_ax.lengthSq() > 1e-4) { _q.setFromAxisAngle(_ax.normalize(), Math.acos(clamp(_v.dot(_s), -1, 1))); p.q.premultiply(_q); } } }
  }
  /** People set off together, for 4 of every 38 s; without that some of them are always on the road and the traffic never moves again. */
  walkSign(z) { const k = Math.round((z - 60) / 120); return (((this.clock + k * 13) % 38) + 38) % 38 < 4; }
  busy(z) { return this.onCrosswalk.has(Math.round((z - 60) / 120)); }
  moveZ(d) { for (const p of this.people) p.p.z += d; }
  draw(view) {
    for (const m of this.meshes) m.count = 0;
    for (const p of this.people) {
      if (!view.sees(p.p.x, p.p.z, 5)) continue; const { mesh } = p, G = mesh.geometry.attributes, n = mesh.count++; G.iMove.setXYZW(n, p.phase, p.stride, p.arms, p.sit); ['iSkin', 'iHair', 'iTop', 'iLow'].forEach((k, i) => G[k].setXYZ(n, p.tint[i * 3], p.tint[i * 3 + 1], p.tint[i * 3 + 2]));
      if (p.state === 'fly') { _p.set(0, -0.95, 0).applyQuaternion(p.q).add(p.p); if (p.rest > 1.3) _p.lerp(p.p, clamp((p.rest - 1.3) / 0.5, 0, 1)); } else _p.set(p.p.x, p.p.y + p.lift, p.p.z); mesh.setMatrixAt(n, _m.compose(_p, p.q, _s.setScalar(p.size)));
    }
    for (const m of this.meshes) { m.instanceMatrix.needsUpdate = true; for (const k of ['iMove', 'iSkin', 'iHair', 'iTop', 'iLow']) m.geometry.attributes[k].needsUpdate = true; }
  }
}
