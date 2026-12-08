import { test } from "node:test";
import assert from "node:assert/strict";
import { load, seeded, MIN } from "./helpers.mjs";
import { drawSpecies } from "../mods/pokeagents-side/lib/draw.js";
import { stageForWorked, evolveTo } from "../mods/pokeagents-side/lib/evolution.js";
import { expressionFor } from "../mods/pokeagents-side/lib/expression.js";
import { locationFor } from "../mods/pokeagents-side/lib/location.js";

const species = load("species.json");
const byDex = new Map(species.map(s => [s.dex, s]));
const ALL = ["Normal", "Happy", "Joyous", "Worried", "Shouting"];

test("drawSpecies never returns a species with evolvesFrom", () => {
  const rnd = seeded(7);
  for (let i = 0; i < 10_000; i++) assert.equal(byDex.get(drawSpecies(species, rnd)).evolvesFrom, null);
});

test("drawSpecies weights by captureRate", () => {
  const two = [{ dex: 1, captureRate: 255, evolvesFrom: null }, { dex: 2, captureRate: 3, evolvesFrom: null }];
  assert.equal(drawSpecies(two, () => 0.995), 2);
  assert.equal(drawSpecies(two, () => 0.98), 1);
});

test("stageForWorked uses the 30 and 90 minute cutoffs", () => {
  assert.equal(stageForWorked(29 * MIN), 1);
  assert.equal(stageForWorked(30 * MIN), 2);
  assert.equal(stageForWorked(89 * MIN), 2);
  assert.equal(stageForWorked(90 * MIN), 3);
});

test("evolveTo picks one of the next stages or null", () => {
  assert.ok(byDex.get(133).evolvesTo.includes(evolveTo(133, byDex, () => 0)));
  assert.equal(evolveTo(26, byDex, () => 0), null);
});

test("expressionFor maps status and time to an emotion", () => {
  const now = 100 * MIN;
  assert.deepEqual(expressionFor("working", now, now, ALL), { emotion: "Normal", dim: false });
  assert.equal(expressionFor("blocked", now - 9 * MIN, now, ALL).emotion, "Worried");
  assert.equal(expressionFor("blocked", now - 10 * MIN, now, ALL).emotion, "Shouting");
  assert.equal(expressionFor("done", now, now, ALL).emotion, "Joyous");
  assert.equal(expressionFor("done", now, now, ["Normal", "Happy"]).emotion, "Happy");
  assert.equal(expressionFor("blocked", now, now, ["Normal"]).emotion, "Normal");
  assert.equal(expressionFor("blocked", now - 10 * MIN, now, ["Normal", "Worried"]).emotion, "Worried");
  assert.deepEqual(expressionFor("idle", now - 29 * MIN, now, ALL), { emotion: "Normal", dim: false });
  assert.deepEqual(expressionFor("idle", now - 30 * MIN, now, ALL), { emotion: "Normal", dim: true });
  assert.deepEqual(expressionFor("idle", null, now, ALL), { emotion: "Normal", dim: false });
  assert.equal(expressionFor("blocked", null, now, ALL).emotion, "Worried");
});

test("locationFor is deterministic and spreads spaces", () => {
  const locs = load("locations.json");
  assert.deepEqual(locationFor("sp1", locs), locationFor("sp1", locs));
  assert.notDeepEqual(locationFor("sp1", locs), locationFor("sp2", locs));
});

test("evolutionProgress measures the way to the next stage", async () => {
  const { evolutionProgress } = await import("../mods/pokeagents-side/lib/evolution.js");
  assert.deepEqual(evolutionProgress(15 * MIN, true), { fraction: 0.5, remainingMs: 15 * MIN });
  assert.deepEqual(evolutionProgress(60 * MIN, true), { fraction: 0.5, remainingMs: 30 * MIN });
  assert.equal(evolutionProgress(90 * MIN, true), null);
  assert.equal(evolutionProgress(10 * MIN, false), null);
});

test("evolutionPhase fades the old form out, then the new one in with a glow", async () => {
  const { evolutionPhase } = await import("../mods/pokeagents-side/lib/evolution.js");
  assert.equal(evolutionPhase(null, 0), null);
  assert.equal(evolutionPhase(0, 0), "out");
  assert.equal(evolutionPhase(0, 1199), "out");
  assert.equal(evolutionPhase(0, 1200), "in");
  assert.equal(evolutionPhase(0, 3999), "in");
  assert.equal(evolutionPhase(0, 4000), null);
});
