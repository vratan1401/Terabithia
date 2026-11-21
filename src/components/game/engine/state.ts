// The world's live state, shared by the engine modules. One mutable object, owned by useGameEngine.

import type { Coat, Gender, Species } from "@/components/town/art";
import type { Dir, SceneMap, Warp } from "../types";
import type { Glide } from "./camera";
import type { Baked } from "./render";
import type { Route } from "./route";
import type { Walker } from "./walker";

export type Engine = {
  scene: SceneMap;
  baked: Baked | null;
  player: Walker;
  pet: Walker | null;
  held: Dir[]; // most recent last
  warp: { w: Warp; since: number } | null;
  lastMoveAt: number;
  busy: boolean; // fading / leaving: no input
  route: Route | null;
  /** Camera offset (device px) and scale from the last frame, to turn taps into tiles. */
  view: { ox: number; oy: number; scale: number };
  /** Camera centre (world px) drawn last frame. */
  focus: { x: number; y: number };
  glide: Glide | null;
};

/** UI that pauses the world, mirrored for the game loop (set synchronously, before React re-renders). */
export type UiFlags = { dialog: boolean; menu: boolean; touring: boolean };

/** Nothing on screen is waiting for the player: the world takes input. */
export const free = (eng: Engine, ui: UiFlags) => !eng.busy && !ui.dialog && !ui.menu && !ui.touring;

export type GamePet = { species: Species; coat: Coat; name: string | null } | null;
/** "new" = first visit (finishing saves the flag); "replay" = asked for from Options. */
export type WelcomeMode = "new" | "replay" | null;
/** How the player looks right now (the welcome walk can change it on the spot). */
export type Look = { gender: Gender; pet: GamePet; selfGuided: boolean };
