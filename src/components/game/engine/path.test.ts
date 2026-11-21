import { describe, expect, it } from "vitest";
import type { SceneMap } from "../types";
import { findPath } from "./path";

/** A tiny scene from a picture: "#" = blocked. */
function grid(rows: string[]): SceneMap {
  const height = rows.length;
  const width = rows[0].length;
  return { id: "town", width, height, solid: rows.join("").split("").map((c) => c === "#") } as SceneMap;
}

describe("findPath", () => {
  const room = grid([
    ".....", //
    ".###.",
    "...#.",
    ".#...",
  ]);

  it("is empty when already on a goal", () => {
    expect(findPath(room, { x: 0, y: 0 }, (x, y) => x === 0 && y === 0)).toEqual([]);
  });

  it("finds a shortest route around walls (start excluded, goal included)", () => {
    const p = findPath(room, { x: 0, y: 2 }, (x, y) => x === 4 && y === 3)!;
    expect(p).toEqual([
      { x: 1, y: 2 },
      { x: 2, y: 2 },
      { x: 2, y: 3 },
      { x: 3, y: 3 },
      { x: 4, y: 3 },
    ]);
  });

  it("each step is one tile and never onto a wall", () => {
    const p = findPath(room, { x: 0, y: 3 }, (x, y) => x === 2 && y === 3)!;
    let at = { x: 0, y: 3 };
    for (const s of p) {
      expect(Math.abs(s.x - at.x) + Math.abs(s.y - at.y)).toBe(1);
      expect(room.solid[s.y * room.width + s.x]).toBe(false);
      at = s;
    }
  });

  it("stops at the nearest goal", () => {
    const p = findPath(room, { x: 0, y: 0 }, (x, y) => (x === 4 && y === 0) || (x === 1 && y === 0))!;
    expect(p).toEqual([{ x: 1, y: 0 }]);
  });

  it("is null when nothing is reachable", () => {
    expect(findPath(room, { x: 0, y: 0 }, (x, y) => x === 1 && y === 1)).toBeNull();
    const shut = grid([".#.", "##."]);
    expect(findPath(shut, { x: 0, y: 0 }, (x, y) => x === 2 && y === 1)).toBeNull();
  });
});
