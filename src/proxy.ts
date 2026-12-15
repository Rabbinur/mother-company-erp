import { NextRequest, NextResponse } from "next/server";
import { verifyToken } from "@/lib/auth/jwt";

const AUTH_COOKIE_NAME = "mc_erp_token";
const PUBLIC_PATHS = new Set(["/login", "/setup", "/delivery-man/login"]);

function isPublicAsset(pathname: string): boolean {
  if (
    pathname.startsWith("/api/") ||
    pathname.startsWith("/_next/") ||
    pathname.startsWith("/icons/") ||
    pathname === "/favicon.ico" ||
    pathname === "/manifest.webmanifest"
  ) {
    return true;
  }
  return /\.[a-zA-Z0-9]+$/.test(pathname);
}

/**
 * Server-side authentication guard for protected Mother ERP page routes.
 * Redirects unauthenticated or invalid/expired JWT cookie requests to /login before SSR renders protected UI.
 */
export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (isPublicAsset(pathname) || PUBLIC_PATHS.has(pathname)) {
    return NextResponse.next();
  }

  const token = req.cookies.get(AUTH_COOKIE_NAME)?.value;
  const payload = token ? verifyToken(token) : null;

  if (!payload) {
    const loginPath = pathname.startsWith("/delivery-man") ? "/delivery-man/login" : "/login";
    const loginUrl = new URL(loginPath, req.url);
    const res = NextResponse.redirect(loginUrl);
    res.headers.set("Cache-Control", "no-store");
    return res;
  }

  const res = NextResponse.next();
  res.headers.set("Cache-Control", "no-store");
  return res;
}

export const config = {
  matcher: ["/((?!api/|_next/static|_next/image|favicon.ico).*)"],
};
