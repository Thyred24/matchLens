import DashboardContainer from "@/containers/dashboard";
import { requireUser } from "@/lib/server/auth/session";
import { pageTitle } from "@/lib/i18n/server";
import { getModelAccuracy } from "@/lib/server/landing-data";

export const generateMetadata = () => pageTitle("meta.dashboard");

export default async function DashboardPage() {
  await requireUser("/dashboard");
  const accuracy = await getModelAccuracy();
  return <DashboardContainer accuracy={accuracy} />;
}
