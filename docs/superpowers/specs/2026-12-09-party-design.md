# Party: design

## Intent

Today, the Pokémon captured by a session only live while that session runs.
When it ends, they become a static line in the Pokédex. The party lets you
pick up to 6 of those Pokémon and keep them growing:

- they stay visible in the sidebar all the time;
- they react to the overall state of the agents;
- they gain XP from the work of every agent.

Over days and weeks they level up and evolve, following their species' real
evolution modes as closely as the work in herdr allows.

The goal is background company plus long-term progression (options 1 and 2
from the conversation).

## Goals

- Pick up to 6 Pokémon from the collection to form the party, from the
  Pokédex.
- A fixed strip in the sidebar showing the party: portrait, level and XP bar.
- Party portraits react to the aggregate state of the agents.
- Every party member gains XP from the work time of all observed agents.
- Levels 1 to 100.
- Party members evolve by four modes:
  - level;
  - item (a bag with drops);
  - friendship (days in the party);
  - time of day.
- The Pokédex shows the current level and form of each collected Pokémon.

## Non-goals

- **Trade evolution**, either literal (with another person, via a code) or
  via delegation to subagents. Left for later. Species that only evolve by
  trade go into the exceptions group (default level).
- Bonuses for agents (rarer draws, faster evolution), which was option 3.
- A per-space mascot, which was option 4.
- Battles, moves, stats.
- XP for Pokémon outside the party.
- Using items on Pokémon outside the party.

## Anti-goals

- **The party must not compete for attention.**
  - A level-up does not notify.
  - An item drop does not notify; it only shows up in the Pokédex.
  - Only an evolution notifies, the same way session evolutions already do.
- **It must not evolve within minutes.** With several agents working in
  parallel, the first evolution takes hours of agent work, and the last ones
  take weeks.
- **Removing a Pokémon from the party, or putting one back, never loses
  progress** (XP and friendship days).

## Approaches

- **A (chosen): progress lives on the collection entry, and the party is a
  list of ids.** The Pokédex reads the same entry, so it already shows the
  level and the evolved form. The party only says which Pokémon are active.
- **B: a separate party holding copies of the Pokémon.** Discarded because
  the copy and the Pokédex diverge.
- **C: derive XP from history.** Impossible, because finished session history
  is not kept with timestamps.

## Data

### Single writer per key

Two mods writing the same key overwrite each other, so each key has exactly
one writer:

| Key | Writer | Content |
|---|---|---|
| `pokeagents.collection` | engine | entries, now with progress |
| `pokeagents.party` | Pokédex | `{ members: string[] }`, up to 6 entry ids |
| `pokeagents.drops` | engine | list `{ id, item, at, usedBy?, resolvedAt? }` of dropped items |
| `pokeagents.uses` | Pokédex | list `{ dropId, entryId, at }` of item-use requests |

- **The bag** is the drops without `usedBy`.
- **Using an item** does not touch the collection directly. The Pokédex
  appends a request, and the engine applies the evolution on its next tick
  (within 2 s).
- **The engine only processes requests newer than the drop's
  `resolvedAt`.** After processing a request it writes `resolvedAt` on the
  drop. It also writes `usedBy` when the request is valid.
- **An invalid request leaves the item in the bag.** That covers a Pokémon
  that left the party, already evolved, or is outside the required time.
- **While a request is pending**, which means it is newer than `resolvedAt`,
  the Pokédex shows the item as "Using…".

### Collection entry

The existing fields stay the same. New optional fields:

- **`xpMs`**: XP accumulated in ms of agent work. When it is absent (old
  entries), it is computed on read with the same rule as at collect time, so
  no migration is needed.
- **Initial XP at collect time**: `max(workedMs,
  xpForLevel(floorLevel(dex)))`.
  - `floorLevel` is the minimum level of the form the Pokémon has: 1 for a
    base form, and the evolution level of the form for an evolved one (see
    "Evolution rules").
  - So an Ivysaur that evolved during the session enters at level 16 or
    higher, and a Venusaur at level 32 or higher.
- **`partyDays`** and **`lastPartyDay`** (`YYYY-MM-DD`, local time) count
  friendship.
- **`dex` and `stage`** start being updated when a party member evolves.
  `baseDex` stays the same, so `dexSummary` keeps marking the whole path as
  caught.

**Entry id**: `${caughtAt}:${baseDex}`, derived and not stored. It is stable
for both existing and new entries. On a collision (two entries with the same
pair), the second and later get a suffix `:2`, `:3`, and so on, by order in
the collection (builder's call).

**Party**: ids that no longer exist in the collection are ignored when
reading, and anything beyond 6 is cut.

## XP

- **What counts.** On each engine `step`, the XP gained is the sum, over all
  observed sessions, of `next.workedMs - prev.workedMs`. That is the same
  work `reconcile` already counts, including the 60 s continuity rule, so
  unobserved hours do not count.
- **Each party member gains the full sum**, with no split. A party of 6 does
  not grow slower than a party of 1.
- **Nothing accrues while herdr-app is closed.**
- **Multiple windows (author's call).** Each step computes the delta from the
  session state it has just read from `shared`, the same mechanism the
  sessions already use. So two engines do not count the same work twice.
  - The exception is when both write at the same instant. That race is
    accepted.
  - In that rare case, the random branch choice and the evolution notify can
    repeat.
- **When `collection` is written.** The engine persists it only when there is
  progress to save. It is not rewritten on every tick.

### Level curve

`level(xpMs) = min(100, max(1, floor(cbrt(minutes * K))))`, with
`minutes = xpMs / 60000` and `K = 1e6 / 60000`. That puts level 100 at
1000 agent hours.

References:

| Level | Agent work needed |
|---|---|
| 5 | about 7.5 min |
| 16 | about 4 h |
| 36 | about 47 h |
| 100 | about 1000 h |

With 3 agents working 6 h a day, that is about 18 agent hours per day.

## Session evolution (unchanged)

- The live session keeps evolving by work time (30 and 90 min). The bar, the
  animation and the random choice among targets stay as they are today.
- Option A was chosen: both rules stay, and the level is fixed at collect
  time (see initial XP).
- The evolution modes below only apply to Pokémon in the party.

## Evolution rules

### Data

`build-data` starts writing, on each species, `evolutions: [{ to, mode,
level?, item?, time? }]`, extracted from the chain's `evolution_details`.

When there are several `evolution_details` for the same target (different
versions), the first applicable mode in this order wins:

1. **`level`**: `level-up` with `min_level`. Any extra conditions on the same
   detail are ignored, except `time_of_day`. That covers gender, form,
   region, rain, upside down and so on.
2. **`item`**: `use-item` with `item`. `linking-cord` is excluded, because it
   is the item form of trade.
3. **`friendship`**: `level-up` with `min_happiness` or `min_affection`.
4. **`fallback`**: anything else. That covers:
   - trade;
   - known move;
   - location;
   - steps;
   - beauty;
   - 3 critical hits;
   - Gimmighoul coins;
   - spin;
   - towers;
   - special `held_item`;
   - details with no applicable condition.

The `time` field (`day` or `night`) comes from `time_of_day`. Dusk counts as
night. An empty value means any time.

### Conditions in the party

Checked on each engine step for each party member:

| Mode | Condition |
|---|---|
| `level` | `level >= detail level` |
| `fallback` | `level >= 20` for a 2nd-stage form, `level >= 36` for a 3rd-stage form (builder's call) |
| `friendship` | `partyDays >= 7` |
| `item` | only when an item is used (see "Bag") |

- **`time`.** When present, it also requires the current local time to
  match:
  - day is 06:00 to 17:59;
  - night is 18:00 to 05:59.
- **Several eligible targets** (the Eevee case, by friendship plus time): it
  picks one at random among the eligible ones.
- **Catching up.** One step at a time per `step`, looping until it catches
  up on chained evolutions.
- **`floorLevel` of a form**:
  - its `level` when it comes by level;
  - otherwise the `fallback` default for its depth (20 or 36);
  - 1 for a base form.

### Friendship

A party day is counted on each local calendar day when the Pokémon was in the
party and gained XP > 0. A day without work does not count. Leaving the party
keeps the counter.

### Evolution animation

- A "What? It's evolving!" notify.
- The existing fade animation (`evolutionPhase`) on the strip portrait, keyed
  by entry id.

## Bag (items)

- **Drop.** Each collected session has a 25% chance of dropping 1 item.
  - The item is drawn from the evolution items present in the data (excluding
    `linking-cord`).
  - It is weighted by how many evolutions use it, so common stones (Leaf,
    Thunder, Fire, Water, Moon, Sun, Shiny, Ice, Dusk, Dawn) show up more
    often than one-off items (Up-Grade, Reaper Cloth, the apples, and so on).
- **Use.** In the Pokédex, each bag item shows on which party members it
  would work.
  - "Use on X" creates the request in `uses`.
  - The engine applies it and the evolution happens with notify and
    animation.
  - Respects `time` when the detail has one (for example Weavile, Gliscor).
    Outside that time, the button is disabled with the tooltip "Only at
    night".
- **Display names.** Item names come from the slug converted to Title Case
  ("Fire Stone"). Item icons are out of scope; text is enough.

## Sidebar strip

Placed at the top of the agents block, above the rows. It is hidden in two
cases (builder's call):

- when the party is empty;
- in the narrow mode (rail), which has no room for it.

```
 (◉)  (◉)  (◉)  (◉)
 ▬▬▭  ▬▭▭  ▬▬▬  ▭▭▭
 23   8    41   2
```

- **Portrait**: round, 28 px, with the same ring as the agent portraits.
- **Bar**: 3 px, under the portrait, showing progress to the next level, with
  the level as a number next to it (10 px, dim).
- **Tooltip**: `Snom · Lv 23 · 40% to Lv 24`, plus the next evolution hint
  when there is one: `· evolves at Lv 30`, `· friendship 3/7 days` or
  `· needs Ice Stone`.

### Aggregate expression

Taken from the state of all observed agents, using `expressionFor`. The first
rule that matches wins:

1. any agent `blocked` gives Worried, or Shouting after more than 10 min;
2. any agent `done` gives Joyous;
3. any agent `working` gives Normal;
4. everything idle for 30 min or more, or no agents at all, gives Normal
   dimmed.

- **Shared expression.** All party members show the same expression. Each one
  falls back to its own emotion set when it lacks that emotion.
- **Timing.** The `since` used for the 10 and 30 min thresholds is the oldest
  `since` among the agents in the winning status (builder's call).

## Pokédex

| Tab | What changes |
|---|---|
| **Party** (new, first in the list) | Shows 6 slots. Each holds the portrait, name, level, XP bar, the next evolution hint and a "Remove" button. Empty slots show an empty outline. |
| **Bag** (new, after Party) | Lists the items with their count. Each item shows the "Use on X" buttons for the compatible party members, or "No one in your party can use this". |
| **History** | Each card gains `Lv N` next to the name and an "Add to party" button. When the Pokémon is already in the party, that becomes a disabled "In party". When the party is full, the button is disabled with the tooltip "Party is full (6)". The card shows the current form (an evolved `dex`) and the `stage`. |

Reordering the party is out of scope. The order is the order the Pokémon
were added.

## Constraints

- **Same mod rules as today:**
  - no timers outside `cx.timer`;
  - no imports outside the mod folder (the Dex gets copies of the pure
    modules through `install.sh`);
  - no comments in code;
  - identifiers in English.
- **Pure logic goes in `lib/`, with `node --test` tests for:**
  - level curve and `floorLevel`;
  - extraction of evolution modes from `evolution_details` (fixtures from
    real chains: Eevee, Pikachu, Golbat, Machoke, Rockruff);
  - party conditions (level, fallback, friendship, time);
  - XP distribution;
  - counting friendship days;
  - entry id;
  - reading the party;
  - computing the bag (drops minus uses);
  - applying and validating use requests;
  - weighted item draw.

## Left to the builder

- The exact names of functions and modules in `lib/`.
- Spacing and colors of the strip and the new tabs, following the current
  theme.
- How to present the empty Party and Bag tabs (a short copy explaining how to
  fill them).
