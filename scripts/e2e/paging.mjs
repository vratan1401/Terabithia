// "Show older" on long lists: seeds 205 house pages and 201 sessions into the test account,
// checks the links, the tag note and that the tag filter survives loading older pages, then cleans up.
import { BASE, admin, check, open, shot, state, summary, visit } from "./lib.mjs";

const LABEL = process.argv[2] ?? "run";
const results = [];
const sb = admin();
const uid = state().uid;
const MARK = "zqxpage";
const day = (n) => new Date(Date.UTC(2020, 0, 1) + n * 3_600_000).toISOString();

// Oldest page has a tag; the newest 200 don't. (Legacy plaintext values are shown as-is.)
const entries = Array.from({ length: 205 }, (_, i) => ({
  user_id: uid,
  type: "journal",
  title: `${MARK} ${String(i).padStart(3, "0")}`,
  body: "",
  tags: i === 0 ? [`${MARK}old`] : [],
  created_at: day(i),
}));
const sessions = Array.from({ length: 201 }, (_, i) => ({ user_id: uid, date: `20${String(10 + Math.floor(i / 12)).padStart(2, "0")}-${String((i % 12) + 1).padStart(2, "0")}-01`, number: i + 1 }));
const cleanup = async () => {
  await sb.from("entries").delete().eq("user_id", uid).like("title", `${MARK}%`);
  await sb.from("sessions").delete().eq("user_id", uid).gte("number", 1).lte("number", 201).lt("date", "2027-01-01");
};
await cleanup();
for (const [t, rows] of [["entries", entries], ["sessions", sessions]]) {
  const { error } = await sb.from(t).insert(rows);
  if (error) throw error;
}

const b = await open();
const { page } = b;
const count = () => page.locator(`main li a[href^="/house/"]:has-text("${MARK}")`).count();
const until = async (fn, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn().catch(() => false)) return true; await page.waitForTimeout(300); } return false; };
try {
  await visit(page, "/house");
  await until(async () => (await count()) >= 190);
  const first = await count();
  const older = page.getByRole("link", { name: "Show older pages" });
  check(results, "house shows a page of 200 and offers older ones", first <= 200 && (await older.isVisible()), `${first} seeded shown`);
  await older.click();
  check(results, "Show older loads the rest, link goes away", await until(async () => (await count()) === 205 && !(await older.isVisible())), page.url().replace(BASE, ""));

  await visit(page, `/house#tag=${MARK}old`);
  const note = page.getByText(`Showing #${MARK}old in your newest 200 pages`);
  check(results, "a tag filter on a partial list says older pages might match", await until(() => note.isVisible()));
  await page.getByRole("link", { name: "Show older pages" }).click();
  check(
    results,
    "Show older keeps the tag filter and finds the old page",
    await until(async () => page.url().includes(`#tag=${MARK}old`) && (await page.locator(`main li:has-text("${MARK} 000")`).isVisible())),
  );
  await visit(page, "/house?type=letter");
  check(results, "type filter with few results has no Show older", !(await page.getByRole("link", { name: "Show older pages" }).isVisible()));

  await visit(page, "/lab");
  const olderS = page.getByRole("link", { name: /Show older (sessions|check-ins)/ });
  check(results, "lab offers older sessions after 200", await until(() => olderS.isVisible()));
  await olderS.click();
  check(results, "older sessions load", await until(async () => !(await olderS.isVisible()) && (await page.locator('main a[href^="/lab/sessions/"]').count()) >= 201));
  await shot(page, `${LABEL}-paging`);
} catch (e) {
  check(results, "paging run finished", false, e.message.split("\n")[0]);
  await shot(page, `${LABEL}-fail-paging`);
} finally {
  await cleanup();
}
summary(results, b.errors);
await b.close();
