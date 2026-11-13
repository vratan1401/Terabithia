#!/usr/bin/env python3
"""Build public/game/tiles/terabithia.png from the CC0 Kenney sheets in scripts/game/sources/.

Layout (57 columns, 16x16 tiles, no margin):
  ids    0..1766  Roguelike RPG Pack       (source sheet 57 cols, 1px spacing)
  ids 1767..2252  Roguelike Indoors        (27 cols)
  ids 2253..3288  Roguelike Modern City    (37 cols)
  ids 3306..      composites: tiles stacked from the above, listed in
                  src/components/game/tiles.ts (COMPOSITES), in order.

The offsets must match src/components/game/tiles.ts. Run from the repo root:
  python3 -I scripts/game/build_atlas.py
Needs Pillow.
"""
import colorsys
import json
import os
import re
import sys

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.join(ROOT, "scripts", "game", "sources")
OUT = os.path.join(ROOT, "public", "game", "tiles", "terabithia.png")
TILES_TS = os.path.join(ROOT, "src", "components", "game", "tiles.ts")
RECOLOURS = os.path.join(ROOT, "src", "components", "game", "recolours.json")

COLS = 57
SHEETS = {  # key: (file, columns, rows, atlas offset)
    "r": ("roguelike-rpg.png", 57, 31, 0),
    "i": ("roguelike-indoors.png", 27, 18, 1767),
    "c": ("roguelike-modern-city.png", 37, 28, 2253),
}
COMP_BASE = 3306

images = {k: Image.open(os.path.join(SRC, f)).convert("RGBA") for k, (f, *_rest) in SHEETS.items()}


def src_tile(ref: str) -> Image.Image:
    key, idx = ref.split(":")
    _f, cols, rows, _o = SHEETS[key]
    i = int(idx)
    if not 0 <= i < cols * rows:
        sys.exit(f"bad tile ref {ref}")
    c, r = i % cols, i // cols
    return images[key].crop((c * 17, r * 17, c * 17 + 16, r * 17 + 16))


def composites() -> list[str]:
    text = open(TILES_TS, encoding="utf-8").read()
    m = re.search(r"COMPOSITES\s*=\s*\[(.*?)\]\s*as const", text, re.S)
    if not m:
        sys.exit("COMPOSITES not found in tiles.ts")
    body = re.sub(r"//[^\n]*", "", m.group(1))
    return re.findall(r'"([^"]+)"', body)


def recolour(tile: Image.Image, hue: float, sat: float, val: float) -> Image.Image:
    """Set the hue of coloured pixels, keeping their shading (greys/outlines stay put)."""
    px = tile.load()
    for y in range(tile.height):
        for x in range(tile.width):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
            if s < 0.1:
                continue
            r2, g2, b2 = colorsys.hsv_to_rgb(hue, min(1.0, s * sat), min(1.0, v * val))
            px[x, y] = (round(r2 * 255), round(g2 * 255), round(b2 * 255), a)
    return tile


def main() -> None:
    comps = composites()
    rec = json.load(open(RECOLOURS, encoding="utf-8"))
    var_rows = rec["base_row"] + 3 * len(rec["variants"])
    total = max(COMP_BASE + len(comps), var_rows * COLS)
    rows = (total + COLS - 1) // COLS
    atlas = Image.new("RGBA", (COLS * 16, rows * 16), (0, 0, 0, 0))

    def put(i: int, tile: Image.Image) -> None:
        atlas.alpha_composite(tile, ((i % COLS) * 16, (i // COLS) * 16))

    for key, (_f, cols, nrows, offset) in SHEETS.items():
        for i in range(cols * nrows):
            put(offset + i, src_tile(f"{key}:{i}"))
    for k, spec in enumerate(comps):
        tile = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
        for ref in spec.split():
            tile.alpha_composite(src_tile(ref))
        put(COMP_BASE + k, tile)
    if COMP_BASE + len(comps) > rec["base_row"] * COLS:
        sys.exit("composites overlap the recolour rows; raise base_row in recolours.json")
    for k, v in enumerate(rec["variants"]):
        for dy in range(v["h"]):
            for dx in range(v["w"]):
                src = v["src"] + dy * COLS + dx
                put((rec["base_row"] + 3 * k + dy) * COLS + dx, recolour(src_tile(f"r:{src}"), v["hue"], v["sat"], v["val"]))
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    atlas.save(OUT, optimize=True)
    print(f"wrote {OUT}: {atlas.width}x{atlas.height}, {len(comps)} composites")


if __name__ == "__main__":
    main()
