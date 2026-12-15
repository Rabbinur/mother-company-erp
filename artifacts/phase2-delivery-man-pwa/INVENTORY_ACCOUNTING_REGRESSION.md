# Inventory & Accounting Regression Report

**Execution Tags:** `DELIVERY_PWA_BACKEND_E2E_2026_12_15_001`, `DELIVERY_PWA_ONLINE_E2E_2026_12_15_001`, `DELIVERY_PWA_OFFLINE_E2E_2026_12_15_001`  
**Database:** `mother-company-delar-staging`  
**Status:** **PASS**

---

## 1. Staging E2E Inventory Reconciliation (`DSP-202612-0011`)
- **Initial Balance:** `onHand: 40`, `reserved: 15`, `available: 25`, `damaged: 0` (3 orders × 5 units = 15 reserved).
- **Executed Outcomes:**
  - Stop 1 (`o1`): Full delivery of `5` units (`cashCollected: 750`).
  - Stop 2 (`o2`): Partial delivery of `3` units + `1` returned + `1` damaged (`cashCollected: 400`).
  - Stop 3 (`o3`): Failed delivery (`Shop closed`, synced via `/sync/push`).
- **Final Balance (`e2e_delivery_pwa_output.json`):**
  - `onHandQuantity`: **`31`** (`40 - 5 - 3 - 1 damaged = 31`)
  - `reservedQuantity`: **`6`** (`15 - 5 - 3 - 1 = 6`; `1` returned + `5` failed remain reserved)
  - `availableQuantity`: **`25`** (`31 - 6 = 25`)
  - `damagedQuantity`: **`1`**

## 2. Accounting & Automated Regression
- **Journals Posted:** `2` balanced `sales_fulfillment` journals (`o1`, `o2`), **`0`** unbalanced journals, **`o3HasNoJournal: true`** (failed delivery posted zero revenue/COGS).
- **Cash Collected:** `750 + 400 = 1,150` BDT (`completeSummary.totalCashCollected: 1150`, `awaitingManagerReconciliation: true`).
- **Full Test Suite:** `npx tsc --noEmit` (`0` errors), `npm test` (**283/283** passed across **66** suites), `npm run build` (**99/99** pages).
