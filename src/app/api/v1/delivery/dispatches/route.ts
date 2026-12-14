import mongoose from "mongoose";
import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db/connect";
import { requireAuth } from "@/lib/auth/session";
import {
  DISPATCH_MANAGER_ROLES,
  verifyDeliveryAuthContext,
} from "@/lib/auth/delivery-auth";
import { Order } from "@/models/Order";
import { DispatchService } from "@/services/DispatchService";
import {
  successResponse,
  errorResponse,
  unauthorizedResponse,
  forbiddenResponse,
} from "@/lib/utils/api-response";

export async function GET(req: NextRequest) {
  const user = await requireAuth(req);
  if (!user) return unauthorizedResponse();

  const businessId = user.businessId;
  if (!businessId) return errorResponse("Business context required", 400);

  const url = req.nextUrl;
  const status = url.searchParams.get("status") || undefined;
  let deliverymanId = url.searchParams.get("deliverymanId") || undefined;
  const vehicleId = url.searchParams.get("vehicleId") || undefined;
  const deliveryArea = url.searchParams.get("deliveryArea") || undefined;
  const dateFrom = url.searchParams.get("dateFrom") || undefined;
  const dateTo = url.searchParams.get("dateTo") || undefined;
  await connectDB();

  const requestedDealershipId = url.searchParams.get("dealershipId") || undefined;
  const ctx = await verifyDeliveryAuthContext(user);
  if (ctx.error) return ctx.error;
  const scopedDealershipId = ctx.dealershipId;

  if (!scopedDealershipId && user.role === "dealership_admin") {
    return forbiddenResponse("Dealership administrator account has no assigned dealership");
  }
  if (scopedDealershipId && requestedDealershipId && requestedDealershipId !== scopedDealershipId) {
    return forbiddenResponse("Cross-dealership dispatch listing denied");
  }

  if (user.role === "delivery_staff" || user.role === "driver") {
    deliverymanId = user.userId;
  }

  const dealershipId = scopedDealershipId || requestedDealershipId;
  const page = parseInt(url.searchParams.get("page") || "1", 10);
  const limit = parseInt(url.searchParams.get("limit") || "20", 10);

  try {
    const result = await DispatchService.listDispatches({
      businessId,
      dealershipId,
      status,
      deliverymanId,
      vehicleId,
      deliveryArea,
      dateFrom,
      dateTo,
      page,
      limit,
    });
    return successResponse(result, "Dispatches retrieved successfully");
  } catch (err: any) {
    return errorResponse(err.message || "Failed to list dispatches", 500);
  }
}

export async function POST(req: NextRequest) {
  const user = await requireAuth(req);
  if (!user) return unauthorizedResponse();

  if (!DISPATCH_MANAGER_ROLES.includes(user.role)) {
    return forbiddenResponse(`Role '${user.role}' cannot create dispatch trips`);
  }

  const businessId = user.businessId;
  if (!businessId) return errorResponse("Business context required", 400);

  let body: any;
  try {
    body = await req.json();
  } catch {
    return errorResponse("Invalid JSON payload", 400);
  }

  if (!body.warehouseId || !body.orderIds || !Array.isArray(body.orderIds) || body.orderIds.length === 0) {
    return errorResponse("warehouseId and non-empty orderIds array are required", 400);
  }

  await connectDB();

  const ctx = await verifyDeliveryAuthContext(user);
  if (ctx.error) return ctx.error;
  const scopedDealershipId = ctx.dealershipId;
  if (!scopedDealershipId && user.role === "dealership_admin") {
    return forbiddenResponse("Dealership administrator account has no assigned dealership");
  }
  if (scopedDealershipId) {
    const orderObjIds = body.orderIds
      .filter((id: unknown) => mongoose.Types.ObjectId.isValid(String(id)))
      .map((id: unknown) => new mongoose.Types.ObjectId(String(id)));
    if (orderObjIds.length !== body.orderIds.length) {
      return errorResponse("One or more orderIds are invalid", 400);
    }
    const orders = await Order.find({ _id: { $in: orderObjIds } })
      .select("businessId dealershipId")
      .lean();
    const unauthorizedOrder = orders.find(
      (o: any) =>
        String(o.businessId) !== String(businessId) ||
        String(o.dealershipId || "") !== scopedDealershipId
    );
    if (unauthorizedOrder) {
      return forbiddenResponse("Cross-dealership order dispatch denied");
    }
  }

  try {
    const dispatch = await DispatchService.createDispatch({
      businessId,
      warehouseId: body.warehouseId,
      orderIds: body.orderIds,
      vehicleId: body.vehicleId,
      deliverymanId: body.deliverymanId,
      tripDate: body.tripDate ? new Date(body.tripDate) : undefined,
      actorId: user.userId,
    });

    return successResponse(dispatch, "Dispatch trip created successfully", undefined, 201);
  } catch (err: any) {
    return errorResponse(err.message || "Failed to create dispatch", 400);
  }
}
