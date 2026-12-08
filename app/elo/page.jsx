import EloContainer from "@/containers/elo";
import { requireUser } from "@/lib/server/auth/session";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = () => pageTitle("meta.elo");

export default async function EloPage() {
  await requireUser("/elo");
  return <EloContainer />;
}
