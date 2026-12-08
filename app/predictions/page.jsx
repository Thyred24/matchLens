import PredictionsPage from "@/components/predictions";
import { requireUser } from "@/lib/server/auth/session";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = () => pageTitle("meta.predictions");

export default async function Page() {
  await requireUser("/predictions");
  return <PredictionsPage />;
}
