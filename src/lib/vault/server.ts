import { createClient } from "@/lib/supabase/server";
import type { VaultRecord } from "./crypto";

/** The live vault row as the browser needs it (public material only). */
export type VaultRow = VaultRecord & { id: string; sealed_at: string | null };

export const VAULT_COLUMNS = "id,version,kdf,wrapped_pass,recovery_salt,wrapped_recovery,key_check,sealed_at";

/** The signed-in user's id and live vault (null if they haven't set up the lock yet). */
export async function getVault(): Promise<{ userId: string | null; vault: VaultRow | null }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { userId: null, vault: null };
  const { data, error } = await supabase
    .from("vaults")
    .select(VAULT_COLUMNS)
    .is("deleted_at", null)
    .maybeSingle<VaultRow>();
  if (error) throw error;
  return { userId: user.id, vault: data };
}
