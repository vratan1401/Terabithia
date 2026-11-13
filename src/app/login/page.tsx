"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { ArrowNav } from "@/components/ArrowNav";
import { FarmOverlay } from "@/components/SaveButton";
import { DialogBox, Field, PixelButton, TextInput } from "@/components/ui";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [msg, setMsg] = useState("");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        // Invite-only: never create new accounts from this page.
        shouldCreateUser: false,
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    if (error) {
      setState("error");
      const code = (error as { code?: string }).code ?? "";
      if (error.status === 429 || code.includes("rate_limit")) {
        setMsg("Lots of magic links went out recently, so the post office needs a breather. Try again in a little while, and use the newest email.");
      } else if (code === "otp_disabled" || code === "user_not_found" || /signups? not allowed/i.test(error.message)) {
        setMsg("Hmm, that email isn't invited to Terabithia yet.");
      } else {
        setMsg("Hmm, that didn't work. Please try again in a moment.");
      }
    } else {
      setState("sent");
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center px-4">
      <ArrowNav />
      <div className="w-full max-w-md space-y-8">
        <h1 className="font-pixel text-5xl font-semibold text-center text-pink drop-shadow-[3px_3px_0_var(--ink)]">
          Terabithia
        </h1>

        {state === "sent" ? (
          <DialogBox speaker="Pip">
            A little letter is on its way to your inbox. Open it on this device to come in. ✉️
          </DialogBox>
        ) : (
          <form onSubmit={onSubmit} className="pixel-border bg-paper p-6 space-y-5">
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
            {state === "error" && <p className="text-pink-deep">{msg}</p>}
            <PixelButton type="submit" disabled={state === "sending"} aria-busy={state === "sending"} className="w-full">
              {state === "sending" ? "Sending…" : "Send me a magic link"}
            </PixelButton>
            {state === "sending" && (
              <div className="flex justify-center pt-2">
                <FarmOverlay label="Sending…" />
              </div>
            )}
          </form>
        )}
      </div>
    </main>
  );
}
