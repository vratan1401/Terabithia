import type { ReactNode } from "react";
import { prettyDate } from "@/lib/dates";

/**
 * An open book: two pages side by side on wide screens, one above the other
 * on narrow ones. A peach cover peeks out around the paper.
 */
export function BookSpread({ left, right }: { left: ReactNode; right: ReactNode }) {
  return (
    <div className="pixel-border bg-peach p-2 sm:p-3">
      <div className="grid bg-paper md:grid-cols-2">
        <div className="min-w-0 p-5 sm:p-6 border-b-4 border-dashed border-ink/25 md:border-b-0 md:border-r-4">
          {left}
        </div>
        <div className="min-w-0 p-5 sm:p-6">{right}</div>
      </div>
    </div>
  );
}

/** "3 Feb 2026 – 9 Aug 2026", or "since 3 Feb 2026" while the chapter is still open. */
export function chapterDates(start: string, end: string | null): string {
  return end ? `${prettyDate(start)} – ${prettyDate(end)}` : `Since ${prettyDate(start)}`;
}

export function PageTitle({ children }: { children: ReactNode }) {
  return <h2 className="font-pixel text-xl mb-4">{children}</h2>;
}
