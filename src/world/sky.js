import * as THREE from 'three';
import { FOG, SUN } from '../config.js';
import { NOISE } from '../core/bake.js';

const cloudsUrl = new URL('../assets/clouds.webp', import.meta.url).href; // Node, which runs the driving tests, cannot import pictures

export const sunDir = new THREE.Vector3(...SUN.dir).normalize();

/** The sky as a function of direction. The dome, the sea and the reflections on the cars all call it. */
export const SKY = /* glsl */`
uniform sampler2D tClouds, tCirrus; uniform vec3 uSun; uniform float uTime;
vec3 skyGradient(vec3 d){ float h = max(d.y, 0.); vec3 c = mix(vec3(.50, .75, .90), vec3(.205, .47, .82), smoothstep(0., .22, h)); c = mix(c, vec3(.060, .205, .56), smoothstep(.10, .62, h)); c = mix(vec3(.70, .85, .93), c, smoothstep(-.01, .075, h)); 
  float s = max(dot(d, uSun), 0.); return c + vec3(1., .86, .66) * (.22 * pow(s, 9.) + .5 * pow(s, 90.)); }
vec4 cloudsAt(vec3 d){ float el = degrees(asin(clamp(d.y, -1., 1.))); vec2 uv = vec2(atan(d.x, -d.z) / 6.2831853 + uTime * .00016, el / 42.); vec2 dx = dFdx(uv), dy = dFdy(uv); dx.x = fract(dx.x + .5) - .5; dy.x = fract(dy.x + .5) - .5;
  vec4 c = textureGrad(tClouds, vec2(uv.x, clamp(uv.y, .001, .998)), dx, dy); c.rgb *= mix(vec3(.98, 1.03, 1.17), vec3(1.20, 1.15, 1.07), smoothstep(.42, .92, c.g)); c.a *= step(-.001, uv.y) * smoothstep(1., .96, uv.y); return c; }
float cirrusAt(vec3 d){ if (d.y < .02) return 0.; vec2 p = d.xz / (d.y + .16); return texture2D(tCirrus, p * .17 + vec2(uTime * .0004, 0.)).r * smoothstep(.06, .30, d.y); }
vec3 skyColor(vec3 d){ vec3 c = skyGradient(d); c = mix(c, vec3(.98, 1., 1.02), cirrusAt(d) * .95); vec4 k = cloudsAt(d); return mix(c, k.rgb, k.a); }
`;

const CIRRUS = /* glsl */`precision highp float; in vec2 vUv; out vec4 o; ${NOISE}
void main(){ vec2 u = vUv; float w = fbm(u * 3., 3.), w2 = fbm(u * 6. + 2., 6.);
  vec2 q = vec2(u.x + .10 * (w - .5) + .22 * sin(u.y * 6.2832) * .25, u.y + .16 * (w2 - .5));
  float fibre = fbm(vec2(q.x * 46., q.y * 5.), 1.) ; float a = vn(vec2(q.x * 60., q.y * 5.), 60.) * .5 + vn(vec2(q.x * 130., q.y * 9.), 130.) * .3 + vn(vec2(q.x * 260., q.y * 16.), 260.) * .2;
  float bank = smoothstep(.50, .74, fbm(vec2(u.x * 5., u.y * 3.) + w * .8, 1000.) ) ; float veil = smoothstep(.46, .8, w) * .25; bank *= smoothstep(0., .1, u.x) * smoothstep(1., .9, u.x) * smoothstep(0., .1, u.y) * smoothstep(1., .9, u.y);
  o = vec4(clamp(bank * smoothstep(.28, .78, a) * 1.15 + veil * a * bank, 0., 1.), fibre, 0., 1.); }`;

export async function createSky({ renderer, scene, time }) {
  const clouds = await new THREE.TextureLoader().loadAsync(cloudsUrl);
  clouds.colorSpace = THREE.SRGBColorSpace; clouds.wrapS = THREE.RepeatWrapping; clouds.anisotropy = 4;
  // a thin layer of high ice cloud, painted once
  const cirrus = new THREE.WebGLRenderTarget(1024, 1024, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
  const paint = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, vertexShader: 'out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: CIRRUS })); paint.frustumCulled = false;
  renderer.setRenderTarget(cirrus); renderer.render(paint, new THREE.Camera()); renderer.setRenderTarget(null); paint.geometry.dispose(); paint.material.dispose();

  const uniforms = { tClouds: { value: clouds }, tCirrus: { value: cirrus.texture }, uSun: { value: sunDir }, uTime: time };
  const domeMaterial = (floor) => new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false, uniforms: { ...uniforms, uFloor: { value: floor } },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 vD; uniform float uFloor; ${SKY} void main(){ vec3 d = normalize(vD); vec3 c = skyColor(d); float s = dot(d, uSun); c += vec3(1., .93, .8) * smoothstep(.99985, .9999, s) * 14. * (1. - cloudsAt(d).a);
      if (uFloor > .5 && d.y < 0.) c = mix(vec3(.60, .72, .78), vec3(.46, .41, .33), smoothstep(0., -.25, d.y)); if (uFloor > .5) c = mix(c, vec3(dot(c, vec3(.2126, .7152, .0722))) * vec3(1.03, 1., .96), .34); gl_FragColor = vec4(c, 1.); }` });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), domeMaterial(0)); dome.frustumCulled = false; dome.renderOrder = 10; // after the opaque things: covered pixels cost nothing
  scene.add(dome);

  // Reflections and fill light come from this very sky, over sunlit sand, a little greyer: pale walls and pavement send light into the shade too.
  const room = new THREE.Scene(), ball = new THREE.Mesh(dome.geometry, domeMaterial(1)); ball.frustumCulled = false; room.add(ball);
  const pmrem = new THREE.PMREMGenerator(renderer); scene.environment = pmrem.fromScene(room, 0, 0.1, 10, { size: 512 }).texture; pmrem.dispose(); ball.material.dispose();
  scene.fog = new THREE.FogExp2(FOG.color, FOG.density);
  return { uniforms, dome };
}
