import { test } from "node:test";
import assert from "node:assert/strict";
import { installConfig, uninstallConfig } from "../scripts/config.mjs";

const silent = "/h/data/pokeagents/silent.mp3";

test("install silences blocked, binds the collection key and remembers the old value", () => {
  const { settings, keys, backup } = installConfig({ zoom: 1, sounds: { enabled: true } }, { global: { "alt-1": "x" } }, null, silent);
  assert.deepEqual(settings, { zoom: 1, sounds: { enabled: true, blocked: silent } });
  assert.deepEqual(keys, { global: { "alt-1": "x" }, "layout:pokeagents": { "alt-shift-d": "mod.open:pokeagents-dex" } });
  assert.deepEqual(backup, { blocked: null });
});

test("install twice keeps the first backup", () => {
  const first = installConfig({ sounds: { blocked: "/mine.mp3" } }, {}, null, silent);
  const second = installConfig(first.settings, first.keys, first.backup, silent);
  assert.deepEqual(second.backup, { blocked: "/mine.mp3" });
});

test("uninstall restores a missing blocked sound and drops the key section", () => {
  const { settings, keys, backup } = installConfig({ sounds: { enabled: true } }, { global: {} }, null, silent);
  const out = uninstallConfig(settings, keys, backup, silent);
  assert.deepEqual(out.settings, { sounds: { enabled: true } });
  assert.deepEqual(out.keys, { global: {} });
});

test("uninstall restores a custom blocked sound", () => {
  const { settings, keys, backup } = installConfig({ sounds: { blocked: "/mine.mp3" } }, {}, null, silent);
  assert.deepEqual(uninstallConfig(settings, keys, backup, silent).settings, { sounds: { blocked: "/mine.mp3" } });
});

test("uninstall without a backup leaves a custom blocked sound alone", () => {
  const out = uninstallConfig({ sounds: { blocked: "/mine.mp3" } }, {}, null, silent);
  assert.deepEqual(out.settings, { sounds: { blocked: "/mine.mp3" } });
});
