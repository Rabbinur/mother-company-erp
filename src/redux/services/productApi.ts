import { baseApi } from "./baseApi";
import type { ApiEnvelope } from "./authApi";
import type { ProductItem } from "@/components/products/ProductTable";

export interface CategoryDTO {
  _id: string;
  name: string;
  slug?: string;
  description?: string;
  status?: string;
}

export interface ProductsQueryParams {
  search?: string;
  categoryId?: string;
  brandId?: string;
  principalCompanyId?: string;
  status?: string;
  page?: number;
  limit?: number;
}

export const productApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getProducts: builder.query<ApiEnvelope<ProductItem[]>, ProductsQueryParams | void>({
      query: (params) => {
        const sp = new URLSearchParams();
        if (params?.search) sp.set("search", params.search);
        if (params?.categoryId) sp.set("categoryId", params.categoryId);
        if (params?.brandId) sp.set("brandId", params.brandId);
        if (params?.principalCompanyId) sp.set("principalCompanyId", params.principalCompanyId);
        if (params?.status) sp.set("status", params.status);
        if (params?.page) sp.set("page", String(params.page));
        if (params?.limit) sp.set("limit", String(params.limit));
        const qs = sp.toString();
        return qs ? `/products?${qs}` : "/products";
      },
      providesTags: (result) =>
        result?.data
          ? [
              ...result.data.map((p) => ({ type: "Product" as const, id: p._id })),
              { type: "Product", id: "LIST" },
            ]
          : [{ type: "Product", id: "LIST" }],
    }),
    getProductById: builder.query<ApiEnvelope<ProductItem>, string>({
      query: (id) => `/products/${id}`,
      providesTags: (_res, _err, id) => [{ type: "Product", id }],
    }),
    createProduct: builder.mutation<ApiEnvelope<ProductItem>, Record<string, unknown>>({
      query: (body) => ({
        url: "/products",
        method: "POST",
        body,
      }),
      invalidatesTags: [{ type: "Product", id: "LIST" }, "Inventory"],
    }),
    updateProduct: builder.mutation<
      ApiEnvelope<ProductItem>,
      { id: string; body: Record<string, unknown> }
    >({
      query: ({ id, body }) => ({
        url: `/products/${id}`,
        method: "PUT",
        body,
      }),
      invalidatesTags: (_res, _err, { id }) => [
        { type: "Product", id },
        { type: "Product", id: "LIST" },
      ],
    }),
    getCategories: builder.query<ApiEnvelope<CategoryDTO[]>, void>({
      query: () => "/categories",
      providesTags: [{ type: "Category", id: "LIST" }],
    }),
    createCategory: builder.mutation<ApiEnvelope<CategoryDTO>, Record<string, unknown>>({
      query: (body) => ({
        url: "/categories",
        method: "POST",
        body,
      }),
      invalidatesTags: [{ type: "Category", id: "LIST" }],
    }),
    updateCategory: builder.mutation<
      ApiEnvelope<CategoryDTO>,
      { id: string; body: Record<string, unknown> }
    >({
      query: ({ id, body }) => ({
        url: `/categories`,
        method: "PUT",
        body: { id, ...body },
      }),
      invalidatesTags: [{ type: "Category", id: "LIST" }, { type: "Product", id: "LIST" }],
    }),
    getBrands: builder.query<ApiEnvelope<Array<{ _id: string; name: string }>>, void>({
      query: () => "/brands",
      providesTags: [{ type: "Brand", id: "LIST" }],
    }),
    createBrand: builder.mutation<ApiEnvelope<unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: "/brands",
        method: "POST",
        body,
      }),
      invalidatesTags: [{ type: "Brand", id: "LIST" }],
    }),
    getPricing: builder.query<ApiEnvelope<unknown>, { productId?: string; variantId?: string; dealershipId?: string; history?: boolean } | void>({
      query: (params) => {
        const sp = new URLSearchParams();
        if (params?.productId) sp.set("productId", params.productId);
        if (params?.variantId) sp.set("variantId", params.variantId);
        if (params?.dealershipId) sp.set("dealershipId", params.dealershipId);
        if (params?.history) sp.set("history", "true");
        const qs = sp.toString();
        return qs ? `/pricing?${qs}` : "/pricing";
      },
      providesTags: ["Pricing"],
    }),
    updatePricing: builder.mutation<ApiEnvelope<unknown>, Record<string, unknown>>({
      query: (body) => ({
        url: "/pricing",
        method: "PUT",
        body,
      }),
      invalidatesTags: ["Pricing", { type: "Product", id: "LIST" }],
    }),
  }),
});

export const {
  useGetProductsQuery,
  useGetProductByIdQuery,
  useCreateProductMutation,
  useUpdateProductMutation,
  useGetCategoriesQuery,
  useCreateCategoryMutation,
  useUpdateCategoryMutation,
  useGetBrandsQuery,
  useCreateBrandMutation,
  useGetPricingQuery,
  useUpdatePricingMutation,
} = productApi;
