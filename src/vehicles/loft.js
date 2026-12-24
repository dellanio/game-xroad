import * as THREE from 'three';

// Car bodies. A body is a list of stations along z; each gives the half section with eight points, from the sill (v = 0) over the
// flank, the shoulder, the foot of the cabin and the roof edge to the centre line (v = 7). Everything between is a smooth curve,
// and windows, seams and wheel arches are drawn by the shader in (z, v), so their edges are sharp at any distance.

/** Station: z, W widest half width, yb sill, ym height of W, xs/ys shoulder, xd/yd foot of the cabin, xr/yr roof edge, yc centre. */
export const station = (z, W, yb, ym, xs, ys, xd, yd, xr, yr, yc) => [z, W, yb, ym, xs, ys, xd, yd, xr, yr, yc];

const cubic = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
/** Curve through uneven keys without overshoot. */
function keyed(keys, z) {
  let i = 0; while (i < keys.length - 2 && z > keys[i + 1][0]) i++;
  const a = keys[Math.max(i - 1, 0)], b = keys[i], c = keys[i + 1], d = keys[Math.min(i + 2, keys.length - 1)], h = c[0] - b[0], t = Math.min(1, Math.max(0, (z - b[0]) / h)), t2 = t * t, t3 = t2 * t;
  return b.map((_, k) => { if (k === 0) return z; const s = (c[k] - b[k]) / h, l = b === a ? s : (b[k] - a[k]) / (b[0] - a[0]), r = c === d ? s : (d[k] - c[k]) / (d[0] - c[0]); const m0 = l * s <= 0 ? 0 : (2 * l * s) / (l + s), m1 = r * s <= 0 ? 0 : (2 * r * s) / (r + s); return (2 * t3 - 3 * t2 + 1) * b[k] + (t3 - 2 * t2 + t) * h * m0 + (3 * t2 - 2 * t3) * c[k] + (t3 - t2) * h * m1; });
}
function section(s) {
  const [z, W, yb, ym, xs, ys, xd, yd, xr, yr, yc] = s;
  return { z, p: [[W - 0.05, yb], [W - 0.012, yb + (ym - yb) * 0.45], [W, ym], [W - (W - xs) * 0.32, ym + (ys - ym) * 0.72], [xs, ys], [xd, yd], [xr, yr], [0, yc]] };
}
function along(p, v) { const i = Math.min(Math.floor(v), 6), t = v - i, a = i ? p[i - 1] : [p[0][0] - 0.05, p[0][1] - 0.1], d = i < 6 ? p[i + 2] : [-p[6][0], p[6][1]]; return [cubic(a[0], p[i][0], p[i + 1][0], d[0], t), cubic(a[1], p[i][1], p[i + 1][1], d[1], t)]; }

/** Point of the body surface, for placing parts on it. */
export function bodyPoint(keys, z, v) { const s = section(keyed(keys, z)); return along(s.p, v); }

/** Adds the body to a Shape. uv carries (z, v); wave = -1 tells the shader that this is bodywork. */
export function addBody(shape, keys, { nz = 40, nv = 3, look = ['#ffffff', { tint: 1, rough: 0.3 }], caps = true, bend = (x, z) => z } = {}) {
  const z0 = keys[0][0], z1 = keys.at(-1)[0], cols = 7 * nv, pts = [], uvs = [], faces = [], w = 2 * cols + 1;
  const zs = []; for (let i = 0; i <= nz; i++) { const t = i / nz; zs.push(z0 + (z1 - z0) * (t + 0.35 * Math.sin(t * Math.PI * 2) / (-Math.PI * 2))); } // denser at the ends
  for (const z of zs) { const { p } = section(keyed(keys, z)); for (let c = -cols; c <= cols; c++) { const v = 7 - Math.abs(c) / nv, [x, y] = along(p, v); pts.push([c < 0 ? -x : x, y, bend(x, z)]); uvs.push([z, v]); } }
  for (let i = 0; i < nz; i++) for (let c = 0; c < w - 1; c++) { const a = i * w + c, b = a + 1, d = a + w, e = d + 1; faces.push([a, d, b], [b, d, e]); }
  const [col, mat] = look; shape.look(col, { ...mat, wave: -1 }); shape.mesh(pts, faces, true, uvs);
  if (caps) for (const [row, z, s] of [[0, z0, -1], [nz, z1, 1]]) { const P = [], U = [], F = []; for (let c = 0; c < w; c++) { P.push(pts[row * w + c]); U.push([z, 3.5]); } const m = P.length; P.push([0, P[0][1], bend(0, z)]); U.push([z, 3.5]); for (let c = 0; c < w - 1; c++) F.push(s > 0 ? [m, c + 1, c] : [m, c, c + 1]); F.push(s > 0 ? [m, 0, w - 1] : [m, w - 1, 0]); shape.mesh(P, F, false, U); }
}

/** GLSL that paints glass, seams and arches on bodywork. Uniforms come from `glassUniforms`. */
export const BODY_GLSL = /* glsl */`
  uniform vec4 uSide, uSlant, uScreen, uArch; uniform vec3 uDoors; uniform vec2 uArchR; uniform float uOpen;
  float box1(float x, float a, float b){ float w = fwidth(x) * .75 + 1e-5; return smoothstep(a - w, a + w, x) * smoothstep(b + w, b - w, x); }
  float line1(float x, float at, float r){ float w = fwidth(x) + 1e-5; return smoothstep(r + w, r, abs(x - at)); }
  /** x glass, y seam, z cockpit */
  vec3 bodyMask(vec3 p, vec2 q){
    float z = q.x, v = q.y, k = clamp((v - 5.) , 0., 1.);
    float side = box1(v, 5.10, 5.90) * box1(z, uSide.x + uSlant.x * k, uSide.y + uSlant.y * k);
    for (int i = 0; i < 2; i++) { float at = i == 0 ? uSide.z : uSide.w; if (at < 90.) side *= 1. - line1(z, at, .035); }
    float edge = smoothstep(6.0, 6.35, v);
    float screen = step(6.02, v) * (box1(z, uScreen.x + .02 * (1. - edge), uScreen.y - .02 * (1. - edge)) + box1(z, uScreen.z, uScreen.w));
    float seam = 0.; if (v > .35 && v < 5.) { for (int i = 0; i < 3; i++) seam = max(seam, line1(z + (v - 2.) * .012, uDoors[i], .005)); seam = max(seam, line1(v, .55, .012) * box1(z, uDoors.x, uDoors.z < 90. ? uDoors.z : uDoors.y)); }
    return vec3(clamp(side + screen, 0., 1.) * (1. - uOpen), seam, uOpen * step(4.9, v) * box1(z, uSide.x, uSide.y)); }
  bool inArch(vec3 p, vec2 q, float halfW){ return q.y < 4.25 && abs(p.x) > halfW && (distance(p.zy, uArch.xy) < uArchR.x || distance(p.zy, uArch.zw) < uArchR.y); }`;

export const bodyUniforms = ({ side = [99, 99, 99, 99], slant = [0, 0], screen = [99, 99, 99, 99], doors = [99, 99, 99], wheels, r, open = 0 }) => ({
  uSide: { value: new THREE.Vector4(...side) }, uSlant: { value: new THREE.Vector4(...slant, 0, 0) }, uScreen: { value: new THREE.Vector4(...screen) }, uDoors: { value: new THREE.Vector3(...doors) },
  uArch: { value: new THREE.Vector4(wheels[0], r, wheels[1], r) }, uArchR: { value: new THREE.Vector2(r + 0.055, r + 0.055) }, uOpen: { value: open },
});

/** Road wheel, axle along x, outside towards +x. Radius 1, scaled by whoever draws it. */
export function addWheel(s, { spokes = 5, rim = '#c4c9cc', width = 0.62, dark = false, far = false } = {}) {
  const w = width / 2; s.look('#141516', { rough: 0.92 });
  s.lathe([[0.62, -w], [0.9, -w], [0.97, -w * 0.88], [1, -w * 0.6], [1, w * 0.6], [0.97, w * 0.88], [0.9, w], [0.66, w * 0.96]], far ? 18 : 28, 0, 0, 0, 0, 0, -Math.PI / 2);
  for (let i = 0; i < (far ? 0 : 24); i++) { const a = (i / 24) * 6.2832; s.look('#0c0d0e', { rough: 1 }); for (const k of [-0.45, 0.45]) s.box(w * 0.62, 0.012, 0.03, k * w * 1.1, Math.cos(a) * 1.0, Math.sin(a) * 1.0, a + k * 0.5, 0, 0); }
  s.look(rim, { rough: dark ? 0.35 : 0.25, metal: 0.85 }); s.lathe([[0.60, -w * 0.9], [0.66, w * 0.7], [0.69, w * 0.98], [0.65, w * 1.0], [0.6, w * 0.6]], far ? 18 : 28, 0, 0, 0, 0, 0, -Math.PI / 2);
  s.look('#1c1e20', { rough: 0.7, metal: 0.3 }); s.cyl(0.62, 0.62, 0.02, -w * 0.15, 0, 0, far ? 12 : 24, 0, 0, Math.PI / 2); s.look('#7d8286', { rough: 0.4, metal: 0.9 }); s.cyl(0.46, 0.46, 0.04, w * 0.02, 0, 0, far ? 12 : 24, 0, 0, Math.PI / 2);
  s.look(rim, { rough: dark ? 0.35 : 0.25, metal: 0.85 }); for (let i = 0; i < spokes; i++) { const a = (i / spokes) * 6.2832; s.at(0, 0, 0, a, 0, 0, (q) => { for (const k of [-1, 1]) q.mesh([[w * 0.55, 0.08, k * 0.13], [w * 0.55, 0.10, k * 0.02], [w * 0.92, 0.64, k * 0.20], [w * 0.92, 0.64, k * 0.09], [w * 0.2, 0.1, k * 0.1], [w * 0.5, 0.64, k * 0.17]], k > 0 ? [[0, 2, 1], [1, 2, 3], [0, 4, 5], [0, 5, 2], [1, 3, 5], [1, 5, 4]] : [[0, 1, 2], [1, 3, 2], [0, 5, 4], [0, 2, 5], [1, 5, 3], [1, 4, 5]]); }); }
  s.cyl(0.13, 0.13, 0.05, w * 0.6, 0, 0, 12, 0, 0, Math.PI / 2);
}
