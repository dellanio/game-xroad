import * as THREE from 'three';
import { LANES, clamp, damp, loopDelta } from '../config.js';
import { FLEET, RAMP } from '../vehicles/fleet.js';
import { heightAt, rampDistance } from '../world/terrain.js';
import { ROADWORK } from '../world/town.js';
import { G, RAPIER, groups } from './physics.js';

export const COUNTS = { taxi: 16, sedan: 30, suv: 17, van: 13, pickup: 17, convertible: 23, golf: 4, bus: 2, flatbed: 5 }; // 94
const PARKED = { taxi: 5, sedan: 20, suv: 11, van: 7, pickup: 12, convertible: 15 };
const RANGE = 250, ROW = [75, 225],  _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _v = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

const NEAR = 34; // metres: closer cars get the detailed model

/**
 * Cars follow their lane, keep their distance, change lane before roadwork, stop for people on the crosswalk. They are moved by
 * hand (kinematic) until something heavy touches them; from then on Rapier owns them, and once out of sight they start again.
 */
export class TrafficAI {
  constructor({ physics, fleet, field, pool, events, random }) {
    this.world = physics.world; this.fleet = fleet; this.field = field; this.pool = pool; this.events = events; this.r = random; this.cars = []; this.byCollider = new Map(); this.tick = 0;
    for (const [name, n] of Object.entries(COUNTS)) for (let i = 0; i < n; i++) {
      const f = FLEET[name], body = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -80, 0).setLinearDamping(0.15).setAngularDamping(0.5)), mask = groups(G.CAR, G.WORLD | G.HERO | G.CAR | G.LOOSE | G.RAY), add = (d) => this.world.createCollider(d.setCollisionGroups(mask).setFriction(0.42).setRestitution(0.18), body);
      const parts = [add(RAPIER.ColliderDesc.cuboid(f.half[0], f.half[1] * 0.62, f.half[2]).setTranslation(0, f.cy - f.half[1] * 0.38, f.cz ?? 0).setMass(f.mass * 0.75)), add(RAPIER.ColliderDesc.cuboid(f.half[0] * 0.78, f.half[1] * 0.38, f.half[2] * (name === 'bus' || name === 'van' || name === 'flatbed' ? 0.95 : 0.48)).setTranslation(0, f.cy + f.half[1] * 0.6, (f.cz ?? 0) + (name === 'pickup' ? -0.1 : 0.1)).setMass(f.mass * 0.25))];
      if (name === 'flatbed') { // the bed carries the hero car; its rails stop a car that comes from the side
        const { z0, y0, z1, y1, half } = RAMP; const pts = []; for (const x of [-half, half]) for (const [y, z] of [[y0, z0], [y0 - 0.1, z0], [y1, z1], [y0 - 0.1, z1]]) pts.push(x, y, z); this.world.createCollider(RAPIER.ColliderDesc.convexHull(new Float32Array(pts)).setCollisionGroups(groups(G.RAMP, G.RAY | G.HERO)).setFriction(0.1).setMass(10), body); const a = Math.atan2(y1 - y0, z0 - z1), l = Math.hypot(z0 - z1, y1 - y0); for (const k of [-1, 1]) parts.push(add(RAPIER.ColliderDesc.cuboid(0.05, 0.10, l / 2).setTranslation(k * (half + 0.03), (y0 + y1) / 2 - 0.12, (z0 + z1) / 2).setRotation(_q.setFromAxisAngle(_p.set(1, 0, 0), a)).setMass(20)), add(RAPIER.ColliderDesc.cuboid(0.05, 0.16, 2.2).setTranslation(k * 1.05, 0.5, 0.1).setMass(20)));
      }
      const car = { name, f, body, parked: i < (PARKED[name] ?? 0), state: 'drive', side: 1, lane: 0, x: 0, z: 0, v: 0, v0: 10, yaw: 0, spin: 0, wait: 0, honk: 0, free: 0, hurt: 0, smoke: 0, sway: 0, p0: new THREE.Vector3(), p1: new THREE.Vector3(), q0: new THREE.Quaternion(), q1: new THREE.Quaternion() }; for (const c of parts) this.byCollider.set(c.handle, car); this.cars.push(car);
      car.color = new THREE.Color(f.colors[i % f.colors.length]);
    }
    this.moving = this.cars.filter((c) => !c.parked);
  }

  reset(z) { this.moving.forEach((c, i) => this.enter(c, z + ((i + this.r() * 0.7) / this.moving.length - 0.5) * 2 * RANGE, z)); this.cars.filter((c) => c.parked).forEach((c) => this.enter(c, z + (this.r() - 0.5) * 2 * ROW[1], z)); }

  /** Puts a car into the street near z, in a gap. */
  enter(c, z, eye) {
    for (let i = 0; i < (c.parked ? 40 : 14); i++) {
      const s = this.r() < 0.5 ? 1 : -1, lane = c.name === 'bus' || c.name === 'golf' ? 1 : this.r() < 0.5 ? 0 : 1; let zz = z + (this.r() - 0.5) * i * 9; if (c.parked) { zz = Math.round(zz / 7) * 7 + 3.5; if (rampDistance(zz) < 9) continue; } else if (lane === 1 && this.closed(s, zz, 45)) continue;
      const x = c.parked ? s * 8.28 : s * LANES[lane], long = c.f.half[2] + (c.parked ? 0.9 : 5); if (this.cars.some((o) => o !== c && o.x * s > 0 && Math.abs(o.x - x) < 2 && Math.abs(o.z - zz) < long + o.f.half[2])) continue; if (Math.abs(zz - eye) < 25 && Math.abs(x - 1.85) < 2.5 && !c.parked) continue; if (c.parked && this.closed(s, zz, 30)) continue;
      Object.assign(c, { side: s, lane, x, z: zz, state: 'drive', v0: c.parked ? 0 : c.name === 'golf' ? 6.5 : (lane ? 10.5 : 13) + this.r() * 3, yaw: s > 0 ? 0 : Math.PI, wait: 0, hurt: 0, smoke: 0, free: 0, sway: 0 }); c.v = c.v0; c.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true); this.move(c); c.p0.copy(c.p1); c.q0.copy(c.q1); c.body.setTranslation(c.p1, true); c.body.setRotation(c.q1, true); return true;
    }
    c.z = eye + (z > eye ? 1 : -1) * (RANGE - 2); c.x = -60; c.state = 'out'; c.body.setTranslation({ x: 0, y: -80, z: c.z }, true); c.p1.set(0, -80, c.z); c.p0.copy(c.p1); return false;
  }
  closed(side, z, reach) { return ROADWORK.some((w) => { if (w.side !== side) return false; const d = loopDelta(z, w.z) * side; return d > -w.len / 2 - 8 && d < w.len / 2 + reach; }); }
  move(c) { const y = 0.02 + Math.max(0, heightAt(c.x, c.z)); c.p0.copy(c.p1); c.q0.copy(c.q1); c.p1.set(c.x, y, c.z); c.q1.setFromAxisAngle(UP, c.yaw); }

  /** Before world.step(). */
  step(dt, hero, crossing) {
    this.tick++; const hp = hero.now.p, hv = hero.velocity; let heroAhead;
    for (const c of this.cars) {
      const away = c.z - hp.z; if (c.parked && c.state === 'drive') { const ahead = Math.abs(hero.velocity.z) > 4 ? Math.sign(hero.velocity.z) : 0; if (ahead && away * ahead < -ROW[0]) { this.enter(c, hp.z + ahead * (ROW[1] - this.r() * 14), hp.z); continue; } }
      if (Math.abs(away) > RANGE + 6 || c.state === 'out') { if (c.state === 'out' && this.tick % 40) continue; this.enter(c, hp.z - Math.sign(away || 1) * (RANGE - this.r() * 14), hp.z); continue; }
      if (c.state === 'loose') { this.fall(c, dt, hero); continue; }
      const dir = -c.side, dx = hp.x - c.x, dz = hp.z - c.z;
      // the hero car is close: hand over to the physics just before they touch
      const reachZ = c.f.half[2] + 2.4 + Math.abs(hv.z - c.v * dir) * dt * 2.5, reachX = c.f.half[0] + 1.15 + Math.abs(hv.x) * dt * 2.5, bed = c.name === 'flatbed' && Math.abs(dx) < 1.4 && (dz * -dir > 1 || hp.y > 1.6); // coming from behind it is a ramp, not an obstacle
      if (Math.abs(dx) < reachX && Math.abs(dz) < reachZ + (c.name === 'flatbed' ? 3.6 : 0) && hp.y - 0.35 < c.f.cy + c.f.half[1] + 0.3 && !bed) { const rel = _v.set(hv.x, 0, hv.z - c.v * dir).length(); if (rel > 1.2) { this.loosen(c); continue; } }
      if (c.parked) { this.move(c); c.body.setNextKinematicTranslation(c.p1); c.body.setNextKinematicRotation(c.q1); continue; }
      // how fast may it go: the one in front, roadwork, people crossing, the hero car
      let gap = 200, lead = 30; for (const o of this.moving) if (o !== c && o.state !== 'out' && Math.abs(o.x - c.x) < 1.9) { const d = (o.z - c.z) * dir; if (d > 0 && d - o.f.half[2] - c.f.half[2] - (o.name === 'flatbed' ? 2 : 0) < gap) { gap = d - o.f.half[2] - c.f.half[2] - (o.name === 'flatbed' ? 2 : 0); lead = o.state === 'loose' ? 0 : o.side === c.side ? o.v : 0; } }
      heroAhead = dz * dir; if (Math.abs(dx) < 2.1 && heroAhead > 0 && hp.y < 2) { const d = heroAhead - 2.2 - c.f.half[2]; if (d < gap) { gap = d; lead = Math.max(0, hv.z * dir); if (d < 7 && lead < 2) { c.wait += dt; if (c.wait > 1.4) { c.wait = -2.5 - this.r() * 3; this.events.honk?.(c); } } if (hv.z * dir < -8 && d < 45) { c.sway = damp(c.sway, c.side * 1.1, 3, dt); if (c.honk <= 0) { c.honk = 4; this.events.honk?.(c); } } } } else c.sway = damp(c.sway, 0, 1.5, dt); c.honk -= dt;
      if (c.lane === 1 && this.closed(c.side, c.z, 62)) { if (!this.moving.some((o) => o !== c && o.side === c.side && Math.abs(o.x - c.side * LANES[0]) < 1.5 && Math.abs(o.z - c.z) < 5 + c.f.half[2] + o.f.half[2])) c.lane = 0; else gap = Math.min(gap, Math.max(0.5, this.toClosure(c) - 14)); }
      const m = ((c.z % 120) + 120) % 120 - 60, stop = -m * dir - c.f.half[2] - 3.4; if (crossing.busy(c.z) && stop > -0.5 && stop < 45 && stop > (c.v * c.v) / 14 - 2) { if (stop < gap) { gap = stop; lead = 0; } }
      const want = 2.2 + c.v * 1.15 + (c.v * (c.v - lead)) / 7, acc = 2.4 * (1 - (c.v / c.v0) ** 4 - (gap < 190 ? (want / Math.max(gap, 0.3)) ** 2 : 0)); c.v = Math.max(0, c.v + clamp(acc, -11, 2.4) * dt); c.z += c.v * dir * dt;
      const tx = c.side * LANES[c.lane] + c.sway, vx = clamp((tx - c.x) * 0.9, -2, 2) * Math.min(1, c.v / 5); c.x += vx * dt; c.yaw = c.side > 0 ? -Math.atan2(vx, Math.max(c.v, 1)) : Math.PI + Math.atan2(vx, Math.max(c.v, 1));
      c.spin += (c.v * dt) / c.f.r; this.move(c); c.body.setNextKinematicTranslation(c.p1); c.body.setNextKinematicRotation(c.q1);
    }
  }
  toClosure(c) { let best = 200; for (const w of ROADWORK) if (w.side === c.side) { const d = loopDelta(c.z, w.z) * c.side - w.len / 2; if (d > 0) best = Math.min(best, d); } return best; }

  loosen(c, extra) { if (c.state === 'loose') return; c.state = 'loose'; c.free = 0; const b = c.body; b.setBodyType(RAPIER.RigidBodyType.Dynamic, true); b.setTranslation(c.p1, true); b.setRotation(c.q1, true); b.setLinvel({ x: 0, y: 0, z: c.v * -c.side }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true); if (extra) b.applyImpulse(extra, true); }

  /** A real hit, with the force Rapier measured. Adds the lift and spin that make a crash worth watching. */
  crash(c, hero, force) {
    if (c.name === 'flatbed' && c.state !== 'loose' && hero.now.p.y > c.p1.y + 0.9 && Math.abs(hero.now.p.x - c.x) < 1.5) return false; // on the bed
    if (c.state !== 'loose') this.loosen(c); const now = performance.now(); if (now - c.hurt < 450) return false; c.hurt = now; const v = hero.velocity, rel = Math.hypot(v.x, v.z + c.v * c.side), k = clamp(rel / 30, 0, 1.4); if (rel < 2.5) return false; const m = c.f.mass, heavy = m > 2500 ? 0.35 : 1;
    c.body.applyImpulse({ x: v.x * m * 0.16 * heavy + (c.x - hero.now.p.x) * m * k * 0.9 * heavy, y: m * k * 4.6 * heavy, z: v.z * m * 0.20 * heavy }, true); c.body.applyTorqueImpulse({ x: (Math.random() - 0.5) * m * k * 2.2 * heavy, y: (Math.random() - 0.5) * m * k * 5 * heavy, z: (Math.random() - 0.5) * m * k * 3.2 * heavy }, true); c.smoke = 7; this.events.crash?.(c, rel, force); return true;
  }
  fall(c, dt, hero) { // after a hit
    const t = c.body.translation(), v = c.body.linvel(); c.p0.copy(c.p1); c.q0.copy(c.q1); c.p1.copy(t); c.q1.copy(c.body.rotation()); c.x = t.x; c.z = t.z; c.free += dt; const sp = Math.hypot(v.x, v.z); c.v = sp; c.spin += (sp * dt) / c.f.r; if (c.smoke > 0) c.smoke -= dt; if (t.y < -8) { c.z = hero.now.p.z + 2 * RANGE; return; }
    if (sp > 5) this.field.near(t.x, t.z, 3.2, (it) => { if (it.alive && it.t.mass < 320 && t.y < it.y + 1.6 && Math.hypot(it.x - t.x, loopDelta(it.z, t.z)) < 1.5 + it.t.r) this.pool.strike(it, _v.set(v.x, v.y, v.z).multiplyScalar(0.8), t, 1); });
    // it was only a near miss: drive on
    if (c.free > 2 && !c.smoke && Math.abs(c.x - c.side * (c.parked ? 8.28 : LANES[c.lane])) < 1.2 && Math.abs(hero.now.p.z - c.z) > 8) { _p.set(0, 1, 0).applyQuaternion(c.q1); if (_p.y > 0.97) { c.state = 'drive'; c.v = c.parked ? 0 : Math.min(sp, c.v0); c.yaw = c.side > 0 ? 0 : Math.PI; c.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true); this.move(c); } }
    if (c.free > 4 && hero.now.p.z !== undefined && Math.abs(c.z - hero.now.p.z) > 140 && (c.z - hero.now.p.z) * hero.velocity.z < 0) c.z = hero.now.p.z + Math.sign(c.z - hero.now.p.z) * (RANGE + 20); // far behind: use it again
  }
  after() { for (const c of this.cars) if (c.state === 'loose') { c.p1.copy(c.body.translation()); c.q1.copy(c.body.rotation()); } }
  moveZ(d) { for (const c of this.cars) { c.z += d; c.p0.z += d; c.p1.z += d; const t = c.body.translation(); c.body.setTranslation({ x: t.x, y: t.y, z: t.z + d }, true); } }

  draw(alpha, view) {
    const W = this.fleet.wheels, B = this.fleet.bodies, used = [0, 0]; for (const n in B) for (const m of B[n]) m.count = 0;
    for (const c of this.cars) {
      if (c.p1.y < -20 || !view.sees(c.p1.x, c.p1.z, 14)) continue; const far = Math.hypot(c.p1.x - view.x, c.p1.z - view.z) > NEAR ? 1 : 0, mesh = B[c.name][far];
      _p.lerpVectors(c.p0, c.p1, alpha); _q.slerpQuaternions(c.q0, c.q1, alpha); _m.compose(_p, _q, _s); mesh.setMatrixAt(mesh.count, _m); mesh.setColorAt(mesh.count++, c.color); const f = c.f, w = c.name === 'bus' || c.name === 'flatbed' ? 0.48 : 0.36;
      for (const z of f.wheels) for (const s of [-1, 1]) { _m2.makeRotationX(s < 0 ? c.spin : -c.spin); const e = _m2.elements; if (s < 0) { for (const j of [0, 4, 8]) { e[j] *= -1; e[j + 2] *= -1; } } for (let j = 0; j < 3; j++) { e[j] *= w; e[4 + j] *= f.r; e[8 + j] *= f.r; } e[12] = s * f.track; e[13] = f.r; e[14] = z; _m2.premultiply(_m); W[far].setMatrixAt(used[far]++, _m2); }
    }
    W.forEach((w, i) => { w.count = used[i]; w.instanceMatrix.needsUpdate = true; }); for (const [pane, body] of this.fleet.panes) pane.count = body.count; for (const n in B) for (const m of B[n]) m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
  }
}
