import { toPublicUser } from "@/lib/server/auth/service.mjs";
import { updatePreferences } from "@/lib/server/premium/service.mjs";
import { errorResponse, forbiddenCrossSite, guardApi, json, readJson, sameOrigin } from "@/lib/server/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request) {
  if (!sameOrigin(request)) return forbiddenCrossSite();
  const { user, response } = await guardApi(request);
  if (response) return response;
  try {
    const updated = await updatePreferences(user, await readJson(request));
    return json({ user: toPublicUser(updated) });
  } catch (error) {
    return errorResponse(error);
  }
}
