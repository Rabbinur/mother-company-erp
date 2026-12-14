import { test, describe } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import { Order } from "../src/models/Order.ts";
import { Dispatch } from "../src/models/Dispatch.ts";
import { Warehouse } from "../src/models/Warehouse.ts";
import { User } from "../src/models/User.ts";
import { Vehicle } from "../src/models/Vehicle.ts";
import { Counter } from "../src/models/Counter.ts";
import { InventoryBalance } from "../src/models/InventoryBalance.ts";
import { AuditLog } from "../src/models/AuditLog.ts";
import { OrderPlanningService } from "../src/services/OrderPlanningService.ts";
import { DispatchService } from "../src/services/DispatchService.ts";

describe("Phase 1 - Area-wise Order Planning & Bulk Trip Assignment", () => {
  test("assignOrderDeliveryArea updates order area and records AuditLog, blocking cross-dealership", async () => {
    const bId = new mongoose.Types.ObjectId();
    const d1 = new mongoose.Types.ObjectId();
    const d2 = new mongoose.Types.ObjectId();
    const oId = new mongoose.Types.ObjectId();
    const actId = new mongoose.Types.ObjectId();

    const origFindById = Order.findById;
    const origAuditCreate = AuditLog.create;
    let audits = [];

    const orderDoc = {
      _id: oId,
      orderNumber: "ORD-AREA-1",
      businessId: bId,
      dealershipId: d1,
      deliveryArea: undefined,
      save: async function () {
        return this;
      },
    };

    try {
      Order.findById = async () => orderDoc;
      AuditLog.create = async (doc) => {
        audits.push(doc);
        return doc;
      };

      await assert.rejects(
        () =>
          OrderPlanningService.assignOrderDeliveryArea({
            orderId: String(oId),
            deliveryArea: "Phulpur",
            actorId: String(actId),
            businessId: String(bId),
            scopedDealershipId: String(d2),
          }),
        /cross-dealership/i
      );

      await OrderPlanningService.assignOrderDeliveryArea({
        orderId: String(oId),
        deliveryArea: "Phulpur",
        actorId: String(actId),
        businessId: String(bId),
        scopedDealershipId: String(d1),
      });

      assert.equal(orderDoc.deliveryArea, "Phulpur");
      assert.equal(audits.length, 1);
      assert.equal(audits[0].action, "ORDER_DELIVERY_AREA_ASSIGNED");
    } finally {
      Order.findById = origFindById;
      AuditLog.create = origAuditCreate;
    }
  });

  test("bulkCreateTrip enforces same dealership, matching area, active driver/vehicle, inventory, idempotency, and atomic binding", async () => {
    const bId = new mongoose.Types.ObjectId();
    const d1 = new mongoose.Types.ObjectId();
    const d2 = new mongoose.Types.ObjectId();
    const wId = new mongoose.Types.ObjectId();
    const drvId = new mongoose.Types.ObjectId();
    const vehId = new mongoose.Types.ObjectId();
    const actId = new mongoose.Types.ObjectId();
    const pId = new mongoose.Types.ObjectId();
    const vId = new mongoose.Types.ObjectId();
    const o1 = new mongoose.Types.ObjectId();
    const o2 = new mongoose.Types.ObjectId();

    const origWithTx = DispatchService.withTx;
    const origDispatchFindOne = Dispatch.findOne;
    const origDispatchCreate = Dispatch.create;
    const origOrderFind = Order.find;
    const origOrderUpdateMany = Order.updateMany;
    const origWarehouseFindById = Warehouse.findById;
    const origUserFindById = User.findById;
    const origVehicleFindById = Vehicle.findById;
    const origBalFind = InventoryBalance.find;
    const origCounter = Counter.getNextSequence;
    const origAuditCreate = AuditLog.create;

    let ordersData = [];
    let createdDispatches = [];
    let driverDoc = { _id: drvId, name: "Driver 1", phone: "01700000000", businessId: bId, status: "active", isDeleted: false };
    let vehicleDoc = { _id: vehId, registrationNumber: "DHK-1122", businessId: bId, status: "active" };
    let balanceQty = 50;
    let activeDriverConflict = null;

    const chainLean = (val) => ({
      populate: () => chainLean(val),
      select: () => chainLean(val),
      session: () => chainLean(val),
      lean: async () => val,
      then: (res, rej) => Promise.resolve(val).then(res, rej),
    });

    try {
      DispatchService.withTx = async (_s, fn) => fn(undefined);
      Counter.getNextSequence = async () => 101;
      Warehouse.findById = () => chainLean({ _id: wId, name: "Central" });
      User.findById = () => chainLean(driverDoc);
      Vehicle.findById = () => chainLean(vehicleDoc);
      InventoryBalance.find = () => chainLean([{ variantId: vId, onHandQuantity: balanceQty }]);
      AuditLog.create = async (d) => d;

      Dispatch.findOne = (q) => {
        if (q?.idempotencyKey) {
          const found = createdDispatches.find((d) => d.idempotencyKey === q.idempotencyKey) || null;
          return chainLean(found);
        }
        if (q?.deliverymanId) return chainLean(activeDriverConflict);
        return chainLean(null);
      };

      Dispatch.create = async (docs) => {
        const list = Array.isArray(docs) ? docs : [docs];
        const created = list.map((d) => ({ _id: new mongoose.Types.ObjectId(), ...d }));
        createdDispatches.push(...created);
        return created;
      };

      Order.find = () => chainLean(ordersData);
      Order.updateMany = async (filter) => ({
        modifiedCount: filter._id.$in.length,
      });

      const makeOrder = (id, num, dealershipId, area, qty = 5) => ({
        _id: id,
        orderNumber: num,
        businessId: bId,
        dealershipId,
        warehouseId: wId,
        orderStatus: "CONFIRMED",
        deliveryArea: area,
        customerId: { _id: new mongoose.Types.ObjectId(), name: "Shop", shopName: "Shop", address: "Bazar Rd", area, status: "active" },
        items: [{ productId: pId, variantId: vId, name: "Item", sku: "SKU-1", quantity: qty, customerPriceSnapshot: 100 }],
      });

      // 1. Cross-dealership rejection
      ordersData = [makeOrder(o1, "O-1", d1, "Phulpur"), makeOrder(o2, "O-2", d2, "Phulpur")];
      await assert.rejects(
        () =>
          OrderPlanningService.bulkCreateTrip({
            businessId: bId,
            dealershipId: d1,
            deliveryArea: "Phulpur",
            plannedDeliveryDate: new Date(),
            deliverymanId: drvId,
            vehicleId: vehId,
            orderIds: [o1, o2],
            actorId: actId,
          }),
        /cross-dealership/i
      );

      // 2. Mixed-area rejection
      ordersData = [makeOrder(o1, "O-1", d1, "Phulpur"), makeOrder(o2, "O-2", d1, "Tarakanda")];
      await assert.rejects(
        () =>
          OrderPlanningService.bulkCreateTrip({
            businessId: bId,
            dealershipId: d1,
            deliveryArea: "Phulpur",
            plannedDeliveryDate: new Date(),
            deliverymanId: drvId,
            vehicleId: vehId,
            orderIds: [o1, o2],
            actorId: actId,
          }),
        /mixed-area/i
      );

      // 3. Valid bulk creation + idempotent replay
      ordersData = [makeOrder(o1, "O-1", d1, "Phulpur"), makeOrder(o2, "O-2", d1, "Phulpur")];
      const res1 = await OrderPlanningService.bulkCreateTrip({
        businessId: bId,
        dealershipId: d1,
        deliveryArea: "Phulpur",
        plannedDeliveryDate: new Date(),
        deliverymanId: drvId,
        vehicleId: vehId,
        orderIds: [o1, o2],
        idempotencyKey: "bulk_k1",
        actorId: actId,
      });
      assert.equal(res1.idempotentReplay, false);
      assert.equal(res1.dispatch.orders.length, 2);
      assert.equal(res1.dispatch.deliveryArea, "Phulpur");

      const resReplay = await OrderPlanningService.bulkCreateTrip({
        businessId: bId,
        dealershipId: d1,
        deliveryArea: "Phulpur",
        plannedDeliveryDate: new Date(),
        deliverymanId: drvId,
        vehicleId: vehId,
        orderIds: [o1, o2],
        idempotencyKey: "bulk_k1",
        actorId: actId,
      });
      assert.equal(resReplay.idempotentReplay, true);
      assert.equal(createdDispatches.length, 1);

      // 4. Driver conflict rejection
      activeDriverConflict = { dispatchNumber: "DSP-ACTIVE" };
      await assert.rejects(
        () =>
          OrderPlanningService.bulkCreateTrip({
            businessId: bId,
            dealershipId: d1,
            deliveryArea: "Phulpur",
            plannedDeliveryDate: new Date(),
            deliverymanId: drvId,
            vehicleId: vehId,
            orderIds: [o1, o2],
            idempotencyKey: "bulk_k2",
            actorId: actId,
          }),
        /already assigned to active trip/i
      );
      activeDriverConflict = null;

      // 5. Insufficient ERP stock rejection
      balanceQty = 4;
      await assert.rejects(
        () =>
          OrderPlanningService.bulkCreateTrip({
            businessId: bId,
            dealershipId: d1,
            deliveryArea: "Phulpur",
            plannedDeliveryDate: new Date(),
            deliverymanId: drvId,
            vehicleId: vehId,
            orderIds: [o1, o2],
            idempotencyKey: "bulk_k3",
            actorId: actId,
          }),
        /insufficient erp warehouse inventory/i
      );
    } finally {
      DispatchService.withTx = origWithTx;
      Dispatch.findOne = origDispatchFindOne;
      Dispatch.create = origDispatchCreate;
      Order.find = origOrderFind;
      Order.updateMany = origOrderUpdateMany;
      Warehouse.findById = origWarehouseFindById;
      User.findById = origUserFindById;
      Vehicle.findById = origVehicleFindById;
      InventoryBalance.find = origBalFind;
      Counter.getNextSequence = origCounter;
      AuditLog.create = origAuditCreate;
    }
  });

  test("reassignUnstartedDispatch blocks reassignment after LOADED", async () => {
    const dispId = new mongoose.Types.ObjectId();
    const actId = new mongoose.Types.ObjectId();
    const origFindById = Dispatch.findById;
    try {
      Dispatch.findById = async () => ({
        _id: dispId,
        status: "LOADED",
      });
      await assert.rejects(
        () =>
          DispatchService.reassignUnstartedDispatch({
            dispatchId: dispId,
            actorId: actId,
            deliveryArea: "Phulpur",
          }),
        /only unstarted trips/i
      );
    } finally {
      Dispatch.findById = origFindById;
    }
  });
});
