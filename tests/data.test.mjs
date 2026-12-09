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

const ruleOf = (dex, to) => load("species.json")[dex - 1].evolutions.find(r => r.to === to);

test("every species has one evolution rule per evolvesTo target, in order", () => {
  for (const s of load("species.json")) assert.deepEqual(s.evolutions.map(r => r.to), s.evolvesTo, s.name);
});

test("eevee evolves to vaporeon by water stone, espeon by day friendship, umbreon by night friendship", () => {
  assert.deepEqual(ruleOf(133, 134), { to: 134, mode: "item", item: "water-stone" });
  assert.deepEqual(ruleOf(133, 196), { to: 196, mode: "friendship", time: "day" });
  assert.deepEqual(ruleOf(133, 197), { to: 197, mode: "friendship", time: "night" });
});

test("golbat evolves to crobat by friendship", () => {
  assert.deepEqual(ruleOf(42, 169), { to: 169, mode: "friendship" });
});

test("machoke evolves to machamp by fallback", () => {
  assert.deepEqual(ruleOf(67, 68), { to: 68, mode: "fallback" });
});

test("rockruff evolves to lycanroc at level 25 with no time", () => {
  assert.deepEqual(ruleOf(744, 745), { to: 745, mode: "level", level: 25 });
});

test("no rule uses linking-cord", () => {
  for (const s of load("species.json")) assert.ok(!s.evolutions.some(r => r.item === "linking-cord"), s.name);
});
