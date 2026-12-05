"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { SalesHeader } from "@/components/sales/SalesHeader";
import { SalesKpiCards } from "@/components/sales/SalesKpiCards";
import { SalesOrderTable, SalesOrderRow } from "@/components/sales/SalesOrderTable";
import { SalesOrderFormModal } from "@/components/sales/SalesOrderFormModal";
import { ArrowRight, ShoppingCart, TrendingUp } from "lucide-react";
import {
  useGetSalesDashboardQuery,
  useGetSalesOrdersQuery,
  useConfirmSalesOrderMutation,
} from "@/redux/services/orderApi";
import { useGetCustomersQuery } from "@/redux/services/customerApi";
import { useGetWarehousesQuery } from "@/redux/services/inventoryApi";

export default function SalesDashboardPage() {
  const [isModalOpen, setIsModalOpen] = useState(false);

  const { data: kpiRes, isLoading: kLoading, isFetching: kFetching, refetch: refetchKpi } = useGetSalesDashboardQuery();
  const { data: ordersRes, isLoading: oLoading, isFetching: oFetching, refetch: refetchOrders } = useGetSalesOrdersQuery({ limit: 10 });
  const { data: custRes, refetch: refetchCust } = useGetCustomersQuery();
  const { data: whRes, refetch: refetchWh } = useGetWarehousesQuery();
  const [confirmSalesOrder] = useConfirmSalesOrderMutation();

  const loading = kLoading || kFetching || oLoading || oFetching;
  const kpis = (kpiRes?.data as any) || {
    totalOrders: 0,
    draftOrders: 0,
    confirmedOrders: 0,
    fulfilledOrders: 0,
    totalSalesValue: 0,
    fulfillmentRate: 100,
  };
  const recentOrders = useMemo(
    () => (ordersRes?.success && Array.isArray(ordersRes.data) ? (ordersRes.data as SalesOrderRow[]) : []),
    [ordersRes]
  );
  const customers = useMemo(() => {
    const raw = custRes?.data as { customers?: any[] } | any[] | undefined;
    return Array.isArray(raw) ? raw : raw?.customers || [];
  }, [custRes]);
  const warehouses = useMemo(() => {
    const raw = whRes?.data as { warehouses?: any[] } | any[] | undefined;
    return Array.isArray(raw) ? raw : raw?.warehouses || [];
  }, [whRes]);

  const fetchDashboard = () => {
    void refetchKpi();
    void refetchOrders();
    void refetchCust();
    void refetchWh();
  };

  const handleConfirmOrder = async (orderId: string) => {
    if (!confirm("Confirm this sales order and reserve inventory?")) return;
    try {
      await confirmSalesOrder(orderId).unwrap();
    } catch (err: any) {
      alert(err?.data?.error || err?.data?.message || "Failed to confirm order");
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <SalesHeader
        title="Sales & Order Hub"
        subtitle="Manage retailer draft bookings, stock reservations, credit terms, and fulfillment"
        activeTab="dashboard"
        onRefresh={fetchDashboard}
        loading={loading}
        onNewOrder={() => setIsModalOpen(true)}
      />

      <SalesKpiCards kpis={kpis} loading={loading} />

      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div className="space-y-0.5">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
              <ShoppingCart className="w-4 h-4 text-zinc-500" />
              <span>Recent Sales Bookings</span>
            </h2>
            <p className="text-xs text-zinc-500">Latest orders placed across retail customers</p>
          </div>
          <Link
            href="/sales/orders"
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
          >
            <span>View all orders</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <SalesOrderTable
          orders={recentOrders}
          loading={loading}
          onConfirmOrder={handleConfirmOrder}
        />
      </div>

      <SalesOrderFormModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={fetchDashboard}
        customers={customers}
        warehouses={warehouses}
      />
    </div>
  );
}
