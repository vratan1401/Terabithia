"use client";

// First unlock after the lock arrived: encrypt everything written before it (docs/ENCRYPTION.md §6).

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FarmOverlay } from "@/components/SaveButton";
import { DialogBox, PixelButton } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { SEALED_TABLES, isSealed, sealedArraysOf, sealedColumnsOf } from "@/lib/vault/fields";
import { sealValue } from "@/lib/vault/store";
import { finishSealing, sealRows, type SealPatch } from "@/app/vault/actions";
import { Screen } from "./parts";

const PAGE = 500;
const BATCH = 50;

/** Encrypt everything written before the lock existed (including pages put away). Resumable. */
export function SealExisting({ vaultId }: { vaultId: string }) {
  const router = useRouter();
  const [done, setDone] = useState(0);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    const supabase = createClient();

    // Encrypt one table's leftover plaintext. Returns false if this run was cancelled.
    async function sealTable(table: string) {
      const cols = sealedColumnsOf(table);
      const arrays = sealedArraysOf(table);
      const select = ["id", "updated_at", ...cols, ...arrays].join(",");
      const patches: SealPatch[] = [];
      for (let from = 0; ; from += PAGE) {
        const { data, error } = await supabase.from(table).select(select).order("id").range(from, from + PAGE - 1);
        if (error) throw error;
        const rows = (data ?? []) as unknown as Record<string, unknown>[];
        for (const row of rows) {
          const values: SealPatch["values"] = {};
          for (const c of cols) {
            const v = row[c];
            if (typeof v === "string" && v !== "" && !isSealed(v)) values[c] = await sealValue(v);
          }
          for (const c of arrays) {
            const list = (row[c] ?? []) as string[];
            if (list.some((x) => !isSealed(x))) {
              values[c] = await Promise.all(list.map((x) => (isSealed(x) ? x : sealValue(x))));
            }
          }
          if (Object.keys(values).length > 0) {
            patches.push({ id: String(row.id), updated_at: String(row.updated_at), values });
          }
        }
        if (rows.length < PAGE) break;
      }
      for (let i = 0; i < patches.length; i += BATCH) {
        if (!live) return false;
        await sealRows(table, patches.slice(i, i + BATCH));
        if (live) setDone((d) => d + Math.min(BATCH, patches.length - i));
      }
      return live;
    }

    (async () => {
      // A row changed mid-run (another tab) is skipped by the server and caught by the next pass.
      for (let pass = 0; pass < 3; pass++) {
        const ok = await Promise.all(SEALED_TABLES.map(sealTable));
        if (!live || ok.includes(false)) return;
        const { remaining } = await finishSealing(vaultId);
        if (!live) return;
        if (remaining === 0) return router.refresh();
      }
      throw new Error("Some values are still unsealed");
    })().catch(() => live && setError(true));
    return () => {
      live = false;
    };
  }, [vaultId, router, attempt]);

  if (error) {
    return (
      <Screen>
        <DialogBox speaker="Pip" showArrow={false}>
          Locking your older pages got interrupted. Nothing is lost; it just picks up where it stopped.
        </DialogBox>
        <PixelButton
          type="button"
          className="w-full"
          onClick={() => {
            setError(false);
            setAttempt((a) => a + 1);
          }}
        >
          Try again
        </PixelButton>
      </Screen>
    );
  }
  return <FarmOverlay label={done > 0 ? `Locking your pages… ${done}` : "Locking your pages…"} />;
}
