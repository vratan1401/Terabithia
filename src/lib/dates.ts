// Dates in IST (Asia/Kolkata), where "today" is computed for the user, not in server UTC.

const TZ = "Asia/Kolkata";

/** Today's date in IST as YYYY-MM-DD. */
export function todayIST(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
}

/** YYYY-MM-DD for `days` ago in IST. */
export function daysAgoIST(days: number): string {
  const d = new Date(Date.now() - days * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
}

/** Friendly date, e.g. "13 Nov 2026". Accepts YYYY-MM-DD or ISO timestamps. */
export function prettyDate(value: string): string {
  const d = value.length === 10 ? new Date(value + "T00:00:00+05:30") : new Date(value);
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: TZ,
  }).format(d);
}

/** Whole days from one YYYY-MM-DD to another (b - a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86_400_000);
}

/** Away at least this many days counts as "coming back after a break". */
export const RETURN_AFTER_DAYS = 14;

/** Short day label with weekday, e.g. "Thu 26 Nov". Takes YYYY-MM-DD. */
export function dayLabel(day: string): string {
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: TZ }).format(
    new Date(day + "T00:00:00+05:30"),
  );
}

/** Anchors show (and can be filled in for) this many days, today included. */
export const ANCHOR_WINDOW_DAYS = 14;

/** A real YYYY-MM-DD within the last `windowDays` days (IST), today included, never the future. */
export function isRecentDay(day: string, windowDays: number, today: string = todayIST()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(day + "T00:00:00Z"))) return false;
  // Reject rollovers like 2026-02-31 that Date quietly turns into March.
  if (new Date(day + "T00:00:00Z").toISOString().slice(0, 10) !== day) return false;
  const ago = daysBetween(day, today);
  return ago >= 0 && ago < windowDays;
}
