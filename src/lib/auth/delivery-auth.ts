import mongoose from "mongoose";
import { NextResponse } from "next/server";
import type { TokenPayload } from "./jwt";
import { Dispatch } from "@/models/Dispatch";
import { User } from "@/models/User";
import { DealershipMembership } from "@/models/DealershipMembership";
import { errorResponse, forbiddenResponse, notFoundResponse, unauthorizedResponse } from "@/lib/utils/api-response";

export const MOTHER_ADMIN_ROLES = ["super_admin", "owner", "admin", "mother_admin"];

export const DISPATCH_MANAGER_ROLES = [
  ...MOTHER_ADMIN_ROLES,
  "dealership_admin",
  "manager",
  "warehouse_staff",
  "operations_manager",
];

export const DISPATCH_CLOSE_ROLES = [
  ...MOTHER_ADMIN_ROLES,
  "dealership_admin",
  "manager",
  "accountant",
  "operations_manager",
];

export const DISPATCH_VARIANCE_APPROVE_ROLES = [
  ...MOTHER_ADMIN_ROLES,
  "dealership_admin",
  "manager",
  "accountant",
  "operations_manager",
];

export const DISPATCH_FIELD_ROLES = [
  ...DISPATCH_MANAGER_ROLES,
  "delivery_staff",
  "driver",
];

export function isMotherAdminRole(role?: string): boolean {
  return Boolean(role && MOTHER_ADMIN_ROLES.includes(role));
}

export function getUserScopedDealershipId(user: TokenPayload): string | undefined {
  if (isMotherAdminRole(user.role)) return undefined;
  const dId = user.dealershipId || user.activeDealershipId;
  return dId ? String(dId) : undefined;
}

export async function verifyDeliveryAuthContext(user: TokenPayload): Promise<{
  dealershipId?: string;
  error?: NextResponse;
}> {
  const fromToken = getUserScopedDealershipId(user);
  if (mongoose.connection?.readyState !== 1 || !user.userId || !mongoose.Types.ObjectId.isValid(user.userId)) {
    return { dealershipId: isMotherAdminRole(user.role) ? undefined : fromToken };
  }

  const userObjId = new mongoose.Types.ObjectId(user.userId);
  const dbUser = (await User.findById(userObjId)
    .select("status isDeleted dealershipId role tokenVersion")
    .lean()) as {
    status?: string;
    isDeleted?: boolean;
    dealershipId?: mongoose.Types.ObjectId;
    role?: string;
    tokenVersion?: number;
  } | null;

  if (!dbUser || dbUser.isDeleted || dbUser.status !== "active") {
    return { error: forbiddenResponse("User account is inactive or removed") };
  }

  const dbTokenVersion = typeof dbUser.tokenVersion === "number" ? dbUser.tokenVersion : 0;
  if (
    typeof user.tokenVersion !== "number" ||
    !Number.isFinite(user.tokenVersion) ||
    user.tokenVersion !== dbTokenVersion
  ) {
    return { error: unauthorizedResponse("Session has been revoked. Please sign in again.") };
  }

  if (isMotherAdminRole(user.role)) {
    return { dealershipId: undefined };
  }

  const memberships = (await DealershipMembership.find({ userId: userObjId })
    .select("dealershipId status")
    .lean()) as Array<{ dealershipId?: mongoose.Types.ObjectId; status?: string }>;

  if (memberships.length > 0) {
    const activeMemberships = memberships.filter((m) => m.status === "active" && m.dealershipId);
    if (activeMemberships.length === 0) {
      return { error: forbiddenResponse("No active dealership membership found for user") };
    }
    if (fromToken) {
      const stillValid = activeMemberships.some((m) => String(m.dealershipId) === fromToken);
      if (!stillValid) {
        return { error: forbiddenResponse("Stale session: dealership membership has been removed or changed") };
      }
      return { dealershipId: fromToken };
    }
    return { dealershipId: String(activeMemberships[0].dealershipId) };
  }

  // Legacy fallback: User.dealershipId when no DealershipMembership docs exist
  const dbDealershipId = dbUser.dealershipId ? String(dbUser.dealershipId) : undefined;
  if (fromToken) {
    if (dbDealershipId && dbDealershipId !== fromToken) {
      return { error: forbiddenResponse("Stale session: user dealership assignment has changed") };
    }
    if (!dbDealershipId) {
      return { error: forbiddenResponse("Stale session: user dealership assignment has been removed") };
    }
    return { dealershipId: fromToken };
  }

  if (!dbDealershipId && user.role === "dealership_admin") {
    return { error: forbiddenResponse("Dealership administrator account has no assigned dealership") };
  }

  return { dealershipId: dbDealershipId };
}

export async function resolveUserScopedDealershipId(user: TokenPayload): Promise<string | undefined> {
  const ctx = await verifyDeliveryAuthContext(user);
  if (ctx.error) return undefined;
  return ctx.dealershipId;
}

export async function authorizeDispatchAccess(
  user: TokenPayload,
  dispatchId: string,
  allowedRoles: string[]
): Promise<NextResponse | null> {
  if (!allowedRoles.includes(user.role)) {
    return forbiddenResponse(`Role '${user.role}' is not authorized for this dispatch action`);
  }

  if (!mongoose.Types.ObjectId.isValid(dispatchId)) {
    return errorResponse("Invalid dispatch ID", 400);
  }

  const dispatch = await Dispatch.findById(dispatchId)
    .select("businessId dealershipIds deliverymanId")
    .lean();

  if (!dispatch) {
    return notFoundResponse("Dispatch not found");
  }

  if (user.businessId && String(dispatch.businessId) !== String(user.businessId)) {
    return forbiddenResponse("Cross-business dispatch access denied");
  }

  if ((user.role === "delivery_staff" || user.role === "driver") && user.userId) {
    if (String(dispatch.deliverymanId || "") !== String(user.userId)) {
      return forbiddenResponse("Access denied: You are not assigned to this dispatch trip");
    }
  }

  const ctx = await verifyDeliveryAuthContext(user);
  if (ctx.error) {
    return ctx.error;
  }
  const scopedDlrId = ctx.dealershipId;
  if (!scopedDlrId && user.role === "dealership_admin") {
    return forbiddenResponse("Dealership administrator account has no assigned dealership");
  }
  if (scopedDlrId) {
    const hasDealership = (dispatch.dealershipIds || []).some(
      (d: mongoose.Types.ObjectId) => String(d) === scopedDlrId
    );
    if (!hasDealership) {
      return forbiddenResponse("Cross-dealership dispatch access denied");
    }
  }

  return null;
}
