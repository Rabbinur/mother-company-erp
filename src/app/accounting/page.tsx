"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import {
  AccountingTab,
  FinancialReportType,
  AccountRow,
  JournalEntryRow,
  AccountingPeriodRow,
  TrialBalanceData,
  ProfitLossData,
  BalanceSheetData,
  LedgerStatementData,
  ArAgingReportResult,
  ApAgingReportResult,
  CashBankReconciliationResult,
  AccountingHeader,
  AccountingKpiCards,
  ChartOfAccountsTable,
  JournalEntriesTable,
  AccountingPeriodsTable,
  FinancialReportsViewer,
  CreateJournalModal,
  CreatePeriodModal,
  CreateAccountModal,
  ReverseJournalModal,
} from "@/components/accounting";
import {
  useGetAccountsQuery,
  useGetJournalsQuery,
  useGetAccountingPeriodsQuery,
  useLazyGetAccountingReportQuery,
  useCreateJournalMutation,
  useReverseJournalMutation,
  useCreateAccountingPeriodMutation,
  useCloseAccountingPeriodMutation,
  useReopenAccountingPeriodMutation,
  useCreateAccountMutation,
  useSubmitBankReconciliationMutation,
} from "@/redux/services/financeApi";

export default function AccountingPage() {
  const [tab, setTab] = useState<AccountingTab>("overview");
  const [reportType, setReportType] = useState<FinancialReportType>("trial-balance");
  const [mutating, setMutating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Report Data States
  const [trialBalance, setTrialBalance] = useState<TrialBalanceData | null>(null);
  const [profitLoss, setProfitLoss] = useState<ProfitLossData | null>(null);
  const [balanceSheet, setBalanceSheet] = useState<BalanceSheetData | null>(null);
  const [ledgerStatement, setLedgerStatement] = useState<LedgerStatementData | null>(null);
  const [arAging, setArAging] = useState<ArAgingReportResult | null>(null);
  const [apAging, setApAging] = useState<ApAgingReportResult | null>(null);
  const [cashBankRec, setCashBankRec] = useState<CashBankReconciliationResult | null>(null);
  const [selectedLedgerAccountId, setSelectedLedgerAccountId] = useState<string>("");

  // Modal Open States
  const [showJournalModal, setShowJournalModal] = useState(false);
  const [showPeriodModal, setShowPeriodModal] = useState(false);
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [reversalTarget, setReversalTarget] = useState<JournalEntryRow | null>(null);

  const needAccounts = tab === "overview" || tab === "chart" || tab === "journals" || tab === "reports";
  const needJournals = tab === "overview" || tab === "journals";
  const needPeriods = tab === "overview" || tab === "periods";

  const { data: accRes, isLoading: accLoading, refetch: refetchAcc } = useGetAccountsQuery(undefined, { skip: !needAccounts });
  const { data: jRes, isLoading: jLoading, refetch: refetchJournals } = useGetJournalsQuery(undefined, { skip: !needJournals });
  const { data: pRes, isLoading: pLoading, refetch: refetchPeriods } = useGetAccountingPeriodsQuery(undefined, { skip: !needPeriods });
  const [triggerReport] = useLazyGetAccountingReportQuery();

  const [createJournal] = useCreateJournalMutation();
  const [reverseJournal] = useReverseJournalMutation();
  const [createPeriod] = useCreateAccountingPeriodMutation();
  const [closePeriod] = useCloseAccountingPeriodMutation();
  const [reopenPeriod] = useReopenAccountingPeriodMutation();
  const [createAccount] = useCreateAccountMutation();
  const [submitReconciliation] = useSubmitBankReconciliationMutation();

  const accounts = useMemo(
    () => (accRes?.success && Array.isArray(accRes.data) ? (accRes.data as AccountRow[]) : []),
    [accRes]
  );
  const journals = useMemo(
    () => (jRes?.success && Array.isArray(jRes.data) ? (jRes.data as JournalEntryRow[]) : []),
    [jRes]
  );
  const periods = useMemo(
    () => (pRes?.success && Array.isArray(pRes.data) ? (pRes.data as AccountingPeriodRow[]) : []),
    [pRes]
  );
  const loading = mutating || accLoading || jLoading || pLoading;

  // Fetch Reports via RTK Query
  const fetchReports = useCallback(async (currentAccountId?: string) => {
    try {
      const accId = currentAccountId || selectedLedgerAccountId;

      if (reportType === "trial-balance" || tab === "overview") {
        const json = await triggerReport("trial-balance").unwrap();
        if (json.success) setTrialBalance(json.data as TrialBalanceData);
      }
      if (reportType === "profit-loss" || tab === "overview") {
        const json = await triggerReport("profit-loss").unwrap();
        if (json.success) setProfitLoss(json.data as ProfitLossData);
      }
      if (reportType === "balance-sheet" || tab === "overview") {
        const json = await triggerReport("balance-sheet").unwrap();
        if (json.success) setBalanceSheet(json.data as BalanceSheetData);
      }
      if (reportType === "ledger" && accId) {
        const json = await triggerReport({ reportName: "ledger", accountId: accId }).unwrap();
        if (json.success) setLedgerStatement(json.data as LedgerStatementData);
      }
      if (reportType === "ar-aging" || tab === "reports") {
        const json = await triggerReport("ar-aging").unwrap();
        if (json.success) setArAging(json.data as ArAgingReportResult);
      }
      if (reportType === "ap-aging" || tab === "reports") {
        const json = await triggerReport("ap-aging").unwrap();
        if (json.success) setApAging(json.data as ApAgingReportResult);
      }
      if (reportType === "cash-bank-reconciliation" || tab === "reports") {
        const json = await triggerReport("cash-bank-reconciliation").unwrap();
        if (json.success) setCashBankRec(json.data as CashBankReconciliationResult);
      }
    } catch (err: any) {
      console.error("Report fetch error:", err);
    }
  }, [reportType, tab, selectedLedgerAccountId, triggerReport]);

  useEffect(() => {
    if (!selectedLedgerAccountId && accounts[0]?._id) {
      setSelectedLedgerAccountId(accounts[0]._id);
      void fetchReports(accounts[0]._id);
    }
  }, [accounts, selectedLedgerAccountId, fetchReports]);

  useEffect(() => {
    if (tab === "reports" || tab === "overview") {
      void fetchReports();
    }
  }, [tab, fetchReports]);

  const fetchData = async () => {
    if (needAccounts) void refetchAcc();
    if (needJournals) void refetchJournals();
    if (needPeriods) void refetchPeriods();
    if (tab === "reports" || tab === "overview") await fetchReports();
  };

  // KPI Metrics Calculation
  const metrics = useMemo(() => {
    let assets = 0;
    let liabilities = 0;
    let equity = 0;
    let revenue = 0;
    let expense = 0;

    for (const acc of accounts) {
      const b = Number(acc.balance || 0);
      const cat = acc.category || (acc.type ? acc.type.toUpperCase() : "ASSET");
      if (cat === "ASSET") assets += b;
      else if (cat === "LIABILITY") liabilities += b;
      else if (cat === "EQUITY") equity += b;
      else if (cat === "REVENUE") revenue += b;
      else if (cat === "EXPENSE") expense += b;
      else if (cat === "CONTRA_REVENUE") revenue -= b;
    }

    const netProfit = revenue - expense;
    return { assets, liabilities, equity, revenue, expense, netProfit };
  }, [accounts]);

  // Action Handlers
  const handleCreateJournal = async (journalData: any) => {
    setMutating(true);
    try {
      const json = await createJournal(journalData).unwrap();
      if (!json.success) throw new Error(json.message || "Failed to post journal entry");
      setSuccessMsg("Journal entry posted successfully!");
      void fetchData();
    } finally {
      setMutating(false);
    }
  };

  const handleReverseJournal = async (journalId: string, reason: string) => {
    setMutating(true);
    try {
      const json = await reverseJournal({ id: journalId, reason }).unwrap();
      if (!json.success) throw new Error(json.message || "Failed to reverse journal entry");
      setSuccessMsg("Journal entry reversed successfully.");
      void fetchData();
    } finally {
      setMutating(false);
    }
  };

  const handleCreatePeriod = async (periodData: any) => {
    setMutating(true);
    try {
      const json = await createPeriod(periodData).unwrap();
      if (!json.success) throw new Error(json.message || "Failed to create accounting period");
      setSuccessMsg("Accounting period created.");
      void fetchData();
    } finally {
      setMutating(false);
    }
  };

  const handleClosePeriod = async (periodId: string) => {
    if (!confirm("Are you sure you want to close this accounting period? All posting dates within this period will be locked.")) {
      return;
    }
    setMutating(true);
    try {
      const json = await closePeriod(periodId).unwrap();
      if (!json.success) throw new Error(json.message || "Failed to close accounting period");
      setSuccessMsg("Accounting period closed.");
      void fetchData();
    } catch (err: any) {
      setErrorMsg(err?.data?.message || err.message);
    } finally {
      setMutating(false);
    }
  };

  const handleReopenPeriod = async (periodId: string) => {
    setMutating(true);
    try {
      const json = await reopenPeriod(periodId).unwrap();
      if (!json.success) throw new Error(json.message || "Failed to reopen accounting period");
      setSuccessMsg("Accounting period reopened.");
      void fetchData();
    } catch (err: any) {
      setErrorMsg(err?.data?.message || err.message);
    } finally {
      setMutating(false);
    }
  };

  const handleCreateAccount = async (accountData: any) => {
    setMutating(true);
    try {
      const json = await createAccount(accountData).unwrap();
      if (!json.success) throw new Error(json.message || "Failed to create account");
      setSuccessMsg("Account added to Chart of Accounts.");
      void fetchData();
    } finally {
      setMutating(false);
    }
  };

  const handleSelectLedgerAccount = (accountId: string) => {
    setSelectedLedgerAccountId(accountId);
    void fetchReports(accountId);
  };

  const handleRecordReconciliation = async (
    accountId: string,
    statementEndingBalance: number,
    notes?: string
  ) => {
    setMutating(true);
    try {
      const json = await submitReconciliation({ accountId, statementEndingBalance, notes }).unwrap();
      if (!json.success) throw new Error(json.message || "Failed to record reconciliation statement");
      setSuccessMsg("Reconciliation statement recorded successfully.");
      await fetchReports();
    } catch (err: any) {
      setErrorMsg(err?.data?.message || err.message);
    } finally {
      setMutating(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* 1. Header with navigation tabs & primary action triggers */}
      <AccountingHeader
        activeTab={tab}
        onTabChange={setTab}
        onNewJournalClick={() => setShowJournalModal(true)}
        onNewPeriodClick={() => setShowPeriodModal(true)}
        onNewAccountClick={() => setShowAccountModal(true)}
        onRefresh={fetchData}
        isLoading={loading}
      />

      {/* Notifications */}
      {errorMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-600 dark:text-rose-400">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg(null)} className="ml-auto font-bold">✕</button>
        </div>
      )}
      {successMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
          <button onClick={() => setSuccessMsg(null)} className="ml-auto font-bold">✕</button>
        </div>
      )}

      {/* TAB 1: Financial Overview */}
      {tab === "overview" && (
        <AccountingKpiCards
          metrics={metrics}
          journalsCount={journals.length}
          openPeriodsCount={periods.filter((p) => p.status === "OPEN").length}
          closedPeriodsCount={periods.filter((p) => p.status === "CLOSED").length}
        />
      )}

      {/* TAB 2: Chart of Accounts */}
      {tab === "chart" && (
        <ChartOfAccountsTable
          accounts={accounts}
          isLoading={loading}
        />
      )}

      {/* TAB 3: Journal Entries */}
      {tab === "journals" && (
        <JournalEntriesTable
          journals={journals}
          isLoading={loading}
          onReverseClick={(j) => setReversalTarget(j)}
        />
      )}

      {/* TAB 4: Accounting Periods */}
      {tab === "periods" && (
        <AccountingPeriodsTable
          periods={periods}
          isLoading={loading}
          onClosePeriodClick={handleClosePeriod}
          onReopenPeriodClick={handleReopenPeriod}
        />
      )}

      {/* TAB 5: Financial Reports */}
      {tab === "reports" && (
        <FinancialReportsViewer
          reportType={reportType}
          onReportTypeChange={setReportType}
          trialBalance={trialBalance}
          profitLoss={profitLoss}
          balanceSheet={balanceSheet}
          ledgerStatement={ledgerStatement}
          arAging={arAging}
          apAging={apAging}
          cashBankReconciliation={cashBankRec}
          accounts={accounts}
          selectedLedgerAccountId={selectedLedgerAccountId}
          onSelectLedgerAccountId={handleSelectLedgerAccount}
          onRecordBankReconciliation={handleRecordReconciliation}
          isLoading={loading}
        />
      )}

      {/* Modals */}
      <CreateJournalModal
        isOpen={showJournalModal}
        onClose={() => setShowJournalModal(false)}
        accounts={accounts}
        onSubmit={handleCreateJournal}
        isLoading={loading}
      />

      <CreatePeriodModal
        isOpen={showPeriodModal}
        onClose={() => setShowPeriodModal(false)}
        onSubmit={handleCreatePeriod}
        isLoading={loading}
      />

      <CreateAccountModal
        isOpen={showAccountModal}
        onClose={() => setShowAccountModal(false)}
        onSubmit={handleCreateAccount}
        isLoading={loading}
      />

      <ReverseJournalModal
        journal={reversalTarget}
        onClose={() => setReversalTarget(null)}
        onConfirm={handleReverseJournal}
        isLoading={loading}
      />
    </div>
  );
}
