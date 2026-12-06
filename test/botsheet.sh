#!/bin/bash
# usage: NAME=x LINK=5 T0=0.5 T1=2 EVERY=8 [PLACE=..] test/botsheet.sh [tile]
cd "$(dirname "$0")/.." || exit 1
rm -f test/out/anim/${NAME}_*.png
W=640 H=360 NODE_PATH=/opt/node-tools/node_modules timeout 280 node test/probe.js test/p_botfilm.js 2>&1 | grep -v "page warning\|page error" | cut -c1-600
montage test/out/anim/${NAME}_*.png -tile ${1:-4}x -geometry 480x270+2+2 -background black test/out/sheet_${NAME}.png && convert test/out/sheet_${NAME}.png -quality 82 test/out/sheet_${NAME}.jpg && rm test/out/sheet_${NAME}.png
