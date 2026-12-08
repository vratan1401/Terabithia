// Everything that reads differently with a therapist and without one (self-guided), in one place.
// In self-guided mode the app never mentions a therapist or implies one is missing. Same data either way.
//
// Also mode-aware, kept next to what they describe: place names (src/lib/places.ts, `self`),
// Pip's tour lines (src/components/game/engine/welcome.ts) and the plain-mode welcome card (PlainHome.tsx).

import type { GuideMode } from "@/lib/types";
import { typeLabels } from "./entries";
import { labWords } from "./lab";
import { shamanWords } from "./shaman";

export { TYPE_LABELS, typeLabels } from "./entries";
export { labWords, type LabWords } from "./lab";
export { shamanWords, type ShamanWords } from "./shaman";
export { countsLine, type Counts } from "./world";

/** All the mode-dependent words for one guide mode. */
export function words(mode: GuideMode) {
  return { lab: labWords(mode), entryTypes: typeLabels(mode), shaman: shamanWords(mode) };
}
