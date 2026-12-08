import { test } from "node:test";
import assert from "node:assert/strict";
import { observedFrom } from "../mods/pokeagents-side/lib/observe.js";

const agent = (address, status, since = 1) => ({ address, status, since, space: "w1" });
const term = (address, parent = null, status = "idle", state = "live") => ({ address, parent, status, state });

test("helpers are not observed on their own", () => {
  const out = observedFrom([agent("t1", "working"), agent("t2", "idle")], [term("t1"), term("t2", "t1")]);
  assert.deepEqual(out.map(o => o.address), ["t1"]);
});

test("a blocked helper makes its parent blocked, a done helper counts as idle", () => {
  const blocked = observedFrom([agent("t1", "working"), agent("t2", "blocked")], [term("t1"), term("t2", "t1")]);
  assert.equal(blocked[0].status, "blocked");
  const done = observedFrom([agent("t1", "idle")], [term("t1"), term("t3", "t1", "done")]);
  assert.equal(done[0].status, "idle");
});

test("a grandchild helper still feeds the top agent and an error counts as blocked", () => {
  const out = observedFrom([agent("t1", "working")], [term("t1"), term("t2", "t1", "working"), term("t3", "t2", "error")]);
  assert.equal(out[0].status, "blocked");
});

test("dead helpers are ignored", () => {
  const out = observedFrom([agent("t1", "idle")], [term("t1"), term("t2", "t1", "error", "exited")]);
  assert.equal(out[0].status, "idle");
});

test("observed carries since and the space id", () => {
  assert.deepEqual(observedFrom([agent("t1", "done", 42)], []), [{ address: "t1", status: "done", since: 42, spaceId: "w1" }]);
});

test("an agent started from a plain shell is still observed", () => {
  const out = observedFrom([agent("t5", "working")], [term("t9"), term("t5", "t9", "working")]);
  assert.deepEqual(out.map(o => o.address), ["t5"]);
});
