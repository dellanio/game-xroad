import * as THREE from 'three';
import { NOISE, canvasTexture } from '../core/bake.js';
import { Shape } from '../core/geo.js';
import { STREET, STREET_AT } from '../core/street.js';
import { BODY_GLSL, addBody, addWheel, bodyPoint, bodyUniforms, station as S } from './loft.js';

// The hero car: wide mid-engine wedge, about 4.4 m. Model origin is on the ground, between the axles; the nose looks at -Z.
export const HERO = { front: -1.29, rear: 1.29, track: 0.795, trackR: 0.795, r: 0.345, widthF: 0.25, widthR: 0.33 };

const KEYS = [
  S(-2.24, 0.62, 0.27, 0.36, 0.52, 0.455, 0.42, 0.468, 0.28, 0.475, 0.478), S(-2.16, 0.78, 0.20, 0.36, 0.64, 0.50, 0.48, 0.505, 0.30, 0.51, 0.512), S(-1.95, 0.905, 0.15, 0.37, 0.73, 0.60, 0.51, 0.565, 0.30, 0.565, 0.567),
  S(-1.62, 0.955, 0.14, 0.39, 0.765, 0.73, 0.52, 0.62, 0.31, 0.615, 0.618), S(-1.29, 0.972, 0.15, 0.40, 0.77, 0.785, 0.53, 0.675, 0.33, 0.665, 0.668), S(-0.98, 0.955, 0.15, 0.40, 0.78, 0.765, 0.58, 0.72, 0.38, 0.715, 0.735),
  S(-0.62, 0.935, 0.14, 0.40, 0.80, 0.735, 0.68, 0.765, 0.52, 0.915, 0.935), S(-0.28, 0.925, 0.14, 0.40, 0.815, 0.725, 0.71, 0.78, 0.545, 1.065, 1.085), S(0.08, 0.93, 0.14, 0.41, 0.825, 0.735, 0.715, 0.79, 0.55, 1.115, 1.135),
  S(0.42, 0.955, 0.14, 0.42, 0.85, 0.790, 0.705, 0.800, 0.520, 1.098, 1.075), S(0.80, 1.000, 0.15, 0.46, 0.880, 0.865, 0.680, 0.835, 0.500, 1.045, 0.94), S(1.29, 1.025, 0.17, 0.50, 0.890, 0.912, 0.670, 0.868, 0.500, 0.955, 0.84),
  S(1.68, 1.010, 0.20, 0.51, 0.885, 0.888, 0.700, 0.872, 0.54, 0.880, 0.850), S(1.98, 0.975, 0.24, 0.50, 0.84, 0.85, 0.74, 0.850, 0.62, 0.853, 0.852), S(2.13, 0.955, 0.30, 0.52, 0.845, 0.825, 0.74, 0.842, 0.62, 0.850, 0.852), S(2.19, 0.93, 0.34, 0.53, 0.83, 0.80, 0.73, 0.818, 0.62, 0.825, 0.827),
];

/** Plan view of nose and tail: the ends are drawn as straight stations and bent here, together with everything that sits on them. */
const ramp = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const bend = (x, z) => (z > 0 ? z - 0.20 * (Math.abs(x) / 0.95) ** 3.4 * ramp(1.35, 2.19, z) : z + 0.40 * (Math.abs(x) / 0.92) ** 2.4 * ramp(-1.15, -2.24, z));

const keepSharp = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a = 0.;'); }; // alpha 0 = no motion blur
const wrap = (m, fn) => { const old = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { old?.call(m, s, r); fn?.(s); keepSharp(s); }; m.customProgramCacheKey = () => 'hero-' + m.name; return m; };

export function createHeroModel({ shape, envIntensity = 0.62 }) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); // `body` rolls and pitches, wheels stay on the ground
  const uBrake = { value: 0 }, uDirt = { value: 0 }, uWet = { value: 0 };

  // painted bodywork
  const s = new Shape(); addBody(s, KEYS, { nz: 110, nv: 7, bend });
  const paint = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.34, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.035, envMapIntensity: envIntensity }); paint.name = 'paint';
  const uni = bodyUniforms({ side: [-0.56, 0.44, 99, 99], slant: [0.30, -0.16], screen: [-0.95, -0.30, 99, 99], doors: [-0.72, 0.50, 99], wheels: [HERO.front, HERO.rear], r: HERO.r });
  wrap(paint, (p) => {
    Object.assign(p.uniforms, uni, { uDirt, uWet });
    p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOb; varying vec2 vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOb = position; vQ = uv;');
    p.fragmentShader = p.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vOb; varying vec2 vQ; uniform float uDirt, uWet; ${NOISE} ${BODY_GLSL} ${STREET}`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        if (inArch(vOb, vQ, .5) || (vQ.x > 1.5 && abs(vOb.x) > .64 && vOb.y < .37 + .11 * smoothstep(.64, .84, abs(vOb.x)))) discard; vec3 mk = bodyMask(vOb, vQ); float glass = mk.x, coat = 1.;
        // air intake behind the door, vents on the nose, black sill
        float intake = box1(vQ.x + (vQ.y - 3.) * .10, .56, .80) * box1(vQ.y, 1.7, 3.7), nose = box1(abs(vOb.x), .30, .66) * box1(vQ.x + abs(vOb.x) * .1, -2.17, -2.03) * step(4., vQ.y), sill = smoothstep(.62, .5, vQ.y) * step(vQ.x, 2.05); { float lip = .335 + .10 * pow(min(abs(vOb.x) / .88, 1.), 3.2); sill = max(sill, step(1.86, vQ.x) * smoothstep(lip + .006, lip - .006, vOb.y)); } // a red lip frames the honeycomb, black below it
        float lamp = step(vQ.x, -1.62) * step(3.6, vQ.y) * box1(vQ.x + abs(vOb.x) * .55, -1.45, -1.33) * box1(abs(vOb.x), .50, .84);
        float hood = line1(vQ.x, -.99, .005) * step(4.2, vQ.y) + line1(abs(vOb.x), .52 + (vQ.x + 1.) * .05, .004) * box1(vQ.x, -1.95, -.99) + line1(vQ.x, .455, .005) * step(4.5, vQ.y) + line1(vQ.x, 1.86, .005) * step(4.4, vQ.y);
        float flake = h21(floor(vOb.xz * 900.) + floor(vOb.y * 900.)); vec3 red = mix(vec3(.25, .0025, .002), vec3(.47, .006, .004), flake * .35 + .3);
        diffuseColor.rgb = red; float lz = clamp((vQ.x - .40) / 1.06, 0., 1.), louver = box1(vQ.x, .39, 1.46) * box1(abs(vOb.x), -1., (.355 + .085 * pow(lz, 1.5))) * step(5.5, vQ.y); float black = max(max(max(intake, nose), sill), louver); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.010, .011, .012), max(black, glass)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.75, .78, .8), lamp); diffuseColor.rgb *= 1. - .85 * clamp(max(mk.y, hood), 0., 1.) * (1. - glass);
        float mud = uDirt * smoothstep(.75, .15, vOb.y + .25 * fbm(vOb.zy * 5., 999.)) * smoothstep(.25, .6, fbm(vOb.zy * 9. + vOb.x, 999.)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .34, .23), mud * .75); coat = (1. - black * .8) * (1. - mud); { float ry = vOb.y - .012 * pow(abs(vOb.x) / .87, 2.), deepRear = step(2.02, vQ.x) * smoothstep(.93, .90, abs(vOb.x)); diffuseColor.rgb *= 1. - .72 * deepRear * smoothstep(.664, .674, ry) * smoothstep(.786, .764, ry); } // the lamps sit in a groove across the tail
        float drops = uWet * smoothstep(.62, .7, vn(vOb.zy * 60. + vOb.x * 40., 9999.)) * .5;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(roughness, .55, black), .04, max(glass, lamp)); roughnessFactor = mix(roughnessFactor, .9, mud); roughnessFactor = mix(roughnessFactor, .08, drops);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = .28 * (1. - max(black, glass)) + lamp * .5;')
      .replace('#include <clearcoat_normal_fragment_begin>', '#include <clearcoat_normal_fragment_begin>\n#ifdef USE_CLEARCOAT\n clearcoatNormal = normalize(clearcoatNormal + drops * .25 * (vec3(vn(vOb.zy * 60., 999.), vn(vOb.zy * 60. + 9., 999.), 0.) - .5));\n#endif')
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n clearcoatRadiance = mix(clearcoatRadiance, st.rgb, st.a); radiance = mix(radiance, st.rgb * .8, st.a * .7);')
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\nmaterial.clearcoat *= coat; vec4 st = ${STREET_AT('clearcoatNormal')}; material.clearcoatF90 = mix(.42, .95, st.a); material.specularF90 = .40; // the chase camera sees the deck at a flat angle, where real lacquer would only show sky`)
      .replace('#include <opaque_fragment>', 'outgoingLight *= mix(vec3(1.), vec3(1., .74, .68), .8 * (1. - max(black, glass)) * (1. - lamp) * (1. - mud)); // the sky must not wash the red out\n#include <opaque_fragment>');
  });
  const shell = new THREE.Mesh(s.build(), paint); shell.castShadow = shell.receiveShadow = true; body.add(shell);

  // everything that is not paint: one mesh
  const t = new Shape(), at = (z, v) => bodyPoint(KEYS, z, v);
  t.look('#08090a', { rough: 0.95 }); t.box(1.2, 0.05, 4.0, 0, 0.16, 0); t.box(1.24, 0.28, 0.06, 0, 0.38, 2.08); for (const k of [-1, 1]) { t.box(0.03, 0.09, 0.44, k * 0.865, 0.455, 1.90); t.box(0.34, 0.03, 0.62, k * 0.76, 0.515, 1.85); t.box(0.34, 0.10, 0.03, k * 0.76, 0.46, 2.03); t.box(0.03, 0.17, 0.46, k * 0.625, 0.37, 1.88); }
  // louvers between the buttresses
  const L0 = [0.40, 1.092], L1 = [1.46, 0.880]; const wide = (k) => 0.355 + 0.085 * k ** 1.5, lv = (k) => [L0[0] + (L1[0] - L0[0]) * k, L0[1] + (L1[1] - L0[1]) * k, wide(k)]; const tilt = Math.atan2(L0[1] - L1[1], L1[0] - L0[0]);
  t.look('#050607', { rough: 0.6 }); for (let i = 0; i < 6; i++) { const [z, y, w] = lv(i / 6), [z2, y2, w2] = lv((i + 1) / 6), d = 0.02 - 0.015 * (i / 6); t.mesh([[-w, y - d, z], [w, y - d, z], [w2, y2 - d, z2], [-w2, y2 - d, z2]], [[0, 2, 1], [0, 3, 2]]); }
  t.look('#16191b', { rough: 0.32, metal: 0.35 }); for (let i = 0; i < 12; i++) { const [z, y, w] = lv((i + 0.5) / 12); t.at(0, y + 0.024, z, tilt - 0.34, 0, 0, (q) => q.slab(w * 2 - 0.03, 0.012, 0.080, 0.005, 0, 0, 0)); }
  for (const k of [-1, 1]) t.tube([0, 0.2, 0.4, 0.6, 0.8, 1].map((q) => { const [z, y, w] = lv(q); return [k * w, y + 0.012 + 0.006 * q, z]; }), 0.017, 6, 14); t.bar([-wide(0), L0[1] + 0.012, L0[0]], [wide(0), L0[1] + 0.012, L0[0]], 0.017, 6); t.bar([-wide(1), L1[1] + 0.018, L1[0]], [wide(1), L1[1] + 0.018, L1[0]], 0.017, 6); t.bar([0, L0[1] + 0.02, L0[0]], [0, L1[1] + 0.03, L1[0]], 0.011, 5);
  // mirrors
  for (const k of [-1, 1]) { t.look('#101214', { rough: 0.35 }); t.bar([k * 0.74, 0.80, -0.56], [k * 0.90, 0.885, -0.52], 0.022); t.at(k * 0.985, 0.915, -0.51, 0, k * 0.16, k * 0.10, (q) => { q.look('#0d0f11', { rough: 0.16 }); q.slab(0.225, 0.112, 0.10, 0.045, 0, 0, 0); q.look('#c3ced4', { rough: 0.05, metal: 1 }); q.slab(0.185, 0.078, 0.012, 0.03, 0, 0, 0.048); }); }
  // exhausts: two pairs beside the plate
  for (const x of [-0.425, -0.275, 0.275, 0.425]) { t.look('#a9aeb1', { rough: 0.16, metal: 1 }); t.lathe([[0.066, -0.10], [0.070, -0.02], [0.071, 0.045], [0.067, 0.060], [0.058, 0.055], [0.053, 0.03], [0.051, -0.02]], 26, x, 0.478, 2.235, Math.PI / 2, 0, 0); t.look('#17181a', { rough: 0.9 }); t.look('#020202', { rough: 1 }); t.add(new THREE.CircleGeometry(0.054, 20), x, 0.478, 2.243); }
  // diffuser
  t.look('#2b2d30', { rough: 0.42 }); t.mesh([[-0.68, 0.345, 2.20], [0.68, 0.345, 2.20], [0.62, 0.30, 2.23], [-0.62, 0.30, 2.23], [-0.58, 0.17, 1.72], [0.58, 0.17, 1.72]], [[0, 2, 1], [0, 3, 2], [3, 5, 2], [3, 4, 5]]); for (const x of [-0.56, -0.38, -0.19, 0.19, 0.38, 0.56]) t.mesh([[x - 0.008, 0.335, 2.235], [x - 0.008, 0.20, 2.19], [x - 0.008, 0.13, 1.8], [x - 0.008, 0.3, 1.8], [x + 0.008, 0.335, 2.235], [x + 0.008, 0.20, 2.19], [x + 0.008, 0.13, 1.8], [x + 0.008, 0.3, 1.8]], [[0, 1, 2], [0, 2, 3], [4, 6, 5], [4, 7, 6], [0, 4, 5], [0, 5, 1]]);
  t.box(1.75, 0.025, 0.30, 0, 0.145, -2.05); t.look('#e9eef2', { rough: 0.1, metal: 0.2 }); for (const k of [-1, 1]) t.box(0.26, 0.018, 0.02, k * 0.62, 0.47, -2.13, 0, k * -0.35, 0); t.look('#c9ccce', { rough: 0.2, metal: 0.9 }); t.cyl(0.035, 0.035, 0.008, -0.84, 0.80, 1.05, 14, 0, 0, 1.2);
  for (let i = 0; i < t.p.length; i += 3) t.p[i + 2] = bend(t.p[i], t.p[i + 2]); // follow the plan curve of the body
  t.look('#090a0b', { rough: 0.95 }); for (const z of [HERO.front, HERO.rear]) for (const k of [-1, 1]) t.cyl(HERO.r + 0.04, HERO.r + 0.04, 0.2, k * 0.52, HERO.r - 0.005, z, 22, 0, 0, Math.PI / 2);
  // wheel wells: from deep inside to just behind the edge of the arch, wherever the body is at that height
  const skin = (z, y) => { let best = 9, x = 0.8; for (let v = 0.2; v < 4.6; v += 0.1) { const [X, Y] = bodyPoint(KEYS, z, v); if (Math.abs(Y - y) < best) { best = Math.abs(Y - y); x = X; } } return x; };
  for (const zc of [HERO.front, HERO.rear]) for (const k of [-1, 1]) { const pts = [], faces = [], n = 26, R0 = HERO.r + 0.058; for (let i = 0; i <= n; i++) { const a = -0.55 + (i / n) * (Math.PI + 1.1), y = Math.max(0.15, HERO.r + Math.sin(a) * R0), z = zc + Math.cos(a) * R0, x = skin(z * 2 - bend(0.92, z), y) - 0.014; pts.push([k * 0.42, y, z], [k * x, y, z]); if (i) { const b = i * 2; faces.push([b - 2, b - 1, b + 1], [b - 2, b + 1, b]); } } t.mesh(pts, faces, true); }
  const mirror = (p) => { p.fragmentShader = p.fragmentShader.replace('#include <common>', `#include <common>\n${STREET}`).replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n if (roughnessFactor < .3) { vec4 st = ${STREET_AT('normal')}; radiance = mix(radiance, st.rgb, st.a); }`); };
  const trimMat = shape(); trimMat.name = 'trim'; wrap(trimMat, mirror); const trim = new THREE.Mesh(t.build(), trimMat); trim.castShadow = trim.receiveShadow = true; body.add(trim);

  // rear face: light bar, honeycomb, letters and plate in one shader
  const art = canvasTexture(1024, 512, (g) => { g.clearRect(0, 0, 1024, 512); g.fillStyle = '#e9e6dd'; g.beginPath(); g.roundRect(4, 4, 504, 248, 26); g.fill(); const sky = g.createLinearGradient(0, 0, 0, 252); sky.addColorStop(0, '#cfe6ee'); sky.addColorStop(0.55, '#f6efd9'); sky.addColorStop(1, '#f4cf9a'); g.fillStyle = sky; g.beginPath(); g.roundRect(14, 14, 484, 228, 20); g.fill(); g.fillStyle = 'rgba(240,150,80,.28)'; g.beginPath(); g.arc(256, 140, 60, 0, 7); g.fill(); g.fillStyle = '#1d3e58'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 118px "Arial Narrow", "Helvetica Neue", Arial, sans-serif'; g.fillText('SOL 305', 256, 142, 440); g.font = '700 30px Arial, sans-serif'; g.fillStyle = '#b5482f'; g.fillText('SUNNY COAST', 256, 44); g.fillStyle = '#50606a'; for (const [x, y] of [[50, 40], [462, 40], [50, 216], [462, 216]]) { g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); } g.fillStyle = '#fff'; g.font = '900 104px Arial, "Helvetica Neue", sans-serif'; g.letterSpacing = '26px'; g.lineWidth = 5; g.strokeStyle = g.fillStyle; g.strokeText('VELASTRA', 525, 380); g.fillText('VELASTRA', 525, 380); g.letterSpacing = '0px'; });
  const face = new THREE.MeshStandardMaterial({ roughness: 0.4 }); face.name = 'face';
  wrap(face, (p) => {
    Object.assign(p.uniforms, { uBrake, tArt: { value: art } });
    p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPart; varying float vPart; varying vec2 vQ; varying vec3 vOb;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPart = aPart; vQ = uv; vOb = position;');
    p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vPart; varying vec2 vQ; varying vec3 vOb; uniform float uBrake; uniform sampler2D tArt; float hexd(vec2 p){ p = abs(p); return max(dot(p, normalize(vec2(1., 1.7320508))), p.x); }')
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        float rgh = .35, mtl = 0.; vec3 em = vec3(0.);
        if (vPart < .5) { // light bar
          float x = abs(vOb.x), y = (vQ.y - .5) * .086, w = fwidth(vOb.x) * 1.1 + 1e-4; vec2 hb = vec2(.262 - y * .5, .0345), bq = abs(vec2(x - .620, y)) - hb + .014; float box = length(max(bq, 0.)) + min(max(bq.x, bq.y), 0.) - .014; float line = abs(y + .012) - .0042; if (box > 0. && (line > 0. || x > .40)) discard; float inside = step(box, 0.); float rimv = max(smoothstep(-.0085 - w, -.0085 + w, box) * inside, (1. - inside) * .55); float seg = abs(fract((x - y * .55) * 27.) - .5); float slab = inside * smoothstep(.17 - w * 27., .17 + w * 27., seg) * smoothstep(-.0125, -.0165, box) * mix(.45, 1., smoothstep(.38, .60, x));
          diffuseColor.rgb = vec3(.05, .002, .003); em = (vec3(1.0, .045, .025) * (rimv * 1.0 + slab * .80) + vec3(.10, .002, .002)) * (.70 + 2.3 * uBrake); em += vec3(1., .35, .22) * (rimv + slab) * uBrake * .55; rgh = .12; }
        else if (vPart < 1.5) { // honeycomb
          vec2 q = vOb.xy * 34.; const vec2 s = vec2(1., 1.7320508); vec4 hc = floor(vec4(q, q - vec2(.5, 1.)) / s.xyxy) + .5; vec4 h = vec4(q - hc.xy * s, q - (hc.zw + .5) * s); vec2 c = dot(h.xy, h.xy) < dot(h.zw, h.zw) ? h.xy : h.zw; float d = hexd(c), w = fwidth(d) + 1e-4, hole = smoothstep(.41 + w, .41 - w, d); hole = mix(hole, .7, clamp(w * 2.5 - .4, 0., 1.)); diffuseColor.rgb = mix(vec3(.075, .078, .083), vec3(.003), hole) * mix(1., .22, smoothstep(.62, .96, vQ.y)); float ed = min(min(vQ.y, 1. - vQ.y) * .19, .88 - abs(vOb.x)); if (ed < .010) { diffuseColor.rgb = vec3(.012); hole = 0.; } rgh = mix(.38, 1., hole); }
        else { vec4 a = texture2D(tArt, vQ); if (a.a < .4) discard; diffuseColor.rgb = a.rgb; rgh = vPart < 2.5 ? .45 : .2; mtl = vPart < 2.5 ? 0. : .6; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rgh;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mtl;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += em;');
  });
  const P = [], N = [], U = [], K = [], I = [];
  const strip = (part, n, fn) => { const b = P.length / 3; for (let i = 0; i <= n; i++) for (const e of [0, 1]) { const [x, y, z, nx = 0] = fn(i / n, e); P.push(x, y, z); const l = Math.hypot(nx, 1); N.push(nx / l, 0, 1 / l); U.push(i / n, e); K.push(part); } for (let i = 0; i < n; i++) { const a = b + i * 2; I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } };
  const curve = (x) => bend(x, 2.19) + 0.012, lean = (x) => Math.sign(x) * 0.72 * (Math.abs(x) / 0.95) ** 2.4;
  strip(0, 36, (u, e) => { const x = (u * 2 - 1) * 0.90; return [x, 0.672 + 0.086 * e + 0.012 * (x / 0.87) ** 2, curve(x), lean(x)]; });
  strip(1, 30, (u, e) => { const x = (u * 2 - 1) * 0.88, k = Math.pow(Math.abs(x) / 0.88, 3.2); return [x, e ? 0.588 + 0.02 * k : 0.385 + 0.10 * k, curve(x) - 0.002, lean(x)]; });
  const quad = (part, x0, x1, y0, y1, z, [u0, v0, u1, v1]) => { const b = P.length / 3; for (const [x, y, u, v] of [[x0, y0, u0, v0], [x1, y0, u1, v0], [x1, y1, u1, v1], [x0, y1, u0, v1]]) { P.push(x, y, z); N.push(0, 0, 1); U.push(u, v); K.push(part); } I.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  quad(2, -0.17, 0.17, 0.395, 0.56, 2.222, [0, 0.5, 0.5, 1]); quad(3, -0.245, 0.245, 0.594, 0.664, 2.207, [0, 0.14, 1, 0.38]);
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); fg.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); fg.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); fg.setAttribute('aPart', new THREE.Float32BufferAttribute(K, 1)); fg.setIndex(I);
  const rear = new THREE.Mesh(fg, face); rear.receiveShadow = true; body.add(rear);
  const fog = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.022, 0.018, 6).rotateX(Math.PI / 2).scale(1.35, 0.7, 1).translate(0, 0.305, 2.235), wrap(Object.assign(new THREE.MeshStandardMaterial({ color: 0x400000, emissive: 0xc80a04, emissiveIntensity: 0.8 }), { name: 'fog' }))); body.add(fog);

  // wheels
  const ws = new Shape(); addWheel(ws, { spokes: 5, rim: '#8d9296', dark: true }); const wm = shape(); wm.name = 'wheel'; wrap(wm, (p) => { p.fragmentShader = p.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n { float rr = length(vOb.yz), ww = max(fwidth(vOb.x), 1e-4); if (rr > .93 && vMat.z < .1) { float gv = abs(fract(vOb.x * 9.5 + .5) - .5) / 9.5; diffuseColor.rgb = mix(vec3(.028), vec3(.125, .122, .118), smoothstep(.010 - ww, .010 + ww, gv)); } }'); });
  const wheels = new THREE.InstancedMesh(ws.build(), wm, 4); wheels.frustumCulled = false; wheels.castShadow = wheels.receiveShadow = true; wheels.instanceMatrix.setUsage(THREE.DynamicDrawUsage); root.add(wheels);
  // what little light gets under the car: the cascades are too coarse for that
  const under = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 5.4).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, uniforms: { uK: { value: 1 } }, vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 vP; uniform float uK; void main(){ vec2 q = max(abs(vP) - vec2(.62, 1.75), 0.); gl_FragColor = vec4(0., 0., 0., uK * .80 * smoothstep(.78, 0., length(q))); }' })); under.renderOrder = 22; under.name = 'under'; root.add(under);
  return { root, body, wheels, uBrake, uDirt, uWet, fog, under };
}
