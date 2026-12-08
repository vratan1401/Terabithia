import type { BringUp, Entry, GuideMode, Session } from "@/lib/types";
import { daysBetween } from "@/lib/dates";

export type Source = {
  kind: "entry" | "session" | "bring_up";
  id: string;
  updatedAt: string;
  date: string;
  heavy: boolean;
  text: string;
};

export type Chunk = { sourceId: string; n: number; text: string };

const PREP_WINDOW_DAYS = 14;

function daysBeforeISO(today: string, days: number): string {
  const d = new Date(Date.parse(today + "T00:00:00Z") - days * 86_400_000);
  return d.toISOString().slice(0, 10);
}

/**
 * Where "what's come up" starts counting from: the last session's date in therapist mode
 * (ignoring a session logged in the future), or 14 days back otherwise.
 */
export function prepWindow(latestSession: string | null, mode: GuideMode, today: string): string {
  const fallback = daysBeforeISO(today, PREP_WINDOW_DAYS);
  if (mode !== "therapist") return fallback;
  if (!latestSession || daysBetween(latestSession, today) < 0) return fallback;
  return latestSession;
}

export function eligible(
  row: Pick<Entry, "deleted_at" | "unlock_at" | "sealed">,
  today: string,
): boolean {
  if (row.deleted_at) return false;
  if (row.unlock_at && row.unlock_at > today) return false;
  if (row.sealed) return false;
  return true;
}

export async function toSources(
  rows: { entries: Entry[]; sessions: Session[]; bringUp: BringUp[] },
  open: (v: string | null) => Promise<string | null>,
  today: string,
): Promise<Source[]> {
  const out: Source[] = [];

  for (const e of rows.entries) {
    if (!eligible(e, today)) continue;
    const title = await open(e.title);
    const body = await open(e.body);
    const text = joinTitleBody(title, body);
    if (!text.trim()) continue;
    out.push({ kind: "entry", id: e.id, updatedAt: e.updated_at, date: e.created_at, heavy: e.heavy, text });
  }

  for (const s of rows.sessions) {
    if (s.deleted_at) continue;
    const prep = await open(s.prep_notes);
    const takeaways = await open(s.takeaways);
    const text = joinTitleBody(prep, takeaways);
    if (!text.trim()) continue;
    out.push({ kind: "session", id: s.id, updatedAt: s.updated_at, date: s.date, heavy: false, text });
  }

  for (const b of rows.bringUp) {
    if (b.deleted_at) continue;
    const text = await open(b.text);
    if (!text || !text.trim()) continue;
    out.push({ kind: "bring_up", id: b.id, updatedAt: b.updated_at, date: b.created_at, heavy: false, text });
  }

  return out;
}

function joinTitleBody(title: string | null, body: string | null): string {
  const hasTitle = Boolean(title && title.trim());
  const hasBody = Boolean(body && body.trim());
  if (hasTitle && hasBody) return `${title}\n\n${body}`;
  if (hasTitle) return title as string;
  if (hasBody) return body as string;
  return "";
}

function splitParagraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

// Lossless: only whitespace after sentence-ending punctuation is removed, so no text (an
// unpunctuated tail, "die.I mean it") can fall out of the index and hide from the D7 check.
function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function chunk(source: Source, maxChars = 600): Chunk[] {
  const paragraphs = splitParagraphs(source.text);

  const units: string[] = [];
  for (const paragraph of paragraphs) {
    if (paragraph.length <= maxChars) {
      units.push(paragraph);
      continue;
    }
    const sentences = splitSentences(paragraph);
    let current = "";
    for (const sentence of sentences) {
      const candidate = current ? `${current} ${sentence}` : sentence;
      if (current && candidate.length > maxChars) {
        units.push(current);
        current = sentence;
      } else {
        current = candidate;
      }
    }
    if (current) units.push(current);
  }

  const merged: string[] = [];
  let current = "";
  for (const unit of units) {
    const candidate = current ? `${current}\n\n${unit}` : unit;
    if (current && candidate.length > maxChars) {
      merged.push(current);
      current = unit;
    } else {
      current = candidate;
    }
  }
  if (current) merged.push(current);

  return merged.map((text, n) => ({ sourceId: source.id, n, text }));
}
