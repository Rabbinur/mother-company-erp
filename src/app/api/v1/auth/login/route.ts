import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db/connect";
import { User } from "@/models/User";
import { Business } from "@/models/Business";
import { DealershipMembership } from "@/models/DealershipMembership";
import { verifyPassword } from "@/lib/auth/password";
import { signToken } from "@/lib/auth/jwt";
import { AUTH_COOKIE_NAME } from "@/lib/auth/session";
import { AuditService } from "@/services/AuditService";
import { successResponse, errorResponse } from "@/lib/utils/api-response";
import {
  checkRateLimitStatus,
  consumeRateLimit,
  extractTrustedClientIp,
  LOGIN_ACCOUNT_FAIL_POLICY,
  LOGIN_ACCOUNT_GLOBAL_FAIL_POLICY,
  LOGIN_IP_POLICY,
  rateLimitErrorResponse,
} from "@/lib/security/rate-limit";

export async function POST(req: NextRequest) {
  try {
    await connectDB();

    const clientIp = extractTrustedClientIp(req);
    const ipDecision = await consumeRateLimit(clientIp, LOGIN_IP_POLICY);
    if (!ipDecision.allowed) {
      return rateLimitErrorResponse(
        ipDecision,
        "Too many login attempts. Please wait and try again."
      );
    }

    const body = await req.json().catch(() => ({}));
    const { email, password } = body;

    if (!email || !password) {
      return errorResponse("Email and password are required", 400);
    }

    const cleanEmail = String(email).toLowerCase().trim();
    const [acctFailStatus, globalAcctFailStatus] = await Promise.all([
      checkRateLimitStatus(`${cleanEmail}:${clientIp}`, LOGIN_ACCOUNT_FAIL_POLICY),
      checkRateLimitStatus(cleanEmail, LOGIN_ACCOUNT_GLOBAL_FAIL_POLICY),
    ]);
    if (!acctFailStatus.allowed) {
      return rateLimitErrorResponse(
        acctFailStatus,
        "Too many failed login attempts. Please wait and try again."
      );
    }
    if (!globalAcctFailStatus.allowed) {
      return rateLimitErrorResponse(
        globalAcctFailStatus,
        "Too many failed login attempts. Please wait and try again."
      );
    }

    const user = await User.findOne({ email: cleanEmail });

    if (!user) {
      await Promise.all([
        consumeRateLimit(`${cleanEmail}:${clientIp}`, LOGIN_ACCOUNT_FAIL_POLICY),
        consumeRateLimit(cleanEmail, LOGIN_ACCOUNT_GLOBAL_FAIL_POLICY),
      ]);
      return errorResponse("Invalid email or password", 401);
    }

    if (user.status !== "active") {
      return errorResponse(
        `Account is ${user.status}. Please contact an administrator.`,
        403
      );
    }

    const isMatch = await verifyPassword(String(password), user.passwordHash);
    if (!isMatch) {
      await Promise.all([
        consumeRateLimit(`${cleanEmail}:${clientIp}`, LOGIN_ACCOUNT_FAIL_POLICY),
        consumeRateLimit(cleanEmail, LOGIN_ACCOUNT_GLOBAL_FAIL_POLICY),
      ]);
      return errorResponse("Invalid email or password", 401);
    }

    // Update lastLoginAt
    user.lastLoginAt = new Date();
    await user.save();

    const membership = await DealershipMembership.findOne({
      userId: user._id,
      status: "active",
    })
      .select("dealershipId businessId")
      .lean();

    let resolvedBusinessId = user.businessId || membership?.businessId;
    if (!resolvedBusinessId && user.role === "owner") {
      const ownedBusiness = await Business.findOne({
        ownerId: user._id,
        status: "active",
        isDeleted: false,
      })
        .select("_id")
        .lean();
      if (ownedBusiness?._id) {
        resolvedBusinessId = ownedBusiness._id;
      }
    }
    const resolvedDealershipId = membership?.dealershipId || (user as any).dealershipId;

    // Sign JWT with business and dealership context
    const token = signToken({
      userId: String(user._id),
      businessId: resolvedBusinessId ? String(resolvedBusinessId) : undefined,
      dealershipId: resolvedDealershipId ? String(resolvedDealershipId) : undefined,
      email: user.email,
      name: user.name,
      role: user.role,
      tokenVersion: typeof user.tokenVersion === "number" ? user.tokenVersion : 0,
      permissions: user.customPermissions,
    });

    await AuditService.log({
      actorId: user._id,
      actorEmail: user.email,
      actorName: user.name,
      action: "USER_LOGIN",
      entityType: "user",
      entityId: String(user._id),
      source: "dashboard",
      ipAddress: req.headers.get("x-forwarded-for") || undefined,
      userAgent: req.headers.get("user-agent") || undefined,
    });

    const response = successResponse(
      {
        token,
        user: {
          id: user._id,
          businessId: resolvedBusinessId ? String(resolvedBusinessId) : undefined,
          dealershipId: resolvedDealershipId ? String(resolvedDealershipId) : undefined,
          name: user.name,
          email: user.email,
          role: user.role,
          status: user.status,
          avatar: user.avatar,
        },
      },
      "Logged in successfully"
    );

    // Set secure HttpOnly cookie
    response.cookies.set({
      name: AUTH_COOKIE_NAME,
      value: token,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60, // 7 days
      path: "/",
    });

    return response;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Login failed";
    return errorResponse(msg, 500);
  }
}
