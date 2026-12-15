import fs from "node:fs";
import mongoose from "mongoose";

const rawLine = fs.readFileSync(".env", "utf8").split(/\r?\n/).find((l) => l.startsWith("MONGODB_URL="));
const uri = rawLine.slice("MONGODB_URL=".length).trim().replace(/^['"]|['"]$/g, "").replace("/mother-company-delar?", "/mother-company-delar-staging?");
await mongoose.connect(uri);
const db = mongoose.connection.db;
const d = await db.collection("dispatches").findOne({ dispatchNumber: "DSP-BRW-1797316544972" });
const ops = await db.collection("deliverysyncoperations").find({ dispatchId: d._id }).toArray();
console.log(JSON.stringify(ops.map((o) => ({ op: o.operationType, status: o.status, reason: o.conflictReason })), null, 2));
await mongoose.disconnect();
