// Small helpers for reading FormData in Server Actions.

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
  const raw = String(fd.get(key) ?? "");
  const out = raw
    .split(",")
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean)
    .map((t) => t.slice(0, 40));
  return [...new Set(out)].slice(0, 20);
}

/** Pick one of the allowed values or fall back. */
export function oneOf<T extends string>(fd: FormData, key: string, allowed: readonly T[], fallback: T): T {
  const v = String(fd.get(key) ?? "") as T;
  return allowed.includes(v) ? v : fallback;
}
