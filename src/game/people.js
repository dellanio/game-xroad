import * as THREE from 'three';
import { CURB, WATER_Y, clamp, damp, loopDelta } from '../config.js';
import { NOISE } from '../core/bake.js';
import { NEAR_FADE } from '../core/geo.js';
import { heightAt, promenadeX } from '../world/terrain.js';
import { figure } from './people-model.js';

// People of the town: a man and a woman, near and far (four draws); the vertex shader moves the limbs. Bones: 0 trunk, 1 head, 2/3 left arm, 4/5 right arm, 6/7 left leg, 8/9 right leg.
// iMove: x phase, y stride 0..1, z arms up 0..1, w pose: 1 lies on a lounger, -1 sits at a table. iWear: x pattern (9: bare chest), y bits: 1 hat, 2 glasses, 4 bag, 8 long hair, 16 skirt, 32 swimsuit, 64 trousers, 128 long sleeves; z seed, w build
const BONES = /* glsl */`attribute vec3 aPart; attribute vec4 iMove, iWear; attribute vec3 iTop, iLow, iSkin;
  mat2 turn(float a){ float s = sin(a), c = cos(a); return mat2(c, s, -s, c); }
  bool wears(float bit){ return mod(floor(iWear.y / bit), 2.) > .5; }
  void bone(float b, inout vec3 p, inout vec3 q){ float side = (b < 4. && b > 1.5) || (b > 5.5 && b < 8.) ? -1. : 1., ph = iMove.x + (side < 0. ? 3.14159 : 0.), st = iMove.y, sit = max(0., iMove.w), seat = max(0., -iMove.w), up = iMove.z; mat2 m;
    float still = (1. - smoothstep(.0, .25, st)) * (1. - up) * (1. - sit) * (1. - seat), kind = floor(fract(iWear.z * 5.7) * 4.), rest = side * (fract(iWear.z * 3.3) - .5) > 0. ? 1. : 0., nap = step(.5, fract(iWear.z * 7.9));
    if (b < .5) p.xz *= 1. + iWear.w * smoothstep(1.42, 1.1, p.y); else if (b > 1.5) p.x += side * iWear.w * .16;
    if (b == 1.) { float nod = still * (kind == 1. ? .42 : .06 * sin(iMove.x * 1.1)), look = (still * .55 + .12) * sin(iMove.x * .23 + iWear.z * 40.) * (kind == 1. ? .2 : 1.); m = turn(nod); m = mat2(m[0][0], -m[0][1], -m[1][0], m[1][1]); p.yz = m * (p.yz - vec2(1.50, .01)) + vec2(1.50, .01); q.yz = m * q.yz; m = turn(look); p.xz = m * p.xz; q.xz = m * q.xz; }
    if (b > 5.5) { bool low = b == 7. || b == 9.; if (low) { m = turn(-(max(0., sin(ph + 1.9)) * 1.25 * st + .04 * (1. - sit) + 1.10 * sit * rest + 1.46 * seat + .34 * rest * still)); p.yz = m * (p.yz - vec2(.475, 0.)) + vec2(.475, 0.); q.yz = m * q.yz; } m = turn(sin(ph) * .62 * st + (1.56 + .52 * rest) * sit + 1.50 * seat + .20 * rest * still); p.yz = m * (p.yz - vec2(.88, 0.)) + vec2(.88, 0.); q.yz = m * q.yz; m = turn(side * .055 * still); p.xy = m * (p.xy - vec2(side * .09, .88)) + vec2(side * .09, .88); q.xy = m * q.xy; }
    else if (b > 1.5) { bool low = b == 3. || b == 5.; float bend = .25, lift = 0., out_ = .05, in_ = 0.;
      if (kind < .5) bend = side > 0. ? .62 : .20; else if (kind < 1.5) { if (side > 0.) { bend = 1.80; lift = .42; } } else if (kind < 2.5) { out_ = .66; in_ = 1.35; bend = .30; lift = -.34; } else if (side > 0.) { bend = 1.30 + .35 * sin(iMove.x * 2.3 + iWear.z * 30.); lift = .28; out_ = .16; }
      if (low) { m = turn(mix(.22 + .75 * st + .35 * up + mix(.30, 2.0, nap) * sit + seat * (.95 + .45 * max(0., sin(iMove.x * .55 + side * 1.4))), bend, still)); p.yz = m * (p.yz - vec2(1.125, 0.)) + vec2(1.125, 0.); q.yz = m * q.yz; m = turn(-side * in_ * still); p.xy = m * (p.xy - vec2(side * .23, 1.125)) + vec2(side * .23, 1.125); q.xy = m * q.xy; }
      m = turn(-sin(ph) * .6 * st * (1. - up) + up * (2.75 + .25 * sin(iMove.x * 1.3 + side)) + sit * mix(.28, 2.75, nap) + seat * .55 + lift * still); p.yz = m * (p.yz - vec2(1.385, 0.)) + vec2(1.385, 0.); q.yz = m * q.yz; m = turn(side * (.02 + up * -.35 + sit * mix(.16, -.62, nap) + out_ * still)); p.xy = m * (p.xy - vec2(side * .18, 1.385)) + vec2(side * .18, 1.385); q.xy = m * q.xy; }
    if (b < 5.5) { m = turn(.10 * st - .82 * sit + .08 * seat); m = mat2(m[0][0], -m[0][1], -m[1][0], m[1][1]); p.yz = m * (p.yz - vec2(.88, 0.)) + vec2(.88, 0.); q.yz = m * q.yz; } }
  void pose(inout vec3 p, inout vec3 q){ float z = aPart.x, b = aPart.y, w = aPart.z, seat = max(0., -iMove.w); bool bare = iWear.x > 8.5, swim = wears(32.), skirt = wears(16.) && seat < .5, slacks = wears(64.);
    if ((z == 1. && (bare || swim)) || (z == 2. && (swim || slacks || skirt)) || (z == 5. && !wears(1.)) || (z == 6. && !wears(2.)) || (z == 7. && !wears(4.)) || (z == 8. && !wears(8.)) || (z == 9. && !skirt)) { p = vec3(0., 1.2, 0.); return; }
    if (z == 0. && abs(p.x) < .195) { float hip = smoothstep(.56, .66, p.y) * smoothstep(1.02, .97, p.y); if (slacks) p += q * .016 * smoothstep(.075, .10, p.y) * smoothstep(1.03, .99, p.y); else if (!swim) p -= q * .010 * hip; if (!bare && !swim) p -= q * .012 * smoothstep(.98, 1.02, p.y) * smoothstep(1.425, 1.38, p.y); } if (z == 0. && b > 1.5 && b < 5.5 && wears(128.)) p += q * .009 * smoothstep(.895, .92, p.y) * smoothstep(1.30, 1.25, p.y);
    vec3 p0 = p, q0 = q; bone(b, p, q); if (w < .995) { bone(b == 1. ? 0. : b == 3. || b == 5. || b == 7. || b == 9. ? b - 1. : 0., p0, q0); p = mix(p0, p, w); q = normalize(mix(q0, q, w)); }
    p.y += abs(sin(iMove.x)) * .035 * iMove.y; }`;

const SKINS = ['#f0c6a2', '#dca57d', '#c68a5f', '#a56c45', '#7d4c2e', '#5a3522'], HAIRS = ['#15100d', '#2e1c12', '#543419', '#8a6030', '#b18d4e', '#232325', '#6d2f16'], TOPS = ['#f6f5f0', '#f1c94a', '#d9493f', '#1c8f8b', '#f0a3b8', '#3a6fb5', '#ee9145', '#cfe3d2', '#2a3646', '#f4efe2', '#8fb4cf', '#e9dcc3'], LOWS = ['#2f4a6d', '#e9e2d3', '#c9493e', '#23857b', '#2b2f33', '#d9b98a', '#5f8fc4', '#a97e55'], SLACKS = ['#27364d', '#c8b48f', '#2a2c30', '#4a6486', '#e6e0d2', '#6f6a5c'];
const N = 230, REACH = 165, NEAR = 26, _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _c = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0), _ax = new THREE.Vector3();

export class PedestrianAI {
  constructor({ scene, field, events, random, models }) {
    this.field = field; this.events = events; this.r = random; this.people = []; this.meshes = []; this.onCrosswalk = new Map(); this.tick = 0; this.clock = 0;
    for (const [woman, far] of [[false, false], [true, false], [false, true], [true, true]]) {
      const g = figure(models[(woman ? 'woman' : 'man') + (far ? '-far' : '')]), n = N / 2, at = (k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; }; g.setAttribute('iMove', at(4)); g.setAttribute('iTop', at(3)); g.setAttribute('iLow', at(3)); g.setAttribute('iSkin', at(3)); g.setAttribute('iHair', at(3)); g.setAttribute('iWear', at(4)); g.setAttribute('iMix', at(3));
      const m = new THREE.MeshStandardMaterial({ roughness: 0.8 }); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${BONES} attribute vec3 iHair, iMix; attribute float aOpen; flat varying vec3 vMix, vTop, vLow; varying vec3 vTint, vAt, vPart; flat varying vec4 vWear; varying float vOpen;`).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal; vec3 bent = position; pose(bent, objectNormal);').replace('#include <begin_vertex>', 'vec3 transformed = bent; float vz = aPart.x; vTint = vz < .5 ? iSkin : vz < 1.5 ? iTop : vz < 2.5 ? iLow : vz < 3.5 ? iHair : vz < 4.5 ? mix(vec3(.72, .70, .66), vec3(.05), step(.5, fract(iWear.z * 7.3))) : vz < 5.5 ? mix(vec3(.62, .44, .22), iMix, step(.6, fract(iWear.z * 3.1))) : vz < 6.5 ? vec3(.012, .012, .014) : vz < 7.5 ? mix(vec3(.55, .40, .24), iTop, .4) : vz < 8.5 ? iHair : iLow; vMix = iMix; vTop = iTop; vLow = iLow; vAt = position; vWear = iWear; vPart = aPart; vOpen = aOpen;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nflat varying vec3 vMix, vTop, vLow; varying vec3 vTint, vAt, vPart; flat varying vec4 vWear; varying float vOpen; bool wears(float bit){ return mod(floor(vWear.y / bit), 2.) > .5; } ${NOISE}`).replace('#include <color_fragment>', /* glsl */`${NEAR_FADE} vec3 tint = vTint; float zone = floor(vPart.x + .5), gloss = .85; vec3 q = vAt; float px = length(fwidth(q)), ax = abs(q.x), edge = px * .5 + .0008;
          if (zone == 0.) { // trousers, sleeves and swimsuits lie on the skin itself
            if (wears(64.) && ax < .195 && q.y < 1.02 && q.y > .086) { zone = 2.; tint = vLow; } else if (wears(128.) && ax > .15 && q.y > .900 && q.y < 1.36) { zone = 1.; tint = vTop; }
            else if (wears(32.) && ax < .195 && q.y > .70 && q.y < 1.48) { bool whole = fract(vWear.z * 13.) < .35; float cup = length(vec2(ax - .064, (q.y - 1.258) * mix(1., .72, step(1.258, q.y)))) - .057, band = abs(q.y - 1.216) - .011, strap = max(abs(ax - (.070 + .10 * max(0., q.y - 1.32))) - .0055, 1.29 - q.y), brief_ = max(q.y - .975, .800 + (q.z < 0. ? .95 : .55) * max(0., ax - .018) - q.y), d = min(min(ax < .150 ? min(q.z < -.02 ? cup : 1., band) : 1., strap), brief_); if (whole) d = min(d, max(max(q.y - 1.262, .93 - q.y), ax - .155)); if (d < 0.) { zone = 10.; tint = vMix * mix(.75, 1., smoothstep(0., -.004, d)); } else tint *= mix(.80, 1., smoothstep(0., .010, d)); } }
          if (zone == 0.) { gloss = .50; if (q.z < -.02 && q.y > 1.548 && ax < .075) { // face: the relief is in the mesh, eyes, brows and lips are painted
              vec2 e = vec2(ax - .0325, q.y - 1.6625); float lid = smoothstep(edge, -edge, length(e / vec2(1., .44)) - .0128), iris = smoothstep(edge, -edge, length(e - vec2(0., .0006)) - .0058) * lid, lash = smoothstep(edge, -edge, abs(length(e / vec2(1., .48)) - .0136) - .0019) * step(-.001, e.y), brow = smoothstep(edge * 1.5, -edge * 1.5, abs(e.y - .0205 + (e.x + .004) * (e.x + .004) * 11.) - .0036) * smoothstep(.0215, .015, abs(e.x + .002)); float lip = smoothstep(edge * 2., -edge * 2., length(vec2(q.x, q.y - 1.5912) / vec2(1., .42)) - .0235), gap = smoothstep(edge, -edge, abs(q.y - 1.5916 - q.x * q.x * 2.) - .0010) * smoothstep(.024, .018, ax);
              tint = mix(tint, tint * vec3(1.10, .76, .72), smoothstep(.034, .0, length(vec2(ax - .046, q.y - 1.628))) * .55); tint *= mix(1., .80, smoothstep(.030, .012, length(e / vec2(1.2, .8)))); tint = mix(tint, vec3(.56, .53, .50), lid); tint = mix(tint, vec3(.030, .020, .014), max(iris, lash * .85)); tint = mix(tint, vec3(.055, .038, .028), brow * .82); tint = mix(tint, tint * vec3(.92, .52, .50), lip * .75); tint *= 1. - .62 * gap; }
            else tint = mix(tint, tint * vec3(1.06, .82, .76), smoothstep(.02, .0, abs(ax - .097) - .02) * smoothstep(.035, .0, abs(q.y - .478)) * .5 + smoothstep(.79, .74, q.y) * step(.2, ax) * .5); // knees and fingers
            if (!wears(32.) && !wears(64.)) tint *= mix(1., .62, smoothstep(.50, .57, q.y) * smoothstep(.75, .70, q.y) * step(ax, .195)); // in the shade of the hem
            tint *= .95 + .10 * vn(q.xy * 26. + q.z * 19., 9999.); }
          else if (zone == 1. || zone == 9. || zone == 2.) { float a = atan(q.x, -q.z), kind = zone == 1. ? vWear.x : zone == 9. ? vWear.x + 3. : wears(64.) ? 9. : fract(vWear.z * 9.7) * 8.; bool sleeve = ax > .185 && zone == 1.; float side = sleeve ? (q.z + q.x * .4) * 5. : (abs(q.z) < .06 ? q.x + q.z * .7 : q.x) * 5.;
            if (kind < 1.) { float t = fract(q.y * 15.), w = fwidth(q.y * 15.) + .02; tint = mix(tint, vMix, smoothstep(.45 - w, .45 + w, t) * smoothstep(1., 1. - w, t)); }
            else if (kind < 3.) { vec2 g = vec2(side * 2.4 + 30., q.y * 13.); g.x += .5 * mod(floor(g.y), 2.); vec2 c = floor(g) + floor(vWear.z * 90.); vec2 o = vec2(h21(c), h21(c + 7.)) * .4 + .3; vec2 d = fract(g) - o; float an = atan(d.y, d.x), pet = length(d) - .20 - .11 * cos(an * 5.); float w = px * 9. + .03; tint = mix(tint, vMix, smoothstep(w, -w, pet)); tint = mix(tint, vec3(.95, .72, .20), smoothstep(w, -w, length(d) - .08)); }
            else if (kind < 3.3) tint = mix(tint, vMix, smoothstep(-.02, .02, q.y - 1.24) * step(q.y, 1.6)); else if (kind > 4. && kind < 4.7) { vec2 g = abs(fract(vec2(side * 2.6, q.y * 13.)) - .5); tint = mix(tint, vMix, .55 * smoothstep(.28, .32, g.x) + .35 * smoothstep(.28, .32, g.y)); }
            if (zone == 1. && !sleeve && vWear.x > 4.7 && q.z < 0.) { float w = px * .6 + .001; tint *= 1. - .45 * smoothstep(w, -w, ax - .002); tint = mix(tint, vec3(.9), smoothstep(w, -w, length(vec2(q.x - .012, mod(q.y, .075) - .0375)) - .0055)); }
            if (zone == 2.) { float w = px + .002; tint *= 1. - .35 * smoothstep(w, -w, abs(q.y - .972) - .016); tint *= 1. - .22 * smoothstep(.004, .0, abs(ax - .165)); if (wears(64.)) tint *= 1. - .30 * smoothstep(.012, .0, abs(q.y - .105)); }
            float fold = vn(vec2(side * 2.2 + q.y * 5., q.y * 9. - abs(side) * 3.) + floor(vWear.z * 90.), 9999.) * .65 + vn(vec2(side * 5. - q.y * 4., q.y * 15. + side * 3.) + 5., 9999.) * .35; tint *= mix(.80, 1.10, fold); gloss = .92; }
          else if (zone == 3. || zone == 8.) { float turnAt = atan(q.x, q.z - .012), strand = vn(vec2(turnAt * 16., q.y * 9.), 9999.) * .6 + vn(vec2(turnAt * 42., q.y * 14.), 9999.) * .4; tint *= mix(.55, 1.35, strand); gloss = .48; }
          else if (zone == 5.) { float band = smoothstep(.004, .0, abs(q.y - 1.755) - .014) * step(length(q.xz), .125); tint *= .78 + .3 * sin(q.y * 900.) * smoothstep(.004, .001, px) + .1; tint = mix(tint, vMix * .5, band); }
          else if (zone == 6.) gloss = .12; else if (zone == 4.) { gloss = .6; tint = mix(tint, vec3(.8), step(q.y, .018)); } else if (zone == 10.) gloss = .7; else tint *= .8 + .3 * vn(q.yz * 60., 9999.);
          diffuseColor.rgb = tint * mix(.42, 1., vOpen);`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gloss;'); }; m.customProgramCacheKey = () => 'people';
      const d = new THREE.MeshDepthMaterial(); d.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${BONES}`).replace('#include <begin_vertex>', 'vec3 transformed = position, qn = normal; pose(transformed, qn);'); }; d.customProgramCacheKey = () => 'people-depth';
      const mesh = new THREE.InstancedMesh(g, m, n); mesh.customDepthMaterial = d; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.name = 'people'; scene.add(mesh); this.meshes.push(mesh); if (far) { for (const p of this.people) if (p.woman === woman) p.far = mesh; continue; }
      for (let i = 0; i < n; i++) this.people.push({ mesh, i, woman, tint: new Float32Array(15), wear: [0, 0, 0, 0], p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(), yaw: 0, phase: this.r() * 6, stride: 0, arms: 0, sit: 0, state: 'walk', t: 0, size: woman ? 0.94 + this.r() * 0.08 : 0.99 + this.r() * 0.1 });
    }
  }
  reset(z) { this.group = null; for (const p of this.people) this.enter(p, z + (this.r() - 0.5) * 2 * REACH, 60); }

  /** Gives somebody a place and something to do near z. */
  enter(p, z, reach = 14) {
    const r = this.r, k = r(); this.leaveBed(p); Object.assign(p, { state: 'walk', t: 0, arms: 0, sit: 0, stride: 1, lift: 0, along: r() < 0.5 ? 1 : -1, pace: 1.1 + r() * 0.6, lane: null }); let x, beach = false, best = null;
    if (k < 0.17) { x = -13.2 + r() * 2; p.home = 'walk'; } else if (k < 0.33 && (best = this.seat(-15.4 + (r() - 0.5) * 2, z, 5, 'chair'))) { p.home = 'cafe'; x = this.settle(p, best, -1, -0.40); z += loopDelta(best.z, z); } else if (k < 0.37) { x = -21 - r() * 3; p.home = 'walk'; } else if (k < 0.45) { x = 10.9 + r() * 1.5; p.home = 'walk'; }
    else if (k < 0.51) { p.home = 'cross'; z = Math.round((z - 60) / 120) * 120 + 60 + (r() - 0.5) * 2.6; x = (r() < 0.5 ? -1 : 1) * (10.4 + r() * 1.5); p.along = x < 0 ? 1 : -1; p.wait = r() * 7; }
    else if (k < 0.58) { p.home = 'prom'; p.lane = (r() - 0.5) * 3.2; x = promenadeX(z) + p.lane; } else if (k < 0.64) { p.home = 'stand'; x = 19 + r() * 20; }
    else if (k < 0.82) { beach = true; const near = 72 + r() * 26; best = this.seat(near, z, 9, 'lounger'); if (best) { p.home = 'lounge'; x = this.settle(p, best, 1, -0.41); z += loopDelta(best.z, z); } else { p.home = 'stand'; x = near; } }
    else if (k < 0.90) { beach = true; p.home = 'shore'; x = 108 + r() * 8.5; p.lane = x; } else if (k < 0.95) { beach = true; p.home = 'wade'; x = 119 + r() * 12; p.stride = 0.2; p.pace = 0.35; } else { beach = true; p.home = 'stand'; x = 60 + r() * 45; }
    if (p.home === 'stand') { p.stride = 0; p.yaw = r() * 6.28; if (r() < 0.8) [x, z] = this.meet(p, x, z, reach); } p.p.set(x, heightAt(x, z), z); p.homeX = x; const skin = SKINS[Math.floor(r() * SKINS.length)]; const put = (k, c) => _c.set(c).toArray(p.tint, k * 3); put(0, skin); put(1, HAIRS[Math.floor(r() * HAIRS.length)]); put(2, beach && !p.woman && r() < 0.75 ? skin : TOPS[Math.floor(r() * TOPS.length)]); put(3, LOWS[Math.floor(r() * LOWS.length)]); put(4, TOPS[Math.floor(r() * TOPS.length)]);
    const swims = p.woman && beach && r() < 0.8, slacks = !beach && r() < 0.45; if (slacks) put(3, SLACKS[Math.floor(r() * SLACKS.length)]);
    const bare = p.tint[6] === p.tint[0] && p.tint[7] === p.tint[1]; p.wear = [bare ? 9 : 8 * r() ** 0.7, (r() < (beach ? 0.42 : 0.28) ? 1 : 0) + (r() < 0.5 ? 2 : 0) + (r() < (p.woman ? 0.45 : 0.12) && !p.bed ? 4 : 0) + (p.woman && r() < 0.6 ? 8 : 0) + (p.woman && !swims && !slacks && r() < 0.6 ? 16 : 0) + (swims ? 32 : 0) + (slacks ? 64 : 0) + (!beach && r() < 0.22 ? 128 : 0), r(), p.woman ? -0.04 + r() * 0.20 : -0.06 + r() * r() * 0.38];
  }
  /** People who stand, stand together: two to four around a point, looking at each other. */
  meet(p, x, z, reach) {
    let g = this.group; if (!g || g.n >= g.size || Math.abs(g.z - z) > reach || Math.abs(g.x - x) > 25) g = this.group = { x, z, n: 0, size: 2 + Math.floor(this.r() * 3), turn: this.r() * 6.28 };
    const a = g.turn + (g.n++ / g.size) * 6.28 + (this.r() - 0.5) * 0.5, d = 0.55 + g.size * 0.08 + this.r() * 0.15; p.yaw = Math.atan2(Math.cos(a), Math.sin(a)) + (this.r() - 0.5) * 0.5; return [g.x + Math.cos(a) * d, g.z + Math.sin(a) * d];
  }
  /** A free chair or lounger near a place. */
  seat(x, z, reach, name) { let best = null; this.field.near(x, z, reach, (it) => { if (it.name === name && !it.taken && (!best || this.r() < 0.3)) best = it; }); return best; }
  settle(p, seat, pose, lift) { p.bed = seat; seat.taken = true; p.sit = pose; p.stride = 0; p.yaw = seat.ry; p.lift = lift; return seat.x; }
  leaveBed(p) { if (p.bed) { p.bed.taken = false; p.bed = null; } p.sit = 0; p.lift = 0; }

  step(dt, hero) {
    this.tick++; this.clock += dt; const hp = hero.now.p, hv = hero.velocity, fast = Math.hypot(hv.x, hv.z); this.onCrosswalk.clear(); _q2.copy(hero.now.q).invert();
    for (const p of this.people) {
      const dz = p.p.z - hp.z; if (Math.abs(dz) > REACH + 8) { this.leaveBed(p); this.enter(p, hp.z - Math.sign(dz) * (REACH - this.r() * 6)); continue; } const dx = p.p.x - hp.x, d = Math.hypot(dx, dz);
      if (p.state === 'fly') { this.tumble(p, dt); continue; }
      if (p.bed && !p.bed.alive) { this.leaveBed(p); p.state = 'flee'; p.t = 3; }
      // hit by the car: thrown, rolls, sits up, runs away
      if (d < 4 && fast > 2.2 && Math.abs(hp.y - 0.4 - p.p.y) < 1.5) { _v.set(dx, 0, dz).applyQuaternion(_q2); if (Math.abs(_v.x) < 1.2 && _v.z > -2.45 - fast * 0.018 && _v.z < 2.2) { this.leaveBed(p); p.state = 'fly'; p.t = 0; p.rest = 0; p.v.set(hv.x * 0.52 + (dx / (d + 0.1)) * fast * 0.22, 3.4 + fast * 0.17, hv.z * 0.52 + (dz / (d + 0.1)) * fast * 0.12); p.w.set(this.r() - 0.5, this.r() - 0.5, this.r() - 0.5).normalize().multiplyScalar(4 + fast * 0.24); p.q.setFromAxisAngle(UP, p.yaw); this.events.bump?.(p, fast); continue; } }
      if (d < 12 && fast > 4 && p.state !== 'flee') { const closing = -(dx * hv.x + dz * hv.z) / (d * fast + 1e-3); if (closing < 0.2 || d < 8) { if (p.state !== 'flee' && this.r() < 0.35) this.events.shout?.(p); this.leaveBed(p); p.state = 'flee'; p.t = 2.2 + this.r() * 1.6; const s = dx * hv.z - dz * hv.x > 0 ? 1 : -1; _v.set(hv.z * s, 0, -hv.x * s).normalize().multiplyScalar(0.85).add(_s.set(dx / d, 0, dz / d).multiplyScalar(0.6)).normalize(); p.v.copy(_v); } }
      let sp = 0, aim = p.yaw, st = 0, arms = 0;
      if (p.state === 'flee') { p.t -= dt; sp = 5.4; aim = Math.atan2(-p.v.x, -p.v.z); st = 1; arms = p.i % 3 ? 1 : 0.2; if (p.t <= 0) { p.state = 'walk'; if (['lounge', 'cafe', 'stand'].includes(p.home)) p.home = 'stand'; p.lane = p.home === 'shore' ? 108 + this.r() * 8 : p.lane; } }
      else if (p.home === 'walk') { sp = p.pace; st = 0.62; aim = p.along > 0 ? Math.PI : 0; const off = p.homeX - p.p.x; if (Math.abs(off) > 0.3) aim = Math.atan2(-off * 0.6, -p.along); }
      else if (p.home === 'prom') { sp = p.pace; st = 0.62; const x = promenadeX(p.p.z + p.along * 2) + p.lane; aim = Math.atan2(-(x - p.p.x), -p.along * 2); } else if (p.home === 'shore' || p.home === 'wade') { sp = p.pace; st = p.home === 'wade' ? 0.28 : 0.6; aim = Math.atan2(-(p.homeX - p.p.x) * 0.3, -p.along); }
      else if (p.home === 'cross') { if (p.wait > 0 || (p.p.x * p.along < -CURB && !this.walkSign(p.p.z))) { p.wait -= dt; aim = p.along > 0 ? -Math.PI / 2 : Math.PI / 2; } else { sp = 1.7; st = 0.72; aim = p.along > 0 ? -Math.PI / 2 : Math.PI / 2; if (Math.abs(p.p.x) < CURB + 0.6) { const k = Math.round((p.p.z - 60) / 120); this.onCrosswalk.set(k, 1); } if (p.p.x * p.along > 11.4) { p.along *= -1; p.wait = 3 + this.r() * 8; } } }
      let turn = (aim - p.yaw) % 6.28319; if (turn > Math.PI) turn -= 6.28319; else if (turn < -Math.PI) turn += 6.28319; p.yaw += turn * (1 - Math.exp(-9 * dt)); if (sp) { let nx = p.p.x - Math.sin(p.yaw) * sp * dt, nz = p.p.z - Math.cos(p.yaw) * sp * dt; if (nx < -25.4) { nx = -25.4; p.v.x = Math.abs(p.v.x) + 0.2; } if (nx > 134) nx = 134; p.p.x = nx; p.p.z = nz; }
      p.stride = damp(p.stride, st, 8, dt); p.arms = damp(p.arms, arms, 8, dt); p.phase += dt * (sp ? 2.6 + sp * 1.9 : 0.8); p.p.y = Math.max(heightAt(p.p.x, p.p.z), WATER_Y - 0.62); if (!p.bed) p.q.setFromAxisAngle(UP, p.yaw);
      else { const b = p.bed; p.p.x = b.x; p.q.setFromAxisAngle(UP, b.ry); }
    }
  }
  /** One rolling body without Rapier: it only has to look right for two seconds. */
  tumble(p, dt) {
    p.t += dt; const g = heightAt(p.p.x, p.p.z), floor = Math.max(g, WATER_Y - 0.4) + 0.16; p.stride = 0.9; p.arms = 0.6; p.phase += dt * 9;
    if (p.rest > 0) { p.rest += dt; p.stride = damp(p.stride, 0, 4, dt); p.phase -= dt * 9; if (p.rest > 1.3) { const k = clamp((p.rest - 1.3) / 0.5, 0, 1); _q.setFromAxisAngle(UP, p.yaw); p.q.slerp(_q, k * 0.4); p.p.y = floor - 0.16 + (1 - k) * 0.16; if (k === 1) { p.state = 'flee'; p.t = 3.5; p.v.set(this.r() - 0.5, 0, this.r() - 0.5).normalize(); p.home = p.p.x > 57 ? 'shore' : p.p.x > 14 ? 'prom' : 'walk'; p.homeX = p.home === 'walk' ? (p.p.x < 0 ? -12.6 : 11.5) : 112; p.lane = 0; this.events.up?.(p); } } return; }
    p.v.y -= 13 * dt; p.p.addScaledVector(p.v, dt); if (p.p.x < -25.3) { p.p.x = -25.3; p.v.x = Math.abs(p.v.x) * 0.4; } const w = p.w.length(); if (w > 0.01) { _q.setFromAxisAngle(_ax.copy(p.w).divideScalar(w), w * dt); p.q.premultiply(_q); }
    if (p.p.y < floor) { p.p.y = floor; const wet = g < WATER_Y - 0.1; if (p.v.y < -3) this.events.flop?.(p, -p.v.y, wet); p.v.y = p.v.y < -2.5 ? -p.v.y * 0.32 : 0; p.v.x *= wet ? 0.5 : 0.72; p.v.z *= wet ? 0.5 : 0.72; p.w.multiplyScalar(0.62); if (Math.hypot(p.v.x, p.v.z) < 0.6 && p.v.y === 0) { p.rest = 0.001; p.yaw = this.r() * 6.28; _v.set(0, 1, 0).applyQuaternion(p.q); _ax.crossVectors(_v, _s.set(_v.x, 0, _v.z).normalize()); if (_ax.lengthSq() > 1e-4) { _q.setFromAxisAngle(_ax.normalize(), Math.acos(clamp(_v.dot(_s), -1, 1))); p.q.premultiply(_q); } } }
  }
  /** People set off together, for 4 of every 38 s; without that some of them are always on the road and the traffic never moves again. */
  walkSign(z) { const k = Math.round((z - 60) / 120); return (((this.clock + k * 13) % 38) + 38) % 38 < 4; }
  busy(z) { return this.onCrosswalk.has(Math.round((z - 60) / 120)); }
  moveZ(d) { for (const p of this.people) p.p.z += d; if (this.group) this.group.z += d; }
  draw(view) {
    for (const m of this.meshes) m.count = 0;
    for (const p of this.people) {
      if (!view.sees(p.p.x, p.p.z, 5)) continue; const mesh = Math.hypot(p.p.x - view.x, p.p.z - view.z) < NEAR ? p.mesh : p.far, G = mesh.geometry.attributes, n = mesh.count++; G.iMove.setXYZW(n, p.phase, p.stride, p.arms, p.sit); G.iWear.setXYZW(n, ...p.wear); ['iSkin', 'iHair', 'iTop', 'iLow', 'iMix'].forEach((k, i) => G[k].setXYZ(n, p.tint[i * 3], p.tint[i * 3 + 1], p.tint[i * 3 + 2]));
      if (p.state === 'fly') { _p.set(0, -0.95, 0).applyQuaternion(p.q).add(p.p); if (p.rest > 1.3) _p.lerp(p.p, clamp((p.rest - 1.3) / 0.5, 0, 1)); } else _p.set(p.p.x, p.p.y + p.lift, p.p.z); mesh.setMatrixAt(n, _m.compose(_p, p.q, _s.setScalar(p.size)));
    }
    for (const m of this.meshes) { m.instanceMatrix.needsUpdate = true; for (const k of ['iMove', 'iWear', 'iSkin', 'iHair', 'iTop', 'iLow', 'iMix']) m.geometry.attributes[k].needsUpdate = true; }
  }
}
