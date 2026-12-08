import { crisis } from "./grounded";
import type { Stored } from "./index-store";

export type Quote = { sourceId: string; date: string; text: string };

export function inPrepWindow(items: Stored[], startDate: string, includeHeavy: boolean): Stored[] {
  return items.filter((i) => i.date >= startDate && (includeHeavy || !i.heavy));
}

// D7: detection runs on each source's chunks rejoined in order (as chunk() merged them), so a
// phrase chunk() split across a boundary ("want to" | "die.") is still caught. It never uses
// themes' splitSentences (which drops sentences under 4 words). The sentence split below only
// picks what to show; a matching source always yields at least one quote.
export function crisisQuotesInWindow(items: Stored[], startDate: string, includeHeavy: boolean): Quote[] {
  const bySource = new Map<string, Stored[]>();
  for (const i of inPrepWindow(items, startDate, includeHeavy)) {
    bySource.set(i.sourceId, [...(bySource.get(i.sourceId) ?? []), i]);
  }
  return [...bySource.values()].flatMap((chunks) => {
    const text = [...chunks].sort((a, b) => a.n - b.n).map((c) => c.text).join("\n\n");
    if (!crisis(text)) return [];
    const sentences = text
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => crisis(s));
    return (sentences.length > 0 ? sentences : [text.trim()]).map((quote) => ({
      sourceId: chunks[0].sourceId,
      date: chunks[0].date,
      text: quote,
    }));
  });
}

export function crisisInWindow(items: Stored[], startDate: string, includeHeavy: boolean): boolean {
  return crisisQuotesInWindow(items, startDate, includeHeavy).length > 0;
}
