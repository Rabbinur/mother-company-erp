import { baseApi } from "./baseApi";
import type { ApiEnvelope } from "./authApi";

export const operationsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getDashboardExecutive: builder.query<
      ApiEnvelope<unknown>,
      {
        period?: string;
        startDate?: string;
        endDate?: string;
        dealershipId?: string;
        principalCompanyId?: string;
      } | void
    >({
      query: (params) => {
        const sp = new URLSearchParams();
        if (params?.period) sp.set("period", params.period);
        if (params?.startDate) sp.set("startDate", params.startDate);
        if (params?.endDate) sp.set("endDate", params.endDate);
        if (params?.dealershipId) sp.set("dealershipId", params.dealershipId);
        if (params?.principalCompanyId) sp.set("principalCompanyId", params.principalCompanyId);
        const qs = sp.toString();
        return qs ? `/dashboard/executive?${qs}` : "/dashboard/executive";
      },
      providesTags: ["Dashboard"],
    }),
    getOperationalAnalytics: builder.query<
      ApiEnvelope<unknown>,
      Record<string, string | undefined> | void
    >({
      query: (params) => {
        const sp = new URLSearchParams();
        if (params) {
          for (const [k, v] of Object.entries(params)) {
            if (v) sp.set(k, v);
          }
        }
        const qs = sp.toString();
        return qs ? `/analytics/operational?${qs}` : "/analytics/operational";
      },
      providesTags: ["Analytics"],
    }),
    getDeliveryVehicles: builder.query<ApiEnvelope<unknown[]>, void>({
      query: () => "/delivery/vehicles",
      providesTags: ["Delivery"],
    }),
    getDeliveryMen: builder.query<ApiEnvelope<unknown[]>, void>({
      query: () => "/delivery/deliverymen",
      providesTags: ["Delivery"],
    }),
    dispatchAction: builder.mutation<
      ApiEnvelope<unknown>,
      { id: string; action: "load" | "start" | "cancel" | "deliveries" | "returns" | "close" | "approve-variance"; body?: Record<string, unknown> }
    >({
      query: ({ id, action, body }) => ({
        url: `/delivery/dispatches/${id}/${action}`,
        method: "POST",
        body: body || {},
      }),
      invalidatesTags: (_r, _e, { id }) => [{ type: "Dispatch", id }, "Dispatch", "Delivery", "Order"],
    }),
    getDispatches: builder.query<
      ApiEnvelope<unknown>,
      { limit?: number; status?: string } | void
    >({
      query: (params) => {
        const sp = new URLSearchParams();
        if (params?.limit) sp.set("limit", String(params.limit));
        if (params?.status) sp.set("status", params.status);
        const qs = sp.toString();
        return qs ? `/delivery/dispatches?${qs}` : "/delivery/dispatches";
      },
      providesTags: ["Dispatch"],
    }),
    getDispatchById: builder.query<ApiEnvelope<unknown>, string>({
      query: (id) => `/delivery/dispatches/${id}`,
      providesTags: (_r, _e, id) => [{ type: "Dispatch", id }],
    }),
    createDispatch: builder.mutation<ApiEnvelope<unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: "/delivery/dispatches",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Dispatch", "Order"],
    }),
    getDeliveryReconciliation: builder.query<
      ApiEnvelope<unknown>,
      { deliverymanId: string; date: string } | void
    >({
      query: (params) =>
        params
          ? `/delivery/reconciliation?deliverymanId=${encodeURIComponent(params.deliverymanId)}&date=${encodeURIComponent(params.date)}`
          : "/delivery/reconciliation",
      providesTags: ["Delivery", "Dispatch"],
    }),
    getSalesReturns: builder.query<ApiEnvelope<unknown[]>, void>({
      query: () => "/returns/sales",
      providesTags: ["Return"],
    }),
    getSalesReturnById: builder.query<ApiEnvelope<unknown>, string>({
      query: (id) => `/returns/sales/${id}`,
      providesTags: (_r, _e, id) => [{ type: "Return", id }],
    }),
    createSalesReturn: builder.mutation<ApiEnvelope<unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: "/returns/sales",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Return"],
    }),
    salesReturnAction: builder.mutation<
      ApiEnvelope<unknown>,
      { id: string; action: "approve" | "inspect" | "refund"; body?: Record<string, unknown> }
    >({
      query: ({ id, action, body }) => ({
        url: `/returns/sales/${id}/${action}`,
        method: "POST",
        body: body || {},
      }),
      invalidatesTags: (_r, _e, { id }) => [{ type: "Return", id }, "Return", "Inventory", "Account"],
    }),
    getPurchaseReturns: builder.query<ApiEnvelope<unknown[]>, void>({
      query: () => "/returns/purchases",
      providesTags: ["Return"],
    }),
    purchaseReturnAction: builder.mutation<
      ApiEnvelope<unknown>,
      { id: string; action: "dispatch" | "settle"; body?: Record<string, unknown> }
    >({
      query: ({ id, action, body }) => ({
        url: `/returns/purchases/${id}/${action}`,
        method: "POST",
        body: body || {},
      }),
      invalidatesTags: ["Return", "Inventory", "Account"],
    }),
    getClaims: builder.query<ApiEnvelope<unknown[]>, void>({
      query: () => "/claims",
      providesTags: ["Claim"],
    }),
    createClaim: builder.mutation<ApiEnvelope<unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: "/claims",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Claim"],
    }),
    claimAction: builder.mutation<
      ApiEnvelope<unknown>,
      { id: string; action: "approve" | "settle"; body?: Record<string, unknown> }
    >({
      query: ({ id, action, body }) => ({
        url: `/claims/${id}/${action}`,
        method: "POST",
        body: body || {},
      }),
      invalidatesTags: ["Claim", "Account"],
    }),
    getAutomationEvents: builder.query<ApiEnvelope<unknown[]>, string | void>({
      query: (qs) => (qs ? `/automation/events?${qs}` : "/automation/events"),
      providesTags: ["Automation"],
    }),
    automationEventAction: builder.mutation<
      ApiEnvelope<unknown>,
      { id: string; body: Record<string, unknown> }
    >({
      query: ({ id, body }) => ({
        url: `/automation/events/${id}/action`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Automation"],
    }),
    getAutomationRules: builder.query<ApiEnvelope<unknown[]>, string | void>({
      query: (qs) => (qs ? `/automation/rules?${qs}` : "/automation/rules"),
      providesTags: ["Automation"],
    }),
    createAutomationRule: builder.mutation<ApiEnvelope<unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: "/automation/rules",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Automation"],
    }),
    getAutomationRunStatus: builder.query<ApiEnvelope<unknown>, void>({
      query: () => "/automation/run",
      providesTags: ["Automation"],
    }),
    getAutomationScheduler: builder.query<ApiEnvelope<unknown>, void>({
      query: () => "/automation/scheduler",
      providesTags: ["Automation"],
    }),
    saveAutomationScheduler: builder.mutation<ApiEnvelope<unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: "/automation/scheduler",
        method: "PUT",
        body,
      }),
      invalidatesTags: ["Automation"],
    }),
    runAutomation: builder.mutation<ApiEnvelope<unknown>, void>({
      query: () => ({
        url: "/automation/run",
        method: "POST",
      }),
      invalidatesTags: ["Automation"],
    }),
    getIntegrationsStatus: builder.query<ApiEnvelope<unknown>, void>({
      query: () => "/integrations/status",
      providesTags: ["Integration"],
    }),
    updateIntegrationsStatus: builder.mutation<
      ApiEnvelope<unknown>,
      { providerType: string; enabled: boolean }
    >({
      query: (body) => ({
        url: "/integrations/status",
        method: "PUT",
        body,
      }),
      invalidatesTags: ["Integration"],
    }),
    testIntegrationDispatch: builder.mutation<ApiEnvelope<unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: "/integrations/test-dispatch",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Integration"],
    }),
    getNotifications: builder.query<ApiEnvelope<unknown[]>, void>({
      query: () => "/notifications",
      providesTags: ["Notification"],
    }),
    markNotificationsRead: builder.mutation<ApiEnvelope<unknown>, Record<string, unknown> | void>({
      query: (body) => ({
        url: "/notifications",
        method: "PUT",
        body: body || {},
      }),
      invalidatesTags: ["Notification"],
    }),
    genericQuery: builder.query<
      ApiEnvelope<unknown> & Record<string, unknown>,
      { url: string; params?: Record<string, string | number | undefined> }
    >({
      query: ({ url, params }) => {
        const cleanPath = url.startsWith("/api/v1") ? url.slice(7) : url;
        const sp = new URLSearchParams();
        if (params) {
          for (const [k, v] of Object.entries(params)) {
            if (v !== undefined && v !== null && String(v).trim() !== "") {
              sp.set(k, String(v));
            }
          }
        }
        const qs = sp.toString();
        return qs ? `${cleanPath}?${qs}` : cleanPath;
      },
    }),
  }),
});

export const {
  useGetDashboardExecutiveQuery,
  useGetOperationalAnalyticsQuery,
  useGetDeliveryVehiclesQuery,
  useGetDeliveryMenQuery,
  useGetDispatchesQuery,
  useGetDispatchByIdQuery,
  useCreateDispatchMutation,
  useDispatchActionMutation,
  useGetDeliveryReconciliationQuery,
  useGetSalesReturnsQuery,
  useGetSalesReturnByIdQuery,
  useCreateSalesReturnMutation,
  useSalesReturnActionMutation,
  useGetPurchaseReturnsQuery,
  usePurchaseReturnActionMutation,
  useGetClaimsQuery,
  useCreateClaimMutation,
  useClaimActionMutation,
  useGetAutomationEventsQuery,
  useAutomationEventActionMutation,
  useGetAutomationRulesQuery,
  useCreateAutomationRuleMutation,
  useGetAutomationRunStatusQuery,
  useGetAutomationSchedulerQuery,
  useSaveAutomationSchedulerMutation,
  useRunAutomationMutation,
  useGetIntegrationsStatusQuery,
  useUpdateIntegrationsStatusMutation,
  useTestIntegrationDispatchMutation,
  useGetNotificationsQuery,
  useMarkNotificationsReadMutation,
  useGenericQueryQuery,
} = operationsApi;
