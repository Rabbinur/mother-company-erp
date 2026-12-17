import { test, describe } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { NextRequest } from "next/server";

import { User } from "../src/models/User.ts";
import { signToken } from "../src/lib/auth/jwt.ts";
import { getSessionUser, requirePermission } from "../src/lib/auth/session.ts";
import { authenticateDriverRequest } from "../src/lib/auth/driver-auth.ts";
import { POST as logoutRoute } from "../src/app/api/v1/auth/logout/route.ts";
import { GET as meRoute } from "../src/app/api/v1/auth/me/route.ts";
import { PERMISSIONS } from "../src/lib/auth/permissions.ts";

describe("Global JWT TokenVersion Revocation Security", () => {
  function mockDbUser(resolver) {
    const origReady = Object.getOwnPropertyDescriptor(mongoose.connection, "readyState");
    const origFindById = User.findById;
    const origUpdateOne = User.updateOne;
    Object.defineProperty(mongoose.connection, "readyState", { value: 1, configurable: true });
    User.findById = (id) => ({
      lean: async () => resolver(String(id)),
      select: () => ({
        lean: async () => resolver(String(id)),
      }),
    });
    return {
      restore: () => {
        if (origReady) Object.defineProperty(mongoose.connection, "readyState", origReady);
        User.findById = origFindById;
        User.updateOne = origUpdateOne;
      },
    };
  }

  const userId = String(new mongoose.Types.ObjectId());
  const otherUserId = String(new mongoose.Types.ObjectId());

  test("allows valid current tokenVersion and rejects old tokenVersion after logout across ERP, Admin, and Delivery APIs", async () => {
    let currentVersion = 1;
    const mock = mockDbUser((id) =>
      id === userId
        ? { _id: userId, status: "active", isDeleted: false, role: "admin", tokenVersion: currentVersion }
        : null
    );
    User.updateOne = async (filter, update) => {
      assert.equal(String(filter._id), userId);
      currentVersion += update.$inc?.tokenVersion || 0;
      return { matchedCount: 1, modifiedCount: 1 };
    };

    try {
      const tokenV1 = signToken({
        userId,
        email: "admin@erp.local",
        name: "Admin",
        role: "admin",
        tokenVersion: 1,
      });

      const makeReq = (t, url = "http://127.0.0.1:3000/api/v1/auth/me") =>
        new NextRequest(url, { headers: { authorization: `Bearer ${t}` } });

      // 1. Valid current tokenVersion -> 200
      const okRes = await meRoute(makeReq(tokenV1));
      assert.equal(okRes.status, 200);

      // 2. Logout increments tokenVersion atomically and ignores forged body userId
      const logoutRes = await logoutRoute(
        new NextRequest("http://127.0.0.1:3000/api/v1/auth/logout", {
          method: "POST",
          headers: { authorization: `Bearer ${tokenV1}`, "content-type": "application/json" },
          body: JSON.stringify({ userId: otherUserId }),
        })
      );
      assert.equal(logoutRes.status, 200);
      assert.equal(currentVersion, 2);

      // 3. Repeated logout with already-revoked token does not roll back or crash
      const repeatLogoutRes = await logoutRoute(makeReq(tokenV1, "http://127.0.0.1:3000/api/v1/auth/logout"));
      assert.equal(repeatLogoutRes.status, 200);
      assert.equal(currentVersion, 2);

      // 4. Old Bearer token rejected on general ERP API (/auth/me) -> 401
      const revokedMe = await meRoute(makeReq(tokenV1));
      assert.equal(revokedMe.status, 401);

      // 5. Old Bearer token rejected on Admin permission API -> unauthorized
      const adminPerm = await requirePermission(makeReq(tokenV1), PERMISSIONS.USERS_READ);
      assert.equal(adminPerm.user, null);
      assert.equal(adminPerm.authorized, false);

      // 6. Old Bearer token rejected on Delivery API -> 401
      const drvTokenV1 = signToken({
        userId,
        email: "drv@erp.local",
        name: "Driver",
        role: "delivery_staff",
        tokenVersion: 1,
      });
      const drvRes = await authenticateDriverRequest(makeReq(drvTokenV1));
      assert.ok(drvRes.error);
      assert.equal(drvRes.error.status, 401);
    } finally {
      mock.restore();
    }
  });

  test("rejects missing/invalid tokenVersion, missing user, expired/invalid signature, and fails closed on DB error", async () => {
    const mock = mockDbUser((id) => {
      if (id === "throw") throw new Error("Simulated DB failure");
      if (id === otherUserId) return null;
      return { _id: userId, status: "active", isDeleted: false, role: "admin" }; // legacy DB user without tokenVersion -> defaults to 0
    });

    try {
      // 1. Legacy DB user without tokenVersion field works when JWT has tokenVersion: 0
      const zeroToken = signToken({ userId, email: "a@b.c", name: "A", role: "admin", tokenVersion: 0 });
      const ok = await getSessionUser(
        new NextRequest("http://127.0.0.1:3000/api/v1/orders", {
          headers: { authorization: `Bearer ${zeroToken}` },
        })
      );
      assert.ok(ok);

      // 2. Missing tokenVersion in legacy JWT -> rejected (401 / null)
      const legacyNoVer = signToken({ userId, email: "a@b.c", name: "A", role: "admin" });
      assert.equal(
        await getSessionUser(
          new NextRequest("http://127.0.0.1:3000/api/v1/orders", {
            headers: { authorization: `Bearer ${legacyNoVer}` },
          })
        ),
        null
      );

      // 3. Invalid tokenVersion type -> rejected
      const badTypeToken = signToken({
        userId,
        email: "a@b.c",
        name: "A",
        role: "admin",
        tokenVersion: "0",
      });
      assert.equal(
        await getSessionUser(
          new NextRequest("http://127.0.0.1:3000/api/v1/orders", {
            headers: { authorization: `Bearer ${badTypeToken}` },
          })
        ),
        null
      );

      // 4. Missing user record -> rejected
      const missingUserToken = signToken({
        userId: otherUserId,
        email: "x@b.c",
        name: "X",
        role: "admin",
        tokenVersion: 0,
      });
      assert.equal(
        await getSessionUser(
          new NextRequest("http://127.0.0.1:3000/api/v1/orders", {
            headers: { authorization: `Bearer ${missingUserToken}` },
          })
        ),
        null
      );

      // 5. Expired JWT -> rejected
      const expiredToken = signToken(
        { userId, email: "a@b.c", name: "A", role: "admin", tokenVersion: 0 },
        "-10s"
      );
      assert.equal(
        await getSessionUser(
          new NextRequest("http://127.0.0.1:3000/api/v1/orders", {
            headers: { authorization: `Bearer ${expiredToken}` },
          })
        ),
        null
      );

      // 6. Invalid JWT signature -> rejected
      const forgedToken = jwt.sign(
        { userId, email: "a@b.c", name: "A", role: "admin", tokenVersion: 0 },
        "wrong_signing_secret_1234567890"
      );
      assert.equal(
        await getSessionUser(
          new NextRequest("http://127.0.0.1:3000/api/v1/orders", {
            headers: { authorization: `Bearer ${forgedToken}` },
          })
        ),
        null
      );

      // 7. Database lookup failure -> fails closed (returns null)
      User.findById = () => ({
        select: () => ({
          lean: async () => {
            throw new Error("Simulated DB outage");
          },
        }),
      });
      assert.equal(
        await getSessionUser(
          new NextRequest("http://127.0.0.1:3000/api/v1/orders", {
            headers: { authorization: `Bearer ${zeroToken}` },
          })
        ),
        null
      );
    } finally {
      mock.restore();
    }
  });
});
