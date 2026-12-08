import { getSessionSecret } from "@/lib/server/auth/crypto.mjs";
import { issueSession, registerAccount, toPublicUser } from "@/lib/server/auth/service.mjs";
import { errorResponse, forbiddenCrossSite, json, readJson, sameOrigin, sessionCookie } from "@/lib/server/auth/session";
import { localeFromRequest } from "@/lib/i18n/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request) {
  if (!sameOrigin(request)) return forbiddenCrossSite();
  try {
    const body = await readJson(request);
    if (body.acceptTerms !== true) return json({ error: "Devam etmek için bilgilendirme metnini onaylayın.", code: "terms" }, 400);
    const user = await registerAccount(body, { locale: localeFromRequest(request) });
    const { token, maxAge } = issueSession(user, getSessionSecret(), { remember: true });
    return json({ user: toPublicUser(user) }, 201, { "Set-Cookie": sessionCookie(token, maxAge) });
  } catch (error) {
    return errorResponse(error);
  }
}
