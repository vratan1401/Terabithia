# Therapy Journal: Ideation Doc

> Working doc. Nothing here is final. Edit, cross out, and leave notes for yourself wherever you like.
> Status: **ideation only, no code yet.**

---

## 1. The one-line vision

A small, cozy, 16-bit handheld-RPG-style website that holds everything from my therapy over the years: letters, homework, anchors, session notes and the insights I collect. It lives in the cloud, belongs only to me, and feels like a place I want to come back to, not a chore.

**Working names** (pick one or come up with your own):
- **Anchorage**: a little harbour town where anchors live
- **Inner Route**: a "route" you travel over the years
- **Save Point**: the place you rest, write, and save progress
- **Hearthwood**: cozy village vibe

---

## 2. What therapy usually looks like (so the app can grow with it)

I've only just started, so I don't know what's coming. Here's the typical arc, which tells us what the app may need later.

### 2.1 The usual phases

| Phase | Typical timing | What happens | What the app needs |
|---|---|---|---|
| **1. Intake & assessment** | Sessions 1–4 | History, what brought you in, sometimes questionnaires (PHQ-9 for mood, GAD-7 for anxiety) | A "starting point" snapshot: why I started, how I felt, what I hoped for. **Write it now, because you'll want to reread it in year 2.** |
| **2. Goal setting** | Early weeks | You and the therapist agree on what you're working toward | A **Goals** list that can be revised, with a history of how goals changed |
| **3. Skill-building** | Months 1–6 | Homework, grounding techniques, anchors, learning to notice patterns | Homework tracker, anchors, a skills toolbox |
| **4. Deeper work** | Months to years | Older wounds, relationships, family patterns, identity. Sometimes heavier and messier. | Letters (often unsent), long-form reflection, a way to mark heavy entries |
| **5. Consolidation** | Later | Fewer new tools, more using them on your own. Sessions may drop to biweekly. | Reviewing the past, seeing growth over time |
| **6. Ending / maintenance** | Whenever it's right | Ending sessions, occasional check-ins, or switching therapists | Session-frequency changes, therapist changes, a "relapse prevention" or "what works for me" summary |

**Realities to design for:**
- **Progress isn't linear.** Setbacks and plateaus are normal, so the app must never punish a bad week.
- **Breaks happen.** You might pause for months. The app should welcome you back, not show "streak lost: 94 days".
- **Therapists change.** Moving, money, or fit can mean a new therapist or a new style. Data should be grouped by "chapter", not tied to one therapist.
- **Modalities change.** You might start with CBT and later do IFS, EMDR or something else. Each has its own homework formats.

### 2.2 Common therapy styles and the homework they tend to give

So the app can support them later without a rewrite:

| Style | Typical homework / artifacts |
|---|---|
| **CBT** (cognitive behavioural) | Thought records (situation → thought → feeling → evidence → balanced thought), behavioural experiments, activity scheduling |
| **DBT** (dialectical behaviour) | Diary cards (daily emotion and urge ratings), skills practice (TIPP, STOP, opposite action), distress-tolerance plans |
| **ACT** (acceptance & commitment) | Values worksheets, committed actions, defusion exercises |
| **IFS** (internal family systems) | "Parts" mapping (the critic, the protector, the inner kid), letters to and from parts |
| **Psychodynamic** | Free journaling, dream notes, relationship-pattern reflections |
| **EMDR / trauma-focused** | Safe-place imagery, a containment exercise, a SUDS (0–10 distress) log. Mostly done in session. |
| **Schema therapy** | Schema/mode notes, flashcards, letters to younger self |
| **General / any** | Unsent letters, gratitude lists, mood check-ins, sleep logs, grounding/anchor routines, values lists |

**Design takeaway:** the core building block is a flexible **Entry** with a **type** and **template**, not separate hardcoded features. Adding "IFS parts map" in year 2 should mean adding a template, not rebuilding the app.

### 2.3 Things you'll probably want that you don't know about yet
- **A safety / coping card**: a short plan for really bad days (warning signs, what helps, who to call). Therapists often build this with clients. Keep it **one tap from anywhere**.
- **"Bring to next session" list**: things come up during the week and get forgotten by session day. This one is very useful.
- **Session takeaways**: 2–3 lines written right after each session. Memory of sessions fades fast.
- **Questionnaire scores over time** (if your therapist uses them): PHQ-9, GAD-7 and so on, as a simple chart.
- **Patterns / triggers library**: you'll start noticing recurring patterns ("I shut down when…"). Naming them and logging when they show up is powerful.

---

## 3. The world (GBA-style concept)

**Art direction:** a 16-bit handheld-RPG look: top-down pixel town, chunky dialog boxes, soft limited palette, pixel UI. **Our own characters, tiles and names.** Inspired by the genre, not copying any specific game's sprites, creatures, music or logos.

**Home screen = a small town map.** Each building is a section. Walk the character with arrow keys/WASD (or tap on mobile), or use a plain menu for quick access, since walking gets old on a sad day.

| Building / place | Section | What's inside |
|---|---|---|
| 🏠 **My House** | Journal & Letters | Free writing, unsent letters, reflections. Letters show as sealed envelopes on a desk. |
| 🏥 **Rest Stop / Inn** | Check-ins | Quick mood check-in, sleep, energy. Talk to the innkeeper: *"How are you feeling today?"* |
| 🔬 **The Lab** | Sessions | One record per therapy session: prep notes, takeaways, homework given |
| 🎒 **Bag / Toolbox** | Skills & tools | Grounding techniques, coping skills and worksheets learned, each a "tool item" with description and how-to |
| ⚓ **The Harbour** | Anchors | Daily/weekly anchors as boats tied to the dock. Tend them, don't grind them. |
| 📖 **Field Notes** | Insights / patterns | A dex-style collection: patterns, triggers, beliefs, "parts", all discovered over time. "Entries discovered: 12" |
| 🏅 **Milestones Hall** | Badges | Gentle milestones (see §5) |
| 💾 **PC / Archive** | Everything | Search, timeline, filters, export |
| 🪪 **Trainer Card** | Profile | Therapy start date, sessions attended, current chapter, goals |
| 🆘 **Safe Card** (always in HUD) | Safety plan | One tap from anywhere, no animations, plain and fast |

**Little touches:**
- Day/night tint based on real time; rain on days you log low mood (optional, off by default)
- Typewriter-style dialog text for prompts ("Press A to continue")
- 8-bit sound effects, **muted by default**
- Seasons change across the year, so long-term use feels like a journey

---

## 4. Core features (detailed)

### 4.1 Letters & writing
- Types: **free journal**, **unsent letter** (has a "To:" field: a person, past self, future self, a part of me), **homework response**, **reflection**
- Letters can be **sealed** (hidden behind an envelope until you choose to open them)
- **Time capsule**: write to future me, set an unlock date (e.g. 1 year), and it stays locked until then
- Optional link to the session/homework that prompted it
- Optional **"heavy" flag** so it doesn't pop up randomly in "on this day" memories
- Plain, readable writing area. Pixel fonts for UI only, **a readable font for long text**.

### 4.2 Homework tracker
- Each homework item: title, assigned date, session it came from, due (usually next session), instructions, status (`not started` / `in progress` / `done` / `skipped, and that's ok`)
- Templates: free text, thought record, diary card, values list, letter, behavioural experiment. Expand later.
- "Talk about it next session?" checkbox, which feeds the prep list

### 4.3 Anchors
- An anchor = a recurring grounding practice or routine (e.g. morning walk, 5-4-3-2-1 grounding, no phone in bed, journaling before sleep)
- Fields: name, why it matters, when (daily / weekdays / weekly / when needed), started date, assigned by therapist or self, status (`active` / `paused` / `retired`)
- Check-ins are **soft**: "did it", "partly", "not today". No red Xs.
- Show **consistency over time** ("12 of the last 14 days", or a calm heatmap), **not streaks**
- Retired anchors are kept with a note on why (outgrew it, didn't help, replaced by…)
- Optional quick note per check-in ("felt calmer after")

### 4.4 Sessions
- One record per session: date, number, therapist/chapter, format (in person / online)
- **Before:** "things I want to bring up", auto-pulled from the bring-to-session list
- **After:** takeaways, homework assigned (creates homework items), new anchors, insights
- Optional: how I felt going in and out (1–5)

### 4.5 Check-ins (mood)
- 10-second check-in: mood (1–5 or emoji sprite), energy, sleep hours, optional tags (work, family, anxious, lonely…), optional one line
- Charts over weeks/months/years

### 4.6 Field Notes (insights & patterns)
- Record a pattern / trigger / belief / part / realisation
- Each has: name, description, first noticed, related entries
- Log "sightings" when a pattern shows up again, which lets you see over time whether it fades
- Probably the most meaningful long-term section

### 4.7 Goals
- Current goals plus their history (goals get rewritten, and that's progress)
- Link entries, anchors and homework to goals

### 4.8 Chapters
- Therapy life split into **chapters**: e.g. "Chapter 1: Starting out (Nov 2026 – )". New therapist, new focus or a long break = new chapter.
- Everything belongs to a chapter, which future-proofs therapist and modality changes

### 4.9 Review & reflection
- **On this day**: what you wrote 1 month / 6 months / 1 year ago (skips heavy-flagged entries)
- **Monthly recap**: sessions, homework, anchors, mood trend. Rendered as an in-game "journey log".
- **Year in review**: a big end-of-year recap screen
- **Export for therapist**: pick entries and generate a clean, plain PDF/printout to share if you want

---

## 5. Gamification: gentle rules

Games are motivating, but therapy is not a grind. Rules:

1. **No streaks, no "lost progress", no guilt.** Consistency is shown as calm fractions or heatmaps.
2. **No points for pain.** Never reward writing about trauma or logging a bad mood. Reward showing up.
3. **Milestones celebrate time and showing up**, for example:
   - 🌱 First Step: first entry
   - 🚪 Kept Coming Back: 10 / 25 / 50 / 100 sessions
   - ✉️ Said It: first unsent letter
   - ⚓ Steady: an anchor kept for 30 days (not consecutive)
   - 🔁 Returned: came back after a 2+ week break (yes, this deserves a badge)
   - 🗓️ One Year In
4. **Welcome-back screens**, never "you've been gone X days".
5. Everything game-ish can be **turned off** ("plain mode") for days when it feels too much.

---

## 6. Data, cloud & privacy

This is some of the most sensitive data a person can have, so it gets more thought than a normal side project.

### 6.1 Requirements
- **Cloud-hosted** so it survives laptop loss, phone resets and so on
- **Only I can read it**: single-user, strong login
- **Backups I control**, independent of the hosting provider
- **Exportable forever** in boring formats (Markdown + JSON) so I'm never locked in

### 6.2 Options

| Option | How | Pros | Cons |
|---|---|---|---|
| **A. Supabase (Postgres) + Vercel** ⭐ | DB + auth + row-level security, frontend on Vercel | Free tier is plenty, real DB, easy queries/charts, good auth (magic link / passkey) | Provider can technically read DB contents unless we encrypt |
| **B. A plus client-side encryption** | Entries encrypted in the browser with a passphrase before upload | Even the cloud provider sees gibberish | **Forget the passphrase and the data is gone forever.** Search and charts get harder (encrypt text only, keep dates/ratings plain?). |
| **C. Git-backed Markdown** | Each entry is a `.md` file in a private GitHub repo | Dead simple, version history, readable forever | Clunky for tracking/charts, and a website writing to git is awkward |
| **D. Firebase** | Firestore + auth | Easy, realtime | Weaker querying, more vendor lock-in |

**Leaning:** **A now, designed so B can be added later** (keep a `body_encrypted` path in mind). Plus:
- **Weekly automatic export** of everything (Markdown + JSON) to somewhere separate, e.g. a private GitHub repo or Google Drive
- **Manual "download everything" button** at any time

### 6.3 Security basics
- Login: passkey or magic link (no weak passwords)
- Optional **app lock PIN** on open (for shared devices / someone looking at your screen)
- No analytics, no third-party trackers, no AI features that send entries anywhere unless explicitly opted in later
- `noindex` and a non-obvious URL

### 6.4 Future-proof data model (sketch)

```
chapters      id, title, therapist_name, modality, start_date, end_date, notes
sessions      id, chapter_id, date, number, format, prep_notes, takeaways, mood_before, mood_after
entries       id, chapter_id, session_id?, type, template, title, body, to_whom?,
              sealed, unlock_at?, heavy, tags[], created_at, updated_at, schema_version
homework      id, session_id, title, instructions, template, status, due_date, entry_id?
anchors       id, name, why, cadence, source(therapist|self), status, started_at, retired_at?, retired_reason?
anchor_logs   id, anchor_id, date, result(done|partly|not_today), note?
checkins      id, date, mood, energy, sleep_hours, tags[], note?
insights      id, kind(pattern|trigger|belief|part|realisation), name, description, first_seen
insight_links insight_id, entry_id | session_id, noted_at   ← "sightings"
goals         id, chapter_id, text, status, created_at, revised_from_id?
assessments   id, date, kind(PHQ9|GAD7|custom), score, answers_json
milestones    id, key, earned_at
```

Key future-proofing choices:
- **`entries.type` + `template` + `schema_version`**: new homework formats are just new templates
- **`chapters`**: survive therapist/modality changes
- **`template` data as JSON**: structured worksheets (thought records, diary cards) without schema migrations
- **Soft delete only**: nothing truly disappears by accident

---

## 7. Tech stack (proposal)

- **Frontend:** Next.js (or SvelteKit) + Tailwind, as a **PWA** so it installs on the phone like an app
- **Game layer:** the town map as a simple canvas/tile renderer (or Phaser / Kaboom.js) used **only on the home screen**. Everything else is normal pages styled pixel-ish, which keeps writing comfortable and accessible.
- **Fonts:** a pixel font for headings/UI (e.g. *Pixelify Sans*, *Silkscreen*), and a readable font for writing
- **Backend:** Supabase (Postgres, Auth, RLS)
- **Hosting:** Vercel
- **Backups:** scheduled job → Markdown/JSON export → private repo or Drive
- **Art:** commission or make original sprites/tiles, or use permissively licensed packs (check licence). Start with placeholder rectangles.

---

## 8. Build roadmap

**v0.1: "Save Point" (MVP, ~1–2 weekends)**
- Login, single user
- Entries (journal / unsent letter / homework response) with tags
- Homework list
- Anchors with soft daily check-ins
- Session notes (prep + takeaways)
- Export everything button
- Pixel *styling* only, with menu navigation (no walkable map yet)

**v0.2: "The Town"**
- Walkable town home screen
- Bring-to-session list
- Mood check-ins + simple charts
- Safe Card
- Automated weekly backups

**v0.3: "Field Notes"**
- Insights/patterns with sightings
- Goals + chapters
- Sealed letters + time capsules
- Gentle milestones

**v1.0: "One Year In"**
- On-this-day, monthly recap, year-in-review
- Structured templates (thought record, diary card, values) as they come up in therapy
- Therapist-share PDF export
- Optional client-side encryption

**Later / maybe**
- Questionnaire tracking (PHQ-9 / GAD-7) if the therapist uses them
- Voice notes transcribed to text (keep audio local?)
- Seasonal town changes, more cosmetic unlocks

---

## 9. Open questions for me to answer

- [ ] Name of the app / town?
      Terabithi
- [ ] Mostly on **phone**, **laptop**, or both? (Affects the walkable map vs. tap-menu priority.)
      laptop
- [ ] How private: is "Supabase + good login" enough, or do I want **client-side encryption** from day one (with the risk of losing the passphrase)?
      this is good for mvp
- [ ] Where should automatic backups go: private GitHub repo, Google Drive, email to myself?
      email to myself. integrate that too with this setup. 
- [ ] What homework / anchors do I have **right now**? (List them so v0.1 fits real use.)
      [13/11/26, 10:55:52 AM] ~Therapist: Anchors: reading, cooking and gym/movement
      [13/11/26, 10:56:06 AM] ~Therapist: HW: writing a letter to your younger self
- [ ] What style does my therapist use (CBT, psychodynamic, eclectic…)? Worth asking. It shapes which templates matter.
      idrk n idrc
- [ ] Do I ever want to **share** anything with my therapist from the app, or keep it 100% private?
      yes should be able to extract a full n final report from it, but that can be a deferred feature. But see if we can share the website access (as a new user) with the therapist, just so she can see what I am building
- [ ] Game feel: cute/cozy (soft pastels) or nostalgic (GBA greens and blues)?
      cute cozy
- [ ] Do I want to own a custom domain?
      what is the cheapest option to make this available to people other than me? n like basic how will i even access it? didn't see you mention anything about the hosting and deployment platform for these whole things. will this require a backend server or will this be completely FE?
      

---

## 10. Notes to self

- Write the **"why I started"** entry now, while it's fresh. Future me will thank me.
- The app is a support, not a replacement for doing the work or talking to the therapist.
- If building it ever feels like procrastinating on the actual homework, that's worth bringing to session 🙂
