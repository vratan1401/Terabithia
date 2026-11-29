"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FarmOverlay } from "@/components/SaveButton";
import { Field, PixelButton, TextInput, buttonClass } from "@/components/ui";
import type { GateVault } from "@/components/vault/VaultGate";
import { MIN_PHRASE, WrongSecretError, rewrapWithNewRecovery, rewrapWithPhrase, unlockWithPhrase } from "@/lib/vault/crypto";
import { liveVault } from "@/lib/vault/live";
import { forgetDevice, lockTab } from "@/lib/vault/store";
import { updateVaultPhrase, updateVaultRecovery } from "@/app/vault/actions";

type Mode = null | "phrase" | "recovery";

/** Settings → Your lock: change the phrase, get a new recovery key, lock now. */
export function LockSettings({ vault: fromServer, isGuest = false }: { vault: GateVault; isGuest?: boolean }) {
  const router = useRouter();
  // Our own copy, updated the moment a change is saved; each change also re-reads the live lock first
  // (it may have changed since the page was rendered, e.g. a new phrase set with the recovery key).
  const [vault, setVault] = useState(fromServer);
  useEffect(() => setVault(fromServer), [fromServer]);
  const [mode, setMode] = useState<Mode>(null);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [done, setDone] = useState("");
  const [lastFour, setLastFour] = useState("");
  const pending = useRef<{ patch: Parameters<typeof updateVaultRecovery>[1]; recoveryKey: string } | null>(null);
  const [showKey, setShowKey] = useState<string | null>(null);

  function reset(m: Mode) {
    setMode(m);
    setCurrent("");
    setNext("");
    setAgain("");
    setMsg("");
    setDone("");
    setLastFour("");
    setShowKey(null);
    pending.current = null;
  }

  async function changePhrase(e: React.FormEvent) {
    e.preventDefault();
    if (next.normalize("NFKC").length < MIN_PHRASE) return setMsg(`Make it at least ${MIN_PHRASE} characters.`);
    if (next !== again) return setMsg("The new phrase and its repeat don't match yet.");
    setBusy("Changing the lock…");
    setMsg("");
    try {
      const live = await liveVault(vault);
      setVault(live);
      const { dk } = await unlockWithPhrase(live, current);
      try {
        const patch = await rewrapWithPhrase(live, dk, next);
        await updateVaultPhrase(live.id, patch);
        setVault((v) => ({ ...v, ...patch }));
      } finally {
        dk.fill(0);
      }
      reset(null);
      setDone("Done. Use your new phrase from now on. Your recovery key still works.");
      router.refresh();
    } catch (err) {
      setMsg(err instanceof WrongSecretError ? "Your current phrase doesn't match." : "Couldn't change it. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  async function makeRecovery(e: React.FormEvent) {
    e.preventDefault();
    setBusy("Making a new key…");
    setMsg("");
    try {
      const live = await liveVault(vault);
      setVault(live);
      const { dk } = await unlockWithPhrase(live, current);
      try {
        pending.current = await rewrapWithNewRecovery(live, dk);
      } finally {
        dk.fill(0);
      }
      setCurrent("");
      setShowKey(pending.current.recoveryKey);
    } catch (err) {
      setMsg(err instanceof WrongSecretError ? "Your phrase doesn't match." : "Couldn't make a new key. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  async function saveRecovery(e: React.FormEvent) {
    e.preventDefault();
    const p = pending.current;
    if (!p) return;
    if (lastFour.replace(/\s/g, "").toUpperCase() !== p.recoveryKey.slice(-4)) {
      return setMsg("Those last four characters don't match the new key.");
    }
    setBusy("Saving…");
    try {
      await updateVaultRecovery(vault.id, p.patch);
      setVault((v) => ({ ...v, ...p.patch }));
      reset(null);
      setDone("Your new recovery key is set. The old one no longer works.");
      router.refresh();
    } catch {
      setMsg("Couldn't save it. Your old recovery key still works; please try again.");
    } finally {
      setBusy(null);
    }
  }

  function downloadKey(key: string) {
    const text = `Terabithia recovery key\n\n${key}\n\nThis opens your journal if you forget your unlock phrase. Keep it safe and private.\n`;
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "terabithia-recovery-key.txt";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function lockNow() {
    await forgetDevice();
    lockTab();
    router.refresh();
  }

  const phraseField = (label: string) => (
    <Field label={label}>
      <TextInput
        type="password"
        autoComplete="current-password"
        required
        value={current}
        onChange={(e) => setCurrent(e.target.value)}
      />
    </Field>
  );

  if (isGuest) {
    return (
      <div className="space-y-3">
        <p className="text-ink-soft">
          Your guest session uses an automatic browser-only trial lock: everything you write is still encrypted with
          AES-256-GCM before it leaves this tab.
        </p>
        <p className="text-ink-soft">
          Custom unlock phrases and recovery keys are for invite-only accounts.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {busy && <FarmOverlay label={busy} />}
      <p className="text-ink-soft">
        Your writing is locked in your browser before it&apos;s saved. Only your unlock phrase or recovery key can open it.
      </p>
      {done && <p role="status" className="font-pixel">✓ {done}</p>}

      <div className="flex flex-wrap gap-3">
        <button type="button" className={buttonClass("butter")} onClick={() => reset(mode === "phrase" ? null : "phrase")}>
          🔑 Change unlock phrase
        </button>
        <button type="button" className={buttonClass("paper")} onClick={() => reset(mode === "recovery" ? null : "recovery")}>
          🧾 New recovery key
        </button>
        <button type="button" className={buttonClass("lavender")} onClick={lockNow}>
          🔒 Lock now
        </button>
      </div>

      {mode === "phrase" && (
        <form onSubmit={changePhrase} className="pixel-border-thin bg-cream p-4 space-y-4">
          {phraseField("Current phrase")}
          <Field label="New phrase" hint={`At least ${MIN_PHRASE} characters.`}>
            <TextInput type="password" autoComplete="new-password" required value={next} onChange={(e) => setNext(e.target.value)} />
          </Field>
          <Field label="New phrase, once more">
            <TextInput type="password" autoComplete="new-password" required value={again} onChange={(e) => setAgain(e.target.value)} />
          </Field>
          {msg && <p className="text-pink-deep">{msg}</p>}
          <PixelButton type="submit" disabled={!!busy}>
            Change phrase
          </PixelButton>
        </form>
      )}

      {mode === "recovery" && !showKey && (
        <form onSubmit={makeRecovery} className="pixel-border-thin bg-cream p-4 space-y-4">
          <p>A new recovery key replaces the old one. Handy if you&apos;ve lost it or think someone saw it.</p>
          {phraseField("Your unlock phrase")}
          {msg && <p className="text-pink-deep">{msg}</p>}
          <PixelButton type="submit" disabled={!!busy}>
            Make a new recovery key
          </PixelButton>
        </form>
      )}

      {mode === "recovery" && showKey && (
        <form onSubmit={saveRecovery} className="pixel-border-thin bg-cream p-4 space-y-4">
          <p>Save this new key now. It only takes over once you confirm below.</p>
          <p className="pixel-border-thin bg-paper px-3 py-3 text-center font-mono text-lg tracking-wider break-all select-all">
            {showKey}
          </p>
          <div className="flex flex-wrap gap-3">
            <button type="button" className={buttonClass("mint")} onClick={() => downloadKey(showKey)}>
              ⬇️ Download as a file
            </button>
            <button type="button" className={buttonClass("paper")} onClick={() => navigator.clipboard?.writeText(showKey)}>
              📋 Copy
            </button>
          </div>
          <Field label="Type its last 4 characters">
            <TextInput value={lastFour} onChange={(e) => setLastFour(e.target.value)} maxLength={6} autoComplete="off" className="font-mono uppercase w-40" />
          </Field>
          {msg && <p className="text-pink-deep">{msg}</p>}
          <PixelButton type="submit" disabled={!!busy}>
            Use this new key
          </PixelButton>
        </form>
      )}
    </div>
  );
}
