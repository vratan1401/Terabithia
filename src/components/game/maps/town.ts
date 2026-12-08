// Terabithia Town: the overworld. 46x36, camera scrolls.
//
//   My House (NW)            The Lab (NE)
//        \__ main road (y 16-17) through the stone plaza __/
//   Archive (SW)      Harbour (S) ── promenade ── dock into the sea (y 31+)
//                                   the lily pond sits east of the plaza

import { DIRT, STONE, T, WATER, BED_BLUE, BED_RED, BED_WHITE } from "../tiles";
import type { SceneMap } from "../types";
import { Builder, building, rng } from "./builder";
import { townName } from "@/lib/places";
import { FRONT_DOOR, TOWN_DOOR } from "./links";

const W = 46;
const H = 36;

function build(): SceneMap {
  const b = new Builder(W, H, T.grass);
  const rand = rng(20261113);

  // ---- water: the sea along the south, with a small inlet in the east --------
  const sea = (x: number, y: number) => y >= 31 || (y >= 29 && x >= 40);
  // The lily pond, a soft blob east of the plaza.
  const pond = (x: number, y: number) => {
    if (x < 33 || x > 41 || y < 19 || y > 24) return false;
    const corner = (x === 33 || x === 41) && (y === 19 || y === 24);
    const notch = x === 41 && y === 23;
    return !corner && !notch;
  };
  const isWater = (x: number, y: number) => sea(x, y) || pond(x, y);
  b.area(isWater, WATER, "ground", true, (x, y) => ((x * 7 + y * 13) % 11 === 0 ? T.waterAlt : T.water));

  // ---- paths --------------------------------------------------------------------
  const plaza = (x: number, y: number) => x >= 19 && x <= 26 && y >= 13 && y <= 20;
  const promenade = (x: number, y: number) => y === 30 && x >= 21 && x <= 39;
  const dirt = (x: number, y: number) =>
    (y >= 16 && y <= 17 && x >= 1 && x <= 44) || // main road
    (x === 8 && y >= 12 && y <= 15) || // My House
    (x === 34 && y >= 12 && y <= 15) || // Lab
    (x === 13 && y >= 18 && y <= 28) || // down toward the Archive
    (y === 28 && x >= 8 && x <= 13) ||
    (x === 8 && y === 27) || // Archive doorstep
    (x >= 22 && x <= 23 && y >= 21 && y <= 29) || // plaza → harbour
    (x === 28 && y === 21) || // nook by the pond
    (y === 21 && x >= 24 && x <= 31);
  const stone = (x: number, y: number) => plaza(x, y) || promenade(x, y);
  const any = (x: number, y: number) => dirt(x, y) || stone(x, y);
  // Shape both from the union so road meets plaza without a gap; paint each its own.
  b.paths(any, DIRT, (x, y) => dirt(x, y) && !stone(x, y));
  b.paths(any, STONE, stone);

  // ---- the dock: planks from the promenade out over the sea ----------------------
  for (let y = 30; y <= 35; y++) {
    b.set("ground", 36, y, T.dock, false);
    b.set("ground", 37, y, T.dock, false);
    if (y === 30) {
      b.set("detail", 36, y, T.empty);
      b.set("detail", 37, y, T.empty);
    }
  }
  b.set("detail", 35, 33, T.pierPost);
  b.set("detail", 38, 33, T.boat, true);
  b.zones.push({ x: 36, y: 31, w: 2, h: 5, action: { kind: "open", href: "/harbour", prompt: "Check on your anchors?" } });

  // ---- buildings ---------------------------------------------------------------------
  const house = building(b, 5, 6, {
    width: 7, kind: "gable", wall: "pink", roof: "red",
    doorAt: 3, door: T.doorArched, windows: [1, 5], window: T.window, gableWindow: T.windowWide,
  });
  const lab = building(b, 30, 6, {
    width: 9, kind: "gable", wall: "mint", roof: "teal",
    doorAt: 4, door: T.doorGrey, windows: [1, 2, 6, 7], window: T.windowWide, gableWindow: T.windowRound,
  });
  const archive = building(b, 5, 21, {
    width: 7, kind: "gable", wall: "lavender", roof: "plum",
    doorAt: 3, door: T.door, windows: [1, 5], window: T.windowArched, gableWindow: T.windowRound,
  });
  const harbour = building(b, 27, 24, {
    width: 5, kind: "gable", gableAt: 0, wall: "yellow", roof: "blue",
    doorAt: 1, door: T.door, windows: [3, 4], window: T.window,
  });
  b.labels.push(
    { x: house.x + 3, y: house.y - 1, text: townName("house") },
    { x: lab.x + 4, y: lab.y - 1, text: townName("lab") },
    { x: archive.x + 3, y: archive.y - 1, text: townName("archive") },
    { x: harbour.x + 2, y: harbour.y - 1, text: townName("harbour") },
  );
  for (const bl of [house, lab, archive, harbour]) {
    for (const w of bl.windows) b.lights.push({ x: w.x, y: w.y, radius: 1.5 });
  }

  // Doors in: arrive just inside the room's front door, facing in.
  for (const [id, bl] of [["house", house], ["lab", lab], ["archive", archive]] as const) {
    const d = TOWN_DOOR[id];
    if (bl.doorX !== d.x || bl.doorY !== d.y) throw new Error(`town: ${id} door moved; update links.ts`);
    b.warp(d.x, d.y, "up", id, FRONT_DOOR.x, FRONT_DOOR.y - 1, "up");
  }
  b.say(harbour.doorX, harbour.doorY,
    "The door is locked. A note says: \"Out on the water. Back with the tide.\"",
    "Pip: The harbour master keeps odd hours. The dock is always open, though!");

  // ---- trees: a forest rim on three sides ---------------------------------------------
  const kinds = [T.tree, T.pine, T.treeDark, T.pineDark, T.treeAutumn, T.tree, T.pine];
  const pickTree = () => kinds[Math.floor(rand() * kinds.length)];
  const blank = (x: number, y: number) =>
    b.inside(x, y) && !b.isSolid(x, y) && b.get("detail", x, y) < 0 && b.get("overhead", x, y) < 0 && !isWater(x, y);
  const plant = (x: number, y: number, t = pickTree()) => {
    if (!blank(x, y) || (y > 0 && b.get("overhead", x, y - 1) >= 0)) return false;
    b.tall(x, y, t);
    if (y > 0) b.block(x, y - 1);
    return true;
  };
  // ---- lamps along the road and the promenade (placed before trees claim the space) ----
  const lamps: [number, number][] = [
    [4, 15], [11, 15], [15, 15], [30, 15], [38, 15], [42, 15],
    [6, 18], [16, 18], [30, 18], [40, 18],
    [18, 14], [27, 14], [18, 19], [27, 19],
    [21, 23], [24, 27], [25, 29], [35, 29], [39, 29], [14, 26],
  ];
  for (const [x, y] of lamps) {
    if (!blank(x, y) || b.get("overhead", x, y - 1) >= 0) throw new Error(`town lamp blocked at ${x},${y}`);
    b.lamp(x, y, T.lamp.head, T.lamp.post);
  }

  // Top rim: two staggered rows; the crowns of row 1 cover row 0.
  for (let x = 0; x < W; x++) plant(x, 1);
  for (let x = 0; x < W; x += 2) plant(x + (rand() < 0.5 ? 0 : 1), 3);
  // Side rims.
  for (let y = 3; y <= 29; y += 2) {
    plant(0, y);
    plant(1, y + 1);
    plant(W - 1, y);
    plant(W - 2, y + 1);
  }
  // Groves and garden trees.
  const groves: [number, number][] = [
    [14, 6], [16, 7], [14, 9], [17, 10], [27, 6], [29, 8], [26, 10], [40, 6], [42, 8], [40, 11], [42, 13],
    [3, 13], [2, 19], [3, 23], [3, 27], [16, 21], [18, 24], [16, 27], [19, 28], [10, 29], [6, 30],
    [31, 14], [38, 14], [42, 17], [42, 24], [27, 21], [14, 13],
  ];
  for (const [x, y] of groves) plant(x, y);

  // ---- the plaza: planters, benches, a signpost -------------------------------------------
  b.area((x, y) => x >= 20 && x <= 21 && y >= 14 && y <= 15, BED_RED, "detail", true);
  b.area((x, y) => x >= 24 && x <= 25 && y >= 14 && y <= 15, BED_WHITE, "detail", true);
  b.area((x, y) => x >= 20 && x <= 21 && y >= 18 && y <= 19, BED_BLUE, "detail", true);
  b.area((x, y) => x >= 24 && x <= 25 && y >= 18 && y <= 19, BED_RED, "detail", true);
  b.set("detail", 22, 13, T.benchL, true).set("detail", 23, 13, T.benchR, true);
  b.set("detail", 22, 20, T.benchL, true).set("detail", 23, 20, T.benchR, true);
  b.say(22, 13, "A bench with a little brass plate: \"Rest here as long as you like.\"");
  b.say(23, 13, "A bench with a little brass plate: \"Rest here as long as you like.\"");
  b.figure(22, 15, "shaman", { kind: "open", href: "/shaman", prompt: "The Shaman opens one eye. Sit a while?" });
  b.set("detail", 19, 18, T.sign, true);
  b.say(19, 18,
    "TERABITHIA TOWN",
    "North-west: My House. North-east: The Lab.",
    "South-west: the Archive. South: the Harbour and the dock.");

  // ---- fences, gardens and little touches ------------------------------------------------
  // My House front garden.
  b.fenceH(4, 7, 13, T.fence).fenceH(9, 12, 13, T.fence);
  b.area((x, y) => x >= 5 && x <= 6 && y === 12, BED_RED, "detail", true);
  b.area((x, y) => x >= 10 && x <= 11 && y === 12, BED_RED, "detail", true);
  b.set("detail", 12, 11, T.signSmall, true);
  b.say(12, 11, "MY HOUSE. Someone has tucked a pressed flower behind the sign. Pip denies everything.");
  // The Lab: a tidy hedge and crates.
  b.set("detail", 29, 11, T.crates, true).set("detail", 39, 11, T.crate, true).set("detail", 39, 10, T.barrelCity, true);
  b.fenceH(30, 32, 13, T.fence).fenceH(36, 38, 13, T.fence);
  b.set("detail", 35, 12, T.signSmall, true);
  b.say(35, 12, "THE LAB. A small sign under it: \"Experiments in being kind to yourself.\"");
  // Archive: barrels of old paper, a quiet bench.
  b.set("detail", 4, 26, T.barrel, true).set("detail", 12, 25, T.fileBoxes, true);
  b.set("detail", 7, 28, T.signSmall, true);
  b.say(7, 28, "THE ARCHIVE. Everything you've written, kept safe and dry.");
  // Harbour: crates, barrels, nets.
  b.set("detail", 32, 29, T.crates, true).set("detail", 33, 28, T.barrelCity, true).set("detail", 26, 29, T.barrel, true);
  // The pond: lilies, a sign, a fisher's stump.
  for (const [x, y, t] of [[35, 20, T.lily], [38, 22, T.lilyPads], [40, 21, T.lily], [36, 23, T.waterRock]] as const) {
    b.set("detail", x, y, t);
  }
  b.set("detail", 32, 21, T.signSmall, true);
  b.say(32, 21, "LILY POND.", "Pip: The frogs here are excellent listeners.");
  b.set("detail", 33, 25, T.stump, true);
  // A bench by the pond for frog-watching.
  b.set("detail", 36, 26, T.benchL, true).set("detail", 37, 26, T.benchR, true);
  b.say(36, 26, "You sit for a moment. A frog sits too. Neither of you is in a hurry.");
  b.say(37, 26, "You sit for a moment. A frog sits too. Neither of you is in a hurry.");
  // A wildflower meadow north of the plaza, and a little hedge garden.
  const meadow = [T.flowerRed, T.flowerWhite, T.flowerBlue, T.flowerPurple, T.flowerWhite, T.tuft];
  for (let y = 5; y <= 9; y++) {
    for (let x = 19; x <= 25; x++) {
      const edge = (y === 5 || y === 9) && (x === 19 || x === 25);
      if (!edge && rand() < 0.75 && b.get("detail", x, y) < 0 && !b.isSolid(x, y)) {
        b.set("detail", x, y, meadow[Math.floor(rand() * meadow.length)]);
      }
    }
  }
  b.set("detail", 21, 11, T.hedge[0], true).set("detail", 22, 11, T.hedge[1], true).set("detail", 23, 11, T.hedge[2], true);
  b.set("detail", 22, 10, T.signSmall, true);
  b.say(22, 10, "WILDFLOWER MEADOW.", "Pip: Nobody planted these. They just showed up. Good for them.");
  // Sea rocks.
  for (const [x, y, t] of [[5, 33, T.waterRock], [14, 32, T.waterRock2], [29, 34, T.waterRock], [43, 31, T.waterRock2]] as const) {
    b.set("detail", x, y, t);
  }
  // Bushes along the paths.
  const bushes: [number, number, number][] = [
    [15, 19, T.bush], [12, 19, T.bushFlower], [29, 18, T.bushSmall], [31, 18, T.bush], [40, 18, T.bushOrange],
    [27, 12, T.bushBerry], [18, 12, T.bushFlower], [5, 19, T.bushSmall], [10, 19, T.bush], [36, 18, T.bushFlower],
    [14, 23, T.bushSmall], [20, 25, T.bushFlower], [25, 22, T.bush], [30, 22, T.bushSmall], [26, 27, T.bushTeal],
    [39, 27, T.bushFlower], [43, 20, T.bushSmall], [12, 22, T.bushBerry], [3, 10, T.bushFlower], [20, 9, T.bushSmall],
  ];
  for (const [x, y, t] of bushes) if (blank(x, y)) b.set("detail", x, y, t, true);
  const rocks: [number, number, number][] = [[18, 22, T.rock], [41, 26, T.rockMoss], [11, 30, T.rockGrey], [24, 8, T.stump]];
  for (const [x, y, t] of rocks) if (blank(x, y)) b.set("detail", x, y, t, true);

  // ---- scatter: tufts and wildflowers on open grass (walkable) ----------------------------
  const doorsteps = new Set([house, lab, archive, harbour].map((bl) => `${bl.doorX},${bl.doorY + 1}`));
  const decor = [T.tuft, T.tuft, T.tuft2, T.tuft, T.flowerBlue, T.flowerRed, T.flowerWhite, T.flowerPurple, T.leaf];
  for (let y = 2; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (!blank(x, y) || doorsteps.has(`${x},${y}`) || b.get("overhead", x, y) >= 0) continue;
      if (b.get("ground", x, y) === T.dock) continue;
      if (rand() < 0.16) b.set("detail", x, y, decor[Math.floor(rand() * decor.length)]);
    }
  }

  b.sealUnreachable(22, 17);
  // Darker meadow patches, mostly in open fields and under the forest edge.
  const meadows = Array.from({ length: 18 }, () => ({
    x: 1 + rand() * (W - 2),
    y: 1 + rand() * (H - 8),
    r: 2.5 + rand() * 3.5,
  }));
  return {
    ...b.scene({ id: "town", name: "Terabithia Town", spawn: { x: 22, y: 17, facing: "down" }, indoor: false }),
    meadows,
  };
}

export const TOWN: SceneMap = build();
