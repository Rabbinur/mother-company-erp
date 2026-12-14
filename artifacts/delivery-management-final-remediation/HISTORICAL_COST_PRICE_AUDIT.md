# Historical Cost Price Audit (AC-01)

**Execution Tag:** `FINAL_REMEDIATION_VERIFY_2026_12_14_001`  
**Database:** `mother-company-delar-staging`  
**Status:** **COMPLETE & VERIFIED**

---

## 1. Files, Functions, Endpoints & Schema Changes
- **Schema ([`src/models/Order.ts`](file:///D:/own/Delear%20Project/mother-company-erp/src/models/Order.ts)):** Added `costPriceHistory` array (`orderId`, `orderItemId`, `productId`, `variantId`, `sku`, `previousCostPrice`, `newCostPrice`, `updatedBy`, `updatedAt`, `reason`, `idempotencyKey`).
- **Service ([`src/services/OrderService.ts`](file:///D:/own/Delear%20Project/mother-company-erp/src/services/OrderService.ts)):** Added `listOrdersMissingCostPrice()` and `updateHistoricalOrderItemCostPrice()`.
- **APIs:**
  - `GET /api/v1/orders/missing-cost-price` ([`route.ts`](file:///D:/own/Delear%20Project/mother-company-erp/src/app/api/v1/orders/missing-cost-price/route.ts))
  - `POST /api/v1/orders/[id]/cost-price` ([`route.ts`](file:///D:/own/Delear%20Project/mother-company-erp/src/app/api/v1/orders/[id]/cost-price/route.ts))
- **UI:** [`src/app/orders/historical-cost-price/page.tsx`](file:///D:/own/Delear%20Project/mother-company-erp/src/app/orders/historical-cost-price/page.tsx) + link in [`src/app/orders/page.tsx`](file:///D:/own/Delear%20Project/mother-company-erp/src/app/orders/page.tsx). Displays `Missing Purchase Cost`, `Cost Price Updated`, `Pending COGS`, and correction history.

## 2. Tests & Live Staging Evidence
- **Unit Test ([`tests/remediation-sprint-verify.test.mjs`](file:///D:/own/Delear%20Project/mother-company-erp/tests/remediation-sprint-verify.test.mjs)):** Verified negative/zero rejection, cross-dealership rejection, valid manual update + `AuditLog`, idempotent replay, and immutable snapshot overwrite rejection.
- **Live Staging (`FINAL_REMEDIATION_VERIFY_2026_12_14_001`):**
  - Driver (`delivery_staff`) `GET /missing-cost-price` & `POST /cost-price`: **`HTTP 403`**.
  - Cross-dealership admin `POST /cost-price`: **`HTTP 403`**.
  - Negative `newCostPrice: -50`: **`HTTP 400`**.
  - Valid manual `newCostPrice: 135`: **`HTTP 200`**, `costPriceHistory` length `1`.
  - Duplicate `idempotencyKey`: **`HTTP 200`**, `costPriceHistory` length remained `1`.
  - Overwrite attempt without idempotency key: **`HTTP 400`**.
  - Delivery of `2` units: **`HTTP 200`**, `JournalEntry` posted `1100` Dr `400` / `4010` Cr `400` and `5010` Dr `270` (`2 × 135`) / `1200` Cr `270`.
  - Post-journal `POST /cost-price`: **`HTTP 400`** (existing journals preserved untouched).

## 3. Remaining Limitations
- Orders that already have posted `sales_fulfillment` journals intentionally require a separate accounting reversal/adjustment entry rather than mutating historical order snapshots.
