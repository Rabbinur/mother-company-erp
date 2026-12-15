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

const dispatch = await db.collection("dispatches").findOne({ dispatchNumber: "DSP-202612-0011" });
if (!dispatch) {
  console.log(JSON.stringify({ error: "DSP-202612-0011 not found" }));
  await mongoose.disconnect();
  process.exit(0);
}

const orderIds = (dispatch.orders || []).map((o) => o.orderId);
const orders = await db.collection("orders").find({ _id: { $in: orderIds } }).toArray();
const orderNumbers = orders.map((o) => o.orderNumber);
const productIds = Array.from(new Set((dispatch.items || []).map((i) => i.productId)));

const balances = await db.collection("inventorybalances").find({ productId: { $in: productIds } }).toArray();
const movements = await db
  .collection("stockmovements")
  .find({
    $or: [
      { referenceId: "DSP-202612-0011" },
      { referenceId: { $in: orderNumbers } },
    ],
  })
  .sort({ createdAt: 1 })
  .toArray();
const collections = await db
  .collection("deliverycollections")
  .find({ orderId: { $in: orderIds } })
  .toArray();
const journals = await db
  .collection("journalentries")
  .find({ sourceId: { $in: orderIds.map(String) } })
  .toArray();
const proofs = await db
  .collection("deliveryproofs")
  .find({ dispatchId: dispatch._id })
  .project({ dataUrl: 0 })
  .toArray();
const syncOps = await db
  .collection("deliverysyncoperations")
  .find({ dispatchId: dispatch._id })
  .toArray();
const audits = await db
  .collection("auditlogs")
  .find({
    $or: [
      { entityId: String(dispatch._id) },
      { entityId: { $in: proofs.map((p) => String(p._id)) } },
    ],
  })
  .toArray();

console.log(
  JSON.stringify(
    {
      db: db.databaseName,
      dispatch: {
        _id: String(dispatch._id),
        dispatchNumber: dispatch.dispatchNumber,
        status: dispatch.status,
        orders: (dispatch.orders || []).map((o) => ({
          orderId: String(o.orderId),
          orderNumber: o.orderNumber,
          status: o.status,
          cashCollected: o.cashCollected,
          failureReason: o.failureReason,
        })),
        items: (dispatch.items || []).map((i) => ({
          orderId: String(i.orderId),
          sku: i.sku,
          orderQty: i.orderQuantity,
          loadedQty: i.loadedQuantity,
          deliveredQty: i.deliveredQuantity,
          returnedQty: i.returnedQuantity,
          damagedQty: i.damagedQuantity,
        })),
      },
      orders: orders.map((o) => ({
        _id: String(o._id),
        orderNumber: o.orderNumber,
        orderStatus: o.orderStatus,
        fulfillmentStatus: o.fulfillmentStatus,
        paymentStatus: o.paymentStatus,
        grandTotal: o.grandTotal,
        paidAmount: o.paidAmount,
        costPrices: (o.items || []).map((it) => it.costPrice),
      })),
      balances: balances.map((b) => ({
        onHand: b.onHandQuantity,
        reserved: b.reservedQuantity,
        available: b.availableQuantity,
        inTransit: b.stockInTransit,
        damaged: b.damagedQuantity,
      })),
      movements: movements.map((m) => ({
        movementNumber: m.movementNumber,
        type: m.type,
        qty: m.quantity,
        prevOnHand: m.previousOnHand,
        newOnHand: m.newOnHand,
        prevRes: m.previousReserved,
        newRes: m.newReserved,
        refType: m.referenceType,
        refId: m.referenceId,
      })),
      collections: collections.map((c) => ({
        _id: String(c._id),
        orderId: String(c.orderId),
        amount: c.amount,
        status: c.status,
        idempotencyKey: c.idempotencyKey,
      })),
      journals: journals.map((j) => {
        const d = (j.lines || []).reduce((s, l) => s + Number(l.debit || 0), 0);
        const c = (j.lines || []).reduce((s, l) => s + Number(l.credit || 0), 0);
        return {
          journalNumber: j.journalNumber,
          sourceType: j.sourceType,
          sourceId: j.sourceId,
          debitSum: d,
          creditSum: c,
          balanced: Math.abs(d - c) < 0.01,
          lines: (j.lines || []).map((l) => ({
            code: l.accountCode,
            debit: l.debit,
            credit: l.credit,
          })),
        };
      }),
      proofsCount: proofs.length,
      proofs: proofs.map((p) => ({
        _id: String(p._id),
        orderId: p.orderId ? String(p.orderId) : null,
        proofType: p.proofType,
        mimeType: p.mimeType,
        sizeBytes: p.sizeBytes,
        gps: p.gps,
      })),
      syncOps: syncOps.map((s) => ({
        clientOperationId: s.clientOperationId,
        operationType: s.operationType,
        status: s.status,
      })),
      auditActions: audits.map((a) => a.action),
    },
    null,
    2
  )
);

await mongoose.disconnect();
