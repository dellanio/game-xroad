// Every number that more than one system needs. Metres, seconds, radians. North (forward) is -Z, the sea is +X.
export const L = 1440;           // the strip repeats every 1,440 m
export const CHUNK = 60;
export const CHUNKS = L / CHUNK;

export const FRONT = -19;        // hotel facades
export const ARCADE = -26;       // back wall of the arcade
export const BACK = -46;         // back of the hotels
export const CURB = 9.4;         // half of the road
export const WALK_E = 13.5;      // the park starts here
export const PARK_E = 42;        // the dune starts here
export const CREST = 50;         // lip of the ramps
export const BEACH = 57;
export const SHORE = 118;
export const DEEP = 163;         // from here the sea pushes back
export const WATER_Y = -0.35;
export const LANES = [1.85, 5.35]; // distance from the centre line, both directions

export const SUN = { dir: [0.72, 0.80, 0.22], color: 0xfff1dc, intensity: 4.6 };
export const EXPOSURE = 0.80;
export const FOG = { color: 0xb9d7ea, density: 0.00115 };

export const MPH = 2.23694;
export const STEP = 1 / 60;

export const POOL = { bodies: 120, particles: 600, vehicles: 127, people: 190, litter: 160 };

/** Loops of 1,440 m: z folded into [0, L). */
export const fold = (z) => { const m = z % L; return m < 0 ? m + L : m; };
/** Signed shortest distance between two z on the loop. */
export const loopDelta = (a, b) => { let d = (a - b) % L; if (d > L / 2) d -= L; else if (d < -L / 2) d += L; return d; };
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Frame-rate independent approach. */
export const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));
