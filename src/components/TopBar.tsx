import Link from "next/link";
import { ConfirmSubmit } from "./ConfirmSubmit";
import { ThemeToggle } from "./ThemeToggle";

/** The app pages. The world itself lives at "/" and has no TopBar. */
const PLACES = (selfGuided: boolean) => [
  { href: "/house", emoji: "🏠", label: "My House" },
  // Same name as the Start menu: without a therapist, the Lab is "Reflections".
  selfGuided ? { href: "/lab", emoji: "🪞", label: "Reflections" } : { href: "/lab", emoji: "🔬", label: "The Lab" },
  { href: "/harbour", emoji: "⚓", label: "Harbour" },
  { href: "/archive", emoji: "💾", label: "Archive" },
  { href: "/book", emoji: "📖", label: "Book" },
];

const linkCls = "font-pixel text-base px-1 sm:px-3 lg:px-2 py-1.5 hover:bg-butter shrink-0";
/** Words beside the emoji: hidden below laptop width (the emoji + aria-label carry it). */
const word = "hidden lg:inline";

export function TopBar({ selfGuided }: { selfGuided: boolean }) {
  return (
    <nav aria-label="Places" className="bg-paper pixel-border-thin sticky top-0 z-20">
      <div className="max-w-5xl mx-auto px-2 sm:px-4 py-2 flex items-center gap-0.5 sm:gap-2 lg:gap-1 overflow-x-auto">
        {/* The game remembers where you were standing and picks up from there. */}
        <Link
          href="/"
          className="pixel-border-thin bg-mint hover:brightness-110 font-pixel text-base px-2 sm:px-3 py-1.5 mr-1 sm:mr-3 shrink-0"
        >
          <span aria-hidden className="mr-1">
            ↩
          </span>
          <span className="hidden sm:inline">Back to the world</span>
          <span className="hidden min-[360px]:inline sm:hidden">World</span>
        </Link>
        {PLACES(selfGuided).map((p) => (
          <Link key={p.href} href={p.href} className={linkCls} aria-label={p.label} title={p.label}>
            <span aria-hidden className="lg:mr-1">
              {p.emoji}
            </span>
            <span className={word}>{p.label}</span>
          </Link>
        ))}
        <Link href="/settings" className={`${linkCls} ml-auto`} aria-label="Me: settings">
          <span aria-hidden className="lg:mr-1">
            ⚙️
          </span>
          <span className={word}>Me</span>
        </Link>
        <ThemeToggle compact />
        <form action="/auth/signout" method="post" className="shrink-0">
          <ConfirmSubmit
            aria-label="Leave (log out)"
            title="Leave (log out)"
            message="Leave for now? This will log you out. You can come back any time with a new sign-in link."
            className="font-pixel text-base text-ink-soft hover:text-ink px-2 sm:px-3 lg:px-2 py-1.5 cursor-pointer"
          >
            <span aria-hidden className="sm:hidden">
              💤
            </span>
            <span className="hidden sm:inline">Leave</span>
          </ConfirmSubmit>
        </form>
      </div>
    </nav>
  );
}
