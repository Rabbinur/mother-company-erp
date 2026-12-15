# Remaining Production Blockers & Deployment Notes

**Final Verdict:** **`PHASE 2 COMPLETE`**

---

## 1. Known Browser & Device Limitations
1. **Background Sync API Variance:** iOS Safari and some Android WebViews do not support background sync when the browser is closed; the PWA mitigates this with `online` event listeners, `visibilitychange` (app resume) sync triggers, and a manual **Sync** button.
2. **Physical Android Device Check:** Responsive layouts (`360px+`, `44–52px` touch targets), `manifest.webmanifest`, `sw-delivery-man.js`, `Permissions-Policy` (`camera=(self), geolocation=(self)`), and IndexedDB sync engine are built and verified; on-device Android Chrome PWA installability and hardware camera/GPS permissions should be smoke-tested on a physical handset in staging.
3. **Proof Storage Size:** `DeliveryProof` stores validated base64 image payloads (`<= 5 MB`) in MongoDB behind authenticated APIs (`GET /api/v1/delivery-man/proofs/[id]`); for high-volume production photo retention, migrating blob storage to S3/R2 signed URLs can be done later without changing the PWA contract.
