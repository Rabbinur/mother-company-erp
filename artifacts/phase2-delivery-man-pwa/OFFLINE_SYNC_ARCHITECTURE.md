# Phase 2D — Offline-First Synchronization Architecture

**Storage Engine:** Browser IndexedDB (`mc_erp_delivery_pwa_v1` via [`src/lib/pwa/delivery-indexeddb.ts`](file:///D:/own/Delear%20Project/mother-company-erp/src/lib/pwa/delivery-indexeddb.ts)) + Service Worker ([`public/sw-delivery-man.js`](file:///D:/own/Delear%20Project/mother-company-erp/public/sw-delivery-man.js)) + Sync Engine ([`src/lib/pwa/delivery-sync-engine.ts`](file:///D:/own/Delear%20Project/mother-company-erp/src/lib/pwa/delivery-sync-engine.ts))

---

## 1. Local Storage & Security Boundaries
- **Stores:** `cached_trips`, `cached_stops`, `pending_actions`, `sync_metadata`.
- **No Plaintext Credentials:** Neither passwords nor JWT tokens are stored in IndexedDB; authentication uses existing HTTP-only `mc_erp_token` cookies.
- **Bounded Bootstrap:** `GET /api/v1/delivery-man/sync/bootstrap` downloads only the authenticated driver's assigned trips (`limit: 20`) and stops without `costPrice` or other drivers' records.

## 2. Dependency Order & Conflict Handling
- Operations upload in strict priority order: `trip_start (1) → stop_proof (2) → stop_deliver/stop_fail (3) → collections/returns/damage (4)`.
- Server (`DeliverySyncOperation`) checks `clientOperationId` uniqueness (`{ driverId, clientOperationId }`) and detects conflicts:
  - Trip reassigned while offline → `Needs Review` (`CONFLICT: Trip was reassigned...`).
  - Trip cancelled while offline → `Needs Review` (`CONFLICT: Trip was cancelled...`).
  - Stop already completed on server → `Needs Review`.
  - Session expired (`401`/`403`) → preserves queue as `Failed` for re-login retry.
- **Browser Limitation Documented:** Background Sync API is not uniformly supported across iOS/Android WebViews, so the PWA triggers sync on `online` events, `visibilitychange` (app resume), and an explicit **Sync** button in the top bar.
