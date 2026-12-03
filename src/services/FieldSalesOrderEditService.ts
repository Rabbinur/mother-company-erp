import mongoose from "mongoose";
import { Order, type IOrder, type IOrderItem } from "@/models/Order";
import { Customer } from "@/models/Customer";
import { ProductVariant } from "@/models/ProductVariant";
import { InventoryService } from "./InventoryService";
import { AuditService } from "./AuditService";

export interface UpdateFieldSalesOrderItem {
  productId?: string;
  variantId?: string;
  sku?: string;
  quantity: number;
}

const EDITABLE_STATUSES = new Set(["draft", "pending", "confirmed"]);

export class FieldSalesOrderEditService {
  static async updateOrder(
    orderIdOrNumber: string,
    params: {
      items: UpdateFieldSalesOrderItem[];
      notes?: string;
      actorId?: string;
      reason?: string;
    }
  ): Promise<IOrder> {
    if (!Array.isArray(params.items) || params.items.length === 0) {
      throw new Error("At least one order item is required.");
    }

    let order: IOrder | null = null;
    if (mongoose.Types.ObjectId.isValid(orderIdOrNumber)) {
      order = await Order.findById(orderIdOrNumber);
    }
    if (!order) {
      order = await Order.findOne({
        $or: [
          { orderNumber: orderIdOrNumber },
          { externalOrderId: orderIdOrNumber },
        ],
      });
    }

    if (!order) {
      throw new Error("Order not found");
    }

    if (!EDITABLE_STATUSES.has(order.orderStatus)) {
      throw new Error(
        `Order in status '${order.orderStatus}' cannot be edited.`
      );
    }

    const customer = await Customer.findById(order.customerId);
    if (!customer || customer.status === "blocked") {
      throw new Error("Customer is inactive or blocked from order updates.");
    }

    let subtotal = 0;
    const nextItems: IOrderItem[] = [];
    const stockItems: Array<{
      productId: mongoose.Types.ObjectId;
      variantId: mongoose.Types.ObjectId;
      quantity: number;
    }> = [];

    for (const item of params.items) {
      const qty = Number(item.quantity);
      if (!Number.isFinite(qty) || qty <= 0) {
        throw new Error("Item quantity must be greater than zero.");
      }

      const variant = item.variantId && mongoose.Types.ObjectId.isValid(item.variantId)
        ? await ProductVariant.findById(item.variantId)
        : item.sku
        ? await ProductVariant.findOne({ sku: item.sku.trim() })
        : null;

      if (!variant || variant.status !== "active") {
        throw new Error(
          `Product variant not found or inactive (${item.sku || item.variantId || "unknown"})`
        );
      }

      const lineSubtotal = qty * variant.customerPrice;
      subtotal += lineSubtotal;

      nextItems.push({
        productId: variant.productId as mongoose.Types.ObjectId,
        variantId: variant._id as mongoose.Types.ObjectId,
        name: variant.variantName,
        sku: variant.sku,
        quantity: qty,
        customerPriceSnapshot: variant.customerPrice,
        retailPriceSnapshot: variant.retailPrice,
        discount: 0,
        subtotal: lineSubtotal,
      });

      stockItems.push({
        productId: variant.productId as mongoose.Types.ObjectId,
        variantId: variant._id as mongoose.Types.ObjectId,
        quantity: qty,
      });
    }

    const actId =
      params.actorId && mongoose.Types.ObjectId.isValid(params.actorId)
        ? new mongoose.Types.ObjectId(params.actorId)
        : undefined;

    const previousSnapshot = {
      orderNumber: order.orderNumber,
      grandTotal: order.grandTotal,
      itemsCount: order.items.length,
    };

    // Release previous reservation and reserve updated quantities atomically
    const oldReservationId = order.reservationId;
    if (oldReservationId) {
      await InventoryService.releaseReservation(
        oldReservationId,
        `Order ${order.orderNumber} edited: ${params.reason || "Field Sales update"}`,
        actId
      );
    }

    try {
      const newReservation = await InventoryService.reserveStock({
        warehouseId: order.warehouseId,
        items: stockItems,
        source: order.source,
        orderNumber: order.orderNumber,
        customerId: order.customerId,
        actorId: actId,
      });
      order.reservationId = newReservation._id as mongoose.Types.ObjectId;
    } catch (reserveErr) {
      // Attempt best-effort restoration of prior reservation if new reservation fails
      if (oldReservationId && order.items.length > 0) {
        await InventoryService.reserveStock({
          warehouseId: order.warehouseId,
          items: order.items.map((i) => ({
            productId: i.productId,
            variantId: i.variantId,
            quantity: i.quantity,
          })),
          source: order.source,
          orderNumber: order.orderNumber,
          customerId: order.customerId,
          actorId: actId,
        }).catch(() => {});
      }
      throw reserveErr;
    }

    order.items = nextItems;
    order.subtotal = subtotal;
    order.grandTotal = Math.max(0, subtotal - (order.discountTotal || 0) + (order.taxTotal || 0));
    if (params.notes !== undefined) {
      order.notes = params.notes;
    }
    await order.save();

    await AuditService.log({
      actorId: actId,
      action: "ORDER_UPDATED",
      entityType: "order",
      entityId: String(order._id),
      beforeSnapshot: previousSnapshot,
      afterSnapshot: {
        orderNumber: order.orderNumber,
        grandTotal: order.grandTotal,
        itemsCount: order.items.length,
        reason: params.reason || "Field Sales update",
      },
    });

    return order;
  }
}
