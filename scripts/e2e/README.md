# End-to-end smoke tests

Real browser, local dev server, the real Supabase project, a **throwaway account** that is deleted afterwards.
Nothing here runs in CI or touches anyone else's data (every query is scoped to the test user by RLS;
the service-role key is only used to create, reset and delete that one user).

```sh
npm i --no-save playwright-core@1.59     # once; doesn't touch package.json
npx next dev -p 3123                     # in another terminal
node --experimental-websocket scripts/e2e/account.mjs create
scripts/e2e/smoke.sh before              # game, pages, lock, drafts, paging
# … change things …
scripts/e2e/smoke.sh after
diff scripts/e2e/.out/game-before.json scripts/e2e/.out/game-after.json   # what the world said and did
node --experimental-websocket scripts/e2e/account.mjs delete
```

Uses the Chromium that Playwright caches under `~/Library/Caches/ms-playwright/` (set `CHROME=` to another
binary). Node 20 needs `--experimental-websocket` for supabase-js. Output (account state, cookies,
screenshots, transcripts) goes to `scripts/e2e/.out/`, which is git-ignored: it holds a live session.

| Suite | Covers |
|---|---|
| `game.mjs` | Pip's welcome walk (choices, tour stops), walking and warps through every door, A on objects, returning from a page to the same tile, wall bumps, click/tap to move (tiles, doors, objects), dock zone prompt, Start menu, Rest asks first, phone (touch, greeting with counts), reduced motion |
| `pages.mjs` | Create, read back, edit, filter (tags, type) and put away in House, Lab (sessions, homework, bring-up, Start writing), Harbour, Book; self/therapist wording and top bar; plain mode; Download everything |
| `lock.mjs` | Lock now, wrong/right phrase, recovery key → new phrase, change phrase, new recovery key, remember on this device |
| `drafts.mjs` | Encrypted drafts while typing, brought back after closing the tab, Discard, leave prompt, cleared on save, edit drafts, jottings |
| `paging.mjs` | Seeds 205 house pages and 201 sessions (removed after): "Show older" on both lists, the tag note on a partial list, the tag filter kept while loading older pages |

`reset-new.mjs` makes the account look brand new to the world (welcome walk again); `smoke.sh` runs it first.
`account.mjs create --with-plaintext` also seeds writing from before the lock, to check the one-time sealing.
`compare.mjs <a> <b>` pixel-compares two runs' screenshots (writes red-marked diff images).
