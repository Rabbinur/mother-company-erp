import { NextRequest } from "next/server";
import { authenticateDriverRequest } from "@/lib/auth/driver-auth";
import { DeliveryManService } from "@/services/DeliveryManService";
import { successResponse, errorResponse } from "@/lib/utils/api-response";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await authenticateDriverRequest(req);
  if (auth.error) return auth.error;

  const { id } = await params;
  try {
    const details = await DeliveryManService.getDriverTripDetails(auth.user, id);
    return successResponse(details, "Trip details retrieved");
  } catch (err: any) {
    const msg = err.message || "Failed to load trip details";
    return errorResponse(msg, msg.toLowerCase().includes("denied") ? 403 : 404);
  }
}
