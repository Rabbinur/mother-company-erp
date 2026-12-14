import { NextRequest } from "next/server";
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

export async function GET(req: NextRequest) {
  const user = await requireAuth(req);
  if (!user) return unauthorizedResponse();

  if (!DISPATCH_MANAGER_ROLES.includes(user.role)) {
    return forbiddenResponse(`Role '${user.role}' cannot view assignable vehicles`);
  }

  const businessId = user.businessId;
  if (!businessId) return errorResponse("Business context required", 400);

  await connectDB();
  const ctx = await verifyDeliveryAuthContext(user);
  if (ctx.error) return ctx.error;

  const requestedDealershipId = req.nextUrl.searchParams.get("dealershipId") || undefined;
  if (ctx.dealershipId && requestedDealershipId && requestedDealershipId !== ctx.dealershipId) {
    return forbiddenResponse("Cross-dealership vehicle lookup denied");
  }

  try {
    const vehicles = await OrderPlanningService.getAvailableVehicles({
      businessId,
      dealershipId: ctx.dealershipId || requestedDealershipId,
    });
    return successResponse(vehicles, "Assignable vehicles retrieved");
  } catch (err: any) {
    return errorResponse(err.message || "Failed to load vehicles", 500);
  }
}
