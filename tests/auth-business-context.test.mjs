import { describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { NextRequest } from "next/server";
import { signToken } from "../src/lib/auth/jwt.ts";
import { getSessionUser } from "../src/lib/auth/session.ts";
import { User } from "../src/models/User.ts";

describe("Mother ERP Session Business Context", () => {
  it("preserves businessId and dealershipId in verified session token payload", async () => {
    const origReady = Object.getOwnPropertyDescriptor(mongoose.connection, "readyState");
    const origFindById = User.findById;
    Object.defineProperty(mongoose.connection, "readyState", { value: 1, configurable: true });
    User.findById = () => ({
      select: () => ({
        lean: async () => ({
          _id: new mongoose.Types.ObjectId("507f1f77bcf86cd799439011"),
          status: "active",
          isDeleted: false,
          role: "admin",
          tokenVersion: 1,
        }),
      }),
    });

    try {
      const token = signToken({
        userId: "507f1f77bcf86cd799439011",
        businessId: "507f1f77bcf86cd799439012",
        dealershipId: "507f1f77bcf86cd799439013",
        email: "admin@erp.local",
        name: "ERP Admin",
        role: "admin",
        tokenVersion: 1,
      });

      const req = new NextRequest("http://127.0.0.1:3001/api/v1/dashboard/executive", {
        headers: { cookie: `mc_erp_token=${token}` },
      });

      const session = await getSessionUser(req);
      assert.ok(session);
      assert.equal(session.businessId, "507f1f77bcf86cd799439012");
      assert.equal(session.dealershipId, "507f1f77bcf86cd799439013");
    } finally {
      if (origReady) Object.defineProperty(mongoose.connection, "readyState", origReady);
      User.findById = origFindById;
    }
  });

  it("backfills businessId from authoritative dbUser when absent in JWT and keeps super_admin undefined", async () => {
    const origReady = Object.getOwnPropertyDescriptor(mongoose.connection, "readyState");
    const origFindById = User.findById;
    Object.defineProperty(mongoose.connection, "readyState", { value: 1, configurable: true });

    let mockDbUser = {
      _id: new mongoose.Types.ObjectId("507f1f77bcf86cd799439021"),
      status: "active",
      isDeleted: false,
      role: "owner",
      businessId: new mongoose.Types.ObjectId("507f1f77bcf86cd799439022"),
      tokenVersion: 1,
    };

    User.findById = () => ({
      select: () => ({
        lean: async () => mockDbUser,
      }),
    });

    try {
      const token = signToken({
        userId: "507f1f77bcf86cd799439021",
        email: "owner@erp.local",
        name: "Owner",
        role: "owner",
        tokenVersion: 1,
      });
      const req = new NextRequest("http://127.0.0.1:3001/api/v1/dashboard/executive", {
        headers: { cookie: `mc_erp_token=${token}` },
      });
      const ownerSession = await getSessionUser(req);
      assert.ok(ownerSession);
      assert.equal(ownerSession.businessId, "507f1f77bcf86cd799439022");

      mockDbUser = {
        _id: new mongoose.Types.ObjectId("507f1f77bcf86cd799439021"),
        status: "active",
        isDeleted: false,
        role: "super_admin",
        tokenVersion: 1,
      };
      const superSession = await getSessionUser(req);
      assert.ok(superSession);
      assert.equal(superSession.businessId, undefined);
    } finally {
      if (origReady) Object.defineProperty(mongoose.connection, "readyState", origReady);
      User.findById = origFindById;
    }
  });
});
