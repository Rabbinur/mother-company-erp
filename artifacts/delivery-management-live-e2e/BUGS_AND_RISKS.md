# Delivery Management Bugs & Risks

## BLOCKER (Must Fix Before Production)

1. **Non-Atomic Inventory Deduction in `DispatchService.recordDeliveries` (`src/services/DispatchService.ts:458-575`)**
   - **Evidence:** On `task-10708`, `order.save()` threw `Order validation failed`, yet `InventoryBalance` was already decremented (`100 -> 90`) and `STK-FUL-202612-1524` was persisted. Retrying deducted another `10` units (`90 -> 80`), leaving `onHandQuantity: 73` instead of `83`.
   - **Fix:** Wrap `recordDeliveries` (and `loadDispatch` / `closeAndReconcileDispatch`) in a MongoDB `ClientSession` transaction with rollback on any error.

2. **Cross-Dealership Isolation Bypass (`src/app/api/v1/delivery/dispatches/route.ts:22,44-78`)**
   - **Evidence:** Dealership A Admin (`dealership_admin`) queried `?dealershipId=<dlrBId>` (`HTTP 200`) and created dispatch `6b200cee91f26999021e7edf` containing Dealership B's order `ORD-DELIV-B1-6695` (`HTTP 201`). `[id]/load`, `[id]/start`, `[id]/deliveries`, `[id]/close` also lack `businessId`/`dealershipId` ownership checks.
   - **Fix:** Enforce server-side `user.dealershipId` scoping (ignoring/rejecting client `?dealershipId` overrides for dealership-scoped roles) and verify dispatch/order ownership on every `[id]/*` route.

3. **RBAC & Idempotency Failure on `/close` (`src/app/api/v1/delivery/dispatches/[id]/close/route.ts`, `DispatchService.ts:607-620`)**
   - **Evidence:** `delivery_staff` driver called `POST /api/v1/delivery/dispatches/6b1f9fe291f26999021e7ecb/close` on an already-closed dispatch and received `HTTP 200`, overwriting `reconciledBy` and writing a duplicate `DISPATCH_RECONCILED` audit log.
   - **Fix:** Restrict `/close` to authorized manager/admin roles and reject already-reconciled dispatches (`if (dispatch.completedAt || dispatch.reconciliation?.reconciledAt)` -> `409`).

4. **Silent Accounting Failure & Missing Partial Delivery / Cash Receipt Accounting (`DispatchService.ts:553-574`)**
   - **Evidence:** `journalSummaries: []` (`0` GL entries for `ORD-DELIV-A1-6695` and `ORD-DELIV-A2-6695`) and `paidAmount: 0` despite `cashCollected: 4000`.
   - **Fix:** Surface/fail transaction on GL posting errors, post proportional revenue/COGS on `partially_delivered`, and create `Payment`/`DeliveryCollection` + cash receipt GL entries when cash is collected/deposited.

## HIGH

5. **Mobile Layout Broken (`+143px` to `+235px` Horizontal Overflow at `360px` & `390px`)**
   - **Evidence:** `screenshots/11_mobile_360.png` — fixed desktop sidebar (`w-64`) does not collapse into a mobile drawer, breaking `/delivery`, `/delivery/dispatches/[id]`, and `/delivery/reconciliation` on smartphones.

6. **Damaged & Returned Stock Not Reconciled in `InventoryBalance` (`DispatchService.ts:452-542,628-680`)**
   - **Evidence:** `damagedQuantity: 1` was recorded on Stop 2, but `InventoryBalance.damagedQuantity` stayed `0`, and `closeAndReconcileDispatch` only clears `undelivered` (`loaded - (delivered + returned + damaged)`) from `stockInTransit`.

7. **Missing Stock Over-Loading Guard & Concurrency Lock in `loadDispatch`**
   - `loadDispatch` does not check `qtyToLoad <= bal.onHandQuantity` or use an atomic status transition (`findOneAndUpdate`).

## MEDIUM

8. **Delivery Proof Fields Not Implemented (`StopDeliveryModal.tsx`)**
   - GPS coordinates, customer signature, and delivery photo upload are not implemented (only an unused `deliveryProof?: string` field exists on `DispatchOrderStop`).

9. **Cash Variance Accepted Without Approval**
   - `closeAndReconcileDispatch` accepted `cashDifference: -200` without requiring an approval workflow or mandatory discrepancy reason.
