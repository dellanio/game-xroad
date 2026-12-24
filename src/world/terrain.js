import * as THREE from 'three';
import { BEACH, CHUNK, CREST, CURB, DEEP, L, PARK_E, SHORE, WALK_E, WATER_Y, clamp, fold, lerp, smooth } from '../config.js';
import { loopNoise } from '../core/random.js';

// The ground is one function. The mesh that is drawn, the collider and every actor read the same numbers.

/** Paths that cross the park, climb and end in the air over the beach. One every 120 m, facing a crosswalk. */
export const RAMP_EVERY = 120;
export const rampDistance = (z) => { const m = ((z % RAMP_EVERY) + RAMP_EVERY) % RAMP_EVERY; return Math.abs(m - RAMP_EVERY / 2); };
/** Winding promenade between the palms. */
export const promenadeX = (z) => 32.5 + 1.6 * Math.sin((z / 240) * Math.PI * 2);

/** Grass humps in the park, along the direction of travel: gentle on one side, gentle on the other, 1.5 m of air in the middle. */
export const HUMPS = [];
for (let k = 0; k < 12; k++) HUMPS.push({ x: k % 2 ? 24.5 : 21.5, z: k * 120 + 2, half: 11, wide: 4.6, h: 1.45 });

function baseline(x) {
  if (x < WALK_E) return 0.15;
  if (x < 17) return lerp(0.15, 0.55, smooth(WALK_E, 17, x));
  if (x < PARK_E) return 0.55;
  if (x < BEACH) return lerp(0.55, 0.95, (x - PARK_E) / (BEACH - PARK_E));
  if (x < SHORE) return lerp(0.95, WATER_Y, (x - BEACH) / (SHORE - BEACH));
  if (x < DEEP) return WATER_Y - (x - SHORE) * 0.034;
  return Math.max(WATER_Y - (DEEP - SHORE) * 0.034 - (x - DEEP) * 0.07, -9);
}

export function heightAt(x, z) {
  if (x < CURB - 0.05) {
    if (x > -CURB + 0.05) return 0.05 * (1 - (x / CURB) ** 2); // crowned road
    return 0.15 * smooth(-CURB + 0.05, -CURB - 0.2, x);
  }
  if (x < WALK_E) return 0.15 * smooth(CURB - 0.05, CURB + 0.2, x);
  z = fold(z);
  let h = baseline(x);
  if (x < PARK_E + 2) {
    h += loopNoise(x, z, 9, L) * 0.09 * smooth(15, 20, x);
    for (const p of HUMPS) {
      let d = z - p.z; if (d > L / 2) d -= L;
      if (d > -p.half && d < p.half && Math.abs(x - p.x) < p.wide) h += p.h * Math.cos((d / p.half) * Math.PI / 2) ** 2 * smooth(p.wide, p.wide * 0.55, Math.abs(x - p.x));
    }
  }
  if (x > PARK_E && x < BEACH) { // dune
    const s = Math.sin(((x - PARK_E) / (BEACH - PARK_E)) * Math.PI);
    h += s * s * (1.25 + 0.65 * loopNoise(3, z, 15, L) + 0.25 * loopNoise(x, z, 5, L));
  } else if (x >= BEACH && x < SHORE + 6) {
    const k = smooth(BEACH, BEACH + 5, x) * smooth(SHORE + 6, SHORE - 14, x);
    h += k * (0.085 * loopNoise(x, z, 7.5, L) + 0.025 * loopNoise(x + 50, z, 2.5, L));
  }
  const rd = rampDistance(z);
  if (rd < 7 && x > 36 && x < 54) {
    const w = smooth(6.6, 4.4, rd);
    const top = 0.55 + clamp(x - 37, 0, CREST - 37) * 0.205;
    const profile = x <= CREST ? top : lerp(top, h * 0.6 + 0.35, smooth(CREST, CREST + 1.6, x));
    h = lerp(h, x < 37 ? h : profile, w);
  }
  return h;
}

export function normalAt(x, z, out) {
  const e = 0.25;
  return out.set(heightAt(x - e, z) - heightAt(x + e, z), 2 * e, heightAt(x, z - e) - heightAt(x, z + e)).normalize();
}

/** What the wheels are on. */
export function surfaceAt(x, z, y = 0) {
  if (Math.abs(x) < CURB) return 'asphalt';
  if (x < WALK_E) return 'concrete';
  if (x < PARK_E) return rampDistance(z) < 3.8 || Math.abs(x - promenadeX(z)) < 2.4 ? 'concrete' : 'grass';
  if (x < CREST + 0.6 && rampDistance(z) < 3.8) return 'concrete';
  if (x < BEACH - 3) return 'dune';
  return heightAt(x, z) < WATER_Y - 0.03 && y < WATER_Y + 0.6 ? 'water' : 'sand';
}

const range = (a, b, step) => { const r = []; for (let v = a; v < b - 1e-6; v += step) r.push(v); return r; };
export const EAST_X = [CURB - 0.05, CURB + 0.08, CURB + 0.2, 11.5, WALK_E, 14.5, 15.6, 17, ...range(18.5, 37, 1.5), 37, ...range(38.3, CREST, 1.3), CREST, CREST + 0.5, CREST + 1, CREST + 1.6, ...range(CREST + 2.4, BEACH, 1.1), BEACH, ...range(59, SHORE + 6, 2), ...range(SHORE + 6, DEEP + 4, 4), DEEP + 10, DEEP + 25, DEEP + 60, DEEP + 130];
const WEST_X = [-60, -CURB - 0.2, -CURB - 0.08, -CURB + 0.05, -6, -3, 0, 3, 6];

function grid(xs, z0, dz, rows) {
  const pos = new Float32Array(xs.length * (rows + 1) * 3), idx = new Uint32Array((xs.length - 1) * rows * 6);
  let p = 0, q = 0;
  for (let r = 0; r <= rows; r++) for (const x of xs) { pos[p++] = x; pos[p++] = heightAt(x, z0 + r * dz); pos[p++] = r * dz; }
  const w = xs.length;
  for (let r = 0; r < rows; r++) for (let c = 0; c < w - 1; c++) { const a = r * w + c, b = a + 1, d = a + w, e = d + 1; idx[q++] = a; idx[q++] = d; idx[q++] = b; idx[q++] = b; idx[q++] = d; idx[q++] = e; }
  return { pos, idx };
}

/** Drawn ground from the east kerb into the sea, for one chunk. Local z goes from 0 to CHUNK. */
export function eastGeometry(chunk) {
  const z0 = chunk * CHUNK, { pos, idx } = grid(EAST_X, z0, 1.5, CHUNK / 1.5);
  const nor = new Float32Array(pos.length), n = new THREE.Vector3();
  for (let i = 0; i < pos.length; i += 3) { normalAt(Math.max(pos[i], CURB + 0.5), z0 + pos[i + 2], n); if (pos[i] < CURB + 0.15) n.set(-0.6, 0.8, 0); n.toArray(nor, i); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  return g;
}

/** The same ground, from the hotels to the deep sea, for the physics. */
export function groundTrimesh(chunk) {
  const { pos, idx } = grid([...WEST_X, ...EAST_X], chunk * CHUNK, 2, CHUNK / 2);
  return { vertices: pos, indices: idx };
}
