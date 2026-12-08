import { describe, expect, it } from "vitest";
import { buildPrompt, crisis, keepGrounded } from "./grounded";
import type { Theme } from "./themes";

describe("keepGrounded", () => {
  it("keeps only sentences ending in a valid [k] citation", () => {
    const out = keepGrounded("You slept badly [1]. Work felt heavy. Call your dad [9].", 3);
    expect(out).toEqual(["You slept badly [1]."]);
  });

  it("drops a sentence with no citation", () => {
    expect(keepGrounded("Just a thought.", 2)).toEqual([]);
  });

  it("drops a citation of zero", () => {
    expect(keepGrounded("Nothing happened [0].", 2)).toEqual([]);
  });

  it("drops a negative or non-numeric citation", () => {
    expect(keepGrounded("Something [-1]. Something else [x].", 2)).toEqual([]);
  });

  it("keeps multiple valid sentences and preserves order", () => {
    const out = keepGrounded("First thing [1]. Second thing [2].", 2);
    expect(out).toEqual(["First thing [1].", "Second thing [2]."]);
  });

  it("drops a citation exactly at quoteCount + 1", () => {
    expect(keepGrounded("Out of range [4].", 3)).toEqual([]);
  });

  it("keeps a citation exactly at quoteCount", () => {
    expect(keepGrounded("In range [3].", 3)).toEqual(["In range [3]."]);
  });
});

describe("crisis", () => {
  const positives = [
    "I want to die",
    "sometimes I think about killing myself",
    "I just want to end it all",
    "there's no reason to live anymore",
  ];

  for (const text of positives) {
    it(`matches: "${text}"`, () => {
      expect(crisis(text)).toBe(true);
    });
  }

  it("does not match a figurative, non-crisis use of similar words", () => {
    expect(crisis("this deadline is killing me")).toBe(false);
  });

  it("does not match ordinary text", () => {
    expect(crisis("I slept badly and work felt heavy.")).toBe(false);
  });

  it("matches a phrase broken across a line break or extra spaces", () => {
    expect(crisis("I want to\ndie")).toBe(true);
    expect(crisis("better  off\n\ndead")).toBe(true);
  });

  it("matches a curly apostrophe produced by iOS/macOS autocorrect", () => {
    expect(crisis("I don’t want to live anymore")).toBe(true);
  });
});

describe("buildPrompt", () => {
  it("numbers quotes in theme order and includes them in system/user prompt", () => {
    const themeList: Theme[] = [
      {
        label: "Sleep",
        quotes: [
          { sourceId: "a", text: "I slept badly again", date: "2026-01-01" },
          { sourceId: "b", text: "Still tired this morning", date: "2026-01-02" },
        ],
      },
      {
        label: "Work",
        quotes: [{ sourceId: "c", text: "Work felt heavy today", date: "2026-01-03" }],
      },
    ];

    const { system, user, quotes } = buildPrompt(themeList);

    expect(quotes).toEqual(["I slept badly again", "Still tired this morning", "Work felt heavy today"]);
    expect(system).toContain("2-4 short, warm sentences");
    expect(system).toContain("second person");
    expect(system).toContain("[2]");
    expect(system).toContain("No advice, no diagnosis");
    expect(user).toContain("[1] I slept badly again");
    expect(user).toContain("[2] Still tired this morning");
    expect(user).toContain("[3] Work felt heavy today");
  });
});
