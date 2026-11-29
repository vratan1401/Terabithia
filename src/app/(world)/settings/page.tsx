import { SaveButton } from "@/components/SaveButton";
import { CharacterPreview } from "@/components/town/SpritePreview";
import Link from "next/link";
import { DialogBox, PageHeader, Panel, buttonClass } from "@/components/ui";
import { PET_COATS } from "@/lib/pets";
import { getProfile } from "@/lib/profile";
import { saveCharacter, saveCompanion, saveOptions, savePlayMode } from "./actions";
import { CompanionForm } from "./CompanionForm";
import { LockSettings } from "./LockSettings";
import { getVault } from "@/lib/vault/server";

const SAVED: Record<string, string> = {
  mode: "All set. The town will speak your way from now on.",
  character: "Lovely. That's you, out in the town.",
  companion: "Saved. Your companion knows the way.",
  options: "Done. Change it back whenever you like.",
};

const MODES = [
  {
    value: "therapist",
    title: "🗓️ Guided by therapy",
    body: "For when you're seeing someone. The Lab keeps session notes, homework, and things to bring up next time.",
  },
  {
    value: "self",
    title: "🌿 Self-guided",
    body: "For walking at your own pace. The Lab becomes a quiet place for reflection check-ins, practice, and things to think about.",
  },
] as const;

const radioCard =
  "pixel-border-thin bg-paper has-[:checked]:bg-butter block cursor-pointer p-4 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ink";

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const [profile, { saved }, { vault, isGuest }] = await Promise.all([getProfile(), searchParams, getVault()]);
  const savedMsg = saved ? SAVED[saved] : undefined;

  return (
    <div className="space-y-10">
      <PageHeader emoji="⚙️" title="Me" subtitle="How the town works for you. Change any of it, any time." />

      {savedMsg && (
        <DialogBox speaker="Pip" showArrow={false}>
          <span role="status">{savedMsg}</span>
        </DialogBox>
      )}

      {vault && (
        <div id="lock" className="scroll-mt-20">
          <Panel title="🔐 Your lock" tone="lavender">
            <LockSettings vault={vault} isGuest={isGuest} />
          </Panel>
        </div>
      )}

      <Panel title="Play mode" tone="paper">
        <form action={savePlayMode} className="space-y-4">
          <p className="text-ink-soft">
            Both are whole ways to use Terabithia. Switching only changes the words; nothing you&apos;ve written is
            moved or lost.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            {MODES.map((m) => (
              <label key={m.value} className={radioCard}>
                <input
                  type="radio"
                  name="guide_mode"
                  value={m.value}
                  defaultChecked={profile.guide_mode === m.value}
                  className="sr-only"
                />
                <span className="font-pixel text-lg block mb-1">{m.title}</span>
                <span className="text-ink-soft">{m.body}</span>
              </label>
            ))}
          </div>
          <SaveButton>Save play mode</SaveButton>
        </form>
      </Panel>

      <Panel title="Your character" tone="butter">
        <form action={saveCharacter} className="space-y-4">
          <div className="flex flex-wrap gap-4">
            {(["girl", "boy"] as const).map((g) => (
              <label key={g} className={`${radioCard} flex flex-col items-center gap-2 px-6`}>
                <input
                  type="radio"
                  name="character_gender"
                  value={g}
                  defaultChecked={profile.character_gender === g}
                  required
                  className="sr-only"
                />
                <span className="bg-mint pixel-border-thin p-2">
                  <CharacterPreview gender={g} scale={5} />
                </span>
                <span className="font-pixel">{g === "girl" ? "Girl" : "Boy"}</span>
              </label>
            ))}
          </div>
          <SaveButton>Save character</SaveButton>
        </form>
      </Panel>

      <div id="companion" className="scroll-mt-20">
        <Panel title="A companion" tone="paper">
          <p className="text-ink-soft mb-4">
            A cat or a dog who follows you around town and sits with you when you stop. That&apos;s all they do.
          </p>
          <CompanionForm
            action={saveCompanion}
            coats={PET_COATS}
            species={profile.pet_species}
            coat={profile.pet_coat}
            name={profile.pet_name}
          />
        </Panel>
      </div>

      <div id="options" className="scroll-mt-20">
        <Panel title="Options" tone="sky">
          <form action={saveOptions} className="space-y-4">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                name="plain_mode"
                defaultChecked={profile.plain_mode}
                className="mt-1 h-5 w-5 shrink-0 cursor-pointer accent-ink"
              />
              <span>
                <span className="font-pixel text-lg block">Plain mode</span>
                <span className="text-ink-soft">
                  Switch off the game world and use a simple menu instead. Nice on heavy days. Everything you&apos;ve
                  written stays exactly where it is.
                </span>
              </span>
            </label>
            <SaveButton>Save options</SaveButton>
          </form>
          <div className="mt-6 border-t-2 border-dashed border-ink/20 pt-4">
            <Link href="/?welcome=1" className={buttonClass("butter")}>
              <span aria-hidden>🌱</span>
              Take Pip&apos;s welcome walk again
            </Link>
            <p className="mt-2 text-ink-soft">A one-minute tour of the town, the way you saw it on your first visit.</p>
          </div>
        </Panel>
      </div>
    </div>
  );
}
