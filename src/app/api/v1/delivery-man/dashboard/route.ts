import { NextRequest } from "next/server";
import { authenticateDriverRequest } from "@/lib/auth/driver-auth";
import { DeliveryManService } from "@/services/DeliveryManService";
import { successResponse, errorResponse } from "@/lib/utils/api-response";

export async function GET(req: NextRequest) {
  const auth = await authenticateDriverRequest(req);
  if (auth.error) return auth.error;

  try {
    const dashboard = await DeliveryManService.getDriverDashboard(
      auth.user,
      auth.scopedDealershipId
    );
    return successResponse(dashboard, "Driver dashboard retrieved");
  } catch (err: any) {
    return errorResponse(err.message || "Failed to load dashboard", 500);
  }
}
