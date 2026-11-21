"use server";

// Server Actions for the house: create, edit and put away pages. Encrypted fields arrive as ciphertext.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { softDelete } from "@/lib/db";
import { requireUser } from "@/lib/supabase/server";
import { bool, oneOf, sealedOpt, sealedTags, sealedText } from "@/lib/forms";
import type { EntryType } from "@/lib/types";

const TYPES: readonly EntryType[] = ["journal", "letter", "reflection", "homework"];

function entryFields(fd: FormData) {
  const type = oneOf(fd, "type", TYPES, "journal");
  return {
    type,
    title: sealedOpt(fd, "title", 200),
    body: sealedText(fd, "body"),
    to_whom: type === "letter" ? sealedOpt(fd, "to_whom", 200) : null,
    tags: sealedTags(fd),
    heavy: bool(fd, "heavy"),
  };
}

export async function createEntry(fd: FormData) {
  const { supabase } = await requireUser();

  // Attach new entries to the most recent chapter, if any.
  const { data: chapter } = await supabase
    .from("chapters")
    .select("id")
    .is("deleted_at", null)
    .order("start_date", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { data, error } = await supabase
    .from("entries")
    .insert({ ...entryFields(fd), chapter_id: chapter?.id ?? null })
    .select("id")
    .single();
  if (error) throw error;

  revalidatePath("/house");
  redirect(`/house/${data.id}?saved=1`);
}

export async function updateEntry(id: string, fd: FormData) {
  const { supabase } = await requireUser();
  const { error } = await supabase
    .from("entries")
    .update(entryFields(fd))
    .eq("id", id)
    .is("deleted_at", null);
  if (error) throw error;

  revalidatePath("/house");
  revalidatePath(`/house/${id}`);
  redirect(`/house/${id}?saved=1`);
}

export async function deleteEntry(id: string) {
  const { supabase } = await requireUser();
  await softDelete(supabase, "entries", { id });

  revalidatePath("/house");
  redirect("/house");
}
