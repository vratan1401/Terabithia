// Guards for the world's data. The snapshot pins every scene byte for byte (so refactoring the
// builder or tiles can't silently move a single tile); the rest checks the world hangs together.

import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { SceneId, SceneMap } from "../types";
import { findPath } from "../engine/path";
import { isOpen } from "../engine/position";
import { SCENES } from ".";

const scenes = Object.values(SCENES);
const inside = (s: SceneMap, x: number, y: number) => x >= 0 && y >= 0 && x < s.width && y < s.height;
const reachable = (s: SceneMap, goal: (x: number, y: number) => boolean) => findPath(s, s.spawn, goal) !== null;
const DELTA = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] } as const;

describe("scene data", () => {
  it("is unchanged (byte for byte)", () => {
    const digest = Object.fromEntries(
      scenes.map((s) => [s.id, createHash("sha256").update(JSON.stringify(s)).digest("hex")]),
    );
    expect(digest).toMatchSnapshot();
  });

  it("keeps the same warps, objects, zones, spawns and labels", () => {
    const outline = Object.fromEntries(
      scenes.map((s) => [
        s.id,
        {
          name: s.name,
          size: [s.width, s.height],
          indoor: s.indoor,
          spawn: s.spawn,
          warps: s.warps,
          interactables: s.interactables,
          zones: s.zones,
          labels: s.labels ?? [],
          lights: s.lights.length,
        },
      ]),
    );
    expect(outline).toMatchSnapshot();
  });

  it("has keys that match each scene's id", () => {
    for (const [id, s] of Object.entries(SCENES)) expect(s.id).toBe(id);
  });

  it("has layers and collision of the right size", () => {
    for (const s of scenes) {
      const n = s.width * s.height;
      expect(s.solid).toHaveLength(n);
      for (const layer of Object.values(s.layers)) expect(layer).toHaveLength(n);
    }
  });
});

describe("the world hangs together", () => {
  it("spawns on open tiles", () => {
    for (const s of scenes) expect(isOpen(s, s.spawn.x, s.spawn.y), s.id).toBe(true);
  });

  it("warps lead to real scenes and land on open tiles", () => {
    for (const s of scenes)
      for (const w of s.warps) {
        const to = SCENES[w.to as SceneId];
        expect(to, `${s.id} → ${w.to}`).toBeDefined();
        expect(isOpen(to, w.toX, w.toY), `${s.id} → ${w.to} (${w.toX},${w.toY})`).toBe(true);
      }
  });

  it("every door has a way back", () => {
    for (const s of scenes)
      for (const w of s.warps) {
        const back = SCENES[w.to].warps.filter((b) => b.to === s.id);
        expect(back.length, `${s.id} → ${w.to} has no warp back`).toBeGreaterThan(0);
      }
  });

  it("arriving through a door never lands on another warp tile facing back into it", () => {
    for (const s of scenes)
      for (const w of s.warps) {
        const to = SCENES[w.to];
        const bounce = to.warps.find((b) => b.x === w.toX && b.y === w.toY && b.dir === w.facing);
        expect(bounce, `${s.id} → ${w.to}`).toBeUndefined();
      }
  });

  it("every door can be walked to from spawn", () => {
    for (const s of scenes)
      for (const w of s.warps) {
        const [dx, dy] = DELTA[w.dir];
        // Door tiles are walls: stand in front and push in. Open edge/mat warps: stand on them.
        const at = isOpen(s, w.x, w.y) ? { x: w.x, y: w.y } : { x: w.x - dx, y: w.y - dy };
        expect(reachable(s, (x, y) => x === at.x && y === at.y), `${s.id} door (${w.x},${w.y})`).toBe(true);
      }
  });

  it("every object can be walked up to from spawn", () => {
    for (const s of scenes)
      for (const it of s.interactables) {
        expect(inside(s, it.x, it.y)).toBe(true);
        const ok = reachable(s, (x, y) => Math.abs(x - it.x) + Math.abs(y - it.y) === 1);
        expect(ok, `${s.id} object (${it.x},${it.y})`).toBe(true);
      }
  });

  it("every zone can be stood in from spawn", () => {
    for (const s of scenes)
      for (const z of s.zones) {
        const ok = reachable(s, (x, y) => x >= z.x && x < z.x + z.w && y >= z.y && y < z.y + z.h);
        expect(ok, `${s.id} zone (${z.x},${z.y})`).toBe(true);
      }
  });

  it("links to app pages only", () => {
    for (const s of scenes)
      for (const a of [...s.interactables.map((i) => i.action), ...s.zones.map((z) => z.action)])
        if (a.kind === "open") expect(a.href, s.id).toMatch(/^\/[a-z]/);
  });
});
