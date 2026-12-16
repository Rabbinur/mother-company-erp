# PRODUCTION INFRASTRUCTURE VERIFICATION REPORT (PHASE B)

**Audit Type:** Read-Only Verification (No production settings or clusters modified)  
**Vercel CLI Status:** Not installed / not authenticated (`NOT VERIFIED`)  
**MongoDB Atlas CLI Status:** Not installed / not authenticated (`NOT VERIFIED`)

---

## 1. Vercel Production Environment (`FIND-01`) — `NOT VERIFIED`

Because authenticated Vercel CLI/dashboard access is unavailable in this environment, live Vercel Production variables are **`NOT VERIFIED`**. Local `.env` files were inspected (secret values redacted) and confirmed to be **development/staging-only**:

| Application | Variable | Local `.env` Observation | Production Requirement |
|---|---|---|---|
| Mother ERP | `JWT_SECRET` | Present (`len=17` — fails `env-isolation.ts` >= 32 check in prod) | Must be >= 32 random chars in Vercel Prod |
| Mother ERP | `FIELD_SALES_API_KEY` / `SECRET` | Placeholder detected | Must be strong unique production keys |
| Mother ERP | `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` | Must be `https://` production domain |
| Mother ERP | `MONGODB_URL` | `mongodb+srv` (`db=mother-company-delar`) | Confirm dedicated production Atlas URI |
| FSMS | `ERP_PROVIDER` | `mock` | Must be `mother_erp` in Vercel Prod |
| FSMS | `MOTHER_ERP_URL` | `http://localhost:3001` | Must be `https://` Mother ERP prod URL |
| FSMS | `JWT_SECRET` / `SESSION_SECRET` | Placeholder detected | Must be strong unique >= 32 char secrets |
| FSMS | `ERP_ENCRYPTION_KEY` | Missing in `.env` (present in `.env.example`) | Must be set in Vercel Prod |
| FSMS | `ALLOW_LOCAL_STAGING_ERP_HTTP` | Unset | Must remain unset/`false` in Vercel Prod |

---

## 2. MongoDB Atlas Production Readiness (`FIND-03`) — `NOT VERIFIED`

Live Atlas cluster inspection is unavailable here (`NOT VERIFIED`).

### Minimum Suitable Atlas Configuration
- **Replica Set & ACID Transactions:** `DispatchService` and `DeliveryManService` require MongoDB multi-document ACID transactions (`session`). While Atlas M0 supports basic transactions, **Atlas M10+ (Dedicated Replica Set)** is recommended for production due to `maxPoolSize: 10` per serverless function, 512 MB M0 storage ceiling (especially with base64 `DeliveryProof` images), and automated backup/PITR support.

### Manual Atlas Dashboard Checklist Before Deployment
- [ ] Confirm separate production cluster/databases (`mother-company-delar`, `field-sales`) isolated from `*-staging`.
- [ ] Confirm cluster tier is **M10+** replica set with **Automated Backups + Point-in-Time Recovery (PITR)** enabled.
- [ ] Confirm **TLS** enforced and **Network Access / IP Allowlist** configured for Vercel egress / VPC peering.
- [ ] Confirm least-privilege database user (`readWrite` on target DBs only, not `atlasAdmin`).
- [ ] Confirm indexes exist on `RateLimit`, `DeliverySyncOperation`, `DeliveryProof`, `Dispatch`, `Order`, `JournalEntry`.
