import * as THREE from 'three';
import { SunLight } from 'three/addons/lights/SunLight.js';
import './style.css';
import { CHUNK, CHUNKS, EXPOSURE, L, LANES, POOL, SHORE, STEP, SUN, loopDelta } from './config.js';
import { createAudio } from './core/audio.js';
import { bakeSurfaces } from './core/bake.js';
import { shapeMaterial } from './core/geo.js';
import { createPost } from './core/post.js';
import { rng } from './core/random.js';
import { View } from './core/view.js';
import { ParticleSystem, Tracks } from './fx/particles.js';
import { createAmbient } from './game/ambient.js';
import { ChaseCamera } from './game/camera.js';
import { DestructiblePool } from './game/destructibles.js';
import { createEffects } from './game/effects.js';
import { Hero } from './game/hero.js';
import { createHud } from './game/hud.js';
import { createInput } from './game/input.js';
import { PedestrianAI } from './game/people.js';
import { loadPeople } from './game/people-model.js';
import { RAPIER, createPhysics } from './game/physics.js';
import { COUNTS, TrafficAI } from './game/traffic.js';
import { createMeasure } from './measure/measure.js';
import { createPerfPanel } from './perf-panel.js';
import { createFleet, loadFleet } from './vehicles/fleet.js';
import { createHeroModel, loadHero } from './vehicles/hero-model.js';
import { PropField } from './world/field.js';
import { createGround } from './world/ground.js';
import { createHotels, createSkyline } from './world/hotels.js';
import { palmMaterials } from './world/palms.js';
import { createSea } from './world/sea.js';
import { createSky, sunDir } from './world/sky.js';
import { createGreens, furnish } from './world/town.js';

const _carP = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1);

const query = new URLSearchParams(location.search), scripted = query.has('test');
const cover = document.querySelector('#cover'), bar = document.querySelector('#bar i'), note = document.querySelector('#load');
/** Shows progress and gives the page a moment to draw it. */
const step = async (k, text) => { bar.style.transform = `scaleX(${k})`; note.textContent = text; if (!scripted) await new Promise((r) => { requestAnimationFrame(() => setTimeout(r, 0)); }); };
const fail = (title, text) => { document.querySelector('#cover p').textContent = title; note.textContent = text; document.querySelector('#bar').remove(); };

async function boot() {
  await step(0.05, 'Opening the beach');
  const renderer = new THREE.WebGLRenderer({ canvas: document.querySelector('#view'), antialias: false, stencil: false, powerPreference: 'high-performance' });
  const pixels = () => Math.min(devicePixelRatio, 1.5); renderer.setPixelRatio(pixels()); renderer.setSize(innerWidth, innerHeight, false); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = EXPOSURE; renderer.info.autoReset = false;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.3, 9000), time = { value: 12 }, view = new View();

  const surfaces = bakeSurfaces(renderer); await step(0.2, 'Raising the clouds');
  const sky = await createSky({ renderer, scene, time }); scene.environmentIntensity = 0.75;
  const sun = new SunLight(SUN.color, SUN.intensity); sun.position.copy(sunDir); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.camera.far = 230; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; scene.add(sun, new THREE.HemisphereLight(0xf0ece4, 0xe8cfa2, 0.62));
  await step(0.35, 'Painting the hotels');
  const ground = createGround({ scene, surfaces, time }), sea = createSea({ scene, surfaces, sky }), hotels = createHotels({ scene, surfaces, renderer }), eye = { value: new THREE.Vector3() }; createSkyline({ scene, eye });
  await step(0.5, 'Planting palms, opening umbrellas');
  const grain = surfaces.stucco.color, shape = () => shapeMaterial({ time, grain, side: THREE.DoubleSide }), shared = shapeMaterial({ time, grain, side: THREE.DoubleSide, fade: true }), palm = palmMaterials({ time, renderer });
  const field = new PropField({ scene, materials: { shape: shared, trunk: palm.trunk, crown: palm.crown, crownDepth: palm.depth } }); furnish(field, hotels.lots); field.finish(); const greens = createGreens({ scene, time, renderer });
  await step(0.65, 'Starting engines');
  const physics = await createPhysics(hotels.solids), queue = new RAPIER.EventQueue(true), audio = createAudio(), chase = new ChaseCamera(camera), particles = new ParticleSystem({ scene, sun: sunDir }), tracks = new Tracks({ scene });
  const effects = createEffects({ particles, tracks, audio, camera: chase }), model = createHeroModel({ shape, sky: sky.uniforms, parts: await loadHero() }); scene.add(model.root); const hero = new Hero({ physics, model, events: effects.events }); effects.attach(hero);
  const folk = await loadPeople(), pool = new DestructiblePool({ physics, field, events: effects.events }), traffic = new TrafficAI({ physics, fleet: createFleet({ scene, time, grain, counts: COUNTS, models: await loadFleet(), people: folk }), field, pool, events: effects.events, random: rng(31) }), people = new PedestrianAI({ scene, field, events: effects.events, random: rng(77), models: folk }), ambient = createAmbient({ scene, material: shared });
  traffic.reset(hero.now.p.z); people.reset(hero.now.p.z); hero.draw(1, 0); chase.snap(hero);

  const post = createPost(renderer, scene, camera), measure = createMeasure({ renderer }), panel = createPerfPanel(measure, document.querySelector('#perf'));
  const hud = createHud({ muted: audio.muted, onMute: () => audio.toggle() }); let driving = false, paused = false;
  const input = createInput({ onReset: () => { hero.reset(); chase.snap(hero); post.cutScene(); }, onCamera: () => { chase.next(); post.cutScene(); }, onMute: () => hud.icon(audio.toggle()), onFirst: () => { audio.start(); driving = true; } });
  const resize = () => { renderer.setPixelRatio(pixels()); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); post.resize(); }; addEventListener('resize', resize); resize();
  document.addEventListener('visibilitychange', () => { paused = document.hidden; last = 0; });

  let last = 0, owed = 0, now = 0;
  /** One step of 1/60 s. */
  function tick(command) {
    if (Math.abs(hero.now.p.z) > L * 4) rewind(-Math.sign(hero.now.p.z) * L * Math.floor(Math.abs(hero.now.p.z) / L));
    now += STEP; physics.follow(hero.now.p.z); hero.step(STEP, command, time.value); const keep = pool.sweep(hero); if (keep < 1) { const v = hero.body.linvel(); hero.body.setLinvel({ x: v.x * keep, y: v.y, z: v.z * keep }, true); }
    traffic.step(STEP, hero, people); physics.world.step(queue); queue.drainContactForceEvents((e) => { const c = traffic.byCollider.get(e.collider1()) ?? traffic.byCollider.get(e.collider2()); if (c) traffic.crash(c, hero, e.totalForceMagnitude()); else if (e.totalForceMagnitude() > 60000) { chase.hit(Math.min(0.5, e.totalForceMagnitude() / 400000)); if (hero.contacts) audio.play('metal', 0.35); } });
    hero.after(STEP); traffic.after(); pool.step(STEP, hero, now); people.step(STEP, hero); effects.step(STEP, now, traffic);
  }
  /** The strip starts over: everything moves by whole loops, nobody notices. */
  function rewind(d) { hero.moveZ(d); pool.moveZ(d); traffic.moveZ(d); people.moveZ(d); particles.moveZ(d); tracks.moveZ(d); ambient.moveZ(d); chase.camera.position.z += d; post.shift(new THREE.Matrix4().makeTranslation(0, 0, -d)); field.dirty = true; greens.shift(); }
  function draw(dt, alpha) {
    hero.draw(alpha, dt); if (free) { camera.position.set(...free.slice(0, 3)); camera.up.set(0, 1, 0); camera.lookAt(...free.slice(3, 6)); camera.fov = free[6] ?? 58; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); } else if (chase.update(dt, hero)) post.cutScene(); const z = camera.position.z; eye.value.copy(camera.position);
    ground.update(z); sea.update(z); sea.car(hero); particles.car.compose(_carP.copy(hero.now.p), hero.now.q, _one).invert(); greens.update(z); for (let i = 0; i < CHUNKS; i++) ground.chunks[i].position.z = hotels.chunks[i].position.z = z + loopDelta(i * CHUNK + CHUNK / 2, z) - CHUNK / 2;
    view.set(camera); pool.draw(alpha); field.update(view); traffic.draw(alpha, view); people.draw(view); ambient.update(time.value, dt, z, hero); particles.update(dt, camera.position); tracks.flush(now); hud.update(dt, hero.mph, hero.boost, driving); audio.update(dt, hero, ambient.state.heli.distanceTo(camera.position), Math.max(0, SHORE - camera.position.x));
    renderer.info.reset(); post.render(dt, Math.hypot(hero.velocity.x, hero.velocity.z)); tracks.after();
  }
  let free = null;

  // slower computers: first fewer pixels, then no occlusion. Never while measuring.
  let slow = 0, fast = 0, level = 0; const LEVELS = [{ scale: 1, ao: true, blur: 14 }, { scale: 0.85, ao: true, blur: 8 }, { scale: 0.75, ao: false, blur: 6 }, { scale: 0.6, ao: false, blur: 0 }];
  const adapt = (ms) => { if (measure.active || scripted) return; if (ms > 21) { slow++; fast = 0; } else if (ms < 17.5) { fast++; slow = Math.max(0, slow - 1); } if (slow > 90 && level < 3) { level++; slow = fast = 0; Object.assign(post.quality, LEVELS[level]); post.resize(); } else if (fast > 1500 && level > 0) { level--; slow = fast = 0; Object.assign(post.quality, LEVELS[level]); post.resize(); } };

  const auto = measure.active ? (t) => ({ throttle: 1, steer: Math.sin(t * 0.7) * 0.35, handbrake: false, boost: t % 9 < 3 }) : null; // the measured run always drives the same way
  function frame(ms) {
    if (paused) { last = ms; return; } const dt = Math.min(0.05, last ? (ms - last) / 1000 : STEP); if (last) adapt(ms - last); last = ms; owed += dt; time.value += dt; const command = auto ? auto(now) : input.read();
    measure.frame(() => { while (owed >= STEP) { tick(command); owed -= STEP; } draw(dt, owed / STEP); }); panel?.update?.();
  }

  // Compile and draw once behind the cover, so that the first second does not stutter.
  await step(0.85, 'Mixing sun cream'); tick({ throttle: 0, steer: 0, handbrake: false, boost: false }); draw(STEP, 1); await step(1, '');
  const none = { throttle: 0, steer: 0, handbrake: false, boost: false };
  window.__game = {
    hero, pool, traffic, people, ambient, particles, field, renderer, camera, chase, post, scene, POOL, LANES, sun, get now() { return now; },
    /** Drives `seconds` with the given keys, without drawing. */
    run(seconds, command = {}) { for (let i = 0; i < Math.round(seconds * 60); i++) { tick({ ...none, ...command }); time.value += STEP; if (i % 3 === 0) { hero.draw(1, STEP * 3); chase.update(STEP * 3, hero); particles.update(STEP * 3, camera.position); } } },
    place(x, z, yaw = 0, speed = 0, lift = 0.02) { hero.place(x, z, yaw, speed, lift); traffic.reset(z); people.reset(z); hero.draw(1, 0); chase.snap(hero); post.cutScene(); }, look(...a) { free = a.length ? a : null; post.cutScene(); },
    draw(dt = STEP) { draw(dt, 1); renderer.getContext().finish(); }, get info() { return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, particles: particles.alive, loose: pool.live.length, broken: pool.count }; },
  };
  window.__ready = true; if (scripted) { cover.remove(); return; } cover.classList.add('gone'); setTimeout(() => cover.remove(), 1000); renderer.setAnimationLoop(frame); measure.ready?.();
}
boot().catch((e) => { console.error(e); fail('This browser cannot open the game', /webgl/i.test(String(e)) ? 'It needs WebGL 2 and a graphics card. Try a current Chrome, Edge or Firefox.' : String(e.message ?? e)); });
