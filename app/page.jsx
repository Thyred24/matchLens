import { Landing } from "@/components/landing";
import { getLandingData } from "@/lib/server/landing-data";
import { getCurrentPublicUser } from "@/lib/server/auth/session";

export const dynamic = "force-dynamic";
export const metadata = { title: { absolute: "MatchLens · Elo tabanlı futbol analitiği" } };

export default async function HomePage() {
  const [user, snapshot] = await Promise.all([getCurrentPublicUser(), Promise.resolve().then(getLandingData)]);
  return <Landing snapshot={snapshot} signedIn={Boolean(user)} />;
}
