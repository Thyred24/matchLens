import { listMyPicks, picksForMatch, savePick } from "@/lib/server/premium/service.mjs";
import { matchDeps } from "@/lib/server/matches";
import { errorResponse, forbiddenCrossSite, guardApi, json, readJson, sameOrigin } from "@/lib/server/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
  const { user, response } = await guardApi(request);
  if (response) return response;
  try {
    const matchId = new URL(request.url).searchParams.get("matchId");
    return json(matchId ? await picksForMatch(user, matchId, matchDeps) : await listMyPicks(user, matchDeps));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request) {
  if (!sameOrigin(request)) return forbiddenCrossSite();
  const { user, response } = await guardApi(request);
  if (response) return response;
  try {
    return json({ pick: await savePick(user, await readJson(request), matchDeps) }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
