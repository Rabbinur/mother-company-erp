# Phase 2 — Delivery Man Mobile PWA Architecture Report

**Project:** Mother Company ERP  
**Audit Date:** 2026-12-15  
**Scope:** Pre-Implementation Architecture Audit for Delivery Man Mobile PWA

---

## 1. Existing Components Audited
1. **Authentication & RBAC:**
   - [`src/lib/auth/jwt.ts`](file:///D:/own/Delear%20Project/mother-company-erp/src/lib/auth/jwt.ts), [`src/lib/auth/session.ts`](file:///D:/own/Delear%20Project/mother-company-erp/src/lib/auth/session.ts), [`src/lib/auth/delivery-auth.ts`](file:///D:/own/Delear%20Project/mother-company-erp/src/lib/auth/delivery-auth.ts) (`verifyDeliveryAuthContext()`, `authorizeDispatchAccess()`, `DISPATCH_FIELD_ROLES`).
   - [`src/proxy.ts`](file:///D:/own/Delear%20Project/mother-company-erp/src/proxy.ts): Protects SSR routes via `mc_erp_token` cookie. **Finding:** Currently redirects all unauthenticated routes to `/login`; must add `/delivery-man/login` to `PUBLIC_PATHS` and redirect `/delivery-man/*` to `/delivery-man/login`.
   - [`src/components/layout/AppShell.tsx`](file:///D:/own/Delear%20Project/mother-company-erp/src/components/layout/AppShell.tsx): Renders ERP Sidebar/Header and redirects on `useGetMeQuery` error. **Finding:** Must bypass ERP Sidebar/Header for `/delivery-man/*` and avoid redirecting on offline network failures.
2. **Browser Permissions (`next.config.ts`):**
   - [`next.config.ts`](file:///D:/own/Delear%20Project/mother-company-erp/next.config.ts#L27) sets `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()` globally. **Critical Finding:** Must override `/delivery-man/:path*` to `camera=(self), geolocation=(self)` so GPS and camera proof work in Android Chrome / installed PWA.
3. **Dispatch, Inventory & Accounting:**
   - [`Dispatch.ts`](file:///D:/own/Delear%20Project/mother-company-erp/src/models/Dispatch.ts) & [`DispatchService.ts`](file:///D:/own/Delear%20Project/mother-company-erp/src/services/DispatchService.ts): Authoritative trip lifecycle (`READY_FOR_DISPATCH → LOADED → IN_TRANSIT → PARTIALLY_DELIVERED / DELIVERED / DELIVERY_FAILED`), `startDispatch()`, `recordDeliveries()`, `DeliveryCollection` idempotency, `StockMovement` + `InventoryBalance` transactions, and `AccountingService.recordSalesFulfillment()` / `recordCustomerPayment()`.
   - **Rule:** Delivery Man PWA never mutates `InventoryBalance` or `JournalEntry` directly; all mutations flow through `DispatchService` + `DeliveryManService`.

## 2. New Models & Extensions
1. **`Dealership.ts`:** Add optional `deliveryProofPolicy` (`requireGps`, `requireSignature`, `requirePhoto`, `requireAtLeastOne`, `allowGpsException`, `maxGpsAccuracyMeters`).
2. **`DeliveryProof.ts`:** Private proof storage model storing metadata (`businessId`, `dealershipId`, `dispatchId`, `orderId`, `driverId`, `proofType: "gps" | "signature" | "photo"`, `gps`, `mimeType`, `sizeBytes`, `binaryData` / base64-validated buffer, `exceptionReason`, `clientOperationId`, `capturedAt`) served strictly through authenticated `GET /api/v1/delivery-man/proofs/[id]` (never public URLs).
3. **`DeliverySyncOperation.ts`:** Server-side idempotency & conflict ledger (`clientOperationId` unique index per driver, `idempotencyKey`, `operationType`, `status: "synced" | "conflict" | "failed"`, `serverResult`, `conflictReason`).
4. **Driver-Scoped APIs (`/api/v1/delivery-man/*`):**
   - All routes enforce `requireAuth`, `delivery_staff` / `driver` role (or authorized manager read for proof viewing), `verifyDeliveryAuthContext()`, and strict `dispatch.deliverymanId === user.userId` ownership.
   - Responses explicitly sanitize out `costPrice`, `purchasePrice`, margins, and accounting journal internals.
5. **Offline-First IndexedDB Architecture:**
   - Native IndexedDB wrapper (`src/lib/pwa/delivery-indexeddb.ts`) with stores `cached_trips`, `cached_stops`, `pending_actions`, `pending_proofs`, `sync_metadata` (zero plaintext passwords or JWTs stored in IndexedDB).
   - Service Worker (`public/sw-delivery-man.js`) + `manifest.webmanifest` + sync engine (`src/lib/pwa/delivery-sync-engine.ts`) retrying on `online`, `visibilitychange`/focus, and manual Sync button.
