"use client";

// The full-screen world. A small hand-rolled tile engine:
// - tile-grid movement with smooth step interpolation (instant under reduced motion), last key wins
// - camera follows the player, clamped to the map; small maps are centred
// - GBA-style warps: walk into a door holding the direction; after ~300ms, fade → next scene
// - A (Enter/Space/Z) on objects/zones, typewriter dialog, Start menu (Esc/M)
// - optional pet that walks the player's exact path one tile behind and sits when idle
// - outdoor time-of-day tint (IST) with lamp glow
// - tap/click to move: shortest path to the tapped tile; doors are walked into, objects looked at
// - Pip's welcome walk for first visits: dialogs + camera glides to each place (see welcome.ts)

import Link from "next/link";
import { FarmOverlay } from "@/components/SaveButton";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { drawPerson, drawPet, type Coat, type Gender, type Species } from "@/components/town/art";
import type { Dir, SceneId, SceneMap, Warp } from "../types";
import { saveWelcomeChoice, finishWelcome, type WelcomeChoice } from "@/app/(game)/actions";
import { RETURN_AFTER_DAYS } from "@/lib/dates";
import { PET_COATS } from "@/lib/pets";
import { countsLine, greetingFor, istHour, type Counts } from "./clock";
import { GameDialog, type DialogSpec, type Pad, type PadHandle } from "./GameDialog";
import { menuEntries, type MenuEntry } from "./menu";
import { useNight } from "@/components/ThemeToggle";
import { isNight, setNight } from "@/lib/theme";
import { controlsSeen, greeted, loadPosition, savePosition, welcomeStarted } from "./position";
import { T, bakedScene, drawLighting } from "./render";
import { fitScale, focusOn, snap, tileCentre, viewOrigin } from "./camera";
import {
  A_KEYS,
  BACKDROP,
  BANNER_MS,
  B_KEYS,
  FADE_MS,
  GLIDE_MS,
  KEY_DIRS,
  MENU_KEYS,
  PET_SIT_MS,
  REDUCED_GAP_MS,
  STEP_MS,
  TAP_MS,
  TAP_SLOP,
  WARP_HOLD_MS,
} from "./constants";
import { actionHere, dialogFor, promptFor } from "./interact";
import { advance } from "./movement";
import { planRoute } from "./route";
import type { Engine } from "./state";
import { frameOf, petBehind, pos, progress, walker } from "./walker";
import { SCENES } from "./scenes";
import { StartMenu } from "./StartMenu";
import { TouchPad } from "./TouchPad";
import { WELCOME, welcomeBackLines } from "./welcome";

export type GamePet = { species: Species; coat: Coat; name: string | null } | null;
/** "new" = first visit (finishing saves the flag); "replay" = asked for from Options. */
export type WelcomeMode = "new" | "replay" | null;

/** Is something editable focused? Then the game leaves the keyboard alone. */
function typingSomewhere() {
  const el = document.activeElement as HTMLElement | null;
  if (!el || el === document.body) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
}
/** A focused link/button should get its own Enter/Space. */
function onNativeControl() {
  const tag = document.activeElement?.tagName;
  return tag === "A" || tag === "BUTTON" || tag === "SUMMARY";
}

/** Unique keys for dialogs/banners (two can open in the same millisecond). */
let keySeq = 0;
const nextKey = () => ++keySeq;

export function Game({
  gender,
  pet,
  selfGuided,
  counts,
  needsCharacter,
  welcome,
  awayDays,
}: {
  gender: Gender;
  pet: GamePet;
  selfGuided: boolean;
  counts: Counts;
  needsCharacter: boolean;
  welcome: WelcomeMode;
  /** Days since the last visit (IST), or null if unknown/first visit. */
  awayDays: number | null;
}) {
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const petLabelRef = useRef<HTMLDivElement>(null);
  const promptRef = useRef<HTMLDivElement>(null);
  const fadeRef = useRef<HTMLDivElement>(null);
  const restRef = useRef<HTMLFormElement>(null);
  const padRef = useRef<PadHandle>(null);
  const lastPad = useRef<Dir | null>(null);

  const [sceneId, setSceneId] = useState<SceneId | null>(null);
  const [k, setK] = useState(1); // CSS px per world px
  const [reduced, setReduced] = useState(false);
  const [touch, setTouch] = useState(false);
  const [dialog, setDialog] = useState<{
    key: number;
    spec: DialogSpec;
    href?: string;
    resolve?: (choice: number) => void;
  } | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [banner, setBanner] = useState<{ key: number; text: string } | null>(null);
  const [prompt, setPrompt] = useState<string | null>(null);
  const [hint, setHint] = useState(false);
  const [leaving, setLeaving] = useState(false);

  // How the player looks right now. Starts from the server, but the welcome walk can change it
  // on the spot; fresh server props (after any save) take over again.
  type Look = { gender: Gender; pet: GamePet; selfGuided: boolean };
  const propsKey = JSON.stringify([gender, pet, selfGuided]);
  const [live, setLive] = useState<Look & { key: string }>({ gender, pet, selfGuided, key: propsKey });
  if (live.key !== propsKey) setLive({ gender, pet, selfGuided, key: propsKey });
  const liveRef = useRef<Look>(live);
  useEffect(() => {
    liveRef.current = live;
  }, [live]);
  // Read once when the world starts; later prop changes (server refreshes) must not restart it.
  const initRef = useRef({ counts, needsCharacter, welcome, awayDays });

  // Mirrors of UI state for the game loop (set synchronously, before React re-renders).
  const ui = useRef({ dialog: false, menu: false, touring: false });
  const api = useRef<{
    go(href: string): void;
    rest(): void;
    /** On-screen D-pad / A button (touch screens). */
    padDir(prev: Dir | null, next: Dir | null): void;
    padA(): void;
  } | null>(null);

  const openDialog = useCallback((spec: DialogSpec, href?: string, resolve?: (choice: number) => void) => {
    ui.current.dialog = true;
    setPrompt(null);
    setDialog({ key: nextKey(), spec, href, resolve });
  }, []);
  const closeDialog = useCallback((choice: number, href?: string, resolve?: (choice: number) => void) => {
    ui.current.dialog = false;
    setDialog(null);
    if (resolve) resolve(choice);
    else if (choice === 0 && href) api.current?.go(href);
  }, []);
  const toggleMenu = useCallback((open: boolean) => {
    ui.current.menu = open;
    if (open) setPrompt(null);
    setMenuOpen(open);
  }, []);
  const chooseMenu = useCallback(
    (e: MenuEntry) => {
      toggleMenu(false);
      if (e.id === "theme") setNight(!isNight());
      else if (e.href) api.current?.go(e.href);
      else
        openDialog(
          { speaker: "Pip", lines: ["Resting will log you out. You can come back any time with a new sign-in link.", "Log out and rest for now?"], choice: true },
          undefined,
          (i) => {
            if (i === 0) api.current?.rest();
          },
        );
    },
    [toggleMenu, openDialog],
  );

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!root || !canvas || !ctx) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setReduced(reducedMotion);
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    setTouch(coarse);
    const stepMs = reducedMotion ? 0 : STEP_MS;
    const gapMs = reducedMotion ? REDUCED_GAP_MS : STEP_MS;
    let cancelled = false;
    const timers = new Set<number>();
    const later = (fn: () => void, ms: number) => {
      const id = window.setTimeout(() => {
        timers.delete(id);
        fn();
      }, ms);
      timers.add(id);
    };
    const sleep = (ms: number) => new Promise<void>((res) => later(res, ms));

    // ---- sizing: integer device-pixel scale, crisp ----
    const fx = document.createElement("canvas");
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
    /** Zoom per scene (see camera.ts); React hears about it only when it changes. */
    const rescale = (scene: SceneMap) => {
      const want = fitScale(scene, canvas.width, canvas.height, dpr);
      if (want !== scale) {
        scale = want;
        setK(scale / dpr);
      }
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(root);

    // ---- scenes ----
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
      eng.pet = liveRef.current.pet ? petBehind(scene, x, y, facing) : null;
      eng.baked = bakedScene(scene, () => {
        if (!cancelled && eng.scene === scene) eng.baked = bakedScene(scene, () => {});
      });
      setSceneId(id);
      save();
    };
    const waitForTiles = async (maxMs: number) => {
      for (let t = 0; t < maxMs && !eng.baked && !cancelled; t += 50) await sleep(50);
    };

    const fade = (to: 0 | 1) =>
      new Promise<void>((res) => {
        const el = fadeRef.current;
        if (!el) return res();
        const ms = reducedMotion ? 120 : FADE_MS;
        el.style.transition = `opacity ${ms}ms linear`;
        el.style.opacity = String(to);
        later(res, ms + 20);
      });
    const showBanner = (text: string) => {
      const key = nextKey();
      setBanner({ key, text });
      later(() => setBanner((b) => (b?.key === key ? null : b)), BANNER_MS);
    };

    const start = loadPosition(SCENES);
    const first = start ?? { scene: "town" as SceneId, ...SCENES.town.spawn };
    const eng: Engine = {
      scene: SCENES[first.scene],
      baked: null,
      player: walker(first.x, first.y, first.facing),
      pet: null,
      held: [],
      warp: null,
      lastMoveAt: 0,
      busy: true,
      focus: { x: 0, y: 0 },
      glide: null,
      route: null,
      view: { ox: 0, oy: 0, scale: 1 },
    };
    enterScene(first.scene, first.x, first.y, first.facing);

    // ---- Pip's welcome walk ----
    const ask = (lines: string[], options?: string[]) =>
      new Promise<number>((res) => {
        if (cancelled) return res(-1);
        openDialog({ speaker: "Pip", lines, options }, undefined, res);
      });
    /** Ease the camera to a tile (or back to the player with null) and wait until it arrives. */
    const glideTo = (tile: { x: number; y: number } | null) => {
      const ms = reducedMotion ? 0 : GLIDE_MS;
      eng.glide = {
        from: { ...eng.focus },
        to: tile ? tileCentre(tile) : null,
        start: performance.now(),
        ms,
      };
      return sleep(ms + 60);
    };
    const setLook = (patch: Partial<Look>) => {
      liveRef.current = { ...liveRef.current, ...patch };
      setLive((l) => ({ ...l, ...patch }));
    };
    const saveChoice = async (c: WelcomeChoice) => {
      try {
        await saveWelcomeChoice(c);
      } catch {
        await ask([WELCOME.saveFailed]);
      }
    };

    const runWelcome = async (mode: "new" | "replay") => {
      ui.current.touring = true;
      eng.held.length = 0;
      greeted.set();
      controlsSeen.set();
      const resumed = mode === "new" && welcomeStarted.get();
      welcomeStarted.set();
      const finish = async () => {
        ui.current.touring = false;
        if (mode === "new") await finishWelcome().catch(() => {}); // worst case: Pip offers again next time
      };

      // The walk happens in town.
      if (eng.scene.id !== "town") {
        eng.busy = true;
        await fade(1);
        if (cancelled) return;
        const s = SCENES.town.spawn;
        enterScene("town", s.x, s.y, s.facing);
        await waitForTiles(700);
        await fade(0);
        eng.busy = false;
        showBanner(eng.scene.name);
      }

      const go = await ask(resumed ? WELCOME.resume : WELCOME.hello, WELCOME.helloOptions);
      if (cancelled) return;
      if (go !== 0) {
        await ask(WELCOME.skipped);
        return finish();
      }

      if (mode === "new") {
        if (!liveRef.current.gender) {
          const i = await ask(WELCOME.character.lines, WELCOME.character.options);
          if (i === 0 || i === 1) {
            const g = i === 0 ? "girl" : "boy";
            setLook({ gender: g });
            await saveChoice({ kind: "character", value: g });
          }
        }
        if (!liveRef.current.pet) {
          const i = await ask(WELCOME.pet.lines, WELCOME.pet.options);
          if (i === 0 || i === 1) {
            const species = i === 0 ? "cat" : "dog";
            const { key, base, accent, belly } = PET_COATS[species][0];
            setLook({ pet: { species, coat: { key, base, accent, belly }, name: null } });
            await saveChoice({ kind: "pet", value: species });
            await ask([WELCOME.pet.named]);
          }
        }
        const m = await ask(WELCOME.mode.lines, WELCOME.mode.options);
        const value = m === 0 ? "therapist" : m === 1 ? "self" : null;
        if (value && (value === "self") !== liveRef.current.selfGuided) {
          setLook({ selfGuided: value === "self" });
          await saveChoice({ kind: "mode", value });
        }
        if (cancelled) return;
      }

      await ask(coarse ? WELCOME.controlsTouch : WELCOME.controls);
      for (const stop of WELCOME.stops) {
        if (cancelled) return;
        await glideTo(stop);
        showBanner(stop.name);
        await ask(stop.lines(liveRef.current.selfGuided));
      }
      if (cancelled) return;
      await glideTo(null);
      await ask(WELCOME.extras);
      await ask(WELCOME.farewell);
      await finish();
    };

    const intro = async () => {
      await waitForTiles(700);
      if (cancelled) return;
      await fade(0);
      if (cancelled) return;
      eng.busy = false;
      showBanner(eng.scene.name);
      const { welcome, awayDays, counts, needsCharacter } = initRef.current;
      if (welcome) {
        // Don't replay on refresh.
        if (welcome === "replay") window.history.replaceState(null, "", "/");
        later(() => void runWelcome(welcome), reducedMotion ? 0 : 400);
        return;
      }
      if (!controlsSeen.get()) {
        controlsSeen.set();
        setHint(true);
        later(() => setHint(false), 9000);
      }
      if (!greeted.get()) {
        greeted.set();
        const self = liveRef.current.selfGuided;
        const back = awayDays !== null && awayDays >= RETURN_AFTER_DAYS;
        const lines = back
          ? [...welcomeBackLines(awayDays), countsLine(counts, self)]
          : [greetingFor(istHour()), countsLine(counts, self)];
        if (needsCharacter && !liveRef.current.gender)
          lines.push("Psst, you can choose how you look (and bring a cat or dog along) in Options. Press Esc for the menu.");
        later(() => openDialog({ speaker: "Pip", lines }), reducedMotion ? 0 : 400);
      }
    };
    void intro();

    const doWarp = async (w: Warp) => {
      if (!SCENES[w.to]) return;
      eng.busy = true;
      eng.warp = null;
      await fade(1);
      if (cancelled) return;
      enterScene(w.to, w.toX, w.toY, w.facing);
      await waitForTiles(700);
      if (cancelled) return;
      await fade(0);
      eng.busy = false;
      showBanner(eng.scene.name);
    };

    api.current = {
      go: async (href: string) => {
        if (eng.busy) return;
        eng.busy = true;
        eng.held.length = 0;
        save();
        await fade(1);
        if (!cancelled) {
          setLeaving(true);
          router.push(href);
        }
      },
      rest: async () => {
        if (eng.busy) return;
        eng.busy = true;
        save();
        await fade(1);
        restRef.current?.requestSubmit();
      },
      padDir: (prev, next) => {
        // Always let go, even mid-fade, so nothing stays "held".
        if (prev) {
          const i = eng.held.indexOf(prev);
          if (i >= 0) eng.held.splice(i, 1);
        }
        if (next) eng.route = null;
        if (next && !eng.busy && !eng.held.includes(next)) eng.held.push(next);
      },
      padA: () => {
        if (eng.busy || ui.current.dialog || ui.current.menu || ui.current.touring) return;
        setHint(false);
        interact();
      },
    };

    // ---- interactions ----
    const interact = () => {
      const a = actionHere(eng.scene, eng.player);
      if (!a) return;
      const { spec, href } = dialogFor(a);
      openDialog(spec, href);
    };

    // ---- input ----
    const toPad = (key: string): Pad | null => {
      if (A_KEYS.has(key)) return "a";
      if (B_KEYS.has(key)) return "b";
      return KEY_DIRS[key] ?? null;
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || typingSomewhere()) return;
      if (A_KEYS.has(e.key) && onNativeControl()) return;
      const dir = KEY_DIRS[e.key];
      const known = dir || A_KEYS.has(e.key) || B_KEYS.has(e.key) || MENU_KEYS.has(e.key);
      if (!known) return;
      e.preventDefault(); // no page scroll / back navigation while playing
      setHint(false);
      if (eng.busy) return;

      if (ui.current.dialog || ui.current.menu) {
        if (ui.current.menu && (e.key === "m" || e.key === "M")) return toggleMenu(false);
        const pad = toPad(e.key);
        if (pad && !(pad === "a" && e.repeat)) padRef.current?.press(pad);
        return;
      }
      if (ui.current.touring) return; // between Pip's lines: the camera is gliding
      if (dir) {
        eng.route = null;
        if (!eng.held.includes(dir)) eng.held.push(dir);
      } else if (A_KEYS.has(e.key)) {
        if (!e.repeat) interact();
      } else if (MENU_KEYS.has(e.key)) {
        toggleMenu(true);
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
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", clearKeys);
    document.addEventListener("visibilitychange", clearKeys);

    // ---- movement ----
    /** Tap/click on the map: walk there (and into the door / up to the thing that was tapped). */
    const tapAt = (clientX: number, clientY: number) => {
      if (eng.busy || ui.current.dialog || ui.current.menu || ui.current.touring) return;
      const rect = canvas.getBoundingClientRect();
      const { ox, oy, scale: sc } = eng.view;
      const wx = ((clientX - rect.left) * dpr + ox) / sc;
      const wy = ((clientY - rect.top) * dpr + oy) / sc;
      const tx = Math.floor(wx / T);
      const ty = Math.floor(wy / T);
      const { scene, player: p } = eng;
      if (tx < 0 || ty < 0 || tx >= scene.width || ty >= scene.height) return;
      setHint(false);
      eng.held.length = 0;

      // Tapped yourself: look at whatever is here / in front.
      if (tx === p.x && ty === p.y) {
        eng.route = null;
        interact();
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
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointerup", onPointerUp);

    const update = (now: number) => {
      const { moved, warp } = advance(eng, now, gapMs, interact);
      if (moved) save();
      if (warp) void doWarp(warp);
    };

    // ---- render ----
    let hour = istHour();
    let hourAt = 0;
    let lastPrompt: string | null = null;
    let lastWorld = "";

    const draw = (now: number) => {
      const { gender, pet } = liveRef.current;
      // A companion picked (or dropped) on the fly joins (or leaves) right away.
      if (pet && !eng.pet) eng.pet = petBehind(eng.scene, eng.player.x, eng.player.y, eng.player.dir);
      else if (!pet && eng.pet) eng.pet = null;
      const { scene, player, pet: petW } = eng;
      rescale(scene);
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

      const sprites: { y: number; draw: () => void }[] = [
        { y: py + 0.5, draw: () => drawPerson(ctx, gender, player.dir, frameOf(player, now, stepMs), px, py - 3) },
      ];
      if (pet && petW) {
        const qp = pos(petW, now, stepMs);
        const qx = snap(qp.x, scale);
        const qy = snap(qp.y, scale);
        const idle = now - eng.lastMoveAt > PET_SIT_MS && progress(petW, now, stepMs) >= 1;
        sprites.push({
          y: qy,
          draw: () => drawPet(ctx, pet.species, pet.coat, petW.dir, idle ? "sit" : "walk", frameOf(petW, now, stepMs), qx, qy),
        });
        const label = petLabelRef.current;
        if (label) {
          label.style.left = `${((qx + T / 2) * scale) / dpr}px`;
          label.style.top = `${((qy + T + 1) * scale) / dpr}px`;
        }
      }
      sprites.sort((a, b) => a.y - b.y).forEach((s) => s.draw());

      if (baked?.above) ctx.drawImage(baked.above, 0, 0);

      if (now - hourAt > 30_000) {
        hour = istHour();
        hourAt = now;
      }
      drawLighting(ctx, fx, scene, isNight() ? 22 : hour, scale, ox, oy); // night theme forces night
      ctx.setTransform(1, 0, 0, 1, 0, 0);

      // HTML overlays (labels, pet name, prompt) ride along with the camera.
      const world = worldRef.current;
      const t = `translate(${-ox / dpr}px, ${-oy / dpr}px)`;
      if (world && t !== lastWorld) {
        world.style.transform = t;
        lastWorld = t;
      }
      const bubble = promptRef.current;
      if (bubble) {
        bubble.style.left = `${((px + T / 2) * scale) / dpr}px`;
        bubble.style.top = `${((py - 4) * scale) / dpr}px`;
      }

      const a = eng.busy || ui.current.dialog || ui.current.menu || ui.current.touring ? null : actionHere(eng.scene, eng.player);
      const text = a ? promptFor(a) : null;
      if (text !== lastPrompt) {
        lastPrompt = text;
        setPrompt(text);
      }
    };

    let raf = 0;
    const frame = (now: number) => {
      if (!eng.busy && !ui.current.dialog && !ui.current.menu && !ui.current.touring) update(now);
      draw(now);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      timers.forEach((id) => window.clearTimeout(id));
      ro.disconnect();
      api.current = null;
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", clearKeys);
      document.removeEventListener("visibilitychange", clearKeys);
    };
  }, [router, openDialog, toggleMenu]);

  const scene = sceneId ? SCENES[sceneId] : null;
  const night = useNight();
  const entries = menuEntries(live.selfGuided, night);

  return (
    <div
      ref={rootRef}
      className="fixed inset-0 overflow-hidden select-none"
      // No pinch-zoom, double-tap zoom or pull-to-refresh while playing.
      style={{ background: BACKDROP, touchAction: "none", overscrollBehavior: "none" }}
    >
      <style>{GAME_CSS}</style>
      {leaving && <FarmOverlay label="On the way…" />}

      {/* Screen readers and keyboard users: the same places, without the map. */}
      <div className="sr-only focus-within:not-sr-only focus-within:fixed focus-within:top-3 focus-within:left-3 focus-within:z-40 focus-within:border-4 focus-within:border-ink focus-within:bg-paper focus-within:p-4">
        <h1 className="font-pixel text-xl">Terabithia</h1>
        <p>
          A walkable town drawn on a canvas. Arrow keys or W A S D walk. Walk into a door and keep holding the
          direction to go inside. Enter, Space or Z talks to things. Escape or M opens the menu. These links go to the
          same places:
        </p>
        <ul>
          {entries
            .filter((e) => e.href)
            .map((e) => (
              <li key={e.id}>
                <Link href={e.href!} className="underline">
                  {e.label}
                </Link>
              </li>
            ))}
        </ul>
      </div>

      <canvas ref={canvasRef} aria-hidden className="absolute inset-0 block" style={{ imageRendering: "pixelated" }} />

      <div ref={worldRef} aria-hidden className="pointer-events-none absolute top-0 left-0 will-change-transform">
        {scene?.labels?.map((l) => (
          <div
            key={`${l.x},${l.y}`}
            className="absolute -translate-x-1/2 -translate-y-1/2 pixel-border-thin bg-paper px-1.5 font-pixel text-sm leading-tight whitespace-nowrap"
            style={{ left: (l.x + 0.5) * T * k, top: (l.y + 0.5) * T * k }}
          >
            {l.text}
          </div>
        ))}
        {live.pet?.name && (
          <div
            ref={petLabelRef}
            className="absolute -translate-x-1/2 font-pixel text-xs leading-none whitespace-nowrap text-paper"
            style={{ textShadow: "0 1px 0 #282028, 1px 0 0 #282028, -1px 0 0 #282028, 0 -1px 0 #282028" }}
          >
            {live.pet.name}
          </div>
        )}
        <div
          ref={promptRef}
          className={`absolute -translate-x-1/2 -translate-y-full ${prompt && !dialog && !menuOpen ? "" : "hidden"}`}
        >
          <div className="pixel-border-thin flex items-center gap-1.5 bg-paper px-2 py-0.5 font-pixel text-sm whitespace-nowrap">
            <span className="bg-ink px-1 text-xs leading-tight text-paper">A</span>
            {prompt}
          </div>
        </div>
      </div>

      {banner && (
        <div key={banner.key} aria-live="polite" className="tb-banner pointer-events-none absolute top-4 left-4 z-10">
          <div className="pixel-border bg-paper px-4 py-1.5 font-pixel text-lg sm:text-xl">{banner.text}</div>
        </div>
      )}

      {hint && (
        <p
          aria-hidden
          className={`pointer-events-none absolute left-3 z-10 font-pixel text-sm text-paper/80 ${touch ? "top-16" : "bottom-3"}`}
        >
          {touch ? "Tap to walk · A: look and talk · ☰: menu" : "Arrows or click: walk · A: Enter/Space/Z · Menu: Esc"}
        </p>
      )}

      <button
        type="button"
        aria-label="Open menu"
        onClick={(e) => {
          e.currentTarget.blur();
          if (!ui.current.dialog && !ui.current.touring) toggleMenu(!menuOpen);
        }}
        className={`pixel-border-thin absolute top-3 right-3 z-10 cursor-pointer bg-paper px-2.5 py-1 font-pixel text-xl leading-none opacity-80 hover:opacity-100 pointer-coarse:opacity-45 ${
          menuOpen ? "hidden" : ""
        }`}
      >
        ☰
      </button>

      {touch && (
        <TouchPad
          hidden={!!dialog || menuOpen || leaving}
          onDir={(d) => {
            api.current?.padDir(lastPad.current, d);
            lastPad.current = d;
          }}
          onA={() => api.current?.padA()}
        />
      )}

      {menuOpen && (
        <StartMenu ref={padRef} entries={entries} onChoose={chooseMenu} onClose={() => toggleMenu(false)} />
      )}

      {dialog && (
        <GameDialog
          key={dialog.key}
          ref={padRef}
          spec={dialog.spec}
          reduced={reduced}
          onClose={(choice) => closeDialog(choice, dialog.href, dialog.resolve)}
        />
      )}

      <form ref={restRef} action="/auth/signout" method="post" className="hidden" />

      <div ref={fadeRef} aria-hidden className="pointer-events-none absolute inset-0 z-30 bg-black opacity-100" />
    </div>
  );
}

const GAME_CSS = `
@keyframes tb-banner {
  0% { transform: translateX(calc(-100% - 1rem)); }
  12%, 85% { transform: translateX(0); }
  100% { transform: translateX(calc(-100% - 1rem)); }
}
.tb-banner { animation: tb-banner ${BANNER_MS}ms ease-out both; }
@keyframes tb-menu-pop {
  from { transform: translateY(24px); opacity: 0; }
  to { transform: translateY(0); opacity: 1; }
}
.menu-pop { animation: tb-menu-pop 160ms steps(4) both; }
@media (prefers-reduced-motion: reduce) { .tb-banner, .menu-pop { animation: none; } }
`;
