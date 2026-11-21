// The camera: zoom per scene, easing glides, and where the view sits over the map. Pure.

import type { SceneMap } from "../types";
import { MIN_COLS, MIN_ROWS, TILE_CSS, VIEW_COLS, VIEW_ROWS } from "./constants";
import { T } from "./render";

type Point = { x: number; y: number };

/** Camera easing towards a point (world px), or back to the player when `to` is null. */
export type Glide = { from: Point; to: Point | null; start: number; ms: number };

/**
 * Zoom (device px per art px) for a scene: the town shows a wide view; small rooms zoom in just
 * enough to fill the screen. Laptops see ~30x18 tiles; a phone in portrait ~11 across.
 */
export function fitScale(scene: SceneMap, canvasW: number, canvasH: number, dpr: number): number {
  const fitCols = Math.max(MIN_COLS, Math.round(canvasW / dpr / TILE_CSS));
  const fitRows = Math.max(MIN_ROWS, Math.round(canvasH / dpr / TILE_CSS));
  const cols = Math.min(VIEW_COLS, scene.width + 4, fitCols);
  const rows = Math.min(VIEW_ROWS, scene.height + 3, fitRows);
  return Math.max(1, Math.floor(Math.min(canvasW / (cols * T), canvasH / (rows * T))));
}

/** Snap to device pixels (not whole art pixels) so walking and the camera glide smoothly. */
export const snap = (v: number, scale: number) => Math.round(v * scale) / scale;

/** Ease in-out, 0 → 1. */
export const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/** A glide's tile → its centre in world px. */
export const tileCentre = (tile: Point): Point => ({ x: tile.x * T + T / 2, y: tile.y * T + T / 2 });

/**
 * Where the camera looks this frame: the player's centre, or part way along a glide.
 * `finished` = a glide back to the player has arrived (follow the player again).
 */
export function focusOn(player: Point, glide: Glide | null, now: number): { focus: Point; finished: boolean } {
  if (!glide) return { focus: player, finished: false };
  const t = glide.ms > 0 ? Math.min(1, (now - glide.start) / glide.ms) : 1;
  const e = easeInOut(t);
  const to = glide.to ?? player;
  return {
    focus: { x: glide.from.x + (to.x - glide.from.x) * e, y: glide.from.y + (to.y - glide.from.y) * e },
    finished: t >= 1 && !glide.to,
  };
}

/** Top-left of the view in device px: centred on the focus, clamped to the map; small maps are centred. */
export function viewOrigin(scene: SceneMap, focus: Point, canvasW: number, canvasH: number, scale: number) {
  const mapW = scene.width * T;
  const mapH = scene.height * T;
  const viewW = canvasW / scale;
  const viewH = canvasH / scale;
  const camX = mapW <= viewW ? (mapW - viewW) / 2 : Math.min(Math.max(focus.x - viewW / 2, 0), mapW - viewW);
  const camY = mapH <= viewH ? (mapH - viewH) / 2 : Math.min(Math.max(focus.y - viewH / 2, 0), mapH - viewH);
  return { ox: Math.round(camX * scale), oy: Math.round(camY * scale) };
}
