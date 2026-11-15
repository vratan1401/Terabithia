"use client";

import { useState } from "react";
import { FarmOverlay } from "@/components/SaveButton";
import { buttonClass } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { openValue } from "@/lib/vault/store";

/** Builds the readable backup here in the browser (the server can't read your writing). */
export function DownloadEverything() {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function download() {
    setBusy(true);
    setFailed(false);
    try {
      const { buildBackup } = await import("@/lib/backup");
      const { data, filename } = await buildBackup(createClient(), undefined, { open: openValue, type: "blob" });
      const url = URL.createObjectURL(data as Blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {busy && <FarmOverlay label="Packing your things…" />}
      <button type="button" onClick={download} disabled={busy} className={buttonClass("mint")}>
        ⬇️ Download zip
      </button>
      {failed && <p className="text-pink-deep mt-3">That didn&apos;t work. Please try again in a moment.</p>}
    </>
  );
}
