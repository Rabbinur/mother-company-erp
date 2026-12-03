import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db/connect";
import { authenticateFieldSales } from "@/lib/security/field-sales-auth";
import { getSessionUser } from "@/lib/auth/session";
import { DeliveryCollectionSyncService } from "@/services/delivery/DeliveryCollectionSyncService";
import {
  successResponse,
  errorResponse,
  unauthorizedResponse,
  forbiddenResponse,
} from "@/lib/utils/api-response";

const VERIFIER_ROLES = new Set(["admin", "manager", "accountant", "dealership_admin", "mother_admin"]);

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = authenticateFieldSales(req);
  const user = await getSessionUser(req);

  if (!auth.authenticated && !user) {
    return unauthorizedResponse("Unauthorized: Missing Field Sales API credentials or valid session");
  }

  if (user && !VERIFIER_ROLES.has(String(user.role || "").toLowerCase())) {
    return forbiddenResponse("Only authorized managers or accountants may verify collections.");
  }

  try {
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const verifierId = user?.userId || body.verifierId;
    const verifierRole = (user?.role || body.verifierRole || "").toLowerCase();

    if (!verifierId) {
      return errorResponse("verifierId is required to verify a collection.", 400);
    }

    if (verifierRole === "salesman" || verifierRole === "sales_staff" || verifierRole === "deliveryman") {
      return forbiddenResponse("Collectors cannot verify collections.");
    }

    await connectDB();
    const verified = await DeliveryCollectionSyncService.verifyCollection({
      collectionId: id,
      verifierId,
    });

    return successResponse(
      {
        collectionId: verified.collectionId,
        status: verified.status,
        amount: verified.amount,
        verifiedAt: verified.verifiedAt,
        verifiedBy: verified.verifiedBy ? String(verified.verifiedBy) : undefined,
      },
      "Collection verified and settled to ledger"
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to verify collection";
    return errorResponse(msg, 400);
  }
}
