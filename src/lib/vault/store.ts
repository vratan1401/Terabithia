"use client";

// The unlocked key for this tab, plus the optional "remember on this device" copy in IndexedDB.
// The key is a non-extractable CryptoKey: code can use it but can't read its bytes out.

import { useSyncExternalStore } from "react";
import { decryptText, encryptText } from "./crypto";

type State = { key: CryptoKey; userId: string } | null;

let state: State = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

const lockListeners = new Set<() => void>();

/** Register a listener called whenever this tab locks. Returns an unsubscribe function. */
export function onLock(fn: () => void): () => void {
  lockListeners.add(fn);
  return () => lockListeners.delete(fn);
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** True once this tab holds the key. */
export function useUnlocked(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => state !== null,
    () => false,
  );
}

export function setUnlocked(key: CryptoKey, userId: string) {
  state = { key, userId };
  emit();
}

/** Forget the key in this tab (and every opened value). */
export function lockTab() {
  state = null;
  cache.clear();
  lockListeners.forEach((l) => l());
  emit();
}

/** Whose key this tab holds (null while locked). */
export function unlockedUserId(): string | null {
  return state?.userId ?? null;
}

function key(): CryptoKey {
  if (!state) throw new Error("Locked");
  return state.key;
}

// ---------------------------------------------------------------------------- opened-value cache

const cache = new Map<string, string>();
const CACHE_MAX = 5000;

function remember(sealed: string, plain: string) {
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
  cache.set(sealed, plain);
}

/** Already-opened value, synchronously, if we have it. */
export function peekOpened(value: string | null): string | null | undefined {
  if (value === null || !value.startsWith("tb1:")) return value;
  return cache.get(value);
}

export async function openValue(value: string | null): Promise<string | null> {
  const hit = peekOpened(value);
  if (hit !== undefined) return hit;
  const plain = await decryptText(key(), value);
  if (value !== null && plain !== null) remember(value, plain);
  return plain;
}

export async function sealValue(plain: string): Promise<string> {
  const sealed = await encryptText(key(), plain);
  if (sealed) remember(sealed, plain);
  return sealed;
}

// ---------------------------------------------------------------------------- remember on this device

const DB = "terabithia-lock";
const STORE = "keys";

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

export async function rememberOnDevice(userId: string, k: CryptoKey) {
  try {
    await tx("readwrite", (s) => s.put(k, userId));
  } catch {
    // Private windows can refuse storage; unlocking just won't be remembered.
  }
}

export async function rememberedKey(userId: string): Promise<CryptoKey | null> {
  try {
    const k = await tx<CryptoKey | undefined>("readonly", (s) => s.get(userId));
    return k instanceof CryptoKey ? k : null;
  } catch {
    return null;
  }
}

/** Forget every remembered key on this device (Leave, the login page, "Lock now"). */
export async function forgetDevice() {
  try {
    await tx("readwrite", (s) => s.clear());
  } catch {
    // nothing stored
  }
}
