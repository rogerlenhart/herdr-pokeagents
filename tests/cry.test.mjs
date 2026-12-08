import { test } from "node:test";
import assert from "node:assert/strict";
import { cryAllowed } from "../mods/pokeagents-side/lib/cry.js";

test("cryAllowed spaces cries at least 3 seconds apart", () => {
  assert.equal(cryAllowed(null, 0), true);
  assert.equal(cryAllowed(0, 2999), false);
  assert.equal(cryAllowed(0, 3000), true);
});
