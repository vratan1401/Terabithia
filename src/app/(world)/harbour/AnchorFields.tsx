import { Field, Select, TextArea, TextInput } from "@/components/ui";
import { seal } from "@/components/vault/SealedForm";
import type { Anchor } from "@/lib/types";

export const CADENCE_LABEL: Record<Anchor["cadence"], string> = {
  daily: "Daily-ish",
  weekdays: "Weekdays",
  weekly: "Weekly",
  as_needed: "When I need it",
};

/**
 * Name/emoji/why/cadence/source inputs shared by create + edit.
 * Self-guided mode hides "Suggested by" (keeping any saved value).
 * Use inside a <SealedForm>: the name and "why" are encrypted.
 */
export function AnchorFields({ anchor, selfGuided = false }: { anchor?: Anchor; selfGuided?: boolean }) {
  return (
    <>
      <div className="grid grid-cols-[90px_1fr] gap-4">
        <Field label="Emoji">
          <TextInput name="emoji" maxLength={16} defaultValue={anchor?.emoji ?? ""} placeholder="🌊" />
        </Field>
        <Field label="Anchor">
          <TextInput name="name" required maxLength={100} {...seal("text", anchor?.name)} placeholder="Reading, a walk…" />
        </Field>
      </div>
      <Field label="Why it helps (optional)">
        <TextArea name="why" rows={2} maxLength={2000} {...seal("text", anchor?.why)} />
      </Field>
      <div className={`grid gap-4 ${selfGuided ? "" : "sm:grid-cols-2"}`}>
        <Field label="How often">
          <Select name="cadence" defaultValue={anchor?.cadence ?? "daily"}>
            {Object.entries(CADENCE_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </Field>
        {selfGuided ? (
          <input type="hidden" name="source" value={anchor?.source ?? "self"} />
        ) : (
          <Field label="Suggested by">
            <Select name="source" defaultValue={anchor?.source ?? "self"}>
              <option value="self">Me</option>
              <option value="therapist">My therapist</option>
            </Select>
          </Field>
        )}
      </div>
    </>
  );
}
