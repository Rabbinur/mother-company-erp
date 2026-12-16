import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db/connect";
import { requireAuth } from "@/lib/auth/session";
import {
  DISPATCH_FIELD_ROLES,
  verifyDeliveryAuthContext,
} from "@/lib/auth/delivery-auth";
import { isDriverRole } from "@/services/DeliveryManService";
import type { TokenPayload } from "@/lib/auth/jwt";
import { unauthorizedResponse, forbiddenResponse } from "@/lib/utils/api-response";
import {
  consumeRateLimit,
  DELIVERY_RATE_POLICIES,
  rateLimitErrorResponse,
  type DeliveryRateTier,
} from "@/lib/security/rate-limit";

export async function authenticateDriverRequest(
  req: NextRequest,
  allowManagers = false,
  rateTier: DeliveryRateTier = "read"
): Promise<
  | { user: TokenPayload; scopedDealershipId?: string; error?: never }
  | { user?: never; scopedDealershipId?: never; error: NextResponse }
> {
  const user = await requireAuth(req);
  if (!user) return { error: unauthorizedResponse() };

  const allowed = allowManagers
    ? DISPATCH_FIELD_ROLES.includes(user.role)
    : isDriverRole(user.role);

  if (!allowed) {
    return {
      error: forbiddenResponse(`Role '${user.role}' is not authorized for Delivery Man PWA`),
    };
  }

  await connectDB();
  const ctx = await verifyDeliveryAuthContext(user);
  if (ctx.error) return { error: ctx.error };

  const tenantKey = `${user.businessId || "nobiz"}:${ctx.dealershipId || "mother"}:${user.userId}`;
  const decision = await consumeRateLimit(tenantKey, DELIVERY_RATE_POLICIES[rateTier]);
  if (!decision.allowed) {
    return {
      error: rateLimitErrorResponse(
        decision,
        "Too many delivery requests. Please wait a moment and retry."
      ),
    };
  }

  return { user, scopedDealershipId: ctx.dealershipId };
}
