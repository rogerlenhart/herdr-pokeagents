import { test } from "node:test";
import assert from "node:assert/strict";
import { syncCollection, followParty } from "../mods/pokeagents-side/lib/live.js";
import { entryIds } from "../mods/pokeagents-side/lib/party.js";

const session = (extra = {}) => ({ key: "t1@0", dex: 1, baseDex: 1, caughtAt: 0, workedMs: 5, collectedAt: 5, goneSince: null, ...extra });
const make = s => ({ dex: s.dex, baseDex: s.baseDex, caughtAt: s.caughtAt, stage: 1, workedMs: s.workedMs, sessionKey: s.key, endedAt: s.collectedAt != null ? null : s.goneSince ?? 99 });

test("a collected event appends a live entry", () => {
  const r = syncCollection([], [{ type: "collected", session: session() }], {}, make, 10);
  assert.equal(r.collection.length, 1);
  assert.equal(r.collection[0].endedAt, null);
  assert.deepEqual(r.collected.map(s => s.key), ["t1@0"]);
  assert.equal(r.changed, true);
});

test("a session evolution evolves its live entry and reports its id", () => {
  const collection = [make(session())];
  const r = syncCollection(collection, [{ type: "evolved", key: "t1@0", dex: 2, from: 1 }], {}, make, 10);
  assert.equal(r.collection[0].dex, 2);
  assert.equal(r.collection[0].stage, 2);
  assert.deepEqual(r.evolvedIds, entryIds(collection));
});

test("a session evolution from a form the entry already left is ignored", () => {
  const collection = [{ ...make(session()), dex: 3 }];
  const r = syncCollection(collection, [{ type: "evolved", key: "t1@0", dex: 2, from: 1 }], {}, make, 10);
  assert.equal(r.collection[0].dex, 3);
  assert.equal(r.changed, false);
});

test("live entries follow the session's worked time", () => {
  const collection = [make(session())];
  const r = syncCollection(collection, [], { "t1@0": session({ workedMs: 40 }) }, make, 10);
  assert.equal(r.collection[0].workedMs, 40);
});

test("an ended event closes the entry", () => {
  const collection = [make(session())];
  const r = syncCollection(collection, [{ type: "ended", session: session({ workedMs: 60, goneSince: 70 }) }], {}, make, 100);
  assert.equal(r.collection[0].endedAt, 70);
  assert.equal(r.collection[0].workedMs, 60);
});

test("ended entries are not touched by a session with the same key", () => {
  const collection = [{ ...make(session()), endedAt: 50 }];
  const r = syncCollection(collection, [], { "t1@0": session({ workedMs: 999 }) }, make, 100);
  assert.equal(r.collection, collection);
});

test("a party evolution moves the live session to the new form", () => {
  const collection = [make(session())];
  const [id] = entryIds(collection);
  const sessions = { "t1@0": session() };
  const r = followParty(sessions, collection, [{ type: "party-evolved", id, dex: 2, from: 1 }]);
  assert.equal(r.sessions["t1@0"].dex, 2);
  assert.deepEqual(r.keys, ["t1@0"]);
  assert.equal(r.changed, true);
});

test("a party evolution of an ended entry leaves sessions alone", () => {
  const collection = [{ ...make(session()), endedAt: 50 }];
  const [id] = entryIds(collection);
  const sessions = { "t1@0": session() };
  const r = followParty(sessions, collection, [{ type: "party-evolved", id, dex: 2, from: 1 }]);
  assert.equal(r.sessions, sessions);
  assert.equal(r.changed, false);
});
