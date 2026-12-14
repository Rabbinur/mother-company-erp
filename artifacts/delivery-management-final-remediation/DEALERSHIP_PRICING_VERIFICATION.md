# Dealership Pricing Verification (FSMS-01)

**Execution Tag:** `FINAL_REMEDIATION_VERIFY_2026_12_14_001`  
**Database:** `mother-company-delar-staging`  
**Status:** **COMPLETE & VERIFIED**

---

## 1. Files & Functions Modified
- **Service ([`src/services/OrderService.ts`](file:///D:/own/Delear%20Project/mother-company-erp/src/services/OrderService.ts)):** Updated `OrderService.createOrder()` to resolve `PricingService.resolveActivePrice({ businessId, dealershipId, productId, variantId })` and apply `resolvedCustomerPrice` (`priceInfo.customerPrice ?? variant.customerPrice`) and `resolvedRetailPrice` consistently to `customerPriceSnapshot`, `unitPrice`, `retailPriceSnapshot`, `subtotal`, `grandTotal`, and `priceSource`.
- **Affected Endpoints:** `POST /api/v1/integrations/field-sales/orders/reserve` (via `FieldSalesService.reserveOrder()` → `OrderService.createOrder()`) and `POST /api/v1/orders`.
- **Schema Changes:** None (`OrderItemSchema` already supports `priceSource: "dealership_override" | "catalog_base"`).

## 2. Tests & Live Staging Evidence
- **Unit Test ([`tests/remediation-sprint-verify.test.mjs`](file:///D:/own/Delear%20Project/mother-company-erp/tests/remediation-sprint-verify.test.mjs)):** Confirmed `DealershipPrice` override (`175`) overrides catalog `ProductVariant.customerPrice` (`200`) with `priceSource: "dealership_override"` and `grandTotal: 700` (`4 × 175`).
- **Live Staging (`FINAL_REMEDIATION_VERIFY_2026_12_14_001`):**
  - Created product (`customerPrice: 200`, `purchasePrice: 110`) and active `DealershipPrice` override for Dealership A (`customerPrice: 175`, `purchasePrice: 115`).
  - Submitted `3` units via `POST /api/v1/integrations/field-sales/orders/reserve` → **`HTTP 201`**.
  - Verified `Order` in DB: `customerPriceSnapshot: 175`, `unitPrice: 175`, `costPrice: 115`, `priceSource: "dealership_override"`, `grandTotal: 525`.
  - Delivered `3` units → `JournalEntry` posted `1100` Dr `525` / `4010` Cr `525` and `5010` Dr `345` (`3 × 115`) / `1200` Cr `345`.

## 3. Remaining Limitations
- None within Order/FSMS pricing override scope; historical confirmed orders retain their original snapshots.
