"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { ArrowLeft, AlertTriangle, CheckCircle2, Clock, History, Save } from "lucide-react";
import { format } from "date-fns";

interface OrderItemRow {
  productId: string;
  variantId: string;
  name: string;
  sku: string;
  quantity: number;
  customerPriceSnapshot: number;
  costPrice?: number;
}

interface CostHistoryRow {
  orderItemId: string;
  sku: string;
  previousCostPrice?: number;
  newCostPrice: number;
  updatedBy: string;
  updatedAt: string;
  reason: string;
}

interface HistoricalOrder {
  _id: string;
  orderNumber: string;
  orderStatus: string;
  orderDate: string;
  dealershipId?: { _id: string; name: string; code?: string };
  customerId?: { _id: string; shopName?: string; name?: string };
  items: OrderItemRow[];
  costPriceHistory?: CostHistoryRow[];
  hasPostedJournals?: boolean;
  postedJournalNumber?: string;
}

export default function HistoricalCostPricePage() {
  const [orders, setOrders] = useState<HistoricalOrder[]>([]);
  const [includeUpdated, setIncludeUpdated] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Per-item input state keyed by `${orderId}:${variantId}`
  const [costInputs, setCostInputs] = useState<Record<string, string>>({});
  const [reasonInputs, setReasonInputs] = useState<Record<string, string>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/v1/orders/missing-cost-price?includeUpdated=${includeUpdated}&limit=50`,
        { credentials: "include" }
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to load orders");
      }
      setOrders(json.data?.orders || []);
    } catch (err: any) {
      setError(err.message || "Error loading historical orders");
    } finally {
      setLoading(false);
    }
  }, [includeUpdated]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const handleSaveCost = async (orderId: string, item: OrderItemRow) => {
    const key = `${orderId}:${item.variantId}`;
    const rawCost = costInputs[key];
    const reason = (reasonInputs[key] || "").trim();
    const numericCost = Number(rawCost);

    if (!rawCost || !Number.isFinite(numericCost) || numericCost <= 0) {
      setError(`Enter a valid positive purchase cost for ${item.sku}`);
      return;
    }
    if (!reason) {
      setError(`Enter an audit reason for ${item.sku}`);
      return;
    }

    setSavingKey(key);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(`/api/v1/orders/${orderId}/cost-price`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          orderItemId: item.variantId,
          newCostPrice: numericCost,
          reason,
          idempotencyKey: `hist_cost_${orderId}_${item.variantId}_${numericCost}`,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to update cost price");
      }
      setSuccessMsg(`Cost Price Updated for ${item.sku} (৳${numericCost.toFixed(2)})`);
      await loadOrders();
    } catch (err: any) {
      setError(err.message || "Failed to save purchase cost");
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <div className="container mx-auto px-4 py-6 max-w-6xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b pb-4">
        <div className="flex items-center gap-3">
          <Link href="/orders" className="p-2 rounded-md hover:bg-muted text-muted-foreground">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-xl font-bold text-foreground">Historical Order Cost Price Management</h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              Supply verified manual purchase costs for historical orders missing cost snapshots. Never estimated.
            </p>
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
          <input
            type="checkbox"
            checked={includeUpdated}
            onChange={(e) => setIncludeUpdated(e.target.checked)}
            className="rounded border-input"
          />
          Show updated orders &amp; correction history
        </label>
      </div>

      {error && (
        <div className="p-3 text-xs text-red-600 bg-red-500/10 border border-red-200 rounded-md">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="p-3 text-xs text-emerald-700 bg-emerald-500/10 border border-emerald-200 rounded-md">
          {successMsg}
        </div>
      )}

      {loading ? (
        <div className="p-12 text-center text-sm text-muted-foreground">Loading historical orders...</div>
      ) : orders.length === 0 ? (
        <div className="p-12 text-center border rounded-xl bg-card text-muted-foreground text-sm">
          All orders have valid purchase cost snapshots.
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((ord) => {
            const hasMissing = ord.items.some((i) => !i.costPrice || i.costPrice <= 0);
            return (
              <div key={ord._id} className="border rounded-xl bg-card overflow-hidden">
                <div className="p-4 border-b bg-muted/20 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-sm text-foreground">{ord.orderNumber}</span>
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                        {ord.orderStatus}
                      </span>
                      {hasMissing ? (
                        <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-700 border border-amber-200">
                          <AlertTriangle className="w-3 h-3" /> Missing Purchase Cost
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 border border-emerald-200">
                          <CheckCircle2 className="w-3 h-3" /> Cost Price Updated
                        </span>
                      )}
                      {!ord.hasPostedJournals && (
                        <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-700 border border-blue-200">
                          <Clock className="w-3 h-3" /> Pending COGS
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      Dealership: {ord.dealershipId?.name || "N/A"} • Customer:{" "}
                      {ord.customerId?.shopName || ord.customerId?.name || "N/A"} • Date:{" "}
                      {ord.orderDate ? format(new Date(ord.orderDate), "PP") : "N/A"}
                    </p>
                  </div>
                  {ord.hasPostedJournals && (
                    <span className="text-[11px] font-mono text-muted-foreground">
                      Posted Journal: {ord.postedJournalNumber} (Locked)
                    </span>
                  )}
                </div>

                <div className="divide-y">
                  {ord.items.map((item) => {
                    const key = `${ord._id}:${item.variantId}`;
                    const isMissing = !item.costPrice || item.costPrice <= 0;
                    return (
                      <div
                        key={key}
                        className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="font-semibold text-foreground">
                            {item.name} <span className="font-mono text-muted-foreground">({item.sku})</span>
                          </div>
                          <div className="text-muted-foreground">
                            Qty: {item.quantity} • Selling Price: ৳{Number(item.customerPriceSnapshot || 0).toFixed(2)}
                          </div>
                        </div>

                        {isMissing && !ord.hasPostedJournals ? (
                          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                            <input
                              type="number"
                              min="0.01"
                              step="0.01"
                              placeholder="Manual Cost (৳)"
                              value={costInputs[key] || ""}
                              onChange={(e) =>
                                setCostInputs((prev) => ({ ...prev, [key]: e.target.value }))
                              }
                              className="w-full sm:w-36 rounded-md border border-input bg-background px-2.5 py-1.5 text-xs font-mono"
                            />
                            <input
                              type="text"
                              placeholder="Audit reason (required)"
                              value={reasonInputs[key] || ""}
                              onChange={(e) =>
                                setReasonInputs((prev) => ({ ...prev, [key]: e.target.value }))
                              }
                              className="w-full sm:w-56 rounded-md border border-input bg-background px-2.5 py-1.5 text-xs"
                            />
                            <button
                              type="button"
                              disabled={savingKey === key}
                              onClick={() => handleSaveCost(ord._id, item)}
                              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 disabled:opacity-50"
                            >
                              <Save className="w-3.5 h-3.5" />
                              {savingKey === key ? "Saving..." : "Save Cost"}
                            </button>
                          </div>
                        ) : (
                          <div className="text-right font-mono font-semibold text-emerald-700">
                            {item.costPrice ? `Saved Cost: ৳${Number(item.costPrice).toFixed(2)}` : "Journal Locked"}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {ord.costPriceHistory && ord.costPriceHistory.length > 0 && (
                  <div className="p-3 bg-muted/10 border-t text-[11px] space-y-1">
                    <div className="font-semibold text-muted-foreground flex items-center gap-1">
                      <History className="w-3.5 h-3.5" /> Correction History
                    </div>
                    {ord.costPriceHistory.map((h, i) => (
                      <div key={i} className="text-muted-foreground flex flex-wrap gap-3">
                        <span className="font-mono text-foreground">{h.sku}</span>
                        <span>
                          {h.previousCostPrice ?? "Missing"} → ৳{Number(h.newCostPrice).toFixed(2)}
                        </span>
                        <span>Reason: {h.reason}</span>
                        <span>{h.updatedAt ? format(new Date(h.updatedAt), "PPp") : ""}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
