"use client";

// Locked: unlock with the phrase, or with the recovery key (then choose a new phrase), or start over.

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FarmOverlay } from "@/components/SaveButton";
import { DialogBox, Field, PixelButton, TextInput } from "@/components/ui";
import { WrongSecretError, rewrapWithPhrase, unlockWithPhrase, unlockWithRecovery } from "@/lib/vault/crypto";
import { clearIndex } from "@/lib/ai/index-store";
import { clearAllDrafts } from "@/lib/vault/drafts";
import { liveVault } from "@/lib/vault/live";
import { forgetDevice, rememberOnDevice, setUnlocked } from "@/lib/vault/store";
import { startOver, updateVaultPhrase } from "@/app/vault/actions";
import type { GateVault } from "../VaultGate";
import { PhrasePair, RememberBox, Screen, phraseProblem } from "./parts";

export function LockUnlock({
  userId,
  vault: fromServer,
  isGuest = false,
}: {
  userId: string;
  vault: GateVault;
  isGuest?: boolean;
}) {
  const router = useRouter();
  const [vault, setVault] = useState(fromServer);
  useEffect(() => setVault(fromServer), [fromServer]);
  const [mode, setMode] = useState<"phrase" | "recovery" | "newPhrase">("phrase");
  const [phrase, setPhrase] = useState("");
  const [again, setAgain] = useState("");
  const [recovery, setRecovery] = useState("");
  const [remember, setRemember] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [confirm, setConfirm] = useState("");
  const fromRecovery = useRef<Awaited<ReturnType<typeof unlockWithRecovery>> | null>(null);

  async function withPhrase(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    setBusy("Opening…");
    try {
      const live = await liveVault(vault);
      setVault(live);
      const { contentKey, dk } = await unlockWithPhrase(live, phrase);
      dk.fill(0);
      if (remember) await rememberOnDevice(userId, contentKey);
      setPhrase("");
      setUnlocked(contentKey, userId);
    } catch (err) {
      setMsg(
        err instanceof WrongSecretError
          ? "That phrase doesn't open it. Check caps lock, and try again slowly."
          : "Something went wrong. Please try again.",
      );
    } finally {
      setBusy(null);
    }
  }

  async function withRecovery(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    setBusy("Opening…");
    try {
      const live = await liveVault(vault);
      setVault(live);
      fromRecovery.current = await unlockWithRecovery(live, recovery);
      setRecovery("");
      setMode("newPhrase");
    } catch {
      setMsg("That recovery key doesn't open it. Check each group of four.");
    } finally {
      setBusy(null);
    }
  }

  async function saveNewPhrase(e: React.FormEvent) {
    e.preventDefault();
    const u = fromRecovery.current;
    if (!u) return;
    const problem = phraseProblem(phrase, again);
    if (problem) return setMsg(problem);
    setMsg("");
    setBusy("Changing the lock…");
    try {
      const patch = await rewrapWithPhrase(vault, u.dk, phrase);
      await updateVaultPhrase(vault.id, patch);
      u.dk.fill(0);
      fromRecovery.current = null;
      if (remember) await rememberOnDevice(userId, u.contentKey);
      setUnlocked(u.contentKey, userId);
      router.refresh();
    } catch {
      setMsg("Couldn't save the new phrase. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  async function wipe(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    setBusy("Starting over…");
    try {
      await startOver(confirm);
      await forgetDevice();
      clearAllDrafts(userId); // made with the old lock: unreadable now
      await clearIndex(userId); // sealed with the old lock too
      router.refresh();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Couldn't start over.");
    } finally {
      setBusy(null);
    }
  }

  async function resetGuest() {
    setMsg("");
    setBusy("Preparing a fresh guest town…");
    try {
      await startOver("START OVER");
      await forgetDevice();
      clearAllDrafts(userId);
      await clearIndex(userId);
      router.refresh();
    } catch {
      setMsg("Couldn't reset the guest town. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  if (isGuest) {
    return (
      <Screen>
        {busy && <FarmOverlay label={busy} />}
        <DialogBox speaker="Pip" showArrow={false}>
          This guest town&apos;s browser key isn&apos;t on this device any more, so its locked pages can&apos;t be
          reopened. You can start a fresh guest town right away.
        </DialogBox>
        <div className="pixel-border bg-paper p-6 space-y-4">
          {msg && <p className="text-pink-deep">{msg}</p>}
          <PixelButton type="button" className="w-full" disabled={!!busy} onClick={resetGuest}>
            Start a fresh guest town
          </PixelButton>
        </div>
      </Screen>
    );
  }

  return (
    <Screen>
      {busy && <FarmOverlay label={busy} />}

      {mode === "phrase" && (
        <form onSubmit={withPhrase} className="pixel-border bg-paper p-6 space-y-5">
          <p className="font-pixel text-lg">Welcome back. Unlock your journal.</p>
          <Field label="Unlock phrase">
            <TextInput
              type="password"
              autoComplete="current-password"
              required
              autoFocus
              value={phrase}
              onChange={(e) => setPhrase(e.target.value)}
            />
          </Field>
          <RememberBox checked={remember} onChange={setRemember} />
          {msg && <p className="text-pink-deep">{msg}</p>}
          <PixelButton type="submit" className="w-full" disabled={!!busy}>
            Unlock
          </PixelButton>
          <button
            type="button"
            className="font-pixel text-sm text-ink-soft underline underline-offset-4 cursor-pointer"
            onClick={() => {
              setMsg("");
              setMode("recovery");
            }}
          >
            Forgot it? Use my recovery key
          </button>
        </form>
      )}

      {mode === "recovery" && (
        <div className="space-y-6">
          <form onSubmit={withRecovery} className="pixel-border bg-paper p-6 space-y-5">
            <p className="font-pixel text-lg">Use your recovery key</p>
            <Field label="Recovery key" hint="Eight groups of four. Spaces, dashes and capitals don't matter.">
              <TextInput
                required
                autoComplete="off"
                spellCheck={false}
                value={recovery}
                onChange={(e) => setRecovery(e.target.value)}
                className="font-mono uppercase"
                placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"
              />
            </Field>
            {msg && <p className="text-pink-deep">{msg}</p>}
            <PixelButton type="submit" className="w-full" disabled={!!busy}>
              Open with recovery key
            </PixelButton>
            <button
              type="button"
              className="font-pixel text-sm text-ink-soft underline underline-offset-4 cursor-pointer"
              onClick={() => {
                setMsg("");
                setMode("phrase");
              }}
            >
              ← Back to the unlock phrase
            </button>
          </form>

          <details className="pixel-border-thin bg-cream p-4">
            <summary className="font-pixel text-base cursor-pointer">I&apos;ve lost both</summary>
            <form onSubmit={wipe} className="space-y-4 mt-4">
              <p>
                Without the phrase or the recovery key, what you wrote can&apos;t be opened again, by anyone. You can
                start over with a fresh, empty journal. Your town, character and pet stay.
              </p>
              <Field label="Type START OVER to confirm">
                <TextInput value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
              </Field>
              <PixelButton type="submit" tone="paper" disabled={confirm.trim().toUpperCase() !== "START OVER" || !!busy}>
                Start over with an empty journal
              </PixelButton>
            </form>
          </details>
        </div>
      )}

      {mode === "newPhrase" && (
        <form onSubmit={saveNewPhrase} className="pixel-border bg-paper p-6 space-y-5">
          <p className="font-pixel text-lg">You&apos;re in. Choose a new unlock phrase.</p>
          <p className="text-ink-soft">Your recovery key keeps working as before.</p>
          <PhrasePair phrase={phrase} setPhrase={setPhrase} again={again} setAgain={setAgain} label="New unlock phrase" />
          <RememberBox checked={remember} onChange={setRemember} />
          {msg && <p className="text-pink-deep">{msg}</p>}
          <PixelButton type="submit" className="w-full" disabled={!!busy}>
            Save and go in
          </PixelButton>
        </form>
      )}
    </Screen>
  );
}
