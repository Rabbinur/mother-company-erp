"use client";

import React, { useMemo } from "react";
import { GrnHeader } from "@/components/grn/GrnHeader";
import { GrnManualEntryForm } from "@/components/grn/GrnManualEntryForm";
import { useGetVendorsQuery } from "@/redux/services/procurementApi";
import { useGetWarehousesQuery } from "@/redux/services/inventoryApi";
import { useGetPrincipalCompaniesQuery } from "@/redux/services/customerApi";

export default function NewGrnPage() {
  const { data: vRes, isLoading: vLoading } = useGetVendorsQuery();
  const { data: wRes, isLoading: wLoading } = useGetWarehousesQuery();
  const { data: pRes, isLoading: pLoading } = useGetPrincipalCompaniesQuery();

  const suppliers = useMemo(() => {
    const raw = vRes?.data as { vendors?: any[] } | any[] | undefined;
    return Array.isArray(raw) ? raw : raw?.vendors || [];
  }, [vRes]);
  const warehouses = useMemo(() => {
    const raw = wRes?.data as { warehouses?: any[] } | any[] | undefined;
    return Array.isArray(raw) ? raw : raw?.warehouses || [];
  }, [wRes]);
  const principalCompanies = useMemo(() => {
    const raw = pRes?.data as { principalCompanies?: any[] } | any[] | undefined;
    return Array.isArray(raw) ? raw : raw?.principalCompanies || [];
  }, [pRes]);
  const loading = vLoading || wLoading || pLoading;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6">
      <GrnHeader
        title="Create Goods Receipt Note (GRN)"
        subtitle="Primary Manual Entry workflow. You can enter details and add items directly."
        isDetailPage
      />

      {loading ? (
        <div className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 text-center text-xs text-zinc-400 font-mono">
          Loading supplier and warehouse directory...
        </div>
      ) : (
        <GrnManualEntryForm
          suppliers={suppliers}
          warehouses={warehouses}
          principalCompanies={principalCompanies}
        />
      )}
    </div>
  );
}
