import { getSessionSecret } from "@/lib/server/auth/crypto.mjs";
import { issueSession, loginAccount, toPublicUser } from "@/lib/server/auth/service.mjs";
import { errorResponse, forbiddenCrossSite, json, readJson, sameOrigin, sessionCookie } from "@/lib/server/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request) {
  if (!sameOrigin(request)) return forbiddenCrossSite();
  try {
    const body = await readJson(request);
    const user = await loginAccount(body);
    const { token, maxAge } = issueSession(user, getSessionSecret(), { remember: body.remember === true });
    return json({ user: toPublicUser(user) }, 200, { "Set-Cookie": sessionCookie(token, maxAge) });
  } catch (error) {
    return errorResponse(error);
  }
}
