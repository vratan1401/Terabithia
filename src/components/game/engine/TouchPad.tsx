"use client";

// On-screen D-pad + A button for touch screens (iPad, phones). Feeds the same input
// as the keyboard. The D-pad is one surface: slide your thumb to change direction.

import { useRef, useState } from "react";
import type { Dir } from "../types";

const DEAD_ZONE = 12; // px from the centre where no direction is pressed

function dirAt(el: HTMLElement, x: number, y: number): Dir | null {
  const r = el.getBoundingClientRect();
  const dx = x - (r.left + r.width / 2);
  const dy = y - (r.top + r.height / 2);
  if (Math.hypot(dx, dy) < DEAD_ZONE) return null;
  return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up";
}

const arm = "absolute bg-paper pixel-border-thin flex items-center justify-center font-pixel text-ink-soft text-sm";
const noTouchUi = { touchAction: "none", WebkitTouchCallout: "none", WebkitUserSelect: "none" } as const;

export function TouchPad({
  hidden,
  onDir,
  onA,
}: {
  /** Kept mounted (just invisible) so a finger lifted later still reports its release. */
  hidden: boolean;
  onDir: (d: Dir | null) => void;
  onA: () => void;
}) {
  const current = useRef<Dir | null>(null);
  // See-through so the town shows behind; solid while a thumb is on it.
  const [padOn, setPadOn] = useState(false);
  const [aOn, setAOn] = useState(false);
  const set = (d: Dir | null) => {
    if (d === current.current) return;
    current.current = d;
    onDir(d);
  };
  const look = (on: boolean) => `transition-opacity ${on ? "opacity-90" : "opacity-45"}`;

  return (
    <div
      aria-hidden
      className={`absolute inset-x-0 bottom-0 z-20 flex items-end justify-between px-5 pb-6 transition-opacity ${
        hidden ? "pointer-events-none opacity-0" : ""
      }`}
      style={noTouchUi}
    >
      <div
        className={`pointer-events-auto relative h-36 w-36 ${look(padOn)}`}
        style={noTouchUi}
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          setPadOn(true);
          set(dirAt(e.currentTarget, e.clientX, e.clientY));
        }}
        onPointerMove={(e) => {
          if (current.current !== null || e.buttons) set(dirAt(e.currentTarget, e.clientX, e.clientY));
        }}
        onPointerUp={() => set(null)}
        onPointerCancel={() => set(null)}
        onLostPointerCapture={() => {
          setPadOn(false);
          set(null);
        }}
      >
        <div className={`${arm} left-12 top-0 h-12 w-12`}>▲</div>
        <div className={`${arm} left-12 bottom-0 h-12 w-12`}>▼</div>
        <div className={`${arm} left-0 top-12 h-12 w-12`}>◀</div>
        <div className={`${arm} right-0 top-12 h-12 w-12`}>▶</div>
        <div className="absolute left-12 top-12 h-12 w-12 bg-paper" />
      </div>

      <button
        type="button"
        tabIndex={-1}
        className={`pointer-events-auto mb-4 flex h-20 w-20 ${look(aOn)} items-center justify-center rounded-full border-4 border-ink bg-pink font-pixel text-3xl text-paper ${aOn ? "translate-y-1" : "shadow-[0_4px_0_#282028]"}`}
        style={noTouchUi}
        onPointerDown={(e) => {
          e.preventDefault();
          setAOn(true);
          onA();
        }}
        onPointerUp={() => setAOn(false)}
        onPointerCancel={() => setAOn(false)}
        onPointerLeave={() => setAOn(false)}
      >
        A
      </button>
    </div>
  );
}
