"use client";

import { PendingButton } from "@/components/SaveButton";
import { openValue } from "@/lib/vault/store";
import { startHomeworkWriting } from "./actions";

/** "Start writing" for a homework: opens the title here to tell whether it's a letter. */
export function StartWriting({
  id,
  title,
  hasWriting,
  className,
}: {
  id: string;
  title: string;
  hasWriting: boolean;
  className: string;
}) {
  async function start() {
    const plain = (await openValue(title).catch(() => "")) ?? "";
    await startHomeworkWriting(id, /letter/i.test(plain));
  }
  return (
    <form action={start} className="ml-auto">
      <PendingButton className={className}>{hasWriting ? "📖 Open writing" : "✏️ Start writing"}</PendingButton>
    </form>
  );
}
