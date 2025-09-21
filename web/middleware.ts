import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import {
  LOGIN_PAGE_PATH,
  DEFAULT_AUTH_HOME_PATH,
  canAccessPath,
  getAuthSessionFromCookies,
  isPublicPath,
} from "./lib/auth";

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const session = getAuthSessionFromCookies(request.cookies);

  // CSP + безопасные заголовки
  const isProd = process.env.NODE_ENV === "production";
  const connectSrc = new Set(["'self'", "https:", "wss:"]);
  const apiOrigins = [
    process.env.NEXT_PUBLIC_API_BASE_URL,
    process.env.NEXT_PUBLIC_API_INTERNAL_URL,
    !isProd ? 'http://localhost:3000' : undefined,
    !isProd ? 'http://127.0.0.1:3000' : undefined,
    !isProd ? 'http://localhost:3001' : undefined,
    !isProd ? 'http://127.0.0.1:3001' : undefined,
  ];

  for (const originCandidate of apiOrigins) {
    if (!originCandidate) {
      continue;
    }

    try {
      const url = new URL(originCandidate, request.url);
      connectSrc.add(url.origin);

      if (url.hostname === '127.0.0.1' && url.port) {
        connectSrc.add(`http://localhost:${url.port}`);
      }

      if (url.hostname === 'localhost' && url.port) {
        connectSrc.add(`http://127.0.0.1:${url.port}`);
      }
    } catch {
      // Игнорируем некорректные значения
    }
  }

  const cspParts = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "style-src 'self' 'unsafe-inline'",
    "script-src 'self' 'unsafe-eval' 'unsafe-inline' blob:",
    `connect-src ${Array.from(connectSrc).join(' ')}`,
    "media-src 'self' blob:",
  ];
  if (isProd) {
    cspParts.push("upgrade-insecure-requests");
  }

  const applySecurityHeaders = (response: NextResponse) => {
    // Короткие жёсткие заголовки; совместимо с Next
    response.headers.set("Content-Security-Policy", cspParts.join("; "));
    response.headers.set("Referrer-Policy", "no-referrer");
    response.headers.set("X-Content-Type-Options", "nosniff");
    response.headers.set("X-Frame-Options", "DENY");
    response.headers.set(
      "Permissions-Policy",
      [
        "camera=()",
        "microphone=()",
        "geolocation=()",
        "payment=()",
        "usb=()",
      ].join(", "),
    );
    return response;
  };

  if (isPublicPath(pathname)) {
    if (pathname === LOGIN_PAGE_PATH && session) {
      return NextResponse.redirect(new URL(DEFAULT_AUTH_HOME_PATH, request.url));
    }

    return applySecurityHeaders(NextResponse.next());
  }

  if (!session) {
    const loginUrl = new URL(LOGIN_PAGE_PATH, request.url);
    loginUrl.searchParams.set("next", pathname);

    return applySecurityHeaders(NextResponse.redirect(loginUrl));
  }

  if (!canAccessPath(pathname, session.role)) {
    const fallbackUrl = new URL(DEFAULT_AUTH_HOME_PATH, request.url);
    fallbackUrl.searchParams.set("denied", "1");

    return applySecurityHeaders(NextResponse.redirect(fallbackUrl));
  }

  return applySecurityHeaders(NextResponse.next());
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.json|robots.txt).*)"],
};
