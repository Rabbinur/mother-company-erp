import mongoose, { Schema, Document, Model } from "mongoose";

export interface IDeliveryProof extends Document {
  businessId: mongoose.Types.ObjectId;
  dealershipId: mongoose.Types.ObjectId;
  dispatchId: mongoose.Types.ObjectId;
  orderId?: mongoose.Types.ObjectId;
  driverId: mongoose.Types.ObjectId;
  proofType: "gps" | "signature" | "photo";
  captureContext: "trip_start" | "stop_delivery" | "return_report" | "damage_report";
  gps?: {
    latitude: number;
    longitude: number;
    accuracyMeters?: number;
    quality?: "high" | "medium" | "low" | "exception";
  };
  mimeType?: string;
  sizeBytes?: number;
  dataUrl?: string; // validated private image/signature payload (served only via auth API)
  exceptionReason?: string;
  clientOperationId?: string;
  capturedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const DeliveryProofSchema = new Schema<IDeliveryProof>(
  {
    businessId: { type: Schema.Types.ObjectId, ref: "Business", required: true, index: true },
    dealershipId: { type: Schema.Types.ObjectId, ref: "Dealership", required: true, index: true },
    dispatchId: { type: Schema.Types.ObjectId, ref: "Dispatch", required: true, index: true },
    orderId: { type: Schema.Types.ObjectId, ref: "Order", index: true },
    driverId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    proofType: {
      type: String,
      enum: ["gps", "signature", "photo"],
      required: true,
      index: true,
    },
    captureContext: {
      type: String,
      enum: ["trip_start", "stop_delivery", "return_report", "damage_report"],
      default: "stop_delivery",
    },
    gps: {
      latitude: { type: Number },
      longitude: { type: Number },
      accuracyMeters: { type: Number },
      quality: { type: String, enum: ["high", "medium", "low", "exception"] },
    },
    mimeType: { type: String, trim: true },
    sizeBytes: { type: Number, min: 0 },
    dataUrl: { type: String, select: false },
    exceptionReason: { type: String, trim: true },
    clientOperationId: { type: String, trim: true },
    capturedAt: { type: Date, required: true, default: Date.now },
  },
  { timestamps: true }
);

DeliveryProofSchema.index({ dispatchId: 1, orderId: 1, proofType: 1 });
DeliveryProofSchema.index(
  { driverId: 1, clientOperationId: 1 },
  { unique: true, sparse: true }
);

export const DeliveryProof: Model<IDeliveryProof> =
  mongoose.models.DeliveryProof ||
  mongoose.model<IDeliveryProof>("DeliveryProof", DeliveryProofSchema);
