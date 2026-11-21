// Pip's welcome walk: the questions, then a camera tour of the town. The words live in welcome.ts.

import { finishWelcome, saveWelcomeChoice, type WelcomeChoice } from "@/app/(game)/actions";
import { PET_COATS } from "@/lib/pets";
import type { Director } from "./director";
import type { DialogSpec } from "./GameDialog";
import type { Lifetime } from "./lifetime";
import { controlsSeen, greeted, welcomeStarted } from "./position";
import { SCENES } from "./scenes";
import type { Engine, Look, UiFlags } from "./state";
import { WELCOME } from "./welcome";

export async function runWelcome(
  mode: "new" | "replay",
  d: {
    eng: Engine;
    ui: UiFlags;
    life: Lifetime;
    dir: Director;
    openDialog: (spec: DialogSpec, href: undefined, resolve: (choice: number) => void) => void;
    look: () => Look;
    setLook: (patch: Partial<Look>) => void;
    /** Touch screen: explain tapping instead of keys. */
    coarse: boolean;
  },
) {
  const { eng, ui, life, dir } = d;
  /** Pip asks; resolves with the chosen option (or -1). */
  const ask = (lines: string[], options?: string[]) =>
    new Promise<number>((res) => {
      if (life.cancelled) return res(-1);
      d.openDialog({ speaker: "Pip", lines, options }, undefined, res);
    });
  const saveChoice = async (c: WelcomeChoice) => {
    try {
      await saveWelcomeChoice(c);
    } catch {
      await ask([WELCOME.saveFailed]);
    }
  };

  ui.touring = true;
  eng.held.length = 0;
  greeted.set();
  controlsSeen.set();
  const resumed = mode === "new" && welcomeStarted.get();
  welcomeStarted.set();
  const finish = async () => {
    ui.touring = false;
    if (mode === "new") await finishWelcome().catch(() => {}); // worst case: Pip offers again next time
  };

  // The walk happens in town.
  if (eng.scene.id !== "town") {
    eng.busy = true;
    await dir.fade(1);
    if (life.cancelled) return;
    const s = SCENES.town.spawn;
    dir.enterScene("town", s.x, s.y, s.facing);
    await dir.waitForTiles(700);
    await dir.fade(0);
    eng.busy = false;
    dir.showBanner(eng.scene.name);
  }

  const go = await ask(resumed ? WELCOME.resume : WELCOME.hello, WELCOME.helloOptions);
  if (life.cancelled) return;
  if (go !== 0) {
    await ask(WELCOME.skipped);
    return finish();
  }

  if (mode === "new") {
    if (!d.look().gender) {
      const i = await ask(WELCOME.character.lines, WELCOME.character.options);
      if (i === 0 || i === 1) {
        const g = i === 0 ? "girl" : "boy";
        d.setLook({ gender: g });
        await saveChoice({ kind: "character", value: g });
      }
    }
    if (!d.look().pet) {
      const i = await ask(WELCOME.pet.lines, WELCOME.pet.options);
      if (i === 0 || i === 1) {
        const species = i === 0 ? "cat" : "dog";
        const { key, base, accent, belly } = PET_COATS[species][0];
        d.setLook({ pet: { species, coat: { key, base, accent, belly }, name: null } });
        await saveChoice({ kind: "pet", value: species });
        await ask([WELCOME.pet.named]);
      }
    }
    const m = await ask(WELCOME.mode.lines, WELCOME.mode.options);
    const value = m === 0 ? "therapist" : m === 1 ? "self" : null;
    if (value && (value === "self") !== d.look().selfGuided) {
      d.setLook({ selfGuided: value === "self" });
      await saveChoice({ kind: "mode", value });
    }
    if (life.cancelled) return;
  }

  await ask(d.coarse ? WELCOME.controlsTouch : WELCOME.controls);
  for (const stop of WELCOME.stops) {
    if (life.cancelled) return;
    await dir.glideTo(stop);
    dir.showBanner(stop.name);
    await ask(stop.lines(d.look().selfGuided));
  }
  if (life.cancelled) return;
  await dir.glideTo(null);
  await ask(WELCOME.extras);
  await ask(WELCOME.farewell);
  await finish();
}
