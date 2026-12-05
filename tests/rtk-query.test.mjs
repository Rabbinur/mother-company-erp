import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { makeStore } from "../src/redux/store.ts";
import { baseApi } from "../src/redux/services/baseApi.ts";
import { authApi } from "../src/redux/services/authApi.ts";
import { productApi } from "../src/redux/services/productApi.ts";

const originalFetch = globalThis.fetch;

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Phase 16: Mother ERP RTK Query Architecture", () => {
  let requests = [];

  beforeEach(() => {
    requests = [];
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("handles query success, search/pagination query params, and distinct filter cache keys", async () => {
    globalThis.fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input.url;
      requests.push({ url, method: init?.method || (typeof input !== "string" ? input.method : "GET") });
      return jsonResponse({
        success: true,
        data: [{ _id: "p1", name: "গুডলাক এ আর বলপেন", sku: "P15-001", unit: "pcs", productType: "simple", hasVariants: false, status: "active", variants: [], inventory: { onHand: 50, reserved: 0, available: 50 } }],
        meta: { page: 2, limit: 20, total: 57, totalPages: 3 },
      });
    };

    const store = makeStore();
    const res1 = await store.dispatch(
      productApi.endpoints.getProducts.initiate({ search: "গুডলাক", categoryId: "cat1", page: 2, limit: 20 })
    );
    const res2 = await store.dispatch(
      productApi.endpoints.getProducts.initiate({ search: "ম্যাট", page: 1, limit: 20 })
    );

    assert.equal(res1.status, "fulfilled");
    assert.equal(res1.data?.data.length, 1);
    assert.equal(res1.data?.meta?.total, 57);
    assert.equal(res2.status, "fulfilled");
    assert.equal(requests.length, 2);
    assert.match(requests[0].url, /\/api\/v1\/products\?/);
    assert.match(requests[0].url, /page=2/);
    assert.match(requests[0].url, /categoryId=cat1/);
    assert.match(requests[1].url, /page=1/);
  });

  it("handles query failure cleanly on 401/500 responses", async () => {
    globalThis.fetch = async () => jsonResponse({ success: false, message: "Unauthorized" }, 401);

    const store = makeStore();
    const res = await store.dispatch(productApi.endpoints.getProducts.initiate());

    assert.equal(res.status, "rejected");
    assert.equal(res.error?.status, 401);
  });

  it("handles mutation success, tag invalidation, and cache refetch", async () => {
    let fetchCount = 0;
    globalThis.fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input.url;
      const method = init?.method || (typeof input !== "string" ? input.method : "GET");
      if (url.includes("/products/p1") && method === "PUT") {
        return jsonResponse({ success: true, data: { _id: "p1", name: "Updated Pen", sku: "P15-001" } });
      }
      fetchCount += 1;
      return jsonResponse({
        success: true,
        data: [{ _id: "p1", name: fetchCount === 1 ? "Original Pen" : "Updated Pen", sku: "P15-001", unit: "pcs", productType: "simple", hasVariants: false, status: "active", variants: [], inventory: { onHand: 50, reserved: 0, available: 50 } }],
      });
    };

    const store = makeStore();
    const sub = store.dispatch(productApi.endpoints.getProducts.initiate());
    await sub;
    assert.equal(fetchCount, 1);

    const mut = await store.dispatch(
      productApi.endpoints.updateProduct.initiate({ id: "p1", body: { name: "Updated Pen" } })
    );
    assert.equal(mut.data?.success, true);

    // Wait briefly for RTK Query tag invalidation refetch
    await new Promise((r) => setTimeout(r, 25));
    assert.equal(fetchCount, 2);
    sub.unsubscribe();
  });

  it("handles mutation failure cleanly", async () => {
    globalThis.fetch = async () => jsonResponse({ success: false, message: "Duplicate SKU" }, 400);

    const store = makeStore();
    const res = await store.dispatch(
      productApi.endpoints.createProduct.initiate({ name: "Bad", sku: "DUP" })
    );

    assert.ok("error" in res);
    assert.equal(res.error?.status, 400);
  });

  it("supports updateQueryData optimistic cache update and resets entire API cache on logout", async () => {
    globalThis.fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input.url;
      const method = init?.method || (typeof input !== "string" ? input.method : "GET");
      requests.push({ url, method, credentials: init?.credentials || (typeof input !== "string" ? input.credentials : undefined) });
      if (url.includes("/auth/me")) {
        return jsonResponse({ success: true, data: { user: { userId: "u1", email: "admin@erp.local", name: "Admin", role: "admin" } } });
      }
      if (url.includes("/auth/logout")) {
        return jsonResponse({ success: true, data: null });
      }
      return jsonResponse({
        success: true,
        data: [{ _id: "p1", name: "Pen", sku: "P15-001", unit: "pcs", productType: "simple", hasVariants: false, status: "active", variants: [], inventory: { onHand: 50, reserved: 0, available: 50 } }],
      });
    };

    const store = makeStore();
    await store.dispatch(authApi.endpoints.getMe.initiate());
    await store.dispatch(productApi.endpoints.getProducts.initiate());

    store.dispatch(
      productApi.util.updateQueryData("getProducts", undefined, (draft) => {
        if (draft.data?.[0]) draft.data[0].name = "Optimistic Pen";
      })
    );
    const updatedState = productApi.endpoints.getProducts.select()(store.getState());
    assert.equal(updatedState.data?.data?.[0]?.name, "Optimistic Pen");

    // Verify credentials: include on auth request
    assert.equal(requests[0].credentials, "include");

    // Logout must clear all cached queries via resetApiState()
    await store.dispatch(authApi.endpoints.logout.initiate());
    const afterLogoutQueries = store.getState()[baseApi.reducerPath].queries;
    assert.equal(Object.keys(afterLogoutQueries).length, 0);
  });
});
