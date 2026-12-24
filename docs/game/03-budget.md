# Budget

RTX 3060, 1920 x 1080, heaviest moment: GPU 12 ms on average, frame p95 16.7 ms, 25 MB, 300 draws. Milliseconds are targets until measured on that card.

| Part | Draws | MB | GPU ms, target |
| --- | --- | --- | --- |
| Ground, hotels, sea, sky | 50 | 2 | 3.5 |
| Props and palms | 50 | 0 | 2 |
| Cars and people | 25 | 0 | 1 |
| Two shadow cascades | 110 | 0 | 2.5 |
| Occlusion, blur, bloom, tone curve | 12 | 0 | 2 |
| Code and physics (WASM) | 0 | 4 | 0 |
| Reserve | 53 | 19 | 1 |

Physics: 120 loose bodies at most. Particles: 600 at most.

Status: self-approved
