import { NextRequest } from "next/server";
import { authenticateDriverRequest } from "@/lib/auth/driver-auth";
import { DeliveryManService } from "@/services/DeliveryManService";
import {
  successResponse,
  errorResponse,
  notFoundResponse,
} from "@/lib/utils/api-response";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  // Allow both assigned driver and authorized ERP managers to fetch private proofs
  const auth = await authenticateDriverRequest(req, true);
  if (auth.error) return auth.error;

  const { id } = await params;
  try {
    const proof = await DeliveryManService.getAuthorizedProof(
      auth.user,
      id,
      auth.scopedDealershipId
    );
    if (!proof) return notFoundResponse("Delivery proof not found");
    return successResponse(proof, "Delivery proof retrieved");
  } catch (err: any) {
    const msg = err.message || "Failed to fetch proof";
    return errorResponse(msg, msg.toLowerCase().includes("denied") ? 403 : 400);
  }
}
