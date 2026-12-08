export function drawSpecies(species, rnd) {
  const pool = species.filter(s => s.evolvesFrom === null && s.captureRate > 0);
  const total = pool.reduce((sum, s) => sum + s.captureRate, 0);
  let roll = rnd() * total;
  for (const s of pool) {
    roll -= s.captureRate;
    if (roll < 0) return s.dex;
  }
  return pool[pool.length - 1].dex;
}
