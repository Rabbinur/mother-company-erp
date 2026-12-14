import mongoose from "mongoose";
import { Order } from "@/models/Order";
import { Customer } from "@/models/Customer";
import { Dispatch, type IDispatch, type IDispatchOrderItem, type IDispatchOrderStop } from "@/models/Dispatch";
import { Warehouse } from "@/models/Warehouse";
import { Vehicle } from "@/models/Vehicle";
import { User } from "@/models/User";
import { DealershipMembership } from "@/models/DealershipMembership";
import { InventoryBalance } from "@/models/InventoryBalance";
import { AuditLog } from "@/models/AuditLog";
import { DispatchService } from "./DispatchService";

const ACTIVE_TRIP_STATUSES = ["PENDING_DISPATCH", "READY_FOR_DISPATCH", "LOADED", "IN_TRANSIT"] as const;

export interface OrderPoolFilterParams {
  businessId: string | mongoose.Types.ObjectId;
  dealershipId?: string;
  deliveryArea?: string;
  dateFrom?: string;
  dateTo?: string;
  customerId?: string;
  orderStatus?: string;
  paymentStatus?: string;
  source?: string;
  stockAvailable?: "all" | "in_stock" | "insufficient";
  planningStatus?: "eligible" | "assigned" | "all";
  search?: string;
  page?: number;
  limit?: number;
}

export interface BulkCreateTripInput {
  businessId: string | mongoose.Types.ObjectId;
  dealershipId: string | mongoose.Types.ObjectId;
  deliveryArea: string;
  plannedDeliveryDate: Date;
  deliverymanId: string | mongoose.Types.ObjectId;
  vehicleId: string | mongoose.Types.ObjectId;
  orderIds: Array<string | mongoose.Types.ObjectId>;
  notes?: string;
  idempotencyKey?: string;
  actorId: string | mongoose.Types.ObjectId;
  scopedDealershipId?: string;
}

export class OrderPlanningService {
  /**
   * Paginated Order Pool with area-wise grouping and batched stock checks (no N+1).
   */
  static async getOrderPool(params: OrderPoolFilterParams) {
    const bId = new mongoose.Types.ObjectId(String(params.businessId));
    const match: Record<string, any> = { businessId: bId };

    if (params.dealershipId && mongoose.Types.ObjectId.isValid(params.dealershipId)) {
      match.dealershipId = new mongoose.Types.ObjectId(params.dealershipId);
    }
    if (params.customerId && mongoose.Types.ObjectId.isValid(params.customerId)) {
      match.customerId = new mongoose.Types.ObjectId(params.customerId);
    }
    if (params.paymentStatus) {
      match.paymentStatus = params.paymentStatus;
    }
    if (params.source) {
      match.source = params.source;
    }
    if (params.dateFrom || params.dateTo) {
      match.orderDate = {};
      if (params.dateFrom) match.orderDate.$gte = new Date(params.dateFrom);
      if (params.dateTo) {
        const end = new Date(params.dateTo);
        end.setHours(23, 59, 59, 999);
        match.orderDate.$lte = end;
      }
    }

    const planningStatus = params.planningStatus || "eligible";
    if (planningStatus === "eligible") {
      match.orderStatus = { $in: ["CONFIRMED", "confirmed"] };
      match.$or = [{ dispatchId: { $exists: false } }, { dispatchId: null }];
    } else if (planningStatus === "assigned") {
      match.dispatchId = { $exists: true, $ne: null };
      if (params.orderStatus) match.orderStatus = params.orderStatus;
    } else if (params.orderStatus) {
      match.orderStatus = params.orderStatus;
    }

    const page = Math.max(1, Number(params.page || 1));
    const limit = Math.min(100, Math.max(1, Number(params.limit || 25)));
    const skip = (page - 1) * limit;

    const pipeline: any[] = [
      { $match: match },
      {
        $lookup: {
          from: "customers",
          localField: "customerId",
          foreignField: "_id",
          as: "customerDoc",
        },
      },
      { $unwind: { path: "$customerDoc", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "dealerships",
          localField: "dealershipId",
          foreignField: "_id",
          as: "dealershipDoc",
        },
      },
      { $unwind: { path: "$dealershipDoc", preserveNullAndEmptyArrays: true } },
      {
        $addFields: {
          resolvedArea: {
            $trim: {
              input: {
                $ifNull: [
                  "$deliveryArea",
                  { $ifNull: ["$customerDoc.area", ""] },
                ],
              },
            },
          },
        },
      },
    ];

    if (params.deliveryArea) {
      if (params.deliveryArea === "__UNASSIGNED__") {
        pipeline.push({ $match: { resolvedArea: "" } });
      } else {
        pipeline.push({
          $match: {
            resolvedArea: { $regex: new RegExp(`^${params.deliveryArea.trim()}$`, "i") },
          },
        });
      }
    }

    if (params.search && params.search.trim()) {
      const rx = new RegExp(params.search.trim(), "i");
      pipeline.push({
        $match: {
          $or: [
            { orderNumber: rx },
            { externalOrderId: rx },
            { "customerDoc.shopName": rx },
            { "customerDoc.name": rx },
            { "customerDoc.phone": rx },
            { resolvedArea: rx },
          ],
        },
      });
    }

    const countPipeline = [...pipeline, { $count: "total" }];
    const dataPipeline = [
      ...pipeline,
      { $sort: { orderDate: -1, createdAt: -1 } },
      { $skip: skip },
      { $limit: limit },
    ];

    const [countRes, rawOrders] = await Promise.all([
      Order.aggregate(countPipeline),
      Order.aggregate(dataPipeline),
    ]);

    const total = countRes[0]?.total || 0;

    // Batched stock availability lookup
    const variantIds = Array.from(
      new Set(
        rawOrders.flatMap((o: any) =>
          (o.items || []).map((it: any) => String(it.variantId))
        )
      )
    )
      .filter((id) => mongoose.Types.ObjectId.isValid(id))
      .map((id) => new mongoose.Types.ObjectId(id));

    const balances =
      variantIds.length > 0
        ? await InventoryBalance.find({
            businessId: bId,
            variantId: { $in: variantIds },
          }).lean()
        : [];

    const balMap = new Map<string, any>();
    for (const b of balances as any[]) {
      const key = `${String(b.warehouseId)}:${String(b.dealershipId)}:${String(b.variantId)}`;
      balMap.set(key, b);
    }

    const enriched = rawOrders
      .map((o: any) => {
        const itemsCount = (o.items || []).length;
        const totalQuantity = (o.items || []).reduce((s: number, it: any) => s + Number(it.quantity || 0), 0);
        let stockReady = true;
        for (const it of o.items || []) {
          const key = `${String(o.warehouseId)}:${String(o.dealershipId)}:${String(it.variantId)}`;
          const bal = balMap.get(key);
          if (!bal || Number(bal.onHandQuantity || 0) < Number(it.quantity || 0)) {
            stockReady = false;
            break;
          }
        }
        const statusUpper = String(o.orderStatus || "").toUpperCase();
        const isEligible = statusUpper === "CONFIRMED" && !o.dispatchId;
        return {
          _id: String(o._id),
          orderNumber: o.orderNumber,
          externalOrderId: o.externalOrderId,
          orderDate: o.orderDate,
          source: o.source,
          orderStatus: o.orderStatus,
          paymentStatus: o.paymentStatus,
          grandTotal: o.grandTotal,
          itemsCount,
          totalQuantity,
          stockAvailable: stockReady,
          isEligible,
          planningStatus: o.dispatchId
            ? "Assigned to Trip"
            : isEligible
              ? "Awaiting Planning"
              : o.orderStatus,
          deliveryArea: o.resolvedArea || null,
          warehouseId: String(o.warehouseId),
          dealership: o.dealershipDoc
            ? { _id: String(o.dealershipDoc._id), name: o.dealershipDoc.name, code: o.dealershipDoc.code }
            : { _id: String(o.dealershipId || ""), name: "N/A" },
          customer: o.customerDoc
            ? {
                _id: String(o.customerDoc._id),
                name: o.customerDoc.name,
                shopName: o.customerDoc.shopName,
                phone: o.customerDoc.phone,
                address: o.customerDoc.address,
                area: o.customerDoc.area,
              }
            : null,
        };
      })
      .filter((o: any) => {
        if (params.stockAvailable === "in_stock") return o.stockAvailable;
        if (params.stockAvailable === "insufficient") return !o.stockAvailable;
        return true;
      });

    return {
      orders: enriched,
      pagination: {
        total,
        page,
        limit,
        pages: Math.ceil(total / limit) || 1,
      },
    };
  }

  /**
   * Area-wise grouping summary of eligible orders (counts & total value per area)
   */
  static async getAreaSummary(params: {
    businessId: string | mongoose.Types.ObjectId;
    dealershipId?: string;
  }) {
    const bId = new mongoose.Types.ObjectId(String(params.businessId));
    const match: Record<string, any> = {
      businessId: bId,
      orderStatus: { $in: ["CONFIRMED", "confirmed"] },
      $or: [{ dispatchId: { $exists: false } }, { dispatchId: null }],
    };
    if (params.dealershipId && mongoose.Types.ObjectId.isValid(params.dealershipId)) {
      match.dealershipId = new mongoose.Types.ObjectId(params.dealershipId);
    }

    const rows = await Order.aggregate([
      { $match: match },
      {
        $lookup: {
          from: "customers",
          localField: "customerId",
          foreignField: "_id",
          as: "cust",
        },
      },
      { $unwind: { path: "$cust", preserveNullAndEmptyArrays: true } },
      {
        $project: {
          area: {
            $let: {
              vars: {
                raw: {
                  $trim: {
                    input: { $ifNull: ["$deliveryArea", { $ifNull: ["$cust.area", ""] }] },
                  },
                },
              },
              in: { $cond: [{ $eq: ["$$raw", ""] }, "__UNASSIGNED__", "$$raw"] },
            },
          },
          grandTotal: { $ifNull: ["$grandTotal", 0] },
          itemQty: { $sum: "$items.quantity" },
        },
      },
      {
        $group: {
          _id: "$area",
          orderCount: { $sum: 1 },
          totalValue: { $sum: "$grandTotal" },
          totalQuantity: { $sum: "$itemQty" },
        },
      },
      { $sort: { orderCount: -1, _id: 1 } },
    ]);

    return rows.map((r: any) => ({
      area: r._id === "__UNASSIGNED__" ? "Unassigned Area" : r._id,
      areaKey: r._id,
      orderCount: r.orderCount,
      totalValue: Math.round(r.totalValue * 100) / 100,
      totalQuantity: r.totalQuantity,
    }));
  }

  /**
   * Assign or correct missing delivery area on an eligible order (audited)
   */
  static async assignOrderDeliveryArea(params: {
    orderId: string;
    deliveryArea: string;
    updateCustomerArea?: boolean;
    actorId: string;
    businessId: string;
    scopedDealershipId?: string;
  }) {
    const cleanArea = params.deliveryArea.trim();
    if (!cleanArea) {
      throw new Error("deliveryArea cannot be empty");
    }
    const order = await Order.findById(params.orderId);
    if (!order) throw new Error("Order not found");
    if (order.businessId && String(order.businessId) !== String(params.businessId)) {
      throw new Error("Cross-business order area update denied");
    }
    if (
      params.scopedDealershipId &&
      String(order.dealershipId || "") !== String(params.scopedDealershipId)
    ) {
      throw new Error("Cross-dealership order area update denied");
    }

    const prevArea = order.deliveryArea || null;
    order.deliveryArea = cleanArea;
    await order.save();

    if (params.updateCustomerArea && order.customerId) {
      await Customer.updateOne(
        { _id: order.customerId, $or: [{ area: { $exists: false } }, { area: "" }, { area: null }] },
        { $set: { area: cleanArea } }
      );
    }

    await AuditLog.create({
      actorId: new mongoose.Types.ObjectId(params.actorId),
      action: "ORDER_DELIVERY_AREA_ASSIGNED",
      entityType: "order",
      entityId: String(order._id),
      beforeSnapshot: { orderNumber: order.orderNumber, deliveryArea: prevArea },
      afterSnapshot: {
        orderNumber: order.orderNumber,
        deliveryArea: cleanArea,
        dealershipId: order.dealershipId ? String(order.dealershipId) : undefined,
      },
    });

    return order;
  }

  /**
   * List active drivers authorized for the dealership with active trip conflict flags
   */
  static async getAvailableDrivers(params: {
    businessId: string;
    dealershipId?: string;
  }) {
    const bId = new mongoose.Types.ObjectId(params.businessId);
    const drivers = await User.find({
      businessId: bId,
      role: { $in: ["delivery_staff", "driver"] },
      status: "active",
      isDeleted: false,
    })
      .select("name email phone role dealershipId")
      .sort({ name: 1 })
      .lean();

    let filteredDrivers = drivers as any[];
    if (params.dealershipId && mongoose.Types.ObjectId.isValid(params.dealershipId)) {
      const driverIds = filteredDrivers.map((d) => d._id);
      const memberships = await DealershipMembership.find({
        userId: { $in: driverIds },
        status: "active",
      })
        .select("userId dealershipId")
        .lean();

      const memByUser = new Map<string, string[]>();
      for (const m of memberships as any[]) {
        const u = String(m.userId);
        const list = memByUser.get(u) || [];
        list.push(String(m.dealershipId));
        memByUser.set(u, list);
      }

      filteredDrivers = filteredDrivers.filter((d) => {
        const list = memByUser.get(String(d._id));
        if (list && list.length > 0) return list.includes(params.dealershipId!);
        if (d.dealershipId) return String(d.dealershipId) === params.dealershipId;
        return true;
      });
    }

    const activeDispatches = await Dispatch.find({
      businessId: bId,
      status: { $in: ACTIVE_TRIP_STATUSES },
      deliverymanId: { $exists: true, $ne: null },
    })
      .select("deliverymanId dispatchNumber status")
      .lean();

    const activeMap = new Map<string, string>();
    for (const d of activeDispatches as any[]) {
      activeMap.set(String(d.deliverymanId), d.dispatchNumber);
    }

    return filteredDrivers.map((d) => ({
      _id: String(d._id),
      name: d.name,
      email: d.email,
      phone: d.phone,
      role: d.role,
      activeTripNumber: activeMap.get(String(d._id)) || null,
      isAvailable: !activeMap.has(String(d._id)),
    }));
  }

  /**
   * List active vehicles for dealership/business with active trip conflict flags
   */
  static async getAvailableVehicles(params: {
    businessId: string;
    dealershipId?: string;
  }) {
    const bId = new mongoose.Types.ObjectId(params.businessId);
    const vehQuery: Record<string, any> = { businessId: bId, status: "active" };
    if (params.dealershipId && mongoose.Types.ObjectId.isValid(params.dealershipId)) {
      vehQuery.$or = [
        { dealershipId: null },
        { dealershipId: { $exists: false } },
        { dealershipId: new mongoose.Types.ObjectId(params.dealershipId) },
      ];
    }

    const vehicles = await Vehicle.find(vehQuery).sort({ registrationNumber: 1 }).lean();
    const activeDispatches = await Dispatch.find({
      businessId: bId,
      status: { $in: ACTIVE_TRIP_STATUSES },
      vehicleId: { $exists: true, $ne: null },
    })
      .select("vehicleId dispatchNumber")
      .lean();

    const activeMap = new Map<string, string>();
    for (const d of activeDispatches as any[]) {
      activeMap.set(String(d.vehicleId), d.dispatchNumber);
    }

    return (vehicles as any[]).map((v) => ({
      _id: String(v._id),
      registrationNumber: v.registrationNumber,
      vehicleType: v.vehicleType,
      modelName: v.modelName,
      capacityWeightKg: v.capacityWeightKg,
      capacityVolumeCft: v.capacityVolumeCft,
      activeTripNumber: activeMap.get(String(v._id)) || null,
      isAvailable: !activeMap.has(String(v._id)),
    }));
  }

  /**
   * Atomic, idempotent bulk trip creation from area-grouped eligible orders.
   */
  static async bulkCreateTrip(input: BulkCreateTripInput): Promise<{
    dispatch: IDispatch;
    idempotentReplay: boolean;
  }> {
    const cleanArea = String(input.deliveryArea || "").trim();
    if (!cleanArea) {
      throw new Error("Delivery area is required for bulk trip creation");
    }

    const cleanIdemp = input.idempotencyKey?.trim();
    if (cleanIdemp) {
      const existing = await Dispatch.findOne({ idempotencyKey: cleanIdemp });
      if (existing) {
        return { dispatch: existing, idempotentReplay: true };
      }
    }

    const uniqueOrderIds = Array.from(new Set(input.orderIds.map(String)));
    if (uniqueOrderIds.length === 0) {
      throw new Error("At least one order must be selected");
    }
    if (uniqueOrderIds.some((id) => !mongoose.Types.ObjectId.isValid(id))) {
      throw new Error("One or more selected orderIds are invalid");
    }

    const bId = new mongoose.Types.ObjectId(String(input.businessId));
    const targetDlrId = new mongoose.Types.ObjectId(String(input.dealershipId));
    const dmanId = new mongoose.Types.ObjectId(String(input.deliverymanId));
    const vId = new mongoose.Types.ObjectId(String(input.vehicleId));
    const actId = new mongoose.Types.ObjectId(String(input.actorId));

    if (input.scopedDealershipId && String(targetDlrId) !== String(input.scopedDealershipId)) {
      throw new Error("Cross-dealership bulk trip creation denied");
    }

    try {
      const created = await DispatchService.withTx(undefined, async (session) => {
        if (cleanIdemp) {
          const existingInTx = await Dispatch.findOne({ idempotencyKey: cleanIdemp }).session(
            session || null
          );
          if (existingInTx) return { dispatch: existingInTx, idempotentReplay: true };
        }

        const orderObjIds = uniqueOrderIds.map((id) => new mongoose.Types.ObjectId(id));
        const orders = await Order.find({ _id: { $in: orderObjIds } })
          .populate("customerId", "name shopName address area phone status")
          .session(session || null)
          .lean();

        if (orders.length !== orderObjIds.length) {
          throw new Error("One or more selected orders were not found");
        }

        // 1. Validate every order
        let warehouseId: mongoose.Types.ObjectId | null = null;
        const orderStops: IDispatchOrderStop[] = [];
        const dispatchItems: IDispatchOrderItem[] = [];
        const qtyNeededByVariant = new Map<string, { productId: any; variantId: any; sku: string; qty: number }>();

        let stopSeq = 1;
        for (const order of orders as any[]) {
          if (order.businessId && String(order.businessId) !== String(bId)) {
            throw new Error(`Order ${order.orderNumber} belongs to another business`);
          }
          if (String(order.dealershipId || "") !== String(targetDlrId)) {
            throw new Error(
              `Cross-dealership selection rejected: order ${order.orderNumber} does not belong to selected dealership`
            );
          }
          const statusUpper = String(order.orderStatus || "").toUpperCase();
          if (statusUpper !== "CONFIRMED") {
            throw new Error(
              `Order ${order.orderNumber} is in status '${order.orderStatus}' and is not eligible for dispatch`
            );
          }
          if (order.dispatchId) {
            const activeDisp = await Dispatch.findOne({
              _id: order.dispatchId,
              status: { $in: ACTIVE_TRIP_STATUSES },
            })
              .select("dispatchNumber")
              .session(session || null)
              .lean();
            if (activeDisp) {
              throw new Error(
                `Order ${order.orderNumber} is already assigned to active trip ${(activeDisp as any).dispatchNumber}`
              );
            }
          }

          if (!warehouseId) {
            warehouseId = new mongoose.Types.ObjectId(String(order.warehouseId));
          } else if (String(order.warehouseId) !== String(warehouseId)) {
            throw new Error(
              `Mixed warehouse selection rejected: order ${order.orderNumber} originates from a different warehouse`
            );
          }

          const cust = order.customerId as any;
          if (!cust || cust.status === "blocked") {
            throw new Error(`Order ${order.orderNumber} has missing or blocked customer`);
          }
          if (!cust.address || !String(cust.address).trim()) {
            throw new Error(`Order ${order.orderNumber} is missing customer delivery address`);
          }

          const resolvedArea = String(order.deliveryArea || cust.area || "").trim();
          if (!resolvedArea) {
            throw new Error(
              `Order ${order.orderNumber} is missing a delivery area. Assign an area before creating a trip.`
            );
          }
          if (resolvedArea.toLowerCase() !== cleanArea.toLowerCase()) {
            throw new Error(
              `Mixed-area selection rejected: order ${order.orderNumber} is in area '${resolvedArea}', expected '${cleanArea}'`
            );
          }

          if (!order.items || order.items.length === 0) {
            throw new Error(`Order ${order.orderNumber} has no line items`);
          }

          orderStops.push({
            orderId: order._id,
            orderNumber: order.orderNumber,
            dealershipId: targetDlrId,
            customerId: cust._id,
            customerName: cust.name || "Customer",
            shopName: cust.shopName,
            address: cust.address,
            phone: cust.phone,
            stopSequence: stopSeq++,
            status: "pending",
            cashCollected: 0,
            digitalPaymentCollected: 0,
          });

          for (const item of order.items) {
            if (!item.quantity || item.quantity <= 0) {
              throw new Error(`Order ${order.orderNumber} has invalid item quantity for ${item.sku}`);
            }
            const vKey = String(item.variantId);
            const cur = qtyNeededByVariant.get(vKey) || {
              productId: item.productId,
              variantId: item.variantId,
              sku: item.sku,
              qty: 0,
            };
            cur.qty += Number(item.quantity);
            qtyNeededByVariant.set(vKey, cur);

            dispatchItems.push({
              orderId: order._id,
              dealershipId: targetDlrId,
              productId: item.productId,
              variantId: item.variantId,
              name: item.name,
              sku: item.sku,
              orderQuantity: item.quantity,
              loadedQuantity: 0,
              deliveredQuantity: 0,
              returnedQuantity: 0,
              damagedQuantity: 0,
              undeliveredQuantity: 0,
              unitPrice: item.customerPriceSnapshot || item.unitPrice || 0,
            });
          }
        }

        if (!warehouseId) {
          throw new Error("Could not resolve warehouse from selected orders");
        }
        const warehouse = await Warehouse.findById(warehouseId).session(session || null).lean();
        if (!warehouse) throw new Error("Origin warehouse not found");

        // 2. Validate Driver
        const dman = (await User.findById(dmanId).session(session || null).lean()) as any;
        if (!dman || dman.isDeleted || dman.status !== "active") {
          throw new Error("Assigned delivery person not found or inactive");
        }
        if (dman.businessId && String(dman.businessId) !== String(bId)) {
          throw new Error("Cross-business delivery person assignment denied");
        }
        if (mongoose.connection?.readyState === 1) {
          const memberships = await DealershipMembership.find({
            userId: dmanId,
            status: "active",
          })
            .select("dealershipId")
            .session(session || null)
            .lean();
          if (memberships.length > 0) {
            if (!memberships.some((m: any) => String(m.dealershipId) === String(targetDlrId))) {
              throw new Error("Delivery person is not authorized for the selected dealership");
            }
          } else if (dman.dealershipId && String(dman.dealershipId) !== String(targetDlrId)) {
            throw new Error("Delivery person is not authorized for the selected dealership");
          }
        }
        const driverConflict = await Dispatch.findOne({
          businessId: bId,
          deliverymanId: dmanId,
          status: { $in: ACTIVE_TRIP_STATUSES },
        })
          .select("dispatchNumber")
          .session(session || null)
          .lean();
        if (driverConflict) {
          throw new Error(
            `Delivery person is already assigned to active trip ${(driverConflict as any).dispatchNumber}`
          );
        }

        // 3. Validate Vehicle
        const veh = (await Vehicle.findById(vId).session(session || null).lean()) as any;
        if (!veh || veh.status !== "active") {
          throw new Error("Selected vehicle not found or inactive");
        }
        if (String(veh.businessId) !== String(bId)) {
          throw new Error("Cross-business vehicle assignment denied");
        }
        if (veh.dealershipId && String(veh.dealershipId) !== String(targetDlrId)) {
          throw new Error("Selected vehicle does not belong to the selected dealership");
        }
        const vehConflict = await Dispatch.findOne({
          businessId: bId,
          vehicleId: vId,
          status: { $in: ACTIVE_TRIP_STATUSES },
        })
          .select("dispatchNumber")
          .session(session || null)
          .lean();
        if (vehConflict) {
          throw new Error(
            `Selected vehicle is already assigned to active trip ${(vehConflict as any).dispatchNumber}`
          );
        }

        // 4. Authoritative ERP Inventory verification (respecting existing reservations, no premature deduction)
        const vIds = Array.from(qtyNeededByVariant.values()).map(
          (v) => new mongoose.Types.ObjectId(String(v.variantId))
        );
        const balances = await InventoryBalance.find({
          businessId: bId,
          dealershipId: targetDlrId,
          warehouseId,
          variantId: { $in: vIds },
        })
          .session(session || null)
          .lean();

        const balByVar = new Map<string, any>();
        for (const b of balances as any[]) {
          balByVar.set(String(b.variantId), b);
        }
        for (const [vKey, needed] of qtyNeededByVariant.entries()) {
          const bal = balByVar.get(vKey);
          if (!bal || Number(bal.onHandQuantity || 0) < needed.qty) {
            throw new Error(
              `Insufficient ERP warehouse inventory for SKU ${needed.sku}: required ${needed.qty}, on-hand ${bal?.onHandQuantity || 0}`
            );
          }
        }

        // 5. Create Dispatch & atomically bind orders
        const dispatchNumber = await DispatchService.generateDispatchNumber(bId, session);
        const [dispatch] = await Dispatch.create(
          [
            {
              dispatchNumber,
              businessId: bId,
              warehouseId,
              dealershipIds: [targetDlrId],
              status: "READY_FOR_DISPATCH",
              tripDate: input.plannedDeliveryDate,
              plannedDeliveryDate: input.plannedDeliveryDate,
              deliveryArea: cleanArea,
              idempotencyKey: cleanIdemp,
              notes: input.notes?.trim(),
              vehicleId: vId,
              vehicleNumber: veh.registrationNumber,
              deliverymanId: dmanId,
              deliverymanName: dman.name,
              deliverymanPhone: dman.phone,
              orders: orderStops,
              items: dispatchItems,
              expenses: [],
              workers: [],
              createdBy: actId,
            },
          ],
          session ? { session } : {}
        );

        const bindRes = await Order.updateMany(
          {
            _id: { $in: orderObjIds },
            $or: [{ dispatchId: { $exists: false } }, { dispatchId: null }],
          },
          { $set: { dispatchId: dispatch._id, deliveryArea: cleanArea } },
          session ? { session } : {}
        );

        if (bindRes.modifiedCount !== orderObjIds.length) {
          throw new Error(
            "Concurrent assignment conflict: one or more selected orders were already assigned to another trip"
          );
        }

        await AuditLog.create(
          [
            {
              actorId: actId,
              action: "BULK_TRIP_CREATED",
              entityType: "dispatch",
              entityId: String(dispatch._id),
              afterSnapshot: {
                dispatchNumber,
                dealershipId: String(targetDlrId),
                deliveryArea: cleanArea,
                plannedDeliveryDate: input.plannedDeliveryDate.toISOString(),
                deliverymanId: String(dmanId),
                vehicleId: String(vId),
                orderCount: orderObjIds.length,
                orderIds: uniqueOrderIds,
                idempotencyKey: cleanIdemp,
              },
            },
          ],
          session ? { session } : {}
        );

        return { dispatch, idempotentReplay: false };
      });

      return created;
    } catch (err: any) {
      if (err?.code === 11000 && cleanIdemp) {
        const existing = await Dispatch.findOne({ idempotencyKey: cleanIdemp });
        if (existing) return { dispatch: existing, idempotentReplay: true };
      }
      await AuditLog.create({
        actorId: actId,
        action: "BULK_TRIP_FAILED",
        entityType: "dispatch",
        entityId: String(targetDlrId),
        afterSnapshot: {
          deliveryArea: cleanArea,
          orderIds: uniqueOrderIds,
          reason: err?.message || "Unknown failure",
          idempotencyKey: cleanIdemp,
        },
      }).catch(() => {});
      throw err;
    }
  }
}
