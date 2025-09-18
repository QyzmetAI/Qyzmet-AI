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

  if (isPublicPath(pathname)) {
    if (pathname === LOGIN_PAGE_PATH && session) {
      return NextResponse.redirect(new URL(DEFAULT_AUTH_HOME_PATH, request.url));
    }

    return NextResponse.next();
  }

  if (!session) {
    const loginUrl = new URL(LOGIN_PAGE_PATH, request.url);
    loginUrl.searchParams.set("next", pathname);

    return NextResponse.redirect(loginUrl);
  }

  if (!canAccessPath(pathname, session.role)) {
    const fallbackUrl = new URL(DEFAULT_AUTH_HOME_PATH, request.url);
    fallbackUrl.searchParams.set("denied", "1");

    return NextResponse.redirect(fallbackUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.json|robots.txt).*)"],
};
