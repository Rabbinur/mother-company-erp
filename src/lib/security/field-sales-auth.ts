import crypto from "crypto";
import { NextRequest } from "next/server";

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export function authenticateFieldSales(req: NextRequest): {
  authenticated: boolean;
  error?: string;
} {
  const expectedKey = process.env.FIELD_SALES_API_KEY?.trim();
  const expectedSecret = process.env.FIELD_SALES_API_SECRET?.trim();

  // Fail closed: credentials must be explicitly configured.
  if (!expectedKey || !expectedSecret) {
    return {
      authenticated: false,
      error: "Field Sales API credentials are not configured",
    };
  }

  const apiKey = req.headers.get("x-api-key")?.trim();
  const apiSecret = req.headers.get("x-api-secret")?.trim();

  if (apiKey && apiSecret) {
    if (safeEqual(apiKey, expectedKey) && safeEqual(apiSecret, expectedSecret)) {
      return { authenticated: true };
    }
    return { authenticated: false, error: "Invalid API credentials" };
  }

  const authHeader = req.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.substring(7).trim();
    // Require both key and secret in Bearer token; never allow key-only Bearer auth
    if (safeEqual(token, `${expectedKey}:${expectedSecret}`)) {
      return { authenticated: true };
    }
    return { authenticated: false, error: "Invalid Bearer API credentials" };
  }

  return {
    authenticated: false,
    error: "Missing API credentials in headers",
  };
}
