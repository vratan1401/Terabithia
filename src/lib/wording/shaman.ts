// Shaman copy for both guide modes (see ./index.ts). In self-guided mode the app never mentions
// a therapist or a session: "since you last checked in" instead of "since your last session".

import type { GuideMode } from "@/lib/types";

const THERAPIST = {
  title: "The Shaman",
  subtitle: "Search what you've written by meaning, and see what's come up since your last session.",
  searchLabel: "Search by meaning",
  searchPlaceholder: "felt left out, couldn't sleep, proud of myself…",
  searchButton: "Search",
  noResults: "No matches yet. Try different words.",
  preparing: "Getting things set up, just this once. This all stays on your device.",
  sinceHeading: (date: string, n: number) =>
    `Since your last session (${date}), ${n} thing${n === 1 ? "" : "s"} came up.`,
  themesEmpty: "Nothing's come up yet. Keep writing and check back.",
  heavyLabel: "Include heavy pages",
  openEntry: "Open in My House",
  openSession: "Open the session",
  openBringUp: "Open in the Lab",
  writeNote: "Write it as a note",
  writeNoteConfirm:
    "This downloads a writing model (about 480 MB) from Hugging Face, once. Your pages never leave this device.",
  writingNote: "Writing…",
  writeNoteFailed: "That didn't work. Your words are still above, just as you wrote them.",
  noteEmpty: "Nothing grounded enough came out of that. Your words are above, as they are.",
  crisisLine: "If any of this feels like too much to carry alone, Tele-MANAS is there: 14416, free, 24x7.",
};

export type ShamanWords = typeof THERAPIST;

const SELF: ShamanWords = {
  title: "The Shaman",
  subtitle: "Search what you've written by meaning, and see what's come up since you last checked in.",
  searchLabel: "Search by meaning",
  searchPlaceholder: "felt left out, couldn't sleep, proud of myself…",
  searchButton: "Search",
  noResults: "No matches yet. Try different words.",
  preparing: "Getting things set up, just this once. This all stays on your device.",
  sinceHeading: (date: string, n: number) => `Since ${date}, ${n} thing${n === 1 ? "" : "s"} came up.`,
  themesEmpty: "Nothing's come up yet. Keep writing and check back.",
  heavyLabel: "Include heavy pages",
  openEntry: "Open in My House",
  openSession: "Open the check-in",
  openBringUp: "Open in the Lab",
  writeNote: "Write it as a note",
  writeNoteConfirm:
    "This downloads a writing model (about 480 MB) from Hugging Face, once. Your pages never leave this device.",
  writingNote: "Writing…",
  writeNoteFailed: "That didn't work. Your words are still above, just as you wrote them.",
  noteEmpty: "Nothing grounded enough came out of that. Your words are above, as they are.",
  crisisLine: "If any of this feels like too much to carry alone, Tele-MANAS is there: 14416, free, 24x7.",
};

export function shamanWords(mode: GuideMode): ShamanWords {
  return mode === "self" ? SELF : THERAPIST;
}
