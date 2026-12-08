#!/usr/bin/env bash
set -euo pipefail

REPO="$(cd "$(dirname "$0")/.." && pwd)"
APP="$HOME/.config/herdr-app"
DATA="$APP/data/pokeagents"
step() { printf '==> %s\n' "$*"; }

for mod in pokeagents-side pokeagents-dex; do
  step "copy mod $mod"
  mkdir -p "$APP/mods/$mod"
  rsync -a --delete --exclude jsconfig.json --exclude '*.d.ts' "$REPO/mods/$mod/" "$APP/mods/$mod/"
  herdr-app check "$APP/mods/$mod"
done

step "sounds"
mkdir -p "$DATA"
[ -s "$DATA/silent.mp3" ] || ffmpeg -loglevel error -y -f lavfi -i anullsrc=r=44100:cl=mono -t 0.1 -q:a 9 "$DATA/silent.mp3"
if [ ! -s "$DATA/fallback-blocked.mp3" ]; then
  bundled="$(ls -t /tmp/herdr-app-*-blocked.mp3 2>/dev/null | head -n 1 || true)"
  if [ -n "$bundled" ]; then
    cp "$bundled" "$DATA/fallback-blocked.mp3"
  else
    ffmpeg -loglevel error -y -f lavfi -i "sine=frequency=880:duration=0.25" -q:a 5 "$DATA/fallback-blocked.mp3"
  fi
fi
node "$REPO/scripts/config.mjs" install

step "layout"
if [ ! -f "$APP/layouts/pokeagents.json" ]; then
  herdr-app do layout.clone '{"name":"main","as":"pokeagents"}'
fi
node "$REPO/scripts/make-layout.mjs" "$APP/layouts/pokeagents.json"
herdr-app do layout.switch '{"name":"pokeagents"}'

step "done: alt-shift-d or the palette (Pokéagents: Collection) opens the collection"
