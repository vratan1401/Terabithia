// Lab copy for both guide modes (see ./index.ts). In self-guided mode the app never mentions a
// therapist or implies one is missing: sessions are optional "reflection
// check-ins", homework is "practice", bring-up is "things to think about".
// Same tables either way; only the words change.

import type { GuideMode } from "@/lib/types";

const THERAPIST = {
  subtitle: "Sessions, homework, and things to bring up next time.",
  newSession: "＋ New session",
  newSessionTitle: "New session",
  newSessionEmoji: "🗓️",

  bringTitle: "💬 Bring to next session",
  bringPlaceholder: "Something on your mind for next time…",
  bringEmpty: "Nothing waiting. Add things as they come up during the week.",
  bringOnSession: "💬 Things you wanted to bring up",
  resolve: "Talked about ✓",
  resolveHint: (date: string) => `Mark as talked about in the session on ${date}`,

  hwTitle: "📝 Homework",
  hwWord: "homework",
  hwEmoji: "📝",
  hwNoneOpen: "No open homework. Breathing room. 🌿",
  hwAdd: "＋ Add homework",
  hwAddButton: "Add homework",
  hwFromSessionTitle: "📝 Homework from this session",
  hwAddFromSession: "＋ Add homework from this session",
  hwQuestion: "What's the homework?",
  hwOpenWriting: "📖 Open the writing for this homework",
  hwRemove: "Remove homework",
  hwRemoveConfirm: "Remove this homework? Any writing stays in My House.",
  hwSessionField: "From session",
  hwNoSession: "Not tied to a session",
  hwDiscuss: "Talk about this next session",
  hwDiscussTag: "bring up",

  sessionsTitle: "🗓️ Sessions",
  sessionsEmpty: "No sessions logged yet. Add one before or after your next appointment.",
  sessionsOlder: "Show older sessions",
  session: "Session",
  sessionEmoji: "🗓️",
  sessionSaved: "Session notes saved. 🌱",
  sessionSave: "Save notes",
  sessionCreate: "Save session",
  sessionRemove: "Remove this session",
  sessionRemoveConfirm: "Remove this session from the lab? It stays in your backups.",
  before: "Before: what do I want to talk about?",
  after: "After: what stayed with me?",
  showFormat: true,
  prepPrefix: "Prep",
};

export type LabWords = typeof THERAPIST;

const SELF: LabWords = {
  subtitle: "Reflection check-ins, practice, and things to think about.",
  newSession: "＋ New check-in",
  newSessionTitle: "New check-in",
  newSessionEmoji: "🪞",

  bringTitle: "💭 Things to think about",
  bringPlaceholder: "Something you'd like to sit with…",
  bringEmpty: "Nothing waiting. Jot things down whenever they come up.",
  bringOnSession: "💭 Things you wanted to think about",
  resolve: "Thought it through ✓",
  resolveHint: (date: string) => `Mark as thought through in the check-in on ${date}`,

  hwTitle: "🌱 Practice",
  hwWord: "practice",
  hwEmoji: "🌱",
  hwNoneOpen: "No open practice. Breathing room. 🌿",
  hwAdd: "＋ Add practice",
  hwAddButton: "Add practice",
  hwFromSessionTitle: "🌱 Practice from this check-in",
  hwAddFromSession: "＋ Add practice from this check-in",
  hwQuestion: "What would you like to practise?",
  hwOpenWriting: "📖 Open the writing for this practice",
  hwRemove: "Remove practice",
  hwRemoveConfirm: "Remove this practice? Any writing stays in My House.",
  hwSessionField: "From check-in",
  hwNoSession: "Not tied to a check-in",
  hwDiscuss: "Come back to this in a check-in",
  hwDiscussTag: "think about",

  sessionsTitle: "🪞 Reflection check-ins",
  sessionsEmpty: "No check-ins yet. Whenever you'd like to pause and reflect, start one here.",
  sessionsOlder: "Show older check-ins",
  session: "Check-in",
  sessionEmoji: "🪞",
  sessionSaved: "Check-in saved. 🌱",
  sessionSave: "Save check-in",
  sessionCreate: "Save check-in",
  sessionRemove: "Remove this check-in",
  sessionRemoveConfirm: "Remove this check-in from the lab? It stays in your backups.",
  before: "Before: what's on my mind?",
  after: "After: what stayed with me?",
  showFormat: false,
  prepPrefix: "On my mind",
};

export function labWords(mode: GuideMode): LabWords {
  return mode === "self" ? SELF : THERAPIST;
}
