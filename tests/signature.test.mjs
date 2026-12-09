import { test } from "node:test";
import assert from "node:assert/strict";
import { stepSignature } from "../mods/pokeagents-side/lib/signature.js";

const agent = { address: "a", status: "working", since: 1 };
const kid = { address: "k", parent: "a", status: "idle", state: "x" };

test("signature changes when an item use is added", () => {
  assert.notEqual(stepSignature([agent], [kid], []), stepSignature([agent], [kid], [{ dropId: "d", entryId: "e", at: 5 }]));
});

test("signature is stable for the same input", () => {
  assert.equal(stepSignature([agent], [kid], [{ at: 5 }]), stepSignature([agent], [kid], [{ at: 5 }]));
});

test("signature changes when an agent status changes", () => {
  assert.notEqual(stepSignature([agent], [], []), stepSignature([{ ...agent, status: "idle" }], [], []));
});
