"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { PET_COATS } from "@/lib/pets";
import { RETURN_AFTER_DAYS, daysBetween, todayIST } from "@/lib/dates";
import type { GuideMode, PetSpecies, Profile } from "@/lib/types";

export type WelcomeChoice =
  | { kind: "character"; value: "girl" | "boy" }
  | { kind: "pet"; value: PetSpecies }
  | { kind: "mode"; value: GuideMode };

/** A choice made during Pip's welcome walk. Saves without navigating, so the walk carries on. */
export async function saveWelcomeChoice(choice: WelcomeChoice) {
  let patch: Partial<Profile>;
  if (choice.kind === "character" && (choice.value === "girl" || choice.value === "boy")) {
    patch = { character_gender: choice.value };
  } else if (choice.kind === "pet" && (choice.value === "cat" || choice.value === "dog")) {
    patch = { pet_species: choice.value, pet_coat: PET_COATS[choice.value][0].key, pet_name: null };
  } else if (choice.kind === "mode" && (choice.value === "therapist" || choice.value === "self")) {
    patch = { guide_mode: choice.value };
  } else {
    throw new Error("Unknown welcome choice");
  }
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("profiles").upsert({ user_id: user.id, ...patch }, { onConflict: "user_id" });
  if (error) throw error;
  // The guide mode changes wording everywhere; the game keeps running with its own copy meanwhile.
  revalidatePath("/", "layout");
}

/** The welcome walk ended or was skipped: never offer it unprompted again. */
export async function finishWelcome() {
  const { supabase, user } = await requireUser();
  const { error } = await supabase
    .from("profiles")
    .upsert({ user_id: user.id, onboarded_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) throw error;
  revalidatePath("/");
}

/** Plain-mode welcome card's "Got it" button. */
export async function finishWelcomeForm() {
  await finishWelcome();
  redirect("/");
}

/**
 * Remember today's (IST) visit, at most one write per day. Coming back after a long break
 * earns the gentle "returned" milestone (re-earned each time; it only ever records the latest).
 * No revalidate: nothing on screen depends on it during this visit.
 */
export async function markSeen() {
  const { supabase, user } = await requireUser();
  const today = todayIST();
  const { data, error } = await supabase
    .from("profiles")
    .select("last_seen_on")
    .is("deleted_at", null)
    .maybeSingle<Pick<Profile, "last_seen_on">>();
  if (error) throw error;
  const last = data?.last_seen_on ?? null;
  if (last === today) return;

  const { error: e1 } = await supabase
    .from("profiles")
    .upsert({ user_id: user.id, last_seen_on: today }, { onConflict: "user_id" });
  if (e1) throw e1;

  if (last && daysBetween(last, today) >= RETURN_AFTER_DAYS) {
    const { error: e2 } = await supabase
      .from("milestones")
      .upsert(
        { user_id: user.id, key: "returned", earned_at: new Date().toISOString(), deleted_at: null },
        { onConflict: "user_id,key" },
      );
    if (e2) throw e2;
  }
}
