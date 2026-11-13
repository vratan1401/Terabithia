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
export function ThemeToggle({ className }: { className?: string }) {
  const night = useNight();
  return (
    <button
      type="button"
      onClick={() => setNight(!night)}
      aria-pressed={night}
      title={night ? "Switch to day" : "Switch to night"}
      className={
        className ?? "font-pixel text-base px-3 py-1 hover:bg-butter shrink-0 cursor-pointer"
      }
    >
      <span aria-hidden className="mr-1">
        {night ? "☀️" : "🌙"}
      </span>
      {night ? "Day" : "Night"}
    </button>
  );
}
