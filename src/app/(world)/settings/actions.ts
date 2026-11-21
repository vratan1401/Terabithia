"use server";

// Server Actions for Settings (Me): play mode, character, companion, options. The lock has its own (app/vault).

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { bool } from "@/lib/forms";
import { upsertProfile } from "@/lib/db";
import { PET_COATS } from "@/lib/pets";
import { isGender, isGuideMode, isSpecies } from "@/lib/profileChoices";
import type { Profile } from "@/lib/types";

type ProfilePatch = Partial<Pick<Profile, "guide_mode" | "character_gender" | "pet_species" | "pet_coat" | "pet_name" | "plain_mode">>;

async function saveProfile(patch: ProfilePatch, saved: string) {
  const { supabase, user } = await requireUser();
  // Upsert only touches the columns we send, so each form leaves the others alone.
  await upsertProfile(supabase, user.id, patch);
  revalidatePath("/");
  revalidatePath("/settings");
  redirect(`/settings?saved=${saved}`);
}

export async function savePlayMode(fd: FormData) {
  const mode = String(fd.get("guide_mode") ?? "");
  if (!isGuideMode(mode)) throw new Error("Unknown play mode");
  // The guide mode changes wording across the whole app.
  revalidatePath("/", "layout");
  await saveProfile({ guide_mode: mode }, "mode");
}

export async function saveCharacter(fd: FormData) {
  const g = String(fd.get("character_gender") ?? "");
  if (!isGender(g)) throw new Error("Unknown character");
  await saveProfile({ character_gender: g }, "character");
}

export async function saveCompanion(fd: FormData) {
  const raw = String(fd.get("pet_species") ?? "none");
  if (raw === "none") {
    await saveProfile({ pet_species: null, pet_coat: null, pet_name: null }, "companion");
    return;
  }
  if (!isSpecies(raw)) throw new Error("Unknown companion");
  const species = raw;
  const coats = PET_COATS[species];
  // Coat radios are named "<species>:<coat>" so one radio group spans both species.
  const [coatSpecies, coatKey] = String(fd.get("pet_coat") ?? "").split(":");
  const coat = coatSpecies === species && coats.some((c) => c.key === coatKey) ? coatKey : coats[0].key;
  const name = String(fd.get("pet_name") ?? "").trim().replace(/\s+/g, " ").slice(0, 30) || null;
  await saveProfile({ pet_species: species, pet_coat: coat, pet_name: name }, "companion");
}

export async function saveOptions(fd: FormData) {
  // Plain mode changes what "/" shows, so refresh the whole layout.
  revalidatePath("/", "layout");
  await saveProfile({ plain_mode: bool(fd, "plain_mode") }, "options");
}
