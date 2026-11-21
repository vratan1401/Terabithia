// Create/edit a session (a reflection check-in when self-guided). Notes are encrypted in the browser.

import { SaveButton } from "@/components/SaveButton";
import { SealedForm } from "@/components/vault/SealedForm";
import { seal } from "@/components/vault/seal";
import { Field, Select, TextArea, TextInput } from "@/components/ui";
import type { Session } from "@/lib/types";
import type { LabWords } from "@/lib/wording";

const MOODS = [
  { v: "", l: "–" },
  { v: "1", l: "1 · very low" },
  { v: "2", l: "2 · low" },
  { v: "3", l: "3 · okay" },
  { v: "4", l: "4 · good" },
  { v: "5", l: "5 · great" },
];

export function SessionForm({
  action,
  session,
  defaultDate,
  submitLabel,
  words,
}: {
  action: (fd: FormData) => Promise<void>;
  session?: Session;
  defaultDate: string;
  submitLabel: string;
  words: LabWords;
}) {
  return (
    <SealedForm action={action} draft={session ? `session:${session.id}` : "session:new"} className="space-y-5">
      <div className={`grid gap-4 ${words.showFormat ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
        <Field label="Date">
          <TextInput type="date" name="date" required defaultValue={session?.date ?? defaultDate} />
        </Field>
        <Field label="Number" hint="Leave blank to count automatically">
          <TextInput type="number" name="number" min={1} defaultValue={session?.number ?? ""} />
        </Field>
        {words.showFormat ? (
          <Field label="Format">
            <Select name="format" defaultValue={session?.format ?? ""}>
              <option value="">–</option>
              <option value="in_person">In person</option>
              <option value="online">Online</option>
            </Select>
          </Field>
        ) : (
          // Hidden in self-guided mode, but keep any value already saved.
          <input type="hidden" name="format" value={session?.format ?? ""} />
        )}
      </div>

      <Field label={words.before}>
        <TextArea name="prep_notes" rows={5} maxLength={100_000} {...seal("text", session?.prep_notes)} />
      </Field>
      <Field label={words.after}>
        <TextArea name="takeaways" rows={6} maxLength={100_000} {...seal("text", session?.takeaways)} />
      </Field>

      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Mood before">
          <Select name="mood_before" defaultValue={session?.mood_before?.toString() ?? ""}>
            {MOODS.map((m) => (
              <option key={m.v} value={m.v}>
                {m.l}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Mood after">
          <Select name="mood_after" defaultValue={session?.mood_after?.toString() ?? ""}>
            {MOODS.map((m) => (
              <option key={m.v} value={m.v}>
                {m.l}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <SaveButton>{submitLabel}</SaveButton>
    </SealedForm>
  );
}
