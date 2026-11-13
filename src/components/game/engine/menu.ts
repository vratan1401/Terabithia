// Start-menu entries, shared by the game and the plain-mode home.

export type MenuEntry = {
  id: string;
  emoji: string;
  label: string;
  /** null = an action, not a page: Rest (sign out via POST) or the day/night theme switch. */
  href: string | null;
};

export function menuEntries(selfGuided: boolean, night = false): MenuEntry[] {
  return [
    { id: "house", emoji: "🏠", label: "My House", href: "/house" },
    selfGuided
      ? { id: "lab", emoji: "🪞", label: "Reflections", href: "/lab" }
      : { id: "lab", emoji: "🔬", label: "Lab", href: "/lab" },
    { id: "harbour", emoji: "⚓", label: "Harbour", href: "/harbour" },
    { id: "archive", emoji: "💾", label: "Archive", href: "/archive" },
    { id: "book", emoji: "📖", label: "Book", href: "/book" },
    { id: "companion", emoji: "🐾", label: "Companion", href: "/settings#companion" },
    { id: "options", emoji: "⚙️", label: "Options", href: "/settings" },
    night
      ? { id: "theme", emoji: "☀️", label: "Day", href: null }
      : { id: "theme", emoji: "🌙", label: "Night", href: null },
    { id: "rest", emoji: "💤", label: "Rest", href: null },
  ];
}
