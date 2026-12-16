import { NextRequest } from "next/server";
import { z } from "zod";
import { authenticateDriverRequest } from "@/lib/auth/driver-auth";
import { DeliveryManService } from "@/services/DeliveryManService";
import { successResponse, errorResponse } from "@/lib/utils/api-response";

const SyncPushSchema = z.object({
  operations: z
    .array(
      z.object({
        clientOperationId: z.string().min(1).max(160),
        idempotencyKey: z.string().min(1).max(160),
        operationType: z.enum([
          "trip_start",
          "stop_deliver",
          "stop_fail",
          "stop_proof",
          "stop_collection",
          "stop_return",
          "stop_damage",
        ]),
        dispatchId: z.string().min(1),
        orderId: z.string().optional(),
        payloadVersion: z.number().optional(),
        clientCreatedAt: z.string().min(1),
        payload: z.record(z.string(), z.any()),
      })
    )
    .min(1)
    .max(50),
});

const MAX_SYNC_BATCH_BYTES = 3_800_000; // Safe margin below Vercel 4.5 MB serverless payload limit

export async function POST(req: NextRequest) {
  const auth = await authenticateDriverRequest(req, false, "sync");
  if (auth.error) return auth.error;

  const contentLength = Number(req.headers.get("content-length") || 0);
  if (contentLength > MAX_SYNC_BATCH_BYTES) {
    return errorResponse(
      "Sync batch payload exceeds maximum safe limit (3.8 MB). Retry in smaller batches.",
      413,
      null,
      "PAYLOAD_TOO_LARGE"
    );
  }

  let body: unknown;
  try {
    const rawBody = await req.text();
    if (Buffer.byteLength(rawBody, "utf8") > MAX_SYNC_BATCH_BYTES) {
      return errorResponse(
        "Sync batch payload exceeds maximum safe limit (3.8 MB). Retry in smaller batches.",
        413,
        null,
        "PAYLOAD_TOO_LARGE"
      );
    }
    body = JSON.parse(rawBody);
  } catch {
    return errorResponse("Invalid JSON payload", 400);
  }

  const parsed = SyncPushSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(parsed.error.issues[0]?.message || "Invalid sync push payload", 400);
  }

  try {
    const results = await DeliveryManService.pushSyncOperations(
      auth.user,
      parsed.data.operations
    );
    return successResponse({ results }, "Offline operations processed");
  } catch (err: any) {
    return errorResponse(err.message || "Sync push failed", 500);
  }
}
