// Shared bits for the end-to-end scripts (throwaway account, real Supabase project, local dev server).
// See scripts/e2e/README.md.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

export const ROOT = fileURLToPath(new URL("../..", import.meta.url)).replace(/\/$/, "");
/** Everything a run writes (account state, cookies, screenshots, transcripts). Git-ignored. */
export const DIR = fileURLToPath(new URL("./.out/", import.meta.url));
mkdirSync(DIR, { recursive: true });
export const BASE = process.env.BASE ?? "http://localhost:3123";
const CHROME =
  process.env.CHROME ??
  `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1243/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const STATE = DIR + "state.json";
const COOKIES = DIR + "cookies.json";

export function env() {
  const out = {};
  for (const line of readFileSync(ROOT + "/.env.local", "utf8").split("\n")) {
    const m = line.match(/^([A-Z_]+)=(.*)$/);
    if (m) out[m[1]] = m[2].trim().replace(/^["']|["']$/g, "").trim();
  }
  return out;
}
export function admin() {
  const require = createRequire(ROOT + "/package.json");
  const { createClient } = require("@supabase/supabase-js");
  const e = env();
  return createClient(e.NEXT_PUBLIC_SUPABASE_URL, e.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
}
export const state = () => (existsSync(STATE) ? JSON.parse(readFileSync(STATE, "utf8")) : null);
export const saveState = (s) => writeFileSync(STATE, JSON.stringify(s));

export async function open({ mobile = false, reduced = false, cookies = true, viewport } = {}) {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  const ctx = await browser.newContext({
    viewport: viewport ?? (mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 }),
    deviceScaleFactor: mobile ? 3 : 1,
    isMobile: mobile,
    hasTouch: mobile,
    reducedMotion: reduced ? "reduce" : "no-preference",
    acceptDownloads: true,
  });
  if (cookies && existsSync(COOKIES)) await ctx.addCookies(JSON.parse(readFileSync(COOKIES, "utf8")));
  const page = await ctx.newPage();
  const errors = [];
  const watch = (p) => {
    p.on("pageerror", (e) => errors.push("pageerror: " + e.message));
    p.on("console", (m) => m.type() === "error" && !/Download the React DevTools|favicon/.test(m.text()) && errors.push("console: " + m.text()));
  };
  watch(page);
  ctx.on("page", watch);
  page.setDefaultTimeout(30000);
  return { browser, ctx, page, errors, close: () => browser.close() };
}
export async function saveCookies(ctx) {
  writeFileSync(COOKIES, JSON.stringify(await ctx.cookies()));
}
export async function shot(page, name) {
  await page.screenshot({ path: `${DIR}${name}.png` });
}
/** Past the lock (gate gone) and the page settled. */
export async function waitApp(page) {
  await page.waitForFunction(() => !/Unlock your journal|Opening…|Locking your existing pages|Set up my lock|Your recovery key/.test(document.body.innerText), null, { timeout: 60000 });
  await page.waitForLoadState("networkidle");
}
export async function unlockIfAsked(page, phrase = state().phrase) {
  await page.waitForLoadState("networkidle");
  if (await page.getByText("Unlock your journal").first().isVisible().catch(() => false)) {
    await page.locator('input[type="password"]').first().fill(phrase);
    await page.getByRole("button", { name: "Unlock", exact: true }).click();
    await waitApp(page);
  }
}
export async function visit(page, path) {
  await page.goto(BASE + path);
  await unlockIfAsked(page);
  await page.waitForLoadState("networkidle");
}
export function check(results, name, ok, detail = "") {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? "✅" : "❌"} ${name}${detail ? " — " + detail : ""}`);
}
export function summary(results, errors) {
  const bad = results.filter((r) => !r.ok);
  const errs = errors.filter((e) => !/Failed to load resource.*(404|401)/.test(e));
  console.log(`\n${results.length - bad.length}/${results.length} passed${errs.length ? ` · page errors: ${JSON.stringify(errs)}` : " · no page errors"}`);
  if (bad.length || errs.length) process.exitCode = 1;
}
