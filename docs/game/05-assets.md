# Assets

| File | Use | Source | Author | Licence | MB | When |
| --- | --- | --- | --- | --- | --- | --- |
| `src/assets/clouds.webp` | cloud panorama, 8192 x 1024 | painted by `tools/clouds/bake.cpp` | this project | this project | 0.55 | first scene |
| `src/assets/hero.glb` | the red car and its wheel | modelled in Blender by `tools/blender/hero.py`, after the reference photos | this project | this project | 0.50 | first scene |
| `src/assets/fleet.glb` | taxi, sedan, SUV, van, pickup, convertible, wheel; two levels of detail each | `tools/blender/fleet.py` | this project | this project | 0.85 | first scene |
| `src/assets/people.glb` | man, woman, two levels of detail; both at the wheel | `tools/blender/people.py` | this project | this project | 0.26 | first scene |

Everything else is made by code while the game loads: golf cart, bus, flatbed truck, hotels, props, palms, ground textures, signs, water, sound.
No downloaded models, textures, fonts, clips or sounds. No paid generation was used. Libraries are in `CREDITS.md`.

The Blender models are scripts, not drawings: change a number and build again. Blender 5.3.1 is used as a Python module (Python 3.13):
`pip install bpy==5.3.1 scikit-image`, then `BLENDER_PYTHON=/path/to/python sh tools/blender/build.sh [hero|fleet|people]`. The people take about
two minutes. `gltfpack` packs the result; it runs through `npx` and is not part of the game.

The panorama takes about five minutes on four cores to paint again:
`g++ -O3 -march=native -ffast-math -pthread tools/clouds/bake.cpp -o bake && ./bake 8192 1024 sky.rgba && python3 tools/clouds/compose.py sky.rgba 8192 1024 src/assets/clouds.webp`

Status: self-approved
