export function stepSignature(list, kids, uses) {
  const last = uses.at(-1);
  return [
    ...list.map(a => `${a.address}:${a.status}:${a.since}`),
    ...kids.map(k => `${k.address}<${k.parent}:${k.status}:${k.state}`),
    `uses:${uses.length}:${last?.at ?? ""}`,
  ].join("|");
}
