import RAPIER from '@dimforge/rapier3d-compat';
import { ARCADE, BACK, CHUNK, CHUNKS, FRONT, L, STEP, loopDelta } from '../config.js';
import { GROUND_H } from '../world/hotels.js';
import { groundTrimesh } from '../world/terrain.js';

export { RAPIER };
export const GRAVITY = 12.5; // a little heavier than Earth: jumps land before they get boring

// Who touches whom. The hero car never collides with small objects: it knocks them out of the way (see destructibles.js).
export const G = { WORLD: 1, HERO: 2, CAR: 4, LOOSE: 8, RAMP: 16, RAY: 32 };
export const groups = (is, hits) => ((is << 16) | hits) >>> 0;

/** Rapier world with the ground and the hotels. The 24 pieces of the strip are moved so that the nearest copy is always here. */
export async function createPhysics(solids) {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 }); world.timestep = STEP;
  const mask = groups(G.WORLD, G.HERO | G.CAR | G.LOOSE | G.RAY), pieces = [];
  for (let c = 0; c < CHUNKS; c++) {
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed()), add = (d) => world.createCollider(d.setCollisionGroups(mask), body);
    const { vertices, indices } = groundTrimesh(c); const ground = add(RAPIER.ColliderDesc.trimesh(vertices, indices, RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES).setFriction(0.9));
    for (const s of solids) if (s.chunk === c) { const d = (s.z1 - s.z0) / 2, z = (s.z0 + s.z1) / 2; add(RAPIER.ColliderDesc.cuboid((ARCADE - BACK) / 2, s.top / 2, d).setTranslation((ARCADE + BACK) / 2, s.top / 2, z).setFriction(0.25)); add(RAPIER.ColliderDesc.cuboid((FRONT - ARCADE) / 2, (s.top - GROUND_H) / 2, d).setTranslation((FRONT + ARCADE) / 2, (s.top + GROUND_H) / 2, z).setFriction(0.25)); }
    pieces.push({ body, ground, handle: ground.handle, z: NaN });
  }
  const grounds = new Set(pieces.map((p) => p.handle));
  /** Keeps every piece within half a loop of z. */
  const follow = (z) => { pieces.forEach((p, c) => { const at = Math.round((z + loopDelta(c * CHUNK + CHUNK / 2, z) - CHUNK / 2 - c * CHUNK) / L) * L + c * CHUNK; if (at !== p.z) { p.z = at; p.body.setTranslation({ x: 0, y: 0, z: at }, false); } }); };
  follow(0); world.step();
  return { world, follow, isGround: (handle) => grounds.has(handle) };
}
