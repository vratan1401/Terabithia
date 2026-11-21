// Arriving in the world: fade in, the place banner, then Pip's welcome walk (first visit / replay),
// or the controls hint (first time on this device) and Pip's hello (once per tab).

import { RETURN_AFTER_DAYS } from "@/lib/dates";
import { countsLine, type Counts } from "@/lib/wording";
import { greetingFor, istHour } from "./clock";
import type { Director } from "./director";
import type { DialogSpec } from "./GameDialog";
import type { Lifetime } from "./lifetime";
import { controlsSeen, greeted } from "./position";
import type { Engine, Look, WelcomeMode } from "./state";
import { welcomeBackLines } from "./welcome";

const HINT_MS = 9000;

export async function runIntro(d: {
  eng: Engine;
  life: Lifetime;
  dir: Director;
  reducedMotion: boolean;
  /** As the page was when the world started (later refreshes don't restart the intro). */
  start: { counts: Counts; needsCharacter: boolean; welcome: WelcomeMode; awayDays: number | null };
  look: () => Look;
  welcome: (mode: "new" | "replay") => Promise<void>;
  setHint: (on: boolean) => void;
  openDialog: (spec: DialogSpec) => void;
}) {
  const { eng, life, dir } = d;
  await dir.waitForTiles(700);
  if (life.cancelled) return;
  await dir.fade(0);
  if (life.cancelled) return;
  eng.busy = false;
  dir.showBanner(eng.scene.name);
  const pause = d.reducedMotion ? 0 : 400;
  const { welcome, awayDays, counts, needsCharacter } = d.start;
  if (welcome) {
    // Don't replay on refresh.
    if (welcome === "replay") window.history.replaceState(null, "", "/");
    life.later(() => void d.welcome(welcome), pause);
    return;
  }
  if (!controlsSeen.get()) {
    controlsSeen.set();
    d.setHint(true);
    life.later(() => d.setHint(false), HINT_MS);
  }
  if (!greeted.get()) {
    greeted.set();
    const self = d.look().selfGuided;
    const back = awayDays !== null && awayDays >= RETURN_AFTER_DAYS;
    const lines = back
      ? [...welcomeBackLines(awayDays), countsLine(counts, self)]
      : [greetingFor(istHour()), countsLine(counts, self)];
    if (needsCharacter && !d.look().gender)
      lines.push("Psst, you can choose how you look (and bring a cat or dog along) in Options. Press Esc for the menu.");
    life.later(() => d.openDialog({ speaker: "Pip", lines }), pause);
  }
}
