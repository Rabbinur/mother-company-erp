# BUSINESS CONTEXT ERROR ROOT CAUSE REPORT
**Audit Date:** 2026-12-17  
**Repositories:** Mother Company ERP (`28b3345` + uncommitted fixes) & FSMS (`c6b6f59` + uncommitted UI polish)

---

## 1. Exact Error Origin
- **Error Payload:** `{"success": false, "message": "Business context required", "code": "OPERATION_FAILED"}`
- **HTTP Status:** `400`
- **Error Code Source:** `src/lib/utils/api-response.ts` (`errorResponse(msg, status = 400, data = null, code = "OPERATION_FAILED")`).
- **Companion Error:** `{"success": false, "message": "Super-admin access requires explicit businessId target", "code": "BUSINESS_REQUIRED"}` from `src/lib/auth/tenancy-guard.ts` (`assertBusinessAccess`).
- **FSMS Search Result:** Zero occurrences of `"Business context required"` or `BUSINESS_REQUIRED` in `field-sales-management-system/src`.

## 2. Complete Root-Cause Chain
1. **Active Local Database State:** `mother-company-erp/.env` points to database `mother-company-delar`, which contains only initial setup data (`users: 1` — `admin@mothercompany.com` with `role: "super_admin"`, `businesses: 0`, `dealerships: 0`).
2. **Pre-filled Login Account:** `src/app/login/page.tsx` pre-fills `admin@mothercompany.com` (`super_admin`), which intentionally has **no** `User.businessId` and no `DealershipMembership`.
3. **Owner Login Gap (`src/app/api/v1/auth/login/route.ts` & `src/lib/auth/session.ts`):** Previously, `login/route.ts` resolved `businessId` only from `user.businessId || membership?.businessId`. If an `owner` user had `User.businessId` unset (only `Business.ownerId` set), `signToken()` omitted `businessId`, causing downstream routes to fail with `400 Business context required`. Likewise, `getSessionUser()` did not backfill `dbUser.businessId` onto the returned session payload.
4. **Frontend Mount Requests (`src/app/dashboard/page.tsx`):** Previously, `ExecutiveDashboardPage` unconditionally fired `useGetDealershipsQuery()` and `useGetDashboardExecutiveQuery()` on mount even when logged in as `super_admin` without `businessId`, causing immediate `400` responses in Chrome Network.

## 3. Affected Endpoints (Mother ERP)
45+ route handlers check `!businessId` and return `errorResponse("Business context required", 400)` (or delegate to `assertBusinessAccess` -> `400 BUSINESS_REQUIRED`):
- `/api/v1/dashboard/executive`, `/api/v1/analytics/operational`
- `/api/v1/dealerships`, `/api/v1/business`, `/api/v1/dealership-memberships`, `/api/v1/dealership-products`, `/api/v1/principal-companies`, `/api/v1/warehouses`
- `/api/v1/automation/*`, `/api/v1/claims`, `/api/v1/integrations/status`
- `/api/v1/delivery/*`, `/api/v1/procurement/*`, `/api/v1/returns/*`
- `/api/v1/sales/dashboard`, `/api/v1/sales/orders`, `/api/v1/sales/products/available`, `/api/v1/sales-targets/*`

## 4. Implemented Fixes (Preserving All Tenant Isolation Rules)
1. **`src/app/api/v1/auth/login/route.ts`:** When `user.role === "owner"` and `!resolvedBusinessId`, resolves `Business.findOne({ ownerId: user._id, status: "active", isDeleted: false }).select("_id").lean()` and includes `businessId` / `dealershipId` in the login response `user` payload. `super_admin` intentionally remains without an implicit `businessId`.
2. **`src/lib/auth/session.ts`:** Selects `businessId` in `validateSessionWithDatabase()` and populates `payload.businessId || (dbUser.businessId ? String(dbUser.businessId) : undefined)` while preserving strict `tokenVersion`, `status === "active"`, `!isDeleted`, and fail-closed DB error handling.
3. **`src/app/dashboard/page.tsx`:** Checks `useGetMeQuery()` first; when `role === "super_admin"` and `!businessId`, skips firing failing `/api/v1/dealerships` and `/api/v1/dashboard/executive` requests and displays a clear informational message.

## 5. Regression Test & Security Verification
- Added unit test in `tests/auth-business-context.test.mjs` verifying `getSessionUser()` backfills `businessId` from authoritative `dbUser.businessId` for `owner` while keeping `super_admin.businessId === undefined`.
- `npx tsc --noEmit`: **PASS** (`0` errors).
- `npm test`: **PASS** (`295/295` across `68` suites).
- `npm run build`: **PASS** (`99/99` pages).
