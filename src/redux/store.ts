import {
  configureStore,
  isFulfilled,
  isRejectedWithValue,
  type Middleware,
} from "@reduxjs/toolkit";
import { toast } from "sonner";
import { baseApi } from "./services/baseApi";

const SILENT_ENDPOINTS = new Set(["login", "logout"]);

const rtkMutationToastMiddleware: Middleware = () => (next) => (action) => {
  const result = next(action);

  if (typeof window === "undefined") {
    return result;
  }

  const meta = (action as { meta?: { arg?: { type?: string; endpointName?: string } } })?.meta;
  const isMutation = meta?.arg?.type === "mutation";
  const endpointName = meta?.arg?.endpointName || "";

  if (!isMutation || SILENT_ENDPOINTS.has(endpointName)) {
    return result;
  }

  if (isFulfilled(action)) {
    const payload = action.payload as { success?: boolean; message?: string } | undefined;
    if (payload && payload.success !== false) {
      toast.success(payload.message || "Saved successfully");
    }
  } else if (isRejectedWithValue(action)) {
    const payload = action.payload as
      | { data?: { message?: string; error?: string }; error?: string }
      | undefined;
    const msg =
      payload?.data?.message || payload?.data?.error || payload?.error || "Operation failed";
    toast.error(msg);
  }

  return result;
};

export const makeStore = () =>
  configureStore({
    reducer: {
      [baseApi.reducerPath]: baseApi.reducer,
    },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware().concat(baseApi.middleware, rtkMutationToastMiddleware),
  });

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore["getState"]>;
export type AppDispatch = AppStore["dispatch"];
