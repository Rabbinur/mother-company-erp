import crypto from "node:crypto";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { RateLimit } from "@/models/RateLimit";

export type RateLimitFailMode = "open" | "closed" | "degraded_bounded";

export interface RateLimitPolicy {
  namespace: string;
  limit: number;
  windowMs: number;
  failMode: RateLimitFailMode;
  degradedPerInstanceLimit?: number;
}

export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
  unavailable?: boolean;
  degraded?: boolean;
  degradedFallback?: "per_instance_emergency_cap";
}

export type DeliveryRateTier = "read" | "write" | "proof" | "sync";

export const LOGIN_IP_POLICY: RateLimitPolicy = {
  namespace: "login:ip",
  limit: 30,
  windowMs: 15 * 60 * 1000,
  failMode: "closed",
};

export const LOGIN_ACCOUNT_FAIL_POLICY: RateLimitPolicy = {
  namespace: "login:acct_fail",
  limit: 10,
  windowMs: 15 * 60 * 1000,
  failMode: "closed",
};

export const LOGIN_ACCOUNT_GLOBAL_FAIL_POLICY: RateLimitPolicy = {
  namespace: "login:acct_global_fail",
  limit: 25,
  windowMs: 15 * 60 * 1000,
  failMode: "closed",
};

export const DELIVERY_RATE_POLICIES: Record<DeliveryRateTier, RateLimitPolicy> = {
  read: { namespace: "dlv:read", limit: 120, windowMs: 60 * 1000, failMode: "open" },
  write: { namespace: "dlv:write", limit: 60, windowMs: 60 * 1000, failMode: "closed" },
  proof: { namespace: "dlv:proof", limit: 30, windowMs: 60 * 1000, failMode: "closed" },
  sync: {
    namespace: "dlv:sync",
    limit: 30,
    windowMs: 60 * 1000,
    failMode: "degraded_bounded",
    degradedPerInstanceLimit: 10,
  },
};

// Bounded emergency per-instance fallback ONLY for degraded_bounded sync during store outages.
// Explicitly NOT distributed protection.
const MAX_DEGRADED_BUCKETS = 1000;
const degradedBuckets = new Map<string, { hits: number; windowId: number }>();

export function __resetDegradedBucketsForTest(): void {
  degradedBuckets.clear();
}

function consumeDegradedEmergencyCap(
  hashedKey: string,
  windowId: number,
  cap: number,
  retryAfterSeconds: number
): RateLimitDecision {
  if (degradedBuckets.size >= MAX_DEGRADED_BUCKETS) {
    const firstKey = degradedBuckets.keys().next().value;
    if (firstKey) degradedBuckets.delete(firstKey);
  }
  const existing = degradedBuckets.get(hashedKey);
  const hits = existing && existing.windowId === windowId ? existing.hits + 1 : 1;
  degradedBuckets.set(hashedKey, { hits, windowId });

  const allowed = hits <= cap;
  return {
    allowed,
    limit: cap,
    remaining: Math.max(0, cap - hits),
    retryAfterSeconds,
    unavailable: !allowed,
    degraded: true,
    degradedFallback: "per_instance_emergency_cap",
  };
}

export function hashIdentifier(raw: string): string {
  return crypto.createHash("sha256").update(raw.trim().toLowerCase()).digest("hex").slice(0, 32);
}

/**
 * Extracts client IP strictly from trusted deployment proxy headers.
 * Prefers Vercel edge headers (`x-vercel-forwarded-for`, `x-real-ip`).
 * Only reads `x-forwarded-for` (rightmost proxy-appended hop) when `VERCEL=1`
 * or `TRUST_X_FORWARDED_FOR=true` is explicitly configured.
 */
export function extractTrustedClientIp(req: NextRequest): string {
  const vercelIp = req.headers.get("x-vercel-forwarded-for");
  if (vercelIp) return vercelIp.split(",")[0].trim() || "unknown";

  const realIp = req.headers.get("x-real-ip");
  if (realIp) return realIp.trim() || "unknown";

  if (process.env.VERCEL === "1" || process.env.TRUST_X_FORWARDED_FOR === "true") {
    const forwarded = req.headers.get("x-forwarded-for");
    if (forwarded) {
      const parts = forwarded
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      if (parts.length > 0) return parts[parts.length - 1];
    }
  }

  return "unknown";
}

function handleStoreFailure(
  hashedKey: string,
  windowId: number,
  policy: RateLimitPolicy,
  retryAfterSeconds: number,
  reason: string
): RateLimitDecision {
  console.warn(`[RateLimit] Store unavailable (${policy.namespace}, mode=${policy.failMode}): ${reason}`);

  if (policy.failMode === "closed") {
    return {
      allowed: false,
      limit: policy.limit,
      remaining: 0,
      retryAfterSeconds: Math.min(retryAfterSeconds, 30),
      unavailable: true,
      degraded: true,
    };
  }

  if (policy.failMode === "degraded_bounded") {
    const cap = policy.degradedPerInstanceLimit ?? 10;
    return consumeDegradedEmergencyCap(hashedKey, windowId, cap, retryAfterSeconds);
  }

  return {
    allowed: true,
    limit: policy.limit,
    remaining: policy.limit,
    retryAfterSeconds,
    degraded: true,
  };
}

/**
 * Atomically increments a fixed-window counter in MongoDB (`RateLimit` collection)
 * with TTL expiration. Enforces explicit per-policy failure behavior.
 */
export async function consumeRateLimit(
  identifier: string,
  policy: RateLimitPolicy,
  nowMs = Date.now()
): Promise<RateLimitDecision> {
  const windowId = Math.floor(nowMs / policy.windowMs);
  const windowEndMs = (windowId + 1) * policy.windowMs;
  const retryAfterSeconds = Math.max(1, Math.ceil((windowEndMs - nowMs) / 1000));
  const expireAt = new Date(windowEndMs + 60_000);
  const key = `${policy.namespace}:${hashIdentifier(identifier)}`;

  if (mongoose.connection?.readyState !== 1) {
    return handleStoreFailure(key, windowId, policy, retryAfterSeconds, "db_not_connected");
  }

  try {
    let doc: { hits: number } | null = null;
    try {
      doc = await RateLimit.findOneAndUpdate(
        { key, windowId },
        { $inc: { hits: 1 }, $setOnInsert: { expireAt } },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      ).lean();
    } catch (err: any) {
      if (err?.code === 11000) {
        doc = await RateLimit.findOneAndUpdate(
          { key, windowId },
          { $inc: { hits: 1 } },
          { new: true }
        ).lean();
      } else {
        throw err;
      }
    }

    const hits = Number(doc?.hits ?? 1);
    const remaining = Math.max(0, policy.limit - hits);
    return {
      allowed: hits <= policy.limit,
      limit: policy.limit,
      remaining,
      retryAfterSeconds,
    };
  } catch (err) {
    return handleStoreFailure(
      key,
      windowId,
      policy,
      retryAfterSeconds,
      (err as Error)?.name || "store_error"
    );
  }
}

export async function checkRateLimitStatus(
  identifier: string,
  policy: RateLimitPolicy,
  nowMs = Date.now()
): Promise<RateLimitDecision> {
  const windowId = Math.floor(nowMs / policy.windowMs);
  const windowEndMs = (windowId + 1) * policy.windowMs;
  const retryAfterSeconds = Math.max(1, Math.ceil((windowEndMs - nowMs) / 1000));
  const key = `${policy.namespace}:${hashIdentifier(identifier)}`;

  if (mongoose.connection?.readyState !== 1) {
    return handleStoreFailure(key, windowId, policy, retryAfterSeconds, "db_not_connected");
  }

  try {
    const doc = (await RateLimit.findOne({ key, windowId }).select("hits").lean()) as {
      hits?: number;
    } | null;
    const hits = Number(doc?.hits ?? 0);
    return {
      allowed: hits < policy.limit,
      limit: policy.limit,
      remaining: Math.max(0, policy.limit - hits),
      retryAfterSeconds,
    };
  } catch (err) {
    return handleStoreFailure(
      key,
      windowId,
      policy,
      retryAfterSeconds,
      (err as Error)?.name || "store_error"
    );
  }
}

export function rateLimitErrorResponse(
  decision: RateLimitDecision,
  rateLimitMessage = "Too many requests. Please wait and try again."
): NextResponse {
  if (decision.unavailable) {
    return NextResponse.json(
      {
        success: false,
        message: "Service temporarily unavailable. Please try again shortly.",
        code: "RATE_LIMIT_STORE_UNAVAILABLE",
        retryAfterSeconds: decision.retryAfterSeconds,
      },
      {
        status: 503,
        headers: {
          "Retry-After": String(decision.retryAfterSeconds),
        },
      }
    );
  }

  return NextResponse.json(
    {
      success: false,
      message: rateLimitMessage,
      code: "RATE_LIMIT_EXCEEDED",
      retryAfterSeconds: decision.retryAfterSeconds,
    },
    {
      status: 429,
      headers: {
        "Retry-After": String(decision.retryAfterSeconds),
        "X-RateLimit-Limit": String(decision.limit),
        "X-RateLimit-Remaining": "0",
      },
    }
  );
}

// Backward-compatible alias
export const rateLimitExceededResponse = rateLimitErrorResponse;
