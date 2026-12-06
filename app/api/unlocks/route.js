import { unlockMatch } from "@/lib/server/premium/service.mjs";
import { findMatch } from "@/lib/server/matches";
import { errorResponse, forbiddenCrossSite, guardApi, json, readJson, sameOrigin } from "@/lib/server/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request) {
  if (!sameOrigin(request)) return forbiddenCrossSite();
  const { user, response } = await guardApi(request);
  if (response) return response;
  try {
    const body = await readJson(request);
    return json(await unlockMatch(user, body.matchId, { findMatch }));
  } catch (error) {
    return errorResponse(error);
  }
}
