import * as THREE from 'three';
import { loadModel } from '../vehicles/model.js';
import peopleUrl from '../assets/people.glb?url';

// Modelled in tools/blender/people.py. Zones: what a vertex is made of. Extras are part of everybody and folded away when a person has none.
export const ZONE = { skin: 0, top: 1, low: 2, hair: 3, shoe: 4, hat: 5, glasses: 6, bag: 7, long: 8, skirt: 9 };
export const loadPeople = () => loadModel(peopleUrl);

/** One body out of its parts: aPart = zone, bone, how much of the vertex follows that bone and not the one before it; aOpen = how much sky it sees. */
export function figure(list) {
  const n = list.reduce((k, { g }) => k + g.attributes.position.count, 0), P = new Float32Array(n * 3), N = new Float32Array(n * 3), K = new Float32Array(n * 3), O = new Float32Array(n), I = [], v = new THREE.Vector3(), nm = new THREE.Matrix3(); let b = 0;
  for (const { m, g, at } of list) {
    const { position: p, normal: q, uv, color } = g.attributes; nm.getNormalMatrix(at);
    for (let i = 0; i < p.count; i++) { const j = b + i; v.fromBufferAttribute(p, i).applyMatrix4(at).toArray(P, j * 3); v.fromBufferAttribute(q, i).applyMatrix3(nm).normalize().toArray(N, j * 3); K.set([ZONE[m], uv ? Math.round(uv.getX(i) * 16) : 0, uv ? uv.getY(i) : 1], j * 3); O[j] = color ? color.getX(i) : 1; }
    for (let i = 0; i < g.index.count; i++) I.push(b + g.index.getX(i)); b += p.count;
  }
  const o = new THREE.BufferGeometry(); for (const [name, a, size] of [['position', P, 3], ['normal', N, 3], ['aPart', K, 3], ['aOpen', O, 1]]) o.setAttribute(name, new THREE.BufferAttribute(a, size)); o.setIndex(I); return o;
}
