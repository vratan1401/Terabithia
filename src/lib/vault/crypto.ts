// Terabithia's encryption core. Pure WebCrypto + Argon2id (hash-wasm); runs in the browser
// (and in Node for tests). The server never imports the unlocking parts. See docs/ENCRYPTION.md.

import { argon2id } from "hash-wasm";
import { PREFIX, isSealed } from "./fields";

export type KdfParams = { alg: "argon2id"; m: number; t: number; p: number; salt: string };

/** The vault row as stored: salts and wrapped keys only, useless without a secret. */
export type VaultRecord = {
  version: 1;
  kdf: KdfParams;
  wrapped_pass: string;
  recovery_salt: string;
  wrapped_recovery: string;
  key_check: string;
};

/** Argon2id cost: 64 MiB, 3 passes. ~0.5–1.5 s in a browser. Stored per vault, so it can rise later. */
export const DEFAULT_KDF = { m: 65_536, t: 3, p: 1 } as const;
export const MIN_PHRASE = 10;

const AAD_DATA = utf8("terabithia/v1");
const AAD_WRAP_PASS = utf8("terabithia/wrap/pass/v1");
const AAD_WRAP_RECOVERY = utf8("terabithia/wrap/recovery/v1");
const INFO_DATA = utf8("terabithia data v1");
const INFO_RECOVERY = utf8("terabithia recovery v1");
const KEY_CHECK = "terabithia key check";

/** Thrown when a phrase or recovery key doesn't open the vault. */
export class WrongSecretError extends Error {
  constructor() {
    super("That doesn't open the lock");
    this.name = "WrongSecretError";
  }
}

// ---------------------------------------------------------------------------- bytes

function utf8(s: string): Uint8Array<ArrayBuffer> {
  return new TextEncoder().encode(s) as Uint8Array<ArrayBuffer>;
}

export function randomBytes(n: number): Uint8Array<ArrayBuffer> {
  const b = new Uint8Array(n);
  for (let i = 0; i < n; i += 65_536) globalThis.crypto.getRandomValues(b.subarray(i, i + 65_536));
  return b;
}

export function toB64u(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function fromB64u(s: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) throw new Error("Not base64url");
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "===".slice((b64.length + 3) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

const subtle = () => globalThis.crypto.subtle;

// ---------------------------------------------------------------------------- AES-GCM

async function seal(key: CryptoKey, plain: Uint8Array<ArrayBuffer>, aad: Uint8Array<ArrayBuffer>): Promise<string> {
  const iv = randomBytes(12);
  const ct = new Uint8Array(await subtle().encrypt({ name: "AES-GCM", iv, additionalData: aad }, key, plain));
  const out = new Uint8Array(12 + ct.length);
  out.set(iv);
  out.set(ct, 12);
  return toB64u(out);
}

async function open(key: CryptoKey, b64: string, aad: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const raw = fromB64u(b64);
  if (raw.length < 12 + 16) throw new WrongSecretError();
  try {
    return new Uint8Array(
      await subtle().decrypt({ name: "AES-GCM", iv: raw.subarray(0, 12), additionalData: aad }, key, raw.subarray(12)),
    );
  } catch {
    throw new WrongSecretError();
  }
}

// ---------------------------------------------------------------------------- text values

/** Plaintext → `tb1:` value. Empty stays empty. */
export async function encryptText(key: CryptoKey, text: string): Promise<string> {
  if (text === "") return "";
  return PREFIX + (await seal(key, utf8(text), AAD_DATA));
}

/** `tb1:` value → plaintext. Legacy plaintext (no prefix) and null pass through unchanged. */
export async function decryptText(key: CryptoKey, value: string | null): Promise<string | null> {
  if (value === null || !isSealed(value)) return value;
  return new TextDecoder().decode(await open(key, value.slice(PREFIX.length), AAD_DATA));
}

// ---------------------------------------------------------------------------- keys

/** The data key DK → the non-extractable AES-GCM content key. */
export async function contentKeyFromDK(dk: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const base = await subtle().importKey("raw", dk, "HKDF", false, ["deriveKey"]);
  return subtle().deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: INFO_DATA },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

async function passKek(phrase: string, kdf: KdfParams): Promise<CryptoKey> {
  const raw = (await argon2id({
    password: phrase.normalize("NFKC"),
    salt: fromB64u(kdf.salt),
    parallelism: kdf.p,
    iterations: kdf.t,
    memorySize: kdf.m,
    hashLength: 32,
    outputType: "binary",
  })) as Uint8Array<ArrayBuffer>;
  try {
    return await subtle().importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
  } finally {
    raw.fill(0);
  }
}

async function recoveryKek(recovery: Uint8Array<ArrayBuffer>, saltB64: string): Promise<CryptoKey> {
  const base = await subtle().importKey("raw", recovery, "HKDF", false, ["deriveKey"]);
  return subtle().deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: fromB64u(saltB64), info: INFO_RECOVERY },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

// ---------------------------------------------------------------------------- recovery key text

const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const RECOVERY_BYTES = 20; // 160 bits = exactly 32 base32 characters

/** 20 bytes → "7K3M-Q2ZD-…" (8 groups of 4). */
export function formatRecoveryKey(bytes: Uint8Array): string {
  if (bytes.length !== RECOVERY_BYTES) throw new Error("Recovery key must be 20 bytes");
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += CROCKFORD[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  return out.match(/.{4}/g)!.join("-");
}

/** Forgiving parse: any case, spaces/dashes ignored, O→0, I/L→1. Returns null if it can't be a key. */
export function parseRecoveryKey(input: string): Uint8Array<ArrayBuffer> | null {
  const clean = input
    .toUpperCase()
    .replace(/[\s-]/g, "")
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1");
  if (clean.length !== 32) return null;
  const out = new Uint8Array(RECOVERY_BYTES);
  let bits = 0;
  let value = 0;
  let i = 0;
  for (const ch of clean) {
    const v = CROCKFORD.indexOf(ch);
    if (v < 0) return null;
    value = (value << 5) | v;
    bits += 5;
    if (bits >= 8) {
      out[i++] = (value >>> (bits - 8)) & 255;
      bits -= 8;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------- vault lifecycle

export type Unlocked = {
  contentKey: CryptoKey;
  /** Raw data key. Only for re-wrapping right away; callers must `.fill(0)` it when done. */
  dk: Uint8Array<ArrayBuffer>;
};

/** Make a brand new vault. The record is self-checked (both secrets unwrap to the same key) before returning. */
export async function createVault(
  phrase: string,
  kdfCost: { m: number; t: number; p: number } = DEFAULT_KDF,
): Promise<{ record: VaultRecord; contentKey: CryptoKey; recoveryKey: string }> {
  if (phrase.normalize("NFKC").length < MIN_PHRASE) throw new Error("Phrase too short");
  const dk = randomBytes(32);
  const recovery = randomBytes(RECOVERY_BYTES);
  try {
    const kdf: KdfParams = { alg: "argon2id", ...kdfCost, salt: toB64u(randomBytes(16)) };
    const recovery_salt = toB64u(randomBytes(16));
    const wrapped_pass = await seal(await passKek(phrase, kdf), dk, AAD_WRAP_PASS);
    const wrapped_recovery = await seal(await recoveryKek(recovery, recovery_salt), dk, AAD_WRAP_RECOVERY);
    const contentKey = await contentKeyFromDK(dk);
    const key_check = await encryptText(contentKey, KEY_CHECK);
    const record: VaultRecord = { version: 1, kdf, wrapped_pass, recovery_salt, wrapped_recovery, key_check };
    const recoveryKey = formatRecoveryKey(recovery);

    // Belt and braces: prove both doors open before anything is saved.
    const viaPhrase = await unlockWithPhrase(record, phrase);
    const viaRecovery = await unlockWithRecovery(record, recoveryKey);
    const ok = equalBytes(viaPhrase.dk, dk) && equalBytes(viaRecovery.dk, dk);
    viaPhrase.dk.fill(0);
    viaRecovery.dk.fill(0);
    if (!ok) throw new Error("Vault self-check failed");
    return { record, contentKey, recoveryKey };
  } finally {
    dk.fill(0);
    recovery.fill(0);
  }
}

async function finishUnlock(record: VaultRecord, dk: Uint8Array<ArrayBuffer>): Promise<Unlocked> {
  const contentKey = await contentKeyFromDK(dk);
  if (!(await checkContentKey(record, contentKey))) {
    dk.fill(0);
    throw new WrongSecretError();
  }
  return { contentKey, dk };
}

export async function unlockWithPhrase(record: VaultRecord, phrase: string): Promise<Unlocked> {
  const dk = await open(await passKek(phrase, record.kdf), record.wrapped_pass, AAD_WRAP_PASS);
  return finishUnlock(record, dk);
}

export async function unlockWithRecovery(record: VaultRecord, recoveryKey: string): Promise<Unlocked> {
  const bytes = parseRecoveryKey(recoveryKey);
  if (!bytes) throw new WrongSecretError();
  try {
    const dk = await open(await recoveryKek(bytes, record.recovery_salt), record.wrapped_recovery, AAD_WRAP_RECOVERY);
    return finishUnlock(record, dk);
  } finally {
    bytes.fill(0);
  }
}

/** Does this content key belong to this vault? (Used for keys remembered on a device.) */
export async function checkContentKey(record: Pick<VaultRecord, "key_check">, key: CryptoKey): Promise<boolean> {
  try {
    return (await decryptText(key, record.key_check)) === KEY_CHECK;
  } catch {
    return false;
  }
}

/** New phrase for the same data key. Verified by unwrapping before returning. */
export async function rewrapWithPhrase(
  record: VaultRecord,
  dk: Uint8Array<ArrayBuffer>,
  newPhrase: string,
  kdfCost: { m: number; t: number; p: number } = DEFAULT_KDF,
): Promise<Pick<VaultRecord, "kdf" | "wrapped_pass">> {
  if (newPhrase.normalize("NFKC").length < MIN_PHRASE) throw new Error("Phrase too short");
  const kdf: KdfParams = { alg: "argon2id", ...kdfCost, salt: toB64u(randomBytes(16)) };
  const wrapped_pass = await seal(await passKek(newPhrase, kdf), dk, AAD_WRAP_PASS);
  const check = await unlockWithPhrase({ ...record, kdf, wrapped_pass }, newPhrase);
  const ok = equalBytes(check.dk, dk);
  check.dk.fill(0);
  if (!ok) throw new Error("Re-wrap self-check failed");
  return { kdf, wrapped_pass };
}

/** New recovery key for the same data key. Verified by unwrapping before returning. */
export async function rewrapWithNewRecovery(
  record: VaultRecord,
  dk: Uint8Array<ArrayBuffer>,
): Promise<{ patch: Pick<VaultRecord, "recovery_salt" | "wrapped_recovery">; recoveryKey: string }> {
  const recovery = randomBytes(RECOVERY_BYTES);
  try {
    const recovery_salt = toB64u(randomBytes(16));
    const wrapped_recovery = await seal(await recoveryKek(recovery, recovery_salt), dk, AAD_WRAP_RECOVERY);
    const recoveryKey = formatRecoveryKey(recovery);
    const check = await unlockWithRecovery({ ...record, recovery_salt, wrapped_recovery }, recoveryKey);
    const ok = equalBytes(check.dk, dk);
    check.dk.fill(0);
    if (!ok) throw new Error("Re-wrap self-check failed");
    return { patch: { recovery_salt, wrapped_recovery }, recoveryKey };
  } finally {
    recovery.fill(0);
  }
}
