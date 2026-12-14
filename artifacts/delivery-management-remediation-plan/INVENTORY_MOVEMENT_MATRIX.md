# Authoritative Inventory Movement Matrix

**Core Equation:**  
$$\text{Available} = \text{OnHand} - \text{Reserved}$$  
**Trip Custody Equation:**  
$$\text{Loaded} = \text{Delivered} + \text{Returned} + \text{Damaged} + \text{Undelivered}$$

| Scenario | Warehouse `onHandQuantity` | `reservedQuantity` | `availableQuantity` | `stockInTransit` | `damagedQuantity` | `SalesReturn` Record | `StockMovement` Ledger |
|---|---|---|---|---|---|---|---|
| 1. Order Confirmed | `0` | `+qty` | `-qty` | `0` | `0` | None | `reservation` (`+qty`) |
| 2. Dispatch Loaded (`/load`) | `0` (must satisfy `qty <= onHand`) | `0` | `0` | `+qty` | `0` | None | `dispatch_load` (`+qty`) |
| 3. Full Delivery (`delivered`) | `-qty` | `-qty` | `0` | `-qty` | `0` | None | `sales_fulfillment` (`-qty`) |
| 4. Partial Delivery (`delivered = 7`, `returned = 2`, `damaged = 1`) | `-7 - 1 = -8` | `-7 - 1 = -8` (`2` stays reserved pending return inspection) | `0` | `-7 - 2 - 1 = -10` | `+1` | `SRT-*` (`qty: 2`, `status: "pending"`, `restocked: false`) | `sales_fulfillment` (`-7`), `damage` (`-1`) |
| 5. Customer Return Approved (`good`, restock) | `0` (already in warehouse) | `-returnedQty` | `+returnedQty` | `0` | `0` | `status: "approved"`, `restocked: true` | `sales_return` (`+returnedQty`) |
| 6. Customer Return Approved (`damaged`, quarantine) | `-returnedQty` | `-returnedQty` | `0` | `0` | `+returnedQty` | `status: "approved"`, `restocked: false` | `damage` (`+returnedQty`) |
| 7. Undelivered Stock Returned on `/close` | `0` | `0` (or release via order cancel) | `0` | `-undeliveredQty` | `0` | None | `undelivered_return` (`+undeliveredQty`) |
| 8. Dispatch Cancelled (`/cancel`) | `0` | `0` | `0` | `-loadedQty` | `0` | None | `dispatch_cancel` |
