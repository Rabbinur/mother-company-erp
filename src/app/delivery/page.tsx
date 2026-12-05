"use client";

import React, { useState, useMemo } from "react";
import { DeliveryHeader } from "@/components/delivery/DeliveryHeader";
import { DeliveryKpiCards } from "@/components/delivery/DeliveryKpiCards";
import { DispatchTable, type DispatchSummary } from "@/components/delivery/DispatchTable";
import { CreateDispatchModal } from "@/components/delivery/CreateDispatchModal";
import { useGetDispatchesQuery } from "@/redux/services/operationsApi";

export default function DeliveryDashboardPage() {
  const [isModalOpen, setIsModalOpen] = useState(false);

  const { data: res, isLoading, isFetching, refetch: fetchDispatches } = useGetDispatchesQuery({ limit: 25 });
  const dispatches = useMemo(() => {
    const d = res?.data as { dispatches?: DispatchSummary[] } | undefined;
    return res?.success && Array.isArray(d?.dispatches) ? d.dispatches : [];
  }, [res]);
  const loading = isLoading || isFetching;

  const totalTrips = dispatches.length;
  const inTransitCount = dispatches.filter((d) => d.status === "IN_TRANSIT").length;
  const deliveredCount = dispatches.filter((d) => d.status === "DELIVERED").length;
  const pendingCount = dispatches.filter(
    (d) => d.status === "PENDING_DISPATCH" || d.status === "READY_FOR_DISPATCH"
  ).length;

  return (
    <div className="container mx-auto px-4 py-6 max-w-7xl">
      <DeliveryHeader
        onNewDispatchClick={() => setIsModalOpen(true)}
        onRefresh={fetchDispatches}
        isLoading={isLoading}
      />

      <DeliveryKpiCards
        totalTrips={totalTrips}
        inTransitCount={inTransitCount}
        deliveredCount={deliveredCount}
        pendingCount={pendingCount}
      />

      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-foreground">Recent Dispatch Trips</h2>
        </div>

        <DispatchTable dispatches={dispatches} isLoading={isLoading} />
      </div>

      <CreateDispatchModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={() => fetchDispatches()}
      />
    </div>
  );
}
