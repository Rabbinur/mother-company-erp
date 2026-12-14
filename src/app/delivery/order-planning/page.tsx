"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  MapPin,
  Search,
  Filter,
  Truck,
  CheckSquare,
  Square,
  AlertTriangle,
  ArrowLeft,
  Edit3,
  X,
  RefreshCw,
} from "lucide-react";
import { format } from "date-fns";

interface PoolOrder {
  _id: string;
  orderNumber: string;
  orderDate: string;
  source: string;
  orderStatus: string;
  paymentStatus: string;
  grandTotal: number;
  itemsCount: number;
  totalQuantity: number;
  stockAvailable: boolean;
  isEligible: boolean;
  planningStatus: string;
  deliveryArea: string | null;
  dealership: { _id: string; name: string; code?: string };
  customer: {
    _id: string;
    name: string;
    shopName?: string;
    phone?: string;
    address?: string;
    area?: string;
  } | null;
}

interface AreaSummary {
  area: string;
  areaKey: string;
  orderCount: number;
  totalValue: number;
  totalQuantity: number;
}

export default function OrderPlanningPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<PoolOrder[]>([]);
  const [areas, setAreas] = useState<AreaSummary[]>([]);
  const [dealerships, setDealerships] = useState<Array<{ _id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [dealershipId, setDealershipId] = useState("");
  const [deliveryArea, setDeliveryArea] = useState("");
  const [source, setSource] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("");
  const [stockAvailable, setStockAvailable] = useState("all");
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [showMobileFilters, setShowMobileFilters] = useState(false);

  // Cross-page selection map
  const [selectedMap, setSelectedMap] = useState<Record<string, PoolOrder>>({});

  // Assign area modal
  const [areaModalOrder, setAreaModalOrder] = useState<PoolOrder | null>(null);
  const [areaInput, setAreaInput] = useState("");
  const [updateCustomerArea, setUpdateCustomerArea] = useState(true);
  const [savingArea, setSavingArea] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const sp = new URLSearchParams();
      sp.set("page", String(page));
      sp.set("limit", "20");
      sp.set("planningStatus", "eligible");
      if (dealershipId) sp.set("dealershipId", dealershipId);
      if (deliveryArea) sp.set("deliveryArea", deliveryArea);
      if (source) sp.set("source", source);
      if (paymentStatus) sp.set("paymentStatus", paymentStatus);
      if (stockAvailable !== "all") sp.set("stockAvailable", stockAvailable);
      if (search.trim()) sp.set("search", search.trim());
      if (dateFrom) sp.set("dateFrom", dateFrom);
      if (dateTo) sp.set("dateTo", dateTo);

      const areaSp = new URLSearchParams();
      if (dealershipId) areaSp.set("dealershipId", dealershipId);

      const [poolRes, areaRes] = await Promise.all([
        fetch(`/api/v1/delivery/order-planning?${sp.toString()}`, { credentials: "include" }),
        fetch(`/api/v1/delivery/order-planning/areas?${areaSp.toString()}`, { credentials: "include" }),
      ]);
      const poolJson = await poolRes.json();
      const areaJson = await areaRes.json();
      if (!poolRes.ok || !poolJson.success) {
        throw new Error(poolJson.message || "Failed to fetch order pool");
      }
      setOrders(poolJson.data?.orders || []);
      setTotalPages(poolJson.data?.pagination?.pages || 1);
      if (areaJson.success && Array.isArray(areaJson.data)) {
        setAreas(areaJson.data);
      }
    } catch (err: any) {
      setError(err.message || "Failed to load order planning");
    } finally {
      setLoading(false);
    }
  }, [page, dealershipId, deliveryArea, source, paymentStatus, stockAvailable, search, dateFrom, dateTo]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    fetch("/api/v1/dealerships", { credentials: "include" })
      .then((r) => r.json())
      .then((j) => {
        if (j.success && Array.isArray(j.data)) {
          setDealerships(j.data);
        } else if (j.success && Array.isArray(j.data?.dealerships)) {
          setDealerships(j.data.dealerships);
        }
      })
      .catch(() => {});
  }, []);

  const selectedOrders = useMemo(() => Object.values(selectedMap), [selectedMap]);
  const selectedTotals = useMemo(() => {
    const customers = new Set<string>();
    let qty = 0;
    let value = 0;
    for (const o of selectedOrders) {
      if (o.customer?._id) customers.add(o.customer._id);
      qty += o.totalQuantity || 0;
      value += o.grandTotal || 0;
    }
    return { count: selectedOrders.length, qty, value, customerCount: customers.size };
  }, [selectedOrders]);

  const toggleOrder = (ord: PoolOrder) => {
    if (!ord.isEligible) return;
    setSelectedMap((prev) => {
      const next = { ...prev };
      if (next[ord._id]) delete next[ord._id];
      else next[ord._id] = ord;
      return next;
    });
  };

  const selectAllOnPage = () => {
    setSelectedMap((prev) => {
      const next = { ...prev };
      for (const o of orders) {
        if (o.isEligible) next[o._id] = o;
      }
      return next;
    });
  };

  const handleProceedToCreateTrip = () => {
    if (selectedOrders.length === 0) return;
    const dlrSet = new Set(selectedOrders.map((o) => o.dealership?._id).filter(Boolean));
    const areaSet = new Set(selectedOrders.map((o) => (o.deliveryArea || "").toLowerCase()));
    if (dlrSet.size > 1) {
      setError("Selected orders belong to multiple dealerships. Please select orders from one dealership.");
      return;
    }
    if (areaSet.has("") || areaSet.size > 1) {
      setError("All selected orders must have the same assigned delivery area.");
      return;
    }
    const payload = {
      dealershipId: selectedOrders[0].dealership._id,
      deliveryArea: selectedOrders[0].deliveryArea,
      orderIds: selectedOrders.map((o) => o._id),
      orders: selectedOrders,
    };
    sessionStorage.setItem("area_planning_trip_draft", JSON.stringify(payload));
    router.push("/delivery/order-planning/create-trip");
  };

  const handleAssignArea = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!areaModalOrder || !areaInput.trim()) return;
    setSavingArea(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/delivery/order-planning/assign-area", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          orderId: areaModalOrder._id,
          deliveryArea: areaInput.trim(),
          updateCustomerArea,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to assign delivery area");
      }
      setAreaModalOrder(null);
      setAreaInput("");
      await loadData();
    } catch (err: any) {
      setError(err.message || "Area assignment failed");
    } finally {
      setSavingArea(false);
    }
  };

  return (
    <div className="container mx-auto px-4 py-6 max-w-7xl space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b pb-4">
        <div className="flex items-center gap-3">
          <Link
            href="/delivery"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md hover:bg-muted text-muted-foreground"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-xl font-bold text-foreground">Area-wise Order Planning</h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              Group confirmed FSMS &amp; ERP orders by delivery area and assign bulk delivery trips.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowMobileFilters((v) => !v)}
            className="md:hidden min-h-[44px] px-3 text-xs font-medium rounded-md border bg-background flex items-center gap-1.5"
          >
            <Filter className="w-4 h-4" /> Filters
          </button>
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="min-h-[44px] px-3 text-xs font-medium rounded-md border bg-background hover:bg-muted flex items-center gap-1.5"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} /> Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 text-xs text-red-600 bg-red-500/10 border border-red-200 rounded-md">
          {error}
        </div>
      )}

      {/* Area Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <button
          type="button"
          onClick={() => {
            setDeliveryArea("");
            setPage(1);
          }}
          className={`p-3 rounded-xl border text-left transition-colors min-h-[72px] ${
            deliveryArea === "" ? "border-primary bg-primary/5" : "bg-card hover:bg-muted/40"
          }`}
        >
          <div className="text-xs text-muted-foreground">All Areas</div>
          <div className="text-lg font-bold text-foreground mt-0.5">
            {areas.reduce((s, a) => s + a.orderCount, 0)} orders
          </div>
        </button>

        {areas.map((a) => (
          <button
            key={a.areaKey}
            type="button"
            onClick={() => {
              setDeliveryArea(a.areaKey);
              setPage(1);
            }}
            className={`p-3 rounded-xl border text-left transition-colors min-h-[72px] ${
              deliveryArea === a.areaKey ? "border-primary bg-primary/5" : "bg-card hover:bg-muted/40"
            }`}
          >
            <div className="text-xs text-muted-foreground flex items-center gap-1 truncate">
              <MapPin className="w-3 h-3 shrink-0" /> {a.area}
            </div>
            <div className="text-base font-bold text-foreground mt-0.5">{a.orderCount} eligible</div>
            <div className="text-[11px] font-mono text-muted-foreground">
              ৳{a.totalValue.toLocaleString()}
            </div>
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className={`${showMobileFilters ? "grid" : "hidden md:grid"} grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 p-4 rounded-xl border bg-card`}>
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-3.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search order #, customer, area..."
            className="w-full min-h-[44px] pl-9 pr-3 text-xs rounded-md border border-input bg-background"
          />
        </div>

        <select
          value={dealershipId}
          onChange={(e) => {
            setDealershipId(e.target.value);
            setPage(1);
          }}
          className="min-h-[44px] px-2.5 text-xs rounded-md border border-input bg-background"
        >
          <option value="">All Dealerships</option>
          {dealerships.map((d) => (
            <option key={d._id} value={d._id}>
              {d.name}
            </option>
          ))}
        </select>

        <select
          value={source}
          onChange={(e) => {
            setSource(e.target.value);
            setPage(1);
          }}
          className="min-h-[44px] px-2.5 text-xs rounded-md border border-input bg-background"
        >
          <option value="">All Sources</option>
          <option value="field_sales">FSMS</option>
          <option value="admin_dashboard">ERP Admin</option>
          <option value="internal_staff">Internal Staff</option>
        </select>

        <select
          value={paymentStatus}
          onChange={(e) => {
            setPaymentStatus(e.target.value);
            setPage(1);
          }}
          className="min-h-[44px] px-2.5 text-xs rounded-md border border-input bg-background"
        >
          <option value="">All Payment Status</option>
          <option value="unpaid">Unpaid</option>
          <option value="partially_paid">Partially Paid</option>
          <option value="paid">Paid</option>
        </select>

        <select
          value={stockAvailable}
          onChange={(e) => {
            setStockAvailable(e.target.value);
            setPage(1);
          }}
          className="min-h-[44px] px-2.5 text-xs rounded-md border border-input bg-background"
        >
          <option value="all">All Stock Status</option>
          <option value="in_stock">In Stock</option>
          <option value="insufficient">Insufficient Stock</option>
        </select>

        <input
          type="date"
          value={dateFrom}
          onChange={(e) => {
            setDateFrom(e.target.value);
            setPage(1);
          }}
          className="min-h-[44px] px-2.5 text-xs rounded-md border border-input bg-background"
        />
        <input
          type="date"
          value={dateTo}
          onChange={(e) => {
            setDateTo(e.target.value);
            setPage(1);
          }}
          className="min-h-[44px] px-2.5 text-xs rounded-md border border-input bg-background"
        />
      </div>

      {/* Bulk Action Bar */}
      <div className="p-3.5 rounded-xl border bg-muted/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <button
            type="button"
            onClick={selectAllOnPage}
            className="min-h-[44px] px-3 rounded-md border bg-background hover:bg-muted font-medium"
          >
            Select All on Page
          </button>
          <button
            type="button"
            onClick={() => setSelectedMap({})}
            className="min-h-[44px] px-3 rounded-md border bg-background hover:bg-muted font-medium"
          >
            Clear ({selectedTotals.count})
          </button>
          <span className="text-muted-foreground">
            Selected: <strong className="text-foreground">{selectedTotals.count}</strong> orders •{" "}
            <strong className="text-foreground">{selectedTotals.customerCount}</strong> customers •{" "}
            <strong className="text-foreground">{selectedTotals.qty}</strong> units •{" "}
            <strong className="font-mono text-foreground">৳{selectedTotals.value.toLocaleString()}</strong>
          </span>
        </div>

        <button
          type="button"
          disabled={selectedTotals.count === 0}
          onClick={handleProceedToCreateTrip}
          className="min-h-[44px] px-4 rounded-md bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-1.5"
        >
          <Truck className="w-4 h-4" /> Create Bulk Trip ({selectedTotals.count})
        </button>
      </div>

      {/* Order Pool: Desktop Table */}
      <div className="hidden md:block border rounded-xl bg-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/40 border-b text-muted-foreground">
              <tr>
                <th className="p-3 w-10">Pick</th>
                <th className="p-3">Order</th>
                <th className="p-3">Customer</th>
                <th className="p-3">Delivery Area</th>
                <th className="p-3">Dealership</th>
                <th className="p-3">Items / Qty</th>
                <th className="p-3">Value</th>
                <th className="p-3">Stock</th>
                <th className="p-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {loading ? (
                <tr>
                  <td colSpan={9} className="p-8 text-center text-muted-foreground">
                    Loading eligible orders...
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={9} className="p-8 text-center text-muted-foreground">
                    No eligible orders match the current filters.
                  </td>
                </tr>
              ) : (
                orders.map((ord) => {
                  const checked = Boolean(selectedMap[ord._id]);
                  return (
                    <tr key={ord._id} className="hover:bg-muted/20">
                      <td className="p-3">
                        <button
                          type="button"
                          onClick={() => toggleOrder(ord)}
                          className="p-1.5 rounded hover:bg-muted"
                          aria-label={`Select ${ord.orderNumber}`}
                        >
                          {checked ? (
                            <CheckSquare className="w-4 h-4 text-primary" />
                          ) : (
                            <Square className="w-4 h-4 text-muted-foreground" />
                          )}
                        </button>
                      </td>
                      <td className="p-3">
                        <div className="font-mono font-semibold text-foreground">{ord.orderNumber}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {ord.orderDate ? format(new Date(ord.orderDate), "PP") : ""} • {ord.source}
                        </div>
                      </td>
                      <td className="p-3">
                        <div className="font-medium text-foreground">
                          {ord.customer?.shopName || ord.customer?.name || "N/A"}
                        </div>
                        <div className="text-[11px] text-muted-foreground truncate max-w-[200px]">
                          {ord.customer?.address || "No address"}
                        </div>
                      </td>
                      <td className="p-3">
                        {ord.deliveryArea ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary font-medium">
                            <MapPin className="w-3 h-3" /> {ord.deliveryArea}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setAreaModalOrder(ord);
                              setAreaInput("");
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100"
                          >
                            <Edit3 className="w-3 h-3" /> Assign Area
                          </button>
                        )}
                      </td>
                      <td className="p-3">{ord.dealership?.name}</td>
                      <td className="p-3">
                        {ord.itemsCount} items / <strong>{ord.totalQuantity}</strong>
                      </td>
                      <td className="p-3 font-mono font-semibold">৳{ord.grandTotal.toLocaleString()}</td>
                      <td className="p-3">
                        {ord.stockAvailable ? (
                          <span className="text-emerald-600 font-medium">Ready</span>
                        ) : (
                          <span className="text-red-600 font-medium flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" /> Low
                          </span>
                        )}
                      </td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                          {ord.planningStatus}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Order Pool: Mobile Cards (360px+) */}
      <div className="md:hidden space-y-3">
        {orders.map((ord) => {
          const checked = Boolean(selectedMap[ord._id]);
          return (
            <div key={ord._id} className="p-4 rounded-xl border bg-card space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => toggleOrder(ord)}
                  className="min-h-[44px] flex items-center gap-2 font-mono font-bold text-foreground"
                >
                  {checked ? (
                    <CheckSquare className="w-5 h-5 text-primary" />
                  ) : (
                    <Square className="w-5 h-5 text-muted-foreground" />
                  )}
                  {ord.orderNumber}
                </button>
                <span className="font-mono font-semibold">৳{ord.grandTotal.toLocaleString()}</span>
              </div>
              <div className="text-foreground font-medium">
                {ord.customer?.shopName || ord.customer?.name}
              </div>
              <div className="text-muted-foreground">
                {ord.dealership?.name} • {ord.totalQuantity} units • {ord.paymentStatus}
              </div>
              <div className="flex items-center justify-between pt-1">
                {ord.deliveryArea ? (
                  <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-primary/10 text-primary">
                    <MapPin className="w-3 h-3" /> {ord.deliveryArea}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setAreaModalOrder(ord);
                      setAreaInput("");
                    }}
                    className="min-h-[44px] px-3 rounded border border-amber-300 bg-amber-50 text-amber-700"
                  >
                    Assign Area
                  </button>
                )}
                <span className="text-muted-foreground">{ord.planningStatus}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">
          Page {page} of {totalPages}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="min-h-[44px] px-3 rounded-md border bg-background disabled:opacity-50"
          >
            Previous
          </button>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="min-h-[44px] px-3 rounded-md border bg-background disabled:opacity-50"
          >
            Next
          </button>
        </div>
      </div>

      {/* Assign Delivery Area Modal */}
      {areaModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-background border rounded-xl shadow-xl w-full max-w-md">
            <div className="p-4 border-b flex items-center justify-between">
              <h2 className="text-sm font-semibold">Assign Delivery Area — {areaModalOrder.orderNumber}</h2>
              <button
                type="button"
                onClick={() => setAreaModalOrder(null)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded hover:bg-muted"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAssignArea} className="p-4 space-y-4 text-xs">
              <div>
                <label className="block font-medium text-muted-foreground mb-1">Delivery Area</label>
                <input
                  type="text"
                  required
                  value={areaInput}
                  onChange={(e) => setAreaInput(e.target.value)}
                  placeholder="e.g. Phulpur"
                  className="w-full min-h-[44px] px-3 rounded-md border border-input bg-background"
                />
              </div>
              <label className="flex items-center gap-2 text-muted-foreground">
                <input
                  type="checkbox"
                  checked={updateCustomerArea}
                  onChange={(e) => setUpdateCustomerArea(e.target.checked)}
                />
                Also save area on customer profile if currently empty
              </label>
              <div className="flex justify-end gap-2 pt-2 border-t">
                <button
                  type="button"
                  onClick={() => setAreaModalOrder(null)}
                  className="min-h-[44px] px-4 rounded-md border"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingArea}
                  className="min-h-[44px] px-4 rounded-md bg-primary text-primary-foreground font-medium"
                >
                  {savingArea ? "Saving..." : "Save Area"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
