import { audit } from "@/lib/server/auth/service.mjs";
import { getAuthStore } from "@/lib/server/auth/store.mjs";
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
    const status = body.status === "resolved" ? "resolved" : "open";
    const store = getAuthStore();
    const row = await store.updateFeedback(id, { status, resolvedBy: user.email });
    if (!row) return json({ error: "Kayıt bulunamadı." }, 404);
    await audit(store, user, "admin.feedback_status", { type: "feedback", id, label: row.kind }, { status });
    return json({ item: row });
  } catch (error) {
    return errorResponse(error);
  }
}
