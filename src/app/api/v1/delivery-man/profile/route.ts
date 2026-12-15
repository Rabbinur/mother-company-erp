import { NextRequest } from "next/server";
import { authenticateDriverRequest } from "@/lib/auth/driver-auth";
import { DeliveryManService } from "@/services/DeliveryManService";
import { successResponse, errorResponse } from "@/lib/utils/api-response";

export async function GET(req: NextRequest) {
  const auth = await authenticateDriverRequest(req);
  if (auth.error) return auth.error;

  try {
    const profile = await DeliveryManService.getDriverProfile(auth.user);
    return successResponse(profile, "Driver profile retrieved");
  } catch (err: any) {
    return errorResponse(err.message || "Failed to load driver profile", 403);
  }
}
