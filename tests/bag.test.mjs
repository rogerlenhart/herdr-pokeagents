import { test } from "node:test";
import assert from "node:assert/strict";
import { load, seeded } from "./helpers.mjs";
import { itemPool, maybeDrop, readList, bagOf, itemTargets, applyUses } from "../mods/pokeagents-side/lib/bag.js";
import { entryIds } from "../mods/pokeagents-side/lib/party.js";

const species = load("species.json");
const byDex = new Map(species.map(s => [s.dex, s]));
const at = h => new Date(2026, 11, 9, h).getTime();
const seq = values => () => values.shift();
const mon = (dex, extra = {}) => ({ dex, baseDex: dex, caughtAt: dex * 10, workedMs: 0, stage: 1, xpMs: 0, ...extra });
const drop = (id, item, extra = {}) => ({ id, item, at: 1, ...extra });
const use = (dropId, entryId, when) => ({ dropId, entryId, at: when });

test("item pool weights by rule count and excludes linking-cord", () => {
  const pool = itemPool(species);
  const fire = species.flatMap(s => s.evolutions).filter(r => r.item === "fire-stone").length;
  assert.equal(pool.find(p => p.item === "fire-stone").weight, fire);
  assert.ok(fire >= 5);
  assert.ok(!pool.some(p => p.item === "linking-cord"));
});

test("maybeDrop misses at 0.25 or more", () => {
  assert.equal(maybeDrop(itemPool(species), seq([0.9]), 5, "d"), null);
  assert.equal(maybeDrop(itemPool(species), seq([0.25]), 5, "d"), null);
});

test("maybeDrop picks by weight", () => {
  const pool = [{ item: "a", weight: 1 }, { item: "b", weight: 3 }];
  assert.deepEqual(maybeDrop(pool, seq([0.1, 0]), 5, "d"), { id: "d", item: "a", at: 5 });
  assert.deepEqual(maybeDrop(pool, seq([0.1, 0.5]), 5, "d"), { id: "d", item: "b", at: 5 });
});

test("readList treats non-arrays as empty", () => {
  assert.deepEqual(readList(null), []);
  assert.deepEqual(readList({ a: 1 }), []);
  assert.deepEqual(readList([1]), [1]);
});

test("bag lists only unused drops, grouped and sorted", () => {
  const drops = [drop("1", "fire-stone"), drop("2", "fire-stone", { usedBy: "x" }), drop("3", "dusk-stone")];
  assert.deepEqual(bagOf(drops, []), [
    { item: "dusk-stone", dropIds: ["3"], pending: [] },
    { item: "fire-stone", dropIds: ["1"], pending: [] },
  ]);
});

test("a use newer than resolvedAt marks the drop pending", () => {
  const drops = [drop("1", "fire-stone", { resolvedAt: 10 }), drop("2", "fire-stone", { resolvedAt: 10 })];
  const bag = bagOf(drops, [use("1", "e", 11), use("2", "e", 9)]);
  assert.deepEqual(bag[0].pending, ["1"]);
});

test("itemTargets respects time", () => {
  assert.deepEqual(itemTargets(mon(215), "razor-claw", byDex, at(22)), [461]);
  assert.deepEqual(itemTargets(mon(215), "razor-claw", byDex, at(10)), [903]);
  assert.deepEqual(itemTargets(mon(1), "fire-stone", byDex, at(10)), []);
});

function run(collection, drops, uses, party, now = at(10)) {
  return applyUses(collection, drops, uses, party, now, byDex, seeded(2));
}

test("a valid use evolves the member and spends the drop", () => {
  const collection = [mon(133)];
  const [id] = entryIds(collection);
  const result = run(collection, [drop("d", "water-stone")], [use("d", id, 5)], [id]);
  assert.equal(result.collection[0].dex, 134);
  assert.equal(result.collection[0].stage, 2);
  assert.equal(result.drops[0].usedBy, id);
  assert.equal(result.drops[0].resolvedAt, 5);
  assert.deepEqual(result.events, [{ type: "party-evolved", id, dex: 134, from: 133 }]);
  assert.equal(result.changed, true);
});

function rejected(result, collection, resolvedAt) {
  assert.equal(result.drops[0].usedBy, undefined);
  assert.equal(result.drops[0].resolvedAt, resolvedAt);
  assert.deepEqual(result.events, []);
  assert.equal(result.collection, collection);
}

test("a use on someone outside the party is rejected and the item stays", () => {
  const collection = [mon(133)];
  const [id] = entryIds(collection);
  rejected(run(collection, [drop("d", "water-stone")], [use("d", id, 5)], []), collection, 5);
});

test("an item that does not apply is rejected", () => {
  const collection = [mon(1)];
  const [id] = entryIds(collection);
  rejected(run(collection, [drop("d", "water-stone")], [use("d", id, 5)], [id]), collection, 5);
});

test("a drop already used is rejected", () => {
  const collection = [mon(133)];
  const [id] = entryIds(collection);
  const result = run(collection, [drop("d", "water-stone", { usedBy: "other", resolvedAt: 3 })], [use("d", id, 5)], [id]);
  assert.equal(result.drops[0].usedBy, "other");
  assert.equal(result.drops[0].resolvedAt, 5);
  assert.deepEqual(result.events, []);
  assert.equal(result.collection, collection);
});

test("a stale use is skipped entirely", () => {
  const collection = [mon(133)];
  const [id] = entryIds(collection);
  const drops = [drop("d", "water-stone", { resolvedAt: 9 })];
  const result = run(collection, drops, [use("d", id, 9)], [id]);
  assert.equal(result.drops, drops);
  assert.equal(result.changed, false);
  assert.deepEqual(result.events, []);
});

test("a night-only item is rejected by day and applied by night", () => {
  const collection = [mon(207)];
  const [id] = entryIds(collection);
  const day = run(collection, [drop("d", "razor-fang")], [use("d", id, 5)], [id], at(10));
  rejected(day, collection, 5);
  const night = run(collection, day.drops, [use("d", id, 6)], [id], at(22));
  assert.equal(night.collection[0].dex, 472);
});

test("two uses of one drop apply only the first", () => {
  const collection = [mon(133), mon(25)];
  const ids = entryIds(collection);
  const result = run(collection, [drop("d", "thunder-stone")], [use("d", ids[0], 5), use("d", ids[1], 6)], ids);
  assert.equal(result.collection[0].dex, 135);
  assert.equal(result.collection[1].dex, 25);
  assert.equal(result.drops[0].usedBy, ids[0]);
  assert.equal(result.drops[0].resolvedAt, 6);
  assert.equal(result.events.length, 1);
});

test("garbage uses and missing drops are ignored", () => {
  const collection = [mon(133)];
  const result = run(collection, [], [null, "x", use("nope", "a", 5)], []);
  assert.equal(result.changed, false);
});
