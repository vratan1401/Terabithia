import { DialogBox, PageHeader, Panel, Tag } from "@/components/ui";
import { DownloadEverything } from "./DownloadEverything";
import { getProfile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { prettyDate } from "@/lib/dates";

const COUNTED = [
  { table: "entries", label: "pages in My House", self: "pages in My House" },
  { table: "sessions", label: "sessions", self: "reflection check-ins" },
  { table: "homework", label: "homework", self: "practice" },
  { table: "anchors", label: "anchors", self: "anchors" },
  { table: "anchor_logs", label: "anchor check-ins", self: "anchor check-ins" },
] as const;

type Run = { id: string; ran_at: string; ok: boolean };

export default async function ArchivePage() {
  const supabase = await createClient();
  const [profile, runsRes, ...counts] = await Promise.all([
    getProfile(),
    supabase.from("backup_runs").select("id,ran_at,ok").is("deleted_at", null).order("ran_at", { ascending: false }).limit(5),
    ...COUNTED.map((c) => supabase.from(c.table).select("id", { count: "exact", head: true }).is("deleted_at", null)),
  ]);
  const runs = (runsRes.data ?? []) as Run[];
  const selfGuided = profile.guide_mode === "self";

  return (
    <div className="space-y-10">
      <PageHeader emoji="💾" title="Archive" subtitle="Your save point. Everything you've written, safely copied." />

      <Panel tone="lavender" title="📦 Download everything">
        <p className="mb-4">
          One zip with every {selfGuided ? "page, check-in, practice" : "page, session, homework"} and anchor as
          readable Markdown, plus a full JSON copy. It&apos;s put together right here in your browser, because only you can unlock your writing.
        </p>
        <ul className="flex flex-wrap gap-2 mb-5">
          {COUNTED.map((c, i) => (
            <li key={c.table}>
              <Tag tone="paper">
                {counts[i].count ?? 0} {selfGuided ? c.self : c.label}
              </Tag>
            </li>
          ))}
        </ul>
        <DownloadEverything />
        <p className="mt-3 text-ink-soft">
          It&apos;s unlocked so you can read it anywhere, so keep the file somewhere private.
        </p>
      </Panel>

      <Panel title="✉️ Weekly email backup">
        <p className="mb-4 text-ink-soft">Every Sunday night (IST) a copy is emailed to you automatically.</p>
        {runs.length === 0 ? (
          <DialogBox speaker="Pip" showArrow={false}>
            No weekly backups have run yet. The first one goes out on Sunday night.
          </DialogBox>
        ) : (
          <ul className="space-y-2">
            {runs.map((r) => (
              <li key={r.id} className="flex items-center gap-3">
                <Tag tone={r.ok ? "mint" : "butter"}>{r.ok ? "sent" : "didn't go through"}</Tag>
                <span>{prettyDate(r.ran_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
