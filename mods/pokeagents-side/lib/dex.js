export const GENERATIONS = [
  ["I", 1, 151], ["II", 152, 251], ["III", 252, 386], ["IV", 387, 493], ["V", 494, 649],
  ["VI", 650, 721], ["VII", 722, 809], ["VIII", 810, 905], ["IX", 906, 1025],
].map(([name, from, to]) => ({ name, from, to }));

export function generationOf(dex) {
  return GENERATIONS.find(g => dex >= g.from && dex <= g.to) ?? null;
}

function path(byDex, dex, baseDex) {
  const stages = [];
  for (let d = dex; d; d = byDex.get(d)?.evolvesFrom ?? null) {
    stages.push(d);
    if (d === baseDex) break;
  }
  return stages;
}

export function dexSummary(byDex, collection, sessions) {
  const dex = new Map();
  const slot = d => {
    if (!dex.has(d)) dex.set(d, { caught: 0, seen: false, workedMs: 0 });
    return dex.get(d);
  };
  for (const e of collection) {
    if (!e?.dex) continue;
    path(byDex, e.dex, e.baseDex).forEach(d => slot(d).caught++);
    slot(e.dex).workedMs += e.workedMs ?? 0;
  }
  for (const s of sessions) {
    if (!s?.dex) continue;
    path(byDex, s.dex, s.baseDex).forEach(d => { slot(d).seen = true; });
  }
  return dex;
}
