// The Lab: two benches of glassware, a whiteboard for things to bring up, and
// a desk with the session notebook. Lines here stay neutral (some people use the
// app without a therapist).

import { T } from "../tiles";
import type { SceneMap } from "../types";
import { Builder, room } from "./builder";
import { FRONT_DOOR, ROOM_H, ROOM_W, TOWN_DOOR } from "./links";

function build(): SceneMap {
  const b = new Builder(ROOM_W, ROOM_H, T.floorStone);
  room(b, "grey", T.floorStone);

  // Wall face: windows high up, the whiteboard low enough to reach.
  b.set("detail", 2, 1, T.window).set("detail", 9, 1, T.window);
  b.lights.push({ x: 2, y: 1, radius: 2 }, { x: 9, y: 1, radius: 2 });
  b.set("detail", 6, 1, T.clock);
  b.grid("detail", 4, 2, [T.whiteboard]);
  for (let x = 4; x <= 6; x++) b.open(x, 2, "/lab#bring-up", "Look at the whiteboard?");

  // Shelves in the corners.
  b.set("overhead", 1, 2, T.bookshelf2.top).set("detail", 1, 3, T.bookshelf2.base, true);
  b.set("overhead", 10, 2, T.bookshelf3.top).set("detail", 10, 3, T.bookshelf3.base, true);
  b.say(1, 3, "Binders labelled \"Things that helped\" and \"Things that didn't (yet)\".");
  b.say(10, 3, "Field guides: \"Common Thoughts and Their Habitats\", volumes one to four.");

  // Bench one (left): flasks, the scope, test tubes.
  b.grid("detail", 1, 5, [[T.counterL, T.counterFlask, T.counterScope, T.counterTestTube]], true);
  b.say(2, 5, "The flask goes blub... blub.", "Pip: It's thinking. Give it a minute.");
  b.say(3, 5,
    "You peer into the scope. Up close, everything has more detail than you expected.",
    "Pip: Feelings too, probably.");
  b.say(4, 5, "A rack of test tubes, each labelled in tidy handwriting: \"maybe\", \"try again\", \"progress\".");
  // Bench two (right): jars, sink, bottles.
  b.grid("detail", 7, 5, [[T.counterJars, T.counterSink, T.counterBottles, T.counterR]], true);
  b.say(7, 5, "Jars of something that glows faintly. The label just says \"patience\".");
  b.say(9, 5, "Two bottles bubble gently, slightly out of sync. Mostly for atmosphere.");
  b.set("detail", 3, 6, T.stool, true).set("detail", 8, 6, T.stool, true);

  // The desk with the session notebook.
  b.set("detail", 8, 3, T.deskNotebook, true).set("detail", 9, 3, T.deskQuill, true);
  b.open(8, 3, "/lab", "Open your session notes?");
  b.open(9, 3, "/lab", "Open your session notes?");
  b.set("detail", 3, 3, T.plant, true);

  // Bits by the door.
  b.set("detail", 1, 7, T.plant2, true).set("detail", 10, 7, T.counterBottleGreen, true);
  b.say(10, 7, "A green bottle marked \"Do not shake\". You don't shake it. Good call.");

  b.set("ground", FRONT_DOOR.x, FRONT_DOOR.y, T.doormat, true);
  b.warp(FRONT_DOOR.x, FRONT_DOOR.y, "down", "town", TOWN_DOOR.lab.x, TOWN_DOOR.lab.y + 1, "down");

  return b.scene({ id: "lab", name: "The Lab", spawn: { x: FRONT_DOOR.x, y: FRONT_DOOR.y - 1, facing: "up" }, indoor: true });
}

export const LAB: SceneMap = build();
