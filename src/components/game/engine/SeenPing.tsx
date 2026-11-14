"use client";

// Tells the server "visited today" once per page load. Renders nothing.

import { useEffect } from "react";
import { markSeen } from "@/app/(game)/actions";

let sent = false; // once per load, even under Strict Mode's double effects

export function SeenPing() {
  useEffect(() => {
    if (sent) return;
    sent = true;
    markSeen().catch(() => {
      // Not worth bothering anyone about; tomorrow's visit will try again.
    });
  }, []);
  return null;
}
