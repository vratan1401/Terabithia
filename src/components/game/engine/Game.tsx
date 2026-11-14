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
import type { Dir, Interaction, SceneId, SceneMap, Warp } from "../types";
import { saveWelcomeChoice, finishWelcome, type WelcomeChoice } from "@/app/(game)/actions";
import { RETURN_AFTER_DAYS } from "@/lib/dates";
import { PET_COATS } from "@/lib/pets";
import { countsLine, greetingFor, istHour, type Counts } from "./clock";
import { GameDialog, type DialogSpec, type Pad, type PadHandle } from "./GameDialog";
import { menuEntries, type MenuEntry } from "./menu";
import { useNight } from "@/components/ThemeToggle";
import { isNight, setNight } from "@/lib/theme";
import { controlsSeen, greeted, isOpen, loadPosition, savePosition, welcomeStarted } from "./position";
import { findPath, type Tile } from "./path";
import { T, bakedScene, drawLighting, type Baked } from "./render";
import { SCENES } from "./scenes";
import { StartMenu } from "./StartMenu";
import { TouchPad } from "./TouchPad";
import { WELCOME, welcomeBackLines } from "./welcome";

export type GamePet = { species: Species; coat: Coat; name: string | null } | null;
/** "new" = first visit (finishing saves the flag); "replay" = asked for from Options. */
export type WelcomeMode = "new" | "replay" | null;

const STEP_MS = 170;
const REDUCED_GAP_MS = 150; // minimum gap between instant steps
const WARP_HOLD_MS = 300;
const PET_SIT_MS = 1200;
/** A held direction continues the walk seamlessly if the next step is due within this long. */
const CHAIN_MS = 50;
const FADE_MS = 260;
const BANNER_MS = 2200;
const GLIDE_MS = 900;
/** Show at least this many tiles; the integer (device-pixel) scale is the largest that fits them. */
const VIEW_COLS = 30;
const VIEW_ROWS = 18;
/** On small screens show fewer tiles so they stay at least about this big (CSS px), never fewer than MIN_*. */
const TILE_CSS = 34;
const MIN_COLS = 10;
const MIN_ROWS = 8;
const BACKDROP = "#181018";

const KEY_DIRS: Record<string, Dir> = {
  ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
  w: "up", s: "down", a: "left", d: "right",
  W: "up", S: "down", A: "left", D: "right",
};
const A_KEYS = new Set(["Enter", " ", "z", "Z"]);
const B_KEYS = new Set(["x", "X", "Backspace", "Escape"]);
const MENU_KEYS = new Set(["Escape", "m", "M"]);
const DELTA: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const OPPOSITE: Record<Dir, Dir> = { up: "down", down: "up", left: "right", right: "left" };

/** Tap-to-move: tiles still to walk, then what to do on arrival. */
type Route = {
  steps: Tile[];
  mark: Tile;
  then: { kind: "none" } | { kind: "warp"; dir: Dir } | { kind: "look"; at: Tile | null };
};
/** A press that moved less than this (CSS px) and lasted under TAP_MS counts as a tap. */
const TAP_SLOP = 12;
const TAP_MS = 600;

type Walker = { x: number; y: number; fromX: number; fromY: number; dir: Dir; stepStart: number; steps: number };
const walker = (x: number, y: number, dir: Dir): Walker => ({ x, y, fromX: x, fromY: y, dir, stepStart: -1e9, steps: 0 });

type Engine = {
  scene: SceneMap;
  baked: Baked | null;
  player: Walker;
  pet: Walker | null;
  held: Dir[]; // most recent last
  warp: { w: Warp; since: number } | null;
  lastMoveAt: number;
  busy: boolean; // fading / leaving: no input
  route: Route | null;
  /** Camera offset (device px) and scale from the last frame, to turn taps into tiles. */
  view: { ox: number; oy: number; scale: number };
  /** Camera centre (world px) drawn last frame. */
  focus: { x: number; y: number };
  /** Camera easing towards a point (world px), or back to the player when `to` is null. */
  glide: { from: { x: number; y: number }; to: { x: number; y: number } | null; start: number; ms: number } | null;
};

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

/** Lines starting with "Pip:" are spoken by Pip. */
function sayDialog(lines: string[]): DialogSpec {
  const pip = /^Pip:\s*/;
  return {
    speaker: lines.some((l) => pip.test(l)) ? "Pip" : undefined,
    lines: lines.map((l) => l.replace(pip, "")),
  };
}
/** Unique keys for dialogs/banners (two can open in the same millisecond). */
let keySeq = 0;
const nextKey = () => ++keySeq;
const promptFor = (a: Interaction) => (a.kind === "open" ? a.prompt : "Look");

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
    /** Zoom per scene: the town shows a wide view; small rooms zoom in just enough to fill the screen. */
    const fitScale = (scene: SceneMap) => {
      // Laptops see ~30x18 tiles; a phone in portrait sees ~11 across so the art isn't tiny.
      const fitCols = Math.max(MIN_COLS, Math.round(canvas.width / dpr / TILE_CSS));
      const fitRows = Math.max(MIN_ROWS, Math.round(canvas.height / dpr / TILE_CSS));
      const cols = Math.min(VIEW_COLS, scene.width + 4, fitCols);
      const rows = Math.min(VIEW_ROWS, scene.height + 3, fitRows);
      const want = Math.max(1, Math.floor(Math.min(canvas.width / (cols * T), canvas.height / (rows * T))));
      if (want !== scale) {
        scale = want;
        setK(scale / dpr);
      }
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(root);

    // ---- scenes ----
    const petBehind = (scene: SceneMap, x: number, y: number, facing: Dir): Walker => {
      const [dx, dy] = DELTA[OPPOSITE[facing]];
      return isOpen(scene, x + dx, y + dy) ? walker(x + dx, y + dy, facing) : walker(x, y, facing);
    };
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
        to: tile ? { x: tile.x * T + T / 2, y: tile.y * T + T / 2 } : null,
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
    const actionHere = (): Interaction | null => {
      const { scene, player: p } = eng;
      const [dx, dy] = DELTA[p.dir];
      const it = scene.interactables.find((i) => i.x === p.x + dx && i.y === p.y + dy);
      if (it) return it.action;
      const z = scene.zones.find((z) => p.x >= z.x && p.x < z.x + z.w && p.y >= z.y && p.y < z.y + z.h);
      return z?.action ?? null;
    };
    const interact = () => {
      const a = actionHere();
      if (!a) return;
      if (a.kind === "say") openDialog(sayDialog(a.lines));
      else openDialog({ lines: [a.prompt], choice: true }, a.href);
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
    const progress = (w: Walker, now: number) => (stepMs === 0 ? 1 : Math.min(1, (now - w.stepStart) / stepMs));
    const pos = (w: Walker, now: number) => {
      const t = progress(w, now);
      return { x: (w.fromX + (w.x - w.fromX) * t) * T, y: (w.fromY + (w.y - w.fromY) * t) * T };
    };
    const frameOf = (w: Walker, now: number): 0 | 1 | 2 => {
      const moving = now - w.stepStart < Math.max(stepMs, 1) && (w.x !== w.fromX || w.y !== w.fromY);
      return moving ? (w.steps % 2 ? 1 : 2) : 0;
    };
    const stepTo = (w: Walker, x: number, y: number, now: number) => {
      w.fromX = w.x;
      w.fromY = w.y;
      if (x !== w.x || y !== w.y) {
        w.dir = x > w.x ? "right" : x < w.x ? "left" : y > w.y ? "down" : "up";
        w.steps++;
      }
      w.x = x;
      w.y = y;
      w.stepStart = now;
    };
    const warpFor = (dir: Dir, tx: number, ty: number): Warp | undefined => {
      const { scene, player: p } = eng;
      // Walking into a door tile, or standing on an edge/mat warp and pushing on.
      return (
        scene.warps.find((w) => w.x === tx && w.y === ty && w.dir === dir) ??
        (isOpen(scene, tx, ty) ? undefined : scene.warps.find((w) => w.x === p.x && w.y === p.y && w.dir === dir))
      );
    };

    const dirTo = (a: Tile, b: Tile): Dir | null =>
      b.x > a.x ? "right" : b.x < a.x ? "left" : b.y > a.y ? "down" : b.y < a.y ? "up" : null;

    /** The direction tap-to-move wants this frame; also handles arriving. */
    const routeDir = (now: number): Dir | null => {
      const r = eng.route;
      if (!r) return null;
      const p = eng.player;
      while (r.steps.length && r.steps[0].x === p.x && r.steps[0].y === p.y) r.steps.shift();
      const next = r.steps[0];
      if (next) {
        const d = dirTo(p, next);
        if (d && Math.abs(next.x - p.x) + Math.abs(next.y - p.y) === 1) return d;
        eng.route = null; // knocked off the path somehow: stop
        return null;
      }
      if (r.then.kind === "warp") return r.then.dir; // keep walking into the door
      if (now - p.stepStart < gapMs) return null; // finish the last step first
      eng.route = null;
      if (r.then.kind === "look") {
        const face = r.then.at && dirTo(p, r.then.at);
        if (face) p.dir = face;
        interact();
      }
      return null;
    };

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
      const mark = { x: tx, y: ty };

      // Tapped yourself: look at whatever is here / in front.
      if (tx === p.x && ty === p.y) {
        eng.route = null;
        interact();
        return;
      }

      const warp = scene.warps.find((w) => w.x === tx && w.y === ty);
      const thing = scene.interactables.find((i) => i.x === tx && i.y === ty);
      const zone = scene.zones.find((z) => tx >= z.x && tx < z.x + z.w && ty >= z.y && ty < z.y + z.h);

      let goal: (x: number, y: number) => boolean;
      let then: Route["then"];
      if (warp) {
        // Door tiles are walls: stand just in front and push in. Open edge/mat warps: stand on them.
        const [dx, dy] = DELTA[warp.dir];
        const at = isOpen(scene, tx, ty) ? { x: tx, y: ty } : { x: tx - dx, y: ty - dy };
        goal = (x, y) => x === at.x && y === at.y;
        then = { kind: "warp", dir: warp.dir };
      } else if (thing) {
        goal = (x, y) => Math.abs(x - tx) + Math.abs(y - ty) === 1;
        then = { kind: "look", at: mark };
      } else if (zone) {
        goal = isOpen(scene, tx, ty) ? (x, y) => x === tx && y === ty : (x, y) => x >= zone.x && x < zone.x + zone.w && y >= zone.y && y < zone.y + zone.h;
        then = { kind: "look", at: null };
      } else if (isOpen(scene, tx, ty)) {
        goal = (x, y) => x === tx && y === ty;
        then = { kind: "none" };
      } else {
        // A wall, tree or water: get as close as the tile next to it.
        goal = (x, y) => Math.abs(x - tx) + Math.abs(y - ty) === 1;
        then = { kind: "none" };
      }
      const steps = findPath(scene, p, goal);
      eng.route = steps ? { steps, mark, then } : null;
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
      const p = eng.player;
      const held = eng.held[eng.held.length - 1];
      if (held) eng.route = null; // keys / pad always win
      const dir = held ?? routeDir(now);
      if (!dir) {
        eng.warp = null;
        return;
      }
      if (now - p.stepStart < gapMs) return;
      const [dx, dy] = DELTA[dir];
      const tx = p.x + dx;
      const ty = p.y + dy;
      const w = warpFor(dir, tx, ty);
      if (w) {
        p.dir = dir;
        if (!eng.warp || eng.warp.w !== w) eng.warp = { w, since: now };
        else if (now - eng.warp.since >= WARP_HOLD_MS) void doWarp(w);
        return;
      }
      eng.warp = null;
      if (!isOpen(eng.scene, tx, ty)) {
        p.dir = dir; // bump: just turn to face it
        return;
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
      save();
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
      fitScale(scene);
      const mapW = scene.width * T;
      const mapH = scene.height * T;
      const viewW = canvas.width / scale;
      const viewH = canvas.height / scale;
      const pp = pos(player, now);
      // Snap to device pixels (not whole art pixels) so walking and the camera glide smoothly.
      const px = Math.round(pp.x * scale) / scale;
      const py = Math.round(pp.y * scale) / scale;
      let fx0 = px + T / 2;
      let fy0 = py + T / 2;
      const g = eng.glide;
      if (g) {
        const t = g.ms > 0 ? Math.min(1, (now - g.start) / g.ms) : 1;
        const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2; // ease in-out
        const to = g.to ?? { x: fx0, y: fy0 };
        fx0 = g.from.x + (to.x - g.from.x) * e;
        fy0 = g.from.y + (to.y - g.from.y) * e;
        if (t >= 1 && !g.to) eng.glide = null; // back on the player: follow again
      }
      eng.focus = { x: fx0, y: fy0 };
      const camX = mapW <= viewW ? (mapW - viewW) / 2 : Math.min(Math.max(fx0 - viewW / 2, 0), mapW - viewW);
      const camY = mapH <= viewH ? (mapH - viewH) / 2 : Math.min(Math.max(fy0 - viewH / 2, 0), mapH - viewH);
      const ox = Math.round(camX * scale);
      const oy = Math.round(camY * scale);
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
        { y: py + 0.5, draw: () => drawPerson(ctx, gender, player.dir, frameOf(player, now), px, py - 3) },
      ];
      if (pet && petW) {
        const qp = pos(petW, now);
        const qx = Math.round(qp.x * scale) / scale;
        const qy = Math.round(qp.y * scale) / scale;
        const idle = now - eng.lastMoveAt > PET_SIT_MS && progress(petW, now) >= 1;
        sprites.push({
          y: qy,
          draw: () => drawPet(ctx, pet.species, pet.coat, petW.dir, idle ? "sit" : "walk", frameOf(petW, now), qx, qy),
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

      const a = eng.busy || ui.current.dialog || ui.current.menu || ui.current.touring ? null : actionHere();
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
