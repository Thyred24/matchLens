import { adminResetLink } from "@/lib/server/auth/service.mjs";
import { errorResponse, forbiddenCrossSite, guardApi, json, requestOrigin, sameOrigin } from "@/lib/server/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request, { params }) {
  if (!sameOrigin(request)) return forbiddenCrossSite();
  const { user, response } = await guardApi(request, { admin: true });
  if (response) return response;
  try {
    const { id } = await params;
    return json(await adminResetLink(user, id, { origin: requestOrigin(request) }));
  } catch (error) {
    return errorResponse(error);
  }
}
