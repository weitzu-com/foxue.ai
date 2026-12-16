// Fixed cohorts weighted by production requests. Only the stage changes, never
// content, URLs, freshness or search-engine behavior. Unset = original cohort.
const initial = new Set(["cb57", "cb76", "cb86", "cb90", "cb111", "sc01", "dg25", "dg42"]);
const stage25 = new Set(["cb01", "cb02", "cb03", "cb105", "cb107", "cb109", "cb111", "cb48", "cb57", "cb58", "cb60", "cb76", "cb80", "cb81", "cb86", "cb90", "dg25", "dg29", "dg42", "sc01", "sc06", "sc07"]);
const stage50 = new Set(["cb01", "cb02", "cb03", "cb07", "cb09", "cb100", "cb101", "cb105", "cb107", "cb108", "cb109", "cb11", "cb111", "cb115", "cb117", "cb119", "cb13", "cb24", "cb25", "cb26", "cb27", "cb28", "cb31", "cb48", "cb57", "cb58", "cb60", "cb61", "cb76", "cb80", "cb81", "cb83", "cb86", "cb87", "cb90", "cb93", "cb95", "dg03", "dg15", "dg25", "dg29", "dg30", "dg32", "dg41", "dg42", "dg43", "sc01", "sc06", "sc07", "sc08"]);

type Range = { from: string; to: string; bucket: string };
export function usesFolioCanary(
  slug: string,
  routing: { slugToBucket: Record<string, string>; slugJuanBuckets: Record<string, Range[]> },
  folio = "",
  stage = process.env.FOLIO_ROLLOUT_STAGE ?? "5",
) {
  const ranges = routing.slugJuanBuckets[slug];
  const bucket = routing.slugToBucket[slug];
  if (typeof bucket !== "string") return false;
  if (stage === "5") return !Object.hasOwn(routing.slugJuanBuckets, slug) && initial.has(bucket);
  if (stage === "100") return true;
  if (stage !== "25" && stage !== "50") return false;
  const juan = folio.slice(0, 3);
  const id = Array.isArray(ranges) && ranges.length
    ? ranges.find(r => juan >= r.from && juan <= r.to)?.bucket ?? ranges[0].bucket
    : bucket;
  return (stage === "25" ? stage25 : stage50).has(id);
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
