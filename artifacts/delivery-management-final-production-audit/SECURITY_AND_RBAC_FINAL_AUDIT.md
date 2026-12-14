# Security, RBAC & Variance Approval Final Audit (Audit D & Audit E)

**Mode:** Full Route & Service Inspection + Automated Unit Tests + Staging API Evidence (`FINAL_AUDIT_VERIFY_2026_12_14`)  
**Verdict:** **PASS**

---

## 1. Endpoint-by-Endpoint Authorization Coverage

| Endpoint | Guard Applied | Dealership Scope | Driver Self-Scope |
|---|---|---|---|
| `GET /api/v1/delivery/dispatches` | `requireAuth` + `verifyDeliveryAuthContext` | Yes (rejects cross-dealership query & unlinked `dealership_admin`) | Yes (`deliverymanId = user.userId`) |
| `POST /api/v1/delivery/dispatches` | `DISPATCH_MANAGER_ROLES` + `verifyDeliveryAuthContext` | Yes (validates every `orderId` & assigned `deliverymanId`) | Drivers excluded (`403`) |
| `GET /api/v1/delivery/dispatches/[id]` | `authorizeDispatchAccess(..., DISPATCH_FIELD_ROLES)` | Yes (`verifyDeliveryAuthContext`) | Yes (assigned `deliverymanId` only) |
| `POST .../load` | `authorizeDispatchAccess(..., DISPATCH_MANAGER_ROLES)` | Yes | Drivers excluded (`403`) |
| `POST .../start` | `authorizeDispatchAccess(..., DISPATCH_FIELD_ROLES)` | Yes | Yes (assigned `deliverymanId` only) |
| `POST .../deliveries` | `authorizeDispatchAccess(..., DISPATCH_FIELD_ROLES)` | Yes | Yes (assigned `deliverymanId` only) |
| `POST .../close` | `authorizeDispatchAccess(..., DISPATCH_CLOSE_ROLES)` | Yes | Drivers excluded (`403`) |
| `POST .../approve-variance` | `authorizeDispatchAccess(..., DISPATCH_VARIANCE_APPROVE_ROLES)` | Yes | Drivers excluded (`403`) + non-self-approval |
| `POST .../cancel` | `authorizeDispatchAccess(..., DISPATCH_MANAGER_ROLES)` | Yes | Drivers excluded (`403`) |
| `POST .../returns` | `authorizeDispatchAccess(..., DISPATCH_MANAGER_ROLES)` | Yes | Drivers excluded (`403`) |
| `GET /api/v1/delivery/reconciliation` | `DISPATCH_FIELD_ROLES` + `verifyDeliveryAuthContext` | Yes | Yes (blocks querying other drivers, `403`) |
| `POST /api/v1/delivery/expenses` | `authorizeDispatchAccess(..., DISPATCH_MANAGER_ROLES)` | Yes | Drivers excluded (`403`) |

## 2. Stale JWT, Suspended User & Removed Membership
- [`verifyDeliveryAuthContext`](file:///D:/own/Delear%20Project/mother-company-erp/src/lib/auth/delivery-auth.ts#L45-L96) queries `User` (`status === "active"`, `isDeleted !== true`) and `DealershipMembership` (`status === "active"`) on every request when MongoDB is connected.
- Tested live in `FINAL_AUDIT_VERIFY_2026_12_14`: suspending `DealershipMembership` immediately caused the previously valid JWT to receive `HTTP 403` on `/dispatches` and `/reconciliation`.

## 3. Variance Approval & Immutability (Audit E)
- **Zero Variance:** `varianceApprovalStatus: "not_applicable"`.
- **Non-Zero Variance:** Defaults to `varianceApprovalStatus: "pending_approval"` unless `approveVariance: true` is explicitly sent by `DISPATCH_VARIANCE_APPROVE_ROLES`.
- **Driver Self-Approval:** Blocked in both `closeAndReconcileDispatch` and `approveDispatchVariance` (`actorId === dispatch.deliverymanId` → rejected, `HTTP 403` at route level).
- **Audit Trail & Immutability:** Persists `varianceApprovedBy`, `varianceApprovedAt`, `varianceApprovalReason`, `varianceApprovalHistory`, and `AuditLog` (`DISPATCH_VARIANCE_APPROVED`). Subsequent overwrite attempts fail with `HTTP 400`.
