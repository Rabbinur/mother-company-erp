# Bulk Trip Assignment Audit (`AREA_PLANNING_E2E_2026_12_15_001`)

**Status:** **PASS**

---

## 1. Transaction & Validation Design
- `OrderPlanningService.bulkCreateTrip()` executes inside `DispatchService.withTx()` (MongoDB transaction session):
  1. Checks `idempotencyKey` before and inside transaction + handles `E11000` duplicate-key races.
  2. Revalidates every order server-side: same `businessId`, same `dealershipId`, same `warehouseId`, `CONFIRMED` status, no active `dispatchId`, valid customer & delivery address, matching `deliveryArea`.
  3. Validates driver (`active`, `!isDeleted`, same business, dealership membership/ownership, no active trip conflict) and vehicle (`active`, same business, dealership compatibility, no active trip conflict).
  4. Verifies authoritative `InventoryBalance.onHandQuantity >= requiredQty` across all selected orders.
  5. Creates `Dispatch` (`READY_FOR_DISPATCH`) and atomically binds orders via `Order.updateMany({ _id: { $in: orderObjIds }, $or: [{ dispatchId: { $exists: false } }, { dispatchId: null }] }, { $set: { dispatchId: dispatch._id, deliveryArea } })`, verifying `modifiedCount === orderObjIds.length`.
  6. Writes `AuditLog` (`BULK_TRIP_CREATED`; or `BULK_TRIP_FAILED` on failure).

## 2. Live Staging & Unit Evidence
- **Bulk Trip Creation:** `3` Phulpur orders assigned to `1` trip (`HTTP 201`, `bulkCreateOrderCount: 3`).
- **Rejections:** Cross-dealership (`HTTP 400`), mixed-area (`HTTP 400`), duplicate assignment (`HTTP 400`), driver active conflict (unit test), insufficient ERP stock (unit test), post-`LOADED` reassignment (unit test).
- **Unstarted Cancellation:** `POST /api/v1/delivery/dispatches/[id]/cancel` returned `HTTP 200`, unbound all `3` orders (`ordersUnboundCount: 3`).
