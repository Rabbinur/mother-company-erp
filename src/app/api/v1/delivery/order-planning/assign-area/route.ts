import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db/connect";
import { requireAuth } from "@/lib/auth/session";
import {
  DISPATCH_MANAGER_ROLES,
  verifyDeliveryAuthContext,
} from "@/lib/auth/delivery-auth";
import { OrderPlanningService } from "@/services/OrderPlanningService";
import {
  successResponse,
  errorResponse,
  unauthorizedResponse,
  forbiddenResponse,
} from "@/lib/utils/api-response";

const AssignAreaSchema = z.object({
  orderId: z.string().min(1),
  deliveryArea: z.string().trim().min(1).max(120),
  updateCustomerArea: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  const user = await requireAuth(req);
  if (!user) return unauthorizedResponse();

  if (!DISPATCH_MANAGER_ROLES.includes(user.role)) {
    return forbiddenResponse(`Role '${user.role}' cannot assign order delivery areas`);
  }

  const businessId = user.businessId;
  if (!businessId) return errorResponse("Business context required", 400);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return errorResponse("Invalid JSON payload", 400);
  }

  const parsed = AssignAreaSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(parsed.error.issues[0]?.message || "Invalid input", 400);
  }

  await connectDB();
  const ctx = await verifyDeliveryAuthContext(user);
  if (ctx.error) return ctx.error;

  try {
    const updated = await OrderPlanningService.assignOrderDeliveryArea({
      orderId: parsed.data.orderId,
      deliveryArea: parsed.data.deliveryArea,
      updateCustomerArea: parsed.data.updateCustomerArea,
      actorId: user.userId,
      businessId,
      scopedDealershipId: ctx.dealershipId,
    });
    return successResponse(updated, "Order delivery area updated");
  } catch (err: any) {
    const msg = err.message || "Failed to assign delivery area";
    return errorResponse(msg, msg.toLowerCase().includes("denied") ? 403 : 400);
  }
}
