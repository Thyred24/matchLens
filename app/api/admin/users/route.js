import { getAuthStore, toPublicUser } from "@/lib/server/auth/store.mjs";
import { errorResponse, guardApi, json } from "@/lib/server/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
  const { response } = await guardApi(request, { admin: true });
  if (response) return response;
  try {
    const params = new URL(request.url).searchParams;
    const role = ["user", "admin"].includes(params.get("role")) ? params.get("role") : "";
    const status = ["active", "disabled"].includes(params.get("status")) ? params.get("status") : "";
    const plan = ["premium", "free"].includes(params.get("plan")) ? params.get("plan") : "";
    const result = await getAuthStore().listUsers({ q: params.get("q") || "", role, status, plan, page: params.get("page"), pageSize: params.get("pageSize") || 15 });
    return json({ ...result, rows: result.rows.map((row) => toPublicUser(row)) });
  } catch (error) {
    return errorResponse(error);
  }
}
