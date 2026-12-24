import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { NOISE, canvasTexture } from '../core/bake.js';
import { STREET, STREET_AT } from '../core/street.js';
import { SKY } from '../world/sky.js';

const modelUrl = new URL('../assets/hero.glb', import.meta.url).href; // made by tools/blender/hero.py

// The hero car: wide mid-engine wedge, 4.4 m long, 2.1 m wide. Model origin is on the ground, between the axles; the nose looks at -Z.
export const HERO = { front: -1.29, rear: 1.29, track: 0.850, trackR: 0.862, r: 0.345, widthF: 0.255, widthR: 0.315, wheel: 0.30 };

// what is neither paint nor drawn by the rear shader: colour, roughness, metalness
const LOOKS = { glass: ['#07090b', 0.05, 0], black: ['#0e0f11', 0.52, 0], dark: ['#040405', 0.95, 0], chrome: ['#d3d8dc', 0.13, 1], gloss: ['#0a0b0d', 0.10, 0], rubber: ['#1b1b1c', 0.90, 0], rim: ['#8f969b', 0.28, 0.9], slat: ['#66727f', 0.22, 0.85], carbon: ['#1a1b1e', 0.46, 0.1], head: ['#f4f7fa', 0.15, 0] };
const FACE = { lamp: 0, grille: 1, plate: 2, letters: 3 };

/** Loads the model and sorts its triangles by the shader that draws them. */
export async function loadHero() {
  const bytes = modelUrl.startsWith('data:') ? Uint8Array.from(atob(modelUrl.slice(modelUrl.indexOf(',') + 1)), (c) => c.charCodeAt(0)).buffer : await (await fetch(modelUrl)).arrayBuffer(); // the one-file build may not fetch
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes, ''); scene.updateMatrixWorld(true);
  const sets = { paint: [], trim: [], face: [], wheel: [] };
  for (const name of ['body', 'wheel']) {
    const node = scene.getObjectByName(name); if (!node) throw new Error(`${name} is missing in hero.glb: pack it again with -kn`);
    node.traverse((o) => { if (!o.isMesh) return; const m = o.material.name; if (m !== 'paint' && !(m in LOOKS) && !(m in FACE)) { if (m !== 'fog') throw new Error(`hero.glb: no look for ${m}`); return; } sets[name === 'wheel' ? 'wheel' : m === 'paint' ? 'paint' : m in FACE ? 'face' : 'trim'].push({ m, g: o.geometry, at: o.matrixWorld }); });
  }
  return Object.fromEntries(Object.entries(sets).map(([k, list]) => [k, join(list)]));
}

/** One geometry out of many: packed numbers become floats, the look of each part goes into its vertices. */
function join(list) {
  const total = list.reduce((n, { g }) => n + g.attributes.position.count, 0), P = new Float32Array(total * 3), N = new Float32Array(total * 3), U = new Float32Array(total * 2), C = new Float32Array(total * 3), M = new Float32Array(total * 4), O = new Float32Array(total), K = new Float32Array(total), I = []; let b = 0; const v = new THREE.Vector3(), c = new THREE.Color(), nm = new THREE.Matrix3();
  for (const { m, g, at } of list) {
    const { position: p, normal: n, uv, color } = g.attributes, [hex, rough, metal] = LOOKS[m] ?? ['#ffffff', 0.4, 0]; c.set(hex); nm.getNormalMatrix(at);
    for (let i = 0; i < p.count; i++) { const j = b + i, open = color ? color.getX(i) : 1, dim = 0.18 + 0.82 * open; v.fromBufferAttribute(p, i).applyMatrix4(at).toArray(P, j * 3); v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize().toArray(N, j * 3); if (uv) { U[j * 2] = uv.getX(i); U[j * 2 + 1] = 1 - uv.getY(i); } C.set([c.r * dim, c.g * dim, c.b * dim], j * 3); M.set([0, rough, metal * (0.3 + 0.7 * open), 0], j * 4); O[j] = open; K[j] = FACE[m] ?? 0; }
    for (let i = 0; i < g.index.count; i++) I.push(b + g.index.getX(i)); b += p.count;
  }
  const o = new THREE.BufferGeometry(); for (const [name, a, size] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['color', C, 3], ['aMat', M, 4], ['aOpen', O, 1], ['aPart', K, 1]]) o.setAttribute(name, new THREE.BufferAttribute(a, size)); o.setIndex(I); o.computeBoundingSphere(); return o;
}

const keepSharp = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a = 0.;'); }; // alpha 0 = no motion blur
const wrap = (m, fn) => { const old = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { old?.call(m, s, r); fn?.(s); keepSharp(s); }; m.customProgramCacheKey = () => 'hero-' + m.name; return m; };
const LINE = 'float gap(float d, float w){ float f = fwidth(d) + 1e-5; return smoothstep(w + f, w - f * .3, abs(d)) * min(1., w * 2.2 / f + .25); } float within(float v, float a, float b){ return step(a, v) * step(v, b); }';

export function createHeroModel({ shape, parts, sky, envIntensity = 0.62 }) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); // `body` rolls and pitches, wheels stay on the ground
  const uBrake = { value: 0 }, uDirt = { value: 0 }, uWet = { value: 0 };

  // painted bodywork
  const paint = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.34, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: envIntensity }); paint.name = 'paint';
  wrap(paint, (p) => {
    Object.assign(p.uniforms, sky, { uDirt, uWet });
    p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nattribute float aOpen; varying vec3 vOb; varying float vOpen;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOb = position; vOpen = aOpen;');
    p.fragmentShader = p.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vOb; varying float vOpen; uniform float uDirt, uWet; ${NOISE} ${LINE} ${STREET} ${SKY}`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        float ax = abs(vOb.x), coat = 1., side = smoothstep(.72, .80, ax);
        float flake = mix(h21(floor(vOb.xz * 900.) + floor(vOb.y * 900.)), .5, smoothstep(.0003, .0009, fwidth(vOb.x) + fwidth(vOb.z))); diffuseColor.rgb = mix(vec3(.27, .0022, .0018), vec3(.43, .0045, .003), flake) * mix(.22, 1., vOpen);
        // shut lines: doors, bonnet, engine cover
        float doors = side * step(.262, vOb.y) * step(vOb.y, .80) * max(gap(vOb.z + .72 + (vOb.y - .5) * .12, .0028), gap(vOb.z - .37 - (vOb.y - .5) * .10, .0028)), bonnet = step(vOb.z, -.9) * max(gap(vOb.z + 1.03 + ax * ax * -.10, .0026) * step(ax, .60), gap(ax - .60 - (vOb.z + 1.03) * .16, .0026) * within(vOb.z, -1.98, -1.0)), cover = step(.65, vOb.y) * gap(vOb.z - 2.02 + .16 * pow(ax / .93, 2.7), .0026) * step(ax, .90);
        diffuseColor.rgb *= 1. - .82 * clamp(max(doors, max(bonnet, cover)), 0., 1.); coat *= 1. - .7 * max(doors, bonnet);
        float mud = uDirt * smoothstep(.75, .15, vOb.y + .25 * fbm(vOb.zy * 5., 999.)) * smoothstep(.25, .6, fbm(vOb.zy * 9. + vOb.x, 999.)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .34, .23), mud * .75); coat *= 1. - mud;
        float drops = uWet * smoothstep(.62, .7, vn(vOb.zy * 60. + vOb.x * 40., 9999.)) * .5;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(roughness, .9, mud), .08, drops);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 0.;')
      .replace('#include <clearcoat_normal_fragment_begin>', '#include <clearcoat_normal_fragment_begin>\n#ifdef USE_CLEARCOAT\n clearcoatNormal = normalize(clearcoatNormal + drops * .25 * (vec3(vn(vOb.zy * 60., 999.), vn(vOb.zy * 60. + 9., 999.), 0.) - .5));\n#endif')
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n { vec3 up = inverseTransformDirection(reflect(-geometryViewDir, clearcoatNormal), viewMatrix); clearcoatRadiance = mix(clearcoatRadiance, skyColor(normalize(vec3(up.x, max(up.y, .002), up.z))) * .85, smoothstep(-.02, .02, up.y)); } clearcoatRadiance = mix(clearcoatRadiance, st.rgb, st.a) * mix(.25, 1., vOpen); radiance = mix(radiance, st.rgb * .8, st.a * .7) * vOpen;')
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\nmaterial.clearcoat *= coat; vec4 st = ${STREET_AT('clearcoatNormal')}; material.clearcoatF0 = vec3(.045); material.clearcoatF90 = mix(.80, 1., st.a); material.specularF90 = .15; // clear lacquer over a deep red: sharp clouds and fronts on top, hardly any haze below`)
      .replace('#include <opaque_fragment>', 'outgoingLight *= mix(vec3(1.), vec3(1., .90, .88), 1. - mud);\n#include <opaque_fragment>');
  });
  const shell = new THREE.Mesh(parts.paint, paint); shell.castShadow = shell.receiveShadow = true; body.add(shell);

  // glass, plastics, chrome, louvres: one mesh
  const mirror = (p) => { p.fragmentShader = p.fragmentShader.replace('#include <common>', `#include <common>\n${STREET}`).replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n if (roughnessFactor < .3) { vec4 st = ${STREET_AT('normal')}; radiance = mix(radiance, st.rgb, st.a); }`); };
  const trimMat = shape(); trimMat.name = 'trim'; wrap(trimMat, mirror); const trim = new THREE.Mesh(parts.trim, trimMat); trim.castShadow = trim.receiveShadow = true; body.add(trim);

  // rear face: light bar, honeycomb, letters and plate in one shader
  const art = canvasTexture(1024, 512, (g) => { g.clearRect(0, 0, 1024, 512); g.fillStyle = '#e9e6dd'; g.beginPath(); g.roundRect(4, 4, 504, 248, 26); g.fill(); const sky = g.createLinearGradient(0, 0, 0, 252); sky.addColorStop(0, '#cfe6ee'); sky.addColorStop(0.55, '#f6efd9'); sky.addColorStop(1, '#f4cf9a'); g.fillStyle = sky; g.beginPath(); g.roundRect(14, 14, 484, 228, 20); g.fill(); g.fillStyle = 'rgba(240,150,80,.28)'; g.beginPath(); g.arc(256, 140, 60, 0, 7); g.fill(); g.fillStyle = '#1d3e58'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 118px "Arial Narrow", "Helvetica Neue", Arial, sans-serif'; g.fillText('SOL 305', 256, 142, 440); g.font = '700 30px Arial, sans-serif'; g.fillStyle = '#b5482f'; g.fillText('SUNNY COAST', 256, 44); g.fillStyle = '#50606a'; for (const [x, y] of [[50, 40], [462, 40], [50, 216], [462, 216]]) { g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); } g.fillStyle = '#fff'; g.font = '900 104px Arial, "Helvetica Neue", sans-serif'; g.letterSpacing = '26px'; g.lineWidth = 5; g.strokeStyle = g.fillStyle; g.strokeText('VELASTRA', 525, 380); g.fillText('VELASTRA', 525, 380); g.letterSpacing = '0px'; });
  const face = new THREE.MeshStandardMaterial({ roughness: 0.4 }); face.name = 'face';
  wrap(face, (p) => {
    Object.assign(p.uniforms, { uBrake, tArt: { value: art } });
    p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPart, aOpen; varying float vPart, vOpen; varying vec2 vQ; varying vec3 vOb;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPart = aPart; vQ = uv; vOb = position; vOpen = aOpen;');
    p.fragmentShader = p.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vPart, vOpen; varying vec2 vQ; varying vec3 vOb; uniform float uBrake; uniform sampler2D tArt; float hexd(vec2 p){ p = abs(p); return max(dot(p, normalize(vec2(1., 1.7320508))), p.x); } ${STREET}`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        float rgh = .35, mtl = 0.; vec3 em = vec3(0.);
        if (vPart < .5) { // one lamp across the tail: framed and hatched at the ends, a slim dark bar between them
          float x = abs(vOb.x), y = vOb.y + .012 * pow(x / .9, 2.), w = fwidth(y) + 1e-4, lo = mix(.640, .615, smoothstep(.625, .660, x)), d = min(min(y - lo, .706 - y), .917 - x), ends = smoothstep(.30, .62, x);
          float rim = smoothstep(.0015, .0015 + w, d) * smoothstep(.0095 + w, .0095, d) * mix(.16, 1., ends), cut = abs(fract((x - y * .55) * 27.) - .5), ww = fwidth(x) * 27.; float hatch = smoothstep(.17 - ww, .17 + ww, cut) * smoothstep(.014, .014 + w, d) * smoothstep(.34, .66, x);
          float chip = smoothstep(.0045 + w, .0045, abs(y - .672)) * max(smoothstep(.012, .0, abs(x - .20) - .055), 0.);
          diffuseColor.rgb = mix(vec3(.085, .003, .004), vec3(.02), chip * .8); em = (vec3(1.0, .045, .025) * (rim + hatch * .62) + vec3(.085, .002, .002)) * (.70 + 2.3 * uBrake); em += vec3(1., .35, .22) * (rim + hatch) * uBrake * .55; rgh = .10; }
        else if (vPart < 1.5) { // honeycomb
          vec2 q = vOb.xy * 40.; const vec2 s = vec2(1., 1.7320508); vec4 hc = floor(vec4(q, q - vec2(.5, 1.)) / s.xyxy) + .5; vec4 h = vec4(q - hc.xy * s, q - (hc.zw + .5) * s); vec2 c = dot(h.xy, h.xy) < dot(h.zw, h.zw) ? h.xy : h.zw; float d = hexd(c), w = fwidth(d) + 1e-4, hole = smoothstep(.40 + w, .40 - w, d); hole = mix(hole, .68, clamp(w * 2.2 - .4, 0., 1.));
          float lit = .55 + .9 * smoothstep(-.1, .5, dot(normalize(c + 1e-4), vec2(0., -1.)) * smoothstep(.2, .45, d)); diffuseColor.rgb = mix(vec3(.080, .083, .088) * lit, vec3(.002), hole) * mix(.35, 1., vOpen); rgh = mix(.36, 1., hole); }
        else { vec4 a = texture2D(tArt, vPart < 2.5 ? vec2(vQ.x * .5, .5 + vQ.y * .5) : vec2(vQ.x, .14 + vQ.y * .24)); if (a.a < .4) discard; diffuseColor.rgb = a.rgb; rgh = vPart < 2.5 ? .45 : .2; mtl = vPart < 2.5 ? 0. : .6; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rgh;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mtl;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += em;')
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n if (vPart < .5) { vec4 st = ${STREET_AT('normal')}; radiance = mix(radiance, st.rgb, st.a) * .8; }`);
  });
  const rear = new THREE.Mesh(parts.face, face); rear.receiveShadow = true; body.add(rear);
  const fog = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.048, 0.03).translate(0, 0.236, 2.068), wrap(Object.assign(new THREE.MeshStandardMaterial({ color: 0x400000, emissive: 0xc80a04, emissiveIntensity: 0.8 }), { name: 'fog' }))); body.add(fog);

  // wheels
  const wm = shape(); wm.name = 'wheel'; wrap(wm, mirror); const wheels = new THREE.InstancedMesh(parts.wheel, wm, 4); wheels.frustumCulled = false; wheels.castShadow = wheels.receiveShadow = true; wheels.instanceMatrix.setUsage(THREE.DynamicDrawUsage); root.add(wheels);
  // what little light gets under the car: the cascades are too coarse for that
  const under = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 5.4).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, uniforms: { uK: { value: 1 } }, vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 vP; uniform float uK; void main(){ vec2 q = max(abs(vP) - vec2(.70, 1.75), 0.); gl_FragColor = vec4(0., 0., 0., uK * .80 * smoothstep(.78, 0., length(q))); }' })); under.renderOrder = 22; under.name = 'under'; root.add(under);
  return { root, body, wheels, uBrake, uDirt, uWet, fog, under };
}
