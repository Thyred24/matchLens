import { mailConfigured, sendResetMail } from "@/lib/server/auth/mail.mjs";
import { requestPasswordReset } from "@/lib/server/auth/service.mjs";
import { errorResponse, forbiddenCrossSite, json, readJson, requestOrigin, sameOrigin } from "@/lib/server/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request) {
  if (!sameOrigin(request)) return forbiddenCrossSite();
  try {
    const body = await readJson(request);
    await requestPasswordReset(body, { origin: requestOrigin(request), sendMail: mailConfigured() ? sendResetMail : null });
    // The response is identical whether or not the address exists, so accounts cannot be discovered here.
    return json({ ok: true, emailEnabled: mailConfigured() });
  } catch (error) {
    return errorResponse(error);
  }
}
