// The backyard: a small fenced garden behind the house, with the book on its
// stone pedestal in the middle. The house's back wall runs along the bottom.

import { BED_BLUE, BED_RED, T } from "../tiles";
import type { SceneMap } from "../types";
import { Builder, rng } from "./builder";
import { BACKYARD_DOOR, HOUSE_BACK_DOOR } from "./links";
import { wallTiles } from "../tiles";

const W = 12;
const H = 10;

function build(): SceneMap {
  const b = new Builder(W, H, T.grass);
  const rand = rng(7);

  // Trees beyond the fence (crowns on row 0), then the fence.
  const trees = [T.tree, T.pine, T.treeDark, T.tree, T.pineDark, T.treeAutumn];
  for (let x = 0; x < W; x++) {
    b.tall(x, 1, trees[x % trees.length]);
    b.block(x, 0);
  }
  b.fenceH(0, W - 1, 2, T.fence);
  b.fenceV(0, 3, 7, T.fence.post);
  b.fenceV(W - 1, 3, 7, T.fence.post);

  // The house's back wall with the door and two windows.
  const wall = wallTiles("beige");
  for (let x = 0; x < W; x++) {
    b.set("ground", x, 8, x === 0 ? wall.l : x === W - 1 ? wall.r : wall.m, true);
    b.set("ground", x, 9, x === 0 ? wall.bl : x === W - 1 ? wall.br : wall.bm, true);
  }
  b.set("detail", 3, 8, T.window).set("detail", 9, 8, T.window);
  b.lights.push({ x: 3, y: 8, radius: 1.5 }, { x: 9, y: 8, radius: 1.5 });
  b.set("detail", BACKYARD_DOOR.x, BACKYARD_DOOR.y, T.door);
  b.warp(BACKYARD_DOOR.x, BACKYARD_DOOR.y, "down", "house", HOUSE_BACK_DOOR.x, HOUSE_BACK_DOOR.y + 1, "down");

  // The pedestal and its book.
  b.set("detail", 6, 4, T.pedestalBook, true);
  b.open(6, 4, "/book", "Read the book on the pedestal?");

  // Planters along the fence, a tree, a lamp, a stump to sit on.
  b.area((x, y) => x >= 1 && x <= 3 && y === 3, BED_RED, "detail", true);
  b.area((x, y) => x >= 8 && x <= 10 && y === 3, BED_BLUE, "detail", true);
  b.tall(2, 6, T.treeAutumn);
  b.lamp(9, 6, T.lamp.head, T.lamp.post);
  b.set("detail", 10, 7, T.bushFlower, true);
  b.set("detail", 1, 7, T.bushSmall, true);
  b.set("detail", 4, 6, T.stump, true);
  b.say(4, 6, "A good sitting stump. Pip has carved a tiny P into it.");
  b.say(2, 6, "This tree turns orange early every year. It likes to get a head start on cosy.");

  // Wildflowers on the open grass.
  const decor = [T.tuft, T.flowerWhite, T.flowerBlue, T.tuft2, T.flowerPurple, T.flowerRed];
  for (let y = 3; y <= 7; y++) {
    for (let x = 1; x < W - 1; x++) {
      const nearPath = (x === 6 && y >= 5) || (Math.abs(x - 6) + Math.abs(y - 4) <= 1);
      if (b.isSolid(x, y) || b.get("detail", x, y) >= 0 || b.get("overhead", x, y) >= 0 || nearPath) continue;
      if (rand() < 0.35) b.set("detail", x, y, decor[Math.floor(rand() * decor.length)]);
    }
  }

  return b.scene({
    id: "backyard",
    name: "The Backyard",
    spawn: { x: BACKYARD_DOOR.x, y: BACKYARD_DOOR.y - 1, facing: "up" },
    indoor: false,
  });
}

export const BACKYARD: SceneMap = build();
