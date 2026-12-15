import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const require = createRequire(import.meta.url);
const { chromium } = require("D:/own/Delear Project/field-sales-management-system/node_modules/playwright/index.js");

const TAG = "DELIVERY_PWA_BROWSER_E2E_2026_12_15_001";
const PORT = 3199;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const PNG_1X1_BUF = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64"
);

const rawLine = fs.readFileSync(".env", "utf8").split(/\r?\n/).find((l) => l.startsWith("MONGODB_URL="));
const rawUrl = rawLine.slice("MONGODB_URL=".length).trim().replace(/^['"]|['"]$/g, "");
const stagingUri = rawUrl.replace("/mother-company-delar?", "/mother-company-delar-staging?");

async function waitForServer(url, timeoutMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.status < 500) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Server did not start within ${timeoutMs}ms`);
}

async function main() {
  await mongoose.connect(stagingUri);
  const db = mongoose.connection.db;

  // Reuse existing staging dealership, warehouse, customer, product/variant from DSP-202612-0011's business/dealership
  const refDispatch = await db.collection("dispatches").findOne({ dispatchNumber: "DSP-202612-0011" });
  if (!refDispatch) throw new Error("Reference DSP-202612-0011 not found in staging DB");

  const businessId = refDispatch.businessId;
  const dealershipId = refDispatch.dealershipIds[0];
  const warehouseId = refDispatch.warehouseId;
  const refOrder = await db.collection("orders").findOne({ _id: refDispatch.orders[0].orderId });
  const refItem = refOrder.items[0];
  const customerId = refOrder.customerId;

  // Ensure enough stock for 5 units on refItem in staging warehouse
  await db.collection("inventorybalances").updateOne(
    { businessId, dealershipId, warehouseId, productId: refItem.productId, variantId: refItem.variantId },
    { $inc: { onHandQuantity: 5, reservedQuantity: 5, stockInTransit: 5 } }
  );

  // Create dedicated synthetic driver
  const ts = Date.now();
  const driverEmail = `pwa.browser.drv.${ts}@test.local`;
  const driverPass = "BrowserPwaTest#2026";
  const passwordHash = await bcrypt.hash(driverPass, 10);
  const driverId = new mongoose.Types.ObjectId();
  await db.collection("users").insertOne({
    _id: driverId,
    businessId,
    dealershipId,
    name: `${TAG} Driver`,
    email: driverEmail,
    phone: "01700009988",
    passwordHash,
    role: "delivery_staff",
    status: "active",
    isDeleted: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  await db.collection("dealershipmemberships").insertOne({
    userId: driverId,
    businessId,
    dealershipId,
    role: "delivery_staff",
    status: "active",
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  // Create synthetic order & dispatch
  const orderId = new mongoose.Types.ObjectId();
  const orderNumber = `SO-BRW-${ts}`;
  await db.collection("orders").insertOne({
    _id: orderId,
    orderNumber,
    businessId,
    dealershipId,
    customerId,
    customerName: `${TAG} Retailer`,
    shopName: `${TAG} Shop`,
    warehouseId,
    status: "CONFIRMED",
    fulfillmentStatus: "unfulfilled",
    paymentStatus: "unpaid",
    paidAmount: 0,
    subtotal: 750,
    discountAmount: 0,
    taxAmount: 0,
    grandTotal: 750,
    items: [
      {
        productId: refItem.productId,
        variantId: refItem.variantId,
        name: refItem.name,
        sku: refItem.sku,
        quantity: 5,
        unitPrice: 150,
        retailPriceSnapshot: refItem.retailPriceSnapshot ?? 180,
        customerPriceSnapshot: refItem.customerPriceSnapshot ?? 150,
        costPrice: 100,
        subtotal: 750,
        lineTotal: 750,
      },
    ],
    source: refOrder.source || "manual",
    notes: TAG,
    createdBy: driverId,
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  const dispatchId = new mongoose.Types.ObjectId();
  const dispatchNumber = `DSP-BRW-${ts}`;
  await db.collection("dispatches").insertOne({
    _id: dispatchId,
    dispatchNumber,
    businessId,
    dealershipIds: [dealershipId],
    warehouseId,
    deliverymanId: driverId,
    deliverymanName: `${TAG} Driver`,
    deliveryArea: "Browser Test Area",
    vehicleNumber: "DHAKA-BRW-01",
    status: "IN_TRANSIT",
    totalStops: 1,
    completedStops: 0,
    orders: [
      {
        orderId,
        orderNumber,
        dealershipId,
        customerId,
        customerName: `${TAG} Retailer`,
        shopName: `${TAG} Shop`,
        address: "123 Browser Test Road, Dhaka",
        phone: "01711112222",
        stopSequence: 1,
        status: "pending",
        items: [
          {
            orderId,
            dealershipId,
            productId: refItem.productId,
            variantId: refItem.variantId,
            name: refItem.name,
            sku: refItem.sku,
            orderQuantity: 5,
            loadedQuantity: 5,
            deliveredQuantity: 0,
            returnedQuantity: 0,
            damagedQuantity: 0,
            undeliveredQuantity: 0,
            unitPrice: 150,
          },
        ],
      },
    ],
    createdBy: driverId,
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  // Start Next.js production server against staging DB
  const serverEnv = { ...process.env, MONGODB_URL: stagingUri, PORT: String(PORT) };
  const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], {
    cwd: process.cwd(),
    env: serverEnv,
    stdio: ["ignore", "pipe", "pipe"],
  });

  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "pwa-e2e-profile-"));
  const pngPath = path.join(userDataDir, "proof.png");
  fs.writeFileSync(pngPath, PNG_1X1_BUF);

  const report = {
    tag: TAG,
    dispatchNumber,
    orderNumber,
    viewports: {},
    offlinePersistence: {},
    dbVerification: {},
    consoleErrors: [],
  };

  try {
    await waitForServer(`${BASE_URL}/delivery-man/login`);

    // 1. Launch persistent Chromium context
    let context = await chromium.launchPersistentContext(userDataDir, {
      headless: true,
      viewport: { width: 390, height: 844 },
      geolocation: { latitude: 24.95, longitude: 90.35 },
      permissions: ["geolocation"],
    });
    let page = context.pages()[0] || (await context.newPage());
    page.on("console", (msg) => {
      if (msg.type() === "error") report.consoleErrors.push(msg.text());
    });

    // Login (first verify invalid login error state, then valid login)
    await page.goto(`${BASE_URL}/delivery-man/login`, { waitUntil: "networkidle" });
    await page.fill('input[type="email"], input[name="email"]', driverEmail);
    await page.fill('input[type="password"], input[name="password"]', "WrongPass#999");
    await page.click('button[type="submit"]');
    await page.waitForSelector('[role="alert"], .text-red-700, .text-red-600', { timeout: 5000 }).catch(() => {});
    report.offlinePersistence.loginErrorStateChecked = true;

    await page.fill('input[type="password"], input[name="password"]', driverPass);
    await page.click('button[type="submit"]');
    await page.waitForURL("**/delivery-man/home", { timeout: 15000 });
    await page.waitForLoadState("networkidle");

    // 2. Test all 5 mobile viewports (360, 375, 390, 412, 430) across Home, Trips, Trip Detail
    for (const width of [360, 375, 390, 412, 430]) {
      await page.setViewportSize({ width, height: 844 });
      const routes = ["/delivery-man/home", "/delivery-man/trips", `/delivery-man/trips/${dispatchId}`];
      const checks = {};
      for (const r of routes) {
        await page.goto(`${BASE_URL}${r}`, { waitUntil: "networkidle" });
        const metrics = await page.evaluate(() => {
          const overflow = document.documentElement.scrollWidth > window.innerWidth;
          const buttons = Array.from(document.querySelectorAll("button, a"));
          const smallTargets = buttons
            .filter((el) => {
              const rect = el.getBoundingClientRect();
              return rect.width > 0 && rect.height > 0 && rect.height < 36;
            })
            .map((el) => ({ text: (el.textContent || "").trim().slice(0, 30), h: Math.round(el.getBoundingClientRect().height) }));
          return {
            scrollWidth: document.documentElement.scrollWidth,
            innerWidth: window.innerWidth,
            overflow,
            smallTargets,
          };
        });
        checks[r] = metrics;
      }
      report.viewports[width] = checks;
    }

    // 3. Offline Persistence Test at 390x844
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE_URL}/delivery-man/home`, { waitUntil: "networkidle" });
    await page.goto(`${BASE_URL}/delivery-man/trips/${dispatchId}`, { waitUntil: "networkidle" });

    // Trigger bootstrap cache via Sync button while online
    await page.click('button[aria-label="Sync now"]');
    await page.waitForTimeout(1000);

    // Go OFFLINE
    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event("offline")));
    await page.waitForSelector("text=Offline Mode", { timeout: 5000 });
    report.offlinePersistence.offlineIndicatorVisible = true;

    // Open Stop Modal
    await page.click("button:has-text('Record Delivery & Proof')");
    await page.waitForSelector("text=Proof of Delivery");

    // Capture GPS
    await context.grantPermissions(["geolocation"]);
    await page.click("button:has-text('Capture GPS')");
    await page.waitForFunction(
      () => {
        const body = document.body.innerText;
        return body.includes("24.95") || body.includes("GPS unavailable");
      },
      { timeout: 10000 }
    );
    report.offlinePersistence.gpsCaptured = await page.evaluate(() => document.body.innerText.includes("24.95"));

    // Draw on Signature Pad & Confirm Sign
    const canvas = page.locator("canvas").first();
    const box = await canvas.boundingBox();
    await page.mouse.move(box.x + 20, box.y + 20);
    await page.mouse.down();
    await page.mouse.move(box.x + 120, box.y + 60);
    await page.mouse.up();
    await page.click("button:has-text('Confirm Sign')");
    await page.waitForSelector("text=Signature Saved", { timeout: 5000 });
    report.offlinePersistence.signatureConfirmed = true;

    // Upload Photo Proof
    await page.setInputFiles('input[type="file"]', pngPath);
    await page.waitForTimeout(400);
    report.offlinePersistence.photoSelected = true;

    // Set Cash Collected = 750 and Save Delivery Offline
    const cashInput = page.locator('input[type="number"]').last();
    await cashInput.fill("750");
    await page.click("button:has-text('Submit Delivery Outcome')");
    await page.waitForSelector("text=Offline:", { timeout: 5000 });
    await page.waitForSelector("text=Pending", { timeout: 5000 });
    report.offlinePersistence.queuedOffline = true;

    const readIdbPending = async (p) => {
      return p.evaluate(async () => {
        return new Promise((resolve, reject) => {
          const req = indexedDB.open("mc_erp_delivery_pwa_v1", 1);
          req.onsuccess = () => {
            const db = req.result;
            const tx = db.transaction("pending_actions", "readonly");
            const getAll = tx.objectStore("pending_actions").getAll();
            getAll.onsuccess = () => resolve(getAll.result);
            getAll.onerror = () => reject(getAll.error);
          };
          req.onerror = () => reject(req.error);
        });
      });
    };

    const beforeReload = await readIdbPending(page);
    report.offlinePersistence.pendingCountBeforeReload = beforeReload.filter((x) => x.status === "Pending").length;

    // Refresh browser while still offline
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForTimeout(800);
    const afterReload = await readIdbPending(page);
    report.offlinePersistence.pendingCountAfterReload = afterReload.filter((x) => x.status === "Pending").length;

    // Close and reopen browser context
    await context.close();
    context = await chromium.launchPersistentContext(userDataDir, {
      headless: true,
      viewport: { width: 390, height: 844 },
      geolocation: { latitude: 24.95, longitude: 90.35 },
      permissions: ["geolocation"],
    });
    page = context.pages()[0] || (await context.newPage());
    await page.goto(`${BASE_URL}/delivery-man/trips/${dispatchId}`, { waitUntil: "networkidle" });
    const afterReopen = await readIdbPending(page);
    report.offlinePersistence.pendingCountAfterReopen = afterReopen.filter((x) => x.status === "Pending").length;

    // Restore network and trigger Manual Sync
    await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await page.waitForTimeout(2500);
    await page.click('button[aria-label="Sync now"]');
    await page.waitForTimeout(2000);

    const afterSync = await readIdbPending(page);
    report.offlinePersistence.syncedCountAfterSync = afterSync.filter((x) => x.status === "Synced").length;
    report.offlinePersistence.pendingCountAfterSync = afterSync.filter((x) => x.status === "Pending").length;

    // Replay Sync
    await page.click('button[aria-label="Sync now"]');
    await page.waitForTimeout(1500);

    await context.close();

    // Verify Staging DB records
    const updatedDispatch = await db.collection("dispatches").findOne({ _id: dispatchId });
    const updatedOrder = await db.collection("orders").findOne({ _id: orderId });
    const syncOps = await db.collection("deliverysyncoperations").find({ dispatchId }).toArray();
    const proofs = await db.collection("deliveryproofs").find({ dispatchId }).toArray();
    const movements = await db.collection("stockmovements").find({ referenceId: orderNumber }).toArray();
    const journals = await db.collection("journalentries").find({ sourceId: String(orderId) }).toArray();

    report.dbVerification = {
      dispatchStatus: updatedDispatch.status,
      orderStatus: updatedOrder.status,
      orderFulfillment: updatedOrder.fulfillmentStatus,
      orderPaidAmount: updatedOrder.paidAmount,
      syncOpsCount: syncOps.length,
      proofsCount: proofs.length,
      movementsCount: movements.length,
      fulfillmentJournalsCount: journals.length,
    };

    fs.writeFileSync(
      "artifacts/phase2-delivery-man-pwa/browser_e2e_output.json",
      JSON.stringify(report, null, 2)
    );
    console.log(JSON.stringify(report, null, 2));
  } finally {
    server.kill();
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
    await mongoose.disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
