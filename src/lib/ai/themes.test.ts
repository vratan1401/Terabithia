import { describe, expect, it } from "vitest";
import { splitSentences, themes } from "./themes";

function vec(...xs: number[]): Float32Array {
  const v = Float32Array.from(xs);
  let norm = 0;
  for (const x of v) norm += x * x;
  norm = Math.sqrt(norm);
  for (let i = 0; i < v.length; i++) v[i] = v[i] / norm;
  return v;
}

describe("splitSentences", () => {
  it("splits on sentence boundaries and drops short sentences", () => {
    const out = splitSentences("I slept badly last night. No. Sleep has been hard for weeks now.");
    expect(out).toEqual(["I slept badly last night.", "Sleep has been hard for weeks now."]);
  });
});

describe("themes", () => {
  it("returns themes ordered by size, dropping singletons, quotes nearest-centroid first", () => {
    const sentences = [
      { sourceId: "a", date: "2026-01-01", text: "Sleep has been rough lately.", vec: vec(1, 0, 0) },
      { sourceId: "b", date: "2026-01-02", text: "Sleep is still a struggle.", vec: vec(0.98, 0.1, 0.1) },
      { sourceId: "c", date: "2026-01-03", text: "Sleep keeps getting worse at night.", vec: vec(0.9, 0.3, 0.2) },
      { sourceId: "d", date: "2026-01-04", text: "Work has been busy this week.", vec: vec(0, 1, 0) },
      { sourceId: "e", date: "2026-01-05", text: "Work keeps piling up lately.", vec: vec(0.1, 0.98, 0.1) },
      { sourceId: "f", date: "2026-01-06", text: "A single unrelated loner thought.", vec: vec(0, 0, 1) },
    ];
    const result = themes(sentences);
    expect(result.length).toBe(2);
    expect(result[0].label).toBe("Sleep");
    expect(result[0].quotes.map((q) => q.sourceId).sort()).toEqual(["a", "b", "c"]);
    expect(result[1].label).toBe("Work");
    expect(result[1].quotes.map((q) => q.sourceId).sort()).toEqual(["d", "e"]);
    expect(result[0].quotes[0].sourceId).toBe("b");
  });
});
