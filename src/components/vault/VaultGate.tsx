"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ArrowNav } from "@/components/ArrowNav";
import { FarmOverlay } from "@/components/SaveButton";
import { DialogBox, Field, PixelButton, TextInput, buttonClass } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import {
  MIN_PHRASE,
  WrongSecretError,
  checkContentKey,
  createVault,
  rewrapWithPhrase,
  unlockWithPhrase,
  unlockWithRecovery,
} from "@/lib/vault/crypto";
import { SEALED_TABLES, isSealed, sealedArraysOf, sealedColumnsOf } from "@/lib/vault/fields";
import { clearAllDrafts } from "@/lib/vault/drafts";
import { liveVault } from "@/lib/vault/live";
import type { VaultRow } from "@/lib/vault/row";
import { forgetDevice, rememberOnDevice, rememberedKey, sealValue, setUnlocked, useUnlocked } from "@/lib/vault/store";
import { createVaultRow, finishSealing, sealRows, startOver, updateVaultPhrase, type SealPatch } from "@/app/vault/actions";

export type GateVault = VaultRow;

/**
 * Nothing written can be seen until this tab holds the key. Wraps every signed-in page.
 * no lock yet → set one up · locked → unlock · first unlock → seal older pages · then the app.
 */
export function VaultGate({ userId, vault, children }: { userId: string; vault: GateVault | null; children: ReactNode }) {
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

  if (!vault) return <LockSetup userId={userId} />;
  if (!unlocked) return checking ? <FarmOverlay label="Opening…" /> : <LockUnlock userId={userId} vault={vault} />;
  if (!vault.sealed_at) return <SealExisting vaultId={vault.id} />;
  return <>{children}</>;
}

// ---------------------------------------------------------------------------- shared bits

function Screen({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-screen flex items-center justify-center px-4 py-10">
      <ArrowNav />
      <div className="w-full max-w-xl space-y-6">
        <h1 className="font-pixel text-4xl font-semibold text-center text-pink drop-shadow-[3px_3px_0_var(--ink)]">
          🔐 Your lock
        </h1>
        {children}
      </div>
    </main>
  );
}

function RememberBox({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-start gap-3 cursor-pointer">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-1 h-5 w-5 shrink-0 cursor-pointer accent-ink"
      />
      <span>
        <span className="font-pixel text-base block">Remember on this device</span>
        <span className="text-ink-soft text-sm">
          Only on your own computer or phone. Leaving (logging out) forgets it.
        </span>
      </span>
    </label>
  );
}

function PhrasePair({
  phrase,
  setPhrase,
  again,
  setAgain,
  label = "Unlock phrase",
}: {
  phrase: string;
  setPhrase: (v: string) => void;
  again: string;
  setAgain: (v: string) => void;
  label?: string;
}) {
  return (
    <>
      <Field label={label} hint={`At least ${MIN_PHRASE} characters. A few words you'll remember works well.`}>
        <TextInput
          type="password"
          autoComplete="new-password"
          required
          minLength={MIN_PHRASE}
          value={phrase}
          onChange={(e) => setPhrase(e.target.value)}
        />
      </Field>
      <Field label="Once more">
        <TextInput
          type="password"
          autoComplete="new-password"
          required
          value={again}
          onChange={(e) => setAgain(e.target.value)}
        />
      </Field>
    </>
  );
}

function phraseProblem(phrase: string, again: string): string | null {
  if (phrase.normalize("NFKC").length < MIN_PHRASE) return `Make it at least ${MIN_PHRASE} characters.`;
  if (phrase !== again) return "Those two don't match yet.";
  return null;
}

// ---------------------------------------------------------------------------- first-time setup

function LockSetup({ userId }: { userId: string }) {
  const router = useRouter();
  const [step, setStep] = useState<"intro" | "phrase" | "recovery">("intro");
  const [phrase, setPhrase] = useState("");
  const [again, setAgain] = useState("");
  const [remember, setRemember] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [saved, setSaved] = useState(false);
  const [lastFour, setLastFour] = useState("");
  const made = useRef<Awaited<ReturnType<typeof createVault>> | null>(null);

  async function makeKey(e: React.FormEvent) {
    e.preventDefault();
    const problem = phraseProblem(phrase, again);
    if (problem) return setMsg(problem);
    setMsg("");
    setBusy("Making your key…");
    try {
      made.current = await createVault(phrase);
      setPhrase("");
      setAgain("");
      setStep("recovery");
    } catch {
      setMsg("Something went wrong making the key. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  async function finish(e: React.FormEvent) {
    e.preventDefault();
    const m = made.current;
    if (!m) return;
    if (lastFour.replace(/\s/g, "").toUpperCase() !== m.recoveryKey.slice(-4)) {
      return setMsg("Those last four characters don't match. Check the key you saved.");
    }
    setMsg("");
    setBusy("Setting the lock…");
    try {
      await createVaultRow(m.record);
      if (remember) await rememberOnDevice(userId, m.contentKey);
      setUnlocked(m.contentKey, userId);
      made.current = null;
      router.refresh();
    } catch (err) {
      setMsg(err instanceof Error && /already has a lock/.test(err.message)
        ? "This account already has a lock (maybe from another tab). Reloading…"
        : "Couldn't save the lock. Please try again.");
      if (err instanceof Error && /already has a lock/.test(err.message)) setTimeout(() => router.refresh(), 1500);
    } finally {
      setBusy(null);
    }
  }

  function download() {
    const m = made.current;
    if (!m) return;
    const text =
      `Terabithia recovery key\n\n${m.recoveryKey}\n\n` +
      `This opens your journal if you ever forget your unlock phrase.\n` +
      `Keep it somewhere safe and private (printed, or in a password manager).\n` +
      `Nobody else can recover your writing for you, not even the person who runs Terabithia.\n`;
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "terabithia-recovery-key.txt";
    a.click();
    URL.revokeObjectURL(url);
  }

  // Lock saved; the page is refreshing to pick it up.
  if (step === "recovery" && !made.current) return <FarmOverlay label="Opening…" />;

  return (
    <Screen>
      {busy && <FarmOverlay label={busy} />}

      {step === "intro" && (
        <>
          <DialogBox speaker="Pip">
            Before you go in, let&apos;s put a lock on your writing. Everything you write gets locked right here in your
            browser, so only you can read it. Not the people who run Terabithia, not anyone.
          </DialogBox>
          <div className="pixel-border bg-paper p-6 space-y-4">
            <p className="font-pixel text-lg">How it works</p>
            <ul className="space-y-2 list-disc pl-5">
              <li>You choose an <b>unlock phrase</b>. It&apos;s separate from your email login.</li>
              <li>You get a <b>recovery key</b> to keep safe, in case you forget the phrase.</li>
              <li>
                <b>The one rule:</b> if you lose both, your writing can&apos;t be opened again. Nobody can reset it for
                you. That&apos;s what keeps it private.
              </li>
            </ul>
            <PixelButton type="button" className="w-full" onClick={() => setStep("phrase")}>
              Set up my lock
            </PixelButton>
          </div>
        </>
      )}

      {step === "phrase" && (
        <form onSubmit={makeKey} className="pixel-border bg-paper p-6 space-y-5">
          <p className="font-pixel text-lg">Choose your unlock phrase</p>
          <PhrasePair phrase={phrase} setPhrase={setPhrase} again={again} setAgain={setAgain} />
          <RememberBox checked={remember} onChange={setRemember} />
          {msg && <p className="text-pink-deep">{msg}</p>}
          <PixelButton type="submit" className="w-full" disabled={!!busy}>
            Next
          </PixelButton>
        </form>
      )}

      {step === "recovery" && made.current && (
        <form onSubmit={finish} className="pixel-border bg-paper p-6 space-y-5">
          <p className="font-pixel text-lg">Your recovery key</p>
          <p>
            This is the only other way in. Save it now: download it, print it, or put it in a password manager.
            You won&apos;t see it again.
          </p>
          <p className="pixel-border-thin bg-cream px-3 py-3 text-center font-mono text-lg sm:text-xl tracking-wider break-all select-all">
            {made.current.recoveryKey}
          </p>
          <div className="flex flex-wrap gap-3">
            <button type="button" className={buttonClass("mint")} onClick={download}>
              ⬇️ Download as a file
            </button>
            <button
              type="button"
              className={buttonClass("paper")}
              onClick={() => navigator.clipboard?.writeText(made.current?.recoveryKey ?? "")}
            >
              📋 Copy
            </button>
          </div>
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={saved}
              onChange={(e) => setSaved(e.target.checked)}
              className="mt-1 h-5 w-5 shrink-0 cursor-pointer accent-ink"
            />
            <span>I&apos;ve saved my recovery key somewhere safe.</span>
          </label>
          <Field label="To be sure: type its last 4 characters">
            <TextInput
              value={lastFour}
              onChange={(e) => setLastFour(e.target.value)}
              maxLength={6}
              autoComplete="off"
              className="font-mono uppercase w-40"
            />
          </Field>
          {msg && <p className="text-pink-deep">{msg}</p>}
          <PixelButton type="submit" className="w-full" disabled={!saved || !!busy}>
            Lock it and go in
          </PixelButton>
        </form>
      )}
    </Screen>
  );
}

// ---------------------------------------------------------------------------- unlock

function LockUnlock({ userId, vault: fromServer }: { userId: string; vault: GateVault }) {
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
      router.refresh();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Couldn't start over.");
    } finally {
      setBusy(null);
    }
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

// ---------------------------------------------------------------------------- one-time sealing

const PAGE = 500;
const BATCH = 50;

/** Encrypt everything written before the lock existed (including pages put away). Resumable. */
function SealExisting({ vaultId }: { vaultId: string }) {
  const router = useRouter();
  const [done, setDone] = useState(0);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    const supabase = createClient();

    // Encrypt one table's leftover plaintext. Returns false if this run was cancelled.
    async function sealTable(table: string) {
      const cols = sealedColumnsOf(table);
      const arrays = sealedArraysOf(table);
      const select = ["id", "updated_at", ...cols, ...arrays].join(",");
      const patches: SealPatch[] = [];
      for (let from = 0; ; from += PAGE) {
        const { data, error } = await supabase.from(table).select(select).order("id").range(from, from + PAGE - 1);
        if (error) throw error;
        const rows = (data ?? []) as unknown as Record<string, unknown>[];
        for (const row of rows) {
          const values: SealPatch["values"] = {};
          for (const c of cols) {
            const v = row[c];
            if (typeof v === "string" && v !== "" && !isSealed(v)) values[c] = await sealValue(v);
          }
          for (const c of arrays) {
            const list = (row[c] ?? []) as string[];
            if (list.some((x) => !isSealed(x))) {
              values[c] = await Promise.all(list.map((x) => (isSealed(x) ? x : sealValue(x))));
            }
          }
          if (Object.keys(values).length > 0) {
            patches.push({ id: String(row.id), updated_at: String(row.updated_at), values });
          }
        }
        if (rows.length < PAGE) break;
      }
      for (let i = 0; i < patches.length; i += BATCH) {
        if (!live) return false;
        await sealRows(table, patches.slice(i, i + BATCH));
        if (live) setDone((d) => d + Math.min(BATCH, patches.length - i));
      }
      return live;
    }

    (async () => {
      // A row changed mid-run (another tab) is skipped by the server and caught by the next pass.
      for (let pass = 0; pass < 3; pass++) {
        const ok = await Promise.all(SEALED_TABLES.map(sealTable));
        if (!live || ok.includes(false)) return;
        const { remaining } = await finishSealing(vaultId);
        if (!live) return;
        if (remaining === 0) return router.refresh();
      }
      throw new Error("Some values are still unsealed");
    })().catch(() => live && setError(true));
    return () => {
      live = false;
    };
  }, [vaultId, router, attempt]);

  if (error) {
    return (
      <Screen>
        <DialogBox speaker="Pip" showArrow={false}>
          Locking your older pages got interrupted. Nothing is lost; it just picks up where it stopped.
        </DialogBox>
        <PixelButton
          type="button"
          className="w-full"
          onClick={() => {
            setError(false);
            setAttempt((a) => a + 1);
          }}
        >
          Try again
        </PixelButton>
      </Screen>
    );
  }
  return <FarmOverlay label={done > 0 ? `Locking your pages… ${done}` : "Locking your pages…"} />;
}
