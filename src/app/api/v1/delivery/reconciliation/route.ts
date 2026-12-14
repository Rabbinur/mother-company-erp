import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db/connect";
import { requireAuth } from "@/lib/auth/session";
import { DISPATCH_FIELD_ROLES, verifyDeliveryAuthContext } from "@/lib/auth/delivery-auth";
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

  if (!DISPATCH_FIELD_ROLES.includes(user.role)) {
    return forbiddenResponse(`Role '${user.role}' cannot access delivery reconciliation`);
  }

  const businessId = user.businessId;
  if (!businessId) return errorResponse("Business context required", 400);

  await connectDB();

  const ctx = await verifyDeliveryAuthContext(user);
  if (ctx.error) return ctx.error;

  const url = req.nextUrl;
  const requestedDeliverymanId = url.searchParams.get("deliverymanId");
  if (
    (user.role === "delivery_staff" || user.role === "driver") &&
    requestedDeliverymanId &&
    requestedDeliverymanId !== user.userId
  ) {
    return forbiddenResponse("Drivers can only view their own reconciliation sheet");
  }

  const deliverymanId =
    user.role === "delivery_staff" || user.role === "driver"
      ? user.userId
      : requestedDeliverymanId || user.userId;
  const tripDate = url.searchParams.get("date") || undefined;

  try {
    const sheet = await DispatchService.getDeliverymanDailyStockSheet({
      deliverymanId,
      tripDate,
      businessId,
    });
    return successResponse(sheet, "Deliveryman daily stock reconciliation sheet retrieved");
  } catch (err: any) {
    return errorResponse(err.message || "Failed to retrieve stock sheet", 500);
  }
}
