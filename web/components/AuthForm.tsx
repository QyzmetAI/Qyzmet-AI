"use client";

import { useCallback, useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AxiosError } from "axios";
import { useTranslation } from "react-i18next";

import { apiClient, setAuthToken } from "../lib/apiClient";
import { DEFAULT_AUTH_HOME_PATH, persistSessionCookies } from "../lib/auth";
import { resetQueryClient } from "../lib/query";
import { useLanguage } from "../app/providers";

type AuthMethod = "password" | "ecp" | "aitu";

type MethodOption = {
  id: AuthMethod;
  labelKey: string;
  descriptionKey: string;
};

const METHOD_OPTIONS: MethodOption[] = [
  { id: "password", labelKey: "auth.methods.password", descriptionKey: "auth.descriptions.password" },
  { id: "ecp", labelKey: "auth.methods.ecp", descriptionKey: "auth.descriptions.ecp" },
  { id: "aitu", labelKey: "auth.methods.aitu", descriptionKey: "auth.descriptions.aitu" },
];

interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  sessionId: string;
}

interface ErrorPayload {
  messageRu?: string;
  messageKk?: string;
  errorCode?: string;
}

const isAxiosError = (error: unknown): error is AxiosError<ErrorPayload> => {
  return typeof error === "object" && error !== null && "isAxiosError" in error;
};

const buttonBaseClasses =
  "inline-flex items-center justify-center gap-2 rounded-md font-medium transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-60";
const buttonPrimaryClasses =
  "bg-primary text-white hover:bg-primary-emphasis focus-visible:outline-primary disabled:bg-primary-muted";
const buttonGhostClasses =
  "bg-transparent text-text-secondary hover:text-text-primary";

const inputBaseClasses =
  "w-full rounded-md border border-border bg-white px-4 py-2.5 text-base text-text-primary shadow-xs placeholder:text-text-muted transition duration-150 focus:border-primary focus:ring-4 focus:ring-primary-muted/60 disabled:cursor-not-allowed disabled:bg-surface-subtle disabled:text-text-disabled";

function TextField(props: {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  type?: string;
  autoComplete?: string;
  description?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  maxLength?: number;
}) {
  const { id, label, placeholder, value, onChange, type = "text", autoComplete, description, inputMode, maxLength } =
    props;

  return (
    <label className="flex flex-col gap-1 text-sm text-text-secondary" htmlFor={id}>
      <span className="font-medium text-text-primary">{label}</span>
      <input
        id={id}
        name={id}
        type={type}
        autoComplete={autoComplete}
        className={inputBaseClasses}
        placeholder={placeholder}
        value={value}
        onChange={onChange}
        inputMode={inputMode}
        maxLength={maxLength}
      />
      {description ? <span className="text-xs text-text-muted">{description}</span> : null}
    </label>
  );
}

export function AuthForm(): JSX.Element {
  const router = useRouter();
  const { language } = useLanguage();
  const { t } = useTranslation();

  const [method, setMethod] = useState<AuthMethod>("password");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [iin, setIin] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const options = useMemo(
    () =>
      METHOD_OPTIONS.map((option) => ({
        id: option.id,
        label: t(option.labelKey),
        description: t(option.descriptionKey),
      })),
    [t],
  );

  const resetFeedback = useCallback(() => {
    setErrorMessage(null);
    setSuccessMessage(null);
  }, []);

  const extractError = useCallback(
    (error: unknown): string => {
      if (isAxiosError(error)) {
        const data = error.response?.data;
        if (language === "kz") {
          return data?.messageKk ?? data?.messageRu ?? t("auth.errors.generic");
        }
        return data?.messageRu ?? data?.messageKk ?? t("auth.errors.generic");
      }

      return t("auth.errors.generic");
    },
    [language, t],
  );

  const handlePasswordSubmit = useCallback(async (): Promise<void> => {
    if (!username.trim() || !password.trim()) {
      throw new Error(t("auth.errors.missingCredentials"));
    }

    const response = await apiClient.post<LoginResponse>("/v1/auth/login", {
      username: username.trim(),
      password,
    });

    setAuthToken(response.data.accessToken);
    persistSessionCookies(response.data.accessToken, response.data.expiresIn, response.data.refreshToken);
    resetQueryClient();
    setSuccessMessage(t("auth.success.password"));
    setTimeout(() => {
      router.replace(DEFAULT_AUTH_HOME_PATH);
      router.refresh();
    }, 300);
  }, [password, router, t, username]);

  const handleIdentitySubmit = useCallback(
    async (mode: "ecp" | "aitu") => {
      if (fullName.trim().length < 3) {
        throw new Error(t("auth.errors.invalidFullName"));
      }

      if (iin.length !== 12) {
        throw new Error(t("auth.errors.invalidIin"));
      }

      const payload = {
        fullName: fullName.trim(),
        iin,
        departmentId: departmentId.trim() ? departmentId.trim() : undefined,
      };

      await apiClient.post(`/v1/auth/${mode}/login`, payload);
      setSuccessMessage(t(`auth.success.${mode}`));
    },
    [departmentId, fullName, iin, t],
  );

  const onSubmit = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      resetFeedback();
      setIsSubmitting(true);

      try {
        if (method === "password") {
          await handlePasswordSubmit();
        } else {
          await handleIdentitySubmit(method);
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : extractError(error);
        setErrorMessage(message);
        setSuccessMessage(null);
      } finally {
        setIsSubmitting(false);
      }
    },
    [extractError, handleIdentitySubmit, handlePasswordSubmit, method, resetFeedback],
  );

  const captchaPlaceholder = useMemo(
    () => (
      <div className="flex h-16 w-full items-center justify-center rounded-md border border-dashed border-border-subtle bg-surface-subtle text-sm text-text-muted">
        {t("auth.captcha.placeholder")}
      </div>
    ),
    [t],
  );

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2 text-center">
        <span className="text-sm font-semibold text-primary">Qyzmet AI</span>
        <h1 className="text-2xl font-semibold text-text-primary">{t("auth.headline")}</h1>
        <p className="text-sm text-text-secondary">{t("auth.subhead")}</p>
      </header>

      <div className="flex items-center justify-between rounded-2xl bg-surface-subtle p-1">
        {options.map((option) => {
          const isActive = option.id === method;
          return (
            <button
              key={option.id}
              type="button"
              className={`flex-1 rounded-2xl px-4 py-3 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                isActive
                  ? "bg-white text-text-primary shadow-sm"
                  : "text-text-secondary hover:text-text-primary"
              }`}
              onClick={() => {
                resetFeedback();
                setMethod(option.id);
              }}
            >
              <span className="block text-base">{option.label}</span>
              <span className="mt-1 block text-xs font-normal text-text-muted">{option.description}</span>
            </button>
          );
        })}
      </div>

      <form className="flex flex-col gap-4" onSubmit={onSubmit} noValidate>
        {method === "password" ? (
          <>
            <TextField
              id="username"
              autoComplete="username"
              label={t("auth.fields.username.label")}
              placeholder={t("auth.fields.username.placeholder")}
              value={username}
              onChange={(event) => setUsername(event.target.value)}
            />
            <TextField
              id="password"
              type="password"
              autoComplete="current-password"
              label={t("auth.fields.password.label")}
              placeholder={t("auth.fields.password.placeholder")}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            {captchaPlaceholder}
          </>
        ) : (
          <>
            <TextField
              id="fullName"
              label={t("auth.fields.fullName.label")}
              placeholder={t("auth.fields.fullName.placeholder")}
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
            />
            <TextField
              id="iin"
              inputMode="numeric"
              maxLength={12}
              label={t("auth.fields.iin.label")}
              placeholder={t("auth.fields.iin.placeholder")}
              value={iin}
              onChange={(event) => {
                const digits = event.target.value.replace(/\D/g, "").slice(0, 12);
                setIin(digits);
              }}
            />
            <TextField
              id="departmentId"
              label={t("auth.fields.departmentId.label")}
              placeholder={t("auth.fields.departmentId.placeholder")}
              value={departmentId}
              onChange={(event) => setDepartmentId(event.target.value)}
              description={t("auth.fields.departmentId.description")}
            />
          </>
        )}

        {errorMessage ? (
          <div className="rounded-lg border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
            {errorMessage}
          </div>
        ) : null}

        {successMessage ? (
          <div className="rounded-lg border border-success/30 bg-success/10 px-4 py-3 text-sm text-success">
            {successMessage}
          </div>
        ) : null}

        <button
          type="submit"
          className={`${buttonBaseClasses} ${buttonPrimaryClasses} h-12 w-full text-base`}
          disabled={isSubmitting}
        >
          {isSubmitting ? (
            <span
              className="inline-flex h-5 w-5 animate-spin rounded-full border-2 border-white/80 border-t-transparent"
              aria-hidden
            />
          ) : null}
          <span className={isSubmitting ? "opacity-0" : ""}>{t(`auth.submit.${method}`)}</span>
        </button>
      </form>

      <footer className="space-y-2 text-center text-xs text-text-muted">
        <p>{t("auth.disclaimer")}</p>
        <p>{t("auth.support")}</p>
      </footer>
    </div>
  );
}
