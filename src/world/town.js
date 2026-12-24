import * as THREE from 'three';
import { CHUNK, CHUNKS, FRONT, L, PARK_E, WATER_Y, fold } from '../config.js';
import { canvasTexture } from '../core/bake.js';
import { rng } from '../core/random.js';
import { NEAR_FADE } from '../core/geo.js';
import { HUMPS, heightAt, promenadeX, rampDistance } from './terrain.js';
import { TYPES } from './props.js';

/** Lanes closed by roadwork. side 1 is northbound (x > 0), lane 1 is the outer one. Traffic reads this list. */
export const ROADWORK = [{ side: 1, z: 330, len: 34 }, { side: -1, z: 810, len: 34 }, { side: 1, z: 1230, len: 34 }];

const nearHump = (x, z, m = 1) => HUMPS.some((h) => { let d = fold(z) - h.z; if (d > L / 2) d -= L; return Math.abs(d) < h.half + m && Math.abs(x - h.x) < h.wide + m; });

/** Decides where every object of the town stands. Same seed, same town. */
export function furnish(field, lots) {
  const r = rng(2024), col = (n) => { const c = TYPES[n].colors; return c ? c[Math.floor(r() * c.length)] : '#ffffff'; };
  const put = (n, x, z, o = {}) => field.add(n, x, (o.y ?? heightAt(x, z)) + (o.dy ?? 0), z, { ry: r() * 6.28, color: col(n), ...o });

  for (const lot of lots) { // west pavement
    const len = lot.z1 - lot.z0, bays = Math.max(2, Math.round(len / 5.5)), theme = r.int(0, 4);
    for (let b = 0; b <= bays; b++) if (b < bays || lot.z1 % CHUNK) if (b > 0 || lot.z0 % CHUNK === 0) put('pillar', FRONT - 0.24, lot.z0 + (len * b) / bays, { ry: 0, y: 0.15 });
    if (r() < 0.8) { const set = ['#12908a', '#e0a32c', '#c23d33', '#2466a8', '#12908a'][theme], seat = TYPES.chair.colors[theme % 4]; for (let z = lot.z0 + 2.2; z < lot.z1 - 1.6; z += r.range(3.1, 3.9)) for (const x of r() < 0.45 ? [-16.9, -14.1] : [-16.4]) { const zz = z + r.range(-0.3, 0.3); if (r() < 0.12) continue; put('table', x, zz); if (r() < 0.82) put('parasol', x + 0.42, zz + 0.1, { color: set }); const n = r.int(2, 4), a0 = r() * 6; for (let i = 0; i < n; i++) { const a = a0 + (i / n) * 6.283; put('chair', x + Math.cos(a) * 0.74, zz + Math.sin(a) * 0.74, { ry: Math.PI / 2 - a + r.range(-0.3, 0.3), color: seat }); } } }
    for (let z = lot.z0 + 1; z < lot.z1; z += r.range(4, 7)) if (r() < 0.75) put('planter', -18.35 + r.range(-0.1, 0.2), z, { color: TYPES.planter.colors[theme % 3], scale: r.range(0.85, 1.15) });
    put('board', -12.9 + r.range(-0.4, 0.4), lot.z0 + len * r.range(0.3, 0.7), { ry: r.range(-0.3, 0.3) }); if (r() < 0.6) put('speaker', -18.2, lot.z0 + len * 0.5, { ry: -Math.PI / 2 });
    if (r() < 0.4) put('newsbox', -10.7, lot.z0 + 5, { ry: Math.PI / 2 }); if (r() < 0.5) put('bicycle', -11.2, lot.z0 + len * 0.7, { ry: r.range(-0.25, 0.25) + 0.2 });
  }

  for (let c = 0; c < CHUNKS; c++) {
    const z0 = c * CHUNK, work = ROADWORK.some((w) => Math.floor(w.z / CHUNK) === c);
    // both kerbs
    for (const dz of [8, 38]) { put('lamp', -10.25, z0 + dz, { ry: 0 }); put('lamp', 10.3, z0 + dz + 15, { ry: 0 }); }
    for (const dz of [23, 53]) if (rampDistance(z0 + dz) > 5) put(r.pick(['palmA', 'palmC']), -10.5, z0 + dz, { scale: r.range(0.9, 1.05) });
    for (let z = z0 + 3; z < z0 + CHUNK; z += 12) { if (rampDistance(z) > 6) { put('meter', -9.95, z, { ry: -Math.PI / 2 }); put('meter', 9.95, z + 6 >= z0 + CHUNK ? z : z + 6, { ry: Math.PI / 2 }); } }
    put('bin', -10.6, z0 + 13, { ry: 1.57 }); put('bin', 12.6, z0 + 44, { ry: -1.57 }); if (c % 2) put('bench', 12.7, z0 + 20, { ry: -Math.PI / 2 }); put('bench', 12.7, z0 + 49.5, { ry: -Math.PI / 2 });
    if (c % 4 === 1) put('busstop', 11.9, z0 + 32, { ry: Math.PI }); if (c % 6 === 3) put('busstop', -11.4, z0 + 31, { ry: 0 });
    // low wall and the row of palms behind it
    for (let z = z0 + 1; z < z0 + CHUNK; z += 2.02) if (rampDistance(z) > 5 && !(c % 3 === 2 && z - z0 > 26 && z - z0 < 34)) put('wall', 13.95, z, { ry: Math.PI / 2 + (r() < 0.5 ? Math.PI : 0) });
    for (let z = z0 + 3; z < z0 + CHUNK; z += 5) if (rampDistance(z) > 6 && r() < 0.95) put(r.pick(['palmA', 'palmC', 'palmC', 'palmB']), 15.6 + r.range(-0.3, 0.9), z + r.range(-1, 1), { scale: r.range(1.05, 1.45) });
    // park
    for (let i = 0; i < 14; i++) { const x = i < 8 ? r.range(18, 27) : r.range(27, 41), z = z0 + r.range(1, 59); if (rampDistance(z) > 6.5 && Math.abs(x - promenadeX(z)) > 3.2 && !nearHump(x, z, 2)) put(r.pick(['palmA', 'palmB', 'palmB', 'palmC']), x, z, { scale: r.range(0.82, 1.12) }); }
    const free = (fn, tries = 8) => { for (let i = 0; i < tries; i++) { const x = r.range(18.5, 40), z = z0 + r.range(3, 57); if (rampDistance(z) > 7 && Math.abs(x - promenadeX(z)) > 3.6 && !nearHump(x, z)) return fn(x, z); } };
    for (let i = 0; i < 3; i++) free((x, z) => { put('picnic', x, z); if (r() < 0.7) put('grill', x + 1.8, z + 1.2); if (r() < 0.4) put('cooler', x - 1.4, z + 0.4); });
    for (let i = 0; i < 2; i++) free((x, z) => put('boulder', x, z, { scale: r.range(0.8, 1.5), dy: -0.08 })); for (let i = 0; i < 2; i++) free((x, z) => put('bicycle', x, z));
    for (let z = z0 + 7; z < z0 + CHUNK; z += 17) if (rampDistance(z) > 6) { put('bench', promenadeX(z) - 3.1, z, { ry: Math.PI / 2 }); if (r() < 0.6) put('bin', promenadeX(z) + 3, z + 3); }
    if (c % 2 === 0) { const x = 27.5; for (const z of [z0 + 14, z0 + 26.2]) if (!nearHump(x, z, 5)) put('bunting', x, z, { ry: 0 }); } if (c % 4 === 2) free((x, z) => put('tiki', 38.7, z, { ry: r() * 6 }));
    if (c % 8 === 3) [...'OCEAN'].forEach((_, i) => put('letter', 18.6, z0 + 38 + i * 1.9, { ry: Math.PI / 2, color: TYPES.letter.colors[i] }));
    // dune crest: flags beside the ramps
    if (c % 2 === 0) for (const k of [-1, 1]) { const f = TYPES.flag.colors[(c / 2) % 5]; put('flag', 48.5, z0 + CHUNK + k * 5.6 - 0.01 * k - (k > 0 ? CHUNK : 0) + (k > 0 ? CHUNK : 0), { ry: 0.3, color: f }); put('flag', 41, z0 + CHUNK + k * 5.4, { ry: 0.3, color: f }); }
    // beach
    const plan = c % 6; const clear = (z) => rampDistance(z) > 7.5;
    if (plan !== 3) { const hue = plan % 2 ? null : '#1c4f9c', bed = plan === 4 ? '#f2efe4' : '#e8482f'; for (let x = 72; x < 99; x += 5.2) for (let z = z0 + 2.6; z < z0 + CHUNK; z += 4.7) { if (plan === 1 && x > 90) continue; if (rampDistance(z) < 5 && x < 84) continue; if (r() < 0.12) continue; const X = x + r.range(-0.25, 0.25), Z = z + r.range(-0.25, 0.25); put('umbrella', X, Z, { color: hue ?? col('umbrella'), rx: r.range(-0.05, 0.05), rz: r.range(-0.08, 0.08), dy: -0.12, scale: r.range(1, 1.12) }); put('lounger', X - 0.95, Z + 0.35, { ry: -Math.PI / 2 + r.range(-0.08, 0.08), color: bed }); if (r() < 0.75) put('lounger', X - 0.95, Z - 1.0, { ry: -Math.PI / 2 + r.range(-0.08, 0.08), color: bed }); } }
    if (plan === 1 || plan === 4) for (let z = z0 + 3; z < z0 + CHUNK - 2; z += 3.35) if (clear(z) || plan === 4) put('cabana', 96.5, z, { ry: -Math.PI / 2, color: '#d8372b' });
    if (plan === 3) { put('net', 82, z0 + 16, { ry: 0, color: '#fff' }); put('net', 93, z0 + 40, { ry: 0.05 }); }
    for (let i = 0; i < 15; i++) { const x = r.range(99.5, 108), z = z0 + r.range(1, 59); put('umbrella', x, z, { rx: r.range(-0.12, 0.12), rz: r.range(-0.16, 0.16), dy: -0.12 }); if (r() < 0.7) put('towel', x + r.range(-1.6, 1.6), z + r.range(0.6, 1.4)); if (r() < 0.4) put('cooler', x + 0.8, z - 0.5); if (r() < 0.35) put('ring', x - 1.5, z + r.range(-2, 2)); if (r() < 0.2) put('ball', x + 1.8, z + 1); }
    for (let i = 0; i < 8; i++) { const x = r.range(57.5, 62), z = z0 + r.range(1, 59); if (!clear(z)) continue; put('umbrella', x, z, { color: r.pick(['#ffc21f', '#ffc21f', '#17a398', '#d94f8f']), rx: r.range(-0.1, 0.1), dy: -0.12 }); if (r() < 0.6) put('towel', x + 1.2, z + 0.6); if (r() < 0.3) put('flamingo', x + 1.5, z - 1.5); if (r() < 0.4) put('cooler', x - 0.9, z + 0.3); }
    if (c % 2) { const z = z0 + r.range(8, 50); for (let i = 0; i < 5; i++) put('surfboard', 63.4 + r.range(-0.15, 0.15), z + i * 0.72, { ry: Math.PI / 2 + r.range(-0.07, 0.07), color: r.pick(['#ffc52b', '#ffc52b', '#e94d3a', '#2aa7a0']) }); }
    for (const dz of [10, 40]) { put('flag', 69.6, z0 + dz, { ry: 0.25, color: TYPES.flag.colors[(c >> 1) % 5] }); put('flag', 101.8, z0 + dz + 9, { ry: 0.25, color: TYPES.flag.colors[(c + 2) % 5] }); }
    if (c % 4 === 0) put('tower', 102.5, z0 + 30, { ry: 0, color: '#fff' }); if (c % 4 === 2) put('rocket', 102.5, z0 + 34, { ry: Math.PI }); if (c % 6 === 5) put('tiki', 60.2, z0 + 24);
    for (let z = z0 + 5; z < z0 + CHUNK; z += 12) put('buoy', 158, z, { y: WATER_Y, ry: 0 });
    void work;
  }
  for (const w of ROADWORK) { // cones guide the outer lane into the inner one
    const s = w.side, dir = s; const at = (d) => w.z + dir * (w.len / 2 - d); // d grows in the direction of travel
    for (let i = 0; i < 7; i++) put('cone', s * (7.0 - i * 0.55), at(-14 + i * 2.2), { ry: r() }); for (let d = 2; d < w.len; d += 3.4) put('cone', s * 3.68, at(d), { ry: r() });
    for (let i = 0; i < 3; i++) put('barricade', s * (4.5 + i * 2.15), at(1), { ry: 0 }); put('detour', s * 5.4, at(-9), { ry: s > 0 ? 0 : Math.PI }); put('detour', s * 8.2, at(-22), { ry: s > 0 ? 0 : Math.PI });
    for (let i = 0; i < 6; i++) put('boulder', s * (5.4 + r() * 1.5), at(10 + i * 2.2), { scale: 0.6 }); put('barricade', s * 5.6, at(w.len - 1), { ry: 0 });
  }
}

/** Dune grass, sea grape and palmetto: scenery that bends but does not break. Two draws. */
export function createGreens({ scene, time, renderer }) {
  const r = rng(99), an = renderer.capabilities.getMaxAnisotropy();
  const blades = canvasTexture(512, 512, (g, w, h) => { const q = rng(5); g.clearRect(0, 0, w, h); for (let i = 0; i < 230; i++) { const x = w / 2 + (q() - 0.5) * w * 0.42, l = h * (0.35 + 0.6 * q()), b = (x - w / 2) * 0.9 + (q() - 0.5) * 130, hue = 44 + q() * 34; const gr = g.createLinearGradient(0, h, 0, h - l); gr.addColorStop(0, `hsl(${hue + 16},34%,24%)`); gr.addColorStop(1, `hsl(${hue},${34 + q() * 16}%,${46 + q() * 22}%)`); g.strokeStyle = gr; g.lineWidth = 2.2 + q() * 3; g.beginPath(); g.moveTo(x, h); g.quadraticCurveTo(x + b * 0.25, h - l * 0.65, x + b, h - l); g.stroke(); if (q() < 0.16) { g.lineWidth = 8; g.strokeStyle = `hsl(${40 + q() * 8},44%,62%)`; g.beginPath(); g.moveTo(x + b * 0.86, h - l * 0.93); g.lineTo(x + b * 1.06, h - l * 1.02); g.stroke(); } } }, { anisotropy: an });
  const leaves = canvasTexture(512, 512, (g, w, h) => { const q = rng(6); g.clearRect(0, 0, w, h); for (let i = 0; i < 420; i++) { const a = q() * 6.283, d = Math.sqrt(q()), x = w / 2 + Math.cos(a) * d * w * 0.42, y = h * 0.56 + Math.sin(a) * d * h * 0.40, s = 15 + q() * 20, l = 15 + (1 - y / h) * 30 + q() * 14; g.save(); g.translate(x, y); g.rotate(q() * 6.283); g.fillStyle = `hsl(${74 + q() * 30},${22 + q() * 16}%,${l * 0.86}%)`; g.beginPath(); g.ellipse(0, 0, s, s * 0.52, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(215,235,160,.22)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(-s, 0); g.lineTo(s, 0); g.stroke(); g.restore(); } }, { anisotropy: an });
  const sets = [];
  const make = (map, planes, w, h, list, far) => {
    const p = [], n = [], u = [], idx = []; for (let k = 0; k < planes; k++) { const a = (k / planes) * Math.PI, c = Math.cos(a) * w / 2, s = Math.sin(a) * w / 2, b = p.length / 3; p.push(-c, -0.06, -s, c, -0.06, s, c, h, s, -c, h, -s); for (let q = 0; q < 4; q++) n.push(q === 0 || q === 3 ? -c * 0.7 : c * 0.7, 0.9, q === 0 || q === 3 ? -s * 0.7 : s * 0.7); u.push(0, 0, 1, 0, 1, 1, 0, 1); idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(idx);
    const m = new THREE.MeshStandardMaterial({ map, roughness: 0.85, side: THREE.DoubleSide, alphaTest: 0.4, alphaToCoverage: true });
    m.onBeforeCompile = (s) => { s.uniforms.uTime = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec3 o = instanceMatrix[3].xyz; float k = uv.y * uv.y; transformed.x -= k * (.10 + .10 * sin(uTime * 1.7 + o.z * .35 + o.x * .5) + .03 * sin(uTime * 5. + o.z * 2.)); }'); s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', NEAR_FADE + 'vec4 tx = texture2D(map, vMapUv); vec2 px = fwidth(vMapUv * 512.); tx.a *= 1. + .3 * clamp(log2(max(px.x, px.y)), 0., 4.); diffuseColor *= tx; diffuseColor.rgb *= mix(.55, 1.1, vMapUv.y);').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'); };
    m.customProgramCacheKey = () => 'greens';
    const mesh = new THREE.InstancedMesh(g, m, list.length); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3), 3); scene.add(mesh); sets.push({ mesh, list, far });
  };
  const item = (x, z, s, c, sy = 1) => ({ z: fold(z), c, m: new THREE.Matrix4().compose(new THREE.Vector3(x, heightAt(x, z), fold(z)), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 3.14), new THREE.Vector3(s, s * sy, s)).toArray() });
  const tufts = [], bushes = [];
  for (let c = 0; c < CHUNKS; c++) for (let i = 0; i < 330; i++) { const z = c * CHUNK + r() * CHUNK, x = PARK_E - 1.5 + 15 * Math.pow(r(), 0.85); if (rampDistance(z) < 4.6) continue; if (Math.sin(z * 0.21) + Math.sin(z * 0.087 + x) * 0.8 + r() * 1.4 < -0.1) continue; tufts.push(item(x, z, r.range(0.7, 1.5), new THREE.Color().setHSL(0.13 + r() * 0.05, 0.3, 0.72 + r() * 0.25))); }
  for (let c = 0; c < CHUNKS; c++) { for (let i = 0; i < 44; i++) { const z = c * CHUNK + r() * CHUNK, x = r.range(38.5, 47); if (rampDistance(z) < 5.6) continue; bushes.push(item(x, z, r.range(0.9, 2.0), new THREE.Color().setHSL(0.19 + r() * 0.07, 0.16, 0.62 + r() * 0.26), r.range(0.55, 0.85))); } for (let i = 0; i < 16; i++) { const z = c * CHUNK + r() * CHUNK, x = r.range(14.9, 16.6); if (rampDistance(z) < 6) continue; bushes.push(item(x, z, r.range(0.8, 1.3), new THREE.Color().setHSL(0.22 + r() * 0.05, 0.18, 0.68), 0.6)); } }
  make(blades, 3, 1.25, 1.0, tufts, 190); make(leaves, 4, 1.5, 1.25, bushes, 330);
  let last = 1e9;
  return { shift() { last = 1e9; }, update(eye) { if (Math.abs(eye - last) < 20) return; last = eye; for (const s of sets) { let k = 0; const A = s.mesh.instanceMatrix.array, C = s.mesh.instanceColor.array; for (const it of s.list) { let d = (it.z - eye) % L; if (d > L / 2) d -= L; else if (d < -L / 2) d += L; if (Math.abs(d) > s.far) continue; A.set(it.m, k * 16); A[k * 16 + 14] = eye + d; it.c.toArray(C, k * 3); k++; } s.mesh.count = k; s.mesh.instanceMatrix.needsUpdate = s.mesh.instanceColor.needsUpdate = true; } } };
}
