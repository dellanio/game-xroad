# VELASTRA: Ocean Drive

A 3D arcade driving and destruction game that runs in the browser. One red wedge, a bright noon, and an endless beach town made of
things that fly when you hit them. Three.js (WebGL 2), GLSL and Rapier; every model, texture and sound is made by code: cars and people
by Blender scripts, the rest while the game loads.

![Avenue](docs/game/captures/avenue.jpg)

## Play

```bash
npm install
npm run dev            # http://localhost:5173
```

| Key | |
| --- | --- |
| W A S D or arrows | drive |
| Space | handbrake, drift |
| Shift | boost |
| R | back on the wheels |
| C | camera: near, far, bonnet |
| M, or the icon | sound |
| P | performance panel |

Two ways to fly: the grass berms and dune lips in the park, and the ramp trucks in the traffic. Come from behind, straight, above 40 mph.

## Build

```bash
npm run build          # dist/, any static server
npm run build:single   # dist-single/index.html, the whole game in one file
```

## Checks

```bash
npm test               # driving and terrain rules, no browser
npm run check          # whole-scene rules in Chromium, needs the dev server on port 5199 (npm run dev -- --port 5199)
npm run soak           # random driving, looks for lost bodies, broken numbers and limits. SEED=2 MINUTES=2
npm run build && npm run measure    # GPU time and frame p95 on YOUR graphics card
```

The browser scripts look for Chromium at `RWG_CHROME`.

**The look has not passed the visual gate**: 2.00 against a minimum of 2.3, see [docs/game/08-production.md](docs/game/08-production.md).

**Speed on a real graphics card has not been measured yet.** The game was built on a machine without one. The targets are in
[docs/game/03-budget.md](docs/game/03-budget.md); the last command above tells whether they hold. When frames stay
above 21 ms the game lowers its own quality in three steps: resolution first, then occlusion, then blur.

## How it is made

| Part | File |
| --- | --- |
| Loop, quality levels, endless strip | `src/main.js` |
| World: terrain, hotels, props, palms, sea, sky | `src/world/` |
| Cars and people, modelled in Blender | `tools/blender/` |
| Car: raycast suspension, drift, boost, water | `src/game/hero.js` |
| Things that break: instanced until hit, then pooled bodies | `src/game/destructibles.js` |
| Traffic, people | `src/game/traffic.js`, `src/game/people.js` |
| Particles and wheel tracks | `src/fx/particles.js` |
| Sound, made with Web Audio | `src/core/audio.js` |
| Final image: occlusion, speed blur, glow, tone curve | `src/core/post.js` |
| Clouds, painted once offline | `tools/clouds/` |

Design, art direction, budget and visual review: [docs/game/](docs/game/). Credits: [CREDITS.md](CREDITS.md).

## Kit for the next game

`tools/kit` holds what this game taught, ready to copy: `setup.sh` prepares a cloud machine (Blender as a Python module, the free Rocketbox people),
`photo.mjs` downloads photographed surfaces, skies and models from Poly Haven, `person.py` turns a Rocketbox person and walk clips into a GLB,
`pack.mjs` compresses a GLB with its textures. This game does not use them: its surfaces are drawn by code, which is the main reason it looks less real.
