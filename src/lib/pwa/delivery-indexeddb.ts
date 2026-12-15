"use client";

export type SyncOpStatus = "Pending" | "Uploading" | "Synced" | "Failed" | "Needs Review";

export interface QueuedDeliveryOperation {
  clientOperationId: string;
  idempotencyKey: string;
  operationType:
    | "trip_start"
    | "stop_deliver"
    | "stop_fail"
    | "stop_proof"
    | "stop_collection"
    | "stop_return"
    | "stop_damage";
  dispatchId: string;
  orderId?: string;
  payloadVersion: number;
  clientCreatedAt: string;
  status: SyncOpStatus;
  conflictReason?: string;
  payload: Record<string, any>;
}

const DB_NAME = "mc_erp_delivery_pwa_v1";
const DB_VERSION = 1;
const STORES = {
  TRIPS: "cached_trips",
  STOPS: "cached_stops",
  ACTIONS: "pending_actions",
  META: "sync_metadata",
} as const;

export const DELIVERY_PWA_STORAGE_ERROR_EVENT = "delivery-pwa:storage-error";

export class IndexedDbStorageError extends Error {
  readonly code: "QUOTA_EXCEEDED" | "STORAGE_UNAVAILABLE" | "STORAGE_ERROR";
  readonly userMessage: string;
  readonly recoveryGuidance: string;

  constructor(
    code: "QUOTA_EXCEEDED" | "STORAGE_UNAVAILABLE" | "STORAGE_ERROR",
    message: string,
    userMessage: string,
    recoveryGuidance: string
  ) {
    super(message);
    this.name = "IndexedDbStorageError";
    this.code = code;
    this.userMessage = userMessage;
    this.recoveryGuidance = recoveryGuidance;
  }
}

export function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const anyErr = err as { name?: string; code?: number; message?: string };
  return (
    anyErr.name === "QuotaExceededError" ||
    anyErr.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
    anyErr.code === 22 ||
    anyErr.code === 1014 ||
    Boolean(anyErr.message && /quota/i.test(anyErr.message))
  );
}

export function toIndexedDbStorageError(err: unknown): IndexedDbStorageError {
  if (err instanceof IndexedDbStorageError) return err;
  if (isQuotaExceededError(err)) {
    return new IndexedDbStorageError(
      "QUOTA_EXCEEDED",
      (err as Error)?.message || "IndexedDB storage quota exceeded",
      "Device offline storage is full. Your existing pending deliveries and proofs have been preserved and will NOT be deleted.",
      "Connect to the internet and tap Sync to upload pending actions, or free up device storage before capturing new photos."
    );
  }
  return new IndexedDbStorageError(
    "STORAGE_ERROR",
    (err as Error)?.message || "IndexedDB storage operation failed",
    "Unable to write to offline storage. Existing pending actions remain untouched.",
    "Try again or tap Sync when online."
  );
}

function notifyStorageError(storageErr: IndexedDbStorageError): void {
  if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
    window.dispatchEvent(
      new CustomEvent(DELIVERY_PWA_STORAGE_ERROR_EVENT, { detail: storageErr })
    );
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(
        new IndexedDbStorageError(
          "STORAGE_UNAVAILABLE",
          "IndexedDB unavailable",
          "Offline storage is unavailable in this browser session.",
          "Ensure private browsing restrictions are disabled or use a supported browser."
        )
      );
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORES.TRIPS)) {
        db.createObjectStore(STORES.TRIPS, { keyPath: "_id" });
      }
      if (!db.objectStoreNames.contains(STORES.STOPS)) {
        db.createObjectStore(STORES.STOPS, { keyPath: "key" });
      }
      if (!db.objectStoreNames.contains(STORES.ACTIONS)) {
        db.createObjectStore(STORES.ACTIONS, { keyPath: "clientOperationId" });
      }
      if (!db.objectStoreNames.contains(STORES.META)) {
        db.createObjectStore(STORES.META, { keyPath: "key" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function withStore<T>(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T> | void
): Promise<T> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const req = fn(store);
    let result: T;
    if (req) {
      req.onsuccess = () => {
        result = req.result;
      };
      req.onerror = () => {
        const storageErr = toIndexedDbStorageError(req.error);
        notifyStorageError(storageErr);
        reject(storageErr);
      };
    }
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => {
      const storageErr = toIndexedDbStorageError(tx.error);
      notifyStorageError(storageErr);
      reject(storageErr);
    };
    tx.onabort = () => {
      const storageErr = toIndexedDbStorageError(tx.error);
      notifyStorageError(storageErr);
      reject(storageErr);
    };
  });
}

export async function saveCachedBootstrap(snapshot: {
  syncedAt: string;
  driver: { userId: string; name: string; phone?: string; role: string };
  trips: any[];
  activeTripDetails: any[];
}) {
  const db = await openDb();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORES.TRIPS, STORES.STOPS, STORES.META], "readwrite");
    const tripStore = tx.objectStore(STORES.TRIPS);
    const stopStore = tx.objectStore(STORES.STOPS);
    const metaStore = tx.objectStore(STORES.META);

    tripStore.clear();
    stopStore.clear();

    const detailMap = new Map<string, any>();
    for (const d of snapshot.activeTripDetails || []) {
      detailMap.set(String(d._id), d);
      for (const s of d.stops || []) {
        stopStore.put({ key: `${d._id}:${s.orderId}`, dispatchId: d._id, ...s });
      }
    }
    for (const t of snapshot.trips || []) {
      tripStore.put(detailMap.get(String(t._id)) || t);
    }

    // Never store auth tokens or passwords in IndexedDB
    metaStore.put({
      key: "sync_state",
      lastSyncAt: snapshot.syncedAt,
      driverId: snapshot.driver.userId,
      driverName: snapshot.driver.name,
      driverRole: snapshot.driver.role,
    });

    tx.oncomplete = () => resolve();
    tx.onerror = () => {
      const storageErr = toIndexedDbStorageError(tx.error);
      notifyStorageError(storageErr);
      reject(storageErr);
    };
    tx.onabort = () => {
      const storageErr = toIndexedDbStorageError(tx.error);
      notifyStorageError(storageErr);
      reject(storageErr);
    };
  });
}

export async function getCachedTrips(): Promise<any[]> {
  return (await withStore(STORES.TRIPS, "readonly", (s) => s.getAll())) || [];
}

export async function getCachedTripById(dispatchId: string): Promise<any | null> {
  return (await withStore(STORES.TRIPS, "readonly", (s) => s.get(dispatchId))) || null;
}

export async function getSyncMeta(): Promise<any | null> {
  return (await withStore(STORES.META, "readonly", (s) => s.get("sync_state"))) || null;
}

export async function enqueuePendingAction(op: QueuedDeliveryOperation): Promise<void> {
  await withStore(STORES.ACTIONS, "readwrite", (s) => s.put(op));
}

export async function listPendingActions(): Promise<QueuedDeliveryOperation[]> {
  const all = ((await withStore(STORES.ACTIONS, "readonly", (s) => s.getAll())) ||
    []) as QueuedDeliveryOperation[];
  return all.sort((a, b) => a.clientCreatedAt.localeCompare(b.clientCreatedAt));
}

export async function updatePendingActionStatus(
  clientOperationId: string,
  status: SyncOpStatus,
  conflictReason?: string
): Promise<void> {
  const all = await listPendingActions();
  const item = all.find((x) => x.clientOperationId === clientOperationId);
  if (!item) return;
  item.status = status;
  if (conflictReason !== undefined) item.conflictReason = conflictReason;
  await withStore(STORES.ACTIONS, "readwrite", (s) => s.put(item));
}
