"use client";

// Bottom-of-screen text box: typewriter text, blinking ▼, optional Yes/No choice.
// Keyboard input arrives through the imperative `press` handle (the game owns the keyboard).

import { useEffect, useImperativeHandle, useState, type Ref } from "react";

export type Pad = "a" | "b" | "up" | "down" | "left" | "right";
export type PadHandle = { press(k: Pad): void };

export type DialogSpec = { speaker?: string; lines: string[]; choice?: boolean };

const CHAR_MS = 28;

export function GameDialog({
  spec,
  reduced,
  onClose,
  ref,
}: {
  spec: DialogSpec;
  reduced: boolean;
  /** yes = the player chose "Yes" on a choice dialog. */
  onClose: (yes: boolean) => void;
  ref: Ref<PadHandle>;
}) {
  const [index, setIndex] = useState(0);
  const [typed, setTyped] = useState(reduced ? Infinity : 0);
  const [yes, setYes] = useState(true);
  const line = spec.lines[index] ?? "";
  const done = typed >= line.length;
  const last = index >= spec.lines.length - 1;
  const asking = !!spec.choice && last && done;

  useEffect(() => {
    if (reduced || done) return;
    const id = window.setInterval(() => setTyped((t) => t + 1), CHAR_MS);
    return () => window.clearInterval(id);
  }, [reduced, done, index]);

  const advance = () => {
    if (!done) return setTyped(Infinity);
    if (!last) {
      setIndex(index + 1);
      setTyped(reduced ? Infinity : 0);
      return;
    }
    onClose(!!spec.choice && yes);
  };

  useImperativeHandle(ref, () => ({
    press(k) {
      if (k === "a") advance();
      else if (k === "b") onClose(false);
      else if (asking) setYes((v) => !v);
    },
  }));

  const shown = line.slice(0, Math.min(typed, line.length));
  const rest = line.slice(shown.length);

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center px-3 pb-4 sm:pb-6">
      <div className="pointer-events-auto relative w-full max-w-3xl">
        {asking && (
          <div
            role="group"
            aria-label="Choose"
            className="pixel-border bg-paper absolute right-2 bottom-full mb-5 flex flex-col gap-2 px-3 py-3 font-pixel text-xl"
          >
            {[true, false].map((v) => (
              <button
                key={String(v)}
                type="button"
                onMouseEnter={() => setYes(v)}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onClose(v);
                }}
                aria-pressed={yes === v}
                className={`flex cursor-pointer items-center gap-2 px-3 py-0.5 text-left ${
                  yes === v ? "pixel-border-thin bg-butter" : ""
                }`}
              >
                {v ? "Yes" : "No"}
              </button>
            ))}
          </div>
        )}
        <div
          role="dialog"
          aria-label={spec.speaker ? `${spec.speaker} says` : "Message"}
          onClick={advance}
          className="pixel-border relative min-h-28 cursor-pointer bg-paper px-5 pt-5 pb-6 sm:min-h-32"
        >
          {spec.speaker && (
            <div className="pixel-border-thin absolute -top-4 left-4 bg-butter px-2 py-0.5 font-pixel text-base">
              {spec.speaker}
            </div>
          )}
          <p className="sr-only" aria-live="polite">
            {line}
          </p>
          <p aria-hidden className="font-pixel text-lg leading-relaxed sm:text-xl">
            {shown}
            <span className="opacity-0">{rest}</span>
          </p>
          {done && !asking && (
            <span aria-hidden className="blink absolute right-3 bottom-1 font-pixel text-pink">
              ▼
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
