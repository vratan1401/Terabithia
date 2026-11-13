// My House: one cosy room. TV and sofa in the middle, bed in the corner, the
// journal on the table, a back door to the garden.
//
//   y1-2  wall face: windows, a painting, the clock, the back door (10,2)
//   y3-7  floor;  front door in the bottom wall at (6,8)

import { T } from "../tiles";
import type { SceneMap } from "../types";
import { Builder, room } from "./builder";
import { BACKYARD_DOOR, FRONT_DOOR, HOUSE_BACK_DOOR, ROOM_H, ROOM_W, TOWN_DOOR } from "./links";

function build(): SceneMap {
  const b = new Builder(ROOM_W, ROOM_H, T.floorWood);
  room(b, "beige", T.floorWood);

  // Wall face.
  b.set("detail", 2, 1, T.window).set("detail", 7, 1, T.window);
  b.set("detail", 4, 1, T.painting);
  b.set("detail", 9, 1, T.clock);
  b.lights.push({ x: 2, y: 1, radius: 2 }, { x: 7, y: 1, radius: 2 });

  // Bed corner: bed, a plant, a bookshelf against the wall.
  b.set("detail", 1, 3, T.bed.top, true).set("detail", 1, 4, T.bed.bottom, true);
  b.set("detail", 2, 3, T.plant, true);
  b.set("overhead", 3, 2, T.bookshelf.top).set("detail", 3, 3, T.bookshelf.base, true);
  b.say(1, 4, "Your bed. The blanket is exactly as rumpled as you left it.", "Pip: Rest counts as doing something.");
  b.say(3, 3, "Old favourites, a few you keep meaning to start, and one you've read four times.");

  // Living area: TV on the wall side, a rug, the sofa facing it.
  b.set("detail", 5, 3, T.tv, true);
  b.set("detail", 6, 3, T.plant2, true);
  b.say(5, 3,
    "A nature show is on. Two sea otters are holding paws so they don't drift apart while they sleep.",
    "Pip: Honestly? Relatable.");
  b.grid("detail", 4, 4, [T.rug[0], T.rug[1]]);
  b.grid("detail", 4, 6, [T.sofaOnRug], true);
  b.say(5, 6, "The sofa. It has a dent exactly your shape.");

  // Dining corner: the table with your journal.
  b.set("detail", 8, 5, T.tableJournal, true).set("detail", 9, 5, T.tableTeapot, true);
  b.set("detail", 8, 6, T.chairUp, true).set("detail", 9, 6, T.chairUp, true);
  b.open(8, 5, "/house", "Open your journal?");
  b.say(9, 5, "A teapot, still a little warm. Pip insists it refills itself. Pip is probably right.");

  // Kitchen nook and a lamp by the back door.
  b.set("detail", 10, 5, T.sinkCabinet, true).set("detail", 10, 6, T.bottleCabinet, true);
  b.tall(9, 3, { top: T.floorLamp.top, base: T.floorLamp.base });
  b.lights.push({ x: 9, y: 2, radius: 2.5 });
  b.set("detail", 1, 7, T.plant, true);
  b.set("detail", 1, 6, T.dresser, true);
  b.say(1, 6, "Your dresser. Third drawer down: the good socks.");
  b.set("detail", 10, 7, T.dishShelf, true);

  // Doors.
  b.set("detail", HOUSE_BACK_DOOR.x, HOUSE_BACK_DOOR.y, T.door);
  b.warp(HOUSE_BACK_DOOR.x, HOUSE_BACK_DOOR.y, "up", "backyard", BACKYARD_DOOR.x, BACKYARD_DOOR.y - 1, "up");
  b.set("ground", FRONT_DOOR.x, FRONT_DOOR.y, T.doormat, true);
  b.warp(FRONT_DOOR.x, FRONT_DOOR.y, "down", "town", TOWN_DOOR.house.x, TOWN_DOOR.house.y + 1, "down");

  return b.scene({ id: "house", name: "My House", spawn: { x: FRONT_DOOR.x, y: FRONT_DOOR.y - 1, facing: "up" }, indoor: true });
}

export const HOUSE: SceneMap = build();
