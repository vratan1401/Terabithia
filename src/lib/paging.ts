// Long lists load a page at a time ("Show older" asks for one more page). The count lives in the URL
// (?show=400), so it survives a refresh and the back button, and the server stays simple.

export const PAGE_SIZE = 200;
const MAX_ROWS = 20_000;

/** How many rows to show for a `?show=` value: whole pages, at least one, at most MAX_ROWS. */
export function pageLimit(raw: string | undefined): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= PAGE_SIZE) return PAGE_SIZE;
  return Math.min(MAX_ROWS, Math.ceil(n / PAGE_SIZE) * PAGE_SIZE);
}

/**
 * Rows to show, and whether there are older ones. Query with `.limit(limit + 1)`: the extra row
 * only says "there's more".
 */
export function pageOf<T>(rows: T[] | null, limit: number): { rows: T[]; more: boolean } {
  const all = rows ?? [];
  return { rows: all.slice(0, limit), more: all.length > limit };
}
