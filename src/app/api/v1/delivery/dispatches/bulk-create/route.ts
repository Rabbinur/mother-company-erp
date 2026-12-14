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

const BulkCreateTripSchema = z.object({
  dealershipId: z.string().min(1),
  deliveryArea: z.string().trim().min(1).max(120),
  plannedDeliveryDate: z.string().min(1),
  deliverymanId: z.string().min(1),
  vehicleId: z.string().min(1),
  orderIds: z.array(z.string().min(1)).min(1),
  notes: z.string().max(1000).optional(),
  idempotencyKey: z.string().trim().min(1).max(160).optional(),
});

export async function POST(req: NextRequest) {
  const user = await requireAuth(req);
  if (!user) return unauthorizedResponse();

  if (!DISPATCH_MANAGER_ROLES.includes(user.role)) {
    return forbiddenResponse(`Role '${user.role}' cannot create bulk delivery trips`);
  }

  const businessId = user.businessId;
  if (!businessId) return errorResponse("Business context required", 400);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return errorResponse("Invalid JSON payload", 400);
  }

  const parsed = BulkCreateTripSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(parsed.error.issues[0]?.message || "Invalid bulk trip request", 400);
  }

  const plannedDate = new Date(parsed.data.plannedDeliveryDate);
  if (Number.isNaN(plannedDate.getTime())) {
    return errorResponse("Invalid plannedDeliveryDate", 400);
  }

  await connectDB();
  const ctx = await verifyDeliveryAuthContext(user);
  if (ctx.error) return ctx.error;

  const authoritativeDealershipId = ctx.dealershipId || parsed.data.dealershipId;
  if (ctx.dealershipId && parsed.data.dealershipId !== ctx.dealershipId) {
    return forbiddenResponse("Cross-dealership bulk trip creation denied");
  }

  try {
    const result = await OrderPlanningService.bulkCreateTrip({
      businessId,
      dealershipId: authoritativeDealershipId,
      deliveryArea: parsed.data.deliveryArea,
      plannedDeliveryDate: plannedDate,
      deliverymanId: parsed.data.deliverymanId,
      vehicleId: parsed.data.vehicleId,
      orderIds: parsed.data.orderIds,
      notes: parsed.data.notes,
      idempotencyKey: parsed.data.idempotencyKey,
      actorId: user.userId,
      scopedDealershipId: ctx.dealershipId,
    });

    return successResponse(
      result.dispatch,
      result.idempotentReplay
        ? "Trip already created (idempotent replay)"
        : "Area-wise delivery trip created and orders assigned atomically",
      undefined,
      result.idempotentReplay ? 200 : 201
    );
  } catch (err: any) {
    const msg = err.message || "Failed to create bulk delivery trip";
    const status = msg.toLowerCase().includes("denied") ? 403 : 400;
    return errorResponse(msg, status);
  }
}
