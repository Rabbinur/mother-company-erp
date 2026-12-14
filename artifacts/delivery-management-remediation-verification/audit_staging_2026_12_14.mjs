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
if (!uri) {
  throw new Error("Missing MONGODB_URL/MONGODB_URI");
}

const BASE_URL = process.env.AUDIT_BASE_URL || "http://127.0.0.1:3099";
const TAG = "FINAL_AUDIT_VERIFY_2026_12_14";
const PREV_TAG = "DELIVERY_REMEDIATION_VERIFY_2026_12_14_001";

async function api(urlPath, token, method = "GET", body = undefined) {
  const res = await fetch(`${BASE_URL}${urlPath}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}`, Cookie: token.includes("=") ? token : `auth_token=${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  return { status: res.status, json, headers: res.headers };
}

async function login(email, password) {
  const res = await fetch(`${BASE_URL}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const json = await res.json();
  const bearer = json?.data?.token || json?.token;
  return { status: res.status, token: bearer, json };
}

async function main() {
  await mongoose.connect(uri);
  const db = mongoose.connection.db;
  if (!db.databaseName.includes("staging")) {
    throw new Error(`Refusing to run on non-staging database: ${db.databaseName}`);
  }
  console.log("CONNECTED_DB:", db.databaseName);

  const report = {
    tag: TAG,
    prevTag: PREV_TAG,
    timestamp: new Date().toISOString(),
    partA_prevReconciliation: {},
    partB_liveAudit: {},
  };

  // =========================================================================
  // PART A: READ-ONLY RECONCILIATION OF DELIVERY_REMEDIATION_VERIFY_2026_12_14_001
  // =========================================================================
  const prevProd = await db.collection("products").findOne({ name: new RegExp(PREV_TAG, "i") });
  if (prevProd) {
    const prevMovements = await db
      .collection("stockmovements")
      .find({ productId: prevProd._id })
      .sort({ createdAt: 1 })
      .toArray();
    const prevBalances = await db
      .collection("inventorybalances")
      .find({ productId: prevProd._id })
      .toArray();
    const prevOrders = await db
      .collection("orders")
      .find({ "items.productId": prevProd._id })
      .toArray();
    const prevOrderIds = prevOrders.map((o) => o._id);
    const prevDispatches = await db
      .collection("dispatches")
      .find({ "orders.orderId": { $in: prevOrderIds } })
      .toArray();
    const prevCollections = await db
      .collection("deliverycollections")
      .find({ orderId: { $in: prevOrderIds } })
      .toArray();
    const prevJournals = await db
      .collection("journalentries")
      .find({
        $or: [
          { sourceId: { $in: prevOrderIds.map(String) } },
          { narration: new RegExp(prevOrders.map((o) => o.orderNumber).join("|") || "NONE", "i") },
        ],
      })
      .toArray();

    // Recompute movement ledger
    let calcOnHand = 0;
    let calcReserved = 0;
    let calcInTransit = 0;
    let calcDamaged = 0;
    const movementSummary = prevMovements.map((m) => {
      if (m.type === "opening_stock" || m.type === "stock_in" || m.type === "purchase_receipt") {
        calcOnHand += m.quantity;
      } else if (m.type === "reservation") {
        calcReserved += m.quantity;
      } else if (m.type === "reservation_release") {
        calcReserved -= Math.abs(m.quantity);
      } else if (m.type === "dispatch_load") {
        calcInTransit += m.quantity;
      } else if (m.type === "delivery_fulfillment" || m.type === "sale_out") {
        calcOnHand -= Math.abs(m.quantity);
        calcReserved -= Math.abs(m.quantity);
        calcInTransit -= Math.abs(m.quantity);
      } else if (m.type === "dispatch_damage") {
        calcInTransit -= Math.abs(m.quantity);
        calcDamaged += Math.abs(m.quantity);
      } else if (m.type === "undelivered_return") {
        calcInTransit -= Math.abs(m.quantity);
      } else if (m.type === "dispatch_unload") {
        calcInTransit -= Math.abs(m.quantity);
      }
      return {
        movementNumber: m.movementNumber,
        type: m.type,
        quantity: m.quantity,
        prevOnHand: m.previousOnHand,
        newOnHand: m.newOnHand,
        prevReserved: m.previousReserved,
        newReserved: m.newReserved,
        referenceType: m.referenceType,
        referenceId: m.referenceId,
      };
    });

    const journalChecks = prevJournals.map((j) => {
      const debitSum = (j.lines || []).reduce((s, l) => s + Number(l.debit || 0), 0);
      const creditSum = (j.lines || []).reduce((s, l) => s + Number(l.credit || 0), 0);
      return {
        journalNumber: j.journalNumber,
        sourceType: j.sourceType,
        debitSum: Math.round(debitSum * 100) / 100,
        creditSum: Math.round(creditSum * 100) / 100,
        balanced: Math.abs(debitSum - creditSum) < 0.01,
      };
    });

    report.partA_prevReconciliation = {
      productFound: true,
      productId: String(prevProd._id),
      sku: prevProd.sku,
      movementCount: prevMovements.length,
      movements: movementSummary,
      recomputedFromLedger: {
        onHand: calcOnHand,
        reserved: calcReserved,
        available: calcOnHand - calcReserved,
        inTransit: calcInTransit,
        damaged: calcDamaged,
      },
      storedBalance: prevBalances.map((b) => ({
        onHandQuantity: b.onHandQuantity,
        reservedQuantity: b.reservedQuantity,
        availableQuantity: b.availableQuantity,
        stockInTransit: b.stockInTransit,
        damagedQuantity: b.damagedQuantity,
      })),
      orders: prevOrders.map((o) => ({
        orderNumber: o.orderNumber,
        orderStatus: o.orderStatus,
        grandTotal: o.grandTotal,
        paidAmount: o.paidAmount,
        paymentStatus: o.paymentStatus,
      })),
      dispatches: prevDispatches.map((d) => ({
        dispatchNumber: d.dispatchNumber,
        status: d.status,
        items: d.items,
        reconciliation: d.reconciliation,
      })),
      collections: prevCollections.map((c) => ({
        idempotencyKey: c.idempotencyKey,
        amount: c.amount,
        status: c.status,
      })),
      journalChecks,
    };
  } else {
    report.partA_prevReconciliation = { productFound: false };
  }

  // =========================================================================
  // PART B: LIVE API AUDIT TESTS (ISOLATED FIXTURES WITH TAG)
  // =========================================================================
  const business = await db.collection("businesses").findOne({ status: "active" });
  const dealerships = await db.collection("dealerships").find({ businessId: business._id, status: "active" }).limit(2).toArray();
  const dlrA = dealerships[0];
  const dlrB = dealerships[1] || dealerships[0];
  const warehouse = await db.collection("warehouses").findOne({ businessId: business._id, status: "active" });
  const category = await db.collection("categories").findOne({});
  const customer = await db.collection("customers").findOne({ businessId: business._id });

  const pw = "AuditTest#2026!";
  const pwHash = await bcrypt.hash(pw, 10);
  const ts = Date.now();

  const mgrEmail = `audit_mgr_${ts}@test.local`;
  const dlrAdminEmail = `audit_dlr_${ts}@test.local`;
  const driverEmail = `audit_drv_${ts}@test.local`;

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
  const dlrAdminRes = await db.collection("users").insertOne({
    name: `${TAG} Dealership Admin`,
    email: dlrAdminEmail,
    passwordHash: pwHash,
    role: "dealership_admin",
    businessId: business._id,
    dealershipId: dlrA._id,
    status: "active",
    isDeleted: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  await db.collection("dealershipmemberships").insertOne({
    userId: dlrAdminRes.insertedId,
    businessId: business._id,
    dealershipId: dlrA._id,
    role: "dealership_admin",
    status: "active",
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  const driverRes = await db.collection("users").insertOne({
    name: `${TAG} Driver`,
    email: driverEmail,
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
    userId: driverRes.insertedId,
    businessId: business._id,
    dealershipId: dlrA._id,
    role: "delivery_staff",
    status: "active",
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  const mgrLogin = await login(mgrEmail, pw);
  const dlrLogin = await login(dlrAdminEmail, pw);
  const drvLogin = await login(driverEmail, pw);

  // 1. Stale JWT & Removed Membership test
  const activeListBefore = await api("/api/v1/delivery/dispatches", dlrLogin.token);
  await db.collection("dealershipmemberships").updateOne(
    { userId: dlrAdminRes.insertedId },
    { $set: { status: "suspended" } }
  );
  const staleListAfterSuspend = await api("/api/v1/delivery/dispatches", dlrLogin.token);
  const staleReconAfterSuspend = await api("/api/v1/delivery/reconciliation", dlrLogin.token);
  // Restore active membership for remaining tests
  await db.collection("dealershipmemberships").updateOne(
    { userId: dlrAdminRes.insertedId },
    { $set: { status: "active" } }
  );

  // Driver trying to view another user's reconciliation
  const drvCrossRecon = await api(`/api/v1/delivery/reconciliation?deliverymanId=${mgrRes.insertedId}`, drvLogin.token);

  // 2. Manual costPrice + Snapshot + COGS Accuracy + Missing costPrice block
  const prodRes = await db.collection("products").insertOne({
    businessId: business._id,
    name: `${TAG} Product`,
    slug: `${TAG.toLowerCase()}-${ts}`,
    sku: `AUD-${ts}`,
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
    sku: `AUD-${ts}`,
    purchasePrice: 120,
    customerPrice: 200,
    retailPrice: 250,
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
    onHandQuantity: 20,
    reservedQuantity: 10,
    availableQuantity: 10,
    stockInTransit: 0,
    damagedQuantity: 0,
    lastUpdated: new Date(),
  });

  // Create two confirmed orders: one with saved costPrice 120, one with missing costPrice
  const ord1Res = await db.collection("orders").insertOne({
    orderNumber: `SO-AUD-${ts}-1`,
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
        sku: `AUD-${ts}`,
        quantity: 5,
        customerPriceSnapshot: 200,
        retailPriceSnapshot: 250,
        unitPrice: 200,
        costPrice: 120,
        discount: 0,
        subtotal: 1000,
      },
    ],
    subtotal: 1000,
    discountTotal: 0,
    taxTotal: 0,
    grandTotal: 1000,
    paidAmount: 0,
    receivableAmount: 1000,
    orderStatus: "CONFIRMED",
    fulfillmentStatus: "unfulfilled",
    paymentStatus: "unpaid",
    orderDate: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  const ord2NoCostRes = await db.collection("orders").insertOne({
    orderNumber: `SO-AUD-${ts}-2`,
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
        sku: `AUD-${ts}`,
        quantity: 5,
        customerPriceSnapshot: 200,
        retailPriceSnapshot: 250,
        unitPrice: 200,
        // costPrice intentionally omitted
        discount: 0,
        subtotal: 1000,
      },
    ],
    subtotal: 1000,
    discountTotal: 0,
    taxTotal: 0,
    grandTotal: 1000,
    paidAmount: 0,
    receivableAmount: 1000,
    orderStatus: "CONFIRMED",
    fulfillmentStatus: "unfulfilled",
    paymentStatus: "unpaid",
    orderDate: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  // Update product purchasePrice to 180 AFTER order confirmation to prove historical order COGS stays 120
  await api(`/api/v1/products/${prodRes.insertedId}`, mgrLogin.token, "PUT", { costPrice: 180 });
  const updatedVar = await db.collection("productvariants").findOne({ _id: varRes.insertedId });

  // Create Dispatch 1 for Order 1 (costPrice 120), load, start, partial deliver 3 units + cashCollected 500
  const disp1Create = await api("/api/v1/delivery/dispatches", mgrLogin.token, "POST", {
    warehouseId: String(warehouse._id),
    orderIds: [String(ord1Res.insertedId)],
    deliverymanId: String(driverRes.insertedId),
  });
  const disp1Id = disp1Create.json?.data?._id;
  await api(`/api/v1/delivery/dispatches/${disp1Id}/load`, mgrLogin.token, "POST", {});
  await api(`/api/v1/delivery/dispatches/${disp1Id}/start`, drvLogin.token, "POST", {});
  const deliv1 = await api(`/api/v1/delivery/dispatches/${disp1Id}/deliveries`, drvLogin.token, "POST", {
    stops: [
      {
        orderId: String(ord1Res.insertedId),
        status: "partially_delivered",
        deliveredItems: [{ variantId: String(varRes.insertedId), deliveredQuantity: 3 }],
        cashCollected: 500,
        collectionIdempotencyKey: `${TAG}_col_1`,
      },
    ],
  });

  // Check COGS journal for ord1 (should be 3 * 120 = 360, revenue 600)
  const ord1Journals = await db
    .collection("journalentries")
    .find({ sourceId: String(ord1Res.insertedId), sourceType: "sales_fulfillment" })
    .toArray();

  // Close Dispatch 1 with cash shortage (deposited 400 vs collected 500) without approveVariance -> pending_approval
  const closePending = await api(`/api/v1/delivery/dispatches/${disp1Id}/close`, mgrLogin.token, "POST", {
    cashDeposited: 400,
    notes: "100 BDT shortage reported",
  });
  // Driver tries to approve own variance -> 403
  const drvApproveAttempt = await api(
    `/api/v1/delivery/dispatches/${disp1Id}/approve-variance`,
    drvLogin.token,
    "POST",
    { reason: "Self approve" }
  );
  // Manager approves variance -> 200
  const mgrApprove = await api(
    `/api/v1/delivery/dispatches/${disp1Id}/approve-variance`,
    mgrLogin.token,
    "POST",
    { reason: "Verified shortage" }
  );
  // Manager tries to overwrite approved variance -> 400
  const mgrOverwrite = await api(
    `/api/v1/delivery/dispatches/${disp1Id}/approve-variance`,
    mgrLogin.token,
    "POST",
    { reason: "Overwrite" }
  );

  // Dispatch 2 for Order 2 (missing costPrice) -> should block with 400!
  const disp2Create = await api("/api/v1/delivery/dispatches", mgrLogin.token, "POST", {
    warehouseId: String(warehouse._id),
    orderIds: [String(ord2NoCostRes.insertedId)],
    deliverymanId: String(driverRes.insertedId),
  });
  const disp2Id = disp2Create.json?.data?._id;
  await api(`/api/v1/delivery/dispatches/${disp2Id}/load`, mgrLogin.token, "POST", {});
  await api(`/api/v1/delivery/dispatches/${disp2Id}/start`, drvLogin.token, "POST", {});
  const deliv2Blocked = await api(`/api/v1/delivery/dispatches/${disp2Id}/deliveries`, drvLogin.token, "POST", {
    stops: [
      {
        orderId: String(ord2NoCostRes.insertedId),
        status: "delivered",
        deliveredItems: [{ variantId: String(varRes.insertedId), deliveredQuantity: 5 }],
      },
    ],
  });

  report.partB_liveAudit = {
    staleJwtChecks: {
      activeListStatus: activeListBefore.status,
      staleListAfterSuspendStatus: staleListAfterSuspend.status,
      staleReconAfterSuspendStatus: staleReconAfterSuspend.status,
      driverCrossReconStatus: drvCrossRecon.status,
    },
    cogsChecks: {
      updatedVariantPurchasePrice: updatedVar?.purchasePrice,
      partialDeliveryStatus: deliv1.status,
      ord1JournalLines: ord1Journals[0]?.lines?.map((l) => ({
        accountCode: l.accountCode,
        debit: l.debit,
        credit: l.credit,
      })),
      missingCostBlockedStatus: deliv2Blocked.status,
      missingCostBlockedMessage: deliv2Blocked.json?.message || deliv2Blocked.json?.error,
    },
    cashVarianceChecks: {
      closePendingStatus: closePending.status,
      varianceApprovalStatusAfterClose: closePending.json?.data?.reconciliation?.varianceApprovalStatus,
      driverSelfApproveStatus: drvApproveAttempt.status,
      managerApproveStatus: mgrApprove.status,
      varianceApprovalStatusAfterApprove: mgrApprove.json?.data?.reconciliation?.varianceApprovalStatus,
      varianceApprovedBy: mgrApprove.json?.data?.reconciliation?.varianceApprovedBy,
      varianceApprovedAt: mgrApprove.json?.data?.reconciliation?.varianceApprovedAt,
      varianceApprovalReason: mgrApprove.json?.data?.reconciliation?.varianceApprovalReason,
      varianceHistoryCount: mgrApprove.json?.data?.reconciliation?.varianceApprovalHistory?.length,
      overwriteAttemptStatus: mgrOverwrite.status,
    },
  };

  const outPath = path.join(
    rootDir,
    "artifacts",
    "delivery-management-remediation-verification",
    "audit_final_output.json"
  );
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
  console.log("AUDIT_COMPLETE", outPath);
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
