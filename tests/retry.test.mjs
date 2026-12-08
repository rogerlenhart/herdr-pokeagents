import { test } from "node:test";
import assert from "node:assert/strict";
import { assetRetryDue } from "../mods/pokeagents-side/lib/retry.js";

test("assetRetryDue waits 10 minutes after a failure", () => {
  assert.equal(assetRetryDue(null, 0), true);
  assert.equal(assetRetryDue(0, 599_999), false);
  assert.equal(assetRetryDue(0, 600_000), true);
});
