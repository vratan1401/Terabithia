// Start-menu entries, shared by the game and the plain-mode home.

export type MenuEntry = {
  id: string;
  emoji: string;
  label: string;
  /** null = Rest (sign out via POST). */
  href: string | null;
};

export function menuEntries(selfGuided: boolean): MenuEntry[] {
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
    { id: "rest", emoji: "💤", label: "Rest", href: null },
  ];
}
