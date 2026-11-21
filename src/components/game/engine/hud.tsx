// The world's HTML pieces over the canvas: map labels, pet name, A-prompt bubble, place banner,
// controls hint, menu button, and the screen-reader list of places. Presentational only.

import Link from "next/link";
import type { Ref } from "react";
import type { SceneMap } from "../types";
import { BANNER_MS } from "./constants";
import type { Banner } from "./director";
import type { MenuEntry } from "./menu";
import { T } from "./render";

/** Screen readers and keyboard users: the same places, without the map. */
export function A11yPlaces({ entries }: { entries: MenuEntry[] }) {
  return (
    <div className="sr-only focus-within:not-sr-only focus-within:fixed focus-within:top-3 focus-within:left-3 focus-within:z-40 focus-within:border-4 focus-within:border-ink focus-within:bg-paper focus-within:p-4">
      <h1 className="font-pixel text-xl">Terabithia</h1>
      <p>
        A walkable town drawn on a canvas. Arrow keys or W A S D walk. Walk into a door and keep holding the
        direction to go inside. Enter, Space or Z talks to things. Escape or M opens the menu. These links go to the
        same places:
      </p>
      <ul>
        {entries
          .filter((e) => e.href)
          .map((e) => (
            <li key={e.id}>
              <Link href={e.href!} className="underline">
                {e.label}
              </Link>
            </li>
          ))}
      </ul>
    </div>
  );
}

/** Building names, placed in art pixels × k (CSS px per art px). */
export function MapLabels({ labels, k }: { labels: SceneMap["labels"]; k: number }) {
  return labels?.map((l) => (
    <div
      key={`${l.x},${l.y}`}
      className="absolute -translate-x-1/2 -translate-y-1/2 pixel-border-thin bg-paper px-1.5 font-pixel text-sm leading-tight whitespace-nowrap"
      style={{ left: (l.x + 0.5) * T * k, top: (l.y + 0.5) * T * k }}
    >
      {l.text}
    </div>
  ));
}

/** The pet's name (positioned each frame by the engine). */
export function PetLabel({ name, ref }: { name: string; ref: Ref<HTMLDivElement> }) {
  return (
    <div
      ref={ref}
      className="absolute -translate-x-1/2 font-pixel text-xs leading-none whitespace-nowrap text-paper"
      style={{ textShadow: "0 1px 0 #282028, 1px 0 0 #282028, -1px 0 0 #282028, 0 -1px 0 #282028" }}
    >
      {name}
    </div>
  );
}

/** "A Open your journal?" above the player's head (positioned each frame by the engine). */
export function ActionPrompt({ text, show, ref }: { text: string | null; show: boolean; ref: Ref<HTMLDivElement> }) {
  return (
    <div ref={ref} className={`absolute -translate-x-1/2 -translate-y-full ${show ? "" : "hidden"}`}>
      <div className="pixel-border-thin flex items-center gap-1.5 bg-paper px-2 py-0.5 font-pixel text-sm whitespace-nowrap">
        <span className="bg-ink px-1 text-xs leading-tight text-paper">A</span>
        {text}
      </div>
    </div>
  );
}

/** The place name that slides in on arrival. */
export function PlaceBanner({ banner }: { banner: Banner }) {
  return (
    <div key={banner.key} aria-live="polite" className="tb-banner pointer-events-none absolute top-4 left-4 z-10">
      <div className="pixel-border bg-paper px-4 py-1.5 font-pixel text-lg sm:text-xl">{banner.text}</div>
    </div>
  );
}

/** First visit on this device: how to move. */
export function ControlsHint({ touch }: { touch: boolean }) {
  return (
    <p
      aria-hidden
      className={`pointer-events-none absolute left-3 z-10 font-pixel text-sm text-paper/80 ${touch ? "top-16" : "bottom-3"}`}
    >
      {touch ? "Tap to walk · A: look and talk · ☰: menu" : "Arrows or click: walk · A: Enter/Space/Z · Menu: Esc"}
    </p>
  );
}

export function MenuButton({ hidden, onClick }: { hidden: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label="Open menu"
      onClick={(e) => {
        e.currentTarget.blur();
        onClick();
      }}
      className={`pixel-border-thin absolute top-3 right-3 z-10 cursor-pointer bg-paper px-2.5 py-1 font-pixel text-xl leading-none opacity-80 hover:opacity-100 pointer-coarse:opacity-45 ${
        hidden ? "hidden" : ""
      }`}
    >
      ☰
    </button>
  );
}

export const GAME_CSS = `
@keyframes tb-banner {
  0% { transform: translateX(calc(-100% - 1rem)); }
  12%, 85% { transform: translateX(0); }
  100% { transform: translateX(calc(-100% - 1rem)); }
}
.tb-banner { animation: tb-banner ${BANNER_MS}ms ease-out both; }
@keyframes tb-menu-pop {
  from { transform: translateY(24px); opacity: 0; }
  to { transform: translateY(0); opacity: 1; }
}
.menu-pop { animation: tb-menu-pop 160ms steps(4) both; }
@media (prefers-reduced-motion: reduce) { .tb-banner, .menu-pop { animation: none; } }
`;
