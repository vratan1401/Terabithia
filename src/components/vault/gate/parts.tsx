// Shared pieces of the lock screens: the page frame, the phrase pair, "remember on this device".

import type { ReactNode } from "react";
import { ArrowNav } from "@/components/ArrowNav";
import { Field, TextInput } from "@/components/ui";
import { MIN_PHRASE } from "@/lib/vault/crypto";

export function Screen({ children }: { children: ReactNode }) {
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

export function RememberBox({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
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

export function PhrasePair({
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

export function phraseProblem(phrase: string, again: string): string | null {
  if (phrase.normalize("NFKC").length < MIN_PHRASE) return `Make it at least ${MIN_PHRASE} characters.`;
  if (phrase !== again) return "Those two don't match yet.";
  return null;
}
