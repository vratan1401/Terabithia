import { describe, expect, it } from "vitest";
import { dayLabel, daysBetween, isRecentDay, prettyDate } from "./dates";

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
  it("dayLabel shows weekday, day and month", () => {
    expect(dayLabel("2026-11-26")).toBe("Thu 26 Nov");
  });
  it("isRecentDay allows today and the last few days only", () => {
    const today = "2026-12-01";
    expect(isRecentDay("2026-12-01", 14, today)).toBe(true);
    expect(isRecentDay("2026-11-18", 14, today)).toBe(true); // 13 days ago: last square of the strip
    expect(isRecentDay("2026-11-17", 14, today)).toBe(false); // 14 days ago: outside
    expect(isRecentDay("2026-12-02", 14, today)).toBe(false); // future
    expect(isRecentDay("2026-02-31", 14, "2026-03-05")).toBe(false); // not a real date
    expect(isRecentDay("yesterday", 14, today)).toBe(false);
  });
});
