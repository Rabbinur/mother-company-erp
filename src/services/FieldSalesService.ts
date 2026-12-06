import mongoose from "mongoose";
import { Product } from "@/models/Product";
import { ProductVariant } from "@/models/ProductVariant";
import { InventoryBalance } from "@/models/InventoryBalance";
import { Warehouse } from "@/models/Warehouse";
import { Order, type IOrder } from "@/models/Order";
import { Customer } from "@/models/Customer";
import { CustomerDealershipAccount } from "@/models/CustomerDealershipAccount";
import { DealershipProduct } from "@/models/DealershipProduct";
import { OrderService } from "./OrderService";

export interface FieldSalesProductItem {
  id: string;
  variantId: string;
  name: string;
  sku: string;
  category?: string;
  image?: string;
  customerPrice: number; // default sales price to retailers
  retailPrice: number; // suggested resale price
  availableStock: number;
  reservedStock: number;
  warehouseId?: string;
  warehouseCode?: string;
  status: string;
  updatedAt?: string;
}

export class FieldSalesService {
  /**
   * Catalog for Field Sales reps.
   * STRICT SECURITY RULE: Never expose Purchase Price through this endpoint!
   */
  static async getCatalog(filters?: {
    category?: string;
    search?: string;
    sku?: string;
    dealershipId?: string;
  }): Promise<FieldSalesProductItem[]> {
    // Find Central Warehouse
    let centralWarehouse = await Warehouse.findOne({ isCentral: true });
    if (!centralWarehouse) {
      centralWarehouse = await Warehouse.findOne({ status: "active" });
    }

    const wId = centralWarehouse?._id;

    const variantFilter: Record<string, unknown> = { status: "active" };
    if (filters?.sku) {
      variantFilter.sku = filters.sku.trim();
    }
    if (filters?.dealershipId && mongoose.Types.ObjectId.isValid(filters.dealershipId)) {
      const assignedIds = await DealershipProduct.distinct("productId", {
        dealershipId: new mongoose.Types.ObjectId(filters.dealershipId),
        isAvailable: true,
        status: "active",
      });
      if (assignedIds.length > 0) {
        variantFilter.productId = { $in: assignedIds };
      }
    }

    const variants = await ProductVariant.find(variantFilter)
      .populate({ path: "productId", model: Product })
      .lean();

    const searchLower = filters?.search?.trim().toLowerCase();
    const catalog: FieldSalesProductItem[] = [];

    for (const v of variants) {
      const prod = v.productId as unknown as {
        _id: mongoose.Types.ObjectId;
        name: string;
        categoryId?: mongoose.Types.ObjectId;
        images?: string[];
        status: string;
        updatedAt?: Date;
      } | null;
      if (!prod || prod.status !== "active") continue;

      const catStr = prod.categoryId ? String(prod.categoryId) : undefined;
      if (filters?.category && catStr !== filters.category) continue;

      const fullName = `${prod.name} - ${v.variantName}`;
      if (
        searchLower &&
        !fullName.toLowerCase().includes(searchLower) &&
        !v.sku.toLowerCase().includes(searchLower)
      ) {
        continue;
      }

      let availableStock = 0;
      let reservedStock = 0;
      if (wId) {
        const bal = await InventoryBalance.findOne({
          warehouseId: wId,
          productId: prod._id,
          variantId: v._id,
        }).lean();
        if (bal) {
          reservedStock = bal.reservedQuantity;
          availableStock = Math.max(0, bal.onHandQuantity - bal.reservedQuantity);
        }
      }

      catalog.push({
        id: String(prod._id),
        variantId: String(v._id),
        name: fullName,
        sku: v.sku,
        category: catStr,
        image: v.image || (Array.isArray(prod.images) ? prod.images[0] : undefined),
        customerPrice: v.customerPrice,
        retailPrice: v.retailPrice,
        availableStock,
        reservedStock,
        warehouseId: wId ? String(wId) : undefined,
        warehouseCode: centralWarehouse?.code,
        status: v.status,
        updatedAt: prod.updatedAt ? new Date(prod.updatedAt).toISOString() : undefined,
      });
    }

    return catalog;
  }

  /**
   * Field Sales Atomic Order Reservation
   * Authenticates, checks idempotency, retrieves authoritative prices, reserves stock atomically,
   * and creates the Mother Company Order.
   */
  static async reserveOrder(params: {
    customerId: string;
    dealershipId?: string;
    externalOrderId: string;
    idempotencyKey: string;
    items: Array<{
      productId?: string;
      variantId?: string;
      sku?: string;
      quantity: number;
    }>;
    notes?: string;
  }): Promise<{
    orderId: string;
    orderNumber: string;
    reservationId: string;
    grandTotal: number;
    itemsCount: number;
    status: string;
  }> {
    if (!params.idempotencyKey) {
      throw new Error("Missing required 'idempotencyKey'");
    }

    // Check existing order with this idempotency key
    const existing = await Order.findOne({ idempotencyKey: params.idempotencyKey });
    if (existing) {
      return {
        orderId: String(existing._id),
        orderNumber: existing.orderNumber,
        reservationId: String(existing.reservationId || ""),
        grandTotal: existing.grandTotal,
        itemsCount: existing.items.length,
        status: existing.orderStatus,
      };
    }

    // Identify Central Warehouse
    let warehouse = await Warehouse.findOne({ isCentral: true });
    if (!warehouse) {
      warehouse = await Warehouse.findOne({ status: "active" });
    }
    if (!warehouse) {
      throw new Error("Central warehouse not configured in Mother Company");
    }

    // Resolve SKU -> productId & variantId when FSMS submits by SKU
    const resolvedItems: Array<{
      productId: string;
      variantId: string;
      quantity: number;
    }> = [];
    for (const item of params.items) {
      if (item.productId && item.variantId) {
        resolvedItems.push({
          productId: item.productId,
          variantId: item.variantId,
          quantity: item.quantity,
        });
      } else if (item.sku) {
        const variant = await ProductVariant.findOne({
          sku: item.sku.trim(),
          status: "active",
        }).lean();
        if (!variant) {
          throw new Error(`Product variant not found for SKU '${item.sku}'`);
        }
        resolvedItems.push({
          productId: String(variant.productId),
          variantId: String(variant._id),
          quantity: item.quantity,
        });
      } else {
        throw new Error("Each order item must include either (productId and variantId) or sku.");
      }
    }

    // Enforce dealership product ownership when dealershipId is specified and dealership has assigned products
    if (params.dealershipId && mongoose.Types.ObjectId.isValid(params.dealershipId)) {
      const dObjId = new mongoose.Types.ObjectId(params.dealershipId);
      const assignedCount = await DealershipProduct.countDocuments({
        dealershipId: dObjId,
        isAvailable: true,
        status: "active",
      });
      if (assignedCount > 0) {
        const assignedSet = new Set(
          (
            await DealershipProduct.distinct("productId", {
              dealershipId: dObjId,
              isAvailable: true,
              status: "active",
            })
          ).map(String)
        );
        for (const ri of resolvedItems) {
          if (!assignedSet.has(String(ri.productId))) {
            throw new Error(
              `Cross-dealership product rejected: product '${ri.productId}' is not assigned to dealership '${params.dealershipId}'`
            );
          }
        }
      }
    }

    // Reuse the exact same underlying OrderService & InventoryService!
    const order = await OrderService.createOrder({
      businessId: (warehouse as unknown as { businessId?: mongoose.Types.ObjectId }).businessId,
      customerId: params.customerId,
      ...(params.dealershipId && mongoose.Types.ObjectId.isValid(params.dealershipId)
        ? { dealershipId: new mongoose.Types.ObjectId(params.dealershipId) }
        : {}),
      warehouseId: warehouse._id as mongoose.Types.ObjectId,
      source: "field_sales",
      externalOrderId: params.externalOrderId,
      idempotencyKey: params.idempotencyKey,
      items: resolvedItems,
      notes: params.notes,
      autoConfirmAndReserve: true, // atomically reserves stock!
    });

    return {
      orderId: String(order._id),
      orderNumber: order.orderNumber,
      reservationId: String(order.reservationId || ""),
      grandTotal: order.grandTotal,
      itemsCount: order.items.length,
      status: order.orderStatus,
    };
  }

  /**
   * Cancel Field Sales Order & safely release reservations
   */
  static async cancelOrder(
    orderIdOrNumber: string,
    reason?: string
  ): Promise<IOrder> {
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

    return OrderService.cancelOrder(
      order._id as mongoose.Types.ObjectId,
      reason || "Cancelled by Field Sales System"
    );
  }

  /**
   * Sync Field Sales customer/shopkeeper into Mother ERP with deduplication
   */
  static async syncCustomer(params: {
    name: string;
    shopName: string;
    phone: string;
    dealershipId: string | mongoose.Types.ObjectId;
    businessId: string | mongoose.Types.ObjectId;
    address?: string;
    creditLimit?: number;
    salesmanId?: string | mongoose.Types.ObjectId;
  }): Promise<{ customerId: string; customerCode: string; isNew: boolean }> {
    const cleanedPhone = params.phone.replace(/[^0-9]/g, "");

    // 1. Deduplication by phone or exact shop name
    let customer = await Customer.findOne({
      $or: [{ phone: cleanedPhone }, { phone: params.phone }],
    });

    let isNew = false;
    if (!customer) {
      const code = `CUST-FS-${Math.floor(Math.random() * 90000 + 10000)}`;
      customer = await Customer.create({
        customerCode: code,
        name: params.name,
        shopName: params.shopName,
        phone: cleanedPhone || params.phone,
        address: params.address,
        creditLimit: params.creditLimit || 0,
        status: "active",
      });
      isNew = true;
    }

    // 2. Ensure dealership subledger exists
    const dId = new mongoose.Types.ObjectId(String(params.dealershipId));
    const bId = new mongoose.Types.ObjectId(String(params.businessId));
    const sId = params.salesmanId ? new mongoose.Types.ObjectId(String(params.salesmanId)) : undefined;

    await CustomerDealershipAccount.findOneAndUpdate(
      { customerId: customer._id, dealershipId: dId },
      {
        $setOnInsert: {
          businessId: bId,
          creditLimit: params.creditLimit || customer.creditLimit || 0,
          currentBalance: 0,
          totalInvoiced: 0,
          totalCollected: 0,
          totalReturned: 0,
          status: "active",
        },
        $set: {
          assignedSalesmanId: sId,
          isDeleted: false,
        },
      },
      { upsert: true, new: true }
    );

    return {
      customerId: String(customer._id),
      customerCode: customer.customerCode,
      isNew,
    };
  }

  /**
   * Update an existing Mother ERP Customer from FSMS with duplicate phone protection
   */
  static async updateCustomer(
    customerId: string,
    params: {
      name?: string;
      shopName?: string;
      phone?: string;
      address?: string;
      creditLimit?: number;
      dealershipId?: string;
    }
  ): Promise<{
    customerId: string;
    customerCode: string;
    name: string;
    shopName: string;
    phone: string;
    address?: string;
  }> {
    if (!mongoose.Types.ObjectId.isValid(customerId)) {
      throw new Error("Invalid customer ID");
    }
    const customer = await Customer.findById(customerId);
    if (!customer) {
      throw new Error("Customer not found");
    }

    if (params.phone !== undefined) {
      const cleanedPhone = params.phone.replace(/[^0-9]/g, "");
      const conflict = await Customer.findOne({
        _id: { $ne: customer._id },
        $or: [{ phone: cleanedPhone }, { phone: params.phone }],
      });
      if (conflict) {
        throw new Error("Another customer already uses this phone number");
      }
      customer.phone = cleanedPhone || params.phone;
    }

    if (params.name !== undefined) customer.name = params.name.trim();
    if (params.shopName !== undefined) customer.shopName = params.shopName.trim();
    if (params.address !== undefined) customer.address = params.address.trim();
    if (params.creditLimit !== undefined && Number.isFinite(Number(params.creditLimit))) {
      customer.creditLimit = Math.max(0, Number(params.creditLimit));
    }

    await customer.save();

    if (params.dealershipId && mongoose.Types.ObjectId.isValid(params.dealershipId) && params.creditLimit !== undefined) {
      await CustomerDealershipAccount.updateOne(
        { customerId: customer._id, dealershipId: new mongoose.Types.ObjectId(params.dealershipId) },
        { $set: { creditLimit: Math.max(0, Number(params.creditLimit)) } }
      );
    }

    return {
      customerId: String(customer._id),
      customerCode: customer.customerCode,
      name: customer.name,
      shopName: customer.shopName,
      phone: customer.phone,
      address: customer.address,
    };
  }
}
