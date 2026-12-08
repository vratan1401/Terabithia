"use client";

// Wires the world together: React state for what's on screen, and one effect that owns the engine
// (state, timers, input, the frame loop) for as long as the world is mounted.

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Gender } from "@/components/town/art";
import { isNight, setNight } from "@/lib/theme";
import type { Dir, SceneId } from "../types";
import type { Counts } from "@/lib/wording";
import { REDUCED_GAP_MS, STEP_MS } from "./constants";
import { director, nextKey, type Banner } from "./director";
import { renderer } from "./draw";
import type { DialogSpec, PadHandle } from "./GameDialog";
import { attachInput } from "./input";
import { actionHere, dialogFor } from "./interact";
import { runIntro } from "./intro";
import { lifetime } from "./lifetime";
import type { MenuEntry } from "./menu";
import { advance } from "./movement";
import { overlays } from "./overlays";
import { loadPosition } from "./position";
import { SCENES } from "./scenes";
import { free, type Engine, type GamePet, type Look, type WelcomeMode } from "./state";
import { viewport } from "./viewport";
import { walker } from "./walker";
import { runWelcome } from "./welcomeRunner";

export type GameProps = {
  gender: Gender;
  pet: GamePet;
  selfGuided: boolean;
  counts: Counts;
  needsCharacter: boolean;
  welcome: WelcomeMode;
  /** Days since the last visit (IST), or null if unknown/first visit. */
  awayDays: number | null;
  isGuest?: boolean;
};

type OpenDialog = { key: number; spec: DialogSpec; href?: string; resolve?: (choice: number) => void };

const REST_LINES = ["Resting will log you out. You can come back any time with a new sign-in link.", "Log out and rest for now?"];
const GUEST_REST_LINES = ["Leaving ends this temporary guest session.", "Log out and return to the gate?"];

export function useGameEngine({ gender, pet, selfGuided, counts, needsCharacter, welcome, awayDays, isGuest = false }: GameProps) {
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const petLabelRef = useRef<HTMLDivElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const fadeRef = useRef<HTMLDivElement>(null);
  const restRef = useRef<HTMLFormElement>(null);
  const padRef = useRef<PadHandle>(null);
  const lastPad = useRef<Dir | null>(null);

  const [sceneId, setSceneId] = useState<SceneId | null>(null);
  const [k, setK] = useState(1); // CSS px per world px
  const [reduced, setReduced] = useState(false);
  const [touch, setTouch] = useState(false);
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [prompt, setPrompt] = useState<string | null>(null);
  const [hint, setHint] = useState(false);
  const [leaving, setLeaving] = useState(false);

  // How the player looks right now. Starts from the server, but the welcome walk can change it
  // on the spot; fresh server props (after any save) take over again.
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
        openDialog({ speaker: "Pip", lines: isGuest ? GUEST_REST_LINES : REST_LINES, choice: true }, undefined, (i) => {
          if (i === 0) api.current?.rest();
        });
    },
    [toggleMenu, openDialog, isGuest],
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
    const life = lifetime();
    const fx = document.createElement("canvas");
    const view = viewport(root, canvas, fx, setK);
    const look = () => liveRef.current;

    // ---- where to start: the spot this tab was last at, or the town square ----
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
    const dir = director({
      eng,
      life,
      reducedMotion,
      pet: () => liveRef.current.pet,
      fadeRef,
      restRef,
      setSceneId,
      setBanner,
      leave: (href) => {
        setLeaving(true);
        router.push(href);
      },
    });
    dir.enterScene(first.scene, first.x, first.y, first.facing);

    const interact = () => {
      const a = actionHere(eng.scene, eng.player);
      if (!a) return;
      const { spec, href } = dialogFor(a);
      openDialog(spec, href);
    };
    const setLook = (patch: Partial<Look>) => {
      liveRef.current = { ...liveRef.current, ...patch };
      setLive((l) => ({ ...l, ...patch }));
    };

    void runIntro({
      eng,
      life,
      dir,
      reducedMotion,
      start: initRef.current,
      look,
      welcome: (mode) => runWelcome(mode, { eng, ui: ui.current, life, dir, openDialog, look, setLook, coarse }),
      setHint,
      openDialog,
    });

    const input = attachInput({ canvas, eng, ui: ui.current, view, padRef, toggleMenu, interact, setHint });
    api.current = { go: dir.go, rest: dir.rest, padDir: input.padDir, padA: input.padA };

    const draw = renderer({
      ctx,
      canvas,
      fx,
      eng,
      view,
      stepMs,
      look,
      ui: ui.current,
      reducedMotion,
      overlays: overlays({ world: worldRef, petLabel: petLabelRef, bubble: bubbleRef, setPrompt }),
    });

    let raf = 0;
    const frame = (now: number) => {
      if (free(eng, ui.current)) {
        const { moved, warp } = advance(eng, now, gapMs, interact);
        if (moved) dir.save();
        if (warp) void dir.doWarp(warp);
      }
      draw(now);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      life.end();
      cancelAnimationFrame(raf);
      view.disconnect();
      api.current = null;
      input.detach();
    };
  }, [router, openDialog, toggleMenu]);

  return {
    refs: {
      root: rootRef,
      canvas: canvasRef,
      world: worldRef,
      petLabel: petLabelRef,
      bubble: bubbleRef,
      fade: fadeRef,
      rest: restRef,
      pad: padRef,
    },
    scene: sceneId ? SCENES[sceneId] : null,
    k,
    reduced,
    touch,
    live,
    dialog,
    menuOpen,
    banner,
    prompt,
    hint,
    leaving,
    closeDialog,
    chooseMenu,
    toggleMenu,
    /** The menu button: not while Pip is talking or touring. */
    menuButton: () => {
      if (!ui.current.dialog && !ui.current.touring) toggleMenu(!menuOpen);
    },
    padDir: (d: Dir | null) => {
      api.current?.padDir(lastPad.current, d);
      lastPad.current = d;
    },
    padA: () => api.current?.padA(),
  };
}
