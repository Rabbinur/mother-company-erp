# Live Staging E2E Report — Phase 2 Delivery Man PWA

**Database:** `mother-company-delar-staging`  
**Script:** [`e2e_delivery_pwa_2026_12_15.mjs`](file:///D:/own/Delear%20Project/mother-company-erp/artifacts/phase2-delivery-man-pwa/e2e_delivery_pwa_2026_12_15.mjs)  
**Output:** [`e2e_delivery_pwa_output.json`](file:///D:/own/Delear%20Project/mother-company-erp/artifacts/phase2-delivery-man-pwa/e2e_delivery_pwa_output.json)  
**Status:** **PASS**

---

| Scenario | Result |
|---|---|
| Manager bulk-creates trip (`DSP-202612-0011`, 3 stops) & loads vehicle | `201` / `200` |
| Driver B cross-driver trip & proof access | `403 Forbidden` |
| Admin calling driver-only `/trips` | `403 Forbidden` |
| Driver A views dashboard, trips, trip details (`hasCostLeak: false`) | `200 OK` |
| Driver A starts trip with GPS (`24.95, 90.35`) | `200 OK` |
| Driver A uploads signature & photo proofs (`201`) + fetches own proof (`200`) | `PASS` |
| Stop 1 full delivery (`5` units, `৳750` cash) | `200 OK` |
| Stop 2 partial delivery (`3` deliv, `1` ret, `1` dmg, `৳400` cash) | `200 OK` |
| Offline bootstrap (`200`) + sync push Stop 3 failed (`synced`) + replay (`synced`) | `PASS` |
| Driver completes trip (`totalStops: 3`, `totalCashCollected: 1150`) | `200 OK` |
| Suspended driver sync bootstrap | `403 Forbidden` |
| Inventory (`onHand: 31, reserved: 6, avail: 25, dmg: 1`) & Journals (`2`, `0` unbalanced) | `PASS` |
