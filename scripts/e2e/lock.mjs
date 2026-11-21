// The lock: Lock now, wrong/right phrase, recovery key (sets a new phrase), change phrase,
// new recovery key, remember on this device. Leaves the account with the original phrase.
import { BASE, check, open, saveState, shot, state, summary, waitApp } from "./lib.mjs";

const LABEL = process.argv[2] ?? "run";
const results = [];
const st = state();
const PHRASE = "purple otters at dawn";
let current = st.phrase;
const TEMP = "temporary phrase for testing";
const b = await open();
const { page } = b;
const locked = () => page.getByText("Unlock your journal").first().isVisible().catch(() => false);
const until = async (fn, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn().catch(() => false)) return true; await page.waitForTimeout(250); } return false; };
const pw = (i) => page.locator('input[type="password"]').nth(i);
async function toSettings() {
  await page.goto(BASE + "/settings"); await page.waitForLoadState("networkidle");
  if (await locked()) await unlock(current);
  await page.getByRole("button", { name: /Lock now/ }).waitFor();
}
async function unlock(phrase, { remember = false } = {}) {
  await pw(0).fill(phrase);
  if (remember) await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Unlock", exact: true }).click();
  await waitApp(page);
}
async function changePhrase(from, to) {
  await page.getByRole("button", { name: /Change unlock phrase/ }).click();
  await pw(0).fill(from); await pw(1).fill(to); await pw(2).fill(to);
  await page.getByRole("button", { name: "Change phrase" }).click();
  await until(async () => !(await page.getByRole("button", { name: "Change phrase" }).isVisible()), 60000);
  await page.waitForTimeout(Number(process.env.AFTER_CHANGE ?? 3000)); // see the stale-vault note (fixed separately)
  current = to;
  saveState({ ...state(), phrase: to });
}
async function lockNow() {
  await page.getByRole("button", { name: /Lock now/ }).click();
  return until(locked);
}

try {
  await toSettings();
  if (current !== PHRASE) await changePhrase(current, PHRASE); // a previous run stopped half way
  check(results, "Lock now shows the unlock screen", await lockNow());
  await pw(0).fill("not my phrase at all");
  await page.getByRole("button", { name: "Unlock", exact: true }).click();
  check(results, "a wrong phrase is refused kindly", await until(() => page.getByText("That phrase doesn't open it").isVisible()));
  await unlock(PHRASE);
  check(results, "the right phrase opens it", await until(async () => !(await locked()) && (await page.getByRole("button", { name: /Lock now/ }).isVisible())));

  // Recovery key → must choose a new phrase
  await lockNow();
  await page.getByRole("button", { name: "Forgot it? Use my recovery key" }).click();
  await page.locator("input").filter({ hasNot: page.locator('[type="password"]') }).first().waitFor();
  await page.getByLabel("Recovery key").fill(st.recovery.toLowerCase().replace(/-/g, " "));
  await page.getByRole("button", { name: "Open with recovery key" }).click();
  check(results, "recovery key (lowercase, spaces) opens and asks for a new phrase", await until(() => page.getByRole("button", { name: "Save and go in" }).isVisible(), 60000));
  await pw(0).fill(TEMP); await pw(1).fill(TEMP);
  await page.getByRole("button", { name: "Save and go in" }).click();
  await waitApp(page);
  check(results, "new phrase saved, back in", await until(() => page.getByRole("button", { name: /Lock now/ }).isVisible(), 60000));
  current = TEMP;
  saveState({ ...state(), phrase: TEMP });

  // Change phrase back from settings
  await changePhrase(TEMP, PHRASE);
  await lockNow();
  await unlock(TEMP).catch(() => {});
  const oldRefused = await page.getByText("That phrase doesn't open it").isVisible().catch(() => false);
  await unlock(PHRASE);
  check(results, "changed phrase: old refused, new opens", oldRefused && !(await locked()));

  // New recovery key
  await toSettings();
  await page.getByRole("button", { name: /New recovery key/ }).click();
  await pw(0).fill(PHRASE);
  await page.getByRole("button", { name: "Make a new recovery key" }).click();
  const keyEl = page.locator("p.font-mono");
  await keyEl.waitFor({ timeout: 60000 });
  const fresh = (await keyEl.innerText()).trim();
  await page.locator('input[maxlength="6"]').fill(fresh.replace(/-/g, "").slice(-4));
  await page.getByRole("button", { name: "Use this new key" }).click();
  await until(async () => !(await keyEl.isVisible()), 60000);
  check(results, "new recovery key made", fresh !== st.recovery && /^[0-9A-Z]{4}(-[0-9A-Z]{4}){7}$/.test(fresh), fresh.slice(0, 4) + "…");
  saveState({ ...state(), recovery: fresh });
  await lockNow();
  await page.getByRole("button", { name: "Forgot it? Use my recovery key" }).click();
  await page.getByLabel("Recovery key").fill(st.recovery);
  await page.getByRole("button", { name: "Open with recovery key" }).click();
  check(results, "the old recovery key no longer opens", await until(() => page.getByText("That recovery key doesn't open it").isVisible(), 60000));
  await page.getByRole("button", { name: "← Back to the unlock phrase" }).click();
  await unlock(PHRASE);

  // Remember on this device
  await lockNow();
  await unlock(PHRASE, { remember: true });
  await page.reload(); await page.waitForLoadState("networkidle"); await page.waitForTimeout(2500);
  check(results, "remembered device: reload opens without asking", !(await locked()) && (await page.getByRole("button", { name: /Lock now/ }).isVisible()));
  await lockNow();
  await unlock(PHRASE);
  await page.reload(); await page.waitForLoadState("networkidle"); await page.waitForTimeout(2500);
  check(results, "after Lock now the device is forgotten (reload asks)", await locked());
  await unlock(PHRASE);
  await shot(page, `${LABEL}-lock`);
} catch (e) {
  check(results, "lock run finished", false, e.message.split("\n")[0]);
  await shot(page, `${LABEL}-fail-lock`);
}
summary(results, b.errors);
await b.close();
