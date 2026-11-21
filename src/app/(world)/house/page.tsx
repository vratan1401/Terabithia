import Link from "next/link";
import { PageHeader, PixelButton } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { prettyDate } from "@/lib/dates";
import { PAGE_SIZE, pageLimit, pageOf } from "@/lib/paging";
import { getProfile } from "@/lib/profile";
import type { Entry, EntryType } from "@/lib/types";
import { typeLabels } from "@/lib/wording";
import { EntryList, type ListEntry } from "./EntryList";

const FILTER_KEYS: (EntryType | "all")[] = ["all", "journal", "letter", "reflection", "homework"];

export default async function HousePage({ searchParams }: { searchParams: Promise<{ type?: string; show?: string }> }) {
  const { type, show } = await searchParams;
  const limit = pageLimit(show);
  const supabase = await createClient();

  const labels = typeLabels((await getProfile()).guide_mode);
  const FILTERS = FILTER_KEYS.map((key) => ({ key, label: key === "all" ? "Everything" : labels[key] }));

  let query = supabase
    .from("entries")
    .select("id,type,title,body,to_whom,tags,heavy,created_at")
    .is("deleted_at", null)
    // Jottings live in the pedestal book (/book), not the house.
    .neq("template", "jotting")
    .order("created_at", { ascending: false })
    .limit(limit + 1);
  const kind = type && FILTER_KEYS.includes(type as EntryType) && type !== "all" ? type : null;
  if (kind) query = query.eq("type", kind);

  const { data, error } = await query;
  if (error) throw error;
  const page = pageOf(data as Entry[] | null, limit);
  const older = page.more ? `/house?${kind ? `type=${kind}&` : ""}show=${limit + PAGE_SIZE}` : null;
  const entries: ListEntry[] = page.rows.map((e) => ({
    id: e.id,
    type: e.type,
    title: e.title,
    body: e.body,
    to_whom: e.to_whom,
    tags: e.tags,
    heavy: e.heavy,
    date: prettyDate(e.created_at),
  }));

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

      <div className="flex flex-wrap gap-2 mb-4">
        {FILTERS.map((f) => {
          const active = (kind ?? "all") === f.key;
          return (
            <Link
              key={f.key}
              href={f.key === "all" ? "/house" : `/house?type=${f.key}`}
              className={`pixel-border-thin font-pixel text-base px-3 py-1 ${active ? "bg-butter" : "bg-paper hover:bg-cream"}`}
            >
              {f.label}
            </Link>
          );
        })}
      </div>

      <EntryList entries={entries} labels={labels} filtered={kind !== null} older={older} />
    </div>
  );
}
