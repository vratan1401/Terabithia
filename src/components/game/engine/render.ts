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
