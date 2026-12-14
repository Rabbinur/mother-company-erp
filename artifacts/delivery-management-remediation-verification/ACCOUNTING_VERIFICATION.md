# Accounting & Financial Verification (`DELIVERY_REMEDIATION_VERIFY_2026_12_14_001`)

## Fixes Applied & Verified
1. **Concurrent Journal Numbering (`AccountingService.ts`):** `postJournalEntry()` now retries up to 5 times on `E11000` `journalNumber` collisions using global counter `je_global_${ym}`.
2. **Item-Level Partial Delivery Revenue & COGS (`DispatchService.ts`):** Computes net revenue from actual delivered quantities, item discounts, and prorated order discounts/taxes, using unique key `sales_fulfill_${dispatchId}_${orderId}_${deliveredQtySum}`. *(Note: `OrderItemSchema` in `Order.ts` does not persist `costPrice`, so legacy/schema-stripped items fall back to `unitPrice * 0.7 = 175` -> `5 * 175 = 875` COGS + `1200` net revenue = `2075`.)*
3. **Multiple Legitimate Cash Collections & Duplicate Prevention:**
   - Unique `collectionIdempotencyKey` per collection event + `DeliveryCollection` record + atomic `Order.findOneAndUpdate({ $inc: { paidAmount } })`.
   - Duplicate retry of `colKey1` (`600`) did not double-pay; second legitimate collection `colKey2` (`400`) accumulated `paidAmount = 1000` (`partially_paid`).
4. **Cash Deposit Variance Approval (`Dispatch.ts`, `DispatchService.ts`):**
   - `closeAndReconcileDispatch()` tracks `totalCashCollected` vs `cashDeposited`, requires non-empty `notes` when variance != 0 (`HTTP 400` without notes), and records `varianceApprovalStatus: "approved"` + `varianceApprovedBy`.

## Live Journal Evidence (`verify_run_output.json`)
- `JE-202612-0223` (`sales_fulfillment`): `debitsTotal: 2075`, `creditsTotal: 2075`, `balanced: true`
- `JE-202612-0224` (`customer_payment`, `600`): `debitsTotal: 600`, `creditsTotal: 600`, `balanced: true`
- `JE-202612-0225` (`customer_payment`, `400`): `debitsTotal: 400`, `creditsTotal: 400`, `balanced: true`
