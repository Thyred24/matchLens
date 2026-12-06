import { audit } from "@/lib/server/auth/service.mjs";
import { getAuthStore } from "@/lib/server/auth/store.mjs";
import { clearSessionCookie, json, userFromRequest } from "@/lib/server/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request) {
  const user = await userFromRequest(request).catch(() => null);
  if (user) await audit(getAuthStore(), user, "auth.logout", { type: "user", id: user.id, label: user.email });
  return json({ ok: true }, 200, { "Set-Cookie": clearSessionCookie() });
}
