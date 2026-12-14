import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db/connect";
import { requireAuth } from "@/lib/auth/session";
import {
  authorizeDispatchAccess,
  DISPATCH_MANAGER_ROLES,
} from "@/lib/auth/delivery-auth";
import { DispatchService } from "@/services/DispatchService";
import {
  successResponse,
  errorResponse,
  unauthorizedResponse,
} from "@/lib/utils/api-response";

const ReassignSchema = z.object({
  deliverymanId: z.string().min(1).optional(),
  vehicleId: z.string().min(1).optional(),
  plannedDeliveryDate: z.string().optional(),
  deliveryArea: z.string().trim().min(1).optional(),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await requireAuth(req);
  if (!user) return unauthorizedResponse();

  const { id } = await params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return errorResponse("Invalid JSON payload", 400);
  }

  const parsed = ReassignSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(parsed.error.issues[0]?.message || "Invalid reassignment payload", 400);
  }

  await connectDB();
  const authError = await authorizeDispatchAccess(user, id, DISPATCH_MANAGER_ROLES);
  if (authError) return authError;

  try {
    const updated = await DispatchService.reassignUnstartedDispatch({
      dispatchId: id,
      deliverymanId: parsed.data.deliverymanId,
      vehicleId: parsed.data.vehicleId,
      plannedDeliveryDate: parsed.data.plannedDeliveryDate
        ? new Date(parsed.data.plannedDeliveryDate)
        : undefined,
      deliveryArea: parsed.data.deliveryArea,
      actorId: user.userId,
    });
    return successResponse(updated, "Dispatch trip reassigned successfully");
  } catch (err: any) {
    const msg = err.message || "Failed to reassign dispatch trip";
    return errorResponse(msg, msg.toLowerCase().includes("denied") ? 403 : 400);
  }
}
