import { onLock, openValue, sealValue } from "@/lib/vault/store";
import { textToVec, vecToText } from "./vec";

export type StoredKind = "entry" | "session" | "bring_up";

export type Stored = {
  key: string;
  sourceId: string;
  n: number;
  updatedAt: string;
  date: string;
  heavy: boolean;
  kind: StoredKind;
  text: string;
  vec: Float32Array;
};

type Row = {
  sourceId: string;
  n: number;
  updatedAt: string;
  date: string;
  heavy: boolean;
  kind: StoredKind;
  text: string;
  vec: string;
};

const DB = "terabithia-mind";
const STORE = "chunks";

function idb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await idb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const t = db.transaction(STORE, mode);
      const req = run(t.objectStore(STORE));
      t.oncomplete = () => resolve(req.result);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  } finally {
    db.close();
  }
}

function keyOf(userId: string, sourceId: string, n: number): string {
  return `${userId}:${sourceId}:${n}`;
}

function userRange(userId: string): IDBKeyRange {
  return IDBKeyRange.bound(`${userId}:`, `${userId}:￿`);
}

// In-memory fallback for this tab, used when IndexedDB throws (private windows, etc).
const memory = new Map<string, Row>();

export function clearMemory(): void {
  memory.clear();
}

onLock(clearMemory);

async function openRow(key: string, row: Row): Promise<Stored> {
  const text = (await openValue(row.text)) ?? "";
  const vecText = (await openValue(row.vec)) ?? "";
  return {
    key,
    sourceId: row.sourceId,
    n: row.n,
    updatedAt: row.updatedAt,
    date: row.date,
    heavy: row.heavy,
    kind: row.kind,
    text,
    vec: vecText ? textToVec(vecText) : new Float32Array(0),
  };
}

async function sealRow(row: Stored): Promise<Row> {
  return {
    sourceId: row.sourceId,
    n: row.n,
    updatedAt: row.updatedAt,
    date: row.date,
    heavy: row.heavy,
    kind: row.kind,
    text: await sealValue(row.text),
    vec: await sealValue(vecToText(row.vec)),
  };
}

async function walkUserRange(userId: string): Promise<{ key: string; row: Row }[]> {
  const out: { key: string; row: Row }[] = [];
  await tx<void>("readonly", (s) => {
    const req = s.openCursor(userRange(userId));
    req.onsuccess = () => {
      const cursor = req.result;
      if (cursor) {
        out.push({ key: String(cursor.key), row: cursor.value as Row });
        cursor.continue();
      }
    };
    return req as unknown as IDBRequest<void>;
  });
  return out;
}

async function deleteRow(key: string): Promise<void> {
  try {
    await tx<void>("readwrite", (s) => s.delete(key) as unknown as IDBRequest<void>);
  } catch {
    memory.delete(key);
  }
}

// AES-GCM's own auth-tag check fails with a DOMException named "OperationError" when the key
// doesn't match what the value was sealed with — the one case that means "sealed with a content
// key that no longer matches (e.g. after 'Start over')" and is safe to drop permanently. Anything
// else (e.g. openValue's plain `Error("Locked")` when the tab locks mid-load) must NOT delete the
// row: that's a timing coincidence, not a stale key, and deleting on it would wipe a user's whole
// index because they happened to hit "Lock now" while a load was in flight.
function isStaleKeyError(err: unknown): boolean {
  return err instanceof DOMException && err.name === "OperationError";
}

async function openRowOrDrop(key: string, row: Row): Promise<Stored | null> {
  try {
    return await openRow(key, row);
  } catch (err) {
    if (isStaleKeyError(err)) {
      await deleteRow(key);
      return null;
    }
    // Not a decrypt failure (e.g. the tab locked mid-load) — skip this row for this call, but
    // leave it in place so a real load can pick it up later.
    return null;
  }
}

export async function loadIndex(userId: string): Promise<Stored[]> {
  try {
    const entries = await walkUserRange(userId);
    const rows = await Promise.all(entries.map((e) => openRowOrDrop(e.key, e.row)));
    return rows.filter((r): r is Stored => r !== null);
  } catch {
    const prefix = `${userId}:`;
    const rows: Promise<Stored | null>[] = [];
    for (const [key, row] of memory) {
      if (key.startsWith(prefix)) rows.push(openRowOrDrop(key, row));
    }
    const resolved = await Promise.all(rows);
    return resolved.filter((r): r is Stored => r !== null);
  }
}

export async function clearIndex(userId: string): Promise<void> {
  try {
    await tx<void>("readwrite", (s) => {
      const req = s.openCursor(userRange(userId));
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          cursor.delete();
          cursor.continue();
        }
      };
      return req as unknown as IDBRequest<void>;
    });
  } catch {
    const prefix = `${userId}:`;
    for (const key of Array.from(memory.keys())) {
      if (key.startsWith(prefix)) memory.delete(key);
    }
  }
}

export async function putChunks(userId: string, rows: Stored[]): Promise<void> {
  if (rows.length === 0) return;
  const sealed = await Promise.all(rows.map((r) => sealRow(r)));
  try {
    await tx("readwrite", (s) => {
      let last: IDBRequest<IDBValidKey>;
      rows.forEach((r, i) => {
        last = s.put(sealed[i], keyOf(userId, r.sourceId, r.n));
      });
      return last!;
    });
  } catch {
    rows.forEach((r, i) => {
      memory.set(keyOf(userId, r.sourceId, r.n), sealed[i]);
    });
  }
}

export async function dropSources(userId: string, ids: string[]): Promise<void> {
  const idSet = new Set(ids);
  try {
    await tx<void>("readwrite", (s) => {
      const req = s.openCursor(userRange(userId));
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          const row = cursor.value as Row;
          if (idSet.has(row.sourceId)) cursor.delete();
          cursor.continue();
        }
      };
      return req as unknown as IDBRequest<void>;
    });
  } catch {
    const prefix = `${userId}:`;
    for (const key of Array.from(memory.keys())) {
      if (!key.startsWith(prefix)) continue;
      const row = memory.get(key)!;
      if (idSet.has(row.sourceId)) memory.delete(key);
    }
  }
}
