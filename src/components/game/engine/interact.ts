// What the player can do where they stand: the object in front, or the zone underfoot. Pure.

import type { DialogSpec } from "./GameDialog";
import type { Interaction, SceneMap } from "../types";
import { DELTA } from "./constants";
import type { Walker } from "./walker";

/** The object the player faces, else the zone they stand in. */
export function actionHere(scene: SceneMap, p: Walker): Interaction | null {
  const [dx, dy] = DELTA[p.dir];
  const it = scene.interactables.find((i) => i.x === p.x + dx && i.y === p.y + dy);
  if (it) return it.action;
  const z = scene.zones.find((z) => p.x >= z.x && p.x < z.x + z.w && p.y >= z.y && p.y < z.y + z.h);
  return z?.action ?? null;
}

/** The A-button bubble text. */
export const promptFor = (a: Interaction) => (a.kind === "open" ? a.prompt : "Look");

/** Lines starting with "Pip:" are spoken by Pip. */
export function sayDialog(lines: string[]): DialogSpec {
  const pip = /^Pip:\s*/;
  return {
    speaker: lines.some((l) => pip.test(l)) ? "Pip" : undefined,
    lines: lines.map((l) => l.replace(pip, "")),
  };
}

/** The dialog A opens for an interaction (plus the page a "Yes" goes to). */
export function dialogFor(a: Interaction): { spec: DialogSpec; href?: string } {
  return a.kind === "say" ? { spec: sayDialog(a.lines) } : { spec: { lines: [a.prompt], choice: true }, href: a.href };
}
