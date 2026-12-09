const EXCLUDED_ITEMS = new Set(["linking-cord"]);

const isLevel = d => d?.trigger?.name === "level-up" && Number.isFinite(d.min_level) && d.min_level > 0;
const isItem = d => d?.trigger?.name === "use-item" && d.item?.name && !EXCLUDED_ITEMS.has(d.item.name);
const isFriendship = d => d?.trigger?.name === "level-up" && (d.min_happiness != null || d.min_affection != null);

const timeOf = d => {
  const t = d?.time_of_day;
  if (t === "day") return "day";
  if (t === "night" || t === "dusk") return "night";
  return null;
};

function withTime(rule, details) {
  const times = details.map(timeOf);
  if (times[0] && times.every(t => t === times[0])) rule.time = times[0];
  return rule;
}

export function evolutionRule(to, details) {
  const list = Array.isArray(details) ? details : [];
  const level = list.filter(isLevel);
  if (level.length) return withTime({ to, mode: "level", level: Math.min(...level.map(d => d.min_level)) }, level);
  const item = list.filter(isItem);
  if (item.length) {
    const name = item[0].item.name;
    const same = item.filter(d => d.item.name === name);
    return withTime({ to, mode: "item", item: name }, same);
  }
  const friendship = list.filter(isFriendship);
  if (friendship.length) return withTime({ to, mode: "friendship" }, friendship);
  return { to, mode: "fallback" };
}
