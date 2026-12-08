// The places in Terabithia: one list, read by the Start menu, the plain-mode home, the top bar on
// app pages, the town's building labels and Pip's tour. Each surface keeps its own wording.
// Adding a place: add it here, draw its building/room in src/components/game/maps, add its route
// folder under src/app/(world). See docs/ADDING_A_PLACE.md.

export type PlaceId = "house" | "lab" | "harbour" | "archive" | "book" | "shaman";

type Words = { emoji: string; label: string };

export type Place = {
  id: PlaceId;
  href: string;
  /** Start menu, plain-mode home, screen-reader list. */
  menu: Words;
  /** Top bar on app pages. */
  bar: Words;
  /** Both of the above when self-guided (no therapist). */
  self?: Words;
  /** The label over its building in town, also the banner on Pip's tour. None = no building. */
  town?: string;
};

export const PLACES: readonly Place[] = [
  {
    id: "house",
    href: "/house",
    menu: { emoji: "🏠", label: "My House" },
    bar: { emoji: "🏠", label: "My House" },
    town: "My House",
  },
  {
    id: "lab",
    href: "/lab",
    menu: { emoji: "🔬", label: "Lab" },
    bar: { emoji: "🔬", label: "The Lab" },
    self: { emoji: "🪞", label: "Reflections" },
    town: "The Lab",
  },
  {
    id: "harbour",
    href: "/harbour",
    menu: { emoji: "⚓", label: "Harbour" },
    bar: { emoji: "⚓", label: "Harbour" },
    town: "The Harbour",
  },
  {
    id: "archive",
    href: "/archive",
    menu: { emoji: "💾", label: "Archive" },
    bar: { emoji: "💾", label: "Archive" },
    town: "Archive",
  },
  {
    id: "book",
    href: "/book",
    menu: { emoji: "📖", label: "Book" },
    bar: { emoji: "📖", label: "Book" },
  },
  {
    id: "shaman",
    href: "/shaman",
    menu: { emoji: "🧘", label: "Shaman" },
    bar: { emoji: "🧘", label: "Shaman" },
  },
];

export function place(id: PlaceId): Place {
  return PLACES.find((p) => p.id === id)!;
}

/** What a place is called on a surface, in the current mode. */
export function placeWords(p: Place, where: "menu" | "bar", selfGuided: boolean): Words {
  return selfGuided && p.self ? p.self : p[where];
}

/** A place's building label in town (only places with a building). */
export function townName(id: PlaceId): string {
  const name = place(id).town;
  if (!name) throw new Error(`${id} has no building in town`);
  return name;
}
