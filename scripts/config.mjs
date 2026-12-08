import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";

const SECTION = "layout:pokeagents";
const BINDINGS = { "alt-shift-d": "mod.open:pokeagents-dex" };

export function installConfig(settings, keys, backup, silentPath) {
  const sounds = settings.sounds ?? {};
  return {
    settings: { ...settings, sounds: { ...sounds, blocked: silentPath } },
    keys: { ...keys, [SECTION]: BINDINGS },
    backup: backup ?? { blocked: sounds.blocked ?? null },
  };
}

export function uninstallConfig(settings, keys, backup, silentPath) {
  const sounds = { ...(settings.sounds ?? {}) };
  if (sounds.blocked === silentPath) delete sounds.blocked;
  if (backup?.blocked) sounds.blocked = backup.blocked;
  const { [SECTION]: _section, ...rest } = keys;
  return { settings: { ...settings, sounds }, keys: rest };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const home = `${homedir()}/.config/herdr-app`;
  const paths = { settings: `${home}/settings.json`, keys: `${home}/keys.json`, backup: `${home}/data/pokeagents/settings-backup.json` };
  const read = path => existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : null;
  const write = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2) + "\n");
  const settings = read(paths.settings) ?? {};
  const keys = read(paths.keys) ?? {};
  if (process.argv[2] === "install") {
    const out = installConfig(settings, keys, read(paths.backup), `${home}/data/pokeagents/silent.mp3`);
    write(paths.backup, out.backup);
    write(paths.settings, out.settings);
    write(paths.keys, out.keys);
    console.log(`sounds.blocked silenced (previous: ${out.backup.blocked ?? "Herdr default"}); alt-shift-d opens the collection in the pokeagents layout`);
  } else if (process.argv[2] === "uninstall") {
    const out = uninstallConfig(settings, keys, read(paths.backup), `${home}/data/pokeagents/silent.mp3`);
    write(paths.settings, out.settings);
    write(paths.keys, out.keys);
    rmSync(paths.backup, { force: true });
    console.log("sounds.blocked and the collection key restored");
  } else {
    console.error("usage: config.mjs install|uninstall");
    process.exit(2);
  }
}
