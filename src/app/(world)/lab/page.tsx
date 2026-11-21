import Link from "next/link";
import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { PendingButton } from "@/components/SaveButton";
import { buttonClass, EmptyState, PageHeader, Panel, PixelButton, TextInput } from "@/components/ui";
import { Sealed } from "@/components/vault/Sealed";
import { SealedForm } from "@/components/vault/SealedForm";
import { seal } from "@/components/vault/seal";
import { getProfile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { prettyDate } from "@/lib/dates";
import type { BringUp, Homework, Session } from "@/lib/types";
import { addBringUp, createHomework, deleteBringUp, resolveBringUp } from "./actions";
import { HomeworkForm } from "./HomeworkForm";
import { HomeworkList } from "./HomeworkList";
import { PAGE_SIZE, pageLimit, pageOf } from "@/lib/paging";
import { labWords } from "@/lib/wording";

const FORMAT_LABEL = { in_person: "in person", online: "online" } as const;

export default async function LabPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const limit = pageLimit((await searchParams).show);
  const supabase = await createClient();
  const [profile, sessionsRes, homeworkRes, bringRes] = await Promise.all([
    getProfile(),
    supabase.from("sessions").select("*").is("deleted_at", null).order("date", { ascending: false }).limit(limit + 1),
    supabase.from("homework").select("*").is("deleted_at", null).order("created_at", { ascending: false }),
    supabase
      .from("bring_up")
      .select("*")
      .is("deleted_at", null)
      .is("resolved_in_session_id", null)
      .order("created_at", { ascending: true }),
  ]);
  for (const r of [sessionsRes, homeworkRes, bringRes]) if (r.error) throw r.error;

  const { rows: sessions, more: olderSessions } = pageOf(sessionsRes.data as Session[] | null, limit);
  const homework = (homeworkRes.data ?? []) as Homework[];
  const bringUp = (bringRes.data ?? []) as BringUp[];
  const open = homework.filter((h) => h.status === "todo" || h.status === "doing");
  const closed = homework.filter((h) => h.status === "done" || h.status === "skipped");
  const latest = sessions[0];
  const w = labWords(profile.guide_mode);

  return (
    <div className="space-y-10">
      <PageHeader
        emoji="🔬"
        title="The Lab"
        subtitle={w.subtitle}
        actions={
          <PixelButton href="/lab/sessions/new" tone="sky">
            {w.newSession}
          </PixelButton>
        }
      />

      <div id="bring-up" className="scroll-mt-20">
        <Panel tone="butter" title={w.bringTitle}>
          <SealedForm action={addBringUp} className="flex items-start gap-3 mb-4">
            <TextInput name="text" required maxLength={1000} {...seal("text")} placeholder={w.bringPlaceholder} aria-label="New item" className="flex-1 min-w-0" />
            <PendingButton className={buttonClass("butter", "shrink-0")}>Add</PendingButton>
          </SealedForm>
          {bringUp.length === 0 ? (
            <p className="text-ink-soft">{w.bringEmpty}</p>
          ) : (
            <ul className="space-y-2">
              {bringUp.map((b) => (
                <li key={b.id} className="flex items-start gap-3 bg-paper pixel-border-thin px-3 py-2">
                  <Sealed value={b.text} className="font-read flex-1 whitespace-pre-line" />
                  {latest && (
                    <form action={resolveBringUp.bind(null, b.id, latest.id)}>
                      <PendingButton
                        className="font-pixel text-sm hover:underline underline-offset-4 cursor-pointer"
                        title={w.resolveHint(prettyDate(latest.date))}
                      >
                        {w.resolve}
                      </PendingButton>
                    </form>
                  )}
                  <form action={deleteBringUp.bind(null, b.id)}>
                    <ConfirmSubmit message="Remove this from the list?">Remove</ConfirmSubmit>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel tone="paper" title={w.hwTitle}>
        {open.length === 0 ? (
          <p className="text-ink-soft mb-4">{w.hwNoneOpen}</p>
        ) : (
          <HomeworkList items={open} words={w} />
        )}

        <details className="mt-6">
          <summary className="font-pixel text-base cursor-pointer">{w.hwAdd}</summary>
          <div className="mt-4">
            <HomeworkForm action={createHomework} sessions={sessions} submitLabel={w.hwAddButton} words={w} />
          </div>
        </details>

        {closed.length > 0 && (
          <details className="mt-4">
            <summary className="font-pixel text-base cursor-pointer">
              Finished & skipped ({closed.length})
            </summary>
            <div className="mt-4">
              <HomeworkList items={closed} words={w} />
            </div>
          </details>
        )}
      </Panel>

      <div id="sessions" className="scroll-mt-20">
        <Panel tone="sky" title={w.sessionsTitle}>
          {sessions.length === 0 ? (
            <EmptyState>{w.sessionsEmpty}</EmptyState>
          ) : (
            <ul className="space-y-3">
              {sessions.map((s) => (
                <li key={s.id}>
                  <Link href={`/lab/sessions/${s.id}`} className="bg-paper pixel-border-thin p-3 block hover:bg-paper-hi">
                    <div className="flex flex-wrap justify-between gap-2">
                      <span className="font-pixel text-lg">
                        {s.number ? `${w.session} #${s.number}` : w.session} · {prettyDate(s.date)}
                      </span>
                      {w.showFormat && s.format && <span className="text-ink-soft">{FORMAT_LABEL[s.format]}</span>}
                    </div>
                    {s.takeaways ? (
                      <Sealed as="p" value={s.takeaways} className="font-read text-ink-soft line-clamp-2 mt-1 whitespace-pre-line" />
                    ) : s.prep_notes ? (
                      <p className="font-read text-ink-soft line-clamp-2 mt-1 whitespace-pre-line">
                        {w.prepPrefix}: <Sealed value={s.prep_notes} />
                      </p>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {olderSessions && (
            <div className="mt-5 text-center">
              <Link
                href={`/lab?show=${limit + PAGE_SIZE}#sessions`}
                scroll={false}
                className="pixel-border-thin font-pixel text-base px-3 py-1 inline-block bg-paper hover:bg-cream"
              >
                {w.sessionsOlder}
              </Link>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
