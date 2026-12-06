// Next.js glue for MatchLens accounts: reads the signed session cookie on the server,
// protects pages (redirect) and API routes (401/403 JSON). All checks run on the server.
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AuthConfigError, getSessionSecret } from "./crypto.mjs";
import { AuthStoreError } from "./store.mjs";
import { AuthError, SESSION_COOKIE, toPublicUser, userFromToken } from "./service.mjs";

const secure = () => process.env.NODE_ENV === "production" && process.env.APP_INSECURE_COOKIES !== "true";

export const getCurrentUser = cache(async () => {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    return await userFromToken(token, getSessionSecret());
  } catch (error) {
    console.error("Session check failed:", error?.message);
    return null;
  }
});

export async function getCurrentPublicUser() {
  return toPublicUser(await getCurrentUser());
}

export async function requireUser(nextPath = "/dashboard") {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  return user;
}

/** Returns the admin user, or null when the signed-in user is not an administrator. Redirects guests. */
export async function requireAdminOrNull(nextPath = "/admin") {
  const user = await requireUser(nextPath);
  return user.role === "admin" ? user : null;
}

/* ------------------------------------------------------------- API helpers */

export function readCookie(request, name) {
  const header = request.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index > -1 && part.slice(0, index).trim() === name) {
      try { return decodeURIComponent(part.slice(index + 1).trim()); } catch { return null; }
    }
  }
  return null;
}

export async function userFromRequest(request) {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token) return null;
  try { return await userFromToken(token, getSessionSecret()); } catch { return null; }
}

export const json = (body, status = 200, headers = {}) => Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });

/** Guards an API route. Returns { user } or { response } that should be returned as-is. */
export async function guardApi(request, { admin = false } = {}) {
  const user = await userFromRequest(request);
  if (!user) return { response: json({ error: "Bu işlem için giriş yapmalısınız." }, 401) };
  if (admin && user.role !== "admin") return { response: json({ error: "Bu alan yalnızca yöneticiler içindir." }, 403) };
  return { user };
}

/** Rejects state-changing requests that come from another site. */
export function sameOrigin(request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    const expected = new URL(request.url);
    const forwardedHost = request.headers.get("x-forwarded-host");
    const host = forwardedHost || request.headers.get("host") || expected.host;
    return new URL(origin).host === host;
  } catch { return false; }
}

export function requestOrigin(request) {
  if (process.env.APP_BASE_URL) return process.env.APP_BASE_URL.replace(/\/$/, "");
  const url = new URL(request.url);
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host") || url.host;
  const proto = request.headers.get("x-forwarded-proto") || url.protocol.replace(":", "");
  return `${proto}://${host}`;
}

export function sessionCookie(token, maxAge) {
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax${maxAge ? `; Max-Age=${maxAge}` : ""}${secure() ? "; Secure" : ""}`;
}
export function clearSessionCookie() {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure() ? "; Secure" : ""}`;
}

export async function readJson(request) {
  return request.json().catch(() => ({}));
}

export function errorResponse(error) {
  if (error instanceof AuthError) return json({ error: error.message, code: error.code }, error.status);
  if (error instanceof AuthStoreError) return json({ error: error.message, code: error.setup ? "setup" : "store" }, error.code === "duplicate" ? 409 : 503);
  if (error instanceof AuthConfigError) return json({ error: error.message, code: "config" }, 503);
  console.error("Unexpected auth error:", error);
  return json({ error: "Beklenmeyen bir hata oluştu. Lütfen tekrar deneyin." }, 500);
}

export function forbiddenCrossSite() {
  return json({ error: "İstek doğrulanamadı." }, 403);
}
