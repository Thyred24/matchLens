import { NextResponse } from "next/server";

// First line of defence: visitors without a session cookie are sent to the login page before any
// protected page renders. The cookie's signature, the account status and the admin role are verified
// again on the server by each protected page and API route (lib/server/auth/session.js).
const SESSION_COOKIE = "ml_session";

export function proxy(request) {
  if (request.cookies.get(SESSION_COOKIE)?.value) return NextResponse.next();
  const url = request.nextUrl.clone();
  const next = `${request.nextUrl.pathname}${request.nextUrl.search}`;
  url.pathname = "/login";
  url.search = `?next=${encodeURIComponent(next)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/matches/:path*",
    "/analysis/:path*",
    "/elo/:path*",
    "/performance/:path*",
    "/settings/:path*",
    "/account/:path*",
    "/predictions/:path*",
    "/premium/:path*",
    "/admin/:path*",
  ],
};
