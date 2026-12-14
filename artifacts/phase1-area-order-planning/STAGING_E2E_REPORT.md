# Live Staging E2E Report (`AREA_PLANNING_E2E_2026_12_15_001`)

**Database:** `mother-company-delar-staging`  
**Script:** [`e2e_area_planning_2026_12_15.mjs`](file:///D:/own/Delear%20Project/mother-company-erp/artifacts/phase1-area-order-planning/e2e_area_planning_2026_12_15.mjs)  
**Output:** [`e2e_area_planning_output.json`](file:///D:/own/Delear%20Project/mother-company-erp/artifacts/phase1-area-order-planning/e2e_area_planning_output.json)  
**Status:** **PASS (19/19 checks)**

---

| Step | Scenario | Result |
|---|---|---|
| 1 | Seed synthetic Phulpur (3), Tarakanda (1), Dealership B (1) orders + driver + vehicle | `PASS` |
| 2 | Order Pool & Area Summary (`GET /order-planning`, `/areas`) | `200`, `poolPhulpurFoundCount: 3` |
| 3 | Drivers & Vehicles lookup (`/drivers`, `/vehicles`) | `200`, `4` drivers, `1` vehicle |
| 4 | Driver bulk-create attempt | `403 Forbidden` |
| 5 | Cross-dealership order selection rejected | `400 Bad Request` |
| 6 | Mixed-area order selection rejected | `400 Bad Request` |
| 7 | Bulk trip creation for 3 Phulpur orders | `201 Created`, `bulkCreateOrderCount: 3` |
| 8 | Idempotency replay with same key | `200 OK`, `bulkReplaySameTripId: true` |
| 9 | Duplicate order assignment rejected | `400 Bad Request` |
| 10 | Inventory & Accounting non-mutation check | `onHand: 50, reserved: 20, inTransit: 0`, `0` journals |
| 11 | Cancel unstarted trip & verify order pool restoration | `200 OK`, `ordersUnboundCount: 3`, inventory unchanged |
