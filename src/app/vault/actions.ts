"use server";

// Server side of the lock. The server only ever sees salts, wrapped keys and ciphertext;
// these actions check shapes and prefixes, never content. See docs/ENCRYPTION.md.

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase/server";
import type { KdfParams, VaultRecord } from "@/lib/vault/crypto";
import { SEALED_TABLES, isSealed, isStorable, sealedArraysOf, sealedColumnsOf } from "@/lib/vault/fields";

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
