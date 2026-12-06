import { removePick } from "@/lib/server/premium/service.mjs";
import { matchDeps } from "@/lib/server/matches";
import { errorResponse, forbiddenCrossSite, guardApi, json, sameOrigin } from "@/lib/server/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(request, { params }) {
  if (!sameOrigin(request)) return forbiddenCrossSite();
  const { user, response } = await guardApi(request);
  if (response) return response;
  try {
    const { id } = await params;
    return json(await removePick(user, id, matchDeps));
  } catch (error) {
    return errorResponse(error);
  }
}
