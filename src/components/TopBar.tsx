import Link from "next/link";
import { ConfirmSubmit } from "./ConfirmSubmit";
import { ThemeToggle } from "./ThemeToggle";

/** The app pages. The world itself lives at "/" and has no TopBar. */
export const PLACES = [
  { href: "/house", emoji: "🏠", label: "My House" },
  { href: "/lab", emoji: "🔬", label: "The Lab" },
  { href: "/harbour", emoji: "⚓", label: "Harbour" },
  { href: "/archive", emoji: "💾", label: "Archive" },
  { href: "/book", emoji: "📖", label: "Book" },
] as const;

const linkCls = "font-pixel text-base px-3 py-1.5 hover:bg-butter shrink-0";

export function TopBar() {
  return (
    <nav aria-label="Places" className="bg-paper pixel-border-thin sticky top-0 z-20">
      <div className="max-w-5xl mx-auto px-4 py-2 flex items-center gap-1 overflow-x-auto">
        {/* The game remembers where you were standing and picks up from there. */}
        <Link
          href="/"
          className="pixel-border-thin bg-mint hover:brightness-110 font-pixel text-base px-3 py-1.5 mr-3 shrink-0"
        >
          <span aria-hidden className="mr-1">
            ↩
          </span>
          Back to the world
        </Link>
        {PLACES.map((p) => (
          <Link key={p.href} href={p.href} className={linkCls}>
            <span aria-hidden className="mr-1">
              {p.emoji}
            </span>
            {p.label}
          </Link>
        ))}
        <Link href="/settings" className={`${linkCls} ml-auto`} aria-label="Me: settings">
          <span aria-hidden className="mr-1">
            ⚙️
          </span>
          Me
        </Link>
        <ThemeToggle />
        <form action="/auth/signout" method="post" className="shrink-0">
          <ConfirmSubmit
            message="Leave for now? This will log you out. You can come back any time with a new sign-in link."
            className="font-pixel text-base text-ink-soft hover:text-ink px-3 py-1.5 cursor-pointer"
          >
            Leave
          </ConfirmSubmit>
        </form>
      </div>
    </nav>
  );
}
