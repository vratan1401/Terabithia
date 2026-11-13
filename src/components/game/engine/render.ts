// Canvas helpers for the world: tileset loading, pre-baked map layers, and outdoor lighting.

import type { SceneMap, TileId } from "../types";
import { tintFor } from "./clock";

/** World pixels per tile (sprites are 16x16 too). */
export const T = 16;

export type Baked = { below: HTMLCanvasElement; above: HTMLCanvasElement | null };

const images = new Map<string, HTMLImageElement>();
const baked = new WeakMap<SceneMap, Baked>();

function tileset(url: string): HTMLImageElement {
  let img = images.get(url);
  if (!img) {
    img = new Image();
    img.decoding = "async";
    img.src = url;
    images.set(url, img);
  }
  return img;
}

const ready = (img: HTMLImageElement) => img.complete && img.naturalWidth > 0;

function paintLayer(g: CanvasRenderingContext2D, scene: SceneMap, img: HTMLImageElement, layer: TileId[]): number {
  const { tileSize: ts, columns } = scene.tileset;
  let drawn = 0;
  for (let i = 0; i < layer.length; i++) {
    const id = layer[i];
    if (id == null || id < 0) continue;
    const sx = (id % columns) * ts;
    const sy = Math.floor(id / columns) * ts;
    g.drawImage(img, sx, sy, ts, ts, (i % scene.width) * T, Math.floor(i / scene.width) * T, T, T);
    drawn++;
  }
  return drawn;
}

// Plain grass colours in the tileset, and the two darker meadow shades they become.
const GRASS = [
  [141, 196, 53],
  [132, 187, 44],
] as const;
const SHADE_MID = [0.81, 0.88, 0.95] as const;
const SHADE_DARK = [0.62, 0.76, 0.9] as const;

/** Small deterministic hash → [0,1), for organic, stable patch edges. */
const hash = (x: number, y: number) => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** Darken plain-grass pixels inside the scene's meadow patches (2px cells, soft stepped edges). */
function paintMeadows(g: CanvasRenderingContext2D, scene: SceneMap) {
  const blobs = scene.meadows;
  if (!blobs?.length) return;
  const w = scene.width * T;
  const h = scene.height * T;
  const data = g.getImageData(0, 0, w, h);
  const px = data.data;
  const CELL = 2;
  for (let cy = 0; cy < h; cy += CELL) {
    for (let cx = 0; cx < w; cx += CELL) {
      let v = 0;
      for (const b of blobs) {
        const dx = (cx + 1) / T - b.x;
        const dy = ((cy + 1) / T - b.y) * 1.2;
        v = Math.max(v, 1 - Math.hypot(dx, dy) / b.r);
      }
      if (v <= 0) continue;
      v += (hash(cx >> 1, cy >> 1) - 0.5) * 0.22;
      const f = v > 0.42 ? SHADE_DARK : v > 0.16 ? SHADE_MID : null;
      if (!f) continue;
      for (let y = cy; y < Math.min(cy + CELL, h); y++) {
        for (let x = cx; x < Math.min(cx + CELL, w); x++) {
          const i = (y * w + x) * 4;
          const isGrass = GRASS.some(
            ([r, gg, bb]) => Math.abs(px[i] - r) < 6 && Math.abs(px[i + 1] - gg) < 6 && Math.abs(px[i + 2] - bb) < 6,
          );
          if (!isGrass) continue;
          px[i] = Math.round(px[i] * f[0]);
          px[i + 1] = Math.round(px[i + 1] * f[1]);
          px[i + 2] = Math.round(px[i + 2] * f[2]);
        }
      }
    }
  }
  g.putImageData(data, 0, 0);
}

function bake(scene: SceneMap, img: HTMLImageElement): Baked {
  const make = () => {
    const c = document.createElement("canvas");
    c.width = scene.width * T;
    c.height = scene.height * T;
    const g = c.getContext("2d")!;
    g.imageSmoothingEnabled = false;
    return { c, g };
  };
  const below = make();
  paintLayer(below.g, scene, img, scene.layers.ground);
  paintMeadows(below.g, scene);
  paintLayer(below.g, scene, img, scene.layers.detail);
  const above = make();
  const any = paintLayer(above.g, scene, img, scene.layers.overhead) > 0;
  return { below: below.c, above: any ? above.c : null };
}

/**
 * The scene's pre-painted layers, or null until the tileset image has loaded.
 * `onReady` fires once when they become available (if they weren't already).
 */
export function bakedScene(scene: SceneMap, onReady: () => void): Baked | null {
  const hit = baked.get(scene);
  if (hit) return hit;
  const img = tileset(scene.tileset.image);
  const finish = () => {
    if (!baked.has(scene)) baked.set(scene, bake(scene, img));
    onReady();
  };
  if (ready(img)) {
    finish();
    return baked.get(scene)!;
  }
  img.addEventListener("load", finish, { once: true });
  return null;
}

/**
 * Outdoor time-of-day tint plus soft lamp glows. `ctx` and `fx` share the same
 * device-pixel size; the camera is (ox, oy) device pixels at integer `scale`.
 */
export function drawLighting(
  ctx: CanvasRenderingContext2D,
  fx: HTMLCanvasElement,
  scene: SceneMap,
  hour: number,
  scale: number,
  ox: number,
  oy: number,
) {
  if (scene.indoor) return;
  const tint = tintFor(hour);
  if (!tint) return;
  const [r, g, b] = tint.rgb;
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;

  if (!tint.lamps || scene.lights.length === 0) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = `rgba(${r},${g},${b},${tint.alpha})`;
    ctx.fillRect(0, 0, w, h);
    return;
  }

  // Darkness layer with soft holes punched out around each lamp.
  const f = fx.getContext("2d");
  if (!f) return;
  f.setTransform(1, 0, 0, 1, 0, 0);
  f.globalCompositeOperation = "source-over";
  f.clearRect(0, 0, w, h);
  f.fillStyle = `rgba(${r},${g},${b},${tint.alpha})`;
  f.fillRect(0, 0, w, h);
  f.globalCompositeOperation = "destination-out";
  f.setTransform(scale, 0, 0, scale, -ox, -oy);
  for (const l of scene.lights) {
    const cx = (l.x + 0.5) * T;
    const cy = (l.y + 0.5) * T;
    const rad = (l.radius ?? 3) * T;
    const grad = f.createRadialGradient(cx, cy, 0, cx, cy, rad);
    grad.addColorStop(0, "rgba(0,0,0,0.9)");
    grad.addColorStop(0.6, "rgba(0,0,0,0.45)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    f.fillStyle = grad;
    f.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
  }
  f.globalCompositeOperation = "source-over";

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(fx, 0, 0);

  // A warm, gentle glow on top.
  ctx.setTransform(scale, 0, 0, scale, -ox, -oy);
  ctx.globalCompositeOperation = "lighter";
  for (const l of scene.lights) {
    const cx = (l.x + 0.5) * T;
    const cy = (l.y + 0.5) * T;
    const rad = (l.radius ?? 3) * T * 0.6;
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
    grad.addColorStop(0, "rgba(255,190,110,0.22)");
    grad.addColorStop(1, "rgba(255,190,110,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
  }
  ctx.globalCompositeOperation = "source-over";
}
