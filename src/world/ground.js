import * as THREE from 'three';
import { CHUNKS, CREST, CURB, FRONT, PARK_E, SHORE, WALK_E, WATER_Y } from '../config.js';
import { NOISE } from '../core/bake.js';
import { eastGeometry } from './terrain.js';

// Three surfaces: road, west pavement, and everything between the east kerb and the deep sea.
// All of them read world position, so nothing stretches and the paint on the road is sharp at any distance.

const HEAD = /* glsl */`
varying vec3 vW; varying vec3 vWN;
uniform float uTime;
${NOISE}
vec3 toLin(vec3 c){ return c * c * (c * .305306011 + .682171111) + c * .012522878; }
vec3 gCol; float gRough; vec3 gN;
/** two scales of the same texture, so that the repeat does not show */
vec4 dual(sampler2D t, vec2 p, float m){ vec4 a = texture2D(t, p), b = texture2D(t, p.yx * .37 + .31); return mix(a, b, m); }
vec3 bump(sampler2D t, vec2 p, float k){ vec3 n = texture2D(t, p).xyz * 2. - 1.; return vec3(n.x * k, 0., n.y * k); }
float line(float x, float c, float w){ float d = abs(x - c) - w, a = fwidth(x) * .75 + 1e-4; return 1. - smoothstep(-a, a, d); }
`;

function groundMaterial(uniforms, body, extra = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, ...extra });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vWN;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvWN = objectNormal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}\n${Object.keys(uniforms).filter((k) => k.startsWith('t')).map((k) => `uniform sampler2D ${k};`).join('\n')}`)
      .replace('#include <map_fragment>', `gN = vec3(0.); gRough = .9; ${body}\ndiffuseColor.rgb = gCol;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(mat3(viewMatrix) * normalize(normalize(vWN) + gN));');
  };
  // same code, different body: without a key of their own three would give all of them the first program
  m.customProgramCacheKey = () => body;
  return m;
}

/** Height of the swash: how far the last wave has run up the sand. Shared with the sea, so foam and wet sand agree. */
export const SWASH = /* glsl */`
float swash(float z, float t){ float a = sin(t * .55 + sin(z * .0261799) * 1.9 + z * .0130900), b = sin(t * .83 + z * .0523599 + 1.7); return a * 1.9 + b * .8 + .5 * sin(z * .2617994 + t * .3); }
`;

/** The same for the game: is there a film of water on the sand here? */
export const inSwash = (x, z, t) => x > SHORE - 9 && x - SHORE > -3.0 - (Math.sin(t * 0.55 + Math.sin(z * 0.0261799) * 1.9 + z * 0.01309) * 1.9 + Math.sin(t * 0.83 + z * 0.0523599 + 1.7) * 0.8 + 0.5 * Math.sin(z * 0.2617994 + t * 0.3));

export function createGround({ scene, surfaces, time }) {
  const S = surfaces;
  const road = groundMaterial({ uTime: time, tA: { value: S.asphalt.color }, tAN: { value: S.asphalt.normal } }, /* glsl */`
    vec2 p = vW.xz / 6.; float ax = abs(vW.x), m = smoothstep(.35, .65, vn(vW.xz / 7.5, 192.));
    vec4 a = dual(tA, p, m); gCol = mix(vec3(.128), toLin(a.rgb), .72) * vec3(1.035, 1.02, .985); gRough = a.a; gN = bump(tAN, p, .55) + bump(tAN, p.yx * .37 + .31, .3);
    float big = fbm(vW.xz / vec2(5., 22.5), 64.); gCol *= .72 + .56 * big;
    // polished wheel tracks, oil between them
    float lane = min(abs(ax - 1.85), abs(ax - 5.35)); float track = exp(-pow((lane - .78) / .24, 2.)), oil = exp(-pow(lane / .33, 2.));
    gCol *= 1. - .13 * track - .26 * oil * smoothstep(.35, .7, big); gRough -= .13 * track;
    // repaired patches with sealed borders
    vec2 pc = vec2(floor((vW.x + 9.4) / 3.6), floor(vW.z / 12.)); vec2 pf = vec2(fract((vW.x + 9.4) / 3.6), fract(vW.z / 12.)); float has = step(.68, h21(mod(pc, 120.) + 5.));
    vec2 lo = vec2(.12, .1 + .3 * h21(pc + 1.)), hi = vec2(.9, .5 + .4 * h21(pc + 2.)); vec2 q = min(pf - lo, hi - pf); float inside = has * step(0., min(q.x, q.y)); float rim = has * smoothstep(.02, .0, abs(min(q.x * 3.6, q.y * 12.)) - .02);
    gCol = mix(gCol, gCol * .56 + .003, inside); gCol = mix(gCol, vec3(.012), rim * .8); gRough = mix(gRough, .45, rim * .8);
    // skid marks, two and two, bending out of the lane
    vec2 sk = vec2(floor(vW.z / 48.), step(0., vW.x)); float sh = h21(mod(sk, 120.) + 11.), sz = fract(vW.z / 48.), sx = vW.x - (sk.y * 2. - 1.) * (1.85 + 3.5 * step(.5, sh)) - (sh - .5) * 3.2 * sz * sz; float skid = step(.42, fract(sh * 7.)) * smoothstep(.05 + sh * .3, .16 + sh * .3, sz) * smoothstep(.85, .55, sz) * (line(abs(sx), .78, .10) * (.55 + .45 * a.g)); gCol *= 1. - .52 * skid;
    // cracks sealed with tar
    float wob = fbm(vW.xz / vec2(2.5, 3.75), 384.); float tar = line(vW.x + (wob - .5) * 2.2, floor(h21(vec2(floor(vW.z / 60.), 3.)) * 4.) * 3.5 - 5.2, .022) * step(.45, fract(vW.z / 60. + .3)); gCol = mix(gCol, vec3(.012), tar * .85); gRough = mix(gRough, .4, tar);
    // paint
    float wear = smoothstep(.22, .55, fbm(vW.xz * 1.6, 2304.) + .24) * (.80 + .2 * a.g);
    float yellow = line(ax, .17, .065);
    float cz = abs(mod(vW.z, 120.) - 60.), cross = step(cz, 1.9) * step(ax, 8.9), near = step(cz, 6.);
    float dash = step(fract(vW.z / 9.), .36) * line(ax, 3.6, .065) * (1. - near);
    float solid = line(ax, 7.15, .06) * (1. - near), ticks = step(7.15, ax) * step(ax, 9.1) * line(mod(vW.z + 3., 6.), 3., .05) * (1. - near);
    float zebra = cross * smoothstep(.3 + fwidth(vW.x) * .7, .3 - fwidth(vW.x) * .7, abs(mod(vW.x + .6, 1.2) - .6)) * smoothstep(1.9, 1.86, cz); float stop = line(vW.z > 0. ? mod(vW.z, 120.) : mod(vW.z, 120.), vW.x > 0. ? 64.6 : 55.4, .2) * step(.4, ax) * step(ax, 7.1);
    float white = max(max(dash, max(solid, ticks)), max(zebra, stop));
    gCol = mix(gCol, vec3(.66, .66, .63), white * wear); gCol = mix(gCol, vec3(.74, .42, .035), yellow * (1. - near) * wear); gRough = mix(gRough, .62, max(white, yellow) * wear); gN *= 1. - .45 * max(white, yellow) * wear;
    // dust and leaves gathered along the kerb
    float gut = smoothstep(8.6, 9.4, ax); gCol = mix(gCol, vec3(.33, .28, .21) * (.6 + .6 * big), gut * .55);`);

  const walk = groundMaterial({ uTime: time, tP: { value: S.paving.color }, tPN: { value: S.paving.normal } }, /* glsl */`
    vec2 p = vW.xz / 3.; vec4 a = texture2D(tP, p); float big = fbm(vW.xz / 7.5, 192.); gCol = toLin(a.rgb) * (.82 + .3 * big); gRough = a.a; gN = bump(tPN, p, .5);
    // terrazzo with a dark diamond inlay under the arcade
    float in1 = step(vW.x, ${(FRONT - 0.25).toFixed(2)}); vec2 t = vW.xz / 1.2; vec2 r = vec2(t.x + t.y, t.x - t.y) * .5; float chk = mod(floor(r.x) + floor(r.y), 2.); vec3 c = cells(vW.xz * 26., 9999.);
    vec3 tz = mix(vec3(.62, .56, .47), vec3(.10, .27, .26), chk); tz = mix(tz, mix(vec3(.75, .68, .6), vec3(.35, .18, .14), step(.6, c.z)), smoothstep(.36, .2, c.x) * .6); vec2 g = abs(fract(r) - .5); tz *= mix(.6, 1., smoothstep(.495, .48, max(g.x, g.y)));
    gCol = mix(gCol, tz * (.8 + .3 * big), in1); gRough = mix(gRough, .34, in1); gN *= 1. - .85 * in1;
    float kerb = smoothstep(${(-CURB - 0.42).toFixed(2)}, ${(-CURB - 0.36).toFixed(2)}, vW.x); gCol = mix(gCol, vec3(.50, .49, .46) * (.75 + .5 * big), kerb); gN *= 1. - kerb;`);

  const east = groundMaterial({ uTime: time, tP: { value: S.paving.color }, tPN: { value: S.paving.normal }, tG: { value: S.grass.color }, tGN: { value: S.grass.normal }, tS: { value: S.sand.color }, tSN: { value: S.sand.normal }, tW: { value: S.water.color } }, /* glsl */`
    float n1 = fbm(vW.xz / 7.5, 192.), n2 = fbm(vW.xz / 1.5, 960.), n3 = vn(vW.xz / 30., 48.);
    vec2 ps = vW.xz / 4.; float dist = length(vViewPosition);
    vec4 s = dual(tS, ps, smoothstep(.3, .7, n1)); vec3 sand = toLin(s.rgb) * (.80 + .24 * n1 + .18 * n3); float flatK = smoothstep(160., 20., dist);
    vec3 sandN = (bump(tSN, ps, 1.) + bump(tSN, ps.yx * .37 + .31, .7)) * (.35 + .65 * flatK);
    vec4 g = dual(tG, vW.xz / 4., smoothstep(.35, .65, n1)); vec3 grass = toLin(g.rgb) * (.75 + .5 * n1); vec3 grassN = bump(tGN, vW.xz / 4., .8);
    vec4 q = texture2D(tP, vW.xz / 3.); vec3 pave = toLin(q.rgb) * vec3(1.0, .90, .88) * (.82 + .3 * n1); vec3 paveN = bump(tPN, vW.xz / 3., .5);
    float rd = abs(mod(vW.z, 120.) - 60.), prom = abs(vW.x - (32.5 + 1.6 * sin(vW.z * .02617994)));
    float path = max(smoothstep(3.72, 3.66, rd) * step(vW.x, ${(CREST + 0.25).toFixed(2)}), smoothstep(2.3, 2.24, prom)); float border = max(smoothstep(3.95, 3.9, rd) * step(vW.x, ${(CREST + 0.25).toFixed(2)}), smoothstep(2.52, 2.47, prom)) - path;
    float sandy = smoothstep(${(PARK_E - 4).toFixed(1)}, ${(PARK_E + 3).toFixed(1)}, vW.x + (n2 - .5) * 7. + (n1 - .5) * 6.); float bare = smoothstep(.60, .70, n2 * .6 + n1 * .5) * .7;
    vec3 dune = mix(sand, toLin(vec3(.62, .58, .38)) * (.7 + .6 * n2), smoothstep(.5, .68, n2) * .45 * smoothstep(${(PARK_E + 14).toFixed(1)}, ${(PARK_E + 8).toFixed(1)}, vW.x));
    gCol = mix(mix(grass, sand * vec3(.86, .80, .70), bare), dune, sandy); gN = mix(grassN * (1. - bare) + sandN * bare, sandN, sandy); gRough = .95;
    float side = step(vW.x, ${WALK_E.toFixed(2)}); path = max(path, side);
    float dusted = smoothstep(.55, .72, n2 + sandy * .25) * (1. - side) * .75; gCol = mix(gCol, mix(pave, sand, dusted), path); gN = mix(gN, paveN, path); gRough = mix(gRough, .82, path);
    gCol = mix(gCol, vec3(.55, .52, .46) * (.75 + .5 * n1), border * (1. - sandy * .6)); gN *= 1. - border;
    float kerb = smoothstep(${(CURB + 0.42).toFixed(2)}, ${(CURB + 0.36).toFixed(2)}, vW.x); gCol = mix(gCol, vec3(.50, .49, .46) * (.75 + .5 * n1), kerb); gN *= 1. - kerb;
    // raked lanes left by the beach tractor
    float lane = smoothstep(9., 7.5, abs(vW.x - 66. - 3. * sin(vW.z * .01308997))); gN.z += sin(vW.x * 34. + n2 * 2.) * .16 * lane * flatK;
    // wet sand: darker, smoother, and shiny where the last wave has just left
    float run = vW.x - (${SHORE.toFixed(1)} - 3.2 - swash(vW.z, uTime)); float damp = smoothstep(-12., -3., vW.x - ${(SHORE - 1).toFixed(1)} + (n1 - .5) * 4.), film = smoothstep(-1.6, 1.2, run);
    vec3 wetCol = sand * vec3(.40, .365, .33); gCol = mix(gCol, wetCol, damp); gRough = mix(gRough, .42, damp); gN *= 1. - .75 * damp; gRough = mix(gRough, .10, film); gN *= 1. - .8 * film;
    // light bent by the waves, on the bottom
    float under = smoothstep(${(WATER_Y - 0.05).toFixed(2)}, ${(WATER_Y - 0.5).toFixed(2)}, vW.y); vec2 cu = vW.xz / 6.; float ca = texture2D(tW, cu + vec2(uTime * .021, uTime * .013)).r * texture2D(tW, cu * 1.37 - vec2(uTime * .017, -uTime * .02)).r; gCol = mix(gCol, sand * vec3(.55, .56, .50) + ca * .55, under);`);
  // the shared function has to exist before the body uses it
  const withSwash = east.onBeforeCompile; east.onBeforeCompile = (s) => { withSwash(s); s.fragmentShader = s.fragmentShader.replace('vec3 gCol;', `${SWASH}\nvec3 gCol;`); };

  // Road and west pavement are the same everywhere: one long strip each, moved along with the player.
  const strip = (x0, x1, xs, y, material) => {
    const g = new THREE.PlaneGeometry(x1 - x0, 1800, xs, 30).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0, 0), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, y(p.getX(i)));
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, material); mesh.receiveShadow = true; mesh.frustumCulled = false; scene.add(mesh); return mesh;
  };
  const roadMesh = strip(-CURB, CURB, 12, (x) => 0.05 * (1 - (x / CURB) ** 2), road);
  const walkMesh = strip(-60, -CURB - 0.12, 4, () => 0.15, walk);
  const kerb = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 1800), new THREE.MeshStandardMaterial({ color: 0x9a968c, roughness: 0.9 })); kerb.position.set(-CURB - 0.05, 0.05, 0); kerb.receiveShadow = true; scene.add(kerb);

  const chunks = [];
  for (let i = 0; i < CHUNKS; i++) { const m = new THREE.Mesh(eastGeometry(i), east); m.receiveShadow = true; scene.add(m); chunks.push(m); }

  return {
    chunks,
    update(z) { const s = Math.round(z / 120) * 120; roadMesh.position.z = walkMesh.position.z = kerb.position.z = s; },
  };
}
