"use client";

import React, { useState, useMemo } from "react";
import { SalesHeader } from "@/components/sales/SalesHeader";
import { SalesOrderTable, SalesOrderRow } from "@/components/sales/SalesOrderTable";
import { SalesOrderFormModal } from "@/components/sales/SalesOrderFormModal";
import {
  useGetSalesOrdersQuery,
  useConfirmSalesOrderMutation,
  useCancelSalesOrderMutation,
} from "@/redux/services/orderApi";
import { useGetCustomersQuery } from "@/redux/services/customerApi";
import { useGetWarehousesQuery } from "@/redux/services/inventoryApi";

export default function SalesOrdersPage() {
  const [isModalOpen, setIsModalOpen] = useState(false);

  const { data: orderRes, isLoading, isFetching, refetch: fetchOrders } = useGetSalesOrdersQuery();
  const { data: custRes } = useGetCustomersQuery();
  const { data: whRes } = useGetWarehousesQuery();
  const [confirmSalesOrder] = useConfirmSalesOrderMutation();
  const [cancelSalesOrder] = useCancelSalesOrderMutation();

  const orders = useMemo(
    () => (orderRes?.success && Array.isArray(orderRes.data) ? (orderRes.data as SalesOrderRow[]) : []),
    [orderRes]
  );
  const customers = useMemo(() => {
    const raw = custRes?.data as { customers?: any[] } | any[] | undefined;
    return Array.isArray(raw) ? raw : raw?.customers || [];
  }, [custRes]);
  const warehouses = useMemo(() => {
    const raw = whRes?.data as { warehouses?: any[] } | any[] | undefined;
    return Array.isArray(raw) ? raw : raw?.warehouses || [];
  }, [whRes]);
  const loading = isLoading || isFetching;

  const handleConfirmOrder = async (orderId: string) => {
    if (!confirm("Confirm this sales order and reserve inventory?")) return;
    try {
      await confirmSalesOrder(orderId).unwrap();
    } catch (err: any) {
      alert(err?.data?.error || err?.data?.message || "Failed to confirm order");
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    const reason = prompt("Enter cancellation reason:");
    if (!reason) return;
    try {
      await cancelSalesOrder({ id: orderId, reason }).unwrap();
    } catch (err: any) {
      alert(err?.data?.error || err?.data?.message || "Failed to cancel order");
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <SalesHeader
        title="Sales Orders"
        subtitle="Track customer bookings, stock reservations, order status, and fulfillment"
        activeTab="orders"
        onRefresh={fetchOrders}
        loading={loading}
        onNewOrder={() => setIsModalOpen(true)}
      />

      <SalesOrderTable
        orders={orders}
        loading={loading}
        onConfirmOrder={handleConfirmOrder}
        onCancelOrder={handleCancelOrder}
      />

      <SalesOrderFormModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={fetchOrders}
        customers={customers}
        warehouses={warehouses}
      />
    </div>
  );
}
