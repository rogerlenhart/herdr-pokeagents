export function cryAllowed(lastPlayedAt, now) {
  return lastPlayedAt === null || now - lastPlayedAt >= 3000;
}
