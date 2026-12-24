// The car, driven without pictures: speeds, corners, slides, jumps, water.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEEP, MPH, STEP } from '../src/config.js';
import { Hero } from '../src/game/hero.js';
import { createPhysics } from '../src/game/physics.js';

const none = { throttle: 0, steer: 0, handbrake: false, boost: false };
async function rig() {
  const physics = await createPhysics([]), hero = new Hero({ physics, model: null, events: {} }); let t = 0;
  const drive = (seconds, input, each) => { for (let i = 0; i < seconds / STEP; i++) { physics.follow(hero.now.p.z); hero.step(STEP, { ...none, ...input }, t); physics.world.step(); hero.after(STEP); t += STEP; if (each?.(t) === false) break; } return hero; };
  return { physics, hero, drive };
}
const report = (n, v) => console.log(`  ${n}: ${v}`);

test('stands still on its springs', async () => { const { hero, drive } = await rig(); drive(2, {}); assert.ok(hero.speed < 0.05, `creeps at ${hero.speed}`); assert.equal(hero.contacts, 4); assert.ok(Math.abs(hero.now.p.y - 0.47) < 0.05, `height ${hero.now.p.y}`); });

test('0 to 60 mph in about three seconds, top speed near 95, boost near 110', async () => {
  const { hero, drive } = await rig(); let at60 = 0, k = 0; drive(14, { throttle: 1 }, () => { k += STEP; if (!at60 && hero.mph > 60) at60 = k; }); report('0-60 s', at60.toFixed(2)); report('top mph', hero.mph.toFixed(1)); assert.ok(at60 > 2 && at60 < 4.2); assert.ok(hero.mph > 88 && hero.mph < 100); assert.ok(Math.abs(hero.now.p.x - 1.85) < 0.6, 'runs straight');
  drive(3.4, { throttle: 1, boost: true }); report('boost mph', hero.mph.toFixed(1)); assert.ok(hero.mph > 103 && hero.mph < 113);
});

test('brakes from top speed in under 90 m', async () => { const { hero, drive } = await rig(); drive(10, { throttle: 1 }); const z = hero.now.p.z; drive(6, { throttle: -1 }, () => hero.forward > 0.5); const d = z - hero.now.p.z; report('brake m', d.toFixed(0)); assert.ok(d < 90); });

test('sand is slower than asphalt, water slower the deeper it gets', async () => {
  const sand = await rig(); sand.hero.place(86, 40, 0); sand.drive(12, { throttle: 1 }); report('sand mph', sand.hero.mph.toFixed(1)); assert.ok(sand.hero.mph > 68 && sand.hero.mph < 86);
  const shallow = await rig(); shallow.hero.place(121, 40, 0, 35); shallow.drive(5, { throttle: 1 }); report('shallow mph', `${shallow.hero.mph.toFixed(1)} at x ${shallow.hero.now.p.x.toFixed(0)}`);
  const deep = await rig(); deep.hero.place(133, 40, 0, 35); deep.drive(4, { throttle: 1 }); report('deep mph', `${deep.hero.mph.toFixed(1)} at x ${deep.hero.now.p.x.toFixed(0)}, y ${deep.hero.now.p.y.toFixed(2)}`); assert.ok(deep.hero.mph < shallow.hero.mph && deep.hero.mph > 30 && deep.hero.mph < 62);
});

test('the open sea sends it back', async () => { const { hero, drive } = await rig(); hero.place(120, 40, -Math.PI / 2, 25); let far = 0; drive(9, { throttle: 1 }, () => { far = Math.max(far, hero.now.p.x); }); report('furthest x', far.toFixed(0)); assert.ok(far < DEEP + 6 && far > 135); assert.ok(hero.now.p.y > -1.2, `sank to ${hero.now.p.y}`); });

test('turns with grip and stays on its wheels', async () => {
  const { hero, drive } = await rig(); hero.place(1.85, 40, 0, 20); const y0 = hero.yaw; drive(1, { throttle: 0.4, steer: 1 }); const turn = y0 - hero.yaw; report('turn in 1 s at 45 mph, degrees', ((turn * 180) / Math.PI).toFixed(0)); assert.ok(turn > 0.5 && turn < 1.6); assert.ok(Math.abs(hero.beta) < 0.3, `slip ${hero.beta}`);
  let tilt = 1; const b = await rig(); b.hero.place(85, 40, 0, 32); b.drive(5, { throttle: 1, steer: 1 }, () => { const q = b.hero.now.q; tilt = Math.min(tilt, 1 - 2 * (q.x * q.x + q.z * q.z)); }); report('least upright on sand', tilt.toFixed(2)); assert.ok(tilt > 0.75);
});

test('handbrake starts a slide that can be held and ends straight', async () => {
  const { hero, drive } = await rig(); hero.place(86, 40, 0, 27); let max = 0; drive(0.7, { throttle: 1, steer: 1, handbrake: true }, () => { max = Math.max(max, Math.abs(hero.beta)); }); drive(1.6, { throttle: 1, steer: 1 }, () => { max = Math.max(max, Math.abs(hero.beta)); }); report('slide degrees', ((max * 180) / Math.PI).toFixed(0)); report('mph in the slide', hero.mph.toFixed(0)); assert.ok(max > 0.4 && max < 1.25); assert.ok(hero.mph > 30); drive(1.6, { throttle: 1 }); report('slip after', hero.beta.toFixed(2)); assert.ok(Math.abs(hero.beta) < 0.12);
});

test('ramp over the dune gives air and a landing on the wheels', async () => {
  const { hero, drive } = await rig(); hero.place(20, 60, -Math.PI / 2, 24); let air = 0, high = 0; drive(4.5, { throttle: 1 }, () => { air = Math.max(air, hero.air); high = Math.max(high, hero.now.p.y); }); report('air s', air.toFixed(2)); report('height m', high.toFixed(1)); report('x after', hero.now.p.x.toFixed(0)); assert.ok(air > 0.7 && air < 3); const q = hero.now.q; assert.ok(1 - 2 * (q.x * q.x + q.z * q.z) > 0.8, 'upright');
});

test('back on its wheels three seconds after landing on the roof', async () => { const { hero, drive } = await rig(); hero.place(1.85, 40, 0); hero.body.setRotation({ x: 0, y: 0, z: 1, w: 0 }, true); hero.body.setTranslation({ x: 1.85, y: 1.2, z: 40 }, true); drive(2, {}); let q = hero.now.q; assert.ok(1 - 2 * (q.x * q.x + q.z * q.z) < 0, 'on the roof'); drive(4, {}); q = hero.now.q; assert.ok(1 - 2 * (q.x * q.x + q.z * q.z) > 0.9); });

test('random driving never breaks the numbers', async () => { const { hero, drive } = await rig(); let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 60; i++) { const input = { throttle: r() < 0.8 ? 1 : -1, steer: Math.round(r() * 2 - 1), handbrake: r() < 0.2, boost: r() < 0.3 }; drive(0.7, input); assert.ok(Number.isFinite(hero.now.p.x + hero.now.p.y + hero.now.p.z + hero.now.q.w)); assert.ok(hero.now.p.y > -2 && hero.now.p.y < 14, `y ${hero.now.p.y}`); if (hero.now.p.x < -19) hero.reset(); } report('ended at', `${hero.now.p.x.toFixed(0)}, ${hero.now.p.z.toFixed(0)}`); void MPH; });
