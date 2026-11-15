import { describe, expect, it } from "vitest";
import {
  WrongSecretError,
  checkContentKey,
  createVault,
  decryptText,
  encryptText,
  formatRecoveryKey,
  fromB64u,
  parseRecoveryKey,
  randomBytes,
  rewrapWithNewRecovery,
  rewrapWithPhrase,
  toB64u,
  unlockWithPhrase,
  unlockWithRecovery,
} from "./crypto";
import { isStorable, sealedMax } from "./fields";
import { normalizeTags } from "../tags";

// Cheap Argon2 cost so the suite is fast; the real cost is exercised once below.
const FAST = { m: 1024, t: 1, p: 1 };
const PHRASE = "quiet harbour at dawn";

describe("base64url", () => {
  it("round-trips every byte value and large buffers", () => {
    const all = Uint8Array.from({ length: 256 }, (_, i) => i);
    expect(fromB64u(toB64u(all))).toEqual(all);
    const big = randomBytes(300_000);
    expect(fromB64u(toB64u(big))).toEqual(big);
  });
  it("rejects non-base64url input", () => {
    expect(() => fromB64u("ab+/")).toThrow();
  });
});

describe("recovery key text", () => {
  it("formats as 8 groups of 4 and parses back", () => {
    const bytes = randomBytes(20);
    const text = formatRecoveryKey(bytes);
    expect(text).toMatch(/^([0-9A-HJKMNP-TV-Z]{4}-){7}[0-9A-HJKMNP-TV-Z]{4}$/);
    expect(parseRecoveryKey(text)).toEqual(bytes);
  });
  it("forgives case, spaces, missing dashes and O/I/L look-alikes", () => {
    const bytes = randomBytes(20);
    const text = formatRecoveryKey(bytes);
    const messy = ` ${text.toLowerCase().replace(/-/g, " ").replace(/0/g, "o").replace(/1/g, "l")} `;
    expect(parseRecoveryKey(messy)).toEqual(bytes);
  });
  it("rejects the wrong length or letters outside the alphabet", () => {
    expect(parseRecoveryKey("ABCD")).toBeNull();
    expect(parseRecoveryKey("U".repeat(32))).toBeNull();
  });
});

describe("vault", async () => {
  const { record, contentKey, recoveryKey } = await createVault(PHRASE, FAST);

  it("stores only salts and wrapped keys, never the phrase or recovery key", () => {
    const json = JSON.stringify(record);
    expect(json).not.toContain(PHRASE);
    expect(json).not.toContain(recoveryKey.replace(/-/g, ""));
    expect(record.version).toBe(1);
    expect(record.kdf.alg).toBe("argon2id");
  });

  it("encrypts and decrypts text, including emoji and long writing", async () => {
    const text = "Dear younger me 🌱\n\nIt gets better.".repeat(2000);
    const sealed = await encryptText(contentKey, text);
    expect(sealed.startsWith("tb1:")).toBe(true);
    expect(isStorable(sealed)).toBe(true);
    expect(sealed.length).toBeLessThanOrEqual(sealedMax(text.length));
    expect(await decryptText(contentKey, sealed)).toBe(text);
  });

  it("uses a fresh IV every time", async () => {
    expect(await encryptText(contentKey, "same")).not.toBe(await encryptText(contentKey, "same"));
  });

  it("keeps empty and null as they are, and passes legacy plaintext through", async () => {
    expect(await encryptText(contentKey, "")).toBe("");
    expect(await decryptText(contentKey, null)).toBeNull();
    expect(await decryptText(contentKey, "written before the lock")).toBe("written before the lock");
  });

  it("detects tampering", async () => {
    const sealed = await encryptText(contentKey, "hello");
    const flipped = sealed.slice(0, -2) + (sealed.at(-2) === "A" ? "B" : "A") + sealed.at(-1);
    await expect(decryptText(contentKey, flipped)).rejects.toBeInstanceOf(WrongSecretError);
  });

  it("unlocks with the phrase (Unicode-normalised) and the recovery key, to the same key", async () => {
    const sealed = await encryptText(contentKey, "only mine");
    const a = await unlockWithPhrase(record, PHRASE);
    const b = await unlockWithRecovery(record, recoveryKey.toLowerCase());
    expect(await decryptText(a.contentKey, sealed)).toBe("only mine");
    expect(await decryptText(b.contentKey, sealed)).toBe("only mine");
    expect(a.dk).toEqual(b.dk);
  });

  it("refuses a wrong phrase or recovery key", async () => {
    await expect(unlockWithPhrase(record, "quiet harbour at dusk")).rejects.toBeInstanceOf(WrongSecretError);
    const other = formatRecoveryKey(randomBytes(20));
    await expect(unlockWithRecovery(record, other)).rejects.toBeInstanceOf(WrongSecretError);
    await expect(unlockWithRecovery(record, "nonsense")).rejects.toBeInstanceOf(WrongSecretError);
  });

  it("rejects short phrases", async () => {
    await expect(createVault("short", FAST)).rejects.toThrow();
  });

  it("recognises its own content key and rejects another vault's", async () => {
    expect(await checkContentKey(record, contentKey)).toBe(true);
    const other = await createVault("a different phrase", FAST);
    expect(await checkContentKey(record, other.contentKey)).toBe(false);
  });

  it("changes the phrase without touching existing ciphertext", async () => {
    const sealed = await encryptText(contentKey, "before the change");
    const { dk } = await unlockWithPhrase(record, PHRASE);
    const patch = await rewrapWithPhrase(record, dk, "a brand new phrase here", FAST);
    const next = { ...record, ...patch };
    await expect(unlockWithPhrase(next, PHRASE)).rejects.toBeInstanceOf(WrongSecretError);
    const u = await unlockWithPhrase(next, "a brand new phrase here");
    expect(await decryptText(u.contentKey, sealed)).toBe("before the change");
    // The old recovery key still works.
    await expect(unlockWithRecovery(next, recoveryKey)).resolves.toBeTruthy();
  });

  it("issues a new recovery key and retires the old one", async () => {
    const { dk } = await unlockWithPhrase(record, PHRASE);
    const { patch, recoveryKey: fresh } = await rewrapWithNewRecovery(record, dk);
    const next = { ...record, ...patch };
    await expect(unlockWithRecovery(next, recoveryKey)).rejects.toBeInstanceOf(WrongSecretError);
    await expect(unlockWithRecovery(next, fresh)).resolves.toBeTruthy();
  });

  it("works with the real Argon2 cost", async () => {
    const real = await createVault(PHRASE);
    expect(real.record.kdf.m).toBe(65_536);
    await expect(unlockWithPhrase(real.record, PHRASE)).resolves.toBeTruthy();
  }, 30_000);
});

describe("storable values", () => {
  it("accepts null, empty and ciphertext; rejects plaintext", () => {
    expect(isStorable(null)).toBe(true);
    expect(isStorable("")).toBe(true);
    expect(isStorable("my secret")).toBe(false);
    expect(isStorable("tb1:short")).toBe(false);
    expect(isStorable("tb1:" + "A".repeat(40) + "!")).toBe(false);
  });
});

describe("tags", () => {
  it("normalises before encrypting", () => {
    expect(normalizeTags(" Family, work ,family,, ")).toEqual(["family", "work"]);
    expect(normalizeTags(Array.from({ length: 30 }, (_, i) => `t${i}`).join(","))).toHaveLength(20);
  });
});
