#!/bin/bash
# Push dist/ to the gh-pages branch, which GitHub Pages serves (called by publish.yml, twice: the game as soon as the
# tests pass, then again with the worlds page's new pictures). From main it goes to the root, and preview/ is left as
# it is; from any other ref it goes to preview/, and the root is left as it is. What an older build left of index.html,
# worlds.html, worlds/ and the baked starts (open-*.bin) is taken away first. $1 says what this push brings: with
# "pictures" it brings only the worlds page (worlds.html and worlds/), so an older run's pictures never put back an older
# game over a newer one.
set -u
if [ "$GITHUB_REF" = "refs/heads/main" ]; then what="Publish ${GITHUB_SHA::7}${1:+ ($1)}"; else what="Preview ${GITHUB_SHA::7} of ${GITHUB_REF_NAME}${1:+ ($1)}"; fi
# (done afresh on the newest gh-pages each try: another run may have pushed since)
for try in 1 2 3 4 5; do
  git fetch --depth=1 origin gh-pages
  if [ -d pages ]; then git -C pages checkout -q --detach -f FETCH_HEAD && git -C pages clean -qfdx; else git worktree add --detach pages FETCH_HEAD; fi
  touch pages/.nojekyll
  if [ "${1:-}" = "pictures" ]; then
    rel=; [ "$GITHUB_REF" = "refs/heads/main" ] || rel=preview/
    mkdir -p "pages/$rel"
    rm -rf "pages/${rel}worlds"
    cp dist/worlds.html "pages/$rel"
    if [ -d dist/worlds ]; then cp -r dist/worlds "pages/$rel"; fi
    git -C pages add -A -- "${rel}worlds.html" "${rel}worlds" 2>/dev/null || git -C pages add -A -- "${rel}worlds.html"
  elif [ "$GITHUB_REF" = "refs/heads/main" ]; then
    rm -f pages/open-*.bin pages/poster-*.webp pages/sounds-*.bin
    rm -rf pages/worlds
    cp -r dist/. pages/
    git -C pages add -A -- . ':(exclude)preview'
  else
    rm -rf pages/preview
    mkdir -p pages/preview
    cp -r dist/. pages/preview/
    git -C pages add -A -- preview .nojekyll
  fi
  if git -C pages diff --cached --quiet; then echo "Nothing new to publish"; exit 0; fi
  git -C pages -c user.name="github-actions[bot]" -c user.email="41898282+github-actions[bot]@users.noreply.github.com" commit -q -m "$what"
  if git -C pages push origin HEAD:gh-pages; then exit 0; fi
  echo "gh-pages moved on; trying again ($try)"; sleep $((try * 5))
done
echo "Could not push to gh-pages"; exit 1
