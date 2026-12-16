import { NextRequest } from "next/server";
import { z } from "zod";
import { authenticateDriverRequest } from "@/lib/auth/driver-auth";
import { DeliveryManService } from "@/services/DeliveryManService";
import { successResponse, errorResponse } from "@/lib/utils/api-response";

const FailSchema = z.object({
  dispatchId: z.string().min(1),
  failureReason: z.string().trim().min(1),
  notes: z.string().max(1000).optional(),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await authenticateDriverRequest(req, false, "write");
  if (auth.error) return auth.error;

  const { id: orderId } = await params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return errorResponse("Invalid JSON payload", 400);
  }

  const parsed = FailSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(parsed.error.issues[0]?.message || "Invalid failure payload", 400);
  }

  try {
    const updated = await DeliveryManService.executeDriverStopDelivery(
      auth.user,
      parsed.data.dispatchId,
      orderId,
      {
        status: "failed",
        failureReason: parsed.data.failureReason,
        notes: parsed.data.notes,
      }
    );
    return successResponse(updated, "Failed delivery recorded");
  } catch (err: any) {
    const msg = err.message || "Failed to record failed delivery";
    return errorResponse(msg, msg.toLowerCase().includes("denied") ? 403 : 400);
  }
}
