// node --experimental-websocket scripts/e2e/account.mjs create|delete|login
// create: a confirmed throwaway user, signed in, lock set up (phrase + recovery key saved to .out/state.json).
// delete: removes that user (rows cascade) and the local state.
import { rmSync } from "node:fs";
import { BASE, DIR, admin, open, saveCookies, saveState, state, unlockIfAsked, waitApp } from "./lib.mjs";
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
  if (process.argv.includes("--with-plaintext")) {
    // Writing from before the lock existed: the first unlock must seal it (VaultGate → SealExisting).
    const uid = data.user.id;
    const rows = [
      [
        "entries",
        {
          user_id: uid,
          type: "journal",
          title: "ZQX old title",
          body: "ZQX felt completely invisible and alone at the party last night.",
          tags: ["zqx", "old"],
        },
      ],
      ["anchors", { user_id: uid, emoji: "🌊", name: "ZQX old anchor", why: "ZQX old why", cadence: "daily", source: "self" }],
      ["sessions", { user_id: uid, date: "2026-10-01", prep_notes: "ZQX old prep", takeaways: "ZQX old takeaway" }],
    ];
    for (const [table, row] of rows) {
      const { error: e } = await sb.from(table).insert(row);
      if (e) throw e;
    }
  }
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
  if (process.argv.includes("--with-plaintext")) {
    const uid = state().uid;
    const [{ data: e }, { data: a }, { data: s2 }] = await Promise.all([
      sb.from("entries").select("title,body,tags").eq("user_id", uid),
      sb.from("anchors").select("name,why").eq("user_id", uid),
      sb.from("sessions").select("prep_notes,takeaways").eq("user_id", uid),
    ]);
    const values = [...e, ...a, ...s2].flatMap((r) => Object.values(r).flat());
    const plain = values.filter((x) => typeof x === "string" && x && !x.startsWith("tb1:"));
    console.log(plain.length === 0 ? `✅ old writing sealed (${values.length} values, all tb1:)` : `❌ still plaintext: ${plain.length}`);
    await page.goto(BASE + "/house"); await unlockIfAsked(page); await page.waitForTimeout(2000);
    console.log((await page.locator("main").innerText()).includes("ZQX old title") ? "✅ sealed writing reads back" : "❌ sealed writing not shown");
  }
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
