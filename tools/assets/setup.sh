#!/bin/bash
# Blender as a Python module, the MakeHuman add-on (MPFB, GPL code; its assets are CC0) and the CC0 MakeHuman system
# asset pack, in $ASSETS_WORK (default /tmp/onsight-assets). Nothing here ships with the game: only what the build
# scripts write to assets/ does.
set -e
W=${ASSETS_WORK:-/tmp/onsight-assets}
mkdir -p "$W" && cd "$W"
[ -d venv ] || python3 -m venv venv
./venv/bin/pip install -q bpy numpy
[ -d mpfb2 ] || git clone --depth 1 https://github.com/makehumancommunity/mpfb2.git
if [ ! -d packs/system ]; then
  mkdir -p packs && curl -sL -o packs/system.zip https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip
  unzip -q -o packs/system.zip -d packs/system
fi
D=$(./venv/bin/python -c "import bpy; print(bpy.utils.user_resource('EXTENSIONS', path='.user/user_default/mpfb/data', create=True))")
for d in clothes eyebrows eyelashes eyes hair proxymeshes skins teeth tongue; do [ -e "$D/$d" ] || ln -s "$W/packs/system/$d" "$D/$d"; done
echo "ready: $W"
