// Builds the Terabithia backup zip.
// - "Download everything" runs in the browser with the unlocked key (`open`): readable Markdown + readable JSON.
// - The weekly cron runs on the server, which can't read anything: encrypted JSON (+ the vault row) only.

import JSZip from "jszip";
import type { SupabaseClient } from "@supabase/supabase-js";
import { EXPORT_TABLES } from "./types";
import { isSealed, sealedArraysOf, sealedColumnsOf } from "./vault/fields";
import type { Anchor, AnchorLog, BringUp, Chapter, Entry, Homework, Session } from "./types";
import { prettyDate, todayIST } from "./dates";

type Row = Record<string, unknown> & { id: string; deleted_at: string | null };
type Tables = Record<(typeof EXPORT_TABLES)[number], Row[]>;

const PAGE = 1000;

/**
 * Fetch every row of a table (including soft-deleted ones, so backups lose nothing).
 * `userId` must be passed when using the service client, which bypasses RLS.
 */
async function fetchAll(supabase: SupabaseClient, table: string, userId?: string): Promise<Row[]> {
  const out: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    let q = supabase.from(table).select("*").order("created_at").order("id").range(from, from + PAGE - 1);
    if (userId) q = q.eq("user_id", userId);
    const { data, error } = await q;
    if (error) throw new Error(`${table}: ${error.message}`);
    out.push(...((data ?? []) as Row[]));
    if (!data || data.length < PAGE) return out;
  }
}

/** ISO timestamp → YYYY-MM-DD in IST. */
function istDate(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(iso));
}

function slug(s: string | null | undefined): string {
  return (
    (s ?? "")
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 50) || "untitled"
  );
}

const live = <T extends Row>(rows: T[]) => rows.filter((r) => !r.deleted_at);

function entryMd(e: Entry): string {
  const meta = [
    `- **Kind:** ${e.type}`,
    `- **Written:** ${prettyDate(e.created_at)} (last edited ${prettyDate(e.updated_at)})`,
    e.to_whom && `- **To:** ${e.to_whom}`,
    e.tags.length > 0 && `- **Tags:** ${e.tags.map((t) => `#${t}`).join(" ")}`,
    e.heavy && `- **Heavy:** yes`,
  ].filter(Boolean);
  return `# ${e.title || "Untitled"}\n\n${meta.join("\n")}\n\n---\n\n${e.body}\n`;
}

/** Entries written in the pedestal book. They go under their chapter, not in the generic folders. */
const isJotting = (e: Entry) => e.template === "jotting";

function chapterMd(c: Chapter, jottings: Entry[]): string {
  const lines = [
    `# ${c.title}`,
    "",
    `- **Began:** ${prettyDate(c.start_date)}`,
    `- **Ended:** ${c.end_date ? prettyDate(c.end_date) : "still open"}`,
    "",
    c.notes || "_(no notes)_",
    "",
    "## Jottings",
    "",
  ];
  if (!jottings.length) lines.push("_(nothing jotted yet)_", "");
  for (const j of [...jottings].sort((a, b) => b.created_at.localeCompare(a.created_at))) {
    lines.push(`### ${prettyDate(j.created_at)}${j.title ? `: ${j.title}` : ""}`, "", j.body, "");
  }
  return lines.join("\n");
}

function sessionMd(s: Session, homework: Homework[]): string {
  const lines = [
    `# ${s.number ? `Session #${s.number}` : "Session"}: ${prettyDate(s.date)}`,
    "",
    s.format && `- **Format:** ${s.format.replace("_", " ")}`,
    s.mood_before != null && `- **Mood before:** ${s.mood_before}/5`,
    s.mood_after != null && `- **Mood after:** ${s.mood_after}/5`,
    "",
    "## Before",
    "",
    s.prep_notes || "_(nothing written)_",
    "",
    "## After",
    "",
    s.takeaways || "_(nothing written)_",
  ];
  if (homework.length) {
    lines.push("", "## Homework from this session", "", ...homework.map((h) => `- [${h.status}] ${h.title}`));
  }
  return lines.filter((l) => l !== false && l !== null).join("\n") + "\n";
}

function homeworkMd(items: Homework[]): string {
  if (!items.length) return "# Homework\n\n_(none)_\n";
  return (
    "# Homework\n\n" +
    items
      .map((h) =>
        [
          `## ${h.title}`,
          `- **Status:** ${h.status}`,
          `- **Added:** ${prettyDate(h.created_at)}`,
          h.due_date && `- **Aiming for:** ${prettyDate(h.due_date)}`,
          h.discuss_next_session && `- **Bring up next session:** yes`,
          h.instructions && `\n${h.instructions}`,
        ]
          .filter(Boolean)
          .join("\n"),
      )
      .join("\n\n") +
    "\n"
  );
}

function anchorsMd(anchors: Anchor[], logs: AnchorLog[]): string {
  if (!anchors.length) return "# Anchors\n\n_(none)_\n";
  const label = { done: "done", partly: "a little", not_today: "not today" } as const;
  return (
    "# Anchors\n\n" +
    anchors
      .map((a) => {
        const mine = logs.filter((l) => l.anchor_id === a.id).sort((x, y) => y.date.localeCompare(x.date));
        return [
          `## ${a.emoji ?? ""} ${a.name}`.trim(),
          `- **Status:** ${a.status}${a.retired_reason ? ` (${a.retired_reason})` : ""}`,
          `- **Cadence:** ${a.cadence} · **from:** ${a.source}`,
          `- **Since:** ${prettyDate(a.started_at)}`,
          a.why && `\n${a.why}`,
          mine.length > 0 &&
            "\n### Check-ins\n\n" +
              mine.map((l) => `- ${l.date}: ${label[l.result]}${l.note ? `: ${l.note}` : ""}`).join("\n"),
        ]
          .filter(Boolean)
          .join("\n");
      })
      .join("\n\n") +
    "\n"
  );
}

function bringUpMd(items: BringUp[], sessions: Session[]): string {
  const open = items.filter((b) => !b.resolved_in_session_id);
  const done = items.filter((b) => b.resolved_in_session_id);
  const sDate = (id: string) => {
    const s = sessions.find((x) => x.id === id);
    return s ? prettyDate(s.date) : "a session";
  };
  return [
    "# Bring to next session",
    "",
    "## Still open",
    "",
    ...(open.length ? open.map((b) => `- ${b.text}`) : ["_(nothing)_"]),
    "",
    "## Talked about",
    "",
    ...(done.length ? done.map((b) => `- ${b.text} _(in ${sDate(b.resolved_in_session_id!)})_`) : ["_(nothing yet)_"]),
    "",
  ].join("\n");
}

const README = (date: string) => `# Terabithia backup: ${date}

- \`markdown/\`: everything as readable Markdown, one file per entry and session.
  Chapters from the book are in \`markdown/book/\`, each with its jottings.
- \`terabithia.json\`: every row of every table, including pages you "put away"
  (they have a \`deleted_at\` date). This is the file to re-import from.

**This copy is unlocked: anyone who opens it can read it.** Keep it somewhere private. 🌳
`;

const README_SEALED = (date: string) => `# Terabithia backup: ${date} (locked)

\`terabithia.json\` holds every row of every table, with your writing still encrypted,
plus your lock (\`vaults\`: salts and wrapped keys only).

It can only be read with your unlock phrase or recovery key. Without them, nobody can open it.
For a readable copy, use Archive → Download everything while you're signed in. 🌳
`;

/** Opens every encrypted value in place (browser only, with the unlocked key). */
async function openTables(tables: Tables, open: (v: string | null) => Promise<string | null>) {
  for (const [table, rows] of Object.entries(tables)) {
    const cols = sealedColumnsOf(table);
    const arrays = sealedArraysOf(table);
    if (!cols.length && !arrays.length) continue;
    for (const row of rows) {
      for (const c of cols) {
        const v = row[c];
        if (isSealed(v)) row[c] = await open(v).catch(() => "🔒 (couldn't be opened)");
      }
      for (const c of arrays) {
        const list = row[c];
        if (Array.isArray(list)) {
          row[c] = await Promise.all(list.map((x) => (isSealed(x) ? open(x).catch(() => "🔒") : x)));
        }
      }
    }
  }
}

export async function buildBackup(
  supabase: SupabaseClient,
  userId?: string,
  opts: { open?: (v: string | null) => Promise<string | null>; type?: "arraybuffer" | "blob" } = {},
): Promise<{ data: ArrayBuffer | Blob; filename: string; counts: Record<string, number> }> {
  const results = await Promise.all(EXPORT_TABLES.map((t) => fetchAll(supabase, t, userId)));
  const tables = Object.fromEntries(EXPORT_TABLES.map((t, i) => [t, results[i]])) as Tables;
  const date = todayIST();
  const counts = Object.fromEntries(EXPORT_TABLES.map((t) => [t, live(tables[t]).length]));
  const type = opts.type ?? "arraybuffer";
  const json = (readable: boolean) =>
    JSON.stringify(
      { app: "terabithia", format_version: 2, readable, exported_at: new Date().toISOString(), tables },
      null,
      2,
    );

  const zip = new JSZip();
  if (!opts.open) {
    zip.file("README.md", README_SEALED(date));
    zip.file("terabithia.json", json(false));
    const data = await zip.generateAsync({ type, compression: "DEFLATE" });
    return { data, filename: `terabithia-backup-${date}-locked.zip`, counts };
  }

  await openTables(tables, opts.open);
  zip.file("README.md", README(date));
  zip.file("terabithia.json", json(true));

  const md = zip.folder("markdown")!;
  const entries = live(tables.entries) as unknown as Entry[];
  const sessions = live(tables.sessions) as unknown as Session[];
  const homework = live(tables.homework) as unknown as Homework[];

  const used = new Set<string>();
  for (const e of entries) {
    if (isJotting(e)) continue; // written out with their chapter below
    let path = `${e.type}s/${istDate(e.created_at)}-${slug(e.title)}.md`;
    if (used.has(path)) path = path.replace(/\.md$/, `-${e.id.slice(0, 6)}.md`);
    used.add(path);
    md.file(path, entryMd(e));
  }
  for (const s of sessions) {
    let path = `sessions/${s.date}-session${s.number ? `-${s.number}` : ""}.md`;
    if (used.has(path)) path = path.replace(/\.md$/, `-${s.id.slice(0, 6)}.md`);
    used.add(path);
    md.file(path, sessionMd(s, homework.filter((h) => h.session_id === s.id)));
  }
  for (const c of live(tables.chapters) as unknown as Chapter[]) {
    let path = `book/${c.start_date}-${slug(c.title)}.md`;
    if (used.has(path)) path = path.replace(/\.md$/, `-${c.id.slice(0, 6)}.md`);
    used.add(path);
    md.file(path, chapterMd(c, entries.filter((e) => isJotting(e) && e.chapter_id === c.id)));
  }
  md.file("homework.md", homeworkMd(homework));
  md.file(
    "anchors.md",
    anchorsMd(live(tables.anchors) as unknown as Anchor[], live(tables.anchor_logs) as unknown as AnchorLog[]),
  );
  md.file("bring-up.md", bringUpMd(live(tables.bring_up) as unknown as BringUp[], sessions));

  const data = await zip.generateAsync({ type, compression: "DEFLATE" });
  return { data, filename: `terabithia-backup-${date}.zip`, counts };
}
