# DSP-202612-0011 — RETURNED QUANTITY RECONCILIATION

**Staging Database:** `mother-company-delar-staging`  
**Dispatch:** `DSP-202612-0011` (`status: "PARTIALLY_DELIVERED"`)  
**Order:** `o2` (`SO-PWA-1797314749706-2`, `_id: 6b20d8be64d887e31a3c6585`)  
**Status:** `PASS (Reconciled)`

---

## 1. Observed Staging Records

- **Order `o2` Quantities:** Ordered `5`, Loaded `5`, Delivered `3`, Returned `1`, Damaged `1`.
- **Dispatch `inTransit` (`bal.stockInTransit`):** `5` units total (`o1`: `0`, `o2`: `0`, `o3` failed: `5`).
- **Inventory Balance (`InventoryBalance`):** `onHand: 31`, `reserved: 6`, `available: 25`, `inTransit: 5`, `damaged: 1`.
- **Stock Movements (`6` records):**
  - `3 × dispatch_load` (`+5` each = `15` loaded into `stockInTransit`)
  - `STK-FUL-202612-9184` (`-5`, `40->35`, `15->10`, `o1` delivered)
  - `STK-FUL-202612-2125` (`-3`, `35->32`, `10->7`, `o2` delivered)
  - `STK-DMG-202612-4916` (`-1`, `32->31`, `7->6`, `o2` damaged)
- **Sales Return Record (`salesreturns`):**
  - `SRT-202612-6600` (`_id: 6b20d8d09ef789dc65124eec`)
  - `orderId: 6b20d8be64d887e31a3c6585` (`o2`)
  - `status: "pending"`, `restocked: false`
  - `items[0]`: `returnedQuantity: 1`, `condition: "good"`, `restockEligible: true`, `refundAmount: 150`

---

## 2. Findings & Answers

1. **Where the returned `1` unit currently exists:** In pending return quarantine (`SalesReturn SRT-202612-6600`, `status: "pending"`, `restocked: false`) and still counted within warehouse `onHand: 31` / `reserved: 6` (`5` for `o3` + `1` for `o2` pending return) so it is **not** counted in `available: 25`.
2. **Whether it was returned to sellable warehouse stock:** No — per `DispatchService.ts` line 649, doorstep returns are quarantined pending warehouse inspection/approval and do not automatically become sellable stock.
3. **Whether it remains in transit:** No. `DispatchService.recordDeliveries()` (line 643) explicitly decremented `bal.stockInTransit` by `returnedQty` (`-1`). The `inTransit: 5` belongs exclusively to failed stop `o3`.
4. **Whether a return movement exists under another type:** No `StockMovement` is created at doorstep return; the `SalesReturn` (`SRT-202612-6600`) is the authoritative pending-inspection record until warehouse inspection/approval (`SalesReturn` approve/inspect/restock).
5. **Replay safety:** Replaying the delivery operation is blocked by `DeliverySyncOperation` unique idempotency (`clientOperationId`) and stop status guards, preventing duplicate `SalesReturn` or `StockMovement` creation.
