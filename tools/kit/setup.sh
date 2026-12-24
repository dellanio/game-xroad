#!/bin/sh
# Prepares a cloud machine for a realistic Three.js game: Blender as a Python module and the free people library. Safe to run again.
B=${BLENDER_VENV:-$HOME/blender}; R=${ROCKETBOX:-$HOME/rocketbox}
( "$B/bin/python" -c 'import bpy, skimage' 2>/dev/null || { python3.13 -m venv "$B" && "$B/bin/pip" install -q --disable-pip-version-check bpy==5.3.1 scikit-image; } ) &
( [ -d "$R/.git" ] || GIT_LFS_SKIP_SMUDGE=1 git clone -q --depth 1 --filter=blob:none --no-checkout https://github.com/microsoft/microsoft-rocketbox "$R" ) &
wait
"$B/bin/python" -c 'import bpy; print("ok  Blender", bpy.app.version_string)' || echo "FAILED  Blender"
n=$(git -C "$R" ls-tree -r --name-only HEAD Assets/Avatars 2>/dev/null | grep -c 'Export/[^/]*[0-9]\.fbx$'); [ "$n" -gt 0 ] && echo "ok  Rocketbox, $n people" || echo "FAILED  Rocketbox"
for t in node ffmpeg git; do command -v $t >/dev/null && echo "ok  $t" || echo "MISSING  $t"; done
for h in api.polyhaven.com dl.polyhaven.org ambientcg.com; do
  c=$(curl -s -o /dev/null -m 15 -w '%{http_code}' "https://$h/"); [ "$c" != 000 ] && echo "ok  $h" || echo "BLOCKED  $h: allow it in the environment's network settings"
done
