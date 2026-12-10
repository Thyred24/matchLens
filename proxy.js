import { NextResponse } from "next/server";
import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE, LOCALE_HEADER, PREFIXED_LOCALE, hasLocalePrefix, localizePath, stripLocalePrefix } from "@/lib/i18n/config.mjs";

// 1) Language in the address: English pages are served under /en/... by rewriting to the same route and
//    marking the request as English; visitors who chose English and open an address without the prefix
//    are sent to its /en version. Turkish (the default) has no prefix.
// 2) First line of defence for protected pages: visitors without a session cookie are sent to the login
//    page. The cookie's signature, the account status and the admin role are verified again on the server
//    by each protected page and API route (lib/server/auth/session.js).
const SESSION_COOKIE = "ml_session";
const PROTECTED = ["/dashboard", "/matches", "/analysis", "/elo", "/performance", "/settings", "/account", "/predictions", "/premium", "/admin"];
const isProtected = (path) => PROTECTED.some((p) => path === p || path.startsWith(`${p}/`));

function rememberLocale(response, locale, secure) {
  response.cookies.set(LOCALE_COOKIE, locale, { path: "/", maxAge: LOCALE_COOKIE_MAX_AGE, sameSite: "lax", secure });
  return response;
}

export function proxy(request) {
  const { pathname, search } = request.nextUrl;
  const english = hasLocalePrefix(pathname);
  const bare = stripLocalePrefix(pathname);
  const secure = request.nextUrl.protocol === "https:";

  // English chosen earlier, but the address has no prefix: show the English address.
  if (!english && request.cookies.get(LOCALE_COOKIE)?.value === PREFIXED_LOCALE) {
    const url = request.nextUrl.clone();
    url.pathname = localizePath(pathname, PREFIXED_LOCALE);
    return NextResponse.redirect(url);
  }

  if (isProtected(bare) && !request.cookies.get(SESSION_COOKIE)?.value) {
    const url = request.nextUrl.clone();
    url.pathname = localizePath("/login", english ? PREFIXED_LOCALE : "tr");
    url.search = `?next=${encodeURIComponent(`${bare}${search}`)}`;
    return NextResponse.redirect(url);
  }

  if (english) {
    const url = request.nextUrl.clone();
    url.pathname = bare;
    const headers = new Headers(request.headers);
    headers.set(LOCALE_HEADER, PREFIXED_LOCALE);
    return rememberLocale(NextResponse.rewrite(url, { request: { headers } }), PREFIXED_LOCALE, secure);
  }
  return NextResponse.next();
}

export const config = {
  // Every page, but not API routes, Next.js internals or files with an extension (images, icons, robots.txt).
  matcher: ["/((?!api/|_next/|.*\\.[a-zA-Z0-9]+$).*)"],
};
