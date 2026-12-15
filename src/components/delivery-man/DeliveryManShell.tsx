"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Home,
  Truck,
  RefreshCw,
  Wifi,
  WifiOff,
  LogOut,
  AlertTriangle,
} from "lucide-react";
import {
  DELIVERY_PWA_STORAGE_ERROR_EVENT,
  listPendingActions,
  getSyncMeta,
  type IndexedDbStorageError,
  type QueuedDeliveryOperation,
} from "@/lib/pwa/delivery-indexeddb";
import { synchronizePendingActions } from "@/lib/pwa/delivery-sync-engine";

interface DeliveryManShellProps {
  title: string;
  children: React.ReactNode;
  onSyncComplete?: () => void;
}

export function DeliveryManShell({ title, children, onSyncComplete }: DeliveryManShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [isOnline, setIsOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [pendingOps, setPendingOps] = useState<QueuedDeliveryOperation[]>([]);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [storageAlert, setStorageAlert] = useState<{
    userMessage: string;
    recoveryGuidance: string;
  } | null>(null);
  const [showQueueDrawer, setShowQueueDrawer] = useState(false);

  const refreshQueueState = useCallback(async () => {
    try {
      const [ops, meta] = await Promise.all([listPendingActions(), getSyncMeta()]);
      setPendingOps(ops);
      if (meta?.lastSyncAt) setLastSyncAt(meta.lastSyncAt);
    } catch {
      // ignore IndexedDB unavailability
    }
  }, []);

  const handleSync = useCallback(async () => {
    if (syncing || (typeof navigator !== "undefined" && !navigator.onLine)) return;
    setSyncing(true);
    setSyncNotice(null);
    try {
      const res = await synchronizePendingActions();
      await refreshQueueState();
      if (res.sessionExpired) {
        setSyncNotice("Session expired. Please log in again to sync.");
      } else if (res.conflicts > 0) {
        setSyncNotice(`${res.synced} synced, ${res.conflicts} conflict(s) need review.`);
      } else if (res.synced > 0) {
        setSyncNotice(`Synced ${res.synced} pending action(s).`);
      }
      onSyncComplete?.();
    } finally {
      setSyncing(false);
    }
  }, [syncing, refreshQueueState, onSyncComplete]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setIsOnline(navigator.onLine);
    refreshQueueState();

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw-delivery-man.js").catch(() => {});
    }

    const onOnline = () => {
      setIsOnline(true);
      handleSync();
    };
    const onOffline = () => setIsOnline(false);
    const onVisibility = () => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        handleSync();
      }
    };

    const onStorageError = (e: Event) => {
      const detail = (e as CustomEvent<IndexedDbStorageError>).detail;
      if (detail) {
        setStorageAlert({
          userMessage: detail.userMessage,
          recoveryGuidance: detail.recoveryGuidance,
        });
      }
    };

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener(DELIVERY_PWA_STORAGE_ERROR_EVENT, onStorageError);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener(DELIVERY_PWA_STORAGE_ERROR_EVENT, onStorageError);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [handleSync, refreshQueueState]);

  const handleLogout = async () => {
    await fetch("/api/v1/auth/logout", { method: "POST", credentials: "include" }).catch(() => {});
    router.push("/delivery-man/login");
  };

  const pendingCount = pendingOps.filter(
    (o) => o.status === "Pending" || o.status === "Failed" || o.status === "Uploading"
  ).length;
  const conflictCount = pendingOps.filter((o) => o.status === "Needs Review").length;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-24 overflow-x-hidden">
      {/* Sticky Mobile Top Bar */}
      <header className="sticky top-0 z-30 bg-slate-900 text-white px-4 py-3 shadow-sm">
        <div className="max-w-lg mx-auto flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-base font-bold truncate">{title}</h1>
            <div className="flex items-center gap-2 text-[11px] text-slate-300">
              <span
                className={`inline-flex items-center gap-1 font-medium ${
                  isOnline ? "text-emerald-400" : "text-amber-400"
                }`}
              >
                {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                {isOnline ? "Online" : "Offline Mode"}
              </span>
              {pendingCount > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-semibold">
                  {pendingCount} Pending
                </span>
              )}
              {conflictCount > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-red-500/20 text-red-300 font-semibold">
                  {conflictCount} Review
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleSync}
              disabled={!isOnline || syncing}
              className="min-h-[44px] min-w-[44px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 flex items-center justify-center gap-1.5 text-xs font-semibold"
              aria-label="Sync now"
            >
              <RefreshCw className={`w-4 h-4 ${syncing ? "animate-spin" : ""}`} />
              <span>Sync</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="min-h-[44px] min-w-[44px] rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center"
              aria-label="Logout"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {storageAlert && (
        <div className="max-w-lg mx-auto px-4 pt-3" role="alert">
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-900 text-xs space-y-1">
            <div className="flex items-start justify-between gap-2 font-semibold">
              <span className="flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                <span>{storageAlert.userMessage}</span>
              </span>
              <button
                type="button"
                onClick={() => setStorageAlert(null)}
                className="text-red-700 hover:text-red-900 font-bold px-1"
                aria-label="Dismiss storage warning"
              >
                ×
              </button>
            </div>
            <p className="text-red-800">{storageAlert.recoveryGuidance}</p>
          </div>
        </div>
      )}

      {syncNotice && (
        <div className="max-w-lg mx-auto px-4 pt-3">
          <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-800 text-xs font-medium">
            {syncNotice}
          </div>
        </div>
      )}

      <main className="max-w-lg mx-auto px-4 py-4 space-y-4">{children}</main>

      {/* Sync Queue Drawer */}
      {showQueueDrawer && (
        <div className="fixed inset-0 z-40 bg-black/50 flex items-end justify-center">
          <div className="bg-white w-full max-w-lg rounded-t-2xl p-4 max-h-[75vh] overflow-y-auto space-y-3">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h2 className="text-sm font-bold">Offline Sync Queue</h2>
                <p className="text-[11px] text-slate-500">
                  Last Sync: {lastSyncAt ? new Date(lastSyncAt).toLocaleString() : "Never"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowQueueDrawer(false)}
                className="min-h-[44px] px-3 rounded-lg border text-xs font-semibold"
              >
                Close
              </button>
            </div>

            {pendingOps.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">No offline operations queued.</p>
            ) : (
              <div className="space-y-2">
                {pendingOps.map((op) => (
                  <div key={op.clientOperationId} className="p-3 rounded-xl border text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-semibold">{op.operationType}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          op.status === "Synced"
                            ? "bg-emerald-100 text-emerald-700"
                            : op.status === "Needs Review"
                              ? "bg-red-100 text-red-700"
                              : "bg-amber-100 text-amber-700"
                        }`}
                      >
                        {op.status}
                      </span>
                    </div>
                    {op.conflictReason && (
                      <div className="text-red-600 flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>{op.conflictReason}</span>
                      </div>
                    )}
                    <div className="text-[11px] text-slate-400">
                      {new Date(op.clientCreatedAt).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bottom Navigation */}
      <nav className="fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 px-2 py-1.5">
        <div className="max-w-lg mx-auto grid grid-cols-3 gap-1">
          <Link
            href="/delivery-man/home"
            className={`min-h-[48px] rounded-xl flex flex-col items-center justify-center text-[11px] font-semibold ${
              pathname === "/delivery-man/home" ? "text-slate-900 bg-slate-100" : "text-slate-500"
            }`}
          >
            <Home className="w-5 h-5 mb-0.5" />
            Home
          </Link>
          <Link
            href="/delivery-man/trips"
            className={`min-h-[48px] rounded-xl flex flex-col items-center justify-center text-[11px] font-semibold ${
              pathname?.startsWith("/delivery-man/trips")
                ? "text-slate-900 bg-slate-100"
                : "text-slate-500"
            }`}
          >
            <Truck className="w-5 h-5 mb-0.5" />
            My Trips
          </Link>
          <button
            type="button"
            onClick={() => {
              refreshQueueState();
              setShowQueueDrawer(true);
            }}
            className="min-h-[48px] rounded-xl flex flex-col items-center justify-center text-[11px] font-semibold text-slate-500"
          >
            <RefreshCw className="w-5 h-5 mb-0.5" />
            Queue ({pendingCount + conflictCount})
          </button>
        </div>
      </nav>
    </div>
  );
}
