import { describe, expect, it } from "vitest";
import { chunk, type Source } from "./chunk";
import type { Stored } from "./index-store";
import { crisisInWindow, crisisQuotesInWindow, inPrepWindow } from "./prep";

function item(sourceId: string, date: string, text: string, heavy = false): Stored {
  return {
    key: `u:${sourceId}:0`,
    sourceId,
    n: 0,
    updatedAt: date,
    date,
    heavy,
    kind: "entry",
    text,
    vec: new Float32Array(3),
  };
}

describe("inPrepWindow", () => {
  it("keeps items on or after startDate and skips heavy ones unless included", () => {
    const items = [
      item("old", "2026-11-30T10:00:00Z", "Old."),
      item("on", "2026-12-01T09:00:00Z", "On the day."),
      item("heavy", "2026-12-02T09:00:00Z", "Heavy one.", true),
    ];
    expect(inPrepWindow(items, "2026-12-01", false).map((i) => i.sourceId)).toEqual(["on"]);
    expect(inPrepWindow(items, "2026-12-01", true).map((i) => i.sourceId)).toEqual(["on", "heavy"]);
  });
});

describe("crisisInWindow (D7)", () => {
  it("catches a crisis sentence shorter than the theme splitter's 4-word minimum", () => {
    const items = [
      item("a", "2026-12-02T09:00:00Z", "Suicidal again. Sleep has been terrible this week."),
      item("b", "2026-12-03T09:00:00Z", "Sleep keeps getting worse at night, I wake up at four."),
    ];
    expect(crisisInWindow(items, "2026-12-01", false)).toBe(true);
    expect(crisisQuotesInWindow(items, "2026-12-01", false)).toEqual([
      { sourceId: "a", date: "2026-12-02T09:00:00Z", text: "Suicidal again." },
    ]);
  });

  it.each(["Want to die.", "Better off dead.", "Self-harm again today.", "Thinking about suicide."])(
    "catches the short sentence %s",
    (text) => {
      const items = [item("a", "2026-12-02T09:00:00Z", `${text} Work was long and the bus was late.`)];
      expect(crisisInWindow(items, "2026-12-01", false)).toBe(true);
    },
  );

  it("catches an isolated crisis entry with no similar companion (the singleton-cluster case)", () => {
    const items = [
      item("walk", "2026-12-02T09:00:00Z", "Went for a long walk by the lake this morning."),
      item("shop", "2026-12-03T09:00:00Z", "Bought groceries and cooked dal for the week."),
      item("crisis", "2026-12-04T09:00:00Z", "Tonight I don't want to live anymore."),
    ];
    expect(crisisInWindow(items, "2026-12-01", false)).toBe(true);
    expect(crisisQuotesInWindow(items, "2026-12-01", false).map((q) => q.sourceId)).toEqual(["crisis"]);
  });

  it("catches a phrase broken across a blank line", () => {
    const text = "I keep thinking I want to\n\ndie";
    const items = [item("a", "2026-12-02T09:00:00Z", text)];
    expect(crisisQuotesInWindow(items, "2026-12-01", false).map((q) => q.text)).toEqual([text]);
  });

  it("is false for a window with no crisis content", () => {
    const items = [
      item("a", "2026-12-02T09:00:00Z", "Sleep has been rough. Ok."),
      item("b", "2026-12-03T09:00:00Z", "Work was busy, I was dying to get home."),
    ];
    expect(crisisInWindow(items, "2026-12-01", false)).toBe(false);
    expect(crisisQuotesInWindow(items, "2026-12-01", false)).toEqual([]);
  });

  it("only looks inside the window", () => {
    const items = [
      item("old", "2026-11-20T09:00:00Z", "Suicidal again."),
      item("heavy", "2026-12-02T09:00:00Z", "Suicidal again.", true),
    ];
    expect(crisisInWindow(items, "2026-12-01", false)).toBe(false);
    expect(crisisInWindow(items, "2026-12-01", true)).toBe(true);
  });

  it("catches a phrase that chunk() splits across two chunks of one source", () => {
    const filler = "The week was long and work kept piling up on my desk. ".repeat(10).trim() + " It rained.";
    const source: Source = {
      kind: "entry",
      id: "split",
      updatedAt: "2026-12-02T09:00:00Z",
      date: "2026-12-02T09:00:00Z",
      heavy: false,
      text: `${filler}\n\nand honestly I just want to\n\ndie. That is how it feels.`,
    };
    const chunks = chunk(source);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.some((c) => c.text.endsWith("I just want to"))).toBe(true);
    expect(chunks.some((c) => c.text.startsWith("die."))).toBe(true);

    // Stored in reverse to show the check orders chunks by n, not by index order.
    const items: Stored[] = chunks
      .map((c) => ({
        key: `u:${c.sourceId}:${c.n}`,
        sourceId: c.sourceId,
        n: c.n,
        updatedAt: source.updatedAt,
        date: source.date,
        heavy: source.heavy,
        kind: source.kind,
        text: c.text,
        vec: new Float32Array(3),
      }))
      .reverse();
    expect(crisisInWindow(items, "2026-12-01", false)).toBe(true);
    const quotes = crisisQuotesInWindow(items, "2026-12-01", false);
    expect(quotes.map((q) => q.sourceId)).toEqual(["split"]);
    expect(quotes[0].text).toContain("want to\n\ndie.");
  });
});
