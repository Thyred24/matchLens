import data from "@/lib/data.json";
import { loadFootballFeed } from "@/lib/server/football-source.mjs";
import { guardApi } from "@/lib/server/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Match feed: local SportScore SQLite when present, otherwise the Supabase mirror (serverless hosting).
export async function GET(request) {
  const { response } = await guardApi(request);
  if (response) return response;
  try {
    const { fixtures, results, source } = await loadFootballFeed(data.asOf);
    return Response.json({ configured: source !== "none", source, fixtures, results }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Maç verisi okunamadı." }, { status: 500 });
  }
}
