import { describe, expect, it } from "vitest";
import { fetchAll } from "./fetch-all";

function table(rows: number, serverCap = Infinity) {
  const all = Array.from({ length: rows }, (_, i) => i);
  const calls: [number, number][] = [];
  const page = async (from: number, to: number) => {
    calls.push([from, to]);
    return { data: all.slice(from, Math.min(to + 1, from + serverCap)), error: null };
  };
  return { all, calls, page };
}

describe("fetchAll", () => {
  it.each([0, 1, 999, 1000, 1001, 2500])("returns all %i rows in order", async (n) => {
    const t = table(n);
    expect(await fetchAll(t.page, 1000)).toEqual(t.all);
  });

  it("walks consecutive ranges", async () => {
    const t = table(2500);
    await fetchAll(t.page, 1000);
    expect(t.calls).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999],
      [2500, 3499],
    ]);
  });

  it("still gets every row when the server caps pages below the page size", async () => {
    const t = table(2300, 500);
    expect(await fetchAll(t.page, 1000)).toEqual(t.all);
  });

  it("throws a page error instead of returning a partial list", async () => {
    let n = 0;
    const page = async () => (n++ === 0 ? { data: [1, 2], error: null } : { data: null, error: new Error("boom") });
    await expect(fetchAll(page, 2)).rejects.toThrow("boom");
  });
});
