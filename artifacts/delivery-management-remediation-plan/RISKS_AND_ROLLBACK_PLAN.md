# Risks and Rollback Plan

## Key Risks & Mitigations
1. **MongoDB Transaction Requirement:** Multi-document transactions require a MongoDB replica set (Atlas provides this; standalone local MongoDB without `--replSet` does not). `withTx()` safely falls back only on standalone `"Transaction numbers are only allowed on a replica set"` errors while enforcing full transactions in staging/production Atlas.
2. **Existing Staging Test Data Variance:** Staging `DELIVERY_LIVE_E2E_2026_12_14_001` (`InventoryBalance` `6b1f8212e848617bc77b251f`) retains the `-10` pre-fix discrepancy (`onHand: 73`) as preserved audit evidence; do not run ad-hoc quantity mutations against unrelated records.
3. **JWT Dealership Claim Propagation:** Dealership-scoped admins (`dealership_admin`) must have `dealershipId` / `activeDealershipId` populated in their signed JWT (`signToken`) so `getUserScopedDealershipId()` enforces dealership boundaries on every API request.
4. **Future Area-wise Planning & Delivery Man PWA:** Never create a separate van-inventory database. The Delivery Man PWA must submit stop outcomes to Mother ERP (`/api/v1/delivery/dispatches/[id]/deliveries`) using idempotency keys, while Mother ERP remains the single authoritative source for `InventoryBalance`, `JournalEntry`, and `Order` state, syncing final order/delivery status to FSMS via `FieldSalesDeliveryService`.

## Rollback Plan
- **Application Rollback:** All code changes are backward-compatible with existing `Dispatch`, `Order`, `InventoryBalance`, and `JournalEntry` schemas (no destructive migrations). Reverting to the previous Git commit / Vercel deployment restores prior behavior immediately.
- **Database Safety:** New global counter key `je_global_${ym}` coexists safely with legacy `je_${businessId}_${ym}` counters and checks `JournalEntry.exists({ journalNumber })` before returning any number.
