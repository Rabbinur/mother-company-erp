"use client";

import React, { useState, useMemo } from"react";
import {
  BarChart3,
  TrendingUp,
  DollarSign,
  Package,
  AlertCircle,
  RotateCw,
} from"lucide-react";
import {
  DashboardFilterState,
  DashboardTab,
  ExecutiveDashboardData,
  DealershipOption,
  PrincipalCompanyOption,
} from"@/components/dashboard/types";
import {
  DashboardHeader,
  BusinessOverviewSection,
  SalesAnalyticsSection,
  FinancialAnalyticsSection,
  InventoryAnalyticsSection,
} from"@/components/dashboard";
import { useGetMeQuery } from"@/redux/services/authApi";
import { useGetDealershipsQuery } from"@/redux/services/customerApi";
import { useGetDashboardExecutiveQuery } from"@/redux/services/operationsApi";

export default function ExecutiveDashboardPage() {
  const [activeTab, setActiveTab] = useState<DashboardTab>("overview");
  const [filters, setFilters] = useState<DashboardFilterState>({
    preset:"last_30_days",
  });

  const { data: meRes, isLoading: meLoading } = useGetMeQuery();
  const meRaw = meRes?.data as { user?: { role?: string; businessId?: string }; role?: string; businessId?: string } | undefined;
  const currentUser = meRaw?.user || meRaw;
  const missingSuperAdminBusiness =
    !meLoading && currentUser?.role === "super_admin" && !currentUser?.businessId;
  const shouldFetchBusinessData = !meLoading && !missingSuperAdminBusiness;

  const { data: dealershipRes } = useGetDealershipsQuery(undefined, {
    skip: !shouldFetchBusinessData,
  });
  const dealerships = useMemo(
    () => (Array.isArray(dealershipRes?.data) ? (dealershipRes.data as DealershipOption[]) : []),
    [dealershipRes]
  );
  const principalCompanies: PrincipalCompanyOption[] = [];

  const queryParams = useMemo(
    () => ({
      period: filters.preset,
      startDate: filters.startDate,
      endDate: filters.endDate,
      dealershipId: filters.dealershipId,
      principalCompanyId: filters.principalCompanyId,
    }),
    [filters]
  );

  const {
    data: dashRes,
    isLoading,
    isFetching,
    isError,
    error: rtkError,
    refetch: fetchDashboardData,
  } = useGetDashboardExecutiveQuery(queryParams, {
    skip: !shouldFetchBusinessData,
  });

  const data = (dashRes?.success ? (dashRes.data as ExecutiveDashboardData) : null);
  const loading = meLoading || isLoading || isFetching;
  const error = missingSuperAdminBusiness
    ? "This Super Admin account has no linked business organization in the active database. Sign in as a Business Owner/Manager or seed a Business to view dealership analytics."
    : isError
    ? (rtkError as { data?: { message?: string } })?.data?.message ||
"Failed to load executive analytics"
    : dashRes && !dashRes.success
    ? dashRes.message ||"Failed to load executive analytics"
    : null;

  const activeDealership = dealerships.find((d) => d._id === filters.dealershipId);
  const isConsolidated = !filters.dealershipId;
  const canViewCosts = true; // Secured and masked server-side by the API route

  return (
    <div className="space-y-6 pb-12">
      {/* Top Header & Global Filter Controls */}
      <DashboardHeader
        filters={filters}
        onFilterChange={setFilters}
        dealerships={dealerships}
        principalCompanies={principalCompanies}
        onRefresh={fetchDashboardData}
        loading={loading}
        isConsolidated={isConsolidated}
        activeDealershipName={activeDealership?.name}
        dateRange={data?.dateRange}
      />

      {/* Tab Navigation Navigation Bar */}
      <div className="border-b border-slate-200">
        <nav className="flex space-x-2 sm:space-x-4">
          <button
            onClick={() => setActiveTab("overview")}
            className={`inline-flex items-center gap-2 border-b-2 py-3 px-3 text-xs font-semibold transition-colors ${
              activeTab ==="overview"
                ?"border-primary text-primary"
                :"border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700"
            }`}
          >
            <BarChart3 className="h-4 w-4" />
            <span>Overview & KPIs</span>
          </button>

          <button
            onClick={() => setActiveTab("sales")}
            className={`inline-flex items-center gap-2 border-b-2 py-3 px-3 text-xs font-semibold transition-colors ${
              activeTab ==="sales"
                ?"border-primary text-primary"
                :"border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700"
            }`}
          >
            <TrendingUp className="h-4 w-4" />
            <span>Sales Analytics</span>
          </button>

          <button
            onClick={() => setActiveTab("financials")}
            className={`inline-flex items-center gap-2 border-b-2 py-3 px-3 text-xs font-semibold transition-colors ${
              activeTab ==="financials"
                ?"border-primary text-primary"
                :"border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700"
            }`}
          >
            <DollarSign className="h-4 w-4" />
            <span>Financials & Treasury</span>
          </button>

          <button
            onClick={() => setActiveTab("inventory")}
            className={`inline-flex items-center gap-2 border-b-2 py-3 px-3 text-xs font-semibold transition-colors ${
              activeTab ==="inventory"
                ?"border-primary text-primary"
                :"border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700"
            }`}
          >
            <Package className="h-4 w-4" />
            <span>Inventory & Batches</span>
          </button>
        </nav>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 shadow-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            onClick={fetchDashboardData}
            className="rounded-md bg-white px-2.5 py-1 font-semibold text-rose-700 border border-rose-200 hover:bg-rose-100 transition-colors"
          >
            Retry
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && !data && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 animate-pulse">
          {[...Array(8)].map((_, i) => (
            <div key={i} className="h-28 rounded-xl bg-slate-100 border border-slate-200" />
          ))}
        </div>
      )}

      {/* Tab Panels Content */}
      {data && (
        <div className="space-y-6">
          {activeTab ==="overview" && (
            <>
              <BusinessOverviewSection overview={data.overview} canViewCosts={canViewCosts} />
              <SalesAnalyticsSection sales={data.sales} canViewCosts={canViewCosts} />
            </>
          )}

          {activeTab ==="sales" && (
            <SalesAnalyticsSection sales={data.sales} canViewCosts={canViewCosts} />
          )}

          {activeTab ==="financials" && (
            <FinancialAnalyticsSection financials={data.financials} canViewCosts={canViewCosts} />
          )}

          {activeTab ==="inventory" && (
            <InventoryAnalyticsSection inventory={data.inventory} canViewCosts={canViewCosts} />
          )}
        </div>
      )}
    </div>
  );
}
