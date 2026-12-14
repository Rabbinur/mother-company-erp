# Inventory Movement Verification (`DELIVERY_REMEDIATION_VERIFY_2026_12_14_001`)

## Semantics Established
- **Order Confirmed:** `reservedQuantity += qty`, `availableQuantity -= qty`, `onHandQuantity` unchanged.
- **Dispatch Loaded (`/load`):** `onHandQuantity` unchanged (validated `qtyToLoad <= onHandQuantity`), `stockInTransit += qtyToLoad` (van custody), atomic `findOneAndUpdate` lock prevents concurrent double-loading.
- **Full / Partial Delivery (`/deliveries`):**
  - `deliveredQty`: `onHandQuantity -= deliveredQty`, `reservedQuantity -= deliveredQty`, `stockInTransit -= deliveredQty` (`sales_fulfillment`).
  - `damagedQty`: `damagedQuantity += damagedQty`, `onHandQuantity -= damagedQty`, `reservedQuantity -= damagedQty`, `stockInTransit -= damagedQty` (`damage`).
  - `returnedQty`: `stockInTransit -= returnedQty`, `reservedQuantity` stays held pending return inspection (`SalesReturn` `status: "pending"`).
- **Trip Close (`/close`):** `undelivered = loaded - (delivered + returned + damaged)`, `stockInTransit -= undelivered` (`undelivered_return`).
- **Invariant Verified:** $\text{Loaded } (10) = \text{Delivered } (5) + \text{Returned } (1) + \text{Damaged } (1) + \text{Undelivered } (3)$.

## Live Test Evidence (`verify_run_output.json`)
- Over-load (`999 > 60`): `HTTP 400` (0 mutation).
- Concurrent `/load` x3: `[400, 200, 400]`, `stockInTransit = 10` (no double increment).
- Failed `/deliveries` (`11 > 10`): `HTTP 400`, `onHand = 60, reserved = 10, inTransit = 10` (full rollback).
- Final `InventoryBalance`: `onHand: 54`, `reserved: 4`, `available: 50`, `damaged: 1`, `inTransit: 0`.
