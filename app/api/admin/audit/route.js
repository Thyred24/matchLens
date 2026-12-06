import { getAuthStore } from "@/lib/server/auth/store.mjs";
import { errorResponse, guardApi, json } from "@/lib/server/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
  const { response } = await guardApi(request, { admin: true });
  if (response) return response;
  try {
    const params = new URL(request.url).searchParams;
    const action = ["auth", "admin", "account"].includes(params.get("scope")) ? params.get("scope") : "";
    return json(await getAuthStore().listAudit({ page: params.get("page"), pageSize: 25, action }));
  } catch (error) {
    return errorResponse(error);
  }
}
