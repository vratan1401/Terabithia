// Server side: who's signed in and their lock (public material only).

import { createClient, getAuthUser } from "@/lib/supabase/server";
import { fetchVault, type VaultRow } from "./row";

export type { VaultRow } from "./row";

/** The signed-in user's id, guest status, and live vault (null if they haven't set up the lock yet). */
export async function getVault(): Promise<{ userId: string | null; vault: VaultRow | null; isGuest: boolean }> {
  const [supabase, user] = await Promise.all([createClient(), getAuthUser()]);
  if (!user) return { userId: null, vault: null, isGuest: false };
  return { userId: user.id, vault: await fetchVault(supabase), isGuest: user.is_anonymous };
}
