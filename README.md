# pokeagents

A personal mod for Herdr's desktop app. Each agent session in the sidebar catches a Pokémon when it first starts working. Its portrait changes expression with the agent's status, its cry is the "needs you" sound, it evolves with time spent working, and it is registered in a Pokédex when the session ends.

Design: `docs/superpowers/specs/2026-12-08-pokeagents-design.md`.

## Requirements

- herdr-app 0.1.21 or later
- `curl`, `ffmpeg`, `rsync`, Node 22

## Install and uninstall

```bash
bash scripts/install.sh
bash scripts/uninstall.sh
```

The installer copies `mods/pokeagents-side` and `mods/pokeagents-dex` into `~/.config/herdr-app/mods`, clones the `main` layout as `pokeagents` with the Agents list pointed at `pokeagents-side`, and switches to it. It also sets `sounds.blocked` in `settings.json` to a silent file, so Herdr's own "needs you" sound does not play over the cry. That setting applies to every layout. `alt-shift-d` (only in the `pokeagents` layout) and the palette entry "Pokéagents: Pokédex" open the Pokédex.

The uninstaller switches back to `main`, restores `sounds.blocked` and `keys.json`, and removes the mods, the layout and the downloaded cache. The collection stays in `shared.json` under `pokeagents.sessions` and `pokeagents.collection`.

## How it plays

| Agent status | Portrait |
|---|---|
| working | Normal |
| blocked | Worried, Shouting after 10 min |
| done | Joyous (Happy when missing) |
| idle for 30 min | Normal, dimmed |

- Capture: on the first `working`, weighted by each species' capture rate, among first-stage species.
- Evolution: stage 2 at 30 min of working, stage 3 at 90 min; branches are picked at random.
- Helpers (subagents) show their parent's Pokémon and feed its expression and cry.
- A Pokémon goes to the Pokédex as soon as its agent has 5 min of work, and keeps evolving with the session. A session ends 10 min after its terminal disappears; sessions under 5 min of work are discarded.
- Each space gets a location name from the games, shown when the list is grouped by space.

### Party

- Pick up to 6 collected Pokémon from the Pokédex History tab. They show as a strip above the agent list, with a level bar.
- Every party member earns the full work time of all agents as XP. Level 16 takes about 4 h of agent work, level 36 about 47 h, level 100 about 1000 h.
- Party members evolve the way the games say:
  - by level, at the level from the games;
  - by friendship, after 7 days with XP in the party;
  - by item, used from the Bag;
  - by trade and other special conditions, at level 20 (second form) or 36 (third form).
- Some evolutions only happen during the day (06:00 to 17:59) or at night.
- Bag: each collected session has a 1 in 4 chance of dropping an evolution item. Common stones drop more often. The Bag tab shows which party member each item works on.

## Development

```bash
npm test
npm run build-data
```

`pokeagents-dex` uses `assets.js` and `lib/` from `pokeagents-side`; mods cannot import across folders, so `install.sh` copies them in.

`build-data` regenerates `mods/pokeagents-side/data/*.json` from PokeAPI and PMDCollab's `tracker.json`, caching responses under `.cache/`.

## Credits and license

Portraits come from [PMDCollab SpriteCollab](https://github.com/PMDCollab/SpriteCollab) (CC BY-NC 4.0; each species' `credits.txt` is downloaded next to its portraits). Species data and cries come from [PokeAPI](https://pokeapi.co). No art or audio is stored in this repository. Pokémon is © Nintendo, Creatures Inc. and GAME FREAK inc.; this is a non-commercial fan project.
