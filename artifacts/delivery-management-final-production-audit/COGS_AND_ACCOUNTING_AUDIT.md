# COGS & Accounting Audit (Audit A & Audit C)

**Mode:** Code Inspection + Read-Only Staging DB Check (`mother-company-delar-staging`) + Automated Regression Tests  
**Verdict:** **PASS**

---

## 1. Manual Cost Price & COGS Verification (Audit A)

| Check | Status | Evidence & File Path |
|---|---|---|
| Manual `costPrice` entry & update | **PASS** | [`ProductCreateModal.tsx`](file:///D:/own/Delear%20Project/mother-company-erp/src/components/products/ProductCreateModal.tsx#L144-L158), [`ProductService.ts`](file:///D:/own/Delear%20Project/mother-company-erp/src/services/ProductService.ts#L246-L259), [`/api/v1/pricing`](file:///D:/own/Delear%20Project/mother-company-erp/src/app/api/v1/pricing/route.ts#L85-L140). Tested in `ProductService.updateProduct` and `PUT /api/v1/products/[id]`. |
| Negative `costPrice` rejected | **PASS** | `ProductService.updateProduct` throws `"Product costPrice/purchasePrice must be a non-negative number"`; verified by unit test in [`delivery-audit-cogs-security.test.mjs`](file:///D:/own/Delear%20Project/mother-company-erp/tests/delivery-audit-cogs-security.test.mjs). |
| Order confirmation `costPrice` snapshot | **PASS** | [`Order.ts`](file:///D:/own/Delear%20Project/mother-company-erp/src/models/Order.ts#L12-L97) stores `costPrice`; [`OrderService.ts`](file:///D:/own/Delear%20Project/mother-company-erp/src/services/OrderService.ts#L80-L108) and [`SalesOrderService.ts`](file:///D:/own/Delear%20Project/mother-company-erp/src/services/SalesOrderService.ts#L148-L162) snapshot `costPrice`. `confirmSalesOrder()` locks `costPrice` if unset. |
| Historical order isolated from future `purchasePrice` edits | **PASS** | Verified in `FINAL_AUDIT_VERIFY_2026_12_14`: product `purchasePrice` changed `120 → 180` post-order; partial delivery of `3` units posted COGS `360` (`3 × 120`), not `540`. |
| Partial delivery COGS = `deliveredQty × savedCostPrice` | **PASS** | [`DispatchService.ts`](file:///D:/own/Delear%20Project/mother-company-erp/src/services/DispatchService.ts#L780-L815); verified by unit test (`4 × 123.5 = 494`) and staging (`3 × 120 = 360`). |
| Missing `costPrice` blocks COGS posting | **PASS** | [`DispatchService.ts`](file:///D:/own/Delear%20Project/mother-company-erp/src/services/DispatchService.ts#L798-L824) throws explicit error listing order number & SKU; verified by unit test and staging (`HTTP 400`). |
| Zero `unitPrice * 0.7` fallback remaining | **PASS** | `Select-String "0\.7"` across `src/` returned only `ProductMatcherService.ts:206` (`matchConfidence: 0.70`). |
| Old vs. New Orders | **OBSERVED** | Read-only staging scan: `45` of `54` staging orders predate `OrderItemSchema.costPrice` and lack `items.costPrice`. Unfulfilled legacy orders will block at delivery COGS posting until `costPrice` is populated. |

## 2. Accounting & Collection Verification (Audit C)

- **Global Journal Balance (Staging Read-Only):** `206` total `JournalEntry` documents in `mother-company-delar-staging`; **`0` unbalanced journals** (`|debit - credit| < 0.01`).
- **Revenue & COGS Posting (`AccountingService.recordSalesFulfillment`):**
  - `1100` (Accounts Receivable) Debit `invoicedAmount` / `4010` (Sales Revenue) Credit `invoicedAmount`.
  - `5010` (COGS) Debit `batchCostTotal` / `1200` (Inventory Asset) Credit `batchCostTotal`.
  - Verified on `FINAL_AUDIT_VERIFY_2026_12_14` partial delivery (`3` units @ price `200`, cost `120`): `1100` Dr `600`, `4010` Cr `600`, `5010` Dr `360`, `1200` Cr `360`, diff `0`.
- **Failed Delivery:** `DispatchService.recordDeliveries()` skips `recordSalesFulfillment` when `status` is `"failed"` or `"rejected"` (`invoicedAmount === 0`).
- **Collections & Idempotency:** `DeliveryCollection` enforces unique `collectionIdempotencyKey`, supports multiple legitimate collections per order (`600` + `400` = `1000` on `ORD-V-A1-9666`), and updates `Order.paidAmount` atomically via `$inc`.
- **Global Journal Numbering:** [`AccountingService.ts`](file:///D:/own/Delear%20Project/mother-company-erp/src/services/AccountingService.ts#L745-L785) uses global counter + 5-attempt `E11000` duplicate-key retry.

## 3. Findings
- **Finding `AC-01` (MEDIUM — Operational):** `45` historical staging orders lack `items.costPrice`. *Impact:* Delivery COGS posting will fail with `HTTP 400` on those legacy orders if dispatched without backfilling `costPrice`. *Remediation:* Populate `costPrice` on any open legacy orders before dispatch, or leave historical fulfilled orders untouched. *(Verified by read-only DB query).*
