"use client";

import { useEffect } from "react";
import type { Dir } from "@/components/game/types";

// Arrow-key navigation for the app pages, like moving a cursor in an old handheld menu.
// Arrows move focus to the nearest control in that direction (by on-screen position);
// the focused control gets the highlighted border from `:focus-visible` in globals.css.
// Inside text fields the arrows move the text cursor as usual; Esc steps out of the field.

const FOCUSABLE = [
  "a[href]",
  "button:not([disabled])",
  "input:not([type=hidden]):not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "summary",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

const KEYS: Record<string, Dir> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" };

/** Fields where arrow keys belong to the field itself (caret, value, options). */
function ownsArrows(el: Element | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return true;
  if (el instanceof HTMLInputElement) return !["checkbox", "radio", "button", "submit", "reset", "color", "file"].includes(el.type);
  return false;
}

function visible(el: HTMLElement) {
  if (el.closest("[inert],[aria-hidden=true]")) return false;
  const r = el.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return false;
  const style = getComputedStyle(el);
  return style.visibility !== "hidden" && style.display !== "none";
}

function next(from: DOMRect, dir: Dir, candidates: HTMLElement[]): HTMLElement | null {
  const cx = from.left + from.width / 2;
  const cy = from.top + from.height / 2;
  let best: HTMLElement | null = null;
  let bestScore = Infinity;
  for (const el of candidates) {
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    let main: number;
    let cross: number;
    if (dir === "down") { if (r.top < from.bottom - 2 && y <= cy + 2) continue; main = y - cy; cross = Math.abs(x - cx); }
    else if (dir === "up") { if (r.bottom > from.top + 2 && y >= cy - 2) continue; main = cy - y; cross = Math.abs(x - cx); }
    else if (dir === "right") { if (r.left < from.right - 2 && x <= cx + 2) continue; main = x - cx; cross = Math.abs(y - cy); }
    else { if (r.right > from.left + 2 && x >= cx - 2) continue; main = cx - x; cross = Math.abs(y - cy); }
    if (main <= 0) continue;
    const score = main + cross * 2.5;
    if (score < bestScore) { bestScore = score; best = el; }
  }
  return best;
}

export function ArrowNav() {
  useEffect(() => {
    // Remember the field the user stepped out of with Esc, so arrows continue from there.
    let anchor: HTMLElement | null = null;

    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      const active = document.activeElement as HTMLElement | null;

      if (e.key === "Escape" && ownsArrows(active)) {
        anchor = active;
        active!.blur();
        return;
      }
      const dir = KEYS[e.key];
      if (!dir || e.shiftKey) return;
      if (ownsArrows(active)) return;

      const candidates = Array.from(document.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(visible);
      if (!candidates.length) return;
      const from =
        active && active !== document.body && candidates.includes(active) ? active : anchor && anchor.isConnected ? anchor : null;

      e.preventDefault();
      const target = from
        ? next(from.getBoundingClientRect(), dir, candidates.filter((c) => c !== from))
        : (document.querySelector<HTMLElement>("main") &&
            candidates.find((c) => c.closest("main"))) ||
          candidates[0];
      if (!target) return;
      anchor = null;
      target.focus();
      target.scrollIntoView({ block: "nearest", inline: "nearest" });
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return null;
}
