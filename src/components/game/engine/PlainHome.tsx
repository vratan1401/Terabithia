// Plain mode: no game, just a calm menu of places. Server component.

import Link from "next/link";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ArrowNav } from "@/components/ArrowNav";
import { DialogBox, PixelButton, buttonClass } from "@/components/ui";
import { countsLine, greetingFor, istHour, type Counts } from "./clock";
import { menuEntries } from "./menu";

export function PlainHome({
  selfGuided,
  counts,
  needsCharacter,
}: {
  selfGuided: boolean;
  counts: Counts;
  needsCharacter: boolean;
}) {
  const entries = menuEntries(selfGuided);
  const places = entries.filter((e) => e.href && e.id !== "companion" && e.id !== "options");

  return (
    <main className="mx-auto max-w-2xl space-y-10 px-4 py-12">
      <ArrowNav />
      <h1 className="font-pixel text-3xl text-pink">Terabithia</h1>

      <DialogBox speaker="Pip" showArrow={false}>
        {greetingFor(istHour())}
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
          <button className="cursor-pointer px-2 py-1 font-pixel text-base text-ink-soft hover:text-ink">
            💤 Rest
          </button>
        </form>
      </div>

      <p className="text-sm text-ink-soft">Plain mode is on. You can switch the town back on in Options.</p>
    </main>
  );
}
