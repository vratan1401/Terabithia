// The world at `/`: full screen, no TopBar. Navigation lives in the in-game Start menu
// (or the plain-mode menu), plus a visually hidden list of links for screen readers.

import { VaultGate } from "@/components/vault/VaultGate";
import { getVault } from "@/lib/vault/server";

export default async function GameLayout({ children }: { children: React.ReactNode }) {
  const { userId, vault, isGuest } = await getVault();
  if (!userId) return <>{children}</>;
  return (
    <VaultGate userId={userId} vault={vault} isGuest={isGuest}>
      {children}
    </VaultGate>
  );
}
