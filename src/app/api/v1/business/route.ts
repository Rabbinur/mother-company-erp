import mongoose from "mongoose";
import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db/connect";
import { Business } from "@/models/Business";
import { User } from "@/models/User";
import { getSessionUser } from "@/lib/auth/session";
import { assertBusinessAccess, TenancySecurityError } from "@/lib/auth/tenancy-guard";
import { PERMISSIONS, hasPermission } from "@/lib/auth/permissions";
import { BusinessService } from "@/services/BusinessService";
import {
  successResponse,
  errorResponse,
  unauthorizedResponse,
  forbiddenResponse,
} from "@/lib/utils/api-response";

export async function GET(req: NextRequest) {
  try {
    const session = await getSessionUser(req);
    if (!session) return unauthorizedResponse();

    const requestedBusinessId =
      req.headers.get("x-business-id") || req.nextUrl.searchParams.get("businessId") || undefined;

    if (session.role === "super_admin" && !requestedBusinessId) {
      await connectDB();
      const firstBusiness = await Business.findOne({ isDeleted: false })
        .sort({ createdAt: 1 })
        .lean();
      return successResponse(firstBusiness || null);
    }

    const tenancy = await assertBusinessAccess({
      tokenPayload: session,
      httpMethod: "GET",
      requestPath: req.nextUrl.pathname,
      headers: Object.fromEntries(req.headers.entries()),
      requestedBusinessId,
    });

    if (
      !tenancy.isOwner &&
      tenancy.role !== "super_admin" &&
      !hasPermission(tenancy.role, tenancy.user.customPermissions, PERMISSIONS.BUSINESS_VIEW)
    ) {
      return forbiddenResponse();
    }

    const business = await BusinessService.getProfile(tenancy.business._id);
    return successResponse(business);
  } catch (err: unknown) {
    if (err instanceof TenancySecurityError) {
      return errorResponse(err.message, err.statusCode, null, err.code);
    }
    const msg = err instanceof Error ? err.message : "Failed to retrieve business profile";
    return errorResponse(msg, 500);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const session = await getSessionUser(req);
    if (!session) return unauthorizedResponse();

    const tenancy = await assertBusinessAccess({
      tokenPayload: session,
      httpMethod: "PUT",
      requestPath: req.nextUrl.pathname,
      headers: Object.fromEntries(req.headers.entries()),
      requestedBusinessId: req.headers.get("x-business-id") || req.nextUrl.searchParams.get("businessId") || undefined,
    });

    if (
      !tenancy.isOwner &&
      tenancy.role !== "super_admin" &&
      !hasPermission(tenancy.role, tenancy.user.customPermissions, PERMISSIONS.BUSINESS_MANAGE)
    ) {
      return forbiddenResponse("Only business owners, super admins, or authorized staff may modify business settings");
    }

    const body = await req.json();
    const updated = await BusinessService.updateProfile(
      tenancy.business._id,
      body,
      {
        userId: String(tenancy.user._id),
        email: tenancy.user.email,
        role: tenancy.role,
        isOwner: tenancy.isOwner,
      }
    );

    return successResponse(updated, "Business profile updated successfully");
  } catch (err: unknown) {
    if (err instanceof TenancySecurityError) {
      return errorResponse(err.message, err.statusCode, null, err.code);
    }
    const msg = err instanceof Error ? err.message : "Failed to update business profile";
    return errorResponse(msg, 400);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionUser(req);
    if (!session) return unauthorizedResponse();

    if (session.role !== "super_admin" && session.role !== "owner") {
      return forbiddenResponse("Only platform super_admin or business owners can create a business");
    }

    await connectDB();
    const body = await req.json();
    const name = String(body.name || "").trim();
    const code = String(body.code || "").trim().toUpperCase();

    if (!name || !code) {
      return errorResponse("Business name and code are required", 400);
    }

    const existing = await Business.findOne({ code, isDeleted: false }).lean();
    if (existing) {
      return errorResponse(`Business with code '${code}' already exists`, 400);
    }

    const created = await Business.create({
      name,
      code,
      legalName: body.legalName ? String(body.legalName).trim() : undefined,
      ownerId: new mongoose.Types.ObjectId(session.userId),
      contactEmail: body.email ? String(body.email).trim() : undefined,
      contactPhone: body.phone ? String(body.phone).trim() : undefined,
      address: body.address ? String(body.address).trim() : undefined,
      status: "active",
      isDeleted: false,
    });

    if (session.role === "owner") {
      await User.updateOne(
        { _id: session.userId, businessId: { $exists: false } },
        { $set: { businessId: created._id } }
      );
    }

    return successResponse(created, "Business organization created successfully", undefined, 201);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to create business organization";
    return errorResponse(msg, 400);
  }
}
