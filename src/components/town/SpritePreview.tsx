"use client";

// Small animated previews of the town sprites, used on /settings.

import { useEffect, useRef } from "react";
import { drawPerson, drawPet, type Coat, type Dir, type Gender, type Species } from "./art";

const DIRS: Dir[] = ["down", "right", "up", "left"];

function useSpriteCanvas(scale: number, draw: (ctx: CanvasRenderingContext2D, t: number, still: boolean) => void) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawRef = useRef(draw);
  useEffect(() => {
    drawRef.current = draw;
  });

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dpr = window.devicePixelRatio || 1;
    const k = Math.max(1, Math.round(scale * dpr));
    canvas.width = 16 * k;
    canvas.height = 16 * k;
    canvas.style.width = `${(16 * k) / dpr}px`;
    canvas.style.height = `${(16 * k) / dpr}px`;
    let raf = 0;
    const frame = (now: number) => {
      ctx.setTransform(k, 0, 0, k, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, 16, 16);
      drawRef.current(ctx, now, still);
      raf = requestAnimationFrame(frame); // cheap: a 16x16 canvas; also picks up coat changes when still
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [scale]);

  return ref;
}

/** A character walking on the spot, turning every couple of seconds. */
export function CharacterPreview({ gender, scale = 4 }: { gender: Gender; scale?: number }) {
  const ref = useSpriteCanvas(scale, (ctx, t, still) => {
    const dir = still ? "down" : DIRS[Math.floor(t / 1600) % 4];
    const step = Math.floor(t / 180) % 4;
    const frame = still ? 0 : step === 1 ? 1 : step === 3 ? 2 : 0;
    drawPerson(ctx, gender, dir, frame, 0, 0);
  });
  return <canvas ref={ref} aria-hidden width={16 * scale} height={16 * scale} style={{ imageRendering: "pixelated", width: 16 * scale, height: 16 * scale }} />;
}

/** A pet trotting, then sitting for a moment. Redraws live as the coat changes. */
export function PetPreview({ species, coat, scale = 4 }: { species: Species; coat: Coat; scale?: number }) {
  const ref = useSpriteCanvas(scale, (ctx, t, still) => {
    const phase = Math.floor(t / 1800) % 3; // walk right, walk left, sit
    if (still || phase === 2) {
      drawPet(ctx, species, coat, "right", "sit", 0, 0, 0);
      return;
    }
    const step = Math.floor(t / 160) % 4;
    const frame = step === 1 ? 1 : step === 3 ? 2 : 0;
    drawPet(ctx, species, coat, phase === 0 ? "right" : "left", "walk", frame, 0, 0);
  });
  return <canvas ref={ref} aria-hidden width={16 * scale} height={16 * scale} style={{ imageRendering: "pixelated", width: 16 * scale, height: 16 * scale }} />;
}
