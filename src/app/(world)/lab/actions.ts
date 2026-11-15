"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { bool, date, int, oneOf, opt, sealedOpt, sealedReq } from "@/lib/forms";
import { todayIST } from "@/lib/dates";
import type { HomeworkStatus } from "@/lib/types";

const STATUSES: readonly HomeworkStatus[] = ["todo", "doing", "done", "skipped"];
const now = () => new Date().toISOString();

function revalidateLab(sessionId?: string | null) {
  revalidatePath("/lab");
  revalidatePath("/");
  if (sessionId) revalidatePath(`/lab/sessions/${sessionId}`);
}

// Sessions -------------------------------------------------------------------

function sessionFields(fd: FormData) {
  const format = String(fd.get("format") ?? "");
  return {
    date: date(fd, "date") ?? todayIST(),
    number: int(fd, "number", 1, 10_000),
    format: format === "in_person" || format === "online" ? format : null,
    prep_notes: sealedOpt(fd, "prep_notes"),
    takeaways: sealedOpt(fd, "takeaways"),
    mood_before: int(fd, "mood_before", 1, 5),
    mood_after: int(fd, "mood_after", 1, 5),
  };
}

export async function createSession(fd: FormData) {
  const { supabase } = await requireUser();

  const [{ data: chapter }, { count }] = await Promise.all([
    supabase
      .from("chapters")
      .select("id")
      .is("deleted_at", null)
      .order("start_date", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.from("sessions").select("id", { count: "exact", head: true }).is("deleted_at", null),
  ]);

  const fields = sessionFields(fd);
  const { data, error } = await supabase
    .from("sessions")
    .insert({ ...fields, number: fields.number ?? (count ?? 0) + 1, chapter_id: chapter?.id ?? null })
    .select("id")
    .single();
  if (error) throw error;

  revalidateLab();
  redirect(`/lab/sessions/${data.id}`);
}

export async function updateSession(id: string, fd: FormData) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("sessions").update(sessionFields(fd)).eq("id", id).is("deleted_at", null);
  if (error) throw error;
  revalidateLab(id);
  redirect(`/lab/sessions/${id}?saved=1`);
}

export async function deleteSession(id: string) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("sessions").update({ deleted_at: now() }).eq("id", id);
  if (error) throw error;
  revalidateLab();
  redirect("/lab");
}

// Homework -------------------------------------------------------------------

function homeworkFields(fd: FormData) {
  return {
    title: sealedReq(fd, "title", 200),
    instructions: sealedOpt(fd, "instructions"),
    due_date: date(fd, "due_date"),
    session_id: opt(fd, "session_id", 64),
    discuss_next_session: bool(fd, "discuss_next_session"),
  };
}

export async function createHomework(fd: FormData) {
  const { supabase } = await requireUser();
  const fields = homeworkFields(fd);
  const { error } = await supabase.from("homework").insert(fields);
  if (error) throw error;
  revalidateLab(fields.session_id);
}

export async function updateHomework(id: string, fd: FormData) {
  const { supabase } = await requireUser();
  const fields = homeworkFields(fd);
  const { error } = await supabase
    .from("homework")
    .update({ ...fields, status: oneOf(fd, "status", STATUSES, "todo") })
    .eq("id", id)
    .is("deleted_at", null);
  if (error) throw error;
  revalidateLab(fields.session_id);
  redirect("/lab");
}

export async function setHomeworkStatus(id: string, status: HomeworkStatus) {
  if (!STATUSES.includes(status)) throw new Error("Bad status");
  const { supabase } = await requireUser();
  const { error } = await supabase.from("homework").update({ status }).eq("id", id).is("deleted_at", null);
  if (error) throw error;
  revalidateLab();
}

export async function deleteHomework(id: string) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("homework").update({ deleted_at: now() }).eq("id", id);
  if (error) throw error;
  revalidateLab();
  redirect("/lab");
}

/**
 * Create a linked writing page in My House for this homework, then open it.
 * The title is encrypted, so the browser says whether it reads like a letter;
 * the title's ciphertext is copied across as-is.
 */
export async function startHomeworkWriting(id: string, isLetter: boolean) {
  const { supabase } = await requireUser();
  const { data: hw, error: hwErr } = await supabase
    .from("homework")
    .select("id,title,session_id,entry_id,status")
    .eq("id", id)
    .is("deleted_at", null)
    .single();
  if (hwErr) throw hwErr;

  if (hw.entry_id) {
    // Already linked: reuse it if it still exists.
    const { data: existing } = await supabase
      .from("entries")
      .select("id")
      .eq("id", hw.entry_id)
      .is("deleted_at", null)
      .maybeSingle();
    if (existing) redirect(`/house/${existing.id}`);
  }

  const { data: entry, error } = await supabase
    .from("entries")
    .insert({
      type: isLetter === true ? "letter" : "homework",
      title: hw.title,
      session_id: hw.session_id,
      body: "",
    })
    .select("id")
    .single();
  if (error) throw error;

  const { error: linkErr } = await supabase
    .from("homework")
    .update({ entry_id: entry.id, status: hw.status === "todo" ? "doing" : hw.status })
    .eq("id", id);
  if (linkErr) throw linkErr;

  revalidateLab();
  revalidatePath("/house");
  redirect(`/house/${entry.id}`);
}

// Bring to next session ------------------------------------------------------

export async function addBringUp(fd: FormData) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("bring_up").insert({ text: sealedReq(fd, "text", 1000) });
  if (error) throw error;
  revalidateLab();
}

/** Mark an item as talked about in a given session. */
export async function resolveBringUp(id: string, sessionId: string) {
  const { supabase } = await requireUser();
  const { error } = await supabase
    .from("bring_up")
    .update({ resolved_in_session_id: sessionId })
    .eq("id", id)
    .is("deleted_at", null);
  if (error) throw error;
  revalidateLab(sessionId);
}

export async function reopenBringUp(id: string, sessionId: string) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("bring_up").update({ resolved_in_session_id: null }).eq("id", id);
  if (error) throw error;
  revalidateLab(sessionId);
}

export async function deleteBringUp(id: string) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("bring_up").update({ deleted_at: now() }).eq("id", id);
  if (error) throw error;
  revalidateLab();
}

