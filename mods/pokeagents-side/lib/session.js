import { drawSpecies } from "./draw.js";
import { evolveTo, stageForWorked } from "./evolution.js";

const MIN = 60_000;
const GRACE_MS = 10 * MIN;
const COLLECT_MS = 5 * MIN;
const CONTINUOUS_MS = MIN;

function workedBetween(s, o, now) {
  let added = 0;
  if (s.status === "working" && now - s.observedAt <= CONTINUOUS_MS && (o.status !== "working" || o.since !== s.statusSince)) {
    added += Math.max(0, Math.min(o.since ?? now, now) - s.observedAt);
  }
  if (o.status === "working") {
    const base = s.observedAt === undefined ? o.since ?? now : Math.max(s.observedAt, o.since ?? s.observedAt);
    added += Math.max(0, now - base);
  }
  return added;
}

function observe(prev, o, now, ctx, events) {
  const s = prev ?? { key: `${o.address}@${now}`, address: o.address, spaceId: o.spaceId, firstSeen: now, dex: null, baseDex: null, caughtAt: null, workedMs: 0, status: undefined, statusSince: null, observedAt: undefined, goneSince: null };
  const next = { ...s, spaceId: o.spaceId, goneSince: null };
  if (next.dex === null && o.status === "working") {
    next.dex = drawSpecies(ctx.species, ctx.rnd);
    next.baseDex = next.dex;
    next.caughtAt = now;
    events.push({ type: "captured", key: next.key, dex: next.dex });
  }
  const before = stageForWorked(next.workedMs);
  next.workedMs += workedBetween(s, o, now);
  if (next.dex !== null) {
    for (let stage = before; stage < stageForWorked(next.workedMs); stage++) {
      const evolved = evolveTo(next.dex, ctx.byDex, ctx.rnd);
      if (evolved === null) break;
      events.push({ type: "evolved", key: next.key, dex: evolved, from: next.dex });
      next.dex = evolved;
    }
  }
  if (next.dex !== null && next.collectedAt == null && next.workedMs >= COLLECT_MS) {
    next.collectedAt = now;
    events.push({ type: "collected", key: next.key, dex: next.dex, session: { ...next } });
  }
  if (prev && o.status === "blocked" && s.status !== "blocked") events.push({ type: "blocked", key: next.key, dex: next.dex });
  next.status = o.status;
  next.statusSince = o.since;
  next.observedAt = now;
  return next;
}

function settle(s) {
  if (s.collectedAt != null) return { type: "ended", key: s.key, dex: s.dex, session: s };
  const collected = s.dex !== null && s.workedMs >= COLLECT_MS;
  return { type: collected ? "collected" : "discarded", key: s.key, dex: s.dex ?? undefined, session: s };
}

export function reconcile(state, observed, now, ctx) {
  const events = [];
  const sessions = {};
  const byAddress = new Map(Object.values(state.sessions).map(s => [s.address, s]));
  const seen = new Set();
  for (const o of observed) {
    if (seen.has(o.address)) continue;
    seen.add(o.address);
    let prev = byAddress.get(o.address);
    if (prev && prev.goneSince !== null && now - prev.goneSince >= GRACE_MS) {
      events.push(settle(prev));
      prev = undefined;
    }
    const next = observe(prev, o, now, ctx, events);
    sessions[next.key] = next;
  }
  for (const s of Object.values(state.sessions)) {
    if (seen.has(s.address)) continue;
    const goneSince = s.goneSince ?? now;
    if (now - goneSince >= GRACE_MS) {
      events.push(settle(s));
    } else {
      sessions[s.key] = { ...s, goneSince };
    }
  }
  return { state: { sessions }, events };
}
