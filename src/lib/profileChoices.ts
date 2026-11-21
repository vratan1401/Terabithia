// The allowed values for profile choices, shared by Settings and Pip's welcome walk.

import type { GuideMode, PetSpecies } from "./types";

export const GUIDE_MODES: readonly GuideMode[] = ["therapist", "self"];
export const GENDERS = ["girl", "boy"] as const;
export const SPECIES: readonly PetSpecies[] = ["cat", "dog"];

export type CharacterGender = (typeof GENDERS)[number];

export const isGuideMode = (v: unknown): v is GuideMode => GUIDE_MODES.includes(v as GuideMode);
export const isGender = (v: unknown): v is CharacterGender => (GENDERS as readonly unknown[]).includes(v);
export const isSpecies = (v: unknown): v is PetSpecies => SPECIES.includes(v as PetSpecies);
