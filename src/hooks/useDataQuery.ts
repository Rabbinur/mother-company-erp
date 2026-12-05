"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useGenericQueryQuery } from "@/redux/services/operationsApi";

export interface UseDataQueryOptions<T> {
  url: string;
  initialParams?: Record<string, string | number>;
  onSuccess?: (data: T[]) => void;
  onError?: (err: Error) => void;
}

export interface UseDataQueryResult<T> {
  data: T[];
  loading: boolean;
  error: string | null;
  page: number;
  totalPages: number;
  total: number;
  setPage: (p: number) => void;
  setParams: React.Dispatch<React.SetStateAction<Record<string, string | number>>>;
  params: Record<string, string | number>;
  refetch: () => Promise<void>;
}

/**
 * Reusable Data Query Hook backed by RTK Query (shared cache, deduplication & auth).
 */
export function useDataQuery<T>({
  url,
  initialParams = {},
  onSuccess,
  onError,
}: UseDataQueryOptions<T>): UseDataQueryResult<T> {
  const [page, setPage] = useState<number>(1);
  const [params, setParams] = useState<Record<string, string | number>>(initialParams);

  const queryArgs = useMemo(
    () => ({
      url,
      params: { page, ...params },
    }),
    [url, page, params]
  );

  const { data: response, isLoading, isFetching, isError, error: rtkError, refetch: rtkRefetch } =
    useGenericQueryQuery(queryArgs);

  const items = useMemo(() => ((response?.data as T[] | undefined) || []), [response]);
  const totalPages = response?.meta?.totalPages || 1;
  const total = response?.meta?.total || items.length;
  const errorMessage = isError
    ? (rtkError as { data?: { message?: string } })?.data?.message || "Failed to fetch data"
    : response && response.success === false
    ? response.message || "Failed to fetch data"
    : null;

  useEffect(() => {
    if (response?.success && onSuccess) {
      onSuccess(items);
    }
  }, [response, items, onSuccess]);

  useEffect(() => {
    if (errorMessage && onError) {
      onError(new Error(errorMessage));
    }
  }, [errorMessage, onError]);

  const refetch = useCallback(async () => {
    await rtkRefetch();
  }, [rtkRefetch]);

  return {
    data: items,
    loading: isLoading || isFetching,
    error: errorMessage,
    page,
    totalPages,
    total,
    setPage,
    setParams,
    params,
    refetch,
  };
}
