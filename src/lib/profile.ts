// The signed-in user's profile (look, companion, modes), with defaults for a brand-new visitor.

import { createClient } from "@/lib/supabase/server";
import type { GuideMode, Profile } from "./types";

export const DEFAULT_PROFILE: Pick<
  Profile,
  "guide_mode" | "character_gender" | "pet_species" | "pet_coat" | "pet_name" | "plain_mode" | "onboarded_at" | "last_seen_on"
> = {
  guide_mode: "therapist",
  character_gender: null,
  pet_species: null,
  pet_coat: null,
  pet_name: null,
  plain_mode: false,
  onboarded_at: null, // no row yet = a brand-new visitor
  last_seen_on: null,
};

/** The logged-in user's profile, or defaults if they haven't saved one yet. Never inserts. */
export async function getProfile(): Promise<typeof DEFAULT_PROFILE & Partial<Profile>> {
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("*").is("deleted_at", null).maybeSingle();
  return (data as Profile | null) ?? DEFAULT_PROFILE;
}

export const isSelfGuided = (mode: GuideMode) => mode === "self";
