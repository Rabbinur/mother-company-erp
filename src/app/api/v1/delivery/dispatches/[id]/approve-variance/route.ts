import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db/connect";
import { requireAuth } from "@/lib/auth/session";
import {
  authorizeDispatchAccess,
  DISPATCH_VARIANCE_APPROVE_ROLES,
} from "@/lib/auth/delivery-auth";
import { DispatchService } from "@/services/DispatchService";
import {
  successResponse,
  errorResponse,
  unauthorizedResponse,
} from "@/lib/utils/api-response";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await requireAuth(req);
  if (!user) return unauthorizedResponse();

  const { id } = await params;
  let body: any = {};
  try {
    body = await req.json();
  } catch {
    return errorResponse("Invalid JSON payload", 400);
  }

  if (!body.reason || !String(body.reason).trim()) {
    return errorResponse("Approval reason is required", 400);
  }

  await connectDB();

  const authError = await authorizeDispatchAccess(user, id, DISPATCH_VARIANCE_APPROVE_ROLES);
  if (authError) return authError;

  try {
    const dispatch = await DispatchService.approveDispatchVariance({
      dispatchId: id,
      actorId: user.userId,
      reason: String(body.reason),
    });
    return successResponse(dispatch, "Dispatch variance approved successfully");
  } catch (err: any) {
    return errorResponse(err.message || "Failed to approve dispatch variance", 400);
  }
}
