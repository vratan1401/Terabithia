import { onLock, openValue, sealValue } from "@/lib/vault/store";
import { textToVec, vecToText } from "./vec";

export type Stored = {
  key: string;
  sourceId: string;
  n: number;
  updatedAt: string;
  date: string;
  heavy: boolean;
  text: string;
  vec: Float32Array;
};

type Row = {
  sourceId: string;
  n: number;
  updatedAt: string;
  date: string;
  heavy: boolean;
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
    text: await sealValue(row.text),
    vec: await sealValue(vecToText(row.vec)),
  };
}

export async function loadIndex(userId: string): Promise<Stored[]> {
  try {
    const range = userRange(userId);
    const keys = await tx<IDBValidKey[]>("readonly", (s) => s.getAllKeys(range));
    const values = await tx<Row[]>("readonly", (s) => s.getAll(range));
    return Promise.all(values.map((row, i) => openRow(String(keys[i]), row)));
  } catch {
    const prefix = `${userId}:`;
    const rows: Promise<Stored>[] = [];
    for (const [key, row] of memory) {
      if (key.startsWith(prefix)) rows.push(openRow(key, row));
    }
    return Promise.all(rows);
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
    const range = userRange(userId);
    const keys = await tx<IDBValidKey[]>("readonly", (s) => s.getAllKeys(range));
    const values = await tx<Row[]>("readonly", (s) => s.getAll(range));
    const toDelete = keys.filter((_, i) => idSet.has(values[i].sourceId));
    if (toDelete.length > 0) {
      await tx<undefined>("readwrite", (s) => {
        let last: IDBRequest<undefined>;
        for (const k of toDelete) last = s.delete(k);
        return last!;
      });
    }
  } catch {
    const prefix = `${userId}:`;
    for (const key of Array.from(memory.keys())) {
      if (!key.startsWith(prefix)) continue;
      const row = memory.get(key)!;
      if (idSet.has(row.sourceId)) memory.delete(key);
    }
  }
}
