// Server side: who's signed in and their lock (public material only).

import { createClient } from "@/lib/supabase/server";
import { fetchVault, type VaultRow } from "./row";

export type { VaultRow } from "./row";

/** The signed-in user's id and live vault (null if they haven't set up the lock yet). */
export async function getVault(): Promise<{ userId: string | null; vault: VaultRow | null }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { userId: null, vault: null };
  return { userId: user.id, vault: await fetchVault(supabase) };
}
