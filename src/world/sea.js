import * as THREE from 'three';
import { BEACH, DEEP, FOG, SHORE, SUN, WATER_Y } from '../config.js';
import { SKY } from './sky.js';
import { SWASH } from './ground.js';

const f = (v) => Number(v).toFixed(4);
const SLOPE = (0.95 - WATER_Y) / (SHORE - BEACH);

export const waveHeight = (x, z, t) => {
  const k = Math.min(Math.max((x - SHORE) / 40, 0), 1);
  return k * (0.13 * Math.sin(x * 0.21 + t * 1.15 + Math.sin(z * 0.0349) * 1.4) + 0.05 * Math.sin(x * 0.12 + z * 0.314 + t * 1.6));
};

/** The sea: rolling swell, colour by depth, sky reflection, sun glitter and foam that follows the same swash as the wet sand. */
export function createSea({ scene, surfaces, sky }) {
  // fine rows by the shore, coarse out to the horizon
  const xs = []; for (let x = SHORE - 11; x < SHORE + 70; x += 1.5) xs.push(x); for (let s = 3, x = SHORE + 70; x < 7000; x += s, s *= 1.22) xs.push(x); xs.push(9000);
  const zs = []; for (let z = 0, s = 3; z < 7000; z += s, s *= z < 160 ? 1 : 1.2) zs.push(z); const all = [...zs.slice(1).reverse().map((z) => -z), ...zs];
  const pos = new Float32Array(xs.length * all.length * 3); let p = 0; for (const z of all) for (const x of xs) { pos[p++] = x; pos[p++] = 0; pos[p++] = z; }
  const idx = []; const w = xs.length; for (let r = 0; r < all.length - 1; r++) for (let c = 0; c < w - 1; c++) { const a = r * w + c; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);

  const uCar = { value: new THREE.Vector4(0, 0, 0, 0) }, uWake = { value: 0 }, uCarM = { value: new THREE.Matrix4() }, one = new THREE.Vector3(1, 1, 1); // x, z, yaw, how much it floats in the picture
  const material = new THREE.ShaderMaterial({ transparent: true, depthWrite: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
    uniforms: { ...sky.uniforms, tN: { value: surfaces.water.normal }, tW: { value: surfaces.water.color }, uSunCol: { value: new THREE.Color(SUN.color).multiplyScalar(SUN.intensity) }, uFog: { value: new THREE.Color(FOG.color) }, uCar, uWake, uCarM },
    vertexShader: /* glsl */`uniform float uTime; varying vec3 vW; ${SWASH}
      void main(){ vec3 q = (modelMatrix * vec4(position, 1.)).xyz; float k = clamp((q.x - ${f(SHORE)}) / 40., 0., 1.), near = exp(-dot(q.xz - cameraPosition.xz, q.xz - cameraPosition.xz) * 2e-5);
        float bed = ${f(WATER_Y)} + (${f(SHORE)} - q.x) * ${f(SLOPE)};
        float wave = k * (.13 * sin(q.x * .21 + uTime * 1.15 + sin(q.z * .0349066) * 1.4) + .05 * sin(q.x * .12 + q.z * .3141593 + uTime * 1.6));
        q.y = max(${f(WATER_Y)} + wave * near, bed + .035); vW = q; gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.); }`,
    fragmentShader: /* glsl */`varying vec3 vW; uniform sampler2D tN, tW; uniform vec3 uSunCol, uFog; uniform vec4 uCar; uniform float uWake; uniform mat4 uCarM; ${SKY} ${SWASH}
      void main(){
        vec3 toEye = cameraPosition - vW; float dist = length(toEye); vec3 V = toEye / dist; float x = vW.x - ${f(SHORE)};
        float depth = x < 0. ? .02 : x < ${f(DEEP - SHORE)} ? x * .034 : ${f((DEEP - SHORE) * 0.034)} + (x - ${f(DEEP - SHORE)}) * .07;
        vec2 u = vW.xz / 8.; float calm = smoothstep(0., 12., x);
        vec3 a = texture2D(tN, u + vec2(uTime * .030, uTime * .012)).xyz, b = texture2D(tN, u.yx * .53 + vec2(-uTime * .018, uTime * .022)).xyz, c = texture2D(tN, u * .125 + vec2(uTime * .006, -uTime * .004)).xyz;
        float farK = 1. / (1. + dist * .006); vec2 n2 = ((a.xy + b.xy - 1.) * farK * .85 + (c.xy - .5) * (.35 + .65 * farK)) * mix(.35, 1., calm);
        // slope of the swell that the vertices follow
        float sw = cos(vW.x * .21 + uTime * 1.15 + sin(vW.z * .0349066) * 1.4); n2.x -= sw * .10 * calm * farK;
        vec2 cq = vW.xz - uCar.xy; float cs = sin(uCar.z), cc = cos(uCar.z); cq = vec2(cq.x * cc - cq.y * cs, cq.x * cs + cq.y * cc); float churn = 0., carShade = 0., nearCar = uCar.w * step(dot(cq, cq), 1600.);
        if (nearCar > .01) { // chop beside and behind the car, its shadow and its colour on the water
          float behind = cq.y - 1.2, wide = 1.05 + max(behind, 0.) * .16; churn = nearCar * smoothstep(wide + .9, wide * .35, abs(cq.x)) * smoothstep(-3.6, -2.2, cq.y) * exp(-max(behind, 0.) * .085) * uWake; vec4 r1 = texture2D(tW, vW.xz / 2.3 + vec2(uTime * .11, 0.)), r2 = texture2D(tN, vW.xz / 1.7 - vec2(0., uTime * .16)); n2 += (r2.xy - .5) * 1.5 * churn; n2.x += sign(cq.x) * .55 * nearCar * uWake * exp(-pow((abs(cq.x) - wide - .35) * 2.2, 2.)) * smoothstep(-3., -1., cq.y) * exp(-max(behind, 0.) * .06) * (r1.r + .3);
          vec2 sh = cq - vec2(dot(uSun.xz, vec2(cc, -cs)), dot(uSun.xz, vec2(cs, cc))) / max(uSun.y, .2) * -.55; vec2 bx = max(abs(sh + n2 * .5) - vec2(.80, 1.95), 0.); carShade = nearCar * smoothstep(.62, .0, length(bx)); }
        vec3 N = normalize(vec3(n2.x, 1.35, n2.y)); vec3 R = reflect(-V, N); R.y = abs(R.y) + .015; R = normalize(R);
        float fres = .02 + .98 * pow(1. - max(dot(N, V), 0.), 5.); fres = min(fres, .40);
        // colour of the water column: clear, mint, turquoise, then the blue of the open sea
        vec3 body = mix(vec3(.10, .74, .64), vec3(.0, .66, .62), smoothstep(.1, 1.1, depth)); body = mix(body, vec3(.0, .50, .56), smoothstep(1.2, 5., depth)); body = mix(body, vec3(.004, .19, .40), smoothstep(150., 700., x)); body = mix(body, vec3(.012, .10, .25), smoothstep(700., 3000., x));
        float lit = .80 + .45 * (n2.x * -.7 + n2.y * -.2) + .22 * sw * calm * farK; float patchy = texture2D(tW, vW.xz / vec2(180., 240.)).g; body *= lit * mix(.80, 1.18, patchy);
        vec3 col = mix(body, skyColor(R) * vec3(.92, .97, 1.), fres);
        vec3 Hh = normalize(uSun + V); float nh = max(dot(N, Hh), 0.); col += uSunCol * (pow(nh, 420.) * 1.6 + pow(nh, 60.) * .05) * calm;
        float alpha = clamp(1. - exp(-depth * 4.4) + fres * .5, 0., 1.);
        if (nearCar > .01) { carShade *= 1. - .75 * smoothstep(1.6, 2.2, cq.y) * churn; col *= 1. - .62 * carShade; float red = nearCar * smoothstep(1.25, .55, abs(cq.x + n2.x * .8)) * smoothstep(1.7, 2.4, cq.y) * smoothstep(5.2, 2.6, cq.y); col = mix(col, vec3(.26, .012, .010), red * .45 * (1. - .5 * churn)); alpha = max(alpha, max(carShade * .55, red * .5)); vec3 lp = (uCarM * vec4(vW, 1.)).xyz; float keel = mix(-.33, -.12, smoothstep(1.5, 2.1, lp.z) * smoothstep(2.6, 2.2, abs(lp.z))); if (max(abs(lp.x) - (abs(lp.z) > .92 ? .60 : .95), abs(lp.z + .32) - 1.52) < 0. && lp.y > keel) discard; } // no water inside the bodywork
        // foam: the front of the last wave, lace behind it, and breakers rolling in
        float run = -swash(vW.z, uTime) - 3.2; float front = vW.x - ${f(SHORE)} - run;
        vec2 fu = vW.xz / 5.; float lace = texture2D(tW, fu + vec2(uTime * .02, 0.)).r, lace2 = texture2D(tW, fu * 2.3 - vec2(uTime * .015, .3)).r, grain = texture2D(tW, fu * 1.7).b;
        float edge = smoothstep(-.05, .12, front) * smoothstep(1.5 + 1.2 * lace, .1, front); float sheet = smoothstep(9., .5, front) * smoothstep(0., .3, front) * max(lace, lace2 * .8);
        float ph = vW.x * .21 + uTime * 1.15 + sin(vW.z * .0349066) * 1.4 + (texture2D(tW, vW.zz / vec2(60., 60.)).g - .5) * 1.6; float crest = pow(max(sin(ph) * .5 + .5, 0.), 9.), brk = smoothstep(62., 8., x) * smoothstep(0., 3., front);
        float gaps = smoothstep(.36, .60, texture2D(tW, vec2(vW.z / 70., floor(ph / 6.2832) * .37)).g); float roll = crest * brk * (.95 + .9 * lace) * gaps + smoothstep(.15, .85, sin(ph - 1.1) * .5 + .5) * brk * lace * .5 * gaps;
        float caps = smoothstep(.70, .80, texture2D(tW, vW.xz / vec2(38., 24.) + vec2(uTime * .01, 0.)).g) * lace2 * smoothstep(60., 160., x) * smoothstep(1400., 300., x);
        float solid = 0.; float foam = clamp(edge * 1.0 + sheet * .62 + roll * 1.15 + caps * .7, 0., 1.); if (nearCar > .01) { vec2 fw = vW.xz + (vec2(texture2D(tW, vW.xz / 6.3).g, texture2D(tW, vW.zx / 5.1).g) - .5) * 2.6; float w1 = texture2D(tW, fw / 2.7 + vec2(uTime * .05, uTime * .03)).r, w2 = texture2D(tW, fw / .83 - vec2(uTime * .07, 0.)).g, clump = texture2D(tW, fw / 3.1).g, lacework = smoothstep(.40, .70, w1 * .26 + w2 * .34 + clump * .42 + churn * .40 - .14); foam = max(foam, lacework * clamp(churn * 1.35, 0., 1.) * .92); float hull = length(max(abs(cq) - vec2(.97, 2.20), 0.)); solid = nearCar * uWake * smoothstep(.35, .05, hull); foam = max(foam, nearCar * uWake * smoothstep(.75, .10, hull + (w1 - .5) * .8 * smoothstep(.10, .55, hull))); } foam *= mix(.80 + .25 * grain, 1., solid);
        col = mix(col, vec3(.93, .97, .98) * (.92 + .16 * grain) * mix(vec3(1.), vec3(.40, .47, .52), carShade), foam); alpha = max(alpha, foam); alpha *= smoothstep(-.12, .06, front);
        float fog = 1. - exp(-pow(dist * .00020, 1.5)); col = mix(col, skyGradient(vec3(-V.x, .012, -V.z)) * vec3(.90, .96, 1.), fog);
        if (alpha < .004) discard; gl_FragColor = vec4(col, alpha); }` });
  const mesh = new THREE.Mesh(g, material); mesh.frustumCulled = false; mesh.renderOrder = 20; scene.add(mesh);
  return { mesh, car(hero) { const p = hero.now.p; uCarM.value.compose(p, hero.now.q, one).invert(); const wet = hero.wet ? 1 : 0; uCar.value.set(p.x, p.z, Math.atan2(-(2 * (hero.now.q.x * hero.now.q.z + hero.now.q.w * hero.now.q.y)), 1 - 2 * (hero.now.q.x ** 2 + hero.now.q.y ** 2)), Math.max(uCar.value.w * 0.94, wet)); uWake.value = Math.min(1, Math.hypot(hero.velocity.x, hero.velocity.z) / 9 + 0.12); }, update(z) { mesh.position.z = Math.round(z / 3) * 3; } };
}
