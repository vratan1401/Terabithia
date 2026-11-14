# Terabithia: notes for Claude

Private therapy-journal web app. **Read `PLAN.md` for product decisions.** Highly sensitive personal data: privacy beats convenience every time.

## Stack
Next.js 15 (App Router, `src/`), React 19, TypeScript, Tailwind v4, Supabase (`@supabase/ssr`), Resend, JSZip. Deployed on Vercel.

## Conventions
- **Schema:** `supabase/migrations/*.sql`. Row types live in `src/lib/types.ts` and must match the SQL. New tables need `user_id default auth.uid()`, RLS "own rows" policy, an `updated_at` trigger and `deleted_at`.
- **Soft delete only:** set `deleted_at = now()`; every read filters `.is("deleted_at", null)`. Never hard-delete user content.
- **Reads:** Server Components call `await createClient()` from `@/lib/supabase/server`. RLS scopes everything to the user, so don't filter by `user_id` manually (inserts get `user_id` from the column default).
- **Writes:** Server Actions in an `actions.ts` next to the route (`"use server"`), starting with `const { supabase } = await requireUser();`, ending with `revalidatePath(...)`. Validate/trim inputs; throw on Supabase errors.
- **Client components** only when interactivity needs it (`"use client"`, small leaf components). Forms can post straight to Server Actions.
- **UI:** use `@/components/ui` (Panel, DialogBox, PixelButton, Field, TextInput, TextArea, PaperArea, Select, Tag, PageHeader, EmptyState). Palette tokens: `bg-cream/paper/pink/mint/sky/butter/lavender/peach`, `text-ink/ink-soft/pink-deep`. Pixel font = `font-pixel` (UI/headings only); long text uses the default readable font.
- **Routes** live under `src/app/(world)/` (shared TopBar layout). Places: `/house` letters+journal, `/lab` sessions+homework+bring-up, `/harbour` anchors, `/archive` export.
- **Tone:** gentle and kind. No streaks, no guilt, no red ✗. "Not today" / "skipped" are neutral. The guide character is **Pip**.
- **First visit:** `profiles.onboarded_at` null = new user (no profile row counts as new). Pip's welcome walk lives in `src/components/game/engine/welcome.ts` (copy) + `Game.tsx` (runner); actions in `src/app/(game)/actions.ts`. See `ONBOARDING_PLAN.md`. Anything else that should happen "once, for new users" (e.g. sample-data seeding) should key off this flag.
- **Dates:** the user is in IST (`Asia/Kolkata`). Compute "today" in IST, not server UTC.
- **No analytics, trackers, or third-party calls** with user content (Resend backup email is the only exception).
- Verify with `npx tsc --noEmit && npm run lint && npm run build` before calling work done.
