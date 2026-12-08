import { describe, expect, it } from "vitest";
import { textToVec, vecToText } from "./vec";

describe("vecToText / textToVec", () => {
  it("round-trips 384 floats exactly", () => {
    const v = new Float32Array(384);
    for (let i = 0; i < v.length; i++) v[i] = Math.sin(i) * 1000;
    const text = vecToText(v);
    const back = textToVec(text);
    expect(back.length).toBe(384);
    expect(Array.from(back)).toEqual(Array.from(v));
  });
});
