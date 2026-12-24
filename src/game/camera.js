import * as THREE from 'three';
import { ARCADE, FRONT, clamp, damp, lerp, smooth } from '../config.js';
import { heightAt } from '../world/terrain.js';

const _d = new THREE.Vector3(), _t = new THREE.Vector3(), _u = new THREE.Vector3(), _q = new THREE.Quaternion();
const MODES = [{ back: 5.75, up: 1.46, look: 1.0 }, { back: 8.2, up: 2.7, look: 1.0 }, { hood: true }];

/** Chase camera on springs: swings behind a slide, falls late in a jump, opens the lens with speed, shakes when it should. */
export class ChaseCamera {
  constructor(camera) { this.camera = camera; this.mode = 0; this.yaw = 0; this.y = 2; this.fov = 58; this.trauma = 0; this.rough = 0; this.pull = 0; this.punch = 0; this.pitch = 0; this.t = 0; }
  next() { this.mode = (this.mode + 1) % MODES.length; }
  hit(k) { this.trauma = Math.min(1, this.trauma + k); this.punch = Math.min(1, this.punch + k * 0.8); }
  snap(hero) { this.yaw = hero.yaw; this.y = hero.now.p.y; this.pull = 0; this.fresh = true; }
  update(dt, hero) {
    this.t += dt; const { p, q } = hero.view, v = hero.velocity, flat = Math.hypot(v.x, v.z), cam = this.camera, m = MODES[this.mode]; _d.set(0, 0, -1).applyQuaternion(q); const heading = Math.atan2(-_d.x, -_d.z), back = hero.forward < -2;
    let want = heading; if (flat > 5 && !back) { let k = Math.atan2(-v.x, -v.z) - heading; k = Math.atan2(Math.sin(k), Math.cos(k)); want = heading + k * 0.55; } let turn = want - this.yaw; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); this.yaw += turn * (1 - Math.exp(-(hero.contacts ? 6.2 : 2.6) * dt));
    this.y = damp(this.y, p.y, hero.contacts ? 13 : 5.5, dt); this.pull = damp(this.pull, clamp(hero.accel.dot(_d) * 0.035, -0.45, 0.65) + (hero.boosting ? 0.55 : 0), 3.2, dt); this.fov = damp(this.fov, lerp(58, 68, smooth(4, 38, flat)) + (hero.boosting ? 5 : 0), 4, dt); this.trauma = Math.max(0, this.trauma - dt * 1.9); this.punch = Math.max(0, this.punch - dt * 4); this.rough = damp(this.rough, ['sand', 'grass', 'dune', 'water'].includes(hero.surface) && hero.contacts ? smooth(6, 34, flat) : 0, 6, dt);
    if (m.hood) { _u.set(0, 1, 0).applyQuaternion(q); cam.position.copy(p).addScaledVector(_u, 0.62).addScaledVector(_d, 0.55); _t.copy(cam.position).addScaledVector(_d, 10); cam.up.copy(_u); }
    else {
      const s = Math.sin(this.yaw), c = Math.cos(this.yaw), dist = m.back + this.pull; cam.up.set(0, 1, 0); cam.position.set(p.x + s * dist, this.y + m.up - 0.42, p.z + c * dist); const g = heightAt(cam.position.x, cam.position.z) + 0.55; if (cam.position.y < g) cam.position.y = g;
      if (cam.position.x < FRONT + 0.8) { cam.position.x = Math.max(cam.position.x, ARCADE + 0.7); if (cam.position.x < FRONT + 0.3) cam.position.y = Math.min(cam.position.y, 3.6); } this.side = damp(this.side ?? 0, clamp(turn * 1.5, -0.85, 0.85), 2.6, dt); _t.set(p.x - s * 7 - c * this.side, lerp(this.y, p.y, 0.55) + m.look - 0.42, p.z - c * 7 + s * this.side); cam.position.x -= c * this.side * 0.7; cam.position.z += s * this.side * 0.7;
    }
    const k = this.trauma * this.trauma * 0.34 + this.rough * 0.016, n = (a, b) => Math.sin(this.t * a) * 0.6 + Math.sin(this.t * b + 1.7) * 0.4; cam.position.x += n(47, 83) * k; cam.position.y += n(59, 97) * k; cam.lookAt(_t); _q.setFromAxisAngle(_u.set(0, 0, 1), n(41, 67) * k * 0.22 + (m.hood ? 0 : clamp(turn, -0.5, 0.5) * -0.05)); cam.quaternion.multiply(_q); const f = this.fov - this.punch * 6; if (Math.abs(cam.fov - f) > 0.01) { cam.fov = f; cam.updateProjectionMatrix(); } cam.updateMatrixWorld(); if (this.fresh) { this.fresh = false; return true; } return false;
  }
}
