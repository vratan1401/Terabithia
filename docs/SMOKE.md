# Smoke checklist

Run before and after any change to the world, the forms or the lock.

## Automated

- `npm test`: unit and data tests. The map snapshot pins every scene byte for byte; the world tests check that
  doors lead somewhere and back, and that every door, object and zone can be reached. Never update the map
  snapshot (`-u`) during a refactor: a changed map is a changed world.
- `scripts/e2e/smoke.sh <label>`: real browser against the dev server with a throwaway account
  (see `scripts/e2e/README.md`). Diff `scripts/e2e/.out/game-<before>.json` against `game-<after>.json`.

## By hand (what a script can't judge)

On laptop Chrome, laptop Safari and a phone:

- **Feel:** walking is smooth with no stutter at each tile; the camera glides; holding into a door pauses,
  darkens it, then fades; the arrival banner slides in and out.
- **Pet:** follows one tile behind, sits when you stop, name label rides along.
- **Touch:** the D-pad and A button are translucent and solid while pressed; the pulse marker shows where you
  tapped; pinch and pull-to-refresh don't move the page.
- **Themes:** the night theme and the evening tint (lamps glow); plain mode home and its welcome card;
  reduced motion (no glides or slides).
- **Words:** self-guided mode wording on the Lab pages, the top bar, the Start menu and Pip's lines.
- **Screen readers:** the hidden list of places at the top of the world, focusable with Tab.
- **Lock:** setting up a new account; the recovery key download opens as a readable file.
