import { Game, type GamePet, type WelcomeMode } from "@/components/game/engine/Game";
import { SeenPing } from "@/components/game/engine/SeenPing";
import { daysBetween, todayIST } from "@/lib/dates";
import { PlainHome } from "@/components/game/engine/PlainHome";
import { PET_COATS } from "@/lib/pets";
import { getProfile, isSelfGuided } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";

export default async function WorldPage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const { welcome: replay } = await searchParams;
  const supabase = await createClient();
  const [{ data: { user } }, profile, { count: openHomework }, { count: activeAnchors }] = await Promise.all([
    supabase.auth.getUser(),
    getProfile(),
    supabase
      .from("homework")
      .select("id", { count: "exact", head: true })
      .is("deleted_at", null)
      .in("status", ["todo", "doing"]),
    supabase
      .from("anchors")
      .select("id", { count: "exact", head: true })
      .is("deleted_at", null)
      .eq("status", "active"),
  ]);
  const isGuest = Boolean(user?.is_anonymous);
  const selfGuided = isSelfGuided(profile.guide_mode);
  const counts = { anchors: activeAnchors ?? 0, homework: openHomework ?? 0 };
  const needsCharacter = !profile.character_gender;
  // The first-visit flag: no profile row yet, or the welcome walk not finished/skipped.
  const isNew = !profile.onboarded_at;
  const welcome: WelcomeMode = isNew ? "new" : replay === "1" ? "replay" : null;
  const awayDays = profile.last_seen_on ? daysBetween(profile.last_seen_on, todayIST()) : null;

  if (profile.plain_mode) {
    return (
      <>
        <SeenPing />
        <PlainHome
          selfGuided={selfGuided}
          counts={counts}
          needsCharacter={needsCharacter}
          welcome={welcome !== null}
          awayDays={awayDays}
          isGuest={isGuest}
        />
      </>
    );
  }

  const species = profile.pet_species;
  const coat = species ? (PET_COATS[species].find((c) => c.key === profile.pet_coat) ?? PET_COATS[species][0]) : null;
  const pet: GamePet =
    species && coat
      ? { species, coat: { key: coat.key, base: coat.base, accent: coat.accent, belly: coat.belly }, name: profile.pet_name }
      : null;

  return (
    <>
      <SeenPing />
      <Game
      gender={profile.character_gender ?? null}
      pet={pet}
      selfGuided={selfGuided}
      counts={counts}
      needsCharacter={needsCharacter}
      welcome={welcome}
      awayDays={awayDays}
      isGuest={isGuest}
    />
    </>
  );
}
