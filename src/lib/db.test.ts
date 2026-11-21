import { describe, expect, it } from "vitest";
import { softDelete, upsertProfile } from "./db";
import { isGender, isGuideMode, isSpecies } from "./profileChoices";

/** Records the query a helper builds. */
function fakeDb(error: unknown = null) {
  const calls: unknown[][] = [];
  const q = {
    update(v: unknown) {
      calls.push(["update", v]);
      return q;
    },
    upsert(v: unknown, o: unknown) {
      calls.push(["upsert", v, o]);
      return q;
    },
    eq(c: string, v: unknown) {
      calls.push(["eq", c, v]);
      return q;
    },
    then(res: (r: { error: unknown }) => void) {
      res({ error });
    },
  };
  return { db: { from: (t: string) => (calls.push(["from", t]), q) } as never, calls };
}

describe("softDelete", () => {
  it("sets deleted_at on the matching rows only", async () => {
    const { db, calls } = fakeDb();
    await softDelete(db, "entries", { id: "e1", template: "jotting" });
    expect(calls[0]).toEqual(["from", "entries"]);
    expect(calls[1][0]).toBe("update");
    expect(Object.keys(calls[1][1] as object)).toEqual(["deleted_at"]);
    expect(calls.slice(2)).toEqual([
      ["eq", "id", "e1"],
      ["eq", "template", "jotting"],
    ]);
  });
  it("throws the database error", async () => {
    const { db } = fakeDb(new Error("nope"));
    await expect(softDelete(db, "anchors", { id: "a" })).rejects.toThrow("nope");
  });
});

describe("upsertProfile", () => {
  it("upserts only the columns sent, keyed on user_id", async () => {
    const { db, calls } = fakeDb();
    await upsertProfile(db, "u1", { plain_mode: true });
    expect(calls).toEqual([
      ["from", "profiles"],
      ["upsert", { user_id: "u1", plain_mode: true }, { onConflict: "user_id" }],
    ]);
  });
});

describe("profile choices", () => {
  it("accept only known values", () => {
    expect(["therapist", "self", "other"].map(isGuideMode)).toEqual([true, true, false]);
    expect(["girl", "boy", "", null].map(isGender)).toEqual([true, true, false, false]);
    expect(["cat", "dog", "fish"].map(isSpecies)).toEqual([true, true, false]);
  });
});
