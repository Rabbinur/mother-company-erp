"use client";

import React, { useState, useMemo } from "react";
import { DeliveryHeader } from "@/components/delivery/DeliveryHeader";
import { DispatchTable, type DispatchSummary } from "@/components/delivery/DispatchTable";
import { CreateDispatchModal } from "@/components/delivery/CreateDispatchModal";
import { useGetDispatchesQuery } from "@/redux/services/operationsApi";

export default function DispatchesListPage() {
  const [statusFilter, setStatusFilter] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);

  const { data: res, isLoading: qLoading, isFetching, refetch: fetchDispatches } = useGetDispatchesQuery({
    status: statusFilter || undefined,
  });
  const dispatches = useMemo(() => {
    const d = res?.data as { dispatches?: DispatchSummary[] } | undefined;
    return res?.success && Array.isArray(d?.dispatches) ? d.dispatches : [];
  }, [res]);
  const isLoading = qLoading || isFetching;

  return (
    <div className="container mx-auto px-4 py-6 max-w-7xl">
      <DeliveryHeader
        onNewDispatchClick={() => setIsModalOpen(true)}
        onRefresh={fetchDispatches}
        isLoading={isLoading}
      />

      <div className="flex items-center gap-2 mb-4">
        {["", "READY_FOR_DISPATCH", "LOADED", "IN_TRANSIT", "DELIVERED", "PARTIALLY_DELIVERED", "CANCELLED"].map(
          (st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                statusFilter === st
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground hover:bg-muted/80"
              }`}
            >
              {st === "" ? "All Dispatches" : st.replace(/_/g, " ")}
            </button>
          )
        )}
      </div>

      <DispatchTable dispatches={dispatches} isLoading={isLoading} />

      <CreateDispatchModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={() => fetchDispatches()}
      />
    </div>
  );
}
