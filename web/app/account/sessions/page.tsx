"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AxiosError } from "axios";
import { useTranslation } from "react-i18next";

import { apiClient, clearAuthToken } from "../../../lib/apiClient";
import { clearSessionCookies, LOGIN_PAGE_PATH } from "../../../lib/auth";
import { resetQueryClient } from "../../../lib/query";
import { useLanguage } from "../../../app/providers";

type SessionItem = {
  id: string;
  userAgent: string | null;
  ip: string | null;
  createdAt: string;
  lastUsedAt: string;
  current: boolean;
};

type ErrorPayload = {
  messageRu?: string;
  messageKk?: string;
  errorCode?: string;
};

const isAxiosError = (error: unknown): error is AxiosError<ErrorPayload> => {
  return typeof error === "object" && error !== null && "isAxiosError" in error;
};

const truncate = (value: string, limit = 80) => {
  if (value.length <= limit) {
    return value;
  }

  return `${value.slice(0, limit - 1)}…`;
};

const buttonBaseClasses =
  "inline-flex items-center justify-center gap-2 rounded-md font-medium transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-60";
const buttonSecondaryClasses =
  "border border-border bg-white text-text-secondary hover:text-text-primary hover:border-primary focus-visible:outline-primary";
const buttonDangerClasses = "bg-danger text-white hover:bg-danger-emphasis focus-visible:outline-danger";
const buttonGhostClasses = "text-text-secondary hover:text-text-primary";
const spinnerClasses = "inline-flex h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent";

export default function SessionsPage(): JSX.Element {
  const router = useRouter();
  const { language } = useLanguage();
  const { t } = useTranslation();

  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isLogoutAllLoading, setIsLogoutAllLoading] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const locale = language === "kz" ? "kk-KZ" : "ru-RU";

  const dateFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        dateStyle: "medium",
        timeStyle: "short",
      }),
    [locale],
  );

  const extractError = useCallback(
    (error: unknown) => {
      if (isAxiosError(error)) {
        const data = error.response?.data;
        if (language === "kz") {
          return data?.messageKk ?? data?.messageRu ?? t("account.sessions.errors.generic");
        }
        return data?.messageRu ?? data?.messageKk ?? t("account.sessions.errors.generic");
      }

      return t("account.sessions.errors.generic");
    },
    [language, t],
  );

  const fetchSessions = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const response = await apiClient.get<SessionItem[]>("/v1/auth/sessions");
      setSessions(response.data);
    } catch (error) {
      setErrorMessage(extractError(error));
      setSessions([]);
    } finally {
      setIsLoading(false);
    }
  }, [extractError]);

  const handleRedirectToLogin = useCallback(() => {
    clearAuthToken();
    clearSessionCookies();
    resetQueryClient();
    router.replace(LOGIN_PAGE_PATH);
    router.refresh();
  }, [router]);

  const handleRevoke = useCallback(
    async (sessionId: string) => {
      setRevokingId(sessionId);
      setErrorMessage(null);

      try {
        const target = sessions.find((item) => item.id === sessionId);
        await apiClient.delete(`/v1/auth/sessions/${sessionId}`);

        if (target?.current) {
          handleRedirectToLogin();
          return;
        }

        await fetchSessions();
      } catch (error) {
        setErrorMessage(extractError(error));
      } finally {
        setRevokingId(null);
      }
    },
    [extractError, fetchSessions, handleRedirectToLogin, sessions],
  );

  const handleLogoutAll = useCallback(async () => {
    setIsLogoutAllLoading(true);
    setErrorMessage(null);

    try {
      await apiClient.delete("/v1/auth/sessions");
      handleRedirectToLogin();
    } catch (error) {
      setErrorMessage(extractError(error));
    } finally {
      setIsLogoutAllLoading(false);
    }
  }, [extractError, handleRedirectToLogin]);

  useEffect(() => {
    void fetchSessions();
  }, [fetchSessions]);

  return (
    <main className="px-4 py-12">
      <div className="mx-auto flex w-full max-w-content-lg flex-col gap-6">
        <header className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold text-text-primary">{t("account.sessions.title")}</h1>
          <p className="text-sm text-text-secondary">{t("account.sessions.subtitle")}</p>
        </header>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className={`${buttonBaseClasses} ${buttonSecondaryClasses} h-10 px-5 text-sm`}
            onClick={() => void fetchSessions()}
            disabled={isLoading || isLogoutAllLoading}
          >
            {t("account.sessions.actions.refresh")}
          </button>
          <button
            type="button"
            className={`${buttonBaseClasses} ${buttonDangerClasses} h-10 px-5 text-sm`}
            onClick={() => void handleLogoutAll()}
            disabled={sessions.length === 0 || isLoading || isLogoutAllLoading}
          >
            {isLogoutAllLoading ? <span className={spinnerClasses} aria-hidden /> : null}
            <span className={isLogoutAllLoading ? "opacity-0" : ""}>{t("account.sessions.actions.logoutAll")}</span>
          </button>
        </div>

        {errorMessage ? (
          <div className="rounded-lg border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
            {errorMessage}
          </div>
        ) : null}

        {isLoading ? (
          <div className="rounded-lg border border-border-subtle bg-white px-6 py-10 text-center text-sm text-text-muted shadow-sm">
            {t("account.sessions.loading")}
          </div>
        ) : sessions.length === 0 ? (
          <div className="rounded-lg border border-border-subtle bg-white px-6 py-10 text-center text-sm text-text-muted shadow-sm">
            {t("account.sessions.empty")}
          </div>
        ) : (
          <ul className="flex flex-col gap-4">
            {sessions.map((session) => {
              const formattedLastUsed = dateFormatter.format(new Date(session.lastUsedAt));
              const formattedCreated = dateFormatter.format(new Date(session.createdAt));
              const userAgent = session.userAgent ? truncate(session.userAgent) : t("account.sessions.unknownAgent");
              const ip = session.ip ?? t("account.sessions.unknownIp");

              return (
                <li
                  key={session.id}
                  className="flex flex-col gap-4 rounded-2xl border border-border-subtle bg-white px-6 py-5 shadow-sm sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-text-primary">{userAgent}</span>
                      {session.current ? (
                        <span className="chip bg-primary-muted text-xs font-semibold text-primary-emphasis">
                          {t("account.sessions.currentBadge")}
                        </span>
                      ) : null}
                    </div>
                    <dl className="grid gap-1 text-xs text-text-muted sm:grid-cols-2">
                      <div className="flex gap-2">
                        <dt className="font-medium text-text-secondary">{t("account.sessions.labels.lastUsed")}:</dt>
                        <dd>{formattedLastUsed}</dd>
                      </div>
                      <div className="flex gap-2">
                        <dt className="font-medium text-text-secondary">{t("account.sessions.labels.createdAt")}:</dt>
                        <dd>{formattedCreated}</dd>
                      </div>
                      <div className="flex gap-2">
                        <dt className="font-medium text-text-secondary">IP:</dt>
                        <dd>{ip}</dd>
                      </div>
                    </dl>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      className={`${buttonBaseClasses} ${buttonGhostClasses} h-10 px-4 text-sm`}
                      onClick={() => void handleRevoke(session.id)}
                      disabled={revokingId === session.id}
                    >
                      {revokingId === session.id ? <span className={spinnerClasses} aria-hidden /> : null}
                      <span className={revokingId === session.id ? "opacity-0" : ""}>
                        {session.current
                          ? t("account.sessions.actions.logoutCurrent")
                          : t("account.sessions.actions.logoutDevice")}
                      </span>
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </main>
  );
}
