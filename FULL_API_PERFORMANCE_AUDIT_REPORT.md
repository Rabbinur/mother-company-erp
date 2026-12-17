# FULL API PERFORMANCE AUDIT REPORT
**Audit Date:** 2026-12-17  
**Environment:** Local pre-built Next.js servers (`mother-company-erp` @ `http://localhost:3001`, `field-sales-management-system` @ `http://localhost:3000`) connected to configured MongoDB Atlas databases (`mother-company-delar` and `field-sales`).

## 1. Screenshot Investigation (4–25 Second Delays & HTTP 400s)
| Request | Observed (Screenshot) | Root Cause Proven |
|---|---|---|
| `dashboard?_rsc=...` | 200 (25.80 s) | Cold `next dev --webpack` on-demand SSR/RSC route compilation. Pre-built `next start` serves `/login` in `271 ms` (ERP) and `88 ms` (FSMS). |
| `me` | 200 (4.34 s) | Cold `next dev` route compilation + duplicate `User.findById` query (`getSessionUser` + route handler). |
| `notifications` | 200 (10.44 s) | Cold `next dev` route compilation + missing compound indexes on `targetUserId, createdAt` and `targetRole, createdAt`. |
| `dealerships` | 400 (10.43 s) | Cold `next dev` compile + `admin@mothercompany.com` (`super_admin`) has no `businessId` in `mother-company-delar` DB -> `BUSINESS_REQUIRED`. |
| `executive?period=last_30_days` | 400 (10.14 s) | Cold `next dev` compile + `super_admin` without `businessId` -> `400 Business context required`. |

## 2. Baseline Measurements Summary
- **Mother ERP (`78` non-dynamic GET routes tested):**
  - `7` accounting/KPI endpoints exceeded `1,000 ms` p95 (up to `2,483 ms` on `/api/v1/accounting/reports/balance-sheet`).
  - `1` endpoint (`/api/v1/accounting/reports/ledger`) returned `500` instead of `400` when `accountId`/`accountCode` was omitted.
  - `32` endpoints returned `400` (`Business context required` / `BUSINESS_REQUIRED`) under `super_admin` without a `Business` record.
- **FSMS (`49` non-dynamic GET routes tested):**
  - **All 40 accessible endpoints ran under `261 ms` p95** (slowest: `/api/analytics/products` at `261 ms`, `/api/visits` at `245 ms`, `/api/routes` at `244 ms`).
  - Remaining `9` 4xx/503 responses were expected role guards (`/api/sr/dashboard`, `/api/system/performance`) or `ERP_PROVIDER=mock` / missing query params on `/api/integrations/erp/*`.

## 3. Database & Query Findings
- **Fixed in Code:**
  - `AccountingService.ensureDefaultAccounts()`: Replaced 14 sequential `Account.findOne` queries per call with a single batched `Account.find({ code: { $in: codes } })` + process-level scope memoization.
  - `AccountingService.getBalanceSheet()`: Parallelized `getTrialBalance()` and `getProfitAndLoss()` via `Promise.all`.
  - `ReportService.getDashboardKPIs()`: Parallelized 10 independent DB queries/aggregations and eliminated the N+1 `ProductVariant.findById` loop using a single `$in` batch query.
  - `/api/v1/auth/me`: Eliminated the redundant second `User.findById` round-trip while preserving full `tokenVersion` revocation.
  - `Notification` schema: Added compound indexes `{ targetUserId: 1, createdAt: -1 }` and `{ targetRole: 1, createdAt: -1 }`.
