import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";

export const ERP_TAG_TYPES = [
  "Auth",
  "Business",
  "Dealership",
  "Staff",
  "PrincipalCompany",
  "User",
  "Product",
  "Category",
  "Brand",
  "Pricing",
  "Inventory",
  "Warehouse",
  "Grn",
  "Order",
  "SalesOrder",
  "Customer",
  "Vendor",
  "Supplier",
  "PurchaseOrder",
  "Purchase",
  "Payment",
  "Expense",
  "Account",
  "Journal",
  "Delivery",
  "Dispatch",
  "Return",
  "Claim",
  "Automation",
  "AuditLog",
  "Dashboard",
  "Analytics",
  "Report",
  "Integration",
  "Notification",
] as const;

export type ErpTagType = (typeof ERP_TAG_TYPES)[number];

/**
 * Shared RTK Query base API for Mother Company ERP.
 * All domain API modules inject endpoints into this single instance.
 */
export const baseApi = createApi({
  reducerPath: "erpApi",
  baseQuery: fetchBaseQuery({
    baseUrl: typeof window !== "undefined" ? "/api/v1" : "http://localhost/api/v1",
    credentials: "include",
    timeout: 30000,
    prepareHeaders: (headers, { arg }) => {
      const isFormData =
        typeof arg === "object" &&
        arg !== null &&
        "body" in arg &&
        typeof FormData !== "undefined" &&
        (arg as { body?: unknown }).body instanceof FormData;

      if (!isFormData && !headers.has("Content-Type")) {
        headers.set("Content-Type", "application/json");
      }
      return headers;
    },
  }),
  tagTypes: ERP_TAG_TYPES,
  endpoints: () => ({}),
});
