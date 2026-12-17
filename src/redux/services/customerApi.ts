import { baseApi } from "./baseApi";
import type { ApiEnvelope } from "./authApi";

export const customerApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getCustomers: builder.query<ApiEnvelope<unknown[]>, { search?: string; page?: number } | void>({
      query: (params) => {
        const sp = new URLSearchParams();
        if (params?.search) sp.set("search", params.search);
        if (params?.page) sp.set("page", String(params.page));
        const qs = sp.toString();
        return qs ? `/customers?${qs}` : "/customers";
      },
      providesTags: ["Customer"],
    }),
    getCustomerProfile: builder.query<ApiEnvelope<unknown>, string>({
      query: (id) => `/customers/${id}/profile`,
      providesTags: (_r, _e, id) => [{ type: "Customer", id }],
    }),
    createCustomer: builder.mutation<ApiEnvelope<unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: "/customers",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Customer"],
    }),
    getFieldSalesCustomerAccount: builder.query<
      ApiEnvelope<unknown>,
      string | { id: string; dealershipId?: string }
    >({
      query: (arg) => {
        if (typeof arg === "string") return `/sales/customers/${arg}/account`;
        const qs = arg.dealershipId ? `?dealershipId=${encodeURIComponent(arg.dealershipId)}` : "";
        return `/sales/customers/${arg.id}/account${qs}`;
      },
      providesTags: (_r, _e, arg) => [{ type: "Customer", id: typeof arg === "string" ? arg : arg.id }],
    }),
    getDealerships: builder.query<
      ApiEnvelope<unknown[]>,
      { search?: string; status?: string; principalCompanyId?: string; limit?: number } | void
    >({
      query: (params) => {
        const sp = new URLSearchParams();
        if (params?.search) sp.set("search", params.search);
        if (params?.status) sp.set("status", params.status);
        if (params?.principalCompanyId) sp.set("principalCompanyId", params.principalCompanyId);
        if (params?.limit) sp.set("limit", String(params.limit));
        const qs = sp.toString();
        return qs ? `/dealerships?${qs}` : "/dealerships";
      },
      providesTags: ["Dealership"],
    }),
    createDealership: builder.mutation<ApiEnvelope<unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: "/dealerships",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Dealership"],
    }),
    updateDealership: builder.mutation<
      ApiEnvelope<unknown>,
      { id: string; body: Record<string, unknown> }
    >({
      query: ({ id, body }) => ({
        url: `/dealerships/${id}`,
        method: "PUT",
        body,
      }),
      invalidatesTags: ["Dealership"],
    }),
    deleteDealership: builder.mutation<ApiEnvelope<unknown>, string>({
      query: (id) => ({
        url: `/dealerships/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: ["Dealership"],
    }),
    getDealershipStaff: builder.query<
      ApiEnvelope<unknown[]>,
      { dealershipId?: string; role?: string; status?: string } | void
    >({
      query: (params) => {
        const sp = new URLSearchParams();
        if (params?.dealershipId) sp.set("dealershipId", params.dealershipId);
        if (params?.role) sp.set("role", params.role);
        if (params?.status) sp.set("status", params.status);
        const qs = sp.toString();
        return qs ? `/dealership-memberships?${qs}` : "/dealership-memberships";
      },
      providesTags: ["Staff"],
    }),
    createDealershipStaff: builder.mutation<ApiEnvelope<unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: "/dealership-memberships",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Staff"],
    }),
    updateDealershipStaff: builder.mutation<
      ApiEnvelope<unknown>,
      { id: string; body: Record<string, unknown> }
    >({
      query: ({ id, body }) => ({
        url: `/dealership-memberships/${id}`,
        method: "PUT",
        body,
      }),
      invalidatesTags: ["Staff"],
    }),
    deleteDealershipStaff: builder.mutation<ApiEnvelope<unknown>, string>({
      query: (id) => ({
        url: `/dealership-memberships/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: ["Staff"],
    }),
    getPrincipalCompanies: builder.query<
      ApiEnvelope<unknown[]>,
      { search?: string; status?: string; limit?: number } | void
    >({
      query: (params) => {
        const sp = new URLSearchParams();
        if (params?.search) sp.set("search", params.search);
        if (params?.status) sp.set("status", params.status);
        if (params?.limit) sp.set("limit", String(params.limit));
        const qs = sp.toString();
        return qs ? `/principal-companies?${qs}` : "/principal-companies";
      },
      providesTags: ["PrincipalCompany"],
    }),
    createPrincipalCompany: builder.mutation<ApiEnvelope<unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: "/principal-companies",
        method: "POST",
        body,
      }),
      invalidatesTags: ["PrincipalCompany"],
    }),
    updatePrincipalCompany: builder.mutation<
      ApiEnvelope<unknown>,
      { id: string; body: Record<string, unknown> }
    >({
      query: ({ id, body }) => ({
        url: `/principal-companies/${id}`,
        method: "PUT",
        body,
      }),
      invalidatesTags: ["PrincipalCompany"],
    }),
    deletePrincipalCompany: builder.mutation<ApiEnvelope<unknown>, string>({
      query: (id) => ({
        url: `/principal-companies/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: ["PrincipalCompany"],
    }),
    getBusiness: builder.query<ApiEnvelope<unknown>, void>({
      query: () => "/business",
      providesTags: ["Business"],
    }),
    updateBusiness: builder.mutation<ApiEnvelope<unknown>, Record<string, unknown>>({
      query: ({ businessId, ...body }) => ({
        url: businessId ? `/business?businessId=${encodeURIComponent(String(businessId))}` : "/business",
        method: "PUT",
        body,
      }),
      invalidatesTags: ["Business"],
    }),
    createBusiness: builder.mutation<ApiEnvelope<unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: "/business",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Business", "Auth"],
    }),
    getUsers: builder.query<ApiEnvelope<unknown[]>, { search?: string } | void>({
      query: (params) =>
        params?.search ? `/users?search=${encodeURIComponent(params.search)}` : "/users",
      providesTags: ["User"],
    }),
    createUser: builder.mutation<ApiEnvelope<unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: "/users",
        method: "POST",
        body,
      }),
      invalidatesTags: ["User"],
    }),
    updateUser: builder.mutation<
      ApiEnvelope<unknown>,
      { id: string; body: Record<string, unknown> }
    >({
      query: ({ id, body }) => ({
        url: `/users/${id}`,
        method: "PUT",
        body,
      }),
      invalidatesTags: ["User"],
    }),
    getRoles: builder.query<ApiEnvelope<unknown[]>, void>({
      query: () => "/roles",
      providesTags: ["User"],
    }),
    getFieldSalesCustomer: builder.query<
      ApiEnvelope<unknown>,
      { customerId: string; dealershipId: string }
    >({
      query: ({ customerId, dealershipId }) =>
        `/integrations/field-sales/customers/${customerId}?dealershipId=${encodeURIComponent(dealershipId)}`,
      providesTags: (_r, _e, { customerId }) => [{ type: "Customer", id: customerId }],
    }),
    createFieldSalesCollection: builder.mutation<ApiEnvelope<unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: "/integrations/field-sales/collections",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Customer", "Payment", "Account"],
    }),
  }),
});

export const {
  useGetCustomersQuery,
  useGetCustomerProfileQuery,
  useCreateCustomerMutation,
  useGetFieldSalesCustomerAccountQuery,
  useGetDealershipsQuery,
  useCreateDealershipMutation,
  useUpdateDealershipMutation,
  useDeleteDealershipMutation,
  useGetDealershipStaffQuery,
  useCreateDealershipStaffMutation,
  useUpdateDealershipStaffMutation,
  useDeleteDealershipStaffMutation,
  useGetPrincipalCompaniesQuery,
  useCreatePrincipalCompanyMutation,
  useUpdatePrincipalCompanyMutation,
  useDeletePrincipalCompanyMutation,
  useGetBusinessQuery,
  useUpdateBusinessMutation,
  useCreateBusinessMutation,
  useGetUsersQuery,
  useCreateUserMutation,
  useUpdateUserMutation,
  useGetRolesQuery,
  useGetFieldSalesCustomerQuery,
  useCreateFieldSalesCollectionMutation,
} = customerApi;
