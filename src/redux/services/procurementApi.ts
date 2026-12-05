import { baseApi } from "./baseApi";
import type { ApiEnvelope } from "./authApi";

export const procurementApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getSuppliers: builder.query<ApiEnvelope<unknown[]>, void>({
      query: () => "/procurement/suppliers",
      providesTags: ["Supplier"],
    }),
    createSupplier: builder.mutation<ApiEnvelope<unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: "/procurement/suppliers",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Supplier"],
    }),
    updateSupplier: builder.mutation<
      ApiEnvelope<unknown>,
      { id: string; body: Record<string, unknown> }
    >({
      query: ({ id, body }) => ({
        url: `/procurement/suppliers/${id}`,
        method: "PUT",
        body,
      }),
      invalidatesTags: ["Supplier"],
    }),
    getProcurementHistory: builder.query<ApiEnvelope<unknown>, { groupBy?: string } | void>({
      query: (params) =>
        params?.groupBy
          ? `/procurement/reports/history?groupBy=${encodeURIComponent(params.groupBy)}`
          : "/procurement/reports/history",
      providesTags: ["PurchaseOrder"],
    }),
    getProcurementOutstanding: builder.query<ApiEnvelope<unknown[]>, void>({
      query: () => "/procurement/outstanding",
      providesTags: ["PurchaseOrder", "Payment"],
    }),
    getPurchaseOrders: builder.query<ApiEnvelope<unknown[]>, void>({
      query: () => "/procurement/orders",
      providesTags: ["PurchaseOrder"],
    }),
    getPurchaseOrderById: builder.query<ApiEnvelope<unknown>, string>({
      query: (id) => `/procurement/orders/${id}`,
      providesTags: (_r, _e, id) => [{ type: "PurchaseOrder", id }],
    }),
    createPurchaseOrder: builder.mutation<ApiEnvelope<unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: "/procurement/orders",
        method: "POST",
        body,
      }),
      invalidatesTags: ["PurchaseOrder"],
    }),
    submitPurchaseOrder: builder.mutation<ApiEnvelope<unknown>, string>({
      query: (id) => ({
        url: `/procurement/orders/${id}/submit`,
        method: "POST",
      }),
      invalidatesTags: ["PurchaseOrder"],
    }),
    cancelPurchaseOrder: builder.mutation<ApiEnvelope<unknown>, { id: string; reason?: string }>({
      query: ({ id, reason }) => ({
        url: `/procurement/orders/${id}/cancel`,
        method: "POST",
        body: { reason },
      }),
      invalidatesTags: ["PurchaseOrder"],
    }),
    getPayables: builder.query<ApiEnvelope<unknown[]>, void>({
      query: () => "/procurement/payables",
      providesTags: ["Payment", "PurchaseOrder"],
    }),
    recordSupplierPayment: builder.mutation<ApiEnvelope<unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: "/procurement/payments",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Payment", "PurchaseOrder", "Account"],
    }),
    getPurchases: builder.query<ApiEnvelope<unknown[]>, { search?: string } | void>({
      query: (params) =>
        params?.search ? `/purchases?search=${encodeURIComponent(params.search)}` : "/purchases",
      providesTags: ["Purchase"],
    }),
    createPurchase: builder.mutation<ApiEnvelope<unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: "/purchases",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Purchase"],
    }),
    receivePurchase: builder.mutation<
      ApiEnvelope<unknown>,
      string | { id: string; receivedItems: unknown[] }
    >({
      query: (arg) => {
        const id = typeof arg === "string" ? arg : arg.id;
        const body = typeof arg === "string" ? {} : { receivedItems: arg.receivedItems };
        return {
          url: `/purchases/${id}/receive`,
          method: "POST",
          body,
        };
      },
      invalidatesTags: ["Purchase", "Inventory", { type: "Product", id: "LIST" }],
    }),
    getVendors: builder.query<ApiEnvelope<unknown[]>, void>({
      query: () => "/vendors",
      providesTags: ["Vendor"],
    }),
    createVendor: builder.mutation<ApiEnvelope<unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: "/vendors",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Vendor"],
    }),
  }),
});

export const {
  useGetSuppliersQuery,
  useCreateSupplierMutation,
  useUpdateSupplierMutation,
  useGetProcurementHistoryQuery,
  useGetProcurementOutstandingQuery,
  useGetPurchaseOrdersQuery,
  useGetPurchaseOrderByIdQuery,
  useCreatePurchaseOrderMutation,
  useSubmitPurchaseOrderMutation,
  useCancelPurchaseOrderMutation,
  useGetPayablesQuery,
  useRecordSupplierPaymentMutation,
  useGetPurchasesQuery,
  useCreatePurchaseMutation,
  useReceivePurchaseMutation,
  useGetVendorsQuery,
  useCreateVendorMutation,
} = procurementApi;
