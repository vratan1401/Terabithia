// Someone who walks the tile grid (the player, the pet): where they are, where they came from,
// and how far through the current step they are. Pure; `stepMs` 0 means instant (reduced motion).

import type { Dir, SceneMap } from "../types";
import { DELTA, OPPOSITE } from "./constants";
import { isOpen } from "./position";
import { T } from "./render";

export type Walker = { x: number; y: number; fromX: number; fromY: number; dir: Dir; stepStart: number; steps: number };

export const walker = (x: number, y: number, dir: Dir): Walker => ({ x, y, fromX: x, fromY: y, dir, stepStart: -1e9, steps: 0 });

/** The pet starts one tile behind the player (or on the same tile if that one is blocked). */
export function petBehind(scene: SceneMap, x: number, y: number, facing: Dir): Walker {
  const [dx, dy] = DELTA[OPPOSITE[facing]];
  return isOpen(scene, x + dx, y + dy) ? walker(x + dx, y + dy, facing) : walker(x, y, facing);
}

/** 0 → 1 through the current step. */
export const progress = (w: Walker, now: number, stepMs: number) => (stepMs === 0 ? 1 : Math.min(1, (now - w.stepStart) / stepMs));

/** Position in world pixels, part way between tiles while stepping. */
export function pos(w: Walker, now: number, stepMs: number) {
  const t = progress(w, now, stepMs);
  return { x: (w.fromX + (w.x - w.fromX) * t) * T, y: (w.fromY + (w.y - w.fromY) * t) * T };
}

/** Sprite frame: 0 standing, 1/2 alternate feet while moving. */
export function frameOf(w: Walker, now: number, stepMs: number): 0 | 1 | 2 {
  const moving = now - w.stepStart < Math.max(stepMs, 1) && (w.x !== w.fromX || w.y !== w.fromY);
  return moving ? (w.steps % 2 ? 1 : 2) : 0;
}

/** Start a step to (x, y) at `now`, turning to face the way it goes. */
export function stepTo(w: Walker, x: number, y: number, now: number) {
  w.fromX = w.x;
  w.fromY = w.y;
  if (x !== w.x || y !== w.y) {
    w.dir = x > w.x ? "right" : x < w.x ? "left" : y > w.y ? "down" : "up";
    w.steps++;
  }
  w.x = x;
  w.y = y;
  w.stepStart = now;
}
