import * as THREE from 'three';
import { CURB, DEEP, LANES, MPH, WATER_Y, clamp, damp, lerp, smooth } from '../config.js';
import { heightAt, normalAt, surfaceAt } from '../world/terrain.js';
import { waveHeight } from '../world/sea.js';
import { HERO } from '../vehicles/hero-model.js';
import { G, GRAVITY, RAPIER, groups } from './physics.js';

const M = 1300, COM = 0.42, REST = 0.375, DROOP = 0.11, K = 40600, C = 3900, BASE = HERO.rear - HERO.front;
export const TOP = 43.4, BOOST_TOP = 49.6; // m/s on asphalt: 97 and 111 mph

// grip, rolling drag in m/s², share of the top speed
export const SURFACES = { asphalt: [1.95, 0, 1], concrete: [1.85, 0.1, 1], grass: [1.35, 1.3, 0.93], dune: [1.05, 2.4, 0.82], sand: [1.12, 1.7, 0.9], water: [1.05, 1.0, 0.97] };
const WHEELS = [[-HERO.track, HERO.front], [HERO.track, HERO.front], [-HERO.trackR, HERO.rear], [HERO.trackR, HERO.rear]];

const v3 = () => new THREE.Vector3();
const right = v3(), up = v3(), fwd = v3(), vel = v3(), ang = v3(), pos = v3(), r = v3(), n = v3(), f = v3(), s = v3(), vc = v3(), F = v3(), T = v3(), P = v3(), _a = v3(), quat = new THREE.Quaternion(), _q = new THREE.Quaternion();

/**
 * Arcade car on four Rapier ray casts. Springs hold the body, tyres push sideways up to the grip of the surface under each
 * wheel, and a few assists do what a good driver would: hold a slide, keep the nose level in the air, get back on the wheels.
 */
export class Hero {
  constructor({ physics, model, events }) {
    this.physics = physics; this.world = physics.world; this.model = model; this.events = events;
    this.body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setCcdEnabled(true).setCanSleep(false).setAdditionalMassProperties(M, { x: 0, y: 0, z: 0 }, { x: 2100, y: 2300, z: 850 }, { x: 0, y: 0, z: 0, w: 1 }));
    const mask = groups(G.HERO, G.WORLD | G.CAR | G.RAMP), shell = (d) => this.world.createCollider(d.setDensity(0).setFriction(0.18).setRestitution(0.12).setCollisionGroups(mask).setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(9000), this.body);
    this.shells = [shell(RAPIER.ColliderDesc.roundCuboid(0.86, 0.15, 1.95, 0.12).setTranslation(0, 0.10, 0)), shell(RAPIER.ColliderDesc.roundCuboid(0.48, 0.14, 0.62, 0.08).setTranslation(0, 0.47, 0.15))];
    this.wheels = WHEELS.map(([x, z], i) => ({ x, z, steers: i < 2, hit: false, c: 0, y: 0, spin: 0, slip: 0, load: 0, surface: 'asphalt', px: 0, py: 0, pz: 0 }));
    this.steer = 0; this.drift = 0; this.boost = 1; this.boosting = false; this.speed = 0; this.forward = 0; this.air = 0; this.down = 0; this.surface = 'asphalt'; this.throttle = 0; this.braking = false; this.gear = 1; this.rpm = 0.15; this.depth = 0; this.shift = 0; this.beta = 0;
    this.prev = { p: v3(), q: new THREE.Quaternion() }; this.now = { p: v3(), q: new THREE.Quaternion() }; this.velocity = v3(); this.normal = v3().set(0, 1, 0); this.lean = { x: 0, z: 0, vx: 0, vz: 0 }; this.lastV = v3(); this.accel = v3();
    this.place(LANES[0], 40, 0);
  }

  place(x, z, yaw = 0, speed = 0, lift = 0.02) {
    const q = _q.setFromAxisAngle(_a.set(0, 1, 0), yaw), y = heightAt(x, z) + COM + lift; this.body.setTranslation({ x, y: Math.max(y, WATER_Y + 0.1), z }, true); this.body.setRotation(q, true); this.body.setLinvel({ x: -Math.sin(yaw) * speed, y: 0, z: -Math.cos(yaw) * speed }, true); this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.read(); this.prev.p.copy(this.now.p); this.prev.q.copy(this.now.q); this.drift = 0; this.down = 0; this.air = 0; this.lastV.copy(this.velocity);
  }
  read() { this.prev.p.copy(this.now.p); this.prev.q.copy(this.now.q); this.now.p.copy(this.body.translation()); this.now.q.copy(this.body.rotation()); this.velocity.copy(this.body.linvel()); }
  get yaw() { _a.set(0, 0, -1).applyQuaternion(this.now.q); return Math.atan2(-_a.x, -_a.z); }

  /** Upright, stopped, where it stands; back to the road if that place is no good for a car. */
  reset() { const p = this.now.p; let x = p.x, yaw = this.yaw; if (x < -18 || x > 128) { x = x < 0 ? -LANES[0] : LANES[0]; } if (Math.abs(x) < CURB) yaw = x > 0 ? 0 : Math.PI; this.place(x, p.z, yaw, 0, 0.35); }

  force(at, v) { this.body.addForceAtPoint(v, at, true); }

  step(dt, input, time) {
    const b = this.body, w = this.wheels; b.resetForces(true); b.resetTorques(true); pos.copy(b.translation()); quat.copy(b.rotation()); vel.copy(b.linvel()); ang.copy(b.angvel());
    right.set(1, 0, 0).applyQuaternion(quat); up.set(0, 1, 0).applyQuaternion(quat); fwd.set(0, 0, -1).applyQuaternion(quat);
    const speed = vel.length(), ahead = vel.dot(fwd), side = vel.dot(right); this.speed = speed; this.forward = ahead; const flat = Math.hypot(vel.x, vel.z);
    const thr = input.throttle, hand = input.handbrake, reversing = thr < 0 && ahead < 1.5;

    // boost: 3.5 s full, refills in 8 s
    this.boosting = input.boost && this.boost > 0.01 && thr > 0 && !this.empty; if (this.boosting) { this.boost = Math.max(0, this.boost - dt / 3.5); if (this.boost < 0.01) this.empty = true; } else { this.boost = Math.min(1, this.boost + dt / 8); if (!input.boost || this.boost > 0.3) this.empty = false; }

    // slide: starts with the handbrake, held by throttle and steering
    const beta = flat > 3 ? Math.atan2(side, Math.max(Math.abs(ahead), 0.1)) : 0; this.beta = beta;
    if (hand && ahead > 7) this.drift = Math.min(1, this.drift + dt * 5); else this.drift = Math.max(0, this.drift - dt * (Math.abs(beta) > 0.16 && thr > 0 ? 0.45 : 2.2));

    // steering: as much lock as the tyres can use at this speed, plus counter-steer in a slide
    const lock = Math.min(0.56, Math.atan((BASE * 26) / Math.max(ahead * ahead, 30)) + 0.075), aim = clamp(input.steer * lock * (1 + this.drift * 0.4) + beta * this.drift * 0.62, -0.62, 0.62);
    this.steer = damp(this.steer, aim, Math.abs(aim) > Math.abs(this.steer) ? 9 : 13, dt);

    let contacts = 0, water = 0, grip = 0, drag = 0, top = 0, main = {}; this.normal.set(0, 0, 0);
    for (let i = 0; i < 4; i++) {
      const o = w[i]; r.set(o.x, REST + HERO.r - COM, o.z).applyQuaternion(quat); P.copy(pos).add(r); // top of the strut
      const reach = REST + DROOP + HERO.r, ray = this.ray ??= new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 }); ray.origin = P; ray.dir = { x: -up.x, y: -up.y, z: -up.z };
      let hit = this.world.castRayAndGetNormal(ray, reach, false, undefined, groups(G.RAY, G.WORLD | G.CAR | G.RAMP), undefined, b); if (hit && hit.timeOfImpact < 0.05) hit = null;
      const was = o.c; o.hit = !!hit; o.contact ??= v3();
      if (!hit) { o.c = 0; o.y = damp(o.y, -DROOP, 9, dt); o.load = 0; o.slip = 0; o.spin += (ahead / HERO.r + (i > 1 && thr > 0 ? 18 : 0)) * dt; o.surface = 'air'; continue; }
      const own = this.physics.isGround(hit.collider.handle); contacts++; o.c = reach - hit.timeOfImpact; o.y = o.c - DROOP; r.addScaledVector(up, -hit.timeOfImpact); o.contact.copy(pos).add(r);
      if (own) normalAt(o.contact.x, o.contact.z, n); else n.copy(hit.normal); if (n.y < 0.3) n.set(0, 1, 0); this.normal.add(n);
      o.surface = own ? surfaceAt(o.contact.x, o.contact.z, o.contact.y) : 'concrete'; main[o.surface] = (main[o.surface] ?? 0) + 1; const S = SURFACES[o.surface]; grip += S[0] / 4; drag += S[1] / 4; top += S[2] / 4;
      vc.crossVectors(ang, r).add(vel); const below = own ? null : hit.collider.parent(); if (below && !below.isFixed()) vc.sub(below.linvel());
      // spring and damper, with a stop at the end of the travel
      const vn = vc.dot(n); let N = K * o.c - C * vn * (vn > 0 ? 1.15 : 1); if (o.c > 0.235) N += (o.c - 0.235) * K * 5; N = clamp(N, 0, M * GRAVITY * 2.6); if (was === 0 && vn < -3) this.events.land?.(i, -vn, o); F.copy(n).multiplyScalar(N); o.load = N;
      // tyre
      const a = o.steers ? this.steer : 0; f.copy(fwd).multiplyScalar(Math.cos(a)).addScaledVector(right, Math.sin(a)); f.addScaledVector(n, -f.dot(n)).normalize(); s.crossVectors(f, n); const vl = vc.dot(f), vs = vc.dot(s);
      let mu = S[0]; if (!o.steers) mu *= hand ? lerp(1, 0.40, smooth(3, 9, flat)) : lerp(1, 0.66, this.drift); else mu *= 1.04;
      const slip = Math.atan2(vs, Math.abs(vl) + 1.6), x = Math.abs(slip) / 0.115, curve = x < 1 ? 1.5 * x - 0.5 * x * x * x : Math.max(0.80, 1 - (x - 1) * 0.07); const cap = Math.min(mu * N * curve, (Math.abs(vs) * M * 0.17) / dt); F.addScaledVector(s, -Math.sign(vs) * cap);
      if (hand && !o.steers && Math.abs(vl) > 0.5) F.addScaledVector(f, -Math.sign(vl) * Math.min(N * mu * 0.55, 2600));
      o.slip = Math.abs(vs) + (hand && !o.steers ? Math.abs(vl) * 0.6 : 0) + (i > 1 && thr > 0 && ahead < 9 && this.launch > 0.4 ? 6 : 0); o.spin += (hand && !o.steers ? 0.15 : 1) * (vl / HERO.r + (i > 1 && thr > 0 && ahead < 8 ? (8 - ahead) * 3 : 0)) * dt;
      if (below?.isDynamic()) below.applyImpulseAtPoint(_a.copy(F).multiplyScalar(-dt), o.contact, true); // a wreck under the wheel is pushed as hard, or two hooked cars would lift each other into the sky
      T.copy(r).addScaledVector(up, 0.27).add(pos); this.force(T, F); // pushed in above the road, or it would trip over its own tyres
    }
    this.contacts = contacts; const on = contacts / 4; if (contacts) this.normal.normalize(); else this.normal.set(0, 1, 0); this.surface = Object.entries(main).sort((p, q) => q[1] - p[1])[0]?.[0] ?? 'air'; this.launch = thr > 0 && ahead < 10 ? Math.min(1, (this.launch ?? 0) + dt * 2) : Math.max(0, (this.launch ?? 0) - dt * 2);

    // water: drag that grows with depth, then the car floats, then the open sea sends it back
    const level = WATER_Y + (pos.x > 104 ? waveHeight(pos.x, pos.z, time) : 0), floor = heightAt(pos.x, pos.z); this.depth = pos.x > 104 ? Math.max(0, level - floor) : 0; const sub = pos.x > 104 ? clamp(level - (pos.y - 0.30), 0, 1.4) : 0; this.wet = pos.x > 110 && (sub > 0.02 || (on > 0 && this.depth > 0.012));
    if (this.depth > 0 && sub > 0) { water = Math.min(this.depth, 0.6); drag += 14 * water * (flat / 20) ** 2; const lift = 1.5 * GRAVITY * Math.max(0, sub - 0.28) / 0.35; this.body.addForce({ x: 0, y: M * (lift - (lift > 0 ? vel.y * 3.2 : 0)), z: 0 }, true); }
    const afloat = sub > 0.28 ? 1 - on : 0; this.afloat = afloat; if (pos.x > DEEP - 14) { const k = (pos.x - DEEP + 14) / 14; this.body.addForce({ x: -M * Math.min(26, 13 * k * k + (vel.x > 0 ? vel.x * 1.6 : 0)), y: 0, z: 0 }, true); }

    if (vel.y > 17) this.body.setLinvel({ x: vel.x, y: 17, z: vel.z }, true); // no jump higher than the hotels
    // engine and brakes, along the ground
    const pull = on || afloat * 0.62; F.set(0, 0, 0); f.copy(fwd).addScaledVector(this.normal, -fwd.dot(this.normal)).normalize(); this.throttle = thr; this.braking = false;
    if (pull) {
      const vt = (this.boosting ? BOOST_TOP : TOP) * (contacts ? top / on : 0.6); let acc = 0;
      if (thr > 0) acc = (this.boosting ? 17 : 10.8) * thr * (1 - Math.pow(clamp(ahead / vt, 0, 1.6), 2.4)) * lerp(0.78, 1, smooth(1, 1.8, grip / Math.max(on, 0.25))) + (ahead < 0 ? 8 : 0) + this.drift * Math.abs(beta) * 5;
      else if (reversing) acc = ahead > -11 ? 7 * thr : 0; else if (thr < 0) { acc = -Math.min(17, 9.5 * (grip / Math.max(on, 0.25))); this.braking = true; } else acc = -Math.sign(ahead) * Math.min(Math.abs(ahead) * 2, 1.3);
      if (hand) this.braking = true; acc -= Math.sign(ahead) * Math.min(drag * clamp(flat / 4, 0, 1), Math.abs(ahead) / dt * 0.5); F.copy(f).multiplyScalar(M * acc * pull); T.copy(pos).addScaledVector(up, -0.10); this.force(T, F);
      if (afloat) { F.copy(right).multiplyScalar(-side * M * 2.2 * afloat); this.body.addForce(F, true); }
      if (thr === 0 && !hand && flat < 0.6 && on > 0.5) this.body.addForce({ x: -vel.x * M * 6, y: 0, z: -vel.z * M * 6 }, true);
      // yaw: turn like the steering says, more in a slide, never past the point of no return
      const want = clamp((ahead / BASE) * Math.tan(this.steer), -2.4, 2.4), limit = (grip / Math.max(on, 0.25) * GRAVITY) / Math.max(flat, 6), turn = this.drift > 0.05 ? lerp(clamp(want, -limit, limit), Math.sign(ahead) * input.steer * 2.05, this.drift * 0.8) : clamp(want, -limit * 1.1, limit * 1.1); const target = afloat > 0.5 ? input.steer * 1.0 : turn; let k = -(target) - ang.dot(up); if (Math.abs(beta) > 0.72) k += (beta > 0 ? -1 : 1) * (Math.abs(beta) - 0.72) * 5; this.body.addTorque(T.copy(up).multiplyScalar(2300 * k * 4.6 * Math.max(on, afloat)), true);
      if (on > 0.4) { F.copy(this.normal).multiplyScalar(-M * 2.2 * smooth(12, 42, flat)); this.body.addForce(F, true); } // wings
    }

    // in the air: the keys tilt the car and it tries to land on its wheels
    if (!contacts && !afloat) {
      this.air += dt; if (this.air >= 0.05 && this.air - dt < 0.05 && flat > 11) this.events.tookOff?.(flat, this.wheels); T.crossVectors(up, _a.set(0, 1, 0)); this.body.addTorque(T.multiplyScalar(2100 * (this.air < 0.9 ? 0.75 : 2.2)), true); F.copy(right).multiplyScalar((thr > 0 ? -1 : thr < 0 ? 1 : 0) * 1500).addScaledVector(fwd, input.steer * 1500 * (850 / 1500)).addScaledVector(up, -input.steer * 2600); this.body.addTorque(F, true); this.body.addTorque({ x: -ang.x * 2100 * 1.5, y: -ang.y * 2300 * 1.2, z: -ang.z * 1300 * 1.5 }, true);
    } else { if (this.air > 0.35) this.events.landed?.(this.air); this.air = 0; if (contacts && contacts < 4) this.body.addTorque({ x: -ang.x * 900, y: 0, z: -ang.z * 900 }, true); }
    if (ang.length() > 7) this.body.setAngvel(ang.setLength(7), true);

    // back on the wheels after three seconds on the roof
    this.down = up.y < 0.35 && speed < 5 && contacts < 2 ? this.down + dt : 0; if (this.down > 3) this.reset();

    // gears, only for the sound and the needle
    const g = clamp(Math.abs(ahead) / (TOP / 5.2), 0, 5.99), gear = ahead < -0.5 ? 0 : 1 + Math.floor(g); if (gear !== this.gear) { if (gear > this.gear && thr > 0) this.events.shift?.(gear); this.gear = gear; this.shift = 0.16; } this.shift = Math.max(0, this.shift - dt);
    const rev = contacts ? 0.32 + 0.62 * (g - Math.floor(g)) * (gear > 1 ? 0.75 : 1) + (gear > 1 ? 0.1 : 0) : 0.95; this.rpm = damp(this.rpm, thr !== 0 ? Math.min(1, rev + (this.boosting ? 0.06 : 0)) * (this.shift > 0 ? 0.8 : 1) : Math.max(0.14, rev * smooth(0, 6, flat)), 9, dt);
  }

  /** After world.step(): remembers the pose, moves the drawn body on its springs. */
  after(dt) {
    this.read(); this.accel.copy(this.velocity).sub(this.lastV).divideScalar(dt); this.lastV.copy(this.velocity); const L = this.lean; right.set(1, 0, 0).applyQuaternion(this.now.q); fwd.set(0, 0, -1).applyQuaternion(this.now.q);
    if (this.contacts && this.speed > 5 && this.surface !== 'asphalt' && this.surface !== 'concrete') { const w = this.now.p.x * 1.7 + this.now.p.z * 0.9, k = Math.min(this.speed, 36) * 0.012; L.vx += Math.sin(w) * Math.sin(w * 0.37 + 1) * k; L.vz += Math.sin(w * 0.71 + 2) * k; }
    const ax = this.contacts ? clamp(this.accel.dot(right), -26, 26) : 0, az = this.contacts ? clamp(this.accel.dot(fwd), -22, 18) : 0; for (const [k, a, amount] of [['z', ax, 0.0056], ['x', az, 0.0046]]) { const v = 'v' + k; L[v] += ((a * amount - L[k]) * 130 - L[v] * 15) * dt; L[k] += L[v] * dt; }
  }

  /** The body shakes on its springs: hits, and ground that is not a road. */
  jolt(k) { this.lean.vx += (Math.random() - 0.35) * k; this.lean.vz += (Math.random() - 0.5) * k * 1.4; }

  /** Shifts everything along z when the strip starts over. */
  moveZ(d) { const p = this.body.translation(); this.body.setTranslation({ x: p.x, y: p.y, z: p.z + d }, true); this.now.p.z += d; this.prev.p.z += d; for (const o of this.wheels) if (o.contact) o.contact.z += d; }

  draw(alpha, dt) {
    const { root, body, wheels, uBrake, uDirt, uWet, fog, under } = this.model; this.view ??= { p: v3(), q: new THREE.Quaternion() }; const p = this.view.p.lerpVectors(this.prev.p, this.now.p, alpha), q = this.view.q.slerpQuaternions(this.prev.q, this.now.q, alpha);
    root.quaternion.copy(q); root.position.copy(p).add(_a.set(0, -COM, 0).applyQuaternion(q)); body.rotation.set(this.lean.x, 0, this.lean.z); body.position.set(-this.lean.z * 0.25, 0, 0);
    this.wheels.forEach((o, i) => { const left = o.x < 0; _q.setFromEuler(_e.set(0, o.steers ? -this.steer : 0, 0)); _m.makeRotationX(left ? o.spin : -o.spin); if (left) _m.premultiply(_m2.makeRotationY(Math.PI)); _m.premultiply(_m2.makeRotationFromQuaternion(_q)); const w = (o.steers ? HERO.widthF : HERO.widthR) / HERO.wheel; _m.multiply(_m2.makeScale(w, 1, 1)).setPosition(o.x, HERO.r + clamp(o.y, -DROOP, 0.12), o.z); wheels.setMatrixAt(i, _m); }); wheels.instanceMatrix.needsUpdate = true;
    const gap = Math.max(0, p.y - COM - heightAt(p.x, p.z)); under.visible = gap < 7 && this.depth < 0.08; under.material.uniforms.uK.value = Math.max(1 - gap / 1.2, 0.85 * Math.min(1, gap) * (1 - gap / 7));
    if (gap < 0.25) { under.position.set(0, 0.025 - gap, 0); under.quaternion.identity(); } else { _e.setFromQuaternion(q, 'YXZ'); _q.setFromUnitVectors(UP, normalAt(p.x, p.z, _a)).multiply(_q3.setFromAxisAngle(UP, _e.y)); _e.order = 'XYZ'; _q3.copy(q).invert(); under.position.set(p.x, heightAt(p.x, p.z) + 0.05, p.z).sub(root.position).applyQuaternion(_q3); under.quaternion.copy(_q3).multiply(_q); } // in the air it lies on the ground below
    uBrake.value = damp(uBrake.value, this.braking ? 1 : 0, 22, dt); fog.material.emissiveIntensity = 0.7 + uBrake.value * 2.2; const dirty = ['sand', 'dune', 'grass'].includes(this.surface) && this.speed > 6; uDirt.value = clamp(uDirt.value + (dirty ? dt * 0.03 : 0) - (this.wet ? dt * 0.8 : 0), 0, 0.85); uWet.value = clamp(uWet.value + (this.wet ? dt * 3 : -dt * 0.12), 0, 1);
  }
  get mph() { return Math.hypot(this.velocity.x, this.velocity.z) * MPH; }
}
const UP = new THREE.Vector3(0, 1, 0), _q3 = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
