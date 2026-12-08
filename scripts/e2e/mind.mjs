// The Shaman: /shaman loads the model, indexes the seeded sample pages, finds a paraphrase by
// meaning (no shared words with the source text — proves embedding search, not substring match),
// ranks it first (not just "some hit came back"), and locks away with the vault (no results left
// in the DOM once locked).
import { BASE, check, open, shot, summary, visit } from "./lib.mjs";

const LABEL = process.argv[2] ?? "run";
const results = [];
const b = await open();
const { page } = b;
const until = async (fn, ms = 60000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn().catch(() => false)) return true; await page.waitForTimeout(250); } return false; };
const locked = () => page.getByText("Unlock your journal").first().isVisible().catch(() => false);

try {
  await visit(page, "/shaman");
  check(results, "shaman: reaches ready", await until(() => page.getByText("ready", { exact: false }).isVisible().catch(() => page.locator('[data-mind-status="ready"]').isVisible())));

  // Verified against the real MiniLM model on the actual fixture text: this query clears
  // rank.ts's 0.25 cosine cutoff on embedding similarity alone (~0.28, vs ~0.12 for the
  // unrelated session row) and shares no 3+-letter word with either row's text, so it can't
  // pass via rank.ts's flat +0.1 keyword bonus. ("felt disconnected... social gathering" was
  // tried first but shares "felt" with the entry text, which triggers that bonus and would hide
  // a real embedding-quality regression.)
  await page.getByRole("textbox", { name: /search|ask|meaning/i }).first().fill("ignored by everybody during a gathering");
  await page.keyboard.press("Enter");
  const hits = page.locator('[data-hit]');
  check(results, "shaman: search returns at least one hit", await until(async () => (await hits.count()) >= 1));
  // Ranking check (not just "something came back"): the top hit must be the seeded party/
  // left-out entry (account.mjs --with-plaintext), not some other unrelated row.
  const firstHitText = await hits.first().innerText();
  check(results, "shaman: top hit is the party/left-out entry", /invisible and alone/i.test(firstHitText));

  await page.goto(BASE + "/settings"); await page.waitForLoadState("networkidle");
  if (await locked()) {
    // already locked somehow; nothing to do
  } else {
    await page.getByRole("button", { name: /Lock now/ }).click();
    await until(locked);
  }
  check(results, "shaman: Lock now shows the unlock screen", await locked());

  await page.goto(BASE + "/shaman"); await page.waitForLoadState("networkidle");
  check(results, "shaman: reopening while locked shows the lock screen", await locked());
  const bodyText = await page.locator("body").innerText();
  check(results, "shaman: no results in the DOM while locked", !(await page.locator('[data-hit]').count()) && !/invisible and alone/i.test(bodyText));
  await shot(page, `${LABEL}-shaman`);
} catch (e) {
  check(results, "mind run finished", false, e.message.split("\n")[0]);
  await shot(page, `${LABEL}-fail-mind`);
}
summary(results, b.errors);
await b.close();
