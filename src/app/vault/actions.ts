"use server";

// Server side of the lock. The server only ever sees salts, wrapped keys and ciphertext;
// these actions check shapes and prefixes, never content. See docs/ENCRYPTION.md.

import { revalidatePath } from "next/cache";
import { daysAgoIST, todayIST } from "@/lib/dates";
import { requireUser } from "@/lib/supabase/server";
import type { KdfParams, VaultRecord } from "@/lib/vault/crypto";
import { SEALED_TABLES, isSealed, isStorable, sealedArraysOf, sealedColumnsOf, sealedMax } from "@/lib/vault/fields";
import type { GuestSeedPayload } from "@/lib/vault/guestSeed";

const B64U = /^[A-Za-z0-9_-]+$/;
const b64u = (v: unknown, min: number, max: number): v is string =>
  typeof v === "string" && v.length >= min && v.length <= max && B64U.test(v);

function checkKdf(k: unknown): KdfParams {
  const kdf = k as KdfParams;
  if (
    !kdf ||
    kdf.alg !== "argon2id" ||
    !Number.isInteger(kdf.m) ||
    kdf.m < 19_456 ||
    kdf.m > 1_048_576 ||
    !Number.isInteger(kdf.t) ||
    kdf.t < 1 ||
    kdf.t > 10 ||
    !Number.isInteger(kdf.p) ||
    kdf.p < 1 ||
    kdf.p > 4 ||
    !b64u(kdf.salt, 16, 64)
  ) {
    throw new Error("Bad key settings");
  }
  return { alg: "argon2id", m: kdf.m, t: kdf.t, p: kdf.p, salt: kdf.salt };
}

// 32-byte key + 12 IV + 16 tag = 60 bytes = 80 base64url chars.
const WRAPPED = (v: unknown) => b64u(v, 80, 80);

function checkRecord(r: VaultRecord): VaultRecord {
  if (
    r?.version !== 1 ||
    !WRAPPED(r.wrapped_pass) ||
    !WRAPPED(r.wrapped_recovery) ||
    !b64u(r.recovery_salt, 16, 64) ||
    !isSealed(r.key_check) ||
    !isStorable(r.key_check)
  ) {
    throw new Error("Bad vault");
  }
  return {
    version: 1,
    kdf: checkKdf(r.kdf),
    wrapped_pass: r.wrapped_pass,
    recovery_salt: r.recovery_salt,
    wrapped_recovery: r.wrapped_recovery,
    key_check: r.key_check,
  };
}

/** First-time setup. Plain insert: a second live vault is refused by the unique index. */
export async function createVaultRow(record: VaultRecord): Promise<{ id: string }> {
  const { supabase } = await requireUser();
  const clean = checkRecord(record);
  const { data, error } = await supabase.from("vaults").insert(clean).select("id").single();
  if (error) throw new Error(error.code === "23505" ? "This account already has a lock" : error.message);
  revalidatePath("/", "layout");
  return { id: data.id };
}

/** New unlock phrase (same data key). The browser has already proven the new wrapping opens. */
export async function updateVaultPhrase(vaultId: string, patch: Pick<VaultRecord, "kdf" | "wrapped_pass">) {
  const { supabase } = await requireUser();
  if (!WRAPPED(patch.wrapped_pass)) throw new Error("Bad vault");
  const { error, count } = await supabase
    .from("vaults")
    .update({ kdf: checkKdf(patch.kdf), wrapped_pass: patch.wrapped_pass }, { count: "exact" })
    .eq("id", vaultId)
    .is("deleted_at", null);
  if (error) throw error;
  if (count !== 1) throw new Error("Lock not found");
  revalidatePath("/", "layout");
}

/** New recovery key (same data key). */
export async function updateVaultRecovery(
  vaultId: string,
  patch: Pick<VaultRecord, "recovery_salt" | "wrapped_recovery">,
) {
  const { supabase } = await requireUser();
  if (!WRAPPED(patch.wrapped_recovery) || !b64u(patch.recovery_salt, 16, 64)) throw new Error("Bad vault");
  const { error, count } = await supabase
    .from("vaults")
    .update({ recovery_salt: patch.recovery_salt, wrapped_recovery: patch.wrapped_recovery }, { count: "exact" })
    .eq("id", vaultId)
    .is("deleted_at", null);
  if (error) throw error;
  if (count !== 1) throw new Error("Lock not found");
  revalidatePath("/", "layout");
}

export type SealPatch = { id: string; updated_at: string; values: Record<string, string | string[] | null> };

/**
 * One-time migration: store ciphertext for rows that still hold plaintext.
 * Only registry columns, only `tb1:` values; the original updated_at is kept.
 */
export async function sealRows(table: string, rows: SealPatch[]) {
  const { supabase } = await requireUser();
  if (!(SEALED_TABLES as string[]).includes(table)) throw new Error("Unknown table");
  if (!Array.isArray(rows) || rows.length > 50) throw new Error("Bad batch");
  const cols = sealedColumnsOf(table);
  const arrays = sealedArraysOf(table);

  const patches = rows.map((row) => {
    if (typeof row.id !== "string" || typeof row.updated_at !== "string") throw new Error("Bad row");
    const was = Date.parse(row.updated_at);
    if (!Number.isFinite(was)) throw new Error("Bad row");
    // The trigger keeps updated_at only when it *changes*, so nudge it by 1 ms:
    // "last touched" stays the same to the eye instead of jumping to today.
    const patch: Record<string, unknown> = { updated_at: new Date(was + 1).toISOString() };
    for (const [col, v] of Object.entries(row.values ?? {})) {
      if (cols.includes(col)) {
        if (Array.isArray(v) || !isStorable(v)) throw new Error(`Not sealed: ${table}.${col}`);
      } else if (arrays.includes(col)) {
        if (!Array.isArray(v) || !v.every((x) => isSealed(x) && isStorable(x))) throw new Error(`Not sealed: ${table}.${col}`);
      } else {
        throw new Error(`Not a sealed column: ${table}.${col}`);
      }
      patch[col] = v;
    }
    return { row, patch };
  });

  // Only if the row hasn't changed since the browser read it: never overwrite newer writing
  // (another tab, a second run). A skipped row is still plaintext, so the next run picks it up.
  await Promise.all(
    patches.map(async ({ row, patch }) => {
      const { error } = await supabase.from(table).update(patch).eq("id", row.id).eq("updated_at", row.updated_at);
      if (error) throw error;
    }),
  );
}

/** How many stored values in this table are still plaintext (prefix check only, nothing is read for meaning). */
async function plaintextCount(supabase: Awaited<ReturnType<typeof requireUser>>["supabase"], table: string) {
  const counts = sealedColumnsOf(table).map(async (col) => {
    const { count, error } = await supabase
      .from(table)
      .select("id", { count: "exact", head: true })
      .not(col, "is", null)
      .neq(col, "")
      .not(col, "like", "tb1:%");
    if (error) throw error;
    return count ?? 0;
  });
  const arrays = sealedArraysOf(table).map(async (col) => {
    const { data, error } = await supabase.from(table).select(col).neq(col, "{}");
    if (error) throw error;
    return ((data ?? []) as unknown as Record<string, string[]>[]).filter((r) => !(r[col] ?? []).every((x) => isSealed(x)))
      .length;
  });
  return (await Promise.all([...counts, ...arrays])).reduce((a, b) => a + b, 0);
}

/** Mark the vault as fully sealed, but only if nothing plaintext is left. */
export async function finishSealing(vaultId: string): Promise<{ remaining: number }> {
  const { supabase } = await requireUser();
  const remaining = (await Promise.all(SEALED_TABLES.map((t) => plaintextCount(supabase, t)))).reduce((a, b) => a + b, 0);
  if (remaining > 0) return { remaining };
  const { error } = await supabase
    .from("vaults")
    .update({ sealed_at: new Date().toISOString() })
    .eq("id", vaultId)
    .is("deleted_at", null);
  if (error) throw error;
  revalidatePath("/", "layout");
  return { remaining: 0 };
}

function checkSealed(value: unknown, maxChars: number, label: string, required = true): string {
  if (typeof value !== "string" || !isStorable(value) || value.length > sealedMax(maxChars)) {
    throw new Error(`Invalid ciphertext for ${label}`);
  }
  if (required && !isSealed(value)) throw new Error(`${label} is required`);
  return value;
}

function checkSealedOpt(value: unknown, maxChars: number, label: string): string | null {
  if (value === null || value === "") return null;
  return checkSealed(value, maxChars, label, true);
}

function checkSealedTagList(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > 20) throw new Error("Invalid tags");
  return value.map((t) => checkSealed(t, 40, "tag", true));
}

/**
 * Populate a starter world for an anonymous guest account.
 * All free-text values arrive encrypted from the browser; the server only checks ciphertext shape.
 */
export async function seedGuestWorld(vaultId: string, payload: GuestSeedPayload) {
  const { supabase, user } = await requireUser();
  if (!user.is_anonymous) throw new Error("Guest seeding is only for anonymous trial sessions");

  const { data: vault, error: vErr } = await supabase
    .from("vaults")
    .select("id,sealed_at")
    .eq("id", vaultId)
    .is("deleted_at", null)
    .maybeSingle();
  if (vErr) throw vErr;
  if (!vault) throw new Error("Lock not found");
  if (vault.sealed_at) return;

  // Idempotent: if any sample/user rows already exist, just finish sealing.
  const { count: existing } = await supabase
    .from("chapters")
    .select("id", { count: "exact", head: true })
    .is("deleted_at", null);
  if ((existing ?? 0) === 0) {
    const startDate = daysAgoIST(6);
    const { data: chapter, error: chErr } = await supabase
      .from("chapters")
      .insert({
        title: checkSealed(payload.chapter.title, 200, "chapter.title"),
        notes: checkSealedOpt(payload.chapter.notes, 100_000, "chapter.notes"),
        start_date: startDate,
      })
      .select("id")
      .single();
    if (chErr) throw chErr;

    const { data: session, error: sErr } = await supabase
      .from("sessions")
      .insert({
        chapter_id: chapter.id,
        date: daysAgoIST(3),
        number: 1,
        format: payload.session.format === "in_person" ? "in_person" : "online",
        prep_notes: checkSealedOpt(payload.session.prep_notes, 100_000, "session.prep_notes"),
        takeaways: checkSealedOpt(payload.session.takeaways, 100_000, "session.takeaways"),
        mood_before: Number.isInteger(payload.session.mood_before) ? payload.session.mood_before : 2,
        mood_after: Number.isInteger(payload.session.mood_after) ? payload.session.mood_after : 4,
      })
      .select("id")
      .single();
    if (sErr) throw sErr;

    const entryRows = payload.entries.slice(0, 5).map((e) => ({
      chapter_id: chapter.id,
      type: e.type === "letter" ? "letter" : "journal",
      template: e.template === "jotting" ? "jotting" : "freeform",
      title: checkSealedOpt(e.title, 200, "entry.title"),
      to_whom: e.type === "letter" ? checkSealedOpt(e.to_whom, 200, "entry.to_whom") : null,
      body: checkSealed(e.body, 200_000, "entry.body", false),
      tags: checkSealedTagList(e.tags),
    }));
    if (entryRows.length > 0) {
      const { error: eErr } = await supabase.from("entries").insert(entryRows);
      if (eErr) throw eErr;
    }

    const { error: hwErr } = await supabase.from("homework").insert({
      session_id: session.id,
      title: checkSealed(payload.homework.title, 200, "homework.title"),
      instructions: checkSealedOpt(payload.homework.instructions, 100_000, "homework.instructions"),
      status: "doing",
      discuss_next_session: Boolean(payload.homework.discuss_next_session),
    });
    if (hwErr) throw hwErr;

    const { error: buErr } = await supabase.from("bring_up").insert({
      text: checkSealed(payload.bringUp.text, 1000, "bring_up.text"),
    });
    if (buErr) throw buErr;

    for (const a of payload.anchors.slice(0, 5)) {
      const { data: anchor, error: aErr } = await supabase
        .from("anchors")
        .insert({
          emoji: a.emoji.slice(0, 16),
          name: checkSealed(a.name, 100, "anchor.name"),
          why: checkSealedOpt(a.why, 2000, "anchor.why"),
          cadence: a.cadence === "as_needed" ? "as_needed" : "daily",
          source: "self",
          status: "active",
          started_at: daysAgoIST(10),
        })
        .select("id")
        .single();
      if (aErr) throw aErr;

      if (a.logs.length > 0) {
        const logRows = a.logs.slice(0, 7).map((l) => ({
          anchor_id: anchor.id,
          date: l.daysAgo === 0 ? todayIST() : daysAgoIST(Math.max(1, Math.min(30, l.daysAgo))),
          result: l.result === "partly" || l.result === "not_today" ? l.result : "done",
          note: checkSealedOpt(l.note, 2000, "anchor_log.note"),
        }));
        const { error: lErr } = await supabase.from("anchor_logs").insert(logRows);
        if (lErr) throw lErr;
      }
    }
  }

  const { remaining } = await finishSealing(vaultId);
  if (remaining > 0) throw new Error("Guest world still has unsealed values");
}

/**
 * Lost both the phrase and the recovery key. Everything encrypted is unreadable for good,
 * so put it all away (soft delete: the ciphertext stays, as with every delete) and retire the lock.
 */
export async function startOver(confirm: string) {
  if (confirm.trim().toUpperCase() !== "START OVER") throw new Error("Type START OVER to confirm");
  const { supabase } = await requireUser();
  const now = new Date().toISOString();
  for (const t of SEALED_TABLES) {
    const { error } = await supabase.from(t).update({ deleted_at: now }).is("deleted_at", null);
    if (error) throw error;
  }
  const { error } = await supabase.from("vaults").update({ deleted_at: now }).is("deleted_at", null);
  if (error) throw error;
  revalidatePath("/", "layout");
}
