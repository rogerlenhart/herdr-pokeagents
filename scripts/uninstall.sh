#!/usr/bin/env bash
set -euo pipefail

REPO="$(cd "$(dirname "$0")/.." && pwd)"
APP="$HOME/.config/herdr-app"
step() { printf '==> %s\n' "$*"; }

step "switch back to the main layout"
herdr-app do layout.switch '{"name":"main"}' || true

step "restore settings and keys"
node "$REPO/scripts/config.mjs" uninstall

step "remove mods, layout and cache"
rm -rf "$APP/mods/pokeagents-side" "$APP/mods/pokeagents-dex" "$APP/data/pokeagents"
rm -f "$APP/layouts/pokeagents.json" "$APP/layouts/.state/pokeagents.json"

step "done; the collection stays in shared.json (keys pokeagents.sessions and pokeagents.collection)"
echo "    to clear it, close Herdr and remove those two keys from $APP/shared.json"
