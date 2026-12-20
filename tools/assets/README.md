# Characters made as assets (trial)

Ember as a real character model: a MakeHuman body (CC0, via the MPFB add-on) made her own and dressed in Blender,
exported as glTF, cut down for the game, and driven at runtime by the game's own rig (`src/climberModel.js`).

    tools/assets/setup.sh                                   # once: Blender as a Python module, MPFB, the CC0 asset pack
    /tmp/onsight-assets/venv/bin/python tools/assets/ember.py /tmp/ember.glb   # ~1 min
    (cd tools/assets && npm i) && TINT='{"ponytail":[0.95,0.42,0.26],"eyebrow":[0.75,0.36,0.24],"sportsuit":[0.55,0.55,0.6]}' \
      node tools/assets/optimize.mjs /tmp/ember.glb assets/ember.glb
    GLB=assets/ember.glb DRIVE=1 node tools/portrait.js ember 4,9      # on the title, in the idle

What `ember.py` does: the body (age, build, proportions), skin, eyes, brows, lashes, ponytail; the game-engine skeleton;
MakeHuman's sportsuit cut to its tights and its trail shoes; a down jacket cut from her own skin by the skeleton's
weights, stood off it along smoothed normals (Taubin-smoothed, then held a minimum distance off a smoothed skin),
subdivided and quilted into baffles in its geometry, coloured in its vertices; a harness (padded belt, tilted leg
loops, belay loop, buckle) and a chalk bag; every garment weighted from the nearest skin.
