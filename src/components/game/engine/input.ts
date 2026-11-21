// Keyboard, click/tap on the map, and the on-screen pad, turned into engine actions.

import type { RefObject } from "react";
import type { Dir } from "../types";
import { A_KEYS, B_KEYS, KEY_DIRS, MENU_KEYS, TAP_MS, TAP_SLOP } from "./constants";
import type { Pad, PadHandle } from "./GameDialog";
import { T } from "./render";
import { planRoute } from "./route";
import { free, type Engine, type UiFlags } from "./state";
import type { Viewport } from "./viewport";

/** Is something editable focused? Then the game leaves the keyboard alone. */
export function typingSomewhere() {
  const el = document.activeElement as HTMLElement | null;
  if (!el || el === document.body) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
}
/** A focused link/button should get its own Enter/Space. */
export function onNativeControl() {
  const tag = document.activeElement?.tagName;
  return tag === "A" || tag === "BUTTON" || tag === "SUMMARY";
}

const toPad = (key: string): Pad | null => {
  if (A_KEYS.has(key)) return "a";
  if (B_KEYS.has(key)) return "b";
  return KEY_DIRS[key] ?? null;
};

export function attachInput(d: {
  canvas: HTMLCanvasElement;
  eng: Engine;
  ui: UiFlags;
  view: Viewport;
  /** The open dialog or menu, which takes the keys while it's up. */
  padRef: RefObject<PadHandle | null>;
  toggleMenu: (open: boolean) => void;
  interact: () => void;
  setHint: (on: boolean) => void;
}) {
  const { canvas, eng, ui } = d;

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey || typingSomewhere()) return;
    if (A_KEYS.has(e.key) && onNativeControl()) return;
    const dir = KEY_DIRS[e.key];
    const known = dir || A_KEYS.has(e.key) || B_KEYS.has(e.key) || MENU_KEYS.has(e.key);
    if (!known) return;
    e.preventDefault(); // no page scroll / back navigation while playing
    d.setHint(false);
    if (eng.busy) return;

    if (ui.dialog || ui.menu) {
      if (ui.menu && (e.key === "m" || e.key === "M")) return d.toggleMenu(false);
      const pad = toPad(e.key);
      if (pad && !(pad === "a" && e.repeat)) d.padRef.current?.press(pad);
      return;
    }
    if (ui.touring) return; // between Pip's lines: the camera is gliding
    if (dir) {
      eng.route = null;
      if (!eng.held.includes(dir)) eng.held.push(dir);
    } else if (A_KEYS.has(e.key)) {
      if (!e.repeat) d.interact();
    } else if (MENU_KEYS.has(e.key)) {
      d.toggleMenu(true);
    }
  };
  const onKeyUp = (e: KeyboardEvent) => {
    const dir = KEY_DIRS[e.key];
    if (!dir) return;
    const i = eng.held.indexOf(dir);
    if (i >= 0) eng.held.splice(i, 1);
  };
  const clearKeys = () => {
    eng.held.length = 0;
    eng.warp = null;
  };

  /** Tap/click on the map: walk there (and into the door / up to the thing that was tapped). */
  const tapAt = (clientX: number, clientY: number) => {
    if (!free(eng, ui)) return;
    const rect = canvas.getBoundingClientRect();
    const { ox, oy, scale: sc } = eng.view;
    const wx = ((clientX - rect.left) * d.view.dpr + ox) / sc;
    const wy = ((clientY - rect.top) * d.view.dpr + oy) / sc;
    const tx = Math.floor(wx / T);
    const ty = Math.floor(wy / T);
    const { scene, player: p } = eng;
    if (tx < 0 || ty < 0 || tx >= scene.width || ty >= scene.height) return;
    d.setHint(false);
    eng.held.length = 0;
    // Tapped yourself: look at whatever is here / in front.
    if (tx === p.x && ty === p.y) {
      eng.route = null;
      d.interact();
      return;
    }
    eng.route = planRoute(scene, p, tx, ty);
  };

  let press: { id: number; x: number; y: number; at: number } | null = null;
  const onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, at: performance.now() };
  };
  const onPointerUp = (e: PointerEvent) => {
    const pr = press;
    press = null;
    if (!pr || pr.id !== e.pointerId) return;
    if (Math.hypot(e.clientX - pr.x, e.clientY - pr.y) > TAP_SLOP || performance.now() - pr.at > TAP_MS) return;
    tapAt(e.clientX, e.clientY);
  };

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", clearKeys);
  document.addEventListener("visibilitychange", clearKeys);
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointerup", onPointerUp);

  return {
    /** On-screen D-pad: `prev` let go, `next` pressed. */
    padDir(prev: Dir | null, next: Dir | null) {
      // Always let go, even mid-fade, so nothing stays "held".
      if (prev) {
        const i = eng.held.indexOf(prev);
        if (i >= 0) eng.held.splice(i, 1);
      }
      if (next) eng.route = null;
      if (next && !eng.busy && !eng.held.includes(next)) eng.held.push(next);
    },
    /** On-screen A button. */
    padA() {
      if (!free(eng, ui)) return;
      d.setHint(false);
      d.interact();
    },
    detach() {
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", clearKeys);
      document.removeEventListener("visibilitychange", clearKeys);
    },
  };
}
