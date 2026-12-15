import { NextRequest } from "next/server";
import { authenticateDriverRequest } from "@/lib/auth/driver-auth";
import { DeliveryManService } from "@/services/DeliveryManService";
import { successResponse, errorResponse } from "@/lib/utils/api-response";

export async function GET(req: NextRequest) {
  const auth = await authenticateDriverRequest(req);
  if (auth.error) return auth.error;

  try {
    const data = await DeliveryManService.bootstrapSync(
      auth.user,
      auth.scopedDealershipId
    );
    return successResponse(data, "Offline bootstrap snapshot ready");
  } catch (err: any) {
    return errorResponse(err.message || "Failed to bootstrap driver sync", 500);
  }
}
