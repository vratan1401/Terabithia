import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { SceneId, SceneMap } from "../types";
import { SCENES } from "./scenes";
import { POSITION_KEY, controlsSeen, greeted, isOpen, loadPosition, savePosition, welcomeStarted } from "./position";

class MemoryStorage {
  data = new Map<string, string>();
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.data.set(k, String(v));
  }
  removeItem(k: string) {
    this.data.delete(k);
  }
}

const g = globalThis as unknown as { sessionStorage?: unknown; localStorage?: unknown };

beforeEach(() => {
  g.sessionStorage = new MemoryStorage();
  g.localStorage = new MemoryStorage();
});
afterEach(() => {
  delete g.sessionStorage;
  delete g.localStorage;
});

describe("isOpen", () => {
  const town = SCENES.town;
  it("is false off the map and for fractions", () => {
    expect(isOpen(town, -1, 0)).toBe(false);
    expect(isOpen(town, 0, town.height)).toBe(false);
    expect(isOpen(town, 1.5, 1)).toBe(false);
  });
  it("follows the collision grid", () => {
    expect(isOpen(town, town.spawn.x, town.spawn.y)).toBe(true);
    const i = town.solid.indexOf(true);
    expect(isOpen(town, i % town.width, Math.floor(i / town.width))).toBe(false);
  });
});

describe("saved position", () => {
  const scenes = SCENES as Record<SceneId, SceneMap>;
  it("round-trips", () => {
    const s = SCENES.house.spawn;
    savePosition({ scene: "house", x: s.x, y: s.y, facing: "left" });
    expect(loadPosition(scenes)).toEqual({ scene: "house", x: s.x, y: s.y, facing: "left" });
  });
  it("is null when nothing was saved, or it's garbage", () => {
    expect(loadPosition(scenes)).toBeNull();
    (g.sessionStorage as MemoryStorage).setItem(POSITION_KEY, "{not json");
    expect(loadPosition(scenes)).toBeNull();
  });
  it("rejects unknown scenes and blocked or missing tiles", () => {
    const put = (v: unknown) => (g.sessionStorage as MemoryStorage).setItem(POSITION_KEY, JSON.stringify(v));
    put({ scene: "moon", x: 1, y: 1, facing: "up" });
    expect(loadPosition(scenes)).toBeNull();
    const i = SCENES.town.solid.indexOf(true);
    put({ scene: "town", x: i % SCENES.town.width, y: Math.floor(i / SCENES.town.width), facing: "up" });
    expect(loadPosition(scenes)).toBeNull();
    put({ scene: "town", x: "3", y: 4 });
    expect(loadPosition(scenes)).toBeNull();
  });
  it("defaults a bad facing to down", () => {
    const s = SCENES.town.spawn;
    (g.sessionStorage as MemoryStorage).setItem(POSITION_KEY, JSON.stringify({ scene: "town", x: s.x, y: s.y, facing: "sideways" }));
    expect(loadPosition(scenes)?.facing).toBe("down");
  });
  it("survives blocked storage", () => {
    delete g.sessionStorage;
    expect(() => savePosition({ scene: "town", x: 1, y: 1, facing: "up" })).not.toThrow();
    expect(loadPosition(scenes)).toBeNull();
  });
});

describe("flags", () => {
  it("start unset and stay set", () => {
    for (const f of [greeted, controlsSeen, welcomeStarted]) {
      expect(f.get()).toBe(false);
      f.set();
      expect(f.get()).toBe(true);
    }
  });
  it("greeted is per tab (sessionStorage); the others per device (localStorage)", () => {
    greeted.set();
    controlsSeen.set();
    welcomeStarted.set();
    expect([...(g.sessionStorage as MemoryStorage).data.keys()]).toEqual(["terabithia.greeted"]);
    expect([...(g.localStorage as MemoryStorage).data.keys()].sort()).toEqual([
      "terabithia.controls.seen",
      "terabithia.welcome.started",
    ]);
  });
  it("count as set when storage is blocked (so nothing nags)", () => {
    delete g.sessionStorage;
    delete g.localStorage;
    expect(greeted.get()).toBe(true);
    expect(controlsSeen.get()).toBe(true);
  });
});
