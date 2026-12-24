import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// Tileable surface textures, painted once by the graphics card while the game loads.
// Each recipe gives a height and a colour; the normal comes from the height.

export const NOISE = /* glsl */`
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 h22(vec2 p){ float n = h21(p); return vec2(n, h21(p + n * 17.0 + 3.1)); }
float vn(vec2 p, float per){ vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.);
  vec2 a = mod(i, per), b = mod(i + 1., per);
  return mix(mix(h21(a), h21(vec2(b.x, a.y)), f.x), mix(h21(vec2(a.x, b.y)), h21(b), f.x), f.y); }
float fbm(vec2 p, float per){ float s = 0., a = .5; for (int i = 0; i < 6; i++) { s += a * vn(p, per); p *= 2.; per *= 2.; a *= .5; } return s; }
/** x: distance to the nearest point, y: to the second, z: id */
vec3 cells(vec2 p, float per){ vec2 i = floor(p), f = fract(p); vec3 r = vec3(9., 9., 0.);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), c = mod(i + g, per), o = h22(c); float d = length(g + o - f);
    if (d < r.x) r = vec3(d, r.x, h21(c + 7.7)); else if (d < r.y) r.y = d; } return r; }
float edge(vec2 p, float per){ vec3 c = cells(p, per); return c.y - c.x; }
`;

const RECIPES = {
  // 6 m: grey stones in dark binder, hairline cracks
  asphalt: { size: 1024, strength: 2.2, code: `
    float H(vec2 u){ vec3 c = cells(u * 170., 170.); float s = smoothstep(.62, .1, c.x); float crack = smoothstep(.0, .03, edge(u * 3. + .22 * vec2(fbm(u * 9., 9.), fbm(u * 9. + 4., 9.)), 3.));
      return s * .55 + fbm(u * 24., 24.) * .35 - (1. - crack) * .7 * smoothstep(.5, .62, vn(u * 4., 4.)); }
    vec4 C(vec2 u, float h){ vec3 c = cells(u * 170., 170.); float m = fbm(u * 5., 5.); vec3 col = mix(vec3(.315, .315, .325), vec3(.47, .465, .455), c.z * smoothstep(.6, .2, c.x));
      col *= .84 + .32 * m; col = mix(col, vec3(.17), smoothstep(.12, -.25, h)); return vec4(col, .92 - .1 * m); }` },
  // 4 m: wind ripples, footprints, broken shells
  sand: { size: 1024, strength: 3.4, code: `
    float prints(vec2 u){ float s = 0.; for (int k = 0; k < 2; k++) { vec2 p = u * (k == 0 ? 9. : 13.) + float(k) * .37; float per = k == 0 ? 9. : 13.; vec2 i = floor(p); 
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), c = mod(i + g, per), o = h22(c + float(k) * 31.); vec2 d = g + o - fract(p); float a = o.x * 6.283; d = mat2(cos(a), -sin(a), sin(a), cos(a)) * d; float r = length(d * vec2(1., 1.75));
          s += (o.y > .35 ? 1. : 0.) * (smoothstep(.42, .30, r) * -.75 + .42 * smoothstep(.16, .0, abs(r - .46))); } } return s; }
    float H(vec2 u){ float w = fbm(u * 6., 6.); float rip = sin((u.x * 18. + w * 1.7) * 6.2832) * .5 + .5; return prints(u) * .55 + rip * .16 * smoothstep(.45, .6, vn(u * 3. + 9., 3.)) + fbm(u * 16., 16.) * .7 + vn(u * 256., 256.) * .10 + vn(u * 512., 512.) * .07; }
    vec4 C(vec2 u, float h){ float m = fbm(u * 4., 4.), g = vn(u * 512., 512.); vec3 col = mix(vec3(.80, .715, .585), vec3(.925, .865, .755), clamp(h * .75 + .1, 0., 1.)); col *= .93 + .10 * m + .09 * (g - .5);
      float shell = step(.985, h21(floor(u * 220.))) * smoothstep(.5, .2, length(fract(u * 220.) - .5)); col = mix(col, vec3(.97, .93, .86), shell * .8); return vec4(col, .96); }` },
  // 4 m: blades leaning in clumps, dry patches
  grass: { size: 1024, strength: 2.6, code: `
    float blades(vec2 u, float n, float s){ vec2 p = u * n; float a = floor(vn(u * 8. + s, 8.) * 6.) * .5; vec2 q = vec2(p.x + .35 * sin(p.y * .5 + a * 4.), p.y * .22); return cells(vec2(q.x, q.y) , n).x; }
    float H(vec2 u){ float a = cells(vec2(u.x * 150., u.y * 40.), 1000.).x, b = cells(vec2(u.x * 44., u.y * 130.), 1000.).x; float k = smoothstep(.42, .58, vn(u * 12., 12.)); return (1. - mix(a, b, k)) * .8 + fbm(u * 9., 9.) * .6; }
    vec4 C(vec2 u, float h){ float m = fbm(u * 3., 3.), d = fbm(u * 11. + 3., 11.); vec3 col = mix(vec3(.17, .27, .075), vec3(.40, .52, .17), smoothstep(.45, 1.25, h)); col = mix(col, vec3(.60, .56, .30), smoothstep(.52, .72, d) * .55); col *= .78 + .45 * m; return vec4(col, .93); }` },
  // 3 m: 1.5 m concrete flags with joints, gum, stains
  paving: { size: 1024, strength: 1.8, code: `
    float joint(vec2 u){ vec2 f = abs(fract(u * 2.) - .5); return smoothstep(.494, .486, max(f.x, f.y)); }
    float H(vec2 u){ return joint(u) * .9 + fbm(u * 40., 40.) * .22 + vn(u * 300., 300.) * .12; }
    vec4 C(vec2 u, float h){ vec2 id = floor(u * 2.); float t = h21(id + 3.), m = fbm(u * 6., 6.); vec3 col = mix(vec3(.80, .655, .59), vec3(.845, .755, .67), t); col *= .80 + .32 * m; col *= .94 + .1 * vn(u * 300., 300.);
      col *= mix(.55, 1., joint(u)); float gum = smoothstep(.10, .06, cells(u * 14., 14.).x) * step(.6, cells(u * 14., 14.).z); col *= 1. - .22 * gum; return vec4(col, .84); }` },
  // 3 m: plaster, trowel marks, hairlines, rain streaks. Neutral: the colour comes from the building
  stucco: { size: 512, strength: 1.3, code: `
    float H(vec2 u){ return fbm(u * 18., 18.) * .6 + vn(u * 170., 170.) * .22; }
    vec4 C(vec2 u, float h){ float streak = vn(vec2(u.x * 40., u.y * 2.), 40.) * vn(vec2(u.x * 9., u.y * 3.), 9.); float m = fbm(u * 5., 5.); return vec4(vec3(.90 + .13 * m - .13 * streak + .05 * (h - .4)), .88); }` },
  // 8 m of sea: normals only
  water: { size: 512, strength: 5.5, code: `
    float H(vec2 u){ float a = fbm(u * 5. + .3 * vn(u * 4., 4.), 5.), b = 1. - abs(vn(u * 11., 11.) * 2. - 1.), c = 1. - abs(vn(u * 23. + 3., 23.) * 2. - 1.); return a * .9 + b * .22 + c * .10; }
    vec4 C(vec2 u, float h){ float f = 1. - smoothstep(.0, .22, edge(u * 7. + .5 * vec2(fbm(u * 8., 8.), fbm(u * 8. + 5., 8.)), 7.)); return vec4(vec3(f, fbm(u * 6., 6.), vn(u * 60., 60.)), 1.); }` },
};

const vertexShader = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';

/** Returns { name: { color, normal } }. color.rgb is gamma encoded with roughness in alpha; normal.rgb with height in alpha. */
export function bakeSurfaces(renderer) {
  const out = {}, before = renderer.getRenderTarget();
  for (const [name, r] of Object.entries(RECIPES)) {
    const target = new THREE.WebGLRenderTarget(r.size, r.size, { count: 2, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: renderer.capabilities.getMaxAnisotropy() });
    const material = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vertexShader.replace('varying', 'out'), depthTest: false, depthWrite: false,
      fragmentShader: `precision highp float; in vec2 vUv; layout(location = 0) out vec4 oC; layout(location = 1) out vec4 oN; ${NOISE} ${r.code}
        void main(){ vec2 e = vec2(1. / ${r.size}., 0.); float h = H(vUv), hx = H(vUv + e.xy), hy = H(vUv + e.yx); oC = clamp(C(vUv, h), 0., 1.);
          vec3 n = normalize(vec3((h - hx) * ${r.strength.toFixed(2)}, (h - hy) * ${r.strength.toFixed(2)}, .35)); oN = vec4(n * .5 + .5, clamp(h, 0., 1.)); }` });
    const quad = new FullScreenQuad(material);
    renderer.setRenderTarget(target); quad.render(renderer);
    quad.dispose(); material.dispose();
    target.textures.forEach((t) => { t.generateMipmaps = true; });
    out[name] = { color: target.textures[0], normal: target.textures[1] };
  }
  renderer.setRenderTarget(before);
  return out;
}

/** A canvas as a texture, for everything that is drawn rather than grown: plates, signs, windows, stripes. */
export function canvasTexture(w, h, draw, { srgb = true, repeat = false, anisotropy = 8 } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = anisotropy;
  return t;
}
