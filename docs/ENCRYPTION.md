# Terabithia: end-to-end encryption ("the lock")

Status: **v0.3, in progress.** This file is the source of truth for how encryption works.
If code and this file disagree, one of them is a bug.

## 1. Goal and threat model

**Goal:** what people write can only be read in their own browser, after they unlock it.
The server, the database, the project owner and Supabase only ever hold ciphertext.

| Protects against | Does NOT protect against |
|---|---|
| The project owner reading entries in the Supabase dashboard | Someone who controls the deploy shipping code that steals the phrase as it's typed (true of every web app; mitigated by 2FA on GitHub/Vercel/Supabase and pinned dependencies) |
| A leaked database, service-role key or Supabase backup | Malware or someone at the user's unlocked device |
| Supabase staff, subpoenas served on the database | Metadata: dates, entry kinds, homework status, mood numbers, anchor check-in results, the "heavy" flag, row counts, approximate text length |

Integrity: AES-GCM detects tampering with any single value. We deliberately do **not** bind
ciphertext to its row/column (constant AAD), because the server is already trusted to serve
the code, and this lets ciphertext be copied between columns (e.g. homework title → entry title)
without the server reading it.

## 2. Keys

```
unlock phrase ──Argon2id(salt, m=64 MiB, t=3, p=1)──► pass KEK ─┐
                                                                ├─ AES-GCM wrap ─► data key DK (32 random bytes)
recovery key (160 bits) ──HKDF-SHA256(recovery salt)──► rec KEK ┘
DK ──HKDF-SHA256(info "terabithia data v1")──► content key (AES-256-GCM, non-extractable)
```

- **Data key (DK):** 32 random bytes made in the browser at setup. Never stored unwrapped, never sent anywhere.
- **Unlock phrase:** chosen by the user, at least 10 characters, Unicode-normalised (NFKC). Stretched with
  Argon2id (`hash-wasm`, pinned to an exact version) so guessing offline is slow. Parameters live in the vault row so they can be raised later.
- **Recovery key:** 20 random bytes shown once as 32 Crockford base32 characters in 8 groups
  (`7K3M-…`). High entropy, so HKDF is enough (no slow hash). Input is forgiving: case, spaces, dashes, O/0, I/L/1.
- **Content key:** derived from DK with HKDF, imported **non-extractable**. Separate HKDF `info` strings leave room for future keys (e.g. a search-index key).
- **Key check:** the vault stores `key_check` = encrypt("terabithia key check") so a remembered key can be confirmed as current.

Changing the phrase or making a new recovery key **re-wraps DK**; no entry is re-encrypted.
Both require the current phrase (or the recovery key), because the raw DK is never kept around.

## 3. Stored format

- Every encrypted text value: `tb1:` + base64url( 12-byte random IV ‖ AES-GCM ciphertext+tag ). AAD = `terabithia/v1`.
- `null` stays `null`; empty string stays `""` (emptiness is already visible from length).
- `text[]` tags: each element is its own `tb1:` value. Normalising (trim, lowercase, dedupe, ≤20, ≤40 chars) happens in the browser **before** encrypting.
- Values without the prefix are **legacy plaintext**: shown as-is, and sealed by the one-time migration (§6).
- Future `jsonb` content (structured templates, assessments) is stored as `{"sealed":"tb1:…"}`.

### What is encrypted

| Table | Encrypted columns | Left readable (needed by the server for sorting/filtering/reminders) |
|---|---|---|
| entries | title, body, to_whom, tags[] | type, template, heavy, sealed, unlock_at, dates, links |
| sessions | prep_notes, takeaways | date, number, format, mood_before/after |
| homework | title, instructions | status, due_date, discuss flag, links |
| bring_up | text | resolved link |
| anchors | name, why, retired_reason | emoji, cadence, source, status, dates |
| anchor_logs | note | date, result |
| chapters | title, therapist_name, modality, notes | dates |
| checkins, insights, sightings, goals, tools, safe_card (not used yet) | every free-text column (see `SEALED_COLUMNS` in `src/lib/vault/fields.ts`) | numbers, enums, dates |

Not encrypted: profile settings (character, pet species/coat/name, modes), backup run log.
The registry `src/lib/vault/fields.ts` is the single list used by forms, server validation, migration and exports.

## 4. The vault row

Table `vaults` (one live row per user; RLS own rows; soft delete; partial unique index on `user_id where deleted_at is null`):
`version, kdf jsonb {alg, m, t, p, salt}, wrapped_pass, recovery_salt, wrapped_recovery, key_check, sealed_at`.

The vault holds only salts and wrapped keys, which are useless without the phrase or recovery key.
It is included in every backup/export, since a backup can't be opened without it.

Safety rules (losing the vault row = losing everything):
- Created with a plain `insert` (never upsert); a second live vault is rejected by the unique index.
- Updates (phrase change, new recovery key) are only written after the browser has **unwrapped the new wrapping
  successfully** with the new secret, and only through one server action that validates the shape.
- Never hard-deleted. "Start over" soft-deletes it.

## 5. In the browser

- **Gate:** `(world)` and `(game)` layouts render `<VaultGate>` around everything.
  - no vault → **Set up the lock** (explainer, phrase ×2, recovery key + download + confirm)
  - vault, locked → **Unlock** (phrase, or "use my recovery key", optional "remember on this device")
  - unlocked, `sealed_at` null → **Lock existing pages** (one-time migration, progress shown)
  - otherwise → the app
- **Key in memory:** a module-level store holding the non-extractable content key.
  Client-side navigation keeps it; a full reload asks again unless the device is remembered.
- **Checking a secret:** unlocking, changing the phrase and making a new recovery key all read the live vault row
  first (`src/lib/vault/live.ts`), not the copy the page was rendered with, so a phrase changed a moment ago (or on
  another device) works straight away and the old one doesn't.
- **Remember on this device:** opt-in (off by default). Stores the non-extractable CryptoKey in IndexedDB
  (it cannot be read back out as bytes). Checked against `key_check` on load. Cleared on Leave, on the login page and on "Lock now".
- **Showing text:** `<Sealed value={…} />` decrypts in place (cached per ciphertext). Server components keep
  fetching rows as before and pass ciphertext down.
- **Saving text:** `<SealedForm>` wraps `<form>`. Inputs marked `data-seal` are encrypted inside the form action
  before the Server Action is called; inputs with `data-sealed-default` are decrypted into the field on mount.
  Server actions accept only `tb1:` values (or empty) for encrypted columns (`sealed*` helpers in `src/lib/forms.ts`).
  Plaintext length limits are enforced in the browser (`maxLength`); the server allows the matching ciphertext size.
- **Things that used to need plaintext on the server:**
  - house tag filter → filters in the browser after decrypting;
  - "start writing" for homework → the browser says whether the title looks like a letter; the title ciphertext is copied as-is;
  - Download everything → built in the browser (decrypt → Markdown + JSON → zip). `/api/export` is removed.

### Drafts (unsaved writing)

`<SealedForm draft="…">` keeps unsaved changes as a draft in this browser (`src/lib/vault/drafts.ts`):
- `localStorage` key `tb-draft:v1:<userId>:<form id>`, value `{at, base, data}` where `data` is the whole form's
  fields as one `tb1:` value (encrypted with the content key; never stored readable). Ids: `entry:new`, `entry:<id>`,
  `session:…`, `homework:…`, `chapter:…`, `jotting:…`.
- Written ~0.5 s after typing stops and straight away when the tab is hidden/closed; removed when the form is back to
  its saved state, when the save goes out (re-written if it fails), on "Discard draft", after 30 days, and on "Start over".
  Logging out keeps drafts (they're encrypted; the next unlock brings them back).
- Restored automatically when the form opens (after unlock), with a note and "Discard draft". `base` is a hash of the
  saved version the draft started from; if it differs, the note says the page changed elsewhere.
- Closing a tab with unsaved changes triggers the browser's "Leave site?" prompt.

## 6. One-time migration of existing plaintext

Runs in the browser right after the first unlock, for every row **including soft-deleted ones**:
1. Fetch rows of each table in the registry (browser client, RLS).
2. For each row with any non-empty, unprefixed encrypted column: encrypt those values.
3. Send batches (≤50 rows) to the `sealRows` server action, which checks table/column against the registry and
   that every value is `tb1:`, then updates by id **only if `updated_at` still matches what was read** (so it never
   overwrites newer writing from another tab or a second run; a skipped row is caught by the next pass). The original `updated_at` + 1 ms is written
   (migration 0005 makes the trigger keep an explicitly changed `updated_at`), so "last touched" dates don't visibly change.
4. `finishSealing` re-counts unprefixed values server-side (prefix check only, no reading) and sets `sealed_at`.

Idempotent and resumable: up to 3 passes per run, and an interrupted run just picks up the remaining plaintext next time.

**Residue we can't erase:** copies of old plaintext may stay in Supabase's own internal backups/WAL for a while, and in
old backup emails already sent. New writing never leaves the browser unencrypted.

## 7. Recovery and resets

| Situation | What happens |
|---|---|
| Forgot phrase, has recovery key | Unlock with recovery key → must choose a new phrase → `wrapped_pass` replaced |
| Lost recovery key, knows phrase | Settings → Your lock → make a new recovery key (asks for the phrase) |
| Lost both | "Start over": types `START OVER`; old vault and every encrypted row are soft-deleted (still ciphertext, unrecoverable); a new lock is set up |
| New device / browser | Unlock with the phrase there |

## 8. Backups

- **Download everything (Archive):** built in the browser, readable Markdown + readable JSON + README warning that it's unencrypted.
- **Weekly email (phase 3):** the server can't decrypt, so it sends `terabithia.json` (ciphertext + vault row) plus
  `open-my-backup.html`, a standalone offline page that asks for the phrase/recovery key and shows/saves the readable copy.
  Per-user weekly emails need a verified Resend domain (separate task).

## 9. Phases

1. **Crypto core:** `src/lib/vault/*` (encode, KDF, wrap/unwrap, encrypt/decrypt, recovery key), unit tests (vitest), migration 0005 (vaults table, trigger tweak).
2. **Gate:** setup, unlock, remember-device, lock/leave clearing.
3. **Read + write everywhere:** `Sealed`, `SealedForm`, sealed server helpers; House, Book, Lab, Harbour, homework writing, game counts unaffected.
4. **Migration + exports:** seal existing rows, browser-built Download everything, remove `/api/export`.
5. **Settings:** change phrase, new recovery key, lock now, start over.
6. **Weekly encrypted backup + offline opener.**
7. **Hardening (after every account is sealed):** DB check constraints `col is null or col = '' or col like 'tb1:%'` on encrypted columns.

Phases 1–5 ship together (a half-encrypted app is worse than either). 6–7 follow.

## 10. Verification before shipping

- Unit: round-trip, wrong key fails, tampered value fails, legacy passthrough, recovery-key normalising, phrase + recovery unwrap, tag normalising.
- Database check: count of unprefixed non-empty values in every encrypted column = 0 after migration (prefix-only query).
- End-to-end with a throwaway test account (done 2026-11-16, local dev against the real project, account deleted after): set up → write in every place → reload → unlock → recovery-key path → change phrase → download everything opens readable.
- `npx tsc --noEmit && npm run lint && npm run build`, Chrome + Safari.

## 11. The local mind index

The Shaman (semantic search over the journal, `src/lib/ai/`) keeps its own index, separate from
Supabase, so that search works without ever sending entry text anywhere:

- **What's stored:** one chunk row per piece of an eligible entry/session/bring-up: `sourceId`, `n` (chunk
  index), `kind`, `date`, `heavy`, `updatedAt`, the chunk `text`, and its embedding vector (base64, `vec.ts`).
- **Where:** IndexedDB, database `terabithia-mind`, object store `chunks` (`src/lib/ai/index-store.ts`),
  keyed `"<userId>:<sourceId>:<n>"` so rows for other accounts on a shared browser profile never overlap.
  If IndexedDB throws (private windows, storage disabled), it falls back to an in-memory `Map` for that tab
  only — nothing is written to disk, and the index is empty again on reload.
- **Which key:** the same non-extractable content key as everything else (§2), via `sealValue`/`openValue`
  from `src/lib/vault/store.ts`. No separate key is derived for this index.
- **What stays readable:** `sourceId`, `n`, `kind`, `date`, `heavy`, `updatedAt` — the same kind of metadata
  the server already sees for the source row (§1's table). `text` and the embedding `vec` are both sealed
  (`tb1:` values); a vector is as revealing as the text it came from, so it gets no exception.
  Both the embedding model's weights and the ONNX runtime that executes it (`ort-wasm-simd-threaded.jsep.{mjs,wasm}`)
  are fetched at build time into `public/models/` and `public/models/ort/` respectively — the runtime is never
  fetched from a CDN (transformers.js's own jsDelivr default) at request time, and no chunk text ever leaves
  the device. The one legitimate remote, opt-in fetch is the generative model's weights for "Write it as a
  note" (D4) — that is a model-weights download only, never the runtime, and only after the user confirms.
- **On lock:** `onLock` (registered in `index-store.ts`) clears the in-memory fallback. The IndexedDB rows
  stay on disk as ciphertext, same as every other sealed value — they're unreadable without the content key,
  and are rebuilt locally if the embedding worker's sync decides a source changed in the meantime.
- **On "Start over" / guest reset:** `clearIndex(userId)` deletes every row for that user from
  `terabithia-mind` (called alongside `clearAllDrafts`), because "Start over" issues a new content key for
  the same userId and the old rows would otherwise be undecryptable ciphertext that `loadIndex` can never
  open again. As a second line of defense, `loadIndex` drops (rather than throws on) any individual row that
  fails to decrypt, so a stale row from before a key rotation can never wedge the whole index into
  `status: "error"`.
- **Quality:** `src/lib/ai/eval/` is an offline harness (`npm run eval:ai`) that embeds a fake fixture with
  the same model and checks recall@3/MRR against a fixed query set — see `PLAN.md` "v0.4 The Shaman" for
  the current numbers.

## 12. Rollout

1. Owner downloads a plaintext backup from the Archive **before** the deploy (safety net).
2. Run `supabase/migrations/0005_vault.sql` in the SQL editor.
3. Deploy. Every account sees "Set up the lock" on next visit; existing writing is sealed right after.
4. Verify the database check (§10) for the owner's account.
5. Delete the plaintext safety backup once the encrypted copy is confirmed readable.
