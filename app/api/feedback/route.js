import { rateLimit } from "@/lib/server/auth/service.mjs";
import { getAuthStore } from "@/lib/server/auth/store.mjs";
import { errorResponse, forbiddenCrossSite, guardApi, json, readJson, sameOrigin } from "@/lib/server/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request) {
  if (!sameOrigin(request)) return forbiddenCrossSite();
  const { user, response } = await guardApi(request);
  if (response) return response;
  try {
    const body = await readJson(request);
    const kind = body.kind === "error" ? "error" : "feedback";
    const message = String(body.message || "").trim().slice(0, kind === "error" ? 1200 : 2000);
    if (message.length < (kind === "error" ? 1 : 5)) return json({ error: "Lütfen birkaç kelimeyle açıklayın." }, 400);
    if (!rateLimit(`feedback:${user.id}`, { limit: kind === "error" ? 20 : 6, windowMs: 60 * 60 * 1000 })) return json({ error: "Kısa sürede çok fazla kayıt gönderildi. Biraz sonra tekrar deneyin." }, 429);
    const meta = kind === "error" ? { digest: String(body.digest || "").slice(0, 80) || null } : { category: ["öneri", "veri", "tasarım", "hata", "diğer"].includes(body.category) ? body.category : "diğer" };
    await getAuthStore().addFeedback({ kind, message, userId: user.id, userEmail: user.email, page: String(body.page || "").slice(0, 200), meta });
    return json({ ok: true }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
