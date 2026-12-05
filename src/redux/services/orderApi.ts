import { baseApi } from "./baseApi";
import type { ApiEnvelope } from "./authApi";

export const orderApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getOrders: builder.query<
      ApiEnvelope<unknown[]>,
      { search?: string; status?: string; source?: string; page?: number; limit?: number } | void
    >({
      query: (params) => {
        const sp = new URLSearchParams();
        if (params?.search) sp.set("search", params.search);
        if (params?.status) sp.set("status", params.status);
        if (params?.source) sp.set("source", params.source);
        if (params?.page) sp.set("page", String(params.page));
        if (params?.limit) sp.set("limit", String(params.limit));
        const qs = sp.toString();
        return qs ? `/orders?${qs}` : "/orders";
      },
      providesTags: ["Order"],
    }),
    createOrder: builder.mutation<ApiEnvelope<unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: "/orders",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Order", "Inventory", "Customer", "Dashboard"],
    }),
    getOrderById: builder.query<ApiEnvelope<unknown>, string>({
      query: (id) => `/orders/${id}`,
      providesTags: (_r, _e, id) => [{ type: "Order", id }],
    }),
    confirmOrder: builder.mutation<ApiEnvelope<unknown>, string>({
      query: (id) => ({
        url: `/orders/${id}/confirm`,
        method: "POST",
      }),
      invalidatesTags: ["Order", "Inventory", "Dashboard"],
    }),
    fulfillOrder: builder.mutation<ApiEnvelope<unknown>, string>({
      query: (id) => ({
        url: `/orders/${id}/fulfill`,
        method: "POST",
      }),
      invalidatesTags: ["Order", "Inventory", "Dashboard", "Account"],
    }),
    cancelOrder: builder.mutation<ApiEnvelope<unknown>, { id: string; reason?: string }>({
      query: ({ id, reason }) => ({
        url: `/orders/${id}/cancel`,
        method: "POST",
        body: { reason },
      }),
      invalidatesTags: ["Order", "Inventory", "Dashboard"],
    }),
    getSalesDashboard: builder.query<ApiEnvelope<unknown>, void>({
      query: () => "/sales/dashboard",
      providesTags: ["SalesOrder", "Dashboard"],
    }),
    getSalesOrders: builder.query<
      ApiEnvelope<unknown[]>,
      { limit?: number; status?: string } | void
    >({
      query: (params) => {
        const sp = new URLSearchParams();
        if (params?.limit) sp.set("limit", String(params.limit));
        if (params?.status) sp.set("status", params.status);
        const qs = sp.toString();
        return qs ? `/sales/orders?${qs}` : "/sales/orders";
      },
      providesTags: ["SalesOrder"],
    }),
    getSalesOrderById: builder.query<ApiEnvelope<unknown>, string>({
      query: (id) => `/sales/orders/${id}`,
      providesTags: (_r, _e, id) => [{ type: "SalesOrder", id }],
    }),
    createSalesOrder: builder.mutation<ApiEnvelope<unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: "/sales/orders",
        method: "POST",
        body,
      }),
      invalidatesTags: ["SalesOrder", "Order", "Inventory", "Customer"],
    }),
    confirmSalesOrder: builder.mutation<ApiEnvelope<unknown>, string>({
      query: (id) => ({
        url: `/sales/orders/${id}/confirm`,
        method: "POST",
      }),
      invalidatesTags: ["SalesOrder", "Inventory", "Dashboard"],
    }),
    cancelSalesOrder: builder.mutation<ApiEnvelope<unknown>, { id: string; reason?: string }>({
      query: ({ id, reason }) => ({
        url: `/sales/orders/${id}/cancel`,
        method: "POST",
        body: { reason },
      }),
      invalidatesTags: ["SalesOrder", "Inventory", "Dashboard"],
    }),
    getAvailableSalesProducts: builder.query<
      ApiEnvelope<unknown[]>,
      { warehouseId?: string; dealershipId?: string } | void
    >({
      query: (params) => {
        const sp = new URLSearchParams();
        if (params?.dealershipId) sp.set("dealershipId", params.dealershipId);
        if (params?.warehouseId) sp.set("warehouseId", params.warehouseId);
        const qs = sp.toString();
        return qs ? `/sales/products/available?${qs}` : "/sales/products/available";
      },
      providesTags: [{ type: "Product", id: "LIST" }, "Inventory"],
    }),
  }),
});

export const {
  useGetOrdersQuery,
  useCreateOrderMutation,
  useGetOrderByIdQuery,
  useConfirmOrderMutation,
  useFulfillOrderMutation,
  useCancelOrderMutation,
  useGetSalesDashboardQuery,
  useGetSalesOrdersQuery,
  useGetSalesOrderByIdQuery,
  useCreateSalesOrderMutation,
  useConfirmSalesOrderMutation,
  useCancelSalesOrderMutation,
  useGetAvailableSalesProductsQuery,
} = orderApi;
