// The canvas size and zoom: integer device-pixel scale, so the pixel art stays crisp.

import type { SceneMap } from "../types";
import { fitScale } from "./camera";

export type Viewport = {
  /** Device px per art px (0 right after a resize: recomputed on the next frame). */
  readonly scale: number;
  readonly dpr: number;
  /** Zoom for this scene; tells React (`onZoom`, CSS px per art px) only when it changes. */
  rescale(scene: SceneMap): void;
  disconnect(): void;
};

/** Sizes `canvas` (and the lighting buffer `fx`) to `root`, and keeps them sized. */
export function viewport(root: HTMLElement, canvas: HTMLCanvasElement, fx: HTMLCanvasElement, onZoom: (k: number) => void): Viewport {
  let scale = 1;
  let dpr = 1;
  const resize = () => {
    dpr = window.devicePixelRatio || 1;
    const w = root.clientWidth;
    const h = root.clientHeight;
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    fx.width = canvas.width;
    fx.height = canvas.height;
    scale = 0; // recomputed for the current scene on the next frame
  };
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(root);
  return {
    get scale() {
      return scale;
    },
    get dpr() {
      return dpr;
    },
    rescale(scene) {
      const want = fitScale(scene, canvas.width, canvas.height, dpr);
      if (want !== scale) {
        scale = want;
        onZoom(scale / dpr);
      }
    },
    disconnect: () => ro.disconnect(),
  };
}
