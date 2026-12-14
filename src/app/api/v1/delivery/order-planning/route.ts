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
    return forbiddenResponse(`Role '${user.role}' is not authorized for order planning`);
  }

  const businessId = user.businessId;
  if (!businessId) return errorResponse("Business context required", 400);

  await connectDB();
  const ctx = await verifyDeliveryAuthContext(user);
  if (ctx.error) return ctx.error;

  const sp = req.nextUrl.searchParams;
  const requestedDealershipId = sp.get("dealershipId") || undefined;
  if (ctx.dealershipId && requestedDealershipId && requestedDealershipId !== ctx.dealershipId) {
    return forbiddenResponse("Cross-dealership order planning access denied");
  }

  try {
    const result = await OrderPlanningService.getOrderPool({
      businessId,
      dealershipId: ctx.dealershipId || requestedDealershipId,
      deliveryArea: sp.get("deliveryArea") || undefined,
      dateFrom: sp.get("dateFrom") || undefined,
      dateTo: sp.get("dateTo") || undefined,
      customerId: sp.get("customerId") || undefined,
      orderStatus: sp.get("orderStatus") || undefined,
      paymentStatus: sp.get("paymentStatus") || undefined,
      source: sp.get("source") || undefined,
      stockAvailable: (sp.get("stockAvailable") as any) || "all",
      planningStatus: (sp.get("planningStatus") as any) || "eligible",
      search: sp.get("search") || undefined,
      page: parseInt(sp.get("page") || "1", 10),
      limit: parseInt(sp.get("limit") || "25", 10),
    });
    return successResponse(result, "Order planning pool retrieved successfully");
  } catch (err: any) {
    return errorResponse(err.message || "Failed to load order planning pool", 500);
  }
}
