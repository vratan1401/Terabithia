"use client";

import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { ANIMALS, DOOR } from "./farmSprites";
import { PixelSprite } from "./PixelSprite";
import { PixelButton, cx, type ButtonTone } from "./ui";

/** Wait this long before showing anything, so quick saves don't flash. */
const SHOW_DELAY_MS = 250;
/** One full hop; must match `.hop-animal` animation-duration in globals.css. */
const HOP_MS = 1100;

// Animals keep taking turns across saves, so the next save starts with the next friend.
let nextAnimal = 0;

/**
 * True while `pending`, but only after SHOW_DELAY_MS, and once shown it stays
 * up until at least one full hop has played (no flicker).
 */
function useGentlePending(pending: boolean) {
  const [shown, setShown] = useState(false);
  const shownAt = useRef(0);

  useEffect(() => {
    if (pending && !shown) {
      const t = setTimeout(() => {
        shownAt.current = Date.now();
        setShown(true);
      }, SHOW_DELAY_MS);
      return () => clearTimeout(t);
    }
    if (!pending && shown) {
      const left = Math.max(0, HOP_MS - (Date.now() - shownAt.current));
      const t = setTimeout(() => setShown(false), left);
      return () => clearTimeout(t);
    }
  }, [pending, shown]);

  return shown;
}

/** The little farm strip: a red barn door and one animal hopping over it at a time. */
export function SavingStrip({ label = "Saving…", className }: { label?: string; className?: string }) {
  const [idx, setIdx] = useState(() => nextAnimal % ANIMALS.length);
  const animal = ANIMALS[idx];

  return (
    <div role="status" aria-live="polite" className={cx("pointer-events-none inline-flex items-end gap-3", className)}>
      <div className="relative h-[80px] w-[176px] shrink-0 overflow-hidden" aria-hidden>
        {/* ground */}
        <div className="absolute inset-x-0 bottom-[3px] h-[3px] bg-mint-deep" />
        <PixelSprite sprite={DOOR} className="absolute bottom-[3px] left-[72px]" />
        <div
          className={cx("hop-animal absolute bottom-[3px] left-0", `hop-${animal.hop}`)}
          onAnimationIteration={() => {
            nextAnimal = (idx + 1) % ANIMALS.length;
            setIdx(nextAnimal);
          }}
        >
          <PixelSprite sprite={animal} />
        </div>
      </div>
      <span className="font-pixel text-base">{label}</span>
    </div>
  );
}

/**
 * Submit button for save forms. Keeps PixelButton styling, blocks double
 * submits, and shows the hopping-animals strip while the save runs.
 */
export function SaveButton({
  children,
  tone = "mint",
  className,
  savingLabel,
  ...props
}: { children: ReactNode; tone?: ButtonTone; savingLabel?: string } & Omit<ComponentProps<"button">, "type">) {
  const { pending } = useFormStatus();
  const showStrip = useGentlePending(pending);

  return (
    // items-start: the button never moves; the strip grows the row downward.
    <div className="flex flex-wrap items-start gap-x-5 gap-y-2">
      <PixelButton type="submit" tone={tone} className={className} disabled={pending} aria-busy={pending} {...props}>
        {children}
      </PixelButton>
      {/* -mt-9 lifts the strip so its ground lines up with the button's bottom edge. */}
      {showStrip && <SavingStrip label={savingLabel} className="-mt-9" />}
    </div>
  );
}

/**
 * Small one-click form button (status chips, check-ins). Disabled while its
 * form is submitting so a double click can't double-submit.
 */
export function PendingButton({ className, children, disabled, ...props }: ComponentProps<"button">) {
  const { pending } = useFormStatus();
  const slow = useGentlePending(pending);
  return (
    <button
      type="submit"
      {...props}
      disabled={disabled || pending}
      aria-busy={pending}
      className={cx(className, pending && "cursor-wait opacity-70")}
    >
      {children}
      {slow && <span aria-hidden className="blink ml-1">…</span>}
    </button>
  );
}
