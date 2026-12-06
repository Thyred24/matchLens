import { getEntitlements } from "@/lib/server/premium/service.mjs";
import { toPublicUser } from "@/lib/server/auth/service.mjs";
import { errorResponse, guardApi, json } from "@/lib/server/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
  const { user, response } = await guardApi(request);
  if (response) return response;
  try {
    return json({ user: toPublicUser(user), ...(await getEntitlements(user)) });
  } catch (error) {
    return errorResponse(error);
  }
}
