"use client";

import { MutationCache, QueryCache, QueryClient, QueryClientConfig } from "@tanstack/react-query";

import { onUnauthorized } from "./apiClient";

const defaultQueryOptions: QueryClientConfig["defaultOptions"] = {
  queries: {
    staleTime: 60_000,
    gcTime: 5 * 60_000,
    retry: 2,
    refetchOnWindowFocus: false,
    refetchOnReconnect: true,
    refetchOnMount: false,
  },
  mutations: {
    retry: 0,
  },
};

const createClientInstance = () =>
  new QueryClient({
    defaultOptions: defaultQueryOptions,
    queryCache: new QueryCache(),
    mutationCache: new MutationCache(),
  });

let browserQueryClient: QueryClient | null = null;
let unauthorizedUnsubscribe: (() => void) | null = null;

export const getQueryClient = () => {
  if (typeof window === "undefined") {
    return createClientInstance();
  }

  if (!browserQueryClient) {
    browserQueryClient = createClientInstance();
    unauthorizedUnsubscribe = onUnauthorized(() => {
      browserQueryClient?.clear();
    });
  }

  return browserQueryClient;
};

export const resetQueryClient = () => {
  if (browserQueryClient) {
    browserQueryClient.clear();
    unauthorizedUnsubscribe?.();
    unauthorizedUnsubscribe = onUnauthorized(() => {
      browserQueryClient?.clear();
    });
  }
};

export const createQueryClient = createClientInstance;
