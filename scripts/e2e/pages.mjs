// Every app page: create, read back (decrypted), edit, filter, soft delete; settings; Download everything.
import { execFileSync } from "node:child_process";
import { BASE, DIR, check, open, shot, summary, visit } from "./lib.mjs";

const LABEL = process.argv[2] ?? "run";
const results = [];
const b = await open();
const { page } = b;
page.on("dialog", (d) => d.accept());
const main = () => page.evaluate(() => [...document.querySelectorAll("main")].map((m) => m.innerText).join("\n"));
const formWith = (name) => page.locator(`form:has([name="${name}"])`).first();
const ready = async (name) => { await formWith(name).locator("fieldset:not([disabled])").waitFor({ state: "attached" }); await page.waitForTimeout(150); };
const reveal = async (name) => { const el = page.locator(`[name="${name}"]`).first(); if (!(await el.isVisible())) await el.evaluate((e) => { const d = e.closest("details"); if (d) d.open = true; }); };
const fill = async (vals) => { for (const k of Object.keys(vals)) await reveal(k); for (const [k, v] of Object.entries(vals)) { const el = page.locator(`[name="${k}"]`).first(); const tag = await el.evaluate((e) => e.tagName + ":" + e.type); if (tag.startsWith("SELECT")) await el.selectOption(v); else if (tag.endsWith("checkbox")) await el.setChecked(!!v); else await el.fill(v); } };
const submit = async (name) => { await formWith(name).evaluate((f) => f.requestSubmit()); await page.waitForLoadState("networkidle"); await page.waitForTimeout(1200); };
const submitTo = async (name, re) => { await formWith(name).evaluate((f) => f.requestSubmit()); await page.waitForURL(re, { timeout: 30000 }); await page.waitForLoadState("networkidle"); };
const settle = async () => { await page.waitForLoadState("networkidle"); await page.waitForTimeout(1500); };
/** Poll a condition (dev server compiles routes on first use, so actions can take a few seconds). */
const until = async (fn, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await fn()) return true; } catch {} await page.waitForTimeout(300); } return false; };
const has = (text) => until(async () => (await main()).includes(text));
const hasNot = (text) => until(async () => !(await main()).includes(text));
const Z = "ZQ" + Date.now().toString(36);

try {
  // ---- House ----
  await visit(page, "/house/new"); await ready("body");
  await fill({ type: "journal", title: `${Z} first page`, body: `${Z} body line one\n\n  indented line`, tags: `${Z}tag, Calm` });
  await submitTo("body", /\/house\/[0-9a-f-]{36}/);
  const entryUrl = page.url().replace(BASE, "");
  check(results, "house: new page saves and opens", /^\/house\/[0-9a-f-]{36}/.test(entryUrl), entryUrl);
  await settle();
  check(results, "house: page reads back decrypted", (await page.locator('[name="title"]').inputValue()) === `${Z} first page` && (await page.locator('[name="body"]').inputValue()).includes("  indented line"));
  await ready("body");
  await page.locator('[name="body"]').fill(`${Z} body edited`);
  await submit("body"); await settle(); await page.waitForTimeout(1500);
  await visit(page, entryUrl); await ready("body");
  check(results, "house: edit saves", (await page.locator('[name="body"]').inputValue()) === `${Z} body edited`);
  await visit(page, "/house"); await settle();
  check(results, "house: list shows the page", (await has(`${Z} first page`)));
  await page.goto(BASE + `/house#tag=${Z.toLowerCase()}tag`); await settle();
  check(results, "house: tag filter keeps it", (await has(`${Z} first page`)));
  await page.goto(BASE + `/house#tag=nosuchtag`); await settle();
  check(results, "house: other tag hides it", (await hasNot(`${Z} first page`)));
  await visit(page, "/house?type=letter"); await settle();
  check(results, "house: type filter (letters) hides a journal page", (await hasNot(`${Z} first page`)));
  await shot(page, `${LABEL}-page-house`);

  // ---- Lab: session ----
  await visit(page, "/lab/sessions/new"); await ready("prep_notes");
  await fill({ date: "2026-11-20", number: "7", format: "online", prep_notes: `${Z} prep`, takeaways: `${Z} takeaway`, mood_before: "2", mood_after: "4" });
  await submitTo("prep_notes", /\/lab\/sessions\/[0-9a-f-]{36}/);
  const sessionUrl = page.url().replace(BASE, "");
  check(results, "lab: new session saves", /\/lab\/sessions\/[0-9a-f-]{36}/.test(sessionUrl), sessionUrl);
  await settle();
  check(results, "lab: session reads back", (await page.locator('[name="takeaways"]').first().inputValue()) === `${Z} takeaway`);

  // homework + start writing + bring up
  await visit(page, "/lab"); await ready("instructions");
  await fill({ title: `${Z} letter to my younger self`, instructions: `${Z} steps` });
  await submit("instructions"); await settle();
  check(results, "lab: homework added", (await has(`${Z} letter to my younger self`)));
  const start = page.getByRole("button", { name: /Start writing/ }).first();
  check(results, "lab: Start writing shows on the homework", await start.isVisible());
  await start.click();
  await page.waitForURL(/\/house\/[0-9a-f-]{36}/, { timeout: 20000 }); await settle(); await ready("body");
  check(results, "lab: Start writing opens a letter with the title", (await page.locator('[name="type"]').inputValue()) === "letter" && (await page.locator('[name="title"]').inputValue()) === `${Z} letter to my younger self`);
  await visit(page, "/lab"); await ready("text");
  await fill({ text: `${Z} bring this up` });
  await submit("text"); await settle();
  check(results, "lab: bring-up added", (await has(`${Z} bring this up`)));
  await page.locator(`li:has-text("${Z} bring this up")`).getByRole("button", { name: "Remove" }).click(); await settle();
  check(results, "lab: bring-up removed", (await hasNot(`${Z} bring this up`)));
  await page.locator(`a[href^="/lab/homework/"]:has-text("${Z} letter to my younger self")`).first().click();
  await page.waitForURL(/\/lab\/homework\//, { timeout: 20000 }).catch(() => {}); await settle();
  check(results, "lab: homework detail opens", /\/lab\/homework\//.test(page.url()));
  await page.getByRole("button", { name: /Remove (homework|practice)/ }).click(); await settle();
  check(results, "lab: homework removed", (await hasNot(`${Z} letter to my younger self`)));
  await visit(page, sessionUrl); await settle();
  await page.getByRole("button", { name: /Remove this (session|check-in)/ }).click(); await settle();
  await visit(page, "/lab"); await settle();
  check(results, "lab: session removed", (await hasNot(`${Z} takeaway`)));
  await shot(page, `${LABEL}-page-lab`);

  // ---- Harbour ----
  await visit(page, "/harbour"); await ready("why");
  await fill({ emoji: "🌊", name: `${Z} anchor`, why: `${Z} why`, cadence: "daily", source: "self" });
  await submit("why"); await settle();
  check(results, "harbour: anchor added", (await has(`${Z} anchor`)));
  await page.getByRole("button", { name: /Not today/ }).first().click(); await settle();
  check(results, "harbour: Not today logs", /Not today/.test(await main()));
  // Catch up on a missed day: tap a past square on the strip, then check in for that day.
  const squares = page.locator('a[aria-label$="Fill in this day"]');
  await squares.nth(10).click(); await page.waitForURL(/\/harbour\?day=\d{4}-\d{2}-\d{2}/); await settle();
  const pastDay = new URL(page.url()).searchParams.get("day");
  check(results, "harbour: past day opens for filling in", /Filling in/.test(await main()), pastDay);
  await page.getByRole("button", { name: /^Done$/ }).first().click(); await settle();
  check(results, "harbour: past day logs", await until(async () => /: Done\. Fill in this day$/.test((await squares.nth(10).getAttribute("aria-label")) ?? "")));
  check(results, "harbour: today's check-in untouched", /: Not today\. Fill in this day$/.test((await squares.nth(13).getAttribute("aria-label")) ?? ""));
  await page.getByRole("link", { name: "back to today" }).click(); await settle();
  check(results, "harbour: back to today", /Today\?/.test(await main()) && !/Filling in/.test(await main()));
  const href = await page.evaluate((name) => { let el = [...document.querySelectorAll("h2")].find((h) => h.textContent.includes(name)); while (el && !el.querySelector('a[href^="/harbour/"]')) el = el.parentElement; return el?.querySelector('a[href^="/harbour/"]')?.getAttribute("href"); }, `${Z} anchor`); await visit(page, href);  await settle(); await ready("why");
  check(results, "harbour: anchor detail reads back", (await page.locator('[name="why"]').inputValue()) === `${Z} why`);
  await page.getByRole("button", { name: "Remove anchor" }).click(); await settle();
  check(results, "harbour: anchor removed", (await hasNot(`${Z} anchor`)));

  // ---- Book ----
  await visit(page, "/book"); await ready("notes");
  await fill({ title: `${Z} chapter`, start_date: "2026-11-01", notes: `${Z} notes` });
  await submit("notes"); await page.waitForTimeout(2500); await settle();
  if (!/\/book\/[0-9a-f-]{36}/.test(page.url())) await page.locator(`a:has-text("${Z} chapter")`).first().click();
  await settle();
  check(results, "book: chapter begins", (await has(`${Z} chapter`)), page.url().replace(BASE, ""));
  const jf = page.locator('form:has(textarea[name="body"])').first();
  await jf.locator("fieldset:not([disabled])").waitFor({ state: "attached" });
  await jf.locator('[name="body"]').fill(`${Z} jotting`);
  await jf.evaluate((f) => f.requestSubmit()); await settle(); await page.waitForTimeout(1500);
  check(results, "book: jotting added", (await has(`${Z} jotting`)));
  await page.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
  await page.getByRole("button", { name: "Put this away" }).first().click(); await settle();
  check(results, "book: jotting put away", (await hasNot(`${Z} jotting`)));
  await page.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
  await page.getByRole("button", { name: "Put this chapter away" }).click(); await settle();
  await visit(page, "/book"); await settle();
  check(results, "book: chapter put away", (await hasNot(`${Z} chapter`)));

  // ---- Settings: self mode wording, plain mode ----
  await visit(page, "/settings"); await settle();
  await page.locator('input[name="guide_mode"][value="self"]').check({ force: true });
  await page.getByRole("button", { name: "Save play mode" }).click(); await settle();
  const navNow = () => page.locator('nav[aria-label="Places"] a').evaluateAll((as) => as.map((a) => a.getAttribute("aria-label")).filter(Boolean));
  const selfOk = await until(async () => (await navNow()).includes("Reflections"));
  check(results, "settings: self mode → top bar says Reflections", selfOk, (await navNow()).join(", ") + " · " + page.url().replace(BASE, ""));
  await visit(page, "/lab"); await settle();
  check(results, "settings: self mode wording in the Lab", /practice|check-in|Reflection/i.test(await main()));
  await visit(page, "/settings"); await settle();
  await page.locator('input[name="guide_mode"][value="therapist"]').check({ force: true });
  await page.getByRole("button", { name: "Save play mode" }).click(); await settle();
  const backOk = await until(async () => (await navNow()).includes("The Lab"));
  check(results, "settings: therapist mode → The Lab", backOk, (await navNow()).join(", "));
  await page.locator('input[name="plain_mode"]').check({ force: true });
  await page.getByRole("button", { name: "Save options" }).click(); await settle();
  await visit(page, "/"); await settle();
  check(results, "plain mode: home is the calm menu", /Plain mode is on/.test(await page.locator("body").innerText()));
  await shot(page, `${LABEL}-page-plain`);
  await visit(page, "/settings"); await settle();
  await page.locator('input[name="plain_mode"]').uncheck({ force: true });
  await page.getByRole("button", { name: "Save options" }).click(); await settle();

  // ---- Archive: Download everything ----
  await visit(page, "/archive"); await settle();
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), page.getByRole("button", { name: /Download zip/ }).click()]);
  const file = `${DIR}${LABEL}-export.zip`;
  await dl.saveAs(file);
  const listing = execFileSync("unzip", ["-l", file]).toString();
  const all = execFileSync("unzip", ["-p", file]).toString();
  check(results, "archive: zip downloads with readable writing", all.includes(`${Z} body edited`) && !all.includes(`${Z}`.replace(/./g, "") + "tb1:" + "x"), `${listing.trim().split("\n").length - 4} files`);
  check(results, "archive: no ciphertext of the entry in the readable copy", !/"title":\s*"tb1:/.test(all));
} catch (e) {
  check(results, "pages run finished", false, e.message.split("\n")[0] + " @ " + page.url());
  await shot(page, `${LABEL}-fail-pages`);
}
summary(results, b.errors);
await b.close();
