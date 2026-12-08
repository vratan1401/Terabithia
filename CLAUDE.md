# Terabithia: notes for Claude

Private therapy-journal web app. **Read `PLAN.md` for product decisions.** Highly sensitive personal data: privacy beats convenience every time.

## Stack
Next.js 15 (App Router, `src/`), React 19, TypeScript, Tailwind v4, Supabase (`@supabase/ssr`), Resend, JSZip. Deployed on Vercel.

## Conventions
- **Schema:** `supabase/migrations/*.sql`. Row types live in `src/lib/types.ts` and must match the SQL. New tables need `user_id default auth.uid()`, RLS "own rows" policy, an `updated_at` trigger and `deleted_at`.
- **Soft delete only:** `softDelete(supabase, table, { id })` from `@/lib/db` (sets `deleted_at`); every read filters `.is("deleted_at", null)`. Never hard-delete user content. Profile writes go through `upsertProfile` (same file).
- **Reads:** Server Components call `await createClient()` from `@/lib/supabase/server`. RLS scopes everything to the user, so don't filter by `user_id` manually (inserts get `user_id` from the column default).
- **Writes:** Server Actions in an `actions.ts` next to the route (`"use server"`), starting with `const { supabase } = await requireUser();`, ending with `revalidatePath(...)`. Validate/trim inputs; throw on Supabase errors.
- **Client components** only when interactivity needs it (`"use client"`, small leaf components). Forms can post straight to Server Actions.
- **UI:** use `@/components/ui` (Panel, DialogBox, PixelButton, Field, TextInput, TextArea, PaperArea, Select, Tag, PageHeader, EmptyState). Palette tokens: `bg-cream/paper/pink/mint/sky/butter/lavender/peach`, `text-ink/ink-soft/pink-deep`. Pixel font = `font-pixel` (UI/headings only); long text uses the default readable font.
- **Routes** live under `src/app/(world)/` (shared TopBar layout). Places: `/house` letters+journal, `/lab` sessions+homework+bring-up, `/harbour` anchors, `/archive` export, `/book` chapters+jottings. The list of places (menu, top bar, town labels, Pip's tour) is `src/lib/places.ts`; to add one see `docs/ADDING_A_PLACE.md`.
- **Encryption ("the lock"):** all free text is encrypted in the browser (`docs/ENCRYPTION.md` is the source of truth). Forms use `SealedForm` + `seal()`; actions accept ciphertext via the `sealed*` helpers in `src/lib/forms.ts`; text is shown with `<Sealed>`. Lock screens live in `src/components/vault/gate/`; drafts in `useDraft.ts`.
- **Long lists** load a page at a time (`src/lib/paging.ts`: `?show=`, `.limit(limit + 1)`, `pageOf`), with a "Show older" link. Don't add silent caps.
- **Tone:** gentle and kind. No streaks, no guilt, no red ✗. "Not today" / "skipped" are neutral. The guide character is **Pip**.
- **Two modes, two vocabularies:** with a therapist vs self-guided. Mode-dependent copy lives in `src/lib/wording/` (`words(mode)`); self-guided copy never mentions therapy (a test checks).
- **The world (game):** `src/components/game/engine/`. `Game.tsx` is the screen; `useGameEngine.ts` wires it. Pure, tested rules: `movement.ts`, `route.ts` (tap to move), `camera.ts`, `walker.ts`, `interact.ts`. Around them: `director.ts` (scene changes, fades), `input.ts`, `draw.ts` + `overlays.ts`, `intro.ts`, `welcomeRunner.ts`, `hud.tsx`. Maps are data in `src/components/game/maps/`; the map snapshot test pins them byte for byte.
- **First visit:** `profiles.onboarded_at` null = new user (no profile row counts as new). Pip's welcome walk lives in `src/components/game/engine/welcome.ts` (copy) + `Game.tsx` (runner); actions in `src/app/(game)/actions.ts`. See `ONBOARDING_PLAN.md`. Anything else that should happen "once, for new users" (e.g. sample-data seeding) should key off this flag.
- **Dates:** the user is in IST (`Asia/Kolkata`). Compute "today" in IST, not server UTC.
- **No analytics, trackers, or third-party calls** with user content (Resend backup email is the only exception).
- **The Shaman (on-device search):** `src/lib/ai/` embeds/chunks/ranks entries, sessions and bring-ups entirely in the browser (no network calls with user text) and stores the index encrypted in IndexedDB; see `docs/ENCRYPTION.md` § "The local mind index" and `src/lib/ai/eval/` for the quality harness (`npm run eval:ai`).
- Verify with `npx tsc --noEmit && npm run lint && npm test && npm run build` before calling work done. For changes to the world, forms or the lock, also run the browser suites (`scripts/e2e/`, see `docs/SMOKE.md`).
