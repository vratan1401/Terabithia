"use client";

// Companion picker with a live preview. Plain form fields underneath, so it
// still submits to the Server Action before (or without) JavaScript.

import { useState } from "react";
import { SaveButton } from "@/components/SaveButton";
import { Field, TextInput } from "@/components/ui";
import { PetPreview } from "@/components/town/SpritePreview";
import type { PET_COATS } from "@/lib/profile";
import type { PetSpecies } from "@/lib/types";

type Coats = typeof PET_COATS;
type Choice = PetSpecies | "none";

const SPECIES_LABEL: Record<Choice, string> = { none: "No companion", cat: "🐈 Cat", dog: "🐕 Dog" };

export function CompanionForm({
  action,
  coats,
  species: initialSpecies,
  coat: initialCoat,
  name: initialName,
}: {
  action: (fd: FormData) => Promise<void>;
  coats: Coats;
  species: PetSpecies | null;
  coat: string | null;
  name: string | null;
}) {
  const [species, setSpecies] = useState<Choice>(initialSpecies ?? "none");
  const firstCoat = (s: PetSpecies) => coats[s][0].key;
  const [coatBySpecies, setCoatBySpecies] = useState<Record<PetSpecies, string>>({
    cat: initialSpecies === "cat" && initialCoat ? initialCoat : firstCoat("cat"),
    dog: initialSpecies === "dog" && initialCoat ? initialCoat : firstCoat("dog"),
  });
  const [name, setName] = useState(initialName ?? "");

  const current = species === "none" ? null : coats[species].find((c) => c.key === coatBySpecies[species]) ?? coats[species][0];

  return (
    <form action={action} className="space-y-6">
      <fieldset className="space-y-2">
        <legend className="font-pixel text-sm mb-2">Who walks with you?</legend>
        <div className="flex flex-wrap gap-3">
          {(["none", "cat", "dog"] as const).map((s) => (
            <label
              key={s}
              className="pixel-border-thin bg-paper has-[:checked]:bg-butter px-4 py-2 font-pixel cursor-pointer has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ink"
            >
              <input
                type="radio"
                name="pet_species"
                value={s}
                checked={s === species}
                onChange={() => setSpecies(s)}
                className="sr-only"
              />
              {SPECIES_LABEL[s]}
            </label>
          ))}
        </div>
      </fieldset>

      {(["cat", "dog"] as const).map((s) => (
        // Both coat groups are in the page so the form works without JS; JS just hides the other one.
        <fieldset key={s} className={species === s ? "space-y-2" : "hidden"}>
          <legend className="font-pixel text-sm mb-2">{s === "cat" ? "Cat" : "Dog"} coat</legend>
          <div className="flex flex-wrap gap-2">
            {coats[s].map((c) => (
              <label
                key={c.key}
                title={c.label}
                className="pixel-border-thin bg-paper has-[:checked]:bg-butter flex items-center gap-2 px-2 py-1 text-sm cursor-pointer has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ink"
              >
                <input
                  type="radio"
                  name="pet_coat"
                  value={`${s}:${c.key}`}
                  checked={species === s && coatBySpecies[s] === c.key}
                  onChange={() => setCoatBySpecies((prev) => ({ ...prev, [s]: c.key }))}
                  className="sr-only"
                />
                <span aria-hidden className="inline-flex border-2 border-ink">
                  <span className="block h-4 w-3" style={{ background: c.base }} />
                  <span className="block h-4 w-2" style={{ background: c.accent }} />
                  <span className="block h-4 w-2" style={{ background: c.belly }} />
                </span>
                {c.label}
              </label>
            ))}
          </div>
        </fieldset>
      ))}

      <div className={species === "none" ? "hidden" : "flex flex-wrap items-end gap-6"}>
        <div className="w-64 max-w-full">
          <Field label="Their name" hint="Up to 30 letters. Leave empty if you'd rather not name them yet.">
            <TextInput name="pet_name" maxLength={30} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Biscuit" />
          </Field>
        </div>
        {species !== "none" && current && (
          <div className="flex flex-col items-center gap-1" aria-live="polite">
            <div className="pixel-border-thin bg-mint p-2">
              <PetPreview species={species} coat={current} scale={5} />
            </div>
            <span className="font-pixel text-sm text-ink-soft">{name.trim() || "your companion"}</span>
          </div>
        )}
      </div>

      <SaveButton>Save companion</SaveButton>
    </form>
  );
}
