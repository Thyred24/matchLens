import { requestPremium } from "@/lib/server/premium/service.mjs";
import { errorResponse, forbiddenCrossSite, guardApi, json, sameOrigin } from "@/lib/server/auth/session";
import { localeFromRequest } from "@/lib/i18n/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request) {
  if (!sameOrigin(request)) return forbiddenCrossSite();
  const { user, response } = await guardApi(request);
  if (response) return response;
  try {
    // The price comes from the server-side config for the visitor's interface language; no amount is accepted from the client.
    const { request: row, already, price } = await requestPremium(user, { locale: localeFromRequest(request) });
    return json({ ok: true, already: Boolean(already), request: { id: row.id, createdAt: row.created_at }, price: { amount: price.amount, currency: price.currency, interval: price.interval } }, already ? 200 : 201);
  } catch (error) {
    return errorResponse(error);
  }
}
