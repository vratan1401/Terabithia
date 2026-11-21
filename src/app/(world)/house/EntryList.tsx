"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { EmptyState, Tag } from "@/components/ui";
import { Sealed, useOpenedList } from "@/components/vault/Sealed";
import type { Entry, EntryType } from "@/lib/types";

export type ListEntry = Pick<Entry, "id" | "type" | "title" | "body" | "to_whom" | "tags" | "heavy"> & {
  /** Pre-formatted on the server (IST). */
  date: string;
};

const chip = "pixel-border-thin font-pixel text-base px-3 py-1 cursor-pointer";

/**
 * The house's list of pages. Tags are encrypted, so the tag filter works here in the
 * browser and lives in the URL hash (#tag=…), which is never sent to the server.
 */
export function EntryList({
  entries,
  labels,
  filtered,
  older,
}: {
  entries: ListEntry[];
  labels: Record<EntryType, string>;
  /** A kind filter is active (changes the empty-state wording). */
  filtered: boolean;
  /** Link to the same list with another page of older entries, or null when everything is shown. */
  older: string | null;
}) {
  const [tag, setTagState] = useState<string | null>(null);

  useEffect(() => {
    const read = () => {
      const m = window.location.hash.match(/^#tag=(.+)$/);
      setTagState(m ? decodeURIComponent(m[1]) : null);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  function setTag(t: string | null) {
    const url = window.location.pathname + window.location.search + (t ? `#tag=${encodeURIComponent(t)}` : "");
    window.history.replaceState(null, "", url);
    setTagState(t);
  }

  const flat = useMemo(() => entries.flatMap((e) => e.tags), [entries]);
  const opened = useOpenedList(flat);
  const tagsById = useMemo(() => {
    const map = new Map<string, string[]>();
    if (!opened) return map;
    let i = 0;
    for (const e of entries) {
      map.set(e.id, opened.slice(i, i + e.tags.length));
      i += e.tags.length;
    }
    return map;
  }, [entries, opened]);
  const allTags = useMemo(() => [...new Set(opened ?? [])].sort(), [opened]);

  const shown = tag ? entries.filter((e) => tagsById.get(e.id)?.includes(tag)) : entries;
  // Keep the tag filter (it lives in the hash) when loading older pages; stay where you were.
  const showOlder = older && (
    <Link
      href={older + (tag ? `#tag=${encodeURIComponent(tag)}` : "")}
      scroll={false}
      className={`${chip} inline-block bg-paper hover:bg-cream`}
    >
      Show older pages
    </Link>
  );

  return (
    <>
      {allTags.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-6" aria-label="Filter by tag">
          {allTags.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={tag === t}
              onClick={() => setTag(tag === t ? null : t)}
              className={`${chip} text-sm ${tag === t ? "bg-lavender" : "bg-paper hover:bg-cream"}`}
            >
              #{t}
              {tag === t && " ✕"}
            </button>
          ))}
        </div>
      )}

      {tag && older && (
        <p className="text-ink-soft mb-4">
          Showing #{tag} in your newest {entries.length} pages. Older pages might have it too.
        </p>
      )}

      {shown.length === 0 ? (
        <EmptyState>
          {tag || filtered ? "Nothing here yet with that filter." : "The desk is clear. Want to write something?"}
        </EmptyState>
      ) : (
        <ul className="space-y-5">
          {shown.map((e) => {
            const tags = tagsById.get(e.id) ?? [];
            return (
              <li key={e.id}>
                <Link href={`/house/${e.id}`} className="pixel-border bg-paper p-4 block hover:bg-paper-hi">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-pixel text-lg">
                      {labels[e.type].split(" ")[0]} <Sealed value={e.title} fallback="Untitled" />
                      {e.to_whom && (
                        <span className="text-ink-soft text-base ml-2">
                          to <Sealed value={e.to_whom} />
                        </span>
                      )}
                    </span>
                    <span className="font-pixel text-base text-ink-soft">{e.date}</span>
                  </div>
                  {e.body ? (
                    <Sealed as="p" value={e.body} className="font-read text-ink-soft mt-1 line-clamp-2 whitespace-pre-line" />
                  ) : (
                    <p className="font-pixel text-ink-soft mt-1">Blank page, waiting for you.</p>
                  )}
                  {(tags.length > 0 || e.heavy) && (
                    <div className="flex flex-wrap gap-2 mt-3">
                      {e.heavy && <Tag tone="lavender">heavy</Tag>}
                      {tags.map((t) => (
                        <Tag key={t} tone="sky">
                          #{t}
                        </Tag>
                      ))}
                    </div>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {showOlder && <div className="mt-6 text-center">{showOlder}</div>}
    </>
  );
}
