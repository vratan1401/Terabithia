// Scene changes and the moments around them: fades, the arrival banner, camera glides,
// leaving for an app page, and Rest (sign out).

import type { RefObject } from "react";
import type { Dir, SceneId, Warp } from "../types";
import { tileCentre } from "./camera";
import { BANNER_MS, FADE_MS, GLIDE_MS } from "./constants";
import type { Lifetime } from "./lifetime";
import { savePosition } from "./position";
import { bakedScene } from "./render";
import { SCENES } from "./scenes";
import type { Engine, GamePet } from "./state";
import { petBehind, walker } from "./walker";

/** Unique keys for dialogs/banners (two can open in the same millisecond). */
let keySeq = 0;
export const nextKey = () => ++keySeq;

export type Banner = { key: number; text: string };

export type Director = ReturnType<typeof director>;

export function director(d: {
  eng: Engine;
  life: Lifetime;
  reducedMotion: boolean;
  /** Read when entering a scene: does a pet come along? */
  pet: () => GamePet;
  fadeRef: RefObject<HTMLDivElement | null>;
  restRef: RefObject<HTMLFormElement | null>;
  setSceneId: (id: SceneId) => void;
  setBanner: (update: (b: Banner | null) => Banner | null) => void;
  /** Navigate to an app page (after the fade out). */
  leave: (href: string) => void;
}) {
  const { eng, life } = d;

  /** Remember where the player stands (per tab), so app pages can send them back here. */
  const save = () => {
    const p = eng.player;
    savePosition({ scene: eng.scene.id, x: p.x, y: p.y, facing: p.dir });
  };

  const enterScene = (id: SceneId, x: number, y: number, facing: Dir) => {
    const scene = SCENES[id];
    eng.scene = scene;
    eng.warp = null;
    eng.route = null;
    eng.player = walker(x, y, facing);
    eng.pet = d.pet() ? petBehind(scene, x, y, facing) : null;
    eng.baked = bakedScene(scene, () => {
      if (!life.cancelled && eng.scene === scene) eng.baked = bakedScene(scene, () => {});
    });
    d.setSceneId(id);
    save();
  };

  /** Give the tile images a moment to load before fading in. */
  const waitForTiles = async (maxMs: number) => {
    for (let t = 0; t < maxMs && !eng.baked && !life.cancelled; t += 50) await life.sleep(50);
  };

  const fade = (to: 0 | 1) =>
    new Promise<void>((res) => {
      const el = d.fadeRef.current;
      if (!el) return res();
      const ms = d.reducedMotion ? 120 : FADE_MS;
      el.style.transition = `opacity ${ms}ms linear`;
      el.style.opacity = String(to);
      life.later(res, ms + 20);
    });

  const showBanner = (text: string) => {
    const key = nextKey();
    d.setBanner(() => ({ key, text }));
    life.later(() => d.setBanner((b) => (b?.key === key ? null : b)), BANNER_MS);
  };

  /** Ease the camera to a tile (or back to the player with null) and wait until it arrives. */
  const glideTo = (tile: { x: number; y: number } | null) => {
    const ms = d.reducedMotion ? 0 : GLIDE_MS;
    eng.glide = { from: { ...eng.focus }, to: tile ? tileCentre(tile) : null, start: performance.now(), ms };
    return life.sleep(ms + 60);
  };

  const doWarp = async (w: Warp) => {
    if (!SCENES[w.to]) return;
    eng.busy = true;
    eng.warp = null;
    await fade(1);
    if (life.cancelled) return;
    enterScene(w.to, w.toX, w.toY, w.facing);
    await waitForTiles(700);
    if (life.cancelled) return;
    await fade(0);
    eng.busy = false;
    showBanner(eng.scene.name);
  };

  /** Leave for an app page. */
  const go = async (href: string) => {
    if (eng.busy) return;
    eng.busy = true;
    eng.held.length = 0;
    save();
    await fade(1);
    if (!life.cancelled) d.leave(href);
  };

  /** Rest = sign out (a POST form, so it works like the plain-mode button). */
  const rest = async () => {
    if (eng.busy) return;
    eng.busy = true;
    save();
    await fade(1);
    d.restRef.current?.requestSubmit();
  };

  return { save, enterScene, waitForTiles, fade, showBanner, glideTo, doWarp, go, rest };
}
