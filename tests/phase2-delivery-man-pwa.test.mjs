import { test, describe } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import { Dispatch } from "../src/models/Dispatch.ts";
import { Order } from "../src/models/Order.ts";
import { DeliveryProof } from "../src/models/DeliveryProof.ts";
import { DeliverySyncOperation } from "../src/models/DeliverySyncOperation.ts";
import { AuditLog } from "../src/models/AuditLog.ts";
import { DeliveryManService } from "../src/services/DeliveryManService.ts";
import { DispatchService } from "../src/services/DispatchService.ts";
import { proxy } from "../src/proxy.ts";
import {
  IndexedDbStorageError,
  enqueuePendingAction,
  listPendingActions,
  DELIVERY_PWA_STORAGE_ERROR_EVENT,
} from "../src/lib/pwa/delivery-indexeddb.ts";
import {
  synchronizePendingActions,
  isSyncInFlight,
} from "../src/lib/pwa/delivery-sync-engine.ts";
import { GET as getProofRoute } from "../src/app/api/v1/delivery-man/proofs/[id]/route.ts";
import { signToken } from "../src/lib/auth/jwt.ts";

describe("Phase 2 - Delivery Man Mobile PWA Backend, Proof & Offline Sync", () => {
  const bId = new mongoose.Types.ObjectId();
  const dId = new mongoose.Types.ObjectId();
  const drv1 = new mongoose.Types.ObjectId();
  const drv2 = new mongoose.Types.ObjectId();
  const dispId = new mongoose.Types.ObjectId();
  const ordId = new mongoose.Types.ObjectId();
  const varId = new mongoose.Types.ObjectId();
  const prodId = new mongoose.Types.ObjectId();

  const driver1User = {
    userId: String(drv1),
    businessId: String(bId),
    dealershipId: String(dId),
    role: "delivery_staff",
    email: "drv1@test.local",
    name: "Driver One",
  };
  const driver2User = {
    ...driver1User,
    userId: String(drv2),
    email: "drv2@test.local",
  };

  const chainLean = (val) => ({
    populate: () => chainLean(val),
    select: () => chainLean(val),
    lean: async () => val,
  });

  test("getDriverTripDetails blocks unassigned driver and strips costPrice/margins", async () => {
    const origDispFindById = Dispatch.findById;
    const origOrdFind = Order.find;
    const origProofFind = DeliveryProof.find;

    try {
      Dispatch.findById = () =>
        chainLean({
          _id: dispId,
          dispatchNumber: "DSP-PWA-1",
          businessId: bId,
          deliverymanId: drv1,
          dealershipIds: [{ _id: dId, name: "Fresh", deliveryProofPolicy: {} }],
          status: "IN_TRANSIT",
          tripDate: new Date(),
          orders: [
            {
              orderId: ordId,
              orderNumber: "ORD-1",
              dealershipId: dId,
              customerId: new mongoose.Types.ObjectId(),
              customerName: "Rahim Store",
              status: "pending",
              cashCollected: 0,
            },
          ],
          items: [
            {
              orderId: ordId,
              productId: prodId,
              variantId: varId,
              name: "Oil 1L",
              sku: "OIL-1L",
              orderQuantity: 10,
              loadedQuantity: 10,
              deliveredQuantity: 0,
              returnedQuantity: 0,
              damagedQuantity: 0,
              unitPrice: 200,
              costPrice: 120,
            },
          ],
        });
      Order.find = () => chainLean([{ _id: ordId, grandTotal: 2000, paidAmount: 0, paymentStatus: "unpaid" }]);
      DeliveryProof.find = () => chainLean([]);

      await assert.rejects(
        () => DeliveryManService.getDriverTripDetails(driver2User, String(dispId)),
        /not assigned to this delivery trip/i
      );

      const details = await DeliveryManService.getDriverTripDetails(driver1User, String(dispId));
      assert.equal(details.dispatchNumber, "DSP-PWA-1");
      assert.equal("costPrice" in details.stops[0].items[0], false);
      assert.equal("purchasePrice" in details.stops[0].items[0], false);
    } finally {
      Dispatch.findById = origDispFindById;
      Order.find = origOrdFind;
      DeliveryProof.find = origProofFind;
    }
  });

  test("submitStopProof validates MIME/coords and enforces clientOperationId idempotency", async () => {
    const origDispFindById = Dispatch.findById;
    const origProofFindOne = DeliveryProof.findOne;
    const origProofCreate = DeliveryProof.create;
    const origAuditCreate = AuditLog.create;
    let created = [];

    try {
      Dispatch.findById = () =>
        chainLean({
          _id: dispId,
          businessId: bId,
          deliverymanId: drv1,
          dealershipIds: [dId],
          orders: [{ orderId: ordId, dealershipId: dId }],
        });
      DeliveryProof.findOne = (q) =>
        chainLean(created.find((p) => p.clientOperationId === q.clientOperationId) || null);
      DeliveryProof.create = async (doc) => {
        const saved = { _id: new mongoose.Types.ObjectId(), ...doc };
        created.push(saved);
        return saved;
      };
      AuditLog.create = async () => ({});

      await assert.rejects(
        () =>
          DeliveryManService.submitStopProof(driver1User, String(dispId), String(ordId), {
            proofType: "photo",
            dataUrl: "data:image/gif;base64,R0lGODlh",
          }),
        /JPEG, PNG, or WebP/i
      );

      const res1 = await DeliveryManService.submitStopProof(driver1User, String(dispId), String(ordId), {
        proofType: "gps",
        gps: { latitude: 24.75, longitude: 90.4, accuracyMeters: 12 },
        clientOperationId: "op_gps_1",
      });
      assert.equal(res1.idempotentReplay, false);

      const res2 = await DeliveryManService.submitStopProof(driver1User, String(dispId), String(ordId), {
        proofType: "gps",
        gps: { latitude: 24.75, longitude: 90.4, accuracyMeters: 12 },
        clientOperationId: "op_gps_1",
      });
      assert.equal(res2.idempotentReplay, true);
      assert.equal(created.length, 1);
    } finally {
      Dispatch.findById = origDispFindById;
      DeliveryProof.findOne = origProofFindOne;
      DeliveryProof.create = origProofCreate;
      AuditLog.create = origAuditCreate;
    }
  });

  test("executeDriverStopDelivery enforces proof policy, quantity limits, partial/fail reasons, and over-collection", async () => {
    const origDispFindById = Dispatch.findById;
    const origOrdFindById = Order.findById;
    const origProofFind = DeliveryProof.find;
    const origRecordDeliveries = DispatchService.recordDeliveries;
    let proofTypes = [];

    try {
      Dispatch.findById = () =>
        chainLean({
          _id: dispId,
          businessId: bId,
          deliverymanId: drv1,
          dealershipIds: [{ _id: dId, deliveryProofPolicy: { requireSignature: true } }],
          orders: [{ orderId: ordId, orderNumber: "ORD-1", dealershipId: dId, status: "pending" }],
          items: [
            {
              orderId: ordId,
              variantId: varId,
              sku: "OIL-1L",
              orderQuantity: 5,
              loadedQuantity: 5,
              deliveredQuantity: 0,
              returnedQuantity: 0,
              damagedQuantity: 0,
            },
          ],
        });
      Order.findById = () => chainLean({ _id: ordId, grandTotal: 500, paidAmount: 200 });
      DeliveryProof.find = () => chainLean(proofTypes.map((t) => ({ proofType: t })));
      DispatchService.recordDeliveries = async () => ({ status: "DELIVERED" });

      // Over-collection rejected
      await assert.rejects(
        () =>
          DeliveryManService.executeDriverStopDelivery(driver1User, String(dispId), String(ordId), {
            status: "delivered",
            cashCollected: 350, // remaining is 300
          }),
        /exceeds remaining payable/i
      );

      // Missing signature proof rejected
      await assert.rejects(
        () =>
          DeliveryManService.executeDriverStopDelivery(driver1User, String(dispId), String(ordId), {
            status: "delivered",
            cashCollected: 300,
            deliveredItems: [{ variantId: String(varId), deliveredQuantity: 5 }],
          }),
        /signature proof is required/i
      );

      // Exceeding authorized quantity rejected
      proofTypes = ["signature"];
      await assert.rejects(
        () =>
          DeliveryManService.executeDriverStopDelivery(driver1User, String(dispId), String(ordId), {
            status: "delivered",
            cashCollected: 300,
            deliveredItems: [{ variantId: String(varId), deliveredQuantity: 6 }],
          }),
        /exceeds remaining authorized quantity/i
      );

      // Partial without reason rejected
      await assert.rejects(
        () =>
          DeliveryManService.executeDriverStopDelivery(driver1User, String(dispId), String(ordId), {
            status: "partially_delivered",
            deliveredItems: [{ variantId: String(varId), deliveredQuantity: 3 }],
          }),
        /short delivery reason is required/i
      );

      // Valid delivery succeeds
      const ok = await DeliveryManService.executeDriverStopDelivery(driver1User, String(dispId), String(ordId), {
        status: "delivered",
        cashCollected: 300,
        deliveredItems: [{ variantId: String(varId), deliveredQuantity: 5 }],
      });
      assert.equal(ok.status, "DELIVERED");
    } finally {
      Dispatch.findById = origDispFindById;
      Order.findById = origOrdFindById;
      DeliveryProof.find = origProofFind;
      DispatchService.recordDeliveries = origRecordDeliveries;
    }
  });

  test("pushSyncOperations detects reassigned/cancelled conflicts and deduplicates clientOperationId", async () => {
    const origSyncFindOne = DeliverySyncOperation.findOne;
    const origSyncCreate = DeliverySyncOperation.create;
    const origDispFindById = Dispatch.findById;

    let syncDocs = [];
    let dispatchStatus = "IN_TRANSIT";
    let assignedDriver = drv2; // reassigned while offline!

    try {
      DeliverySyncOperation.findOne = (q) =>
        chainLean(syncDocs.find((d) => d.clientOperationId === q.clientOperationId) || null);
      DeliverySyncOperation.create = async (doc) => {
        syncDocs.push(doc);
        return doc;
      };
      Dispatch.findById = () =>
        chainLean({
          _id: dispId,
          businessId: bId,
          deliverymanId: assignedDriver,
          status: dispatchStatus,
          orders: [{ orderId: ordId, orderNumber: "ORD-1", status: "pending" }],
        });

      const res1 = await DeliveryManService.pushSyncOperations(driver1User, [
        {
          clientOperationId: "sync_op_1",
          idempotencyKey: "sync_op_1",
          operationType: "stop_deliver",
          dispatchId: String(dispId),
          orderId: String(ordId),
          clientCreatedAt: new Date().toISOString(),
          payload: { status: "delivered" },
        },
      ]);
      assert.equal(res1[0].status, "conflict");
      assert.match(res1[0].conflictReason, /reassigned/i);

      // Idempotent replay returns cached conflict without re-processing
      const res2 = await DeliveryManService.pushSyncOperations(driver1User, [
        {
          clientOperationId: "sync_op_1",
          idempotencyKey: "sync_op_1",
          operationType: "stop_deliver",
          dispatchId: String(dispId),
          orderId: String(ordId),
          clientCreatedAt: new Date().toISOString(),
          payload: { status: "delivered" },
        },
      ]);
      assert.equal(res2[0].status, "conflict");
      assert.equal(syncDocs.length, 1);
    } finally {
      DeliverySyncOperation.findOne = origSyncFindOne;
      DeliverySyncOperation.create = origSyncCreate;
      Dispatch.findById = origDispFindById;
    }
  });

  test("proxy.ts allows /delivery-man/login and redirects unauthenticated /delivery-man/home to /delivery-man/login", () => {
    const makeReq = (pathname) => ({
      url: `http://localhost:3000${pathname}`,
      nextUrl: { pathname },
      cookies: { get: () => undefined },
    });
    const loginRes = proxy(makeReq("/delivery-man/login"));
    assert.equal(loginRes.status, 200);

    const homeRes = proxy(makeReq("/delivery-man/home"));
    assert.equal(homeRes.status, 307);
    assert.ok(homeRes.headers.get("location")?.endsWith("/delivery-man/login"));
  });

  test("Proof dealership isolation enforces dealership_admin, driver, Mother admin, and missing context rules", async () => {
    const otherDlr = new mongoose.Types.ObjectId();
    const proofId = new mongoose.Types.ObjectId();
    const origFindById = DeliveryProof.findById;

    try {
      DeliveryProof.findById = () => ({
        select: () => ({
          lean: async () => ({
            _id: proofId,
            businessId: bId,
            dealershipId: dId,
            driverId: drv1,
            proofType: "photo",
            dataUrl: "data:image/png;base64,AAA=",
          }),
        }),
      });

      // 1. Same dealership manager: authorized
      const sameDlrMgr = {
        userId: String(new mongoose.Types.ObjectId()),
        businessId: String(bId),
        dealershipId: String(dId),
        role: "dealership_admin",
        email: "mgr@test.local",
        name: "Same Dlr Mgr",
      };
      const okProof = await DeliveryManService.getAuthorizedProof(
        sameDlrMgr,
        String(proofId),
        String(dId)
      );
      assert.equal(String(okProof._id), String(proofId));

      // 2. Different dealership manager: rejected
      const otherDlrMgr = { ...sameDlrMgr, dealershipId: String(otherDlr) };
      await assert.rejects(
        () => DeliveryManService.getAuthorizedProof(otherDlrMgr, String(proofId), String(otherDlr)),
        /Cross-dealership proof access denied/i
      );

      // 3. Driver accessing another driver's proof (same dealership): rejected
      const otherDriverSameDlr = { ...driver1User, userId: String(drv2) };
      await assert.rejects(
        () => DeliveryManService.getAuthorizedProof(otherDriverSameDlr, String(proofId), String(dId)),
        /cannot view another driver's delivery proof/i
      );

      // 4. Driver accessing another dealership's proof: rejected
      await assert.rejects(
        () => DeliveryManService.getAuthorizedProof(driver1User, String(proofId), String(otherDlr)),
        /Cross-dealership proof access denied/i
      );

      // 5. Mother Company admin: authorized across dealerships in same business
      const motherAdmin = {
        userId: String(new mongoose.Types.ObjectId()),
        businessId: String(bId),
        role: "admin",
        email: "admin@test.local",
        name: "Mother Admin",
      };
      const adminProof = await DeliveryManService.getAuthorizedProof(motherAdmin, String(proofId));
      assert.equal(String(adminProof._id), String(proofId));

      // 6. Missing dealership context for dealership_admin: rejected
      const noDlrMgr = { ...sameDlrMgr, dealershipId: undefined };
      await assert.rejects(
        () => DeliveryManService.getAuthorizedProof(noDlrMgr, String(proofId)),
        /missing dealership context/i
      );

      // 7. Route returns 403 for cross-dealership dealership_admin (never trusts client query param)
      const { User } = await import("../src/models/User.ts");
      const { DealershipMembership } = await import("../src/models/DealershipMembership.ts");
      const origReady = Object.getOwnPropertyDescriptor(mongoose.connection, "readyState");
      const origUserFindById = User.findById;
      const origMemFind = DealershipMembership.find;
      Object.defineProperty(mongoose.connection, "readyState", { value: 1, configurable: true });
      User.findById = () => ({
        select: () => ({
          lean: async () => ({
            _id: new mongoose.Types.ObjectId(otherDlrMgr.userId),
            status: "active",
            isDeleted: false,
            dealershipId: otherDlr,
            role: "dealership_admin",
            tokenVersion: 1,
          }),
        }),
      });
      DealershipMembership.find = () => ({
        select: () => ({
          lean: async () => [{ dealershipId: otherDlr, status: "active" }],
        }),
      });

      try {
        const token = signToken({ ...otherDlrMgr, tokenVersion: 1 });
        const req = {
          url: `http://localhost:3000/api/v1/delivery-man/proofs/${proofId}?dealershipId=${dId}`,
          headers: new Headers({ authorization: `Bearer ${token}` }),
          cookies: { get: () => undefined },
        };
        const routeRes = await getProofRoute(req, { params: Promise.resolve({ id: String(proofId) }) });
        assert.equal(routeRes.status, 403);
      } finally {
        if (origReady) Object.defineProperty(mongoose.connection, "readyState", origReady);
        User.findById = origUserFindById;
        DealershipMembership.find = origMemFind;
      }
    } finally {
      DeliveryProof.findById = origFindById;
    }
  });

  test("Sync engine module-level mutex deduplicates concurrent syncs, releases on failure, and IndexedDB preserves pending actions on QuotaExceededError", async () => {
    const stores = {
      cached_trips: new Map(),
      cached_stops: new Map(),
      pending_actions: new Map(),
      sync_metadata: new Map(),
    };
    let simulateQuotaExceeded = false;

    const makeReq = (fn) => {
      const req = { result: undefined, error: null, onsuccess: null, onerror: null };
      queueMicrotask(() => {
        try {
          req.result = fn();
          req.onsuccess?.();
        } catch (err) {
          req.error = err;
          req.onerror?.();
        }
      });
      return req;
    };

    const fakeIndexedDB = {
      open: () => {
        const req = {
          result: {
            objectStoreNames: { contains: () => true },
            transaction: () => {
              const tx = { error: null, oncomplete: null, onerror: null, onabort: null };
              const makeTxReq = (fn) => {
                const r = { result: undefined, error: null, onsuccess: null, onerror: null };
                queueMicrotask(() => {
                  try {
                    r.result = fn();
                    r.onsuccess?.();
                    if (!tx.error) tx.oncomplete?.();
                  } catch (err) {
                    r.error = err;
                    tx.error = err;
                    r.onerror?.();
                    tx.onerror?.();
                  }
                });
                return r;
              };
              tx.objectStore = (name) => {
                const map = stores[name];
                return {
                  clear: () => makeTxReq(() => map.clear()),
                  getAll: () => makeTxReq(() => Array.from(map.values())),
                  get: (k) => makeTxReq(() => map.get(k)),
                  put: (val) => {
                    const putReq = { result: undefined, error: null, onsuccess: null, onerror: null };
                    queueMicrotask(() => {
                      if (simulateQuotaExceeded && name === "pending_actions") {
                        const qErr = Object.assign(new Error("Quota exceeded"), {
                          name: "QuotaExceededError",
                        });
                        putReq.error = qErr;
                        tx.error = qErr;
                        putReq.onerror?.();
                        tx.onerror?.();
                        return;
                      }
                      const key = val.clientOperationId || val._id || val.key;
                      map.set(key, structuredClone(val));
                      putReq.result = key;
                      putReq.onsuccess?.();
                      tx.oncomplete?.();
                    });
                    return putReq;
                  },
                };
              };
              return tx;
            },
          },
          onupgradeneeded: null,
          onsuccess: null,
          onerror: null,
        };
        queueMicrotask(() => req.onsuccess?.());
        return req;
      },
    };

    const origIdb = globalThis.indexedDB;
    const origFetch = globalThis.fetch;
    const origNav = globalThis.navigator;
    const origWindow = globalThis.window;
    const dispatchedEvents = [];

    try {
      globalThis.indexedDB = fakeIndexedDB;
      Object.defineProperty(globalThis, "navigator", {
        value: { onLine: true },
        configurable: true,
      });
      globalThis.window = {
        dispatchEvent: (ev) => {
          dispatchedEvents.push(ev);
          return true;
        },
      };

      // Queue one pending operation
      await enqueuePendingAction({
        clientOperationId: "op_mutex_1",
        idempotencyKey: "op_mutex_1",
        operationType: "stop_deliver",
        dispatchId: String(dispId),
        orderId: String(ordId),
        payloadVersion: 1,
        clientCreatedAt: new Date().toISOString(),
        status: "Pending",
        payload: { status: "delivered" },
      });

      // 1. Failure during sync releases mutex & leaves op Failed (never Synced)
      let pushCalls = 0;
      globalThis.fetch = async (url) => {
        if (String(url).includes("/sync/push")) {
          pushCalls += 1;
          throw new Error("Simulated network outage");
        }
        return { ok: true, status: 200, json: async () => ({ success: true, data: null }) };
      };

      const failRes = await synchronizePendingActions();
      assert.equal(failRes.failed, 1);
      assert.equal(failRes.synced, 0);
      assert.equal(isSyncInFlight(), false);
      let queued = await listPendingActions();
      assert.equal(queued[0].status, "Failed");

      // 2. Concurrent calls (e.g., online event + manual Sync) share one in-flight cycle
      pushCalls = 0;
      globalThis.fetch = async (url) => {
        if (String(url).includes("/sync/push")) {
          pushCalls += 1;
          await new Promise((r) => setTimeout(r, 25));
          return {
            ok: true,
            status: 200,
            json: async () => ({
              success: true,
              data: { results: [{ clientOperationId: "op_mutex_1", status: "synced" }] },
            }),
          };
        }
        return { ok: true, status: 200, json: async () => ({ success: true, data: null }) };
      };

      const [r1, r2] = await Promise.all([
        synchronizePendingActions(),
        synchronizePendingActions(),
      ]);
      assert.equal(pushCalls, 1);
      assert.equal(r1.synced, 1);
      assert.equal(r2.synced, 1);
      assert.equal(isSyncInFlight(), false);

      // 3. QuotaExceededError surfaces structured error and preserves existing pending ops
      simulateQuotaExceeded = true;
      let caughtErr = null;
      try {
        await enqueuePendingAction({
          clientOperationId: "op_quota_fail",
          idempotencyKey: "op_quota_fail",
          operationType: "stop_proof",
          dispatchId: String(dispId),
          orderId: String(ordId),
          payloadVersion: 1,
          clientCreatedAt: new Date().toISOString(),
          status: "Pending",
          payload: { dataUrl: "data:image/png;base64,BBB=" },
        });
      } catch (err) {
        caughtErr = err;
      }
      assert.ok(caughtErr instanceof IndexedDbStorageError);
      assert.equal(caughtErr.code, "QUOTA_EXCEEDED");
      assert.match(caughtErr.userMessage, /preserved.*will NOT be deleted/i);
      assert.ok(
        dispatchedEvents.some((e) => e.type === DELIVERY_PWA_STORAGE_ERROR_EVENT)
      );
      const afterQuota = await listPendingActions();
      assert.equal(afterQuota.length, 1);
      assert.equal(afterQuota[0].clientOperationId, "op_mutex_1");
    } finally {
      globalThis.indexedDB = origIdb;
      globalThis.fetch = origFetch;
      if (origNav !== undefined) {
        Object.defineProperty(globalThis, "navigator", { value: origNav, configurable: true });
      }
      globalThis.window = origWindow;
    }
  });
});
