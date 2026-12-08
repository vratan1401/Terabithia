import { describe, expect, it } from "vitest";
import { buildGuestSeed } from "./guestSeed";
import { isSealed, isStorable } from "./fields";

describe("buildGuestSeed", () => {
  it("encrypts every free-text field and normalises tags", async () => {
    const fakeSeal = async (plain: string) =>
      plain === "" ? "" : `tb1:${Buffer.from(plain, "utf8").toString("base64url").padEnd(40, "A")}`;

    const seed = await buildGuestSeed(fakeSeal);

    expect(isSealed(seed.chapter.title)).toBe(true);
    expect(isStorable(seed.chapter.notes)).toBe(true);
    expect(isSealed(seed.session.prep_notes)).toBe(true);
    expect(isSealed(seed.session.takeaways)).toBe(true);
    expect(seed.entries.length).toBeGreaterThanOrEqual(7);
    expect(seed.entries.some((e) => e.template === "jotting")).toBe(true);

    for (const entry of seed.entries) {
      expect(isSealed(entry.title)).toBe(true);
      expect(isSealed(entry.body)).toBe(true);
      if (entry.type === "letter") expect(isSealed(entry.to_whom)).toBe(true);
      else expect(entry.to_whom).toBeNull();
      for (const tag of entry.tags) expect(isSealed(tag)).toBe(true);
    }

    expect(isSealed(seed.homework.title)).toBe(true);
    expect(isSealed(seed.homework.instructions)).toBe(true);
    expect(isSealed(seed.bringUp.text)).toBe(true);
    expect(seed.anchors.length).toBeGreaterThanOrEqual(2);

    for (const anchor of seed.anchors) {
      expect(isSealed(anchor.name)).toBe(true);
      expect(isSealed(anchor.why)).toBe(true);
      for (const log of anchor.logs) {
        if (log.note !== null) expect(isSealed(log.note)).toBe(true);
      }
    }
  });
});
