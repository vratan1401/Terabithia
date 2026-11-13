# Game art licences

All world art in `public/game/` comes from free packs released under
**Creative Commons Zero (CC0 1.0, public domain)**:
<https://creativecommons.org/publicdomain/zero/1.0/>. Credit is not required, but Kenney deserves it anyway.

| Pack | Author | Source | Licence | Used for |
| --- | --- | --- | --- | --- |
| Roguelike RPG Pack | Kenney (kenney.nl), with Lynn Evers | <https://kenney.nl/assets/roguelike-rpg-pack> | CC0 | Grass, water, paths, trees, houses, fences, signs, floors, walls, bookshelves, bottles |
| Roguelike Indoors | Kenney (kenney.nl) | <https://kenney.nl/assets/roguelike-indoors> | CC0 | Furniture: tables, chairs, sofa, plants, counters, whiteboard, pictures |
| Roguelike Modern City | Kenney (kenney.nl) | <https://kenney.nl/assets/roguelike-modern-city> | CC0 | Street lamps, benches, crates, file boxes, screens |

The licence text shipped with each pack is in `public/game/licenses/`.

## Files

- `tiles/terabithia.png`: one atlas (57 tiles wide, 16x16 px, no spacing) holding all three
  sheets plus a few composites (two pack tiles stacked into one, e.g. a book on a pedestal).
  It is built by `scripts/game/build_atlas.py` from the original sheets in
  `scripts/game/sources/`; tile ids and the layout are documented in
  `src/components/game/tiles.ts`.

No assets from commercial games are used. Characters and pets are drawn in code
(`src/components/town/art.ts`) and are original.
