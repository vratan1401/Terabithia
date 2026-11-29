"use client";

import { use, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { ArrowNav } from "@/components/ArrowNav";
import { FarmOverlay } from "@/components/SaveButton";
import { forgetDevice } from "@/lib/vault/store";
import { DialogBox, Field, PixelButton, TextInput } from "@/components/ui";

type State = "idle" | "sending" | "sent" | "verifying" | "guest";

function sendErrorMessage(error: { status?: number; code?: string; message: string }): string {
  const code = error.code ?? "";
  // Per-email cooldown: Supabase refuses a second email to the same address within ~60s.
  const wait = error.message.match(/after (\d+) seconds?/i);
  if (wait) return `A letter just went out. Give it ${wait[1]} seconds, then try again (or use the code from the email you already got).`;
  if (error.status === 429 || code.includes("rate_limit")) {
    return "Lots of letters went out in the last hour, so the post office needs a breather. Use the code from your newest email, or try again a bit later.";
  }
  if (code === "otp_disabled" || code === "user_not_found" || /signups? not allowed/i.test(error.message)) {
    return "Hmm, that email isn't invited to Terabithia yet.";
  }
  return "Hmm, that didn't work. Please try again in a moment.";
}

function guestErrorMessage(error: { status?: number; code?: string; message: string }): string {
  const code = error.code ?? "";
  if (code === "anonymous_provider_disabled" || /anonymous sign-ins are disabled/i.test(error.message)) {
    return "Guest visits aren't turned on yet. Ask the owner for an invite, or try again soon.";
  }
  if (error.status === 429 || code.includes("rate_limit")) {
    return "Lots of visitors dropped by just now. Please try again in a moment.";
  }
  return "Couldn't open a guest town right now. Please try again in a moment.";
}

export default function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error: linkError } = use(searchParams);
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [state, setState] = useState<State>("idle");
  const [msg, setMsg] = useState(
    linkError ? "That link didn't open the door (it may be old, already used, or opened in another browser). Ask for a new one, or type the code from the email." : "",
  );

  // Arriving here means signed out: forget any unlock key remembered on this device.
  useEffect(() => {
    forgetDevice();
  }, []);

  async function sendLink(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    setMsg("");
    const { error } = await createClient().auth.signInWithOtp({
      email,
      options: {
        // Invite-only: never create new accounts from this page.
        shouldCreateUser: false,
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    if (error) {
      setState("idle");
      setMsg(sendErrorMessage(error));
    } else {
      setState("sent");
    }
  }

  async function verifyCode(e: React.FormEvent) {
    e.preventDefault();
    setState("verifying");
    setMsg("");
    const { error } = await createClient().auth.verifyOtp({ email, token: token.trim(), type: "email" });
    if (error) {
      setState("sent");
      setMsg("That code didn't match, or it has expired. Check it's from the newest email.");
    } else {
      window.location.assign("/");
    }
  }

  async function enterAsGuest() {
    setState("guest");
    setMsg("");
    const { error } = await createClient().auth.signInAnonymously();
    if (error) {
      setState("idle");
      setMsg(guestErrorMessage(error));
    } else {
      window.location.assign("/");
    }
  }

  const busy = state === "sending" || state === "verifying" || state === "guest";

  return (
    <main className="min-h-screen flex items-center justify-center px-4">
      <ArrowNav />
      <div className="w-full max-w-md space-y-8">
        <h1 className="font-pixel text-5xl font-semibold text-center text-pink drop-shadow-[3px_3px_0_var(--ink)]">
          Terabithia
        </h1>

        {state === "sent" || state === "verifying" ? (
          <div className="space-y-5">
            <DialogBox speaker="Pip">
              A little letter is on its way to {email}. Tap the link in it, or type the code from it here. ✉️
            </DialogBox>
            <form onSubmit={verifyCode} className="pixel-border bg-paper p-6 space-y-5">
              <Field label="Code from the email">
                <TextInput
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  pattern="[0-9]{6,10}"
                  maxLength={10}
                  value={token}
                  onChange={(e) => setToken(e.target.value.replace(/\D/g, ""))}
                  placeholder="123456"
                  className="font-pixel text-2xl tracking-[0.3em] text-center"
                />
              </Field>
              {msg && <p className="text-pink-deep">{msg}</p>}
              <PixelButton type="submit" disabled={busy} aria-busy={busy} className="w-full">
                {state === "verifying" ? "Opening the gate…" : "Come in"}
              </PixelButton>
              <button
                type="button"
                className="font-pixel text-sm text-ink-soft underline underline-offset-4 cursor-pointer"
                onClick={() => {
                  setState("idle");
                  setToken("");
                  setMsg("");
                }}
              >
                Use a different email
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-6">
            <form onSubmit={sendLink} className="pixel-border bg-paper p-6 space-y-5">
              <p className="font-pixel text-lg">Who goes there?</p>
              <Field label="Email">
                <TextInput
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </Field>
              {msg && <p className="text-pink-deep">{msg}</p>}
              <PixelButton type="submit" disabled={busy} aria-busy={busy} className="w-full">
                {state === "sending" ? "Sending…" : "Send me a magic link"}
              </PixelButton>
            </form>

            <div className="pixel-border-thin bg-cream p-5 space-y-3">
              <p className="font-pixel text-base">Just visiting to look around?</p>
              <p className="text-sm text-ink-soft">
                Open a temporary guest town with sample entries — no email needed. Full accounts stay invite-only.
              </p>
              <PixelButton
                type="button"
                tone="mint"
                disabled={busy}
                aria-busy={state === "guest"}
                onClick={enterAsGuest}
                className="w-full"
              >
                {state === "guest" ? "Opening guest town…" : "Try a live demo (guest)"}
              </PixelButton>
            </div>
          </div>
        )}
        {busy && (
          <FarmOverlay
            label={state === "sending" ? "Sending…" : state === "guest" ? "Opening guest town…" : "Opening the gate…"}
          />
        )}
      </div>
    </main>
  );
}
