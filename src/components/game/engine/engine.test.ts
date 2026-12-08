// The world's rules, without a screen: walking, bumping, doors, tap routes, the camera.

import { describe, expect, it } from "vitest";
import type { SceneMap } from "../types";
import { easeInOut, fitScale, focusOn, viewOrigin } from "./camera";
import { STEP_MS, WARP_HOLD_MS } from "./constants";
import { actionHere, dialogFor, promptFor, sayDialog } from "./interact";
import { advance, warpFor } from "./movement";
import { planRoute, routeDir } from "./route";
import { SCENES } from "./scenes";
import type { Engine } from "./state";
import { frameOf, petBehind, pos, progress, stepTo, walker } from "./walker";

const town = SCENES.town;
const house = SCENES.house;

function engine(scene: SceneMap, x: number, y: number, dir: "up" | "down" | "left" | "right" = "down"): Engine {
  return {
    scene,
    baked: null,
    player: walker(x, y, dir),
    pet: null,
    held: [],
    warp: null,
    lastMoveAt: 0,
    busy: false,
    route: null,
    view: { ox: 0, oy: 0, scale: 1 },
    focus: { x: 0, y: 0 },
    glide: null,
  };
}
/** Run frames every 16ms until `until` or the time runs out; returns the time reached. */
function run(eng: Engine, from: number, ms: number, onArrive = () => {}, until?: () => boolean) {
  let warp = null;
  let t = from;
  for (; t <= from + ms && !warp && !(until?.()); t += 16) warp = advance(eng, t, STEP_MS, onArrive).warp;
  return { t, warp };
}

describe("walker", () => {
  it("steps, faces the way it goes and counts steps", () => {
    const w = walker(3, 3, "down");
    stepTo(w, 4, 3, 1000);
    expect(w).toMatchObject({ x: 4, y: 3, fromX: 3, fromY: 3, dir: "right", steps: 1, stepStart: 1000 });
    stepTo(w, 4, 3, 2000); // standing still doesn't turn or count
    expect(w).toMatchObject({ dir: "right", steps: 1 });
  });
  it("moves smoothly between tiles, instantly under reduced motion", () => {
    const w = walker(0, 0, "down");
    stepTo(w, 1, 0, 1000);
    expect(progress(w, 1000 + STEP_MS / 2, STEP_MS)).toBe(0.5);
    expect(pos(w, 1000 + STEP_MS / 2, STEP_MS)).toEqual({ x: 8, y: 0 });
    expect(pos(w, 1000, 0)).toEqual({ x: 16, y: 0 });
    expect(frameOf(w, 1001, STEP_MS)).toBe(1);
    expect(frameOf(w, 1000 + STEP_MS, STEP_MS)).toBe(0);
  });
  it("puts the pet behind the player, or on them when that's blocked", () => {
    const s = town.spawn;
    expect(petBehind(town, s.x, s.y, "down")).toMatchObject({ x: s.x, y: s.y - 1 });
    // House spawn faces up with the front door (a wall) behind.
    const h = house.spawn;
    const pet = petBehind(house, h.x, h.y, "down");
    expect([pet.x, pet.y]).toEqual(house.solid[(h.y - 1) * house.width + h.x] ? [h.x, h.y] : [h.x, h.y - 1]);
  });
});

describe("movement", () => {
  it("a held key walks, one tile per step", () => {
    const s = town.spawn;
    const eng = engine(town, s.x, s.y);
    eng.held.push("right");
    run(eng, 10_000, STEP_MS * 3 - 20);
    expect(eng.player.x).toBe(s.x + 3);
    expect(eng.lastMoveAt).toBeGreaterThan(0);
  });
  it("keys win over a tap route", () => {
    const s = town.spawn;
    const eng = engine(town, s.x, s.y);
    eng.route = planRoute(town, eng.player, s.x - 3, s.y);
    eng.held.push("right");
    advance(eng, 10_000, STEP_MS, () => {});
    expect(eng.route).toBeNull();
    expect(eng.player.x).toBe(s.x + 1);
  });
  it("bumping a wall turns without moving", () => {
    const i = house.solid.findIndex((b, n) => !b && house.solid[n - house.width]);
    const x = i % house.width;
    const y = Math.floor(i / house.width);
    const eng = engine(house, x, y, "down");
    eng.held.push("up");
    const r = advance(eng, 10_000, STEP_MS, () => {});
    expect(r).toEqual({ moved: false, warp: null });
    expect(eng.player).toMatchObject({ x, y, dir: "up" });
  });
  it("a door needs holding before it warps", () => {
    const door = town.warps.find((w) => w.to === "house")!;
    const eng = engine(town, door.x, door.y + 1, "up");
    expect(warpFor(eng, "up", door.x, door.y)).toBe(door);
    eng.held.push("up");
    expect(advance(eng, 10_000, STEP_MS, () => {}).warp).toBeNull();
    expect(eng.warp?.w).toBe(door);
    expect(advance(eng, 10_000 + WARP_HOLD_MS - 1, STEP_MS, () => {}).warp).toBeNull();
    expect(advance(eng, 10_000 + WARP_HOLD_MS, STEP_MS, () => {}).warp).toBe(door);
    eng.held.length = 0;
    advance(eng, 10_400, STEP_MS, () => {});
    expect(eng.warp).toBeNull(); // letting go resets the hold
  });
  it("the pet walks the player's exact path", () => {
    const s = town.spawn;
    const eng = engine(town, s.x, s.y, "right");
    eng.pet = walker(s.x - 1, s.y, "right");
    eng.held.push("right");
    advance(eng, 10_000, STEP_MS, () => {});
    expect([eng.pet.x, eng.pet.y]).toEqual([s.x, s.y]);
  });
});

describe("tap to move", () => {
  it("walks to an open tile", () => {
    const s = town.spawn;
    const eng = engine(town, s.x, s.y);
    const open = (x: number, y: number) => !town.solid[y * town.width + x];
    const [tx, ty] = [[s.x + 2, s.y + 1], [s.x - 2, s.y + 1], [s.x + 2, s.y - 1], [s.x - 2, s.y]].find(([x, y]) => open(x, y))!;
    eng.route = planRoute(town, eng.player, tx, ty);
    expect(eng.route?.then).toEqual({ kind: "none" });
    run(eng, 10_000, 3000, undefined, () => !eng.route);
    expect([eng.player.x, eng.player.y]).toEqual([tx, ty]);
  });
  it("walks into a tapped door and warps", () => {
    const door = town.warps.find((w) => w.to === "lab")!;
    const s = town.spawn;
    const eng = engine(town, s.x, s.y);
    eng.route = planRoute(town, eng.player, door.x, door.y);
    expect(eng.route?.then).toEqual({ kind: "warp", dir: door.dir });
    expect(run(eng, 10_000, 20_000).warp).toBe(door);
  });
  it("walks up to a tapped object, faces it and looks", () => {
    const thing = house.interactables.find((i) => i.action.kind === "open")!;
    const s = house.spawn;
    const eng = engine(house, s.x, s.y);
    let looked = 0;
    eng.route = planRoute(house, eng.player, thing.x, thing.y);
    run(eng, 10_000, 10_000, () => looked++, () => looked > 0);
    expect(looked).toBe(1);
    expect(actionHere(house, eng.player)).toBe(thing.action);
  });
  it("is null for an unreachable tap", () => {
    const i = town.solid.findIndex((b, n) => b && town.solid[n - 1] && town.solid[n + 1] && town.solid[n - town.width] && town.solid[n + town.width]);
    expect(planRoute(town, town.spawn, i % town.width, Math.floor(i / town.width))).toBeNull();
  });
  it("walks up to the Shaman and faces up, opening /shaman", () => {
    const s = town.spawn;
    const eng = engine(town, s.x, s.y);
    let looked = 0;
    eng.route = planRoute(town, eng.player, 22, 15);
    run(eng, 10_000, 10_000, () => looked++, () => looked > 0);
    expect(looked).toBe(1);
    expect([eng.player.x, eng.player.y, eng.player.dir]).toEqual([22, 16, "up"]);
    expect(actionHere(town, eng.player)).toEqual({
      kind: "open",
      href: "/shaman",
      prompt: "The Shaman opens one eye. Sit a while?",
    });
  });
  it("drops a route it's been knocked off", () => {
    const s = town.spawn;
    const eng = engine(town, s.x, s.y);
    const r = planRoute(town, eng.player, s.x + 3, s.y)!;
    eng.player.x += 5;
    expect(routeDir(r, eng.player, 10_000, STEP_MS)).toEqual({ dir: null, next: "drop" });
  });
});

describe("interactions", () => {
  it("objects in front, zones underfoot", () => {
    const zone = town.zones[0];
    const eng = engine(town, zone.x, zone.y);
    expect(actionHere(town, eng.player)).toBe(zone.action);
    expect(promptFor(zone.action)).toBe(zone.action.kind === "open" ? zone.action.prompt : "Look");
  });
  it("Pip's lines get Pip's name", () => {
    expect(sayDialog(["Pip: hi", "there"])).toEqual({ speaker: "Pip", lines: ["hi", "there"] });
    expect(sayDialog(["A TV."])).toEqual({ speaker: undefined, lines: ["A TV."] });
    expect(dialogFor({ kind: "open", href: "/house", prompt: "Open?" })).toEqual({ spec: { lines: ["Open?"], choice: true }, href: "/house" });
  });
});

describe("camera", () => {
  it("zooms by screen and scene", () => {
    expect(fitScale(town, 1280, 800, 1)).toBe(2);
    expect(fitScale(house, 1280, 800, 1)).toBe(4);
    expect(fitScale(town, 1170, 2532, 3)).toBe(6); // phone portrait: ~11 tiles across
  });
  it("glides with easing and hands back to the player", () => {
    expect([0, 0.25, 0.5, 1].map(easeInOut)).toEqual([0, 0.125, 0.5, 1]);
    const g = { from: { x: 0, y: 0 }, to: null, start: 0, ms: 100 };
    expect(focusOn({ x: 100, y: 0 }, g, 50)).toEqual({ focus: { x: 50, y: 0 }, finished: false });
    expect(focusOn({ x: 100, y: 0 }, g, 100)).toEqual({ focus: { x: 100, y: 0 }, finished: true });
  });
  it("clamps to the map and centres small maps", () => {
    expect(viewOrigin(town, { x: 0, y: 0 }, 1280, 800, 2)).toEqual({ ox: 0, oy: 0 });
    const h = viewOrigin(house, { x: 0, y: 0 }, 1280, 800, 4);
    expect(h.ox).toBeLessThan(0); // the room is narrower than the screen: centred
  });
});
