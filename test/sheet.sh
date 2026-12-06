#!/bin/bash
# usage: test/sheet.sh "scene scene ..." [tile]  — captures filmstrips at 640x360 and lays each out as one sheet
cd "$(dirname "$0")/.." || exit 1
rm -f test/out/anim/*.png
W=640 H=360 SCN=$(echo $1 | tr ' ' ',') NODE_PATH=/opt/node-tools/node_modules timeout 280 node test/probe.js test/p_anim.js 2>&1 | grep -v "page warning\|page error" | cut -c1-200 | tail -n +2
for s in $1; do montage test/out/anim/${s}_*.png -tile ${2:-4}x -geometry 480x270+2+2 -background black test/out/sheet_${s}.png && convert test/out/sheet_${s}.png -quality 82 test/out/sheet_${s}.jpg && rm test/out/sheet_${s}.png; done
