"use client";

import React, { useState, useMemo } from "react";
import { ReturnsHeader } from "@/components/returns/ReturnsHeader";
import { ReturnsKpiCards } from "@/components/returns/ReturnsKpiCards";
import { SalesReturnTable, SalesReturnSummary } from "@/components/returns/SalesReturnTable";
import { PurchaseReturnTable, PurchaseReturnSummary } from "@/components/returns/PurchaseReturnTable";
import { ClaimTable, ClaimSummary } from "@/components/returns/ClaimTable";
import { CreateSalesReturnModal } from "@/components/returns/CreateSalesReturnModal";
import { InspectReturnModal } from "@/components/returns/InspectReturnModal";
import { ProcessRefundModal } from "@/components/returns/ProcessRefundModal";
import { CreateClaimModal } from "@/components/returns/CreateClaimModal";
import {
  useGetSalesReturnsQuery,
  useGetPurchaseReturnsQuery,
  useGetClaimsQuery,
  usePurchaseReturnActionMutation,
  useClaimActionMutation,
} from "@/redux/services/operationsApi";

export default function ReturnsDashboardPage() {
  const [activeTab, setActiveTab] = useState<"sales" | "purchases" | "claims">("sales");

  // Modals state
  const [isCreateSalesModalOpen, setIsCreateSalesModalOpen] = useState(false);
  const [isCreateClaimModalOpen, setIsCreateClaimModalOpen] = useState(false);
  const [inspectReturn, setInspectReturn] = useState<SalesReturnSummary | null>(null);
  const [refundReturn, setRefundReturn] = useState<SalesReturnSummary | null>(null);

  const { data: sRes, isLoading: sLoading, isFetching: sFetching, refetch: refetchSales } = useGetSalesReturnsQuery(undefined, { skip: activeTab !== "sales" });
  const { data: pRes, isLoading: pLoading, isFetching: pFetching, refetch: refetchPurchases } = useGetPurchaseReturnsQuery(undefined, { skip: activeTab !== "purchases" });
  const { data: cRes, isLoading: cLoading, isFetching: cFetching, refetch: refetchClaims } = useGetClaimsQuery(undefined, { skip: activeTab !== "claims" });

  const [purchaseReturnAction] = usePurchaseReturnActionMutation();
  const [claimAction] = useClaimActionMutation();

  const salesReturns = useMemo(
    () => (sRes?.success && Array.isArray(sRes.data) ? (sRes.data as SalesReturnSummary[]) : []),
    [sRes]
  );
  const purchaseReturns = useMemo(
    () => (pRes?.success && Array.isArray(pRes.data) ? (pRes.data as PurchaseReturnSummary[]) : []),
    [pRes]
  );
  const claims = useMemo(
    () => (cRes?.success && Array.isArray(cRes.data) ? (cRes.data as ClaimSummary[]) : []),
    [cRes]
  );
  const isLoading =
    activeTab === "sales"
      ? sLoading || sFetching
      : activeTab === "purchases"
      ? pLoading || pFetching
      : cLoading || cFetching;

  const fetchData = () => {
    if (activeTab === "sales") void refetchSales();
    else if (activeTab === "purchases") void refetchPurchases();
    else void refetchClaims();
  };

  // KPIs calculation
  const pendingInspections = salesReturns.filter(
    (r) => r.status === "REQUESTED" || r.status === "UNDER_INSPECTION"
  ).length;
  const approvedRestocked = salesReturns.filter(
    (r) => r.status === "APPROVED" || r.status === "RESTOCKED"
  ).length;
  const pendingRefunds = salesReturns.filter(
    (r) => (r.status === "APPROVED" || r.status === "RESTOCKED") && r.refundStatus === "PENDING"
  ).length;
  const activeClaimsCount = claims.filter(
    (c) => c.status === "SUBMITTED" || c.status === "UNDER_REVIEW" || c.status === "APPROVED"
  ).length;

  const handleDispatchPurchaseReturn = async (ret: PurchaseReturnSummary) => {
    if (!confirm(`Dispatch inventory for supplier return ${ret.returnNumber}?`)) return;
    try {
      await purchaseReturnAction({ id: ret._id, action: "dispatch" }).unwrap();
    } catch (err: any) {
      alert(err?.data?.message || err.message || "Dispatch error");
    }
  };

  const handleSettlePurchaseReturn = async (ret: PurchaseReturnSummary) => {
    const amountStr = prompt(
      `Enter settled credit amount for ${ret.returnNumber}:`,
      String(ret.totalDebitAmount)
    );
    if (!amountStr) return;
    try {
      await purchaseReturnAction({
        id: ret._id,
        action: "settle",
        body: {
          settledAmount: Number(amountStr),
          creditNoteNumber: "CN-AUTO-" + Date.now(),
        },
      }).unwrap();
    } catch (err: any) {
      alert(err?.data?.message || err.message || "Settlement error");
    }
  };

  const handleApproveClaim = async (claim: ClaimSummary) => {
    const amountStr = prompt(
      `Enter approved amount for claim ${claim.claimNumber}:`,
      String(claim.claimedAmount)
    );
    if (!amountStr) return;
    try {
      await claimAction({
        id: claim._id,
        action: "approve",
        body: { approvedAmount: Number(amountStr) },
      }).unwrap();
    } catch (err: any) {
      alert(err?.data?.message || err.message || "Approval error");
    }
  };

  const handleSettleClaim = async (claim: ClaimSummary) => {
    const amountStr = prompt(
      `Enter settled settlement payout for ${claim.claimNumber}:`,
      String(claim.approvedAmount || claim.claimedAmount)
    );
    if (!amountStr) return;
    try {
      await claimAction({
        id: claim._id,
        action: "settle",
        body: { settledAmount: Number(amountStr) },
      }).unwrap();
    } catch (err: any) {
      alert(err?.data?.message || err.message || "Settlement error");
    }
  };

  return (
    <div className="container mx-auto px-4 py-6 max-w-7xl">
      <ReturnsHeader
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onNewSalesReturnClick={() => setIsCreateSalesModalOpen(true)}
        onNewClaimClick={() => setIsCreateClaimModalOpen(true)}
        onRefresh={fetchData}
        isLoading={isLoading}
      />

      <ReturnsKpiCards
        pendingInspectionCount={pendingInspections}
        approvedRestockedCount={approvedRestocked}
        pendingRefundCount={pendingRefunds}
        activeClaimsCount={activeClaimsCount}
      />

      {activeTab === "sales" && (
        <SalesReturnTable
          returns={salesReturns}
          isLoading={isLoading}
          onInspect={(ret) => setInspectReturn(ret)}
          onRefund={(ret) => setRefundReturn(ret)}
        />
      )}

      {activeTab === "purchases" && (
        <PurchaseReturnTable
          returns={purchaseReturns}
          isLoading={isLoading}
          onDispatch={handleDispatchPurchaseReturn}
          onSettle={handleSettlePurchaseReturn}
        />
      )}

      {activeTab === "claims" && (
        <ClaimTable
          claims={claims}
          isLoading={isLoading}
          onApprove={handleApproveClaim}
          onSettle={handleSettleClaim}
        />
      )}

      <CreateSalesReturnModal
        isOpen={isCreateSalesModalOpen}
        onClose={() => setIsCreateSalesModalOpen(false)}
        onSuccess={fetchData}
      />

      <CreateClaimModal
        isOpen={isCreateClaimModalOpen}
        onClose={() => setIsCreateClaimModalOpen(false)}
        onSuccess={fetchData}
      />

      {inspectReturn && (
        <InspectReturnModal
          isOpen={!!inspectReturn}
          onClose={() => setInspectReturn(null)}
          onSuccess={fetchData}
          returnId={inspectReturn._id}
          returnNumber={inspectReturn.returnNumber}
        />
      )}

      {refundReturn && (
        <ProcessRefundModal
          isOpen={!!refundReturn}
          onClose={() => setRefundReturn(null)}
          onSuccess={fetchData}
          returnId={refundReturn._id}
          returnNumber={refundReturn.returnNumber}
          maxRefundAmount={refundReturn.netRefundAmount ?? refundReturn.totalReturnedAmount}
        />
      )}
    </div>
  );
}
