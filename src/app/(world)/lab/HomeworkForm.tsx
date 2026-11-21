import { SaveButton } from "@/components/SaveButton";
import { SealedForm } from "@/components/vault/SealedForm";
import { seal } from "@/components/vault/seal";
import { Field, Select, TextArea, TextInput } from "@/components/ui";
import { prettyDate } from "@/lib/dates";
import type { Homework, Session } from "@/lib/types";
import { STATUS_LABEL } from "./HomeworkList";
import type { LabWords } from "@/lib/wording";

/** Create/edit homework. Pass `fixedSessionId` to pin it to one session. */
export function HomeworkForm({
  action,
  homework,
  sessions = [],
  fixedSessionId,
  submitLabel,
  words,
}: {
  action: (fd: FormData) => Promise<void>;
  homework?: Homework;
  sessions?: Pick<Session, "id" | "date" | "number">[];
  fixedSessionId?: string;
  submitLabel: string;
  words: LabWords;
}) {
  return (
    <SealedForm
      action={action}
      draft={homework ? `homework:${homework.id}` : `homework:new:${fixedSessionId ?? "lab"}`}
      className="space-y-4"
    >
      <Field label={words.hwQuestion}>
        <TextInput name="title" required maxLength={200} {...seal("text", homework?.title)} placeholder="Write a letter to…" />
      </Field>
      <Field label="Notes / instructions">
        <TextArea name="instructions" rows={3} maxLength={100_000} {...seal("text", homework?.instructions)} />
      </Field>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Aiming for (optional)">
          <TextInput type="date" name="due_date" defaultValue={homework?.due_date ?? ""} />
        </Field>
        {fixedSessionId ? (
          <input type="hidden" name="session_id" value={fixedSessionId} />
        ) : (
          <Field label={words.hwSessionField}>
            <Select name="session_id" defaultValue={homework?.session_id ?? ""}>
              <option value="">{words.hwNoSession}</option>
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.number ? `#${s.number} · ` : ""}
                  {prettyDate(s.date)}
                </option>
              ))}
            </Select>
          </Field>
        )}
      </div>
      {homework && (
        <Field label="Status">
          <Select name="status" defaultValue={homework.status}>
            {Object.entries(STATUS_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <label className="flex items-center gap-2 font-pixel text-base cursor-pointer">
        <input
          type="checkbox"
          name="discuss_next_session"
          defaultChecked={homework?.discuss_next_session ?? false}
          className="size-5 accent-pink"
        />
        {words.hwDiscuss}
      </label>
      <SaveButton>{submitLabel}</SaveButton>
    </SealedForm>
  );
}
