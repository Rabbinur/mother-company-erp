import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { InventoryAnalyticsAggregator } from "../src/services/dashboard/InventoryAnalyticsAggregator.ts";
import { InventoryBalance } from "../src/models/InventoryBalance.ts";
import { StockBatch } from "../src/models/StockBatch.ts";
import { Product } from "../src/models/Product.ts";

test("InventoryAnalyticsAggregator safely filters null, literal 'null', empty, missing, and malformed productIds", async () => {
  const validProdId = new mongoose.Types.ObjectId();
  const businessId = new mongoose.Types.ObjectId();
  const dealershipId = new mongoose.Types.ObjectId();

  const origInvFind = InventoryBalance.find;
  const origBatchFind = StockBatch.find;
  const origProdFind = Product.find;

  let capturedProdQueryIds = null;

  try {
    InventoryBalance.find = () => ({
      populate: () => ({
        populate: () => ({
          lean: async () => [
            { dealershipId, productId: validProdId, variantId: new mongoose.Types.ObjectId(), onHandQuantity: 20, availableQuantity: 5, reservedQuantity: 0, damagedQuantity: 0 },
            { dealershipId, productId: "null", onHandQuantity: 5, availableQuantity: 2, reservedQuantity: 0, damagedQuantity: 0 },
            { dealershipId, productId: "", onHandQuantity: 5, availableQuantity: 2, reservedQuantity: 0, damagedQuantity: 0 },
            { dealershipId, productId: null, onHandQuantity: 5, availableQuantity: 2, reservedQuantity: 0, damagedQuantity: 0 },
            { dealershipId, onHandQuantity: 5, availableQuantity: 2, reservedQuantity: 0, damagedQuantity: 0 },
            { dealershipId, productId: "malformed-id-123", onHandQuantity: 5, availableQuantity: 2, reservedQuantity: 0, damagedQuantity: 0 },
          ],
        }),
      }),
    });

    StockBatch.find = () => ({
      populate: () => ({
        populate: () => ({
          lean: async () => [],
        }),
        lean: async () => [],
      }),
      lean: async () => [],
    });

    Product.find = (query) => {
      capturedProdQueryIds = query?._id?.$in || [];
      return {
        lean: async () => [{ _id: validProdId, name: "Valid Product", minStock: 10, sku: "VALID-SKU" }],
      };
    };

    const result = await InventoryAnalyticsAggregator.aggregateInventory({
      businessId,
      dealerships: [{ _id: dealershipId, name: "Test Dealer" }],
      dealershipMap: new Map([[String(dealershipId), { name: "Test Dealer", code: "TD" }]]),
      productSalesMap: new Map(),
    });

    assert.deepEqual(capturedProdQueryIds, [String(validProdId)]);
    assert.equal(result.inventory.totalStockUnits, 45);
    assert.equal(result.inventory.lowStockAlerts.length, 6);
  } finally {
    InventoryBalance.find = origInvFind;
    StockBatch.find = origBatchFind;
    Product.find = origProdFind;
  }
});
