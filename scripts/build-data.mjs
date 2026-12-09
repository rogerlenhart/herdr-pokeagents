import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { evolutionRule } from "../mods/pokeagents-side/lib/modes.js";

const root = new URL("../", import.meta.url);
const cacheDir = new URL(".cache/", root);
const dataDir = new URL("mods/pokeagents-side/data/", root);
const API = "https://pokeapi.co/api/v2/";
const TRACKER = "https://raw.githubusercontent.com/PMDCollab/SpriteCollab/master/tracker.json";
const SPECIES_COUNT = 1025;

async function getJson(url) {
  const file = new URL(createHash("sha1").update(url).digest("hex") + ".json", cacheDir);
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch {}
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url);
    if (res.ok) {
      const text = await res.text();
      await writeFile(file, text);
      return JSON.parse(text);
    }
    if (attempt >= 4) throw new Error(`${res.status} ${url}`);
    await new Promise(r => setTimeout(r, 1000 * attempt));
  }
}

async function mapLimited(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: limit }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  }));
  return out;
}

const idFromUrl = url => Number(url.match(/\/(\d+)\/?$/)[1]);
const english = names => names.find(n => n.language.name === "en")?.name;

function nextLinks(chain, dex) {
  const walk = link => {
    if (idFromUrl(link.species.url) === dex) return link.evolves_to;
    for (const e of link.evolves_to) {
      const found = walk(e);
      if (found) return found;
    }
    return null;
  };
  return (walk(chain.chain) ?? []).filter(l => idFromUrl(l.species.url) <= SPECIES_COUNT);
}

async function main() {
  await mkdir(cacheDir, { recursive: true });
  await mkdir(dataDir, { recursive: true });
  const tracker = await getJson(TRACKER);
  const ids = Array.from({ length: SPECIES_COUNT }, (_, i) => i + 1);
  const raw = await mapLimited(ids, 4, id => getJson(`${API}pokemon-species/${id}/`));
  const chainUrls = [...new Set(raw.map(s => s.evolution_chain.url))];
  const chains = new Map(await mapLimited(chainUrls, 4, async url => [url, await getJson(url)]));
  const species = raw.map(s => {
    const links = nextLinks(chains.get(s.evolution_chain.url), s.id);
    return {
      dex: s.id,
      name: english(s.names) ?? s.name,
      captureRate: s.capture_rate,
      legendary: s.is_legendary,
      mythical: s.is_mythical,
      evolvesFrom: s.evolves_from_species ? idFromUrl(s.evolves_from_species.url) : null,
      evolvesTo: links.map(l => idFromUrl(l.species.url)),
      evolutions: links.map(l => evolutionRule(idFromUrl(l.species.url), l.evolution_details)),
      emotions: Object.keys(tracker[String(s.id).padStart(4, "0")]?.portrait_files ?? {}),
    };
  });
  const list = await getJson(`${API}location?limit=2000`);
  const details = await mapLimited(list.results, 4, l => getJson(l.url));
  const locations = details
    .filter(l => l.region && english(l.names))
    .map(l => ({ name: english(l.names), region: l.region.name }))
    .sort((a, b) => a.region.localeCompare(b.region) || a.name.localeCompare(b.name));
  await writeFile(new URL("species.json", dataDir), JSON.stringify(species, null, 1) + "\n");
  await writeFile(new URL("locations.json", dataDir), JSON.stringify(locations, null, 1) + "\n");
  console.log(`species ${species.length}, locations ${locations.length}`);
}

await main();
