import { getSessionSecret } from "@/lib/server/auth/crypto.mjs";
import { changePassword, issueSession } from "@/lib/server/auth/service.mjs";
import { errorResponse, forbiddenCrossSite, guardApi, json, readJson, sameOrigin, sessionCookie } from "@/lib/server/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request) {
  if (!sameOrigin(request)) return forbiddenCrossSite();
  const { user, response } = await guardApi(request);
  if (response) return response;
  try {
    const updated = await changePassword(user, await readJson(request));
    // Other devices are signed out (session version increased); this device receives a fresh session.
    const { token, maxAge } = issueSession(updated, getSessionSecret(), { remember: true });
    return json({ ok: true }, 200, { "Set-Cookie": sessionCookie(token, maxAge) });
  } catch (error) {
    return errorResponse(error);
  }
}
