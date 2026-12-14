import fs from "node:fs";
import path from "node:path";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const rootDir = process.cwd();
const envPath = path.join(rootDir, ".env");
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq > 0) {
      const k = trimmed.slice(0, eq).trim();
      let v = trimmed.slice(eq + 1).trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
        v = v.slice(1, -1);
      }
      if (!process.env[k]) process.env[k] = v;
    }
  }
}

const uri = process.env.MONGODB_URI || process.env.MONGODB_URL;
if (!uri) throw new Error("Missing MONGODB_URL/MONGODB_URI");

const BASE_URL = process.env.AUDIT_BASE_URL || "http://127.0.0.1:3099";
const TAG = "FINAL_REMEDIATION_VERIFY_2026_12_14_001";

async function api(urlPath, token, method = "GET", body = undefined, extraHeaders = {}) {
  const res = await fetch(`${BASE_URL}${urlPath}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...extraHeaders,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  return { status: res.status, json };
}

async function login(email, password) {
  const res = await fetch(`${BASE_URL}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const json = await res.json();
  return { status: res.status, token: json?.data?.token || json?.token };
}

async function main() {
  await mongoose.connect(uri);
  const db = mongoose.connection.db;
  if (db.databaseName !== "mother-company-delar-staging") {
    throw new Error(`Refusing to run on non-staging DB: ${db.databaseName}`);
  }

  const business = await db.collection("businesses").findOne({ status: "active" });
  const dealerships = await db
    .collection("dealerships")
    .find({ businessId: business._id, status: "active" })
    .limit(2)
    .toArray();
  const dlrA = dealerships[0];
  const dlrB = dealerships[1] || dealerships[0];
  const warehouse =
    (await db.collection("warehouses").findOne({ businessId: business._id, isCentral: true })) ||
    (await db.collection("warehouses").findOne({ businessId: business._id, status: "active" }));
  const category = await db.collection("categories").findOne({});
  const customer = await db.collection("customers").findOne({ businessId: business._id });

  const ts = Date.now();
  const pw = "RemVerify#2026!";
  const pwHash = await bcrypt.hash(pw, 10);

  const mgrEmail = `rem_mgr_${ts}@test.local`;
  const dlrBEmail = `rem_dlrb_${ts}@test.local`;
  const drvEmail = `rem_drv_${ts}@test.local`;

  const mgrRes = await db.collection("users").insertOne({
    name: `${TAG} Manager`,
    email: mgrEmail,
    passwordHash: pwHash,
    role: "admin",
    businessId: business._id,
    status: "active",
    isDeleted: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  const dlrBRes = await db.collection("users").insertOne({
    name: `${TAG} Dealership B Admin`,
    email: dlrBEmail,
    passwordHash: pwHash,
    role: "dealership_admin",
    businessId: business._id,
    dealershipId: dlrB._id,
    status: "active",
    isDeleted: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  await db.collection("dealershipmemberships").insertOne({
    userId: dlrBRes.insertedId,
    businessId: business._id,
    dealershipId: dlrB._id,
    role: "dealership_admin",
    status: "active",
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  const drvRes = await db.collection("users").insertOne({
    name: `${TAG} Driver`,
    email: drvEmail,
    passwordHash: pwHash,
    role: "delivery_staff",
    businessId: business._id,
    dealershipId: dlrA._id,
    status: "active",
    isDeleted: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  await db.collection("dealershipmemberships").insertOne({
    userId: drvRes.insertedId,
    businessId: business._id,
    dealershipId: dlrA._id,
    role: "delivery_staff",
    status: "active",
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  const mgrToken = (await login(mgrEmail, pw)).token;
  const dlrBToken = (await login(dlrBEmail, pw)).token;
  const drvToken = (await login(drvEmail, pw)).token;

  // Synthetic Product & Variant
  const sku = `REM-${ts}`;
  const prodRes = await db.collection("products").insertOne({
    businessId: business._id,
    name: `${TAG} Product`,
    slug: `${TAG.toLowerCase()}-${ts}`,
    sku,
    categoryId: category._id,
    unit: "pcs",
    uom: "pcs",
    productType: "simple",
    hasVariants: false,
    status: "active",
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  const varRes = await db.collection("productvariants").insertOne({
    businessId: business._id,
    productId: prodRes.insertedId,
    variantName: "Standard",
    sku,
    purchasePrice: 110,
    customerPrice: 200,
    retailPrice: 240,
    status: "active",
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  await db.collection("inventorybalances").insertOne({
    businessId: business._id,
    dealershipId: dlrA._id,
    warehouseId: warehouse._id,
    productId: prodRes.insertedId,
    variantId: varRes.insertedId,
    onHandQuantity: 30,
    reservedQuantity: 5,
    availableQuantity: 25,
    stockInTransit: 0,
    damagedQuantity: 0,
    lastUpdated: new Date(),
  });
  // Ensure FSMS DealershipProduct assignment if dealership has assigned products
  await db.collection("dealershipproducts").insertOne({
    businessId: business._id,
    dealershipId: dlrA._id,
    productId: prodRes.insertedId,
    isAvailable: true,
    status: "active",
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  // =========================================================================
  // 1. AC-01: Historical Order Missing costPrice -> Update -> Deliver -> Journal
  // =========================================================================
  const histOrderRes = await db.collection("orders").insertOne({
    orderNumber: `SO-HIST-${ts}`,
    businessId: business._id,
    dealershipId: dlrA._id,
    source: "admin_dashboard",
    customerId: customer._id,
    warehouseId: warehouse._id,
    items: [
      {
        productId: prodRes.insertedId,
        variantId: varRes.insertedId,
        name: `${TAG} Product`,
        sku,
        quantity: 2,
        customerPriceSnapshot: 200,
        retailPriceSnapshot: 240,
        unitPrice: 200,
        discount: 0,
        subtotal: 400,
      },
    ],
    subtotal: 400,
    discountTotal: 0,
    taxTotal: 0,
    grandTotal: 400,
    paidAmount: 0,
    receivableAmount: 400,
    orderStatus: "CONFIRMED",
    fulfillmentStatus: "unfulfilled",
    paymentStatus: "unpaid",
    orderDate: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  const histOrderId = String(histOrderRes.insertedId);

  const listDriverDenied = await api("/api/v1/orders/missing-cost-price", drvToken);
  const listMgrOk = await api("/api/v1/orders/missing-cost-price", mgrToken);
  const drvUpdateDenied = await api(`/api/v1/orders/${histOrderId}/cost-price`, drvToken, "POST", {
    orderItemId: String(varRes.insertedId),
    newCostPrice: 135,
    reason: "Driver attempt",
  });
  const dlrBCrossDenied = await api(`/api/v1/orders/${histOrderId}/cost-price`, dlrBToken, "POST", {
    orderItemId: String(varRes.insertedId),
    newCostPrice: 135,
    reason: "Cross dealership attempt",
  });
  const negCostDenied = await api(`/api/v1/orders/${histOrderId}/cost-price`, mgrToken, "POST", {
    orderItemId: String(varRes.insertedId),
    newCostPrice: -50,
    reason: "Negative cost",
  });
  const validCostUpdate = await api(`/api/v1/orders/${histOrderId}/cost-price`, mgrToken, "POST", {
    orderItemId: String(varRes.insertedId),
    newCostPrice: 135,
    reason: "Verified supplier invoice #991",
    idempotencyKey: `key_${ts}`,
  });
  const idempCostReplay = await api(`/api/v1/orders/${histOrderId}/cost-price`, mgrToken, "POST", {
    orderItemId: String(varRes.insertedId),
    newCostPrice: 135,
    reason: "Verified supplier invoice #991",
    idempotencyKey: `key_${ts}`,
  });
  const overwriteDenied = await api(`/api/v1/orders/${histOrderId}/cost-price`, mgrToken, "POST", {
    orderItemId: String(varRes.insertedId),
    newCostPrice: 150,
    reason: "Overwrite attempt",
  });

  // Dispatch & deliver histOrder -> verify COGS uses 2 * 135 = 270
  const disp1 = await api("/api/v1/delivery/dispatches", mgrToken, "POST", {
    warehouseId: String(warehouse._id),
    orderIds: [histOrderId],
    deliverymanId: String(drvRes.insertedId),
  });
  const disp1Id = disp1.json?.data?._id;
  await api(`/api/v1/delivery/dispatches/${disp1Id}/load`, mgrToken, "POST", {});
  await api(`/api/v1/delivery/dispatches/${disp1Id}/start`, drvToken, "POST", {});
  const deliv1 = await api(`/api/v1/delivery/dispatches/${disp1Id}/deliveries`, drvToken, "POST", {
    stops: [
      {
        orderId: histOrderId,
        status: "delivered",
        deliveredItems: [{ variantId: String(varRes.insertedId), deliveredQuantity: 2 }],
        cashCollected: 300,
        collectionIdempotencyKey: `${TAG}_hist_col`,
      },
    ],
  });
  const histJournals = await db
    .collection("journalentries")
    .find({ sourceId: histOrderId, sourceType: "sales_fulfillment" })
    .toArray();
  const postJournalEditBlocked = await api(`/api/v1/orders/${histOrderId}/cost-price`, mgrToken, "POST", {
    orderItemId: String(varRes.insertedId),
    newCostPrice: 140,
    reason: "Post-journal edit",
  });

  // =========================================================================
  // 2. UX-01: Variance Approval Workflow on disp1
  // =========================================================================
  const closePending = await api(`/api/v1/delivery/dispatches/${disp1Id}/close`, mgrToken, "POST", {
    cashDeposited: 250,
    notes: "50 BDT shortage",
  });
  const drvApproveVar403 = await api(
    `/api/v1/delivery/dispatches/${disp1Id}/approve-variance`,
    drvToken,
    "POST",
    { reason: "Driver self-approve" }
  );
  const mgrApproveVar200 = await api(
    `/api/v1/delivery/dispatches/${disp1Id}/approve-variance`,
    mgrToken,
    "POST",
    { reason: "Approved 50 BDT shortage" }
  );
  const dupApproveVar400 = await api(
    `/api/v1/delivery/dispatches/${disp1Id}/approve-variance`,
    mgrToken,
    "POST",
    { reason: "Duplicate approve" }
  );

  // =========================================================================
  // 3. FSMS-01: Dealership Customer Price Override via FSMS Reserve Endpoint
  // =========================================================================
  await db.collection("dealershipprices").insertOne({
    businessId: business._id,
    dealershipId: dlrA._id,
    productId: prodRes.insertedId,
    variantId: varRes.insertedId,
    purchasePrice: 115,
    customerPrice: 175,
    retailPrice: 220,
    currency: "BDT",
    status: "active",
    effectiveFrom: new Date(Date.now() - 60000),
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  const fsmsReserve = await api(
    "/api/v1/integrations/field-sales/orders/reserve",
    null,
    "POST",
    {
      customerId: String(customer._id),
      dealershipId: String(dlrA._id),
      externalOrderId: `FSMS-EXT-${ts}`,
      idempotencyKey: `FSMS-IDEMP-${ts}`,
      items: [{ sku, quantity: 3 }],
      notes: `${TAG} FSMS override test`,
    },
    {
      "x-api-key": process.env.FIELD_SALES_API_KEY || "",
      "x-api-secret": process.env.FIELD_SALES_API_SECRET || "",
    }
  );
  const fsmsOrderId = fsmsReserve.json?.data?.orderId;
  const fsmsOrderDoc = fsmsOrderId
    ? await db.collection("orders").findOne({ _id: new mongoose.Types.ObjectId(fsmsOrderId) })
    : null;

  // Deliver FSMS order and verify revenue uses 3 * 175 = 525 and COGS uses 3 * 115 = 345
  let fsmsJournalLines = [];
  if (fsmsOrderId) {
    const disp2 = await api("/api/v1/delivery/dispatches", mgrToken, "POST", {
      warehouseId: String(warehouse._id),
      orderIds: [fsmsOrderId],
      deliverymanId: String(drvRes.insertedId),
    });
    const disp2Id = disp2.json?.data?._id;
    await api(`/api/v1/delivery/dispatches/${disp2Id}/load`, mgrToken, "POST", {});
    await api(`/api/v1/delivery/dispatches/${disp2Id}/start`, drvToken, "POST", {});
    await api(`/api/v1/delivery/dispatches/${disp2Id}/deliveries`, drvToken, "POST", {
      stops: [
        {
          orderId: fsmsOrderId,
          status: "delivered",
          deliveredItems: [{ variantId: String(varRes.insertedId), deliveredQuantity: 3 }],
        },
      ],
    });
    const j = await db
      .collection("journalentries")
      .findOne({ sourceId: fsmsOrderId, sourceType: "sales_fulfillment" });
    fsmsJournalLines = (j?.lines || []).map((l) => ({
      accountCode: l.accountCode,
      debit: l.debit,
      credit: l.credit,
    }));
  }

  const out = {
    tag: TAG,
    db: db.databaseName,
    ac01: {
      listDriverDeniedStatus: listDriverDenied.status,
      listMgrOkStatus: listMgrOk.status,
      drvUpdateDeniedStatus: drvUpdateDenied.status,
      dlrBCrossDeniedStatus: dlrBCrossDenied.status,
      negCostDeniedStatus: negCostDenied.status,
      validCostUpdateStatus: validCostUpdate.status,
      historyCountAfterFirst: validCostUpdate.json?.data?.costPriceHistory?.length,
      idempCostReplayStatus: idempCostReplay.status,
      historyCountAfterReplay: idempCostReplay.json?.data?.costPriceHistory?.length,
      overwriteDeniedStatus: overwriteDenied.status,
      deliveryStatus: deliv1.status,
      histJournalLines: histJournals[0]?.lines?.map((l) => ({
        accountCode: l.accountCode,
        debit: l.debit,
        credit: l.credit,
      })),
      postJournalEditBlockedStatus: postJournalEditBlocked.status,
    },
    ux01: {
      closePendingStatus: closePending.status,
      varianceApprovalStatusAfterClose: closePending.json?.data?.reconciliation?.varianceApprovalStatus,
      drvApproveVar403: drvApproveVar403.status,
      mgrApproveVar200: mgrApproveVar200.status,
      varianceApprovalStatusAfterApprove: mgrApproveVar200.json?.data?.reconciliation?.varianceApprovalStatus,
      historyCount: mgrApproveVar200.json?.data?.reconciliation?.varianceApprovalHistory?.length,
      dupApproveVar400: dupApproveVar400.status,
    },
    fsms01: {
      fsmsReserveStatus: fsmsReserve.status,
      orderCustomerPriceSnapshot: fsmsOrderDoc?.items?.[0]?.customerPriceSnapshot,
      orderUnitPrice: fsmsOrderDoc?.items?.[0]?.unitPrice,
      orderCostPrice: fsmsOrderDoc?.items?.[0]?.costPrice,
      orderPriceSource: fsmsOrderDoc?.items?.[0]?.priceSource,
      orderGrandTotal: fsmsOrderDoc?.grandTotal,
      fsmsJournalLines,
    },
  };

  const outPath = path.join(
    rootDir,
    "artifacts",
    "delivery-management-final-remediation",
    "remediation_staging_output.json"
  );
  fs.writeFileSync(outPath, JSON.stringify(out, null, 2));
  console.log("REMEDIATION_STAGING_COMPLETE", outPath);
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
