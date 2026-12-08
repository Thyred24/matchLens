import MatchesContainer from "@/containers/matches";
import { requireUser } from "@/lib/server/auth/session";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = () => pageTitle("meta.matches");

export default async function MatchesPage() {
  await requireUser("/matches");
  return <MatchesContainer />;
}
