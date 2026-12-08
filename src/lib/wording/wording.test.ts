// Pins the mode-dependent copy so moving it around can't change a word.

import { describe, expect, it } from "vitest";
import { words } from ".";

const flat = (o: object) =>
  Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === "function" ? v("12 Nov 2026", 3) : v]));

describe("words", () => {
  it("with a therapist", () => {
    const w = words("therapist");
    expect({ lab: flat(w.lab), entryTypes: w.entryTypes, shaman: flat(w.shaman) }).toMatchSnapshot();
  });
  it("self-guided never mentions a therapist", () => {
    const w = words("self");
    const all = JSON.stringify([
      ...Object.values(flat(w.lab)),
      ...Object.values(w.entryTypes),
      ...Object.values(flat(w.shaman)),
    ]);
    expect(all).not.toMatch(/therap|session/i);
    expect({ lab: flat(w.lab), entryTypes: w.entryTypes, shaman: flat(w.shaman) }).toMatchSnapshot();
  });
});
