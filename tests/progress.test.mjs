import { test } from "node:test";
import assert from "node:assert/strict";
import { load, seeded } from "./helpers.mjs";
import { workGained, creditParty } from "../mods/pokeagents-side/lib/progress.js";
import { entryIds, xpForLevel, xpOf, levelFor } from "../mods/pokeagents-side/lib/party.js";

const byDex = new Map(load("species.json").map(s => [s.dex, s]));
const at = (h, d = 9) => new Date(2026, 11, d, h).getTime();
const mon = (dex, extra = {}) => ({ dex, baseDex: dex, caughtAt: dex * 10, workedMs: 0, stage: 1, ...extra });
const credit = (collection, ids, gained, now = at(10)) => creditParty(collection, ids, gained, now, byDex, seeded(1));

const NOW = 1_000_000_000;
const seen = (workedMs, ago = 30_000) => ({ workedMs, observedAt: NOW - ago });

test("workGained sums positive deltas", () => {
  assert.equal(workGained({ a: seen(10) }, { a: { workedMs: 25 } }, NOW), 15);
});

test("workGained skips a session seen for the first time", () => {
  assert.equal(workGained({}, { b: { workedMs: 48 * 3600_000 } }, NOW), 0);
});

test("workGained skips time the engine did not see", () => {
  assert.equal(workGained({ a: seen(0, 10 * 3600_000) }, { a: { workedMs: 10 * 3600_000 } }, NOW), 0);
});

test("workGained caps a delta at the time since the last observation", () => {
  assert.equal(workGained({ a: seen(0, 30_000) }, { a: { workedMs: 90_000 } }, NOW), 30_000);
});

test("workGained ignores a session that left", () => {
  assert.equal(workGained({ a: seen(40) }, {}, NOW), 0);
});

test("workGained never goes negative", () => {
  assert.equal(workGained({ a: seen(40) }, { a: { workedMs: 10 } }, NOW), 0);
});

test("workGained tolerates garbage", () => {
  assert.equal(workGained(null, "x", NOW), 0);
});

test("credit adds the full gain to every member and leaves others alone", () => {
  const collection = [mon(1), mon(4), mon(7)];
  const ids = entryIds(collection);
  const result = credit(collection, [ids[0], ids[1]], 60_000);
  assert.equal(result.changed, true);
  assert.equal(result.collection[0].xpMs, xpOf(collection[0], byDex) + 60_000);
  assert.equal(result.collection[1].xpMs, xpOf(collection[1], byDex) + 60_000);
  assert.equal(result.collection[2], collection[2]);
});

test("zero gain changes nothing", () => {
  const collection = [mon(1)];
  const result = credit(collection, entryIds(collection), 0);
  assert.equal(result.changed, false);
  assert.equal(result.collection, collection);
  assert.equal(result.collection[0].partyDays, undefined);
});

test("friendship counts one day per local date", () => {
  let collection = [mon(1)];
  const ids = entryIds(collection);
  for (const h of [9, 12, 20]) collection = credit(collection, ids, 1000, at(h)).collection;
  assert.equal(collection[0].partyDays, 1);
  assert.equal(collection[0].lastPartyDay, "2026-12-09");
  collection = credit(collection, ids, 1000, at(9, 10)).collection;
  assert.equal(collection[0].partyDays, 2);
});

test("crossing a level evolves and emits an event", () => {
  const collection = [mon(1, { xpMs: xpForLevel(16) - 1 })];
  const [id] = entryIds(collection);
  const result = credit(collection, [id], 1);
  assert.equal(result.collection[0].dex, 2);
  assert.equal(result.collection[0].stage, 2);
  assert.deepEqual(result.events, [{ type: "party-evolved", id, dex: 2, from: 1 }]);
});

test("a big gain chains evolutions", () => {
  const collection = [mon(1, { xpMs: 0 })];
  const [id] = entryIds(collection);
  const result = credit(collection, [id], xpForLevel(32));
  assert.equal(result.collection[0].dex, 3);
  assert.equal(result.collection[0].stage, 3);
  assert.deepEqual(result.events.map(e => [e.from, e.dex]), [[1, 2], [2, 3]]);
});

test("evolving keeps the entry id", () => {
  const collection = [mon(1, { xpMs: xpForLevel(16) - 1 }), mon(4)];
  const before = entryIds(collection);
  const result = credit(collection, before, 1);
  assert.deepEqual(entryIds(result.collection), before);
});

const eeveeOutcomes = hour => {
  const out = new Set();
  for (let seed = 1; seed <= 40; seed++) {
    const collection = [mon(133, { xpMs: 0, partyDays: 6, lastPartyDay: "2026-12-08" })];
    out.add(creditParty(collection, entryIds(collection), 1000, at(hour), byDex, seeded(seed)).collection[0].dex);
  }
  return [...out].sort((a, b) => a - b);
};

test("eevee at full friendship becomes espeon or sylveon by day, never umbreon", () => {
  assert.deepEqual(eeveeOutcomes(10), [196, 700]);
});

test("eevee at full friendship becomes umbreon or sylveon by night, never espeon", () => {
  assert.deepEqual(eeveeOutcomes(22), [197, 700]);
});

test("friendship below 7 days does not evolve", () => {
  const collection = [mon(42, { xpMs: 0, partyDays: 5, lastPartyDay: "2026-12-08" })];
  const result = credit(collection, entryIds(collection), 1000, at(10));
  assert.equal(result.collection[0].dex, 42);
  assert.equal(result.collection[0].partyDays, 6);
});

test("item rules never fire from a credit", () => {
  const collection = [mon(25, { xpMs: xpForLevel(99) })];
  const result = credit(collection, entryIds(collection), xpForLevel(100));
  assert.equal(result.collection[0].dex, 25);
  assert.deepEqual(result.events, []);
});

test("machoke reaching 36 becomes machamp", () => {
  const collection = [mon(67, { baseDex: 66, xpMs: xpForLevel(36) - 10, stage: 2 })];
  assert.equal(levelFor(collection[0].xpMs), 35);
  const result = credit(collection, entryIds(collection), 10);
  assert.equal(result.collection[0].dex, 68);
});
