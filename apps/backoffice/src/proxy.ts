import { NextResponse, type NextRequest } from "next/server";

import { SESSION_COOKIE } from "@/lib/api/identity";

/**
 * Sends visitors without a session cookie to /login with a real 307 before any page renders.
 * Only checks presence: an expired or revoked token is caught by the shell layout (redirect)
 * and by the API (401), which verifies every token.
 */
export function proxy(request: NextRequest) {
  if (request.cookies.has(SESSION_COOKIE)) return NextResponse.next();
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = {
  // Everything except the sign-in page, the API proxy, Next internals and static files.
  matcher: ["/((?!login|api|_next/static|_next/image|favicon.ico|.*\\.[a-z0-9]+$).*)"],
};
