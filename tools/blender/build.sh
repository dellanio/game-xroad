#!/bin/sh
# Builds the models in src/assets. Needs a Python 3.13 with `pip install bpy==5.3.1 scikit-image`: BLENDER_PYTHON=/path/to/python sh tools/blender/build.sh [hero|fleet|people]
set -e; cd "$(dirname "$0")/../.."; t=$(mktemp -d)
for n in ${1:-hero fleet people}; do
  "${BLENDER_PYTHON:-python3}" -W ignore "tools/blender/$n.py" --glb "$t/$n.glb"
  npx --yes gltfpack@1.3.0 -i "$t/$n.glb" -o "src/assets/$n.glb" -cc -kn -km -kv -vp 14 -vn 11 -vtf
done
rm -r "$t"; ls -l src/assets
