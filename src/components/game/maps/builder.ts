// Small helpers for authoring scenes as data: paint layers, stamp buildings,
// autotile paths/water, then freeze everything into a SceneMap.

import type { Dir, Interactable, Interaction, SceneId, SceneMap, TileId, Warp, Zone } from "../types";
import { TILESET, interiorWalls, roofTiles, wallTiles, type EdgeSet, type PathSet, type RoofStyle, type WallStyle, type PackWall } from "../tiles";

export type LayerName = "ground" | "detail" | "overhead";

/** Deterministic PRNG so decoration scatter is stable between builds. */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Builder {
  readonly ground: TileId[];
  readonly detail: TileId[];
  readonly overhead: TileId[];
  readonly solid: boolean[];
  readonly warps: Warp[] = [];
  readonly interactables: Interactable[] = [];
  readonly zones: Zone[] = [];
  readonly lights: { x: number; y: number; radius?: number }[] = [];
  readonly labels: { x: number; y: number; text: string }[] = [];
  readonly figures: { x: number; y: number; kind: "shaman" }[] = [];

  constructor(
    readonly width: number,
    readonly height: number,
    groundFill: TileId,
  ) {
    const n = width * height;
    this.ground = new Array<TileId>(n).fill(groundFill);
    this.detail = new Array<TileId>(n).fill(-1);
    this.overhead = new Array<TileId>(n).fill(-1);
    this.solid = new Array<boolean>(n).fill(false);
  }

  inside(x: number, y: number) {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  get(layer: LayerName, x: number, y: number): TileId {
    return this.inside(x, y) ? this[layer][y * this.width + x] : -1;
  }

  /** Set one cell. `solid` left undefined keeps the current collision. */
  set(layer: LayerName, x: number, y: number, tile: TileId, solid?: boolean) {
    if (!this.inside(x, y)) throw new Error(`set out of bounds: ${x},${y}`);
    this[layer][y * this.width + x] = tile;
    if (solid !== undefined) this.solid[y * this.width + x] = solid;
    return this;
  }

  fill(layer: LayerName, x: number, y: number, w: number, h: number, tile: TileId, solid?: boolean) {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) this.set(layer, xx, yy, tile, solid);
    return this;
  }

  /** Paint a small grid (rows of tiles, -1/null skipped) with its top-left at (x, y). */
  grid(layer: LayerName, x: number, y: number, rows: readonly (readonly (TileId | null)[])[], solid?: boolean) {
    rows.forEach((row, dy) =>
      row.forEach((t, dx) => {
        if (t !== null && t >= 0) this.set(layer, x + dx, y + dy, t, solid);
      }),
    );
    return this;
  }

  block(x: number, y: number, w = 1, h = 1, solid = true) {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
      if (!this.inside(xx, yy)) throw new Error(`block out of bounds: ${xx},${yy}`);
      this.solid[yy * this.width + xx] = solid;
    }
    return this;
  }

  isSolid(x: number, y: number) {
    return !this.inside(x, y) || this.solid[y * this.width + x];
  }

  /** Two-tile thing: `top` on overhead at y-1, `base` on detail at y (solid). */
  tall(x: number, y: number, t: { top: TileId; base: TileId }) {
    this.set("detail", x, y, t.base, true);
    if (y > 0) this.set("overhead", x, y - 1, t.top);
    return this;
  }

  lamp(x: number, y: number, head: TileId, post: TileId, radius?: number) {
    this.tall(x, y, { top: head, base: post });
    this.lights.push(radius ? { x, y: y - 1, radius } : { x, y: y - 1 });
    return this;
  }

  say(x: number, y: number, ...lines: string[]) {
    return this.interact(x, y, { kind: "say", lines });
  }

  open(x: number, y: number, href: string, prompt: string) {
    return this.interact(x, y, { kind: "open", href, prompt });
  }

  interact(x: number, y: number, action: Interaction) {
    this.interactables.push({ x, y, action });
    return this;
  }

  /** A standing NPC: blocks the tile and acts like any other interactable. */
  figure(x: number, y: number, kind: "shaman", action: Interaction) {
    this.block(x, y);
    this.figures.push({ x, y, kind });
    return this.interact(x, y, action);
  }

  warp(x: number, y: number, dir: Dir, to: SceneId, toX: number, toY: number, facing: Dir) {
    this.warps.push({ x, y, dir, to, toX, toY, facing });
    return this;
  }

  /**
   * Autotile a 1-wide-or-wider path from a predicate onto a layer (overlay tiles).
   * Cells that belong to any 2x2 block use the wide-area pieces. `paint` limits which
   * cells get drawn while `isPath` still shapes the edges, so two path kinds can meet
   * without a seam (e.g. a dirt road running into a cobbled plaza).
   */
  paths(
    isPath: (x: number, y: number) => boolean,
    set: PathSet,
    paint: (x: number, y: number) => boolean = () => true,
    layer: LayerName = "detail",
  ) {
    const p = (x: number, y: number) => this.inside(x, y) && isPath(x, y);
    const inBlock = (x: number, y: number) =>
      [
        [-1, -1],
        [0, -1],
        [-1, 0],
        [0, 0],
      ].some(([ox, oy]) => p(x + ox, y + oy) && p(x + ox + 1, y + oy) && p(x + ox, y + oy + 1) && p(x + ox + 1, y + oy + 1));
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        if (!p(x, y) || !paint(x, y)) continue;
        const n = p(x, y - 1), s = p(x, y + 1), w = p(x - 1, y), e = p(x + 1, y);
        let t: TileId;
        if (inBlock(x, y)) {
          if (!n && !w) t = set.tl;
          else if (!n && !e) t = set.tr;
          else if (!s && !w) t = set.bl;
          else if (!s && !e) t = set.br;
          else if (!n) t = set.t;
          else if (!s) t = set.b;
          else if (!w) t = set.l;
          else if (!e) t = set.r;
          else if (!p(x - 1, y - 1) && p(x + 1, y - 1) && p(x - 1, y + 1) && p(x + 1, y + 1)) t = set.inTL;
          else if (!p(x + 1, y - 1) && p(x - 1, y - 1) && p(x - 1, y + 1) && p(x + 1, y + 1)) t = set.inTR;
          else if (!p(x - 1, y + 1) && p(x - 1, y - 1) && p(x + 1, y - 1) && p(x + 1, y + 1)) t = set.inBL;
          else if (!p(x + 1, y + 1) && p(x - 1, y - 1) && p(x + 1, y - 1) && p(x - 1, y + 1)) t = set.inBR;
          else t = set.c;
        } else {
          const key = `${n ? "n" : ""}${s ? "s" : ""}${e ? "e" : ""}${w ? "w" : ""}`;
          const byKey: Record<string, TileId> = {
            ns: set.ns, ew: set.ew, sew: set.sew, nsw: set.nsw, nse: set.nse, new: set.new,
            se: set.se, sw: set.sw, ne: set.ne, nw: set.nw, nsew: set.all,
            n: set.n, s: set.s, e: set.e, w: set.w, "": set.none,
          };
          t = byKey[key];
        }
        this.set(layer, x, y, t);
      }
    }
    return this;
  }

  /**
   * Autotile an area (water, planters) from a predicate onto a layer.
   * Edge cells get bank pieces; `solid` marks every covered cell.
   */
  area(isIn: (x: number, y: number) => boolean, set: EdgeSet, layer: LayerName, solid: boolean, centre?: (x: number, y: number) => TileId) {
    // Off-map counts as "in" so a sea can run off the edge without a bank.
    const p = (x: number, y: number) => (this.inside(x, y) ? isIn(x, y) : true);
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        if (!isIn(x, y)) continue;
        const n = p(x, y - 1), s = p(x, y + 1), w = p(x - 1, y), e = p(x + 1, y);
        let t: TileId;
        if (!n && !w) t = set.tl;
        else if (!n && !e) t = set.tr;
        else if (!s && !w) t = set.bl;
        else if (!s && !e) t = set.br;
        else if (!n) t = set.t;
        else if (!s) t = set.b;
        else if (!w) t = set.l;
        else if (!e) t = set.r;
        else if (!p(x - 1, y - 1)) t = set.inTL;
        else if (!p(x + 1, y - 1)) t = set.inTR;
        else if (!p(x - 1, y + 1)) t = set.inBL;
        else if (!p(x + 1, y + 1)) t = set.inBR;
        else t = centre ? centre(x, y) : set.c;
        this.set(layer, x, y, t, solid ? true : undefined);
      }
    }
    return this;
  }

  /** Horizontal fence run from x0..x1 at row y (solid). */
  fenceH(x0: number, x1: number, y: number, f: { l: TileId; m: TileId; r: TileId }) {
    for (let x = x0; x <= x1; x++) this.set("detail", x, y, x === x0 ? f.l : x === x1 ? f.r : f.m, true);
    return this;
  }

  /** Vertical fence (posts) at column x from y0..y1 (solid). */
  fenceV(x: number, y0: number, y1: number, post: TileId) {
    for (let y = y0; y <= y1; y++) this.set("detail", x, y, post, true);
    return this;
  }

  /** Mark walkable cells that can't be reached from (x, y) as solid (pockets behind trees). */
  sealUnreachable(x: number, y: number) {
    const seen = new Set<number>([y * this.width + x]);
    const queue = [[x, y]];
    while (queue.length) {
      const [cx, cy] = queue.pop()!;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy, k = ny * this.width + nx;
        if (!this.isSolid(nx, ny) && !seen.has(k)) {
          seen.add(k);
          queue.push([nx, ny]);
        }
      }
    }
    this.solid.forEach((solid, k) => {
      if (!solid && !seen.has(k)) this.solid[k] = true;
    });
    return this;
  }

  /** Freeze into the engine's contract. */
  scene(meta: { id: SceneId; name: string; spawn: { x: number; y: number; facing: Dir }; indoor: boolean }): SceneMap {
    const out: SceneMap = {
      id: meta.id,
      name: meta.name,
      width: this.width,
      height: this.height,
      tileset: TILESET,
      layers: { ground: [...this.ground], detail: [...this.detail], overhead: [...this.overhead] },
      solid: [...this.solid],
      spawn: meta.spawn,
      warps: [...this.warps],
      interactables: [...this.interactables],
      zones: [...this.zones],
      lights: [...this.lights],
      indoor: meta.indoor,
    };
    if (this.labels.length) out.labels = [...this.labels];
    if (this.figures.length) out.figures = [...this.figures];
    return out;
  }
}

// ---------------------------------------------------------------------------
// Buildings

export interface BuildingSpec {
  /** Total width in tiles (>= 3). A 3-wide gable sits at `gableAt` (offset from x). */
  width: number;
  wall: WallStyle;
  roof: RoofStyle;
  /** "gable": a front gable with flat-roofed wings; "flat": one flat-roofed block. */
  kind: "gable" | "flat";
  /** Gable left column, relative to the building's x (gable only). Default: centred. */
  gableAt?: number;
  /** Door column relative to x (door sits on the bottom row). */
  doorAt: number;
  door: TileId | readonly [TileId, TileId];
  /** Window columns relative to x, on the second-to-last row. */
  windows?: number[];
  window: TileId;
  /** A window high in the gable (gable only). */
  gableWindow?: TileId;
}

export interface BuiltBuilding {
  /** Footprint (walls + roof) top-left and size. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** The door cell(s) on the bottom wall row; stand at (doorX, doorY + 1) to enter. */
  doorX: number;
  doorY: number;
  windows: { x: number; y: number }[];
}

/**
 * Stamp a building with its top-left at (x, y). Height is 6 for gables with wings
 * and flat blocks, 5 for a bare 3-wide gable. The top (peak) row of a gable is
 * walkable so the player can pass behind the roof; everything else is solid.
 */
export function building(b: Builder, x: number, y: number, s: BuildingSpec): BuiltBuilding {
  const wt = wallTiles(s.wall);
  const rt = roofTiles(s.roof);
  const w = s.width;
  const row3 = <T,>(arr: readonly T[], i: number, len: number) => (i === 0 ? arr[0] : i === len - 1 ? arr[2] : arr[1]);
  const bare = s.kind === "gable" && w === 3;
  const h = bare ? 5 : 6;
  const bottom = y + h - 1;
  const g = s.kind === "gable" ? (s.gableAt ?? Math.floor((w - 3) / 2)) : -1;

  for (let dx = 0; dx < w; dx++) {
    const X = x + dx;
    const inGable = g >= 0 && dx >= g && dx < g + 3;
    const gi = dx - g;
    // Column-wise wall edges: building outline, plus the gable's own edges.
    const edge = (dx === 0 || (inGable && gi === 0)) ? "l" : (dx === w - 1 || (inGable && gi === 2)) ? "r" : "m";
    const wallFace = edge === "l" ? wt.l : edge === "r" ? wt.r : wt.m;
    const wallBase = edge === "l" ? wt.bl : edge === "r" ? wt.br : wt.bm;

    if (s.kind === "flat") {
      b.set("overhead", X, y, row3(rt.flatTop, dx, w));
      b.set("overhead", X, y + 1, row3(rt.flatMid, dx, w));
      b.set("ground", X, y + 2, row3(rt.flatEave, dx, w));
      for (let yy = y + 3; yy < bottom; yy++) b.set("ground", X, yy, row3([wt.l, wt.m, wt.r], dx, w));
      b.set("ground", X, bottom, row3([wt.bl, wt.bm, wt.br], dx, w));
    } else if (inGable) {
      const top = y; // peak row
      b.set("overhead", X, top, rt.peak[gi]);
      b.set("overhead", X, top + 1, rt.mid[gi]);
      b.set("ground", X, top + 2, wt.m);
      b.set("overhead", X, top + 2, rt.eave[gi]);
      for (let yy = top + 3; yy < bottom; yy++) b.set("ground", X, yy, gi === 0 ? wt.l : gi === 2 ? wt.r : wt.m);
      b.set("ground", X, bottom, gi === 0 ? wt.bl : gi === 2 ? wt.br : wt.bm);
    } else {
      // Wing: flat roof two rows, then wall.
      const left = dx < g;
      const wing = left ? { i: dx, len: g } : { i: dx - g - 3, len: w - g - 3 };
      const pick = (arr: readonly TileId[]) =>
        wing.i === 0 && left ? arr[0] : wing.i === wing.len - 1 && !left ? arr[2] : arr[1];
      b.set("overhead", X, y + 2, pick(rt.flatTop));
      b.set("ground", X, y + 3, pick(rt.flatEave));
      b.set("ground", X, y + 4, wallFace);
      b.set("ground", X, bottom, wallBase);
    }
  }
  // Solid footprint below the peak row (gables) or the whole block (flat).
  const solidTop = s.kind === "gable" ? y + 1 : y;
  b.block(x, solidTop, w, bottom - solidTop + 1);
  if (s.kind === "gable") {
    // Wings' empty sky cells above the flat roof stay open; the roof rows are solid.
    for (let dx = 0; dx < w; dx++) {
      const inGable = dx >= g && dx < g + 3;
      if (!inGable) b.block(x + dx, y + 1, 1, 1, false);
    }
  }

  // Doors and windows.
  const doorX = x + s.doorAt;
  if (Array.isArray(s.door)) {
    b.set("detail", doorX, bottom, (s.door as readonly TileId[])[0]);
    b.set("detail", doorX + 1, bottom, (s.door as readonly TileId[])[1]);
  } else {
    b.set("detail", doorX, bottom, s.door as TileId);
  }
  const wins: { x: number; y: number }[] = [];
  for (const wx of s.windows ?? []) {
    b.set("detail", x + wx, bottom - 1, s.window);
    wins.push({ x: x + wx, y: bottom - 1 });
  }
  if (s.kind === "gable" && s.gableWindow !== undefined && !bare) {
    b.set("detail", x + g + 1, y + 3, s.gableWindow);
    wins.push({ x: x + g + 1, y: y + 3 });
  }
  return { x, y, w, h, doorX, doorY: bottom, windows: wins };
}

// ---------------------------------------------------------------------------
// Interiors

/**
 * A single room filling the whole scene: thick wall outline, a two-row wall face
 * along the top (rows 1-2), floor below. Walls and the face are solid; the floor
 * is rows 3..h-2 between the side walls.
 */
export function room(b: Builder, wall: PackWall, floor: TileId) {
  const w = interiorWalls(wall);
  const { width: W, height: H } = b;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let t: TileId;
      if (y === 0) t = x === 0 ? w.tl : x === W - 1 ? w.tr : w.t;
      else if (y === H - 1) t = x === 0 ? w.bl : x === W - 1 ? w.br : w.t;
      else if (x === 0 || x === W - 1) t = w.side;
      else if (y === 1) t = w.upper;
      else if (y === 2) t = w.lower;
      else t = floor;
      b.set("ground", x, y, t, t !== floor);
    }
  }
}
