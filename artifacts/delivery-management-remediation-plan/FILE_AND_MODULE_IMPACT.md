# File and Module Impact Map

| File / Module | Issue / Scope | Strategy |
|---|---|---|
| `src/services/DispatchService.ts` | Non-atomic writes, missing `onHandQuantity` load guard, missing damaged/returned custody updates, missing partial/cash GL hooks, duplicate close, missing variance notes | Wrap `loadDispatch`, `recordDeliveries`, `closeAndReconcileDispatch` in `withTx` MongoDB sessions; enforce invariants & idempotency |
| `src/services/AccountingService.ts` | `E11000` `journalNumber_1` collision across businesses | Use global counter key `je_global_${ym}` + collision check in `generateJournalNumber()` |
| `src/lib/auth/delivery-auth.ts` | Missing centralized delivery RBAC & dealership guard | Define `DISPATCH_MANAGER_ROLES`, `DISPATCH_CLOSE_ROLES`, `DISPATCH_FIELD_ROLES`, `authorizeDispatchAccess()` |
| `src/app/api/v1/delivery/dispatches/route.ts` | Client `dealershipId` override & unverified `orderIds` ownership | Enforce server-scoped `dealershipId`, `deliverymanId` for drivers, and `Order` ownership on `POST` |
| `src/app/api/v1/delivery/dispatches/[id]/{load,start,deliveries,close,cancel,returns}/route.ts` | Missing role & dealership/driver ownership checks | Enforce `authorizeDispatchAccess()` per route |
| `src/components/layout/{AppShell,Sidebar,Header}.tsx` | Mobile `+143px`–`+235px` horizontal overflow | Responsive `md:pl-64` + slide-over mobile drawer with hamburger toggle |
| `src/components/delivery/StopDeliveryModal.tsx` | Missing delivery proof, GPS, signature, photo capture | Add `deliveryProof` field (immediate) + GPS/signature/photo upload (Phase 5) |
| `src/models/Dispatch.ts` | Proof metadata & variance approval fields | Add optional `gpsCoordinates`, `signatureUrl`, `photoUrl`, `varianceApprovedBy` in Phase 4/5 |
| `src/services/delivery/FieldSalesDeliveryService.ts` | Future Area-wise Order Planning & Delivery Man PWA sync | Sync order/dispatch status back to FSMS without duplicating inventory ownership |
