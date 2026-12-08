import { crisis } from "./grounded";
import type { Stored } from "./index-store";

export type Quote = { sourceId: string; date: string; text: string };

export function inPrepWindow(items: Stored[], startDate: string, includeHeavy: boolean): Stored[] {
  return items.filter((i) => i.date >= startDate && (includeHeavy || !i.heavy));
}

// D7: detection runs on each chunk's full text, never on themes' splitSentences (which drops
// sentences under 4 words). The sentence split below only picks what to show; a chunk that
// matches always yields at least one quote, so detection never depends on it.
export function crisisQuotesInWindow(items: Stored[], startDate: string, includeHeavy: boolean): Quote[] {
  return inPrepWindow(items, startDate, includeHeavy)
    .filter((i) => crisis(i.text))
    .flatMap((i) => {
      const sentences = i.text
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter((s) => crisis(s));
      return (sentences.length > 0 ? sentences : [i.text.trim()]).map((text) => ({
        sourceId: i.sourceId,
        date: i.date,
        text,
      }));
    });
}

export function crisisInWindow(items: Stored[], startDate: string, includeHeavy: boolean): boolean {
  return crisisQuotesInWindow(items, startDate, includeHeavy).length > 0;
}
