import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { PendingButton } from "@/components/SaveButton";
import { DialogBox, PageHeader, Panel } from "@/components/ui";
import { Sealed } from "@/components/vault/Sealed";
import { createClient } from "@/lib/supabase/server";
import { prettyDate, todayIST } from "@/lib/dates";
import { getProfile } from "@/lib/profile";
import type { BringUp, Homework, Session } from "@/lib/types";
import {
  createHomework,
  deleteSession,
  reopenBringUp,
  resolveBringUp,
  updateSession,
} from "../../actions";
import { HomeworkForm } from "../../HomeworkForm";
import { HomeworkList } from "../../HomeworkList";
import { SessionForm } from "../../SessionForm";
import { labWords } from "@/lib/wording";

export default async function SessionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  const [{ id }, { saved }] = await Promise.all([params, searchParams]);
  const supabase = await createClient();

  const [profile, sessionRes, hwRes, openRes, resolvedRes] = await Promise.all([
    getProfile(),
    supabase.from("sessions").select("*").eq("id", id).is("deleted_at", null).maybeSingle(),
    supabase.from("homework").select("*").eq("session_id", id).is("deleted_at", null).order("created_at"),
    supabase
      .from("bring_up")
      .select("*")
      .is("deleted_at", null)
      .is("resolved_in_session_id", null)
      .order("created_at"),
    supabase
      .from("bring_up")
      .select("*")
      .is("deleted_at", null)
      .eq("resolved_in_session_id", id)
      .order("created_at"),
  ]);
  if (!sessionRes.data) notFound();
  const s = sessionRes.data as Session;
  const homework = (hwRes.data ?? []) as Homework[];
  const openItems = (openRes.data ?? []) as BringUp[];
  const resolved = (resolvedRes.data ?? []) as BringUp[];
  const w = labWords(profile.guide_mode);

  return (
    <div className="space-y-8">
      <Link href="/lab" className="font-pixel text-base text-ink-soft hover:text-ink">
        ← Back to the lab
      </Link>
      <PageHeader
        emoji={w.sessionEmoji}
        title={`${s.number ? `${w.session} #${s.number}` : w.session} · ${prettyDate(s.date)}`}
      />

      {saved && (
        <DialogBox speaker="Pip" showArrow={false}>
          {w.sessionSaved}
        </DialogBox>
      )}

      {(openItems.length > 0 || resolved.length > 0) && (
        <Panel tone="butter" title={w.bringOnSession}>
          <ul className="space-y-2">
            {openItems.map((b) => (
              <li key={b.id} className="flex items-start gap-3 bg-paper pixel-border-thin px-3 py-2">
                <Sealed value={b.text} className="font-read flex-1 whitespace-pre-line" />
                <form action={resolveBringUp.bind(null, b.id, s.id)}>
                  <PendingButton className="font-pixel text-sm hover:underline underline-offset-4 cursor-pointer">
                    {w.resolve}
                  </PendingButton>
                </form>
              </li>
            ))}
            {resolved.map((b) => (
              <li key={b.id} className="flex items-start gap-3 bg-mint/25 pixel-border-thin px-3 py-2">
                <span className="font-read flex-1 whitespace-pre-line">
                  ✓ <Sealed value={b.text} />
                </span>
                <form action={reopenBringUp.bind(null, b.id, s.id)}>
                  <PendingButton className="font-pixel text-sm text-ink-soft hover:underline underline-offset-4 cursor-pointer">
                    Undo
                  </PendingButton>
                </form>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel>
        <SessionForm action={updateSession.bind(null, s.id)} session={s} defaultDate={todayIST()} submitLabel={w.sessionSave} words={w} />
      </Panel>

      <Panel tone="peach" title={w.hwFromSessionTitle}>
        {homework.length > 0 ? (
          <HomeworkList items={homework} words={w} />
        ) : (
          <p className="text-ink-soft">None yet.</p>
        )}
        <details className="mt-5">
          <summary className="font-pixel text-base cursor-pointer">{w.hwAddFromSession}</summary>
          <div className="mt-4">
            <HomeworkForm action={createHomework} fixedSessionId={s.id} submitLabel={w.hwAddButton} words={w} />
          </div>
        </details>
      </Panel>

      <form action={deleteSession.bind(null, s.id)} className="text-right">
        <ConfirmSubmit message={w.sessionRemoveConfirm}>{w.sessionRemove}</ConfirmSubmit>
      </form>
    </div>
  );
}
