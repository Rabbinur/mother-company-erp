# Delivery Management Feature Coverage Matrix

| Feature | UI Exists | Backend Exists | Tested | Status | Notes |
|---|---|---|---|---|---|
| Delivery Dashboard (`/delivery`) | Yes | Yes | Yes | **PASS** | KPIs & recent dispatch trips render on desktop (`1366x768`, `1920x1080`) |
| Create Dispatch Trip (`CreateDispatchModal`) | Yes | Yes | Yes | **PASS** | Creates `DSP-202612-0001` (`READY_FOR_DISPATCH`) with vehicle, driver & orders |
| Prevent Duplicate Active Order Dispatch | Yes | Yes | Yes | **PASS** | `POST /api/v1/delivery/dispatches` with already-dispatched `ordA1Id` returned `400` |
| Vehicle Loading (`/load`) & Persistence | Yes | Yes | Yes | **PASS** | `READY_FOR_DISPATCH -> LOADED`, persisted across page reload; lacks over-load stock check |
| Start Trip (`/start`) & Persistence | Yes | Yes | Yes | **PASS** | `LOADED -> IN_TRANSIT`, persisted across page reload |
| Retailer Full Delivery (`/deliveries`) | Yes | Yes | Yes | **FAIL** | UI succeeds, **but** non-atomic inventory deduction double-deducted stock on failed retry & GL posting failed (`0` journals) |
| Retailer Partial Delivery (`/deliveries`) | Yes | Yes | Yes | **FAIL** | Sets `PARTIALLY_FULFILLED` & creates `SalesReturn`, **but** skips GL revenue/COGS posting & ignores `damagedQuantity` in `InventoryBalance` |
| Delivery Proof (GPS / Signature / Photo) | No | Partial | Yes | **NOT IMPLEMENTED** | Only `deliveryProof?: string` in schema; no GPS, signature, or photo upload in `StopDeliveryModal` |
| Daily Trip Close & Reconciliation (`/close`) | Yes | Yes | Yes | **FAIL** | Computes variance (`-200`), **but** allows duplicate `/close` (`200`) and accepts negative cash difference without approval |
| Deliveryman Daily Reconciliation (`/delivery/reconciliation`) | Yes | Yes | Yes | **PASS** | Renders loaded/delivered/returned/damaged/cash breakdown on desktop |
| Dealership Isolation (API + UI) | No | Partial | Yes | **FAIL** | `dealership_admin` A created dispatch for Dealership B's order (`201`) & queried `?dealershipId=dlrB` (`200`) |
| Roles & Permissions (RBAC) | Partial | Partial | Yes | **FAIL** | `delivery_staff` driver called `/close` (`200`), overwriting `reconciledBy` |
| Desktop Layout (`1366x768`, `1920x1080`) | Yes | N/A | Yes | **PASS** | `0px` horizontal overflow across all 3 delivery routes |
| Mobile Layout (`390x844`, `360x800`) | Partial | N/A | Yes | **FAIL** | Sidebar never collapses on mobile (`+143px` to `+235px` overflow) |
| FSMS Delivery Integration | No | Partial | Yes | **NOT VERIFIED** | FSMS owns field visits/orders (`FieldSalesDeliveryService` exists in ERP, no live FSMS delivery sync UI) |
