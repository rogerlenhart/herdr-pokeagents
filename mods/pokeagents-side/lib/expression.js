const MIN = 60_000;

function pick(wanted, emotions) {
  return wanted.find(e => emotions.includes(e)) ?? "Normal";
}

export function expressionFor(status, sinceMs, nowMs, emotions) {
  const elapsed = sinceMs === null ? 0 : nowMs - sinceMs;
  if (status === "blocked") {
    const wanted = elapsed >= 10 * MIN ? ["Shouting", "Worried"] : ["Worried"];
    return { emotion: pick(wanted, emotions), dim: false };
  }
  if (status === "done") return { emotion: pick(["Joyous", "Happy"], emotions), dim: false };
  return { emotion: "Normal", dim: status === "idle" && elapsed >= 30 * MIN };
}
