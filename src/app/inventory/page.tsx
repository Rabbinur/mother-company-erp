"use client";

import React, { useState, useMemo } from "react";
import { InventoryHeader } from "@/components/inventory/InventoryHeader";
import { InventoryKpiCards } from "@/components/inventory/InventoryKpiCards";
import { InventoryTable, type BalanceItem } from "@/components/inventory/InventoryTable";
import { StockMovementTable, type MovementItem } from "@/components/inventory/StockMovementTable";
import { StockBatchTable, type BatchItem } from "@/components/inventory/StockBatchTable";
import { StockAdjustmentModal } from "@/components/inventory/StockAdjustmentModal";
import { StockTransferModal } from "@/components/inventory/StockTransferModal";
import { useGetDealershipsQuery } from "@/redux/services/customerApi";
import { useGetInventoryQuery, useGetWarehousesQuery } from "@/redux/services/inventoryApi";

export default function InventoryPage() {
  const [tab, setTab] = useState<"balances" | "movements" | "batches">("balances");
  const [selectedDealership, setSelectedDealership] = useState("");
  const [selectedWarehouse, setSelectedWarehouse] = useState("");
  const [search, setSearch] = useState("");

  const [showAdjustModal, setShowAdjustModal] = useState(false);
  const [showTransferModal, setShowTransferModal] = useState(false);

  const { data: dRes } = useGetDealershipsQuery();
  const { data: wRes } = useGetWarehousesQuery();
  const {
    data: invRes,
    isLoading,
    isFetching,
    refetch: fetchInventory,
  } = useGetInventoryQuery({
    tab,
    dealershipId: selectedDealership || undefined,
    warehouseId: selectedWarehouse || undefined,
    search: search || undefined,
  });

  const dealerships = useMemo(
    () => (dRes?.success && Array.isArray(dRes.data) ? (dRes.data as Array<{ _id: string; name: string }>) : []),
    [dRes]
  );
  const warehouses = useMemo(
    () => (wRes?.success && Array.isArray(wRes.data) ? (wRes.data as Array<{ _id: string; name: string }>) : []),
    [wRes]
  );
  const rows = useMemo(
    () => (invRes?.success && Array.isArray(invRes.data) ? invRes.data : []),
    [invRes]
  );

  const balances = tab === "balances" ? (rows as BalanceItem[]) : [];
  const movements = tab === "movements" ? (rows as MovementItem[]) : [];
  const batches = tab === "batches" ? (rows as BatchItem[]) : [];
  const loading = isLoading || isFetching;

  // Compute live KPIs
  const totalOnHand = balances.reduce((sum, b) => sum + (b.onHandQuantity || 0), 0);
  const totalReserved = balances.reduce((sum, b) => sum + (b.reservedQuantity || 0), 0);
  const totalAvailable = balances.reduce((sum, b) => sum + (b.availableQuantity || 0), 0);
  const totalDamaged = balances.reduce((sum, b) => sum + (b.damagedQuantity || 0), 0);

  return (
    <div className="space-y-6">
      <InventoryHeader
        dealerships={dealerships}
        warehouses={warehouses}
        selectedDealership={selectedDealership}
        selectedWarehouse={selectedWarehouse}
        onDealershipChange={setSelectedDealership}
        onWarehouseChange={setSelectedWarehouse}
        search={search}
        onSearchChange={setSearch}
        onOpenAdjust={() => setShowAdjustModal(true)}
        onOpenTransfer={() => setShowTransferModal(true)}
      />

      <InventoryKpiCards
        totalOnHand={totalOnHand}
        totalAvailable={totalAvailable}
        totalReserved={totalReserved}
        totalDamaged={totalDamaged}
      />

      {/* Navigation Tabs */}
      <div className="flex border-b border-slate-200">
        <button
          onClick={() => setTab("balances")}
          className={`px-4 py-2 text-xs font-semibold border-b-2 transition-colors ${
            tab === "balances"
              ? "border-primary text-primary"
              : "border-transparent text-slate-500 hover:text-slate-700"
          }`}
        >
          Stock Balances
        </button>
        <button
          onClick={() => setTab("batches")}
          className={`px-4 py-2 text-xs font-semibold border-b-2 transition-colors ${
            tab === "batches"
              ? "border-primary text-primary"
              : "border-transparent text-slate-500 hover:text-slate-700"
          }`}
        >
          Batch & Landed Costs
        </button>
        <button
          onClick={() => setTab("movements")}
          className={`px-4 py-2 text-xs font-semibold border-b-2 transition-colors ${
            tab === "movements"
              ? "border-primary text-primary"
              : "border-transparent text-slate-500 hover:text-slate-700"
          }`}
        >
          Movement Ledger
        </button>
      </div>

      {tab === "balances" && <InventoryTable balances={balances} loading={loading} />}
      {tab === "batches" && <StockBatchTable batches={batches} loading={loading} />}
      {tab === "movements" && <StockMovementTable movements={movements} loading={loading} />}

      <StockAdjustmentModal
        isOpen={showAdjustModal}
        onClose={() => setShowAdjustModal(false)}
        dealerships={dealerships}
        warehouses={warehouses}
        onSuccess={fetchInventory}
      />

      <StockTransferModal
        isOpen={showTransferModal}
        onClose={() => setShowTransferModal(false)}
        dealerships={dealerships}
        warehouses={warehouses}
        onSuccess={fetchInventory}
      />
    </div>
  );
}
