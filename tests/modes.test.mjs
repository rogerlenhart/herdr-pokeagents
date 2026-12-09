import { test } from "node:test";
import assert from "node:assert/strict";
import { evolutionRule } from "../mods/pokeagents-side/lib/modes.js";

const lvl = extra => ({ trigger: { name: "level-up" }, item: null, ...extra });
const useItem = name => ({ trigger: { name: "use-item" }, item: { name } });

test("level rule drops time when details disagree", () => {
  const details = ["day", "night", "dusk"].map(t => lvl({ min_level: 25, time_of_day: t }));
  assert.deepEqual(evolutionRule(745, details), { to: 745, mode: "level", level: 25 });
});

test("friendship rule keeps day", () => {
  assert.deepEqual(evolutionRule(196, [lvl({ min_happiness: 160, time_of_day: "day" })]), { to: 196, mode: "friendship", time: "day" });
});

test("friendship rule keeps night", () => {
  assert.deepEqual(evolutionRule(197, [lvl({ min_happiness: 160, time_of_day: "night" })]), { to: 197, mode: "friendship", time: "night" });
});

test("dusk alone maps to night", () => {
  assert.deepEqual(evolutionRule(197, [lvl({ min_happiness: 160, time_of_day: "dusk" })]), { to: 197, mode: "friendship", time: "night" });
});

test("location level-ups without min_level fall to the item rule", () => {
  const details = [lvl({ location: { name: "eterna-forest" }, time_of_day: "" }), lvl({ location: { name: "pinwheel-forest" }, time_of_day: "" }), useItem("leaf-stone")];
  assert.deepEqual(evolutionRule(470, details), { to: 470, mode: "item", item: "leaf-stone" });
});

test("trade and linking-cord become fallback", () => {
  assert.deepEqual(evolutionRule(68, [{ trigger: { name: "trade" }, item: null }, useItem("linking-cord")]), { to: 68, mode: "fallback" });
});

test("affection counts as friendship", () => {
  assert.deepEqual(evolutionRule(700, [lvl({ min_affection: 2, known_move_type: { name: "fairy" }, time_of_day: "" })]), { to: 700, mode: "friendship" });
});

test("repeated item details give one item rule", () => {
  assert.deepEqual(evolutionRule(26, [useItem("thunder-stone"), useItem("thunder-stone")]), { to: 26, mode: "item", item: "thunder-stone" });
});

test("no details is fallback", () => {
  assert.deepEqual(evolutionRule(5, []), { to: 5, mode: "fallback" });
});
