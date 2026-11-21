// The HTML layers over the canvas (map labels, pet name, the A-prompt bubble) follow the camera.
// Written straight to the DOM each frame; React only hears about the prompt text when it changes.

import type { RefObject } from "react";
import { T } from "./render";

export function overlays(d: {
  world: RefObject<HTMLDivElement | null>;
  petLabel: RefObject<HTMLDivElement | null>;
  bubble: RefObject<HTMLDivElement | null>;
  setPrompt: (text: string | null) => void;
}) {
  let lastWorld = "";
  let lastPrompt: string | null = null;
  return {
    /** The pet's name, under the pet (world px, snapped). */
    petLabel(qx: number, qy: number, scale: number, dpr: number) {
      const label = d.petLabel.current;
      if (!label) return;
      label.style.left = `${((qx + T / 2) * scale) / dpr}px`;
      label.style.top = `${((qy + T + 1) * scale) / dpr}px`;
    },
    /** Labels, pet name and bubble all live in one layer that moves with the camera. */
    camera(ox: number, oy: number, dpr: number) {
      const world = d.world.current;
      const t = `translate(${-ox / dpr}px, ${-oy / dpr}px)`;
      if (world && t !== lastWorld) {
        world.style.transform = t;
        lastWorld = t;
      }
    },
    /** The A-prompt bubble, above the player's head. */
    bubble(px: number, py: number, scale: number, dpr: number) {
      const el = d.bubble.current;
      if (!el) return;
      el.style.left = `${((px + T / 2) * scale) / dpr}px`;
      el.style.top = `${((py - 4) * scale) / dpr}px`;
    },
    prompt(text: string | null) {
      if (text === lastPrompt) return;
      lastPrompt = text;
      d.setPrompt(text);
    },
  };
}

export type Overlays = ReturnType<typeof overlays>;
