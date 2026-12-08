import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export function makeLayout(main) {
  const copy = structuredClone(main);
  const visit = node => {
    if (Array.isArray(node)) return node.forEach(visit);
    if (!node || typeof node !== "object") return;
    if (node.id === "agents" && node.content?.mod === "sheet-side") node.content.mod = "pokeagents-side";
    Object.values(node).forEach(visit);
  };
  visit(copy);
  return copy;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const target = process.argv[2];
  const layout = JSON.parse(readFileSync(target, "utf8"));
  writeFileSync(target, JSON.stringify(makeLayout(layout), null, 2) + "\n");
  console.log(`agents block of ${target} now uses pokeagents-side`);
}
