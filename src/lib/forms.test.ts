import { describe, expect, it } from "vitest";
import { bool, date, int, oneOf, opt, req, sealedOpt, sealedReq, sealedTags, sealedText, tags, text } from "./forms";
import { normalizeTags } from "./tags";

const fd = (o: Record<string, string | string[]>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) for (const x of [v].flat()) f.append(k, x);
  return f;
};
const SEALED = "tb1:" + "A".repeat(40);

describe("plain fields", () => {
  it("req trims, caps and refuses empty", () => {
    expect(req(fd({ a: "  hi  " }), "a")).toBe("hi");
    expect(req(fd({ a: "abcdef" }), "a", 3)).toBe("abc");
    expect(() => req(fd({ a: "   " }), "a")).toThrow("a is required");
  });
  it("opt is null when empty", () => {
    expect(opt(fd({ a: " " }), "a")).toBeNull();
    expect(opt(fd({}), "a")).toBeNull();
    expect(opt(fd({ a: " x " }), "a")).toBe("x");
  });
  it("text keeps inner whitespace, blanks whitespace-only", () => {
    expect(text(fd({ a: "  two\n\nlines " }), "a")).toBe("  two\n\nlines ");
    expect(text(fd({ a: " \n " }), "a")).toBe("");
  });
  it("bool, date, int, oneOf", () => {
    expect(["on", "true", "1", "yes", ""].map((v) => bool(fd({ a: v }), "a"))).toEqual([true, true, true, false, false]);
    expect(date(fd({ a: "2026-11-21" }), "a")).toBe("2026-11-21");
    expect(date(fd({ a: "21/11/2026" }), "a")).toBeNull();
    expect(int(fd({ a: "5" }), "a", 1, 10)).toBe(5);
    expect(int(fd({ a: "11" }), "a", 1, 10)).toBeNull();
    expect(int(fd({ a: "2.5" }), "a", 1, 10)).toBeNull();
    expect(int(fd({ a: "" }), "a", 1, 10)).toBeNull();
    expect(oneOf(fd({ a: "b" }), "a", ["a", "b"] as const, "a")).toBe("b");
    expect(oneOf(fd({ a: "z" }), "a", ["a", "b"] as const, "a")).toBe("a");
  });
  it("tags normalise", () => {
    expect(tags(fd({ tags: "A, b ,a,, " }))).toEqual(["a", "b"]);
    expect(normalizeTags(Array.from({ length: 25 }, (_, i) => `t${i}`).join(","))).toHaveLength(20);
    expect(normalizeTags("x".repeat(50))[0]).toHaveLength(40);
  });
});

describe("sealed fields", () => {
  it("accept ciphertext or empty, refuse plaintext", () => {
    expect(sealedText(fd({ a: SEALED }), "a")).toBe(SEALED);
    expect(sealedText(fd({ a: "" }), "a")).toBe("");
    expect(sealedOpt(fd({ a: "" }), "a")).toBeNull();
    expect(() => sealedOpt(fd({ a: "hello" }), "a")).toThrow("must arrive encrypted");
    expect(() => sealedReq(fd({ a: "" }), "a")).toThrow("a is required");
  });
  it("tags: each sealed, at most 20", () => {
    expect(sealedTags(fd({ tags: [SEALED, SEALED] }))).toHaveLength(2);
    expect(() => sealedTags(fd({ tags: ["plain"] }))).toThrow();
    expect(() => sealedTags(fd({ tags: Array(21).fill(SEALED) }))).toThrow("Too many tags");
  });
});
