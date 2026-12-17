import mongoose from "mongoose";
import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db/connect";
import { User } from "@/models/User";
import { verifyToken } from "@/lib/auth/jwt";
import { AUTH_COOKIE_NAME } from "@/lib/auth/session";
import { DEFAULT_ROLE_PERMISSIONS } from "@/lib/auth/permissions";
import { successResponse, unauthorizedResponse } from "@/lib/utils/api-response";

export async function GET(req: NextRequest) {
  let token = req.cookies.get(AUTH_COOKIE_NAME)?.value;
  if (!token) {
    const authHeader = req.headers.get("authorization");
    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.substring(7);
    }
  }
  if (!token) return unauthorizedResponse();

  const payload = verifyToken(token);
  if (
    !payload ||
    !payload.userId ||
    !mongoose.Types.ObjectId.isValid(payload.userId) ||
    typeof payload.tokenVersion !== "number" ||
    !Number.isFinite(payload.tokenVersion)
  ) {
    return unauthorizedResponse();
  }

  try {
    if (mongoose.connection?.readyState !== 1) {
      await connectDB();
    }

    const user = (await User.findById(payload.userId)
      .select(
        "businessId name email role status phone avatar lastLoginAt customPermissions isDeleted tokenVersion"
      )
      .lean()) as {
      _id: unknown;
      businessId?: unknown;
      name: string;
      email: string;
      role: string;
      status: string;
      phone?: string;
      avatar?: string;
      lastLoginAt?: Date;
      customPermissions?: string[];
      isDeleted?: boolean;
      tokenVersion?: number;
    } | null;

    if (!user || user.isDeleted || user.status !== "active") {
      return unauthorizedResponse("Account inactive or not found");
    }

    const dbTokenVersion = typeof user.tokenVersion === "number" ? user.tokenVersion : 0;
    if (payload.tokenVersion !== dbTokenVersion) {
      return unauthorizedResponse();
    }

    const effectivePermissions = [
      ...(DEFAULT_ROLE_PERMISSIONS[user.role] || []),
      ...(user.customPermissions || []),
    ];

    return successResponse({
      user: {
        id: user._id,
        businessId: user.businessId ? String(user.businessId) : undefined,
        name: user.name,
        email: user.email,
        role: user.role,
        status: user.status,
        phone: user.phone,
        avatar: user.avatar,
        lastLoginAt: user.lastLoginAt,
        permissions: Array.from(new Set(effectivePermissions)),
      },
    });
  } catch {
    return unauthorizedResponse();
  }
}
