// Pins the current copy and menu so moving it around can't change a word.

import { describe, expect, it } from "vitest";
import { countsLine } from "@/lib/wording";
import { greetingFor, istHour, tintFor } from "./clock";
import { menuEntries } from "./menu";
import { WELCOME, welcomeBackLines } from "./welcome";

describe("clock", () => {
  it("reads the hour in IST", () => {
    expect(istHour(new Date("2026-11-21T00:00:00Z"))).toBe(5.5);
    expect(istHour(new Date("2026-11-21T18:45:00Z"))).toBe(0.25);
  });
  it("greets by the hour", () => {
    expect([4.9, 5, 11.9, 12, 16.9, 17, 20.9, 21].map(greetingFor)).toMatchSnapshot();
  });
  it("tints by the hour", () => {
    expect([0, 5, 6.5, 12, 17, 18.5, 20, 23].map((h) => tintFor(h))).toMatchSnapshot();
  });
  it("counts in both modes", () => {
    expect(countsLine({ anchors: 1, homework: 2 }, false)).toBe("1 anchor at the harbour · 2 homework open.");
    expect(countsLine({ anchors: 0, homework: 1 }, true)).toBe("0 anchors at the harbour · 1 practice open.");
  });
});

describe("menu", () => {
  it("is the same in every mode and theme", () => {
    expect({
      therapistDay: menuEntries(false),
      selfNight: menuEntries(true, true),
    }).toMatchSnapshot();
  });
});

describe("welcome walk", () => {
  it("says the same things", () => {
    const stops = WELCOME.stops.map((s) => ({ ...s, lines: { therapist: s.lines(false), self: s.lines(true) } }));
    expect({ ...WELCOME, stops }).toMatchSnapshot();
  });
  it("welcome back reads the gap", () => {
    expect([14, 20, 59, 60].map(welcomeBackLines)).toMatchSnapshot();
  });
});
