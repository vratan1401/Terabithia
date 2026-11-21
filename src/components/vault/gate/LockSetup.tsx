"use client";

// First visit: explain the lock, choose a phrase, save the recovery key, then lock and go in.

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FarmOverlay } from "@/components/SaveButton";
import { DialogBox, Field, PixelButton, TextInput, buttonClass } from "@/components/ui";
import { createVault } from "@/lib/vault/crypto";
import { rememberOnDevice, setUnlocked } from "@/lib/vault/store";
import { createVaultRow } from "@/app/vault/actions";
import { PhrasePair, RememberBox, Screen, phraseProblem } from "./parts";

export function LockSetup({ userId }: { userId: string }) {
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
