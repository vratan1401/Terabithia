// Where the player stands, kept per browser tab so app pages can send them back to the same spot.

import type { Dir, SceneId, SceneMap } from "../types";

export const POSITION_KEY = "terabithia.world.pos";
const GREETED_KEY = "terabithia.greeted";
const CONTROLS_KEY = "terabithia.controls.seen";
const WELCOME_KEY = "terabithia.welcome.started";

export type SavedPosition = { scene: SceneId; x: number; y: number; facing: Dir };

const DIRS: Dir[] = ["up", "down", "left", "right"];

export function isOpen(scene: SceneMap, x: number, y: number): boolean {
  if (!Number.isInteger(x) || !Number.isInteger(y)) return false;
  if (x < 0 || y < 0 || x >= scene.width || y >= scene.height) return false;
  return !scene.solid[y * scene.width + x];
}

export function savePosition(p: SavedPosition) {
  try {
    sessionStorage.setItem(POSITION_KEY, JSON.stringify(p));
  } catch {
    // storage blocked: nothing to remember
  }
}

/** The saved spot if it still makes sense on the current maps. */
export function loadPosition(scenes: Record<SceneId, SceneMap>): SavedPosition | null {
  try {
    const raw = sessionStorage.getItem(POSITION_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<SavedPosition>;
    const scene = typeof p.scene === "string" ? scenes[p.scene as SceneId] : undefined;
    if (!scene || typeof p.x !== "number" || typeof p.y !== "number") return null;
    if (!isOpen(scene, p.x, p.y)) return null;
    const facing = DIRS.includes(p.facing as Dir) ? (p.facing as Dir) : "down";
    return { scene: scene.id, x: p.x, y: p.y, facing };
  } catch {
    return null;
  }
}

function flag(store: () => Storage, key: string): { get(): boolean; set(): void } {
  return {
    get() {
      try {
        return store().getItem(key) === "1";
      } catch {
        return true; // can't remember, so don't nag
      }
    },
    set() {
      try {
        store().setItem(key, "1");
      } catch {
        // ignore
      }
    },
  };
}

/** Pip says hello once per browser session. */
export const greeted = flag(() => sessionStorage, GREETED_KEY);
/** The tiny controls hint shows on the first visit only. */
export const controlsSeen = flag(() => localStorage, CONTROLS_KEY);
/** The welcome walk was started on this device (so an unfinished one can offer to resume). */
export const welcomeStarted = flag(() => localStorage, WELCOME_KEY);
