import crypto from "crypto";

/**
 * Validates the Vercel Cron Authorization header in constant time.
 * Returns true only if CRON_SECRET is configured on the server and matches exactly.
 */
export function validateCronSecret(authHeader: string | null): {
  valid: boolean;
  error?: string;
  status: number;
} {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.trim() === "") {
    return {
      valid: false,
      error: "CRON_SECRET is not configured on the server",
      status: 500,
    };
  }

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return {
      valid: false,
      error: "Missing or malformed Authorization header",
      status: 401,
    };
  }

  const token = authHeader.substring(7).trim();
  const tokenBuf = Buffer.from(token);
  const secretBuf = Buffer.from(secret);

  if (tokenBuf.length !== secretBuf.length) {
    return { valid: false, error: "Unauthorized scheduler request", status: 401 };
  }

  const match = crypto.timingSafeEqual(tokenBuf, secretBuf);
  if (!match) {
    return { valid: false, error: "Unauthorized scheduler request", status: 401 };
  }

  return { valid: true, status: 200 };
}
