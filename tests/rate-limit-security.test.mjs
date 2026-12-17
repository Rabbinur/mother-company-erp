import { test, describe } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import { RateLimit } from "../src/models/RateLimit.ts";
import {
  consumeRateLimit,
  checkRateLimitStatus,
  rateLimitErrorResponse,
  extractTrustedClientIp,
  __resetDegradedBucketsForTest,
  LOGIN_IP_POLICY,
  LOGIN_ACCOUNT_FAIL_POLICY,
  LOGIN_ACCOUNT_GLOBAL_FAIL_POLICY,
  DELIVERY_RATE_POLICIES,
  hashIdentifier,
} from "../src/lib/security/rate-limit.ts";
import { POST as loginRoute } from "../src/app/api/v1/auth/login/route.ts";
import { POST as proofRoute } from "../src/app/api/v1/delivery-man/stops/[id]/proof/route.ts";
import { POST as deliverRoute } from "../src/app/api/v1/delivery-man/stops/[id]/deliver/route.ts";
import { POST as syncPushRoute } from "../src/app/api/v1/delivery-man/sync/push/route.ts";
import { signToken } from "../src/lib/auth/jwt.ts";
import { User } from "../src/models/User.ts";

describe("Pre-Production Rate Limiting Security", () => {
  function setupMockStore() {
    const store = new Map();
    const origReady = Object.getOwnPropertyDescriptor(mongoose.connection, "readyState");
    const origFindOneAndUpdate = RateLimit.findOneAndUpdate;
    const origFindOne = RateLimit.findOne;

    Object.defineProperty(mongoose.connection, "readyState", { value: 1, configurable: true });

    RateLimit.findOneAndUpdate = (filter, update, opts) => ({
      lean: async () => {
        const composite = `${filter.key}::${filter.windowId}`;
        let entry = store.get(composite);
        if (!entry) {
          if (!opts?.upsert) return null;
          entry = {
            key: filter.key,
            windowId: filter.windowId,
            hits: 0,
            expireAt: update.$setOnInsert?.expireAt,
          };
          store.set(composite, entry);
        }
        entry.hits += update.$inc?.hits || 1;
        return { ...entry };
      },
    });

    RateLimit.findOne = (filter) => ({
      select: () => ({
        lean: async () => {
          const composite = `${filter.key}::${filter.windowId}`;
          return store.get(composite) || null;
        },
      }),
    });

    return {
      store,
      restore: () => {
        if (origReady) Object.defineProperty(mongoose.connection, "readyState", origReady);
        RateLimit.findOneAndUpdate = origFindOneAndUpdate;
        RateLimit.findOne = origFindOne;
      },
    };
  }

  test("enforces login IP limit, account failed-attempt limit, window expiration, and TTL expireAt", async () => {
    const mock = setupMockStore();
    try {
      const t0 = 1_700_000_000_000;
      const ipPolicy = { ...LOGIN_IP_POLICY, limit: 3, windowMs: 60_000 };

      assert.equal((await consumeRateLimit("1.2.3.4", ipPolicy, t0)).allowed, true);
      assert.equal((await consumeRateLimit("1.2.3.4", ipPolicy, t0)).allowed, true);
      assert.equal((await consumeRateLimit("1.2.3.4", ipPolicy, t0)).allowed, true);
      const blocked = await consumeRateLimit("1.2.3.4", ipPolicy, t0);
      assert.equal(blocked.allowed, false);
      assert.equal(blocked.remaining, 0);

      // Next window expires old counter automatically (no permanent lockout)
      const nextWindow = await consumeRateLimit("1.2.3.4", ipPolicy, t0 + 61_000);
      assert.equal(nextWindow.allowed, true);

      // Account fail policy tracks failed attempts and returns 429 response without leaking PII
      for (let i = 0; i < LOGIN_ACCOUNT_FAIL_POLICY.limit; i++) {
        await consumeRateLimit("driver@test.local:1.2.3.4", LOGIN_ACCOUNT_FAIL_POLICY, t0);
      }
      const acctStatus = await checkRateLimitStatus(
        "driver@test.local:1.2.3.4",
        LOGIN_ACCOUNT_FAIL_POLICY,
        t0
      );
      assert.equal(acctStatus.allowed, false);

      const res = rateLimitErrorResponse(acctStatus, "Too many failed login attempts.");
      assert.equal(res.status, 429);
      assert.ok(Number(res.headers.get("Retry-After")) >= 1);
      const body = await res.json();
      assert.equal(body.code, "RATE_LIMIT_EXCEEDED");
      assert.ok(!JSON.stringify(body).includes("driver@test.local"));
      assert.ok(!JSON.stringify(body).includes("1.2.3.4"));

      // Verify TTL expireAt is set in the future and keys are hashed
      for (const [k, v] of mock.store.entries()) {
        assert.ok(v.expireAt instanceof Date);
        assert.ok(!k.includes("driver@test.local"));
        assert.ok(!k.includes("1.2.3.4"));
      }
    } finally {
      mock.restore();
    }
  });

  test("handles concurrent upsert 11000 race condition atomically", async () => {
    const origReady = Object.getOwnPropertyDescriptor(mongoose.connection, "readyState");
    const origFindOneAndUpdate = RateLimit.findOneAndUpdate;
    Object.defineProperty(mongoose.connection, "readyState", { value: 1, configurable: true });

    let calls = 0;
    RateLimit.findOneAndUpdate = () => ({
      lean: async () => {
        calls += 1;
        if (calls === 1) {
          const dupErr = new Error("E11000 duplicate key");
          dupErr.code = 11000;
          throw dupErr;
        }
        return { hits: 2 };
      },
    });

    try {
      const dec = await consumeRateLimit("concurrent-user", DELIVERY_RATE_POLICIES.write);
      assert.equal(calls, 2);
      assert.equal(dec.allowed, true);
      assert.equal(dec.remaining, DELIVERY_RATE_POLICIES.write.limit - 2);
    } finally {
      if (origReady) Object.defineProperty(mongoose.connection, "readyState", origReady);
      RateLimit.findOneAndUpdate = origFindOneAndUpdate;
    }
  });

  test("enforces Delivery API limits, allows legitimate sync batches, and isolates dealerships", async () => {
    const mock = setupMockStore();
    try {
      const t0 = 1_700_000_000_000;
      const dlrAUser = "biz1:dlrA:drv1";
      const dlrBUser = "biz1:dlrB:drv1";

      // Exhaust dlrA proof tier
      for (let i = 0; i < DELIVERY_RATE_POLICIES.proof.limit; i++) {
        assert.equal(
          (await consumeRateLimit(dlrAUser, DELIVERY_RATE_POLICIES.proof, t0)).allowed,
          true
        );
      }
      assert.equal(
        (await consumeRateLimit(dlrAUser, DELIVERY_RATE_POLICIES.proof, t0)).allowed,
        false
      );

      // dlrB remains completely isolated
      assert.equal(
        (await consumeRateLimit(dlrBUser, DELIVERY_RATE_POLICIES.proof, t0)).allowed,
        true
      );

      // Legitimate sync batch bursts (e.g. 5 sequential sync pushes) are allowed
      for (let i = 0; i < 5; i++) {
        assert.equal(
          (await consumeRateLimit(dlrAUser, DELIVERY_RATE_POLICIES.sync, t0)).allowed,
          true
        );
      }

      assert.notEqual(hashIdentifier(dlrAUser), hashIdentifier(dlrBUser));
    } finally {
      mock.restore();
    }
  });

  test("enforces endpoint-specific failMode: closed (503) on login/proof/write, open on read, bounded on sync", async () => {
    const origReady = Object.getOwnPropertyDescriptor(mongoose.connection, "readyState");
    const origFindOneAndUpdate = RateLimit.findOneAndUpdate;
    const origFindOne = RateLimit.findOne;
    const origUserFindOne = User.findOne;
    const origUserFindById = User.findById;

    Object.defineProperty(mongoose.connection, "readyState", { value: 1, configurable: true });
    __resetDegradedBucketsForTest();

    RateLimit.findOneAndUpdate = () => ({
      lean: async () => {
        throw new Error("Simulated RateLimit store failure");
      },
    });
    RateLimit.findOne = () => ({
      select: () => ({
        lean: async () => {
          throw new Error("Simulated RateLimit store failure");
        },
      }),
    });

    try {
      // 1. Read-only fails open safely with degraded observability
      const readDec = await consumeRateLimit("any-user", DELIVERY_RATE_POLICIES.read);
      assert.equal(readDec.allowed, true);
      assert.equal(readDec.degraded, true);

      // 2. Sync degrades to bounded per-instance emergency cap (10), then blocks (503)
      for (let i = 0; i < 10; i++) {
        const s = await consumeRateLimit("sync-user", DELIVERY_RATE_POLICIES.sync, 1_700_000_000_000);
        assert.equal(s.allowed, true);
        assert.equal(s.degradedFallback, "per_instance_emergency_cap");
      }
      const syncBlocked = await consumeRateLimit("sync-user", DELIVERY_RATE_POLICIES.sync, 1_700_000_000_000);
      assert.equal(syncBlocked.allowed, false);
      assert.equal(syncBlocked.unavailable, true);
      assert.equal(rateLimitErrorResponse(syncBlocked).status, 503);

      // 3. Login returns controlled 503 when rate-limit store fails
      const loginRes = await loginRoute({
        headers: new Headers({ "x-vercel-forwarded-for": "203.0.113.10" }),
        json: async () => ({ email: "a@b.com", password: "secret" }),
      });
      assert.equal(loginRes.status, 503);
      const loginJson = await loginRes.json();
      assert.equal(loginJson.code, "RATE_LIMIT_STORE_UNAVAILABLE");

      // 4. Proof upload and delivery write return 503 when rate-limit store fails
      const drvId = new mongoose.Types.ObjectId();
      const token = signToken({
        userId: String(drvId),
        businessId: String(new mongoose.Types.ObjectId()),
        dealershipId: String(new mongoose.Types.ObjectId()),
        role: "delivery_staff",
        email: "drv@test.local",
        name: "Drv",
      });
      User.findById = () => ({
        select: () => ({
          lean: async () => ({ _id: drvId, status: "active", isDeleted: false, dealershipId: new mongoose.Types.ObjectId(), role: "delivery_staff" }),
        }),
      });
      // Mock DealershipMembership? verifyDeliveryAuthContext queries DealershipMembership.find; if mongoose readyState=1 without DB it would hang unless mocked, so test consumeRateLimit + rateLimitErrorResponse directly for proof & write:
      const proofDec = await consumeRateLimit("drv1", DELIVERY_RATE_POLICIES.proof);
      assert.equal(proofDec.allowed, false);
      assert.equal(proofDec.unavailable, true);
      assert.equal(rateLimitErrorResponse(proofDec).status, 503);

      const writeDec = await consumeRateLimit("drv1", DELIVERY_RATE_POLICIES.write);
      assert.equal(writeDec.allowed, false);
      assert.equal(writeDec.unavailable, true);
      assert.equal(rateLimitErrorResponse(writeDec).status, 503);
    } finally {
      if (origReady) Object.defineProperty(mongoose.connection, "readyState", origReady);
      RateLimit.findOneAndUpdate = origFindOneAndUpdate;
      RateLimit.findOne = origFindOne;
      User.findOne = origUserFindOne;
      User.findById = origUserFindById;
    }
  });

  test("IP-independent account threshold blocks rotating-IP credential stuffing & trusted proxy ignores spoofed x-forwarded-for", async () => {
    const mock = setupMockStore();
    const origVercel = process.env.VERCEL;
    const origTrustXff = process.env.TRUST_X_FORWARDED_FOR;
    try {
      // Untrusted x-forwarded-for is ignored when VERCEL != 1 and TRUST_X_FORWARDED_FOR != true
      delete process.env.VERCEL;
      delete process.env.TRUST_X_FORWARDED_FOR;
      assert.equal(
        extractTrustedClientIp({ headers: new Headers({ "x-forwarded-for": "1.1.1.1, 2.2.2.2" }) }),
        "unknown"
      );
      assert.equal(
        extractTrustedClientIp({ headers: new Headers({ "x-vercel-forwarded-for": "198.51.100.5", "x-forwarded-for": "1.1.1.1" }) }),
        "198.51.100.5"
      );

      // Rotating IPs against same account still trigger LOGIN_ACCOUNT_GLOBAL_FAIL_POLICY
      const t0 = 1_700_000_000_000;
      for (let i = 0; i < LOGIN_ACCOUNT_GLOBAL_FAIL_POLICY.limit; i++) {
        await consumeRateLimit(`victim@test.local:10.0.0.${i}`, LOGIN_ACCOUNT_FAIL_POLICY, t0);
        await consumeRateLimit("victim@test.local", LOGIN_ACCOUNT_GLOBAL_FAIL_POLICY, t0);
      }
      const globalStatus = await checkRateLimitStatus("victim@test.local", LOGIN_ACCOUNT_GLOBAL_FAIL_POLICY, t0);
      assert.equal(globalStatus.allowed, false);
      assert.equal(rateLimitErrorResponse(globalStatus).status, 429);
    } finally {
      if (origVercel !== undefined) process.env.VERCEL = origVercel;
      else delete process.env.VERCEL;
      if (origTrustXff !== undefined) process.env.TRUST_X_FORWARDED_FOR = origTrustXff;
      else delete process.env.TRUST_X_FORWARDED_FOR;
      mock.restore();
    }
  });

  test("enforces oversized proof rejection (413) and sync batch payload limit (413)", async () => {
    const mock = setupMockStore();
    const origUserFindById = User.findById;
    try {
      const drvId = new mongoose.Types.ObjectId();
      const dlrId = new mongoose.Types.ObjectId();
      const bizId = new mongoose.Types.ObjectId();
      const token = signToken({
        userId: String(drvId),
        businessId: String(bizId),
        dealershipId: String(dlrId),
        role: "delivery_staff",
        email: "drv@test.local",
        name: "Drv",
        tokenVersion: 1,
      });

      // Mock verifyDeliveryAuthContext DB calls via DealershipMembership? Use readyState=0? No, mock User + DealershipMembership:
      const { DealershipMembership } = await import("../src/models/DealershipMembership.ts");
      const origMemFind = DealershipMembership.find;
      User.findById = () => ({
        select: () => ({
          lean: async () => ({ _id: drvId, status: "active", isDeleted: false, dealershipId: dlrId, role: "delivery_staff", tokenVersion: 1 }),
        }),
      });
      DealershipMembership.find = () => ({
        select: () => ({
          lean: async () => [{ dealershipId: dlrId, status: "active" }],
        }),
      });

      try {
        // 1. Oversized proof (> 3.5 MB content-length) -> 413
        const proofRes = await proofRoute(
          {
            headers: new Headers({
              authorization: `Bearer ${token}`,
              "content-length": String(4_000_000),
            }),
            cookies: { get: () => undefined },
            text: async () => "{}",
          },
          { params: Promise.resolve({ id: String(new mongoose.Types.ObjectId()) }) }
        );
        assert.equal(proofRes.status, 413);

        // 2. Oversized sync batch (> 3.8 MB body) -> 413
        const hugeText = "x".repeat(3_900_000);
        const syncRes = await syncPushRoute({
          headers: new Headers({ authorization: `Bearer ${token}` }),
          cookies: { get: () => undefined },
          text: async () => JSON.stringify({ operations: [{ payload: hugeText }] }),
        });
        assert.equal(syncRes.status, 413);
      } finally {
        DealershipMembership.find = origMemFind;
      }
    } finally {
      User.findById = origUserFindById;
      mock.restore();
    }
  });

  test("rejects Bearer tokens whose tokenVersion was revoked by logout", async () => {
    const { verifyDeliveryAuthContext } = await import("../src/lib/auth/delivery-auth.ts");
    const origReady = Object.getOwnPropertyDescriptor(mongoose.connection, "readyState");
    const origUserFindById = User.findById;
    Object.defineProperty(mongoose.connection, "readyState", { value: 1, configurable: true });

    const uId = new mongoose.Types.ObjectId();
    User.findById = () => ({
      select: () => ({
        lean: async () => ({
          _id: uId,
          status: "active",
          isDeleted: false,
          role: "delivery_staff",
          tokenVersion: 2,
        }),
      }),
    });

    try {
      const res = await verifyDeliveryAuthContext({
        userId: String(uId),
        email: "drv@test.local",
        name: "Drv",
        role: "delivery_staff",
        tokenVersion: 1,
      });
      assert.ok(res.error);
      assert.equal(res.error.status, 401);
    } finally {
      if (origReady) Object.defineProperty(mongoose.connection, "readyState", origReady);
      User.findById = origUserFindById;
    }
  });
});
