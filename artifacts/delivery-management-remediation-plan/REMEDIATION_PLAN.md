# Mother Company ERP — Delivery Management Technical Remediation Plan

**Audit Reference:** `DELIVERY_LIVE_E2E_2026_12_14_001`  
**Scope:** Mother Company ERP Delivery Management (`DispatchService`, `/api/v1/delivery/**`, Accounting, Inventory, Mobile UI, and Future Area Planning / Delivery Man PWA Integration)  
**Mode:** Planning & Architecture Documentation Only (no code, schema, or database mutations performed in this task)  
**Plan Status:** **`PLAN COMPLETE`**

---

## Executive Summary

The `DELIVERY_LIVE_E2E_2026_12_14_001` live browser E2E audit identified critical production-blocking defects across four pillars:
1. **Inventory & Transaction Safety:** Non-atomic writes in `DispatchService.recordDeliveries()` caused a `-10` unit on-hand discrepancy (`73` vs `83`) when `Order.save()` threw after `InventoryBalance` was already decremented; `loadDispatch()` lacked an `onHandQuantity` cap; `closeAndReconcileDispatch()` lacked re-close idempotency and variance explanation enforcement; and `damagedQuantity` was not reflected in `InventoryBalance.damagedQuantity`.
2. **Dealership Isolation & RBAC:** `/api/v1/delivery/dispatches` allowed client `?dealershipId=` override (`200`) and cross-dealership dispatch creation (`201`), while `/close` and `[id]/*` routes lacked role and dealership ownership enforcement (`delivery_staff` closed an already-closed dispatch `200`).
3. **Accounting & Financial Integrity:** `AccountingService.generateJournalNumber()` collided on `JE-202612-0001` due to per-business counter keys against a global unique `journalNumber_1` index, causing `recordSalesFulfillment()` to fail silently (`0` GL entries); `partially_delivered` skipped GL recognition; and `cashCollected` (`4000`) left `Order.paidAmount = 0` with no cash receipt GL entry.
4. **Mobile UI, Proof & Future Architecture:** Fixed `w-64` sidebar caused `+143px` to `+235px` overflow on `360px`/`390px` viewports; `StopDeliveryModal.tsx` lacked GPS/signature/photo proof; and Area-wise Order Planning + Delivery Man PWA need clean integration boundaries with Mother ERP as the single authoritative inventory/accounting owner.

*(Note: Core fixes for transaction wrapping, RBAC/dealership guards, global journal numbering, damaged stock tracking, mobile drawer layout, and `deliveryProof` text input were implemented and verified in the prior turn; remaining enhancements such as full GPS/signature/photo upload, cash deposit settlement accounting, Area-wise Order Planning, and the Delivery Man PWA are detailed in the roadmap below.)*

---

## Document Suite

1. [ROOT_CAUSE_ANALYSIS.md](./ROOT_CAUSE_ANALYSIS.md)
2. [FILE_AND_MODULE_IMPACT.md](./FILE_AND_MODULE_IMPACT.md)
3. [RBAC_PERMISSION_MATRIX.md](./RBAC_PERMISSION_MATRIX.md)
4. [INVENTORY_MOVEMENT_MATRIX.md](./INVENTORY_MOVEMENT_MATRIX.md)
5. [ACCOUNTING_FLOW_DESIGN.md](./ACCOUNTING_FLOW_DESIGN.md)
6. [TEST_AND_ACCEPTANCE_MATRIX.csv](./TEST_AND_ACCEPTANCE_MATRIX.csv)
7. [IMPLEMENTATION_ROADMAP.md](./IMPLEMENTATION_ROADMAP.md)
8. [RISKS_AND_ROLLBACK_PLAN.md](./RISKS_AND_ROLLBACK_PLAN.md)
