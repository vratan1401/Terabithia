"use client";

// First visit for an anonymous guest: auto-create the real client-side lock, seed sample
// pages (encrypted in the browser), remember the key on this device, and enter the world.

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FarmOverlay } from "@/components/SaveButton";
import { DialogBox, PixelButton } from "@/components/ui";
import { createVault, encryptText, randomBytes, toB64u } from "@/lib/vault/crypto";
import { buildGuestSeed } from "@/lib/vault/guestSeed";
import { rememberOnDevice, setUnlocked } from "@/lib/vault/store";
import { createVaultRow, seedGuestWorld } from "@/app/vault/actions";
import { Screen } from "./parts";

export function GuestSetup({ userId }: { userId: string }) {
  const router = useRouter();
  const started = useRef(false);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    let live = true;

    (async () => {
      try {
        const phrase = toB64u(randomBytes(24));
        const { record, contentKey } = await createVault(phrase);
        const { id } = await createVaultRow(record);
        const seed = await buildGuestSeed((plain) => encryptText(contentKey, plain));
        await seedGuestWorld(id, seed);
        await rememberOnDevice(userId, contentKey);
        setUnlocked(contentKey, userId);
        if (live) router.refresh();
      } catch (err) {
        if (!live) return;
        if (err instanceof Error && /already has a lock/.test(err.message)) {
          router.refresh();
          return;
        }
        setError(true);
      }
    })();

    return () => {
      live = false;
    };
  }, [userId, router, attempt]);

  if (error) {
    return (
      <Screen>
        <DialogBox speaker="Pip" showArrow={false}>
          Setting up the guest town stumbled for a second. Want to try once more?
        </DialogBox>
        <PixelButton
          type="button"
          className="w-full"
          onClick={() => {
            started.current = false;
            setError(false);
            setAttempt((a) => a + 1);
          }}
        >
          Try again
        </PixelButton>
      </Screen>
    );
  }

  return <FarmOverlay label="Preparing your guest town…" />;
}
