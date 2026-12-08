import { readFileSync } from "node:fs";

export const load = name => JSON.parse(readFileSync(new URL(`../mods/pokeagents-side/data/${name}`, import.meta.url), "utf8"));

export function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const MIN = 60_000;
