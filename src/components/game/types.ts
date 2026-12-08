// Shared contract between the map/art work and the game engine.
// Maps are plain data; the engine knows nothing about specific scenes.

/** Every scene's id: the keys of SCENES in maps/index.ts (add a scene there and it's a SceneId). */
export type SceneId = keyof typeof import("./maps").SCENES;
export type Dir = "up" | "down" | "left" | "right";

/** A tile reference: index into a tileset sheet (row-major), or -1 for empty. */
export type TileId = number;

export interface Tileset {
  /** Public URL, e.g. "/game/tiles/town.png" */
  image: string;
  tileSize: number; // source pixels per tile (16)
  columns: number; // tiles per row in the sheet
}

export interface Warp {
  /** Door/edge tile the player walks into. */
  x: number;
  y: number;
  /** Direction the player must hold (GBA-style: pause ~300ms, still holding → go). */
  dir: Dir;
  to: SceneId;
  toX: number;
  toY: number;
  facing: Dir;
}

export type Interaction =
  /** Open an app page (journal, lab sessions, archive...). */
  | { kind: "open"; href: string; prompt: string }
  /** Show Pip-style dialog lines (e.g. the TV, a beaker). */
  | { kind: "say"; lines: string[] };

export interface Interactable {
  /** Tile the object occupies; the player faces it and presses A (Enter/Space/Z). */
  x: number;
  y: number;
  action: Interaction;
}

/** Standing anywhere inside this rect triggers the action prompt (e.g. the harbour dock → anchors). */
export interface Zone {
  x: number;
  y: number;
  w: number;
  h: number;
  action: Interaction;
}

export interface SceneMap {
  id: SceneId;
  /** Shown in the location banner on arrival, e.g. "Terabithia Town". */
  name: string;
  width: number; // in tiles
  height: number;
  tileset: Tileset;
  /** Each layer is width*height TileIds, row-major. */
  layers: {
    ground: TileId[];
    /** Drawn above ground, below the player (furniture bases, path edges, flowers). */
    detail: TileId[];
    /** Drawn above the player (tree tops, roofs, lamp heads). */
    overhead: TileId[];
  };
  /** width*height booleans, true = blocked. */
  solid: boolean[];
  spawn: { x: number; y: number; facing: Dir };
  warps: Warp[];
  interactables: Interactable[];
  zones: Zone[];
  /** Light sources (street lamps, windows, lamps) for the evening/night glow. */
  lights: { x: number; y: number; radius?: number }[];
  /** Indoor scenes skip the day/night tint. */
  indoor: boolean;
  /**
   * Darker meadow patches (tile units: centre + radius). Painted per pixel with soft,
   * organic edges, only over plain grass pixels, so paths and decorations are untouched.
   */
  meadows?: { x: number; y: number; r: number }[];
  /** Building name labels drawn over the map (town only). */
  labels?: { x: number; y: number; text: string }[];
  /** Standing NPCs drawn as y-sorted sprites (town's Shaman, say-hello greeters...). */
  figures?: { x: number; y: number; kind: "shaman" }[];
}
