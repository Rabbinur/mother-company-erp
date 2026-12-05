"use client";

import React, { useState, useMemo } from "react";
import { ProcurementHeader } from "@/components/procurement/ProcurementHeader";
import { SupplierPayableTable, SupplierPayableRow } from "@/components/procurement/SupplierPayableTable";
import { SupplierPaymentModal } from "@/components/procurement/SupplierPaymentModal";
import { useGetPayablesQuery } from "@/redux/services/procurementApi";

export default function SupplierPayablesPage() {
  const [selectedPayable, setSelectedPayable] = useState<SupplierPayableRow | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const { data: res, isLoading, isFetching, refetch: fetchPayables } = useGetPayablesQuery();
  const payables = useMemo(() => {
    const raw = res?.data as { payables?: SupplierPayableRow[] } | SupplierPayableRow[] | undefined;
    return Array.isArray(raw) ? raw : raw?.payables || [];
  }, [res]);
  const loading = isLoading || isFetching;

  const handleRecordPayment = (payable: SupplierPayableRow) => {
    setSelectedPayable(payable);
    setIsModalOpen(true);
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <ProcurementHeader
        title="Supplier Payables & Settlements"
        subtitle="Track billed challan liabilities, prompt cash settlement discounts, and payment history"
        activeTab="payables"
        onRefresh={fetchPayables}
        loading={loading}
      />

      <SupplierPayableTable
        payables={payables}
        loading={loading}
        onRecordPayment={handleRecordPayment}
      />

      <SupplierPaymentModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={fetchPayables}
        payable={selectedPayable}
      />
    </div>
  );
}
