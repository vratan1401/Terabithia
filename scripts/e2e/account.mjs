// node --experimental-websocket scripts/e2e/account.mjs create|delete|login
// create: a confirmed throwaway user, signed in, lock set up (phrase + recovery key saved to .out/state.json).
// delete: removes that user (rows cascade) and the local state.
import { rmSync } from "node:fs";
import { BASE, DIR, admin, open, saveCookies, saveState, state, waitApp } from "./lib.mjs";
const cmd = process.argv[2];
const sb = admin();

async function login(email) {
  const { data, error } = await sb.auth.admin.generateLink({ type: "magiclink", email });
  if (error) throw error;
  const b = await open({ cookies: false });
  await b.page.goto(`${BASE}/auth/callback?token_hash=${data.properties.hashed_token}&type=magiclink`);
  await b.page.waitForLoadState("networkidle");
  return b;
}

if (cmd === "create") {
  if (state()) throw new Error("state.json exists: delete the old account first");
  const email = `tb-e2e-${Date.now()}@example.com`;
  const { data, error } = await sb.auth.admin.createUser({ email, email_confirm: true });
  if (error) throw error;
  const phrase = "purple otters at dawn";
  saveState({ email, uid: data.user.id, phrase });
  const b = await login(email);
  const { page } = b;
  await page.getByRole("button", { name: "Set up my lock" }).click();
  const pw = page.locator('input[type="password"]');
  await pw.nth(0).fill(phrase);
  await pw.nth(1).fill(phrase);
  await page.getByRole("button", { name: "Next", exact: true }).click();
  const keyEl = page.locator("p.font-mono");
  await keyEl.waitFor({ timeout: 60000 });
  const recovery = (await keyEl.innerText()).trim();
  await page.getByRole("checkbox").check();
  await page.locator('input[maxlength="6"]').fill(recovery.replace(/-/g, "").slice(-4));
  await page.getByRole("button", { name: "Lock it and go in" }).click();
  await page.getByText("Your recovery key").waitFor({ state: "detached", timeout: 60000 });
  await waitApp(page);
  await page.locator("canvas, main").first().waitFor();
  const { data: v } = await sb.from("vaults").select("id,sealed_at").eq("user_id", state().uid).is("deleted_at", null);
  if (!v?.length || !v[0].sealed_at) throw new Error("vault not ready: " + JSON.stringify(v));
  saveState({ ...state(), recovery });
  await saveCookies(b.ctx);
  console.log("created", email, "| url", page.url(), "| errors", b.errors);
  await b.close();
} else if (cmd === "login") {
  const b = await login(state().email);
  await saveCookies(b.ctx);
  console.log("logged in again", b.page.url());
  await b.close();
} else if (cmd === "delete") {
  const s = state();
  if (!s) throw new Error("no account");
  const { error } = await sb.auth.admin.deleteUser(s.uid);
  if (error) throw error;
  const { data } = await sb.auth.admin.listUsers({ perPage: 1000 });
  rmSync(DIR + "state.json");
  rmSync(DIR + "cookies.json", { force: true });
  console.log("deleted", s.email, "| users left:", data.users.length, "| e2e left:", data.users.filter((u) => u.email?.startsWith("tb-e2e-")).length);
}
