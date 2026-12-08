"use client";

import { useState } from "react";
import { EmptyState, Field, PixelButton, TextInput } from "@/components/ui";
import { prettyDate } from "@/lib/dates";
import type { Hit } from "@/lib/ai/rank";
import type { StoredKind } from "@/lib/ai/index-store";
import { useMind } from "@/lib/ai/useMind";
import type { GuideMode } from "@/lib/types";
import { shamanWords } from "@/lib/wording/shaman";
import { Prep } from "./Prep";

export function linkFor(kind: StoredKind, id: string): string {
  if (kind === "session") return `/lab/sessions/${id}`;
  if (kind === "bring_up") return `/lab`;
  return `/house/${id}`;
}

export function MindSearch({ startDate, mode }: { startDate: string; mode: GuideMode }) {
  const words = shamanWords(mode);
  const { status, progress, items, search } = useMind();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [searching, setSearching] = useState(false);

  async function runSearch() {
    setSearching(true);
    try {
      const res = await search(query);
      setHits(res);
    } finally {
      setSearching(false);
    }
  }

  return (
    <div className="space-y-8">
      <p data-mind-status={status} className="font-pixel text-sm text-ink-soft">
        {status === "ready" ? "ready" : status === "error" ? "error" : words.preparing}
        {(status === "loading-model" || status === "indexing") && progress.total > 0
          ? ` (${progress.done}/${progress.total})`
          : ""}
      </p>

      <Field label={words.searchLabel}>
        <div className="flex gap-2">
          <TextInput
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") runSearch();
            }}
            placeholder={words.searchPlaceholder}
            aria-label={words.searchLabel}
          />
          <PixelButton onClick={runSearch} disabled={status !== "ready" || searching}>
            {words.searchButton}
          </PixelButton>
        </div>
      </Field>

      {hits !== null &&
        (hits.length === 0 ? (
          <EmptyState>{words.noResults}</EmptyState>
        ) : (
          <ul className="space-y-3">
            {hits.map((h) => {
              const item = items.find((i) => i.sourceId === h.sourceId && i.n === h.n);
              return (
                <li key={`${h.sourceId}:${h.n}`} data-hit className="pixel-border-thin bg-paper p-4">
                  <p className="font-read">{h.text}</p>
                  {item && (
                    <p className="text-ink-soft text-sm mt-2">
                      <a href={linkFor(item.kind, item.sourceId)}>{prettyDate(item.date)}</a>
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        ))}

      <Prep startDate={startDate} items={items} status={status} mode={mode} />
    </div>
  );
}
