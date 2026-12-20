import type { DemoFile } from "./RegistryDemoContext";

const DATABASE_NAME = "umma-registry-import-history";
const STORE_NAME = "batches";

export type ImportBatchSnapshot = {
  id: string;
  before: DemoFile[];
  after: DemoFile[];
};

function openBatchDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    if (!("indexedDB" in globalThis)) { reject(new Error("This browser does not support import history.")); return; }
    const request = indexedDB.open(DATABASE_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) request.result.createObjectStore(STORE_NAME, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open import history."));
  });
}

export async function saveImportSnapshot(snapshot: ImportBatchSnapshot) {
  const database = await openBatchDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, "readwrite");
      transaction.objectStore(STORE_NAME).put(snapshot);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("Could not save the import snapshot."));
      transaction.onabort = () => reject(transaction.error ?? new Error("Import snapshot was cancelled."));
    });
  } finally { database.close(); }
}

export async function readImportSnapshot(id: string) {
  const database = await openBatchDatabase();
  try {
    return await new Promise<ImportBatchSnapshot | undefined>((resolve, reject) => {
      const request = database.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).get(id);
      request.onsuccess = () => resolve(request.result as ImportBatchSnapshot | undefined);
      request.onerror = () => reject(request.error ?? new Error("Could not read the import snapshot."));
    });
  } finally { database.close(); }
}
