// Small write helpers used by Server Actions. Reads stay as plain queries next to the page.

import type { createClient } from "@/lib/supabase/server";
import type { Profile } from "./types";

type Db = Awaited<ReturnType<typeof createClient>>;

/**
 * Soft delete (never hard-delete user content): set `deleted_at` on the rows matching every
 * key/value in `match`, e.g. `{ id }` or `{ id, template: "jotting" }`. RLS scopes it to the user.
 */
export async function softDelete(supabase: Db, table: string, match: Record<string, string>) {
  let q = supabase.from(table).update({ deleted_at: new Date().toISOString() });
  for (const [col, value] of Object.entries(match)) q = q.eq(col, value);
  const { error } = await q;
  if (error) throw error;
}

/** Save some profile columns (creates the row on first save). Upsert only touches the columns sent. */
export async function upsertProfile(supabase: Db, userId: string, patch: Partial<Profile>) {
  const { error } = await supabase.from("profiles").upsert({ user_id: userId, ...patch }, { onConflict: "user_id" });
  if (error) throw error;
}
