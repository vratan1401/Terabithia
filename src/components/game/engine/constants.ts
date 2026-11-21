// Timings, view sizes and key maps for the world. Plain values, shared by the engine modules.

import type { Dir } from "../types";

export const STEP_MS = 170;
export const REDUCED_GAP_MS = 150; // minimum gap between instant steps
export const WARP_HOLD_MS = 300;
export const PET_SIT_MS = 1200;
/** A held direction continues the walk seamlessly if the next step is due within this long. */
export const CHAIN_MS = 50;
export const FADE_MS = 260;
export const BANNER_MS = 2200;
export const GLIDE_MS = 900;
/** Show at least this many tiles; the integer (device-pixel) scale is the largest that fits them. */
export const VIEW_COLS = 30;
export const VIEW_ROWS = 18;
/** On small screens show fewer tiles so they stay at least about this big (CSS px), never fewer than MIN_*. */
export const TILE_CSS = 34;
export const MIN_COLS = 10;
export const MIN_ROWS = 8;
export const BACKDROP = "#181018";
/** A press that moved less than this (CSS px) and lasted under TAP_MS counts as a tap. */
export const TAP_SLOP = 12;
export const TAP_MS = 600;

export const KEY_DIRS: Record<string, Dir> = {
  ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
  w: "up", s: "down", a: "left", d: "right",
  W: "up", S: "down", A: "left", D: "right",
};
export const A_KEYS = new Set(["Enter", " ", "z", "Z"]);
export const B_KEYS = new Set(["x", "X", "Backspace", "Escape"]);
export const MENU_KEYS = new Set(["Escape", "m", "M"]);
export const DELTA: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
export const OPPOSITE: Record<Dir, Dir> = { up: "down", down: "up", left: "right", right: "left" };
