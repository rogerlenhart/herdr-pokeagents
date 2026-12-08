import { test } from "node:test";
import assert from "node:assert/strict";
import { load, MIN } from "./helpers.mjs";
import { dexSummary, GENERATIONS, generationOf } from "../mods/pokeagents-side/lib/dex.js";

const species = load("species.json");
const byDex = new Map(species.map(s => [s.dex, s]));
const entry = (dex, baseDex, workedMs = 10 * MIN) => ({ dex, baseDex, workedMs });
const session = (dex, baseDex) => ({ dex, baseDex });

test("a collected evolution marks every stage it passed through as caught", () => {
  const dex = dexSummary(byDex, [entry(6, 4, 100 * MIN)], []);
  for (const d of [4, 5, 6]) assert.equal(dex.get(d).caught, 1);
  assert.equal(dex.get(6).workedMs, 100 * MIN);
  assert.equal(dex.get(4).workedMs, 0);
  assert.equal(dex.has(1), false);
});

test("catching the same species twice counts two", () => {
  const dex = dexSummary(byDex, [entry(25, 25), entry(25, 172)], []);
  assert.equal(dex.get(25).caught, 2);
  assert.equal(dex.get(172).caught, 1);
  assert.equal(dex.get(25).workedMs, 20 * MIN);
});

test("live sessions are seen, not caught", () => {
  const dex = dexSummary(byDex, [], [session(5, 4), session(null, null)]);
  assert.deepEqual(dex.get(5), { caught: 0, seen: true, workedMs: 0 });
  assert.equal(dex.get(4).seen, true);
  assert.equal(dex.size, 2);
});

test("caught species stay caught when also seen", () => {
  const dex = dexSummary(byDex, [entry(4, 4)], [session(4, 4)]);
  assert.deepEqual(dex.get(4), { caught: 1, seen: true, workedMs: 10 * MIN });
});

test("generations cover 1..1025 without gaps", () => {
  assert.equal(GENERATIONS[0].from, 1);
  assert.equal(GENERATIONS.at(-1).to, 1025);
  GENERATIONS.slice(1).forEach((g, i) => assert.equal(g.from, GENERATIONS[i].to + 1));
  assert.equal(generationOf(151).name, "I");
  assert.equal(generationOf(152).name, "II");
  assert.equal(generationOf(1025).name, "IX");
});
