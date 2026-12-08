import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const load = name => JSON.parse(readFileSync(new URL(`../mods/pokeagents-side/data/${name}`, import.meta.url), "utf8"));

test("species.json has 1025 entries with dex 1..1025 in order", () => {
  const species = load("species.json");
  assert.equal(species.length, 1025);
  species.forEach((s, i) => assert.equal(s.dex, i + 1));
});

test("pikachu (25) has captureRate 190, evolvesFrom 172, evolvesTo [26], and emotions including Normal and Worried", () => {
  const p = load("species.json")[24];
  assert.equal(p.captureRate, 190);
  assert.equal(p.evolvesFrom, 172);
  assert.deepEqual(p.evolvesTo, [26]);
  assert.ok(p.emotions.includes("Normal"));
  assert.ok(p.emotions.includes("Worried"));
});

test("eevee (133) evolvesTo has 8 entries", () => {
  assert.equal(load("species.json")[132].evolvesTo.length, 8);
});

test("every entry has Normal in emotions", () => {
  for (const s of load("species.json")) assert.ok(s.emotions.includes("Normal"), s.name);
});

test("raticate (20) emotions does not include Worried", () => {
  assert.ok(!load("species.json")[19].emotions.includes("Worried"));
});

test("locations.json has more than 1000 entries and includes Mesagoza in paldea", () => {
  const locations = load("locations.json");
  assert.ok(locations.length > 1000);
  assert.ok(locations.some(l => l.name === "Mesagoza" && l.region === "paldea"));
});
