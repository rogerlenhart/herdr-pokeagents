import { entryIds, timeOfDay } from "./party.js";
import { evolveEntry } from "./progress.js";

const DROP_CHANCE = 0.25;

export function itemPool(species) {
  const weights = new Map();
  for (const s of species) {
    for (const rule of s.evolutions ?? []) {
      if (rule.mode === "item" && rule.item !== "linking-cord") weights.set(rule.item, (weights.get(rule.item) ?? 0) + 1);
    }
  }
  return [...weights].map(([item, weight]) => ({ item, weight }));
}

export function maybeDrop(pool, rnd, now, id) {
  if (!pool.length || rnd() >= DROP_CHANCE) return null;
  const total = pool.reduce((sum, p) => sum + p.weight, 0);
  let roll = rnd() * total;
  for (const p of pool) {
    roll -= p.weight;
    if (roll < 0) return { id, item: p.item, at: now };
  }
  return { id, item: pool[pool.length - 1].item, at: now };
}

export const readList = raw => (Array.isArray(raw) ? raw : []);

const isUse = u => u && typeof u === "object" && typeof u.dropId === "string" && Number.isFinite(u.at);
const resolvedOf = drop => drop.resolvedAt ?? drop.at;

export function bagOf(drops, uses) {
  const valid = readList(uses).filter(isUse);
  const groups = new Map();
  for (const drop of readList(drops)) {
    if (!drop || typeof drop !== "object" || drop.usedBy || !drop.item) continue;
    const group = groups.get(drop.item) ?? { item: drop.item, dropIds: [], pending: [] };
    group.dropIds.push(drop.id);
    if (valid.some(u => u.dropId === drop.id && u.at > resolvedOf(drop))) group.pending.push(drop.id);
    groups.set(drop.item, group);
  }
  return [...groups.values()].sort((a, b) => a.item.localeCompare(b.item));
}

export const itemRules = (entry, item, byDex) =>
  (byDex.get(entry?.dex)?.evolutions ?? []).filter(r => r.mode === "item" && r.item === item);

export const itemTargets = (entry, item, byDex, now) =>
  itemRules(entry, item, byDex).filter(r => !r.time || r.time === timeOfDay(now)).map(r => r.to);

export function applyUses(collection, drops, uses, partyIds, now, byDex, rnd) {
  let list = readList(collection);
  let bag = readList(drops);
  const ids = entryIds(list);
  const party = new Set(partyIds ?? []);
  const events = [];
  let changed = false;
  let collectionChanged = false;
  for (const u of readList(uses).filter(isUse)) {
    const index = bag.findIndex(d => d && d.id === u.dropId);
    if (index < 0) continue;
    const drop = bag[index];
    if (u.at <= resolvedOf(drop)) continue;
    const entryIndex = ids.indexOf(u.entryId);
    const entry = list[entryIndex];
    const targets = !drop.usedBy && entry && party.has(u.entryId) ? itemTargets(entry, drop.item, byDex, now) : [];
    let next = { ...drop, resolvedAt: u.at };
    if (targets.length) {
      const to = targets[Math.min(targets.length - 1, Math.floor(rnd() * targets.length))];
      next = { ...next, usedBy: u.entryId };
      list = list.map((e, i) => (i === entryIndex ? evolveEntry(e, to) : e));
      events.push({ type: "party-evolved", id: u.entryId, dex: to, from: entry.dex });
      collectionChanged = true;
    }
    bag = bag.map((d, i) => (i === index ? next : d));
    changed = true;
  }
  return { collection: list, drops: bag, events, changed, collectionChanged };
}
