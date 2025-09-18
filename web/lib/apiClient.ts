"use client";

import axios, {
  AxiosError,
  AxiosHeaders,
  AxiosInstance,
  AxiosRequestConfig,
  InternalAxiosRequestConfig,
} from "axios";

import { appStore } from "./store";

const DEFAULT_TIMEOUT_MS = 15000;
const unauthorizedHandlers = new Set<() => void>();
let authToken: string | null = null;

const trimTrailingSlash = (url: string) => url.replace(/\/+$/, "");

export const getApiBaseUrl = (): string => {
  const raw =
    process.env.NEXT_PUBLIC_API_BASE_URL ??
    process.env.NEXT_PUBLIC_API_INTERNAL_URL ??
    "http://localhost:3000";

  return trimTrailingSlash(raw);
};

const buildAxiosConfig = (config?: AxiosRequestConfig): AxiosRequestConfig => ({
  baseURL: getApiBaseUrl(),
  withCredentials: true,
  timeout: DEFAULT_TIMEOUT_MS,
  ...config,
});

const attachAuthHeader = (
  request: InternalAxiosRequestConfig,
): InternalAxiosRequestConfig => {
  if (authToken) {
    const headers = AxiosHeaders.from(request.headers ?? {});
    headers.set("Authorization", `Bearer ${authToken}`);
    request.headers = headers;
  }

  return request;
};

const handleErrorResponse = (error: AxiosError) => {
  if (error.response?.status === 401) {
    appStore.getState().setSessionExpired(true);

    unauthorizedHandlers.forEach((handler) => {
      try {
        handler();
      } catch (handlerError) {
        console.error("Ошибка обработчика 401", handlerError);
      }
    });
  }

  return Promise.reject(error);
};

export const createApiClient = (config?: AxiosRequestConfig): AxiosInstance => {
  const instance = axios.create(buildAxiosConfig(config));

  instance.interceptors.request.use(attachAuthHeader);
  instance.interceptors.response.use((response) => response, handleErrorResponse);

  return instance;
};

export const apiClient = createApiClient();

export const setAuthToken = (token?: string | null) => {
  authToken = token ?? null;

  if (token) {
    appStore.getState().setSessionExpired(false);
  }
};

export const clearAuthToken = () => {
  authToken = null;
};

export const onUnauthorized = (handler: () => void) => {
  unauthorizedHandlers.add(handler);

  return () => unauthorizedHandlers.delete(handler);
};

export type GeneratedOpenApiConfig = {
  BASE: string;
  WITH_CREDENTIALS: boolean;
  CREDENTIALS: RequestCredentials;
  TOKEN?: string | (() => string | undefined | Promise<string | undefined>) | undefined;
  HEADERS?:
    | Record<string, string>
    | (() => Record<string, string> | Promise<Record<string, string>>)
    | undefined;
};

export const configureGeneratedClient = (openApi: GeneratedOpenApiConfig) => {
  openApi.BASE = getApiBaseUrl();
  openApi.WITH_CREDENTIALS = true;
  openApi.CREDENTIALS = "include";
  openApi.TOKEN = async () => authToken ?? undefined;
  openApi.HEADERS = async () => {
    if (authToken) {
      return { Authorization: `Bearer ${authToken}` };
    }

    return {} as Record<string, string>;
  };
};

export const resetApiClientDefaults = (config?: AxiosRequestConfig) => {
  Object.assign(apiClient.defaults, buildAxiosConfig(config));
};
