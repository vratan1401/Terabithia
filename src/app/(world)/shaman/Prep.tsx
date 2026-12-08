"use client";

import { useEffect, useState } from "react";
import { Panel, Tag } from "@/components/ui";
import { prettyDate } from "@/lib/dates";
import { embed } from "@/lib/ai/embedder";
import type { Stored } from "@/lib/ai/index-store";
import type { MindStatus } from "@/lib/ai/useMind";
import { splitSentences, themes, type Theme } from "@/lib/ai/themes";
import type { GuideMode } from "@/lib/types";
import { shamanWords } from "@/lib/wording/shaman";
import { linkFor } from "./MindSearch";

export function Prep({
  startDate,
  items,
  status,
  mode,
}: {
  startDate: string;
  items: Stored[];
  status: MindStatus;
  mode: GuideMode;
}) {
  const words = shamanWords(mode);
  const [includeHeavy, setIncludeHeavy] = useState(false);
  const [themeList, setThemeList] = useState<Theme[] | null>(null);

  useEffect(() => {
    if (status !== "ready") return;
    let cancelled = false;

    (async () => {
      const inWindow = items.filter((i) => i.date >= startDate && (includeHeavy || !i.heavy));
      const sentenceRows = inWindow.flatMap((i) =>
        splitSentences(i.text).map((text) => ({ sourceId: i.sourceId, date: i.date, text })),
      );

      if (sentenceRows.length === 0) {
        if (!cancelled) setThemeList([]);
        return;
      }

      const vecs = await embed(sentenceRows.map((s) => s.text));
      if (cancelled) return;
      const sentences = sentenceRows.map((s, j) => ({ ...s, vec: vecs[j] }));
      setThemeList(themes(sentences));
    })();

    return () => {
      cancelled = true;
    };
  }, [status, items, startDate, includeHeavy]);

  const kindOf = (sourceId: string): Stored["kind"] => items.find((i) => i.sourceId === sourceId)?.kind ?? "entry";
  const n = themeList?.reduce((sum, t) => sum + t.quotes.length, 0) ?? 0;

  return (
    <Panel tone="mint" title="🌱 Prep">
      <label className="flex items-center gap-2 mb-4 font-pixel text-sm">
        <input type="checkbox" checked={includeHeavy} onChange={(e) => setIncludeHeavy(e.target.checked)} />
        {words.heavyLabel}
      </label>

      {themeList !== null &&
        (themeList.length === 0 ? (
          <p className="text-ink-soft">{words.themesEmpty}</p>
        ) : (
          <div className="space-y-5">
            <p className="font-pixel">{words.sinceHeading(prettyDate(startDate), n)}</p>
            {themeList.map((theme) => (
              <div key={theme.label}>
                <Tag>{theme.label}</Tag>
                <ul className="mt-2 space-y-1">
                  {theme.quotes.map((q, i) => (
                    <li key={`${q.sourceId}:${i}`} className="font-read">
                      <a href={linkFor(kindOf(q.sourceId), q.sourceId)}>&ldquo;{q.text}&rdquo;</a>{" "}
                      <span className="text-ink-soft text-sm">({prettyDate(q.date)})</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ))}
    </Panel>
  );
}
