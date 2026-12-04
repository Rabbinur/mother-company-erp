import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { proxy } from "../src/proxy.ts";
import { signToken } from "../src/lib/auth/jwt.ts";

describe("Mother ERP SSR Authentication Proxy Guard", () => {
  it("redirects unauthenticated requests to /dashboard to /login", () => {
    const req = new NextRequest("http://127.0.0.1:3001/dashboard");
    const res = proxy(req);
    assert.equal(res.status, 307);
    assert.equal(new URL(res.headers.get("location") || "").pathname, "/login");
    assert.equal(res.headers.get("cache-control"), "no-store");
  });

  it("redirects invalid or expired JWT cookies on /dashboard to /login", () => {
    const expiredToken = signToken(
      { userId: "u1", email: "a@b.com", name: "Admin", role: "admin" },
      "-10s"
    );
    const req = new NextRequest("http://127.0.0.1:3001/dashboard", {
      headers: { cookie: `mc_erp_token=${expiredToken}` },
    });
    const res = proxy(req);
    assert.equal(res.status, 307);
    assert.equal(new URL(res.headers.get("location") || "").pathname, "/login");
  });

  it("allows authenticated JWT cookies to access /dashboard", () => {
    const validToken = signToken({
      userId: "u1",
      email: "a@b.com",
      name: "Admin",
      role: "admin",
    });
    const req = new NextRequest("http://127.0.0.1:3001/dashboard", {
      headers: { cookie: `mc_erp_token=${validToken}` },
    });
    const res = proxy(req);
    assert.equal(res.status, 200);
  });

  it("allows /login without authentication without redirect loops", () => {
    const req = new NextRequest("http://127.0.0.1:3001/login");
    const res = proxy(req);
    assert.equal(res.status, 200);
  });
});
