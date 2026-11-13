// Named tiles for the Terabithia world atlas (public/game/tiles/terabithia.png).
//
// The atlas is built by scripts/game/build_atlas.py from three CC0 packs by Kenney
// (see public/game/LICENSES.md). It is 57 tiles wide, 16x16 px, no spacing:
//   ids    0..1766  Roguelike RPG Pack      (same index as the source sheet)
//   ids 1767..2252  Roguelike Indoors       (source index + 1767)
//   ids 2253..3288  Roguelike Modern City   (source index + 2253)
//   ids 3306..      composites: tiles stacked at build time, see COMPOSITES below
// Maps use the names here, never raw numbers.

import type { TileId, Tileset } from "./types";
import RECOLOURS from "./recolours.json";

export const TILESET: Tileset = { image: "/game/tiles/terabithia.png", tileSize: 16, columns: 57 };

const IN = 1767;
const CITY = 2253;
const COMP = 3306;

/** RPG pack tile. */
const r = (i: number): TileId => i;
/** Indoors pack tile. */
const i = (n: number): TileId => IN + n;
/** Modern City pack tile. */
const c = (n: number): TileId => CITY + n;

/**
 * Tiles stacked into one at atlas build time (bottom first), for cells that need
 * more than one tile on a single layer. Refs are "r:", "i:" or "c:" + source index.
 * build_atlas.py reads this literal: keep it a plain array of string literals,
 * append only (ids are positional), and rebuild the atlas after changing it.
 */
export const COMPOSITES = [
  "r:1153 r:905", // stone pedestal with an open book
  "r:86 c:483", // low cabinet + boxy TV with an antenna
  "r:1036 i:193", // rug edge + sofa (left)
  "r:1037 i:194", // rug edge + sofa (middle)
  "r:1038 i:196", // rug edge + sofa (right)
  "i:3 r:905", // oval table (left half) + open journal
  "i:4 r:910", // oval table (right half) + teapot
  "i:326 r:683", // lab counter + yellow flask
  "i:326 r:738", // lab counter + teal flask
  "i:326 r:681", // lab counter + bottles
  "i:326 r:739", // lab counter + test tube
  "i:326 c:543", // lab counter + scope screen
  "i:326 r:852", // lab counter + green bottle
  "r:83 r:903", // desk + green notebook
  "r:84 c:543", // cabinet + terminal screen
  "r:82 r:899", // table + scroll
  "r:83 r:900", // desk + ink and quill
] as const

type CompositeSpec = (typeof COMPOSITES)[number];
const comp = (spec: CompositeSpec): TileId => COMP + COMPOSITES.indexOf(spec);

// ---------------------------------------------------------------------------
// Autotile sets

/** Sides open toward a neighbour, for 1-wide paths; plus wide-area pieces. */
export interface PathSet {
  ns: TileId; ew: TileId; sew: TileId; nsw: TileId; nse: TileId; new: TileId;
  se: TileId; sw: TileId; ne: TileId; nw: TileId; all: TileId;
  n: TileId; s: TileId; w: TileId; e: TileId; none: TileId;
  /** Area (2x2 and up). `in*` = inner corner, grass showing at that diagonal. */
  tl: TileId; t: TileId; tr: TileId; l: TileId; c: TileId; r: TileId; bl: TileId; b: TileId; br: TileId;
  inTL: TileId; inTR: TileId; inBL: TileId; inBR: TileId;
}

const pathSet = (o: number): PathSet => ({
  ns: r(408 + o), ew: r(465 + o), sew: r(404 + o), nsw: r(405 + o), nse: r(461 + o), new: r(462 + o),
  se: r(406 + o), sw: r(407 + o), ne: r(463 + o), nw: r(464 + o), all: r(691 + o),
  n: r(632 + o), s: r(633 + o), w: r(689 + o), e: r(690 + o), none: r(692 + o),
  tl: r(520 + o), t: r(521 + o), tr: r(522 + o), l: r(577 + o), c: r(578 + o), r: r(579 + o),
  bl: r(634 + o), b: r(635 + o), br: r(636 + o),
  inTL: r(576 + o), inTR: r(575 + o), inBL: r(519 + o), inBR: r(518 + o),
});

/** Dirt path overlays (transparent around the edges; draw on grass). */
export const DIRT = pathSet(0);
/** Cobblestone overlays, same layout. */
export const STONE = pathSet(342);

/** Water with grass banks. Opaque ground tiles. */
export interface EdgeSet {
  tl: TileId; t: TileId; tr: TileId; l: TileId; c: TileId; r: TileId; bl: TileId; b: TileId; br: TileId;
  /** Inner corners: the bank pokes in at that diagonal. */
  inTL: TileId; inTR: TileId; inBL: TileId; inBR: TileId;
}

export const WATER: EdgeSet = {
  tl: r(2), t: r(3), tr: r(4), l: r(59), c: r(60), r: r(61), bl: r(116), b: r(117), br: r(118),
  inTL: r(115), inTR: r(114), inBL: r(58), inBR: r(57),
};

/** Stone-rimmed flower planters (opaque, include grass). */
const bed = (o: number): EdgeSet => ({
  tl: r(344 + o), t: r(345 + o), tr: r(346 + o), l: r(401 + o), c: r(402 + o), r: r(403 + o),
  bl: r(458 + o), b: r(459 + o), br: r(460 + o),
  inTL: r(342 + o), inTR: r(343 + o), inBL: r(399 + o), inBR: r(400 + o),
});
export const BED_RED = bed(0);
export const BED_WHITE = bed(171);
export const BED_BLUE = bed(342);

// ---------------------------------------------------------------------------
// Buildings (front-facing gable houses). Families share one layout with an offset.

/** Pack colours: beige/grey/blue walls, brown/grey/tan roofs. Recoloured ones come from recolours.json. */
export type PackWall = "beige" | "grey" | "blue";
export type WallStyle = PackWall | "pink" | "mint" | "lavender" | "yellow";
export type RoofStyle = "brown" | "grey" | "tan" | "red" | "teal" | "plum" | "blue";
const WALL_OFF: Record<PackWall, number> = { beige: 0, grey: 7, blue: 14 };
const ROOF_OFF: Partial<Record<RoofStyle, number>> = { brown: 0, grey: 7, tan: 14 };

/**
 * Map a pack tile id inside the brown-roof / beige-wall family to the same spot in
 * the chosen style: an offset within the pack, or the recoloured copy in the atlas.
 */
function styled(kind: "roof" | "wall", style: string, id: number, base: number): TileId {
  const off = (kind === "roof" ? ROOF_OFF : WALL_OFF)[style as never] as number | undefined;
  if (off !== undefined) return r(id + off);
  const k = RECOLOURS.variants.findIndex((v) => v.key === `${kind}:${style}`);
  if (k < 0) throw new Error(`No ${kind} style "${style}"`);
  const rel = id - base;
  const dy = Math.floor(rel / 57);
  const dx = rel - dy * 57;
  return (RECOLOURS.base_row + 3 * k + dy) * 57 + dx;
}

export const wallTiles = (s: WallStyle) => {
  const w = (id: number) => styled("wall", s, id, 868);
  return {
    /** Upper face rows: left edge, middle, right edge. */
    l: w(872), m: w(873), r: w(874),
    /** Bottom row (with skirting). */
    bl: w(869), bm: w(868), br: w(871),
  };
};

export const roofTiles = (s: RoofStyle) => {
  const f = (id: number) => styled("roof", s, id, 1217);
  return {
    /** Gable, 3 wide: peak row, middle row, eave row (eave drawn over the wall). */
    peak: [f(1217), f(1222), f(1218)],
    mid: [f(1274), f(1279), f(1275)],
    eave: [f(1331), f(1276), f(1332)],
    /** Flat roof rows: top edge, body, front eave. Each [left, middle, right]. */
    flatTop: [f(1221), f(1222), f(1223)],
    flatMid: [f(1278), f(1279), f(1280)],
    flatEave: [f(1335), f(1336), f(1337)],
  };
};

// ---------------------------------------------------------------------------
// The named palette

export const T = {
  empty: -1 as TileId,

  // --- outdoor ground ---
  grass: r(5),
  water: r(0),
  waterAlt: r(1),
  dock: r(122), // vertical planks

  // --- outdoor decoration (detail layer, walkable unless noted) ---
  tuft: r(592),
  tuft2: r(649),
  leaf: r(655),
  flowerBlue: r(541),
  flowerRed: r(542),
  flowerPurple: r(543),
  flowerWhite: r(544),
  lily: r(652), // on water
  lilyPads: r(598), // on water
  rock: r(1137),
  rockGrey: r(1251),
  rockMoss: r(1194),
  stump: r(1136),
  waterRock: r(1422),
  waterRock2: r(1423),
  boat: r(1079), // on water
  pierPost: r(965), // on water, rope to the right
  bush: r(532),
  bushOrange: r(533),
  bushTeal: r(534),
  bushSmall: r(538),
  bushFlower: r(595),
  bushBerry: r(593),
  hedge: [r(589), r(590), r(591)] as const,

  /** Two-tile trees: crown on the overhead layer above, base on detail (solid). */
  tree: { top: r(583), base: r(640) },
  treeAutumn: { top: r(584), base: r(641) },
  treeDark: { top: r(585), base: r(642) },
  pine: { top: r(586), base: r(643) },
  pineAutumn: { top: r(587), base: r(644) },
  pineDark: { top: r(588), base: r(645) },
  /** One-tile trees. */
  treeSmall: r(526),
  treeSmallAutumn: r(527),
  treeSmallDark: r(528),
  pineSmall: r(529),
  pineSmallDark: r(531),

  fence: { l: r(1415), m: r(1416), r: r(1417), post: r(1418) },
  /** Street lamp: head on overhead, post on detail (solid). */
  lamp: { head: c(600), post: c(637) },
  torch: r(416),
  bench: c(570),
  benchL: c(572),
  benchR: c(573),
  sign: r(19),
  signLeft: r(20),
  signRight: r(21),
  signSmall: r(1119),
  barrel: r(24),
  barrelCity: c(499),
  crate: c(605),
  crateBig: c(606),
  crates: c(642),
  pedestalBook: comp("r:1153 r:905"),

  // --- doors and windows (detail, on wall tiles) ---
  door: r(90),
  doorArched: r(33),
  doorGrey: r(147),
  doubleDoor: [r(443), r(444)] as const,
  window: r(329),
  windowWide: r(331),
  windowLit: r(272),
  windowArched: r(158),
  windowRound: r(44),

  // --- interior structure (ground) ---
  floorWood: r(119),
  floorStone: r(120),
  floorCream: r(121),
  /** Green carpet, 3 rows: [top], [middle], [bottom], each [left, middle, right]. */
  rug: [
    [r(922), r(923), r(924)],
    [r(979), r(980), r(981)],
    [r(1036), r(1037), r(1038)],
  ] as const,
  doormat: r(1037),

  // --- interior furniture (detail; solid unless noted) ---
  /** Single bed: pillow end on top. */
  bed: { top: r(186), bottom: r(243) },
  /** Sofa seen from behind/front, 3 wide; the rug-edge versions sit on the rug's bottom row. */
  sofa: [i(193), i(194), i(196)] as const,
  sofaOnRug: [comp("r:1036 i:193"), comp("r:1037 i:194"), comp("r:1038 i:196")] as const,
  tv: comp("r:86 c:483"),
  /** Oval table, two halves; the journal and teapot sit on it. */
  table: [i(3), i(4)] as const,
  tableJournal: comp("i:3 r:905"),
  tableTeapot: comp("i:4 r:910"),
  chairDown: i(54),
  chairUp: i(55),
  stool: i(98),
  plant: i(16),
  plant2: i(17),
  /** Floor lamp: top on overhead, base on detail. */
  floorLamp: { top: i(127), base: i(154) },
  cabinet: r(86),
  dresser: r(85),
  sinkCabinet: r(28),
  bottleCabinet: r(31),
  /** Tall bookshelf: top half on the row above (overhead or wall), base solid. */
  bookshelf: { top: r(729), base: r(843) },
  bookshelf2: { top: r(731), base: r(845) },
  bookshelf3: { top: r(733), base: r(847) },
  dishShelf: i(478),

  // wall hangings (detail, on wall-face tiles)
  painting: i(343),
  paintingSea: i(397),
  map: i(398),
  frame: i(340),
  frame2: i(341),
  frame3: i(342),
  whiteboard: [i(475), i(476), i(477)] as const,
  clock: r(482),

  // lab
  counterL: i(324),
  counter: i(326),
  counterR: i(337),
  counterJars: i(329),
  counterJars2: i(330),
  counterSink: i(332),
  counterFlask: comp("i:326 r:683"),
  counterFlaskTeal: comp("i:326 r:738"),
  counterBottles: comp("i:326 r:681"),
  counterTestTube: comp("i:326 r:739"),
  counterScope: comp("i:326 c:543"),
  counterBottleGreen: comp("i:326 r:852"),
  deskNotebook: comp("r:83 r:903"),
  deskQuill: comp("r:83 r:900"),
  deskScroll: comp("r:82 r:899"),
  terminal: comp("r:84 c:543"),
  desk: r(83),

  // archive
  fileBox: c(605),
  fileBoxes: c(642),
  fileBoxOpen: c(568),
} as const;

/** Interiors use the pack's own wall colours. */
export const interiorWalls = (s: PackWall) => {
  const o = WALL_OFF[s];
  return {
    /** Thick wall tops seen from above (the room outline). */
    tl: r(700 + o), t: r(698 + o), tr: r(701 + o), side: r(756 + o), bl: r(757 + o), br: r(758 + o),
    /** The wall face along the top of the room, two rows. */
    upper: r(873 + o), lower: r(868 + o),
  };
};
