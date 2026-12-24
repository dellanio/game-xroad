# Production: what was built against the brief

| Brief | State | Where, or why not |
| --- | --- | --- |
| Three.js WebGL 2, ACES, sRGB, Rapier | Done | `src/main.js`, `src/core/post.js` |
| `PCFSoftShadowMap` | Changed | three 0.188 removed it; `PCFShadowMap` with two cascades takes its place |
| 60 Hz physics, delta clamp 0.05 s | Done | `src/main.js` |
| WASD, arrows, Space, Shift, R, C | Done | plus M for sound and P for the performance panel |
| Five zones, 1.2 km or more | Done | endless loop of 1,440 m, `src/world/` |
| Arcades to drive through | Done | pillars break and cost speed |
| Red wedge car with every listed part | Done, two exhausts | `tools/blender/hero.py`, `src/vehicles/hero-model.js`. The brief said four exhausts, the photos show two; the owner chose two |
| Suspension, roll, pitch, air control, drift | Done | `src/game/hero.js`, 14 rules in `tests/` |
| Asphalt, grass, sand, water behave differently | Done | grip, drag, particles and sound for each |
| Props: instanced, then pooled bodies, back after about 6 s | Done | 40 kinds, `src/game/destructibles.js` |
| Walls and boulders shatter, lamps and palms topple | Done | |
| Kites as things to break | **Cut** | they fly 15 to 37 m up, above the highest jump |
| Ramp trucks and berms | Done | a rule in `tests/play.browser.mjs` drives over a truck |
| Traffic: eight kinds, lanes, spacing, wrecks | Done | nine models, six of them from Blender; wrecks spin, smoke and shed parts |
| People flee within about 12 m, tumble, no gore | Done | `src/game/people.js` |
| Red helicopter, kites | Done | plus boats, a cruise ship and gulls |
| Sun, hemisphere light, FogExp2, GLSL sky, clouds, ocean | Done | clouds are painted once offline, `tools/clouds/` |
| Pooled particles: smoke, sand, water, clods, sparks, paper | Done | 600 at most |
| Spring camera, lens 58° to 68° (78° made the car smaller than in the photos), speed blur, shake, late fall | Done | `src/game/camera.js`, `src/core/post.js` |
| Engine, surfaces and hits as synthesized sound | Done, **not heard** | `src/core/audio.js` |
| Speedometer, fading hint, mute, nothing else | Done | |
| 60 FPS on a mid-range card | **Unknown** | see below |

## Found and fixed on the way
- A wreck caught under a wheel lifted the car to 39 m: the suspension pushed the car up and nothing pushed the wreck down.
  Random driving found it. The wreck now gets the opposite push, and a rule keeps it so.
- Traffic queued forever at crosswalks while people walked. Cars now go after a short wait.

## Checks
| Check | Result |
| --- | --- |
| `npm test` | 14 of 14 |
| `npm run check` (whole scene in Chromium) | 9 of 9 |
| `npm run soak`, seeds 1, 2 and 3, one minute each | no lost body, no broken number, no limit passed |
| Both builds driven with real keys | no error in the console |

## Visual gate: FAIL, 2.00 of 2.3
| Round | Average | Lowest |
| --- | --- | --- |
| 1 | 1.80 | materials 1, people 1 |
| 2 | 1.90 | materials 1 |
| 3 | 2.00 | nothing below 2 |
| 4 | 2.00 | nothing below 2 |

Each round had a new judge who saw only the pictures and the rubric. Two rounds in a row gave ten 2s: believable, but not next to the
reference. Passing needs three criteria at 3. More rounds of the same kind are not likely to get there, because what is missing is
what code-made shapes do worst: the hero car's surface, people, and water that breaks against the body. The ways forward are in the last section.

Changed after round 4 and not scored again: the hero car's wheels moved 35 to 40 mm inwards, under the fenders.

**Defects still open**, seen by the judges:
- the front wheel arch looks cut from behind in a slide; tyres are cut flat by the water;
- dark specks on the wet rear deck, coloured specks on the edge of the cabin in the avenue;
- motion blur leaves a dotted pattern on palm fronds; the nearest bush shows a seam;
- flying umbrellas are rigid and pass through each other; kite tails hang loose; bathers have no ripple around their legs;
- few people on the beach compared with the reference.

## Measurement at the worst moment
Not done: there was no graphics card. Counts are in [06-vertical-slice.md](06-vertical-slice.md).
If the card misses the target, the first things to cut are the parked rows (`PARKED` in `src/game/traffic.js`) and the second shadow cascade.

## Decision needed before release
1. **Measure and play first.** If it is slow or not fun, the picture does not matter yet.
2. **Then the look.** Either accept 2.00 as the style of the game, or bring in real assets for the three weakest things: a modelled hero
   car, scanned or modelled people, and a filmed or simulated splash. The brief asked for procedural work, so this is not decided here.

Status: draft, until the measurement exists and the gate is decided
