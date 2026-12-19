// Terabithia town art: original pixel sprites drawn in code.
// Pure drawing helpers (no React, no DOM lookups) shared by the town and the /settings previews.
// Every sprite is a grid of characters; each character maps to a colour ('.' is transparent).

import type { Dir } from "@/components/game/types";

export type { Dir };
export type Gender = "girl" | "boy" | null;
export type Species = "cat" | "dog";
export type Coat = { key: string; base: string; accent: string; belly: string };

/** Anything with fillStyle + fillRect (a 2D canvas context, or a test raster). */
export type Paint = { fillStyle: string | CanvasGradient | CanvasPattern; fillRect(x: number, y: number, w: number, h: number): void };

export const TILE = 16;

/** Solid GB-era palette (see PLAN.md, v0.2 iteration 1). */
export const C = {
  grass: "#58a848",
  grassDark: "#4a9640",
  grassLight: "#78c060",
  green: "#2f6b3a",
  greenMid: "#3f8a44",
  brick: "#d04848",
  brickDeep: "#a83232",
  water: "#4890d8",
  waterLight: "#78b8f0",
  foam: "#d8f0ff",
  sun: "#f8c838",
  peach: "#f09860",
  lavender: "#9878c8",
  cream: "#f8f0d8",
  paper: "#fffaf0",
  ink: "#282028",
  inkSoft: "#5a5060",
  path: "#e8c890",
  pathDark: "#d0a870",
  wood: "#b07840",
  woodDark: "#8a5a30",
  trunk: "#7a4a28",
  pink: "#f09898",
  butter: "#f8c838",
} as const;

/** Mirror the left half of a symmetric sprite into a full row. */
const sym = (rows: string[]) => rows.map((r) => r + [...r].reverse().join(""));

/** Draw a char grid at (ox, oy). `flip` mirrors horizontally. Runs of one colour become one fillRect. */
export function drawGrid(
  ctx: Paint,
  rows: string[],
  colors: Record<string, string>,
  ox: number,
  oy: number,
  flip = false,
) {
  for (let y = 0; y < rows.length; y++) {
    const row = flip ? [...rows[y]].reverse().join("") : rows[y];
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      let end = x + 1;
      while (end < row.length && row[end] === ch) end++;
      const col = colors[ch];
      if (ch !== "." && col) {
        ctx.fillStyle = col;
        ctx.fillRect(ox + x, oy + y, end - x, 1);
      }
      x = end;
    }
  }
}

// ---------------------------------------------------------------------------
// Characters (16x16). Head/body rows 0-13 per direction; legs rows 14-15 per frame.
// o outline · h/H hair · s skin · e eye · r blush · c/C top · y skirt · p trousers · l legs · b shoes

const GIRL_DOWN = sym([
  "........",
  "....oooo",
  "...ohhhh",
  "..ohhhhh",
  "..ohhhhh",
  ".ohhhsss",
  ".ohhsess",
  ".ohhsrss",
  ".ohhosss",
  ".ohocccc",
  "..oCcccc",
  "..osCccc",
  "...oyyyy",
  "..oyyyyy",
]);
const GIRL_UP = sym([
  "........",
  "....oooo",
  "...ohhhh",
  "..ohhhhh",
  "..ohhhhh",
  ".ohhhhhh",
  ".ohhhhhh",
  ".ohhhhhh",
  ".ohhhhhh",
  ".ohhhhcc",
  "..oCcccc",
  "..osCccc",
  "...oyyyy",
  "..oyyyyy",
]);
const GIRL_SIDE = [
  "................",
  ".....ooooo......",
  "....ohhhhho.....",
  "...ohhhhhhho....",
  "...ohhhhhhhho...",
  "..ohhhhhhssso...",
  "..ohhhhhsseso...",
  "..ohhhhhsrsso...",
  "..ohhhhhosso....",
  "..ohhhocccco....",
  "...ohoccCcco....",
  "....occsCco.....",
  "....oyyyyyyo....",
  "...oyyyyyyyyo...",
];
const BOY_DOWN = sym([
  "........",
  "....oooo",
  "...ohhhh",
  "..ohhhhh",
  "..ohhhhh",
  "..ohhsss",
  "..ohsess",
  "..oSssrs",
  "...oosss",
  "...occcc",
  "..oCcccc",
  "..osCccc",
  "...opppp",
  "...opppp",
]);
const BOY_UP = sym([
  "........",
  "....oooo",
  "...ohhhh",
  "..ohhhhh",
  "..ohhhhh",
  "..ohhhhh",
  "..ohhhhh",
  "..oHhhhh",
  "...ooooo",
  "...occcc",
  "..oCcccc",
  "..osCccc",
  "...opppp",
  "...opppp",
]);
const BOY_SIDE = [
  "................",
  ".....ooooo......",
  "....ohhhhho.....",
  "...ohhhhhhho....",
  "...ohhhhhhhho...",
  "...ohhhhhssso...",
  "...ohhHhsseso...",
  "...ohssssrsso...",
  "....ooossso.....",
  "....occcccco....",
  "....occCcco.....",
  "....occsCco.....",
  "....oppppppo....",
  "....oppppppo....",
];

const LEGS_FRONT = {
  stand: ["....olo..olo....", "....obo..obo...."],
  a: ["....olo..obo....", "....obo........."],
  b: ["....obo..olo....", ".........obo...."],
};
const LEGS_SIDE = {
  stand: ["......olo.......", "......obbo......"],
  a: [".....olo.olo....", "....obo...obbo.."],
  b: [".....olo.olo....", ".....obbo.obo..."],
};

const PEOPLE_COLORS: Record<"girl" | "boy" | "none", Record<string, string>> = {
  girl: {
    o: C.ink, h: "#8a4a2a", H: "#6a3418", s: "#f8d0a8", S: "#e0a880", e: C.ink, r: "#f09890",
    c: C.brick, C: C.brickDeep, y: C.brick, p: C.brick, l: "#f8d0a8", b: "#5a3a28",
  },
  boy: {
    o: C.ink, h: "#4a3020", H: "#2e1e14", s: "#f8d0a8", S: "#e0a880", e: C.ink, r: "#f0a898",
    c: C.water, C: "#2f6aa8", y: "#3a4068", p: "#3a4068", l: "#3a4068", b: C.ink,
  },
  // Before a character is chosen: a friendly traveller in sunny yellow.
  none: {
    o: C.ink, h: "#6a4a30", H: "#4a3020", s: "#f8d0a8", S: "#e0a880", e: C.ink, r: "#f0a898",
    c: C.sun, C: "#d8a020", y: C.green, p: C.green, l: C.green, b: "#5a3a28",
  },
};

/** frame: 0 = standing, 1/2 = alternating walk steps. Drawn with the sprite's top-left at (x, y). */
export function drawPerson(ctx: Paint, gender: Gender, dir: Dir, frame: 0 | 1 | 2, x: number, y: number) {
  const g = gender ?? "none";
  const colors = PEOPLE_COLORS[g];
  const boyish = g !== "girl";
  const side = dir === "left" || dir === "right";
  const body = side
    ? boyish ? BOY_SIDE : GIRL_SIDE
    : dir === "up"
      ? boyish ? BOY_UP : GIRL_UP
      : boyish ? BOY_DOWN : GIRL_DOWN;
  const legSet = side ? LEGS_SIDE : LEGS_FRONT;
  const legs = frame === 0 ? legSet.stand : frame === 1 ? legSet.a : legSet.b;
  drawGrid(ctx, [...body, ...legs], colors, x, y, dir === "left");
}

// ---------------------------------------------------------------------------
// Pets (16x16, sitting low in the tile).
// o outline · b base coat · a accent · l belly/chest · e eye · n nose

const BLANK5 = ["................", "................", "................", "................", "................"];

const CAT_SIDE_HEAD = [
  "..........o..o..",
  "..o......oboobo.",
  ".obo.....obbbbbo",
  ".obo.....obbbebo",
  "..obo....obbbbno",
];
const CAT_SIDE_BODY = [
  "...oboooobllo...",
  "....obbbbbblllo.",
  "....obbbbbbbllo.",
  "....obllllllbbo.",
];
const DOG_SIDE_HEAD = [
  "..........ooooo.",
  ".........obbbbbo",
  "..o.....oabbbebo",
  ".obo....oaabbbno",
  "..obo....oalllo.",
];
const DOG_SIDE_BODY = [
  "...obooooobllo..",
  "....obbbbbbbllo.",
  "....obbbbbbbllo.",
  "....obllllllbbo.",
];
const PET_LEGS_SIDE = {
  stand: [".....obo..obo...", ".....ooo..ooo..."],
  a: ["....obo....obo..", "....ooo....ooo.."],
  b: ["......obo.obo...", "......ooo.ooo..."],
};
const CAT_SIT_BODY = [
  "........obblllo.",
  ".......obbbbllo.",
  "......obbbbbllo.",
  "..ooo.obbbbbllo.",
  ".obbbobbbbbbllo.",
  "..oooooooooooo..",
];

const CAT_DOWN = sym([
  "........",
  "..o.....",
  "..obo...",
  "..obbooo",
  "..obebbb",
  "..obblln",
  "...obbll",
  "....obll",
  "....obll",
]);
const CAT_UP = sym([
  "........",
  "..o.....",
  "..obo...",
  "..obbooo",
  "..obbbbb",
  "..obbbbb",
  "...obbbb",
  "....obbb",
  "....obbb",
]);
const DOG_DOWN = sym([
  "........",
  "...ooooo",
  "..oabbbb",
  ".oaabebb",
  ".oaabbll",
  "..oabbln",
  "...obbll",
  "....obll",
  "....obll",
]);
const DOG_UP = sym([
  "........",
  "...ooooo",
  "..oabbbb",
  ".oaabbbb",
  ".oaabbbb",
  "..oabbbb",
  "...obbbb",
  "....obbb",
  "....obbb",
]);
const PET_LEGS_FRONT = {
  stand: ["....olloollo....", "....oooooooo...."],
  a: ["....ollooooo....", "....oooo........"],
  b: ["....oooooolo....", "........oooo...."],
};

const isDark = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) < 90;
};
const hash = (x: number, y: number) => ((x * 73856093) ^ (y * 19349663)) >>> 0;

/** Apply cheap coat patterns (tabby stripes, calico patches, tan points) to a pet grid. */
function patternize(rows: string[], coatKey: string): string[] {
  return rows.map((row, y) =>
    [...row]
      .map((ch, x) => {
        if (coatKey === "orange_tabby" && ch === "b" && x % 3 === 0) return "a";
        if (coatKey === "calico") {
          if (ch === "l") return "b";
          if (ch === "b") {
            const h = hash(x >> 2, y >> 2) % 4;
            return h === 0 ? "a" : h === 1 ? "l" : "b";
          }
        }
        if (coatKey === "black_tan" && ch === "b" && y >= 14) return "l";
        return ch;
      })
      .join(""),
  );
}

export type PetPose = "walk" | "sit";

/** frame: 0 stand, 1/2 walk steps. `sit` shows a resting pose. */
export function drawPet(
  ctx: Paint,
  species: Species,
  coat: Coat,
  dir: Dir,
  pose: PetPose,
  frame: 0 | 1 | 2,
  x: number,
  y: number,
) {
  const side = dir === "left" || dir === "right";
  const cat = species === "cat";
  let grid: string[];
  if (side) {
    const head = cat ? CAT_SIDE_HEAD : DOG_SIDE_HEAD;
    if (pose === "sit") {
      grid = [...BLANK5, ...head.map((r) => "........" + r.slice(8)), ...CAT_SIT_BODY];
    } else {
      const legs = frame === 0 ? PET_LEGS_SIDE.stand : frame === 1 ? PET_LEGS_SIDE.a : PET_LEGS_SIDE.b;
      grid = [...BLANK5, ...head, ...(cat ? CAT_SIDE_BODY : DOG_SIDE_BODY), ...legs];
    }
  } else {
    const body = dir === "up" ? (cat ? CAT_UP : DOG_UP) : cat ? CAT_DOWN : DOG_DOWN;
    const legs = pose === "sit" || frame === 0 ? PET_LEGS_FRONT.stand : frame === 1 ? PET_LEGS_FRONT.a : PET_LEGS_FRONT.b;
    grid = [...BLANK5, ...body.slice(0, 9), ...legs];
  }
  grid = patternize(grid, coat.key);
  const dark = isDark(coat.base);
  const colors: Record<string, string> = {
    o: C.ink,
    b: coat.base,
    a: coat.accent,
    l: coat.belly,
    e: dark ? (cat ? "#f8e070" : "#c8b8a8") : C.ink,
    n: cat ? "#f09890" : C.ink,
  };
  drawGrid(ctx, grid, colors, x, y, dir === "left");
}

// ---------------------------------------------------------------------------
// A sea otter, floating on its back (16x16, symmetric, viewed from above).
// o outline · f fur · e eye · n nose · s shirt (chest patch — also the letter spot)

const OTTER_FLOAT = sym([
  "........",
  "...oo...",
  "..offo..",
  ".offffo.",
  ".ofefffo",
  ".offffoo",
  "offfssoo",
  "offsssoo",
  "offsssfo",
  ".offfffo",
  ".offffo.",
  "..offo..",
]);

/** `letter` is stamped on the chest patch; keep it to one character. */
export function drawOtter(ctx: Paint & CanvasRenderingContext2D, x: number, y: number, flip: boolean, fur: string, shirt: string, letter: string) {
  const colors: Record<string, string> = { o: C.ink, f: fur, e: C.ink, n: "#2a1c14", s: shirt };
  drawGrid(ctx, OTTER_FLOAT, colors, x, y, flip);
  ctx.fillStyle = "#fff";
  ctx.font = "bold 5px monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(letter, x + 8, y + 7.5);
}

// ---------------------------------------------------------------------------
// Scenery tiles (16x16)

export const TREE = sym([
  "........",
  ".....ooo",
  "...ooddd",
  "..oddmmm",
  ".oddmmmh",
  ".odmmmhh",
  "oddmmmmh",
  "odmmmmmm",
  "odmmmmmm",
  "oddmmmmm",
  ".oddmmmm",
  "..oddddd",
  "...oooot",
  "......ot",
  "......ot",
  "....xxot",
]);
export const TREE_COLORS = { o: C.ink, d: C.green, m: C.greenMid, h: C.grass, t: C.trunk, x: "#3e8a38" };

// ---------------------------------------------------------------------------
// The Shaman: a cross-legged figure who sits still in the plaza (16x16).
// o outline · c robe · C sash · s skin · e closed eyes

const SHAMAN = sym([
  "........",
  "...oooo.",
  "..occcc.",
  "..ocsss.",
  "..ocsese",
  "..ocssss",
  "..occccc",
  ".occcccc",
  ".occCccc",
  ".occcccc",
  ".occcccc",
  "occcccc.",
  "occccc..",
]);
const SHAMAN_COLORS: Record<string, string> = { o: C.ink, c: C.lavender, C: C.butter, s: "#f8d0a8", e: C.ink };

/** Sits still, bobbing gently (unless `lift` is held flat for reduced motion). Ground shadow shrinks as `lift` grows. */
export function drawShaman(ctx: Paint, x: number, y: number, lift: number) {
  const shadowW = Math.max(6, 10 - lift * 1.5);
  ctx.fillStyle = "rgba(20,16,20,0.28)";
  ctx.fillRect(x + (16 - shadowW) / 2, y + 14, shadowW, 2);
  drawGrid(ctx, SHAMAN, SHAMAN_COLORS, x, y - Math.round(lift));
}
