# Database & Ledger Reconciliation (`DELIVERY_LIVE_E2E_2026_12_14_001`)

**Database:** `mother-company-delar-staging` (Read-Only Inspection)  
**Primary Dispatch:** `DSP-202612-0001` (`6b1f9fe291f26999021e7ecb`)  
**Synthetic SKU:** `DELIV-E2E-26374` (`InventoryBalance`: `6b1f8212e848617bc77b251f`)

## 1. Inventory Reconciliation

| Metric | Expected | Observed in DB | Variance |
|---|---:|---:|---:|
| Initial On-Hand | `100` | `100` | `0` |
| Initial Reserved | `20` | `20` | `0` |
| Total Delivered (Stop 1: 10 + Stop 2: 7) | `17` | `17` | `0` |
| Expected Final On-Hand (`100 - 17`) | `83` | **`73`** | **`-10` (CRITICAL)** |
| Final Reserved | `0` | `0` | `0` |
| Final Damaged (`Stop 2 damagedQuantity = 1`) | `1` | **`0`** | **`-1` (HIGH)** |
| Final `stockInTransit` | `0` | `0` | `0` |

### Root Cause of `-10` On-Hand Variance (`StockMovement` Ledger)
1. `STK-LOAD-202612-1030` (`dispatch_load`): `+10` in-transit (`onHand: 100 -> 100`)
2. `STK-LOAD-202612-9515` (`dispatch_load`): `+10` in-transit (`onHand: 100 -> 100`)
3. `STK-FUL-202612-1524` (`sales_fulfillment`, **Run 1 failed on `Order.save()`**): `-10` (`onHand: 100 -> 90`, `reserved: 20 -> 10`) — **orphaned non-atomic deduction!**
4. `STK-FUL-202612-4232` (`sales_fulfillment`, **Run 2 Stop 1 retry**): `-10` (`onHand: 90 -> 80`, `reserved: 10 -> 0`)
5. `STK-FUL-202612-7928` (`sales_fulfillment`, **Run 2 Stop 2**): `-7` (`onHand: 80 -> 73`, `reserved: 0 -> 0`)

## 2. Sales Returns & Accounting Reconciliation

- **`SalesReturn`:** `1` record (`SRT-202612-7682`, `ORD-DELIV-A2-6695`, `returnedQuantity: 2`, `status: "pending"`, `restocked: false`, `refundAmount: 500`).
- **Orders:**
  - `ORD-DELIV-A1-6695`: `orderStatus: "FULFILLED"`, `fulfillmentStatus: "fulfilled"`, `grandTotal: 2500`, `paidAmount: 0`.
  - `ORD-DELIV-A2-6695`: `orderStatus: "PARTIALLY_FULFILLED"`, `fulfillmentStatus: "partially_fulfilled"`, `grandTotal: 2500`, `paidAmount: 0`.
- **Journal Entries (`journalentries`):** **`0` entries created** (`AccountingService.recordSalesFulfillment` failed inside non-throwing `try/catch`, and `partially_delivered` does not even call `AccountingService`).
- **Cash Reconciliation (`DSP-202612-0001`):** `totalCashCollected: 4000`, `cashDeposited: 3800`, `cashDifference: -200` (accepted without approval; `reconciledBy` overwritten on duplicate driver `/close` call).
- **Audit Logs:** `7` entries (`DISPATCH_CREATED`, `DISPATCH_LOADED`, `DISPATCH_STARTED`, `DISPATCH_DELIVERIES_RECORDED` x2, `DISPATCH_RECONCILED` x2).
