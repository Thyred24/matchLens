import { getAuthStore } from "@/lib/server/auth/store.mjs";
import { errorResponse, guardApi, json } from "@/lib/server/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
  const { response } = await guardApi(request, { admin: true });
  if (response) return response;
  try {
    const params = new URL(request.url).searchParams;
    const kind = ["feedback", "error", "reset_request"].includes(params.get("kind")) ? params.get("kind") : "";
    const status = ["open", "resolved"].includes(params.get("status")) ? params.get("status") : "";
    return json(await getAuthStore().listFeedback({ kind, status, page: params.get("page"), pageSize: 15 }));
  } catch (error) {
    return errorResponse(error);
  }
}
