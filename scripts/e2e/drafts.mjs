// Drafts: kept encrypted while typing, brought back after closing the tab, discard, leave prompt,
// cleared on save, edit drafts, back-to-saved removes it, jotting (form stays on page).
import { BASE, check, open, shot, state, summary, unlockIfAsked } from "./lib.mjs";
const LABEL = process.argv[2] ?? "run";
const results = [];
const st = state();
const b = await open();
let page = b.page;
async function newTab() { page = await b.ctx.newPage(); page.setDefaultTimeout(30000); }
async function visit(path, sel = 'form:has([name="body"])') {
  await page.goto(BASE + path); await unlockIfAsked(page);
  await page.locator(`${sel} fieldset:not([disabled])`).first().waitFor({ state: "attached" });
  await page.waitForTimeout(400);
}
const form = () => page.locator('form:has([name="body"])').first();
const val = (n) => form().locator(`[name="${n}"]`).first().inputValue();
const banner = () => page.getByText("Brought back what you were writing");
const drafts = () => page.evaluate(() => Object.entries(localStorage).filter(([k]) => k.startsWith("tb-draft:")));
const until = async (fn, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn().catch(() => false)) return true; await page.waitForTimeout(250); } return false; };
const LETTER = "Dear younger me,\n\n  ZQX you were braver than you knew.\n— me ✨";
try {
  await visit("/house/new");
  await form().locator('[name="type"]').selectOption("letter");
  await form().locator('[name="title"]').fill("ZQX To little me");
  await form().locator('[name="body"]').fill(LETTER);
  await form().locator('[name="heavy"]').check();
  await page.waitForTimeout(900);
  const d = await drafts();
  check(results, "draft stored while typing", d.length === 1 && d[0][0] === `tb-draft:v1:${st.uid}:entry:new`, d[0]?.[0]?.replace(st.uid, "<uid>"));
  check(results, "draft is encrypted (no plaintext in storage)", !d.some(([, v]) => /ZQX|younger|little/.test(v)) && d.some(([, v]) => v.includes('"data":"tb1:')));
  await page.close({ runBeforeUnload: false });

  await newTab();
  await visit("/house/new");
  check(results, "closed tab → draft brought back with the note", await banner().isVisible());
  check(results, "every field restored exactly", (await val("title")) === "ZQX To little me" && (await val("type")) === "letter" && (await form().locator('[name="heavy"]').isChecked()) && (await val("body")) === LETTER);
  await shot(page, `${LABEL}-draft-restored`);
  await page.getByRole("button", { name: "Discard draft" }).click();
  check(results, "Discard empties the form and the draft", (await val("body")) === "" && !(await banner().isVisible()) && (await drafts()).length === 0);

  await form().locator('[name="body"]').fill("ZQX second try");
  await page.waitForTimeout(900);
  let asked = false;
  page.once("dialog", async (dl) => { asked = dl.type() === "beforeunload"; await dl.dismiss(); });
  await page.close({ runBeforeUnload: true });
  await new Promise((r) => setTimeout(r, 1500));
  check(results, "closing with unsaved writing asks first", asked && !page.isClosed());

  if (page.isClosed()) { await newTab(); await visit("/house/new"); }
  await form().locator('[name="title"]').fill("ZQX saved one");
  await form().evaluate((f) => f.requestSubmit());
  await page.waitForURL(/\/house\/[0-9a-f-]{36}/); await page.waitForLoadState("networkidle");
  const entryUrl = page.url().split("?")[0].replace(BASE, "");
  if (!/^\/house\/[0-9a-f-]{36}$/.test(entryUrl)) throw new Error(`saved page URL looks wrong: ${page.url()}`);
  check(results, "saving removes the draft", await until(async () => (await drafts()).length === 0));
  await visit("/house/new");
  check(results, "new-page form is clean after saving", !(await banner().isVisible()) && (await val("body")) === "");

  await visit(entryUrl);
  const before = await val("body");
  await form().locator('[name="body"]').fill(before + "\nZQX added later");
  await page.waitForTimeout(900);
  await page.close({ runBeforeUnload: false });
  await newTab();
  await visit(entryUrl);
  check(results, "edit draft comes back on an existing page", (await banner().isVisible()) && (await val("body")).includes("ZQX added later"));
  await form().locator('[name="body"]').fill(before);
  await page.waitForTimeout(900);
  check(results, "typing back to the saved text removes the draft", (await drafts()).length === 0);

  await page.goto(BASE + "/book"); await unlockIfAsked(page); await page.waitForLoadState("networkidle");
  let chap = page.locator('a[href^="/book/"]').first();
  if (!(await chap.count())) {
    const f = page.locator('form:has([name="notes"])');
    await f.locator("fieldset:not([disabled])").waitFor({ state: "attached" });
    await f.locator('[name="title"]').fill("ZQX drafts chapter");
    await f.evaluate((x) => x.requestSubmit()); await page.waitForTimeout(3000);
    await page.goto(BASE + "/book"); await unlockIfAsked(page); await page.waitForLoadState("networkidle");
    chap = page.locator('a[href^="/book/"]').first();
  }
  await chap.click(); await page.waitForURL(/\/book\/[0-9a-f-]{36}/); await page.waitForLoadState("networkidle");
  const jf = page.locator('form:has(textarea[name="body"])').first();
  await jf.locator("fieldset:not([disabled])").waitFor({ state: "attached" });
  await jf.locator('[name="body"]').fill("ZQX a jotting");
  await page.waitForTimeout(900);
  check(results, "jotting draft stored", (await drafts()).length === 1);
  await jf.evaluate((f) => f.requestSubmit());
  check(results, "jotting saved → shows, draft gone, form reset", await until(async () => (await drafts()).length === 0 && (await page.locator("main").last().innerText()).includes("ZQX a jotting") && (await page.locator('form:has(textarea[name="body"]) textarea[name="body"]').first().inputValue()) === ""));
} catch (e) {
  check(results, "drafts run finished", false, e.message.split("\n")[0]);
  if (!page.isClosed()) await shot(page, `${LABEL}-fail-drafts`);
}
summary(results, b.errors);
await b.close();
