// Make the test account look brand-new to the world again (welcome walk on next visit).
import { admin, state } from "./lib.mjs";
const { error } = await admin().from("profiles").update({ onboarded_at: null, character_gender: null, pet_species: null, pet_coat: null, pet_name: null, guide_mode: "therapist" }).eq("user_id", state().uid);
console.log("reset", error ?? "ok");
