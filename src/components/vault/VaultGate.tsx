"use client";

import { useEffect, useState, type ReactNode } from "react";
import { FarmOverlay } from "@/components/SaveButton";
import { checkContentKey } from "@/lib/vault/crypto";
import type { VaultRow } from "@/lib/vault/row";
import { rememberedKey, setUnlocked, useUnlocked } from "@/lib/vault/store";
import { GuestSetup } from "./gate/GuestSetup";
import { LockSetup } from "./gate/LockSetup";
import { LockUnlock } from "./gate/LockUnlock";
import { SealExisting } from "./gate/SealExisting";

export type GateVault = VaultRow;

/**
 * Nothing written can be seen until this tab holds the key. Wraps every signed-in page.
 * no lock yet → set one up (auto for guests) · locked → unlock · first unlock → seal older pages · then the app.
 */
export function VaultGate({
  userId,
  vault,
  isGuest = false,
  children,
}: {
  userId: string;
  vault: GateVault | null;
  isGuest?: boolean;
  children: ReactNode;
}) {
  const unlocked = useUnlocked();
  const [checking, setChecking] = useState(() => !unlocked && vault !== null);

  // A key remembered on this device opens the lock without asking (if it still matches this lock).
  useEffect(() => {
    if (unlocked || !vault) {
      setChecking(false);
      return;
    }
    let live = true;
    (async () => {
      const k = await rememberedKey(userId);
      if (k && (await checkContentKey(vault, k))) setUnlocked(k, userId);
      if (live) setChecking(false);
    })();
    return () => {
      live = false;
    };
  }, [unlocked, vault, userId]);

  if (!vault) return isGuest ? <GuestSetup userId={userId} /> : <LockSetup userId={userId} />;
  if (!unlocked) {
    return checking ? <FarmOverlay label="Opening…" /> : <LockUnlock userId={userId} vault={vault} isGuest={isGuest} />;
  }
  if (!vault.sealed_at) return <SealExisting vaultId={vault.id} />;
  return <>{children}</>;
}
