/** "a, B ,c, a" → ["a","b","c"]: trimmed, lowercased, deduped, ≤40 chars each, ≤20 tags. */
export function normalizeTags(raw: string): string[] {
  const out = raw
    .split(",")
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean)
    .map((t) => t.slice(0, 40));
  return [...new Set(out)].slice(0, 20);
}
