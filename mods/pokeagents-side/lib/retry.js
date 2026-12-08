export function assetRetryDue(failedAt, now) {
  return failedAt === null || now - failedAt >= 600_000;
}
