# DELIVERY PWA — INDEXEDDB STORAGE QUOTA REPORT

**Target:** `src/lib/pwa/delivery-indexeddb.ts`, `src/components/delivery-man/DeliveryManShell.tsx`  
**Status:** `PASS`

---

## 1. Remediation Implemented

- Added `IndexedDbStorageError`, `isQuotaExceededError()`, `toIndexedDbStorageError()`, and `DELIVERY_PWA_STORAGE_ERROR_EVENT` in `src/lib/pwa/delivery-indexeddb.ts`.
- Explicitly detects `QuotaExceededError` (`name === "QuotaExceededError"`, `NS_ERROR_DOM_QUOTA_REACHED`, `code === 22`, `code === 1014`, or `/quota/i` message) on IndexedDB request/transaction `onerror` and `onabort`.
- Rejects with structured `IndexedDbStorageError` (`code: "QUOTA_EXCEEDED"`):
  - `userMessage`: `"Device offline storage is full. Your existing pending deliveries and proofs have been preserved and will NOT be deleted."`
  - `recoveryGuidance`: `"Connect to the internet and tap Sync to upload pending actions, or free up device storage before capturing new photos."`
- Dispatches `delivery-pwa:storage-error` so `DeliveryManShell.tsx` renders a dismissible `role="alert"` banner with `userMessage` and `recoveryGuidance`.
- **Non-destructive guarantee:** IndexedDB stores are never cleared and existing pending delivery or proof operations are never deleted.

---

## 2. Automated Test Evidence

Verified in `tests/phase2-delivery-man-pwa.test.mjs` (`7/7` pass):
- Simulated `QuotaExceededError` while enqueueing a new proof operation rejected with `IndexedDbStorageError` (`code === "QUOTA_EXCEEDED"`), dispatched `DELIVERY_PWA_STORAGE_ERROR_EVENT`, and preserved the previously stored `op_mutex_1` pending operation in `pending_actions` (`length === 1`).
