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
  let body: any = {};
  try {
    body = await req.json();
  } catch {
    // optional body
  }

  try {
    const res = await DeliveryManService.startDriverTrip(
      auth.user,
      id,
      body.gps,
      body.clientOperationId
    );
    return successResponse(
      res.dispatch,
      res.idempotentReplay ? "Trip already started" : "Trip started successfully"
    );
  } catch (err: any) {
    const msg = err.message || "Failed to start trip";
    return errorResponse(msg, msg.toLowerCase().includes("denied") ? 403 : 400);
  }
}
