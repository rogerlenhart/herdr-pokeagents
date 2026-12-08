const MIN = 60_000;

export function stageForWorked(workedMs) {
  if (workedMs >= 90 * MIN) return 3;
  if (workedMs >= 30 * MIN) return 2;
  return 1;
}

export function evolveTo(dex, byDex, rnd) {
  const next = byDex.get(dex)?.evolvesTo ?? [];
  if (next.length === 0) return null;
  return next[Math.min(next.length - 1, Math.floor(rnd() * next.length))];
}

export function evolutionProgress(workedMs, hasNext) {
  if (!hasNext) return null;
  const [from, to] = workedMs < 30 * MIN ? [0, 30 * MIN] : workedMs < 90 * MIN ? [30 * MIN, 90 * MIN] : [null, null];
  if (from === null) return null;
  return { fraction: (workedMs - from) / (to - from), remainingMs: to - workedMs };
}

export function evolutionPhase(evolvedAt, now) {
  if (evolvedAt === null) return null;
  const elapsed = now - evolvedAt;
  if (elapsed < 1200) return "out";
  if (elapsed < 4000) return "in";
  return null;
}
