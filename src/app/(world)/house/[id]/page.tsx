import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { DialogBox, PageHeader, Panel } from "@/components/ui";
import { Sealed } from "@/components/vault/Sealed";
import { createClient } from "@/lib/supabase/server";
import { prettyDate } from "@/lib/dates";
import { getProfile } from "@/lib/profile";
import type { Entry, Homework } from "@/lib/types";
import { deleteEntry, updateEntry } from "../actions";
import { STATUS_LABEL } from "../../lab/HomeworkList";
import { typeLabels } from "@/lib/wording";
import { EntryForm } from "../EntryForm";

export default async function EntryPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  const [{ id }, { saved }] = await Promise.all([params, searchParams]);
  const supabase = await createClient();

  const [profile, { data: entry }, { data: linkedHomework }] = await Promise.all([
    getProfile(),
    supabase.from("entries").select("*").eq("id", id).is("deleted_at", null).maybeSingle(),
    supabase.from("homework").select("id,title,status").eq("entry_id", id).is("deleted_at", null).limit(1).maybeSingle(),
  ]);
  if (!entry) notFound();
  const e = entry as Entry;
  const hw = linkedHomework as Pick<Homework, "id" | "title" | "status"> | null;
  const hwWord = profile.guide_mode === "self" ? "practice" : "homework";

  return (
    <div className="space-y-6">
      <Link href="/house" className="font-pixel text-base text-ink-soft hover:text-ink">
        ← Back to the house
      </Link>
      <PageHeader
        emoji={typeLabels(profile.guide_mode)[e.type].split(" ")[0]}
        title={<Sealed value={e.title} fallback="Untitled" />}
        subtitle={`Started ${prettyDate(e.created_at)} · last touched ${prettyDate(e.updated_at)}`}
      />

      {saved && (
        <DialogBox speaker="Pip" showArrow={false}>
          Saved and tucked away safely. 🌱
        </DialogBox>
      )}

      {hw && (
        <p className="font-pixel text-base text-ink-soft">
          This is your writing for {hwWord}{" "}
          <Link href="/lab" className="font-pixel text-ink underline underline-offset-4">
            “<Sealed value={hw.title} />”
          </Link>{" "}
          ({STATUS_LABEL[hw.status].toLowerCase()}).
        </p>
      )}

      <Panel>
        <EntryForm action={updateEntry.bind(null, e.id)} entry={e} submitLabel="Save changes" guideMode={profile.guide_mode} />
      </Panel>

      <form action={deleteEntry.bind(null, e.id)} className="text-right">
        <ConfirmSubmit message="Put this page away? It disappears from the house but stays in your backups.">
          Put this page away
        </ConfirmSubmit>
      </form>
    </div>
  );
}
