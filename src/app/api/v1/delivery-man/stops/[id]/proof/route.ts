import { NextRequest } from "next/server";
import { z } from "zod";
import { authenticateDriverRequest } from "@/lib/auth/driver-auth";
import { DeliveryManService } from "@/services/DeliveryManService";
import { successResponse, errorResponse } from "@/lib/utils/api-response";

const ProofSchema = z.object({
  dispatchId: z.string().min(1),
  proofType: z.enum(["gps", "signature", "photo"]),
  captureContext: z
    .enum(["trip_start", "stop_delivery", "return_report", "damage_report"])
    .optional(),
  gps: z
    .object({
      latitude: z.number(),
      longitude: z.number(),
      accuracyMeters: z.number().optional(),
    })
    .optional(),
  dataUrl: z.string().optional(),
  mimeType: z.string().optional(),
  exceptionReason: z.string().max(500).optional(),
  clientOperationId: z.string().max(160).optional(),
  capturedAt: z.string().optional(),
});

const MAX_PROOF_REQUEST_BYTES = 3_500_000;

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await authenticateDriverRequest(req, false, "proof");
  if (auth.error) return auth.error;

  const contentLength = Number(req.headers.get("content-length") || 0);
  if (contentLength > MAX_PROOF_REQUEST_BYTES) {
    return errorResponse("Proof payload exceeds maximum request size (3.5 MB)", 413, null, "PAYLOAD_TOO_LARGE");
  }

  const { id: orderId } = await params;
  let body: unknown;
  try {
    const rawBody = await req.text();
    if (Buffer.byteLength(rawBody, "utf8") > MAX_PROOF_REQUEST_BYTES) {
      return errorResponse("Proof payload exceeds maximum request size (3.5 MB)", 413, null, "PAYLOAD_TOO_LARGE");
    }
    body = JSON.parse(rawBody);
  } catch {
    return errorResponse("Invalid JSON payload", 400);
  }

  const parsed = ProofSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(parsed.error.issues[0]?.message || "Invalid proof payload", 400);
  }

  try {
    const res = await DeliveryManService.submitStopProof(
      auth.user,
      parsed.data.dispatchId,
      orderId,
      parsed.data
    );
    return successResponse(
      res.proof,
      res.idempotentReplay ? "Proof already recorded" : "Delivery proof saved",
      undefined,
      res.idempotentReplay ? 200 : 201
    );
  } catch (err: any) {
    const msg = err.message || "Failed to save delivery proof";
    return errorResponse(msg, msg.toLowerCase().includes("denied") ? 403 : 400);
  }
}
