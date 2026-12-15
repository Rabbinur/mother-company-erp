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
const TAG_BACKEND = "DELIVERY_PWA_BACKEND_E2E_2026_12_15_001";
const TAG_ONLINE = "DELIVERY_PWA_ONLINE_E2E_2026_12_15_001";
const TAG_OFFLINE = "DELIVERY_PWA_OFFLINE_E2E_2026_12_15_001";

async function api(urlPath, token, method = "GET", body = undefined) {
  const res = await fetch(`${BASE_URL}${urlPath}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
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

  const ts = Date.now();
  const pw = "PwaVerify#2026!";
  const pwHash = await bcrypt.hash(pw, 10);

  const mgrEmail = `pwa_mgr_${ts}@test.local`;
  const drvAEmail = `pwa_drva_${ts}@test.local`;
  const drvBEmail = `pwa_drvb_${ts}@test.local`;

  await db.collection("users").insertOne({
    name: `${TAG_BACKEND} Manager`,
    email: mgrEmail,
    passwordHash: pwHash,
    role: "admin",
    businessId: business._id,
    status: "active",
    isDeleted: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  const drvARes = await db.collection("users").insertOne({
    name: `${TAG_BACKEND} Driver A`,
    email: drvAEmail,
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
    userId: drvARes.insertedId,
    businessId: business._id,
    dealershipId: dlrA._id,
    role: "delivery_staff",
    status: "active",
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  const drvBRes = await db.collection("users").insertOne({
    name: `${TAG_BACKEND} Driver B`,
    email: drvBEmail,
    passwordHash: pwHash,
    role: "delivery_staff",
    businessId: business._id,
    dealershipId: dlrB._id,
    status: "active",
    isDeleted: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  await db.collection("dealershipmemberships").insertOne({
    userId: drvBRes.insertedId,
    businessId: business._id,
    dealershipId: dlrB._id,
    role: "delivery_staff",
    status: "active",
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  const vehRes = await db.collection("vehicles").insertOne({
    registrationNumber: `PWA-${String(ts).slice(-6)}`,
    businessId: business._id,
    dealershipId: dlrA._id,
    vehicleType: "van",
    capacityWeightKg: 1000,
    capacityVolumeCft: 150,
    ownership: "owned",
    status: "active",
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  const custRes = await db.collection("customers").insertOne({
    customerCode: `CUST-PWA-${ts}`,
    name: `${TAG_BACKEND} Retailer`,
    shopName: `${TAG_BACKEND} Shop`,
    phone: `018${String(ts).slice(-8)}`,
    address: "Phulpur Main Rd",
    area: "Phulpur",
    customerType: "retailer",
    creditLimit: 0,
    openingBalance: 0,
    currentReceivable: 0,
    status: "active",
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  const sku = `PWA-SKU-${ts}`;
  const prodRes = await db.collection("products").insertOne({
    businessId: business._id,
    name: `${TAG_BACKEND} Product`,
    slug: `${TAG_BACKEND.toLowerCase()}-${ts}`,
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
    purchasePrice: 100,
    customerPrice: 150,
    retailPrice: 180,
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
    onHandQuantity: 40,
    reservedQuantity: 15,
    availableQuantity: 25,
    stockInTransit: 0,
    damagedQuantity: 0,
    lastUpdated: new Date(),
  });

  const makeOrder = async (suffix, qty = 5) => {
    const res = await db.collection("orders").insertOne({
      orderNumber: `SO-PWA-${ts}-${suffix}`,
      businessId: business._id,
      dealershipId: dlrA._id,
      source: "field_sales",
      customerId: custRes.insertedId,
      warehouseId: warehouse._id,
      deliveryArea: "Phulpur",
      items: [
        {
          productId: prodRes.insertedId,
          variantId: varRes.insertedId,
          name: `${TAG_BACKEND} Product`,
          sku,
          quantity: qty,
          customerPriceSnapshot: 150,
          retailPriceSnapshot: 180,
          unitPrice: 150,
          costPrice: 100,
          discount: 0,
          subtotal: qty * 150,
        },
      ],
      subtotal: qty * 150,
      discountTotal: 0,
      taxTotal: 0,
      grandTotal: qty * 150,
      paidAmount: 0,
      receivableAmount: qty * 150,
      orderStatus: "CONFIRMED",
      fulfillmentStatus: "unfulfilled",
      paymentStatus: "unpaid",
      orderDate: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    return String(res.insertedId);
  };

  // 3 orders: o1 full delivery (online), o2 partial (online), o3 offline sync (fail/deliver)
  const o1 = await makeOrder("1", 5);
  const o2 = await makeOrder("2", 5);
  const o3 = await makeOrder("3", 5);

  const mgrToken = (await login(mgrEmail, pw)).token;
  const drvAToken = (await login(drvAEmail, pw)).token;
  const drvBToken = (await login(drvBEmail, pw)).token;

  // Manager creates trip via Area-wise Planning bulk-create and loads it
  const bulk = await api("/api/v1/delivery/dispatches/bulk-create", mgrToken, "POST", {
    dealershipId: String(dlrA._id),
    deliveryArea: "Phulpur",
    plannedDeliveryDate: new Date().toISOString().slice(0, 10),
    deliverymanId: String(drvARes.insertedId),
    vehicleId: String(vehRes.insertedId),
    orderIds: [o1, o2, o3],
    idempotencyKey: `${TAG_BACKEND}_BULK_${ts}`,
  });
  const tripId = bulk.json?.data?._id;
  await api(`/api/v1/delivery/dispatches/${tripId}/load`, mgrToken, "POST", {});

  // Security: Driver B tries to access Driver A's trip -> 403
  const drvBCrossTrip403 = await api(`/api/v1/delivery-man/trips/${tripId}`, drvBToken);
  // Security: Manager role tries driver-only trips endpoint -> 403
  const mgrDriverOnly403 = await api(`/api/v1/delivery-man/trips`, mgrToken);

  // Driver A logs in, views dashboard, lists trips, opens trip, starts trip with GPS
  const drvADash = await api("/api/v1/delivery-man/dashboard", drvAToken);
  const drvATrips = await api("/api/v1/delivery-man/trips", drvAToken);
  const drvATripDetail = await api(`/api/v1/delivery-man/trips/${tripId}`, drvAToken);
  const hasCostLeak = JSON.stringify(drvATripDetail.json).includes("costPrice");

  const startRes = await api(`/api/v1/delivery-man/trips/${tripId}/start`, drvAToken, "POST", {
    gps: { latitude: 24.95, longitude: 90.35, accuracyMeters: 15 },
    clientOperationId: `${TAG_ONLINE}_start_${ts}`,
  });

  // Online Stop 1: Proof (GPS + Signature + Photo) + Full Delivery + Cash Collection (750)
  const proofSig = await api(`/api/v1/delivery-man/stops/${o1}/proof`, drvAToken, "POST", {
    dispatchId: tripId,
    proofType: "signature",
    dataUrl: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    clientOperationId: `${TAG_ONLINE}_sig_${ts}`,
  });
  const proofPhoto = await api(`/api/v1/delivery-man/stops/${o1}/proof`, drvAToken, "POST", {
    dispatchId: tripId,
    proofType: "photo",
    dataUrl: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    mimeType: "image/png",
    clientOperationId: `${TAG_ONLINE}_photo_${ts}`,
  });
  const proofFetchDrvA = await api(`/api/v1/delivery-man/proofs/${proofPhoto.json?.data?._id}`, drvAToken);
  const proofFetchDrvB403 = await api(`/api/v1/delivery-man/proofs/${proofPhoto.json?.data?._id}`, drvBToken);

  const deliverO1 = await api(`/api/v1/delivery-man/stops/${o1}/deliver`, drvAToken, "POST", {
    dispatchId: tripId,
    status: "delivered",
    deliveredItems: [{ variantId: String(varRes.insertedId), deliveredQuantity: 5 }],
    cashCollected: 750,
    collectionIdempotencyKey: `${TAG_ONLINE}_col_o1_${ts}`,
  });

  // Online Stop 2: Partial Delivery (3 delivered, 1 returned, 1 damaged) + cash 400
  const deliverO2 = await api(`/api/v1/delivery-man/stops/${o2}/deliver`, drvAToken, "POST", {
    dispatchId: tripId,
    status: "partially_delivered",
    deliveredItems: [
      {
        variantId: String(varRes.insertedId),
        deliveredQuantity: 3,
        returnedQuantity: 1,
        damagedQuantity: 1,
        returnReason: "Damaged carton & short space",
        condition: "good",
      },
    ],
    cashCollected: 400,
    collectionIdempotencyKey: `${TAG_ONLINE}_col_o2_${ts}`,
    notes: "Customer accepted 3 units only",
  });

  // Offline Sync Simulation: Bootstrap + Push queued Stop 3 (Failed delivery) + Replay same key
  const bootstrapRes = await api("/api/v1/delivery-man/sync/bootstrap", drvAToken);
  const offlineOpId = `${TAG_OFFLINE}_fail_o3_${ts}`;
  const syncPush1 = await api("/api/v1/delivery-man/sync/push", drvAToken, "POST", {
    operations: [
      {
        clientOperationId: offlineOpId,
        idempotencyKey: offlineOpId,
        operationType: "stop_fail",
        dispatchId: tripId,
        orderId: o3,
        clientCreatedAt: new Date().toISOString(),
        payload: { failureReason: "Shop closed", notes: "Offline recorded failure" },
      },
    ],
  });
  const syncPushReplay = await api("/api/v1/delivery-man/sync/push", drvAToken, "POST", {
    operations: [
      {
        clientOperationId: offlineOpId,
        idempotencyKey: offlineOpId,
        operationType: "stop_fail",
        dispatchId: tripId,
        orderId: o3,
        clientCreatedAt: new Date().toISOString(),
        payload: { failureReason: "Shop closed", notes: "Offline recorded failure" },
      },
    ],
  });

  // Complete trip
  const completeRes = await api(`/api/v1/delivery-man/trips/${tripId}/complete`, drvAToken, "POST");

  // Suspended driver cannot sync
  await db.collection("users").updateOne(
    { _id: drvARes.insertedId },
    { $set: { status: "inactive" } }
  );
  const suspendedSync403 = await api("/api/v1/delivery-man/sync/bootstrap", drvAToken);

  // Verify InventoryBalance & Journals
  const balFinal = await db.collection("inventorybalances").findOne({ productId: prodRes.insertedId });
  const journals = await db
    .collection("journalentries")
    .find({ sourceId: { $in: [o1, o2, o3] } })
    .toArray();
  const unbalancedCount = journals.filter((j) => {
    const d = (j.lines || []).reduce((s, l) => s + Number(l.debit || 0), 0);
    const c = (j.lines || []).reduce((s, l) => s + Number(l.credit || 0), 0);
    return Math.abs(d - c) >= 0.01;
  }).length;

  const out = {
    tags: [TAG_BACKEND, TAG_ONLINE, TAG_OFFLINE],
    db: db.databaseName,
    security: {
      drvBCrossTrip403: drvBCrossTrip403.status,
      mgrDriverOnly403: mgrDriverOnly403.status,
      hasCostLeak,
      proofFetchDrvAStatus: proofFetchDrvA.status,
      proofFetchDrvB403: proofFetchDrvB403.status,
      suspendedSync403: suspendedSync403.status,
    },
    onlineWorkflow: {
      drvADashStatus: drvADash.status,
      drvATripsCount: (drvATrips.json?.data || []).length,
      startStatus: startRes.status,
      proofSigStatus: proofSig.status,
      proofPhotoStatus: proofPhoto.status,
      deliverO1Status: deliverO1.status,
      deliverO2Status: deliverO2.status,
    },
    offlineSync: {
      bootstrapStatus: bootstrapRes.status,
      syncPush1Status: syncPush1.status,
      syncPush1Result: syncPush1.json?.data?.results?.[0]?.status,
      syncPushReplayStatus: syncPushReplay.status,
      syncPushReplayResult: syncPushReplay.json?.data?.results?.[0]?.status,
      completeTripStatus: completeRes.status,
      completeSummary: completeRes.json?.data,
    },
    inventoryAndAccounting: {
      // Initial 40 onHand, 15 reserved; delivered 5 (o1) + 3 (o2) + 1 damaged (o2) = 9 deducted from onHand -> 31;
      // 5+3+1+1 = 10 deducted from reserved -> 5 (for o3 failed)
      finalBalance: {
        onHand: balFinal?.onHandQuantity,
        reserved: balFinal?.reservedQuantity,
        available: balFinal?.availableQuantity,
        damaged: balFinal?.damagedQuantity,
      },
      journalsCount: journals.length,
      unbalancedCount,
      o3HasNoJournal: !journals.some((j) => j.sourceId === o3),
    },
  };

  const outPath = path.join(
    rootDir,
    "artifacts",
    "phase2-delivery-man-pwa",
    "e2e_delivery_pwa_output.json"
  );
  fs.writeFileSync(outPath, JSON.stringify(out, null, 2));
  console.log("PHASE2_PWA_E2E_COMPLETE", outPath);
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
