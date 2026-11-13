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
