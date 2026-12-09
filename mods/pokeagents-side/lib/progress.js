import { FRIENDSHIP_DAYS, dayKey, depthOf, entryIds, fallbackLevel, levelFor, timeOfDay, xpOf } from "./party.js";

const sessionsOf = raw => (raw && typeof raw === "object" ? raw : {});

const CONTINUOUS_MS = 60_000;

export function workGained(prevSessions, nextSessions, now) {
  const prev = sessionsOf(prevSessions);
  let total = 0;
  for (const [key, s] of Object.entries(sessionsOf(nextSessions))) {
    const before = prev[key];
    if (!before || !Number.isFinite(before.observedAt)) continue;
    const window = now - before.observedAt;
    if (window <= 0 || window > CONTINUOUS_MS) continue;
    const delta = (Number(s?.workedMs) || 0) - (Number(before.workedMs) || 0);
    if (delta > 0) total += Math.min(delta, window);
  }
  return total;
}

export const evolveEntry = (entry, to) => ({ ...entry, dex: to, stage: (Number(entry.stage) || 1) + 1 });

const timeOk = (rule, now) => !rule.time || rule.time === timeOfDay(now);

function eligible(entry, now, byDex) {
  const level = levelFor(entry.xpMs);
  return (byDex.get(entry.dex)?.evolutions ?? []).filter(rule => {
    if (!timeOk(rule, now)) return false;
    if (rule.mode === "level") return level >= rule.level;
    if (rule.mode === "fallback") return level >= fallbackLevel(depthOf(rule.to, byDex));
    if (rule.mode === "friendship") return (entry.partyDays ?? 0) >= FRIENDSHIP_DAYS;
    return false;
  });
}

export function creditParty(collection, partyIds, gainedMs, now, byDex, rnd) {
  const list = Array.isArray(collection) ? collection : [];
  if (!(gainedMs > 0) || !partyIds?.length) return { collection: list, events: [], changed: false };
  const members = new Set(partyIds);
  const ids = entryIds(list);
  const today = dayKey(now);
  const events = [];
  let changed = false;
  const next = list.map((entry, i) => {
    if (!members.has(ids[i])) return entry;
    changed = true;
    let e = { ...entry, xpMs: xpOf(entry, byDex) + gainedMs };
    if (e.lastPartyDay !== today) e = { ...e, partyDays: (Number(e.partyDays) || 0) + 1, lastPartyDay: today };
    for (let rules = eligible(e, now, byDex); rules.length; rules = eligible(e, now, byDex)) {
      const rule = rules[Math.min(rules.length - 1, Math.floor(rnd() * rules.length))];
      events.push({ type: "party-evolved", id: ids[i], dex: rule.to, from: e.dex });
      e = evolveEntry(e, rule.to);
    }
    return e;
  });
  return { collection: changed ? next : list, events, changed };
}
