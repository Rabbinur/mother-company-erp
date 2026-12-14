# Inventory & Accounting Regression Report

**Execution Tag:** `AREA_PLANNING_E2E_2026_12_15_001`  
**Database:** `mother-company-delar-staging`  
**Status:** **PASS**

---

## 1. Inventory Non-Mutation During Planning & Assignment
- Before bulk trip creation: `onHandQuantity: 50`, `reservedQuantity: 20`, `stockInTransit: 0`.
- After `POST /api/v1/delivery/dispatches/bulk-create` (`HTTP 201`, `3` orders): `onHandQuantity: 50`, `reservedQuantity: 20`, `stockInTransit: 0` (existing reservations respected; no premature deduction or in-transit custody transfer; physical loading remains exclusively in `DispatchService.loadDispatch()`).
- After `POST /api/v1/delivery/dispatches/[id]/cancel` (`HTTP 200`): `onHandQuantity: 50`, `reservedQuantity: 20`, `stockInTransit: 0`.

## 2. Accounting Non-Mutation During Planning & Assignment
- `journalsAfterCreate`: **`0`** `JournalEntry` documents created during order planning, bulk trip creation, or unstarted cancellation.
- **Full Regression Suite:** All `278/278` automated tests (including manual `costPrice` snapshots, partial delivery COGS, `DeliveryCollection` idempotency, `JournalEntry` balancing, and variance approval) passed with `0` failures.
