import Link from "next/link";
import { EmptyState, PageHeader, PixelButton, Tag } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { prettyDate } from "@/lib/dates";
import { getProfile } from "@/lib/profile";
import type { Entry, EntryType } from "@/lib/types";
import { typeLabels } from "./EntryForm";

const FILTER_KEYS: (EntryType | "all")[] = ["all", "journal", "letter", "reflection", "homework"];

export default async function HousePage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; tag?: string }>;
}) {
  const { type, tag } = await searchParams;
  const supabase = await createClient();

  const labels = typeLabels((await getProfile()).guide_mode);
  const FILTERS = FILTER_KEYS.map((key) => ({ key, label: key === "all" ? "Everything" : labels[key] }));

  let query = supabase
    .from("entries")
    .select("*")
    .is("deleted_at", null)
    // Jottings live in the pedestal book (/book), not the house.
    .neq("template", "jotting")
    .order("created_at", { ascending: false })
    .limit(200);
  if (type && FILTER_KEYS.includes(type as EntryType) && type !== "all") query = query.eq("type", type);
  if (tag) query = query.contains("tags", [tag]);

  const { data, error } = await query;
  if (error) throw error;
  const entries = (data ?? []) as Entry[];

  const href = (t?: string, g?: string) => {
    const p = new URLSearchParams();
    if (t && t !== "all") p.set("type", t);
    if (g) p.set("tag", g);
    const s = p.toString();
    return s ? `/house?${s}` : "/house";
  };

  return (
    <div>
      <PageHeader
        emoji="🏠"
        title="My House"
        subtitle="Letters, journal pages and reflections. Nobody reads these but you."
        actions={
          <>
            <PixelButton href="/house/new?type=letter" tone="butter">
              ✉️ New letter
            </PixelButton>
            <PixelButton href="/house/new" tone="mint">
              ✏️ Write
            </PixelButton>
          </>
        }
      />

      <div className="flex flex-wrap gap-2 mb-6">
        {FILTERS.map((f) => {
          const active = (type ?? "all") === f.key;
          return (
            <Link
              key={f.key}
              href={href(f.key, tag)}
              className={`pixel-border-thin font-pixel text-base px-3 py-1 ${active ? "bg-butter" : "bg-paper hover:bg-cream"}`}
            >
              {f.label}
            </Link>
          );
        })}
        {tag && (
          <Link href={href(type)} className="pixel-border-thin font-pixel text-base px-3 py-1 bg-lavender">
            #{tag} ✕
          </Link>
        )}
      </div>

      {entries.length === 0 ? (
        <EmptyState>
          {tag || type ? "Nothing here yet with that filter." : "The desk is clear. Want to write something?"}
        </EmptyState>
      ) : (
        <ul className="space-y-5">
          {entries.map((e) => (
            <li key={e.id}>
              <Link href={`/house/${e.id}`} className="pixel-border bg-paper p-4 block hover:bg-paper-hi">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-pixel text-lg">
                    {labels[e.type].split(" ")[0]} {e.title || "Untitled"}
                    {e.to_whom && <span className="text-ink-soft text-base ml-2">to {e.to_whom}</span>}
                  </span>
                  <span className="font-pixel text-base text-ink-soft">{prettyDate(e.created_at)}</span>
                </div>
                {e.body ? (
                  <p className="font-read text-ink-soft mt-1 line-clamp-2 whitespace-pre-line">{e.body}</p>
                ) : (
                  <p className="font-pixel text-ink-soft mt-1">Blank page, waiting for you.</p>
                )}
                {(e.tags.length > 0 || e.heavy) && (
                  <div className="flex flex-wrap gap-2 mt-3">
                    {e.heavy && <Tag tone="lavender">heavy</Tag>}
                    {e.tags.map((t) => (
                      <Tag key={t} tone="sky">
                        #{t}
                      </Tag>
                    ))}
                  </div>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
