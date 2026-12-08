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
