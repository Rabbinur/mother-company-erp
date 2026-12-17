import mongoose from "mongoose";
import { NextRequest } from "next/server";
import { verifyToken, type TokenPayload } from "./jwt";
import { hasPermission, type Permission } from "./permissions";
import { connectDB } from "../db/connect";
import { User } from "@/models/User";

export const AUTH_COOKIE_NAME = "mc_erp_token";

interface SessionValidationResult {
  user: TokenPayload | null;
  liveRole?: string;
  livePermissions?: string[];
}

async function validateSessionWithDatabase(req: NextRequest): Promise<SessionValidationResult> {
  let token = req.cookies.get(AUTH_COOKIE_NAME)?.value;

  if (!token) {
    const authHeader = req.headers.get("authorization");
    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.substring(7);
    }
  }

  if (!token) return { user: null };

  const payload = verifyToken(token);
  if (!payload || !payload.userId || !mongoose.Types.ObjectId.isValid(payload.userId)) {
    return { user: null };
  }

  // Legacy or malformed JWTs without numeric tokenVersion cannot bypass revocation
  if (typeof payload.tokenVersion !== "number" || !Number.isFinite(payload.tokenVersion)) {
    return { user: null };
  }

  // Fail closed if database is unavailable
  try {
    if (mongoose.connection?.readyState !== 1) {
      await connectDB();
    }
    const dbUser = (await User.findById(payload.userId)
      .select("status isDeleted role customPermissions tokenVersion businessId")
      .lean()) as {
      status?: string;
      isDeleted?: boolean;
      role?: string;
      customPermissions?: string[];
      tokenVersion?: number;
      businessId?: unknown;
    } | null;

    if (!dbUser || dbUser.isDeleted || dbUser.status !== "active") {
      return { user: null };
    }

    const dbTokenVersion = typeof dbUser.tokenVersion === "number" ? dbUser.tokenVersion : 0;
    if (payload.tokenVersion !== dbTokenVersion) {
      return { user: null };
    }

    return {
      user: {
        ...payload,
        businessId: payload.businessId || (dbUser.businessId ? String(dbUser.businessId) : undefined),
      },
      liveRole: dbUser.role,
      livePermissions: dbUser.customPermissions,
    };
  } catch {
    return { user: null };
  }
}

export async function getSessionUser(req: NextRequest): Promise<TokenPayload | null> {
  const { user } = await validateSessionWithDatabase(req);
  return user;
}

export async function requireAuth(req: NextRequest): Promise<TokenPayload | null> {
  return getSessionUser(req);
}

export async function requirePermission(
  req: NextRequest,
  permission: Permission
): Promise<{ user: TokenPayload | null; authorized: boolean }> {
  const { user, liveRole, livePermissions } = await validateSessionWithDatabase(req);
  if (!user) {
    return { user: null, authorized: false };
  }

  const effectiveRole = liveRole || user.role;
  if (effectiveRole === "super_admin") {
    return { user, authorized: true };
  }

  const allowed = hasPermission(effectiveRole, livePermissions ?? user.permissions, permission);
  return { user, authorized: allowed };
}
