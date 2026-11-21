# Adding a place

A "place" is an app page you can reach from the Start menu and the top bar, usually with a
building in town. Four steps; the tests catch most mistakes.

1. **Register it** in `src/lib/places.ts`: id, `href`, its menu and top-bar wording (and self-guided
   wording if it differs), and `town` (the label over its building) if it has one. The Start menu,
   plain-mode home, top bar and screen-reader list pick it up from there.
2. **Build the page** under `src/app/(world)/<place>/`: `page.tsx` (Server Component) and `actions.ts`
   (Server Actions, `requireUser()` first, `revalidatePath` last). New tables follow CLAUDE.md
   (migration, RLS, `updated_at` trigger, `deleted_at`). Free-text columns are encrypted: add them to
   `SEALED_COLUMNS` in `src/lib/vault/fields.ts` and use `SealedForm` + `seal()` in the form and the
   `sealed*` helpers in the action (see docs/ENCRYPTION.md).
3. **Give it a building** (optional) in `src/components/game/maps/town.ts`: `building(...)`, its label
   with `townName("<id>")`, and if it has a room, a door in `maps/links.ts` (`TOWN_DOOR`), a scene file
   (`maps/<place>.ts`, a 12x9 room with `FRONT_DOOR`) and an entry in `SCENES` (`maps/index.ts`): its
   key becomes a `SceneId`. Put an object inside that opens the page (`b.open(x, y, "/<place>", "Prompt?")`).
4. **Tour stop** (optional): add it to `WELCOME.stops` in `src/components/game/engine/welcome.ts` with
   `name: townName("<id>")` and the tile the camera should glide to.

Then run `npm test`. Expect the map snapshot to change (it's a new world, so update it with
`npx vitest run -u` once you've looked at the town), and the world tests to confirm every new door
leads somewhere and back and every new object can be reached.
