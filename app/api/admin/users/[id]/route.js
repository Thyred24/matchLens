import { adminUpdateUser, toPublicUser } from "@/lib/server/auth/service.mjs";
import { adminDeleteUser, adminSetBadges, adminSetPlan } from "@/lib/server/premium/service.mjs";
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
    let updated = null;
    if (body.role !== undefined || body.status !== undefined) updated = await adminUpdateUser(user, id, { role: body.role, status: body.status });
    if (body.plan !== undefined) updated = await adminSetPlan(user, id, { plan: body.plan, duration: body.duration });
    if (body.badges !== undefined) updated = await adminSetBadges(user, id, body.badges);
    if (!updated) return json({ error: "Değiştirilecek bir alan gönderilmedi." }, 400);
    return json({ user: toPublicUser(updated) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request, { params }) {
  if (!sameOrigin(request)) return forbiddenCrossSite();
  const { user, response } = await guardApi(request, { admin: true });
  if (response) return response;
  try {
    const { id } = await params;
    return json(await adminDeleteUser(user, id));
  } catch (error) {
    return errorResponse(error);
  }
}
