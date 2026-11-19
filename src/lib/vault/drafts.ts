"use client";

// Unsaved writing, kept in this browser so closing a tab doesn't lose it.
// Stored in localStorage, encrypted with the lock (a draft is only readable after unlocking),
// one per form, per user. Deleted after a successful save, on "Discard", after 30 days and on "Start over".

import { openValue, sealValue, unlockedUserId } from "./store";

export type DraftFields = Record<string, string | boolean>;
export type Draft = { at: number; base: string; fields: DraftFields };

const PREFIX = "tb-draft:v1:";
const MAX_AGE = 30 * 24 * 60 * 60 * 1000;

const keyFor = (userId: string, id: string) => `${PREFIX}${userId}:${id}`;

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null; // blocked (private mode, settings)
  }
}

/** Save (encrypted). Returns false if it couldn't be stored. */
export async function saveDraft(id: string, fields: DraftFields, base: string): Promise<boolean> {
  const userId = unlockedUserId();
  const ls = storage();
  if (!userId || !ls) return false;
  try {
    const data = await sealValue(JSON.stringify(fields));
    ls.setItem(keyFor(userId, id), JSON.stringify({ at: Date.now(), base, data }));
    return true;
  } catch {
    return false; // full or blocked: the beforeunload warning still protects the text
  }
}

export async function loadDraft(id: string): Promise<Draft | null> {
  const userId = unlockedUserId();
  const ls = storage();
  if (!userId || !ls) return null;
  const k = keyFor(userId, id);
  try {
    const raw = ls.getItem(k);
    if (!raw) return null;
    const { at, base, data } = JSON.parse(raw) as { at: number; base: string; data: string };
    if (typeof at !== "number" || Date.now() - at > MAX_AGE) {
      ls.removeItem(k);
      return null;
    }
    const plain = await openValue(data);
    return { at, base: String(base ?? ""), fields: JSON.parse(plain ?? "{}") as DraftFields };
  } catch {
    // Unreadable (made with a lock that's since been replaced, or damaged): nothing to recover.
    try {
      ls.removeItem(k);
    } catch {}
    return null;
  }
}

export function clearDraft(id: string) {
  const userId = unlockedUserId();
  const ls = storage();
  if (!userId || !ls) return;
  try {
    ls.removeItem(keyFor(userId, id));
  } catch {}
}

/** Every draft for this user (used by "Start over": the old lock can't open them anyway). */
export function clearAllDrafts(userId: string) {
  const ls = storage();
  if (!ls) return;
  try {
    const mine = `${PREFIX}${userId}:`;
    for (const k of Object.keys(ls)) if (k.startsWith(mine)) ls.removeItem(k);
  } catch {}
}
