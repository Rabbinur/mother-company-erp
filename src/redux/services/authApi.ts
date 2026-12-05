import { baseApi } from "./baseApi";

export interface ErpUserDTO {
  userId: string;
  businessId?: string;
  dealershipId?: string;
  email: string;
  name: string;
  role: string;
  permissions?: string[];
}

export interface ApiEnvelope<T> {
  success: boolean;
  message?: string;
  data: T;
  meta?: {
    page?: number;
    limit?: number;
    total?: number;
    totalPages?: number;
  };
}

export const authApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    login: builder.mutation<
      ApiEnvelope<{ user: ErpUserDTO }>,
      { email: string; password: string }
    >({
      query: (body) => ({
        url: "/auth/login",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Auth"],
    }),
    logout: builder.mutation<ApiEnvelope<null>, void>({
      query: () => ({
        url: "/auth/logout",
        method: "POST",
      }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled;
        } finally {
          dispatch(baseApi.util.resetApiState());
        }
      },
    }),
    getMe: builder.query<ApiEnvelope<{ user: ErpUserDTO } | ErpUserDTO>, void>({
      query: () => "/auth/me",
      providesTags: ["Auth"],
    }),
    initializeSetup: builder.mutation<
      ApiEnvelope<unknown>,
      { name: string; email: string; password: string }
    >({
      query: (body) => ({
        url: "/auth/setup",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Auth"],
    }),
  }),
});

export const {
  useLoginMutation,
  useLogoutMutation,
  useGetMeQuery,
  useInitializeSetupMutation,
} = authApi;
