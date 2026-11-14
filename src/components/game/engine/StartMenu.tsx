"use client";

// The Start menu: a framed row of options popping up at the bottom centre.
// Arrow keys move the highlighted option, A chooses, B closes. Mouse works too.

import { useImperativeHandle, useState, type Ref } from "react";
import type { PadHandle } from "./GameDialog";
import type { MenuEntry } from "./menu";

export function StartMenu({
  entries,
  onChoose,
  onClose,
  ref,
}: {
  entries: MenuEntry[];
  onChoose: (entry: MenuEntry) => void;
  onClose: () => void;
  ref: Ref<PadHandle>;
}) {
  const [cursor, setCursor] = useState(0);

  useImperativeHandle(ref, () => ({
    press(k) {
      if (k === "a") onChoose(entries[cursor]);
      else if (k === "b") onClose();
      else {
        const step = k === "right" || k === "down" ? 1 : -1;
        setCursor((c) => (c + step + entries.length) % entries.length);
      }
    },
  }));

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center px-3 pb-4 sm:pb-6">
      <nav
        aria-label="Start menu"
        className="menu-pop pixel-border pointer-events-auto w-full max-w-4xl bg-paper px-2 py-3 font-pixel text-lg sm:w-auto sm:px-3 sm:text-xl"
      >
        <ul className="grid grid-cols-2 gap-1 min-[400px]:grid-cols-3 sm:flex sm:flex-wrap sm:justify-center sm:gap-2">
          {entries.map((e, i) => {
            const on = i === cursor;
            return (
              <li key={e.id}>
                <button
                  type="button"
                  aria-current={on ? "true" : undefined}
                  onMouseEnter={() => setCursor(i)}
                  onClick={(ev) => {
                    ev.currentTarget.blur();
                    onChoose(e);
                  }}
                  className={`flex w-full cursor-pointer items-center gap-2 px-3 py-2 whitespace-nowrap sm:py-1.5 ${
                    on ? "pixel-border-thin bg-butter" : "hover:bg-cream"
                  }`}
                >
                  <span aria-hidden>{e.emoji}</span>
                  {e.label}
                </button>
              </li>
            );
          })}
        </ul>
        <p className="mt-2 text-center text-sm text-ink-soft pointer-coarse:hidden">← → choose · Enter select · Esc close</p>
      </nav>
    </div>
  );
}
