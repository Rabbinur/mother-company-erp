
import { NextRequest } from "next/server";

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

  const apiKey = req.headers.get("x-api-key");
  const apiSecret = req.headers.get("x-api-secret");

  if (apiKey && apiSecret) {
    if (apiKey === expectedKey && apiSecret === expectedSecret) {
      return { authenticated: true };
    }

    return { authenticated: false, error: "Invalid API credentials" };
  }

  const authHeader = req.headers.get("authorization");

  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.substring(7);

    if (
      token === `${expectedKey}:${expectedSecret}` ||
      token === expectedKey
    ) {
      return { authenticated: true };
    }
  }

  return {
    authenticated: false,
    error: "Missing API credentials in headers",
  };
}
