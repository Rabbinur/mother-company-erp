import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { signToken } from "../src/lib/auth/jwt.ts";
import { getSessionUser } from "../src/lib/auth/session.ts";

describe("Mother ERP Session Business Context", () => {
  it("preserves businessId and dealershipId in verified session token payload", async () => {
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
  });
});
