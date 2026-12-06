import { audit } from "@/lib/server/auth/service.mjs";
import { getAuthStore } from "@/lib/server/auth/store.mjs";
import { errorResponse, guardApi, json } from "@/lib/server/auth/session";
import { toCsv } from "@/lib/server/admin-data.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EXPORTS = {
  users: { load: (s) => s.exportUsers(), columns: [["id", "Kimlik"], ["email", "E-posta"], ["name", "Ad soyad"], ["role", "Rol"], ["status", "Durum"], ["created_at", "Kayıt"], ["last_login_at", "Son giriş"], ["last_seen_at", "Son etkinlik"]] },
  audit: { load: (s) => s.exportAudit(), columns: [["created_at", "Tarih"], ["actor_email", "İşlemi yapan"], ["action", "İşlem"], ["target_type", "Hedef türü"], ["target_label", "Hedef"], ["details", "Ayrıntı"]] },
  feedback: { load: (s) => s.exportFeedback(), columns: [["created_at", "Tarih"], ["kind", "Tür"], ["status", "Durum"], ["user_email", "Kullanıcı"], ["page", "Sayfa"], ["message", "Mesaj"], ["resolved_at", "Çözüldü"], ["resolved_by", "Çözen"]] },
};

export async function GET(request) {
  const { user, response } = await guardApi(request, { admin: true });
  if (response) return response;
  try {
    const params = new URL(request.url).searchParams;
    const type = params.get("type");
    const format = params.get("format") === "json" ? "json" : "csv";
    const spec = EXPORTS[type];
    if (!spec) return json({ error: "Geçersiz dışa aktarma türü." }, 400);
    const store = getAuthStore();
    const rows = await spec.load(store);
    await audit(store, user, "admin.export", { type: "export", label: type }, { format, rows: rows.length });
    const stamp = new Date().toISOString().slice(0, 10);
    const body = format === "json" ? JSON.stringify({ app: "MatchLens", type, exportedAt: new Date().toISOString(), rows }, null, 2) : toCsv(rows, spec.columns);
    return new Response(body, {
      headers: {
        "Content-Type": format === "json" ? "application/json; charset=utf-8" : "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="matchlens-${type}-${stamp}.${format}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
