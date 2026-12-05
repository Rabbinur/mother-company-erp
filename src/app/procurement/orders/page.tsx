"use client";

import React, { useState, useMemo } from "react";
import { ProcurementHeader } from "@/components/procurement/ProcurementHeader";
import { PurchaseOrderTable, PurchaseOrderRow } from "@/components/procurement/PurchaseOrderTable";
import { PurchaseOrderFormModal } from "@/components/procurement/PurchaseOrderFormModal";
import {
  useGetPurchaseOrdersQuery,
  useGetSuppliersQuery,
  useSubmitPurchaseOrderMutation,
  useCancelPurchaseOrderMutation,
} from "@/redux/services/procurementApi";
import { useGetProductsQuery } from "@/redux/services/productApi";

export default function PurchaseOrdersPage() {
  const [isModalOpen, setIsModalOpen] = useState(false);

  const { data: orderRes, isLoading, isFetching, refetch: fetchOrders } = useGetPurchaseOrdersQuery();
  const { data: supRes } = useGetSuppliersQuery();
  const { data: prodRes } = useGetProductsQuery();
  const [submitPo] = useSubmitPurchaseOrderMutation();
  const [cancelPo] = useCancelPurchaseOrderMutation();

  const orders = useMemo(() => {
    const raw = orderRes?.data as { orders?: PurchaseOrderRow[] } | PurchaseOrderRow[] | undefined;
    return Array.isArray(raw) ? raw : raw?.orders || [];
  }, [orderRes]);
  const suppliers = useMemo(() => {
    const raw = supRes?.data as { suppliers?: any[] } | any[] | undefined;
    return Array.isArray(raw) ? raw : raw?.suppliers || [];
  }, [supRes]);
  const products = useMemo(() => {
    const raw = prodRes?.data as { products?: any[] } | any[] | undefined;
    return Array.isArray(raw) ? raw : raw?.products || [];
  }, [prodRes]);
  const loading = isLoading || isFetching;

  const handleSubmitOrder = async (orderId: string) => {
    if (!confirm("Submit this purchase order to supplier?")) return;
    try {
      await submitPo(orderId).unwrap();
    } catch (err) {
      console.error("Submit order error:", err);
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    const reason = prompt("Enter reason for cancellation:");
    if (!reason) return;
    try {
      await cancelPo({ id: orderId, reason }).unwrap();
    } catch (err) {
      console.error("Cancel order error:", err);
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <ProcurementHeader
        title="Purchase Orders"
        subtitle="Manage supplier procurement commitments, deliveries, and inward fulfillment"
        activeTab="orders"
        onRefresh={fetchOrders}
        loading={loading}
        onNewOrder={() => setIsModalOpen(true)}
      />

      <PurchaseOrderTable
        orders={orders}
        loading={loading}
        onSubmitOrder={handleSubmitOrder}
        onCancelOrder={handleCancelOrder}
      />

      <PurchaseOrderFormModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={fetchOrders}
        suppliers={suppliers}
        products={products}
      />
    </div>
  );
}
