import { registrationOpen, toPublicUser } from "@/lib/server/auth/service.mjs";
import { json, userFromRequest } from "@/lib/server/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
  const user = await userFromRequest(request);
  return json({ user: toPublicUser(user), registrationOpen: registrationOpen() });
}
