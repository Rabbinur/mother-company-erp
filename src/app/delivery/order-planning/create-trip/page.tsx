"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Truck, MapPin, CheckCircle2, AlertCircle } from "lucide-react";

export default function CreateBulkTripPage() {
  const router = useRouter();
  const [dealershipId, setDealershipId] = useState("");
  const [deliveryArea, setDeliveryArea] = useState("");
  const [plannedDeliveryDate, setPlannedDeliveryDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [deliverymanId, setDeliverymanId] = useState("");
  const [vehicleId, setVehicleId] = useState("");
  const [notes, setNotes] = useState("");
  const [orders, setOrders] = useState<any[]>([]);
  const [drivers, setDrivers] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [idempotencyKey] = useState(() =>
    typeof crypto !== "undefined" && crypto.randomUUID
      ? `bulk_trip_${crypto.randomUUID()}`
      : `bulk_trip_${Date.now()}`
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const raw = sessionStorage.getItem("area_planning_trip_draft");
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed.dealershipId) setDealershipId(parsed.dealershipId);
        if (parsed.deliveryArea) setDeliveryArea(parsed.deliveryArea);
        if (Array.isArray(parsed.orders)) setOrders(parsed.orders);
      } catch {
        // ignore invalid draft
      }
    }
  }, []);

  useEffect(() => {
    if (!dealershipId) return;
    const qs = `?dealershipId=${encodeURIComponent(dealershipId)}`;
    Promise.all([
      fetch(`/api/v1/delivery/order-planning/drivers${qs}`, { credentials: "include" }).then((r) =>
        r.json()
      ),
      fetch(`/api/v1/delivery/order-planning/vehicles${qs}`, { credentials: "include" }).then((r) =>
        r.json()
      ),
    ])
      .then(([dJson, vJson]) => {
        if (dJson.success && Array.isArray(dJson.data)) setDrivers(dJson.data);
        if (vJson.success && Array.isArray(vJson.data)) setVehicles(vJson.data);
      })
      .catch(() => {});
  }, [dealershipId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dealershipId || !deliveryArea || !deliverymanId || !vehicleId || orders.length === 0) {
      setError("Dealership, delivery area, driver, vehicle, and at least one order are required.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/delivery/dispatches/bulk-create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          dealershipId,
          deliveryArea,
          plannedDeliveryDate,
          deliverymanId,
          vehicleId,
          orderIds: orders.map((o) => o._id),
          notes: notes.trim() || undefined,
          idempotencyKey,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to create delivery trip");
      }
      sessionStorage.removeItem("area_planning_trip_draft");
      router.push(`/delivery/dispatches/${json.data._id}`);
    } catch (err: any) {
      setError(err.message || "Bulk trip creation failed");
    } finally {
      setSubmitting(false);
    }
  };

  const totalQty = orders.reduce((s, o) => s + (o.totalQuantity || 0), 0);
  const totalValue = orders.reduce((s, o) => s + (o.grandTotal || 0), 0);

  return (
    <div className="container mx-auto px-4 py-6 max-w-4xl space-y-6">
      <div className="flex items-center gap-3 border-b pb-4">
        <Link
          href="/delivery/order-planning"
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md hover:bg-muted text-muted-foreground"
        >
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div>
          <h1 className="text-xl font-bold text-foreground">Create Area-wise Delivery Trip</h1>
          <p className="text-xs text-muted-foreground">
            Assign one delivery person and vehicle to all selected orders in {deliveryArea || "the area"}.
          </p>
        </div>
      </div>

      {error && (
        <div className="p-3 text-xs text-red-600 bg-red-500/10 border border-red-200 rounded-md flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {orders.length === 0 ? (
        <div className="p-8 border rounded-xl bg-card text-center space-y-3 text-sm">
          <p className="text-muted-foreground">No orders selected for bulk trip creation.</p>
          <Link
            href="/delivery/order-planning"
            className="inline-flex min-h-[44px] items-center px-4 rounded-md bg-primary text-primary-foreground text-xs font-medium"
          >
            Return to Order Planning Pool
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="p-4 rounded-xl border bg-card grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-medium text-muted-foreground mb-1">Delivery Area</label>
              <div className="min-h-[44px] px-3 flex items-center gap-2 rounded-md border bg-muted/30 font-semibold">
                <MapPin className="w-4 h-4 text-primary" /> {deliveryArea}
              </div>
            </div>

            <div>
              <label className="block font-medium text-muted-foreground mb-1">
                Planned Delivery Date
              </label>
              <input
                type="date"
                required
                value={plannedDeliveryDate}
                onChange={(e) => setPlannedDeliveryDate(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-md border border-input bg-background"
              />
            </div>

            <div>
              <label className="block font-medium text-muted-foreground mb-1">
                Delivery Person (Driver)
              </label>
              <select
                required
                value={deliverymanId}
                onChange={(e) => setDeliverymanId(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-md border border-input bg-background"
              >
                <option value="">Select authorized driver...</option>
                {drivers.map((d) => (
                  <option key={d._id} value={d._id} disabled={!d.isAvailable}>
                    {d.name} {d.phone ? `(${d.phone})` : ""}{" "}
                    {!d.isAvailable ? `[Busy: ${d.activeTripNumber}]` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-medium text-muted-foreground mb-1">Vehicle</label>
              <select
                required
                value={vehicleId}
                onChange={(e) => setVehicleId(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-md border border-input bg-background"
              >
                <option value="">Select active vehicle...</option>
                {vehicles.map((v) => (
                  <option key={v._id} value={v._id} disabled={!v.isAvailable}>
                    {v.registrationNumber} ({v.vehicleType}){" "}
                    {!v.isAvailable ? `[Busy: ${v.activeTripNumber}]` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block font-medium text-muted-foreground mb-1">
                Trip / Route Notes (Optional)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Route sequence or loading instructions..."
                className="w-full p-2.5 rounded-md border border-input bg-background"
              />
            </div>
          </div>

          {/* Selected Orders Summary */}
          <div className="border rounded-xl bg-card overflow-hidden">
            <div className="p-4 border-b bg-muted/20 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-foreground">
                Selected Orders ({orders.length})
              </span>
              <span className="text-muted-foreground">
                Total Qty: <strong className="text-foreground">{totalQty}</strong> • Total Value:{" "}
                <strong className="font-mono text-foreground">৳{totalValue.toLocaleString()}</strong>
              </span>
            </div>
            <div className="divide-y text-xs">
              {orders.map((o) => (
                <div key={o._id} className="p-3 flex items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-semibold text-foreground">{o.orderNumber}</span>
                    <span className="text-muted-foreground ml-2">
                      {o.customer?.shopName || o.customer?.name}
                    </span>
                  </div>
                  <div className="font-mono">
                    {o.totalQuantity} units • ৳{Number(o.grandTotal || 0).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3">
            <Link
              href="/delivery/order-planning"
              className="min-h-[44px] px-4 rounded-md border flex items-center justify-center text-xs font-medium"
            >
              Back to Order Pool
            </Link>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] px-5 rounded-md bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              {submitting ? "Creating Trip..." : "Confirm & Create Delivery Trip"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
