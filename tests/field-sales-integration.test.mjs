import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { authenticateFieldSales } from "../src/lib/security/field-sales-auth.ts";

test("authenticateFieldSales fails closed when credentials are missing", () => {
  const prevKey = process.env.FIELD_SALES_API_KEY;
  const prevSecret = process.env.FIELD_SALES_API_SECRET;
  delete process.env.FIELD_SALES_API_KEY;
  delete process.env.FIELD_SALES_API_SECRET;

  const req = new NextRequest("http://localhost/api/v1/integrations/field-sales/products", {
    headers: { "x-api-key": "k", "x-api-secret": "s" },
  });
  const res = authenticateFieldSales(req);
  assert.equal(res.authenticated, false);

  if (prevKey !== undefined) process.env.FIELD_SALES_API_KEY = prevKey;
  if (prevSecret !== undefined) process.env.FIELD_SALES_API_SECRET = prevSecret;
});

test("authenticateFieldSales rejects key-only Bearer auth and requires key:secret or both headers", () => {
  const prevKey = process.env.FIELD_SALES_API_KEY;
  const prevSecret = process.env.FIELD_SALES_API_SECRET;
  process.env.FIELD_SALES_API_KEY = "test-fs-key-01";
  process.env.FIELD_SALES_API_SECRET = "test-fs-secret-01";

  const keyOnlyReq = new NextRequest("http://localhost/api/v1/integrations/field-sales/products", {
    headers: { authorization: "Bearer test-fs-key-01" },
  });
  assert.equal(authenticateFieldSales(keyOnlyReq).authenticated, false);

  const validBearerReq = new NextRequest("http://localhost/api/v1/integrations/field-sales/products", {
    headers: { authorization: "Bearer test-fs-key-01:test-fs-secret-01" },
  });
  assert.equal(authenticateFieldSales(validBearerReq).authenticated, true);

  const validHeadersReq = new NextRequest("http://localhost/api/v1/integrations/field-sales/products", {
    headers: {
      "x-api-key": "test-fs-key-01",
      "x-api-secret": "test-fs-secret-01",
    },
  });
  assert.equal(authenticateFieldSales(validHeadersReq).authenticated, true);

  const wrongSecretReq = new NextRequest("http://localhost/api/v1/integrations/field-sales/products", {
    headers: {
      "x-api-key": "test-fs-key-01",
      "x-api-secret": "wrong-secret",
    },
  });
  assert.equal(authenticateFieldSales(wrongSecretReq).authenticated, false);

  if (prevKey !== undefined) process.env.FIELD_SALES_API_KEY = prevKey;
  else delete process.env.FIELD_SALES_API_KEY;
  if (prevSecret !== undefined) process.env.FIELD_SALES_API_SECRET = prevSecret;
  else delete process.env.FIELD_SALES_API_SECRET;
});
