// One frame of movement: a held key (or the tap-to-move route) becomes a step, a bump, or a warp. Pure,
// apart from mutating the engine state it's given.

import type { Dir, Warp } from "../types";
import { CHAIN_MS, DELTA, WARP_HOLD_MS } from "./constants";
import { isOpen } from "./position";
import { routeDir } from "./route";
import type { Engine } from "./state";
import { stepTo } from "./walker";

/** Walking into a door tile, or standing on an edge/mat warp and pushing on. */
export function warpFor(eng: Engine, dir: Dir, tx: number, ty: number): Warp | undefined {
  const { scene, player: p } = eng;
  return (
    scene.warps.find((w) => w.x === tx && w.y === ty && w.dir === dir) ??
    (isOpen(scene, tx, ty) ? undefined : scene.warps.find((w) => w.x === p.x && w.y === p.y && w.dir === dir))
  );
}

/** The direction to go this frame: keys / pad always win over a tap route. */
function wantedDir(eng: Engine, now: number, gapMs: number, onArrive: () => void): Dir | null {
  const held = eng.held[eng.held.length - 1];
  if (held) {
    eng.route = null;
    return held;
  }
  if (!eng.route) return null;
  const { dir, next } = routeDir(eng.route, eng.player, now, gapMs);
  if (next === "drop") eng.route = null;
  else if (next !== "keep") {
    eng.route = null;
    if (next.look) eng.player.dir = next.look;
    onArrive();
  }
  return dir;
}

/**
 * Advance the player (and pet) by one frame. `moved` = a step started (save the position);
 * `warp` = the door has been held long enough (go through it). `onArrive` = a tap route reached
 * something to look at.
 */
export function advance(eng: Engine, now: number, gapMs: number, onArrive: () => void): { moved: boolean; warp: Warp | null } {
  const p = eng.player;
  const dir = wantedDir(eng, now, gapMs, onArrive);
  if (!dir) {
    eng.warp = null;
    return { moved: false, warp: null };
  }
  if (now - p.stepStart < gapMs) return { moved: false, warp: null };
  const [dx, dy] = DELTA[dir];
  const tx = p.x + dx;
  const ty = p.y + dy;
  const w = warpFor(eng, dir, tx, ty);
  if (w) {
    p.dir = dir;
    if (!eng.warp || eng.warp.w !== w) eng.warp = { w, since: now };
    else if (now - eng.warp.since >= WARP_HOLD_MS) return { moved: false, warp: w };
    return { moved: false, warp: null };
  }
  eng.warp = null;
  if (!isOpen(eng.scene, tx, ty)) {
    p.dir = dir; // bump: just turn to face it
    return { moved: false, warp: null };
  }
  const fromX = p.x;
  const fromY = p.y;
  // Keep walking on one continuous timeline: if the last step only just ended, the next
  // starts exactly when it ended (not at this frame), so there's no stutter at each tile.
  const due = p.stepStart + gapMs;
  const start = now - due < CHAIN_MS ? due : now;
  stepTo(p, tx, ty, start);
  if (eng.pet) stepTo(eng.pet, fromX, fromY, start);
  eng.lastMoveAt = now;
  return { moved: true, warp: null };
}
