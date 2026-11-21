// The live vault row, as both the server and the browser read it (public material only).

import type { SupabaseClient } from "@supabase/supabase-js";
import type { VaultRecord } from "./crypto";

export type VaultRow = VaultRecord & { id: string; sealed_at: string | null };

export const VAULT_COLUMNS = "id,version,kdf,wrapped_pass,recovery_salt,wrapped_recovery,key_check,sealed_at";

/** The signed-in user's live vault (RLS scopes it), or null if there isn't one. */
export async function fetchVault(supabase: SupabaseClient): Promise<VaultRow | null> {
  const { data, error } = await supabase.from("vaults").select(VAULT_COLUMNS).is("deleted_at", null).maybeSingle<VaultRow>();
  if (error) throw error;
  return data;
}
