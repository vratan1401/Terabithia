// The single list of encrypted ("sealed") columns. Used by forms, server validation,
// the one-time migration and exports. See docs/ENCRYPTION.md §3.

export const PREFIX = "tb1:";

/** Text columns whose values are stored as `tb1:` ciphertext. */
export const SEALED_COLUMNS = {
  entries: ["title", "body", "to_whom"],
  sessions: ["prep_notes", "takeaways"],
  homework: ["title", "instructions"],
  bring_up: ["text"],
  anchors: ["name", "why", "retired_reason"],
  anchor_logs: ["note"],
  chapters: ["title", "therapist_name", "modality", "notes"],
  checkins: ["note"],
  insights: ["name", "description"],
  sightings: ["note"],
  goals: ["text"],
  tools: ["name", "description", "how_to"],
  safe_card: ["warning_signs", "what_helps", "people_to_contact"],
} as const satisfies Record<string, readonly string[]>;

/** `text[]` columns where every element is its own `tb1:` value. */
export const SEALED_ARRAYS = {
  entries: ["tags"],
  checkins: ["tags"],
} as const satisfies Record<string, readonly string[]>;

export type SealedTable = keyof typeof SEALED_COLUMNS;
export const SEALED_TABLES = Object.keys(SEALED_COLUMNS) as SealedTable[];

export function sealedColumnsOf(table: string): readonly string[] {
  return (SEALED_COLUMNS as Record<string, readonly string[]>)[table] ?? [];
}

export function sealedArraysOf(table: string): readonly string[] {
  return (SEALED_ARRAYS as Record<string, readonly string[]>)[table] ?? [];
}

export function isSealed(v: unknown): v is string {
  return typeof v === "string" && v.startsWith(PREFIX);
}

/** A value is fine to store in a sealed column: null, empty, or well-formed ciphertext. */
export function isStorable(v: unknown): boolean {
  return v === null || v === "" || (typeof v === "string" && /^tb1:[A-Za-z0-9_-]{38,}$/.test(v));
}

/**
 * Longest ciphertext a plaintext of `maxChars` UTF-16 units can produce:
 * ≤3 UTF-8 bytes per unit, + 12-byte IV + 16-byte tag, base64url, + prefix.
 */
export function sealedMax(maxChars: number): number {
  return PREFIX.length + Math.ceil(((3 * maxChars + 28) * 4) / 3) + 4;
}
