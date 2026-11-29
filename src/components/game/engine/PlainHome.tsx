// Plain mode: no game, just a calm menu of places. Server component.

import Link from "next/link";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { ArrowNav } from "@/components/ArrowNav";
import { DialogBox, PixelButton, buttonClass } from "@/components/ui";
import { finishWelcomeForm } from "@/app/(game)/actions";
import { RETURN_AFTER_DAYS } from "@/lib/dates";
import { countsLine, type Counts } from "@/lib/wording";
import { greetingFor, istHour } from "./clock";
import { menuEntries } from "./menu";
import { welcomeBackLines } from "./welcome";

export function PlainHome({
  selfGuided,
  counts,
  needsCharacter,
  welcome,
  awayDays,
  isGuest = false,
}: {
  selfGuided: boolean;
  counts: Counts;
  needsCharacter: boolean;
  /** First visit (or asked to replay): show the welcome card instead of the usual hello. */
  welcome: boolean;
  awayDays: number | null;
  isGuest?: boolean;
}) {
  const entries = menuEntries(selfGuided);
  const places = entries.filter((e) => e.href && e.id !== "companion" && e.id !== "options");
  const back = awayDays !== null && awayDays >= RETURN_AFTER_DAYS;

  return (
    <main className="mx-auto max-w-2xl space-y-10 px-4 py-12">
      <ArrowNav />
      <h1 className="font-pixel text-3xl text-pink">Terabithia</h1>

      {welcome ? (
        <DialogBox speaker="Pip" showArrow={false}>
          Hello, I&apos;m Pip. Welcome to Terabithia, a quiet little place that&apos;s just for you. Everything you
          write here is private: only you can see it.
          <ul className="mt-3 space-y-1 text-base text-ink-soft">
            <li>🏠 My House keeps your journal and letters, plus a book for the chapters of your story.</li>
            <li>
              {selfGuided
                ? "🪞 Reflections holds check-ins, things you're practising, and things to think about."
                : "🔬 The Lab holds session notes, homework, and things to bring up next time."}
            </li>
            <li>⚓ The Harbour is where your anchors live. &quot;Not today&quot; is always a fine answer.</li>
            <li>💾 The Archive keeps everything, ready to download any time.</li>
            <li>⚙️ Options lets you switch the walkable town back on, or change how things work.</li>
          </ul>
          <span className="mt-3 block text-base">There&apos;s no wrong way to be here.</span>
          <form action={finishWelcomeForm} className="mt-4">
            <PixelButton type="submit" tone="butter">
              Got it
            </PixelButton>
          </form>
        </DialogBox>
      ) : (
      <DialogBox speaker="Pip" showArrow={false}>
        {back ? welcomeBackLines(awayDays).join(" ") : greetingFor(istHour())}
        <span className="mt-1 block text-base text-ink-soft">{countsLine(counts, selfGuided)}</span>
        {needsCharacter && (
          <span className="mt-1 block text-base text-ink-soft">
            Psst, you can choose how you look (and bring a cat or dog along) in{" "}
            <Link href="/settings" className="text-pink underline underline-offset-4">
              Options
            </Link>
            .
          </span>
        )}
      </DialogBox>
      )}

      <nav aria-label="Places">
        <ul className="grid gap-4 sm:grid-cols-2">
          {places.map((p) => (
            <li key={p.id}>
              <PixelButton href={p.href!} tone="paper" className="w-full justify-start text-lg">
                <span aria-hidden>{p.emoji}</span>
                {p.label}
              </PixelButton>
            </li>
          ))}
        </ul>
      </nav>

      <div className="flex flex-wrap items-center gap-4">
        <Link href="/settings" className={buttonClass("butter")}>
          <span aria-hidden>⚙️</span>
          Options
        </Link>
        <ThemeToggle className={buttonClass("lavender")} />
        <form action="/auth/signout" method="post">
          <ConfirmSubmit
            message={
              isGuest
                ? "Leave this guest session? Your temporary trial town won't be saved once you log out."
                : "Rest for now? This will log you out. You can come back any time with a new sign-in link."
            }
            className="cursor-pointer px-2 py-1 font-pixel text-base text-ink-soft hover:text-ink"
          >
            💤 Rest
          </ConfirmSubmit>
        </form>
      </div>

      <p className="text-sm text-ink-soft">Plain mode is on. You can switch the town back on in Options.</p>
    </main>
  );
}
