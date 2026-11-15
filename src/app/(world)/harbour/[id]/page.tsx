import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { SaveButton } from "@/components/SaveButton";
import { Field, PageHeader, Panel, Select, TextArea } from "@/components/ui";
import { Sealed } from "@/components/vault/Sealed";
import { SealedForm } from "@/components/vault/SealedForm";
import { seal } from "@/components/vault/seal";
import { createClient } from "@/lib/supabase/server";
import { prettyDate } from "@/lib/dates";
import { getProfile } from "@/lib/profile";
import type { Anchor } from "@/lib/types";
import { deleteAnchor, updateAnchor } from "../actions";
import { AnchorFields } from "../AnchorFields";

export default async function AnchorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const [profile, { data }] = await Promise.all([
    getProfile(),
    supabase.from("anchors").select("*").eq("id", id).is("deleted_at", null).maybeSingle(),
  ]);
  if (!data) notFound();
  const a = data as Anchor;

  return (
    <div className="space-y-6">
      <Link href="/harbour" className="font-pixel text-base text-ink-soft hover:text-ink">
        ← Back to the harbour
      </Link>
      <PageHeader emoji={a.emoji || "⛵"} title={<Sealed value={a.name} />} subtitle={`Moored since ${prettyDate(a.started_at)}`} />
      <Panel>
        <SealedForm action={updateAnchor.bind(null, a.id)} className="space-y-4">
          <AnchorFields anchor={a} selfGuided={profile.guide_mode === "self"} />
          <Field label="Status">
            <Select name="status" defaultValue={a.status}>
              <option value="active">Active</option>
              <option value="paused">Resting for now</option>
              <option value="retired">Retired (it did its job)</option>
            </Select>
          </Field>
          <Field label="If retiring: why? (optional)">
            <TextArea name="retired_reason" rows={2} maxLength={2000} {...seal("text", a.retired_reason)} />
          </Field>
          <SaveButton>Save</SaveButton>
        </SealedForm>
      </Panel>
      <form action={deleteAnchor.bind(null, a.id)} className="text-right">
        <ConfirmSubmit message="Remove this anchor from the harbour? Its history stays in your backups.">
          Remove anchor
        </ConfirmSubmit>
      </form>
    </div>
  );
}
