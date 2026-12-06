import { adminResolvePlanRequest } from "@/lib/server/premium/service.mjs";
import { errorResponse, forbiddenCrossSite, guardApi, json, readJson, sameOrigin } from "@/lib/server/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request, { params }) {
  if (!sameOrigin(request)) return forbiddenCrossSite();
  const { user, response } = await guardApi(request, { admin: true });
  if (response) return response;
  try {
    const { id } = await params;
    const body = await readJson(request);
    return json(await adminResolvePlanRequest(user, id, { action: body.action, duration: body.duration }));
  } catch (error) {
    return errorResponse(error);
  }
}
