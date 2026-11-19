import { SaveButton } from "@/components/SaveButton";
import { SealedForm } from "@/components/vault/SealedForm";
import { seal } from "@/components/vault/seal";
import { Field, PaperArea, Select, TextInput } from "@/components/ui";
import type { Entry, EntryType, GuideMode } from "@/lib/types";

export const TYPE_LABELS: Record<EntryType, string> = {
  journal: "📓 Journal",
  letter: "✉️ Letter",
  reflection: "🪞 Reflection",
  homework: "📝 Homework",
  capsule: "⏳ Time capsule",
};

/** Entry kind labels for the user's guide mode (self-guided says "Practice"). */
export function typeLabels(mode: GuideMode): Record<EntryType, string> {
  return mode === "self" ? { ...TYPE_LABELS, homework: "🌱 Practice" } : TYPE_LABELS;
}

/** Shared create/edit form for entries. Title, recipient, writing and tags are encrypted in the browser. */
export function EntryForm({
  action,
  entry,
  defaultType = "journal",
  submitLabel,
  guideMode = "therapist",
}: {
  action: (fd: FormData) => Promise<void>;
  entry?: Entry;
  defaultType?: EntryType;
  submitLabel: string;
  guideMode?: GuideMode;
}) {
  const labels = typeLabels(guideMode);
  return (
    <SealedForm action={action} draft={entry ? `entry:${entry.id}` : "entry:new"} className="space-y-5">
      <div className="grid sm:grid-cols-[180px_1fr] gap-5">
        <Field label="Kind">
          <Select name="type" defaultValue={entry?.type ?? defaultType}>
            {(["journal", "letter", "reflection", "homework"] as const).map((t) => (
              <option key={t} value={t}>
                {labels[t]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Title">
          <TextInput name="title" {...seal("text", entry?.title)} placeholder="Untitled is fine too" maxLength={200} />
        </Field>
      </div>

      <Field label="To (for letters)" hint="Only saved when Kind is Letter.">
        <TextInput name="to_whom" {...seal("text", entry?.to_whom)} maxLength={200} placeholder="Younger me, Mum, the anxiety…" />
      </Field>

      <PaperArea name="body" {...seal("raw", entry?.body)} maxLength={200_000} placeholder="Write whatever wants to come out…" aria-label="Writing" autoFocus={!entry} />

      <div className="grid sm:grid-cols-[1fr_auto] gap-5 items-end">
        <Field label="Tags" hint="Comma separated, e.g. family, work">
          <TextInput name="tags" {...seal("tags", entry?.tags)} />
        </Field>
        <label className="flex items-center gap-2 font-pixel text-base pb-2 cursor-pointer">
          <input type="checkbox" name="heavy" defaultChecked={entry?.heavy ?? false} className="size-5 accent-pink" />
          Heavy one (hide from memories)
        </label>
      </div>

      <SaveButton>{submitLabel}</SaveButton>
    </SealedForm>
  );
}
