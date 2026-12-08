# Terabithia: Build Plan

> A cozy, pixel-art, 16-bit handheld-RPG-style website for my therapy journey: letters, homework, anchors, sessions and insights, kept safely in the cloud for years.
>
> Status: **plan finalised, ready to build.** Background thinking lives in `IDEATION.md`.

---

## 1. Decisions locked in

| Topic | Decision |
|---|---|
| **Name** | Terabithia |
| **Primary device** | Laptop first (keyboard-driven). Must still be readable on phone, but phone polish is later. |
| **Look & feel** | Cute and cozy: soft pastels, 16-bit pixel art, original characters/tiles (genre-inspired, never copied from any existing game) |
| **Privacy (MVP)** | Supabase auth + row-level security. Client-side encryption is a possible later upgrade, not MVP. |
| **Backups** | Weekly automatic email to myself (zip of Markdown + JSON). Manual "download everything" button too. |
| **Therapist access** | **Invite-only login so she can see what I'm building.** She gets her own separate, empty world (pre-filled with sample data). She **cannot** see my entries. If I want to show her something real, I'll show it on my laptop. |
| **Therapy style** | Unknown and doesn't matter. Flexible templates handle anything. |
| **Domain** | Free `*.vercel.app` subdomain. Custom domain maybe later. |
| **Cost** | ₹0/month |

---

## 2. Architecture

```
          ┌────────────────────────────┐
 Browser  │  Terabithia (Next.js PWA)  │  ← hosted on Vercel (free)
 (laptop) │  pixel UI + town map       │
          └──────────────┬─────────────┘
                         │ supabase-js (HTTPS)
          ┌──────────────▼─────────────┐
          │  Supabase (free)           │
          │  • Postgres database       │
          │  • Auth (magic link)       │
          │  • Row-level security      │  ← each user sees ONLY their own rows
          └──────────────▲─────────────┘
                         │ service role (server-only)
          ┌──────────────┴─────────────┐
          │  Vercel Cron (weekly)      │
          │  /api/backup               │──► Resend ──► 📧 my inbox
          │  export → zip → email      │    (free)     (Markdown + JSON zip)
          └────────────────────────────┘
```

**No server to run or maintain.** It's a frontend plus managed services plus one scheduled function.

### Stack
| Layer | Choice | Why |
|---|---|---|
| Framework | **Next.js (App Router) + TypeScript** | Pages and API routes in one project, first-class on Vercel |
| Styling | **Tailwind CSS** + custom pixel UI components | Fast to build a consistent pixel look |
| Fonts | Pixel font for UI/headings (e.g. *Pixelify Sans*), readable font for writing | Long text in pixel fonts is tiring |
| Town map | Hand-rolled HTML canvas tile renderer (fall back to Phaser if it grows) | Only one map screen, so a full engine is probably overkill |
| Database + auth | **Supabase** | Postgres, magic-link login, RLS, generous free tier |
| Hosting | **Vercel Hobby** | Free, auto-deploys from GitHub on every push |
| Email | **Resend** (free tier) | Simple API, attachments supported |
| Code | Private **GitHub** repo | Version history plus Vercel's deploy trigger |

### Accounts needed (all free)
- [ ] GitHub
- [ ] Vercel (sign in with GitHub)
- [ ] Supabase
- [ ] Resend

---

## 3. Security & access

- **Sign-ups disabled.** Only people I invite from the Supabase dashboard can log in.
- **Login:** magic link (email). Passkeys can come later.
- **Every table has `user_id`**, and RLS policy `user_id = auth.uid()` applies to all reads and writes. My data is invisible to every other account, including the therapist's.
- **Therapist account:** invited by email, lands in her own Terabithia seeded with sample content (fake letters, anchors, a session) so the world looks alive.
- **Optional app-lock PIN** when opening the site (v0.2).
- **No analytics, no trackers, no third-party AI.** `noindex` on every page.
- **Secrets** (Supabase service key, Resend key, cron secret) live only in Vercel environment variables, never in code.
- **Email account = backup vault**, so 2FA must be on.

### Free-tier notes
- Supabase pauses free projects after ~7 days with no activity. The weekly backup job queries the DB, which keeps it awake. If it ever pauses, click "Restore" in the dashboard; no data is lost.
- The Supabase free tier has no automatic DB backups, so the **weekly email is the real safety net**. That's why it ships in v0.1.
- Vercel Hobby cron jobs can run at most once a day, so weekly is fine.

---

## 4. The world

Home screen = a small pastel town. Walk with arrow keys/WASD, press Enter/Space at a door. A **menu bar** (keyboard shortcuts too) jumps straight to any section, because walking is optional, not required.

| Place | Section | Contents |
|---|---|---|
| 🏠 **My House** | Journal & Letters | Free writing, unsent letters (sealed envelopes on a desk), reflections, time capsules |
| 🔬 **The Lab** | Sessions | Per-session prep + takeaways, homework given |
| ⚓ **The Harbour** | Anchors | Anchors as little boats at the dock, with soft daily check-ins |
| 🏡 **The Inn** | Check-ins | 10-second mood/energy/sleep check-in |
| 🎒 **Toolbox** | Skills | Grounding techniques and skills learned |
| 📖 **Field Notes** | Insights | Patterns, triggers, beliefs, "parts", plus each time they show up |
| 🏅 **Milestones Hall** | Badges | Gentle milestones |
| 💾 **Archive** | Everything | Search, timeline, filters, export |
| 🪪 **Profile card** | Profile | Start date, sessions attended, current chapter, goals |
| 🆘 **Safe Card** | Safety plan | Always in the HUD, one keypress. Plain, no animation. |

**Cozy touches:** day/night tint by real time, typewriter dialog boxes, seasons across the year, 8-bit sounds (muted by default), and **plain mode** to switch off all game bits on heavy days.

### Gamification rules (non-negotiable)
1. No streaks, no "progress lost", no guilt. Show consistency as calm fractions/heatmaps ("11 of the last 14 days").
2. Never reward pain. Reward showing up.
3. Coming back after a break earns a "Returned" badge and a welcome-back screen.
4. "Not today" is a valid, neutral answer everywhere.

---

## 5. Data model

All tables: `id uuid pk`, `user_id uuid → auth.users` (RLS), `created_at`, `updated_at`, `deleted_at` (soft delete only).

```
chapters      title, therapist_name, modality, start_date, end_date, notes
sessions      chapter_id, date, number, format, prep_notes, takeaways, mood_before, mood_after
entries       chapter_id, session_id?, type(journal|letter|homework|reflection|capsule),
              template, title, body, data jsonb, to_whom?, sealed, unlock_at?, heavy,
              tags text[], schema_version
homework      session_id?, title, instructions, template, status(todo|doing|done|skipped),
              due_date?, entry_id?, discuss_next_session bool
anchors       name, why, cadence(daily|weekdays|weekly|as_needed), source(therapist|self),
              status(active|paused|retired), started_at, retired_at?, retired_reason?
anchor_logs   anchor_id, date, result(done|partly|not_today), note?
checkins      date, mood 1–5, energy 1–5, sleep_hours?, tags text[], note?
bring_up      text, resolved_in_session_id?           ← "bring to next session" list
insights      kind(pattern|trigger|belief|part|realisation), name, description, first_seen
sightings     insight_id, entry_id? | session_id?, noted_at, note?
goals         chapter_id, text, status, revised_from_id?
tools         name, description, how_to, learned_in_session_id?
safe_card     warning_signs, what_helps, people_to_contact, (one row per user)
milestones    key, earned_at
assessments   kind(PHQ9|GAD7|custom), score, answers jsonb      ← later, if needed
```

Future-proofing: `type + template + data jsonb + schema_version` means new homework formats are new templates, not migrations. `chapters` absorb therapist/modality changes.

### Day-one seed data (my account)
- **Chapter 1:** "Starting out", Nov 2026
- **Anchors:** 📖 Reading · 🍳 Cooking · 🏋️ Gym / Movement (source: therapist, daily-ish, soft)
- **Homework:** ✉️ Letter to my younger self, which links to a new letter in My House
- **First prompt:** "Why I started", a starting-point entry

---

## 6. Backups

**Weekly (Sunday night IST) via Vercel Cron → `/api/backup`:**
1. Verify the cron secret
2. For each user who opted in (just me): export all tables
3. Build `terabithia-backup-YYYY-MM-DD.zip` containing:
   - `markdown/`: one readable `.md` per entry/session, organised by type and date
   - `terabithia.json`: everything, re-importable
4. Send via Resend to my email: "🌳 Your Terabithia backup for the week of …"
5. Log success/failure in a `backup_runs` table. If a run fails, the next visit shows a small banner.

**On demand:** an "Download everything" button in the Archive produces the same zip.

---

## 7. Roadmap

### v0.1: "Save Point" (MVP)
- Project setup: repo, Next.js, Tailwind, Supabase, Vercel deploy, env vars
- Magic-link login, sign-ups disabled, RLS on all tables
- Cozy pixel UI kit: dialog boxes, buttons, panels, fonts, palette
- Menu-based navigation (no walkable map yet)
- **Letters & journal:** write, edit, tag, list, unsent-letter "To:" field
- **Homework:** list, statuses, link to an entry
- **Anchors:** create/pause/retire, daily soft check-in, simple consistency view
- **Sessions:** prep notes + takeaways, homework assigned from a session
- **Bring-to-next-session list**
- **Export:** "download everything" zip
- **Weekly email backup** (cron + Resend)
- Seed my real anchors + homework

### v0.2: "The Town"
- Walkable pastel town map (canvas, tiles, character sprite, doors → sections)
- Original sprite/tile art (placeholder first, then polish)
- Mood check-ins + charts
- Safe Card in the HUD
- App-lock PIN
- Therapist invite + sample-data seeding for her account
- Plain mode toggle, day/night tint

#### v0.2 iteration 1: decisions (Nov 2026)
Building now: **polish + the town + character + pet + self-guided mode.** The rest of v0.2 (check-ins, Safe Card, PIN, therapist invite, plain mode, day/night) comes after.

- **Font:** stay 100% pixel font (Pixelify Sans) for all UI. Make it *smoother*, not replaced: normal antialiasing, sizes ≥16px, medium weight, roomier line-height. Only the actual writing surfaces (letter/journal textarea + reading a page body) keep the readable font.
- **Palette:** solid, flat GB-era colours with near-black outlines (original colours, not copied from any game):
  grass `#58a848` / deep green `#2f6b3a`, brick red `#d04848` (deep `#a83232`), water `#4890d8`, sun `#f8c838`, peach `#f09860`, lavender `#9878c8`, cream bg `#f8f0d8`, paper `#fffaf0`, ink `#282028`, ink-soft `#5a5060`.
- **Saving animation:** while any save runs (after ~250ms; shows ≥1 hop), animals take turns hopping over a red barn door: sheep, pig, cow, chicken, duck, cat, dog, frog, hamster. Original pixel art drawn in code. Static frame under reduced-motion.
- **Town:** walkable canvas map on `/`. Arrows/WASD move on a tile grid. **No Enter/Space to enter**: walk into a door; if the direction is still held after a short pause (~300ms), the player goes in (GBA-style). The top menu stays so walking is optional.
- **Character:** gender-based for now: girl / boy sprite. Chosen in `/settings`.
- **Pet:** cat or dog, name, and a real coat colour (`PET_COATS` in `src/lib/profile.ts`). Follows the player along their path a step or two behind, sits when idle. No other function. Chosen in `/settings` with a live preview.
- **Self-guided mode:** toggle in `/settings` (`profiles.guide_mode`: `therapist` | `self`). In self mode the app never mentions a therapist: no "from my therapist" options, sessions become optional "reflection check-ins", "bring to next session" becomes "things to think about". Nothing ever implies something is missing.
- **Schema:** `supabase/migrations/0002_profile.sql` adds `profiles` (one row per user).

#### v0.2 iteration 2: "Feels like a real GBA game" (Nov 2026)
- **Art:** licensed free pixel-art packs (CC0 preferred, e.g. Kenney, Ninja Adventure) in `public/game/`, with licences recorded in `public/game/LICENSES.md`. Never assets ripped from commercial games.
- **Full-screen world at `/`:** no TopBar there; the camera follows the player around a bigger, denser town. It has street lamps, benches, flowers, fences, a pond and the harbour dock. Map contract: `src/components/game/types.ts`.
- **Controls:** arrows/WASD walk. Doors: hold the direction (no button). Objects: face + **A = Enter/Space/Z**. **Start menu = Esc/M** (My House, Lab, Harbour, Archive, Book, Companion, Options, Rest).
- **Feel:** fade transitions on doors, a location banner on arrival, a typewriter dialog box (Pip), lamp glow + time-of-day tint outdoors (IST), and **plain mode** (toggle in Me) shows a simple non-game menu instead.
- **Interiors (minimal, walkable):**
  - **My House:** one floor with TV (dialog), sofa, bed, and a table with a journal (opens `/house`). The back door leads to the **backyard**, where a **book on a pedestal** opens `/book`.
  - **Lab:** beakers, flasks, a whiteboard, a desk. Desk notebook → sessions (`/lab`); whiteboard → bring-up list.
  - **Archive:** shelves of files; a terminal/desk → `/archive`.
  - **Harbour:** exterior building only; **standing on the dock** prompts to check anchors (`/harbour`).
- **Pedestal book (`/book`):** chapters (`chapters` table: title + notes) plus free "jottings" per chapter (stored as `entries` with `template = 'jotting'` and `chapter_id`). Write anything.
- App pages keep a "↩ Back to the world" link that returns to the exact spot (sessionStorage).

#### v0.2 iteration 3: "Pip's Welcome Walk" (Nov 2026) ✅ shipped
Full plan and script: `ONBOARDING_PLAN.md`.
- **New-user flag:** `profiles.onboarded_at` (null = new). Set when the walk ends *or* is skipped, so Pip never nags. Migration `0004_onboarding.sql` (run ✅) backfilled every existing account as onboarded.
- **First login:** Pip's dialog-led tour of the town. Hello + privacy → optional choices (character, cat/dog/none, therapist/on my own/not sure yet; each saves instantly and appears on the spot) → controls → camera glides to My House, Lab, Harbour, Archive → plain mode + Rest → send-off. Skippable at every step; an unfinished walk offers to resume.
- **Plain mode:** a welcome card with "Got it" instead of the walk.
- **Replay:** Options → "🌱 Take Pip's welcome walk again" (`/?welcome=1`, no DB change).
- **Welcome back** (from §4 rule 3): `profiles.last_seen_on` (IST date, ≤1 write/day). Away ≥ 14 days → Pip's warm welcome-back + a `returned` row in `milestones`. No "you missed…".
- Engine: dialogs support any list of options (B/Esc = last option, so keep "later/skip" last); the camera can glide to a point and back; the world no longer restarts when profile props refresh mid-visit.

#### v0.2 iteration 4: iPad / touch (Nov 2026) ✅ shipped
- On touch screens (`pointer: coarse`) the world shows an on-screen D-pad (slide to change direction) and an A button, feeding the same input as the keyboard. Hidden while a dialog or the menu is open; never shown on the laptop. The hint and Pip's controls lines switch to touch wording.

#### v0.2 iteration 5: phone-friendly (Nov 2026) ✅ shipped
- **World:** zoom adapts to screen size (~11 tiles across in portrait, ~30 on a laptop), no pinch/double-tap zoom or pull-to-refresh while playing, 2-column start menu on narrow phones, slimmer dialog on short (landscape) screens, keyboard hints hidden on touch.
- **App pages:** top bar is icons-only below laptop width (labels via aria-label/title) and fits from 320px up with no sideways scroll; long words/links wrap (`overflow-wrap: anywhere`); a little less top padding on phones.
- Checked with headless Chromium at 320/375/390/768/844x390/1024/1440.

#### v0.2 iteration 6: tap / click to move (Nov 2026) ✅ shipped
- Tap (or click) any tile: the player walks the shortest path there (`engine/path.ts`, BFS over `solid`). Tap a door → walks up and goes in; tap an object → walks beside it, faces it and looks/opens; tap yourself → look at what's here; tap a wall/tree/water → walks next to it. A soft pulsing outline marks the target.
- Keys or the D-pad cancel a route instantly. Taps are ignored during dialogs, the menu and the welcome walk.

### v0.3: "Field Notes"
- Insights + sightings
- Goals (with revision history) + chapters UI
- Sealed letters + time capsules (unlock date)
- Toolbox (skills learned)
- Gentle milestones + Milestones Hall

### v0.4: "The Shaman" (Dec 2026) — verified, pending merge
- On-device semantic search over entries, sessions and bring-ups (embedding model runs fully in
  the browser; nothing with user text is sent anywhere) — `src/lib/ai/`
- `/shaman` place: search by meaning, "what's come up since last time", theme summaries
- Optional, opt-in grounded note (user explicitly asks for a short reflection grounded in their
  own past writing; never automatic)
- Encrypted local index (IndexedDB, `terabithia-mind`) — see `docs/ENCRYPTION.md` § "The local
  mind index"
- Offline quality harness (`npm run eval:ai`, `src/lib/ai/eval/`): recall@3 = 1.0, MRR = 0.89 on
  the 40-entry fake fixture / 20-query set, well clear of the 0.8 recall@3 bar (default `maxChars`
  of 600 in `chunk()` already cleared the bar, so no change was needed)

### v1.0: "One Year In"
- On-this-day memories (skip heavy-flagged entries)
- Monthly recap + year-in-review screens
- Structured templates (thought record, diary card, values) as therapy needs them
- **Final / full report export** (PDF, choose what goes in)
- Search across everything
- Phone layout polish

### Later / maybe
- Client-side encryption
- Custom domain
- Questionnaire tracking (PHQ-9 / GAD-7)
- Seasons, cosmetic unlocks, sounds

---

## 8. Definition of done (per release)

- Works on laptop Chrome + Safari
- RLS verified: a second test account cannot read my rows
- Backup email received and the zip opens with readable Markdown
- No secrets in the repo
- Deployed to Vercel production URL

---

## 9. Still to do before coding

- [ ] Create the 4 free accounts (GitHub, Vercel, Supabase, Resend)
- [ ] Turn on 2FA on the backup email
- [ ] Pick a `*.vercel.app` subdomain (try `terabithia`, have a backup name ready)
- [ ] Write the "why I started" entry somewhere now, while it's fresh (paste it in once v0.1 is live)
