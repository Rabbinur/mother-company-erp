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
const TAG = "AREA_PLANNING_E2E_2026_12_15_001";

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
  const pw = "AreaPlan#2026!";
  const pwHash = await bcrypt.hash(pw, 10);

  const mgrEmail = `ap_mgr_${ts}@test.local`;
  const drvEmail = `ap_drv_${ts}@test.local`;

  await db.collection("users").insertOne({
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

  const vehRes = await db.collection("vehicles").insertOne({
    registrationNumber: `AP-${String(ts).slice(-6)}`,
    businessId: business._id,
    dealershipId: dlrA._id,
    vehicleType: "van",
    capacityWeightKg: 1500,
    capacityVolumeCft: 200,
    ownership: "owned",
    status: "active",
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  const custPhulpur = await db.collection("customers").insertOne({
    customerCode: `CUST-AP-${ts}`,
    name: `${TAG} Retailer Phulpur`,
    shopName: `${TAG} Phulpur Store`,
    phone: `017${String(ts).slice(-8)}`,
    address: "Phulpur Bazar, Mymensingh",
    area: "Phulpur",
    customerType: "retailer",
    creditLimit: 0,
    openingBalance: 0,
    currentReceivable: 0,
    status: "active",
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  const sku = `AP-SKU-${ts}`;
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
    onHandQuantity: 50,
    reservedQuantity: 20,
    availableQuantity: 30,
    stockInTransit: 0,
    damagedQuantity: 0,
    lastUpdated: new Date(),
  });

  const makeOrder = async (suffix, dealershipId, area, qty = 4) => {
    const res = await db.collection("orders").insertOne({
      orderNumber: `SO-AP-${ts}-${suffix}`,
      businessId: business._id,
      dealershipId,
      source: "field_sales",
      customerId: custPhulpur.insertedId,
      warehouseId: warehouse._id,
      deliveryArea: area,
      items: [
        {
          productId: prodRes.insertedId,
          variantId: varRes.insertedId,
          name: `${TAG} Product`,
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

  const o1 = await makeOrder("P1", dlrA._id, "Phulpur", 4);
  const o2 = await makeOrder("P2", dlrA._id, "Phulpur", 4);
  const o3 = await makeOrder("P3", dlrA._id, "Phulpur", 4);
  const oMixedArea = await makeOrder("T1", dlrA._id, "Tarakanda", 4);
  const oOtherDlr = await makeOrder("B1", dlrB._id, "Phulpur", 4);

  const mgrToken = (await login(mgrEmail, pw)).token;
  const drvToken = (await login(drvEmail, pw)).token;

  const poolRes = await api(
    `/api/v1/delivery/order-planning?dealershipId=${dlrA._id}&deliveryArea=Phulpur&limit=50`,
    mgrToken
  );
  const areasRes = await api(`/api/v1/delivery/order-planning/areas?dealershipId=${dlrA._id}`, mgrToken);
  const driversRes = await api(`/api/v1/delivery/order-planning/drivers?dealershipId=${dlrA._id}`, mgrToken);
  const vehiclesRes = await api(`/api/v1/delivery/order-planning/vehicles?dealershipId=${dlrA._id}`, mgrToken);

  const driverDeniedBulk = await api("/api/v1/delivery/dispatches/bulk-create", drvToken, "POST", {
    dealershipId: String(dlrA._id),
    deliveryArea: "Phulpur",
    plannedDeliveryDate: new Date().toISOString().slice(0, 10),
    deliverymanId: String(drvRes.insertedId),
    vehicleId: String(vehRes.insertedId),
    orderIds: [o1, o2],
  });

  const crossDlrDenied = await api("/api/v1/delivery/dispatches/bulk-create", mgrToken, "POST", {
    dealershipId: String(dlrA._id),
    deliveryArea: "Phulpur",
    plannedDeliveryDate: new Date().toISOString().slice(0, 10),
    deliverymanId: String(drvRes.insertedId),
    vehicleId: String(vehRes.insertedId),
    orderIds: [o1, oOtherDlr],
  });

  const mixedAreaDenied = await api("/api/v1/delivery/dispatches/bulk-create", mgrToken, "POST", {
    dealershipId: String(dlrA._id),
    deliveryArea: "Phulpur",
    plannedDeliveryDate: new Date().toISOString().slice(0, 10),
    deliverymanId: String(drvRes.insertedId),
    vehicleId: String(vehRes.insertedId),
    orderIds: [o1, oMixedArea],
  });

  const idempKey = `${TAG}_BULK_${ts}`;
  const bulkCreate = await api("/api/v1/delivery/dispatches/bulk-create", mgrToken, "POST", {
    dealershipId: String(dlrA._id),
    deliveryArea: "Phulpur",
    plannedDeliveryDate: new Date().toISOString().slice(0, 10),
    deliverymanId: String(drvRes.insertedId),
    vehicleId: String(vehRes.insertedId),
    orderIds: [o1, o2, o3],
    notes: `${TAG} Phulpur trip`,
    idempotencyKey: idempKey,
  });
  const tripId = bulkCreate.json?.data?._id;

  const bulkReplay = await api("/api/v1/delivery/dispatches/bulk-create", mgrToken, "POST", {
    dealershipId: String(dlrA._id),
    deliveryArea: "Phulpur",
    plannedDeliveryDate: new Date().toISOString().slice(0, 10),
    deliverymanId: String(drvRes.insertedId),
    vehicleId: String(vehRes.insertedId),
    orderIds: [o1, o2, o3],
    idempotencyKey: idempKey,
  });

  const dupAssignDenied = await api("/api/v1/delivery/dispatches/bulk-create", mgrToken, "POST", {
    dealershipId: String(dlrA._id),
    deliveryArea: "Phulpur",
    plannedDeliveryDate: new Date().toISOString().slice(0, 10),
    deliverymanId: String(drvRes.insertedId),
    vehicleId: String(vehRes.insertedId),
    orderIds: [o1],
    idempotencyKey: `${TAG}_DUP_${ts}`,
  });

  const balAfterCreate = await db.collection("inventorybalances").findOne({ productId: prodRes.insertedId });
  const journalsAfterCreate = await db
    .collection("journalentries")
    .countDocuments({ sourceId: { $in: [o1, o2, o3, String(tripId)] } });

  const cancelRes = await api(`/api/v1/delivery/dispatches/${tripId}/cancel`, mgrToken, "POST", {
    reason: `${TAG} cancel unstarted trip`,
  });

  const ordersAfterCancel = await db
    .collection("orders")
    .find({ _id: { $in: [new mongoose.Types.ObjectId(o1), new mongoose.Types.ObjectId(o2), new mongoose.Types.ObjectId(o3)] } })
    .toArray();
  const balAfterCancel = await db.collection("inventorybalances").findOne({ productId: prodRes.insertedId });

  const out = {
    tag: TAG,
    db: db.databaseName,
    poolPhulpurFoundCount: (poolRes.json?.data?.orders || []).filter((o) =>
      [o1, o2, o3].includes(o._id)
    ).length,
    areasResStatus: areasRes.status,
    driversResCount: (driversRes.json?.data || []).length,
    vehiclesResCount: (vehiclesRes.json?.data || []).length,
    driverDeniedBulkStatus: driverDeniedBulk.status,
    crossDlrDeniedStatus: crossDlrDenied.status,
    mixedAreaDeniedStatus: mixedAreaDenied.status,
    bulkCreateStatus: bulkCreate.status,
    bulkCreateOrderCount: bulkCreate.json?.data?.orders?.length,
    bulkReplayStatus: bulkReplay.status,
    bulkReplaySameTripId: String(bulkReplay.json?.data?._id) === String(tripId),
    dupAssignDeniedStatus: dupAssignDenied.status,
    inventoryAfterCreate: {
      onHand: balAfterCreate?.onHandQuantity,
      reserved: balAfterCreate?.reservedQuantity,
      inTransit: balAfterCreate?.stockInTransit,
    },
    journalsAfterCreate,
    cancelStatus: cancelRes.status,
    ordersUnboundCount: ordersAfterCancel.filter((o) => !o.dispatchId).length,
    inventoryAfterCancel: {
      onHand: balAfterCancel?.onHandQuantity,
      reserved: balAfterCancel?.reservedQuantity,
      inTransit: balAfterCancel?.stockInTransit,
    },
  };

  const outPath = path.join(
    rootDir,
    "artifacts",
    "phase1-area-order-planning",
    "e2e_area_planning_output.json"
  );
  fs.writeFileSync(outPath, JSON.stringify(out, null, 2));
  console.log("AREA_PLANNING_E2E_COMPLETE", outPath);
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
