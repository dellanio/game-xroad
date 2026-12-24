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
| 5, cars and people from Blender | 2.00 | nothing below 2 |
| 6, defects of round 5 corrected | 2.00 | nothing below 2 |

Each round had a new judge who saw only the pictures and the rubric.

Corrected after round 5: front wheels that stuck out of the nose, runners inside each other, jumps without sand or shade, loose kite
tails, an empty beach. Four rounds in a row gave ten 2s, so more rounds of small corrections will not pass it: passing needs three criteria at 3.

**Defects still open**, seen by the judges:
- traffic paint is clean and one-toned, hotel windows are black, the asphalt has no cracks or tar lines;
- the dune grass is made of flat cards, and nothing in the jump picture shows the crest the car left;
- pale loungers disappear in the dust on the beach; the spray is made of round drops instead of sheets;
- a dark patch in the foam under the diffuser; coloured specks on the edge of the cabin;
- motion blur leaves a grid on palm trunks and fronds; flying umbrellas are rigid and pass through each other;
- the kiosk in the park is empty and a boulder rests on a bench.
## Measurement at the worst moment
Not done: there was no graphics card. Counts are in [06-vertical-slice.md](06-vertical-slice.md).
If the card misses the target, the first things to cut are the parked rows (`PARKED` in `src/game/traffic.js`) and the second shadow cascade.

## Decision needed before release
1. **Measure and play first.** If it is slow or not fun, the picture does not matter yet.
2. **Then the look.** The hero car, six traffic cars and the people come from Blender now. Hotels, palms, props, bus, golf cart and
   flatbed are still built by code in the browser, and they are what separates the pictures from the photos most. Either accept that as the
   style of the game, or give them the same treatment, hotels and palms first.

Status: draft, until the measurement exists and the gate is decided
