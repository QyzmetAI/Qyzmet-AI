export type AppRole = "employee" | "supervisor" | "admin";

export interface AuthSession {
  token: string;
  userId: string;
  sessionId: string;
  role: AppRole;
  exp: number;
}

export const ACCESS_TOKEN_COOKIE = "qyzmet_access_token";
export const REFRESH_TOKEN_COOKIE = "qyzmet_refresh_token";
export const LOGIN_PAGE_PATH = "/login";
export const DEFAULT_AUTH_HOME_PATH = "/chats";
export const DEFAULT_REFRESH_TOKEN_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

type CookieReader = {
  get: (name: string) => { value?: string } | undefined;
};

const ROLE_MAP: Record<string, AppRole> = {
  employee: "employee",
  supervisor: "supervisor",
  admin: "admin",
  EMPLOYEE: "employee",
  SUPERVISOR: "supervisor",
  ADMIN: "admin",
};

const ROUTE_RULES: { pattern: RegExp; roles: readonly AppRole[] }[] = [
  { pattern: /^\/admin(?:\/|$)/, roles: ["admin"] },
  { pattern: /^\/analytics(?:\/|$)/, roles: ["supervisor", "admin"] },
  {
    pattern: /^\/(?:chats|messages|library|canvas|journal|search)(?:\/|$)/,
    roles: ["employee", "supervisor", "admin"],
  },
];

const PUBLIC_PATH_PREFIXES = [LOGIN_PAGE_PATH];

type JwtPayload = {
  sub?: string;
  sid?: string;
  role?: string;
  exp?: number;
};

const isSecureContext = () => typeof window !== "undefined" && window.location.protocol === "https:";

const buildCookieString = (name: string, value: string, maxAge: number): string => {
  const encoded = encodeURIComponent(value);
  const parts = [
    `${name}=${encoded}`,
    "Path=/",
    `Max-Age=${Math.max(0, Math.floor(maxAge))}`,
    "SameSite=Strict",
  ];

  if (isSecureContext()) {
    parts.push("Secure");
  }

  return parts.join("; ");
};

const writeCookie = (name: string, value: string, maxAge: number) => {
  if (typeof document === "undefined") {
    return;
  }

  document.cookie = buildCookieString(name, value, maxAge);
};

const clearCookie = (name: string) => {
  if (typeof document === "undefined") {
    return;
  }

  const parts = [
    `${name}=`,
    "Path=/",
    "Max-Age=0",
    "SameSite=Strict",
  ];

  if (isSecureContext()) {
    parts.push("Secure");
  }

  document.cookie = parts.join("; ");
};

const base64UrlDecode = (input: string): string | null => {
  try {
    const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), "=");

    if (typeof atob === "function") {
      return atob(padded);
    }

    if (typeof Buffer !== "undefined") {
      return Buffer.from(padded, "base64").toString("utf8");
    }

    return null;
  } catch {
    return null;
  }
};

export const persistSessionCookies = (
  accessToken: string,
  expiresIn: number,
  refreshToken?: string,
  refreshMaxAgeSeconds: number = DEFAULT_REFRESH_TOKEN_MAX_AGE_SECONDS,
) => {
  writeCookie(ACCESS_TOKEN_COOKIE, accessToken, Math.max(1, expiresIn));
  if (refreshToken) {
    writeCookie(REFRESH_TOKEN_COOKIE, refreshToken, Math.max(1, refreshMaxAgeSeconds));
  }
};

export const clearSessionCookies = () => {
  clearCookie(ACCESS_TOKEN_COOKIE);
  clearCookie(REFRESH_TOKEN_COOKIE);
};

export const decodeAccessToken = (token: string): AuthSession | null => {
  if (!token) {
    return null;
  }

  const parts = token.split(".");

  if (parts.length < 2) {
    return null;
  }

  const rawPayload = base64UrlDecode(parts[1]);

  if (!rawPayload) {
    return null;
  }

  let payload: JwtPayload;

  try {
    payload = JSON.parse(rawPayload) as JwtPayload;
  } catch {
    return null;
  }

  const role = payload.role ? ROLE_MAP[payload.role] : undefined;

  if (!role || !payload.sub || !payload.sid || typeof payload.exp !== "number") {
    return null;
  }

  if (payload.exp * 1000 <= Date.now()) {
    return null;
  }

  return {
    token,
    userId: payload.sub,
    sessionId: payload.sid,
    role,
    exp: payload.exp,
  };
};

export const getAuthSessionFromCookies = (cookies: CookieReader): AuthSession | null => {
  const accessCookie = cookies.get(ACCESS_TOKEN_COOKIE);
  const token = accessCookie?.value?.trim();

  if (!token) {
    return null;
  }

  return decodeAccessToken(token);
};

export const isPublicPath = (pathname: string): boolean =>
  PUBLIC_PATH_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));

export const resolveRouteRoles = (pathname: string): readonly AppRole[] | null => {
  const rule = ROUTE_RULES.find((item) => item.pattern.test(pathname));

  return rule ? rule.roles : null;
};

export const requiresAuthentication = (pathname: string): boolean => !isPublicPath(pathname);

export const canAccessPath = (pathname: string, role: AppRole): boolean => {
  const roles = resolveRouteRoles(pathname);

  if (!roles) {
    return true;
  }

  return roles.includes(role);
};
