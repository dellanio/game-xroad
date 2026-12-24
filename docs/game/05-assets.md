# Assets

| File | Use | Source | Author | Licence | MB | When |
| --- | --- | --- | --- | --- | --- | --- |
| `src/assets/clouds.webp` | cloud panorama, 8192 x 1024 | painted by `tools/clouds/bake.cpp` | this project | this project | 0.7 | first scene |

Everything else is made by code while the game loads: cars, people, hotels, props, palms, ground textures, signs, water, sound.
No downloaded models, textures, fonts, clips or sounds. No paid generation was used. Libraries are in `CREDITS.md`.

The panorama takes about five minutes on four cores to paint again:
`g++ -O3 -march=native -ffast-math -pthread tools/clouds/bake.cpp -o bake && ./bake 8192 1024 sky.rgba && python3 tools/clouds/compose.py sky.rgba 8192 1024 src/assets/clouds.webp`

Status: self-approved
