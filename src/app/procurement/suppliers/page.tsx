"use client";

import React, { useState, useMemo } from "react";
import { ProcurementHeader } from "@/components/procurement/ProcurementHeader";
import { SupplierListTable, SupplierRow } from "@/components/procurement/SupplierListTable";
import { SupplierModal } from "@/components/procurement/SupplierModal";
import { useGetSuppliersQuery } from "@/redux/services/procurementApi";

export default function SuppliersPage() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedSupplier, setSelectedSupplier] = useState<SupplierRow | null>(null);

  const { data: res, isLoading, isFetching, refetch: fetchSuppliers } = useGetSuppliersQuery();
  const suppliers = useMemo(() => {
    const raw = res?.data as { suppliers?: SupplierRow[] } | SupplierRow[] | undefined;
    return Array.isArray(raw) ? raw : raw?.suppliers || [];
  }, [res]);
  const loading = isLoading || isFetching;

  const handleEdit = (supplier: SupplierRow) => {
    setSelectedSupplier(supplier);
    setIsModalOpen(true);
  };

  const handleAddNew = () => {
    setSelectedSupplier(null);
    setIsModalOpen(true);
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <ProcurementHeader
        title="Suppliers & Vendors"
        subtitle="Manage principal manufacturers, commercial trade vendors, and credit payment terms"
        activeTab="suppliers"
        onRefresh={fetchSuppliers}
        loading={loading}
        onNewSupplier={handleAddNew}
      />

      <SupplierListTable
        suppliers={suppliers}
        loading={loading}
        onEditSupplier={handleEdit}
      />

      <SupplierModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={fetchSuppliers}
        initialData={selectedSupplier}
      />
    </div>
  );
}
