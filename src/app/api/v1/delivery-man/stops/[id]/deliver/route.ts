import { NextRequest } from "next/server";
import { z } from "zod";
import { authenticateDriverRequest } from "@/lib/auth/driver-auth";
import { DeliveryManService } from "@/services/DeliveryManService";
import { successResponse, errorResponse } from "@/lib/utils/api-response";

const DeliverSchema = z.object({
  dispatchId: z.string().min(1),
  status: z.enum(["delivered", "partially_delivered"]).default("delivered"),
  deliveredItems: z
    .array(
      z.object({
        variantId: z.string().min(1),
        deliveredQuantity: z.number().min(0),
        returnedQuantity: z.number().min(0).optional(),
        damagedQuantity: z.number().min(0).optional(),
        returnReason: z.string().optional(),
        condition: z.enum(["good", "damaged"]).optional(),
      })
    )
    .optional(),
  cashCollected: z.number().min(0).optional(),
  collectionIdempotencyKey: z.string().optional(),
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

  const parsed = DeliverSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(parsed.error.issues[0]?.message || "Invalid delivery payload", 400);
  }

  try {
    const updated = await DeliveryManService.executeDriverStopDelivery(
      auth.user,
      parsed.data.dispatchId,
      orderId,
      parsed.data
    );
    return successResponse(updated, "Stop delivery recorded successfully");
  } catch (err: any) {
    const msg = err.message || "Failed to record stop delivery";
    return errorResponse(msg, msg.toLowerCase().includes("denied") ? 403 : 400);
  }
}
