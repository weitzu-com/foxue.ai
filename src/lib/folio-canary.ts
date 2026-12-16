// Stable route cohorts, not per-visitor variants. Dec 9–16: 14,444/288,477 requests.
// Only unsplit works are eligible. Never vary URLs, markup or freshness by user agent.
const buckets = new Set(["cb57", "cb76", "cb86", "cb90", "cb111", "sc01", "dg25", "dg42"]);

export function usesFolioCanary(
  slug: string,
  routing: { slugToBucket: Record<string, string>; slugJuanBuckets: object },
) {
  return !Object.hasOwn(routing.slugJuanBuckets, slug) && buckets.has(routing.slugToBucket[slug]);
}

// Keep only one successful, digest-verified immutable manifest per warm worker.
// The changing release pointer is always read through the original fetch policy.
// Never retain a failed promise or reuse a value across revisions.
export function lastVerified<T>() {
  let entry: { key: string; value: T } | undefined;
  return async (key: string, read: () => Promise<T | null>) => {
    if (entry?.key === key) return entry.value;
    const value = await read();
    if (value != null) entry = { key, value };
    return value;
  };
}
