"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { openValue, unlockedUserId, useUnlocked } from "@/lib/vault/store";
import type { BringUp, Entry, Session } from "@/lib/types";
import { chunk, toSources } from "./chunk";
import { embed } from "./embedder";
import { dropSources, loadIndex, putChunks, type Stored } from "./index-store";
import { planSync } from "./sync";
import { search as rankSearch, type Hit } from "./rank";

export type MindStatus = "idle" | "loading-model" | "indexing" | "ready" | "error";

export function useMind(): {
  status: MindStatus;
  progress: { done: number; total: number };
  items: Stored[];
  search(q: string): Promise<Hit[]>;
} {
  const unlocked = useUnlocked();
  const [status, setStatus] = useState<MindStatus>("idle");
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [items, setItems] = useState<Stored[]>([]);
  const itemsRef = useRef<Stored[]>([]);
  const started = useRef(false);

  useEffect(() => {
    if (!unlocked || started.current) return;
    started.current = true;

    const userId = unlockedUserId();
    if (!userId) return;

    let cancelled = false;

    (async () => {
      try {
        const supabase = createClient();
        const [{ data: entries, error: entriesError }, { data: sessions, error: sessionsError }, { data: bringUp, error: bringUpError }] =
          await Promise.all([
            supabase.from("entries").select("*").is("deleted_at", null),
            supabase.from("sessions").select("*").is("deleted_at", null),
            supabase.from("bring_up").select("*").is("deleted_at", null),
          ]);
        if (entriesError) throw entriesError;
        if (sessionsError) throw sessionsError;
        if (bringUpError) throw bringUpError;
        if (cancelled) return;

        const today = new Date().toISOString().slice(0, 10);
        const sources = await toSources(
          { entries: (entries ?? []) as Entry[], sessions: (sessions ?? []) as Session[], bringUp: (bringUp ?? []) as BringUp[] },
          openValue,
          today,
        );
        if (cancelled) return;

        const stored = await loadIndex(userId);
        const storedBySource = new Map<string, { sourceId: string; n: number }[]>();
        for (const row of stored) {
          const list = storedBySource.get(row.sourceId) ?? [];
          list.push(row);
          storedBySource.set(row.sourceId, list);
        }
        const storedUpdatedAt = new Map(stored.map((s) => [s.sourceId, s.updatedAt]));
        const plan = planSync(sources, Array.from(storedUpdatedAt, ([sourceId, updatedAt]) => ({ sourceId, updatedAt })));

        if (plan.drop.length > 0) await dropSources(userId, plan.drop);

        const sourcesById = new Map(sources.map((s) => [s.id, s]));
        const chunks = plan.embed.flatMap((id) => {
          const source = sourcesById.get(id);
          return source ? chunk(source) : [];
        });

        if (chunks.length > 0) {
          setStatus("loading-model");
          setProgress({ done: 0, total: chunks.length });

          const BATCH = 16;
          for (let i = 0; i < chunks.length; i += BATCH) {
            if (cancelled) return;
            setStatus("indexing");
            const batch = chunks.slice(i, i + BATCH);
            const vecs = await embed(batch.map((c) => c.text));
            const rows: Stored[] = batch.map((c, j) => {
              const source = sourcesById.get(c.sourceId)!;
              return {
                key: `${userId}:${c.sourceId}:${c.n}`,
                sourceId: c.sourceId,
                n: c.n,
                updatedAt: source.updatedAt,
                date: source.date,
                heavy: source.heavy,
                kind: source.kind,
                text: c.text,
                vec: vecs[j],
              };
            });
            await putChunks(userId, rows);
            setProgress((p) => ({ done: p.done + batch.length, total: p.total }));
          }
        }

        if (cancelled) return;
        const fresh = await loadIndex(userId);
        itemsRef.current = fresh;
        setItems(fresh);
        setStatus("ready");
      } catch {
        if (!cancelled) setStatus("error");
      }
    })();

    return () => {
      cancelled = true;
      started.current = false;
    };
  }, [unlocked]);

  async function search(q: string): Promise<Hit[]> {
    const trimmed = q.trim();
    if (!trimmed) return [];
    const [vec] = await embed([trimmed]);
    return rankSearch({ text: trimmed, vec }, itemsRef.current);
  }

  return { status, progress, items, search };
}
