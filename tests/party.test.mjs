import { test } from "node:test";
import assert from "node:assert/strict";
import { load, MIN } from "./helpers.mjs";
import {
  PARTY_MAX, levelFor, xpForLevel, floorLevel, xpOf, entryIds, readParty, timeOfDay, dayKey, itemName, nextHint, partyMood, placeInParty, gainingXp,
} from "../mods/pokeagents-side/lib/party.js";

const byDex = new Map(load("species.json").map(s => [s.dex, s]));
const at = (h, m = 0, d = 9) => new Date(2026, 11, d, h, m).getTime();

test("party max is 6", () => assert.equal(PARTY_MAX, 6));

test("level 1 at zero xp", () => assert.equal(levelFor(0), 1));

test("xpForLevel is the smallest xp reaching each level", () => {
  for (let l = 2; l <= 100; l++) {
    assert.equal(levelFor(xpForLevel(l)), l, `level ${l}`);
    assert.equal(levelFor(xpForLevel(l) - 1), l - 1, `below level ${l}`);
  }
});

test("level caps at 100", () => assert.equal(levelFor(xpForLevel(100) * 5), 100));

test("level 16 takes about 246 minutes", () => assert.equal(Math.round(xpForLevel(16) / MIN), 246));

test("floor levels follow the chain", () => {
  assert.equal(floorLevel(1, byDex), 1);
  assert.equal(floorLevel(2, byDex), 16);
  assert.equal(floorLevel(3, byDex), 32);
  assert.equal(floorLevel(68, byDex), 36);
  assert.equal(floorLevel(169, byDex), 36);
  assert.equal(floorLevel(26, byDex), 36);
});

test("old entries without xpMs read at least their form's floor", () => {
  assert.equal(levelFor(xpOf({ dex: 3, workedMs: 95 * MIN, stage: 3 }, byDex)), 32);
  assert.equal(xpOf({ dex: 1, workedMs: 10 * MIN }, byDex), 10 * MIN);
});

test("xpOf prefers stored xpMs", () => assert.equal(xpOf({ dex: 3, workedMs: 0, xpMs: 7 }, byDex), 7));

test("xpOf tolerates an entry with no workedMs", () => assert.equal(xpOf({ dex: 1 }, byDex), 0));

test("entry ids suffix repeats", () => {
  assert.deepEqual(entryIds([{ caughtAt: 5, baseDex: 1 }, { caughtAt: 5, baseDex: 1 }, { caughtAt: 6, baseDex: 1 }]), ["5:1", "5:1:2", "6:1"]);
});

test("entry id ignores the evolved dex", () => {
  assert.deepEqual(entryIds([{ caughtAt: 5, baseDex: 1, dex: 3 }]), ["5:1"]);
});

test("readParty drops unknown and duplicate ids and keeps the first 6", () => {
  const collection = Array.from({ length: 8 }, (_, i) => ({ caughtAt: i + 1, baseDex: 1 }));
  const ids = entryIds(collection);
  const party = readParty({ members: ["x", ids[0], ids[0], ...ids.slice(1)] }, collection);
  assert.deepEqual(party, ids.slice(0, 6));
});

test("readParty tolerates garbage", () => {
  const collection = [{ caughtAt: 1, baseDex: 1 }];
  assert.deepEqual(readParty(null, collection), []);
  assert.deepEqual(readParty("junk", collection), []);
  assert.deepEqual(readParty({ members: "a" }, collection), []);
  assert.deepEqual(readParty({ members: ["1:1"] }, "junk"), []);
});

test("day is 06:00 to 17:59", () => {
  assert.equal(timeOfDay(at(5, 59)), "night");
  assert.equal(timeOfDay(at(6)), "day");
  assert.equal(timeOfDay(at(17, 59)), "day");
  assert.equal(timeOfDay(at(18)), "night");
});

test("day key is the local date", () => assert.equal(dayKey(at(23, 59)), "2026-12-09"));

test("item names are title case", () => assert.equal(itemName("fire-stone"), "Fire Stone"));

test("next hints", () => {
  assert.equal(nextHint({ dex: 1 }, byDex), "evolves at Lv 16");
  assert.equal(nextHint({ dex: 42, partyDays: 3 }, byDex), "friendship 3/7 days");
  assert.equal(nextHint({ dex: 25 }, byDex), "needs Thunder Stone");
  assert.equal(nextHint({ dex: 3 }, byDex), null);
  assert.equal(nextHint({ dex: 67 }, byDex), "evolves at Lv 36");
});

test("party mood takes the loudest status with its oldest since", () => {
  assert.deepEqual(partyMood([{ status: "blocked", since: 100 }, { status: "blocked", since: 50 }, { status: "working", since: 10 }], 1000), { status: "blocked", since: 50 });
});

test("done beats working", () => {
  assert.equal(partyMood([{ status: "working", since: 1 }, { status: "done", since: 2 }], 1000).status, "done");
});

test("idle uses the oldest idle since", () => {
  assert.deepEqual(partyMood([{ status: "idle", since: 30 }, { status: "idle", since: 20 }], 1000), { status: "idle", since: 20 });
});

test("no agents reads as idle for 30 minutes", () => {
  assert.deepEqual(partyMood([], 100 * MIN), { status: "idle", since: 70 * MIN });
});

test("since may be missing", () => {
  assert.deepEqual(partyMood([{ status: "working", since: null }], 1000), { status: "working", since: null });
});

test("placing into an empty slot appends", () => {
  assert.deepEqual(placeInParty(["a", "b"], 4, "c"), ["a", "b", "c"]);
});

test("placing into a filled slot replaces it", () => {
  assert.deepEqual(placeInParty(["a", "b", "c"], 1, "d"), ["a", "d", "c"]);
});

test("placing someone already in the party moves nothing twice", () => {
  assert.deepEqual(placeInParty(["a", "b"], 0, "b"), ["a", "b"]);
});

test("placing into a full party appends nothing", () => {
  assert.deepEqual(placeInParty(["a", "b", "c", "d", "e", "f"], 6, "g"), ["a", "b", "c", "d", "e", "f"]);
});

test("the party gains xp while any agent is working", () => {
  assert.equal(gainingXp([{ status: "idle" }, { status: "working" }]), true);
  assert.equal(gainingXp([{ status: "blocked" }, { status: "done" }]), false);
  assert.equal(gainingXp(null), false);
});
