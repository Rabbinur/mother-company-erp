"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import {
  Package,
  Users,
  Award,
  Truck,
  LineChart,
  AlertCircle,
} from "lucide-react";
import {
  AnalyticsTab,
  AnalyticsFilterState,
  DealershipOption,
  PrincipalCompanyOption,
} from "@/components/analytics/types";
import {
  AnalyticsHeader,
  ProductIntelligenceTab,
  CustomerIntelligenceTab,
  SalesmanPerformanceTab,
  SupplierIntelligenceTab,
  DemandForecastTab,
} from "@/components/analytics";
import type { OperationalAnalyticsPayload } from "@/services/analytics/types";
import { useGetDealershipsQuery } from "@/redux/services/customerApi";
import { useGetOperationalAnalyticsQuery } from "@/redux/services/operationsApi";

export default function OperationalAnalyticsPage() {
  const [activeTab, setActiveTab] = useState<AnalyticsTab>("products");
  const [filters, setFilters] = useState<AnalyticsFilterState>({
    preset: "last_30_days",
  });

  const { data: dRes } = useGetDealershipsQuery();
  const dealerships = useMemo(
    () => (dRes?.success && Array.isArray(dRes.data) ? (dRes.data as DealershipOption[]) : []),
    [dRes]
  );
  const principalCompanies: PrincipalCompanyOption[] = [];

  const queryParams = useMemo(
    () => ({
      period: filters.preset || undefined,
      startDate: filters.startDate || undefined,
      endDate: filters.endDate || undefined,
      dealershipId: filters.dealershipId || undefined,
      principalCompanyId: filters.principalCompanyId || undefined,
    }),
    [filters]
  );

  const {
    data: aRes,
    isLoading,
    isFetching,
    isError,
    error: rtkError,
    refetch: fetchAnalyticsData,
  } = useGetOperationalAnalyticsQuery(queryParams);

  const data = (aRes?.success ? (aRes.data as OperationalAnalyticsPayload) : null);
  const loading = isLoading || isFetching;
  const error = isError
    ? (rtkError as { data?: { message?: string } })?.data?.message ||
      "Failed to load operational analytics"
    : aRes && !aRes.success
    ? aRes.message || "Failed to load operational analytics"
    : null;

  const canViewCosts = true; // Secured server-side by API route

  return (
    <div className="space-y-6 pb-12">
      <AnalyticsHeader
        filters={filters}
        onFilterChange={setFilters}
        dealerships={dealerships}
        principalCompanies={principalCompanies}
        onRefresh={fetchAnalyticsData}
        loading={loading}
        dateRange={data?.filterScope}
      />

      {/* Domain Navigation Tabs */}
      <div className="border-b border-slate-200">
        <nav className="flex flex-wrap space-x-2 sm:space-x-4">
          <button
            onClick={() => setActiveTab("products")}
            className={`inline-flex items-center gap-2 border-b-2 py-3 px-3 text-xs font-semibold transition-colors ${
              activeTab === "products"
                ? "border-primary text-primary"
                : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700"
            }`}
          >
            <Package className="h-4 w-4" />
            <span>Product Intelligence</span>
          </button>

          <button
            onClick={() => setActiveTab("customers")}
            className={`inline-flex items-center gap-2 border-b-2 py-3 px-3 text-xs font-semibold transition-colors ${
              activeTab === "customers"
                ? "border-primary text-primary"
                : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700"
            }`}
          >
            <Users className="h-4 w-4" />
            <span>Customer Intelligence</span>
          </button>

          <button
            onClick={() => setActiveTab("salesmen")}
            className={`inline-flex items-center gap-2 border-b-2 py-3 px-3 text-xs font-semibold transition-colors ${
              activeTab === "salesmen"
                ? "border-primary text-primary"
                : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700"
            }`}
          >
            <Award className="h-4 w-4" />
            <span>Salesman Performance</span>
          </button>

          <button
            onClick={() => setActiveTab("suppliers")}
            className={`inline-flex items-center gap-2 border-b-2 py-3 px-3 text-xs font-semibold transition-colors ${
              activeTab === "suppliers"
                ? "border-primary text-primary"
                : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700"
            }`}
          >
            <Truck className="h-4 w-4" />
            <span>Supplier Intelligence</span>
          </button>

          <button
            onClick={() => setActiveTab("demand")}
            className={`inline-flex items-center gap-2 border-b-2 py-3 px-3 text-xs font-semibold transition-colors ${
              activeTab === "demand"
                ? "border-primary text-primary"
                : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700"
            }`}
          >
            <LineChart className="h-4 w-4" />
            <span>Demand & Reorder Radar</span>
          </button>

          <Link
            href="/analytics/operations"
            className="inline-flex items-center gap-2 border-b-2 border-transparent py-3 px-3 text-xs font-semibold text-emerald-600 hover:border-emerald-300 hover:text-emerald-700 transition-colors ml-auto"
          >
            <Truck className="h-4 w-4" />
            <span>Operations & Logistics ➔</span>
          </Link>
        </nav>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 shadow-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            onClick={fetchAnalyticsData}
            className="rounded-md bg-white px-2.5 py-1 font-semibold text-rose-700 border border-rose-200 hover:bg-rose-100 transition-colors"
          >
            Retry
          </button>
        </div>
      )}

      {loading && !data && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 animate-pulse">
          {[...Array(8)].map((_, i) => (
            <div key={i} className="h-28 rounded-xl bg-slate-100 border border-slate-200" />
          ))}
        </div>
      )}

      {data && (
        <div className="space-y-6">
          {activeTab === "products" && (
            <ProductIntelligenceTab
              products={data.productIntelligence.products}
              fastMoving={data.productIntelligence.fastMoving}
              slowMoving={data.productIntelligence.slowMoving}
              topReturnRates={data.productIntelligence.topReturnRates}
              canViewCosts={canViewCosts}
            />
          )}

          {activeTab === "customers" && (
            <CustomerIntelligenceTab
              customers={data.customerIntelligence.customers}
              segmentCounts={data.customerIntelligence.segmentCounts}
              inactiveCustomers={data.customerIntelligence.inactiveCustomers}
              highCreditRisk={data.customerIntelligence.highCreditRisk}
            />
          )}

          {activeTab === "salesmen" && (
            <SalesmanPerformanceTab
              salesmen={data.salesmanPerformance.salesmen}
              topPerformers={data.salesmanPerformance.topPerformers}
            />
          )}

          {activeTab === "suppliers" && (
            <SupplierIntelligenceTab
              suppliers={data.supplierIntelligence.suppliers}
              principalComparisons={data.supplierIntelligence.principalComparisons}
              canViewCosts={canViewCosts}
            />
          )}

          {activeTab === "demand" && (
            <DemandForecastTab
              forecasts={data.demandIntelligence.forecasts}
              reorderAlerts={data.demandIntelligence.reorderAlerts}
            />
          )}
        </div>
      )}
    </div>
  );
}
