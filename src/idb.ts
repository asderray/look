export type ProjectSnapshot = {
  id: string;
  name: string;
  type: 'image' | 'video' | 'empty';
  updatedAt: number;
  data: unknown;
};

const DB_NAME = 'gfx-look-db';
const DB_VERSION = 2;
const STORES = ['projects', 'settings', 'customLuts', 'assets', 'autosaves', 'generatedLooks', 'favorites'] as const;
type StoreName = typeof STORES[number];

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const name of STORES) if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB failed'));
  });
}

async function tx<T>(storeName: StoreName, mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, mode);
    const req = run(transaction.objectStore(storeName));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
    transaction.oncomplete = () => db.close();
    transaction.onerror = () => reject(transaction.error ?? new Error('IndexedDB transaction failed'));
  });
}

export async function putRecord(store: StoreName, value: Record<string, unknown>): Promise<void> {
  await tx(store, 'readwrite', s => s.put(value));
}
export async function getRecord<T>(store: StoreName, id: string): Promise<T | undefined> {
  return tx(store, 'readonly', s => s.get(id)) as Promise<T | undefined>;
}
export async function getAllRecords<T>(store: StoreName): Promise<T[]> {
  return tx(store, 'readonly', s => s.getAll()) as Promise<T[]>;
}
export async function deleteRecord(store: StoreName, id: string): Promise<void> {
  await tx(store, 'readwrite', s => s.delete(id));
}
export async function clearStore(store: StoreName): Promise<void> {
  await tx(store, 'readwrite', s => s.clear());
}
export async function clearGfxLookStorage(): Promise<void> {
  const db = await openDb();
  await Promise.all(STORES.map(name => new Promise<void>((resolve, reject) => {
    const tr = db.transaction(name, 'readwrite');
    tr.objectStore(name).clear();
    tr.oncomplete = () => resolve();
    tr.onerror = () => reject(tr.error);
  })));
  db.close();
}
export async function estimateStorage(): Promise<{ usage: number; quota: number }> {
  if (!navigator.storage?.estimate) return { usage: 0, quota: 0 };
  const result = await navigator.storage.estimate();
  return { usage: result.usage ?? 0, quota: result.quota ?? 0 };
}
export async function requestPersistentStorage(): Promise<boolean> {
  return navigator.storage?.persist ? navigator.storage.persist() : false;
}
