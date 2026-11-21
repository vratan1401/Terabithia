// Plays the world like a person would and records what it sees. Usage: node game.mjs <label>
// Writes .out/game-<label>.json (transcript) + screenshots, so two runs can be diffed.
import { readFileSync, writeFileSync } from "node:fs";
import { BASE, DIR, check, open, shot, summary, unlockIfAsked } from "./lib.mjs";

const LABEL = process.argv[2] ?? "run";
const SCENES = JSON.parse(readFileSync(DIR + "scenes.json", "utf8"));
const T = 16;
const results = [];
const log = [];
const note = (k, v) => log.push([k, v]);

function bfs(scene, from, goal) {
  const w = scene.width, prev = new Map([[from.y * w + from.x, -1]]), q = [from.y * w + from.x];
  const open = (x, y) => x >= 0 && y >= 0 && x < w && y < scene.height && !scene.solid[y * w + x];
  for (let h = 0; h < q.length; h++) {
    const at = q[h], x = at % w, y = (at - x) / w;
    if (goal(x, y)) { const path = []; for (let i = at; prev.get(i) !== -1; i = prev.get(i)) path.push({ x: i % w, y: Math.floor(i / w) }); return path.reverse(); }
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) { const nx = x + dx, ny = y + dy, ni = ny * w + nx; if (open(nx, ny) && !prev.has(ni)) { prev.set(ni, at); q.push(ni); } }
  }
  return null;
}
const KEY = { up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" };

async function run(b, { mobile }) {
  const { page } = b;
  const pos = () => page.evaluate(() => JSON.parse(sessionStorage.getItem("terabithia.world.pos") ?? "null"));
  const dialogOpen = () => page.locator('[role="dialog"]').isVisible().catch(() => false);
  const line = () => page.evaluate(() => document.querySelector('[role="dialog"] p.sr-only')?.textContent ?? null);
  const bannerText = () => page.evaluate(() => document.querySelector(".tb-banner")?.textContent ?? null);
  const waitPos = async (pred, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { const p = await pos(); if (p && pred(p)) return p; await page.waitForTimeout(40); } return pos(); };

  /** Answer dialogs until none shows for `idle` ms. answers: queue of option labels. */
  async function talk(answers = [], idle = 2500) {
    const said = [];
    let quiet = Date.now();
    while (Date.now() - quiet < idle) {
      if (!(await dialogOpen())) { await page.waitForTimeout(100); const bt = await bannerText(); if (bt && said.at(-1) !== `[banner] ${bt}`) said.push(`[banner] ${bt}`); continue; }
      quiet = Date.now();
      const l = await line();
      if (l && said.at(-1) !== l) said.push(l);
      const opts = page.locator('[role="group"][aria-label="Choose"] button');
      if (await opts.count()) {
        const labels = await opts.allInnerTexts();
        const want = answers.find((a) => labels.includes(a)) ?? labels.at(-1);
        said.push(`[options] ${labels.join(" | ")} → ${want}`);
        await opts.filter({ hasText: new RegExp(`^${want}$`) }).click();
      } else {
        await page.keyboard.press("Enter");
      }
      await page.waitForTimeout(120);
      const bt = await bannerText();
      if (bt && !said.includes(`[banner] ${bt}`)) said.push(`[banner] ${bt}`);
    }
    return said;
  }
  async function step(dir, expect) {
    await page.keyboard.down(KEY[dir]);
    const p = await waitPos(expect, 3000);
    await page.keyboard.up(KEY[dir]);
    return p;
  }
  async function walkTo(goal) {
    const p0 = await pos();
    const path = bfs(SCENES[p0.scene], p0, goal);
    if (!path) return false;
    let at = p0;
    for (const s of path) {
      const dir = s.x > at.x ? "right" : s.x < at.x ? "left" : s.y > at.y ? "down" : "up";
      at = await step(dir, (p) => p.x === s.x && p.y === s.y);
      if (at.x !== s.x || at.y !== s.y) return false;
    }
    return true;
  }
  async function face(dir) {
    // Bump-turn: pressing toward a wall/object turns without moving.
    // Held past the step gap so the turn registers (only used toward blocked tiles).
    await page.keyboard.down(KEY[dir]); await page.waitForTimeout(320); await page.keyboard.up(KEY[dir]);
    await page.waitForTimeout(250);
  }
  /** Walk next to a tile and turn to face it. */
  async function approach(tx, ty) {
    if (!(await walkTo((x, y) => Math.abs(x - tx) + Math.abs(y - ty) === 1))) return false;
    const p = await pos();
    await face(tx > p.x ? "right" : tx < p.x ? "left" : ty > p.y ? "down" : "up");
    return true;
  }
  async function goThrough(warp) {
    const s = SCENES[(await pos()).scene];
    const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[warp.dir];
    const open = !s.solid[warp.y * s.width + warp.x];
    const at = open ? warp : { x: warp.x - d[0], y: warp.y - d[1] };
    await walkTo((x, y) => x === at.x && y === at.y);
    const t0 = Date.now();
    await page.keyboard.down(KEY[warp.dir]);
    const p = await waitPos((p) => p.scene === warp.to, 6000);
    await page.keyboard.up(KEY[warp.dir]);
    await page.waitForTimeout(700);
    return { p, ms: Date.now() - t0, banner: await bannerText() };
  }
  /** Screen point of a tile's centre, from the prompt bubble (rides on the player) and the camera. */
  async function tileToScreen(tx, ty) {
    return page.evaluate(({ tx, ty, T }) => {
      const pos = JSON.parse(sessionStorage.getItem("terabithia.world.pos"));
      const bubble = document.querySelector('[class*="-translate-y-full"]');
      const world = document.querySelector("div.will-change-transform");
      const m = world.style.transform.match(/translate\((-?[\d.]+)px, (-?[\d.]+)px\)/) ?? [0, 0, 0];
      const k = window.__tbK;
      const left = parseFloat(bubble.style.left) + Number(m[1]);
      const top = parseFloat(bubble.style.top) + Number(m[2]);
      // bubble.left = player centre x; bubble.top = player top - 4 art px
      const cx = left + (tx - pos.x) * T * k;
      const cy = top + (4 + T / 2) * k + (ty - pos.y) * T * k;
      return { x: cx, y: cy };
    }, { tx, ty, T });
  }
  async function measureK() {
    const p = await pos();
    const scene = SCENES[p.scene];
    if (scene.labels?.length) {
      // A town label sits at (x+0.5)*T*k inside the camera layer.
      const k = await page.evaluate(({ l, T }) => {
        const el = [...document.querySelectorAll("div.will-change-transform > div.whitespace-nowrap")].find((d) => d.textContent === l.text);
        return parseFloat(el.style.left) / ((l.x + 0.5) * T);
      }, { l: scene.labels[0], T });
      await page.evaluate((k) => (window.__tbK = k), k);
      return;
    }
    // Rooms are centred (the camera doesn't follow), so one step moves the player by T*k on screen.
    const read = () => page.evaluate(() => parseFloat(document.querySelector('[class*="-translate-y-full"]').style.left) + Number((document.querySelector("div.will-change-transform").style.transform.match(/translate\((-?[\d.]+)px/) ?? [0, 0])[1]));
    const before = await read();
    for (const [dir, dx] of [["right", 1], ["left", -1]]) {
      if (!scene.solid[p.y * scene.width + p.x + dx]) {
        await step(dir, (q) => q.x === p.x + dx);
        await page.waitForTimeout(400);
        await page.evaluate((k) => (window.__tbK = k), Math.abs((await read()) - before) / T);
        return;
      }
    }
  }
  async function tap(tx, ty) {
    await page.waitForTimeout(450); // let the last step and the camera finish moving
    const { x, y } = await tileToScreen(tx, ty);
    if (mobile) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
  }

  // ---- arrive ----
  await page.goto(BASE + "/");
  await unlockIfAsked(page);
  await page.locator("canvas").waitFor();
  return { page, pos, talk, walkTo, approach, tileToScreen, face, goThrough, tap, measureK, bannerText, dialogOpen, line, waitPos, step };
}

const desk = await open();
let g = await run(desk, { mobile: false });
try {
  // 1. Welcome walk (new account)
  const walk = await g.talk(["Show me around", "Girl", "A cat", "With a therapist"], 12000);
  note("welcome walk", walk);
  check(results, "welcome walk ran to the farewell", walk.some((l) => l.includes("That's the whole town")), `${walk.length} lines`);
  check(results, "tour banners in order", ["My House", "The Lab", "The Harbour", "Archive"].every((n) => walk.includes(`[banner] ${n}`)));
  const p0 = await g.pos();
  note("after walk pos", p0);
  check(results, "in town at spawn after the walk", p0.scene === "town" && p0.x === SCENES.town.spawn.x && p0.y === SCENES.town.spawn.y);
  await shot(g.page, `${LABEL}-town`);

  // 2. Walk into the house
  const toHouse = await g.goThrough(SCENES.town.warps.find((w) => w.to === "house"));
  note("town → house", { scene: toHouse.p.scene, at: [toHouse.p.x, toHouse.p.y, toHouse.p.facing], banner: toHouse.banner });
  check(results, "holding into the house door warps inside", toHouse.p.scene === "house", `banner "${toHouse.banner}", ${toHouse.ms}ms`);
  await shot(g.page, `${LABEL}-house`);

  // 3. A on the journal → page → back to the same tile
  const journal = SCENES.house.interactables.find((i) => i.action.kind === "open");
  await g.approach(journal.x, journal.y);
  const prompt = await g.page.evaluate(() => document.querySelector('[class*="-translate-y-full"]:not(.hidden)')?.textContent ?? null);
  note("journal prompt bubble", prompt);
  check(results, "A-prompt shows in front of the journal", !!prompt, JSON.stringify(prompt));
  await g.page.keyboard.press("Enter");
  const ask = await g.talk(["Yes"], 600);
  note("journal dialog", ask);
  await g.page.waitForURL(/\/house$/, { timeout: 45000 }); // first visit compiles the route in dev
  check(results, "Yes on the journal opens /house", true);
  const standing = await (async () => { const p = JSON.parse(await g.page.evaluate(() => sessionStorage.getItem("terabithia.world.pos"))); return p; })();
  await g.page.getByRole("link", { name: /Back to the world|World/ }).first().click();
  await g.page.locator("canvas").waitFor();
  await g.page.waitForTimeout(1500);
  const back = await g.pos();
  note("returned to", back);
  check(results, "Back to the world returns to the same tile", back.scene === "house" && back.x === standing.x && back.y === standing.y, JSON.stringify(back));

  // 4. Backyard and back
  const toYard = await g.goThrough(SCENES.house.warps.find((w) => w.to === "backyard"));
  check(results, "house → backyard", toYard.p.scene === "backyard", `banner "${toYard.banner}"`);
  note("house → backyard", { at: [toYard.p.x, toYard.p.y, toYard.p.facing], banner: toYard.banner });
  await shot(g.page, `${LABEL}-backyard`);
  const fromYard = await g.goThrough(SCENES.backyard.warps[0]);
  check(results, "backyard → house", fromYard.p.scene === "house");
  const toTown = await g.goThrough(SCENES.house.warps.find((w) => w.to === "town"));
  check(results, "house → town", toTown.p.scene === "town");
  note("house → town", { at: [toTown.p.x, toTown.p.y, toTown.p.facing], banner: toTown.banner });

  // 5. Bump: pushing into a plain wall turns but doesn't move
  {
    const here = await g.pos();
    const sc = SCENES[here.scene];
    const D = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
    const wall = await g.walkTo((x, y) => Object.values(D).some(([dx, dy]) => sc.solid[(y + dy) * sc.width + x + dx] && !sc.warps.some((w) => w.x === x + dx && w.y === y + dy)));
    const at = await g.pos();
    const dir = Object.keys(D).find((k) => { const [dx, dy] = D[k]; return sc.solid[(at.y + dy) * sc.width + at.x + dx] && !sc.warps.some((w) => w.x === at.x + dx && w.y === at.y + dy); });
    await g.face(dir);
    await g.page.waitForTimeout(400);
    const after = await g.pos();
    check(results, "bumping a wall doesn't move or warp", wall && after.scene === at.scene && after.x === at.x && after.y === at.y, `${dir} at ${at.x},${at.y}`);
  }

  // 6. Tap to move (click): a tile, then the lab door
  await g.measureK();
  const here = await g.pos();
  const target = bfs(SCENES.town, here, (x, y) => Math.abs(x - here.x) + Math.abs(y - here.y) === 4 && !SCENES.town.solid[y * SCENES.town.width + x]).at(-1);
  await g.tap(target.x, target.y);
  const arrived = await g.waitPos((p) => p.x === target.x && p.y === target.y, 6000);
  check(results, "click a tile walks there", arrived.x === target.x && arrived.y === target.y, `${JSON.stringify(here)} → ${JSON.stringify(target)}`);
  const labDoor = SCENES.town.warps.find((w) => w.to === "lab");
  note("lab door click", { from: await g.pos(), k: await g.page.evaluate(() => window.__tbK), screen: await g.tileToScreen(labDoor.x, labDoor.y) });
  await g.tap(labDoor.x, labDoor.y);
  await g.page.waitForTimeout(1500);
  note("lab door after 1.5s", await g.pos());
  await shot(g.page, `${LABEL}-labdoor`);
  const inLab = await g.waitPos((p) => p.scene === "lab", 20000);
  await g.page.waitForTimeout(700);
  check(results, "click the lab door walks in", inLab.scene === "lab", `banner "${await g.bannerText()}"`);
  await shot(g.page, `${LABEL}-lab`);

  // 7. Tap an object in the lab: walks up and asks
  await g.measureK();
  const board = SCENES.lab.interactables.find((i) => i.action.kind === "open");
  await g.tap(board.x, board.y);
  let asked = false;
  for (let i = 0; i < 60 && !asked; i++) { asked = await g.dialogOpen(); await g.page.waitForTimeout(100); }
  const boardLine = await g.line();
  note("lab object", boardLine);
  check(results, "click an object walks up and asks", asked, JSON.stringify(boardLine));
  await g.page.keyboard.press("x"); // B = No
  await g.page.waitForTimeout(300);
  check(results, "B closes the question", !(await g.dialogOpen()));

  // 8. A "say" object
  const say = SCENES.lab.interactables.find((i) => i.action.kind === "say");
  await g.tap(say.x, say.y);
  for (let i = 0; i < 60 && !(await g.dialogOpen()); i++) await g.page.waitForTimeout(100);
  const sayLines = await g.talk([], 800);
  note("lab say", sayLines);
  check(results, "a say-object talks", sayLines.length > 0, JSON.stringify(sayLines[0]));

  // 9. Archive via town, harbour dock zone prompt
  await g.goThrough(SCENES.lab.warps[0]);
  const toArchive = await g.goThrough(SCENES.town.warps.find((w) => w.to === "archive"));
  check(results, "town → archive", toArchive.p.scene === "archive", `banner "${toArchive.banner}"`);
  await shot(g.page, `${LABEL}-archive`);
  await g.goThrough(SCENES.archive.warps[0]);
  const dock = SCENES.town.zones[0];
  await g.walkTo((x, y) => x >= dock.x && x < dock.x + dock.w && y >= dock.y && y < dock.y + dock.h);
  await g.page.waitForTimeout(300);
  const dockPrompt = await g.page.evaluate(() => document.querySelector('[class*="-translate-y-full"]:not(.hidden)')?.textContent ?? null);
  note("dock prompt", dockPrompt);
  check(results, "standing on the dock shows its prompt", !!dockPrompt, JSON.stringify(dockPrompt));
  await shot(g.page, `${LABEL}-harbour`);

  // 10. Start menu
  await g.page.keyboard.press("Escape");
  await g.page.waitForTimeout(400);
  const menu = await g.page.evaluate(() => document.querySelector(".menu-pop")?.innerText ?? "");
  note("menu", menu);
  check(results, "Esc opens the Start menu", /My House/.test(menu) && /Rest/.test(menu));
  await shot(g.page, `${LABEL}-menu`);
  await g.page.getByRole("button", { name: /Rest/ }).click();
  const rest = await g.talk(["No"], 800);
  note("rest", rest);
  check(results, "Rest asks first, No stays", rest.some((l) => /log you out/.test(l)) && g.page.url().endsWith("/"));
  await g.page.keyboard.press("m");
  await g.page.waitForTimeout(300);
  await g.page.keyboard.press("m");
  await g.page.waitForTimeout(300);
  check(results, "M toggles the menu", !(await g.page.locator(".menu-pop").isVisible().catch(() => false)));
} catch (e) {
  check(results, "desktop run finished", false, e.message.split("\n")[0]);
  await shot(g.page, `${LABEL}-fail-desktop`);
}
const deskErrors = desk.errors;
await desk.close();

// ---- phone: new tab session → greeting, touch pad, tap to move ----
const phone = await open({ mobile: true });
g = await run(phone, { mobile: true });
try {
  const hello = await g.talk([], 2000);
  note("phone greeting", hello);
  check(results, "new session greets with counts", hello.some((l) => /anchors? at the harbour/.test(l)), JSON.stringify(hello));
  const pad = await g.page.getByRole("button", { name: /^(Up|Walk up|up)$/i }).count().catch(() => 0);
  const hint = await g.page.getByText("Tap to walk").isVisible().catch(() => false);
  note("phone ui", { pad, hint, menuBtn: await g.page.getByRole("button", { name: "Open menu" }).isVisible() });
  await shot(g.page, `${LABEL}-phone`);
  await g.measureK();
  const here = await g.pos();
  const target = bfs(SCENES[here.scene], here, (x, y) => Math.abs(x - here.x) + Math.abs(y - here.y) === 3).at(-1);
  const dbgK = await g.page.evaluate(() => window.__tbK);
  await g.tap(target.x, target.y);
  const arrived = await g.waitPos((p) => p.x === target.x && p.y === target.y, 6000);
  note("phone tap", { here, target, k: dbgK, arrived });
  check(results, "tap a tile walks there (touch)", arrived.x === target.x && arrived.y === target.y);
  await g.page.getByRole("button", { name: "Open menu" }).click();
  await g.page.waitForTimeout(400);
  check(results, "☰ opens the menu on touch", await g.page.locator(".menu-pop").isVisible());
} catch (e) {
  check(results, "phone run finished", false, e.message.split("\n")[0]);
  await shot(g.page, `${LABEL}-fail-phone`);
}
const phoneErrors = phone.errors;
await phone.close();

// ---- reduced motion: instant steps still walk and warp ----
const calm = await open({ reduced: true });
g = await run(calm, { mobile: false });
try {
  await g.talk([], 1500);
  const p = await g.pos();
  const s = SCENES[p.scene];
  const ok = await g.walkTo((x, y) => Math.abs(x - p.x) + Math.abs(y - p.y) === 2);
  check(results, "reduced motion: walking works", ok);
  const w = s.warps[0];
  const r = await g.goThrough(w);
  check(results, "reduced motion: warps work", r.p.scene === w.to, `${r.ms}ms`);
} catch (e) {
  check(results, "reduced run finished", false, e.message.split("\n")[0]);
}
const calmErrors = calm.errors;
await calm.close();

writeFileSync(`${DIR}game-${LABEL}.json`, JSON.stringify(log, null, 1));
summary(results, [...deskErrors, ...phoneErrors, ...calmErrors]);
