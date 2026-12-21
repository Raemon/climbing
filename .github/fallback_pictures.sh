#!/bin/bash
# Where docs/worlds has no picture or numbers of a world yet, those already published stand in (called by publish.yml):
# the game goes out with them before this run's are made, and a survey that fails takes nothing away.
from=worlds; [ "$GITHUB_REF" = "refs/heads/main" ] || from=preview/worlds
git fetch --depth=1 origin gh-pages
mkdir -p docs/worlds old
git archive FETCH_HEAD "$from" | tar -x -C old
for f in old/"$from"/*.png old/"$from"/*.json; do
  [ -e "$f" ] && [ ! -e "docs/worlds/$(basename "$f")" ] && cp "$f" docs/worlds/
done
true
