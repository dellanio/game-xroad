import assert from 'node:assert/strict';
import test from 'node:test';
import { L, SHORE, WATER_Y } from '../src/config.js';
import { heightAt, promenadeX, rampDistance, surfaceAt } from '../src/world/terrain.js';

test('the strip closes: both ends have the same height and the same path', () => { for (let x = -40; x <= 170; x += 3.7) assert.ok(Math.abs(heightAt(x, 0) - heightAt(x, L)) < 1e-6, `x ${x}`); assert.ok(Math.abs(promenadeX(0) - promenadeX(L)) < 1e-6); });
test('a car can drive from the road to the sea anywhere; only the lip of a dune ramp drops steeply', () => { for (let z = 0; z < L; z += 3) for (let x = 14; x < 165; x += 0.25) { const s = (heightAt(x + 0.25, z) - heightAt(x, z)) / 0.25; assert.ok(s < 1.1, `rises ${s.toFixed(2)} at ${x}, ${z}`); if (s < -1.1) assert.ok(rampDistance(z) < 6 && x > 50 && x < 52, `drops ${s.toFixed(2)} at ${x}, ${z}`); } });
test('five zones, west to east', () => { const at = (x) => surfaceAt(x, 33); assert.equal(at(-14), 'concrete'); assert.equal(at(0), 'asphalt'); assert.ok(['grass', 'concrete', 'dune'].includes(at(28))); assert.equal(at(80), 'sand'); assert.equal(at(140), 'water'); });
test('the sea floor falls away slowly and stays under water', () => { let last = 1; for (let x = SHORE + 4; x < 165; x += 2) { const h = heightAt(x, 100); assert.ok(h <= last + 0.02 && h < WATER_Y + 0.05, `x ${x} h ${h}`); last = h; } });
