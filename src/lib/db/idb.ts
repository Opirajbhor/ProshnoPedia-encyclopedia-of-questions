/**
 * Tiny promise wrapper around IndexedDB. No dependency, no schema magic.
 * Used for personal data (progress, attempts, bookmarks) and for caching
 * downloaded question data so reloads work without a network round-trip.
 */

const DB_NAME = "prep-platform"
const DB_VERSION = 1

export const STORES = {
  questionState: "questionState",
  bookmarks: "bookmarks",
  topicProgress: "topicProgress",
  notes: "notes",
  attempts: "attempts",
  settings: "settings",
  kv: "kv",
} as const

export type StoreName = (typeof STORES)[keyof typeof STORES]

let dbPromise: Promise<IDBDatabase> | null = null

function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is not available in this browser"))
      return
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      for (const store of Object.values(STORES)) {
        if (!db.objectStoreNames.contains(store)) {
          const keyPath = store === "questionState" ? "questionId" : store === "bookmarks" ? "questionId" : "id"
          db.createObjectStore(store, { keyPath })
        }
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error("Failed to open IndexedDB"))
  })
  return dbPromise
}

function run<T>(store: StoreName, mode: IDBTransactionMode, action: (objectStore: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDatabase().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const transaction = db.transaction(store, mode)
        const request = action(transaction.objectStore(store))
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error ?? new Error(`IndexedDB ${store} request failed`))
      }),
  )
}

export function idbGet<T>(store: StoreName, key: IDBValidKey): Promise<T | undefined> {
  return run<T | undefined>(store, "readonly", (objectStore) => objectStore.get(key) as IDBRequest<T | undefined>)
}

export function idbGetAll<T>(store: StoreName): Promise<T[]> {
  return run<T[]>(store, "readonly", (objectStore) => objectStore.getAll() as IDBRequest<T[]>)
}

export function idbPut<T>(store: StoreName, value: T): Promise<IDBValidKey> {
  return run<IDBValidKey>(store, "readwrite", (objectStore) => objectStore.put(value as unknown as object) as IDBRequest<IDBValidKey>)
}

export function idbPutMany<T>(store: StoreName, values: T[]): Promise<void> {
  return openDatabase().then(
    (db) =>
      new Promise<void>((resolve, reject) => {
        const transaction = db.transaction(store, "readwrite")
        const objectStore = transaction.objectStore(store)
        for (const value of values) objectStore.put(value as unknown as object)
        transaction.oncomplete = () => resolve()
        transaction.onerror = () => reject(transaction.error ?? new Error(`IndexedDB ${store} bulk write failed`))
      }),
  )
}

export function idbDelete(store: StoreName, key: IDBValidKey): Promise<void> {
  return run<undefined>(store, "readwrite", (objectStore) => objectStore.delete(key) as unknown as IDBRequest<undefined>).then(
    () => undefined,
  )
}

export function idbClear(store: StoreName): Promise<void> {
  return run<undefined>(store, "readwrite", (objectStore) => objectStore.clear() as unknown as IDBRequest<undefined>).then(
    () => undefined,
  )
}

export async function idbClearAll(): Promise<void> {
  for (const store of Object.values(STORES)) {
    if (store === "kv") continue
    await idbClear(store)
  }
}
