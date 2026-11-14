// Shortest walkable path on a scene's tile grid (breadth-first; maps are small).

import type { SceneMap } from "../types";
import { isOpen } from "./position";

export type Tile = { x: number; y: number };

const STEPS: [number, number][] = [
  [0, -1],
  [0, 1],
  [-1, 0],
  [1, 0],
];

/**
 * Tiles to walk through (start excluded) to reach the nearest tile where `isGoal` is true,
 * or null if none is reachable. Empty array = already standing on a goal.
 */
export function findPath(scene: SceneMap, from: Tile, isGoal: (x: number, y: number) => boolean): Tile[] | null {
  const w = scene.width;
  const prev = new Int32Array(w * scene.height).fill(-1);
  const start = from.y * w + from.x;
  prev[start] = start;
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const at = queue[head];
    const x = at % w;
    const y = (at - x) / w;
    if (isGoal(x, y)) {
      const path: Tile[] = [];
      for (let i = at; i !== start; i = prev[i]) path.push({ x: i % w, y: Math.floor(i / w) });
      return path.reverse();
    }
    for (const [dx, dy] of STEPS) {
      const nx = x + dx;
      const ny = y + dy;
      if (!isOpen(scene, nx, ny)) continue;
      const ni = ny * w + nx;
      if (prev[ni] !== -1) continue;
      prev[ni] = at;
      queue.push(ni);
    }
  }
  return null;
}
