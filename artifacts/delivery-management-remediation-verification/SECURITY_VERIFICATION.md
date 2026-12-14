# Security & RBAC Verification (`DELIVERY_REMEDIATION_VERIFY_2026_12_14_001`)

## Root Cause Fixed
- `src/app/api/v1/auth/login/route.ts`: Now falls back to `user.dealershipId` when `DealershipMembership` is absent so `dealership_admin` JWTs carry `dealershipId`.
- `src/lib/auth/delivery-auth.ts`: Added `resolveUserScopedDealershipId(user)` (DB fallback + fail-closed `403` for unlinked `dealership_admin`), enforced on `GET/POST /api/v1/delivery/dispatches` and `[id]/{load,start,deliveries,close,cancel,returns}`.

## Live Staging Results (`verify_run_output.json`)
- `GET /api/v1/delivery/dispatches?dealershipId=<dlrBId>` as Dealership A Admin: **`HTTP 403`**
- `POST /api/v1/delivery/dispatches` with Dealership B Order as Dealership A Admin: **`HTTP 403`**
- `POST /api/v1/delivery/dispatches/<dispBId>/load` as Dealership A Admin: **`HTTP 403`**
- `POST /api/v1/delivery/dispatches/<dispA1Id>/close` as `delivery_staff` Driver: **`HTTP 403`**
