import Link from "next/link";
import { PendingButton, SaveButton } from "@/components/SaveButton";
import { EmptyState, PageHeader, Panel, Tag } from "@/components/ui";
import { Sealed } from "@/components/vault/Sealed";
import { SealedForm } from "@/components/vault/SealedForm";
import { getProfile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { ANCHOR_WINDOW_DAYS, dayLabel, daysAgoIST, isRecentDay, todayIST } from "@/lib/dates";
import type { Anchor, AnchorLog, AnchorResult } from "@/lib/types";
import { clearAnchorLog, createAnchor, logAnchor, setAnchorStatus } from "./actions";
import { AnchorFields, CADENCE_LABEL } from "./AnchorFields";

const WINDOW = ANCHOR_WINDOW_DAYS;

const RESULT_UI: Record<AnchorResult, { label: string; bg: string }> = {
  done: { label: "Done", bg: "bg-mint" },
  partly: { label: "A little", bg: "bg-butter" },
  not_today: { label: "Not today", bg: "bg-lavender" },
};

const chip = "pixel-border-thin font-pixel text-base px-3 py-1 cursor-pointer hover:brightness-95";
const smallLink = "font-pixel text-sm text-ink-soft hover:text-ink hover:underline underline-offset-4 cursor-pointer";

export default async function HarbourPage({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  const { day: dayParam } = await searchParams;
  const supabase = await createClient();
  const since = daysAgoIST(WINDOW - 1);
  const [profile, anchorsRes, logsRes] = await Promise.all([
    getProfile(),
    supabase.from("anchors").select("*").is("deleted_at", null).order("created_at"),
    supabase.from("anchor_logs").select("*").is("deleted_at", null).gte("date", since),
  ]);
  if (anchorsRes.error) throw anchorsRes.error;
  if (logsRes.error) throw logsRes.error;

  const anchors = (anchorsRes.data ?? []) as Anchor[];
  const logs = (logsRes.data ?? []) as AnchorLog[];
  const selfGuided = profile.guide_mode === "self";
  const today = todayIST();
  const days = Array.from({ length: WINDOW }, (_, i) => daysAgoIST(WINDOW - 1 - i));
  // The day the check-in buttons write to: today, or a recent day picked on the strip (?day=).
  const day = dayParam && isRecentDay(dayParam, WINDOW, today) ? dayParam : today;
  const isToday = day === today;
  const dayHref = (d: string) => (d === today ? "/harbour" : `/harbour?day=${d}`);

  const byAnchor = new Map<string, Map<string, AnchorLog>>();
  for (const l of logs) {
    if (!byAnchor.has(l.anchor_id)) byAnchor.set(l.anchor_id, new Map());
    byAnchor.get(l.anchor_id)!.set(l.date, l);
  }

  const active = anchors.filter((a) => a.status === "active");
  const resting = anchors.filter((a) => a.status !== "active");

  return (
    <div className="space-y-10">
      <PageHeader
        emoji="⚓"
        title="The Harbour"
        subtitle="Little things that keep you steady. Any amount counts, and “not today” is a fine answer."
      />

      {!isToday && active.length > 0 && (
        <div className="bg-butter pixel-border-thin px-4 py-2 flex flex-wrap items-center justify-between gap-2">
          <p className="font-pixel text-base">📅 Filling in {dayLabel(day)}. Tap any square to pick another day.</p>
          <Link href="/harbour" scroll={false} className={smallLink}>
            back to today
          </Link>
        </div>
      )}

      {active.length === 0 ? (
        <EmptyState>The dock is empty. Moor your first anchor below.</EmptyState>
      ) : (
        <div className="grid md:grid-cols-2 gap-8">
          {active.map((a) => {
            const mine = byAnchor.get(a.id) ?? new Map<string, AnchorLog>();
            const dayLog = mine.get(day);
            const showedUp = [...mine.values()].filter((l) => l.result !== "not_today").length;
            return (
              <Panel key={a.id} tone="mint">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-pixel text-xl">
                      <span aria-hidden className="mr-2">
                        {a.emoji || "⛵"}
                      </span>
                      <Sealed value={a.name} />
                    </h2>
                    <p className="text-ink-soft">
                      {CADENCE_LABEL[a.cadence]}
                      {!selfGuided && a.source === "therapist" && " · from therapy"}
                    </p>
                  </div>
                  <Link href={`/harbour/${a.id}`} className={smallLink}>
                    edit
                  </Link>
                </div>
                {a.why && <Sealed as="p" value={a.why} className="font-read mt-2 whitespace-pre-line" />}

                <div className="mt-4 bg-cream pixel-border-thin p-3">
                  <p className="font-pixel text-base mb-2">{isToday ? "Today?" : `${dayLabel(day)}?`}</p>
                  <div className="flex flex-wrap gap-2">
                    {(Object.keys(RESULT_UI) as AnchorResult[]).map((r) => {
                      const picked = dayLog?.result === r;
                      return (
                        <form key={r} action={logAnchor.bind(null, a.id, r, day)}>
                          <PendingButton
                            className={`${chip} ${picked ? RESULT_UI[r].bg : "bg-paper"}`}
                            aria-pressed={picked}
                          >
                            {picked && "✓ "}
                            {RESULT_UI[r].label}
                          </PendingButton>
                        </form>
                      );
                    })}
                    {dayLog && (
                      <form action={clearAnchorLog.bind(null, a.id, day)}>
                        <PendingButton className={`${smallLink} px-2 py-1`}>undo</PendingButton>
                      </form>
                    )}
                  </div>
                </div>

                <div className="mt-4">
                  <div className="flex gap-1">
                    {days.map((d) => {
                      const l = mine.get(d);
                      const label = `${dayLabel(d)}: ${l ? RESULT_UI[l.result].label : "no check-in"}`;
                      return (
                        <Link
                          key={d}
                          href={dayHref(d)}
                          scroll={false}
                          title={label}
                          aria-label={`${label}. Fill in this day`}
                          aria-current={d === day ? "date" : undefined}
                          className={`h-5 flex-1 pixel-border-thin hover:brightness-90 ${l ? RESULT_UI[l.result].bg : "bg-paper"} ${
                            d === day ? "outline-2 outline-offset-2 outline-ink" : ""
                          }`}
                        />
                      );
                    })}
                  </div>
                  <p className="text-base text-ink-soft mt-2">
                    Showed up {showedUp} of the last {WINDOW} days · missed one? Tap its square to fill it in.
                  </p>
                </div>

                <form action={setAnchorStatus.bind(null, a.id, "paused")} className="mt-3 text-right">
                  <PendingButton className={smallLink}>Let it rest for a while</PendingButton>
                </form>
              </Panel>
            );
          })}
        </div>
      )}

      <Panel title="⛵ Moor a new anchor">
        <SealedForm action={createAnchor} className="space-y-4">
          <AnchorFields selfGuided={selfGuided} />
          <SaveButton>Add anchor</SaveButton>
        </SealedForm>
      </Panel>

      {resting.length > 0 && (
        <Panel tone="lavender" title="🌙 Resting anchors">
          <ul className="space-y-3">
            {resting.map((a) => (
              <li key={a.id} className="bg-paper pixel-border-thin px-3 py-2 flex flex-wrap items-center gap-3">
                <span className="flex-1">
                  {a.emoji || "⛵"} <Sealed value={a.name} />{" "}
                  <Tag tone={a.status === "paused" ? "butter" : "paper"}>{a.status === "paused" ? "resting" : "retired"}</Tag>
                  {a.retired_reason && <Sealed value={a.retired_reason} className="block font-read text-ink-soft" />}
                </span>
                <form action={setAnchorStatus.bind(null, a.id, "active")}>
                  <PendingButton className="font-pixel text-sm hover:underline underline-offset-4 cursor-pointer">Bring back</PendingButton>
                </form>
                <Link href={`/harbour/${a.id}`} className={smallLink}>
                  edit
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}
