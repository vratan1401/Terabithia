// Tap/click to move: where a tap means to go, and following that path a step at a time. Pure.

import type { Dir, SceneMap } from "../types";
import { DELTA } from "./constants";
import { findPath, type Tile } from "./path";
import { isOpen } from "./position";
import type { Walker } from "./walker";

/** Tiles still to walk, then what to do on arrival. */
export type Route = {
  steps: Tile[];
  mark: Tile;
  then: { kind: "none" } | { kind: "warp"; dir: Dir } | { kind: "look"; at: Tile | null };
};

export const dirTo = (a: Tile, b: Tile): Dir | null =>
  b.x > a.x ? "right" : b.x < a.x ? "left" : b.y > a.y ? "down" : b.y < a.y ? "up" : null;

/**
 * The route for a tap on tile (tx, ty): doors are walked into, objects and zones looked at, walls
 * approached. Null when nothing reachable fits. (Tapping yourself is handled by the caller.)
 */
export function planRoute(scene: SceneMap, p: Tile, tx: number, ty: number): Route | null {
  const mark = { x: tx, y: ty };
  const warp = scene.warps.find((w) => w.x === tx && w.y === ty);
  const thing = scene.interactables.find((i) => i.x === tx && i.y === ty);
  const zone = scene.zones.find((z) => tx >= z.x && tx < z.x + z.w && ty >= z.y && ty < z.y + z.h);

  let goal: (x: number, y: number) => boolean;
  let then: Route["then"];
  if (warp) {
    // Door tiles are walls: stand just in front and push in. Open edge/mat warps: stand on them.
    const [dx, dy] = DELTA[warp.dir];
    const at = isOpen(scene, tx, ty) ? { x: tx, y: ty } : { x: tx - dx, y: ty - dy };
    goal = (x, y) => x === at.x && y === at.y;
    then = { kind: "warp", dir: warp.dir };
  } else if (thing) {
    goal = (x, y) => Math.abs(x - tx) + Math.abs(y - ty) === 1;
    then = { kind: "look", at: mark };
  } else if (zone) {
    goal = isOpen(scene, tx, ty) ? (x, y) => x === tx && y === ty : (x, y) => x >= zone.x && x < zone.x + zone.w && y >= zone.y && y < zone.y + zone.h;
    then = { kind: "look", at: null };
  } else if (isOpen(scene, tx, ty)) {
    goal = (x, y) => x === tx && y === ty;
    then = { kind: "none" };
  } else {
    // A wall, tree or water: get as close as the tile next to it.
    goal = (x, y) => Math.abs(x - tx) + Math.abs(y - ty) === 1;
    then = { kind: "none" };
  }
  const steps = findPath(scene, p, goal);
  return steps ? { steps, mark, then } : null;
}

/**
 * The direction the route wants this frame. Drops steps already taken (mutates `route.steps`).
 * `next` is what happens to the route: kept, dropped (knocked off the path, or arrived), or arrived
 * at something to look at (face `face` if set, then interact).
 */
export function routeDir(
  route: Route,
  p: Walker,
  now: number,
  gapMs: number,
): { dir: Dir | null; next: "keep" | "drop" | { look: Dir | null } } {
  while (route.steps.length && route.steps[0].x === p.x && route.steps[0].y === p.y) route.steps.shift();
  const step = route.steps[0];
  if (step) {
    const d = dirTo(p, step);
    if (d && Math.abs(step.x - p.x) + Math.abs(step.y - p.y) === 1) return { dir: d, next: "keep" };
    return { dir: null, next: "drop" }; // knocked off the path somehow: stop
  }
  if (route.then.kind === "warp") return { dir: route.then.dir, next: "keep" }; // keep walking into the door
  if (now - p.stepStart < gapMs) return { dir: null, next: "keep" }; // finish the last step first
  if (route.then.kind === "look") return { dir: null, next: { look: route.then.at && dirTo(p, route.then.at) } };
  return { dir: null, next: "drop" };
}
