// Plain (not "use client") so Server Components can call it too.

/**
 * Marks an input whose value is encrypted in the browser before it's sent (use inside <SealedForm>).
 * - "text": trimmed at the edges (titles, short fields)
 * - "raw": kept exactly, except whitespace-only becomes empty (long writing)
 * - "tags": comma list → normalised → each tag encrypted on its own
 * `stored` is the saved ciphertext; SealedForm opens it into the field.
 */
export function seal(kind: "text" | "raw" | "tags" = "text", stored?: string | string[] | null) {
  const attrs: Record<string, string> = { "data-seal": kind };
  if (stored != null && stored !== "" && !(Array.isArray(stored) && stored.length === 0)) {
    attrs["data-sealed-default"] = Array.isArray(stored) ? JSON.stringify(stored) : stored;
  }
  return attrs;
}
