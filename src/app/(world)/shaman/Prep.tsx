"use client";

import { useEffect, useState } from "react";
import { Panel, Tag } from "@/components/ui";
import { prettyDate } from "@/lib/dates";
import { embed } from "@/lib/ai/embedder";
import { canWriteNotes, writeNote } from "@/lib/ai/generator";
import { crisis } from "@/lib/ai/grounded";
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
  const [canWrite, setCanWrite] = useState(false);
  const [writing, setWriting] = useState(false);
  const [note, setNote] = useState<string[] | null>(null);
  const [writeFailed, setWriteFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    canWriteNotes().then((ok) => {
      if (!cancelled) setCanWrite(ok);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (status !== "ready") return;
    let cancelled = false;

    (async () => {
      const inWindow = items.filter((i) => i.date >= startDate && (includeHeavy || !i.heavy));
      const sentenceRows = inWindow.flatMap((i) =>
        splitSentences(i.text).map((text) => ({ sourceId: i.sourceId, date: i.date, text })),
      );

      if (sentenceRows.length === 0) {
        if (!cancelled) {
          setThemeList([]);
          setNote(null);
          setWriteFailed(false);
        }
        return;
      }

      const vecs = await embed(sentenceRows.map((s) => s.text));
      if (cancelled) return;
      const sentences = sentenceRows.map((s, j) => ({ ...s, vec: vecs[j] }));
      setThemeList(themes(sentences));
      setNote(null);
      setWriteFailed(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [status, items, startDate, includeHeavy]);

  const kindOf = (sourceId: string): Stored["kind"] => items.find((i) => i.sourceId === sourceId)?.kind ?? "entry";
  const n = themeList?.reduce((sum, t) => sum + t.quotes.length, 0) ?? 0;

  const flatQuotes = themeList?.flatMap((t) => t.quotes) ?? [];
  const hasCrisis = flatQuotes.some((q) => crisis(q.text));

  const handleWriteNote = async () => {
    if (!themeList) return;
    setWriting(true);
    setWriteFailed(false);
    try {
      const result = await writeNote(themeList, () => {});
      setNote(result ?? []);
    } catch {
      setWriteFailed(true);
    } finally {
      setWriting(false);
    }
  };

  const citationRe = /\[(\d+)\]([.!?]?)\s*$/;
  const renderSentence = (sentence: string, key: number) => {
    const match = citationRe.exec(sentence);
    if (!match) return <li key={key}>{sentence}</li>;
    const quote = flatQuotes[Number(match[1]) - 1];
    const body = sentence.slice(0, match.index);
    return (
      <li key={key} className="font-read">
        {body}
        {quote ? (
          <a href={linkFor(kindOf(quote.sourceId), quote.sourceId)}>
            [{match[1]}]{match[2]}
          </a>
        ) : (
          `[${match[1]}]${match[2]}`
        )}
      </li>
    );
  };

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

            {hasCrisis ? (
              <p className="font-read">{words.crisisLine}</p>
            ) : canWrite ? (
              <div className="font-read">
                {writing ? (
                  <p className="text-ink-soft">{words.writingNote}</p>
                ) : note && note.length > 0 ? (
                  <ul className="space-y-1">{note.map((sentence, i) => renderSentence(sentence, i))}</ul>
                ) : note ? (
                  <p className="text-ink-soft">{words.noteEmpty}</p>
                ) : (
                  <>
                    {writeFailed && <p className="text-ink-soft mb-2">{words.writeNoteFailed}</p>}
                    <button
                      type="button"
                      className="font-pixel text-sm underline"
                      onClick={() => {
                        if (window.confirm(words.writeNoteConfirm)) {
                          void handleWriteNote();
                        }
                      }}
                    >
                      {words.writeNote}
                    </button>
                  </>
                )}
              </div>
            ) : null}
          </div>
        ))}
    </Panel>
  );
}
