import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

/** Reads a packed model: { node: [{ m: material name, g: geometry, at: matrix }] }. */
export async function loadModel(url) {
  const bytes = url.startsWith('data:') ? Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0)).buffer : await (await fetch(url)).arrayBuffer(); // the one-file build may not fetch
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes, ''), out = {}; scene.updateMatrixWorld(true);
  for (const node of scene.children) { const name = node.name; if (!name) throw new Error('a node lost its name: pack the model again with -kn'); out[name] = []; node.traverse((o) => { if (o.isMesh) out[name].push({ m: o.material.name, g: o.geometry, at: o.matrixWorld }); }); }
  return out;
}

/**
 * One geometry out of many: packed numbers become floats, and the look of each part goes into its vertices, in the layout of Shape.
 * looks: { material: [colour, roughness, metalness, { tint, wave, part }] }. Openness, baked in Blender, darkens seams and corners.
 */
export function join(list, looks) {
  const total = list.reduce((n, { g }) => n + g.attributes.position.count, 0), P = new Float32Array(total * 3), N = new Float32Array(total * 3), U = new Float32Array(total * 2), C = new Float32Array(total * 3), M = new Float32Array(total * 4), O = new Float32Array(total), K = new Float32Array(total), I = []; let b = 0; const v = new THREE.Vector3(), c = new THREE.Color(), nm = new THREE.Matrix3();
  for (const { m, g, at } of list) {
    if (!looks[m]) throw new Error(`no look for ${m}`); const { position: p, normal: n, uv, color } = g.attributes, [hex, rough, metal, { tint = 0, wave = 0, part = 0 } = {}] = looks[m]; c.set(hex); nm.getNormalMatrix(at);
    for (let i = 0; i < p.count; i++) { const j = b + i, open = color ? color.getX(i) : 1, dim = 0.18 + 0.82 * open; v.fromBufferAttribute(p, i).applyMatrix4(at).toArray(P, j * 3); v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize().toArray(N, j * 3); if (uv) { U[j * 2] = uv.getX(i); U[j * 2 + 1] = 1 - uv.getY(i); } C.set([c.r * dim, c.g * dim, c.b * dim], j * 3); M.set([tint, rough, metal * (0.3 + 0.7 * open), wave], j * 4); O[j] = open; K[j] = part; }
    for (let i = 0; i < g.index.count; i++) I.push(b + g.index.getX(i)); b += p.count;
  }
  const o = new THREE.BufferGeometry(); for (const [name, a, size] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['color', C, 3], ['aMat', M, 4], ['aOpen', O, 1], ['aPart', K, 1]]) o.setAttribute(name, new THREE.BufferAttribute(a, size)); o.setIndex(I); o.computeBoundingSphere(); return o;
}
