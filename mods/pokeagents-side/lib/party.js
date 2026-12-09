const MIN = 60_000;
const K = 1e6 / 60_000;
const MAX_LEVEL = 100;
export const PARTY_MAX = 6;
export const FRIENDSHIP_DAYS = 7;

export function levelFor(xpMs) {
  const minutes = Math.max(0, Number(xpMs) || 0) / MIN;
  return Math.min(MAX_LEVEL, Math.max(1, Math.floor(Math.cbrt(minutes * K) + 1e-9)));
}

export function xpForLevel(level) {
  let x = Math.ceil((level ** 3 / K) * MIN);
  while (levelFor(x) < level) x++;
  while (x > 0 && levelFor(x - 1) >= level) x--;
  return x;
}

export function depthOf(dex, byDex) {
  let depth = 0;
  for (let d = byDex.get(dex)?.evolvesFrom; d && depth < 10; d = byDex.get(d)?.evolvesFrom) depth++;
  return depth;
}

export function ruleInto(dex, byDex) {
  const parent = byDex.get(dex)?.evolvesFrom;
  if (!parent) return null;
  return byDex.get(parent)?.evolutions?.find(r => r.to === dex) ?? null;
}

export const fallbackLevel = depth => (depth >= 2 ? 36 : 20);

export function floorLevel(dex, byDex) {
  const parent = byDex.get(dex)?.evolvesFrom;
  if (!parent) return 1;
  const rule = ruleInto(dex, byDex);
  const own = rule?.mode === "level" ? rule.level : fallbackLevel(depthOf(dex, byDex));
  return Math.max(own, floorLevel(parent, byDex));
}

export function xpOf(entry, byDex) {
  if (Number.isFinite(entry?.xpMs)) return entry.xpMs;
  return Math.max(Number(entry?.workedMs) || 0, xpForLevel(floorLevel(entry?.dex, byDex)));
}

export function entryIds(collection) {
  const seen = new Map();
  return (Array.isArray(collection) ? collection : []).map(e => {
    const base = `${e?.caughtAt}:${e?.baseDex}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base}:${n}`;
  });
}

export function readParty(raw, collection) {
  const members = raw && typeof raw === "object" && Array.isArray(raw.members) ? raw.members : [];
  const valid = new Set(entryIds(collection));
  const out = [];
  for (const id of members) {
    if (typeof id === "string" && valid.has(id) && !out.includes(id)) out.push(id);
    if (out.length === PARTY_MAX) break;
  }
  return out;
}

export function timeOfDay(now) {
  const h = new Date(now).getHours();
  return h >= 6 && h < 18 ? "day" : "night";
}

export function dayKey(now) {
  const d = new Date(now);
  const pad = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const itemName = slug => String(slug).split("-").map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");

export function nextHint(entry, byDex) {
  const rule = byDex.get(entry?.dex)?.evolutions?.[0];
  if (!rule) return null;
  if (rule.mode === "level") return `evolves at Lv ${rule.level}`;
  if (rule.mode === "item") return `needs ${itemName(rule.item)}`;
  if (rule.mode === "friendship") return `friendship ${Math.min(FRIENDSHIP_DAYS, entry.partyDays ?? 0)}/${FRIENDSHIP_DAYS} days`;
  return `evolves at Lv ${fallbackLevel(depthOf(rule.to, byDex))}`;
}

const MOOD_ORDER = ["blocked", "done", "working"];

const oldest = list => {
  const times = list.map(o => o.since).filter(Number.isFinite);
  return times.length ? Math.min(...times) : null;
};

export function partyMood(observed, now) {
  const list = Array.isArray(observed) ? observed.filter(o => o && typeof o === "object") : [];
  if (!list.length) return { status: "idle", since: now - 30 * MIN };
  for (const status of MOOD_ORDER) {
    const matching = list.filter(o => o.status === status);
    if (matching.length) return { status, since: oldest(matching) };
  }
  return { status: "idle", since: oldest(list.filter(o => o.status === "idle")) };
}

export function placeInParty(party, index, id) {
  if (party.includes(id)) return party;
  if (index < party.length) return party.map((x, i) => (i === index ? id : x));
  return party.length < PARTY_MAX ? [...party, id] : party;
}

export const gainingXp = observed => Array.isArray(observed) && observed.some(o => o?.status === "working");
