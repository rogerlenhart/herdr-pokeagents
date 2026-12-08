const urgency = { blocked: 4, done: 3, working: 2, idle: 1 };

const louder = (a, b) => (urgency[b] ?? 0) > (urgency[a] ?? 0) ? b : a;

export function observedFrom(agents, terminals) {
  const listed = new Map(agents.map(a => [a.address, a.status]));
  const children = new Map();
  for (const k of terminals) {
    if (!k.parent || k.state !== "live") continue;
    if (!children.has(k.parent)) children.set(k.parent, []);
    children.get(k.parent).push(k);
  }
  const helperStatus = (address, seen = new Set()) => {
    let top = null;
    for (const k of children.get(address) ?? []) {
      if (seen.has(k.address)) continue;
      seen.add(k.address);
      const raw = listed.get(k.address) ?? (k.status === "error" ? "blocked" : k.status);
      top = louder(top, raw === "done" ? "idle" : raw);
      top = louder(top, helperStatus(k.address, seen));
    }
    return top;
  };
  const nested = new Set();
  const mark = address => {
    for (const k of children.get(address) ?? []) {
      if (nested.has(k.address)) continue;
      nested.add(k.address);
      mark(k.address);
    }
  };
  for (const a of agents) mark(a.address);
  return agents
    .filter(a => !nested.has(a.address))
    .map(a => ({ address: a.address, status: louder(a.status, helperStatus(a.address)), since: a.since ?? null, spaceId: a.space }));
}
