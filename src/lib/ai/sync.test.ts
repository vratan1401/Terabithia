import { describe, expect, it } from "vitest";
import { planSync } from "./sync";

describe("planSync", () => {
  it("a new source (not stored) is embedded", () => {
    const plan = planSync([{ id: "a", updatedAt: "2026-01-01", chunkCount: 2 }], []);
    expect(plan.embed).toEqual(["a"]);
    expect(plan.drop).toEqual([]);
  });

  it("a changed updatedAt is dropped and re-embedded", () => {
    const plan = planSync(
      [{ id: "a", updatedAt: "2026-01-02", chunkCount: 2 }],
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
      [{ id: "a", updatedAt: "2026-01-01", chunkCount: 2 }],
      [{ sourceId: "a", updatedAt: "2026-01-01" }, { sourceId: "a", updatedAt: "2026-01-01" }],
    );
    expect(plan.embed).toEqual([]);
    expect(plan.drop).toEqual([]);
  });

  it("a source left partially indexed by an interrupted sync (updatedAt matches, chunk count doesn't) is re-embedded", () => {
    // Simulates: a source's first chunk got stored before the sync was cancelled/errored, so
    // its updatedAt looks "current" even though only 1 of its 3 chunks ever made it to storage.
    const plan = planSync(
      [{ id: "a", updatedAt: "2026-01-01", chunkCount: 3 }],
      [{ sourceId: "a", updatedAt: "2026-01-01" }],
    );
    expect(plan.embed).toEqual(["a"]);
    expect(plan.drop).toEqual(["a"]);
  });
});
