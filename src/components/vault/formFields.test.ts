import { describe, expect, it } from "vitest";
import { isRedirect, same } from "./formFields";

describe("form fields", () => {
  it("same compares every field and the set of fields", () => {
    expect(same({ "a#0": "x", "b#0": true }, { "b#0": true, "a#0": "x" })).toBe(true);
    expect(same({ "a#0": "x" }, { "a#0": "y" })).toBe(false);
    expect(same({ "a#0": "x" }, { "a#0": "x", "b#0": false })).toBe(false);
  });
  it("isRedirect spots Next's redirect signal only", () => {
    expect(isRedirect({ digest: "NEXT_REDIRECT;push;/house/1;307;" })).toBe(true);
    expect(isRedirect(new Error("NEXT_REDIRECT"))).toBe(false);
    expect(isRedirect(null)).toBe(false);
  });
});
