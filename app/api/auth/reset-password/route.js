import { resetPassword } from "@/lib/server/auth/service.mjs";
import { clearSessionCookie, errorResponse, forbiddenCrossSite, json, readJson, sameOrigin } from "@/lib/server/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request) {
  if (!sameOrigin(request)) return forbiddenCrossSite();
  try {
    await resetPassword(await readJson(request));
    return json({ ok: true }, 200, { "Set-Cookie": clearSessionCookie() });
  } catch (error) {
    return errorResponse(error);
  }
}
