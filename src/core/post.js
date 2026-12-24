import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import * as THREE from 'three';
import { smooth } from '../config.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const quadOf = (fragmentShader, uniforms, extra = {}) => new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra }));

/**
 * One picture from four steps: the scene with 4x antialiasing, half-size occlusion, a soft glow for what is brighter than
 * white, and a last pass with speed blur, tone curve and vignette. The hero car writes 0 in alpha and is never blurred.
 */
export function createPost(renderer, scene, camera) {
  const gl = renderer.getContext();
  const half = { type: THREE.HalfFloatType, depthBuffer: false };
  const main = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) });
  const ao = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, format: THREE.RedFormat }), ao2 = ao.clone();
  const glow = [0, 1, 2].map(() => new THREE.WebGLRenderTarget(1, 1, half)), glowB = glow.map(() => new THREE.WebGLRenderTarget(1, 1, half));
  const size = new THREE.Vector2(), inv = new THREE.Matrix4(), prev = new THREE.Matrix4(), now = new THREE.Matrix4();
  const quality = { ao: true, bloom: true, blur: 14, scale: 1 };
  let first = true;

  const DEPTH = 'uniform sampler2D tDepth; uniform vec2 uNF; float linear(float d){ return uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); }';
  const uNF = { value: new THREE.Vector2(camera.near, camera.far) };
  const aoQuad = quadOf(/* glsl */`varying vec2 vUv; ${DEPTH} uniform vec2 uTan, uPx; uniform float uFocal;
    // half-size pixels sit between two full-size ones: read the middle of one of them, or rounding draws lines across the floor
    vec3 at(vec2 uv){ vec2 s = 2. / uPx; uv = (floor(uv * s - .25) + .5) / s; float z = linear(texture2D(tDepth, uv).x); return vec3((uv * 2. - 1.) * uTan * z, -z); }
    void main(){ float d = texture2D(tDepth, vUv).x; if (d >= 1.) { gl_FragColor = vec4(1.); return; } vec3 p = at(vUv); float z = -p.z; if (z > 130.) { gl_FragColor = vec4(1.); return; }
      vec3 l = p - at(vUv - vec2(uPx.x, 0.)), r = at(vUv + vec2(uPx.x, 0.)) - p, b = p - at(vUv - vec2(0., uPx.y)), t = at(vUv + vec2(0., uPx.y)) - p;
      vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t));
      float R = .85 + z * .012, rad = min(R * uFocal / z, .16); float a = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), occ = 0.;
      for (int i = 0; i < 10; i++) { float k = (float(i) + .5) / 10., th = a + float(i) * 2.39996; vec2 o = vec2(cos(th), sin(th)) * k * rad; o.x *= uPx.x / uPx.y; vec2 su = vUv + o; if (su.x < 0. || su.y < 0. || su.x > 1. || su.y > 1.) continue; vec3 v = at(vUv + o) - p; float dd = dot(v, v); occ += max(dot(v, n) - .025 - z * .0012, 0.) / (dd + .02) * max(1. - dd / (R * R), 0.); }
      gl_FragColor = vec4(clamp(1. - occ * R * .20, 0., 1.)); }`,
  { tDepth: { value: main.depthTexture }, uNF, uTan: { value: new THREE.Vector2() }, uPx: { value: new THREE.Vector2() }, uFocal: { value: 1 } });
  const blurAo = quadOf(/* glsl */`varying vec2 vUv; ${DEPTH} uniform sampler2D tA; uniform vec2 uD; void main(){ float z = linear(texture2D(tDepth, vUv).x), s = 0., w = 0.; for (int i = -3; i <= 3; i++) { vec2 u = vUv + uD * float(i); float zz = linear(texture2D(tDepth, u).x), k = max(0., 1. - abs(zz - z) / (.25 + z * .02)) + 1e-4; s += texture2D(tA, u).r * k; w += k; } gl_FragColor = vec4(s / w); }`,
    { tDepth: { value: main.depthTexture }, uNF, tA: { value: null }, uD: { value: new THREE.Vector2() } });
  const pick = quadOf('varying vec2 vUv; uniform sampler2D tA; uniform vec2 uPx; uniform float uCut; void main(){ vec3 c = vec3(0.); for (int i = 0; i < 4; i++) { vec3 t = texture2D(tA, vUv + (vec2(i & 1, i >> 1) * 2. - 1.) * uPx).rgb; if (!any(isnan(t))) c += clamp(t, 0., 12.) * .25; } float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * (uCut > 0. ? smoothstep(uCut, uCut + 1.2, l) : 1.), 1.); }',
    { tA: { value: null }, uPx: { value: new THREE.Vector2() }, uCut: { value: 0 } });
  const soft = quadOf('varying vec2 vUv; uniform sampler2D tA; uniform vec2 uD; void main(){ vec3 c = texture2D(tA, vUv).rgb * .227; c += (texture2D(tA, vUv + uD * 1.385).rgb + texture2D(tA, vUv - uD * 1.385).rgb) * .316; c += (texture2D(tA, vUv + uD * 3.23).rgb + texture2D(tA, vUv - uD * 3.23).rgb) * .0703; gl_FragColor = vec4(c, 1.); }',
    { tA: { value: null }, uD: { value: new THREE.Vector2() } });

  const last = quadOf(/* glsl */`#include <tonemapping_pars_fragment>
    varying vec2 vUv; uniform sampler2D tScene, tAo, tG0, tG1, tG2; ${DEPTH} uniform mat4 uInv, uPrev; uniform float uShutter, uSpeed, uAo, uGlow, uAspect; uniform int uN;
    vec4 tap(vec2 u){ vec4 s = texture2D(tScene, u); return any(isnan(s)) ? vec4(0.) : s; } // one bad pixel must not grow into a black block
    void main(){ float d = texture2D(tDepth, vUv).x; vec4 c0 = tap(vUv); vec4 w = uInv * vec4(vUv * 2. - 1., d * 2. - 1., 1.); vec4 q = uPrev * vec4(w.xyz / w.w, 1.); vec2 vel = (vUv - (q.xy / q.w * .5 + .5)) * uShutter;
      vec2 away = (vUv - vec2(.5, .47)) * vec2(1., .9); vel += away * uSpeed * smoothstep(.16, .75, length(away * vec2(uAspect * .62, 1.))) * (d < 1. ? 1. : .35); // tunnel feel at the edges
      float m = length(vel); vel *= .017 / (.017 + m); // long smears are held back so a slide still reads 
      vec3 col = c0.rgb; float n = 0.; vec3 sum = vec3(0.); if (uN > 0 && length(vel) > .0006) { float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5; j *= .8; for (int i = 0; i < uN; i++) { float t = (float(i) + .5 + j) / float(uN) - .5; vec4 s = tap(vUv + vel * t * 2.); sum += s.rgb * s.a; n += s.a; } if (n > .5) col = mix(c0.rgb, sum / n, clamp(c0.a, 0., 1.)); } // the edge of the car keeps its antialiasing
      float a = mix(1., texture2D(tAo, vUv).r, uAo); float lum = dot(col, vec3(.2126, .7152, .0722)); col *= mix(vec3(1.), pow(vec3(a), vec3(1.0, .96, .90)), smoothstep(3., .6, lum));
      col += (texture2D(tG0, vUv).rgb * .5 + texture2D(tG1, vUv).rgb * .3 + texture2D(tG2, vUv).rgb * .2) * uGlow;
      vec2 e = vUv - .5; col *= 1. - dot(e, e) * .30;
      gl_FragColor = vec4(col, 1.);
      gl_FragColor.rgb = ACESFilmicToneMapping(gl_FragColor.rgb);
      vec3 k = gl_FragColor.rgb; float g = dot(k, vec3(.2126, .7152, .0722)); k = mix(vec3(g), k, 1.10); gl_FragColor.rgb = clamp(k, 0., 1.);
      gl_FragColor = sRGBTransferOETF(gl_FragColor);
      gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00583)))) - .5) / 255.; }`,
  { tScene: { value: main.texture }, tAo: { value: ao.texture }, tG0: { value: glow[0].texture }, tG1: { value: glow[1].texture }, tG2: { value: glow[2].texture }, tDepth: { value: main.depthTexture }, uNF, uInv: { value: inv }, uPrev: { value: prev }, uShutter: { value: 0 }, uSpeed: { value: 0 }, uAo: { value: 1 }, uGlow: { value: 0.3 }, uAspect: { value: 1 }, uN: { value: 10 }, toneMappingExposure: { value: renderer.toneMappingExposure } },
  { toneMapped: false });
  // the bright beach eats the four samples along the edge of a dark car, so edges get a second pass once the picture has its final tones
  const ldr = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }), edges = quadOf(FXAAShader.fragmentShader, { tDiffuse: { value: ldr.texture }, resolution: { value: new THREE.Vector2() } }, { toneMapped: false });

  function resize() {
    renderer.getDrawingBufferSize(size);
    const w = Math.round(size.x * quality.scale), h = Math.round(size.y * quality.scale);
    main.setSize(w, h); ldr.setSize(w, h); edges.material.uniforms.resolution.value.set(1 / w, 1 / h); ao.setSize(w >> 1, h >> 1); ao2.setSize(w >> 1, h >> 1);
    glow.forEach((t, i) => { t.setSize(w >> (i + 1), h >> (i + 1)); glowB[i].setSize(w >> (i + 1), h >> (i + 1)); });
    aoQuad.material.uniforms.uPx.value.set(2 / w, 2 / h); last.material.uniforms.uAspect.value = w / h;
  }
  const run = (quad, target) => { renderer.setRenderTarget(target); quad.render(renderer); };

  function render(dt, speed) {
    renderer.setRenderTarget(main); renderer.render(scene, camera);
    now.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); inv.copy(now).invert(); if (first) { prev.copy(now); first = false; }
    const u = last.material.uniforms;
    if (quality.ao) {
      const t = Math.tan((camera.fov * Math.PI) / 360), a = aoQuad.material.uniforms; a.uTan.value.set(t * camera.aspect, t); a.uFocal.value = 0.5 / t; run(aoQuad, ao);
      const b = blurAo.material.uniforms; b.tA.value = ao.texture; b.uD.value.set(1.3 / ao.width, 0); run(blurAo, ao2); b.tA.value = ao2.texture; b.uD.value.set(0, 1.3 / ao.height); run(blurAo, ao);
    }
    u.uAo.value = quality.ao ? 1 : 0;
    if (quality.bloom) glow.forEach((t, i) => {
      const s = i ? glow[i - 1] : main, p = pick.material.uniforms; p.tA.value = s.texture; p.uPx.value.set(0.5 / s.width, 0.5 / s.height); p.uCut.value = i ? 0 : 1.9; run(pick, glowB[i]);
      const b = soft.material.uniforms; b.tA.value = glowB[i].texture; b.uD.value.set(1 / t.width, 0); run(soft, t); b.tA.value = t.texture; b.uD.value.set(0, 1 / t.height); run(soft, glowB[i]);
      const k = glow[i]; glow[i] = glowB[i]; glowB[i] = k; u[`tG${i}`].value = glow[i].texture;
    });
    u.uGlow.value = quality.bloom ? 0.32 : 0; u.uN.value = quality.blur;
    // a 1/180 s exposure, whatever the refresh rate
    u.uShutter.value = dt > 0 ? Math.min(0.0056 / dt, 1.2) : 0; u.uSpeed.value = 0.026 * smooth(18, 48, speed);
    u.toneMappingExposure.value = renderer.toneMappingExposure; run(last, ldr); run(edges, null); prev.copy(now);
  }
  void gl;
  return { render, resize, quality, target: main, cutScene() { first = true; }, shift(m) { prev.multiply(m); } };
}
