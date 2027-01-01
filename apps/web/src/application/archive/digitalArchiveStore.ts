export type DigitalArchiveDocument = {
  id: string;
  fileNo: string;
  partCode: string;
  fileName: string;
  mimeType: "application/pdf";
  sizeBytes: number;
  uploadedAt: string;
  uploadedBy: string;
  locationAtUpload?: string;
  volumeNumber?: number;
  blob: Blob;
};

const databaseName = "umma-registry-demo-digital-archive";
const storeName = "documents";
const archiveKey = (value: string) => value.trim().toUpperCase();

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(new Error("This browser does not support local archive storage."));
      return;
    }
    const request = window.indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(storeName)) database.createObjectStore(storeName, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open the local archive."));
    request.onblocked = () => reject(new Error("Close other UMMA Registry tabs and try again."));
  });
}

export async function listDigitalArchiveDocuments(): Promise<DigitalArchiveDocument[]> {
  const database = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const request = database.transaction(storeName, "readonly").objectStore(storeName).getAll();
      request.onsuccess = () => resolve((request.result as DigitalArchiveDocument[]).sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt)));
      request.onerror = () => reject(request.error ?? new Error("Could not read the local archive."));
    });
  } finally {
    database.close();
  }
}

export async function saveDigitalArchiveDocument(document: DigitalArchiveDocument): Promise<void> {
  const database = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(storeName, "readwrite");
      const store = transaction.objectStore(storeName);
      const existingRequest = store.getAll();
      let duplicatePart = false;
      existingRequest.onsuccess = () => {
        const existing = existingRequest.result as DigitalArchiveDocument[];
        duplicatePart = existing.some((item) => archiveKey(item.fileNo) === archiveKey(document.fileNo)
          && (item.volumeNumber ?? 1) === (document.volumeNumber ?? 1)
          && archiveKey(item.partCode) === archiveKey(document.partCode));
        if (duplicatePart) {
          transaction.abort();
          return;
        }
        store.add(document);
      };
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(duplicatePart ? new Error("A PDF is already indexed for this file, volume, and part. Open that copy instead of adding another.") : transaction.error ?? new Error("Could not save the digital copy."));
      transaction.onabort = () => reject(duplicatePart ? new Error("A PDF is already indexed for this file, volume, and part. Open that copy instead of adding another.") : transaction.error ?? new Error("The browser storage quota may be full."));
    });
  } finally {
    database.close();
  }
}

export function openDigitalArchiveDocument(file: DigitalArchiveDocument, download = false) {
  const objectUrl = URL.createObjectURL(file.blob);
  const link = window.document.createElement("a");
  link.href = objectUrl;
  link.rel = "noopener noreferrer";
  if (download) link.download = file.fileName;
  else link.target = "_blank";
  window.document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 5 * 60 * 1000);
}
