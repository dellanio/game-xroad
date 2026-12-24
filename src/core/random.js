/** Small seeded generator: the town is the same in every session. */
export function rng(seed) {
  let s = seed >>> 0;
  const next = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  next.range = (a, b) => a + (b - a) * next();
  next.int = (a, b) => a + Math.floor((b - a + 1) * next());
  next.pick = (list) => list[Math.floor(next() * list.length)];
  next.chance = (p) => next() < p;
  return next;
}

const hash = (x, z) => { let h = Math.imul(x, 374761393) + Math.imul(z, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/** Value noise in -1..1 that repeats every `period` metres of z. `period / cell` must be whole. */
export function loopNoise(x, z, cell, period) {
  const fx = x / cell, fz = z / cell, n = Math.round(period / cell);
  const ix = Math.floor(fx), iz = Math.floor(fz);
  let u = fx - ix, v = fz - iz;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  const z0 = ((iz % n) + n) % n, z1 = (z0 + 1) % n;
  const a = hash(ix, z0), b = hash(ix + 1, z0), c = hash(ix, z1), d = hash(ix + 1, z1);
  return ((a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v) * 2 - 1;
}
