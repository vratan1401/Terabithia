import Link from "next/link";
import { PendingButton } from "@/components/SaveButton";
import { Tag } from "@/components/ui";
import { prettyDate } from "@/lib/dates";
import type { Homework, HomeworkStatus } from "@/lib/types";
import { setHomeworkStatus, startHomeworkWriting } from "./actions";
import type { LabWords } from "./wording";

export const STATUS_LABEL: Record<HomeworkStatus, string> = {
  todo: "To do",
  doing: "In progress",
  done: "Done",
  skipped: "Skipped",
};

const STATUS_TONE = { todo: "paper", doing: "butter", done: "mint", skipped: "lavender" } as const;

const chip =
  "pixel-border-thin font-pixel text-sm px-2.5 py-1 cursor-pointer hover:brightness-95 disabled:cursor-default";

/** Homework rows with one-click status changes. */
export function HomeworkList({ items, words }: { items: Homework[]; words: LabWords }) {
  return (
    <ul className="space-y-4">
      {items.map((h) => (
        <li key={h.id} className="pixel-border-thin bg-paper p-3 space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <Link href={`/lab/homework/${h.id}`} className="font-pixel text-lg hover:underline underline-offset-4">
              {h.title}
            </Link>
            <span className="flex gap-2 items-center">
              {h.discuss_next_session && <Tag tone="butter">{words.hwDiscussTag}</Tag>}
              <Tag tone={STATUS_TONE[h.status]}>{STATUS_LABEL[h.status]}</Tag>
            </span>
          </div>
          {h.instructions && <p className="font-read text-ink-soft whitespace-pre-line">{h.instructions}</p>}
          {h.due_date && <p className="text-base text-ink-soft">Gently aiming for {prettyDate(h.due_date)}</p>}
          <div className="flex flex-wrap gap-2 pt-1">
            {(Object.keys(STATUS_LABEL) as HomeworkStatus[]).map((s) => (
              <form key={s} action={setHomeworkStatus.bind(null, h.id, s)}>
                <PendingButton
                  className={`${chip} ${h.status === s ? "bg-butter" : "bg-cream"}`}
                  disabled={h.status === s}
                  aria-pressed={h.status === s}
                >
                  {STATUS_LABEL[s]}
                </PendingButton>
              </form>
            ))}
            <form action={startHomeworkWriting.bind(null, h.id)} className="ml-auto">
              <PendingButton className={`${chip} bg-mint`}>{h.entry_id ? "📖 Open writing" : "✏️ Start writing"}</PendingButton>
            </form>
          </div>
        </li>
      ))}
    </ul>
  );
}
