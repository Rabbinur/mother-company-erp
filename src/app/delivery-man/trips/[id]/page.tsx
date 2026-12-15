"use client";

import React, { useEffect, useState, useCallback, use } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  MapPin,
  Phone,
  Play,
  CheckCheck,
  Camera,
  Navigation,
  AlertCircle,
  CheckCircle2,
  X,
} from "lucide-react";
import { DeliveryManShell } from "@/components/delivery-man/DeliveryManShell";
import { SignaturePad } from "@/components/delivery-man/SignaturePad";
import { getCachedTripById } from "@/lib/pwa/delivery-indexeddb";
import { queueActionForSync, createClientOpId } from "@/lib/pwa/delivery-sync-engine";

export default function DeliveryManTripDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [trip, setTrip] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [completing, setCompleting] = useState(false);

  // Active Stop Modal state
  const [activeStop, setActiveStop] = useState<any>(null);
  const [outcome, setOutcome] = useState<"delivered" | "partially_delivered" | "failed">("delivered");
  const [itemEdits, setItemEdits] = useState<any[]>([]);
  const [cashCollected, setCashCollected] = useState("0");
  const [shortReason, setShortReason] = useState("");
  const [failureReason, setFailureReason] = useState("Customer unavailable");
  const [notes, setNotes] = useState("");

  // Proof capture state
  const [gpsState, setGpsState] = useState<{
    latitude?: number;
    longitude?: number;
    accuracyMeters?: number;
    exceptionReason?: string;
    statusText: string;
  }>({ statusText: "Not captured" });
  const [signatureDataUrl, setSignatureDataUrl] = useState<string>("");
  const [signatureRefusedReason, setSignatureRefusedReason] = useState("");
  const [photoDataUrl, setPhotoDataUrl] = useState<string>("");
  const [photoMimeType, setPhotoMimeType] = useState<string>("image/jpeg");
  const [submittingStop, setSubmittingStop] = useState(false);

  const loadTrip = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (typeof navigator !== "undefined" && navigator.onLine) {
        const res = await fetch(`/api/v1/delivery-man/trips/${id}`, { credentials: "include" });
        const json = await res.json();
        if (res.ok && json.success) {
          setTrip(json.data);
          return;
        }
      }
      const cached = await getCachedTripById(id).catch(() => null);
      if (cached) {
        setTrip(cached);
      } else {
        setError("Trip not available offline. Connect to internet and sync first.");
      }
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadTrip();
  }, [loadTrip]);

  const captureBrowserGps = (): Promise<{
    latitude?: number;
    longitude?: number;
    accuracyMeters?: number;
    exceptionReason?: string;
  }> => {
    return new Promise((resolve) => {
      if (typeof navigator === "undefined" || !navigator.geolocation) {
        resolve({ exceptionReason: "Geolocation API unavailable on device" });
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          resolve({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracyMeters: Math.round(pos.coords.accuracy),
          });
        },
        (err) => {
          resolve({ exceptionReason: `GPS unavailable (${err.message || err.code})` });
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 15000 }
      );
    });
  };

  const handleStartTrip = async () => {
    setStarting(true);
    setError(null);
    setNotice(null);
    try {
      const gps = await captureBrowserGps();
      if (typeof navigator !== "undefined" && navigator.onLine) {
        const res = await fetch(`/api/v1/delivery-man/trips/${id}/start`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ gps, clientOperationId: createClientOpId("trip_start") }),
        });
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(json.message || "Failed to start trip");
        setNotice("Trip started!");
        await loadTrip();
      } else {
        await queueActionForSync({
          operationType: "trip_start",
          dispatchId: id,
          payload: { gps },
        });
        setNotice("Offline: Trip start queued for sync.");
      }
    } catch (err: any) {
      setError(err.message || "Could not start trip");
    } finally {
      setStarting(false);
    }
  };

  const handleCompleteTrip = async () => {
    setCompleting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/v1/delivery-man/trips/${id}/complete`, {
        method: "POST",
        credentials: "include",
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || "Cannot complete trip");
      setNotice("Trip submitted for manager reconciliation!");
      await loadTrip();
    } catch (err: any) {
      setError(err.message || "Trip completion failed");
    } finally {
      setCompleting(false);
    }
  };

  const openStopModal = (stop: any) => {
    setActiveStop(stop);
    setOutcome("delivered");
    setItemEdits(
      (stop.items || []).map((it: any) => ({
        variantId: it.variantId,
        name: it.name,
        sku: it.sku,
        remainingQuantity: it.remainingQuantity,
        deliveredQuantity: it.remainingQuantity,
        returnedQuantity: 0,
        damagedQuantity: 0,
        returnReason: "",
        condition: "good",
      }))
    );
    setCashCollected(String(stop.paymentSummary?.remainingPayable || 0));
    setShortReason("");
    setFailureReason("Customer unavailable");
    setNotes("");
    setGpsState({ statusText: "Not captured" });
    setSignatureDataUrl("");
    setSignatureRefusedReason("");
    setPhotoDataUrl("");
    setError(null);
  };

  const handleCaptureGpsForStop = async () => {
    setGpsState({ statusText: "Locating..." });
    const g = await captureBrowserGps();
    if (g.latitude !== undefined && g.longitude !== undefined) {
      setGpsState({
        ...g,
        statusText: `${g.latitude.toFixed(5)}, ${g.longitude.toFixed(5)} (±${g.accuracyMeters ?? "?"}m)`,
      });
    } else {
      setGpsState({
        exceptionReason: g.exceptionReason,
        statusText: g.exceptionReason || "GPS unavailable",
      });
    }
  };

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Photo must be JPEG, PNG, or WebP");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Photo size must be <= 5 MB");
      return;
    }
    setPhotoMimeType(file.type);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setPhotoDataUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitStop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStop) return;
    setSubmittingStop(true);
    setError(null);

    try {
      const cashNum = Number(cashCollected || 0);
      const collectionIdempotencyKey = createClientOpId("col");
      const isOnline = typeof navigator !== "undefined" && navigator.onLine;

      const proofsToSend: any[] = [];
      if (gpsState.latitude !== undefined || gpsState.exceptionReason) {
        proofsToSend.push({
          proofType: "gps",
          gps:
            gpsState.latitude !== undefined
              ? {
                  latitude: gpsState.latitude,
                  longitude: gpsState.longitude,
                  accuracyMeters: gpsState.accuracyMeters,
                }
              : undefined,
          exceptionReason: gpsState.exceptionReason,
        });
      }
      if (signatureDataUrl || signatureRefusedReason.trim()) {
        proofsToSend.push({
          proofType: "signature",
          dataUrl: signatureDataUrl || undefined,
          exceptionReason: signatureRefusedReason.trim() || undefined,
        });
      }
      if (photoDataUrl) {
        proofsToSend.push({
          proofType: "photo",
          dataUrl: photoDataUrl,
          mimeType: photoMimeType,
        });
      }

      if (isOnline) {
        for (const p of proofsToSend) {
          const pRes = await fetch(`/api/v1/delivery-man/stops/${activeStop.orderId}/proof`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({
              dispatchId: id,
              ...p,
              clientOperationId: createClientOpId("proof"),
            }),
          });
          const pJson = await pRes.json();
          if (!pRes.ok || !pJson.success) {
            throw new Error(pJson.message || "Failed to upload proof");
          }
        }

        if (outcome === "failed") {
          const fRes = await fetch(`/api/v1/delivery-man/stops/${activeStop.orderId}/fail`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({
              dispatchId: id,
              failureReason,
              notes: notes.trim() || undefined,
            }),
          });
          const fJson = await fRes.json();
          if (!fRes.ok || !fJson.success) throw new Error(fJson.message || "Failed to record failure");
        } else {
          const dRes = await fetch(`/api/v1/delivery-man/stops/${activeStop.orderId}/deliver`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({
              dispatchId: id,
              status: outcome,
              deliveredItems: itemEdits.map((it) => ({
                variantId: it.variantId,
                deliveredQuantity: Number(it.deliveredQuantity || 0),
                returnedQuantity: Number(it.returnedQuantity || 0),
                damagedQuantity: Number(it.damagedQuantity || 0),
                returnReason: it.returnReason || undefined,
                condition: it.condition,
              })),
              cashCollected: cashNum,
              collectionIdempotencyKey,
              notes:
                outcome === "partially_delivered"
                  ? shortReason.trim() || notes.trim()
                  : notes.trim() || undefined,
            }),
          });
          const dJson = await dRes.json();
          if (!dRes.ok || !dJson.success) throw new Error(dJson.message || "Delivery submission failed");
        }

        setNotice(`Stop ${activeStop.orderNumber} updated!`);
        setActiveStop(null);
        await loadTrip();
      } else {
        // Offline queue path
        for (const p of proofsToSend) {
          await queueActionForSync({
            operationType: "stop_proof",
            dispatchId: id,
            orderId: activeStop.orderId,
            payload: p,
          });
        }
        await queueActionForSync({
          operationType: outcome === "failed" ? "stop_fail" : "stop_deliver",
          dispatchId: id,
          orderId: activeStop.orderId,
          payload:
            outcome === "failed"
              ? { failureReason, notes: notes.trim() || undefined }
              : {
                  status: outcome,
                  deliveredItems: itemEdits.map((it) => ({
                    variantId: it.variantId,
                    deliveredQuantity: Number(it.deliveredQuantity || 0),
                    returnedQuantity: Number(it.returnedQuantity || 0),
                    damagedQuantity: Number(it.damagedQuantity || 0),
                    returnReason: it.returnReason || undefined,
                    condition: it.condition,
                  })),
                  cashCollected: cashNum,
                  collectionIdempotencyKey,
                  notes:
                    outcome === "partially_delivered"
                      ? shortReason.trim() || notes.trim()
                      : notes.trim() || undefined,
                },
        });
        setNotice(`Offline: ${activeStop.orderNumber} queued (pending ERP confirmation).`);
        setActiveStop(null);
      }
    } catch (err: any) {
      setError(err.message || "Failed to save stop outcome");
    } finally {
      setSubmittingStop(false);
    }
  };

  return (
    <DeliveryManShell title={trip?.dispatchNumber || "Trip Details"} onSyncComplete={loadTrip}>
      <div className="flex items-center justify-between">
        <Link
          href="/delivery-man/trips"
          className="min-h-[44px] px-3 rounded-xl border bg-white text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="w-4 h-4" /> All Trips
        </Link>

        {trip?.status === "LOADED" && (
          <button
            type="button"
            disabled={starting}
            onClick={handleStartTrip}
            className="min-h-[44px] px-4 rounded-xl bg-amber-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Play className="w-4 h-4" /> {starting ? "Starting..." : "Start Trip"}
          </button>
        )}

        {(trip?.status === "DELIVERED" || trip?.status === "PARTIALLY_DELIVERED") &&
          !trip?.completedAt && (
            <button
              type="button"
              disabled={completing}
              onClick={handleCompleteTrip}
              className="min-h-[44px] px-4 rounded-xl bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <CheckCheck className="w-4 h-4" /> {completing ? "Submitting..." : "Complete Trip"}
            </button>
          )}
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {loading ? (
        <div className="h-40 rounded-2xl bg-slate-200 animate-pulse" />
      ) : trip ? (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-sm text-slate-900">{trip.deliveryArea}</span>
              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 font-semibold">
                {String(trip.status || "").replace(/_/g, " ")}
              </span>
            </div>
            <div className="text-slate-600">
              Vehicle: <strong>{trip.vehicleNumber || "Unassigned"}</strong> • Progress:{" "}
              <strong>{trip.completedStops ?? 0}/{trip.totalStops ?? 0}</strong> stops
            </div>
          </div>

          <div className="space-y-3">
            {(trip.stops || []).map((stop: any, idx: number) => (
              <div key={stop.orderId} className="p-4 rounded-2xl bg-white border border-slate-200 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm text-slate-900">
                      #{stop.stopSequence || idx + 1} {stop.shopName || stop.customerName}
                    </div>
                    <div className="font-mono text-slate-500">{stop.orderNumber}</div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100">
                    {stop.status}
                  </span>
                </div>

                <div className="text-slate-600 flex items-start gap-1.5">
                  <MapPin className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  <span>{stop.address || "No address"}</span>
                </div>

                {stop.phone && (
                  <a
                    href={`tel:${stop.phone}`}
                    className="inline-flex min-h-[36px] items-center gap-1.5 text-blue-700 font-semibold"
                  >
                    <Phone className="w-3.5 h-3.5" /> {stop.phone}
                  </a>
                )}

                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                  {(stop.items || []).map((it: any) => (
                    <div key={it.variantId} className="flex justify-between">
                      <span>
                        {it.name} ({it.sku})
                      </span>
                      <span className="font-mono font-semibold">
                        {it.deliveredQuantity}/{it.orderQuantity}
                      </span>
                    </div>
                  ))}
                  <div className="pt-1 border-t border-slate-200 flex justify-between font-semibold">
                    <span>Remaining Payable:</span>
                    <span className="font-mono">
                      ৳{Number(stop.paymentSummary?.remainingPayable || 0).toLocaleString()}
                    </span>
                  </div>
                </div>

                {(trip.status === "IN_TRANSIT" ||
                  trip.status === "LOADED" ||
                  trip.status === "PARTIALLY_DELIVERED") && (
                  <button
                    type="button"
                    onClick={() => openStopModal(stop)}
                    className="w-full min-h-[48px] rounded-xl bg-slate-900 text-white font-bold text-xs"
                  >
                    {stop.status === "pending" ? "Record Delivery & Proof" : "Update Stop"}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Stop Execution Modal */}
      {activeStop && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center">
          <div className="bg-white w-full max-w-lg rounded-t-2xl sm:rounded-2xl max-h-[92vh] flex flex-col">
            <div className="p-4 border-b flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold">{activeStop.shopName || activeStop.customerName}</h2>
                <p className="text-[11px] font-mono text-slate-500">{activeStop.orderNumber}</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveStop(null)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitStop} className="p-4 overflow-y-auto space-y-4 text-xs flex-1">
              <div className="grid grid-cols-3 gap-2">
                {(["delivered", "partially_delivered", "failed"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setOutcome(st)}
                    className={`min-h-[48px] px-2 rounded-xl border font-bold ${
                      outcome === st
                        ? "bg-slate-900 text-white border-slate-900"
                        : "bg-white text-slate-700 border-slate-300"
                    }`}
                  >
                    {st === "delivered" ? "Full" : st === "partially_delivered" ? "Partial" : "Failed"}
                  </button>
                ))}
              </div>

              {outcome === "failed" ? (
                <div className="space-y-3">
                  <div>
                    <label className="block font-semibold mb-1">Failure Reason</label>
                    <select
                      value={failureReason}
                      onChange={(e) => setFailureReason(e.target.value)}
                      className="w-full min-h-[48px] px-3 rounded-xl border border-slate-300"
                    >
                      <option>Customer unavailable</option>
                      <option>Shop closed</option>
                      <option>Customer refused</option>
                      <option>Incorrect address</option>
                      <option>Payment issue</option>
                      <option>Other</option>
                    </select>
                  </div>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional note..."
                    className="w-full p-3 rounded-xl border border-slate-300"
                  />
                </div>
              ) : (
                <div className="space-y-3">
                  {itemEdits.map((it, idx) => (
                    <div key={it.variantId} className="p-3 rounded-xl border bg-slate-50 space-y-2">
                      <div className="font-semibold">
                        {it.name} <span className="font-mono text-slate-500">({it.sku})</span>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[10px] text-slate-500">Delivered</label>
                          <input
                            type="number"
                            min="0"
                            max={it.remainingQuantity}
                            value={it.deliveredQuantity}
                            onChange={(e) => {
                              const copy = [...itemEdits];
                              copy[idx] = { ...copy[idx], deliveredQuantity: Number(e.target.value) };
                              setItemEdits(copy);
                            }}
                            className="w-full min-h-[44px] px-2 rounded-lg border bg-white font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-500">Returned</label>
                          <input
                            type="number"
                            min="0"
                            max={it.remainingQuantity}
                            value={it.returnedQuantity}
                            onChange={(e) => {
                              const copy = [...itemEdits];
                              copy[idx] = { ...copy[idx], returnedQuantity: Number(e.target.value) };
                              setItemEdits(copy);
                            }}
                            className="w-full min-h-[44px] px-2 rounded-lg border bg-white font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-500">Damaged</label>
                          <input
                            type="number"
                            min="0"
                            max={it.remainingQuantity}
                            value={it.damagedQuantity}
                            onChange={(e) => {
                              const copy = [...itemEdits];
                              copy[idx] = { ...copy[idx], damagedQuantity: Number(e.target.value) };
                              setItemEdits(copy);
                            }}
                            className="w-full min-h-[44px] px-2 rounded-lg border bg-white font-mono"
                          />
                        </div>
                      </div>
                    </div>
                  ))}

                  {outcome === "partially_delivered" && (
                    <div>
                      <label className="block font-semibold mb-1">Short Delivery Reason (Required)</label>
                      <input
                        type="text"
                        required
                        value={shortReason}
                        onChange={(e) => setShortReason(e.target.value)}
                        placeholder="Why was only part of the order delivered?"
                        className="w-full min-h-[48px] px-3 rounded-xl border border-slate-300"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block font-semibold mb-1">
                      Cash Collected (৳) — Max ৳
                      {Number(activeStop.paymentSummary?.remainingPayable || 0).toLocaleString()}
                    </label>
                    <input
                      type="number"
                      min="0"
                      max={activeStop.paymentSummary?.remainingPayable || 0}
                      step="any"
                      value={cashCollected}
                      onChange={(e) => setCashCollected(e.target.value)}
                      className="w-full min-h-[48px] px-3 rounded-xl border border-slate-300 font-mono text-sm"
                    />
                  </div>
                </div>
              )}

              {/* Proof Capture: GPS, Signature, Photo */}
              <div className="p-3 rounded-xl border space-y-3">
                <div className="font-bold text-slate-800">Proof of Delivery</div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-600 truncate">{gpsState.statusText}</span>
                  <button
                    type="button"
                    onClick={handleCaptureGpsForStop}
                    className="min-h-[44px] px-3 rounded-xl border bg-slate-50 font-semibold inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Navigation className="w-4 h-4" /> Capture GPS
                  </button>
                </div>

                <div>
                  <label className="block font-semibold mb-1">Customer Signature</label>
                  <SignaturePad
                    onConfirm={(url) => setSignatureDataUrl(url)}
                    confirmedDataUrl={signatureDataUrl}
                  />
                  <input
                    type="text"
                    value={signatureRefusedReason}
                    onChange={(e) => setSignatureRefusedReason(e.target.value)}
                    placeholder="Or signature refusal reason..."
                    className="mt-2 w-full min-h-[44px] px-3 rounded-xl border border-slate-300"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1">Delivery Photo</label>
                  <label className="min-h-[48px] w-full rounded-xl border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center gap-2 font-semibold cursor-pointer">
                    <Camera className="w-4 h-4" />
                    <span>{photoDataUrl ? "Retake Photo" : "Take / Upload Photo"}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      capture="environment"
                      onChange={handlePhotoChange}
                      className="hidden"
                    />
                  </label>
                  {photoDataUrl && (
                    <img
                      src={photoDataUrl}
                      alt="Delivery proof preview"
                      className="mt-2 w-full h-36 object-cover rounded-xl border"
                    />
                  )}
                </div>
              </div>

              <button
                type="submit"
                disabled={submittingStop}
                className="w-full min-h-[52px] rounded-xl bg-slate-900 text-white font-bold text-sm disabled:opacity-50"
              >
                {submittingStop ? "Saving..." : "Submit Delivery Outcome"}
              </button>
            </form>
          </div>
        </div>
      )}
    </DeliveryManShell>
  );
}
