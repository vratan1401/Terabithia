// Words Pip uses about what's waiting in the world (the game and the plain-mode home).

import { labWords } from "./lab";

export type Counts = { anchors: number; homework: number };

/** "2 anchors at the harbour · 1 homework open." (practice when self-guided). */
export function countsLine({ anchors, homework }: Counts, selfGuided: boolean): string {
  return `${anchors} ${anchors === 1 ? "anchor" : "anchors"} at the harbour · ${homework} ${
    labWords(selfGuided ? "self" : "therapist").hwWord
  } open.`;
}
