// Start-menu entries, shared by the game and the plain-mode home. Places come from src/lib/places.ts.

import { PLACES, placeWords } from "@/lib/places";

export type MenuEntry = {
  id: string;
  emoji: string;
  label: string;
  /** null = an action, not a page: Rest (sign out via POST) or the day/night theme switch. */
  href: string | null;
};

export function menuEntries(selfGuided: boolean, night = false): MenuEntry[] {
  return [
    ...PLACES.map((p) => ({ id: p.id, ...placeWords(p, "menu", selfGuided), href: p.href })),
    { id: "companion", emoji: "🐾", label: "Companion", href: "/settings#companion" },
    { id: "options", emoji: "⚙️", label: "Options", href: "/settings" },
    night
      ? { id: "theme", emoji: "☀️", label: "Day", href: null }
      : { id: "theme", emoji: "🌙", label: "Night", href: null },
    { id: "rest", emoji: "💤", label: "Rest", href: null },
  ];
}
