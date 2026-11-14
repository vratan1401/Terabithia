"use client";

import { useSyncExternalStore } from "react";
import { THEME_EVENT, isNight, setNight } from "@/lib/theme";

const subscribe = (cb: () => void) => {
  window.addEventListener(THEME_EVENT, cb);
  return () => window.removeEventListener(THEME_EVENT, cb);
};

/** Shared hook: true while the night theme is on. */
export function useNight() {
  return useSyncExternalStore(subscribe, isNight, () => false);
}

/** 🌙 / ☀️ switch for the night theme. */
export function ThemeToggle({ className, compact }: { className?: string; /** Emoji only below laptop width. */ compact?: boolean }) {
  const night = useNight();
  return (
    <button
      type="button"
      onClick={() => setNight(!night)}
      aria-pressed={night}
      title={night ? "Switch to day" : "Switch to night"}
      className={
        className ?? "font-pixel text-base px-1 sm:px-3 lg:px-2 py-1 hover:bg-butter shrink-0 cursor-pointer"
      }
      aria-label={night ? "Switch to day" : "Switch to night"}
    >
      <span aria-hidden className={compact ? "lg:mr-1" : "mr-1"}>
        {night ? "☀️" : "🌙"}
      </span>
      <span className={compact ? "hidden lg:inline" : undefined}>{night ? "Day" : "Night"}</span>
    </button>
  );
}
