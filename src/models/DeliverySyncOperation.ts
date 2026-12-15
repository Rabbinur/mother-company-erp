import mongoose, { Schema, Document, Model } from "mongoose";

export interface IDeliverySyncOperation extends Document {
  businessId: mongoose.Types.ObjectId;
  driverId: mongoose.Types.ObjectId;
  dispatchId: mongoose.Types.ObjectId;
  orderId?: mongoose.Types.ObjectId;
  clientOperationId: string;
  idempotencyKey: string;
  operationType: "trip_start" | "stop_deliver" | "stop_fail" | "stop_proof" | "stop_collection" | "stop_return" | "stop_damage";
  payloadVersion: number;
  status: "synced" | "conflict" | "failed";
  conflictReason?: string;
  serverResult?: Record<string, unknown>;
  clientCreatedAt: Date;
  processedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const DeliverySyncOperationSchema = new Schema<IDeliverySyncOperation>(
  {
    businessId: { type: Schema.Types.ObjectId, ref: "Business", required: true, index: true },
    driverId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    dispatchId: { type: Schema.Types.ObjectId, ref: "Dispatch", required: true, index: true },
    orderId: { type: Schema.Types.ObjectId, ref: "Order", index: true },
    clientOperationId: { type: String, required: true, trim: true },
    idempotencyKey: { type: String, required: true, trim: true, index: true },
    operationType: {
      type: String,
      enum: [
        "trip_start",
        "stop_deliver",
        "stop_fail",
        "stop_proof",
        "stop_collection",
        "stop_return",
        "stop_damage",
      ],
      required: true,
    },
    payloadVersion: { type: Number, default: 1 },
    status: {
      type: String,
      enum: ["synced", "conflict", "failed"],
      required: true,
      index: true,
    },
    conflictReason: { type: String, trim: true },
    serverResult: { type: Schema.Types.Mixed },
    clientCreatedAt: { type: Date, required: true },
    processedAt: { type: Date, required: true, default: Date.now },
  },
  { timestamps: true }
);

DeliverySyncOperationSchema.index(
  { driverId: 1, clientOperationId: 1 },
  { unique: true }
);
DeliverySyncOperationSchema.index({ driverId: 1, processedAt: -1 });

export const DeliverySyncOperation: Model<IDeliverySyncOperation> =
  mongoose.models.DeliverySyncOperation ||
  mongoose.model<IDeliverySyncOperation>("DeliverySyncOperation", DeliverySyncOperationSchema);
