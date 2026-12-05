import { baseApi } from "./baseApi";
import type { ApiEnvelope } from "./authApi";

export const financeApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getAccounts: builder.query<ApiEnvelope<unknown[]>, void>({
      query: () => "/accounting/accounts",
      providesTags: ["Account"],
    }),
    createAccount: builder.mutation<ApiEnvelope<unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: "/accounting/accounts",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Account"],
    }),
    getJournals: builder.query<ApiEnvelope<unknown[]>, void>({
      query: () => "/accounting/journals",
      providesTags: ["Journal"],
    }),
    createJournal: builder.mutation<ApiEnvelope<unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: "/accounting/journals",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Journal", "Account", "Report"],
    }),
    reverseJournal: builder.mutation<ApiEnvelope<unknown>, { id: string; reason?: string }>({
      query: ({ id, reason }) => ({
        url: `/accounting/journals/${id}/reverse`,
        method: "POST",
        body: { reason },
      }),
      invalidatesTags: ["Journal", "Account", "Report"],
    }),
    getAccountingPeriods: builder.query<ApiEnvelope<unknown[]>, void>({
      query: () => "/accounting/periods",
      providesTags: ["Account"],
    }),
    createAccountingPeriod: builder.mutation<ApiEnvelope<unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: "/accounting/periods",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Account"],
    }),
    closeAccountingPeriod: builder.mutation<ApiEnvelope<unknown>, string>({
      query: (id) => ({
        url: `/accounting/periods/${id}/close`,
        method: "POST",
      }),
      invalidatesTags: ["Account", "Report"],
    }),
    reopenAccountingPeriod: builder.mutation<ApiEnvelope<unknown>, string>({
      query: (id) => ({
        url: `/accounting/periods/${id}/reopen`,
        method: "POST",
      }),
      invalidatesTags: ["Account", "Report"],
    }),
    getAccountingReport: builder.query<
      ApiEnvelope<unknown>,
      string | { reportName: string; accountId?: string }
    >({
      query: (arg) => {
        if (typeof arg === "string") return `/accounting/reports/${arg}`;
        return arg.accountId
          ? `/accounting/reports/${arg.reportName}?accountId=${encodeURIComponent(arg.accountId)}`
          : `/accounting/reports/${arg.reportName}`;
      },
      providesTags: ["Report"],
    }),
    submitBankReconciliation: builder.mutation<ApiEnvelope<unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: "/accounting/reports/cash-bank-reconciliation",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Report", "Account"],
    }),
    getPayments: builder.query<ApiEnvelope<unknown[]>, void>({
      query: () => "/payments/customer",
      providesTags: ["Payment"],
    }),
    getVendorPayments: builder.query<ApiEnvelope<unknown[]>, void>({
      query: () => "/payments/vendor",
      providesTags: ["Payment"],
    }),
    getLegacyAccounts: builder.query<ApiEnvelope<unknown[]>, void>({
      query: () => "/accounts",
      providesTags: ["Account"],
    }),
    recordCustomerPayment: builder.mutation<ApiEnvelope<unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: "/payments/customer",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Payment", "Customer", "Account", "Dashboard"],
    }),
    recordVendorPayment: builder.mutation<ApiEnvelope<unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: "/payments/vendor",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Payment", "Vendor", "Account", "Dashboard"],
    }),
    getExpenses: builder.query<ApiEnvelope<unknown[]>, void>({
      query: () => "/expenses",
      providesTags: ["Expense"],
    }),
    createExpense: builder.mutation<ApiEnvelope<unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: "/expenses",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Expense", "Account", "Dashboard"],
    }),
    getExpenseCategories: builder.query<ApiEnvelope<unknown[]>, void>({
      query: () => "/expenses/categories",
      providesTags: ["Expense"],
    }),
    createExpenseCategory: builder.mutation<ApiEnvelope<unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: "/expenses/categories",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Expense"],
    }),
    getReportsKpis: builder.query<ApiEnvelope<unknown>, void>({
      query: () => "/reports/kpis",
      providesTags: ["Report", "Dashboard"],
    }),
    getReportsTrends: builder.query<ApiEnvelope<unknown>, void>({
      query: () => "/reports/trends",
      providesTags: ["Report"],
    }),
    getReportsPnl: builder.query<ApiEnvelope<unknown>, void>({
      query: () => "/reports/profit-loss",
      providesTags: ["Report"],
    }),
    getReportsTrialBalance: builder.query<ApiEnvelope<unknown>, void>({
      query: () => "/reports/trial-balance",
      providesTags: ["Report"],
    }),
  }),
});

export const {
  useGetAccountsQuery,
  useCreateAccountMutation,
  useGetJournalsQuery,
  useCreateJournalMutation,
  useReverseJournalMutation,
  useGetAccountingPeriodsQuery,
  useCreateAccountingPeriodMutation,
  useCloseAccountingPeriodMutation,
  useReopenAccountingPeriodMutation,
  useGetAccountingReportQuery,
  useLazyGetAccountingReportQuery,
  useSubmitBankReconciliationMutation,
  useGetPaymentsQuery,
  useGetVendorPaymentsQuery,
  useGetLegacyAccountsQuery,
  useRecordCustomerPaymentMutation,
  useRecordVendorPaymentMutation,
  useGetExpensesQuery,
  useCreateExpenseMutation,
  useGetExpenseCategoriesQuery,
  useCreateExpenseCategoryMutation,
  useGetReportsKpisQuery,
  useGetReportsTrendsQuery,
  useGetReportsPnlQuery,
  useGetReportsTrialBalanceQuery,
} = financeApi;
