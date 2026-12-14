import fs from "node:fs";
import path from "node:path";
import mongoose from "mongoose";

const envPath = path.join(process.cwd(), ".env");
const rawLine = fs
  .readFileSync(envPath, "utf8")
  .split(/\r?\n/)
  .find((l) => l.startsWith("MONGODB_URL="));
const rawUrl = rawLine.slice("MONGODB_URL=".length).trim().replace(/^['"]|['"]$/g, "");
const stagingUrl = rawUrl.replace("/mother-company-delar?", "/mother-company-delar-staging?");

await mongoose.connect(stagingUrl);
const db = mongoose.connection.db;

// 1. Check all journals for balance across staging DB
const totalJournals = await db.collection("journalentries").countDocuments();
const unbalancedJournals = await db
  .collection("journalentries")
  .find({})
  .project({ journalNumber: 1, sourceType: 1, sourceId: 1, lines: 1 })
  .toArray();
const unbalanced = unbalancedJournals.filter((j) => {
  const d = (j.lines || []).reduce((s, l) => s + Number(l.debit || 0), 0);
  const c = (j.lines || []).reduce((s, l) => s + Number(l.credit || 0), 0);
  return Math.abs(d - c) >= 0.01;
});

// 2. Check negative InventoryBalances
const negBalances = await db
  .collection("inventorybalances")
  .find({
    $or: [
      { onHandQuantity: { $lt: 0 } },
      { reservedQuantity: { $lt: 0 } },
      { availableQuantity: { $lt: 0 } },
      { stockInTransit: { $lt: 0 } },
      { damagedQuantity: { $lt: 0 } },
    ],
  })
  .toArray();

// 3. Check Orders missing costPrice (historical vs post-fix)
const totalOrders = await db.collection("orders").countDocuments();
const ordersMissingCost = await db
  .collection("orders")
  .countDocuments({ "items.costPrice": { $exists: false } });

// 4. Check Delivery Audit tags (DELIVERY_REMEDIATION_VERIFY_2026_12_14_001 & FINAL_AUDIT_VERIFY_2026_12_14)
const prods = await db
  .collection("products")
  .find({
    $or: [
      { sku: "DELIV-V-79430" },
      { name: /FINAL_AUDIT_VERIFY_2026_12_14/i },
      { name: /DELIVERY_LIVE_E2E_2026_12_14_001/i },
    ],
  })
  .toArray();
const pIds = prods.map((p) => p._id);
const bals = await db.collection("inventorybalances").find({ productId: { $in: pIds } }).toArray();
const movs = await db
  .collection("stockmovements")
  .find({ productId: { $in: pIds } })
  .sort({ createdAt: 1 })
  .toArray();

const out = {
  db: db.databaseName,
  totalJournals,
  unbalancedJournalsCount: unbalanced.length,
  unbalancedSample: unbalanced.slice(0, 5).map((u) => u.journalNumber),
  negativeBalancesCount: negBalances.length,
  totalOrders,
  ordersMissingCost,
  auditedProducts: prods.map((p) => ({ id: String(p._id), sku: p.sku, name: p.name })),
  auditedBalances: bals.map((b) => ({
    productId: String(b.productId),
    onHand: b.onHandQuantity,
    reserved: b.reservedQuantity,
    available: b.availableQuantity,
    inTransit: b.stockInTransit,
    damaged: b.damagedQuantity,
  })),
  auditedMovementsCount: movs.length,
  auditedMovements: movs.map((m) => ({
    num: m.movementNumber,
    productId: String(m.productId),
    type: m.type,
    qty: m.quantity,
    prevOnHand: m.previousOnHand,
    newOnHand: m.newOnHand,
    prevRes: m.previousReserved,
    newRes: m.newReserved,
    refType: m.referenceType,
    refId: m.referenceId,
  })),
};

console.log(JSON.stringify(out, null, 2));
await mongoose.disconnect();
