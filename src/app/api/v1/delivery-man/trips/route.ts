import { NextRequest } from "next/server";
import { authenticateDriverRequest } from "@/lib/auth/driver-auth";
import { DeliveryManService } from "@/services/DeliveryManService";
import { successResponse, errorResponse } from "@/lib/utils/api-response";

export async function GET(req: NextRequest) {
  const auth = await authenticateDriverRequest(req);
  if (auth.error) return auth.error;

  const sp = req.nextUrl.searchParams;
  try {
    const trips = await DeliveryManService.listDriverTrips(auth.user, {
      status: sp.get("status") || undefined,
      limit: parseInt(sp.get("limit") || "25", 10),
      scopedDealershipId: auth.scopedDealershipId,
    });
    return successResponse(trips, "Assigned trips retrieved");
  } catch (err: any) {
    return errorResponse(err.message || "Failed to list trips", 500);
  }
}
