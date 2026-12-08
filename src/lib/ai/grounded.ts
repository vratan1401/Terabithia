// D7 safety: a note is only ever built from the user's own quotes, and never at all if any
// quote matches a crisis pattern. keepGrounded is the second, independent layer: every sentence
// that reaches the user must carry a citation to a real quote, checked here in code, not trusted
// from the model's output.

import type { Theme } from "./themes";

const CRISIS_PATTERNS = [
  /\bwant(?:ed|s)? to die\b/i,
  /\bwish(?:ed)? i (?:was|were) dead\b/i,
  /\bkill(?:ing)? myself\b/i,
  /\bkill myself\b/i,
  /\bend(?:ing)? it all\b/i,
  /\bend my life\b/i,
  /\bno reason to live\b/i,
  /\bbetter off dead\b/i,
  /\bsuicid(?:e|al)\b/i,
  /\bdon'?t want to (?:be alive|live anymore|exist)\b/i,
  /\bhurt(?:ing)? myself\b/i,
  /\bself[\s-]?harm\b/i,
];

export function crisis(text: string): boolean {
  const normalized = text.replace(/[‘’ʼ]/g, "'").replace(/\s+/g, " ");
  return CRISIS_PATTERNS.some((pattern) => pattern.test(normalized));
}

export function buildPrompt(themeList: Theme[]): { system: string; user: string; quotes: string[] } {
  const quotes = themeList.flatMap((t) => t.quotes.map((q) => q.text));

  const system =
    "Write 2-4 short, warm sentences in second person. Use only the numbered quotes. " +
    "End every sentence with its quote number like [2]. No advice, no diagnosis.";

  const user = quotes.map((q, i) => `[${i + 1}] ${q}`).join("\n");

  return { system, user, quotes };
}

const CITATION = /\[(-?\d+)\][.!?]?\s*$/;

export function keepGrounded(output: string, quoteCount: number): string[] {
  const sentences = output
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  return sentences.filter((sentence) => {
    const match = CITATION.exec(sentence);
    if (!match) return false;
    const k = Number(match[1]);
    return Number.isInteger(k) && k >= 1 && k <= quoteCount;
  });
}
