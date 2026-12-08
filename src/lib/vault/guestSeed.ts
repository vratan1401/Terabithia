// Sample data for anonymous guest/trial sessions.
// Encrypted in the browser before reaching the server so the E2EE invariant holds everywhere.

import { normalizeTags } from "@/lib/tags";
import type { AnchorResult } from "@/lib/types";

export type GuestSeedPayload = {
  chapter: { title: string; notes: string };
  session: { prep_notes: string; takeaways: string; format: "online" | "in_person"; mood_before: number; mood_after: number };
  entries: Array<{
    type: "journal" | "letter";
    template: "freeform" | "jotting";
    title: string;
    to_whom: string | null;
    body: string;
    tags: string[];
  }>;
  homework: { title: string; instructions: string; status: "doing"; discuss_next_session: boolean };
  bringUp: { text: string };
  anchors: Array<{
    emoji: string;
    name: string;
    why: string;
    cadence: "daily" | "as_needed";
    logs: Array<{ daysAgo: number; result: AnchorResult; note: string | null }>;
  }>;
};

const SAMPLE = {
  chapter: {
    title: "Chapter 1: Finding my footing",
    notes: "A sample chapter so you can explore how Terabithia keeps chapters and jottings together.",
  },
  session: {
    format: "online" as const,
    mood_before: 2,
    mood_after: 4,
    prep_notes: "Feeling stretched thin this week; want to talk about slowing down without feeling guilty.",
    takeaways: "Noticing the urge to rush is already half the work. Keep one small anchor even on heavy days.",
  },
  entries: [
    {
      type: "letter" as const,
      template: "freeform" as const,
      title: "A note for a quieter evening",
      to_whom: "Future me",
      tags: ["sample", "kindness"],
      body:
        "You don't have to figure out the whole month tonight.\n\n" +
        "This is a sample unsent letter in My House. Everything you write here is encrypted in your browser before it ever reaches the database.",
    },
    {
      type: "journal" as const,
      template: "freeform" as const,
      title: "Twenty minutes outside without my phone",
      tags: ["sample", "grounding"],
      body:
        "Walked around the block after rain. Noticed how much quieter my shoulders felt once I stopped checking the clock.\n\n" +
        "Feel free to edit this page, write a new one, or export everything as Markdown + JSON from the Archive.",
    },
    {
      type: "journal" as const,
      template: "jotting" as const,
      title: "What matters in this chapter",
      tags: [],
      body: "Learning to treat \"not today\" as a valid, neutral answer instead of a failure.",
    },
    {
      type: "journal" as const,
      template: "freeform" as const,
      title: "The party where I felt left out",
      tags: ["sample", "belonging"],
      body:
        "Everyone seemed to already know each other. I found a corner near the snacks and stayed there most of the night.\n\n" +
        "Nobody was unkind, exactly. I just couldn't find a way in. Left not long after the cake.",
    },
    {
      type: "journal" as const,
      template: "freeform" as const,
      title: "Another night of watching the ceiling",
      tags: ["sample", "sleep"],
      body:
        "Lay down at eleven, still awake past one. Mind kept circling back to a reply I never sent.\n\n" +
        "Gave up and read for a while instead of fighting it.",
    },
    {
      type: "journal" as const,
      template: "jotting" as const,
      title: "Slept through the night for once",
      tags: ["sample", "sleep"],
      body: "No idea what I did differently. Woke up before the alarm and actually felt it.",
    },
    {
      type: "journal" as const,
      template: "freeform" as const,
      title: "The meeting that ran long",
      tags: ["sample", "work"],
      body:
        "Said yes to one more thing I didn't have room for. Noticed the familiar tightness in my chest afterward.\n\n" +
        "Writing it down instead of just carrying it around for the rest of the day.",
    },
  ],
  homework: {
    title: "Write a short note to yourself for a heavy day",
    instructions: "Keep it gentle and concrete — three sentences is plenty.",
    status: "doing" as const,
    discuss_next_session: true,
  },
  bringUp: {
    text: "Why it feels harder to rest when nothing is technically urgent",
  },
  anchors: [
    {
      emoji: "📖",
      name: "Read ten pages",
      why: "Gives the evening a soft landing instead of scrolling.",
      cadence: "daily" as const,
      logs: [
        { daysAgo: 0, result: "done" as const, note: null },
        { daysAgo: 1, result: "partly" as const, note: "Read four pages before sleep." },
        { daysAgo: 2, result: "not_today" as const, note: null },
      ],
    },
    {
      emoji: "🌿",
      name: "Step outside in daylight",
      why: "Ten minutes of fresh air resets the whole afternoon.",
      cadence: "daily" as const,
      logs: [
        { daysAgo: 1, result: "done" as const, note: null },
        { daysAgo: 2, result: "done" as const, note: null },
      ],
    },
    {
      emoji: "🍵",
      name: "Make a warm drink slowly",
      why: "A small pause when everything feels hurried.",
      cadence: "as_needed" as const,
      logs: [{ daysAgo: 2, result: "done" as const, note: null }],
    },
  ],
};

/** Build and encrypt the starter sample world in the browser. */
export async function buildGuestSeed(seal: (plain: string) => Promise<string>): Promise<GuestSeedPayload> {
  const sealTags = (raw: string[]) => Promise.all(normalizeTags(raw.join(",")).map(seal));

  const [chapterTitle, chapterNotes, prepNotes, takeaways, entries, hwTitle, hwInstr, bringUpText, anchors] =
    await Promise.all([
      seal(SAMPLE.chapter.title),
      seal(SAMPLE.chapter.notes),
      seal(SAMPLE.session.prep_notes),
      seal(SAMPLE.session.takeaways),
      Promise.all(
        SAMPLE.entries.map(async (e) => ({
          type: e.type,
          template: e.template,
          title: await seal(e.title),
          to_whom: e.type === "letter" ? await seal(e.to_whom ?? "") : null,
          body: await seal(e.body),
          tags: await sealTags(e.tags),
        })),
      ),
      seal(SAMPLE.homework.title),
      seal(SAMPLE.homework.instructions),
      seal(SAMPLE.bringUp.text),
      Promise.all(
        SAMPLE.anchors.map(async (a) => ({
          emoji: a.emoji,
          name: await seal(a.name),
          why: await seal(a.why),
          cadence: a.cadence,
          logs: await Promise.all(
            a.logs.map(async (l) => ({
              daysAgo: l.daysAgo,
              result: l.result,
              note: l.note ? await seal(l.note) : null,
            })),
          ),
        })),
      ),
    ]);

  return {
    chapter: { title: chapterTitle, notes: chapterNotes },
    session: {
      prep_notes: prepNotes,
      takeaways,
      format: SAMPLE.session.format,
      mood_before: SAMPLE.session.mood_before,
      mood_after: SAMPLE.session.mood_after,
    },
    entries,
    homework: {
      title: hwTitle,
      instructions: hwInstr,
      status: SAMPLE.homework.status,
      discuss_next_session: SAMPLE.homework.discuss_next_session,
    },
    bringUp: { text: bringUpText },
    anchors,
  };
}
