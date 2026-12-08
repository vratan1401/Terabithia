import { describe, expect, it } from "vitest";
import { cosine, search } from "./rank";

function vec(...xs: number[]): Float32Array {
  const v = Float32Array.from(xs);
  let norm = 0;
  for (const x of v) norm += x * x;
  norm = Math.sqrt(norm);
  for (let i = 0; i < v.length; i++) v[i] = v[i] / norm;
  return v;
}

describe("cosine", () => {
  it("is the dot product of normalised vectors", () => {
    const a = vec(1, 0, 0);
    const b = vec(1, 0, 0);
    expect(cosine(a, b)).toBeCloseTo(1, 5);
    const c = vec(0, 1, 0);
    expect(cosine(a, c)).toBeCloseTo(0, 5);
  });
});

describe("search", () => {
  it("returns the closer vector first", () => {
    const query = { text: "quiet mornings", vec: vec(1, 0, 0) };
    const items = [
      { sourceId: "far", n: 0, text: "something else entirely", vec: vec(0.3, 0.95, 0) },
      { sourceId: "near", n: 0, text: "about a quiet walk", vec: vec(0.95, 0.3, 0) },
    ];
    const hits = search(query, items);
    expect(hits[0].sourceId).toBe("near");
  });

  it("keyword bonus lifts an exact-name match above a slightly closer vector", () => {
    const query = { text: "Priya", vec: vec(1, 0, 0) };
    const items = [
      { sourceId: "closer-no-keyword", n: 0, text: "no names here at all", vec: vec(0.99, 0.14, 0) },
      { sourceId: "has-keyword", n: 0, text: "talked to Priya about work", vec: vec(0.95, 0.31, 0) },
    ];
    const hits = search(query, items);
    expect(hits[0].sourceId).toBe("has-keyword");
  });

  it("dedupes to one hit per sourceId, keeping the best chunk", () => {
    const query = { text: "sleep", vec: vec(1, 0, 0) };
    const items = [
      { sourceId: "s1", n: 0, text: "sleep was bad", vec: vec(0.9, 0.44, 0) },
      { sourceId: "s1", n: 1, text: "sleep was great", vec: vec(0.98, 0.2, 0) },
    ];
    const hits = search(query, items);
    expect(hits.length).toBe(1);
    expect(hits[0].n).toBe(1);
  });

  it("drops scores under 0.25", () => {
    const query = { text: "sleep", vec: vec(1, 0, 0) };
    const items = [{ sourceId: "unrelated", n: 0, text: "nothing related", vec: vec(0, 1, 0) }];
    const hits = search(query, items);
    expect(hits.length).toBe(0);
  });
});
