# FULL API ENDPOINT TEST MATRIX
**Generated:** 2026-12-17T12:32:47.653Z  
**Mother ERP:** 164 route files (228 endpoint-methods)  
**FSMS:** 105 route files (137 endpoint-methods)

> **Exclusion Policy:** Dynamic `[id]` routes and mutating `POST/PUT/PATCH/DELETE` routes were not executed against the shared database to prevent unintended writes/rate-limit pollution; they are covered by automated unit/integration test suites (`295/295` Mother ERP, `341/341` FSMS) and explicitly marked `NOT TESTED` for live HTTP benchmarking.

## 1. Mother Company ERP Endpoints
| Route | Methods | Auth | Tenant/Business | Mode | Live HTTP Result | Warm p50 / p95 |
|---|---|---|---|---|---|---|
| `/api/cron/automation` | GET | Public/Setup | Required/Scoped | Read-only | NOT TESTED | — |
| `/api/v1/accounting/accounts` |  | Public/Setup | Global/User | Read-only | NOT TESTED (write/mutating) | — |
| `/api/v1/accounting/journals` |  | Public/Setup | Global/User | Read-only | NOT TESTED (write/mutating) | — |
| `/api/v1/accounting/journals/[id]/reverse` | POST | Public/Setup | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/accounting/periods` | GET, POST | Public/Setup | Required/Scoped | Read+Write | 200 | 94ms / 103ms |
| `/api/v1/accounting/periods/[id]/close` | POST | Public/Setup | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/accounting/periods/[id]/reopen` | POST | Public/Setup | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/accounting/reports/ap-aging` | GET | Public/Setup | Required/Scoped | Read-only | 200 | 131ms / 153ms |
| `/api/v1/accounting/reports/ar-aging` | GET | Public/Setup | Required/Scoped | Read-only | 200 | 130ms / 146ms |
| `/api/v1/accounting/reports/balance-sheet` | GET | Public/Setup | Required/Scoped | Read-only | 200 (was 200) | 458ms / 756ms |
| `/api/v1/accounting/reports/cash-bank-reconciliation` | GET, POST | Public/Setup | Required/Scoped | Read+Write | 200 | 301ms / 307ms |
| `/api/v1/accounting/reports/ledger` | GET | Public/Setup | Required/Scoped | Read-only | 400 (was 500) | 55ms / 57ms |
| `/api/v1/accounting/reports/profit-loss` | GET | Public/Setup | Required/Scoped | Read-only | 200 (was 200) | 104ms / 119ms |
| `/api/v1/accounting/reports/trial-balance` | GET | Public/Setup | Required/Scoped | Read-only | 200 (was 200) | 107ms / 122ms |
| `/api/v1/accounts` | GET, POST | Public/Setup | Required/Scoped | Read+Write | 200 (was 200) | 110ms / 116ms |
| `/api/v1/accounts/journal` | GET, POST | Public/Setup | Required/Scoped | Read+Write | 200 | 93ms / 93ms |
| `/api/v1/analytics/operational` | GET | Yes | Required/Scoped | Read-only | 400 | 49ms / 53ms |
| `/api/v1/audit-logs` | GET | Public/Setup | Global/User | Read-only | 200 | 131ms / 141ms |
| `/api/v1/auth/login` | POST | Public/Setup | Required/Scoped | Read+Write | NOT TESTED (write/mutating) | — |
| `/api/v1/auth/logout` | POST | Yes | Global/User | Read+Write | NOT TESTED (write/mutating) | — |
| `/api/v1/auth/me` | GET | Public/Setup | Required/Scoped | Read-only | 200 (was 200) | 61ms / 78ms |
| `/api/v1/auth/setup` | POST | Public/Setup | Global/User | Read+Write | NOT TESTED (write/mutating) | — |
| `/api/v1/automation/events` | GET | Yes | Required/Scoped | Read-only | 400 | 48ms / 48ms |
| `/api/v1/automation/events/[id]/action` | POST | Yes | Required/Scoped | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/automation/rules` | GET, PUT | Yes | Required/Scoped | Read+Write | 400 | 46ms / 47ms |
| `/api/v1/automation/run` | GET, POST | Yes | Required/Scoped | Read+Write | 400 | 48ms / 48ms |
| `/api/v1/automation/scheduler` | GET, PUT | Yes | Required/Scoped | Read+Write | 400 | 48ms / 48ms |
| `/api/v1/brands` | GET, POST | Public/Setup | Global/User | Read+Write | 200 | 46ms / 48ms |
| `/api/v1/business` | GET, PUT | Yes | Required/Scoped | Read+Write | 400 | 88ms / 89ms |
| `/api/v1/categories` | GET, POST, DELETE | Public/Setup | Global/User | Read+Write | 200 | 46ms / 50ms |
| `/api/v1/claims` | GET, POST | Public/Setup | Required/Scoped | Read+Write | 400 | 46ms / 51ms |
| `/api/v1/claims/[id]/approve` | POST | Public/Setup | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/claims/[id]/settle` | POST | Public/Setup | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/customers` | GET, POST | Public/Setup | Global/User | Read+Write | 200 | 87ms / 88ms |
| `/api/v1/customers/[id]` | GET, PUT | Public/Setup | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/customers/[id]/export` | GET | Public/Setup | Global/User | Read-only | NOT TESTED (dynamic param) | — |
| `/api/v1/customers/[id]/profile` | GET | Public/Setup | Global/User | Read-only | NOT TESTED (dynamic param) | — |
| `/api/v1/dashboard/executive` | GET | Yes | Required/Scoped | Read-only | 400 | 45ms / 45ms |
| `/api/v1/dealership-memberships` | GET, POST | Yes | Required/Scoped | Read+Write | 400 | 86ms / 87ms |
| `/api/v1/dealership-memberships/[id]` | GET, PUT, DELETE | Yes | Required/Scoped | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/dealership-products` | GET, POST, PUT | Yes | Required/Scoped | Read+Write | 400 | 45ms / 46ms |
| `/api/v1/dealerships` | GET, POST | Yes | Required/Scoped | Read+Write | 400 | 88ms / 91ms |
| `/api/v1/dealerships/[id]` | GET, PUT, DELETE | Yes | Required/Scoped | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/delivery-man/dashboard` | GET | Public/Setup | Global/User | Read-only | 403 | 53ms / 54ms |
| `/api/v1/delivery-man/profile` | GET | Public/Setup | Global/User | Read-only | 403 | 53ms / 53ms |
| `/api/v1/delivery-man/proofs/[id]` | GET | Public/Setup | Global/User | Read-only | NOT TESTED (dynamic param) | — |
| `/api/v1/delivery-man/stops/[id]/deliver` | POST | Public/Setup | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/delivery-man/stops/[id]/fail` | POST | Public/Setup | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/delivery-man/stops/[id]/proof` | POST | Public/Setup | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/delivery-man/sync/bootstrap` | GET | Public/Setup | Global/User | Read-only | 403 | 53ms / 55ms |
| `/api/v1/delivery-man/sync/push` | POST | Public/Setup | Global/User | Read+Write | NOT TESTED (write/mutating) | — |
| `/api/v1/delivery-man/trips` | GET | Public/Setup | Global/User | Read-only | 403 | 57ms / 58ms |
| `/api/v1/delivery-man/trips/[id]` | GET | Public/Setup | Global/User | Read-only | NOT TESTED (dynamic param) | — |
| `/api/v1/delivery-man/trips/[id]/complete` | POST | Public/Setup | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/delivery-man/trips/[id]/start` | POST | Public/Setup | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/delivery/deliverymen` | GET | Public/Setup | Required/Scoped | Read-only | 400 | 52ms / 54ms |
| `/api/v1/delivery/dispatches` | GET, POST | Yes | Required/Scoped | Read+Write | 400 | 53ms / 63ms |
| `/api/v1/delivery/dispatches/[id]` | GET | Yes | Global/User | Read-only | NOT TESTED (dynamic param) | — |
| `/api/v1/delivery/dispatches/[id]/approve-variance` | POST | Public/Setup | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/delivery/dispatches/[id]/cancel` | POST | Public/Setup | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/delivery/dispatches/[id]/close` | POST | Public/Setup | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/delivery/dispatches/[id]/deliveries` | POST | Public/Setup | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/delivery/dispatches/[id]/load` | POST | Public/Setup | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/delivery/dispatches/[id]/reassign` | POST | Public/Setup | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/delivery/dispatches/[id]/returns` | POST | Public/Setup | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/delivery/dispatches/[id]/start` | POST | Public/Setup | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/delivery/dispatches/bulk-create` | POST | Yes | Required/Scoped | Read+Write | NOT TESTED (write/mutating) | — |
| `/api/v1/delivery/expenses` | POST | Public/Setup | Global/User | Read+Write | NOT TESTED (write/mutating) | — |
| `/api/v1/delivery/order-planning` | GET | Yes | Required/Scoped | Read-only | 400 | 53ms / 53ms |
| `/api/v1/delivery/order-planning/areas` | GET | Yes | Required/Scoped | Read-only | 400 | 57ms / 61ms |
| `/api/v1/delivery/order-planning/assign-area` | POST | Yes | Required/Scoped | Read+Write | NOT TESTED (write/mutating) | — |
| `/api/v1/delivery/order-planning/drivers` | GET | Yes | Required/Scoped | Read-only | 400 | 52ms / 56ms |
| `/api/v1/delivery/order-planning/vehicles` | GET | Yes | Required/Scoped | Read-only | 400 | 57ms / 60ms |
| `/api/v1/delivery/reconciliation` | GET | Yes | Required/Scoped | Read-only | 400 | 64ms / 66ms |
| `/api/v1/delivery/vehicles` | GET, POST | Public/Setup | Required/Scoped | Read+Write | 400 | 52ms / 56ms |
| `/api/v1/expenses` | GET, POST | Public/Setup | Global/User | Read+Write | 200 | 102ms / 103ms |
| `/api/v1/expenses/categories` | GET, POST | Public/Setup | Global/User | Read+Write | 200 | 437ms / 438ms |
| `/api/v1/grn` | GET, POST | Public/Setup | Required/Scoped | Read+Write | 200 | 100ms / 102ms |
| `/api/v1/grn/[id]` | GET, PUT | Public/Setup | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/grn/[id]/cancel` | POST | Public/Setup | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/grn/[id]/confirm` | POST | Public/Setup | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/grn/[id]/document` | GET | Public/Setup | Required/Scoped | Read-only | NOT TESTED (dynamic param) | — |
| `/api/v1/grn/[id]/ocr` | POST | Public/Setup | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/grn/[id]/upload` | POST | Public/Setup | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/grn/match-product` | POST | Public/Setup | Required/Scoped | Read+Write | NOT TESTED (write/mutating) | — |
| `/api/v1/integrations/field-sales/collections` | GET, POST | Yes | Global/User | Read+Write | 200 | 101ms / 102ms |
| `/api/v1/integrations/field-sales/collections/[id]/verify` | POST | Yes | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/integrations/field-sales/customers` | GET, POST | Yes | Required/Scoped | Read+Write | 200 | 102ms / 108ms |
| `/api/v1/integrations/field-sales/customers/[id]` | GET, PATCH | Yes | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/integrations/field-sales/deposits` | POST | Yes | Global/User | Read+Write | NOT TESTED (write/mutating) | — |
| `/api/v1/integrations/field-sales/inventory` | GET | Yes | Global/User | Read-only | 401 | 4ms / 5ms |
| `/api/v1/integrations/field-sales/orders` | GET, POST | Yes | Global/User | Read+Write | 200 | 102ms / 160ms |
| `/api/v1/integrations/field-sales/orders/[id]` | GET, PATCH | Yes | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/integrations/field-sales/orders/[id]/assign` | POST | Yes | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/integrations/field-sales/orders/[id]/cancel` | POST | Yes | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/integrations/field-sales/orders/[id]/status` | POST | Yes | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/integrations/field-sales/orders/reserve` | POST | Yes | Global/User | Read+Write | NOT TESTED (write/mutating) | — |
| `/api/v1/integrations/field-sales/products` | GET | Yes | Global/User | Read-only | 401 | 5ms / 6ms |
| `/api/v1/integrations/payment/webhook` | POST | Public/Setup | Global/User | Read+Write | NOT TESTED (write/mutating) | — |
| `/api/v1/integrations/status` | GET, PUT | Yes | Required/Scoped | Read+Write | 400 | 53ms / 53ms |
| `/api/v1/integrations/test-dispatch` | POST | Yes | Required/Scoped | Read+Write | NOT TESTED (write/mutating) | — |
| `/api/v1/inventory` | GET, POST | Yes | Required/Scoped | Read+Write | 200 | 116ms / 121ms |
| `/api/v1/inventory/adjust` | POST | Public/Setup | Required/Scoped | Read+Write | NOT TESTED (write/mutating) | — |
| `/api/v1/inventory/counts` | POST | Public/Setup | Required/Scoped | Read+Write | NOT TESTED (write/mutating) | — |
| `/api/v1/inventory/damage` | POST | Public/Setup | Required/Scoped | Read+Write | NOT TESTED (write/mutating) | — |
| `/api/v1/inventory/transfers` | POST | Public/Setup | Required/Scoped | Read+Write | NOT TESTED (write/mutating) | — |
| `/api/v1/notifications` | GET, PUT | Yes | Global/User | Read+Write | 200 (was 200) | 108ms / 121ms |
| `/api/v1/orders` | GET, POST | Public/Setup | Required/Scoped | Read+Write | 200 | 101ms / 103ms |
| `/api/v1/orders/[id]` | GET | Public/Setup | Global/User | Read-only | NOT TESTED (dynamic param) | — |
| `/api/v1/orders/[id]/cancel` | POST | Public/Setup | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/orders/[id]/confirm` | POST | Public/Setup | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/orders/[id]/cost-price` | POST | Yes | Required/Scoped | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/orders/[id]/fulfill` | POST | Public/Setup | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/orders/missing-cost-price` | GET | Yes | Required/Scoped | Read-only | 200 | 155ms / 159ms |
| `/api/v1/payments/customer` | GET, POST | Public/Setup | Required/Scoped | Read+Write | 200 | 103ms / 107ms |
| `/api/v1/payments/vendor` | GET, POST | Public/Setup | Global/User | Read+Write | 200 | 104ms / 117ms |
| `/api/v1/pricing` | GET, PUT | Yes | Required/Scoped | Read+Write | 200 | 103ms / 111ms |
| `/api/v1/pricing/snapshot` | POST | Yes | Required/Scoped | Read+Write | NOT TESTED (write/mutating) | — |
| `/api/v1/principal-companies` | GET, POST | Yes | Required/Scoped | Read+Write | 400 | 102ms / 108ms |
| `/api/v1/principal-companies/[id]` | GET, PUT, DELETE | Yes | Required/Scoped | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/procurement/orders` | GET, POST | Public/Setup | Required/Scoped | Read+Write | 400 | 60ms / 68ms |
| `/api/v1/procurement/orders/[id]` | GET | Public/Setup | Global/User | Read-only | NOT TESTED (dynamic param) | — |
| `/api/v1/procurement/orders/[id]/cancel` | POST | Public/Setup | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/procurement/orders/[id]/submit` | POST | Public/Setup | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/procurement/outstanding` | GET | Public/Setup | Required/Scoped | Read-only | 400 | 55ms / 86ms |
| `/api/v1/procurement/payables` | GET | Public/Setup | Required/Scoped | Read-only | 400 | 53ms / 54ms |
| `/api/v1/procurement/payments` | GET, POST | Public/Setup | Required/Scoped | Read+Write | 200 | 100ms / 101ms |
| `/api/v1/procurement/reports/history` | GET | Public/Setup | Required/Scoped | Read-only | 400 | 52ms / 54ms |
| `/api/v1/procurement/suppliers` | GET, POST | Public/Setup | Required/Scoped | Read+Write | 400 | 52ms / 54ms |
| `/api/v1/procurement/suppliers/[id]` | GET, PUT | Public/Setup | Required/Scoped | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/products` | GET, POST | Yes | Required/Scoped | Read+Write | 200 | 147ms / 147ms |
| `/api/v1/products/[id]` | GET, PUT, DELETE | Yes | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/purchases` | GET, POST | Public/Setup | Global/User | Read+Write | 200 | 102ms / 103ms |
| `/api/v1/purchases/[id]` | GET | Public/Setup | Global/User | Read-only | NOT TESTED (dynamic param) | — |
| `/api/v1/purchases/[id]/receive` | POST | Public/Setup | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/reports/kpis` | GET | Public/Setup | Global/User | Read-only | 200 (was 200) | 151ms / 161ms |
| `/api/v1/reports/profit-loss` | GET | Public/Setup | Global/User | Read-only | 200 (was 200) | 90ms / 102ms |
| `/api/v1/reports/trends` | GET | Public/Setup | Global/User | Read-only | 200 | 151ms / 155ms |
| `/api/v1/reports/trial-balance` | GET | Public/Setup | Global/User | Read-only | 200 (was 200) | 94ms / 108ms |
| `/api/v1/reservations` | GET, POST | Public/Setup | Required/Scoped | Read+Write | 200 | 99ms / 101ms |
| `/api/v1/returns/purchases` | GET, POST | Public/Setup | Required/Scoped | Read+Write | 400 | 53ms / 53ms |
| `/api/v1/returns/purchases/[id]/dispatch` | POST | Public/Setup | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/returns/purchases/[id]/settle` | POST | Public/Setup | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/returns/sales` | GET, POST | Public/Setup | Required/Scoped | Read+Write | 400 | 51ms / 56ms |
| `/api/v1/returns/sales/[id]` | GET | Public/Setup | Global/User | Read-only | NOT TESTED (dynamic param) | — |
| `/api/v1/returns/sales/[id]/approve` | POST | Public/Setup | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/returns/sales/[id]/inspect` | POST | Public/Setup | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/returns/sales/[id]/refund` | POST | Public/Setup | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/roles` | GET, POST | Public/Setup | Global/User | Read+Write | 200 | 101ms / 102ms |
| `/api/v1/sales-targets` | GET, POST | Public/Setup | Required/Scoped | Read+Write | 400 | 51ms / 52ms |
| `/api/v1/sales-targets/evaluate` | POST | Public/Setup | Required/Scoped | Read+Write | NOT TESTED (write/mutating) | — |
| `/api/v1/sales/customers/[id]/account` | GET | Public/Setup | Global/User | Read-only | NOT TESTED (dynamic param) | — |
| `/api/v1/sales/dashboard` | GET | Public/Setup | Required/Scoped | Read-only | 400 | 52ms / 52ms |
| `/api/v1/sales/orders` | GET, POST | Public/Setup | Required/Scoped | Read+Write | 400 | 51ms / 51ms |
| `/api/v1/sales/orders/[id]` | GET, PUT | Public/Setup | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/sales/orders/[id]/cancel` | POST | Public/Setup | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/sales/orders/[id]/confirm` | POST | Public/Setup | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/sales/products/available` | GET | Public/Setup | Required/Scoped | Read-only | 400 | 57ms / 58ms |
| `/api/v1/users` | GET, POST | Public/Setup | Global/User | Read+Write | 200 | 100ms / 100ms |
| `/api/v1/users/[id]` | GET, PUT, DELETE | Public/Setup | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/vendors` | GET, POST | Public/Setup | Global/User | Read+Write | 200 | 98ms / 109ms |
| `/api/v1/vendors/[id]` | GET, PUT | Public/Setup | Global/User | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/v1/warehouses` | GET, POST | Yes | Required/Scoped | Read+Write | 400 | 104ms / 108ms |
| `/api/v1/warehouses/[id]` | GET, PUT, DELETE | Yes | Required/Scoped | Read+Write | NOT TESTED (dynamic param) | — |

## 2. Field Sales Management System (FSMS) Endpoints
| Route | Methods | Auth | Tenant/Business | Mode | Live HTTP Result | Warm p50 / p95 |
|---|---|---|---|---|---|---|
| `/api/analytics/dealerships` | GET | Public/Login | Dealership/Role Scoped | Read-only | 200 | 170ms / 203ms |
| `/api/analytics/overview` | GET | Public/Login | Dealership/Role Scoped | Read-only | 200 | 114ms / 114ms |
| `/api/analytics/products` | GET | Public/Login | Dealership/Role Scoped | Read-only | 200 | 218ms / 261ms |
| `/api/analytics/sales` | GET | Public/Login | Dealership/Role Scoped | Read-only | 200 | 164ms / 164ms |
| `/api/analytics/sales-representatives` | GET | Public/Login | Dealership/Role Scoped | Read-only | 200 | 214ms / 215ms |
| `/api/analytics/sales/trends` | GET | Public/Login | Dealership/Role Scoped | Read-only | 200 | 164ms / 171ms |
| `/api/analytics/target-achievement` | GET | Public/Login | Dealership/Role Scoped | Read-only | 200 | 165ms / 172ms |
| `/api/analytics/visits` | GET | Public/Login | Dealership/Role Scoped | Read-only | 200 | 168ms / 169ms |
| `/api/audit-logs` | GET | Yes | Dealership/Role Scoped | Read-only | 200 | 162ms / 163ms |
| `/api/audit-logs/[id]` | GET | Yes | Dealership/Role Scoped | Read-only | NOT TESTED (dynamic param) | — |
| `/api/audit-logs/resource/[type]/[id]` | GET | Yes | Dealership/Role Scoped | Read-only | NOT TESTED (dynamic param) | — |
| `/api/audit-logs/summary` | GET | Yes | Dealership/Role Scoped | Read-only | 200 | 164ms / 168ms |
| `/api/auth/login` | POST | Public/Login | Dealership/Role Scoped | Read+Write | NOT TESTED (write/mutating) | — |
| `/api/auth/logout` | POST | Public/Login | Dealership/Role Scoped | Read+Write | NOT TESTED (write/mutating) | — |
| `/api/auth/me` | GET | Yes | Dealership/Role Scoped | Read-only | 200 | 106ms / 106ms |
| `/api/beats` | GET, POST | Yes | Dealership/Role Scoped | Read+Write | 200 | 202ms / 207ms |
| `/api/beats/[id]` | GET, PUT, PATCH, DELETE | Yes | Dealership/Role Scoped | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/custom-orders` | GET, POST | Yes | Dealership/Role Scoped | Read+Write | 200 | 159ms / 160ms |
| `/api/custom-orders/[id]` | GET, PATCH | Yes | Dealership/Role Scoped | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/custom-orders/[id]/approve` | POST | Yes | Dealership/Role Scoped | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/custom-orders/[id]/cancel` | POST | Yes | Dealership/Role Scoped | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/custom-orders/[id]/history` | GET | Yes | Dealership/Role Scoped | Read-only | NOT TESTED (dynamic param) | — |
| `/api/custom-orders/[id]/reject` | POST | Yes | Dealership/Role Scoped | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/custom-orders/[id]/retry` | POST | Yes | Dealership/Role Scoped | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/custom-orders/[id]/submit` | POST | Yes | Dealership/Role Scoped | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/custom-orders/degraded-summary` | GET | Yes | Dealership/Role Scoped | Read-only | 200 | 152ms / 166ms |
| `/api/dealerships` | GET, POST | Yes | Dealership/Role Scoped | Read+Write | 200 | 154ms / 167ms |
| `/api/dealerships/[id]` | GET, PUT | Yes | Dealership/Role Scoped | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/dealerships/[id]/status` | PATCH | Yes | Dealership/Role Scoped | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/dealerships/[id]/summary` | GET | Yes | Dealership/Role Scoped | Read-only | NOT TESTED (dynamic param) | — |
| `/api/dealerships/reconcile` | GET, POST | Yes | Dealership/Role Scoped | Read+Write | 200 | 151ms / 152ms |
| `/api/erp/status` | GET | Yes | Dealership/Role Scoped | Read-only | 200 | 200ms / 214ms |
| `/api/integrations/erp` | GET, PUT | Yes | Dealership/Role Scoped | Read+Write | 200 | 151ms / 164ms |
| `/api/integrations/erp/collections` | GET, POST | Yes | Dealership/Role Scoped | Read+Write | 503 | 150ms / 162ms |
| `/api/integrations/erp/collections/[id]/verify` | POST | Yes | Dealership/Role Scoped | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/integrations/erp/customers` | GET, POST | Yes | Dealership/Role Scoped | Read+Write | 503 | 151ms / 151ms |
| `/api/integrations/erp/customers/[id]` | GET, PATCH | Yes | Dealership/Role Scoped | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/integrations/erp/health` | GET, POST | Yes | Dealership/Role Scoped | Read+Write | 503 | 160ms / 161ms |
| `/api/integrations/erp/orders` | GET, POST | Yes | Dealership/Role Scoped | Read+Write | 503 | 156ms / 162ms |
| `/api/integrations/erp/orders/[id]` | GET, PATCH | Yes | Dealership/Role Scoped | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/integrations/erp/orders/[id]/cancel` | POST | Yes | Dealership/Role Scoped | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/integrations/erp/outbox` | GET | Yes | Dealership/Role Scoped | Read-only | 200 | 209ms / 215ms |
| `/api/integrations/erp/outbox/process` | POST | Yes | Dealership/Role Scoped | Read+Write | NOT TESTED (write/mutating) | — |
| `/api/integrations/erp/prices` | GET | Yes | Dealership/Role Scoped | Read-only | 400 | 108ms / 109ms |
| `/api/integrations/erp/products` | GET | Yes | Dealership/Role Scoped | Read-only | 503 | 161ms / 169ms |
| `/api/integrations/erp/stock` | GET | Yes | Dealership/Role Scoped | Read-only | 400 | 109ms / 112ms |
| `/api/notifications` | GET | Yes | Dealership/Role Scoped | Read-only | 200 | 164ms / 164ms |
| `/api/notifications/[id]` | GET | Yes | Dealership/Role Scoped | Read-only | NOT TESTED (dynamic param) | — |
| `/api/notifications/[id]/archive` | PATCH | Yes | Dealership/Role Scoped | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/notifications/[id]/read` | PATCH | Yes | Dealership/Role Scoped | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/notifications/[id]/unread` | PATCH | Yes | Dealership/Role Scoped | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/notifications/mark-all-read` | POST | Yes | Dealership/Role Scoped | Read+Write | NOT TESTED (write/mutating) | — |
| `/api/notifications/preferences` | GET, PATCH | Yes | Dealership/Role Scoped | Read+Write | 200 | 165ms / 186ms |
| `/api/notifications/unread-count` | GET | Yes | Dealership/Role Scoped | Read-only | 200 | 161ms / 174ms |
| `/api/orders` | GET, POST | Yes | Dealership/Role Scoped | Read+Write | 200 | 173ms / 174ms |
| `/api/orders/[id]` | GET | Yes | Dealership/Role Scoped | Read-only | NOT TESTED (dynamic param) | — |
| `/api/orders/[id]/retry` | POST | Yes | Dealership/Role Scoped | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/orders/[id]/status` | GET | Yes | Dealership/Role Scoped | Read-only | NOT TESTED (dynamic param) | — |
| `/api/orders/summary` | GET | Yes | Dealership/Role Scoped | Read-only | 200 | 162ms / 165ms |
| `/api/orders/validate` | POST | Yes | Dealership/Role Scoped | Read+Write | NOT TESTED (write/mutating) | — |
| `/api/outlets` | GET, POST | Yes | Dealership/Role Scoped | Read+Write | 200 | 213ms / 214ms |
| `/api/outlets/[id]` | GET, PUT, PATCH, DELETE | Yes | Dealership/Role Scoped | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/pre-orders` | GET, POST | Yes | Dealership/Role Scoped | Read+Write | 200 | 161ms / 162ms |
| `/api/pre-orders/[id]` | GET, PATCH | Yes | Dealership/Role Scoped | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/pre-orders/[id]/cancel` | POST | Yes | Dealership/Role Scoped | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/pre-orders/[id]/confirm` | POST | Yes | Dealership/Role Scoped | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/pre-orders/[id]/history` | GET | Yes | Dealership/Role Scoped | Read-only | NOT TESTED (dynamic param) | — |
| `/api/pre-orders/[id]/reject` | POST | Yes | Dealership/Role Scoped | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/pre-orders/[id]/submit` | POST | Yes | Dealership/Role Scoped | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/pre-orders/summary` | GET | Yes | Dealership/Role Scoped | Read-only | 200 | 163ms / 167ms |
| `/api/products` | GET | Yes | Dealership/Role Scoped | Read-only | 200 | 181ms / 182ms |
| `/api/products/[id]` | GET | Yes | Dealership/Role Scoped | Read-only | NOT TESTED (dynamic param) | — |
| `/api/products/categories` | GET | Yes | Dealership/Role Scoped | Read-only | 200 | 122ms / 132ms |
| `/api/products/sync` | GET, POST | Yes | Dealership/Role Scoped | Read+Write | 200 | 122ms / 123ms |
| `/api/reconciliation` | GET | Yes | Dealership/Role Scoped | Read-only | 200 | 181ms / 181ms |
| `/api/reconciliation/[id]` | GET | Yes | Dealership/Role Scoped | Read-only | NOT TESTED (dynamic param) | — |
| `/api/reconciliation/[id]/history` | GET | Yes | Dealership/Role Scoped | Read-only | NOT TESTED (dynamic param) | — |
| `/api/reconciliation/[id]/resolve` | POST | Yes | Dealership/Role Scoped | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/reconciliation/[id]/retry` | POST | Yes | Dealership/Role Scoped | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/reconciliation/run` | POST | Yes | Dealership/Role Scoped | Read+Write | NOT TESTED (write/mutating) | — |
| `/api/reconciliation/runs` | GET | Yes | Dealership/Role Scoped | Read-only | 200 | 181ms / 192ms |
| `/api/reconciliation/runs/[id]` | GET | Yes | Dealership/Role Scoped | Read-only | NOT TESTED (dynamic param) | — |
| `/api/reconciliation/summary` | GET | Yes | Dealership/Role Scoped | Read-only | 200 | 180ms / 191ms |
| `/api/routes` | GET, POST | Yes | Dealership/Role Scoped | Read+Write | 200 | 241ms / 244ms |
| `/api/routes/[id]` | GET, PUT, PATCH, DELETE | Yes | Dealership/Role Scoped | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/sales-reps` | GET | Yes | Dealership/Role Scoped | Read-only | 200 | 239ms / 240ms |
| `/api/sr/dashboard` | GET | Yes | Dealership/Role Scoped | Read-only | 403 | 124ms / 136ms |
| `/api/sync/acknowledge` | POST | Yes | Dealership/Role Scoped | Read+Write | NOT TESTED (write/mutating) | — |
| `/api/sync/bootstrap` | GET | Yes | Dealership/Role Scoped | Read-only | 200 | 240ms / 241ms |
| `/api/sync/pull` | GET | Yes | Dealership/Role Scoped | Read-only | 200 | 189ms / 191ms |
| `/api/sync/push` | POST | Yes | Dealership/Role Scoped | Read+Write | NOT TESTED (write/mutating) | — |
| `/api/sync/status` | GET | Yes | Dealership/Role Scoped | Read-only | 200 | 124ms / 126ms |
| `/api/system/performance` | GET | Yes | Dealership/Role Scoped | Read-only | 403 | 122ms / 123ms |
| `/api/targets` | GET, POST | Yes | Dealership/Role Scoped | Read+Write | 200 | 185ms / 195ms |
| `/api/targets/[id]` | GET, PATCH | Yes | Dealership/Role Scoped | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/targets/[id]/achievement` | GET | Yes | Dealership/Role Scoped | Read-only | NOT TESTED (dynamic param) | — |
| `/api/targets/[id]/assign` | POST | Yes | Dealership/Role Scoped | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/targets/[id]/cancel` | POST | Yes | Dealership/Role Scoped | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/targets/[id]/pause` | POST | Yes | Dealership/Role Scoped | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/targets/[id]/resume` | POST | Yes | Dealership/Role Scoped | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/visits` | GET, POST | Yes | Dealership/Role Scoped | Read+Write | 200 | 244ms / 245ms |
| `/api/visits/[id]` | GET | Yes | Dealership/Role Scoped | Read-only | NOT TESTED (dynamic param) | — |
| `/api/visits/[id]/cancel` | POST | Yes | Dealership/Role Scoped | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/visits/[id]/check-in` | POST | Yes | Dealership/Role Scoped | Read+Write | NOT TESTED (dynamic param) | — |
| `/api/visits/[id]/check-out` | POST | Yes | Dealership/Role Scoped | Read+Write | NOT TESTED (dynamic param) | — |
