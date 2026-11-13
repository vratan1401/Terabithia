"use client";

// The Start menu: a framed list on the right with a ▶ cursor. Arrows + A, or the mouse.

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
      else setCursor((c) => (c + (k === "down" ? 1 : entries.length - 1)) % entries.length);
    },
  }));

  return (
    <nav
      aria-label="Start menu"
      className="pixel-border absolute top-3 right-3 z-20 bg-paper py-2 pr-4 pl-2 font-pixel text-lg sm:top-5 sm:right-5 sm:text-xl"
    >
      <ul>
        {entries.map((e, i) => (
          <li key={e.id}>
            <button
              type="button"
              onMouseEnter={() => setCursor(i)}
              onClick={(ev) => {
                ev.currentTarget.blur();
                onChoose(e);
              }}
              className="flex w-full cursor-pointer items-center gap-2 py-0.5 text-left whitespace-nowrap"
            >
              <span aria-hidden className={i === cursor ? "text-pink" : "invisible"}>
                ▶
              </span>
              <span aria-hidden>{e.emoji}</span>
              {e.label}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
