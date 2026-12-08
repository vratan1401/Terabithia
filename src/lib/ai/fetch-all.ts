export type Page<T> = (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>;

// Every row, a page at a time. Advances by the rows actually returned and stops only on an empty
// page, so a server row cap smaller than `size` can't silently truncate the result.
export async function fetchAll<T>(page: Page<T>, size = 1000): Promise<T[]> {
  const out: T[] = [];
  for (;;) {
    const { data, error } = await page(out.length, out.length + size - 1);
    if (error) throw error;
    if (!data || data.length === 0) return out;
    out.push(...data);
  }
}
