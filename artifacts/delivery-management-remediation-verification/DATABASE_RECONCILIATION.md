# Database Reconciliation (`DELIVERY_REMEDIATION_VERIFY_2026_12_14_001`)

**Database:** `mother-company-delar-staging` (all `_001`/`_002`/prior audit records preserved untouched)

## 1. Inventory Balance (`onHand: 60`, `reserved: 10`, `available: 50` initial)
- **After concurrent `/load` (`[400, 200, 400]`):** `onHand: 60, reserved: 10, stockInTransit: 10`
- **After failed `/deliveries` (`11 > 10`, `HTTP 400`):** `onHand: 60, reserved: 10, stockInTransit: 10` (0 mutation)
- **After partial delivery (`5` delivered, `1` returned, `1` damaged) + trip close (`3` undelivered):**
  - `onHandQuantity`: `54` (`60 - 5 - 1 = 54`)
  - `reservedQuantity`: `4` (`10 - 5 - 1 = 4`; `1` returned + `3` undelivered remain reserved)
  - `availableQuantity`: `50` (`54 - 4 = 50`)
  - `damagedQuantity`: `1`
  - `stockInTransit`: `0` (`10 - 5 - 1 - 1 - 3 = 0`)

## 2. Order, Collections & Journals (`ordA1`)
- **Order:** `orderStatus: "PARTIALLY_FULFILLED"`, `paidAmount: 1000`, `paymentStatus: "partially_paid"`
- **DeliveryCollections:** `2` records (`600`, `400`; duplicate `colKey1` blocked)
- **JournalEntries:** `3` balanced journals (`JE-202612-0223` `2075/2075`, `JE-202612-0224` `600/600`, `JE-202612-0225` `400/400`)
