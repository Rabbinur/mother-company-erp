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

export async function GET(req: NextRequest) {
  const user = await requireAuth(req);
  if (!user) return unauthorizedResponse();

  if (
    user.role === "delivery_staff" ||
    user.role === "driver" ||
    !COST_PRICE_MANAGER_ROLES.includes(user.role)
  ) {
    return forbiddenResponse(
      `Role '${user.role}' is not authorized to view or manage historical order cost prices`
    );
  }

  await connectDB();

  const ctx = await verifyDeliveryAuthContext(user);
  if (ctx.error) return ctx.error;

  const sp = req.nextUrl.searchParams;
  const includeUpdated = sp.get("includeUpdated") === "true";
  const page = parseInt(sp.get("page") || "1", 10);
  const limit = parseInt(sp.get("limit") || "25", 10);
  const requestedDealershipId = sp.get("dealershipId") || undefined;

  if (ctx.dealershipId && requestedDealershipId && requestedDealershipId !== ctx.dealershipId) {
    return forbiddenResponse("Cross-dealership order cost price listing denied");
  }

  try {
    const result = await OrderService.listOrdersMissingCostPrice({
      businessId: user.businessId,
      dealershipId: ctx.dealershipId || requestedDealershipId,
      includeUpdated,
      page,
      limit,
    });
    return successResponse(result, "Orders retrieved for historical cost price management");
  } catch (err: any) {
    return errorResponse(err.message || "Failed to list orders", 500);
  }
}
