# Root Cause Analysis (`DELIVERY_LIVE_E2E_2026_12_14_001`)

## 1. Non-Atomic Delivery Fulfillment (`-10` On-Hand Discrepancy)
- **Observed Evidence:** `STK-FUL-202612-1524` (`-10`) committed on Run 1 even though `Order.save()` threw `Order validation failed: source: 'erp_manual' is not a valid enum value`. Run 2 deducted `-10` again (`STK-FUL-202612-4232`), leaving `onHandQuantity: 73` instead of `83`.
- **Root Cause:** `DispatchService.recordDeliveries()` executed `InventoryBalance.save()`, `StockMovement.create()`, `SalesReturn.create()`, `Order.save()`, and `Dispatch.save()` sequentially without a shared MongoDB `ClientSession` transaction, and lacked a per-stop idempotency guard (`orderStop.status === "delivered"`).

## 2. Warehouse-to-Van Over-Loading & Concurrency
- **Observed Evidence:** `DispatchService.loadDispatch()` incremented `stockInTransit` without checking `qtyToLoad <= bal.onHandQuantity` or locking `dispatch.status` atomically.
- **Root Cause:** Missing stock ceiling validation and transaction boundary in `loadDispatch()`.

## 3. Cross-Dealership Isolation Bypass (`200` / `201`) & Driver `/close` (`200`)
- **Observed Evidence:** Dealership A admin queried `?dealershipId=<dlrB>` (`200`) and created dispatch `6b200cee91f26999021e7edf` containing Dealership B's order `ORD-DELIV-B1-6695` (`201`). `delivery_staff` driver called `/close` on an already-closed dispatch (`200`), overwriting `reconciledBy`.
- **Root Cause:** `dispatches/route.ts` trusted client `url.searchParams.get("dealershipId")`, `POST` lacked `order.dealershipId` ownership validation, `[id]/*` routes lacked role & dealership checks, and `closeAndReconcileDispatch()` did not check `completedAt || reconciliation?.reconciledAt`.

## 4. Silent GL Failure (`0` Journals) & Missing Partial/Cash Accounting
- **Observed Evidence:** `journalentries` had `0` rows for `ORD-DELIV-A1-6695` (`FULFILLED`) and `ORD-DELIV-A2-6695` (`PARTIALLY_FULFILLED`), and `Order.paidAmount` stayed `0` despite `cashCollected: 4000`.
- **Root Cause:**
  1. `AccountingService.generateJournalNumber()` used per-business counter keys (`je_${businessId}_${ym}`) against a globally unique `journalNumber_1` index, throwing `E11000` on `JE-202612-0001`.
  2. `DispatchService.recordDeliveries()` wrapped `recordSalesFulfillment()` in `try { ... } catch { console.error(...) }`, passed undefined `(dispatch as any).dealershipId`, skipped `partially_delivered`, and never updated `Order.paidAmount` or called `recordCustomerPayment()`.

## 5. Damaged Stock Not Reflected in `InventoryBalance`
- **Observed Evidence:** Stop 2 recorded `damagedQuantity: 1`, but `InventoryBalance.damagedQuantity` stayed `0`.
- **Root Cause:** `recordDeliveries()` only updated `InventoryBalance` when `deliveredQty > 0` and ignored `damagedQty` and `returnedQty` custody updates.

## 6. Mobile Layout Overflow (`+143px` to `+235px`) & Proof Gaps
- **Observed Evidence:** `11_mobile_360.png` showed the fixed `w-64` sidebar (`Sidebar.tsx`) and `pl-64` (`AppShell.tsx`) never collapsing below `768px`. `StopDeliveryModal.tsx` had no GPS, signature, or photo capture UI.
