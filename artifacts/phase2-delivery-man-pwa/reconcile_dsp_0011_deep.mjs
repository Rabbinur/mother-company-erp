import fs from "node:fs";
import mongoose from "mongoose";

const rawLine = fs.readFileSync(".env", "utf8").split(/\r?\n/).find((l) => l.startsWith("MONGODB_URL="));
const rawUrl = rawLine.slice("MONGODB_URL=".length).trim().replace(/^['"]|['"]$/g, "");
const uri = rawUrl.replace("/mother-company-delar?", "/mother-company-delar-staging?");

(async () => {
  await mongoose.connect(uri);
  const db = mongoose.connection.db;
  const disp = await db.collection("dispatches").findOne({ dispatchNumber: "DSP-202612-0011" });
  const orderIds = disp.orders.map((o) => o.orderId);
  const orders = await db.collection("orders").find({ _id: { $in: orderIds } }).toArray();
  const returns = await db.collection("salesreturns").find({ orderId: { $in: orderIds } }).toArray();
  const cols = await db.collection("deliverycollections").find({ orderId: { $in: orderIds } }).toArray();
  const colIds = cols.map((c) => c._id);
  const payments = await db.collection("payments").find({ orderId: { $in: orderIds } }).toArray();
  const payIds = payments.map((p) => p._id);
  const journals = await db.collection("journalentries").find({
    $or: [
      { sourceId: { $in: [...orderIds.map(String), ...colIds.map(String), ...payIds.map(String), String(disp._id)] } },
      { journalNumber: { $in: ["JE-202612-0231", "JE-202612-0232", "JE-202612-0233", "JE-202612-0234"] } }
    ]
  }).toArray();
  const accounts = await db.collection("accounts").find({ code: { $in: ["1010", "1020", "1100", "1200", "4010", "4110", "5010"] } }).project({ code: 1, name: 1, type: 1 }).toArray();
  const reservations = await db.collection("stockreservations").find({ orderId: { $in: orderIds } }).toArray();

  console.log(JSON.stringify({
    dispatchStatus: disp.status,
    dispatchOrders: disp.orders.map((o) => ({ orderId: o.orderId, orderNumber: o.orderNumber, status: o.status, items: o.items })),
    ordersSummary: orders.map((o) => ({ _id: o._id, orderNumber: o.orderNumber, status: o.status, fulfillmentStatus: o.fulfillmentStatus, paymentStatus: o.paymentStatus, paidAmount: o.paidAmount, grandTotal: o.grandTotal, subtotal: o.subtotal })),
    salesReturns: returns.map((r) => ({ _id: r._id, returnNumber: r.returnNumber, orderId: r.orderId, status: r.status, restocked: r.restocked, items: r.items, totalRefundAmount: r.totalRefundAmount })),
    reservations: reservations.map((r) => ({ _id: r._id, orderId: r.orderId, sku: r.sku, quantity: r.quantity, status: r.status })),
    collections: cols.map((c) => ({ _id: c._id, orderId: c.orderId, amount: c.amount, status: c.status, idempotencyKey: c.idempotencyKey, journalEntryId: c.journalEntryId })),
    payments: payments.map((p) => ({ _id: p._id, orderId: p.orderId, amount: p.amount, status: p.status, method: p.method })),
    journals: journals.map((j) => ({ _id: j._id, journalNumber: j.journalNumber, sourceType: j.sourceType, sourceId: j.sourceId, narration: j.narration, idempotencyKey: j.idempotencyKey, totalDebit: j.totalDebit, totalCredit: j.totalCredit, lines: j.lines })),
    accounts
  }, null, 2));
  await mongoose.disconnect();
})();
