import { describe, expect, it } from "vitest";
import { daysBetween, prettyDate } from "./dates";

describe("dates (IST)", () => {
  it("prettyDate reads dates and timestamps in IST", () => {
    expect(prettyDate("2026-11-21")).toBe("21 Nov 2026");
    // 20:00 UTC on the 21st is already the 22nd in India.
    expect(prettyDate("2026-11-21T20:00:00Z")).toBe("22 Nov 2026");
  });
  it("daysBetween counts whole days", () => {
    expect(daysBetween("2026-11-01", "2026-11-21")).toBe(20);
    expect(daysBetween("2026-11-21", "2026-11-01")).toBe(-20);
    expect(daysBetween("2026-02-28", "2026-03-01")).toBe(1);
  });
});
