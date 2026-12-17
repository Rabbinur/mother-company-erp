import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { AUTH_COOKIE_NAME, getSessionUser } from "@/lib/auth/session";
import { connectDB } from "@/lib/db/connect";
import { User } from "@/models/User";
import { successResponse } from "@/lib/utils/api-response";

export async function POST(req: NextRequest) {
  let revocationFailed = false;
  let revoked = false;

  try {
    const user = await getSessionUser(req);
    if (user?.userId && mongoose.Types.ObjectId.isValid(user.userId)) {
      if (mongoose.connection?.readyState !== 1) {
        await connectDB();
      }
      const res = await User.updateOne(
        { _id: user.userId },
        { $inc: { tokenVersion: 1 } }
      );
      revoked = res.matchedCount > 0;
    }
  } catch {
    revocationFailed = true;
  }

  const response = revocationFailed
    ? NextResponse.json(
        {
          success: false,
          message: "Session cookie cleared, but server-side token revocation failed.",
          code: "LOGOUT_REVOCATION_FAILED",
          data: { revoked: false },
        },
        { status: 503 }
      )
    : successResponse({ revoked }, "Logged out successfully");

  response.cookies.set({
    name: AUTH_COOKIE_NAME,
    value: "",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    expires: new Date(0),
    path: "/",
  });
  return response;
}
