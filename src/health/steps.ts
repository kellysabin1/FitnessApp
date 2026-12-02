// Picking the right daily step count when several devices (iPhone, RingConn, Watch) report steps.
/** Pure helper (tested): largest single-source total, or Apple's merged total if larger. */
export function bestStepTotal(
  samples: readonly { quantity: number; sourceRevision?: { source?: { bundleIdentifier?: string; name?: string } } }[],
  merged?: number,
): number | undefined {
  const bySource = new Map<string, number>();
  for (const s of samples) {
    const key = s.sourceRevision?.source?.bundleIdentifier || s.sourceRevision?.source?.name || 'unknown';
    bySource.set(key, (bySource.get(key) ?? 0) + s.quantity);
  }
  const best = Math.max(0, ...bySource.values());
  const total = Math.max(best, merged ?? 0);
  return total > 0 ? total : undefined;
}
