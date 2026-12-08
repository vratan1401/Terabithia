import { describe, expect, it } from "vitest";
import { chunk, eligible, prepWindow, toSources } from "./chunk";

describe("eligible", () => {
  const base = { deleted_at: null, unlock_at: null, sealed: false };

  it("is false when deleted_at is set", () => {
    expect(eligible({ ...base, deleted_at: "2026-01-01T00:00:00Z" }, "2026-01-02")).toBe(false);
  });

  it("is false when unlock_at is after today", () => {
    expect(eligible({ ...base, unlock_at: "2026-02-01" }, "2026-01-02")).toBe(false);
  });

  it("is false when sealed", () => {
    expect(eligible({ ...base, sealed: true }, "2026-01-02")).toBe(false);
  });

  it("is true when unlock_at is on or before today and not sealed", () => {
    expect(eligible({ ...base, unlock_at: "2026-01-02" }, "2026-01-02")).toBe(true);
    expect(eligible({ ...base, unlock_at: "2026-01-01" }, "2026-01-02")).toBe(true);
  });
});

function entryRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "e1",
    user_id: "u1",
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    deleted_at: null,
    chapter_id: null,
    session_id: null,
    type: "journal",
    template: "free",
    title: "cipher-title",
    body: "cipher-body",
    data: {},
    to_whom: null,
    sealed: false,
    unlock_at: null,
    heavy: false,
    tags: [],
    schema_version: 1,
    ...overrides,
  };
}

function sessionRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "s1",
    user_id: "u1",
    created_at: "2026-01-03T00:00:00Z",
    updated_at: "2026-01-03T00:00:00Z",
    deleted_at: null,
    chapter_id: null,
    date: "2026-01-03",
    number: 1,
    format: "online",
    prep_notes: "cipher-prep",
    takeaways: "cipher-takeaways",
    mood_before: null,
    mood_after: null,
    ...overrides,
  };
}

function bringUpRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "b1",
    user_id: "u1",
    created_at: "2026-01-04T00:00:00Z",
    updated_at: "2026-01-04T00:00:00Z",
    deleted_at: null,
    text: "cipher-bringup",
    resolved_in_session_id: null,
    ...overrides,
  };
}

const opens: Record<string, string> = {
  "cipher-title": "My Title",
  "cipher-body": "My body text.",
  "cipher-prep": "Prep notes.",
  "cipher-takeaways": "Takeaway text.",
  "cipher-bringup": "Bring it up.",
  legacy_plain_text: "legacy_plain_text",
  "": "",
};

async function open(v: string | null): Promise<string | null> {
  if (v === null) return null;
  return v in opens ? opens[v] : v;
}

describe("toSources", () => {
  it("joins title and body as 'title\\n\\nbody' for entries", async () => {
    const out = await toSources(
      { entries: [entryRow() as never], sessions: [], bringUp: [] },
      open,
      "2026-01-02",
    );
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({
      kind: "entry",
      id: "e1",
      text: "My Title\n\nMy body text.",
    });
  });

  it("passes legacy plaintext through unchanged", async () => {
    const out = await toSources(
      {
        entries: [entryRow({ title: null, body: "legacy_plain_text" }) as never],
        sessions: [],
        bringUp: [],
      },
      open,
      "2026-01-02",
    );
    expect(out).toHaveLength(1);
    expect(out[0].text).toBe("legacy_plain_text");
  });

  it("drops entries whose opened text is empty or whitespace", async () => {
    const out = await toSources(
      {
        entries: [
          entryRow({ id: "empty1", title: null, body: "" }) as never,
          entryRow({ id: "empty2", title: null, body: "   " }) as never,
        ],
        sessions: [],
        bringUp: [],
      },
      open,
      "2026-01-02",
    );
    expect(out).toHaveLength(0);
  });

  it("drops entries excluded by eligible", async () => {
    const out = await toSources(
      {
        entries: [entryRow({ sealed: true }) as never],
        sessions: [],
        bringUp: [],
      },
      open,
      "2026-01-02",
    );
    expect(out).toHaveLength(0);
  });

  it("includes sessions and bring_up rows", async () => {
    const out = await toSources(
      { entries: [], sessions: [sessionRow() as never], bringUp: [bringUpRow() as never] },
      open,
      "2026-01-05",
    );
    expect(out).toHaveLength(2);
    expect(out.find((s) => s.kind === "session")).toMatchObject({
      id: "s1",
      text: "Prep notes.\n\nTakeaway text.",
    });
    expect(out.find((s) => s.kind === "bring_up")).toMatchObject({
      id: "b1",
      text: "Bring it up.",
    });
  });

  it("joins prep_notes and takeaways for sessions, skipping an empty side", async () => {
    const out = await toSources(
      {
        entries: [],
        sessions: [
          sessionRow({ id: "s-no-prep", prep_notes: null }) as never,
          sessionRow({ id: "s-no-takeaways", takeaways: null }) as never,
        ],
        bringUp: [],
      },
      open,
      "2026-01-05",
    );
    expect(out.find((s) => s.id === "s-no-prep")).toMatchObject({ text: "Takeaway text." });
    expect(out.find((s) => s.id === "s-no-takeaways")).toMatchObject({ text: "Prep notes." });
  });

  it("drops deleted sessions and bring_up rows", async () => {
    const out = await toSources(
      {
        entries: [],
        sessions: [sessionRow({ deleted_at: "2026-01-04T00:00:00Z" }) as never],
        bringUp: [bringUpRow({ deleted_at: "2026-01-04T00:00:00Z" }) as never],
      },
      open,
      "2026-01-05",
    );
    expect(out).toHaveLength(0);
  });
});

describe("prepWindow", () => {
  it("returns the session date in therapist mode", () => {
    expect(prepWindow("2026-01-10", "therapist", "2026-01-20")).toBe("2026-01-10");
  });

  it("returns 14 days back in self mode, ignoring the session date", () => {
    expect(prepWindow("2026-01-10", "self", "2026-01-20")).toBe("2026-01-06");
  });

  it("returns 14 days back in therapist mode with no session", () => {
    expect(prepWindow(null, "therapist", "2026-01-20")).toBe("2026-01-06");
  });

  it("ignores a future session date in therapist mode", () => {
    expect(prepWindow("2026-01-25", "therapist", "2026-01-20")).toBe("2026-01-06");
  });
});

describe("chunk", () => {
  const baseSource = {
    kind: "entry" as const,
    id: "src1",
    updatedAt: "2026-01-01T00:00:00Z",
    date: "2026-01-01",
    heavy: false,
  };

  it("splits on blank lines and merges paragraphs up to maxChars", () => {
    const paragraphs = ["First paragraph.", "Second paragraph.", "Third paragraph."];
    const text = paragraphs.join("\n\n");
    const chunks = chunk({ ...baseSource, text }, 40);
    expect(chunks.map((c) => c.n)).toEqual(chunks.map((_, i) => i));
    for (const c of chunks) {
      expect(c.sourceId).toBe("src1");
      expect(c.text.length).toBeLessThanOrEqual(40);
    }
    expect(chunks.map((c) => c.text).join("\n\n")).toContain("First paragraph.");
  });

  it("hard-splits a single long paragraph at sentence ends into 3 chunks", () => {
    const sentence = "This is one sentence that is fifty characters. ";
    expect(sentence.length).toBe(47);
    const text = sentence.repeat(30).trim();
    expect(text.length).toBeGreaterThan(1400);
    expect(text.length).toBeLessThan(1600);

    const chunks = chunk({ ...baseSource, text }, 600);
    expect(chunks).toHaveLength(3);
    expect(chunks.map((c) => c.n)).toEqual([0, 1, 2]);
    for (const c of chunks) {
      expect(c.sourceId).toBe("src1");
      expect(c.text.length).toBeLessThanOrEqual(600);
      expect(c.text.trim().endsWith(".")).toBe(true);
    }
    expect(chunks.map((c) => c.text).join(" ").replace(/\s+/g, " ")).toContain(
      "This is one sentence",
    );
  });

  it("never drops text from a long paragraph, even without a final period or a space after one", () => {
    const filler = "Sleep has been rough and work is heavy. ".repeat(18);
    const cases = [
      filler + "Suicidal again",
      filler + "I want to die.I mean it. Sleep is bad.",
      filler + "Weighed 3.5 kg less, want to die... honestly",
      "...!? " + filler,
    ];
    const squash = (s: string) => s.replace(/\s+/g, "");
    for (const text of cases) {
      const chunks = chunk({ ...baseSource, text }, 600);
      expect(chunks.length).toBeGreaterThan(1);
      expect(squash(chunks.map((c) => c.text).join(""))).toBe(squash(text));
    }
  });

  it("numbers chunks n = 0..k and defaults maxChars to 600", () => {
    const text = "Short paragraph.";
    const chunks = chunk({ ...baseSource, text });
    expect(chunks).toHaveLength(1);
    expect(chunks[0].n).toBe(0);
    expect(chunks[0].text).toBe("Short paragraph.");
  });
});
