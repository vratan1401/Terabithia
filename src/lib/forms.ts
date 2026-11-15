// Small helpers for reading FormData in Server Actions.

import { isStorable, sealedMax } from "./vault/fields";
import { normalizeTags } from "./tags";

/** Trimmed string or throw if empty. */
export function req(fd: FormData, key: string, max = 20_000): string {
  const v = String(fd.get(key) ?? "").trim();
  if (!v) throw new Error(`${key} is required`);
  return v.slice(0, max);
}

/** Trimmed string, or null when empty/missing. */
export function opt(fd: FormData, key: string, max = 100_000): string | null {
  const v = String(fd.get(key) ?? "").trim();
  return v ? v.slice(0, max) : null;
}

/** Raw (untrimmed at the edges only) long text; empty string allowed. */
export function text(fd: FormData, key: string, max = 200_000): string {
  return String(fd.get(key) ?? "").replace(/^\s+$/, "").slice(0, max);
}

export function bool(fd: FormData, key: string): boolean {
  const v = fd.get(key);
  return v === "on" || v === "true" || v === "1";
}

/** YYYY-MM-DD or null. */
export function date(fd: FormData, key: string): string | null {
  const v = String(fd.get(key) ?? "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}

/** Integer within [min, max], or null. */
export function int(fd: FormData, key: string, min: number, max: number): number | null {
  const raw = String(fd.get(key) ?? "").trim();
  if (!raw) return null;
  const n = Number(raw);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

/** "a, b ,c" → ["a","b","c"] (lowercased, deduped). */
export function tags(fd: FormData, key = "tags"): string[] {
  return normalizeTags(String(fd.get(key) ?? ""));
}

/** Pick one of the allowed values or fall back. */
export function oneOf<T extends string>(fd: FormData, key: string, allowed: readonly T[], fallback: T): T {
  const v = String(fd.get(key) ?? "") as T;
  return allowed.includes(v) ? v : fallback;
}

// Encrypted fields (docs/ENCRYPTION.md). The browser encrypts before sending; the server only
// checks that what arrives is ciphertext of a sensible size, never plaintext.

function sealedValue(fd: FormData, key: string, maxChars: number): string {
  const v = String(fd.get(key) ?? "");
  if (v === "") return "";
  if (!isStorable(v) || v.length > sealedMax(maxChars)) throw new Error(`${key} must arrive encrypted`);
  return v;
}

/** Encrypted, required (non-empty). */
export function sealedReq(fd: FormData, key: string, maxChars = 20_000): string {
  const v = sealedValue(fd, key, maxChars);
  if (!v) throw new Error(`${key} is required`);
  return v;
}

/** Encrypted, or null when empty. */
export function sealedOpt(fd: FormData, key: string, maxChars = 100_000): string | null {
  return sealedValue(fd, key, maxChars) || null;
}

/** Encrypted long text; empty string allowed. */
export function sealedText(fd: FormData, key: string, maxChars = 200_000): string {
  return sealedValue(fd, key, maxChars);
}

/** Encrypted tags: each element its own ciphertext (normalised in the browser first). */
export function sealedTags(fd: FormData, key = "tags"): string[] {
  const all = fd.getAll(key).map(String).filter(Boolean);
  if (all.length > 20) throw new Error("Too many tags");
  for (const t of all) if (!isStorable(t) || t.length > sealedMax(40)) throw new Error("tags must arrive encrypted");
  return all;
}
