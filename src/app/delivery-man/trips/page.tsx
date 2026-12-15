"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { MapPin, Truck, ChevronRight, Calendar } from "lucide-react";
import { DeliveryManShell } from "@/components/delivery-man/DeliveryManShell";
import { getCachedTrips } from "@/lib/pwa/delivery-indexeddb";

export default function DeliveryManTripsPage() {
  const [trips, setTrips] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const loadTrips = useCallback(async () => {
    setLoading(true);
    try {
      if (typeof navigator !== "undefined" && navigator.onLine) {
        const res = await fetch("/api/v1/delivery-man/trips", { credentials: "include" });
        const json = await res.json();
        if (res.ok && json.success && Array.isArray(json.data)) {
          setTrips(json.data);
          return;
        }
      }
      const cached = await getCachedTrips().catch(() => []);
      setTrips(cached);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTrips();
  }, [loadTrips]);

  return (
    <DeliveryManShell title="My Delivery Trips" onSyncComplete={loadTrips}>
      {loading ? (
        <div className="space-y-3">
          <div className="h-32 rounded-2xl bg-slate-200 animate-pulse" />
          <div className="h-32 rounded-2xl bg-slate-200 animate-pulse" />
        </div>
      ) : trips.length === 0 ? (
        <div className="p-8 rounded-2xl bg-white border border-slate-200 text-center space-y-2">
          <Truck className="w-10 h-10 mx-auto text-slate-300" />
          <div className="text-sm font-bold text-slate-800">No Assigned Trips</div>
          <p className="text-xs text-slate-500">
            Assigned delivery trips from your manager will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {trips.map((t) => (
            <Link
              key={t._id}
              href={`/delivery-man/trips/${t._id}`}
              className="block p-4 rounded-2xl bg-white border border-slate-200 hover:border-slate-400 transition-colors space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-bold text-sm text-slate-900">
                  {t.dispatchNumber}
                </span>
                <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-800">
                  {String(t.status || "").replace(/_/g, " ")}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1 font-medium text-slate-900">
                  <MapPin className="w-3.5 h-3.5 text-blue-600" /> {t.deliveryArea || "General"}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Truck className="w-3.5 h-3.5" /> {t.vehicleNumber || "No Vehicle"}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" />{" "}
                  {t.plannedDeliveryDate
                    ? new Date(t.plannedDeliveryDate).toLocaleDateString()
                    : "Today"}
                </span>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                <div className="text-slate-600">
                  Stops: <strong className="text-slate-900">{t.completedStops ?? 0}</strong> /{" "}
                  <strong className="text-slate-900">{t.totalStops ?? t.stops?.length ?? 0}</strong>{" "}
                  ({t.pendingStops ?? 0} pending)
                </div>
                <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                  Open <ChevronRight className="w-4 h-4" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </DeliveryManShell>
  );
}
