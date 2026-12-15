import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db/connect";
import { requireAuth } from "@/lib/auth/session";
import {
  authorizeDispatchAccess,
  DISPATCH_FIELD_ROLES,
  verifyDeliveryAuthContext,
} from "@/lib/auth/delivery-auth";
import { DispatchService } from "@/services/DispatchService";
import { DeliveryManService } from "@/services/DeliveryManService";
import {
  successResponse,
  errorResponse,
  unauthorizedResponse,
  notFoundResponse,
} from "@/lib/utils/api-response";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await requireAuth(req);
  if (!user) return unauthorizedResponse();

  const { id } = await params;
  await connectDB();

  const authError = await authorizeDispatchAccess(user, id, DISPATCH_FIELD_ROLES);
  if (authError) return authError;

  const ctx = await verifyDeliveryAuthContext(user);
  if (ctx.error) return ctx.error;

  try {
    const dispatch = await DispatchService.getDispatchDetails(id, {
      role: user.role,
      permissions: user.permissions,
      dealershipId: ctx.dealershipId,
      userId: user.userId,
    });

    if (!dispatch) return notFoundResponse("Dispatch not found");

    const proofs = await DeliveryManService.listDispatchProofsForAdmin(id);
    return successResponse({ ...dispatch, proofs }, "Dispatch details retrieved successfully");
  } catch (err: any) {
    return errorResponse(err.message || "Failed to fetch dispatch details", 403);
  }
}
