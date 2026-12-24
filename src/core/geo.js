import * as THREE from 'three';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _n = new THREE.Matrix3(), _c = new THREE.Color();

/**
 * Collects simple shapes into one geometry, so that a whole object is one draw. Every vertex carries colour and `aMat`:
 * x how much of the instance colour it takes, y roughness, z metalness, w how much it waves in the wind.
 */
export class Shape {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.m = []; this.i = []; this.look(0xffffff); this.base = new THREE.Matrix4(); }

  /** Surface of what comes next. */
  look(color, { tint = 0, rough = 0.75, metal = 0, wave = 0 } = {}) { _c.set(color); this.color = [_c.r, _c.g, _c.b]; this.mat = [tint, rough, metal, wave]; return this; }

  /** Place of what comes next: everything added inside fn is moved. */
  at(x, y, z, rx = 0, ry = 0, rz = 0, s = 1, fn) {
    if (typeof s === 'function') { fn = s; s = 1; }
    const old = this.base.clone(); this.base.multiply(_m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), Array.isArray(s) ? _s.set(...s) : _s.setScalar(s))); fn(this); this.base.copy(old); return this;
  }

  add(g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const m = _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(1, 1, 1)).premultiply(this.base), nm = _n.getNormalMatrix(m), start = this.p.length / 3, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    for (let i = 0; i < P.count; i++) {
      _v.fromBufferAttribute(P, i).applyMatrix4(m); this.p.push(_v.x, _v.y, _v.z);
      _v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); this.n.push(_v.x, _v.y, _v.z);
      this.u.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0); this.c.push(...this.color); this.m.push(...this.mat);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.i.push(start + g.index.getX(i)); else for (let i = 0; i < P.count; i++) this.i.push(start + i);
    g.dispose(); return this;
  }

  box(w, h, d, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { return this.add(new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz); }
  /** Box with chamfered long edges: catches the light instead of looking cut out of paper. */
  slab(w, h, d, r, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, soft = this.soft ?? 3) {
    const s = new THREE.Shape(), a = w / 2 - r, b = h / 2 - r; s.moveTo(-a, -h / 2); s.lineTo(a, -h / 2); s.absarc(a, -b, r, -Math.PI / 2, 0); s.lineTo(w / 2, b); s.absarc(a, b, r, 0, Math.PI / 2); s.lineTo(-a, h / 2); s.absarc(-a, b, r, Math.PI / 2, Math.PI); s.lineTo(-w / 2, -b); s.absarc(-a, -b, r, Math.PI, Math.PI * 1.5);
    return this.add(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: soft }).translate(0, 0, -d / 2), x, y, z, rx, ry, rz);
  }
  /** Visible half of a cut stone: a face and four bevels, 10 triangles. Looks towards +z, or -z with side -1. */
  stone(w, h, d, r, x, y, z, side = 1) { const a = w / 2, b = h / 2, p = [[-a, -b, 0], [a, -b, 0], [a, b, 0], [-a, b, 0], [-a + r, -b + r, d * side], [a - r, -b + r, d * side], [a - r, b - r, d * side], [-a + r, b - r, d * side]].map(([X, Y, Z]) => [X + x, Y + y, Z + z]), f = [[4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]]; return this.mesh(p, side > 0 ? f : f.map(([i, j, k]) => [i, k, j])); }
  cyl(r0, r1, h, x = 0, y = 0, z = 0, seg = 10, rx = 0, ry = 0, rz = 0, open = false) { return this.add(new THREE.CylinderGeometry(r1, r0, h, seg, 1, open), x, y, z, rx, ry, rz); }
  ball(r, x = 0, y = 0, z = 0, w = 10, h = 8, sy = 1) { return this.add(new THREE.SphereGeometry(r, w, h).scale(1, sy, 1), x, y, z); }
  ring(R, r, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, a = 6, b = 16) { return this.add(new THREE.TorusGeometry(R, r, a, b), x, y, z, rx, ry, rz); }
  lathe(points, seg = 12, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { return this.add(new THREE.LatheGeometry(points.map((p) => new THREE.Vector2(...p)), seg), x, y, z, rx, ry, rz); }
  /** Round bar between two points. */
  bar(a, b, r, seg = 5) { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), l = d.length(); const g = new THREE.CylinderGeometry(r, r, l, seg, 1, true); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); return this.add(g); }
  tube(points, r, seg = 5, steps = 12) { return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), steps, r, seg)); }

  /** Free polygon mesh with flat or smooth normals. `points` are [x,y,z], faces index them. */
  mesh(points, faces, smooth = false, uvs = null) {
    const g = new THREE.BufferGeometry(); let pos = [], uv = [];
    if (smooth) { pos = points.flat(); if (uvs) uv = uvs.flat(); g.setIndex(faces.flat()); } else faces.flat().forEach((k) => { pos.push(...points[k]); if (uvs) uv.push(...uvs[k]); });
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (uvs) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return this.add(g);
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aMat', new THREE.Float32BufferAttribute(this.m, 4)); g.setIndex(this.i); g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

/** GLSL for the start of a fragment shader's colour: what is about to touch the lens dissolves instead of filling the screen. */
export const NEAR_FADE = 'if (vViewPosition.z < 2.1 && fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + vViewPosition.z * 7.) * 43758.5453) > smoothstep(1.2, 2.1, vViewPosition.z)) discard;';

/** One material for everything built with Shape. Wear and grain come from the object's own position, so nothing is flat plastic. */
export function shapeMaterial({ time, grain, side = THREE.FrontSide, map = null, alphaTest = 0, fade = false, ...rest }) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side, map, alphaTest, ...rest });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = time; s.uniforms.tGrain = { value: grain };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aMat; varying vec4 vMat; varying vec3 vOb; uniform float uTime;')
      .replace('#include <color_vertex>', `vColor = vec4(color, 1.); vMat = aMat;
        #ifdef USE_INSTANCING_COLOR
          vColor.rgb *= mix(vec3(1.), instanceColor.rgb, aMat.x);
        #endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vOb = position; if (aMat.w > 0.) { vec3 o = vec3(0.);
          #ifdef USE_INSTANCING
            o = instanceMatrix[3].xyz;
          #endif
          float ph = uTime * 6.5 - position.x * 3.2 - position.y * 1.1 + o.x * 1.7 + o.z * .9; transformed += normal * aMat.w * (sin(ph) * .5 + sin(ph * 1.7 + 1.) * .25); transformed.y += aMat.w * .22 * sin(ph * .8); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vMat; varying vec3 vOb; uniform sampler2D tGrain;')
      .replace('#include <color_fragment>', `${fade ? NEAR_FADE : ''}
        #include <color_fragment>
        float gr = texture2D(tGrain, vOb.xz * .55 + vOb.y * .37).r + texture2D(tGrain, vOb.xy * 1.9 + vOb.z).r; diffuseColor.rgb *= mix(1., .52 + .27 * gr, clamp(vMat.y * 1.15, 0., 1.));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vMat.y + (gr - 1.75) * .12, .04, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMat.z;');
  };
  m.customProgramCacheKey = () => `shape${fade}`; return m;
}
