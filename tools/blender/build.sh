#!/bin/sh
# Builds src/assets/hero.glb. Needs a Python 3.13 with `pip install bpy==5.3.1`: BLENDER_PYTHON=/path/to/python sh tools/blender/build.sh
set -e; cd "$(dirname "$0")/../.."; t=$(mktemp -d)
"${BLENDER_PYTHON:-python3}" -W ignore tools/blender/hero.py --glb "$t/hero.glb"
npx --yes gltfpack@1.3.0 -i "$t/hero.glb" -o src/assets/hero.glb -cc -kn -km -kv -vp 14 -vn 11 -vtf
rm -r "$t"; ls -l src/assets/hero.glb
