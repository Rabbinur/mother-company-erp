import { test, describe } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import { Dispatch } from "../src/models/Dispatch.ts";
import { Order } from "../src/models/Order.ts";
import { InventoryBalance } from "../src/models/InventoryBalance.ts";
import { StockMovement } from "../src/models/StockMovement.ts";
import { AuditLog } from "../src/models/AuditLog.ts";
import { DispatchService } from "../src/services/DispatchService.ts";
import { AccountingService } from "../src/services/AccountingService.ts";
import { ProductService } from "../src/services/ProductService.ts";
import { Product } from "../src/models/Product.ts";

describe("Final Delivery Management Audit - COGS & Variance Approval", () => {
  test("recordDeliveries blocks COGS posting when OrderItem costPrice is missing (no 0.7 fallback)", async () => {
    const bId = new mongoose.Types.ObjectId();
    const dId = new mongoose.Types.ObjectId();
    const wId = new mongoose.Types.ObjectId();
    const orderId = new mongoose.Types.ObjectId();
    const varId = new mongoose.Types.ObjectId();
    const prodId = new mongoose.Types.ObjectId();
    const dispId = new mongoose.Types.ObjectId();

    const origDispatchFindById = Dispatch.findById;
    const origOrderFindById = Order.findById;
    const origBalFindOne = InventoryBalance.findOne;
    const origStkCreate = StockMovement.create;
    const origRecordSales = AccountingService.recordSalesFulfillment;

    let accountingCalled = false;

    try {
      const dispatchDoc = {
        _id: dispId,
        dispatchNumber: "DSP-TEST-NOCOST",
        businessId: bId,
        warehouseId: wId,
        dealershipIds: [dId],
        status: "IN_TRANSIT",
        orders: [
          {
            orderId,
            orderNumber: "ORD-NOCOST-01",
            customerId: new mongoose.Types.ObjectId(),
            customerName: "Test Customer",
            dealershipId: dId,
            status: "pending",
            cashCollected: 0,
          },
        ],
        items: [
          {
            orderId,
            productId: prodId,
            variantId: varId,
            productName: "No Cost Product",
            sku: "SKU-NOCOST",
            dealershipId: dId,
            orderQuantity: 5,
            loadedQuantity: 5,
            deliveredQuantity: 0,
            returnedQuantity: 0,
            damagedQuantity: 0,
            undeliveredQuantity: 0,
            unitPrice: 100,
          },
        ],
        save: async () => dispatchDoc,
      };

      const orderDoc = {
        _id: orderId,
        orderNumber: "ORD-NOCOST-01",
        businessId: bId,
        dealershipId: dId,
        subtotal: 500,
        discountTotal: 0,
        taxTotal: 0,
        items: [
          {
            productId: prodId,
            variantId: varId,
            name: "No Cost Product",
            sku: "SKU-NOCOST",
            quantity: 5,
            customerPriceSnapshot: 100,
            retailPriceSnapshot: 120,
            discount: 0,
            subtotal: 500,
            // costPrice intentionally missing!
          },
        ],
        save: async () => orderDoc,
      };

      Dispatch.findById = () => ({ session: async () => dispatchDoc });
      Order.findById = () => ({ session: async () => orderDoc });
      InventoryBalance.findOne = () => ({
        session: async () => ({
          onHandQuantity: 20,
          reservedQuantity: 5,
          availableQuantity: 15,
          stockInTransit: 5,
          damagedQuantity: 0,
          save: async () => {},
        }),
      });
      StockMovement.create = async () => [{}];
      AccountingService.recordSalesFulfillment = async () => {
        accountingCalled = true;
        return {};
      };

      await assert.rejects(
        () =>
          DispatchService.recordDeliveries({
            dispatchId: dispId,
            stops: [
              {
                orderId,
                status: "delivered",
                deliveredItems: [{ variantId: varId, deliveredQuantity: 5 }],
              },
            ],
          }),
        /missing valid costPrice/i
      );
      assert.equal(accountingCalled, false);
    } finally {
      Dispatch.findById = origDispatchFindById;
      Order.findById = origOrderFindById;
      InventoryBalance.findOne = origBalFindOne;
      StockMovement.create = origStkCreate;
      AccountingService.recordSalesFulfillment = origRecordSales;
    }
  });

  test("recordDeliveries uses saved OrderItem costPrice for partial delivery COGS", async () => {
    const bId = new mongoose.Types.ObjectId();
    const dId = new mongoose.Types.ObjectId();
    const wId = new mongoose.Types.ObjectId();
    const orderId = new mongoose.Types.ObjectId();
    const varId = new mongoose.Types.ObjectId();
    const prodId = new mongoose.Types.ObjectId();
    const dispId = new mongoose.Types.ObjectId();

    const origDispatchFindById = Dispatch.findById;
    const origOrderFindById = Order.findById;
    const origBalFindOne = InventoryBalance.findOne;
    const origStkCreate = StockMovement.create;
    const origRecordSales = AccountingService.recordSalesFulfillment;

    let recordedCogs = 0;
    let recordedRevenue = 0;

    try {
      const dispatchDoc = {
        _id: dispId,
        dispatchNumber: "DSP-TEST-COGS",
        businessId: bId,
        warehouseId: wId,
        dealershipIds: [dId],
        status: "IN_TRANSIT",
        orders: [
          {
            orderId,
            orderNumber: "ORD-COGS-01",
            customerId: new mongoose.Types.ObjectId(),
            customerName: "Test Customer",
            dealershipId: dId,
            status: "pending",
            cashCollected: 0,
          },
        ],
        items: [
          {
            orderId,
            productId: prodId,
            variantId: varId,
            productName: "Manual Cost Product",
            sku: "SKU-MANUAL",
            dealershipId: dId,
            orderQuantity: 10,
            loadedQuantity: 10,
            deliveredQuantity: 0,
            returnedQuantity: 0,
            damagedQuantity: 0,
            undeliveredQuantity: 0,
            unitPrice: 200,
          },
        ],
        save: async () => dispatchDoc,
      };

      const orderDoc = {
        _id: orderId,
        orderNumber: "ORD-COGS-01",
        businessId: bId,
        dealershipId: dId,
        subtotal: 2000,
        discountTotal: 0,
        taxTotal: 0,
        items: [
          {
            productId: prodId,
            variantId: varId,
            name: "Manual Cost Product",
            sku: "SKU-MANUAL",
            quantity: 10,
            customerPriceSnapshot: 200,
            retailPriceSnapshot: 240,
            costPrice: 123.5, // manual costPrice (NOT 200 * 0.7 = 140)
            discount: 0,
            subtotal: 2000,
          },
        ],
        save: async () => orderDoc,
      };

      Dispatch.findById = () => ({ session: async () => dispatchDoc });
      Order.findById = () => ({ session: async () => orderDoc });
      InventoryBalance.findOne = () => ({
        session: async () => ({
          onHandQuantity: 20,
          reservedQuantity: 10,
          availableQuantity: 10,
          stockInTransit: 10,
          damagedQuantity: 0,
          save: async () => {},
        }),
      });
      StockMovement.create = async () => [{}];
      AccountingService.recordSalesFulfillment = async (params) => {
        recordedRevenue = params.invoicedAmount;
        recordedCogs = params.batchCostTotal;
        return {};
      };

      await DispatchService.recordDeliveries({
        dispatchId: dispId,
        stops: [
          {
            orderId,
            status: "partially_delivered",
            deliveredItems: [{ variantId: varId, deliveredQuantity: 4 }],
          },
        ],
      });

      assert.equal(recordedRevenue, 800);
      assert.equal(recordedCogs, 494); // 4 * 123.5
    } finally {
      Dispatch.findById = origDispatchFindById;
      Order.findById = origOrderFindById;
      InventoryBalance.findOne = origBalFindOne;
      StockMovement.create = origStkCreate;
      AccountingService.recordSalesFulfillment = origRecordSales;
    }
  });

  test("closeAndReconcileDispatch sets pending_approval on variance unless explicitly approved, and blocks driver self-approval", async () => {
    const dispId = new mongoose.Types.ObjectId();
    const driverId = new mongoose.Types.ObjectId();
    const managerId = new mongoose.Types.ObjectId();

    const origDispatchFindById = Dispatch.findById;
    const origAuditCreate = AuditLog.create;

    try {
      const makeDispatchDoc = () => ({
        _id: dispId,
        dispatchNumber: "DSP-VAR-01",
        status: "DELIVERED",
        deliverymanId: driverId,
        items: [
          {
            loadedQuantity: 10,
            deliveredQuantity: 10,
            returnedQuantity: 0,
            damagedQuantity: 0,
            undeliveredQuantity: 0,
          },
        ],
        orders: [{ cashCollected: 1000 }],
        completedAt: undefined,
        reconciliation: undefined,
        save: async function () {
          return this;
        },
      });

      AuditLog.create = async () => ({});

      // 1. Without approveVariance -> pending_approval
      let doc = makeDispatchDoc();
      Dispatch.findById = () => ({ session: async () => doc });
      await DispatchService.closeAndReconcileDispatch({
        dispatchId: dispId,
        cashDeposited: 900,
        notes: "Shortage of 100 BDT",
        actorId: managerId,
      });
      assert.equal(doc.reconciliation.varianceApprovalStatus, "pending_approval");
      assert.equal(doc.reconciliation.varianceApprovedBy, undefined);

      // 2. Driver cannot approve their own variance
      await assert.rejects(
        () =>
          DispatchService.approveDispatchVariance({
            dispatchId: dispId,
            actorId: driverId,
            reason: "Self approval attempt",
          }),
        /cannot approve their own/i
      );

      // 3. Manager approves pending variance -> approved + immutable
      await DispatchService.approveDispatchVariance({
        dispatchId: dispId,
        actorId: managerId,
        reason: "Verified shortage deduction from driver",
      });
      assert.equal(doc.reconciliation.varianceApprovalStatus, "approved");
      assert.equal(String(doc.reconciliation.varianceApprovedBy), String(managerId));
      assert.ok(doc.reconciliation.varianceApprovedAt instanceof Date);

      // 4. Cannot overwrite already approved variance
      await assert.rejects(
        () =>
          DispatchService.approveDispatchVariance({
            dispatchId: dispId,
            actorId: managerId,
            reason: "Overwrite attempt",
          }),
        /already approved/i
      );
    } finally {
      Dispatch.findById = origDispatchFindById;
      AuditLog.create = origAuditCreate;
    }
  });

  test("ProductService.updateProduct rejects negative manual costPrice", async () => {
    const origFindById = Product.findById;
    try {
      const pId = new mongoose.Types.ObjectId();
      Product.findById = async () => ({ _id: pId, sku: "SKU-1", save: async () => {} });
      await assert.rejects(
        () => ProductService.updateProduct(pId, { costPrice: -50 }),
        /non-negative/i
      );
    } finally {
      Product.findById = origFindById;
    }
  });
});
