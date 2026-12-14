import { test, describe } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import { Order } from "../src/models/Order.ts";
import { Customer } from "../src/models/Customer.ts";
import { ProductVariant } from "../src/models/ProductVariant.ts";
import { Counter } from "../src/models/Counter.ts";
import { InventoryService } from "../src/services/InventoryService.ts";
import { PricingService } from "../src/services/PricingService.ts";
import { AuditService } from "../src/services/AuditService.ts";
import { OrderService } from "../src/services/OrderService.ts";
import { validateEnvironmentIsolation } from "../src/lib/config/env-isolation.ts";

describe("Final Remediation Sprint - AC-01, FSMS-01, ENV-01", () => {
  test("AC-01: updateHistoricalOrderItemCostPrice validates, enforces dealership & snapshot immutability, and is idempotent", async () => {
    const bId = new mongoose.Types.ObjectId();
    const dId1 = new mongoose.Types.ObjectId();
    const dId2 = new mongoose.Types.ObjectId();
    const orderId = new mongoose.Types.ObjectId();
    const prodId = new mongoose.Types.ObjectId();
    const varId = new mongoose.Types.ObjectId();
    const actorId = new mongoose.Types.ObjectId();

    const origOrderFindById = Order.findById;
    const origAuditLog = AuditService.log;

    let auditEvents = [];
    const orderDoc = {
      _id: orderId,
      orderNumber: "ORD-HIST-001",
      businessId: bId,
      dealershipId: dId1,
      items: [
        {
          productId: prodId,
          variantId: varId,
          name: "Legacy Item",
          sku: "LEG-001",
          quantity: 5,
          customerPriceSnapshot: 200,
          retailPriceSnapshot: 240,
          subtotal: 1000,
          // costPrice missing
        },
      ],
      costPriceHistory: [],
      save: async function () {
        return this;
      },
    };

    try {
      Order.findById = async () => orderDoc;
      AuditService.log = async (entry) => {
        auditEvents.push(entry);
      };

      // Reject negative & zero
      await assert.rejects(
        () =>
          OrderService.updateHistoricalOrderItemCostPrice({
            orderId,
            orderItemId: String(varId),
            newCostPrice: -25,
            reason: "Invalid negative",
            actorId,
          }),
        /positive finite number/i
      );

      // Reject cross-dealership
      await assert.rejects(
        () =>
          OrderService.updateHistoricalOrderItemCostPrice({
            orderId,
            orderItemId: String(varId),
            newCostPrice: 140,
            reason: "Cross dealership attempt",
            actorId,
            scopedDealershipId: dId2,
          }),
        /cross-dealership/i
      );

      // Valid manual costPrice update
      const res1 = await OrderService.updateHistoricalOrderItemCostPrice({
        orderId,
        orderItemId: String(varId),
        newCostPrice: 135,
        reason: "Verified supplier invoice #882",
        actorId,
        scopedDealershipId: dId1,
        idempotencyKey: "idemp_hist_1",
      });
      assert.equal(res1.idempotentReplay, false);
      assert.equal(orderDoc.items[0].costPrice, 135);
      assert.equal(orderDoc.costPriceHistory.length, 1);
      assert.equal(auditEvents.length, 1);

      // Idempotent replay with same key
      const resReplay = await OrderService.updateHistoricalOrderItemCostPrice({
        orderId,
        orderItemId: String(varId),
        newCostPrice: 135,
        reason: "Verified supplier invoice #882",
        actorId,
        scopedDealershipId: dId1,
        idempotencyKey: "idemp_hist_1",
      });
      assert.equal(resReplay.idempotentReplay, true);
      assert.equal(orderDoc.costPriceHistory.length, 1);

      // Reject silent overwrite of existing snapshot
      await assert.rejects(
        () =>
          OrderService.updateHistoricalOrderItemCostPrice({
            orderId,
            orderItemId: String(varId),
            newCostPrice: 150,
            reason: "Overwrite attempt",
            actorId,
            scopedDealershipId: dId1,
          }),
        /already has an immutable costPrice snapshot/i
      );
    } finally {
      Order.findById = origOrderFindById;
      AuditService.log = origAuditLog;
    }
  });

  test("FSMS-01: OrderService.createOrder applies dealership customerPrice override over catalog variant base price", async () => {
    const bId = new mongoose.Types.ObjectId();
    const dId = new mongoose.Types.ObjectId();
    const cId = new mongoose.Types.ObjectId();
    const wId = new mongoose.Types.ObjectId();
    const pId = new mongoose.Types.ObjectId();
    const vId = new mongoose.Types.ObjectId();

    const origCustomerFindById = Customer.findById;
    const origVariantFindOne = ProductVariant.findOne;
    const origResolvePrice = PricingService.resolveActivePrice;
    const origCheckAvail = InventoryService.checkAvailability;
    const origCounter = Counter.getNextSequence;
    const origStartSession = mongoose.startSession;
    const origOrderCreate = Order.create;
    const origAuditLog = AuditService.log;

    let createdPayload = null;

    try {
      mongoose.startSession = async () => ({
        withTransaction: async (fn) => fn(),
        startTransaction: () => {},
        commitTransaction: async () => {},
        abortTransaction: async () => {},
        endSession: async () => {},
      });
      Counter.getNextSequence = async () => 1;
      Customer.findById = async () => ({ _id: cId, status: "active", creditLimit: 0 });
      ProductVariant.findOne = async () => ({
        _id: vId,
        productId: pId,
        variantName: "1L Bottle",
        sku: "OIL-1L",
        purchasePrice: 110,
        customerPrice: 200, // catalog base price
        retailPrice: 240,
      });
      PricingService.resolveActivePrice = async () => ({
        purchasePrice: 115,
        customerPrice: 175, // dealership override price
        retailPrice: 225,
        currency: "BDT",
        priceSource: "dealership_override",
      });
      InventoryService.checkAvailability = async () => true;
      Order.create = async (docs) => {
        const list = Array.isArray(docs) ? docs : [docs];
        createdPayload = list[0];
        const created = list.map((d) => ({
          _id: new mongoose.Types.ObjectId(),
          ...d,
          save: async function () {
            return this;
          },
        }));
        return Array.isArray(docs) ? created : created[0];
      };
      AuditService.log = async () => {};

      await OrderService.createOrder({
        businessId: bId,
        dealershipId: dId,
        customerId: cId,
        warehouseId: wId,
        source: "field_sales",
        items: [{ productId: pId, variantId: vId, quantity: 4 }],
      });

      assert.equal(createdPayload.items[0].customerPriceSnapshot, 175);
      assert.equal(createdPayload.items[0].unitPrice, 175);
      assert.equal(createdPayload.items[0].costPrice, 115);
      assert.equal(createdPayload.items[0].priceSource, "dealership_override");
      assert.equal(createdPayload.items[0].subtotal, 700);
      assert.equal(createdPayload.grandTotal, 700);
    } finally {
      Customer.findById = origCustomerFindById;
      ProductVariant.findOne = origVariantFindOne;
      PricingService.resolveActivePrice = origResolvePrice;
      InventoryService.checkAvailability = origCheckAvail;
      Counter.getNextSequence = origCounter;
      mongoose.startSession = origStartSession;
      Order.create = origOrderCreate;
      AuditService.log = origAuditLog;
    }
  });

  test("ENV-01: validateEnvironmentIsolation blocks cross-environment DB connections and placeholder secrets", () => {
    const prevAppEnv = process.env.APP_ENV;
    const prevJwt = process.env.JWT_SECRET;
    try {
      assert.throws(() => validateEnvironmentIsolation(""), /required/i);

      process.env.APP_ENV = "production";
      process.env.JWT_SECRET = "a_very_strong_random_production_secret_32bytes_ok";
      assert.throws(
        () => validateEnvironmentIsolation("mongodb+srv://u:p@cluster/mother-company-delar-staging?retryWrites=true"),
        /non-production database/i
      );

      process.env.JWT_SECRET = "super_secure_placeholder";
      assert.throws(
        () => validateEnvironmentIsolation("mongodb+srv://u:p@cluster/mother-company-delar?retryWrites=true"),
        /JWT_SECRET/i
      );

      process.env.APP_ENV = "staging";
      assert.throws(
        () => validateEnvironmentIsolation("mongodb+srv://u:p@cluster/mother-company-delar?retryWrites=true"),
        /staging runtime cannot connect to production database/i
      );

      // Valid staging URI passes
      validateEnvironmentIsolation("mongodb+srv://u:p@cluster/mother-company-delar-staging?retryWrites=true");
    } finally {
      if (prevAppEnv === undefined) delete process.env.APP_ENV;
      else process.env.APP_ENV = prevAppEnv;
      if (prevJwt === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = prevJwt;
    }
  });
});
