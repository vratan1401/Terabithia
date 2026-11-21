// Browser side: the lock as it is in the database right now.

import { createClient } from "@/lib/supabase/client";
import { fetchVault, type VaultRow } from "./row";

/**
 * The lock the page was rendered with can be out of date: the phrase or recovery key may have just
 * changed (a moment ago in this tab, or on another device). Checking a secret against the live lock
 * means the new one works and the old one doesn't. Offline, fall back to the copy we have.
 */
export async function liveVault(fallback: VaultRow): Promise<VaultRow> {
  const live = await fetchVault(createClient()).catch(() => null);
  return live && live.id === fallback.id ? live : fallback;
}
