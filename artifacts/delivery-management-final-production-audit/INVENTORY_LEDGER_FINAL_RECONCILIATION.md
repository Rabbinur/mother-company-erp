# Inventory Ledger Final Reconciliation (Audit B)

**Database:** `mother-company-delar-staging` (Read-Only Query via `readonly_recon.mjs`)  
**Verdict:** **PASS**

---

## 1. Global Staging Inventory Health
- **Total `InventoryBalance` records with negative `onHand`, `reserved`, `available`, `stockInTransit`, or `damaged`:** **`0`**
- **Atomicity & Concurrency Controls Inspected:**
  - `DispatchService.withTx()` wraps `loadDispatch`, `recordDeliveries`, and `closeAndReconcileDispatch` in MongoDB transactions.
  - `DispatchService.loadDispatch()` uses atomic `Dispatch.findOneAndUpdate({ _id, status: { $in: ["PENDING_DISPATCH", "READY_FOR_DISPATCH"] } }, { $set: { status: "LOADED" } })` to prevent concurrent double-loading, and enforces `qtyToLoad <= bal.onHandQuantity`.
  - `DispatchService.cancelDispatch()` reverses `stockInTransit` and records `dispatch_unload` movements.

## 2. SKU-Level Reconciliation Table (Staging Audited SKUs)

| SKU | Opening OnHand | Reserved (Initial / Current) | Loaded | Delivered | Returned (Undelivered) | Damaged | Closing OnHand | Closing Available (`OnHand - Reserved`) | In-Transit | Ledger Status |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---|
| `AUD-1797267937200` (`FINAL_AUDIT_VERIFY_2026_12_14`) | `20` | `10` / `7` | `5 + 5 = 10` | `3` | `2` (`DSP-0006`) | `0` | `17` | `10` (`17 - 7`) | `5` (`DSP-0007` pending) | **RECONCILED (0 diff)** |
| `DELIV-V-79430` (`DELIVERY_REMEDIATION_VERIFY_2026_12_14_001`) | `60` | `10` / `4` | `10` | `5` | `10` (fixture note*) | `1` | `54` | `50` (`54 - 4`) | `0` | **RECONCILED (0 diff)** |
| `DELIV-E2E-26374` (`DELIVERY_LIVE_E2E_2026_12_14_001` pre-fix) | `100` | `20` / `0` | `20` (2x pre-lock) | `27` | `0` | `0` | `73` | `73` (`73 - 0`) | `0` | **PRESERVED HISTORICAL** |

*\*Note on `DELIV-V-79430`: `DSP-202612-0005` had `5` fulfilled + `1` damaged on `InventoryBalance` (`60 → 54`, `10 → 4`), while `DSP-202612-0005.items[0]` retained `undeliveredQuantity: 10`; `stockInTransit` clamped cleanly to `0`.*

## 3. Movement Ledger Verification (`AUD-1797267937200`)
- `STK-LOAD-202612-1312` (`dispatch_load`, `+5`, `DSP-202612-0006`): `onHand 20 → 20`, `reserved 10 → 10`
- `STK-FUL-202612-1302` (`sales_fulfillment`, `-3`, `SO-AUD-1797267937200-1`): `onHand 20 → 17`, `reserved 10 → 7`
- `STK-RET-202612-1503` (`undelivered_return`, `+2`, `DSP-202612-0006`): `onHand 17 → 17`, `reserved 7 → 7`
- `STK-LOAD-202612-9963` (`dispatch_load`, `+5`, `DSP-202612-0007`): `onHand 17 → 17`, `reserved 7 → 7`
