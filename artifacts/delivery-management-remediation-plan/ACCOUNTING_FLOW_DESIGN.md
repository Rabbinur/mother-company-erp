# Accounting & Financial Integrity Design

## A. Full Delivery (`status: "delivered"`)
1. **GL Sales Fulfillment (`AccountingService.recordSalesFulfillment`):**
   - `idempotencyKey`: `sales_fulfill_${orderId}`
   - `Dr 1100 Accounts Receivable` = `grandTotal` | `Cr 4010 Sales Revenue` = `grandTotal`
   - `Dr 5010 COGS` = `batchCostTotal` | `Cr 1200 Inventory Asset` = `batchCostTotal`
2. **In-Transaction Atomicity:** Must run inside the same MongoDB `session` as `InventoryBalance` deduction and `Order.save()` — never swallowed in a silent `catch`.

## B. Partial Delivery (`status: "partially_delivered"`)
1. Compute `invoicedAmount = sum(deliveredQty * unitPrice)` and proportional `batchCostTotal = fullCost * (invoicedAmount / order.subtotal)`.
2. Recognize **only** the delivered portion in GL (`sales_fulfill_${orderId}` or partial key); undelivered/returned quantities are never recognized as revenue.

## C. Cash Collection During Delivery
1. Update `Order.paidAmount += cashCollected`, `Order.receivableAmount = max(0, grandTotal - paidAmount)`, and `Order.paymentStatus` (`paid` / `partially_paid`).
2. Post GL Customer Receipt (`AccountingService.recordCustomerPayment`):
   - `idempotencyKey`: `cust_pay_${dispatchId}_${orderId}` (prevents duplicate cash receipts on retry)
   - `Dr 1010 Cash in Hand` = `cashCollected` | `Cr 1100 Accounts Receivable` = `cashCollected`
3. Future enhancement: create a linked `DeliveryCollection` record (`source: "mother_erp"`, `dispatchId`, `orderId`, `deliverymanId`) for unified cash/bank deposit batching.

## D. Cash Deposit & Discrepancy Handling (`closeAndReconcileDispatch`)
- Example: `totalCashCollected = 4000`, `cashDeposited = 3800`, `cashDifference = -200`.
- **Mandatory Rules:**
  1. Only authorized manager/accountant roles (`DISPATCH_CLOSE_ROLES`) may close and reconcile a trip (`delivery_staff` -> `403`).
  2. Non-zero cash or stock variance **must** include a non-empty `notes` explanation (`400` otherwise).
  3. Re-closing an already-reconciled trip (`completedAt || reconciliation?.reconciledAt`) is rejected (`400`/`409`).
  4. Do **not** auto-write off unexplained shortages as an expense; record `cashDifference` in `dispatch.reconciliation` for manager/accountant review or driver receivable/adjustment posting.

## E. Global Journal Numbering Fix
- `AccountingService.generateJournalNumber()` uses a global counter `je_global_${ym}` with collision checking against `JournalEntry.exists({ journalNumber })` so concurrent businesses never collide on `journalNumber_1`.
