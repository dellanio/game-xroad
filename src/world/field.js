import * as THREE from 'three';
import { CHUNK, CHUNKS, L, POOL, fold, loopDelta } from '../config.js';
import { TYPES, buildParts } from './props.js';

const CELL = 6, CX = 40, CZ = L / CELL, X0 = -30; // grid used to find what is near
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

/**
 * All breakable objects of the town. Standing ones live in one InstancedMesh per type, filled only with the chunks near the
 * camera. Loose ones (hit, flying, lying) are appended to the same mesh, so breaking things adds no draws.
 */
export class PropField {
  constructor({ scene, materials }) {
    this.scene = scene; this.items = []; this.grid = new Map(); this.dirty = true; this.names = Object.keys(TYPES); this.sets = {};
    for (const n of this.names) this.sets[n] = { type: TYPES[n], list: [], loose: [], meshes: [] };
    this.materials = materials;
  }

  add(name, x, y, z, { ry = 0, rx = 0, rz = 0, scale = 1, color = null } = {}) {
    const t = TYPES[name], item = { id: this.items.length, name, t, x, y, z: fold(z), ry, scale, alive: true, color: color ?? '#ffffff', m: new Float32Array(16) };
    _m.compose(_p.set(x, y, item.z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.setScalar(scale)).toArray(item.m);
    this.items.push(item); this.sets[name].list.push(item);
    const put = (px, pz) => { const k = this.key(px, pz); if (!this.grid.has(k)) this.grid.set(k, []); this.grid.get(k).push(item); };
    if (t.posts) for (const k of [-1, 1]) put(x + Math.sin(ry) * t.posts * k, z + Math.cos(ry) * t.posts * k); else put(x, z);
    return item;
  }
  key(x, z) { return Math.floor((x - X0) / CELL) * CZ + Math.floor(fold(z) / CELL); }

  /** Everything whose foot is within reach of (x, z). */
  near(x, z, reach, fn) {
    const a = Math.floor((x - reach - X0) / CELL), b = Math.floor((x + reach - X0) / CELL), c = Math.floor((z - reach) / CELL), d = Math.floor((z + reach) / CELL);
    for (let i = Math.max(a, 0); i <= Math.min(b, CX); i++) for (let j = c; j <= d; j++) { const list = this.grid.get(i * CZ + ((j % CZ) + CZ) % CZ); if (list) for (const it of list) if (it.alive) fn(it); }
  }

  finish() {
    for (const n of this.names) {
      const s = this.sets[n], t = s.type; s.list.sort((a, b) => Math.floor(a.z / CHUNK) - Math.floor(b.z / CHUNK)); s.start = new Int32Array(CHUNKS + 1); for (const it of s.list) s.start[Math.floor(it.z / CHUNK) + 1]++; for (let i = 0; i < CHUNKS; i++) s.start[i + 1] += s.start[i];
      s.colors = new Float32Array(s.list.length * 3); s.list.forEach((it, i) => { it.slot = i; _c.set(it.color).toArray(s.colors, i * 3); });
      s.cap = Math.min(s.list.length, Math.ceil(s.list.length * Math.min(1, (t.far * 2 + CHUNK * 2) / L)) + 24) + (t.piece ? POOL.bodies + POOL.litter : 90); s.count = 0;
      for (const part of buildParts(n, this.materials)) { const m = new THREE.InstancedMesh(part.geometry, part.material, s.cap); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(s.cap * 3), 3).setUsage(THREE.DynamicDrawUsage); m.castShadow = t.shadow; m.receiveShadow = true; m.frustumCulled = false; m.count = 0; if (part.depth) m.customDepthMaterial = part.depth; m.name = n; this.scene.add(m); s.meshes.push(m); }
    }
  }

  /** Copies the standing objects in view into the meshes. */
  rebuild(view) {
    this.dirty = false; this.eyeZ = view.z; this.eyeX = view.x; this.angle = view.angle; const eye = view.z;
    for (const n of this.names) {
      const s = this.sets[n], far = s.type.far, A = s.meshes[0].instanceMatrix.array, C = s.meshes[0].instanceColor.array, room = 14 + (s.type.long ?? 0) + (s.type.posts ?? 0); let k = 0;
      for (let c = 0; c < CHUNKS; c++) {
        const d = loopDelta(c * CHUNK + CHUNK / 2, eye); if (Math.abs(d) > far + CHUNK / 2) continue; const shift = eye + d - CHUNK / 2 - c * CHUNK;
        for (let i = s.start[c]; i < s.start[c + 1] && k < s.cap - 60; i++) { const it = s.list[i]; if (!it.alive || !view.sees(it.x, it.z + shift, room)) continue; A.set(it.m, k * 16); A[k * 16 + 14] += shift; C[k * 3] = s.colors[i * 3]; C[k * 3 + 1] = s.colors[i * 3 + 1]; C[k * 3 + 2] = s.colors[i * 3 + 2]; k++; }
      }
      s.count = k; s.fresh = true;
    }
  }

  /** Appends the loose objects. Called every frame, after the bodies moved. */
  update(view) {
    const turn = Math.abs(Math.atan2(Math.sin(view.angle - this.angle), Math.cos(view.angle - this.angle))); if (this.dirty || turn > 0.12 || Math.hypot(view.x - this.eyeX, view.z - this.eyeZ) > 8) this.rebuild(view);
    for (const n of this.names) {
      const s = this.sets[n]; let k = s.count; const [first, ...rest] = s.meshes, A = first.instanceMatrix.array, C = first.instanceColor.array, had = s.last ?? 0;
      for (const o of s.loose) { if (k >= s.cap) break; o.matrix.toArray(A, k * 16); C[k * 3] = o.color.r; C[k * 3 + 1] = o.color.g; C[k * 3 + 2] = o.color.b; k++; }
      if (s.fresh || s.loose.length || had) {
        for (const at of [first.instanceMatrix, first.instanceColor]) { at.clearUpdateRanges(); if (!s.fresh) at.addUpdateRange(s.count * at.itemSize, (k - s.count) * at.itemSize); at.needsUpdate = s.fresh || k > s.count; }
        for (const m of rest) { m.instanceMatrix.array.set(A.subarray(0, k * 16)); m.instanceColor.array.set(C.subarray(0, k * 3)); for (const at of [m.instanceMatrix, m.instanceColor]) { at.clearUpdateRanges(); at.needsUpdate = true; } }
      }
      s.fresh = false; s.last = s.loose.length; for (const m of s.meshes) { m.count = k; m.visible = k > 0; }
    }
  }

  take(item) { item.alive = false; this.dirty = true; }
  restore(item) { item.alive = true; this.dirty = true; }
}
