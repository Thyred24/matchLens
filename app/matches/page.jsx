import MatchesContainer from "@/containers/matches";
import { requireUser } from "@/lib/server/auth/session";

export const metadata = { title: "Maçlar" };

export default async function MatchesPage() {
  await requireUser("/matches");
  return <MatchesContainer />;
}
