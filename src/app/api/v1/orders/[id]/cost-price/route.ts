import mongoose from "mongoose";
import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db/connect";
import { requireAuth } from "@/lib/auth/session";
import {
  MOTHER_ADMIN_ROLES,
  verifyDeliveryAuthContext,
} from "@/lib/auth/delivery-auth";
import { OrderService } from "@/services/OrderService";
import {
  successResponse,
  errorResponse,
  unauthorizedResponse,
  forbiddenResponse,
} from "@/lib/utils/api-response";

const COST_PRICE_MANAGER_ROLES = [
  ...MOTHER_ADMIN_ROLES,
  "dealership_admin",
  "manager",
  "accountant",
  "purchase_manager",
  "operations_manager",
];

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await requireAuth(req);
  if (!user) return unauthorizedResponse();

  if (
    user.role === "delivery_staff" ||
    user.role === "driver" ||
    !COST_PRICE_MANAGER_ROLES.includes(user.role)
  ) {
    return forbiddenResponse(
      `Role '${user.role}' is not authorized to update historical order cost prices`
    );
  }

  const { id } = await params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return errorResponse("Invalid order ID", 400);
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return errorResponse("Invalid JSON payload", 400);
  }

  const orderItemId = body.orderItemId || body.variantId || body.sku;
  if (!orderItemId || body.newCostPrice === undefined || !body.reason) {
    return errorResponse(
      "orderItemId (or variantId/sku), newCostPrice, and reason are required",
      400
    );
  }

  await connectDB();

  const ctx = await verifyDeliveryAuthContext(user);
  if (ctx.error) return ctx.error;

  try {
    const result = await OrderService.updateHistoricalOrderItemCostPrice({
      orderId: id,
      orderItemId: String(orderItemId),
      newCostPrice: Number(body.newCostPrice),
      reason: String(body.reason),
      actorId: user.userId,
      businessId: user.businessId,
      scopedDealershipId: ctx.dealershipId,
      idempotencyKey: body.idempotencyKey ? String(body.idempotencyKey) : undefined,
    });

    return successResponse(
      result.order,
      result.idempotentReplay
        ? "Historical order costPrice already recorded (idempotent replay)"
        : "Historical order item costPrice updated successfully"
    );
  } catch (err: any) {
    const msg = err.message || "Failed to update historical order costPrice";
    const status = msg.toLowerCase().includes("denied") ? 403 : 400;
    return errorResponse(msg, status);
  }
}
