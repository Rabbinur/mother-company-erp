import { NextRequest } from "next/server";
import { authenticateDriverRequest } from "@/lib/auth/driver-auth";
import { DeliveryManService } from "@/services/DeliveryManService";
import { successResponse, errorResponse } from "@/lib/utils/api-response";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await authenticateDriverRequest(req, false, "write");
  if (auth.error) return auth.error;

  const { id } = await params;
  try {
    const summary = await DeliveryManService.completeDriverTrip(auth.user, id);
    return successResponse(summary, "Trip submitted for manager reconciliation");
  } catch (err: any) {
    const msg = err.message || "Failed to complete trip";
    return errorResponse(msg, msg.toLowerCase().includes("denied") ? 403 : 400);
  }
}
