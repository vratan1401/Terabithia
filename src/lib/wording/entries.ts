// Names for the kinds of page in the house, per guide mode.

import type { EntryType, GuideMode } from "@/lib/types";

export const TYPE_LABELS: Record<EntryType, string> = {
  journal: "📓 Journal",
  letter: "✉️ Letter",
  reflection: "🪞 Reflection",
  homework: "📝 Homework",
  capsule: "⏳ Time capsule",
};

/** Entry kind labels for the user's guide mode (self-guided says "Practice"). */
export function typeLabels(mode: GuideMode): Record<EntryType, string> {
  return mode === "self" ? { ...TYPE_LABELS, homework: "🌱 Practice" } : TYPE_LABELS;
}
