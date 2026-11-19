import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { PendingButton, SaveButton } from "@/components/SaveButton";
import { DialogBox, EmptyState, Field, PageHeader, PaperArea, TextArea, TextInput, Tag, buttonClass } from "@/components/ui";
import { Sealed } from "@/components/vault/Sealed";
import { SealedForm } from "@/components/vault/SealedForm";
import { seal } from "@/components/vault/seal";
import { createClient } from "@/lib/supabase/server";
import { prettyDate } from "@/lib/dates";
import type { Chapter, Entry } from "@/lib/types";
import {
  addJotting,
  closeChapter,
  deleteChapter,
  deleteJotting,
  reopenChapter,
  updateChapter,
  updateJotting,
} from "../actions";
import { BookSpread, PageTitle, chapterDates } from "../BookSpread";

const SAVED: Record<string, string> = {
  new: "A fresh chapter. Jot down whatever comes, whenever it comes.",
  chapter: "Saved. The chapter's details are up to date.",
  closed: "Chapter closed. It stays right here whenever you want to read it again.",
  reopened: "Reopened. There's more to write, and that's fine.",
  jot: "Jotted down and kept safe. 🌱",
  "jot-edit": "Saved your changes.",
  "jot-away": "Put away. It's gone from the book but stays in your backups.",
};

export default async function ChapterPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  const [{ id }, { saved }] = await Promise.all([params, searchParams]);
  const supabase = await createClient();

  const [{ data: chapter, error: chapterError }, { data: jots, error: jotsError }] = await Promise.all([
    supabase.from("chapters").select("*").eq("id", id).is("deleted_at", null).maybeSingle(),
    supabase
      .from("entries")
      .select("id,title,body,created_at,updated_at")
      .eq("chapter_id", id)
      .eq("template", "jotting")
      .is("deleted_at", null)
      .order("created_at", { ascending: false }),
  ]);
  if (chapterError) throw chapterError;
  if (jotsError) throw jotsError;
  if (!chapter) notFound();
  const c = chapter as Chapter;
  const jottings = (jots ?? []) as Pick<Entry, "id" | "title" | "body" | "created_at" | "updated_at">[];
  const savedMsg = saved ? SAVED[saved] : undefined;

  return (
    <div className="space-y-6">
      <Link href="/book" className="font-pixel text-base text-ink-soft hover:text-ink">
        ← Back to all chapters
      </Link>
      <PageHeader emoji="📖" title={<Sealed value={c.title} />} subtitle={chapterDates(c.start_date, c.end_date)} />

      {savedMsg && (
        <DialogBox speaker="Pip" showArrow={false}>
          <span role="status">{savedMsg}</span>
        </DialogBox>
      )}

      <BookSpread
        left={
          <div className="space-y-6">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-3">
                {c.end_date ? <Tag tone="lavender">closed</Tag> : <Tag tone="mint">still open</Tag>}
              </div>
              {c.notes ? (
                <Sealed as="p" value={c.notes} className="font-read whitespace-pre-line" />
              ) : (
                <p className="font-pixel text-base text-ink-soft">No notes about this chapter yet.</p>
              )}
            </div>

            <details className="pixel-border-thin bg-cream p-3">
              <summary className="font-pixel text-base cursor-pointer">✏️ Edit this chapter</summary>
              <SealedForm action={updateChapter.bind(null, c.id)} draft={`chapter:${c.id}`} className="space-y-4 mt-4">
                <Field label="Title">
                  <TextInput name="title" required maxLength={200} {...seal("text", c.title)} />
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Began">
                    <TextInput type="date" name="start_date" required defaultValue={c.start_date} />
                  </Field>
                  <Field label="Ended" hint="Leave empty while it's still going.">
                    <TextInput type="date" name="end_date" defaultValue={c.end_date ?? ""} />
                  </Field>
                </div>
                <Field label="Notes">
                  <TextArea name="notes" rows={5} maxLength={100_000} {...seal("text", c.notes)} />
                </Field>
                <SaveButton>Save chapter</SaveButton>
              </SealedForm>
            </details>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              {c.end_date ? (
                <form action={reopenChapter.bind(null, c.id)}>
                  <PendingButton className={buttonClass("paper")}>Reopen this chapter</PendingButton>
                </form>
              ) : (
                <form action={closeChapter.bind(null, c.id)}>
                  <PendingButton className={buttonClass("lavender")}>Close this chapter</PendingButton>
                </form>
              )}
              <form action={deleteChapter.bind(null, c.id)}>
                <ConfirmSubmit message="Put this chapter away? It and its jottings disappear from the book but stay in your backups.">
                  Put this chapter away
                </ConfirmSubmit>
              </form>
            </div>
          </div>
        }
        right={
          <div className="space-y-6">
            <div>
              <PageTitle>Jot something down</PageTitle>
              <SealedForm action={addJotting.bind(null, c.id)} draft={`jotting:new:${c.id}`} className="space-y-3">
                <PaperArea
                  name="body"
                  {...seal("raw")}
                  maxLength={200_000}
                  rows={6}
                  required
                  aria-label="Your jotting"
                  placeholder="Anything at all. A thought, a moment, a line you want to remember."
                />
                <SaveButton>Keep it</SaveButton>
              </SealedForm>
            </div>

            <div>
              <h3 className="font-pixel text-lg mb-3">
                Jottings{jottings.length > 0 && <span className="text-ink-soft"> ({jottings.length})</span>}
              </h3>
              {jottings.length === 0 ? (
                <EmptyState>Nothing jotted here yet. Even one line counts.</EmptyState>
              ) : (
                <ol className="space-y-4">
                  {jottings.map((j) => (
                    <li key={j.id} className="pixel-border-thin bg-cream p-3">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <Sealed value={j.title} fallback={prettyDate(j.created_at)} className="font-pixel text-base" />
                        {j.title && <span className="font-pixel text-base text-ink-soft">{prettyDate(j.created_at)}</span>}
                      </div>
                      <Sealed as="p" value={j.body} className="font-read whitespace-pre-line mt-2" />
                      <details className="mt-3">
                        <summary className="font-pixel text-base text-ink-soft hover:text-ink cursor-pointer">Edit</summary>
                        <SealedForm action={updateJotting.bind(null, c.id, j.id)} draft={`jotting:${j.id}`} className="space-y-3 mt-3">
                          <Field label="Title (optional)">
                            <TextInput name="title" maxLength={200} {...seal("text", j.title)} />
                          </Field>
                          <TextArea name="body" rows={6} required maxLength={200_000} aria-label="Jotting" {...seal("raw", j.body)} />
                          <SaveButton>Save changes</SaveButton>
                        </SealedForm>
                        <form action={deleteJotting.bind(null, c.id, j.id)} className="mt-3 text-right">
                          <ConfirmSubmit message="Put this jotting away? It disappears from the book but stays in your backups.">
                            Put this away
                          </ConfirmSubmit>
                        </form>
                      </details>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        }
      />
    </div>
  );
}
