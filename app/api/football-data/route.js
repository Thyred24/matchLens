import { readFootballFeed, openFootballDatabase } from "@/lib/server/football-db.mjs";
import data from "@/lib/data.json";
import { guardApi } from "@/lib/server/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
  const { response } = await guardApi(request);
  if (response) return response;
  let db;
  try {
    db = openFootballDatabase();
    const feed = readFootballFeed(db, data.asOf);
    return Response.json({ configured: true, ...feed }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return Response.json({ error: "Yerel maç veritabanı okunamadı." }, { status: 500 });
  } finally {
    db?.close();
  }
}
