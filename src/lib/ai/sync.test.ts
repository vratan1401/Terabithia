import { describe, expect, it } from "vitest";
import { planSync } from "./sync";

describe("planSync", () => {
  it("a new source (not stored) is embedded", () => {
    const plan = planSync([{ id: "a", updatedAt: "2026-01-01" }], []);
    expect(plan.embed).toEqual(["a"]);
    expect(plan.drop).toEqual([]);
  });

  it("a changed updatedAt is dropped and re-embedded", () => {
    const plan = planSync(
      [{ id: "a", updatedAt: "2026-01-02" }],
      [{ sourceId: "a", updatedAt: "2026-01-01" }],
    );
    expect(plan.embed).toEqual(["a"]);
    expect(plan.drop).toEqual(["a"]);
  });

  it("a stored source missing from sources (deleted/ineligible) is dropped", () => {
    const plan = planSync([], [{ sourceId: "a", updatedAt: "2026-01-01" }]);
    expect(plan.embed).toEqual([]);
    expect(plan.drop).toEqual(["a"]);
  });

  it("unchanged source is neither embedded nor dropped", () => {
    const plan = planSync(
      [{ id: "a", updatedAt: "2026-01-01" }],
      [{ sourceId: "a", updatedAt: "2026-01-01" }],
    );
    expect(plan.embed).toEqual([]);
    expect(plan.drop).toEqual([]);
  });
});
