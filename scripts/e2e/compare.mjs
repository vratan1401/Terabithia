// Pixel-compare two screenshot sets: node scripts/e2e/compare.mjs before after
// Prints the share of pixels that differ per screenshot and writes diff-<a>-<b>-<name>.png (red = changed).
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { DIR, open } from "./lib.mjs";

const [a, b] = process.argv.slice(2);
const names = readdirSync(DIR).filter((f) => f.startsWith(a + "-") && f.endsWith(".png")).map((f) => f.slice(a.length + 1, -4));
const { page, close } = await open({ cookies: false });
await page.setContent("<canvas id=c></canvas>");
for (const name of names) {
  let other;
  try { other = readFileSync(`${DIR}${b}-${name}.png`); } catch { continue; }
  const res = await page.evaluate(async ([x, y]) => {
    const load = (b64) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = "data:image/png;base64," + b64; });
    const [i1, i2] = await Promise.all([load(x), load(y)]);
    if (i1.width !== i2.width || i1.height !== i2.height) return { size: true };
    const c = document.getElementById("c"); c.width = i1.width; c.height = i1.height;
    const g = c.getContext("2d");
    g.drawImage(i1, 0, 0); const d1 = g.getImageData(0, 0, c.width, c.height).data;
    g.drawImage(i2, 0, 0); const img = g.getImageData(0, 0, c.width, c.height); const d2 = img.data;
    let n = 0;
    for (let k = 0; k < d1.length; k += 4) {
      const diff = Math.abs(d1[k] - d2[k]) + Math.abs(d1[k + 1] - d2[k + 1]) + Math.abs(d1[k + 2] - d2[k + 2]);
      if (diff > 24) { n++; d2[k] = 255; d2[k + 1] = 0; d2[k + 2] = 0; } else { d2[k + 3] = 60; }
    }
    g.putImageData(img, 0, 0);
    return { share: n / (d1.length / 4), png: c.toDataURL("image/png").split(",")[1] };
  }, [readFileSync(`${DIR}${a}-${name}.png`).toString("base64"), other.toString("base64")]);
  if (res.size) { console.log(`${name}: different size`); continue; }
  writeFileSync(`${DIR}diff-${a}-${b}-${name}.png`, Buffer.from(res.png, "base64"));
  console.log(`${name.padEnd(16)} ${(res.share * 100).toFixed(2)}% of pixels differ`);
}
await close();
