import * as THREE from 'three';
import { WATER_Y, clamp } from '../config.js';
import { heightAt, normalAt } from '../world/terrain.js';

const _p = new THREE.Vector3(), _v = new THREE.Vector3(), _r = new THREE.Vector3(), _f = new THREE.Vector3(), _n = new THREE.Vector3(), R = Math.random;
const DUST = { asphalt: 'smoke', concrete: 'dust', grass: 'dust', dune: 'sand', sand: 'sand', water: 'mist' }, LOOSE = { wood: ['wood', 9], stone: ['chip', 16], glass: ['glass', 16], metal: ['spark', 9], plastic: ['chip', 3], cloth: ['paper', 2], none: ['paper', 1] };

/** Turns what happens into what you see and hear. `events` goes to the car, the pool, the traffic and the people. */
export function createEffects({ particles, tracks, audio, camera }) {
  let hero = null, owed = [0, 0, 0, 0, 0], litter = 0, last = 0, t = 0; const far = (p) => (hero ? Math.hypot(p.x - hero.now.p.x, p.z - hero.now.p.z) : 0);
  const events = {
    broke(item, at, vel, speed, generation) { const { t: k } = item; if (generation === 0) hero?.jolt?.(clamp(k.mass / 45, 0.12, 1.5) * clamp(speed / 30, 0.2, 1.2) * 0.55); const d = far(at), heavy = clamp(k.mass / 90, 0.12, 1), first = generation === 0; _v.copy(vel).multiplyScalar(0.45).setY(2.4 + speed * 0.05); const [kind, n] = LOOSE[k.sound] ?? LOOSE.wood; if (d < 110) { particles.burst(kind, Math.round(n * (first ? 1 : 0.5) * (k.into ? 1.7 : 1)), at, _v, 5 + speed * 0.12, k.into ? 1.5 : 1); if (k.sound === 'stone' || k.into) particles.burst('dust', 5, at, _v.multiplyScalar(0.4), 3.5, 1.5); if (k.palm) particles.burst('grass', 22, _p.copy(at).setY(at.y + 3), _v, 6, 2.4); if (item.name === 'planter') { particles.burst('clod', 9, at, _v, 5); particles.burst('grass', 7, at, _v, 5); } if (['newsbox', 'board', 'table', 'bin'].includes(item.name)) particles.burst('paper', 5, at, _v, 5); } audio.play(k.sound, (first ? 0.95 : 0.5) * (0.55 + heavy * 0.6), d); if (first) { camera.hit(heavy * 0.42 + 0.07); if (heavy > 0.5) audio.play('bass', 0.55, d); } },
    bounce(o, v) { if (far(o.p1) < 40 && R() < 0.6) { audio.play(o.t.sound === 'stone' ? 'thud' : o.t.sound, clamp(v / 26, 0.1, 0.4), far(o.p1) + 12); if (o.p1.x > 50 && o.p1.x < 116) particles.burst('sand', 2, o.p1, _v.set(0, 1.2, 0), 1.6, 0.7); } },
    splash(p, v) { if (far(p) < 80) { particles.burst('spray', 4, p, _v.set(0, 2 + v * 0.14, 0), 2.6, 0.8); audio.play('splash', 0.3, far(p)); } },
    crash(c, rel, force) { hero.jolt(clamp(rel / 12, 0.4, 1.8)); _p.set(c.x, 0.8, c.z).lerp(hero.now.p, 0.5); _v.copy(hero.velocity).multiplyScalar(0.4).setY(3); particles.burst('spark', 26, _p, _v, 13); particles.burst('glass', 16, _p, _v, 8); particles.burst('crash', 5, _p, _v.multiplyScalar(0.3), 3); particles.burst('chip', 6, _p, _v, 9); audio.play('crunch', clamp(rel / 20, 0.45, 1.1)); camera.hit(clamp(rel / 26, 0.35, 1)); if (R() < 0.5) audio.play('honk', 0.8, 10); void force; },
    honk(c) { audio.play('honk', 1, far(c.p1)); }, bump(p, v) { audio.play('thud', 0.9); audio.play('yell', 1); camera.hit(0.12); particles.burst('dust', 3, p.p, _v.set(0, 1.5, 0), 2.5); if (R() < 0.5) particles.burst('paper', 3, _p.copy(p.p).setY(p.p.y + 1), _v.set(0, 3, 0), 5); void v; }, shout(p) { audio.play('yell', 0.55, far(p.p)); }, flop(p, v, wet) { particles.burst(wet ? 'spray' : 'dust', wet ? 8 : 4, p.p, _v.set(0, wet ? 3.4 : 0.9, 0), 2.6); if (wet) audio.play('splash', 0.4, far(p.p)); },
    land(i, v, w) { if (!w.contact) return; const kind = DUST[w.surface]; particles.burst(kind === 'smoke' ? 'smoke' : kind, clamp(Math.round(v), 2, 7), w.contact, _v.copy(hero.velocity).multiplyScalar(0.35).setY(1.2 + v * 0.16), 3 + v * 0.35, 1.1); if (w.surface === 'sand' || w.surface === 'dune') particles.burst('grit', 5, w.contact, _v.setY(2.4), 5); },
    landed(air) { audio.play('land', clamp(air * 0.8, 0.35, 1)); camera.hit(clamp(air * 0.34, 0.12, 0.6)); }, shift() { audio.play('shift'); },
  };
  return {
    events, attach(h) { hero = h; },
    /** Wheels, water and traffic, every physics step. */
    step(dt, time, traffic) {
      t = time; const v = hero.velocity, flat = Math.hypot(v.x, v.z); _r.set(1, 0, 0).applyQuaternion(hero.now.q); _f.set(0, 0, -1).applyQuaternion(hero.now.q); let screech = 0;
      hero.wheels.forEach((w, i) => {
        if (!w.hit) { tracks.mark(i, 0, 0, 0, 0, 0, 0); return; } const c = w.contact, rear = i > 1, hard = w.surface === 'asphalt' || w.surface === 'concrete', wide = rear ? 0.15 : 0.115; normalAt(c.x, c.z, _n);
        if (hard) { const k = clamp((w.slip - 2.6) / 5, 0, 1); screech = Math.max(screech, k); tracks.mark(i, c.x, c.y + 0.012, c.z, wide, 0, k * 0.9); owed[i] += k * dt * (rear ? 40 : 12) * clamp(0.4 + w.slip / 14, 0, 1.4); while (owed[i] > 1) { owed[i]--; particles.emit('smoke', c.x, c.y + 0.22, c.z, v.x * 0.45, 0.7, v.z * 0.45, 1.5, 0.9 + k * 0.7); } if (w.surface === 'concrete' && flat > 9 && rear && R() < dt * 7) particles.emit('dust', c.x, c.y + 0.12, c.z, v.x * 0.2, 0.5, v.z * 0.2, 1, 0.8); }
        else if (w.surface === 'water') tracks.mark(i, 0, 0, 0, 0, 0, 0);
        else { tracks.mark(i, c.x, c.y + 0.018, c.z, wide * 2.0, 1, w.surface === 'grass' ? 0.55 : 0.95); const go = clamp(flat / 30, 0, 1.2), throwing = go * (rear ? 1 : 0.32) * (1 + clamp(w.slip / 7, 0, 1.3)) + (rear && hero.throttle > 0 && flat < 9 ? 0.7 : 0), side = Math.sign(w.x);
          if (w.surface === 'grass') { owed[i] += throwing * dt * 26; while (owed[i] > 1) { owed[i]--; const k = R(); particles.emit(k < 0.3 ? 'clod' : k < 0.72 ? 'grass' : 'dust', c.x, c.y + 0.12, c.z, v.x * 0.68 - _f.x * 2 + _r.x * side, 2.0 + go * 3.4 * R(), v.z * 0.68 - _f.z * 2 + _r.z * side, 2.4, 1); } }
          else { owed[i] += throwing * dt * 84; while (owed[i] > 1) { owed[i]--; const plume = R() < 0.66, go2 = 0.52 + R() * 0.36; particles.emit(plume ? 'sand' : 'grit', c.x, c.y + 0.16, c.z, v.x * go2 + _r.x * side * 1.4, (plume ? 1.7 : 2.6) + go * 3.0 * R(), v.z * go2 + _r.z * side * 1.4, 2.2, 0.75 + go * 0.5); } } }
      });
      // water: white wings from the nose, a tail behind, foam that stays
      if (hero.wet && flat > 2.5) { const k = clamp(flat / 32, 0, 1.25), deep = clamp(hero.depth / 0.35, 0.35, 1.2), p = hero.now.p, y = WATER_Y + 0.12; owed[4] += k * deep * dt * 420; while (owed[4] > 1) { owed[4]--; const s = R() < 0.5 ? -1 : 1, q = R(), nose = q < 0.52, along = nose ? 1.35 : -1.55 - R() * 0.7, out = nose ? 1.0 : 0.35 + R() * 0.75; _p.copy(p).addScaledVector(_f, along).addScaledVector(_r, s * out); const wing = nose ? 3.0 + k * 5.6 : 1.6 + k * 2.4, go = nose ? 0.70 + R() * 0.22 : 0.45 + R() * 0.45; const m = R(), low = m > 0.70 && m < 0.80 || m > 0.58 && m < 0.70 ? 0.55 : 1; particles.emit(m < 0.58 ? 'burst' : m < 0.70 ? 'sheet' : m < 0.80 ? 'sheet2' : m < 0.90 ? 'spray' : 'mist', _p.x, y, _p.z, v.x * go + _r.x * s * wing, ((nose ? 2.6 : 3.2) + k * (2.0 + 5.0 * R() * R())) * low, v.z * go + _r.z * s * wing, 2.4 + k * 1.6, 0.75 + k * 0.65); }
        for (const s of [-1, 1]) { _p.copy(p).addScaledVector(_f, -1.6).addScaledVector(_r, s * 0.95); tracks.mark(4 + (s > 0 ? 1 : 0), _p.x, WATER_Y + 0.07, _p.z, 0.85, 2, 0.95); } if (!last) { audio.play('splash', clamp(flat / 16, 0.3, 1.1)); particles.burst('burst', Math.round(22 * k), _p.copy(p).setY(y), _v.copy(v).multiplyScalar(0.5).setY(4 + 4 * k), 7, 1.2); particles.burst('spray', Math.round(14 * k), _p, _v, 9, 1.2); } last = 0.5; } else { tracks.mark(4, 0, 0, 0, 0, 0, 0); tracks.mark(5, 0, 0, 0, 0, 0, 0); last = Math.max(0, last - dt); }
      for (const c of traffic.cars) if (c.state === 'loose' && c.smoke > 0 && far(c.p1) < 130) { if (R() < dt * 15) { _p.set(0, 0.95, -c.f.half[2] * 0.75).applyQuaternion(c.q1).add(c.p1); particles.emit('crash', _p.x, _p.y, _p.z, c.body.linvel().x * 0.4, 1.4, c.body.linvel().z * 0.4, 0.8, 0.9); } if (c.v > 4 && Math.abs(c.x) < 14 && R() < dt * 30) { _p.copy(c.p1).setY(c.p1.y + 0.1); particles.emit('spark', _p.x + R() - 0.5, _p.y, _p.z + R() * 2 - 1, c.body.linvel().x * 0.6, 1.4, c.body.linvel().z * 0.6, 3); } }
      litter += dt * (0.5 + flat * 0.05); if (litter > 1) { litter = 0; const p = hero.now.p, a = 14 + R() * 26, x = clamp(p.x + _f.x * a + (R() - 0.5) * 26, -17, 60), z = p.z + _f.z * a + (R() - 0.5) * 12; particles.emit(R() < 0.25 ? 'paper' : 'leaf', x, heightAt(x, z) + 0.3 + R() * 3, z, -1.2, 0.8, (R() - 0.5) * 3, 1.6); }
      return screech;
    },
  };
}

