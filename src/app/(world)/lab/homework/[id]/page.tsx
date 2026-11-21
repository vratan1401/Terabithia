import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { PageHeader, Panel } from "@/components/ui";
import { Sealed } from "@/components/vault/Sealed";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/profile";
import type { Homework, Session } from "@/lib/types";
import { deleteHomework, updateHomework } from "../../actions";
import { HomeworkForm } from "../../HomeworkForm";
import { labWords } from "@/lib/wording";

export default async function HomeworkPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const [profile, hwRes, sessionsRes] = await Promise.all([
    getProfile(),
    supabase.from("homework").select("*").eq("id", id).is("deleted_at", null).maybeSingle(),
    supabase.from("sessions").select("id,date,number").is("deleted_at", null).order("date", { ascending: false }),
  ]);
  if (!hwRes.data) notFound();
  const hw = hwRes.data as Homework;
  const sessions = (sessionsRes.data ?? []) as Pick<Session, "id" | "date" | "number">[];
  const w = labWords(profile.guide_mode);

  return (
    <div className="space-y-6">
      <Link href="/lab" className="font-pixel text-base text-ink-soft hover:text-ink">
        ← Back to the lab
      </Link>
      <PageHeader emoji={w.hwEmoji} title={<Sealed value={hw.title} />} />
      {hw.entry_id && (
        <p>
          <Link href={`/house/${hw.entry_id}`} className="font-pixel underline underline-offset-4">
            {w.hwOpenWriting}
          </Link>
        </p>
      )}
      <Panel>
        <HomeworkForm action={updateHomework.bind(null, hw.id)} homework={hw} sessions={sessions} submitLabel="Save" words={w} />
      </Panel>
      <form action={deleteHomework.bind(null, hw.id)} className="text-right">
        <ConfirmSubmit message={w.hwRemoveConfirm}>{w.hwRemove}</ConfirmSubmit>
      </form>
    </div>
  );
}
