"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { date, sealedOpt, sealedReq } from "@/lib/forms";
import { todayIST } from "@/lib/dates";

/** Jottings are journal entries with this template, always tied to a chapter. */
const JOTTING = "jotting";

type Supa = Awaited<ReturnType<typeof requireUser>>["supabase"];

/** The chapter, if it's yours and still on the shelf. Throws otherwise. */
async function liveChapter(supabase: Supa, id: string) {
  const { data, error } = await supabase
    .from("chapters")
    .select("id,start_date")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Chapter not found");
  return data as { id: string; start_date: string };
}

function chapterFields(fd: FormData) {
  const start_date = date(fd, "start_date") ?? todayIST();
  let end_date = date(fd, "end_date");
  // A chapter can't end before it starts; treat that as ending the same day.
  if (end_date && end_date < start_date) end_date = start_date;
  return {
    title: sealedReq(fd, "title", 200),
    notes: sealedOpt(fd, "notes"),
    start_date,
    end_date,
  };
}

function revalidateBook(id?: string) {
  revalidatePath("/book");
  if (id) revalidatePath(`/book/${id}`);
}

export async function createChapter(fd: FormData) {
  const { supabase } = await requireUser();
  // A new chapter is always open; closing it is a separate, deliberate step.
  const { title, notes, start_date } = chapterFields(fd);
  const { data, error } = await supabase.from("chapters").insert({ title, notes, start_date }).select("id").single();
  if (error) throw error;

  revalidateBook();
  redirect(`/book/${data.id}?saved=new`);
}

export async function updateChapter(id: string, fd: FormData) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("chapters").update(chapterFields(fd)).eq("id", id).is("deleted_at", null);
  if (error) throw error;

  revalidateBook(id);
  redirect(`/book/${id}?saved=chapter`);
}

export async function closeChapter(id: string) {
  const { supabase } = await requireUser();
  const chapter = await liveChapter(supabase, id);
  const today = todayIST();
  const end_date = today < chapter.start_date ? chapter.start_date : today;
  const { error } = await supabase.from("chapters").update({ end_date }).eq("id", id);
  if (error) throw error;

  revalidateBook(id);
  redirect(`/book/${id}?saved=closed`);
}

export async function reopenChapter(id: string) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("chapters").update({ end_date: null }).eq("id", id).is("deleted_at", null);
  if (error) throw error;

  revalidateBook(id);
  redirect(`/book/${id}?saved=reopened`);
}

export async function deleteChapter(id: string) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("chapters").update({ deleted_at: new Date().toISOString() }).eq("id", id);
  if (error) throw error;

  revalidateBook(id);
  redirect("/book");
}

export async function addJotting(chapterId: string, fd: FormData) {
  const { supabase } = await requireUser();
  await liveChapter(supabase, chapterId);
  const { error } = await supabase.from("entries").insert({
    type: "journal",
    template: JOTTING,
    chapter_id: chapterId,
    title: sealedOpt(fd, "title", 200),
    body: sealedReq(fd, "body", 200_000),
  });
  if (error) throw error;

  revalidateBook(chapterId);
  redirect(`/book/${chapterId}?saved=jot`);
}

export async function updateJotting(chapterId: string, id: string, fd: FormData) {
  const { supabase } = await requireUser();
  const { error } = await supabase
    .from("entries")
    .update({ title: sealedOpt(fd, "title", 200), body: sealedReq(fd, "body", 200_000) })
    .eq("id", id)
    .eq("template", JOTTING)
    .is("deleted_at", null);
  if (error) throw error;

  revalidateBook(chapterId);
  redirect(`/book/${chapterId}?saved=jot-edit`);
}

export async function deleteJotting(chapterId: string, id: string) {
  const { supabase } = await requireUser();
  const { error } = await supabase
    .from("entries")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .eq("template", JOTTING);
  if (error) throw error;

  revalidateBook(chapterId);
  redirect(`/book/${chapterId}?saved=jot-away`);
}
