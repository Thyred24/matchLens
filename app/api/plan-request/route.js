import { requestPremium } from "@/lib/server/premium/service.mjs";
import { errorResponse, forbiddenCrossSite, guardApi, json, sameOrigin } from "@/lib/server/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request) {
  if (!sameOrigin(request)) return forbiddenCrossSite();
  const { user, response } = await guardApi(request);
  if (response) return response;
  try {
    const { request: row, already } = await requestPremium(user);
    return json({ ok: true, already: Boolean(already), request: { id: row.id, createdAt: row.created_at } }, already ? 200 : 201);
  } catch (error) {
    return errorResponse(error);
  }
}
