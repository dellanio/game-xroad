# Vertical slice

The slice and the game are the same thing: the brief asked for the whole strip at once, so there was no smaller build in between.

**How to run it.** `npm install && npm run dev`, then http://localhost:5173. Or `npm run build:single` and open `dist-single/index.html` from any static server.

## What one minute contains
| Seconds | Place | What happens |
| --- | --- | --- |
| 0 to 10 | Avenue | Traffic both ways, parked rows, crosswalks, drift with smoke and black lines |
| 10 to 20 | Café fronts and arcade | Tables, umbrellas and pillars fly, guests run |
| 20 to 30 | Park | Grass, stone walls that shatter, palms that fall, berms that throw the car |
| 30 to 45 | Beach | Rows of umbrellas and loungers, ruts, sand plumes, huts, nets, towers |
| 45 to 60 | Surf | Spray, wake, drag from 80 to 45 mph, the deep water turns the car back |

## Measurement
**None on a graphics card.** The machine that built the game has no GPU, and its software renderer says nothing about speed.
What was counted there does not depend on the card:

| Moment | Draws (limit 300) | Triangles per frame, shadows included | Loose bodies (limit 120) | Particles (limit 600) |
| --- | --- | --- | --- | --- |
| Avenue at 60 mph | 292 | 7.1 M | 0 | 3 |
| Beach rows at 80 mph with boost | 263 | 6.3 M | 42 | 311 |
| Surf at 80 mph | 254 | 5.7 M | 57 | 385 |
| Hotel arcade | 287 | 7.0 M | 99 | 260 |

Download 7.4 MB of a limit of 25, not compressed by the server. Physics and rules cost about 1 ms of CPU per step on that machine.
**The triangle count is the open risk**: the cars and people from Blender use two levels of detail to keep it near where it was. The avenue is also close to
the limit of 300 draws. To know, run
`npm run build && npm run measure` on the target card (RTX 3060, 1920 x 1080).

## Real or stand-in
- Models, textures, light, clouds and people are final; there are no grey boxes. They do not pass the visual gate yet ([07-visual-gate.md](07-visual-gate.md)).
- Sound is made with Web Audio. It starts and runs without errors, but nobody has listened to it.
- Handling numbers hold in tests; nobody has judged how they feel.

Status: draft, until somebody measures it and plays it
