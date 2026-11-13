// Time-of-day helpers (IST). Pure functions: safe on the server and in the browser.

/** Current hour in Asia/Kolkata as a fraction, e.g. 18.5 = 6:30pm. */
export function istHour(d: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    hour: "numeric",
    minute: "numeric",
    hourCycle: "h23",
    timeZone: "Asia/Kolkata",
  }).formatToParts(d);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return (get("hour") % 24) + get("minute") / 60;
}

export function greetingFor(hour: number): string {
  if (hour < 5) return "It's late. Be gentle with yourself tonight.";
  if (hour < 12) return "Good morning! The town is just waking up.";
  if (hour < 17) return "Good afternoon. Welcome back to Terabithia.";
  if (hour < 21) return "Good evening. The lanterns are on.";
  return "The stars are out. Nice of you to stop by.";
}

export type Counts = { anchors: number; homework: number };

export function countsLine({ anchors, homework }: Counts, selfGuided: boolean): string {
  return `${anchors} ${anchors === 1 ? "anchor" : "anchors"} at the harbour · ${homework} ${
    selfGuided ? "practice" : "homework"
  } open.`;
}

/** Outdoor tint for the hour, or null for plain daylight. `lamps` = street lamps are glowing. */
export function tintFor(hour: number): { rgb: [number, number, number]; alpha: number; lamps: boolean } | null {
  if (hour >= 5 && hour < 6.5) return { rgb: [255, 170, 140], alpha: 0.12, lamps: false }; // dawn
  if (hour >= 6.5 && hour < 17) return null; // day
  if (hour >= 17 && hour < 18.5) return { rgb: [255, 140, 60], alpha: 0.16, lamps: false }; // golden hour
  if (hour >= 18.5 && hour < 20) return { rgb: [70, 50, 130], alpha: 0.32, lamps: true }; // dusk
  return { rgb: [16, 24, 72], alpha: 0.5, lamps: true }; // night
}
