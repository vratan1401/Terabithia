// One frame on the canvas: backdrop, baked map layers, tap marker, door darkening, y-sorted sprites,
// overhead layer, time-of-day lighting; then the HTML overlays and the A-prompt text.

import { drawOtter, drawPerson, drawPet, drawShaman } from "@/components/town/art";
import { isNight } from "@/lib/theme";
import { focusOn, snap, viewOrigin } from "./camera";
import { istHour } from "./clock";
import { BACKDROP, PET_SIT_MS, WARP_HOLD_MS } from "./constants";
import { actionHere, promptFor } from "./interact";
import type { Overlays } from "./overlays";
import { T, drawLighting } from "./render";
import { free, type Engine, type Look, type UiFlags } from "./state";
import type { Viewport } from "./viewport";
import { frameOf, petBehind, pos, progress } from "./walker";

const HOUR_EVERY_MS = 30_000;

/**
 * Two sea otters, floating side by side, bobbing in place in open sea well clear of
 * the dock (tile x=28, y=33 — the dock planks run x=36..37). Fixed spot, no drifting,
 * so they never pass under or over the deck. Sprite: components/town/art.ts drawOtter.
 */
function drawOtters(ctx: CanvasRenderingContext2D, scene: { id: string }, now: number) {
  if (scene.id !== "town") return;
  const x = 28 * T;
  const y = 33 * T + Math.sin(now / 300) * 1;
  ctx.strokeStyle = "rgba(255,255,255,0.25)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(x, y + 6, 15, 3, 0, 0, Math.PI * 2);
  ctx.stroke();
  drawOtter(ctx, x - 13, y - 8, false, "#8a6039", "#e07a9b", "E");
  drawOtter(ctx, x + 1, y - 8, true, "#8a6039", "#6fb7e0", "V");
}

export function renderer(d: {
  ctx: CanvasRenderingContext2D;
  canvas: HTMLCanvasElement;
  /** Scratch canvas for the lighting pass. */
  fx: HTMLCanvasElement;
  eng: Engine;
  view: Viewport;
  stepMs: number;
  look: () => Look;
  ui: UiFlags;
  reducedMotion: boolean;
  overlays: Overlays;
}) {
  const { ctx, canvas, fx, eng, view, stepMs, reducedMotion } = d;
  let hour = istHour();
  let hourAt = 0;

  return (now: number) => {
    const { gender, pet } = d.look();
    // A companion picked (or dropped) on the fly joins (or leaves) right away.
    if (pet && !eng.pet) eng.pet = petBehind(eng.scene, eng.player.x, eng.player.y, eng.player.dir);
    else if (!pet && eng.pet) eng.pet = null;
    const { scene, player, pet: petW } = eng;
    view.rescale(scene);
    const { scale, dpr } = view;

    // ---- camera ----
    const pp = pos(player, now, stepMs);
    const px = snap(pp.x, scale);
    const py = snap(pp.y, scale);
    const { focus, finished } = focusOn({ x: px + T / 2, y: py + T / 2 }, eng.glide, now);
    if (finished) eng.glide = null; // back on the player: follow again
    eng.focus = focus;
    const { ox, oy } = viewOrigin(scene, focus, canvas.width, canvas.height, scale);
    eng.view = { ox, oy, scale };

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = BACKDROP;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, -ox, -oy);
    ctx.imageSmoothingEnabled = false;

    const baked = eng.baked;
    if (baked) ctx.drawImage(baked.below, 0, 0);
    drawOtters(ctx, scene, now);

    // Tap-to-move target: a soft pulsing outline.
    if (eng.route) {
      const { x, y } = eng.route.mark;
      const a = 0.45 + 0.35 * Math.sin(now / 160);
      ctx.strokeStyle = `rgba(255,250,240,${a})`;
      ctx.lineWidth = 1;
      ctx.strokeRect(x * T + 1.5, y * T + 1.5, T - 3, T - 3);
    }

    // The door darkens a little while the player holds into it.
    if (eng.warp) {
      const { w, since } = eng.warp;
      if (w.x !== player.x || w.y !== player.y) {
        ctx.fillStyle = `rgba(24,16,24,${Math.min(1, (now - since) / WARP_HOLD_MS) * 0.55})`;
        ctx.fillRect(w.x * T, w.y * T, T, T);
      }
    }

    // Sprites, back to front.
    const sprites: { y: number; draw: () => void }[] = [
      { y: py + 0.5, draw: () => drawPerson(ctx, gender, player.dir, frameOf(player, now, stepMs), px, py - 3) },
    ];
    for (const f of scene.figures ?? []) {
      const fx_ = snap(f.x * T, scale);
      const fy_ = snap(f.y * T, scale);
      const lift = reducedMotion ? 1 : 1 + Math.sin(now / 700) * 1.5;
      sprites.push({ y: fy_, draw: () => drawShaman(ctx, fx_, fy_, lift) });
    }
    if (pet && petW) {
      const qp = pos(petW, now, stepMs);
      const qx = snap(qp.x, scale);
      const qy = snap(qp.y, scale);
      const idle = now - eng.lastMoveAt > PET_SIT_MS && progress(petW, now, stepMs) >= 1;
      sprites.push({
        y: qy,
        draw: () => drawPet(ctx, pet.species, pet.coat, petW.dir, idle ? "sit" : "walk", frameOf(petW, now, stepMs), qx, qy),
      });
      d.overlays.petLabel(qx, qy, scale, dpr);
    }
    sprites.sort((a, b) => a.y - b.y).forEach((s) => s.draw());

    if (baked?.above) ctx.drawImage(baked.above, 0, 0);

    if (now - hourAt > HOUR_EVERY_MS) {
      hour = istHour();
      hourAt = now;
    }
    drawLighting(ctx, fx, scene, isNight() ? 22 : hour, scale, ox, oy); // night theme forces night
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // HTML overlays (labels, pet name, prompt) ride along with the camera.
    d.overlays.camera(ox, oy, dpr);
    d.overlays.bubble(px, py, scale, dpr);
    const a = free(eng, d.ui) ? actionHere(eng.scene, eng.player) : null;
    d.overlays.prompt(a ? promptFor(a) : null);
  };
}
