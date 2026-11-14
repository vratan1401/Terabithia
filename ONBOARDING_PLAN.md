# Terabithia: First-visit flag + Pip's Welcome Walk

> Status: **built (Nov 2026)**, migration `0004` run. Decisions: existing accounts backfilled as onboarded, mode question asked in the walk (with a neutral "Not sure yet"), welcome back included. Builds on `PLAN.md` (v0.2). Cost: ₹0. No new services, env vars or third parties.

---

## 1. The problem today

There is no real "new user" signal:

- `getProfile()` returns defaults when no `profiles` row exists, but nothing treats that as "new".
- `needsCharacter` only means "hasn't picked a look yet".
- `greeted` (sessionStorage) and `controlsSeen` (localStorage) are per-browser, so a new laptop or cleared storage looks "new", and a brand-new user on an old browser does not.
- Pip's afternoon greeting says "Welcome back" even on someone's very first visit.

## 2. The flag (cheap, server-side, works on every device)

**Migration `0004_onboarding.sql`** adds two columns to `profiles`:

| Column | Meaning |
|---|---|
| `onboarded_at timestamptz null` | `null` = hasn't finished or skipped the welcome walk yet. **This is the "new user" flag.** |
| `last_seen_on date null` | Last IST date they opened the world. Powers "welcome back" (Phase 3). |

Rules:
- **New user** = no profile row, or `onboarded_at is null`.
- `onboarded_at` is set when the walk **ends or is skipped**. Skipping counts as done, so Pip never nags.
- **Backfill:** existing accounts (yours and the therapist's) get `onboarded_at = now()`, so nobody already using the app gets ambushed. The migration also creates a profile row for any invited user who doesn't have one yet. You can still replay the walk yourself (see 4.6).
- `Profile` in `src/lib/types.ts` and `DEFAULT_PROFILE` get the new fields. No RLS change is needed because the "own rows" policy already covers them.
- A new server action `finishWelcome()` in `src/app/(game)/actions.ts` upserts `onboarded_at = now()`.

**Detection** happens in `src/app/(game)/page.tsx` (server): `const isNew = !profile.onboarded_at;`, which is passed to `<Game>` and `<PlainHome>`.

## 3. The experience: "Pip's Welcome Walk"

A short, skippable, dialogue-led tour of the town on the first login. Pip has no sprite; it speaks through the existing dialogue box. The camera **glides** to each place while Pip talks, then returns to the player.

Tone: gentle, no pressure, "there's no wrong way to be here". Self-guided wording everywhere when `guide_mode = 'self'`.

### Script (draft, final copy to be polished during the build)

**Beat 1: Arrival** (the world fades in and the camera rests on the player)
> **Pip:** Oh! Hello. You made it. I'm Pip.
> **Pip:** This is Terabithia. It's a quiet little town that's just for you.
> **Pip:** Everything you write here is private. Only you can see it.
> **Pip:** Want me to show you around? It takes about a minute.
> ▸ **Show me around** / **I'll explore on my own**

"On my own" ends the walk: *"Of course. If you ever want the tour, it's in Options. Press Esc for the menu."* Then `onboarded_at` is set.

**Beat 2: A couple of quick choices** (each one is skippable and can be changed later in Options)
> **Pip:** First, how would you like to look?  ▸ **Girl** / **Boy** / **Decide later**
> **Pip:** Would you like a companion to follow you around?  ▸ **A cat** / **A dog** / **Just me**
> **Pip:** Some folks come here alongside therapy. Some come on their own. Both are perfect.  ▸ **With a therapist** / **On my own**

Each choice saves right away. The sprite and pet appear on the spot, which is the moment the world starts to feel like theirs. Pet name and coat colour stay in Companion so the walk stays short. If a choice is already set, Pip skips that question.

**Beat 3: Getting around**
> **Pip:** Walk with the arrow keys or WASD.
> **Pip:** To go inside, walk into a door and keep holding the direction.
> **Pip:** To look at something, face it and press Enter, Space or Z.
> **Pip:** Press Esc or M any time for the menu. It can take you straight anywhere, so walking is optional.

**Beat 4: The town tour** (the camera glides to each building, and the location banner shows its name)
| Stop | Pip says (therapist mode / *self mode*) |
|---|---|
| 🏠 My House | Your journal and letters live here. Letters you never have to send. Out the back door, a book on a pedestal holds your chapters. |
| 🔬 Lab / *🪞 Reflections* | Session notes, homework, and a whiteboard for things to bring up next time. / *Reflection check-ins, practices, and things to think about.* |
| ⚓ Harbour | Your anchors are the little things that steady you. Stand on the dock to check in. "Not today" is always a fine answer. |
| 💾 Archive | Everything you write, ready to download any time. Your words are yours to keep. |

**Beat 5: Gentle extras**
> **Pip:** Heavy day? Plain mode in Options turns off the game bits and gives you a simple menu.
> **Pip:** When you're done, choose Rest in the menu to sign out.

**Beat 6: Send-off** (the camera returns to the player)
> **Pip:** That's the whole town. There's no wrong way to be here.
> **Pip:** If you'd like a first step, the journal on your table at home is a nice place to start. Or just wander.

Then `onboarded_at` is set. The normal greeting and controls hint are suppressed during this visit because the walk already covered them, so the existing `greeted` and `controlsSeen` flags get set too.

### Plain mode version
If a new user is in plain mode, they get no walking and no camera. `PlainHome` shows a single **welcome card** with the same content as short text (privacy, the four places, plain mode, Rest) and a **"Got it"** button that calls `finishWelcome()`.

## 4. How it's built

1. **Migration + types**: `supabase/migrations/0004_onboarding.sql`, `src/lib/types.ts`, `src/lib/profile.ts`.
2. **Multi-option dialogue**: generalise `DialogSpec.choice` (Yes/No) to `options?: string[]` in `GameDialog.tsx`. `onClose` returns the chosen index (B/Esc = last option, i.e. the "later/skip" one). Existing Yes/No dialogues map onto `["Yes", "No"]`, so nothing else changes.
3. **Camera glide**: add an optional camera target to the engine in `Game.tsx`. The camera eases from the player to a tile and back (≈600ms), with the player frozen (`eng.busy`). Under reduced motion it cuts instantly. Landmark tiles come from the existing door positions in `maps/town.ts`, exported as `TOUR_STOPS`.
4. **Tour script**: new `src/components/game/engine/welcome.ts`. Pure data: beats, lines and self-mode variants, so the copy is easy to tweak. A small runner in `Game.tsx` steps through beats: dialogue → optional glide → next.
5. **Saving choices mid-tour**: server actions `saveWelcomeChoice({ character_gender | pet_species | guide_mode })` and `finishWelcome()` in `src/app/(game)/actions.ts`. These reuse the same validation as `settings/actions.ts` (shared helper, no redirect). They then call `router.refresh()` so the new sprite and pet load in place.
6. **Replay**: Options gets "🌱 Take Pip's welcome walk again", which links to `/?welcome=1`. That runs the walk without touching the DB, which is handy for testing and for the therapist demo.
7. **Interrupted walk**: if they close the tab mid-walk, `onboarded_at` is still null, so next time Pip offers *"Shall we pick up the tour?"* and skips any choices already saved. No extra column is needed.

## 5. Phases

| Phase | Scope | Size |
|---|---|---|
| **1. Flag** | Migration, types, `finishWelcome`, `isNew` in page, first-visit greeting ("Welcome to Terabithia", never "welcome back") | Small |
| **2. Welcome Walk** | Multi-option dialogue, camera glide, script, mid-tour choices, plain-mode card, replay link | Medium |
| **3. Welcome back** (from `PLAN.md` §4) | Update `last_seen_on` at most once per IST day (tiny server action on mount). Gap ≥ 14 days → Pip: *"You're back. The town kept your spot warm."* plus a **Returned** row in `milestones`. No guilt, no "you missed…" | Small |

Phases 1 and 2 ship together. Phase 3 can follow right after or later.

## 6. Out of scope (for now)
- Pip as a walking NPC sprite (could come later; the camera tour gives most of the feel for far less work).
- Seeding sample content for new accounts (`PLAN.md` v0.2 "therapist sample data"). The `onboarded_at` flag is the natural hook for it later ("seed once, when null").
- Any analytics on tour completion. Nothing leaves the app.

## 7. Done means
- `npx tsc --noEmit && npm run lint && npm run build` pass.
- A fresh invited test account sees the walk once, on any device, and never again after finishing or skipping.
- Your account doesn't see it unless you replay it from Options.
- Self mode never mentions a therapist; plain mode shows the card; reduced motion has no glides.

---

## 8. What I need from you

### Needed now (before I build)
1. **OK the plan**, or tell me what to change. Specifically:
   - Backfill existing accounts as "already onboarded"? *(recommended: yes)*
   - Ask the therapist/self question during the walk? *(recommended: yes, it changes wording app-wide)*
   - Include Phase 3 (welcome back + Returned badge) in this round? *(recommended: yes, it's small)*

### Needed when the code is ready (about 5 minutes)
2. **Run the migration in Supabase**: supabase.com → your Terabithia project → **SQL Editor** (left sidebar) → **New query** → paste the contents of `supabase/migrations/0004_onboarding.sql` → **Run**. Do this *before* the deploy goes live, because the new code expects the columns.
3. **Make a test account to see it as a newcomer**: Supabase → **Authentication** → **Users** → **Add user** → **Send invitation** → use a second email you own. Log in with it in a private window.
4. **Tell me to commit and push.** Vercel deploys automatically. Nothing changes in Vercel settings and no env vars are needed.

### Later (optional)
5. Read the final Pip lines and tweak any wording that doesn't sound right to you. They'll all live in one file (`welcome.ts`).
