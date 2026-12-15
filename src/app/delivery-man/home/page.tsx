"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { Truck, CheckCircle2, Clock, AlertTriangle, Banknote, ChevronRight } from "lucide-react";
import { DeliveryManShell } from "@/components/delivery-man/DeliveryManShell";
import { getCachedTrips, getSyncMeta, listPendingActions } from "@/lib/pwa/delivery-indexeddb";
import { bootstrapOfflineSnapshot } from "@/lib/pwa/delivery-sync-engine";

export default function DeliveryManHomePage() {
  const [dashboard, setDashboard] = useState<any>(null);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const ops = await listPendingActions().catch(() => []);
      setPendingSyncCount(
        ops.filter((o) => o.status === "Pending" || o.status === "Failed").length
      );

      if (typeof navigator !== "undefined" && navigator.onLine) {
        const res = await fetch("/api/v1/delivery-man/dashboard", { credentials: "include" });
        const json = await res.json();
        if (res.ok && json.success) {
          setDashboard(json.data);
          await bootstrapOfflineSnapshot().catch(() => {});
          return;
        }
      }

      // Offline fallback from IndexedDB
      const [trips, meta] = await Promise.all([
        getCachedTrips().catch(() => []),
        getSyncMeta().catch(() => null),
      ]);
      let totalRetailers = 0;
      let pendingDeliveries = 0;
      let completedDeliveries = 0;
      let partialDeliveries = 0;
      let failedDeliveries = 0;
      let cashCollected = 0;

      for (const t of trips) {
        for (const s of t.stops || []) {
          totalRetailers += 1;
          cashCollected += Number(s.cashCollected || 0);
          if (s.status === "delivered") completedDeliveries += 1;
          else if (s.status === "partially_delivered") partialDeliveries += 1;
          else if (s.status === "failed" || s.status === "rejected") failedDeliveries += 1;
          else pendingDeliveries += 1;
        }
      }

      setDashboard({
        driverName: meta?.driverName || "Delivery Driver",
        todayDate: new Date().toISOString().slice(0, 10),
        assignedTripsCount: trips.length,
        activeTripsCount: trips.filter((t) =>
          ["READY_FOR_DISPATCH", "LOADED", "IN_TRANSIT", "PARTIALLY_DELIVERED"].includes(t.status)
        ).length,
        totalRetailers,
        pendingDeliveries,
        completedDeliveries,
        partialDeliveries,
        failedDeliveries,
        cashCollected,
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  return (
    <DeliveryManShell title="Driver Home" onSyncComplete={loadDashboard}>
      {loading ? (
        <div className="space-y-3">
          <div className="h-24 rounded-2xl bg-slate-200 animate-pulse" />
          <div className="grid grid-cols-2 gap-3">
            <div className="h-24 rounded-2xl bg-slate-200 animate-pulse" />
            <div className="h-24 rounded-2xl bg-slate-200 animate-pulse" />
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-slate-900 text-white space-y-1">
            <div className="text-xs text-slate-300">{dashboard?.todayDate}</div>
            <div className="text-lg font-bold">{dashboard?.driverName || "Driver"}</div>
            <div className="text-xs text-slate-300">
              Active Trips: <strong className="text-white">{dashboard?.activeTripsCount ?? 0}</strong> • Pending Sync:{" "}
              <strong className="text-amber-300">{pendingSyncCount}</strong>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="p-4 rounded-2xl bg-white border border-slate-200">
              <div className="text-xs text-slate-500 flex items-center gap-1">
                <Truck className="w-3.5 h-3.5" /> Assigned Trips
              </div>
              <div className="text-2xl font-bold mt-1">{dashboard?.assignedTripsCount ?? 0}</div>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200">
              <div className="text-xs text-slate-500 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-amber-600" /> Pending Stops
              </div>
              <div className="text-2xl font-bold text-amber-600 mt-1">
                {dashboard?.pendingDeliveries ?? 0}
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200">
              <div className="text-xs text-slate-500 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Completed
              </div>
              <div className="text-2xl font-bold text-emerald-600 mt-1">
                {(dashboard?.completedDeliveries ?? 0) + (dashboard?.partialDeliveries ?? 0)}
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200">
              <div className="text-xs text-slate-500 flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5 text-red-600" /> Failed
              </div>
              <div className="text-2xl font-bold text-red-600 mt-1">
                {dashboard?.failedDeliveries ?? 0}
              </div>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between">
            <div>
              <div className="text-xs font-medium text-emerald-800 flex items-center gap-1">
                <Banknote className="w-4 h-4" /> Cash Collected
              </div>
              <div className="text-xl font-bold font-mono text-emerald-900 mt-0.5">
                ৳{Number(dashboard?.cashCollected || 0).toLocaleString()}
              </div>
            </div>
            <span className="text-[11px] text-emerald-700 font-medium">
              {dashboard?.totalRetailers ?? 0} Retailers
            </span>
          </div>

          <Link
            href="/delivery-man/trips"
            className="min-h-[52px] w-full rounded-2xl bg-slate-900 text-white px-4 font-bold text-sm flex items-center justify-between"
          >
            <span>View Assigned Delivery Trips</span>
            <ChevronRight className="w-5 h-5" />
          </Link>
        </div>
      )}
    </DeliveryManShell>
  );
}
