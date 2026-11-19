import Link from "next/link";
import { SaveButton } from "@/components/SaveButton";
import { EmptyState, Field, PageHeader, TextArea, TextInput, Tag } from "@/components/ui";
import { Sealed } from "@/components/vault/Sealed";
import { SealedForm } from "@/components/vault/SealedForm";
import { seal } from "@/components/vault/seal";
import { createClient } from "@/lib/supabase/server";
import { todayIST } from "@/lib/dates";
import type { Chapter } from "@/lib/types";
import { createChapter } from "./actions";
import { BookSpread, PageTitle, chapterDates } from "./BookSpread";

export default async function BookPage() {
  const supabase = await createClient();
  const [chaptersRes, jotsRes] = await Promise.all([
    supabase
      .from("chapters")
      .select("id,title,notes,start_date,end_date")
      .is("deleted_at", null)
      .order("start_date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("entries")
      .select("chapter_id")
      .eq("template", "jotting")
      .not("chapter_id", "is", null)
      .is("deleted_at", null),
  ]);
  if (chaptersRes.error) throw chaptersRes.error;
  if (jotsRes.error) throw jotsRes.error;

  const chapters = (chaptersRes.data ?? []) as Pick<Chapter, "id" | "title" | "notes" | "start_date" | "end_date">[];
  const counts = new Map<string, number>();
  for (const j of (jotsRes.data ?? []) as { chapter_id: string }[]) {
    counts.set(j.chapter_id, (counts.get(j.chapter_id) ?? 0) + 1);
  }

  return (
    <div>
      <PageHeader
        emoji="📖"
        title="The Book"
        subtitle="Chapters of your journey, and anything you want to jot down about them."
      />

      <BookSpread
        left={
          <>
            <PageTitle>Chapters</PageTitle>
            {chapters.length === 0 ? (
              <EmptyState>
                No chapters yet. A chapter can be anything: a season, a move, a new start. Name the one you&apos;re in
                whenever you like.
              </EmptyState>
            ) : (
              <ol className="space-y-3">
                {chapters.map((c) => {
                  const n = counts.get(c.id) ?? 0;
                  return (
                    <li key={c.id}>
                      <Link href={`/book/${c.id}`} className="pixel-border-thin bg-cream hover:bg-paper-hi block p-3">
                        <Sealed value={c.title} className="font-pixel text-lg block" />
                        <span className="flex flex-wrap items-center gap-2 mt-1">
                          <span className="font-pixel text-base text-ink-soft">{chapterDates(c.start_date, c.end_date)}</span>
                          {!c.end_date && <Tag tone="mint">still open</Tag>}
                        </span>
                        {c.notes && <Sealed value={c.notes} className="font-read text-ink-soft mt-2 line-clamp-2 block whitespace-pre-line" />}
                        <span className="font-pixel text-base text-ink-soft block mt-2">
                          ✏️ {n === 0 ? "Nothing jotted yet" : n === 1 ? "1 jotting" : `${n} jottings`}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            )}
          </>
        }
        right={
          <>
            <PageTitle>Start a new chapter</PageTitle>
            <SealedForm action={createChapter} draft="chapter:new" className="space-y-4">
              <Field label="What would you call it?">
                <TextInput name="title" required maxLength={200} {...seal("text")} placeholder="e.g. The autumn I started again" />
              </Field>
              <Field label="When did it begin?">
                <TextInput type="date" name="start_date" defaultValue={todayIST()} required />
              </Field>
              <Field label="A few words about it" hint="Optional. You can add or change this later.">
                <TextArea name="notes" rows={4} maxLength={100_000} {...seal("text")} placeholder="What's this chapter about?" />
              </Field>
              <SaveButton>Begin this chapter</SaveButton>
            </SealedForm>
          </>
        }
      />
    </div>
  );
}
