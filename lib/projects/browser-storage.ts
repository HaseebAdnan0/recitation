"use client";

// Audio and video files a user added to a project, kept in IndexedDB.

const DB_NAME = "ayahtv";
const STORE = "project-files";

let database: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch((err) => {
    database = null;
    throw err;
  });
  return database;
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const transaction = (await openDatabase()).transaction(STORE, mode);
  const request = action(transaction.objectStore(STORE));
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error);
    transaction.onerror = () => reject(transaction.error);
  });
}

export async function readFile(key: string): Promise<Blob | undefined> {
  return run<Blob | undefined>("readonly", (store) => store.get(key));
}

export async function writeFile(key: string, file: Blob): Promise<void> {
  await run("readwrite", (store) => store.put(file, key));
}

/** Delete every file whose key starts with `prefix`. */
export async function removeFiles(prefix: string): Promise<void> {
  await run("readwrite", (store) => store.delete(IDBKeyRange.bound(prefix, `${prefix}\uffff`)));
}
