import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { setUnlocked, lockTab } from "@/lib/vault/store";
import { clearIndex, dropSources, loadIndex, putChunks, type Stored } from "./index-store";

async function makeKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
}

function row(sourceId: string, n: number, text: string): Stored {
  return {
    key: "",
    sourceId,
    n,
    updatedAt: "2026-01-01",
    date: "2026-01-01",
    heavy: false,
    kind: "entry",
    text,
    vec: new Float32Array([1, 2, 3]),
  };
}

describe("index-store (real IndexedDB)", () => {
  beforeEach(() => {
    lockTab();
    indexedDB = new IDBFactory();
  });

  it("round-trips chunks through the real IndexedDB path", async () => {
    setUnlocked(await makeKey(), "user-a");
    await putChunks("user-a", [row("entry-1", 0, "hello world")]);
    const loaded = await loadIndex("user-a");
    expect(loaded).toHaveLength(1);
    expect(loaded[0].sourceId).toBe("entry-1");
    expect(loaded[0].text).toBe("hello world");
    expect(Array.from(loaded[0].vec)).toEqual([1, 2, 3]);
  });

  it("does not leak another user's chunks", async () => {
    const keyA = await makeKey();
    const keyB = await makeKey();

    setUnlocked(keyA, "user-a");
    await putChunks("user-a", [row("entry-1", 0, "a's secret")]);

    lockTab();
    setUnlocked(keyB, "user-b");
    await putChunks("user-b", [row("entry-2", 0, "b's secret")]);

    const loadedB = await loadIndex("user-b");
    expect(loadedB).toHaveLength(1);
    expect(loadedB[0].sourceId).toBe("entry-2");

    lockTab();
    setUnlocked(keyA, "user-a");
    const loadedA = await loadIndex("user-a");
    expect(loadedA).toHaveLength(1);
    expect(loadedA[0].sourceId).toBe("entry-1");
  });

  it("drops rows by sourceId", async () => {
    setUnlocked(await makeKey(), "user-a");
    await putChunks("user-a", [row("entry-1", 0, "keep"), row("entry-2", 0, "drop me")]);
    await dropSources("user-a", ["entry-2"]);
    const loaded = await loadIndex("user-a");
    expect(loaded.map((r) => r.sourceId)).toEqual(["entry-1"]);
  });

  it("clears the in-memory fallback cache on lock", async () => {
    // Break IndexedDB so every call falls back to the in-memory map.
    // @ts-expect-error -- simulating an IndexedDB outage for this tab
    indexedDB = undefined;

    setUnlocked(await makeKey(), "user-a");
    await putChunks("user-a", [row("entry-stale", 0, "stale, memory-only")]);
    const whileBroken = await loadIndex("user-a");
    expect(whileBroken.map((r) => r.sourceId)).toEqual(["entry-stale"]);

    lockTab();

    // IndexedDB is still broken, but onLock should have wiped the fallback map,
    // so the previously-cached row for user-a must be gone.
    setUnlocked(await makeKey(), "user-a");
    const afterLock = await loadIndex("user-a");
    expect(afterLock).toHaveLength(0);
  });

  it("drops rows that fail to decrypt under a rotated content key instead of throwing", async () => {
    setUnlocked(await makeKey(), "user-a");
    await putChunks("user-a", [row("entry-1", 0, "sealed with the old key")]);

    lockTab();
    // Same userId, new content key (as happens after "Start over" / guest reset).
    setUnlocked(await makeKey(), "user-a");

    const loaded = await loadIndex("user-a");
    expect(loaded).toEqual([]);

    // The stale row should have been dropped, not just skipped.
    const loadedAgain = await loadIndex("user-a");
    expect(loadedAgain).toEqual([]);
  });

  it("a load that races a lock (not a stale key) skips rows without deleting them", async () => {
    const keyA = await makeKey();
    setUnlocked(keyA, "user-a");
    await putChunks("user-a", [row("entry-1", 0, "hello world")]);

    // Simulate the tab locking mid-load: no key held at all (openValue throws a plain
    // "Locked" Error, not a decrypt OperationError).
    lockTab();
    const whileLocked = await loadIndex("user-a");
    expect(whileLocked).toEqual([]);

    // Unlocking with the SAME key the row was actually sealed with must still read it back —
    // proving the row was skipped, not deleted, while the tab was locked.
    setUnlocked(keyA, "user-a");
    const afterUnlock = await loadIndex("user-a");
    expect(afterUnlock).toHaveLength(1);
    expect(afterUnlock[0].text).toBe("hello world");
  });

  it("clearIndex removes every row for a user", async () => {
    setUnlocked(await makeKey(), "user-a");
    await putChunks("user-a", [row("entry-1", 0, "a"), row("entry-2", 0, "b")]);
    await clearIndex("user-a");
    const loaded = await loadIndex("user-a");
    expect(loaded).toEqual([]);
  });
});
