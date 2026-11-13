import type { Sprite } from "./farmSprites";

/** Renders a text-grid sprite as crisp SVG rects (runs merged per row). */
export function PixelSprite({ sprite, scale = 2, className }: { sprite: Sprite; scale?: number; className?: string }) {
  const rects: { x: number; y: number; w: number; fill: string }[] = [];
  sprite.rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const c = row[x];
      let end = x + 1;
      while (end < row.length && row[end] === c) end++;
      if (c !== "." && sprite.palette[c]) rects.push({ x, y, w: end - x, fill: sprite.palette[c] });
      x = end;
    }
  });
  const size = 16 * scale;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      className={["pixelated", className].filter(Boolean).join(" ")}
      aria-hidden
    >
      {rects.map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width={r.w} height={1} fill={r.fill} />
      ))}
    </svg>
  );
}
