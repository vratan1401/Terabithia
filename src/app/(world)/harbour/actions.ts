"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { oneOf, opt, sealedOpt, sealedReq } from "@/lib/forms";
import { todayIST } from "@/lib/dates";
import type { Anchor, AnchorResult } from "@/lib/types";

const CADENCES: readonly Anchor["cadence"][] = ["daily", "weekdays", "weekly", "as_needed"];
const SOURCES: readonly Anchor["source"][] = ["therapist", "self"];
const STATUSES: readonly Anchor["status"][] = ["active", "paused", "retired"];
const RESULTS: readonly AnchorResult[] = ["done", "partly", "not_today"];

function revalidateHarbour(id?: string) {
  revalidatePath("/harbour");
  revalidatePath("/");
  if (id) revalidatePath(`/harbour/${id}`);
}

function anchorFields(fd: FormData) {
  return {
    name: sealedReq(fd, "name", 100),
    emoji: opt(fd, "emoji", 16),
    why: sealedOpt(fd, "why", 2000),
    cadence: oneOf(fd, "cadence", CADENCES, "daily"),
    source: oneOf(fd, "source", SOURCES, "self"),
  };
}

export async function createAnchor(fd: FormData) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("anchors").insert({ ...anchorFields(fd), started_at: todayIST() });
  if (error) throw error;
  revalidateHarbour();
}

export async function updateAnchor(id: string, fd: FormData) {
  const { supabase } = await requireUser();
  const status = oneOf(fd, "status", STATUSES, "active");
  const { data: current } = await supabase.from("anchors").select("retired_at").eq("id", id).maybeSingle();
  const { error } = await supabase
    .from("anchors")
    .update({
      ...anchorFields(fd),
      status,
      retired_at: status === "retired" ? (current?.retired_at ?? todayIST()) : null,
      retired_reason: status === "retired" ? sealedOpt(fd, "retired_reason", 2000) : null,
    })
    .eq("id", id)
    .is("deleted_at", null);
  if (error) throw error;
  revalidateHarbour(id);
  redirect("/harbour");
}

export async function setAnchorStatus(id: string, status: Anchor["status"]) {
  if (!STATUSES.includes(status)) throw new Error("Bad status");
  const { supabase } = await requireUser();
  const { error } = await supabase
    .from("anchors")
    .update({ status, retired_at: status === "retired" ? todayIST() : null })
    .eq("id", id)
    .is("deleted_at", null);
  if (error) throw error;
  revalidateHarbour(id);
}

/** Today's soft check-in. One log per anchor per (IST) day; re-tapping changes it. */
export async function logAnchor(anchorId: string, result: AnchorResult) {
  if (!RESULTS.includes(result)) throw new Error("Bad result");
  const { supabase } = await requireUser();
  const { error } = await supabase
    .from("anchor_logs")
    .upsert(
      { anchor_id: anchorId, date: todayIST(), result, deleted_at: null },
      { onConflict: "anchor_id,date" },
    );
  if (error) throw error;
  revalidateHarbour(anchorId);
}

/** Undo today's check-in. */
export async function clearTodayLog(anchorId: string) {
  const { supabase } = await requireUser();
  const { error } = await supabase
    .from("anchor_logs")
    .update({ deleted_at: new Date().toISOString() })
    .eq("anchor_id", anchorId)
    .eq("date", todayIST());
  if (error) throw error;
  revalidateHarbour(anchorId);
}

export async function deleteAnchor(id: string) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("anchors").update({ deleted_at: new Date().toISOString() }).eq("id", id);
  if (error) throw error;
  revalidateHarbour();
  redirect("/harbour");
}
