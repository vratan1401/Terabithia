"use client";

// Bottom-of-screen text box: typewriter text, blinking ▼, optional choice (Yes/No or any options).
// Keyboard input arrives through the imperative `press` handle (the game owns the keyboard).

import { useEffect, useImperativeHandle, useState, type Ref } from "react";

export type Pad = "a" | "b" | "up" | "down" | "left" | "right";
export type PadHandle = { press(k: Pad): void };

export type DialogSpec = {
  speaker?: string;
  lines: string[];
  /** Yes/No on the last line (same as options: ["Yes", "No"]). */
  choice?: boolean;
  /** Choices shown once the last line is typed. B picks the last one, so keep "later/skip" last. */
  options?: string[];
};

/** The options a spec offers, or null for a plain message. */
export const optionsOf = (spec: DialogSpec): string[] | null =>
  spec.options?.length ? spec.options : spec.choice ? ["Yes", "No"] : null;

const CHAR_MS = 28;

export function GameDialog({
  spec,
  reduced,
  onClose,
  ref,
}: {
  spec: DialogSpec;
  reduced: boolean;
  /** Index of the chosen option (0 = "Yes"), or -1 when there was nothing to choose. */
  onClose: (choice: number) => void;
  ref: Ref<PadHandle>;
}) {
  const [index, setIndex] = useState(0);
  const [typed, setTyped] = useState(reduced ? Infinity : 0);
  const [pick, setPick] = useState(0);
  const opts = optionsOf(spec);
  const line = spec.lines[index] ?? "";
  const done = typed >= line.length;
  const last = index >= spec.lines.length - 1;
  const asking = !!opts && last && done;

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
    onClose(opts ? pick : -1);
  };

  useImperativeHandle(ref, () => ({
    press(k) {
      if (k === "a") advance();
      else if (k === "b") onClose(opts ? opts.length - 1 : -1);
      else if (asking && opts) {
        const n = opts.length;
        if (k === "up" || k === "left") setPick((i) => (i + n - 1) % n);
        else setPick((i) => (i + 1) % n);
      }
    },
  }));

  const shown = line.slice(0, Math.min(typed, line.length));
  const rest = line.slice(shown.length);

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center px-3 pb-4 sm:pb-6 [@media(max-height:500px)]:pb-2">
      <div className="pointer-events-auto relative w-full max-w-3xl">
        {asking && (
          <div
            role="group"
            aria-label="Choose"
            className="pixel-border bg-paper absolute right-2 bottom-full mb-5 flex flex-col gap-2 px-3 py-3 font-pixel text-xl"
          >
            {opts!.map((label, i) => (
              <button
                key={label}
                type="button"
                onMouseEnter={() => setPick(i)}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onClose(i);
                }}
                aria-pressed={pick === i}
                className={`flex cursor-pointer items-center gap-2 px-3 py-0.5 text-left whitespace-nowrap ${
                  pick === i ? "pixel-border-thin bg-butter" : ""
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <div
          role="dialog"
          aria-label={spec.speaker ? `${spec.speaker} says` : "Message"}
          onClick={advance}
          className="pixel-border relative min-h-24 cursor-pointer bg-paper px-4 pt-5 pb-6 sm:min-h-32 sm:px-5 [@media(max-height:500px)]:min-h-0 [@media(max-height:500px)]:pt-4 [@media(max-height:500px)]:pb-4"
        >
          {spec.speaker && (
            <div className="pixel-border-thin absolute -top-4 left-4 bg-butter px-2 py-0.5 font-pixel text-base">
              {spec.speaker}
            </div>
          )}
          <p className="sr-only" aria-live="polite">
            {line}
          </p>
          <p aria-hidden className="font-pixel text-base leading-relaxed min-[400px]:text-lg sm:text-xl [@media(max-height:500px)]:text-base">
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
