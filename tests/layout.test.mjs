import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { makeLayout } from "../scripts/make-layout.mjs";

const main = JSON.parse(readFileSync(`${homedir()}/.config/herdr-app/layouts/main.json`, "utf8"));

function nodes(tree, out = []) {
  if (Array.isArray(tree)) tree.forEach(n => nodes(n, out));
  else if (tree && typeof tree === "object") {
    if (typeof tree.id === "string") out.push(tree);
    Object.values(tree).forEach(v => nodes(v, out));
  }
  return out;
}

test("makeLayout points only the agents block at pokeagents-side", () => {
  const before = JSON.stringify(main);
  const out = makeLayout(main);
  assert.equal(JSON.stringify(main), before);
  const a = nodes(main), b = nodes(out);
  const changed = b.filter((n, i) => JSON.stringify(n.content) !== JSON.stringify(a[i].content));
  assert.deepEqual(changed.map(n => n.id), ["agents"]);
  assert.equal(changed[0].content.mod, "pokeagents-side");
  assert.equal(changed[0].content.props.part, "agents");
  assert.equal(b.find(n => n.id === "spaces").content.mod, "sheet-side");
});
