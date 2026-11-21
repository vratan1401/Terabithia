import { describe, expect, it } from "vitest";
import { PAGE_SIZE, pageLimit, pageOf } from "./paging";

describe("paging", () => {
  it("rounds ?show= to whole pages within bounds", () => {
    expect(pageLimit(undefined)).toBe(PAGE_SIZE);
    expect(pageLimit("junk")).toBe(PAGE_SIZE);
    expect(pageLimit("-5")).toBe(PAGE_SIZE);
    expect(pageLimit("400")).toBe(400);
    expect(pageLimit("401")).toBe(600);
    expect(pageLimit("1e9")).toBe(20_000);
  });
  it("says whether there's more from one extra row", () => {
    expect(pageOf([1, 2, 3], 2)).toEqual({ rows: [1, 2], more: true });
    expect(pageOf([1, 2], 2)).toEqual({ rows: [1, 2], more: false });
    expect(pageOf(null, 2)).toEqual({ rows: [], more: false });
  });
});
