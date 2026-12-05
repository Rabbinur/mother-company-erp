import { baseApi } from "./baseApi";
import type { ApiEnvelope } from "./authApi";

export const inventoryApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getInventory: builder.query<
      ApiEnvelope<unknown[]>,
      { tab?: string; dealershipId?: string; warehouseId?: string; search?: string; page?: number; limit?: number } | void
    >({
      query: (params) => {
        const sp = new URLSearchParams();
        if (params?.tab) sp.set("tab", params.tab);
        if (params?.dealershipId) sp.set("dealershipId", params.dealershipId);
        if (params?.warehouseId) sp.set("warehouseId", params.warehouseId);
        if (params?.search) sp.set("search", params.search);
        if (params?.page) sp.set("page", String(params.page));
        if (params?.limit) sp.set("limit", String(params.limit));
        const qs = sp.toString();
        return qs ? `/inventory?${qs}` : "/inventory";
      },
      providesTags: ["Inventory"],
    }),
    adjustInventory: builder.mutation<ApiEnvelope<unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: "/inventory/adjust",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Inventory", { type: "Product", id: "LIST" }],
    }),
    transferInventory: builder.mutation<ApiEnvelope<unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: "/inventory/transfers",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Inventory"],
    }),
    recordDamage: builder.mutation<ApiEnvelope<unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: "/inventory/damage",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Inventory", { type: "Product", id: "LIST" }],
    }),
    getWarehouses: builder.query<
      ApiEnvelope<unknown[]>,
      { search?: string; status?: string; isCentral?: string } | void
    >({
      query: (params) => {
        const sp = new URLSearchParams();
        if (params?.search) sp.set("search", params.search);
        if (params?.status) sp.set("status", params.status);
        if (params?.isCentral) sp.set("isCentral", params.isCentral);
        const qs = sp.toString();
        return qs ? `/warehouses?${qs}` : "/warehouses";
      },
      providesTags: ["Warehouse"],
    }),
    createWarehouse: builder.mutation<ApiEnvelope<unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: "/warehouses",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Warehouse"],
    }),
    updateWarehouse: builder.mutation<
      ApiEnvelope<unknown>,
      { id: string; body: Record<string, unknown> }
    >({
      query: ({ id, body }) => ({
        url: `/warehouses/${id}`,
        method: "PUT",
        body,
      }),
      invalidatesTags: ["Warehouse"],
    }),
    deleteWarehouse: builder.mutation<ApiEnvelope<unknown>, string>({
      query: (id) => ({
        url: `/warehouses/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: ["Warehouse"],
    }),
    uploadGrnDocument: builder.mutation<
      ApiEnvelope<unknown>,
      { id: string; formData: FormData }
    >({
      query: ({ id, formData }) => ({
        url: `/grn/${id}/upload`,
        method: "POST",
        body: formData,
      }),
      invalidatesTags: (_r, _e, { id }) => [{ type: "Grn", id }, "Grn"],
    }),
    runGrnOcr: builder.mutation<ApiEnvelope<unknown>, string>({
      query: (id) => ({
        url: `/grn/${id}/ocr`,
        method: "POST",
      }),
      invalidatesTags: (_r, _e, id) => [{ type: "Grn", id }],
    }),
    matchGrnProduct: builder.mutation<ApiEnvelope<unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: "/grn/match-product",
        method: "POST",
        body,
      }),
    }),
    getGrns: builder.query<
      ApiEnvelope<unknown>,
      { status?: string; search?: string } | void
    >({
      query: (params) => {
        const sp = new URLSearchParams();
        if (params?.status) sp.set("status", params.status);
        if (params?.search) sp.set("search", params.search);
        const qs = sp.toString();
        return qs ? `/grn?${qs}` : "/grn";
      },
      providesTags: ["Grn"],
    }),
    getGrnById: builder.query<ApiEnvelope<unknown>, string>({
      query: (id) => `/grn/${id}`,
      providesTags: (_r, _e, id) => [{ type: "Grn", id }],
    }),
    createGrn: builder.mutation<ApiEnvelope<unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: "/grn",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Grn"],
    }),
    updateGrn: builder.mutation<
      ApiEnvelope<unknown>,
      { id: string; body: Record<string, unknown> }
    >({
      query: ({ id, body }) => ({
        url: `/grn/${id}`,
        method: "PUT",
        body,
      }),
      invalidatesTags: (_r, _e, { id }) => [{ type: "Grn", id }, "Grn"],
    }),
    confirmGrn: builder.mutation<
      ApiEnvelope<unknown>,
      string | { id: string; idempotencyKey?: string }
    >({
      query: (arg) => {
        const id = typeof arg === "string" ? arg : arg.id;
        const body = typeof arg === "string" ? {} : { idempotencyKey: arg.idempotencyKey };
        return {
          url: `/grn/${id}/confirm`,
          method: "POST",
          body,
        };
      },
      invalidatesTags: ["Grn", "Inventory", { type: "Product", id: "LIST" }],
    }),
    cancelGrn: builder.mutation<ApiEnvelope<unknown>, { id: string; reason?: string }>({
      query: ({ id, reason }) => ({
        url: `/grn/${id}/cancel`,
        method: "POST",
        body: { reason },
      }),
      invalidatesTags: ["Grn"],
    }),
  }),
});

export const {
  useGetInventoryQuery,
  useAdjustInventoryMutation,
  useTransferInventoryMutation,
  useRecordDamageMutation,
  useGetWarehousesQuery,
  useCreateWarehouseMutation,
  useUpdateWarehouseMutation,
  useDeleteWarehouseMutation,
  useUploadGrnDocumentMutation,
  useRunGrnOcrMutation,
  useMatchGrnProductMutation,
  useGetGrnsQuery,
  useGetGrnByIdQuery,
  useCreateGrnMutation,
  useUpdateGrnMutation,
  useConfirmGrnMutation,
  useCancelGrnMutation,
} = inventoryApi;
