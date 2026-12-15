"use client";

import React, { useState, use } from "react";
import Link from "next/link";
import { format } from "date-fns";
import {
  Truck,
  ArrowLeft,
  CheckCircle,
  Clock,
  Package,
  Play,
  CheckCheck,
  XCircle,
  FileSpreadsheet,
  AlertTriangle,
  ShieldCheck,
  History,
  X,
} from "lucide-react";
import { StopDeliveryModal } from "@/components/delivery/StopDeliveryModal";
import { TripReconciliationModal } from "@/components/delivery/TripReconciliationModal";
import {
  useGetDispatchByIdQuery,
  useDispatchActionMutation,
} from "@/redux/services/operationsApi";
import { useGetMeQuery } from "@/redux/services/authApi";

const VARIANCE_APPROVE_ROLES = [
  "super_admin",
  "owner",
  "admin",
  "mother_admin",
  "dealership_admin",
  "manager",
  "accountant",
  "operations_manager",
];

export default function DispatchWorkbenchPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [activeStop, setActiveStop] = useState<any | null>(null);
  const [isReconcileOpen, setIsReconcileOpen] = useState(false);
  const [isApproveVarianceOpen, setIsApproveVarianceOpen] = useState(false);
  const [varianceReason, setVarianceReason] = useState("");
  const [varianceError, setVarianceError] = useState<string | null>(null);
  const [varianceSuccess, setVarianceSuccess] = useState<string | null>(null);
  const [isApprovingVariance, setIsApprovingVariance] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data: res, isLoading, refetch: fetchDispatch } = useGetDispatchByIdQuery(id);
  const { data: meRes } = useGetMeQuery();
  const [dispatchAction] = useDispatchActionMutation();
  const dispatch = res?.success ? (res.data as any) : null;
  const meRaw = meRes?.success ? (meRes.data as any) : null;
  const currentUser = meRaw?.user || meRaw;
  const assignedDriverId = String(dispatch?.deliverymanId?._id || dispatch?.deliverymanId || "");
  const canApproveVariance = Boolean(
    currentUser?.role &&
      VARIANCE_APPROVE_ROLES.includes(currentUser.role) &&
      (!assignedDriverId || String(currentUser.userId || "") !== assignedDriverId)
  );

  if (isLoading) {
    return <div className="p-12 text-center text-muted-foreground">Loading dispatch trip workbench...</div>;
  }

  if (!dispatch) {
    return <div className="p-12 text-center text-red-500">Dispatch trip not found.</div>;
  }

  const handleLoad = async () => {
    try {
      await dispatchAction({ id, action: "load" }).unwrap();
    } catch (err: any) {
      setActionError(err?.data?.message || err.message || "Load failed");
    }
  };

  const handleStart = async () => {
    try {
      await dispatchAction({ id, action: "start" }).unwrap();
    } catch (err: any) {
      setActionError(err?.data?.message || err.message || "Start failed");
    }
  };

  const handleApproveVariance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!varianceReason.trim()) {
      setVarianceError("Approval reason is required.");
      return;
    }
    setVarianceError(null);
    setVarianceSuccess(null);
    setIsApprovingVariance(true);
    try {
      await dispatchAction({
        id,
        action: "approve-variance",
        body: { reason: varianceReason.trim() },
      }).unwrap();
      setVarianceSuccess("Dispatch variance approved and locked.");
      setVarianceReason("");
      setIsApproveVarianceOpen(false);
      fetchDispatch();
    } catch (err: any) {
      setVarianceError(err?.data?.message || err?.message || "Failed to approve variance");
    } finally {
      setIsApprovingVariance(false);
    }
  };

  return (
    <div className="container mx-auto px-4 py-6 max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-4">
        <div className="flex items-center gap-3">
          <Link href="/delivery" className="p-2 rounded-md hover:bg-muted text-muted-foreground">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold font-mono text-foreground">{dispatch.dispatchNumber}</h1>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-primary/10 text-primary font-medium">
                {dispatch.status}
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Trip Date: {format(new Date(dispatch.tripDate), "PPP")} • Origin: {dispatch.warehouseId?.name}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {dispatch.status === "READY_FOR_DISPATCH" && (
            <button
              onClick={handleLoad}
              className="px-3.5 py-2 text-xs font-medium rounded-md bg-indigo-600 text-white hover:bg-indigo-700 flex items-center gap-1.5"
            >
              <Package className="w-3.5 h-3.5" /> Confirm Vehicle Loading
            </button>
          )}

          {dispatch.status === "LOADED" && (
            <button
              onClick={handleStart}
              className="px-3.5 py-2 text-xs font-medium rounded-md bg-amber-600 text-white hover:bg-amber-700 flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5" /> Start Trip (In-Transit)
            </button>
          )}

          {(dispatch.status === "DELIVERED" || dispatch.status === "PARTIALLY_DELIVERED") &&
            !dispatch.completedAt && (
              <button
                onClick={() => setIsReconcileOpen(true)}
                className="px-3.5 py-2 text-xs font-medium rounded-md bg-emerald-600 text-white hover:bg-emerald-700 flex items-center gap-1.5"
              >
                <CheckCheck className="w-3.5 h-3.5" /> Reconcile & Close Trip
              </button>
            )}

          {dispatch.reconciliation?.varianceApprovalStatus === "pending_approval" &&
            canApproveVariance && (
              <button
                onClick={() => {
                  setVarianceError(null);
                  setIsApproveVarianceOpen(true);
                }}
                className="px-3.5 py-2 text-xs font-medium rounded-md bg-amber-600 text-white hover:bg-amber-700 flex items-center gap-1.5"
              >
                <ShieldCheck className="w-3.5 h-3.5" /> Approve Variance
              </button>
            )}
        </div>
      </div>

      {actionError && (
        <div className="p-3 text-xs text-red-600 bg-red-500/10 border border-red-200 rounded-md">
          {actionError}
        </div>
      )}

      {/* Trip Custody Details */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 rounded-xl border bg-card">
          <span className="text-xs text-muted-foreground">Assigned Vehicle</span>
          <div className="font-semibold text-foreground mt-1">
            {dispatch.vehicleNumber || "Unassigned"}
          </div>
          <p className="text-xs text-muted-foreground">
            {dispatch.vehicleId?.modelName ? `${dispatch.vehicleId.modelName}` : "Standard Logistics Fleet"}
          </p>
        </div>

        <div className="p-4 rounded-xl border bg-card">
          <span className="text-xs text-muted-foreground">Assigned Deliveryman</span>
          <div className="font-semibold text-foreground mt-1">
            {dispatch.deliverymanName || "Unassigned"}
          </div>
          <p className="text-xs text-muted-foreground">{dispatch.deliverymanPhone || "No contact info"}</p>
        </div>

        <div className="p-4 rounded-xl border bg-card">
          <span className="text-xs text-muted-foreground">Trip Summary</span>
          <div className="font-semibold text-foreground mt-1">{dispatch.orders?.length || 0} Delivery Stops</div>
          <p className="text-xs text-muted-foreground">{dispatch.items?.length || 0} Total Product Lines</p>
        </div>
      </div>

      {/* Delivery Stops Sheet */}
      <div className="border rounded-xl bg-card overflow-hidden">
        <div className="p-4 border-b bg-muted/20 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-foreground">Retailer Delivery Stops & Outcomes</h2>
          <span className="text-xs text-muted-foreground">Click stop to record delivery</span>
        </div>

        <div className="divide-y text-xs">
          {dispatch.orders?.map((stop: any, idx: number) => (
            <div
              key={idx}
              className="p-4 flex items-center justify-between hover:bg-muted/30 transition-colors"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-primary/10 text-primary font-bold flex items-center justify-center text-[10px]">
                    {stop.stopSequence || idx + 1}
                  </span>
                  <span className="font-semibold text-foreground">{stop.customerName}</span>
                  <span className="font-mono text-muted-foreground">({stop.orderNumber})</span>
                </div>
                <p className="text-muted-foreground text-[11px] pl-7">
                  {stop.address || "Store delivery address"} • {stop.phone || "No phone"}
                </p>
              </div>

              <div className="flex items-center gap-4">
                <div className="text-right">
                  <div className="font-mono font-medium">৳{(stop.cashCollected || 0).toLocaleString()}</div>
                  <div className="text-[10px] text-muted-foreground">Collected</div>
                </div>

                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                    stop.status === "delivered"
                      ? "bg-emerald-500/10 text-emerald-600 border-emerald-200"
                      : stop.status === "partially_delivered"
                      ? "bg-amber-500/10 text-amber-600 border-amber-200"
                      : stop.status === "failed" || stop.status === "rejected"
                      ? "bg-red-500/10 text-red-600 border-red-200"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  {stop.status}
                </span>

                {(dispatch.status === "LOADED" ||
                  dispatch.status === "IN_TRANSIT" ||
                  dispatch.status === "PARTIALLY_DELIVERED") && (
                  <button
                    onClick={() => setActiveStop(stop)}
                    className="px-2.5 py-1 text-xs font-medium rounded-md border border-input bg-background hover:bg-muted"
                  >
                    Record Delivery
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Delivery Proofs Captured by Driver */}
      {Array.isArray(dispatch.proofs) && dispatch.proofs.length > 0 && (
        <div className="border rounded-xl bg-card overflow-hidden">
          <div className="p-4 border-b bg-muted/20 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">
              Captured Delivery Proofs ({dispatch.proofs.length})
            </h2>
            <span className="text-xs text-muted-foreground">GPS, Signature &amp; Photo Evidence</span>
          </div>
          <div className="p-4 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            {dispatch.proofs.map((p: any) => (
              <div key={p._id} className="p-3 rounded-lg border bg-muted/10 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold uppercase text-primary">{p.proofType}</span>
                  <span className="text-[11px] text-muted-foreground">
                    {p.capturedAt ? format(new Date(p.capturedAt), "PPp") : ""}
                  </span>
                </div>
                {p.gps && (
                  <div className="text-muted-foreground font-mono">
                    {p.gps.quality === "exception"
                      ? `Exception: ${p.exceptionReason}`
                      : `${Number(p.gps.latitude).toFixed(5)}, ${Number(p.gps.longitude).toFixed(5)} (±${p.gps.accuracyMeters ?? "?"}m)`}
                  </div>
                )}
                {p.exceptionReason && p.proofType !== "gps" && (
                  <div className="text-amber-700">Reason: {p.exceptionReason}</div>
                )}
                {(p.proofType === "signature" || p.proofType === "photo") && !p.exceptionReason && (
                  <a
                    href={`/api/v1/delivery-man/proofs/${p._id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-primary underline font-medium inline-block"
                  >
                    View Private Proof Record
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Reconciliation & Variance Approval Panel */}
      {dispatch.reconciliation && (
        <div className="border rounded-xl bg-card overflow-hidden">
          <div className="p-4 border-b bg-muted/20 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-primary" />
              <h2 className="text-sm font-semibold text-foreground">
                Trip Reconciliation &amp; Variance Approval
              </h2>
              {dispatch.reconciliation.varianceApprovalStatus === "pending_approval" ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-500/10 text-amber-700 border border-amber-200">
                  <AlertTriangle className="w-3 h-3" /> Pending Approval
                </span>
              ) : dispatch.reconciliation.varianceApprovalStatus === "approved" ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/10 text-emerald-700 border border-emerald-200">
                  <CheckCircle className="w-3 h-3" /> Variance Approved
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-muted text-muted-foreground">
                  Balanced (No Variance)
                </span>
              )}
            </div>

            {dispatch.reconciliation.varianceApprovalStatus === "pending_approval" &&
              canApproveVariance && (
                <button
                  onClick={() => {
                    setVarianceError(null);
                    setIsApproveVarianceOpen(true);
                  }}
                  className="px-3 py-1.5 text-xs font-medium rounded-md bg-amber-600 text-white hover:bg-amber-700 flex items-center gap-1.5"
                >
                  <ShieldCheck className="w-3.5 h-3.5" /> Approve Variance
                </button>
              )}
          </div>

          {varianceSuccess && (
            <div className="mx-4 mt-3 p-2.5 text-xs text-emerald-700 bg-emerald-500/10 border border-emerald-200 rounded-md">
              {varianceSuccess}
            </div>
          )}

          <div className="p-4 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="space-y-1">
              <div className="font-semibold text-foreground">Trip &amp; Dealership</div>
              <div className="text-muted-foreground">
                Dispatch: <span className="font-mono text-foreground">{dispatch.dispatchNumber}</span>
              </div>
              <div className="text-muted-foreground">
                Dealership(s):{" "}
                {(dispatch.dealershipIds || [])
                  .map((d: any) => d?.name || String(d))
                  .join(", ") || "N/A"}
              </div>
              <div className="text-muted-foreground">Driver: {dispatch.deliverymanName || "Unassigned"}</div>
              <div className="text-muted-foreground">Vehicle: {dispatch.vehicleNumber || "Unassigned"}</div>
            </div>

            <div className="space-y-1">
              <div className="font-semibold text-foreground">Stock Reconciliation</div>
              <div className="text-muted-foreground">
                Expected (Loaded): <strong className="text-foreground">{dispatch.reconciliation.totalLoadedQuantity}</strong>
              </div>
              <div className="text-muted-foreground">
                Actual (Delivered / Ret / Dmg / Undeliv):{" "}
                <strong className="text-foreground">
                  {dispatch.reconciliation.totalDeliveredQuantity} /{" "}
                  {dispatch.reconciliation.totalReturnedQuantity} /{" "}
                  {dispatch.reconciliation.totalDamagedQuantity} /{" "}
                  {dispatch.reconciliation.totalUndeliveredQuantity}
                </strong>
              </div>
              <div className="text-muted-foreground">
                Stock Variance:{" "}
                <strong className={dispatch.reconciliation.stockVariance !== 0 ? "text-red-600" : "text-emerald-600"}>
                  {dispatch.reconciliation.stockVariance}
                </strong>
              </div>
            </div>

            <div className="space-y-1">
              <div className="font-semibold text-foreground">Cash Reconciliation</div>
              <div className="text-muted-foreground">
                Expected / Collected:{" "}
                <strong className="font-mono text-foreground">
                  ৳{Number(dispatch.reconciliation.totalCashCollected || 0).toLocaleString()}
                </strong>
              </div>
              <div className="text-muted-foreground">
                Deposited:{" "}
                <strong className="font-mono text-foreground">
                  ৳{Number(dispatch.reconciliation.cashDeposited || 0).toLocaleString()}
                </strong>
              </div>
              <div className="text-muted-foreground">
                Cash Variance:{" "}
                <strong
                  className={`font-mono ${
                    Math.abs(Number(dispatch.reconciliation.cashDifference || 0)) > 0.01
                      ? "text-red-600"
                      : "text-emerald-600"
                  }`}
                >
                  ৳{Number(dispatch.reconciliation.cashDifference || 0).toLocaleString()}
                </strong>
              </div>
            </div>
          </div>

          {(dispatch.reconciliation.varianceApprovedBy ||
            (dispatch.reconciliation.varianceApprovalHistory || []).length > 0) && (
            <div className="px-4 pb-4 pt-2 border-t bg-muted/10 text-[11px] space-y-1.5">
              {dispatch.reconciliation.varianceApprovedBy && (
                <div className="text-emerald-700 font-medium">
                  Approved By: <span className="font-mono">{String(dispatch.reconciliation.varianceApprovedBy)}</span> •{" "}
                  {dispatch.reconciliation.varianceApprovedAt
                    ? format(new Date(dispatch.reconciliation.varianceApprovedAt), "PPp")
                    : ""}{" "}
                  • Reason: {dispatch.reconciliation.varianceApprovalReason || dispatch.reconciliation.notes}
                </div>
              )}
              {(dispatch.reconciliation.varianceApprovalHistory || []).length > 0 && (
                <div className="space-y-1">
                  <div className="font-semibold text-muted-foreground flex items-center gap-1">
                    <History className="w-3.5 h-3.5" /> Approval History
                  </div>
                  {(dispatch.reconciliation.varianceApprovalHistory || []).map((h: any, idx: number) => (
                    <div key={idx} className="text-muted-foreground flex flex-wrap gap-3">
                      <span className="font-mono uppercase text-foreground">{h.action}</span>
                      <span>Actor: {String(h.actorId || "System")}</span>
                      <span>Cash Diff: ৳{Number(h.cashDifference || 0).toLocaleString()}</span>
                      <span>Stock Var: {h.stockVariance ?? 0}</span>
                      {h.reason && <span>Reason: {h.reason}</span>}
                      <span>{h.timestamp ? format(new Date(h.timestamp), "PPp") : ""}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Modals */}
      {activeStop && (
        <StopDeliveryModal
          isOpen={!!activeStop}
          onClose={() => setActiveStop(null)}
          stop={activeStop}
          items={dispatch.items?.filter((it: any) => String(it.orderId) === String(activeStop.orderId)) || []}
          dispatchId={dispatch._id}
          onSuccess={() => fetchDispatch()}
        />
      )}

      {isReconcileOpen && (
        <TripReconciliationModal
          isOpen={isReconcileOpen}
          onClose={() => setIsReconcileOpen(false)}
          dispatch={dispatch}
          onSuccess={() => fetchDispatch()}
        />
      )}

      {isApproveVarianceOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-background border border-border rounded-xl shadow-xl w-full max-w-md flex flex-col">
            <div className="flex items-center justify-between p-4 border-b">
              <div>
                <h2 className="text-base font-semibold text-foreground">Confirm Variance Approval</h2>
                <p className="text-xs text-muted-foreground">{dispatch.dispatchNumber}</p>
              </div>
              <button
                onClick={() => setIsApproveVarianceOpen(false)}
                className="p-1 rounded-md text-muted-foreground hover:bg-muted"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleApproveVariance} className="p-4 space-y-4 text-xs">
              {varianceError && (
                <div className="p-2.5 text-red-600 bg-red-500/10 border border-red-200 rounded-md">
                  {varianceError}
                </div>
              )}
              <div className="p-3 rounded-lg bg-muted/30 border space-y-1">
                <div>
                  Cash Variance:{" "}
                  <strong className="font-mono text-red-600">
                    ৳{Number(dispatch.reconciliation?.cashDifference || 0).toLocaleString()}
                  </strong>
                </div>
                <div>
                  Stock Variance:{" "}
                  <strong className="font-mono">
                    {dispatch.reconciliation?.stockVariance ?? 0}
                  </strong>
                </div>
                <div className="text-muted-foreground">
                  This action is permanent and cannot be overwritten once approved.
                </div>
              </div>
              <div>
                <label className="block font-medium text-muted-foreground mb-1">
                  Mandatory Approval Reason
                </label>
                <textarea
                  rows={3}
                  required
                  value={varianceReason}
                  onChange={(e) => setVarianceReason(e.target.value)}
                  placeholder="Explain verification and approval decision..."
                  className="w-full rounded-md border border-input bg-background p-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t">
                <button
                  type="button"
                  onClick={() => setIsApproveVarianceOpen(false)}
                  className="px-3.5 py-2 rounded-md border text-xs font-medium hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isApprovingVariance}
                  className="px-3.5 py-2 rounded-md bg-amber-600 text-white text-xs font-medium hover:bg-amber-700 disabled:opacity-50"
                >
                  {isApprovingVariance ? "Approving..." : "Confirm & Approve Variance"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
