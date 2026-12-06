import { communityStats } from "@/lib/server/premium/service.mjs";
import { matchDeps } from "@/lib/server/matches";
import { errorResponse, guardApi, json } from "@/lib/server/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
  const { user, response } = await guardApi(request);
  if (response) return response;
  try {
    return json(await communityStats(user, matchDeps));
  } catch (error) {
    return errorResponse(error);
  }
}
