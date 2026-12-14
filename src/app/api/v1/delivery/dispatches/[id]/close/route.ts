import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db/connect";
import { requireAuth } from "@/lib/auth/session";
import {
  authorizeDispatchAccess,
  DISPATCH_CLOSE_ROLES,
  DISPATCH_VARIANCE_APPROVE_ROLES,
} from "@/lib/auth/delivery-auth";
import { DispatchService } from "@/services/DispatchService";
import {
  successResponse,
  errorResponse,
  unauthorizedResponse,
  forbiddenResponse,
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
    // optional body
  }

  await connectDB();

  const authError = await authorizeDispatchAccess(user, id, DISPATCH_CLOSE_ROLES);
  if (authError) return authError;

  if (body.approveVariance === true && !DISPATCH_VARIANCE_APPROVE_ROLES.includes(user.role)) {
    return forbiddenResponse(`Role '${user.role}' is not authorized to approve cash or stock variance`);
  }

  try {
    const dispatch = await DispatchService.closeAndReconcileDispatch({
      dispatchId: id,
      cashDeposited: Number(body.cashDeposited || 0),
      notes: body.notes,
      approveVariance: body.approveVariance === true,
      varianceApprovalReason: body.varianceApprovalReason,
      actorId: user.userId,
    });
    return successResponse(dispatch, "Dispatch trip reconciled and closed successfully");
  } catch (err: any) {
    return errorResponse(err.message || "Failed to close and reconcile dispatch", 400);
  }
}
