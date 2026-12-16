import mongoose from "mongoose";
import { Dispatch } from "@/models/Dispatch";
import { Order } from "@/models/Order";
import { Dealership } from "@/models/Dealership";
import { DeliveryProof } from "@/models/DeliveryProof";
import { DeliverySyncOperation } from "@/models/DeliverySyncOperation";
import { AuditLog } from "@/models/AuditLog";
import { User } from "@/models/User";
import { DispatchService } from "./DispatchService";
import type { TokenPayload } from "@/lib/auth/jwt";
import { isMotherAdminRole, verifyDeliveryAuthContext } from "@/lib/auth/delivery-auth";

const ALLOWED_IMAGE_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);
// ~2 MB binary (~2.67 MB base64 dataUrl) keeps single proof + batch JSON well under Vercel 4.5 MB ceiling
export const MAX_PROOF_BYTES = 2_800_000;

export function isDriverRole(role?: string): boolean {
  return role === "delivery_staff" || role === "driver";
}

function sanitizeStopForDriver(stop: any, orderDoc: any, items: any[], proofs: any[]) {
  const grandTotal = Number(orderDoc?.grandTotal ?? 0);
  const paidAmount = Number(orderDoc?.paidAmount ?? 0);
  const remainingPayable = Math.max(0, Math.round((grandTotal - paidAmount) * 100) / 100);

  return {
    orderId: String(stop.orderId),
    orderNumber: stop.orderNumber,
    dealershipId: String(stop.dealershipId),
    customerId: String(stop.customerId),
    customerName: stop.customerName,
    shopName: stop.shopName,
    address: stop.address,
    phone: stop.phone,
    stopSequence: stop.stopSequence,
    status: stop.status,
    cashCollected: Number(stop.cashCollected || 0),
    digitalPaymentCollected: Number(stop.digitalPaymentCollected || 0),
    failureReason: stop.failureReason,
    notes: stop.notes,
    deliveredAt: stop.deliveredAt,
    paymentSummary: {
      grandTotal,
      paidAmount,
      remainingPayable,
      paymentStatus: orderDoc?.paymentStatus || "unpaid",
    },
    orderNotes: orderDoc?.notes,
    items: items.map((it: any) => {
      const ordered = Number(it.orderQuantity || 0);
      const delivered = Number(it.deliveredQuantity || 0);
      const returned = Number(it.returnedQuantity || 0);
      const damaged = Number(it.damagedQuantity || 0);
      const remaining = Math.max(0, ordered - (delivered + returned + damaged));
      return {
        productId: String(it.productId),
        variantId: String(it.variantId),
        name: it.name,
        sku: it.sku,
        orderQuantity: ordered,
        loadedQuantity: Number(it.loadedQuantity || 0),
        deliveredQuantity: delivered,
        returnedQuantity: returned,
        damagedQuantity: damaged,
        remainingQuantity: remaining,
        unitPrice: Number(it.unitPrice || 0),
        // STRICT SECURITY: never expose costPrice, purchasePrice, or margins
      };
    }),
    proofs: proofs.map((p: any) => ({
      _id: String(p._id),
      proofType: p.proofType,
      captureContext: p.captureContext,
      gps: p.gps,
      mimeType: p.mimeType,
      sizeBytes: p.sizeBytes,
      exceptionReason: p.exceptionReason,
      capturedAt: p.capturedAt,
    })),
  };
}

export class DeliveryManService {
  private static async assertAssignedDriverDispatch(
    user: TokenPayload,
    dispatchId: string
  ) {
    if (!mongoose.Types.ObjectId.isValid(dispatchId)) {
      throw new Error("Invalid dispatch ID");
    }
    const dispatch = await Dispatch.findById(dispatchId)
      .populate("warehouseId", "name code")
      .populate("vehicleId", "registrationNumber vehicleType modelName")
      .populate("dealershipIds", "name code deliveryProofPolicy")
      .lean();

    if (!dispatch) {
      throw new Error("Dispatch trip not found");
    }
    if (user.businessId && String(dispatch.businessId) !== String(user.businessId)) {
      throw new Error("Cross-business trip access denied");
    }
    if (String(dispatch.deliverymanId || "") !== String(user.userId)) {
      throw new Error("Access denied: You are not assigned to this delivery trip");
    }
    return dispatch as any;
  }

  static async getDriverProfile(user: TokenPayload) {
    const dbUser = (await User.findById(user.userId)
      .select("name email phone role status dealershipId businessId")
      .lean()) as any;
    if (!dbUser || dbUser.status !== "active") {
      throw new Error("Driver account is inactive");
    }
    return {
      userId: String(dbUser._id),
      name: dbUser.name,
      email: dbUser.email,
      phone: dbUser.phone,
      role: dbUser.role,
      dealershipId: dbUser.dealershipId ? String(dbUser.dealershipId) : undefined,
      businessId: dbUser.businessId ? String(dbUser.businessId) : undefined,
    };
  }

  static async getDriverDashboard(user: TokenPayload, scopedDealershipId?: string) {
    const query: Record<string, any> = {
      deliverymanId: new mongoose.Types.ObjectId(user.userId),
    };
    if (user.businessId) query.businessId = new mongoose.Types.ObjectId(user.businessId);
    if (scopedDealershipId) query.dealershipIds = new mongoose.Types.ObjectId(scopedDealershipId);

    const trips = await Dispatch.find(query)
      .sort({ tripDate: -1 })
      .limit(50)
      .lean();

    let totalRetailers = 0;
    let pendingDeliveries = 0;
    let completedDeliveries = 0;
    let partialDeliveries = 0;
    let failedDeliveries = 0;
    let cashCollected = 0;

    for (const t of trips as any[]) {
      for (const s of t.orders || []) {
        totalRetailers += 1;
        cashCollected += Number(s.cashCollected || 0);
        if (s.status === "delivered") completedDeliveries += 1;
        else if (s.status === "partially_delivered") partialDeliveries += 1;
        else if (s.status === "failed" || s.status === "rejected") failedDeliveries += 1;
        else pendingDeliveries += 1;
      }
    }

    const activeTrips = trips.filter((t: any) =>
      ["READY_FOR_DISPATCH", "LOADED", "IN_TRANSIT", "PARTIALLY_DELIVERED"].includes(t.status)
    );

    return {
      driverName: user.name,
      todayDate: new Date().toISOString().slice(0, 10),
      assignedTripsCount: trips.length,
      activeTripsCount: activeTrips.length,
      totalRetailers,
      pendingDeliveries,
      completedDeliveries,
      partialDeliveries,
      failedDeliveries,
      cashCollected: Math.round(cashCollected * 100) / 100,
    };
  }

  static async listDriverTrips(
    user: TokenPayload,
    params?: { status?: string; limit?: number; scopedDealershipId?: string }
  ) {
    const query: Record<string, any> = {
      deliverymanId: new mongoose.Types.ObjectId(user.userId),
    };
    if (user.businessId) query.businessId = new mongoose.Types.ObjectId(user.businessId);
    if (params?.scopedDealershipId) {
      query.dealershipIds = new mongoose.Types.ObjectId(params.scopedDealershipId);
    }
    if (params?.status) query.status = params.status;

    const limit = Math.min(50, Math.max(1, Number(params?.limit || 25)));
    const trips = await Dispatch.find(query)
      .populate("vehicleId", "registrationNumber vehicleType")
      .populate("dealershipIds", "name code")
      .sort({ tripDate: -1, createdAt: -1 })
      .limit(limit)
      .lean();

    return (trips as any[]).map((t) => {
      const stops = t.orders || [];
      const completedStops = stops.filter((s: any) => s.status !== "pending").length;
      const pendingStops = stops.length - completedStops;
      return {
        _id: String(t._id),
        dispatchNumber: t.dispatchNumber,
        deliveryArea: t.deliveryArea || "General",
        plannedDeliveryDate: t.plannedDeliveryDate || t.tripDate,
        tripDate: t.tripDate,
        status: t.status,
        vehicleNumber: t.vehicleNumber || t.vehicleId?.registrationNumber,
        dealerships: (t.dealershipIds || []).map((d: any) => ({
          _id: String(d._id || d),
          name: d.name || "Dealership",
        })),
        orderCount: stops.length,
        retailerCount: new Set(stops.map((s: any) => String(s.customerId))).size,
        totalStops: stops.length,
        completedStops,
        pendingStops,
        startedAt: t.startedAt,
        completedAt: t.completedAt,
      };
    });
  }

  static async getDriverTripDetails(user: TokenPayload, dispatchId: string) {
    const dispatch = await this.assertAssignedDriverDispatch(user, dispatchId);
    const orderIds = (dispatch.orders || []).map((o: any) => o.orderId);
    const [orderDocs, proofs] = await Promise.all([
      Order.find({ _id: { $in: orderIds } })
        .select("_id grandTotal paidAmount paymentStatus notes")
        .lean(),
      DeliveryProof.find({ dispatchId: dispatch._id }).lean(),
    ]);

    const orderMap = new Map<string, any>();
    for (const o of orderDocs as any[]) orderMap.set(String(o._id), o);

    const proofsByOrder = new Map<string, any[]>();
    for (const p of proofs as any[]) {
      const k = p.orderId ? String(p.orderId) : "__TRIP__";
      const list = proofsByOrder.get(k) || [];
      list.push(p);
      proofsByOrder.set(k, list);
    }

    const dlrPolicies = (dispatch.dealershipIds || []).map((d: any) => d.deliveryProofPolicy || {});
    const mergedPolicy = {
      requireGps: dlrPolicies.some((p: any) => Boolean(p.requireGps)),
      requireSignature: dlrPolicies.some((p: any) => Boolean(p.requireSignature)),
      requirePhoto: dlrPolicies.some((p: any) => Boolean(p.requirePhoto)),
      requireAtLeastOne: dlrPolicies.some((p: any) => Boolean(p.requireAtLeastOne)),
      allowGpsException: dlrPolicies.every((p: any) => p.allowGpsException !== false),
      maxGpsAccuracyMeters: Math.min(
        ...dlrPolicies.map((p: any) => Number(p.maxGpsAccuracyMeters || 250))
      ),
    };

    const stops = (dispatch.orders || []).map((stop: any) => {
      const items = (dispatch.items || []).filter(
        (it: any) => String(it.orderId) === String(stop.orderId)
      );
      return sanitizeStopForDriver(
        stop,
        orderMap.get(String(stop.orderId)),
        items,
        proofsByOrder.get(String(stop.orderId)) || []
      );
    });

    return {
      _id: String(dispatch._id),
      dispatchNumber: dispatch.dispatchNumber,
      deliveryArea: dispatch.deliveryArea || "General",
      plannedDeliveryDate: dispatch.plannedDeliveryDate || dispatch.tripDate,
      tripDate: dispatch.tripDate,
      status: dispatch.status,
      vehicleNumber: dispatch.vehicleNumber || dispatch.vehicleId?.registrationNumber,
      vehicleType: dispatch.vehicleId?.vehicleType,
      warehouseName: dispatch.warehouseId?.name,
      dealerships: (dispatch.dealershipIds || []).map((d: any) => ({
        _id: String(d._id || d),
        name: d.name || "Dealership",
      })),
      proofPolicy: mergedPolicy,
      startedAt: dispatch.startedAt,
      completedAt: dispatch.completedAt,
      totalStops: stops.length,
      completedStops: stops.filter((s: any) => s.status !== "pending").length,
      pendingStops: stops.filter((s: any) => s.status === "pending").length,
      stops,
      tripProofs: proofsByOrder.get("__TRIP__") || [],
    };
  }

  static async startDriverTrip(
    user: TokenPayload,
    dispatchId: string,
    gps?: { latitude: number; longitude: number; accuracyMeters?: number; exceptionReason?: string },
    clientOperationId?: string
  ) {
    const dispatch = await this.assertAssignedDriverDispatch(user, dispatchId);
    if (dispatch.status === "IN_TRANSIT") {
      return { dispatch, idempotentReplay: true };
    }

    const started = await DispatchService.startDispatch(dispatchId, user.userId);

    if (gps && (Number.isFinite(gps.latitude) || gps.exceptionReason)) {
      await this.submitStopProof(user, dispatchId, undefined, {
        proofType: "gps",
        captureContext: "trip_start",
        gps: Number.isFinite(gps.latitude)
          ? {
              latitude: gps.latitude,
              longitude: gps.longitude,
              accuracyMeters: gps.accuracyMeters,
            }
          : undefined,
        exceptionReason: gps.exceptionReason,
        clientOperationId: clientOperationId ? `${clientOperationId}_gps` : undefined,
      }).catch(() => {});
    }

    return { dispatch: started, idempotentReplay: false };
  }

  static async submitStopProof(
    user: TokenPayload,
    dispatchId: string,
    orderId: string | undefined,
    input: {
      proofType: "gps" | "signature" | "photo";
      captureContext?: "trip_start" | "stop_delivery" | "return_report" | "damage_report";
      gps?: { latitude: number; longitude: number; accuracyMeters?: number };
      dataUrl?: string;
      mimeType?: string;
      exceptionReason?: string;
      clientOperationId?: string;
      capturedAt?: string | Date;
    }
  ) {
    const dispatch = await this.assertAssignedDriverDispatch(user, dispatchId);

    let dealershipId = dispatch.dealershipIds?.[0]?._id || dispatch.dealershipIds?.[0];
    if (orderId) {
      const stop = (dispatch.orders || []).find((o: any) => String(o.orderId) === String(orderId));
      if (!stop) throw new Error("Stop/order is not part of this assigned trip");
      dealershipId = stop.dealershipId || dealershipId;
    }

    if (input.clientOperationId) {
      const existing = await DeliveryProof.findOne({
        driverId: new mongoose.Types.ObjectId(user.userId),
        clientOperationId: input.clientOperationId,
      }).lean();
      if (existing) {
        return { proof: existing, idempotentReplay: true };
      }
    }

    let sizeBytes = 0;
    let validatedMime = input.mimeType;
    if (input.proofType === "gps") {
      if (!input.gps && !input.exceptionReason?.trim()) {
        throw new Error("GPS coordinates or explicit GPS exception reason is required");
      }
      if (input.gps) {
        if (
          input.gps.latitude < -90 ||
          input.gps.latitude > 90 ||
          input.gps.longitude < -180 ||
          input.gps.longitude > 180
        ) {
          throw new Error("Invalid GPS coordinates");
        }
      }
    } else if (input.proofType === "signature") {
      if (!input.dataUrl && !input.exceptionReason?.trim()) {
        throw new Error("Non-empty signature image or customer refusal reason is required");
      }
      if (input.dataUrl) {
        if (!input.dataUrl.startsWith("data:image/")) {
          throw new Error("Invalid signature data format");
        }
        sizeBytes = Buffer.byteLength(input.dataUrl, "utf8");
        if (sizeBytes > MAX_PROOF_BYTES) {
          throw new Error("Signature exceeds 5MB limit");
        }
        validatedMime = "image/png";
      }
    } else if (input.proofType === "photo") {
      if (!input.dataUrl && !input.exceptionReason?.trim()) {
        throw new Error("Delivery photo or exception reason is required");
      }
      if (input.dataUrl) {
        const mimeMatch = input.dataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,/);
        const detectedMime = mimeMatch?.[1] || input.mimeType || "";
        if (!ALLOWED_IMAGE_MIMES.has(detectedMime)) {
          throw new Error("Photo must be JPEG, PNG, or WebP");
        }
        validatedMime = detectedMime;
        sizeBytes = Buffer.byteLength(input.dataUrl, "utf8");
        if (sizeBytes > MAX_PROOF_BYTES) {
          throw new Error("Delivery photo exceeds 5MB size limit");
        }
      }
    }

    const acc = input.gps?.accuracyMeters;
    const gpsQuality = !input.gps
      ? "exception"
      : acc !== undefined && acc <= 30
        ? "high"
        : acc !== undefined && acc <= 150
          ? "medium"
          : "low";

    const proof = await DeliveryProof.create({
      businessId: dispatch.businessId,
      dealershipId,
      dispatchId: dispatch._id,
      orderId: orderId ? new mongoose.Types.ObjectId(orderId) : undefined,
      driverId: new mongoose.Types.ObjectId(user.userId),
      proofType: input.proofType,
      captureContext: input.captureContext || (orderId ? "stop_delivery" : "trip_start"),
      gps: input.gps
        ? {
            latitude: input.gps.latitude,
            longitude: input.gps.longitude,
            accuracyMeters: acc,
            quality: gpsQuality,
          }
        : input.exceptionReason
          ? { latitude: 0, longitude: 0, quality: "exception" }
          : undefined,
      mimeType: validatedMime,
      sizeBytes,
      dataUrl: input.dataUrl,
      exceptionReason: input.exceptionReason?.trim(),
      clientOperationId: input.clientOperationId,
      capturedAt: input.capturedAt ? new Date(input.capturedAt) : new Date(),
    });

    await AuditLog.create({
      actorId: new mongoose.Types.ObjectId(user.userId),
      action: "DELIVERY_PROOF_CAPTURED",
      entityType: "delivery_proof",
      entityId: String(proof._id),
      afterSnapshot: {
        dispatchId: String(dispatch._id),
        orderId,
        proofType: input.proofType,
        sizeBytes,
        hasException: Boolean(input.exceptionReason),
      },
    });

    return {
      proof: {
        _id: String(proof._id),
        proofType: proof.proofType,
        captureContext: proof.captureContext,
        gps: proof.gps,
        mimeType: proof.mimeType,
        sizeBytes: proof.sizeBytes,
        exceptionReason: proof.exceptionReason,
        capturedAt: proof.capturedAt,
      },
      idempotentReplay: false,
    };
  }

  static async executeDriverStopDelivery(
    user: TokenPayload,
    dispatchId: string,
    orderId: string,
    input: {
      status: "delivered" | "partially_delivered" | "failed" | "rejected";
      deliveredItems?: Array<{
        variantId: string;
        deliveredQuantity: number;
        returnedQuantity?: number;
        damagedQuantity?: number;
        returnReason?: string;
        condition?: "good" | "damaged";
      }>;
      cashCollected?: number;
      collectionIdempotencyKey?: string;
      failureReason?: string;
      notes?: string;
    }
  ) {
    const dispatch = await this.assertAssignedDriverDispatch(user, dispatchId);
    const stop = (dispatch.orders || []).find((o: any) => String(o.orderId) === String(orderId));
    if (!stop) {
      throw new Error("Order stop not found on this assigned trip");
    }

    if (input.status === "partially_delivered" && !input.notes?.trim() && !input.failureReason?.trim()) {
      throw new Error("Short delivery reason is required for partial delivery");
    }
    if ((input.status === "failed" || input.status === "rejected") && !input.failureReason?.trim()) {
      throw new Error("Failure reason is required when delivery fails");
    }

    const cash = Number(input.cashCollected || 0);
    if (!Number.isFinite(cash) || cash < 0) {
      throw new Error("Cash collection amount cannot be negative");
    }
    if (cash > 0) {
      const orderDoc = (await Order.findById(orderId).select("grandTotal paidAmount").lean()) as any;
      const remainingPayable = Math.max(
        0,
        Number(orderDoc?.grandTotal || 0) - Number(orderDoc?.paidAmount || 0)
      );
      if (cash > remainingPayable + 0.01) {
        throw new Error(
          `Collection amount (${cash}) exceeds remaining payable balance (${remainingPayable})`
        );
      }
    }

    // Validate proof policy for successful/partial delivery
    if (input.status === "delivered" || input.status === "partially_delivered") {
      const dlr = (dispatch.dealershipIds || []).find(
        (d: any) => String(d._id || d) === String(stop.dealershipId)
      );
      const policy = dlr?.deliveryProofPolicy || {};
      const proofs = await DeliveryProof.find({
        dispatchId: dispatch._id,
        orderId: new mongoose.Types.ObjectId(orderId),
      })
        .select("proofType")
        .lean();
      const types = new Set((proofs as any[]).map((p) => p.proofType));
      if (policy.requireGps && !types.has("gps")) {
        throw new Error("GPS proof is required by dealership policy before recording delivery");
      }
      if (policy.requireSignature && !types.has("signature")) {
        throw new Error("Customer signature proof is required before recording delivery");
      }
      if (policy.requirePhoto && !types.has("photo")) {
        throw new Error("Delivery photo proof is required before recording delivery");
      }
      if (policy.requireAtLeastOne && types.size === 0) {
        throw new Error("At least one delivery proof (GPS, signature, or photo) is required");
      }
    }

    // Validate delivered quantities against remaining authorized quantities
    const tripItems = (dispatch.items || []).filter(
      (it: any) => String(it.orderId) === String(orderId)
    );
    for (const di of input.deliveredItems || []) {
      const ti = tripItems.find((x: any) => String(x.variantId) === String(di.variantId));
      if (!ti) {
        throw new Error(`Variant ${di.variantId} is not part of order ${stop.orderNumber}`);
      }
      const del = Number(di.deliveredQuantity || 0);
      const ret = Number(di.returnedQuantity || 0);
      const dmg = Number(di.damagedQuantity || 0);
      if (del < 0 || ret < 0 || dmg < 0) {
        throw new Error("Delivery, return, and damage quantities cannot be negative");
      }
      const remaining = Math.max(
        0,
        Number(ti.loadedQuantity || ti.orderQuantity) -
          (Number(ti.deliveredQuantity || 0) +
            Number(ti.returnedQuantity || 0) +
            Number(ti.damagedQuantity || 0))
      );
      if (del + ret + dmg > remaining) {
        throw new Error(
          `Quantity (${del + ret + dmg}) exceeds remaining authorized quantity (${remaining}) for ${ti.sku}`
        );
      }
    }

    const updatedDispatch = await DispatchService.recordDeliveries({
      dispatchId,
      stops: [
        {
          orderId,
          status: input.status,
          deliveredItems: input.deliveredItems,
          cashCollected: cash,
          collectionIdempotencyKey: input.collectionIdempotencyKey,
          failureReason: input.failureReason,
          notes: input.notes,
        },
      ],
      actorId: user.userId,
    });

    return updatedDispatch;
  }

  static async completeDriverTrip(user: TokenPayload, dispatchId: string) {
    const dispatch = await this.assertAssignedDriverDispatch(user, dispatchId);
    const stops = dispatch.orders || [];
    const pendingStops = stops.filter((s: any) => s.status === "pending");
    if (pendingStops.length > 0) {
      throw new Error(
        `Cannot complete trip: ${pendingStops.length} pending stop(s) still require delivery outcome`
      );
    }

    const summary = {
      dispatchId: String(dispatch._id),
      dispatchNumber: dispatch.dispatchNumber,
      status: dispatch.status,
      totalStops: stops.length,
      deliveredStops: stops.filter((s: any) => s.status === "delivered").length,
      partialStops: stops.filter((s: any) => s.status === "partially_delivered").length,
      failedStops: stops.filter((s: any) => s.status === "failed" || s.status === "rejected").length,
      totalCashCollected: stops.reduce((s: number, o: any) => s + Number(o.cashCollected || 0), 0),
      awaitingManagerReconciliation: !dispatch.completedAt,
    };

    await AuditLog.create({
      actorId: new mongoose.Types.ObjectId(user.userId),
      action: "DRIVER_TRIP_SUBMITTED_FOR_RECONCILIATION",
      entityType: "dispatch",
      entityId: String(dispatch._id),
      afterSnapshot: summary,
    });

    return summary;
  }

  static async bootstrapSync(user: TokenPayload, scopedDealershipId?: string) {
    const trips = await this.listDriverTrips(user, {
      limit: 20,
      scopedDealershipId,
    });
    const activeTripIds = trips
      .filter((t) =>
        ["READY_FOR_DISPATCH", "LOADED", "IN_TRANSIT", "PARTIALLY_DELIVERED"].includes(t.status)
      )
      .map((t) => t._id);

    const tripDetails = [];
    for (const id of activeTripIds) {
      tripDetails.push(await this.getDriverTripDetails(user, id));
    }

    return {
      syncedAt: new Date().toISOString(),
      driver: await this.getDriverProfile(user),
      trips,
      activeTripDetails: tripDetails,
    };
  }

  static async pushSyncOperations(
    user: TokenPayload,
    operations: Array<{
      clientOperationId: string;
      idempotencyKey: string;
      operationType:
        | "trip_start"
        | "stop_deliver"
        | "stop_fail"
        | "stop_proof"
        | "stop_collection"
        | "stop_return"
        | "stop_damage";
      dispatchId: string;
      orderId?: string;
      payloadVersion?: number;
      clientCreatedAt: string;
      payload: Record<string, any>;
    }>
  ) {
    const results: Array<{
      clientOperationId: string;
      status: "synced" | "conflict" | "failed";
      conflictReason?: string;
      serverResult?: any;
    }> = [];

    for (const op of operations) {
      const existingOp = await DeliverySyncOperation.findOne({
        driverId: new mongoose.Types.ObjectId(user.userId),
        clientOperationId: op.clientOperationId,
      }).lean();

      if (existingOp) {
        results.push({
          clientOperationId: op.clientOperationId,
          status: (existingOp as any).status,
          conflictReason: (existingOp as any).conflictReason,
          serverResult: (existingOp as any).serverResult,
        });
        continue;
      }

      try {
        const dispatch = await Dispatch.findById(op.dispatchId).lean();
        if (!dispatch) {
          throw new Error("CONFLICT: Dispatch trip no longer exists on server");
        }
        if (String(dispatch.deliverymanId || "") !== String(user.userId)) {
          throw new Error("CONFLICT: Trip was reassigned to another driver while offline");
        }
        if (dispatch.status === "CANCELLED") {
          throw new Error("CONFLICT: Trip was cancelled on the server while offline");
        }

        if (op.orderId && (op.operationType === "stop_deliver" || op.operationType === "stop_fail")) {
          const stop = (dispatch.orders || []).find(
            (o: any) => String(o.orderId) === String(op.orderId)
          );
          if (stop && stop.status !== "pending") {
            throw new Error(
              `CONFLICT: Stop ${stop.orderNumber} already completed with status '${stop.status}'`
            );
          }
        }

        let serverResult: any = null;
        if (op.operationType === "trip_start") {
          const started = await this.startDriverTrip(
            user,
            op.dispatchId,
            op.payload.gps,
            op.clientOperationId
          );
          serverResult = { status: started.dispatch.status };
        } else if (op.operationType === "stop_proof") {
          const res = await this.submitStopProof(user, op.dispatchId, op.orderId, {
            ...(op.payload as any),
            clientOperationId: op.clientOperationId,
          });
          serverResult = res.proof;
        } else if (
          op.operationType === "stop_deliver" ||
          op.operationType === "stop_fail" ||
          op.operationType === "stop_collection" ||
          op.operationType === "stop_return" ||
          op.operationType === "stop_damage"
        ) {
          if (!op.orderId) throw new Error("orderId is required for stop operations");
          const updated = await this.executeDriverStopDelivery(user, op.dispatchId, op.orderId, {
            status: op.operationType === "stop_fail" ? "failed" : (op.payload.status || "delivered"),
            deliveredItems: op.payload.deliveredItems,
            cashCollected: op.payload.cashCollected,
            collectionIdempotencyKey: op.payload.collectionIdempotencyKey || op.idempotencyKey,
            failureReason: op.payload.failureReason,
            notes: op.payload.notes,
          });
          serverResult = { dispatchStatus: updated.status };
        }

        await DeliverySyncOperation.create({
          businessId: dispatch.businessId,
          driverId: new mongoose.Types.ObjectId(user.userId),
          dispatchId: new mongoose.Types.ObjectId(op.dispatchId),
          orderId: op.orderId ? new mongoose.Types.ObjectId(op.orderId) : undefined,
          clientOperationId: op.clientOperationId,
          idempotencyKey: op.idempotencyKey,
          operationType: op.operationType,
          payloadVersion: op.payloadVersion || 1,
          status: "synced",
          serverResult,
          clientCreatedAt: new Date(op.clientCreatedAt || Date.now()),
          processedAt: new Date(),
        });

        results.push({
          clientOperationId: op.clientOperationId,
          status: "synced",
          serverResult,
        });
      } catch (err: any) {
        const msg = err?.message || "Sync operation failed";
        const isConflict =
          msg.startsWith("CONFLICT:") ||
          msg.includes("already") ||
          msg.includes("exceeds") ||
          msg.includes("cancelled");
        const status = isConflict ? "conflict" : "failed";

        if (mongoose.Types.ObjectId.isValid(op.dispatchId) && user.businessId) {
          await DeliverySyncOperation.create({
            businessId: new mongoose.Types.ObjectId(user.businessId),
            driverId: new mongoose.Types.ObjectId(user.userId),
            dispatchId: new mongoose.Types.ObjectId(op.dispatchId),
            orderId: op.orderId ? new mongoose.Types.ObjectId(op.orderId) : undefined,
            clientOperationId: op.clientOperationId,
            idempotencyKey: op.idempotencyKey,
            operationType: op.operationType,
            payloadVersion: op.payloadVersion || 1,
            status,
            conflictReason: msg,
            clientCreatedAt: new Date(op.clientCreatedAt || Date.now()),
            processedAt: new Date(),
          }).catch(() => {});
        }

        results.push({
          clientOperationId: op.clientOperationId,
          status,
          conflictReason: msg,
        });
      }
    }

    return results;
  }

  static async getAuthorizedProof(
    user: TokenPayload,
    proofId: string,
    scopedDealershipId?: string
  ) {
    if (!mongoose.Types.ObjectId.isValid(proofId)) {
      throw new Error("Invalid proof ID");
    }

    let effectiveDealershipId = scopedDealershipId;
    if (!isMotherAdminRole(user.role)) {
      if (!effectiveDealershipId) {
        const ctx = await verifyDeliveryAuthContext(user);
        if (ctx.error) {
          const payload = await ctx.error.json().catch(() => null);
          throw new Error(
            `Access denied: ${payload?.error || payload?.message || "invalid dealership context"}`
          );
        }
        effectiveDealershipId = ctx.dealershipId;
      }
      if (!effectiveDealershipId) {
        throw new Error("Access denied: missing dealership context");
      }
    }

    const proof = (await DeliveryProof.findById(proofId).select("+dataUrl").lean()) as any;
    if (!proof) return null;

    if (user.businessId && String(proof.businessId) !== String(user.businessId)) {
      throw new Error("Cross-business proof access denied");
    }
    if (!isMotherAdminRole(user.role)) {
      if (!proof.dealershipId || String(proof.dealershipId) !== String(effectiveDealershipId)) {
        throw new Error("Cross-dealership proof access denied");
      }
    }
    if (isDriverRole(user.role) && String(proof.driverId) !== String(user.userId)) {
      throw new Error("Access denied: cannot view another driver's delivery proof");
    }
    return proof;
  }

  static async listDispatchProofsForAdmin(dispatchId: string) {
    if (!mongoose.Types.ObjectId.isValid(dispatchId)) return [];
    const proofs = await DeliveryProof.find({ dispatchId: new mongoose.Types.ObjectId(dispatchId) })
      .sort({ capturedAt: 1 })
      .lean();
    return (proofs as any[]).map((p) => ({
      _id: String(p._id),
      orderId: p.orderId ? String(p.orderId) : undefined,
      proofType: p.proofType,
      captureContext: p.captureContext,
      gps: p.gps,
      mimeType: p.mimeType,
      sizeBytes: p.sizeBytes,
      exceptionReason: p.exceptionReason,
      capturedAt: p.capturedAt,
    }));
  }
}
