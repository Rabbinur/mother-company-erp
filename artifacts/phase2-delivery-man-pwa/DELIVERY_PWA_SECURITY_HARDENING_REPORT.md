# DELIVERY PWA — SECURITY HARDENING REPORT

**Target:** `src/services/DeliveryManService.ts` (`getAuthorizedProof`), `src/app/api/v1/delivery-man/proofs/[id]/route.ts`  
**Status:** `PASS`

---

## 1. Remediation Implemented

- **`DeliveryManService.getAuthorizedProof(user, proofId, scopedDealershipId?)`:**
  1. Resolves `effectiveDealershipId` from `scopedDealershipId` (returned by `authenticateDriverRequest(req, true)` -> `verifyDeliveryAuthContext(user)`), or directly via `verifyDeliveryAuthContext(user)` when called outside the route.
  2. Rejects inactive/deleted users and suspended/removed `DealershipMembership` records via `verifyDeliveryAuthContext(user)` with `"Access denied: ..."`.
  3. Rejects missing dealership context for non-Mother-Admin roles (`!isMotherAdminRole(user.role)`) with `"Access denied: missing dealership context"`.
  4. Enforces `proof.businessId === user.businessId` (throws `"Cross-business proof access denied"`).
  5. Enforces `proof.dealershipId === effectiveDealershipId` for all non-Mother-Admin roles (`dealership_admin`, `driver`, `delivery_staff`, `manager`, etc.) — throws `"Cross-dealership proof access denied"`.
  6. Enforces `proof.driverId === user.userId` for driver roles (`isDriverRole(user.role)`).
  7. Preserves Mother Company admin access (`MOTHER_ADMIN_ROLES`: `super_admin`, `owner`, `admin`, `mother_admin`) across dealerships within the same `businessId`.
- **`src/app/api/v1/delivery-man/proofs/[id]/route.ts`:**
  - Passes server-verified `auth.scopedDealershipId` to `DeliveryManService.getAuthorizedProof(auth.user, id, auth.scopedDealershipId)`. Client-supplied query/body `dealershipId` is never trusted.
  - Both proof metadata and `dataUrl` file payload are gated by this single authorization check.

---

## 2. Automated Test Evidence

Verified in `tests/phase2-delivery-man-pwa.test.mjs` (`7/7` pass):
- Same-dealership `dealership_admin`: authorized.
- Different-dealership `dealership_admin`: rejected with `Cross-dealership proof access denied` and HTTP `403` from `GET /api/v1/delivery-man/proofs/[id]` (even when `?dealershipId=<target>` is passed by client).
- Driver accessing another driver's proof: rejected (`cannot view another driver's delivery proof`).
- Driver accessing another dealership's proof: rejected (`Cross-dealership proof access denied`).
- Mother Company `admin`: authorized within `businessId`.
- Missing dealership context: rejected (`missing dealership context`).
