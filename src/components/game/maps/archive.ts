// The Archive: rows of shelves and file boxes, and a desk terminal that opens
// the export page. Quiet, dry, everything kept.

import { T } from "../tiles";
import type { SceneMap } from "../types";
import { Builder, room } from "./builder";
import { FRONT_DOOR, ROOM_H, ROOM_W, TOWN_DOOR } from "./links";

function build(): SceneMap {
  const b = new Builder(ROOM_W, ROOM_H, T.floorCream);
  room(b, "blue", T.floorCream);

  b.set("detail", 6, 1, T.window);
  b.lights.push({ x: 6, y: 1, radius: 2 });
  b.set("detail", 5, 1, T.map).set("detail", 7, 1, T.frame);

  // Shelves along the back wall (tops on the wall face).
  const back = [T.bookshelf, T.bookshelf2, T.bookshelf3];
  for (const x of [1, 2, 3, 8, 9, 10]) {
    const s = back[x % 3];
    b.set("overhead", x, 2, s.top).set("detail", x, 3, s.base, true);
  }
  b.say(1, 3, "Notebooks, oldest on the left. The first one has a doodle of a very determined snail.");
  b.say(10, 3, "Box after box, each one labelled with a month. Every page in here is yours.");

  // The terminal desk between them.
  b.set("detail", 5, 3, T.terminal, true).set("detail", 6, 3, T.deskScroll, true);
  b.set("detail", 7, 3, T.plant, true);
  b.open(5, 3, "/archive", "Open the archive?");
  b.say(6, 3, "A scroll titled \"Index\". It's very long. It's also very neat.");

  // A free-standing row of shelves you can walk behind (tops on the overhead layer).
  for (const x of [1, 2, 3, 8, 9, 10]) b.tall(x, 6, back[(x + 1) % 3]);
  b.say(2, 6, "Letters, filed by date. Some sealed, some not. All safe.");
  b.say(9, 6, "A shelf of little wins, written down so they don't slip away.");

  // File boxes on the floor.
  b.set("detail", 4, 6, T.fileBoxes, true).set("detail", 7, 6, T.fileBox, true);
  b.say(4, 6, "Boxes stacked just so.", "Pip: I alphabetised them. Then I un-alphabetised them. Then I re-alphabetised them.");
  b.set("detail", 1, 7, T.fileBoxOpen, true).set("detail", 10, 7, T.plant2, true);
  b.say(1, 7, "An open box of old drafts. Nothing in here is wasted.");

  b.set("ground", FRONT_DOOR.x, FRONT_DOOR.y, T.doormat, true);
  b.warp(FRONT_DOOR.x, FRONT_DOOR.y, "down", "town", TOWN_DOOR.archive.x, TOWN_DOOR.archive.y + 1, "down");

  return b.scene({ id: "archive", name: "The Archive", spawn: { x: FRONT_DOOR.x, y: FRONT_DOOR.y - 1, facing: "up" }, indoor: true });
}

export const ARCHIVE: SceneMap = build();
