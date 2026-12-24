import * as THREE from 'three';
import { POOL, WATER_Y, clamp, loopDelta } from '../config.js';
import { heightAt } from '../world/terrain.js';
import { TYPES } from '../world/props.js';
import { G, GRAVITY, RAPIER, groups } from './physics.js';

const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Euler(), UP = new THREE.Vector3(0, 1, 0);
const rand = (a, b) => a + Math.random() * (b - a);

/**
 * Standing objects cost nothing: they are instances. When something hits one, it leaves the field and borrows one of 120
 * rigid bodies. After about six seconds, or once it lies still, the body goes back to the pool and the object stays as litter.
 * Whatever was broken stands again once the player is far away.
 */
export class DestructiblePool {
  constructor({ physics, field, events }) {
    this.world = physics.world; this.field = field; this.events = events; this.free = []; this.live = []; this.litter = []; this.broken = []; this.scan = 0; this.count = 0;
    const mask = groups(G.LOOSE, G.WORLD | G.CAR);
    for (let i = 0; i < POOL.bodies; i++) { const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, -50 - i, 0).setLinearDamping(0.12).setAngularDamping(0.35)); const collider = this.world.createCollider(RAPIER.ColliderDesc.cuboid(0.2, 0.2, 0.2).setFriction(0.65).setRestitution(0.28).setCollisionGroups(mask), body); body.setEnabled(false); this.free.push({ body, collider }); }
  }

  /** Something with velocity `vel` at `from` ran into a standing item. Returns the share of speed it keeps. */
  strike(item, vel, from, generation = 0) {
    const { t } = item, z = from.z + loopDelta(item.z, from.z); this.field.take(item); this.broken.push(item); this.count++;
    const speed = vel.length(); _d.copy(vel).setY(0).normalize(); _w.set(item.x - from.x, 0, z - from.z).normalize(); _m.fromArray(item.m); _m.elements[14] = z; _m.decompose(_p, _q, _s); const light = clamp(1.12 - t.mass / 520, 0.32, 1.1), hard = Math.min(speed, 48);
    const across = _d.x * _w.z - _d.z * _w.x, side = Math.abs(across) > 0.12 ? Math.sign(across) : rand(-1, 1) > 0 ? 1 : -1, aside = t.mass < 60 ? rand(0.20, 0.42) * side : 0;
    const push = (mass, k = 1) => { const m = mass ?? light; return _v.copy(_d).multiplyScalar(0.78).addScaledVector(_w, 0.72).multiplyScalar(hard * rand(0.55, 0.92) * m * k).add(_s.set(rand(-1, 1), 0, rand(-1, 1)).multiplyScalar(hard * 0.06)).add(_s.set(-_d.z, 0, _d.x).multiplyScalar(hard * aside)).setY((1.4 + hard * rand(0.08, 0.165)) * t.up * Math.max(m, 0.55)); };
    const scale = _m.getMaxScaleOnAxis(), at = _p.clone(), base = _q.clone(), color = new THREE.Color(item.color);
    if (t.into) for (const [name, x, y, dz, ry, tint] of t.into) { const q = _q2.setFromEuler(_e.set(0, ry, 0)).premultiply(base).clone(), pos = _s.set(x, y, dz).multiplyScalar(scale).applyQuaternion(base).add(at).clone(); push(clamp(1.15 - TYPES[name].mass / 60, 0.55, 1.05), 0.85); _v.y *= 0.55 + y * 0.14; this.spawn(name, pos, q, scale, tint ? new THREE.Color(tint) : color, _v, this.spin(hard, 1), generation); }
    else if (t.topple) { const cy = t.cy * scale, w = 0.75 + hard * 0.040; _w.crossVectors(UP, _d).multiplyScalar(w); _v.copy(_d).multiplyScalar(w * cy * 0.62 + hard * 0.10).setY(1.1 + hard * 0.03); this.spawn(item.name, at, base, scale, color, _v, _w, generation); }
    else this.spawn(item.name, at, base, scale, color, push(), this.spin(hard, t.spin), generation);
    this.events.broke?.(item, _p.copy(at).setY(at.y + t.cy * 0.7), vel, speed, generation); return 1 - (1 - t.slow) * clamp(speed / 12, 0.4, 1);
  }
  spin(speed, k) { return _w.set(rand(-1, 1), rand(-0.7, 0.7), rand(-1, 1)).normalize().multiplyScalar((2.2 + speed * 0.24) * k); }

  spawn(name, at, q, scale, color, vel, ang, generation = 0) {
    const t = TYPES[name]; let slot = this.free.pop(); if (!slot) { const old = this.live.shift(); slot = this.release(old); }
    const { body, collider } = slot, cy = t.cy * scale, h = t.half.map((v) => v * scale); body.setEnabled(true); collider.setShape(t.shape === 'ball' ? new RAPIER.Ball(h[0]) : new RAPIER.Cuboid(...h)); collider.setMass(Math.max(t.mass, 0.8)); collider.setFriction(t.topple ? 0.95 : 0.6); _p.set(0, cy, 0).applyQuaternion(q).add(at); body.setTranslation(_p, true); body.setRotation(q, true); body.setLinvel(vel, true); body.setAngvel(ang, true); body.wakeUp();
    const o = { name, t, slot, scale, cy, color: color.clone(), age: 0, still: 0, generation, p0: _p.clone(), p1: _p.clone(), q0: q.clone(), q1: q.clone(), matrix: new THREE.Matrix4(), v: vel.clone(), hit: 0 }; this.live.push(o); this.field.sets[name].loose.push(o); this.pose(o, 1); return o;
  }
  pose(o, a) { _p.lerpVectors(o.p0, o.p1, a); _q.slerpQuaternions(o.q0, o.q1, a); o.matrix.compose(_p, _q, _s.setScalar(o.scale)).multiply(_m2.makeTranslation(0, -o.cy / o.scale, 0)); }

  /** The body goes back to the pool, the object stays where it is. */
  release(o) { const slot = o.slot; o.slot = null; slot.body.setEnabled(false); o.p0.copy(o.p1); o.q0.copy(o.q1); this.pose(o, 1); this.litter.push(o); if (this.litter.length > POOL.litter) this.drop(this.litter.shift()); return slot; }
  drop(o) { const list = this.field.sets[o.name].loose, i = list.indexOf(o); if (i >= 0) list.splice(i, 1); }

  /** After world.step(). */
  step(dt, hero, time) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const o = this.live[i], b = o.slot.body, vy = o.v.y; o.age += dt; o.p0.copy(o.p1); o.q0.copy(o.q1); o.p1.copy(b.translation()); o.q1.copy(b.rotation()); o.v.copy(b.linvel()); const sp = o.v.length();
      if (vy < -4 && o.v.y > vy + 3 && time - o.hit > 0.25) { o.hit = time; this.events.bounce?.(o, -vy); }
      if (o.p1.x > 108 && o.p1.y < WATER_Y + 0.05 && heightAt(o.p1.x, o.p1.z) < WATER_Y) { b.setLinvel({ x: o.v.x * 0.94, y: o.v.y * 0.9 + (GRAVITY + (WATER_Y - o.p1.y) * 14) * dt, z: o.v.z * 0.94 }, true); if (!o.wet) { o.wet = true; this.events.splash?.(o.p1, sp); } }
      // the car itself is not in the way of loose things for Rapier; here it brushes them aside and over the roof
      if (o.age < 3) { _s.subVectors(o.p1, hero.now.p); if (_s.lengthSq() < 9) { _s.applyQuaternion(_q2.copy(hero.now.q).invert()); if (Math.abs(_s.x) < 1.15 && Math.abs(_s.z) < 2.5 && _s.y < 1.15 && _s.y > -0.8) { _w.set(Math.sign(_s.x || 1) * 2.4, 0, 0).applyQuaternion(hero.now.q); b.setLinvel({ x: o.v.x + _w.x, y: Math.max(o.v.y, 2.5 + (1.15 - _s.y) * 3.5), z: o.v.z + _w.z }, true); } } }
      o.still = sp < 0.35 ? o.still + dt : 0; if (o.p1.y < -6) { b.setEnabled(false); this.free.push(o.slot); o.slot = null; this.live.splice(i, 1); this.drop(o); continue; }
      if (o.still > 0.5 || o.age > 6.5) { this.live.splice(i, 1); this.free.push(this.release(o)); continue; }
      if (sp > 6 && o.t.mass > 5 && o.generation < 2 && (i + this.scan) % 2 === 0) this.field.near(o.p1.x, o.p1.z, 1.1, (it) => { if (it.alive && it.t.mass < o.t.mass * 4 + 12 && o.p1.y - it.y < it.t.cy + it.t.half[1] + 0.3 && Math.hypot(it.x - o.p1.x, loopDelta(it.z, o.p1.z)) < it.t.r + 0.55) { this.strike(it, _s2.copy(o.v).multiplyScalar(0.62), o.p1, o.generation + 1); } });
    }
    this.scan++; const z = hero.now.p.z; for (let k = 0; k < 6 && this.broken.length; k++) { const i = (this.scan * 6 + k) % this.broken.length, it = this.broken[i]; if (Math.abs(loopDelta(it.z, z)) > 300) { this.field.restore(it); this.broken[i] = this.broken.at(-1); this.broken.pop(); } }
    if (this.scan % 30 === 0) for (let i = this.litter.length - 1; i >= 0; i--) if (Math.abs(this.litter[i].p1.z - z) > 280) { this.drop(this.litter[i]); this.litter.splice(i, 1); }
  }
  draw(alpha) { for (const o of this.live) this.pose(o, alpha); }
  moveZ(d) { for (const o of [...this.live, ...this.litter]) { o.p0.z += d; o.p1.z += d; if (o.slot) o.slot.body.setTranslation(o.p1, true); this.pose(o, 1); } }

  /** Finds what the car touches this step: its box against the foot of everything near. */
  sweep(hero) {
    const p = hero.now.p, v = hero.velocity, q = hero.now.q; if (v.length() < 0.7) return 1; _q2.copy(q).invert(); let keep = 1; const list = [];
    this.field.near(p.x, p.z, 5.2, (it) => {
      const t = it.t, z = p.z + loopDelta(it.z, p.z), test = (ox, oz, r) => { _s.set(it.x + ox - p.x, it.y - p.y, z + oz - p.z); const above = _s.y - 0.75, below = p.y - 0.30 - (it.y + (t.cy + t.half[1]) * it.scale); if (above > 0 || below > 0) return false; _s.y = 0; _s.applyQuaternion(_q2); return Math.abs(_s.x) < 0.98 + r && _s.z > -2.3 - r - v.length() * 0.018 && _s.z < 2.2 + r; };
      const c = Math.cos(it.ry), s = Math.sin(it.ry), r = t.r * it.scale; let hit = false;
      if (t.posts) hit = test(s * t.posts, c * t.posts, r) || test(-s * t.posts, -c * t.posts, r); else if (t.long) { for (let k = -2; k <= 2 && !hit; k++) hit = test(c * t.long * k * 0.5, -s * t.long * k * 0.5, 0.3); } else hit = test(0, 0, r); if (hit) list.push(it);
    });
    for (const it of list) if (it.alive) keep *= this.strike(it, v, p); return keep;
  }
}
const _s2 = new THREE.Vector3();
