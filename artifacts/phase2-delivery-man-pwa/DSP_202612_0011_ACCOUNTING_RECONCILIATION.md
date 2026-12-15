# DSP-202612-0011 — ACCOUNTING RECONCILIATION (COLLECTION VS REVENUE)

**Staging Database:** `mother-company-delar-staging`  
**Dispatch:** `DSP-202612-0011`  
**Status:** `PASS (Reconciled)`

---

## 1. Chart of Accounts Mapping (Verified in `accounts` & `AccountingService.ts`)

| Code | Account Name | Type | Role |
|---|---|---|---|
| `1010` | Cash in Hand | `asset` | Cash collected from retailer |
| `1100` | Accounts Receivable | `asset` | Customer receivable recognized at delivery, cleared on cash receipt |
| `1200` | Inventory Asset | `asset` | Credited at saved `OrderItem.costPrice` on delivery |
| `4010` | Sales Revenue | `revenue` | Credited for delivered quantity × selling unit price |
| `5010` | Cost of Goods Sold (COGS) | `expense` | Debited for delivered quantity × saved `OrderItem.costPrice` |

---

## 2. Journal Entry & Collection Reconciliation

The accounting model cleanly separates **Revenue/COGS Recognition** (`sourceType: "sales_fulfillment"`) from **Cash Collection** (`sourceType: "customer_payment"`):

### Order `o1` (`SO-PWA-1797314749706-1` — Delivered `5` units @ `৳150`, `costPrice: ৳100`)
- **`JE-202612-0231` (`sales_fulfillment`):**
  - `1100 Accounts Receivable` Dr `৳750` / `4010 Sales Revenue` Cr `৳750`
  - `5010 COGS` Dr `৳500` / `1200 Inventory Asset` Cr `৳500`
- **`JE-202612-0232` (`customer_payment`, `DELIVERY_PWA_ONLINE_E2E_2026_12_15_001_col_o1_1797314749706`):**
  - `1010 Cash in Hand` Dr `৳750` / `1100 Accounts Receivable` Cr `৳750`
- **Net AR (`1100`):** `৳750 - ৳750 = ৳0` (`paidAmount: 750`, `paymentStatus: "paid"`).

### Order `o2` (`SO-PWA-1797314749706-2` — Delivered `3` of `5` units @ `৳150`, `costPrice: ৳100`, Collected `৳400`)
- **`JE-202612-0233` (`sales_fulfillment`, `idempotencyKey: sales_fulfill_6b20d8c89ef789dc65124ed8_6b20d8be64d887e31a3c6585_3`):**
  - `1100 Accounts Receivable` Dr `৳450` / `4010 Sales Revenue` Cr `৳450` (`3 × ৳150 = ৳450` delivered sales value — **not** cash collection)
  - `5010 COGS` Dr `৳300` / `1200 Inventory Asset` Cr `৳300` (`3 × ৳100 = ৳300` COGS)
- **`JE-202612-0234` (`customer_payment`, `idempotencyKey: cust_pay_DELIVERY_PWA_ONLINE_E2E_2026_12_15_001_col_o2_1797314749706`):**
  - `1010 Cash in Hand` Dr `৳400` / `1100 Accounts Receivable` Cr `৳400`
- **Net AR (`1100`):** `৳450 - ৳400 = ৳50` remaining customer receivable (`paidAmount: 400`, `paymentStatus: "partially_paid"`).

### Order `o3` (`SO-PWA-1797314749706-3` — Failed `"Shop closed"`)
- `0` delivered, `0` collected, `0` revenue/COGS/payment journals.

### Integrity & Idempotency
- Every journal is balanced (`Debit == Credit`).
- Each `sales_fulfillment` and `customer_payment` journal uses a deterministic `idempotencyKey` preventing duplicate posting on replay.
