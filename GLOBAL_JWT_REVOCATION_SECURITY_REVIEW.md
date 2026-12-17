# GLOBAL JWT TOKEN REVOCATION SECURITY REVIEW

**Repository:** `D:\own\Delear Project\mother-company-erp` (Base `main` @ `13e35eaecf0cd8483059a6e08b4180cdc9033f07` + uncommitted revocation hardening)  
**FSMS Repository:** `D:\own\Delear Project\field-sales-management-system` (`main` @ `c6b6f59c965d9abbb3f54588c42e2a0771ab4ac1`, untouched)  
**Final Verdict:** **`PASS`**

---

## 1. Authentication-Path Inventory (`mother-company-erp`)

| Path / Module | Function | Token Source | JWT Verification | User DB Lookup | `tokenVersion` Validation | Revocation Enforced |
|---|---|---|---|---|---|---|
| `src/app/api/v1/auth/login/route.ts` | `POST` | Password login | Issues via `signToken()` | `User.findOne({ email })` | Embeds `user.tokenVersion ?? 0` | Issuance |
| `src/lib/auth/session.ts` | `getSessionUser()`, `requireAuth()`, `requirePermission()` | `mc_erp_token` cookie or `Authorization: Bearer` | `verifyToken(token)` | `User.findById(payload.userId)` (fail-closed) | Enforces `typeof tokenVersion === "number"` & `=== (dbUser.tokenVersion ?? 0)` | **YES (Global)** |
| General ERP & Admin APIs (`/api/v1/orders`, `/accounting`, `/users`, `/customers`, `/inventory`, `/reports`, `/auth/me`, etc.) | `getSessionUser` / `requirePermission` | Cookie / Bearer | Via `session.ts` | Single `User.findById` in `session.ts` | Via `session.ts` | **YES** |
| `src/lib/auth/driver-auth.ts` & `delivery-auth.ts` | `authenticateDriverRequest()` + `verifyDeliveryAuthContext()` | Cookie / Bearer | Via `requireAuth` (`session.ts`) | `User.findById` + `DealershipMembership.find` | Enforced in both `session.ts` and `delivery-auth.ts` | **YES** |
| Delivery Man APIs (`/api/v1/delivery-man/*` — all 12 routes) | `authenticateDriverRequest()` | Cookie / Bearer | Via `driver-auth.ts` | Via `session.ts` + `delivery-auth.ts` | Enforced | **YES** |
| `src/app/api/v1/auth/logout/route.ts` | `POST` | Cookie / Bearer (`getSessionUser(req)`) | `getSessionUser(req)` | `User.updateOne({ _id: user.userId }, { $inc: { tokenVersion: 1 } })` | Increments DB version atomically; returns `503` if DB update fails | **Revoker** |
| `src/proxy.ts` | `proxy()` | `mc_erp_token` cookie | `verifyToken(token)` | Edge runtime (no DB) | Redirects unauthenticated SSR page requests; all API data calls fail-closed in `session.ts` | SSR Guard (API enforced) |
| `src/app/api/cron/automation/route.ts` | `GET`/`POST` | `CRON_SECRET` Bearer | Shared secret | N/A (not user JWT) | N/A | Service Secret |
| `src/app/api/v1/integrations/field-sales/*` | `verifyIntegrationAuth()` | API Key/Secret headers | HMAC / API key | N/A (service-to-service) | N/A | Service Key |

**Uncovered User JWT API Paths:** None (`0`).

---

## 2. JWT Issuance & Verification Findings

- **Issuance (`login/route.ts`):** Signs `tokenVersion: typeof user.tokenVersion === "number" ? user.tokenVersion : 0`, ensuring legacy DB users without a `tokenVersion` field receive `0` cleanly without needing an immediate migration.
- **Verification (`session.ts` & `delivery-auth.ts`):**
  - Verifies JWT signature & expiration (`verifyToken`).
  - Rejects missing/malformed `payload.userId`.
  - Rejects missing or non-numeric `payload.tokenVersion` (legacy JWTs without `tokenVersion` cannot silently bypass revocation).
  - Queries `User.findById` with `{ status, isDeleted, role, customPermissions, tokenVersion }`; defaults missing DB `tokenVersion` to `0` (`dbUser.tokenVersion ?? 0`).
  - Rejects missing, deleted, or inactive users, and fails closed (returns `null` -> HTTP `401`) on DB outages.

---

## 3. Logout Security Review

- Authenticated identity comes exclusively from `getSessionUser(req)` (never from request body).
- `$inc: { tokenVersion: 1 }` executes atomically; repeated/concurrent logouts cannot roll back versions.
- If the DB revocation update throws, `POST /api/v1/auth/logout` clears the cookie AND returns HTTP `503 LOGOUT_REVOCATION_FAILED` (`revoked: false`) instead of falsely claiming success.
- Cookie cleared with `httpOnly: true`, `secure: process.env.NODE_ENV === "production"`, `sameSite: "lax"`, `expires: new Date(0)`, `path: "/"`.

---

## 4. Cross-Application Trust Boundaries (Mother ERP ↔ FSMS)

- **FSMS (`field-sales-management-system`):** Maintains its own separate session store and auth cookies (`fsms_session`) and communicates with Mother ERP over service-to-service API credentials (`FIELD_SALES_API_KEY` / `FIELD_SALES_API_SECRET`), not Mother ERP user JWTs.
- **Delivery Man PWA:** Uses Mother ERP JWTs (`mc_erp_token`), so Mother ERP logout immediately revokes Delivery Man PWA sessions as well.
- Mother ERP logout revokes only Mother ERP user sessions and does not disrupt FSMS service-to-service integration credentials.

---

## 5. Performance & Regression Test Results

- **Performance:** `validateSessionWithDatabase()` in `session.ts` fetches `status`, `isDeleted`, `role`, `customPermissions`, and `tokenVersion` in a single `User.findById(...).select(...).lean()` query and passes `liveRole`/`livePermissions` to `requirePermission()`, avoiding a duplicate `User` query on permission-checked routes. No caching delays revocation.
- **Regression Results (`mother-company-erp`):**
  - `npx tsc --noEmit`: **PASS** (exit code `0`)
  - `npm test`: **PASS** (`294/294` tests across `68` suites, `0` failed, `0` skipped — includes all 14 revocation scenarios in `tests/jwt-revocation-security.test.mjs`)
  - `npm run build`: **PASS** (exit code `0`, `99/99` static pages)

### Final Verdict: **`PASS`**

*(Note: Implementation is verified locally and uncommitted; it has not yet been committed, pushed, or deployed to production. Phase B infrastructure readiness remains `NOT_VERIFIED` / `NOT APPROVED` pending live Vercel and Atlas verification.)*
